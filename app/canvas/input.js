'use strict';

/* ── INPUT ── */
function attachInput(canvas, textDiv, objLayer, page) {
  const div = canvas.parentElement;
  const LINE_HOLD_MS = 320;

  /* Wann der laufende Strich angesetzt hat. Aus der Dauer wird beim
     Abheben das Tempo – und daraus, ob eine Schlinge eine Auswahl war
     (canvas/strokeSelect.js, versucheLasso). Bewusst NICHT am Strich
     selbst: der wandert unverändert in page.inkStrokes und damit in die
     gespeicherte Datei. */
  let _strichAnfang = 0;

  /* Wo die Uhr für die Gerade zuletzt aufgezogen wurde – siehe
     armLineTimer. Auch das gehört nicht in den Strich. */
  let _halteBei = null;
  const HALTE_ZITTERN = 4;   // Seiten-Pixel, die noch als Stillstand gelten

  /* Ein Tipp ist kein Strich: so weit darf der Finger dabei wandern. */
  const TIPP_WEG = 9;
  const STIFT_TIPP_MS = 400;   // so kurz aufgesetzt ist ein Tipp mit dem Stift, kein Punkt

  /* Ein Finger, der aufgesetzt hat, ohne zu zeichnen: { id, sx, sy }. */
  let _tippStart = null;

  /* ══════════════════════════════════════════════════════════════════
     DIE FORM WAECHST, SOLANGE DIE SPITZE UNTEN BLEIBT

     Aus dem gemalten Kreis ist gerade ein Kreis geworden – und die Hand
     liegt noch auf dem Blatt. Genau dieser Augenblick war bisher tot:
     S._cur ist weg, jede weitere Bewegung lief ins Leere, und wer die
     Groesse aendern wollte, musste absetzen, aufs Zeigerwerkzeug
     wechseln, die Form anfassen und an einer Ecke ziehen.

     Naeher heisst jetzt kleiner, weiter heisst groesser. Gemessen wird
     der Abstand zur MITTE der Form – nicht zu einer Kante. Eine Kante
     zoege nur an einer Seite und machte aus dem Kreis ein Ei; die Mitte
     haelt das Verhaeltnis und laesst die Form dort, wo sie gemalt wurde.

     { obj, cx, cy, startW, startH, startAbstand, geaendert }
     ══════════════════════════════════════════════════════════════════ */
  let _formZieht = null;

  /* Steht die Spitze fast auf der Mitte, ist der Abstand ein Zufallswert
     und jeder Millimeter ein Vielfaches davon. Darunter wird deshalb mit
     diesem Mindestmass gerechnet. */
  const FORM_MIN_ABSTAND = 14;   // Seiten-Pixel

  /* ══════════════════════════════════════════════════════════════════
     DAS RECHTECK DER SEITE WIRD EINEN LIDSCHLAG LANG GEMERKT

     coords() rechnet Bildschirm → Seite und holte sich dafür bei JEDER
     Bewegung getBoundingClientRect(). Das ist keine harmlose Abfrage:
     der Browser muss dafür das Layout fertig gerechnet haben und hält
     alles andere so lange an. Ein Stift meldet 120- bis 240-mal in der
     Sekunde – so oft geschah es also auch, und genau davon fühlte sich
     das Schreiben zäh an.

     Gemessen wird deshalb höchstens einmal je Bild (16 ms). Länger darf
     der Wert nicht stehen bleiben: die Seite kann unter dem Strich noch
     rollen oder gezoomt werden, und ein veraltetes Rechteck setzte den
     Strich dann daneben. Ein Bild Verzug sieht niemand, eine ganze
     Sekunde schon. */
  const RECT_HALTBAR_MS = 16;
  let _seitenRect = null;
  let _seitenRectZeit = 0;

  function seitenRect() {
    const jetzt = performance.now();
    if (!_seitenRect || jetzt - _seitenRectZeit > RECT_HALTBAR_MS) {
      _seitenRect = canvas.getBoundingClientRect();
      _seitenRectZeit = jetzt;
    }
    return _seitenRect;
  }

  function activateTextEditingAt(clientX, clientY, forceManual = false) {
    if (S.mode !== 'cursor') switchMode('cursor');
    textDiv.style.pointerEvents = 'auto';
    // Im Nur-Lese-Modus darf der Zeiger stehen (Markieren und Kopieren
    // bleiben möglich), aber es wird nichts gesetzt oder verändert.
    if (S.readOnly) { setActivePg(page.id); return; }

    /* ══════════════════════════════════════════════════════════════
       AUF EIN FREMDES SPERRBAND SETZT SICH GAR KEINE MARKE

       Dort gehört die Zeile jemand anderem. Vorher setzte der Klick die
       Marke trotzdem – placeCaretAnywhere füllte dabei bis dorthin auf
       (und verschob damit die Stellen für alle Beteiligten, auch die
       Sperre selbst), und erst der Takt in ui/collab.js schob sie
       wieder heraus. Das Aufgefüllte blieb stehen.

       Jetzt passiert an dieser Stelle schlicht nichts, und die Marke
       verschwindet sichtbar: es ist nichts da, wo man nichts darf.
       ══════════════════════════════════════════════════════════════ */
    const pgEl = textDiv.closest('[data-pgid]');
    const sperrt = (window.Collab && typeof Collab.trifftSperrband === 'function')
      ? Collab.trifftSperrband(clientX, clientY, pgEl) : null;
    if (sperrt) {
      Collab.markeWeg(textDiv);
      // Sagen, wem die Zeile gehört – warnLocked hält den Takt selbst ein
      if (typeof Collab.warnLocked === 'function') Collab.warnLocked(sperrt);
      setActivePg(page.id);
      return;
    }

    /* >>> Weitergereicht wird jetzt die ehrliche Auskunft <<<
       Hier stand `forceManual || richMode`: auf einer Seite mit Absätzen
       wurde die Marke IMMER von Hand gesetzt, auch mitten in einem Wort.
       placeCaretAnywhere musste sich die Stelle im Wort dann aus
       Zeilenhöhe und Zeichenbreite ausrechnen – und rechnete sie bei
       jeder Schrift, die nicht gleichmässig breit ist, daneben.

       Trifft der Klick ein Zeichen, weiss der Browser die Stelle genau.
       Von Hand gesetzt wird nur, was auf FREIER Fläche liegt – und dort
       gibt es kein Zeichen, das man verfehlen könnte. */
    /* Der Seiteneditor weiss selbst, ob ein Klick Text trifft oder einen
       neuen Kasten braucht (src/editor/seitenEditor.js). */
    if (textDiv._seitenEditor) textDiv._seitenEditor.setzeMarkeAn(clientX, clientY);
    else placeCaretAnywhere(textDiv, clientX, clientY, forceManual, page);
    setActivePg(page.id);
  }

  /* ══════════════════════════════════════════════════════════════════
     DER MAGNET

     Wer knapp neben ein Wort klickt, will fast immer AN das Wort und
     nicht daneben. Vorher galten zwei Pixel als „getroffen"; alles
     darueber legte einen frei stehenden Absatz an, und man stand mit
     der Marke einen Fingerbreit neben dem Text, wo man doch hinein
     wollte.

     Jetzt zieht der Text auf etwa einem Zentimeter an. Waagerecht,
     nicht senkrecht: nach oben und unten bleibt es eng, sonst risse
     eine Zeile die Marke aus der Zeile darunter zu sich herueber.

     Gemessen wird in Bildschirm-Pixeln, deshalb wird der Zentimeter mit
     dem Zoom der Seite mitskaliert – sonst haftete es bei 50 % doppelt
     so weit wie bei 100 %. */
  const ANHAFT_MM = 10;
  const PX_PRO_MM = 96 / 25.4;            // CSS rechnet mit 96 dpi

  function anhaftPx() {
    const r = textDiv.getBoundingClientRect();
    const zoom = textDiv.offsetWidth > 0 ? (r.width / textDiv.offsetWidth) : 1;
    return ANHAFT_MM * PX_PRO_MM * zoom;
  }

  function isFreeEditorAreaClick(clientX, clientY) {
    const plain = (textDiv.innerText || '').replace(/\r/g, '');
    if (!plain.trim().length) return true;

    const divRect = textDiv.getBoundingClientRect();
    const pad = 2;
    if (clientX < divRect.left - pad ||
        clientX > divRect.right + pad ||
        clientY < divRect.top - pad ||
        clientY > divRect.bottom + pad) {
      return true;
    }

    try {
      const rects = beschriebeneKaesten();
      if (!rects.length) return true;

      const haft = anhaftPx();
      /* ── Senkrecht zieht die ganze Zeile an, nicht nur die Zeichen ──
         Der Kasten um die Zeichen ist niedriger als der Zeilenabstand:
         bei 17 px Schrift auf 32 px Zeile sind es 18,5 px, also gut
         sechs Pixel Luft über und unter dem Text. Wer dort klickte,
         galt als „daneben" und bekam einen frei stehenden Absatz mitten
         auf einer beschriebenen Zeile. Von aussen sah das aus, als
         hafte der Text mal an und mal nicht.

         Die Luft wird an der Zeile gemessen und nicht geraten – so
         bleibt sie bei einer Überschrift, die höhere Zeichen hat,
         entsprechend kleiner und greift nie in die Nachbarzeile. */
      const lh = parseFloat(getComputedStyle(textDiv).lineHeight) || 32;
      const zoom = textDiv.offsetHeight > 0 ? (divRect.height / textDiv.offsetHeight) : 1;
      const trifftText = rects.some(rc => {
        const luft = Math.max(1, (lh * zoom - rc.height) / 2);
        return rc.width > 1 &&
          clientX >= rc.left - haft &&
          clientX <= rc.right + haft &&
          clientY >= rc.top - luft &&
          clientY <= rc.bottom + luft;
      });
      return !trifftText;
    } catch (err) {
      return true;
    }
  }

  /* ══════════════════════════════════════════════════════════════════
     WO STEHEN AUF DIESER SEITE WIRKLICH ZEICHEN?

     >>> Warum nicht mehr über den ganzen Inhalt <<<
     Hier stand ein Bereich über den gesamten Inhalt von .j-text und
     dessen getClientRects(). Für einen ABSATZ liefert das aber den
     ganzen Kasten – über die volle Breite der Seite, auch dort, wo
     hinter dem letzten Wort nichts mehr steht.

     Damit galt jeder Klick auf der Höhe einer beschriebenen Zeile als
     Klick auf Text, und die Marke ging an das nächstgelegene Zeichen –
     an den Anfang oder ans Ende der Zeile. Genau so wurde es gemeldet:
     „sobald etwas geschrieben wurde, kann man nicht mehr hin, wo man
     möchte."

     Gefragt wird deshalb Textknoten für Textknoten. Deren Rechtecke
     liegen eng um die Zeichen; rechts und links davon ist wieder freie
     Fläche, und dort setzt placeCaretAnywhere die Marke genau dorthin,
     wo gezeigt wurde.

     Bilder, Tabellen und Trennlinien tragen keinen Text, sind aber
     trotzdem etwas: sie zählen mit ihrem Kasten mit.
     ══════════════════════════════════════════════════════════════════ */
  function beschriebeneKaesten() {
    const kaesten = [];
    const lauf = document.createTreeWalker(textDiv,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    const bereich = document.createRange();

    for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) {
        if (!n.nodeValue || !n.nodeValue.length) continue;
        bereich.selectNodeContents(n);
        for (const rc of bereich.getClientRects()) kaesten.push(rc);
      } else if (n.tagName === 'IMG' || n.tagName === 'TABLE' || n.tagName === 'HR') {
        kaesten.push(n.getBoundingClientRect());
      }
    }
    return kaesten;
  }

  /**
   * Zieht die Uhr auf, nach der aus dem Strich eine Gerade wird.
   *
   * >>> Warum sie nicht bei jeder Meldung neu aufgezogen wird <<<
   * Ein aufgesetzter Stift steht nie ganz still: er zittert um ein, zwei
   * Pixel, und jede dieser Bewegungen stellte die Uhr wieder auf null.
   * Die Gerade kam damit nur zustande, wenn die Hand zufällig ruhig genug
   * war – „funktioniert schon, aber nicht immer" ist genau das. Erst eine
   * Bewegung über HALTE_ZITTERN hinaus gilt jetzt als Weiterzeichnen.
   *
   * @param {object} stroke
   * @param {{x:number,y:number}} [punkt]  wo der Stift gerade steht
   */
  /* ══════════════════════════════════════════════════════════════════
     WIE WEIT EIN STRICH GEKOMMEN SEIN MUSS, BEVOR ER EINRASTEN DARF

     >>> Warum es diese Grenze gibt <<<
     Ohne sie rastete JEDER Strich ein, der lange genug stillstand – auch
     ein winziger. Und beim sorgfältigen Schreiben steht der Stift oft
     still: der Punkt auf dem i, der Querstrich am t, ein Komma, das
     Ansetzen einer kleinen Schleife. Sobald die Uhr dabei ablief, fiel
     der ganze bisherige Strich auf eine gerade Linie zwischen Anfang und
     jetziger Stelle zusammen – alles dazwischen war weg, und ab da wurde
     nichts mehr aufgezeichnet, denn der Strich blieb festgestellt.

     Von aussen sieht das aus wie „manchmal verschwindet, was ich
     zeichne" und „manchmal zeichnet es nicht alles". Genau so ist es
     gemeldet worden.

     Wer eine Gerade WILL, zieht sie über eine ordentliche Strecke. Ein
     Buchstabe kommt nie über diese Grenze.
     ══════════════════════════════════════════════════════════════════ */
  const LINIE_MIN_WEG = 46;      // gelaufene Strecke, Seiten-Pixel
  const LINIE_MIN_SPANNE = 30;   // Abstand Anfang ↔ Ende

  /**
   * Liegt das Ende wieder beim Anfang? Dann ist der Strich eine Runde
   * und keine Strecke.
   *
   * Gemessen am gelaufenen Weg und nicht an einer festen Zahl: ein
   * kleiner Kreis darf ebenso geschlossen sein wie ein grosser.
   */
  function istGeschlossen(stroke) {
    const pts = stroke && stroke.path;
    if (!pts || pts.length < 2) return false;
    let weg = 0;
    for (let i = 1; i < pts.length; i++) {
      weg += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    if (weg <= 0) return false;
    const a = pts[0], b = pts.at(-1);
    return Math.hypot(b.x - a.x, b.y - a.y) < weg * 0.3;
  }

  function langGenugFuerLinie(stroke) {
    const pts = stroke && stroke.path;
    if (!pts || pts.length < 2) return false;

    let weg = 0;
    for (let i = 1; i < pts.length; i++) {
      weg += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    if (weg < LINIE_MIN_WEG) return false;

    /* Bei einer FORM liegen Anfang und Ende dicht beieinander – die
       Spanne darf sie deshalb nicht ausschliessen. Ob daraus dann
       wirklich eine Form wird, entscheidet die Uhr; was NICHT wird,
       fängt sie jetzt auch selbst ab (siehe dort). */
    if (istGeschlossen(stroke)) return true;

    const a = pts[0], b = pts.at(-1);
    return Math.hypot(b.x - a.x, b.y - a.y) >= LINIE_MIN_SPANNE;
  }

  /* ══════════════════════════════════════════════════════════════════
     NUR WAS WIE EINE GERADE AUSSIEHT, WIRD ZUR GERADEN

     >>> Gemeldet: „halte ich beim Schreiben, wird es eine gerade Linie“ <<<
     Lang genug war bisher das einzige Maß. Ein Wort in Schreibschrift,
     eine Welle, ein Pfeil mit Haken – alles kommt über die Grenze, und
     wer am Ende kurz absetzt, verlor das Gezeichnete an eine Strecke
     zwischen Anfang und Ende.

     Zwei Fragen entscheiden jetzt:
       - Umweg: wie viel länger ist der gelaufene Weg als die Spanne?
         Schrift läuft auf und ab und kommt leicht aufs Dreifache, eine
         zittrige Gerade kaum über ein Zehntel.
       - Abweichung: wie weit entfernt sich der Strich höchstens von der
         Verbindung zwischen Anfang und Ende? Ein Bogen hält den Umweg
         klein, entfernt sich aber weit.
     Die Abweichung wächst mit der Länge mit – eine lange Gerade aus der
     freien Hand schwankt mehr als eine kurze –, hat aber ein Mindestmaß,
     sonst wäre bei einer kurzen schon ein Zittern zu viel.
     ══════════════════════════════════════════════════════════════════ */
  const LINIE_MAX_UMWEG = 1.25;        // Weg ÷ Spanne
  const LINIE_MAX_ABWEICHUNG = 0.1;    // Anteil der Spanne
  const LINIE_MIN_ABWEICHUNG = 6;      // Seiten-Pixel

  function siehtWieGeradeAus(stroke) {
    const pts = stroke && stroke.path;
    if (!pts || pts.length < 2) return false;
    const a = pts[0], b = pts.at(-1);
    const dx = b.x - a.x, dy = b.y - a.y;
    const spanne = Math.hypot(dx, dy);
    if (spanne < LINIE_MIN_SPANNE) return false;

    let weg = 0, abw = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) weg += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      const d = Math.abs(dx * (pts[i].y - a.y) - dy * (pts[i].x - a.x)) / spanne;
      if (d > abw) abw = d;
    }
    if (weg > spanne * LINIE_MAX_UMWEG) return false;
    return abw <= Math.max(LINIE_MIN_ABWEICHUNG, spanne * LINIE_MAX_ABWEICHUNG);
  }

  function armLineTimer(stroke, punkt) {
    if (!stroke || stroke.isEraser || stroke._lasso) return;

    /* Die Uhr wird zoomabhängig gemessen: HALTE_ZITTERN sind
       Seiten-Pixel, und bei starker Vergrösserung entspricht das einer
       viel grösseren Strecke auf dem Schirm. Ein zoomender Nutzer stand
       dadurch fast immer „still", und die Uhr lief bei jedem zweiten
       Strich ab. */
    const zoom = (typeof getZoom === 'function' ? getZoom() : 1) || 1;
    const zittern = HALTE_ZITTERN / zoom;

    if (punkt && _halteBei && stroke._lineTimer
        && Math.hypot(punkt.x - _halteBei.x, punkt.y - _halteBei.y) < zittern) {
      return;   // gilt noch als Stillstand – die laufende Uhr darf zu Ende gehen
    }
    clearTimeout(stroke._lineTimer);
    _halteBei = punkt ? { x: punkt.x, y: punkt.y } : null;
    stroke._lineTimer = setTimeout(() => {
      if (!S.isDrawing || S._cur !== stroke) return;

      /* Zu kurz? Dann war das kein Halten, sondern Schreiben. Die Uhr
         wird neu aufgezogen, statt aufzugeben: wer weiterzieht und DANN
         stehen bleibt, soll seine Gerade trotzdem bekommen. */
      if (!langGenugFuerLinie(stroke)) {
        _halteBei = null;
        stroke._lineTimer = null;
        return;
      }

      stroke._lineLocked = true;
      const pts = stroke.path || [];
      if (pts.length <= 1) return;

      /* ── Erst nach einer FORM sehen, dann die Gerade ────────────────
         Dieselbe Geste trägt beides: wer am Ende stehen bleibt, bekommt
         aus einem gemalten Kreis einen Kreis und aus allem anderen die
         Gerade, die es hier schon immer gab.

         Die Reihenfolge muss so sein. Eine geschlossene Rundung würde
         als Gerade zu einem Strich zwischen Anfang und Ende zusammen-
         fallen – also fast zu nichts, denn bei einer Form liegen die
         beiden aufeinander. Genau deshalb prüft erkenneForm() als
         Erstes, ob der Strich überhaupt geschlossen ist
         (canvas/shapeSnap.js).

         Ein Marker wird nie zur Form: mit ihm fährt man um Wörter
         herum, um sie hervorzuheben, nicht um einen Kreis zu malen. */
      const form = (!stroke.isHL && typeof InkwellsShapeSnap !== 'undefined')
        ? InkwellsShapeSnap.erkenneForm(stroke) : null;

      if (form && machDarausEinObjekt(stroke, form)) return;

      /* ═════════════════════════════════════════════════════════════
         WAS EINE RUNDE WAR, WIRD KEINE GERADE

         >>> Hier verschwanden die Striche <<<
         Gemeldet: „ich ziehe eine Linie, halte für eine Form – und die
         Linie ist weg.“ Genau das steht hier.

         Der Weg dorthin: langGenugFuerLinie lässt einen GESCHLOSSENEN
         Strich durch, ohne auf die Spanne zu sehen – richtig, denn bei
         einer Form liegen Anfang und Ende aufeinander. Erkennt
         erkenneForm() die Form dann aber NICHT (fünf Ecken statt vier,
         eine zu flache Ellipse, eine Schleife), fiel der Strich in den
         Zweig darunter: Pfad = [Anfang, Ende]. Bei einer Runde liegen
         die beiden aufeinander – aus dem ganzen Gemalten wurde ein
         Punkt von null Länge. Weg.

         Also: bleibt es eine Runde, bleibt sie stehen, wie sie gemalt
         wurde. Die Uhr wird dabei nicht festgestellt (_lineLocked bleibt
         aus) – wer weiterzieht und die Runde wieder öffnet, bekommt
         seine Gerade danach trotzdem.
         ═════════════════════════════════════════════════════════════ */
      /* Dasselbe gilt für alles, was offen, aber nicht gerade ist:
         Schrift, Bögen, Wellen bleiben, wie sie gezeichnet wurden. */
      if (istGeschlossen(stroke) || !siehtWieGeradeAus(stroke)) {
        stroke._lineLocked = false;
        _halteBei = null;
        stroke._lineTimer = null;
        return;
      }

      stroke._shapeDetected = false;
      stroke.isGeometric = false;
      const start = pts[0], end = pts.at(-1);
      stroke.path = [start, end];

      /* Der Strich liegt noch auf der Vorschau, nicht auf der Seite –
         also wird auch nur sie neu gezeichnet. Ein redrawStrokes hier
         brachte ihn ein zweites Mal auf die Seite, und beim Marker
         hiesse zweimal: doppelt so kraeftig. */
      // Ein angemeldetes Bild traegt noch die krumme Fassung – weg damit
      stopVorschau();
      stiftVorschau(stroke);
    }, LINE_HOLD_MS);
  }

  function stopLineTimer(stroke) {
    if (!stroke) return;
    clearTimeout(stroke._lineTimer);
    stroke._lineTimer = null;
  }

  /* ══════════════════════════════════════════════════════════════════
     AUS DEM GEMALTEN STRICH WIRD EIN FORM-OBJEKT

     >>> Warum ein Objekt und nicht ein glattgezogener Strich <<<
     Zuerst blieb es ein Strich mit sauberen Punkten – das schien
     bescheidener, und man konnte ihn radieren wie jedes Gekritzel.
     Gemeldet wurde genau das als Fehler: „Formen verhalten sich wie
     Linien, sie sollten sich wie Formen verhalten." Stimmt. Wer die
     Geste macht, will einen Kreis und alles, was dazugehört –
     Füllfarbe, Linienfarbe, Linienstärke, an den Ecken ziehen, drehen.
     Nichts davon kann ein Strich.

     Farbe und Strichstärke kommen aus dem STIFT, mit dem gemalt wurde.
     Alles andere wäre eine Überraschung: man hat gerade rot gezeichnet,
     und plötzlich steht dort etwas Schwarzes. Die Füllung bleibt leer –
     gemalt hat man einen Umriss.

     @returns {boolean} true, wenn daraus wirklich ein Objekt wurde
     ══════════════════════════════════════════════════════════════════ */
  const FORM_ART = { ellipse: 'ellipse', viereck: 'rect', dreieck: 'triangle' };

  function machDarausEinObjekt(stroke, form) {
    if (typeof placeObject !== 'function' || typeof uid !== 'function') return false;
    const art = FORM_ART[form.art];
    if (!art || !form.kasten) return false;

    const k = form.kasten;
    const obj = {
      id: uid(),
      kind: 'shape',
      shapeType: art,
      x: Math.round(k.x1),
      y: Math.round(k.y1),
      w: Math.max(12, Math.round(k.b)),
      h: Math.max(12, Math.round(k.h)),
      rot: 0,
      fill: 'none',
      stroke: stroke.color || '#1a1510',
      strokeWidth: Math.max(1, Math.round((stroke.width || 2) * 10) / 10),
      layer: 'front'
    };

    // Der Strich selbst hat ausgedient – an seine Stelle tritt die Form
    S.strokeHistory[page.id] = (S.strokeHistory[page.id] || []).filter(s => s !== stroke);
    stroke._wurdeForm = true;

    /* Nur S._cur weg, S.isDrawing NICHT anfassen: pointerup steigt sonst
       gleich in der ersten Zeile aus und lässt den gefangenen Zeiger und
       den vorübergehend gewechselten Modus stehen. Mit S._cur = null
       läuft es normal durch und überspringt alles, was einen Strich
       bräuchte – gezeichnet wird ab jetzt trotzdem nichts mehr, denn
       jede Bewegung fragt vorher nach S._cur. */
    S._cur = null;

    (page.objects || (page.objects = [])).push(obj);
    page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id] || []));

    clearLiveCanvas();
    redrawStrokes(canvas, S.strokeHistory[page.id]);
    placeObject(objLayer, obj, page);

    /* Die Spitze ist noch unten – ab jetzt bestimmt sie die Groesse
       (siehe der Kasten bei _formZieht und ziehFormWeiter). Als
       Ausgangsabstand gilt die Stelle, an der stillgehalten wurde; sie
       steht in _halteBei, weil genau sie die Uhr hat ablaufen lassen. */
    const spitze = _halteBei || (stroke.path && stroke.path.at(-1));
    const mx = obj.x + obj.w / 2, my = obj.y + obj.h / 2;
    _formZieht = {
      obj, cx: mx, cy: my,
      startW: obj.w, startH: obj.h,
      startAbstand: Math.max(FORM_MIN_ABSTAND,
        spitze ? Math.hypot(spitze.x - mx, spitze.y - my) : FORM_MIN_ABSTAND),
      geaendert: false
    };

    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
    return true;
  }

  /**
   * Die eben entstandene Form auf den Abstand zur Spitze bringen.
   *
   * @param {{x:number,y:number}} c  Stelle der Spitze, in Seiten-Pixeln
   * @returns {boolean} true, solange eine Form am Zeiger haengt
   */
  function ziehFormWeiter(c) {
    const z = _formZieht;
    if (!z) return false;

    const abstand = Math.max(FORM_MIN_ABSTAND, Math.hypot(c.x - z.cx, c.y - z.cy));
    /* Nach oben und unten begrenzt: ein Faktor von 30 waere eine Form,
       die das Blatt zehnmal ueberdeckt, einer von 0,02 ein Staubkorn. */
    const faktor = Math.min(6, Math.max(0.2, abstand / z.startAbstand));

    const o = z.obj;
    const nw = Math.max(12, Math.round(z.startW * faktor));
    const nh = Math.max(12, Math.round(z.startH * faktor));
    if (nw === o.w && nh === o.h) return true;

    o.w = nw; o.h = nh;
    o.x = Math.round(z.cx - nw / 2);
    o.y = Math.round(z.cy - nh / 2);
    // Aus der Mitte heraus gewachsen kann sie ueber den Rand geraten
    if (typeof haltAufBlatt === 'function') haltAufBlatt(o, page);
    z.geaendert = true;

    const wrap = objLayer && objLayer.querySelector(
      '.obj-wrap[data-objid="' + CSS.escape(String(o.id)) + '"]');
    if (wrap) {
      wrap.style.left = o.x + 'px';
      wrap.style.top = o.y + 'px';
      wrap.style.width = o.w + 'px';
      wrap.style.height = o.h + 'px';
    }
    return true;
  }

  /** Die Spitze hebt ab: was gewachsen ist, gilt und geht an die anderen. */
  function beendeFormZug() {
    const z = _formZieht;
    _formZieht = null;
    if (!z) return;
    if (!z.geaendert) return;
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    if (typeof noteObjectChanged === 'function') noteObjectChanged();
  }

  function coords(e) {
    const r = seitenRect();
    const pw = page.w || CFG.PAGE_W;
    const ph = page.h || CFG.PAGE_H;
    const scaleX = pw / r.width, scaleY = ph / r.height;
    /* Druck nur vom Stift. Eine gedrückte Maustaste meldet immer 0,5, ein
       Touchscreen je nach Treiber irgendetwas Zufälliges – als Strichbreite
       (core/inkSvg.js, StrichForm) wäre das ein Zittern ohne Absicht. */
    const druck = typeof stiftDruckAn !== 'function' || stiftDruckAn();
    const p = (druck && e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
    return { x: (e.clientX - r.left) * scaleX, y: (e.clientY - r.top) * scaleY, p };
  }

  /* ── Am Lineal einrasten ─────────────────────────────────────────────
     Ein echtes Lineal lässt den Stift nicht los, nur weil die Hand einen
     Millimeter abrutscht – es ist eine Kante, an der er anliegt. Genau das
     fehlte: gemessen wurde bei jeder Bewegung neu, und einen Pixel neben
     der Schwelle zeichnete es wieder frei.

     Deshalb zwei Schwellen statt einer:
       · FASSEN – so nah muss man kommen, damit es überhaupt greift
       · LOSLASSEN – so weit muss man weg, damit es wieder freigibt
     Dazwischen bleibt der Strich an der Kante, auch wenn die Hand wandert.
     Das ist dieselbe Hysterese, die auch ein Schalter braucht, damit er
     nicht flattert. */
  const RULER_FASSEN = 14;      // CSS-Pixel
  const RULER_LOSLASSEN = 48;   // CSS-Pixel

  /**
   * Punkt an der Lineal-Kante einrasten lassen.
   *
   * @param {{x:number,y:number,p:number}} pt  Punkt in Seiten-Koordinaten
   * @param {{x:number,y:number,winkel:number,w:number,h:number}} rs
   *        Lineal-Zustand in Bildschirm-Koordinaten (von getRulerState)
   * @param {HTMLCanvasElement} canvas
   * @param {object} page   { w, h }
   * @param {boolean} klebt ob der Strich gerade schon an der Kante liegt
   * @returns {null|{x:number,y:number,p:number}} eingerasteter Punkt oder null
   */
  function snapToRuler(pt, rs, canvas, page, klebt) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const scaleX = (page.w || CFG.PAGE_W) / r.width;
    const scaleY = (page.h || CFG.PAGE_H) / r.height;

    // Bildschirm → Seite: Umkehrung von coords()
    function toPage(sx, sy) {
      return { x: (sx - r.left) * scaleX, y: (sy - r.top) * scaleY };
    }

    const rad = (rs.winkel * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const cx = rs.x + rs.w / 2;   // Lineal-Mitte (Bildschirm)
    const cy = rs.y + rs.h / 2;

    // Zwei Punkte einer Kante um den Mittelpunkt drehen
    function kante(sx1, sy1, sx2, sy2) {
      const rx1 = sx1 - cx, ry1 = sy1 - cy;
      const rx2 = sx2 - cx, ry2 = sy2 - cy;
      const dx1 = rx1 * cos - ry1 * sin;
      const dy1 = rx1 * sin + ry1 * cos;
      const dx2 = rx2 * cos - ry2 * sin;
      const dy2 = rx2 * sin + ry2 * cos;
      return { a: toPage(cx + dx1, cy + dy1), b: toPage(cx + dx2, cy + dy2) };
    }

    const schwell = (klebt ? RULER_LOSLASSEN : RULER_FASSEN) * scaleX;

    const kanten = [
      kante(rs.x, rs.y, rs.x + rs.w, rs.y),                 // obere Kante
      kante(rs.x, rs.y + rs.h, rs.x + rs.w, rs.y + rs.h)    // untere Kante
    ];

    let beste = null, besteDist = Infinity;

    for (const k of kanten) {
      const dx = k.b.x - k.a.x, dy = k.b.y - k.a.y;
      const len2 = dx * dx + dy * dy;
      if (len2 < 0.001) continue;

      /* KEINE Klammerung auf die Strecke: die Kante wirkt als unendliche
         Gerade. Sonst hörte das Einrasten am Ende des Lineals auf und die
         Punkte stauten sich an der Ecke – ein Strich über das Lineal
         hinaus knickte dort ab. */
      const t = ((pt.x - k.a.x) * dx + (pt.y - k.a.y) * dy) / len2;
      const projX = k.a.x + t * dx;
      const projY = k.a.y + t * dy;
      const dist = Math.hypot(pt.x - projX, pt.y - projY);

      if (dist < schwell && dist < besteDist) {
        besteDist = dist;
        beste = { x: projX, y: projY, p: pt.p };
      }
    }

    return beste;
  }

  /* ══════════════════════════════════════════════════════════════════
     WIE EINE SCHLINGE AUSSIEHT

     Nicht wie ein Strich: gestrichelte Kante und blass gefülltes Inneres
     – dieselbe Sprache, die jedes Auswahlwerkzeug spricht, und man sieht
     schon beim Ziehen, was drin liegen wird.

     >>> Warum auf der Vorschau-Fläche <<<
     Sie liegt über der Zeichenfläche und wird beim Abheben weggeworfen.
     Damit muss nichts zurückgenommen werden, und die Seite selbst bekommt
     von der Schlinge nie etwas zu sehen. Ihre 38 % Deckkraft gelten dem
     Marker; für die Schlinge wird sie auf voll gestellt (die Fläche
     entsteht für jeden Strich neu, ein Zurücksetzen erübrigt sich).

     Gefüllt wird die GESCHLOSSENE Form, gestrichelt nur der wirklich
     gezogene Weg – die Sehne zurück zum Anfang zu malen sähe aus wie
     ein Strich, den man nicht gezogen hat.
     ══════════════════════════════════════════════════════════════════ */
  function maleLasso(stroke) {
    const pts = stroke.path;
    if (!pts || !pts.length) return;
    const pw = page.w || CFG.PAGE_W, ph = page.h || CFG.PAGE_H;
    const lctx = getLiveCtx(div, pw, ph);
    setLiveOpacity(1);
    lctx.clearRect(0, 0, pw, ph);

    const weg = ctx2 => {
      ctx2.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx2.lineTo(pts[i].x, pts[i].y);
    };

    lctx.save();
    lctx.beginPath();
    weg(lctx);
    lctx.closePath();
    lctx.fillStyle = 'rgba(140,140,155,.16)';
    lctx.fill();

    lctx.beginPath();
    weg(lctx);
    lctx.setLineDash([8, 6]);
    lctx.lineWidth = 1.6;
    lctx.lineJoin = 'round';
    lctx.lineCap = 'round';
    lctx.strokeStyle = 'rgba(60,60,75,.8)';
    lctx.stroke();
    lctx.restore();
  }

  /**
   * Ein Fingertipp auf ein Bild, eine Form oder eine Formel: auswählen.
   *
   * Mit gewähltem Zeichenwerkzeug nehmen Objekte keine Zeiger an
   * (ui/toolbar.js, applyMode) – der Finger malte also über sie hinweg.
   * „Entweder male ich die ganze Zeit, oder ich muss ganz genau den Rand
   * der Form treffen": das Zweite galt in der Zeigerstellung, wo eine
   * Ellipse ohne Füllung nur aus ihrem Umriss besteht. Beides erledigt
   * sich hier – gefragt wird das Rechteck des Objekts (canvas/objects.js,
   * objectAt), und danach steht das Werkzeug auf dem Zeiger.
   *
   * @returns {boolean} ob der Tipp als Auswahl verbraucht wurde
   */
  function tippAufObjekt(e) {
    if (S.readOnly || typeof window.objectAt !== 'function') return false;
    const wrap = window.objectAt(div, e.clientX, e.clientY);
    if (!wrap) return false;
    if (S.mode !== 'cursor') switchMode('cursor');
    wrap._beginObjInteraction(e);
    unterdrueckeTextTipp();
    return true;
  }

  /**
   * Ein Fingertipp auf geschriebenen Text: dorthin gehört die Marke.
   *
   * >>> Warum das hier stehen muss <<<
   * In der Zeigerstellung erledigt das der Browser von selbst – der Tipp
   * landet auf .j-text, und dort gehört er hin. Sobald aber ein
   * Zeichenwerkzeug gewählt ist, liegt die Zeichenfläche darüber und
   * fängt ihn ab: mit dem Finger liess sich dann in keine Zeile mehr
   * tippen, nur noch mit der Maus. Genau so wurde es gemeldet, und zwar
   * unmittelbar nachdem der Stift anfing, das Werkzeug selbst
   * umzustellen – seither ist das der Normalfall, nicht die Ausnahme.
   *
   * Nur auf WIRKLICH geschriebenem Text (isFreeEditorAreaClick), sonst
   * käme bei jedem Punkt, den jemand malen will, die Tastatur hoch.
   *
   * @returns {boolean} ob der Tipp als Schreibmarke verbraucht wurde
   */
  function tippAufText(e) {
    if (S.readOnly) return false;
    if (isFreeEditorAreaClick(e.clientX, e.clientY)) return false;
    activateTextEditingAt(e.clientX, e.clientY, false);
    return true;
  }

  /** Nimmt den eben gezogenen Strich wieder aus der Seite heraus. */
  function nimmStrichZurueck(stroke) {
    S.strokeHistory[page.id] = (S.strokeHistory[page.id] || []).filter(s => s !== stroke);
  }

  /** Wie weit ist der Strich gewandert? Darunter war es ein Tipp. */
  function spannweite(stroke) {
    const pts = (stroke && stroke.path) || [];
    if (pts.length < 2) return 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return Math.hypot(maxX - minX, maxY - minY);
  }

  /** Einen Punkt am Lineal ausrichten und den Klebe-Zustand fortschreiben. */
  function amLinealAusrichten(c, canvas, page) {
    const rs = window.getRulerState && window.getRulerState();
    if (!rs) { S._rulerKlebt = false; return c; }
    const s = snapToRuler(c, rs, canvas, page, S._rulerKlebt);
    S._rulerKlebt = !!s;
    return s || c;
  }

  /* ══════════════════════════════════════════════════════════════════
     DER LAUFENDE STRICH WIRD IN EINEM ZUG GEZEICHNET

     >>> Warum die duenne Linie pixelig aussah <<<
     Gemeldet: „mit einer ganz duennen Einstellung sieht das Geschriebene
     komisch aus, so pixelig." Der Grund stand in liveDrawIncr: bei jeder
     Bewegung wurde nur das NEUE Stueck auf die Seite gemalt, ueber das
     vorige hinweg. Die Kantenglaettung deckt sich dabei jedes Mal mit
     sich selbst – dieselben Randpixel bekommen zwei, drei, vier Anstriche
     und laufen voll. Bei 1,2 px Strichbreite ist der Rand fast der ganze
     Strich: er wird fleckig, dicker als bestellt und ausgefranst.

     Und er BLIEB so. redrawStrokes lief beim Abheben nur fuer Marker und
     Radierer; die zusammengestueckelte Fassung stand also auf der Seite,
     bis irgendetwas anderes sie neu zeichnete – ein Zoom, ein Blaettern.
     Danach sah derselbe Strich ploetzlich sauber aus.

     Jetzt entsteht der laufende Strich auf der VORSCHAU-Flaeche, und zwar
     jedes Bild als EIN Pfad von Anfang bis Ende: eine Glaettung, keine
     Ueberdeckung. Beim Abheben wird die Flaeche geleert und die Seite
     einmal richtig neu gezeichnet – was man beim Schreiben sieht, ist
     damit genau das, was stehen bleibt.
     ══════════════════════════════════════════════════════════════════ */
  function stiftVorschau(stroke, vorhersage) {
    if (!stroke) return;
    const pw = page.w || CFG.PAGE_W;
    const ph = page.h || CFG.PAGE_H;
    const lctx = getLiveCtx(div, pw, ph);
    // Die 38 % gehoeren dem Marker; alles andere deckt
    setLiveOpacity(stroke.isHL ? 0.38 : 1);

    /* ── Geleert wird nur, wo etwas stand ──────────────────────────
       Hier stand clearRect ueber das ganze Blatt. Bei zwei- bis
       dreifacher Bildpunktdichte sind das gut acht Millionen Punkte –
       je Bild, und das neben dem Zeichnen des Strichs selbst. Genau
       diese Sorte Arbeit macht sich als Nachlaufen der Spitze
       bemerkbar, und je laenger man schreibt, desto mehr.

       Gemerkt wird deshalb der Kasten, in dem zuletzt gezeichnet
       wurde; geleert wird er und sonst nichts. Ein Kasten reicht: auf
       der Vorschau liegt immer nur EIN Strich. */
    const alt = stroke._vorschauKasten;
    if (alt) lctx.clearRect(alt.x, alt.y, alt.w, alt.h);

    /* Die vorhergesagten Punkte werden nur GEZEICHNET, nicht behalten:
       angehaengt, gezeichnet, wieder abgeschnitten. Was gespeichert
       wird, ist ausschliesslich das, was die Hand wirklich getan hat. */
    const dazu = (vorhersage?.length) ? vorhersage : null;
    if (dazu) for (const p of dazu) stroke.path.push(p);
    try {
      lctx.save();
      applyStrokeStyles(lctx, stroke);
      traceStrokePath(lctx, stroke);
      lctx.restore();
      stroke._vorschauKasten = strichKasten(stroke, pw, ph);
    } finally {
      if (dazu) stroke.path.length -= dazu.length;
    }
  }

  /** Der Kasten um einen Strich, mit Platz fuer Strichbreite und Kanten. */
  function strichKasten(stroke, pw, ph) {
    const pts = stroke.path;
    if (!pts || !pts.length) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const p of pts) {
      if (p.x < x1) x1 = p.x;
      if (p.x > x2) x2 = p.x;
      if (p.y < y1) y1 = p.y;
      if (p.y > y2) y2 = p.y;
    }
    // Die halbe Strichbreite plus zwei Punkte fuer die Kantenglaettung –
    // mit Druck kann der Strich anschwellen (StrichForm, DICKSTE_ANTEIL)
    const luft = (stroke.width || 2) + 2;
    x1 = Math.max(0, Math.floor(x1 - luft));
    y1 = Math.max(0, Math.floor(y1 - luft));
    x2 = Math.min(pw, Math.ceil(x2 + luft));
    y2 = Math.min(ph, Math.ceil(y2 + luft));
    return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1) };
  }

  /* ══════════════════════════════════════════════════════════════════
     EIN BILD, EIN STRICH

     >>> Gemeldet: „oft kommt die Zeichnung spaeter, als ich sie
     geschrieben habe" <<<
     Ein Stift meldet sich 120- bis 240-mal je Sekunde, der Bildschirm
     zeigt 60 Bilder. Die ueberzaehligen Meldungen haengt der Browser an
     ein pointermove an (getCoalescedEvents) – das wurde hier schon
     richtig abgeholt. Ausgeliefert werden die Buendel aber trotzdem
     oefter als einmal je Bild, und JEDES zeichnete die ganze Vorschau
     neu. Zwei bis vier vollstaendige Zeichnungen fuer ein einziges
     Bild: die letzte sieht man, die davor sind verlorene Zeit – und
     genau diese Zeit fehlt der Spitze.

     Die Punkte werden deshalb weiterhin bei JEDER Meldung angehaengt
     (nichts geht verloren), gezeichnet wird aber erst, wenn der
     Browser das naechste Bild anfordert.
     ══════════════════════════════════════════════════════════════════ */
  let _vorschauBild = 0, _vorschauStrich = null, _vorschauPunkte = null;

  function planeVorschau(stroke, vorhersage) {
    _vorschauStrich = stroke;
    _vorschauPunkte = vorhersage || null;
    if (_vorschauBild) return;
    _vorschauBild = requestAnimationFrame(() => {
      _vorschauBild = 0;
      const s = _vorschauStrich;
      _vorschauStrich = null;
      // Zwischenzeitlich abgehoben oder abgebrochen: nichts mehr zu malen
      if (!s || S._cur !== s) return;
      stiftVorschau(s, _vorschauPunkte);
      _vorschauPunkte = null;
    });
  }

  /** Vor dem Leeren der Flaeche: ein angemeldetes Bild darf nicht mehr kommen. */
  function stopVorschau() {
    if (_vorschauBild) cancelAnimationFrame(_vorschauBild);
    _vorschauBild = 0;
    _vorschauStrich = null;
    _vorschauPunkte = null;
  }

  /* ══════════════════════════════════════════════════════════════════
     EIN STÜCK VORAUS – SO HOLT WORD DIE TINTE AN DIE SPITZE

     Zwischen dem Aufsetzen der Spitze und dem Bild auf dem Schirm liegen
     immer ein paar Millisekunden: melden, rechnen, zeichnen, anzeigen.
     Ganz wegbekommt sie niemand. Windows Ink und OneNote machen deshalb
     etwas anderes – sie RATEN, wo die Spitze im nächsten Augenblick sein
     wird, und malen schon einmal bis dorthin. Der Strich holt die Spitze
     damit ein, obwohl die Rechnerei genauso lange dauert wie vorher.

     Chromium rechnet dieselbe Vorhersage aus und legt sie an jedes
     pointermove (getPredictedEvents). Sie kostet uns also nichts als das
     Abholen.

     >>> Warum nur zwei Punkte und nur bei Tempo <<<
     Geraten wird an einer Kurve zwangsläufig zu weit; je weiter voraus,
     desto mehr. Zwei Punkte sind gut eine Sechzigstelsekunde – genug,
     um es zu merken, zu wenig, um daneben zu liegen. Und wer langsam
     zieht, hat gar keinen Rückstand zu verstecken: dort wäre die
     Vorhersage nur ein Zappeln an der Spitze. Sie bleibt deshalb aus,
     solange sich wenig bewegt.

     Falsch geraten ist billig: der nächste Durchlauf leert die Fläche
     und zeichnet neu, und in den Strich selbst kommt nie ein geratener
     Punkt (siehe stiftVorschau).
     ══════════════════════════════════════════════════════════════════ */
  const VORHERSAGE_MAX = 2;
  const VORHERSAGE_AB_TEMPO = 1.5;   // Seiten-Pixel je Meldung

  function vorhergesagtePunkte(e, stroke) {
    if (typeof e.getPredictedEvents !== 'function') return null;
    if (stroke._lineLocked || stroke.isEraser) return null;

    /* ── Am Lineal wird nicht geraten ─────────────────────────────────
       Zwei Gruende. Der Strich liegt dort ohnehin auf einer Kante, ein
       Stueck voraus sieht also genauso aus wie das Stueck davor. Und
       amLinealAusrichten fuehrt nebenbei Buch darueber, ob der Strich
       gerade an der Kante KLEBT (S._rulerKlebt) – ein geratener Punkt
       wuerde in diesem Buch stehen wie ein echter und die Hysterese
       durcheinanderbringen, die genau das verhindern soll. */
    if (window.getRulerState && window.getRulerState()) return null;

    const pts = stroke.path;
    if (pts.length < 2) return null;
    const a = pts[pts.length - 2], b = pts.at(-1);
    if (Math.hypot(b.x - a.x, b.y - a.y) < VORHERSAGE_AB_TEMPO) return null;

    let roh;
    try { roh = e.getPredictedEvents(); } catch (err) { return null; }
    if (!roh || !roh.length) return null;

    const raus = [];
    for (let i = 0; i < roh.length && raus.length < VORHERSAGE_MAX; i++) {
      const c = coords(roh[i]);
      raus.push({ x: c.x, y: c.y, p: c.p });
    }
    return raus.length ? raus : null;
  }

  /* ══════════════════════════════════════════════════════════════════
     AUS ZITTERN WIRD SCHRIFT

     Zwei kleine Handgriffe, die zusammen den Unterschied machen zwischen
     „gescanntem Gekritzel" und dem, was Word und OneNote aus derselben
     Hand machen:

     1. WAS ZU NAH LIEGT, KOMMT NICHT DAZU. Eine ruhig gehaltene Spitze
        meldet 240-mal je Sekunde eine Stelle, die sich um Bruchteile
        eines Pixels bewegt hat. Diese Punkte tragen nichts bei – sie
        machen die Kurve nur unruhig und den Strich lang.

     2. DER VORLETZTE PUNKT RUECKT ZU SEINEN NACHBARN. Ein leichter
        Mittelwert (1:2:1) nimmt das Zittern heraus, das jede Hand hat.
        Der Druck wird genauso gemittelt – sonst flackerte die Breite.

     3. UND EINEN PUNKT DAHINTER NOCH EINMAL. Gemeldet: „nicht so smooth
        wie in Word". Ein einziger Durchgang liess bei langsamer Schrift
        noch sichtbare Wellen stehen; zwei hintereinander wirken wie ein
        Mittel über fünf Punkte (1:4:6:4:1) und kommen dem nahe, was
        Windows Ink mit seiner Kurvenanpassung (FitToCurve) erreicht.
        Die Spitze bleibt davon unberührt – der zweite Durchgang fasst
        nur Punkte an, die schon zwei Meldungen alt sind.

     >>> Warum der VORLETZTE und nicht der letzte <<<
     Der letzte Punkt ist die Stelle, an der die Spitze GERADE steht.
     Wer den verschiebt, laesst den Strich hinter dem Stift herlaufen –
     und genau darueber wurde schon einmal geklagt. Der vorletzte liegt
     bereits fest, ihn zurechtzuruecken sieht niemand als Verzoegerung.
     Jeder Punkt wird je Durchgang genau einmal angefasst, nicht bei jeder
     Bewegung erneut: sonst wanderte die Schrift mit der Zeit in sich
     zusammen.
     ══════════════════════════════════════════════════════════════════ */
  const PUNKT_MIN_ABSTAND = 0.6;   // Bildschirm-Pixel

  function weitGenugWeg(pts, c) {
    const letzter = pts.at(-1);
    if (!letzter) return true;
    const zoom = (typeof getZoom === 'function' ? getZoom() : 1) || 1;
    const schwelle = PUNKT_MIN_ABSTAND / zoom;
    return Math.hypot(c.x - letzter.x, c.y - letzter.y) >= schwelle;
  }

  function glaetteVorletzten(pts) {
    const n = pts.length;
    if (n < 3) return;
    mittle(pts[n - 3], pts[n - 2], pts[n - 1]);
    if (n >= 4) mittle(pts[n - 4], pts[n - 3], pts[n - 2]);
  }

  function mittle(a, b, c) {
    b.x = (a.x + 2 * b.x + c.x) / 4;
    b.y = (a.y + 2 * b.y + c.y) / 4;
    if (Number.isFinite(a.p) && Number.isFinite(b.p) && Number.isFinite(c.p)) {
      b.p = (a.p + 2 * b.p + c.p) / 4;
    }
  }

  /**
   * Einen Strich beginnen – mit Stift, Maus oder Finger.
   *
   * Hiess handlePenStart und lief nur fuer den Stift. Gezeichnet wird
   * inzwischen mit allem, was der Nutzer dafuer nimmt; welches Geraet
   * ueberhaupt hierher kommt, entscheidet der Verteiler unten.
   */
  function handleDrawStart(e) {
    // Fremdes Dokument ohne Bearbeitungsrecht: der Stift schreibt nicht.
    // Ohne diese Bremse landeten die Striche zwar nur lokal, wären aber
    // sichtbar – und wirkten dadurch wie eine gespeicherte Änderung.
    if (S.readOnly) return;

    // Ein neuer Strich beendet einen offen gebliebenen Form-Zug
    beendeFormZug();

    const radiert = istRadierTaste(e);
    const lasso = !radiert && istLassoTaste(e);

    if (radiert) {
      if (S.mode !== 'eraser') { S._restoreMode = S.mode; switchMode('eraser'); }
    } else if (S._restoreMode) {
      S._restoreMode = null;
    }
    S._drawPointerId = e.pointerId;
    // Ein Strich der Hand wird verworfen, sobald der Stift kommt (app.js)
    S._drawPointerTyp = e.pointerType;
    // Wer den Strich beendet, wenn das Abheben anderswo ankommt (unten)
    S._strichAbheben = strichAbheben;
    _strichAnfang = performance.now();
    /* Eine Auswahl aus einer vorigen Schlinge gilt nur, bis wieder
       gezeichnet wird – sonst bliebe ihr Rahmen als Fremdkörper stehen,
       während schon der nächste Strich entsteht. */
    if (typeof window.deselectStroke === 'function') window.deselectStroke();
    e.preventDefault();
    /* Gefangen wird an der SEITE, nicht am getroffenen Element. Der Stift
       setzt aus der Zeigerstellung heraus auf dem Textfeld auf, und das
       stellen wir gleich darauf auf pointer-events: none – ein Fang daran
       waere heikel. Die Seite traegt ohnehin die Hoerer fuer Bewegung und
       Abheben. */
    try { div.setPointerCapture(e.pointerId); } catch (err) { /* Zeiger schon weg */ }
    textDiv.style.pointerEvents = 'none';
    textDiv.dataset.ph = '';
    setActivePg(page.id);
    /* Auch der ERSTE Punkt gehört ans Lineal. Ohne das setzte der Strich
       daneben an, und bei einer festgestellten Geraden hing die ganze
       Linie an diesem schiefen Anfang. */
    S._rulerKlebt = false;
    const c = amLinealAusrichten(coords(e), canvas, page);
    S.isDrawing = true;
    _ohneDruckSeit = null;    // eine Frist vom vorigen Strich gilt nicht weiter
    // Zustand vor dem Strich sichern – ein Strich ist ein Rückgängig-Schritt
    pushPageHistory(page);
    /* ══════════════════════════════════════════════════════════════
       DIE SCHLINGE IST KEIN STRICH

       Sie kommt gar nicht erst in die Seite: gemalt wird sie auf der
       Vorschau-Fläche (maleLasso), und beim Abheben bleibt von ihr
       nichts als die Auswahl. So kann sie auch nirgends versehentlich
       mitgespeichert oder mitgezeichnet werden.
       ══════════════════════════════════════════════════════════════ */
    if (lasso) {
      S._cur = baueLassoStrich(c);
      maleLasso(S._cur);
      return;
    }
    /* Der Radierer legt keinen eigenen Strich mehr an, er zerschneidet
       die getroffenen (siehe radiereBei). S._cur hält nur fest, wo er
       zuletzt war und ob er etwas erwischt hat – in die Seite kommt er
       nicht. */
    if (S.mode === 'eraser' && S.eraser.type === 'pixel') {
      if (!S.strokeHistory[page.id]) S.strokeHistory[page.id] = [];
      S._cur = { isEraser: true, path: [{ x: c.x, y: c.y }], _radiert: false };
      radiereBei(c, c, page, canvas);
      return;
    }
    /* Der Strich-Radierer wirkt schon beim Aufsetzen. Bisher brauchte er eine
       Bewegung: Antippen löschte nichts, hinterliess aber einen leeren
       Rückgängig-Schritt. */
    if (S.mode === 'eraser') {
      if (!S.strokeHistory[page.id]) S.strokeHistory[page.id] = [];
      S._strichRadierer = { traf: false };
      strokeErase(c, page, canvas);
      return;
    }
    if (S.mode !== 'eraser') {
      if (!S.strokeHistory[page.id]) S.strokeHistory[page.id] = [];
      const stroke = buildStroke(c);
      S.strokeHistory[page.id].push(stroke); S._cur = stroke;
      _halteBei = null;
      armLineTimer(stroke, c);
      // Alles entsteht auf der Vorschau (stiftVorschau)
      stiftVorschau(stroke);
    }
  }

  /* ══════════════════════════════════════════════════════════════════
     MARKIEREN DARF NEBEN DEM TEXT ANFANGEN

     >>> Gemeldet: „wenn man nicht genau auf den Anfang des Textes
     klickt, wird nichts ausgewaehlt" <<<
     Und die Vermutung dazu stimmte: es lag ausserhalb des Textfeldes.
     .j-text ist die Textspalte, nicht die Seite – links davon liegen
     72 Pixel Rand, rechts 32, oben und unten noch mehr. Wer eine Zeile
     markieren will, setzt aber genau dort an: im Rand daneben, und
     zieht dann quer darueber.

     Der Browser markiert nur, wenn der Druck IM bearbeitbaren Feld
     angefangen hat. Im Rand fing er also nie an, und es sah aus, als
     muesse man das erste Zeichen auf den Punkt treffen.

     Das Ziehen wird deshalb selbst gefuehrt. Anfangs nur von dort, im
     Text blieb es beim Browser – inzwischen auch dort, siehe IN
     LESERICHTUNG weiter unten.

     >>> Der Punkt wird in die Spalte hineingeschoben <<<
     Ein Punkt im Rand gehoert zu keinem Zeichen. Statt dort aufzugeben,
     wird er auf die naechste Stelle INNERHALB der Spalte geklemmt – und
     das ist genau die Stelle, die man meint: links vom Text der
     Zeilenanfang, rechts davon das Zeilenende, unterhalb das Ende des
     Textes.

     >>> Und auch IN der Spalte, neben dem Zeilenende <<<
     Gemeldet ein zweites Mal: „man muss genau beim letzten Zeichen
     sein". Rechts neben einer kurzen Zeile, zwischen frei stehenden
     Absaetzen oder unter dem Text liegt der Druck zwar im Feld, aber auf
     keinem Zeichen – und genau dort bricht der mousedown-Hoerer unten den
     Browser ab, damit er die Marke nicht an den Anfang setzt. Mit der
     Marke fiel dabei das Markieren weg. Von dort fuehrt das Ziehen jetzt
     ebenfalls dieser Lauf (siehe den pointerdown-Hoerer an textDiv).

     Der Treffertest hilft dort nicht weiter: neben einem frei stehenden
     Absatz antwortet er mit „das Feld selbst, Stelle N", und das ist
     irgendwo. Gefragt wird dann die naechste geschriebene Zeile – wie
     beim Setzen der Marke (canvas/text.js, placeCaretAnywhere).
     ══════════════════════════════════════════════════════════════════ */
  const MARKIER_WEG = 4;      // so weit muss der Zeiger, damit es zaehlt
  let _markieren = null;

  /* Eine Stelle, von der aus sich markieren laesst: im Text, aber weder
     das Feld selbst noch der Absatz, den der Klick eben erst angelegt hat
     – der verschwindet, sobald gezogen wird. */
  function markierbareStelle(knoten) {
    if (!knoten || knoten === textDiv || !textDiv.contains(knoten)) return false;
    for (let n = knoten; n && n !== textDiv; n = n.parentNode) {
      if (n[VORLAEUFIG]) return false;
    }
    return true;
  }

  /* ══════════════════════════════════════════════════════════════════
     IN LESERICHTUNG, ZEILE FUER ZEILE

     >>> Gemeldet: „markiere ich Woerter auf verschiedenen Hoehen von
     unten nach oben, springt die Markierung auf andere Woerter" <<<
     Gemessen waren es zwei Dinge:

       · Der Treffertest des Browsers weiss ueber leerer Flaeche nichts.
         Die Markierung blieb stehen, solange der Zeiger zwischen den
         Absaetzen war – neun Schritte lang „unten rec" – und sprang dann.
       · Eine Markierung reicht im DOM von hier bis dort, und freie
         Absaetze stehen dort in der Reihenfolge ihres Anlegens. Nach
         „unten rechts" angelegt, kam „oben links" sofort mit
         („htsoben "), obwohl dazwischen die halbe Seite lag.

     Gesucht wird die Stelle deshalb selbst: erst die REIHE, die dem
     Zeiger senkrecht am naechsten liegt, in ihr die Zeile, die ihm
     waagerecht am naechsten liegt, und darin die Stelle im Wort. Sobald
     gezogen wird, stehen die freien Absaetze im DOM in Leserichtung
     (canvas/text.js, freieAbsaetzeInLeserichtung).

     Gilt fuer JEDES Ziehen mit der Maus, auch fuer das auf einem Zeichen
     angefangene: der Browser liess sich mitten im Zug nicht mehr
     ablösen, und zwei, die dieselbe Markierung setzen, zappeln.
     ══════════════════════════════════════════════════════════════════ */

  /** Alle geschriebenen Zeilen, bezogen auf das Textfeld. */
  function messeZeilen() {
    const r = textDiv.getBoundingClientRect();
    const zeilen = [];
    const bereich = document.createRange();
    const lauf = document.createTreeWalker(textDiv, NodeFilter.SHOW_TEXT);
    for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
      if (!n.nodeValue || !n.nodeValue.trim() || !markierbareStelle(n)) continue;
      bereich.selectNodeContents(n);
      for (const rc of bereich.getClientRects()) {
        if (rc.width <= 1) continue;
        zeilen.push({ knoten: n, l: rc.left - r.left, r: rc.right - r.left,
                      o: rc.top - r.top, u: rc.bottom - r.top });
      }
    }
    return zeilen;
  }

  /**
   * Die Stelle, die einem Punkt in Leserichtung entspricht.
   * Die Zeilen stehen relativ zum Feld – gerollt werden darf dazwischen.
   */
  function stelleInLeserichtung(x, y, zeilen) {
    if (typeof document.caretRangeFromPoint !== 'function') return null;
    const r = textDiv.getBoundingClientRect();
    const lx = x - r.left, ly = y - r.top;
    let beste = null, besteDy = Infinity, besteDx = Infinity;
    for (const z of zeilen) {
      const dy = ly < z.o ? z.o - ly : (ly > z.u ? ly - z.u : 0);
      const dx = lx < z.l ? z.l - lx : (lx > z.r ? lx - z.r : 0);
      // Erst die Reihe, dann in ihr die naechste Zeile
      if (dy < besteDy - 1 || (dy <= besteDy + 1 && dx < besteDx)) {
        beste = z; besteDy = dy; besteDx = dx;
      }
    }
    if (!beste || !beste.knoten.isConnected) return null;

    const rc = { left: beste.l + r.left, right: beste.r + r.left,
                 top: beste.o + r.top, bottom: beste.u + r.top };
    let rg = null;
    try {
      rg = document.caretRangeFromPoint(
        Math.min(Math.max(x, rc.left + 1), rc.right - 1), (rc.top + rc.bottom) / 2);
    } catch (err) { rg = null; }
    if (rg && markierbareStelle(rg.startContainer)) return rg;

    // Der Treffertest kommt nicht durch (fremde Marken darueber) – messen
    const stelle = _stelleInZeile(beste.knoten, rc, x);
    if (stelle === null) return null;
    rg = document.createRange();
    rg.setStart(beste.knoten, stelle);
    rg.collapse(true);
    return rg;
  }

  function markiereBis(m) {
    const ziel = stelleInLeserichtung(m.x, m.y, m.zeilen);
    const sel = window.getSelection();
    if (!ziel || !sel || !m.node.isConnected) return;
    try { sel.setBaseAndExtent(m.node, m.offset, ziel.startContainer, ziel.startOffset); }
    catch (err) { randMarkierenAbbrechen(); }
  }

  /* Am Rand des Rahmens rollt es weiter. Das hat bisher der Browser
     getan, solange das Ziehen im Text ihm gehoerte. */
  function rolleBeimMarkieren(m) {
    if (m.rollBild) return;
    const schritt = () => {
      m.rollBild = 0;
      const sc = E('pg-scroll');
      if (_markieren !== m || !sc) return;
      const r = sc.getBoundingClientRect();
      const RAND = 24;
      let d = 0;
      if (m.y < r.top + RAND) d = m.y - (r.top + RAND);
      else if (m.y > r.bottom - RAND) d = m.y - (r.bottom - RAND);
      if (!d) return;
      const vorher = sc.scrollTop;
      sc.scrollTop += Math.max(-30, Math.min(30, d / 2));
      if (sc.scrollTop === vorher) return;
      markiereBis(m);
      m.rollBild = requestAnimationFrame(schritt);
    };
    m.rollBild = requestAnimationFrame(schritt);
  }

  function randMarkierenZieht(ev) {
    const m = _markieren;
    if (!m || ev.pointerId !== m.id) return;

    /* ══ DER LAUF ENDET AUCH OHNE LOSLASSEN ══════════════════════════
       Ein pointerup kann ausbleiben: das System nimmt den Zeiger an
       sich, das Fenster verliert den Fokus, ein anderer Faenger haelt
       ihn fest. Ohne diese Frage bliebe der Lauf armiert – und die
       naechste blosse MAUSBEWEGUNG, ganz ohne gedrueckte Taste, haette
       angefangen zu markieren und dabei preventDefault gerufen.

       Beim Ausprobieren hat genau das reihenweise Dinge zerlegt, die
       mit Markieren nichts zu tun haben: der Radierer knabberte nur
       noch, die Schlinge waehlte nichts mehr aus. Die gedrueckte Taste
       ist die Bedingung, unter der das hier ueberhaupt gilt. */
    if (!(ev.buttons & 1)) { randMarkierenEnde(ev); return; }

    m.x = ev.clientX;
    m.y = ev.clientY;
    if (!m.laeuft && Math.hypot(ev.clientX - m.sx, ev.clientY - m.sy) < MARKIER_WEG) return;

    /* Erst jetzt abfangen, nicht schon beim Aufsetzen: ein blosser Klick
       soll ein Klick bleiben. */
    ev.preventDefault();

    if (!m.laeuft) {
      m.laeuft = true;
      /* Der Druck auf freie Flaeche hat einen vorlaeufigen Absatz angelegt.
         Wird gezogen, war es kein Klick zum Schreiben – er kommt weg, bevor
         er in die Markierung geraet. */
      if (typeof raeumeVorlaeufiges === 'function') raeumeVorlaeufiges(textDiv);
      if (typeof freieAbsaetzeInLeserichtung === 'function') freieAbsaetzeInLeserichtung(textDiv);
      // Das Aufraeumen kann Nachbarn verrueckt haben (Ausweichen) – neu messen
      m.zeilen = messeZeilen();
    }
    markiereBis(m);
    rolleBeimMarkieren(m);
  }

  function randMarkierenEnde(ev) {
    if (!_markieren || (ev && ev.pointerId !== _markieren.id)) return;
    randMarkierenAbbrechen();
  }

  function randMarkierenAbbrechen() {
    if (!_markieren) return;
    if (_markieren.rollBild) cancelAnimationFrame(_markieren.rollBild);
    _markieren = null;
    document.removeEventListener('pointermove', randMarkierenZieht, true);
    document.removeEventListener('pointerup', randMarkierenEnde, true);
    document.removeEventListener('pointercancel', randMarkierenEnde, true);
    document.removeEventListener('pointerdown', randMarkierenAbbrechen, true);
  }

  /**
   * Ein Druck mit der Maus: von hier aus soll sich markieren lassen.
   *
   * @param {{startContainer: Node, startOffset: number}} [festerAnker]
   *   Mit gedrueckter Umschalttaste der Anfang der bestehenden Markierung.
   */
  function starteRandMarkieren(e, festerAnker) {
    /* ── Der Anker kommt vom PUNKT, nicht von der gesetzten Marke ──────
       activateTextEditingAt legt auf freier Flaeche einen Absatz an und
       setzt die Marke hinein (canvas/text.js, VORLAEUFIG). Als Anker
       waere das der falsche Ort: markiert werden soll ab der Stelle im
       Text, auf die gezeigt wurde, nicht ab dem eben Angelegten. */
    if (e.pointerType !== 'mouse') return;
    const zeilen = messeZeilen();
    const anker = festerAnker || stelleInLeserichtung(e.clientX, e.clientY, zeilen);
    if (!anker) return;

    randMarkierenAbbrechen();   // ein etwaiger alter Lauf endet hier
    _markieren = {
      id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
      node: anker.startContainer, offset: anker.startOffset, laeuft: false,
      zeilen, rollBild: 0
    };
    /* In der Abfangphase und am Dokument: der Zeiger verlaesst beim
       Ziehen regelmaessig die Seite, und dann kaeme an ihr nichts mehr an. */
    document.addEventListener('pointermove', randMarkierenZieht, true);
    document.addEventListener('pointerup', randMarkierenEnde, true);
    document.addEventListener('pointercancel', randMarkierenEnde, true);
    // Ein neuer Druck heisst in jedem Fall: der alte Lauf ist vorbei
    document.addEventListener('pointerdown', randMarkierenAbbrechen, true);
  }

  /* ══════════════════════════════════════════════════════════════════
     WELCHES GERAET WAS TUT

     >>> Der Stift MALT – immer <<<
     Er berührt die Seite, also will jemand etwas darauf haben. Steht das
     Werkzeug gerade auf dem Zeiger, greift er von selbst zum zuletzt
     benutzten Stift; seine Tasten radieren und kreisen ein, ebenfalls
     ohne Umweg über die Leiste.

     Das war schon einmal so, wurde entfernt („mit dem Stift liess sich
     nichts mehr antippen") und ist jetzt zurück – aus einem Grund, der
     damals fehlte: Antippen mit dem Stift setzte die Schreibmarke, und
     auf einem Tablet fährt dann die Bildschirmtastatur heraus, obwohl
     niemand schreiben wollte. Was der Stift nicht mehr kann, kann der
     Finger: antippen, auswählen, blättern.

     >>> Der Finger ist das Zeigegerät <<<
     Er scrollt, tippt an und wählt aus – und er zeichnet, solange der
     Schalter in der Leiste an ist (S.touchDraw, an, bis jemand ihn
     ausschaltet). Ein TIPP auf einen vorhandenen Strich zählt dabei
     nicht als Punkt, sondern als Auswahl (siehe pointerup).

     Die Maus bleibt, was sie war: sie folgt dem gewählten Werkzeug.
     ══════════════════════════════════════════════════════════════════ */
  div.addEventListener('pointerdown', e => {
    const target = e.target;
    if (target.closest('.j-page-hdr') || target.closest('.obj-handle') || target.closest('.obj-bar')) return;

    if (e.pointerType === 'pen') {
      /* Nur lesen heisst: der Stift markiert wie die Maus. Vorher stellte der
         Tipp auf „Stift“ um, und zurück kam man von dort nicht mehr. */
      if (S.readOnly) return;
      const radiert = istRadierTaste(e), lasso = istLassoTaste(e);
      if (e.button !== 0 && !radiert && !lasso) return;
      /* Aufgesetzt ohne jeden Druck – siehe stiftOhneDruck unten. Die
         Spitze bekommt erst einen Strich, wenn sie wirklich drückt. */
      if (!radiert && !lasso && e.pressure === 0) {
        e.preventDefault();
        S._stiftOhneDruck = e.pointerId;
        // Hebt er gleich wieder ab, war es ein Tipp (schöne Schrift: das Menü, siehe pointerup unten)
        S._stiftOhneDruckBei = { zeit: performance.now(), x: e.clientX, y: e.clientY };
        return;
      }
      stiftSetztAuf(e, radiert, lasso);
      return;
    }

    /* Die rechte Maustaste kreist ein – in jedem Werkzeug und auch über dem Text, wie die Taste am
       Stift (istLassoTaste). Ein Kontextmenü gibt es auf der Seite nicht, das sie bräuchte. */
    if (e.pointerType === 'mouse' && e.button === 2) {
      if (S.readOnly || target.closest('.obj-wrap')) return;
      _rechtsGekreist = true;
      handleDrawStart(e);
      return;
    }

    if (target.closest('.j-text')) return;

    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;

      if (isDrawMode(S.mode)) { handleDrawStart(e); return; }

      /* Im Seiteneditor: der Rand der Seite ist kein Ort für einen neuen
         Kasten. Der Druck geht an die nächste Textstelle der Zeile, Ziehen
         markiert (src/editor/seitenEditor.js, randMarkieren). Ein Bild
         behält seinen Zug. */
      if (textDiv._seitenEditor) {
        if (S.readOnly || e.button !== 0 || target.closest('.obj-wrap')) return;
        if (S.mode !== 'cursor') switchMode('cursor');
        textDiv.style.pointerEvents = 'auto';
        setActivePg(page.id);
        textDiv._seitenEditor.randMarkieren(e);
        return;
      }
      // We don't preventDefault here to allow native selection to work.
      // But we call activeTextEditingAt immediately so the cursor appears
      // where we want it before the browser has a chance to place its own.
      activateTextEditingAt(e.clientX, e.clientY, false);
      /* Nur die linke Taste markiert; die rechte gehoert dem Kontextmenue.
         Und nicht auf einem Bild: dessen Zug gehoert dem Bild. Der Lauf
         rollt am Rahmenrand mit – ein Bild, das ueber den Seitenrand
         gezogen wurde, landete damit ganz woanders. */
      if (e.button === 0 && !target.closest('.obj-wrap')) starteRandMarkieren(e);
      return;
    }

    if (e.pointerType === 'touch') {
      /* Schwebt der Stift, ist das die Hand, die beim Schreiben aufliegt:
         sie malt nicht und tippt nichts an (core/state.js). */
      if (stiftInDerNaehe()) return;
      /* Ein zweiter Finger faengt keinen zweiten Strich an. Sonst blieb vom
         Handballen, der mit zwei Auflagen zugleich aufsetzt, der erste
         Strich als Punkt liegen: das Zoomen (app.js) nimmt nur den
         laufenden zurueck, und das war schon der zweite. */
      if (S.isDrawing) return;
      if (touchDrawActive()) { handleDrawStart(e); return; }
      /* Der Finger scrollt hier – abgefangen wird nichts. Gemerkt wird
         nur, wo er aufgesetzt hat: bleibt er liegen und lag dort ein
         Strich, war es ein Tipp und damit eine Auswahl (siehe unten).
         Ohne das gäbe es mit ausgeschaltetem „mit dem Finger malen"
         überhaupt keinen Weg, einen Strich anzufassen. */
      _tippStart = { id: e.pointerId, sx: e.clientX, sy: e.clientY };
      return;
    }
    // sonst bleibt der Finger fuers Scrollen und Zoomen (app.js)
  });

  /* Zur Zeigerstellung gehört keine Zeichenfläche: der Stift landet
     dort auf dem Textfeld. Deshalb steht die Abfrage auf .j-text im
     Verteiler erst unter dem Stift-Zweig – für Maus und Finger gilt sie
     weiter. */
  function stiftSetztAuf(e, radiert, lasso) {
    if (!isDrawMode(S.mode) && !radiert && !lasso) switchMode(letztesZeichenwerkzeug());
    handleDrawStart(e);
  }

  /* ══════════════════════════════════════════════════════════════════
     OHNE DRUCK KEIN STRICH

     >>> Gemeldet: „manchmal schreibt es schon beim Hovern, bevor ich
     aufsetze“ <<<
     Die Spitze gilt als aufgesetzt, sobald der Treiber das sagt
     (buttons & 1). Gerät der Stifttreiber durcheinander – oder meldet
     eine abgenutzte Spitze Kontakt, wo keiner ist –, kommt genau das
     auch knapp über dem Glas: „aufgesetzt“, aber mit Druck 0. Ein Stift,
     der Druck kennt, meldet beim echten Aufliegen nie 0; einer ohne
     meldet nach der Pointer-Events-Regel 0,5.

     Ein solches Aufsetzen beginnt deshalb keinen Strich. Kommt danach
     echter Druck, fängt der Strich dort an – nichts geht verloren. Das
     Ende eines Strichs bei anhaltendem Druck 0 regelt keinKontaktMehr.
     ══════════════════════════════════════════════════════════════════ */
  div.addEventListener('pointermove', e => {
    if (S._stiftOhneDruck !== e.pointerId || S.isDrawing) return;
    if (e.pointerType !== 'pen' || !(e.buttons & 1)) { S._stiftOhneDruck = null; return; }
    if (!(e.pressure > 0)) return;
    if (e.target.closest('.j-page-hdr') || e.target.closest('.obj-handle') || e.target.closest('.obj-bar')) return;
    S._stiftOhneDruck = null;
    stiftSetztAuf(e, istRadierTaste(e), false);
  }, { passive: false });

  /** Ein Finger, der ohne zu zeichnen aufgesetzt hat – siehe oben. */
  div.addEventListener('pointerup', e => {
    const start = _tippStart;
    _tippStart = null;
    if (!start || e.pointerId !== start.id || S.readOnly) return;
    // Die Hand hebt ab, waehrend der Stift schreibt – das war kein Tipp
    if (stiftInDerNaehe()) return;
    if (Math.hypot(e.clientX - start.sx, e.clientY - start.sy) > TIPP_WEG) return;
    if (typeof window.strichBeiPunkt !== 'function') return;

    const c = coords(e);
    const treffer = window.strichBeiPunkt(page.id, c.x, c.y, null);
    if (!treffer) { if (!tippAufObjekt(e)) tippAufText(e); return; }
    if (S.mode !== 'cursor') switchMode('cursor');
    if (typeof window.waehleStriche === 'function') window.waehleStriche(page.id, [treffer]);
    unterdrueckeTextTipp();
  });

  /* ══════════════════════════════════════════════════════════════════
     ALLE PUNKTE, NICHT NUR DEN LETZTEN

     Ein Stift meldet schneller, als der Bildschirm neue Bilder zeigt –
     120 bis 240 Meldungen je Sekunde gegen 60 Bilder. Der Browser wirft
     die überzähligen deshalb nicht weg, sondern hängt sie an das eine
     pointermove an, das er ausliefert (getCoalescedEvents).

     Wer sie nicht abholt, zeichnet aus jedem Bild EINE lange Sehne statt
     der wirklich gefahrenen Kurve. Genau das machte schnelle Schrift
     eckig und liess sie hinterherhinken: sichtbar wurde immer nur jeder
     zweite bis vierte Punkt.

     Teuer ist an einer Bewegung nicht das Anhängen eines Punktes,
     sondern das Neuzeichnen der ganzen Seite. Deshalb läuft die
     Schleife nur über das Anhängen und das Stück Strich dazwischen;
     alles Ganzflächige steht dahinter und geschieht einmal je Bewegung.
     ══════════════════════════════════════════════════════════════════ */
  div.addEventListener('pointermove', e => {
    // Nur der Zeiger, der den Strich begonnen hat – ein zweiter Finger
    // beim Zoomen darf nicht mitmalen
    if (!S.isDrawing || e.pointerId !== S._drawPointerId) return;
    e.preventDefault();

    // Die Spitze ist oben, das Abheben aber nie angekommen – siehe unten
    if (keinKontaktMehr(e)) { S._strichAbheben(e); return; }
    /* Der Strich gehört einer anderen Seite: dorthin kommen seine Punkte
       nur, solange sie den Zeiger fängt. Hier wären es die Koordinaten
       des falschen Blatts. */
    if (S._strichAbheben && S._strichAbheben !== strichAbheben) return;

    const gesammelt = (typeof e.getCoalescedEvents === 'function')
      ? e.getCoalescedEvents() : null;
    const meldungen = (gesammelt?.length) ? gesammelt : [e];

    /* Die Schlinge geht ihren eigenen Weg: kein Lineal, keine Gerade nach
       dem Halten, kein Strich auf der Seite – nur die Vorschau. */
    if (S._cur?._lasso) {
      for (const ev of meldungen) {
        const p = coords(ev);
        S._cur.path.push({ x: p.x, y: p.y, p: p.p });
      }
      maleLasso(S._cur);
      return;
    }

    /* Der Radierer bleibt bei EINEM Punkt je Bewegung – so war es und so
       soll es bleiben. Was er trifft, wird ganz weggenommen, und jedes
       Wegnehmen zeichnet die Seite neu und schreibt sie in page.inkStrokes
       um. Zehnmal je Bild waere das teuer fuer einen Gewinn, den niemand
       sieht: wer eine Zeile wegwischt, faehrt ohnehin mehrfach hin und her. */
    if (S.mode === 'eraser' && S.eraser.type === 'stroke' && !S._cur?._lasso) {
      // An der Lineal-Kante einrasten (siehe ui/ruler.js)
      strokeErase(amLinealAusrichten(coords(e), canvas, page), page, canvas);
      return;
    }

    /* Gerade ist aus dem Strich eine Form geworden und die Spitze ist
       noch unten: dann gehoert die Bewegung der Form (siehe oben). */
    if (!S._cur && _formZieht) {
      ziehFormWeiter(coords(e));
      return;
    }

    const stroke = S._cur;
    if (!stroke) return;

    if (stroke.isEraser) {
      const ce = amLinealAusrichten(coords(e), canvas, page);
      // Die ganze Strecke seit der letzten Meldung, sonst blieben bei
      // schneller Hand Reste zwischen den Punkten stehen
      const vorher = stroke.path.at(-1);
      stroke.path = [{ x: ce.x, y: ce.y }];
      radiereBei(vorher, ce, page, canvas);
      return;
    }

    let c = null;
    let gewachsen = false;
    for (const ev of meldungen) {
      /* Ein Stiftpunkt ohne Druck liegt nicht auf dem Glas (siehe OHNE
         DRUCK KEIN STRICH). Bis keinKontaktMehr den Strich beendet,
         vergehen ein paar Meldungen – ohne diese Zeile zogen sie einen
         kurzen Schwanz vom letzten echten Punkt zur schwebenden Spitze. */
      if (ev.pointerType === 'pen' && ev.pressure === 0) continue;
      c = amLinealAusrichten(coords(ev), canvas, page);
      // Fuers Eindampfen beim Abheben – siehe linealStrichEindampfen
      if (S._rulerKlebt) stroke._amLineal = true;
      /* Steht die Gerade fest, zählt nur noch ihr Ende – die Punkte
         dazwischen wirft der Zweig unten ohnehin weg. */
      if (stroke._lineLocked) continue;
      if (!weitGenugWeg(stroke.path, c)) continue;
      stroke.path.push({ x: c.x, y: c.y, p: c.p });
      glaetteVorletzten(stroke.path);
      gewachsen = true;
    }
    if (!c) return;

    armLineTimer(stroke, c);

    // If a shape was detected, don't override it with line logic
    if (stroke._lineLocked && !stroke._shapeDetected) {
      const start = stroke.path[0] || { x: c.x, y: c.y, p: c.p };
      stroke.path = [start, { x: c.x, y: c.y, p: c.p }];
      gewachsen = true;
    }

    /* Nichts dazugekommen heisst nichts zu zeichnen. Ohne diese Frage
       liefe bei jeder ruhig gehaltenen Spitze die ganze Vorschau neu –
       fuer ein Bild, das genauso aussieht wie das davor. */
    if (gewachsen && !stroke._shapeDetected) planeVorschau(stroke, vorhergesagtePunkte(e, stroke));
  }, { passive: false });

  div.addEventListener('pointerup', strichAbheben);

  function strichAbheben(e) {
    if (!S.isDrawing || e.pointerId !== S._drawPointerId) return;
    // Begonnen auf einer anderen Seite: die beendet ihn auch
    if (S._strichAbheben && S._strichAbheben !== strichAbheben) { S._strichAbheben(e); return; }
    S.isDrawing = false;
    S._drawPointerId = null;
    S._strichAbheben = null;
    S._rulerKlebt = false;    // der nächste Strich fängt frei an
    beendeFormZug();
    stopLineTimer(S._cur);
    stopVorschau();
    clearLiveCanvas();
    if (S.mode === 'eraser' && S._restoreMode) { switchMode(S._restoreMode); S._restoreMode = null; }

    /* ── Und jetzt gehoert er der Seite ───────────────────────────────
       Hier stand `if (isHL || isEraser)`. Der gewoehnliche Strich lag zu
       diesem Zeitpunkt naemlich schon auf der Seite – Stueck fuer Stueck
       waehrend des Zeichnens hingemalt, und genau davon war er fleckig
       (siehe stiftVorschau). Jetzt liegt er auf der Vorschau, und die ist
       eine Zeile darueber gerade geleert worden. Ohne dieses Neuzeichnen
       waere der Strich beim Abheben schlicht verschwunden. */
    // Am Lineal Gezogenes ist schon gerade – Schöne Tinte lässt es weiter unten in Ruhe
    const amLineal = !!(S._cur && S._cur._amLineal);
    linealStrichEindampfen(S._cur);
    if (S._cur && !S._cur._lasso) redrawStrokes(canvas, S.strokeHistory[page.id]);

    const finished = S._cur;
    /* Über leeres Papier radiert: nichts geändert, also auch kein Schritt
       zum Rückgängigmachen – sonst täte das nächste Strg+Z scheinbar
       nichts. Hier oben gelesen: strichVerdichten weiter unten nimmt alle
       Hilfsfelder weg, _radiert eingeschlossen. */
    const leerRadiert = (!!finished && finished.isEraser && !finished._radiert)
      || (!!S._strichRadierer && !S._strichRadierer.traf);
    S._strichRadierer = null;

    /* ══════════════════════════════════════════════════════════════
       WAR DAS EINE SCHLINGE?

       Drei Wege führen dazu, dass aus dem eben Gezogenen eine Auswahl
       wird statt eines Strichs (canvas/strokeSelect.js):

         · die TASTE am Stift – dann war es von vornherein eine Schlinge
         · schnell um etwas HERUMGEZOGEN – „das da meine ich" und nicht
           „male einen Kreis". Der Marker bleibt aussen vor: mit ihm
           fährt man um Wörter herum, ohne etwas auswählen zu wollen
         · ein TIPP mit dem Finger auf einen vorhandenen Strich

       Der eben gezogene Strich verschwindet dann wieder – und mit ihm
       sein Rückgängig-Schritt, der in handleDrawStart schon gesetzt
       wurde. Sonst nähme das erste Strg+Z danach etwas weg, das der
       Nutzer nie hinzugefügt hat. (Die Schlinge an der Stifttaste stand
       nie in der Seite, bei ihr genügt der Rückgängig-Schritt.)
       ══════════════════════════════════════════════════════════════ */
    let alsAuswahl = false;

    if (finished?._lasso) {
      if (typeof window.waehleEingekreiste === 'function') {
        window.waehleEingekreiste(page.id, finished.path);
      }
      alsAuswahl = true;
      /* Mit der rechten Maustaste geht die Schlinge auch vom Zeiger aus: der Text bekommt danach seine
         Klicks zurück (handleDrawStart hatte sie ihm für den Zug genommen) */
      if (S.mode === 'cursor') textDiv.style.pointerEvents = 'auto';
    } else if (finished && !finished.isEraser && !finished.isHL && e.pointerType === 'pen'
               && spannweite(finished) < TIPP_WEG && performance.now() - _strichAnfang < STIFT_TIPP_MS
               && window.SchoeneSchrift?.tippBei(e.clientX, e.clientY, e.target)) {
      /* Ein Tipp mit dem Stift auf ein Wort in schöner Schrift: das Menü der
         Lesarten (ui/schoeneSchrift.js) – und der Punkt, den der Tipp
         gezeichnet hat, kommt samt seinem Schritt im Verlauf wieder weg. */
      nimmStrichZurueck(finished);
      alsAuswahl = true;
    } else if (finished && !finished.isEraser && e.pointerType === 'touch'
               && spannweite(finished) < TIPP_WEG) {
      const c = coords(e);
      const treffer = typeof window.strichBeiPunkt === 'function'
        && window.strichBeiPunkt(page.id, c.x, c.y, finished);
      if (treffer) {
        nimmStrichZurueck(finished);
        /* Auf den Zeiger umstellen: was jetzt ausgewählt daliegt, will
           verschoben oder gelöscht werden, nicht übermalt. */
        if (S.mode !== 'cursor') switchMode('cursor');
        if (typeof window.waehleStriche === 'function') window.waehleStriche(page.id, [treffer]);
        // Der Tipp darf nicht gleich noch die Schreibmarke setzen
        unterdrueckeTextTipp();
        alsAuswahl = true;
      } else if (tippAufObjekt(e) || tippAufText(e)) {
        // Kein Punkt, sondern ein Tipp auf etwas – der Punkt kommt weg
        nimmStrichZurueck(finished);
        alsAuswahl = true;
      }
    }

    if (!alsAuswahl) {
      alsAuswahl = !!finished && !finished.isEraser && !finished.isHL
        && typeof window.versucheLasso === 'function'
        && window.versucheLasso(page.id, finished, performance.now() - _strichAnfang);
    }

    /* Hin und her über etwas gekritzelt: es ist weg, das Gekritzel auch
       (versucheWegzukritzeln). Nach der Schlinge gefragt – eine schnelle
       Schlinge aus mehreren Runden soll auswählen, nicht löschen. Der
       Rückgängig-Schritt vom Aufsetzen bleibt: er bringt alles zurück. */
    if (!alsAuswahl && finished && !finished.isEraser && !finished.isHL
        && versucheWegzukritzeln(page, canvas, textDiv, finished, performance.now() - _strichAnfang)) {
      redrawStrokes(canvas, S.strokeHistory[page.id]);
      S._cur = null; page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id] || []));
      // Das Weggenommene erreicht die anderen über den Abgleich der Strichliste (ui/collab.js, noteChange)
      if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
      return;
    }

    /* Was stehen bleibt, geht ohne Ballast an die anderen und in die
       Seite: gerundete Punkte, kein Druck, keine Hilfsfelder (core/data.js,
       strichVerdichten). Erst hier – die Schlinge oben liest noch _lasso. */
    /* Schöne Tinte (ui/schoeneTinte.js): das Zittern geht heraus, bevor der
       Strich verdichtet wird und an die anderen geht – sie bekommen ihn so,
       wie er bleibt. */
    if (finished && !alsAuswahl && !finished.isEraser && window.SchoeneTinte
        && window.SchoeneTinte.strichFertig(finished, { canvas, amLineal })) {
      redrawStrokes(canvas, S.strokeHistory[page.id]);
    }
    if (finished && !alsAuswahl && !finished.isEraser && typeof strichVerdichten === 'function') strichVerdichten(finished);

    if (alsAuswahl || leerRadiert) {
      redrawStrokes(canvas, S.strokeHistory[page.id]);
      if (typeof popPageHistory === 'function') popPageHistory(page.id);
    } else if (finished && !finished.isEraser && window.Collab) {
      // Der fertige Strich geht sofort an die anderen. Erst beim Loslassen –
      // während des Zeichnens wäre es ein Sturm aus Zwischenständen, und der
      // Strich sieht ohnehin erst am Ende richtig aus.
      Collab.noteStroke(page.id, finished);
    }

    S._cur = null; page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id] || []));
    if (!alsAuswahl && !leerRadiert && window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    // Schöne Schrift: nach einer Pause wird das Geschriebene zu Text (ui/schoeneSchrift.js)
    if (finished && !alsAuswahl && !leerRadiert && window.SchoeneSchrift) window.SchoeneSchrift.strichFertig({ page, canvas, textDiv, strich: finished });
  }
  /* ══════════════════════════════════════════════════════════════════
     ABGEBROCHEN – ABER DER STRICH IST TROTZDEM DA

     Ein pointercancel kommt, wenn das System den Zeiger an sich nimmt:
     der Handballen wird erkannt, das Blatt fängt an zu scrollen, ein
     Systemfenster geht auf. Das passiert auf einem Tablet regelmässig.

     >>> Warum hier Striche verschwunden sind <<<
     Es wurde nur aufgeräumt: S._cur auf null, fertig. Der Strich lag zu
     diesem Zeitpunkt aber SCHON in S.strokeHistory – dorthin kommt er
     beim Aufsetzen (handleDrawStart). Was fehlte, war der zweite Teil,
     den sonst pointerup erledigt: ihn nach page.inkStrokes zu
     übernehmen.

     Und genau daraus wird gelesen, wenn eine Seite neu aufgebaut wird
     (app.js: strokeHistory = page.inkStrokes). Beim nächsten Blättern,
     Zoomen oder Abschnittswechsel war der Strich damit weg – sichtbar
     gezeichnet, und dann ohne Zutun verschwunden. Genau so gemeldet.

     Der Strich BLEIBT deshalb. Er ist gezeichnet worden; dass das System
     dazwischenging, ist kein Grund, die Arbeit wegzuwerfen.
     ══════════════════════════════════════════════════════════════════ */
  div.addEventListener('pointercancel', () => {
    // Begonnen auf einer anderen Seite: die beendet ihn (document, unten)
    if (S._strichAbheben && S._strichAbheben !== strichAbheben) return;
    beendeFormZug();
    stopLineTimer(S._cur);
    stopVorschau();
    const abgebrochen = S._cur;
    if (S._strichRadierer) {
      if (!S._strichRadierer.traf && typeof popPageHistory === 'function') popPageHistory(page.id);
      S._strichRadierer = null;
    }
    S.isDrawing = false; S._cur = null; S._drawPointerId = null; S._strichAbheben = null;
    S._rulerKlebt = false;
    clearLiveCanvas();
    if (S.mode === 'eraser' && S._restoreMode) { switchMode(S._restoreMode); S._restoreMode = null; }

    // Die Schlinge ist kein Strich – von ihr bleibt nie etwas stehen
    if (abgebrochen?._lasso) {
      S.strokeHistory[page.id] = (S.strokeHistory[page.id] || []).filter(s => s !== abgebrochen);
      if (typeof popPageHistory === 'function') popPageHistory(page.id);
      redrawStrokes(canvas, S.strokeHistory[page.id]);
      return;
    }

    if (!abgebrochen) return;

    // Der Radierer hat schon auf der Seite gearbeitet – siehe radiereBei
    if (abgebrochen.isEraser) {
      redrawStrokes(canvas, S.strokeHistory[page.id]);
      if (!abgebrochen._radiert) {
        if (typeof popPageHistory === 'function') popPageHistory(page.id);
        return;
      }
      page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id] || []));
      if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
      return;
    }

    // Auch ein abgebrochener Strich ist am Lineal eine Linie – siehe dort
    linealStrichEindampfen(abgebrochen);
    if (typeof strichVerdichten === 'function') strichVerdichten(abgebrochen);
    redrawStrokes(canvas, S.strokeHistory[page.id]);
    page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id] || []));
    if (!abgebrochen.isEraser && window.Collab) Collab.noteStroke(page.id, abgebrochen);
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
  });

  /* ══════════════════════════════════════════════════════════════════
     DER BROWSER DARF DIE MARKE NICHT NOCH EINMAL SETZEN

     Nach 'pointerdown' kommt 'mousedown', und dessen Voreinstellung ist:
     Marke an die nächstgelegene Textstelle. Sie lief also JEDES MAL nach
     unserer und überschrieb sie.

     Aufgefallen ist das erst mit dem frei stehenden Absatz: der ist im
     Augenblick des Klicks noch leer und damit null Pixel breit, der
     Treffertest des Browsers geht durch ihn hindurch und landet beim
     nächsten geschriebenen Wort. Getippt wurde dann dort – „ich klicke
     zwischen die Wörter und lande am Anfang des anderen".

     >>> Warum auch neben dem Text, nicht nur weit weg davon <<<
     Zwischen beidem liegt der Magnet: nah genug am Text, um an ihn zu
     gehören, aber über keinem Kasten. Dort setzt placeCaretAnywhere die
     Marke an die nächstgelegene Zeile (canvas/text.js) – und der
     Browser schob sie danach an den Anfang des Feldes zurück, weil er
     an dieser Stelle selbst nichts findet. Gemeldet als „ich klicke
     neben den Doppelpunkt und lande am Anfang des Textes".

     >>> Und inzwischen im ganzen Text <<<
     Auf einem Zeichen durfte der Browser lange weitermachen. Sein
     Ziehen folgte aber über leerer Fläche dem Zeiger nicht, und sein
     Doppelklick lief über das Ende eines frei stehenden Absatzes hinaus
     (siehe IN LESERICHTUNG und DOPPELKLICK). Marke, Ziehen, Doppel- und
     Dreifachklick kommen deshalb alle von hier. Nur, was im Text seinen
     eigenen Griff hat, bekommt den Druck unverändert.
     ══════════════════════════════════════════════════════════════════ */

  /* Schalter, Formeln und die Griffe der Tabelle behandeln den Druck selbst. */
  function eigenerGriff(el) {
    return !!(el?.closest && el.closest(
      'input, button, select, textarea, [contenteditable="false"], .j-formula, [class*="griff"]'));
  }

  /* ══════════════════════════════════════════════════════════════════
     DOPPELKLICK: DAS WORT, NICHT DER NACHBAR

     >>> Gemeldet: „ein Doppelklick auf ein Wort waehlt alle Woerter" <<<
     Gemessen: auf „links" in „oben links" markierte der Browser
     „linksdie " – das erste Wort des Absatzes, der im DOM folgt. Frei
     stehende Absaetze liegen ausserhalb des Textflusses, und zwischen
     ihnen sieht er keine Wortgrenze: das Ende des einen und der Anfang
     des naechsten laufen fuer ihn zu einem Wort zusammen.

     Das Wort wird deshalb selbst bestimmt – nur innerhalb des Absatzes,
     in dem geklickt wurde, und ohne das Leerzeichen dahinter.
     ══════════════════════════════════════════════════════════════════ */
  const WORTGRENZEN = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
    ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;

  /** Der Absatz um einen Textknoten – null, wenn der Text frei im Feld steht. */
  function absatzUm(knoten) {
    for (let el = knoten.parentElement; el && el !== textDiv; el = el.parentElement) {
      if (/^(P|LI|TD|TH|H[1-6]|DIV|BLOCKQUOTE|PRE)$/.test(el.tagName)) return el;
    }
    return null;
  }

  /** Der Text des Absatzes am Stueck, dazu wo jeder Knoten darin anfaengt. */
  function textStuecke(knoten) {
    const absatz = absatzUm(knoten);
    if (!absatz) return { text: knoten.nodeValue, stuecke: [{ n: knoten, ab: 0 }] };
    const stuecke = [];
    let text = '';
    const lauf = document.createTreeWalker(absatz, NodeFilter.SHOW_TEXT);
    for (let n = lauf.nextNode(); n; n = lauf.nextNode()) {
      stuecke.push({ n, ab: text.length });
      text += n.nodeValue;
    }
    return { text, stuecke };
  }

  /* Eine Stelle im zusammengesetzten Text zurueck in Knoten und Versatz.
     An der Naht zweier Knoten gehoert der Anfang zum hinteren, das Ende
     zum vorderen. */
  function stelleImStueck(stuecke, pos, amEnde) {
    for (const s of stuecke) {
      const laenge = s.n.nodeValue.length;
      if (pos < s.ab + laenge || (amEnde && pos === s.ab + laenge)) return { n: s.n, o: pos - s.ab };
    }
    const letzter = stuecke.at(-1);
    return { n: letzter.n, o: letzter.n.nodeValue.length };
  }

  function markiereWortAn(x, y) {
    let rg = null;
    try { rg = document.caretRangeFromPoint(x, y); } catch (err) { return; }
    if (!rg || rg.startContainer.nodeType !== Node.TEXT_NODE || !markierbareStelle(rg.startContainer)) return;
    const { text, stuecke } = textStuecke(rg.startContainer);
    const eigen = stuecke.find(s => s.n === rg.startContainer);
    if (!eigen) return;
    const pos = eigen.ab + rg.startOffset;

    let anfang, ende;
    if (WORTGRENZEN) {
      const teile = [...WORTGRENZEN.segment(text)];
      let teil = teile.find(g => pos >= g.index && pos < g.index + g.segment.length);
      /* In die rechte Haelfte des letzten Buchstabens geklickt: die Stelle
         liegt dann schon HINTER dem Wort. Gemeint war trotzdem das Wort. */
      const davor = teile.find(g => g.index + g.segment.length === pos);
      if (!(teil?.isWordLike) && davor?.isWordLike) teil = davor;
      if (!teil) return;
      anfang = teil.index;
      ende = teil.index + teil.segment.length;
    } else {
      const wortZeichen = /[\p{L}\p{N}_]/u;
      anfang = ende = pos;
      while (anfang > 0 && wortZeichen.test(text[anfang - 1])) anfang--;
      while (ende < text.length && wortZeichen.test(text[ende])) ende++;
      if (anfang === ende) return;
    }
    const a = stelleImStueck(stuecke, anfang, false);
    const b = stelleImStueck(stuecke, ende, true);
    const sel = window.getSelection();
    if (sel) sel.setBaseAndExtent(a.n, a.o, b.n, b.o);
  }

  /* ══════════════════════════════════════════════════════════════════
     DREIMAL: DIE ZEILE – VIERMAL: DIE SEITE

     >>> Gewuenscht: „dreimal druecken waehlt die ganze Zeile, viermal
     die ganze Seite" <<<
     Dreimal markierte vorher den ABSATZ – und bei einem frei stehenden
     Wort ist das genau dasselbe wie das Wort vom Doppelklick: es sah
     aus, als passiere nichts.

     Zeile heisst, was auf dem Blatt in EINER Reihe steht, auch zwei frei
     stehende Absaetze nebeneinander. Gemessen wird deshalb an den Zeilen
     selbst (messeZeilen) und nicht am Absatz: ein umbrochener Absatz hat
     mehrere Zeilen, und gemeint ist nur die angeklickte.
     ══════════════════════════════════════════════════════════════════ */
  function markiereZeileAn(x, y) {
    if (typeof raeumeVorlaeufiges === 'function') raeumeVorlaeufiges(textDiv);
    const zeilen = messeZeilen();
    const r = textDiv.getBoundingClientRect();
    const lx = x - r.left, ly = y - r.top;

    // Die Zeile unter dem Zeiger – wie beim Ziehen: erst die Reihe, dann die naechste
    let beste = null, besteDy = Infinity, besteDx = Infinity;
    for (const z of zeilen) {
      const dy = ly < z.o ? z.o - ly : (ly > z.u ? ly - z.u : 0);
      const dx = lx < z.l ? z.l - lx : (lx > z.r ? lx - z.r : 0);
      if (dy < besteDy - 1 || (dy <= besteDy + 1 && dx < besteDx)) {
        beste = z; besteDy = dy; besteDx = dx;
      }
    }
    if (!beste) return;

    // Alles, was auf ihrer Hoehe steht
    const mitte = (beste.o + beste.u) / 2;
    const reihe = zeilen.filter(z => z.o <= mitte && z.u >= mitte);
    const links = reihe.reduce((a, b) => (b.l < a.l ? b : a));
    const rechts = reihe.reduce((a, b) => (b.r > a.r ? b : a));

    // Eine Markierung reicht im DOM von hier bis dort – siehe IN LESERICHTUNG
    freieAbsaetzeInLeserichtung(textDiv);
    const anfang = stelleInLeserichtung(r.left + links.l, r.top + (links.o + links.u) / 2, zeilen);
    const ende = stelleInLeserichtung(r.left + rechts.r, r.top + (rechts.o + rechts.u) / 2, zeilen);
    const sel = window.getSelection();
    if (!anfang || !ende || !sel) return;
    sel.setBaseAndExtent(anfang.startContainer, anfang.startOffset, ende.startContainer, ende.startOffset);
  }

  function markiereSeite() {
    if (typeof raeumeVorlaeufiges === 'function') raeumeVorlaeufiges(textDiv);
    const sel = window.getSelection();
    if (!sel) return;
    const ganz = document.createRange();
    ganz.selectNodeContents(textDiv);
    sel.removeAllRanges();
    sel.addRange(ganz);
  }

  /* Nur ein Druck der MAUS. Nach einem Fingertipp schickt der Browser
     ein nachgereichtes mousedown hinterher – und genau dessen
     Voreinstellung setzt fuer den Finger die Marke (siehe unten, MIT DEM
     FINGER). Abgebrochen stand der Tipp ohne Schreibmarke da. */
  let druckMitMaus = true;

  /* Die Druecke werden auch selbst gezaehlt. e.detail zaehlt der Browser,
     und dass er ueber zwei hinaus weiterzaehlt, wenn sein mousedown jedes
     Mal abgebrochen wird, ist nirgends zugesagt – gemeldet war „dreimal
     druecken, und nichts passiert". Gilt als Folge, was kurz nacheinander
     an derselben Stelle gedrueckt wird. */
  const MEHRFACH_MS = 500;
  const MEHRFACH_PX = 6;
  let letzterDruck = null;     // { zeit, x, y, anzahl }

  textDiv.addEventListener('pointerdown', e => {
    druckMitMaus = e.pointerType === 'mouse';
    if (!druckMitMaus || e.button !== 0) return;
    const jetzt = performance.now();
    const v = letzterDruck;
    const folgt = !!v && jetzt - v.zeit < MEHRFACH_MS
      && Math.hypot(e.clientX - v.x, e.clientY - v.y) < MEHRFACH_PX;
    letzterDruck = { zeit: jetzt, x: e.clientX, y: e.clientY, anzahl: folgt ? v.anzahl + 1 : 1 };
  }, true);

  textDiv.addEventListener('mousedown', e => {
    /* Im Seiteneditor setzen ProseMirror und der Browser Marke, Wort und
       Zeile selbst – abbrechen hiesse, ihnen genau das zu nehmen. */
    if (textDiv._seitenEditor) return;
    if (!druckMitMaus || S.mode !== 'cursor' || S.readOnly || e.button !== 0) return;
    if (!textDiv.contains(e.target) || eigenerGriff(e.target)) return;
    e.preventDefault();
    if (e.shiftKey) return;   // erweitert schon im pointerdown
    const anzahl = Math.max(e.detail || 1, letzterDruck ? letzterDruck.anzahl : 1);
    if (anzahl === 2) markiereWortAn(e.clientX, e.clientY);
    else if (anzahl >= 4) markiereSeite();
    else if (anzahl >= 3) markiereZeileAn(e.clientX, e.clientY);
  });

  /* ══════════════════════════════════════════════════════════════════
     MIT DEM FINGER GILT DASSELBE VERSPRECHEN

     In der Zeigerstellung liegt das Zeichenblatt auf `pointer-events:
     none`, ein Fingertipp geht also unmittelbar an den Text. Der Browser
     setzt die Marke dann an das nächstgelegene Zeichen – auf einer fast
     leeren Seite ist das irgendwo weit weg von der Stelle, auf die
     jemand getippt hat.

     Ein Tipp auf freie Fläche setzt deshalb auch hier die Stelle selbst.
     Ein SCHIEBEN nicht: das ist Scrollen, und wer scrollt, will nichts
     schreiben. Deshalb wird beim Aufsetzen gemerkt und erst beim Abheben
     entschieden. */
  let tippAufFrei = null;

  textDiv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || S.mode !== 'cursor' || S.readOnly) { tippAufFrei = null; return; }
    tippAufFrei = { x: e.clientX, y: e.clientY, frei: isFreeEditorAreaClick(e.clientX, e.clientY) };
  }, true);

  textDiv.addEventListener('pointercancel', () => { tippAufFrei = null; });

  textDiv.addEventListener('pointerup', e => {
    const anfang = tippAufFrei;
    tippAufFrei = null;
    if (!anfang || !anfang.frei) return;
    if (e.pointerType === 'touch' && stiftInDerNaehe()) return;   // die Hand, siehe oben
    if (Math.abs(e.clientX - anfang.x) > TIPP_WEG
        || Math.abs(e.clientY - anfang.y) > TIPP_WEG) return;   // geschoben
    activateTextEditingAt(e.clientX, e.clientY, true);
  });

  textDiv.addEventListener('pointerdown', e => {
    setActivePg(page.id);
    /* Das gewaehlte Zeichenwerkzeug bleibt stehen. Hier stand frueher ein
       bedingungsloses switchMode('cursor') – damit war das Zeichnen mit
       der Maus unmoeglich: der erste Klick auf die Seite schaltete sofort
       wieder auf Text. */
    if (S.mode !== 'cursor') return;
    textDiv.style.pointerEvents = 'auto';

    if (S.readOnly) return;
    if (textDiv._seitenEditor) return;   // siehe mousedown oben
    /* Nur die Maus setzt die Marke selbst. Stift und Finger ueberlaesst
       das den Browser: er entscheidet zwischen Antippen und Schieben, und
       nur so bleibt das Scrollen ueber dem Text erhalten. Setzten wir sie
       hier, war jede Bewegung ein Markieren. */
    if (e.pointerType !== 'mouse') return;
    if (e.button !== 0) return;

    if (!textDiv.contains(e.target) || eigenerGriff(e.target)) return;

    /* Der mousedown-Hoerer oben bricht den Browser ab – Marke und Ziehen
       kommen deshalb von hier (DER BROWSER DARF DIE MARKE NICHT NOCH
       EINMAL SETZEN). */
    const sel = window.getSelection();
    if (e.shiftKey && sel?.anchorNode && textDiv.contains(sel.anchorNode)) {
      // Mit Umschalttaste: die bestehende Markierung bis hierher verlaengern
      starteRandMarkieren(e, { startContainer: sel.anchorNode, startOffset: sel.anchorOffset });
      if (_markieren) {
        freieAbsaetzeInLeserichtung(textDiv);
        markiereBis(_markieren);
      }
      return;
    }
    const forceManual = isFreeEditorAreaClick(e.clientX, e.clientY);
    activateTextEditingAt(e.clientX, e.clientY, forceManual);
    starteRandMarkieren(e);
  });
}

