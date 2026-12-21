'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DIE IRIS-ZUGÄNGE AUF ALLEN GERÄTEN

   Gewünscht am 14. 11. 2026: die API-Schlüssel sollen mit dem Cloud-Konto
   auf die anderen Geräte kommen, verschlüsselt. main.js verpackt sie mit
   einem Passwort, das nur der Nutzer kennt (iris-tresor-*); diese Datei
   legt das Paket als inkwells-iris-zugaenge.json in den Cloud-Ordner
   (core/cloudSync.js) und holt es auf den anderen Geräten wieder.

   >>> Was hier durchläuft <<<
   Nur das verschlüsselte Paket und, einmal je Gerät, das Passwort auf dem
   Weg zu main.js. Kein Schlüssel im Klartext – den gibt main.js nie heraus.

   >>> Wer gewinnt <<<
   Der jüngere Stand („stand" im Paket, irisTresorStand in den
   Einstellungen). Eine Änderung hier geht nach 1,5 s hinaus; kommt beim
   Abgleich ein jüngerer Stand herein, ersetzt er Schlüssel, Anbieter und
   Ersatz-Liste dieses Geräts. Die Zustimmung reist nicht mit.

   Ist die Datei in der Cloud weg (auf einem anderen Gerät „Aus der Cloud
   löschen"), hört dieses Gerät auf abzugleichen, statt sie neu anzulegen.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const api = () => (window.api?.handschrift && typeof window.api.handschrift.tresorStatus === 'function') ? window.api.handschrift : null;
  const wolke = () => window.CloudSync_ || null;
  const angemeldet = () => { const c = wolke(); return !!(c && typeof c.isAuthenticated === 'function' && c.isAuthenticated() && Settings.get('cloudEnabled')); };
  const tt = (k, ersatz) => { const v = typeof t === 'function' ? t(k) : ''; return v && v !== k ? v : ersatz; };
  const datum = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(Settings.get('language') || 'de', { dateStyle: 'medium', timeStyle: 'short' }); };

  const text = E('it-text');
  const felder = E('it-felder');
  const pw1 = E('it-pw1');
  const pw2 = E('it-pw2');
  const los = E('it-los');
  const aus = E('it-aus');
  const weg = E('it-loeschen');
  const erg = E('it-ergebnis');
  if (!text || !los) return;

  let lage = { an: false, oben: undefined };    // oben: undefined = unbekannt, null = keine Datei, sonst das Paket
  let beschaeftigt = false;

  function meldung(t, art) {
    erg.textContent = t || '';
    erg.className = 'hs-ergebnis' + (art === 'gut' ? ' hs-gut' : art === 'schlecht' ? ' hs-schlecht' : '');
  }

  function fehler(art) {
    const k = { 'passwort-kurz': 'itPasswortKurz', 'passwort-falsch': 'itPasswortFalsch', 'passwort-noetig': 'itPasswortNoetig', 'tresor-kaputt': 'itKaputt', 'nicht-gleich': 'itNichtGleich', wolke: 'itWolkeFehler' }[art];
    return k ? tt(k, art) : (typeof window.hsFehlerText === 'function' ? window.hsFehlerText(art) : String(art || ''));
  }

  /* ── Was der Abschnitt zeigt ──────────────────────────────────────── */
  function zeige() {
    const sichtbar = (el, an) => { if (el) el.style.display = an ? '' : 'none'; };
    pw1.value = ''; pw2.value = '';
    if (!angemeldet()) {
      text.textContent = tt('itKeineWolke', 'Melde dich unter „Speichern" bei Google Drive oder OneDrive an – dann können deine Iris-Zugänge verschlüsselt auf deine anderen Geräte.');
      sichtbar(felder, false); sichtbar(los, false); sichtbar(aus, false); sichtbar(weg, false);
      return;
    }
    if (lage.an) {
      const stand = Settings.get('irisTresorStand') || '';
      text.textContent = tt('itAn', 'Deine Iris-Zugänge liegen verschlüsselt in deiner Cloud und gleichen sich mit deinen anderen Geräten ab.')
        + (stand ? ' ' + tt('itStand', 'Stand: {d}.').replace('{d}', datum(stand)) : '');
      sichtbar(felder, false);
      los.textContent = tt('itJetzt', 'Jetzt abgleichen'); sichtbar(los, true);
      aus.textContent = tt('itHierAus', 'Auf diesem Gerät nicht mehr abgleichen'); sichtbar(aus, true);
      weg.textContent = tt('itLoeschen', 'Aus der Cloud löschen'); sichtbar(weg, true);
      return;
    }
    sichtbar(aus, false); sichtbar(weg, false); sichtbar(felder, true); sichtbar(los, true);
    if (lage.oben?.format) {
      const n = Number(lage.oben.anzahl) || 0;
      text.textContent = tt('itImWolke', 'In deiner Cloud liegen verschlüsselte Iris-Zugänge ({n} Schlüssel, Stand {d}). Gib dein Passwort ein, um sie hier zu nutzen – sie ersetzen die Schlüssel auf diesem Gerät.')
        .replace('{n}', String(n)).replace('{d}', datum(lage.oben.stand));
      pw1.placeholder = tt('itPasswort', 'Passwort');
      sichtbar(pw2, false);
      los.textContent = tt('itUebernehmen', 'Übernehmen');
      return;
    }
    text.textContent = lage.oben === undefined
      ? tt('itUnbekannt', 'Ob schon Zugänge in deiner Cloud liegen, ließ sich gerade nicht nachsehen.')
      : tt('itNeu', 'Leg ein Passwort fest: damit werden alle deine Schlüssel verschlüsselt in deiner Cloud gespeichert, und deine anderen Geräte holen sie mit demselben Passwort. Ohne das Passwort kann sie niemand lesen – auch Google oder Microsoft nicht. Vergisst du es, gibt es keinen Weg zurück; dann trägst du die Schlüssel neu ein.');
    pw1.placeholder = tt('itPasswortNeu', 'Neues Passwort (mindestens 8 Zeichen)');
    pw2.placeholder = tt('itPasswortNochmal', 'Passwort wiederholen');
    sichtbar(pw2, true);
    los.textContent = tt('itEinrichten', 'Verschlüsselt in die Cloud');
  }

  async function ladeLage() {
    const s = api();
    const st = s ? await s.tresorStatus().catch(() => ({ an: false })) : { an: false };
    lage.an = !!st.an;
    const c = wolke();
    if (!angemeldet() || !c || typeof c.loadIrisTresor !== 'function') { lage.oben = undefined; return; }
    const r = await c.loadIrisTresor();
    lage.oben = !r ? undefined : (r.exists ? r.tresor : null);
  }

  /* ── Hinauf und herunter ──────────────────────────────────────────── */
  async function hinauf(tresor) {
    const c = wolke();
    if (!c || !tresor || !await c.saveIrisTresor(tresor)) return false;
    await Settings.update({ irisTresorStand: tresor.stand });
    return true;
  }

  /** Einen Stand aus der Cloud hier übernehmen. @returns {Promise<{ok:boolean, art?:string}>} */
  async function herunter(tresor, passwort) {
    const s = api();
    const r = await s.tresorOeffnen(tresor, passwort || '').catch(() => ({ ok: false, art: 'speichern' }));
    if (!r.ok) return r;
    await Settings.update({ ...r.einstellungen, irisTresorStand: tresor.stand });
    if (typeof window.hsFensterAuffrischen === 'function') await window.hsFensterAuffrischen();
    return r;
  }

  /** Beim Start, nach jedem Abgleich der Cloud (höchstens einmal je Minute) und beim Öffnen des Fensters */
  let _zuletzt = 0;
  async function abgleichen(sofort) {
    if (beschaeftigt || !angemeldet() || !api()) return;
    if (!sofort && Date.now() - _zuletzt < 60000) return;
    _zuletzt = Date.now();
    beschaeftigt = true;
    try {
      await ladeLage();
      if (!lage.an || lage.oben === undefined) return;
      if (lage.oben === null) {
        // Woanders gelöscht: dieses Gerät hört auf, statt die Datei wieder anzulegen
        await api().tresorVergessen();
        lage.an = false;
        return;
      }
      const hier = Settings.get('irisTresorStand') || '';
      const oben = String(lage.oben.stand || '');
      if (oben > hier) {
        const r = await herunter(lage.oben, '');
        // Auf einem anderen Gerät mit neuem Passwort angelegt: dann braucht es hier das neue
        if (!r.ok && r.art === 'passwort-noetig') { await api().tresorVergessen(); lage.an = false; }
        else if (r.ok) console.log('[Iris] Zugänge aus der Cloud übernommen (' + r.anzahl + ' Schlüssel)');
      } else if (hier > oben) {
        const p = await api().tresorPacken();
        if (p.ok) await hinauf(p.tresor);
      }
    } finally {
      beschaeftigt = false;
      if (fensterOffen()) zeige();
    }
  }

  /** Nach jeder Änderung an Schlüsseln, Anbieter oder Ersatz-Liste (ui/handschrift.js) */
  let _uhr = 0;
  function geaendert() {
    clearTimeout(_uhr);
    _uhr = setTimeout(async () => {
      if (!angemeldet() || !api()) return;
      const p = await api().tresorPacken().catch(() => ({ ok: false }));
      if (!p.ok) return;                       // kein Tresor auf diesem Gerät: nichts zu tun
      if (await hinauf(p.tresor) && fensterOffen()) zeige();
    }, 1500);
  }

  const fensterOffen = () => { const ov = E('ov-handschrift'); return !!(ov && ov.open); };

  /* ── Die Knöpfe ───────────────────────────────────────────────────── */
  los.addEventListener('click', async () => {
    const s = api();
    if (!s || beschaeftigt) return;
    beschaeftigt = true;
    los.disabled = true;
    meldung(tt('itLaeuft', 'Einen Moment …'));
    try {
      if (lage.an) {
        beschaeftigt = false;
        await abgleichen(true);
        meldung(tt('itAbgeglichen', 'Abgeglichen.'), 'gut');
        return;
      }
      if (lage.oben?.format) {
        const r = await herunter(lage.oben, pw1.value);
        if (!r.ok) { meldung(fehler(r.art), 'schlecht'); return; }
        lage.an = true;
        meldung(tt('itUebernommen', '{n} Schlüssel übernommen. Schalte Iris hier ein, um sie zu nutzen.').replace('{n}', String(r.anzahl)), 'gut');
        return;
      }
      if (pw1.value !== pw2.value) { meldung(fehler('nicht-gleich'), 'schlecht'); return; }
      const r = await s.tresorEinrichten(pw1.value);
      if (!r.ok) { meldung(fehler(r.art), 'schlecht'); return; }
      if (!await hinauf(r.tresor)) { await s.tresorVergessen(); meldung(fehler('wolke'), 'schlecht'); return; }
      lage.an = true;
      lage.oben = r.tresor;
      meldung(tt('itGesichert', 'Verschlüsselt in deiner Cloud.'), 'gut');
    } finally {
      beschaeftigt = false;
      los.disabled = false;
      const m = erg.textContent, a = erg.className;
      zeige();
      erg.textContent = m; erg.className = a;
    }
  });

  aus.addEventListener('click', async () => {
    const s = api();
    if (s) await s.tresorVergessen();
    lage.an = false;
    zeige();
    meldung(tt('itHierAusOk', 'Dieses Gerät gleicht nicht mehr ab. Die Kopie in der Cloud bleibt für deine anderen Geräte.'));
  });

  weg.addEventListener('click', async () => {
    if (!await showConfirm(tt('itLoeschenFrage', 'Die verschlüsselten Iris-Zugänge aus der Cloud löschen? Deine anderen Geräte gleichen dann nicht mehr ab; die Schlüssel auf jedem Gerät bleiben, wo sie sind.'))) return;
    const c = wolke();
    if (!c || !await c.deleteIrisTresor()) { meldung(fehler('wolke'), 'schlecht'); return; }
    const s = api();
    if (s) await s.tresorVergessen();
    lage.an = false;
    lage.oben = null;
    await Settings.update({ irisTresorStand: '' });
    zeige();
    meldung(tt('itGeloescht', 'Aus der Cloud gelöscht.'), 'gut');
  });

  [pw1, pw2].forEach(f => f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); los.click(); } }));

  /** Beim Öffnen des Fensters (ui/handschrift.js) */
  async function fensterGeoeffnet() {
    meldung('');
    zeige();
    await abgleichen(true);
    zeige();
  }

  if (window.CloudSync_ && typeof CloudSync_.onChange === 'function') {
    CloudSync_.onChange((payload) => { if (payload && payload.status === 'ready') abgleichen(false).catch(() => {}); });
  }

  window.IrisTresor = { geaendert, abgleichen, fensterGeoeffnet };
})();
