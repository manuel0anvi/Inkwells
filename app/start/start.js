/* Anleitung zum Installieren der Web-App: je nach Gerät (web/tor.js) die passenden Schritte, auf allem anderen
   nur der Hinweis, wofür Inkwells gemacht ist. */
(function () {
  const T = window.InkwellsTor;
  if (T.darf) { location.replace('../'); return; }

  const TEILEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
  const TEXTE = {
    de: {
      ipadTitel: 'Inkwells auf dem iPad', macTitel: 'Inkwells auf dem Mac',
      ipadText: 'Inkwells kommt ohne App Store aus: du legst es auf den Home-Bildschirm. Danach startet es wie jede andere App, mit Apple Pencil und auch ohne Internet.',
      macText: 'Inkwells kommt ohne App Store aus: du legst es ins Dock. Danach startet es wie jedes andere Programm, auch ohne Internet.',
      ipad: [
        `Tippe in Safari auf <strong>Teilen</strong> ${TEILEN}.`,
        'Wähle <strong>Zum Home-Bildschirm</strong>. Falls du es nicht siehst, scrolle in der Liste nach unten.',
        'Lass <strong>Als Web-App öffnen</strong> an, falls es dort steht, und tippe auf <strong>Hinzufügen</strong>.',
        'Öffne Inkwells <strong>einmal mit Internet</strong> vom Home-Bildschirm und warte, bis unten steht, dass es ohne Internet funktioniert.'
      ],
      macSafari: [
        `Klicke in Safari auf <strong>Teilen</strong> ${TEILEN}, oder oben im Menü auf <strong>Ablage</strong>.`,
        'Wähle <strong>Zum Dock hinzufügen</strong> und bestätige.',
        'Öffne Inkwells <strong>einmal mit Internet</strong> aus dem Dock und warte, bis unten steht, dass es ohne Internet funktioniert.'
      ],
      macSafariAlt: '„Zum Dock hinzufügen“ gibt es ab macOS Sonoma (14). Auf einem älteren Mac öffne diese Seite in Chrome oder Edge.',
      macChrome: [
        'Klicke rechts in der Adresszeile auf das Symbol zum <strong>Installieren</strong>. In Chrome steht es auch im Menü ⋮ unter „Streamen, speichern und teilen“, in Edge im Menü … unter „Apps“.',
        'Bestätige mit <strong>Installieren</strong>.',
        'Öffne Inkwells <strong>einmal mit Internet</strong> und warte, bis unten steht, dass es ohne Internet funktioniert.'
      ],
      fenster: 'Im Browser öffnen',
      safariHinweis: 'Am einfachsten geht es in Safari: öffne dort <strong>inkwells.eu/app</strong>.',
      wissen: 'Gut zu wissen',
      punkte: g => [
        '<strong>Ohne Internet</strong> geht alles, was du im Heft machst: schreiben, zeichnen, tippen, Bilder und PDFs einfügen. Neue Fassungen kommen von selbst, sobald du wieder Internet hast.',
        `<strong>Deine Hefte liegen auf diesem ${g}.</strong> Melde dich mit Google oder Microsoft an, dann kommen sie auch in deine Cloud und auf deine anderen Geräte.`,
        g === 'iPad'
          ? 'Löschst du Inkwells vom Home-Bildschirm, sind die Hefte weg, die nicht in deiner Cloud liegen. Was dir wichtig ist, kannst du im Heft über <strong>Exportieren → Inkwells-Heft</strong> sichern.'
          : 'Entfernst du Inkwells oder löschst die Daten im Browser, sind die Hefte weg, die nicht in deiner Cloud liegen. Was dir wichtig ist, kannst du im Heft über <strong>Exportieren → Inkwells-Heft</strong> sichern.',
        'Handschrift in Text umwandeln geht vorerst nur unter Windows. Mit Google hält die Anmeldung etwa eine Stunde am Stück; beim nächsten Öffnen erneuert Inkwells sie meist von selbst. Einen Einladungslink kopierst du und tippst in Inkwells auf <strong>Einladungslink einfügen</strong>.'
      ],
      altTitel: 'Bitte zuerst aktualisieren',
      altText: 'Inkwells braucht iPadOS 16.4 oder neuer, auf dem Mac Safari 16.4 oder ein aktuelles Chrome oder Edge.',
      nichtTitel: 'Diese Fassung ist für iPad und Mac',
      windows: 'Für Windows gibt es ein eigenes Programm. Es kann mehr als diese Fassung und gleicht deine Hefte über die Cloud ab.',
      handy: 'Auf einem Handy ist für ein Heft zu wenig Platz. Öffne inkwells.eu/app auf einem iPad oder Mac.',
      anderes: 'Auf diesem Gerät läuft Inkwells nicht. Es gibt Inkwells für Windows, iPad und Mac.',
      zurWebsite: 'Zur Website'
    },
    en: {
      ipadTitel: 'Inkwells on iPad', macTitel: 'Inkwells on Mac',
      ipadText: 'Inkwells doesn’t need the App Store: you add it to your Home Screen. After that it opens like any other app, works with Apple Pencil, and runs without internet.',
      macText: 'Inkwells doesn’t need the App Store: you add it to your Dock. After that it opens like any other app and runs without internet.',
      ipad: [
        `In Safari, tap <strong>Share</strong> ${TEILEN}.`,
        'Choose <strong>Add to Home Screen</strong>. If you don’t see it, scroll down in the list.',
        'If there is a switch called <strong>Open as Web App</strong>, leave it on. Then tap <strong>Add</strong>.',
        'Open Inkwells from the Home Screen <strong>once while you’re online</strong>, and wait for the message at the bottom saying it works without internet.'
      ],
      macSafari: [
        `In Safari, click <strong>Share</strong> ${TEILEN}, or open the <strong>File</strong> menu at the top.`,
        'Choose <strong>Add to Dock</strong> and confirm.',
        'Open Inkwells from the Dock <strong>once while you’re online</strong>, and wait for the message at the bottom saying it works without internet.'
      ],
      macSafariAlt: '“Add to Dock” needs macOS Sonoma (14) or later. On an older Mac, open this page in Chrome or Edge.',
      macChrome: [
        'Click the <strong>install</strong> icon at the right of the address bar. In Chrome it’s also in the ⋮ menu under “Cast, save, and share”, in Edge in the … menu under “Apps”.',
        'Confirm with <strong>Install</strong>.',
        'Open Inkwells <strong>once while you’re online</strong>, and wait for the message at the bottom saying it works without internet.'
      ],
      fenster: 'Open in the browser',
      safariHinweis: 'This is easiest in Safari: open <strong>inkwells.eu/app</strong> there.',
      wissen: 'Good to know',
      punkte: g => [
        '<strong>Without internet</strong> you can do everything inside a notebook: write, draw, type, add pictures and PDFs. New versions arrive on their own the next time you’re online.',
        `<strong>Your notebooks are kept on this ${g}.</strong> Sign in with Google or Microsoft to have them in your cloud and on your other devices too.`,
        g === 'iPad'
          ? 'If you delete Inkwells from the Home Screen, notebooks that are not in your cloud are gone. Use <strong>Export → Inkwells notebook</strong> to keep a copy of anything important.'
          : 'If you remove Inkwells or clear your browser data, notebooks that are not in your cloud are gone. Use <strong>Export → Inkwells notebook</strong> to keep a copy of anything important.',
        'Turning handwriting into text is only on Windows for now. With Google, a sign-in lasts about an hour at a time; Inkwells usually renews it by itself the next time you open it. To use an invitation link, copy it and tap <strong>Paste invitation link</strong> in Inkwells.'
      ],
      altTitel: 'Please update first',
      altText: 'Inkwells needs iPadOS 16.4 or later. On a Mac it needs Safari 16.4 or a current Chrome or Edge.',
      nichtTitel: 'This version is for iPad and Mac',
      windows: 'Windows has its own program. It does more than this version and syncs your notebooks through the cloud.',
      handy: 'A phone is too small for a notebook. Open inkwells.eu/app on an iPad or a Mac.',
      anderes: 'Inkwells doesn’t run on this device. It is available for Windows, iPad and Mac.',
      zurWebsite: 'Go to the website'
    },
    it: {
      ipadTitel: 'Inkwells su iPad', macTitel: 'Inkwells su Mac',
      ipadText: 'Inkwells non ha bisogno dell’App Store: lo aggiungi alla schermata Home. Poi si apre come ogni altra app, con Apple Pencil e anche senza internet.',
      macText: 'Inkwells non ha bisogno dell’App Store: lo aggiungi al Dock. Poi si apre come ogni altra app, anche senza internet.',
      ipad: [
        `In Safari tocca <strong>Condividi</strong> ${TEILEN}.`,
        'Scegli <strong>Aggiungi alla schermata Home</strong>. Se non lo vedi, scorri l’elenco verso il basso.',
        'Se c’è l’interruttore <strong>Apri come app web</strong>, lascialo attivo. Poi tocca <strong>Aggiungi</strong>.',
        'Apri Inkwells dalla schermata Home <strong>una volta con internet</strong> e aspetta il messaggio in basso che dice che funziona senza internet.'
      ],
      macSafari: [
        `In Safari fai clic su <strong>Condividi</strong> ${TEILEN}, oppure apri il menu <strong>File</strong> in alto.`,
        'Scegli <strong>Aggiungi al Dock</strong> e conferma.',
        'Apri Inkwells dal Dock <strong>una volta con internet</strong> e aspetta il messaggio in basso che dice che funziona senza internet.'
      ],
      macSafariAlt: '“Aggiungi al Dock” richiede macOS Sonoma (14) o successivo. Su un Mac più vecchio apri questa pagina in Chrome o Edge.',
      macChrome: [
        'Fai clic sull’icona per <strong>installare</strong> a destra nella barra degli indirizzi. In Chrome la trovi anche nel menu ⋮, in Edge nel menu … alla voce “App”.',
        'Conferma con <strong>Installa</strong>.',
        'Apri Inkwells <strong>una volta con internet</strong> e aspetta il messaggio in basso che dice che funziona senza internet.'
      ],
      fenster: 'Apri nel browser',
      safariHinweis: 'È più semplice con Safari: apri lì <strong>inkwells.eu/app</strong>.',
      wissen: 'Buono a sapersi',
      punkte: g => [
        '<strong>Senza internet</strong> puoi fare tutto quello che fai in un quaderno: scrivere, disegnare, digitare, inserire immagini e PDF. Le nuove versioni arrivano da sole appena torni online.',
        `<strong>I tuoi quaderni sono salvati su questo ${g}.</strong> Accedi con Google o Microsoft per averli anche nel tuo cloud e sugli altri dispositivi.`,
        g === 'iPad'
          ? 'Se elimini Inkwells dalla schermata Home, i quaderni che non sono nel cloud vanno persi. Per conservare una copia di ciò che conta usa <strong>Esporta → Quaderno Inkwells</strong>.'
          : 'Se rimuovi Inkwells o cancelli i dati del browser, i quaderni che non sono nel cloud vanno persi. Per conservare una copia di ciò che conta usa <strong>Esporta → Quaderno Inkwells</strong>.',
        'Trasformare la scrittura a mano in testo per ora è possibile solo su Windows. Con Google l’accesso dura circa un’ora alla volta; di solito Inkwells lo rinnova da solo alla riapertura. Per usare un link d’invito, copialo e tocca <strong>Incolla link d’invito</strong> in Inkwells.'
      ],
      altTitel: 'Prima aggiorna, per favore',
      altText: 'Inkwells richiede iPadOS 16.4 o successivo. Su Mac servono Safari 16.4 oppure Chrome o Edge aggiornati.',
      nichtTitel: 'Questa versione è per iPad e Mac',
      windows: 'Per Windows c’è un programma a parte. Fa più cose di questa versione e sincronizza i quaderni tramite il cloud.',
      handy: 'Un telefono è troppo piccolo per un quaderno. Apri inkwells.eu/app su un iPad o un Mac.',
      anderes: 'Inkwells non funziona su questo dispositivo. È disponibile per Windows, iPad e Mac.',
      zurWebsite: 'Vai al sito'
    }
  };

  // Dieselbe Wahl wie auf der Website (js/i18n.js), sonst die Sprache des Geräts
  function sprache() {
    let s = '';
    try { s = localStorage.getItem('inkwells_web_lang') || ''; } catch { /* gesperrt */ }
    s = s || (navigator.language || 'en').slice(0, 2);
    return TEXTE[s] ? s : 'en';
  }

  function zeichne() {
    const s = sprache(), t = TEXTE[s];
    document.documentElement.lang = s;
    document.querySelectorAll('[data-sprache]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sprache === s)));

    // Alles hier steht oben fest im Skript, nichts kommt von außen
    let h;
    if (!T.unterstuetzt) {
      h = `<h1>${t.nichtTitel}</h1><p>${t[T.geraet]}</p><a class="knopf" href="../../#download">${t.zurWebsite}</a>`;
    } else if (!T.neuGenug) {
      h = `<h1>${t.altTitel}</h1><p>${t.altText}</p>`;
    } else {
      const ipad = T.geraet === 'ipad';
      const schritte = ipad ? t.ipad : T.safari ? t.macSafari : t.macChrome;
      h = `<h1>${ipad ? t.ipadTitel : t.macTitel}</h1><p>${ipad ? t.ipadText : t.macText}</p>`
        + (ipad && !T.safari ? `<div class="hinweis"><p>${t.safariHinweis}</p></div>` : '')
        + `<ol>${schritte.map(x => `<li>${x}</li>`).join('')}</ol>`
        + (!ipad && T.safari ? `<p class="leise">${t.macSafariAlt}</p>` : '')
        + (!ipad && !T.safari ? `<button class="knopf rand" id="im-fenster" type="button">${t.fenster}</button>` : '')
        + `<h2>${t.wissen}</h2><ul>${t.punkte(ipad ? 'iPad' : 'Mac').map(x => `<li>${x}</li>`).join('')}</ul>`;
    }
    document.getElementById('inhalt').innerHTML = h;
    document.getElementById('im-fenster')?.addEventListener('click', () => {
      try { localStorage.setItem('inkwells_app_fenster', '1'); } catch { /* dann bleibt nur Installieren */ }
      location.href = '../';
    });
  }

  document.querySelectorAll('[data-sprache]').forEach(b => b.addEventListener('click', () => {
    try { localStorage.setItem('inkwells_web_lang', b.dataset.sprache); } catch { /* gilt nur jetzt */ }
    zeichne();
  }));
  zeichne();

  // Chrome und Edge bieten „Installieren“ nur an, wenn ein Service Worker da ist; Safari braucht ihn hier nicht
  if (T.unterstuetzt && T.neuGenug && !T.safari && 'serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});
})();
