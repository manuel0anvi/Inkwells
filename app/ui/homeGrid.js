'use strict';

/* ── HOME GRID ── */
let _dragState = null;

/* Hefte, die gerade in den Papierkorb wandern.
   >>> Warum das hier steht und nicht an der Karte <<<
   Der Kreisel hing an dem DOM-Element, das beim Löschen gefunden wurde.
   Sobald aber irgendein anderes Löschen fertig wurde, baute
   renderHomeGrid() das ganze Raster neu – und die Karte des noch
   laufenden Hefts war danach ein frisches Element ohne die Klasse. Bei
   zwei Löschungen kurz nacheinander verschwand der Kreisel des zweiten
   also, sobald das erste durch war, obwohl es noch Sekunden weiterlief.
   Als Kennung überlebt der Zustand jeden Neuaufbau. */
const _deleting = new Set();

/** Kreisel sofort zeigen oder wegnehmen, ohne das ganze Raster neu zu bauen.
    Über dataset gesucht statt per Selektor: eine Heft-Kennung darf Zeichen
    enthalten, die in einem CSS-Selektor gesondert behandelt werden müssten. */
function markDeletingCard(nbId) {
  const card = Array.from(document.querySelectorAll('.nb-card'))
    .find(c => c.dataset.nbId === nbId);
  card?.classList.toggle('nb-card-busy', _deleting.has(nbId));
}

/* ══════════════════════════════════════════════════════════════════════
   DAS LADE-REGAL

   >>> Gewünscht: „beim Öffnen eine Ladeanimation – die Einbände atmen, und
   zwar nur so lange, bis geladen ist, nicht eine feste Zeit“ <<<
   core/init.js ruft zeigeLadeRegal mit den Einträgen des Verzeichnisses,
   bevor es ein einziges Heft gelesen hat. Daraus entstehen gleich die
   richtigen Einbände – in Reihenfolge und Farbe, aber noch blass und ohne
   Namen – und sie atmen (css/neuentwurf.css, .nb-laedt). Ist ein Heft
   gelesen, ruft init.js heftImLadeRegal: genau dieser Einband hört auf zu
   atmen und blendet in seine volle Farbe, mit Name und Seitenzahl.

   >>> Der Übergang reisst beim Neuzeichnen nicht ab <<<
   Ist das letzte Heft da, zeichnet renderHomeGrid das echte Regal – oft
   mitten im Überblenden des zuletzt gelesenen Einbands. Die neue Karte
   setzt die Bewegung deshalb dort fort, wo die alte stand: _gelesenUm
   merkt sich den Zeitpunkt, und eine negative Verzögerung lässt die
   Animation bei der richtigen Stelle beginnen (geradeGelesen).
   ══════════════════════════════════════════════════════════════════════ */
let _ladeRegalAktiv = false;
const _gelesenUm = new Map();
const UEBERBLENDEN_MS = 650;

function geradeGelesen(el, nbId) {
  const um = _gelesenUm.get(String(nbId));
  if (!um) return;
  const vorbei = performance.now() - um;
  if (vorbei >= UEBERBLENDEN_MS) { _gelesenUm.delete(String(nbId)); return; }
  el.classList.add('nb-geladen');
  el.style.setProperty('--gelesen-vor', (-vorbei) + 'ms');
}

function ladeKarte(farbe, nbId) {
  const card = document.createElement('div');
  card.className = 'nb-card nb-laedt';
  card.dataset.nbId = nbId;
  card.style.setProperty('--nb-color', farbe || '');
  card.setAttribute('aria-hidden', 'true');
  card.innerHTML = '<div class="nb-card-spine"></div><div class="nb-card-body">'
    + '<div class="nb-card-name"></div><div class="nb-card-meta"><span></span></div></div>';
  card.querySelector('.nb-card-spine').style.background = farbe || '';
  return card;
}

/** @param {{id: string, color?: string, updatedAt?: string}[]} eintraege */
function zeigeLadeRegal(eintraege) {
  const grid = E('nb-grid');
  if (!grid || !eintraege.length) return;
  _ladeRegalAktiv = true;
  grid.replaceChildren();
  eintraege.forEach((e, i) => {
    const karte = ladeKarte(e.color, e.id);
    karte.style.setProperty('--n', i);   // eine leise Welle durchs Regal statt Gleichtakt
    grid.appendChild(karte);
  });

  /* Das große Heft links: das zuletzt gespeicherte laut Verzeichnis. Welches
     es am Ende wirklich wird (Vorschlag, offenes Heft), entscheidet
     zeigeWeiterschreiben, sobald alles da ist – meist ist es dasselbe. */
  const fach = E('home-continue'), haupt = E('home-main');
  if (!fach || !haupt) return;
  const zeit = e => Date.parse(e.updatedAt || '') || 0;
  const vorn = eintraege.slice().sort((a, b) => zeit(b) - zeit(a))[0];
  fach.replaceChildren();
  haupt.classList.remove('home-main-leer');
  const titel = document.createElement('div');
  titel.className = 'home-continue-label';
  titel.setAttribute('aria-hidden', 'true');
  const einband = document.createElement('div');
  einband.className = 'home-continue-cover nb-laedt';
  einband.dataset.nbId = vorn.id;
  einband.setAttribute('aria-hidden', 'true');
  einband.style.setProperty('--nb-color', vorn.color || '');
  einband.innerHTML = '<span class="home-continue-name"></span><span class="home-continue-meta"></span>';
  fach.append(titel, einband);
}

/** Ein Heft ist gelesen: sein Einband hört auf zu atmen. */
function heftImLadeRegal(eintrag, nb) {
  if (!_ladeRegalAktiv) return;
  _gelesenUm.set(String(eintrag.id), performance.now());
  const seiten = (nb.pages || []).length;
  const zahl = seiten + ' ' + (seiten !== 1 ? t('pages') : t('page'));
  const passt = el => el.dataset.nbId === String(eintrag.id) && el.classList.contains('nb-laedt');
  for (const el of document.querySelectorAll('#nb-grid .nb-card, #home-continue .home-continue-cover')) {
    if (!passt(el)) continue;
    // Name und Farbe als Text bzw. Eigenschaft – sie stammen aus der Heftdatei
    el.style.setProperty('--nb-color', nb.color || '');
    const ruecken = el.querySelector('.nb-card-spine');
    if (ruecken) ruecken.style.background = nb.color || '';
    const name = el.querySelector('.nb-card-name, .home-continue-name');
    if (name) name.textContent = nb.name || '';
    const meta = el.querySelector('.nb-card-meta span, .home-continue-meta');
    if (meta) meta.textContent = zahl;
    el.classList.remove('nb-laedt');
    geradeGelesen(el, eintrag.id);
  }
}

/** Alles gelesen (oder abgebrochen): ab jetzt zeichnet renderHomeGrid wieder. */
function beendeLadeRegal() {
  _ladeRegalAktiv = false;
}

