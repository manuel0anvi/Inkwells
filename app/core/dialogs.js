'use strict';

/* Wo die Fläche unter den Leisten anfängt. Die Werkzeugleiste kann umbrechen,
   eine feste Zahl läge dann hinter ihren Knöpfen. */
function obereKante() {
  const flaeche = typeof E === 'function' ? E('pg-scroll') : null;
  const oben = flaeche ? flaeche.getBoundingClientRect().top : 0;
  return oben > 0 ? oben + 4 : 60;
}

/* ══ FENSTER SIND <dialog> ══════════════════════════════════════════════
   showModal() legt ein Fenster in die oberste Ebene des Browsers: über
   alles auf der Seite, und was später aufgeht, liegt über dem früheren.
   Ein zweites showModal() auf ein offenes Fenster wirft – deshalb geht
   jedes Öffnen hier durch. Die Reihenfolge merkt sich _fenster, denn die
   oberste Ebene verrät sie nicht, und das DOM kennt nur seine eigene.
   Siehe „DIE EBENEN“, css/modals.css. */
const _fenster = [];

function obersterFenster() {
  for (let i = _fenster.length - 1; i >= 0; i--) {
    if (_fenster[i].open) return _fenster[i];
    _fenster.splice(i, 1);
  }
  return null;
}

function zeigeFenster(d) {
  if (!d || d.open) return;
  d.showModal();
  _fenster.push(d);
  /* Eine Rückfrage gehört über das, was sie ausgelöst hat – auch wenn
     hinter ihr gleich noch ein Fenster aufgeht (der Fokus bleibt bei ihr). */
  if (!d.classList.contains('rueckfrage')) {
    for (const r of _fenster.filter(f => f.open && f.classList.contains('rueckfrage'))) {
      const fokus = r.contains(document.activeElement) ? document.activeElement : null;
      r.close(); r.showModal(); fokus?.focus();
      _fenster.splice(_fenster.indexOf(r), 1); _fenster.push(r);
    }
  }
}

/* Ausserhalb des obersten Fensters ist alles unbedienbar (inert) – ein
   Menü oder eine Meldung, die AUS einem Fenster aufgehen, rücken deshalb
   vor dem Zeigen in das Fenster hinein; ohne Fenster an ihren alten Platz. */
function obenauf(el) {
  if (!el) return;
  el._heim ??= el.parentElement;
  const ziel = obersterFenster() ?? el._heim;
  if (ziel && el.parentElement !== ziel) ziel.append(el);
}

/* Ein Menü an diese Stelle – aber ganz im Fenster. */
function menueInsFenster(el, x, y) {
  obenauf(el);
  const rand = 8;
  el.style.cssText = 'display:block;position:fixed;left:0;top:0;visibility:hidden';
  const breite = el.offsetWidth || 220, hoehe = el.offsetHeight || 120;
  el.style.left = Math.max(rand, Math.min(x, window.innerWidth - breite - rand)) + 'px';
  el.style.top = Math.max(rand, Math.min(y, window.innerHeight - hoehe - rand)) + 'px';
  el.style.visibility = 'visible';
}

/* Ein Fenster, das auf eine Antwort wartet: je Knopf ein Wert, dazu Tasten
   als Abkürzung. Ein AbortController nimmt beim Schliessen alle Hörer auf
   einmal wieder ab. preventDefault: sonst löst derselbe Tastendruck auch
   noch den Knopf aus, der den Fokus hat – und das Fenster ginge gleich
   wieder auf; bei Escape hielte das <dialog> sonst selbst den Abbruch. */
function frageImFenster(ov, knoepfe, tasten = {}, { daneben, capture = false } = {}) {
  zeigeFenster(ov);
  return new Promise(res => {
    const aus = new AbortController(), signal = aus.signal;
    const fertig = (wert) => { aus.abort(); ov.close(); res(wert); };
    for (const [id, wert] of Object.entries(knoepfe)) E(id)?.addEventListener('click', () => fertig(wert), { signal });
    document.addEventListener('keydown', e => {
      if (e.key in tasten) { e.preventDefault(); fertig(tasten[e.key]); }
    }, { signal, capture });
    // Nur die Fläche selbst, nicht das Fenster darauf
    if (daneben !== undefined) ov.addEventListener('click', e => { if (e.target === ov) fertig(daneben); }, { signal });
  });
}

