'use strict';

/* ══════════════════════════════════════════════════════════════════════
   SCHÖNE TINTE: DER SCHALTER UND DER AUGENBLICK DES ABHEBENS

   Die Rechnung steht in core/schoeneTinteRechnung.js. Hier nur: ist es
   an (Knopf neben „Aa"), und was geschieht mit dem fertigen Strich.

   >>> Warum beim Abheben und nicht während des Schreibens <<<
   Eine Kurve, die sich unter der Stiftspitze noch verbiegt, sobald neue
   Punkte kommen, wirkt wie ein schwimmender Strich. Beim Abheben ist der
   Strich vollständig, die Anpassung sieht ihn ganz. Dass er dabei einmal
   ganz leicht „einrastet", ist gewollt: man sieht, dass etwas geschah.

   >>> Was mit Strg+Z ist <<<
   Der Rückgängig-Schritt entstand beim Aufsetzen (handleDrawStart) und
   nimmt den ganzen Strich – geglättet oder nicht. Einen eigenen Schritt
   „Glätten rückgängig" gibt es nicht: wer die rohe Fassung will, schaltet
   den Knopf aus.

   >>> In geteilten Heften <<<
   Hier geht es anders als bei „Schöne Schrift" ohne Weiteres: geglättet
   wird, BEVOR der Strich an die anderen geht (canvas/input.js,
   Collab.noteStroke). Sie bekommen ihn gleich so, wie er bleibt.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const SCHLUESSEL = 'inkwells.schoeneTinte';

  let an = false;

  function lies() { try { return localStorage.getItem(SCHLUESSEL) === '1'; } catch (e) { return false; } }
  function merke(wert) { try { localStorage.setItem(SCHLUESSEL, wert ? '1' : '0'); } catch (e) { /* ohne Speicher gilt es bis zum Schliessen */ } }

  const knopf = () => document.getElementById('btn-tinte');

  function zeigeKnopf() {
    const k = knopf();
    if (!k) return;
    k.classList.toggle('active', an);
    k.setAttribute('aria-pressed', an ? 'true' : 'false');
  }

  /* >>> Zwei Wege nebeneinander, zum Vergleichen <<<
     „Aa" (alt: Windows liest, es wird Text) und dieser Knopf (neu: es
     bleibt Handschrift) schliessen sich aus. Beide zugleich hiesse: erst
     geglättet, dann doch zu Text – dann sieht man von keinem, was er tut. */
  function schalte(neu) {
    an = !!neu;
    merke(an);
    if (an && window.SchoeneSchrift && window.SchoeneSchrift.ist()) window.SchoeneSchrift.schalte(false);
    zeigeKnopf();
    if (typeof toast === 'function') toast(an ? 'Schöne Tinte an: Striche werden beim Abheben geglättet' : 'Schöne Tinte aus');
  }

  /* Der Zoom beim Schreiben: Seitenbreite auf dem Bildschirm durch
     Seitenbreite im Heft. Das Zittern der Hand ist auf dem Bildschirm
     gleich gross, auf der Seite also kleiner, je weiter gezoomt ist. */
  function massstabVon(canvas) {
    try {
      const r = canvas && canvas.getBoundingClientRect();
      const w = canvas && canvas.offsetWidth;
      return r && w > 0 && r.width > 0 ? r.width / w : 1;
    } catch (e) { return 1; }
  }

  /**
   * Glättet den eben fertigen Strich an Ort und Stelle.
   * Gibt true zurück, wenn sich der Weg geändert hat – dann muss die Seite
   * neu gezeichnet werden.
   */
  function strichFertig(strich, { canvas, amLineal } = {}) {
    if (!an || !strich || amLineal || strich._lasso) return false;
    const R = window.SchoeneTinteRechnung;
    if (!R) return false;
    const druckAus = typeof Settings !== 'undefined' && Settings.get && Settings.get('stiftDruckAus');
    let neu = null;
    try {
      neu = R.glaette(strich, { massstab: massstabVon(canvas), druck: druckAus ? 'aus' : 'echt' });
    } catch (e) {
      // Lieber der rohe Strich als gar keiner
      console.warn('[SchoeneTinte]', e && e.message || e);
      return false;
    }
    if (!neu) return false;
    strich.path = neu;
    return true;
  }

  function start() {
    an = lies();
    const k = knopf();
    if (k) k.addEventListener('click', () => schalte(!an));
    zeigeKnopf();
  }

  window.SchoeneTinte = { strichFertig, schalte, ist: () => an };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
