'use strict';
/* ══════════════════════════════════════════════════════════
   JOURNAL v5 — unified nav+sections panel
   ══════════════════════════════════════════════════════════ */

/* An window, nicht als blosses `let`.

   Ein `let` auf oberster Ebene eines klassischen Scripts wird KEINE
   Eigenschaft von window – canvas/text.js liest aber genau
   window._showWhitespaceDebug ab. Der Wert war dort also immer undefined,
   und updateWhitespaceDebugOverlays() stieg jedes Mal sofort wieder aus:
   das Kuerzel meldete "Formatierungszeichen: EIN", gezeichnet wurde nie
   etwas. */
window._showWhitespaceDebug = false;

/* ══════════════════════════════════════════════════════════
   RÜCKGÄNGIG / WIEDERHOLEN

   Arbeitet je Seite mit vollständigen Zustandsabbildern: Text,
   Handschrift und eingefügte Bilder. Die Aufrufstellen dafür gibt es
   überall im Programm (Zeichnen, Radieren, Objekte, Einfügen), sie
   liefen bisher nur ins Leere.
   ══════════════════════════════════════════════════════════ */

// Wie lange Tippen zu einem Schritt zusammengefasst wird
const HISTORY_TYPING_GAP_MS = 700;
// Obergrenze für den Verlauf einer Seite. Ohne das würden 80 vollständige
// Abbilder einer Seite mit eingebetteten Bildern hunderte MB belegen.
const HISTORY_BUDGET_BYTES = 24 * 1024 * 1024;

const _lastTypingSnapshot = {};   // pageId -> Zeitpunkt

/* Das Seitenbild eines Vollbild-Imports (PDF, Word). Es entsteht an zwei
   Stellen – beim Aufbau der Seite und beim Rückgängigmachen –, und beide
   müssen dasselbe Mass verwenden: die 56 px oben sind der Seitenkopf,
   siehe BILD_KOPF_PX in core/importExport.js. */
const BGIMG_STIL = 'position:absolute;top:56px;left:0;width:100%;'
  + 'height:calc(100% - 56px);z-index:1;object-fit:contain;'
  + 'pointer-events:none;display:block';

function _historyEntry(pageId) {
  if (!pageId) return null;
  if (!S.history[pageId]) S.history[pageId] = { undo: [], redo: [] };
  return S.history[pageId];
}

// Abbilder werden als JSON-Text abgelegt: kompakter als verschachtelte
// Objekte und die Größe lässt sich direkt messen.
function _snapshotPageState(page) {
  if (!page) return null;
  const strokes = S.strokeHistory[page.id] || page.inkStrokes || [];
  return {
    text: page.textContent || '',
    strokes: JSON.stringify(strokes),
    objects: JSON.stringify(page.objects || []),
    bg: page.bg ?? null,
    bgImg: page.bgImg ?? null,
    /* Der Verweis auf die PDF-Seite gehört dazu: ohne ihn brächte ein
       Rückgängig die Seite zurück, aber ohne ihren Inhalt. Als Text, weil
       die Abbilder verglichen werden. */
    pdfRef: page.pdfRef ? JSON.stringify(page.pdfRef) : null,
    /* Wie oft ein anderer bis hierher an dieser Seite geschrieben hat.
       Stimmt die Zahl beim Zurücknehmen nicht mehr, gehört der Text
       nicht mehr uns allein – siehe _applyPageSnapshot. */
    fremdStand: (window.Collab && typeof Collab.fremderTextStand === 'function')
      ? Collab.fremderTextStand(page.id) : 0
  };
}

/** Zeigen zwei Abbilder einer Seite dasselbe? (Text, Striche, Objekte, Papier) */
function _gleicherStand(a, b) {
  return !!a && !!b && a.text === b.text && a.strokes === b.strokes && a.objects === b.objects
    && a.bg === b.bg && a.bgImg === b.bgImg && a.pdfRef === b.pdfRef;
}

function _snapshotSize(snap) {
  if (!snap) return 0;
  return (snap.text?.length || 0) + (snap.strokes?.length || 0)
       + (snap.objects?.length || 0) + (snap.bgImg?.length || 0);
}

/** Wirft die ältesten Schritte weg, bis der Verlauf wieder ins Budget passt. */
function _trimHistory(entry) {
  const limit = S._historyLimit || 80;
  while (entry.undo.length > limit) entry.undo.shift();

  let total = 0;
  for (const s of entry.undo) total += _snapshotSize(s);
  for (const s of entry.redo) total += _snapshotSize(s);

  // Mindestens einen Schritt behalten, sonst wäre Rückgängig wirkungslos
  while (total > HISTORY_BUDGET_BYTES && entry.undo.length > 1) {
    total -= _snapshotSize(entry.undo.shift());
  }
}

function _applyPageSnapshot(page, snap) {
  if (!page || !snap) return;

  /* ══════════════════════════════════════════════════════════════════
     WAS EIN ANDERER SEITHER GESCHRIEBEN HAT, BLEIBT STEHEN

     Der Verlauf hält je Schritt ein VOLLSTÄNDIGES Abbild der Seite. Ihn
     zurückzuspielen setzt deshalb auch das zurück, was in der
     Zwischenzeit von aussen hereingekommen ist: A tippt etwas, B tippt
     daneben etwas, A drückt Strg+Z – und Bs Arbeit war bei beiden weg.
     Nachgestellt in scripts/test-collab-tasten.

     Bei der Handschrift hält behalteFremdeStriche dagegen, Strich für
     Strich. Beim Text geht das nicht: zwei Fassungen ergeben einen
     einzigen Unterschied, und welcher Teil davon von wem ist, steht
     nirgends. Also wird der Text in diesem Fall gar nicht angefasst –
     lieber ein Rückgängig, das weniger tut, als eines, das fremde
     Arbeit wegnimmt. Handschrift, Bilder und Papier gehen weiterhin
     zurück.

     Die richtige Lösung wäre Y.UndoManager: Yjs weiss, welche Änderung
     von wem kam. Der Kasten bei fremderTextStand in ui/collab.js sagt,
     warum das hier noch nicht steht. */
  const fremdJetzt = (window.Collab && typeof Collab.fremderTextStand === 'function')
    ? Collab.fremderTextStand(page.id) : 0;
  const textGehoertUnsAllein = fremdJetzt === (snap.fremdStand ?? fremdJetzt);

  if (textGehoertUnsAllein) {
    page.textContent = snap.text || '';
  } else if (typeof toast === 'function') {
    /* Sagen, warum am Text nichts geschieht. Ohne das drückt man Strg+Z
       ein zweites und drittes Mal und hält die App für kaputt. */
    toast(t('undoTextShared') || 'Am Text ändert sich nichts – jemand anderes hat hier seither geschrieben.');
  }
  page.objects = JSON.parse(snap.objects || '[]');
  if (snap.bg !== null) page.bg = snap.bg;
  if (snap.bgImg !== null) page.bgImg = snap.bgImg; else delete page.bgImg;
  if (snap.pdfRef) page.pdfRef = JSON.parse(snap.pdfRef); else delete page.pdfRef;

  /* ── Was der andere gezeichnet hat, bleibt ───────────────────────────
     Der Verlauf hält je Schritt die VOLLSTÄNDIGE Strichliste. Ein
     Rückgängig setzte sie deshalb auch bei den Strichen zurück, die in
     der Zwischenzeit vom anderen hereingekommen sind – und weil der
     Vergleich das gleich darauf als geänderte Liste sieht, ging sie
     hinaus und löschte seine Arbeit auch bei ihm. Für ihn sah es aus,
     als habe man ihm den Strich weggewischt.

     Welche Striche von aussen kamen, weiss ui/collab.js. Ohne
     Live-Sitzung kommt hier unverändert zurück, was im Verlauf steht. */
  const zurueck = JSON.parse(snap.strokes || '[]');
  const strokes = (window.Collab && typeof Collab.behalteFremdeStriche === 'function')
    ? Collab.behalteFremdeStriche(page.id, S.strokeHistory[page.id] || [], zurueck)
    : zurueck;
  S.strokeHistory[page.id] = strokes;
  page.inkStrokes = JSON.parse(JSON.stringify(strokes));

  // Darstellung nachziehen
  const pgEl = document.querySelector('[data-pgid="' + page.id + '"]');
  if (!pgEl) return;

  /* ── Auch das PAPIER gehört zur Darstellung ────────────────────────
     Oben werden page.bg und page.bgImg zurückgesetzt, unten der Text,
     die Handschrift und die Bilder neu gezeichnet – das Papier stand
     dazwischen nirgends. Nach einem Strg+Z stand im Heft dann das eine
     und auf dem Blatt das andere, und das fiel erst auf, wenn die Seite
     das nächste Mal neu gezeichnet wurde: dann wechselte das Papier
     plötzlich von selbst.

     Nur die bg-Klasse tauschen, nicht das ganze class-Attribut: das
     Element trägt auch andere (obj-dragging). */
  const nbHier = getNb();
  const secHier = nbHier?.sections?.find(s => s.id === nbHier.activeSecId);
  const bgJetzt = page.bg || secHier?.defaultBg || nbHier?.defaultBg || 'ruled';
  for (const cls of [...pgEl.classList]) {
    if (cls.startsWith('bg-')) pgEl.classList.remove(cls);
  }
  pgEl.classList.add('bg-' + bgJetzt);

  const textFeld = pgEl.querySelector('.j-text');
  if (textFeld && typeof applyTextLayoutForBg === 'function') applyTextLayoutForBg(textFeld, bgJetzt);

  /* Und das Seitenbild, das ein Vollbild-Import auf die Seite legt.
     Es hängt am selben Schritt: _snapshotPageState hält es fest, oben
     wird es zurückgesetzt – ohne das hier bliebe ein zurückgenommenes
     Bild sichtbar oder ein wiederhergestelltes unsichtbar. */
  const alteFlaeche = pgEl.querySelector('canvas.j-page-bgcanvas');
  if (window.PdfSeiten && PdfSeiten.hat(page)) {
    if (!alteFlaeche) {
      const flaeche = document.createElement('canvas');
      flaeche.className = 'j-page-bgcanvas';
      flaeche.style.cssText = BGIMG_STIL;
      pgEl.style.backgroundImage = 'none';
      pgEl.style.backgroundColor = '#fff';
      pgEl.insertBefore(flaeche, pgEl.querySelector('.j-page-hdr')?.nextSibling || pgEl.firstChild);
    }
    PdfSeiten.zeichne(pgEl, page);
  } else if (alteFlaeche) {
    alteFlaeche.remove();
    pgEl.style.backgroundImage = '';
    pgEl.style.backgroundColor = '';
  }

  const altesBild = pgEl.querySelector('img.j-page-bgimg');
  if (page.bgImg) {
    if (altesBild) altesBild.src = page.bgImg;
    else {
      const bild = document.createElement('img');
      bild.className = 'j-page-bgimg';
      bild.src = page.bgImg;
      bild.style.cssText = BGIMG_STIL;
      pgEl.style.backgroundImage = 'none';
      pgEl.style.backgroundColor = '#fff';
      pgEl.insertBefore(bild, pgEl.querySelector('.j-page-hdr')?.nextSibling || pgEl.firstChild);
    }
  } else if (altesBild) {
    altesBild.remove();
    pgEl.style.backgroundImage = '';
    pgEl.style.backgroundColor = '';
  }

  /* Der Text wird nur angefasst, wenn er uns allein gehört (siehe oben).
     Sonst stünde hier gleich wieder der alte Stand auf dem Blatt und
     ginge über noteTextChange auch noch hinaus. */
  const textDiv = textGehoertUnsAllein ? pgEl.querySelector('.j-text') : null;
  if (textDiv) {
    if (textDiv._seitenEditor) {
      /* Nur den Unterschied einspielen: die Marke wandert mit, statt an
         den Anfang zu springen (src/editor/seitenEditor.js, setzeHtml) */
      textDiv._seitenEditor.setzeHtml(page.textContent);
    } else {
      textDiv.innerHTML = sanitizePageHtml(page.textContent);
      // Die Spaltenbreite der freien Absätze gehört nicht ins Heft, sie
      // wird gerechnet – siehe ordneFreieAbsaetze in canvas/text.js
      if (typeof ordneFreieAbsaetze === 'function') ordneFreieAbsaetze(textDiv);
    }

    /* ── Und im geteilten Dokument gehört es hinaus ────────────────────
       Der 'input'-Griff steigt bei S._isUndoingOrRedoing aus, gemeldet
       wurde hier also nichts: Strg+Z wirkte nur örtlich. Der Yjs-Stand
       behielt derweil den alten Text, die nächste eingehende Änderung
       holte ihn zurück, und irgendwann schickte ein zufälliger Anschlag
       den ganzen Unterschied auf einmal hinaus. */
    if (window.Collab && typeof Collab.noteTextChange === 'function') {
      Collab.noteTextChange(page.id, page.textContent);
    }
  }

  // Entlastete Zeichenflächen erst wieder aufbauen, sonst geht das Zeichnen ins Leere
  if (window.PageCanvases) PageCanvases.ensure(page.id);
  const canvas = pgEl.querySelector('.j-canvas:not(.live-canvas)');
  if (canvas) redrawStrokes(canvas, strokes);

  const objLayer = pgEl.querySelector('.j-objects');
  if (objLayer) {
    objLayer.replaceChildren();
    for (const obj of (page.objects || [])) placeObject(objLayer, obj, page);
  }

  // Kommentar-Marken aus Firestore-Text wiederfinden
  if (typeof ensureCommentsFromMarkers === 'function') ensureCommentsFromMarkers(pgEl);
}

/* Die Bedienteile im Text: die Greifstreifen an den Spaltengrenzen und
   an den Zeilenunterkanten (core/tables.js). */
const GRIFF_WAHL = '.j-tbl-griff, .j-tbl-zeilengriff';


/* ══════════════════════════════════════════════════════════════════════
   WAS IM TEXT STEHT UND WAS NUR DARÜBERLIEGT

   Im .j-text steht zweierlei durcheinander: der Text des Hefts und die
   Anzeige, die die Oberfläche gerade darüberlegt. Gespeichert und
   verschickt werden darf nur das Erste.

   Zweierlei liegt darüber:

     · DIE GREIFSTREIFEN an Spalten- und Zeilenkanten (core/tables.js).
       Sie liegen als Kind in der Zelle, damit sie sich mit ihr bewegen.
       Kämen sie mit, reisten sie durch Yjs zu den anderen und kämen bei
       jedem Abgleich ein weiteres Mal dazu.

     · DER ZUSTAND EINER KOMMENTIERTEN STELLE: `j-aktiv` und `j-cursor`,
       solange man darüber schwebt oder mit der Schreibmarke darin steht,
       und der `title` mit Verfasser und Anmerkung (ui/comments.js). Das
       ist Anzeige, keine Auszeichnung – sie hängt daran, wo gerade die
       Maus liegt.

   >>> Warum das Zweite dazugekommen ist <<<
   Weil es sonst mitreist. Der `title` landete im gespeicherten Text und
   damit im geteilten Dokument: schon das blosse Darüberfahren machte
   aus einer unveränderten Seite eine geänderte, und der Abgleich schob
   sie hinaus. Beim anderen nahm die Bereinigung den `title` wieder weg
   (er steht nicht auf der Liste in core/sanitize.js) – seine Fassung
   unterschied sich damit wieder von unserer, und das Spiel begann von
   vorn. Ein Text, der sich beim Hinsehen ändert, ist für einen
   zeichengenauen Abgleich das Schlimmste, was es gibt.

   Kopiert wird der Baum, statt am lebenden herumzunehmen: das
   Herausnehmen und Zurückhängen verschöbe die Schreibmarke mitten im
   Tippen.
   ══════════════════════════════════════════════════════════════════════ */

/* Klassen und Attribute, die nur die Anzeige betreffen. `j-resolved`
   steht bewusst NICHT dabei: die kommt aus dem Kommentar selbst und ist
   für alle gleich. */
const NUR_ANZEIGE_KLASSEN = ['j-aktiv', 'j-cursor'];
const MARKEN_WAHL = '.j-comment-mark';

/**
 * Der HTML-Inhalt eines Textbereichs, so wie er ins Heft gehört.
 *
 * Jede Stelle, die den Editor ins Datenmodell schreibt, geht hier
 * hindurch – sonst rutscht die Anzeige an einer davon doch wieder mit
 * hinein (es sind sechs, und fünf hatten es einmal falsch).
 */
function ohneGriffe(textDiv) {
  if (!textDiv) return '';
  /* Der Seiteneditor kennt seinen Text als Modell – Griffe, Marken der
     Anzeige und Ausweichen stehen dort gar nicht erst drin. */
  if (textDiv._seitenEditor) return textDiv._seitenEditor.html();

  const griffe = textDiv.querySelector(GRIFF_WAHL);
  const marken = textDiv.querySelector(MARKEN_WAHL);
  /* Das AUSWEICHEN eines frei stehenden Absatzes ist das Dritte dieser
     Art: es steht im style, ist aber nichts Geschriebenes – es folgt
     daraus, wo die Nachbarn stehen (ordneFreieAbsaetze in
     canvas/text.js), und wird bei jeder Änderung neu gerechnet. Käme es
     mit, stünde in zwei Heften derselbe Text mit verschiedenen Massen,
     und der Abgleich hätte ohne Grund etwas zu tun.

     Gemeint sind margin-left und margin-top. In left/top steht dagegen
     die gewählte Stelle – die gehört ins Heft. */
  const geschoben = textDiv.querySelector('p.j-frei[style*="margin"]');
  if (!griffe && !marken && !geschoben) return textDiv.innerHTML;   // der Normalfall, ohne Kopie

  const kopie = textDiv.cloneNode(true);
  kopie.querySelectorAll('p.j-frei').forEach(p => {
    p.style.marginLeft = '';
    p.style.marginTop = '';
    if (!p.getAttribute('style')) p.removeAttribute('style');
  });
  kopie.querySelectorAll(GRIFF_WAHL).forEach(g => g.remove());
  kopie.querySelectorAll(MARKEN_WAHL).forEach(m => {
    m.removeAttribute('title');
    m.classList.remove(...NUR_ANZEIGE_KLASSEN);
    // Ein leer gewordenes class-Attribut nicht als class="" stehen lassen
    if (!m.getAttribute('class')) m.removeAttribute('class');
  });
  return kopie.innerHTML;
}