function showAlert(msg) {
  E('alert-msg').textContent = msg;
  return frageImFenster(E('ov-alert'), { 'alert-ok': undefined }, { Enter: undefined, Escape: undefined });
}

function showConfirm(msg) {
  E('confirm-msg').textContent = msg;
  return frageImFenster(E('ov-confirm'), { 'confirm-ok': true, 'confirm-cancel': false }, { Enter: true, Escape: false });
}

/* Hinweis vor der Microsoft-Anmeldung. Der Text steht fest im Fenster
   (index.html), deshalb nimmt die Funktion keine Nachricht entgegen.
   Liefert true, wenn weitergemacht werden soll. */
function showMsHint() {
  return frageImFenster(E('ov-ms-hint'), { 'ms-hint-ok': true, 'ms-hint-cancel': false }, { Enter: true, Escape: false });
}

/**
 * Fragt, welche Seiten in welches Heft sollen.
 *
 * @param {object} fromNb          Ausgangsheft
 * @param {object[]} targets       Hefte, die als Ziel in Frage kommen
 * @param {string[]} [preselected] Seiten, die schon angehakt sein sollen
 * @returns {Promise<{pageIds: string[], toNb: object, copy: boolean,
 *          keepSection: boolean}|null>} null = abgebrochen
 *
 * Baut nur die Liste auf und liefert die Entscheidung zurück – bewegt
 * selbst nichts. Das tut transferPages() in core/data.js.
 */
function showPageTransferDialog(fromNb, targets, preselected = []) {
  const list = E('pt-list');
  const sel = E('pt-target-sel');
  const countEl = E('pt-count');
  list.replaceChildren();
  sel.replaceChildren();

  for (const nb of targets) {
    const opt = document.createElement('option');
    opt.value = nb.id;
    // Geteilte Dokumente kenntlich machen – sie sehen sonst aus wie eigene
    opt.textContent = nb.name + (nb.origin === 'shared' ? ' (' + t('sharedWithMe') + ')' : '');
    sel.appendChild(opt);
  }

  const picked = new Set(preselected.map(String));

  // Die Seiten in der Reihenfolge des Hefts – dieselbe Quelle wie überall
  const rows = notebookPages(fromNb).map(page => ({ page }));

  const keepRow = E('pt-keepsec-row');
  const keepBox = E('pt-keepsec');

  const refreshCount = () => {
    countEl.textContent = t('transferCount').replace('{n}', String(picked.size));
    E('pt-move').disabled = picked.size === 0 || !sel.value;
    E('pt-copy').disabled = picked.size === 0 || !sel.value;

    /* Die Frage nach dem Abschnitt nur stellen, wenn es einen gibt.
       Sonst stünde da eine Wahl ohne Gegenstand. */
    if (keepRow) {
      const mitAbschnitt = notebookPages(fromNb)
        .some(p => picked.has(String(p.id)) && p.secId);
      keepRow.style.display = mitAbschnitt ? '' : 'none';
    }
  };

  rows.forEach((row, idx) => {
    const item = document.createElement('div');
    item.className = 'mgr-pg-item';

    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'pt-check';
    box.checked = picked.has(String(row.page.id));

    const num = document.createElement('span');
    num.className = 'mgr-pg-num';
    num.textContent = 'S.' + (idx + 1);

    const info = document.createElement('div');
    info.className = 'mgr-pg-info';
    const date = document.createElement('span');
    date.className = 'mgr-pg-date';
    date.textContent = new Date(row.page.date).toLocaleDateString();
    const prev = document.createElement('span');
    prev.className = 'mgr-pg-preview';
    prev.textContent = pagePreview(row.page) || t('emptyPage');
    info.append(date, prev);

    const paint = () => {
      item.classList.toggle('picked', box.checked);
      if (box.checked) picked.add(String(row.page.id));
      else picked.delete(String(row.page.id));
      refreshCount();
    };

    box.addEventListener('click', e => e.stopPropagation());
    box.addEventListener('change', paint);
    // Die ganze Zeile schaltet mit – ein 15px-Kästchen zu treffen nervt
    item.addEventListener('click', () => { box.checked = !box.checked; paint(); });

    item.append(box, num, info);
    item.classList.toggle('picked', box.checked);
    list.appendChild(item);
  });

  if (keepBox) keepBox.checked = true;   // der Normalfall: mitnehmen
  refreshCount();
  const ov = E('ov-page-transfer');
  zeigeFenster(ov);

  return new Promise(res => {
    const aus = new AbortController(), signal = aus.signal;
    const finish = (copy) => {
      if (!picked.size || !sel.value) return;
      const toNb = targets.find(nb => nb.id === sel.value);
      if (!toNb) return;
      const keepSection = !!(keepBox?.checked
        && keepRow && keepRow.style.display !== 'none');
      close();
      res({ pageIds: [...picked], toNb, copy, keepSection });
    };
    const cancel = () => { close(); res(null); };
    const setAll = (on) => {
      picked.clear();
      if (on) for (const row of rows) picked.add(String(row.page.id));
      for (const item of list.children) {
        item.querySelector('.pt-check').checked = on;
        item.classList.toggle('picked', on);
      }
      refreshCount();
    };
    function close() { aus.abort(); ov.close(); }

    E('pt-close').addEventListener('click', cancel, { signal });
    E('pt-move').addEventListener('click', () => finish(false), { signal });
    E('pt-copy').addEventListener('click', () => finish(true), { signal });
    E('pt-all').addEventListener('click', () => setAll(true), { signal });
    E('pt-none').addEventListener('click', () => setAll(false), { signal });
    sel.addEventListener('change', refreshCount, { signal });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); }, { signal });
  });
}

