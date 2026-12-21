'use strict';

/* ══════════════════════════════════════════════════════════════════════
   HANDGESCHRIEBENE FORMEL → LATEX, LOKAL

   Läuft im Hauptprozess (main.js, Kanäle formel-*). Das Modell ist
   Pix2Text MFR 1.5 (breezedeus/pix2text-mfr-1.5, MIT-Lizenz): ein Bild-
   Encoder und ein Text-Decoder als ONNX-Dateien, zusammen rund 120 MB.
   Es wird NICHT mit der App ausgeliefert, sondern beim ersten Gebrauch
   einmal heruntergeladen (ladeHerunter) – danach geht nichts mehr ins Netz:
   die Striche verlassen den Rechner nie.

   >>> Warum keine fertige Bibliothek dafür <<<
   transformers.js kann das Modell zwar laden, erwartet aber einen Decoder
   mit Zwischenspeicher, den es für dieses Modell nicht gibt; mit dem
   gewöhnlichen gab es nur Wiederholungen („0 0 0 0 …"). Die Lese-Schleife
   ist hier selbst geschrieben (gierig: immer das wahrscheinlichste
   Zeichen), ebenso die Bildvorbereitung und das Zurückübersetzen der
   Zeichen. So kommt nur onnxruntime-node dazu.

   >>> Wie sicher ist das Ergebnis? <<<
   Zu jedem Zeichen die Wahrscheinlichkeit, die das Modell ihm gab. Zurück
   kommen ihr geometrisches Mittel (sicher) und das schwächste (schwach).
   An echten Heften (17. 11. 2026): richtige Lesungen lagen alle bei
   sicher ≥ 0,93 und schwach ≥ 0,78 – falsche aber teils auch. Deshalb
   wird nie von selbst umgewandelt: die Oberfläche zeigt eine Vorschau,
   und erst „Übernehmen" setzt die Formel (ui/schoeneFormel.js).
   ══════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');
const https = require('https');

const QUELLE = 'https://huggingface.co/breezedeus/pix2text-mfr-1.5/resolve/main/';
const DATEIEN = [
  { name: 'config.json' },
  { name: 'generation_config.json' },
  { name: 'tokenizer.json' },
  { name: 'onnx/encoder_model.onnx', groesse: 87510770 },
  { name: 'onnx/decoder_model.onnx', groesse: 32026253 }
];
const BILD = 384;          // preprocessor_config.json: size 384×384, mean/std 0,5
const MAX_ZEICHEN = 200;

/* ── Ist das Modell vollständig da? ─────────────────────────────────── */
function istDa(ordner) {
  return DATEIEN.every(d => {
    try {
      const st = fs.statSync(path.join(ordner, d.name));
      return st.isFile() && (!d.groesse || st.size === d.groesse);
    } catch (e) { return false; }
  });
}

/* ── Einmal herunterladen ───────────────────────────────────────────────
   Erst in eine .teil-Datei, dann umbenennen: ein abgebrochener Download
   gilt nie als fertig. fortschritt(geladen, gesamt) in Bytes. */
function holeDatei(url, ziel, fortschritt, umleitungen = 0) {
  return new Promise((ok, fehl) => {
    const anfrage = https.get(url, { headers: { 'User-Agent': 'Inkwells' } }, (antwort) => {
      if (antwort.statusCode >= 300 && antwort.statusCode < 400 && antwort.headers.location && umleitungen < 5) {
        antwort.resume();
        ok(holeDatei(new URL(antwort.headers.location, url).toString(), ziel, fortschritt, umleitungen + 1));
        return;
      }
      if (antwort.statusCode !== 200) { antwort.resume(); fehl(new Error('HTTP ' + antwort.statusCode)); return; }
      const teil = ziel + '.teil';
      const aus = fs.createWriteStream(teil);
      antwort.on('data', (stueck) => fortschritt(stueck.length));
      antwort.pipe(aus);
      aus.on('finish', () => aus.close(() => { try { fs.renameSync(teil, ziel); ok(); } catch (e) { fehl(e); } }));
      aus.on('error', fehl);
      antwort.on('error', fehl);
    });
    anfrage.on('error', fehl);
    anfrage.setTimeout(60000, () => anfrage.destroy(new Error('Zeitüberschreitung')));
  });
}

