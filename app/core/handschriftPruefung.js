'use strict';

/* ══════════════════════════════════════════════════════════════════════
   HANDSCHRIFT: KANN DAS SO STIMMEN?

   Prüft den gelesenen Text einer Seite auf Widersprüche – mit Rechnen,
   nicht mit einer KI: ohne Netz, ohne Kosten, immer gleich.

   >>> Das Gelesene wird NIE geändert <<<
   Weicht eine Zeile ab, kann das zwei Dinge sein: das Modell hat sich
   verlesen (7410 statt 1410), oder der Schreiber hat sich verrechnet. Das
   weiss hier niemand. Deshalb kommt nur ein HINWEIS heraus – mit Grund und
   gerechnetem Wert –, und der Text bleibt, wie er gelesen wurde. Eine
   „Verbesserung" würde ausgerechnet die Fehler wegbügeln, die ein Lehrer
   sehen möchte.

   Was geprüft wird:
     · Gleichungsketten  a = b = c   Jede Seite, die sich ausrechnen lässt,
                         wird mit der nächsten verglichen. „3·470 Ω = 7410 Ω"
                         ergibt 1410 Ω und wird gemeldet.
     · Einheiten         0,0046 A = 1,6 mA  stimmt nicht (4,6 mA); Strom
                         gleich Widerstand ist Unsinn.
     · Nummern           1.10, 1.19, 1.18: die Reihenfolge läuft rückwärts.
                         Lücken sind erlaubt – nicht jede Aufgabe wird gemacht.

   Was NICHT geprüft wird, bleibt still: Ist etwas nicht auszurechnen
   (unbekannte Grösse, Text, Mengen), gibt es keinen Hinweis. Lieber ein
   Fehler zu wenig als einer, der nicht stimmt – jeder falsche Alarm macht
   alle richtigen unglaubwürdig.

   Toleranz: ein Ergebnis darf um die Rundung abweichen, die es selbst
   zeigt. „564" darf nicht „561" sein (3 von 564 sind mehr als die halbe
   Stelle), „213,14" darf 213,1395 sein.

   Eingabe: Zeilen mit Text, wie die Erkennung ihn liefert – gerne LaTeX
   zwischen $...$ ($\frac{a}{b}$, \cdot, \Omega).
   ══════════════════════════════════════════════════════════════════════ */