/* showSaveConfirm ist entfallen – die Frage „speichern oder verwerfen?"
   gibt es nicht mehr. Gestellt wurde sie nur, solange sich das
   automatische Speichern abschalten liess (core/autoSave.js); ohne den
   Schalter ist auf dem Weg zur Uebersicht ohnehin alles gesichert. */

/**
 * Fragt, ob etwas als Objekt oder als eigene Seite ins Heft soll.
 *
 * @returns {Promise<'img'|'page'|null>} null heisst abgebrochen
 *
 * >>> Der Weg hinaus <<<
 * Die beiden Knöpfe waren lange die einzigen Ausgänge. Die Aufrufer
 * prüfen zwar seit je auf ein leeres Ergebnis, nur kam nie eines. Wer
 * die Frage versehentlich ausgelöst hatte – beim Ausschneiden reicht
 * dafür ein Fingerdruck, der zu lange geriet –, musste sie beantworten.
 * Escape, das Kreuz in der Ecke und ein Tippen auf die Fläche daneben
 * führen jetzt hinaus.
 */
function showInsertChoice() {
  return frageImFenster(E('ov-insert-choice'),
    { 'insert-as-img': 'img', 'insert-as-page': 'page', 'insert-abbruch': null },
    { Escape: null }, { daneben: null, capture: true });
}

function toast(msg, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  obenauf(E('toasts'));
  E('toasts').append(t);
  setTimeout(() => t.remove(), 3200);
}

/* Ein Hinweis, der sich aktualisiert. Beim Einlesen eines langen Dokuments
   stapelten sich sonst Dutzende Toasts. */
let _fortschrittToast = null, _fortschrittUhr = 0;
function toastFortschritt(msg) {
  if (!_fortschrittToast || !_fortschrittToast.isConnected) {
    _fortschrittToast = document.createElement('div');
    _fortschrittToast.className = 'toast';
    E('toasts').append(_fortschrittToast);
  }
  obenauf(E('toasts'));
  _fortschrittToast.textContent = msg;
  clearTimeout(_fortschrittUhr);
  _fortschrittUhr = setTimeout(() => _fortschrittToast?.remove(), 3200);
}