async function ladeHerunter(ordner, fortschritt) {
  fs.mkdirSync(path.join(ordner, 'onnx'), { recursive: true });
  const gesamt = DATEIEN.reduce((s, d) => s + (d.groesse || 200000), 0);
  let geladen = 0;
  for (const d of DATEIEN) {
    const ziel = path.join(ordner, d.name);
    // Schon vollständig da (etwa nach einem abgebrochenen Versuch): nicht noch einmal
    try {
      const st = fs.statSync(ziel);
      if (d.groesse ? st.size === d.groesse : st.size > 0) { geladen += d.groesse || 0; continue; }
    } catch (e) { /* fehlt */ }
    await holeDatei(QUELLE + d.name, ziel, (n) => { geladen += n; if (fortschritt) fortschritt(Math.min(geladen, gesamt), gesamt); });
  }
  if (!istDa(ordner)) throw new Error('Modell unvollständig');
}

/* ══════════════════════════════════════════════════════════════════════
   STRICHE → BILD

   Schwarz auf weiss, doppelt so fein wie die Seite gezeichnet, dann auf
   384×384 gestaucht (das Seitenverhältnis geht dabei verloren – so macht
   es der TrOCR-Prozessor des Modells auch).

   >>> Warum genau so und nicht einfacher <<<
   Das Modell reagiert empfindlich darauf, WIE gerastert wird. Direkt in
   384×384 gezeichnet und gemittelt (Versuch vom 17. 11. 2026) las es an
   denselben Stücken deutlich schlechter als mit dem Weg des Prozessors:
   erst fein zeichnen, dann bikubisch verkleinern – mit einem Filter, der
   beim Verkleinern so breit wird wie der Faktor (wie PIL und libvips).
   ══════════════════════════════════════════════════════════════════════ */

  /* Keys-Kubik, a = −0,5 (PIL: BICUBIC) */
function kubik(x) {
  const a = -0.5;
  x = Math.abs(x);
  if (x < 1) return ((a + 2) * x - (a + 3)) * x * x + 1;
  if (x < 2) return (((x - 5) * x + 8) * x - 4) * a;
  return 0;
}

/* Eine Achse verkleinern/vergrössern: von n Werten auf m, mit Filterbreite nach Faktor */
function gewichte(n, m) {
  const faktor = n / m;
  const breite = Math.max(1, faktor);
  const traeger = 2 * breite;
  const aus = [];
  for (let i = 0; i < m; i++) {
    const mitte = (i + 0.5) * faktor;
    const von = Math.max(0, Math.floor(mitte - traeger)), bis = Math.min(n - 1, Math.ceil(mitte + traeger));
    const w = [];
    let summe = 0;
    for (let j = von; j <= bis; j++) { const g = kubik((j + 0.5 - mitte) / breite); w.push(g); summe += g; }
    aus.push({ von, w: w.map(g => g / (summe || 1)) });
  }
  return aus;
}

