'use strict';

/* ══════════════════════════════════════════════════════════════════════
   HANDSCHRIFT EINER SEITE LESEN LASSEN – IN ABSCHNITTEN

   Der Weg von „Handschrift in Text umwandeln" im Menü der Seite bis zum
   Ergebnis:

     1. Aus den Strichen wird bestimmt, was ins Bild kommt
        (core/handschriftLayout.js, seitenAuswahl): alle Schrift samt
        Pfeilen, Klammern und Tabellenlinien – aber keine Zeichnung.
     2. Die Seite wird als EIN Bild gezeichnet (lange Seiten als Teile von
        oben nach unten, geschnitten an leeren Stellen).
     3. main.js schickt die Bilder an den gewählten Anbieter. Hier geht
        nichts hinaus, und der Schlüssel ist nie zu sehen.
     4. Zurück kommen ABSCHNITTE: Übung 1, Übung 2, eine Überschrift mit
        ihrem Text … in der Reihenfolge, in der man sie liest. Was ein Pfeil
        an eine Stelle hängt, steht dort mit drin.
     5. Jeder Abschnitt wird auf Widersprüche geprüft
        (core/handschriftPruefung.js) – ohne ihn zu ändern.
     6. Das Ergebnis liegt in einer eigenen Datei im Datenordner, NICHT im
        Heft (main.js, „Der erkannte Text bleibt hier").

   >>> Warum nicht mehr Zeile für Zeile <<<
   Bis zum 7. 11. wurde jede Zeile als eigener Streifen gelesen. Das Modell
   sah dann nie, dass links Übung 1 und rechts Übung 2 steht, oder dass ein
   Pfeil eine Erklärung an „D = ℝ" hängt – und die App musste die
   Reihenfolge aus der Lage der Striche raten. Ein Abschnitt ist ausserdem
   die Einheit, aus der später Karteikarten werden.

   >>> Wann das überhaupt erscheint <<<
   Nur, wenn die Funktion eingeschaltet und zugestimmt ist, und nie in
   einem Dokument, das jemand anderem gehört: wer ein Heft nur geteilt
   bekommen hat, hat nicht entschieden, dass dessen Seiten an einen
   Anbieter gehen.

   Was angezeigt wird, kommt aus einem Modell und ist Daten: es geht nur
   als Text in die Oberfläche (textContent), nie als Markup.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const schnittstelle = () => (window.api && window.api.handschrift) || null;
  const aktiv = () => Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
  const fremd = (nb) => !nb || (typeof isSharedNotebook === 'function' && isSharedNotebook(nb));
  const fehlerText = (art) => (typeof window.hsFehlerText === 'function' ? window.hsFehlerText(art) : String(art || ''));

  const RAND = 16;                 // Seiteneinheiten um das Bild
  const MAX_BREITE = 1600;         // Bildpunkte; breitere Seiten werden verkleinert
  const MAX_TEILE = 40;            // so viele Bilder nimmt eine Anfrage (core/handschriftAnbieter.js)

  const menueLesen = E('pgctx-hs-lesen');
  const menueZeigen = E('pgctx-hs-zeigen');
  const menueBlatt = E('pgctx-hs-blatt');
  const ov = E('ov-hs-text');
  if (!menueLesen || !menueZeigen || !menueBlatt || !ov) return;

  let _beschaeftigt = false;

  // ── Fingerabdruck der Striche: ändert sich die Seite, ist der Text veraltet ──
  function fingerabdruck(strokes, page) {
    let h = 2166136261;
    const add = (n) => { h ^= n; h = Math.imul(h, 16777619) >>> 0; };
    let n = 0;
    for (const s of strokes) {
      if (!s || s.isEraser || s.isHL || !Array.isArray(s.path) || !s.path.length) continue;
      n++;
      add(s.path.length);
      const a = s.path[0], b = s.path.at(-1);
      add(Math.round(a.x * 10)); add(Math.round(a.y * 10));
      add(Math.round(b.x * 10)); add(Math.round(b.y * 10));
    }
    /* Eingefügte Bilder zählen mit: kommt eines dazu oder fällt eines weg, ist der gelesene Text veraltet.
       Eine Seite ohne Bilder behält ihren alten Wert, damit schon gelesene Seiten gültig bleiben. */
    const bilder = ((page && page.objects) || []).filter(o => o && o.kind === 'image')
      .map(o => String(o.id || '') + ':' + String((o.src || '').length)).sort().join(',');
    let z = '';
    if (bilder) {
      let g = 2166136261;
      for (let i = 0; i < bilder.length; i++) { g ^= bilder.charCodeAt(i); g = Math.imul(g, 16777619) >>> 0; }
      z = '+' + g.toString(16);
    }
    return h.toString(16) + ':' + n + z;
  }

  const strichListe = (page) => S.strokeHistory[page.id] || page.inkStrokes || [];

  /** Ein sehr heller Strich (Weiss auf dunklem Papier) wäre auf weissem Grund unsichtbar. */
  function lesbar(farbe) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(farbe || ''));
    if (!m) return farbe;
    const v = parseInt(m[1], 16);
    const hell = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
    return hell > 0.75 ? '#222222' : farbe;
  }

  /**
   * Zeichnet die ausgewählten Striche der Seite auf weissen Grund, ein Bild je Teil.
   * Ein Strich gehört zu dem Teil, in dem seine Mitte liegt – geschnitten wird an
   * leeren Stellen, also liegt kein Strich auf zwei Teilen.
   */
  /**
   * Die Anker: alles auf der Seite, was nicht abgeschrieben wird, als nummerierter grauer Kasten im Bild (ein eingefügtes Bild, eine
   * Zeichnung, ein getippter Block). Das Modell sagt damit, wo sie beim Lesen der Seite vorkommen; die Inhalte behält die App.
   * Mehr als MAX_ANKER werden nicht eingezeichnet – sonst wird das Bild zur Kästchenwüste und die Antwort unzuverlässig.
   *
   * @returns {Array<{id:string, art:'Bild'|'Zeichnung'|'Text', ref:string, kasten:{x0,y0,x1,y1}}>}
   */
  const MAX_ANKER = 12;

  const mitteDes = (s) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of (s && s.path) || []) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
    }
    return Number.isFinite(x0) ? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } : null;
  };

  /**
   * Eine „Zeichnung", in der viele GELESENE Striche liegen, ist eine Tabelle: ihr Inhalt wird als Text gelesen, und die Anzeige lässt
   * sie als Zeichnung entfallen (core/handschriftBlattPlan.js, dieselbe Regel). Ein grauer Kasten „Zeichnung" darüber würde das Modell
   * irreführen und die Zahlen verdecken – sie bekommt keinen Anker.
   */
  function istTabelle(block, strokes, gelesen) {
    const eigene = (block.strichIds || []).length;
    const b = block.bbox;
    if (!b) return false;
    let innen = 0;
    strokes.forEach((s, i) => {
      if (!s || !gelesen.has(s.id || ('#' + i)) || (block.strichIds || []).includes(s.id || ('#' + i))) return;
      const m = mitteDes(s);
      if (m && m.x >= b.x0 && m.x <= b.x1 && m.y >= b.y0 && m.y <= b.y1) innen++;
    });
    return innen >= 8 && innen >= 1.5 * eigene;
  }

  function baueAnker(page, zeichnungen, getippt, strokes, gelesen) {
    const aus = [];
    const zaehler = { B: 0, Z: 0, T: 0 };
    const neu = (buchstabe, art, ref, kasten) => {
      if (aus.length >= MAX_ANKER || !ref || !kasten || ![kasten.x0, kasten.y0, kasten.x1, kasten.y1].every(Number.isFinite)) return;
      aus.push({ id: buchstabe + (++zaehler[buchstabe]), art, ref, kasten });
    };
    for (const o of (page && page.objects) || []) {
      if (o && [o.x, o.y, o.w, o.h].every(Number.isFinite) && o.w >= 20 && o.h >= 20) neu('B', 'Bild', String(o.id || ''), { x0: o.x, y0: o.y, x1: o.x + o.w, y1: o.y + o.h });
    }
    (zeichnungen || []).forEach((b, i) => {
      if (b && strokes && gelesen && istTabelle(b, strokes, gelesen)) return;      // eine Tabelle ist keine Zeichnung: ihre Zahlen werden gelesen
      neu('Z', 'Zeichnung', 'b' + (i + 1), b && b.bbox);
    });
    for (const g of getippt || []) if (g?.kasten && g.y >= 0) neu('T', 'Text', g.id, g.kasten);
    return aus;
  }

  function zeichneAnker(ctx, a) {
    // Ohne diese Zeichenfunktionen (Testumgebungen) bleibt das Bild eben ohne Kästen
    if (typeof ctx.strokeRect !== 'function' || typeof ctx.fillText !== 'function') return;
    const k = a.kasten;
    ctx.save();
    ctx.fillStyle = 'rgba(120,120,120,0.13)';
    ctx.fillRect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0);
    ctx.strokeStyle = '#777777';
    ctx.lineWidth = 2;
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([8, 6]);
    ctx.strokeRect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0);
    ctx.fillStyle = '#444444';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(a.id, k.x0 + 6, k.y0 + 22);
    ctx.restore();
  }

  function seiteAlsBilder(strokes, auswahl, anker) {
    const rein = new Set(auswahl.strichIds);
    const b = auswahl.bbox;
    const breite = (b.x1 - b.x0) + 2 * RAND;
    const mass = Math.min(2, MAX_BREITE / breite);
    const liste = [];
    strokes.forEach((s, i) => {
      if (!s || s.isHL || s.isEraser || !rein.has(s.id || ('#' + i))) return;
      const ys = s.path.map(p => p.y).filter(Number.isFinite);
      liste.push({ s, mitte: (Math.min(...ys) + Math.max(...ys)) / 2 });
    });
    return auswahl.teile.map((t, n) => {
      const letzter = n === auswahl.teile.length - 1;
      const hoehe = (t.y1 - t.y0) + 2 * RAND;
      const c = document.createElement('canvas');
      c.width = Math.max(8, Math.ceil(breite * mass));
      c.height = Math.max(8, Math.ceil(hoehe * mass));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.scale(mass, mass);
      ctx.translate(-b.x0 + RAND, -t.y0 + RAND);
      // Die Kästen zuerst, die Schrift darüber: nichts von der Handschrift wird verdeckt. Ein Kasten steht in dem Teil, in dem seine Mitte liegt.
      for (const a of anker || []) {
        const mitteY = (a.kasten.y0 + a.kasten.y1) / 2;
        if (mitteY >= t.y0 && (mitteY < t.y1 || (letzter && mitteY <= t.y1))) zeichneAnker(ctx, a);
      }
      for (const { s, mitte } of liste) {
        if (mitte >= t.y0 && (mitte < t.y1 || (letzter && mitte <= t.y1))) drawStroke(ctx, { ...s, color: lesbar(s.color), alpha: 1 });
      }
      return c.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
    });
  }

  /* Die Prüfung läuft je Abschnitt für sich: zwei Übungen nebeneinander haben
     verschiedene Werte, und ein „x" aus Übung 1 ist nicht das „x" aus Übung 2.
     Gemeldet wird beim Abschnitt, nicht bei der einzelnen Zeile darin. */
  /* Ein Fund der Rechenprüfung weiss, welche Zahl dastand (geschrieben) und welche herauskommt
     (gerechnet). Steht die geschriebene Zahl genau einmal im Text, wird sie zur Stelle, und das
     Ergebnis (in der Schreibweise der Zahl: Komma, Stellenzahl) zum Vorschlag. Sonst gilt der Fund
     für den ganzen Abschnitt, ohne Vorschlag. */
  function mitStelle(h, text) {
    if (h.art !== 'rechnung' || !Number.isFinite(h.geschrieben) || !Number.isFinite(h.gerechnet)) return h;
    const treffer = Array.from(String(text || '').matchAll(/\d+(?:[.,]\d+)?/g))
      .filter(m => Math.abs(parseFloat(m[0].replace(',', '.')) - h.geschrieben) <= 1e-9 * Math.max(1, Math.abs(h.geschrieben)));
    if (treffer.length !== 1) return h;
    const zahl = treffer[0][0];
    const stellen = (zahl.split(/[.,]/)[1] || '').length;
    let neu = h.gerechnet.toFixed(Math.min(stellen, 6));
    if (zahl.includes(',')) neu = neu.replace('.', ',');
    return neu === zahl ? h : { ...h, stelle: zahl, optionen: [neu] };
  }

  function pruefeAbschnitte(zeilen) {
    const hinweise = [];
    for (const z of zeilen) {
      if (z.quelle === 'pdf') continue;          // gedruckter Text aus dem PDF ist nicht verlesen
      const teile = String(z.text || '').split(/\r?\n/).map((text, j) => ({ id: z.id + '~' + j, text }));
      for (const h of HandschriftPruefung.pruefe(teile)) hinweise.push(mitStelle({ ...h, zeileId: z.id }, z.text));
    }
    return hinweise;
  }

  async function speichere(nb, page, eintrag) {
    const s = schnittstelle();
    const r = s ? await s.textSetzen(nb.id, page.id, eintrag).catch(() => ({ ok: false, art: 'speichern' })) : { ok: false, art: 'speichern' };
    if (!r.ok) toast(fehlerText(r.art), true);
    // Die Suche hat den alten Stand geholt
    if (typeof window.handschriftSucheVergessen === 'function') window.handschriftSucheVergessen();
  }

  // ── Lesen ───────────────────────────────────────────────────────────
  /**
   * Der gedruckte Teil einer PDF-Seite. Hat das PDF eine Textebene, wird der Text LOKAL
   * ausgelesen (nichts geht hinaus). Ohne Textebene (Scan) darf das Modell die Seite
   * nur lesen, wenn der Aufrufer es ausdrücklich will (`mitScan`, nur das Menü) – das
   * automatische Umwandeln schickt nie ein Seitenbild samt Hintergrund.
   *
   * Dazu die Abbildungen der Seite (Fotos, Diagramme – alles, was kein Text ist), ebenfalls lokal gefunden.
   *
   * @returns {Promise<{abschnitte:Array, scan:boolean, abbildungen:Array}>}
   */
  async function gedrucktVon(nb, page, mitScan) {
    const nichts = { abschnitte: [], scan: false, abbildungen: [] };
    if (!window.PdfSeiten || !window.HandschriftPdf || !nb) return nichts;
    try {
      const stuecke = await PdfSeiten.textStuecke(nb, page);
      if (stuecke && HandschriftPdf.hatTextebene(stuecke)) {
        const abbildungen = typeof PdfSeiten.abbildungen === 'function' ? await PdfSeiten.abbildungen(nb, page, stuecke).catch(() => []) : [];
        return { abschnitte: HandschriftPdf.ohneBeschriftungen(HandschriftPdf.abschnitteAus(stuecke), abbildungen), scan: false, abbildungen, geprueft: true };
      }
      const hatGrund = PdfSeiten.hat(page) || !!page.bgImg;
      return { abschnitte: [], scan: !!mitScan && hatGrund, abbildungen: [] };
    } catch (err) {
      console.warn('[Handschrift] PDF-Text nicht gelesen:', err && err.message);
      return nichts;
    }
  }

  /** Die ganze Seite samt Hintergrund und Handschrift darüber – ein Bild, für Scans. */
  async function seiteMitGrund(nb, page, strokes) {
    const grund = await PdfSeiten.grundBild(nb, page, 2);
    if (!grund) return null;
    const mass = Math.min(2, MAX_BREITE / grund.w);
    const c = document.createElement('canvas');
    c.width = Math.max(8, Math.ceil(grund.w * mass));
    c.height = Math.max(8, Math.ceil(grund.h * mass));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(mass, mass);
    ctx.drawImage(grund.img, 0, 0, grund.w, grund.h);
    for (const st of strokes) {
      if (!st || st.isHL || st.isEraser || !Array.isArray(st.path)) continue;
      drawStroke(ctx, { ...st, color: lesbar(st.color), alpha: 1 });
    }
    return { base64: c.toDataURL('image/png').replace(/^data:image\/png;base64,/, ''), w: grund.w, h: grund.h };
  }

  /* ── Text in eingefügten Bildern ──────────────────────────────────────
     Ein Bild, auf dem nur Text steht (ein Screenshot aus einem PDF, ein Foto), soll auf dem
     erkannten Blatt als Text stehen. Jedes Bild geht einzeln an das Modell (höchstens
     MAX_SEITENBILDER je Seite, die Seitenlänge begrenzt die Anfrage); die Antwort wird über die
     Nummer dem Objekt zugeordnet. Das geschieht nur auf ausdrücklichen Menüklick (mitScan). */
  const MAX_SEITENBILDER = 8;
  const MAX_BILDSEITE = 1600;        // Bildpunkte der längsten Seite

  function ladeBild(src) {
    return new Promise((ok, nein) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => nein(new Error('Bild nicht lesbar'));
      img.src = src;
    });
  }

  /** Ein Rechteck der Seite als PNG (Base64), höchstens MAX_BILDSEITE lang. */
  function ausschnittAlsPng(img, sx, sy, sw, sh, mass) {
    const c = document.createElement('canvas');
    c.width = Math.max(8, Math.round(sw * mass));
    c.height = Math.max(8, Math.round(sh * mass));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  }

  /**
   * Die Bilder der Seite, aus denen Text gelesen werden soll: die Abbildungen einer PDF-Seite (`pdfBloecke`,
   * als Ausschnitt der Seite) und die eingefügten Bildobjekte – jeweils höchstens MAX_SEITENBILDER zusammen.
   */
  async function bilderDerSeite(page, nb, pdfBloecke) {
    const aus = [];
    if ((pdfBloecke || []).length && window.PdfSeiten) {
      try {
        const grund = await PdfSeiten.grundBild(nb, page, 2);
        if (grund) {
          const f = (grund.img.naturalWidth || grund.img.width) / grund.w;      // Bildpunkte je Seiteneinheit
          for (const b of pdfBloecke) {
            if (aus.length >= MAX_SEITENBILDER) break;
            const w = b.bbox.x1 - b.bbox.x0, h = b.bbox.y1 - b.bbox.y0;
            const mass = Math.min(1, MAX_BILDSEITE / (Math.max(w, h) * f));
            aus.push({ objekt: { id: b.id, x: b.bbox.x0, y: b.bbox.y0, w, h }, base64: ausschnittAlsPng(grund.img, b.bbox.x0 * f, b.bbox.y0 * f, w * f, h * f, mass) });
          }
        }
      } catch (err) {
        console.warn('[Handschrift] Abbildungen der PDF-Seite übersprungen:', err && err.message);
      }
    }
    const objekte = ((page && page.objects) || []).filter(o => o && o.kind === 'image' && typeof o.src === 'string' && o.src && o.w >= 40 && o.h >= 20);
    for (const o of objekte.slice(0, Math.max(0, MAX_SEITENBILDER - aus.length))) {
      try {
        const img = await ladeBild(o.src);
        const lang = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
        if (!lang) continue;
        const mass = Math.min(1, MAX_BILDSEITE / lang);
        const c = document.createElement('canvas');
        c.width = Math.max(8, Math.round((img.naturalWidth || img.width) * mass));
        c.height = Math.max(8, Math.round((img.naturalHeight || img.height) * mass));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        aus.push({ objekt: o, base64: c.toDataURL('image/png').replace(/^data:image\/png;base64,/, '') });
      } catch (err) {
        console.warn('[Handschrift] Bild der Seite übersprungen:', err && err.message);
      }
    }
    return aus;
  }

  /** Aus der Antwort des Modells die Abschnitte "Bild n" – ein Eintrag je Bildobjekt, das Text hatte. */
  function bildTexte(bilder, abschnitte) {
    const je = new Map();
    for (const a of abschnitte || []) {
      const nr = Number(a.teil) || parseInt(a.nummer, 10);
      if (!Number.isInteger(nr) || nr < 1 || nr > bilder.length || !String(a.text || '').trim()) continue;
      je.set(nr, (je.has(nr) ? je.get(nr) + '\n' : '') + a.text);
    }
    const aus = [];
    for (const [nr, roh] of Array.from(je.entries()).sort((p, q) => p[0] - q[0])) {
      const o = bilder[nr - 1].objekt;
      /* Nur ein Bild, auf dem AUSSCHLIESSLICH Text steht, wird zu Text und ersetzt das Bild. Zeigt es auch eine Abbildung
         (das Modell meldet das mit „[Abbildung]", an beliebiger Stelle), bleibt das Bild, wie es ist: sein Text stünde
         sonst doppelt da, und die Abbildung ginge verloren. */
      if (/\[Abbildung\]/i.test(roh)) continue;
      const text = roh.trim();
      if (!text) continue;
      aus.push({
        id: 'i' + nr, nummer: '', text, kontext: null, bbox: {}, strichIds: [], korrigiert: false, quelle: 'bild',
        objektId: String(o.id || ''), abbildung: false,
        gebiet: { x0: Math.round(o.x || 0), y0: Math.round(o.y || 0), x1: Math.round((o.x || 0) + o.w), y1: Math.round((o.y || 0) + o.h) }
      });
    }
    return aus;
  }

  /**
   * Die Abbildungen einer PDF- oder Scan-Seite aus den Gebieten ihres Textes: alles, was weder Papier noch Text ist.
   * Lokal, nichts geht hinaus. Die Gebiete dürfen Schätzungen sein (Boxen eines Modells): es wird mit Rand übermalt.
   *
   * @param {Array<{x0,y0,x1,y1}>} gebiete  wo Text steht, in Seiteneinheiten
   * @returns {Promise<Array<{x0,y0,x1,y1}>>}
   */
  async function abbildungenAusGebieten(nb, page, gebiete) {
    if (!window.PdfSeiten || typeof PdfSeiten.abbildungen !== 'function' || !page) return [];
    try {
      // Das Übermalen rechnet die Höhe mit 1,35 mal (Schrift samt Unterlängen) – hier ist die Höhe die der Box selbst
      const stuecke = gebiete.map(g => ({ str: 'x', x: g.x0, y: g.y0, w: g.x1 - g.x0, h: (g.y1 - g.y0) / 1.35 }));
      return await PdfSeiten.abbildungen(nb, page, stuecke, null, 12);
    } catch (err) {
      console.warn('[Handschrift] Abbildungen nicht gesucht:', err && err.message);
      return [];
    }
  }

  /* ── Abgleich mit dem Original ────────────────────────────────────────
     Nach dem Umschreiben bekommt die KI das Original (dasselbe Bild wie beim Lesen) und die Abschrift und sucht Verlesenes, Fehlendes,
     Überflüssiges und eine unlogische Reihenfolge. Sie ändert NICHTS: ihre Funde werden Hinweise (unterstrichen auf dem Blatt, mit
     Auswahl), wie die der KI-Prüfung. Das ist eine Zugabe – scheitert der Aufruf, bleibt die Abschrift, wie sie ist. */
  async function abgleichenMitOriginal(s, zeilen, bilder, umrechnen) {
    const geprueft = zeilen.filter(z => z.quelle === 'hand' || z.quelle === 'scan');
    if (!geprueft.length || !bilder || !bilder.length) return [];
    try {
      const r = await s.lies(bilder, { art: 'abgleich', texte: geprueft.map(z => z.text) });
      if (!r || !r.ok || !Array.isArray(r.funde)) return [];
      return abgleichHinweise(r.funde, geprueft, umrechnen);
    } catch (err) {
      console.warn('[Handschrift] Abgleich nicht möglich:', err && err.message);
      return [];
    }
  }

  /**
   * Die Funde als Hinweise. `ergaenzung`: was bei „fehlt" hinzukommt (die Auswahl zeigt nur das, nicht den ganzen Abschnitt).
   * `umrechnen(teil, box)`: die Box des Modells (0–1000 im Bild) als Rechteck auf der Seite. Ein „fehlt" mit Ort bekommt `gebiet`:
   * das Blatt zeichnet die Striche dort (core/handschriftBlattPlan.js), bis der Text ergänzt ist – so fehlt nichts.
   */
  function abgleichHinweise(funde, zeilen, umrechnen) {
    return funde.map((f) => {
      const z = f.abschnitt >= 1 ? zeilen[f.abschnitt - 1] : zeilen[0];
      if (!z) return null;
      const grund = f.grund ? ' – ' + f.grund : '';
      const hinweis = { zeileId: z.id, art: 'abgleich', typ: f.art === 'reihenfolge' ? 'aufbau' : f.art, stufe: 'unsicher' };
      if (f.art === 'fehlt' && f.box && typeof umrechnen === 'function') {
        try {
          const r = umrechnen(f.teil || 1, f.box);
          if (r && [r.x0, r.y0, r.x1, r.y1].every(Number.isFinite) && r.x1 > r.x0 && r.y1 > r.y0) {
            hinweis.gebiet = { x0: Math.round(r.x0), y0: Math.round(r.y0), x1: Math.round(r.x1), y1: Math.round(r.y1) };
          }
        } catch (e) { /* ohne Ort bleibt es ein Hinweis */ }
      }
      if (f.art === 'verlesen') {
        return { ...hinweis, text: t('hsAbVerlesen').replace('{stelle}', f.stelle).replace('{vorschlag}', f.vorschlag) + grund, stelle: f.stelle, optionen: [f.vorschlag] };
      }
      if (f.art === 'zuviel') return { ...hinweis, text: t('hsAbZuviel').replace('{stelle}', f.stelle) + grund, stelle: f.stelle, optionen: ['∅'] };
      if (f.art === 'fehlt') {
        const neu = f.abschnitt === 0 ? f.vorschlag + '\n' + z.text : z.text + '\n' + f.vorschlag;
        return { ...hinweis, text: t('hsAbFehlt').replace('{text}', f.vorschlag) + grund, ergaenzung: f.vorschlag, optionen: [neu] };
      }
      return { ...hinweis, text: t('hsAbReihenfolge') + grund };
    }).filter(Boolean);
  }

  /** Welche Striche liegen (mit ihrer Mitte) in diesem Gebiet? */
  function strichIdsIn(strokes, g) {
    const aus = [];
    strokes.forEach((st, i) => {
      if (!st || st.isHL || st.isEraser || !Array.isArray(st.path) || !st.path.length) return;
      const xs = st.path.map(p => p.x).filter(Number.isFinite), ys = st.path.map(p => p.y).filter(Number.isFinite);
      if (!xs.length || !ys.length) return;
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
      if (mx >= g.x0 && mx <= g.x1 && my >= g.y0 && my <= g.y1) aus.push(st.id || ('#' + i));
    });
    return aus;
  }

  /**
   * Liest EINE Seite und speichert das Ergebnis – ohne Fenster und ohne Meldung.
   * Das Menü (liesSeite) und das automatische Umwandeln (ui/handschriftAuto.js)
   * gehen beide hierher; wer sie ruft, entscheidet, was der Nutzer davon sieht.
   *
   * Eine Seite besteht aus bis zu drei Teilen: gedruckter Text des PDFs (lokal gelesen,
   * Quelle 'pdf'), Handschrift (Quelle 'hand', über das Modell) und – bei einem Scan ohne
   * Textebene – die ganze Seite als Bild (Quelle 'scan'). Hat die Seite nur gedruckten
   * Text, geht GAR NICHTS an einen Anbieter.
   *
   * @param {{mitScan?:boolean, nurLokal?:boolean}} [opt]  mitScan: auch Bilder und ein Scan ohne Textebene dürfen
   *   zum Modell. nurLokal: NICHTS geht hinaus und NICHTS wird gespeichert – gelesen wird nur, was auf diesem Rechner
   *   geht (gedruckter Text und Abbildungen einer PDF-Seite). So füllt das Blatt neben einer PDF-Seite sich beim
   *   Ansehen, ohne dass dafür etwas gesendet wird.
   * @returns {Promise<{ok:true, eintrag:object}|{ok:false, art:string}>}
   *   art: wie bei den Anbieterfehlern, dazu 'leer' (nichts zu lesen),
   *   'nicht-erlaubt' (ausgeschaltet oder fremdes Heft) und 'beschaeftigt'
   *   anfragen: wie oft dafür beim Anbieter gefragt wurde (Lesen, Bilder, Abgleich) – das automatische
   *   Umwandeln rechnet damit gegen das Tageskontingent, nicht mit Seiten
   */
  async function lese(nb, page, opt) {
    const zaehler = { n: 0 };
    const r = await leseGezaehlt(nb, page, opt, zaehler);
    return { ...r, anfragen: zaehler.n };
  }

  async function leseGezaehlt(nb, page, opt, zaehler) {
    if (_beschaeftigt) return { ok: false, art: 'beschaeftigt' };
    if (!page || fremd(nb)) return { ok: false, art: 'nicht-erlaubt' };
    const roh = schnittstelle();
    if (!roh) return { ok: false, art: 'nicht-erlaubt' };
    // Jede Frage an den Anbieter geht hier durch – auch die des Abgleichs, der sie weiterreicht
    const s = { ...roh, lies: (bilder, zusatz) => { zaehler.n++; return roh.lies(bilder, zusatz); } };

    const strokes = strichListe(page);
    const auswahl = HandschriftLayout.seitenAuswahl(strokes);
    const hatHand = auswahl.teile.length > 0;
    const lokal = !!(opt?.nurLokal);
    const handLesen = hatHand && !lokal;           // die Handschrift braucht das Modell

    _beschaeftigt = true;
    try {
      const druck = await gedrucktVon(nb, page, !!(opt?.mitScan));
      // Bilder mit Text: nur auf ausdrücklichen Wunsch, und nur, wenn das Modell ohnehin erlaubt ist
      const pdfBloecke = (druck.abbildungen || []).map((f, i) => ({ id: 'v' + (i + 1), typ: 'pdfbild', bbox: f, strichIds: [] }));
      const seitenBilder = opt?.mitScan && aktiv() ? await bilderDerSeite(page, nb, pdfBloecke) : [];
      if (!handLesen && !druck.abschnitte.length && !druck.scan && !seitenBilder.length && !pdfBloecke.length) return { ok: false, art: 'leer' };
      /* Das Modell wird nur gebraucht, wenn es etwas zu lesen gibt, das die Textebene nicht hat.
         Ohne Einschalten und Zustimmung geht es nicht – der gedruckte Text allein schon: er bleibt auf diesem Rechner. */
      const brauchtModell = druck.scan || handLesen || seitenBilder.length > 0;
      if (brauchtModell && !aktiv()) return { ok: false, art: 'nicht-erlaubt' };
      if (!druck.scan && handLesen && auswahl.teile.length > MAX_TEILE) return { ok: false, art: 'anfrage-zu-gross' };

      let modell = 'PDF-Textebene';
      let folge = [], ankerBenutzt = [];   // die Lesereihenfolge des Modells (Abschnitte und Anker) und was die Anker bedeuten
      let abgleichBilder = null;           // das Original, wie das Modell es gesehen hat – für den Abgleich danach
      let abgleichOrt = null;              // Box im Bild (teil, 0–1000) -> Rechteck auf der Seite
      let hand = [];                     // Abschnitte vom Modell, schon mit Gebiet und Strichen
      let zeichnungen = [];
      if (druck.scan) {
        const bild = await seiteMitGrund(nb, page, strokes);
        if (!bild) return { ok: false, art: 'unbekannt' };
        const r = await s.lies([bild.base64], { art: 'gedruckt' });
        if (!r || !r.ok) return { ok: false, art: (r && r.art) || 'unbekannt' };
        abgleichBilder = [bild.base64];
        abgleichOrt = (teil, b) => ({ x0: b.x0 * bild.w / 1000, x1: b.x1 * bild.w / 1000, y0: b.y0 * bild.h / 1000, y1: b.y1 * bild.h / 1000 });
        modell = r.modell;
        hand = (r.abschnitte || []).map(a => {
          // Die Box des Modells (0–1000) liegt hier auf der ganzen Seite
          const gebiet = a.box ? {
            x0: Math.round(a.box.x0 * bild.w / 1000), x1: Math.round(a.box.x1 * bild.w / 1000),
            y0: Math.round(a.box.y0 * bild.h / 1000), y1: Math.round(a.box.y1 * bild.h / 1000)
          } : null;
          return { nummer: a.nummer || '', text: a.text, gebiet, strichIds: gebiet ? strichIdsIn(strokes, gebiet) : [], quelle: 'scan' };
        });
        // Skizzen und Fotos auf der Seite: dort, wo kein Text steht. Das Modell hat sie nicht abgeschrieben.
        const figuren = await abbildungenAusGebieten(nb, page, hand.map(a => a.gebiet).filter(Boolean));
        figuren.forEach((f, i) => pdfBloecke.push({ id: 'v' + (i + 1), typ: 'pdfbild', bbox: f, strichIds: [] }));
      } else if (handLesen) {
        /* Die Anker: Bilder, Zeichnungen und getippte Blöcke erscheinen als nummerierte Kästen im Bild, und das Modell sagt, wo sie beim
           Lesen der Seite vorkommen. Passt dann der Ausschnitt nicht mehr in eine Anfrage, bleibt es bei der alten Anfrage ohne Anker. */
        const getippt = window.HandschriftBlatt && typeof HandschriftBlatt.getippteFuer === 'function' ? HandschriftBlatt.getippteFuer(page) : [];
        let ankerListe = baueAnker(page, auswahl.zeichnungsBloecke, getippt, strokes, new Set(auswahl.strichIds));
        let bildAuswahl = ankerListe.length ? HandschriftLayout.seitenAuswahl(strokes, ankerListe.map(a => a.kasten)) : auswahl;
        if (bildAuswahl.teile.length > MAX_TEILE) { ankerListe = []; bildAuswahl = auswahl; }
        const anfrage = { art: 'abschnitte' };
        if (ankerListe.length) anfrage.anker = ankerListe.map(a => ({ id: a.id, art: a.art }));      // ohne Anker bleibt die Anfrage wie früher
        const bilderAnModell = seiteAlsBilder(strokes, bildAuswahl, ankerListe);
        const r = await s.lies(bilderAnModell, anfrage);
        if (!r || !r.ok) return { ok: false, art: (r && r.art) || 'unbekannt' };
        abgleichBilder = bilderAnModell;
        abgleichOrt = (teil, b) => HandschriftLayout.boxAlsRechteck(bildAuswahl, teil, b);
        modell = druck.abschnitte.length ? r.modell + ' + PDF-Text' : r.modell;
        // Anker aus der Antwort herauslösen: sie sind kein Text. Nur Anker, die es gibt und die nicht doppelt vorkommen, zählen.
        const abschnitteAntwort = (r.abschnitte || []).filter(a => !a.anker);
        const benutzt = new Set();
        let zaehler = 0;
        for (const a of r.abschnitte || []) {
          if (a.anker) {
            const an = ankerListe.find(x => x.id === a.anker);
            if (an && !benutzt.has(an.id)) { benutzt.add(an.id); folge.push('@' + an.id); }
          } else folge.push('a' + (++zaehler));
        }
        ankerBenutzt = ankerListe.filter(a => benutzt.has(a.id)).map(a => ({ id: a.id, art: a.art, ref: a.ref }));
        if (!ankerBenutzt.length) folge = [];             // ohne Anker sagt die Reihenfolge nichts, was die Anzeige nicht selbst wüsste
        /* Wo jeder Abschnitt steht: die Box des Modells ist nur ein Anhaltspunkt, die Striche
           der Seite entscheiden (HandschriftLayout.ordneZu). Daraus entstehen Gebiet und
           Strichliste – damit lässt sich der Abschnitt im Original hervorheben und als Bild
           ausschneiden. Die Zeichnungen, die nicht gesendet wurden, werden Bilder. */
        const zu = HandschriftLayout.ordneZu(strokes, bildAuswahl, abschnitteAntwort);
        hand = abschnitteAntwort.map((a, i) => ({
          nummer: a.nummer || '', text: a.text, quelle: 'hand',
          gebiet: zu.zuordnung[i] ? zu.zuordnung[i].gebiet : null,
          strichIds: zu.zuordnung[i] ? zu.zuordnung[i].strichIds : []
        }));
        zeichnungen = auswahl.zeichnungsBloecke || [];
      }
      let ausBildern = [];
      let vollstaendig = true;
      if (seitenBilder.length) {
        const r = await s.lies(seitenBilder.map(b => b.base64), { art: 'bilder' });
        if (r?.ok) ausBildern = bildTexte(seitenBilder, r.abschnitte);
        else if (!hand.length && !druck.abschnitte.length) return { ok: false, art: (r && r.art) || 'unbekannt' };
        else vollstaendig = false;                 // das Übrige wird gespeichert; die Bilder fehlen und das steht im Fenster
        if (r?.ok && modell === 'PDF-Textebene') modell = r.modell;
      }
      if (!hand.length && !druck.abschnitte.length && !ausBildern.length && !pdfBloecke.length) return { ok: false, art: 'leer' };

      // Erst der gedruckte Text (er steht in der Vorlage vorn), dann, was von Hand dazukam
      const zeilen = [
        ...druck.abschnitte.map((a, i) => ({
          id: 'p' + (i + 1), nummer: '', text: a.text, kontext: null, bbox: {}, gebiet: a.gebiet, strichIds: [], korrigiert: false, quelle: 'pdf'
        })),
        ...hand.map((a, i) => ({
          id: 'a' + (i + 1), nummer: a.nummer, text: a.text, kontext: null, bbox: {}, gebiet: a.gebiet, strichIds: a.strichIds,
          korrigiert: false, quelle: a.quelle
        })),
        ...ausBildern
      ];
      // Abgleich mit dem Original (nur, wo das Modell die Handschrift oder einen Scan gelesen hat, und wenn der Nutzer es nicht abgeschaltet hat)
      const abgleich = abgleichBilder && Settings.get('handschriftAbgleich') !== false ? await abgleichenMitOriginal(s, zeilen, abgleichBilder, abgleichOrt) : [];
      const bloecke = [
        ...zeichnungen.map((b, i) => ({ id: 'b' + (i + 1), typ: 'zeichnung', bbox: b.bbox, strichIds: b.strichIds })),
        ...pdfBloecke
      ];
      const eintrag = {
        format: 2, stand: fingerabdruck(strokes, page), zeit: new Date().toISOString(), modell, vollstaendig,
        abbildungenGeprueft: !!(druck.scan || druck.geprueft),
        folge, anker: ankerBenutzt,
        zeilen, bloecke,
        reihenfolge: HandschriftLayout.reihenfolge(zeilen, bloecke),
        hinweise: pruefeAbschnitte(zeilen).concat(abgleich)
      };
      if (lokal) {
        // Nur angesehen: nichts gespeichert (sonst gälte die Seite als gelesen und die Handschrift bliebe liegen)
        eintrag.ohneEintrag = hatHand;              // ungelesene Handschrift zeigt das Blatt als Bild
        return { ok: true, eintrag };
      }
      await speichere(nb, page, eintrag);
      if (window.HandschriftBlatt) HandschriftBlatt.aktualisiere(page, eintrag);
      return { ok: true, eintrag };
    } catch (err) {
      console.warn('[Handschrift] Lesen fehlgeschlagen:', err && err.message);
      return { ok: false, art: 'unbekannt' };
    } finally {
      _beschaeftigt = false;
    }
  }

  /**
   * Das Bild, das das Modell für die Handschrift dieser Seite bekäme, samt Ankern – OHNE etwas zu senden. Zum Ansehen und Prüfen.
   * @returns {{bilder:string[], anker:Array}|null}
   */
  function vorschau(page) {
    const strokes = strichListe(page);
    const auswahl = HandschriftLayout.seitenAuswahl(strokes);
    if (!auswahl.teile.length) return null;
    const getippt = window.HandschriftBlatt && typeof HandschriftBlatt.getippteFuer === 'function' ? HandschriftBlatt.getippteFuer(page) : [];
    const anker = baueAnker(page, auswahl.zeichnungsBloecke, getippt, strokes, new Set(auswahl.strichIds));
    const bildAuswahl = anker.length ? HandschriftLayout.seitenAuswahl(strokes, anker.map(a => a.kasten)) : auswahl;
    return { bilder: seiteAlsBilder(strokes, bildAuswahl, anker), anker: anker.map(a => ({ id: a.id, art: a.art, ref: a.ref })) };
  }

  async function liesSeite(page) {
    if (_beschaeftigt || !page) return;
    const nb = getNb();
    if (fremd(nb)) return;
    if (!aktiv()) { toast(t('hsFehler_nichtErlaubt'), true); return; }
    // Eine leere Seite meldet gleich, dass es nichts zu lesen gibt – ohne erst „wird gelesen" zu behaupten
    // (Eine PDF-Seite hat auch ohne Handschrift etwas zu lesen: ihren Text oder, bei einem Scan, ihr Bild.)
    /* Gelesen wird, was dasteht: Handschrift, eine PDF-Seite, ein Hintergrundbild ODER ein eingefügtes Bild (ein Foto, ein Screenshot).
       Eine Seite, auf der nur ein Bild liegt, wurde hier früher abgewiesen, bevor irgendetwas gelesen wurde. */
    const istPdf = !!(window.PdfSeiten && PdfSeiten.hat(page)) || !!page.bgImg;
    const hatBild = ((page && page.objects) || []).some(o => o && o.kind === 'image' && o.src && o.w >= 40 && o.h >= 20);
    if (!istPdf && !hatBild && !HandschriftLayout.seitenAuswahl(strichListe(page)).teile.length) { toast(t('hsSeiteLeer')); return; }
    /* Hat der Nutzer hier etwas verbessert, würde ein neues Lesen es überschreiben. Das darf
       nie still geschehen – er entscheidet. (Das automatische Umwandeln fasst solche Seiten gar nicht an.) */
    const s = schnittstelle();
    const alt = s ? await s.textLesen(nb.id, page.id).catch(() => null) : null;
    if (alt && (alt.zeilen || []).some(z => z.korrigiert) && !await showConfirm(t('hsNeuLesenFrage'))) return;
    toast(t('hsLiestSeite'));
    const r = await lese(nb, page, { mitScan: true });
    if (r.ok) { if (window.HandschriftBlatt) HandschriftBlatt.zeige(page, r.eintrag); else zeigeText(r.eintrag, page); return; }
    toast(r.art === 'leer' ? t('hsSeiteLeer') : fehlerText(r.art), r.art !== 'leer');
  }

  // ── Zweiter Blick: KI-Prüfung und zweite Lesung ─────────────────────
  /* Beides schickt etwas an den Anbieter, deshalb nur auf Klick und nur, wenn die
     Funktion eingeschaltet ist. Beides ändert den Text NICHT: es kommen Hinweise
     dazu, und der Nutzer entscheidet. Alte Hinweise derselben Art werden ersetzt,
     sonst stünde nach dem zweiten Klick jeder doppelt da. */
  let _aktuell = null;                 // { eintrag, page } im offenen Fenster

  function ersetzeHinweise(eintrag, art, neue) {
    eintrag.hinweise = (eintrag.hinweise || []).filter(h => h.art !== art).concat(neue);
  }

  async function kiPruefen() {
    const s = schnittstelle();
    if (!_aktuell || !s || _beschaeftigt || !aktiv()) return;
    const { eintrag, page } = _aktuell;
    const nb = getNb();
    if (fremd(nb)) return;
    _beschaeftigt = true;
    toast(t('hsKiLaeuft'));
    try {
      // Gedruckter Text aus der Textebene ist nicht verlesen und bleibt hier
      const geprueft = (eintrag.zeilen || []).filter(z => z.quelle !== 'pdf');
      if (!geprueft.length) { toast(t('hsKiNichts')); return; }
      const r = await s.kiPruefen(geprueft.map(z => z.text || ''));
      if (!r || !r.ok) { toast(fehlerText(r && r.art), true); return; }
      const neue = r.funde.map(f => ({
        zeileId: geprueft[f.zeile - 1].id, art: 'ki', stufe: 'unsicher',
        text: t('hsKiFund').replace('{stelle}', f.stelle).replace('{vorschlag}', f.vorschlag) + (f.grund ? ' – ' + f.grund : ''),
        stelle: f.stelle, optionen: f.vorschlag ? [f.vorschlag] : []
      }));
      ersetzeHinweise(eintrag, 'ki', neue);
      if (!neue.length) toast(t('hsKiNichts'));
      await speichere(nb, page, eintrag);
      zeigeText(eintrag, page);
    } finally {
      _beschaeftigt = false;
    }
  }

  const ohneLeerraum = (x) => String(x || '').replace(/[\s$]/g, '');

  /* Die zweite Lesung liest die GANZE Seite noch einmal, mit einem anderen Modell,
     und vergleicht die auffälligen Abschnitte. Zugeordnet wird über die Nummer der
     Aufgabe, wo sie eindeutig ist – sonst über die Stelle in der Liste. */
  async function zweiteLesung() {
    const s = schnittstelle();
    if (!_aktuell || !s || _beschaeftigt || !aktiv()) return;
    const { eintrag, page } = _aktuell;
    const nb = getNb();
    if (fremd(nb)) return;
    if (eintrag.format !== 2) { toast(t('hsAltesFormat'), true); return; }
    // Ein Scan wurde mit dem Hintergrund gelesen; die zweite Lesung sähe nur die Striche
    if ((eintrag.zeilen || []).some(z => z.quelle === 'scan')) { toast(t('hsZweitNichtScan'), true); return; }
    const auffaellig = new Set((eintrag.hinweise || []).filter(h => h.art !== 'zweite').map(h => h.zeileId));
    if (!auffaellig.size) { toast(t('hsZweitNichts')); return; }

    // Die Bilder entstehen neu aus den Strichen – das geht nur, solange die Seite unverändert ist
    const strokes = strichListe(page);
    if (eintrag.stand !== fingerabdruck(strokes, page)) { toast(t('hsTextVeraltet'), true); return; }
    const auswahl = HandschriftLayout.seitenAuswahl(strokes);
    if (!auswahl.teile.length || auswahl.teile.length > MAX_TEILE) return;

    _beschaeftigt = true;
    toast(t('hsLiestSeite'));
    try {
      const r = await s.lies(seiteAlsBilder(strokes, auswahl), { art: 'abschnitte', zweite: true });
      if (!r || !r.ok) { toast(fehlerText(r && r.art), true); return; }
      const neu = r.abschnitte || [];
      const neue = [];
      eintrag.zeilen.filter(z => z.quelle !== 'pdf' && z.quelle !== 'bild').forEach((z, i) => {
        if (!auffaellig.has(z.id)) return;
        const gleicheNummer = z.nummer ? neu.filter(n => n.nummer === z.nummer) : [];
        const partner = gleicheNummer.length === 1 ? gleicheNummer[0] : neu[i];
        if (!partner) return;
        neue.push(ohneLeerraum(z.text) === ohneLeerraum(partner.text)
          ? { zeileId: z.id, art: 'zweite', stufe: 'hinweis', text: t('hsZweitGleich').replace('{modell}', r.modell) }
          : { zeileId: z.id, art: 'zweite', stufe: 'unsicher',
              text: t('hsZweitAnders').replace('{modell}', r.modell).replace('{text}', partner.text || '[?]'),
              optionen: partner.text ? [partner.text] : [] });
      });
      ersetzeHinweise(eintrag, 'zweite', neue);
      await speichere(nb, page, eintrag);
      zeigeText(eintrag, page);
    } finally {
      _beschaeftigt = false;
    }
  }

  // ── Anzeigen ────────────────────────────────────────────────────────
  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text != null) e.textContent = text;          // nie innerHTML: der Text kommt aus einem Modell
    return e;
  }

  /* ── Formeln gesetzt, wie man sie schreibt ───────────────────────────
     Die Erkennung liefert LaTeX ($\frac{43}{9165}$). Angezeigt wird es mit
     KaTeX (lib/katex.min.js, wie die Formeln im Heft): mit Bruchstrich,
     Wurzel und Index. Schrift ausserhalb der Formeln bleibt reiner Text.

     KaTeX läuft mit trust: false – \href, \url, \includegraphics und \html…
     gehen damit nicht, und eine Formel aus einem Modell kann weder einen
     Verweis noch ein Bild in die Oberfläche bringen. maxExpand und maxSize
     halten eine absichtlich riesige Formel klein. Geht etwas schief oder
     fehlt KaTeX, steht die lesbare Kurzform da (core/handschriftFormel.js). */
  function formelElement(text, marken, beiKlick) {
    const box = el('div', 'hs-zeile-text');
    /* Marken: Hinweise, die unterstrichen werden sollen (nur auf dem Blatt neben der Seite). Eine Marke mit
       Stelle unterstreicht genau diese Stelle; steht sie nicht in einem Stück (oder gar nicht angegeben),
       gilt sie für den ganzen Abschnitt. Ein Klick meldet die Hinweise der Stelle an `beiKlick`. */
    const offen = (marken || []).filter(h => h?.stelle);
    const ganze = (marken || []).filter(h => h && !h.stelle);
    const markiere = (e, hinweise) => {
      const schlimm = hinweise.some(h => h.stufe === 'passt-nicht');
      e.className += ' hs-markiert' + (schlimm ? ' hs-markiert-schlimm' : '');
      e.addEventListener('click', (ev) => { if (ev?.stopPropagation) ev.stopPropagation(); if (beiKlick) beiKlick(e, hinweise); });
    };
    for (const t of HandschriftFormel.teile(text || '[?]')) {
      if (t.art === 'text') {
        // Mehrere Stellen in einem Stück: von links nach rechts, jede Stelle einmal
        let rest = t.inhalt;
        for (;;) {
          let beste = null, ab = Infinity;
          for (const h of offen) { const i = rest.indexOf(h.stelle); if (i >= 0 && i < ab) { ab = i; beste = h; } }
          if (!beste) break;
          if (ab > 0) box.appendChild(el('span', '', rest.slice(0, ab)));
          const m = el('span', '', beste.stelle);
          markiere(m, [beste]);
          box.appendChild(m);
          offen.splice(offen.indexOf(beste), 1);
          rest = rest.slice(ab + beste.stelle.length);
        }
        if (rest) box.appendChild(el('span', '', rest));
        continue;
      }
      const span = el('span', t.block ? 'hs-formel hs-formel-block' : 'hs-formel');
      const hier = offen.filter(h => t.inhalt.includes(h.stelle));
      if (hier.length) { markiere(span, hier); hier.forEach(h => offen.splice(offen.indexOf(h), 1)); }
      try {
        if (typeof katex === 'undefined') throw new Error('kein KaTeX');
        katex.render(t.inhalt, span, { displayMode: !!t.block, throwOnError: true, strict: false, trust: false, maxExpand: 200, maxSize: 20 });
      } catch (e) {
        span.textContent = HandschriftFormel.alsText('$' + t.inhalt + '$');
      }
      box.appendChild(span);
    }
    // Was keine eigene Stelle hat (oder dessen Stelle über mehrere Stücke läuft), gilt für den ganzen Abschnitt
    const fuerAlle = ganze.concat(offen);
    if (fuerAlle.length) { markiere(box, fuerAlle); box.className += ' hs-markiert-ganz'; }
    return box;
  }

  let _angezeigt = '';

  function zeigeText(eintrag, page) {
    const liste = E('hs-text-liste');
    const info = E('hs-text-info');
    liste.textContent = '';
    info.textContent = '';

    const nachZeile = new Map();
    for (const h of eintrag.hinweise || []) {
      if (!nachZeile.has(h.zeileId)) nachZeile.set(h.zeileId, []);
      nachZeile.get(h.zeileId).push(h);
    }
    for (const z of eintrag.zeilen || []) {
      const zeile = el('div', 'hs-zeile');
      zeile.appendChild(formelElement(z.text));
      if (z.kontext) zeile.appendChild(el('div', 'hs-zeile-art', t(z.kontext === 'kasten' ? 'hsKontextKasten' : 'hsKontextTabelle')));
      for (const h of nachZeile.get(z.id) || []) {
        // Ein Hinweis der KI kann LaTeX zitieren („273,14\Omega") – lesbar machen
        zeile.appendChild(el('div', 'hs-hinweis hs-stufe-' + String(h.stufe).replace(/[^a-z-]/g, ''), '⚠ ' + HandschriftFormel.alsText(h.text)));
      }
      liste.appendChild(zeile);
    }

    const datum = new Date(eintrag.zeit);
    info.appendChild(el('div', '', t('hsTextInfo')
      .replace('{modell}', eintrag.modell || '?')
      .replace('{datum}', isNaN(datum) ? '' : datum.toLocaleString(Settings.get('language') || 'de'))));
    if (page && eintrag.stand && eintrag.stand !== fingerabdruck(strichListe(page), page)) {
      info.appendChild(el('div', 'hs-stufe-passt-nicht', t('hsTextVeraltet')));
    }
    if ((eintrag.bloecke || []).length) {
      info.appendChild(el('div', '', t('hsTextBloecke').replace('{n}', String(eintrag.bloecke.length))));
    }
    if (eintrag.vollstaendig === false) info.appendChild(el('div', 'hs-stufe-passt-nicht', t('hsTextUnvollstaendig')));
    info.appendChild(el('div', 'hs-text-warnung', t('hsTextWarnung')));

    /* Abschnitte durch eine Leerzeile getrennt – so bleiben sie beim Einfügen erkennbar.
       Kopiert wird die lesbare Form (R₂₃ = 43/9165), nicht LaTeX: eingefügt wird
       meist in eine Nachricht oder ein Dokument, und dort stünde sonst \frac{43}{9165}. */
    _angezeigt = (eintrag.zeilen || []).map(z => HandschriftFormel.alsText(z.text || '')).join(eintrag.format === 2 ? '\n\n' : '\n');
    _aktuell = { eintrag, page };
    // Ein zweiter Blick schickt etwas hinaus – nur, wenn eingeschaltet und das Heft mir gehört
    const darf = aktiv() && !fremd(getNb());
    E('hs-text-ki').style.display = darf ? '' : 'none';
    E('hs-text-zweit').style.display = darf ? '' : 'none';
    E('hs-text-ki').title = t('hsKostetAnfrage');
    E('hs-text-zweit').title = t('hsKostetAnfrage');
    zeigeFenster(ov);
  }

  async function zeigeGespeichert(page) {
    const nb = getNb();
    const s = schnittstelle();
    if (fremd(nb) || !s || !page) return;
    const eintrag = await s.textLesen(nb.id, page.id).catch(() => null);
    if (eintrag) zeigeText(eintrag, page);
  }

  // ── Das Menü der Seite ──────────────────────────────────────────────
  /** Wird von showPgCtxMenu (ui/contextMenu.js) aufgerufen, bevor das Menü aufgeht. */
  async function menue(page) {
    const nb = getNb();
    const erlaubt = !fremd(nb) && !S.readOnly;
    // In den Einstellungen unter „Iris" einzeln abschaltbar (irisHandschriftAus) – Gelesenes bleibt abrufbar
    menueLesen.style.display = erlaubt && aktiv() && Settings.get('irisHandschriftAus') !== true ? 'block' : 'none';
    menueZeigen.style.display = 'none';
    menueBlatt.style.display = 'none';
    const s = schnittstelle();
    if (!erlaubt || !s || !page) return;
    // Ein vorhandener Text bleibt abrufbar, auch wenn die Funktion inzwischen aus ist
    const da = await s.textLesen(nb.id, page.id).catch(() => null);
    if (da && _pgCtxPage === page) { menueZeigen.style.display = 'block'; menueBlatt.style.display = 'block'; }
  }

  menueLesen.addEventListener('click', () => { hidePgCtxMenu(); liesSeite(_pgCtxPage); });
  menueZeigen.addEventListener('click', () => { hidePgCtxMenu(); zeigeGespeichert(_pgCtxPage); });

  E('hs-text-ki').addEventListener('click', kiPruefen);
  E('hs-text-zweit').addEventListener('click', zweiteLesung);
  E('hs-text-zu').addEventListener('click', () => { ov.close(); E('hs-text-liste').textContent = ''; _angezeigt = ''; _aktuell = null; });
  ov.addEventListener('click', (e) => { if (e.target === ov) E('hs-text-zu').click(); });
  E('hs-text-kopieren').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(_angezeigt); toast(t('hsKopiert')); }
    catch (err) { toast(fehlerText('unbekannt'), true); }
  });

  // ── Text verbessern (vom Blatt neben der Seite aus) ──────────────────
  /* Der Nutzer darf den ganzen erkannten Text selbst richtigstellen. Das Original des
     Modells bleibt im Eintrag (`original`), damit er es zurückholen kann; ein neues Lesen
     und das automatische Umwandeln fassen eine korrigierte Seite nicht still an (siehe
     lese/liesSeite). Die Rechenprüfung läuft für den neuen Text neu. Hier geht nichts an
     einen Anbieter. */
  const MAX_ABSCHNITT = 8000;      // wie in main.js (baueTextEintrag)
  const glatt = (x) => String(x == null ? '' : x).replace(/\r\n?/g, '\n').trim();

  const hinweisSchluessel = (h) => h.zeileId + '|' + h.art + '|' + h.text;

  /**
   * Nach einer Änderung stimmen Reihenfolge und Hinweise nicht mehr. Die Rechenprüfung läuft für
   * alles neu; die Funde der KI und der zweiten Lesung bleiben bei den Abschnitten, die sich nicht
   * geändert haben (`geaendert`: Kennungen). Was der Nutzer als „so lassen" erledigt hat, bleibt erledigt.
   */
  function ordneNeu(eintrag, geaendert) {
    const zeilen = eintrag.zeilen || [];
    const da = new Set(zeilen.map(z => z.id));
    const zeileVon = new Map(zeilen.map(z => [z.id, z]));
    /* Ein Fund der KI bleibt, solange seine Stelle noch im Text steht – auch in einem Abschnitt, der sich sonst geändert hat: wer einen von
       drei Funden annimmt, soll die beiden anderen nicht verlieren. Ein Fund für den ganzen Abschnitt (ohne Stelle) gilt nur für den alten Text. */
    const ruhig = (h) => (h.art === 'ki' || h.art === 'zweite' || h.art === 'abgleich') && da.has(h.zeileId)
      && (!(geaendert?.has(h.zeileId)) || (!!h.stelle && String(zeileVon.get(h.zeileId).text).includes(h.stelle)));
    const alt = eintrag.hinweise || [];
    const erledigt = new Set(alt.filter(h => h.erledigt).map(hinweisSchluessel));
    eintrag.reihenfolge = zeilen.map((_, i) => ({ art: 'abschnitt', nr: i }));
    eintrag.hinweise = alt.filter(ruhig).concat(pruefeAbschnitte(zeilen))
      .map(h => (erledigt.has(hinweisSchluessel(h)) ? { ...h, erledigt: true } : h));
  }

  /** Das Original des Modells, einmal – bei der ersten Änderung, nicht bei jeder. */
  function sichereOriginal(eintrag) {
    if (eintrag.original?.length) return;
    eintrag.original = (eintrag.zeilen || []).map(z => ({ id: z.id, nummer: z.nummer || '', text: z.text, quelle: z.quelle || 'hand', gebiet: z.gebiet || null }));
  }

  /**
   * @param {string} neuerText  der ganze Text der Seite; Leerzeilen trennen die Abschnitte
   * @returns {Promise<{ok:true}|{ok:false, art:string}>}
   */
  async function korrigiereSeite(eintrag, page, neuerText) {
    const nb = getNb();
    if (!eintrag || !page || fremd(nb)) return { ok: false, art: 'anfrage' };
    const teile = glatt(neuerText).split(/\n{2,}/).map(x => x.trim()).filter(Boolean);
    if (!teile.length || teile.some(x => x.length > MAX_ABSCHNITT)) return { ok: false, art: 'anfrage' };
    const alt = eintrag.zeilen || [];
    if (teile.join('\n\n') === alt.map(z => glatt(z.text)).join('\n\n')) return { ok: true };   // nichts geändert

    sichereOriginal(eintrag);
    const geaendert = new Set();
    if (teile.length === alt.length) {
      // Gleich viele Abschnitte: jeder behält seinen Platz, nur die geänderten gelten als verbessert
      alt.forEach((z, i) => { if (teile[i] !== glatt(z.text)) { z.text = teile[i]; z.korrigiert = true; geaendert.add(z.id); } });
    } else {
      delete eintrag.folge; eintrag.anker = [];             // die Abschnitte sind neu: die Reihenfolge des Modells passt nicht mehr
      eintrag.zeilen = teile.map((text, i) => ({
        id: 'k' + (i + 1), nummer: '', text, kontext: null, bbox: {}, gebiet: null, strichIds: [], korrigiert: true, original: '', quelle: 'hand'
      }));
    }
    ordneNeu(eintrag, geaendert);
    await speichere(nb, page, eintrag);
    if (window.HandschriftBlatt) HandschriftBlatt.aktualisiere(page, eintrag);
    return { ok: true };
  }

  /**
   * Der Nutzer hat bei einem unterstrichenen Hinweis gewählt. `option` ist der Text, der an die Stelle
   * kommt (oder, ohne Stelle, an die Stelle des ganzen Abschnitts); `null` heisst „so lassen": der Hinweis
   * gilt als erledigt, der Text bleibt.
   */
  async function waehleOption(eintrag, page, hinweis, option) {
    const nb = getNb();
    if (!eintrag || !page || !hinweis || fremd(nb)) return { ok: false, art: 'anfrage' };
    const h = (eintrag.hinweise || []).find(x => hinweisSchluessel(x) === hinweisSchluessel(hinweis));
    const z = (eintrag.zeilen || []).find(x => x.id === hinweis.zeileId);
    if (!h || !z) return { ok: false, art: 'anfrage' };
    if (option == null) {
      h.erledigt = true;
    } else {
      const entfernen = option === '∅';                                  // „Entfernen": die Stelle fällt weg
      const neu = entfernen ? '' : String(option);
      let text;
      if (h.stelle) {
        const i = String(z.text).indexOf(h.stelle);
        if (i < 0) return { ok: false, art: 'anfrage' };                  // der Text hat sich inzwischen geändert
        const davor = z.text.slice(0, i), danach = z.text.slice(i + h.stelle.length);
        // Beim Entfernen keine doppelten Leerzeichen hinterlassen
        text = entfernen ? davor.replace(/[ \t]+$/, '') + (davor && danach && !/^\s/.test(danach) && !/\s$/.test(davor) ? ' ' : '') + danach.replace(/^[ \t]+/, '') : davor + neu + danach;
      } else {
        text = neu;
      }
      if (!glatt(text) || text.length > MAX_ABSCHNITT) return { ok: false, art: 'anfrage' };
      sichereOriginal(eintrag);
      z.text = glatt(text);
      z.korrigiert = true;
      ordneNeu(eintrag, new Set([z.id]));
    }
    await speichere(nb, page, eintrag);
    if (window.HandschriftBlatt) HandschriftBlatt.aktualisiere(page, eintrag);
    return { ok: true };
  }

  /** Holt den Text des Modells zurück und rechnet die Prüfung neu. */
  async function zuruecksetzenSeite(eintrag, page) {
    const nb = getNb();
    if (!eintrag || !page || fremd(nb) || !(eintrag.original?.length)) return { ok: false, art: 'anfrage' };
    eintrag.zeilen = eintrag.original.map(o => ({
      id: o.id, nummer: o.nummer || '', text: o.text, kontext: null, bbox: {}, gebiet: o.gebiet || null, strichIds: [],
      korrigiert: false, original: '', quelle: o.quelle || 'hand'
    }));
    eintrag.original = [];
    ordneNeu(eintrag, new Set(eintrag.zeilen.map(z => z.id)));
    await speichere(nb, page, eintrag);
    if (window.HandschriftBlatt) HandschriftBlatt.aktualisiere(page, eintrag);
    return { ok: true };
  }

  // ── Das Blatt neben der Seite ───────────────────────────────────────
  menueBlatt.addEventListener('click', () => { hidePgCtxMenu(); if (window.HandschriftBlatt) HandschriftBlatt.umschalten(_pgCtxPage); });

  window.HandschriftSeite = {
    menue, liesSeite, lese, fingerabdruck, kiPruefen, zweiteLesung, zeigeText,
    korrigiereSeite, zuruecksetzenSeite, waehleOption, formelElement, hinweisSchluessel, abbildungenAusGebieten, vorschau, strichListe, lesbar, el
  };
})();