function txtModal(title, val = '') {
  E('txt-modal-h').textContent = title;
  E('txt-modal-in').value = val;
  const ov = E('ov-txt');
  zeigeFenster(ov);
  E('txt-modal-in').select();
  return new Promise(res => {
    const aus = new AbortController(), signal = aus.signal;
    const fertig = (wert) => { aus.abort(); ov.close(); res(wert); };
    const ok = () => fertig(E('txt-modal-in').value.trim() || null);
    E('txt-modal-ok').addEventListener('click', ok, { signal });
    E('txt-modal-cancel').addEventListener('click', () => fertig(null), { signal });
    document.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') fertig(null); }, { signal });
  });
}

function buildBgRow(cont, cur, onChange) {
  cont.replaceChildren();
  for (const bg of BG_TYPES) {
    const b = document.createElement('button');
    b.className = 'bg-sw' + (cur === bg.id ? ' active' : '');
    b.title = t('bgName_' + bg.id) || bg.label;
    b.style.cssText = BG_STYLE[bg.id];
    b.dataset.id = bg.id;
    b.addEventListener('click', () => {
      [...cont.querySelectorAll('.bg-sw')].forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      onChange(bg.id);
    });
    cont.appendChild(b);
  }
}

function setTitleBar(name, color) {
  const txt = E('tbar-title-text');
  if (txt) txt.textContent = name || 'Inkwells';
  /* Die Heftfarbe trägt der Navigationsknopf direkt vor dem Namen
     (css/neuentwurf.css, #btn-panel-toggle). Ohne Farbe bleibt er Salbei. */
  const knopf = E('btn-panel-toggle');
  if (!knopf) return;
  if (color) knopf.style.setProperty('--heft-farbe', color);
  else knopf.style.removeProperty('--heft-farbe');
}

/* ══ WO EINSTELLUNGEN, HILFE UND KONTO STEHEN ═══════════════════════════
   In der Übersicht unten links in der Ecke, beisammen mit dem Papierkorb
   (#home-ecke) – wie im Neuentwurf, wo oben nur Zeichen und Suche stehen.
   Im Heft oben rechts in der Titelleiste, denn unten links liegen dort
   Vor und Zurück. Es sind jedes Mal DIESELBEN Knöpfe: sie wandern, sie
   werden nicht kopiert, und behalten so ihre Handgriffe, Zähler und Punkte. */
