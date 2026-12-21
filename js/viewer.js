/* ══════════════════════════════════════════════════════════════════════
   NOTIZBUCH-DARSTELLUNG  ―  gemeinsam genutzt

   Enthält alles, was eine Heftseite zeichnet, und sonst nichts: keine
   Anmeldung, kein Cloud-Zugriff, keine Suche. Dadurch können zwei sehr
   verschiedene Seiten dieselbe Darstellung verwenden:

     dashboard/  – die eigenen Hefte, nur nach Anmeldung
     s/          – ein freigegebenes Heft, ohne Anmeldung lesbar

   Vorher lag das alles in dashboard/dashboard.js. Für die Freigabe-Seite
   hätte es kopiert werden müssen – und kopierte Darstellung läuft
   auseinander (genau daher kam der Fehler mit den PDF-Seiten, die auf der
   Website an der falschen Stelle standen).

   Portiert aus:
     src/app.js             -> buildPageElement()  (appendPageDOM)
     src/canvas/objects.js  -> buildObjectElement() (placeObject)
     src/canvas/drawing.js  -> redrawStrokes() / drawStroke()
     src/core/data.js       -> getNotebookPages()  (pagesOfSec)
     src/core/state.js      -> CFG / BG_STYLE

   NICHT portiert, sondern dieselben Dateien wie in der App (erzeugt von
   npm run sync-share, geladen vor dieser Datei):
     js/formula.js   renderFormula / renderFormulaBody   Formeln
     js/shapes.js    renderShapeBody                     Formen
     js/code.js      renderCodeBody                      Code-Kästen
     js/pdfSeiten.js PdfSeiten                           Seiten aus einem PDF
     css/pages.css   wie eine Seite aussieht

   Braucht aus i18n.js: t() und die Variable lang.
   ══════════════════════════════════════════════════════════════════════ */

/* ── Konstanten identisch zur App (src/core/state.js) ─────────────── */

const CFG = { PAGE_W: 794, PAGE_H: 1123 };

const BG_STYLE = {
  ruled: 'background:#faf7f0;background-image:repeating-linear-gradient(to bottom,transparent,transparent 7px,#d4cdc0 7px,#d4cdc0 8px)',
  grid: 'background:#faf7f0;background-image:repeating-linear-gradient(to bottom,transparent,transparent 7px,#d4cdc0 7px,#d4cdc0 8px),repeating-linear-gradient(to right,transparent,transparent 7px,#d4cdc0 7px,#d4cdc0 8px)',
  dots: 'background:#faf7f0;background-image:radial-gradient(circle,#b0a898 1px,transparent 1px);background-size:8px 8px;background-position:4px 4px',
  blank: 'background:#fff',
  craft: 'background:#f0e8d5'
};

/* Wo die Website liegt – für pdf.js, das erst bei Bedarf geholt wird.
   Aus der Adresse DIESES Skripts und nicht aus der der Seite: s/ und
   dashboard/ liegen zwar gleich tief, aber eine dritte Seite muss daran
   dann nicht denken. */
const VIEWER_BASIS = (document.currentScript?.src)
  ? new URL('..', document.currentScript.src).href
  : new URL('../', window.location.href).href;

// src/canvas/text.js
const lhForBg = (bg) => bg === 'noten' ? 64 : (bg === 'grid' || bg === 'dots') ? 24 : 32;
const ptForBg = (bg) => Math.round(lhForBg(bg) - 17 * 0.78);
const rightPadForBg = (bg) => (bg === 'grid' || bg === 'dots' || bg === 'blank' || bg === 'craft') ? 72 : 32;

/* ── Datum wie in der App (src/core/state.js: fmt) ────────────────── */

