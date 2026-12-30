/* Testseite: schreibt mit, was die App tut, damit nach einem Absturz die letzten Schritte zu sehen sind.
   Alle Fäden schreiben in gemeinsamen Speicher; ein eigener Faden (waechter.js) bringt es in eine Datei. So kommt auch
   an, was geschieht, während die Seite selbst steht. */
(() => {
  const NAME = 'inkwells-test-a', PLAETZE = 512, LANG = 240, t0 = Date.now();
  let sab, kopf, bytes;
  const verbinde = s => { sab = s; kopf = new Int32Array(s, 0, 16); bytes = new Uint8Array(s, 64); };
  const wer = typeof document === 'undefined' ? 'Faden' : 'Seite';
  let nr = '';
  const schreib = text => {
    if (!sab) return;
    const b = new TextEncoder().encode(`${nr || wer}: ${text}`).slice(0, LANG - 4);
    const i = Atomics.add(kopf, 1, 1), ort = (i % PLAETZE) * LANG;
    bytes.set(b, ort + 4);
    new DataView(sab, 64 + ort, 4).setInt32(0, b.length, true);
  };
  // Ohne Abfrage, Adressen und lange Kennungen
  const kurz = url => { try { const u = new URL(url, location.href); return u.hostname.replace('.googleapis.com', '') + u.pathname.split('/').map(t => /@|%40/.test(decodeURIComponent(t)) ? '(Adresse)' : t.length > 22 ? t.slice(0, 8) + '…' : t).join('/').slice(-90); } catch { return '?'; } };
  if (typeof XMLHttpRequest !== 'undefined') {
    const P = XMLHttpRequest.prototype, oeffne = P.open, sende = P.send;
    P.open = function (art, url, ...r) { this.was = `${art} ${kurz(url)}`; return oeffne.call(this, art, url, ...r); };
    P.send = function (...d) {
      const ab = performance.now(); schreib(`→ ${this.was}`);
      try { return sende.apply(this, d); }
      finally { let g = 0; try { g = this.response?.byteLength || 0; } catch { } schreib(`← ${this.status || 'keine Antwort'} ${((performance.now() - ab) / 1000).toFixed(1)} s ${Math.round(g / 1024)} KB ${this.was}`); }
    };
  }
  globalThis.Protokoll = { schreib, verbinde: (s, n) => { verbinde(s); nr = n; }, get sab() { return sab; } };
  if (wer === 'Faden') return;

  const MERK = `${NAME}_protokoll`;
  let zahl = 0;
  globalThis.Protokoll.faden = pdf => { const n = `F${++zahl}`; schreib(`startet ${n}${pdf ? ' (PDF)' : ''}`); return { sab, n }; };
  /** Zeigt den letzten Lauf, wenn er nicht ordentlich zu Ende ging, und beginnt den neuen */
  globalThis.Protokoll.beginne = async () => {
    if (!crossOriginIsolated) return;
    verbinde(new SharedArrayBuffer(64 + PLAETZE * LANG));
    const w = new Worker(URL.createObjectURL(new Blob([await (await fetch('waechter.js')).text()], { type: 'text/javascript' })));
    const alt = await new Promise(ok => {
      setTimeout(ok, 8000, null);
      w.onmessage = ({ data }) => {
        if ('alt' in data) return ok(data.alt ?? localStorage.getItem(MERK));
        if (data.zeilen) localStorage.setItem(MERK, ((localStorage.getItem(MERK) || '') + data.zeilen).slice(-20000));
      };
      w.postMessage({ sab, name: NAME, t0, PLAETZE, LANG });
    });
    const gut = localStorage.getItem(MERK + '_gut'); localStorage.removeItem(MERK + '_gut');
    if (alt && !gut) await zeige(alt);
    localStorage.removeItem(MERK);
    w.postMessage({ los: true });
    schreib(`Beginn ${new Date().toLocaleTimeString()} · Variante ${NAME.slice(-1)} · ${navigator.standalone ? 'Home-Bildschirm' : 'Safari'} · ${innerWidth}×${innerHeight} ×${devicePixelRatio} · ${navigator.hardwareConcurrency} Kerne · ${(navigator.userAgent.match(/Version\/[\d.]+/) || [''])[0]}`);
    setInterval(() => Atomics.store(kopf, 0, Date.now() - t0), 100);
    let mb = -1, sek = 0, vorig = performance.now(), luecke = 0;
    const bild = () => { const n = performance.now(); luecke = Math.max(luecke, n - vorig); vorig = n; requestAnimationFrame(bild); };
    requestAnimationFrame(bild);
    setInterval(() => {
      const m = Math.round((globalThis.inkwellsHeap?.() || 0) / 1048576);
      if (m !== mb || ++sek % 5 === 0 || luecke > 400) schreib(`Speicher ${m} MB, längste Pause ${Math.round(luecke)} ms`);
      mb = m; luecke = 0;
    }, 1000);
  };
  const zeige = alt => new Promise(ok => {
    const d = document.createElement('div'); d.id = 'protokoll';
    const h = document.createElement('b'); h.textContent = `Testseite ${NAME.slice(-1).toUpperCase()}: Der letzte Lauf brach ab. Bitte ein Foto machen und schicken.`;
    const p = document.createElement('pre'); p.textContent = alt.trim().split('\n').slice(-46).join('\n');
    const k = document.createElement('button'); k.textContent = 'Weiter zur App'; k.onclick = () => { d.remove(); ok(); };
    d.append(h, k, p); document.body.append(d);
  });
  for (const art of ['error', 'warn']) { const alt = console[art].bind(console); console[art] = (...a) => { schreib(`${art}: ${a.map(x => x?.stack || String(x)).join(' ')}`); alt(...a); }; }
  addEventListener('error', e => schreib(`FEHLER ${e.message}`));
  addEventListener('unhandledrejection', e => schreib(`FEHLER ${e.reason?.message || e.reason}`));
  document.addEventListener('visibilitychange', () => { if (sab) Atomics.store(kopf, 2, document.hidden ? 1 : 0); schreib(document.hidden ? 'verdeckt' : 'vorne'); if (sab) { if (document.hidden) localStorage.setItem(MERK + '_gut', '1'); else localStorage.removeItem(MERK + '_gut'); } });
  document.addEventListener('webglcontextlost', () => schreib('Grafik verloren'), true);
  addEventListener('pointerdown', e => schreib(`Tipp ${Math.round(e.clientX)},${Math.round(e.clientY)}`), true);
  addEventListener('pagehide', () => { schreib('Seite verlassen'); if (sab) localStorage.setItem(MERK + '_gut', '1'); });
})();
