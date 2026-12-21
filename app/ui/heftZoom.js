'use strict';

/* ══════════════════════════════════════════════════════════════════════
   ÜBERSICHT ⇄ HEFT: DIE KARTE WIRD ZUR SEITE

   Beim Öffnen geht das Heft aus seiner Karte auf (siehe „Das Heft geht
   aus der Karte auf“). Beim Zurück schrumpft die Seite in ihre Karte und
   nimmt deren Farbe an. Beim Zurück schrumpft die Seite in ihre
   Karte und nimmt deren Farbe an.

   >>> Warum der Zoom VOR dem Öffnen läuft <<<
   Die erste Fassung zoomte, während das Heft seine Seiten aufbaute. Das
   hält den Hauptfaden beschäftigt, und vom Zoom kamen nur drei, vier
   Bilder an – es flackerte. Jetzt wächst die Fläche, solange die
   Übersicht noch ruhig dasteht; erst wenn sie die Seite bedeckt, wird
   das Heft geöffnet. Das Öffnen selbst fällt dann unter die Fläche.
   Beim Zurück umgekehrt: die Fläche deckt die Seite, die Übersicht wird
   aufgebaut, und erst zwei Bilder später – wenn alles steht – schrumpft
   sie in die Karte.

   >>> Warum nur von den Karten aus <<<
   openNotebook selbst bleibt unberührt: manche Stellen öffnen ein Heft und
   schlagen gleich danach einen Abschnitt auf (Suchtreffer). Die müssen
   sich darauf verlassen können, dass das Heft sofort offen ist. Der Zoom
   gehört zu den Stellen, an denen man eine Karte anklickt (ui/homeGrid.js,
   ui/befehle.js). Zurück geht es über showHome, das hier umhüllt wird –
   showHome läuft dabei unverändert sofort.

   >>> Warum eine eigene Fläche und keine Animation der Ansichten <<<
   In beiden Ansichten liegen Glasflächen mit backdrop-filter (Dock,
   Ecke unten links). Deren Unschärfe zeichnet Chromium beim Einblenden
   einer Ansicht nicht mit. Die Fläche hier ist ein einfarbiges Rechteck;
   sie wird verschoben und gestreckt (transform) – das rechnet die
   Grafikkarte. Die Farbe läuft als eigene Animation daneben, damit sie
   die Bewegung nicht auf den Hauptfaden zieht.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const AUF_MS = 240;
  const ZU_MS = 240;
  const KURVE = 'cubic-bezier(.3, .7, .2, 1)';
  const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let laeuft = false;
  let letzteSeite = null;   // { rect, b, h, farbe } – wo die Seite zuletzt stand

  const zuSehen = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  };

  function karteVon(nbId) {
    const home = E('view-home');
    if (!home || home.style.display === 'none') return null;
    const alle = Array.from(home.querySelectorAll('[data-nb-id]'))
      .filter(el => el.dataset.nbId === String(nbId) && zuSehen(el));
    return alle.find(el => el.classList.contains('home-continue-cover')) || alle[0] || null;
  }

  function seiteImBlick() {
    const sc = E('pg-scroll');
    if (!sc || !zuSehen(sc)) return null;
    const rahmen = sc.getBoundingClientRect();
    for (const p of sc.querySelectorAll('.j-page')) {
      const r = p.getBoundingClientRect();
      if (!r.width || r.bottom <= rahmen.top + 40 || r.top >= rahmen.bottom) continue;
      const top = Math.max(r.top, rahmen.top), bottom = Math.min(r.bottom, rahmen.bottom);
      return { rect: { left: r.left, top, width: r.width, height: bottom - top }, el: p };
    }
    return null;
  }

  const farbeVon = (el, ersatz) => {
    if (!el) return ersatz;
    const f = getComputedStyle(el).backgroundColor;
    return f && f !== 'rgba(0, 0, 0, 0)' && f !== 'transparent' ? f : ersatz;
  };

  function papier() {
    if (letzteSeite?.farbe) return letzteSeite.farbe;
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:-9px;width:1px;height:1px;background:var(--paper, #fbfbf8)';
    document.body.appendChild(probe);
    const f = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return f;
  }

  function merke(seite) {
    letzteSeite = { rect: seite.rect, b: innerWidth, h: innerHeight, farbe: farbeVon(seite.el, null) };
  }

  /* ── Das Heft geht aus der Karte auf ──────────────────────────────
     Wie eine App auf dem Telefon aus ihrem Zeichen: das Heft ist schon
     offen und zu sehen, aber nur im Umriss der Karte, und dieser Umriss
     wächst über das ganze Fenster. Man sieht dabei das echte Heft – Blatt,
     Dock, Leiste –, nicht eine Fläche, die erst danach ausblendet.

     >>> Was die beiden Fassungen davor falsch machten <<<
     Beide legten eine einfarbige Fläche über alles, öffneten darunter das
     Heft und blendeten die Fläche am Ende aus. Ob nacheinander oder
     gleichzeitig: das Heft kam erst NACH dem Wachsen, mit einem Einblenden.

     >>> Der Ablauf <<<
       1. Die Karte gibt sofort nach (.wird-geoeffnet) – das Öffnen
          dauert 0,2–0,4 s, und so lange soll man sehen, dass der Klick
          ankam. Zwei Bilder warten, damit das zu sehen ist.
       2. openNotebook. Die Übersicht bleibt dabei stehen (.zoom-oeffnet,
          css/neuentwurf.css), das Heft liegt darüber.
       3. Noch im selben Schritt – bevor ein Bild gezeichnet wird – wird
          das ganze Fenster (Heft und Titelleiste) auf die Breite der Karte
          verkleinert und an ihren Platz gelegt; dann wächst es auf seine
          Größe. Darüber liegt eine Fläche in der Farbe der Karte, die beim
          Wachsen schnell ausblendet – so beginnt es als Karte.

     >>> Warum Vergrößern und nicht Beschneiden <<<
     Die erste Fassung dieses Ablaufs beschnitt das Heft mit clip-path.
     Dafür zeichnet Chromium das ganze Heft mit allen Seiten in jedem Bild
     neu – es ruckelte. Vergrößern (transform) rechnet die Grafikkarte
     aus dem schon gezeichneten Bild. Heft, Titelleiste und Kartenfläche
     werden dabei um denselben Punkt – die linke obere Fensterecke – mit
     derselben transform bewegt, damit sie wie EIN Bild wachsen.
     Kein opacity am Heft selbst: die Glasflächen darin (Dock, Vor/Zurück)
     würden flackern. Ausgeblendet wird nur die Kartenfläche darüber. */

  function oeffneHeftMitZoom(id, karte) {
    if (laeuft) return;
    karte = karte && zuSehen(karte) ? karte : karteVon(id);
    if (ruhig() || !karte) { openNotebook(id); return; }
    laeuft = true;

    const von = karte.getBoundingClientRect();
    karte.classList.add('wird-geoeffnet');
    const rolle = document.querySelector('#view-home .home-wrap');
    const gerollt = rolle ? rolle.scrollTop : 0;

    const aufraeumen = () => {
      document.body.classList.remove('zoom-oeffnet');
      karte.classList.remove('wird-geoeffnet');
      laeuft = false;
    };

    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.body.classList.add('zoom-oeffnet');
      if (rolle) rolle.scrollTop = gerollt;
      try {
        openNotebook(id);
      } catch (err) {
        aufraeumen();
        throw err;
      }
      const s0 = von.width / innerWidth;
      const tx = von.left;
      const ty = von.top + von.height / 2 - s0 * innerHeight / 2;
      const start = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + s0 + ')';
      const ende = 'translate(0px, 0px) scale(1)';

      const kartenFlaeche = document.createElement('div');
      kartenFlaeche.className = 'heft-zoom-karte';
      kartenFlaeche.style.background = farbeVon(karte.querySelector('.nb-card-body') || karte, papier());
      document.body.appendChild(kartenFlaeche);

      const teile = [E('view-journal'), document.querySelector('.titlebar'), kartenFlaeche].filter(Boolean);
      const laeufe = teile.map(el => {
        const b = el.getBoundingClientRect();
        // Alle um die linke obere Fensterecke, damit sie wie ein Bild wachsen
        el.style.transformOrigin = (-b.left) + 'px ' + (-b.top) + 'px';
        return el.animate([{ transform: start }, { transform: ende }], { duration: AUF_MS, easing: KURVE });
      });
      laeufe.push(kartenFlaeche.animate(
        [{ opacity: 1 }, { opacity: 1, offset: 0.12 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }],
        { duration: AUF_MS, fill: 'forwards' }));
      Promise.all(laeufe.map(l => l.finished.catch(() => {}))).then(() => {
        kartenFlaeche.remove();
        for (const el of teile) el.style.transformOrigin = '';
        aufraeumen();
        // Während des Zooms misst das Dock nicht (ui/dock.js, platzUnten) – jetzt
        if (typeof window.dockNeuMessen === 'function') window.dockNeuMessen();
        const s = seiteImBlick();
        if (s) merke(s);
      });
    }));
  }

  window.oeffneHeftMitZoom = oeffneHeftMitZoom;

  if (typeof window.showHome !== 'function') return;
  const originalHome = window.showHome;

  /* ── Zurück: das Heft geht in seine Karte zurück ───────────────────
     Das Spiegelbild des Öffnens: das ganze Heft wird als EIN Bild kleiner
     und fliegt in seine Karte im Regal rechts – nicht in die große
     „Zuletzt geöffnet“ links, sondern dorthin, wo das Heft wohnt. Kurz vor
     dem Ankommen nimmt es die Farbe der Karte an, und die Karte federt
     beim Ankommen leicht nach.

     >>> Der Ablauf <<<
       1. showHome läuft wie immer: Übersicht aufbauen, Heft ausblenden.
       2. Das Heft bleibt dabei stehen (.zoom-schliesst, css/neuentwurf.css):
          es liegt fest über der Übersicht, die schon fertig darunter steht.
       3. Noch im selben Schritt schrumpft es per transform in die Karte –
          das rechnet die Grafikkarte, wie beim Öffnen. Die Kartenfarbe
          liegt als eigene Fläche darüber und blendet ein.
     Die Titelleiste schrumpft nicht mit: sie gehört jetzt schon der
     Übersicht. */
  function regalKarte(nbId) {
    const grid = E('nb-grid');
    if (!grid) return null;
    const karte = Array.from(grid.querySelectorAll('.nb-card'))
      .find(el => el.dataset.nbId === String(nbId));
    if (!karte) return null;
    // Liegt sie gerade nicht im Blick, rollt die Übersicht sie heran
    if (!zuSehen(karte) || karte.getBoundingClientRect().bottom > innerHeight - 20) {
      karte.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    return zuSehen(karte) ? karte : null;
  }

  window.showHome = function () {
    const nbId = typeof S !== 'undefined' ? S.activeNbId : null;
    const heft = E('view-journal');
    const darf = !ruhig() && nbId != null && heft && heft.style.display !== 'none';
    const rolle = E('pg-scroll');
    const gerollt = rolle ? rolle.scrollTop : 0;
    // Der Grund, auf dem die Blätter liegen – gemessen, solange das Heft noch offen ist
    let tisch = null;
    if (darf) {
      const s = seiteImBlick();
      if (s) merke(s);
      tisch = farbeVon(heft.querySelector('.journal-layout'), null) || farbeVon(heft, null);
      document.body.classList.add('zoom-schliesst');
    }
    let ergebnis;
    try {
      ergebnis = originalHome.apply(this, arguments);
    } catch (err) {
      document.body.classList.remove('zoom-schliesst');
      throw err;
    }
    if (!darf) return ergebnis;

    // Festgesetzt kann Chromium die Rollstelle im Heft verlieren – zurück an ihren Platz
    if (rolle) rolle.scrollTop = gerollt;
    const karte = regalKarte(nbId);
    if (!karte) { document.body.classList.remove('zoom-schliesst'); return ergebnis; }

    const nach = karte.getBoundingClientRect();
    const s0 = nach.width / innerWidth;
    const ziel = 'translate(' + nach.left + 'px, ' + (nach.top + nach.height / 2 - s0 * innerHeight / 2) + 'px) scale(' + s0 + ')';
    const start = 'translate(0px, 0px) scale(1)';

    /* ── Unterwegs bekommt es die Form des Hefts ──
       >>> Gemeldet: „ein waagrechtes Rechteck geht in das senkrechte Heft,
       das sieht komisch aus – es soll auf dem Weg die Form des Hefts
       bekommen“ <<<
       Das Heftbild wird gleichmässig verkleinert (transform, siehe oben)
       und behält dabei das Querformat des Fensters – am Ende ist es so breit
       wie die Karte, aber nur halb so hoch. Den Umriss geben jetzt zwei
       Flächen, die NICHT gleichmässig schrumpfen, sondern von der Grösse
       des Hefts geradewegs auf Lage, Grösse und Ecken der Karte gehen:
         · hinter dem Heft der Umriss in der Farbe des Tischs – das
           Heftbild liegt darin wie auf seinem Grund, und das Ganze wird
           sichtbar hochkant;
         · darüber die Kartenfarbe, die ab einem Drittel des Wegs einblendet.
       Gleiche Kurve und gleiche Dauer wie das Heftbild: Breite und linke
       Kante decken sich in jedem Bild genau, und weil die Karte hochkant
       ist, ragt das Heftbild nie über den Umriss hinaus.

       Die beiden Flächen sind leer, deshalb dürfen sie über left/top/
       width/height laufen – zu zeichnen gibt es darin nichts. Das Heft
       selbst bleibt beim transform (Begründung oben). */
    const kartenGrund = karte.querySelector('.nb-card-body') || karte;
    const kartenFarbe = farbeVon(kartenGrund, papier());
    const kartenEcken = getComputedStyle(kartenGrund).borderRadius || '8px';
    const vorher = heft.getBoundingClientRect();
    const rahmen = (r, ecken) => ({
      left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: ecken
    });
    const weg = [rahmen(vorher, '0px'), rahmen(nach, kartenEcken)];
    const KURVE_ZU = 'cubic-bezier(.4, 0, .2, 1)';

    const umriss = document.createElement('div');
    umriss.className = 'heft-zoom-umriss';
    umriss.style.background = tisch || papier();
    document.body.appendChild(umriss);

    const kartenFlaeche = document.createElement('div');
    kartenFlaeche.className = 'heft-zoom-karte';
    kartenFlaeche.style.background = kartenFarbe;
    kartenFlaeche.style.opacity = '0';
    document.body.appendChild(kartenFlaeche);

    const b = heft.getBoundingClientRect();
    heft.style.transformOrigin = (-b.left) + 'px ' + (-b.top) + 'px';
    const laeufe = [
      heft.animate([{ transform: start }, { transform: ziel }],
        { duration: ZU_MS, easing: KURVE_ZU, fill: 'forwards' }),
      /* Der Umriss behält die Farbe des Heftgrunds. Färbte er sich mit um,
         hob sich das Heftbild darin als waagrechter Streifen ab – genau
         das Querformat, das hier verschwinden soll. Die Kartenfarbe kommt
         nur von der Fläche darüber und liegt damit auf beiden gleich. */
      umriss.animate(weg, { duration: ZU_MS, easing: KURVE_ZU, fill: 'forwards' }),
      kartenFlaeche.animate(weg, { duration: ZU_MS, easing: KURVE_ZU, fill: 'forwards' }),
      kartenFlaeche.animate(
        [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }],
        { duration: ZU_MS, fill: 'forwards' })
    ];

    Promise.all(laeufe.map(l => l.finished.catch(() => {}))).then(() => {
      for (const l of laeufe) l.cancel();
      heft.style.transformOrigin = '';
      kartenFlaeche.remove();
      umriss.remove();
      document.body.classList.remove('zoom-schliesst');
      // Die Karte nimmt das Heft auf: ein kurzes Nachfedern
      karte.animate([{ scale: '1.04' }, { scale: '1' }],
        { duration: 180, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    });
    return ergebnis;
  };
})();
