/* The loading quill on the start screen: the same as src/feather.rs (from ui/ladefeder.js in v2), which cannot draw yet
   while the app itself still loads. A script of its own before the large ones, so it moves from the first moment.

   It draws in a worker: compiling and starting the app hold up the page, and the quill would stand still just then. The
   same file is the page's side and the worker's. Its clock is the time of day, so it goes on without a jump when the
   page loads itself anew (bereitstellen in app.js). */
'use strict';
(() => {
  const FARBEN = [[127, 166, 140], [125, 156, 184], [160, 143, 188], [201, 151, 165], [212, 180, 131]], FARBE_MS = 2200;
  const B = 200, H = 64, TEMPO = 0.075, FEDER_X = B * 0.66, MITTE = H * 0.6, HUB = 8, SCHRITT = 12;
  const SPITZE_X = 25.57, SPITZE_Y = 79.11, GROESSE = 0.42;
  const yBei = s => MITTE + HUB * (Math.sin(s / 1000 * Math.PI * 2 / 0.95) * 0.75 + Math.sin(s / 1000 * Math.PI * 2 / 2.4 + 1) * 0.35);
  const farbeBei = f => {
    const i = Math.floor(f), a = FARBEN[i % 5], b = FARBEN[(i + 1) % 5];
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * (f - i))).join()})`;
  };
  function zeichne(ctx, form, dichte, t) {
    ctx.setTransform(dichte, 0, 0, dichte, 0, 0);
    ctx.clearRect(0, 0, B, H);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let s = t - FEDER_X / TEMPO; s < t; s += SCHRITT) {
      const bis = Math.min(s + SCHRITT, t), x = FEDER_X - (t - s) * TEMPO;
      ctx.globalAlpha = Math.max(0, Math.min(1, (x - B * 0.06) / (B * 0.3)));
      ctx.strokeStyle = farbeBei(bis / FARBE_MS);
      ctx.beginPath();
      ctx.moveTo(x, yBei(s));
      ctx.lineTo(FEDER_X - (t - bis) * TEMPO, yBei(bis));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.translate(FEDER_X, yBei(t));
    ctx.rotate(Math.atan2(yBei(t) - yBei(t - 16), 16 * TEMPO) * 0.35);
    ctx.scale(GROESSE, GROESSE);
    ctx.translate(-SPITZE_X, -SPITZE_Y);
    ctx.translate(50, 50);
    ctx.rotate(40 * Math.PI / 180);
    ctx.translate(-50, -50);
    ctx.fillStyle = '#1a1510';
    ctx.fill(form, 'evenodd');
  }
  function laufe(flaeche, dichte, ruhig) {
    flaeche.width = B * dichte;
    flaeche.height = H * dichte;
    const ctx = flaeche.getContext('2d');
    // Cap and nib with its slit, in the units of the logo
    const form = new Path2D('M41 12h18a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5h-18a5 5 0 0 1-5-5v-10a5 5 0 0 1 5-5ZM36 37h28c2 3 3 7 3 10 0 11-9 25-17 41-8-16-17-30-17-41 0-3 1-7 3-10ZM55.77 58A6.5 6.5 0 1 0 44.23 58L50 88Z');
    let laeuft = true;
    const bild = () => {
      if (!laeuft) return;
      zeichne(ctx, form, dichte, ruhig ? 2600 : Date.now() % 1e9 + 2600);
      if (!ruhig) requestAnimationFrame(bild);
    };
    bild();
    return () => { laeuft = false; };
  }

  if (typeof document === 'undefined') {
    onmessage = e => laufe(e.data.flaeche, e.data.dichte, e.data.ruhig);
    return;
  }
  let flaeche = document.getElementById('start-feder'), halt = () => {};
  const dichte = devicePixelRatio || 1, ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const selbst = () => { halt = laufe(flaeche, dichte, ruhig); };
  if (!ruhig && flaeche.transferControlToOffscreen && globalThis.Worker) {
    const w = new Worker('feder.js');
    halt = () => w.terminate();
    // Handed over once, a canvas cannot come back: a new one takes its place
    w.onerror = () => { w.terminate(); const neu = flaeche.cloneNode(); flaeche.replaceWith(neu); flaeche = neu; selbst(); };
    const fern = flaeche.transferControlToOffscreen();
    w.postMessage({ flaeche: fern, dichte, ruhig }, [fern]);
  } else selbst();
  /** The app is there, or it will not come */
  globalThis.inkwellsFederWeg = () => halt();
})();
