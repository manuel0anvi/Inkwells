'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DAS ERKANNTE BLATT NEBEN DER SEITE

   Kein Fenster: neben der Seite, die schon dasteht, steht ein zweites Blatt
   eine Kopie der Seite, in der die Handschrift als Druckschrift steht: der Text,
   der schon getippt dasteht, die Bilder, Formen und nicht gelesenen Zeichnungen
   und dazwischen, was aus der Handschrift erkannt wurde – alles untereinander, in
   der Reihenfolge, in der man die Seite liest. Kein Original darin, keine Ausschnitte,
   keine Hinweise. Oben auf dem Blatt gibt es genau einen Knopf: Bearbeiten.

   >>> Wie es neben die Seite kommt <<<
   Das Blatt ist ein Geschwister der Seite in #pages-wrap und wird direkt hinter
   sie gesetzt. Sobald irgendwo ein Blatt steht, bekommt #pages-wrap die Klasse
   `hs-doppelt` (css/modals.css) und legt sich als Raster aus zwei Spalten:
   die Seiten in der ersten, die Blätter in der zweiten, jedes in der Zeile
   seiner Seite. Die Seiten selbst werden nicht angefasst – nichts, was Seiten
   sucht, zählt oder sortiert, sieht das Blatt (es ist kein `.j-page`).
   Der Zoom rechnet die doppelte Breite mit (breitesteSeite in core/zoom.js).

   Baut jemand die Seiten neu auf (anderes Heft, Neuladen), räumt ein
   MutationObserver nach: Blätter, deren Seite da ist, kommen wieder.

   Bearbeitet wird der ganze Text als EIN Feld; Leerzeilen trennen die
   Abschnitte. Das Original des Modells bleibt zum Zurückholen
   (HandschriftSeite.korrigiereSeite). Hier geht nichts an einen Anbieter.

   Was angezeigt wird, kommt aus einem Modell und ist Daten: es geht nur als
   Text in die Oberfläche (Formeln über HandschriftSeite.formelElement).
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const H = () => window.HandschriftSeite;
  const wrap = () => E('pages-wrap');

  const _offen = new Set();           // Kennungen der Seiten, neben denen ein Blatt steht
  const _eintraege = new Map();       // pgId -> zuletzt geladener Eintrag

  const seitenElement = (pgId) => {
    const w = wrap();
    return w?.querySelector ? w.querySelector('[data-pgid="' + String(pgId).replace(/"/g, '') + '"]') : null;
  };
  const blattElement = (pgId) => {
    const w = wrap();
    return w?.querySelector ? w.querySelector('.hs-blatt[data-hs-pgid="' + String(pgId).replace(/"/g, '') + '"]') : null;
  };

  /** Der Text des Blatts: die Abschnitte untereinander, durch Leerzeilen getrennt. */
  function textVon(eintrag) {
    return ((eintrag && eintrag.zeilen) || []).map(z => String(z.text || '')).join('\n\n');
  }

  function seiteMit(pgId) {
    const nb = typeof getNb === 'function' ? getNb() : null;
    return nb?.pages ? nb.pages.find(p => p.id === pgId) || null : null;
  }

  // ── Was auf das Blatt kommt ─────────────────────────────────────────
  /* Das Blatt ist eine Kopie der Seite, in der die Handschrift als Druckschrift steht:
     der Text, der schon getippt dasteht, die Bilder und Formen, die Zeichnungen (die nicht
     gelesen wurden, also als Bild) und dazwischen, was aus der Handschrift erkannt wurde.
     Alles in EINER Spalte untereinander, in der Reihenfolge, in der man die Seite liest –
     jedes Stück nach seiner Höhe auf der Seite eingeordnet. */
  const OBEN = 64;                    // so weit unten beginnt der Text auf der Seite (css/pages.css, .j-text)
  const LINKS = 72;                   // und so weit rechts

  const ladeBild = (src) => new Promise((ok, nein) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => nein(new Error('Bild nicht lesbar'));
    img.src = src;
  });

  /**
   * Ein Objekt der Seite (Bild, Form, Formel, Code, Datei) als ruhiges Stück im Fluss. Es verschwindet nie still:
   * lässt es sich nicht darstellen, steht sein Name da.
   * `ueber`: Striche, die auf dem Bild liegen (Pfeile, Kreise, Anstreichungen) – das Bild wird dann samt ihnen gezeichnet.
   */
  function objektElement(o, ueber) {
    if (!o) return null;
    const aussen = document.createElement('div');
    aussen.className = 'hs-blatt-objekt';
    const body = document.createElement('div');
    body.className = 'obj-body';
    body.dataset.kind = o.kind || 'datei';
    const platzhalter = (text) => {
      aussen.style.height = 'auto';
      body.className = 'obj-body hs-blatt-datei';
      body.textContent = '📎 ' + text;
    };
    if (Number.isFinite(o.w) && Number.isFinite(o.h) && o.w > 0 && o.h > 0) {
      // Breite wie auf der Seite, Höhe über das Seitenverhältnis: in einer schmalen Spalte schrumpft das Objekt ohne Verzerrung mit
      aussen.style.width = Math.round(o.w) + 'px';
      aussen.style.aspectRatio = Math.round(o.w) + ' / ' + Math.round(o.h);
    }
    if (o.rot) aussen.style.transform = 'rotate(' + Number(o.rot) + 'deg)';
    try {
      if (o.kind === 'image' && ueber?.length && Number.isFinite(o.w) && Number.isFinite(o.h)) {
        // Bild und Striche in EINER Fläche, wie auf der Seite: das Bild eingepasst (contain), die Striche in Seitenmassen
        const c = document.createElement('canvas');
        const mass = 2;
        c.width = Math.max(8, Math.ceil(o.w * mass));
        c.height = Math.max(8, Math.ceil(o.h * mass));
        c.style.width = '100%';
        c.style.height = '100%';
        c.className = 'hs-blatt-bildmitstrichen';
        body.appendChild(c);
        ladeBild(o.src).then((img) => {
          const ctx = c.getContext('2d');
          ctx.scale(mass, mass);
          const bw = img.naturalWidth || img.width, bh = img.naturalHeight || img.height;
          const f = Math.min(o.w / bw, o.h / bh);
          ctx.drawImage(img, (o.w - bw * f) / 2, (o.h - bh * f) / 2, bw * f, bh * f);
          ctx.translate(-o.x, -(Number(o.y) || 0));
          for (const s of ueber) drawStroke(ctx, { ...s, color: H().lesbar(s.color), alpha: 1 });
        }).catch((err) => console.warn('[Handschrift] Bild mit Strichen nicht gezeichnet:', err && err.message));
      } else if (o.kind === 'image' && o.src) {
        const img = document.createElement('img');
        img.src = o.src;
        img.draggable = false;
        body.appendChild(img);
      } else if (o.kind === 'shape' && typeof renderShapeBody === 'function') {
        body.innerHTML = renderShapeBody(o);
        // Die Handschrift in der Form (eine umrahmte Formel) liegt darüber, in Seitenmassen
        if (ueber?.length && Number.isFinite(o.w) && Number.isFinite(o.h)) {
          const c = document.createElement('canvas');
          const mass = 2;
          c.width = Math.max(8, Math.ceil(o.w * mass));
          c.height = Math.max(8, Math.ceil(o.h * mass));
          c.className = 'hs-blatt-forminhalt';
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.scale(mass, mass);
            ctx.translate(-o.x, -(Number(o.y) || 0));
            for (const s of ueber) drawStroke(ctx, { ...s, color: H().lesbar(s.color), alpha: 1 });
          }
          body.appendChild(c);
        }
      }
      else if (o.kind === 'formula' && typeof renderFormulaBody === 'function') body.innerHTML = renderFormulaBody(o);
      else if (o.kind === 'code' && typeof renderCodeBody === 'function') body.innerHTML = renderCodeBody(o);
      else platzhalter(String(o.name || o.kind || 'Datei'));        // eine angehängte Datei, oder etwas, das sich nicht zeichnen lässt
    } catch (err) {
      console.warn('[Handschrift] Objekt nicht gezeichnet:', err && err.message);
      platzhalter(String(o.name || o.kind || 'Objekt'));
    }
    aussen.appendChild(body);
    return aussen;
  }

  /** Striche als Bild: eine Zeichnung, ein Rest, eine noch nicht gelesene Handschrift. Der Plan sagt, WELCHE Striche. */
  function zeichnungElement(strichListe) {
    if (!strichListe || !strichListe.length) return null;
    const rand = 10;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of strichListe) {
      const e = HandschriftBlattPlan.ausdehnung(s);
      if (!e) continue;
      x0 = Math.min(x0, e.x0); y0 = Math.min(y0, e.y0); x1 = Math.max(x1, e.x1); y1 = Math.max(y1, e.y1);
    }
    if (!Number.isFinite(x0)) return null;
    const bw = (x1 - x0) + 2 * rand, bh = (y1 - y0) + 2 * rand;
    const mass = 2;
    const c = document.createElement('canvas');
    c.className = 'hs-blatt-zeichnung';
    c.width = Math.max(8, Math.ceil(bw * mass));
    c.height = Math.max(8, Math.ceil(bh * mass));
    c.style.width = Math.round(bw) + 'px';
    const ctx = c.getContext('2d');
    ctx.scale(mass, mass);
    ctx.translate(-(x0 - rand), -(y0 - rand));
    for (const s of strichListe) drawStroke(ctx, { ...s, color: H().lesbar(s.color), alpha: 1 });
    return c;
  }

  /**
   * Der bereits getippte Text der Seite, in Blöcken mit ihrer Höhe auf der Seite – so, wie er dasteht:
   * mit seinen Zeilenumbrüchen und Tabulatoren (white-space: pre-wrap) und in der Schrift, Grösse und Farbe, die die
   * Seite hat. Die Höhe ist die der ersten Textzeile, nicht des Kastens: ein frei gesetzter Absatz kann mit
   * Leerzeilen beginnen.
   * @returns {Array<{id:string, y:number, el:Element}>}
   */
  function getippteBloecke(page) {
    const aus = [];
    if (!page || !page.textContent || typeof sanitizePageHtml !== 'function') return aus;
    const roh = document.createElement('div');
    roh.innerHTML = sanitizePageHtml(page.textContent);            // fremder Seitentext geht immer durch die Bereinigung
    // Die Höhen kommen vom lebenden Text auf der Seite, solange er da ist; sonst steht das Getippte oben
    const seite = seitenElement(page.id);
    const live = seite?.querySelector ? seite.querySelector('.j-text') : null;
    const lebendig = live?.children && live.children.length === roh.children.length ? Array.from(live.children) : null;
    const stil = live?.style ? ['fontFamily', 'fontSize', 'color'].map(k => [k, live.style[k]]).filter(([, v]) => v) : [];
    // Wie weit die Seite gezoomt ist: Rechtecke kommen in Bildschirmpunkten, die Seite rechnet in Seiteneinheiten
    const liveRect = live && typeof live.getBoundingClientRect === 'function' ? live.getBoundingClientRect() : null;
    const mass = liveRect && live.offsetHeight ? (liveRect.height / live.offsetHeight) || 1 : 1;
    const ersteZeileY = (el) => {
      try {
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          const i = n.nodeValue.search(/\S/);
          if (i < 0) continue;
          const r = document.createRange();
          r.setStart(n, i); r.setEnd(n, i + 1);
          const q = r.getBoundingClientRect();
          if (q?.height) return OBEN + (q.top - liveRect.top) / mass;
        }
      } catch (err) { /* ohne Messung gilt die Oberkante des Kastens */ }
      return null;
    };
    Array.from(roh.children).forEach((k, i) => {
      const leer = !(k.textContent || '').trim() && !(k.querySelector && k.querySelector('img,table,svg'));
      if (leer) return;
      /* Die unsichtbare Textebene einer importierten PDF-Seite (j-folie): sie liegt nur für die Suche über dem Bild.
         Ihr Text steht auf dem Blatt schon als gedruckter Text des PDFs – ein zweites Mal wäre er doppelt. */
      if (k.classList?.contains('j-folie')) return;
      const wrap = document.createElement('div');
      wrap.className = 'j-text hs-blatt-getippt';
      for (const [name, wert] of stil) wrap.style[name] = wert;
      const kopie = k.cloneNode(true);
      // Leerzeilen am Anfang sind Abstand auf der Seite, kein Inhalt
      const erste = (() => { const w = document.createTreeWalker ? document.createTreeWalker(kopie, NodeFilter.SHOW_TEXT) : null; let n; while (w && (n = w.nextNode())) if (n.nodeValue.trim()) return n; return null; })();
      if (erste) erste.nodeValue = erste.nodeValue.replace(/^[\s ]+/, '');
      wrap.appendChild(kopie);
      const y = lebendig && liveRect ? ersteZeileY(lebendig[i]) : null;
      const oben = lebendig ? (y != null ? y : OBEN + (lebendig[i].offsetTop || 0)) : -1e6 + i;
      // Wo der Block auf der Seite steht (Seiteneinheiten) – damit der Plan erkennt, was NEBEN etwas anderem steht
      const kasten = lebendig?.[i].offsetWidth
        ? { x0: LINKS + (lebendig[i].offsetLeft || 0), x1: LINKS + (lebendig[i].offsetLeft || 0) + lebendig[i].offsetWidth, y0: oben, y1: Math.max(oben + 1, OBEN + (lebendig[i].offsetTop || 0) + (lebendig[i].offsetHeight || 0)) }
        : null;
      aus.push({ id: 'g' + i, y: oben, el: wrap, kasten });
    });
    return aus;
  }

  /** Eine Abbildung einer PDF-Seite: ein Ausschnitt des gezeichneten Blatts. Das Bild wird nachgereicht. */
  function pdfAusschnittElement(block, ctx) {
    const b = block.bbox;
    if (!b || !(b.x1 > b.x0) || !(b.y1 > b.y0)) return null;
    const w = b.x1 - b.x0, h = b.y1 - b.y0, mass = 1.5;
    const c = document.createElement('canvas');
    c.className = 'hs-blatt-zeichnung';
    c.width = Math.max(8, Math.ceil(w * mass));
    c.height = Math.max(8, Math.ceil(h * mass));
    c.style.width = Math.round(w) + 'px';
    ctx.grund().then((g) => {
      if (!g) return;
      const f = (g.img.naturalWidth || g.img.width) / g.w;          // Bildpunkte je Seiteneinheit
      c.getContext('2d').drawImage(g.img, b.x0 * f, b.y0 * f, w * f, h * f, 0, 0, c.width, c.height);
    }).catch((err) => console.warn('[Handschrift] PDF-Abbildung nicht gezeichnet:', err && err.message));
    return c;
  }

  /**
   * Der Plan der Seite (core/handschriftBlattPlan.js) und die Elemente dazu. Dort steht, was auf das Blatt kommt, in
   * welcher Reihenfolge und warum; hier wird es nur gezeichnet.
   */
  function stuecke(page, eintrag, ctx) {
    const strokes = H().strichListe(page);
    const strich = new Map();
    strokes.forEach((s, i) => { if (s) strich.set(s.id || ('#' + i), s); });
    const getippt = getippteBloecke(page);
    const elementVon = new Map(getippt.map(g => [g.id, g.el]));
    const plan = HandschriftBlattPlan.plane({
      strokes, objects: (page && page.objects) || [], getippt: getippt.map(g => ({ id: g.id, y: g.y, kasten: g.kasten })),
      eintrag, schrift: ctx.schrift(), layout: ctx.layout(), seitenBreite: (page && page.w) || CFG.PAGE_W
    });
    const striche = (ids) => ids.map(id => strich.get(id)).filter(Boolean);
    const stueck = (it) => {
      if (it.art === 'abschnitt') return { z: it.zeile, umrahmt: !!it.umrahmt };
      if (it.art === 'getippt') return { el: elementVon.get(it.id) };
      // Eine Form, die zum Rahmen eines gelesenen Abschnitts wurde, steht als dieser Rahmen da (hs-umrahmt), nicht ein zweites Mal leer
      if (it.art === 'objekt' && it.alsRahmen) return {};
      if (it.art === 'objekt') return { el: objektElement(it.objekt, striche(it.ueber)) };
      if (it.art === 'bildtext') return { el: H().formelElement(it.text) };
      if (it.art === 'zeichnung' || it.art === 'rest') return { el: zeichnungElement(striche(it.strichIds)) };
      if (it.art === 'pdfbild') return { el: pdfAusschnittElement(it.block, ctx) };
      return {};
    };
    const aus = [];
    for (const it of plan.items) {
      if (it.art === 'reihe') {
        // Nebeneinander auf der Seite: eine Reihe. Im Dokument stehen die Spalten in Lesereihenfolge; die Anzeige ordnet sie nach der Lage.
        const spalten = it.spalten.map(s => ({ rang: s.rang, gewicht: s.gewicht, inhalt: stueck(s.item) })).filter(s => s.inhalt.z || s.inhalt.el);
        if (spalten.length > 1) aus.push({ reihe: spalten });
        else spalten.forEach(s => aus.push(s.inhalt));
      } else {
        aus.push(stueck(it));
      }
    }
    return aus.filter(x => x.z || x.el || x.reihe);
  }

  // ── Zeichnen ────────────────────────────────────────────────────────
  function ansicht(blatt, eintrag) {
    const el = H().el;
    schliesseAuswahl();
    blatt.textContent = '';
    const page = seiteMit(blatt.dataset.hsPgid);
    // Das Seitenbild für PDF-Abbildungen: einmal je Blatt gezeichnet, nicht für jede Abbildung neu, und nicht aufbewahrt
    let grund = null, schrift = null, layout = null;
    const ctx = {
      grund: () => (grund = grund || (window.PdfSeiten && page && (PdfSeiten.hat(page) || page.bgImg) ? PdfSeiten.grundBild(getNb(), page, 1.5) : Promise.resolve(null))),
      // Die Erkennung der Striche dieser Seite (Schrifthöhe, Tabellen- und Kastenrahmen, Zeichnungen) – einmal je Blatt gerechnet
      layout: () => (layout = layout || (window.HandschriftLayout && page && H().strichListe(page).length ? HandschriftLayout.analysiere(H().strichListe(page)) : { bloecke: [], schrift: 0 })),
      // Die Schrifthöhe dieser Seite: was länger ist als ein Buchstabe, ist ein Strich der Zeichnung
      schrift: () => (schrift = schrift || (ctx.layout().schrift || 20))
    };

    // Es gibt nur etwas zu bearbeiten, wenn Text erkannt wurde
    if ((eintrag.zeilen || []).length) {
      const kopf = el('div', 'hs-blatt-kopf');
      const bearbeiten = el('button', 'hs-blatt-knopf', t('hsBlattBearbeiten'));
      bearbeiten.addEventListener('click', () => bearbeite(blatt, eintrag));
      kopf.appendChild(bearbeiten);
      blatt.appendChild(kopf);
    }

    const text = el('div', 'hs-blatt-text');
    const beiKlick = (anker, hinweise) => oeffneAuswahl(blatt, eintrag, anker, hinweise);
    const inhalt = (s) => {
      if (!s.z) return s.el;
      const e = H().formelElement(s.z.text, hinweiseZu(eintrag, s.z), beiKlick);
      // Der Nutzer hat es eingekreist oder umrahmt: die Hervorhebung bleibt
      if (s.umrahmt) e.className += ' hs-umrahmt';
      return e;
    };
    for (const s of stuecke(page, eintrag, ctx)) {
      if (!s.reihe) { text.appendChild(inhalt(s)); continue; }
      const reihe = el('div', 'hs-blatt-reihe');
      for (const sp of s.reihe) {
        const spalte = el('div', 'hs-blatt-spalte');
        spalte.style.order = String(sp.rang);              // links/rechts nach der Seite; die Reihenfolge im Dokument bleibt die des Lesens
        spalte.style.flex = sp.gewicht + ' 1 0';
        spalte.appendChild(inhalt(sp.inhalt));
        reihe.appendChild(spalte);
      }
      text.appendChild(reihe);
    }
    blatt.appendChild(text);
  }

  // ── Hinweise: unterstrichen, anklickbar ─────────────────────────────
  /* Was die Prüfung, die KI oder die zweite Lesung gefunden hat, steht nicht als Zeile im Text,
     sondern als Unterstreichung an der Stelle. Ein Klick zeigt, was gemeint ist, und lässt wählen,
     was dort stehen soll (HandschriftSeite.waehleOption). Wer „so lassen" wählt, hat den Hinweis erledigt. */

  /** Die Hinweise eines Abschnitts, die unterstrichen werden: nicht erledigt, und nicht die bestätigende zweite Lesung. */
  function hinweiseZu(eintrag, z) {
    return (eintrag.hinweise || []).filter(h => h.zeileId === z.id && !h.erledigt && !(h.art === 'zweite' && h.stufe === 'hinweis'));
  }

  let _auswahl = null;                 // das gerade offene Auswahlfenster

  function schliesseAuswahl() {
    if (_auswahl?.remove) _auswahl.remove();
    _auswahl = null;
  }

  function oeffneAuswahl(blatt, eintrag, anker, hinweise) {
    const el = H().el;
    const dasselbe = _auswahl && (_auswahl.parentNode || _auswahl.parent) === anker;
    schliesseAuswahl();
    if (dasselbe) return;                // ein zweiter Klick auf dieselbe Stelle schliesst
    const pop = el('div', 'hs-pop');
    pop.addEventListener('click', (e) => { if (e?.stopPropagation) e.stopPropagation(); });
    const pgId = blatt.dataset.hsPgid;

    const waehle = async (h, option) => {
      const seite = seiteMit(pgId);
      const r = seite ? await H().waehleOption(eintrag, seite, h, option) : { ok: false };
      if (!r.ok) toast(t('hsBlattNichtGespeichert'), true);
      schliesseAuswahl();
    };

    for (const h of hinweise) {
      const kasten = el('div', 'hs-pop-hinweis');
      kasten.appendChild(el('div', 'hs-pop-text', '⚠ ' + HandschriftFormel.alsText(h.text)));
      if ((h.optionen || []).length) {
        kasten.appendChild(el('div', 'hs-pop-kopf', t(h.stelle ? 'hsPopErsetzen' : 'hsPopAbschnittErsetzen')));
        for (const o of h.optionen) {
          // „∅" heisst Entfernen; bei einem fehlenden Stück zeigt der Knopf nur, was hinzukommt, nicht den ganzen Abschnitt
          const text = o === '∅' ? t('hsPopEntfernen') : h.ergaenzung ? t('hsPopErgaenzen') + ' „' + (h.ergaenzung.length > 140 ? h.ergaenzung.slice(0, 140) + '…' : h.ergaenzung) + '“'
            : '„' + (o.length > 160 ? o.slice(0, 160) + '…' : o) + '“';
          const b = el('button', 'hs-pop-knopf', text);
          b.addEventListener('click', () => waehle(h, o));
          kasten.appendChild(b);
        }
      }
      const lassen = el('button', 'hs-pop-knopf hs-pop-leise', t('hsPopSoLassen'));
      lassen.addEventListener('click', () => waehle(h, null));
      kasten.appendChild(lassen);
      pop.appendChild(kasten);
    }
    const selbst = el('button', 'hs-pop-knopf hs-pop-leise', t('hsPopSelbst'));
    selbst.addEventListener('click', () => { schliesseAuswahl(); bearbeite(blatt, eintrag); });
    pop.appendChild(selbst);

    anker.appendChild(pop);
    _auswahl = pop;
  }

  // Ein Klick daneben oder Escape schliesst das Fenster
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('click', () => schliesseAuswahl());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') schliesseAuswahl(); });
  }

  function bearbeite(blatt, eintrag) {
    const el = H().el;
    const pgId = blatt.dataset.hsPgid;
    blatt.textContent = '';
    const kopf = el('div', 'hs-blatt-kopf');
    const knopf = (text, klasse, fn) => {
      const b = el('button', 'hs-blatt-knopf' + (klasse ? ' ' + klasse : ''), text);
      b.addEventListener('click', fn);
      kopf.appendChild(b);
      return b;
    };
    const feld = el('textarea', 'hs-blatt-feld');
    feld.value = textVon(eintrag);
    feld.spellcheck = false;
    const zurueck = () => ansicht(blatt, eintrag);

    knopf(t('hsBlattSpeichern'), 'hs-blatt-ok', async () => {
      const seite = seiteMit(pgId);
      const r = seite ? await H().korrigiereSeite(eintrag, seite, feld.value) : { ok: false };
      if (!r.ok) { toast(t('hsBlattNichtGespeichert'), true); return; }
      zurueck();
    });
    knopf(t('hsBlattAbbrechen'), '', zurueck);
    if (eintrag.original?.length) {
      knopf(t('hsBlattZurueckholen'), '', async () => {
        const seite = seiteMit(pgId);
        const r = seite ? await H().zuruecksetzenSeite(eintrag, seite) : { ok: false };
        if (!r.ok) { toast(t('hsBlattNichtGespeichert'), true); return; }
        zurueck();
      });
    }
    blatt.appendChild(kopf);

    feld.rows = Math.max(12, feld.value.split('\n').length + 2);
    // Tasten im Feld gehören dem Feld, nicht den Kurzbefehlen der Seite
    feld.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') zurueck(); });
    blatt.appendChild(feld);
    if (typeof feld.focus === 'function') feld.focus();
  }

  // ── Ein- und Ausblenden ─────────────────────────────────────────────
  /* Zwei Arten: ein Blatt neben EINER Seite (Menü der Seite) und die übersetzte Fassung des GANZEN Hefts
     (Knopf in der Leiste) – dann steht neben jeder Seite eine, und das Heft liegt links als Original und
     rechts als übersetzte Fassung vor. Im Heft werden die Blätter erst gefüllt, wenn sie in die Nähe des
     sichtbaren Bereichs kommen: ein Heft mit hundert Seiten soll nicht hundert Blätter auf einmal bauen. */
  let _heft = false;
  let _beobachter = null;

  const zeigtBlatt = (pgId) => _heft || _offen.has(pgId);

  function rasterAn(an) {
    const w = wrap();
    if (!w || !w.classList) return;
    const war = w.classList.contains('hs-doppelt');
    w.classList.toggle('hs-doppelt', an);
    // Die doppelte Breite muss in den Zoom: das Blatt neben der Seite soll sichtbar sein, nicht hinter dem Rand
    if (war !== an && typeof _applyZoom === 'function') _applyZoom();
  }

  /** Ein Eintrag ohne Inhalt für eine Seite, die noch nicht gelesen wurde (oder bei der es nichts zu lesen gibt). */
  const leerer = () => ({ format: 2, zeilen: [], bloecke: [], hinweise: [], original: [], ohneEintrag: true });

  /** Das Blatt neben der Seite – leer, nur mit der richtigen Grösse. */
  function skelett(pgId) {
    const seite = seitenElement(pgId);
    if (!seite) return null;
    let blatt = blattElement(pgId);
    if (!blatt) {
      blatt = document.createElement('div');
      blatt.className = 'hs-blatt';
      /* Bewusst nicht data-pgid: das tragen die Seiten, und mancher Code sucht danach.
         Das Blatt soll für ihn unsichtbar bleiben. */
      blatt.dataset.hsPgid = String(pgId);
      seite.after(blatt);
    }
    const info = seiteMit(pgId);
    blatt.style.width = ((info && info.w) || CFG.PAGE_W) + 'px';
    blatt.style.minHeight = ((info && info.h) || CFG.PAGE_H) + 'px';
    return blatt;
  }

  function stelleBlattAuf(pgId, eintrag) {
    const blatt = skelett(pgId);
    if (!blatt) return null;
    blatt.dataset.gefuellt = '1';
    ansicht(blatt, eintrag);
    return blatt;
  }

  async function lade(pgId) {
    const nb = getNb();
    const s = window.api && window.api.handschrift;
    if (!nb || !s) return null;
    return s.textLesen(nb.id, pgId).catch(() => null);
  }

  /**
   * Der Eintrag einer Seite: der gelesene Text, falls es ihn gibt. Sonst bei einer PDF-Seite ihr Text und ihre
   * Abbildungen, lokal gelesen (nichts geht hinaus, nichts wird gespeichert); sonst leer, die Seite steht dann als Kopie da.
   */
  /**
   * Eine PDF- oder Scan-Seite, deren Abbildungen noch nicht gesucht wurden (ältere Einträge, oder gelesen bevor es das gab):
   * sie werden jetzt lokal gesucht, aus den Gebieten des gelesenen Textes. Gespeichert wird dabei nichts.
   */
  async function mitAbbildungen(page, e) {
    if (!e || e.abbildungenGeprueft || !page || !window.PdfSeiten || !(PdfSeiten.hat(page) || page.bgImg)) return e;
    if (!(e.zeilen || []).length || typeof H().abbildungenAusGebieten !== 'function') return e;
    const gebiete = e.zeilen.filter(z => (z.quelle === 'pdf' || z.quelle === 'scan') && z.gebiet).map(z => z.gebiet);
    if (!gebiete.length) return e;
    const figuren = await H().abbildungenAusGebieten(getNb(), page, gebiete);
    return {
      ...e, abbildungenGeprueft: true,
      bloecke: [...(e.bloecke || []).filter(b => b.typ !== 'pdfbild'), ...figuren.map((f, i) => ({ id: 'v' + (i + 1), typ: 'pdfbild', bbox: f, strichIds: [] }))]
    };
  }

  async function eintragFuer(pgId) {
    const page = seiteMit(pgId);
    const gelesen = await lade(pgId);
    if (gelesen) return mitAbbildungen(page, gelesen);
    if (page && window.PdfSeiten && PdfSeiten.hat(page) && H() && typeof H().lese === 'function') {
      const r = await H().lese(getNb(), page, { nurLokal: true });
      if (r?.ok) return r.eintrag;
    }
    return leerer();
  }

  /** Füllt ein Blatt im Heft: gelesener Text, falls es ihn gibt, sonst die Seite als Kopie. */
  async function fuelle(pgId) {
    const blatt = blattElement(pgId);
    if (!blatt || blatt.dataset.gefuellt === '1') return;
    blatt.dataset.gefuellt = '1';
    const gemerkt = _eintraege.get(pgId);
    const e = gemerkt ? await mitAbbildungen(seiteMit(pgId), gemerkt) : await eintragFuer(pgId);
    _eintraege.set(pgId, e);
    if (zeigtBlatt(pgId) && blattElement(pgId)) stelleBlattAuf(pgId, e);
  }

  function planeFuellen(blatt, pgId) {
    if (typeof IntersectionObserver !== 'function') { fuelle(pgId); return; }
    if (!_beobachter) {
      _beobachter = new IntersectionObserver((eintraege) => {
        for (const x of eintraege) {
          if (!x.isIntersecting) continue;
          _beobachter.unobserve(x.target);
          fuelle(x.target.dataset.hsPgid);
        }
      }, { root: E('pg-scroll') || null, rootMargin: '1500px 0px' });
    }
    _beobachter.observe(blatt);
  }

  /** Zeigt das Blatt neben der Seite. `eintrag` nur, wenn er gerade erst entstanden ist. */
  async function zeige(page, eintrag) {
    if (!page) return false;
    const e = eintrag ? await mitAbbildungen(page, eintrag) : await eintragFuer(page.id);
    _offen.add(page.id);
    _eintraege.set(page.id, e);
    rasterAn(true);
    return !!stelleBlattAuf(page.id, e);
  }

  function verberge(page) {
    if (!page) return;
    if (_heft) { heftAus(); return; }
    _offen.delete(page.id);
    _eintraege.delete(page.id);
    const b = blattElement(page.id);
    if (b?.remove) b.remove();
    if (!_offen.size) rasterAn(false);
  }

  function umschalten(page) {
    if (!page) return Promise.resolve(false);
    if (_heft) { heftAus(); return Promise.resolve(false); }
    if (_offen.has(page.id)) { verberge(page); return Promise.resolve(false); }
    return zeige(page);
  }

  // ── Das ganze Heft ──────────────────────────────────────────────────
  function knopfAbgleichen() {
    const k = E('btn-hs-heft');
    if (!k) return;
    const an = typeof Settings !== 'undefined' && Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
    k.style.display = an || _heft ? '' : 'none';
    if (k.classList?.toggle) k.classList.toggle('active', _heft);
  }

  function heftEin() {
    _heft = true;
    rasterAn(true);
    abgleichen();
    knopfAbgleichen();
  }

  function heftAus() {
    _heft = false;
    _offen.clear();
    if (_beobachter?.disconnect) { _beobachter.disconnect(); _beobachter = null; }
    const w = wrap();
    if (w?.querySelectorAll) for (const b of Array.from(w.querySelectorAll('.hs-blatt'))) b.remove();
    rasterAn(false);
    knopfAbgleichen();
  }

  const heftUmschalten = () => { if (_heft) heftAus(); else heftEin(); };

  /** Nach dem Lesen oder Verbessern: das Blatt zeigt den neuen Stand. */
  function aktualisiere(page, eintrag) {
    if (!page || !zeigtBlatt(page.id)) return;
    _eintraege.set(page.id, eintrag);
    const b = blattElement(page.id);
    // Ein Blatt, das im Heft noch nicht gefüllt ist, nimmt den neuen Stand beim Füllen mit
    if (b && b.dataset.gefuellt !== '1') return;
    stelleBlattAuf(page.id, eintrag);
  }

  /** Wurden die Seiten neu aufgebaut, stehen die Blätter wieder da, wo sie hingehören. */
  function abgleichen() {
    if (_heft) {
      const nb = typeof getNb === 'function' ? getNb() : null;
      for (const p of (nb && nb.pages) || []) {
        if (!seitenElement(p.id)) continue;
        const b = skelett(p.id);
        if (b && b.dataset.gefuellt !== '1') planeFuellen(b, p.id);
      }
    }
    for (const pgId of Array.from(_offen)) {
      if (blattElement(pgId)) continue;
      const seite = seitenElement(pgId);
      if (!seite) continue;                         // andere Seite im Heft: später wieder
      const e = _eintraege.get(pgId);
      if (e) stelleBlattAuf(pgId, e);
    }
    const w = wrap();
    const gibt = !!(w?.querySelector && w.querySelector('.hs-blatt'));
    rasterAn(gibt || _heft);
  }

  if (typeof MutationObserver === 'function' && wrap() && wrap().nodeType === 1) {
    let geplant = false;
    new MutationObserver(() => {
      // abgleichen() setzt selbst Knoten ein: ein Durchlauf je Wartezeit genügt, und danach ist alles an seinem Platz
      if (geplant) return;
      geplant = true;
      setTimeout(() => { geplant = false; abgleichen(); }, 0);
    }).observe(wrap(), { childList: true });
  }

  const heftKnopf = E('btn-hs-heft');
  if (heftKnopf?.addEventListener) heftKnopf.addEventListener('click', heftUmschalten);
  if (typeof Settings !== 'undefined' && Settings && typeof Settings.onChange === 'function') Settings.onChange(knopfAbgleichen);
  knopfAbgleichen();

  /** Die getippten Blöcke einer Seite mit Ort (ohne Elemente): so sieht auch das Lesen, was neben etwas anderem steht. */
  const getippteFuer = (page) => getippteBloecke(page).map(g => ({ id: g.id, y: g.y, kasten: g.kasten }));

  window.HandschriftBlatt = {
    getippteFuer, zeige, verberge, umschalten, aktualisiere, abgleichen, textVon, heftEin, heftAus, heftUmschalten,
    istOffen: (id) => _offen.has(id), istHeft: () => _heft
  };
})();