function renderHomeGrid() {
  // Geteilte Dokumente liegen zwar mit in S.notebooks (der Editor holt sich
  // alles über getNb), gehören aber nicht auf die Seite „Meine Hefte".
  const own = typeof ownNotebooks === 'function' ? ownNotebooks() : S.notebooks;
  console.log('[HomeGrid] Rendering home grid. Notebooks in state:', own.length);
  /* Mitten im Ziehen nicht neu bauen: die gezogene Karte und ihre Lücke
     wären weg. Es wird nach dem Loslassen nachgeholt (landen). */
  if (_dragState) { _dragState.neuZeichnen = true; return; }
  /* Während die Hefte beim Start gelesen werden, steht das Lade-Regal
     (zeigeLadeRegal, unten). S.notebooks ist dann noch leer – wer jetzt
     neu zeichnete, ersetzte es durch „Erstes Heft anlegen“. Gezeichnet
     wird, sobald alles gelesen ist (core/init.js). */
  if (_ladeRegalAktiv) return;
  const grid = E('nb-grid'); grid.replaceChildren();
  /* Ausgeblendete Hefte stehen ganz unten hinter einem Knopf
     (core/ausgeblendet.js) – dieselbe Karte, nur nicht zum Umsortieren. */
  const unten = E('ausgeblendet-eigene');
  if (unten) unten.replaceChildren();
  const sichtbar = own.filter(nb => !heftAusgeblendet(nb.id));
  const versteckt = unten ? own.filter(nb => heftAusgeblendet(nb.id)) : [];
  for (const nb of sichtbar) grid.appendChild(heftKarte(nb, false));
  for (const nb of versteckt) unten.appendChild(heftKarte(nb, true));
  if (typeof Ausgeblendet !== 'undefined') Ausgeblendet.melde('heft', versteckt.length);

  function heftKarte(nb, ausgeblendet) {
    const pageCount = (nb.pages || []).length;
    const pageLabel = pageCount !== 1 ? t('pages') : t('page');
    const card = document.createElement('div');
    card.className = 'nb-card'
      + (S.activeNbId === nb.id ? ' active' : '')
      + (_deleting.has(nb.id) ? ' nb-card-busy' : '');
    geradeGelesen(card, nb.id);
    card.dataset.nbId = nb.id;
    card.style.setProperty('--nb-color', nb.color);
    /* Name und Farbe stehen in der Heftdatei, und die kann von jemand anderem
       stammen. Deshalb gehen sie als Eigenschaft hinein und nicht als HTML:
       ein <img onerror> im Namen liefe sonst im Fenster mit window.api. */
    card.innerHTML = `<div class="nb-card-spine"></div>`
      + `<div class="nb-card-body">`
      + `<button class="nb-card-edit-btn" title="${t('edit')}">⋯</button>`
      + `<div class="nb-card-name"></div>`
      + `<div class="nb-card-bg"></div>`
      + `<div class="nb-card-meta"><span>${pageCount} ${pageLabel}<span class="nb-card-groesse"></span></span>`
      + `${typeof shareMarkHTML === 'function' ? shareMarkHTML(shareMarkFor(nb), 'nb-card-share') : ''}</div>`
      + `</div>`;
    card.querySelector('.nb-card-spine').style.background = nb.color || '';
    card.querySelector('.nb-card-name').textContent = nb.name || '';
    card.querySelector('.nb-card-bg').style.cssText = BG_STYLE[nb.defaultBg] || '';
    /* Der Druck darf nicht bis zum Dokument: dort schlösse er das offene Menü,
       und der Klick danach machte es sofort wieder auf. So schaltet der Knopf um. */
    const punkte = card.querySelector('.nb-card-edit-btn');
    punkte.addEventListener('pointerdown', e => e.stopPropagation());
    punkte.addEventListener('click', e => {
      e.stopPropagation();
      if (E('ctx-menu').style.display !== 'none' && _ctxNbId === nb.id) { hideCtxMenu(); return; }
      showCtxMenu(e.clientX, e.clientY, nb.id);
    });
    // Die Dateigrösse erst beim Überfahren – und jedes Mal frisch (zeigeDateigroesse)
    card.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') zeigeDateigroesse(card, nb.id); });
    // Mit Zoom aus der Karte heraus (ui/heftZoom.js)
    card.addEventListener('click', (e) => {
      if (_dragState) return;
      if (window.oeffneHeftMitZoom) oeffneHeftMitZoom(nb.id, card); else openNotebook(nb.id);
    });
    card.addEventListener('contextmenu', e => { e.preventDefault(); showCtxMenu(e.clientX, e.clientY, nb.id); });

    /* Umsortiert wird nur oben: unten gibt es keine Reihenfolge, die man
       ziehen könnte. */
    if (!ausgeblendet) card.addEventListener('pointerdown', handleDragStart);
    else card.classList.add('nb-card-ausgeblendet');
    return card;
  }

  // Ganz leer: sagen, wie es losgeht (die Karte hat ihren Stil schon lange)
  if (!own.length && !(S.fehlendeHefte || []).length) {
    const neu = document.createElement('button');
    neu.type = 'button';
    neu.className = 'nb-add-card';
    const plus = document.createElement('span');
    plus.textContent = t('createFirstNotebook') || 'Erstes Heft anlegen';
    neu.appendChild(plus);
    neu.addEventListener('click', () => openNbModal());
    grid.appendChild(neu);
  }

  /* Hefte, deren Datei gerade nicht da ist (core/init.js). Eine eigene Art
     Karte: sie lässt sich nicht öffnen und nicht einsortieren. */
  for (const f of (S.fehlendeHefte || [])) {
    if (own.some(nb => nb.id === f.id)) continue;
    const karte = document.createElement('div');
    karte.className = 'nb-fehlt-karte';
    karte.title = f.path || '';
    const name = document.createElement('div');
    name.className = 'nb-fehlt-name';
    name.textContent = f.name || '';
    const hinweis = document.createElement('div');
    hinweis.className = 'nb-fehlt-hinweis';
    hinweis.textContent = t('notebookUnreachable') || 'Nicht erreichbar';
    const nochmal = document.createElement('button');
    nochmal.className = 'nb-fehlt-knopf';
    nochmal.textContent = t('tryAgain') || 'Erneut versuchen';
    nochmal.addEventListener('click', () => loadNotebooksFromRegistry());
    const weg = document.createElement('button');
    weg.className = 'nb-fehlt-knopf';
    weg.textContent = t('removeFromList') || 'Aus der Liste entfernen';
    weg.addEventListener('click', async () => {
      const ja = await showConfirm((t('removeFromListConfirm')
        || '„{name}“ aus der Liste entfernen? Die Datei selbst bleibt, falls sie noch existiert.')
        .replace('{name}', f.name || ''));
      if (!ja) return;
      await Registry.remove(f.id);
      S.fehlendeHefte = S.fehlendeHefte.filter(e => e.id !== f.id);
      renderHomeGrid();
    });
    karte.append(name, hinweis, nochmal, weg);
    grid.appendChild(karte);
  }

  // Ein ausgeblendetes Heft gehört auch nicht gross nach vorn
  zeigeWeiterschreiben(sichtbar);
  passeNamenEin();
}

/** Steht dieses eigene Heft unten bei den ausgeblendeten? (core/ausgeblendet.js) */
function heftAusgeblendet(id) {
  return typeof Ausgeblendet !== 'undefined' && Ausgeblendet.ist('heft', id);
}
if (typeof Ausgeblendet !== 'undefined') Ausgeblendet.beiAenderung(() => renderHomeGrid());

/* ══════════════════════════════════════════════════════════════════════
   LANGE WÖRTER IM NAMEN

   „Semesterplan“ und „Abschlussarbeit“ passen bei 20 px nicht in eine
   Zeile der Karte und wurden mitten im Wort umbrochen („Semesterpla / n“).
   hyphens: auto hilft hier nicht: Electron bringt unter Windows kein
   Trennwörterbuch mit, und ohne Wörterbuch trennt Chromium gar nicht.

   Deshalb wird die Schrift eines Namens so weit kleiner, bis sein längstes
   Wort in die Zeile passt – gemessen, nicht geschätzt, denn Cormorant ist
   schmal und ein „m“ breiter als ein „i“. Erst unterhalb der kleinsten
   Größe bricht das Wort wieder (overflow-wrap in css/neuentwurf.css).
   ══════════════════════════════════════════════════════════════════════ */
const NAMEN_KLEINSTE = [['.nb-card-name', 15], ['.home-continue-name', 28]];

function passeNamenEin() {
  for (const [wahl, kleinste] of NAMEN_KLEINSTE) {
    for (const el of document.querySelectorAll(wahl)) {
      el.style.fontSize = '';
      if (!el.clientWidth) continue;          // Übersicht gerade nicht zu sehen
      // Beide Arten, ein Wort zu teilen, beim Messen aus: der große Einband
      // trägt word-break: break-word, die Karten overflow-wrap: anywhere
      el.style.overflowWrap = 'normal';
      el.style.wordBreak = 'normal';
      /* Als Flex-Element macht sich der Name sonst so breit wie sein
         längstes Wort – dann läuft nicht er über, sondern der Einband,
         und die Messung unten sähe nichts (so beim großen „Zuletzt
         geöffnet“). Beim Messen darf er nicht breiter als sein Platz sein. */
      el.style.minWidth = '0';
      el.style.maxWidth = '100%';
      let groesse = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && groesse > kleinste) {
        groesse -= 1;
        el.style.fontSize = groesse + 'px';
      }
      el.style.overflowWrap = '';
      el.style.wordBreak = '';
      el.style.minWidth = '';
      el.style.maxWidth = '';
    }
  }
}