// Gibt ein gültiges Date zurück oder null. Notizbücher aus älteren
// App-Versionen haben teils gar kein oder ein unlesbares Datum – ohne
// diese Prüfung stand dann "Invalid Date" auf der Seite.
function parseDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtPageDate(iso) {
  const d = parseDate(iso);
  if (!d) return '';
  // „17. Dez. 2026“ wie im Seitenkopf von Inkwells Rust (date_of in src/navigation.rs)
  return d.toLocaleDateString(document.documentElement.lang || 'de', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDate(iso) {
  const d = parseDate(iso);
  if (!d) return '';
  return d.toLocaleDateString(
    lang === 'de' ? 'de-AT' : lang === 'it' ? 'it-IT' : 'en-GB',
    { year: 'numeric', month: 'short', day: 'numeric' }
  );
}

/* ── Notizbuch-Struktur normalisieren ─────────────────────────────── */

/**
 * Alle Seiten eines Hefts in der Reihenfolge, in der sie auch in der App
 * stehen.
 *
 * Wichtig: die Reihenfolge steckt in den Abschnitten (`section.pgIds`),
 * NICHT in `notebook.pages`. Die App hängt neue Seiten hinten an das
 * pages-Array an und trägt sie nur in pgIds an der richtigen Stelle ein
 * (siehe src/core/data.js: pagesOfSec). Wer `notebook.pages` einfach der
 * Reihe nach durchgeht – so war es hier vorher –, zeigt eingefügte PDF-
 * oder Bildseiten deshalb am Ende des Hefts statt an ihrem Platz.
 *
 * Seiten, die in keinem Abschnitt vorkommen, werden hinten angehängt,
 * damit durch einen kaputten Abschnitt nichts unsichtbar wird.
 */
function getNotebookPages(notebook) {
  if (!notebook || typeof notebook !== 'object') return [];

  const allPages = Array.isArray(notebook.pages) ? notebook.pages.filter(Boolean) : [];
  const sections = Array.isArray(notebook.sections) ? notebook.sections : [];

  const pagesById = new Map();
  for (const page of allPages) {
    if (page?.id) pagesById.set(page.id, page);
  }

  /* Umgestelltes Heft: notebook.pages IST die Reihenfolge, und die
     Zugehoerigkeit steht als page.secId an der Seite. Ueber die Abschnitte
     zu gehen waere hier sogar falsch – deren pgIds sind nur noch
     abgeleitet und wuerden die Seiten nach Abschnitten gruppieren.
     Gegenstueck: notebookPages() in src/core/data.js. */
  /* Auch ohne die Angabe: eine Seite mit secId gibt es nur im neuen Aufbau.
     Vor dem Umbau kannte keine Seite dieses Feld, die Probe trifft also nie
     ein altes Heft – und ein gemischtes Heft bleibt gemischt. */
  if (notebook.schemaVersion === 2 || allPages.some(p => p?.secId)) return allPages;

  const ordered = [];
  const seen = new Set();

  for (const section of sections) {
    // Ältere Hefte legen die Seiten direkt im Abschnitt ab
    if (Array.isArray(section?.pages)) {
      for (const page of section.pages) {
        if (!page || !page.id || seen.has(page.id)) continue;
        seen.add(page.id);
        ordered.push(page);
      }
      continue;
    }

    if (Array.isArray(section?.pgIds)) {
      for (const pageId of section.pgIds) {
        const page = pagesById.get(pageId);
        if (!page || seen.has(page.id)) continue;
        seen.add(page.id);
        ordered.push(page);
      }
    }
  }

  // Nicht zugeordnete Seiten nicht verlieren
  for (const page of allPages) {
    if (page.id && seen.has(page.id)) continue;
    if (page.id) seen.add(page.id);
    ordered.push(page);
  }

  return ordered;
}

function normalizeNotebookRecord(row) {
  const raw = row?.notebook_json
    ? (typeof row.notebook_json === 'string' ? JSON.parse(row.notebook_json) : row.notebook_json)
    : row;
  const notebook = Array.isArray(raw?.notebooks)
    ? raw.notebooks[0]
    : Array.isArray(raw) ? raw[0] : raw;

  if (!notebook || typeof notebook !== 'object') return null;

  /* Kommt der Inhalt als notebook_json, ist er gerade erst geladen und
     gehört niemandem sonst – eine tiefe Kopie wäre bei einem Heft von
     mehreren Megabyte nur Wartezeit. Ein übergebenes Heft dagegen kann
     noch woanders in Gebrauch sein und wird kopiert. */
  const normalized = row?.notebook_json ? notebook : JSON.parse(JSON.stringify(notebook));
  normalized.name = normalized.name || normalized.title || normalized.notebookName || row?.title || 'Untitled';
  normalized.color = normalized.color || '#c8a96e';
  normalized.defaultBg = normalized.defaultBg || 'ruled';

  // Erstes brauchbares Datum gewinnt; Drives modifiedTime ist der
  // verlässlichste Rückfall, wenn die Datei selbst keines enthält.
  const updated = parseDate(normalized.updatedAt)
    || parseDate(normalized.updated_at)
    || parseDate(row?.updated_at)
    || parseDate(row?.modifiedTime);
  normalized.updatedAt = updated ? updated.toISOString() : '';

  normalized.pages = getNotebookPages(normalized);
  return normalized;
}

// Hintergrund einer Seite bestimmen: eigene Einstellung der Seite hat
// Vorrang, danach der Abschnitt, in dem die Seite liegt, zuletzt der
// Notizbuch-Standard. So sieht die Vorschau genau das Papier, das beim
// Anlegen gewählt wurde (liniert / kariert / gepunktet / weiß / craft).
function resolvePageBg(notebook, page) {
  if (page.bg) return page.bg;

  const sections = Array.isArray(notebook.sections) ? notebook.sections : [];

  // Seit Abschnitte Etiketten sind, steht die Zugehoerigkeit an der Seite
  if (page.secId) {
    const eigen = sections.find(sec => String(sec.id) === String(page.secId));
    if (eigen?.defaultBg) return eigen.defaultBg;
  }

  for (const section of sections) {
    const belongs = (Array.isArray(section.pgIds) && section.pgIds.includes(page.id))
      || (Array.isArray(section.pages) && section.pages.some(p => p && p.id === page.id));
    if (belongs && section.defaultBg) return section.defaultBg;
  }

  const activeSec = sections.find(s => s.id === notebook.activeSecId);
  return activeSec?.defaultBg || notebook.defaultBg || 'ruled';
}

/* Portierung von src/canvas/drawing.js */
function traceStrokePath(ctx, s) {
  const pts = s.path;
  if (!pts || !pts.length) return;

  // Mit Stiftdruck dick und dünn wie in der App (js/inkSvg.js, StrichForm)
  if (window.StrichForm && StrichForm.hatDruck(s)) {
    StrichForm.fuelle(ctx, pts, s.width);
    return;
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, s.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (s.isGeometric) {
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  } else {
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts.at(-1).x, pts.at(-1).y);
  }
  ctx.stroke();
}

function applyStrokeStyles(ctx, s) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

// Alte Notizbücher speichern Punkte unter "points" und Breite unter "size".
function normalizeStroke(stroke) {
  return {
    ...stroke,
    path: Array.isArray(stroke.path) ? stroke.path : (Array.isArray(stroke.points) ? stroke.points : []),
    width: stroke.width || stroke.size || 2,
    color: stroke.color || '#1a1510',
    isHL: stroke.isHL || stroke.isHighlighter || false
  };
}

function redrawStrokes(canvas, rawStrokes, dpr) {
  const strokes = (rawStrokes || []).map(normalizeStroke);
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  let i = 0;
  while (i < strokes.length) {
    const s = strokes[i];

    if (s.isHL) {
      // Marker werden als Gruppe auf ein Off-Screen-Canvas gezeichnet und
      // gemeinsam transparent eingeblendet – sonst überlagern sie sich.
      const hlChunk = [];
      while (i < strokes.length && strokes[i].isHL) { hlChunk.push(strokes[i]); i++; }

      const off = document.createElement('canvas');
      off.width = w * dpr;
      off.height = h * dpr;
      const oc = off.getContext('2d');
      oc.scale(dpr, dpr);
      hlChunk.forEach(hs => {
        applyStrokeStyles(oc, hs);
        oc.globalAlpha = 1;
        traceStrokePath(oc, hs);
      });

      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.drawImage(off, 0, 0, w, h);
      ctx.restore();
    } else if (s.isEraser) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      applyStrokeStyles(ctx, { ...s, color: 'rgba(0,0,0,1)' });
      traceStrokePath(ctx, s);
      ctx.restore();
      i++;
    } else {
      ctx.save();
      applyStrokeStyles(ctx, s);
      ctx.globalAlpha = s.alpha || 1;
      traceStrokePath(ctx, s);
      ctx.restore();
      i++;
    }
  }
}

/* ══════════════════════════════════════════════════════════════════════
   EINGEFÜGTE OBJEKTE  ―  Portierung von canvas/objects.js: placeObject()

   Hier stand lange nur das Bild: jedes Objekt ohne obj.src wurde
   übersprungen. Formeln, Formen und Code-Kästen sind in der App aber
   eigene Objekte OHNE src (core/formula.js, canvas/shapes.js,
   core/code.js) – auf der Website fehlten sie deshalb ersatzlos.
   Gemeldet als „mathematische Formeln werden nicht angezeigt".

   Gezeichnet wird mit DENSELBEN Funktionen wie in der App. Fehlt eine
   davon (Skript nicht geladen), bleibt nur diese eine Stelle leer und
   nicht die ganze Seite.

   Aufbau und Staffelung wie dort: die Hülle trägt nur Lage und Größe,
   Zahl und Drehung stehen am Körper. Sonst machte die Hülle einen eigenen
   Stapel auf, und ein Bild „hinter dem Text" läge doch davor.
   ══════════════════════════════════════════════════════════════════════ */
const OBJ_Z = { back: 100, front: 2000 };
const OBJ_Z_SPAN = 700;

function buildObjectElement(obj, index) {
  if (!obj || typeof obj !== 'object') return null;
  // Bilder aus sehr alten Heften tragen noch keine Art, nur ihr src
  const kind = obj.kind || (obj.src ? 'image' : 'datei');

  const wrap = document.createElement('div');
  wrap.className = 'obj-wrap';
  wrap.style.left = (Number(obj.x) || 0) + 'px';
  wrap.style.top = (Number(obj.y) || 0) + 'px';
  wrap.style.width = (Number(obj.w) || 200) + 'px';
  wrap.style.height = (Number(obj.h) || 200) + 'px';

  const body = document.createElement('div');
  body.className = 'obj-body';
  body.dataset.kind = kind;
  /* Nur ansehen: nichts auf der Seite soll Klicks abfangen – bis auf den
     Code-Kasten. Er ist ein Fenster auf den Code, und was nicht
     hineinpasst, wird darin geschoben (css/pages.css). Ohne Zeiger
     liess er sich hier weder nach unten noch zur Seite rollen. */
  body.style.pointerEvents = kind === 'code' ? 'auto' : 'none';
  /* Gesperrt liegt vor dem Text, aber unter der Handschrift – es ist die
     Unterlage, auf die geschrieben wurde (src/canvas/objects.js, objZahl). */
  body.style.zIndex = (obj.gesperrt && obj.layer !== 'back')
    ? 1050 + Math.min(index, 49)
    : OBJ_Z[obj.layer === 'back' ? 'back' : 'front'] + Math.min(index, OBJ_Z_SPAN - 1);
  if (obj.rot) body.style.transform = 'rotate(' + (Number(obj.rot) || 0) + 'deg)';

  try {
    if (kind === 'image') {
      if (!obj.src) return null;
      const img = document.createElement('img');
      img.alt = obj.name || '';
      img.draggable = false;
      // Wörtlich wie in der App, damit ein Bild hier nicht anders sitzt
      img.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;border-radius:2px';
      // Bilder kommen erst nach dem Layout an; ohne erneutes Messen bliebe
      // der Skalierungs-Wrapper bei seiner vorläufigen Höhe
      img.addEventListener('load', rescaleAllPages);
      img.addEventListener('error', () => {
        console.warn('[Viewer] Bild nicht darstellbar:', obj.id || obj.name || '(ohne Namen)');
      });
      img.src = obj.src;
      body.appendChild(img);
    } else if (kind === 'shape') {
      if (typeof renderShapeBody !== 'function') return null;
      body.innerHTML = renderShapeBody(obj);
    } else if (kind === 'formula') {
      if (typeof renderFormulaBody !== 'function') return null;
      body.innerHTML = renderFormulaBody(obj);
    } else if (kind === 'code') {
      if (typeof renderCodeBody !== 'function') return null;
      body.innerHTML = renderCodeBody(obj);
    } else {
      // Angehängte Datei. Der Name kommt von außen – deshalb als Text und
      // nicht wie in der App ins HTML gesetzt
      const chip = document.createElement('div');
      chip.style.cssText = 'background:#ede8dc;border:1px solid #cfc5b0;border-radius:6px;padding:8px 14px;'
        + 'font-size:13px;color:#4a3d2e;height:100%;display:flex;align-items:center;gap:8px';
      chip.textContent = '📎 ' + (obj.name || 'Datei');
      body.appendChild(chip);
    }
  } catch (err) {
    console.warn('[Viewer] Objekt nicht darstellbar:', obj.id || kind, err);
    return null;
  }

  wrap.appendChild(body);
  return wrap;
}

/* ══════════════════════════════════════════════════════════════════════
   FORMELN IM TEXT  ―  Hefte von vor den Formel-Objekten

   Dort steht die Formel als <span class="j-formula" data-latex="…"> mit
   dem fertigen KaTeX-HTML darin. Heil durch die Bereinigung kommt das
   nicht: von jedem style bleibt dort nur die Farbe, und KaTeX setzt
   Höhen und Versätze genau so – ein Bruch fiele in sich zusammen.

   Der Quelltext steht aber daneben. Aus ihm wird hier neu gesetzt; was
   dann im Span steht, ist KaTeX' eigene Ausgabe aus einer Zeichenkette
   und kein fremdes HTML (ohne trust lässt KaTeX weder \href noch
   \htmlClass zu).
   ══════════════════════════════════════════════════════════════════════ */
function renderTextFormulas(textDiv) {
  if (typeof renderFormula !== 'function') return;
  textDiv.querySelectorAll('.j-formula[data-latex]').forEach(span => {
    const { html } = renderFormula(span.getAttribute('data-latex'), !!span.closest('.j-formula-block'));
    if (html) span.innerHTML = html;
  });
}

/* ══════════════════════════════════════════════════════════════════════
   PDF-SEITEN  ―  core/pdfSeiten.js

   Seit das PDF selbst im Heft liegt, trägt eine solche Seite kein Bild
   mehr, sondern nur page.pdfRef. Eine Freigabe bekommt das Bild vorher
   beigelegt (materialisiere) – ein Heft, das das Dashboard aus Drive oder
   OneDrive holt, aber nicht. Dort blieb die Seite weiß.

   pdf.js ist gut 1,3 MB groß und wird deshalb erst geholt, wenn eine
   solche Seite wirklich vorkommt. Gerechnet wird eine Seite nach der
   anderen: ein Skript mit 300 Seiten auf einmal legte den Tab lahm.
   ══════════════════════════════════════════════════════════════════════ */
let pdfJsBereit = null;
let pdfWarteschlange = Promise.resolve();

function ladePdfJs() {
  if (typeof pdfjsLib !== 'undefined') return Promise.resolve();
  if (!pdfJsBereit) {
    pdfJsBereit = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = VIEWER_BASIS + 'lib/pdf.min.js';
      s.onload = () => {
        pdfjsLib.GlobalWorkerOptions.workerSrc = VIEWER_BASIS + 'lib/pdf.worker.min.js';
        resolve();
      };
      s.onerror = () => {
        pdfJsBereit = null;   // beim nächsten Heft noch einmal versuchen
        reject(new Error('pdf.js nicht ladbar'));
      };
      document.head.appendChild(s);
    });
  }
  return pdfJsBereit;
}