/* ══════════════════════════════════════════════════════════════════════
   DER EINE WEG VOM EDITOR INS HEFT

   Was am Text geändert wurde, muss DREI Dinge auslösen, und zwar immer
   alle drei: ins Datenmodell schreiben, an die anderen melden, das Heft
   als geändert markieren.

   >>> Warum das jetzt an einer Stelle steht <<<
   Es waren sechs Abschriften, und drei davon hatten nur den ersten
   Schritt. Gefunden beim Durchgehen, alle drei mit demselben Muster:

     · Der SEITENUMBRUCH (checkPageOverflow). Der Yjs-Stand der Quellseite
       enthielt weiterhin, was gerade weitergereicht worden war; beim
       anderen blieb es stehen, und die nächste eingehende Änderung holte
       es hier wieder zurück.
     · RÜCKGÄNGIG (_applyPageSnapshot). Der 'input'-Griff steigt wegen
       S._isUndoingOrRedoing vorher aus, gemeldet wurde also nichts.
       Strg+Z wirkte damit nur örtlich – bis irgendein späterer Anschlag
       zufällig einen riesigen Unterschied hinausschickte.
     · ÜBERSCHRIFT SETZEN (ui/toolbar.js). Dort fehlte zusätzlich das
       Markieren als geändert; die Auszeichnung konnte beim Schliessen
       verloren gehen.

   Wer von hier aus schreibt, kann keines der drei vergessen.

   @param {object} page
   @param {HTMLElement} textDiv
   @param {boolean} [stillOhneMelden] Nur ins Modell – für die Stelle in
     checkPageOverflow, die den Text gleich noch einmal anfasst.
   ══════════════════════════════════════════════════════════════════════ */
function uebernimmText(page, textDiv, stillOhneMelden = false) {
  if (!page || !textDiv) return;
  page.textContent = ohneGriffe(textDiv);
  if (stillOhneMelden) return;

  // Geteiltes Dokument: die Änderung geht sofort an die anderen
  // (ui/collab.js bremst das auf einen sinnvollen Takt).
  if (window.Collab && typeof Collab.noteTextChange === 'function') {
    Collab.noteTextChange(page.id, page.textContent);
  }
  if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
}
window.uebernimmText = uebernimmText;

/* ══════════════════════════════════════════════════════════════════════
   DIE EINSTELLUNG WIRKT SOFORT – UND IM GETEILTEN HEFT BEI ALLEN

   Aufgerufen, wenn jemand in den Einstellungen umstellt, wie sich
   aneinanderstossende Texte verhalten (ui/settings.js), und wenn die
   Umstellung eines Besitzers hereinkommt (ui/sharedDocs.js).

   Von den beiden Arten ändert nur 'fest' wirklich etwas am Text: sie
   schreibt die neue Lage hinein. Deshalb geht dafür ein 'input' hinaus –
   daran hängt alles Weitere (ins Heft schreiben, an die anderen melden,
   sichern). Bei 'elastisch' bleibt der Text, wie er ist; dort wird nur
   neu gerechnet.
   ══════════════════════════════════════════════════════════════════════ */
window.wendeTextFlussAn = function wendeTextFlussAn() {
  if (typeof ordneFreieAbsaetze !== 'function') return;
  const art = (typeof ausweichArt === 'function') ? ausweichArt(getNb()) : 'elastisch';

  document.querySelectorAll('.j-text').forEach(textDiv => {
    ordneFreieAbsaetze(textDiv, art);
    if (art !== 'elastisch') textDiv.dispatchEvent(new Event('input', { bubbles: true }));
  });

  /* Als Besitzer eines offenen geteilten Dokuments: die Wahl gehört
     jetzt hinaus, nicht erst bei der nächsten Änderung am Text. */
  const nb = getNb();
  if (nb && nb.origin !== 'shared' && typeof window.forceSharedDocSave === 'function') {
    window.forceSharedDocSave().catch(() => { /* der nächste Takt holt es nach */ });
  }
};

/* ══════════════════════════════════════════════════════════════════════
   IN WELCHER REIHENFOLGE DIE SCHRITTE GESCHAHEN

   Der Verlauf ist je SEITE geführt, Strg+Z sah aber immer nur im Verlauf
   der GERADE OFFENEN Seite nach. Solange man auf einer Seite bleibt, ist
   das dasselbe. Beim Überlaufen nicht:

     Man fügt einen langen Text ein. checkPageOverflow schiebt, was nicht
     mehr passt, auf eine neue Seite und macht DIESE zur offenen
     (setActivePg). Gesichert wurde aber auf der alten. Strg+Z sah auf der
     neuen nach, fand dort nichts und sagte „Nichts zum Rückgängigmachen"
     – obwohl gerade eben etwas geschehen war. Genau so gemeldet.

   Deshalb merkt sich diese Liste, auf welcher Seite der jeweils letzte
   Schritt gesichert wurde. Zurückgenommen wird der LETZTE Schritt, egal
   wo er war – das ist auch das, was man erwartet.

   ── Und was zusammen geschah, geht zusammen zurück ──────────────────
   Ein Überlauf ändert ZWEI Seiten: auf der einen fehlt der Text, auf der
   anderen steht er. Nur die eine zurückzunehmen hiesse, ihn danach
   doppelt zu haben. Beide Sicherungspunkte tragen deshalb dieselbe
   Gruppennummer, und ein Strg+Z nimmt die ganze Gruppe.
   ══════════════════════════════════════════════════════════════════════ */
let _schrittZaehler = 0;
const _schrittFolge = [];   // pageIds, in der Reihenfolge des Sicherns
const _redoFolge = [];
let _letzterAbwurf = null;  // was der letzte neue Schritt an „Wiederholen“ verworfen hat

/**
 * Sichert den aktuellen Zustand einer Seite, bevor sie verändert wird.
 *
 * @param {object} page
 * @param {number} [gruppe] Gehört zu einem schon begonnenen Schritt –
 *   dann geht beides zusammen zurück. Ohne Angabe ein eigener Schritt.
 * @returns {number|undefined} die Gruppennummer dieses Schrittes
 */
function pushPageHistory(page, gruppe) {
  if (!page || S._isUndoingOrRedoing) return;

  const entry = _historyEntry(page.id);
  if (!entry) return;

  const snap = _snapshotPageState(page);

  /* ── Derselbe Stand wie der oberste Schritt ────────────────────────
     Tippt man etwas und nimmt es gleich wieder weg, beginnt der nächste
     Schritt mit genau dem Stand, mit dem der vorige begann. Zwei solche
     Punkte übereinander machten ein Strg+Z, das sichtbar nichts tut
     (test:zufall). Liegt dieser Seite oberster Schritt auch im ganzen Heft
     oben, genügt er – nur das Wiederholen wird wie bei jedem neuen
     Schritt verworfen. */
  const oben = entry.undo.at(-1);
  const gleich = oben && _schrittFolge.at(-1) === page.id && _gleicherStand(oben, snap);
  if (gleich) {
    entry.redo.length = 0;
    for (const id of _redoFolge) { const e = S.history[id]; if (e) e.redo.length = 0; }
    _redoFolge.length = 0;
    updateUndoRedoUI();
    return oben.gruppe;
  }

  snap.gruppe = (gruppe === undefined) ? ++_schrittZaehler : gruppe;
  entry.undo.push(snap);
  _schrittFolge.push(page.id);

  // Fürs Zurücknehmen dieses Schritts – siehe popPageHistory
  _letzterAbwurf = {
    seite: page.id, schnapp: snap, folge: [..._redoFolge],
    je: new Map([page.id, ..._redoFolge].map(id => [id, [...((S.history[id] && S.history[id].redo) || [])]]))
  };

  /* Neuer Zweig – Wiederholen ist hinfällig, und zwar auf ALLEN Seiten,
     die noch etwas darin liegen hatten. Nur die eigene zu leeren liesse
     bei den anderen Schritte stehen, die es nicht mehr gibt. */
  entry.redo.length = 0;
  for (const id of _redoFolge) {
    const e = S.history[id];
    if (e) e.redo.length = 0;
  }
  _redoFolge.length = 0;

  _trimHistory(entry);

  updateUndoRedoUI();
  return snap.gruppe;
}

/**
 * Nimmt den zuletzt gesicherten Schritt wieder herunter.
 *
 * Für Änderungen, die doch nicht stattfanden: ein Strich, den ein zweiter
 * Finger noch vor dem Absetzen abbricht (canvas/input.js). Ohne das bliebe
 * ein Rückgängig-Schritt stehen, der nichts rückgängig macht – und der
 * nächste Druck auf Strg+Z nähme dem Nutzer etwas weg, das er behalten
 * wollte.
 */
function popPageHistory(pageId) {
  const entry = pageId ? S.history[pageId] : null;
  if (!entry || !entry.undo.length) return;
  const weg = entry.undo.pop();

  /* Auch aus der Reihenfolge. Blieb die Kennung dort stehen, zeigte der
     nächste Strg+Z auf einen Schritt, den es nicht mehr gibt, und nahm einen
     auf einer anderen Seite zurück, samt Sprung dorthin. */
  const stelle = _schrittFolge.lastIndexOf(pageId);
  if (stelle !== -1) _schrittFolge.splice(stelle, 1);

  /* Was dieser Schritt an „Wiederholen“ verworfen hat, kommt zurück: es hat ja
     gar keine Änderung stattgefunden. */
  if (_letzterAbwurf && _letzterAbwurf.schnapp === weg) {
    for (const [id, liste] of _letzterAbwurf.je) {
      const e = S.history[id];
      if (e) e.redo.push(...liste);
    }
    _redoFolge.push(..._letzterAbwurf.folge);
  }
  _letzterAbwurf = null;
  updateUndoRedoUI();
}

/** Wie pushPageHistory, fasst aber schnelles Tippen zu einem Schritt zusammen. */
function pushTypingHistory(page) {
  if (!page || S._isUndoingOrRedoing) return;

  const now = Date.now();
  const last = _lastTypingSnapshot[page.id] || 0;
  _lastTypingSnapshot[page.id] = now;

  if (now - last < HISTORY_TYPING_GAP_MS) return;   // gehört zum selben Schritt
  pushPageHistory(page);
}

/* ══════════════════════════════════════════════════════════════════════
   EINGESETZTES IST IMMER EIN EIGENER SCHRITT

   Das Zusammenfassen in pushTypingHistory ist fürs TIPPEN gedacht: ein
   Wort soll nicht Buchstabe für Buchstabe zurückgenommen werden. Für
   alles, was in einem Zug hereinkommt, ist es falsch – wer tippt und
   innerhalb von 700 ms etwas einsetzt, bekam dafür keinen eigenen
   Sicherungspunkt. Ein Strg+Z nahm dann beides zusammen weg oder,
   wenn der Punkt vor dem Tippen lag, scheinbar zu viel. Gemeldet als
   „Rückgängig geht beim Einfügen nicht immer".

   Diese Eingabearten kommen als Ganzes und gehören deshalb je für sich
   in den Verlauf. Die Namen sind die des Browsers (inputType am
   'beforeinput'), nicht selbst erfundene.
   ══════════════════════════════════════════════════════════════════════ */
const EIGENER_SCHRITT = new Set([
  'insertFromPaste',            // Strg+V
  'insertFromPasteAsQuotation',
  'insertFromDrop',             // mit der Maus hereingezogen
  'insertFromYank',
  'insertReplacementText',      // Rechtschreibhilfe, Autokorrektur
  'insertTranspose',
  'deleteByCut',                // Strg+X – das Gegenstück dazu
  'deleteByDrag'                // herausgezogen
]);

function pushEinfuegeHistory(page) {
  if (!page || S._isUndoingOrRedoing) return;
  pushPageHistory(page);
  /* Und das Nächste, was getippt wird, fängt einen NEUEN Schritt an:
     sonst klebte es am Eingesetzten und ginge mit ihm zusammen weg. */
  delete _lastTypingSnapshot[page.id];
}

/* Setzt die Knöpfe für Rückgängig/Wiederholen auf verfügbar oder nicht.

   >>> Zurzeit tut das nichts <<<
   Die beiden Knöpfe sind aus der Werkzeugleiste entfernt (index.html);
   beides läuft über die Kürzel. Die Funktion bleibt trotzdem stehen, und
   zwar mit Absicht: sie wird an dreizehn Stellen gerufen (app.js,
   canvas/objects.js, core/importExport.js, ui/toolbar.js). Diese Aufrufe
   zu entfernen wäre viel Änderung ohne jede Wirkung – und käme ein Knopf
   je zurück, müsste man sie alle wieder einsetzen und würde welche
   vergessen. Hier steht deshalb der eine Ort, an dem es wieder greift. */
function updateUndoRedoUI() {
  const undoBtn = E('btn-undo');
  const redoBtn = E('btn-redo');
  if (!undoBtn && !redoBtn) return;

  const entry = S.activePgId ? S.history[S.activePgId] : null;
  for (const [btn, seite] of [[undoBtn, 'undo'], [redoBtn, 'redo']]) {
    if (!btn) continue;
    const moeglich = !!entry && entry[seite].length > 0;
    btn.disabled = !moeglich;
    btn.classList.toggle('disabled', !moeglich);
  }
}

/* ══════════════════════════════════════════════════════════════════════
   RUECKGAENGIG GILT IMMER DEM OFFENEN HEFT

   Die Schrittfolge ist global, und getPage() sucht über ALLE offenen
   Hefte (core/data.js). Beides zusammen ergab einen stillen Fehler mit
   Ansage: in Heft A etwas ändern, zu Heft B wechseln, dort Strg+Z – und
   zurückgenommen wurde der Schritt in A. Unsichtbar, denn A ist ja nicht
   im Bild. Ein Seitenwechsel geschieht nur, wenn das betroffene DOM im
   gerade sichtbaren Heft steht; hier stand es woanders.

   Nebenbei wurde B als geändert markiert (markCurrentNotebookDirty) und A
   nicht – die Änderung an A ging also am Dirty-Weg vorbei und wurde beim
   nächsten Speichern aus einem anderen Anlass mit festgeschrieben.

   Schritte anderer Hefte werden hier deshalb ÜBERSPRUNGEN, nicht
   weggeworfen: kommt man zurück, ist ihr Verlauf noch da.
   ══════════════════════════════════════════════════════════════════════ */
function _seiteImAktivenHeft(pgId) {
  const nb = typeof getNb === 'function' ? getNb() : null;
  if (!nb) return false;
  return (nb.pages || []).some(p => String(p.id) === String(pgId));
}

/**
 * Die Seite, auf der der nächste Schritt dieser Richtung liegt.
 *
 * Veraltete Einträge werden dabei abgeräumt: _trimHistory wirft alte
 * Stände weg, und eine Seite kann gelöscht worden sein – in der Liste
 * stünde ihre Kennung dann noch.
 */
function _naechsteSchrittSeite(folge, fromKey) {
  for (let i = folge.length - 1; i >= 0; i--) {
    const id = folge[i];
    const entry = S.history[id];
    if (!entry || !entry[fromKey].length || !getPage(id)) {
      folge.splice(i, 1);                 // wirklich tot – weg damit
      continue;
    }
    // Ein Schritt aus einem anderen Heft bleibt liegen, wo er ist
    if (!_seiteImAktivenHeft(id)) continue;
    return id;
  }
  /* Rückfall auf die offene Seite – für Schritte, die vor dieser
     Fassung gesichert wurden und deshalb in keiner Liste stehen. */
  const id = S.activePgId;
  const entry = id ? S.history[id] : null;
  return (entry?.[fromKey].length && getPage(id)) ? id : null;
}

