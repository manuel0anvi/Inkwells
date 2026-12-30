/* Bringt das Protokoll in eine Datei. Der Zugriff darauf braucht die Seite nicht: er geht weiter, auch wenn sie steht. */
let datei, sab, kopf, bytes, naechste = 0, t0, P, L, los = false, ort = 0, gemeldet = 0;
const jetzt = () => Date.now() - t0;
const schreibe = text => {
  if (!text) return;
  if (datei) { const b = new TextEncoder().encode(text); datei.write(b, { at: ort }); ort += b.length; datei.flush(); } else postMessage({ zeilen: text });
};
const runde = () => {
  let text = '';
  const bis = Atomics.load(kopf, 1), zeit = (jetzt() / 1000).toFixed(1).padStart(6);
  if (bis - naechste > P) naechste = bis - P;
  for (; naechste < bis; naechste++) {
    const o = (naechste % P) * L, n = new DataView(sab, 64 + o, 4).getInt32(0, true);
    text += `${zeit} ${new TextDecoder().decode(bytes.slice(o + 4, o + 4 + Math.max(0, Math.min(n, L - 4)))).replace(/\n/g, ' | ')}\n`;
  }
  const puls = Atomics.load(kopf, 0), steht = puls && !Atomics.load(kopf, 2) ? Math.floor((jetzt() - puls) / 1000) : 0;
  if (steht > gemeldet) text += `${zeit} WÄCHTER: Die Seite steht seit ${steht} s\n`;
  else if (gemeldet && !steht) text += `${zeit} WÄCHTER: Die Seite geht wieder\n`;
  gemeldet = steht;
  schreibe(text);
};
onmessage = async ({ data }) => {
  if (data.los) { los = true; if (datei) { datei.truncate(0); ort = 0; } setInterval(runde, 100); return; }
  ({ sab, t0, PLAETZE: P, LANG: L } = data); kopf = new Int32Array(sab, 0, 16); bytes = new Uint8Array(sab, 64);
  let alt = null;
  try {
    const f = await (await navigator.storage.getDirectory()).getFileHandle(data.name + '.txt', { create: true });
    // Der Faden vor dem Neuladen hält sie vielleicht noch kurz
    for (let i = 0; i < 20 && !datei; i++) datei = await f.createSyncAccessHandle().catch(() => new Promise(g => setTimeout(g, 250)));
    if (datei) { const b = new Uint8Array(datei.getSize()); datei.read(b, { at: 0 }); alt = new TextDecoder().decode(b); }
  } catch { datei = null; }
  postMessage({ alt });
};