/* Die Karten werden mit dem Fenster breiter und schmaler (auto-fill) –
   und beim Zurückkehren aus einem Heft erst wieder sichtbar. Beides
   ändert die Breite des Regals. */
if (typeof ResizeObserver === 'function' && E('nb-grid')) {
  let geplant = 0;
  new ResizeObserver(() => {
    if (geplant) return;
    geplant = requestAnimationFrame(() => { geplant = 0; passeNamenEin(); });
  }).observe(E('nb-grid'));
}

/* ══════════════════════════════════════════════════════════════════════
   WEITERSCHREIBEN

   Links in der Übersicht steht groß das Heft, an dem zuletzt gearbeitet
   wurde – die häufigste Absicht beim Öffnen der App ist, dort weiter-
   zumachen. „Zuletzt“ heisst: das offene Heft, sonst das zuletzt
   gespeicherte (updatedAt, core/fileManager.js). Ein Heft ohne Datum
   zählt als ältestes, damit ein frisch geladenes Altheft nicht vorne steht.

   Ist in den Einstellungen „Vorschlag“ gewählt (die Vorgabe) und hat die
   App genug gelernt, steht stattdessen das Heft vorn, das um diese Zeit
   meist offen ist (core/heftRhythmus.js).
   ══════════════════════════════════════════════════════════════════════ */
function zeigeWeiterschreiben(own) {
  const fach = E('home-continue'), haupt = E('home-main');
  if (!fach || !haupt) return;
  fach.replaceChildren();
  const zeit = nb => Date.parse(nb.updatedAt || '') || 0;
  const vorschlag = (typeof schlageHeftVor === 'function' && heftVorneVorschlag())
    ? schlageHeftVor(own, new Date()) : null;
  const nb = (vorschlag && own.find(n => String(n.id) === vorschlag))
    || own.find(n => n.id === S.activeNbId)
    || own.slice().sort((a, b) => zeit(b) - zeit(a))[0];
  haupt.classList.toggle('home-main-leer', !nb);
  if (!nb) return;

  /* Ohne Überschrift – gewünscht: weder „Zuletzt geöffnet“ noch
     „Vorschlag“. Die Zeile bleibt als leerer Platzhalter stehen: sie ist
     so hoch wie die Kopfzeile des Regals daneben (46 px, css/neuentwurf.css),
     damit beide Einbände auf derselben Höhe anfangen, und die Höhe des
     großen Hefts rechnet mit ihr. */
  const titel = document.createElement('div');
  titel.className = 'home-continue-label';
  titel.setAttribute('aria-hidden', 'true');

  const einband = document.createElement('button');
  einband.type = 'button';
  einband.className = 'home-continue-cover';
  geradeGelesen(einband, nb.id);
  // Für den Zoom zwischen Übersicht und Heft (ui/heftZoom.js)
  einband.dataset.nbId = nb.id;
  einband.style.setProperty('--nb-color', nb.color || '');
  // Name als Text, nicht als HTML – er stammt aus der Heftdatei (siehe oben)
  const name = document.createElement('span');
  name.className = 'home-continue-name';
  name.textContent = nb.name || '';
  const seiten = (nb.pages || []).length;
  const zahl = document.createElement('span');
  zahl.className = 'home-continue-meta';
  zahl.textContent = seiten + ' ' + (seiten !== 1 ? t('pages') : t('page'));
  einband.append(name, zahl);
  einband.addEventListener('click', () => {
    if (window.oeffneHeftMitZoom) oeffneHeftMitZoom(nb.id, einband); else openNotebook(nb.id);
  });

  fach.append(titel, einband);
  const wann = zeit(nb);
  if (wann) {
    const datum = document.createElement('div');
    datum.className = 'home-continue-when';
    const sprache = (typeof _currentLang !== 'undefined' && _currentLang) || 'de';
    datum.textContent = new Date(wann).toLocaleString(sprache, { dateStyle: 'medium', timeStyle: 'short' });
    fach.appendChild(datum);
  }
}

/* ══════════════════════════════════════════════════════════════════════
   WIE GROSS IST DAS HEFT?

   Steht beim Überfahren einer Karte neben der Seitenzahl – und nur dann:
   im Alltag ist die Zahl Rauschen, gefragt ist sie, wenn der Platz knapp
   wird oder ein Heft auffällig langsam lädt. Bis 1000 KB in KB, darüber in
   MB, ab 1000 MB in GB (1 KB = 1024 Byte, wie im Explorer).

   Gemessen wird die DATEI (main.js, file-size), nicht das Heft im
   Speicher: nur die Datei geht in die Cloud und belegt Platz. Und jedes
   Mal neu, denn sie ändert sich mit jedem Speichern.
   ══════════════════════════════════════════════════════════════════════ */
function formatDateigroesse(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  const sprache = (typeof _currentLang !== 'undefined' && _currentLang) || 'de';
  const zahl = (v, stellen) => v.toLocaleString(sprache, { maximumFractionDigits: stellen });
  const kb = bytes / 1024;
  if (kb < 1000) return zahl(Math.max(1, Math.round(kb)), 0) + ' KB';
  const mb = kb / 1024;
  if (mb < 1000) return zahl(mb, 1) + ' MB';
  return zahl(mb / 1024, 2) + ' GB';
}

async function zeigeDateigroesse(card, nbId) {
  const feld = card.querySelector('.nb-card-groesse');
  const pfad = typeof FileManager_ !== 'undefined' ? FileManager_.getNotebookFilePath(nbId) : null;
  if (!feld || !pfad || !window.api?.fileSize) return;
  const bytes = await window.api.fileSize(pfad).catch(() => null);
  const text = formatDateigroesse(bytes);
  feld.textContent = text ? ' · ' + text : '';
}

// New notebook button click handler
E('btn-new-nb').addEventListener('click', () => openNbModal(null));

/* ══════════════════════════════════════════════════════════════════════
   WAS ANGEKOMMEN IST – UND WAS NICHT

   Ein Word-Dokument bringt Dinge mit, die Inkwells nicht kennt:
   Schriftgrößen, Zeilenabstände, Kopfzeilen. Die gehen verloren, und
   das ist keine Nachlässigkeit, sondern die Bauart – Inkwells schreibt
   auf liniertes Papier mit fester Zeilenhöhe.

   Ohne diesen Hinweis sucht man den verlorenen Zeilenabstand für einen
   Fehler und meldet ihn als solchen. Deshalb steht am Ende, was
   übernommen wurde und was nicht.

   Ein Fenster und keine Kurznachricht: eine Aufzählung von fünf Punkten
   ist in einem Toast nicht zu lesen, und weg ist er auch schon.
   ══════════════════════════════════════════════════════════════════════ */