(function (global) {
  const BS = String.fromCharCode(92);          // Rückstrich: nie als Literal schreiben

  // ── Einheiten ─────────────────────────────────────────────────────────
  // Grundgrössen: V, A, m, s. Ω = V/A, W = V·A, L = 1e-3 m³ (wird nur als Liter geführt)
  // d)  7.19  3.  2)  $F_2$  – eine Marke am Zeilenanfang, auf die kein „=" folgt
  const ABSCHNITT = /^\s*(\$?)\s*(?:[A-Za-z]_?\{?\d+\}?|\d+(?:\.\d+)*\.?|[a-z]\)|\d+\))\s*\1(?=\s|$)(?!\s*[=≈])/;
  const RUECKWAERTS_MAX = 5;                   // so weit darf eine Nummer zurückfallen, ohne dass es ein neuer Abschnitt ist

  const EINHEIT = {
    'V': { dim: { V: 1 } }, 'A': { dim: { A: 1 } },
    'Ω': { dim: { V: 1, A: -1 } }, 'W': { dim: { V: 1, A: 1 } },
    's': { dim: { s: 1 } }, 'm': { dim: { m: 1 } }, 'L': { dim: { L: 1 } }
  };
  const VORSATZ = { k: 1e3, M: 1e6, m: 1e-3, 'µ': 1e-6, u: 1e-6, c: 1e-2 };

  function einheitVon(wort) {
    if (EINHEIT[wort]) return { faktor: 1, dim: EINHEIT[wort].dim, name: wort };
    if (wort.length >= 2 && VORSATZ[wort[0]] && EINHEIT[wort.slice(1)]) {
      // „cm" ist ein Zentimeter, „cV" gibt es nicht
      if (wort[0] === 'c' && wort.slice(1) !== 'm') return null;
      return { faktor: VORSATZ[wort[0]], dim: EINHEIT[wort.slice(1)].dim, name: wort };
    }
    return null;
  }

  function dimGleich(a, b) {
    const k = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const n of k) if ((a[n] || 0) !== (b[n] || 0)) return false;
    return true;
  }
  function dimMal(a, b, vz) {
    const r = {};
    for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const w = (a[n] || 0) + vz * (b[n] || 0);
      if (w) r[n] = w;
    }
    return r;
  }
  function dimName(d) {
    for (const [n, e] of Object.entries(EINHEIT)) if (dimGleich(d, e.dim)) return n;
    return '';
  }

  // ── Text → Rechnung ───────────────────────────────────────────────────
  /** Holt die geschweiften Klammern eines LaTeX-Befehls ab Position i. */
  function gruppe(s, i) {
    if (s[i] !== '{') return null;
    let tiefe = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === '{') tiefe++;
      else if (s[j] === '}' && --tiefe === 0) return { inhalt: s.slice(i + 1, j), ende: j + 1 };
    }
    return null;
  }

  function normalisiere(roh) {
    let s = String(roh || '');
    s = s.replace(/\$/g, ' ');
    // \frac{a}{b} → ((a)/(b)), von innen nach aussen
    for (let n = 0; n < 8; n++) {
      const i = s.lastIndexOf(BS + 'frac');
      if (i < 0) break;
      const z = gruppe(s, i + 5), nenn = z ? gruppe(s, z.ende) : null;
      if (!z || !nenn) { s = s.slice(0, i) + ' ' + s.slice(i + 5); continue; }
      s = s.slice(0, i) + '((' + z.inhalt + ')/(' + nenn.inhalt + '))' + s.slice(nenn.ende);
    }
    const ersatz = [
      [BS + 'cdot', '*'], [BS + 'times', '*'], [BS + 'div', '/'], [BS + 'Omega', 'Ω'], [BS + 'mu', 'µ'],
      [BS + 'approx', '≈'], [BS + 'quad', ' '], [BS + 'qquad', ' '], [BS + ',', ' '], [BS + ';', ' '], [BS + ' ', ' '],
      [BS + 'rightarrow', '→'], [BS + 'left', ''], [BS + 'right', ''], [BS + 'mathrm', ''], [BS + 'text', ''],
      [BS + '[', ' '], [BS + ']', ' '], [BS + '(', ' '], [BS + ')', ' '], ['·', '*'], ['×', '*'], ['−', '-'], ['–', '-'], ['÷', '/']
    ];
    for (const [von, nach] of ersatz) s = s.split(von).join(nach);
    // Hochgestellt und tiefgestellt: R_{23} → R_23, x^{2} → x^2; der Rest der Klammern fällt weg
    s = s.replace(/_\{([^{}]*)\}/g, (m, a) => '_' + a.replace(/\s+/g, ''));
    s = s.replace(/\^\{([^{}]*)\}/g, (m, a) => '^' + a.replace(/\s+/g, ''));
    s = s.replace(/[{}]/g, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }

  /** Zerlegt einen Ausdruck in Zeichen. Liefert null, wenn etwas Unbekanntes darin steht. */
  function zerlege(s) {
    const t = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === ' ') { i++; continue; }
      let m;
      if ((m = /^\d+(?:[.,]\d+)?/.exec(s.slice(i)))) {
        t.push({ art: 'zahl', text: m[0], wert: parseFloat(m[0].replace(',', '.')),
                 stellen: (m[0].split(/[.,]/)[1] || '').length });
        i += m[0].length; continue;
      }
      if ((m = /^[A-Za-zΩΔµ]+(?:_[A-Za-z0-9]+)?/.exec(s.slice(i)))) {
        t.push({ art: 'wort', text: m[0] }); i += m[0].length; continue;
      }
      if ('+-*/^()'.includes(c)) { t.push({ art: 'op', text: c }); i++; continue; }
      return null;
    }
    return t;
  }

  /**
   * Rechnet einen Ausdruck aus. Ergebnis { v, dim, rein, stellen } oder null.
   *   rein    jede Zahl in einer Summe oder einem Nenner hatte eine Einheit
   *           – nur dann sagt die Einheit des Ergebnisses etwas
   *   aufl    Auflösung (in der Grundeinheit), wenn das ganze Ergebnis EINE geschriebene
   *           Zahl war: 12,1 mA lösen auf 0,0001 A auf
   */
  function rechne(tokens, merker) {
    let p = 0;
    const fehler = new Error('x');
    const peek = () => tokens[p];
    const nimm = () => tokens[p++];

    function summe() {
      let a = produkt();
      while (peek() && peek().art === 'op' && (peek().text === '+' || peek().text === '-')) {
        const op = nimm().text, b = produkt();
        if (a.dim && b.dim && !dimGleich(a.dim, b.dim) && a.rein && b.rein) { a = { v: NaN, dim: null, rein: false, merker: a.merker || b.merker, unsinn: 'Summe mit verschiedenen Einheiten' }; continue; }
        a = { merker: a.merker || b.merker, v: op === '+' ? a.v + b.v : a.v - b.v, dim: a.dim && b.dim && dimGleich(a.dim, b.dim) ? a.dim : (a.dim && !Object.keys(a.dim).length ? b.dim : a.dim),
              rein: a.rein && b.rein, unsinn: a.unsinn || b.unsinn };
      }
      return a;
    }
    function produkt() {
      let a = potenz();
      for (;;) {
        const t = peek();
        if (t && t.art === 'op' && (t.text === '*' || t.text === '/')) {
          nimm();
          const b = potenz();
          const mal = t.text === '*';
          const unrein = (!mal && !b.rein);   // durch eine Zahl ohne Einheit: Einheit des Ergebnisses unklar
          a = { merker: a.merker || b.merker, v: mal ? a.v * b.v : a.v / b.v, dim: dimMal(a.dim || {}, b.dim || {}, mal ? 1 : -1),
                rein: a.rein && b.rein && !unrein, unsinn: a.unsinn || b.unsinn };
        } else break;
      }
      return a;
    }
    function potenz() {
      const a = atom();
      if (peek() && peek().art === 'op' && peek().text === '^') {
        nimm();
        let neg = false;
        if (peek() && peek().text === '-') { nimm(); neg = true; }
        const e = nimm();
        if (!e || e.art !== 'zahl') throw fehler;
        const x = neg ? -e.wert : e.wert;
        const dim = {};
        for (const [n, w] of Object.entries(a.dim || {})) dim[n] = w * x;
        return { v: Math.pow(a.v, x), dim, rein: a.rein, merker: a.merker, unsinn: a.unsinn };
      }
      return a;
    }
    function atom() {
      const t = nimm();
      if (!t) throw fehler;
      if (t.art === 'op' && t.text === '-') { const a = atom(); return { ...a, v: -a.v }; }
      if (t.art === 'op' && t.text === '(') {
        const a = summe();
        const z = nimm();
        if (!z || z.text !== ')') throw fehler;
        return a;
      }
      if (t.art === 'zahl') {
        const n = peek();
        if (n && n.art === 'wort') {
          const e = einheitVon(n.text);
          if (e) { nimm(); return { v: t.wert * e.faktor, dim: e.dim, rein: true, aufl: Math.pow(10, -t.stellen) * e.faktor, roh: t.wert }; }
          throw fehler;                                  // „2x", „5 min": nicht auszurechnen
        }
        return { v: t.wert, dim: {}, rein: false, aufl: Math.pow(10, -t.stellen), roh: t.wert };
      }
      if (t.art === 'wort') {
        const m = merker && merker.get(t.text);
        if (!m) throw fehler;                             // unbekannte Grösse: nicht prüfbar
        return { v: m.v, dim: m.dim, rein: m.rein, merker: true };
      }
      throw fehler;
    }

    try {
      const r = summe();
      if (p !== tokens.length) return null;
      if (!Number.isFinite(r.v)) return r.unsinn ? { unsinn: r.unsinn } : null;
      // Eine einzelne geschriebene Zahl behält ihre Stellen
      const nurZahl = tokens.filter(x => x.art !== 'op').length <= 2 && tokens.filter(x => x.art === 'zahl').length === 1;
      return { v: r.v, dim: r.dim || {}, rein: r.rein, aufl: nurZahl ? r.aufl : null, roh: nurZahl ? r.roh : null, merker: !!r.merker, unsinn: r.unsinn };
    } catch (e) {
      if (e === fehler) return null;
      throw e;
    }
  }

  // ── Kette a = b = c prüfen ────────────────────────────────────────────
  /* Ein gerechneter Wert wird so genau gezeigt wie der geschriebene, gegen den er steht:
     „ausgerechnet 213, geschrieben 273,14" verriet nicht, dass 213,14 gemeint ist. */
  function kuerze(v, aufl) {
    if (v === 0) return '0';
    const a = Math.abs(v);
    let stellen = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6;
    if (aufl != null && aufl > 0) stellen = Math.max(stellen, Math.min(6, Math.round(-Math.log10(aufl))));
    let s = v.toFixed(stellen);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s.replace('.', ',');
  }
  function mitEinheit(w, aufl) {
    const n = w.rein ? dimName(w.dim) : '';
    return kuerze(w.v, aufl != null ? aufl : w.aufl) + (n ? ' ' + n : '');
  }

  /* Ein Ergebnis darf um die Rundung abweichen, die es selbst zeigt: gut die
     halbe letzte Stelle. Anderthalb Stellen waren zu grosszuegig - "7 * 4 = 29"
     ging damit durch (1 von 29 sind 3 %). Dazu ein Mindestmass von 0,2 %. */
  function toleranz(w, ungefaehr) {
    const abs = w.aufl == null ? 0 : 0.6 * w.aufl;
    const rel = Math.max(abs / Math.max(Math.abs(w.v), 1e-12), 0.002);
    return ungefaehr ? Math.max(rel, 0.03) : rel;
  }

  /**
   * @param {Array<{id:string, text:string}>} zeilen  in Lesereihenfolge
   * @returns {Array<{zeileId:string, art:string, stufe:string, text:string}>}
   */
  function pruefe(zeilen) {
    const hinweise = [];
    const merker = new Map();                 // Name → { v, dim, rein } aus früheren Zeilen
    let letzteNummer = null;
    let nr = 0;                               // die wievielte Zeile – für „eben erst ausgerechnet"

    for (const z of Array.isArray(zeilen) ? zeilen : []) {
      if (!z || typeof z.text !== 'string') continue;
      nr++;

      // ── Nummern: 1.10, 1.19, 1.18 ────────────────────────────────────
      const nm = /^\s*(?:\$)?(\d+)\.(\d+)(?!\d|\s*[=+*\/-]|\s*(?:[kMmµuc]?[ΩVAWsmL])(?![A-Za-z]))/.exec(z.text);
      if (nm) {
        const nr = [Number(nm[1]), Number(nm[2])];
        /* Nur ein kleiner Sprung rückwärts fällt auf: 1.19, 1.18 ist ein
           Verlesen oder Vertauschen. Von 1.19 zurück auf 1.8 ist ein neuer
           Abschnitt (erst die Hausübung, dann die Lösung), und dieselbe
           Nummer zweimal kommt ständig vor (1.21 a, 1.21 b). Beides wäre
           ein falscher Alarm. */
        if (letzteNummer && letzteNummer[0] === nr[0] && nr[1] < letzteNummer[1] && letzteNummer[1] - nr[1] <= RUECKWAERTS_MAX) {
          hinweise.push({ zeileId: z.id, art: 'nummer', stufe: 'hinweis',
            text: `Die Nummer ${nr.join('.')} steht nach ${letzteNummer.join('.')} – die Reihenfolge läuft rückwärts.` });
        }
        letzteNummer = nr;
      }

      /* ── Ein neuer Abschnitt vergisst die Werte ──────────────────────
         „d) w = 7 cm" nach „a) w = 5,67 m", „F_2 …" nach „F_1 …": neue Teilaufgabe,
         neue Werte. Ohne das hielt die Prüfung beides für einen Widerspruch. Erkannt
         wird eine Marke am Zeilenanfang, auf die kein Gleichheitszeichen folgt. */
      if (ABSCHNITT.test(z.text)) merker.clear();

      // ── Gleichungsketten ─────────────────────────────────────────────
      /* Eine Zeile kann mehrere Rechnungen tragen: „$U_0=10V$ $R_1=10Ω$" sind
         zwei, keine Kette U_0 = 10 V R_1 = 10 Ω. Jede $...$-Gruppe und jede
         Textzeile wird für sich geprüft. */
      const stuecke = [];
      for (const zeile of z.text.split(/\r?\n/)) {
        const m = zeile.match(/\$[^$]*\$/g);
        if (m) stuecke.push(...m); else stuecke.push(zeile);
      }
      for (const stueck of stuecke) pruefeKette(stueck, z, merker, hinweise, nr);
    }
    return hinweise;
  }

  function pruefeKette(text, z, merker, hinweise, nr) {
    {
      const roh = normalisiere(text);
      if (!roh.includes('=') && !roh.includes('≈')) return;
      const teile = roh.split(/(=|≈)/);
      const seiten = [], zeichen = [];
      for (let i = 0; i < teile.length; i += 2) { seiten.push(teile[i]); if (teile[i + 1]) zeichen.push(teile[i + 1]); }
      if (seiten.length < 2) return;

      // Vorsilben wie „1." oder „a)" vor der ersten Seite sind keine Rechnung
      seiten[0] = seiten[0].replace(/^\s*(?:\d+[.)]|[a-zA-Z]\))\s+/, '');

      /* „1/R_23 = …" legt R_23 fest, nur eben als Kehrwert. So steht es bei jeder
         Parallelschaltung, und die Zeile darunter („R_23 = 213,14 Ω") ist genau die,
         in der sich die Erkennung im echten Lauf verlas (273 statt 213). */
      const kehr = /^\s*\(\(\s*1\s*\)\/\(\s*([A-Za-zΔ](?:_[A-Za-z0-9]+)?)\s*\)\)\s*$/.exec(seiten[0]);

      const werte = seiten.map(s => {
        const t = zerlege(s);
        return t?.length ? rechne(t, merker) : null;
      });
      const links = /^\s*[A-Za-zΔ](?:_[A-Za-z0-9]+)?\s*$/.test(seiten[0]) ? seiten[0].trim()
                  : (kehr ? kehr[1] : null);
      /* Was links allein steht, wird HIER festgelegt: ein Wert aus einer früheren Zeile darf nicht
         dagegen geprüft werden. „I_ges = 0" (erster Fall) und „I_ges = 0,0115 A" (zweiter) sind
         keine Widersprüche, sondern zwei Aufgaben mit demselben Namen. */
      /* Ausnahme: ist der Wert EBEN ERST ausgerechnet worden (höchstens zwei Zeilen
         vorher), ist es dieselbe Grösse – dann muss das neue Ergebnis dazu passen.
         Weiter zurück kann es eine andere Aufgabe mit demselben Namen sein. */
      const frisch = links && !kehr ? merker.get(links) : null;
      if (frisch && nr - frisch.zeile >= 1 && nr - frisch.zeile <= 2) {
        const w = [...werte.slice(1)].reverse().find(x => x && !x.unsinn);
        if (w && (!w.rein || !frisch.rein || dimGleich(w.dim, frisch.dim))) {
          /* „p = 18 cm" und zwei Zeilen später „p = 18": dieselbe Zahl, nur ohne
             Einheit. Verglichen wird deshalb auch die Zahl, wie sie dasteht. */
          const tol = toleranz(w, false);
          const weicht = (a, b) => a == null || b == null || Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-12) > tol;
          const passt = !weicht(w.v, frisch.v) || !weicht(w.roh, frisch.v) || !weicht(w.v, frisch.roh) || !weicht(w.roh, frisch.roh);
          if (!passt) {
            hinweise.push({ zeileId: z.id, art: 'rechnung', stufe: 'unsicher',
              text: `${links} wurde gerade eben als ${mitEinheit(frisch, w.aufl)} ausgerechnet, hier steht ${mitEinheit(w)}.`,
              gerechnet: frisch.v, geschrieben: w.v });
          }
        }
      }
      if (links) werte[0] = null;

      // Je zwei benachbarte, auszurechnende Seiten müssen übereinstimmen
      let vorher = null, vorherNr = -1;
      for (let i = 0; i < werte.length; i++) {
        const w = werte[i];
        if (!w) continue;
        if (w.unsinn) {
          hinweise.push({ zeileId: z.id, art: 'einheit', stufe: 'passt-nicht', text: `In der Rechnung werden ${w.unsinn.toLowerCase()} zusammengezählt.` });
          continue;
        }
        if (vorher) {
          const ung = zeichen.slice(vorherNr, i).includes('≈');
          const schreib = w.aufl != null ? w : (vorher.aufl != null ? vorher : w);
          const tol = toleranz(schreib, ung);
          const nenner = Math.max(Math.abs(w.v), Math.abs(vorher.v), 1e-12);
          const beideRein = w.rein && vorher.rein;
          if (beideRein && !dimGleich(w.dim, vorher.dim)) {
            hinweise.push({ zeileId: z.id, art: 'einheit', stufe: 'passt-nicht',
              text: `Die Einheiten passen nicht: ${mitEinheit(vorher)} und ${mitEinheit(w)} werden gleichgesetzt.` });
          } else if (Math.abs(w.v - vorher.v) / nenner > tol) {
            const gerechnet = vorher.aufl == null ? vorher : w;     // die Seite, die gerechnet wurde
            const geschrieben = gerechnet === vorher ? w : vorher;
            const stufe = (vorher.merker || w.merker) ? 'unsicher' : 'passt-nicht';
            hinweise.push({ zeileId: z.id, art: 'rechnung', stufe,
              text: `Die Rechnung ergibt ${mitEinheit(gerechnet, geschrieben.aufl)}, geschrieben steht ${mitEinheit(geschrieben)}`
                    + (stufe === 'unsicher' ? ' (mit Werten aus früheren Zeilen).' : '.'),
              gerechnet: gerechnet.v, geschrieben: geschrieben.v });
          }
        }
        vorher = w; vorherNr = i;
      }

      // Ein Name = Ergebnis ist ab jetzt bekannt: das letzte auszurechnende Stück der Kette
      if (links) {
        const letzte = [...werte].reverse().find(w => w && !w.unsinn);
        if (letzte && kehr) merker.set(links, { v: 1 / letzte.v, dim: dimMal({}, letzte.dim || {}, -1), rein: letzte.rein, zeile: nr });
        else if (letzte) merker.set(links, { v: letzte.v, dim: letzte.dim, rein: letzte.rein, zeile: nr, roh: letzte.roh });
      }
    }
  }

  global.HandschriftPruefung = { pruefe, normalisiere };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HandschriftPruefung;
})(typeof window !== 'undefined' ? window : globalThis);