function _stepHistory(fromKey, toKey, emptyMsgKey) {
  /* Ohne Schreibrecht wird auch nichts zurückgenommen. Die Werkzeuge sind
     dann aus, aber das Tastenkürzel hört niemand ab – und die Änderung
     ginge örtlich durch, ohne je gespeichert zu werden. */
  if (S.readOnly) {
    toast((typeof t === 'function' && t('sharedNoRight')) || 'Kein Schreibrecht.', true);
    return false;
  }

  const vonFolge = (fromKey === 'undo') ? _schrittFolge : _redoFolge;
  const zuFolge = (fromKey === 'undo') ? _redoFolge : _schrittFolge;

  let pgId = _naechsteSchrittSeite(vonFolge, fromKey);
  if (!pgId) {
    toast(t(emptyMsgKey) || (fromKey === 'undo' ? 'Nichts zum Rückgängigmachen.' : 'Nichts zum Wiederholen.'));
    return false;
  }

  S._isUndoingOrRedoing = true;
  const angefasst = [];
  let gruppe = null;

  try {
    /* Die ganze Gruppe: ein Überlauf hat zwei Seiten geändert, und nur
       eine zurückzunehmen hiesse, den Text danach doppelt zu haben. */
    do {
      const info = getPage(pgId);
      const entry = _historyEntry(pgId);
      if (!info || !entry || !entry[fromKey].length) break;

      const snap = entry[fromKey].pop();
      /* Die letzte Erwähnung dieser Seite streichen – sie muss nicht mehr
         am Ende stehen, seit Schritte anderer Hefte übersprungen werden. */
      const stelle = vonFolge.lastIndexOf(pgId);
      if (stelle > -1) vonFolge.splice(stelle, 1);
      if (gruppe === null) gruppe = snap.gruppe;

      // Aktuellen Stand auf die Gegenseite legen, damit es umkehrbar bleibt
      const jetzt = _snapshotPageState(info.page);
      jetzt.gruppe = snap.gruppe;
      entry[toKey].push(jetzt);
      zuFolge.push(pgId);
      angefasst.push(pgId);

      _applyPageSnapshot(info.page, snap);

      // Gehört der nächste Schritt noch zur selben Gruppe?
      const weiter = _naechsteSchrittSeite(vonFolge, fromKey);
      const naechster = weiter ? S.history[weiter][fromKey] : null;
      pgId = (naechster?.length
        && naechster.at(-1).gruppe === gruppe) ? weiter : null;
    } while (pgId);
  } catch (err) {
    console.error('[History] Schritt fehlgeschlagen:', err);
    return false;
  } finally {
    S._isUndoingOrRedoing = false;
    /* Tipp-Zusammenfassung zurücksetzen, sonst verschluckt der nächste
       Tastendruck seinen eigenen Sicherungspunkt. */
    for (const id of angefasst) delete _lastTypingSnapshot[id];
  }

  /* Auf die Seite sehen, an der wirklich etwas geschehen ist – sonst
     nimmt Strg+Z etwas zurück, das gar nicht im Bild steht. */
  if (angefasst.length && S.activePgId !== angefasst[0]) {
    const pgEl = E('pg-scroll')?.querySelector('[data-pgid="' + angefasst[0] + '"]');
    if (pgEl) {
      setActivePg(angefasst[0]);
      pgEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  /* Die Auswahl hält noch die Dinge von vor dem Schritt – sie muss zu
     denen, die jetzt auf dem Blatt liegen (canvas/objects.js,
     canvas/strokeSelect.js). */
  if (angefasst.length) {
    if (typeof window.objektAuswahlNachVerlauf === 'function') window.objektAuswahlNachVerlauf();
    if (typeof window.strichAuswahlNachVerlauf === 'function') window.strichAuswahlNachVerlauf();
  }

  updateUndoRedoUI();
  renderSideTree();
  if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
  return true;
}

function undoPage() { return _stepHistory('undo', 'redo', 'undoNothing'); }
function redoPage() { return _stepHistory('redo', 'undo', 'redoNothing'); }


/* HOME GRID, CTX MENU, NB MODAL moved to ui/homeGrid.js */

/* ── OPEN NOTEBOOK ── */
/**
 * @param {string} id
 * @param {{pageId?: string}} [opts] Sprungziel, z. B. aus der Suche.
 *   Es sticht die Merkstelle: die Seite MUSS danach zu sehen sein,
 *   notfalls wird dafür der Ausschnitt gewechselt.
 */
function openNotebook(id, opts = {}) {
  // Ein geteiltes Dokument, das noch lädt, soll danach nicht hierher springen
  if (typeof window.brichGeteiltesOeffnenAb === 'function') window.brichGeteiltesOeffnenAb();
  S.activeNbId = id; const nb = getNb();
  /* Die PDFs des vorigen Hefts freigeben – sonst hängen die Dokumente
     samt Puffern am Speicher, bis die App zugemacht wird. */
  if (window.PdfSeiten) PdfSeiten.reset(id);
  /* Unterlagen gehoeren zu EINEM Heft (ui/griffbereit.js). Der Wechsel
     holt die des neuen und raeumt die des vorigen weg – und stoesst
     zugleich das Vorladen an, damit die erste Unterlage schon
     bereitsteht, wenn jemand sie braucht. */
  if (window.Griffbereit) Griffbereit.neuLaden();

  // Ein eigenes Heft ist immer beschreibbar. Ohne diese Zeile bliebe der
  // Nur-Lese-Modus hängen, wenn vorher ein fremdes Dokument offen war.
  // Für geteilte Dokumente hat ui/sharedDocs.js den Zustand schon gesetzt.
  if (typeof isSharedNotebook === 'function' && !isSharedNotebook(nb)) {
    applyReadOnlyChrome(false, null);
  }

  /* Für den Vorschlag auf der Startseite (core/heftRhythmus.js). Ein
     geteiltes Dokument steht nicht im eigenen Regal und zählt nicht –
     beendet aber den Besuch des vorigen Hefts. */
  if (typeof beginneHeftBesuch === 'function') {
    if (typeof isSharedNotebook === 'function' && isSharedNotebook(nb)) beendeHeftBesuch();
    else beginneHeftBesuch(id);
  }

  showJournal(nb);
  /* Sicherheitsnetz: normalerweise ist das Heft schon beim Laden umgestellt
     (core/init.js, core/cloudSync.js). Ein Heft, das auf anderem Weg
     hereinkommt, wird hier nachgezogen – die Funktion tut nichts, wenn
     bereits umgestellt. */
  normalizeNotebook(nb);
  getSections(nb);
  /* Die Bilder darin verlustfrei kleiner packen – im Leerlauf und erst,
     wenn das Aufschlagen vorbei ist (core/importExport.js). */
  if (typeof bilderImHeftPacken === 'function') setTimeout(() => bilderImHeftPacken(nb), 4000);

  /* ── Da weitermachen, wo man aufgehört hat ──────────────────────────
     Seite und Ausschnitt stehen örtlich (core/settings.js), nicht im
     Heft: bei einem geteilten Dokument ist beides Sache jedes Einzelnen.
     Beides wird geprüft, bevor es gilt – ein Abschnitt kann inzwischen
     gelöscht, eine Seite verschoben oder weg sein. */
  const merk = (typeof getNotebookView === 'function') ? getNotebookView(nb.id) : {};
  if (typeof merk.secId === 'string') nb.activeSecId = merk.secId;

  /* Ohne gültigen Ausschnitt werden ALLE Seiten gezeigt. Das ist der
     Normalfall: früher musste immer ein Abschnitt offen sein, heute ist
     das Heft eine durchgehende Folge und der Filter die Ausnahme. */
  if (nb.activeSecId && !nb.sections.find(s => s.id === nb.activeSecId)) nb.activeSecId = '';

  /* Ein Sprungziel aus der Suche geht vor. Verbirgt der gemerkte
     Ausschnitt die gesuchte Seite, wird er gewechselt – sonst führte der
     Treffer sichtbar ins Leere. */
  const ziel = opts.pageId
    ? notebookPages(nb).find(p => String(p.id) === String(opts.pageId))
    : null;
  if (ziel) {
    const jetzt = activeSection(nb);
    const zuSehen = jetzt ? pagesOfSec(jetzt, nb) : notebookPages(nb);
    if (!zuSehen.some(p => p.id === ziel.id)) nb.activeSecId = ziel.secId || '';
  }

  const sec = activeSection(nb);
  // Nur anspringen, wenn die Seite im gezeigten Ausschnitt auch vorkommt
  const sichtbar = sec ? pagesOfSec(sec, nb) : notebookPages(nb);
  const start = ziel ? ziel.id
    : (sichtbar.some(p => String(p.id) === String(merk.pageId || '')) ? merk.pageId : null);

  openSection(sec, start);
  renderSideTree();

  /* Ist dieses Heft freigegeben, wird daraus jetzt eine Live-Sitzung –
     auch beim Besitzer. Läuft im Hintergrund weiter; bis der Raum steht,
     verhält sich das Heft ganz gewöhnlich (ui/sharedDocs.js). */
  if (typeof window.onNotebookOpened === 'function') window.onNotebookOpened(nb);

  /* Der Zähler unten links gehört zu DIESEM Heft. Ohne den Anstoß hier
     stünde nach dem Wechsel noch der Umfang des vorigen da – und das
     eine Sekunde lang, bis der Takt in ui/wordCount.js ihn einholt. */
  if (typeof window.refreshWordCount === 'function') window.refreshWordCount(true);
}

/* ── OPEN SECTION (renders its pages) ── */
/**
 * Zeichnet das Heft – wahlweise nur einen Ausschnitt.
 *
 * @param {object|null} sec  Abschnitt, auf den eingeschränkt wird.
 *                           **null zeigt alle Seiten** – das ist der
 *                           Normalfall, seit Abschnitte Etiketten sind.
 * @param {string|null} scrollToPgId
 *
 * Früher hieß das „Abschnitt öffnen", und ein leerer Abschnitt bekam
 * ungefragt eine Seite angelegt. Beides ist entfallen: ein Etikett, das
 * gerade auf keiner Seite klebt, ist in Ordnung und darf nicht dazu
 * führen, dass Seiten entstehen.
 */
/* ══════════════════════════════════════════════════════════════════════
   GROSSE HEFTE: ERST DIE SEITE IM BLICK, DANN DER REST

   Jede Seite bekommt beim Aufbau ihre Zeichenfläche, ihren Text, ihre
   Objekte und Menüs – je nach Rechner 10 bis 40 ms. Bei 124 Seiten
   dauerte das Öffnen so über fünf Sekunden, und so lange stand die App
   still, bevor auch nur die Animation begann (ui/heftZoom.js).

   Jetzt entstehen sofort nur die Seite, auf der das Heft aufgeht, und
   ihre Nachbarn. Alle anderen stehen zunächst als leere Seite gleicher
   Größe da (.j-page-platz) – so stimmen Rollbalken und Lage – und werden
   danach in kleinen Schritten gebaut, wenn die App gerade nichts zu tun
   hat, von der offenen Seite aus nach außen.

   >>> Was dabei sicher bleibt <<<
     · Ein Platzhalter ist keine .j-page. Alles, was über die Seiten im
       Fenster geht (syncAll beim Sichern, die Nummern, die Suche), sieht
       nur gebaute Seiten – und lässt die Daten der übrigen unberührt.
     · Hat jemand in der Zwischenzeit Striche einer noch nicht gebauten
       Seite in S.strokeHistory gelegt (Verschieben, Live-Abgleich),
       bleiben sie: appendPageDOM würde sie sonst aus page.inkStrokes
       überschreiben.
     · Wird der Ausschnitt neu aufgebaut (anderer Abschnitt, anderes
       Heft), hört der alte Aufbau auf (_seitenBau).
     · Kleine Hefte entstehen wie bisher auf einmal – dort lohnt sich
       nichts, und Prüfungen, die gleich danach auf Seiten zugreifen,
       finden alles vor.
   ══════════════════════════════════════════════════════════════════════ */
const SEITEN_AUF_EINMAL = 12;
const SEITEN_NACHBARN = 2;
let _seitenBau = 0;
let _seitenRest = null;   // () => void – baut den Rest sofort fertig

function baueSeiten(pages, startPgId) {
  const lauf = ++_seitenBau;
  _seitenRest = null;
  if (pages.length <= SEITEN_AUF_EINMAL) {
    for (let i = 0; i < pages.length; i++) appendPageDOM(pages[i], i);
    return;
  }
  const wrap = E('pages-wrap');
  const start = Math.max(0, pages.findIndex(p => String(p.id) === String(startPgId)));
  const platz = new Map();
  for (let i = 0; i < pages.length; i++) {
    if (Math.abs(i - start) <= SEITEN_NACHBARN) { appendPageDOM(pages[i], i); continue; }
    const d = document.createElement('div');
    d.className = 'j-page-platz';
    d.style.width = (pages[i].w || CFG.PAGE_W) + 'px';
    d.style.height = (pages[i].h || CFG.PAGE_H) + 'px';
    wrap.appendChild(d);
    platz.set(i, d);
  }
  const reihe = [...platz.keys()].sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || a - b);

  const baueEine = () => {
    const i = reihe.shift();
    const ph = platz.get(i);
    if (!ph || !ph.isConnected) return;
    const page = pages[i];
    const schonDa = S.strokeHistory[page.id];
    appendPageDOM(page, i);
    ph.replaceWith(wrap.lastElementChild);
    if (schonDa) S.strokeHistory[page.id] = schonDa;
  };
  const schritt = (frist) => {
    if (lauf !== _seitenBau) return;
    /* >>> Nicht während das Heft aufgeht <<<
       requestIdleCallback mit timeout läuft nach 80 ms auch dann, wenn
       keine Ruhe ist – und das fiel genau in den Zoom beim Öffnen
       (ui/heftZoom.js). Eine Seite mit viel Handschrift brauchte 36 ms;
       im Trace waren das verlorene Bilder mitten in der Bewegung. Solange
       der Zoom läuft, wird nur gewartet; danach geht es weiter wie sonst. */
    if (document.body.classList.contains('zoom-oeffnet')) { setTimeout(plane, 60); return; }
    // Mindestens eine Seite je Schritt, sonst so viele, wie die Ruhezeit hergibt
    do { baueEine(); } while (reihe.length && frist?.timeRemaining && frist.timeRemaining() > 12);
    if (reihe.length) plane();
    else _seitenRest = null;
  };
  const plane = () => (typeof requestIdleCallback === 'function'
    ? requestIdleCallback(schritt, { timeout: 80 })
    : setTimeout(schritt, 0));
  _seitenRest = () => { if (lauf !== _seitenBau) return; while (reihe.length) baueEine(); _seitenRest = null; };
  plane();
}

/* Für alles, was sofort ALLE Seiten im Fenster braucht */
window.alleSeitenBauen = () => { if (_seitenRest) _seitenRest(); };

function openSection(sec = null, scrollToPgId = null) {
  const nb = getNb(); if (!nb) return;
  nb.activeSecId = sec ? sec.id : '';
  // Der gewählte Ausschnitt gilt auch beim nächsten Öffnen des Hefts
  if (typeof rememberNotebookView === 'function') {
    rememberNotebookView(nb.id, { secId: nb.activeSecId });
  }
  let pages = visiblePages(nb);

  // Ein Heft ganz ohne Seiten gibt es nicht – ein leerer AUSSCHNITT schon.
  if (!pages.length && !S.readOnly && !notebookPages(nb).length) {
    insertPageInto(nb, sec, makePage(sec?.defaultBg || nb.defaultBg || 'ruled'));
    pages = visiblePages(nb);
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
  }
  E('pages-wrap').replaceChildren(); S.strokeHistory = {};
  // Beobachtung zurücksetzen, bevor die Seiten neu aufgebaut werden
  if (window.PageCanvases) PageCanvases.reset();
  baueSeiten(pages, scrollToPgId);
  renumberVisiblePages();
  // Im Nur-Lese-Modus kann ein Abschnitt leer bleiben, weil keine Seite
  // nachgelegt wird – dann gibt es auch keine aktive Seite.
  if (pages.length) setActivePg(scrollToPgId || pages[0].id);
  updateUndoRedoUI();
  E('pg-scroll').scrollTop = 0;
  setupScrollAutoPage();
  renderSideTree();
  requestAnimationFrame(() => {
    /* >>> Erst einpassen, dann messen <<<
       Im Hochformat gehört die Seite auf die Breite des Schirms
       (core/zoom.js). Das lief bisher nur beim Umklappen und beim Zoomen –
       wer die App im Tablet-Modus startet und ein Heft öffnet, bekam
       deshalb die Grundgröße und musste selbst zurechtrücken. Die
       Rollhöhe braucht den gültigen Zoom ohnehin (core/zoom.js). */
    _applyZoom();
    rollhoeheNachrechnen();
    if (scrollToPgId) {
      const pgEl = E('pages-wrap').querySelector('[data-pgid="' + scrollToPgId + '"]');
      if (pgEl) {
        // Find absolute top handling standard zoom offset
        pgEl.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }
  });
}

/* SIDE TREE rendering and SECTION MANAGER moved to ui/sidebar.js */

/**
 * Schreibt hier gerade jemand anderes?
 *
 * In einem geteilten Dokument gehören die Zeile, an der eine Person
 * schreibt, und die darauf folgende ihr allein (ui/collab.js). Fasst
 * jemand anderes sie an, geschieht nichts – und er bekommt gesagt, warum.
 *
 * Ohne Live-Sitzung ist das immer false, der Editor verhält sich dann
 * genau wie zuvor.
 */
function lockedHere(page, textDiv, inputType) {
  if (!window.Collab || typeof Collab.editBlockedBy !== 'function') return false;
  const person = Collab.editBlockedBy(page.id, textDiv, inputType);
  if (!person) return false;
  Collab.warnLocked(person);
  return true;
}

/* ══════════════════════════════════════════════════════════
   FREIGABE-ZEICHEN AM SEITENKOPF

   Zeigt im geöffneten Heft, dass es weitergegeben wurde: ein Mensch,
   wenn die anderen mitschreiben dürfen, sonst ein Auge für „nur lesen".

   Die Auskunft kommt aus der örtlichen Merkliste (ui/share.js) – der
   Seitenaufbau soll nicht auf Firestore warten müssen. Was die
   Eingeladenen dürfen, steht allerdings nur dort; ui/share.js schreibt
   es deshalb als `access` mit, sobald das Freigabefenster offen war.
   ══════════════════════════════════════════════════════════ */
const SHARE_MARK_SVG = {
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  view: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'
};

/** 'edit', 'view' oder null (nicht freigegeben) für das offene Heft. */
function shareMarkFor(nb) {
  // Ein fremdes Dokument hat man nicht selbst freigegeben – dort kein Zeichen
  if (!nb) return null;
  if (typeof isSharedNotebook === 'function' && isSharedNotebook(nb)) return null;

  const entry = typeof window.notebookShareEntry === 'function'
    ? window.notebookShareEntry(nb.id)
    : null;
  if (!entry || !(entry.docId || entry.shareId)) return null;

  /* 'off' heißt: das Dokument gibt es zwar noch, aber es führt niemand mehr
     hinein – kein Link, niemand eingeladen. Dann ist es auch nicht mehr
     freigegeben und bekommt kein Zeichen. */
  if (entry.access === 'off') return null;
  if (entry.access === 'view' || entry.access === 'edit') return entry.access;

  // Noch kein `access` gemerkt: die alte Lesekopie ist immer nur lesbar,
  // sonst entscheidet das Linkrecht.
  if (!entry.docId && entry.shareId) return 'view';
  return entry.linkMode === 'view' ? 'view' : 'edit';
}

/* Die Klasse ist wählbar, weil dasselbe Zeichen an zwei Orten steht: auf
   dem hellen Papier des Seitenkopfs und auf der dunklen Karte der
   Übersicht. Die Farbe muss dort jeweils eine andere sein. */
function shareMarkHTML(mark, cls = 'j-share-mark') {
  if (!mark) return '';
  const label = mark === 'view'
    ? (t('shareMarkView') || 'Freigegeben – andere können nur lesen')
    : (t('shareMarkEdit') || 'Freigegeben – andere können mitschreiben');
  return '<span class="' + cls + '" title="' + label + '">' + SHARE_MARK_SVG[mark] + '</span>';
}

/** Nach dem Freigeben oder Aufheben die Zeichen nachziehen, ohne alles neu
    aufzubauen – ui/share.js ruft das auf. */
function refreshPageShareIcons() {
  const mark = shareMarkFor(getNb());
  for (const left of document.querySelectorAll('.j-page-left')) {
    left.querySelector('.j-share-mark')?.remove();
    if (mark) left.insertAdjacentHTML('beforeend', shareMarkHTML(mark));
  }
}
window.refreshPageShareIcons = refreshPageShareIcons;

/* ══════════════════════════════════════════════════════════
   PAGE DOM
   ══════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════════════
   DER SEITENEDITOR AN EINER SEITE (src/editor/seitenEditor.js)

   Hier hängt er an dieselben Wege wie der alte Editor: der Verlauf für
   Strg+Z, die Zeilensperre der Live-Zusammenarbeit, uebernimmText für
   Heft, Mitschreiber und Sichern, und Bilder aus der Zwischenablage.
   ══════════════════════════════════════════════════════════════════════ */
function baueSeitenEditor(textDiv, page) {
  /* Der Sicherungspunkt, den der laufende Schritt angelegt hat – falls er
     sich als leer herausstellt (ohneAenderung) */
  let eben = null;
  return SeitenEditor.erstelle(textDiv, {
    html: page.textContent,
    nurLesen: () => !!S.readOnly,
    /* Im Zeichenmodus gehört der Druck dem Stift, nicht dem Text */
    darfKlicken: () => S.mode === 'cursor',
    /* Ein Klick auf das Sperrband eines anderen setzt nichts – dieselbe Antwort wie für Stift und
       Finger in canvas/input.js, und mit demselben Hinweis, wem die Zeile gehört */
    klickGesperrt(e) {
      if (!window.Collab || typeof Collab.trifftSperrband !== 'function') return false;
      const wer = Collab.trifftSperrband(e.clientX, e.clientY, textDiv.closest('[data-pgid]'));
      if (!wer) return false;
      if (typeof Collab.markeWeg === 'function') Collab.markeWeg(textDiv);
      if (typeof Collab.warnLocked === 'function') Collab.warnLocked(wer);
      return true;
    },

    /* Vor der Änderung sichern – page.textContent ist hier noch der alte
       Stand. Eingesetztes wird ein eigener Schritt, Getipptes wird
       zusammengefasst (siehe EIGENER_SCHRITT). */
    vorDemAendern(tr) {
      if (S._isUndoingOrRedoing) return true;
      // Übergelaufenes von der Seite davor: der Sicherungspunkt steht schon (seitenUeberlauf)
      if (tr.getMeta('ohneVerlauf')) return true;
      if (lockedHere(page, textDiv, tr.getMeta('eingabeArt') || 'insertText')) return false;
      const art = tr.getMeta('uiEvent');
      const vorher = (S.history[page.id] && S.history[page.id].undo.length) || 0;
      if (art === 'paste' || art === 'drop' || art === 'cut') pushEinfuegeHistory(page);
      else pushTypingHistory(page);
      const stapel = S.history[page.id] && S.history[page.id].undo;
      eben = (stapel && stapel.length > vorher) ? stapel.at(-1) : null;
      return true;
    },

    /* Der Schritt änderte am Heft nichts: sein Sicherungspunkt kommt wieder
       herunter, und das nächste Tippen beginnt einen eigenen. */
    ohneAenderung() {
      const stapel = S.history[page.id] && S.history[page.id].undo;
      if (eben && stapel && stapel.at(-1) === eben) {
        popPageHistory(page.id);
        delete _lastTypingSnapshot[page.id];
      }
      eben = null;
    },

    beimAendern() {
      eben = null;
      S._lastPgAction = S._lastPgAction || {};
      S._lastPgAction[page.id] = 'text';
      uebernimmText(page, textDiv);
      updateUndoRedoUI();
      scheduleSideTree();
      maybeAutoPage();
      // Was unten übers Blatt ragt, läuft auf der nächsten Seite weiter
      checkPageOverflow(textDiv, page);
    },

    /* Getipptes wird schon hier abgewiesen – der Browser schriebe es sonst
       selbst in den DOM, bevor vorDemAendern gefragt wird */
    vorEingabe: (art) => !lockedHere(page, textDiv, art),

    /* Ein Bild aus der Zwischenablage wird ein Objekt auf der Seite */
    beimEinfuegen(e) {
      const daten = e.clipboardData || window.clipboardData;
      if (!daten || typeof zwischenablageHatBild !== 'function' || !zwischenablageHatBild(daten)) return false;
      e.preventDefault();
      fuegeBilderAusZwischenablage(daten, page)
        .catch(err => console.warn('[App] Bild einsetzen:', err?.message || err));
      return true;
    }
  });
}

/** Das Datum im Seitenkopf: „13. Nov. 2026“ – ausgeschrieben und ruhig,
    statt „13.11.26“ in Schreibmaschinenschrift. */
function fmtKopf(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const sprache = (typeof getLanguage === 'function' && getLanguage()) || 'de';
  return d.toLocaleDateString(sprache, { day: 'numeric', month: 'short', year: 'numeric' });
}

function appendPageDOM(page, index) {
  const nb = getNb(); const activeSec = nb.sections?.find(s => s.id === nb.activeSecId); const bgId = page.bg || activeSec?.defaultBg || nb.defaultBg;
  const lh = lhForBg(bgId); const pt = ptForBg(bgId);
  const targetW = page.w || CFG.PAGE_W;
  const targetH = page.h || CFG.PAGE_H;

  const div = document.createElement('div'); div.className = 'j-page bg-' + bgId; div.dataset.pgid = page.id;
  div.style.width = targetW + 'px'; div.style.minHeight = targetH + 'px';
  const hdr = document.createElement('div'); hdr.className = 'j-page-hdr';
  /* Seitenzahl und Freigabe-Zeichen bleiben zusammen in einer Gruppe –
     sonst zöge das space-between des Kopfes das Zeichen in die Mitte. */
  /* Die Nummer kommt aus dem Heft, nicht aus der Zeichenschleife: sie muss
     dieselbe bleiben, gleich wie viele Seiten gerade gezeigt werden.
     renumberVisiblePages() rechnet mit derselben Quelle. */
  const pageNo = pageNumberOf(nb, page.id) || (index + 1);
  const sec = findSecForPage(page.id, nb);
  /* Der Farbstreifen sitzt als Rand am Seitenkopf und wird ueber eine
     Veraenderliche eingefaerbt – dasselbe Verfahren wie --nb-color bei den
     Karten der Startseite. Ohne Abschnitt bleibt der Kopf, wie er war. */
  if (sec) div.style.setProperty('--sec-color', colorForSection(sec));
  /* Ohne Abschnitt tragen Strich und Tropfen die Farbe des Hefts
     (css/neuentwurf.css, DER SEITENKOPF) – sonst fehlte der Knopf für
     die Abschnittswahl gerade dort, wo noch keiner gewählt ist. */
  if (nb.color) div.style.setProperty('--nb-farbe', nb.color);
  hdr.classList.toggle('has-sec', !!sec);

  /* ══ DER SEITENKOPF (Entwurf E, 13. 11. 2026) ═══════════════════════
     Oben links ein Tropfen in der Abschnittsfarbe – er IST der Knopf für
     den Abschnitt –, rechts leise Datum · Seitenzahl und das ⋯. Vorher
     standen fünf kleine Dinge in fünf Stilen verteilt („sehr chaotisch“).

     Nur das Aussehen ist neu: der Kopf ist so hoch wie vorher, Linien und
     Textanfang liegen, wo sie lagen. Alte Seiten bekommen den neuen Kopf
     beim Aufschlagen, ihr Inhalt rührt sich nicht.

     .j-page-left heisst so aus Zeiten, als die Gruppe links stand; sie
     trägt weiter Seitenzahl, Freigabe-Zeichen (refreshPageShareIcons) und
     die Mitschreiber (ui/collab.js), steht jetzt aber rechts. */
  hdr.innerHTML = '<button class="pg-sec-btn pg-tropfen">'
    + '<svg viewBox="0 0 86 34" width="86" height="34" aria-hidden="true">'
    + '<path d="M0 0 H86 V3 C58 3 47 16 27 21.5 C14 25.2 0 24 0 34 Z" fill="currentColor"/>'
    + '</svg></button>'
    + '<span class="j-page-date">' + fmtKopf(page.date) + '</span>'
    + '<span class="j-page-punkt" aria-hidden="true">·</span>'
    + '<span class="j-page-left"><span class="j-page-num">' + pageNo + '</span>'
    + shareMarkHTML(shareMarkFor(nb)) + '</span>'
    + '<span class="j-page-actions">'
    + '<button class="pg-menu-btn" title="' + t('pageOptions') + '">⋯</button>'
    + '</span>';
  hdr.querySelector('.j-page-num').title = t('pageNo').replace('{n}', String(pageNo));
  // Als Eigenschaft: der Abschnittsname ist fremder Text (siehe sidebar.js)
  const tropfen = hdr.querySelector('.pg-sec-btn');
  tropfen.title = sec ? t('sectionOf').replace('{name}', sec.name) : t('setSection');
  tropfen.setAttribute('aria-label', tropfen.title);
  // Umschalten statt wieder aufmachen – siehe die Heftkarte in ui/homeGrid.js
  hdr.querySelector('.pg-menu-btn').addEventListener('pointerdown', e => e.stopPropagation());
  hdr.querySelector('.pg-menu-btn').addEventListener('click', e => {
    e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect();
    if (E('pg-ctx-menu').style.display !== 'none' && _pgCtxPage === page) { hidePgCtxMenu(); return; }
    showPgCtxMenu(r.left, r.bottom + 4, page, div);
  });
  hdr.querySelector('.pg-sec-btn').addEventListener('click', e => {
    e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect();
    showPgSectionMenu(r.left, r.bottom + 4, page);
  });
  hdr.style.pointerEvents = 'auto';
  div.appendChild(hdr);
  /* Eine Seite aus einem PDF trägt kein Bild, sondern einen Verweis auf
     die Datei im Heft. Sie bekommt eine leere Fläche, die beim Ansehen
     gefüllt wird – in der Auflösung, die der Zoom gerade verlangt
     (core/pdfSeiten.js). */
  if (window.PdfSeiten && PdfSeiten.hat(page)) {
    const flaeche = document.createElement('canvas');
    flaeche.className = 'j-page-bgcanvas';
    flaeche.style.cssText = BGIMG_STIL;
    div.style.backgroundImage = 'none';
    div.style.backgroundColor = '#fff';
    div.appendChild(flaeche);
    // Nach dem Einhängen, sonst hat die Fläche noch keine Maße
    requestAnimationFrame(() => PdfSeiten.zeichne(div, page));
  } else if (page.bgImg) {
    const bgImgEl = document.createElement('img');
    // Die Klasse ist der Griff für _applyPageSnapshot – ohne sie liesse
    // sich das Bild beim Rückgängigmachen nicht wiederfinden.
    bgImgEl.className = 'j-page-bgimg';
    bgImgEl.src = page.bgImg;
    bgImgEl.style.cssText = BGIMG_STIL;
    // hide default page pattern if we have a full page image
    div.style.backgroundImage = 'none';
    div.style.backgroundColor = '#fff';
    div.appendChild(bgImgEl);
  }

  const canvas = makeCanvas(targetW, targetH);
  canvas.style.pointerEvents = S.mode === 'cursor' ? 'none' : 'auto';
  div.appendChild(canvas);

  const objLayer = document.createElement('div');
  objLayer.className = 'j-objects';
  div.appendChild(objLayer);

  // Nur-lesen-Fall: ein geteiltes Dokument ohne Bearbeitungsrecht. Vorher
  // war jede Seite ausnahmslos beschreibbar.
  const textDiv = document.createElement('div'); textDiv.className = 'j-text';
  textDiv.contentEditable = S.readOnly ? 'false' : 'true';
  textDiv.spellcheck = !S.readOnly;
  textDiv.dataset.ph = (index === 0 && !S.readOnly) ? 'Tippe hier…' : '';
  const rightPad = rightPadForBg(bgId);
  // --lh reist mit: die Tabellenzellen richten ihre Hoehe danach
  // (css/pages.css), damit eine Tabellenzeile eine Textzeile hoch ist
  textDiv.style.cssText = 'font-size:17px;font-family:' + S.fontFamily + ';color:' + S.textColor
    + ';--lh:' + lh + 'px'
    + ';line-height:' + lh + 'px;padding-top:' + pt + 'px'
    + ';top:' + topForBg(bgId) + 'px;left:72px;right:' + rightPad + 'px;bottom:24px'
    + ';pointer-events:' + (S.mode === 'cursor' ? 'auto' : 'none')
    + ';white-space:pre-wrap;word-wrap:break-word;overflow-wrap:break-word';
  if (window.SeitenEditor && SeitenEditor.aktiv()) {
    /* Der Seiteneditor (src/editor/) liest den Text selbst ein, bereinigt
       ihn dabei und ordnet die Kästen. Alles darunter bis zum Ende dieses
       Blocks ist der alte Weg. */
    baueSeitenEditor(textDiv, page);
  } else {
  // Fremder Seitentext geht immer durch die Bereinigung (core/sanitize.js)
  textDiv.innerHTML = sanitizePageHtml(page.textContent);
  /* Die Breite der frei stehenden Absätze steht nicht im Heft – sie
     ergibt sich aus der Lage der Nachbarn (canvas/text.js). Ohne diesen
     Aufruf liefen sie nach dem Öffnen ineinander, bis jemand tippt.

     Ein Bild später, weil die Seite hier noch gebaut wird: solange sie
     nicht hängt, sind alle offsetLeft null und es gäbe nichts zu
     rechnen. */
  if (typeof ordneFreieAbsaetze === 'function') {
    requestAnimationFrame(() => ordneFreieAbsaetze(textDiv));
  }

  textDiv.querySelectorAll('h1,h2,h3').forEach(h => {
    const p = document.createElement('p');
    const level = h.tagName === 'H1' ? 1 : h.tagName === 'H2' ? 2 : 3;
    p.className = 'j-title-' + level;
    p.innerHTML = h.innerHTML;
    h.replaceWith(p);
  });
  }

  // Kommentar-Marken aus fremdem Text wiederfinden (noch bevor die
  // Kommentardaten im Heft sind – siehe core/comments.js)
  if (typeof ensureCommentsFromMarkers === 'function') ensureCommentsFromMarkers(div);

  const st = document.createElement('style');
  st.textContent = '[data-pgid="' + page.id + '"] .j-text p.j-title-1{font-size:' + Math.round(lh * .75) + 'px}[data-pgid="' + page.id + '"] .j-text p.j-title-2{font-size:' + Math.round(lh * .65) + 'px}[data-pgid="' + page.id + '"] .j-text p.j-title-3{font-size:' + Math.round(lh * .58) + 'px}[data-pgid="' + page.id + '"] .j-text h1{font-size:' + Math.round(lh * .75) + 'px}[data-pgid="' + page.id + '"] .j-text h2{font-size:' + Math.round(lh * .65) + 'px}[data-pgid="' + page.id + '"] .j-text h3{font-size:' + Math.round(lh * .58) + 'px}';
  div.appendChild(st);
  div.appendChild(textDiv);
  S.strokeHistory[page.id] = JSON.parse(JSON.stringify(page.inkStrokes || []));
  redrawStrokes(canvas, S.strokeHistory[page.id]);
  (page.objects || []).forEach(obj => placeObject(objLayer, obj, page));
  attachInput(canvas, textDiv, objLayer, page);
  /* Ein Klick ins Leere legt einen Absatz an, damit die Marke irgendwo
     stehen kann – aber nur VORLÄUFIG (canvas/text.js). Der erste
     Anschlag macht ihn endgültig, das Verlassen des Feldes räumt ihn
     weg. Ohne das hinterliesse jeder verirrte Klick einen leeren Absatz
     im Heft, im geteilten Dokument bei allen Beteiligten. */
  textDiv.addEventListener('blur', () => {
    if (textDiv._seitenEditor) return;   // der neue Editor räumt selbst auf
    if (typeof raeumeVorlaeufiges !== 'function') return;
    raeumeVorlaeufiges(textDiv);
  });

  textDiv.addEventListener('input', () => {
    if (textDiv._seitenEditor) return;   // meldet sich über beimAendern
    if (S._isUndoingOrRedoing) return;
    if (typeof markiereBleibend === 'function') markiereBleibend(textDiv);
    /* Auffangnetz für alles, was doch einen freien Absatz kopiert hat –
       Einfügen aus der Zwischenablage etwa (canvas/text.js). */
    if (typeof richteFreieAbsaetze === 'function') richteFreieAbsaetze(textDiv);
    /* Und die Breite: ein wachsender Absatz reicht nur bis zu seinem
       Nachbarn und bricht dort um, statt in ihn hineinzulaufen. */
    if (typeof ordneFreieAbsaetze === 'function') ordneFreieAbsaetze(textDiv);
    S._lastPgAction = S._lastPgAction || {};
    S._lastPgAction[page.id] = 'text';
    // Der Sicherungspunkt wird schon in 'beforeinput' gesetzt (pushTypingHistory),
    // dort ist der Text noch im Zustand vor der Änderung.
    updateUndoRedoUI();
    /* Ein <br>, das contenteditable hinterlassen hat, wird zu einem
       echten Umbruch – sonst löscht ihn die nächste Runde über
       textContent stillschweigend weg (canvas/text.js). */
    if (typeof normalisiereUmbrueche === 'function') normalisiereUmbrueche(textDiv);
    let guard = 0;
    while (guard < 4 && applyHangingIndentWrap(textDiv)) guard++;
    /* „1. " oder „- " am Zeilenanfang wird zur Aufzählung – wie in Word.
       Muss VOR dem Merken von page.textContent laufen, sonst ginge die
       Umwandlung erst beim nächsten Anschlag an die anderen raus. */
    if (typeof Lists !== 'undefined') Lists.autoFormat(textDiv);
    if (!isPlainTextEditable(textDiv)) {
      textDiv.querySelectorAll('h1,h2,h3,p.j-title-1,p.j-title-2,p.j-title-3').forEach(h => {
        const txt = h.textContent || '';
        const trimmed = txt.replace(/^[\s\u00A0]+/, '');
        if (trimmed !== txt) h.textContent = trimmed;
      });
    }
    /* Ins Heft, an die anderen und auf den Merkzettel fürs Sichern – über
       uebernimmText, damit alle drei zusammen geschehen. Die Greifstreifen
       an den Spalten bleiben dabei draussen (core/tables.js): sie sind
       Bedienteil, kein Inhalt, und wüchsen sonst bei jedem Abgleich nach. */
    uebernimmText(page, textDiv);
    // Nicht bei jedem Anschlag den ganzen Baum neu bauen
    scheduleSideTree();
    maybeAutoPage();
    checkPageOverflow(textDiv, page);
    if (window._showWhitespaceDebug) updateWhitespaceDebugOverlays();
  });
  /* Vor der Änderung sichern – hier ist der Text noch im alten Zustand.
     pushTypingHistory fasst schnelles Tippen zu einem Schritt zusammen.

     Davor steht die Zeilensperre: schreibt gerade jemand anderes an
     dieser Zeile, wird die Eingabe abgewiesen. Der Ort dafür ist
     'beforeinput', weil hier noch nichts geschehen ist – bei 'input'
     stünde die Änderung schon im Text und wäre über Yjs längst
     unterwegs. */
  textDiv.addEventListener('beforeinput', e => {
    if (textDiv._seitenEditor) return;   // dort über vorDemAendern
    if (S._isUndoingOrRedoing) return;
    /* Nur-lesen wird hier NOCH einmal geprüft, obwohl contenteditable
       schon auf false steht. Das Attribut wird beim Aufbau der Seite
       gesetzt; das Recht kann sich danach jederzeit ändern (der Besitzer
       stuft herab, der Besitzer verliert die Verbindung). Ein Riegel am
       Ereignis gilt unabhängig davon, wann er gebraucht wird. */
    if (S.readOnly) { e.preventDefault(); return; }
    if (lockedHere(page, textDiv, e.inputType)) { e.preventDefault(); return; }

    /* Eingesetztes bekommt einen eigenen Sicherungspunkt, Getipptes wird
       zusammengefasst – siehe der Kasten bei EIGENER_SCHRITT. */
    if (EIGENER_SCHRITT.has(e.inputType)) pushEinfuegeHistory(page);
    else pushTypingHistory(page);
  });
  textDiv.addEventListener('keydown', e => {
    if (textDiv._seitenEditor) return;   // Tasten sind dort Befehle auf dem Modell
    const commitPlainTextEdit = (nextText, nextCaret) => {
      textDiv.textContent = nextText;
      setPlainCaret(textDiv, nextCaret);
      textDiv.dispatchEvent(new Event('input', { bubbles: true }));
    };

    /* Tab und Enter schreiben weiter unten selbst in den Text, teils ohne
       Umweg über beforeinput (commitPlainTextEdit setzt textContent
       direkt). Ein solcher Schreibzugriff geht auch an contenteditable
       vorbei – ohne Recht darf er deshalb gar nicht erst anfangen.

       Die Rücktaste braucht hier nichts: sie geht nur in einer
       Aufzählung einen eigenen Weg, und der ist unten zweifach
       verriegelt (die Abfrage auf S.readOnly und noch einmal in
       core/lists.js). Sonst läuft sie über contenteditable und wird in
       'beforeinput' abgefangen. */
    if ((e.key === 'Tab' || e.key === 'Enter') && S.readOnly) {
      e.preventDefault();
      return;
    }

    // Dasselbe für die Zeilensperre des anderen
    if ((e.key === 'Tab' || e.key === 'Enter') && lockedHere(page, textDiv, 'insertText')) {
      e.preventDefault();
      return;
    }

    /* ══════════════════════════════════════════════════════════════════
       DER SICHERUNGSPUNKT FÜR TAB UND ENTER MUSS HIER ENTSTEHEN

       Sonst gibt es keinen. Der Sicherungspunkt sitzt in 'beforeinput'
       (pushTypingHistory) – aber für diese beiden Tasten fällt dort
       nichts an:

         · Jeder Zweig unten ruft e.preventDefault(). Damit ist das
           native 'beforeinput', das der Anschlag ausgelöst hätte, weg.
         · Geschrieben wird danach selbst – über execCommand oder über
           commitPlainTextEdit, das textContent unmittelbar setzt.
           execCommand löst in Chromium nur 'input' aus, kein
           'beforeinput'; commitPlainTextEdit löst ebenfalls nur 'input'
           aus.

       Gemessen: nach einem Enter stand in der Spur nur
       „keydown Enter, input insertParagraph" und der Verlauf war leer.
       Ein Umbruch liess sich deshalb NICHT zurücknehmen – Tippen und
       Löschen schon, was es umso verwirrender machte. Genau so gemeldet.

       pushTypingHistory und nicht pushEinfuegeHistory: ein Umbruch
       gehört zum Schreibfluss und soll mit dem Getippten davor in einem
       Schritt zusammengefasst werden, nicht jeder für sich. */
    if ((e.key === 'Tab' || e.key === 'Enter') && !e.ctrlKey && !e.metaKey) {
      pushTypingHistory(page);
    }

    /* ── In einer Tabelle gelten Word-Regeln (core/tables.js) ──────
       Tab in die nächste Zelle, in der letzten eine Zeile mehr; Enter
       bleibt in der Zelle. Muss VOR den Aufzählungen stehen: eine Liste
       in einer Tabellenzelle gibt es, und dann gewinnt die Tabelle –
       sonst rückte Tab die Aufzählung ein, statt die Zelle zu wechseln. */
    if (typeof handleTableKey === 'function' && !S.readOnly
        && (e.key === 'Tab' || e.key === 'Enter')) {
      if (handleTableKey(e)) {
        textDiv.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    }

    /* ── In einer Aufzählung gelten andere Regeln (core/lists.js) ──
       Tab rückt eine Ebene tiefer statt einen Tabulator zu setzen,
       Enter macht den nächsten Punkt und beendet auf einem leeren die
       Liste, die Rücktaste am Zeilenanfang nimmt die Einrückung zurück.
       Alles wie in Word. Trifft nichts davon zu, meldet Lists false und
       es bleibt beim bisherigen Verhalten. */
    if (typeof Lists !== 'undefined' && !S.readOnly) {
      let erledigt = false;
      if (e.key === 'Tab') erledigt = Lists.handleTab(e.shiftKey);
      else if (e.key === 'Enter' && !e.shiftKey) erledigt = Lists.handleEnter();
      else if (e.key === 'Backspace') {
        /* Erst fragen, ob es hier überhaupt um eine Liste geht: sonst
           würde die Sperre auch bei ganz gewöhnlichem Löschen ein
           zweites Mal warnen (das erste Mal in 'beforeinput'). */
        if (Lists.atListItemStart()) {
          if (lockedHere(page, textDiv, 'deleteContentBackward')) { e.preventDefault(); return; }
          erledigt = Lists.handleBackspace();
        }
      }
      if (erledigt) {
        e.preventDefault();
        setTimeout(() => checkPageOverflow(textDiv, page), 20);
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const caretOffset = getCaretTextOffset(textDiv);
      if (caretOffset !== null && isPlainTextEditable(textDiv)) {
        const raw = (textDiv.textContent || '').replace(/\r/g, '');
        const nextText = raw.slice(0, caretOffset) + '\t' + raw.slice(caretOffset);
        commitPlainTextEdit(nextText, caretOffset + 1);
      } else {
        document.execCommand('insertText', false, '\t');
        setTimeout(() => checkPageOverflow(textDiv, page), 20);
      }
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      const caretOffset = getCaretTextOffset(textDiv);
      if (caretOffset !== null) {
        /* Der Einzug der jetzigen Zeile – über einzugDerZeile, weil hier
           zwei verschiedene Masse aufeinandertrafen und die neue Zeile
           dadurch den Einzug einer ganz anderen bekam (canvas/text.js). */
        const indent = einzugDerZeile(textDiv);
        e.preventDefault();

        if (isPlainTextEditable(textDiv)) {
          const raw = (textDiv.textContent || '').replace(/\r/g, '');
          const nextText = raw.slice(0, caretOffset) + '\n' + indent + raw.slice(caretOffset);
          commitPlainTextEdit(nextText, caretOffset + 1 + indent.length);
        } else if (typeof beendeUeberschrift === 'function' && beendeUeberschrift(textDiv)) {
          /* Eine Überschrift hört mit ihrer Zeile auf: darunter beginnt
             ein neuer, gewöhnlicher Absatz (canvas/text.js). Der Einzug
             gilt weiter – er gehört zur Stelle, nicht zur Auszeichnung. */
          if (indent) document.execCommand('insertText', false, indent);
          setTimeout(() => checkPageOverflow(textDiv, page), 20);
        } else if (typeof imFreienAbsatz === 'function' && imFreienAbsatz(textDiv)) {
          /* ── Umbruch IN einem frei stehenden Absatz ──────────────────
             Ein Absatz, der frei auf dem Blatt steht (left/top, siehe
             canvas/text.js), ist ein Kästchen und keine Zeile im Fluss.
             Teilte man ihn, bekäme die zweite Hälfte Klasse und Lage der
             ersten mit – beide sässen genau aufeinander, der Text läge
             übereinander.

             Also wächst das Kästchen nach unten, statt sich zu teilen.
             Auf Papier ist es genauso: man schreibt unter der Zeile
             weiter, nicht in einem neuen Absatz. */
          document.execCommand('insertLineBreak');
          if (indent) document.execCommand('insertText', false, indent);
          setTimeout(() => checkPageOverflow(textDiv, page), 20);
        } else {
          document.execCommand('insertParagraph', false, null);
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0) {
            let currentBlock = sel.getRangeAt(0).startContainer;
            while (currentBlock && currentBlock.parentElement !== textDiv && currentBlock !== textDiv) {
              currentBlock = currentBlock.parentElement;
            }
            if (currentBlock && currentBlock.nodeType === 1 && currentBlock.className && typeof currentBlock.className === 'string' && currentBlock.className.includes('j-title')) {
              currentBlock.className = '';
            }
          }
          if (indent) {
            document.execCommand('insertText', false, indent);
          }
          setTimeout(() => checkPageOverflow(textDiv, page), 20);
        }
        return;
      }
    }
    if (e.key === 'Enter') setTimeout(() => checkPageOverflow(textDiv, page), 20);
  });
  textDiv.addEventListener('paste', e => {
    if (textDiv._seitenEditor) return;   // dort über beimEinfuegen
    e.preventDefault();
    if (S.readOnly) return;
    const daten = e.clipboardData || window.clipboardData;

    /* ── Ein Bild wird zum Objekt, kein Text ────────────────────────
       Und zwar VOR der Zeilensperre gefragt: ein Bild landet auf der
       Seite, nicht in der Zeile, an der ein anderer gerade schreibt.
       Es würde dort niemandem ins Gehege kommen.

       Ein Bildschirmfoto bringt nebenbei oft auch Text mit (die
       Anwendung legt beides in die Zwischenablage). Wer ein Bild
       kopiert hat, will das Bild – deshalb steht diese Frage zuerst
       und der Textzweig darunter kommt dann gar nicht mehr dran. */
    if (typeof zwischenablageHatBild === 'function' && zwischenablageHatBild(daten)) {
      fuegeBilderAusZwischenablage(daten, page)
        .then(n => { if (n) setTimeout(() => checkPageOverflow(textDiv, page), 20); })
        .catch(err => console.warn('[App] Bild einsetzen:', err?.message || err));
      return;
    }

    if (lockedHere(page, textDiv, 'insertFromPaste')) return;
    const text = daten.getData('text');
    if (!text) return;

    /* Der Einzug der jetzigen Zeile. Über einzugDerZeile und nicht mehr
       über innerText gegen getCaretTextOffset gerechnet: die beiden
       zählen die Zeilengrenzen verschieden, und der Einzug kam dadurch
       aus einer ganz anderen Zeile (canvas/text.js). Beim Einfügen wog
       das doppelt – er kam auf JEDE eingefügte Zeile. */
    const indent = einzugDerZeile(textDiv);

    // Apply indent to all subsequent lines
    const lines = text.split(/\r?\n/);
    const indented = lines.map((l, i) => (i === 0 ? l : indent + l)).join('\n');
    document.execCommand('insertText', false, indented);
    setTimeout(() => { checkPageOverflow(textDiv, page); renderSideTree(); }, 20);
  });
  /* Nur die Markierung umsetzen, nicht den ganzen Baum neu bauen. Hier
     stand renderSideTree() – bei hundert Seiten also ein vollstaendiger
     Neuaufbau je Seite, die beim Scrollen sichtbar wird. */
  const obs = new IntersectionObserver(entries => { if (entries[0].isIntersecting) { setActivePg(page.id); markActiveNavItem(); } }, { root: E('pg-scroll'), threshold: 0.4 }); obs.observe(div);
  updateUndoRedoUI();
  E('pages-wrap').appendChild(div);
  // Ab vielen Seiten werden weit entfernte Zeichenflächen entlastet
  if (window.PageCanvases) PageCanvases.observe(div);
  return div;
}

/* CANVAS drawing and INPUT handling moved to canvas/drawing.js and canvas/input.js */

/* ══════════════════════════════════════════════════════════════════════
   AM ENDE STEHT, WARUM KEINE SEITE MEHR KOMMT

   Eine neue Seite entsteht von selbst, sobald man ans Ende rollt – aber
   nur, wenn auf der letzten etwas steht (maybeAutoPage). Sonst bekäme
   man beim blossen Blättern einen Stapel leerer Blätter.

   Ohne ein Wort dazu sieht das aus, als sei die App am Ende hängen
   geblieben: man rollt weiter, und es geschieht nichts. Deshalb steht
   dort jetzt, woran es liegt.

   Er hängt am unteren Rand und nicht im Fluss: ein Element, das beim
   Rollen auftaucht und dabei die Rollhöhe ändert, schöbe genau das
   weg, was man gerade ansieht.
   ══════════════════════════════════════════════════════════════════════ */
function pruefeLetzteLeer() {
  const hinweis = E('letzte-leer');
  const sc = E('pg-scroll');
  if (!hinweis || !sc) return;

  const nb = getNb();
  const pages = nb ? visiblePages(nb) : [];
  const last = pages.at(-1);

  const amEnde = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 40;
  const zeigen = !S.readOnly && !!last && pageIsEmpty(last) && amEnde;

  /* Über dem Dock, wenn es unten steht – sonst lag der Hinweis genau
     darauf. Gemessen statt fest eingetragen: das Dock kann zugeklappt,
     zweizeilig (tb-umbruch) oder an einen anderen Rand gezogen sein
     (ui/dock.js), und dann gilt wieder der Abstand aus css/pages.css. */
  if (zeigen) {
    const dock = E('toolbar');
    const spalte = hinweis.offsetParent;
    let abstand = '';
    if (dock && spalte && dock.offsetParent
        && !/\bdock-(oben|links|rechts)\b/.test(dock.className)) {
      const frei = spalte.getBoundingClientRect().bottom - dock.getBoundingClientRect().top;
      if (frei > 0) abstand = Math.round(frei + 4) + 'px';
    }
    hinweis.style.bottom = abstand;
  }

  hinweis.style.opacity = zeigen ? '1' : '0';
}

function setupScrollAutoPage() {
  const sc = E('pg-scroll');
  if (!sc._hasScrollListener) {
    sc.addEventListener('scroll', () => {
      maybeAutoPage();
      pruefeLetzteLeer();
    }, { passive: true });
    sc._hasScrollListener = true;
  }
}
/* ── AUTO PAGE ──────────────────────────────────────────────────────
   >>> Warum hier mit dem Zoom multipliziert wird <<<
   offsetTop und offsetHeight sind LAYOUT-Werte und kennen die
   Transformation nicht; scrollTop dagegen zählt in dem, was man sieht.
   Beides wurde direkt verglichen – bei jeder Vergrösserung ausser 100 %
   lag die Schwelle deshalb woanders als gedacht. pages-wrap beginnt beim
   oberen Innenabstand, und von dort skaliert alles um den Faktor z. */
function maybeAutoPage() {
  if (S.readOnly) return;
  const nb = getNb(); if (!nb) return;
  const pages = visiblePages(nb);
  const last = pages.at(-1);
  if (!last || pageIsEmpty(last)) return;
  const wrap = E('pages-wrap');
  const lastEl = wrap.lastElementChild;
  if (!lastEl) return;
  const sc = E('pg-scroll');
  const z = typeof getZoom === 'function' ? getZoom() : 1;
  const unten = wrap.offsetTop + (lastEl.offsetTop + lastEl.offsetHeight) * z;
  if (sc.scrollTop + sc.clientHeight >= unten - CFG.SCROLL_THRESH) addAutoPage();
}
function addAutoPage() {
  if (S.readOnly) return;
  const nb = getNb(); if (!nb) return; const sec = activeSection(nb); const pages = visiblePages(nb); const last = pages.at(-1); if (!last || pageIsEmpty(last)) return;
  /* Ans Ende des HEFTS, mit dem Etikett des gezeigten Ausschnitts – sonst
     verschwaende die neue Seite sofort aus der Ansicht, in der sie entstand. */
  const pg = makePage((sec?.defaultBg) || nb.defaultBg || 'ruled'); insertPageInto(nb, sec, pg); const pgEl = appendPageDOM(pg, pages.length); pgEl.style.opacity = '0'; pgEl.style.transform = 'translateY(16px)'; pgEl.style.transition = 'opacity .3s,transform .3s'; requestAnimationFrame(() => requestAnimationFrame(() => { pgEl.style.opacity = '1'; pgEl.style.transform = 'none'; })); renumberVisiblePages(); renderSideTree();
  if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
}

/* ── PAGE OVERFLOW ── */
/* ══════════════════════════════════════════════════════════════════════
   ÜBERLAUF IM SEITENEDITOR

   Was unten über das Blatt ragt, läuft auf der nächsten Seite weiter –
   oben, an derselben linken Kante (src/editor/seitenEditor.js,
   nimmUeberlauf/nimmAuf). Gibt es keine nächste Seite, entsteht eine,
   direkt hinter dieser.

   Ein Schritt im Verlauf für BEIDE Seiten: die Folgeseite bekommt ihren
   Sicherungspunkt mit derselben Gruppe wie der Schritt, der den Überlauf
   ausgelöst hat (wie beim alten Editor, siehe unten). Sonst nähme ein
   Strg+Z den Text auf der einen Seite zurück und liesse ihn auf der
   anderen stehen.

   Die Folgeseite prüft sich danach selbst (beimAendern) – ein langer
   eingefügter Text läuft so Seite für Seite weiter.
   ══════════════════════════════════════════════════════════════════════ */
let _ueberlaufLaeuft = false;
/* Wie viele Seiten gerade ineinander überlaufen. Jede Folgeseite prüft sich
   in ihrem eigenen Schritt (beimAendern) – das ist eine Rekursion. Sie hat
   eine feste Grenze: lieber ein Rest, der übersteht, als eine App, die
   abstürzt. */
let _ueberlaufTiefe = 0;
const UEBERLAUF_MAX_SEITEN = 60;
function seitenUeberlauf(textDiv, page) {
  if (_ueberlaufLaeuft) return;
  if (_ueberlaufTiefe >= UEBERLAUF_MAX_SEITEN) {
    console.warn('[Überlauf] Mehr als ' + UEBERLAUF_MAX_SEITEN + ' Seiten auf einmal – hier wird angehalten.');
    return;
  }
  _ueberlaufTiefe++;
  try { seitenUeberlaufEinmal(textDiv, page); } finally { _ueberlaufTiefe--; }
}

function seitenUeberlaufEinmal(textDiv, page) {
  const ed = textDiv._seitenEditor;
  const nb = getNb(); if (!nb || !ed) return;
  /* Bis zum Blattende, gemessen von der Oberkante des Textbereichs – die
     liegt meist bei 64 px, auf Notenpapier aber ganz oben (css/pages.css,
     .bg-noten .j-text). Mit festen 64 lief dort ein System zu früh über. */
  const grenze = (page.h || CFG.PAGE_H) - (textDiv.offsetTop || 0) - 24;

  let nextPage = null, nextPgEl = null, nextTD = null, gesichert = false, markeDrueben = false;
  const sec = activeSection(nb);

  /* ── So lange, bis nichts mehr übersteht ──────────────────────────────
     Wächst ein Kasten nach unten, schiebt er die Kästen darunter beim
     Anzeigen tiefer – auch über die Unterkante. Dann steht mehr als EIN
     Bereich über, und jeder muss hinüber. Vorher wurde nur der erste
     behandelt, die anderen ragten aus dem Blatt (test:zufall, lange Texte). */
  for (let runde = 0; runde < 20; runde++) {
    _ueberlaufLaeuft = true;
    let ueber;
    const vorher = ed.html();
    try { ueber = ed.nimmUeberlauf(grenze); } finally { _ueberlaufLaeuft = false; }
    if (!ueber) break;
    // Ohne Fortschritt keine weitere Runde – sonst drehte sie sich im Kreis
    if (ed.html() === vorher && !ueber.stueck.content.size) break;

    if (!nextPage) {
      const pages = visiblePages(nb);
      nextPage = pages[pages.indexOf(page) + 1];
      const isNew = !nextPage;
      if (isNew) {
        nextPage = makePage((sec?.defaultBg) || nb.defaultBg || 'ruled');
        insertPageInto(nb, sec, nextPage, pageNumberOf(nb, page.id));
      }
      nextPgEl = E('pg-scroll').querySelector('[data-pgid="' + nextPage.id + '"]');
      if (!nextPgEl && isNew) {
        nextPgEl = appendPageDOM(nextPage, pages.length);
        nextPgEl.style.opacity = '0'; nextPgEl.style.transform = 'translateY(12px)';
        nextPgEl.style.transition = 'opacity .25s,transform .25s';
        const el = nextPgEl;
        requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'none'; }));
      }
      nextTD = nextPgEl && nextPgEl.querySelector('.j-text');
    }

    /* Ein Schritt im Verlauf für beide Seiten: die Folgeseite bekommt ihren
       Sicherungspunkt mit derselben Gruppe wie der Schritt, der den Überlauf
       auslöste – einmal, vor ihrer ersten Änderung. */
    if (!gesichert) {
      const oben = (S.history[page.id]?.undo || []).slice(-1)[0];
      if (oben && typeof pushPageHistory === 'function') pushPageHistory(nextPage, oben.gruppe);
      gesichert = true;
    }

    if (!nextTD || !nextTD._seitenEditor) {
      /* Die Folgeseite ist nicht aufgebaut (anderer Abschnitt, gefiltert).
         Dann geht der Text direkt in ihren gespeicherten Text, oben auf das
         Blatt – verloren geht nichts. */
      const bg = nextPage.bg || sec?.defaultBg || nb.defaultBg;
      nextPage.textContent = SeitenEditor.alsHtml(ueber, ptForBg(bg)) + (nextPage.textContent || '');
      if (window.Collab && typeof Collab.noteTextChange === 'function') Collab.noteTextChange(nextPage.id, nextPage.textContent);
      if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
      continue;
    }
    if (nextTD._seitenEditor.nimmAuf(ueber)) markeDrueben = true;
  }
  if (!nextPage) return;

  /* ── Hat sich unterm Strich nichts geändert? ─────────────────────────
     Umschalt+Enter in der letzten Zeile: die neue, leere Zeile wandert auf
     die Folgeseite, und auf beiden Seiten steht danach im Heft genau, was
     vorher dort stand (eine leere Zeile wird nicht gespeichert). Ihre
     Sicherungspunkte wären dann Strg+Z, die nichts tun (test:zufall). */
  for (const pg of [nextPage, page]) {
    const stapel = S.history[pg.id] && S.history[pg.id].undo;
    const oben = stapel && stapel.at(-1);
    if (oben && _schrittFolge.at(-1) === pg.id && _gleicherStand(oben, _snapshotPageState(pg))) {
      popPageHistory(pg.id);
      delete _lastTypingSnapshot[pg.id];
    }
  }

  if (markeDrueben && nextPgEl) {
    nextPgEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActivePg(nextPage.id);
  }
  renderSideTree();
}

