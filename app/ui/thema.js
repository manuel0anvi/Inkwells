'use strict';

/* ══ HELL, DUNKEL ODER WIE DAS SYSTEM ═══════════════════════════════════
   Inkwells 2 ist ab Werk hell (gewünscht am 17. 11. 2026; vorher folgte es
   dem Thema von Windows). In den Einstellungen unter „Allgemein“ lässt es
   sich auf dunkel oder „Wie das System“ (css/base.css, prefers-color-scheme)
   stellen; bei hell und dunkel steht data-theme am <html>.

   Wer nie etwas gewählt hat, hat nichts gespeichert und bekommt deshalb
   ab jetzt hell – auch wenn Windows dunkel ist. Eine gespeicherte Wahl,
   auch „system“, bleibt.

   >>> Warum im <head> und nicht unten bei den anderen Skripten <<<
   Läuft das erst nach dem ersten Zeichnen, blitzt die App beim Start im
   falschen Thema auf. Hier steht das Thema, bevor etwas zu sehen ist.

   >>> Warum localStorage und nicht die Einstellungsdatei <<<
   Die Datei kommt erst über den Hauptprozess (load-settings) und damit
   zu spät für das erste Bild. Der Speicher des Fensters liegt im
   Profilordner und ist sofort da; er gehört zur Fassung und zum Profil
   wie die Datei auch.

   Daneben der Weg aus den Einstellungen hinaus zum Kontofenster: es wohnt
   anderswo, soll aber auch hier zu finden sein. (Die Hilfe ist seit dem
   11. 11. 2026 selbst ein Bereich der Einstellungen, ui/hilfe.js.) */
(function () {
  const SCHLUESSEL = 'inkwells2-thema';

  function lies() {
    const VORGABE = 'light';
    try { return localStorage.getItem(SCHLUESSEL) || VORGABE; } catch (e) { return VORGABE; }
  }

  function setze(wert) {
    if (wert === 'light' || wert === 'dark') document.documentElement.dataset.theme = wert;
    else delete document.documentElement.dataset.theme;
  }

  setze(lies());

  /* Für die Befehlssuche: vom Thema, das gerade zu sehen ist, ins andere.
     Danach gilt es fest, wie in den Einstellungen gewählt. */
  window.wechsleThema = function () {
    const jetzt = document.documentElement.dataset.theme
      || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const neu = jetzt === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(SCHLUESSEL, neu); } catch (e) { /* dann gilt es nur bis zum Neustart */ }
    setze(neu);
    const wahl = document.getElementById('theme-select');
    if (wahl) wahl.value = neu;
  };

  /* Erst die Einstellungen schliessen („Fertig“ speichert, was dort
     geändert wurde), dann das andere Fenster öffnen – zwei Fenster
     übereinander wären eines zu viel. */
  function weiterZu(knopfId) {
    const fertig = document.getElementById('settings-ok');
    if (fertig) fertig.click();
    const ziel = document.getElementById(knopfId);
    if (ziel) ziel.click();
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Beim Start steht die Übersicht: Einstellungen, Hilfe, Konto in die Ecke (core/dialogs.js)
    if (typeof ordneKopfknoepfe === 'function' && !document.body.classList.contains('im-heft')) ordneKopfknoepfe(false);
    const wahl = document.getElementById('theme-select');
    if (wahl) {
      wahl.value = lies();
      wahl.addEventListener('change', function () {
        try { localStorage.setItem(SCHLUESSEL, wahl.value); } catch (e) { /* dann gilt es nur bis zum Neustart */ }
        setze(wahl.value);
      });
    }
    const konto = document.getElementById('settings-open-account');
    if (konto) konto.addEventListener('click', function () { weiterZu('btn-profile'); });
  });
})();
