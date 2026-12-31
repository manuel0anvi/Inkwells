/* ══════════════════════════════════════════════════════════════════════
   Dashboard: liest die Notizbücher aus der Cloud (Google Drive oder
   OneDrive, siehe js/providers.js) und stellt sie
   exakt so dar wie die Desktop-App.

   Die Render-Logik ist eine Portierung von:
     src/ui/homeGrid.js      -> renderNotebookCards()
     src/app.js              -> buildPageElement()   (appendPageDOM)
     src/canvas/drawing.js   -> redrawStrokes()/drawStroke()
     src/core/state.js       -> CFG / BG_STYLE
   ══════════════════════════════════════════════════════════════════════ */


/* ── Auth-Guard ───────────────────────────────────────────────────── */

let session = null;

/* Zurück zur Anmeldung. Wer schon einmal angemeldet war (gemerkte E-Mail),
   ist nicht "nicht angemeldet", sondern wurde abgemeldet – die Startseite
   sagt das dann auch, statt wortlos das Login-Fenster zu zeigen. */
function redirectToLogin() {
  /* Ist das Konto bekannt und nur das Token abgelaufen, bleibt man hier
     und verbindet mit einem Tipp wieder – siehe js/common.js,
     ANGEMELDET BLEIBT, WER SICH NICHT ABGEMELDET HAT. */
  if (typeof isInkwellsKnown === 'function' && isInkwellsKnown()) {
    zeigeWiederVerbinden();
    return;
  }
  const wasSignedIn = typeof getRememberedEmail === 'function' && !!getRememberedEmail();
  window.location.replace('../?login=true' + (wasSignedIn ? '&expired=1' : ''));
}

// Beim Öffnen erst eine stille Erneuerung versuchen, bevor zur
// Anmeldeseite geschickt wird – sonst landet man nach einer Stunde
// Pause grundlos wieder beim Login.
async function checkAuth() {
  session = await ensureFreshToken();
  if (!session) {
    redirectToLogin();
    return false;
  }
  return true;
}

async function requireSession() {
  session = await ensureFreshToken();
  if (!session) {
    redirectToLogin();
    return false;
  }
  return true;
}

/* ══════════════════════════════════════════════════════════════════════
   WIEDER VERBINDEN STATT ABMELDEN

   Ein Streifen am unteren Rand, solange das Token fehlt. Er steht über
   Übersicht UND geöffnetem Heft – ablaufen kann es mitten im Lesen. Die
   geteilten Dokumente laufen davon unberührt weiter: sie hängen an der
   Firebase-Anmeldung, und die erneuert sich selbst.
   ══════════════════════════════════════════════════════════════════════ */
function zeigeWiederVerbinden() {
  if (typeof bereiteKlickErneuerungVor === 'function') bereiteKlickErneuerungVor();
  let leiste = document.getElementById('wieder-verbinden');
  if (!leiste) {
    leiste = document.createElement('div');
    leiste.id = 'wieder-verbinden';
    leiste.style.cssText = 'position:fixed; left:50%; bottom:max(16px, env(safe-area-inset-bottom));'
      + 'transform:translateX(-50%); z-index:5000; width:min(560px, calc(100% - 32px));'
      + 'display:flex; gap:12px; align-items:center; padding:12px 14px; border-radius:10px;'
      + 'background:var(--sc); box-shadow:0 24px 50px -24px #000a, 0 0 0 1px var(--line);'
      + 'font-family:var(--f-t);';
    const text = document.createElement('span');
    text.className = 'wieder-verbinden-text';
    text.style.cssText = 'flex:1; font-size:15px; line-height:1.5; color:var(--text);';
    const knopf = document.createElement('button');
    knopf.className = 'btn-m';
    knopf.classList.add('warn');
    knopf.style.cssText = 'white-space:nowrap;';
    knopf.addEventListener('click', () => {
      knopf.disabled = true;
      // Direkt im Tipp – sonst blockiert Safari das Fenster
      erneuereMitKlick('dashboard/' + window.location.search).then(neu => {
        knopf.disabled = false;
        if (!neu) return;   // geht über die Anmeldeseite, kommt hierher zurück
        session = neu;
        leiste.remove();
        if (webappViewer.style.display !== 'block') showDashboard();
      });
    });
    leiste.append(text, knopf);
    document.body.appendChild(leiste);
  }
  leiste.querySelector('.wieder-verbinden-text').textContent =
    (t('dash_reconnect_text') || 'Die Verbindung ist abgelaufen.').replace('{provider}', getActiveProvider().label);
  leiste.querySelector('button').textContent = t('dash_reconnect_btn') || 'Wieder verbinden';

  // Die Übersicht wartet sonst ewig auf „Lade Notizbücher…“
  const grid = document.getElementById('dashboard-grid');
  if (grid && grid.textContent.trim() === (t('dash_loading') || 'Lade Notizbücher…')) grid.replaceChildren();
}

const webappDashboard = document.getElementById('webapp-dashboard');
const webappViewer = document.getElementById('webapp-viewer');
const viewerPages = document.getElementById('viewer-pages');
const viewerPageCountTop = document.getElementById('viewer-page-num-top');

if (typeof addLangChangeListener === 'function') {
  addLangChangeListener(() => {
    if (!session) return;
    if (dashTab === 'shared') renderSharedDocs();
    if (webappViewer.style.display === 'none') { showDashboard(); return; }
    // Ein offenes Heft bleibt offen; die Übersicht dahinter kommt beim Zurückgehen neu
    uebersichtVeraltet = true;
    if (!currentNotebook) return;   // lädt noch und zeichnet sich danach selbst in der neuen Sprache
    const y = window.scrollY;
    renderNotebook(currentNotebook);
    window.scrollTo({ top: y, behavior: 'instant' });
  });
}
let uebersichtVeraltet = false;


