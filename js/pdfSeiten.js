/* ══════════════════════════════════════════════════════════════════════
   ⚠  ERZEUGTE DATEI – NICHT HIER BEARBEITEN

   Wortgleiche Kopie von src/core/pdfSeiten.js. Die App wird ohne den
   Ordner website/ ausgeliefert (siehe electron-builder.config.js),
   deshalb braucht die Website ein eigenes Exemplar.

   Änderungen gehören nach src/core/pdfSeiten.js. Danach:
       npm run sync-share
   Vor dem Veröffentlichen der Website läuft das von selbst.
   ══════════════════════════════════════════════════════════════════════ */

'use strict';

/* ══════════════════════════════════════════════════════════════════════
   PDF-SEITEN IM HEFT

   >>> Warum eine Seite kein Bild mehr ist <<<
   Ein eingefügtes PDF wurde bisher beim Import einmal zu JPEGs gerechnet
   – anderthalbfache Größe, Güte 0,65 – und die Datei danach weggeworfen.
   Damit stand für jede Seite ein für alle Mal fest, wie scharf sie sein
   kann: 892 Bildpunkte für ein A4-Blatt, das auf einem Schirm mit dpr
   1,5 schon bei 100 % 1191 bräuchte. Beim Zoomen wurde es schlimmer, im
   Ausdruck blieben 108 dpi, und zurücknehmen liess sich nichts – das
   Original war weg.

   Jetzt liegt das PDF EINMAL im Heft, und eine Seite ist nur noch ein
   Verweis darauf:

     nb.pdfs = { "<kennung>": { name, daten } }   daten = base64, ohne Kopf
     page.pdfRef = { datei: "<kennung>", seite: 3 }

   Gezeichnet wird beim Ansehen, in der Auflösung, die der Zoom gerade
   verlangt – dieselbe Rechnung wie für die Handschrift daneben
   (getCanvasDpr, core/zoom.js). Zoomt jemand hinein, wird die Seite neu
   gezeichnet statt aufgezogen.

   Nebenbei wird das Heft kleiner: ein Skript mit Vektortext trägt seine
   300 Seiten in wenigen Megabyte, die 300 JPEGs waren 45.

   ── Was NACH AUSSEN geht, bleibt ein Bild ──────────────────────────
   Freigabe, Live-Bearbeitung, Word- und PDF-Export lesen weiterhin
   page.bgImg. Für sie wird die Seite vorher gezeichnet (materialisiere,
   bild). Der Empfänger eines geteilten Hefts, die Web-Ansicht und ein
   älterer Stand der App brauchen dafür nichts zu wissen – und der
   Empfänger bekommt dabei mehr Punkte als früher, nicht weniger.

   ── Ältere Hefte ───────────────────────────────────────────────────
   Wer schon PDF-Seiten hat, behält sie: eine Seite mit `bgImg` und ohne
   `pdfRef` läuft überall den alten Weg. Nachschärfen lässt sie sich
   nicht – dafür fehlt das Original.
   ══════════════════════════════════════════════════════════════════════ */

