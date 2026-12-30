/* Starts the Rust app in the browser and does for it what the page has to do: keep the files, start threads, open the
   file dialog, share. The other side of each call is in src/web.rs and web/std. */
const app = wasm_bindgen;   // inkwells.js, a script of its own (index.html)

const TEXTE = {
  de: { holen: 'Inkwells wird einmal geladen. Danach öffnet es sich schneller und auch ohne Internet.', bereit: 'Fertig. Inkwells funktioniert jetzt auch ohne Internet.', offline: 'Zum ersten Öffnen braucht Inkwells einmal Internet.', laden: 'Inkwells wird geöffnet …', fehler: 'Inkwells ließ sich nicht öffnen.', absturz: 'Inkwells ist auf einen Fehler gestoßen. Alles bis zum letzten Speichern ist noch da. Tippe, um neu zu starten.', sichern: 'Sichern oder teilen', neu: 'Eine neue Fassung von Inkwells ist da.', neustart: 'Neu starten', wechsel: 'Die neue Fassung wird geöffnet …', schliessen: 'Für die neue Fassung bitte Inkwells ganz schließen und wieder öffnen.', voll: 'Der Speicher dieses Geräts nimmt gerade nichts an.' },
  en: { holen: 'Inkwells is downloading once. After that it opens faster, and without internet too.', bereit: 'Done. Inkwells now works without internet too.', offline: 'Inkwells needs internet once, the first time it opens.', laden: 'Opening Inkwells …', fehler: 'Inkwells could not be opened.', absturz: 'Inkwells ran into a problem. Everything up to the last save is still there. Tap to restart.', sichern: 'Save or share', neu: 'A new version of Inkwells is ready.', neustart: 'Restart', wechsel: 'Opening the new version …', schliessen: 'For the new version, please close Inkwells completely and open it again.', voll: 'This device’s storage is not accepting anything right now.' },
  it: { holen: 'Inkwells si scarica una sola volta. Poi si apre più in fretta, anche senza internet.', bereit: 'Fatto. Ora Inkwells funziona anche senza internet.', offline: 'Alla prima apertura Inkwells ha bisogno di internet.', laden: 'Inkwells si apre …', fehler: 'Impossibile aprire Inkwells.', absturz: 'Inkwells ha riscontrato un errore. Tutto ciò che era già salvato è ancora qui. Tocca per riavviare.', sichern: 'Salva o condividi', neu: 'È pronta una nuova versione di Inkwells.', neustart: 'Riavvia', wechsel: 'Si apre la nuova versione …', schliessen: 'Per la nuova versione chiudi del tutto Inkwells e riaprilo.', voll: 'La memoria di questo dispositivo al momento non accetta nulla.' },
};
const sprache = () => ['de', 'en', 'it'].find(s => (navigator.language || 'en').toLowerCase().startsWith(s)) || 'en';
const T = TEXTE[sprache()];
const $ = id => document.getElementById(id);
document.documentElement.lang = sprache();
$('start-text').textContent = T.laden;
/** How far the start is, 0 to 1, below the quill (feder.js). It never goes back */
let soweit = 0;
function weit(teil) {
  soweit = Math.max(soweit, teil);
  $('start-balken').firstChild.style.transform = `translateX(${(soweit - 1) * 100}%)`;
  $('start-balken').setAttribute('aria-valuenow', Math.round(soweit * 100));
}
/** Instead of the start only a sentence: it went wrong */
function startAus(text) {
  inkwellsFederWeg();
  $('start').classList.add('aus');
  $('start-text').textContent = text;
}

/** The bar at the bottom: a message, with a button if there is something to do. It lies over the tools, so a message
    that is only good news goes by itself */
let leisteZeit;
function leiste(text, knopf, tun, kurz) {
  clearTimeout(leisteZeit);
  if (kurz) leisteZeit = setTimeout(() => { $('leiste').hidden = true; }, 5000);
  $('leiste-text').textContent = text;
  $('leiste-ok').hidden = !knopf;
  $('leiste-ok').textContent = knopf || '';
  $('leiste-ok').onclick = () => { $('leiste').hidden = true; tun(); };
  $('leiste-zu').onclick = () => { $('leiste').hidden = true; };
  $('leiste').hidden = false;
}

/* ── Without internet ── the service worker keeps the app and adds the headers threads need (sw.js). Returns only
   when this page has both; else it loads itself anew. The first time it fetches only the page around the app; the
   large files come after, with a bar that shows how far (holen). */
const nie = () => new Promise(() => {});
/** A mark of the files this page came with (web/baue.js) */
const FASSUNG = 'd0ee05617615';
/** Until a worker is in one of these states; false: not within that time */
const zustand = (w, welche, ms) => new Promise(ok => {
  const sieh = () => { if (welche.includes(w.state)) ok(true); };
  w.addEventListener('statechange', sieh);
  setTimeout(ok, ms, false);
  sieh();
});
/** The waiting version takes over and the page opens anew with it. Only once it is really in charge: while it still
    takes over, the page could come from the old one. false: it did not take over. */