function zeigeImportBericht(bericht) {
  const teile = [];
  teile.push((t('importPages') || '{n} Seiten').replace('{n}', bericht.seiten));
  if (bericht.bilder) teile.push((t('importImages') || '{n} Bilder').replace('{n}', bericht.bilder));
  if (bericht.formen) teile.push((t('importShapes') || '{n} Formen').replace('{n}', bericht.formen));
  if (bericht.tabellen) teile.push((t('importTables') || '{n} Tabellen').replace('{n}', bericht.tabellen));
  /* Der Hintergrund gehoert genannt: er ist das einzige Stueck, das auf
     JEDER Seite landet, und wer ihn nicht wollte, sucht sonst lange. */
  if (bericht.hintergrund) teile.push(t('importBackground') || 'der Seitenhintergrund');

  /* Immer genannt, auch wenn das Dokument sie gar nicht benutzt hat:
     man kann von außen nicht sehen, ob eine fehlende Schriftgröße
     verloren ging oder nie da war. Die Liste sagt, worauf man sich
     NICHT verlassen darf. */
  const verloren = [t('importLostAlways') || 'Schriftarten, Schriftgrößen und Zeilenabstände'];
  const nach = {
    links: t('importLostLinks') || 'Sprungziele im Dokument (der Text bleibt)',
    tiefeUeberschriften: t('importLostDeepHeadings') || 'Überschriften unterhalb der dritten Ebene',
    bilderInTabellen: t('importLostImagesInTables') || 'Bilder in Tabellenzellen',
    listenInTabellen: t('importLostListsInTables') || 'Aufzählungszeichen in Tabellenzellen',
    tabellenInTabellen: t('importLostNestedTables') || 'Tabellen in Tabellen (der Text bleibt)'
  };
  for (const schluessel of (bericht.verloren || [])) {
    if (nach[schluessel]) verloren.push(nach[schluessel]);
  }

  /* ── Was ANDERS wird, nicht nur was fehlt ─────────────────────────
     Die Liste darunter sagt, was gar nicht mitkommt. Das Ärgerliche
     ist aber das, was mitkommt und trotzdem anders aussieht: das Heft
     bricht den Text nach seinen eigenen Seiten um, und ein Bild, das
     in Word neben einem Absatz stand, steht hier darunter. Wer das
     erst beim Durchblättern merkt, sucht den Fehler bei sich.

     Dasselbe steht nach dem Word-Export (ui/export.js,
     zeigeExportHinweis) – aus der anderen Richtung. */
  const geaendert = [
    t('importChangeFlow') || 'Der Text wird neu umbrochen: die Seiten des Hefts stimmen nicht mit denen des Dokuments überein.',
    t('importChangePlace') || 'Bilder und Formen stehen untereinander im Text – nicht an der Stelle, an der sie in Word lagen.'
  ];

  const text = (t('importNoteTitle') || 'Das Heft ist eine Übersetzung, keine Kopie.')
    + '\n\n' + (t('importSummary') || 'Übernommen: {was}.').replace('{was}', teile.join(', '))
    + '\n\n' + (t('importNoteChanges') || 'Was sich ändert:') + '\n'
    + geaendert.map(g => '· ' + g).join('\n')
    + '\n\n' + (t('importLostTitle') || 'Nicht übernommen:') + '\n'
    + verloren.map(v => '· ' + v).join('\n');

  if (typeof showAlert === 'function') showAlert(text);
  else toast(text.replace(/\n+/g, ' '));
}

/* ══════════════════════════════════════════════════════════════════════
   EIN DOKUMENT ÖFFNEN

   Word oder PDF aussuchen, dann das gewohnte Heft-Fenster: Name (schon
   mit dem Dateinamen gefüllt), Farbe, Papier. Beim Anlegen füllt der
   Rückruf die Seiten.

   >>> Warum erst die Datei und dann das Fenster <<<
   Andersherum müsste man Name und Farbe für ein Heft aussuchen, das
   vielleicht nie entsteht, weil im Dateiwähler doch abgebrochen wird.
   ══════════════════════════════════════════════════════════════════════ */
/* ── Wie soll das PDF hereinkommen? ─────────────────────────────────
   Als Bild (jede Seite bleibt, wie sie ist – zum Draufschreiben) oder
   als Text (herausgelöst, änderbar, durchsuchbar). Beides hat seinen
   Preis; die Begründung steht bei fillNotebookFromPdfText() in
   core/importExport.js.

   @returns {Promise<'bild'|'text'|null>} null = abgebrochen */
/* Solange ein Dokument gelesen wird, zieht die Feder (ui/ladefeder.js);
   der Fortschritt steht als Zeile darunter statt als Meldung unten. */
let _importFeder = null;
function zeigeFortschritt(getan, gesamt) {
  const satz = (t('openDocProgress') || 'Seite {n} von {m} …')
    .replace('{n}', getan).replace('{m}', gesamt);
  if (_importFeder) _importFeder.text(satz);
  else toastFortschritt(satz);
}

function fragePdfArt() {
  const ov = E('ov-pdf-mode');
  zeigeFenster(ov);

  return new Promise(res => {
    const schliesse = (wahl) => {
      ov.close();
      E('pdf-mode-image').onclick = null;
      E('pdf-mode-text').onclick = null;
      E('pdf-mode-close').onclick = null;
      ov.onclick = null;
      document.removeEventListener('keydown', kd);
      res(wahl);
    };
    const kd = e => { if (e.key === 'Escape') schliesse(null); };

    E('pdf-mode-image').onclick = () => schliesse('bild');
    E('pdf-mode-text').onclick = () => schliesse('text');
    E('pdf-mode-close').onclick = () => schliesse(null);
    ov.onclick = (e) => { if (e.target === ov) schliesse(null); };
    document.addEventListener('keydown', kd);
  });
}

E('btn-open-doc').addEventListener('click', async () => {
  if (!window.api || !window.api.pickDocument) { toast(t('electronOnly'), true); return; }

  const datei = await window.api.pickDocument();
  if (!datei) return;

  /* Die Frage kommt VOR dem Heft-Fenster. Andersherum hätte man Name und
     Farbe für ein Heft ausgesucht und danach womöglich doch abgebrochen –
     das Heft wäre dann schon angelegt. */
  let pdfArt = null;
  if (datei.kind === 'pdf') {
    pdfArt = await fragePdfArt();
    if (!pdfArt) return;
  }

  openNbModal(null, {
    name: datei.name,
    onCreate: async (nb) => {
      if (window.Ladefeder) _importFeder = Ladefeder.ueberlage(t('openDocReading') || 'Dokument wird gelesen …');
      else toast(t('openDocReading') || 'Dokument wird gelesen …');

      try {
        /* Ein Heft aus einer Datei: es ist schon eines, wird aber
           abgeschrieben statt uebernommen – die Begruendung steht bei
           fillNotebookFromJrnl() in core/importExport.js. */
        if (datei.kind === 'jrnl') {
          const bericht = fillNotebookFromJrnl(nb, datei.text);
          toast((t('openDocDoneJrnl') || '{n} Seiten aus dem Heft übernommen.')
            .replace('{n}', bericht.seiten));
          return;
        }

        if (datei.kind === 'pdf' && pdfArt === 'text') {
          const bericht = await fillNotebookFromPdfText(nb, datei.dataUrl, zeigeFortschritt);

          /* Ein eingescanntes Blatt hat keine Textebene. Ohne diesen
             Hinweis entstünde ein leeres Heft, und niemand wüsste warum. */
          if (bericht.leer) {
            if (typeof showAlert === 'function') await showAlert(t('pdfNoText'));
            else toast(t('pdfNoText'), true);
            // Dann eben doch als Bild – besser als ein leeres Heft
            const ersatz = await fillNotebookFromPdf(nb, datei.dataUrl, datei.name, zeigeFortschritt);
            toast((t('openDocDonePdf') || '{n} Seiten übernommen.').replace('{n}', ersatz.seiten));
            return;
          }

          /* Die Bilder gehoeren in die Meldung: sie erklaeren, warum das
             Heft mehr Seiten hat als das PDF – jedes Bild bekommt eine
             eigene (core/importExport.js). */
          const fertig = bericht.bilder
            ? (t('pdfTextDoneBilder') || '{n} Seiten aus {m} PDF-Seiten, darunter {b} Bildseiten.')
                .replace('{b}', bericht.bilder)
            : (t('pdfTextDone') || '{n} Seiten aus {m} PDF-Seiten.');
          toast(fertig.replace('{n}', bericht.seiten).replace('{m}', bericht.quellseiten));
          return;
        }

        if (datei.kind === 'pdf') {
          const bericht = await fillNotebookFromPdf(nb, datei.dataUrl, datei.name, zeigeFortschritt);
          toast((t('openDocDonePdf') || '{n} Seiten übernommen.')
            .replace('{n}', bericht.seiten));
          return;
        }

        /* Ein langes Dokument braucht spürbar Zeit – das Messen ist der teure
           Schritt. Ohne Zeichen steht die App scheinbar still. */
        const bericht = await fillNotebookFromDocx(nb, datei.dataUrl, zeigeFortschritt);
        zeigeImportBericht(bericht);
      } catch (err) {
        /* Vorher fiel ein Fehler hier ins Leere: das Heft war angelegt,
           blieb leer, und in der Konsole stand etwas, das niemand sieht.
           Seit das Auspacken einer .docx eine Größengrenze hat
           (core/docxImport.js) gibt es dafür auch einen gewöhnlichen
           Grund und nicht nur den Ausnahmefall. */
        console.error('[Import] Dokument konnte nicht geöffnet werden:', err);
        // Die Feder nicht hinter der Fehlermeldung weiterlaufen lassen
        if (_importFeder) { _importFeder.weg(); _importFeder = null; }
        const msg = (t('openDocFailed') || 'Das Dokument ließ sich nicht öffnen: {msg}')
          .replace('{msg}', err.message || String(err));
        if (typeof showAlert === 'function') await showAlert(msg);
        else toast(msg, true);
        // Der Aufrufer legt das Heft erst danach an – ohne das entstünde ein leeres
        err.schonGemeldet = true;
        throw err;
      } finally {
        if (_importFeder) { _importFeder.weg(); _importFeder = null; }
      }
    }
  });
});

