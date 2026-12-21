'use strict';

/* ══════════════════════════════════════════════════════════════════════
   IRIS FRAGEN: DIE LEISTE UNTEN UND IHRE VORSCHLÄGE

   Im „+"-Menü steht Iris mit zwei Wegen (gewünscht am 14. 11. 2026):
     · Einkreisen – die Schlinge aus ui/matheKi.js, wie bisher;
     · Iris fragen – diese Leiste. Man schreibt hinein, was Iris auf der
       Seite tun soll („prüf die Rechtschreibung", „mach aus der
       Handschrift Text"), und bekommt Vorschläge.

   >>> Vorschläge, keine Änderungen <<<
   Wie bei einem Code-Assistenten im Editor: jeder Vorschlag erscheint als
   Vorschau AUF der Seite – durchgestrichen, was wegfällt; schimmernd, was
   dazukommt –, und erst „Annehmen" ändert das Heft. „‹ 2 von 5 ›" geht
   sie der Reihe nach durch, „Alle annehmen" nimmt den Rest in einem
   Schritt. Jede Annahme ist EIN Schritt im Verlauf: Strg+Z nimmt sie
   zurück wie alles andere.

   >>> Wie eine Annahme das Heft ändert <<<
   Über dieselben Wege wie eine Hand: Text über eine Transaktion im
   Seiteneditor (seine Speicherung, sein Überlauf auf die nächste Seite),
   Striche über S.strokeHistory und page.inkStrokes wie die Auswahl in
   canvas/strokeSelect.js. Den Sicherungspunkt setzt diese Datei selbst
   (pushPageHistory) und markiert die Transaktion als „ohneVerlauf" – sonst
   legte der Editor einen zweiten an, und „Alle annehmen" wäre nicht EIN
   Strg+Z.

   >>> Die Stelle wird jedes Mal neu gesucht <<<
   Ein Vorschlag merkt sich keine Position im Dokument, sondern seinen
   Block und das wörtliche Stück (core/irisAuftrag.js). Gesucht wird bei
   jedem Zeichnen und beim Annehmen – nach dem ersten angenommenen
   Vorschlag oder einer Eingabe des Nutzers stimmen gemerkte Positionen
   nicht mehr, ein Stück Text findet sich wieder. Findet es sich nicht,
   ist der Vorschlag veraltet und fällt weg, statt das Falsche zu ändern.

   >>> Was hinausgeht <<<
   Nur auf Senden, nur mit eingeschalteter Iris samt Zustimmung (main.js
   prüft es noch einmal) und nie in einem geteilten Heft: ein Bild der
   ganzen Seite, der getippte Text der Seite Block für Block, die Bitte
   und die letzten Wechsel dieses Gesprächs. Nichts davon bleibt im Heft.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const schnittstelle = () => (window.api?.handschrift && typeof window.api.handschrift.mathe === 'function') ? window.api.handschrift : null;
  const tt = (k, ersatz) => { const v = typeof t === 'function' ? t(k) : ''; return v && v !== k ? v : ersatz; };
  const aktiv = () => typeof Settings !== 'undefined' && Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
  const fremd = () => { const nb = typeof getNb === 'function' ? getNb() : null; return !nb || (typeof isSharedNotebook === 'function' && isSharedNotebook(nb)); };
  const fehlerText = (art) => (typeof window.hsFehlerText === 'function' ? window.hsFehlerText(art) : String(art || ''));
  const sprache = () => (typeof getLanguage === 'function' && getLanguage()) || 'de';
  const ruhig = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const fragenAus = () => typeof Settings !== 'undefined' && Settings.get('irisFragenAus') === true;
  const kreisAus = () => typeof Settings !== 'undefined' && Settings.get('irisMatheAus') === true;

  const MAX_SEITE_PX = 1600;       // längere Bildseite – wie beim Einkreisen genug für Handschrift
  const MAX_BITTE = 1000;
  const FARBE = { haken: '#16a34a', kreuz: '#dc2626', unterstreichen: '#dc2626', einkreisen: '#ea580c' };

  const ICON_FUNKE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2.5l1.9 5.6 5.6 1.9-5.6 1.9L11 17.5l-1.9-5.6L3.5 10l5.6-1.9z"/><path d="M18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" opacity=".7"/></svg>';
  const ICON_ZU = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  const ICON_SENDEN = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/></svg>';
  const ICON_STOPP = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>';
  const ICON_JA = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
  const ICON_LINKS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>';
  const ICON_RECHTS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>';
  const ICON_KREIS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4c5 0 8.5 2.6 8.5 6.5S17 17 12 17c-1.2 0-2.3-.1-3.3-.4L5 19.5l.9-3.9C4.4 14.4 3.5 12.6 3.5 10.5 3.5 6.6 7 4 12 4z" stroke-dasharray="3 2.4"/></svg>';
  const ICON_FRAGEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="13" width="18" height="7" rx="3.5"/><path d="M12 2.8l1.2 3.4 3.4 1.2-3.4 1.2L12 12l-1.2-3.4L7.4 7.4l3.4-1.2z"/></svg>';

  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text != null) e.textContent = text;
    return e;
  }
  function knopf(klasse, icon, titel) {
    const b = el('button', klasse);
    b.type = 'button';
    if (icon) b.innerHTML = icon;      // nur die festen Symbole oben, nie Text von aussen
    if (titel) { b.title = titel; b.setAttribute('aria-label', titel); }
    return b;
  }
  function svgEl(name, attrs, eltern) {
    const e = document.createElementNS(NS, name);
    for (const k of Object.keys(attrs || {})) e.setAttribute(k, attrs[k]);
    if (eltern) eltern.appendChild(e);
    return e;
  }

  // ── Seite, Leinwand, Editor ─────────────────────────────────────────
  const seiteEl = (pageId) => document.querySelector('.j-page[data-pgid="' + CSS.escape(String(pageId)) + '"]');
  const leinwand = (pageEl) => pageEl && pageEl.querySelector('.j-canvas:not(.live-canvas)');
  const textFeld = (pageEl) => pageEl && pageEl.querySelector('.j-text');
  const editorVon = (pageEl) => (typeof SeitenEditor !== 'undefined' && SeitenEditor.von(textFeld(pageEl))) || null;
  function mass(pageId) {
    const info = typeof getPage === 'function' ? getPage(pageId) : null;
    return { w: (info && info.page.w) || CFG.PAGE_W, h: (info && info.page.h) || CFG.PAGE_H };
  }
  /** Rechteck der Seite (Seiteneinheiten) → Rechteck auf dem Bildschirm */
  function aufSchirm(pageId, k) {
    const c = leinwand(seiteEl(pageId));
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const m = mass(pageId);
    const fx = r.width / m.w, fy = r.height / m.h;
    return { left: r.left + k.x0 * fx, top: r.top + k.y0 * fy, right: r.left + k.x1 * fx, bottom: r.top + k.y1 * fy, fx };
  }
  function punktAufSchirm(pageId, p) {
    const c = leinwand(seiteEl(pageId));
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const m = mass(pageId);
    return { x: r.left + p.x * r.width / m.w, y: r.top + p.y * r.height / m.h };
  }
  /** Bildschirmrechteck → Seiteneinheiten */
  function aufSeite(pageId, r) {
    const c = leinwand(seiteEl(pageId));
    if (!c) return null;
    const cr = c.getBoundingClientRect();
    const m = mass(pageId);
    const fx = m.w / cr.width, fy = m.h / cr.height;
    return { x0: (r.left - cr.left) * fx, y0: (r.top - cr.top) * fy, x1: (r.right - cr.left) * fx, y1: (r.bottom - cr.top) * fy };
  }

  /* Die Seite, um die es geht: die mit der Schreibmarke, sonst die, von der
     am meisten zu sehen ist. Das übersetzte Blatt daneben (hs-blatt) zählt
     nicht – es ist eine Anzeige, kein Heft. */
  function zielSeite() {
    const a = document.activeElement;
    const mitMarke = a?.closest ? a.closest('.j-page[data-pgid]:not(.hs-blatt)') : null;
    if (mitMarke) return mitMarke;
    const sc = document.getElementById('pg-scroll');
    const rahmen = (sc || document.body).getBoundingClientRect();
    let beste = null, bestFl = 0;
    for (const p of document.querySelectorAll('.j-page[data-pgid]:not(.hs-blatt)')) {
      const r = p.getBoundingClientRect();
      const h = Math.min(r.bottom, rahmen.bottom) - Math.max(r.top, rahmen.top);
      const w = Math.min(r.right, rahmen.right) - Math.max(r.left, rahmen.left);
      const fl = Math.max(0, h) * Math.max(0, w);
      if (fl > bestFl) { bestFl = fl; beste = p; }
    }
    return beste;
  }

  /* ══════════════════════════════════════════════════════════════════
     GETIPPTER TEXT ALS TEXT

     Jeder Textblock (Absatz, Überschrift, Listenpunkt, Tabellenzelle)
     wird eine Zeichenkette: Text wie er ist, eine Formel als $…$, ein
     Zeilenumbruch als \n. Daneben steht, welches Stück der Kette zu welchem
     Kind des Blocks gehört – darüber findet „ersetzen" zurück ins Dokument.
     ══════════════════════════════════════════════════════════════════ */
  function blockText(n) {
    let s = '';
    const teile = [];
    n.forEach((kind, off) => {
      let t;
      if (kind.isText) t = kind.text;
      else if (kind.type.name === 'formel') t = '$' + (kind.attrs.latex || '') + '$';
      else if (kind.type.name === 'hard_break') t = '\n';
      else t = '￼';
      teile.push({ von: s.length, bis: s.length + t.length, off, groesse: kind.nodeSize, text: kind.isText });
      s += t;
    });
    return { s, teile };
  }

  /** Stelle im Text des Blocks → Position im Dokument; null, wenn sie mitten in einer Formel läge */
  function stelleImDoc(pos, bt, o, alsEnde) {
    for (const t of bt.teile) {
      const drin = alsEnde ? (o > t.von && o <= t.bis) : (o >= t.von && o < t.bis);
      if (!drin) continue;
      if (t.text) return pos + 1 + t.off + (o - t.von);
      if (!alsEnde && o === t.von) return pos + 1 + t.off;
      if (alsEnde && o === t.bis) return pos + 1 + t.off + t.groesse;
      return null;
    }
    if (!alsEnde && o === bt.s.length) return pos + 1 + (bt.teile.length ? bt.teile.at(-1).off + bt.teile.at(-1).groesse : 0);
    return null;
  }

  /** Alle Textblöcke der Seite mit Kennung, Wortlaut und Lage – für den Auftrag und das Bild */
  function textBloecke(pageEl) {
    const ed = editorVon(pageEl);
    if (!ed) return [];
    const aus = [];
    let index = -1;
    ed.view.state.doc.descendants((n, pos) => {
      if (!n.isTextblock) return true;
      index++;
      const bt = blockText(n);
      if (!bt.s.trim()) return false;
      let rect = null;
      try { const dom = ed.view.nodeDOM(pos); if (dom?.getBoundingClientRect) rect = dom.getBoundingClientRect(); } catch (e) { /* nicht gezeichnet */ }
      aus.push({ id: 'T' + (aus.length + 1), text: bt.s.slice(0, 2000), index, rect });
      return false;
    });
    return aus.slice(0, 300);
  }

  /* Ein "ersetzen" im aktuellen Dokument: zuerst der Block mit genau dem
     gemerkten Wortlaut, sonst der nächstgelegene, in dem das Stück steht. */
  function findeStelle(view, v) {
    const kandidaten = [];
    let index = -1;
    view.state.doc.descendants((n, pos) => {
      if (!n.isTextblock) return true;
      index++;
      const bt = blockText(n);
      const a = bt.s.indexOf(v.alt);
      if (a >= 0) kandidaten.push({ pos, bt, a, gleich: bt.s === v.blockText, nah: Math.abs(index - v.blockIndex) });
      return false;
    });
    kandidaten.sort((x, y) => (y.gleich - x.gleich) || (x.nah - y.nah));
    for (const k of kandidaten) {
      const from = stelleImDoc(k.pos, k.bt, k.a, false);
      const to = stelleImDoc(k.pos, k.bt, k.a + v.alt.length, true);
      if (from != null && to != null && to > from) return { from, to };
    }
    return null;
  }

  // ── Text für den Editor bauen (nie HTML: der Text kommt aus einem Modell) ──
  function inlineAus(schema, roh, marks) {
    const aus = [];
    const grund = marks || [];
    String(roh || '').split('\n').forEach((zeile, i) => {
      if (i) aus.push(schema.nodes.hard_break.create());
      for (const s of MatheKi.zeile(zeile)) {
        if (!s.inhalt) continue;
        if (s.art === 'formel') aus.push(schema.nodes.formel.create({ latex: s.inhalt }));
        else if (s.art === 'fett') aus.push(schema.text(s.inhalt, schema.marks.strong.create().addToSet(grund)));
        else aus.push(schema.text(s.inhalt, grund));
      }
    });
    return aus;
  }

  function bloeckeAus(schema, roh) {
    const N = schema.nodes;
    const aus = [];
    let vorher = null;
    for (const b of MatheKi.bloecke(roh)) {
      // Zwischen zwei Absätzen bleibt die Leerzeile stehen, die das Modell gesetzt hat
      if (vorher === 'absatz' && b.art === 'absatz') aus.push(N.paragraph.create());
      if (b.art === 'liste') {
        const punkte = b.punkte.map(p => N.list_item.create(null, N.paragraph.create(null, inlineAus(schema, p))));
        aus.push((b.geordnet ? N.ordered_list : N.bullet_list).create(null, punkte));
      } else {
        // Jede Zeile ein Absatz – wie Enter im Editor; eine Rechnung steht so Schritt für Schritt
        for (const z of b.zeilen) aus.push(N.paragraph.create(null, inlineAus(schema, z)));
      }
      vorher = b.art;
    }
    if (!aus.length) aus.push(N.paragraph.create());
    return aus;
  }

  /** Wohin ein neuer Kasten mit dieser Lage im Dokument gehört (wie einfuegeStelle im Editor) */
  function kastenStelle(doc, N, links, oben) {
    let stelle = 0;
    doc.forEach((node, offset) => {
      const danach = offset + node.nodeSize;
      if (node.type !== N.kasten) { stelle = danach; return; }
      if (node.attrs.oben < oben || (node.attrs.oben === oben && node.attrs.links <= links)) stelle = danach;
    });
    return stelle;
  }

  /** Lage eines neuen Kastens: links oben im Rechteck, auf die nächste Linie gerückt */
  function kastenLage(pageEl, pageId, k) {
    const td = textFeld(pageEl);
    const s = aufSchirm(pageId, k);
    if (!td || !s) return null;
    const r = td.getBoundingClientRect();
    const zoom = td.offsetWidth > 0 ? r.width / td.offsetWidth : 1;
    const cs = getComputedStyle(td);
    const lh = parseFloat(cs.lineHeight) || 32, pt = parseFloat(cs.paddingTop) || 0;
    const x = (s.left - r.left) / zoom, y = (s.top - r.top) / zoom;
    const zeile = Math.max(0, Math.round((y - pt) / lh));
    return { links: Math.max(0, Math.min(Math.round(x), Math.max(0, td.clientWidth - 24))), oben: Math.round(pt + zeile * lh) };
  }

  // ── Striche ─────────────────────────────────────────────────────────
  const strichListe = (pageId) => {
    const info = getPage(pageId);
    return (S.strokeHistory[pageId] || (info && info.page.inkStrokes) || []);
  };
  const echterStrich = (s) => s && !s.isEraser && !s._lasso && Array.isArray(s.path) && s.path.length;

  /** Striche, die (fast) ganz im Rechteck liegen – die Handschrift, die ersetzt wird */
  function stricheIn(pageId, k) {
    const rand = 8;
    return strichListe(pageId).filter(s => {
      if (!echterStrich(s)) return false;
      let drin = 0;
      for (const p of s.path) if (p.x >= k.x0 - rand && p.x <= k.x1 + rand && p.y >= k.y0 - rand && p.y <= k.y1 + rand) drin++;
      return drin / s.path.length >= 0.7;
    });
  }

  function rahmenVon(striche) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of striche) for (const p of s.path) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
  }

  /** Eine Gerade in kleinen Schritten – drawStroke glättet über Punkte, zwei allein sähen kantig aus */
  function strecke(a, b, aus) {
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
    for (let i = aus.length ? 1 : 0; i <= n; i++) aus.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, p: 0.5 });
    return aus;
  }

  /** Die Striche einer Markierung (Seiteneinheiten) und wo eine Notiz daneben hin kann */
  function markenStriche(pageId, marke, k) {
    const m = mass(pageId);
    const h = k.y1 - k.y0, w = k.x1 - k.x0;
    const cy = (k.y0 + k.y1) / 2;
    const s = Math.max(16, Math.min(34, h * 0.8));
    const x = Math.min(k.x1 + 10, m.w - s - 4);
    const farbe = FARBE[marke];
    const strich = (path) => ({ id: (typeof uid === 'function' ? uid() : String(Math.random()).slice(2)), path, color: farbe, width: 3, isHL: false });
    if (marke === 'haken') {
      const p = strecke({ x, y: cy }, { x: x + s * 0.35, y: cy + s * 0.4 }, []);
      strecke({ x: x + s * 0.35, y: cy + s * 0.4 }, { x: x + s, y: cy - s * 0.55 }, p);
      return { striche: [strich(p)], notizX: x + s + 8 };
    }
    if (marke === 'kreuz') {
      return {
        striche: [strich(strecke({ x, y: cy - s / 2 }, { x: x + s, y: cy + s / 2 }, [])), strich(strecke({ x: x + s, y: cy - s / 2 }, { x, y: cy + s / 2 }, []))],
        notizX: x + s + 8
      };
    }
    if (marke === 'unterstreichen') {
      const y = k.y1 + 3, p = [];
      const n = Math.max(2, Math.ceil(w / 3));
      for (let i = 0; i <= n; i++) p.push({ x: k.x0 + w * i / n, y: y + Math.sin(i / n * Math.PI * 3) * 0.8, p: 0.5 });
      return { striche: [strich(p)], notizX: Math.min(k.x1 + 10, m.w - 60) };
    }
    // einkreisen: eine Ellipse, die ein Stück über ihren Anfang hinaus läuft – wie von Hand
    const rx = w / 2 + 10, ry = h / 2 + 8, cx = (k.x0 + k.x1) / 2, p = [];
    for (let i = 0; i <= 64; i++) {
      const a = -Math.PI * 0.6 + i / 64 * Math.PI * 2.1;
      p.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, p: 0.5 });
    }
    return { striche: [strich(p)], notizX: Math.min(cx + rx + 10, m.w - 60) };
  }

  function setzeStriche(pageId, weg, dazu) {
    const info = getPage(pageId);
    if (!info) return;
    const liste = strichListe(pageId).filter(s => !weg.has(s)).concat(dazu);
    S.strokeHistory[pageId] = liste;
    const c = leinwand(seiteEl(pageId));
    if (c && typeof redrawStrokes === 'function') redrawStrokes(c, liste);
    info.page.inkStrokes = JSON.parse(JSON.stringify(liste));
    if (typeof window.markCurrentNotebookDirty === 'function') window.markCurrentNotebookDirty();
  }

  // ── Das Bild der Seite ──────────────────────────────────────────────
  function lesbar(farbe) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(farbe || ''));
    if (!m) return farbe;
    const v = parseInt(m[1], 16);
    const hell = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
    return hell > 0.75 ? '#222222' : farbe;
  }

  /* Handschrift in ihren Farben, ein Arbeitsblatt blass dahinter, getippter
     Text als hellblauer Kasten mit Kennung. Seinen Wortlaut bekommt das
     Modell als Text (core/irisAuftrag.js) – im Bild soll es nur sehen, WO
     er steht, damit es neuen Text nicht darüber schreibt. */
  async function baueBild(pageId, bloecke) {
    const info = getPage(pageId);
    const page = info.page, nb = info.nb;
    const m = mass(pageId);
    const skala = Math.min(2, MAX_SEITE_PX / Math.max(m.w, m.h));
    const c = document.createElement('canvas');
    c.width = Math.ceil(m.w * skala);
    c.height = Math.ceil(m.h * skala);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(skala, skala);
    if (window.PdfSeiten && (PdfSeiten.hat(page) || page.bgImg)) {
      try {
        const g = await PdfSeiten.grundBild(nb, page, 2);
        if (g) { ctx.globalAlpha = 0.55; ctx.drawImage(g.img, 0, 0, g.w, g.h); ctx.globalAlpha = 1; }
      } catch (err) { console.warn('[Iris] Hintergrund nicht gezeichnet:', err && err.message); }
    }
    for (const b of bloecke) {
      const k = b.rect && aufSeite(pageId, b.rect);
      if (!k) continue;
      ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.55)';
      ctx.lineWidth = 1;
      ctx.fillRect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0);
      ctx.strokeRect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0);
      ctx.fillStyle = '#1d4ed8';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('[' + b.id + ']', k.x0 + 3, k.y0 + 11);
    }
    for (const s of strichListe(pageId)) {
      if (!echterStrich(s)) continue;
      drawStroke(ctx, { ...s, color: lesbar(s.color), alpha: s.isHL ? 0.35 : 1 });
    }
    return c.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE WAHL IM „+"-MENÜ
     ══════════════════════════════════════════════════════════════════ */
  let _wahl = null;
  function wahlZu() {
    if (!_wahl) return;
    _wahl.el.remove();
    document.removeEventListener('pointerdown', _wahl.draussen, true);
    document.removeEventListener('keydown', _wahl.taste, true);
    _wahl = null;
  }

  function waehle() {
    wahlZu();
    const ui = window.MatheKiUi;
    // Iris noch nicht eingerichtet: das Einkreisen sagt schon, wo das geht, und führt hin
    if (!schnittstelle() || !aktiv()) { if (ui) ui.werkzeugUmschalten(); return; }
    const kreis = !kreisAus(), fragen = !fragenAus();
    if (kreis && !fragen) { if (ui) ui.werkzeugUmschalten(); return; }
    if (fragen && !kreis) { oeffne(); return; }
    if (!kreis && !fragen) return;

    const pop = el('div', 'insert-pop iris-wahl');
    pop.setAttribute('role', 'menu');
    const eintrag = (icon, titel, hinweis, tun) => {
      const b = el('button', 'insert-item iris-wahl-item');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      const i = el('span', 'insert-icon'); i.innerHTML = icon;
      const txt = el('span', 'iris-wahl-text');
      txt.append(el('span', 'iris-wahl-titel', titel), el('span', 'iris-wahl-hinweis', hinweis));
      b.append(i, txt);
      b.addEventListener('click', () => { wahlZu(); tun(); });
      pop.appendChild(b);
      return b;
    };
    const erster = eintrag(ICON_KREIS, tt('irisWahlKreis', 'Einkreisen'), tt('irisWahlKreisHint', 'Etwas einkreisen und von Iris prüfen lassen'), () => ui && ui.werkzeugUmschalten());
    eintrag(ICON_FRAGEN, tt('irisWahlFragen', 'Iris fragen'), tt('irisWahlFragenHint', 'Sag Iris, was sie auf der Seite tun soll'), oeffne);
    document.body.appendChild(pop);

    // Dort, wo das „+"-Menü eben war: am Knopf
    const anker = document.getElementById('btn-insert-all');
    const r = anker?.offsetWidth ? anker.getBoundingClientRect() : { left: window.innerWidth / 2 - 130, right: window.innerWidth / 2 + 130, top: window.innerHeight / 2, bottom: window.innerHeight / 2, width: 260, height: 0 };
    pop.style.display = 'flex';
    pop.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - pop.offsetWidth - 8, r.left))) + 'px';
    if (typeof stelleMenueAnKnopf === 'function') stelleMenueAnKnopf(pop, r, 6);
    else pop.style.top = Math.round(r.bottom + 6) + 'px';

    const draussen = (e) => { if (!pop.contains(e.target)) wahlZu(); };
    const taste = (e) => { if (e.key === 'Escape') { e.preventDefault(); wahlZu(); } };
    setTimeout(() => document.addEventListener('pointerdown', draussen, true), 0);
    document.addEventListener('keydown', taste, true);
    _wahl = { el: pop, draussen, taste };
    // Für die Tastatur bereit, ohne mit der Maus geöffnet einen Fokusrahmen zu zeigen
    erster.focus({ preventScroll: true, focusVisible: false });
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE LEISTE
     ══════════════════════════════════════════════════════════════════ */
  let _l = null;           // die Bauteile der Leiste
  let _s = null;           // das Gespräch: { pageId, verlauf, vorschlaege, fokus }
  let _lauf = 0;           // zählt Anfragen – eine abgebrochene gilt nicht mehr
  let _uhr = 0;

  function hindernis() {
    if (!schnittstelle() || !aktiv()) return tt('mkAus', 'Schalte zuerst Iris in den Einstellungen ein.');
    if (fremd()) return tt('ilFremd', 'In einem geteilten Heft kann Iris nichts ändern.');
    if (typeof S !== 'undefined' && S.readOnly) return tt('ilNurLesen', 'Dieses Heft ist nur zum Lesen offen.');
    return '';
  }

  const IDEEN = [
    ['ilIdeeRecht', 'Rechtschreibung prüfen', 'ilIdeeRechtText', 'Prüfe Rechtschreibung und Grammatik des getippten Texts.'],
    ['ilIdeeHand', 'Handschrift → Text', 'ilIdeeHandText', 'Mach aus der Handschrift auf dieser Seite getippten Text.'],
    ['ilIdeeRechnen', 'Rechnungen prüfen', 'ilIdeeRechnenText', 'Prüfe die Rechnungen auf dieser Seite und markiere, was stimmt und was nicht.'],
    ['ilIdeeKurz', 'Zusammenfassen', 'ilIdeeKurzText', 'Schreib unten auf die Seite eine kurze Zusammenfassung.']
  ];

  function baueLeiste() {
    const wurzel = el('div', 'il-leiste');
    wurzel.setAttribute('role', 'dialog');
    wurzel.setAttribute('aria-label', 'Iris');

    const antwort = el('div', 'il-antwort');
    antwort.hidden = true;
    const antwortText = el('div', 'il-antwort-text');
    antwortText.setAttribute('aria-live', 'polite');
    const nav = el('div', 'il-nav');
    nav.hidden = true;
    const vor = knopf('il-nav-knopf', ICON_LINKS, tt('ilVorige', 'Vorheriger Vorschlag'));
    const zaehler = el('span', 'il-zaehler');
    const nach = knopf('il-nav-knopf', ICON_RECHTS, tt('ilNaechste', 'Nächster Vorschlag'));
    const alleAb = el('button', 'il-alle il-alle-ab', tt('ilAlleAb', 'Alle ablehnen')); alleAb.type = 'button';
    const alleAn = el('button', 'il-alle il-alle-an', tt('ilAlleAn', 'Alle annehmen')); alleAn.type = 'button';
    nav.append(vor, zaehler, nach, el('span', 'il-luecke'), alleAb, alleAn);
    antwort.append(antwortText, nav);

    const zeile = el('div', 'il-zeile');
    const funke = el('span', 'il-funke'); funke.innerHTML = ICON_FUNKE;
    const feld = el('textarea', 'il-feld');
    feld.rows = 1;
    feld.maxLength = MAX_BITTE;
    feld.placeholder = tt('ilPlatzhalter', 'Was soll Iris auf dieser Seite tun?');
    feld.setAttribute('aria-label', feld.placeholder);
    const seite = el('span', 'il-seite', tt('ilDieseSeite', 'Diese Seite'));
    const senden = knopf('il-senden', ICON_SENDEN, tt('ilSenden', 'Senden'));
    const zu = knopf('il-zu', ICON_ZU, tt('ilZu', 'Schließen'));
    zeile.append(funke, feld, seite, senden, zu);

    const ideen = el('div', 'il-ideen');
    for (const [k, ersatz, kt, textErsatz] of IDEEN) {
      const b = el('button', 'il-idee', tt(k, ersatz));
      b.type = 'button';
      b.addEventListener('click', () => { feld.value = tt(kt, textErsatz); passeFeldAn(); sende(); });
      ideen.appendChild(b);
    }

    wurzel.append(antwort, zeile, ideen);

    feld.addEventListener('input', passeFeldAn);
    feld.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sende(); }
      else if (e.key === 'Escape') { e.preventDefault(); schliesse(); }
    });
    senden.addEventListener('click', () => { if (_l.laeuft) halteAn(); else sende(); });
    zu.addEventListener('click', schliesse);
    vor.addEventListener('click', () => springe(-1));
    nach.addEventListener('click', () => springe(1));
    alleAn.addEventListener('click', alleAnnehmen);
    alleAb.addEventListener('click', alleAblehnen);
    // Tippen in der Leiste ist kein Kürzel der App (Strg+Z, Stiftwechsel …)
    wurzel.addEventListener('keydown', (e) => e.stopPropagation());

    const buehne = el('div', 'il-buehne');
    const marken = svgEl('svg', { class: 'il-marken' });
    buehne.appendChild(marken);

    document.body.append(buehne, wurzel);
    return { wurzel, antwort, antwortText, nav, vor, nach, zaehler, alleAn, alleAb, feld, seite, senden, zu, ideen, buehne, marken, laeuft: false };
  }

  function passeFeldAn() {
    if (!_l) return;
    _l.feld.style.height = 'auto';
    _l.feld.style.height = Math.min(140, _l.feld.scrollHeight) + 'px';
  }

  function oeffne() {
    const grund = hindernis();
    if (grund) { toast(grund, true); return; }
    if (window.MatheKiUi) { window.MatheKiUi.werkzeugAus(); window.MatheKiUi.schliesseKarte(); }
    if (!_l) _l = baueLeiste();
    if (!_s) _s = { pageId: null, verlauf: [], vorschlaege: [], fokus: -1 };
    _l.wurzel.hidden = false;
    _l.buehne.hidden = false;
    document.body.classList.add('il-offen');
    clearInterval(_uhr);
    _uhr = setInterval(zeichneAlles, 700);
    zeichneAlles();
    _l.feld.focus();
  }

  function schliesse() {
    if (!_l) return;
    halteAn();
    verwirfOffene();
    _s = null;
    _l.wurzel.hidden = true;
    _l.buehne.hidden = true;
    _l.antwort.hidden = true;
    _l.feld.value = '';
    passeFeldAn();
    document.body.classList.remove('il-offen');
    clearInterval(_uhr);
    _uhr = 0;
    markiereZiel(null);
  }

  const istOffen = () => !!(_l && !_l.wurzel.hidden);

  /* Die Seite, auf die sich die Bitte bezieht, bekommt einen feinen Rand –
     beim Rollen wandert er mit, solange noch nichts vorgeschlagen ist. */
  let _zielEl = null;
  function markiereZiel(pageEl) {
    if (_zielEl === pageEl) return;
    if (_zielEl) _zielEl.classList.remove('il-ziel');
    _zielEl = pageEl;
    if (pageEl) pageEl.classList.add('il-ziel');
  }

  // ── Senden ──────────────────────────────────────────────────────────
  function zeigeAntwort(inhalt, art) {
    _l.antwort.hidden = false;
    _l.antwort.classList.toggle('fehler', art === 'fehler');
    _l.antwort.classList.toggle('denkt', art === 'denkt');
    _l.antwortText.textContent = '';
    if (typeof inhalt === 'string') _l.antwortText.textContent = inhalt;
    else if (inhalt) _l.antwortText.appendChild(inhalt);
  }

  function laeuft(an) {
    _l.laeuft = an;
    _l.wurzel.classList.toggle('denkt', an && !ruhig());
    _l.senden.innerHTML = an ? ICON_STOPP : ICON_SENDEN;
    const titel = an ? tt('ilStopp', 'Anhalten') : tt('ilSenden', 'Senden');
    _l.senden.title = titel; _l.senden.setAttribute('aria-label', titel);
    _l.ideen.hidden = an || (_s && _s.vorschlaege.some(v => v.zustand === 'offen'));
    if (an) zeigeWelle(seiteEl(_s && _s.pageId)); else nimmWelleWeg();
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE WELLE, SOLANGE IRIS LIEST

     Zuerst lag ein drehender Regenbogen-Rand um die Seite – gewünscht am
     14. 11. 2026 stattdessen „wie beim Einkreisen, nur über die ganze
     Seite, von unten nach oben wie eine smoothe Welle". Ein weiches,
     welliges Band läuft über das Blatt und färbt dabei die Schrift ein,
     wie der Schimmer beim Einkreisen (ui/matheKi.js) die Striche.

   >>> Warum IN der Seite und nicht auf der Bühne <<<
     Die Schrift bekommt ihre Farbe über mix-blend-mode: „lighten" lässt
     helles Papier hell und gibt dunkler Schrift die Farbe des Bands
     (auf dunklem Papier umgekehrt „darken"). Mischen kann ein Element nur
     mit dem, was im selben Stapel unter ihm liegt – auf der Bühne, einer
     eigenen Ebene, sähe es nur Leere. Also liegt die Welle im .j-page,
     über Leinwand und Text, und rollt mit.

     Nahtlos: die Fläche ist doppelt so hoch wie die Seite und trägt das
     Band zweimal; sie wandert um genau eine Seitenhöhe nach oben, und das
     Bild danach ist dasselbe wie davor (css/irisLeiste.css).
     ══════════════════════════════════════════════════════════════════ */
  let _welle = null;
  function dunklesPapier(pageEl) {
    const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(papierFarbe(pageEl));
    if (!m) return false;
    return (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) / 255 < 0.45;
  }
  function zeigeWelle(pageEl) {
    nimmWelleWeg();
    if (!pageEl) return;
    /* Zwei Ebenen direkt im .j-page, OHNE gemeinsame Hülle: eine Hülle mit z-index wäre ein eigener
       Stapel, und „tinte" mischte sich nur mit ihr statt mit der Schrift – am 14. 11. so gesehen, die
       ganze Seite stand in kräftigen Farben. */
    const dunkel = dunklesPapier(pageEl) ? ' dunkel' : '';
    const teile = [el('div', 'il-welle il-welle-hauch' + dunkel), el('div', 'il-welle il-welle-tinte' + dunkel)];
    for (const w of teile) { w.setAttribute('aria-hidden', 'true'); pageEl.appendChild(w); }
    void pageEl.offsetWidth;            // erst stehen, dann einblenden
    for (const w of teile) w.classList.add('an');
    _welle = teile;
  }
  function nimmWelleWeg() {
    if (!_welle) return;
    const teile = _welle;
    _welle = null;
    for (const w of teile) w.classList.remove('an');
    setTimeout(() => teile.forEach(w => w.remove()), 450);
  }

  /* Eine Seite ohne alles – keine Striche, kein getippter Text, kein Blatt dahinter, keine Objekte:
     da gibt es nichts „anzusehen" (gemeldet am 14. 11. 2026), Iris denkt nur nach. */
  function leereSeite(pageId, bloecke) {
    const info = getPage(pageId);
    if (!info) return true;
    const p = info.page;
    if (bloecke.length || (p.objects?.length) || p.bgImg) return false;
    if (window.PdfSeiten && PdfSeiten.hat(p)) return false;
    return !strichListe(pageId).some(echterStrich);
  }

  function halteAn() {
    if (!_l || !_l.laeuft) return;
    _lauf++;
    laeuft(false);
    _l.antwort.hidden = true;
  }

  async function sende() {
    if (!_l || _l.laeuft) return;
    const bitte = _l.feld.value.trim().slice(0, MAX_BITTE);
    if (!bitte) { _l.feld.focus(); return; }
    const grund = hindernis();
    if (grund) { zeigeAntwort(grund, 'fehler'); return; }
    const pageEl = (_s.pageId && _s.vorschlaege.length && seiteEl(_s.pageId)) || zielSeite();
    if (!pageEl || !getPage(pageEl.dataset.pgid)) { zeigeAntwort(tt('ilKeineSeite', 'Öffne zuerst eine Seite.'), 'fehler'); return; }
    const pageId = pageEl.dataset.pgid;

    // Eine neue Bitte: was noch offen war, gilt als abgelehnt
    verwirfOffene();
    if (_s.pageId !== pageId) _s.verlauf = [];
    _s.pageId = pageId;
    _s.vorschlaege = [];
    _s.fokus = -1;
    markiereZiel(pageEl);

    const marke = ++_lauf;
    laeuft(true);
    let bloecke = [];
    try { bloecke = textBloecke(pageEl); } catch (err) { bloecke = []; }
    zeigeAntwort(leereSeite(pageId, bloecke) ? tt('ilDenktLeer', 'Iris denkt nach …') : tt('ilDenkt', 'Iris sieht sich die Seite an …'), 'denkt');

    let r;
    try {
      const bild = await baueBild(pageId, bloecke);
      if (marke !== _lauf) return;
      r = await schnittstelle().mathe(bild, {
        art: 'auftrag', bitte, sprache: sprache(),
        bloecke: bloecke.map(b => ({ id: b.id, text: b.text })),
        verlauf: _s.verlauf.slice(-6)
      });
    } catch (err) {
      console.warn('[Iris] Anfrage fehlgeschlagen:', err && err.message);
      r = { ok: false, art: 'netz' };
    }
    if (marke !== _lauf || !_s) return;
    laeuft(false);
    if (!r || !r.ok) { zeigeAntwort(fehlerText(r && r.art), 'fehler'); return; }

    _l.feld.value = '';
    passeFeldAn();
    const e = r.ergebnis || {};
    _s.verlauf.push({ bitte, antwort: String(e.antwort || '').slice(0, 1500) });
    const nachKennung = new Map(bloecke.map(b => [b.id, b]));
    let fehlend = Number(e.verworfen) || 0;
    _s.vorschlaege = [];
    for (const a of (Array.isArray(e.aenderungen) ? e.aenderungen : [])) {
      const v = vorschlag(a, pageId, nachKennung);
      if (v) _s.vorschlaege.push(v); else fehlend++;
    }
    _s.fehlend = fehlend;
    _s.antwort = String(e.antwort || '');
    _s.fokus = _s.vorschlaege.length ? 0 : -1;
    zeigeStand();
    zeichneAlles();
    if (_s.fokus >= 0) zeigeFokus(true);
  }

  /** Ein Vorschlag der Antwort, wie ihn die Oberfläche braucht – oder null, wenn er nicht zur Seite passt */
  function vorschlag(a, pageId, nachKennung) {
    const m = mass(pageId);
    const box = a.box ? { x0: a.box.x0 / 1000 * m.w, x1: a.box.x1 / 1000 * m.w, y0: a.box.y0 / 1000 * m.h, y1: a.box.y1 / 1000 * m.h } : null;
    const v = { art: a.art, grund: String(a.grund || ''), neu: String(a.neu || ''), zustand: 'offen', els: null };
    if (a.art === 'ersetzen') {
      const b = nachKennung.get(a.block);
      if (!b) return null;
      Object.assign(v, { alt: String(a.alt || ''), blockText: b.text, blockIndex: b.index });
      const ed = editorVon(seiteEl(pageId));
      if (!ed || !findeStelle(ed.view, v)) return null;
      return v;
    }
    if (!box) return null;
    v.box = box;
    if (a.art === 'markierung') v.marke = a.marke;
    return v;
  }

  // ── Stand in der Leiste ─────────────────────────────────────────────
  function offene() { return _s ? _s.vorschlaege.filter(v => v.zustand === 'offen') : []; }

  function zeigeStand() {
    if (!_l || !_s) return;
    const alle = _s.vorschlaege;
    const offen = offene();
    const box = el('div', 'il-antwort-inhalt');
    if (_s.antwort) box.appendChild(window.MatheKiUi && MatheKiUi.formatiert ? MatheKiUi.formatiert(_s.antwort) : el('p', '', _s.antwort));
    if (alle.length && !offen.length) {
      const an = alle.filter(v => v.zustand === 'an').length;
      const ab = alle.length - an;
      box.appendChild(el('p', 'il-fertig', tt('ilFertig', 'Erledigt: {an} übernommen, {ab} abgelehnt.').replace('{an}', String(an)).replace('{ab}', String(ab))));
    }
    if (_s.fehlend) box.appendChild(el('p', 'il-hinweis', tt('ilVerworfen', '{n} Vorschläge passten nicht zur Seite und fehlen.').replace('{n}', String(_s.fehlend))));
    zeigeAntwort(box, '');
    _l.nav.hidden = !offen.length;
    _l.ideen.hidden = !!offen.length;
    if (offen.length) {
      const nr = Math.max(0, offen.indexOf(_s.vorschlaege[_s.fokus]));
      _l.zaehler.textContent = tt('ilVon', '{n} von {m}').replace('{n}', String(nr + 1)).replace('{m}', String(offen.length));
      _l.vor.disabled = _l.nach.disabled = offen.length < 2;
    }
  }

  function springe(richtung) {
    const offen = offene();
    if (!offen.length) return;
    const jetzt = offen.indexOf(_s.vorschlaege[_s.fokus]);
    const neu = offen[(Math.max(0, jetzt) + richtung + offen.length) % offen.length];
    _s.fokus = _s.vorschlaege.indexOf(neu);
    zeigeStand();
    zeichneAlles();
    zeigeFokus(true);
  }

  function naechsterOffener() {
    const offen = offene();
    if (!offen.length) { _s.fokus = -1; return; }
    // Der nächste NACH dem eben erledigten, sonst der erste
    const danach = _s.vorschlaege.findIndex((v, i) => i > _s.fokus && v.zustand === 'offen');
    _s.fokus = danach >= 0 ? danach : _s.vorschlaege.indexOf(offen[0]);
  }

  /* ══════════════════════════════════════════════════════════════════
     ANNEHMEN UND ABLEHNEN
     ══════════════════════════════════════════════════════════════════ */
  function annehmen(v, imSchritt) {
    const pageEl = seiteEl(_s.pageId);
    const info = getPage(_s.pageId);
    const ed = editorVon(pageEl);
    if (!pageEl || !info || !ed) return false;
    const view = ed.view, schema = view.state.schema, N = schema.nodes;

    let tr = null, weg = new Set(), dazu = [];
    if (v.art === 'ersetzen') {
      const st = findeStelle(view, v);
      if (!st) return false;
      const n = view.state.doc.nodeAt(st.from);
      const marks = n?.isText ? n.marks : view.state.doc.resolve(st.from).marks();
      tr = view.state.tr.replaceWith(st.from, st.to, inlineAus(schema, v.neu, marks));
    } else if (v.art === 'einfuegen' || v.art === 'handschrift') {
      let k = v.box;
      if (v.art === 'handschrift') {
        const striche = stricheIn(_s.pageId, v.box);
        weg = new Set(striche);
        k = rahmenVon(striche) || v.box;
      }
      const lage = kastenLage(pageEl, _s.pageId, k);
      if (!lage) return false;
      const kasten = N.kasten.createAndFill(lage, bloeckeAus(schema, v.neu));
      if (!kasten) return false;
      tr = view.state.tr.insert(kastenStelle(view.state.doc, N, lage.links, lage.oben), kasten);
    } else if (v.art === 'markierung') {
      const mk = markenStriche(_s.pageId, v.marke, v.box);
      dazu = mk.striche;
      if (v.neu) {
        const lage = kastenLage(pageEl, _s.pageId, { x0: mk.notizX, y0: v.box.y0, x1: mk.notizX + 10, y1: v.box.y1 });
        const kasten = lage && N.kasten.createAndFill(lage, [N.paragraph.create(null, inlineAus(schema, v.neu))]);
        if (kasten) tr = view.state.tr.insert(kastenStelle(view.state.doc, N, lage.links, lage.oben), kasten);
      }
    } else return false;

    if (!imSchritt && typeof pushPageHistory === 'function') pushPageHistory(info.page);
    if (tr) {
      // Den Sicherungspunkt hat diese Datei gesetzt (siehe oben) – der Editor soll keinen zweiten anlegen
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
    }
    if (weg.size || dazu.length) setzeStriche(_s.pageId, weg, dazu);
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
    return true;
  }

  function nimmAn(v) {
    if (!_s || v.zustand !== 'offen') return;
    if (annehmen(v, false)) v.zustand = 'an';
    else { v.zustand = 'weg'; toast(tt('ilVeraltet', 'Diese Stelle hat sich inzwischen geändert – der Vorschlag passt nicht mehr.'), true); }
    naechsterOffener();
    zeigeStand();
    zeichneAlles();
    zeigeFokus(true);
  }

  function lehneAb(v) {
    if (!_s || v.zustand !== 'offen') return;
    v.zustand = 'ab';
    naechsterOffener();
    zeigeStand();
    zeichneAlles();
    zeigeFokus(true);
  }

  /* „Alle annehmen" ist EIN Schritt im Verlauf: ein Sicherungspunkt vorher,
     dann jeder Vorschlag ohne eigenen. Ein Strg+Z nimmt alles zurück. */
  function alleAnnehmen() {
    const offen = offene();
    if (!offen.length) return;
    const info = getPage(_s.pageId);
    if (info && typeof pushPageHistory === 'function') pushPageHistory(info.page);
    let veraltet = 0;
    for (const v of offen) {
      if (annehmen(v, true)) v.zustand = 'an';
      else { v.zustand = 'weg'; veraltet++; }
    }
    if (veraltet) toast(tt('ilVeraltet', 'Diese Stelle hat sich inzwischen geändert – der Vorschlag passt nicht mehr.'), true);
    _s.fokus = -1;
    zeigeStand();
    zeichneAlles();
  }

  function alleAblehnen() {
    for (const v of offene()) v.zustand = 'ab';
    _s.fokus = -1;
    zeigeStand();
    zeichneAlles();
  }

  /** Was noch offen ist, verschwindet ohne Folgen – beim Schliessen und bei einer neuen Bitte */
  function verwirfOffene() {
    if (!_s) return;
    for (const v of _s.vorschlaege) if (v.zustand === 'offen') v.zustand = 'ab';
    zeichneAlles();
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE VORSCHAU

     Liegt in einer festen Bühne über dem Rollbereich und wird neu gestellt,
     wenn sich etwas bewegt (rollen, zoomen, tippen) – und sicherheitshalber
     alle 0,7 s. In der Seite selbst stünde sie mit im Zoom: die Knöpfe
     wären bei kleiner Ansicht winzig. Die Bühne schneidet ab, was aus dem
     Rollbereich ragt, damit nichts über der Werkzeugleiste schwebt.
     ══════════════════════════════════════════════════════════════════ */
  let _bild = 0;
  function zeichneBald() {
    if (_bild || !istOffen()) return;
    _bild = requestAnimationFrame(() => { _bild = 0; zeichneAlles(); });
  }

  function stelleBuehne() {
    const sc = document.getElementById('pg-scroll');
    const r = (sc || document.body).getBoundingClientRect();
    const b = _l.buehne;
    b.style.left = r.left + 'px'; b.style.top = r.top + 'px';
    b.style.width = r.width + 'px'; b.style.height = r.height + 'px';
    _l.marken.setAttribute('width', String(Math.max(1, r.width)));
    _l.marken.setAttribute('height', String(Math.max(1, r.height)));
    // Die Leiste mittig über den Seiten – und über einer Werkzeugleiste, die unten steht
    const w = _l.wurzel;
    w.style.left = (r.left + r.width / 2) + 'px';
    const dock = document.getElementById('toolbar');
    let unten = 18;
    if (dock?.offsetHeight) {
      const d = dock.getBoundingClientRect();
      if (d.top > window.innerHeight / 2 && d.width > d.height) unten = Math.max(unten, window.innerHeight - d.top + 12);
    }
    w.style.bottom = unten + 'px';
    return r;
  }

  function zeichneAlles() {
    if (!_l || !_s || !istOffen()) return;
    const b = stelleBuehne();
    // Noch nichts gefragt: der Rand folgt der Seite, die man gerade sieht
    if (!_s.vorschlaege.length && !_l.laeuft) {
      markiereZiel(zielSeite());
    }
    const pageEl = _s.pageId ? seiteEl(_s.pageId) : null;
    if (_s.vorschlaege.length && (!pageEl || !pageEl.isConnected)) {
      // Heft gewechselt oder Seite weg: die Vorschläge gehören zu nichts mehr
      for (const v of _s.vorschlaege) if (v.zustand === 'offen') v.zustand = 'weg';
      _s.fokus = -1;
      zeigeStand();
    }
    _l.marken.textContent = '';
    _s.vorschlaege.forEach((v, i) => zeichne(v, i === _s.fokus, b));
  }

  function rechteckIn(b, r, el) {
    el.style.left = (r.left - b.left) + 'px';
    el.style.top = (r.top - b.top) + 'px';
    el.style.width = Math.max(2, r.right - r.left) + 'px';
    el.style.height = Math.max(2, r.bottom - r.top) + 'px';
  }

  function entferne(v) {
    if (!v.els) return;
    for (const e of v.els.alle) e.remove();
    v.els = null;
  }

  function zeichne(v, fokus, b) {
    if (v.zustand !== 'offen') { entferne(v); return; }
    if (!v.els) v.els = { alle: [], flecken: [], geist: null, karte: null };
    const pageEl = seiteEl(_s.pageId);
    if (!pageEl) { entferne(v); return; }
    let anker = null;      // Bildschirmrechteck, unter dem die Karte steht

    if (v.art === 'ersetzen') {
      const ed = editorVon(pageEl);
      const st = ed && findeStelle(ed.view, v);
      if (!st) { v.zustand = 'weg'; entferne(v); zeigeStand(); return; }
      let rects = [];
      try {
        const a = ed.view.domAtPos(st.from), z = ed.view.domAtPos(st.to);
        const rg = document.createRange();
        rg.setStart(a.node, a.offset); rg.setEnd(z.node, z.offset);
        rects = Array.from(rg.getClientRects()).filter(r => r.width > 0.5);
      } catch (e) { rects = []; }
      while (v.els.flecken.length > rects.length) { const f = v.els.flecken.pop(); f.remove(); v.els.alle.splice(v.els.alle.indexOf(f), 1); }
      while (v.els.flecken.length < rects.length) {
        const f = el('div', 'il-alt');
        f.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); waehleVorschlag(v); });
        _l.buehne.appendChild(f);
        v.els.flecken.push(f); v.els.alle.push(f);
      }
      rects.forEach((r, i) => { rechteckIn(b, r, v.els.flecken[i]); v.els.flecken[i].classList.toggle('fokus', fokus); });
      if (rects.length) anker = { left: rects[0].left, right: rects[rects.length - 1].right, top: rects[0].top, bottom: rects[rects.length - 1].bottom };
    } else if (v.art === 'einfuegen' || v.art === 'handschrift') {
      let k = v.box;
      if (v.art === 'handschrift') { const rs = rahmenVon(stricheIn(_s.pageId, v.box)); if (rs) k = { x0: rs.x0 - 4, y0: rs.y0 - 4, x1: rs.x1 + 4, y1: rs.y1 + 4 }; }
      const r = aufSchirm(_s.pageId, k);
      if (!r) { entferne(v); return; }
      if (!v.els.geist) {
        const g = el('div', 'il-geist il-geist-' + v.art);
        const innen = el('div', 'il-geist-text');
        innen.appendChild(window.MatheKiUi && MatheKiUi.formatiert ? MatheKiUi.formatiert(v.neu) : el('p', '', v.neu));
        g.appendChild(innen);
        g.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); waehleVorschlag(v); });
        _l.buehne.appendChild(g);
        v.els.geist = g; v.els.alle.push(g);
      }
      const g = v.els.geist;
      // Neuer Text braucht Platz: mindestens so breit, dass ein paar Wörter auf eine Zeile passen
      const breit = Math.max(r.right - r.left, 180 * r.fx);
      rechteckIn(b, { left: r.left, top: r.top, right: r.left + breit, bottom: r.bottom }, g);
      g.style.height = 'auto';
      g.style.minHeight = Math.max(2, r.bottom - r.top) + 'px';
      const td = textFeld(pageEl);
      const grund = td ? parseFloat(getComputedStyle(td).fontSize) || 16 : 16;
      g.style.fontSize = (grund * r.fx) + 'px';
      if (td) g.style.color = getComputedStyle(td).color;
      if (v.art === 'handschrift') g.style.setProperty('--il-papier', papierFarbe(pageEl));
      g.classList.toggle('fokus', fokus);
      const gr = g.getBoundingClientRect();
      anker = { left: gr.left, right: gr.right, top: gr.top, bottom: gr.bottom };
    } else if (v.art === 'markierung') {
      const mk = markenStriche(_s.pageId, v.marke, v.box);
      for (const s of mk.striche) {
        const pts = s.path.map(p => punktAufSchirm(_s.pageId, p)).filter(Boolean);
        if (pts.length < 2) continue;
        svgEl('path', {
          d: 'M' + pts.map(p => (p.x - b.left).toFixed(1) + ' ' + (p.y - b.top).toFixed(1)).join(' L'),
          class: 'il-marke' + (fokus ? ' fokus' : ''), stroke: FARBE[v.marke]
        }, _l.marken);
      }
      const r = aufSchirm(_s.pageId, v.box);
      if (r) {
        if (!v.els.flecken.length) {
          const f = el('div', 'il-ziel-flaeche');
          f.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); waehleVorschlag(v); });
          _l.buehne.appendChild(f);
          v.els.flecken.push(f); v.els.alle.push(f);
        }
        rechteckIn(b, r, v.els.flecken[0]);
        v.els.flecken[0].classList.toggle('fokus', fokus);
        anker = r;
      }
    }

    // Die Karte mit Annehmen/Ablehnen steht nur am gewählten Vorschlag
    if (fokus && anker) {
      if (!v.els.karte) { v.els.karte = baueKarte(v); _l.buehne.appendChild(v.els.karte); v.els.alle.push(v.els.karte); }
      const k = v.els.karte;
      const kb = k.offsetWidth || 260, kh = k.offsetHeight || 80;
      let x = anker.left - b.left, y = anker.bottom - b.top + 8;
      if (y + kh > b.height - 8 && anker.top - b.top - kh - 8 > 8) y = anker.top - b.top - kh - 8;
      x = Math.max(8, Math.min(b.width - kb - 8, x));
      k.style.left = x + 'px'; k.style.top = y + 'px';
    } else if (v.els.karte) {
      v.els.karte.remove();
      v.els.alle.splice(v.els.alle.indexOf(v.els.karte), 1);
      v.els.karte = null;
    }
  }

  function papierFarbe(pageEl) {
    const f = getComputedStyle(pageEl).backgroundColor;
    return f && f !== 'rgba(0, 0, 0, 0)' && f !== 'transparent' ? f : '#ffffff';
  }

  function waehleVorschlag(v) {
    const i = _s.vorschlaege.indexOf(v);
    if (i < 0 || i === _s.fokus) return;
    _s.fokus = i;
    zeigeStand();
    zeichneAlles();
  }

  const ART_NAME = {
    ersetzen: ['ilArt_ersetzen', 'Text ändern'], einfuegen: ['ilArt_einfuegen', 'Text einfügen'],
    handschrift: ['ilArt_handschrift', 'Handschrift → Text'], markierung: ['ilArt_markierung', 'Markierung']
  };

  function baueKarte(v) {
    const k = el('div', 'il-karte');
    k.addEventListener('pointerdown', (e) => e.stopPropagation());
    const kopf = el('div', 'il-karte-kopf');
    const funke = el('span', 'il-funke'); funke.innerHTML = ICON_FUNKE;
    kopf.append(funke, el('span', 'il-karte-art', tt(ART_NAME[v.art][0], ART_NAME[v.art][1])));
    k.appendChild(kopf);
    if (v.art === 'ersetzen') {
      const diff = el('div', 'il-diff');
      const alt = el('del', 'il-diff-alt', v.alt);
      const neu = el('ins', 'il-diff-neu');
      if (window.MatheKiUi && MatheKiUi.fuelleZeile) MatheKiUi.fuelleZeile(neu, v.neu); else neu.textContent = v.neu;
      if (!v.neu) neu.textContent = '∅';
      diff.append(alt, el('span', 'il-diff-pfeil', '→'), neu);
      k.appendChild(diff);
    }
    if (v.grund) k.appendChild(el('div', 'il-karte-grund', v.grund));
    const knoepfe = el('div', 'il-karte-knoepfe');
    const ab = el('button', 'il-karte-ab', tt('ilAblehnen', 'Ablehnen')); ab.type = 'button';
    const an = el('button', 'il-karte-an'); an.type = 'button';
    const ja = el('span', 'il-ja'); ja.innerHTML = ICON_JA;
    an.append(ja, document.createTextNode(tt('ilAnnehmen', 'Annehmen')));
    ab.addEventListener('click', () => lehneAb(v));
    an.addEventListener('click', () => nimmAn(v));
    knoepfe.append(ab, an);
    k.appendChild(knoepfe);
    return k;
  }

  /** Den gewählten Vorschlag in den Blick rollen, wenn er draussen liegt */
  function zeigeFokus(rollen) {
    if (!rollen || !_s || _s.fokus < 0) return;
    const v = _s.vorschlaege[_s.fokus];
    const sc = document.getElementById('pg-scroll');
    if (!v || !v.els || !sc) return;
    const ziel = v.els.geist || v.els.flecken[0];
    if (!ziel) return;
    const r = ziel.getBoundingClientRect(), s = sc.getBoundingClientRect();
    const frei = s.height - 220;      // unten liegt die Leiste
    if (r.top >= s.top + 40 && r.bottom <= s.top + frei) return;
    sc.scrollBy({ top: r.top - s.top - Math.max(60, frei / 3), behavior: ruhig() ? 'auto' : 'smooth' });
  }

  // ── Bewegung, Einstellungen ─────────────────────────────────────────
  document.addEventListener('scroll', zeichneBald, true);
  window.addEventListener('resize', zeichneBald, { passive: true });
  document.addEventListener('input', (e) => { if (e.target?.closest && e.target.closest('.j-text')) zeichneBald(); }, true);
  document.addEventListener('keydown', (e) => {
    if (!istOffen() || e.key !== 'Escape' || e.defaultPrevented) return;
    // Esc im Heft schliesst die Leiste nur, wenn gerade kein Fenster darüber offen ist
    if (document.querySelector('.overlay[open]')) return;
    schliesse();
  });

  function einstellungGeaendert() {
    if (istOffen() && (fragenAus() || !aktiv())) schliesse();
  }
  if (typeof Settings !== 'undefined' && Settings && typeof Settings.onChange === 'function') Settings.onChange(einstellungGeaendert);

  window.IrisLeiste = {
    waehle, oeffne, schliesse, sende, istOffen,
    // Für die Prüfstände
    _zustand: () => _s, _annehmen: (i) => _s && _s.vorschlaege[i] && nimmAn(_s.vorschlaege[i]), _ablehnen: (i) => _s && _s.vorschlaege[i] && lehneAb(_s.vorschlaege[i]),
    _alleAnnehmen: alleAnnehmen, blockText, findeStelle, textBloecke
  };
})();
