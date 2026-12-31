'use strict';
/* Google und Microsoft kennen für die Anmeldung nur diese Startseite. Hat sie die Web-App begonnen (app/, der state
   beginnt mit „app."), gehört die Antwort ihr: gleich weitergeben, bevor hier etwas anderes damit anfängt. */
if (/[?#&]state=app\./.test(location.search + location.hash)) {
  window.stop();
  location.replace('app/' + location.search + location.hash);
}