function checkPageOverflow(textDiv, page) {
  if (S.readOnly) return;
  if (textDiv?._seitenEditor) { seitenUeberlauf(textDiv, page); return; }
  // Oberkante des Textbereichs gemessen, nicht 64 angenommen (siehe seitenUeberlaufEinmal)
  const lh = parseInt(textDiv.style.lineHeight) || 32; const availH = CFG.PAGE_H - (textDiv.offsetTop || 0) - 24;
  if (textDiv.scrollHeight <= availH + lh) return;
  const nb = getNb(); if (!nb) return;
  const sec = activeSection(nb);
  const pages = visiblePages(nb);
  const pageIdx = pages.indexOf(page);
  let nextPage = pages[pageIdx + 1]; const isNew = !nextPage;
  /* Die Folgeseite kommt direkt HINTER die uebergelaufene, nicht ans Ende:
     der Text laeuft weiter, also muss sie dort stehen, wo er weitergeht. */
  if (isNew) {
    nextPage = makePage((sec?.defaultBg) || nb.defaultBg || 'ruled');
    insertPageInto(nb, sec, nextPage, pageNumberOf(nb, page.id));
  }
  const uebersteht = nimmUeberlauf(textDiv, availH, lh);
  if (!uebersteht) return;

  /* ── Der Überlauf gehört zum selben Schritt wie das, was ihn ausgelöst
     hat ────────────────────────────────────────────────────────────────
     Hier ändern sich ZWEI Seiten: auf dieser fehlt der Text danach, auf
     der nächsten steht er. Nur die eine zurückzunehmen hiesse, ihn
     danach doppelt zu haben. Die Folgeseite bekommt deshalb einen
     Sicherungspunkt mit DERSELBEN Gruppennummer wie der Schritt, der
     gerade oben auf dem Stapel dieser Seite liegt – ein Strg+Z nimmt
     beide zusammen. */
  const oben = (S.history[page.id]?.undo || []).slice(-1)[0];
  if (oben && typeof pushPageHistory === 'function') {
    pushPageHistory(nextPage, oben.gruppe);
  }

  uebernimmText(page, textDiv);
  if (isNew) { const pgEl = appendPageDOM(nextPage, pages.length); pgEl.style.opacity = '0'; pgEl.style.transform = 'translateY(12px)'; pgEl.style.transition = 'opacity .25s,transform .25s'; requestAnimationFrame(() => requestAnimationFrame(() => { pgEl.style.opacity = '1'; pgEl.style.transform = 'none'; })); }
  const nextPgEl = E('pg-scroll').querySelector('[data-pgid="' + nextPage.id + '"]'); if (!nextPgEl) return;
  const nextTD = nextPgEl.querySelector('.j-text'); if (!nextTD) return;
  /* Reiner Text stiesse sonst an das, was auf der Folgeseite schon steht,
     und aus zwei Zeilen würde eine. Ein Umbruch dazwischen. */
  const letztes = uebersteht.lastChild;
  if (letztes && letztes.nodeType === Node.TEXT_NODE && nextTD.firstChild) letztes.nodeValue += '\n';
  nextTD.insertBefore(uebersteht, nextTD.firstChild);
  /* Frei stehende Absätze liegen nach dem Umzug womöglich auf dem, was
     auf der Folgeseite schon stand – ordneFreieAbsaetze bringt sie
     auseinander (canvas/text.js). */
  if (typeof ordneFreieAbsaetze === 'function') ordneFreieAbsaetze(nextTD);
  uebernimmText(nextPage, nextTD);
  nextTD.focus(); const r = document.createRange(); r.setStart(nextTD, 0); r.collapse(true); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  nextPgEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); setActivePg(nextPage.id); renderSideTree();
}

