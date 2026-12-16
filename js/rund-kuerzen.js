/* ══════════════════════════════════════════════════════════════════════
   LANGE BEITRÄGE UND ANTWORTEN KÜRZEN

   >>> Gemeldet: „lange Antworten laufen über den Kasten hinaus und brechen
   nie um. Ab sechs Zeilen soll am letzten Wort ‚…‘ stehen und daneben ein
   kleiner Knopf ‚Mehr‘, dann sieht man alles“ <<<
   Das Umbrechen regelt css/rund.css (overflow-wrap). Hier: jeder Beitrag
   und jede Antwort zeigt höchstens sechs Zeilen (CSS: .lang-text); ist es
   mehr, kommt darunter „Mehr“, das alles zeigt, und dann „Weniger“.

   Gemessen wird erst, wenn der Text zu sehen ist – Antworten liegen anfangs
   zugeklappt (display: none) und hätten sonst die Höhe null. Die Seiten
   bauen ihre Beiträge selbst (js/seite-forum.js, js/seite-admin.js); dieses
   Skript merkt neue Texte über einen MutationObserver und braucht dort
   keine Änderung.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const TEXTE = '.post-body-text, .reply-text';
  const sag = (k, ersatz) => (typeof t === 'function' && t(k) !== k) ? t(k) : ersatz;

  function pruefe(el) {
    // Länger als sechs Zeilen? Dann ragt der Inhalt über die gekürzte Höhe
    if (el.scrollHeight <= el.clientHeight + 2) { el.classList.remove('lang-text'); return; }
    if (el.nextElementSibling?.classList.contains('mehr-knopf')) return;
    const knopf = document.createElement('button');
    knopf.type = 'button';
    knopf.className = 'mehr-knopf';
    knopf.dataset.i18n = 'r_mehr';
    knopf.textContent = sag('r_mehr', 'Mehr');
    knopf.setAttribute('aria-expanded', 'false');
    knopf.addEventListener('click', () => {
      const offen = el.classList.toggle('offen');
      knopf.dataset.i18n = offen ? 'r_weniger' : 'r_mehr';
      knopf.textContent = offen ? sag('r_weniger', 'Weniger') : sag('r_mehr', 'Mehr');
      knopf.setAttribute('aria-expanded', offen ? 'true' : 'false');
    });
    el.after(knopf);
  }

  const sichtbar = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(treffer => {
        for (const tr of treffer) {
          if (!tr.isIntersecting) continue;
          sichtbar.unobserve(tr.target);
          pruefe(tr.target);
        }
      })
    : null;

  function neue(wurzel) {
    for (const el of wurzel.querySelectorAll(TEXTE)) {
      if (el.dataset.gekuerzt) continue;
      el.dataset.gekuerzt = '1';
      el.classList.add('lang-text');
      if (sichtbar) sichtbar.observe(el); else pruefe(el);
    }
  }

  new MutationObserver(liste => {
    for (const m of liste) for (const n of m.addedNodes) if (n.nodeType === 1) neue(n.parentNode || n);
  }).observe(document.body, { childList: true, subtree: true });
  neue(document);
})();