async function wechseln(reg) {
  const w = reg.waiting;
  if (!w) return false;
  w.postMessage('weiter');
  if (!await zustand(w, ['activated'], 10000)) return false;
  sessionStorage.setItem('inkwells-test-b_vorher', FASSUNG);
  location.reload();
  return nie();
}
async function bereitstellen() {
  if (!('serviceWorker' in navigator)) return;
  const da = !!navigator.serviceWorker.controller;
  let reg;
  try { reg = await navigator.serviceWorker.register('sw.js'); } catch (e) { console.warn('Service Worker:', e.message); }
  if (!reg) return;
  // A newer version waits: it takes over now, before anything runs
  if (reg.waiting && reg.active) {
    await wechseln(reg);
    startAus(T.schliessen);
    return nie();
  }
  if (crossOriginIsolated && da) return;
  if (sessionStorage.getItem('inkwells-test-b neu geladen') && !crossOriginIsolated) throw new Error('SharedArrayBuffer');
  if (!reg.active) {
    const neu = reg.installing || reg.waiting;
    await new Promise((ok, no) => neu.addEventListener('statechange', () => {
      if (neu.state === 'activated') ok();
      if (neu.state === 'redundant') no(new Error(T.offline));
    }));
    localStorage.setItem('inkwells-test-b_app_bereit', 'neu');
  }
  if (!crossOriginIsolated) {
    sessionStorage.setItem('inkwells-test-b neu geladen', '1');
    location.reload();
    return nie();
  }
}

/** A large file of the app. If it is not on the device yet, the bar counts it */
const GROESSEN = {"inkwells_bg.wasm":22403607,"schriften/NotoEmoji.ttf":1982596,"schriften/NotoSansSymbols2.ttf":1233128};
let geholt = 0, gesamt = 0;
async function holen(datei, art) {
  const da = await caches.match(datei).catch(() => null);
  // Before the first byte of any file, else the bar would run ahead of the files still to come
  if (!da) gesamt += GROESSEN[datei] || 0;
  const r = await fetch(datei);
  if (!r.ok) throw new Error(`${datei}: ${r.status}`);
  if (da || !r.body || !GROESSEN[datei]) return r;
  $('start-text').textContent = T.holen;
  const zaehlt = new TransformStream({
    transform(teil, weiter) {
      geholt += teil.byteLength;
      weit(0.05 + 0.65 * geholt / gesamt);
      if (geholt >= gesamt) $('start-text').textContent = T.laden;
      weiter.enqueue(teil);
    },
  });
  return new Response(r.body.pipeThrough(zaehlt), { headers: { 'Content-Type': art } });
}

/* ── Files ── the browser's database; in memory web/std/src/fs.rs */
const DB = 'inkwells-test-b', LADEN = 'dateien';
let db;
const oeffne = (name, neu) => new Promise((ok, no) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => neu(r);
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

/** Notebooks of the first web app (until December 2026, the editor of Inkwells 2). Its database stays as it is */
async function umzug() {
  const FERTIG = '/inkwells/daten/umzug.json';
  if (app.inkwells_fs_has(FERTIG)) return;
  const alt = await oeffne('inkwells-test-b-nichts', r => r.transaction.abort()).catch(() => null);
  if (alt?.objectStoreNames.contains('dateien')) {
    await new Promise((ok, no) => {
      const r = alt.transaction('dateien').objectStore('dateien').openCursor();
      r.onerror = () => no(r.error);
      r.onsuccess = () => {
        const c = r.result;
        if (!c) return ok();
        const teile = String(c.key).split('/').filter(Boolean), name = teile.at(-1);
        // /Inkwells/Name.jrnl, its trash and its versions
        if (/\.jrnl$/i.test(name) && c.value?.text) {
          const ordner = teile.length === 2 ? '' : /trash|papierkorb/i.test(teile[1]) ? '/Papierkorb' : null;
          if (ordner !== null) app.inkwells_fs_new(`/inkwells/Documents/Inkwells${ordner}/${name}`, new TextEncoder().encode(c.value.text), c.value.zeit || Date.now());
        }
        c.continue();
      };
    });
  }
  alt?.close();
  app.inkwells_fs_new(FERTIG, new TextEncoder().encode('{}'), Date.now());
}

function alleDateien(jede) {
  return new Promise((ok, no) => {
    const r = db.transaction(LADEN).objectStore(LADEN).openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) return ok(); jede(c.key, c.value); c.continue(); };
    r.onerror = () => no(r.error);
  });
}

let schreibt = false;
/** Saves the notebook that is open; the files then wait for sichere() */
const weg = () => { try { app.inkwells_leave(); } finally { sichere(); } };
/** Writes what changed. Everything of one call in one transaction: all of it or nothing */
function sichere() {
  if (schreibt || !gestartet) return;
  const neu = app.inkwells_fs_changes();
  if (!neu.length) return;
  schreibt = true;
  const t = db.transaction(LADEN, 'readwrite'), s = t.objectStore(LADEN);
  for (const [pfad, daten, zeit] of neu) {
    if (daten === undefined) s.delete(pfad); else s.put({ d: daten, m: zeit }, pfad);
  }
  const zurueck = () => {
    if (!schreibt) return;
    schreibt = false;
    app.inkwells_fs_again(neu.map(n => n[0]));
    leiste(T.voll);
  };
  t.oncomplete = () => { schreibt = false; };
  t.onabort = t.onerror = zurueck;
  t.commit?.();
}