function ordneKopfknoepfe(imHeft) {
  const ecke = E('home-ecke');
  const leiste = document.querySelector('.titlebar .tbar-r');
  const trenner = leiste && leiste.querySelector('.window-controls-divider');
  if (!ecke || !leiste || !trenner) return;
  // Das Postfach steht in der Übersicht neben dem Papierkorb, im Heft oben
  const knoepfe = ['btn-settings', 'btn-postfach', 'btn-hilfe', 'btn-profile'].map(id => E(id)).filter(Boolean);
  /* Der Speicherzustand wandert mit. Oben rechts neben den Fensterknöpfen
     stand er nie auf einer Linie mit ihnen: die sitzen bündig in der Ecke,
     die Pille mittig in der Leiste – „sieht hässlich aus, nicht gleiche
     Höhe“. In der Übersicht steht er deshalb unten links als Letzter in der
     Reihe, oben bleiben nur die Fensterknöpfe. */
  const sync = E('tbar-sync');
  if (imHeft) {
    if (sync) leiste.insertBefore(sync, trenner);
    // in der alten Reihenfolge zurück: Speicherzustand, Postfach, Hilfe, Konto, Einstellungen
    for (const id of ['btn-postfach', 'btn-hilfe', 'btn-profile', 'btn-settings']) {
      const k = E(id);
      if (k) leiste.insertBefore(k, trenner);
    }
  } else {
    // Einstellungen zuerst, dann der Papierkorb (steht schon da), dann Postfach, Hilfe (ausgeblendet) und Konto
    const korb = E('btn-trash');
    if (knoepfe[0]) ecke.insertBefore(knoepfe[0], korb || null);
    for (const k of knoepfe.slice(1)) ecke.appendChild(k);
    if (sync) ecke.appendChild(sync);
  }
}
function showHome() {
  // Wer zurückgeht, will das noch ladende geteilte Dokument nicht mehr (ui/sharedDocs.js)
  if (typeof window.brichGeteiltesOeffnenAb === 'function') window.brichGeteiltesOeffnenAb();
  if (typeof window.kommentareVerstecken === 'function') window.kommentareVerstecken();

  /* ── Die Leisten des Hefts gehen mit zu ────────────────────────────
     >>> Gemeldet: „Navigation offen, Heft zu, anderes Heft auf – und die
     Navigation ist wieder offen“ <<<
     Die Leisten (Navigation, Kommentare, Chat, Unterlagen, die Suche im
     Heft) gehören zum offenen Heft, sie blieben aber über das Schliessen
     hinweg offen und standen im nächsten Heft wieder da. Jedes Heft
     beginnt jetzt aufgeräumt.

     Die Navigation wird über ihre Klasse geschlossen und nicht über
     setSidePanel: das rechnet danach den Zoom nach, und das Heft ist dann
     schon ausgeblendet. Beim nächsten Öffnen rechnet openSection ohnehin
     neu (app.js). */
  E('side-panel')?.classList.remove('open');
  E('btn-panel-toggle')?.classList.remove('active');
  for (const zu of ['closeCommentPanel', 'closeChatPanel', 'closeGriffAnsicht', 'closeGriffPanel']) {
    if (typeof window[zu] === 'function') {
      try { window[zu](); } catch (e) { console.warn('[showHome] ' + zu + ':', e?.message || e); }
    }
  }
  // Seite und Ausschnitt festhalten, bevor das Heft aus dem Blick gerät
  if (typeof flushNotebookView === 'function') flushNotebookView();
  if (typeof beendeHeftBesuch === 'function') beendeHeftBesuch();

  /* ── Beim Zumachen geht das Heft SOFORT hinauf ──────────────────────
     Der Mindestabstand von einer Minute (MIN_UPLOAD_INTERVAL_MS) bremst
     die Wiederholung desselben Hefts, solange man darin schreibt. Beim
     Zumachen schreibt aber niemand mehr – dort ist er nur noch eine
     Wartezeit, in der ein fertiges Heft ungesichert liegen bleibt.

     Zwei Faelle, und beide muessen hier durch:

       · noch nicht gespeichert  -> saveNow() schreibt die Datei UND
         laedt sofort hoch (immediateCloud)
       · schon gespeichert, aber der Upload haengt an der Bremse
         -> flushNotebook() nimmt sie fuer dieses eine Heft zurueck

     Der zweite Fall war die Luecke: ui/titlebar.js rief saveNow() nur
     bei ungespeicherten Aenderungen. Lokal gespeichert, aber noch nicht
     oben – genau dazwischen fiel das Heft hindurch.

     Hier und nicht im Heim-Knopf, weil jeder Weg zurueck durch diese
     Funktion laeuft: der Knopf, das Tastenkuerzel, ein entzogenes
     geteiltes Dokument.

     Ohne await: die Ansicht soll nicht auf die Leitung warten. */
  const verlassen = (typeof S !== 'undefined') ? S.activeNbId : null;
  if (verlassen && typeof AutoSave !== 'undefined' && AutoSave) {
    try {
      if (AutoSave.isDirty(verlassen)) {
        AutoSave.saveNow(verlassen).catch(err =>
          console.warn('[Home] Speichern beim Verlassen:', err?.message || err));
      } else if (typeof CloudSync_ !== 'undefined' && CloudSync_?.flushNotebook) {
        CloudSync_.flushNotebook(verlassen);
      }
    } catch (err) {
      console.warn('[Home] Hochladen beim Verlassen:', err?.message || err);
    }
  }
  E('view-home').style.display = 'flex';
  E('view-journal').style.display = 'none';
  E('btn-home').style.display = 'none';
  // Die Knöpfe des Hefts in der Titelleiste gehen mit (css/neuentwurf.css)
  document.body.classList.remove('im-heft');
  ordneKopfknoepfe(false);
  E('app-logo').style.display = '';
  setTitleBar('Inkwells', null);
  /* Reihenfolge: erst aufräumen, dann den Nur-Lese-Modus abschalten.
     Das Aufräumen schreibt noch ausstehende Änderungen weg und braucht
     dafür S.sharedDoc – applyReadOnlyChrome(false, null) setzt es auf null. */
  if (typeof window.closeOpenSharedDoc === 'function') window.closeOpenSharedDoc();
  applyReadOnlyChrome(false, null);
  renderHomeGrid();
  if (typeof window.refreshSharedTab === 'function') window.refreshSharedTab();
  /* Der Sync-Knopf haengt an der Ansicht: ohne Anmeldung steht er nur
     im geoeffneten Heft (ui/syncPanel.js). Ohne diesen Anstoss bliebe
     er, bis der Taktgeber ihn zufaellig auffrischt. */
  if (typeof window.updateSaveStatus === 'function') window.updateSaveStatus();
}