function zeichnePdfSeite(notebook, page, imgEl) {
  if (typeof PdfSeiten === 'undefined') return;
  pdfWarteschlange = pdfWarteschlange.then(async () => {
    // Inzwischen ein anderes Heft offen: diese Seite sieht niemand mehr
    if (!imgEl.isConnected) return;
    try {
      await ladePdfJs();
      const url = await PdfSeiten.bild(notebook, page, PdfSeiten.FREIGABE_FEINHEIT);
      if (!url) return;
      /* Am Heft behalten: der Word-Export (js/docx.js) liest page.bgImg,
         und beim Neuzeichnen nach einem Sprachwechsel muss nichts noch
         einmal gerechnet werden. */
      page.bgImg = url;
      imgEl.src = url;
    } catch (err) {
      console.warn('[Viewer] PDF-Seite nicht darstellbar:', page.id, err?.message || err);
    }
  });
}

/* Portierung von src/app.js: appendPageDOM() – nur Darstellung,
   ohne Eingabe-, Undo- und Auto-Paging-Logik. */
function buildPageElement(notebook, page, index) {
  const bgId = resolvePageBg(notebook, page);

  const lh = lhForBg(bgId);
  const pt = ptForBg(bgId);
  const rightPad = rightPadForBg(bgId);

  const targetW = page.w || CFG.PAGE_W;
  const targetH = page.h || CFG.PAGE_H;

  const div = document.createElement('div');
  div.className = 'j-page bg-' + bgId;
  div.dataset.pgid = page.id;
  div.style.width = targetW + 'px';
  div.style.minHeight = targetH + 'px';

  // Kopfzeile wie in Inkwells Rust: der Tropfen, dann Datum · Seitenzahl (css/pages.css)
  const hdr = document.createElement('div');
  hdr.className = 'j-page-hdr';
  hdr.innerHTML = '<svg class="j-page-tropfen" viewBox="0 0 86 34" aria-hidden="true"><path d="M0 28 A28 28 0 0 1 28 0 H86 V3 C58 3 47 16 27 21.5 C14 25.2 0 24 0 34 Z"/></svg>';
  const date = document.createElement('span');
  date.textContent = fmtPageDate(page.date);
  const num = document.createElement('span');
  num.className = 'j-page-num';
  num.textContent = index + 1;
  hdr.append(date, '·', num);
  div.appendChild(hdr);
  abschnittsStreifen(div, notebook, page);

  // Hintergrundbild: importierte PDF-Seite, als Bild oder als Verweis
  const pdfVerweis = !page.bgImg && page.pdfRef && page.pdfRef.datei;
  if (page.bgImg || pdfVerweis) {
    const bgImgEl = document.createElement('img');
    bgImgEl.className = 'j-page-bgimg';
    bgImgEl.alt = '';
    // Bilder kommen erst nach dem Layout an. Ohne dieses erneute Messen
    // behält der Skalierungs-Wrapper seine vorläufige Höhe – und weil er
    // overflow:hidden hat, wäre das Bild dann angeschnitten oder gar nicht
    // zu sehen.
    bgImgEl.addEventListener('load', rescaleAllPages);
    bgImgEl.addEventListener('error', () => {
      console.warn('[Viewer] Seiten-Hintergrundbild nicht darstellbar:', page.id);
    });
    if (page.bgImg) bgImgEl.src = page.bgImg;
    else zeichnePdfSeite(notebook, page, bgImgEl);
    div.style.backgroundImage = 'none';
    div.style.backgroundColor = '#fff';
    div.appendChild(bgImgEl);
  }

  /* ══ HANDSCHRIFT ALS VEKTOR ═══════════════════════════════════════
     >>> Gemeldet: „wenn man hineinzoomt, ist Gezeichnetes gepixelt" <<<
     Hier stand eine Zeichenfläche in der Auflösung des Bildschirms. Wer
     auf dem Handy mit zwei Fingern oder am Rechner mit Strg + hineinzoomt,
     vergrösserte dieses Bild – und sah seine Bildpunkte. Jetzt steht die
     Handschrift als SVG da (js/inkSvg.js, dieselbe Fassung wie im PDF):
     jeder Strich ein Pfad, scharf bei jedem Zoom. Die Zeichenfläche
     bleibt nur der Rückfall, falls das Modul fehlt. */
  const vektor = (typeof InkSvg !== 'undefined' && InkSvg && (page.inkStrokes || []).length)
    ? InkSvg.svg(page.inkStrokes, targetW, targetH, { klasse: 'j-ink-vektor' }) : '';
  if (vektor) div.insertAdjacentHTML('beforeend', vektor);

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const canvas = document.createElement('canvas');
  canvas.className = 'j-canvas';
  canvas.width = Math.round(targetW * dpr);
  canvas.height = Math.round(targetH * dpr);
  canvas.style.width = targetW + 'px';
  canvas.style.height = targetH + 'px';
  // Liegt über einem Code-Kasten „hinter dem Text" und nähme ihm sonst
  // das Rollen weg – gezeichnet wird hier ohnehin nicht
  canvas.style.pointerEvents = 'none';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (!vektor) div.appendChild(canvas);

  // Eingefügte Objekte: Bilder, Formen, Formeln, Code-Kästen
  const objLayer = document.createElement('div');
  objLayer.className = 'j-objects';
  (page.objects || []).forEach((obj, i) => {
    const wrap = buildObjectElement(obj, i);
    if (wrap) objLayer.appendChild(wrap);
  });
  div.appendChild(objLayer);

  // Text
  const textDiv = document.createElement('div');
  textDiv.className = 'j-text';
  // --lh wie in der App: Tabellenzeilen und die Kästchen der
  // Ankreuzliste richten sich danach (css/pages.css)
  textDiv.style.cssText =
    `font-size:17px;--lh:${lh}px;line-height:${lh}px;padding-top:${pt}px;`
    // Auf Notenpapier beginnt der Text ganz oben, wie in der App (canvas/text.js, topForBg)
    + `top:${bgId === 'noten' ? 0 : 64}px;left:72px;right:${rightPad}px;bottom:24px;`
    + 'white-space:pre-wrap;word-wrap:break-word;overflow-wrap:break-word';
  // Fremdes Heft: der Text geht durch die Bereinigung (js/sanitize.js)
  textDiv.innerHTML = sanitizePageHtml(page.textContent);

  // Überschriften wie in der App auf p.j-title-* normalisieren
  textDiv.querySelectorAll('h1,h2,h3').forEach(h => {
    const p = document.createElement('p');
    const level = h.tagName === 'H1' ? 1 : h.tagName === 'H2' ? 2 : 3;
    p.className = 'j-title-' + level;
    p.innerHTML = h.innerHTML;
    h.replaceWith(p);
  });

  renderTextFormulas(textDiv);

  /* Eine frei gesetzte Tabelle trägt ihre Lage als x/y und nicht im
     style – die Bereinigung liesse davon nichts übrig. Übertragen wie in
     core/tables.js (stelleTabellenAus); sonst stünde sie oben links. */
  textDiv.querySelectorAll('table.j-table[x]').forEach(tbl => {
    tbl.style.left = (parseInt(tbl.getAttribute('x'), 10) || 0) + 'px';
    tbl.style.top = (parseInt(tbl.getAttribute('y'), 10) || 0) + 'px';
  });

  // Überschriftengrößen hängen an der Zeilenhöhe des Hintergrunds
  const st = document.createElement('style');
  const sel = `[data-pgid="${page.id}"] .j-text`;
  st.textContent =
    `${sel} p.j-title-1{font-size:${Math.round(lh * .75)}px}`
    + `${sel} p.j-title-2{font-size:${Math.round(lh * .65)}px}`
    + `${sel} p.j-title-3{font-size:${Math.round(lh * .58)}px}`;
  div.appendChild(st);
  div.appendChild(textDiv);

  if (!vektor) redrawStrokes(canvas, page.inkStrokes, dpr);

  return { pageEl: div, width: targetW, height: targetH };
}