function verkleinere(quelle, W, H, ZW, ZH) {
  const gx = gewichte(W, ZW), gy = gewichte(H, ZH);
  const zwischen = new Float32Array(ZW * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < ZW; x++) {
    const { von, w } = gx[x];
    let s = 0;
    for (let k = 0; k < w.length; k++) s += quelle[y * W + von + k] * w[k];
    zwischen[y * ZW + x] = s;
  }
  const aus = new Float32Array(ZW * ZH);
  for (let y = 0; y < ZH; y++) {
    const { von, w } = gy[y];
    for (let x = 0; x < ZW; x++) {
      let s = 0;
      for (let k = 0; k < w.length; k++) s += zwischen[(von + k) * ZW + x] * w[k];
      aus[y * ZW + x] = Math.max(0, Math.min(255, Math.round(s)));
    }
  }
  return aus;
}
function rahmen(striche) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of striche) for (let i = 0; i + 1 < s.length; i += 2) {
    const x = s[i], y = s[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

/**
 * @param {number[][]} striche  je Strich flach [x0,y0,x1,y1,…] (Seiten-Pixel)
 * @returns {Float32Array} [3, 384, 384], normiert auf −1 … 1
 */
function bildAus(striche) {
  const r = rahmen(striche);
  const RAND = 10, F = 2, STIFT = 1.4 * F;   // in Seiten-Pixeln: 10 Rand, Strich 2,8 breit
  const W = Math.max(1, Math.ceil((r.x1 - r.x0 + 2 * RAND) * F));
  const H = Math.max(1, Math.ceil((r.y1 - r.y0 + 2 * RAND) * F));
  const fein = new Float32Array(W * H).fill(255);
  const punkt = (cx, cy) => {
    for (let y = Math.max(0, Math.floor(cy - STIFT)); y <= Math.min(H - 1, Math.ceil(cy + STIFT)); y++) {
      for (let x = Math.max(0, Math.floor(cx - STIFT)); x <= Math.min(W - 1, Math.ceil(cx + STIFT)); x++) {
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= STIFT * STIFT) fein[y * W + x] = 0;
      }
    }
  };
  for (const s of striche) {
    const P = [];
    for (let i = 0; i + 1 < s.length; i += 2) P.push([(s[i] - r.x0 + RAND) * F, (s[i + 1] - r.y0 + RAND) * F]);
    if (P.length === 1) punkt(P[0][0], P[0][1]);
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], [bx, by] = P[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
      for (let k = 0; k <= n; k++) punkt(ax + (bx - ax) * k / n, ay + (by - ay) * k / n);
    }
  }
  const klein = verkleinere(fein, W, H, BILD, BILD);
  const aus = new Float32Array(3 * BILD * BILD);
  for (let i = 0; i < BILD * BILD; i++) {
    const wert = klein[i] / 127.5 - 1;
    aus[i] = aus[BILD * BILD + i] = aus[2 * BILD * BILD + i] = wert;
  }
  return aus;
}

/* ══════════════════════════════════════════════════════════════════════
   ZEICHEN → TEXT

   Der Tokenizer ist ein byteweiser BPE wie bei GPT-2: jedes Byte ist auf
   ein druckbares Zeichen abgebildet, „Ġ" steht für das Leerzeichen.
   Zurück: Zeichen → Bytes → UTF-8.
   ══════════════════════════════════════════════════════════════════════ */
function byteTafel() {
  const bs = [];
  for (let b = 33; b <= 126; b++) bs.push(b);
  for (let b = 161; b <= 172; b++) bs.push(b);
  for (let b = 174; b <= 255; b++) bs.push(b);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + n); n++; }
  const zuByte = new Map();
  bs.forEach((b, i) => zuByte.set(String.fromCharCode(cs[i]), b));
  return zuByte;
}
const ZU_BYTE = byteTafel();

function woerterbuch(tokenizerJson) {
  const vokabel = tokenizerJson.model?.vocab ? tokenizerJson.model.vocab : {};
  const zuText = [];
  for (const [t, id] of Object.entries(vokabel)) zuText[id] = t;
  const besonders = new Set();
  for (const a of (tokenizerJson.added_tokens || [])) { zuText[a.id] = a.content; if (a.special) besonders.add(a.id); }
  return { zuText, besonders };
}

function zurueck(ids, wb) {
  const zeichen = ids.filter(id => !wb.besonders.has(id)).map(id => wb.zuText[id] || '').join('');
  const bytes = [];
  for (const z of zeichen) { const b = ZU_BYTE.get(z); if (b !== undefined) bytes.push(b); }
  return Buffer.from(bytes).toString('utf8');
}