function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '–';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value.toFixed(value >= 100 || i === 0 ? 0 : value >= 10 ? 1 : 2)} ${units[i]}`;
}


/* ── Cloud-Zugriff ────────────────────────────────────────────────── */

/** Ruft die Cloud auf – anbieter-unabhängig, mit Token-Erneuerung. */
async function cloudFetch(url, extraHeaders) {
  // Läuft das Token bald ab, wird es vorher still erneuert (siehe common.js).
  let current = await ensureFreshToken();
  if (!current) throw new Error('SESSION_EXPIRED');

  let res = await fetch(url, {
    headers: { ...(extraHeaders || {}), Authorization: `Bearer ${current.accessToken}` }
  });

  // 401 trotz gültig geglaubtem Token: einmal erzwungen erneuern, dann aufgeben
  if (res.status === 401) {
    current = await ensureFreshToken(Infinity);
    if (current) {
      res = await fetch(url, {
        headers: { ...(extraHeaders || {}), Authorization: `Bearer ${current.accessToken}` }
      });
    }
  }

  if (res.status === 401) {
    // Nur das Token weg – das Konto bleibt bekannt, siehe zeigeWiederVerbinden
    expireInkwellsToken();
    throw new Error('SESSION_EXPIRED');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error?.message || body?.error_description || '';
    } catch (e) { /* nicht-JSON Antwort */ }
    throw new Error(`${getActiveProvider().label} Fehler ${res.status}${detail ? ': ' + detail : ''}`);
  }

  return res;
}

/** Wie cloudFetch, gibt aber direkt das ausgewertete JSON zurück. */
async function cloudJson(url) {
  const res = await cloudFetch(url);
  return res.json();
}

// Speicherbelegung des Kontos. Liefert null, wenn der Anbieter die
// Auskunft verweigert – dann wird die Anzeige einfach ausgeblendet.
async function loadCloudQuota() {
  try {
    return await getActiveProvider().getQuota(cloudJson);
  } catch (err) {
    if (err.message === 'SESSION_EXPIRED') throw err;
    console.warn('Speicherinfo nicht verfügbar:', err.message);
    return null;
  }
}

function renderStorageBar(quota, ownBytes) {
  const box = document.getElementById('storage-info');
  const text = document.getElementById('storage-text');
  const bar = document.getElementById('storage-bar');
  const track = document.getElementById('storage-track');
  const own = document.getElementById('storage-own');
  if (!box) return;

  box.style.display = 'block';
  own.textContent = `${t('dash_storage_own')}: ${formatBytes(ownBytes)}`;

  if (!quota || quota.usage == null) {
    text.textContent = t('dash_storage_unavailable');
    track.style.display = 'none';
    return;
  }

  track.style.display = 'block';

  if (quota.limit == null) {
    text.textContent = `${formatBytes(quota.usage)} ${t('dash_storage_unlimited')}`;
    bar.style.width = '0%';
    return;
  }

  const percent = Math.min(100, (quota.usage / quota.limit) * 100);
  text.textContent = `${formatBytes(quota.usage)} / ${formatBytes(quota.limit)} `
    + `· ${t('dash_storage_free')}: ${formatBytes(quota.free)}`;
  bar.style.width = `${percent}%`;
  // Salbei statt Blau (css/rund.css, „Was blau war“); voll wird Sand, übervoll Rot
  bar.style.background = percent > 90 ? 'var(--red)' : percent > 75 ? 'var(--c5)' : 'var(--c1)';
}

/* ══════════════════════════════════════════════════════════════════════
   DIE ÜBERSICHT STEHT, BEVOR DIE HEFTE DA SIND

   >>> Gemeldet: „die Dokumente laden eher lang – wahrscheinlich lädt es
   alle auf einmal" <<<
   Genau so war es, nur noch ungünstiger: jedes Heft wurde vollständig
   heruntergeladen, eines nach dem anderen, und erst danach erschien die
   erste Karte. Ein Heft voller Handschrift ist schnell mehrere Megabyte
   groß – bei ein paar Heften wartete man auf die Summe aller.

   Jetzt kommt zuerst nur die DATEILISTE, und aus ihr stehen die Karten
   sofort da. Die Inhalte laden danach im Hintergrund, drei zugleich, das
   zuletzt geänderte zuerst; jede Karte bekommt Farbe und Seitenzahl,
   sobald ihr Heft angekommen ist. Wer eine Karte antippt, wartet nur auf
   DIESES Heft – es wird sofort geholt, auch wenn es in der Reihe noch
   nicht dran war.
   ══════════════════════════════════════════════════════════════════════ */
const LADE_GLEICHZEITIG = 3;

/** Der Heftname aus der Dateiliste – ohne den Inhalt herunterzuladen. */
function nameAusDatei(file) {
  const base = String(file.name || '').replace(/\.(json|jrnl)$/i, '');
  const idx = base.lastIndexOf('__');
  return file.inkwellsName || (idx > 0 ? base.slice(0, idx) : base) || 'Untitled';
}

async function loadNotebookStubs() {
  const provider = getActiveProvider();
  const folders = await provider.findFolders(cloudJson);

  if (!folders.length) return { notebooks: [], folderFound: false, ownBytes: 0 };

  const notebooks = [];
  const seenIds = new Map();   // Heftkennung -> Eintrag in notebooks
  let ownBytes = 0;

  // Bewusst über ALLE gefundenen Ordner: falls durch den früheren Fehler
  // zwei "Inkwells"-Ordner existieren, werden trotzdem alle Hefte gefunden.
  // Doppelte IDs werden dabei übersprungen.
  for (const folderId of folders) {
    const files = await provider.listNotebookFiles(cloudJson, folderId);
    for (const file of files) {
      const id = file.inkwellsId || file.id;
      /* >>> Liegt ein Heft doppelt da, gilt die NEUESTE Datei <<<
         Bisher gewann, was zuerst gefunden wurde. Bei zwei Inkwells-Ordnern
         konnte das eine alte Fassung sein – samt alter Seitenreihenfolge. */
      const schonDa = seenIds.get(id);
      if (schonDa) {
        if (String(file.modifiedTime || '') <= String(schonDa.updatedAt || '')) continue;
        ownBytes -= (schonDa.__datei && schonDa.__datei.size) || 0;
        notebooks.splice(notebooks.indexOf(schonDa), 1);
      }
      ownBytes += file.size || 0;
      const seiten = parseInt(file.inkwellsPages, 10);
      const gemerkt = kartenMerkzettel()[file.id] || {};
      notebooks.push({
        id, name: nameAusDatei(file),
        // Von der App beim Hochladen mitgeschrieben (nur Google Drive),
        // sonst vom letzten Besuch gemerkt (kartenMerken)
        color: istFarbe(file.inkwellsColor) ? file.inkwellsColor : (istFarbe(gemerkt.c) ? gemerkt.c : ''),
        defaultBg: file.inkwellsBg || gemerkt.b || 'ruled',
        __seiten: Number.isFinite(seiten) ? seiten : (Number.isFinite(gemerkt.s) ? gemerkt.s : null),
        updatedAt: file.modifiedTime || '', __datei: file, __laden: null, __fertig: false
      });
      seenIds.set(id, notebooks.at(-1));
    }
  }

  // Das zuletzt Geänderte zuerst – OneDrive liefert keine Reihenfolge
  notebooks.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));

  /* Wurde in der App sortiert, gilt diese Reihenfolge – dieselbe wie dort
     (src/ui/homeGrid.js, DIE GEZOGENE REIHENFOLGE BLEIBT). Was darin
     nicht vorkommt, bleibt nach Datum dahinter. */
  let reihenfolge = null;
  for (const folderId of folders) {
    if (typeof provider.ladeReihenfolge !== 'function') break;
    reihenfolge = await provider.ladeReihenfolge(cloudJson, folderId);
    if (reihenfolge) break;
  }
  if (reihenfolge?.length) {
    const rang = new Map(reihenfolge.map((id, i) => [id, i]));
    const schluessel = new Map(notebooks.map((nb, i) =>
      [nb, rang.has(String(nb.id)) ? rang.get(String(nb.id)) : rang.size + i]));
    notebooks.sort((a, b) => schluessel.get(a) - schluessel.get(b));
  }
  return { notebooks, folderFound: true, ownBytes };
}

/* ══════════════════════════════════════════════════════════════════════
   DIE FARBE STEHT GANZ VORNE

   >>> Gemeldet: „die Farben kommen erst nach drei bis fünf Sekunden" <<<
   Die Farbe einer Karte kam erst mit dem ganzen Heft – mehrere Megabyte.
   Mitgeschrieben wird sie beim Hochladen zwar inzwischen (Google Drive,
   appProperties), aber nur für Hefte, die seither hochgeladen wurden,
   und OneDrive kennt so etwas nicht.

   In der Datei selbst steht sie aber ganz vorne: {"id":…,"name":…,
   "color":…,"defaultBg":…,"pages":[…]}. Für jede Karte ohne Farbe werden
   deshalb nur die ersten 2 KB geholt. Gesucht wird ausschliesslich VOR
   "pages" – dahinter trägt jeder Strich ebenfalls eine Farbe.

   Und gemerkt wird, was bekannt ist, im Browser: beim nächsten Besuch
   stehen Farbe, Papier und Seitenzahl, bevor irgendetwas geladen ist.
   ══════════════════════════════════════════════════════════════════════ */
const KARTEN_MERKER = 'inkwells_karten';
const istFarbe = v => /^#[0-9a-f]{3,8}$/i.test(String(v || ''));
let _merkzettel = null;

function kartenMerkzettel() {
  if (_merkzettel) return _merkzettel;
  try { _merkzettel = JSON.parse(localStorage.getItem(KARTEN_MERKER) || '{}') || {}; }
  catch (e) { _merkzettel = {}; }
  return _merkzettel;
}

function kartenMerken(fileId, werte) {
  if (!fileId) return;
  const zettel = kartenMerkzettel();
  zettel[fileId] = { ...(zettel[fileId] || {}), ...werte };
  try { localStorage.setItem(KARTEN_MERKER, JSON.stringify(zettel)); } catch (e) { /* voll oder gesperrt – egal */ }
}

/** Hängt die Stücke eines Datenstroms aneinander. */
function zusammen(stuecke) {
  const alles = new Uint8Array(stuecke.reduce((n, s) => n + s.length, 0));
  let at = 0;
  for (const s of stuecke) { alles.set(s, at); at += s.length; }
  return alles;
}

async function leseKopf(eintrag) {
  const res = await cloudFetch(getActiveProvider().downloadUrl(eintrag.__datei.id), { Range: 'bytes=0-2047' });
  // Hält sich der Anbieter nicht an Range, wird nach dem ersten Stück abgebrochen
  let anfang;
  if (res.body?.getReader) {
    const leser = res.body.getReader();
    const stuecke = [];
    let n = 0;
    while (n < 2048) {
      const { value, done } = await leser.read();
      if (done) break;
      stuecke.push(value);
      n += value.length;
    }
    try { await leser.cancel(); } catch (e) { /* schon zu */ }
    anfang = zusammen(stuecke);
  } else {
    anfang = new Uint8Array(await res.arrayBuffer());
  }
  anfang = anfang.subarray(0, 2048);
  // Eine .jrnl von Inkwells Rust trägt vorn einen Kopf, der ohne Entpacken lesbar ist (js/jrnl.js)
  if (Jrnl.istNeu(anfang)) {
    const k = Jrnl.kopf(anfang) || {};
    return { farbe: k.color, papier: k.defaultBg };
  }
  const text = new TextDecoder().decode(anfang);
  const vorn = text.split('"pages"')[0];
  const farbe = (vorn.match(/"color"\s*:\s*"(#[0-9a-fA-F]{3,8})"/) || [])[1];
  const papier = (vorn.match(/"defaultBg"\s*:\s*"([a-z]+)"/) || [])[1];
  return { farbe, papier };
}

/** Farbe und Papier aller Karten, die noch keine haben – sechs zugleich. */
function leseAlleKoepfe() {
  const reihe = allNotebooks.filter(n => !n.__fertig && !n.color && n.__datei);
  const arbeiter = async () => {
    while (reihe.length) {
      const eintrag = reihe.shift();
      if (eintrag.__fertig) continue;
      try {
        const { farbe, papier } = await leseKopf(eintrag);
        if (eintrag.__fertig || !istFarbe(farbe)) continue;
        eintrag.color = farbe;
        if (papier) eintrag.defaultBg = papier;
        kartenMerken(eintrag.__datei.id, { c: farbe, b: papier || undefined });
        const karte = kartenJeHeft.get(eintrag);
        if (karte) {
          const neu = baueKarte(eintrag);
          // Ausgetauscht, nicht neu: taucht nicht noch einmal auf (css/rund.css)
          neu.classList.add('getauscht', 'eingefaerbt');
          karte.replaceWith(neu);
          kartenJeHeft.set(eintrag, neu);
        }
      } catch (err) {
        if (err && err.message === 'SESSION_EXPIRED') return;
        /* Kein Beinbruch: dann kommt die Farbe eben mit dem Heft */
      }
    }
  };
  return Promise.all(Array.from({ length: 6 }, arbeiter));
}

/* ══════════════════════════════════════════════════════════════════════
   EIN HEFT KOMMT STÜCK FÜR STÜCK – UND NUR EINMAL

   >>> Gemeldet: „kann man die Hefte schneller laden – stückweise, je
   nachdem, welches man öffnet und auf welcher Seite man ist?" <<<
   Ein Heft ist in der Cloud EINE Datei; eine einzelne Seite daraus lässt
   sich nicht gezielt holen. Drei Dinge gehen trotzdem:

     · SEITEN, SOBALD SIE DA SIND. Die Seiten stehen in der Datei der
       Reihe nach. Der Download wird als Strom gelesen, und jede Seite
       erscheint, sobald ihre schließende Klammer angekommen ist – die
       ersten nach einem Bruchteil der Ladezeit (seitenZerleger).
     · NUR EINMAL. Was geladen wurde, bleibt im Browser (IndexedDB), je
       Konto und Datei. Geholt wird wieder, wenn sich Änderungsdatum oder
       Größe in der Cloud geändert haben. Beim Abmelden wird geleert.
     · VORRANG. Solange ein Heft offen ist, lädt der Hintergrund nichts
       Neues – die Leitung gehört dem Heft, das man ansieht.
   ══════════════════════════════════════════════════════════════════════ */
let _heftDb = null;

function heftDb() {
  if (!_heftDb) {
    _heftDb = new Promise((ok, fehler) => {
      if (typeof indexedDB === 'undefined') { fehler(new Error('KEIN_SPEICHER')); return; }
      const anfrage = indexedDB.open('inkwells-hefte', 1);
      anfrage.onupgradeneeded = () => anfrage.result.createObjectStore('hefte');
      anfrage.onsuccess = () => ok(anfrage.result);
      anfrage.onerror = () => fehler(anfrage.error);
    });
    _heftDb.catch(() => { _heftDb = null; });
  }
  return _heftDb;
}

async function speicherTat(modus, tun) {
  const db = await heftDb();
  return new Promise((ok, fehler) => {
    const tx = db.transaction('hefte', modus);
    const anfrage = tun(tx.objectStore('hefte'));
    tx.oncomplete = () => ok(anfrage ? anfrage.result : undefined);
    tx.onerror = () => fehler(tx.error);
    tx.onabort = () => fehler(tx.error);
  });
}

const speicherSchluessel = file => ((getInkwellsSession() || {}).email || '?') + '|' + file.id;
const speicherStand = file => String(file.modifiedTime || '') + '|' + (Number(file.size) || 0);

/** Text (JSON) oder Bytes (.jrnl von Inkwells Rust), wie es aus der Cloud kam. */
async function heftAusSpeicher(file) {
  try {
    const e = await speicherTat('readonly', st => st.get(speicherSchluessel(file)));
    return e && e.stand === speicherStand(file) ? (e.bytes || e.text) : null;
  } catch (err) { return null; }
}

function heftInSpeicher(file, inhalt) {
  const eintrag = typeof inhalt === 'string' ? { stand: speicherStand(file), text: inhalt } : { stand: speicherStand(file), bytes: inhalt };
  speicherTat('readwrite', st => st.put(eintrag, speicherSchluessel(file))).catch(() => {});
}

function heftSpeicherLeeren() {
  return speicherTat('readwrite', st => st.clear()).catch(() => {});
}

/**
 * Liest den Datenstrom eines Hefts und meldet jede Seite, sobald sie
 * vollständig angekommen ist. Zählt nur Klammern ausserhalb von
 * Zeichenketten; der Kopf des Hefts (Name, Farbe, Papier) steht vor
 * "pages" und kommt mit der ersten Seite mit.
 */
function seitenZerleger(beiSeite) {
  let s = '', i = 0, tiefe = 0, inText = false, escape = false;
  let heftTiefe = 0, heftAnfang = -1, stufe = 0;   // 0 Kopf, 1 Seiten, 2 fertig
  let seitenTiefe = 0, seitenAnfang = -1, nr = 0, kopf = {};

  function dazu(stueck) {
    s += stueck;
    for (; i < s.length && stufe < 2; i++) {
      const c = s[i];
      if (inText) {
        if (escape) escape = false;
        else if (c === '\\') escape = true;
        else if (c === '"') inText = false;
        continue;
      }
      if (c === '"') {
        if (stufe === 0 && heftTiefe && tiefe === heftTiefe && s.startsWith('"pages"', i)) {
          const rest = s.slice(i + 7, i + 40);
          const m = rest.match(/^\s*:\s*\[/);
          if (!m && /^\s*(:\s*)?$/.test(rest)) break;   // der Rest kommt mit dem nächsten Stück
          if (m) {
            try { kopf = JSON.parse(s.slice(heftAnfang, i) + '"pages":[]}'); } catch (e) { kopf = {}; }
            i += 7 + m[0].length - 1;                     // steht jetzt auf "["
            tiefe++;
            seitenTiefe = tiefe;
            stufe = 1;
            continue;
          }
        }
        inText = true;
        continue;
      }
      if (c === '{' || c === '[') {
        tiefe++;
        if (stufe === 0 && c === '{' && !heftTiefe) {
          // Ältere Dateien stecken das Heft in {"notebooks":[{…}]}
          heftTiefe = /^\{\s*"notebooks"/.test(s.slice(i, i + 20)) ? 3 : 1;
        }
        if (stufe === 0 && c === '{' && tiefe === heftTiefe && heftAnfang < 0) heftAnfang = i;
        if (stufe === 1 && c === '{' && tiefe === seitenTiefe + 1) seitenAnfang = i;
        continue;
      }
      if (c === '}' || c === ']') {
        if (stufe === 1 && c === '}' && tiefe === seitenTiefe + 1 && seitenAnfang >= 0) {
          let seite = null;
          try { seite = JSON.parse(s.slice(seitenAnfang, i + 1)); } catch (e) { /* dann eben am Ende */ }
          if (seite) beiSeite(kopf, seite, nr++);
          seitenAnfang = -1;
        }
        if (stufe === 1 && c === ']' && tiefe === seitenTiefe) stufe = 2;
        tiefe--;
      }
    }
  }
  return { dazu, text: () => s };
}

/** Das Heft als Objekt, wie JSON.parse es aus einer alten Datei macht. */
async function heftAusInhalt(inhalt, beiSeite) {
  if (typeof inhalt === 'string') return JSON.parse(inhalt);
  const v = await Jrnl.lesen(inhalt);
  if (beiSeite) {
    const heft = Array.isArray(v.notebooks) && v.notebooks.length ? v.notebooks[0] : v;
    const kopf = { ...heft, pages: [] };
    (heft.pages || []).forEach((seite, nr) => beiSeite(kopf, seite, nr));
  }
  return v;
}

/**
 * Ein Heft aus der Cloud: JSON (v2, Inkwells 1) kommt Seite für Seite an,
 * die .jrnl von Inkwells Rust ist ein Siebtel so groß und wird am Stück gelesen.
 */
async function ladeHeftDaten(file, beiSeite) {
  const gespeichert = await heftAusSpeicher(file);
  if (gespeichert) return heftAusInhalt(gespeichert, null);

  const res = await cloudFetch(getActiveProvider().downloadUrl(file.id));
  let inhalt, neu = false;
  if (beiSeite && res.body?.getReader) {
    const leser = res.body.getReader();
    let stuecke = [], zerleger = null, dekoder = null;
    for (;;) {
      const { value, done } = await leser.read();
      if (done) break;
      if (zerleger) { zerleger.dazu(dekoder.decode(value, { stream: true })); continue; }
      stuecke.push(value);
      if (neu || stuecke.reduce((n, s) => n + s.length, 0) < 4) continue;
      // Erst nach den ersten vier Bytes ist klar, welche Art Datei kommt
      const anfang = zusammen(stuecke);
      if (Jrnl.istNeu(anfang)) { neu = true; stuecke = [anfang]; continue; }
      zerleger = seitenZerleger(beiSeite);
      dekoder = new TextDecoder();
      zerleger.dazu(dekoder.decode(anfang, { stream: true }));
      stuecke = [];
    }
    if (zerleger) {
      zerleger.dazu(dekoder.decode());
      inhalt = zerleger.text();
    } else {
      inhalt = neu ? zusammen(stuecke) : new TextDecoder().decode(zusammen(stuecke));
    }
  } else {
    const b = new Uint8Array(await res.arrayBuffer());
    neu = Jrnl.istNeu(b);
    inhalt = neu ? b : new TextDecoder().decode(b);
  }
  heftInSpeicher(file, inhalt);
  return heftAusInhalt(inhalt, neu ? beiSeite : null);
}

/**
 * Den Inhalt eines Hefts holen – einmal, auch wenn mehrere danach fragen.
 *
 * Jeder Download meldet seine Seiten, auch der im Hintergrund: meist läuft
 * er schon, wenn jemand die Karte antippt. Was bis dahin angekommen ist,
 * steht in __angekommen, und wer öffnet, hängt sich über __seitenHoerer
 * ein (renderNotebook).
 */
function ladeHeft(eintrag) {
  if (eintrag.__fertig) return Promise.resolve(eintrag);
  if (!eintrag.__laden) {
    eintrag.__angekommen = [];
    const beiSeite = (kopf, seite, index) => {
      eintrag.__angekommen.push([kopf, seite, index]);
      if (eintrag.__seitenHoerer) eintrag.__seitenHoerer(kopf, seite, index);
    };
    eintrag.__laden = (async () => {
      const file = eintrag.__datei;
      const json = await ladeHeftDaten(file, beiSeite);
      eintrag.__angekommen = null;
      const notebook = normalizeNotebookRecord({ ...file, modifiedTime: file.modifiedTime, notebook_json: json });
      if (!notebook) throw new Error('NICHT_LESBAR');
      notebook.id = notebook.id || file.inkwellsId || file.id;
      // Schon vollständig aufbereitet – renderNotebook muss nicht noch einmal kopieren
      Object.defineProperty(notebook, '__fertig', { value: true });
      Object.defineProperty(notebook, '__dateiGroesse', { value: Number(file.size) || 0 });
      kartenMerken(file.id, {
        c: notebook.color, b: notebook.defaultBg, s: getNotebookPages(notebook).length,
        // Nur Kennung, Name und Farbe: genug für Knöpfe und Streifen beim nächsten Öffnen
        a: (notebook.sections || []).filter(s => s && s.id != null)
          .map(s => ({ id: s.id, name: s.name, color: s.color }))
      });
      heftAngekommen(eintrag, notebook);
      return notebook;
    })();
    eintrag.__laden.catch(err => {
      if (err && err.message === 'SESSION_EXPIRED') { redirectToLogin(); return; }
      console.warn('Notizbuch konnte nicht gelesen werden:', eintrag.__datei && eintrag.__datei.name, err);
      heftUnlesbar(eintrag);
    });
  }
  return eintrag.__laden;
}

/** Ein Heft ist da: an seine Stelle in der Liste, Karte auffrischen. */
function heftAngekommen(eintrag, notebook) {
  const i = allNotebooks.indexOf(eintrag);
  // Eine alte Datei ohne Kennung im Namen: erst ihr Inhalt verrät, ob es
  // das Heft schon gibt – früher wurde ohnehin erst nach dem Laden verglichen
  const doppelt = allNotebooks.some((n, k) => k !== i && n.__fertig && n.id === notebook.id);
  if (i >= 0) {
    if (doppelt) allNotebooks.splice(i, 1);
    else allNotebooks[i] = notebook;
  }
  const karte = kartenJeHeft.get(eintrag);
  kartenJeHeft.delete(eintrag);
  if (karte) {
    if (doppelt) karte.remove();
    else {
      const neu = baueKarte(notebook);
      neu.classList.add('getauscht');
      if (karte.classList.contains('ohne-farbe')) neu.classList.add('eingefaerbt');
      karte.replaceWith(neu);
      kartenJeHeft.set(notebook, neu);
    }
  }
  planeSucheNeu();

  /* Ein Link ?nb=<id> auf eine alte Datei ohne Kennung im Namen findet
     sein Heft erst jetzt – aber nur, wenn noch nichts anderes geöffnet
     wurde; wer schon selbst gewählt hat, wird nicht umgeleitet. */
  const gewuenscht = new URLSearchParams(window.location.search).get('nb');
  if (!doppelt && gewuenscht && gewuenscht === notebook.id && _oeffnenLauf === 0) renderNotebook(notebook);
}

function heftUnlesbar(eintrag) {
  const i = allNotebooks.indexOf(eintrag);
  if (i >= 0) allNotebooks.splice(i, 1);
  const karte = kartenJeHeft.get(eintrag);
  if (karte) karte.remove();
  kartenJeHeft.delete(eintrag);
}

let _ladeLauf = 0;

/** Alle noch fehlenden Inhalte im Hintergrund – höchstens drei zugleich. */
function ladeAlleImHintergrund() {
  const lauf = ++_ladeLauf;
  const reihe = allNotebooks.filter(n => !n.__fertig);
  const arbeiter = async () => {
    while (reihe.length && lauf === _ladeLauf) {
      // Solange ein Heft offen ist, gehört ihm die Leitung
      while (webappViewer.style.display !== 'none' && lauf === _ladeLauf) {
        await new Promise(r => setTimeout(r, 400));
      }
      const eintrag = reihe.shift();
      try { await ladeHeft(eintrag); } catch (err) { /* steht schon in ladeHeft */ }
    }
  };
  return Promise.all(Array.from({ length: LADE_GLEICHZEITIG }, arbeiter));
}

/* Die Suche läuft über das, was schon da ist. Kommt ein Heft nach, wird
   eine laufende Suche nachgezogen – gebremst, damit bei zehn ankommenden
   Heften nicht zehnmal hintereinander gesucht wird. */
let _sucheNeuUhr = 0;
function planeSucheNeu() {
  clearTimeout(_sucheNeuUhr);
  _sucheNeuUhr = setTimeout(() => {
    const input = document.getElementById('dash-search-input');
    if (isDashboardSearchActive() && input) renderSearchResults(runSearch(input.value));
  }, 250);
}

/* ── Übersicht ────────────────────────────────────────────────────── */

let allNotebooks = [];

async function showDashboard() {
  webappViewer.style.display = 'none';
  webappDashboard.style.display = 'block';

  const grid = document.getElementById('dashboard-grid');
  grid.innerHTML = `<p style="color:var(--text-muted)">${t('dash_loading') || 'Lade Notizbücher…'}</p>`;

  if (!await requireSession()) return;

  const driveLabel = document.getElementById('drive-connected-label');
  if (driveLabel) driveLabel.textContent = getActiveProvider().label;

  try {
    const { notebooks, folderFound, ownBytes } = await loadNotebookStubs();
    allNotebooks = notebooks;

    // Erst einmal die normale Übersicht herstellen. Die frühen Ausstiege
    // weiter unten (kein Ordner / keine Hefte) müssen sonst nicht wissen,
    // dass die Suche das Raster ausgeblendet haben könnte.
    renderSearchResults(null);

    // Der Speicherplatz kommt nebenher – auf ihn muss keine Karte warten
    loadCloudQuota().then(quota => renderStorageBar(quota, ownBytes)).catch(() => {});

    const now = new Date();
    const locale = lang === 'de' ? 'de-DE' : lang === 'it' ? 'it-IT' : 'en-GB';
    const datetimeStr = `${now.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' })} `
      + `${now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
    document.getElementById('last-sync-time').innerHTML =
      tf('dash_last_sync', { datetime: datetimeStr }) + ' &bull; ' + getActiveProvider().label;

    if (!folderFound) {
      grid.innerHTML = `<p style="color:var(--text-muted); padding:20px;">${
        (t('dash_cloud_empty') || 'Noch kein Inkwells-Ordner in {provider}. Melde dich in der App mit demselben Konto an und aktiviere die Cloud-Sicherung.').replace('{provider}', getActiveProvider().label)
      }</p>`;
      return;
    }

    if (!notebooks.length) {
      grid.innerHTML = `<p style="color:var(--text-muted)">${t('dash_empty') || 'Keine Notizbücher gefunden.'}</p>`;
      return;
    }

    renderNotebookCards(notebooks, grid);
    leseAlleKoepfe();
    ladeAlleImHintergrund();

    // Nach einem Neuladen (etwa Sprachwechsel) die laufende Suche mit den
    // frischen Heften wiederholen, statt veraltete Treffer stehen zu lassen.
    const searchInput = document.getElementById('dash-search-input');
    if (isDashboardSearchActive() && searchInput) {
      renderSearchResults(runSearch(searchInput.value));
    }

    openNotebookFromUrl();
  } catch (err) {
    if (err.message === 'SESSION_EXPIRED') {
      redirectToLogin();
      return;
    }
    grid.replaceChildren();
    const fehlerText = document.createElement('p');
    fehlerText.style.color = 'var(--red)';
    fehlerText.textContent = `${t('dash_err') || 'Fehler:'} ${err.message}`;
    grid.appendChild(fehlerText);
  }
}

/* Portierung von src/ui/homeGrid.js: renderHomeGrid() */
// Welche Karte zu welchem Eintrag gehört – ein ankommendes Heft ersetzt sie
const kartenJeHeft = new Map();

function renderNotebookCards(notebooks, grid) {
  grid.replaceChildren();
  kartenJeHeft.clear();
  for (const nb of notebooks) {
    const card = baueKarte(nb);
    kartenJeHeft.set(nb, card);
    grid.appendChild(card);
  }
}

/* Wie gross ist das Heft? Dieselbe Schreibweise wie auf der Karte in der
   App (src/ui/homeGrid.js): bis 1000 KB in KB, darüber in MB, ab 1000 MB
   in GB, 1 KB = 1024 Byte. Dort erscheint sie beim Überfahren, hier steht
   sie immer – auf dem Handy gibt es kein Überfahren. */
function formatHeftGroesse(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const sprache = typeof lang === 'string' ? lang : 'de';
  const zahl = (v, stellen) => v.toLocaleString(sprache, { maximumFractionDigits: stellen });
  const kb = bytes / 1024;
  if (kb < 1000) return zahl(Math.max(1, Math.round(kb)), 0) + ' KB';
  const mb = kb / 1024;
  if (mb < 1000) return zahl(mb, 1) + ' MB';
  return zahl(mb / 1024, 2) + ' GB';
}

function baueKarte(nb) {
  const laedt = !nb.__fertig;
  const pageCount = laedt ? (nb.__seiten || 0) : getNotebookPages(nb).length;
  const pageLabel = pageCount !== 1 ? (t('pages') || 'Seiten') : (t('page') || 'Seite');
  // Ohne bekannte Farbe grau: ein Blau für alle sah aus wie kaputt
  const ohneFarbe = laedt && !nb.color;
  const farbe = ohneFarbe ? '#c3c8c4' : nb.color || '#7d9cb8';

  const card = document.createElement('div');
  card.className = 'nb-card' + (laedt ? ' nb-card-laedt' : '') + (ohneFarbe ? ' ohne-farbe' : '');
  card.style.setProperty('--nb-color', farbe);

  const spine = document.createElement('div');
  spine.className = 'nb-card-spine';
  spine.style.background = farbe;

  const body = document.createElement('div');
  body.className = 'nb-card-body';

  const name = document.createElement('div');
  name.className = 'nb-card-name';
  name.textContent = nb.name;

  const bgPreview = document.createElement('div');
  bgPreview.className = 'nb-card-bg';
  bgPreview.style.cssText = BG_STYLE[nb.defaultBg] || BG_STYLE.ruled;

  const meta = document.createElement('div');
  meta.className = 'nb-card-meta';
  // Solange der Inhalt unterwegs ist, gibt es noch keine Seitenzahl
  const seitenText = (laedt && nb.__seiten == null) ? '' : pageCount + ' ' + pageLabel;
  // Die Grösse steht in der Dateiliste – sie ist da, bevor das Heft geladen ist
  const groesse = formatHeftGroesse(nb.__datei ? nb.__datei.size : nb.__dateiGroesse);
  meta.textContent = [seitenText, groesse].filter(Boolean).join(' · ');

  body.append(name, bgPreview, meta);
  card.append(spine, body);

  card.addEventListener('click', () => renderNotebook(nb));
  return card;
}

/* ══════════════════════════════════════════════════════════════════════
   VOLLTEXTSUCHE ÜBER ALLE HEFTE

   Portierung von src/ui/search.js. Gleiches Verhalten wie in der App:
   gesucht wird in Heftnamen, Abschnittsnamen und im Text aller Seiten,
   ein Klick auf einen Treffer öffnet das Heft an der richtigen Stelle.

   Gesucht wird ausschließlich im Browser – die Hefte liegen nach dem
   Laden ohnehin schon vollständig in allNotebooks. Es geht also keine
   einzige zusätzliche Anfrage an Drive bzw. OneDrive.
   ══════════════════════════════════════════════════════════════════════ */

const SEARCH_MAX_RESULTS = 60;
let searchDebounceTimer = null;

// Seitentext ist HTML (contenteditable). Für die Suche wird daraus
// Fließtext gemacht – Blockenden werden zu Leerzeichen, damit nicht
// "ZeileEins" und "ZeileZwei" zu einem Wort verschmelzen.
function searchPlainTextOf(page) {
  return (page.textContent || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

// Textausschnitt um den Treffer herum, damit man ihn im Zusammenhang sieht
function searchMakeSnippet(text, query) {
  const idx = text.toLowerCase().indexOf(query);
  if (idx === -1) return text.slice(0, 120);

  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + query.length + 60);
  return (start > 0 ? '… ' : '') + text.slice(start, end) + (end < text.length ? ' …' : '');
}

function searchEscape(value) {
  const div = document.createElement('div');
  div.textContent = value ?? '';
  return div.innerHTML;
}

function searchHighlight(snippet, query) {
  const idx = snippet.toLowerCase().indexOf(query);
  if (idx === -1) return searchEscape(snippet);

  return searchEscape(snippet.slice(0, idx))
    + '<mark>' + searchEscape(snippet.slice(idx, idx + query.length)) + '</mark>'
    + searchEscape(snippet.slice(idx + query.length));
}

/** Abschnitt, in dem eine Seite liegt – kennt beide Ablageformen. */
function searchSectionOf(notebook, page) {
  const sections = Array.isArray(notebook.sections) ? notebook.sections : [];

  // Seit Abschnitte Etiketten sind, steht die Zugehoerigkeit an der Seite
  if (page.secId) {
    return sections.find(sec => String(sec.id) === String(page.secId)) || null;
  }

  return sections.find(sec =>
    (Array.isArray(sec.pgIds) && sec.pgIds.includes(page.id))
    || (Array.isArray(sec.pages) && sec.pages.some(p => p && p.id === page.id))
  ) || null;
}

function runSearch(rawQuery) {
  const query = rawQuery.trim().toLowerCase();
  if (query.length < 2) return null;

  const hits = [];

  for (const nb of allNotebooks) {
    if (nb.name?.toLowerCase().includes(query)) {
      hits.push({ kind: 'notebook', nb, label: nb.name });
    }

    const sections = Array.isArray(nb.sections) ? nb.sections : [];
    for (const sec of sections) {
      if (sec.name?.toLowerCase().includes(query)) {
        hits.push({ kind: 'section', nb, sec, label: sec.name });
      }
    }

    // Dieselbe Reihenfolge wie im Betrachter, damit die angezeigte
    // Seitenzahl zu der in der Kopfzeile der Seite passt.
    const pages = getNotebookPages(nb);
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      const text = searchPlainTextOf(page);
      if (!text || !text.toLowerCase().includes(query)) continue;

      hits.push({
        kind: 'page',
        nb,
        sec: searchSectionOf(nb, page),
        page,
        pageNo: i + 1,
        snippet: searchMakeSnippet(text, query)
      });

      if (hits.length >= SEARCH_MAX_RESULTS) break;
    }

    if (hits.length >= SEARCH_MAX_RESULTS) break;
  }

  return { query, hits };
}

function renderSearchResults(result) {
  const grid = document.getElementById('dashboard-grid');
  const results = document.getElementById('dashboard-search-results');
  if (!grid || !results) return;

  // Keine Suche aktiv: zurück zur normalen Übersicht
  if (!result) {
    results.style.display = 'none';
    results.replaceChildren();
    grid.style.display = '';
    return;
  }

  grid.style.display = 'none';
  results.style.display = 'block';
  results.replaceChildren();

  if (!result.hits.length) {
    const empty = document.createElement('p');
    empty.className = 'search-empty';
    empty.textContent = tf('dash_search_none', { q: result.query });
    results.appendChild(empty);
    return;
  }

  const head = document.createElement('div');
  head.className = 'search-count';
  head.textContent = result.hits.length >= SEARCH_MAX_RESULTS
    ? tf('dash_search_many', { n: SEARCH_MAX_RESULTS })
    : tf('dash_search_results', { n: result.hits.length });
  results.appendChild(head);

  for (const hit of result.hits) {
    const row = document.createElement('button');
    row.className = 'search-hit';
    row.type = 'button';

    const dot = document.createElement('span');
    dot.className = 'search-hit-dot';
    dot.style.background = hit.nb.color || 'var(--gold)';
    row.appendChild(dot);

    const body = document.createElement('span');
    body.className = 'search-hit-body';

    const title = document.createElement('span');
    title.className = 'search-hit-title';

    if (hit.kind === 'page') {
      title.textContent = `${hit.nb.name} · ${hit.sec ? hit.sec.name + ' · ' : ''}${t('page')} ${hit.pageNo}`;
      const snip = document.createElement('span');
      snip.className = 'search-hit-snippet';
      snip.innerHTML = searchHighlight(hit.snippet, result.query);
      body.append(title, snip);
    } else {
      title.textContent = hit.label;
      const kind = document.createElement('span');
      kind.className = 'search-hit-snippet';
      kind.textContent = hit.kind === 'notebook'
        ? t('dash_search_kind_notebook')
        : `${t('dash_search_kind_section')} · ${hit.nb.name}`;
      body.append(title, kind);
    }

    row.appendChild(body);
    row.addEventListener('click', () => openSearchHit(hit));
    results.appendChild(row);
  }
}

/** Öffnet das Heft und springt bei Seitentreffern zur Fundstelle. */
function openSearchHit(hit) {
  renderNotebook(hit.nb);

  if (hit.kind !== 'page' || !hit.page) return;

  // Erst nach dem Zeichnen scrollen – rescaleAllPages() läuft in einem
  // requestAnimationFrame, vorher stimmen die Höhen noch nicht.
  requestAnimationFrame(() => {
    setTimeout(() => {
      const pageEl = viewerPages.querySelector(`[data-pgid="${cssEscape(hit.page.id)}"]`);
      const target = pageEl ? (pageEl.closest('.j-page-scaler') || pageEl) : null;
      if (!target) return;

      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.classList.add('search-target');
      setTimeout(() => target.classList.remove('search-target'), 1800);
    }, 120);
  });
}

// Seiten-IDs stammen aus fremden Dateien und dürfen nicht ungeprüft in
// einen Selektor wandern. CSS.escape gibt es überall dort, wo diese Seite
// läuft; der Rückfall ist nur die Vorsicht für sehr alte Browser.
function cssEscape(value) {
  const text = String(value ?? '');
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(text);
  return text.replace(/["\\\]\[]/g, '\\$&');
}

function resetDashboardSearch() {
  const input = document.getElementById('dash-search-input');
  const clearBtn = document.getElementById('dash-search-clear');
  if (input) input.value = '';
  if (clearBtn) clearBtn.style.display = 'none';
  renderSearchResults(null);
}

function isDashboardSearchActive() {
  const input = document.getElementById('dash-search-input');
  return !!(input && input.value.trim().length >= 2);
}

function initDashboardSearch() {
  const input = document.getElementById('dash-search-input');
  const clearBtn = document.getElementById('dash-search-clear');
  if (!input || !clearBtn) return;

  input.addEventListener('input', () => {
    clearBtn.style.display = input.value ? 'block' : 'none';
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => renderSearchResults(runSearch(input.value)), 150);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      resetDashboardSearch();
      input.blur();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = document.querySelector('#dashboard-search-results .search-hit');
      if (first) first.click();
    }
  });

  clearBtn.addEventListener('click', () => { resetDashboardSearch(); input.focus(); });

  // Strg+F / Cmd+F springt ins Suchfeld – wie in der App
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      if (webappDashboard.style.display === 'none') return;   // im Betrachter die Browsersuche lassen
      e.preventDefault();
      input.focus();
      input.select();
    }
  });
}

/* ── Seitenansicht ────────────────────────────────────────────────── */

let currentNotebook = null;


/* Hochgezählt bei jedem Öffnen: kommt ein Heft an, nachdem inzwischen
   ein anderes geöffnet oder die Übersicht wieder gezeigt wurde, wird es
   nicht mehr hingestellt. */
let _oeffnenLauf = 0;

function renderNotebook(nb, opt = {}) {
  const lauf = opt.lauf || ++_oeffnenLauf;
  if (nb?.__datei && !nb.__fertig) {
    zeigeHeftLaedt(nb);
    /* Die Seiten, die schon angekommen sind, stehen sofort da – im Heft,
       das dabei Seite für Seite entsteht (seitenZerleger). */
    let entstehend = null;
    const beiSeite = (kopf, seite, index) => {
      if (lauf !== _oeffnenLauf || webappViewer.style.display === 'none') return;
      if (!entstehend) {
        entstehend = { ...kopf, pages: [] };
        entstehend.name = entstehend.name || nb.name;
        entstehend.color = entstehend.color || nb.color || '#7d9cb8';
        entstehend.defaultBg = entstehend.defaultBg || nb.defaultBg || 'ruled';
        /* Die Abschnitte stehen in der Datei HINTER den Seiten und kämen
           erst mit dem ganzen Heft. Bis dahin gelten die vom letzten Besuch
           (kartenMerken) – Knöpfe und Farbstreifen stehen so gleich da.
           Hat sich seither etwas geändert, richtet es das fertige Heft. */
        if (!Array.isArray(entstehend.sections) || !entstehend.sections.length) {
          const gemerkt = (kartenMerkzettel()[nb.__datei.id] || {}).a;
          if (Array.isArray(gemerkt)) entstehend.sections = gemerkt;
        }
        viewerPages.replaceChildren();
        pageScalers.length = 0;
        renderPagesLazy(entstehend, [], viewerPages);
      }
      entstehend.pages.push(seite);
      seiteAnhaengen(entstehend, seite, index, viewerPages);
      viewerPageCountTop.textContent = (index + 1) + ' …';
      // Einmal je Bild statt je Seite – es kommen oft Dutzende auf einmal
      if (entstehend.sections && !abschnitteGeplant) {
        abschnitteGeplant = true;
        requestAnimationFrame(() => {
          abschnitteGeplant = false;
          if (lauf !== _oeffnenLauf || nb.__seitenHoerer !== beiSeite) return;   // schon fertig geladen
          zeigeAbschnitte(entstehend, entstehend.pages, document.getElementById('viewer-abschnitte'));
        });
      }
    };
    let abschnitteGeplant = false;
    nb.__seitenHoerer = beiSeite;
    const laden = ladeHeft(nb);
    // Was der Hintergrund schon geholt hat, steht sofort da
    for (const [kopf, seite, index] of (nb.__angekommen || [])) beiSeite(kopf, seite, index);
    laden.then(fertig => {
      nb.__seitenHoerer = null;
      if (lauf !== _oeffnenLauf || webappViewer.style.display === 'none') return;
      renderNotebook(fertig, { lauf, behalteSeiten: !!entstehend });
    }).catch(() => {
      if (lauf !== _oeffnenLauf) return;
      viewerPages.replaceChildren();
      const hinweis = document.createElement('p');
      hinweis.style.cssText = 'color:var(--red);text-align:center;padding:40px 16px;';
      hinweis.textContent = t('dash_err') || 'Fehler:';
      viewerPages.appendChild(hinweis);
    });
    return;
  }

  // Aus der Übersicht kommt es schon aufbereitet – eine zweite tiefe Kopie
  // eines mehrere Megabyte großen Hefts wäre nur Wartezeit
  const notebook = (nb?.__fertig) ? nb : normalizeNotebookRecord(nb);
  if (!notebook) return;

  currentNotebook = notebook;
  webappDashboard.style.display = 'none';
  webappViewer.style.display = 'block';
  // Wer schon in den angekommenen Seiten liest, bleibt, wo er ist
  if (!opt.behalteSeiten) window.scrollTo({ top: 0, behavior: 'instant' });   // ohne Gleiten – sonst baut es unterwegs jede Seite

  /* Freigeben darf nur der Besitzer – bei einem fremden Heft ist der Knopf
     also nicht bloß wirkungslos, sondern irreführend. Die Zeile steht hier
     und nicht bei openSharedDoc(), weil der Betrachter auch für eigene
     Hefte wieder geöffnet wird und der Knopf dann zurückkommen muss. */
  const shareBtn = document.getElementById('viewer-share');
  if (shareBtn) shareBtn.style.display = notebook.origin === 'shared' ? 'none' : '';

  // Aus demselben Grund: „In der App öffnen" gehört zum fremden Heft und
  // zeigte sonst beim nächsten eigenen noch auf das vorige.
  if (notebook.origin !== 'shared') document.getElementById('viewer-open-app')?.remove();

  const viewerTitle = document.getElementById('viewer-title');
  viewerTitle.textContent = notebook.name || 'Untitled';
  webappViewer.style.setProperty('--heft', notebook.color || 'var(--g2)');

  // Adresszeile mitführen, damit der Teilen-Link zum offenen Heft passt
  // Ein gewählter Abschnitt bleibt in der Adresse stehen (js/viewer.js, zeigeAbschnitte)
  const sec = new URLSearchParams(window.location.search).get('sec');
  const shareUrl = `${window.location.pathname}?nb=${encodeURIComponent(notebook.id)}`
    + (sec ? `&sec=${encodeURIComponent(sec)}` : '');
  history.replaceState({}, document.title, shareUrl);

  const pages = getNotebookPages(notebook);
  const pageLabel = pages.length === 1 ? (t('page') || 'Seite') : (t('pages') || 'Seiten');
  viewerPageCountTop.textContent = `${pages.length} ${pageLabel}`;

  // Die Seiten stehen schon da, während es lud – sie bleiben, wenn sie passen
  if (opt.behalteSeiten && typeof seitenUebernehmen === 'function' && seitenUebernehmen(notebook, pages)) {
    zeigeAbschnitteImBetrachter(notebook, pages);
    return;
  }

  viewerPages.replaceChildren();
  pageScalers.length = 0;
  zeigeAbschnitteImBetrachter(notebook, []);

  if (!pages.length) {
    const empty = document.createElement('div');
    empty.style.cssText = 'max-width:960px;width:100%;margin:0 auto;padding:36px 24px;border-radius:18px;'
      + 'background:var(--sc);color:var(--muted);text-align:center;font-family:var(--f-t);';
    empty.textContent = lang === 'en' ? 'This notebook has no pages.'
      : lang === 'it' ? 'Questo quaderno non ha pagine.'
      : 'Dieses Notizbuch hat keine Seiten.';
    viewerPages.appendChild(empty);
    return;
  }

  // Die ersten Seiten sofort, der Rest beim Hinscrollen (js/viewer.js)
  renderPagesLazy(notebook, pages, viewerPages);
  zeigeAbschnitteImBetrachter(notebook, pages);
}

/** Die Abschnitte über den Seiten, samt Zähler oben rechts (js/viewer.js). */
function zeigeAbschnitteImBetrachter(notebook, pages) {
  zeigeAbschnitte(notebook, pages, document.getElementById('viewer-abschnitte'), (sichtbar, gesamt) => {
    if (!gesamt) return;
    viewerPageCountTop.textContent = sichtbar === gesamt
      ? `${gesamt} ${gesamt === 1 ? (t('page') || 'Seite') : (t('pages') || 'Seiten')}`
      : tf('view_pages_of', { n: sichtbar, total: gesamt });
  });
}

/** Der Betrachter steht schon da, das Heft ist noch unterwegs. */
function zeigeHeftLaedt(nb) {
  currentNotebook = null;
  webappDashboard.style.display = 'none';
  webappViewer.style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'instant' });   // ohne Gleiten – sonst baut es unterwegs jede Seite
  const viewerTitle = document.getElementById('viewer-title');
  viewerTitle.textContent = nb.name || 'Untitled';
  webappViewer.style.setProperty('--heft', nb.color || 'var(--g2)');
  viewerPageCountTop.textContent = '';
  // Die Abschnitte des vorigen Hefts gehören nicht über dieses
  zeigeAbschnitte({ sections: [] }, [], document.getElementById('viewer-abschnitte'));
  viewerPages.replaceChildren();
  pageScalers.length = 0;
  const hinweis = document.createElement('p');
  hinweis.style.cssText = 'color:var(--text-muted);text-align:center;padding:40px 16px;font-family:"Jost",sans-serif;';
  setzeText(hinweis, 'dash_loading_nb');
  viewerPages.appendChild(hinweis);
}

/* ── Bedienelemente ───────────────────────────────────────────────── */

document.getElementById('viewer-back').addEventListener('click', () => {
  // Ein Heft, das noch ankommt, soll danach nicht mehr aufgehen
  _oeffnenLauf++;
  webappViewer.style.display = 'none';
  webappDashboard.style.display = 'block';
  history.replaceState({}, document.title, window.location.pathname);
  if (uebersichtVeraltet) { uebersichtVeraltet = false; showDashboard(); }
});

/* ── Export ───────────────────────────────────────────────────────────
   Format und Seitenumfang wählt js/export-ui.js; der PDF-Weg läuft
   weiterhin über den Druckdialog des Browsers (die Seiten liegen bereits
   exakt im A4-Verhältnis vor), der Word-Weg über js/docx.js.
   ─────────────────────────────────────────────────────────────────── */

document.getElementById('viewer-pdf').addEventListener('click', () => {
  if (currentNotebook) InkwellsExport.open(currentNotebook);
});

/* ── Heft freigeben ───────────────────────────────────────────────────
   Der frühere Knopf kopierte nur "?nb=<id>" – ein Link, der ohne
   Anmeldung ins Leere lief und beim Empfänger nur funktionierte, wenn er
   ohnehin Zugriff auf die Drive-Datei hatte. Jetzt wird eine echte
   Lesekopie in Firestore veröffentlicht (js/share.js), die jeder mit dem
   Link ohne Konto ansehen kann.
   ─────────────────────────────────────────────────────────────────── */

// Merkt sich je Heft die zuletzt erzeugte Freigabe, damit „aktualisieren"
// und „aufheben" nach einem Seitenwechsel weiter funktionieren.
//   neu :  { [nbId]: { docId, linkId, url, linkMode } }
//   alt :  { [nbId]: { shareId, url, mode } }   – eingefrorene Lesekopie
const SHARE_STORE_KEY = 'inkwells_shares';

function loadShareRegistry() {
  try { return JSON.parse(localStorage.getItem(SHARE_STORE_KEY)) || {}; }
  catch (e) { return {}; }
}

function rememberShare(notebookId, entry) {
  const all = loadShareRegistry();
  if (entry) all[notebookId] = { ...(all[notebookId] || {}), ...entry };
  else delete all[notebookId];
  try { localStorage.setItem(SHARE_STORE_KEY, JSON.stringify(all)); } catch (e) {}
}

function forgetShare(notebookId, keys) {
  const all = loadShareRegistry();
  if (!all[notebookId]) return;
  for (const key of keys) delete all[notebookId][key];
  if (!Object.keys(all[notebookId]).length) delete all[notebookId];
  try { localStorage.setItem(SHARE_STORE_KEY, JSON.stringify(all)); } catch (e) {}
}

function shareFor(notebookId) {
  return loadShareRegistry()[notebookId] || null;
}

function whenShareReady() {
  if (window.InkwellsShare) return Promise.resolve(window.InkwellsShare);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SHARE_OFFLINE')), 15000);
    document.addEventListener('inkwells-share-ready', () => {
      clearTimeout(timer);
      if (window.InkwellsShare) resolve(window.InkwellsShare); else reject(new Error('SHARE_OFFLINE'));
    }, { once: true });
  });
}

function describeShareError(err) {
  const msg = err?.message || '';
  if (msg === 'SHARE_NOT_OWNED') return t('share_not_owned');
  if (msg === 'SHARE_OFFLINE') return t('share_offline');
  if (msg === 'NEEDS_ACCOUNT') return t('share_needs_account');
  if (msg === 'BAD_EMAIL') return t('share_bad_email');
  if (msg === 'OWN_EMAIL') return t('share_own_email');
  if (msg === 'SHARE_NOT_FOUND') return t('shared_gone');
  return tf('share_failed', { msg: msg || 'unbekannt' });
}

// Der zuletzt gelesene Kopf des offenen Dokuments
let shareHead = null;

function shareEl(id) { return document.getElementById(id); }

/* ── Link-Zeile: Schalter + Rolle ⇄ linkMode ────────────────────────
   In Firestore ist es EIN Wert ('off' | 'view' | 'comment' | 'edit'), in der
   Oberfläche sind es zwei Bedienelemente. Hier die Übersetzung.
   ─────────────────────────────────────────────────────────────────── */

/* Lesen, kommentieren (lesen und Kommentare, Text bleibt) oder bearbeiten.
   Was keiner davon ist, wird zum vorsichtigsten. */
const ROLLEN = ['view', 'comment', 'edit'];
function rolleAusWahl(wert) { return ROLLEN.includes(wert) ? wert : 'view'; }
function rollenName(rolle) {
  return rolle === 'edit' ? t('role_edit') : rolle === 'comment' ? t('role_comment') : t('role_view');
}

function selectedLinkMode() {
  if (!shareEl('share-dlg-link-on')?.checked) return 'off';
  return rolleAusWahl(shareEl('share-dlg-link-role')?.value);
}

function showLinkMode(mode) {
  const on = ROLLEN.includes(mode);
  const toggle = shareEl('share-dlg-link-on');
  const role = shareEl('share-dlg-link-role');
  if (toggle) toggle.checked = on;
  if (role) {
    // Beim Ausschalten die zuletzt gewählte Rolle stehen lassen: wer
    // versehentlich abschaltet, findet beim Einschalten alles vor.
    if (on) role.value = mode;
    role.disabled = !on;
  }
}

/* Solange in Firestore geschrieben wird, keine zweite Änderung annehmen.
   Ohne diese Bremse konnten sich zwei Schreibvorgänge überholen, und am
   Ende stand die ältere Rolle im Dokument. */
/* >>> Und man sieht, dass etwas läuft <<<
   Gemeldet: „beim Aufheben, beim Entfernen einer Person und beim
   Einschalten soll das Fenster zeigen, dass es lädt". Solange ein Schritt
   läuft, dreht sich ein Kreisel vor der Statuszeile und „Freigabe
   aufheben" ist gesperrt. Gezählt, weil sich Schritte überlappen können
   (Gegenstück: src/ui/share.js, MAN SIEHT, DASS ETWAS LÄUFT). */
let _shareLaeuft = 0;

function setShareBusy(busy) {
  _shareLaeuft = Math.max(0, _shareLaeuft + (busy ? 1 : -1));
  const an = _shareLaeuft > 0;
  for (const id of ['share-dlg-link-section', 'share-dlg-people-section']) {
    shareEl(id)?.classList.toggle('busy', an);
  }
  shareEl('share-dlg-status')?.classList.toggle('share-laedt', an);
  const aufheben = shareEl('share-dlg-revoke');
  if (aufheben) aufheben.disabled = an;
}

function shareStatus(text) {
  const el = shareEl('share-dlg-status');
  if (el && text) el.textContent = text;
}

/* Ohne Verbindung geht weder das Freigeben (jeder Schritt schreibt nach
   Firestore) noch die Liste der geteilten Dokumente (die liegen nur dort).
   Gegenstück in der App: src/ui/sharedDocs.js – dort wird zusätzlich
   CloudSync gefragt, das wirklich nachsieht; hier gibt es nur den Browser. */
function shareIsOffline() {
  return navigator.onLine === false;
}

async function openShareDialog() {
  if (!currentNotebook) return;

  /* >>> Ein fremdes Dokument gibt man nicht selbst weiter <<<
     Der Betrachter zeigt eigene und freigegebene Hefte im selben Fenster,
     und currentNotebook merkt sich beides. Ohne diese Frage stand der
     Knopf „Freigeben" also auch über einem Heft, das einem gar nicht
     gehört. Gegenstück in src/ui/share.js (openShareDialog). */
  if (currentNotebook.origin === 'shared') return;

  shareHead = null;
  const overlay = shareEl('share-overlay');
  const entry = shareFor(currentNotebook.id);

  shareEl('share-dlg-title').textContent = t('share_title');
  shareEl('share-dlg-intro').textContent = t('share_intro');
  shareEl('share-dlg-warning').textContent = t('share_warning');
  shareEl('share-dlg-status').textContent = '';
  shareEl('share-dlg-people').replaceChildren();
  shareEl('share-dlg-link-row').style.display = 'none';
  shareEl('share-dlg-link').value = '';
  shareEl('share-dlg-revoke').style.display = 'none';
  setShareBusy(false);
  showLinkMode(entry?.linkMode || 'off');

  if (!overlay.open) overlay.showModal();

  // Ohne Netz sofort Bescheid geben, statt in eine Zeitgrenze zu laufen
  const needs = shareEl('share-dlg-needs-account');
  removeMicrosoftLinkButton(needs);
  if (shareIsOffline()) {
    needs.textContent = t('share_offline');
    needs.style.display = 'block';
    shareEl('share-dlg-link-section').style.display = 'none';
    shareEl('share-dlg-people-section').style.display = 'none';
    return;
  }

  // Ohne echte Firebase-Kennung geht nichts davon.
  const me = await inkwellsIdentityReady();
  needs.textContent = t('share_needs_account');
  needs.style.display = me ? 'none' : 'block';
  shareEl('share-dlg-link-section').style.display = me ? '' : 'none';
  shareEl('share-dlg-people-section').style.display = me ? '' : 'none';
  if (!me) {
    /* Steht der Knopf wirklich da, ist „melde dich an" die falsche
       Auskunft – angemeldet ist man ja, es fehlt nur der zweite Schritt. */
    if (renderMicrosoftLinkButton(needs, () => openShareDialog())) {
      needs.textContent = t('share_microsoft_step');
    }
    renderGoogleLinkButton(needs);
    return;
  }

  if (entry?.docId) { await loadShareHead(entry.docId); return; }

  /* >>> Kein Merkzettel heißt nicht „nicht freigegeben" <<<
     Der Merkzettel steht im localStorage dieses Browsers. Wurde das Heft
     aus der App oder aus einem anderen Browser freigegeben, gibt es hier
     keinen – und das Fenster stand auf „noch nicht freigegeben", obwohl
     die Freigabe längst lief. Deshalb zur Sicherheit in Firestore
     nachsehen und den Merkzettel gleich nachtragen. */
  await adoptExistingShare();
}

/** Sucht eine bestehende Freigabe zu diesem Heft und übernimmt sie. */
async function adoptExistingShare() {
  const status = shareEl('share-dlg-status');
  const notebookId = currentNotebook?.id;
  if (!notebookId) return;

  status.textContent = t('share_checking');
  try {
    const api = await whenShareReady();
    const head = await api.findOwnedDocForNotebook(notebookId);

    // Zwischenzeitlich ein anderes Heft geöffnet? Dann gilt diese Antwort nicht.
    if (!currentNotebook || currentNotebook.id !== notebookId) return;

    if (!head) { status.textContent = ''; return; }

    rememberShare(notebookId, {
      docId: head.docId,
      linkId: head.linkId || '',
      url: head.linkId ? api.docUrlFor(head.linkId) : '',
      linkMode: head.linkMode
    });

    shareHead = head;
    renderShareHead();
  } catch (err) {
    console.warn('[Share] Bestehende Freigabe nicht abfragbar:', err?.message || err);
    status.textContent = '';
  }
}

async function loadShareHead(docId) {
  const status = shareEl('share-dlg-status');
  try {
    const api = await whenShareReady();
    shareHead = await api.loadDocumentHead(docId);
    renderShareHead();
  } catch (err) {
    if (err?.message === 'SHARE_NOT_FOUND') {
      /* Woanders aufgehoben (App, anderes Gerät). Das Heft ist da, es
         ist nur nicht mehr geteilt – „gibt es nicht mehr" las sich wie ein
         verlorenes Heft. Gegenstück: src/ui/share.js, vergissAufgehobene. */
      shareHead = null;
      forgetShare(currentNotebook.id, ['docId', 'linkId', 'url', 'linkMode']);
      shareEl('share-dlg-revoke').style.display = 'none';
      shareEl('share-dlg-link-row').style.display = 'none';
      showLinkMode('off');
      status.textContent = t('share_ended') || t('shared_gone');
      return;
    }
    status.textContent = describeShareError(err);
  }
}

function renderShareHead() {
  if (!shareHead) return;

  showLinkMode(shareHead.linkMode);
  shareEl('share-dlg-revoke').style.display = 'inline-block';
  shareEl('share-dlg-status').textContent = t('share_active');

  const linkRow = shareEl('share-dlg-link-row');
  const linkInput = shareEl('share-dlg-link');
  if (shareHead.linkMode !== 'off' && shareHead.linkId) {
    linkRow.style.display = 'flex';
    linkInput.value = window.InkwellsShare.docUrlFor(shareHead.linkId);
  } else {
    linkRow.style.display = 'none';
    linkInput.value = '';
  }

  renderSharePeople();
}

function renderSharePeople() {
  const box = shareEl('share-dlg-people');
  box.replaceChildren();
  if (!shareHead) return;

  const rows = window.InkwellsShare.listMembers(shareHead);

  if (!rows.length && !shareHead.blockedEmails.length) {
    const empty = document.createElement('p');
    empty.className = 'share-people-empty';
    empty.textContent = t('share_people_empty');
    box.appendChild(empty);
    return;
  }

  for (const person of rows) {
    const row = document.createElement('div');
    row.className = 'share-person';

    const mail = document.createElement('span');
    mail.className = 'share-person-mail';
    mail.textContent = person.email;
    mail.title = person.email;

    const via = document.createElement('span');
    via.className = 'share-person-via';
    via.textContent = person.via === 'link' ? t('share_via_link') : t('share_via_invite');

    const select = document.createElement('select');
    for (const value of ROLLEN) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = rollenName(value);
      if (person.role === value) option.selected = true;
      select.appendChild(option);
    }
    select.addEventListener('change', () => changeShareRole(person.email, select.value));

    const remove = document.createElement('button');
    remove.className = 'share-person-remove';
    remove.type = 'button';
    remove.textContent = '✕';
    remove.title = t('share_remove_person');
    remove.addEventListener('click', () => removeSharePerson(person.email));

    row.append(mail, via, select, remove);
    box.appendChild(row);
  }

  // Gesperrte Adressen sichtbar machen, sonst wundert man sich, warum
  // jemand über den Link nicht mehr hereinkommt.
  for (const email of shareHead.blockedEmails) {
    const row = document.createElement('div');
    row.className = 'share-person blocked';

    const mail = document.createElement('span');
    mail.className = 'share-person-mail';
    mail.textContent = email;

    const via = document.createElement('span');
    via.className = 'share-person-via';
    via.textContent = t('share_blocked');

    const undo = document.createElement('button');
    undo.className = 'share-person-remove';
    undo.type = 'button';
    undo.textContent = '↺';
    undo.title = t('share_unblock');
    undo.addEventListener('click', () => unblockSharePerson(email));

    row.append(mail, via, undo);
    box.appendChild(row);
  }
}

function closeShareDialog() {
  document.getElementById('share-overlay').close();
}

/**
 * Sorgt dafür, dass es das geteilte Dokument gibt. Beim allerersten Mal
 * geht dabei der Inhalt mit hinauf.
 *
 * Von hier aus laufen alle Wege: Link einschalten, Rolle ändern, jemanden
 * einladen. Damit gibt es keinen Zustand mehr, in dem man etwas einstellt
 * und es erst durch einen zweiten Knopfdruck gilt.
 *
 * @returns {Promise<boolean>} ob ein Dokument bereitsteht
 */
async function ensureShareDocument() {
  if (shareHead) return true;
  if (!currentNotebook) return false;

  const entry = shareFor(currentNotebook.id);
  if (entry?.docId) {
    await loadShareHead(entry.docId);
    if (shareHead) return true;
    // Woanders aufgehoben: dann jetzt neu freigeben, statt stumm aufzugeben
    if (shareFor(currentNotebook.id)?.docId) return false;
  }

  /* Erst nachsehen, dann anlegen: sonst entstünde eine ZWEITE Freigabe
     zum selben Heft, sobald die erste von einem anderen Gerät stammt. */
  await adoptExistingShare();
  if (shareHead) return true;

  shareEl('share-dlg-status').textContent = t('share_working');

  const api = await whenShareReady();
  // Bei viel Handschrift dauert das – dann soll man sehen, dass es vorangeht
  const nbId = currentNotebook.id;
  const result = await api.shareDocument(currentNotebook, {
    linkMode: 'off',
    fortschritt: (fertig, gesamt) => {
      if (!gesamt || !currentNotebook || currentNotebook.id !== nbId) return;
      const p = Math.max(1, Math.min(99, Math.round(fertig / gesamt * 100)));
      shareEl('share-dlg-status').textContent = (t('share_uploading') || 'Wird hochgeladen … {p} %').replace('{p}', String(p));
    }
  });

  rememberShare(currentNotebook.id, {
    docId: result.docId,
    linkId: result.linkId,
    url: result.url,
    linkMode: result.linkMode
  });

  await loadShareHead(result.docId);
  return !!shareHead;
}

/** Link ein-/ausschalten oder sein Recht umstellen – sofort wirksam. */
async function applyShareLinkMode() {
  if (!currentNotebook) return;

  // Die Rollenauswahl gehört zum Schalter – sofort mitziehen, nicht erst,
  // wenn Firestore geantwortet hat.
  const role = shareEl('share-dlg-link-role');
  if (role) role.disabled = !shareEl('share-dlg-link-on')?.checked;

  const wanted = selectedLinkMode();
  const status = shareEl('share-dlg-status');
  setShareBusy(true);
  shareStatus(shareHead ? t('share_saving') : t('share_working'));

  try {
    if (!await ensureShareDocument()) return;
    if (wanted === shareHead.linkMode) { status.textContent = t('share_active'); return; }

    const api = await whenShareReady();
    await api.setLinkMode(shareHead.docId, wanted);
    rememberShare(currentNotebook.id, { linkMode: wanted });
    await loadShareHead(shareHead.docId);

    status.textContent = wanted === 'off' ? t('share_link_off_done') : t('share_saved');
  } catch (err) {
    status.textContent = describeShareError(err);
    // Nicht durchgekommen: die Anzeige darf nichts anderes behaupten
    showLinkMode(shareHead ? shareHead.linkMode : 'off');
  } finally {
    setShareBusy(false);
  }
}

async function renewShareLink() {
  if (!shareHead || !shareHead.linkId) return;
  if (!window.confirm(t('share_renew_confirm'))) return;

  setShareBusy(true);
  shareStatus(t('share_saving'));
  try {
    const api = await whenShareReady();
    const result = await api.rotateLink(shareHead.docId);
    rememberShare(currentNotebook.id, { linkId: result.linkId, url: result.url });
    await loadShareHead(shareHead.docId);
    shareEl('share-dlg-status').textContent = t('share_renewed');
  } catch (err) {
    shareEl('share-dlg-status').textContent = describeShareError(err);
  } finally {
    setShareBusy(false);
  }
}

async function addSharePerson() {
  const status = shareEl('share-dlg-status');
  const input = shareEl('share-dlg-mail');
  if (!input.value.trim()) return;
  const role = rolleAusWahl(shareEl('share-dlg-role').value);

  setShareBusy(true);
  shareStatus(shareHead ? t('share_inviting') : t('share_working'));
  try {
    // Die Adresse zuerst prüfen: sonst entstünde für einen Tippfehler ein
    // leeres geteiltes Dokument, das niemand je zu sehen bekäme.
    const api = await whenShareReady();
    if (!api.looksLikeEmail(api.normalizeEmail(input.value))) throw new Error('BAD_EMAIL');

    if (!await ensureShareDocument()) return;

    await api.setMember(shareHead.docId, input.value, role);
    const mail = api.normalizeEmail(input.value);
    input.value = '';
    await loadShareHead(shareHead.docId);
    status.textContent = tf('share_invited', { mail });
  } catch (err) {
    status.textContent = describeShareError(err);
  } finally {
    setShareBusy(false);
  }
}

async function changeShareRole(email, role) {
  if (!shareHead) return;
  setShareBusy(true);
  shareStatus(t('share_saving'));
  try {
    const api = await whenShareReady();
    await api.setMember(shareHead.docId, email, role);
    await loadShareHead(shareHead.docId);
    shareEl('share-dlg-status').textContent = t('share_saved');
  } catch (err) {
    shareEl('share-dlg-status').textContent = describeShareError(err);
    renderSharePeople();     // die alte Rolle wieder anzeigen
  } finally {
    setShareBusy(false);
  }
}

async function removeSharePerson(email) {
  if (!shareHead) return;
  if (!window.confirm(tf('share_remove_confirm', { mail: email }))) return;
  setShareBusy(true);
  shareStatus(tf('share_removing', { mail: email }));
  try {
    const api = await whenShareReady();
    await api.removeMember(shareHead.docId, email);
    await loadShareHead(shareHead.docId);
    shareEl('share-dlg-status').textContent = tf('share_removed', { mail: email });
  } catch (err) {
    shareEl('share-dlg-status').textContent = describeShareError(err);
  } finally {
    setShareBusy(false);
  }
}

async function unblockSharePerson(email) {
  if (!shareHead) return;
  setShareBusy(true);
  shareStatus(t('share_saving'));
  try {
    const api = await whenShareReady();
    await api.unblockMember(shareHead.docId, email);
    await loadShareHead(shareHead.docId);
  } catch (err) {
    shareEl('share-dlg-status').textContent = describeShareError(err);
  } finally {
    setShareBusy(false);
  }
}

async function revokeCurrentShare() {
  if (!currentNotebook || !shareHead) return;
  if (!window.confirm(t('share_revoke_confirm'))) return;

  const status = shareEl('share-dlg-status');
  setShareBusy(true);
  shareStatus(t('share_revoking'));
  try {
    const api = await whenShareReady();
    await api.unshareDocument(shareHead.docId);
    forgetShare(currentNotebook.id, ['docId', 'linkId', 'url', 'linkMode']);

    shareHead = null;
    shareEl('share-dlg-link-row').style.display = 'none';
    shareEl('share-dlg-link').value = '';
    shareEl('share-dlg-revoke').style.display = 'none';
    shareEl('share-dlg-people').replaceChildren();
    showLinkMode('off');
    status.textContent = t('share_revoked');
  } catch (err) {
    console.error('[Share]', err);
    status.textContent = describeShareError(err);
  } finally {
    setShareBusy(false);
  }
}

async function copyShareLink() {
  const input = document.getElementById('share-dlg-link');
  const btn = document.getElementById('share-dlg-copy');
  if (!input.value) return;

  const original = btn.textContent;
  try {
    await navigator.clipboard.writeText(input.value);
    btn.textContent = t('share_copied');
    setTimeout(() => { btn.textContent = original; }, 2000);
  } catch (err) {
    // Zwischenablage verweigert (z. B. ohne HTTPS) – dann von Hand kopieren
    input.select();
  }
}

document.getElementById('viewer-share').addEventListener('click', openShareDialog);
document.getElementById('share-dlg-close').addEventListener('click', closeShareDialog);
document.getElementById('share-dlg-revoke').addEventListener('click', revokeCurrentShare);
document.getElementById('share-dlg-copy').addEventListener('click', copyShareLink);
document.getElementById('share-dlg-renew').addEventListener('click', renewShareLink);
document.getElementById('share-dlg-add').addEventListener('click', addSharePerson);
document.getElementById('share-dlg-mail').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); addSharePerson(); }
});
// Beides führt zum selben Schreibvorgang – die Auswahl ist gesperrt,
// solange der Schalter aus ist, kann also nicht allein auslösen.
document.getElementById('share-dlg-link-on').addEventListener('change', applyShareLinkMode);
document.getElementById('share-dlg-link-role').addEventListener('change', applyShareLinkMode);
const shareOverlay = document.getElementById('share-overlay');
shareOverlay.addEventListener('click', (e) => {
  if (e.target === shareOverlay) closeShareDialog();
});
// Auf jedem Weg hinaus, auch mit Escape, ist der geladene Kopf vergessen
shareOverlay.addEventListener('close', () => { if (!shareOverlay.open) shareHead = null; });

/* ══════════════════════════════════════════════════════════════════════
   TAB „GETEILTE DOKUMENTE"

   Die Liste kommt aus genau EINER Abfrage in Firestore:
       where('memberEmails', 'array-contains', meineAdresse)
   Es gibt bewusst keine zweite Datenhaltung. Nimmt der Besitzer jemanden
   heraus, verschwindet das Dokument hier von selbst.

   Auf der Website bleibt ein geteiltes Dokument IMMER schreibgeschützt –
   auch mit Bearbeitungsrecht. Dafür steht dort ein Knopf, der es in der
   Inkwells-App öffnet.
   ══════════════════════════════════════════════════════════════════════ */

const SHARED_SEEN_KEY = 'inkwells_shared_seen_at';

let sharedDocs = [];
let unwatchShared = null;
let dashTab = 'own';

function sharedLastSeen() {
  return Number(localStorage.getItem(SHARED_SEEN_KEY) || 0);
}

function markSharedSeen() {
  try { localStorage.setItem(SHARED_SEEN_KEY, String(Date.now())); } catch (e) {}
  renderSharedBadge();
}

function newSharedDocs() {
  const since = sharedLastSeen();
  if (!since) return sharedDocs.slice();     // erster Besuch: alles ist neu
  return sharedDocs.filter(d => {
    const at = d.sharedAt || d.updatedAt;
    return at instanceof Date && at.getTime() > since;
  });
}

function renderSharedBadge() {
  const badge = document.getElementById('dash-shared-count');
  if (!badge) return;
  const count = newSharedDocs().length;
  badge.textContent = String(count);
  badge.style.display = count > 0 ? 'inline-block' : 'none';
}

function switchDashTab(which) {
  dashTab = which === 'shared' ? 'shared' : 'own';

  document.getElementById('dash-tab-own').classList.toggle('active', dashTab === 'own');
  document.getElementById('dash-tab-shared').classList.toggle('active', dashTab === 'shared');

  const ownVisible = dashTab === 'own';
  document.getElementById('dashboard-grid').style.display = ownVisible ? '' : 'none';
  document.querySelector('.dash-search').style.display = ownVisible ? '' : 'none';
  document.getElementById('dashboard-search-results').style.display = 'none';
  document.getElementById('dashboard-shared').style.display = ownVisible ? 'none' : '';

  if (!ownVisible) {
    renderSharedDocs();
    markSharedSeen();
  }
}

/* ── Zweiter Schritt für Microsoft ───────────────────────────────────
   Firebase nimmt bei Microsoft – anders als bei Google – keine Anmeldung
   an, die es nicht selbst begonnen hat (nachgemessen am 2.8.2026, siehe
   CLOUD_SETUP.md). Ohne diesen Knopf gäbe es für Microsoft-Konten also
   überhaupt keine geteilten Dokumente. Bei Google erscheint er nicht.

   Zwei Aufrufer: der Reiter der geteilten Dokumente und der
   Freigabe-Dialog. Im Dialog fehlte er lange – dort las man nur „melde
   dich an", obwohl man angemeldet war und nur dieser eine Schritt
   fehlte. Deshalb sagt `danach`, was nach dem Gelingen neu zu zeichnen
   ist, statt dass jede Stelle ihren eigenen Knopf baut.

   @param {HTMLElement} hint    der Hinweis, hinter den er gesetzt wird
   @param {() => any} [danach]  nach geglückter Anmeldung
   @returns {HTMLButtonElement|undefined} nur, wenn er wirklich dasteht */
function renderMicrosoftLinkButton(hint, danach) {
  if (!hint) return;
  if (typeof getActiveProviderId !== 'function' || getActiveProviderId() !== 'microsoft') return;
  if (!isInkwellsLoggedIn()) return;

  const btn = document.createElement('button');
  /* Der Knopf steht bewusst NEBEN dem Raster, nicht darin: als Kind von
     .nb-grid wurde er auf Kartenbreite gezogen, und die Beschriftung brach
     dreizeilig um. Und er kommt NACH dem Hinweis – erst der Satz, der
     erklärt, warum es ihn gibt, dann der Knopf.

     Erkannt wird er an der Klasse, nicht mehr an einer Kennung: seit es
     ihn an zwei Stellen gibt, gäbe eine Kennung sie doppelt. */
  btn.className = 'btn-m ms-link-btn';
  btn.classList.add('warn');
  btn.style.cssText = 'margin:0 0 24px;';
  btn.textContent = t('shared_link_microsoft') || 'Für geteilte Dokumente anmelden';

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      const api = await whenInkwellsShareReady();
      await api.signInMicrosoftInteractive(getRememberedEmail() || '');
      document.dispatchEvent(new CustomEvent('inkwells-identity-changed'));
      if (danach) { await danach(); return; }
      await startWatchingShared().catch(() => {});
      renderSharedDocs();
    } catch (err) {
      const code = String(err?.code || '');
      if (/popup-closed-by-user|cancelled-popup-request|user-cancelled/i.test(code)) return;

      /* Die eine Ursache, die man selbst beheben muss und die sonst nur
         als englischer Code dasteht: die Adresse dieser Seite ist in
         Firebase nicht als erlaubte Herkunft eingetragen. */
      hint.textContent = /unauthorized-domain/i.test(code)
        ? (t('shared_domain_missing') || 'Diese Adresse ist in Firebase nicht als erlaubte Herkunft eingetragen.')
        : (t('shared_link_failed') || 'Anmeldung fehlgeschlagen.') + ' (' + (code || err?.message || '?') + ')';
      console.warn('[Dashboard] Microsoft-Anmeldung bei Firebase fehlgeschlagen:', code, err?.message || err);
    } finally {
      btn.disabled = false;
    }
  });

  hint.insertAdjacentElement('afterend', btn);
  return btn;
}

/* ══════════════════════════════════════════════════════════════════════
   UND BEI GOOGLE: EINMAL DURCH DIE ANMELDUNG

   Wer mit Google angemeldet ist, aber Firebase unbekannt blieb (siehe
   js/common.js, DER NACHWEIS FÜR FIREBASE REIST MIT), las bisher nur
   „melde dich an“ – ohne Knopf, obwohl man angemeldet war. Der Nachweis
   kommt allein mit der Anmeldung bei Google; sie führt danach genau
   hierher zurück, mit dem Heft wieder offen.
   ══════════════════════════════════════════════════════════════════════ */
function renderGoogleLinkButton(hint) {
  if (!hint) return;
  if (typeof getActiveProviderId !== 'function' || getActiveProviderId() !== 'google') return;
  if (typeof isInkwellsKnown === 'function' ? !isInkwellsKnown() : !isInkwellsLoggedIn()) return;

  const btn = document.createElement('button');
  btn.className = 'btn-m ms-link-btn';
  btn.classList.add('warn');
  btn.style.cssText = 'margin:0 0 16px;';
  btn.textContent = t('share_confirm_google') || 'Mit Google bestätigen';
  btn.addEventListener('click', () => {
    btn.disabled = true;
    const zurueck = currentNotebook?.id
      ? 'dashboard/?nb=' + encodeURIComponent(currentNotebook.id)
      : 'dashboard/';
    startCloudLogin(zurueck, 'google');
  });
  hint.insertAdjacentElement('afterend', btn);
  return btn;
}

/** Raeumt einen zuvor gesetzten Knopf weg – er steht direkt hinter dem Hinweis. */
function removeMicrosoftLinkButton(hint) {
  const dahinter = hint?.nextElementSibling;
  if (dahinter?.classList.contains('ms-link-btn')) dahinter.remove();
}

function renderSharedDocs() {
  const grid = document.getElementById('shared-grid');
  const hint = document.getElementById('shared-hint');
  if (!grid) return;
  grid.replaceChildren();
  // Liegt außerhalb des Rasters, wird von grid.innerHTML also nicht geleert
  removeMicrosoftLinkButton(hint);

  /* Zuerst gefragt: geteilte Dokumente liegen nur in Firestore, es gibt
     davon keine Fassung auf diesem Gerät. Ohne Verbindung ist die Liste
     also nicht leer, sondern nicht zu beantworten – und „es hat niemand
     etwas geteilt" wäre dann schlicht gelogen. Gegenstück in der App:
     src/ui/sharedDocs.js (renderShared). */
  if (shareIsOffline()) {
    hint.textContent = t('shared_needs_internet');
    return;
  }

  const api = window.InkwellsShare;
  if (!api || !api.hasRealIdentity()) {
    hint.textContent = t('shared_needs_account');
    if (!renderMicrosoftLinkButton(hint)) renderGoogleLinkButton(hint);
    return;
  }

  if (!sharedDocs.length) {
    hint.textContent = t('shared_empty');
    return;
  }
  hint.textContent = t('shared_hint');

  const myMail = api.currentIdentity()?.email || '';

  for (const head of sharedDocs) {
    const role = head.roleFor(myMail) || 'view';

    const card = document.createElement('div');
    card.className = 'nb-card';
    card.style.setProperty('--nb-color', head.color);

    const spine = document.createElement('div');
    spine.className = 'nb-card-spine';
    spine.style.background = head.color;

    const body = document.createElement('div');
    body.className = 'nb-card-body';

    const name = document.createElement('div');
    name.className = 'nb-card-name';
    name.textContent = head.title || '?';

    const badge = document.createElement('span');
    badge.className = 'nb-card-role' + (role === 'edit' ? ' can-edit' : '');
    badge.textContent = rollenName(role);

    const meta = document.createElement('div');
    meta.className = 'nb-card-meta';
    const parts = [head.ownerName || head.ownerEmail || '?'];
    if (head.updatedAt) parts.push(fmtDate(head.updatedAt.toISOString()));
    meta.textContent = parts.join(' · ');

    body.append(name, badge, meta);
    card.append(spine, body);
    card.addEventListener('click', () => openSharedDoc(head));
    grid.appendChild(card);
  }
}

async function openSharedDoc(head) {
  const hint = document.getElementById('shared-hint');
  try {
    const api = await whenShareReady();
    const { notebook, head: fresh } = await api.loadDocument(head.docId);

    const record = normalizeNotebookRecord(notebook);
    if (!record) throw new Error('SHARE_BROKEN');

    /* Als fremd kennzeichnen, BEVOR es in den Betrachter geht: daran
       erkennt renderNotebook(), dass der Knopf „Freigeben" wegbleiben
       muss. Gleiches Wort wie in der App (src/core/data.js). */
    record.origin = 'shared';

    // Der Betrachter zeigt ohnehin nur an – hier braucht es keine Sperre,
    // wohl aber den Hinweis, dass Bearbeiten in der App passiert.
    renderNotebook(record);

    const myMail = api.currentIdentity()?.email || '';
    if (fresh.roleFor(myMail) === 'edit' && fresh.linkId) {
      const bar = document.querySelector('.viewer-bar-actions');
      if (bar && !document.getElementById('viewer-open-app')) {
        const link = document.createElement('a');
        link.id = 'viewer-open-app';
        link.className = 'btn-m';
        link.style.textDecoration = 'none';
        setzeText(link, 'share_open_app');
        link.href = api.appUrlFor(fresh.linkId);
        bar.insertBefore(link, bar.firstChild);
      }
    }
  } catch (err) {
    console.error('[SharedDocs]', err);
    if (hint) hint.textContent = describeShareError(err);
  }
}

async function startWatchingShared() {
  if (unwatchShared) { unwatchShared(); unwatchShared = null; }

  const me = await inkwellsIdentityReady();
  if (!me) {
    sharedDocs = [];
    renderSharedBadge();
    if (dashTab === 'shared') renderSharedDocs();
    return;
  }

  const api = window.InkwellsShare;
  unwatchShared = api.watchSharedDocs(me.email, (list) => {
    sharedDocs = list.sort((a, b) => (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0));
    renderSharedBadge();
    if (dashTab === 'shared') renderSharedDocs();
  });
}

document.getElementById('dash-tab-own').addEventListener('click', () => switchDashTab('own'));
document.getElementById('dash-tab-shared').addEventListener('click', () => switchDashTab('shared'));
document.addEventListener('inkwells-identity-changed', () => {
  startWatchingShared().catch(() => {});
});

/* Kommt das Netz wieder, steht sonst weiter „nur mit Internet möglich" im
   Reiter, obwohl längst wieder nachgesehen werden könnte – und umgekehrt. */
for (const event of ['online', 'offline']) {
  window.addEventListener(event, () => {
    if (dashTab === 'shared') renderSharedDocs();
  });
}
startWatchingShared().catch(err => console.warn('[SharedDocs] Start:', err?.message || err));

// Notizbuch aus dem Link öffnen, sobald die Liste geladen ist
function openNotebookFromUrl() {
  const wanted = new URLSearchParams(window.location.search).get('nb');
  if (!wanted) return;
  const nb = allNotebooks.find(n => n.id === wanted);
  if (nb) renderNotebook(nb);
}

document.getElementById('logout-btn').addEventListener('click', async () => {
  // Was im Browser zwischengespeichert war, gehört niemandem mehr an diesem Gerät
  await heftSpeicherLeeren();
  // Warten, sonst schneidet die Navigation das Abmelden ab – siehe inkwellsLogout()
  await inkwellsLogout();
  session = null;
  window.location.replace('../');
});

// Der "Zur Startseite"-Button wird von js/common.js belegt (checkCommonAuth).

initDashboardSearch();

checkAuth().then(ok => { if (ok) showDashboard(); });