const PdfSeiten = {
  /* Höchstens dreifache Auflösung. getCanvasDpr() geht bis 6; ein ganzes
     Blatt in dieser Feinheit wären 4764 × 6740 Punkte, also gut 120 MB –
     je Seite, und es sind immer mehrere geladen. Bei 3 liegt eine
     PDF-Seite in derselben Größenordnung wie die Zeichenfläche darüber. */
  MAX_FEINHEIT: 3,

  /* Womit eine Seite für Ausdruck und Word gerechnet wird. 3 × 794 sind
     2382 Punkte auf 210 mm, also rund 290 dpi – Druckauflösung. */
  DRUCK_FEINHEIT: 3,

  /* Und was ein geteiltes Dokument bekommt. Weniger als für den Druck,
     weil es über die Leitung geht und beim anderen im Speicher liegt –
     aber immer noch fast doppelt so viel wie die 892 Punkte von früher. */
  FREIGABE_FEINHEIT: 2,

  _docs: new Map(),     // "heftId/pdfId" -> Promise<pdf.js-Dokument>
  _nbId: null,

  /** Beim Heftwechsel: die Dokumente des vorigen Hefts freigeben. */
  reset(nbId) {
    if (String(nbId || '') === String(this._nbId || '')) return;
    for (const p of this._docs.values()) {
      Promise.resolve(p).then(d => { try { d?.destroy(); } catch (err) { /* egal */ } },
        () => { /* nie geladen */ });
    }
    this._docs.clear();
    this._nbId = nbId ? String(nbId) : null;
  },

  /** Hat diese Seite ihr Bild aus einem PDF im Heft? */
  hat(page) {
    return !!(page?.pdfRef?.datei);
  },

  /**
   * Legt ein PDF ins Heft und gibt seine Kennung zurück.
   *
   * Dieselbe Datei zweimal einzufügen legt sie nicht zweimal ab – bei
   * einem Buch wäre das der Unterschied zwischen 40 und 80 MB. Verglichen
   * wird der Inhalt, nicht der Name: derselbe Scan unter zwei Namen ist
   * dieselbe Datei.
   */
  lege(nb, base64, name) {
    if (!nb || !base64) return '';
    if (!nb.pdfs || typeof nb.pdfs !== 'object') nb.pdfs = {};
    for (const [id, eintrag] of Object.entries(nb.pdfs)) {
      if (eintrag && eintrag.daten === base64) return id;
    }
    const id = (typeof uid === 'function' ? uid() : 'p' + Date.now().toString(36));
    nb.pdfs[id] = { name: String(name || '').slice(0, 120), daten: base64 };
    return id;
  },

  /**
   * Räumt PDFs weg, auf die keine Seite mehr zeigt.
   *
   * Ohne das bliebe ein 40-MB-Buch für immer im Heft, nachdem seine
   * Seiten gelöscht wurden – unsichtbar, aber bei jedem Speichern und
   * jedem Abgleich dabei.
   */
  raeumeAuf(nb) {
    if (!nb || !nb.pdfs) return;
    const gebraucht = new Set();
    for (const p of (nb.pages || [])) {
      if (this.hat(p)) gebraucht.add(String(p.pdfRef.datei));
    }
    let weg = 0;
    for (const id of Object.keys(nb.pdfs)) {
      if (!gebraucht.has(id)) { delete nb.pdfs[id]; weg++; }
    }
    if (weg) console.log('[PDF-Seite]', weg, 'nicht mehr gebrauchte Datei(en) weggeräumt');
    if (!Object.keys(nb.pdfs).length) delete nb.pdfs;
  },

  /** Das pdf.js-Dokument zu einer Kennung – beim ersten Bedarf geladen. */
  doc(nb, pdfId) {
    if (!nb || !pdfId || typeof pdfjsLib === 'undefined') return Promise.resolve(null);
    this.reset(nb.id);
    const schluessel = String(nb.id) + '/' + String(pdfId);
    if (this._docs.has(schluessel)) return this._docs.get(schluessel);

    const eintrag = nb.pdfs && nb.pdfs[pdfId];
    if (!eintrag || !eintrag.daten) return Promise.resolve(null);

    const geladen = (async () => {
      /* Eine eigene Kopie der Bytes: pdf.js darf den Puffer übernehmen
         und leeren, und die Zeichenkette im Heft brauchen wir noch. */
      const roh = window.atob(eintrag.daten);
      const bytes = new Uint8Array(roh.length);
      for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
      // Kein eval – die Begruendung steht in core/importExport.js
      return pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise;
    })();

    this._docs.set(schluessel, geladen);
    geladen.catch(err => {
      console.warn('[PDF-Seite] Datei nicht lesbar:', err?.message || err);
      this._docs.delete(schluessel);
    });
    return geladen;
  },

  /** Wie fein gezeichnet wird – der Zoom steckt schon darin. */
  feinheit() {
    const roh = (typeof getCanvasDpr === 'function') ? getCanvasDpr() : 2.5;
    return Math.min(roh, this.MAX_FEINHEIT);
  },

  /**
   * Zeichnet die Seite in die Hintergrundfläche ihres Seiten-Elements.
   *
   * >>> Warum eine zweite Fläche und kein Austausch der ersten <<<
   * Eine Leinwand zu vergrössern löscht sie. Beim Zoomen stünde das
   * Blatt deshalb einen Augenblick leer da, und zwar genau in dem
   * Moment, in dem man hinsieht. Gezeichnet wird darum daneben, und erst
   * die fertige Fläche tritt an die Stelle der alten.
   */
  async zeichne(pgEl, page) {
    if (!pgEl || !this.hat(page)) return;
    const alt = pgEl.querySelector('canvas.j-page-bgcanvas');
    if (!alt) return;

    const nb = typeof getNb === 'function' ? getNb() : null;
    if (!nb) return;

    const breiteCss = page.w || CFG.PAGE_W;
    const ziel = Math.round(breiteCss * this.feinheit());
    // Steht schon in dieser Feinheit da: dann gibt es nichts zu tun
    if (alt.width && Math.abs((alt._beiBreite || 0) - ziel) < 8) return;

    /* Wer zuletzt kam, gewinnt. Beim schnellen Zoomen laufen sonst zwei
       Aufträge, und der langsamere überschreibt am Ende den neueren. */
    const marke = (pgEl._pdfMarke = (pgEl._pdfMarke || 0) + 1);

    try {
      const doc = await this.doc(nb, page.pdfRef.datei);
      if (!doc || marke !== pgEl._pdfMarke) return;

      const nr = Math.min(Math.max(1, Number(page.pdfRef.seite) || 1), doc.numPages);
      const seite = await doc.getPage(nr);
      if (marke !== pgEl._pdfMarke) return;

      const roh = seite.getViewport({ scale: 1 });
      const viewport = seite.getViewport({ scale: ziel / roh.width });

      const neu = document.createElement('canvas');
      neu.className = alt.className;
      neu.style.cssText = alt.style.cssText;
      neu.width = Math.max(1, Math.round(viewport.width));
      neu.height = Math.max(1, Math.round(viewport.height));

      const ctx = neu.getContext('2d');
      /* Weiss unterlegen: ein PDF färbt nur, was daraufsteht, und eine
         leere Leinwand ist durchsichtig – das Papiermuster schiene sonst
         durch die Seite. */
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, neu.width, neu.height);
      await seite.render({ canvasContext: ctx, viewport }).promise;
      if (marke !== pgEl._pdfMarke) return;

      neu._beiBreite = ziel;
      alt.replaceWith(neu);
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') return;
      console.warn('[PDF-Seite] Seite nicht gezeichnet:', err?.message || err);
    }
  },

  /**
   * Gibt die Fläche einer weit entfernten Seite frei.
   *
   * Dasselbe Verfahren wie bei den Zeichenflächen (core/pageCanvas.js):
   * das Element bleibt stehen, damit sich am Layout nichts ändert, nur
   * die Bildpunkte verschwinden.
   */
  entlaste(pgEl) {
    const c = pgEl && pgEl.querySelector('canvas.j-page-bgcanvas');
    if (!c || !c.width) return;
    pgEl._pdfMarke = (pgEl._pdfMarke || 0) + 1;   // laufende Aufträge verwerfen
    c.width = 0;
    c.height = 0;
    c._beiBreite = 0;
  },

  /**
   * Ein Bild dieser Seite, als data-URL – für alles, was kein PDF lesen
   * kann: Ausdruck, Word, Freigabe, Live-Bearbeitung.
   *
   * @param {number} feinheit  Bildpunkte je Punkt der Heftseite
   */
  async bild(nb, page, feinheit) {
    if (!this.hat(page)) return page?.bgImg ? page.bgImg : '';
    const doc = await this.doc(nb, page.pdfRef.datei);
    if (!doc) return '';

    const nr = Math.min(Math.max(1, Number(page.pdfRef.seite) || 1), doc.numPages);
    const seite = await doc.getPage(nr);
    const roh = seite.getViewport({ scale: 1 });
    const breiteCss = page.w || CFG.PAGE_W;
    const viewport = seite.getViewport({ scale: (breiteCss * feinheit) / roh.width });

    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(viewport.width));
    c.height = Math.max(1, Math.round(viewport.height));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    await seite.render({ canvasContext: ctx, viewport }).promise;

    /* JPEG mit ordentlicher Güte statt der früheren 0,65: bei Text
       erzeugt eine niedrige Güte Ringe an den Buchstabenkanten, und
       genau die liest man als „unscharf", auch wenn die Auflösung
       stimmt. Derselbe Wert wie beim Verkleinern eingefügter Bilder
       (core/importExport.js). */
    return c.toDataURL('image/jpeg', 0.82);
  },

  /**
   * Der gedruckte Text einer PDF-Seite aus der Textebene des PDFs – lokal, ohne Anbieter.
   * Die Stücke kommen in Seiteneinheiten (wie die Striche der Seite), y ist die Oberkante.
   * Gruppiert wird in core/handschriftPdf.js.
   *
   * @returns {Promise<Array<{str:string,x:number,y:number,w:number,h:number}>|null>}
   *   null, wenn die Seite kein PDF-Verweis ist oder die Datei fehlt
   */
  async textStuecke(nb, page) {
    if (!this.hat(page)) return null;
    const doc = await this.doc(nb, page.pdfRef.datei);
    if (!doc) return null;
    const nr = Math.min(Math.max(1, Number(page.pdfRef.seite) || 1), doc.numPages);
    const seite = await doc.getPage(nr);
    const roh = seite.getViewport({ scale: 1 });
    const mass = (page.w || CFG.PAGE_W) / roh.width;
    const viewport = seite.getViewport({ scale: mass });
    const inhalt = await seite.getTextContent();
    const aus = [];
    for (const it of inhalt.items) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue;
      // Ursprung der Schrift (Grundlinie links) im Seitenraum; die Höhe aus der Schriftgrösse
      const m = pdfjsLib.Util.transform(viewport.transform, it.transform);
      const h = Math.hypot(m[2], m[3]);
      aus.push({ str: it.str, x: m[4], y: m[5] - h, w: (it.width || 0) * mass, h });
    }
    return aus;
  },

  /**
   * Die Abbildungen einer PDF-Seite als Rechtecke in Seiteneinheiten: alles, was kein Papier und kein
   * Text ist (siehe core/handschriftPdf.js, flaechen). Die Seite wird gezeichnet, der Text aus der
   * Textebene übermalt, und die Reste werden zu Flächen. Lokal, nichts geht hinaus.
   *
   * @param {Array} stuecke  die Textstücke der Seite (textStuecke)
   * @returns {Promise<Array<{x0,y0,x1,y1}>>} leer, wenn die Seite keine hat oder nicht zu zeichnen ist
   */
  async abbildungen(nb, page, stuecke, dbg, rand) {
    if (!window.HandschriftPdf) return [];
    const grund = await this.grundBild(nb, page, 1);
    if (!grund) return [];
    /* Gelesen wird das Bild in SEINER Grösse. Die Seite (page.h) kann ein paar Punkte von dem abweichen, was das PDF
       rechnet; das Bild in die Seitenhöhe zu ziehen verzerrte es, und die Text-Übermalung läge daneben (so gefunden:
       am echten PDF lagen alle Funde ~5 % zu tief). f rechnet Bildpunkte in Seiteneinheiten um, gleichmässig. */
    const B = grund.img.naturalWidth || grund.img.width, H = grund.img.naturalHeight || grund.img.height;
    const f = B / grund.w;
    const c = document.createElement('canvas');
    c.width = B; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(grund.img, 0, 0);
    const px = ctx.getImageData(0, 0, B, H).data;

    // Der Grund der Seite: die häufigste Farbe (meist Weiss, bei einer Folie auch Farbig)
    const zaehler = new Map();
    for (let i = 0; i < px.length; i += 4 * 97) {
      const k = (px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4);
      zaehler.set(k, (zaehler.get(k) || 0) + 1);
    }
    let bk = 0, bn = -1;
    for (const [k, n] of zaehler) if (n > bn) { bn = n; bk = k; }
    const gr = ((bk >> 8) << 4) + 8, gg = (((bk >> 4) & 15) << 4) + 8, gb = ((bk & 15) << 4) + 8;

    // Der Text wird übermalt: dort zählt kein Bildpunkt. Aus der Textebene sind die Rechtecke genau (Rand 3); aus den
    // Boxen eines Modells sind sie nur geschätzt, dort braucht es mehr Rand.
    const r = Number.isFinite(rand) ? rand : 3;
    const text = new Uint8Array(B * H);
    for (const s of stuecke || []) {
      const x0 = Math.max(0, Math.floor((s.x - r) * f)), x1 = Math.min(B, Math.ceil((s.x + s.w + r) * f));
      const y0 = Math.max(0, Math.floor((s.y - r) * f)), y1 = Math.min(H, Math.ceil((s.y + s.h * 1.35 + r) * f));
      for (let y = y0; y < y1; y++) text.fill(1, y * B + x0, y * B + x1);
    }

    const ZELLE = 8, SCHWELLE = 40;
    const gw = Math.ceil(B / ZELLE), gh = Math.ceil(H / ZELLE);
    const belegt = new Uint8Array(gw * gh);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < B; x++) {
        const p = y * B + x;
        if (text[p]) continue;
        const i = p * 4;
        if (Math.abs(px[i] - gr) + Math.abs(px[i + 1] - gg) + Math.abs(px[i + 2] - gb) > SCHWELLE) belegt[((y / ZELLE) | 0) * gw + ((x / ZELLE) | 0)] = 1;
      }
    }
    if (dbg) { dbg.belegt = belegt; dbg.gw = gw; dbg.gh = gh; dbg.zelle = ZELLE; }
    // Eine Fläche, die die ganze Seite füllt (ein Hintergrund), ist keine Abbildung
    return HandschriftPdf.flaechen(belegt, gw, gh, ZELLE, 2)
      .map(r => ({ x0: r.x0 / f, y0: r.y0 / f, x1: r.x1 / f, y1: r.y1 / f }))
      .filter(r => !((r.x1 - r.x0) >= grund.w * 0.98 && (r.y1 - r.y0) >= grund.h * 0.98));
  },

  /**
   * Die Seite als Bild-Element, 1:1 in Seiteneinheiten gezeichnet (für die Doppelansicht).
   * Seiten ohne Hintergrund (nur Handschrift) liefern null.
   *
   * @returns {Promise<{img:HTMLImageElement,w:number,h:number}|null>}
   */
  async grundBild(nb, page, feinheit) {
    if (!page) return null;
    const url = this.hat(page) ? await this.bild(nb, page, feinheit || 1.5) : (page.bgImg || '');
    if (!url) return null;
    const img = new Image();
    await new Promise((ok, nein) => { img.onload = ok; img.onerror = () => nein(new Error('Seitenbild nicht lesbar')); img.src = url; });
    return { img, w: page.w || CFG.PAGE_W, h: page.h || CFG.PAGE_H };
  },

  /**
   * Alle PDF-Seiten eines Hefts als Bilder – in einer Karte, nicht am
   * Heft. Für Ausdruck und Word: die brauchen die Bilder nur für diesen
   * einen Vorgang, und in Druckauflösung dauerhaft an der Seite wären
   * sie genau das, was hier abgeschafft werden sollte.
   */
  async bilderFuer(nb, feinheit) {
    const karte = new Map();
    if (!nb || !Array.isArray(nb.pages)) return karte;
    for (const page of nb.pages) {
      if (!this.hat(page)) continue;
      try {
        const url = await this.bild(nb, page, feinheit || this.DRUCK_FEINHEIT);
        if (url) karte.set(page.id, url);
      } catch (err) {
        console.warn('[PDF-Seite] Seite', page.id, 'nicht gerechnet:', err?.message || err);
      }
    }
    return karte;
  },

  /**
   * Legt allen PDF-Seiten eines Hefts ihr Bild bei.
   *
   * Gebraucht vor allem, was das Heft VERLÄSST. Das Ergebnis bleibt an
   * der Seite stehen: die Live-Bearbeitung vergleicht Seiten über die
   * Länge von bgImg (ui/collab.js), und ein Wert, der sich bei jedem
   * Abgleich neu ergäbe, sähe dort wie eine Änderung aus – jede Seite
   * ginge bei jedem Takt erneut über die Leitung.
   */
  async materialisiere(nb, feinheit) {
    if (!nb || !Array.isArray(nb.pages)) return 0;
    let wie = 0;
    for (const page of nb.pages) {
      if (!this.hat(page) || page.bgImg) continue;
      try {
        const url = await this.bild(nb, page, feinheit || this.FREIGABE_FEINHEIT);
        if (url) { page.bgImg = url; wie++; }
      } catch (err) {
        console.warn('[PDF-Seite] Seite', page.id, 'nicht gerechnet:', err?.message || err);
      }
    }
    if (wie) console.log('[PDF-Seite]', wie, 'Seite(n) als Bild beigelegt');
    return wie;
  }
};

window.PdfSeiten = PdfSeiten;