// Hüllt die 794px breite Seite in einen Wrapper, der sie auf die
// verfügbare Breite herunterskaliert (nie hoch – 100 % ist das Maximum).
// Ein einziger Resize-Listener bedient alle Seiten, damit sich beim
// wiederholten Öffnen von Notizbüchern keine Listener ansammeln.
const pageScalers = [];

function rescaleOne(eintrag) {
  const { scaler, pageEl, width, height } = eintrag;
  if (!scaler.isConnected) return;
  const available = scaler.parentElement ? scaler.parentElement.clientWidth : width;
  const scale = Math.min(1, available / width);
  // Tatsächliche Höhe verwenden, damit nichts abgeschnitten wird, falls
  // eine Seite mehr Text enthält als ihre Sollhöhe hergibt. Eine noch
  // nicht gezeichnete Seite hält ihren Platz in der Sollhöhe frei.
  const realHeight = pageEl ? Math.max(height, pageEl.offsetHeight || 0) : height;
  if (pageEl) pageEl.style.transform = `scale(${scale})`;
  scaler.style.width = Math.round(width * scale) + 'px';
  scaler.style.height = Math.round(realHeight * scale) + 'px';
}

function rescaleAllPages() {
  for (const eintrag of pageScalers) rescaleOne(eintrag);
}

