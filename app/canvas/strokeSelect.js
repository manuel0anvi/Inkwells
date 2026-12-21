'use strict';

/* ══════════════════════════════════════════════════════════════════════
   GEZEICHNETES AUSWÄHLEN

   Zwei Wege führen zu einer Auswahl:

     · Mit dem ZEIGER auf einen Strich tippen – dann ist genau dieser
       eine gemeint.
     · Mit dem STIFT etwas schnell EINKREISEN – dann ist alles gemeint,
       was in der Schlinge liegt (siehe „Schnell eingekreist" unten).

   Danach gilt:

     · eine GERADE Linie bekommt einen Griff an jedem Ende – damit lässt
       sie sich verlängern, kürzen und drehen, genau wie eine Linie aus
       dem Formen-Werkzeug
     · alles andere – Handschrift, Gekritzel, mehrere Striche zusammen –
       bekommt einen Rahmen und lässt sich verschieben, verdoppeln und
       löschen

   >>> Warum genau auf den Strich getroffen werden muss <<<
   Der Textbereich liegt über fast der ganzen Seite. Würde schon ein Klick
   in die Nähe auswählen, käme man neben einer Zeichnung nicht mehr in den
   Text. Deshalb wird gegen die Linie selbst geprüft (Abstand kleiner als
   die halbe Strichbreite plus ein paar Pixel Zugabe), nicht gegen ihr
   umschliessendes Rechteck.

   >>> Warum in der Abfangphase <<<
   Der Textbereich bekäme den Zeiger sonst zuerst und setzte die
   Schreibmarke, bevor hier überhaupt jemand nachsieht.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const ZUGABE = 5;          // Seiten-Pixel Zugabe um die Linie herum
  const MIN_LAENGE = 6;      // kürzer wird keine Linie gezogen

  // { pageId, strokes[], objekte[], pageEl, huelle, griffe[] }
  let _sel = null;

  /* ── Treffer suchen ──────────────────────────────────────────────── */

  /** Liegt der Punkt auf diesem Strich? */
  function trifft(stroke, x, y) {
    const pts = stroke.path;
    if (!pts || !pts.length) return false;
    const tol = Math.max(3, (stroke.width || 2) / 2) + ZUGABE;

    if (pts.length === 1) return Math.hypot(pts[0].x - x, pts[0].y - y) < tol;

    for (let i = 0; i < pts.length - 1; i++) {
      if (pointToLineDistance(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) < tol) {
        return true;
      }
    }
    return false;
  }

  /** Der oberste Strich unter dem Punkt – oder null. Von hinten nach vorn. */
  function strichUnter(pageId, x, y, ausser) {
    const liste = S.strokeHistory[pageId] || [];
    for (let i = liste.length - 1; i >= 0; i--) {
      const s = liste[i];
      if (s.isEraser || s === ausser) continue;
      if (trifft(s, x, y)) return s;
    }
    return null;
  }

  /** Ist das eine einzelne gerade Linie? Dann hat sie genau zwei Punkte. */
  function istGerade(strokes, objekte) {
    return !(objekte?.length)
      && strokes.length === 1 && strokes[0].path && strokes[0].path.length === 2;
  }

  /** Das Rechteck eines Bildes, einer Form oder einer Formel. */
  function objRechteck(o) {
    return { minX: o.x || 0, minY: o.y || 0,
             maxX: (o.x || 0) + (o.w || 0), maxY: (o.y || 0) + (o.h || 0) };
  }

  /** Das umschliessende Rechteck – nackt, ohne Zugabe für die Strichbreite. */
  function rohRechteck(strokes, objekte) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const dazu = (x, y) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    for (const stroke of (strokes || [])) for (const p of stroke.path) dazu(p.x, p.y);
    for (const o of (objekte || [])) {
      const r = objRechteck(o);
      dazu(r.minX, r.minY);
      dazu(r.maxX, r.maxY);
    }
    return { minX, minY, maxX, maxY };
  }

  /** Dasselbe Rechteck als Lage und Grösse, mit Platz für die Strichbreite. */
  function rechteck(strokes, objekte) {
    const r = rohRechteck(strokes, objekte);
    const dick = (strokes || []).reduce((m, s) => Math.max(m, s.width || 2), 2);
    const rand = Math.max(3, dick / 2) + 3;
    return {
      x: r.minX - rand, y: r.minY - rand,
      w: (r.maxX - r.minX) + rand * 2, h: (r.maxY - r.minY) + rand * 2
    };
  }

  /** Der Rahmen im DOM, in dem dieses Objekt steckt. */
  function objHuelle(pageEl, o) {
    return pageEl.querySelector('.obj-wrap[data-objid="' + CSS.escape(String(o.id)) + '"]');
  }

  /** Breite und Höhe der Seite – für die Grenzen beim Verschieben. */
  function seitenMass(pageId) {
    const info = typeof getPage === 'function' ? getPage(pageId) : null;
    return {
      w: (info && info.page.w) || CFG.PAGE_W,
      h: (info && info.page.h) || CFG.PAGE_H
    };
  }

  /* ── Auswahl aufheben ────────────────────────────────────────────── */
  function abwaehlen() {
    if (!_sel) return;
    if (_sel.huelle?.parentNode) _sel.huelle.remove();
    _sel = null;
    _farbeGesichert = false;
    meldeAuswahlAnLeiste();
  }

  /* Die Werkzeugleiste zeigt Farben und Stärken, solange Gezeichnetes
     ausgewählt ist – auch auf dem Zeiger, wo sie sonst fehlen
     (ui/toolbar.js, zeigeStiftWahlFuerAuswahl). */
  function meldeAuswahlAnLeiste() {
    if (typeof window.zeigeStiftWahlFuerAuswahl !== 'function') return;
    const striche = (_sel && _sel.strokes) || [];
    if (!striche.length) { window.zeigeStiftWahlFuerAuswahl(false); return; }
    const dick = striche[0].width;
    const einheitlich = striche.every(st => st.width === dick);
    window.zeigeStiftWahlFuerAuswahl(true, striche[0].color || '#1a1510',
      einheitlich ? (striche[0].isHL ? dick / 4 : dick) : null);
  }

  /* ── Nach einer Änderung: neu zeichnen und merken ────────────────── */
  /* ══════════════════════════════════════════════════════════════════
     BEIM ZIEHEN NUR ZEICHNEN, ÜBERNOMMEN WIRD AM ENDE

     >>> Gemeldet: „Auswählen, Verschieben, Farbe wählen – alles laggt“ <<<
     Hier lief bei JEDER Bewegung das volle Programm: die ganze Seite neu
     zeichnen, alle ihre Striche per JSON tief kopieren und das Heft als
     geändert melden (Speichern, Live-Abgleich). Ein Stift meldet sich
     120- bis 240-mal je Sekunde; auf einer vollgeschriebenen Seite ist
     die Kopie allein rund ein Megabyte – je Meldung.

     Ein Zwischenstand (mitVerlauf = false) wird jetzt nur noch gezeichnet,
     und zwar einmal je Bild. In die Seite übernommen wird beim Loslassen
     – und, falls ein Loslassen einmal ausbleibt (das Farbrad wird ohne
     endgültige Wahl geschlossen), kurz nach der letzten Bewegung. Sonst
     stünde in S.strokeHistory etwas anderes als in page.inkStrokes, und
     beim nächsten Laden wäre die Änderung weg.
     ══════════════════════════════════════════════════════════════════ */
  const _zuZeichnen = new Set();
  const _zuUebernehmen = new Set();
  let _zeichenBild = 0, _nachtragUhr = 0;

  function zeichneSeite(pageId) {
    const pageEl = document.querySelector('[data-pgid="' + CSS.escape(pageId) + '"]');
    const canvas = pageEl && pageEl.querySelector('.j-canvas:not(.live-canvas)');
    if (canvas) redrawStrokes(canvas, S.strokeHistory[pageId] || []);
  }

  function uebernimm(pageId) {
    const info = getPage(pageId);
    if (!info) return;
    info.page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[pageId] || []));
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
  }

  function notiere(pageId, mitVerlauf) {
    if (!getPage(pageId)) return;
    if (!mitVerlauf) {
      _zuZeichnen.add(pageId);
      _zuUebernehmen.add(pageId);
      if (!_zeichenBild) {
        _zeichenBild = requestAnimationFrame(() => {
          _zeichenBild = 0;
          for (const id of _zuZeichnen) zeichneSeite(id);
          _zuZeichnen.clear();
        });
      }
      clearTimeout(_nachtragUhr);
      _nachtragUhr = setTimeout(() => {
        for (const id of _zuUebernehmen) uebernimm(id);
        _zuUebernehmen.clear();
      }, 400);
      return;
    }

    // Endgültig: sofort und vollständig – samt allem, was noch aussteht
    if (_zeichenBild) { cancelAnimationFrame(_zeichenBild); _zeichenBild = 0; }
    clearTimeout(_nachtragUhr);
    _zuZeichnen.add(pageId);
    _zuUebernehmen.add(pageId);
    for (const id of _zuZeichnen) zeichneSeite(id);
    for (const id of _zuUebernehmen) uebernimm(id);
    _zuZeichnen.clear();
    _zuUebernehmen.clear();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE HÜLLE UM DAS AUSGEWÄHLTE
     ══════════════════════════════════════════════════════════════════ */
  function zeichneHuelle() {
    if (!_sel) return;
    const r = rechteck(_sel.strokes, _sel.objekte);
    const h = _sel.huelle;
    h.style.left = r.x + 'px';
    h.style.top = r.y + 'px';
    h.style.width = r.w + 'px';
    h.style.height = r.h + 'px';

    if (istGerade(_sel.strokes, _sel.objekte)) {
      // Die Griffe sitzen an den ENDEN, nicht an den Ecken des Rechtecks
      _sel.griffe.forEach((g, i) => {
        const p = _sel.strokes[0].path[i];
        g.style.left = (p.x - r.x) + 'px';
        g.style.top = (p.y - r.y) + 'px';
      });
    } else {
      // Die vier Ecken des Rechtecks – siehe baueEckgriffe()
      _sel.griffe.forEach(g => {
        g.style.left = (g.dataset.ecke[1] === 'w' ? 0 : r.w) + 'px';
        g.style.top = (g.dataset.ecke[0] === 'n' ? 0 : r.h) + 'px';
      });
    }
  }

  /* ══════════════════════════════════════════════════════════════════
     GRÖSSER UND KLEINER – DIE PUNKTE AN DEN ECKEN

     >>> Gemeldet: „eine grosse Zeichnung lässt sich löschen, verdoppeln
     und in der Strichstärke ändern – nur nicht grösser oder kleiner
     machen" <<<
     Stimmt: die Hülle konnte bis hierher nur schieben. Eine Skizze, die
     eine Spur zu gross geraten ist, musste neu gezeichnet werden.

     >>> Warum das Verhältnis erhalten bleibt <<<
     An einer Ecke gezogen wird GANZ skaliert, nicht in die Breite oder
     in die Höhe. Handschrift, die in einer Richtung gestaucht wird,
     sieht nicht nach kleinerer Handschrift aus, sondern nach einem
     Fehler. Gemessen wird deshalb der Abstand zur gegenüberliegenden
     Ecke – die bleibt stehen, wie bei jedem Bildrahmen auch.

     Die STRICHSTÄRKE wächst mit. Ohne das wäre eine verdreifachte
     Zeichnung eine Spinnwebe und eine gedrittelte ein Klecks; wer die
     Stärke eigens setzen will, hat dafür die Leiste.
     ══════════════════════════════════════════════════════════════════ */
  const ECKEN = ['nw', 'ne', 'sw', 'se'];
  const MIN_KANTE = 10;      // Seiten-Pixel, kleiner wird keine Auswahl

  function baueEckgriffe(huelle, griffe, holeLage) {
    for (const ecke of ECKEN) {
      const g = document.createElement('div');
      g.className = 'ink-sel-ecke ' + ecke;
      g.dataset.ecke = ecke;
      huelle.appendChild(g);
      griffe.push(g);

      g.addEventListener('pointerdown', e => {
        e.stopPropagation(); e.preventDefault();
        if (!_sel) return;
        g.setPointerCapture(e.pointerId);

        const lage = holeLage();
        const { pageId, pageEl } = lage;
        /* Erst bei der ersten Bewegung sichern: blosses Antippen ändert nichts
           und hinterliesse sonst einen leeren Rückgängig-Schritt. */
        const info = getPage(pageId);
        let gesichert = false;

        const strokes = _sel.strokes, objekte = _sel.objekte;
        const box = rohRechteck(strokes, objekte);
        const b0 = Math.max(1, box.maxX - box.minX);
        const h0 = Math.max(1, box.maxY - box.minY);

        /* Die Ecke gegenüber bleibt stehen – an ihr wird gemessen. */
        const festX = ecke[1] === 'w' ? box.maxX : box.minX;
        const festY = ecke[0] === 'n' ? box.maxY : box.minY;
        const d0 = Math.max(1, Math.hypot(b0, h0));

        const anfang = strokes.map(s => ({
          punkte: s.path.map(p => ({ x: p.x, y: p.y })),
          dick: s.width || 2
        }));
        const objAnfang = objekte.map(o => ({
          x: o.x || 0, y: o.y || 0, w: o.w || 0, h: o.h || 0
        }));

        const mass = seitenMass(pageId);
        const zoom = typeof getZoom === 'function' ? getZoom() : 1;
        const rect = pageEl.getBoundingClientRect();

        const mv = ev => {
          if (!gesichert) { gesichert = true; if (info) pushPageHistory(info.page); }
          // Zeigerstelle in Seiten-Pixeln
          const px = (ev.clientX - rect.left) / zoom;
          const py = (ev.clientY - rect.top) / zoom;
          let f = Math.hypot(px - festX, py - festY) / d0;

          /* Nicht auf null zusammenziehen und nicht über das Blatt
             hinaus – sonst wäre die Auswahl weg oder nicht mehr da,
             wo man sie sehen kann. */
          f = Math.max(MIN_KANTE / Math.max(b0, h0), f);
          const raumX = ecke[1] === 'w' ? festX : mass.w - festX;
          const raumY = ecke[0] === 'n' ? festY - CFG.HDR : mass.h - festY;
          f = Math.min(f, Math.max(0.05, raumX / b0), Math.max(0.05, raumY / h0));

          strokes.forEach((st, i) => {
            const a = anfang[i];
            st.path.forEach((p, k) => {
              p.x = festX + (a.punkte[k].x - festX) * f;
              p.y = festY + (a.punkte[k].y - festY) * f;
            });
            st.width = Math.min(40, Math.max(0.3, Math.round(a.dick * f * 10) / 10));
          });
          objekte.forEach((o, i) => {
            const a = objAnfang[i];
            o.x = festX + (a.x - festX) * f;
            o.y = festY + (a.y - festY) * f;
            o.w = Math.max(8, a.w * f);
            o.h = Math.max(8, a.h * f);
            const w = objHuelle(pageEl, o);
            if (w) {
              w.style.left = o.x + 'px'; w.style.top = o.y + 'px';
              w.style.width = o.w + 'px'; w.style.height = o.h + 'px';
            }
          });

          notiere(pageId, false);
          zeichneHuelle();
          stelleLeiste();
        };
        const up = ev => {
          try { g.releasePointerCapture(ev.pointerId); } catch (err) { /* Zeiger schon weg */ }
          g.removeEventListener('pointermove', mv);
          g.removeEventListener('pointerup', up);
          g.removeEventListener('pointercancel', up);
          notiere(pageId, true);
          meldeStriche();
          /* Eine Formel und ein Code-Kasten zeichnen ihren Inhalt nach
             der Grösse – sie müssen neu gesetzt werden, die blosse
             Rahmengrösse genügt dort nicht. */
          if (objekte.length) {
            const i2 = getPage(pageId);
            const layer = pageEl.querySelector('.j-objects');
            if (i2 && layer) {
              for (const o of objekte) {
                const w = objHuelle(pageEl, o);
                if (w && (o.kind === 'formula' || o.kind === 'code')) {
                  w.remove();
                  if (typeof placeObject === 'function') placeObject(layer, o, i2.page);
                }
              }
            }
            if (typeof noteObjectChanged === 'function') noteObjectChanged();
          }
        };
        g.addEventListener('pointermove', mv);
        g.addEventListener('pointerup', up);
        g.addEventListener('pointercancel', up);
      });
    }
  }

  function baueHuelle(pageEl, pageId, strokes, objekte) {
    strokes = strokes || [];
    objekte = objekte || [];
    if (!strokes.length && !objekte.length) return;

    /* Es darf immer nur EINES ausgewaehlt sein. Hier laufen alle Wege
       zusammen – Antippen, Einkreisen, Auswahl von aussen –, deshalb
       steht es hier und nicht an jedem Weg einzeln (canvas/objects.js). */
    if (typeof window.deselectObject === 'function') window.deselectObject();
    const huelle = document.createElement('div');
    huelle.className = 'ink-sel';
    pageEl.appendChild(huelle);

    const griffe = [];
    _sel = { pageId, strokes, objekte, pageEl, huelle, griffe };
    const mass = seitenMass(pageId);

    /* ── Gerade Linie: ein Griff je Ende ──────────────────────────── */
    if (istGerade(strokes, objekte)) {
      const stroke = strokes[0];
      huelle.classList.add('gerade');
      [0, 1].forEach(nr => {
        const g = document.createElement('div');
        g.className = 'ink-sel-end';
        huelle.appendChild(g);
        griffe.push(g);

        g.addEventListener('pointerdown', e => {
          e.stopPropagation(); e.preventDefault();
          g.setPointerCapture(e.pointerId);

          const info = getPage(pageId);
          let gesichert = false;

          const sx = e.clientX, sy = e.clientY;
          const start = { x: stroke.path[nr].x, y: stroke.path[nr].y };
          const fest = stroke.path[1 - nr];
          const zoom = typeof getZoom === 'function' ? getZoom() : 1;

          const mv = ev => {
            if (!gesichert) { gesichert = true; if (info) pushPageHistory(info.page); }
            let nx = start.x + (ev.clientX - sx) / zoom;
            let ny = start.y + (ev.clientY - sy) / zoom;

            // Mit Umschalt in 15°-Schritten – für waagerecht und senkrecht
            if (ev.shiftKey) {
              const dx = nx - fest.x, dy = ny - fest.y;
              const len = Math.hypot(dx, dy);
              const schritt = Math.PI / 12;
              const w = Math.round(Math.atan2(dy, dx) / schritt) * schritt;
              nx = fest.x + Math.cos(w) * len;
              ny = fest.y + Math.sin(w) * len;
            }

            // Auf dem Blatt bleiben – nach dem Einrasten, sonst zöge der
            // Winkelschritt das Ende wieder hinaus
            nx = klemme(nx, 0, mass.w);
            ny = klemme(ny, CFG.HDR, mass.h);

            // Nicht auf null zusammenziehen – sonst ist sie nicht mehr zu fassen
            if (Math.hypot(nx - fest.x, ny - fest.y) < MIN_LAENGE) return;

            stroke.path[nr].x = nx;
            stroke.path[nr].y = ny;
            notiere(pageId, false);
            zeichneHuelle();
          };
          const up = ev => {
            try { g.releasePointerCapture(ev.pointerId); } catch (err) { /* Zeiger schon weg */ }
            g.removeEventListener('pointermove', mv);
            g.removeEventListener('pointerup', up);
            g.removeEventListener('pointercancel', up);
            notiere(pageId, true);
          };
          g.addEventListener('pointermove', mv);
          g.addEventListener('pointerup', up);
          // Nimmt das System den Zeiger an sich, bliebe der Griff sonst am Zeiger hängen
          g.addEventListener('pointercancel', up);
        });
      });
    }

    /* Die vier Ecken zum Grösser- und Kleinermachen. Eine gerade Linie
       bekommt sie nicht: bei ihr zählen die beiden Enden. */
    if (!istGerade(strokes, objekte)) {
      baueEckgriffe(huelle, griffe, () => ({ pageId: _sel.pageId, pageEl: _sel.pageEl }));
    }

    /* ── Verschieben: überall in der Hülle anfassen ───────────────── */
    huelle.addEventListener('pointerdown', e => {
      if (e.target !== huelle) return;    // nicht auf einem Griff
      e.stopPropagation(); e.preventDefault();
      huelle.setPointerCapture(e.pointerId);

      let aktId = _sel.pageId, aktEl = _sel.pageEl;
      const info = getPage(aktId);
      let gesichert = false;   // erst bei der ersten Bewegung, siehe die Griffe
      let zugGruppe;

      let sx = e.clientX, sy = e.clientY;
      let anfang = strokes.map(s => s.path.map(p => ({ x: p.x, y: p.y })));
      let objAnfang = objekte.map(o => ({ x: o.x || 0, y: o.y || 0 }));
      let gewechselt = false;
      const zoom = typeof getZoom === 'function' ? getZoom() : 1;

      /* ══════════════════════════════════════════════════════════
         NICHT VOM BLATT HERUNTER

         Verschoben wurde bisher ohne jede Grenze. Die Zeichenfläche
         ist aber so gross wie die Seite und schneidet ab: was man
         hinausschob, war weg – nicht gelöscht, sondern unsichtbar auf
         Koordinaten ausserhalb des Blatts. Genau so wurde es gemeldet.

         Begrenzt wird die VERSCHIEBUNG, nicht der einzelne Punkt:
         sonst würde die Auswahl am Rand zusammengedrückt statt
         anzustossen.

         klemme() steht in canvas/objects.js – dort gilt dieselbe
         Grenze für Bilder, Formen und Formeln.
         ══════════════════════════════════════════════════════════ */
      let box = rohRechteck(strokes, objekte);
      let mass2 = seitenMass(aktId);

      /* ══════════════════════════════════════════════════════════
         AUF DIE NÄCHSTE SEITE, WÄHREND MAN ZIEHT

         >>> Gemeldet: „am Seitenende bleibt es stecken – auf die
         nächste Seite kommt nur ein Bild“ <<<
         Genau so war es. Ein Bild, eine Form, ein Code-Kasten wandert
         beim Ziehen mit (canvas/objects.js, wechsleSeite); alles, was
         über die HÜLLE angefasst wird – Gezeichnetes, mehrere Dinge
         zusammen, eine eingekreiste Auswahl –, stiess unten an und
         blieb liegen. Die Grenze hier war als Schutz gedacht: was über
         den Blattrand geschoben wird, schneidet die Zeichenfläche ab
         und ist danach unsichtbar. Sie durfte nur nie der einzige Weg
         sein.

         Also dieselbe Regel wie beim Bild: steht der Zeiger wirklich
         IN einer anderen Seite, zieht die ganze Auswahl um. In der
         Lücke ZWISCHEN zwei Seiten geschieht nichts – dort flackerte
         es sonst zwischen beiden hin und her.
         ══════════════════════════════════════════════════════════ */
      function seiteUnterZeiger(cx, cy) {
        for (const el of QA('.j-page')) {
          const r = el.getBoundingClientRect();
          if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) return el;
        }
        return null;
      }

      /**
       * @param {number} dx  bisherige Verschiebung auf der ALTEN Seite
       * @returns {boolean}  ob wirklich umgezogen wurde
       */
      function wechsleSeite(zielEl, ev, dx, dy) {
        const zielId = zielEl.dataset.pgid;
        if (!zielId || zielId === aktId) return false;
        const ziel = getPage(zielId);
        const zielLayer = zielEl.querySelector('.j-objects');
        if (!ziel || !zielLayer) return false;

        // Beide Seiten ändern sich – ein Strg+Z holt beide zurück
        pushPageHistory(ziel.page, zugGruppe);

        /* Der Bezug wird umgerechnet, nicht neu gemessen: der Rahmen auf
           dem Schirm hinkt bei einem schnellen Zug ein Bild hinterher,
           und über eine Seitengrenze zieht man schnell. */
        const altR = aktEl.getBoundingClientRect();
        const zielR = zielEl.getBoundingClientRect();
        const vx = dx + (altR.left - zielR.left) / zoom;
        const vy = dy + (altR.top - zielR.top) / zoom;

        // Die Striche hängen um
        const alteListe = S.strokeHistory[aktId] || [];
        S.strokeHistory[aktId] = alteListe.filter(st => !strokes.includes(st));
        const neueListe = S.strokeHistory[zielId] || (S.strokeHistory[zielId] = []);
        strokes.forEach((st, i) => {
          st.path.forEach((pt, k) => { pt.x = anfang[i][k].x + vx; pt.y = anfang[i][k].y + vy; });
          neueListe.push(st);
        });

        // Und die Objekte dazu
        const altInfo = getPage(aktId);
        if (objekte.length && altInfo) {
          const weg = new Set(objekte.map(o => String(o.id)));
          altInfo.page.objects = (altInfo.page.objects || []).filter(o => !weg.has(String(o.id)));
          const zielObjekte = ziel.page.objects || (ziel.page.objects = []);
          objekte.forEach((o, i) => {
            const w = objHuelle(aktEl, o);
            if (w) w.remove();
            o.x = objAnfang[i].x + vx;
            o.y = objAnfang[i].y + vy;
            zielObjekte.push(o);
            if (typeof placeObject === 'function') placeObject(zielLayer, o, ziel.page);
          });
          const altLayer = aktEl.querySelector('.j-objects');
          if (altLayer && typeof restackObjects === 'function') restackObjects(altLayer, altInfo.page);
          if (typeof restackObjects === 'function') restackObjects(zielLayer, ziel.page);
        }

        // Die alte Seite ist jetzt leerer – das muss sie auch zeigen
        notiere(aktId, false);

        zielEl.appendChild(huelle);
        /* Ein umgehängtes Element verliert den gefangenen Zeiger; ohne
           das Nachfangen bliebe die Auswahl beim Übertritt stehen. */
        try { huelle.setPointerCapture(ev.pointerId); } catch (err) { /* Zeiger schon weg */ }

        aktId = zielId; aktEl = zielEl;
        _sel.pageId = zielId; _sel.pageEl = zielEl;
        mass2 = seitenMass(zielId);
        // Ab hier wird von der neuen Lage aus gerechnet
        anfang = strokes.map(st => st.path.map(pt => ({ x: pt.x, y: pt.y })));
        objAnfang = objekte.map(o => ({ x: o.x || 0, y: o.y || 0 }));
        box = rohRechteck(strokes, objekte);
        sx = ev.clientX; sy = ev.clientY;
        gewechselt = true;
        return true;
      }

      const mv = ev => {
        if (!gesichert) { gesichert = true; if (info) zugGruppe = pushPageHistory(info.page); }
        let dx = (ev.clientX - sx) / zoom, dy = (ev.clientY - sy) / zoom;

        const drunter = seiteUnterZeiger(ev.clientX, ev.clientY);
        if (drunter && drunter !== aktEl && wechsleSeite(drunter, ev, dx, dy)) {
          dx = 0; dy = 0;
        }

        dx = klemme(dx, -box.minX, mass2.w - box.maxX);
        dy = klemme(dy, CFG.HDR - box.minY, mass2.h - box.maxY);
        strokes.forEach((s, i) => {
          s.path.forEach((p, k) => { p.x = anfang[i][k].x + dx; p.y = anfang[i][k].y + dy; });
        });
        objekte.forEach((o, i) => {
          o.x = objAnfang[i].x + dx;
          o.y = objAnfang[i].y + dy;
          const w = objHuelle(aktEl, o);
          if (w) { w.style.left = o.x + 'px'; w.style.top = o.y + 'px'; }
        });
        notiere(aktId, false);
        zeichneHuelle();
        stelleLeiste();
      };
      const up = ev => {
        try { huelle.releasePointerCapture(ev.pointerId); } catch (err) { /* Zeiger schon weg */ }
        huelle.removeEventListener('pointermove', mv);
        huelle.removeEventListener('pointerup', up);
        huelle.removeEventListener('pointercancel', up);
        notiere(aktId, true);
        meldeStriche();
        if (objekte.length && typeof noteObjectChanged === 'function') noteObjectChanged();

        if (gewechselt) {
          /* Neu aufbauen: die Schliessungen dieser Hülle – die Endgriffe
             einer Geraden vor allem – zeigen noch auf die alte Seite. */
          const zielEl = aktEl, zielId = aktId;
          abwaehlen();
          baueHuelle(zielEl, zielId, strokes, objekte);
        }
      };
      huelle.addEventListener('pointermove', mv);
      huelle.addEventListener('pointerup', up);
      huelle.addEventListener('pointercancel', up);
    });

    zeichneHuelle();
    zeigeLeiste();
    meldeAuswahlAnLeiste();
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE KLEINE LEISTE

     Am Fenster statt an der Seite – dieselbe Machart wie bei der Tabelle,
     damit sie im Hochformat nicht mit dem Zoom schrumpft.
     ══════════════════════════════════════════════════════════════════ */
  let leiste = null;
  let farbKnopf = null;
  let dickKnoepfe = [];
  let farbFelder = [];
  let matheKnopf = null;
  let formelKnopf = null;   // Formel aus Handschrift, lokal (ui/schoeneFormel.js)
  // Ein Farbwechsel ist EIN Rückgängig-Schritt, auch wenn im Rad gezogen wird
  let _farbeGesichert = false;

  /* Dieselben Farben wie am Stift in der Werkzeugleiste – von dort
     gelesen, damit es keine zweite Liste gibt, die auseinanderläuft. */
  function stiftFarben() {
    const aus = [...document.querySelectorAll('#pen-swatches .pen-sw[data-pcolor]')]
      .map(sw => sw.dataset.pcolor).filter(Boolean);
    return aus.length ? aus : ['#1a1510', '#2a5fa8', '#c04040', '#2e8a46'];
  }

  function baueLeiste() {
    if (leiste) return leiste;
    leiste = document.createElement('div');
    leiste.className = 'ink-sel-bar';
    leiste.style.display = 'none';

    const knopf = (icon, titel, tun, extra) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ink-sel-btn' + (extra ? ' ' + extra : '');
      b.innerHTML = icon;
      b.title = titel;
      b.setAttribute('aria-label', titel);
      b.addEventListener('pointerdown', ev => ev.preventDefault());
      b.addEventListener('click', ev => { ev.stopPropagation(); tun(); });
      leiste.appendChild(b);
      return b;
    };

    const txt = (k, e) => (typeof t === 'function' && t(k)) || e;

    /* ══════════════════════════════════════════════════════════════════
       FARBE UND DICKE GEHÖREN AN DIE AUSWAHL

       Hier standen nur Verdoppeln und Löschen. Gemeldet wurde der Fall,
       in dem das am meisten fehlt: man zieht eine Linie, hält am Ende
       kurz still, damit sie gerade wird – und will sie dann dicker oder
       in einer anderen Farbe haben. Ein Strich behält aber Farbe und
       Dicke des Stiftes, mit dem er gezogen wurde, und es gab keinen Weg
       dorthin ausser: löschen, Stift umstellen, neu ziehen.

       Eine FORM kann das längst (canvas/shapes.js, addShapeChrome). Dass
       eine glattgezogene Linie es nicht kann, ist von aussen nicht zu
       erklären – sie sieht genauso aus.

       Es gilt für die ganze Auswahl, nicht nur für Geraden: bei
       Handschrift ist „das da soll rot sein" dieselbe Bitte. Der Marker
       bleibt dabei Marker (seine Durchsichtigkeit steckt in der Farbe
       selbst) – deshalb wird nur die Farbe gesetzt, nicht die Art.
       ══════════════════════════════════════════════════════════════════ */

    /* >>> Gemeldet: „man sollte bei Gemaltem die Farbe ändern können" <<<
       Es gab hier nur EIN Farbfeld, und das oeffnete das Farbrad – fuer
       „mach das rot" ein Umweg ueber ein Fenster. Die Farben des Stifts
       stehen deshalb direkt in der Leiste, ein Tipp faerbt um. Das Rad
       bleibt dahinter fuer alles andere. */
    farbFelder = [];
    for (const farbe of stiftFarben()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ink-sel-btn ink-sel-feld';
      b.dataset.farbe = farbe;
      b.innerHTML = '<span class="ink-sel-farbe"></span>';
      b.firstElementChild.style.background = farbe;
      b.title = farbe;
      b.setAttribute('aria-label', farbe);
      b.addEventListener('pointerdown', ev => ev.preventDefault());
      b.addEventListener('click', ev => { ev.stopPropagation(); faerbeAuswahl(farbe, true); });
      leiste.appendChild(b);
      farbFelder.push(b);
    }

    farbKnopf = document.createElement('button');
    farbKnopf.type = 'button';
    farbKnopf.className = 'ink-sel-btn ink-sel-rad';
    // Dasselbe Farbrad wie oben in der Werkzeugleiste (css/toolbar.css)
    farbKnopf.innerHTML = '<span class="color-ring farbrad"><span class="color-dot"></span></span>';
    farbKnopf.addEventListener('pointerdown', ev => ev.preventDefault());
    farbKnopf.addEventListener('click', ev => { ev.stopPropagation(); farbeWaehlen(); });
    leiste.appendChild(farbKnopf);

    /* Dieselben vier Stärken wie beim Stift (core/state.js, PEN_SIZES) –
       eine eigene Auswahl daneben wäre eine zweite Wahrheit. */
    dickKnoepfe = [];
    for (const dick of (typeof PEN_SIZES !== 'undefined' ? PEN_SIZES : [1.2, 2.5, 4.5, 8])) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ink-sel-btn ink-sel-dick';
      b.dataset.dick = String(dick);
      b.innerHTML = '<svg viewBox="0 0 16 16" fill="none"><line x1="2.5" y1="8" x2="13.5" y2="8"'
        + ' stroke="currentColor" stroke-width="' + dick + '" stroke-linecap="round"/></svg>';
      b.title = dick + ' px';
      b.setAttribute('aria-label', dick + ' px');
      b.addEventListener('pointerdown', ev => ev.preventDefault());
      b.addEventListener('click', ev => { ev.stopPropagation(); setzeDicke(dick); });
      leiste.appendChild(b);
      dickKnoepfe.push(b);
    }

    const trenner = document.createElement('span');
    trenner.className = 'ink-sel-trenner';
    leiste.appendChild(trenner);

    knopf('<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><rect x="5.4" y="5.4" width="8.2" height="8.2" rx="1.3"/><path d="M10.6 3.2A1.4 1.4 0 0 0 9.3 2.4H3.7a1.3 1.3 0 0 0-1.3 1.3v5.6c0 .6.35 1.1.85 1.3" stroke-linecap="round"/></svg>',
      txt('objDuplicate', 'Verdoppeln'), verdoppeln);

    knopf('<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 4.2h10.8"/><path d="M6.4 4.2V2.9h3.2v1.3"/><path d="M3.9 4.2 4.5 13a.9.9 0 0 0 .9.8h5.2a.9.9 0 0 0 .9-.8l.6-8.8"/></svg>',
      txt('objDelete', 'Löschen'), loeschen, 'danger');

    /* Die Mathe-KI (ui/matheKi.js) für das, was schon eingekreist ist. Nur sichtbar, wenn sie
       eingeschaltet ist und Striche in der Auswahl liegen (spiegleAuswahl). */
    matheKnopf = knopf('<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 2.5l1.9 5.6 5.6 1.9-5.6 1.9L11 17.5l-1.9-5.6L3.5 10l5.6-1.9z"/><path d="M18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" opacity=".7"/></svg>',
      txt('mkAuswahlPruefen', 'Iris fragen'), () => { if (window.MatheKiUi) window.MatheKiUi.pruefeAuswahl(); }, 'ink-sel-mathe');
    formelKnopf = knopf('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 5H7l6 7-6 7h10"/></svg>',
      'Formel daraus machen (auf diesem Rechner)', () => { if (window.SchoeneFormel) window.SchoeneFormel.ausAuswahl(); }, 'ink-sel-formel');

    document.body.appendChild(leiste);
    return leiste;
  }

  function zeigeLeiste() {
    const b = baueLeiste();
    b.style.display = 'flex';
    spiegleAuswahl();
    stelleLeiste();
  }

  /** Die aktuelle Farbe im Knopf, die aktuelle Dicke hervorgehoben. */
  function spiegleAuswahl() {
    if (!_sel || !farbKnopf) return;
    const striche = _sel.strokes || [];

    /* Ohne Strich (nur Objekte in der Auswahl) gibt es hier nichts zu
       stellen – Form und Bild haben ihre eigene Leiste. */
    const zeigen = striche.length > 0 ? '' : 'none';
    if (matheKnopf) matheKnopf.style.display = striche.length > 0 && window.MatheKiUi?.verfuegbar() ? '' : 'none';
    if (formelKnopf) formelKnopf.style.display = striche.length > 0 && window.SchoeneFormel?.verfuegbar() ? '' : 'none';
    farbKnopf.style.display = zeigen;
    for (const b of dickKnoepfe) b.style.display = zeigen;
    for (const b of farbFelder) b.style.display = zeigen;
    if (!striche.length) return;

    const farbe = striche[0].color || '#1a1510';
    farbKnopf.title = (typeof t === 'function' && t('customColor')) || 'Eigene Farbe';
    markiereFarbe(farbe);

    /* Bei gemischten Stärken bleibt keiner hervorgehoben – sonst stünde
       dort eine Zahl, die nur für einen der Striche gilt. */
    const dick = striche[0].width;
    const einheitlich = striche.every(st => st.width === dick);
    for (const b of dickKnoepfe) {
      b.classList.toggle('active', einheitlich && Number(b.dataset.dick) === dick);
    }
  }

  /** Das passende Farbfeld hervorheben – bei einer eigenen das Farbrad,
      wie oben in der Werkzeugleiste. */
  function markiereFarbe(farbe) {
    const f = String(farbe || '').toLowerCase();
    let passt = false;
    for (const b of farbFelder) {
      const ja = b.dataset.farbe.toLowerCase() === f;
      b.classList.toggle('active', ja);
      if (ja) passt = true;
    }
    const rad = farbKnopf && farbKnopf.querySelector('.color-ring');
    if (rad) rad.classList.toggle('active', !passt);
  }

  /**
   * Die ganze Auswahl in einer Farbe.
   *
   * Von hier (Farbfelder, Farbrad) und aus der Werkzeugleiste
   * (ui/toolbar.js). Der Verlauf bekommt EINEN Schritt je Farbwechsel,
   * nicht einen je Bewegung im Farbrad: das meldet sich beim Ziehen
   * ununterbrochen, und erst `endgueltig` schliesst den Schritt ab.
   *
   * @returns {boolean} ob es etwas zu färben gab
   */
  function faerbeAuswahl(farbe, endgueltig) {
    if (!_sel || !_sel.strokes.length || !farbe) return false;
    const { pageId, strokes } = _sel;
    const info = getPage(pageId);
    if (!_farbeGesichert && info) { _farbeGesichert = true; pushPageHistory(info.page); }
    for (const st of strokes) st.color = farbe;
    markiereFarbe(farbe);
    notiere(pageId, endgueltig);
    if (endgueltig) {
      _farbeGesichert = false;
      meldeStriche();
      meldeAuswahlAnLeiste();
    }
    return true;
  }

  /** Farbe der ganzen Auswahl im Farbrad wählen. */
  function farbeWaehlen() {
    if (!_sel || !_sel.strokes.length || typeof openCustomColorPopover !== 'function') return;
    const { strokes } = _sel;
    openCustomColorPopover('pen', farbKnopf, (farbe, endgueltig) => faerbeAuswahl(farbe, endgueltig),
      strokes[0].color || '#1a1510');
  }

  /**
   * Strichstärke der ganzen Auswahl ändern – von hier und aus der
   * Werkzeugleiste.
   * @returns {boolean} ob es etwas zu ändern gab
   */
  function setzeDicke(dick) {
    if (!_sel || !_sel.strokes.length || !(dick > 0)) return false;
    const { pageId, strokes } = _sel;
    const info = getPage(pageId);
    if (info) pushPageHistory(info.page);

    /* Der Marker behält sein Verhältnis zum Stift: er ist dicker, weil
       er ein Marker ist, und soll es nach dem Umstellen auch bleiben. */
    for (const st of strokes) st.width = st.isHL ? dick * 4 : dick;

    for (const b of dickKnoepfe) {
      b.classList.toggle('active', Number(b.dataset.dick) === dick);
    }
    notiere(pageId, true);
    meldeStriche();
    meldeAuswahlAnLeiste();
    // Die Hülle sitzt an der Dicke – ein dickerer Strich braucht mehr Platz
    zeichneHuelle();
    stelleLeiste();
    return true;
  }

  /* ══════════════════════════════════════════════════════════════════
     GEÄNDERTE STRICHE MÜSSEN AUCH BEIM ANDEREN ANKOMMEN

     noteStroke hängt einen NEUEN Strich an – für einen geänderten taugt
     es nicht, beim anderen stünde er danach zweimal da. Was hier
     geschieht, ist dasselbe wie Radieren: die Liste der Seite ist eine
     andere geworden. Genau dafür gibt es den Heft-Vergleich, und den
     stösst markCurrentNotebookDirty an (notiere() tut das schon).

     Ausdrücklich angestossen wird er trotzdem: der Vergleich läuft
     gebremst, und eine Farbe, die erst in ein paar Sekunden ankommt,
     sieht aus wie eine, die gar nicht ankommt.
     ══════════════════════════════════════════════════════════════════ */
  function meldeStriche() {
    if (window.Collab && typeof Collab.noteChange === 'function') Collab.noteChange();
  }

  function stelleLeiste() {
    if (!_sel || !leiste || leiste.style.display === 'none') return;
    const r = _sel.huelle.getBoundingClientRect();
    const h = leiste.offsetHeight || 30;
    const w = leiste.offsetWidth || 70;
    /* ── Sie muss GANZ zu sehen sein ────────────────────────────────
       Ueber der Form, wenn dort Platz ist, sonst darunter. Beides wird
       danach ins Fenster geklemmt: eine Form ganz unten schob die Leiste
       sonst unter den unteren Rand, wo niemand mehr hinkommt.

       Oben steht die Werkzeugleiste - darunter darf sie nicht rutschen,
       sonst steht sie hinter den Knoepfen. */
    const OBEN_FREI = obereKante(), RAND = 8;
    const darueber = r.top - h - 6;
    let y = darueber > OBEN_FREI ? darueber : r.bottom + 6;
    y = Math.max(OBEN_FREI, Math.min(window.innerHeight - h - RAND, y));

    const x = Math.max(RAND, Math.min(window.innerWidth - w - RAND, r.left));

    leiste.style.left = Math.round(x) + 'px';
    leiste.style.top = Math.round(y) + 'px';
  }

  function versteckeLeiste() {
    if (leiste) leiste.style.display = 'none';
  }

  /* ── Handgriffe der Leiste ───────────────────────────────────────── */
  function loeschen() {
    if (!_sel) return;
    const { pageId, strokes, objekte, pageEl } = _sel;
    const info = getPage(pageId);
    if (info) pushPageHistory(info.page);

    S.strokeHistory[pageId] = (S.strokeHistory[pageId] || []).filter(s => !strokes.includes(s));

    if (objekte.length && info) {
      const weg = new Set(objekte.map(o => String(o.id)));
      info.page.objects = (info.page.objects || []).filter(o => !weg.has(String(o.id)));
      objekte.forEach(o => { const w = objHuelle(pageEl, o); if (w) w.remove(); });
      const layer = pageEl.querySelector('.j-objects');
      if (layer && typeof restackObjects === 'function') restackObjects(layer, info.page);
      if (typeof noteObjectChanged === 'function') noteObjectChanged();
    }

    abwaehlen();
    versteckeLeiste();
    notiere(pageId, true);
  }

  function verdoppeln() {
    if (!_sel) return;
    const { pageId, strokes, objekte, pageEl } = _sel;
    const info = getPage(pageId);
    if (info) pushPageHistory(info.page);

    const kopien = strokes.map(s => {
      const k = JSON.parse(JSON.stringify(s));
      k.path.forEach(p => { p.x += 14; p.y += 14; });
      return k;
    });
    if (kopien.length) S.strokeHistory[pageId].push(...kopien);

    const objKopien = [];
    if (objekte.length && info) {
      const layer = pageEl.querySelector('.j-objects');
      const liste = info.page.objects || (info.page.objects = []);
      for (const o of objekte) {
        const k = { ...o, id: uid(), x: (o.x || 0) + 14, y: (o.y || 0) + 14 };
        if (typeof haltAufBlatt === 'function') haltAufBlatt(k, info.page);
        liste.push(k);
        objKopien.push(k);
        if (layer && typeof placeObject === 'function') placeObject(layer, k, info.page);
      }
      if (typeof noteObjectChanged === 'function') noteObjectChanged();
    }

    abwaehlen();
    notiere(pageId, true);
    // Die Kopie ist gleich ausgewählt
    baueHuelle(pageEl, pageId, kopien, objKopien);
  }

  /* ══════════════════════════════════════════════════════════════════
     SCHNELL EINGEKREIST = AUSGEWÄHLT

     Wer mit dem Stift schnell eine Schlinge um etwas zieht, meint nicht
     die Schlinge, sondern das, was darin liegt. Wer langsam zeichnet,
     meint den Strich. Dieselbe Geste kennt Microsoft Journal, und so
     wurde sie auch gewünscht.

     >>> Woran sich beides unterscheidet <<<
     Am TEMPO der Hand, gemessen in Bildschirm-Pixeln je Millisekunde.
     Bewusst am Bildschirm und nicht am Blatt: eine Schlinge um dasselbe
     Wort ist beim Vergrössern die gleiche Handbewegung, auf dem Blatt
     aber ein kürzerer Weg. Geschrieben wird mit etwa 0,2–0,4, eine
     hingeworfene Schlinge liegt bei 1 und darüber.

     Tempo allein reicht nicht – ein schneller Zickzack wäre sonst auch
     eine Auswahl. Es müssen alle vier Dinge zusammenkommen:

       · schnell genug
       · GESCHLOSSEN – Anfang und Ende nah beieinander
       · halbwegs RUND – die Fläche muss zum Umfang passen; ein Gekritzel
         umschliesst fast nichts, egal wie lang es ist
       · und es muss etwas DRIN liegen

     Das letzte ist die wichtigste Bremse: eine Schlinge um nichts bleibt
     ein Strich. Wer wirklich einen Kreis malen will, malt ihn also aufs
     leere Blatt – und wenn er dabei etwas einschliesst, malt er langsam.
     ══════════════════════════════════════════════════════════════════ */
  const LASSO_TEMPO = 0.8;       // Bildschirm-Pixel je Millisekunde
  const LASSO_MIN_WEG = 120;     // Seiten-Pixel; darunter ist es ein Buchstabe
  const LASSO_MIN_KANTE = 24;    // Seiten-Pixel, kleinste Seite des Rechtecks
  const LASSO_LUECKE = 0.3;      // Anteil des Weges zwischen Anfang und Ende
  const LASSO_RUNDHEIT = 0.2;    // 4πA/U²: Kreis 1, Quadrat 0,79, Gekritzel ~0
  const LASSO_ANTEIL = 0.7;      // so viel eines Strichs muss innen liegen

  function wegLaenge(pts) {
    let l = 0;
    for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return l;
  }

  /** Fläche des Vielecks nach Gauss – das Vorzeichen sagt den Umlaufsinn. */
  function flaeche(pts) {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      a += (pts[j].x + pts[i].x) * (pts[j].y - pts[i].y);
    }
    return Math.abs(a / 2);
  }

  /** Liegt der Punkt im Vieleck? Strahlenverfahren. */
  function imVieleck(pts, x, y) {
    let drin = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) drin = !drin;
    }
    return drin;
  }

  /** Wie viel von diesem Strich liegt in der Schlinge? 0 bis 1. */
  function anteilDrin(stroke, schlinge) {
    const pts = stroke.path || [];
    if (!pts.length) return 0;
    let drin = 0;
    for (const p of pts) if (imVieleck(schlinge, p.x, p.y)) drin++;
    return drin / pts.length;
  }

  /** Alle Striche der Seite, die in der Schlinge liegen. */
  function imKreisGefangen(pageId, schlinge, ausser) {
    return (S.strokeHistory[pageId] || []).filter(s =>
      s !== ausser && !s.isEraser && !s._lasso && anteilDrin(s, schlinge) >= LASSO_ANTEIL);
  }

  /**
   * Alle Objekte der Seite, die in der Schlinge liegen.
   *
   * Gefragt wird die MITTE und die vier Ecken: ein Bild gilt als
   * eingekreist, wenn seine Mitte drin liegt und mindestens zwei Ecken.
   * Alle vier zu verlangen hiesse, dass man um jedes Bild großzügig
   * herumfahren muss – gemeint ist aber „das da", und dafür zieht man
   * eine Schlinge grob darum.
   */
  function objekteImKreis(pageId, schlinge) {
    const info = typeof getPage === 'function' ? getPage(pageId) : null;
    const liste = (info && info.page.objects) || [];
    return liste.filter(o => {
      // Gesperrt ist Unterlage: die Schlinge um die Schrift darauf nimmt sie nicht mit
      if (o?.gesperrt) return false;
      const r = objRechteck(o);
      const mx = (r.minX + r.maxX) / 2, my = (r.minY + r.maxY) / 2;
      if (!imVieleck(schlinge, mx, my)) return false;
      const ecken = [[r.minX, r.minY], [r.maxX, r.minY], [r.minX, r.maxY], [r.maxX, r.maxY]];
      return ecken.filter(([x, y]) => imVieleck(schlinge, x, y)).length >= 2;
    });
  }

  /* ══════════════════════════════════════════════════════════════════
     UND DER TEXT

     Text lässt sich nicht in dieselbe Hülle packen: er wird nicht
     verschoben, sondern markiert – das ist eine Auswahl anderer Art, und
     zwei gleichzeitig gäbe es in keinem Programm.

     Deshalb die Reihenfolge: liegt Gezeichnetes oder ein Objekt in der
     Schlinge, gilt die Hülle. Liegt darin NUR Text, wird er markiert –
     dann greifen Fett, Kursiv, Farbe und Kopieren wie gewohnt.

     Markiert wird von der ersten bis zur letzten eingeschlossenen
     Stelle, nicht Zeichen für Zeichen: eine Auswahl im Text ist immer
     zusammenhängend, und alles andere liesse sich gar nicht darstellen.
     ══════════════════════════════════════════════════════════════════ */
  function markiereTextImKreis(pageEl, schlinge) {
    const textDiv = pageEl.querySelector('.j-text');
    if (!textDiv || !schlinge.length) return false;

    const canvas = pageEl.querySelector('.j-canvas:not(.live-canvas)');
    const r = canvas && canvas.getBoundingClientRect();
    if (!r || !r.width) return false;
    const info = typeof getPage === 'function' ? getPage(pageEl.dataset.pgid) : null;
    const pw = (info && info.page.w) || CFG.PAGE_W;
    const ph = (info && info.page.h) || CFG.PAGE_H;

    // Bildschirm → Seite, dieselbe Rechnung wie canvas/input.js coords()
    const aufSeiteX = sx => (sx - r.left) * (pw / r.width);
    const aufSeiteY = sy => (sy - r.top) * (ph / r.height);

    const kasten = rohRechteck([{ path: schlinge }], null);

    let ersteStelle = null, letzteStelle = null;

    const walker = document.createTreeWalker(textDiv, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const laenge = (n.textContent || '').length;
      if (!laenge) continue;

      /* Erst grob: liegt der ganze Knoten neben der Schlinge, muss kein
         einziges Zeichen einzeln gemessen werden. Auf einer vollen Seite
         sind das ein paar tausend Rechtecke, die so gar nicht anfallen. */
      const grob = document.createRange();
      grob.selectNodeContents(n);
      const gr = grob.getBoundingClientRect();
      if (aufSeiteX(gr.right) < kasten.minX || aufSeiteX(gr.left) > kasten.maxX
          || aufSeiteY(gr.bottom) < kasten.minY || aufSeiteY(gr.top) > kasten.maxY) continue;

      for (let i = 0; i < laenge; i++) {
        const probe = document.createRange();
        probe.setStart(n, i);
        probe.setEnd(n, i + 1);
        const rect = probe.getBoundingClientRect();
        if (!rect.width && !rect.height) continue;
        const mx = aufSeiteX(rect.left + rect.width / 2);
        const my = aufSeiteY(rect.top + rect.height / 2);
        if (!imVieleck(schlinge, mx, my)) continue;
        if (!ersteStelle) ersteStelle = { node: n, offset: i };
        letzteStelle = { node: n, offset: i + 1 };
      }
    }

    if (!ersteStelle || !letzteStelle) return false;

    try {
      const bereich = document.createRange();
      bereich.setStart(ersteStelle.node, ersteStelle.offset);
      bereich.setEnd(letzteStelle.node, letzteStelle.offset);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(bereich);
    } catch (err) {
      return false;
    }
    // Damit die Textwerkzeuge greifen, gehört das Werkzeug auf den Zeiger
    if (S.mode !== 'cursor' && typeof switchMode === 'function') switchMode('cursor');
    return true;
  }

  /**
   * Wählt aus, was in dieser Schlinge liegt – ohne jede Prüfung, ob sie
   * schnell oder rund genug war.
   *
   * Für den Lasso an der oberen Stifttaste (canvas/input.js): dort hat der
   * Nutzer die Absicht schon mit der Taste erklärt, da braucht es keine
   * Geste mehr, die sie errät.
   *
   * @returns {boolean} ob etwas gefunden wurde
   */
  function waehleEingekreiste(pageId, schlinge, ausser) {
    if (!schlinge || schlinge.length < 3) return false;
    const pageEl = document.querySelector('[data-pgid="' + CSS.escape(pageId) + '"]');
    if (!pageEl) return false;

    const striche = imKreisGefangen(pageId, schlinge, ausser || null);
    const objekte = objekteImKreis(pageId, schlinge);

    if (striche.length || objekte.length) return waehleStriche(pageId, striche, objekte);

    // Nichts Gezeichnetes drin? Dann vielleicht Text (siehe oben)
    abwaehlen(); versteckeLeiste();
    return markiereTextImKreis(pageEl, schlinge);
  }

  /** Legt den Auswahlrahmen um diese Striche und Objekte. */
  function waehleStriche(pageId, strokes, objekte) {
    const pageEl = document.querySelector('[data-pgid="' + CSS.escape(pageId) + '"]');
    if (!pageEl) return false;
    if (!(strokes?.length) && !(objekte?.length)) return false;
    abwaehlen();
    baueHuelle(pageEl, pageId, strokes, objekte);
    return true;
  }

  /**
   * Prüft einen fertigen Strich auf die Einkreis-Geste.
   *
   * Erkennt sie, nimmt sie den Strich aus der Seite heraus und wählt
   * stattdessen aus, was er umschlossen hat.
   *
   * @param {string} pageId
   * @param {object} stroke  der eben gezeichnete Strich
   * @param {number} dauer   Millisekunden vom Aufsetzen bis zum Abheben
   * @returns {boolean} ob der Strich als Auswahl verbraucht wurde
   */
  function versucheLasso(pageId, stroke, dauer) {
    const pts = stroke && stroke.path;
    if (!pts || pts.length < 8 || !(dauer > 0)) return false;

    const weg = wegLaenge(pts);
    if (weg < LASSO_MIN_WEG) return false;

    const zoom = typeof getZoom === 'function' ? getZoom() : 1;
    if ((weg * zoom) / dauer < LASSO_TEMPO) return false;

    const a = pts[0], b = pts.at(-1);
    const luecke = Math.hypot(b.x - a.x, b.y - a.y);
    if (luecke > weg * LASSO_LUECKE) return false;

    const kasten = rohRechteck([stroke]);
    if (Math.min(kasten.maxX - kasten.minX, kasten.maxY - kasten.minY) < LASSO_MIN_KANTE) return false;

    const umfang = weg + luecke;
    if ((4 * Math.PI * flaeche(pts)) / (umfang * umfang) < LASSO_RUNDHEIT) return false;

    /* Liegt nichts darin, bleibt es ein Strich – das ist die wichtigste
       Bremse gegen ein versehentliches Auswählen. Gezeichnetes, Bilder
       und Text zählen gleichermassen; was davon gilt, entscheidet
       waehleEingekreiste(). */
    if (!waehleEingekreiste(pageId, pts, stroke)) return false;

    // Die Schlinge selbst ist nur die Geste – sie bleibt nicht stehen
    S.strokeHistory[pageId] = (S.strokeHistory[pageId] || []).filter(s => s !== stroke);
    return true;
  }

  /* Was zur Auswahl gehört und sie deshalb nicht aufhebt: ihre Hülle,
     ihre Leiste, das Farbrad – und die Werkzeugleiste samt ihren
     Aufklappern, denn dort lässt sich die Auswahl jetzt auch färben
     (ui/toolbar.js). Vorher hob ein Druck auf die Werkzeugleiste die
     Auswahl auf, bevor die Farbe ankam. */
  const GEHOERT_ZUR_STRICHAUSWAHL = '.ink-sel, .ink-sel-bar, #custom-color-pop, .toolbar, .tool-pop';

  /* ══════════════════════════════════════════════════════════════════
     MIT DER HAND WOANDERS HIN = FERTIG

     >>> Gemeldet: „wenn ich mit dem Stift etwas auswähle und dann mit
     der Hand woanders hingehe, sollte die Auswahl weggehen" <<<
     Auf dem Zeiger tat sie das (unten, ANFASSEN). Eine Schlinge entsteht
     aber mit dem Stift, also auf einem Zeichenwerkzeug – und dort
     schaute niemand hin, wenn ein Finger aufsetzte. Die Hülle blieb
     stehen, bis wieder gezeichnet wurde.

     Aber nicht, solange der Stift da ist: dann ist es der Handballen,
     der beim Verschieben aufliegt, und der soll die Auswahl nicht
     wegnehmen, die der Stift gerade anfasst (core/state.js).
     ══════════════════════════════════════════════════════════════════ */
  document.addEventListener('pointerdown', e => {
    if (!_sel || e.pointerType !== 'touch' || S.mode === 'cursor') return;
    if (e.target.closest && e.target.closest(GEHOERT_ZUR_STRICHAUSWAHL)) return;
    if (typeof stiftInDerNaehe === 'function' && stiftInDerNaehe()) return;
    abwaehlen();
    versteckeLeiste();
  }, true);

  /* ══════════════════════════════════════════════════════════════════
     ANFASSEN

     In der Abfangphase am Seitenbereich, damit der Textbereich nicht
     zuerst drankommt.
     ══════════════════════════════════════════════════════════════════ */
  document.addEventListener('pointerdown', e => {
    // Nur der Zeiger wählt durch Antippen aus; die Werkzeuge zeichnen weiter
    if (S.mode !== 'cursor' || S.readOnly) return;
    /* >>> Der Stift wählt nicht aus, er malt <<<
       Seit er auch aus der Zeigerstellung heraus zeichnet (canvas/input.js),
       darf er hier nicht abgefangen werden. Diese Stelle läuft in der
       ABFANGPHASE und hält die Bewegung mit stopPropagation an – ein Stift,
       der auf einem Strich aufsetzte, kam damit nie beim Zeichnen an. Mit
       gedrückter Schafttaste hiess das: radieren ging überall, nur nicht
       dort, wo wirklich etwas steht. */
    if (e.pointerType === 'pen') return;
    // Die rechte Maustaste kreist ein (canvas/input.js, istLassoTaste) – auch wenn sie auf einem Strich ansetzt
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    /* Der Handballen, waehrend der Stift die Auswahl verschiebt, ist
       kein Wegtippen (core/state.js) */
    if (e.pointerType === 'touch' && typeof stiftInDerNaehe === 'function' && stiftInDerNaehe()) return;
    // Innerhalb der eigenen Bedienteile nichts tun
    if (e.target.closest('.obj-wrap, .j-table-bar, ' + GEHOERT_ZUR_STRICHAUSWAHL)) return;

    const pageEl = e.target.closest && e.target.closest('.j-page');
    if (!pageEl) { abwaehlen(); versteckeLeiste(); return; }

    const pageId = pageEl.dataset.pgid;
    const canvas = pageEl.querySelector('.j-canvas:not(.live-canvas)');
    if (!canvas) return;

    // Bildschirm → Seite
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const info = getPage(pageId);
    const pw = (info && info.page.w) || CFG.PAGE_W;
    const ph = (info && info.page.h) || CFG.PAGE_H;
    const x = (e.clientX - r.left) * (pw / r.width);
    const y = (e.clientY - r.top) * (ph / r.height);

    const treffer = strichUnter(pageId, x, y);
    if (!treffer) { abwaehlen(); versteckeLeiste(); return; }

    // Denselben noch einmal angetippt: stehen lassen
    if (_sel && !_sel.objekte.length && _sel.strokes.length === 1
        && _sel.strokes[0] === treffer) return;

    e.preventDefault();
    e.stopPropagation();
    /* Mit dem Finger reicht das nicht: der Klick, der aus der Berührung
       entsteht, käme trotzdem und setzte die Schreibmarke in die Zeile
       darunter – samt Bildschirmtastatur (canvas/input.js). */
    if (e.pointerType === 'touch' && typeof unterdrueckeTextTipp === 'function') {
      unterdrueckeTextTipp();
    }
    abwaehlen();
    baueHuelle(pageEl, pageId, [treffer]);
  }, true);

  /* Entf löscht, Esc hebt auf – wie bei jedem ausgewählten Ding. */
  document.addEventListener('keydown', e => {
    if (!_sel) return;
    // Nicht, während jemand im Text schreibt
    const a = document.activeElement;
    if (a?.isContentEditable) return;
    if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return;

    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); loeschen(); }
    else if (e.key === 'Escape') { abwaehlen(); versteckeLeiste(); }
  });

  // Beim Rollen und beim Werkzeugwechsel zieht die Leiste mit bzw. geht weg
  document.addEventListener('scroll', stelleLeiste, true);
  window.addEventListener('resize', stelleLeiste, { passive: true });

  /* ══════════════════════════════════════════════════════════════════
     NACH RÜCKGÄNGIG ZIEHT DIE HÜLLE MIT

     >>> Gemeldet: „Bild auswählen, verschieben, zurück – das Bild geht,
     die Auswahl bleibt, wo es war" <<<
     Ein Rückgängig legt ein ABBILD der Seite zurück (app.js,
     _applyPageSnapshot): Striche und Objekte sind danach neue Dinge mit
     denselben Kennungen. Die Hülle hielt aber die alten fest – sie stand
     an der verlassenen Stelle, und Verschieben oder Löschen hätte dort
     ins Leere gegriffen.

     Wiedergefunden wird deshalb über die Kennung, auf welcher Seite auch
     immer es jetzt liegt. Ein Strich ohne Kennung (aus alten Heften)
     lässt sich nicht sicher wiederfinden – dann lieber keine Auswahl als
     eine halbe.
     ══════════════════════════════════════════════════════════════════ */
  function nachVerlauf() {
    if (!_sel) return;
    const strichIds = new Set(_sel.strokes.map(s => s.id).filter(Boolean));
    const objIds = new Set(_sel.objekte.map(o => String(o.id)));
    const nb = typeof getNb === 'function' ? getNb() : null;

    if (strichIds.size === _sel.strokes.length) {
      for (const page of ((nb && nb.pages) || [])) {
        const striche = (S.strokeHistory[page.id] || []).filter(s => s.id && strichIds.has(s.id));
        const objekte = (page.objects || []).filter(o => objIds.has(String(o.id)));
        if (striche.length || objekte.length) {
          if (waehleStriche(String(page.id), striche, objekte)) return;
        }
      }
    }
    abwaehlen();
    versteckeLeiste();
  }

  /* ── Global erreichbar ───────────────────────────────────────────── */
  window.deselectStroke = function () { abwaehlen(); versteckeLeiste(); };
  window.strichAuswahlNachVerlauf = nachVerlauf;
  // Für die Werkzeugleiste: Farbe und Stärke wirken auch auf die Auswahl
  window.faerbeStrichAuswahl = faerbeAuswahl;
  window.setzeStrichAuswahlDicke = setzeDicke;
  window.versucheLasso = versucheLasso;
  window.waehleEingekreiste = waehleEingekreiste;
  window.waehleStriche = waehleStriche;
  window.strichBeiPunkt = strichUnter;
  // Für die Mathe-KI (ui/matheKi.js): was ausgewählt ist, und was in einer Schlinge liegt – ohne sie auszuwählen
  window.strichAuswahl = () => (_sel ? { pageId: _sel.pageId, strokes: _sel.strokes.slice() } : null);
  window.strichKreisInhalt = (pageId, schlinge) => (Array.isArray(schlinge) && schlinge.length >= 3 ? imKreisGefangen(pageId, schlinge, null) : []);
})();
