'use strict';
/* Jede Sprache hat ihre Adresse: /de/, /en/ und /it/ (erzeugt von werkzeug/sprachen.mjs). Die Adressen ohne Sprache, also
   die Startseite selbst und alte Links wie /community/, schicken weiter zur gewählten oder im Browser eingestellten
   Sprache. /de/, /en/ und /it/ leiten nie weiter: dorthin hat ein Link oder eine Suche geführt.

   Suchmaschinen bleiben auf der Adresse ohne Sprache und lesen dort, dass sie zu /de/ gehört: sie melden sich mit
   englischem Browser und hielten sonst alles für Englisch.
   Auch die Antwort von Google und Microsoft bleibt auf der Startseite, die einzige Adresse, die beide kennen.
   s/ hat nur eine Adresse: die App erkennt Einladungen an „inkwells.eu/s/“. */
window.INKWELLS_SPRACHE = (() => {
  let gewaehlt = null;
  try { gewaehlt = localStorage.getItem('inkwells_web_lang'); } catch { /* dann entscheidet der Browser */ }
  if (!['de', 'en', 'it'].includes(gewaehlt)) gewaehlt = navigator.language.match(/^(de|it)\b/i)?.[1].toLowerCase() ?? 'en';

  const seite = location.pathname.match(/^\/(?:(de|en|it)\/)?((?:community|datenschutz|dashboard|admin)\/)?(?:index\.html)?$/);
  if (!seite) return gewaehlt;
  if (seite[1]) return seite[1];

  if (/[?#&](code|error|access_token)=/.test(location.search + location.hash)) return gewaehlt;
  if (/bot|crawl|spider|slurp|inspectiontool|facebookexternalhit|whatsapp/i.test(navigator.userAgent)) return 'de';
  window.stop();
  location.replace(`/${gewaehlt}/${seite[2] ?? ''}${location.search}${location.hash}`);
  return gewaehlt;
})();
