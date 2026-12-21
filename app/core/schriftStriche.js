'use strict';

/* ══════════════════════════════════════════════════════════════════════
   SCHRIFT ALS STRICHE: AUS EINEM GEDRUCKTEN WORT WERDEN STIFTSTRICHE

   „Schöne Schrift" (ui/schoeneSchrift.js) schreibt das gelesene Wort in
   Caveat. Als Text war es markierbar wie getippter Text und hatte die
   Dicke einer Schrift, die mit ihrer Grösse wächst (gemeldet am 3. 12.
   2026). Jetzt wird das Wort gezeichnet, und von jeder Linie der Buchstaben
   bleibt nur die Mitte: das Skelett. Es wird zu Strichen, wie sie der Stift
   macht – mit der Stiftbreite, die man eingestellt hat.

   >>> Der Weg <<<
     1. Die Oberfläche zeichnet das Wort gross (GROESSE px) auf eine
        Leinwand und gibt hierher die Maske: wo Tinte ist.
     2. duenne: Zhang-Suen-Verdünnung (Zhang & Suen, CACM 1984) – die
        Maske schrumpft von aussen, bis jede Linie ein Pixel breit ist.
     3. pfade: das Skelett als Linienzüge ablaufen. Knoten sind Enden und
        Kreuzungen; dazwischen liegt je ein Zug. Ein „o" ist ein Ring.
     4. Kurze Äste an Enden (Sporne, ein Rest der Verdünnung an Ecken)
        fallen weg; an einer Kreuzung werden die Züge, die am geradesten
        weiterlaufen, zu einem Strich verbunden (das „t" wird zwei Striche,
        nicht vier).
     5. Vereinfacht (Douglas-Peucker) und gerundet (Chaikin), damit keine
        Pixeltreppe bleibt.

   Alle Längen hier sind Pixel der Maske. Die Oberfläche rechnet in
   Seitenpunkte um. Geprüft von scripts/test-schrift-striche.js.
   ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  const GROESSE = 160;          // so gross wird das Wort für die Maske gezeichnet (px)

  /* ── 2. Verdünnen ──────────────────────────────────────────────────
     maske: Uint8Array w·h mit 0/1; der Rand muss leer sein. */
  function duenne(maske, w, h) {
    const b = Uint8Array.from(maske);
    const weg = [];
    let geaendert = true;
    while (geaendert) {
      geaendert = false;
      for (let schritt = 0; schritt < 2; schritt++) {
        weg.length = 0;
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            if (!b[i]) continue;
            const p2 = b[i - w], p3 = b[i - w + 1], p4 = b[i + 1], p5 = b[i + w + 1];
            const p6 = b[i + w], p7 = b[i + w - 1], p8 = b[i - 1], p9 = b[i - w - 1];
            const n = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
            if (n < 2 || n > 6) continue;
            const a = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
            if (a !== 1) continue;
            if (schritt === 0 ? (p2 && p4 && p6) || (p4 && p6 && p8) : (p2 && p4 && p8) || (p2 && p6 && p8)) continue;
            weg.push(i);
          }
        }
        for (const i of weg) b[i] = 0;
        if (weg.length) geaendert = true;
      }
    }
    /* Ein kleiner runder Fleck (der Punkt auf dem i) verschwindet bei
       Zhang-Suen ganz: ein 2×2-Rest wird in einem Durchgang gelöscht. Jeder
       Teil der Maske, von dem nichts blieb, behält seine Mitte. */
    const gesehen = new Uint8Array(maske.length);
    for (let s = 0; s < maske.length; s++) {
      if (!maske[s] || gesehen[s]) continue;
      const teil = [s];
      gesehen[s] = 1;
      let blieb = false, sx = 0, sy = 0;
      for (let k = 0; k < teil.length; k++) {
        const i = teil[k];
        if (b[i]) blieb = true;
        sx += i % w; sy += Math.floor(i / w);
        for (const j of [i + 1, i - 1, i + w, i - w, i + w + 1, i + w - 1, i - w + 1, i - w - 1]) {
          if (j >= 0 && j < maske.length && maske[j] && !gesehen[j]) { gesehen[j] = 1; teil.push(j); }
        }
      }
      if (blieb) continue;
      const mx = sx / teil.length, my = sy / teil.length;
      let best = teil[0], d = Infinity;
      for (const i of teil) {
        const e = (i % w - mx) ** 2 + (Math.floor(i / w) - my) ** 2;
        if (e < d) { d = e; best = i; }
      }
      b[best] = 1;
    }
    return b;
  }

  /* Nachbarn eines Skelett-Pixels: die vier geraden immer, ein schräger nur,
     wenn keiner der beiden geraden daneben gesetzt ist. Sonst bildet jede
     Treppenstufe ein kleines Dreieck, und der Zug liefe im Kreis. */
  function nachbarn(b, w, i) {
    const aus = [];
    const r = b[i + 1], l = b[i - 1], u = b[i + w], o = b[i - w];
    if (r) aus.push(i + 1);
    if (l) aus.push(i - 1);
    if (u) aus.push(i + w);
    if (o) aus.push(i - w);
    if (b[i + w + 1] && !r && !u) aus.push(i + w + 1);
    if (b[i + w - 1] && !l && !u) aus.push(i + w - 1);
    if (b[i - w + 1] && !r && !o) aus.push(i - w + 1);
    if (b[i - w - 1] && !l && !o) aus.push(i - w - 1);
    return aus;
  }

  /* ── 3. Ablaufen ───────────────────────────────────────────────────
     Ergebnis: Züge { pts:[Pixelindex], a, b } mit a/b = Knoten-Cluster
     an Anfang und Ende (null = freies Ende, „ring" = geschlossen). */
  function zuege(b, w, h) {
    const grad = new Map();
    for (let i = 0; i < b.length; i++) if (b[i]) grad.set(i, nachbarn(b, w, i).length);
    // Knoten: alles ausser Linienmitte. Aneinanderliegende Kreuzungspixel bilden einen Cluster
    const cluster = new Map();
    let nr = 0;
    for (const [i, g] of grad) {
      if (g === 2 || cluster.has(i)) continue;
      const id = nr++;
      const stapel = [i];
      cluster.set(i, id);
      while (stapel.length) {
        const j = stapel.pop();
        if (grad.get(j) === 1 || grad.get(j) === 0) continue;   // ein Ende ist ein Cluster für sich
        for (const k of nachbarn(b, w, j)) {
          if (cluster.has(k) || grad.get(k) === 2 || grad.get(k) === 1) continue;
          cluster.set(k, id);
          stapel.push(k);
        }
      }
    }
    const kante = new Set();
    const schluessel = (p, q) => p < q ? p + ':' + q : q + ':' + p;
    const besucht = new Set();
    const aus = [];
    for (const [i] of cluster) {
      if (grad.get(i) === 0) { aus.push({ pts: [i], a: null, b: null }); continue; }
      for (const n of nachbarn(b, w, i)) {
        if (kante.has(schluessel(i, n))) continue;
        // Innerhalb eines Kreuzungs-Clusters gibt es keinen Zug
        if (cluster.has(n) && cluster.get(n) === cluster.get(i)) { kante.add(schluessel(i, n)); continue; }
        const pts = [i];
        let vor = i, jetzt = n;
        kante.add(schluessel(i, n));
        for (;;) {
          pts.push(jetzt);
          if (cluster.has(jetzt)) break;
          besucht.add(jetzt);
          const weiter = nachbarn(b, w, jetzt).find(k => k !== vor && !kante.has(schluessel(jetzt, k)));
          if (weiter === undefined) break;
          kante.add(schluessel(jetzt, weiter));
          vor = jetzt; jetzt = weiter;
        }
        const ende = pts.at(-1);
        aus.push({ pts, a: grad.get(i) === 1 ? null : cluster.get(i), b: cluster.has(ende) && grad.get(ende) !== 1 ? cluster.get(ende) : null });
      }
    }
    // Ringe ohne jeden Knoten („o", „0")
    for (const [i, g] of grad) {
      if (g !== 2 || besucht.has(i) || cluster.has(i)) continue;
      const pts = [i];
      besucht.add(i);
      let vor = -1, jetzt = i;
      for (;;) {
        const weiter = nachbarn(b, w, jetzt).find(k => k !== vor && !besucht.has(k));
        if (weiter === undefined) break;
        besucht.add(weiter);
        pts.push(weiter);
        vor = jetzt; jetzt = weiter;
      }
      pts.push(i);
      aus.push({ pts, a: 'ring', b: 'ring' });
    }
    return aus;
  }

  /* ── 4. Sporne weg, Kreuzungen verbinden ───────────────────────────── */
  const laengeVon = (pts) => {
    let l = 0;
    for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return l;
  };

  /** Richtung, in die ein Zug von seinem Ende (anfang: true = pts[0]) in den Knoten hineinläuft */
  function endRichtung(pts, anfang, weit) {
    const folge = anfang ? pts : pts.slice().reverse();
    const e = folge[0];
    let l = 0, q = folge[folge.length - 1];
    for (let i = 1; i < folge.length; i++) {
      l += Math.hypot(folge[i].x - folge[i - 1].x, folge[i].y - folge[i - 1].y);
      if (l >= weit) { q = folge[i]; break; }
    }
    const dx = e.x - q.x, dy = e.y - q.y, n = Math.hypot(dx, dy) || 1;
    return { x: dx / n, y: dy / n };
  }

  function verbinde(zs, sporn) {
    // Sporne: ein freies Ende, das nach kurzer Strecke in eine Kreuzung läuft
    let liste = zs.filter(z => !(z.a !== 'ring' && ((z.a === null) !== (z.b === null)) && laengeVon(z.pts) < sporn));
    // Ganz kurze Züge zwischen zwei Kreuzungen sind Reste eines Clusters
    liste = liste.filter(z => !(z.a !== null && z.b !== null && z.a !== 'ring' && laengeVon(z.pts) < 2));
    let weiter = true;
    while (weiter) {
      weiter = false;
      const enden = new Map();   // Cluster → [{ z, anfang }]
      for (const z of liste) {
        if (z.a === 'ring') continue;
        if (z.a !== null) { if (!enden.has(z.a)) enden.set(z.a, []); enden.get(z.a).push({ z, anfang: true }); }
        if (z.b !== null) { if (!enden.has(z.b)) enden.set(z.b, []); enden.get(z.b).push({ z, anfang: false }); }
      }
      for (const [, e] of enden) {
        if (e.length < 2) continue;
        // Das Paar, das am geradesten durch den Knoten läuft
        let best = null, wert = 0.3;   // mindestens grob gegenläufig (cos < −0,3)
        for (let i = 0; i < e.length; i++) {
          for (let j = i + 1; j < e.length; j++) {
            if (e[i].z === e[j].z && e.length > 2) continue;
            const ri = endRichtung(e[i].z.pts, e[i].anfang, sporn), rj = endRichtung(e[j].z.pts, e[j].anfang, sporn);
            const gegen = -(ri.x * rj.x + ri.y * rj.y);
            if (gegen > wert || (e.length === 2 && !best)) { wert = gegen; best = [e[i], e[j]]; }
          }
        }
        if (!best) continue;
        const [p, q] = best;
        if (p.z === q.z) {
          // Ein Zug, der mit beiden Enden im selben Knoten endet: ein Ring
          p.z.a = 'ring'; p.z.b = 'ring';
          p.z.pts.push(p.z.pts[0]);
        } else {
          // p läuft in den Knoten hinein, q heraus
          const vorne = p.anfang ? p.z.pts.slice().reverse() : p.z.pts;
          const hinten = q.anfang ? q.z.pts : q.z.pts.slice().reverse();
          const neu = { pts: vorne.concat(hinten), a: p.anfang ? p.z.b : p.z.a, b: q.anfang ? q.z.b : q.z.a };
          liste = liste.filter(z => z !== p.z && z !== q.z);
          liste.push(neu);
        }
        weiter = true;
        break;
      }
    }
    return liste;
  }

  /* ── 5. Glätten ────────────────────────────────────────────────────── */
  function vereinfache(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const behalte = new Uint8Array(pts.length);
    behalte[0] = behalte[pts.length - 1] = 1;
    const stapel = [[0, pts.length - 1]];
    while (stapel.length) {
      const [a, b] = stapel.pop();
      const A = pts[a], B = pts[b];
      const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy);
      let max = 0, bei = -1;
      for (let i = a + 1; i < b; i++) {
        const d = l ? Math.abs(dy * pts[i].x - dx * pts[i].y + B.x * A.y - B.y * A.x) / l : Math.hypot(pts[i].x - A.x, pts[i].y - A.y);
        if (d > max) { max = d; bei = i; }
      }
      if (max > eps && bei > 0) { behalte[bei] = 1; stapel.push([a, bei], [bei, b]); }
    }
    return pts.filter((_, i) => behalte[i]);
  }

  function chaikin(pts, runden, geschlossen) {
    let p = pts;
    for (let r = 0; r < runden && p.length > 2; r++) {
      const neu = geschlossen ? [] : [p[0]];
      const n = geschlossen ? p.length - 1 : p.length - 1;
      for (let i = 0; i < n; i++) {
        const a = p[i], b = p[i + 1];
        neu.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y }, { x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
      }
      if (geschlossen) neu.push(neu[0]); else neu.push(p[p.length - 1]);
      p = neu;
    }
    return p;
  }

  /**
   * Aus einer Maske die Striche.
   * @param {{maske:Uint8Array, w:number, h:number}} bild  1 = Tinte; der Rand muss leer sein
   * @param {{sporn?:number, eps?:number}} opt   Längen in Pixeln der Maske
   * @returns {Array<Array<{x,y}>>}  Linienzüge in Pixeln (Mitte des Pixels)
   */
  function ausMaske(bild, opt = {}) {
    const { maske, w, h } = bild;
    const sporn = opt.sporn ?? GROESSE * 0.06;
    const eps = opt.eps ?? 0.6;
    const skelett = duenne(maske, w, h);
    const alsPunkt = (i) => ({ x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 });
    const zs = zuege(skelett, w, h).map(z => ({ ...z, pts: z.pts.map(alsPunkt) }));
    return verbinde(zs, sporn).map(z => {
      const ring = z.a === 'ring';
      if (z.pts.length === 1) return [z.pts[0], { x: z.pts[0].x + 0.01, y: z.pts[0].y }];
      return chaikin(vereinfache(z.pts, eps), 2, ring);
    });
  }

  const api = { ausMaske, duenne, vereinfache, chaikin, GROESSE };
  global.SchriftStriche = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
