/* Inkwells ohne Internet: der Service Worker (sw.js, erzeugt von werkzeug/webapp-sw.js) hält die App im Speicher.
   Beim ersten Mal sagt eine Leiste unten, wie weit es ist, und bleibt stehen, bis man sie schließt: die Anleitung
   (start/) bittet, darauf zu warten – vorher startet die App ohne Internet nicht. */
// Die Schriften der Hefte gleich holen: wer vor dem ersten Wort offline geht, schriebe sonst in der Ersatzschrift
for (const s of ['400 16px "Crimson Pro"', 'italic 400 16px "Crimson Pro"', '600 16px "Crimson Pro"', '400 16px "DM Mono"']) {
  document.fonts.load(s, 'aä').catch(() => {});
}

if ('serviceWorker' in navigator && window.InkwellsTor) {
  const SAETZE = {
    de: { laedt: 'Inkwells wird für die Nutzung ohne Internet geladen …', fertig: 'Fertig. Inkwells funktioniert jetzt auch ohne Internet.', fehler: 'Das Laden für die Nutzung ohne Internet hat nicht geklappt. Öffne Inkwells später noch einmal mit Internet.', zu: 'Schließen' },
    en: { laedt: 'Getting Inkwells ready to work without internet …', fertig: 'Done. Inkwells now works without internet too.', fehler: 'Inkwells could not be saved for use without internet. Open it again later while you’re online.', zu: 'Close' },
    it: { laedt: 'Inkwells si sta preparando per funzionare senza internet …', fertig: 'Fatto. Ora Inkwells funziona anche senza internet.', fehler: 'Non è stato possibile preparare Inkwells per l’uso senza internet. Riaprilo più tardi con internet.', zu: 'Chiudi' }
  };
  let leiste = null;
  const zeige = art => {
    const s = SAETZE[(typeof Settings !== 'undefined' && Settings.get('language')) || 'en'] || SAETZE.en;
    if (!leiste) {
      leiste = document.createElement('div');
      leiste.id = 'web-bereit';
      leiste.setAttribute('role', 'status');
      leiste.append(document.createElement('span'), document.createElement('button'));
      leiste.lastChild.type = 'button';
      leiste.lastChild.addEventListener('click', () => leiste.remove());
      document.body.appendChild(leiste);
    }
    leiste.firstChild.textContent = s[art];
    leiste.lastChild.textContent = s.zu;
    leiste.lastChild.hidden = art === 'laedt';
  };
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      const gesagt = () => { try { localStorage.setItem('inkwells_app_bereit', '1'); } catch { /* dann eben noch einmal */ } };
      if (reg.active) {   // war schon da (in Chrome lädt ihn die Anleitung); eine neue Fassung lädt still
        if (!localStorage.getItem('inkwells_app_bereit')) { zeige('fertig'); gesagt(); }
        return;
      }
      const neu = reg.installing || reg.waiting;
      zeige('laedt');
      neu.addEventListener('statechange', () => {
        if (neu.state === 'activated') { zeige('fertig'); gesagt(); }
        else if (neu.state === 'redundant') zeige('fehler');
      });
    } catch (err) {
      console.warn('[Web] Service Worker:', err && err.message);
      zeige('fehler');
    }
  });
}