window.addEventListener('resize', rescaleAllPages);

/* Die Navigation steht fest oben und ist je nach Breite verschieden hoch
   (css/style.css). Die Leiste eines offenen Hefts klebt direkt darunter
   (css/notebook.css, --nav-hoehe) – gemessen statt geraten, sonst läge
   sie auf dem Handy halb unter der Navigation oder hinge darunter. */
(function navHoeheMerken() {
  const nav = document.querySelector('nav');
  if (!nav) return;
  /* getBoundingClientRect und nicht offsetHeight: die Navigation hat einen
     Rand von einem halben Pixel und ist damit krumm hoch. offsetHeight
     rundet – auf dem iPhone oft nach oben, und zwischen Navigation und
     Leiste blieb ein Spalt, durch den die Seiten schienen. Gemeldet
     genau so. Den letzten Bruchteil deckt css/notebook.css ab. */
  const setze = () => document.documentElement.style.setProperty('--nav-hoehe',
    nav.getBoundingClientRect().height + 'px');
  setze();
  if (typeof ResizeObserver === 'function') new ResizeObserver(setze).observe(nav);
  else window.addEventListener('resize', setze);
})();

/* ══ DIE LEISTE GEHT BEIM LESEN AUS DEM WEG ════════════════════════════
   >>> Gemeldet: „beim Scrollen stört die Leiste oben mit Freigeben, Titel
   und Exportieren – runter soll sie weggehen, kurz rauf wieder kommen“ <<<
   Navigation und Heftleiste nahmen auf dem Handy fast ein Viertel der
   Höhe. Wer liest, rollt nach unten: dann gleiten beide nach oben weg.
   Ein kurzes Stück nach oben holt sie zurück, ganz oben sind sie immer
   da. Die Schwellen fangen das Zittern von Touchpad und Finger ab, sonst
   zuckte die Leiste bei jedem halben Pixel. Aussehen in css/notebook.css. */
