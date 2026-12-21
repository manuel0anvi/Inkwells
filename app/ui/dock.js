'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DAS DOCK KLAPPT ZU UND LÄSST SICH AN JEDEN RAND SCHIEBEN

   >>> Gewünscht: Cursor, Stift 1, Stift 2, Marker, Radierer und „+“ immer
   sichtbar, die Einstellungen dazwischen klappen ein <<<
   Das Dock liegt auf dem Blatt. Offen verdeckt es eine Handbreit Text,
   und meistens braucht man nur das Werkzeug selbst. Zugeklappt bleiben
   deshalb die Werkzeuge und das „+“; Farben, Stärken und das Textformat
   (#tb-optionen) laufen weich zusammen.

   >>> Wie es wieder aufgeht <<<
   Ein Werkzeug antippen macht es auf – wer den Stift wählt, will meist
   gleich danach Farbe oder Stärke sehen. Den Griff antippen klappt es auf
   und zu. Das „+“ öffnet nur sein Menü: ginge dabei auch das Dock auf,
   rückte der Knopf unter seinem eigenen Menü weg.

   >>> Zu geht es nach einer Pause <<<
   ZU_NACH ms ohne Druck aufs Dock oder eines seiner Fenster – nie aber,
   solange die Maus darauf liegt, ein Fenster des Docks offen ist oder
   darin etwas den Fokus hat (das Farbfeld).

   >>> Ziehen <<<
   Am Griff (oder an jeder freien Stelle des Docks) lässt es sich ziehen.
   Losgelassen rastet es am nächsten Rand ein: unten, oben, links oder
   rechts. Links und rechts steht es hochkant; dafür klappen Stift- und
   Textformat gleich unter ihre Knöpfe (ui/toolbar.js, anpassen). Wo es
   steht, merkt sich der Rechner (localStorage) – das ist eine Vorliebe
   dieses Geräts, kein Teil des Hefts.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const bar = E('toolbar');
  const optionen = E('tb-optionen');
  if (!bar || !optionen) return;

  const ZU_NACH = 4000;
  const LAGEN = ['unten', 'oben', 'links', 'rechts'];
  const SCHLUESSEL = 'inkwells.dockLage';

  /* Die Fenster, die zum Dock gehören. Solange eines offen ist, bleibt
     das Dock offen – sonst klappte ihm der Knopf weg, unter dem es hängt. */
  const FENSTER = ['pen-fold-pop', 'eraser-fold-pop', 'fmt-char-fold-pop', 'insert-pop',
    'shape-pop', 'insert-all-pop', 'style-pop', 'list-style-pop', 'custom-color-pop',
    'txt-color-dropdown'];
  const fensterSelektor = FENSTER.map(id => '#' + id).join(', ');

  let zeitgeber = null;
  let maus = false;
  let ziehen = null;

  /* ── Der Griff ─────────────────────────────────────────────────────── */
  const griff = document.createElement('div');
  griff.className = 'tb-griff';
  griff.id = 'tb-griff';
  griff.setAttribute('data-i18n-title', 'dockGriff');
  griff.title = typeof t === 'function' ? t('dockGriff') : 'Leiste verschieben';
  griff.innerHTML = '<span></span><span></span><span></span><span></span><span></span><span></span>';
  bar.insertBefore(griff, bar.firstChild);

  const hochkant = () => bar.classList.contains('dock-links') || bar.classList.contains('dock-rechts');
  const istZu = () => bar.classList.contains('dock-zu');

  /* Für ui/toolbar.js: misst die Höhe statt der Breite */
  window.dockHochkant = hochkant;

  /* ── Auf und zu ──────────────────────────────────────────────────────
     Eine Animation von max-width: none aus gibt es nicht. Deshalb wird die
     Breite (hochkant die Höhe) erst gemessen und als Zahl hineingeschrieben,
     dann auf null gesetzt – und beim Aufgehen umgekehrt, bis die Bewegung
     steht; danach fällt die Zahl wieder weg, damit ein Werkzeugwechsel
     (andere Einstellungen, andere Breite) nichts abschneidet. */
  const mass = () => (hochkant() ? 'maxHeight' : 'maxWidth');
  const natuerlich = () => (hochkant() ? optionen.scrollHeight : optionen.scrollWidth);

  function stelleZeitgeber() {
    clearTimeout(zeitgeber);
    zeitgeber = setTimeout(vielleichtZu, ZU_NACH);
  }

  function fensterOffen() {
    for (const id of FENSTER) {
      const el = E(id);
      if (el && el.style.display !== 'none' && el.getClientRects().length) return true;
    }
    return false;
  }

  function vielleichtZu() {
    if (!bar.offsetParent || istZu()) return;
    if (maus || ziehen || fensterOffen() || optionen.contains(document.activeElement)) {
      stelleZeitgeber();
      return;
    }
    zumachen();
  }

  /* ── Platz zwischen Vor/Zurück und Zoom ─────────────────────────────
     Beide stehen unten in den Ecken (css/dock.css). Steht das Dock auch
     unten, darf es nur so breit werden wie der Platz zwischen ihnen – von
     seiner Mitte aus gemessen, denn es steht in der Mitte. Ist das zu
     wenig, faltet ui/toolbar.js die Einstellungen zusammen, statt dass das
     Dock über die beiden wächst. Gemessen statt fest eingetragen: der
     Zoom ist mit dem Knopf der Handschrifterkennung breiter, und in einer
     engen Spalte (.eng) rücken beide näher an den Rand. */
  const schritte = E('ed-schritte');
  const zoom = E('ed-zoom');
  const LUFT = 10;
  let freiGemerkt = '';

  function platzUnten() {
    if (ziehen || !schritte || !zoom) return;
    /* >>> Nicht während das Heft auf- oder zugeht <<<
       Dann ist die ganze Heftansicht per transform verkleinert
       (ui/heftZoom.js), und getBoundingClientRect sieht das: das Dock
       hielt sich für ein paar Dutzend Pixel breit und ging auf die engste
       Stufe. Danach stimmte die Zahl wieder, aber nichts passte die
       Leiste neu ein – gemeldet als „die Werkzeugleiste ist beim ersten
       Heft nach dem Start so eng“. Gemessen wird nach dem Zoom
       (window.dockNeuMessen, aufgerufen von ui/heftZoom.js). */
    const b = document.body.classList;
    if (b.contains('zoom-oeffnet') || b.contains('zoom-schliesst')) return;
    let frei = '';
    const eltern = bar.offsetParent;
    if (eltern && bar.classList.contains('dock-unten')) {
      const e = eltern.getBoundingClientRect();
      const mitte = e.left + e.width / 2;
      let halb = e.width / 2;
      const a = schritte.getBoundingClientRect();
      const b = zoom.getBoundingClientRect();
      if (a.width) halb = Math.min(halb, mitte - a.right - LUFT);
      if (b.width) halb = Math.min(halb, b.left - mitte - LUFT);
      frei = Math.max(0, Math.floor(halb * 2)) + 'px';
    }
    if (frei === freiGemerkt) return;
    freiGemerkt = frei;
    if (frei) bar.style.setProperty('--dock-frei', frei);
    else bar.style.removeProperty('--dock-frei');
  }

  /* ══ „bewegt“ DARF NIE HÄNGEN BLEIBEN ═══════════════════════════════
     >>> Gemeldet: „nach dem Start ist die Werkzeugleiste beim ersten Heft
     so eng; einmal auf- und zuklappen, dann ist sie wieder normal“ <<<
     Solange „bewegt“ steht, misst ui/toolbar.js die Leiste nicht. Weg
     nahm es nur transitionend/transitioncancel. Läuft aber gar kein
     Übergang – während des Zooms beim Öffnen sind alle abgeschaltet
     (css/neuentwurf.css, .zoom-oeffnet) –, kommt keines der beiden, und
     die Leiste blieb in der Stufe stehen, in der sie gerade war. Jetzt:
     ohne Übergangsdauer gilt die Bewegung gleich als fertig, und sonst
     räumt ein Zeitgeber nach Ablauf auf, falls das Ereignis ausbleibt. */
  let bewegungUhr = null;
  function bewegungBeginnt() {
    clearTimeout(bewegungUhr);
    const cs = getComputedStyle(optionen);
    const dauer = Math.max(...cs.transitionDuration.split(',').map(parseFloat))
      + Math.max(...cs.transitionDelay.split(',').map(parseFloat));
    if (!(dauer > 0)) { requestAnimationFrame(() => bewegungFertig()); return; }
    optionen.classList.add('bewegt');
    bewegungUhr = setTimeout(() => bewegungFertig(), dauer * 1000 + 150);
  }

  function zumachen() {
    clearTimeout(zeitgeber);
    if (istZu()) return;
    if (typeof window.schliesseFaltFenster === 'function') window.schliesseFaltFenster();
    // Ohne Breite gibt es keine Bewegung und also kein transitionend
    if (natuerlich() > 0) bewegungBeginnt();
    optionen.style[mass()] = natuerlich() + 'px';
    void optionen.offsetWidth; // erst die Zahl, dann die Null – sonst springt es
    optionen.style[mass()] = '0px';
    bar.classList.add('dock-zu');
  }

  function aufmachen() {
    stelleZeitgeber();
    if (!istZu()) return;
    bar.classList.remove('dock-zu');
    if (natuerlich() > 0) {
      bewegungBeginnt();
      optionen.style[mass()] = natuerlich() + 'px';
    } else {
      optionen.style.maxWidth = '';
      optionen.style.maxHeight = '';
    }
  }

  /* Auch bei einer abgebrochenen Bewegung (Heft zu, mitten im Aufgehen):
     bliebe „bewegt“ hängen, mäße ui/toolbar.js nie wieder */
  const bewegungSteht = e => {
    if (e.target !== optionen || (e.propertyName !== 'max-width' && e.propertyName !== 'max-height')) return;
    bewegungFertig();
  };
  function bewegungFertig() {
    clearTimeout(bewegungUhr);
    optionen.classList.remove('bewegt');
    if (!istZu()) {
      optionen.style.maxWidth = '';
      optionen.style.maxHeight = '';
    }
    /* Die Stufen der Leiste (ui/toolbar.js) gelten für das offene Dock:
       erst messen, wenn die Einstellungen wirklich stehen */
    if (typeof window.updateToolbarOverflow === 'function') window.updateToolbarOverflow();
  }
  optionen.addEventListener('transitionend', bewegungSteht);
  optionen.addEventListener('transitioncancel', bewegungSteht);

  bar.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') maus = true; });
  bar.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse') return;
    maus = false;
    stelleZeitgeber();
  });

  /* Jeder Druck aufs Dock oder in eines seiner Fenster hält es offen;
     zugeklappt macht ein Werkzeug es auf. */
  document.addEventListener('pointerdown', e => {
    const ziel = e.target;
    if (!ziel || !ziel.closest) return;
    if (ziel.closest(fensterSelektor)) { stelleZeitgeber(); return; }
    if (!bar.contains(ziel)) return;
    if (ziel.closest('.tb-left .tb-mode')) aufmachen();
    else stelleZeitgeber();
  }, true);

  /* Ein Heft geht mit zugeklapptem Dock auf */
  let warSichtbar = false;
  function sichtbarkeitPruefen() {
    const jetzt = !!bar.offsetParent;
    if (jetzt && !warSichtbar && !istZu()) {
      bar.classList.add('dock-zu');
      optionen.style[mass()] = '0px';
    }
    warSichtbar = jetzt;
    // Ein Heft geht auf: erst jetzt stehen Vor/Zurück und Zoom da
    platzUnten();
  }
  /* Im nächsten Bild: im Beobachter selbst die Grösse des Docks zu ändern,
     meldet Chromium als Schleife („ResizeObserver loop completed“) */
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => requestAnimationFrame(sichtbarkeitPruefen)).observe(bar);
  }
  window.addEventListener('resize', () => requestAnimationFrame(platzUnten));
  if (typeof ResizeObserver !== 'undefined' && schritte && zoom) {
    const ro = new ResizeObserver(() => requestAnimationFrame(platzUnten));
    ro.observe(schritte);
    ro.observe(zoom);
  }
  sichtbarkeitPruefen();

  /* ══ UNTEN ZU ENG: DAS DOCK WEICHT NACH OBEN AUS ═════════════════════
     >>> Gewünscht: „wenn das Dock unten nicht mehr genug Platz hat, soll es
     automatisch nach oben springen“ <<<
     Unten teilt es sich die Zeile mit Vor/Zurück und dem Zoom. Neben einer
     offenen Unterlage blieb dazwischen so wenig, dass es auf die engsten
     Stufen ging (tb-knapp, tb-umbruch: zwei Zeilen, abgeschnitten). Oben
     steht nichts daneben. Wählt ui/toolbar.js unten eine dieser Stufen,
     geht das Dock deshalb nach oben – nur für jetzt, gemerkt bleibt
     „unten“ (localStorage, siehe gemerkteLage).

     Zurück geht es erst, wenn unten wirklich Platz ist: so breit, wie das
     Dock in Stufe 5 wäre (ui/toolbar.js misst es beim Einpassen), und ein
     Stück Luft dazu. Geschätzt (Platz beim Ausweichen plus etwas) sprang
     es an der Grenze zurück, passte nicht und ging wieder nach oben. */
  const AUSWEICHEN_AB = 6;          // tb-knapp
  const RUECKKEHR_LUFT = 24;
  let ausgewichen = false;
  let brauchtUnten = 0;

  /** Wie viel unten zwischen Vor/Zurück und Zoom frei wäre – auch wenn das Dock gerade oben steht */
  function freiUnten() {
    const eltern = bar.offsetParent;
    if (!eltern || !schritte || !zoom) return Infinity;
    const e = eltern.getBoundingClientRect();
    const mitte = e.left + e.width / 2;
    let halb = e.width / 2;
    const a = schritte.getBoundingClientRect();
    const b = zoom.getBoundingClientRect();
    if (a.width) halb = Math.min(halb, mitte - a.right - LUFT);
    if (b.width) halb = Math.min(halb, b.left - mitte - LUFT);
    return Math.max(0, Math.floor(halb * 2));
  }

  /* >>> Erst wenn die Leisten stehen <<<
     Geht eine Leiste zu und eine andere auf, ist die Blattspalte für ein
     paar Bilder schmal – das Dock sprang dabei kurz nach oben und wieder
     zurück. Entschieden wird deshalb erst, wenn es nach dem Gleiten der
     Leisten (200 ms) immer noch eng ist. */
  const ABWARTEN_MS = 350;
  let ausweichUhr = null, rueckUhr = null;
  const istEng = () => bar.classList.contains('tb-knapp') || bar.classList.contains('tb-umbruch');

  /* Wie breit das Dock in Stufe 5 ist, zuletzt gemessen. ui/toolbar.js
     misst es nur, wenn es beim Einpassen bis Stufe 5 kommt – oben mit viel
     Platz nicht. Deshalb bleibt der letzte Wert stehen. */
  let breite5Bekannt = 0;
  /** Unten reicht der Platz gerade nicht (unbekannt heisst: er reicht) */
  function untenZuEng() {
    return breite5Bekannt > 0 && freiUnten() < breite5Bekannt + 4;
  }

  window.dockStufeGewaehlt = (stufe, breiteStufe5) => {
    if (breiteStufe5 > 0) breite5Bekannt = breiteStufe5;
    if (ziehen || ausgewichen || gemerkteLage() !== 'unten') return;
    if (!bar.classList.contains('dock-unten') || stufe < AUSWEICHEN_AB) return;
    clearTimeout(ausweichUhr);
    ausweichUhr = setTimeout(() => {
      if (ziehen || ausgewichen || gemerkteLage() !== 'unten') return;
      if (!bar.classList.contains('dock-unten') || !bar.offsetParent || !istEng()) return;
      const zb = document.body.classList;
      if (zb.contains('zoom-oeffnet') || zb.contains('zoom-schliesst')) return;
      brauchtUnten = Math.max(breiteStufe5 || 0, freiUnten() + 1);
      ausgewichen = true;
      setzeLage('oben');
    }, ABWARTEN_MS);
  };

  function vielleichtZurueck() {
    if (!ausgewichen || ziehen) return;
    clearTimeout(rueckUhr);
    rueckUhr = setTimeout(() => {
      if (!ausgewichen || ziehen) return;
      if (gemerkteLage() !== 'unten') { ausgewichen = false; return; }
      if (freiUnten() < brauchtUnten + RUECKKEHR_LUFT) return;
      ausgewichen = false;
      setzeLage('unten');
    }, ABWARTEN_MS);
  }
  window.addEventListener('resize', () => requestAnimationFrame(vielleichtZurueck));
  // Die Blattspalte wird breiter, wenn eine Leiste zugeht – ohne resize
  if (typeof ResizeObserver !== 'undefined' && document.querySelector('.editor-col')) {
    new ResizeObserver(() => requestAnimationFrame(vielleichtZurueck))
      .observe(document.querySelector('.editor-col'));
  }

  /* Nach dem Zoom beim Öffnen (ui/heftZoom.js): den Platz jetzt richtig
     messen und die Stufen der Leiste danach neu wählen */
  window.dockNeuMessen = () => {
    freiGemerkt = null;
    platzUnten();
    if (typeof window.passeLeisteSofortAn === 'function') window.passeLeisteSofortAn();
  };

  /* ── Wo es steht ───────────────────────────────────────────────────── */
  function setzeLage(lage) {
    if (!LAGEN.includes(lage)) lage = 'unten';
    for (const l of LAGEN) bar.classList.toggle('dock-' + l, l === lage);
    document.body.dataset.dock = lage;
    // Die Null gehört jetzt zur anderen Richtung
    optionen.style.maxWidth = '';
    optionen.style.maxHeight = '';
    if (istZu()) optionen.style[mass()] = '0px';
    /* Gleich jetzt die Stufen der neuen Lage – hochkant ist das Dock sonst
       bis zum nächsten Bild so breit wie quer, und die Animation beim
       Einrasten (loslassen) rechnete mit der falschen Grösse */
    if (typeof window.passeLeisteSofortAn === 'function') window.passeLeisteSofortAn();
    else if (typeof window.updateToolbarOverflow === 'function') window.updateToolbarOverflow();
    platzUnten();
  }

  function gemerkteLage() {
    try { return localStorage.getItem(SCHLUESSEL) || 'unten'; } catch (e) { return 'unten'; }
  }

  function merkeLage(lage) {
    try { localStorage.setItem(SCHLUESSEL, lage); } catch (e) { /* dann gilt es bis zum Neustart */ }
  }

  setzeLage(gemerkteLage());

  /* ── Ziehen ──────────────────────────────────────────────────────────
     >>> Beim Ziehen wird das Dock zu einem kleinen Quadrat <<<
     Eine ganze Leiste quer über den Bildschirm zu schleifen verdeckt
     genau die Ränder, an denen sie einrasten soll. Das Quadrat ist das
     Dock selbst, nur beschnitten (clip-path): der Inhalt bleibt stehen,
     wie er ist, es wird nichts neu gesetzt, und so läuft es ohne Ruckeln.
     Einen Umriss am Zielrand gibt es bewusst nicht – gewünscht war, dass
     nichts vorweg anzeigt, wo es landen wird.

     Losgelassen gleitet das Quadrat an seinen Rand und faltet sich dort
     wieder zur Leiste auf.

     >>> Wohin: Richtung und Schwung, nicht nur Nähe <<<
     Nur nach dem nächsten Rand zu gehen hiess: im breiten Fenster gewann
     fast immer oben oder unten, weil die Höhe kleiner ist als die Breite.
     Jetzt wird in Anteilen des Fensters gemessen, die Richtung der ganzen
     Bewegung zählt mit, und ein schneller Wurf entscheidet allein. */
  const SCHWELLE = 5;
  const PUCK = 56;
  const WURF = 0.7;          // px/ms – schneller ist ein Wurf
  const NACHLAUF = 220;      // so weit (ms) rollt der Schwung weiter

  /* Ziehen lässt sich am Griff und an jeder Stelle, die kein Knopf ist */
  const freieStelle = el => !el.closest('button, input, .color-ring, .farbrad, .sz-row, .pen-swatches');

  /* >>> Navigation und Kommentare bleiben zu <<<
     Beide gehen mit einem waagerechten Wisch am Rand auf (app.js,
     ui/comments.js) – und genau so sieht ein Dock aus, das man an den
     linken oder rechten Rand zieht. Die Berührungs-Ereignisse laufen trotz
     setPointerCapture weiter an ihr ursprüngliches Ziel. Am Fenster, vor
     allen anderen, wird deshalb das Ende eines solchen Zugs geschluckt,
     ebenso der Klick, den der Browser danach noch nachschiebt. */
  let sperreBis = 0;
  const schlucke = e => {
    if (!(ziehen?.los) && performance.now() > sperreBis) return;
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
  };
  for (const typ of ['touchmove', 'touchend', 'click']) {
    window.addEventListener(typ, schlucke, { capture: true, passive: false });
  }

  bar.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !freieStelle(e.target)) return;
    ziehen = { id: e.pointerId, x: e.clientX, y: e.clientY, los: false, spur: [] };
    try { bar.setPointerCapture(e.pointerId); } catch (err) { /* schon losgelassen */ }
    e.preventDefault();
  });

  /** Wo das Quadrat im Dock sitzt: unter dem Finger, aber ganz im Dock */
  function puckMitte(r, x, y) {
    const h = PUCK / 2;
    return {
      x: Math.max(h, Math.min(r.width - h, x - r.left)),
      y: Math.max(h, Math.min(r.height - h, y - r.top))
    };
  }

  // Nie kleiner als nichts: ein Dock schmaler als das Quadrat bleibt ganz zu sehen
  const ausschnitt = (r, m) => {
    const px = v => Math.max(0, v) + 'px';
    return 'inset(' + px(m.y - PUCK / 2) + ' ' + px(r.width - m.x - PUCK / 2) + ' '
      + px(r.height - m.y - PUCK / 2) + ' ' + px(m.x - PUCK / 2) + ' round 16px)';
  };
  const GANZ = 'inset(0px 0px 0px 0px round 16px)';

  function fangeAn() {
    ziehen.los = true;
    bar.getAnimations().forEach(a => a.cancel());
    if (typeof window.schliesseFaltFenster === 'function') window.schliesseFaltFenster();
    const r = bar.getBoundingClientRect();
    const m = puckMitte(r, ziehen.x, ziehen.y);
    ziehen.puck = m;
    bar.style.setProperty('--puck-x', m.x + 'px');
    bar.style.setProperty('--puck-y', m.y + 'px');
    bar.classList.add('dock-zieht');
    const klein = ausschnitt(r, m);
    bar.style.clipPath = klein;
    bar.animate([{ clipPath: GANZ }, { clipPath: klein }],
      { duration: 260, easing: 'cubic-bezier(.3, .7, .2, 1)' });
  }

  /* ══ UNTEN ZU ENG: DORT RASTET ES GAR NICHT ERST EIN ══════════════════
     >>> Gemeldet: „zieht man das Dock nach unten, wo es zu knapp ist, bleibt
     es kurz da und springt dann wieder rauf – es soll dort gar nicht
     einrasten, und man soll verstehen, wieso“ <<<
     Beim Ziehen steht unten ein Hinweis, sobald das Dock in die Nähe des
     unteren Rands kommt und dort kein Platz ist. Losgelassen rastet es
     dann oben ein. War unten gemeint,
     bleibt „unten“ der Wunsch: es steht als ausgewichen oben und geht von
     selbst hinunter, sobald dort wieder Platz ist (vielleichtZurueck). */
  let hinweis = null;
  function zeigeHinweis(an) {
    if (an && !hinweis) {
      hinweis = document.createElement('div');
      hinweis.className = 'dock-hinweis';
      hinweis.setAttribute('role', 'status');
      hinweis.textContent = (typeof t === 'function' && t('dockUntenZuEng')) || 'Unten ist gerade zu wenig Platz für die Leiste';
      const eltern = bar.offsetParent || bar.parentElement;
      const r = eltern.getBoundingClientRect();
      hinweis.style.left = Math.round(r.left + r.width / 2) + 'px';
      hinweis.style.top = Math.round(r.bottom - 28) + 'px';
      document.body.appendChild(hinweis);
    } else if (!an && hinweis) {
      hinweis.remove();
      hinweis = null;
    }
  }
  function nahUnten(y) {
    const r = (bar.offsetParent || bar.parentElement).getBoundingClientRect();
    return y > r.top + r.height * 0.62;
  }

  bar.addEventListener('pointermove', e => {
    if (!ziehen || e.pointerId !== ziehen.id) return;
    const dx = e.clientX - ziehen.x;
    const dy = e.clientY - ziehen.y;
    if (!ziehen.los) {
      if (Math.hypot(dx, dy) < SCHWELLE) return;
      fangeAn();
      ziehen.untenZuEng = untenZuEng();
    }
    zeigeHinweis(ziehen.untenZuEng && nahUnten(e.clientY));
    bar.style.translate = dx + 'px ' + dy + 'px';
    const jetzt = performance.now();
    ziehen.spur.push({ x: e.clientX, y: e.clientY, t: jetzt });
    while (ziehen.spur.length > 2 && jetzt - ziehen.spur[0].t > 100) ziehen.spur.shift();
  });

  /* Wie schnell und wohin zuletzt (px/ms), aus den letzten 100 ms */
  function schwung() {
    const s = ziehen.spur;
    if (s.length < 2) return { x: 0, y: 0 };
    const a = s[0], b = s.at(-1);
    const dt = Math.max(1, b.t - a.t);
    // Lag der Finger zuletzt still, ist kein Schwung mehr drin
    if (performance.now() - b.t > 80) return { x: 0, y: 0 };
    return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
  }

  function wohin(x, y) {
    const r = (bar.offsetParent || bar.parentElement).getBoundingClientRect();
    const v = schwung();

    // Ein Wurf: die Richtung allein entscheidet
    if (Math.hypot(v.x, v.y) > WURF) {
      const qx = Math.abs(v.x) / r.width, qy = Math.abs(v.y) / r.height;
      if (qx > qy) return v.x < 0 ? 'links' : 'rechts';
      return v.y < 0 ? 'oben' : 'unten';
    }

    // Sonst: wo der Schwung hinrollen würde, in Anteilen des Fensters …
    const px = Math.max(0, Math.min(1, (x + v.x * NACHLAUF - r.left) / r.width));
    const py = Math.max(0, Math.min(1, (y + v.y * NACHLAUF - r.top) / r.height));
    // … und wohin die ganze Bewegung zeigt
    const mx = (x - ziehen.x) / r.width, my = (y - ziehen.y) / r.height;
    const wert = {
      links: px - 0.6 * Math.max(0, -mx),
      rechts: (1 - px) - 0.6 * Math.max(0, mx),
      oben: py - 0.6 * Math.max(0, -my),
      unten: (1 - py) - 0.6 * Math.max(0, my)
    };
    return LAGEN.reduce((a, b) => (wert[b] < wert[a] ? b : a));
  }

  function loslassen(e) {
    if (!ziehen || e.pointerId !== ziehen.id) return;
    const war = ziehen;
    try { bar.releasePointerCapture(e.pointerId); } catch (err) { /* schon frei */ }

    /* Nur angetippt: das ist der Knopf zum Auf- und Zuklappen */
    if (!war.los) {
      ziehen = null;
      if (e.type === 'pointerup') { if (istZu()) aufmachen(); else zumachen(); }
      return;
    }

    sperreBis = performance.now() + 450;
    zeigeHinweis(false);
    const gemeint = e.type === 'pointercancel' ? gemerkteLage() : wohin(e.clientX, e.clientY);
    /* Unten ist kein Platz: dann oben – dorthin weicht es auch von selbst
       aus, und so steht es in der Meldung. Die nächste Kante (oft rechts)
       hätte zur Meldung nicht gepasst. */
    const nachUntenGesperrt = gemeint === 'unten' && war.untenZuEng;
    const lage = nachUntenGesperrt ? 'oben' : gemeint;
    ziehen = null;
    // Selbst hingezogen: das gilt, ein Ausweichen von vorhin ist vergessen
    ausgewichen = false;

    // Wo das Quadrat gerade ist (das Rechteck enthält die Verschiebung schon)
    const r0 = bar.getBoundingClientRect();
    const vonX = r0.left + war.puck.x;
    const vonY = r0.top + war.puck.y;

    // Die Leiste an ihrem neuen Platz, vorerst auf das Quadrat beschnitten
    bar.getAnimations().forEach(a => a.cancel());
    bar.style.translate = '';
    bar.style.clipPath = '';
    setzeLage(lage);
    if (nachUntenGesperrt) {
      // Gemeint war unten: das bleibt der Wunsch, bis dort wieder Platz ist
      merkeLage('unten');
      ausgewichen = true;
      brauchtUnten = breite5Bekannt;
      if (typeof toast === 'function') {
        toast((typeof t === 'function' && t('dockUntenZuEngLang'))
          || 'Unten ist gerade zu wenig Platz – die Leiste steht oben und geht nach unten, sobald dort wieder Platz ist.');
      }
    } else {
      merkeLage(lage);
    }
    const r1 = bar.getBoundingClientRect();
    const mitte = { x: r1.width / 2, y: r1.height / 2 };
    bar.style.setProperty('--puck-x', mitte.x + 'px');
    bar.style.setProperty('--puck-y', mitte.y + 'px');
    const klein = ausschnitt(r1, mitte);
    const dx = vonX - (r1.left + mitte.x);
    const dy = vonY - (r1.top + mitte.y);

    /* Erst gleiten, dann aufgehen – in einer einzigen Animation, damit
       nichts zwischen zwei Schritten stehen bleibt */
    const anim = bar.animate([
      { translate: dx + 'px ' + dy + 'px', clipPath: klein, offset: 0, easing: 'cubic-bezier(.3, .8, .25, 1)' },
      { translate: '0px 0px', clipPath: klein, offset: 0.45, easing: 'cubic-bezier(.25, .8, .3, 1)' },
      { translate: '0px 0px', clipPath: GANZ, offset: 1 }
    ], { duration: 640 });
    // Der Inhalt kommt zurück, sobald es sich aufzufalten beginnt
    const zeigeInhalt = setTimeout(() => bar.classList.remove('dock-zieht'), 300);
    const fertig = () => { clearTimeout(zeigeInhalt); bar.classList.remove('dock-zieht'); };
    anim.addEventListener('cancel', fertig);
    anim.addEventListener('finish', fertig);
    stelleZeitgeber();
  }

  bar.addEventListener('pointerup', loslassen);
  bar.addEventListener('pointercancel', loslassen);
  /* Verliert das Dock den Zeiger ohne pointerup (Fenster verliert den
     Fokus, ein Dialog geht auf), bliebe es sonst als Quadrat stehen */
  bar.addEventListener('lostpointercapture', loslassen);
})();