/* ── Signing in ── the page goes to Google or Microsoft and is opened anew with the answer (come_back in
   src/account.rs). Both know only the website's start page; it hands on what is meant for the app (js/app-rueckkehr.js). */
globalThis.inkwellsOnline = () => navigator.onLine;
globalThis.inkwellsTouch = () => navigator.maxTouchPoints > 0;
// Later: Rust is still busy with the tap that asked for it
globalThis.inkwellsLeave = url => setTimeout(async () => {
  await allesGesichert();
  location.assign(new URL(String(url).replace('state=app.', 'state=app-test-b.'), location.href));
});
async function allesGesichert() {
  weg();
  // Threads may still be writing: only when nothing new came for a while
  for (let ruhig = 0, n = 0; ruhig < 4 && n < 60; n++) {
    await new Promise(f => setTimeout(f, 100));
    sichere();
    ruhig = schreibt ? 0 : ruhig + 1;
  }
}
/* An iPad keeps an app for days without starting it anew, so a new version would wait just as long. It is looked for
   whenever the app comes to the front, and offered once it is all there. */
async function neueFassung() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return;
  const vorher = sessionStorage.getItem('inkwells-test-b_vorher');
  sessionStorage.removeItem('inkwells-test-b_vorher');
  // Opened anew for the new version, and it is still the old one
  if (vorher === FASSUNG) leiste(T.schliessen);
  let gesagt = null, wechselt = false;
  const sagen = () => {
    if (wechselt || !reg.waiting || !reg.active || gesagt === reg.waiting) return;
    gesagt = reg.waiting;
    leiste(T.neu, T.neustart, async () => {
      wechselt = true;
      leiste(T.wechsel);
      // An even newer one may be online since this one was fetched
      await Promise.race([reg.update().catch(() => {}), new Promise(f => setTimeout(f, 5000))]);
      if (reg.installing) await zustand(reg.installing, ['installed', 'redundant'], 30000);
      await allesGesichert();
      await wechseln(reg);
      leiste(T.schliessen);
    });
  };
  const hoeren = w => w?.addEventListener('statechange', () => { if (w.state === 'installed') sagen(); });
  hoeren(reg.installing);
  reg.addEventListener('updatefound', () => hoeren(reg.installing));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  sagen();
}
/* Google signs a page in for an hour and renews nothing. Who is still signed in there gets the next hour by passing
   through without a question – before the app is up, so nothing is torn away (prepare_renewal in src/account.rs). */
