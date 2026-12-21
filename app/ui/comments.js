'use strict';

/* ══════════════════════════════════════════════════════════════════════
   KOMMENTAR-OBERFLÄCHE

   Drei Teile:

     1. Die Karten stehen im leeren Rand RECHTS NEBEN der Seite, auf der
        Höhe der Stelle, zu der sie gehören.
     2. Ein kleiner Knopf erscheint, sobald man Text auswählt.
     3. Die kommentierte Stelle bekommt Farbe – aber nur, wenn man
        darüber schwebt oder mit der Schreibmarke darin steht.

   >>> Warum keine eigene Leiste <<<
   Es gab eine, 290 px breit, die dem Blatt Platz wegnahm. Neben der Seite
   ist ohnehin leerer Raum: bei 794 px Blattbreite und einem gewöhnlichen
   Fenster bleiben links und rechts je gut 200 px übrig. Dort gehören die
   Karten hin – wie in Word, und ohne dass etwas schmaler wird.

   >>> Und wenn der Platz nicht reicht <<<
   Bei einem schmalen Fenster gibt es keinen Rand. Dann stehen die Karten
   nicht dauerhaft da, sondern nur die eine, über deren Stelle man gerade
   schwebt oder in der die Schreibmarke steht.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const KARTE_B = 210;      // Breite einer Karte
  const KARTE_LUFT = 14;    // Abstand zwischen Blatt und Karte
  const MIN_RAND = KARTE_B + KARTE_LUFT + 8;   // ab so viel Rand passt es

  /* Feste Zeichen aus dem Code – nie etwas aus einem Kommentar. Nur
     deshalb dürfen sie als innerHTML hinein. */
  const svg = (inhalt, gr = 16) => '<svg class="ic" width="' + gr + '" height="' + gr
    + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"'
    + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inhalt + '</svg>';
  const ZEICHEN = {
    kommentar: svg('<path d="M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 3.5V17H5.5A2.5 2.5 0 0 1 3 14.5V7a2.5 2.5 0 0 1 2.5-2.5z"/><path d="M7.5 9.5h9M7.5 12.5h5.5"/>'),
    antworten: svg('<path d="M9 6 4 11l5 5"/><path d="M4 11h9a6 6 0 0 1 6 6v1"/>', 14),
    erledigt: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 14),
    wieder: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>', 14),
    bearbeiten: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', 14),
    loeschen: svg('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>', 14)
  };

  /** Zwei Buchstaben aus dem Namen, wie in den Abzeichen der Zusammenarbeit. */
  function initialen(name) {
    const teile = String(name || '').trim().split(/[\s@._-]+/).filter(Boolean);
    if (!teile.length) return '?';
    const a = teile[0][0] || '';
    const b = teile.length > 1 ? teile.at(-1)[0] : (teile[0][1] || '');
    return (a + b).toUpperCase();
  }

  /* ── Die Ebene, in der die Karten liegen ──────────────────────────── */
  const ebene = document.createElement('div');
  ebene.id = 'comment-layer';
  ebene.className = 'comment-layer';

  function haengeEin() {
    const scroll = E('pg-scroll');
    if (!scroll) return setTimeout(haengeEin, 200);
    scroll.appendChild(ebene);
    scroll.addEventListener('scroll', planeNeu, { passive: true });
  }
  haengeEin();

  /* ── Der Knopf an der Auswahl ─────────────────────────────────────── */
  const wahlKnopf = document.createElement('button');
  wahlKnopf.type = 'button';
  wahlKnopf.id = 'comment-add-pop';
  wahlKnopf.className = 'comment-add-pop';
  wahlKnopf.style.display = 'none';
  /* Dasselbe Zeichen wie am Griff an der Kante (index.html, #comment-tab):
     eine Sprechblase mit zwei Zeilen, gezeichnet wie die übrigen Zeichen
     von Inkwells 2. Das 💬 vorher war ein bunter Fremdkörper. */
  wahlKnopf.innerHTML = ZEICHEN.kommentar + '<span class="comment-add-pop-text"></span>';
  document.body.appendChild(wahlKnopf);

  let _gemerkteWahl = null;
  let _einzeln = null;      // im Engformat: die gerade gezeigte Karte

  const txt = (key, ersatz) => (typeof t === 'function' && t(key)) || ersatz;

  function beschrifte() {
    wahlKnopf.querySelector('.comment-add-pop-text').textContent = txt('addComment', 'Kommentar');
  }
  if (typeof t === 'function') beschrifte();
  else window.addEventListener('load', beschrifte);

  /* ── Zeitangabe ───────────────────────────────────────────────────── */
  function formatZeit(ts) {
    if (!ts) return '';
    const diff = Date.now() - ts;
    if (diff < 60000) return txt('timeNow', 'gerade eben');
    if (diff < 3600000) return Math.floor(diff / 60000) + ' min';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' h';
    const spr = (typeof S !== 'undefined' && S.lang) ? S.lang : 'de';
    return new Date(ts).toLocaleDateString(spr, { day: '2-digit', month: '2-digit', year: '2-digit' });
  }

  /** Eine gleichbleibende Farbe je Verfasser.
      Aus den Gartenfarben (css/base.css) statt aus dem ganzen Farbkreis:
      ein grelles Pink oder Neongrün neben dem ruhigen Papier sah aus wie
      aus einer anderen App. */
  const GARTEN = ['#7fa68c', '#7d9cb8', '#a08fbc', '#c997a5', '#c9a66e', '#6f9a9a'];
  function farbeFuer(kennung) {
    const s = String(kennung || 'local');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
    return GARTEN[h % GARTEN.length];
  }

  /* ══════════════════════════════════════════════════════════════════
     DAS SCHREIBFELD

     Geschrieben wurde in dem allgemeinen Textfenster mitten im Bild
     (txtModal) – einer Zeile, in der Enter sofort abschickte, weit weg
     von der Stelle, um die es ging. Jetzt geht ein kleines Feld genau
     dort auf: neben der markierten Stelle oder an der Karte, auf die man
     antwortet. Mehrere Zeilen gehen (Umschalt+Enter), Enter schickt ab,
     Escape bricht ab.

     Ein Klick daneben schliesst nur ein LEERES Feld: wer schon etwas
     geschrieben hat, verliert es nicht durch einen Fehlgriff.
     ══════════════════════════════════════════════════════════════════ */
  let _offenesFeld = null;

  /**
   * @param {{titel: string, start?: string, zitat?: string, knopf?: string, anker?: DOMRect|null}} o
   * @returns {Promise<string|null>} der Text, oder null bei Abbruch
   */
  function schreibFeld(o) {
    if (_offenesFeld) _offenesFeld(null);
    return new Promise(fertig => {
      const feld = document.createElement('div');
      feld.className = 'kommentar-feld';

      const kopf = document.createElement('div');
      kopf.className = 'kommentar-feld-kopf';
      kopf.innerHTML = ZEICHEN.kommentar;
      const titel = document.createElement('span');
      titel.textContent = o.titel;
      kopf.appendChild(titel);
      feld.appendChild(kopf);

      if (o.zitat) {
        const z = document.createElement('div');
        z.className = 'kommentar-feld-zitat';
        z.textContent = o.zitat.length > 140 ? o.zitat.slice(0, 140) + ' …' : o.zitat;
        feld.appendChild(z);
      }

      const ein = document.createElement('textarea');
      ein.rows = 3;
      ein.maxLength = 2000;
      ein.placeholder = txt('commentPlaceholder', 'Kommentar …');
      ein.value = o.start || '';
      feld.appendChild(ein);

      const reihe = document.createElement('div');
      reihe.className = 'kommentar-feld-knoepfe';
      const ab = document.createElement('button');
      ab.type = 'button';
      ab.className = 'kommentar-feld-ab';
      ab.textContent = txt('cancel', 'Abbrechen');
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'kommentar-feld-ok';
      ok.textContent = o.knopf || txt('save', 'Speichern');
      reihe.append(ab, ok);
      feld.appendChild(reihe);

      const pruefe = () => { ok.disabled = !ein.value.trim(); };
      pruefe();

      let zu = false;
      function schliesse(wert) {
        if (zu) return;
        zu = true;
        _offenesFeld = null;
        document.removeEventListener('pointerdown', daneben, true);
        feld.remove();
        fertig(wert);
      }
      _offenesFeld = schliesse;
      function daneben(e) {
        if (feld.contains(e.target)) return;
        if (!ein.value.trim()) schliesse(null);
      }

      ein.addEventListener('input', () => {
        pruefe();
        // Mitwachsen bis zu einer Grenze, dann rollt das Feld in sich
        ein.style.height = 'auto';
        ein.style.height = Math.min(220, ein.scrollHeight + 2) + 'px';
      });
      ein.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); schliesse(null); return; }
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          if (ein.value.trim()) schliesse(ein.value.trim());
        }
      });
      for (const b of [ab, ok]) b.addEventListener('mousedown', e => e.preventDefault());
      ab.addEventListener('click', () => schliesse(null));
      ok.addEventListener('click', () => { if (ein.value.trim()) schliesse(ein.value.trim()); });

      document.body.appendChild(feld);

      /* Unter die Stelle, wenn darunter Platz ist, sonst darüber; ohne
         Stelle in die Mitte. Nie aus dem Fenster hinaus. */
      const b = feld.offsetWidth || 320;
      const h = feld.offsetHeight || 200;
      const r = o.anker;
      let links, oben;
      if (r && (r.width || r.height)) {
        links = r.left + r.width / 2 - b / 2;
        oben = r.bottom + 10;
        if (oben + h > window.innerHeight - 12) oben = r.top - h - 10;
      } else {
        links = (window.innerWidth - b) / 2;
        oben = (window.innerHeight - h) / 2;
      }
      feld.style.left = Math.round(Math.max(12, Math.min(window.innerWidth - b - 12, links))) + 'px';
      feld.style.top = Math.round(Math.max(obereKante() + 8, Math.min(window.innerHeight - h - 12, oben))) + 'px';

      setTimeout(() => {
        document.addEventListener('pointerdown', daneben, true);
        ein.focus();
        ein.setSelectionRange(ein.value.length, ein.value.length);
      }, 20);
    });
  }

  /** Wo eine Karte gerade steht – für das Feld, das an ihr aufgeht. */
  const randVon = (el) => (el?.isConnected ? el.getBoundingClientRect() : null);

  function kleinerKnopf(beschriftung, tun, extra, zeichen) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sm-action' + (extra ? ' ' + extra : '');
    if (zeichen) {
      b.innerHTML = zeichen;
      if (beschriftung) {
        const w = document.createElement('span');
        w.textContent = beschriftung;
        b.appendChild(w);
      }
    } else {
      b.textContent = beschriftung;
    }
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', e => { e.stopPropagation(); tun(); });
    return b;
  }

  /* ══════════════════════════════════════════════════════════════════
     NUR LESEN – ODER LESEN UND KOMMENTIEREN?

     S.readOnly sagt nur, ob der TEXT gesperrt ist. Wer kommentieren darf
     (Rolle 'comment', oder 'edit' bei abwesendem Besitzer), bekommt die
     Knöpfe trotzdem; seine Kommentare gehen in den Briefkasten
     (ui/kommentarPost.js).
     ══════════════════════════════════════════════════════════════════ */
  function nurLesen() {
    return !!S.readOnly && !(window.KommentarPost && KommentarPost.zustaendig());
  }

  /* Wo ein Kommentar steht: seine Marke im Text, oder – solange er nur im
     Briefkasten liegt – der wiedergefundene Bereich. Beides kennt
     getBoundingClientRect und getClientRects. */
  function stelleVon(cid) {
    const mark = document.querySelector('.j-comment-mark[data-cid="' + CSS.escape(String(cid)) + '"]');
    if (mark) return mark;
    return (window.KommentarPost && KommentarPost.stelle(cid)) || null;
  }

  function zeigeStelle(st) {
    if (!st) return;
    const el = st.scrollIntoView ? st
      : (st.startContainer && (st.startContainer.nodeType === Node.TEXT_NODE
        ? st.startContainer.parentElement : st.startContainer));
    if (el?.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ── Eine Karte bauen ─────────────────────────────────────────────── */
  function baueKarte(c) {
    const karte = document.createElement('div');
    karte.className = 'comment-card' + (c.resolved ? ' resolved' : '');
    karte.dataset.cid = String(c.id);

    const kopf = document.createElement('div');
    kopf.className = 'comment-card-head';

    /* Ein Kreis mit den Initialen statt eines Punkts – dasselbe Bild wie
       bei der Zusammenarbeit und im Chat (ui/collab.js). */
    const punkt = document.createElement('span');
    punkt.className = 'comment-card-dot comment-face';
    punkt.style.background = farbeFuer(c.author && c.author.uid);
    punkt.textContent = initialen(c.author && c.author.name);

    const autor = document.createElement('span');
    autor.className = 'comment-card-author';
    autor.textContent = (c.author && c.author.name) || txt('commentUnknown', 'Unbekannt');

    const zeit = document.createElement('span');
    zeit.className = 'comment-card-time';
    zeit.textContent = formatZeit(c.created);

    // Name und Zeit untereinander neben dem Kreis
    const wer = document.createElement('span');
    wer.className = 'comment-card-wer';
    wer.append(autor, zeit);
    kopf.appendChild(punkt);
    kopf.appendChild(wer);
    karte.appendChild(kopf);

    const text = document.createElement('div');
    text.className = 'comment-card-text';
    text.textContent = c.text || '';
    karte.appendChild(text);

    /* Liegt er noch im Briefkasten, soll man das sehen: im Heft des
       Besitzers steht er erst, wenn der es öffnet. */
    if (c.post) {
      const wartet = document.createElement('div');
      wartet.className = 'comment-card-wartet';
      wartet.textContent = txt('commentPending', 'kommt an, sobald der Besitzer das Heft öffnet');
      karte.appendChild(wartet);
    }

    // Geändert? Dann soll man es sehen – sonst wirkt der neue Text wie der alte
    if (c.edited) {
      const vermerk = document.createElement('span');
      vermerk.className = 'comment-card-edited';
      vermerk.textContent = txt('commentEdited', 'bearbeitet');
      text.appendChild(document.createTextNode(' '));
      text.appendChild(vermerk);
    }

    if (c.replies?.length) {
      const antworten = document.createElement('div');
      antworten.className = 'comment-replies';
      for (const r of c.replies) {
        const z = document.createElement('div');
        z.className = 'comment-reply';
        const rk = document.createElement('span');
        rk.className = 'comment-face klein';
        rk.style.background = farbeFuer(r.author && r.author.uid);
        rk.textContent = initialen(r.author && r.author.name);
        z.appendChild(rk);
        const rn = document.createElement('span');
        rn.className = 'comment-reply-author';
        rn.textContent = (r.author && r.author.name) || '';
        const rt = document.createElement('span');
        rt.className = 'comment-reply-text';
        rt.textContent = (r.text || '') + (r.edited ? ' ' : '');
        const rInhalt = document.createElement('span');
        rInhalt.className = 'comment-reply-inhalt';
        rInhalt.append(rn, rt);
        z.appendChild(rInhalt);

        // Auch eine eigene Antwort laesst sich nachbessern – aber nicht
        // in einer Nur-Lese-Freigabe, siehe unten bei der Knopfreihe
        if (!nurLesen() && typeof istMeinKommentar === 'function' && istMeinKommentar(r)) {
          const stift = document.createElement('button');
          stift.type = 'button';
          stift.className = 'comment-reply-edit';
          stift.innerHTML = ZEICHEN.bearbeiten;
          stift.title = txt('editComment', 'Bearbeiten');
          stift.addEventListener('mousedown', e => e.preventDefault());
          stift.addEventListener('click', async e => {
            e.stopPropagation();
            const neu = await schreibFeld({
              titel: txt('editComment', 'Bearbeiten'), start: r.text || '', anker: randVon(z)
            });
            if (neu === null || neu === undefined) return;
            if (editReply(c.id, r.id, neu)) zeichne();
          });
          z.appendChild(stift);
        }

        antworten.appendChild(z);
      }
      karte.appendChild(antworten);
    }

    /* Bei Nur-Lesen gar keine Knopfreihe. Die Funktionen dahinter
       weisen seit darfKommentieren() ohnehin ab – ein Knopf, der nur eine
       Absage bringt, ist aber schlechter als keiner. */
    if (nurLesen()) {
      karte.addEventListener('mouseenter', () => hebeHervor(c.id, true));
      karte.addEventListener('mouseleave', () => hebeHervor(c.id, false));
      return karte;
    }

    const reihe = document.createElement('div');
    reihe.className = 'comment-card-btns';

    reihe.appendChild(kleinerKnopf(txt('replyToComment', 'Antworten'), async () => {
      const antwort = await schreibFeld({
        titel: txt('replyToComment', 'Antworten'), knopf: txt('replyToComment', 'Antworten'),
        anker: randVon(karte)
      });
      if (!antwort) return;
      replyToComment(c.id, antwort);
      zeichne();
    }, '', ZEICHEN.antworten));

    reihe.appendChild(kleinerKnopf(
      c.resolved ? txt('reopenComment', 'Wieder öffnen') : txt('resolveComment', 'Erledigt'),
      () => { toggleCommentResolved(c.id); zeichne(); }, '',
      c.resolved ? ZEICHEN.wieder : ZEICHEN.erledigt));

    // Bearbeiten und Löschen sieht nur, wem der Kommentar gehört
    if (typeof istMeinKommentar === 'function' && istMeinKommentar(c)) {
      /* Bearbeiten und Löschen nur als Zeichen: vier Wörter passten in
         eine Kartenbreite nicht nebeneinander und brachen um. Der Name
         steht im Tooltip und für Vorleseprogramme. */
      const stift = kleinerKnopf('', async () => {
        const neu = await schreibFeld({
          titel: txt('editComment', 'Kommentar bearbeiten'), start: c.text || '', anker: randVon(karte)
        });
        if (neu === null || neu === undefined) return;
        if (editComment(c.id, neu)) zeichne();
      }, 'nur-zeichen', ZEICHEN.bearbeiten);
      stift.title = txt('editComment', 'Bearbeiten');
      stift.setAttribute('aria-label', stift.title);
      reihe.appendChild(stift);

      reihe.appendChild(kleinerKnopf('', async () => {
        const ok = typeof showConfirm === 'function'
          ? await showConfirm(txt('confirmDeleteComment', 'Kommentar wirklich löschen?'))
          : window.confirm(txt('confirmDeleteComment', 'Kommentar wirklich löschen?'));
        if (!ok) return;
        deleteComment(c.id);
        zeichne();
      }, 'danger nur-zeichen', ZEICHEN.loeschen));
      const weg = reihe.lastChild;
      weg.title = txt('deleteComment', 'Löschen');
      weg.setAttribute('aria-label', weg.title);
    }

    karte.appendChild(reihe);

    karte.addEventListener('mouseenter', () => hebeHervor(c.id, true));
    karte.addEventListener('mouseleave', () => hebeHervor(c.id, false));

    return karte;
  }

  /* ══════════════════════════════════════════════════════════════════
     KARTEN IM RAND SETZEN

     Jede Karte will auf die Höhe ihrer Stelle. Zwei Karten dicht
     beieinander würden sich überdecken – deshalb werden sie von oben nach
     unten durchgegangen und nach unten weggeschoben, bis Platz ist. Das
     ist dasselbe Verfahren wie in Word und Google Docs.
     ══════════════════════════════════════════════════════════════════ */
  function randBreite() {
    const scroll = E('pg-scroll');
    const seite = aktiveSeite();
    if (!scroll || !seite) return 0;
    const sr = scroll.getBoundingClientRect();
    const pr = seite.getBoundingClientRect();
    return sr.right - pr.right;
  }

  /* ══════════════════════════════════════════════════════════════════
     IN DER REIHENFOLGE DES TEXTS

     >>> Gewünscht: „ein Kommentar zu Text weiter oben – oder in derselben
     Zeile weiter links – soll über dem anderen stehen“ <<<
     getPageComments liefert nach Entstehungszeit. Im Rand und in der
     Leiste zählt aber, wo die Stelle steht: zuerst die Zeile, in
     derselben Zeile von links nach rechts. Gemessen wird am ersten
     Zeilenstück der Markierung (getClientRects), denn eine Stelle über
     zwei Zeilen beginnt dort, wo man sie liest. Als „dieselbe Zeile“
     gilt, was weniger als eine halbe Zeilenhöhe auseinanderliegt – so
     zählen Wörter in verschiedener Grösse auf einer Linie als eine.
     Kommentare ohne Markierung (die Stelle ist weg) kommen ans Ende, in
     ihrer bisherigen Reihenfolge.
     ══════════════════════════════════════════════════════════════════ */
  function nachStelle(kommentare) {
    if (kommentare.length < 2) return kommentare;
    const lage = new Map();
    for (const c of kommentare) {
      const mark = stelleVon(c.id);
      const r = mark ? (mark.getClientRects()[0] || mark.getBoundingClientRect()) : null;
      lage.set(c, r && (r.width || r.height) ? { oben: r.top, mitte: r.top + r.height / 2, hoehe: r.height, links: r.left } : null);
    }
    return kommentare
      .map((c, i) => ({ c, i, l: lage.get(c) }))
      .sort((a, b) => {
        if (!a.l || !b.l) return (a.l ? 0 : 1) - (b.l ? 0 : 1) || a.i - b.i;
        const zeile = Math.max(4, Math.min(a.l.hoehe, b.l.hoehe) / 2);
        if (Math.abs(a.l.mitte - b.l.mitte) >= zeile) return a.l.oben - b.l.oben;
        return a.l.links - b.l.links || a.i - b.i;
      })
      .map(x => x.c);
  }

  function zeichne() {
    if (!ebene.isConnected) return;

    /* Wer eine Stelle angetippt hat, will deren Karte sehen. Beim Aufgehen rechnet
       der Zoom nach, das Blatt rollt ein Stück, und die aktive Seite kann auf den
       Nachbarn wechseln – die Leiste zeigte dann dessen Kommentare. */
    const pgId = _hervorSeite || S.activePgId;
    const kommentare = nachStelle((pgId && typeof getPageComments === 'function')
      ? getPageComments(pgId) : []);

    ebene.replaceChildren();
    faerbeMarken();
    fuelleLeiste(kommentare);
    // Stellen aus dem Briefkasten unterlegen; beim Besitzer einarbeiten
    if (window.KommentarPost) KommentarPost.nachZeichnen();

    if (!kommentare.length) { ebene.style.display = 'none'; zeigeEinzeln(null); return; }

    /* Kein Platz im Rand: dann übernimmt die Leiste (siehe unten). Und
       steht die offen, hat der Rand nichts mehr zu zeigen – zweimal
       dieselbe Karte wäre nur verwirrend. */
    if (leisteOffen() || randBreite() < MIN_RAND) {
      ebene.style.display = 'none';
      zeigeEinzeln(leisteOffen() ? null : _einzeln);
      return;
    }

    ebene.style.display = '';
    const scroll = E('pg-scroll');
    const sr = scroll.getBoundingClientRect();
    const seite = aktiveSeite();
    const pr = seite.getBoundingClientRect();
    // Innerhalb der Ebene wird relativ zum Scroll-Inhalt gerechnet
    const links = (pr.right - sr.left) + scroll.scrollLeft + KARTE_LUFT;

    let untersteKante = -Infinity;

    for (const c of kommentare) {
      const mark = stelleVon(c.id);

      const karte = baueKarte(c);
      karte.style.left = Math.round(links) + 'px';
      karte.style.width = KARTE_B + 'px';
      ebene.appendChild(karte);

      let oben;
      if (mark) {
        const mr = mark.getBoundingClientRect();
        oben = (mr.top - sr.top) + scroll.scrollTop;
      } else {
        oben = untersteKante === -Infinity ? 0 : untersteKante + 8;
      }

      // Nicht auf die vorige Karte legen
      if (oben < untersteKante + 8) oben = untersteKante + 8;
      karte.style.top = Math.round(Math.max(0, oben)) + 'px';
      untersteKante = Math.max(0, oben) + karte.offsetHeight;

      karte.addEventListener('click', () => zeigeStelle(mark));
    }

    /* Ragt der Stapel unter das letzte Blatt, entstünde dort leerer Rollraum.
       Also von unten her zusammenschieben, solange die Karten nicht passen. */
    const letzte = [...document.querySelectorAll('.j-page')].pop();
    if (letzte) {
      let frei = letzte.getBoundingClientRect().bottom - sr.top + scroll.scrollTop;
      for (const k of [...ebene.querySelectorAll('.comment-card')].reverse()) {
        const hoehe = k.offsetHeight, top = parseFloat(k.style.top) || 0;
        if (top + hoehe <= frei) break;
        const neu = Math.max(0, frei - hoehe);
        k.style.top = Math.round(neu) + 'px';
        frei = neu - 8;
      }
    }
  }

  let _geplant = false;
  function planeNeu() {
    if (_geplant) return;
    _geplant = true;
    requestAnimationFrame(() => { _geplant = false; zeichne(); });
  }

  window.addEventListener('resize', planeNeu, { passive: true });
  // Der Massstab schiebt das Blatt und damit die Stellen, zu denen die Karten gehören
  window.addEventListener('inkwells:zoom', planeNeu);
  // Die Einzelkarte hängt am Text – sie rollt mit
  E('pg-scroll')?.addEventListener('scroll', () => { if (_einzeln) zeigeEinzeln(_einzeln); }, { passive: true });

  /* Maßgeblich ist die Seite, an der gearbeitet wird. Die erste im Dokument
     kann schmaler oder breiter sein (Folien, Querformat). */
  function aktiveSeite() {
    return (S.activePgId && document.querySelector('.j-page[data-pgid="' + CSS.escape(String(S.activePgId)) + '"]'))
      || document.querySelector('.j-page');
  }

  /* Auf der Startseite gibt es keine Kommentare zu zeigen (core/dialogs.js, showHome) */
  window.kommentareVerstecken = () => {
    _einzeln = null;
    zeigeEinzeln(null);
    const griff = E('comment-tab');
    if (griff) griff.style.display = 'none';
    document.body.classList.remove('kommentar-griff-da');
  };

  /* ══════════════════════════════════════════════════════════════════
     DIE LEISTE AM RECHTEN RAND

     Auf einem kleinen Bildschirm und im Hochformat liegt das Blatt Kante
     an Kante im Fenster – der Rand, in dem die Karten sonst stehen, ist
     dann gar nicht da, und die Kommentare waren ueberhaupt nicht mehr zu
     sehen. Genau so wurde es gemeldet.

     Drei Wege hinein, damit man sie auch mit dem Finger findet:
     der Griff an der Kante, ein Wischen von rechts (wie die Navigation
     links) und das Antippen einer kommentierten Stelle im Text.

     >>> Warum sie das Blatt schiebt und sich nicht darueberlegt <<<
     Ein Kommentar gehoert zu einer Stelle. Deckt die Leiste sie zu, liest
     man eine Bemerkung zu etwas, das man nicht mehr sieht.
     ══════════════════════════════════════════════════════════════════ */
  const leiste = () => E('comment-panel');
  const leisteOffen = () => !!leiste() && leiste().classList.contains('open');

  /* Welche Karte hervorgehoben ist. Als Wert und nicht als Klasse am
     Element: die Liste wird nach jedem Öffnen neu aufgebaut, und eine
     Klasse allein hätte diesen Neubau nicht überlebt. */
  let _hervor = null;
  let _hervorSeite = null;   // die Seite der angetippten Stelle, solange die Leiste offen ist

  function setzeLeiste(offen) {
    const p = leiste();
    if (!p || p.classList.contains('open') === offen) return;

    /* ── Der Chat hat Vorrang ────────────────────────────────────────
       Beide Leisten sitzen an derselben Kante und schieben das Blatt.
       Nebeneinander bliebe davon nichts übrig. Wer den Chat offen hat,
       redet gerade mit jemandem – dann darf ihm kein Wischen und kein
       angetippter Kommentar die Leiste unter der Hand austauschen.

       Zu ist der Weg immer frei: `offen === false` läuft hier vorbei. */
    if (offen && typeof window.chatBlocksComments === 'function'
        && window.chatBlocksComments()) {
      return;
    }

    /* Und dieselbe Überlegung für die Unterlagen-Leiste
       (ui/griffbereit.js): wer dort gerade eine Datei einsortiert, will
       nicht, dass ihm ein angetippter Kommentar die Leiste wegnimmt. */
    if (offen && typeof window.griffBlocksPanels === 'function'
        && window.griffBlocksPanels()) {
      return;
    }

    if (!offen) { _hervor = null; _hervorSeite = null; }
    p.classList.toggle('open', offen);
    if (typeof window.griffReiterNeu === 'function') window.griffReiterNeu();
    /* Eine offene Unterlage macht Platz: schmaler, oder zu, wenn dem Heft
       sonst keine Hälfte bliebe – und geht die Leiste zu, wieder breiter
       (ui/griffbereit.js, passeBreiteAn) */
    if (typeof window.griffPlatzNeu === 'function') window.griffPlatzNeu();
    // Die Spalte wird schmaler: der Zoom passt die Seite neu ein
    setTimeout(() => { if (typeof zoomNachrechnenAnDerStelle === 'function') zoomNachrechnenAnDerStelle(); planeNeu(); }, 220);
    stelleGriff();
  }

  /** Der Griff steht da, wenn es etwas zu sehen gibt und nichts offen ist. */
  function stelleGriff() {
    const griff = E('comment-tab');
    if (!griff) return;
    const pgId = S.activePgId;
    const anzahl = (pgId && typeof getPageComments === 'function')
      ? getPageComments(pgId).length : 0;
    /* Bei offenem Chat weg: er sitzt an derselben Kante, und ein Griff,
       der auf einen Druck nichts tut, ist schlimmer als keiner. */
    const chatOffen = typeof window.chatBlocksComments === 'function'
      && window.chatBlocksComments();
    const griffOffen = typeof window.griffBlocksPanels === 'function'
      && window.griffBlocksPanels();
    /* >>> Gemeldet: „PDF links offen, Heft zugemacht – der Kommentar-Griff
       blieb in der Übersicht stehen“ <<<
       showHome versteckt den Griff (kommentareVerstecken) und macht danach
       die Unterlagen zu; deren nachLayout zeichnet 220 ms später die
       Kommentare neu (ui/griffbereit.js) – und hier stand der Griff wieder
       da. Er hängt fest am Fenster, also auch über der Übersicht. Ohne
       offenes Heft gibt es ihn deshalb gar nicht. */
    const heft = E('view-journal');
    const imHeft = document.body.classList.contains('im-heft')
      && !!heft && heft.style.display !== 'none';
    const noetig = imHeft && anzahl > 0 && !leisteOffen() && !chatOffen && !griffOffen
      && randBreite() < MIN_RAND;
    griff.style.display = noetig ? 'flex' : 'none';
    const zahl = E('comment-tab-count');
    if (zahl) zahl.textContent = String(anzahl);
    // Ein rechtes Dock macht dem Griff oben Platz (css/neuentwurf.css)
    document.body.classList.toggle('kommentar-griff-da', noetig);
    if (noetig) setzeGriffLage(griff);
  }

  /* ══ WO DER GRIFF STEHT ═══════════════════════════════════════════════
     >>> Gewünscht: „die Kommentar-Bubble ganz auf dem Rand, nicht ein
     bisschen getrennt – und über dem Dock, wenn das rechts aufgeklappt
     ist, statt darauf“ <<<
     Er hing am Fenster, um die Breite des Rollbalkens eingerückt. Jetzt
     sitzt er bündig an der rechten Kante der BLATTSPALTE: ohne Leiste
     rechts ist das der Fensterrand, mit einer Unterlage rechts die Kante
     zwischen Heft und Unterlage – vorher stand er dann auf dem PDF.

     Steht das Dock rechts, hat der Griff oben in der Spalte einen festen
     Platz, und das Dock rückt dafür ein Stück tiefer. Nachgeführt wird, wenn sich Dock oder Spalte ändern (Beobachter unten). */
  const GRIFF_OBEN = 0.22;          // wie in css/pages.css (.comment-tab, top: 22%)
  const GRIFF_LUFT = 10;
  function setzeGriffLage(griff) {
    const spalte = document.querySelector('.editor-col');
    if (!spalte) return;
    const sr = spalte.getBoundingClientRect();
    griff.style.right = Math.max(0, Math.round(window.innerWidth - sr.right)) + 'px';

    let oben = Math.round(window.innerHeight * GRIFF_OBEN);
    const h = griff.offsetHeight || 64;
    const dock = E('toolbar');
    if (dock?.classList.contains('dock-rechts') && dock.offsetParent) {
      /* Steht das Dock rechts, gehört dem Griff ein fester Platz oben in der
         Spalte, und das Dock rückt dafür tiefer (css/neuentwurf.css,
         .kommentar-griff-da). Aufgeklappt reicht ein rechtes Dock fast über
         die ganze Höhe – neben ihm war kein Platz, und knapp darüber oder
         darunter spränge der Griff bei jedem Auf- und Zuklappen mit. */
      oben = sr.top + 12;
    }
    griff.style.top = Math.round(oben) + 'px';
  }

  /* Dock auf- oder zugeklappt, an eine andere Kante gezogen, eine Leiste
     auf oder zu: der Griff zieht im nächsten Bild nach */
  let griffGeplant = false;
  function planeGriff() {
    if (griffGeplant) return;
    griffGeplant = true;
    requestAnimationFrame(() => {
      griffGeplant = false;
      const griff = E('comment-tab');
      if (griff && griff.style.display !== 'none') setzeGriffLage(griff);
    });
  }
  if (typeof ResizeObserver !== 'undefined') {
    const beobachter = new ResizeObserver(planeGriff);
    if (E('toolbar')) beobachter.observe(E('toolbar'));
    if (document.querySelector('.editor-col')) beobachter.observe(document.querySelector('.editor-col'));
  }
  if (E('toolbar') && typeof MutationObserver !== 'undefined') {
    // Die Lage des Docks steht in seinen Klassen (dock-rechts …)
    new MutationObserver(planeGriff).observe(E('toolbar'), { attributes: true, attributeFilter: ['class'] });
  }
  window.addEventListener('resize', planeGriff, { passive: true });

  function fuelleLeiste(kommentare) {
    const liste = E('comment-panel-list');
    stelleGriff();
    if (!liste) return;

    liste.replaceChildren();

    /* >>> Leer heisst leer, nicht zu <<<
       Hier stand setzeLeiste(false): eine Seite ohne Kommentare machte
       die Leiste zu. Wer sie aufwischte, sah sie aufgehen und sofort
       wieder zurückschnappen – genau so wurde es gemeldet. Wer sie
       aufmacht, will nachsehen, und „hier ist nichts" ist eine Antwort. */
    if (!kommentare.length) {
      const leer = document.createElement('div');
      leer.className = 'comment-panel-leer';
      leer.textContent = txt('noComments', 'Text auswählen und auf „Kommentieren" drücken.');
      liste.appendChild(leer);
      return;
    }
    for (const c of kommentare) {
      const karte = baueKarte(c);
      if (_hervor && String(c.id) === String(_hervor)) karte.classList.add('aktiv');
      karte.addEventListener('click', () => zeigeStelle(stelleVon(c.id)));
      liste.appendChild(karte);
    }
  }

  /** Aufmachen und die Karte zu dieser Stelle hervorheben. */
  function zeigeInLeiste(cid) {
    _hervor = cid || null;
    setzeLeiste(true);
    const liste = E('comment-panel-list');
    if (!liste || !cid) return;
    liste.querySelectorAll('.comment-card.aktiv').forEach(k => k.classList.remove('aktiv'));
    const karte = liste.querySelector('.comment-card[data-cid="' + CSS.escape(String(cid)) + '"]');
    if (!karte) return;
    karte.classList.add('aktiv');
    karte.scrollIntoView({ block: 'nearest' });
  }

  E('comment-tab')?.addEventListener('click', () => setzeLeiste(true));
  E('comment-panel-close')?.addEventListener('click', () => setzeLeiste(false));

  /* Eine kommentierte Stelle antippen holt die Leiste – aber nur, wenn
     die Karten sonst nirgends stehen. Im breiten Fenster liegen sie im
     Rand, dort waere das Aufziehen nur im Weg. */
  document.addEventListener('pointerdown', e => {
    const mark = e.target.closest && e.target.closest('.j-comment-mark[data-cid]');
    if (!mark || randBreite() >= MIN_RAND) return;
    const seite = mark.closest('[data-pgid]');
    _hervorSeite = seite ? seite.dataset.pgid : null;
    zeigeInLeiste(mark.dataset.cid);
  }, true);

  /* ── Von rechts hereinwischen ─────────────────────────────────────
     Dasselbe Muster wie bei der Navigation (app.js): waagerecht muss es
     sein, senkrecht wird gescrollt, und beim Zeichnen gilt es nicht. Das
     Band reicht ein Stueck ins Fenster hinein, weil Windows am
     Bildschirmrand selbst zugreift. */
  (function wischen() {
    const WISCH_MIN = 32, RAND = 56;
    let x0 = 0, y0 = 0, aktiv = false;

    /* >>> Am Dokument und nicht an der Seitenspalte <<<
       Der Griff liegt fest am Fenster und damit ausserhalb des Layouts.
       Ausgerechnet auf ihm wischt man aber los – dort sucht ihn der
       Daumen. Ein Hoerer an der Spalte bekaeme diese Beruehrung nie zu
       sehen. Auf der Startseite gilt die Geste nicht. */
    const imHeft = () => {
      const v = E('view-journal');
      return !!v && v.style.display !== 'none';
    };

    document.addEventListener('touchstart', e => {
      aktiv = false;
      if (e.touches.length !== 1 || !imHeft()) return;
      if (typeof touchDrawActive === 'function' && touchDrawActive()) return;
      // Der Handballen beim Schreiben wischt nichts auf (core/state.js)
      if (typeof stiftInDerNaehe === 'function' && stiftInDerNaehe()) return;
      const t = e.touches[0];
      const p = leiste();
      const links = p ? p.getBoundingClientRect().left : window.innerWidth;
      if (t.clientX < links - RAND) return;
      aktiv = true; x0 = t.clientX; y0 = t.clientY;
    }, { passive: true });

    document.addEventListener('touchend', e => {
      if (!aktiv) return;
      aktiv = false;
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) < WISCH_MIN || Math.abs(dx) <= Math.abs(dy)) return;
      e.preventDefault();
      // Die Bildschirmtastatur hat mit dieser Geste nichts zu tun
      const fokus = document.activeElement;
      if (fokus?.classList?.contains('j-text')) {
        try { fokus.blur(); } catch (err) { /* egal */ }
      }
      setzeLeiste(dx < 0);
    }, { passive: false });
  })();

  /* ── Engformat: eine einzelne schwebende Karte ────────────────────── */
  let einzelKarte = null;

  function zeigeEinzeln(cid) {
    if (einzelKarte) { einzelKarte.remove(); einzelKarte = null; }
    if (!cid) return;

    const nb = typeof getNb === 'function' ? getNb() : null;
    const c = nb && nb.comments && nb.comments.find(x => String(x.id) === String(cid));
    if (!c) return;

    const mark = document.querySelector('.j-comment-mark[data-cid="' + CSS.escape(String(cid)) + '"]');
    if (!mark) return;

    einzelKarte = baueKarte(c);
    einzelKarte.classList.add('schwebend');
    einzelKarte.style.width = KARTE_B + 'px';
    document.body.appendChild(einzelKarte);

    const mr = mark.getBoundingClientRect();
    const h = einzelKarte.offsetHeight || 90;
    const links = Math.max(8, Math.min(window.innerWidth - KARTE_B - 8, mr.left));
    const oben = mr.top - h - 8;
    einzelKarte.style.left = Math.round(links) + 'px';
    einzelKarte.style.top = Math.round(oben > obereKante() ? oben : mr.bottom + 8) + 'px';
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE MARKIERUNG IM TEXT

     Farbe bekommt sie nur, wenn man darüber schwebt oder mit der
     Schreibmarke darin steht. Sonst bleibt sie blass – der Text soll
     Text bleiben und nicht wie ein Textmarker-Feldzug aussehen.
     ══════════════════════════════════════════════════════════════════ */
  function faerbeMarken() {
    const nb = typeof getNb === 'function' ? getNb() : null;
    const kommentare = (nb && nb.comments) || [];

    document.querySelectorAll('.j-comment-mark[data-cid]').forEach(mark => {
      const c = kommentare.find(x => String(x.id) === mark.dataset.cid);
      mark.classList.toggle('j-resolved', !!(c?.resolved));
      if (c) mark.title = ((c.author && c.author.name) || '') + ': ' + (c.text || '');
    });
  }

  function hebeHervor(cid, an) {
    const wahl = '.j-comment-mark[data-cid="' + CSS.escape(String(cid)) + '"]';
    document.querySelectorAll(wahl).forEach(m => m.classList.toggle('j-aktiv', an));
    ebene.querySelectorAll('.comment-card[data-cid="' + CSS.escape(String(cid)) + '"]')
      .forEach(k => k.classList.toggle('aktiv', an));
  }

  /* Über eine markierte Stelle schweben färbt sie und ihre Karte. */
  document.addEventListener('mouseover', e => {
    const mark = e.target.closest && e.target.closest('.j-comment-mark[data-cid]');
    if (!mark) return;
    hebeHervor(mark.dataset.cid, true);
    if (randBreite() < MIN_RAND) { _einzeln = mark.dataset.cid; zeigeEinzeln(_einzeln); }
  });

  document.addEventListener('mouseout', e => {
    const mark = e.target.closest && e.target.closest('.j-comment-mark[data-cid]');
    if (mark) hebeHervor(mark.dataset.cid, false);
  });

  /* Steht die Schreibmarke in einer kommentierten Stelle, gilt sie
     ebenfalls als aktiv – auch ohne Maus, etwa beim Blättern mit den
     Pfeiltasten oder auf einem Gerät ganz ohne Zeiger. */
  function pruefeMarkeUnterCursor() {
    const sel = window.getSelection();
    let drin = null;
    if (sel?.rangeCount) {
      let k = sel.getRangeAt(0).startContainer;
      if (k.nodeType === Node.TEXT_NODE) k = k.parentNode;
      const m = k?.closest ? k.closest('.j-comment-mark[data-cid]') : null;
      if (m) drin = m.dataset.cid;
    }

    document.querySelectorAll('.j-comment-mark[data-cid]').forEach(m => {
      m.classList.toggle('j-cursor', drin !== null && m.dataset.cid === drin);
    });

    if (drin && randBreite() < MIN_RAND) { _einzeln = drin; zeigeEinzeln(drin); }
    else if (!drin && _einzeln && randBreite() < MIN_RAND) { _einzeln = null; zeigeEinzeln(null); }
  }

  /* ══════════════════════════════════════════════════════════════════
     DER KNOPF AN DER AUSWAHL
     ══════════════════════════════════════════════════════════════════ */
  function versteckeWahlKnopf() {
    wahlKnopf.style.display = 'none';
    _gemerkteWahl = null;
  }

  function pruefeAuswahl() {
    pruefeMarkeUnterCursor();

    if (nurLesen()) return versteckeWahlKnopf();

    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return versteckeWahlKnopf();

    const range = sel.getRangeAt(0);

    // Leere Auswahl nach Löschung: der Browser meldet manchmal eine
    // nicht-kollabierte Auswahl, die aber keinen Text enthält – etwa
    // wenn ein leeres <span> oder <br> übrig bleibt. Ohne diese Prüfung
    // bliebe der Kommentar-Knopf nach dem Löschen stehen.
    if (!range.toString().trim()) return versteckeWahlKnopf();

    let knoten = range.commonAncestorContainer;
    if (knoten.nodeType === Node.TEXT_NODE) knoten = knoten.parentNode;
    const textDiv = knoten?.closest ? knoten.closest('.j-text') : null;
    if (!textDiv) return versteckeWahlKnopf();

    const zitat = range.toString();
    if (!zitat.trim()) return versteckeWahlKnopf();
    if (knoten.closest('.j-comment-mark')) return versteckeWahlKnopf();
    /* Im Seiteneditor liegt die Marke oft nicht um den gemeinsamen
       Vorfahren, sondern Anfang und Ende stecken je in einer – die Stelle
       ist dann trotzdem schon kommentiert. */
    const inMarke = (k) => {
      const el = k && (k.nodeType === Node.TEXT_NODE ? k.parentNode : k);
      return !!(el?.closest && el.closest('.j-comment-mark'));
    };
    if (inMarke(range.startContainer) && inMarke(range.endContainer)) return versteckeWahlKnopf();

    const pgEl = textDiv.closest('[data-pgid]');
    _gemerkteWahl = { range: range.cloneRange(), textDiv, pgId: pgEl ? pgEl.dataset.pgid : null, zitat };

    const r = range.getBoundingClientRect();
    if (!r.width && !r.height) return versteckeWahlKnopf();

    wahlKnopf.style.display = 'flex';
    const b = wahlKnopf.offsetWidth || 120;
    const h = wahlKnopf.offsetHeight || 30;
    const links = Math.max(8, Math.min(window.innerWidth - b - 8, r.left + r.width / 2 - b / 2));
    const oben = r.top - h - 8;
    wahlKnopf.style.left = Math.round(links) + 'px';
    wahlKnopf.style.top = Math.round(oben > obereKante() ? oben : r.bottom + 8) + 'px';
  }

  let _wahlTimer = 0;
  let _aufraeumTimer = 0;
  document.addEventListener('selectionchange', () => {
    clearTimeout(_wahlTimer);
    _wahlTimer = setTimeout(pruefeAuswahl, 180);
  });

  /* >>> Auch beim Tippen und Löschen nachsehen <<<
     Wird markierter Text gelöscht, ist die Auswahl weg – aber Chromium
     meldet dafür kein selectionchange. Der Knopf blieb also stehen und
     zeigte auf eine Stelle, die es nicht mehr gab. Genau so gemeldet.
     Ohne Wartezeit: hier ist die Auswahl bereits fort, es gibt nichts
     abzuwarten. */
  document.addEventListener('input', e => {
    if (!e.target || !e.target.closest || !e.target.closest('.j-text')) return;

    /* Wer die kommentierte Stelle löscht, löscht den Kommentar mit
       (core/comments.js). Verzögert, weil ein Tastendruck mitten im Wort
       die Markierung kurz zerlegen kann – erst wenn es ruhig ist, gilt
       das DOM als Wahrheit. */
    const pgEl = e.target.closest('[data-pgid]');
    if (pgEl && typeof pruneComments === 'function') {
      clearTimeout(_aufraeumTimer);
      _aufraeumTimer = setTimeout(() => {
        if (pruneComments(pgEl.dataset.pgid)) planeNeu();
      }, 700);
    }

    clearTimeout(_wahlTimer);
    // Erst verstecken, dann neu prüfen: nach einer Löschung ist die
    // alte Auswahl nicht mehr gültig, und der Knopf muss sofort weg,
    // nicht erst nach der Wartezeit.
    versteckeWahlKnopf();
    _wahlTimer = setTimeout(pruefeAuswahl, 200);
  }, true);

  /* Und wenn der Textbereich den Fokus verliert – etwa weil jemand ein
     Werkzeug wählt – hat ein Kommentar-Knopf dort nichts mehr zu suchen. */
  document.addEventListener('focusout', e => {
    if (!e.target || !e.target.classList || !e.target.classList.contains('j-text')) return;
    setTimeout(() => {
      const a = document.activeElement;
      // Der Klick auf den Knopf selbst darf ihn nicht wegnehmen
      if (a === wahlKnopf || (a?.closest && a.closest('#comment-add-pop'))) return;
      if (!a || !a.classList || !a.classList.contains('j-text')) versteckeWahlKnopf();
    }, 120);
  }, true);

  wahlKnopf.addEventListener('mousedown', e => e.preventDefault());

  wahlKnopf.addEventListener('click', async () => {
    const w = _gemerkteWahl;
    if (!w || !w.pgId) return;
    wahlKnopf.style.display = 'none';

    let anker = null;
    try { anker = w.range.getBoundingClientRect(); } catch (e) { /* ohne Stelle in die Mitte */ }
    const text = await schreibFeld({
      titel: txt('addComment', 'Kommentar'), zitat: w.zitat,
      knopf: txt('addComment', 'Kommentieren'), anker
    });
    if (!text || !text.trim()) { _gemerkteWahl = null; return; }

    /* Ohne Schreibrecht am Text: in den Briefkasten. Keine Marke – der
       Text bleibt, wie er ist; die Stelle reist als Zitat mit. */
    if (window.KommentarPost && KommentarPost.zustaendig()) {
      const c = KommentarPost.neuerKommentar(w.pgId, text.trim(), w.range);
      if (!c && typeof toast === 'function') toast(txt('commentNoMark', 'Diese Stelle lässt sich nicht markieren.'), true);
      try { window.getSelection().removeAllRanges(); } catch (e) { /* dann eben nicht */ }
      versteckeWahlKnopf();
      _gemerkteWahl = null;
      zeichne();
      return;
    }

    // Die Auswahl wiederherstellen – das Modal hat sie genommen
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(w.range);

    const c = addComment(w.pgId, text.trim(), w.zitat);
    if (!c) { _gemerkteWahl = null; return; }

    if (!markSelection(c.id)) {
      deleteComment(c.id);
      if (typeof toast === 'function') toast(txt('commentNoMark', 'Diese Stelle lässt sich nicht markieren.'), true);
    }

    /* >>> Gemeldet: „der Kommentar-Knopf bleibt offen, auch wenn man den
       Kommentar schon geschrieben hat“ <<<
       Die Auswahl war nur für markSelection wiederhergestellt worden und
       blieb danach stehen. Das nächste selectionchange sah eine frische
       Auswahl und stellte den Knopf wieder hin. Jetzt steht die Marke
       danach am Ende der Stelle; der Seiteneditor übernimmt das über
       selectionchange in sein Modell. */
    try { if (sel.rangeCount) sel.collapseToEnd(); } catch (e) { /* dann eben nicht */ }
    versteckeWahlKnopf();

    _gemerkteWahl = null;
    zeichne();
  });

  /* ── Bei Seitenwechsel neu zeichnen ───────────────────────────────── */
  (function haengeAnSeitenwechsel() {
    const orig = window.setActivePg;
    if (typeof orig !== 'function') return setTimeout(haengeAnSeitenwechsel, 200);
    window.setActivePg = function () {
      const r = orig.apply(this, arguments);
      setTimeout(zeichne, 40);
      return r;
    };
  })();

  window.addEventListener('load', () => setTimeout(zeichne, 400));

  /* ── Global erreichbar ────────────────────────────────────────────── */
  window.refreshComments = planeNeu;

  /* Der Chat macht diese Leiste zu, bevor er seine eigene aufzieht –
     beide sitzen an derselben Kante (ui/chat.js). */
  window.closeCommentPanel = () => setzeLeiste(false);

  /* ══════════════════════════════════════════════════════════════════
     FEHLERSUCHE: WO IST DIE MARKIERUNG HIN?

     Ein Kommentar besteht aus ZWEI Teilen an zwei verschiedenen Orten:
     dem Eintrag in nb.comments und dem <span> im Text der Seite. Geht
     einer davon verloren, sieht das im Fenster unterschiedlich aus –
     und man kann es von aussen nicht auseinanderhalten:

       · Marke weg, Eintrag da   → die Stelle ist nicht mehr zu sehen,
                                    die Karte steht aber noch da.
       · Eintrag weg, Marke da   → die Stelle ist unterstrichen, die
                                    Karte fehlt (core/comments.js baut
                                    dann einen Platzhalter).

     Wichtig ist die Spalte `imModell`: sie sagt, ob die Marke im
     gespeicherten Text der Seite steht oder nur im Fenster. Steht sie
     nur im Fenster, geht sie beim nächsten Öffnen verloren – und dann
     liegt der Fehler auf dem Weg ins Datenmodell, nicht in der Anzeige.

     Aufruf in der Konsole:  kommentarBefund()
     ══════════════════════════════════════════════════════════════════ */
  window.kommentarBefund = function kommentarBefund() {
    const nb = typeof getNb === 'function' ? getNb() : null;
    if (!nb) { console.log('[Kommentare] Kein Heft offen.'); return []; }

    const zeilen = (nb.comments || []).map(c => {
      const wahl = '.j-comment-mark[data-cid="' + CSS.escape(String(c.id)) + '"]';
      const info = typeof getPage === 'function' ? getPage(c.pageId) : null;
      const html = info ? String(info.page.textContent || '') : '';
      return {
        id: String(c.id).slice(0, 10),
        seite: String(c.pageId).slice(0, 10),
        text: String(c.text || '').slice(0, 30),
        imFenster: !!document.querySelector(wahl),
        imModell: html.includes('data-cid="' + c.id + '"'),
        erledigt: !!c.resolved,
        vonMir: typeof istMeinKommentar === 'function' ? istMeinKommentar(c) : '?'
      };
    });

    /* Und andersherum: Marken im Text, zu denen es keinen Eintrag gibt. */
    const bekannt = new Set((nb.comments || []).map(c => String(c.id)));
    const verwaist = [...document.querySelectorAll('.j-comment-mark[data-cid]')]
      .map(m => m.dataset.cid).filter(cid => !bekannt.has(String(cid)));

    console.table(zeilen);
    if (verwaist.length) console.warn('[Kommentare] Marken ohne Eintrag:', verwaist);
    const nurFenster = zeilen.filter(z => z.imFenster && !z.imModell);
    if (nurFenster.length) {
      console.warn('[Kommentare] Diese Marken stehen NUR im Fenster und gehen beim '
        + 'nächsten Öffnen verloren:', nurFenster.map(z => z.id));
    }
    return zeilen;
  };
})();