/**
 * Einen begonnenen Strich verwerfen, als haette es ihn nie gegeben.
 *
 * Gebraucht, sobald ein zweiter Finger dazukommt: der will zoomen oder
 * schieben, nicht malen. Ohne das blieb von jedem Doppelgriff ein Strich
 * quer ueber die Seite stehen – der erste Finger zeichnete ja weiter.
 *
 * Der Strich wird wieder herausgenommen, nicht nur beendet: er war ein
 * Versehen, und rueckgaengig machen muesste man ihn sonst von Hand.
 */
function cancelActiveStroke() {
  const stroke = S._cur;
  S.isDrawing = false;
  S._drawPointerId = null;
  S._strichAbheben = null;
  S._cur = null;
  clearLiveCanvas();
  if (!stroke) return;
  clearTimeout(stroke._lineTimer);

  const pgId = S.activePgId;
  const liste = pgId ? S.strokeHistory[pgId] : null;

  /* Der Radierer hat schon zerschnitten, was er traf (radiereBei). Das
     bleibt, und damit auch sein Rückgängig-Schritt – sonst wäre das
     Radierte beim Zoomen mit zwei Fingern nicht mehr zurückzuholen. */
  if (stroke.isEraser && stroke._radiert) {
    const info = pgId && typeof getPage === 'function' ? getPage(pgId) : null;
    if (info && liste) info.page.inkStrokes = JSON.parse(JSON.stringify(liste));
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    return;
  }

  if (liste) {
    const idx = liste.indexOf(stroke);
    if (idx >= 0) liste.splice(idx, 1);
    const pgEl = document.querySelector('.j-page[data-pgid="' + CSS.escape(pgId) + '"]');
    const canvas = pgEl ? pgEl.querySelector('.j-canvas:not(.live-canvas)') : null;
    if (canvas) redrawStrokes(canvas, liste);
  }
  // Der Zustand vor dem Strich liegt schon auf dem Stapel (handleDrawStart)
  if (typeof popPageHistory === 'function') popPageHistory(pgId);
}