globalThis.inkwellsRenew = (ab, url) => { if (url) localStorage.setItem('inkwells-test-b_erneuern', JSON.stringify({ ab, url })); else localStorage.removeItem('inkwells-test-b_erneuern'); };
async function erneuern() {
  if (/(^|[#?&])state=app\./.test(location.search + location.hash) || sessionStorage.getItem('inkwells-test-b_bestaetigt')) return;
  let naechste;
  try { naechste = JSON.parse(localStorage.getItem('inkwells-test-b_erneuern')); } catch { /* then not */ }
  if (!naechste || Date.now() / 1000 < naechste.ab || !navigator.onLine) return;
  // Without internet behind the connection the page would be gone, and the app with it
  const halt = new AbortController(), zeit = setTimeout(() => halt.abort(), 2500);
  try { await fetch('https://oauth2.googleapis.com/tokeninfo', { signal: halt.signal }); } catch { return; } finally { clearTimeout(zeit); }
  // Once only: if Google wants to be asked, the app says so instead of trying at each start
  localStorage.removeItem('inkwells-test-b_erneuern');
  location.replace(naechste.url.replace('state=app.', 'state=app-test-b.'));
  return nie();
}
/** What the page was opened with, for Rust */
function mitgebracht() {
  const antwort = (location.hash.length > 1 ? location.hash : location.search).slice(1), da = {};
  if (/(^|&)state=app\./.test(antwort)) da.INKWELLS_ANMELDUNG = antwort;
  // A token has no business in the address or the history
  if (antwort) history.replaceState(null, '', location.pathname);
  const bestaetigt = sessionStorage.getItem('inkwells-test-b_bestaetigt');
  if (bestaetigt) { da.INKWELLS_BESTAETIGT = bestaetigt; sessionStorage.removeItem('inkwells-test-b_bestaetigt'); }
  return da;
}

/* ── The live room ── a stream of events, listened to here for the thread that reads it (web/ureq). At the first
   trouble it ends; the thread opens a new one, with a fresh token */
const stroeme = new Map();
globalThis.inkwellsStream = (id, url) => {
  stroeme.get(id)?.close();
  stroeme.delete(id);
  if (!url) return;
  const q = new EventSource(url);
  stroeme.set(id, q);
  for (const art of ['put', 'patch', 'keep-alive', 'cancel', 'auth_revoked']) q.addEventListener(art, e => app.inkwells_stream(id, `event: ${art}\ndata: ${e.data}\n\n`));
  q.onerror = () => { q.close(); app.inkwells_stream(id, undefined); };
};

/* ── Threads ── */
let modul, speicher, gestartet = false;
/** The whole text of a worker (see worker.js) */
let thread, threadPdf, pdfium;
/** pdfium is there. A new device need not wait for it to start; whoever brings a file does (hinlegen) */
let pdfDa = () => {};
const pdfBereit = new Promise(f => { pdfDa = f; });
async function threadsHolen() {
  const text = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.text(); };
  const [glue, arbeiter, pdf] = await Promise.all([text('inkwells.js'), text('worker.js'), text('pdfium.js')]);
  const adresse = teile => URL.createObjectURL(new Blob(teile, { type: 'text/javascript' }));
  const mit = await text('protokoll.js');
  thread = adresse([mit, '\n', glue, '\n', arbeiter]);
  // pdfium.js runs once it is given its .wasm; its names stay inside the function, where `wasmBinary` is one of them. pdfium-render looks for the table among the global ones
  threadPdf = adresse([mit, '\n', glue, '\n', arbeiter, '\nglobalThis.inkwellsPdfium = daten => new Promise(ok => { var Module = { wasmBinary: daten, onRuntimeInitialized: () => { globalThis.wasmTable = wasmTable; ok(Module); } };\n', pdf, '\n});']);
}
function worker(pdf) {
  const w = new Worker(pdf ? threadPdf : thread);
  w.onmessage = ({ data }) => {
    if (data.mehr) globalThis.inkwellsMoreWorkers(data.mehr);
    if (data.strom) globalThis.inkwellsStream(...data.strom);
    if (data.erneuern) globalThis.inkwellsRenew(...data.erneuern);
    if (data.oeffne) globalThis.inkwellsOpen(data.oeffne);
    if (data.kopiere !== undefined) globalThis.inkwellsCopy(data.kopiere);
    if (data.fehler) { console.error(data.fehler); if (/unreachable|RuntimeError/.test(data.fehler)) absturz(data.fehler); }
  };
  w.onerror = e => console.error('Worker:', e.message);
  w.postMessage({ protokoll: Protokoll.faden(pdf), modul, speicher, pdf, sprache: sprache(), dunkel: globalThis.inkwellsDark(), pdfium: pdf ? pdfium : undefined });
  if (pdf) pdfium = null;
}
/** What the app can start without: the reader of PDFs and the word lists of the spell checker */
async function nachholen() {
  const daten = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.arrayBuffer(); };
  for (let warten = 2000; ; warten = Math.min(warten * 2, 60000)) {
    try {
      if (threadPdf) {
        pdfium = await daten('pdfium.wasm');
        worker(true);
        threadPdf = null;
        pdfDa();
      }
      for (const l of ['de', 'en', 'it']) {
        if (!app.inkwells_fs_has(`/web/woerter/${l}`)) {
          app.inkwells_fs_put(`/web/woerter/${l}.txt.gz`, new Uint8Array(await daten(`woerter/${l}.txt.gz`)), 0);
          app.inkwells_fs_put(`/web/woerter/${l}`, undefined, 0);
        }
      }
      return;
    } catch (e) {
      console.warn('Nachladen:', e.message);
      await new Promise(f => setTimeout(f, warten));
    }
  }
}
globalThis.inkwellsMoreWorkers = n => { while (n-- > 0) worker(false); };

/* ── Pen ── winit knows only mouse and touch, and passes pressure on for touch alone. So a pen says it is a touch,
   and Rust asks here what it really is (pointer_kind). */
const stifte = new Map();
for (const art of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerout']) {
  addEventListener(art, e => {
    // winit draws only the bundled points; an event without any stands for itself
    if (art === 'pointermove' && e.getCoalescedEvents && !e.getCoalescedEvents().length) e.getCoalescedEvents = () => [e];
    if (e.pointerType !== 'pen') return;
    // 32 the eraser end, 2 the side button: a pen on a Mac has them, the Apple Pencil does not
    if (e.buttons) stifte.set(e.pointerId, e.buttons & 32 ? 4 : e.buttons & 2 ? 3 : 1);
    else if (art !== 'pointerup' && art !== 'pointercancel') stifte.set(e.pointerId, 2);
    Object.defineProperty(e, 'pointerType', { value: 'touch' });
  }, { capture: true });
}
// After winit (it listens on the canvas): the running stroke is drawn anew once per report, not once per point in it
for (const art of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(art, () => { if (gestartet) app.inkwells_points_done(); });
globalThis.inkwellsPointer = id => stifte.get(id) || 0;
for (const art of ['gesturestart', 'gesturechange', 'contextmenu']) addEventListener(art, e => e.preventDefault(), { passive: false });
// Safari takes a pen moving up or down for scrolling, and with it the stroke
addEventListener('touchmove', e => { if (e.target === $('canvas')) e.preventDefault(); }, { passive: false });

/* ── Keyboard ── Slint types through a hidden field of its own before the canvas, and shows it while something wants
   text. iOS brings the keyboard only for a focus given during a tap. Slint gives it later, with the next image: then
   the field has the focus and no keyboard comes. So at the end of a tap Slint first finishes what the tap set off
   (inkwells_settle), and the field gets the focus once more, even if it has it. Reported all the same: "wenn ich auf
   ein Textfeld drücke, geht die Tastatur nicht auf". Safari sums up what one tap does to the focus, and a field that
   loses it and gets it straight back is no change to it. So the focus goes over another field (anstoss) in between.
   A tap on the canvas also takes the focus away from the field, so it gets it back at once; the mouse events Safari
   makes up after a tap would take it a second time and are held back.
   Reported after that: "wenn ich sie zumache, geht sie nie mehr auf". Two reasons. The field got the focus back when
   the finger went down, too early for a keyboard, and nothing was left to change when it was lifted: so without a
   keyboard the canvas keeps the focus until then. And closing the keyboard takes the focus from the field; Slint took
   that for leaving the window, hid the field and never heard of the return, for winit had not been told that the
   canvas ever lost the focus (stumm). So Slint does not hear of a closed keyboard, and is woken after a real leave. */
const feld = () => { const f = document.querySelector('body > input:not([type=file])'); return f?.style.visibility === 'visible' ? f : null; };
const tastaturDa = () => visualViewport && innerHeight - visualViewport.height > 120;
const anstoss = document.createElement('input'), kasten = document.createElement('div');
kasten.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:1px;opacity:0;overflow:hidden;z-index:-1;pointer-events:none';
Object.assign(anstoss, { tabIndex: -1, ariaHidden: 'true', autocomplete: 'off' });
anstoss.style.fontSize = '16px';
kasten.append(anstoss);
document.body.append(kasten);
/** Fingers and pens on the page. Safari reports pointerdown, where winit takes the focus, before touchstart */
let finger = 0;
addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && navigator.maxTouchPoints > 0) finger ||= 1; }, { capture: true });
for (const art of ['touchstart', 'touchend', 'touchcancel']) addEventListener(art, e => { finger = e.touches.length; }, { capture: true, passive: true });
/** The field got its focus from a finger, so the keyboard is there, or on its way */
let offen = false;
// Between losing the focus and the field having it, winit and Slint would think the window is left, and hide the field
let stumm = false;
/** Slint thinks the window is left */
let verlassen = false;
addEventListener('focus', e => {
  const f = feld();
  if (e.target !== f && e.target !== $('canvas')) return;
  if (verlassen && gestartet) {
    verlassen = false;
    queueMicrotask(() => app.inkwells_awake());
  }
  // Too early for the keyboard: the field gets the focus when the finger is lifted
  if (e.target === f && finger && !offen && !stumm) {
    stumm = true;
    $('canvas').focus({ preventScroll: true });
    stumm = false;
  }
}, { capture: true });
addEventListener('blur', e => {
  // Also the canvas on its way to the field while it is too early for that: it gets the focus straight back
  if (stumm || (e.target === $('canvas') && e.relatedTarget && e.relatedTarget === feld() && finger && !offen)) return e.stopImmediatePropagation();
  if (e.target === feld() && e.relatedTarget !== $('canvas')) {
    // The page is still in front and nothing else gets the focus: only the keyboard was closed
    if (!e.relatedTarget && document.hasFocus()) {
      offen = false;
      return e.stopImmediatePropagation();
    }
    verlassen = true;
  }
  setTimeout(() => { if (!feld() || document.activeElement !== feld()) offen = false; });
}, { capture: true });
const tippbereit = (beimTippen, stift) => {
  const f = feld(), da = document.activeElement === f;
  if (!f || (da && (!beimTippen || offen))) return;
  // It empties itself after each letter, so a correction would only ever see one
  for (const a of ['autocorrect', 'autocomplete']) f.setAttribute(a, 'off');
  f.spellcheck = false;
  stumm = true;
  if (beimTippen) anstoss.focus({ preventScroll: true });
  f.focus({ preventScroll: true });
  stumm = false;
  // A pen brings only the narrow bar of the iPad: a finger after it still has to bring the keyboard
  if (beimTippen) offen = !stift;
  if (offen) setTimeout(() => { offen &&= tastaturDa(); }, 900);
};
$('canvas').addEventListener('focus', () => queueMicrotask(() => { if (offen || !finger) tippbereit(); }));
addEventListener('click', e => { if (e.target === $('canvas')) tippbereit(); });
let tipp = null;
addEventListener('touchstart', e => {
  const t = e.touches[0];
  tipp = e.touches.length === 1 && e.target === $('canvas') ? { x: t.clientX, y: t.clientY, zeit: performance.now() } : null;
}, { passive: true });
addEventListener('touchend', e => {
  const t = e.changedTouches[0], war = tipp;
  tipp = null;
  if (!gestartet || !war || e.touches.length || Math.hypot(t.clientX - war.x, t.clientY - war.y) > 12 || performance.now() - war.zeit > 1500) return;
  // A window that fades in exists only once a little time has passed
  for (let n = 0; n < 3 && !feld(); n++) {
    for (const bis = performance.now() + (n ? 3 : 0); performance.now() < bis;);
    app.inkwells_settle();
  }
  tippbereit(true, t.touchType === 'stylus');
  if (feld()) e.preventDefault();
}, { passive: false });
// No tap after all (moved, drawn, held): the field gets the focus back, later, so that no keyboard comes for it
for (const art of ['touchend', 'touchcancel']) addEventListener(art, () => setTimeout(() => {
  if (!finger && document.activeElement === $('canvas')) tippbereit();
}, 60), { passive: true });
/* The app lies exactly where something can be seen. An iPad shows less than the page thinks: above the keyboard, above
   the narrow bar it puts there for a pen or an attached keyboard, after the keyboard went and left the page pushed up,
   after turning. Whatever stood outside was cut off, the tool bar first. Not every change there is an event. */