function showJournal(nb) {
  E('view-home').style.display = 'none';
  E('view-journal').style.display = 'flex';
  E('btn-home').style.display = 'flex';
  document.body.classList.add('im-heft');
  ordneKopfknoepfe(true);
  E('app-logo').style.display = 'none';
  setTitleBar(nb.name, nb.color);
  if (typeof window.updateSaveStatus === 'function') window.updateSaveStatus();
}

/**
 * Setzt das Schreibrecht an allen Seiten, die schon auf dem Bildschirm
 * stehen.
 *
 * >>> Warum das nötig ist <<<
 * `contenteditable` wurde bisher nur EINMAL gesetzt, beim Aufbau der
 * Seite (appendPageDOM in app.js). Stufte der Besitzer jemanden während
 * der laufenden Sitzung auf „nur lesen" herab, wurde zwar S.readOnly
 * umgelegt und die Werkzeugleiste abgeblendet – die Textfelder blieben
 * aber beschreibbar. Die Oberfläche sah gesperrt aus, getippt werden
 * konnte trotzdem, und beim nächsten Heraufstufen wäre das Getippte
 * über syncStructure sogar noch bei allen anderen gelandet.
 *
 * @param {boolean} readOnly
 */
function applyEditableToPages(readOnly) {
  const wrap = E('pages-wrap');
  if (!wrap) return;

  const felder = wrap.querySelectorAll('.j-text');
  felder.forEach((textDiv, index) => {
    textDiv.contentEditable = readOnly ? 'false' : 'true';
    textDiv.spellcheck = !readOnly;
    // Der Hinweis „Tippe hier…" steht nur auf der ersten Seite
    textDiv.dataset.ph = (index === 0 && !readOnly) ? 'Tippe hier…' : '';
  });

  /* Wer gerade in einem Feld stand, das eben gesperrt wurde, schreibt
     sonst munter weiter – der Fokus bleibt beim Umschalten stehen. */
  if (readOnly) {
    const aktiv = document.activeElement;
    if (aktiv?.classList?.contains('j-text')) aktiv.blur();

    /* Und was gerade AUSGEWAEHLT dalag, wird abgewaehlt. An der Auswahl
       haengt die Leiste – drehen, verdoppeln, loeschen –, und die
       bliebe sonst offen stehen, obwohl ab jetzt nichts mehr geht.
       Neu anfassen laesst sich ohnehin nichts (canvas/objects.js,
       nurLesen), aber eine Leiste, die nur noch Fehlermeldungen gibt,
       ist schlechter als keine. */
    if (typeof window.deselectObject === 'function') window.deselectObject();
    if (typeof window.deselectStroke === 'function') window.deselectStroke();
    /* Die Leiste an der Tabelle ebenso. Sie hängt an der Schreibmarke,
       und die bewegt sich beim Herabstufen nicht — ohne diesen Griff
       bliebe sie über der Tabelle stehen (core/tables.js). */
    if (typeof window.versteckeTableBar === 'function') window.versteckeTableBar();
  }
}

/**
 * Schaltet die Oberfläche zwischen „ganz normal" und „nur lesen" um.
 * Der Streifen über dem Editor sagt, von wem das Dokument kommt; die
 * Werkzeugleiste wird über die Klasse am <body> abgeblendet (layout.css).
 *
 * @param {boolean} readOnly
 * @param {object|null} sharedDoc { role, ownerName, ownerEmail, title }
 */