(function leisteBeimLesenWeg() {
  const RUNTER = 24, RAUF = 8, OBEN = 120;
  const wurzel = document.documentElement;
  let letztesY = window.scrollY, weg = 0;
  // Nur in der Heftansicht: im Dashboard-Raster bleibt die Navigation stehen
  const imHeft = () => [...document.querySelectorAll('.viewer-bar, .share-head')]
    .some(el => el.offsetParent !== null);
  const zeige = () => { wurzel.classList.remove('leiste-weg'); weg = 0; };

  window.addEventListener('scroll', () => {
    const y = window.scrollY, d = y - letztesY;
    letztesY = y;
    if (y < OBEN || !imHeft()) { zeige(); return; }
    // Gezählt wird nur in eine Richtung; ein Richtungswechsel fängt neu an
    weg = (d > 0) === (weg > 0) ? weg + d : d;
    if (weg > RUNTER) wurzel.classList.add('leiste-weg');
    else if (weg < -RAUF) zeige();
  }, { passive: true });

  // Wer mit der Tastatur hineinspringt, muss sehen, wo er ist
  document.addEventListener('focusin', e => {
    if (e.target.closest && e.target.closest('nav, .viewer-bar, .share-head')) zeige();
  });
})();

/* ══════════════════════════════════════════════════════════════════════
   GEZEICHNET WIRD, WAS MAN GLEICH SIEHT

   >>> Gemeldet: „das Laden dauert lange – die ersten Seiten sollten
   sofort da sein, der Rest beim Scrollen" <<<
   Beim Öffnen wurde jede Seite auf einmal gebaut: Text, Formeln, Bilder
   und die ganze Handschrift auf einer Zeichenfläche je Seite. Bei einem
   Heft mit 17 vollgeschriebenen Seiten stand die Ansicht dafür eine
   ganze Weile still, bevor irgendetwas zu sehen war.

   Jetzt bekommt jede Seite sofort ihren Platz in der richtigen Grösse –
   die Bildlaufleiste stimmt, die Seitenzahl auch –, gebaut werden aber
   nur die ersten Seiten gleich und alle weiteren, sobald sie in die Nähe
   des Sichtfelds kommen. Wer druckt, bekommt vorher alle gewählten Seiten
   gebaut (renderPagesNow, js/export-ui.js).
   ══════════════════════════════════════════════════════════════════════ */
const SOFORT_SEITEN = 3;
let seitenBeobachter = null;

function baueEintrag(eintrag) {
  if (eintrag.pageEl || !eintrag.build) return;
  try {
    const { pageEl } = eintrag.build();
    eintrag.pageEl = pageEl;
    eintrag.scaler.appendChild(pageEl);
  } catch (error) {
    console.error('Viewer render error:', error);
  }
  eintrag.build = null;
  if (seitenBeobachter) seitenBeobachter.unobserve(eintrag.scaler);
  rescaleOne(eintrag);
}

/**
 * Seiten in den Behälter legen – gebaut werden zuerst nur die ersten.
 * @param {object} notebook
 * @param {Array} pages   in Heftreihenfolge
 * @param {HTMLElement} container
 */
function renderPagesLazy(notebook, pages, container) {
  if (seitenBeobachter) seitenBeobachter.disconnect();
  seitenBeobachter = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((treffer) => {
        for (const t of treffer) {
          if (!t.isIntersecting) continue;
          const eintrag = pageScalers.find(e => e.scaler === t.target);
          if (eintrag) baueEintrag(eintrag);
        }
      }, { rootMargin: '1500px 0px' })
    : null;

  pages.forEach((page, index) => seiteAnhaengen(notebook, page, index, container));
  requestAnimationFrame(rescaleAllPages);
}

/**
 * Eine Seite ans Ende legen – auch während das Heft noch lädt
 * (dashboard.js, ladeHeft). Eine Seite aus einem PDF wartet dann, bis das
 * Heft ganz da ist: das PDF selbst steht in der Datei HINTER den Seiten.
 */
function seiteAnhaengen(notebook, page, index, container) {
  const width = page.w || CFG.PAGE_W;
  const height = page.h || CFG.PAGE_H;
  const scaler = document.createElement('div');
  scaler.className = 'j-page-scaler';
  scaler.style.width = '100%';
  // Damit eine Suche die Stelle findet, auch bevor die Seite gebaut ist
  scaler.dataset.pgid = page.id;
  const eintrag = { scaler, pageEl: null, width, height, page, notebook, wartet: false };
  eintrag.build = () => buildPageElement(eintrag.notebook, eintrag.page, index);
  pageScalers.push(eintrag);
  // Ein gewählter Abschnitt gilt auch für Seiten, die erst noch ankommen
  if (_abschnittSeiten && !_abschnittSeiten.has(String(page.id))) scaler.classList.add('abschnitt-aus');
  container.appendChild(scaler);
  if (page.pdfRef && !page.bgImg && !notebook.pdfs) { eintrag.wartet = true; rescaleOne(eintrag); return; }
  if (index < SOFORT_SEITEN || !seitenBeobachter) baueEintrag(eintrag);
  else seitenBeobachter.observe(scaler);
  rescaleOne(eintrag);
}

/**
 * Das vollständige Heft ist da: stimmen die Seiten mit den schon
 * angehängten überein, bleiben diese stehen und bekommen nur das
 * vollständige Heft untergeschoben. Sonst false – dann baut der Aufrufer neu.
 */