/* ══════════════════════════════════════════════════════════════════════
   HEFTE UMSORTIEREN (Maus und Finger)

   Wie man es vom Startbildschirm eines Telefons kennt: die Karte hebt
   sich an und hängt am Zeiger, an ihrer künftigen Stelle steht eine
   leere Lücke, und die anderen Karten gleiten zur Seite, um sie zu
   machen. Beim Loslassen fliegt die Karte in die Lücke.

   >>> Was vorher nicht stimmte <<<
     · Das Ziel wurde nur nach links/rechts gesucht – die erste Karte,
       deren Mitte rechts vom Zeiger lag. In der zweiten Reihe landete
       ein Heft deshalb oft in der ersten.
     · Die Marke war ein 6 px schmaler Strich, belegte im Raster aber
       eine ganze Kachel: alles sprang um eine Stelle, statt zu gleiten,
       und die alte Stelle blieb als blasse Karte daneben stehen.

   >>> Wie die Karten gleiten (FLIP) <<<
   Die Lücke IST die gezogene Karte selbst, nur leer gezeichnet
   (.nb-platz). Sie wird im Raster an die neue Stelle gesetzt; jede
   Karte, die dadurch springt, wird von ihrem alten Ort aus mit einer
   kurzen Bewegung an den neuen geschoben (First, Last, Invert, Play).
   Gemessen wird das Ziel an den RUHEPLÄTZEN der Karten (offsetLeft/Top),
   nicht an ihrer gerade gleitenden Lage – sonst jagte die Lücke den
   Karten hinterher.

   Am Ende steht die Reihenfolge schon im Raster; sie wird nur noch
   abgelesen und gemerkt (ordneHefteNach, merkeHeftReihenfolge).
   Esc bricht ab, die Karte kehrt an ihren Platz zurück.
   ══════════════════════════════════════════════════════════════════════ */
const ZIEH_SCHWELLE = 6;          // so weit muss die Maus, bevor gezogen wird
const ZIEH_FINGER_MS = 450;       // so lange muss der Finger liegen
const GLEITEN = { duration: 240, easing: 'cubic-bezier(.2, .7, .2, 1)' };
const RAND_ROLLEN = 72;           // so nah am Rand rollt die Übersicht mit

function nbKarten(grid) {
  return Array.from(grid.querySelectorAll(':scope > .nb-card'));
}

/** Verschiebt im Raster und lässt jede Karte von ihrem alten Ort aus gleiten. */
function mitGleiten(grid, aendern) {
  // Wer in Windows „Animationen reduzieren“ gewählt hat, bekommt den Sprung
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { aendern(); return; }
  const karten = nbKarten(grid);
  const vorher = new Map(karten.map(k => [k, k.getBoundingClientRect()]));
  aendern();
  for (const k of karten) {
    const a = vorher.get(k);
    for (const lauf of k.getAnimations()) if (lauf.id === 'gleiten') lauf.cancel();
    const b = k.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    const lauf = k.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], GLEITEN);
    lauf.id = 'gleiten';
  }
}

/** Wohin gehört die Lücke, wenn der Zeiger bei (x, y) steht? */
function setzeLuecke(x, y) {
  const z = _dragState;
  if (!z || z.ende) return;
  const grid = z.grid, gr = grid.getBoundingClientRect();
  const px = x - gr.left, py = y - gr.top;

  // Die nächste Karte nach ihrem Ruheplatz – in beiden Richtungen gemessen
  let naechste = null, abstand = Infinity;
  for (const k of nbKarten(grid)) {
    const mx = k.offsetLeft + k.offsetWidth / 2, my = k.offsetTop + k.offsetHeight / 2;
    const d = (mx - px) ** 2 + (my - py) ** 2;
    if (d < abstand) { abstand = d; naechste = k; }
  }
  if (!naechste || naechste === z.card) return;

  // Rechte Hälfte der Karte: dahinter, linke Hälfte: davor
  const dahinter = px > naechste.offsetLeft + naechste.offsetWidth / 2;
  const vor = dahinter ? naechste.nextElementSibling : naechste;
  if (vor === z.card || z.card.nextElementSibling === vor) return;
  mitGleiten(grid, () => grid.insertBefore(z.card, vor));
}