let _liveCanvas = null;
function getLiveCtx(parentDiv, dw = CFG.PAGE_W, dh = CFG.PAGE_H) {
  const dpr = getCanvasDpr();
  if (!_liveCanvas) {
    _liveCanvas = document.createElement('canvas');
    _liveCanvas.className = 'j-canvas live-canvas';
    /* ── Wo die Vorschau liegt ────────────────────────────────────────
       Hier stand z-index 11 – UNTER dem Text (1000) und unter der
       Zeichenflaeche (1100). Der laufende Strich lag damit woanders als
       der fertige: geschrieben ueber getippten Text, sprang er beim
       Abheben davor. Eine Zahl ueber der Zeichenflaeche zeigt ihn dort,
       wo er nachher wirklich steht; Bilder im vorderen Band (2000)
       bleiben weiter obenauf, auch das wie beim fertigen Strich. */
    _liveCanvas.style.cssText = 'pointer-events:none;z-index:1101;position:absolute;inset:0;opacity:0.38;';
    _liveCanvas.width = Math.round(dw * dpr); _liveCanvas.height = Math.round(dh * dpr);
    _liveCanvas.style.width = dw + 'px'; _liveCanvas.style.height = dh + 'px';
    /* ── Am Zusammensetzen der Seite vorbei ────────────────────────────
       Gewöhnlich wartet eine Zeichenfläche, bis Chromium die ganze Seite
       zum nächsten Bild zusammensetzt – ein Bild Rückstand zwischen
       Spitze und Strich. „desynchronized" erlaubt, den laufenden Strich
       direkt auf den Schirm zu geben, wie Windows Ink es für Journal tut.
       Den direkten Weg nimmt Chromium nur, wo er geht (nichts darüber,
       keine Durchsicht); sonst bleibt alles wie vorher.

       Nur beim ERSTEN getContext zählt die Angabe – deshalb hier. Auf
       manchen Grafiktreibern flackert es damit; dann schaltet
       localStorage['inkwells.stiftDirekt'] = '0' es wieder ab. */
    const direkt = localStorage.getItem('inkwells.stiftDirekt') !== '0';
    const ctx = _liveCanvas.getContext('2d', direkt ? { desynchronized: true } : undefined);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  }
  const expectedW = Math.round(dw * dpr), expectedH = Math.round(dh * dpr);
  if (_liveCanvas.width !== expectedW || _liveCanvas.height !== expectedH) {
    _liveCanvas.width = expectedW;
    _liveCanvas.height = expectedH;
    _liveCanvas.style.width = dw + 'px'; 
    _liveCanvas.style.height = dh + 'px';
    const ctx = _liveCanvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  }
  if (_liveCanvas.parentElement !== parentDiv) parentDiv.appendChild(_liveCanvas);
  return _liveCanvas.getContext('2d');
}
/* ══════════════════════════════════════════════════════════════════════
   GELEERT, NICHT WEGGEWORFEN

   Hier wurde die Flaeche bei jedem Abheben aus dem Dokument genommen und
   verworfen; die naechste getLiveCtx baute eine neue. Solange nur Marker
   und Schlinge sie benutzten, fiel das nicht auf – jetzt laeuft JEDER
   Strich darueber, und eine Seite in voller Aufloesung sind gut zwanzig
   Megabyte, die dann bei jedem einzelnen Wort neu angefordert und wieder
   freigegeben wuerden. Das ist genau die Sorte Arbeit, die sich als
   Stocken beim Aufsetzen bemerkbar macht.

   Es gibt ohnehin nur EINE solche Flaeche; sie wandert mit (getLiveCtx
   haengt sie an die Seite um, auf der gerade gezeichnet wird). Geleert
   liegt sie unsichtbar da und kostet nichts.
   ══════════════════════════════════════════════════════════════════════ */
