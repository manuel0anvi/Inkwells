'use strict';

/* ══════════════════════════════════════════════════════════════════════
   WAS STEHT IN DIESEM HEFT?  ―  Zähler unten in der Navigation

   Zwei Stufen, und das ist Absicht:

     1. Ein ruhiger Knopf ganz unten in der Navigation: die Wörter im
        Heft, darunter die der Seite, auf der man gerade ist. Ist Text
        markiert, steht darüber, wie viel davon markiert ist.

     2. Ein Klick darauf öffnet die vollständige Aufstellung in der
        Mitte: Markiertes, diese Seite, dann das ganze Heft mit Zeichen,
        Absätzen, Seiten, Strichen, Bildern, Formen, Formeln, Kommentaren.

   >>> Warum nicht mehr in einer Zeile unter dem Blatt <<<
   Bis zum 15. 11. 2026 stand der Zähler in einer eigenen schmalen Zeile
   am Fuss der Blattspalte („0 characters · 0 words“) – gemeldet als
   „sehr hässlich“: ein Balken über die ganze Breite für zwei Zahlen. Die
   Navigation ist ohnehin der Ort für den Überblick über das Heft, und dort
   kostet der Zähler dem Blatt keinen Platz.

   ── Woher die Zahlen kommen ────────────────────────────────────────
   Aus dem HEFT, nicht aus dem Fenster. Gezählt wird über alle Seiten,
   auch die, die gerade nicht gezeichnet sind und auch die, die der
   gewählte Abschnitt ausblendet. Ein Zähler, der beim Umschalten der
   Ansicht springt, zählt nichts, was jemand wissen will.

   Der Text einer Seite liegt als HTML in `page.textContent`. Er wird
   deshalb in einem freistehenden Element ausgepackt und daraus der reine
   Text genommen – die Blockgrenzen werden dabei zu Zeilenumbrüchen,
   sonst klebte das Ende eines Absatzes am Anfang des nächsten und aus
   zwei Wörtern würde eines.

   Die HANDSCHRIFT steht doppelt: die Wahrheit für ein offenes Heft ist
   `S.strokeHistory`, die Fassung in `page.inkStrokes` wird erst beim
   Sichern nachgezogen. Gefragt wird deshalb erst die eine, dann die
   andere.

   ── Warum gebremst gerechnet wird ──────────────────────────────────
   Beim Tippen käme das sonst bei jedem Anschlag, und jedes Mal würde
   das HTML jeder Seite des Hefts neu ausgepackt. Bei hundert Seiten ist
   das spürbar. Ein Schild, das eine halbe Sekunde nachhängt, stört
   dagegen niemanden.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const BREMSE_MS = 500;

  const txt = (key, ersatz) => (typeof t === 'function' && t(key)) || ersatz;

  /* Ein einziges Element zum Auspacken des HTML. Ein neues je Seite wäre
     bei hundert Seiten hundert Mal Aufräumarbeit für nichts.

     Aus einem eigenen, leeren Dokument: ein loses div in DIESEM Dokument ist
     lebendig – der Browser lädt darin Bilder und feuert onerror, und der
     Text hier ist noch nicht bereinigt. */
  const auspacker = document.implementation.createHTMLDocument('').createElement('div');

  /**
   * Der reine Text einer Seite.
   *
   * `<br>` und die Blockenden werden zu Zeilenumbrüchen. Ohne das zählte
   * „Ende</p><p>Anfang" als ein einziges Wort.
   */
  function textAusHtml(html) {
    const roh = String(html || '');
    if (!roh) return '';

    // Kein HTML? Dann ist es schon Text (ältere Seiten, reine Textseiten)
    if (!roh.includes('<')) return roh;

    auspacker.innerHTML = roh;
    auspacker.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
    auspacker.querySelectorAll('p, div, li, h1, h2, h3, tr, blockquote, pre')
      .forEach(el => el.appendChild(document.createTextNode('\n')));
    const text = auspacker.textContent || '';
    auspacker.replaceChildren();      // nichts liegen lassen
    return text;
  }

  /**
   * Die vier Zahlen zu einem Stück Text.
   *
   * Eigene Funktion, weil hier die Feinheiten sitzen und sie sich sonst
   * nicht prüfen ließen (scripts/test-neue-teile.js):
   *
   *   · Zeilenenden werden vereinheitlicht. Ein \r\n wären sonst ZWEI
   *     Zeichen für einen Umbruch, und die Zahl hinge daran, woher der
   *     Text stammt.
   *   · Gezählt werden Zeichen, nicht Bytes – „ä" ist eines.
   *   · Ein Wort ist alles ohne Leerraum dazwischen. Zwei Leerzeichen
   *     hintereinander machen daraus kein leeres Wort.
   *   · Ein Absatz ist eine Zeile, in der etwas steht. Leerzeilen zählen
   *     nicht mit – sonst hätte jedes Heft doppelt so viele.
   *   · Das Nullbreiten-Leerzeichen fällt weg. Es steht im
   *     Abstandshalter, den ein Klick rechts neben schon geschriebenen
   *     Text setzt (canvas/text.js), und hält ihn dort am Leben – es ist
   *     Bedienung und kein Inhalt. Gezählt gehört es aus zwei Gründen
   *     nicht: es wäre ein Zeichen, das niemand sieht, und es klebte
   *     zwei Wörter zu einem zusammen.
   */
  function zaehleText(roh) {
    const sauber = String(roh || '')
      .replace(/\u200b/g, ' ')
      .replace(/\r\n?/g, '\n').trim();
    return {
      zeichenMit: sauber.length,
      zeichenOhne: sauber.replace(/\s/g, '').length,
      woerter: sauber ? (sauber.match(/[^\s]+/g) || []).length : 0,
      absaetze: sauber ? sauber.split('\n').filter(z => z.trim().length > 0).length : 0
    };
  }

  /** Die Striche einer Seite – erst die laufende Fassung, dann die abgelegte. */
  function stricheVon(page) {
    const laufend = (typeof S !== 'undefined' && S.strokeHistory)
      ? S.strokeHistory[page.id] : null;
    const liste = laufend || page.inkStrokes || [];
    return Array.isArray(liste) ? liste.length : 0;
  }

  /**
   * Zählt das ganze Heft durch.
   *
   * @returns {object|null} alle Zahlen – oder null, wenn kein Heft offen ist
   */
  function zaehle() {
    const nb = (typeof getNb === 'function') ? getNb() : null;
    if (!nb) return null;

    const seiten = (typeof notebookPages === 'function')
      ? notebookPages(nb) : (nb.pages || []);

    const stuecke = [];
    let striche = 0, bilder = 0, formen = 0, formeln = 0, dateien = 0;

    for (const page of seiten) {
      if (!page) continue;
      stuecke.push(textAusHtml(page.textContent));
      striche += stricheVon(page);

      for (const obj of (page.objects || [])) {
        if (obj.kind === 'image') bilder++;
        else if (obj.kind === 'shape') formen++;
        else if (obj.kind === 'formula') formeln++;
        else dateien++;
      }

      /* Ein Seitenbild ist auch ein Bild. Es steht nicht in `objects`,
         sondern ist der Hintergrund der Seite – so entstehen Seiten aus
         einem PDF oder aus einem eingefügten Bild. Wer nachzählt, was in
         seinem Heft steckt, meint die auch. */
      if (page.bgImg) bilder++;
    }

    let kommentare = 0;
    if (Array.isArray(nb.comments)) kommentare = nb.comments.length;

    return {
      ...zaehleText(stuecke.join('\n')),
      seiten: seiten.length,
      striche, bilder, formen, formeln, dateien, kommentare
    };
  }
  window.zaehleHeft = zaehle;

  /* ── Die Seite, auf der man gerade ist ───────────────────────────── */

  /**
   * Die Seite, die gerade im Blick ist (S.activePgId, gesetzt vom
   * Beobachter in app.js), mit ihrer Nummer im Heft. Die Nummer ist die im
   * ganzen Heft wie überall sonst: Seite 5 heißt auch im Abschnitt Seite 5.
   */
  function aktuelleSeite() {
    const nb = (typeof getNb === 'function') ? getNb() : null;
    if (!nb || typeof S === 'undefined' || !S.activePgId) return null;
    const seiten = (typeof notebookPages === 'function') ? notebookPages(nb) : (nb.pages || []);
    const i = seiten.findIndex(p => p && p.id === S.activePgId);
    if (i === -1) return null;
    return { id: seiten[i].id, nr: i + 1, ...zaehleText(textAusHtml(seiten[i].textContent)) };
  }

  /* ── Was markiert ist ─────────────────────────────────────────────── */

  let markiert = null;

  /**
   * Die Zahlen zum markierten Text, nur auf den Blättern. Eine Markierung
   * im Suchfeld oder in einem Fenster ist kein Text des Hefts.
   *
   * Selection.toString() trennt Absätze schon mit Zeilenumbrüchen; das Ende
   * eines Absatzes klebt also nicht am Anfang des nächsten.
   */
  function leseMarkierung() {
    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const knoten = sel.anchorNode;
    const el = knoten && (knoten.nodeType === 1 ? knoten : knoten.parentElement);
    if (!el || !el.closest('#pg-scroll')) return null;
    const z = zaehleText(sel.toString());
    return z.zeichenMit ? z : null;
  }

  let selTimer = null;
  document.addEventListener('selectionchange', () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      const neu = leseMarkierung();
      // selectionchange kommt beim Tippen bei jedem Anschlag – nur bei echter Änderung zeichnen
      if (JSON.stringify(neu) === JSON.stringify(markiert)) return;
      markiert = neu;
      zeichneFuss();
      if (fensterOffen()) fuelleFenster();
    }, 120);
  });

  /* ── Der Knopf ganz unten in der Navigation ──────────────────────── */

  let fuss = null;
  let letzte = null;

  /** 12345 → „12 345". Ein schmales Leerzeichen, damit nichts umbricht. */
  function zahl(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  /** „1 Wort", „2 Wörter" */
  function wortWort(n) {
    return n === 1 ? txt('countWordOne', 'Wort') : txt('countWordsShort', 'Wörter');
  }

  function baueFuss() {
    if (fuss) return fuss;
    const leiste = document.getElementById('side-content');
    if (!leiste) return null;

    fuss = document.createElement('button');
    fuss.type = 'button';
    fuss.id = 'nav-umfang';
    fuss.className = 'nav-umfang';
    /* Der Klick darf die Markierung nicht aufheben – sonst stünde im
       Fenster nie, wie viel markiert war. */
    fuss.addEventListener('mousedown', (e) => e.preventDefault());
    fuss.addEventListener('click', oeffne);
    leiste.appendChild(fuss);
    return fuss;
  }

  function span(klasse, text) {
    const s = document.createElement('span');
    s.className = klasse;
    s.textContent = text;
    return s;
  }

  let gezeichneteSeite = null;

  function zeichneFuss() {
    const el = baueFuss();
    if (!el) return;
    el.replaceChildren();
    if (!letzte) return;

    /* Was markiert ist, steht oben und in der Farbe der Auswahl: es ist
       das, wonach man in dem Moment fragt. */
    if (markiert) {
      el.appendChild(span('nav-umfang-markiert',
        txt('countSelected', 'Markiert') + ': ' + zahl(markiert.woerter) + ' ' + wortWort(markiert.woerter)));
    }

    const haupt = document.createElement('span');
    haupt.className = 'nav-umfang-haupt';
    haupt.append(span('nav-umfang-zahl', zahl(letzte.woerter)),
      span('nav-umfang-wort', wortWort(letzte.woerter) + ' ' + txt('countInNotebook', 'im Heft')));
    el.appendChild(haupt);

    const seite = aktuelleSeite();
    gezeichneteSeite = seite ? seite.id : null;
    if (seite) {
      el.appendChild(span('nav-umfang-seite',
        txt('countPageN', 'Seite {n}').replace('{n}', seite.nr) + ': '
        + zahl(seite.woerter) + ' ' + wortWort(seite.woerter)));
    }
    el.title = txt('countOpenDetails', 'Für Einzelheiten anklicken');
  }

  /* ── Neu rechnen, aber gebremst ───────────────────────────────────── */

  let timer = null;

  function frischAuf(sofort) {
    clearTimeout(timer);
    const tun = () => {
      timer = null;
      letzte = zaehle();
      zeichneFuss();
      if (fensterOffen()) fuelleFenster();
    };
    if (sofort) tun();
    else timer = setTimeout(tun, BREMSE_MS);
  }
  window.refreshWordCount = frischAuf;

  /* Was den Zähler bewegt. Bewusst am Dokument und in der Erfassungs-
     phase: die Seiten werden ununterbrochen neu gebaut, und ein Griff an
     jedem einzelnen Textfeld ginge bei jedem Neuaufbau verloren. */
  document.addEventListener('input', (e) => {
    if (e.target?.classList?.contains('j-text')) frischAuf();
  }, true);

  /* Handschrift, Radieren, verschobene Objekte: alles endet mit dem
     Loslassen des Zeigers. Ein einzelner Griff dafür ist genauer als der
     Versuch, jede zeichnende Stelle einzeln zu benachrichtigen. */
  document.addEventListener('pointerup', () => frischAuf(), true);
  document.addEventListener('pointercancel', () => frischAuf(), true);

  window.addEventListener('language-changed', () => frischAuf(true));

  /* ── Das Fenster mit allen Zahlen ─────────────────────────────────── */

  let fenster = null;

  function fensterOffen() {
    return !!fenster?.open;
  }

  function baueFenster() {
    if (fenster) return fenster;

    fenster = document.createElement('dialog');
    fenster.className = 'overlay';
    fenster.id = 'ov-count';
    /* Der schlichte Fenster-Bauplan (wie die Rückfragen): .modal bringt
       den Innenabstand selbst mit. Der Kopf mit Trennlinie (.modal-head)
       gehört zu Fenstern OHNE eigenen Abstand – hier wäre er doppelt. */
    fenster.innerHTML =
      '<div class="modal count-modal">'
      + '<h3 id="count-title"></h3>'
      + '<div class="count-body" id="count-body"></div>'
      + '<div class="modal-btns"><button class="ok-btn" id="count-ok"></button></div>'
      + '</div>';
    document.body.appendChild(fenster);

    fenster.querySelector('#count-ok').addEventListener('click', schliesse);
    fenster.addEventListener('click', (e) => { if (e.target === fenster) schliesse(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && fensterOffen()) schliesse();
    });
    return fenster;
  }

  /** Eine Zeile der Aufstellung. `stark` hebt die drei wichtigsten hervor. */
  function zeile(name, wert, stark) {
    const z = document.createElement('div');
    z.className = 'count-row' + (stark ? ' stark' : '');
    const n = document.createElement('span');
    n.className = 'count-row-name';
    n.textContent = name;
    const w = document.createElement('span');
    w.className = 'count-row-val';
    w.textContent = zahl(wert);
    z.append(n, w);
    return z;
  }

  function gruppe(titel) {
    const g = document.createElement('div');
    g.className = 'count-group';
    g.textContent = titel;
    return g;
  }

  function fuelleFenster() {
    const koerper = fenster && fenster.querySelector('#count-body');
    if (!koerper) return;

    const kopf = fenster.querySelector('#count-title');
    if (kopf) kopf.textContent = txt('countTitle', 'Umfang');
    const ok = fenster.querySelector('#count-ok');
    if (ok) ok.textContent = txt('done', 'Fertig');

    koerper.replaceChildren();
    const z = letzte;
    if (!z) {
      const leer = document.createElement('div');
      leer.className = 'count-empty';
      leer.textContent = txt('countNothing', 'Hier ist noch nichts zu zählen.');
      koerper.appendChild(leer);
      return;
    }

    /* Erst das Kleine, nach dem man gerade fragt: das Markierte, dann die
       Seite, auf der man ist. Danach das ganze Heft. */
    if (markiert) {
      koerper.appendChild(gruppe(txt('countSelected', 'Markiert')));
      koerper.appendChild(zeile(txt('countWords', 'Wörter'), markiert.woerter, true));
      koerper.appendChild(zeile(txt('countChars', 'Zeichen (mit Leerzeichen)'), markiert.zeichenMit));
      koerper.appendChild(zeile(txt('countCharsNoSpace', 'Zeichen (ohne Leerzeichen)'), markiert.zeichenOhne));
    }
    const seite = aktuelleSeite();
    if (seite) {
      koerper.appendChild(gruppe(txt('countPageN', 'Seite {n}').replace('{n}', seite.nr)));
      koerper.appendChild(zeile(txt('countWords', 'Wörter'), seite.woerter, true));
      koerper.appendChild(zeile(txt('countChars', 'Zeichen (mit Leerzeichen)'), seite.zeichenMit));
      koerper.appendChild(zeile(txt('countCharsNoSpace', 'Zeichen (ohne Leerzeichen)'), seite.zeichenOhne));
    }

    /* Das ganze Heft in EINER Gruppe, die Seiten zuerst. Bis zum 15. 11.
       2026 waren es zwei („Text“ und „Auf dem Papier“) – gewünscht ist eine
       Aufstellung des Hefts, die mit dem Gröbsten anfängt. */
    koerper.appendChild(gruppe(txt('countGroupNotebook', 'Ganzes Heft')));
    koerper.appendChild(zeile(txt('countPages', 'Seiten'), z.seiten, true));
    koerper.appendChild(zeile(txt('countWords', 'Wörter'), z.woerter, true));
    koerper.appendChild(zeile(txt('countChars', 'Zeichen (mit Leerzeichen)'), z.zeichenMit));
    koerper.appendChild(zeile(txt('countCharsNoSpace', 'Zeichen (ohne Leerzeichen)'), z.zeichenOhne));
    koerper.appendChild(zeile(txt('countParagraphs', 'Absätze'), z.absaetze));
    koerper.appendChild(zeile(txt('countStrokes', 'Striche'), z.striche));
    koerper.appendChild(zeile(txt('countImages', 'Bilder'), z.bilder));
    koerper.appendChild(zeile(txt('countShapes', 'Formen'), z.formen));
    koerper.appendChild(zeile(txt('countFormulas', 'Formeln'), z.formeln));
    if (z.dateien) koerper.appendChild(zeile(txt('countFiles', 'Dateien'), z.dateien));
    koerper.appendChild(zeile(txt('comments', 'Kommentare'), z.kommentare));
  }

  function oeffne() {
    /* Der Klick unten in der Navigation lässt die Markierung stehen (baueFuss).
       Dann stünde aber auch das Schild „Kommentar“ an ihr noch da, und das
       liegt über allen Fenstern (ui/comments.js, z-index 1300) – mitten auf
       der Aufstellung. Beim nächsten Markieren kommt es von selbst wieder. */
    const kommentarSchild = document.getElementById('comment-add-pop');
    if (kommentarSchild) kommentarSchild.style.display = 'none';
    baueFenster();
    frischAuf(true);          // im Fenster sollen die Zahlen stimmen
    fuelleFenster();
    zeigeFenster(fenster);
  }
  window.openWordCount = oeffne;

  function schliesse() {
    if (fenster) fenster.close();
  }

  /* Beim Öffnen eines Hefts neu zählen, und die Zeile „Seite n“ nachziehen,
     wenn man auf eine andere Seite rollt. Das Rollen setzt S.activePgId
     (app.js) ohne eigenes Ereignis; der Zustand ist hier abzulesen, und
     dieser Takt kostet nichts. */
  setInterval(() => {
    const imHeft = document.getElementById('view-journal');
    const offen = !!imHeft && imHeft.style.display !== 'none';
    if (!offen) return;
    if (!letzte) frischAuf(true);
    else if (typeof S !== 'undefined' && (S.activePgId || null) !== gezeichneteSeite) zeichneFuss();
  }, 1000);
})();
