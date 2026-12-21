'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DAS WÖRTERBUCH DER SCHÖNEN SCHRIFT

   Die Erkennung von Windows liest Wörter falsch und klebt eng geschriebene
   Wörter zusammen („Nichtalle", „suppongoche"). Ein Wörterbuch hilft beim
   Entscheiden: welche Lesart ist ein Wort, und ergibt eine Trennung zwei
   Wörter (core/schoeneSchriftRechnung.js, waehleLesart, verbessereGrenzen).

   Mitgeliefert für Deutsch, Englisch, Italienisch (src/woerterbuch/*.js,
   gebaut von scripts/baue-woerterbuch.js aus FrequencyWords, CC BY-SA 4.0).
   Geladen wird nur das der eingestellten Sprache, beim ersten Gebrauch
   (sorge) – je etwa 4 MB, das soll den Start nicht bremsen.

   Der RANG eines Wortes ist seine Stelle in der Häufigkeitsliste: 1 = das
   häufigste. 0 = unbekannt.
   ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  const listen = {};             // Sprache → Map(Wort → Rang)
  const laedt = {};              // Sprache → true, solange das Skript lädt

  /** Vom Datenskript gerufen: die Wörter, eins je Zeile, nach Häufigkeit */
  function lade(sprache, text) {
    const m = new Map();
    let rang = 0;
    for (const w of String(text).split('\n')) { rang++; if (w && !m.has(w)) m.set(w, rang); }
    listen[sprache] = m;
    delete laedt[sprache];
  }

  /** In der App: lädt das Wörterbuch der Sprache, falls noch nicht da (Skript, wegen der CSP kein fetch) */
  function sorge(sprache) {
    if (!sprache || listen[sprache] || laedt[sprache] || typeof document === 'undefined') return;
    if (!['de', 'en', 'it'].includes(sprache)) return;
    laedt[sprache] = true;
    const s = document.createElement('script');
    s.src = 'woerterbuch/' + sprache + '.js';
    s.onerror = () => { delete laedt[sprache]; };
    document.head.appendChild(s);
  }

  const hat = (sprache) => !!listen[sprache];

  /** Klein und ohne Satzzeichen an den Rändern („Haus," → „haus") */
  function normal(wort) {
    return String(wort || '').toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  }

  /** Rang des Wortes, genau so geschrieben (ohne Ränder, klein) – 0 = unbekannt */
  function rang(wort, sprache) {
    const m = listen[sprache];
    if (!m) return 0;
    return m.get(normal(wort)) || 0;
  }

  /* Teile einer Zusammensetzung müssen gebräuchlich sein: die Liste hat
     350 000 Wörter samt Seltenem und Tippfehlern, aus zwei beliebigen davon
     liess sich fast jeder Buchstabensalat bauen („wondler", „spannun",
     „potentiameter" galten am Prüfstand als Wort). */
  const TEIL_RANG = 50000, TEIL_LAENGE = 4;

  /**
   * Ist das ein Wort? Auch Zahlen, Bindestrich-Wörter („parlare-si"),
   * „l'acqua" und – nur im Deutschen – Zusammensetzungen aus zwei
   * gebräuchlichen Wörtern („Nullstelle" = null + stelle, auch mit Fugen-s).
   * @param extra  optional ein Set weiterer bekannter Wörter (klein), z. B. aus dem Heft
   */
  function kennt(wort, sprache, extra) {
    const n = normal(wort);
    if (!n) return true;                         // nur Satzzeichen – darüber entscheidet das Wörterbuch nicht
    if (/^\p{N}+([.,:]\p{N}+)*$/u.test(n)) return true;
    const m = listen[sprache];
    const da = (x) => !!(x && ((m && m.has(x)) || (extra && extra.has(x))));
    if (da(n)) return true;
    if (n.includes('-')) return n.split('-').every(t => !t || da(t));
    const apo = n.split(/['’]/);
    if (apo.length === 2 && apo[0].length <= 3 && da(apo[1])) return true;
    if (sprache === 'de' && n.length >= 2 * TEIL_LAENGE) {
      const teil = (x) => x.length >= TEIL_LAENGE && ((extra && extra.has(x)) || ((m && m.get(x)) || Infinity) <= TEIL_RANG);
      for (let i = TEIL_LAENGE; i <= n.length - TEIL_LAENGE; i++) {
        const a = n.slice(0, i), b = n.slice(i);
        if (teil(b) && (teil(a) || (a.endsWith('s') && teil(a.slice(0, -1))))) return true;
      }
    }
    return false;
  }

  /**
   * Wie sicher ist das ein Wort? (core/schoeneSchriftRechnung.js, waehleLesart)
   *   3 gebräuchlich (Rang bis GEMEIN), eine Zahl, nur Satzzeichen oder ein Wort aus `extra` (dem Heft)
   *   2 steht im Wörterbuch, aber selten – dort stehen auch Tippfehler
   *   1 zusammengesetzt (kennt), 0 unbekannt
   */
  const GEMEIN = 60000;
  function klasse(wort, sprache, extra) {
    const n = normal(wort);
    if (!n || /^\p{N}+([.,:]\p{N}+)*$/u.test(n) || (extra && extra.has(n))) return 3;
    const r = rang(wort, sprache);
    if (r) return r <= GEMEIN ? 3 : 2;
    return kennt(wort, sprache, extra) ? 1 : 0;
  }

  const api = { lade, sorge, hat, rang, kennt, klasse, normal };
  global.Woerterbuch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
