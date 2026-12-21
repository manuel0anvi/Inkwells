'use strict';

/* ══════════════════════════════════════════════════════════════════════
   VOLLTEXTSUCHE ÜBER ALLE HEFTE
   Sucht in Abschnittsnamen und im Text aller Seiten; ein Treffer führt
   direkt zur betreffenden Seite. Gezeigt werden die Treffer im Fenster
   „Heft, Seite oder Befehl“ (ui/befehle.js), das die Hefte selbst führt.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const MAX_RESULTS = 60;

  function plainTextOf(page) {
    return (page.textContent || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|h[1-6]|li)>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Textausschnitt um den Treffer herum, damit man ihn im Zusammenhang sieht
  function makeSnippet(text, query) {
    const idx = text.toLowerCase().indexOf(query);
    if (idx === -1) return text.slice(0, 120);

    const start = Math.max(0, idx - 40);
    const end = Math.min(text.length, idx + query.length + 60);
    return (start > 0 ? '… ' : '') + text.slice(start, end) + (end < text.length ? ' …' : '');
  }

  /* ── Auch in erkannter Handschrift ───────────────────────────────
     Wer die Handschrift einer Seite hat umwandeln lassen (ui/handschriftSeite.js),
     findet sie hier wieder. Der Text liegt nicht im Heft, sondern bei main.js;
     geholt wird er beim ersten Tippen im Suchfenster, und danach synchron
     mitdurchsucht – die Suche selbst bleibt so schnell wie bisher.

     Nur eigene Hefte: geteilte werden nie umgewandelt. */
  let _handschrift = null;             // { heftId: { seitenId: text } }, null = noch nicht geholt
  let _holtHandschrift = null;

  function holeHandschrift() {
    const s = window.api && window.api.handschrift;
    if (!s || typeof s.textAlle !== 'function') { _handschrift = {}; return Promise.resolve(); }
    if (_holtHandschrift) return _holtHandschrift;
    _holtHandschrift = s.textAlle()
      .then(m => { _handschrift = (m && typeof m === 'object') ? m : {}; })
      .catch(() => { _handschrift = {}; })
      .finally(() => { _holtHandschrift = null; });
    return _holtHandschrift;
  }

  function handschriftVon(nb, page) {
    if (!nb || !page) return '';
    // Was „Schöne Schrift" geordnet hat, trägt sein Wort am Strich (core/schoeneSchriftRechnung.js)
    const R = window.SchoeneSchriftRechnung;
    const geordnet = R ? R.woerterAusStrichen(page.inkStrokes) : '';
    if (!_handschrift) return geordnet;
    if (typeof isSharedNotebook === 'function' && isSharedNotebook(nb)) return geordnet;
    const heft = _handschrift[nb.id];
    const erkannt = (heft && typeof heft[page.id] === 'string') ? heft[page.id] : '';
    return [erkannt, geordnet].filter(Boolean).join('\n');
  }

  // Nach dem Umwandeln oder Löschen gilt der geholte Stand nicht mehr
  window.handschriftSucheVergessen = () => { _handschrift = null; };

  /* nurHeft: die Kennung eines Hefts, wenn nur darin gesucht werden soll */
  function search(rawQuery, nurHeft = null) {
    const query = rawQuery.trim().toLowerCase();
    if (query.length < 2) return null;

    const hits = [];

    /* ── Auch die geteilten Dokumente ──────────────────────────────
       Sie waren hier ausgeschlossen, und zwar aus einem guten Grund: der
       Treffer hätte sie über openNotebook aufgemacht – ohne den
       Nur-Lese-Zustand, ohne Live-Raum, ohne Aufsicht auf den Kopf. Man
       hätte in einem fremden Heft geschrieben, und nichts davon wäre
       angekommen.

       Der Grund ist weg: openHit() nimmt für sie jetzt den richtigen Weg
       (openSharedDocumentById in ui/sharedDocs.js). Und der Ausschluss
       war teuer – man sucht etwas, es ist da, und es wird nicht
       gefunden.

       Gesucht wird in dem, was schon HIER liegt: ein geteiltes Dokument
       steht erst dann in S.notebooks, wenn es einmal geöffnet wurde. Die
       ungeöffneten mitzusuchen hieße, bei jeder Eingabe jedes fremde
       Heft herunterzuladen. */
    const eigene = typeof ownNotebooks === 'function' ? ownNotebooks() : S.notebooks;
    const geteilte = typeof sharedNotebooks === 'function' ? sharedNotebooks() : [];
    const notebooks = eigene.concat(geteilte)
      .filter(nb => nurHeft == null || String(nb.id) === String(nurHeft));

    for (const nb of notebooks) {
      const sections = Array.isArray(nb.sections) ? nb.sections : [];

      for (const sec of sections) {
        if (sec.name?.toLowerCase().includes(query)) {
          hits.push({ kind: 'section', nb, sec, label: sec.name });
        }
      }

      for (const page of (nb.pages || [])) {
        let text = plainTextOf(page);
        if (!text || !text.toLowerCase().includes(query)) {
          /* Gesucht wird in der lesbaren Form (R₂₃ = 43/9165) und in einer Form ohne
             Indizes und Leerraum: „R23" findet R_{23}, „Iges" findet I_{ges}. Gezeigt
             wird die lesbare Form – LaTeX im Ausschnitt liest niemand. */
          const hs = handschriftVon(nb, page);
          if (!hs) continue;
          const F = window.HandschriftFormel;
          const lesbar = F ? F.alsText(hs) : hs;
          const passt = lesbar.toLowerCase().includes(query) || hs.toLowerCase().includes(query)
            || (F && F.kompakt(query) && F.kompakt(hs).includes(F.kompakt(query)));
          if (!passt) continue;
          text = lesbar.replace(/\s+/g, ' ');
        }

        const sec = findSecForPage(page.id, nb);
        // Die Seitenzahl des HEFTS – dieselbe, die ueber der Seite steht
        const pageNo = pageNumberOf(nb, page.id);

        hits.push({
          kind: 'page',
          nb, sec, page, pageNo,
          snippet: makeSnippet(text, query)
        });

        if (hits.length >= MAX_RESULTS) break;
      }

      if (hits.length >= MAX_RESULTS) break;
    }

    /* ── Geteilte Dokumente, die noch nie offen waren ──────────────
       Von ihnen liegt hier nur der Kopf: Titel und Besitzer. Nach dem
       NAMEN lassen sie sich damit trotzdem finden, und das ist der
       häufigere Fall – man sucht „Physik", weil man weiß, dass es das
       gibt. Im Text eines ungeöffneten kann nicht gesucht werden; dafür
       müsste bei jedem Tastendruck jedes fremde Heft geladen werden.

       Schon geöffnete stehen weiter oben mit ihrem vollen Inhalt und
       werden hier übersprungen – sonst stünde jedes zweimal da. */
    const heads = nurHeft == null && typeof window.sharedDocHeads === 'function' ? window.sharedDocHeads() : [];
    const schonOffen = new Set(geteilte.map(nb => String(nb.id)));

    for (const head of heads) {
      if (hits.length >= MAX_RESULTS) break;
      if (!head || !head.docId) continue;
      if (schonOffen.has('shared:' + head.docId)) continue;

      const titel = String(head.title || '');
      const wer = String(head.ownerName || head.ownerEmail || '');
      if (!titel.toLowerCase().includes(query) && !wer.toLowerCase().includes(query)) continue;

      hits.push({ kind: 'sharedDoc', head, label: titel || '?', sharedBy: wer });
    }

    return { query, hits };
  }

  /* ── Zum Treffer springen ────────────────────────────────────────
     >>> Was hier nicht stimmte <<<
     Es lief ueber `hit.sec || nb.sections[0]` und stieg bei `!sec` ganz
     aus. Eine Seite ohne Etikett wurde damit NIE angesprungen – man
     landete bloss irgendwo im Heft. Und eine Seite mit Etikett landete
     notfalls im ERSTEN Abschnitt, in dem sie gar nicht steht.

     Jetzt bekommt openNotebook das Ziel gleich mit und waehlt selbst den
     Ausschnitt, in dem die Seite zu sehen ist. Das spart auch die beiden
     Zeitgeber: gezeichnet wird einmal, nicht dreimal. */
  function openHit(hit) {
    /* Ein geteiltes Dokument geht seinen eigenen Weg: es braucht den
       Nur-Lese-Zustand und den Live-Raum, und beides haengt an
       openSharedDocument. Die Seite wird dabei NICHT angesprungen – das
       Dokument wird erst geladen, und wo die Seite dann sitzt, weiss
       ui/sharedDocs.js besser als wir. */
    const istGeteilt = hit.kind === 'sharedDoc'
      || (typeof isSharedNotebook === 'function' && isSharedNotebook(hit.nb));

    if (istGeteilt) {
      const docId = hit.kind === 'sharedDoc'
        ? String(hit.head.docId)
        : String(hit.nb.id).replace(/^shared:/, '');
      if (typeof window.openSharedDocumentById === 'function') {
        window.openSharedDocumentById(docId);
      }
      return;
    }

    // Im offenen Heft nur dorthin springen, statt es neu zu öffnen
    if (String(S.activeNbId) === String(hit.nb.id)) {
      const nb = getNb(hit.nb.id) || hit.nb;
      if (hit.kind === 'page') jumpToSearchHit(nb, hit.page);
      else openSection((nb.sections || []).find(s => String(s.id) === String(hit.sec.id)) || null);
      return;
    }

    if (hit.kind === 'section') {
      openNotebook(hit.nb.id);
      const nb = getNb(hit.nb.id) || hit.nb;
      const sec = (nb.sections || []).find(s => String(s.id) === String(hit.sec.id));
      if (sec) openSection(sec);
      return;
    }

    openNotebook(hit.nb.id, { pageId: hit.page.id });
  }

  window.HeftSuche = { suche: search, oeffneTreffer: openHit, holeHandschrift, text: plainTextOf };
})();