function seitenUebernehmen(notebook, pages) {
  if (pages.length !== pageScalers.length) return false;
  if (pages.some((p, k) => String(p.id) !== String(pageScalers[k].page.id))) return false;
  pageScalers.forEach((eintrag, k) => {
    eintrag.notebook = notebook;
    eintrag.page = pages[k];
    // Schon gebaute Seiten kannten die Abschnitte noch nicht (abschnittsStreifen)
    if (eintrag.pageEl) abschnittsStreifen(eintrag.pageEl, notebook, pages[k]);
    if (!eintrag.wartet) return;
    eintrag.wartet = false;
    if (seitenBeobachter) seitenBeobachter.observe(eintrag.scaler); else baueEintrag(eintrag);
  });
  return true;
}

/* ══════════════════════════════════════════════════════════════════════
   ABSCHNITTE

   >>> Gemeldet: „auf der Webseite sollte man die Abschnitte auch sehen
   und auswählen können" <<<
   In der App schränkt ein Abschnitt die Ansicht auf seine Seiten ein
   (src/core/data.js, visiblePages). Hier gab es nur das ganze Heft am
   Stück. Jetzt steht über den Seiten eine Reihe: „Alle Seiten" und je
   Abschnitt ein Knopf.

   >>> Warum AUSGEBLENDET und nicht neu gebaut <<<
   Die übrigen Seiten bleiben in pageScalers, nur unsichtbar. Der Export
   (js/export-ui.js) zählt die Seiten über genau diese Liste – „Seite 3"
   muss dort Seite 3 des Hefts bleiben, egal welcher Abschnitt gerade
   gewählt ist. Aus demselben Grund behält jede Seite ihre echte Nummer.

   Zugehörigkeit wie in der App: seit dem Umbau steht sie als secId an
   der Seite, ältere Hefte führen sie in section.pgIds bzw. section.pages.
   Ein Abschnitt, der alle Seiten umfasst (das frühere „Allgemein"), sagt
   nichts und fehlt in der Reihe.
   ══════════════════════════════════════════════════════════════════════ */
let _abschnittSeiten = null;   // Set der Seitenkennungen – null heißt alle

function seitenVonAbschnitt(notebook, sec) {
  const ids = new Set();
  for (const p of (notebook.pages || [])) {
    if (p && p.secId != null && String(p.secId) === String(sec.id)) ids.add(String(p.id));
  }
  if (notebook.schemaVersion !== 2) {
    for (const id of (sec.pgIds || [])) ids.add(String(id));
    for (const p of (sec.pages || [])) if (p?.id) ids.add(String(p.id));
  }
  return ids;
}

/* Dieselbe Rechnung wie colorForSection() in der App (src/core/data.js):
   die gewählte Farbe, sonst eine feste aus der Kennung. Sonst hätten
   Streifen und Punkt hier eine andere Farbe als dort. */
const ABSCHNITT_FARBEN = ['#c04040', '#c87a2a', '#2e8a46', '#2a5fa8', '#7a3aaa', '#8a5030', '#2a8a88', '#606060'];

function abschnittsFarbe(sec) {
  if (sec?.color) return sec.color;
  const key = String(sec && sec.id != null ? sec.id : '');
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return ABSCHNITT_FARBEN[hash % ABSCHNITT_FARBEN.length];
}

/* Die Farbe von Tropfen und oberem Rand: die des Abschnitts, sonst die des Hefts – wie header_color in
   Inkwells Rust (src/navigation.rs). Die Regeln dazu stehen in css/pages.css.

   >>> Gemeldet: „manchmal werden nicht alle Abschnittsfarben auf jeder
   Seite gerendert“ <<<
   Beim Laden stehen die ersten Seiten schon da, bevor das Heft ganz
   angekommen ist (dashboard.js, seitenZerleger). Bekannt ist dann nur, was
   in der Datei VOR den Seiten steht – die Abschnitte stehen dahinter. Diese
   Seiten bekamen keinen Streifen, und seitenUebernehmen tauschte später nur
   das Heft darunter aus. Deshalb setzt es den Streifen jetzt nach. */
function abschnittsStreifen(pageEl, notebook, page) {
  const sec = abschnittDerSeite(notebook, page);
  pageEl.style.setProperty('--sec-color', sec ? abschnittsFarbe(sec) : notebook.color);
}

/** Der Abschnitt einer Seite – über secId, bei älteren Heften über die Listen. */
function abschnittDerSeite(notebook, page) {
  const sections = Array.isArray(notebook && notebook.sections) ? notebook.sections : [];
  if (!page) return null;
  if (page.secId != null && page.secId !== '') {
    return sections.find(s => String(s.id) === String(page.secId)) || null;
  }
  if (notebook.schemaVersion === 2) return null;
  return sections.find(s =>
    (Array.isArray(s.pgIds) && s.pgIds.map(String).includes(String(page.id)))
    || (Array.isArray(s.pages) && s.pages.some(p => p && String(p.id) === String(page.id)))) || null;
}

function abschnitteVon(notebook, pages) {
  const sections = Array.isArray(notebook && notebook.sections) ? notebook.sections : [];
  const vorhanden = new Set(pages.map(p => String(p.id)));
  return sections
    .filter(sec => sec && sec.id != null)
    .map(sec => {
      const ids = new Set([...seitenVonAbschnitt(notebook, sec)].filter(id => vorhanden.has(id)));
      return { sec, ids };
    })
    .filter(a => a.ids.size > 0 && a.ids.size < pages.length);
}

/**
 * Die Reihe der Abschnitte über den Seiten.
 *
 * @param {object} notebook
 * @param {Array} pages       in Heftreihenfolge (getNotebookPages)
 * @param {HTMLElement} leiste
 * @param {function(number, number)} [beiWechsel]  (sichtbar, gesamt)
 */
