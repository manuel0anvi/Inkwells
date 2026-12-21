/**
 * Liest die .jrnl von Inkwells Rust (src/jrnl.rs, dort steht der Aufbau).
 * Die Striche stehen darin binär – je Punkt der Schritt vom vorigen in
 * Hundertsteln –, alles andere ist das JSON von v2 ohne inkStrokes.
 * Heraus kommt dasselbe Objekt, das JSON.parse aus einer alten Datei macht.
 *
 *   Jrnl.istNeu(bytes)        fängt die Datei mit "INKW" an?
 *   Jrnl.kopf(bytes)          { id, name, color, defaultBg, pageCount } aus
 *                             den ersten Bytes, ohne Entpacken (oder null)
 *   await Jrnl.lesen(bytes)   das ganze Heft
 */
const Jrnl = (() => {
  const FORMAT = 1;
  const MARKER = 1, RADIERER = 2, DRUCK = 4, FARBE = 8, BREITE = 16, PFAD = 32, MEHR = 64;
  const KAPUTT = 'Heft beschädigt';

  function istNeu(b) {
    return b && b.length >= 4 && b[0] === 0x49 && b[1] === 0x4e && b[2] === 0x4b && b[3] === 0x57;
  }

  // Zahlen über 2^31 kommen vor (Schritte als Zickzack): darum malnehmen statt schieben
  function leser(b, at) {
    const r = {
      at,
      byte() {
        if (r.at >= b.length) throw new Error(KAPUTT);
        return b[r.at++];
      },
      zahl() {
        let n = 0, mal = 1;
        for (let i = 0; i < 10; i++) {
          const c = r.byte();
          n += (c & 0x7f) * mal;
          if (!(c & 0x80)) return n;
          mal *= 128;
        }
        throw new Error(KAPUTT);
      },
      mitVorzeichen() {
        const n = r.zahl();
        return n % 2 ? -(n + 1) / 2 : n / 2;
      },
      json() {
        const n = r.zahl();
        if (r.at + n > b.length) throw new Error(KAPUTT);
        const text = new TextDecoder().decode(b.subarray(r.at, r.at + n));
        r.at += n;
        return JSON.parse(text);
      }
    };
    return r;
  }

  function nachMagie(b) {
    if (!istNeu(b)) throw new Error(KAPUTT);
    const r = leser(b, 4);
    if (r.byte() > FORMAT) throw new Error('Heft aus einer neueren Fassung von Inkwells');
    return r;
  }

  function kopf(b) {
    try { return nachMagie(b).json(); } catch (e) { return null; }
  }

  async function entpacken(b) {
    const strom = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(strom).arrayBuffer());
  }

  const zahl = q => q / 100;

  // Wie Stroke::into_value in jrnl.rs: path, color, width, isHL, isEraser, dann die übrigen Felder
  function strich(r) {
    const f = r.byte();
    let farbe = null, breite = null, mehr, pfad = null;
    if (f & FARBE) farbe = (r.byte() << 16) | (r.byte() << 8) | r.byte();
    if (f & BREITE) breite = r.mitVorzeichen();
    if (f & MEHR) mehr = r.json();
    const druck = !!(f & DRUCK);
    if (f & PFAD) {
      const n = r.zahl();
      pfad = new Array(n);
      let x = 0, y = 0, p = 0;
      for (let i = 0; i < n; i++) {
        x += r.mitVorzeichen();
        y += r.mitVorzeichen();
        if (druck) {
          p += r.mitVorzeichen();
          pfad[i] = { x: zahl(x), y: zahl(y), p: zahl(p) };
        } else {
          pfad[i] = { x: zahl(x), y: zahl(y) };
        }
      }
    }
    if (mehr !== undefined && (mehr === null || typeof mehr !== 'object' || Array.isArray(mehr))) return mehr;
    const s = {};
    if (pfad) s.path = pfad;
    if (farbe !== null) s.color = '#' + farbe.toString(16).padStart(6, '0');
    if (breite !== null) s.width = zahl(breite);
    s.isHL = !!(f & MARKER);
    s.isEraser = !!(f & RADIERER);
    return mehr ? Object.assign(s, mehr) : s;
  }

  function heftIn(v) {
    return v && Array.isArray(v.notebooks) && v.notebooks.length ? v.notebooks[0] : v;
  }

  async function lesen(b) {
    const r = nachMagie(b);
    const n = r.zahl();
    r.at += n;
    if (r.at > b.length) throw new Error(KAPUTT);
    const inhalt = await entpacken(b.subarray(r.at));
    const s = leser(inhalt, 0);
    const v = s.json();
    const seiten = (heftIn(v) && Array.isArray(heftIn(v).pages)) ? heftIn(v).pages : [];
    if (s.zahl() !== seiten.length) throw new Error(KAPUTT);
    for (const seite of seiten) {
      const m = s.zahl();
      if (!m) continue;
      const striche = new Array(m - 1);
      for (let i = 0; i < m - 1; i++) striche[i] = strich(s);
      if (seite && typeof seite === 'object') seite.inkStrokes = striche;
    }
    return v;
  }

  return { istNeu, kopf, lesen };
})();

if (typeof module !== 'undefined') module.exports = Jrnl;
