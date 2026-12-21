'use strict';

/* ══ DIE SPALTE DES HEFTS WEISS, WIE BREIT SIE IST ═══════════════════════
   >>> Gemeldet: „wenn man ein PDF aufmacht, wird alles kleiner, und die
   Knöpfe nehmen viel Platz ein“ <<<
   Daneben stehende Leisten (Unterlage, Navigation, Kommentare, Chat)
   nehmen der Blattspalte die Breite, das Fenster bleibt aber gleich gross.
   Die @media-Regeln fragen nur nach dem Fenster und merkten davon nichts –
   Dock, Vor/Zurück und Zoom blieben in voller Grösse auf einem Blatt, das
   auf zwei Drittel geschrumpft war.

   Ein Container-Query auf .editor-col ginge ohne Skript, macht die Spalte
   aber zum Bezugsrahmen aller position:fixed darin – und daran hängen die
   Menüs des Docks. Deshalb gemessen: unter ENG px trägt die Spalte .eng
   (css/neuentwurf.css, „Enge Spalte“). */
(function () {
  const ENG = 820;
  const spalte = document.querySelector('.editor-col');
  if (!spalte || typeof ResizeObserver === 'undefined') return;
  new ResizeObserver(eintraege => {
    const breite = eintraege[0].contentRect.width;
    // 0 heisst: die Spalte ist gerade nicht zu sehen (Übersicht) – dann nichts ändern
    if (breite > 0) spalte.classList.toggle('eng', breite < ENG);
  }).observe(spalte);
})();