function applyReadOnlyChrome(readOnly, sharedDoc) {
  S.readOnly = !!readOnly;
  S.sharedDoc = sharedDoc || null;
  // Lesen geht nur mit dem Zeiger – ein Zeichenwerkzeug täte hier gar nichts
  if (readOnly && S.mode !== 'cursor' && typeof switchMode === 'function') switchMode('cursor');

  document.body.classList.toggle('read-only', !!readOnly);
  applyEditableToPages(!!readOnly);

  const bar = E('shared-bar');
  if (!bar) return;

  if (!sharedDoc) {
    bar.style.display = 'none';
    document.body.classList.remove('geteilt-leiste-da');
    return;
  }

  /* Fehlt der Kontakt zum Besitzer, steht das Recht weiter auf
     „bearbeiten", ausgeübt wird es gerade nicht. Der Streifen muss den
     ruhenden Zustand zeigen, sonst steht dort „bearbeiten", während
     nichts geht (Erklärung in ui/sharedDocs.js). */
  const canEdit = sharedDoc.role === 'edit' && !sharedDoc.ownerAway;
  stelleGeteiltLeiste();

  const roleEl = E('shared-bar-role');
  if (roleEl) {
    // Für das Zeichen vor dem Wort (css/neuentwurf.css): Stift oder Auge
    roleEl.classList.toggle('kann-schreiben', !!canEdit);
    /* Kommentieren geht auch ohne Besitzer (ui/kommentarPost.js). Wer
       bearbeiten darf, kommentiert in der Zeit nur noch; wer ohnehin nur
       kommentiert, merkt von seiner Abwesenheit nichts. */
    roleEl.classList.toggle('kann-kommentieren', !canEdit
      && (sharedDoc.role === 'comment' || sharedDoc.role === 'edit'));
    if (sharedDoc.role === 'comment') {
      roleEl.textContent = t('roleComment') || 'Kommentieren';
    } else if (sharedDoc.ownerAway) {
      roleEl.textContent = sharedDoc.role === 'edit'
        ? (t('roleOwnerOfflineComment') || t('roleOwnerOffline'))
        : (t('roleOwnerOffline') || t('roleView'));
    } else {
      roleEl.textContent = canEdit ? t('roleEdit') : t('roleView');
    }
  }

  /* Beim Besitzer steht dort nicht „freigegeben von …" – er ist es ja
     selbst. Stattdessen der Hinweis, dass das Heft gerade live geteilt
     ist. */
  const textEl = E('shared-bar-text');
  if (textEl) {
    if (sharedDoc.isOwner) {
      textEl.textContent = t('sharedOwnerLine') || 'Live geteilt';
    } else {
      const who = sharedDoc.ownerName || sharedDoc.ownerEmail || '?';
      textEl.textContent = (t('sharedByLine') || 'Freigegeben von {name}').replace('{name}', who);
    }
  }

}

/* ══════════════════════════════════════════════════════════════════════
   WANN DIE LEISTE ÜBER DEM HEFT STEHT

   >>> Gewünscht: „die Leiste oben nur, wenn ich in einem Heft bin, das
   jemand anders freigegeben hat – bei eigenen Heften nur, wenn gerade
   jemand anders darin ist. Allein im eigenen Heft: nichts“ <<<
   Beim Besitzer stand sie, sobald das Heft live geteilt war, auch wenn
   niemand sonst da war – ein Streifen, der nur „Live geteilt“ sagte.
   Ob jemand da ist, weiss ui/collab.js (renderPresenceBar); es setzt
   .collab-andere-da an <body> und ruft dies hier.
   ══════════════════════════════════════════════════════════════════════ */
function stelleGeteiltLeiste() {
  const bar = E('shared-bar');
  if (!bar) return;
  const doc = S.sharedDoc;
  const zeigen = !!doc && (!doc.isOwner || document.body.classList.contains('collab-andere-da'));
  bar.style.display = zeigen ? 'flex' : 'none';
  document.body.classList.toggle('geteilt-leiste-da', zeigen);
}
window.stelleGeteiltLeiste = stelleGeteiltLeiste;