function clearLiveCanvas() {
  if (!_liveCanvas) return;
  const ctx = _liveCanvas.getContext('2d');
  ctx.save();
  // Ohne die Einheitsmatrix waere die Flaeche um den DPR-Faktor zu klein
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, _liveCanvas.width, _liveCanvas.height);
  ctx.restore();
}

/* Die Vorschau-Fläche liegt mit 38 % Deckkraft da – das ist der Marker.
   Die Schlinge bringt ihre eigene Blässe mit und braucht sie voll. */
function setLiveOpacity(wert) {
  if (_liveCanvas) _liveCanvas.style.opacity = String(wert);
}

/* ══════════════════════════════════════════════════════════════════════
   DIE TASTEN AM STIFTSCHAFT

   Ein Stift meldet seine Tasten als ZWEI verschiedene Dinge:

     button 5  / buttons & 32   das „Radierer-Zeichen"
     button 2  / buttons & 2    die Taste am Schaft („Rechtsklick")

   Bisher hiess beides „radieren". Damit tat die obere Taste dasselbe wie
   die untere, obwohl sie anderswo (Word, OneNote) den Lasso aufzieht.

   >>> Welche Taste welchen Code schickt, steht in keinem Datenblatt <<<
   Es haengt am Treiber, und die naheliegende Annahme war falsch: an dem
   Stift, um den es hier geht, meldet die UNTERE Taste das
   Radierer-Zeichen und die obere den Rechtsklick – nicht umgekehrt.
   Gemessen, nicht geraten; die erste Fassung tat prompt das Gegenteil
   von dem, was draufstand.

   Deshalb: 32 radiert, 2 kreist ein. Ein Stift mit umgedrehtem
   Radierer-Ende meldet ebenfalls 32 und radiert damit auch – das passt.
   Wer bei anderer Hardware nachsehen will: `window.stiftTastenZeigen =
   true` in der Konsole, dann meldet jeder Druck seinen Code.
   ══════════════════════════════════════════════════════════════════════ */
