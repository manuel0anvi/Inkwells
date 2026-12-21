/* ══════════════════════════════════════════════════════════════════════
   WEGKRITZELN: IST DAS EIN GEKRITZEL, UND WAS LIEGT DARUNTER?

   Wie in vielen Notiz-Apps: wer mit dem Stift hin und her über ein Wort
   kritzelt, löscht es. Hier steht nur die Rechnung (ohne Seite, ohne
   DOM), damit sie sich ohne App prüfen lässt (scripts/test-kritzeln.js).
   Angewendet wird sie in canvas/input.js (versucheWegzukritzeln).

   >>> Was ein Gekritzel ist <<<
   Ein Strich, der mindestens zweimal umkehrt (hin, her, hin) – entlang seiner Hauptrichtung
   (hin und her über ein Wort) oder quer dazu (Zickzack auf und ab, während
   er weiterwandert). Jede Strecke muss dabei ein gutes Stück der ganzen
   Ausdehnung überstreichen; ein Zittern zählt nicht. Und die Strecken
   liegen dicht beieinander: ein weit ausholendes Zickzack (Berge, eine
   Sinuskurve) wandert pro Strecke fast so weit, wie es hoch ist, und ist
   eine Zeichnung, kein Gekritzel.

   >>> Was darunter liegt <<<
   Ein Punkt gilt als überkritzelt, wenn er nahe am Pfad des Gekritzels
   liegt – etwa so nah, wie dessen Strecken auseinanderliegen.

   Erst stand hier zusätzlich „in der konvexen Hülle". Seit drei Strecken
   genügen (hin, her, hin), lässt die Hülle aber zwei Ecken des Wortes
   frei: wer oben links beginnt und unten rechts aufhört, hat oben rechts
   und unten links nichts in der Hülle. Ein Wort galt so nicht als
   überkritzelt (test:kritzeln). Was in den Tälern einer Zickzack-Linie
   liegt, schliesst schon der Abstand zum Pfad aus.

   Ob überhaupt gelöscht wird, entscheidet der Aufrufer: liegt nichts
   darunter, bleibt der Strich ein Strich. Gewöhnliche Schreibschrift
   („mmm") kehrt auch oft um – sie wird aber nicht über Vorhandenes
   geschrieben.
   ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  const MIN_UMKEHR = 2;         // zwei Umkehrungen = hin, her, hin. Vier waren zu viel Kritzeln (gemeldet)
  const MIN_WEG = 50;           // Seiten-Pixel: kürzer ist kein Gekritzel
  /* Gekritzelt wird schnell. Wer langsam hin und her über etwas fährt,
     zeichnet oder schreibt – gemeldet: „nur so langsam drübergehen soll
     nicht löschen". Gemessen wie bei der Schlinge (canvas/strokeSelect.js,
     LASSO_TEMPO = 0,8) in Bildschirm-Pixeln je Millisekunde, aber etwas
     niedriger: ein Gekritzel ist kurz, und Aufsetzen und Abheben fallen
     bei ihm stärker ins Gewicht. Erst 0,5 – auf Wunsch auf 0,4 gesenkt, damit
     gewöhnliches Kritzeln sicher reicht. Ruhiges Schreiben liegt darunter. */
  const MIN_TEMPO = 0.4;
  const MIN_HOEHE = 6;          // so weit muss jede Strecke mindestens ausholen
  const STRECKEN_ANTEIL = 0.35; // … und so viel der ganzen Ausdehnung
  const MAX_WANDERN = 0.6;      // Fortschritt je Strecke höchstens 0,6 × Höhe (Zickzack über ein Wort: ~0,2–0,4)
  const ANTEIL_GETROFFEN = 0.6; // so viel eines Strichs muss überkritzelt sein
  const SPITZ_COS = Math.cos(100 * Math.PI / 180);   // eine Spitze dreht die Richtung um mehr als 100°

  function wegLaenge(pts) {
    let l = 0;
    for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return l;
  }

  /* Gleichmässig abtasten: die Stiftpunkte liegen je nach Tempo dicht oder
     weit auseinander, und gezählt werden soll nach Länge, nicht nach Tempo. */
  function abtasten(pts, schritt) {
    if (!Array.isArray(pts) || !pts.length) return [];
    const aus = [{ x: pts[0].x, y: pts[0].y }];
    let rest = schritt;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      let t = rest;
      while (t <= l) {
        aus.push({ x: a.x + (b.x - a.x) * (t / l), y: a.y + (b.y - a.y) * (t / l) });
        t += schritt;
      }
      rest = t - l;
    }
    const z = pts.at(-1), letzt = aus.at(-1);
    if (z.x !== letzt.x || z.y !== letzt.y) aus.push({ x: z.x, y: z.y });
    return aus;
  }

  /* Umkehrungen mit Spielraum h: erst wer um mehr als h zurückgeht, kehrt um.
     Zurück kommen die Stellen (Index), an denen umgekehrt wurde – die Spitzen. */
  function umkehrStellen(werte, h) {
    const stellen = [];
    let richtung = 0, hoch = werte[0], tief = werte[0], hochI = 0, tiefI = 0;
    for (let i = 0; i < werte.length; i++) {
      const v = werte[i];
      if (v > hoch) { hoch = v; hochI = i; }
      if (v < tief) { tief = v; tiefI = i; }
      if (richtung !== -1 && hoch - v > h) { if (richtung === 1) stellen.push(hochI); richtung = -1; tief = v; tiefI = i; }
      else if (richtung !== 1 && v - tief > h) { if (richtung === -1) stellen.push(tiefI); richtung = 1; hoch = v; hochI = i; }
    }
    return stellen;
  }
  function umkehrungen(werte, h) { return umkehrStellen(werte, h).length; }

  /* Ist die Spitze bei Index i spitz – kehrt der Stift dort wirklich um,
     statt in einem Bogen herumzufahren? Verglichen wird die Richtung ein
     Stück vor der Spitze mit der ein Stück danach. Beim Kritzeln zeigen
     beide fast entgegengesetzt (über 100°), auf einem Kreis oder Bogen
     dreht sich die Richtung auf diesem Stück nur wenig. */
  function spitz(pts, i, stueck) {
    const n = Math.max(2, Math.round(stueck / 1.5));   // abgetastet im Abstand 1,5
    const a = pts[Math.max(0, i - n)], m = pts[i], b = pts[Math.min(pts.length - 1, i + n)];
    const ax = m.x - a.x, ay = m.y - a.y, bx = b.x - m.x, by = b.y - m.y;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (!la || !lb) return false;
    return (ax * bx + ay * by) / (la * lb) <= SPITZ_COS;
  }

  function ausdehnung(werte) {
    let lo = Infinity, hi = -Infinity;
    for (const v of werte) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return hi - lo;
  }

  /**
   * Ist der Strich ein Gekritzel? Dann die Angaben, mit denen sich prüfen
   * lässt, was darunter liegt – sonst null.
   * @param {Array<{x:number,y:number}>} roh  die Punkte des Strichs
   * @param {number} [breite]                 seine Strichbreite
   * @param {{dauer?:number, zoom?:number}} [zeit]  wie lange er dauerte (ms) und bei welchem Zoom;
   *                                          ohne Dauer wird das Tempo nicht geprüft
   */
  function alsKritzel(roh, breite, zeit) {
    if (!Array.isArray(roh) || roh.length < 8) return null;
    const weg = wegLaenge(roh);
    if (weg < MIN_WEG) return null;
    if (zeit && zeit.dauer > 0 && (weg * (zeit.zoom || 1)) / zeit.dauer < MIN_TEMPO) return null;
    const pts = abtasten(roh, 1.5);

    // Hauptrichtung aus der Streuung der Punkte
    let mx = 0, my = 0;
    for (const q of pts) { mx += q.x; my += q.y; }
    mx /= pts.length; my /= pts.length;
    let xx = 0, yy = 0, xy = 0;
    for (const q of pts) { const dx = q.x - mx, dy = q.y - my; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
    const w = 0.5 * Math.atan2(2 * xy, xx - yy);
    const ux = Math.cos(w), uy = Math.sin(w);
    const entlang = pts.map(q => q.x * ux + q.y * uy);
    const quer = pts.map(q => -q.x * uy + q.y * ux);

    const achse = (werte, andere) => {
      const hoehe = ausdehnung(werte);
      const stellen = umkehrStellen(werte, Math.max(3, hoehe * STRECKEN_ANTEIL));
      return { hoehe, stellen, umkehr: stellen.length, weite: ausdehnung(andere) };
    };
    const a = achse(entlang, quer), b = achse(quer, entlang);
    const s = b.umkehr > a.umkehr ? b : a;   // hin und her – oder auf und ab beim Wandern

    if (s.umkehr < MIN_UMKEHR || s.hoehe < MIN_HOEHE) return null;

    /* Mit nur zwei Umkehrungen wäre auch ein Kreis ein Gekritzel – und wer
       ein Wort einkreist, will es markieren, nicht löschen. Darum müssen
       die meisten Spitzen spitz sein. */
    const stueck = Math.max(4, s.hoehe * 0.25);
    const spitze = s.stellen.filter(i => spitz(pts, i, stueck)).length;
    if (spitze < Math.max(MIN_UMKEHR, Math.ceil(s.umkehr * 0.6))) return null;
    const abstandDerStrecken = s.weite / (s.umkehr + 1);
    if (abstandDerStrecken > s.hoehe * MAX_WANDERN) return null;

    /* Wie nah ein Punkt am Pfad liegen muss: etwa so weit, wie die Strecken
       auseinanderliegen – aber nie mehr als ein gutes Drittel der Höhe,
       sonst wäre bei einem weiten Zickzack wieder die ganze Fläche gemeint. */
    const nah = Math.max(6, Math.min(abstandDerStrecken * 1.5, s.hoehe * 0.35)) + (Number(breite) || 0) / 2;

    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    return { pfad: pts, nah, kasten: { x0, y0, x1, y1 }, umkehr: s.umkehr };
  }

  /* Liegt der Punkt unter dem Gekritzel? Erst der billige Kasten (um „nah"
     erweitert), dann der Abstand zum Pfad. */
  function unterKritzel(k, q) {
    const { x0, y0, x1, y1 } = k.kasten, n = k.nah;
    if (q.x < x0 - n || q.x > x1 + n || q.y < y0 - n || q.y > y1 + n) return false;
    const n2 = n * n;
    for (const p of k.pfad) {
      const dx = p.x - q.x, dy = p.y - q.y;
      if (dx * dx + dy * dy <= n2) return true;
    }
    return false;
  }

  /** Welcher Anteil dieser Punkte liegt unter dem Gekritzel (0…1)? */
  function anteilUnter(k, punkte) {
    if (!punkte || !punkte.length) return 0;
    let n = 0;
    for (const q of punkte) if (unterKritzel(k, q)) n++;
    return n / punkte.length;
  }

  /** Ist dieser Strich (oder Umriss) überkritzelt? */
  function strichUnter(k, pfad) {
    if (!Array.isArray(pfad) || !pfad.length) return false;
    // Kasten des Strichs gegen den des Gekritzels: das meiste fällt hier schon weg
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of pfad) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    const K = k.kasten;
    if (x1 < K.x0 || x0 > K.x1 || y1 < K.y0 || y0 > K.y1) return false;
    return anteilUnter(k, abtasten(pfad, 2)) >= ANTEIL_GETROFFEN;
  }

  /** Ist dieses Rechteck (ein getipptes Wort) überkritzelt? Gemessen an einem Raster darin. */
  function rechteckUnter(k, r) {
    if (!r || !(r.x1 > r.x0) || !(r.y1 > r.y0)) return false;
    const K = k.kasten;
    if (r.x1 < K.x0 || r.x0 > K.x1 || r.y1 < K.y0 || r.y0 > K.y1) return false;
    const punkte = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      punkte.push({ x: r.x0 + (r.x1 - r.x0) * (i + 0.5) / 5, y: r.y0 + (r.y1 - r.y0) * (j + 0.5) / 3 });
    }
    return anteilUnter(k, punkte) >= ANTEIL_GETROFFEN;
  }

  const api = { MIN_TEMPO, alsKritzel, strichUnter, rechteckUnter, anteilUnter, abtasten, umkehrungen };
  global.KritzelRechnung = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
