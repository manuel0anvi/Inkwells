'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DER SEITENEDITOR  ―  Schreiben wie in Word, aber überall auf dem Blatt

   >>> Warum es ihn gibt <<<
   Der alte Editor war ein contenteditable mit document.execCommand. Die
   Form des Textes bestimmte dabei Chromium, und um jede Form, die es
   erzeugen konnte, wuchs eine eigene Behandlung: Enter in einer
   Überschrift, Enter in einem frei stehenden Absatz, Rücktaste am
   Anfang einer Aufzählung, das Markieren über mehrere Absätze, der
   Doppelklick, die Marke nach einer fremden Änderung … Jede davon hat
   funktioniert, bis zwei zusammenkamen. Genau so wurde es gemeldet:
   „unter bestimmten Bedingungen geht das Schreiben kaputt".

   Hier hält ProseMirror ein festes Modell (editor/seitenSchema.js). Was
   eine Taste tut, ist ein Befehl auf diesem Modell und nicht, was der
   Browser gerade daraus macht. Die Marke, das Markieren, Doppel- und
   Dreifachklick, die Rechtschreibhilfe und Eingaben über eine
   Bildschirmtastatur kommen von ProseMirror und dem Browser zusammen
   und brauchen keinen eigenen Code mehr.

   ── Überall schreiben ──────────────────────────────────────────────
   Ein Klick auf freie Fläche legt einen KASTEN an, genau an der Stelle
   und auf die Linie des Papiers eingerastet. Im Kasten geht es zu wie in
   Word. Ein Klick in oder knapp neben Text setzt die Marke in den Text.
   Ein Kasten ohne ein Zeichen verschwindet, sobald die Marke ihn
   verlässt, und wird nie gespeichert (SeitenSchema.zuHtml).

   ── Kästen weichen einander aus ────────────────────────────────────
   Gespeichert wird, wohin jemand geklickt hat (links/oben). Wächst ein
   Kasten in einen anderen hinein, rückt der untere beim ANZEIGEN tiefer
   und kommt von selbst zurück, sobald wieder Platz ist; ein Kasten reicht
   höchstens bis zum nächsten rechts von ihm. Das wird nur gerechnet,
   nie gespeichert – so steht in allen Heften derselbe Text.

   Ein Editor je Seite. Er hängt als textDiv._seitenEditor am Textfeld,
   daran erkennen app.js, canvas/input.js und ui/collab.js, dass hier der
   neue Editor schreibt.
   ══════════════════════════════════════════════════════════════════════ */