window.stiftTastenZeigen = false;

/* ══════════════════════════════════════════════════════════════════════
   DER STIFT SCHREIBT NICHT, WENN ER NUR SCHWEBT

   >>> Gemeldet: „manchmal schreibt es schon, bevor ich aufsetze – beim
   Hovern. App zu, zehn Minuten später geht es wieder" <<<
   Ein Strich endete nur, wenn das Abheben (pointerup) bei der Seite
   ankam, auf der er begonnen hatte. Gefangen wird der Zeiger dort mit
   setPointerCapture – aber der Fang geht verloren, sobald die Seite
   während des Schreibens neu aufgebaut wird (Abgleich, Blättern, eine
   Meldung der Live-Bearbeitung) oder das System dazwischengeht. Dann
   landete das Abheben woanders, S.isDrawing blieb stehen, und weil ein
   Stift unter Windows seine Kennung behält, galt jede spätere Bewegung
   – auch die schwebende – als Fortsetzung des Strichs. Bis zum
   Neustart.

   Deshalb zwei Sicherungen:
     · Jede Bewegung sagt in `buttons`, ob die Spitze aufliegt. Tut sie
       es nicht mehr, ist der Strich zu Ende, egal wo das Abheben blieb.
     · Ein Abheben, das bei keiner Seite ankommt, fängt das Dokument auf.
   Beendet wird jeweils von der Seite, auf der der Strich begann
   (S._strichAbheben) – nicht von der, über der der Stift gerade ist.

   >>> Und es kam trotzdem wieder <<<
   Beide Sicherungen glauben `buttons`. Hängt der Zustand im Stifttreiber
   selbst, meldet er auch beim Schweben „Spitze unten“ – nur der Druck
   verrät es, der ist dann 0. Steht er eine Weile lang auf 0, gilt der
   Strich als abgehoben. Nicht schon bei der ersten Meldung: mitten im
   Strich darf ein einzelner Messwert ausreißen, ohne dass der Rest des
   Strichs verloren geht. Über die Zeit statt über einen Zähler, weil
   dieselbe Meldung hier zweimal ankommt (Seite und Dokument).
   ══════════════════════════════════════════════════════════════════════ */
