/* ══════════════════════════════════════════════════════════════════════
   DIE STARTSEITE – was nur sie braucht

   Das Fenster oben, die Zeichenfläche und das sanfte Springen zum
   Herunterladen. Alles andere (Anmelden, Sprachen, Versionen, Fenster)
   macht js/seite-start.js.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const $ = s => document.querySelector(s);
  const sag = (k, ersatz) => (typeof t === 'function' && t(k) !== k) ? t(k) : ersatz;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Oben: in den Bildschirm ----------
     Das Foto (werkzeug/titelfoto.py) zeigt auf dem Tablet dieselbe Seite wie das Video #schreibt nach 3 Sekunden,
     hochkant zur Person rechts im Bild. Beim Scrollen (p von 0 bis 1, solange .buehne steht):
       0–14 %   Überschrift geht
       0–55 %   die Kamera fährt auf den Bildschirm zu
       25–45 %  das Video legt sich genau auf den Bildschirm im Foto; nur die Hand verschwindet
       42–72 %  es hebt sich ab, dreht sich aufrecht und wird ein flaches Fenster, das Foto geht; dann schreibt der
                Stift weiter
       72–84 %  der Satz darunter */
  const held = $('#held'), foto = $('#foto'), fenster = $('#fenster'), schreibt = $('#schreibt'), unten = $('#unterFenster'), top = $('#top');
  const NW = 5192, NH = 3466;                                               // Maße, in denen die Ecken stehen
  const ECKEN = [[557, 1350], [3725, 1242], [5124, 2321], [1140, 2775]];    // Bildschirm im Foto, wie in titelfoto.py
  const AUF_DEM_FOTO = [ECKEN[3], ECKEN[0], ECKEN[1], ECKEN[2]];            // wo die Ecken des Fensters liegen
  const MITTE = ECKEN.reduce((m, e) => [m[0] + e[0] / 4, m[1] + e[1] / 4], [0, 0]);
  const BLICK = 2700;                                                       // x im Foto, das anfangs mittig steht
  const T_FOTO = 3;
  const klemm = x => Math.min(1, Math.max(0, x));
  const sanft = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  const misch = (a, b, x) => a + (b - a) * x;

  /* Die Abbildung, die vier Punkte q auf vier Punkte z legt, als CSS matrix3d */
  function abbildung(q, z) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = q[i], [X, Y] = z[i];
      A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); b.push(X);
      A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); b.push(Y);
    }
    for (let c = 0; c < 8; c++) {
      let m = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      [A[c], A[m]] = [A[m], A[c]]; [b[c], b[m]] = [b[m], b[c]];
      for (let r = 0; r < 8; r++) if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const h = b.map((v, i) => v / A[i][i]);
    return `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,1)`;
  }

  if (held && foto && fenster && !RM) {
    held.classList.add('bewegt');
    schreibt.poster = '/img/app/hero-writing-mitte.jpg';
    const aufMitte = () => { schreibt.pause(); if (schreibt.readyState >= 1) schreibt.currentTime = T_FOTO; };
    if (schreibt.readyState >= 1) aufMitte(); else schreibt.addEventListener('loadedmetadata', aufMitte, { once: true });
    let geschrieben = false, mass = null;

    const messen = () => {
      const W = innerWidth, H = innerHeight;
      const gut = Math.min(56, Math.max(20, W * .04));
      const k0 = Math.max(W / NW, H / NH);
      const fh = Math.min(H - 210, (W - 2 * gut) * 4 / 3);
      const x0 = Math.min(0, Math.max(W - NW * k0, W / 2 - BLICK * k0)), y0 = Math.min(0, Math.max(H - NH * k0, H / 2 - NH / 2 * k0));
      mass = { W, H, k0, k1: k0 * 1.25, fw: fh * .75, fh, cx: W / 2, cy: 68 + (H - 68) / 2 - 24, start: [x0 + MITTE[0] * k0, y0 + MITTE[1] * k0] };
      foto.style.width = NW * k0 + 'px'; foto.style.height = NH * k0 + 'px';
      fenster.style.width = mass.fw + 'px'; fenster.style.height = mass.fh + 'px';
      unten.style.top = mass.cy + mass.fh / 2 + 28 + 'px';
      zeichnen();
    };

    function zeichnen() {
      const { W, H, k0, k1, fw, fh, cx, cy, start } = mass;
      const hoehe = held.offsetHeight - H;
      const p = klemm(-held.getBoundingClientRect().top / hoehe);
      const a = klemm(p / .14), z = sanft(klemm(p / .55)), v = klemm((p - .25) / .2), u = sanft(klemm((p - .42) / .3));

      // Foto: um den Bildschirm herum vergrößern, ihn dabei zur Mitte holen, ohne dass ein Rand sichtbar wird
      const k = k0 * (k1 / k0) ** z;
      const tx = Math.min(0, Math.max(W - NW * k, misch(start[0], cx, z) - MITTE[0] * k));
      const ty = Math.min(0, Math.max(H - NH * k, misch(start[1], cy, z) - MITTE[1] * k));
      foto.style.transform = `translate(${tx}px,${ty}px) scale(${k / k0})`;
      foto.style.opacity = 1 - klemm((p - .5) / .22);

      // Fenster: von den Ecken des Bildschirms im Foto zum flachen Rechteck. Jede Ecke dreht sich dabei um die
      // Mitte (um eine Vierteldrehung), statt geradeaus zu laufen: so wird es nicht zwischendurch kleiner
      const q = [[0, 0], [fw, 0], [fw, fh], [0, fh]];
      const flach = [[cx - fw / 2, cy - fh / 2], [cx + fw / 2, cy - fh / 2], [cx + fw / 2, cy + fh / 2], [cx - fw / 2, cy + fh / 2]];
      const schraeg = AUF_DEM_FOTO.map(e => [tx + e[0] * k, ty + e[1] * k]);
      const mitte = pk => pk.reduce((m, e) => [m[0] + e[0] / 4, m[1] + e[1] / 4], [0, 0]);
      const m0 = mitte(schraeg), m1 = [cx, cy], m = [misch(m0[0], m1[0], u), misch(m0[1], m1[1], u)];
      const ziel = schraeg.map((e, i) => {
        const a0 = Math.atan2(e[1] - m0[1], e[0] - m0[0]), a1 = Math.atan2(flach[i][1] - cy, flach[i][0] - cx);
        const r = misch(Math.hypot(e[0] - m0[0], e[1] - m0[1]), Math.hypot(flach[i][0] - cx, flach[i][1] - cy), u);
        const w = a0 + (((a1 - a0) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * u;
        return [m[0] + r * Math.cos(w), m[1] + r * Math.sin(w)];
      });
      fenster.style.transform = abbildung(q, ziel);
      fenster.style.opacity = v;
      fenster.style.borderRadius = 16 * u + 'px';
      fenster.style.boxShadow = u > 0 ? `0 0 0 1px var(--line), 0 40px 80px -50px rgb(30 37 48 / ${.65 * u})` : 'none';
      held.style.setProperty('--a', a);
      unten.style.opacity = klemm((p - .72) / .12);
      top.classList.toggle('auf-foto', a < 1);

      // Flach: der Stift schreibt weiter; liegt das Fenster wieder ganz im Foto, beginnt es dort von vorn
      if (u >= 1 && !geschrieben) {
        geschrieben = true;
        if (schreibt.currentTime < T_FOTO) schreibt.currentTime = T_FOTO;
        schreibt.play().catch(() => {});
      }
      if (v <= 0 && geschrieben) { geschrieben = false; aufMitte(); }
    }

    let wartet = false;
    addEventListener('scroll', () => { if (!wartet) { wartet = true; requestAnimationFrame(() => { wartet = false; zeichnen(); }); } }, { passive: true });
    addEventListener('resize', messen);
    messen();
  } else if (held && top) {
    // Ohne Bewegung: die Kopfzeile liegt auf dem Foto, bis es aus dem Bild ist
    new IntersectionObserver(([e]) => top.classList.toggle('auf-foto', e.isIntersecting), { rootMargin: '-68px 0px 0px' }).observe($('.foto-rahmen'));
  }

  /* ---------- Buchrücken unten im Download-Bereich, wie in v2 ---------- */
  const spines = $('#spines');
  if (spines) {
    spines.innerHTML = Array.from({ length: 64 }, (_, i) => {
      const w = 1 + (i * 7 % 5) * .45, h = 76 + (i * 13 % 24), c = [1, 3, 2, 5, 4, 2, 1, 4, 3, 5, 2, 3][i % 12];
      return '<i style="flex:' + w + ';height:' + h + '%;background-color:var(--g' + c + ')"></i>';
    }).join('');
  }

  /* ---------- Auftauchen, wenn es ins Bild kommt (einmal); erst mit dem Skript versteckt, damit ohne es nichts
     fehlt ---------- */
  if (!RM && 'IntersectionObserver' in window) {
    document.documentElement.classList.add('zeigt-an');
    const auf = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('sichtbar'); auf.unobserve(e.target); }
    }), { rootMargin: '0px 0px -12% 0px' });
    document.querySelectorAll('.funktionen > h2, .pad-text, .noch > h2, .rw, .von-uns .satz, .notiz, .download h2, .geraet, .aeltere').forEach(el => auf.observe(el));
  }

  /* ---------- Zum Ausprobieren: stillhalten ergibt eine Form, weiterziehen passt sie an ----------
     Wie in der App: die Erkennung folgt src/shapes.rs (Ecken nach Krümmung, Ellipse nach Hauptachsen), das
     Weiterziehen drag_shape in src/main.rs. Steht der Stift an einer Ecke (bei einer Geraden: am Ende), zieht er nur
     diese, alles andere bleibt; sonst wird die Form um ihre Mitte größer oder kleiner. */
  const HALTEN = 480, ZITTERN = 4;
  const abst = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const laenge = p => p.slice(1).reduce((s, q, i) => s + abst(p[i], q), 0);
  const rahmen = p => p.reduce((k, q) => [Math.min(k[0], q[0]), Math.min(k[1], q[1]), Math.max(k[2], q[0]), Math.max(k[3], q[1])], [1e9, 1e9, -1e9, -1e9]);
  const dreh = (p, um, grad) => { const w = grad * Math.PI / 180, c = Math.cos(w), s = Math.sin(w), x = p[0] - um[0], y = p[1] - um[1]; return [um[0] + x * c - y * s, um[1] + x * s + y * c]; };
  const mitte = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

  function gerade(p) {
    const a = p[0], b = p.at(-1), L = abst(a, b);
    if (L < 30) return false;
    const ab = Math.max(...p.map(q => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / L));
    return laenge(p) <= L * 1.25 && ab <= Math.max(6, L * .1);
  }
  function abtasten(p, n) {                          // n gleich weit entfernte Punkte, als Ring zurück zum Anfang
    const pts = [...p, p[0]], schritt = laenge(pts) / n, aus = [pts[0]];
    let a = pts[0], rest = schritt, i = 1;
    while (i < pts.length && aus.length < n) {
      const d = abst(a, pts[i]);
      if (d >= rest && d > 0) { const t = rest / d; a = [a[0] + (pts[i][0] - a[0]) * t, a[1] + (pts[i][1] - a[1]) * t]; aus.push(a); rest = schritt; }
      else { rest -= d; a = pts[i]; i++; }
    }
    while (aus.length < n) aus.push(pts.at(-1));
    return aus.map((q, i) => { const v = aus[(i + n - 1) % n], w = aus[(i + 1) % n]; return [(v[0] + 2 * q[0] + w[0]) / 4, (v[1] + 2 * q[1] + w[1]) / 4]; });
  }
  function ecken(q) {                                // wo der Ring deutlich stärker abbiegt als um ihn herum
    const n = q.length, F = 4;
    const t = q.map((b, i) => { const a = q[(i + n - F) % n], c = q[(i + F) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI); });
    return q.filter((_, i) => t[i] >= 42 && [1, 2, 3, 4].every(k => { const l = t[(i + n - k) % n], r = t[(i + k) % n]; return (l < t[i] || (l === t[i] && (i + n - k) % n > i)) && r <= t[i]; }));
  }
  function vielFehler(q, e, diag) {
    const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0; return abst(p, [a[0] + t * dx, a[1] + t * dy]); };
    return q.reduce((s, p) => s + Math.min(...e.map((a, i) => seg(p, a, e[(i + 1) % e.length]))), 0) / q.length / diag;
  }
  const winkel = (e, i) => { const n = e.length, a = e[(i + n - 1) % n], b = e[i], c = e[(i + 1) % n], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.atan2(Math.abs(u[0] * v[1] - u[1] * v[0]), u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI; };
  const gleich = e => { const l = e.map((a, i) => abst(a, e[(i + 1) % e.length])), m = l.reduce((s, x) => s + x, 0) / l.length; return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / l.length) / m < .3; };
  const imRahmen = (k, umriss) => ({ c: [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2], rot: 0, umriss: umriss((k[2] - k[0]) / 2, (k[3] - k[1]) / 2) });
  const nEck = (n, zacke) => (rx, ry) => Array.from({ length: n * (zacke ? 2 : 1) }, (_, i) => { const w = -Math.PI / 2 + i * Math.PI / (zacke ? n : n / 2), f = zacke && i % 2 ? .45 : 1; return [Math.cos(w) * rx * f, Math.sin(w) * ry * f]; });
  const vieleck = e => { const k = rahmen(e), c = [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2]; return { c, rot: 0, umriss: e.map(p => [p[0] - c[0], p[1] - c[1]]) }; };

  function ellipse(q) {
    const [mx, my] = mitte(q);
    let sxx = 0, syy = 0, sxy = 0;
    for (const p of q) { const dx = p[0] - mx, dy = p[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    let w = .5 * Math.atan2(2 * sxy, sxx - syy) * 180 / Math.PI;
    const lokal = q.map(p => dreh(p, [mx, my], -w)), k = rahmen(lokal);
    let rx = (k[2] - k[0]) / 2, ry = (k[3] - k[1]) / 2;
    if (rx < 6 || ry < 6 || Math.max(rx, ry) / Math.min(rx, ry) > 6) return null;
    const cl = [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2];
    const fehler = lokal.reduce((s, p) => s + Math.abs(Math.hypot((p[0] - cl[0]) / rx, (p[1] - cl[1]) / ry) - 1), 0) / q.length;
    if (Math.max(rx, ry) / Math.min(rx, ry) < 1.35) { rx = ry = (rx + ry) / 2; w = 0; }  // fast rund wird ein Kreis
    if (Math.abs(w) < 12) w = 0;
    return { form: { c: dreh(cl, [mx, my], w), rot: w, rx, ry }, fehler };
  }
  function viereck(e) {
    if ([0, 1, 2, 3].every(i => Math.abs(winkel(e, i) - 90) < 20)) {
      const i = [0, 1, 2, 3].reduce((m, j) => abst(e[j], e[(j + 1) % 4]) > abst(e[m], e[(m + 1) % 4]) ? j : m, 0);
      let w = Math.atan2(e[(i + 1) % 4][1] - e[i][1], e[(i + 1) % 4][0] - e[i][0]) * 180 / Math.PI;
      while (w > 45) w -= 90;
      while (w <= -45) w += 90;
      if (Math.abs(w) < 9) w = 0;
      const m = mitte(e), k = rahmen(e.map(p => dreh(p, m, -w)));
      let hw = (k[2] - k[0]) / 2, hh = (k[3] - k[1]) / 2;
      if (Math.abs(hw - hh) < .12 * Math.max(hw, hh)) hw = hh = (hw + hh) / 2;
      return { c: dreh([(k[0] + k[2]) / 2, (k[1] + k[3]) / 2], m, w), rot: w, umriss: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]] };
    }
    const k = rahmen(e), bw = k[2] - k[0], bh = k[3] - k[1];
    const raute = [[(k[0] + k[2]) / 2, k[1]], [k[2], (k[1] + k[3]) / 2], [(k[0] + k[2]) / 2, k[3]], [k[0], (k[1] + k[3]) / 2]]
      .every(m => e.some(p => Math.abs(p[0] - m[0]) < bw * .2 && Math.abs(p[1] - m[1]) < bh * .2));
    return raute ? imRahmen(k, (rx, ry) => [[0, -ry], [rx, 0], [0, ry], [-rx, 0]]) : vieleck(e);
  }
  function erkenne(p) {
    if (p.length < 8) return null;
    let k = rahmen(p);
    const diag = Math.hypot(k[2] - k[0], k[3] - k[1]);
    if (diag < 28) return null;
    if (gerade(p)) { const c = mitte([p[0], p.at(-1)]); return { c, rot: 0, offen: true, umriss: [p[0], p.at(-1)].map(q => [q[0] - c[0], q[1] - c[1]]) }; }
    const n = p.length, j = Array.from({ length: n - (n * 3 >> 2) }, (_, i) => (n * 3 >> 2) + i).reduce((m, i) => abst(p[i], p[0]) < abst(p[m], p[0]) ? i : m, n - 1);
    if (abst(p[j], p[0]) < diag * .2) p = p.slice(0, j + 1);                    // über den Anfang hinausgeschossen
    if (abst(p[0], p.at(-1)) > diag * .32) return null;
    const q = abtasten(p, 128), e = ecken(q), ell = ellipse(q);
    if (e.length >= 3 && vielFehler(q, e, diag) < .03) {
      const f = e.length === 3 ? vieleck(e) : e.length === 4 ? viereck(e)
        : (e.length === 5 || e.length === 6) && gleich(e) ? imRahmen(rahmen(e), nEck(e.length))
        : e.length <= 8 ? vieleck(e)
        : e.length === 10 ? imRahmen(rahmen(e), nEck(5, true)) : null;
      if (f) return f;
    }
    if (ell && (ell.fehler < .06 || (ell.fehler < .12 && e.length <= 2))) return ell.form;
    return null;
  }
  const alsPfad = f => f.rx ? `M${-f.rx} 0A${f.rx} ${f.ry} 0 1 0 ${f.rx} 0A${f.rx} ${f.ry} 0 1 0 ${-f.rx} 0Z`
    : 'M' + f.umriss.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + (f.offen ? '' : 'Z');

  const pad = $('#pad'), S = $('#padS'), say = $('#padSay'), txt = $('#padTxt'), leeren = $('#padClr');
  if (pad && S) {
    const NS = 'http://www.w3.org/2000/svg';
    const zuD = p => { let s = 'M' + p[0][0] + ' ' + p[0][1]; for (let i = 1; i < p.length - 1; i++) s += 'Q' + p[i][0] + ' ' + p[i][1] + ' ' + (p[i][0] + p[i + 1][0]) / 2 + ' ' + (p[i][1] + p[i + 1][1]) / 2; return s + (p.length < 3 ? 'l.1 .1' : ''); };
    let pfad = null, pts = [], uhr = null, ruhe = null, phase = '', form = null, griff = null;
    const lage = (f = 1) => pfad.setAttribute('transform', `translate(${form.c[0]} ${form.c[1]}) rotate(${form.rot}) scale(${f})`);
    const eckenD = e => 'M' + e.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + (form.offen ? '' : 'Z');
    const sage = (k, ersatz) => { txt.textContent = sag(k, ersatz); };
    function still() {
      if (phase === 'zeichnen') {
        form = erkenne(pts);
        if (!form) { sage('n_try_krumm', 'Das sah nach keiner Form aus, also bleibt deine Handschrift.'); return; }
        pfad.setAttribute('d', alsPfad(form)); pfad.setAttribute('class', 'g'); lage();
        sage('n_try_form', 'Eine Form. Weiterziehen: an einer Ecke bewegst du nur sie, sonst wird die Form größer oder kleiner.');
        const ecken = (form.umriss || []).map(q => dreh([form.c[0] + q[0], form.c[1] + q[1]], form.c, form.rot));
        const k = rahmen(ecken.length ? ecken : [[form.c[0] - form.rx, form.c[1] - form.ry], [form.c[0] + form.rx, form.c[1] + form.ry]]);
        const reichweite = Math.max(Math.hypot(k[2] - k[0], k[3] - k[1]) * .35, 32);
        const i = ecken.reduce((m, e, j) => abst(e, ruhe) < reichweite && (m < 0 || abst(e, ruhe) < abst(ecken[m], ruhe)) ? j : m, -1);
        if (i >= 0) { phase = 'ecke'; griff = { i, ecken, stelle: ruhe }; pfad.removeAttribute('transform'); pfad.setAttribute('d', eckenD(ecken)); }
        else { phase = 'groesse'; griff = Math.max(abst(ruhe, form.c), 8); }
      }
    }
    const punkt = e => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    pad.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;           // „Blatt leeren“ liegt auf dem Blatt
      pad.setPointerCapture(e.pointerId); say.style.opacity = 0;
      pts = [punkt(e)]; ruhe = pts[0]; phase = 'zeichnen'; form = null;
      pfad = document.createElementNS(NS, 'path'); pfad.setAttribute('d', zuD(pts)); S.append(pfad);
      uhr = setTimeout(still, HALTEN);
    });
    pad.addEventListener('pointermove', e => {
      if (!pfad || !phase) return;
      const p = punkt(e);
      if (abst(p, ruhe) > ZITTERN) { ruhe = p; clearTimeout(uhr); uhr = setTimeout(still, HALTEN); }
      if (phase === 'zeichnen') { if (abst(p, pts.at(-1)) >= 2) { pts.push(p); pfad.setAttribute('d', zuD(pts)); } }
      else if (phase === 'ecke') {
        const e = griff.ecken.map((q, j) => j === griff.i ? [q[0] + p[0] - griff.stelle[0], q[1] + p[1] - griff.stelle[1]] : q);
        pfad.setAttribute('d', eckenD(e));
      } else if (phase === 'groesse') lage(Math.min(6, Math.max(.2, Math.max(abst(p, form.c), 8) / griff)));
    });
    const hoch = () => { clearTimeout(uhr); pfad = null; phase = ''; };
    pad.addEventListener('pointerup', hoch);
    pad.addEventListener('pointercancel', hoch);
    if (leeren) leeren.addEventListener('click', () => { S.replaceChildren(); say.style.opacity = 1; sage('n_try_d', txt.textContent); });
  }

  /* ---------- „Herunterladen“ gleitet hin, statt zu springen ---------- */
  document.querySelectorAll('a[href="#download"]').forEach(a => a.addEventListener('click', e => {
    const ziel = $('#download');
    if (!ziel) return;
    e.preventDefault();
    ziel.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
  }));

  /* ---------- Vier Dinge: im Bild steht, wovon der Text in der Mitte des Bildschirms spricht ----------
     Der Film läuft nur, solange er zu sehen ist; wer wenig Bewegung will, startet ihn selbst. */
  const schritte = [...document.querySelectorAll('.schritt')], bilder = [...document.querySelectorAll('.app-bild > *')];
  const film = $('#film'), tafel = $('.tafel');
  let aktiv = 0, sichtbar = false;
  const filmLauf = () => { if (film && !RM) (aktiv === 0 && sichtbar) ? film.play().catch(() => { film.controls = true; }) : film.pause(); };
  if (film && RM) film.controls = true;
  if (schritte.length && 'IntersectionObserver' in window) {
    const mitte = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      aktiv = schritte.indexOf(e.target);
      schritte.forEach((s, j) => s.classList.toggle('an', j === aktiv));
      bilder.forEach((b, j) => b.classList.toggle('an', j === aktiv));
      tafel.style.setProperty('--f', e.target.style.getPropertyValue('--f'));
      filmLauf();
    // Schmal steht das Bild oben fest; dann zählt der Text, der gerade unter ihm auftaucht
    }), { rootMargin: matchMedia('(max-width: 900px)').matches ? '-85% 0px -14% 0px' : '-45% 0px -45% 0px' });
    schritte.forEach(s => mitte.observe(s));
    if (film) new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; filmLauf(); }, { threshold: .4 }).observe(film);
  }
})();
