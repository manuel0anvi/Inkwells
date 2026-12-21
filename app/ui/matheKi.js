'use strict';

/* ══════════════════════════════════════════════════════════════════════
   MATHE-KI: EINKREISEN, NACHDENKEN, ANTWORTEN

   Zwei Wege führen hierher:
     · der Knopf „Mathe-KI" in der Werkzeugleiste: danach EINE Schlinge
       ziehen – mit dem Finger, dem Stift oder der Maus. Nicht jeder hat
       einen Stift, und die schnelle Einkreis-Geste (canvas/strokeSelect.js)
       kennt nur ihn.
     · der Funke in der Leiste einer Auswahl, für das, was schon
       eingekreist ist.

   >>> Warum eine eigene Fangfläche und kein Werkzeug in canvas/input.js <<<
   Dort laufen Stift, Finger, Handballen, Schafttasten und Rollen
   ineinander, und jede Änderung hat schon einmal etwas anderes gebrochen
   (test:stift, test:lasso, test:touch). Die Schlinge der Mathe-KI ist ein
   einziger Zug, danach ist das Werkzeug wieder aus: eine durchsichtige
   Fläche über den Seiten fängt ihn ab, und nichts darunter merkt etwas.

   >>> Was bleibt <<<
   Nichts auf der Seite und nichts im Heft. Das Ergebnis lebt in diesem
   Fenster weiter, solange die App läuft: wer dieselben, unveränderten
   Striche noch einmal einkreist, bekommt die Antwort sofort und ohne neue
   Anfrage. Ein Knopf, der dauerhaft neben jeder geprüften Rechnung
   stünde, wäre nach einer Woche nur noch Lärm auf der Seite.

   >>> Was hinausgeht <<<
   Nur auf Klick, nur mit eingeschalteter Handschrifterkennung samt
   Zustimmung (main.js prüft das selbst noch einmal) und nie in einem
   geteilten Heft – wie bei ui/handschriftSeite.js. Gesendet wird ein Bild
   des Ausschnitts: die eingekreisten Striche kräftig in einem Kasten, die
   übrige Seite blass als Zusammenhang, dazu der getippte Text der Seite.

   Was zurückkommt, ist Daten: es geht nur als Text oder durch KaTeX ohne
   trust in die Oberfläche (core/matheKi.js zerlegt, hier wird gebaut).
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const schnittstelle = () => (window.api?.handschrift && typeof window.api.handschrift.mathe === 'function') ? window.api.handschrift : null;
  const tt = (k, ersatz) => { const v = typeof t === 'function' ? t(k) : ''; return v && v !== k ? v : ersatz; };
  const aktiv = () => typeof Settings !== 'undefined' && Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
  const fremd = () => { const nb = typeof getNb === 'function' ? getNb() : null; return !nb || (typeof isSharedNotebook === 'function' && isSharedNotebook(nb)); };
  const fehlerText = (art) => (typeof window.hsFehlerText === 'function' ? window.hsFehlerText(art) : String(art || ''));
  // Die Sprache, in der die Oberfläche gerade spricht – darin soll auch die KI antworten
  const sprache = () => (typeof getLanguage === 'function' && getLanguage()) || 'de';
  const ruhig = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const AUSSCHNITT_OBEN = 520;     // Seiteneinheiten Zusammenhang über der Rechnung (die Aufgabe steht meist darüber)
  const AUSSCHNITT_UNTEN = 140;
  const MAX_BREITE = 1600;         // Bildpunkte
  const MERKER_MAX = 12;           // so viele Ergebnisse merkt sich das Fenster (samt Bild)

  const abgeschaltet = () => typeof Settings !== 'undefined' && Settings.get('irisMatheAus') === true;
  function verfuegbar() { return !!schnittstelle() && aktiv() && !fremd() && !abgeschaltet(); }

  /** Meldet, warum es gerade nicht geht – oder nichts, wenn es geht. */
  function hindernis() {
    if (!schnittstelle() || !aktiv()) return tt('mkAus', 'Schalte zuerst die Handschrifterkennung in den Einstellungen ein – die Mathe-KI nutzt denselben Anbieter.');
    if (fremd()) return tt('mkFremd', 'In einem geteilten Heft geht die Mathe-KI nicht.');
    return '';
  }

  // ── Seite und Bildschirm ────────────────────────────────────────────
  const seiteEl = (pageId) => document.querySelector('.j-page[data-pgid="' + CSS.escape(String(pageId)) + '"]');
  const leinwand = (pageEl) => pageEl && pageEl.querySelector('.j-canvas:not(.live-canvas)');
  function mass(pageId) {
    const info = typeof getPage === 'function' ? getPage(pageId) : null;
    return { w: (info && info.page.w) || CFG.PAGE_W, h: (info && info.page.h) || CFG.PAGE_H };
  }
  /** Ein Rechteck der Seite (Seiteneinheiten) als Rechteck auf dem Bildschirm. */
  function aufSchirm(pageId, k) {
    const c = leinwand(seiteEl(pageId));
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const m = mass(pageId);
    const fx = r.width / m.w, fy = r.height / m.h;
    return { left: r.left + k.x0 * fx, top: r.top + k.y0 * fy, right: r.left + k.x1 * fx, bottom: r.top + k.y1 * fy };
  }

  function rahmenVon(striche, rand) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of striche) {
      const halb = (s.width || 2) / 2;
      for (const p of s.path || []) {
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        x0 = Math.min(x0, p.x - halb); x1 = Math.max(x1, p.x + halb);
        y0 = Math.min(y0, p.y - halb); y1 = Math.max(y1, p.y + halb);
      }
    }
    if (!Number.isFinite(x0)) return null;
    return { x0: x0 - rand, y0: y0 - rand, x1: x1 + rand, y1: y1 + rand };
  }

  // ── Fingerabdruck: dieselben, unveränderten Striche = dieselbe Antwort ──
  function fingerabdruck(pageId, striche) {
    let h = 2166136261;
    const add = (n) => { h ^= (n | 0); h = Math.imul(h, 16777619) >>> 0; };
    const teile = striche.map(s => {
      const p = s.path || [], a = p[0] || {}, b = p.at(-1) || {};
      return [String(s.id || ''), p.length, Math.round(a.x * 10), Math.round(a.y * 10), Math.round(b.x * 10), Math.round(b.y * 10)].join(':');
    }).sort();
    for (const z of teile.join('|')) add(z.charCodeAt(0));
    return pageId + '#' + h.toString(16) + ':' + striche.length;
  }

  const _merker = new Map();
  function merke(schluessel, sitzung) {
    _merker.delete(schluessel);
    _merker.set(schluessel, sitzung);
    while (_merker.size > MERKER_MAX) _merker.delete(_merker.keys().next().value);
  }

  // ── Das Bild für das Modell ─────────────────────────────────────────
  /** Ein sehr heller Strich (Weiss auf dunklem Papier) wäre auf weissem Grund unsichtbar. */
  function lesbar(farbe) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(farbe || ''));
    if (!m) return farbe;
    const v = parseInt(m[1], 16);
    const hell = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
    return hell > 0.75 ? '#222222' : farbe;
  }

  function rundesRechteck(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * Der Ausschnitt: die ganze Breite der Seite, von etwas über der Rechnung bis knapp darunter. Was eingekreist
   * ist, steht kräftig in einem blau gestrichelten Kasten „PRÜFEN"; alles andere blass – das Modell soll die
   * Aufgabe darüber SEHEN, aber nur den Kasten beurteilen (core/matheKi.js, pruefAuftrag).
   * @returns {Promise<{base64:string, region:{x0,y0,x1,y1}}>}
   */
  async function baueBild(pageId, striche, kasten) {
    const info = getPage(pageId);
    const page = info.page, nb = info.nb;
    const m = mass(pageId);
    const region = { x0: 0, x1: m.w, y0: Math.max(0, kasten.y0 - AUSSCHNITT_OBEN), y1: Math.min(m.h, kasten.y1 + AUSSCHNITT_UNTEN) };
    const skala = Math.min(2, MAX_BREITE / m.w);
    const c = document.createElement('canvas');
    c.width = Math.max(8, Math.ceil((region.x1 - region.x0) * skala));
    c.height = Math.max(8, Math.ceil((region.y1 - region.y0) * skala));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(skala, skala);
    ctx.translate(-region.x0, -region.y0);

    // Ein Arbeitsblatt (PDF, Scan) trägt oft die Aufgabe – blass dahinter
    if (window.PdfSeiten && (PdfSeiten.hat(page) || page.bgImg)) {
      try {
        const g = await PdfSeiten.grundBild(nb, page, 2);
        if (g) { ctx.globalAlpha = 0.45; ctx.drawImage(g.img, 0, 0, g.w, g.h); ctx.globalAlpha = 1; }
      } catch (err) { console.warn('[Mathe-KI] Hintergrund nicht gezeichnet:', err && err.message); }
    }

    const drin = new Set(striche);
    for (const s of S.strokeHistory[pageId] || page.inkStrokes || []) {
      if (!s || s.isEraser || s._lasso || drin.has(s) || !Array.isArray(s.path) || !s.path.length) continue;
      drawStroke(ctx, { ...s, color: '#9aa0a6', alpha: s.isHL ? 0.25 : 0.7 });
    }

    const pad = 14;
    ctx.save();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([10, 7]);
    rundesRechteck(ctx, kasten.x0 - pad, kasten.y0 - pad, (kasten.x1 - kasten.x0) + 2 * pad, (kasten.y1 - kasten.y0) + 2 * pad, 10);
    ctx.stroke();
    ctx.fillStyle = '#2563eb';
    ctx.font = 'bold 15px sans-serif';
    const ueber = kasten.y0 - pad - 6;
    ctx.fillText('PRÜFEN', kasten.x0 - pad + 4, ueber - 14 > region.y0 ? ueber : kasten.y0 - pad + 18);
    ctx.restore();

    for (const s of striche) {
      if (!s || s.isEraser || !Array.isArray(s.path)) continue;
      drawStroke(ctx, { ...s, color: lesbar(s.color), alpha: s.isHL ? 0.35 : 1 });
    }
    return { base64: c.toDataURL('image/png').replace(/^data:image\/png;base64,/, ''), region };
  }

  /** Der getippte Text der Seite: dort steht oft die Aufgabe. */
  function getippterText(pageEl) {
    const t = pageEl && pageEl.querySelector('.j-text');
    return t ? String(t.innerText || t.textContent || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000) : '';
  }

  /** Eine Box des Modells (0–1000 im Bild) als Rechteck auf der Seite. */
  function boxAufSeite(region, b) {
    const w = region.x1 - region.x0, h = region.y1 - region.y0;
    return { x0: region.x0 + b.x0 / 1000 * w, x1: region.x0 + b.x1 / 1000 * w, y0: region.y0 + b.y0 / 1000 * h, y1: region.y0 + b.y1 / 1000 * h };
  }

  /* Der eingebaute Rechner (core/handschriftPruefung.js) rechnet Zahlenketten nach – ohne Netz und ohne Raten.
     Sieht er in einem Schritt etwas anderes als das Modell, soll der Nutzer das wissen: zwei unabhängige
     Meinungen sind mehr wert als eine laute. */
  function rechnerBefund(ergebnis) {
    if (typeof HandschriftPruefung === 'undefined' || !ergebnis.schritte.length) return [];
    try {
      const zeilen = ergebnis.schritte.map((s, i) => ({ id: 's' + (i + 1), text: s.text }));
      return HandschriftPruefung.pruefe(zeilen)
        .filter(h => (h.art === 'rechnung' || h.art === 'einheit') && h.text)
        .map(h => ({ schritt: Number(String(h.zeileId).slice(1)) || 0, text: h.text }))
        .filter(h => h.schritt >= 1 && ergebnis.schritte[h.schritt - 1] && ergebnis.schritte[h.schritt - 1].ok);
    } catch (err) {
      return [];
    }
  }

  function svgEl(name, attrs, eltern) {
    const e = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, String(v));
    if (eltern) eltern.appendChild(e);
    return e;
  }


  // ── Der Schimmer ────────────────────────────────────────────────────
  /* ══════════════════════════════════════════════════════════════════
     DIE HANDSCHRIFT SCHIMMERT, SOLANGE IRIS LIEST

     Gewählt am 14. 11. 2026 aus sechs Entwürfen (Entwurf C „Schimmer",
     ohne Linie drumherum). Der Regenbogen-Saum um die Schlinge davor
     sagte nur „hier passiert etwas"; der Schimmer sagt, WAS passiert:
     deine Schrift wird gelesen.

     Gezeichnet werden genau die eingekreisten Striche noch einmal, mit
     einem Farbverlauf, der nur in einem schmalen Band Farbe trägt und
     sonst durchsichtig ist – die Schrift darunter bleibt, wie sie ist. Das
     Band wandert schräg darüber; eine weichgezeichnete, etwas dickere
     Kopie darunter ist das Leuchten. Zwei Leinwände IN der Seite, so gross
     wie der Kasten: sie rollen und zoomen mit.

     Fertig: ein letzter, schneller Lauf, der dabei verblasst. Fehler oder
     Abbruch: einfach verblassen.
     ══════════════════════════════════════════════════════════════════ */
  const BOGEN = ['#4f7cff', '#9b5cff', '#ff4fa3', '#ff8a3d'];
  const SCHIMMER_RAND = 16;        // Seiteneinheiten um den Kasten, damit das Leuchten nicht abgeschnitten wird
  const SCHIMMER_LAUF = 1.9;       // Sekunden je Lauf über die Schrift
  const SCHIMMER_ENDE = 550;       // Millisekunden für den letzten Lauf bzw. das Verblassen

  function hexA(hex, a) {
    return 'rgba(' + parseInt(hex.slice(1, 3), 16) + ',' + parseInt(hex.slice(3, 5), 16) + ',' + parseInt(hex.slice(5, 7), 16) + ',' + a + ')';
  }

  /**
   * @param {object[]} striche  die eingekreisten Striche
   * @returns {{fertig:Function, fehler:Function}}
   */
  function zeigeGlanz(pageId, striche, kasten) {
    const pageEl = seiteEl(pageId);
    const tinte = (striche || []).filter(s => s && !s.isEraser && !s.isHL && Array.isArray(s.path) && s.path.length);
    if (!pageEl || !kasten || !tinte.length || typeof drawStroke !== 'function') return { fertig() {}, fehler() {} };

    const x0 = kasten.x0 - SCHIMMER_RAND, y0 = kasten.y0 - SCHIMMER_RAND;
    const w = (kasten.x1 - kasten.x0) + 2 * SCHIMMER_RAND, h = (kasten.y1 - kasten.y0) + 2 * SCHIMMER_RAND;
    const huelle = el('div', 'mk-glanz');
    huelle.setAttribute('aria-hidden', 'true');
    huelle.style.left = x0 + 'px'; huelle.style.top = y0 + 'px';
    huelle.style.width = w + 'px'; huelle.style.height = h + 'px';
    const schein = el('canvas', 'mk-glanz-schein'), kante = el('canvas', 'mk-glanz-kante');
    huelle.append(schein, kante);
    pageEl.appendChild(huelle);

    // So scharf wie die Schrift: Zoom mal Bildpunktdichte
    const zoom = typeof getZoom === 'function' ? getZoom() : 1;
    const dichte = Math.min(3, (window.devicePixelRatio || 1) * zoom);
    const flaechen = [[schein.getContext('2d'), 5], [kante.getContext('2d'), 0]];
    for (const c of [schein, kante]) { c.width = Math.max(1, Math.round(w * dichte)); c.height = Math.max(1, Math.round(h * dichte)); }

    /* ── Ein endloses Muster statt eines einzelnen Bandes ──────────────
       Gemeldet am 14. 11. 2026: „wenn der Regenbogen am Ende ankommt,
       taucht er plötzlich wieder am Anfang auf". Ein einzelnes Band, das
       nach jedem Lauf zurückgesetzt wird, springt immer irgendwo. Hier
       ist es ein Streifenmuster, das sich wiederholt: während ein Band
       rechts hinausläuft, kommt das nächste schon von links herein, und
       der Versatz wächst einfach weiter – es gibt keinen Anfang mehr. */
    const periode = Math.max(150, Math.round(w * 0.9));
    const streifen = document.createElement('canvas');
    streifen.width = periode; streifen.height = 2;
    const sg = streifen.getContext('2d');
    const verlauf = sg.createLinearGradient(0, 0, periode, 0);
    verlauf.addColorStop(0, 'rgba(255,255,255,0)');
    verlauf.addColorStop(0.18, 'rgba(255,255,255,0)');
    verlauf.addColorStop(0.32, hexA(BOGEN[0], 0.9));
    verlauf.addColorStop(0.46, hexA(BOGEN[1], 1));
    verlauf.addColorStop(0.6, hexA(BOGEN[2], 1));
    verlauf.addColorStop(0.72, hexA(BOGEN[3], 0.85));
    verlauf.addColorStop(0.86, 'rgba(255,255,255,0)');
    verlauf.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = verlauf;
    sg.fillRect(0, 0, periode, 2);
    const muster = flaechen.map(([ctx]) => ctx.createPattern(streifen, 'repeat'));

    /** versatz: wie weit das Muster gewandert ist (Seiteneinheiten, wächst immer weiter); alpha: wie kräftig */
    const male = (versatz, alpha) => {
      flaechen.forEach(([ctx, mehr], k) => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        const m = muster[k];
        if (alpha <= 0 || !m) return;
        ctx.setTransform(dichte, 0, 0, dichte, -x0 * dichte, -y0 * dichte);
        // Schräg gestellt, damit es über die Zeilen streicht wie ein Lichtreflex
        if (typeof m.setTransform === 'function' && typeof DOMMatrix === 'function') {
          m.setTransform(new DOMMatrix().translateSelf(x0 + (versatz % periode), y0).rotateSelf(-20));
        }
        for (const s of tinte) drawStroke(ctx, { ...s, color: m, alpha, width: (s.width || 2) + mehr });
      });
    };

    const still = ruhig();
    const tempo = periode / SCHIMMER_LAUF;          // Seiteneinheiten je Sekunde
    const anfang = performance.now();
    let zustand = 'denkt', endeAb = 0, versatzAmEnde = 0;
    const schritt = (jetzt) => {
      if (!huelle.isConnected) return;
      const t = (jetzt - anfang) / 1000;
      if (zustand === 'denkt') {
        male(still ? periode * 0.3 : t * tempo, Math.min(1, t / 0.3));
      } else {
        const p = Math.min(1, (jetzt - endeAb) / SCHIMMER_ENDE);
        const s = (jetzt - endeAb) / 1000;
        // Fertig: ein letzter, schnellerer Zug, der dabei verblasst; Fehler: ruhig weiter und verblassen
        if (zustand === 'fertig' && !still) male(versatzAmEnde + s * tempo * 3, 1 - p * p);
        else male(still ? periode * 0.3 : versatzAmEnde + s * tempo, 1 - p);
        if (p >= 1) { huelle.remove(); return; }
      }
      requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
    requestAnimationFrame(() => huelle.classList.add('an'));
    const beende = (art) => () => {
      if (zustand !== 'denkt') return;
      const jetzt = performance.now();
      versatzAmEnde = ((jetzt - anfang) / 1000) * tempo;
      zustand = art; endeAb = jetzt; huelle.classList.add(art);
    };
    return { fertig: beende('fertig'), fehler: beende('fehler') };
  }

  // ── Markierungen auf der Seite ──────────────────────────────────────
  let _marken = [];
  function entferneMarken(nurHover) {
    _marken = _marken.filter(e => {
      if (nurHover && !e.classList.contains('mk-marke-hover')) return true;
      e.remove();
      return false;
    });
  }

  /** Ein Schritt auf der Seite: rot mit Wellenlinie (der Fehler) oder blau, solange man in der Erklärung darauf zeigt. */
  function markiere(pageId, k, art) {
    const pageEl = seiteEl(pageId);
    if (!pageEl || !k) return;
    const m = mass(pageId);
    const svg = svgEl('svg', { class: 'mk-marke mk-marke-' + art, width: m.w, height: m.h, viewBox: '0 0 ' + m.w + ' ' + m.h, 'aria-hidden': 'true' });
    svgEl('rect', { x: k.x0 - 4, y: k.y0 - 3, width: (k.x1 - k.x0) + 8, height: (k.y1 - k.y0) + 6, rx: 7, class: 'mk-marke-flaeche' }, svg);
    if (art === 'fehler') {
      // Eine Wellenlinie unter dem Schritt, so wie ein Lehrer anstreicht
      const y = k.y1 + 5, schritt = 7;
      let d = 'M' + (k.x0 - 2) + ' ' + y;
      for (let x = k.x0 - 2, oben = true; x < k.x1 + 2; x += schritt, oben = !oben) d += ' Q' + (x + schritt / 2) + ' ' + (y + (oben ? -3.5 : 3.5)) + ' ' + (x + schritt) + ' ' + y;
      svgEl('path', { d, class: 'mk-marke-welle', fill: 'none', pathLength: 1 }, svg);
    }
    pageEl.appendChild(svg);
    _marken.push(svg);
  }

  // ── Formatierte Antworten bauen ─────────────────────────────────────
  function formel(tex, block) {
    const span = document.createElement('span');
    span.className = block ? 'mk-formel mk-formel-block' : 'mk-formel';
    try {
      if (typeof katex === 'undefined') throw new Error('kein KaTeX');
      katex.render(tex, span, { displayMode: !!block, throwOnError: true, strict: false, trust: false, maxExpand: 200, maxSize: 20 });
    } catch (e) {
      span.textContent = typeof HandschriftFormel !== 'undefined' ? HandschriftFormel.alsText('$' + tex + '$') : tex;
    }
    return span;
  }

  function fuelleZeile(ziel, roh) {
    for (const s of MatheKi.zeile(roh)) {
      if (s.art === 'formel') ziel.appendChild(formel(s.inhalt, s.block));
      else if (s.art === 'fett') { const b = document.createElement('strong'); b.textContent = s.inhalt; ziel.appendChild(b); }
      else ziel.appendChild(document.createTextNode(s.inhalt));
    }
    return ziel;
  }

  function formatiert(text) {
    const box = document.createElement('div');
    box.className = 'mk-text';
    for (const b of MatheKi.bloecke(text)) {
      if (b.art === 'liste') {
        const l = document.createElement(b.geordnet ? 'ol' : 'ul');
        for (const p of b.punkte) l.appendChild(fuelleZeile(document.createElement('li'), p));
        box.appendChild(l);
      } else {
        const p = document.createElement('p');
        // Eine Blockformel steht ohnehin auf eigener Zeile: ein Umbruch daneben wäre eine Leerzeile
        const nurBlock = (z) => { const s = MatheKi.zeile(z); return s.length === 1 && s[0].art === 'formel' && s[0].block; };
        b.zeilen.forEach((z, i) => {
          if (i && !nurBlock(z) && !nurBlock(b.zeilen[i - 1])) p.appendChild(document.createElement('br'));
          fuelleZeile(p, z);
        });
        box.appendChild(p);
      }
    }
    return box;
  }

  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text != null) e.textContent = text;
    return e;
  }

  const ICON_FUNKE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2.5l1.9 5.6 5.6 1.9-5.6 1.9L11 17.5l-1.9-5.6L3.5 10l5.6-1.9z"/><path d="M18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" opacity=".7"/></svg>';
  const ICON_ZU = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  const ICON_SENDEN = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/></svg>';

  // ── Die Karte ───────────────────────────────────────────────────────
  let _karte = null;           // { el, sitzung, stelle() }

  function schliesseKarte() {
    if (!_karte) return;
    const k = _karte;
    _karte = null;
    entferneMarken();
    k.el.classList.add('zu');
    setTimeout(() => k.el.remove(), 180);
  }

  function obereKante() {
    const leiste = document.getElementById('toolbar');
    const r = leiste && leiste.getBoundingClientRect();
    return r && r.bottom > 0 && r.bottom < window.innerHeight / 2 ? r.bottom + 8 : 8;
  }

  /** Neben die Rechnung: rechts, wenn dort Platz ist, sonst links, sonst darunter. Schmal: unten als Blatt (css). */
  function stelleKarte() {
    if (!_karte) return;
    const { el: karte, sitzung } = _karte;
    if (window.innerWidth < 640) { karte.style.left = ''; karte.style.top = ''; return; }
    const r = aufSchirm(sitzung.pageId, sitzung.kasten);
    if (!r) return;
    const w = karte.offsetWidth || 360, h = karte.offsetHeight || 200;
    const RAND = 12, ABSTAND = 18, oben = obereKante();
    let x;
    if (r.right + ABSTAND + w + RAND <= window.innerWidth) x = r.right + ABSTAND;
    else if (r.left - ABSTAND - w >= RAND) x = r.left - ABSTAND - w;
    else x = Math.min(window.innerWidth - w - RAND, Math.max(RAND, r.left));
    let y = r.top - 6;
    const daneben = x >= r.right || x + w <= r.left;
    if (!daneben) y = r.bottom + ABSTAND + h + RAND <= window.innerHeight ? r.bottom + ABSTAND : r.top - ABSTAND - h;
    y = Math.max(oben, Math.min(window.innerHeight - h - RAND, y));
    karte.style.left = Math.round(x) + 'px';
    karte.style.top = Math.round(y) + 'px';
  }

  function urteilsKopf(ergebnis) {
    const kopf = el('div', 'mk-urteil mk-urteil-' + ergebnis.urteil);
    const zeichen = el('span', 'mk-urteil-zeichen', { richtig: '✓', fehler: '!', unklar: '?', keine_rechnung: '–' }[ergebnis.urteil] || '?');
    const rechts = el('div', 'mk-urteil-text');
    if (ergebnis.urteil === 'fehler') {
      rechts.appendChild(el('strong', '', tt('mkFehlerIn', 'Fehler in Schritt {n}').replace('{n}', ergebnis.fehler_schritt)));
      const s = ergebnis.schritte[ergebnis.fehler_schritt - 1];
      if (s) rechts.appendChild(fuelleZeile(el('div', 'mk-urteil-schritt'), MatheKi.alsFormelZeile(s.text)));
    } else {
      const titel = { richtig: ['mkStimmt', 'Stimmt!'], unklar: ['mkUnklar', 'Nicht ganz sicher'], keine_rechnung: ['mkKeineRechnung', 'Hier steht keine Rechnung'] }[ergebnis.urteil];
      const unter = { richtig: ['mkStimmtText', 'Jeder Schritt geht auf.'], unklar: ['mkUnklarText', 'Ich kann es nicht sicher lesen, oder die Aufgabe ist nicht klar.'],
        keine_rechnung: ['mkKeineRechnungText', 'Du kannst unten trotzdem etwas dazu fragen.'] }[ergebnis.urteil];
      rechts.appendChild(el('strong', '', tt(titel[0], titel[1])));
      rechts.appendChild(el('div', 'mk-urteil-unter', tt(unter[0], unter[1])));
    }
    kopf.append(zeichen, rechts);
    return kopf;
  }

  /* ══════════════════════════════════════════════════════════════════
     WAS ERKANNT WURDE – ZUM NACHSEHEN UND VERBESSERN

     Gewünscht am 14. 11. 2026: „was ich einkreise, muss auf der Karte
     stehen, damit man sieht, ob es richtig erkannt wurde – und man muss es
     verbessern können." Ein Urteil über eine falsch gelesene Rechnung ist
     wertlos; erst wenn man sieht, WAS geprüft wurde, kann man ihm trauen.

     Verbessert wird ohne LaTeX (core/matheKi.js, zumBearbeiten /
     ausBearbeitung), mit Vorschau beim Tippen. „Neu prüfen" schickt die
     verbesserte Fassung mit, und die gilt dann statt des Bildes.
     ══════════════════════════════════════════════════════════════════ */
  const ICON_STIFT = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13l.7-2.8L11 2.9a1.4 1.4 0 0 1 2 2L5.8 12.3z"/></svg>';

  function erkannteZeilen(ergebnis) {
    const z = String(ergebnis.abschrift || '').split(/\r?\n/).filter(x => x.trim());
    // Eine Zeile Rechnung ohne $ erschiene sonst als Code (core/matheKi.js, alsFormelZeile)
    return (z.length ? z : ergebnis.schritte.map(s => s.text)).map(MatheKi.alsFormelZeile);
  }

  function erkanntTeil(sitzung) {
    const box = el('section', 'mk-erkannt');
    const kopf = el('div', 'mk-erkannt-kopf');
    kopf.appendChild(el('span', 'mk-erkannt-titel', tt('mkErkannt', 'Erkannt')));
    if (sitzung.korrigiert) kopf.appendChild(el('span', 'mk-erkannt-marke', tt('mkKorrigiert', 'von dir korrigiert')));
    const stift = el('button', 'mk-erkannt-stift');
    stift.type = 'button';
    stift.innerHTML = ICON_STIFT;
    stift.appendChild(el('span', '', tt('mkKorrigieren', 'Korrigieren')));
    stift.addEventListener('click', () => bearbeiten(box, sitzung));
    kopf.appendChild(stift);
    const zeilen = el('div', 'mk-erkannt-zeilen');
    for (const z of erkannteZeilen(sitzung.ergebnis)) zeilen.appendChild(fuelleZeile(el('div', 'mk-erkannt-zeile'), z));
    box.append(kopf, zeilen);
    return box;
  }

  /* ══════════════════════════════════════════════════════════════════
     VERBESSERN, WIE MAN SCHREIBT – NICHT IN LaTeX

     Gemeldet am 14. 11. 2026: „beim Bearbeiten soll man nicht LaTeX-Code
     schreiben, sondern so, wie es hübsch aussieht." Jede Zeile ist deshalb
     ein Formelfeld (MathLive, src/lib/mathlive): „/" macht einen Bruch,
     „^" eine Hochzahl, „sqrt" eine Wurzel, und auf dem Tablet erscheint
     eine Mathe-Tastatur. Enter macht einen neuen Schritt, Rücktaste in
     einem leeren Feld nimmt ihn weg.

     MathLive kommt erst beim ersten Verbessern dazu – 840 KB, die beim
     Start niemand braucht. Lässt es sich nicht laden, bleibt das einfache
     Textfeld von vorher (bearbeitenAlsText).
     ══════════════════════════════════════════════════════════════════ */
  let _mathLive = null;
  function ladeMathLive() {
    if (window.MathfieldElement) return Promise.resolve(true);
    if (_mathLive) return _mathLive;
    _mathLive = new Promise((ok) => {
      const s = document.createElement('script');
      s.src = 'lib/mathlive/mathlive.min.js';
      s.onload = () => {
        try {
          // Die Schriften liegen neben dem Skript; Klänge gibt es keine – die App tippt still
          window.MathfieldElement.fontsDirectory = 'lib/mathlive/fonts';
          window.MathfieldElement.soundsDirectory = null;
        } catch (err) { /* dann eben mit den Vorgaben */ }
        ok(!!window.MathfieldElement);
      };
      s.onerror = () => { _mathLive = null; ok(false); };
      document.head.appendChild(s);
    });
    return _mathLive;
  }

  async function bearbeiten(box, sitzung) {
    const zeilen = erkannteZeilen(sitzung.ergebnis);
    if (!await ladeMathLive()) { bearbeitenAlsText(box, sitzung); return; }

    box.textContent = '';
    box.classList.add('bearbeitet');
    const kopf = el('div', 'mk-erkannt-kopf');
    kopf.appendChild(el('span', 'mk-erkannt-titel', tt('mkKorrigieren', 'Korrigieren')));
    const liste = el('div', 'mk-felder');
    const hinweis = el('div', 'mk-erkannt-hinweis', tt('mkFormelHinweis', 'Enter für einen neuen Schritt.'));

    const leiste = el('div', 'mk-erkannt-knoepfe');
    const ab = el('button', 'mk-stufe', tt('mkAbbrechen', 'Abbrechen'));
    ab.type = 'button';
    ab.addEventListener('click', () => { box.replaceWith(erkanntTeil(sitzung)); stelleKarte(); });
    const los = el('button', 'mk-stufe mk-stufe-haupt', tt('mkNeuPruefen', 'Neu prüfen'));
    los.type = 'button';
    leiste.append(ab, los);

    const felder = () => Array.from(liste.querySelectorAll('math-field'));
    const neuesFeld = (latex, nach) => {
      const f = document.createElement('math-field');
      f.className = 'mk-formelfeld';
      f.setAttribute('aria-label', tt('mkKorrigieren', 'Korrigieren'));
      try { f.smartFence = true; f.mathVirtualKeyboardPolicy = 'auto'; } catch (err) { /* ältere Fassung */ }
      f.value = latex;
      // Abgefangen, bevor MathLive selbst die Taste nimmt
      f.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); ev.stopPropagation(); pruefen(); return; }
        if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); neuesFeld('', f).focus(); stelleKarte(); return; }
        if (ev.key === 'Backspace' && !f.value && felder().length > 1) {
          ev.preventDefault(); ev.stopPropagation();
          const alle = felder(), i = alle.indexOf(f), ziel = alle[i - 1] || alle[i + 1];
          f.remove();
          if (ziel) { ziel.focus(); try { ziel.executeCommand('moveToMathfieldEnd'); } catch (err) { /* egal */ } }
          stelleKarte();
        }
      }, true);
      if (nach) nach.after(f); else liste.append(f);
      return f;
    };
    for (const z of zeilen) neuesFeld(MatheKi.alsFeldLatex(z));
    if (!felder().length) neuesFeld('');

    function pruefen() {
      const abschrift = felder().map(f => MatheKi.ausFeldLatex(f.value)).filter(x => x).join('\n').slice(0, 4000);
      if (!abschrift) { const f = felder()[0]; if (f) f.focus(); return; }
      ab.disabled = los.disabled = true;
      felder().forEach(f => { f.readOnly = true; });
      neuPruefen(sitzung, abschrift).then((ok) => {
        if (ok) return;
        ab.disabled = los.disabled = false;
        felder().forEach(f => { f.readOnly = false; });
      });
    }
    los.addEventListener('click', pruefen);

    box.append(kopf, liste, hinweis, leiste);
    stelleKarte();
    const letztes = felder().pop();
    if (letztes) { letztes.focus(); try { letztes.executeCommand('moveToMathfieldEnd'); } catch (err) { /* egal */ } }
  }

  /** Der Rückfall ohne MathLive: ein Textfeld mit Vorschau. */
  function bearbeitenAlsText(box, sitzung) {
    box.textContent = '';
    box.classList.add('bearbeitet');
    const kopf = el('div', 'mk-erkannt-kopf');
    kopf.appendChild(el('span', 'mk-erkannt-titel', tt('mkKorrigieren', 'Korrigieren')));
    const feld = el('textarea', 'mk-erkannt-feld');
    feld.value = MatheKi.zumBearbeiten(erkannteZeilen(sitzung.ergebnis).join('\n'));
    feld.rows = Math.min(8, Math.max(2, feld.value.split('\n').length + 1));
    feld.spellcheck = false;
    feld.setAttribute('aria-label', tt('mkKorrigieren', 'Korrigieren'));
    const hinweis = el('div', 'mk-erkannt-hinweis', tt('mkKorrigierenHinweis', 'Eine Zeile je Schritt.'));
    const vorschau = el('div', 'mk-erkannt-zeilen mk-erkannt-vorschau');
    let uhr = null;
    const zeichne = () => {
      vorschau.textContent = '';
      for (const z of MatheKi.ausBearbeitung(feld.value).split('\n').filter(x => x)) vorschau.appendChild(fuelleZeile(el('div', 'mk-erkannt-zeile'), z));
      stelleKarte();
    };
    feld.addEventListener('input', () => { clearTimeout(uhr); uhr = setTimeout(zeichne, 120); });

    const leiste = el('div', 'mk-erkannt-knoepfe');
    const ab = el('button', 'mk-stufe', tt('mkAbbrechen', 'Abbrechen'));
    ab.type = 'button';
    ab.addEventListener('click', () => { box.replaceWith(erkanntTeil(sitzung)); stelleKarte(); });
    const los = el('button', 'mk-stufe mk-stufe-haupt', tt('mkNeuPruefen', 'Neu prüfen'));
    los.type = 'button';
    const pruefen = () => {
      const abschrift = MatheKi.ausBearbeitung(feld.value);
      if (!abschrift) { feld.focus(); return; }
      ab.disabled = los.disabled = feld.disabled = true;
      neuPruefen(sitzung, abschrift).then((ok) => { if (!ok) ab.disabled = los.disabled = feld.disabled = false; });
    };
    los.addEventListener('click', pruefen);
    feld.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); pruefen(); } });
    leiste.append(ab, los);

    box.append(kopf, feld, hinweis, vorschau, leiste);
    zeichne();
    feld.focus();
    feld.setSelectionRange(feld.value.length, feld.value.length);
  }

  /** @returns {Promise<boolean>} ob eine neue Antwort kam (dann steht schon die neue Karte da) */
  async function neuPruefen(sitzung, abschrift) {
    if (_laeuft) { toast(tt('mkBeschaeftigt', 'Iris denkt gerade schon nach.')); return false; }
    const grund = hindernis();
    if (grund) { toast(grund, true); return false; }
    _laeuft = true;
    const karte = _karte && _karte.el;
    if (karte) karte.classList.add('denkt');
    const glanz = zeigeGlanz(sitzung.pageId, sitzung.striche, sitzung.kasten);
    try {
      const r = await schnittstelle().mathe(sitzung.bild, { art: 'pruefen', kontext: sitzung.kontext, sprache: sprache(), abschrift });
      if (!r || !r.ok) { glanz.fehler(); toast(fehlerText(r && r.art), true); return false; }
      // Übernehmen soll das Modell sie wörtlich – angezeigt wird in jedem Fall, was der Schüler geschrieben hat
      r.ergebnis.abschrift = abschrift;
      sitzung.ergebnis = r.ergebnis;
      sitzung.modell = r.modell || '';
      sitzung.korrigiert = true;
      sitzung.rechner = rechnerBefund(r.ergebnis);
      glanz.fertig();
      zeigeKarte(sitzung);
      return true;
    } catch (err) {
      console.warn('[Mathe-KI] Neu prüfen fehlgeschlagen:', err && err.message);
      glanz.fehler();
      toast(fehlerText('unbekannt'), true);
      return false;
    } finally {
      _laeuft = false;
      if (karte) karte.classList.remove('denkt');
    }
  }

  function schrittListe(sitzung) {
    const ol = el('ol', 'mk-schritte');
    sitzung.ergebnis.schritte.forEach((s, i) => {
      const li = el('li', 'mk-schritt' + (s.ok ? ' ok' : ' falsch') + (i + 1 === sitzung.ergebnis.fehler_schritt ? ' erster' : ''));
      li.appendChild(el('span', 'mk-schritt-zeichen', s.ok ? '✓' : '✗'));
      const inhalt = el('div', 'mk-schritt-inhalt');
      inhalt.appendChild(fuelleZeile(el('div', 'mk-schritt-text'), MatheKi.alsFormelZeile(s.text)));
      if (s.kommentar) inhalt.appendChild(fuelleZeile(el('div', 'mk-schritt-kommentar'), s.kommentar));
      li.appendChild(inhalt);
      // Wer in der Erklärung auf einen Schritt zeigt, sieht ihn auf der Seite
      if (s.box && sitzung.region) {
        li.addEventListener('pointerenter', () => { entferneMarken(true); markiere(sitzung.pageId, boxAufSeite(sitzung.region, s.box), 'hover'); });
        li.addEventListener('pointerleave', () => entferneMarken(true));
      }
      ol.appendChild(li);
    });
    return ol;
  }

  function abschnitt(titel, inhalt) {
    const a = el('section', 'mk-abschnitt');
    if (titel) a.appendChild(el('h4', '', titel));
    a.appendChild(inhalt);
    return a;
  }

  function blase(wer, inhalt) {
    const b = el('div', 'mk-blase mk-blase-' + wer);
    if (typeof inhalt === 'string') b.textContent = inhalt; else if (inhalt) b.appendChild(inhalt);
    return b;
  }

  function zeigeKarte(sitzung) {
    schliesseKarte();
    const { ergebnis } = sitzung;
    const karte = el('div', 'mk-karte');
    karte.setAttribute('role', 'dialog');
    karte.setAttribute('aria-label', tt('mkWerkzeug', 'Mathe-KI'));

    const kopf = el('div', 'mk-kopf');
    const funke = el('span', 'mk-funke'); funke.innerHTML = ICON_FUNKE;
    const zu = el('button', 'mk-zu'); zu.type = 'button'; zu.innerHTML = ICON_ZU;
    zu.title = tt('mkSchliessen', 'Schliessen'); zu.setAttribute('aria-label', zu.title);
    zu.addEventListener('click', schliesseKarte);
    kopf.append(funke, el('span', 'mk-titel', tt('mkWerkzeug', 'Mathe-KI')), el('span', 'mk-modell', sitzung.modell || ''), zu);
    karte.appendChild(kopf);

    const koerper = el('div', 'mk-koerper');
    karte.appendChild(koerper);
    // Zuerst, WAS geprüft wurde – erst dann bedeutet das Urteil darunter etwas
    koerper.appendChild(erkanntTeil(sitzung));
    koerper.appendChild(urteilsKopf(ergebnis));

    for (const r of sitzung.rechner || []) {
      const z = el('div', 'mk-rechner');
      z.appendChild(el('strong', '', tt('mkRechner', 'Der eingebaute Rechner sieht in Schritt {n} etwas anderes:').replace('{n}', r.schritt) + ' '));
      z.appendChild(document.createTextNode(r.text));
      koerper.appendChild(z);
    }

    /* ── Die Stufen ─────────────────────────────────────────────────
       Zuerst nur Urteil und Ort. Tipp, Warum und der ganze Weg stehen schon in der Antwort und werden nur
       aufgedeckt – wer selbst darauf kommen will, soll nicht aus Versehen die Lösung lesen. */
    const stufen = el('div', 'mk-stufen');
    const offen = el('div', 'mk-offen');
    const knoepfe = [];
    const stufe = (schluessel, ersatz, bauen) => {
      const b = el('button', 'mk-stufe', tt(schluessel, ersatz));
      b.type = 'button';
      b.setAttribute('aria-expanded', 'false');
      let teil = null;
      b.addEventListener('click', () => {
        if (teil) { teil.remove(); teil = null; b.setAttribute('aria-expanded', 'false'); b.classList.remove('an'); }
        else { teil = bauen(); offen.appendChild(teil); b.setAttribute('aria-expanded', 'true'); b.classList.add('an'); }
        stelleKarte();
      });
      stufen.appendChild(b);
      knoepfe.push(b);
    };
    const istFalsch = ergebnis.urteil === 'fehler' || ergebnis.urteil === 'unklar';
    if (ergebnis.tipp && istFalsch) stufe('mkTipp', 'Tipp', () => abschnitt(tt('mkTipp', 'Tipp'), formatiert(ergebnis.tipp)));
    if (ergebnis.warum && istFalsch) stufe('mkWarum', 'Warum?', () => abschnitt(tt('mkWarum', 'Warum?'), formatiert(ergebnis.warum)));
    if (ergebnis.loesung || ergebnis.schritte.length) {
      stufe('mkGanz', 'Ganze Erklärung', () => {
        const box = el('div', 'mk-ganz');
        if (ergebnis.schritte.length) box.appendChild(abschnitt(tt('mkDeineSchritte', 'Deine Schritte'), schrittListe(sitzung)));
        if (ergebnis.loesung) box.appendChild(abschnitt(ergebnis.urteil === 'richtig' ? tt('mkWarumRichtig', 'Warum es stimmt') : tt('mkSoGehts', 'So geht’s'), formatiert(ergebnis.loesung)));
        return box;
      });
    }
    if (knoepfe.length) koerper.appendChild(stufen);
    koerper.appendChild(offen);

    // ── Das Gespräch: eigene Fragen zum Eingekreisten ────────────────
    const gespraech = el('div', 'mk-gespraech');
    for (const v of sitzung.verlauf) {
      gespraech.appendChild(blase('du', v.frage));
      gespraech.appendChild(blase('ki', formatiert(v.antwort)));
    }
    koerper.appendChild(gespraech);

    // Kein <form>: die Oberfläche läuft mit form-action 'none' (main.js, UI_CSP)
    const formular = el('div', 'mk-frage');
    const feld = el('input', 'mk-frage-feld');
    feld.type = 'text';
    feld.maxLength = MatheKi.MAX_FRAGE;
    feld.placeholder = tt('mkFrage', 'Frag etwas dazu …');
    feld.setAttribute('aria-label', feld.placeholder);
    feld.autocomplete = 'off';
    const senden = el('button', 'mk-frage-senden');
    senden.type = 'button';
    senden.innerHTML = ICON_SENDEN;
    senden.title = tt('mkSenden', 'Senden'); senden.setAttribute('aria-label', senden.title);
    formular.append(feld, senden);
    const los = () => stelleFrage(sitzung, feld, gespraech, karte);
    senden.addEventListener('click', los);
    feld.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); los(); } });
    karte.appendChild(formular);

    // Tasten in der Karte gehören der Karte, nicht den Kürzeln des Hefts
    karte.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); schliesseKarte(); } ev.stopPropagation(); });
    karte.addEventListener('pointerdown', (ev) => ev.stopPropagation());

    document.body.appendChild(karte);
    _karte = { el: karte, sitzung };
    if (ergebnis.urteil === 'fehler') {
      const s = ergebnis.schritte[ergebnis.fehler_schritt - 1];
      if (s?.box && sitzung.region) markiere(sitzung.pageId, boxAufSeite(sitzung.region, s.box), 'fehler');
    }
    stelleKarte();
    requestAnimationFrame(() => karte.classList.add('an'));
  }

  // ── Eine eigene Frage ───────────────────────────────────────────────
  let _laeuft = false;

  async function stelleFrage(sitzung, feld, gespraech, karte) {
    const frage = String(feld.value || '').trim().slice(0, MatheKi.MAX_FRAGE);
    if (!frage) return;
    if (_laeuft) { toast(tt('mkBeschaeftigt', 'Die Mathe-KI denkt gerade schon nach.')); return; }
    const grund = hindernis();
    if (grund) { toast(grund, true); return; }
    _laeuft = true;
    feld.value = '';
    feld.disabled = true;
    gespraech.appendChild(blase('du', frage));
    const warten = blase('ki', null);
    warten.classList.add('denkt');
    warten.append(el('span', 'mk-punkt'), el('span', 'mk-punkt'), el('span', 'mk-punkt'));
    gespraech.appendChild(warten);
    karte.classList.add('denkt');
    stelleKarte();
    warten.scrollIntoView({ block: 'nearest' });
    const glanz = zeigeGlanz(sitzung.pageId, sitzung.striche, sitzung.kasten);
    try {
      const r = await schnittstelle().mathe(sitzung.bild, {
        art: 'frage', frage, kontext: sitzung.kontext, sprache: sprache(), verlauf: sitzung.verlauf,
        vorher: { abschrift: sitzung.ergebnis.abschrift, urteil: sitzung.ergebnis.urteil, fehler_schritt: sitzung.ergebnis.fehler_schritt }
      });
      warten.classList.remove('denkt');
      warten.textContent = '';
      if (!r || !r.ok) {
        warten.classList.add('fehler');
        warten.textContent = fehlerText(r && r.art);
        glanz.fehler();
        return;
      }
      warten.appendChild(formatiert(r.ergebnis.antwort));
      sitzung.verlauf.push({ frage, antwort: r.ergebnis.antwort });
      glanz.fertig();
      // Der Anfang der Antwort, nicht ihr Ende: gelesen wird von oben
      requestAnimationFrame(() => warten.scrollIntoView({ block: 'start', behavior: ruhig() ? 'auto' : 'smooth' }));
    } catch (err) {
      console.warn('[Mathe-KI] Frage fehlgeschlagen:', err && err.message);
      warten.classList.remove('denkt');
      warten.classList.add('fehler');
      warten.textContent = fehlerText('unbekannt');
      glanz.fehler();
    } finally {
      _laeuft = false;
      karte.classList.remove('denkt');
      feld.disabled = false;
      if (_karte && _karte.el === karte) feld.focus();
      stelleKarte();
    }
  }

  // ── Prüfen ──────────────────────────────────────────────────────────
  /**
   * @param {{pageId:string, striche:object[], schlinge?:Array<{x,y}>}} auftrag  schlinge in Seiteneinheiten (vom Werkzeug)
   */
  async function pruefe(auftrag) {
    const grund = hindernis();
    if (grund) { toast(grund, true); return; }
    if (_laeuft) { toast(tt('mkBeschaeftigt', 'Die Mathe-KI denkt gerade schon nach.')); return; }
    const { pageId } = auftrag;
    const striche = (auftrag.striche || []).filter(s => s && !s.isEraser && Array.isArray(s.path) && s.path.length);
    const info = typeof getPage === 'function' ? getPage(pageId) : null;
    const pageEl = seiteEl(pageId);
    const kasten = rahmenVon(striche, 10);
    if (!info || !pageEl || !kasten) return;

    schliesseKarte();
    const schluessel = fingerabdruck(pageId, striche);
    const gemerkt = _merker.get(schluessel);
    const glanz = zeigeGlanz(pageId, striche, kasten);

    if (gemerkt) {
      // Schon gefragt, nichts verändert: kurz aufleuchten, dann dieselbe Antwort – ohne neue Anfrage
      merke(schluessel, gemerkt);
      gemerkt.striche = striche;      // dieselben Striche, vielleicht als neue Dinge (nach Rückgängig)
      setTimeout(() => { glanz.fertig(); zeigeKarte(gemerkt); }, 420);
      return;
    }

    _laeuft = true;
    /* Abbrechen beendet das WARTEN, nicht die Anfrage (die läuft im Hauptprozess bis zu ihrer Frist).
       Kommt die Antwort später doch noch, wird sie still gemerkt: einmal neu einkreisen, und sie ist da. */
    let abgebrochen = false;
    const warten = zeigeWarten(pageId, kasten, () => { abgebrochen = true; _laeuft = false; warten.weg(); glanz.fehler(); });
    try {
      const bild = await baueBild(pageId, striche, kasten);
      const kontext = getippterText(pageEl);
      const r = await schnittstelle().mathe(bild.base64, { art: 'pruefen', kontext, sprache: sprache() });
      const sitzung = r?.ok ? { pageId, kasten, striche, bild: bild.base64, region: bild.region, kontext, ergebnis: r.ergebnis, modell: r.modell || '', verlauf: [] } : null;
      if (sitzung) { sitzung.rechner = rechnerBefund(r.ergebnis); merke(schluessel, sitzung); }
      if (abgebrochen) return;
      if (!sitzung) { glanz.fehler(); toast(fehlerText(r && r.art), true); return; }
      glanz.fertig();
      zeigeKarte(sitzung);
    } catch (err) {
      console.warn('[Mathe-KI] Prüfen fehlgeschlagen:', err && err.message);
      if (abgebrochen) return;
      glanz.fehler();
      toast(fehlerText('unbekannt'), true);
    } finally {
      warten.weg();
      // Nach einem Abbruch darf schon die nächste Prüfung laufen – deren Sperre bleibt
      if (!abgebrochen) _laeuft = false;
    }
  }

  /* ══════════════════════════════════════════════════════════════════
     WARTEN, DAS MAN SIEHT

     Gemeldet am 14. 11. 2026: über eine Minute nur der Glanz, dann eine
     Fehlermeldung. Der Glanz sagt „es denkt" – aber nicht, ob es gleich
     fertig ist oder hängt, und es gab keinen Weg hinaus. Unter dem
     Eingekreisten erscheint deshalb ein kleines Schild: erst nach einem
     Augenblick (eine schnelle Antwort soll nicht flackern), nach zwölf
     Sekunden mit dem ehrlichen Hinweis, dass es dauert, und immer mit ✕.
     ══════════════════════════════════════════════════════════════════ */
  function zeigeWarten(pageId, kasten, abbrechen) {
    const schild = el('div', 'mk-warten');
    schild.setAttribute('role', 'status');
    const funke = el('span', 'mk-funke'); funke.innerHTML = ICON_FUNKE;
    const text = el('span', 'mk-warten-text', tt('mkDenkt', 'Iris denkt nach …'));
    const ab = el('button', 'mk-fang-ab'); ab.type = 'button'; ab.innerHTML = ICON_ZU;
    ab.title = tt('mkAbbrechen', 'Abbrechen'); ab.setAttribute('aria-label', ab.title);
    ab.addEventListener('click', (ev) => { ev.stopPropagation(); abbrechen(); });
    schild.append(funke, text, ab);
    document.body.appendChild(schild);

    const stelle = () => {
      const r = aufSchirm(pageId, kasten);
      if (!r) return;
      const w = schild.offsetWidth || 200, h = schild.offsetHeight || 36, RAND = 12;
      let y = r.bottom + 14;
      if (y + h > window.innerHeight - RAND) y = r.top - h - 14;
      const x = Math.max(RAND, Math.min(window.innerWidth - w - RAND, (r.left + r.right) / 2 - w / 2));
      schild.style.left = Math.round(x) + 'px';
      schild.style.top = Math.round(Math.max(obereKante(), y)) + 'px';
    };
    stelle();
    document.addEventListener('scroll', stelle, true);
    const zeigen = setTimeout(() => schild.classList.add('an'), 600);
    const lang = setTimeout(() => { text.textContent = tt('mkDauert', 'Dauert länger …'); schild.classList.add('lang'); stelle(); }, 12000);
    let weg = false;
    return {
      weg() {
        if (weg) return;
        weg = true;
        clearTimeout(zeigen); clearTimeout(lang);
        document.removeEventListener('scroll', stelle, true);
        schild.classList.remove('an');
        setTimeout(() => schild.remove(), 220);
      }
    };
  }

  /** Vom Funken in der Leiste einer Auswahl (canvas/strokeSelect.js). */
  function pruefeAuswahl() {
    const sel = typeof window.strichAuswahl === 'function' ? window.strichAuswahl() : null;
    if (!sel || !sel.strokes.length) return;
    if (typeof window.deselectStroke === 'function') window.deselectStroke();
    pruefe({ pageId: sel.pageId, striche: sel.strokes });
  }

  // ── Das Werkzeug: eine Schlinge mit Finger, Stift oder Maus ───────────
  let _fang = null;

  function werkzeugAus() {
    if (!_fang) return;
    _fang.el.remove();
    document.removeEventListener('keydown', _fang.taste, true);
    window.removeEventListener('resize', _fang.stelle);
    _fang = null;
  }

  /* Die Einstellungen auf dem Reiter „Schreiben", wo die Handschrifterkennung eingeschaltet wird.
     Sind sie schon offen, nur umschalten (wie ui/hilfe.js) – ein zweites Öffnen verwürfe Ungespeichertes. */
  function oeffneSchreibEinstellungen() {
    const einst = document.getElementById('ov-settings');
    const knopf = document.getElementById('btn-settings');
    if (einst && !einst.open && knopf) knopf.click();
    if (typeof window.showSettingsPanel === 'function') window.showSettingsPanel('iris');
  }

  function werkzeugUmschalten() {
    if (_fang) { werkzeugAus(); return; }
    // Noch nicht eingeschaltet: sagen, warum, und gleich dorthin führen, wo man es einschaltet
    if (abgeschaltet()) return;
    if (schnittstelle() && !aktiv()) { toast(hindernis(), true); oeffneSchreibEinstellungen(); return; }
    const grund = hindernis();
    if (grund) { toast(grund, true); return; }
    if (typeof window.deselectStroke === 'function') window.deselectStroke();
    schliesseKarte();

    const flaeche = el('div', 'mk-fang');
    const rahmen = el('div', 'mk-fang-rahmen');
    const svg = svgEl('svg', { class: 'mk-fang-linie' });
    const linie = svgEl('path', { d: '' }, svg);
    const hinweis = el('div', 'mk-fang-hinweis');
    const hinweisText = el('span', '', tt('mkEinkreisen', 'Kreise die Rechnung ein – mit Finger, Stift oder Maus.'));
    const ab = el('button', 'mk-fang-ab'); ab.type = 'button'; ab.innerHTML = ICON_ZU;
    ab.title = tt('mkAbbrechen', 'Abbrechen'); ab.setAttribute('aria-label', ab.title);
    ab.addEventListener('click', (ev) => { ev.stopPropagation(); werkzeugAus(); });
    ab.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    const funke = el('span', 'mk-funke'); funke.innerHTML = ICON_FUNKE;
    hinweis.append(funke, hinweisText, ab);
    flaeche.append(rahmen, svg, hinweis);

    const scroll = document.getElementById('pg-scroll');
    const stelle = () => {
      const r = (scroll || document.body).getBoundingClientRect();
      flaeche.style.left = r.left + 'px'; flaeche.style.top = r.top + 'px';
      flaeche.style.width = r.width + 'px'; flaeche.style.height = r.height + 'px';
    };
    stelle();

    let zug = null;            // { id, pts: [{x,y}] } in Bildschirmpunkten
    const rel = () => flaeche.getBoundingClientRect();
    const zeichne = () => {
      const r = rel();
      linie.setAttribute('d', zug?.pts.length ? 'M' + zug.pts.map(p => (p.x - r.left).toFixed(1) + ' ' + (p.y - r.top).toFixed(1)).join(' L') : '');
    };

    flaeche.addEventListener('pointerdown', (ev) => {
      if (zug) {
        // Ein zweiter Finger: das ist Zoomen oder Rollen, keine Schlinge
        if (ev.pointerId !== zug.id) { zug = null; zeichne(); }
        return;
      }
      if (ev.button > 0) return;
      ev.preventDefault();
      try { flaeche.setPointerCapture(ev.pointerId); } catch (e) { /* schon weg */ }
      zug = { id: ev.pointerId, pts: [{ x: ev.clientX, y: ev.clientY }] };
      hinweis.classList.remove('nichts');
      zeichne();
    });
    flaeche.addEventListener('pointermove', (ev) => {
      if (!zug || ev.pointerId !== zug.id) return;
      const liste = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
      for (const e of (liste.length ? liste : [ev])) zug.pts.push({ x: e.clientX, y: e.clientY });
      zeichne();
    });
    const ende = (ev, abgebrochen) => {
      if (!zug || ev.pointerId !== zug.id) return;
      const pts = zug.pts;
      zug = null;
      if (abgebrochen) { zeichne(); return; }
      if (!fertigeSchlinge(pts)) {
        zeichne();
        hinweisText.textContent = tt('mkNichtsDrin', 'Da ist nichts Gezeichnetes drin. Kreise deine Rechnung ein.');
        hinweis.classList.add('nichts');
        setTimeout(() => { linie.setAttribute('d', ''); }, 350);
      }
    };
    flaeche.addEventListener('pointerup', (ev) => ende(ev, false));
    flaeche.addEventListener('pointercancel', (ev) => ende(ev, true));
    // Das Mausrad rollt weiter die Seiten, auch während das Werkzeug wartet
    flaeche.addEventListener('wheel', (ev) => { if (scroll && !zug) { scroll.scrollBy({ left: ev.deltaX, top: ev.deltaY }); ev.preventDefault(); } }, { passive: false });

    const taste = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); werkzeugAus(); } };
    document.addEventListener('keydown', taste, true);
    window.addEventListener('resize', stelle);

    document.body.appendChild(flaeche);
    _fang = { el: flaeche, taste, stelle };
  }

  /** Die gezogene Schlinge auf eine Seite legen. @returns {boolean} ob darin etwas lag (dann geht es los) */
  function fertigeSchlinge(pts) {
    if (pts.length < 6) return false;
    let laenge = 0;
    for (let i = 1; i < pts.length; i++) laenge += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (laenge < 60) return false;
    const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length, my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    // Die Seite unter der Mitte der Schlinge – nicht das übersetzte Blatt daneben (das hat keine Striche)
    const pageEl = Array.from(document.querySelectorAll('.j-page[data-pgid]')).find(p => {
      if (p.classList.contains('hs-blatt')) return false;
      const r = p.getBoundingClientRect();
      return mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
    });
    const c = leinwand(pageEl);
    if (!c) return false;
    const pageId = pageEl.dataset.pgid;
    const r = c.getBoundingClientRect();
    const m = mass(pageId);
    const schlinge = pts.map(p => ({ x: (p.x - r.left) * (m.w / r.width), y: (p.y - r.top) * (m.h / r.height) }));
    const striche = typeof window.strichKreisInhalt === 'function' ? window.strichKreisInhalt(pageId, schlinge) : [];
    if (!striche.length) return false;
    werkzeugAus();
    pruefe({ pageId, striche, schlinge });
    return true;
  }

  // ── Knopf, Rollen, Fenstergrösse ──────────────────────────────────────
  /* Der Eintrag steht im „+"-Menü (index.html, ui/insert.js) – immer, auch ohne eingeschaltete
     Handschrifterkennung: wer sie noch nicht an hat, bekommt beim Klick gesagt, wo das geht
     (werkzeugUmschalten), und hinaus geht dabei nichts. Gemeldet am 14. 11. 2026: „ich finde das
     Werkzeug gar nicht" – es hing an der Einstellung und war deshalb unsichtbar. */
  /* Unter „Iris" in den Einstellungen lässt sich das Prüfen von Rechnungen einzeln abschalten
     (irisMatheAus). Dann verschwindet der Eintrag im „+"-Menü ganz – anders als ohne eingeschaltete
     Iris: dort führt er zur Einstellung, hier hat man sich bewusst dagegen entschieden. */
  function einstellungGeaendert() {
    const eintrag = document.querySelector('[data-einfuegen="matheki"]');
    // Der Eintrag führt seit „Iris fragen“ zu zwei Wegen (ui/irisLeiste.js) – weg ist er erst, wenn beide aus sind
    const fragenAus = typeof Settings !== 'undefined' && Settings.get('irisFragenAus') === true;
    if (eintrag) eintrag.style.display = abgeschaltet() && fragenAus ? 'none' : '';
    if (!aktiv() || abgeschaltet()) { werkzeugAus(); schliesseKarte(); }
  }
  if (typeof Settings !== 'undefined' && Settings && typeof Settings.onChange === 'function') Settings.onChange(einstellungGeaendert);
  einstellungGeaendert();
  document.addEventListener('scroll', stelleKarte, true);
  window.addEventListener('resize', stelleKarte, { passive: true });

  // formatiert und fuelleZeile braucht auch die Leiste von „Iris fragen“ (ui/irisLeiste.js)
  window.MatheKiUi = { pruefe, pruefeAuswahl, verfuegbar, werkzeugUmschalten, werkzeugAus, schliesseKarte, fingerabdruck, formatiert, fuelleZeile };
})();