(function (global) {
  const { EditorState, TextSelection, Plugin, PluginKey } = PM.state;
  const { EditorView } = PM.view;
  const { keymap } = PM.keymap;
  const cmd = PM.commands;
  const liste = PM.schemaList;
  const tab = PM.tables;
  const { inputRules, wrappingInputRule } = PM.inputrules;
  const { schema, ausHtml, zuHtml, istLeererKasten } = SeitenSchema;
  const N = schema.nodes;
  const M = schema.marks;

  /* Wie weit neben dem Text ein Klick noch IN den Text geht. Waagerecht in
     Seiten-Pixeln; der alte Editor hatte dafür einen „Magneten", und
     ohne ihn landet man einen Fingerbreit neben dem Wort in einem neuen
     Kasten statt am Wort. */
  const ANHAFTEN_PX = 18;
  // Schmaler als das ist kein Platz für eine Spalte (ordneKaesten)
  const SPALTE_MIN_PX = 120;

  /* ── Maße des Blatts ─────────────────────────────────────────────── */
  function masse(textDiv) {
    const cs = getComputedStyle(textDiv);
    const lh = parseFloat(cs.lineHeight) || 32;
    const pt = parseFloat(cs.paddingTop) || 0;
    const r = textDiv.getBoundingClientRect();
    const zoom = textDiv.offsetWidth > 0 ? r.width / textDiv.offsetWidth : 1;
    return { lh, pt, r, zoom, breite: textDiv.clientWidth };
  }

  /** Bildschirmstelle → Stelle auf dem Blatt (Seiten-Pixel, gezoomt gerechnet). */
  function aufDemBlatt(textDiv, clientX, clientY) {
    const m = masse(textDiv);
    return {
      x: (clientX - m.r.left) / m.zoom,
      y: (clientY - m.r.top) / m.zoom,
      m
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     WO GEHÖRT EIN KLICK HIN?

     In den Text, wenn er Text trifft oder ganz knapp daneben liegt; sonst
     auf freie Fläche. „Text" heisst dabei der Kasten eines Textkastens,
     ein Block im Fluss einer älteren Seite und eine Tabelle.
     ══════════════════════════════════════════════════════════════════════ */
  function trifftText(view, clientX, clientY) {
    const textDiv = view.dom;
    const { zoom } = masse(textDiv);
    const haft = ANHAFTEN_PX * zoom;
    for (const el of textDiv.children) {
      if (el.classList.contains('j-folie')) continue;
      const rc = el.getBoundingClientRect();
      if (rc.width < 1 || rc.height < 1) continue;
      /* Ein Block im Fluss geht über die ganze Breite. Zählen soll aber nur,
         wo wirklich etwas steht – sonst gälte jeder Klick auf der Höhe
         einer beschriebenen Zeile als Klick auf Text. */
      const kaesten = el.classList.contains('j-frei') || el.tagName === 'TABLE'
        ? [rc] : zeilenKaesten(el);
      for (const k of kaesten) {
        if (clientX >= k.left - haft && clientX <= k.right + haft
            && clientY >= k.top && clientY <= k.bottom) return true;
      }
    }
    return false;
  }

  function zeilenKaesten(el) {
    const r = document.createRange();
    r.selectNodeContents(el);
    const zeilen = [...r.getClientRects()].filter(k => k.width > 1);
    if (zeilen.length) {
      // Senkrecht die ganze Zeile, nicht nur die Höhe der Zeichen
      const voll = el.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 0;
      return zeilen.map(k => {
        const luft = Math.max(0, (lh * (voll.height / (el.offsetHeight || voll.height)) - k.height) / 2);
        return { left: k.left, right: k.right, top: k.top - luft, bottom: k.bottom + luft };
      });
    }
    return [];
  }

  /* ══════════════════════════════════════════════════════════════════════
     EIN NEUER KASTEN AN DER ANGEKLICKTEN STELLE
     ══════════════════════════════════════════════════════════════════════ */
  function stelleFuerKasten(view, clientX, clientY) {
    const { x, y, m } = aufDemBlatt(view.dom, clientX, clientY);
    // Auf die Linie, in deren Zeile geklickt wurde
    const zeile = Math.max(0, Math.floor((y - m.pt) / m.lh));
    const oben = Math.round(m.pt + zeile * m.lh);
    // Nicht so weit rechts, dass kein Buchstabe mehr Platz hätte
    const links = Math.max(0, Math.min(Math.round(x), Math.max(0, m.breite - 24)));
    return { links, oben };
  }

  /** Wo im Dokument ein Kasten mit dieser Lage hingehört: nach Lesereihenfolge. */
  function einfuegeStelle(doc, links, oben) {
    let pos = 0;
    let stelle = 0;
    doc.forEach((node, offset) => {
      const danach = offset + node.nodeSize;
      if (node.type !== N.kasten) { stelle = danach; return; }   // der Fluss steht vorn
      const vorher = node.attrs.oben < oben || (node.attrs.oben === oben && node.attrs.links <= links);
      if (vorher) stelle = danach;
    });
    pos = stelle;
    return pos;
  }

  function legeKastenAn(view, clientX, clientY) {
    const { links, oben } = stelleFuerKasten(view, clientX, clientY);
    const { state } = view;
    const pos = einfuegeStelle(state.doc, links, oben);
    const kasten = N.kasten.create({ links, oben }, N.paragraph.create());
    const tr = state.tr.insert(pos, kasten);
    tr.setSelection(TextSelection.create(tr.doc, pos + 2));
    // Ein blosser Klick ist noch keine Änderung am Heft (siehe dispatch)
    tr.setMeta(KLICK, true);
    tr.setMeta('addToHistory', false);
    view.dispatch(tr);
    view.focus();
  }

  /* ══════════════════════════════════════════════════════════════════════
     EIN ZUG, DER NEBEN DEM TEXT BEGINNT, MARKIERT

     Wer rechts neben einer Zeile ansetzt und nach links zieht, will die
     Zeile markieren – nicht an der Stelle des Drucks schreiben. Der Druck
     hat dort schon einen Kasten angelegt (ein Klick soll ja schreiben
     können). Bewegt sich die Maus danach spürbar, war es ein Zug: der noch
     leere Kasten verschwindet wieder, und markiert wird von der nächsten
     Textstelle am Druckpunkt bis zum Zeiger.
     ══════════════════════════════════════════════════════════════════════ */
  /* Wie oft kurz nacheinander an derselben Stelle gedrückt wurde */
  let letzterDruck = null;
  function zaehleDruck(e) {
    const jetzt = performance.now();
    const v = letzterDruck;
    const folgt = !!v && jetzt - v.zeit < 500 && Math.hypot(e.clientX - v.x, e.clientY - v.y) < 6;
    const anzahl = Math.max(e.detail || 1, folgt ? v.anzahl + 1 : 1);
    letzterDruck = { zeit: jetzt, x: e.clientX, y: e.clientY, anzahl };
    return anzahl;
  }

  const ZUG_PX = 5;
  function ziehenAusDemLeeren(view, start) {
    let anker = null;
    const zieht = (ev) => {
      if (anker === null) {
        if (Math.abs(ev.clientX - start.clientX) + Math.abs(ev.clientY - start.clientY) < ZUG_PX) return;
        // Erst den eben angelegten, leeren Kasten weg – er war kein Klick
        const s = view.state;
        const tr = s.tr;
        s.doc.forEach((node, offset) => {
          if (istLeererKasten(node)) tr.delete(tr.mapping.map(offset), tr.mapping.map(offset + node.nodeSize));
        });
        if (tr.docChanged) { tr.setMeta(KLICK, true); tr.setMeta('addToHistory', false); view.dispatch(tr); }
        const a = view.posAtCoords({ left: start.clientX, top: start.clientY });
        if (!a) return;
        anker = a.pos;
      }
      const b = view.posAtCoords({ left: ev.clientX, top: ev.clientY });
      if (!b) return;
      const doc = view.state.doc;
      view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(anker), doc.resolve(b.pos))));
    };
    const ende = () => {
      document.removeEventListener('mousemove', zieht, true);
      document.removeEventListener('mouseup', ende, true);
    };
    document.addEventListener('mousemove', zieht, true);
    document.addEventListener('mouseup', ende, true);
  }

  /** Marke an eine Bildschirmstelle – in den Text oder in einen neuen Kasten. */
  function setzeMarkeAn(view, clientX, clientY) {
    if (!view.editable) return;
    if (trifftText(view, clientX, clientY)) {
      const treffer = view.posAtCoords({ left: clientX, top: clientY });
      if (treffer) {
        const $pos = view.state.doc.resolve(treffer.pos);
        const sel = TextSelection.between($pos, $pos);
        view.dispatch(view.state.tr.setSelection(sel));
        view.focus();
        return;
      }
    }
    legeKastenAn(view, clientX, clientY);
  }

  /* ══════════════════════════════════════════════════════════════════════
     LEERE KÄSTEN RÄUMEN SICH SELBST WEG

     Sobald die Marke einen leeren Kasten verlässt, ist er ein verirrter
     Klick gewesen. Das ist ein eigener Schritt nach jeder Änderung der
     Auswahl, also kann ihn keine Stelle vergessen – der alte Editor hatte
     dafür drei Aufrufer, und einer fehlte immer.
     ══════════════════════════════════════════════════════════════════════ */
  const KLICK = 'inkwellsKlick';
  const aufraeumen = new Plugin({
    appendTransaction(trs, alt, neu) {
      if (!trs.some(t => t.selectionSet || t.docChanged)) return null;
      const kopf = neu.selection.$head;
      const weg = [];
      neu.doc.forEach((node, offset) => {
        if (!istLeererKasten(node)) return;
        const drin = kopf.pos > offset && kopf.pos < offset + node.nodeSize;
        if (!drin) weg.push({ von: offset, bis: offset + node.nodeSize });
      });
      if (!weg.length) return null;
      const tr = neu.tr;
      for (let i = weg.length - 1; i >= 0; i--) tr.delete(weg[i].von, weg[i].bis);
      tr.setMeta(KLICK, true);
      tr.setMeta('addToHistory', false);
      return tr;
    }
  });

  /* ══════════════════════════════════════════════════════════════════════
     DIE KÄSTEN AUF DEM BLATT ANORDNEN

     Nur Anzeige: maxWidth und ein Abstand nach oben. In left/top steht
     weiterhin, wohin geklickt wurde.
     ══════════════════════════════════════════════════════════════════════ */
  function ordneKaesten(view) {
    const textDiv = view.dom;
    const breite = textDiv.clientWidth;
    if (!breite) return;
    const lh = parseFloat(getComputedStyle(textDiv).lineHeight) || 32;
    const kaesten = [];
    view.state.doc.forEach((node, offset) => {
      if (node.type !== N.kasten) return;
      const dom = view.nodeDOM(offset);
      if (dom) kaesten.push({ dom, links: node.attrs.links, oben: node.attrs.oben, hand: !!node.attrs.hand });
    });

    // Erst ohne Verschiebung messen
    for (const k of kaesten) { k.dom.style.marginTop = ''; k.dom.style.maxWidth = ''; k.dom.style.marginLeft = ''; }

    /* Waagerecht: bis zum nächsten Kasten rechts, der auf derselben Höhe
       beginnt – zwei Spalten nebeneinander.

       >>> Aber nicht in einen Spalt <<<
       Wer knapp links neben einen Kasten klickt (gemeldet: 34 px), bekam
       einen Kasten von 26 px Breite. Alles darin brach nach drei Buchstaben
       um und wurde eine Säule, die das halbe Blatt hinunterreichte. Ist der
       Platz bis zum Nachbarn schmaler als SPALTE_MIN_PX, zählt er nicht als
       Grenze: der Kasten schreibt sich normal nach rechts, und wenn er dabei
       an den Nachbarn stößt, rückt der eine Zeile tiefer (unten). */
    for (const k of kaesten) {
      if (k.hand) continue;   // ein Wort aus Handschrift bricht nie um (nowrap) und steht, wo es geschrieben wurde
      let rechts = breite;
      for (const n of kaesten) {
        if (n === k || n.links <= k.links) continue;
        const gleicheHoehe = Math.abs(n.oben - k.oben) < lh / 2;
        if (gleicheHoehe && n.links - 8 - k.links >= SPALTE_MIN_PX) rechts = Math.min(rechts, n.links - 8);
      }
      k.dom.style.maxWidth = Math.max(24, rechts - k.links) + 'px';

      /* Was nicht schmaler werden kann – eine Tabelle, ein langes Wort in
         einer Liste –, ragte bei einem Kasten weit rechts über das Blatt
         hinaus, samt der Schreibmarke (test:zufall). Dann rückt der Kasten
         beim Anzeigen so weit nach links, dass er aufs Blatt passt;
         gespeichert bleibt, wohin geklickt wurde. */
      const noetig = inhaltsBreite(k.dom);
      const frei = breite - k.links;
      if (noetig > frei + 1) k.dom.style.marginLeft = -Math.min(k.links, Math.ceil(noetig - frei)) + 'px';
    }

    /* Senkrecht: wer in einen Kasten darüber hineinragen würde, rückt tiefer.

       >>> Gegen JEDEN schon gesetzten Kasten, auch einen verrückten <<<
       Hier stand zusätzlich `g.oben <= k.oben` – g.oben ist aber die Lage
       NACH dem Verrücken. Ein Kasten, der selbst tiefer gerückt war, galt
       für alle darunter Angeklickten als nicht vorhanden, und sie
       schrieben mitten in ihn hinein (gemeldet an einem echten Heft:
       „ich schreibe in andere Texte hinein“). Die Reihenfolge stellt
       ohnehin sicher, dass jeder gesetzte Kasten weiter oben angeklickt
       wurde. Und weil ein Ausweichen nach unten auf den nächsten treffen
       kann, wird so lange geprüft, bis keiner mehr im Weg ist.

       Gemessen wird mit dem, was man sieht: ein Wort, das breiter ist als
       sein Kasten, steht über dessen Rand hinaus (inhaltsBreite). */
    const sortiert = [...kaesten].sort((a, b) => a.oben - b.oben || a.links - b.links);
    const gesetzt = [];
    for (const k of sortiert) {
      const w = Math.max(k.dom.offsetWidth, inhaltsBreite(k.dom));
      const h = k.dom.offsetHeight;
      let oben = k.oben;
      /* ── Ein Wort aus Handschrift rückt nie ───────────────────────────
         Es steht genau dort, wo es geschrieben wurde (ui/schoeneSchrift.js).
         Die Wörter einer Zeile liegen dicht an dicht, und die Kästen
         sind eine Zeile hoch: verrückt, rutschte jede Zeile ein Stück und
         die nächste noch weiter – genau so gemeldet. Für getippte Kästen
         bleibt es ein Hindernis wie jeder andere. */
      for (let wieder = !k.hand; wieder;) {
        wieder = false;
        for (const g of gesetzt) {
          const ueberlapptWaagerecht = k.links < g.links + g.w && g.links < k.links + w;
          if (ueberlapptWaagerecht && oben < g.unten && oben + h > g.oben) {
            oben = Math.ceil((g.unten - k.oben) / lh) * lh + k.oben;
            wieder = true;
          }
        }
      }
      if (oben !== k.oben) k.dom.style.marginTop = (oben - k.oben) + 'px';
      gesetzt.push({ links: k.links, w, oben, unten: oben + h });
    }
  }

  const anordnen = new Plugin({
    view(view) {
      requestAnimationFrame(() => ordneKaesten(view));
      return { update(v, alt) { if (!v.state.doc.eq(alt.doc)) ordneKaesten(v); } };
    }
  });

  /* Der Kasten hält seine Lage selbst. Das Ausweichen schreibt ordneKaesten
     in seinen style – das darf ProseMirror nicht als Änderung am Text
     lesen, sonst baute es den Kasten bei jedem Anschlag neu. */
  /* Wie breit der Inhalt eines Kastens wirklich ist. Nicht scrollWidth:
     das zählt die unsichtbaren Spaltengriffe einer Tabelle mit, die ein paar
     Pixel über ihre Kante hinausstehen (core/tables.js) – eine Tabelle über
     die volle Breite galt dann als zu breit. Eine Tabelle zählt mit ihrem
     eigenen Kasten, alles andere mit dem, was darin übersteht. */
  function inhaltsBreite(dom) {
    let breit = 0;
    for (const kind of dom.children) {
      const w = kind.tagName === 'TABLE' ? kind.offsetWidth : kind.scrollWidth;
      breit = Math.max(breit, kind.offsetLeft + w);
    }
    return breit;
  }

  /* Ein Kasten kann seine Größe auch ohne Änderung am Text ändern: eine
     Tabelle bekommt ihre Spaltengriffe, eine Schrift lädt nach. Dann wird
     im nächsten Bild neu angeordnet – sonst ragte eine Tabelle um die
     Breite ihrer Griffe über das Blatt (test:zufall). */
  function planeAnordnen(view) {
    if (view._ordnenGeplant) return;
    view._ordnenGeplant = true;
    requestAnimationFrame(() => {
      view._ordnenGeplant = false;
      if (!view.isDestroyed) ordneKaesten(view);
    });
  }

  function kastenAnsicht(node, view) {
    const dom = document.createElement('div');
    const beobachter = (typeof ResizeObserver === 'function') ? new ResizeObserver(() => planeAnordnen(view)) : null;
    if (beobachter) beobachter.observe(dom);
    dom.className = 'j-frei';
    /* j-frei-leer: ein Kasten ohne ein Zeichen. Er steht nur hier, nie im
       Heft und nie bei einem Mitschreiber. Die Zählung der Live-
       Zusammenarbeit überspringt ihn deshalb (canvas/text.js,
       FLAT_BEDIEN) – sonst zählte man hier eine Zeile mehr als drüben,
       und jede gemeldete Stelle zeigte dort daneben. */
    const setze = (n) => {
      dom.style.left = n.attrs.links + 'px';
      dom.style.top = n.attrs.oben + 'px';
      dom.style.fontSize = n.attrs.groesse ? n.attrs.groesse + 'px' : '';   // Wort aus Handschrift
      dom.classList.toggle('j-hand', !!n.attrs.hand);
      for (const d of [5, 6, 7, 8, 9]) dom.classList.toggle('j-dicke-' + d, n.attrs.dicke === d);
      dom.classList.toggle('j-frei-leer', istLeererKasten(n));
    };
    setze(node);
    return {
      dom,
      contentDOM: dom,
      update(neu) {
        if (neu.type !== node.type) return false;
        node = neu;
        setze(neu);
        return true;
      },
      ignoreMutation: (m) => m.type === 'attributes' && m.target === dom,
      destroy() { if (beobachter) beobachter.disconnect(); }
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     TABELLEN: DIE GRIFFE GEHÖREN NICHT ZUM TEXT

     core/tables.js hängt Greifstreifen in die Zellen, zieht Spalten über
     <col width>, Zeilen über <tr height> und setzt eine verschobene Tabelle
     über x/y – alles am DOM. ProseMirror hielte das für Text und räumte es
     weg. Deshalb hier eigene Ansichten:

       · die Zelle trägt ihren Text in einem inneren Bereich (.j-zelle);
         was daneben in der Zelle steht (die Streifen), lässt ProseMirror
         in Ruhe
       · <colgroup>, x/y und height sind Sache der Ansicht, nicht des
         Textes – Änderungen daran liest ProseMirror nicht als Eingabe

     Ist ein Zug fertig, übernimmt tabellenUebernehmen das Ergebnis ins
     Modell (tables.js, notiereText).
     ══════════════════════════════════════════════════════════════════════ */
  function tabellenAnsicht(node) {
    const dom = document.createElement('table');
    const tbody = document.createElement('tbody');
    dom.appendChild(tbody);
    const setze = (n) => {
      dom.className = 'j-table';
      if (n.attrs.x !== null && n.attrs.y !== null) {
        dom.setAttribute('x', String(n.attrs.x));
        dom.setAttribute('y', String(n.attrs.y));
        dom.style.left = n.attrs.x + 'px';
        dom.style.top = n.attrs.y + 'px';
      } else {
        dom.removeAttribute('x'); dom.removeAttribute('y');
        dom.style.left = ''; dom.style.top = '';
      }
      let cg = dom.querySelector(':scope > colgroup');
      const sp = n.attrs.spalten;
      if (sp?.length) {
        if (!cg) { cg = document.createElement('colgroup'); dom.insertBefore(cg, tbody); }
        cg.textContent = '';
        for (const w of sp) {
          const c = document.createElement('col');
          if (w) c.setAttribute('width', String(w));
          cg.appendChild(c);
        }
      } else if (cg) cg.remove();
    };
    setze(node);
    return {
      dom,
      contentDOM: tbody,
      update(n) {
        if (n.type !== node.type) return false;
        node = n;
        setze(n);
        return true;
      },
      ignoreMutation: (m) => m.type !== 'selection' && !tbody.contains(m.target)
    };
  }

  function zeilenAnsicht(node) {
    const dom = document.createElement('tr');
    const setze = (n) => {
      if (n.attrs.hoehe) dom.setAttribute('height', String(n.attrs.hoehe));
      else dom.removeAttribute('height');
    };
    setze(node);
    return {
      dom,
      contentDOM: dom,
      update(n) {
        if (n.type !== node.type) return false;
        node = n;
        setze(n);
        return true;
      },
      ignoreMutation: (m) => m.type === 'attributes' && m.target === dom
    };
  }

  function zellenAnsicht(tag) {
    return (node) => {
      const dom = document.createElement(tag);
      const inhalt = document.createElement('div');
      inhalt.className = 'j-zelle';
      dom.appendChild(inhalt);
      const setze = (n) => {
        if (n.attrs.colspan > 1) dom.setAttribute('colspan', String(n.attrs.colspan)); else dom.removeAttribute('colspan');
        if (n.attrs.rowspan > 1) dom.setAttribute('rowspan', String(n.attrs.rowspan)); else dom.removeAttribute('rowspan');
      };
      setze(node);
      return {
        dom,
        contentDOM: inhalt,
        update(n) {
          if (n.type !== node.type) return false;
          node = n;
          setze(n);
          return true;
        },
        // Die Streifen sitzen neben dem Inhalt in der Zelle – kein Text
        ignoreMutation: (m) => m.type !== 'selection' && !inhalt.contains(m.target)
      };
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     EINE AUSWAHL ERSETZEN

     Wer etwas markiert hat und tippt, ersetzt es – wie in Word. Das macht
     hier der Editor selbst und überlässt es nicht dem Browser: der löschte
     über mehrere Blöcke hinweg im DOM, und ProseMirror las den Rest aus
     einem Vergleich zurück. Dabei wurde ein Emoji zerschnitten (übrig blieb
     ein halbes Zeichen, test:schreiben) und über eine Zellauswahl hinweg
     entstand eine neue Tabellenspalte.

     leereAuswahl gibt einen Schritt zurück, nach dem nichts mehr markiert
     ist und die Marke dort steht, wo das Neue hingehört:
       · Zellauswahl   die Zellen werden geleert, Marke in die erste
       · alles         ein leerer Kasten an der Stelle des ersten
       · sonst         das Markierte wird gelöscht
     ══════════════════════════════════════════════════════════════════════ */
  function leereAuswahl(state) {
    const sel = state.selection;
    const tr = state.tr;
    if (sel instanceof tab.CellSelection) {
      const erste = sel.ranges.reduce((m, r) => Math.min(m, r.$from.pos), Infinity);
      sel.forEachCell((zelle, pos) => {
        const leer = zelle.type.createAndFill(zelle.attrs);
        tr.replaceWith(tr.mapping.map(pos), tr.mapping.map(pos + zelle.nodeSize), leer);
      });
      tr.setSelection(TextSelection.near(tr.doc.resolve(tr.mapping.map(erste))));
      return tr;
    }
    if (sel instanceof PM.state.AllSelection) {
      const erster = state.doc.firstChild;
      const neu = (erster && erster.type === N.kasten)
        ? N.kasten.create(erster.attrs, N.paragraph.create())
        : N.paragraph.create();
      tr.replaceWith(0, state.doc.content.size, neu);
      tr.setSelection(TextSelection.create(tr.doc, neu.type === N.kasten ? 2 : 1));
      return tr;
    }
    return tr.deleteSelection();
  }

  /** Text anstelle der Auswahl */
  function ersetzeAuswahlDurch(view, text) {
    const tr = leereAuswahl(view.state);
    tr.insertText(text);
    view.dispatch(tr.scrollIntoView());
  }

  /* Enter und Umschalt+Enter über einer Zell- oder Gesamtauswahl: erst
     leeren, dann der gewohnte Befehl – in EINEM Schritt. */
  function nachLeeren(befehl) {
    return (state, dispatch, view) => {
      const sel = state.selection;
      if (!(sel instanceof tab.CellSelection) && !(sel instanceof PM.state.AllSelection)) return false;
      if (!dispatch) return true;
      const tr = leereAuswahl(state);
      let zweiter = null;
      befehl(state.apply(tr), (t) => { zweiter = t; }, view);
      if (zweiter) {
        for (const schritt of zweiter.steps) tr.step(schritt);
        tr.setSelection(TextSelection.create(tr.doc, zweiter.selection.anchor, zweiter.selection.head));
      }
      dispatch(tr.scrollIntoView());
      return true;
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     DOPPELKLICK: DAS WORT, NICHT DER NACHBAR

     Chromium wählt bei einem Doppelklick am Wortende über die Grenze zweier
     Kästen hinweg, die nebeneinander stehen – für ihn ist dazwischen keine
     Wortgrenze. Getippt wurde dann über beide, und die Kästen verschmolzen
     (test:schreiben). Das Wort wird deshalb selbst bestimmt, nur im
     Absatz, in dem geklickt wurde.
     ══════════════════════════════════════════════════════════════════════ */
  const WORTGRENZEN = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
    ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;

  function waehleWort(view, pos) {
    const $p = view.state.doc.resolve(pos);
    if (!$p.parent.inlineContent || !WORTGRENZEN) return false;
    // Ein Zeichen je Blatt (Umbruch, Formel), damit Stellen und Text übereinstimmen
    const text = $p.parent.textBetween(0, $p.parent.content.size, undefined, '￼');
    const stelle = $p.parentOffset;
    const teile = [...WORTGRENZEN.segment(text)];
    let teil = teile.find(g => stelle >= g.index && stelle < g.index + g.segment.length);
    const davor = teile.find(g => g.index + g.segment.length === stelle);
    if (!(teil?.isWordLike) && davor?.isWordLike) teil = davor;
    if (!teil) return false;
    const anfang = $p.start() + teil.index;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, anfang, anfang + teil.segment.length)));
    return true;
  }

  /* ══════════════════════════════════════════════════════════════════════
     EINGEFÜGTES TRÄGT KEINEN KASTEN MIT

     Was aus einem Kasten kopiert wurde, trägt dessen Hülle im Stück mit.
     In einen Kasten eingefügt, entstand so ein zweiter Kasten an derselben
     Stelle – beide lagen übereinander (test:schreiben). Eingefügt wird
     deshalb nur der Inhalt; der Kasten ist die Stelle, nicht der Text.
     ══════════════════════════════════════════════════════════════════════ */
  function ohneKaesten(stueck) {
    let hatte = false;
    const teile = [];
    stueck.content.forEach(n => {
      if (n.type === N.kasten) { hatte = true; n.content.forEach(k => teile.push(k)); }
      else teile.push(n);
    });
    if (!hatte) return stueck;
    const vorn = stueck.content.firstChild.type === N.kasten;
    const hinten = stueck.content.lastChild.type === N.kasten;
    return new PM.model.Slice(PM.model.Fragment.from(teile),
      vorn ? Math.max(0, stueck.openStart - 1) : stueck.openStart,
      hinten ? Math.max(0, stueck.openEnd - 1) : stueck.openEnd);
  }

  /* ══════════════════════════════════════════════════════════════════════
     DIE TASTEN
     ══════════════════════════════════════════════════════════════════════ */

  /** Steht die Marke am Anfang (oder Ende) ihres Kastens? */
  function amRandDesKastens(state, amAnfang) {
    const { $head, empty } = state.selection;
    if (!empty) return null;
    for (let d = $head.depth; d > 0; d--) {
      if ($head.node(d).type !== N.kasten) continue;
      const anfang = $head.start(d);
      const ende = $head.end(d);
      const textAnfang = TextSelection.atStart($head.node(d)).from + anfang;
      const textEnde = TextSelection.atEnd($head.node(d)).to + anfang;
      const amRand = amAnfang ? $head.pos <= textAnfang : $head.pos >= textEnde;
      return amRand ? { tiefe: d, von: anfang - 1, bis: ende + 1, node: $head.node(d) } : null;
    }
    return null;
  }

  /* Rücktaste am Anfang eines Kastens: Ist er leer, verschwindet er.
     Sonst geschieht nichts – sie zöge ihn sonst in einen ganz anderen
     Kasten hinein, der zufällig im Dokument davor steht. */
  function ruecktasteAmKasten(state, dispatch) {
    const rand = amRandDesKastens(state, true);
    if (!rand) return false;
    const $h = state.selection.$head;
    // Eine Überschrift oder ein Listenpunkt am Anfang wird erst zum Absatz
    if ($h.parent.type === N.heading) {
      if (dispatch) dispatch(state.tr.setBlockType($h.before(), $h.after(), N.paragraph));
      return true;
    }
    if ($h.depth >= 3 && $h.node($h.depth - 1).type === N.list_item) {
      return liste.liftListItem(N.list_item)(state, dispatch);
    }
    if (istLeererKasten(rand.node) && rand.node.childCount === 1) {
      if (dispatch) dispatch(state.tr.delete(rand.von, rand.bis));
      return true;
    }
    return true;
  }

  function entfAmKasten(state) {
    return !!amRandDesKastens(state, false);
  }

  function tabulator(state, dispatch) {
    if (dispatch) dispatch(state.tr.insertText('\t').scrollIntoView());
    return true;
  }

  const umbruch = (state, dispatch) => {
    if (dispatch) dispatch(state.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView());
    return true;
  };

  /* Eine Taste, die ProseMirror selbst ausführt, löst kein 'beforeinput'
     aus. Damit die Zeilensperre trotzdem weiss, WAS geschieht (ein Enter
     am Zeilenende greift in die nächste Zeile), trägt der Schritt die
     Eingabeart des Browsers mit. */
  function mitArt(art, befehl) {
    return (state, dispatch, view) => befehl(state,
      dispatch ? (tr) => dispatch(tr.setMeta('eingabeArt', art)) : undefined, view);
  }

  function tastenbelegung() {
    const basis = cmd.baseKeymap;
    return keymap({
      'Enter': mitArt('insertParagraph', cmd.chainCommands(
        nachLeeren(cmd.chainCommands(liste.splitListItem(N.list_item), basis.Enter)),
        liste.splitListItem(N.list_item), basis.Enter)),
      'Shift-Enter': mitArt('insertLineBreak', cmd.chainCommands(nachLeeren(umbruch), umbruch)),
      'Backspace': mitArt('deleteContentBackward', cmd.chainCommands(cmd.deleteSelection, ruecktasteAmKasten, basis.Backspace)),
      'Delete': mitArt('deleteContentForward', cmd.chainCommands(cmd.deleteSelection, (s) => entfAmKasten(s), basis.Delete)),
      'Tab': cmd.chainCommands(tab.goToNextCell(1), liste.sinkListItem(N.list_item), tabulator),
      'Shift-Tab': cmd.chainCommands(tab.goToNextCell(-1), liste.liftListItem(N.list_item), () => true),
      'Mod-b': cmd.toggleMark(M.strong),
      'Mod-i': cmd.toggleMark(M.em),
      'Mod-u': cmd.toggleMark(M.underline),
      'Mod-a': cmd.selectAll
    });
  }

  /* Aus „- " oder „1. " am Zeilenanfang wird eine Aufzählung – wie in Word */
  function eingaberegeln() {
    return inputRules({
      rules: [
        wrappingInputRule(/^\s*([-*•])\s$/, N.bullet_list),
        wrappingInputRule(/^(\d+)\.\s$/, N.ordered_list, m => ({}),
          (m, node) => node.childCount + 1 === +m[1])
      ]
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     ANLEGEN
     ══════════════════════════════════════════════════════════════════════ */

  /**
   * Macht aus einem .j-text-Feld einen Seiteneditor.
   *
   * @param {HTMLElement} textDiv  das Textfeld der Seite (wird zum Editor)
   * @param {object} optionen
   *   html          der gespeicherte Seitentext
   *   beimAendern   (html, tr) – nach jeder eigenen Änderung am Text
   *   vorDemAendern (tr) → false bricht ab – vor jeder eigenen Änderung
   *   nurLesen      () → boolean
   */
  function erstelle(textDiv, optionen) {
    const o = optionen || {};
    const nurLesen = typeof o.nurLesen === 'function' ? o.nurLesen : () => false;
    const klasse = textDiv.className;

    const state = EditorState.create({
      doc: ausHtml(o.html || ''),
      plugins: [
        eingaberegeln(),
        tastenbelegung(),
        keymap(cmd.baseKeymap),
        tab.tableEditing(),
        aufraeumen,
        anordnen
      ]
    });

    let letztesHtml = zuHtml(state.doc);
    let halbesZeichen = null;   // erste Hälfte eines Emojis über einer Auswahl, siehe beforeinput

    const view = new EditorView({ mount: textDiv }, {
      state,
      editable: () => !nurLesen(),
      attributes: { class: klasse, spellcheck: nurLesen() ? 'false' : 'true' },
      nodeViews: {
        kasten: kastenAnsicht,
        table: tabellenAnsicht,
        table_row: zeilenAnsicht,
        table_cell: zellenAnsicht('td'),
        table_header: zellenAnsicht('th')
      },
      /* ── Was aus der Zwischenablage kommt, ist fremd ─────────────────
         Es geht durch dieselbe Bereinigung wie jeder fremde Seitentext
         (core/sanitize.js), BEVOR ProseMirror es liest. Gefunden mit
         test:schreiben: ein eingefügtes <a href="javascript:…"> stand
         danach im Heft, und ein <img onerror> versuchte zu laufen – nur die
         Sicherheitsrichtlinie der App hielt es auf. */
      transformPastedHTML: (html) => (typeof sanitizePageHtml === 'function') ? sanitizePageHtml(html) : '',
      transformPasted: (stueck) => ohneKaesten(stueck),
      handleDoubleClick: (v, pos) => waehleWort(v, pos),
      /* Ein Bild aus der Zwischenablage wird ein Objekt auf der Seite, kein
         Text (app.js entscheidet das) */
      handlePaste(v, e, stueck) {
        if (typeof o.beimEinfuegen === 'function' && o.beimEinfuegen(e) === true) return true;
        /* In eine Zellauswahl eingefügter Text (keine Zellen) landet EINMAL
           in der ersten Zelle, wie in Word. prosemirror-tables schrieb ihn
           in jede markierte Zelle (test:schreiben). Zellen aus einer
           Tabelle übernimmt weiterhin prosemirror-tables. */
        if (v.state.selection instanceof tab.CellSelection && !(tab.pastedCells || tab.__pastedCells)(stueck)) {
          const tr = leereAuswahl(v.state);
          tr.replaceSelection(stueck);
          v.dispatch(tr.setMeta('uiEvent', 'paste').scrollIntoView());
          return true;
        }
        return false;
      },
      /* ── Tippen über eine Auswahl, die über mehrere Absätze reicht ──────
         Das erledigt ProseMirror selbst im keypress und liest das Zeichen
         mit String.fromCharCode – ein Emoji kommt dort aber in zwei
         Hälften, und die zweite verwarf der Browser: übrig blieb ein halbes
         Zeichen (test:schreiben). Hier wird die erste Hälfte aufgehoben
         und das ganze Zeichen eingesetzt, sobald die zweite kommt. */
      handleKeyPress(v, e) {
        if (e.ctrlKey || e.metaKey || e.altKey || !e.charCode) return false;
        if (/[\r\n]/.test(String.fromCharCode(e.charCode))) return false;
        const sel = v.state.selection;
        const einfach = sel instanceof TextSelection && sel.$from.sameParent(sel.$to);
        if (einfach) return false;
        /* Nur leeren – und dann NICHT selbst einsetzen: mit einer einfachen
           Marke greift ProseMirror nicht mehr ein, und der Browser setzt das
           Zeichen ein wie jedes andere, auch beide Hälften eines Emojis.
           Ein Unterdrücken hier verwarf die zweite Hälfte (gemessen). */
        v.dispatch(leereAuswahl(v.state).scrollIntoView());
        return false;
      },
      handleDOMEvents: {
        focus() { zuletzt = api; return false; },
        /* Eine Eingabe über eine IME beginnt über einer Zell- oder
           Gesamtauswahl: erst leeren. Der Browser ersetzte sonst nur, was
           davon im DOM markiert ist – eine Zelle (test:schreiben). */
        /* Eine IME meldet sich unter Windows VOR der Eingabe mit einem
           Tastendruck „Process" (229). Dort ist der richtige Augenblick zum
           Leeren – beim compositionstart hat der Browser schon begonnen, und
           das erste Zeichen stand danach doppelt da (test:schreiben). */
        keydown(v, e) {
          if (e.keyCode !== 229 && e.key !== 'Process') return false;
          const sel = v.state.selection;
          if (!(sel instanceof TextSelection) || !sel.$from.sameParent(sel.$to)) v.dispatch(leereAuswahl(v.state));
          return false;
        },
        compositionstart(v) {
          const sel = v.state.selection;
          if (!(sel instanceof TextSelection) || !sel.$from.sameParent(sel.$to)) v.dispatch(leereAuswahl(v.state));
          return false;
        },
        /* ── Abweisen, BEVOR der Browser etwas anfasst ─────────────────
           Gewöhnliches Tippen schreibt der Browser selbst in den DOM, und
           ProseMirror liest es erst danach. Ein Nein in dispatchTransaction
           käme dafür zu spät: der Buchstabe stünde schon da und ginge mit
           der nächsten Änderung doch hinaus. Gemessen im Prüfstand mit
           echten Tasten (test:tasten): A schrieb in die Zeile, die B hielt. */
        beforeinput(v, e) {
          if (nurLesen() || (typeof o.vorEingabe === 'function' && o.vorEingabe(e.inputType) === false)) {
            e.preventDefault();
            return true;
          }
          /* Getipptes über einer Auswahl ersetzt sie – siehe EINE AUSWAHL
             ERSETZEN. Geleert wird hier, eingetragen dann vom Browser wie
             jedes andere Zeichen: ein Emoji kommt von Windows in ZWEI
             Hälften, und hätte der Editor die erste selbst eingesetzt, wäre
             die zweite ins Leere gegangen (ein halbes Zeichen im Text). */
          if (e.inputType === 'insertText' && e.data) {
            // Die zweite Hälfte eines Zeichens, dessen erste hier wartet
            if (halbesZeichen && /^[\uDC00-\uDFFF]/.test(e.data) && Date.now() - halbesZeichen.zeit < 500) {
              const ganz = halbesZeichen.text + e.data;
              halbesZeichen = null;
              e.preventDefault();
              v.dispatch(v.state.tr.insertText(ganz).scrollIntoView());
              return true;
            }
            halbesZeichen = null;
            if (!v.state.selection.empty && !v.composing) {
              e.preventDefault();
              const tr = leereAuswahl(v.state);
              /* Nur die erste Hälfte eines Emojis: warten, bis die zweite
                 kommt – allein wäre sie kein Zeichen. */
              if (/^[\uD800-\uDBFF]$/.test(e.data)) halbesZeichen = { text: e.data, zeit: Date.now() };
              else tr.insertText(e.data);
              v.dispatch(tr.scrollIntoView());
              return true;
            }
          }
          return false;
        },
        mousedown(v, e) {
          if (e.button !== 0 || nurLesen()) return false;
          if (typeof o.darfKlicken === 'function' && !o.darfKlicken(e)) return false;
          /* Die Zeile gehört gerade jemand anderem (Live-Zusammenarbeit, app.js): weder eine Marke
             noch ein neuer Kasten. Der Weg über Stift und Finger (canvas/input.js) fragte das schon,
             der Klick mit der Maus kam aber hierher und legte mitten in die fremde Zeile einen Kasten. */
          if (typeof o.klickGesperrt === 'function' && o.klickGesperrt(e)) { e.preventDefault(); return true; }
          /* Viermal: die ganze Seite – wie im alten Editor. Gezählt wird
             auch selbst, denn ob der Browser über drei hinaus zählt, ist
             nirgends zugesagt. */
          if (zaehleDruck(e) >= 4) {
            e.preventDefault();
            const allesWaehlen = () => v.dispatch(v.state.tr.setSelection(new PM.state.AllSelection(v.state.doc)));
            allesWaehlen();
            v.focus();
            /* Beim Loslassen setzt Chromium die Auswahl im DOM noch einmal,
               und ProseMirror läse sie zurück – die ganze Seite war danach
               wieder nur eine Marke (gemessen im Prüfstand). Also danach
               noch einmal. */
            document.addEventListener('mouseup', () => setTimeout(allesWaehlen, 40), { once: true, capture: true });
            return true;
          }
          if (e.detail > 1 || e.shiftKey) return false;    // Doppelklick, Erweitern: ProseMirror
          if (e.target.closest && e.target.closest('.j-formula, .j-folie')) return false;
          if (trifftText(v, e.clientX, e.clientY)) return false;
          e.preventDefault();
          legeKastenAn(v, e.clientX, e.clientY);
          ziehenAusDemLeeren(v, e);
          return true;
        }
      },
      dispatchTransaction(tr) {
        const vonAussen = !!tr.getMeta('vonAussen');
        const eigeneAenderung = tr.docChanged && !vonAussen;
        if (eigeneAenderung && !tr.getMeta(KLICK)) {
          if (nurLesen()) return;
          if (typeof o.vorDemAendern === 'function' && o.vorDemAendern(tr) === false) return;
        }
        view.updateState(view.state.apply(tr));
        if (!eigeneAenderung) return;
        const html = zuHtml(view.state.doc);
        if (html === letztesHtml) {
          /* Fürs Heft hat sich nichts geändert (ein leerer Kasten kam oder
             ging, eine Auszeichnung ohne Text …). Ein Sicherungspunkt, der
             davor angelegt wurde, gehört wieder weg – sonst täte ein Strg+Z
             später sichtbar nichts (test:zufall). */
          if (!tr.getMeta(KLICK) && typeof o.ohneAenderung === 'function') o.ohneAenderung(tr);
          return;
        }
        letztesHtml = html;
        if (typeof o.beimAendern === 'function') o.beimAendern(html, tr);
      }
    });

    /* ══════════════════════════════════════════════════════════════════
       TEXT VON AUSSEN: ein Mitschreiber, Rückgängig, ein Abgleich

       Ersetzt wird nur, was sich wirklich unterscheidet. Damit wandert
       die eigene Marke von selbst mit (ProseMirror rechnet sie durch die
       Änderung hindurch), statt wie früher über Zeichenzahlen im flachen
       Text wiederhergestellt zu werden.

       Ein leerer Kasten, in dem die eigene Marke gerade steht, steht im
       eingehenden Text nicht (er wird nie gespeichert). Er wird deshalb
       mitgenommen – sonst wäre die angeklickte Stelle beim ersten
       fremden Anschlag wieder weg.
       ══════════════════════════════════════════════════════════════════ */
    function setzeHtml(html) {
      let neu = ausHtml(html || '');
      const alt = view.state.doc;
      const kopf = view.state.selection.$head;
      let eigenerLeerer = null;
      alt.forEach((node, offset) => {
        if (istLeererKasten(node) && kopf.pos > offset && kopf.pos < offset + node.nodeSize) eigenerLeerer = node;
      });
      if (eigenerLeerer) {
        const pos = einfuegeStelle(neu, eigenerLeerer.attrs.links, eigenerLeerer.attrs.oben);
        neu = neu.replace(pos, pos, new PM.model.Slice(PM.model.Fragment.from(eigenerLeerer), 0, 0));
      }
      const start = alt.content.findDiffStart(neu.content);
      letztesHtml = zuHtml(neu);
      if (start == null) return;
      let { a: endeAlt, b: endeNeu } = alt.content.findDiffEnd(neu.content);
      const ueber = start - Math.min(endeAlt, endeNeu);
      if (ueber > 0) { endeAlt += ueber; endeNeu += ueber; }
      let tr = view.state.tr.replace(start, endeAlt, neu.slice(start, endeNeu));
      /* ── Wenn das feine Einpassen etwas anderes ergibt ─────────────────
         Ein Unterschied, der über Zellen oder Kästen hinweg reicht, lässt
         sich nicht immer als offenes Stück einpassen: ProseMirror „repariert"
         es dann – eine Tabelle bekam leere Zusatzspalten, ein Kasten wurde
         zu zweien (test:schreiben, Rückgängig über eine Zellauswahl). Dann
         werden die betroffenen obersten Knoten als Ganzes getauscht; das
         Ergebnis ist damit immer genau der eingehende Text. */
      if (!tr.doc.eq(neu)) {
        let vorn = 0;
        while (vorn < alt.childCount && vorn < neu.childCount && alt.child(vorn).eq(neu.child(vorn))) vorn++;
        let hinten = 0;
        while (hinten < alt.childCount - vorn && hinten < neu.childCount - vorn
          && alt.child(alt.childCount - 1 - hinten).eq(neu.child(neu.childCount - 1 - hinten))) hinten++;
        let von = 0;
        for (let i = 0; i < vorn; i++) von += alt.child(i).nodeSize;
        let bisAlt = alt.content.size, bisNeu = neu.content.size;
        for (let i = 0; i < hinten; i++) { bisAlt -= alt.child(alt.childCount - 1 - i).nodeSize; bisNeu -= neu.child(neu.childCount - 1 - i).nodeSize; }
        tr = view.state.tr.replaceWith(von, bisAlt, neu.slice(von, bisNeu).content);
        if (!tr.doc.eq(neu)) tr = view.state.tr.replaceWith(0, alt.content.size, neu.content);
      }
      tr.setMeta('vonAussen', true);
      tr.setMeta('addToHistory', false);
      view.dispatch(tr);
    }

    /* ── Befehle für die Werkzeugleiste ───────────────────────────────── */
    function befehl(name, wert) {
      if (name === 'verweis' && wert && !/^(https?:|mailto:|inkwells:)/i.test(String(wert.href || '').trim())) return false;
      const s = view.state;
      const d = view.dispatch;
      let erledigt = false;
      switch (name) {
        case 'fett': erledigt = cmd.toggleMark(M.strong)(s, d); break;
        case 'kursiv': erledigt = cmd.toggleMark(M.em)(s, d); break;
        case 'unterstrichen': erledigt = cmd.toggleMark(M.underline)(s, d); break;
        case 'durchgestrichen': erledigt = cmd.toggleMark(M.strike)(s, d); break;
        case 'farbe': {
          wert = wert ? SeitenSchema.farbeEinheitlich(wert) : wert;
          const { from, to, empty } = s.selection;
          const tr = s.tr;
          if (empty) {
            tr.addStoredMark(M.farbe.create({ farbe: wert }));
          } else {
            tr.removeMark(from, to, M.farbe);
            if (wert) tr.addMark(from, to, M.farbe.create({ farbe: wert }));
          }
          d(tr); erledigt = true; break;
        }
        case 'ueberschrift': {
          const stufe = +wert || 0;
          const { $from } = s.selection;
          const istSchon = $from.parent.type === N.heading && $from.parent.attrs.stufe === stufe;
          erledigt = (stufe && !istSchon)
            ? cmd.setBlockType(N.heading, { stufe })(s, d)
            : cmd.setBlockType(N.paragraph)(s, d);
          break;
        }
        case 'aufzaehlung':
        case 'nummerierung': {
          const typ = name === 'aufzaehlung' ? N.bullet_list : N.ordered_list;
          const { $from } = s.selection;
          const inListe = $from.depth >= 2 && $from.node($from.depth - 2) && $from.node($from.depth - 2).type === typ;
          if (inListe && !wert) erledigt = liste.liftListItem(N.list_item)(s, d);
          else erledigt = liste.wrapInList(typ, wert ? { form: wert } : null)(s, d);
          break;
        }
        case 'ausrichtung': {
          const { from, to } = s.selection;
          const tr = s.tr;
          s.doc.nodesBetween(from, to, (node, pos) => {
            if (node.type === N.paragraph || node.type === N.heading) {
              tr.setNodeMarkup(pos, null, { ...node.attrs, ausrichtung: wert && wert !== 'left' ? wert : null });
            }
          });
          d(tr); erledigt = true; break;
        }
        case 'einruecken': erledigt = liste.sinkListItem(N.list_item)(s, d); break;
        case 'ausruecken': erledigt = liste.liftListItem(N.list_item)(s, d); break;

        /* Eine Aufzählung in einer bestimmten Form (core/lists.js kennt die
           Formen): { tag: 'UL'|'OL', form: 'disc'|'decimal'|…, immerSetzen }.
           Wie dort: dieselbe Form noch einmal schaltet sie aus, eine andere
           Form derselben Art stellt nur um. */
        case 'liste': {
          const typ = wert.tag === 'OL' ? N.ordered_list : N.bullet_list;
          const hier = listeUnterMarke(s);
          if (hier) {
            const gleich = hier.node.type === typ && (hier.node.attrs.form || standardForm(typ)) === wert.form;
            if (gleich && !wert.immerSetzen) return befehl('listeWeg');
            d(s.tr.setNodeMarkup(hier.pos, typ, { ...hier.node.attrs, form: wert.form }));
            erledigt = true;
          } else {
            erledigt = liste.wrapInList(typ, { form: wert.form })(s, d);
          }
          break;
        }
        case 'listeWeg': {
          for (let runde = 0; runde < 12 && listeUnterMarke(view.state); runde++) {
            if (!liste.liftListItem(N.list_item)(view.state, view.dispatch)) break;
            erledigt = true;
          }
          break;
        }
        /* Der Haken einer Ankreuzliste – wert ist das <li>, auf das geklickt wurde */
        case 'haken': {
          let pos;
          try { pos = view.posAtDOM(wert, 0); } catch (e) { return false; }
          const $p = s.doc.resolve(pos);
          for (let t = $p.depth; t > 0; t--) {
            const n = $p.node(t);
            if (n.type !== N.list_item) continue;
            d(s.tr.setNodeMarkup($p.before(t), null, { ...n.attrs, erledigt: !n.attrs.erledigt }));
            erledigt = true;
            break;
          }
          break;
        }
        /* HTML an der Marke einsetzen (eine neue Tabelle, core/tables.js).
           Geht durch Bereinigung und Schema wie jeder andere Text – was
           das Schema nicht kennt, kommt nicht hinein. Ein eigener Schritt
           im Verlauf, wie Einfügen. */
        case 'einsetzenHtml': {
          const halter = document.createElement('div');
          halter.innerHTML = (typeof sanitizePageHtml === 'function') ? sanitizePageHtml(wert) : '';
          const stueck = PM.model.DOMParser.fromSchema(schema).parseSlice(halter, { preserveWhitespace: 'full' });
          d(s.tr.replaceSelection(stueck).setMeta('uiEvent', 'paste').scrollIntoView());
          erledigt = true;
          break;
        }

        /* Die markierte Stelle als Kommentar (core/comments.js). Gibt den
           markierten Text zurück, oder null ohne Auswahl. */
        case 'kommentar': {
          const { from, to, empty } = s.selection;
          if (empty) return null;
          const zitat = s.doc.textBetween(from, to, ' ');
          if (!zitat.trim()) return null;
          d(s.tr.addMark(from, to, M.kommentar.create({ cid: String(wert) })));
          return zitat;
        }

        /* Dasselbe an einer Stelle, die nicht ausgewählt ist: { cid, range }
           mit einem DOM-Bereich in diesem Editor. Der Besitzer arbeitet so
           Kommentare aus dem Briefkasten ein (ui/kommentarPost.js), ohne
           jemandem die Auswahl zu verstellen. */
        case 'kommentarStelle': {
          const r = wert && wert.range;
          if (!r) return null;
          let from, to;
          try {
            from = view.posAtDOM(r.startContainer, r.startOffset);
            to = view.posAtDOM(r.endContainer, r.endOffset);
          } catch (e) { return null; }
          if (!(to > from)) return null;
          const zitat = s.doc.textBetween(from, to, ' ');
          if (!zitat.trim()) return null;
          /* Nicht in den Verlauf: ein Strg+Z des Besitzers nähme sonst die
             Marke weg – und mit ihr den Kommentar (pruneComments). */
          d(s.tr.addMark(from, to, M.kommentar.create({ cid: String(wert.cid) }))
            .setMeta('addToHistory', false));
          return zitat;
        }

        /* Ein Verweis: { href, text, dom? }. Mit dom wird ein vorhandener
           Verweis ersetzt, sonst die Auswahl (ui/links.js). */
        case 'verweis': {
          /* Über einer Zell- oder Gesamtauswahl: erst leeren, dann an die Marke –
             sonst ersetzte der Verweis nur die erste Zelle (test:schreiben) */
          if (!wert.dom && !(s.selection instanceof TextSelection)) {
            d(leereAuswahl(s));
            return befehl('verweis', wert);
          }
          let { from, to } = s.selection;
          if (wert.dom) {
            try {
              from = view.posAtDOM(wert.dom, 0);
              to = from + (wert.dom.textContent || '').length;
            } catch (e) { return false; }
          }
          const text = wert.text || s.doc.textBetween(from, to, ' ') || wert.href;
          const marken = s.doc.resolve(from).marks().filter(m => m.type !== M.link);
          const knoten = schema.text(text, marken.concat(M.link.create({ href: wert.href })));
          const tr = s.tr.replaceWith(from, to, knoten);
          tr.setSelection(TextSelection.create(tr.doc, from + text.length));
          tr.setStoredMarks(marken);
          d(tr);
          erledigt = true;
          break;
        }
        default: return false;
      }
      view.focus();
      return erledigt;
    }

    function standardForm(typ) { return typ === N.ordered_list ? 'decimal' : 'disc'; }

    /** Die innerste Liste um die Marke: { node, pos } oder null */
    function listeUnterMarke(s) {
      const $f = s.selection.$from;
      for (let t = $f.depth; t > 0; t--) {
        const n = $f.node(t);
        if (n.type === N.bullet_list || n.type === N.ordered_list) return { node: n, pos: $f.before(t) };
      }
      return null;
    }

    /** Welche Auszeichnungen an der Marke gelten – für die Knöpfe der Leiste */
    function zustand() {
      const s = view.state;
      const { from, to, empty, $from } = s.selection;
      const hat = (typ) => empty
        ? !!typ.isInSet(s.storedMarks || $from.marks())
        : s.doc.rangeHasMark(from, to, typ);
      const farbMarke = M.farbe.isInSet(s.storedMarks || $from.marks());
      const l = listeUnterMarke(s);
      return {
        fett: hat(M.strong), kursiv: hat(M.em), unterstrichen: hat(M.underline),
        durchgestrichen: hat(M.strike),
        ueberschrift: $from.parent.type === N.heading ? $from.parent.attrs.stufe : 0,
        farbe: farbMarke ? farbMarke.attrs.farbe : null,
        liste: l ? (l.node.attrs.form || standardForm(l.node.type)) : null
      };
    }

    /* ══════════════════════════════════════════════════════════════════
       WAS UNTEN ÜBER DAS BLATT HINAUSRAGT

       Wie in Word: was nicht mehr aufs Blatt passt, läuft auf der
       nächsten Seite weiter. Gemessen wird ZEILE für Zeile – ein langer
       Absatz wird an der ersten Zeile geteilt, die über die Unterkante
       ragt, nicht als Ganzes verschoben.

       Ein Bereich ist ein Kasten oder der Fluss einer älteren Seite. Es
       wird jeweils der erste Bereich behandelt, der übersteht; die Folge
       seite prüft danach sich selbst (app.js), so läuft ein langer Text
       Seite für Seite weiter.

       @param {number} grenze  Unterkante in Seiten-Pixeln (im Textfeld)
       @returns {null | { stueck, links, marke }}
         stueck  was hinüber muss (ein Slice dieses Schemas)
         links   die linke Kante des Kastens, aus dem es kam
         marke   wie viele Zeichen nach dem Anfang des Stücks die eigene
                 Marke stand – oder null, wenn sie nicht darin stand
       ══════════════════════════════════════════════════════════════════ */
    function nimmUeberlauf(grenze) {
      const s = view.state;
      const m = masse(view.dom);
      const unten = (pos) => {
        try { return (view.coordsAtPos(pos, 1).bottom - m.r.top) / m.zoom; } catch (e) { return 0; }
      };

      // Die Bereiche: jeder Kasten und der Fluss davor
      const bereiche = [];
      let flussEnde = 0;
      s.doc.forEach((node, offset) => {
        if (node.type === N.kasten) bereiche.push({ von: offset + 1, bis: offset + node.nodeSize - 1, kasten: offset, links: node.attrs.links });
        else flussEnde = offset + node.nodeSize;
      });
      if (flussEnde > 0) bereiche.unshift({ von: 0, bis: flussEnde, kasten: null, links: 0 });

      for (const b of bereiche) {
        // Jede Stelle, an der Text stehen kann – in Lesereihenfolge
        const stellen = [];
        s.doc.nodesBetween(b.von, b.bis, (node, pos) => {
          if (!node.isTextblock) return true;
          for (let i = 0; i <= node.content.size; i++) stellen.push(pos + 1 + i);
          return false;
        });
        if (!stellen.length || unten(stellen.at(-1)) <= grenze + 1) continue;

        // Die erste Stelle, deren Zeile über die Kante ragt
        let lo = 0, hi = stellen.length - 1;
        while (lo < hi) {
          const mitte = (lo + hi) >> 1;
          if (unten(stellen[mitte]) > grenze + 1) hi = mitte; else lo = mitte + 1;
        }
        let schnitt = stellen[lo];
        const $s = s.doc.resolve(schnitt);
        /* Steht davor ein Umbruch (Umschalt+Enter), ist ER die Zeilengrenze:
           er geht mit weg, sonst bliebe hier eine leere Zeile über der Kante
           stehen (test:schreiben, „Text ragt über die Unterkante"). */
        let loeschVon = schnitt;
        if ($s.nodeBefore && $s.nodeBefore.type === N.hard_break) loeschVon = schnitt - 1;
        // Am Anfang eines Absatzes geht der ganze Absatz, nicht ein leerer Rest
        if ($s.parentOffset === 0) { schnitt = $s.before(); loeschVon = schnitt; }

        /* ── Eine Tabelle wandert als Ganzes ───────────────────────────────
           Eine Tabellenzeile lässt sich nicht teilen. Ein Schnitt mitten in
           ihr nahm den Inhalt der Zellen mit, liess die Zeile aber stehen –
           sie ragte weiter über, und der nächste Versuch schnitt wieder dort.
           Seite um Seite, bis die App abstürzte (test:schreiben, „unten am
           Blatt × Tabelle einfügen"). */
        for (let t = $s.depth; t > 0; t--) {
          if ($s.node(t).type !== N.table) continue;
          /* Steht die Tabelle unmittelbar im Kasten (oder im Fluss), wird
             sie geteilt wie in Word – siehe tabelleTeilen. Sonst (eine
             Tabelle in einer Liste) wandert sie als Ganzes. */
          const tabPos = $s.before(t);
          const eltern = $s.node(t - 1);
          if (eltern.type === N.kasten || t - 1 === 0) {
            const geteilt = tabelleTeilen(s, tabPos, $s.node(t), b, grenze, unten);
            if (geteilt) {
              view.dispatch(geteilt.tr.setMeta('ueberlauf', true).setMeta('ohneVerlauf', true));
              return { stueck: geteilt.stueck, links: b.links, marke: geteilt.marke };
            }
          }
          schnitt = tabPos; loeschVon = schnitt;
          break;
        }

        /* ── Was auf keine Seite passt, bleibt ──────────────────────────────
           Müsste der GANZE Kasten hinüber, obwohl er schon in der ersten
           Zeile steht, wäre er auf der nächsten Seite genauso zu gross – und
           auf der übernächsten auch. Dann wird nichts verschoben. */
        const { pt } = masse(view.dom);
        if (loeschVon <= b.von && (b.kasten === null || s.doc.nodeAt(b.kasten).attrs.oben <= Math.round(pt))) continue;

        const ganzerKasten = b.kasten !== null && loeschVon <= b.von;
        const stueck = s.doc.slice(Math.max(schnitt, b.von), b.bis);
        const kopf = s.selection.head;
        const marke = (kopf >= loeschVon && kopf <= b.bis)
          ? s.doc.textBetween(Math.max(schnitt, b.von), Math.max(kopf, schnitt), '', '').length : null;

        const tr = s.tr;
        if (ganzerKasten) tr.delete(b.kasten, b.bis + 1);
        else tr.delete(loeschVon, b.bis);
        tr.setMeta('ueberlauf', true);
        /* Kein eigener Schritt: der Überlauf gehört zu dem, was ihn
           ausgelöst hat (Tippen, Einfügen) – dessen Sicherungspunkt steht
           schon. Sonst brauchte ein Einfügen zwei Strg+Z (test:schreiben). */
        tr.setMeta('ohneVerlauf', true);
        view.dispatch(tr);
        return { stueck, links: b.links, marke };
      }
      return null;
    }

    /* ══════════════════════════════════════════════════════════════════
       EINE TABELLE ÜBER DIE SEITENGRENZE TEILEN – WIE IN WORD

       Zeilen, die ganz passen, bleiben. Die Zeile, die über die Kante
       ragt, wird geteilt: jede ihrer Zellen an der ersten Zeile, die
       übersteht – der Rest jeder Zelle wird die erste Zeile der
       Fortsetzung. Die Fortsetzung ist eine Tabelle mit denselben Spalten
       oben auf der nächsten Seite; was im Kasten unter der Tabelle stand,
       geht mit.

       Ohne das ragte eine Tabelle mit viel Text in einer Zelle über das
       Blatt (test:schreiben, lange Texte), denn eine Zeile, die höher ist
       als eine Seite, passte nirgends hin.

       @returns {null | { tr, stueck, marke }}  null: so geht es nicht
       ══════════════════════════════════════════════════════════════════ */
    function tabelleTeilen(s, tabPos, tabelle, b, grenze, unten) {
      const zeilenVon = (pos, node) => {
        const aus = [];
        node.forEach((z, off) => aus.push({ node: z, pos: pos + 1 + off }));
        return aus;
      };
      const zeilen = zeilenVon(tabPos, tabelle);

      // Die erste Stelle in einem Bereich, deren Zeile über die Kante ragt
      const ersteUeber = (von, bis) => {
        const stellen = [];
        s.doc.nodesBetween(von, bis, (node, pos) => {
          if (!node.isTextblock) return true;
          for (let i = 0; i <= node.content.size; i++) stellen.push(pos + 1 + i);
          return false;
        });
        if (!stellen.length || unten(stellen.at(-1)) <= grenze + 1) return null;
        let lo = 0, hi = stellen.length - 1;
        while (lo < hi) { const mi = (lo + hi) >> 1; if (unten(stellen[mi]) > grenze + 1) hi = mi; else lo = mi + 1; }
        return stellen[lo];
      };

      /* Die erste Zeile, die über die Kante ragt – Zelle für Zelle geprüft:
         nebeneinander stehende Zellen laufen nicht von oben nach unten, die
         kurze zweite Zelle endet hoch oben neben einer langen ersten. */
      const zeileUeber = (z) => {
        let ueber = false;
        z.node.forEach((zelle, off) => {
          const zPos = z.pos + 1 + off;
          if (!ueber && ersteUeber(zPos, zPos + zelle.nodeSize) !== null) ueber = true;
        });
        return ueber;
      };
      let r = zeilen.findIndex(zeileUeber);
      if (r < 0) return null;

      // Diese Zeile Zelle für Zelle teilen
      const zeile = zeilen[r];
      const oberhalb = [], unterhalb = [];
      let obenEtwas = false;
      zeile.node.forEach((zelle, off) => {
        const zPos = zeile.pos + 1 + off;
        let schnitt = ersteUeber(zPos, zPos + zelle.nodeSize);
        let rel = zelle.content.size;
        if (schnitt !== null) {
          const $c = s.doc.resolve(schnitt);
          rel = ($c.parentOffset === 0 ? $c.before() : schnitt) - (zPos + 1);
          if ($c.nodeBefore && $c.nodeBefore.type === N.hard_break) rel = Math.max(0, rel - 1);
        }
        const vorn = zelle.content.cut(0, Math.max(0, rel));
        const hinten = zelle.content.cut(Math.max(0, rel));
        if (vorn.size && vorn.textBetween(0, vorn.size, '', '￼').trim()) obenEtwas = true;
        const fuell = (inhalt) => (inhalt.size ? inhalt : PM.model.Fragment.from(N.paragraph.create()));
        oberhalb.push(zelle.type.create(zelle.attrs, fuell(vorn)));
        unterhalb.push(zelle.type.create(zelle.attrs, fuell(hinten)));
      });

      const obereZeilen = zeilen.slice(0, r).map(z => z.node);
      const untereZeilen = [];
      if (obenEtwas) {
        obereZeilen.push(zeile.node.type.create(zeile.node.attrs, oberhalb));
        untereZeilen.push(zeile.node.type.create(zeile.node.attrs, unterhalb));
      } else {
        untereZeilen.push(zeile.node);   // nichts davon passt: die ganze Zeile geht
      }
      for (const z of zeilen.slice(r + 1)) untereZeilen.push(z.node);

      // Passt gar nichts von der Tabelle und steht sie schon ganz oben, hilft Verschieben nicht
      if (!obereZeilen.length) return null;

      const obenTab = tabelle.type.create(tabelle.attrs, obereZeilen);
      const untenTab = tabelle.type.create({ ...tabelle.attrs, x: null, y: null }, untereZeilen);
      const ende = tabPos + tabelle.nodeSize;
      const danach = s.doc.slice(ende, b.bis).content;
      const stueck = new PM.model.Slice(PM.model.Fragment.from(untenTab).append(danach), 0, 0);

      // Stand die Marke im Teil, der wandert, geht sie mit
      const kopf = s.selection.head;
      let marke = null;
      if (kopf >= tabPos && kopf <= b.bis) {
        const davor = s.doc.textBetween(tabPos, kopf, '', '').length;
        const bleibt = obenTab.textContent.length;
        if (davor >= bleibt) marke = davor - bleibt;
      }

      const tr = s.tr.replaceWith(tabPos, b.bis, obenTab);
      return { tr, stueck, marke };
    }

    /**
     * Nimmt Übergelaufenes von der Seite davor auf: oben auf dem Blatt, an
     * derselben linken Kante. Steht dort schon ein Kasten (der Rest vom
     * letzten Mal), geht es an dessen Anfang – der Text läuft weiter.
     * @returns {boolean} ob die Marke jetzt hier steht
     */
    function nimmAuf(ueber) {
      const s = view.state;
      const { pt } = masse(view.dom);
      const oben = Math.round(pt);
      let ziel = null;
      s.doc.forEach((node, offset) => {
        if (!ziel && node.type === N.kasten && node.attrs.oben === oben && node.attrs.links === ueber.links) ziel = offset;
      });

      const tr = s.tr;
      let anfang;
      if (ziel !== null) {
        anfang = ziel + 1;
        tr.replace(anfang, anfang, ueber.stueck);
      } else {
        const pos = einfuegeStelle(s.doc, ueber.links, oben);
        tr.insert(pos, N.kasten.create({ links: ueber.links, oben }, N.paragraph.create()));
        anfang = pos + 1;
        tr.replace(anfang, anfang + N.paragraph.create().nodeSize, ueber.stueck);
      }
      tr.setMeta('ohneVerlauf', true);
      const hier = ueber.marke !== null;
      if (hier) tr.setSelection(TextSelection.near(tr.doc.resolve(stelleNachZeichen(tr.doc, anfang, ueber.marke))));
      view.dispatch(tr.scrollIntoView());
      if (hier) view.focus();
      return hier;
    }

    /** Die Stelle, die n Zeichen hinter `ab` liegt – über Absatzgrenzen hinweg */
    function stelleNachZeichen(doc, ab, n) {
      let rest = n;
      let gefunden = null;
      doc.nodesBetween(ab, doc.content.size, (node, pos) => {
        if (gefunden !== null) return false;
        if (!node.isText) return true;
        const anf = Math.max(pos, ab);
        const laenge = node.nodeSize - (anf - pos);
        if (rest <= laenge) { gefunden = anf + rest; return false; }
        rest -= laenge;
        return false;
      });
      if (gefunden !== null) return gefunden;
      return Math.min(doc.content.size, ab + 1);
    }

    /* ══════════════════════════════════════════════════════════════════
       MARKIEREN, DAS NEBEN DEM TEXT ANFÄNGT

       Links vom Textfeld liegt der Rand der Seite. Genau dort setzt man
       an, um eine Zeile zu markieren – und dort beginnt der Browser nie
       eine Auswahl, weil der Druck nicht im Feld war. Der Druck wird
       deshalb auf die nächste Stelle der Zeile im Feld gezogen; das
       Ziehen erweitert die Auswahl bis zum Zeiger. Ein blosser Klick
       setzt nur die Marke.

       Aufgerufen von canvas/input.js für einen Mausdruck auf der Seite
       ausserhalb des Textfelds.
       ══════════════════════════════════════════════════════════════════ */
    function randMarkieren(e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !view.editable) return false;
      const r = view.dom.getBoundingClientRect();
      const stelle = (x, y) => view.posAtCoords({
        left: Math.min(Math.max(x, r.left + 1), r.right - 1),
        top: Math.min(Math.max(y, r.top + 1), r.bottom - 1)
      });
      const a = stelle(e.clientX, e.clientY);
      if (!a) return false;
      e.preventDefault();
      view.focus();
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(a.pos))));
      const anker = view.state.selection.anchor;

      const zieht = (ev) => {
        const b = stelle(ev.clientX, ev.clientY);
        if (!b) return;
        const doc = view.state.doc;
        view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(anker), doc.resolve(b.pos))));
      };
      const ende = () => {
        document.removeEventListener('pointermove', zieht, true);
        document.removeEventListener('pointerup', ende, true);
        document.removeEventListener('pointercancel', ende, true);
      };
      document.addEventListener('pointermove', zieht, true);
      document.addEventListener('pointerup', ende, true);
      document.addEventListener('pointercancel', ende, true);
      return true;
    }

    /* ══════════════════════════════════════════════════════════════════
       WAS core/tables.js AM DOM GEZOGEN HAT, INS MODELL

       Lage (x/y), Spaltenbreiten (<col width>) und Zeilenhöhen
       (<tr height>) werden während des Ziehens am DOM gesetzt – flüssig,
       ohne bei jedem Bild einen Schritt im Modell. Am Ende des Zugs liest
       dies das Ergebnis ab. Der Sicherungspunkt steht da schon
       (tables.js setzt ihn beim Anfassen), daher ohneVerlauf.
       ══════════════════════════════════════════════════════════════════ */
    function tabellenUebernehmen() {
      const s = view.state;
      const tr = s.tr;
      s.doc.descendants((node, pos) => {
        if (node.type !== N.table) return true;
        const dom = view.nodeDOM(pos);
        if (!dom || dom.tagName !== 'TABLE') return false;
        const zahl = (w) => (w === null || w === '' || isNaN(parseFloat(w))) ? null : SeitenSchema.px(w);
        const cols = [...dom.querySelectorAll(':scope > colgroup > col')];
        const neu = {
          ...node.attrs,
          x: dom.hasAttribute('x') ? zahl(dom.getAttribute('x')) : null,
          y: dom.hasAttribute('y') ? zahl(dom.getAttribute('y')) : null,
          spalten: cols.length ? cols.map(c => zahl(c.getAttribute('width'))) : null
        };
        if (JSON.stringify(neu) !== JSON.stringify(node.attrs)) tr.setNodeMarkup(pos, null, neu);
        node.forEach((zeile, off) => {
          const zdom = view.nodeDOM(pos + 1 + off);
          if (!zdom) return;
          const hoehe = zahl(zdom.getAttribute('height'));
          if (hoehe !== zeile.attrs.hoehe) tr.setNodeMarkup(pos + 1 + off, null, { ...zeile.attrs, hoehe });
        });
        return false;
      });
      if (!tr.docChanged) return false;
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
      return true;
    }

    /* ── Eine Tabelle zum Verschieben frei auf das Blatt stellen ─────────
       Eine Tabelle IN einem Kasten wäre mit x/y relativ zum Kasten gesetzt,
       tables.js rechnet aber relativ zum Textfeld. Sie wird deshalb zuerst
       aus dem Kasten gehoben – an genau die Stelle, an der sie gerade zu
       sehen ist – und erst dann gezogen.
       @returns {HTMLElement} die Tabelle, die jetzt auf dem Blatt steht */
    function tabelleFreistellen(tableDom) {
      let pos = null;
      view.state.doc.descendants((n, p) => {
        if (pos !== null) return false;
        if (n.type === N.table && view.nodeDOM(p) === tableDom) { pos = p; return false; }
        return true;
      });
      if (pos === null) return tableDom;
      const node = view.state.doc.nodeAt(pos);
      if (view.state.doc.resolve(pos).depth === 0 && node.attrs.x !== null) return tableDom;

      const m = masse(view.dom);
      const r = tableDom.getBoundingClientRect();
      const x = Math.max(0, Math.round((r.left - m.r.left) / m.zoom));
      const y = Math.max(0, Math.round((r.top - m.r.top) / m.zoom));
      const tr = view.state.tr.delete(pos, pos + node.nodeSize);
      const ziel = tr.doc.content.size;
      tr.insert(ziel, node.type.create({ ...node.attrs, x, y }, node.content));
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
      const neu = view.nodeDOM(view.state.doc.content.size - node.nodeSize);
      return neu || tableDom;
    }

    /* ── Zeilen und Spalten (die Leiste neben der Tabelle) ───────────────
       Über die Befehle von prosemirror-tables, die auch verbundene Zellen
       richtig behandeln. Die gemerkten Spaltenbreiten wandern mit. */
    function tabelleBefehl(zelleDom, art) {
      const inhalt = zelleDom && zelleDom.querySelector(':scope > .j-zelle');
      if (!inhalt) return false;
      let pos;
      try { pos = view.posAtDOM(inhalt, 0); } catch (e) { return false; }
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));
      const spalteVon = (s) => {
        const $c = tab.selectionCell(s);
        const karte = tab.TableMap.get($c.node(-1));
        return karte.colCount($c.pos - $c.start(-1));
      };
      const spalte = spalteVon(view.state);
      const mitBreiten = (aendere) => (tr) => {
        const $f = tr.selection.$from;
        for (let t = $f.depth; t > 0; t--) {
          const n = $f.node(t);
          if (n.type !== N.table) continue;
          if (n.attrs.spalten) {
            const sp = n.attrs.spalten.slice();
            aendere(sp);
            tr.setNodeMarkup($f.before(t), null, { ...n.attrs, spalten: sp });
          }
          break;
        }
        view.dispatch(tr);
      };
      const s = view.state;
      let erledigt = false;
      switch (art) {
        case 'zeileDanach': erledigt = tab.addRowAfter(s, view.dispatch); break;
        case 'zeileWeg': erledigt = tab.deleteRow(s, view.dispatch); break;
        case 'spalteDanach': erledigt = tab.addColumnAfter(s, mitBreiten(sp => sp.splice(spalte + 1, 0, null))); break;
        case 'spalteWeg': erledigt = tab.deleteColumn(s, mitBreiten(sp => sp.splice(spalte, 1))); break;
        case 'tabelleWeg': erledigt = tab.deleteTable(s, view.dispatch); break;
        default: return false;
      }
      view.focus();
      return erledigt;
    }

    /* ── Ein Wort aus Handschrift an eine Stelle setzen ─────────────────
       ui/schoeneSchrift.js: das Wort steht dort, wo es geschrieben wurde,
       in der Grösse der Schrift. Kein Klick, kein Verlauf von hier aus –
       den Sicherungspunkt legt der Aufrufer an, weil sich im selben
       Schritt auch die Striche ändern. */
    function legeWortAn({ links, oben, groesse, text, farbe, dicke }) {
      if (!text) return null;
      const { state } = view;
      const pos = einfuegeStelle(state.doc, links, oben);
      const marken = farbe && schema.marks.farbe ? [schema.marks.farbe.create({ farbe })] : null;
      const kasten = N.kasten.create({ links, oben, groesse: groesse || 0, hand: true, dicke: dicke || 0 },
        N.paragraph.create(null, schema.text(text, marken)));
      const tr = state.tr.insert(pos, kasten);
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
      return { pos, dom: view.nodeDOM(pos) };
    }

    /* ── Wörter aus Handschrift wegradieren ───────────────────────────
       canvas/input.js fragt beim Radieren: trifft(dom) entscheidet je
       Kasten mit Handschrift-Wort. Getroffene gehen ganz weg – ein halbes
       Wort gibt es nicht. Ohne eigenen Verlauf: den Sicherungspunkt hat
       der Radierer beim Aufsetzen angelegt. */
    function entferneHandKaesten(trifft) {
      const weg = [];
      view.state.doc.forEach((node, offset) => {
        if (node.type !== N.kasten || !node.attrs.hand) return;
        const dom = view.nodeDOM(offset);
        if (dom && trifft(dom)) weg.push({ von: offset, bis: offset + node.nodeSize });
      });
      if (!weg.length) return 0;
      const tr = view.state.tr;
      for (const w of weg.reverse()) tr.delete(w.von, w.bis);
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
      return weg.length;
    }

    /* ── Wörter unter einem Gekritzel (canvas/input.js, versucheWegzukritzeln) ──
       Liefert je Wort seinen Bereich im Dokument und sein Rechteck auf dem
       Bildschirm; was davon wegkommt, entscheidet der Aufrufer mit der
       Rechnung in core/kritzelRechnung.js. Ein Wort aus Handschrift (Kasten
       mit hand) zählt als Ganzes, wie beim Radierer. Blöcke, die den Bereich
       nicht berühren, werden gar nicht erst Wort für Wort vermessen – eine
       lange Seite wäre sonst bei jedem Gekritzel ganz durchzumessen. */
    function woerterImBereich(bereich) {
      const aus = [];
      const schneidet = (r) => r && r.right >= bereich.left && r.left <= bereich.right
        && r.bottom >= bereich.top && r.top <= bereich.bottom;
      const rechteckVon = (pos) => {
        const dom = view.nodeDOM(pos);
        return dom?.getBoundingClientRect ? dom.getBoundingClientRect() : null;
      };
      view.state.doc.descendants((node, pos) => {
        if (node.type === N.kasten && node.attrs.hand) {
          const dom = view.nodeDOM(pos);
          if (dom) {
            const b = document.createRange();
            b.selectNodeContents(dom);
            const r = b.getBoundingClientRect();
            if (r.width && r.height && schneidet(r)) aus.push({ von: pos, bis: pos + node.nodeSize, rechteck: r, hand: true });
          }
          return false;
        }
        const r = rechteckVon(pos);
        if (r && (r.width || r.height) && !schneidet(r)) return false;
        if (!node.isTextblock) return true;
        // Jedes Zeichen mit seiner Stelle; Eingebettetes (Formel, Bild) trennt Wörter wie ein Leerzeichen
        let text = '';
        const stellen = [];
        node.forEach((kind, off) => {
          if (kind.isText) {
            for (let i = 0; i < kind.text.length; i++) { text += kind.text[i]; stellen.push(pos + 1 + off + i); }
          } else { text += ' '; stellen.push(-1); }
        });
        for (const m of text.matchAll(/\S+/g)) {
          const von = stellen[m.index], bis = stellen[m.index + m[0].length - 1] + 1;
          let a, z;
          try { a = view.coordsAtPos(von, 1); z = view.coordsAtPos(bis, -1); } catch (e) { continue; }
          // Bricht ein Wort um, zählt sein erstes Stück – Wörter, die umbrechen, sind selten
          const rechteck = z.top >= a.bottom - 1
            ? { left: a.left, right: Math.max(a.left + 1, a.right), top: a.top, bottom: a.bottom }
            : { left: Math.min(a.left, z.left), right: Math.max(a.right, z.right), top: Math.min(a.top, z.top), bottom: Math.max(a.bottom, z.bottom) };
          if (schneidet(rechteck)) aus.push({ von, bis, rechteck, hand: false });
        }
        return false;
      });
      return aus;
    }

    /* Nimmt die Wörter aus woerterImBereich weg. Ein Leerzeichen geht mit
       (das folgende, sonst das davorstehende), damit keine doppelten
       stehenbleiben; ein Textkasten, der dabei leer wird, geht ganz. Ohne
       eigenen Verlauf: den Sicherungspunkt hat der Strich beim Aufsetzen
       angelegt (canvas/input.js), Strg+Z bringt alles in einem Schritt zurück. */
    function entferneWoerter(woerter) {
      if (!woerter || !woerter.length) return 0;
      const doc = view.state.doc;
      const bereiche = woerter.map(w => {
        let { von, bis } = w;
        if (!w.hand) {
          const $b = doc.resolve(bis), $v = doc.resolve(von);
          if ($b.parent.isTextblock && doc.textBetween(bis, Math.min(bis + 1, $b.end())) === ' ') bis += 1;
          else if ($v.parent.isTextblock && von > $v.start() && doc.textBetween(von - 1, von) === ' ') von -= 1;
        }
        return { von, bis };
      }).sort((x, y) => x.von - y.von);
      // Überlappende zusammenfassen – zwei Wörter teilen sich sonst ihr Leerzeichen
      const zusammen = [];
      for (const b of bereiche) {
        const l = zusammen.at(-1);
        if (l && b.von <= l.bis) l.bis = Math.max(l.bis, b.bis);
        else zusammen.push({ ...b });
      }
      // Welche gewöhnlichen Kästen berührt wurden – sie gehen ganz, wenn nichts übrig bleibt
      const kaesten = new Set();
      for (const b of zusammen) {
        const $v = doc.resolve(b.von);
        for (let t = $v.depth; t > 0; t--) {
          if ($v.node(t).type === N.kasten) { kaesten.add($v.before(t)); break; }
        }
      }
      const tr = view.state.tr;
      for (const b of zusammen.reverse()) tr.delete(b.von, b.bis);
      const leere = [];
      for (const k of kaesten) {
        const pos = tr.mapping.map(k, 1);
        const node = tr.doc.nodeAt(pos);
        if (node && node.type === N.kasten && !node.textContent.trim()) leere.push({ pos, groesse: node.nodeSize });
      }
      for (const l of leere.sort((x, y) => y.pos - x.pos)) tr.delete(l.pos, l.pos + l.groesse);
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
      return woerter.length;
    }

    /* ── Den Text eines Handschrift-Wortes tauschen ──────────────────────
       Aus dem Menü der Lesarten (ui/schoeneSchrift.js). Die Auszeichnung
       des Wortes (seine Farbe) bleibt. Ohne eigenen Verlauf – den
       Sicherungspunkt legt der Aufrufer an. */
    function setzeHandText(dom, text) {
      if (!text) return false;
      let ziel = null;
      view.state.doc.forEach((node, offset) => {
        if (!ziel && node.type === N.kasten && node.attrs.hand && view.nodeDOM(offset) === dom) ziel = { node, offset };
      });
      if (!ziel) return false;
      let marken = null;
      ziel.node.descendants(n => { if (!marken && n.isText) marken = n.marks; return !marken; });
      const absatz = N.paragraph.create(null, schema.text(text, marken || null));
      const tr = view.state.tr.replaceWith(ziel.offset + 1, ziel.offset + ziel.node.nodeSize - 1, absatz);
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
      return true;
    }

    /** Die Lage eines solchen Kastens nachträglich verschieben (Grundlinie nachmessen). */
    function setzeKastenLage(pos, links, oben) {
      const node = view.state.doc.nodeAt(pos);
      if (!node || node.type !== N.kasten) return false;
      const tr = view.state.tr.setNodeMarkup(pos, null, { ...node.attrs, links, oben });
      tr.setMeta('ohneVerlauf', true);
      view.dispatch(tr);
      return true;
    }

    const api = {
      legeWortAn,
      entferneHandKaesten,
      setzeHandText,
      woerterImBereich,
      entferneWoerter,
      setzeKastenLage,
      view,
      tabellenUebernehmen,
      tabelleFreistellen,
      tabelleBefehl,
      randMarkieren,
      nimmUeberlauf,
      nimmAuf,
      html: () => zuHtml(view.state.doc),
      setzeHtml,
      setzeMarkeAn: (x, y) => setzeMarkeAn(view, x, y),
      befehl,
      zustand,
      ordne: () => ordneKaesten(view),
      fokus: () => view.focus(),
      zerstoere: () => view.destroy()
    };
    textDiv._seitenEditor = api;
    return api;
  }

  /* ── Ein- und Ausschalter ───────────────────────────────────────────
     Solange der neue Editor erprobt wird, lässt er sich abschalten
     (Einstellungen). Gilt für Seiten, die danach aufgebaut werden. */
  function aktiv() {
    /* ?alterEditor in der Adresse: für Vergleiche mit dem alten Editor in
       einem Prüfstand. Bewusst nicht über localStorage – der gilt für alle
       Prüfstände im selben Profil und stellte die anderen still mit um. */
    if (typeof location !== 'undefined' && /[?&]alterEditor\b/.test(location.search || '')) return false;
    try { return localStorage.getItem('inkwells.alterEditor') !== '1'; } catch (e) { return true; }
  }
  function setzeAktiv(an) {
    try {
      if (an) localStorage.removeItem('inkwells.alterEditor');
      else localStorage.setItem('inkwells.alterEditor', '1');
    } catch (e) { /* ohne Speicher bleibt es beim neuen */ }
  }

  /* ── Welcher Editor ist gemeint? ────────────────────────────────────
     Der, in dem der Fokus steht – sonst der, in dem zuletzt geschrieben
     wurde. Ein Knopf der Leiste nimmt dem Feld oft den Fokus (das
     Farbfenster, die Listenauswahl); ProseMirror behält seine Auswahl
     dabei im Modell, ein Befehl trifft also weiterhin die richtige Stelle. */
  let zuletzt = null;
  function aktiver() {
    const a = document.activeElement;
    const feld = a?.closest ? a.closest('.j-text') : null;
    if (feld?._seitenEditor) return feld._seitenEditor;
    if (zuletzt?.view.dom.isConnected) return zuletzt;
    return null;
  }

  /** Übergelaufenes als HTML – für eine Folgeseite, die gerade nicht aufgebaut ist */
  function alsHtml(ueber, oben) {
    const lage = { links: ueber.links, oben: Math.round(oben) };
    let kasten = N.kasten.createAndFill(lage, ueber.stueck.content);
    if (!kasten) {
      // Passt das Stück so nicht in einen Kasten, bleibt wenigstens sein Text
      const text = ueber.stueck.content.textBetween(0, ueber.stueck.content.size, ' ');
      kasten = N.kasten.create(lage, N.paragraph.create(null, text ? schema.text(text) : null));
    }
    return zuHtml(N.doc.create(null, kasten));
  }

  global.SeitenEditor = {
    erstelle, aktiv, setzeAktiv, aktiver, alsHtml, inhaltsBreite,
    von: (textDiv) => (textDiv && textDiv._seitenEditor) || null
  };
})(typeof window !== 'undefined' ? window : globalThis);
