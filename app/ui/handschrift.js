'use strict';

/* ══════════════════════════════════════════════════════════════════════
   HANDSCHRIFT IN TEXT UMWANDELN – EINRICHTEN UND ZUSTIMMEN

   Das Fenster, in dem jemand die Funktion einschaltet. Es ist zugleich die
   Zustimmung: erst wenn beide Häkchen gesetzt sind (mindestens 18, und die
   Bilder gehen an den gewählten Anbieter), lässt sich einschalten.

   >>> Was hier NICHT geschieht <<<
   Hier wird nichts gesendet, was zu einem Heft gehört. Der einzige Aufruf
   nach draussen ist „Schlüssel prüfen" – eine Frage ohne Bild, die nur
   wissen will, ob der Anbieter den Schlüssel annimmt. Das eigentliche
   Lesen löst später ein eigener Knopf an der Seite aus, und main.js
   verweigert es, solange handschriftAktiv und handschriftZustimmung nicht
   in den Einstellungen stehen.

   >>> Der Schlüssel <<<
   Er geht aus dem Eingabefeld einmal an main.js und wird danach nie
   zurückgegeben: die Oberfläche erfährt nur, OB einer da ist. Das Feld
   wird nach dem Speichern geleert.

   Kein Inline-Code: alle Hörer hängen hier.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const oeffnen = E('hs-einrichten');
  const ov = E('ov-handschrift');
  if (!oeffnen || !ov) return;

  const sel = E('hs-anbieter');
  const anleitung = E('hs-anleitung');
  const googleHinweis = E('hs-google-hinweis');
  const basisLabel = E('hs-basis-label');
  const basisUrl = E('hs-basis-url');
  const modell = E('hs-modell');
  const schluessel = E('hs-schluessel');
  const schluesselDa = E('hs-schluessel-da');
  const pruefen = E('hs-pruefen');
  const ergebnis = E('hs-ergebnis');
  const alter = E('hs-alter');
  const zustimmung = E('hs-zustimmung');
  const ein = E('hs-ein');
  const aus = E('hs-aus');
  const status = E('hs-status');

  let stand = null;            // was main.js über Schlüssel und Verschlüsselung weiss
  const schnittstelle = () => (window.api && window.api.handschrift) || null;

  const NAMEN = { gemini: 'Google Gemini', claude: 'Anthropic Claude', openai: 'OpenAI-kompatibel' };

  function fehlerText(art) {
    const schluesselName = 'hsFehler_' + String(art || 'unbekannt').replace(/-(\w)/g, (m, c) => c.toUpperCase());
    const text = t(schluesselName);
    return text === schluesselName ? t('hsFehler_unbekannt') : text;
  }

  window.hsFehlerText = fehlerText;      // auch die Seite (ui/handschriftSeite.js) meldet damit

  function meldung(text, art) {
    ergebnis.textContent = text || '';
    ergebnis.classList.toggle('hs-gut', art === 'gut');
    ergebnis.classList.toggle('hs-schlecht', art === 'schlecht');
  }

  /* ── Der Satz in den Einstellungen ────────────────────────────────── */
  function zeigeStatusZeile() {
    if (!status) return;
    const an = Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
    if (!an) {
      status.textContent = t('hsStatusAus');
      status.dataset.i18n = 'hsStatusAus';
      oeffnen.textContent = t('hsEinrichten');
      oeffnen.dataset.i18n = 'hsEinrichten';
      return;
    }
    const datum = new Date(Settings.get('handschriftZustimmung'));
    const tag = isNaN(datum) ? '' : datum.toLocaleDateString(Settings.get('language') || 'de');
    status.textContent = t('hsStatusAn')
      .replace('{anbieter}', NAMEN[Settings.get('handschriftAnbieter')] || '')
      .replace('{datum}', tag);
    // Ersatz-Zugänge: nur die Zahl – welche es sind, steht im Fenster
    const ersatz = Array.isArray(Settings.get('handschriftErsatz')) ? Settings.get('handschriftErsatz').length : 0;
    if (ersatz) status.textContent += t('hsStatusErsatz').replace('{n}', String(ersatz));
    delete status.dataset.i18n;
    oeffnen.textContent = t('hsVerwalten');
    oeffnen.dataset.i18n = 'hsVerwalten';
  }

  /* ── Was zum gewählten Anbieter gehört ────────────────────────────── */
  function zeigeAnbieter() {
    const a = sel.value;
    anleitung.textContent = t('hsAnleitung_' + a);
    googleHinweis.style.display = a === 'gemini' ? '' : 'none';
    const fremd = a === 'openai';
    basisLabel.style.display = fremd ? '' : 'none';
    basisUrl.style.display = fremd ? '' : 'none';
    const da = !!(stand?.hatSchluessel?.[a]);
    schluesselDa.style.display = da ? '' : 'none';
    schluessel.placeholder = t('hsSchluesselPlatz');
    meldung('');
    knoepfe();
  }

  function schluesselVorhanden() {
    const a = sel.value;
    return !!schluessel.value.trim() || !!(stand?.hatSchluessel?.[a]);
  }

  function knoepfe() {
    const an = Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
    // Ein Server auf dem eigenen Rechner braucht keinen Schlüssel
    const brauchtSchluessel = sel.value !== 'openai';
    const bereit = alter.checked && zustimmung.checked && (!brauchtSchluessel || schluesselVorhanden());
    ein.disabled = !bereit;
    aus.style.display = an ? '' : 'none';
  }

  async function ladeStand() {
    const s = schnittstelle();
    stand = s ? await s.status().catch(() => null) : null;
  }

  async function oeffneFenster() {
    await ladeStand();
    const an = Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
    sel.value = Settings.get('handschriftAnbieter') || (stand && stand.anbieter) || 'gemini';
    modell.value = Settings.get('handschriftModell') || '';
    basisUrl.value = Settings.get('handschriftBasisUrl') || '';
    schluessel.value = '';
    // Wer schon zugestimmt hat, sieht das; wer neu kommt, muss selbst ankreuzen
    alter.checked = an;
    zustimmung.checked = an;
    zeigeAnbieter();
    zeigeErsatz();
    zeigeFenster(ov);
    // Auf allen Geräten (ui/irisTresor.js): nachsehen, ob in der Cloud schon Zugänge liegen
    if (window.IrisTresor) window.IrisTresor.fensterGeoeffnet().catch(() => {});
  }

  /* Nach dem Übernehmen von Zugängen aus der Cloud (ui/irisTresor.js): Anbieter, Modell, Ersatz-Liste neu
     zeigen – die Häkchen der Zustimmung bleiben, wie sie sind, die reist nicht mit. */
  window.hsFensterAuffrischen = async () => {
    await ladeStand();
    sel.value = Settings.get('handschriftAnbieter') || 'gemini';
    modell.value = Settings.get('handschriftModell') || '';
    basisUrl.value = Settings.get('handschriftBasisUrl') || '';
    zeigeAnbieter();
    zeigeErsatz();
    zeigeStatusZeile();
  };
  const tresorGeaendert = () => { if (window.IrisTresor) window.IrisTresor.geaendert(); };

  /** Gibt den eingetragenen Schlüssel an main.js und leert das Feld. */
  async function schluesselSichern() {
    const s = schnittstelle();
    const wert = schluessel.value.trim();
    if (!s || !wert) return true;
    const r = await s.schluessel(sel.value, wert).catch(() => ({ ok: false, art: 'speichern' }));
    if (!r.ok) { meldung(fehlerText(r.art), 'schlecht'); return false; }
    schluessel.value = '';
    await ladeStand();
    schluesselDa.style.display = '';
    if (r.dauerhaft === false) meldung(t('hsNichtDauerhaft'), 'schlecht');
    tresorGeaendert();
    return true;
  }

  async function pruefeSchluessel() {
    const s = schnittstelle();
    if (!s) return;
    if (!schluesselVorhanden() && sel.value !== 'openai') { meldung(t('hsSchluesselFehlt'), 'schlecht'); return; }
    pruefen.disabled = true;
    meldung(t('hsPruefeLaeuft'));
    try {
      if (!await schluesselSichern()) return;
      const r = await s.teste({ anbieter: sel.value, modell: modell.value.trim(), basisUrl: basisUrl.value.trim() });
      if (!r.ok) { meldung(fehlerText(r.art), 'schlecht'); return; }
      meldung(r.hinweis === 'tageslimit' ? t('hsPruefOkTag') : r.hinweis === 'minutenlimit' ? t('hsPruefOkMin') : t('hsPruefOk'), 'gut');
    } catch (err) {
      meldung(fehlerText('unbekannt'), 'schlecht');
    } finally {
      pruefen.disabled = false;
      knoepfe();
    }
  }

  async function einschalten() {
    if (ein.disabled) return;
    if (!await schluesselSichern()) return;
    await Settings.update({
      handschriftAktiv: true,
      handschriftZustimmung: new Date().toISOString(),
      handschriftAnbieter: sel.value,
      handschriftModell: modell.value.trim(),
      handschriftBasisUrl: sel.value === 'openai' ? basisUrl.value.trim() : ''
    });
    ov.close();
    zeigeStatusZeile();
    tresorGeaendert();
    toast(t('hsAn'));
  }

  async function ausschalten() {
    if (!await showConfirm(t('hsAusFrage'))) return;
    const s = schnittstelle();
    if (s) await s.loeschen().catch(() => {});
    /* Mit dem Ausschalten fällt auch die Auswahl der Hefte: wer später wieder einschaltet, soll
       nicht überrascht werden, weil Hefte still wieder gesendet werden, die er vergessen hat. */
    await Settings.update({ handschriftAktiv: false, handschriftZustimmung: '', handschriftAutoHefte: {}, handschriftErsatz: [] });
    ov.close();
    zeigeStatusZeile();
    toast(t('hsAus'));
  }

  /* ══════════════════════════════════════════════════════════════════
     ERSATZ-ZUGÄNGE

     Kann der Anbieter oben nicht (Tageslimit, überlastet, Schlüssel
     ungültig), fragt main.js diese der Reihe nach (mitZugaengen). Art,
     Modell und Adresse stehen in den Einstellungen (handschriftErsatz) und
     werden sofort gesichert; ein Schlüssel geht wie der erste einmal an
     main.js und kommt nie zurück – die Zeile erfährt nur, OB einer da ist.
     ══════════════════════════════════════════════════════════════════ */
  const ersatzListe = E('hs-ersatz-liste');
  const ersatzNeu = E('hs-ersatz-neu');
  const ERSATZ_ARTEN = ['gemini', 'claude', 'openai', 'deepseek', 'eigen'];
  const ERSATZ_MAX = 6;
  const ersatzNamen = () => ({
    gemini: 'Google Gemini', claude: 'Anthropic Claude', openai: 'OpenAI', deepseek: 'DeepSeek',
    eigen: t('hsErsatzEigen')
  });

  const ersatzLesen = () => (Array.isArray(Settings.get('handschriftErsatz')) ? Settings.get('handschriftErsatz') : [])
    .filter(z => z && ERSATZ_ARTEN.includes(z.art) && /^[a-z0-9]{4,24}$/.test(String(z.id || '')));
  const ersatzSichern = async (liste) => {
    await Settings.update({ handschriftErsatz: liste.slice(0, ERSATZ_MAX).map(z => ({
      id: z.id, art: z.art, modell: String(z.modell || '').trim(), basisUrl: String(z.basisUrl || '').trim()
    })) });
    tresorGeaendert();
  };
  const ersatzHat = (id) => !!(stand && Array.isArray(stand.ersatz) && stand.ersatz.some(z => z.id === id && z.hat));

  function ersatzModellPlatz(art) {
    if (art === 'deepseek') return 'deepseek-flash';
    if (art === 'gemini' || art === 'claude') return t('hsErsatzModellVorgabe');
    return t('hsErsatzModellNoetig');
  }

  function zeigeErsatz() {
    if (!ersatzListe) return;
    ersatzListe.textContent = '';
    const liste = ersatzLesen();
    const namen = ersatzNamen();
    liste.forEach((z, i) => {
      const zeile = document.createElement('div');
      zeile.className = 'hs-ersatz';

      const kopf = document.createElement('div');
      kopf.className = 'hs-ersatz-kopf';
      const nr = document.createElement('span');
      nr.className = 'hs-ersatz-nr';
      nr.textContent = String(i + 2);         // der Anbieter oben ist die 1
      const art = document.createElement('select');
      art.className = 'hs-feld hs-ersatz-art';
      art.setAttribute('aria-label', t('hsAnbieter'));
      for (const a of ERSATZ_ARTEN) {
        const o = document.createElement('option');
        o.value = a; o.textContent = namen[a];
        art.appendChild(o);
      }
      art.value = z.art;
      const hoch = document.createElement('button');
      hoch.type = 'button'; hoch.className = 'hs-ersatz-knopf'; hoch.textContent = '↑';
      hoch.title = t('hsErsatzHoch'); hoch.setAttribute('aria-label', hoch.title);
      hoch.disabled = i === 0;
      const weg = document.createElement('button');
      weg.type = 'button'; weg.className = 'hs-ersatz-knopf'; weg.textContent = '✕';
      weg.title = t('hsErsatzWeg'); weg.setAttribute('aria-label', weg.title);
      kopf.append(nr, art, hoch, weg);

      const adresse = document.createElement('input');
      adresse.type = 'text'; adresse.className = 'hs-feld'; adresse.autocomplete = 'off'; adresse.spellcheck = false;
      adresse.placeholder = 'https://…/v1'; adresse.value = z.basisUrl || '';
      adresse.setAttribute('aria-label', t('hsBasisUrl'));
      adresse.style.display = z.art === 'eigen' ? '' : 'none';

      const mod = document.createElement('input');
      mod.type = 'text'; mod.className = 'hs-feld'; mod.autocomplete = 'off'; mod.spellcheck = false;
      mod.value = z.modell || ''; mod.placeholder = ersatzModellPlatz(z.art);
      mod.setAttribute('aria-label', t('hsModell'));

      const schl = document.createElement('input');
      schl.type = 'password'; schl.className = 'hs-feld'; schl.autocomplete = 'off'; schl.spellcheck = false;
      schl.placeholder = ersatzHat(z.id) ? t('hsErsatzSchluesselDa') : t('hsSchluessel');
      schl.setAttribute('aria-label', t('hsSchluessel'));

      const fuss = document.createElement('div');
      fuss.className = 'settings-row hs-ersatz-fuss';
      const pruef = document.createElement('button');
      pruef.type = 'button'; pruef.className = 'settings-btn'; pruef.textContent = t('hsPruefen');
      const erg = document.createElement('span');
      erg.className = 'hs-ergebnis'; erg.setAttribute('role', 'status');
      if (ersatzHat(z.id)) { erg.textContent = t('hsErsatzGespeichert'); }
      fuss.append(pruef, erg);

      zeile.append(kopf, adresse, mod, schl, fuss);
      ersatzListe.appendChild(zeile);

      const aendern = (was) => {
        const l = ersatzLesen();
        const x = l.find(e => e.id === z.id);
        if (!x) return;
        Object.assign(x, was);
        ersatzSichern(l);
      };
      art.addEventListener('change', () => {
        aendern({ art: art.value, modell: '' });
        zeigeErsatz();
      });
      mod.addEventListener('change', () => aendern({ modell: mod.value }));
      adresse.addEventListener('change', () => aendern({ basisUrl: adresse.value }));

      /* Der Schlüssel: beim Verlassen des Felds einmal an main.js, danach ist das Feld wieder leer */
      async function schluesselWeg() {
        const wert = schl.value.trim();
        if (!wert) return true;
        const s = schnittstelle();
        const r = s ? await s.schluessel('z:' + z.id, wert).catch(() => ({ ok: false, art: 'speichern' })) : { ok: false, art: 'speichern' };
        if (!r.ok) { erg.textContent = fehlerText(r.art); erg.className = 'hs-ergebnis hs-schlecht'; return false; }
        schl.value = '';
        await ladeStand();
        schl.placeholder = t('hsErsatzSchluesselDa');
        erg.textContent = r.dauerhaft === false ? t('hsNichtDauerhaft') : t('hsErsatzGespeichert');
        erg.className = 'hs-ergebnis' + (r.dauerhaft === false ? ' hs-schlecht' : '');
        tresorGeaendert();
        return true;
      }
      schl.addEventListener('change', schluesselWeg);

      pruef.addEventListener('click', async () => {
        const s = schnittstelle();
        if (!s) return;
        pruef.disabled = true;
        erg.className = 'hs-ergebnis';
        erg.textContent = t('hsPruefeLaeuft');
        try {
          if (!await schluesselWeg()) return;
          const r = await s.teste({ ersatz: { id: z.id, art: art.value, modell: mod.value.trim(), basisUrl: adresse.value.trim() } });
          erg.textContent = r.ok ? (r.hinweis === 'tageslimit' ? t('hsPruefOkTag') : r.hinweis === 'minutenlimit' ? t('hsPruefOkMin') : t('hsPruefOk')) : fehlerText(r.art);
          erg.className = 'hs-ergebnis ' + (r.ok ? 'hs-gut' : 'hs-schlecht');
        } catch (err) {
          erg.textContent = fehlerText('unbekannt');
          erg.className = 'hs-ergebnis hs-schlecht';
        } finally {
          pruef.disabled = false;
        }
      });

      hoch.addEventListener('click', async () => {
        const l = ersatzLesen();
        const j = l.findIndex(e => e.id === z.id);
        if (j < 1) return;
        [l[j - 1], l[j]] = [l[j], l[j - 1]];
        await ersatzSichern(l);
        zeigeErsatz();
      });
      weg.addEventListener('click', async () => {
        const s = schnittstelle();
        // Mit dem Eintrag geht sein Schlüssel – ein Schlüssel ohne Eintrag wäre ein vergessenes Geheimnis
        if (s) await s.schluessel('z:' + z.id, '').catch(() => {});
        await ersatzSichern(ersatzLesen().filter(e => e.id !== z.id));
        await ladeStand();
        zeigeErsatz();
      });
    });
    if (ersatzNeu) ersatzNeu.disabled = liste.length >= ERSATZ_MAX;
  }

  if (ersatzNeu) {
    ersatzNeu.addEventListener('click', async () => {
      const l = ersatzLesen();
      if (l.length >= ERSATZ_MAX) return;
      // Als Vorschlag ein Anbieter, der noch nicht in der Liste steht
      const schon = new Set([sel.value === 'openai' ? '' : sel.value, ...l.map(z => z.art)]);
      const art = ['claude', 'openai', 'deepseek', 'gemini', 'eigen'].find(a => !schon.has(a)) || 'eigen';
      let id = '';
      while (!/^[a-z0-9]{8}$/.test(id) || l.some(z => z.id === id)) id = Math.random().toString(36).slice(2, 10);
      l.push({ id, art, modell: '', basisUrl: '' });
      await ersatzSichern(l);
      zeigeErsatz();
      const felder = ersatzListe.querySelectorAll('.hs-ersatz');
      const letzte = felder[felder.length - 1];
      if (letzte) letzte.querySelector('select').focus();
    });
  }

  oeffnen.addEventListener('click', oeffneFenster);
  sel.addEventListener('change', zeigeAnbieter);
  schluessel.addEventListener('input', knoepfe);
  alter.addEventListener('change', knoepfe);
  zustimmung.addEventListener('change', knoepfe);
  pruefen.addEventListener('click', pruefeSchluessel);
  ein.addEventListener('click', einschalten);
  aus.addEventListener('click', ausschalten);
  /* ── Automatisch umwandeln: welche Hefte? ─────────────────────────────
     Eine Liste der EIGENEN Hefte mit Häkchen. Solange die Funktion nicht
     eingeschaltet ist, sind die Häkchen gesperrt: gewählt wird erst, wenn
     die Zustimmung gilt. Beim Anhaken fragt ein Fenster nach – hier geht
     etwas ohne Klick hinaus, und das soll niemand aus Versehen anschalten.
     Heftnamen kommen von Nutzern und gehen nur als Text hinein. */
  const autoListe = E('hs-auto-liste');
  const autoHinweis = E('hs-auto-hinweis');

  /* Der Abgleich mit dem Original nach dem Umschreiben (ui/handschriftSeite.js). Ab Werk an; wer die zusätzliche Anfrage je Seite sparen will, schaltet ihn ab. */
  const abgleichBox = E('hs-abgleich');
  if (abgleichBox) {
    abgleichBox.addEventListener('change', () => Settings.update({ handschriftAbgleich: abgleichBox.checked }));
  }

  function zeigeAutoListe() {
    if (abgleichBox) abgleichBox.checked = Settings.get('handschriftAbgleich') !== false;
    if (!autoListe) return;
    autoListe.textContent = '';
    const an = Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
    const hefte = typeof ownNotebooks === 'function' ? ownNotebooks() : [];
    const gew = Settings.get('handschriftAutoHefte') || {};
    autoHinweis.textContent = an ? '' : t('hsAutoErstEinschalten');
    if (!hefte.length) { autoHinweis.textContent = t('hsAutoKeineHefte'); return; }
    for (const nb of hefte) {
      const zeile = document.createElement('label');
      zeile.className = 'hs-haken';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !!gew[nb.id];
      box.disabled = !an;
      const name = document.createElement('span');
      name.textContent = nb.name || '?';
      zeile.append(box, name);
      box.addEventListener('change', async () => {
        const neu = { ...(Settings.get('handschriftAutoHefte') || {}) };
        if (box.checked) {
          if (!await showConfirm(t('hsAutoFrage').replace('{heft}', nb.name || '?'))) { box.checked = false; return; }
          neu[nb.id] = new Date().toISOString();            // ab jetzt gilt „neu"
        } else {
          delete neu[nb.id];
        }
        await Settings.update({ handschriftAutoHefte: neu });
      });
      autoListe.appendChild(zeile);
    }
  }

  /* Der erkannte Text bleibt auch nach dem Ausschalten liegen (er gehört dem Nutzer). Wer ihn
     loswerden will, löscht ihn hier. */
  E('hs-text-loeschen').addEventListener('click', async () => {
    if (!await showConfirm(t('hsTextLoeschenFrage'))) return;
    const s = schnittstelle();
    if (s) await s.textLoeschen().catch(() => {});
    if (typeof window.handschriftSucheVergessen === 'function') window.handschriftSucheVergessen();
    toast(t('hsTextGeloescht'));
  });
  E('hs-zu').addEventListener('click', () => { schluessel.value = ''; ov.close(); });
  ov.addEventListener('click', (e) => { if (e.target === ov) E('hs-zu').click(); });

  /* Die Zeile in den Einstellungen folgt der Sprache und dem Stand, sobald das Fenster aufgeht.
     Die Hefte fürs automatische Umwandeln und der Abgleich stehen seit dem 14. 11. 2026 im Reiter
     „Iris" unter ihrem Schalter, nicht mehr im Fenster „Iris einrichten" – das ist nur noch Schlüssel
     und Zustimmung. Gezeichnet wird die Liste deshalb mit den Einstellungen und nach jeder Änderung
     (Einschalten gibt die Häkchen frei, Ausschalten leert die Auswahl). */
  const zeigeIrisReiter = () => { zeigeStatusZeile(); zeigeAutoListe(); };
  E('btn-settings')?.addEventListener('click', zeigeIrisReiter);
  if (typeof Settings !== 'undefined' && typeof Settings.onChange === 'function') Settings.onChange(zeigeIrisReiter);
  zeigeIrisReiter();
})();
