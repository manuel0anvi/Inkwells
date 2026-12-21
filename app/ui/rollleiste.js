'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DIE ROLLLEISTE DER BLATTSPALTE

   >>> Gemeldet: „wenn ich mit dem Stift schreibe und mit der Hand aus
   Versehen an die Scrollleiste komme, rollt es weg von der Stelle, an
   der ich gerade schreibe" <<<

   Die Handballensperre (core/state.js, app.js) hilft dort nicht, und
   das liegt nicht an ihr: eine Beruehrung, die auf dem Rollbalken des
   Browsers landet, bekommt die Seite ueberhaupt nicht zu sehen. Chromium
   leitet sie am Seitenskript vorbei direkt an den Balken
   (PointerEventManager, HandleScrollbarTouchDrag) – kein touchstart,
   kein pointerdown, nichts, woran sich ein preventDefault haengen liesse.

   Deshalb ist der Balken des Browsers aus (css/layout.css) und dieser
   hier an seiner Stelle. Er sieht aus wie vorher, rollt wie vorher –
   aber er fragt, WER ihn anfasst: eine Beruehrung, waehrend der Stift auf
   oder ueber dem Bildschirm ist, ist die Hand und bewegt nichts.

   Und wie in app.js (DIE HAND, DIE VOR DEM STIFT DA WAR): setzt die Hand
   zuerst auf und meldet sich der Stift erst danach, kommt die Ansicht
   dorthin zurueck, wo sie beim Aufsetzen war.

   Zwei Leisten, eine Rechnung: senkrecht immer, waagerecht nur, wenn die
   Seite breiter ist als die Spalte (core/zoom.js schaltet overflow-x).

   >>> Dieselbe Leiste in der Unterlage <<<
   Gemeldet: „bei der PDF-Leiste ist die Scrollbar nicht die gleiche wie
   beim Heft". Dort stand noch der Balken des Browsers – anders im
   Aussehen und blind für die Hand, genau wie oben beschrieben. Deshalb
   ist das Bauen hier eine Funktion (rollleisteAnbringen), und die
   Unterlage (ui/griffbereit.js) holt sich dieselbe.
   ══════════════════════════════════════════════════════════════════════ */

const MIN_GRIFF = 32;   // kleiner wird der Griff nicht, sonst trifft ihn keiner

/**
 * Eine senkrechte und eine waagerechte Leiste an einen Rollbereich hängen.
 *
 * @param {HTMLElement} sc       der Rollbereich – sein eigener Balken muss
 *                               per CSS aus sein (scrollbar-width: none)
 * @param {object} [wie]
 * @param {function} [wie.querErlaubt] ob waagerecht überhaupt gerollt
 *                               werden darf; ohne sie genügt Überbreite
 * @param {HTMLElement[]} [wie.beobachte] was sonst noch die Rollmasse
 *                               ändert und deshalb mitgemessen wird
 * @returns {function} stellt beide Leisten neu
 */
