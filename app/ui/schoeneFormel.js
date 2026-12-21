'use strict';

/* ══════════════════════════════════════════════════════════════════════
   HANDGESCHRIEBENE FORMEL → FORMEL-OBJEKT, LOKAL

   Einkreisen (Schlinge), dann in der Leiste der Auswahl „Formel": ein
   Modell auf diesem Rechner liest die Striche als LaTeX (core/formelLeser.js
   im Hauptprozess). Es erscheint eine Vorschau – gesetzt und als Quelltext
   zum Verbessern –, und erst „Übernehmen" ersetzt die Handschrift durch ein
   Formel-Objekt an derselben Stelle und in derselben Höhe.

   >>> Warum nicht von selbst wie die Wörter <<<
   An echten Heften war gut ein Drittel der Lesungen richtig, und das Modell
   war sich bei manchen falschen genauso sicher wie bei richtigen. Eine
   falsche Formel, die still im Heft steht, ist schlimmer als eine
   ungelesene. Deshalb: zeigen, verbessern lassen, dann erst setzen.

   Das Modell (≈ 120 MB) kommt beim ersten Mal aus dem Netz – vorher wird
   gefragt. Danach geht nichts mehr hinaus.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const api = () => (window.api && window.api.formel) || null;
  let fenster = null;

  function schliesse() { if (fenster) { fenster.remove(); fenster = null; } }

  /** Seite, Leinwand und Rahmen der Auswahl (Seiten-Pixel) */
  function auswahl() {
    const sel = typeof window.strichAuswahl === 'function' ? window.strichAuswahl() : null;
    if (!sel || !sel.strokes.length) return null;
    const info = typeof getPage === 'function' ? getPage(sel.pageId) : null;
    const pgEl = document.querySelector('[data-pgid="' + CSS.escape(String(sel.pageId)) + '"]');
    const canvas = pgEl && pgEl.querySelector('.j-canvas:not(.live-canvas)');
    const rahmen = window.SchoeneSchriftRechnung.rahmenVon(sel.strokes);
    if (!info || !canvas || !rahmen) return null;
    return { page: info.page, pgEl, canvas, striche: sel.strokes, rahmen };
  }

  /* ── Beim ersten Mal: fragen und das Modell laden ─────────────────── */
  async function modellBereit() {
    const a = api();
    if (!a) return false;
    const st = await a.status();
    if (st?.da) return true;
    const mb = Math.round(((st && st.bytes) || 120e6) / 1e6);
    const ja = typeof showConfirm === 'function' ? await showConfirm(
      'Formeln erkennen: Dafür lädt Inkwells einmalig ein Modell herunter (' + mb + ' MB, Pix2Text, MIT-Lizenz). '
      + 'Danach läuft alles auf diesem Rechner – deine Handschrift verlässt ihn nie.') : false;
    if (!ja) return false;
    const weg = a.beimFortschritt((g, t) => {
      if (typeof toastFortschritt === 'function') toastFortschritt('Formel-Modell: ' + Math.round(100 * g / Math.max(1, t)) + ' %');
    });
    try {
      const r = await a.einrichten();
      if (!r || !r.ok) { if (typeof toast === 'function') toast('Das Formel-Modell ließ sich nicht laden. Ist das Internet da?', true); return false; }
      return true;
    } finally { weg(); }
  }

  /* ── Aus der Leiste der Auswahl ──────────────────────────────────────── */
  async function ausAuswahl() {
    const a = auswahl();
    if (!a || S.readOnly) return;
    if (!(await modellBereit())) return;
    if (typeof toastFortschritt === 'function') toastFortschritt('Formel wird gelesen …');
    const r = await api().lies(a.striche.map(window.SchoeneSchriftRechnung.flach));
    if (!r || !r.ok) { if (typeof toast === 'function') toast('Die Formel ließ sich nicht lesen.', true); return; }
    zeigeVorschau(a, r);
  }

  /** Wie sicher, in Worten – gemessen an echten Heften (core/formelLeser.js) */
  function sicherheit(r) {
    if (r.sicher >= 0.93 && r.schwach >= 0.75) return { stufe: 'hoch', text: 'Sicher gelesen – trotzdem kurz prüfen.' };
    if (r.sicher >= 0.85) return { stufe: 'mittel', text: 'Unsicher – bitte prüfen.' };
    return { stufe: 'niedrig', text: 'Sehr unsicher – wahrscheinlich falsch gelesen.' };
  }

  function zeigeVorschau(a, r) {
    schliesse();
    const f = document.createElement('div');
    f.className = 'schoen-formel';
    f.setAttribute('role', 'dialog');
    f.setAttribute('aria-label', 'Formel aus Handschrift');

    const vorschau = document.createElement('div');
    vorschau.className = 'schoen-formel-vorschau';
    const feld = document.createElement('input');
    feld.type = 'text';
    feld.className = 'schoen-formel-feld';
    feld.value = r.latex;
    feld.spellcheck = false;
    feld.setAttribute('aria-label', 'LaTeX');
    const hinweis = document.createElement('div');
    const s = sicherheit(r);
    hinweis.className = 'schoen-formel-hinweis stufe-' + s.stufe;
    hinweis.textContent = s.text;

    const zeichne = () => {
      const { html, fehler } = renderFormula(feld.value, false);
      vorschau.innerHTML = html || '';
      vorschau.classList.toggle('fehler', !!fehler || !html);
    };
    feld.addEventListener('input', zeichne);
    zeichne();

    const knoepfe = document.createElement('div');
    knoepfe.className = 'schoen-formel-knoepfe';
    const ab = document.createElement('button');
    ab.type = 'button'; ab.className = 'schoen-formel-ab'; ab.textContent = 'Abbrechen';
    ab.addEventListener('click', schliesse);
    const ok = document.createElement('button');
    ok.type = 'button'; ok.className = 'schoen-formel-ok'; ok.textContent = 'Übernehmen';
    ok.addEventListener('click', () => { if (uebernimm(a, feld.value.trim())) schliesse(); });
    knoepfe.append(ab, ok);
    feld.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); ok.click(); }
      if (e.key === 'Escape') { e.preventDefault(); schliesse(); }
    });

    f.append(vorschau, feld, hinweis, knoepfe);
    document.body.appendChild(f);

    // Unter die Formel, sonst darüber – immer im Fenster
    const pr = a.canvas.getBoundingClientRect();
    const zoom = a.canvas.offsetWidth > 0 ? pr.width / a.canvas.offsetWidth : 1;
    const links = pr.left + a.rahmen.x0 * zoom, unten = pr.top + a.rahmen.y1 * zoom, oben = pr.top + a.rahmen.y0 * zoom;
    const b = f.getBoundingClientRect();
    f.style.left = Math.max(8, Math.min(links, innerWidth - b.width - 8)) + 'px';
    f.style.top = (unten + 10 + b.height < innerHeight ? unten + 10 : Math.max(8, oben - b.height - 10)) + 'px';
    fenster = f;
    feld.focus();
    feld.select();
  }

  /* ── Übernehmen: Striche weg, Formel-Objekt da – ein Schritt ────────
     So hoch wie die Handschrift (die Formel wird dafür skaliert, wie wenn
     man sie am Griff grösser zieht) und an ihrer linken oberen Ecke. */
  function uebernimm(a, latex) {
    if (!latex || S.readOnly) return false;
    const { html } = renderFormula(latex, false);
    if (!html) return false;
    const mass = measureFormula(latex, false);
    if (!mass || !(mass.w > 0) || !(mass.h > 0)) return false;
    pushPageHistory(a.page);

    const weg = new Set(a.striche.map(s => s.id));
    S.strokeHistory[a.page.id] = (S.strokeHistory[a.page.id] || []).filter(s => !weg.has(s.id));
    a.page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[a.page.id]));
    if (typeof window.deselectStroke === 'function') window.deselectStroke();
    redrawStrokes(a.canvas, S.strokeHistory[a.page.id]);

    const hoehe = a.rahmen.y1 - a.rahmen.y0;
    const faktor = Math.max(0.6, Math.min(4, hoehe / mass.h));
    const obj = {
      id: uid(),
      kind: 'formula',
      latex,
      display: false,
      x: Math.max(0, a.rahmen.x0),
      y: Math.max(0, a.rahmen.y0 + (hoehe - mass.h * faktor) / 2),
      w: mass.w * faktor, h: mass.h * faktor,
      natW: mass.w, natH: mass.h,
      rot: 0,
      layer: 'front'
    };
    (a.page.objects || (a.page.objects = [])).push(obj);
    const ebene = a.pgEl.querySelector('.j-objects');
    if (ebene && typeof placeObject === 'function') placeObject(ebene, obj, a.page);
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
    return true;
  }

  document.addEventListener('pointerdown', (e) => { if (fenster && !fenster.contains(e.target)) schliesse(); }, true);

  window.SchoeneFormel = { ausAuswahl, zeigeVorschau, uebernimm, schliesse, verfuegbar: () => !!api() };
})();
