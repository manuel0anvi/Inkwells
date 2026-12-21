'use strict';

/* ══════════════════════════════════════════════════════════════════════
   SCHÖNE TINTE: DER STRICH BLEIBT HANDSCHRIFT, NUR OHNE ZITTERN

   Anders als „Schöne Schrift" (ui/schoeneSchrift.js) wird hier nichts
   gelesen und nichts zu Text. Es braucht kein Windows, kein Netz, kein
   Modell – reine Geometrie, auf jedem Rechner und auf der Website gleich.

   >>> Was passiert <<<
   Nach dem Abheben ersetzt eine kurze Kette kubischer Bézierkurven die
   rohen Stiftpunkte. Die Kurven dürfen höchstens um TOLERANZ vom
   Geschriebenen abweichen: das Zittern der Hand (ein, zwei Bildpunkte)
   fällt weg, die Form der Buchstaben bleibt. So machen es auch die
   bekannten Notiz-Apps; das Verfahren ist die Kurvenanpassung nach
   Philip J. Schneider („An Algorithm for Automatically Fitting Digitized
   Curves", Graphics Gems, 1990) – hier eigens neu geschrieben.

   >>> Warum Ecken eigens gesucht werden <<<
   Eine Kurve über ein „n" oder „M" hinweg runde die Spitzen ab, und das
   „n" sähe aus wie ein „u" auf dem Kopf. Wo der Strich scharf umkehrt,
   wird er deshalb geteilt; jedes Stück bekommt eigene Kurven, die Ecke
   bleibt eine Ecke.

   >>> Warum am Ende wieder Punkte stehen und keine Kurven <<<
   Gespeichert, geteilt, radiert und gedruckt wird `path` als Punktliste
   (core/data.js, core/inkSvg.js). Die Kurven werden deshalb dicht genug
   abgelaufen, dass die Zeichnerei (Quadratkurven durch die Mittelpunkte)
   sie nicht mehr von echten Kurven unterscheidet. Das Heftformat ändert
   sich nicht – Fassung 1 und die Website zeigen den geglätteten Strich
   ohne jede Anpassung, FORMAT_STAND bleibt.

   >>> Der Druck <<<
   Mit echtem Stiftdruck wird nur das Rauschen darin geglättet. Ohne
   (Maus, Finger) wird auf Wunsch einer erzeugt: am Anfang und am Ende
   läuft der Strich spitz aus, schnell Gezogenes wird etwas dünner –
   der Abstand der rohen Punkte verrät die Geschwindigkeit. Erst das
   lässt den glatten Strich nach Stift aussehen statt nach Vektorlinie.

   Alle Längen sind Seitenpunkte. `massstab` ist der Zoom beim Schreiben:
   das Zittern der Hand ist auf dem BILDSCHIRM gleich gross, auf der
   Seite bei 200 % also halb so gross.

   Geprüft von scripts/test-schoene-tinte.js.
   ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  const TOLERANZ = 0.9;          // so weit darf die Kurve vom Geschriebenen weg (Bildschirmpunkte)
  const ECKE_GRAD = 75;          // mehr Richtungswechsel als das ist eine Ecke
  const ECKE_FENSTER = 3.5;      // über diese Bogenlänge wird die Richtung gemessen
  const FLACH = 0.06;            // so weit darf die Punktfolge von der Kurve weg
  const MAX_SCHRITT = 4;         // längster Abstand zweier Punkte im Ergebnis
  const MIN_ABSTAND = 0.35;      // näher beieinander ist es derselbe Punkt
  const DRUCK_MITTE = 0.35;      // dieselbe Mitte wie StrichForm (core/inkSvg.js)
  const DRUCK_SPANNE = 0.05;     // dieselbe Regel wie hatDruck

  /* ── Kleine Vektorrechnung ─────────────────────────────────────────── */
  const plus = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  const minus = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const mal = (a, k) => ({ x: a.x * k, y: a.y * k });
  const skalar = (a, b) => a.x * b.x + a.y * b.y;
  const laenge = (a) => Math.hypot(a.x, a.y);
  const abstand2 = (a, b) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
  function einheit(a) {
    const l = laenge(a);
    return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
  }

  function bezierPunkt(b, t) {
    const s = 1 - t;
    const k0 = s * s * s, k1 = 3 * s * s * t, k2 = 3 * s * t * t, k3 = t * t * t;
    return {
      x: b[0].x * k0 + b[1].x * k1 + b[2].x * k2 + b[3].x * k3,
      y: b[0].y * k0 + b[1].y * k1 + b[2].y * k2 + b[3].y * k3
    };
  }
  function bezierAbl1(b, t) {
    const s = 1 - t;
    const d0 = minus(b[1], b[0]), d1 = minus(b[2], b[1]), d2 = minus(b[3], b[2]);
    return plus(plus(mal(d0, 3 * s * s), mal(d1, 6 * s * t)), mal(d2, 3 * t * t));
  }
  function bezierAbl2(b, t) {
    const e0 = plus(minus(b[2], mal(b[1], 2)), b[0]);
    const e1 = plus(minus(b[3], mal(b[2], 2)), b[1]);
    return plus(mal(e0, 6 * (1 - t)), mal(e1, 6 * t));
  }

  /* ══════════════════════════════════════════════════════════════════
     VORBEREITEN: DOPPELTE PUNKTE WEG, BOGENLÄNGE DAZU
     ══════════════════════════════════════════════════════════════════ */
  function saeubere(roh, minAbst) {
    const aus = [];
    for (const p of roh) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const q = { x: p.x, y: p.y, p: Number.isFinite(p.p) ? p.p : undefined };
      if (aus.length && abstand2(aus[aus.length - 1], q) < minAbst * minAbst) {
        // Das Ende des Strichs zählt: der letzte rohe Punkt ersetzt den zu nahen davor
        if (aus.length > 1 && p === roh[roh.length - 1]) aus[aus.length - 1] = q;
        continue;
      }
      aus.push(q);
    }
    return aus;
  }

  function bogen(pts) {
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.sqrt(abstand2(pts[i], pts[i - 1])));
    return s;
  }

  /* Ein, zwei Durchgänge mit [1 2 1]/4 nehmen das gröbste Zittern weg,
     bevor Richtungen gemessen werden. Ecken und Enden bleiben stehen. */
  function vorglaetten(pts, fest, durchgaenge) {
    let a = pts.map(p => ({ x: p.x, y: p.y }));
    for (let d = 0; d < durchgaenge; d++) {
      const b = a.map(p => ({ x: p.x, y: p.y }));
      for (let i = 1; i < a.length - 1; i++) {
        if (fest.has(i)) continue;
        b[i].x = (a[i - 1].x + 2 * a[i].x + a[i + 1].x) / 4;
        b[i].y = (a[i - 1].y + 2 * a[i].y + a[i + 1].y) / 4;
      }
      a = b;
    }
    return a;
  }

  /* ══════════════════════════════════════════════════════════════════
     ECKEN FINDEN

     Die Richtung wird nicht zwischen Nachbarpunkten gemessen – dort ist
     sie reines Zittern –, sondern über ein Stück Bogen davor und danach.
     Eine Ecke ist, wo der Wechsel über ECKE_GRAD liegt UND größer ist als
     bei allen Nachbarn im Fenster: sonst würde eine Umkehr gleich als
     drei, vier Ecken nebeneinander gezählt.
     ══════════════════════════════════════════════════════════════════ */
  function findeEcken(pts, s, fenster, grenzeGrad) {
    const n = pts.length;
    const wechsel = new Array(n).fill(0);
    const cosGrenze = Math.cos(grenzeGrad * Math.PI / 180);
    let a = 0, b = 0;
    for (let i = 1; i < n - 1; i++) {
      while (a < i && s[i] - s[a + 1] >= fenster) a++;
      if (b < i) b = i;
      while (b < n - 1 && s[b] - s[i] < fenster) b++;
      // Am Rand des Strichs ist das Fenster kürzer als verlangt – dort keine Ecke erzwingen
      if (s[i] - s[a] < fenster * 0.6 || s[b] - s[i] < fenster * 0.6) continue;
      const rein = einheit(minus(pts[i], pts[a]));
      const raus = einheit(minus(pts[b], pts[i]));
      const c = skalar(rein, raus);
      if (c < cosGrenze) wechsel[i] = 1 - c;   // 0 … 2, größer = schärfer
    }
    const ecken = [];
    for (let i = 1; i < n - 1; i++) {
      if (!wechsel[i]) continue;
      let groesste = true;
      for (let j = i - 1; j >= 0 && s[i] - s[j] < fenster; j--) if (wechsel[j] > wechsel[i]) { groesste = false; break; }
      if (groesste) for (let j = i + 1; j < n && s[j] - s[i] < fenster; j++) if (wechsel[j] >= wechsel[i]) { groesste = false; break; }
      if (groesste && (!ecken.length || s[i] - s[ecken[ecken.length - 1]] >= fenster)) ecken.push(i);
    }
    return ecken;
  }

  /* ══════════════════════════════════════════════════════════════════
     KURVEN ANPASSEN (nach Schneider)

     Ein Stück zwischen zwei Ecken bekommt erst EINE kubische Kurve, die
     die Punkte nach kleinsten Quadraten trifft. Liegt ein Punkt weiter
     als die Toleranz weg, wird am schlimmsten Punkt geteilt und jede
     Hälfte für sich angepasst – mit derselben Richtung an der Teilstelle,
     damit dort kein Knick entsteht.

     Verglichen werden QUADRATE der Abstände gegen toleranz², wie es die
     bekannten Umsetzungen tun: die Wurzel braucht es nie.
     ══════════════════════════════════════════════════════════════════ */
  function sehnenParameter(P, erst, letzt) {
    const u = [0];
    for (let i = erst + 1; i <= letzt; i++) u.push(u[u.length - 1] + Math.sqrt(abstand2(P[i], P[i - 1])));
    const ges = u[u.length - 1] || 1;
    return u.map(v => v / ges);
  }

  function baueKurve(P, erst, letzt, u, t1, t2) {
    const p0 = P[erst], p3 = P[letzt];
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let i = 0; i < u.length; i++) {
      const t = u[i], s = 1 - t;
      const b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
      const a0 = mal(t1, b1), a1 = mal(t2, b2);
      c00 += skalar(a0, a0); c01 += skalar(a0, a1); c11 += skalar(a1, a1);
      const rest = minus(P[erst + i], plus(mal(p0, b0 + b1), mal(p3, b2 + b3)));
      x0 += skalar(a0, rest); x1 += skalar(a1, rest);
    }
    const det = c00 * c11 - c01 * c01;
    const sehne = Math.sqrt(abstand2(p0, p3));
    let aL = 0, aR = 0;
    if (Math.abs(det) > 1e-12) {
      aL = (x0 * c11 - x1 * c01) / det;
      aR = (c00 * x1 - c01 * x0) / det;
    }
    /* Ein negativer oder winziger Hebel gäbe eine Schleife oder einen Knick.
       Ein zu langer schiesst über das Ziel hinaus – beides fällt auf die
       übliche Schätzung zurück: ein Drittel der Sehne. */
    const klein = 1e-6 * sehne;
    if (!(aL > klein) || !(aR > klein) || aL > 1.5 * sehne || aR > 1.5 * sehne) aL = aR = sehne / 3;
    return [p0, plus(p0, mal(t1, aL)), plus(p3, mal(t2, aR)), p3];
  }

  function groessterFehler(P, erst, letzt, b, u) {
    let max = 0, bei = Math.floor((erst + letzt) / 2);
    for (let i = 1; i < u.length - 1; i++) {
      const d = abstand2(bezierPunkt(b, u[i]), P[erst + i]);
      if (d > max) { max = d; bei = erst + i; }
    }
    return { max, bei };
  }

  // Ein Newton-Schritt je Punkt: der Parameter rückt dorthin, wo die Kurve dem Punkt am nächsten ist
  function verbessereParameter(P, erst, b, u) {
    return u.map((t, i) => {
      const q = minus(bezierPunkt(b, t), P[erst + i]);
      const d1 = bezierAbl1(b, t), d2 = bezierAbl2(b, t);
      const zaehler = skalar(q, d1);
      const nenner = skalar(d1, d1) + skalar(q, d2);
      if (Math.abs(nenner) < 1e-12) return t;
      return Math.max(0, Math.min(1, t - zaehler / nenner));
    });
  }

  function passeAn(P, erst, letzt, t1, t2, tol2, aus, tiefe) {
    if (letzt - erst === 1) {
      const d = Math.sqrt(abstand2(P[erst], P[letzt])) / 3;
      aus.push([P[erst], plus(P[erst], mal(t1, d)), plus(P[letzt], mal(t2, d)), P[letzt]]);
      return;
    }
    let u = sehnenParameter(P, erst, letzt);
    let b = baueKurve(P, erst, letzt, u, t1, t2);
    let f = groessterFehler(P, erst, letzt, b, u);
    if (f.max <= tol2) { aus.push(b); return; }
    // Knapp daneben: erst die Parameter verbessern, das spart oft das Teilen
    if (f.max <= tol2 * 4) {
      for (let k = 0; k < 4; k++) {
        u = verbessereParameter(P, erst, b, u);
        b = baueKurve(P, erst, letzt, u, t1, t2);
        f = groessterFehler(P, erst, letzt, b, u);
        if (f.max <= tol2) { aus.push(b); return; }
      }
    }
    // Sicherung gegen endloses Teilen bei kaputten Eingaben
    if (tiefe > 14) { aus.push(b); return; }
    let mitte = f.bei;
    if (mitte <= erst) mitte = erst + 1;
    if (mitte >= letzt) mitte = letzt - 1;
    let tm = einheit(minus(P[mitte - 1], P[mitte + 1]));
    if (!tm.x && !tm.y) tm = einheit(minus(P[mitte - 1], P[mitte]));
    passeAn(P, erst, mitte, t1, tm, tol2, aus, tiefe + 1);
    passeAn(P, mitte, letzt, mal(tm, -1), t2, tol2, aus, tiefe + 1);
  }

  /* Die Richtung am Rand eines Stücks: zum Schwerpunkt der ersten Punkte
     im Fenster, nicht zum Nachbarn – der liegt oft quer daneben. */
  function randRichtung(P, s, von, nach, fenster) {
    const schritt = nach > von ? 1 : -1;
    let sx = 0, sy = 0, n = 0;
    for (let i = von + schritt; schritt > 0 ? i <= nach : i >= nach; i += schritt) {
      sx += P[i].x; sy += P[i].y; n++;
      if (Math.abs(s[i] - s[von]) >= fenster) break;
    }
    const r = n ? einheit({ x: sx / n - P[von].x, y: sy / n - P[von].y }) : { x: 0, y: 0 };
    if (r.x || r.y) return r;
    return einheit(minus(P[nach], P[von]));
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE KURVEN WIEDER ALS PUNKTE

     So viele Teilpunkte je Kurve, dass sie höchstens FLACH von der Kurve
     abweichen (die übliche Abschätzung über die zweiten Differenzen der
     Kontrollpunkte), aber nie weiter als MAX_SCHRITT auseinander – der
     Druck braucht Stützstellen auch auf geraden Stücken.
     ══════════════════════════════════════════════════════════════════ */
  function ablaufen(kurven, flach, maxSchritt) {
    const aus = [kurven[0][0]];
    for (const b of kurven) {
      const e0 = laenge(plus(minus(b[0], mal(b[1], 2)), b[2]));
      const e1 = laenge(plus(minus(b[1], mal(b[2], 2)), b[3]));
      const netz = laenge(minus(b[1], b[0])) + laenge(minus(b[2], b[1])) + laenge(minus(b[3], b[2]));
      let n = Math.ceil(Math.sqrt(0.75 * Math.max(e0, e1) / flach));
      n = Math.max(1, n, Math.ceil(netz / maxSchritt));
      n = Math.min(n, 200);
      for (let k = 1; k <= n; k++) aus.push(bezierPunkt(b, k / n));
    }
    return aus;
  }

  /* ══════════════════════════════════════════════════════════════════
     DER DRUCK ENTLANG DES STRICHS
     ══════════════════════════════════════════════════════════════════ */
  function hatEchtenDruck(pts) {
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) {
      if (!Number.isFinite(p.p)) continue;
      if (p.p < lo) lo = p.p;
      if (p.p > hi) hi = p.p;
    }
    return hi - lo > DRUCK_SPANNE;
  }

  // Mittel über ±fenster Bogenlänge – das Rauschen des Sensors fällt weg, An- und Abschwellen bleibt
  function glaetteWerte(werte, s, fenster) {
    const aus = new Array(werte.length);
    let a = 0, b = 0, summe = 0;
    for (let i = 0; i < werte.length; i++) {
      while (b < werte.length && s[b] - s[i] <= fenster) { summe += werte[b]; b++; }
      while (s[i] - s[a] > fenster) { summe -= werte[a]; a++; }
      aus[i] = summe / (b - a);
    }
    return aus;
  }

  function anStelle(werte, s, ziel) {
    if (ziel <= s[0]) return werte[0];
    const n = s.length - 1;
    if (ziel >= s[n]) return werte[n];
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= ziel) lo = m; else hi = m; }
    const t = (ziel - s[lo]) / ((s[hi] - s[lo]) || 1);
    return werte[lo] + (werte[hi] - werte[lo]) * t;
  }

  const sanft = (t) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };

  /* Erzeugter Druck. Die Geschwindigkeit kommt aus dem Abstand der ROHEN
     Punkte: der Stift meldet sich in festem Takt, weiter auseinander heisst
     schneller. Schnell wird etwas dünner, langsam etwas kräftiger – nur ein
     Hauch, sonst sieht es nach Pinsel aus. */
  function erzeugeDruck(roh, sRoh, breite, massstab) {
    const abst = [];
    for (let i = 1; i < roh.length; i++) abst.push(sRoh[i] - sRoh[i - 1]);
    const sortiert = abst.filter(d => d > 0).sort((a, b) => a - b);
    const median = sortiert.length ? sortiert[sortiert.length >> 1] : 1;
    const tempo = roh.map((_, i) => {
      const d = i === 0 ? abst[0] : abst[i - 1];
      return median > 0 && d > 0 ? Math.max(0.8, Math.min(1.15, Math.pow(median / d, 0.3))) : 1;
    });
    const ruhig = glaetteWerte(tempo, sRoh, 6 / massstab);
    const ges = sRoh[sRoh.length - 1];
    const anfang = Math.min(0.2 * ges, 2 * breite + 3);
    const ende = Math.min(0.3 * ges, 3 * breite + 5);
    return roh.map((_, i) => {
      const s = sRoh[i];
      let spitz = 1;
      if (anfang > 0 && s < anfang) spitz = Math.min(spitz, 0.35 + 0.65 * sanft(s / anfang));
      if (ende > 0 && ges - s < ende) spitz = Math.min(spitz, 0.2 + 0.8 * sanft((ges - s) / ende));
      return Math.max(0.05, Math.min(1, DRUCK_MITTE * ruhig[i] * spitz));
    });
  }

  /* ══════════════════════════════════════════════════════════════════
     DER GANZE WEG

     glaette(strich, opt) gibt einen neuen `path` zurück oder null, wenn
     es nichts zu glätten gibt (Punkt, i-Tüpfelchen, Gerade, Radierer).
     Der Strich selbst bleibt unangetastet – das entscheidet, wer ruft.

       opt.massstab   Zoom beim Schreiben (1 = 100 %)
       opt.staerke    0 … 1, wie kräftig geglättet wird (Vorgabe 0,5)
       opt.druck      'echt' (Vorgabe: echten behalten, sonst erzeugen),
                      'aus' (keinen Druck schreiben)
     ══════════════════════════════════════════════════════════════════ */
  function glaette(strich, opt = {}) {
    if (!strich || strich.isEraser || strich.isHL || strich.isHighlighter || strich.isGeometric) return null;
    const roh = Array.isArray(strich.path) ? strich.path : null;
    if (!roh || roh.length < 3) return null;

    const massstab = Number.isFinite(opt.massstab) && opt.massstab > 0 ? opt.massstab : 1;
    const staerke = Number.isFinite(opt.staerke) ? Math.max(0, Math.min(1, opt.staerke)) : 0.5;
    const breite = Number.isFinite(strich.width) && strich.width > 0 ? strich.width : 2;

    const P = saeubere(roh, MIN_ABSTAND / massstab);
    if (P.length < 3) return null;
    const s = bogen(P);
    const ges = s[s.length - 1];
    // Kleiner als ein paar Bildpunkte: ein Tüpfelchen, dort gibt es nichts zu glätten
    if (ges < 4 / massstab) return null;

    const tol = TOLERANZ * (0.5 + staerke) / massstab;
    const fenster = ECKE_FENSTER / massstab;

    const ecken = findeEcken(vorglaetten(P, new Set(), 1), s, fenster, ECKE_GRAD);
    const fest = new Set(ecken);
    const G = vorglaetten(P, fest, staerke > 0.25 ? 2 : 1);
    G[0] = { x: P[0].x, y: P[0].y };
    G[G.length - 1] = { x: P[P.length - 1].x, y: P[P.length - 1].y };
    const sG = bogen(G);

    const grenzen = [0, ...ecken, G.length - 1];
    const kurven = [];
    for (let k = 0; k < grenzen.length - 1; k++) {
      const a = grenzen[k], b = grenzen[k + 1];
      if (b - a < 1) continue;
      const t1 = randRichtung(G, sG, a, b, fenster);
      const t2 = randRichtung(G, sG, b, a, fenster);
      passeAn(G, a, b, t1, t2, tol * tol, kurven, 0);
    }
    if (!kurven.length) return null;

    const neu = ablaufen(kurven, FLACH / massstab, MAX_SCHRITT / massstab);
    if (neu.length < 2) return null;

    // Der Druck: an der gleichen relativen Stelle des Bogens abgelesen
    let druck = null;
    if (opt.druck !== 'aus') {
      if (hatEchtenDruck(P)) {
        const werte = P.map(p => Number.isFinite(p.p) ? p.p : DRUCK_MITTE);
        // Zweimal hintereinander: ein Dreiecksfenster, dessen Ränder nicht springen
        druck = glaetteWerte(glaetteWerte(werte, s, 3 / massstab), s, 3 / massstab);
      } else if (opt.druckErzeugen !== false) {
        druck = erzeugeDruck(P, s, breite, massstab);
      }
    }
    const sNeu = bogen(neu);
    const gesNeu = sNeu[sNeu.length - 1] || 1;
    return neu.map((q, i) => {
      const punkt = { x: q.x, y: q.y };
      if (druck) punkt.p = Math.round(anStelle(druck, s, sNeu[i] / gesNeu * ges) * 1000) / 1000;
      return punkt;
    });
  }

  /* Wie weit liegt der geglättete Weg höchstens vom geschriebenen weg?
     Für die Prüfung: die Form der Schrift muss bleiben. */
  function groessteAbweichung(roh, neu) {
    let max = 0;
    for (const p of roh) {
      let best = Infinity;
      for (let i = 1; i < neu.length; i++) {
        const a = neu[i - 1], b = neu[i];
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
        const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
        if (d < best) best = d;
      }
      if (best > max) max = best;
    }
    return max;
  }

  const api = { glaette, findeEcken, groessteAbweichung, bogen, TOLERANZ };
  global.SchoeneTinteRechnung = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
