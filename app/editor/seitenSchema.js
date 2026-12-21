'use strict';

/* ══════════════════════════════════════════════════════════════════════
   WAS AUF EINER SEITE STEHEN DARF  ―  das Schema des Seiteneditors

   Bis hierher war der Seitentext freies HTML in einem contenteditable.
   Was bei Enter, Rücktaste oder Einfügen daraus wurde, entschied
   Chromium – mal ein <div>, mal ein <p>, mal ein <br>, mal eine Liste in
   einer Liste ohne <li> dazwischen. Jede dieser Formen war ein Fall, an
   den irgendwo eine Zeile Code nicht gedacht hatte, und genau so sahen
   die Fehler aus: „unter bestimmten Bedingungen geht das Schreiben
   kaputt".

   Jetzt gibt es ein festes Modell (ProseMirror). Was nicht in diesem
   Schema steht, kann im Text gar nicht entstehen – weder durch Tippen
   noch durch Einfügen noch durch einen Mitschreiber.

   ── Der Aufbau einer Seite ─────────────────────────────────────────

     seite      kasten* und, für ältere Seiten, gewöhnliche Blöcke im Fluss
     kasten     ein Textkasten an einer Stelle des Blatts (links, oben).
                Darin geht es zu wie in Word: Absätze, Überschriften,
                Aufzählungen, Tabellen.

   Ein Klick auf freie Fläche legt einen Kasten genau dort an. Damit ist
   „überall schreiben" keine Sonderbehandlung mehr, sondern der Normalfall.

   ── Gespeichert wird weiterhin HTML ────────────────────────────────
   page.textContent bleibt ein HTML-Text. Der Word- und PDF-Export, die
   Website und die Freigabe lesen ihn so weiter. Neu ist nur:

     <div class="j-frei" style="left:…px;top:…px"> … Blöcke … </div>

   statt eines einzelnen <p class="j-frei"> mit Zeilen über \n. Alte
   Seiten werden beim Öffnen übersetzt (bereiteVor) und gehen nie
   verloren; getestet wird das an echten Heften (test-seiteneditor).
   ══════════════════════════════════════════════════════════════════════ */