let hoch = false;
const platz = () => {
  if (scrollX || scrollY) scrollTo(0, 0);
  const v = visualViewport, c = $('canvas').style;
  if (!v) return;
  // It was there and is gone: the next tap has to bring it again
  if (hoch && !tastaturDa()) offen = false;
  hoch = tastaturDa();
  const lage = { '--links': v.offsetLeft, '--oben': v.offsetTop, '--breite': Math.min(v.width, innerWidth), '--hoehe': Math.min(v.height, innerHeight) };
  for (const [name, wert] of Object.entries(lage)) {
    const neu = `${Math.round(wert)}px`;
    if (c.getPropertyValue(name) !== neu) c.setProperty(name, neu);
  }
};
for (const art of ['resize', 'scroll']) visualViewport?.addEventListener(art, platz);
for (const art of ['resize', 'scroll', 'orientationchange', 'focusin', 'focusout', 'pageshow']) addEventListener(art, platz);
setInterval(platz, 700);
platz();

/* ── File dialog and sharing ── */
let auswahl = 0;
globalThis.inkwellsPick = (arten, viele) => {
  const i = document.createElement('input');
  Object.assign(i, { type: 'file', accept: arten, multiple: viele });
  i.style.display = 'none';
  document.body.append(i);
  const fertig = pfade => { i.remove(); app.inkwells_picked(pfade); };
  i.addEventListener('cancel', () => fertig([]));
  i.addEventListener('change', async () => fertig(await hinlegen(i.files)));
  i.click();
};
/** Files of the device where Rust can read them */
async function hinlegen(dateien) {
  // Rust waits for the reader where it stands, and that would be forever
  if ([...dateien].some(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf')) await pdfBereit;
  const ordner = `/tmp/auswahl/${++auswahl}`, pfade = [];
  for (const teil of ['/tmp', '/tmp/auswahl', ordner]) app.inkwells_fs_put(teil, undefined, 0);
  for (const f of dateien) {
    const pfad = `${ordner}/${f.name.replaceAll('/', '-')}`;
    app.inkwells_fs_put(pfad, new Uint8Array(await f.arrayBuffer()), f.lastModified);
    pfade.push(pfad);
  }
  return pfade;
}
/* The share sheet opens by itself: a tap counts for a few seconds. Only when writing the file took longer, it needs a tap
   of its own ("man muss vorher immer einen Knopf drücken") */
globalThis.inkwellsHandOver = (name, daten) => {
  const datei = new File([daten], name, { type: { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }[name.split('.').pop()] || 'application/octet-stream' });
  const laden = () => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(datei), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const teilen = sonst => navigator.share({ files: [datei] }).catch(e => { if (e.name !== 'AbortError') sonst(); });
  // On a Mac it goes into the downloads, as from any page
  if (!(navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [datei] }))) return laden();
  teilen(() => leiste(name, T.sichern, () => teilen(laden)));
};
globalThis.inkwellsOpen = url => !!window.open(url, '_blank', 'noopener') || true;

