'use strict';

/* ══════════════════════════════════════════════════════════════════════
   KOMMENTARE OHNE SCHREIBRECHT AM TEXT – DER BRIEFKASTEN

   >>> Gewünscht: „Kommentieren als eigenes Recht beim Teilen – und wer im
   Kommentier- oder Bearbeiten-Modus auf einem fremden Heft ist, soll auch
   dann kommentieren können, wenn der Besitzer nicht da ist“ <<<

   Ein Kommentar besteht aus einer Marke im Seitentext und einem Eintrag
   in nb.comments (core/comments.js). Beides ist eine Änderung der Seite.
   Wer nur kommentieren darf, darf die Seite nicht ändern; wer bearbeiten
   darf, darf es nicht, solange der Besitzer fehlt (onOwnerAway in
   core/share.js) – sonst entstünden zwei Fassungen derselben Seite.

   Deshalb gehen Kommentare, Antworten und Änderungen daran in diesen
   Fällen in den Briefkasten des Dokuments (docs/{id}/anmerkungen,
   ANMERKUNGEN in core/share.js). Dort kollidiert nichts: jeder Eintrag
   gehört einem allein.

     · Alle Beteiligten sehen die Einträge sofort: getPageComments legt sie
       über die Kommentare des Hefts (ueberlage). Die Stelle eines neuen
       Kommentars wird über das Zitat samt etwas Text davor und danach
       gefunden und mit der CSS-Highlight-Schnittstelle unterlegt – ohne
       den Text anzufassen.
     · Die App des Besitzers arbeitet sie ein, sobald er das Heft offen
       hat: Marke setzen, Kommentar oder Antwort ins Heft, Änderung
       anwenden (arbeiteEin). Danach geht es den gewohnten Weg – Live-Raum,
       Firestore, Datei.
     · Erst wenn dieser Stand gesichert ist, wird der Eintrag gelöscht
       (raeumeAuf, aufgerufen aus saveOpenDocument in ui/sharedDocs.js).
       Bis dahin steht er doppelt da, und die Kennung sorgt dafür, dass
       man ihn trotzdem nur einmal sieht.

   Findet der Besitzer die Stelle nicht mehr (der Satz ist umgeschrieben),
   bleibt der Eintrag im Briefkasten und die Karte am Ende der Seite. Er
   geht nicht verloren.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  let docId = null;
  let abmelden = null;
  let eintraege = [];

  /* Vom Besitzer eingearbeitet, aber noch nicht gesichert. Bis zum
     Sichern nicht noch einmal anfassen. */
  const eingearbeitetIds = new Set();

  const api = () => window.InkwellsShare || null;
  const txt = (k, ersatz) => (typeof t === 'function' && t(k)) || ersatz;

  /* ── An- und Abmelden ───────────────────────────────────────────── */

  function starte(id) {
    stoppe();
    if (!id || !api() || typeof api().beobachteAnmerkungen !== 'function') return;
    docId = id;
    try {
      abmelden = api().beobachteAnmerkungen(id, (liste) => {
        if (docId !== id) return;
        // null: nicht lesbar – etwa weil die Regeln dafür noch fehlen
        eintraege = Array.isArray(liste) ? liste : [];
        const da = new Set(eintraege.map(e => String(e.id)));
        for (const x of [...eingearbeitetIds]) if (!da.has(x)) eingearbeitetIds.delete(x);
        neuZeichnen();
      });
    } catch (err) {
      console.warn('[Kommentare] Briefkasten nicht beobachtet:', err?.message || err);
    }
  }

  function stoppe() {
    if (abmelden) { try { abmelden(); } catch (e) { /* schon weg */ } }
    abmelden = null;
    docId = null;
    eintraege = [];
    eingearbeitetIds.clear();
    clearTimeout(_einarbeitTimer);
    markiereStellen();
  }

  function neuZeichnen() {
    if (typeof window.refreshComments === 'function') window.refreshComments();
  }

  /* ── Wer schreibt wohin? ────────────────────────────────────────── */

  function offenesDokument() {
    const d = typeof S !== 'undefined' ? S.sharedDoc : null;
    return d && docId && d.docId === docId ? d : null;
  }

  /** Gehen MEINE Kommentare gerade in den Briefkasten statt in den Text? */
  function zustaendig() {
    const d = offenesDokument();
    if (!d || d.isOwner || !S.readOnly) return false;
    if (d.role !== 'comment' && d.role !== 'edit') return false;
    return !!(api() && typeof api().hasRealIdentity === 'function' && api().hasRealIdentity());
  }

  function binBesitzer() {
    const d = offenesDokument();
    return !!(d?.isOwner);
  }

  function heft() {
    return typeof getNb === 'function' ? getNb() : null;
  }

  function imHeft(cid) {
    const nb = heft();
    return !!(nb?.comments?.some(c => String(c.id) === String(cid)));
  }

  function eintrag(id) {
    return eintraege.find(e => String(e.id) === String(id)) || null;
  }

  /** Ein Kommentar, den es bisher nur im Briefkasten gibt? */
  function istPost(cid) {
    const e = eintrag(cid);
    return !!(e && e.art === 'kommentar' && !imHeft(cid));
  }

  /** Läuft eine Handlung an diesem Kommentar über den Briefkasten? */
  function uebernimmt(cid) {
    return !!offenesDokument() && (zustaendig() || istPost(cid));
  }

  function meineKennung() {
    const me = api() && typeof api().currentIdentity === 'function' ? api().currentIdentity() : null;
    return me ? me.uid : '';
  }

  function istMeinEintrag(e) {
    return !!(e?.von && e.von === meineKennung());
  }

  /* ── Die Stelle im Text ─────────────────────────────────────────── */

  const UMFELD = 40;

  function seiteEl(pageId) {
    return document.querySelector('.j-page[data-pgid="' + CSS.escape(String(pageId)) + '"]')
      || document.querySelector('[data-pgid="' + CSS.escape(String(pageId)) + '"]');
  }

  /** Wie viele Zeichen vor `bis` im Feld stehen – so, wie textContent zählt. */
  function zeichenBis(feld, knoten, versatz) {
    const r = document.createRange();
    r.setStart(feld, 0);
    r.setEnd(knoten, versatz);
    return r.toString().length;
  }

  /** Zitat samt Umfeld aus einer Auswahl – das, woran die Stelle später wiedererkannt wird. */
  function ankerVon(range) {
    let k = range.commonAncestorContainer;
    if (k.nodeType === Node.TEXT_NODE) k = k.parentNode;
    const feld = k?.closest ? k.closest('.j-text') : null;
    if (!feld) return null;
    const text = feld.textContent || '';
    const von = zeichenBis(feld, range.startContainer, range.startOffset);
    const bis = zeichenBis(feld, range.endContainer, range.endOffset);
    if (!(bis > von)) return null;
    return {
      zitat: text.slice(von, bis).slice(0, 2000),
      vor: text.slice(Math.max(0, von - UMFELD), von),
      nach: text.slice(bis, bis + UMFELD)
    };
  }

  function gemeinsamesEnde(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    return n;
  }

  function gemeinsamerAnfang(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  }

  /** Einen DOM-Bereich aus zwei Zeichenzahlen im Feld bauen. */
  function bereichAus(feld, von, bis) {
    const gang = document.createTreeWalker(feld, NodeFilter.SHOW_TEXT);
    let pos = 0, start = null, n;
    while ((n = gang.nextNode())) {
      const len = n.nodeValue.length;
      // Der Anfang liegt im ersten Knoten, der das Zeichen an `von` enthält
      if (!start && von < pos + len) start = [n, von - pos];
      if (start && bis <= pos + len) {
        const r = document.createRange();
        r.setStart(start[0], start[1]);
        r.setEnd(n, bis - pos);
        return r;
      }
      pos += len;
    }
    return null;
  }

  /**
   * Die Stelle eines Eintrags auf seiner Seite finden: jedes Vorkommen des
   * Zitats wird daran gemessen, wie gut Text davor und danach passen. So
   * trifft es auch dann die richtige Stelle, wenn dasselbe Wort mehrmals
   * auf der Seite steht, und übersteht Änderungen ein Stück weiter weg.
   */
  function findeStelle(e) {
    const zitat = String(e.zitat || '');
    if (!zitat.trim()) return null;
    const pg = seiteEl(e.pageId);
    if (!pg) return null;
    let beste = null;
    for (const feld of pg.querySelectorAll('.j-text')) {
      const text = feld.textContent || '';
      let i = text.indexOf(zitat);
      while (i >= 0) {
        const wert = gemeinsamesEnde(text.slice(Math.max(0, i - UMFELD), i), String(e.vor || ''))
          + gemeinsamerAnfang(text.slice(i + zitat.length, i + zitat.length + UMFELD), String(e.nach || ''));
        if (!beste || wert > beste.wert) beste = { feld, von: i, wert };
        i = text.indexOf(zitat, i + 1);
      }
    }
    if (!beste) return null;
    const range = bereichAus(beste.feld, beste.von, beste.von + zitat.length);
    return range ? { range, feld: beste.feld } : null;
  }

  /** Für ui/comments.js: wo steht ein Kommentar, den es nur im Briefkasten gibt? */
  function stelle(cid) {
    const e = eintrag(cid);
    if (!e || e.art !== 'kommentar' || imHeft(cid)) return null;
    const st = findeStelle(e);
    return st ? st.range : null;
  }

  /* Unterlegt die Stellen offener Briefkasten-Kommentare, ohne den Text
     anzufassen. Ohne die Schnittstelle (ältere Chromium-Fassung) steht
     die Karte trotzdem da, nur eben ohne Farbe im Text. */
  function markiereStellen() {
    if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined') return;
    const bereiche = [];
    if (docId) {
      for (const e of eintraege) {
        if (e.art !== 'kommentar' || imHeft(e.id)) continue;
        const st = findeStelle(e);
        if (st) bereiche.push(st.range);
      }
    }
    if (bereiche.length) CSS.highlights.set('kommentar-post', new Highlight(...bereiche));
    else CSS.highlights.delete('kommentar-post');
  }

  /* ── Anzeigen: Briefkasten über die Kommentare des Hefts legen ──── */

  function gleicherAutor(c, e) {
    return !!(c && e && c.author && e.autor && String(c.author.uid) === String(e.autor.uid));
  }

  function nachZeit(liste) {
    return [...liste].sort((a, b) => (a.created || 0) - (b.created || 0));
  }

  /**
   * Die Kommentare einer Seite, wie sie nach dem Einarbeiten aussähen.
   * Verändert nichts am Heft – was angepasst wird, ist eine Kopie.
   */
  function ueberlage(liste, pageId) {
    if (!docId || !eintraege.length) return liste;
    const karten = new Map(liste.map(c => [String(c.id), c]));
    const kopiert = new Set();
    const kopie = (id) => {
      let c = karten.get(String(id));
      if (!c) return null;
      if (!kopiert.has(String(id))) {
        c = { ...c, replies: [...(c.replies || [])] };
        karten.set(String(id), c);
        kopiert.add(String(id));
      }
      return c;
    };

    const sortiert = nachZeit(eintraege);
    for (const e of sortiert) {
      if (e.art !== 'kommentar' || String(e.pageId) !== String(pageId)) continue;
      if (karten.has(String(e.id)) || imHeft(e.id)) continue;
      karten.set(String(e.id), {
        id: String(e.id), pageId: String(pageId), text: String(e.text || ''),
        zitat: String(e.zitat || '').slice(0, 160), author: e.autor || {},
        created: e.created || 0, edited: e.edited, resolved: false, replies: [], post: true
      });
      kopiert.add(String(e.id));
    }
    for (const e of sortiert) {
      if (e.art === 'antwort') {
        const c = kopie(e.ziel);
        if (!c || c.replies.some(r => String(r.id) === String(e.id))) continue;
        c.replies.push({ id: String(e.id), text: String(e.text || ''), author: e.autor || {},
          created: e.created || 0, edited: e.edited, post: true });
      } else if (e.art === 'aenderung') {
        wendeAenderungAn(kopie(e.ziel), e, (id) => karten.delete(String(id)));
      }
    }
    return [...karten.values()];
  }

  /**
   * Eine Änderung auf einen Kommentar anwenden – für die Anzeige auf eine
   * Kopie, beim Einarbeiten auf das Heft selbst. Text ändern und löschen
   * darf nur, wer ihn geschrieben hat; erledigen jeder, der kommentiert.
   * @returns {boolean} ob sich etwas geändert hat
   */
  function wendeAenderungAn(c, e, entferne) {
    if (!c) return false;
    if (e.antwortId) {
      const i = (c.replies || []).findIndex(r => String(r.id) === String(e.antwortId));
      if (i < 0 || !gleicherAutor(c.replies[i], e)) return false;
      if (e.weg) c.replies.splice(i, 1);
      else if (typeof e.text === 'string') c.replies[i] = { ...c.replies[i], text: e.text, edited: e.created };
      return true;
    }
    if (e.weg) {
      if (!gleicherAutor(c, e)) return false;
      entferne(c.id);
      return true;
    }
    let anders = false;
    if (typeof e.resolved === 'boolean' && c.resolved !== e.resolved) { c.resolved = e.resolved; anders = true; }
    if (typeof e.text === 'string' && gleicherAutor(c, e) && c.text !== e.text) {
      c.text = e.text; c.edited = e.created; anders = true;
    }
    return anders;
  }

  /** Ein Kommentar so, wie er gerade angezeigt wird (samt Briefkasten). */
  function ansicht(cid) {
    const nb = heft();
    const imNb = nb && nb.comments && nb.comments.find(c => String(c.id) === String(cid));
    const e = eintrag(cid);
    const pageId = imNb ? imNb.pageId : (e && e.pageId);
    if (!pageId || typeof getPageComments !== 'function') return imNb || null;
    return getPageComments(pageId).find(c => String(c.id) === String(cid)) || null;
  }

  /* ── Einwerfen ─────────────────────────────────────────────────── */

  function neueId() {
    return typeof uid === 'function' ? uid() + Math.random().toString(36).slice(2, 6)
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  /* Die Antwort kommt über die Beobachtung sofort zurück (Firestore zeigt
     eigene Schreibvorgänge, bevor der Server sie bestätigt). Scheitert es
     danach doch, verschwindet der Eintrag wieder – und das wird gesagt. */
  function werfeEin(id, daten) {
    const d = docId;
    if (!d || !api()) return Promise.resolve(false);
    return api().schreibeAnmerkung(d, id, daten).then(() => true, (err) => {
      console.warn('[Kommentare] Briefkasten:', err?.message || err);
      if (typeof toast === 'function') toast(txt('commentPostFailed', 'Der Kommentar ging nicht hinaus.'), true);
      return false;
    });
  }

  function ichAlsAutor() {
    return typeof getCommentAuthor === 'function' ? { name: getCommentAuthor().name } : undefined;
  }

  /** Ein neuer Kommentar an der ausgewählten Stelle. */
  function neuerKommentar(pageId, text, range) {
    const anker = range ? ankerVon(range) : null;
    if (!anker || !anker.zitat.trim()) return null;
    const id = neueId();
    werfeEin(id, { art: 'kommentar', pageId: String(pageId), text: String(text), autor: ichAlsAutor(), ...anker });
    return { id };
  }

  function antworte(cid, text) {
    const id = neueId();
    werfeEin(id, { art: 'antwort', ziel: String(cid), text: String(text), autor: ichAlsAutor() });
    return { id };
  }

  function erledige(cid) {
    const c = ansicht(cid);
    if (!c) return;
    werfeEin(neueId(), { art: 'aenderung', ziel: String(cid), resolved: !c.resolved, autor: ichAlsAutor() });
  }

  /** Text eines Kommentars ändern: der eigene Eintrag direkt, sonst als Änderung. */
  function aendere(cid, text) {
    const e = eintrag(cid);
    if (e && istMeinEintrag(e) && !imHeft(cid)) {
      api().aendereAnmerkung(docId, cid, text).catch(err =>
        console.warn('[Kommentare] Briefkasten:', err?.message || err));
      return true;
    }
    werfeEin(neueId(), { art: 'aenderung', ziel: String(cid), text: String(text), autor: ichAlsAutor() });
    return true;
  }

  function aendereAntwort(cid, rid, text) {
    const e = eintrag(rid);
    if (e && e.art === 'antwort' && istMeinEintrag(e)) {
      api().aendereAnmerkung(docId, rid, text).catch(err =>
        console.warn('[Kommentare] Briefkasten:', err?.message || err));
      return true;
    }
    werfeEin(neueId(), { art: 'aenderung', ziel: String(cid), antwortId: String(rid),
      text: String(text), autor: ichAlsAutor() });
    return true;
  }

  function loesche(cid) {
    const e = eintrag(cid);
    if (e && istMeinEintrag(e) && !imHeft(cid)) {
      api().loescheAnmerkung(docId, cid).catch(err =>
        console.warn('[Kommentare] Briefkasten:', err?.message || err));
      return true;
    }
    werfeEin(neueId(), { art: 'aenderung', ziel: String(cid), weg: true, autor: ichAlsAutor() });
    return true;
  }

  /* ── Beim Besitzer: einarbeiten ────────────────────────────────── */

  let _einarbeitTimer = 0;

  function planeEinarbeiten() {
    if (!binBesitzer() || !eintraege.length) return;
    clearTimeout(_einarbeitTimer);
    _einarbeitTimer = setTimeout(arbeiteEin, 500);
  }

  /** Die Marke setzen – im Seiteneditor als Auszeichnung, sonst im DOM. */
  function setzeMarke(st, cid) {
    const ed = st.feld._seitenEditor;
    if (ed && typeof ed.befehl === 'function') {
      ed.befehl('kommentarStelle', { cid, range: st.range });
    } else if (typeof markSelection === 'function') {
      const sel = window.getSelection();
      const vorher = sel?.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      sel.removeAllRanges();
      sel.addRange(st.range);
      markSelection(cid);
      sel.removeAllRanges();
      if (vorher) sel.addRange(vorher);
    }
    // Hat es geklappt? Eine gesperrte Zeile (ui/collab.js) kann es abweisen.
    return !!st.feld.querySelector('.j-comment-mark[data-cid="' + CSS.escape(String(cid)) + '"]');
  }

  /** Steht der Kommentar, auf den sich etwas bezieht, noch im Briefkasten? */
  function wartetNoch(cid) {
    return eintraege.some(e => e.art === 'kommentar' && String(e.id) === String(cid));
  }

  function arbeiteEin() {
    if (!binBesitzer()) return;
    const nb = heft();
    if (!nb) return;
    if (!nb.comments) nb.comments = [];

    let geaendert = false;
    for (const e of nachZeit(eintraege)) {
      const id = String(e.id);
      if (eingearbeitetIds.has(id)) continue;

      if (e.art === 'kommentar') {
        if (imHeft(id)) { eingearbeitetIds.add(id); continue; }
        // Seite nicht aufgebaut oder Stelle nicht gefunden: bleibt im Briefkasten
        const st = findeStelle(e);
        if (!st || !setzeMarke(st, id)) continue;
        const c = {
          id, pageId: String(e.pageId), text: String(e.text || ''),
          zitat: String(e.zitat || '').slice(0, 160),
          author: { uid: String(e.autor?.uid || ''), name: String(e.autor?.name || '') },
          created: e.created || Date.now(), resolved: false, replies: []
        };
        if (e.edited) c.edited = e.edited;
        nb.comments.push(c);
      } else {
        const c = nb.comments.find(x => String(x.id) === String(e.ziel));
        if (!c) {
          // Das Ziel gibt es nicht mehr – dann ist auch der Eintrag erledigt
          if (!wartetNoch(e.ziel)) eingearbeitetIds.add(id);
          continue;
        }
        if (e.art === 'antwort') {
          if (!c.replies) c.replies = [];
          if (!c.replies.some(r => String(r.id) === id)) {
            const r = { id, text: String(e.text || ''),
              author: { uid: String(e.autor?.uid || ''), name: String(e.autor?.name || '') },
              created: e.created || Date.now() };
            if (e.edited) r.edited = e.edited;
            c.replies.push(r);
          }
        } else if (e.art === 'aenderung') {
          wendeAenderungAn(c, e, (cid) => {
            nb.comments = nb.comments.filter(x => String(x.id) !== String(cid));
            if (typeof entferneMarke === 'function') entferneMarke(cid);
          });
        }
      }
      eingearbeitetIds.add(id);
      geaendert = true;
    }

    if (!geaendert) return;
    if (typeof window.markCurrentNotebookDirty === 'function') window.markCurrentNotebookDirty();
    if (typeof window.markSharedDocDirty === 'function') window.markSharedDocDirty(nb.id);
    neuZeichnen();
  }

  /** Für ui/sharedDocs.js: was beim nächsten Sichern mit hinausgeht. */
  function eingearbeitet() {
    return [...eingearbeitetIds];
  }

  /** Nach dem Sichern: die eingearbeiteten Einträge aus dem Briefkasten nehmen. */
  function raeumeAuf(id, ids) {
    if (!api() || !id) return;
    for (const x of ids) {
      api().loescheAnmerkung(id, x).catch(err =>
        console.warn('[Kommentare] Briefkasten nicht aufgeräumt:', err?.message || err));
    }
  }

  /** Nach jedem Zeichnen der Kommentare (ui/comments.js). */
  function nachZeichnen() {
    markiereStellen();
    planeEinarbeiten();
  }

  window.KommentarPost = {
    starte, stoppe, neuZeichnen, nachZeichnen,
    zustaendig, uebernimmt, istPost, stelle, ueberlage,
    neuerKommentar, antworte, erledige, aendere, aendereAntwort, loesche,
    eingearbeitet, raeumeAuf,
    // Für Prüfstände
    _intern: { ankerVon, findeStelle, wendeAenderungAn, setzeEintraege: (id, l) => { docId = id; eintraege = l; } }
  };
})();
