/* ══════════════════════════════════════════════════════════════════════
   FÜR WEN DIE WEB-APP IST

   iPad und Mac. Windows hat das eigene Programm, ein Handy ist zu klein.

   Und nur installiert: auf dem iPad hat die App vom Home-Bildschirm einen
   EIGENEN Speicher. Wer in Safari ein Heft anlegt und Inkwells danach
   installiert, fände es dort nicht wieder – und Safari löscht, was eine
   Website speichert, nach sieben Tagen ohne Besuch. Auf dem Mac gilt
   beides für Safari; Chrome, Edge und Firefox dürfen auch im Fenster
   arbeiten, wenn man es auf der Anleitung wählt.

   Wird von index.html (schickt sonst zu start/) und start/ gelesen.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const ua = navigator.userAgent;
  const mac = /Macintosh/.test(ua);
  const geraet = /iPad/.test(ua) || (mac && navigator.maxTouchPoints > 1) ? 'ipad'   // ein iPad nennt sich „Macintosh“
    : mac ? 'mac'
    : /iPhone|iPod|Android.*Mobile/.test(ua) ? 'handy'
    : /Windows/.test(ua) ? 'windows' : 'anderes';
  const safari = !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|Firefox|OPR/.test(ua);

  // Was der Editor braucht: Safari 16.4 (formula.js nutzt Lookbehind, das ein älteres Safari gar nicht liest)
  let neuGenug = typeof DecompressionStream === 'function' && typeof indexedDB !== 'undefined'
    && !!(window.CSS && CSS.supports('color', 'color-mix(in oklab, red, blue)'));
  try { new RegExp('(?<!a)b'); } catch { neuGenug = false; }

  const installiert = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let imFenster = false;
  try { imFenster = localStorage.getItem('inkwells_app_fenster') === '1'; } catch { /* dann eben nicht */ }

  const unterstuetzt = geraet === 'ipad' || geraet === 'mac';
  const darf = unterstuetzt && neuGenug && (installiert || (geraet === 'mac' && !safari && imFenster));
  window.InkwellsTor = { geraet, safari, neuGenug, installiert, unterstuetzt, darf };

  // Zum Ausprobieren am PC: http://localhost:…/app/?pruefen
  const pruefen = location.hostname === 'localhost' && /[?&]pruefen\b/.test(location.search);
  if (document.currentScript && document.currentScript.dataset.anleitung !== undefined) return;
  if (!(unterstuetzt && neuGenug) && !pruefen) { window.stop(); location.replace('start/'); }
})();