/* ── Clipboard ── the browser tells what is in it only with a paste of the user (Cmd+V, or the bubble it shows when a
   button asks). What was copied here is known without. */
let zuletzt, kopiertUm = 0;
globalThis.inkwellsCopy = text => { zuletzt = text; kopiertUm = performance.now(); navigator.clipboard?.writeText(text).catch(() => {}); };
globalThis.inkwellsPasted = () => zuletzt;
/** A picture as Rust reads it: what is neither PNG, JPEG nor WebP (HEIC from the photos) is drawn anew */
async function bildBytes(blob) {
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type)) {
    const b = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height });
    c.getContext('2d').drawImage(b, 0, 0);
    blob = await new Promise(f => c.toBlob(f, 'image/jpeg', .92));
  }
  return new Uint8Array(await blob.arrayBuffer());
}
// Cmd+V: first the browser's paste, which brings what is in the clipboard; the key itself nobody gets
const fuehrt = e => (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
let blind;
addEventListener('keydown', e => {
  if (!fuehrt(e) || e.key.toLowerCase() !== 'v') return;
  e.stopImmediatePropagation();
  // Safari pastes only where something can be typed
  if (document.activeElement?.tagName !== 'INPUT') {
    if (!blind) {
      blind = Object.assign(document.createElement('textarea'), { ariaHidden: 'true', tabIndex: -1, id: 'einfuegen' });
      document.body.append(blind);
    }
    blind.focus({ preventScroll: true });
    setTimeout(() => { blind.value = ''; if (document.activeElement === blind) $('canvas').focus({ preventScroll: true }); }, 50);
  }
}, { capture: true });
addEventListener('paste', async e => {
  if (!gestartet) return;
  const d = e.clipboardData, bild = [...d?.items || []].find(i => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
  zuletzt = d?.getData('text/plain') || undefined;
  if (e.target === blind) $('canvas').focus({ preventScroll: true });
  if (!bild) {
    if (app.inkwells_paste(undefined) || e.target === blind) { e.preventDefault(); e.stopImmediatePropagation(); }
    return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  try { app.inkwells_paste(await bildBytes(bild)); } catch (f) { console.warn('Bild:', f.message); }
}, { capture: true });
// Slint would put the text of its own empty field into the clipboard; what the sheet copied is known since the key
for (const art of ['copy', 'cut']) addEventListener(art, e => {
  if (!gestartet || !app.inkwells_sheet()) return;
  if (performance.now() - kopiertUm < 500) e.clipboardData?.setData('text/plain', zuletzt);
  e.preventDefault();
  e.stopImmediatePropagation();
}, { capture: true });
/** At a tap, for whoever has no keyboard: iOS shows its bubble "Paste", and answers only after a tap on it */
globalThis.inkwellsClipboard = async () => {
  let bild, text;
  try {
    for (const teil of await navigator.clipboard.read()) {
      const art = teil.types.find(t => t.startsWith('image/'));
      if (art && !bild) bild = await bildBytes(await teil.getType(art));
      if (teil.types.includes('text/plain') && !text) text = await (await teil.getType('text/plain')).text();
      // A link copied from the share sheet is an address, not a text
      else if (teil.types.includes('text/uri-list') && !text) text = await (await teil.getType('text/uri-list')).text();
    }
  } catch (e) {
    console.warn('Zwischenablage:', e.message);
    return app.inkwells_clipboard(false, undefined);
  }
  zuletzt = text || undefined;
  app.inkwells_clipboard(true, bild);
};

/* ── Files dragged in ── from the files or the photos beside the app */
addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
addEventListener('drop', async e => {
  e.preventDefault();
  if (!gestartet) return;
  const dateien = [];
  for (const f of e.dataTransfer?.files || []) {
    const bild = f.type.startsWith('image/') && !/\.(png|jpe?g|webp)$/i.test(f.name);
    try { dateien.push(bild ? new File([await bildBytes(f)], `${f.name.replace(/\.[^.]*$/, '')}.jpg`) : f); } catch { dateien.push(f); }
  }
  if (dateien.length) app.inkwells_dropped(await hinlegen(dateien));
});

globalThis.inkwellsHeap = () => speicher?.buffer.byteLength || 0;
globalThis.inkwellsLanguage = sprache;
globalThis.inkwellsDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
globalThis.inkwellsOffset = sekunden => -new Date(sekunden * 1000).getTimezoneOffset() * 60;

/* ── Trouble ── After a crash the next start asks whether the report may be sent (src/feedback.rs). Rust writes it into its
   files, but they may not reach the device any more, so it is kept here too. With it goes what happened last: kinds of
   events and places on the screen, never what was typed. */
const spur = [], meldungen = [];
const merke = was => { spur.push(`${(performance.now() / 1000).toFixed(1)} ${was}`); if (spur.length > 40) spur.shift(); };
const wo = e => { const t = e.target; return t === $('canvas') ? 'Blatt' : t === anstoss ? 'Anstoß' : t?.tagName === 'INPUT' ? 'Feld' : t?.tagName || 'Fenster'; };
for (const art of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(art, e => merke(`${art} ${e.pointerType} ${Math.round(e.clientX)},${Math.round(e.clientY)}`), { capture: true });
for (const art of ['focus', 'blur']) addEventListener(art, e => merke(`${art} ${wo(e)}`), { capture: true });
for (const art of ['input', 'compositionstart', 'compositionend']) addEventListener(art, e => merke(`${art} ${e.inputType || ''}`), { capture: true });
addEventListener('keydown', e => merke(`Taste ${e.key?.length > 1 ? e.key : '·'}`), { capture: true });
visualViewport?.addEventListener('resize', () => merke(`Fläche ${Math.round(visualViewport.width)}×${Math.round(visualViewport.height)} von ${innerWidth}×${innerHeight}`));
document.addEventListener('visibilitychange', () => merke(document.hidden ? 'verdeckt' : 'vorne'));
const melde = console.error.bind(console);
console.error = (...a) => { meldungen.push(a.map(x => x?.stack || String(x)).join(' ').slice(0, 1500)); if (meldungen.length > 4) meldungen.shift(); melde(...a); };
/** Before the start: what the last crash left goes where Rust looks for it */
function absturzBericht() {
  try {
    const da = localStorage.getItem('inkwells-test-b_absturz');
    if (!da) return;
    localStorage.removeItem('inkwells-test-b_absturz');
    app.inkwells_crashed(da);
  } catch (e) { console.warn('Absturzbericht:', e.message); }
}
let aus = false;
function absturz(fehler) {
  if (aus) return;
  aus = true;
  try { localStorage.setItem('inkwells-test-b_absturz', [...meldungen, fehler?.stack || fehler?.message || fehler || '', 'Zuletzt:', ...spur].join('\n').slice(0, 9000)); } catch { }
  $('start').classList.remove('weg');
  startAus(T.absturz);
  $('start').onclick = () => location.reload();
}
addEventListener('error', e => { if (/unreachable|RuntimeError|memory access/.test(String(e.message))) absturz(e.error || e.message); });

/* ── Start ── */
/** Memory shared by all threads. Its largest size is reserved in advance, and an iPad may refuse a large one */
function speicherHolen(anfang) {
  for (const mb of [2048, 1024, 768, 512]) {
    try { const m = new WebAssembly.Memory({ initial: anfang, maximum: mb * 16, shared: true }); globalThis.INKWELLS_ENV = { INKWELLS_SPEICHER: String(mb), ...globalThis.INKWELLS_ENV }; return m; } catch (e) { console.warn(`${mb} MB: ${e.message}`); }
  }
  throw new Error('kein Speicher');
}

await Protokoll.beginne();
try {
  await bereitstellen();
  await erneuern();
  weit(0.05);
  const SCHRIFTEN = { 'consola.ttf': 'schriften/DMMono.ttf', 'seguisym.ttf': 'schriften/NotoSansSymbols2.ttf', 'seguiemj.ttf': 'schriften/NotoEmoji.ttf' };
  // All at once: compiling goes along while the file still comes in
  const schriften = Promise.all(Object.entries(SCHRIFTEN).map(async ([name, datei]) => [name, await holen(datei, 'font/ttf').then(r => r.arrayBuffer()).catch(() => null)]));
  [modul, db] = await Promise.all([
    holen('inkwells_bg.wasm', 'application/wasm').then(r => WebAssembly.compileStreaming(r)),
    oeffne(DB, r => r.result.createObjectStore(LADEN)),
    threadsHolen(),
  ]);
  $('start-text').textContent = T.laden;
  weit(0.7);
  const anfang = 154;
  speicher = speicherHolen(anfang);
  await app({ module_or_path: modul, memory: speicher });
  app.inkwells_workers_first(Math.min(navigator.hardwareConcurrency || 4, 6) + 4);

  weit(0.8);
  await alleDateien((pfad, { d, m }) => app.inkwells_fs_put(pfad, d ?? undefined, m));
  for (const o of ['/tmp', '/web', '/web/Fonts', '/web/woerter']) app.inkwells_fs_put(o, undefined, 0);
  await umzug();
  for (const [k, v] of Object.entries({ LOCALAPPDATA: '/inkwells/daten', USERPROFILE: '/inkwells', WINDIR: '/web', INKWELLS_RUECKKEHR: new URL('../../', location.href.split(/[?#]/)[0]).href, ...mitgebracht(), ...globalThis.INKWELLS_ENV })) app.inkwells_env(k, v);
  for (const [name, daten] of await schriften) if (daten) app.inkwells_fs_put(`/web/Fonts/${name}`, new Uint8Array(daten), 0);
  weit(0.9);
  // With pdfium on the device a notebook may ask for a PDF right away
  const nach = nachholen();
  if (await caches.match('pdfium.wasm').catch(() => null)) await pdfBereit;

  // The app may wait for a thread at once; from here on some always stand ready
  while (app.inkwells_workers_ready() < 4) await new Promise(f => setTimeout(f, 10));
  weit(1);
  absturzBericht();
  gestartet = true;
  // winit leaves its loop by throwing, which is no mistake
  try { app.inkwells_start(); } catch (e) { if (!/control flow/i.test(String(e?.message ?? e))) throw e; }
  requestAnimationFrame(() => requestAnimationFrame(() => { $('start').classList.add('weg'); setTimeout(inkwellsFederWeg, 300); }));

  setInterval(sichere, 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden) weg(); });
  addEventListener('pagehide', weg);
  navigator.storage?.persist?.();
  neueFassung();
  // Without internet it works once really everything is there
  await nach;
  if (localStorage.getItem('inkwells-test-b_app_bereit') === 'neu') { localStorage.setItem('inkwells-test-b_app_bereit', '1'); leiste(T.bereit, null, null, true); }
} catch (e) {
  console.error(e);
  startAus(navigator.onLine ? `${T.fehler} ${e?.message || e}` : T.offline);
}

Protokoll.schreib(gestartet ? 'App gestartet' : 'App NICHT gestartet');