/* ══════════════════════════════════════════════════════════════════════
   WAS NICHT MEHR AUFS BLATT PASST

   Nimmt aus dem Textbereich heraus, was unter der Unterkante steht, und
   gibt es als Fragment zurück – bereit, oben auf der Folgeseite
   eingehängt zu werden.

   >>> Was hier vorher schiefging <<<
   Es stand eine Schleife da, die `textDiv.lastElementChild` nahm, bis es
   wieder passte. Zwei Fehler in einer Zeile:

     · DAS FALSCHE STÜCK. Frei stehende Absätze stehen im DOM in der
       Reihenfolge, in der sie ANGELEGT wurden – nicht in der, in der sie
       auf dem Blatt liegen (canvas/text.js). Der zuletzt angeklickte kann
       ganz oben sitzen. Auf die Folgeseite wanderte damit womöglich die
       oberste Zeile, während die unterste blieb.

     · GAR KEIN STÜCK. Wer einfach lostippt, ohne vorher irgendwohin zu
       klicken, füllt .j-text mit einem reinen Textknoten – Enter schreibt
       dort ein echtes '\n' (white-space: pre-wrap). Dann ist
       `children.length === 0`, die Schleife lief nie, und der Text lief
       unten aus dem Papier heraus, ohne dass je eine Folgeseite entstand.
       Das ist der häufigste Weg, überhaupt anzufangen.

   Deshalb zwei Wege: Elemente nach ihrer LAGE aussuchen, reinen Text an
   einer gemessenen Stelle trennen.

   @returns {DocumentFragment|null} null, wenn nichts übersteht
   ══════════════════════════════════════════════════════════════════════ */