(function (global) {
  const { Schema, DOMParser: PMDOMParser, DOMSerializer, Fragment } = PM.model;

  /* ── Maße, die durchkommen ────────────────────────────────────────
     Dieselbe Grenze wie in core/sanitize.js: eine nackte Pixelzahl, nicht
     grösser als ein Blatt je breit sein kann. */
  const MAX_PX = 2000;
  const px = (wert) => {
    const n = parseFloat(wert);
    return Number.isFinite(n) ? Math.max(0, Math.min(MAX_PX, Math.round(n))) : 0;
  };
  /* Die Dicke eines Wortes aus Handschrift: j-dicke-5 … j-dicke-9 */
  const dickeVon = (el) => {
    const m = /j-dicke-([5-9])/.exec(el.className || '');
    return m ? Number(m[1]) : 0;
  };
  const pxOderNull = (wert) => (wert === '' || wert == null) ? null : px(wert);

  /* Ausrichtung als Klasse, nicht als style – siehe core/sanitize.js */
  const ausrichtungVon = (el) => {
    const m = /\bj-align-(center|right|justify)\b/.exec(el.className || '');
    return m ? m[1] : null;
  };

  /* Die gemeinsamen Absatzmerkmale: Ausrichtung, Einzug, Abstand nach oben.
     Einzug und Abstand kommen aus alten Seiten („Abstand statt Leerzeichen",
     canvas/text.js); der neue Editor setzt sie selbst nicht mehr, behält
     sie aber, damit nichts verrutscht. */
  const absatzAttrs = {
    ausrichtung: { default: null },
    einzug: { default: null },
    abstand: { default: null }
  };

  function leseAbsatz(el) {
    return {
      ausrichtung: ausrichtungVon(el),
      einzug: el.style?.marginLeft ? pxOderNull(el.style.marginLeft) : null,
      abstand: el.style?.marginTop ? pxOderNull(el.style.marginTop) : null
    };
  }

  function schreibeAbsatz(node, extraKlasse) {
    const klassen = [];
    if (extraKlasse) klassen.push(extraKlasse);
    if (node.attrs.ausrichtung) klassen.push('j-align-' + node.attrs.ausrichtung);
    const attrs = {};
    if (klassen.length) attrs.class = klassen.join(' ');
    const stil = [];
    if (node.attrs.einzug) stil.push('margin-left: ' + node.attrs.einzug + 'px');
    if (node.attrs.abstand) stil.push('margin-top: ' + node.attrs.abstand + 'px');
    if (stil.length) attrs.style = stil.join('; ') + ';';
    return attrs;
  }

  /* Eine Formel wird beim Anzeigen gesetzt, nicht gespeichert gesetzt:
     im Modell steht nur der LaTeX-Quelltext. Im HTML steht das gesetzte
     Ergebnis aber weiterhin mit – Website und Export zeigen es so an. */
  function formelElement(latex, block) {
    const span = document.createElement('span');
    span.className = 'j-formula';
    span.setAttribute('data-latex', latex);
    const r = (typeof renderFormula === 'function') ? renderFormula(latex, block) : null;
    if (r?.html) span.innerHTML = r.html;
    else span.textContent = latex;
    return span;
  }

  const nodes = {
    doc: { content: '(kasten | block)*' },

    kasten: {
      content: 'block+',
      group: 'oben',
      /* groesse: Schriftgrösse in Pixeln, nur bei einem Kasten, der aus
         Handschrift entstanden ist (ui/schoeneSchrift.js) – dort muss das
         Wort so gross stehen wie das geschriebene. 0 = die der Seite.
         hand: das Wort steht in der Handschrift-Schrift (Klasse j-hand).
         dicke: 5–9 = Gewicht 500–700 und darüber hinaus (Umriss), so dick wie geschrieben (Klasse j-dicke-N).
         Als Klasse und nicht als font-weight: das läse die Marke „fett“ als
         Auszeichnung des ganzen Inhalts. */
      attrs: { links: { default: 0 }, oben: { default: 0 }, groesse: { default: 0 }, hand: { default: false }, dicke: { default: 0 } },
      defining: true,
      isolating: true,
      parseDOM: [{
        tag: 'div.j-frei',
        getAttrs: el => ({ links: px(el.style.left), oben: px(el.style.top), groesse: px(el.style.fontSize), hand: el.classList.contains('j-hand'), dicke: dickeVon(el) })
      }],
      toDOM: node => ['div', {
        class: 'j-frei' + (node.attrs.hand ? ' j-hand' : '') + (node.attrs.dicke ? ' j-dicke-' + node.attrs.dicke : ''),
        style: 'left: ' + node.attrs.links + 'px; top: ' + node.attrs.oben + 'px;'
          + (node.attrs.groesse ? ' font-size: ' + node.attrs.groesse + 'px;' : '')
      }, 0]
    },

    paragraph: {
      content: 'inline*',
      group: 'block',
      attrs: absatzAttrs,
      parseDOM: [
        { tag: 'p', getAttrs: leseAbsatz },
        /* Ein <div> ohne eigene Bedeutung ist, was Chromium bei Enter
           gern erzeugt hat – inhaltlich ein Absatz. */
        { tag: 'div', getAttrs: leseAbsatz, priority: 10 }
      ],
      toDOM: node => ['p', schreibeAbsatz(node), 0]
    },

    heading: {
      content: 'inline*',
      group: 'block',
      attrs: Object.assign({ stufe: { default: 1 } }, absatzAttrs),
      defining: true,
      parseDOM: [
        { tag: 'p.j-title-1', priority: 60, getAttrs: el => Object.assign({ stufe: 1 }, leseAbsatz(el)) },
        { tag: 'p.j-title-2', priority: 60, getAttrs: el => Object.assign({ stufe: 2 }, leseAbsatz(el)) },
        { tag: 'p.j-title-3', priority: 60, getAttrs: el => Object.assign({ stufe: 3 }, leseAbsatz(el)) },
        { tag: 'h1', getAttrs: el => Object.assign({ stufe: 1 }, leseAbsatz(el)) },
        { tag: 'h2', getAttrs: el => Object.assign({ stufe: 2 }, leseAbsatz(el)) },
        { tag: 'h3', getAttrs: el => Object.assign({ stufe: 3 }, leseAbsatz(el)) },
        { tag: 'h4', getAttrs: el => Object.assign({ stufe: 3 }, leseAbsatz(el)) },
        { tag: 'h5', getAttrs: el => Object.assign({ stufe: 3 }, leseAbsatz(el)) },
        { tag: 'h6', getAttrs: el => Object.assign({ stufe: 3 }, leseAbsatz(el)) }
      ],
      toDOM: node => ['p', schreibeAbsatz(node, 'j-title-' + node.attrs.stufe), 0]
    },

    /* Die Form der Aufzählung steht als Klasse an der Liste (core/lists.js):
       j-list-disc, j-list-decimal, j-list-check … */
    bullet_list: {
      content: 'list_item+',
      group: 'block',
      attrs: { form: { default: null }, einzug: { default: null } },
      parseDOM: [{ tag: 'ul', getAttrs: el => ({ form: listenForm(el), einzug: leseAbsatz(el).einzug }) }],
      toDOM: node => ['ul', listenAttrs(node), 0]
    },
    ordered_list: {
      content: 'list_item+',
      group: 'block',
      attrs: { form: { default: null }, einzug: { default: null } },
      parseDOM: [{ tag: 'ol', getAttrs: el => ({ form: listenForm(el), einzug: leseAbsatz(el).einzug }) }],
      toDOM: node => ['ol', listenAttrs(node), 0]
    },
    list_item: {
      /* Ein Punkt beginnt mit einem Absatz; darunter darf eine tiefere
         Ebene hängen. Genau die Form, die core/lists.js von Hand bauen
         musste, weil Chromium <ul> direkt in <ul> legte. */
      content: 'paragraph block*',
      attrs: { erledigt: { default: false } },
      defining: true,
      parseDOM: [{ tag: 'li', getAttrs: el => ({ erledigt: el.classList.contains('j-erledigt') }) }],
      toDOM: node => ['li', node.attrs.erledigt ? { class: 'j-erledigt' } : {}, 0]
    },

    blockquote: {
      content: 'block+',
      group: 'block',
      defining: true,
      parseDOM: [{ tag: 'blockquote' }],
      toDOM: () => ['blockquote', 0]
    },

    /* Ältere Seiten können noch einen Codeblock im Text tragen; neue
       Codeblöcke sind Objekte (core/code.js). Er bleibt deshalb lesbar
       und bearbeitbar, wird aber nicht mehr angeboten. */
    code_block: {
      content: 'text*',
      marks: '',
      group: 'block',
      code: true,
      defining: true,
      attrs: { sprache: { default: null }, hell: { default: false } },
      parseDOM: [{
        tag: 'pre', preserveWhitespace: 'full',
        getAttrs: el => ({ sprache: el.getAttribute('data-lang'), hell: el.classList.contains('j-code-hell') })
      }],
      toDOM: node => {
        const attrs = { class: 'j-code' + (node.attrs.hell ? ' j-code-hell' : '') };
        if (node.attrs.sprache) attrs['data-lang'] = node.attrs.sprache;
        return ['pre', attrs, ['code', 0]];
      }
    },

    formel_block: {
      group: 'block',
      atom: true,
      selectable: true,
      attrs: { latex: { default: '' } },
      parseDOM: [{
        tag: 'p.j-formula-block', priority: 70,
        getAttrs: el => {
          const f = el.querySelector('.j-formula');
          return { latex: f ? (f.getAttribute('data-latex') || '') : (el.textContent || '') };
        }
      }],
      toDOM: node => {
        const p = document.createElement('p');
        p.className = 'j-formula-block';
        p.appendChild(formelElement(node.attrs.latex, true));
        return p;
      }
    },

    /* Die unsichtbare Textebene über einer PDF-Folie (core/importExport.js).
       Sie wird nur mitgetragen, nicht bearbeitet: ihr Inhalt ist schon
       durch core/sanitize.js gegangen und bleibt unverändert. */
    folie: {
      group: 'block',
      atom: true,
      selectable: false,
      attrs: { html: { default: '' } },
      parseDOM: [{ tag: 'div.j-folie', priority: 70, getAttrs: el => ({ html: el.innerHTML }) }],
      toDOM: node => {
        const div = document.createElement('div');
        div.className = 'j-folie';
        div.setAttribute('contenteditable', 'false');
        div.innerHTML = (typeof sanitizePageHtml === 'function')
          ? sanitizePageHtml(node.attrs.html) : '';
        return div;
      }
    },

    table: {
      content: 'table_row+',
      tableRole: 'table',
      isolating: true,
      group: 'block',
      /* x/y: eine frei gesetzte Tabelle (core/tables.js). spalten: die
         gezogenen Breiten aus <colgroup>, je Spalte eine Zahl oder null. */
      attrs: { x: { default: null }, y: { default: null }, spalten: { default: null } },
      parseDOM: [{
        tag: 'table',
        getAttrs: el => {
          const cols = [...el.querySelectorAll(':scope > colgroup > col')];
          const spalten = cols.length ? cols.map(c => pxOderNull(c.getAttribute('width'))) : null;
          return {
            x: el.hasAttribute('x') ? px(el.getAttribute('x')) : null,
            y: el.hasAttribute('y') ? px(el.getAttribute('y')) : null,
            spalten
          };
        }
      }],
      toDOM: node => {
        const attrs = { class: 'j-table' };
        if (node.attrs.x !== null && node.attrs.y !== null) {
          attrs.x = String(node.attrs.x);
          attrs.y = String(node.attrs.y);
          attrs.style = 'left: ' + node.attrs.x + 'px; top: ' + node.attrs.y + 'px;';
        }
        const kinder = [];
        if (node.attrs.spalten?.length) {
          kinder.push(['colgroup', ...node.attrs.spalten.map(w => ['col', w ? { width: String(w) } : {}])]);
        }
        kinder.push(['tbody', 0]);
        return ['table', attrs, ...kinder];
      }
    },
    table_row: {
      content: '(table_cell | table_header)*',
      tableRole: 'row',
      attrs: { hoehe: { default: null } },
      parseDOM: [{ tag: 'tr', getAttrs: el => ({ hoehe: pxOderNull(el.getAttribute('height')) }) }],
      toDOM: node => ['tr', node.attrs.hoehe ? { height: String(node.attrs.hoehe) } : {}, 0]
    },
    table_cell: zelle('td', 'cell'),
    table_header: zelle('th', 'header_cell'),

    text: { group: 'inline' },

    hard_break: {
      inline: true,
      group: 'inline',
      selectable: false,
      parseDOM: [{ tag: 'br' }],
      toDOM: () => ['br']
    },

    /* Der Abstandshalter aus alten Seiten: ein Stück Breite mitten in der
       Zeile (canvas/text.js). Neue entstehen keine mehr – ein Klick rechts
       neben Text legt jetzt einen eigenen Kasten an. */
    luecke: {
      inline: true,
      group: 'inline',
      atom: true,
      selectable: false,
      attrs: { breite: { default: 0 } },
      parseDOM: [{ tag: 'span.j-luecke', priority: 70, getAttrs: el => ({ breite: px(el.style.width) }) }],
      toDOM: node => ['span', {
        class: 'j-luecke', contenteditable: 'false', style: 'width: ' + node.attrs.breite + 'px;'
      }, '​']
    },

    formel: {
      inline: true,
      group: 'inline',
      atom: true,
      selectable: true,
      attrs: { latex: { default: '' } },
      parseDOM: [{ tag: 'span.j-formula', priority: 70, getAttrs: el => ({ latex: el.getAttribute('data-latex') || '' }) }],
      toDOM: node => formelElement(node.attrs.latex, false)
    }
  };

  function zelle(tag, rolle) {
    return {
      content: 'block+',
      tableRole: rolle,
      isolating: true,
      attrs: { colspan: { default: 1 }, rowspan: { default: 1 }, colwidth: { default: null } },
      parseDOM: [{
        tag,
        getAttrs: el => ({
          colspan: Math.max(1, parseInt(el.getAttribute('colspan') || '1', 10) || 1),
          rowspan: Math.max(1, parseInt(el.getAttribute('rowspan') || '1', 10) || 1)
        })
      }],
      toDOM: node => {
        const attrs = {};
        if (node.attrs.colspan > 1) attrs.colspan = String(node.attrs.colspan);
        if (node.attrs.rowspan > 1) attrs.rowspan = String(node.attrs.rowspan);
        return [tag, attrs, 0];
      }
    };
  }

  function listenForm(el) {
    const m = /\bj-list-([a-z]{3,8}(-[a-z]{3,8})?)\b/.exec(el.className || '');
    return m ? m[1] : null;
  }
  function listenAttrs(node) {
    const attrs = {};
    if (node.attrs.form) attrs.class = 'j-list-' + node.attrs.form;
    if (node.attrs.einzug) attrs.style = 'margin-left: ' + node.attrs.einzug + 'px;';
    return attrs;
  }

  /* Farben wie in core/sanitize.js: nur, was der Browser als Farbe liest */
  const istFarbe = (wert) => {
    const w = String(wert || '').trim();
    if (!w || w.length > 40) return false;
    return /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]{3,20})$/i.test(w);
  };

  const istVerweis = (wert) => {
    try {
      const u = new URL(String(wert || '').trim());
      return ['http:', 'https:', 'mailto:', 'inkwells:'].includes(u.protocol);
    } catch (e) { return false; }
  };

  /* Eine Farbe in EINER Schreibweise – so, wie der Browser sie aus einem
     style zurückgibt (rgb(…)). #2050c0 und rgb(32, 80, 192) sind dieselbe
     Farbe, im Modell aber zwei verschiedene Auszeichnungen: nebeneinander
     wurden es zwei <span>, die beim nächsten Öffnen zu einem verschmolzen –
     Laden änderte den Text (test:zufall). */
  function farbeEinheitlich(wert) {
    if (typeof document === 'undefined') return String(wert || '');
    const probe = document.createElement('span');
    probe.style.color = String(wert || '');
    return probe.style.color || String(wert || '');
  }

  const marks = {
    strong: {
      parseDOM: [
        { tag: 'b' }, { tag: 'strong' },
        { style: 'font-weight', getAttrs: v => /^(bold|[6-9]00)$/.test(v) && null }
      ],
      toDOM: () => ['b', 0]
    },
    em: {
      parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }],
      toDOM: () => ['i', 0]
    },
    underline: {
      parseDOM: [{ tag: 'u' }, { tag: 'ins' }],
      toDOM: () => ['u', 0]
    },
    strike: {
      parseDOM: [{ tag: 's' }, { tag: 'strike' }, { tag: 'del' }],
      toDOM: () => ['s', 0]
    },
    farbe: {
      attrs: { farbe: {} },
      parseDOM: [
        { tag: 'font[color]', getAttrs: el => istFarbe(el.getAttribute('color')) ? { farbe: farbeEinheitlich(el.getAttribute('color')) } : false },
        { style: 'color', getAttrs: v => istFarbe(v) ? { farbe: farbeEinheitlich(v) } : false }
      ],
      toDOM: mark => ['span', { style: 'color: ' + mark.attrs.farbe + ';' }, 0]
    },
    link: {
      attrs: { href: {} },
      inclusive: false,
      /* Nur Adressen, die core/sanitize.js auch durchlässt. Alles andere
         (javascript:, data:, relative Pfade) verliert den Verweis – der Text
         bleibt stehen. Doppelt zur Bereinigung, weil ein Verweis auch auf
         Wegen ins Modell kommt, die nicht über sie laufen. */
      parseDOM: [{ tag: 'a[href]', getAttrs: el => istVerweis(el.getAttribute('href')) ? { href: el.getAttribute('href').trim() } : false }],
      toDOM: mark => ['a', { href: mark.attrs.href, target: '_blank', rel: 'noopener noreferrer' }, 0]
    },
    /* Die kommentierte Stelle (core/comments.js). Zwei Kommentare an
       derselben Stelle sind zwei Marken – excludes: '' erlaubt das. */
    kommentar: {
      attrs: { cid: {}, erledigt: { default: false } },
      inclusive: false,
      excludes: '',
      parseDOM: [{
        tag: 'span.j-comment-mark', priority: 60,
        getAttrs: el => ({ cid: el.getAttribute('data-cid') || '', erledigt: el.classList.contains('j-resolved') })
      }],
      toDOM: mark => ['span', {
        class: 'j-comment-mark' + (mark.attrs.erledigt ? ' j-resolved' : ''),
        'data-cid': mark.attrs.cid
      }, 0]
    }
  };

  const schema = new Schema({ nodes, marks });

  /* ══════════════════════════════════════════════════════════════════════
     ALTE SEITEN ÜBERSETZEN

     Zwei Formen kennt der alte Editor, die das Modell nicht kennt:

       · Zeilen über \n statt über Absätze. Die Seite stand in
         white-space: pre-wrap, ein \n war dort ein Umbruch. Jede Zeile
         wird jetzt ein eigener Absatz – so wie Enter es im neuen Editor
         auch tut.
       · <p class="j-frei"> – EIN Absatz, der frei auf dem Blatt steht.
         Er wird zum Kasten an derselben Stelle; Überschrift und
         Ausrichtung gehen auf die Absätze darin über.

     Geschieht auf einer Kopie im <template>, also ohne dass etwas geladen
     oder ausgeführt wird (wie in core/sanitize.js).
     ══════════════════════════════════════════════════════════════════════ */
  const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|BLOCKQUOTE|PRE|COLGROUP|COL|CAPTION|SECTION)$/;

  function bereiteVor(html) {
    const t = document.createElement('template');
    t.innerHTML = (typeof sanitizePageHtml === 'function') ? sanitizePageHtml(html || '') : (html || '');
    const wurzel = t.content;

    // Lose Zeilen ganz oben (eine Seite, auf der nur getippt wurde) in Absätze
    fasseLoseZeilen(wurzel);

    /* ── Der Platzhalter am Ende eines Blocks ───────────────────────────
       contenteditable setzt in eine leere Zeile ein <br>, damit sie Höhe
       hat (<p><br></p>), und lässt oft eines am Ende stehen ("abc<br>").
       Der Browser zeigt ein <br> am Ende eines Blocks nicht als eigene
       Zeile. Im Modell wäre es aber ein echter Umbruch – der leere Absatz
       einer alten Seite stünde plötzlich ZWEI Zeilen hoch, und ein leerer
       Klick-Kasten gälte als beschrieben. Also weg damit. */
    for (const br of [...wurzel.querySelectorAll('br')]) {
      if (nichtsDanach(br)) br.remove();
    }

    for (const p of [...wurzel.querySelectorAll('p.j-frei')]) {
      const kasten = document.createElement('div');
      kasten.className = 'j-frei';
      kasten.style.left = (px(p.style.left)) + 'px';
      kasten.style.top = (px(p.style.top)) + 'px';
      p.classList.remove('j-frei');
      p.style.left = ''; p.style.top = '';
      /* Das Ausweichen eines alten Absatzes wurde gerechnet, nicht
         gespeichert – kam es doch einmal mit, gehört es nicht dazu. */
      p.style.marginLeft = ''; p.style.marginTop = '';
      p.replaceWith(kasten);
      kasten.appendChild(p);
    }

    /* Leerraum zwischen Tabellen- und Listen-Tags ist Quelltext, kein
       Inhalt. Bliebe er stehen, legte der Parser für ihn eine eigene Zelle
       oder einen eigenen Punkt an. */
    for (const el of [...wurzel.querySelectorAll('table, thead, tbody, tfoot, tr, colgroup, ul, ol, div.j-frei')]) {
      for (const n of [...el.childNodes]) {
        if (n.nodeType === 3 && !n.nodeValue.trim()) n.remove();
      }
    }

    /* Eine Zelle oder ein Punkt mit Zeilen darin bekommt erst einen Absatz.
       Sonst würde unten die ZELLE geteilt, und aus zwei Zeilen in einer
       Zelle würden zwei Zellen. */
    for (const el of [...wurzel.querySelectorAll('td, th, li')]) {
      if (!(el.textContent || '').includes('\n')) continue;
      if ([...el.children].some(k => BLOCK.test(k.tagName))) continue;
      const p = document.createElement('p');
      while (el.firstChild) p.appendChild(el.firstChild);
      el.appendChild(p);
    }

    // Erst jetzt teilen: auch die Absätze in den neuen Kästen haben ihre \n
    for (const el of [...wurzel.querySelectorAll('p, div:not(.j-frei):not(.j-folie), h1, h2, h3, h4, h5, h6')]) {
      if (el.closest('pre, .j-folie')) continue;
      teileAnZeilen(el);
    }
    return wurzel;
  }

  /** Steht nach diesem Knoten in seinem Block nichts Sichtbares mehr? */
  function nichtsDanach(knoten) {
    for (let n = knoten; n && !(n.nodeType === 1 && BLOCK.test(n.tagName)) && n.parentNode; n = n.parentNode) {
      for (let s = n.nextSibling; s; s = s.nextSibling) {
        if (s.nodeType === 3 && s.nodeValue.length) return false;
        if (s.nodeType === 1 && BLOCK.test(s.tagName)) return true;    // dahinter beginnt ein neuer Block
        if (s.nodeType === 1 && (s.textContent.length || s.querySelector('br, img, .j-formula, .j-luecke') || /^(BR|IMG)$/.test(s.tagName))) return false;
      }
      if (n.parentNode && n.parentNode.nodeType === 1 && BLOCK.test(n.parentNode.tagName)) return true;
    }
    return true;
  }

  function fasseLoseZeilen(wurzel) {
    let lauf = null;
    for (const n of [...wurzel.childNodes]) {
      const istBlock = n.nodeType === 1 && BLOCK.test(n.tagName);
      if (istBlock) { lauf = null; continue; }
      if (n.nodeType === 3 && !lauf && !n.nodeValue.trim() && !n.nodeValue.includes('\n')) continue;
      if (!lauf) {
        lauf = document.createElement('p');
        wurzel.insertBefore(lauf, n);
      }
      lauf.appendChild(n);
    }
  }

  /**
   * Teilt einen Block an jedem \n in mehrere gleichartige Blöcke.
   * Über Bereiche, damit eine Auszeichnung, die über den Umbruch reicht
   * (<b>eins\nzwei</b>), in beiden Hälften erhalten bleibt.
   */
  function teileAnZeilen(el) {
    // Nur Text, der unmittelbar zu diesem Block gehört – nicht der eines inneren Blocks
    const lauf = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const stellen = [];
    for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
      let innen = n.parentNode;
      let fremd = false;
      while (innen && innen !== el) {
        if (innen.nodeType === 1 && (BLOCK.test(innen.tagName) || innen.classList.contains('j-formula'))) { fremd = true; break; }
        innen = innen.parentNode;
      }
      if (fremd) continue;
      let i = n.nodeValue.indexOf('\n');
      while (i !== -1) { stellen.push({ n, i }); i = n.nodeValue.indexOf('\n', i + 1); }
    }
    if (!stellen.length) return;

    /* In pre-wrap zeigt ein \n am Ende keine leere Zeile mehr – nur die
       davor. Die letzte wird deshalb einfach entfernt, nicht geteilt. */
    const letzte = stellen.at(-1);
    const amEnde = istAmEnde(el, letzte.n, letzte.i + 1);

    // Von hinten nach vorn, damit die Stellen davor gültig bleiben
    let rest = el;
    for (let k = stellen.length - 1; k >= 0; k--) {
      const { n, i } = stellen[k];
      const bereich = document.createRange();
      bereich.setStart(n, i + 1);
      bereich.setEnd(el, el.childNodes.length);
      const hinten = bereich.extractContents();
      // Das \n selbst gehört zu keiner Hälfte
      n.nodeValue = n.nodeValue.slice(0, i) + n.nodeValue.slice(i + 1);
      if (k === stellen.length - 1 && amEnde) continue;
      const neu = el.cloneNode(false);
      // Abstand nach oben gehört nur zur ersten Zeile
      if (neu.style) neu.style.marginTop = '';
      neu.appendChild(hinten);
      rest.parentNode.insertBefore(neu, el.nextSibling);
    }
  }

  function istAmEnde(el, knoten, versatz) {
    const r = document.createRange();
    r.setStart(knoten, versatz);
    r.setEnd(el, el.childNodes.length);
    return !r.toString().length && !r.cloneContents().querySelector('img, table, .j-formula, .j-luecke');
  }

  const parser = PMDOMParser.fromSchema(schema);
  const serializer = DOMSerializer.fromSchema(schema);

  /** HTML (alt oder neu) → Dokument des Editors */
  function ausHtml(html) {
    return parser.parse(bereiteVor(html), { preserveWhitespace: 'full' });
  }

  /* Ein Kasten ohne ein einziges Zeichen ist ein blosser Klick und gehört
     nicht ins Heft. Der Editor räumt ihn weg, sobald die Marke ihn
     verlässt; hier wird er zusätzlich nie gespeichert. Damit erreicht ein
     verirrter Klick weder die Datei noch einen Mitschreiber. */
  function istLeererKasten(node) {
    if (node.type !== schema.nodes.kasten) return false;
    let leer = true;
    node.descendants(n => {
      if (!leer) return false;
      // Ein blosser Umbruch (Umschalt+Enter) macht einen Kasten nicht beschrieben
      if (n.isText ? n.text.trim().length : ((n.isAtom && n.type !== schema.nodes.hard_break) || n.type.name === 'table')) leer = false;
      return leer;
    });
    return leer;
  }

  /** Dokument → HTML für page.textContent */
  function zuHtml(doc) {
    const behalten = [];
    doc.forEach(node => { if (!istLeererKasten(node)) behalten.push(node); });
    const halter = document.createElement('div');
    halter.appendChild(serializer.serializeFragment(Fragment.from(behalten)));
    /* ── Ein Umbruch am Ende einer Zeile ────────────────────────────────
       Umschalt+Enter am Ende eines Absatzes ergibt eine leere Zeile. Als
       <p>Titel<br></p> gespeichert, läse bereiteVor das <br> beim nächsten
       Öffnen als Platzhalter und würfe es weg – die Leerzeile wäre fort
       (test:schreiben, „Speichern→Laden ändert den Text"). Ein zweites <br>
       dahinter ist genau das, was ein Browser für eine solche Zeile
       schreibt: das letzte ist der Platzhalter, das erste der Umbruch. */
    for (const br of [...halter.querySelectorAll('br')]) {
      if (nichtsDanach(br)) br.after(document.createElement('br'));
    }
    return halter.innerHTML;
  }

  global.SeitenSchema = { schema, ausHtml, zuHtml, istLeererKasten, bereiteVor, px, farbeEinheitlich };
})(typeof window !== 'undefined' ? window : globalThis);