const OHNE_DRUCK_MS = 40;
let _ohneDruckSeit = null;

function keinKontaktMehr(e) {
  if (e.pointerType === 'touch') return false;   // ohne Kontakt keine Bewegung
  if (e.pointerType === 'pen') {
    // Spitze (1) oder Radierer-Ende (32); bei der Schlinge die Taste (2)
    const lasso = !!(S._cur?._lasso);
    const halt = lasso ? (1 | 2 | 32) : (1 | 32);
    if ((e.buttons & halt) === 0) { _ohneDruckSeit = null; return true; }
    // Die Schlinge an der Taste darf schweben – sie hat nie Druck
    if (lasso || e.pressure > 0) { _ohneDruckSeit = null; return false; }
    if (_ohneDruckSeit === null || e.timeStamp < _ohneDruckSeit) _ohneDruckSeit = e.timeStamp;
    if (e.timeStamp - _ohneDruckSeit < OHNE_DRUCK_MS) return false;
    _ohneDruckSeit = null;
    return true;
  }
  return e.buttons === 0;
}

document.addEventListener('pointermove', e => {
  if (!S.isDrawing || e.pointerId !== S._drawPointerId || !S._strichAbheben) return;
  if (keinKontaktMehr(e)) S._strichAbheben(e);
});
for (const art of ['pointerup', 'pointercancel']) {
  document.addEventListener(art, e => {
    if (e.pointerId === S._stiftOhneDruck) {
      S._stiftOhneDruck = null;
      /* Ohne Druck aufgesetzt und gleich wieder abgehoben: ein leichter Tipp.
         Er hat keinen Strich gemacht – auf einem Wort in schöner Schrift soll
         er trotzdem das Menü öffnen (ui/schoeneSchrift.js). Gemeldet: man
         musste mehrmals tippen. */
      const bei = S._stiftOhneDruckBei;
      S._stiftOhneDruckBei = null;
      if (art === 'pointerup' && e.pointerType === 'pen' && bei && performance.now() - bei.zeit < 400
          && Math.hypot(e.clientX - bei.x, e.clientY - bei.y) < 10) {
        window.SchoeneSchrift?.tippBei(e.clientX, e.clientY, document.elementFromPoint(e.clientX, e.clientY) || e.target);
      }
    }
    if (!S.isDrawing || e.pointerId !== S._drawPointerId || !S._strichAbheben) return;
    S._strichAbheben(e);
  });
}