/* Das Modell setzt zwischen jedes Zeichen ein Leerzeichen („f ( x ) = 1 5").
   Weg damit – ausser nach einem Befehl vor einem Buchstaben („\cdot t"),
   dort trennt es den Befehl vom Namen. */
function aufraeumen(latex) {
  let s = String(latex || '').trim().replace(/\s+/g, ' ');
  s = s.replace(/ (?=.)/g, (m, i) => {
    const vorher = s.slice(0, i), nachher = s.slice(i + 1);
    return /\\[a-zA-Z]+$/.test(vorher) && /^[a-zA-Z0-9]/.test(nachher) ? ' ' : '';
  });
  return s;
}

/* ══════════════════════════════════════════════════════════════════════
   LESEN
   ══════════════════════════════════════════════════════════════════════ */
let sitzung = null;   // { enc, dec, wb, start, ende, ort }

async function lade(ordner) {
  if (sitzung && sitzung.ordner === ordner) return sitzung;
  const ort = require('onnxruntime-node');
  const json = (n) => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8'));
  const cfg = json('config.json'), gen = json('generation_config.json');
  const optionen = { graphOptimizationLevel: 'all' };
  const enc = await ort.InferenceSession.create(path.join(ordner, 'onnx', 'encoder_model.onnx'), optionen);
  const dec = await ort.InferenceSession.create(path.join(ordner, 'onnx', 'decoder_model.onnx'), optionen);
  sitzung = {
    ordner, ort, enc, dec, wb: woerterbuch(json('tokenizer.json')),
    start: gen.decoder_start_token_id ?? cfg.decoder_start_token_id ?? 2,
    ende: gen.eos_token_id ?? cfg.eos_token_id ?? 2
  };
  return sitzung;
}

/**
 * @param {string} ordner        wo das Modell liegt
 * @param {number[][]} striche   je Strich flach [x0,y0,…]
 * @returns {Promise<{latex:string, roh:string, sicher:number, schwach:number, ms:number}>}
 */
async function lies(ordner, striche) {
  const s = await lade(ordner);
  const t0 = Date.now();
  const { ort } = s;
  const e = await s.enc.run({ [s.enc.inputNames[0]]: new ort.Tensor('float32', bildAus(striche), [1, 3, BILD, BILD]) });
  const versteckt = e[s.enc.outputNames[0]];
  const ids = [s.start];
  const wahrsch = [];
  for (let i = 0; i < MAX_ZEICHEN; i++) {
    const feeds = {};
    for (const n of s.dec.inputNames) {
      if (n === 'input_ids') feeds[n] = new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
      else if (n === 'encoder_hidden_states') feeds[n] = versteckt;
      else if (n === 'encoder_attention_mask') feeds[n] = new ort.Tensor('int64', new BigInt64Array(versteckt.dims[1]).fill(1n), [1, versteckt.dims[1]]);
    }
    const o = await s.dec.run(feeds);
    const lg = o.logits || o[s.dec.outputNames[0]];
    const V = lg.dims[2], ab = (ids.length - 1) * V;
    let bestes = 0, hoechst = -Infinity;
    for (let k = 0; k < V; k++) { const v = lg.data[ab + k]; if (v > hoechst) { hoechst = v; bestes = k; } }
    let summe = 0;
    for (let k = 0; k < V; k++) summe += Math.exp(lg.data[ab + k] - hoechst);
    wahrsch.push(1 / summe);
    if (bestes === s.ende) break;
    ids.push(bestes);
  }
  const roh = zurueck(ids.slice(1), s.wb);
  const sicher = wahrsch.length ? Math.exp(wahrsch.reduce((a, p) => a + Math.log(p), 0) / wahrsch.length) : 0;
  return { latex: aufraeumen(roh), roh, sicher, schwach: wahrsch.length ? Math.min(...wahrsch) : 0, ms: Date.now() - t0 };
}

module.exports = { istDa, ladeHerunter, lies, bildAus, aufraeumen, zurueck, woerterbuch, GESAMT_BYTES: DATEIEN.reduce((s, d) => s + (d.groesse || 0), 0) };