/* ══════════════════════════════════════════════════════════════════════
   ESCAPE SCHLIESST, WAS OBEN LIEGT

   Die meisten Fenster und Aufklapper kannten die Taste gar nicht. Statt in
   jedem einzelnen einen Hörer zu pflegen, drückt dieser hier den Knopf, den
   der Nutzer auch nehmen würde. So läuft dieselbe Arbeit wie beim Klick,
   etwa das Zurücknehmen der Sprache in den Einstellungen.

   Wer selbst auf Escape hört, steht in FENSTER_MIT_EIGENER_TASTE. Ist so ein
   Fenster offen, hält sich dieser Hörer heraus: sonst ginge das Fenster
   dahinter gleich mit zu.
   ══════════════════════════════════════════════════════════════════════ */
const FENSTER_MIT_EIGENER_TASTE = ['ov-confirm', 'ov-alert', 'ov-ms-hint', 'ov-txt', 'ov-nb',
  'ov-page-transfer', 'ov-insert-choice', 'ov-pdf-mode', 'ov-link'];

const ESC_KNOPF = {
  'ov-sec-edit': 'sec-edit-cancel', 'ov-sec-mgr': 'sec-mgr-close', 'ov-nachricht': 'nachricht-ok',
  'ov-postfach': 'postfach-zu', 'ov-melden': 'melden-abbruch', 'ov-meldungen': 'meldungen-zu',
  'ov-pg-bg': 'pg-bg-cancel', 'ov-trash': 'trash-close', 'ov-sync': 'sync-close',
  'ov-versions': 'versions-close', 'ov-conflict': 'conflict-close', 'ov-settings': 'settings-close',
  'ov-ersthinweis': 'hinweis-ok', 'ov-account': 'account-close', 'ov-share': 'share-close',
  'ov-export': 'export-close', 'ov-signed-out': 'signed-out-close', 'ov-handschrift': 'hs-zu', 'ov-hs-text': 'hs-text-zu'
};

const AUFKLAPPER = ['ctx-menu', 'pg-ctx-menu', 'shared-ctx-menu', 'style-pop', 'list-style-pop',
  'txt-color-dropdown', 'custom-color-pop', 'eraser-fold-pop', 'pen-fold-pop', 'fmt-char-fold-pop',
  'insert-pop', 'insert-all-pop', 'shape-pop', 'chat-msg-menu'];

const istOffen = (el) => !!el && el.style.display !== 'none' && getComputedStyle(el).display !== 'none';

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (FENSTER_MIT_EIGENER_TASTE.some(id => istOffen(E(id)))) return;

  /* Erst die Aufklapper: sie liegen über den Fenstern. Sie gehen zu, wenn
     daneben gedrückt wird – genau das geschieht hier. */
  if (AUFKLAPPER.some(id => istOffen(E(id)))) {
    e.preventDefault();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    return;
  }

  /* preventDefault auch ohne eigenen Knopf: sonst schlösse das <dialog>
     sich selbst – ohne die Arbeit, die sein Knopf tut. */
  const oben = obersterFenster();
  if (!oben) return;
  e.preventDefault();
  // Der Umzug hat keinen Abbrechen-Knopf: er geht durch den Klick daneben zu
  if (oben.id === 'ov-migration') oben.click();
  else E(ESC_KNOPF[oben.id])?.click();
});

/* Fenster mit eigener Taste (oben) machen Escape selbst, sie räumen dabei
   auf (Versprechen einlösen, Felder leeren). Dass das <dialog> daneben
   von sich aus zugeht, verhindert dieser Hörer – auch dort, wo ein Fenster
   Escape gerade für etwas anderes braucht. */
document.addEventListener('cancel', e => {
  if (e.target.matches?.('dialog.overlay')) e.preventDefault();
}, true);

/* Geht ein Fenster zu, rückt heraus, was obenauf() hineingeholt hatte –
   eine Meldung bliebe sonst mit dem Fenster unsichtbar. */
document.addEventListener('close', e => {
  if (!e.target.matches?.('dialog.overlay')) return;
  for (const kind of [...e.target.children]) if (kind._heim) obenauf(kind);
}, true);