/* ══════════════════════════════════════════════════════════════════════
   DIE RECHTE MAUSTASTE KREIST EIN, SIE RADIERT NICHT MEHR

   Gewünscht am 14. 11. 2026: „wie wähle ich mit der Maus etwas aus? Die
   rechte Taste sollte das tun, statt zu radieren." Am Stift ist die Taste
   am Schaft schon der Lasso – die rechte Maustaste ist dieselbe Taste
   („Rechtsklick"), also tut sie jetzt dasselbe. Radiert wird mit dem
   Radierer, oder mit dem Radierer-Ende des Stifts.
   ══════════════════════════════════════════════════════════════════════ */
/* Nach einer Schlinge mit der rechten Taste kommt noch das 'contextmenu' des Browsers (unter Windows beim
   Loslassen). Es gehört zu demselben Zug und darf nichts mehr öffnen. */
let _rechtsGekreist = false;
document.addEventListener('contextmenu', e => {
  if (!_rechtsGekreist) return;
  _rechtsGekreist = false;
  e.preventDefault();
}, true);

function istRadierTaste(e) {
  // Nur noch das Radierer-Ende des Stifts
  return e.pointerType === 'pen' && (e.button === 5 || !!(e.buttons & 32));
}

function istLassoTaste(e) {
  if (e.pointerType === 'pen' || e.pointerType === 'mouse') return e.button === 2 || !!(e.buttons & 2);
  return false;
}

document.addEventListener('pointerdown', e => {
  if (!window.stiftTastenZeigen || e.pointerType !== 'pen') return;
  if (typeof toast === 'function') toast('Stift: button ' + e.button + ', buttons ' + e.buttons);
}, true);

/** Der Strich, mit dem eingekreist wird: duenn und blass, er bleibt nicht. */
function baueLassoStrich(c) {
  return {
    path: [{ x: c.x, y: c.y, p: c.p }],
    color: 'rgba(90,90,110,.7)', width: 1.4, isHL: false, _lasso: true
  };
}

/**
 * Das Zeichenwerkzeug, zu dem der Stift greift, wenn gerade der Zeiger
 * gewaehlt ist. Der Radierer zaehlt nicht dazu: wer ihn zuletzt hatte und
 * dann auf den Zeiger ging, will beim naechsten Aufsetzen schreiben und
 * nicht weglöschen.
 */
function letztesZeichenwerkzeug() {
  const m = S._letzterStift;
  return (m === 'pen1' || m === 'pen2' || m === 'hl') ? m : 'pen1';
}

/**
 * Ist das eine gerade Linie?
 *
 * Nicht ueber die Anzahl der Punkte: eine am Lineal gezogene Linie hat
 * hundert davon und ist trotzdem schnurgerade. Gemessen wird, wie weit
 * der weiteste Punkt von der Verbindung zwischen Anfang und Ende abweicht.
 */
/* ══════════════════════════════════════════════════════════════════════
   EINE AM LINEAL GEZOGENE LINIE IST EINE LINIE

   >>> Gemeldet: „sie verhaelt sich nicht wie eine gerade Linie" <<<
   Wer sie auswaehlte, bekam die gewoehnliche Huelle statt der zwei
   Griffe an den Enden. Der Grund: canvas/strokeSelect.js erkennt eine
   Gerade daran, dass sie GENAU ZWEI Punkte hat (istGerade) – so entsteht
   sie beim Halten am Ende. Am Lineal entsteht sie anders: dort wird
   jeder einzelne Punkt auf die Kante geschoben, und am Ende liegen
   zweihundert davon aufgereiht auf einer Linie. Dasselbe Bild, ein
   anderer Inhalt.

   Sie wird deshalb beim Abheben auf ihre zwei Enden eingedampft. Das
   ist keine Vereinfachung, die etwas verliert – die Punkte dazwischen
   liegen ohnehin alle auf der Verbindung.

   >>> Warum die AEUSSERSTEN und nicht der erste und der letzte <<<
   Am Lineal faehrt man gern zweimal hin und her, um die Linie
   nachzuziehen. Dann liegt der letzte Punkt irgendwo in der Mitte, und
   „erster bis letzter" waere die halbe Linie. Gesucht sind die beiden,
   die am weitesten auseinanderliegen: erst der weiteste vom Anfang aus,
   dann der weiteste von dem aus. Bei Punkten auf einer Geraden findet
   das die echten Enden.
   ══════════════════════════════════════════════════════════════════════ */
function aeussereEnden(pts) {
  const weitesterVon = (q) => {
    let best = pts[0], weit = -1;
    for (const p of pts) {
      const d = (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y);
      if (d > weit) { weit = d; best = p; }
    }
    return best;
  };
  const a = weitesterVon(pts[0]);
  return { a: weitesterVon(a), b: a };
}

/**
 * Einen am Lineal gezogenen Strich auf seine zwei Enden bringen.
 * @returns {boolean} ob etwas geaendert wurde
 */
function linealStrichEindampfen(stroke) {
  if (!stroke || !stroke._amLineal) return false;
  delete stroke._amLineal;   // gehoert nicht in die gespeicherte Seite

  const pts = stroke.path;
  if (!pts || pts.length < 3 || stroke.isEraser || stroke.isHL) return false;

  const { a, b } = aeussereEnden(pts);
  if (Math.hypot(b.x - a.x, b.y - a.y) < 12) return false;
  for (const p of pts) {
    if (pointToLineDistance(p.x, p.y, a.x, a.y, b.x, b.y) > 2.5) return false;
  }

  stroke.path = [{ x: a.x, y: a.y, p: a.p }, { x: b.x, y: b.y, p: b.p }];
  return true;
}

function istGeraderStrich(s) {
  const pts = s && s.path;
  if (!pts || pts.length < 2) return false;
  const a = pts[0], b = pts.at(-1);
  if (Math.hypot(b.x - a.x, b.y - a.y) < 12) return false;
  if (pts.length === 2) return true;
  for (const p of pts) {
    if (pointToLineDistance(p.x, p.y, a.x, a.y, b.x, b.y) > 2.5) return false;
  }
  return true;
}

/* ══════════════════════════════════════════════════════════════════════
   DER RADIERER ZERSCHNEIDET, WAS ER TRIFFT

   >>> Wie es vorher war <<<
   Radiert wurde mit einem eigenen Strich, der wegnahm (destination-out)
   und in der Seite liegen blieb. Zwei Meldungen hingen daran:

     · „Über leerem Papier radiert, später etwas dorthin gezeichnet –
       man sieht, dass dort gelöscht wurde." Der Radierstrich wirkte auf
       alles, was vor ihm in der Liste stand. Wurde ein älterer Strich
       dorthin geschoben, eine Seite mit dem anderen abgeglichen oder
       etwas nachgeladen, schnitt er ein Loch hinein – wie eine
       unsichtbare Zeichnung, die mitwandert.
     · „Der Löschkreis ist grösser als der Kreis." Nebenher wurde jeder
       GERADE Strich ganz weggenommen, und als gerade galt schon jedes
       handgeschriebene l, jede 1 und jeder t-Balken. Nah herangezoomt
       sah man es deutlich: der Kreis streifte ein Ende, und der ganze
       Strich war fort.

   >>> Wie es jetzt ist <<<
   Getroffene Striche werden an der Kante des Kreises zerschnitten; was
   innen liegt, kommt weg, die Reste bleiben als eigene Striche mit
   neuer Kennung. Es bleibt kein Radierstrich zurück, der später noch
   irgendwo wirken könnte, und weggenommen wird genau, was der Kreis
   berührt: ein Punkt der Mittellinie ist getroffen, wenn er näher als
   Radius plus halbe Strichbreite liegt – dann reicht der Strich bis an
   den Kreis heran.

   Nur eine echte Linie (zwei Punkte: festgehalten oder am Lineal
   gezogen) geht weiterhin ganz – sie ist ein Ding, kein Gekritzel, und
   zwei Reste davon wollte niemand haben.

   Alte Hefte können noch Radierstriche enthalten. Sie werden beim Laden
   auf dieselbe Weise eingerechnet (core/data.js, radierstricheEinrechnen)
   und verschwinden dabei.
   ══════════════════════════════════════════════════════════════════════ */

/* Wie zerschnitten wird (zerschneide, radierIntervall) steht in
   core/data.js – dort braucht es auch das Laden alter Hefte. */

/** Eine echte Linie: zwei Punkte und lang genug, um eine zu sein. */
function istEchteLinie(s) {
  const pts = s && s.path;
  return !!pts && pts.length === 2
    && Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) >= 12;
}

let _radierBild = 0, _radierCanvas = null, _radierSeite = null;

/**
 * Radiert entlang der Strecke a–b (Seiten-Koordinaten).
 * Beim Aufsetzen ist a = b, dann ist es ein Kreis.
 */
function radiereBei(a, b, page, canvas) {
  const r = ERASER_SIZES[S.eraser.szIdx];
  const liste = S.strokeHistory[page.id] || [];
  const neu = [];
  let geaendert = false;

  for (const s of liste) {
    if (s.isEraser || !s.path || !s.path.length) { neu.push(s); continue; }
    const R = r + (s.width || 2) / 2;
    const teile = zerschneide(s.path, a, b, R);
    if (!teile) { neu.push(s); continue; }
    geaendert = true;
    if (istEchteLinie(s)) continue;
    for (const t of teile) neu.push({ ...s, id: strichKennung(), path: t });
  }

  const formenWeg = radiereFormen(a, b, page, r, canvas);
  // Wörter, die aus Handschrift entstanden sind, radiert man wie Handschrift (ui/schoeneSchrift.js)
  const woerterWeg = window.SchoeneSchrift ? window.SchoeneSchrift.radiere(page, canvas, a, b, r) : 0;
  if ((geaendert || formenWeg || woerterWeg) && S._cur) S._cur._radiert = true;
  if (!geaendert) return;

  S.strokeHistory[page.id] = neu;
  /* Neu gezeichnet wird einmal je Bild. Der Stift meldet sich öfter, und
     jedes Neuzeichnen malt die ganze Seite. */
  _radierCanvas = canvas; _radierSeite = page.id;
  if (!_radierBild) {
    _radierBild = requestAnimationFrame(() => {
      _radierBild = 0;
      if (_radierCanvas) redrawStrokes(_radierCanvas, S.strokeHistory[_radierSeite] || []);
    });
  }
}