function zeigeAbschnitte(notebook, pages, leiste, beiWechsel) {
  if (!leiste) return;
  const liste = abschnitteVon(notebook, pages);

  /* Während ein Heft lädt, kommt diese Reihe mit jeder Seite neu
     (dashboard.js, renderNotebook). Sind es dieselben Abschnitte, werden
     nur Seiten und Zahlen nachgetragen: ein Neubau unter dem Mauszeiger
     hätte einen Klick verschluckt, und die gewählte Reihe sprang zurück. */
  const schluessel = liste.map(a => [a.sec.id, a.sec.name, abschnittsFarbe(a.sec)].join('|')).join('\n');
  const stand = leiste._abschnittStand;
  if (liste.length && stand && stand.schluessel === schluessel) {
    stand.trageNach(liste, pages, beiWechsel);
    return;
  }
  leiste._abschnittStand = null;
  leiste.replaceChildren();
  leiste.hidden = !liste.length;

  // Ein Abschnitt aus der Adresse (geteilter Link), sonst alle Seiten
  const gewuenscht = new URLSearchParams(location.search).get('sec');
  const start = liste.find(a => String(a.sec.id) === gewuenscht) || null;

  const knopf = (text, farbe, anzahl, wahl) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'abschnitt-knopf';
    if (farbe) {
      const punkt = document.createElement('span');
      punkt.className = 'abschnitt-punkt';
      punkt.style.background = farbe;
      b.appendChild(punkt);
    }
    b.appendChild(document.createTextNode(text));
    const zahl = document.createElement('span');
    zahl.className = 'abschnitt-zahl';
    zahl.textContent = anzahl;
    b.appendChild(zahl);
    b.addEventListener('click', () => waehle(wahl, b));
    leiste.appendChild(b);
    knoepfe.push({ b, zahl, wahl });
    return b;
  };
  const knoepfe = [];

  function waehle(eintrag, b) {
    _abschnittSeiten = eintrag ? eintrag.ids : null;
    for (const k of leiste.querySelectorAll('.abschnitt-knopf')) {
      const an = k === b;
      k.classList.toggle('aktiv', an);
      k.setAttribute('aria-pressed', an ? 'true' : 'false');
    }
    for (const e of pageScalers) {
      const aus = !!_abschnittSeiten && !!e.page && !_abschnittSeiten.has(String(e.page.id));
      e.scaler.classList.toggle('abschnitt-aus', aus);
    }
    // Die Adresse merkt sich den Abschnitt – ein geteilter Link zeigt ihn mit
    const adresse = new URL(location.href);
    if (eintrag) adresse.searchParams.set('sec', String(eintrag.sec.id));
    else adresse.searchParams.delete('sec');
    history.replaceState(history.state, document.title, adresse.pathname + adresse.search + adresse.hash);
    requestAnimationFrame(rescaleAllPages);
    if (typeof beiWechsel === 'function') beiWechsel(_abschnittSeiten ? _abschnittSeiten.size : pages.length, pages.length);
  }

  _abschnittSeiten = null;
  if (!liste.length) {
    if (typeof beiWechsel === 'function') beiWechsel(pages.length, pages.length);
    return;
  }
  leiste.setAttribute('aria-label', t('view_sections') || 'Abschnitte');
  const alle = knopf(t('view_all_pages') || 'Alle Seiten', null, pages.length, null);
  let startKnopf = alle;
  for (const a of liste) {
    const b = knopf(a.sec.name || '—', abschnittsFarbe(a.sec), a.ids.size, a);
    if (a === start) startKnopf = b;
  }
  waehle(start, startKnopf);
  ueberlaufZeigen(leiste);
  if (startKnopf !== alle) startKnopf.scrollIntoView({ block: 'nearest', inline: 'nearest' });

  leiste._abschnittStand = {
    schluessel,
    trageNach(neu, neueSeiten, neuBeiWechsel) {
      pages = neueSeiten;
      beiWechsel = neuBeiWechsel;
      knoepfe[0].zahl.textContent = pages.length;
      neu.forEach((a, k) => {
        knoepfe[k + 1].wahl.ids = a.ids;
        knoepfe[k + 1].zahl.textContent = a.ids.size;
      });
      // Die Wahl bleibt; neu angekommene Seiten werden ein- oder ausgeblendet
      const aktiv = knoepfe.find(k => k.b.classList.contains('aktiv')) || knoepfe[0];
      waehle(aktiv.wahl, aktiv.b);
      ueberlaufZeigen(leiste);
    }
  };
}

/* Die Abschnitte stehen in der Leiste neben dem Titel und lassen sich
   seitlich schieben, wenn sie nicht hineinpassen. Eine Bildlaufleiste sah
   dort aus wie ein Fehler; stattdessen läuft der Rand aus, auf dem noch
   etwas kommt (css/notebook.css). Mit der Maus schiebt das Rad seitlich –
   ohne Touchpad käme man sonst nicht an die hinteren Abschnitte. */
function ueberlaufZeigen(leiste) {
  const pruefe = () => {
    const rest = leiste.scrollWidth - leiste.clientWidth - leiste.scrollLeft;
    leiste.classList.toggle('mehr-links', leiste.scrollLeft > 1);
    leiste.classList.toggle('mehr-rechts', rest > 1);
  };
  pruefe();
  if (leiste.dataset.ueberlauf) return;
  leiste.dataset.ueberlauf = '1';
  leiste.addEventListener('scroll', pruefe, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(pruefe).observe(leiste);
  else window.addEventListener('resize', pruefe);
  leiste.addEventListener('wheel', e => {
    if (!e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const vorher = leiste.scrollLeft;
    leiste.scrollLeft += e.deltaY;
    // Am Ende angekommen: das Rad rollt wieder die Seite
    if (leiste.scrollLeft !== vorher) e.preventDefault();
  }, { passive: false });
}

/** Die gewählten (sonst alle) Seiten jetzt bauen – vor dem Drucken. */
function renderPagesNow(auswahl) {
  pageScalers.forEach((eintrag, index) => {
    if (!auswahl || auswahl.has(index + 1)) baueEintrag(eintrag);
  });
}

function wrapScaled(pageEl, width, height) {
  const scaler = document.createElement('div');
  scaler.className = 'j-page-scaler';
  // Startbreite, damit die 794px breite Seite vor dem ersten Messen
  // nicht kurz horizontal aus dem Layout ragt
  scaler.style.width = '100%';
  scaler.appendChild(pageEl);

  pageScalers.push({ scaler, pageEl, width, height });
  return scaler;
}