function nimmUeberlauf(textDiv, availH, lh) {
  const feld = textDiv.getBoundingClientRect();
  const zoom = textDiv.offsetHeight > 0 ? (feld.height / textDiv.offsetHeight) : 1;
  // Unterkante des Blattes, in Bildschirm-Pixeln
  const grenzeY = feld.top + availH * Math.max(0.01, zoom);

  const frag = document.createDocumentFragment();

  /* ── Reiner Text: an einer gemessenen Stelle trennen ──────────────── */
  if (isPlainTextEditable(textDiv) && typeof stelleUnterhalb === 'function') {
    const schnitt = stelleUnterhalb(textDiv, grenzeY);
    if (schnitt <= 0) return null;

    const roh = (textDiv.textContent || '');
    /* Der Umbruch vor der Trennstelle gehört zur alten Seite und bliebe
       dort als leere Zeile stehen – er wird mit weggenommen. */
    const bis = (roh[schnitt - 1] === '\n') ? schnitt - 1 : schnitt;
    textDiv.textContent = roh.slice(0, bis);
    frag.appendChild(document.createTextNode(roh.slice(schnitt)));
    return frag;
  }

  /* ── Sonst: Elemente, das unterste zuerst ─────────────────────────── */
  const unterkante = el => (el.offsetTop || 0) + (el.offsetHeight || 0);
  const umgezogen = [];
  let schutz = 0;
  while (textDiv.scrollHeight > availH + lh && textDiv.children.length > 0 && schutz++ < 400) {
    let tiefstes = null;
    for (const el of textDiv.children) {
      if (!tiefstes || unterkante(el) > unterkante(tiefstes)) tiefstes = el;
    }
    /* Steht auch das unterste noch ganz auf dem Blatt, kommt der Überlauf
       von etwas anderem her – dann darf hier nichts weggenommen werden.
       Ohne diese Bremse räumte die Schleife die Seite leer. */
    if (!tiefstes || unterkante(tiefstes) <= availH) break;
    umgezogen.unshift(tiefstes);
    tiefstes.remove();
  }
  if (!umgezogen.length) return null;

  /* ── Und die Lage auf die neue Seite umrechnen ─────────────────────
     Ein frei stehender Absatz trägt seine Höhe in `top`. Ohne diese
     Rechnung säße er auf der Folgeseite wieder ganz unten – und liefe
     dort beim nächsten Anschlag gleich wieder über. Alle rücken um
     denselben Betrag hoch, damit ihr Abstand zueinander bleibt; der
     oberste landet auf der ersten Zeile. */
  const pt = parseFloat(getComputedStyle(textDiv).paddingTop) || 0;
  const freie = umgezogen.filter(el => el.classList?.contains('j-frei'));
  if (freie.length) {
    const hoechstes = Math.min(...freie.map(el => parseFloat(el.style.top) || 0));
    const hoch = Math.round((hoechstes - pt) / lh) * lh;
    if (hoch > 0) {
      for (const el of freie) {
        el.style.top = Math.max(pt, (parseFloat(el.style.top) || 0) - hoch) + 'px';
      }
    }
  }

  for (const el of umgezogen) frag.appendChild(el);
  return frag;
}