/* ══════════════════════════════════════════════════════════════════════
   DER RADIERER ERWISCHT AUCH FORMEN

   Eine erkannte Form ist kein Strich mehr, sondern ein Objekt in
   page.objects (machDarausEinObjekt). Der Radierer arbeitete nur auf
   strokeHistory und ging deshalb glatt durch jedes Viereck hindurch -
   gemeldet aus der Nutzung.

   >>> Warum ganz und nicht stueckweise <<<
   Aus demselben Grund wie bei der echten Linie: eine Form ist ein
   geometrisches Ding, kein Farbauftrag. Ein halb weggeriebenes Viereck
   waere kein Viereck mehr, sondern Bruch.

   Getroffen ist, wer den RAND beruehrt - nicht die Flaeche. Sonst
   loeschte ein Wisch quer ueber die Seite jedes Rechteck, ueber dessen
   Inneres er zufaellig lief.

   >>> Der wirkliche Rand, nicht der Kasten <<<
   Hier wurde gegen die vier Kanten des umschliessenden Kastens geprüft,
   auch bei Ellipse, Dreieck und Linie. Eine schräge Linie hat ihren
   Kasten aber weit neben sich, eine Ellipse ihre Ecken im Leeren – der
   Radierer nahm Formen weg, die er sichtbar gar nicht berührt hatte.
   Jetzt wird der Umriss so nachgerechnet, wie canvas/shapes.js ihn
   zeichnet, samt Drehung.
   ══════════════════════════════════════════════════════════════════════ */
function formUmriss(o) {
  const strich = Number(o.strokeWidth);
  const sw = isFinite(strich) && strich > 0 ? strich
    : ((typeof SHAPE_DEFAULTS !== 'undefined' && SHAPE_DEFAULTS.strokeWidth) || 2);
  const w = Math.max(1, Number(o.w) || 0), h = Math.max(1, Number(o.h) || 0);
  const pad = sw / 2;
  let pts;
  switch (o.shapeType || 'rect') {
    case 'ellipse': {
      const cx = w / 2, cy = h / 2, rx = Math.max(0, w / 2 - pad), ry = Math.max(0, h / 2 - pad);
      pts = [];
      for (let i = 0; i <= 48; i++) {
        const t = (i / 48) * Math.PI * 2;
        pts.push({ x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) });
      }
      break;
    }
    case 'triangle':
      pts = [{ x: w / 2, y: pad }, { x: w - pad, y: h - pad }, { x: pad, y: h - pad }, { x: w / 2, y: pad }];
      break;
    case 'line':
    case 'arrow': {
      const enden = typeof shapeEnden === 'function' ? shapeEnden(o) : { p1: { x: 0, y: 1 }, p2: { x: 1, y: 0 } };
      const auf = (t, ganz) => pad + t * Math.max(0, ganz - pad * 2);
      pts = [{ x: auf(enden.p1.x, w), y: auf(enden.p1.y, h) }, { x: auf(enden.p2.x, w), y: auf(enden.p2.y, h) }];
      break;
    }
    default:
      pts = [{ x: pad, y: pad }, { x: w - pad, y: pad }, { x: w - pad, y: h - pad }, { x: pad, y: h - pad }, { x: pad, y: pad }];
  }
  // Gedreht wird um die Mitte des Kastens (canvas/objects.js, applyRotation)
  const rad = ((Number(o.rot) || 0) * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const ox = (Number(o.x) || 0) + w / 2, oy = (Number(o.y) || 0) + h / 2;
  return {
    breite: sw,
    pts: pts.map(p => {
      const dx = p.x - w / 2, dy = p.y - h / 2;
      return { x: ox + dx * cos - dy * sin, y: oy + dx * sin + dy * cos };
    })
  };
}

function radiereFormen(a, b, page, radius, canvas) {
  const objekte = page.objects;
  if (!Array.isArray(objekte) || !objekte.length) return false;

  const trifftRand = (o) => {
    const u = formUmriss(o);
    return zerschneide(u.pts, a, b, radius + u.breite / 2) !== null;
  };

  // Eine gesperrte Form ist Unterlage, kein Gekritzel (canvas/objects.js)
  const weg = objekte.filter(o => o && o.kind === 'shape' && !o.gesperrt && trifftRand(o));
  if (!weg.length) return false;
  entferneFormen(page, canvas, weg);
  return true;
}

/* Nimmt Formen von der Seite – vom Radierer und vom Wegkritzeln. */
function entferneFormen(page, canvas, weg) {
  const raus = new Set(weg.map(o => String(o.id)));
  page.objects = (page.objects || []).filter(o => !raus.has(String(o.id)));

  /* Derselbe Weg wie beim Loeschen ueber die Auswahlleiste
     (canvas/strokeSelect.js): Huelle weg, dann neu stapeln und melden. */
  const pageEl = canvas?.closest ? canvas.closest('[data-pgid]') : null;
  if (pageEl) {
    /* Dieselbe Auswahl wie objHuelle() in canvas/strokeSelect.js - die
       Funktion dort ist oertlich und von hier nicht erreichbar. */
    for (const o of weg) {
      const h = pageEl.querySelector('.obj-wrap[data-objid="' + CSS.escape(String(o.id)) + '"]');
      if (h) h.remove();
    }
    const layer = pageEl.querySelector('.j-objects');
    if (layer && typeof restackObjects === 'function') restackObjects(layer, page);
  }
  if (typeof noteObjectChanged === 'function') noteObjectChanged();
  return true;
}

/* ══════════════════════════════════════════════════════════════════════
   WEGKRITZELN

   Wie in vielen Notiz-Apps: mit dem Stift hin und her über ein Wort
   gekritzelt, und es ist weg – samt dem Gekritzel. Ob ein Strich ein
   Gekritzel ist und was darunter liegt, rechnet core/kritzelRechnung.js.

   Gelöscht wird alles, was mehrheitlich unter dem Gekritzel liegt:
   Handschrift, Formen, Wörter aus Handschrift (Schöne Schrift) und
   getippte Wörter. Liegt nichts darunter, bleibt der Strich ein Strich –
   wer eine Zickzack-Linie zeichnen will, kann das weiterhin.

   >>> Warum das Darunterliegende einen Teil der Fläche füllen muss <<<
   Schreibschrift („mmm") kehrt genauso oft um wie ein Gekritzel. Fällt
   dabei ein Pünktchen in die Fläche, das schon dastand, wäre es fort.
   Darum muss das Überkritzelte mindestens ANTEIL_FLAECHE der Fläche des
   Gekritzels einnehmen: wer etwas wegkritzelt, kritzelt über DAS, nicht
   über eine weite leere Fläche, in der zufällig ein Punkt liegt.

   Rückgängig: der Sicherungspunkt steht seit dem Aufsetzen des Strichs
   (handleDrawStart). Strg+Z bringt alles in einem Schritt zurück.
   ══════════════════════════════════════════════════════════════════════ */
const KRITZEL_ANTEIL_FLAECHE = 0.15;

function versucheWegzukritzeln(page, canvas, textDiv, stroke, dauer) {
  const K = window.KritzelRechnung;
  if (!K || !stroke || stroke.isHL || stroke.isEraser || S.readOnly) return false;
  const liste = S.strokeHistory[page.id] || [];
  // Schon zur Form oder Linie geworden: dann ist es kein Strich mehr
  if (!liste.includes(stroke)) return false;
  // Langsam darübergefahren ist kein Gekritzel (core/kritzelRechnung.js, MIN_TEMPO)
  const zoom = typeof getZoom === 'function' ? getZoom() : 1;
  const k = K.alsKritzel(stroke.path, stroke.width, { dauer, zoom });
  if (!k) return false;

  // Was unter dem Gekritzel liegt, samt einem gemeinsamen Kasten (Seiten-Pixel)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const umfasse = (pts) => { for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); } };

  const striche = liste.filter(s => s !== stroke && !s.isEraser && Array.isArray(s.path) && s.path.length
    && K.strichUnter(k, s.path));
  for (const s of striche) umfasse(s.path);

  // Eine gesperrte Form ist Unterlage (canvas/objects.js), wie beim Radierer
  const formen = (Array.isArray(page.objects) ? page.objects : []).filter(o => o && o.kind === 'shape' && !o.gesperrt
    && K.strichUnter(k, formUmriss(o).pts));
  for (const o of formen) umfasse(formUmriss(o).pts);

  // Wörter: die gibt nur der Editor her, und auf dem Bildschirm – umrechnen in Seiten-Pixel
  let woerter = [];
  const editor = textDiv && textDiv._seitenEditor;
  if (editor && typeof editor.woerterImBereich === 'function' && canvas.offsetWidth > 0) {
    const pr = canvas.getBoundingClientRect();
    const zoom = pr.width / canvas.offsetWidth;
    const zuSeite = (r) => ({ x0: (r.left - pr.left) / zoom, y0: (r.top - pr.top) / zoom, x1: (r.right - pr.left) / zoom, y1: (r.bottom - pr.top) / zoom });
    const kk = k.kasten;
    const bereich = { left: pr.left + kk.x0 * zoom, top: pr.top + kk.y0 * zoom, right: pr.left + kk.x1 * zoom, bottom: pr.top + kk.y1 * zoom };
    const pgEl = canvas.closest('[data-pgid]');
    let gesperrt = null;
    woerter = editor.woerterImBereich(bereich).filter(w => {
      if (!K.rechteckUnter(k, zuSeite(w.rechteck))) return false;
      // Live: eine Zeile, die gerade jemand anderem gehört, bleibt (ui/collab.js)
      const wer = window.Collab && typeof Collab.trifftSperrband === 'function' && pgEl
        && Collab.trifftSperrband((w.rechteck.left + w.rechteck.right) / 2, (w.rechteck.top + w.rechteck.bottom) / 2, pgEl);
      if (wer) { gesperrt = wer; return false; }
      return true;
    });
    if (gesperrt && typeof Collab.warnLocked === 'function') Collab.warnLocked(gesperrt);
    for (const w of woerter) { const r = zuSeite(w.rechteck); umfasse([{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y1 }]); }
  }

  if (!striche.length && !formen.length && !woerter.length) return false;

  // Füllt das Überkritzelte genug von der Fläche des Gekritzels? (siehe oben)
  const kk = k.kasten;
  const flaeche = Math.max(1, (kk.x1 - kk.x0) * (kk.y1 - kk.y0));
  const ueberlapp = Math.max(0, Math.min(x1, kk.x1) - Math.max(x0, kk.x0)) * Math.max(0, Math.min(y1, kk.y1) - Math.max(y0, kk.y0));
  if (ueberlapp / flaeche < KRITZEL_ANTEIL_FLAECHE) return false;

  const weg = new Set(striche);
  weg.add(stroke);
  S.strokeHistory[page.id] = liste.filter(s => !weg.has(s));
  if (formen.length) entferneFormen(page, canvas, formen);
  if (woerter.length) editor.entferneWoerter(woerter);
  return true;
}

/* ══════════════════════════════════════════════════════════════════════
   NACH DEM AUSWAEHLEN NICHT AUCH NOCH IN DEN TEXT TIPPEN

   Mit dem Finger etwas auszuwaehlen setzte gleich darauf die
   Schreibmarke in die Zeile darunter – und auf einem Tablet faehrt dann
   die Bildschirmtastatur heraus, obwohl niemand schreiben wollte. Zweimal
   gemeldet: fuer Striche und fuer Formen.

   >>> Warum preventDefault am pointerdown dafuer nicht reicht <<<
   Bei einer BERUEHRUNG entstehen die Maus-Ersatzereignisse nicht aus dem
   Zeiger-, sondern aus dem Beruehrungsereignis. Ein abgewehrtes
   pointerdown haelt sie nicht auf; der Klick kommt trotzdem, und mit ihm
   der Fokus. Abgewehrt werden muss deshalb das mousedown selbst – und nur
   dieses eine, nur wenn es im Text landet.
   ══════════════════════════════════════════════════════════════════════ */
function unterdrueckeTextTipp() {
  const imText = ev => ev.target && ev.target.closest && ev.target.closest('.j-text');

  const aus = () => {
    document.removeEventListener('mousedown', aufMausdruck, true);
    document.removeEventListener('click', aufKlick, true);
    clearTimeout(uhr);
  };
  function aufMausdruck(ev) { if (imText(ev)) { ev.preventDefault(); ev.stopPropagation(); } }
  function aufKlick(ev) { if (imText(ev)) { ev.preventDefault(); ev.stopPropagation(); } aus(); }

  const uhr = setTimeout(aus, 600);
  document.addEventListener('mousedown', aufMausdruck, true);
  document.addEventListener('click', aufKlick, true);

  /* Stand die Marke schon vorher im Text, ist die Tastatur bereits
     draussen – dann hilft nur, den Fokus wirklich abzugeben. */
  const a = document.activeElement;
  if (a?.classList?.contains('j-text')) a.blur();
}

/**
 * Abstand eines Punktes von einer Strecke.
 *
 * >>> Warum die Laenge abgefangen wird <<<
 * Liegen Anfang und Ende einer Strecke aufeinander – der Stift hat
 * zweimal dieselbe Stelle gemeldet, das kommt bei langsamem Aufsetzen
 * regelmaessig vor –, dann ist dx*dx + dy*dy null. Die Rechnung darunter
 * teilte dadurch durch null, t wurde NaN und das Ergebnis ebenfalls. Und
 * ein Vergleich MIT NaN ist immer falsch: der Strich galt an dieser
 * Stelle als „weit weg" und liess sich weder anwaehlen (strokeSelect.js)
 * noch vom Radierer treffen (radiereBei). Ohne Fehlermeldung,
 * es tat einfach nichts.
 *
 * Bei einer Strecke ohne Laenge ist der Abstand schlicht der Abstand zum
 * Punkt selbst.
 */
function pointToLineDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const laenge2 = dx * dx + dy * dy;
  if (laenge2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / laenge2));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function strokeErase(c, page, canvas) {
  const r = ERASER_SIZES[S.eraser.szIdx]; const before = S.strokeHistory[page.id].length;
  S.strokeHistory[page.id] = S.strokeHistory[page.id].filter(s => {
    if (s.isEraser) return true;
    const pts = s.path;
    if (!pts || pts.length === 0) return true;
    /* Getroffen ist, was der Kreis BERÜHRT – also bis zur halben
       Strichbreite neben der Mittellinie, wie beim Pixelradierer. */
    const R = r + (s.width || 2) / 2;
    if (pts.some(pt => Math.hypot(pt.x - c.x, pt.y - c.y) < R)) return false;
    // Auch die Strecken dazwischen – eine Linie hat nur zwei Punkte
    for (let i = 0; i < pts.length - 1; i++) {
      const dist = pointToLineDistance(c.x, c.y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      if (dist < R) return false;
    }
    return true;
  });
  if (S.strokeHistory[page.id].length < before) {
    if (S._strichRadierer) S._strichRadierer.traf = true;
    redrawStrokes(canvas, S.strokeHistory[page.id]);
    page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id]));
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
  }

  // Wörter, die aus Handschrift entstanden sind, radiert man wie Handschrift (ui/schoeneSchrift.js)
  if (window.SchoeneSchrift?.radiere(page, canvas, c, c, r) && S._strichRadierer) S._strichRadierer.traf = true;

  /* Eine Form sieht aus wie ein Strich, ist aber ein Objekt auf der Seite: der
     Radierer fuhr bisher einfach darüber hinweg. Eine gesperrte Form ist eine
     Unterlage und bleibt liegen (canvas/objects.js, objGesperrt). */
  const formen = (page.objects || []).filter(o => o && o.kind === 'shape' && !o.gesperrt
    && c.x >= (o.x || 0) - r && c.x <= (o.x || 0) + (o.w || 0) + r
    && c.y >= (o.y || 0) - r && c.y <= (o.y || 0) + (o.h || 0) + r);
  if (formen.length) {
    if (S._strichRadierer) S._strichRadierer.traf = true;
    const pgEl = canvas.closest('.j-page');
    const weg = new Set(formen.map(o => String(o.id)));
    page.objects = page.objects.filter(o => !weg.has(String(o && o.id)));
    for (const o of formen) {
      const huelle = pgEl && pgEl.querySelector('.obj-wrap[data-objid="' + CSS.escape(String(o.id)) + '"]');
      if (huelle) huelle.remove();
    }
    if (typeof noteObjectChanged === 'function') noteObjectChanged();
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
  }
}

/* ══════════════════════════════════════════════════════════════════════
   JEDER STRICH BEKOMMT EINE KENNUNG

   >>> Warum das noetig ist <<<
   Ein Strich geht ueber Firestore mit arrayUnion hinaus (appendStrokes in
   core/share.js), und arrayUnion nimmt nur auf, was noch nicht drinsteht –
   bei TIEFEM Vergleich. Zwei wirklich gleiche Striche galten damit als
   einer: zweimal derselbe Punkt an derselben Stelle, ein Doppeltipp mit
   dem Stift, zwei kurze Striche im Raster. Der zweite kam beim anderen nie
   an und war nach dem naechsten Laden auch beim Urheber weg.

   Mit einer Kennung sind zwei gleich AUSSEHENDE Striche verschieden. Der
   Schutz gegen den Doppelversand bleibt trotzdem: derselbe Strich, zweimal
   geschickt, traegt beide Male dieselbe Kennung.

   Alte Hefte haben sie nicht. Das ist in Ordnung – die Kennung wird
   nirgends vorausgesetzt, sie geht nur in den Vergleich ein.
   ══════════════════════════════════════════════════════════════════════ */
function strichKennung() {
  return (typeof uid === 'function')
    ? uid()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function buildStroke(c) {
  const m = S.mode;
  const start = { path: [{ x: c.x, y: c.y, p: c.p }], id: strichKennung() };
  if (m === 'pen1') return { ...start, color: S.pen1.color, width: PEN_SIZES[S.pen1.szIdx], isHL: false };
  if (m === 'pen2') return { ...start, color: S.pen2.color, width: PEN_SIZES[S.pen2.szIdx], isHL: false };
  if (m === 'hl')   return { ...start, color: S.hl.color,   width: HL_SIZES[S.hl.szIdx],   isHL: true };
  return { ...start, color: '#000', width: 4, isHL: false };
}

