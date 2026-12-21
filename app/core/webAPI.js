/* ══════════════════════════════════════════════════════════════════════
   INKWELLS IM BROWSER — window.api ohne Electron

   Der Editor ist der von Inkwells v2 (Webcode). Was dort der Hauptprozess
   tut (preload.js → main.js: Dateien, Einstellungen, Fenster, Updates),
   steht hier für den Browser: auf dem iPad als App vom Home-Bildschirm,
   auf dem Mac aus Safari oder Chrome.

   Hefte liegen nicht in Dateien, sondern in IndexedDB unter einem
   gedachten Ordner (/Inkwells/Name.jrnl) – dieselben Pfade, die der Editor
   aus v2 kennt, damit Registry, Papierkorb und Versionen unverändert
   bleiben. localStorage (v2 nahm es früher hier) fasst nur etwa 5 MB, ein
   Heft mit viel Handschrift allein mehr.

   Was es im Browser nicht gibt (Fenster, Updates, Windows-Handschrift,
   Schöne Schrift, Formel-Modell), antwortet so, wie main.js antwortet,
   wenn es fehlt – die Oberfläche blendet es dann aus.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  if (typeof window.api !== 'undefined') return;

  const ORDNER = '/Inkwells';
  const DB_NAME = 'inkwells-app';

  /* ── IndexedDB: "dateien" (Pfad → { text, groesse, zeit }), "werte" (Name → Wert) ── */
  let _db = null;
  function db() {
    if (_db) return _db;
    _db = new Promise((ok, nein) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('dateien')) d.createObjectStore('dateien');
        if (!d.objectStoreNames.contains('werte')) d.createObjectStore('werte');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => nein(r.error);
    });
    return _db;
  }
  async function tu(store, art, fn) {
    const d = await db();
    return new Promise((ok, nein) => {
      const t = d.transaction(store, art);
      const anfrage = fn(t.objectStore(store));
      t.oncomplete = () => ok(anfrage ? anfrage.result : undefined);
      t.onerror = () => nein(t.error);
      t.onabort = () => nein(t.error);
    });
  }
  const lies = (store, k) => tu(store, 'readonly', s => s.get(k));
  const schreib = (store, k, v) => tu(store, 'readwrite', s => s.put(v, k));
  const loesch = (store, k) => tu(store, 'readwrite', s => s.delete(k));
  const pfad = p => String(p || '').replace(/\\/g, '/');

  // Der Browser darf Gespeichertes sonst bei Platzmangel wegräumen
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  /* ── Dateien wählen und herunterladen ── */
  function waehle({ accept = '', mehrere = false } = {}) {
    return new Promise(ok => {
      const i = document.createElement('input');
      i.type = 'file';
      i.accept = accept;
      i.multiple = mehrere;
      i.style.display = 'none';
      i.onchange = () => { ok(Array.from(i.files || [])); i.remove(); };
      // Keine Zeitgrenze: eine Datei aus iCloud lädt das iPad erst herunter, bevor es sie meldet
      i.addEventListener('cancel', () => { ok([]); i.remove(); });
      document.body.appendChild(i);
      i.click();
    });
  }
  const alsDataUrl = f => new Promise((ok, nein) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => nein(r.error);
    r.readAsDataURL(f);
  });
  async function herunterladen(name, blob) {
    // Auf dem iPad das Teilen-Fenster („In Dateien sichern“); geht es nicht auf, ein gewöhnlicher Download
    if (navigator.maxTouchPoints > 1 && navigator.canShare) {
      const datei = new File([blob], name, { type: blob.type || 'application/octet-stream' });
      if (navigator.canShare({ files: [datei] })) {
        try { await navigator.share({ files: [datei] }); return name; }
        catch (err) { if (err && err.name === 'AbortError') return null; }
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return name;
  }
  const BILD = /\.(jpe?g|png|gif|webp|bmp)$/i;

  const nichts = () => {};
  // Iris braucht den Schlüssel im Tresor von Windows (main.js, handschrift-…)
  const IRIS_AUS = { irisHandschriftAus: true, irisMatheAus: true, irisFragenAus: true };
  const nichtDa = async () => ({ ok: false, art: 'fehlt' });

  window.api = {
    platform: 'web',
    istStorefassung: true,   // kein eigener Updater: die Website ist immer die neueste

    /* Fenster gibt es nicht */
    minimize: nichts, maximize: nichts, close: nichts, onMaximizedChange: nichts,

    /* ── Einstellungen, Registry, Postfach ── */
    // Beim ersten Start in der Sprache der Website oder des Geräts; v2 fängt immer englisch an
    loadSettings: async () => {
      const da = await lies('werte', 'einstellungen');
      if (da) return { ...da, ...IRIS_AUS };
      let s = '';
      try { s = localStorage.getItem('inkwells_web_lang') || ''; } catch { /* gesperrt */ }
      s = s || (navigator.language || 'en').slice(0, 2);
      return { language: ['de', 'en', 'it'].includes(s) ? s : 'en', ...IRIS_AUS };
    },
    saveSettings: async (d) => { await schreib('werte', 'einstellungen', d); return true; },
    loadRegistry: async () => (await lies('werte', 'registry')) || null,
    saveRegistry: async (d) => { await schreib('werte', 'registry', d); return true; },
    loadPostfach: async () => Object.assign({ gelesen: [], geloescht: [], erstStart: null, erstAnmeldung: null }, (await lies('werte', 'postfach')) || {}),
    savePostfach: async (stand) => { await schreib('werte', 'postfach', stand); return { ok: true }; },
    erstStart: (() => {
      let antwort = null;
      return () => antwort || (antwort = (async () => {
        const stand = (await lies('werte', 'postfach')) || {};
        const schonDa = !!stand.erstStart;
        if (!schonDa) { stand.erstStart = new Date().toISOString(); await schreib('werte', 'postfach', stand); }
        return { erstesMal: !schonDa, seit: stand.erstStart };
      })());
    })(),
    ersteAnmeldung: (() => {
      let antwort = null;
      return () => antwort || (antwort = (async () => {
        const stand = (await lies('werte', 'postfach')) || {};
        const schonDa = !!stand.erstAnmeldung;
        if (!schonDa) { stand.erstAnmeldung = new Date().toISOString(); await schreib('werte', 'postfach', stand); }
        return { erstesMal: !schonDa, seit: stand.erstAnmeldung };
      })());
    })(),

    /* ── Hefte: der gedachte Ordner in IndexedDB ── */
    getDefaultSavePath: async () => ORDNER,
    pickFolder: async () => ORDNER,
    saveToPath: async (p, d) => {
      try {
        const text = typeof d === 'string' ? d : JSON.stringify(d);
        await schreib('dateien', pfad(p), { text, groesse: text.length, zeit: Date.now() });
        return { success: true, path: p };
      } catch (err) {
        return { success: false, error: err && err.message || String(err) };
      }
    },
    loadFromPath: async (p) => {
      try {
        const e = await lies('dateien', pfad(p));
        if (!e) return { success: false, error: 'File not found' };
        return { success: true, data: JSON.parse(e.text) };
      } catch (err) {
        return { success: false, error: err && err.message || String(err) };
      }
    },
    fileExists: async (p) => !!(await lies('dateien', pfad(p))),
    fileSize: async (p) => { const e = await lies('dateien', pfad(p)); return e ? e.groesse : null; },
    deleteFile: async (p) => {
      if (!(await lies('dateien', pfad(p)))) return { success: false, error: 'File not found' };
      await loesch('dateien', pfad(p));
      return { success: true };
    },
    moveFile: async (alt, neu) => {
      const e = await lies('dateien', pfad(alt));
      if (!e) return { success: false, error: 'Source file not found' };
      // Wie verschiebeDatei in main.js: ein belegtes Ziel bekommt eine Nummer
      let ziel = pfad(neu);
      if (ziel !== pfad(alt) && await lies('dateien', ziel)) {
        const m = ziel.match(/^(.*?)(\.[^./]*)?$/);
        for (let n = 2; n < 1000; n++) {
          const versuch = `${m[1]} (${n})${m[2] || ''}`;
          if (!(await lies('dateien', versuch))) { ziel = versuch; break; }
        }
      }
      await schreib('dateien', ziel, e);
      if (ziel !== pfad(alt)) await loesch('dateien', pfad(alt));
      return { success: true, path: ziel };
    },

    /* ── Auswählen, Exportieren ── */
    pickFiles: async () => {
      const files = await waehle({ accept: 'image/*,application/pdf', mehrere: true });
      if (!files.length) return null;
      const raus = [];
      for (const f of files) {
        const dataUrl = await alsDataUrl(f);
        if (BILD.test(f.name) || f.type.startsWith('image/')) raus.push({ kind: 'image', name: f.name, dataUrl });
        else if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') raus.push({ kind: 'pdf', name: f.name, dataUrl });
      }
      return raus;
    },
    pickDocument: async () => {
      // Das iPad kennt die Endung .jrnl nicht und ließe die Hefte grau: dort alles zur Wahl
      const [f] = await waehle({ accept: navigator.maxTouchPoints > 1 ? '' : '.docx,.pdf,.jrnl' });
      if (!f) return null;
      const name = f.name.replace(/\.[^.]*$/, '');
      if (/\.jrnl$/i.test(f.name)) {
        // Ein Heft (wie leseHeftDatei in main.js): gzip oder reines JSON; der Name steht im Heft
        const roh = new Uint8Array(await f.arrayBuffer());
        const text = roh[0] === 0x1f && roh[1] === 0x8b
          ? await new Response(new Blob([roh]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
          : new TextDecoder().decode(roh);
        let heftName = name;
        try {
          const d = JSON.parse(text);
          const q = Array.isArray(d && d.notebooks) ? d.notebooks[0] : d;
          if (q && typeof q.name === 'string' && q.name.trim()) heftName = q.name.trim();
        } catch { /* kaputtes JSON meldet der Editor */ }
        return { kind: 'jrnl', name: heftName, text };
      }
      const istPdf = /\.pdf$/i.test(f.name);
      const dataUrl = (await alsDataUrl(f)).replace(/^data:[^;]*;/, istPdf
        ? 'data:application/pdf;'
        : 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;');
      return { kind: istPdf ? 'pdf' : 'docx', name, dataUrl };
    },
    save: async (d) => herunterladen('inkwells.jrnl', new Blob([JSON.stringify(d)], { type: 'application/json' })),
    saveBinary: async ({ defaultName, extension, data } = {}) => {
      if (!data) return { error: 'Keine Daten erhalten' };
      return herunterladen(defaultName || `inkwells.${extension || 'bin'}`, new Blob([data]));
    },
    exportPdf: async (html) => {
      // Der Browser macht das PDF selbst: Drucken → „Als PDF sichern“ (iPad: Teilen → Drucken)
      const f = document.createElement('iframe');
      // Neben dem Bildschirm, aber in echter Größe: ein leerer Rahmen kann leere Seiten drucken
      f.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
      const da = new Promise(ok => { f.onload = ok; });
      f.srcdoc = html;
      document.body.appendChild(f);
      await da;
      try { await f.contentDocument.fonts.ready; } catch { /* dann mit Ersatzschrift */ }
      f.contentWindow.focus();
      f.contentWindow.print();
      setTimeout(() => f.remove(), 60000);
      return null;   // ob und wohin gesichert wurde, sagt der Browser nicht – also keine Meldung
    },
    katexPrintCss: async () => { try { return await (await fetch('lib/katex.min.css')).text(); } catch { return ''; } },
    clipboardImage: async () => {
      try {
        for (const item of await navigator.clipboard.read()) {
          const typ = item.types.find(t => t.startsWith('image/'));
          if (typ) return await alsDataUrl(await item.getType(typ));
        }
      } catch { /* nicht erlaubt oder leer */ }
      return null;
    },

    /* ── Netz und außen ── */
    checkInternet: async () => {
      if (!navigator.onLine) return false;
      // HEAD: der Service Worker beantwortet nur GET, das hier geht also wirklich ans Netz
      try { return (await fetch('web/icon-180.png', { method: 'HEAD', cache: 'no-store' })).ok; }
      catch { return false; }
    },
    openExternal: async (url) => { window.open(url, '_blank', 'noopener'); },
    getAppVersion: async () => 'web',
    setSilentAuth: nichts,
    setSpellLanguage: nichts,
    notifyChat: async () => false,
    onChatNotificationClicked: nichts,

    /* ── Updates gibt es nicht: die Seite ist die neueste ── */
    checkForUpdates: async () => null, downloadUpdate: async () => null, toggleDownloadPause: async () => null,
    installAndRestart: async () => null, updateBlockiertPruefen: async () => false,
    onUpdateBlockiert: nichts, onUpdateAvailable: nichts, onUpdateNotAvailable: nichts,
    onUpdateDownloaded: nichts, onUpdateError: nichts, onDownloadProgress: nichts,

    /* ── Anmelden (kommt mit dem Cloud-Abgleich) ── */
    startOAuthServer: async () => null,
    onOAuthCallback: nichts,
    oauthTokenRequest: async () => ({ error: 'web' }),
    msTokenRequest: async () => ({ error: 'web' }),

    /* ── Öffnen von außen, Beenden ── */
    getPendingDeepLink: async () => null, getPendingShareLink: async () => null, getPendingFile: async () => null,
    onOpenShare: nichts, onOpenFile: nichts, onBeforeQuit: nichts,   // stattdessen: Sichern beim Wegwischen, unten
    confirmQuit: nichts, cancelQuit: nichts, holdQuit: nichts,

    /* ── Nur unter Windows ── */
    schoeneSchrift: { status: nichtDa, erkenne: nichtDa },
    formel: { status: nichtDa, einrichten: nichtDa, lies: nichtDa, beimFortschritt: () => nichts },
    handschrift: {
      status: async () => ({ ok: false, hatSchluessel: false, verschluesselt: false, ersatz: null }),
      schluessel: nichtDa, loeschen: nichtDa, tresorStatus: nichtDa, tresorEinrichten: nichtDa, tresorPacken: nichtDa,
      tresorOeffnen: nichtDa, tresorVergessen: nichtDa, teste: nichtDa, lies: nichtDa, kiPruefen: nichtDa, mathe: nichtDa,
      textLesen: async () => null, textSetzen: nichtDa, textLoeschen: nichtDa, textAlle: async () => ({}), textStaende: async () => ({})
    },
    /* Unterlagen neben dem Heft: kommt später */
    griffbereit: {
      liste: async () => ({ oben: 0, dateien: [] }), waehlen: async () => null, abgelegt: async () => null, uebernehmen: async () => ({ fehler: 'web' }),
      aendern: async () => ({ fehler: 'web' }), entfernen: async () => ({ fehler: 'web' }), ordnen: async () => ({ fehler: 'web' }),
      lesen: async () => null, pfadVon: () => ''
    }
  };

  /* ── Sichern, sobald die App in den Hintergrund geht ──
     Ein iPad meldet kein Beenden: man wischt die App weg. Bis zum Speichern vergehen sonst zwei Sekunden, bei
     durchgehendem Schreiben zwanzig (core/autoSave.js) – so viel ginge verloren. */
  function sichere() {
    try { if (typeof AutoSave !== 'undefined' && AutoSave.dirtyNotebooks.size) AutoSave.saveNow(); } catch (err) { console.error('[Web] Sichern:', err); }
    try { if (typeof flushNotebookView === 'function') flushNotebookView(); } catch { /* nur die Merkstelle */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sichere(); });
  window.addEventListener('pagehide', sichere);
})();