function rollleisteAnbringen(sc, wie) {
  const spalte = sc && sc.parentElement;
  if (!sc || !spalte) return () => {};
  const querErlaubt = (wie && wie.querErlaubt) || (() => true);

  /** Die Hand liegt auf – der Stift ist da oder war es gerade eben. */
  function istHand(e) {
    if (e.pointerType !== 'touch') return false;
    return (typeof stiftInDerNaehe === 'function' && stiftInDerNaehe())
      || (typeof penIsActive === 'function' && penIsActive());
  }

  function baue(senkrecht) {
    const A = senkrecht
      ? { pos: 'scrollTop', gesamt: 'scrollHeight', sicht: 'clientHeight', maus: 'clientY', seite: 'top', groesse: 'height' }
      : { pos: 'scrollLeft', gesamt: 'scrollWidth', sicht: 'clientWidth', maus: 'clientX', seite: 'left', groesse: 'width' };

    const leiste = document.createElement('div');
    leiste.className = 'rollleiste ' + (senkrecht ? 'senkrecht' : 'waagerecht');
    leiste.setAttribute('aria-hidden', 'true');
    const griff = document.createElement('div');
    griff.className = 'rollleiste-griff';
    leiste.appendChild(griff);
    spalte.appendChild(leiste);

    let griffLaenge = 0, bahn = 0;

    /** Lage und Grösse an Spalte und Rollstand anpassen. */
    function stelle() {
      const gesamt = sc[A.gesamt], sicht = sc[A.sicht];
      const noetig = gesamt > sicht + 1 && (senkrecht || querErlaubt());
      leiste.style.display = noetig ? '' : 'none';
      if (!noetig) return;

      // Die Leiste deckt genau den Rand der Blattspalte, nicht der ganzen Spalte
      if (senkrecht) {
        /* Im Heft rollt das Blatt unter die gläserne Titelleiste
           (css/neuentwurf.css, „Milchglas“). Dort liegt die Leiste mit
           ihrem Fenstergriff darüber, ein Griff wäre nicht zu fassen – die
           Bahn beginnt deshalb darunter. scroll-padding-top nennt genau
           diese verdeckte Höhe. */
        const verdeckt = parseFloat(getComputedStyle(sc).scrollPaddingTop) || 0;
        leiste.style.top = (sc.offsetTop + verdeckt) + 'px';
        leiste.style.height = (sc.clientHeight - verdeckt) + 'px';
      } else {
        leiste.style.left = sc.offsetLeft + 'px';
        leiste.style.width = sc.clientWidth + 'px';
        leiste.style.top = (sc.offsetTop + sc.clientHeight - leiste.offsetHeight) + 'px';
      }
      bahn = senkrecht ? sc.clientHeight : sc.clientWidth;
      griffLaenge = Math.max(MIN_GRIFF, Math.round(bahn * sicht / gesamt));
      const weg = Math.max(1, gesamt - sicht);
      const lage = (bahn - griffLaenge) * Math.min(1, Math.max(0, sc[A.pos] / weg));
      griff.style[A.groesse] = griffLaenge + 'px';
      griff.style.transform = senkrecht ? `translateY(${lage}px)` : `translateX(${lage}px)`;
    }

    /* ── Ziehen ────────────────────────────────────────────────────── */
    let zug = null;   // { id, typ, von, start, anfang }

    leiste.addEventListener('pointerdown', e => {
      // Die Hand beim Schreiben: nichts rollen, nichts weiterreichen
      if (istHand(e)) { e.preventDefault(); e.stopPropagation(); return; }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      /* >>> Daneben gedrückt: nichts <<<
         Gewünscht: „wenn man irgendwo auf die Scrollleiste klickt, soll es
         nicht dorthin springen, nur wenn man den Griff drückt und zieht".
         Früher ging es mit der Maus eine Bildschirmseite weiter, mit Finger
         und Stift sprang der Griff an die Stelle – beides verlor die Stelle,
         an der man gerade war. Der Druck bleibt trotzdem hier (oben
         preventDefault), sonst landete er auf dem Blatt darunter.

         Längs der Leiste zählt für Finger und Stift ein Rand um den Griff
         mit: er ist nur 6 px breit, aber quer dazu gehört die ganze Leiste
         ihm – getroffen wird also nur die Länge, und die verfehlt ein
         Finger leicht. */
      const g = griff.getBoundingClientRect();
      const rand = e.pointerType === 'mouse' ? 0 : 10;
      const p = e[A.maus];
      if (p < g[A.seite] - rand || p > g[A.seite] + g[A.groesse] + rand) return;

      const anfang = { oben: sc.scrollTop, links: sc.scrollLeft };

      zug = { id: e.pointerId, typ: e.pointerType, von: e[A.maus], start: sc[A.pos], anfang };
      try { leiste.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
      leiste.classList.add('zieht');
    });

    leiste.addEventListener('pointermove', e => {
      if (!zug || e.pointerId !== zug.id) return;
      const gesamt = sc[A.gesamt], sicht = sc[A.sicht];
      const proPixel = (gesamt - sicht) / Math.max(1, bahn - griffLaenge);
      sc[A.pos] = zug.start + (e[A.maus] - zug.von) * proPixel;
    });

    function zugEnde(e) {
      if (!zug || (e && e.pointerId !== zug.id)) return;
      try { leiste.releasePointerCapture(zug.id); } catch (err) { /* egal */ }
      zug = null;
      leiste.classList.remove('zieht');
    }
    leiste.addEventListener('pointerup', zugEnde);
    leiste.addEventListener('pointercancel', zugEnde);

    /* Die Hand war zuerst da, jetzt meldet sich der Stift: dann war der
       Zug keiner. Zurueck an den Anfang, und der Rest zaehlt nicht. */
    document.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'pen' || !zug || zug.typ !== 'touch') return;
      sc.scrollTop = zug.anfang.oben;
      sc.scrollLeft = zug.anfang.links;
      zugEnde();
    }, { capture: true, passive: true });

    return stelle;
  }

  const stellen = [baue(true), baue(false)];

  let geplant = 0;
  function planeStellen() {
    if (geplant) return;
    geplant = requestAnimationFrame(() => {
      geplant = 0;
      for (const s of stellen) s();
    });
  }

  sc.addEventListener('scroll', planeStellen, { passive: true });
  window.addEventListener('resize', planeStellen, { passive: true });
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(planeStellen);
    ro.observe(sc);
    for (const el of (wie && wie.beobachte) || []) ro.observe(el);
  }
  planeStellen();
  return planeStellen;
}

(function () {
  const sc = E('pg-scroll');
  if (!sc) return;
  const pw = E('pages-wrap');
  const stelle = rollleisteAnbringen(sc, {
    querErlaubt: () => sc.style.overflowX === 'auto',
    beobachte: pw ? [pw] : []
  });

  window.addEventListener('inkwells:zoom', stelle);
  /* Die Rollhoehe haengt am unteren Rand von #pages-wrap (core/zoom.js,
     passeRollhoeheAn) und an overflow-x der Spalte. Beides steht im
     style-Attribut, und das meldet kein ResizeObserver. */
  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(stelle);
    mo.observe(sc, { attributes: true, attributeFilter: ['style'] });
    if (pw) mo.observe(pw, { attributes: true, attributeFilter: ['style'], childList: true });
  }

  window.stelleRollleiste = stelle;
})();