/* ── PANEL TOGGLE ── */
function setSidePanel(offen) {
  const p = E('side-panel');
  if (!p || p.classList.contains('open') === offen) return;
  /* Gewünscht: Navigation und eine aufgeschlagene Unterlage stehen nie
     nebeneinander – wer die Navigation holt, schliesst das PDF
     (ui/griffbereit.js schliesst umgekehrt die Navigation) */
  if (offen && typeof window.closeGriffAnsicht === 'function') window.closeGriffAnsicht();
  p.classList.toggle('open', offen);
  E('btn-panel-toggle').classList.toggle('active', offen);

  /* ── Erst wenn die Leiste wirklich steht, den Zoom nachrechnen ──────
     Hier stand setTimeout(() => _applyZoom(), 220) – die Leiste braucht
     200 ms (css/sidebar.css). Gemessen wurde damit aber MITTEN in der
     Bewegung: 600 px statt der endgueltigen 577. Danach rechnete niemand
     mehr nach, und die Seite blieb um diesen Unterschied zu breit;
     abgeschnitten, und bei overflow-x: hidden nicht zu erreichen.

     'transitionend' feuert, wenn die Breite wirklich steht – gemessen
     statt geraten. Der setTimeout bleibt als Netz fuer den Fall, dass
     gar keine Bewegung stattfindet (bei prefers-reduced-motion oder wenn
     die Leiste schon offen war, feuert transitionend nie). */
  const inhalt = p.querySelector('.side-content');
  let erledigt = false;
  const nachrechnen = () => {
    if (erledigt) return;
    erledigt = true;
    // Im Hochformat ändert sich der Massstab – die Lesestelle bleibt, wo sie ist
    zoomNachrechnenAnDerStelle();
  };
  if (inhalt) inhalt.addEventListener('transitionend', nachrechnen, { once: true });
  setTimeout(nachrechnen, 400);
}

E('btn-panel-toggle').addEventListener('click', () => {
  setSidePanel(!E('side-panel').classList.contains('open'));
});

/* ══════════════════════════════════════════════════════════════════════
   DIE ABSCHNITTE MIT DEM FINGER AUFZIEHEN

   Mit der Maus ist der Knopf in der Werkzeugzeile der Weg; mit dem
   Finger ist er weit oben und weit weg vom Daumen.

   >>> Warum es NICHT ganz am Rand anfangen darf <<<
   Der erste Anlauf horchte nur auf dem schmalen Streifen, den es hier
   einmal gab. Der war 36 px breit und klebte am linken Fensterrand –
   bei einem Vollbild also am
   BILDSCHIRMrand. Genau dort greift Windows selbst zu: ein Wischen von
   links holt die Widgets herein. Gemeldet wurde beides, was daraus
   folgt: „geht ganz selten" und „stattdessen geht dieses Microsoft-Ding
   auf". Was Windows abfängt, sieht die App nie.

   Deshalb reicht das Band jetzt RAND px über die Leiste hinaus. Der
   Finger kann mitten im Fenster ansetzen, wo ihm niemand dazwischenkommt.
   Zumachen geht überall auf der offenen Leiste – auch das war „richtig
   schwer", solange es nur auf den 36 px am Bildschirmrand ging.

   Waagerecht muss die Bewegung sein: senkrecht wird gescrollt. Und beim
   Zeichnen gilt sie gar nicht, sonst würde jeder Strich am linken
   Seitenrand die Leiste aufziehen.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const panel = E('side-panel');
  const layout = document.querySelector('.journal-layout');
  if (!panel || !layout) return;

  const WISCH_MIN = 32;      // darunter ist es ein Tippen, kein Wischen
  const RAND = 56;           // so weit rechts der Leiste darf es anfangen
  let x0 = 0, y0 = 0, aktiv = false;

  layout.addEventListener('touchstart', e => {
    aktiv = false;
    if (e.touches.length !== 1) return;
    // Ein Zeichenwerkzeug hat Vorrang – der Strich gehört dem Papier
    if (typeof touchDrawActive === 'function' && touchDrawActive()) return;

    const t = e.touches[0];
    const r = panel.getBoundingClientRect();
    if (t.clientX > r.right + RAND) return;

    aktiv = true;
    x0 = t.clientX;
    y0 = t.clientY;
  }, { passive: true });

  layout.addEventListener('touchend', e => {
    if (!aktiv) return;
    aktiv = false;
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < WISCH_MIN || Math.abs(dx) <= Math.abs(dy)) return;

    /* Das Wischen fängt oft auf dem Knopf selbst an – er füllt die
       Leiste fast aus. Ohne das hier folgte dem Wischen sein Klick, und
       der schloss die gerade aufgezogene Leiste sofort wieder. */
    e.preventDefault();

    /* >>> Und die Bildschirmtastatur bleibt zu <<<
       Das Band reicht bis in die Seite hinein. Endete das Wischen über
       dem Text, hat der Browser dort die Schreibmarke gesetzt – und
       Windows fährt daraufhin die Tastatur aus. Mitten in einer Geste,
       die mit Schreiben nichts zu tun hat. Der Fokus gehört danach
       niemandem. */
    const fokus = document.activeElement;
    if (fokus?.classList?.contains('j-text')) {
      try { fokus.blur(); } catch (err) { /* egal */ }
    }

    setSidePanel(dx > 0);
  }, { passive: false });
})();

/* ── ZOOM ──────────────────────────────────────────────────────────
   − und + stehen wieder fest in der Leiste (index.html) und werden nie
   weggeblaettert. Der Prozentwert dazwischen setzt zurueck: quer auf
   100 %, im Hochformat auf „eingepasst" (core/zoom.js, zoomReset). */
E('btn-zoom-in')?.addEventListener('click', zoomIn);
E('btn-zoom-out')?.addEventListener('click', zoomOut);
E('btn-zoom-reset')?.addEventListener('click', zoomReset);



/* Der Knopf „Neue Seite" stand hier.

   Er tat nur etwas, wenn auf der letzten Seite schon etwas stand – und
   dann hätte das Rollen ans Ende dieselbe Seite ohnehin von selbst
   angelegt. War sie leer, öffnete er ein Fenster mit „Die letzte Seite
   ist noch leer", das man wegklicken musste. Ein Knopf, der im einen
   Fall überflüssig ist und im anderen nur eine Meldung zeigt, ist keiner.
   Der Satz steht jetzt am unteren Rand (pruefeLetzteLeer). */

