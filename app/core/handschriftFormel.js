'use strict';

/* ══════════════════════════════════════════════════════════════════════
   HANDSCHRIFT: FORMELN SO ZEIGEN, WIE MAN SIE SCHREIBT

   Die Erkennung liefert Formeln als LaTeX zwischen $…$ – genau, aber für
   Menschen unlesbar: „$R_{23} = \frac{43}{9165}$". Zwei Wege daraus:

     teile(text)   zerlegt den Text in Schrift und Formeln. Die Oberfläche
                   setzt die Formeln dann mit KaTeX (ui/handschriftSeite.js),
                   so wie sie im Heft stehen: mit Bruchstrich, Wurzel, Index.
     alsText(text) macht daraus eine lesbare Zeile ohne LaTeX: „R₂₃ = 43/9165".
                   Für Stellen, an denen kein Formelsatz geht – der Ausschnitt
                   in der Suche, die Hinweise, das Kopieren.

   Reine Funktionen, kein DOM. Was nicht bekannt ist, verliert nur seinen
   Rückstrich – lieber „mathrm" als ein verschluckter Teil der Formel.
   ══════════════════════════════════════════════════════════════════════ */

(function (global) {
  const RS = String.fromCharCode(92);

  // ── Zerlegen in Schrift und Formeln ───────────────────────────────────
  /** @returns {Array<{art:'text'|'formel', inhalt:string, block?:boolean}>} */
  function teile(text) {
    const s = String(text == null ? '' : text);
    const aus = [];
    let i = 0, puffer = '';
    const schiebe = () => { if (puffer) { aus.push({ art: 'text', inhalt: puffer }); puffer = ''; } };
    while (i < s.length) {
      if (s[i] === RS && s[i + 1] === '$') { puffer += '$'; i += 2; continue; }   // \$ ist ein Dollarzeichen
      if (s[i] === '$') {
        const block = s[i + 1] === '$';
        const zu = s.indexOf(block ? '$$' : '$', i + (block ? 2 : 1));
        if (zu > i) {
          schiebe();
          aus.push({ art: 'formel', inhalt: s.slice(i + (block ? 2 : 1), zu), block });
          i = zu + (block ? 2 : 1);
          continue;
        }
      }
      puffer += s[i++];
    }
    schiebe();
    return aus;
  }

  // ── LaTeX als lesbarer Text ───────────────────────────────────────────
  const ZEICHEN = {
    cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠',
    approx: '≈', equiv: '≡', sim: '∼', infty: '∞', to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←',
    Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔', uparrow: '↑', downarrow: '↓', nearrow: '↗', searrow: '↘',
    in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', emptyset: '∅', forall: '∀', exists: '∃',
    partial: '∂', nabla: '∇', sum: '∑', prod: '∏', int: '∫', degree: '°', circ: '∘', perp: '⊥', parallel: '∥', angle: '∠',
    ldots: '…', dots: '…', cdots: '⋯', percent: '%',
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
    iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'µ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
    phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
  };
  const MENGEN = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ' };
  const HOCH = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', n: 'ⁿ', i: 'ⁱ', '(': '⁽', ')': '⁾' };
  const TIEF = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋',
    a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ', s: 'ₛ', t: 'ₜ', i: 'ᵢ', r: 'ᵣ', u: 'ᵤ', v: 'ᵥ', j: 'ⱼ' };

  /** Holt eine {Gruppe} ab Position i, oder ein einzelnes Zeichen. */
  function argument(s, i) {
    while (s[i] === ' ') i++;
    if (s[i] === '{') {
      let tiefe = 0;
      for (let j = i; j < s.length; j++) {
        if (s[j] === '{') tiefe++;
        else if (s[j] === '}' && --tiefe === 0) return { inhalt: s.slice(i + 1, j), ende: j + 1 };
      }
      return { inhalt: s.slice(i + 1), ende: s.length };
    }
    if (s[i] === RS) {
      const m = /^\\[A-Za-z]+/.exec(s.slice(i));
      if (m) return { inhalt: m[0], ende: i + m[0].length };
    }
    return { inhalt: s[i] || '', ende: i + 1 };
  }

  const einfach = (x) => /^[\w.,·]+$/.test(x) || /^[^\s+\-−=/·×]+$/.test(x);
  const klammer = (x) => (einfach(x) ? x : '(' + x + ')');

  function hoch(x) {
    if (x === '°' || x === ZEICHEN.circ) return '°';
    return [...x].every(c => HOCH[c]) ? [...x].map(c => HOCH[c]).join('') : '^' + klammer(x);
  }
  function tief(x) {
    return [...x].every(c => TIEF[c]) ? [...x].map(c => TIEF[c]).join('') : '_' + klammer(x);
  }

  /** Wandelt einen LaTeX-Ausdruck (ohne $) in lesbaren Text. */
  function formel(s) {
    let aus = '';
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === RS) {
        const m = /^\\([A-Za-z]+)/.exec(s.slice(i));
        if (!m) {                                            // \, \; \{ \} \% \\ …
          const n = s[i + 1] || '';
          aus += n === '{' || n === '}' || n === '%' || n === '$' || n === '&' || n === '_' || n === '#' ? n : ' ';
          i += 2; continue;
        }
        const befehl = m[1];
        i += m[0].length;
        if (befehl === 'frac' || befehl === 'dfrac' || befehl === 'tfrac') {
          const z = argument(s, i), n = argument(s, z.ende);
          aus += klammer(formel(z.inhalt)) + '/' + klammer(formel(n.inhalt));
          i = n.ende; continue;
        }
        if (befehl === 'sqrt') {
          let wurzel = '';
          if (s[i] === '[') { const zu = s.indexOf(']', i); if (zu > i) { wurzel = s.slice(i + 1, zu); i = zu + 1; } }
          const a = argument(s, i);
          aus += (wurzel ? hoch(formel(wurzel)) : '') + '√' + klammer(formel(a.inhalt));
          i = a.ende; continue;
        }
        if (befehl === 'mathbb') { const a = argument(s, i); aus += MENGEN[a.inhalt] || a.inhalt; i = a.ende; continue; }
        if (['text', 'mathrm', 'textrm', 'mathit', 'mathbf', 'textbf', 'operatorname', 'mbox'].includes(befehl)) {
          const a = argument(s, i); aus += formel(a.inhalt); i = a.ende; continue;
        }
        if (befehl === 'left' || befehl === 'right' || befehl === 'displaystyle') continue;
        if (befehl === 'quad' || befehl === 'qquad') { aus += ' '; continue; }
        if (ZEICHEN[befehl]) {
          aus += ZEICHEN[befehl];
          // „\Delta U" ist ΔU: nach einem Buchstaben-Befehl zählt der Abstand nicht – nach „\neq" schon
          if (/^\p{L}$/u.test(ZEICHEN[befehl])) while (s[i] === ' ') i++;
          continue;
        }
        aus += befehl;                                         // unbekannt: der Name, ohne Rückstrich
        continue;
      }
      if (c === '^' || c === '_') {
        const a = argument(s, i + 1);
        const inhalt = formel(a.inhalt);
        aus += c === '^' ? hoch(inhalt) : tief(inhalt);
        i = a.ende; continue;
      }
      if (c === '{' || c === '}') { i++; continue; }
      aus += c;
      i++;
    }
    return aus;
  }

  /** Ein ganzer Text mit $…$ (oder LaTeX ohne $) als lesbare Zeile. */
  function alsText(text) {
    return teile(text).map(t => (t.art === 'formel' ? formel(t.inhalt) : (String(t.inhalt).includes(RS) ? formel(t.inhalt) : t.inhalt)))
      .join('').replace(/[ \t]{2,}/g, ' ');
  }

  /** Für die Suche: ohne Leerraum, Unterstriche und Klammern, klein – „R_{23}" findet „r23". */
  function kompakt(text) {
    const tiefZurueck = {};
    for (const [k, v] of Object.entries(TIEF)) tiefZurueck[v] = k;
    for (const [k, v] of Object.entries(HOCH)) tiefZurueck[v] = k;
    return [...alsText(text)].map(c => tiefZurueck[c] || c).join('').replace(/[\s_^{}()]/g, '').toLowerCase();
  }

  const api = { teile, alsText, kompakt };
  global.HandschriftFormel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
