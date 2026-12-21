'use strict';

/* ══════════════════════════════════════════════════════════════════════
   EINE SUCHE FÜR ALLES — Hefte, Seiten und Befehle

   Wie im Neuentwurf: Strg+K (oder die Lupe in der Übersicht) öffnet oben
   in der Mitte ein Feld, und darunter steht, was passt – ein Heft, eine
   Seite mit dem gesuchten Wort, oder ein Befehl wie „Neues Heft“ oder
   „Radierer“. Pfeiltasten und Enter genügen, die Maus braucht es nicht.

   >>> Warum die Befehle aus den Tastenkürzeln kommen <<<
   Jede Handlung, die ein Kürzel hat, steht schon in core/shortcuts.js und
   wird in ui/shortcuts.js ausgeführt. Hier wird sie über denselben Weg
   aufgerufen (window.fuehreKuerzelAus) – eine zweite Liste liefe der
   ersten bald davon. Neben dem Befehl steht das Kürzel, so lernt man es
   nebenbei.

   >>> Warum die Volltextsuche hier mitläuft <<<
   Die Übersicht hatte ein eigenes Suchfeld, das die Hefte zudeckte, und
   die Navigation ein zweites. Zwei Suchen nebeneinander hiessen: zweimal
   überlegen, welche die richtige ist. Die Treffer kommen aus ui/search.js
   (window.HeftSuche). Im Heft geht dasselbe Fenster auf, zuerst nur über
   dieses Heft – enger auf Abschnitt oder Seite, weiter auf alle Hefte.

   Auch die Einstellungen stehen darin: wer „Stiftdruck“ tippt, landet
   im richtigen Reiter, und die Zeile leuchtet kurz auf.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  let lage = null;          // die offene Überlagerung, sonst null
  let auswahl = 0;
  let sichtbar = [];
  let zuvorFokus = null;
  let suchUhr = null;
  let handschriftGeholt = false;
  let filter = 'alle';      // im Heft: 'heft' | 'abschnitt' | 'seite' | 'alle'

  const inHeft = () => {
    const v = E('view-journal');
    return !!v && v.style.display !== 'none';
  };

  /* Klein, ohne Akzente: „uebung“ soll „Übungen“ nicht finden müssen,
     aber „ubung“ soll es. */
  const glatt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function kuerzelText(id) {
    if (!window.Shortcuts || typeof Shortcuts.get !== 'function') return '';
    const combo = Shortcuts.get(id);
    if (!combo) return '';
    return Shortcuts.comboToKeys(combo, { ctrl: t('scKeyCtrl') || 'Strg', alt: 'Alt', shift: 'Shift' }).join('+');
  }

  const klick = id => () => E(id)?.click();
  const kuerzel = id => () => window.fuehreKuerzelAus?.(id);

  /* wo: 'home' | 'heft' | 'immer'. sc: die Kennung des Tastenkürzels,
     wenn es eines gibt – dann steht es daneben. */
  function befehle() {
    const liste = [
      { wo: 'home', name: t('newNotebook'), tu: klick('btn-new-nb'), sc: 'newNotebook' },
      { wo: 'home', name: t('openDocument'), tu: klick('btn-open-doc') },
      { wo: 'home', name: t('trash'), tu: klick('btn-trash') },

      { wo: 'heft', name: t('scHome'), tu: kuerzel('home'), sc: 'home' },
      { wo: 'heft', name: t('pagesButton'), tu: klick('btn-panel-toggle') },
      { wo: 'heft', name: t('shareTitle'), tu: klick('btn-doc-share') },
      { wo: 'heft', name: t('exportNotebook'), tu: klick('btn-doc-export') },
      { wo: 'heft', name: t('griffTitel'), tu: klick('btn-griff') },

      { wo: 'immer', name: t('scSave'), tu: kuerzel('save'), sc: 'save' },
      { wo: 'immer', name: t('settings'), tu: klick('btn-settings') },
      { wo: 'immer', name: t('hilfeTitel'), tu: klick('btn-hilfe') },
      { wo: 'immer', name: t('shortcuts'), tu: kuerzel('help'), sc: 'help' },
      { wo: 'immer', name: t('account'), tu: klick('btn-profile') },
      { wo: 'immer', name: t('befehlThema'), tu: () => window.wechsleThema?.() }
    ];

    // Alles, was im Heft ein Kürzel hat: Werkzeuge, Zoom, Blättern …
    const schonDa = new Set(liste.map(b => b.sc).filter(Boolean));
    for (const a of (window.Shortcuts?.ACTIONS || [])) {
      if (a.scope !== 'journal' || schonDa.has(a.id)) continue;
      liste.push({ wo: 'heft', name: t(a.labelKey), tu: kuerzel(a.id), sc: a.id });
    }

    const hier = inHeft() ? 'heft' : 'home';
    // Web-App: ohne Konto und Unterlagen (web/web.css blendet ihre Knöpfe aus)
    const fehlt = window.api?.platform === 'web' ? new Set([t('account'), t('shareTitle'), t('griffTitel')]) : new Set();
    return liste
      .filter(b => !fehlt.has(b.name))
      .filter(b => b.wo === 'immer' || b.wo === hier)
      .map(b => ({
        art: 'befehl',
        titel: b.name,
        neben: [t('befehlArtBefehl'), b.sc ? kuerzelText(b.sc) : ''].filter(Boolean).join(' · '),
        tu: b.tu
      }));
  }

  function hefte() {
    const eigene = typeof ownNotebooks === 'function' ? ownNotebooks() : (S.notebooks || []);
    const zeit = nb => Date.parse(nb.updatedAt || '') || 0;
    return eigene.slice().sort((a, b) => zeit(b) - zeit(a)).map(nb => ({
      art: 'heft',
      id: nb.id,
      titel: nb.name || '',
      farbe: nb.color || '',
      neben: t('befehlArtHeft'),
      tu: () => (window.oeffneHeftMitZoom ? oeffneHeftMitZoom(nb.id) : openNotebook(nb.id))
    }));
  }

  /* Jede Zeile der Einstellungen, aus dem Fenster selbst gelesen – eine
     zweite Liste liefe der ersten bald davon */
  function einstellungen() {
    const art = t('befehlArtEinstellung');
    return [...document.querySelectorAll('#ov-settings .settings-body > .settings-group > .settings-label')].map(l => {
      const fach = l.closest('.settings-body').id.replace('settings-panel-', '');
      const reiter = E('settings-tab-' + fach)?.querySelector('span')?.textContent.trim() || '';
      return {
        art: 'einstellung',
        titel: l.textContent.trim(),
        neben: reiter ? art + ' · ' + reiter : art,
        tu: () => zeigeEinstellung(fach, l.parentElement)
      };
    });
  }

  function zeigeEinstellung(fach, zeile) {
    E('btn-settings')?.click();
    window.showSettingsPanel?.(fach);
    zeile.scrollIntoView({ block: 'center' });
    zeile.classList.remove('befehl-ziel');
    void zeile.offsetWidth;   // sonst startet das Aufleuchten beim zweiten Mal nicht neu
    zeile.classList.add('befehl-ziel');
    zeile.addEventListener('animationend', () => zeile.classList.remove('befehl-ziel'), { once: true });
  }

  /* Was der Filter im Heft durchlässt: Seite ⊂ Abschnitt ⊂ Heft. „Heft“
     braucht hier nichts mehr – die Suche lief schon nur über dieses Heft. */
  function imFilter(h) {
    if (filter === 'alle' || filter === 'heft') return true;
    if (filter === 'seite') return h.kind === 'page' && String(h.page.id) === String(S.activePgId);
    const sec = findSecForPage(S.activePgId, getNb());
    return !!sec && !!h.sec && String(h.sec.id) === String(sec.id);
  }

  /* Seiten und Abschnitte mit dem Wort darin, aus ui/search.js */
  function inhalt(frage) {
    const suche = window.HeftSuche;
    if (!suche || frage.trim().length < 2) return [];
    const erg = suche.suche(frage, filter === 'alle' ? null : S.activeNbId);
    if (!erg) return [];
    const out = [];
    for (const h of erg.hits) {
      if (!imFilter(h)) continue;
      if (h.kind === 'section') {
        out.push({ art: 'inhalt', titel: h.label, neben: t('befehlArtAbschnitt') + ' · ' + (h.nb.name || ''),
          tu: () => suche.oeffneTreffer(h) });
      } else if (h.kind === 'page') {
        out.push({ art: 'inhalt', titel: (h.snippet || '').trim() || (h.nb.name || ''),
          neben: (t('befehlArtSeite') || 'Seite {n}').replace('{n}', h.pageNo || '?') + ' · ' + (h.nb.name || ''),
          tu: () => suche.oeffneTreffer(h) });
      } else if (h.kind === 'sharedDoc') {
        out.push({ art: 'inhalt', titel: h.label, neben: t('befehlArtGeteilt') + (h.sharedBy ? ' · ' + h.sharedBy : ''),
          tu: () => suche.oeffneTreffer(h) });
      }
      if (out.length >= 30) break;
    }
    return out;
  }

  function zeichne() {
    if (!lage) return;
    const feld = lage.querySelector('.befehl-feld');
    const liste = lage.querySelector('.befehl-liste');
    const frage = glatt(feld.value.trim());

    // Gefiltert sucht man IN diesem Heft – andere Hefte gehören nicht dazu
    let hf = filter === 'alle' ? hefte() : [], bf = befehle(), ef = [];
    if (frage) {
      const passt = e => glatt(e.titel).includes(frage);
      hf = hf.filter(passt);
      bf = bf.filter(passt);
      ef = einstellungen().filter(passt);
    } else {
      // Leer: die letzten Hefte und was hier am häufigsten gebraucht wird
      hf = hf.slice(0, 5);
    }
    sichtbar = [...hf, ...bf, ...ef, ...(frage ? inhalt(feld.value) : [])];
    auswahl = Math.max(0, Math.min(auswahl, sichtbar.length - 1));

    liste.textContent = '';
    if (!sichtbar.length) {
      const leer = document.createElement('div');
      leer.className = 'befehl-leer';
      leer.textContent = t('befehlNichts');
      liste.appendChild(leer);
      return;
    }
    sichtbar.forEach((e, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'befehl-zeile' + (i === auswahl ? ' an' : '');
      b.dataset.n = String(i);
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(i === auswahl));
      // Alles als Text: Namen und Seiteninhalt stammen aus Heftdateien
      if (e.art === 'heft') {
        const punkt = document.createElement('span');
        punkt.className = 'befehl-punkt';
        punkt.style.background = e.farbe;
        b.appendChild(punkt);
      }
      const titel = document.createElement('span');
      titel.className = 'befehl-titel';
      titel.textContent = e.titel;
      const neben = document.createElement('small');
      neben.textContent = e.neben;
      b.append(titel, neben);
      liste.appendChild(b);
    });
    liste.querySelector('.an')?.scrollIntoView({ block: 'nearest' });
  }

  function markiere(i) {
    if (!lage || i === auswahl) return;
    auswahl = i;
    lage.querySelectorAll('.befehl-zeile').forEach((z, n) => {
      z.classList.toggle('an', n === auswahl);
      z.setAttribute('aria-selected', String(n === auswahl));
    });
    lage.querySelector('.befehl-zeile.an')?.scrollIntoView({ block: 'nearest' });
  }

  function fuehreAus(i) {
    const e = sichtbar[i];
    if (!e) return;
    schliesse(false);
    try { e.tu(); } catch (err) { console.error('[Befehle] fehlgeschlagen:', err); }
  }

  /* ── Aus der Lupe heraus ──────────────────────────────────────────
     Wer auf die Lupe klickt, sieht das Fenster aus ihr aufgehen: es
     beginnt als kleiner Kreis genau über der Lupe und wächst an seinen
     Platz. Beim Abbrechen läuft es denselben Weg zurück. So bleibt
     sichtbar, woher die Suche kommt und wohin sie wieder verschwindet.
     Feld und Liste erscheinen erst, wenn das Fenster fast offen ist.

     >>> Warum nur Lage, Größe und Deckkraft <<<
     Die erste Fassung rundete dabei auch die Ecken um und blendete beim
     Schliessen die Hintergrundfarbe aus – beides zeichnet der Browser in
     jedem Bild neu, und das ruckelte. transform und opacity rechnet die
     Grafikkarte, ohne neu zu zeichnen. Deshalb wächst das Fenster auch
     gleichmässig (ein Maßstab für beide Richtungen): ungleich gestaucht
     sähe es nur im ersten Augenblick wie ein Kreis aus. */
  const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let herkunft = null;

  function lupenWeg(dlg, quelle, zurueck) {
    const a = quelle.getBoundingClientRect(), b = dlg.getBoundingClientRect();
    if (!a.width || !b.width) return null;
    const mass = Math.max(a.width / b.width, a.height / b.height, 0.06);
    const klein = {
      transform: 'translate(' + ((a.left + a.width / 2) - (b.left + b.width / 2)) + 'px,'
        + ((a.top + a.height / 2) - (b.top + b.height / 2)) + 'px) scale(' + mass + ')',
      opacity: 0
    };
    const gross = { transform: 'translate(0px, 0px) scale(1)', opacity: 1 };
    /* Zurück: weich an- und auslaufen statt bis zum Schluss zu beschleunigen
       (das endete wie abgeschnitten), und schon auf dem Weg unsichtbar
       werden – ganz klein über der Lupe sieht man es ohnehin nicht mehr. */
    const bahn = zurueck
      ? [gross, { opacity: 1, offset: 0.2 }, { opacity: 0, offset: 0.85 }, klein]
      : [klein, { opacity: 1, offset: 0.3 }, gross];
    dlg.style.willChange = 'transform, opacity';
    const lauf = dlg.animate(bahn, zurueck
      ? { duration: 260, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }
      : { duration: 340, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    const frei = () => { dlg.style.willChange = ''; };
    lauf.finished.then(frei, frei);
    return lauf;
  }

  function schliesse(fokusZurueck = true) {
    if (!lage) return;
    clearTimeout(suchUhr);
    const weg = lage, quelle = herkunft;
    lage = null;
    herkunft = null;
    const fertig = () => { weg.remove(); quelle?.classList.remove('befehl-quelle'); };

    // Nur beim Abbrechen zurück in die Lupe – ein gewählter Befehl soll sofort wirken
    const dlg = weg.querySelector('.befehl-dlg');
    const bahn = fokusZurueck && quelle && document.contains(quelle) && !ruhig()
      ? lupenWeg(dlg, quelle, true) : null;
    if (bahn) {
      weg.style.pointerEvents = 'none';
      for (const teil of weg.querySelectorAll('.befehl-feld, .befehl-filter, .befehl-liste')) {
        teil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-out', fill: 'forwards' });
      }
      weg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
      bahn.finished.then(fertig, fertig);
    } else {
      fertig();
    }

    if (fokusZurueck && zuvorFokus && document.contains(zuvorFokus)) {
      try { zuvorFokus.focus({ preventScroll: true }); } catch (e) { /* egal */ }
    }
    zuvorFokus = null;
  }

  function filterLeiste(feld) {
    const leiste = document.createElement('div');
    leiste.className = 'befehl-filter';
    const wahl = [['heft', t('befehlNurHeft')]];
    if (findSecForPage(S.activePgId, getNb())) wahl.push(['abschnitt', t('befehlNurAbschnitt')]);
    if (S.activePgId) wahl.push(['seite', t('befehlNurSeite')]);
    const zeige = () => {
      for (const k of leiste.children) {
        const an = k.dataset.filter === filter;
        k.classList.toggle('an', an);
        k.setAttribute('aria-pressed', String(an));
      }
    };
    for (const [wert, name] of wahl) {
      const k = document.createElement('button');
      k.type = 'button';
      k.className = 'befehl-chip';
      k.dataset.filter = wert;
      k.textContent = name;
      // Der Fokus bleibt im Feld: weitertippen soll ohne Klick gehen
      k.addEventListener('mousedown', e => e.preventDefault());
      k.addEventListener('click', () => {
        filter = filter === wert ? 'alle' : wert;
        auswahl = 0;
        zeige();
        zeichne();
      });
      leiste.appendChild(k);
    }
    zeige();
    return leiste;
  }

  function oeffne(quelle) {
    if (lage) { lage.querySelector('.befehl-feld').focus(); return; }
    zuvorFokus = document.activeElement;
    auswahl = 0;
    handschriftGeholt = false;

    lage = document.createElement('div');
    lage.className = 'befehl-lage';
    const dlg = document.createElement('div');
    dlg.className = 'befehl-dlg';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', t('befehlFeld'));
    const feld = document.createElement('input');
    feld.className = 'befehl-feld';
    feld.type = 'text';
    feld.placeholder = t('befehlFeld');
    feld.setAttribute('aria-label', t('befehlFeld'));
    feld.autocomplete = 'off';
    feld.spellcheck = false;
    const liste = document.createElement('div');
    liste.className = 'befehl-liste';
    liste.setAttribute('role', 'listbox');
    filter = inHeft() ? 'heft' : 'alle';
    dlg.append(feld);
    if (inHeft()) dlg.append(filterLeiste(feld));
    dlg.append(liste);
    lage.appendChild(dlg);
    document.body.appendChild(lage);

    lage.addEventListener('mousedown', e => { if (e.target === lage) schliesse(); });
    liste.addEventListener('click', e => {
      const z = e.target.closest('[data-n]');
      if (z) fuehreAus(Number(z.dataset.n));
    });
    liste.addEventListener('mousemove', e => {
      const z = e.target.closest('[data-n]');
      if (z) markiere(Number(z.dataset.n));
    });
    // Die Volltextsuche ist nicht umsonst: erst rechnen, wenn das Tippen kurz ruht
    feld.addEventListener('input', () => {
      auswahl = 0;
      /* Die erkannte Handschrift erst beim ersten Tippen holen, nicht beim
         Öffnen: das Holen fiel sonst genau in die Animation und liess sie
         ruckeln. Ist sie da, wird mit ihr noch einmal gesucht. */
      if (!handschriftGeholt && window.HeftSuche?.holeHandschrift) {
        handschriftGeholt = true;
        Promise.resolve(window.HeftSuche.holeHandschrift()).then(() => { if (lage) zeichne(); }, () => {});
      }
      clearTimeout(suchUhr);
      suchUhr = setTimeout(zeichne, 120);
    });
    feld.addEventListener('keydown', e => {
      /* Nichts davon soll den Kürzel-Verteiler auf document erreichen:
         wer hier „1“ tippt, sucht und wählt nicht den Stift. */
      e.stopPropagation();
      if (e.key === 'ArrowDown') { e.preventDefault(); markiere(Math.min(sichtbar.length - 1, auswahl + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); markiere(Math.max(0, auswahl - 1)); }
      else if (e.key === 'Enter') { e.preventDefault(); clearTimeout(suchUhr); zeichne(); fuehreAus(auswahl); }
      else if (e.key === 'Escape') { e.preventDefault(); schliesse(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); schliesse(); }
    });

    zeichne();
    feld.focus();

    // Erst jetzt hat das Fenster seine Größe – vorher liesse sich nichts ausmessen
    if (quelle && !ruhig() && lupenWeg(dlg, quelle, false)) {
      herkunft = quelle;
      quelle.classList.add('befehl-quelle');
      dlg.style.animation = 'none';
      [...dlg.children].forEach((teil, i) => teil.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 200, delay: 150 + i * 40, easing: 'ease-out', fill: 'backwards' }));
    }
  }

  // Ohne Quelle (Strg+K, Strg+F) gleitet das Fenster nur sanft herein
  window.oeffneBefehle = (quelle = null) => oeffne(quelle);
  window.schliesseBefehle = schliesse;

  /* Die Lupe in der Übersicht öffnet dieselbe Suche, statt selbst zum Feld
     aufzugehen – sonst gäbe es wieder zwei. */
  const lupe = E('home-search');
  lupe?.addEventListener('click', () => oeffne(lupe));
})();
