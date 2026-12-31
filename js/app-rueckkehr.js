'use strict';
/* Google und Microsoft kennen für die Anmeldung nur diese Startseite. Hat sie die Web-App begonnen (app/, der state
   beginnt mit „app."), gehört die Antwort ihr: gleich weitergeben, bevor hier etwas anderes damit anfängt. */
if (/[?#&]state=app\./.test(location.search + location.hash)) {
  window.stop();
  location.replace('app/' + location.search + location.hash);
}
/* Die Testseite app-test/ (nur zur Fehlersuche) heißt im state „app-test-a." bis „app-test-c." */
const testseite = /[?#&]state=app-test-([abc])\./.exec(location.search + location.hash);
if (testseite) {
  window.stop();
  location.replace(`app-test/${testseite[1]}/` + (location.search + location.hash).replace(/state=app-test-[abc]\./, 'state=app.'));
}
