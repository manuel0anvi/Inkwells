/* ══════════════════════════════════════════════════════════════════════
   APPLE PENCIL IN SAFARI

   Für iOS ist ein Strich mit dem Pencil zugleich eine Berührung, und
   touch-action gilt für ihn wie für den Finger. Auf dem Blatt (pan-y,
   css/pages.css) rollte Safari deshalb beim senkrechten Strich die Seite
   und brach den Strich mit pointercancel ab. Windows kennt das nicht:
   dort ist der Stift kein Finger.

   Angehalten wird nur die Bewegung des Stifts (touchmove, touchType
   „stylus“) und nur über einem Heftblatt – die Pointer Events, mit denen
   canvas/input.js zeichnet, kommen trotzdem. touchstart bleibt frei,
   sonst wäre ein Tipp mit dem Pencil auf einen Knopf kein Klick mehr.
   Der Finger rollt und zoomt weiter wie bisher.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const BLATT = '.j-page, .j-canvas, .j-text';
  function stift(e) {
    for (const t of e.changedTouches) {
      if (t.touchType !== 'stylus') continue;
      const ziel = t.target && t.target.closest ? t.target : null;
      if (ziel && ziel.closest(BLATT)) { e.preventDefault(); return; }
    }
  }
  document.addEventListener('touchmove', stift, { passive: false, capture: true });

  /* Safari vergrößert sonst mit zwei Fingern die ganze Oberfläche statt nur das Heft (app.js zoomt das Heft) */
  for (const art of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(art, e => e.preventDefault(), { passive: false });
  }
})();
