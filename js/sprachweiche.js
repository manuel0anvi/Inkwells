'use strict';
/* Deutsch liegt unter /, Englisch unter /en/, Italienisch unter /it/ (erzeugt von werkzeug/sprachen.mjs).
   Wer eine deutsche Adresse öffnet und eine andere Sprache gewählt hat oder im Browser eingestellt, kommt auf die
   passende Seite. /en/ und /it/ leiten nie weiter: dorthin hat ein Link oder eine Suche geführt.

   Suchmaschinen bleiben, wo sie sind: sie melden sich mit englischem Browser und fänden sonst nie die deutsche Seite.
   Auch die Antwort von Google und Microsoft bleibt auf der Startseite, die einzige Adresse, die beide kennen.
   s/ hat nur eine Adresse: die App erkennt Einladungen an „inkwells.eu/s/“. */
window.INKWELLS_SPRACHE = (() => {
  let gewaehlt = null;
  try { gewaehlt = localStorage.getItem('inkwells_web_lang'); } catch { /* dann entscheidet der Browser */ }
  if (!['de', 'en', 'it'].includes(gewaehlt)) gewaehlt = navigator.language.match(/^(de|it)\b/i)?.[1].toLowerCase() ?? 'en';

  const seite = location.pathname.match(/^\/(?:(en|it)\/)?((?:community|datenschutz|dashboard|admin)\/)?(?:index\.html)?$/);
  if (!seite) return gewaehlt;
  if (seite[1]) return seite[1];

  if (/[?#&](code|error|access_token)=/.test(location.search + location.hash)) return gewaehlt;
  if (/bot|crawl|spider|slurp|inspectiontool|facebookexternalhit|whatsapp/i.test(navigator.userAgent)) return 'de';
  if (gewaehlt !== 'de') {
    window.stop();
    location.replace(`/${gewaehlt}/${seite[2] ?? ''}${location.search}${location.hash}`);
  }
  return gewaehlt;
})();