/* ══ TOUCH HANDLING ═══════════════════════════════════════
   ≤100%: scroll normally (native touch scroll)
   >100%: pan the pages-wrap with one finger
   2 fingers always = pinch zoom
══════════════════════════════════════════════════════════ */
(function () {
  let _pinchDist = 0, _pinchZoom = 1;
  let _pinchMidX = 0, _pinchMidY = 0;
  let _panActive = false, _panStartX = 0, _panStartY = 0;
  let _panOriginX = 0, _panOriginY = 0; // current translate offset
  /* Wo der Finger bei der letzten Meldung stand. Gerechnet wird von
     Meldung zu Meldung und nicht mehr vom Aufsetzen aus: das Rollen des
     Rahmens ist ein Weiterschieben, kein Setzen auf einen Wert. */
  let _panLastX = 0, _panLastY = 0;

  const mitte = (e) => ({
    x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
    y: (e.touches[0].clientY + e.touches[1].clientY) / 2
  });

  function isTouchUiTarget(target) {
    return !!target.closest('.pg-menu-btn, .pg-sec-btn, .j-page-actions, .j-page-hdr, .obj-wrap, .obj-handle, .obj-bar, #ctx-menu, .txt-color-dropdown, .custom-color-pop');
  }

  // Parse current translate from pages-wrap transform
  function getPanOffset() {
    const pw = E('pages-wrap'); if (!pw) return { x: 0, y: 0 };
    const t = pw.style.transform || '';
    const m = t.match(/translate\(([^,]+)px,([^)]+)px\)/);
    return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : { x: 0, y: 0 };
  }
  function setPan(x, y) {
    const pw = E('pages-wrap'); if (!pw) return;
    const sc = E('pg-scroll');
    /* getZoom() und nicht _zoom: im schmalen Fenster gilt weniger, als
       eingestellt ist (core/zoom.js). Mit dem eingestellten Wert stünde
       hier ein zu grosser Massstab und das Blatt spränge beim Schieben. */
    const z = getZoom();
    const viewW = sc ? sc.clientWidth / z : CFG.PAGE_W;
    const viewH = sc ? sc.clientHeight / z : CFG.PAGE_H;
    const halfW = CFG.PAGE_W / 2;
    const pageH = (pw.offsetHeight || CFG.PAGE_H);
    const maxX = halfW;
    const minX = -halfW;
    const maxY = viewH / 2;
    const minY = -pageH + viewH / 2;
    x = Math.max(minX, Math.min(maxX, x));
    y = Math.max(minY, Math.min(maxY, y));
    pw.style.transform = 'scale(' + z + ') translate(' + x + 'px,' + y + 'px)';
    pw.style.transformOrigin = 'top center';
  }
  // Make resetPan globally accessible for zoom.js
  window.resetPan = function resetPan() {
    const pw = E('pages-wrap'); if (!pw) return;
    /* Ebenfalls getZoom(): resetPan() laeuft am Ende von _applyZoom() und
       hat dessen gerade gesetzten Massstab damit ueberschrieben – im
       schmalen Fenster stand danach wieder der zu grosse Wert auf dem
       Blatt, obwohl der Zoom laengst kleiner war. */
    pw.style.transform = 'scale(' + getZoom() + ')';
    pw.style.transformOrigin = 'top center';
  }

  const sc = E('pg-scroll');

  /* Der zuletzt gemeldete Stand der beiden Finger, und das angemeldete
     Bild dazu – siehe der Kasten im touchmove-Hoerer. */
  let _pinchZuletzt = null, _pinchBild = 0;

  function planePinch() {
    if (_pinchBild) return;
    _pinchBild = requestAnimationFrame(() => {
      _pinchBild = 0;
      const s = _pinchZuletzt;
      if (!s || !_pinchDist) return;

      if (isVerticalMode()) _verticalAutoFit = false;

      /* ══ DER PUNKT UNTER DEN FINGERN BLEIBT UNTER DEN FINGERN ══════
         >>> Gemeldet: „wenn ich normal zoome, springt es auf einen
         anderen Punkt" <<<
         setZoom haelt die MITTE DES RAHMENS fest, nicht die Stelle
         zwischen den Fingern. Wer oben links hineinzoomte, sah das Blatt
         unter den Fingern davonlaufen. Dazu wurde die Fingerbewegung
         getrennt davon addiert – beides zusammen ergab keinen Punkt, der
         stillsteht.

         Gemerkt wird deshalb, welche Stelle des Blattes unter der
         vorigen Fingermitte lag (in ungezoomten Pixeln). Nach dem Zoom
         wird das Blatt so geschoben, dass genau diese Stelle unter der
         JETZIGEN Fingermitte liegt. Das Schieben mit zwei Fingern ist
         darin gleich mit enthalten. */
      const pw = E('pages-wrap');
      const vorZ = getZoom();
      const vor = pw.getBoundingClientRect();
      const ux = (_pinchMidX - vor.left) / vorZ;
      const uy = (_pinchMidY - vor.top) / vorZ;

      setZoom(_pinchZoom * (s.d / _pinchDist));
      const z = getZoom();
      _pinchMidX = s.mx; _pinchMidY = s.my;

      if (_zoom > panThreshold()) {
        /* _applyZoom hat die Verschiebung eben weggeworfen – gemessen wird
           also ohne sie, und sie wird ganz neu gesetzt. Sie liegt IM
           Massstab, zaehlt auf dem Schirm also z-fach. */
        const nach = pw.getBoundingClientRect();
        setPan((s.mx - nach.left) / z - ux, (s.my - nach.top) / z - uy);
      } else {
        /* Die Rollhoehe waechst sonst erst beim Loslassen mit, und die
           Stelle liesse sich beim Hineinzoomen nicht erreichen. */
        passeRollhoeheAn();
        const nach = pw.getBoundingClientRect();
        sc.scrollTop += (nach.top + uy * z) - s.my;
        sc.scrollLeft += (nach.left + ux * z) - s.mx;
      }
      pruefeLetzteLeer();
    });
  }

  /** Die Geste ist vorbei: aufgeschobene Nacharbeit nachholen. */
  function pinchBeenden() {
    if (_pinchBild) { cancelAnimationFrame(_pinchBild); _pinchBild = 0; }
    _pinchZuletzt = null;

    /* ══ DIE VERSCHIEBUNG UEBERLEBT DAS LOSLASSEN ═══════════════════
       >>> Gemeldet: „ich schreibe, zoome woanders hin – und sobald ich
       die Finger loslasse, springt es dorthin zurueck, wo ich
       geschrieben habe" <<<
       Ueber panThreshold() wird nicht gerollt, sondern verschoben: die
       Lage steht im transform, die Rollposition bleibt, wo sie war. Die
       Nacharbeit beim Loslassen (_applyZoom) schreibt das transform aber
       neu – nur mit dem Massstab. Die Verschiebung war weg, und zu sehen
       war wieder die alte Rollposition: die Stelle, an der geschrieben
       worden war. Seit der Zoom um die Finger rechnet, steckt fast die
       ganze Bewegung in dieser Verschiebung. */
    const pan = getPanOffset();
    if (typeof beendeZoomGeste === 'function') beendeZoomGeste();
    if (_zoom > panThreshold()) setPan(pan.x, pan.y);
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE HAND, DIE VOR DEM STIFT DA WAR

     Schwebt der Stift schon, wird aus der Beruehrung gar nicht erst eine
     Geste (core/state.js, stiftInDerNaehe). Setzt die Hand aber auf,
     BEVOR sich der Stift meldet, ist sie fuer einen Augenblick nicht von
     zwei Fingern zu unterscheiden. Dafuer zwei Dinge:

       · eine TOTZONE: zwei Beruehrungen zoomen erst, wenn sie wirklich
         ziehen. Ein aufgelegter Handballen wackelt nur – und weil seine
         beiden Auflagen dicht beieinander liegen, machte schon dieses
         Wackeln aus dem Abstand ein Vielfaches, also einen Zoomsprung.
       · das ZURUECKNEHMEN: meldet sich der Stift, solange die Hand noch
         liegt, kommt die Ansicht dorthin zurueck, wo sie beim Aufsetzen
         war, und der Rest dieser Beruehrung zaehlt nicht mehr.
     ══════════════════════════════════════════════════════════════════ */
  const PINCH_TOTZONE = 14;         // Pixel, bis zwei Beruehrungen ziehen
  /* Zurueckgenommen wird nur, wenn der Stift AUFSETZT, solange die Finger
     noch liegen (stiftMeldetSich). Das Fenster darf deshalb so lang sein,
     wie eine Hand vor dem Stift liegen kann: stand hier 0,7 s, solange
     schon ein schwebender Stift genuegte, kam es fuer eine Hand, die sich
     erst zurechtlegt, zu spaet. */
  const HAND_VOR_STIFT_MS = 1500;
  let _pinchGezogen = false;
  let _hand = null;                 // { anfang, ansicht, verworfen }

  function ansichtMerken() {
    return {
      zoom: _zoom, einpassen: _verticalAutoFit,
      oben: sc.scrollTop, links: sc.scrollLeft, pan: getPanOffset()
    };
  }

  function ansichtZurueck(a) {
    const zoomLief = typeof zoomGesteLaeuft === 'function' && zoomGesteLaeuft();
    _zoom = a.zoom;
    _verticalAutoFit = a.einpassen;
    _pinchDist = 0;
    _panActive = false;
    // Lief ein Zoom, zieht pinchBeenden ihn einmal nach – sonst hier
    pinchBeenden();
    if (!zoomLief) _applyZoom();
    if (a.zoom > panThreshold()) setPan(a.pan.x, a.pan.y); else resetPan();
    sc.scrollTop = a.oben;
    sc.scrollLeft = a.links;
    pruefeLetzteLeer();
  }

  /** Meldet der Stift die Beruehrung selbst? Chromium schickt ihn auch so. */
  function stiftBeruehrung(e) {
    return Array.from(e.changedTouches || []).some(t => t.touchType === 'stylus');
  }

  function stiftMeldetSich(e) {
    if (e.pointerType !== 'pen') return;
    /* Ein Strich, den die Hand angefangen hat, war keiner. Ohne das bliebe
       dort, wo sie aufsetzte, ein Punkt stehen. */
    if (S.isDrawing && S._drawPointerTyp === 'touch' && typeof cancelActiveStroke === 'function') {
      cancelActiveStroke();
    }
    const h = _hand;
    if (!h || h.verworfen) return;

    /* ══ ZURUECK NUR, WENN DER STIFT AUFSETZT ═══════════════════════
       >>> Gemeldet: „schreibe ich und zoome dann woanders hin, springt
       es dorthin, wo ich zuletzt geschrieben habe" <<<
       Hier genuegte es, dass der Stift SCHWEBTE. Wer mit der Hand zoomt,
       in der er den Stift haelt, bringt ihn dabei aber zwangslaeufig in
       die Naehe des Bildschirms – und die Ansicht sprang zurueck auf den
       Stand beim Aufsetzen der Finger, also dorthin, wo geschrieben
       worden war.

       Eine Hand, die vor dem Stift aufliegt, endet damit, dass der Stift
       AUFSETZT. Nur dann wird zurueckgenommen. Ein schwebender Stift haelt
       eine Beruehrung bloss an, solange sie noch nichts bewegt hat – ein
       ruhig aufliegender Handballen. Was schon zoomt oder rollt, bleibt. */
    if (e.type === 'pointerdown') {
      h.verworfen = true;
      // Lag sie schon lange, hat wirklich jemand gezoomt – das bleibt
      if (performance.now() - h.anfang <= HAND_VOR_STIFT_MS) ansichtZurueck(h.ansicht);
      return;
    }
    const jetzt = ansichtMerken();
    const bewegt = Math.abs(jetzt.zoom - h.ansicht.zoom) > 0.001
      || Math.abs(jetzt.oben - h.ansicht.oben) > 2 || Math.abs(jetzt.links - h.ansicht.links) > 2
      || Math.abs(jetzt.pan.x - h.ansicht.pan.x) > 2 || Math.abs(jetzt.pan.y - h.ansicht.pan.y) > 2;
    if (!bewegt) h.verworfen = true;
  }
  document.addEventListener('pointermove', stiftMeldetSich, { capture: true, passive: true });
  document.addEventListener('pointerdown', stiftMeldetSich, { capture: true, passive: true });

  /* ══════════════════════════════════════════════════════════════════
     UND VERGRÖSSERT ROLLT ES NACH

     >>> Gemeldet: „über 100 % kann man mit dem Finger nicht richtig
     scrollen, man muss erst wieder auf 100 % zurück" <<<
     Gerollt wurde vergrössert schon (siehe touchmove) – aber nur, solange
     der Finger lag. Beim Abheben stand das Blatt sofort still. Bis 100 %
     rollt der Browser selbst und gibt dem Wisch seinen Schwung mit; hier
     rechnen wir selbst, und der Schwung fehlte. Ein Heft von zwanzig
     Seiten verlangte damit Dutzende kurze Züge, und genau das fühlte sich
     an wie „nur langsam verschieben".

     Jetzt wird aus den letzten Fingerbewegungen die Geschwindigkeit
     gemessen und nach dem Abheben weitergerollt, bis die Reibung sie
     aufgezehrt hat – auf demselben Weg wie der Finger selbst (erst
     rollen, der Rest verschiebt). Ein neuer Finger, der Stift, das
     Mausrad halten es an.
     ══════════════════════════════════════════════════════════════════ */
  const SCHWUNG_REIBUNG = 0.997;   // je Millisekunde; kleiner = kuerzer
  const SCHWUNG_AB = 0.15;         // Bildpunkte je ms, darunter kein Nachlauf
  const SCHWUNG_BIS = 0.02;        // darunter steht es
  let _zugProben = [];             // die letzten Fingerstaende { t, x, y }
  let _schwung = null;             // { vx, vy, zuletzt, bild }

  /* Bruchteile, die der Rahmen noch nicht genommen hat. Die Rollposition
     steht auf ganzen Bildpunkten; was darunter liegt, blieb bisher als
     „Rest" uebrig und wanderte ins Verschieben – bei jedem Zug ein
     Stueckchen, bis das Blatt merklich neben seiner Lage stand. Echter
     Rest ist nur, was am ANSCHLAG uebrig bleibt; alles andere rollt beim
     naechsten Schritt mit. */
  let _bruchX = 0, _bruchY = 0;

  /** Um so viel rollen – was der Rahmen nicht aufnimmt, verschiebt. */
  function rolleUndSchiebe(wollteX, wollteY) {
    wollteX += _bruchX; wollteY += _bruchY;
    _bruchX = _bruchY = 0;
    const warY = sc.scrollTop, warX = sc.scrollLeft;
    sc.scrollTop = warY + wollteY;
    sc.scrollLeft = warX + wollteX;
    let restY = wollteY - (sc.scrollTop - warY);
    let restX = wollteX - (sc.scrollLeft - warX);
    let bewegt = sc.scrollTop !== warY || sc.scrollLeft !== warX;

    const amRandY = sc.scrollTop <= 0 || sc.scrollTop >= sc.scrollHeight - sc.clientHeight - 1;
    const amRandX = sc.scrollLeft <= 0 || sc.scrollLeft >= sc.scrollWidth - sc.clientWidth - 1;
    if (!amRandY && Math.abs(restY) < 1) { _bruchY = restY; restY = 0; if (_bruchY) bewegt = true; }
    if (!amRandX && Math.abs(restX) < 1) { _bruchX = restX; restX = 0; if (_bruchX) bewegt = true; }

    if (restX || restY) {
      /* getZoom() und nicht _zoom: im schmalen Fenster gilt weniger,
         als eingestellt ist – dieselbe Begründung wie in setPan(). */
      const z = getZoom() || _zoom;
      const off = getPanOffset();
      /* Nach unten nicht ueber die natuerliche Lage hinaus: sonst
         schoebe ein Zug am oberen Ende das Heft in eine leere Flaeche
         ueber der ersten Seite – und liesse es dort liegen. */
      setPan(off.x - restX / z, Math.min(0, off.y - restY / z));
      const neu = getPanOffset();
      if (Math.abs(neu.x - off.x) > 0.01 || Math.abs(neu.y - off.y) > 0.01) bewegt = true;
    }
    return bewegt;
  }

  function schwungStopp() {
    if (!_schwung) return;
    cancelAnimationFrame(_schwung.bild);
    _schwung = null;
    pruefeLetzteLeer();
  }

  function schwungStart() {
    const jetzt = performance.now();
    const proben = _zugProben.filter(p => jetzt - p.t < 100);
    _zugProben = [];
    if (proben.length < 2) return;
    const a = proben[0], b = proben.at(-1);
    // Lag der Finger vor dem Abheben still, war es ein Absetzen, kein Wisch
    if (jetzt - b.t > 60) return;
    const dauer = b.t - a.t;
    if (dauer < 8) return;
    // Der Finger geht nach unten, also muss der Inhalt nach unten
    const vx = -(b.x - a.x) / dauer, vy = -(b.y - a.y) / dauer;
    if (Math.hypot(vx, vy) < SCHWUNG_AB) return;

    _schwung = { vx, vy, zuletzt: jetzt, bild: 0 };
    const schritt = () => {
      const s = _schwung;
      if (!s) return;
      const t = performance.now();
      const dt = Math.min(40, t - s.zuletzt);
      s.zuletzt = t;
      const bewegt = rolleUndSchiebe(s.vx * dt, s.vy * dt);
      const reibung = Math.pow(SCHWUNG_REIBUNG, dt);
      s.vx *= reibung; s.vy *= reibung;
      // Am Anschlag oder ausgerollt
      if (!bewegt || Math.hypot(s.vx, s.vy) < SCHWUNG_BIS) { _schwung = null; pruefeLetzteLeer(); return; }
      s.bild = requestAnimationFrame(schritt);
    };
    _schwung.bild = requestAnimationFrame(schritt);
  }

  /* ══════════════════════════════════════════════════════════════════
     WER DEN FINGER FÄNGT, DEM GEHÖRT ER

     >>> Gemeldet: „verschiebe ich etwas mit dem Finger, scrollt die
     Seite mit“ <<<
     Vergrössert rollt nicht der Browser, sondern touchmove hier unten.
     Ausgenommen war nur, was isTouchUiTarget kennt – eine Strichauswahl,
     ein Tabellengriff, das Lineal kannte es nicht. Das Ding folgte dem
     Finger, und das Blatt lief unter ihm zugleich mit.

     Jede Liste wäre beim nächsten neuen Griff wieder unvollständig. Was
     einen Finger verschiebt, fängt ihn aber immer (setPointerCapture) –
     daran wird es erkannt, egal wer es ist. Ein Finger, den ein Zug
     gefangen hat, rollt nichts: weder hier noch im Browser, denn auch
     dessen Rollen hält preventDefault auf touchmove an. */
  const _fingerIds = new Set();
  const _gefangen = new Set();
  const _fangen = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function (id) {
    _fangen.call(this, id);
    _gefangen.add(id);
  };
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') _fingerIds.add(e.pointerId);
  }, { capture: true, passive: true });
  for (const art of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(art, e => {
      _gefangen.delete(e.pointerId);
      if (art !== 'lostpointercapture') _fingerIds.delete(e.pointerId);
    }, { capture: true, passive: true });
  }
  function fingerGefangen() {
    for (const id of _gefangen) if (_fingerIds.has(id)) return true;
    return false;
  }

  // Stift und Maus halten den Nachlauf an, das Mausrad ebenso
  document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') schwungStopp(); },
    { capture: true, passive: true });
  sc.addEventListener('wheel', schwungStopp, { passive: true });

  sc.addEventListener('touchstart', e => {
    // Ein neuer Finger faengt das nachrollende Blatt auf
    schwungStopp();
    _bruchX = _bruchY = 0;
    if (penIsActive()) { e.preventDefault(); return; }

    // Alles, was jetzt liegt, ist neu: hier faengt eine Beruehrung an
    if (e.touches.length === e.changedTouches.length && !stiftBeruehrung(e)) {
      _hand = { anfang: performance.now(), ansicht: ansichtMerken(), verworfen: false };
    }
    // Der Stift schwebt schon – dann ist das die Hand (siehe oben)
    if (_hand && !_hand.verworfen && stiftInDerNaehe() && !stiftBeruehrung(e)) _hand.verworfen = true;
    if (_hand?.verworfen) { e.preventDefault(); return; }

    /* Zeichnet der Finger, gehoert ihm der Strich – nicht das Scrollen.
       Zwei Finger bleiben aber das Zoomen, sonst kaeme man aus einer
       vergroesserten Seite nicht mehr heraus. */
    if (typeof touchDrawActive === 'function' && touchDrawActive()
        && e.touches.length === 1 && e.target.closest('.j-page')) {
      _panActive = false;
      return;
    }

    if (isTouchUiTarget(e.target)) {
      _panActive = false;
      return;
    }

    if (e.touches.length === 2) {
      /* Der zweite Finger beendet einen laufenden Strich. Ohne das bliebe
         von jedem Zoomen ein Strich stehen: Finger eins zeichnet weiter,
         waehrend Finger zwei die Seite groesser zieht. */
      if (S.isDrawing && typeof cancelActiveStroke === 'function') cancelActiveStroke();
      _pinchDist = Math.hypot(e.touches[1].clientX - e.touches[0].clientX, e.touches[1].clientY - e.touches[0].clientY);
      // Vom sichtbaren Zoom aus, sonst springt es neben einer Unterlage (core/zoom.js, zoomIn)
      _pinchZoom = typeof getZoom === 'function' ? getZoom() : _zoom;
      _pinchGezogen = false;
      const m = mitte(e); _pinchMidX = m.x; _pinchMidY = m.y;
      _panActive = false;
      // Ab jetzt nur noch skalieren, alles Übrige beim Loslassen
      if (typeof beginneZoomGeste === 'function') beginneZoomGeste();
      e.preventDefault();
    } else if (e.touches.length === 1 && _zoom > panThreshold()) {
      _panActive = true;
      _panStartX = _panLastX = e.touches[0].clientX;
      _panStartY = _panLastY = e.touches[0].clientY;
      _zugProben = [{ t: performance.now(), x: _panLastX, y: _panLastY }];
      const off = getPanOffset();
      _panOriginX = off.x; _panOriginY = off.y;
      e.preventDefault();
    }
    // ≤100% + 1 finger: native scroll
  }, { passive: false });

  sc.addEventListener('touchmove', e => {
    if (penIsActive()) { e.preventDefault(); return; }
    // Ein Ding wird verschoben – siehe WER DEN FINGER FÄNGT
    if (e.touches.length === 1 && fingerGefangen()) {
      _panActive = false; _zugProben = [];
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (_hand?.verworfen) { e.preventDefault(); return; }

    // Ein zeichnender Finger scrollt nicht mit
    if (typeof touchDrawActive === 'function' && touchDrawActive()
        && e.touches.length === 1 && S.isDrawing) { e.preventDefault(); return; }

    if (e.touches.length === 2 && _pinchDist > 0) {
      /* ── Ein Bild, eine Rechnung ──────────────────────────────────
         Der Finger meldet sich oefter, als der Bildschirm zeichnet –
         auf einem Stiftgeraet leicht doppelt so oft. Jede Meldung
         einzeln zu verarbeiten heisst, mehrmals fuer dasselbe Bild zu
         rechnen und den Umbruch mehrmals zu erzwingen. Gemerkt wird
         deshalb nur der letzte Stand, gerechnet wird einmal je Bild. */
      const m = mitte(e);
      const d = Math.hypot(e.touches[1].clientX - e.touches[0].clientX,
                           e.touches[1].clientY - e.touches[0].clientY);
      e.preventDefault();
      if (!_pinchGezogen) {
        if (Math.abs(d - _pinchDist) < PINCH_TOTZONE
            && Math.hypot(m.x - _pinchMidX, m.y - _pinchMidY) < PINCH_TOTZONE) return;
        /* Ab hier gemessen, nicht vom Aufsetzen: sonst sprang die Seite
           beim Verlassen der Totzone um genau deren Breite. */
        _pinchGezogen = true;
        _pinchDist = d; _pinchMidX = m.x; _pinchMidY = m.y;
      }
      _pinchZuletzt = { d, mx: m.x, my: m.y };
      planePinch();
    } else if (e.touches.length === 1 && _panActive && _zoom > panThreshold()) {
      /* ══════════════════════════════════════════════════════════
         VERGRÖSSERT WIRD TROTZDEM GEROLLT, NICHT NUR VERSCHOBEN

         >>> Gemeldet: „mit dem Finger scrollen, wenn man nicht auf
         100 % ist – es geht ein Stück und dann stoppt es“ <<<
         Genau das stand hier. Über panThreshold() bekam der Finger
         nicht mehr das Rollen des Rahmens, sondern ausschliesslich das
         transform am Blatt – und dessen Weg ist begrenzt (setPan): er
         reicht über das, was der Massstab über den Rand hinausschiebt,
         und keinen Millimeter weiter. Am Anschlag stand das Heft still,
         obwohl darunter noch zwanzig Seiten lagen. Die Rollposition
         rührte sich dabei nie.

         Jetzt in dieser Reihenfolge:
           1. ROLLEN, solange der Rahmen kann – das reicht senkrecht
              über das ganze Heft und waagerecht so weit, wie
              overflow-x zulässt (core/zoom.js).
           2. was er NICHT mehr aufnehmen konnte, geht als Rest ins
              Verschieben. Genau dafür ist es da: an den Rand einer
              Seite zu kommen, die breiter ist als der Rahmen.

         Gerechnet wird von Meldung zu Meldung. Vom Aufsetzen aus ginge
         es nicht mehr: sobald ein Teil der Bewegung im Rollen steckt,
         ist der Bezugspunkt ein anderer.
         ══════════════════════════════════════════════════════════ */
      const f = e.touches[0];
      const dxS = f.clientX - _panLastX;
      const dyS = f.clientY - _panLastY;
      _panLastX = f.clientX; _panLastY = f.clientY;
      // Fuer den Nachlauf beim Abheben (siehe oben, UND VERGRÖSSERT ROLLT ES NACH)
      _zugProben.push({ t: performance.now(), x: f.clientX, y: f.clientY });
      if (_zugProben.length > 24) _zugProben.shift();

      // Der Finger geht nach unten, also muss der Inhalt nach unten
      rolleUndSchiebe(-dxS, -dyS);
      pruefeLetzteLeer();
      e.preventDefault();
    }
  }, { passive: false });

  sc.addEventListener('touchend', e => {
    /* Die Hand hebt ab: aus ihrem Aufsetzen darf kein Klick werden, sonst
       setzt er mitten ins Geschriebene die Schreibmarke. */
    if (_hand?.verworfen && e.cancelable) e.preventDefault();
    if (e.touches.length < 2) { _pinchDist = 0; pinchBeenden(); }
    if (e.touches.length === 0) {
      // Ein Wisch rollt nach – eine verworfene Hand nicht
      if (_panActive && !(_hand?.verworfen) && _zoom > panThreshold()) schwungStart();
      _panActive = false; _hand = null;
    }
    pruefeLetzteLeer();
  }, { passive: false });

  /* Ein abgebrochener Zug – der Finger rutscht vom Rand, ein Anruf kommt
     herein – meldet kein touchend. Ohne das hier bliebe die Geste offen
     und die Zeichenflächen für immer in der groben Auflösung stehen. */
  sc.addEventListener('touchcancel', e => {
    _pinchDist = 0;
    _panActive = false;
    if (e.touches.length === 0) _hand = null;
    pinchBeenden();
  }, { passive: true });

  // Also block touch on the pages-wrap level (belt+suspenders)
  E('pages-wrap').addEventListener('touchstart', e => {
    if (penIsActive()) e.preventDefault();
  }, { passive: false });

})();

showHome();