function rollbarerVorfahr(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/* Nahe am oberen oder unteren Rand rollt die Übersicht mit – sonst käme
   ein Heft nie an eine Stelle, die gerade nicht zu sehen ist. */
function rolleMit() {
  const z = _dragState;
  if (!z || z.ende) return;
  if (z.rolle) {
    const r = z.rolle.getBoundingClientRect();
    let schritt = 0;
    if (z.y < r.top + RAND_ROLLEN) schritt = -Math.ceil((r.top + RAND_ROLLEN - z.y) / 6);
    else if (z.y > r.bottom - RAND_ROLLEN) schritt = Math.ceil((z.y - (r.bottom - RAND_ROLLEN)) / 6);
    if (schritt) {
      const vorher = z.rolle.scrollTop;
      z.rolle.scrollTop += schritt;
      if (z.rolle.scrollTop !== vorher) setzeLuecke(z.x, z.y);
    }
  }
  z.rollRahmen = requestAnimationFrame(rolleMit);
}

function handleDragStart(e) {
  if (e.button !== undefined && e.button !== 0) return;
  if (e.target.closest('.nb-card-edit-btn')) return;
  if (_dragState) return;

  const card = e.currentTarget;
  const grid = card.parentElement;
  const startX = e.clientX, startY = e.clientY;
  let fingerUhr = null;

  const beginne = () => {
    if (_dragState) return;
    const rect = card.getBoundingClientRect();
    const clone = card.cloneNode(true);
    clone.classList.remove('active');
    clone.classList.add('nb-drag-clone');
    clone.removeAttribute('data-nb-id');
    Object.assign(clone.style, {
      width: rect.width + 'px', height: rect.height + 'px',
      left: rect.left + 'px', top: rect.top + 'px'
    });
    document.body.appendChild(clone);
    // Erst im nächsten Bild anheben, sonst springt die Karte statt zu steigen
    requestAnimationFrame(() => clone.classList.add('gehoben'));

    card.classList.add('nb-platz');
    grid.classList.add('nb-ordnet');
    document.body.classList.add('zieht-heft');

    _dragState = {
      nbId: card.dataset.nbId, card, grid, clone,
      offsetX: startX - rect.left, offsetY: startY - rect.top,
      startLeft: rect.left, startTop: rect.top,
      x: startX, y: startY,
      vorher: nbKarten(grid).map(k => k.dataset.nbId).join('|'),
      zurueckVor: card.nextElementSibling,
      rolle: rollbarerVorfahr(grid),
      ende: false
    };
    _dragState.rollRahmen = requestAnimationFrame(rolleMit);
    document.addEventListener('keydown', beiTaste, true);
  };

  const onMove = (m) => {
    if (!_dragState) {
      if (Math.abs(m.clientX - startX) > ZIEH_SCHWELLE || Math.abs(m.clientY - startY) > ZIEH_SCHWELLE) {
        // Bewegt sich der Finger vor Ablauf der Zeit, ist das schon der Zug
        // (die Karten haben touch-action: none, gerollt wird daneben)
        clearTimeout(fingerUhr);
        fingerUhr = null;
        beginne();
      } else return;
    }
    const z = _dragState;
    if (!z || z.ende || z.card !== card) return;
    m.preventDefault();
    z.x = m.clientX; z.y = m.clientY;
    z.clone.style.translate = (z.x - z.offsetX - z.startLeft) + 'px ' + (z.y - z.offsetY - z.startTop) + 'px';
    setzeLuecke(z.x, z.y);
  };

  const beiTaste = (k) => {
    if (k.key !== 'Escape' || !_dragState || _dragState.ende) return;
    k.preventDefault();
    k.stopPropagation();
    const z = _dragState;
    // An den alten Platz zurück, und die anderen gleiten mit
    const vor = z.zurueckVor && z.zurueckVor.parentElement === z.grid ? z.zurueckVor : null;
    mitGleiten(z.grid, () => z.grid.insertBefore(z.card, vor));
    aufhoeren();
  };

  const aufhoeren = () => {
    clearTimeout(fingerUhr);
    fingerUhr = null;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', aufhoeren);
    document.removeEventListener('pointercancel', aufhoeren);
    document.removeEventListener('keydown', beiTaste, true);
    if (_dragState && _dragState.card === card && !_dragState.ende) landen();
  };

  /* Mit dem Finger beginnt das Verschieben nach langem Drücken.
     >>> Warum nicht mehr nach 200ms <<<
     Ein gewöhnliches Antippen dauert oft länger als das. Der Zug
     begann dann bei jedem zweiten Tippen, _dragState stand, und der Klick
     lief ins Leere – das Heft ging schlicht nicht auf. Mit der Maus
     braucht es den Zeitgeber nicht: dort startet die Bewegung den Zug. */
  if (e.pointerType !== 'mouse') fingerUhr = setTimeout(() => { fingerUhr = null; beginne(); }, ZIEH_FINGER_MS);

  document.addEventListener('pointermove', onMove, { passive: false });
  document.addEventListener('pointerup', aufhoeren);
  document.addEventListener('pointercancel', aufhoeren);

  // Keine Textauswahl beim Ziehen
  e.preventDefault();
}

/* Die Karte fliegt in die Lücke. Erst danach gilt der Zug als beendet –
   so öffnet der Klick, der dem Loslassen folgt, das Heft nicht. */
function landen() {
  const z = _dragState;
  z.ende = true;
  cancelAnimationFrame(z.rollRahmen);

  const ziel = z.card.getBoundingClientRect();
  const lauf = z.clone.animate([
    { translate: z.clone.style.translate || '0px 0px', scale: '1.06', rotate: '-2deg' },
    { translate: (ziel.left - z.startLeft) + 'px ' + (ziel.top - z.startTop) + 'px', scale: '1', rotate: '0deg' }
  ], { duration: 220, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'forwards' });

  const fertig = () => {
    z.clone.remove();
    z.card.classList.remove('nb-platz');
    z.grid.classList.remove('nb-ordnet');
    document.body.classList.remove('zieht-heft');
    _dragState = null;

    const nachher = nbKarten(z.grid).map(k => k.dataset.nbId);
    const geaendert = nachher.join('|') !== z.vorher;
    if (geaendert) {
      /* Ausgeblendete Hefte stehen nicht im Raster und behalten ihren Platz
         in der Reihenfolge – sonst rutschten sie bei jedem Ziehen ans Ende
         und stünden nach dem Wieder-Anzeigen ganz hinten. */
      const gezogen = new Set(nachher);
      let i = 0;
      ordneHefteNach(eigeneHeftIds().map(id => (gezogen.has(id) ? nachher[i++] : id)));
      merkeHeftReihenfolge();
    }
    // Sollte während des Ziehens neu gezeichnet werden: jetzt nachholen
    if (z.neuZeichnen || geaendert) renderHomeGrid();
  };
  lauf.finished.then(fertig, fertig);
}

/* ══════════════════════════════════════════════════════════════════════
   DIE GEZOGENE REIHENFOLGE BLEIBT – AUCH AUF DER WEBSITE

   >>> Gemeldet: „Hefte angeordnet, App zu und wieder auf – die Anordnung
   ist weg. Auf der Website sollte sie dieselbe sein“ <<<
   Gezogen wurde nur in S.notebooks. Beim Start baut init.js die Liste
   aber aus der Registry auf, und deren Folge blieb, wie sie war.

   Jetzt geht die Reihenfolge an zwei Orte:
     · in die Registry (Registry.ordne) – für den nächsten Start hier,
     · als inkwells-reihenfolge.json in den Cloud-Ordner
       (CloudSync_.saveOrderIndex) – für die anderen Geräte und die
       Website, die ihre Karten danach sortiert.

   Wer zuletzt gezogen hat, gewinnt: beide Seiten tragen einen Zeitstempel,
   und der Abgleich (gleicheHeftReihenfolgeAb) nimmt den jüngeren.
   ══════════════════════════════════════════════════════════════════════ */
function eigeneHeftIds() {
  return (typeof ownNotebooks === 'function' ? ownNotebooks() : S.notebooks).map(nb => String(nb.id));
}

async function merkeHeftReihenfolge() {
  const ids = eigeneHeftIds();
  const stand = new Date().toISOString();
  try {
    if (typeof Registry !== 'undefined' && Registry.ordne) await Registry.ordne(ids);
    if (typeof Settings !== 'undefined') await Settings.update({ heftReihenfolgeStand: stand });
  } catch (err) {
    console.warn('[HomeGrid] Reihenfolge nicht gespeichert:', err?.message || err);
  }
  // Ohne Netz geht es beim nächsten Abgleich hinaus – siehe unten
  if (window.CloudSync_?.saveOrderIndex) CloudSync_.saveOrderIndex(ids, stand).catch(() => {});
}

/** Bringt S.notebooks (nur die eigenen) in die Folge dieser Kennungen. */
function ordneHefteNach(ids) {
  const rang = new Map(ids.map((id, i) => [String(id), i]));
  const eigene = typeof ownNotebooks === 'function' ? new Set(ownNotebooks()) : null;
  const sortierbar = S.notebooks.filter(nb => !eigene || eigene.has(nb));
  const rest = S.notebooks.filter(nb => eigene && !eigene.has(nb));
  const schluessel = new Map(sortierbar.map((nb, i) =>
    [nb, rang.has(String(nb.id)) ? rang.get(String(nb.id)) : rang.size + i]));
  sortierbar.sort((a, b) => schluessel.get(a) - schluessel.get(b));
  const vorher = S.notebooks.map(nb => nb.id).join('|');
  S.notebooks.splice(0, S.notebooks.length, ...sortierbar, ...rest);
  return S.notebooks.map(nb => nb.id).join('|') !== vorher;
}

let _reihenfolgeZuletzt = 0;
async function gleicheHeftReihenfolgeAb() {
  if (!window.CloudSync_?.loadOrderIndex) return;
  // Der Abgleich meldet „ready" nach jedem Durchgang – einmal je Minute genügt
  if (Date.now() - _reihenfolgeZuletzt < 60000) return;
  _reihenfolgeZuletzt = Date.now();

  const oben = await CloudSync_.loadOrderIndex();
  if (!oben) return;   // ohne Netz oder nicht angemeldet
  const hier = (typeof Settings !== 'undefined' && Settings.get('heftReihenfolgeStand')) || '';

  if (oben.exists && oben.updatedAt > hier) {
    // Woanders zuletzt gezogen: übernehmen
    const geaendert = ordneHefteNach(oben.order);
    if (typeof Registry !== 'undefined' && Registry.ordne) await Registry.ordne(oben.order);
    if (typeof Settings !== 'undefined') await Settings.update({ heftReihenfolgeStand: oben.updatedAt });
    if (geaendert && E('view-home')?.style.display !== 'none') renderHomeGrid();
  } else if (hier && hier > (oben.updatedAt || '')) {
    // Hier gezogen, als es nicht hinausging: jetzt nachreichen
    await CloudSync_.saveOrderIndex(eigeneHeftIds(), hier);
  }
}

if (window.CloudSync_ && typeof CloudSync_.onChange === 'function') {
  CloudSync_.onChange((payload) => {
    if (payload && payload.status === 'ready') gleicheHeftReihenfolgeAb().catch(() => {});
  });
}

/* ── CTX MENU ── */
let _ctxNbId = null;
function showCtxMenu(x, y, id) {
  _ctxNbId = id;
  // Ein Eintrag für beides: ausblenden oben, wieder anzeigen unten
  const text = E('ctx-ausblenden-text');
  if (text) text.textContent = heftAusgeblendet(id) ? (t('showNotebookAgain') || 'Wieder anzeigen') : (t('hideNotebook') || 'Ausblenden');
  menueInsFenster(E('ctx-menu'), x, y);
  setTimeout(() => document.addEventListener('pointerdown', hideCtxOut), 0);
}
function hideCtxMenu() { E('ctx-menu').style.display = 'none'; document.removeEventListener('pointerdown', hideCtxOut); }
function hideCtxOut(e) { if (!e.target.closest('#ctx-menu')) hideCtxMenu(); }
E('ctx-edit').addEventListener('click', () => { hideCtxMenu(); openNbModal(_ctxNbId); });

// Freigabe-Dialog (ui/share.js)
E('ctx-share')?.addEventListener('click', () => {
  hideCtxMenu();
  const nb = getNb(_ctxNbId);
  if (nb && typeof openShareDialog === 'function') openShareDialog(nb);
});

/* „Aus Übersicht entfernen" gibt es nicht mehr: das Heft verschwand aus
   der Liste, die Datei blieb liegen, und niemand fand sie wieder. Wer ein
   Heft loswerden will, löscht es – der Papierkorb hält es 30 Tage.

   Ausblenden ist etwas anderes: das Heft bleibt in der Übersicht, nur
   ganz unten hinter dem Knopf „Ausgeblendete Hefte" (core/ausgeblendet.js).
   Dort ist es sichtbar wiederzufinden – genau das fehlte damals. */
E('ctx-ausblenden')?.addEventListener('click', async () => {
  hideCtxMenu();
  const id = _ctxNbId;
  if (!id || typeof Ausgeblendet === 'undefined') return;
  const aus = !heftAusgeblendet(id);
  try {
    await Ausgeblendet.setze('heft', id, aus);
    toast(aus ? (t('notebookHidden') || 'Ausgeblendet – ganz unten unter „Ausgeblendete Hefte".')
      : (t('notebookShownAgain') || 'Wieder in der Übersicht.'));
  } catch (err) {
    console.warn('[HomeGrid] Ausblenden nicht gespeichert:', err?.message || err);
    toast(t('saveError'), true);
  }
});

// In den Papierkorb legen. Die Datei wird nicht mehr sofort gelöscht,
// sondern in den Unterordner "Papierkorb" verschoben (siehe core/trash.js)
// und lässt sich von dort zurückholen.
E('ctx-delete').addEventListener('click', async () => {
  hideCtxMenu();
  const nb = getNb(_ctxNbId);
  if (!nb) return;

  const warningMsg = `"${nb.name}" ${t('moveToTrashConfirm') || 'in den Papierkorb legen?'}\n\n`
    + (t('moveToTrashHint') || 'Du kannst es dort jederzeit zurückholen.');

  if (!await showConfirm(warningMsg)) return;

  /* Bis das Heft wirklich weg ist, vergehen Sekunden – es wandert örtlich
     und in der Cloud in den Papierkorb. Solange bleibt die Karte stehen,
     aber sichtbar abgeblendet und mit Kreisel (siehe css/layout.css).

     Gemerkt wird die Kennung, nicht das Element: siehe _deleting oben. */
  _deleting.add(nb.id);
  markDeletingCard(nb.id);

  const ok = await Trash.moveToTrash(nb);
  if (!ok) {
    _deleting.delete(nb.id);
    markDeletingCard(nb.id);
    toast(t('saveError'), true);
    return;
  }

  _deleting.delete(nb.id);
  S.notebooks = S.notebooks.filter(n => n.id !== nb.id);
  // Aus dem Papierkorb zurückgeholt, steht es wieder oben
  if (typeof Ausgeblendet !== 'undefined') Ausgeblendet.vergiss('heft', nb.id).catch(() => {});

  if (S.activeNbId === nb.id) {
    S.activeNbId = null;
    showHome();
  } else {
    renderHomeGrid();
  }

  if (window.updateTrashCount) window.updateTrashCount();
  toast(t('movedToTrash') || 'In den Papierkorb gelegt.');
});

/* ── NB MODAL ── */
let _nbEditId = null, _nbColor = NB_COLORS[0], _nbBg = 'ruled';
/* ══════════════════════════════════════════════════════════════════════
   WER DAS HEFT FÜLLT, WENN ES NICHT LEER BLEIBEN SOLL

   Beim Öffnen eines Word- oder PDF-Dokuments entsteht ein ganz normales
   Heft – nur eben mit Inhalt. Statt dafür ein zweites Fenster zu bauen,
   bekommt dieses hier einen Rückruf: er wird aufgerufen, sobald Name,
   Farbe und Papier feststehen, und darf nb.pages ersetzen.

   >>> Warum nicht ein eigenes Fenster <<<
   Namensprüfung, Doppelnamen-Schutz, die Frage nach dem Speicherort und
   die Prüfung auf eine schon vorhandene Datei stecken alle im
   OK-Knopf unten. Ein zweites Fenster müsste jede davon noch einmal
   haben, und beim nächsten Nachbessern ginge eine davon vergessen.
   ══════════════════════════════════════════════════════════════════════ */
let _nbOnCreate = null;

/* ══════════════════════════════════════════════════════════════════════
   DIE FARBE DES HEFTS – ACHT VORGEGEBENE UND DAS RAD

   Acht Farben sind acht Hefte, danach fängt es von vorn an. Gemeldet
   wurde genau das: dieselbe Wahl wie bei den Formen soll es auch für
   Hefte und Abschnitte geben.

   Es ist buchstäblich dasselbe Fenster (ui/toolbar.js,
   openCustomColorPopover) – mit Rad, Zahlencode zum Abschreiben und den
   zuletzt benutzten Farben, die dadurch zwischen Stift, Form, Abschnitt
   und Heft wandern. Der Knopf sieht aus wie der am Stift und bleibt wie
   dieser bunt – er ist der WEG zur Farbwahl, nicht ihre Anzeige; dass
   eine eigene Farbe gilt, sagt der goldene Ring.

   Dasselbe steht im Abschnitts-Editor (ui/sidebar.js).
   ══════════════════════════════════════════════════════════════════════ */
function zeichneNbPalette() {
  const pal = E('nb-color-palette');
  if (!pal) return;
  pal.replaceChildren();

  for (const c of NB_COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cp-swatch' + (c === _nbColor ? ' active' : '');
    b.style.background = c;
    b.addEventListener('click', () => { _nbColor = c; zeichneNbPalette(); });
    pal.appendChild(b);
  }

  const eigen = document.createElement('button');
  eigen.type = 'button';
  const eigeneFarbe = !!_nbColor && !NB_COLORS.includes(_nbColor);
  eigen.className = 'cp-swatch cp-eigen color-ring farbrad' + (eigeneFarbe ? ' active' : '');
  // Dasselbe Farbrad wie in der Werkzeugleiste (css/toolbar.css)
  eigen.innerHTML = '<span class="color-dot"></span>';
  eigen.title = t('colorOwn') || 'Eigene Farbe …';
  eigen.addEventListener('pointerdown', e => e.stopPropagation());
  eigen.addEventListener('click', () => {
    if (typeof openCustomColorPopover !== 'function') return;
    /* Nur nachziehen, nicht neu bauen: das Fenster hängt an diesem Knopf
       und verlöre sonst seinen Anker. */
    openCustomColorPopover('notebook', eigen, farbe => {
      _nbColor = farbe;
      [...pal.querySelectorAll('.cp-swatch')].forEach(x => x.classList.remove('active'));
      eigen.classList.add('active');
    }, _nbColor || NB_COLORS[0]);
  });
  pal.appendChild(eigen);
}

/**
 * @param {string|null} editId  Heft zum Ändern, sonst null für ein neues
 * @param {object} [optionen]
 * @param {string} [optionen.name]      Vorschlag für den Namen
 * @param {Function} [optionen.onCreate] bekommt das frische Heft und darf
 *   es füllen; wirft er, entsteht gar kein Heft.
 */
function openNbModal(editId, optionen = {}) {
  _nbEditId = editId; const nb = editId ? getNb(editId) : null;
  _nbOnCreate = optionen.onCreate || null;
  E('nb-modal-title').textContent = nb ? t('editNotebookTitle') : t('newNotebookTitle');
  E('nb-modal-ok').textContent = nb ? t('save') : t('create');
  E('nb-name-in').value = nb ? nb.name : (optionen.name || '');
  E('nb-name-in').placeholder = t('notebookNamePlaceholder');
  _nbColor = nb ? nb.color : NB_COLORS[S.notebooks.length % NB_COLORS.length]; _nbBg = nb ? nb.defaultBg : 'ruled';
  zeichneNbPalette();
  buildBgRow(E('nb-bg-row'), _nbBg, id => { _nbBg = id; });
  zeigeFenster(E('ov-nb')); setTimeout(() => E('nb-name-in').focus(), 30);
}
E('nb-modal-cancel').addEventListener('click', () => {
  // Ohne das bliebe der Rückruf stehen und das nächste „Neues Heft"
  // bekäme ungefragt den Inhalt des abgebrochenen Dokuments.
  _nbOnCreate = null;
  E('ov-nb').close(); if (typeof closeCustomColorPopover === 'function') closeCustomColorPopover();
});
let _nbSpeichertGerade = false;
E('nb-modal-ok').addEventListener('click', async () => {
  // Zweimal Enter hintereinander legte sonst zwei Hefte an: gesichert wird hier asynchron
  if (_nbSpeichertGerade) return;
  _nbSpeichertGerade = true;
  try { await nbModalBestaetigt(); } finally { _nbSpeichertGerade = false; }
});

async function nbModalBestaetigt() {
  const name = E('nb-name-in').value.trim(); 
  if (!name) { toast(t('enterName'), true); return; }
  
  // Check for duplicate names in memory
  // Nur die eigenen: ein gerade offenes geteiltes Dokument belegt keinen Namen
  const eigene = typeof ownNotebooks === 'function' ? ownNotebooks() : S.notebooks;
  const duplicate = eigene.find(nb => nb.name.toLowerCase() === name.toLowerCase() && nb.id !== _nbEditId);
  if (duplicate) { toast(t('nameExists'), true); return; }
  
  if (_nbEditId) { 
    const nb = getNb(_nbEditId); 
    nb.name = name; nb.color = _nbColor; nb.defaultBg = _nbBg;
    /* Die Abschnitte werden NICHT mehr mit ueberschrieben. Ein Abschnitt
       ohne eigenes Papier folgt dem Heft von selbst; einer mit eigenem
       hat es sich verdient, behalten zu werden. Vorher ging beim
       Wechseln des Heft-Papiers jede Abschnittswahl verloren. */
    getSections(nb);
    E('ov-nb').close(); if (typeof closeCustomColorPopover === 'function') closeCustomColorPopover(); 
    if (S.activeNbId === _nbEditId) { setTitleBar(name, _nbColor); renderSideTree(); } 
    renderHomeGrid(); 
    toast(t('notebookUpdated')); 
    
    // Save immediately after edit
    const editedNb = getNb(_nbEditId);
    if (editedNb) {
      FileManager_.saveNotebook(editedNb).catch(err => console.error('[HomeGrid] Save after edit failed:', err));
    }
  }
  else { 
    // Ensure we have a save location; if not, prompt the user (default: Documents/Inkwells)
    let saveLocation = Settings.get('saveLocation');
    if (!saveLocation) {
      try {
        const defaultPath = await window.api.getDefaultSavePath();
        const picked = await window.api.pickFolder(defaultPath);
        if (!picked) {
          toast('Speicherort erforderlich', true);
          return; // don't create notebook without a save location
        }
        await Settings.update({ saveLocation: picked });
        saveLocation = picked;
      } catch (err) {
        console.error('[HomeGrid] Failed to pick folder:', err);
        toast(t('saveError'), true);
        return;
      }
    }

    // Check if file already exists on disk (now that we have a saveLocation)
    if (saveLocation) {
      const safeName = name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
      const filePath = `${saveLocation}\\${safeName}.jrnl`;
      const exists = await window.api.fileExists(filePath);
      if (exists) {
        toast(t('fileExists'), true);
        return;
      }
    }
    
    const nb = { id: uid(), name, color: _nbColor, defaultBg: _nbBg, pages: [], sections: [] };
    const pg = makePage(nb.defaultBg);
    nb.pages.push(pg);
    // Ein neues Heft startet ohne Abschnitte: "alle Seiten" zeigt ohnehin alles
    nb.sections = [];

    /* Kommt der Inhalt aus einem Dokument, füllt ihn der Rückruf – erst
       danach ist das Heft fertig. Das Fenster geht vorher zu, sonst
       stünde es minutenlang offen über einem Vorgang, der nicht dazu
       gehört. Schlägt das Einlesen fehl, entsteht gar kein Heft: ein
       halbes wäre schlimmer als keines. */
    if (_nbOnCreate) {
      const fuellen = _nbOnCreate;
      _nbOnCreate = null;
      E('ov-nb').close(); if (typeof closeCustomColorPopover === 'function') closeCustomColorPopover();
      try {
        await fuellen(nb);
      } catch (err) {
        console.error('[HomeGrid] Dokument einlesen fehlgeschlagen:', err);
        if (err?.schonGemeldet) return;
        toast((t('openDocFailed') || 'Das Dokument liess sich nicht oeffnen: {msg}')
          .replace('{msg}', err?.message ? err.message : String(err)), true);
        return;
      }
    }

    S.notebooks.push(nb);
    // Refresh home grid so new notebook appears immediately in overview
    try { renderHomeGrid(); } catch (err) { console.error('[HomeGrid] renderHomeGrid after create failed:', err); }
    E('ov-nb').close(); if (typeof closeCustomColorPopover === 'function') closeCustomColorPopover(); 
    
    // Save immediately after creation
    try {
      await FileManager_.saveNotebook(nb);
      console.log('[HomeGrid] Notebook saved immediately after creation');
    } catch (err) {
      console.error('[HomeGrid] Failed to save new notebook:', err);
    }
    
    openNotebook(nb.id); 
  }
}
document.addEventListener('keydown', e => { if (E('ov-nb').open && e.key === 'Enter') E('nb-modal-ok').click(); if (E('ov-nb').open && e.key === 'Escape') E('nb-modal-cancel').click(); });

/* ── Scroll-Erkennung für Karten-Knöpfe ──────────────────────────────
   Die drei Punkte (⋯) auf den Heft-Karten sollen nur beim Scrollen oder
   im Tablet-Modus sichtbar sein, nicht bei jedem Hover mit der Maus. */
(function () {
  let scrollTimer = 0;
  const SCROLL_VISIBLE_MS = 600;  // so lange bleiben die Knöpfe nach dem letzten Scrollen

  function beimScrollen() {
    document.body.classList.add('scrolling');
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      document.body.classList.remove('scrolling');
    }, SCROLL_VISIBLE_MS);
  }

  window.addEventListener('scroll', beimScrollen, { passive: true });
  // Auch im Fokus der Seitenleiste (pg-scroll) – die Startseite scrollt mit window,
  // aber im Editor läuft scroll über #pg-scroll. Dort sind die Karten nicht zu sehen,
  // trotzdem sauber bleiben.
  const pgScroll = document.getElementById('pg-scroll');
  if (pgScroll) pgScroll.addEventListener('scroll', beimScrollen, { passive: true });
})();
