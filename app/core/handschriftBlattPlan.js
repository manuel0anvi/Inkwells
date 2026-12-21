'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DER PLAN FÜR DAS ÜBERSETZTE BLATT – MIT BILANZ

   Das Blatt neben einer Seite ist eine Kopie, in der die Handschrift als
   Druckschrift steht. Was darauf kommt und in welcher Reihenfolge, entscheidet
   DIESES Modul – eine reine Rechnung auf Daten, ohne Oberfläche. ui/handschriftBlatt.js
   zeichnet nur, was hier herauskommt.

   >>> Warum das eigene Modul <<<
   Vorher entschied der Zeichencode nebenbei, und jede Regel galt für sich. Das Ergebnis
   waren Fehler einer Art: etwas ging STILL VERLOREN (ein Strich, ein Bild, die Hälfte
   einer Beschriftung) oder stand DOPPELT da (eine Tabelle als Bild und als Text). Jeder
   gemeldete Fall liess sich flicken, aber der nächste kam. Dieses Modul schliesst die
   Art selbst aus:

   >>> Die Bilanz <<<
   Jeder Strich der Seite, jedes Objekt und jeder getippte Block landet in GENAU EINER
   Schublade, und die Schubladen sind gezählt (`bilanz`):

     Striche    text         wurde gelesen und steht als Text da
                zeichnung    steht in einer Zeichnung
                bild         liegt auf einem Bild und wird mit ihm gezeichnet
                rahmen       Linien einer Tabelle oder eines Kastens: der Inhalt steht als Text, der Rahmen entfällt
                verbindung   ein langer Strich zwischen Schrift (Pfeil, Linie): wird gezeichnet
                rest         gehört zu nichts von dem: wird als Zeichnung gezeichnet – NIE verworfen
                fussel       ein Punkt, ein Fleck: zählt nicht (kein Inhalt)
     Objekte    jedes steht da – als Objekt, oder als Text, wo das Bild nur Text zeigte
     Getippt    jeder Block steht da

   Ein Strich, der keiner Schublade zugeordnet ist, kann nicht vorkommen: der Rest ist die
   Auffangschublade. Das prüft test-handschrift-plan.js an zufälligen Seiten, und
   scripts/pruefe-heft.js prüft damit ein ganzes echtes Heft.

   >>> Die Reihenfolge des Modells <<<
   Beim Lesen bekommt das Modell nummerierte graue Kästen für alles, was nicht abgeschrieben wird, und gibt die Seite in
   Lesereihenfolge zurück, mit Ankern („@B1") an den Stellen, wo die Kästen vorkommen (`eintrag.folge`, `eintrag.anker`).
   Der Plan benutzt das NUR, wenn es streng stimmig ist: die Abschnitte stehen vollständig und in ihrer Reihenfolge darin,
   und ein Anker, den es nicht (mehr) gibt, wird übergangen. Sonst – bei fehlender oder zweifelhafter Antwort – gilt
   unverändert die Ordnung nach Höhe auf der Seite. Die Inhalte kommen nie vom Modell; es bestimmt nur die Stelle.

   >>> Nebeneinander, ohne die Logik zu verlieren <<<
   Die Reihenfolge der Stücke ist IMMER linear (`flach`): so, wie ein Mensch die Seite liest, und so
   dienen sie später Karteikarten und Zusammenfassungen. Stand etwas auf der Seite NEBENEINANDER (ein Bild
   rechts vom Absatz, zwei Aufgaben in Spalten), darf die DARSTELLUNG es nebeneinander setzen: aufeinander
   folgende Stücke, die auf der Seite in derselben Höhe durch Luft getrennt stehen, bilden eine `reihe`.
   In der Reihe bleibt die Lesereihenfolge die des Plans (die Stücke stehen im Dokument in dieser Reihenfolge);
   nur die Anzeige ordnet sie nach ihrer Lage von links nach rechts (`rang`). Wo nicht klar ist, dass etwas
   nebeneinander steht, bleibt es untereinander.

   Die Regeln, die darin stecken (jede aus einem echten Fehler):
     · Ein Bild wird NUR zu Text, wenn ausschliesslich Text darauf steht. „[Abbildung]" irgendwo
       im gelesenen Text heisst: das Bild zeigt auch etwas anderes – es bleibt Bild, sein Text entfällt.
     · Eine Zeichnung entfällt NUR, wenn viele gelesene Textstriche IN ihr liegen (eine Tabelle, deren Zahlen
       gelesen wurden) – gezählt werden Striche, nicht die Kästen: ein Textabschnitt mit grossem Umriss neben einem
       Diagramm überdeckt dessen Fläche, ohne dass dort Text stünde (so ging im echten Heft eine Zeichnung verloren).
     · In einer Zeichnung zählt der ORT: jeder Strich in ihrem Gebiet gehört dazu (Achse, Beschriftung).
     · Striche auf einem Bild (Pfeil, Kreis, Anstreichung) werden mit dem Bild gezeichnet.
     · Ein langer, nicht waagrechter Strich zwischen Schrift (Pfeil) wird gezeichnet: der Text trägt ihn nicht.
     · Eine Skizze bleibt EINE Zeichnung: Zeichnungsblöcke, die nahe beieinander oder ineinander liegen, werden vereint, BEVOR eine Regel
       über sie entscheidet (sonst konnte die Erkennung eine Skizze in der Mitte teilen und eine Hälfte entfiel oder stand allein).
     · Ein Rahmen (Kreis um eine Formel, Kasten, Tabellenlinien) entfällt nur, wenn sein Inhalt WIRKLICH gelesen wurde – dann steht der
       Text umrahmt da (`umrahmt`: die Hervorhebung bleibt). Wurde nichts darin gelesen, wird der Rahmen mit allem darin gezeichnet:
       eine eingekreiste Formel, die das Modell nicht abgeschrieben hat, ging sonst samt Kreis verloren.
     · Reststriche nahe einer Zeichnung gehören zu ihr (die Spitze am Ende einer Achse, ihr „t"), statt als
       eigenes Bild darunter zu stehen.
   ══════════════════════════════════════════════════════════════════════ */

(function (global) {
  const GROSS = 2.5;               // länger als so viele Schrifthöhen: kein Buchstabe
  const VERBINDUNG_LANG = 8;       // so lang (in Schrifthöhen) muss ein Strich zwischen Schrift sein, um gezeichnet zu werden
  const BEDECKT = 0.35;            // so viel einer Zeichnung muss gelesener Text bedecken, damit sie ÜBERHAUPT in Frage kommt, zu entfallen
  const TABELLE_TEXTSTRICHE = 8;   // und so viele gelesene Textstriche müssen in ihr liegen …
  const TABELLE_VERHAELTNIS = 1.5; // … und mindestens so viel mal mehr als sie eigene Striche hat (eine Tabelle: wenige Linien, viele Ziffern)
  const NAH = 12;                  // Rand um das Gebiet einer Zeichnung (Seiteneinheiten)
  const REST_ABSTAND = 2;          // Reststriche näher als so viele Schrifthöhen gehören zu einer Zeichnung
  const FUSSEL = 1.2;              // kleiner als so viele Schrifthöhen (und wenige Striche): ein Fleck
  const MERGE_ZEICHNUNG = 3;       // Zeichnungsblöcke so nah (in Schrifthöhen) beieinander sind EINE Zeichnung
  const ANSCHLUSS = 4;             // Reststriche so nah (in Schrifthöhen) an einer Zeichnung gehören zu ihr (Pfeilspitze, Achsenbeschriftung)
  const FORM_GANZ = 0.8;           // so viel der Striche eines Abschnitts in einer Form: der Abschnitt IST ihr Inhalt (steht umrahmt da)
  const RAHMEN_RAND = 0.15;       // Tinte so nah (Anteil der kürzeren Seite) an einer Seite ihres Gebiets liegt AN dieser Seite
  const RAHMEN_SEITE = 0.4;        // so viel jeder der vier Seiten muss gedeckt sein: ein Kasten oder Kreis (eine Ellipse deckt gut 0.5)
  const OBEN_UNBEKANNT = -1e5;     // darunter gilt die Höhe eines Blocks als unbekannt: er steht oben

  // Nebeneinander: wann zwei Stücke auf der Seite in einer Reihe stehen
  const SPALTE_MAX = 0.62;         // ein Stück, das breiter ist als so viel der Seite, ist eine ganze Zeile (nie in einer Reihe)
  const LUECKE_MIN = 8;            // so viel Luft muss zwischen zwei Spalten sein (Seiteneinheiten)
  const UEBERLAPP_MIN = 0.35;      // so viel ihrer Höhe müssen zwei Stücke gemeinsam haben, um nebeneinander zu stehen
  const SELBE_ZEILE = 0.7;         // ab so viel gemeinsamer Höhe stehen zwei Stücke in derselben Zeile (dann braucht es keine Luft)
  const REIHE_MAX = 3;             // höchstens so viele Spalten

  const gueltig = (s) => !!s && !s.isEraser && !s.isHL && Array.isArray(s.path) && s.path.length > 0;

  function ausdehnung(s) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of s.path) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
    }
    if (!Number.isFinite(x0)) return null;
    return { x0, y0, x1, y1, mx: (x0 + x1) / 2, my: (y0 + y1) / 2, b: x1 - x0, h: y1 - y0, gross: Math.max(x1 - x0, y1 - y0) };
  }

  /**
   * Umschliessen diese Striche ein Rechteck wie ein Rahmen? An jeder der vier Seiten ihres Gebiets muss Tinte über mindestens
   * die Hälfte der Seite laufen (ein Kasten, ein Kreis). Ein Pfeil, eine Klammer oder eine einzelne Linie tut das nicht.
   */
  function istRahmen(gruppe, r) {
    const b = r.x1 - r.x0, h = r.y1 - r.y0;
    const rand = Math.max(3, RAHMEN_RAND * Math.min(b, h));
    // Die Punkte der Tinte (Strecken dazwischen aufgefüllt), damit eine gerade Linie nicht nur aus zwei Endpunkten besteht
    const punkte = [];
    const schritt = Math.max(2, Math.min(b, h) / 40);
    for (const k of gruppe) {
      const p = k.pfad;
      for (let i = 0; i < p.length; i++) {
        if (!p[i] || !Number.isFinite(p[i].x) || !Number.isFinite(p[i].y)) continue;
        punkte.push(p[i]);
        const q = p[i + 1];
        if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) continue;
        const n = Math.floor(Math.hypot(q.x - p[i].x, q.y - p[i].y) / schritt);
        for (let j = 1; j < n; j++) punkte.push({ x: p[i].x + (q.x - p[i].x) * j / n, y: p[i].y + (q.y - p[i].y) * j / n });
      }
    }
    // Wieviel einer Seite ist von Tinte nahe dieser Seite gedeckt? (Lücken bis 2 Schritte gelten als gedeckt)
    const deckung = (werte, laenge) => {
      werte.sort((p, q) => p - q);
      let gedeckt = 0;
      for (let i = 1; i < werte.length; i++) if (werte[i] - werte[i - 1] <= 2 * schritt) gedeckt += werte[i] - werte[i - 1];
      return gedeckt / Math.max(1, laenge);
    };
    const oben = deckung(punkte.filter(p => p.y <= r.y0 + rand).map(p => p.x), b);
    const unten = deckung(punkte.filter(p => p.y >= r.y1 - rand).map(p => p.x), b);
    const links = deckung(punkte.filter(p => p.x <= r.x0 + rand).map(p => p.y), h);
    const rechts = deckung(punkte.filter(p => p.x >= r.x1 - rand).map(p => p.y), h);
    return Math.min(oben, unten, links, rechts) >= RAHMEN_SEITE;
  }

  /** Wieviel eines Rechtecks bedecken die Gebiete? (0 bis 1) */
  function bedeckung(b, gebiete) {
    const flaeche = Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
    let summe = 0;
    for (const g of gebiete) {
      const w = Math.min(b.x1, g.x1) - Math.max(b.x0, g.x0), h = Math.min(b.y1, g.y1) - Math.max(b.y0, g.y0);
      if (w > 0 && h > 0) summe += w * h;
    }
    return Math.min(1, summe / flaeche);
  }

  const inRechteck = (e, r, rand) => e.mx >= r.x0 - rand && e.mx <= r.x1 + rand && e.my >= r.y0 - rand && e.my <= r.y1 + rand;

  /** Ein Strich zwischen Schrift: lang, und weder waagrecht (Unterstrich, Bruchstrich) noch senkrecht-schmal (Tabellenlinie). */
  function istVerbindung(e, schrift) {
    if (e.gross < VERBINDUNG_LANG * schrift) return false;
    return e.h > 0.25 * e.b;
  }

  /**
   * @param {object} e
   * @param {Array}  e.strokes   die Striche der Seite
   * @param {Array}  e.objects   die Objekte der Seite (page.objects)
   * @param {Array<{id:string, y:number}>} e.getippt  die getippten Blöcke mit ihrer Höhe auf der Seite
   * @param {object} e.eintrag   der gelesene Text: { zeilen, bloecke, ohneEintrag }
   * @param {object} [e.layout]  die Erkennung der Striche (HandschriftLayout.analysiere): sie weiss, welche Striche Rahmen sind
   * @param {number} [e.schrift] Schrifthöhe der Seite (Seiteneinheiten)
   * @returns {{items:Array, bilanz:object}}
   */
  function plane(e) {
    const strokes = Array.isArray(e.strokes) ? e.strokes : [];
    const objects = Array.isArray(e.objects) ? e.objects : [];
    const getippt = Array.isArray(e.getippt) ? e.getippt : [];
    const eintrag = e.eintrag || { zeilen: [], bloecke: [] };
    const schrift = e.schrift > 0 ? e.schrift : 20;

    // ── Die Striche ────────────────────────────────────────────────────
    const st = [];
    strokes.forEach((s, i) => {
      if (!gueltig(s)) return;
      const x = ausdehnung(s);
      if (x) st.push({ id: s.id || ('#' + i), ex: x, pfad: s.path });
    });
    const schublade = new Map();                       // id -> Name
    const frei = () => st.filter(k => !schublade.has(k.id));

    const zeilen = eintrag.zeilen || [];
    const textIds = new Set();
    for (const z of zeilen) if (z.quelle !== 'bild' && z.quelle !== 'pdf') for (const id of z.strichIds || []) textIds.add(id);
    /* Was die Kontrolle der KI als FEHLEND gemeldet hat (mit einem Ort auf der Seite), gilt nicht als gelesen: die Striche dort
       werden gezeichnet, auch wenn sie einem Abschnitt zugeordnet wurden. Der Hinweis bietet an, den Text zu ergänzen; ist er
       ergänzt, verschwindet der Hinweis (ui/handschriftSeite.js, ordneNeu) und mit ihm die Zeichnung. „So lassen" lässt sie stehen. */
    const ungedeckt = new Set();
    for (const h of eintrag.hinweise || []) {
      if (h.art !== 'abgleich' || h.typ !== 'fehlt' || !h.gebiet) continue;
      for (const k of st) if (textIds.has(k.id) && inRechteck(k.ex, h.gebiet, 0)) { textIds.delete(k.id); ungedeckt.add(k.id); }
    }
    const zeichnungsIds = new Set();
    for (const b of eintrag.bloecke || []) if (b.typ === 'zeichnung') for (const id of b.strichIds || []) zeichnungsIds.add(id);

    // ── Bilder: Text nur bei REINEM Text ───────────────────────────────
    const bildTexte = new Map(zeilen.filter(z => z.quelle === 'bild' && z.objektId).map(z => [z.objektId, z]));
    const nurText = (id) => {
      const z = bildTexte.get(id);
      return z && !z.abbildung && !/\[Abbildung\]/i.test(z.text || '') && String(z.text || '').trim() ? z : null;
    };

    const items = [];
    const entfallen = [];              // Zeichnungen, die der Text ersetzt (Tabellen): mit der Begründung
    const umrahmt = new Set();         // Abschnitte, die in einem Rahmen (Kreis, Kasten, Form) stehen
    const zeileVon = new Map();        // Strich -> gelesener Abschnitt
    for (const z of zeilen) if (z.quelle !== 'bild' && z.quelle !== 'pdf') for (const id of z.strichIds || []) if (textIds.has(id)) zeileVon.set(id, z.id);

    // Objekte: jedes steht da. Ein Bild, das KEIN reines Text-Bild ist, nimmt die Striche mit, die darauf liegen.
    for (const o of objects) {
      if (!o) continue;
      const y = Number(o.y) || 0;
      const text = o.kind === 'image' ? nurText(o.id) : null;
      const kasten = Number.isFinite(o.x) && Number.isFinite(o.w) && Number.isFinite(o.h) ? { x0: o.x, y0: y, x1: o.x + o.w, y1: y + o.h } : null;
      if (text) { items.push({ art: 'bildtext', objektId: o.id, text: text.text, y: y + 0.5, kasten }); continue; }
      const ueber = [];
      if (o.kind === 'image' && Number.isFinite(o.x) && Number.isFinite(o.w) && Number.isFinite(o.h)) {
        const r = { x0: o.x, y0: y, x1: o.x + o.w, y1: y + o.h };
        for (const k of frei()) {
          if (inRechteck(k.ex, r, 0) && (zeichnungsIds.has(k.id) || k.ex.gross > GROSS * schrift)) { ueber.push(k.id); schublade.set(k.id, 'bild'); }
        }
      }
      /* Eine Form (Kasten, Kreis, Ellipse), die Handschrift umschliesst – eine eingekreiste oder umrahmte Formel:
         · Ist das, was darin steht, ein EIGENER gelesener Abschnitt (seine Striche liegen fast alle in der Form), steht er umrahmt da,
           und die Form ist dieser Rahmen.
         · Sonst wird die Form MIT der Handschrift darin gezeichnet. Ob das Modell den Inhalt mitten in einem grösseren Abschnitt
           abgeschrieben hat, lässt sich nicht prüfen – stand er nicht im Text, war er samt Kasten weg (nur ein leerer Rahmen blieb). */
      let alsRahmen = null;
      // (Auf einer ungelesenen Seite steht die ganze Handschrift als Kopie da – samt dem, was in der Form steht)
      if (!eintrag.ohneEintrag && o.kind === 'shape' && o.shapeType !== 'line' && o.shapeType !== 'arrow' && kasten && o.w >= schrift && o.h >= schrift) {
        const innen = frei().filter(k => !zeichnungsIds.has(k.id) && inRechteck(k.ex, kasten, 0));
        if (innen.length) {
          const besitzer = new Set(innen.map(k => zeileVon.get(k.id) || null));
          const z = besitzer.size === 1 ? [...besitzer][0] : null;
          const zeile = z ? zeilen.find(x => x.id === z) : null;
          const ganz = zeile ? (zeile.strichIds || []).filter(id => innen.some(k => k.id === id)).length : 0;
          if (zeile && String(zeile.text || '').trim() && ganz >= FORM_GANZ * (zeile.strichIds || []).length) {
            alsRahmen = zeile.id;
            umrahmt.add(zeile.id);
          } else {
            for (const k of innen) { ueber.push(k.id); schublade.set(k.id, 'bild'); }
          }
        }
      }
      items.push({ art: 'objekt', objekt: o, ueber, y, kasten, alsRahmen });
    }

    // ── Zeichnungen und Abbildungen ────────────────────────────────────
    const textGebiete = zeilen.filter(z => z.quelle !== 'bild' && z.gebiet).map(z => z.gebiet);
    const bloecke = [...(eintrag.bloecke || [])];
    if (eintrag.ohneEintrag) {
      // Noch nicht gelesen: die ganze Handschrift steht als ein Bild da – so fehlt auch dann nichts
      const ids = st.map(k => k.id);
      if (ids.length) {
        const b = { x0: Math.min(...st.map(k => k.ex.x0)), y0: Math.min(...st.map(k => k.ex.y0)), x1: Math.max(...st.map(k => k.ex.x1)), y1: Math.max(...st.map(k => k.ex.y1)) };
        bloecke.push({ id: 'alle', typ: 'zeichnung', bbox: b, strichIds: ids, ungelesen: true });
      }
    }
    // Eine Skizze, die die Erkennung in zwei Blöcke geteilt hat, ist EINE Zeichnung – vereint, bevor eine Regel über sie entscheidet
    const vereint = vereinigeZeichnungen(bloecke, MERGE_ZEICHNUNG * schrift);
    bloecke.length = 0;
    bloecke.push(...vereint);
    for (const b of bloecke) {
      if (!b.bbox) continue;
      if (b.typ === 'zeichnung') {
        if (!b.ungelesen && textGebiete.length && bedeckung(b.bbox, textGebiete) >= BEDECKT) {
          const eigene = (b.strichIds || []).length;
          const textInnen = st.filter(k => textIds.has(k.id) && !(b.strichIds || []).includes(k.id) && inRechteck(k.ex, b.bbox, 0)).length;
          if (textInnen >= TABELLE_TEXTSTRICHE && textInnen >= TABELLE_VERHAELTNIS * eigene) {
            // Der Text genügt: die Linien dieser Zeichnung (Tabellenrahmen) sind im Text aufgegangen, ihr Inhalt steht als Text da
            for (const id of b.strichIds || []) if (!schublade.has(id)) schublade.set(id, 'rahmen');
            entfallen.push({ block: b.id, textInnen, eigene });
            continue;
          }
        }
        const ids = new Set(b.strichIds || []);
        const mit = [];
        for (const k of frei()) if (ids.has(k.id) || inRechteck(k.ex, b.bbox, NAH)) mit.push(k);
        if (!mit.length) continue;
        mit.forEach(k => schublade.set(k.id, 'zeichnung'));
        items.push({ art: 'zeichnung', strichIds: mit.map(k => k.id), y: b.bbox.y0, bbox: b.bbox, blockBbox: b.bbox, blockId: b.id, ungelesen: !!b.ungelesen, kasten: b.bbox });
      } else if (b.typ === 'pdfbild') {
        const text = nurText(b.id);
        if (text) items.push({ art: 'bildtext', objektId: b.id, text: text.text, y: b.bbox.y0 + 0.5, kasten: b.bbox });
        else items.push({ art: 'pdfbild', block: b, y: b.bbox.y0, kasten: b.bbox });
      }
    }

    // ── Alles Übrige: Rahmen, Text, Verbindung oder Rest ───────────────
    /* Eine Tabelle oder ein Kasten verliert beim Lesen seinen Rahmen, nicht seinen Inhalt: die Zahlen stehen als Text da. Die
       Linien selbst gehören zu nichts, was gezeichnet wird – sie sind „im Text aufgegangen", nicht verloren. */
    const rahmenIds = new Set();
    for (const b of (e.layout && e.layout.bloecke) || []) {
      if ((b.typ !== 'tabelle' && b.typ !== 'kasten') || !b.bbox) continue;
      /* Gilt der Rahmen als aufgegangen, muss etwas darin GELESEN worden sein: Striche im Rahmen, die zu einem gelesenen Abschnitt gehören.
         Sonst (das Modell hat die eingekreiste Formel nicht abgeschrieben) bleibt der Rahmen ein Rest und wird mit dem Inhalt gezeichnet. */
      const innen = st.filter(k => !(b.strichIds || []).includes(k.id) && inRechteck(k.ex, b.bbox, 0));
      const gelesen = innen.filter(k => textIds.has(k.id));
      if (!gelesen.length) continue;
      for (const id of b.strichIds || []) rahmenIds.add(id);
      if (b.typ === 'kasten') for (const z of zeilen) if ((z.strichIds || []).some(id => gelesen.some(k => k.id === id))) umrahmt.add(z.id);
    }
    const uebrig = [];
    for (const k of frei()) {
      if (rahmenIds.has(k.id)) { schublade.set(k.id, 'rahmen'); continue; }
      if (textIds.has(k.id)) {
        if (istVerbindung(k.ex, schrift)) { schublade.set(k.id, 'verbindung'); uebrig.push(k); }
        else schublade.set(k.id, 'text');
      } else { schublade.set(k.id, 'rest'); uebrig.push(k); }
    }

    // Reststriche und Verbindungen zu Zeichnungen zusammenfassen (nahe beieinander = eine)
    const eltern = uebrig.map((_, i) => i);
    const wurzel = (i) => { while (eltern[i] !== i) { eltern[i] = eltern[eltern[i]]; i = eltern[i]; } return i; };
    const abstand = REST_ABSTAND * schrift;
    for (let i = 0; i < uebrig.length; i++) {
      for (let j = i + 1; j < uebrig.length; j++) {
        const a = uebrig[i].ex, b = uebrig[j].ex;
        if (Math.max(a.x0 - b.x1, b.x0 - a.x1, 0) <= abstand && Math.max(a.y0 - b.y1, b.y0 - a.y1, 0) <= abstand) {
          const p = wurzel(i), q = wurzel(j);
          if (p !== q) eltern[p] = q;
        }
      }
    }
    const eingerahmt = [];             // Textstriche, die mit ihrem Rahmen gezeichnet werden
    const haufen = new Map();
    uebrig.forEach((k, i) => { const w = wurzel(i); if (!haufen.has(w)) haufen.set(w, []); haufen.get(w).push(k); });
    for (const gruppe of haufen.values()) {
      const x0 = Math.min(...gruppe.map(k => k.ex.x0)), y0 = Math.min(...gruppe.map(k => k.ex.y0));
      const x1 = Math.max(...gruppe.map(k => k.ex.x1)), y1 = Math.max(...gruppe.map(k => k.ex.y1));
      /* Ein Rahmen, der übrig bleibt (die Erkennung hat ihn nicht als Kasten erkannt, oder sein Inhalt wurde nicht gelesen), wird
         MIT seinem Inhalt gezeichnet: sonst stünde ein leerer Kasten da, und die Notiz darin fehlte, wenn das Modell sie nicht
         abgeschrieben hat. Lieber steht eine Notiz einmal als Text und einmal im Kasten, als dass sie verschwindet. */
      if (x1 - x0 >= 2 * schrift && y1 - y0 >= 1.5 * schrift && istRahmen(gruppe, { x0, y0, x1, y1 })) {
        for (const k of st) {
          if (schublade.get(k.id) !== 'text' || !inRechteck(k.ex, { x0, y0, x1, y1 }, 0)) continue;
          schublade.set(k.id, 'rest');
          gruppe.push(k);
          eingerahmt.push(k.id);
        }
      }
      // Nah an einer Zeichnung: gehört zu ihr (die Zeichnung wächst um diese Striche)
      const nah = items.filter(i => i.art === 'zeichnung' && !i.ungelesen).map(i => ({
        i, d: Math.hypot(Math.max(i.bbox.x0 - x1, x0 - i.bbox.x1, 0), Math.max(i.bbox.y0 - y1, y0 - i.bbox.y1, 0))
      })).filter(c => c.d <= ANSCHLUSS * schrift).sort((p, q) => p.d - q.d)[0];
      if (nah) {
        const z = nah.i;
        for (const k of gruppe) { schublade.set(k.id, 'zeichnung'); z.strichIds.push(k.id); }
        z.bbox = { x0: Math.min(z.bbox.x0, x0), y0: Math.min(z.bbox.y0, y0), x1: Math.max(z.bbox.x1, x1), y1: Math.max(z.bbox.y1, y1) };
        z.kasten = z.bbox;
        z.y = z.bbox.y0;
        continue;
      }
      // Ein Punkt oder Fleck, der zu nichts gehört, ist kein Inhalt (neben einer Zeichnung wäre es ihre Beschriftung: s. o.)
      if (gruppe.length <= 2 && Math.max(x1 - x0, y1 - y0) < FUSSEL * schrift && gruppe.every(k => schublade.get(k.id) === 'rest')) {
        gruppe.forEach(k => schublade.set(k.id, 'fussel'));
        continue;
      }
      items.push({ art: 'rest', strichIds: gruppe.map(k => k.id), y: y0, bbox: { x0, y0, x1, y1 }, kasten: { x0, y0, x1, y1 } });
    }

    /* Zeichnungen, die durch ihre Reststriche (Pfeilspitzen, Beschriftung, Verbindungsdrähte) zusammengewachsen sind, sind EINE
       Zeichnung: ein Schaltbild, das die Erkennung zwischen zwei Bauteilen geteilt hat, stand sonst in zwei Hälften untereinander. */
    for (let geaendert = true; geaendert;) {
      geaendert = false;
      const zs = items.filter(i => i.art === 'zeichnung' && !i.ungelesen);
      for (let i = 0; i < zs.length && !geaendert; i++) {
        for (let j = i + 1; j < zs.length; j++) {
          const a = zs[i].bbox, b = zs[j].bbox;
          if (Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.y0 - b.y1, b.y0 - a.y1, 0)) > MERGE_ZEICHNUNG * schrift) continue;
          zs[i].strichIds.push(...zs[j].strichIds);
          zs[i].bbox = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
          zs[i].kasten = zs[i].bbox;
          zs[i].blockBbox = zs[i].bbox;
          zs[i].y = zs[i].bbox.y0;
          items.splice(items.indexOf(zs[j]), 1);
          geaendert = true;
          break;
        }
      }
    }

    // ── Getippter Text und erkannte Abschnitte ─────────────────────────
    for (const g of getippt) items.push({ art: 'getippt', id: g.id, y: Number.isFinite(g.y) ? g.y : OBEN_UNBEKANNT - 1, kasten: g.kasten || null });
    const abschnitte = zeilen.filter(z => z.quelle !== 'bild').map(z => ({ y: z.gebiet ? z.gebiet.y0 : null, z }));

    // ── Reihenfolge ────────────────────────────────────────────────────
    /* Die erkannten Abschnitte behalten ihre Reihenfolge (die das Modell vorgibt); alles andere kommt vor den ersten
       Abschnitt, der weiter unten auf der Seite steht. Abschnitte ohne Platz bleiben, wo sie sind. */
    const dazu = items.filter(x => x.y != null).sort((a, b) => a.y - b.y);
    const abschnittItem = (a) => ({ art: 'abschnitt', zeile: a.z, y: a.y, kasten: a.z.gebiet || null, umrahmt: umrahmt.has(a.z.id) });
    const aus = [];
    const nachModell = reihenfolgeDesModells(eintrag, abschnitte, dazu);
    if (nachModell) {
      aus.push(...nachModell.folge.map(x => (x.z ? abschnittItem(x) : x)));
      // Was das Modell nicht genannt hat (oder was nicht aufzulösen war), kommt nach seiner Höhe dazu
      for (const it of nachModell.rest) {
        let p = aus.findIndex(x => x.y != null && x.y > it.y);
        if (it.y < OBEN_UNBEKANNT) p = nachModell.vorn;           // Getipptes ohne bekannte Höhe: oben
        aus.splice(p < 0 ? aus.length : p, 0, it);
        if (it.y < OBEN_UNBEKANNT) nachModell.vorn++;
      }
    } else {
      let k = 0;
      while (k < dazu.length && dazu[k].y < OBEN_UNBEKANNT) aus.push(dazu[k++]);
      for (const a of abschnitte) {
        while (k < dazu.length && a.y != null && dazu[k].y < a.y) aus.push(dazu[k++]);
        aus.push(abschnittItem(a));
      }
      while (k < dazu.length) aus.push(dazu[k++]);
    }

    // ── Bilanz ─────────────────────────────────────────────────────────
    const zaehle = (name) => st.filter(x => schublade.get(x.id) === name).length;
    const bilanz = {
      striche: {
        gesamt: st.length, text: zaehle('text'), rahmen: zaehle('rahmen'), zeichnung: zaehle('zeichnung'), bild: zaehle('bild'),
        verbindung: zaehle('verbindung'), rest: zaehle('rest'), fussel: zaehle('fussel'),
        // Alles, was in keiner Schublade liegt – muss immer 0 sein
        verloren: st.filter(x => !schublade.has(x.id)).length
      },
      objekte: {
        gesamt: objects.filter(Boolean).length,
        gezeigt: items.filter(x => x.art === 'objekt' || (x.art === 'bildtext' && objects.some(o => o && o.id === x.objektId))).length
      },
      getippt: { gesamt: getippt.length, gezeigt: items.filter(x => x.art === 'getippt').length },
      abschnitte: abschnitte.length,
      entfallen,
      ungedeckt: [...ungedeckt],         // als fehlend gemeldet: gezeichnet statt als gelesen gezählt
      eingerahmt,                        // Text im Rahmen: mit dem Rahmen gezeichnet
      schublade
    };
    return { items: gruppiere(aus, e.seitenBreite > 0 ? e.seitenBreite : 794), flach: aus, bilanz };
  }

  // ── Zeichnungsblöcke vereinen ───────────────────────────────────────
  /** Blöcke vom Typ „zeichnung", deren Gebiete einander berühren, überlappen oder höchstens `abstand` auseinander liegen, werden einer. */
  function vereinigeZeichnungen(bloecke, abstand) {
    const z = bloecke.filter(b => b && b.typ === 'zeichnung' && b.bbox).map(b => ({ ...b, bbox: { ...b.bbox }, strichIds: (b.strichIds || []).slice() }));
    const sonst = bloecke.filter(b => !(b && b.typ === 'zeichnung' && b.bbox));
    let geaendert = true;
    while (geaendert) {
      geaendert = false;
      for (let i = 0; i < z.length && !geaendert; i++) {
        for (let j = i + 1; j < z.length; j++) {
          const a = z[i].bbox, b = z[j].bbox;
          const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), dy = Math.max(a.y0 - b.y1, b.y0 - a.y1, 0);
          if (Math.hypot(dx, dy) > abstand) continue;
          z[i].bbox = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
          z[i].strichIds.push(...z[j].strichIds.filter(id => !z[i].strichIds.includes(id)));
          z.splice(j, 1);
          geaendert = true;
          break;
        }
      }
    }
    // Die ungelesene Gesamtzeichnung und die übrigen Blöcke behalten ihren Platz in der Reihenfolge nicht – sie ist unwichtig, der Plan sortiert nach Höhe
    return [...sonst, ...z];
  }

  // ── Die Reihenfolge des Modells ────────────────────────────────────
  /**
   * @returns {{folge:Array, rest:Array, vorn:number}|null}  null, wenn die Antwort des Modells fehlt oder nicht streng stimmig ist
   *   folge: die Abschnitte ({z, y}) und aufgelösten Anker (Stücke) in der Reihenfolge des Modells; rest: Stücke, die nicht genannt wurden
   */
  function reihenfolgeDesModells(eintrag, abschnitte, dazu) {
    const folge = eintrag && eintrag.folge;
    if (!Array.isArray(folge) || !folge.length) return null;
    // Die Abschnitte, die das Modell in Abschnitten gelesen hat: ihre Reihenfolge muss vollständig und unverändert darin stehen
    const hand = abschnitte.filter(a => !a.z.quelle || a.z.quelle === 'hand');
    const vorgeschlagen = folge.filter(x => /^a\d+$/.test(x));
    if (!hand.length || JSON.stringify(vorgeschlagen) !== JSON.stringify(hand.map(a => a.z.id))) return null;
    const anker = new Map((Array.isArray(eintrag.anker) ? eintrag.anker : []).map(a => [a && a.id, a]));
    const frei = new Set(dazu);
    const aufloesen = (a) => {
      if (!a) return null;
      for (const it of frei) {
        if (a.art === 'Bild' && ((it.art === 'objekt' && it.objekt && String(it.objekt.id) === a.ref) || (it.art === 'bildtext' && String(it.objektId) === a.ref))) return it;
        if (a.art === 'Zeichnung' && it.art === 'zeichnung' && it.blockId === a.ref) return it;
        if (a.art === 'Text' && it.art === 'getippt' && it.id === a.ref) return it;
      }
      return null;
    };
    const aus = [];
    // Die nicht vom Modell in Abschnitten gelesenen (gedruckter Text eines PDFs, Scan) stehen vorn, wie bisher
    for (const a of abschnitte) if (!hand.includes(a)) aus.push(a);
    const handNachId = new Map(hand.map(a => [a.z.id, a]));
    for (const token of folge) {
      if (token[0] === '@') {
        const it = aufloesen(anker.get(token.slice(1)));
        if (it) { frei.delete(it); aus.push(it); }
      } else if (handNachId.has(token)) aus.push(handNachId.get(token));
    }
    const rest = Array.from(frei).sort((a, b) => a.y - b.y);
    return { folge: aus, rest, vorn: 0 };
  }

  // ── Nebeneinander ──────────────────────────────────────────────────
  const breite = (k) => k.x1 - k.x0;

  /** Stehen zwei Kästen auf der Seite nebeneinander? Durch Luft getrennt und ein gutes Stück in derselben Höhe. */
  function nebeneinander(a, b) {
    const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);            // negativ: Luft dazwischen
    const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    const klein = Math.min(a.y1 - a.y0, b.y1 - b.y0);
    if (!(klein > 0)) return false;
    const hoehe = h / klein;
    /* In DERSELBEN ZEILE (fast gleiche Höhe) genügt es, dass sich die Kästen nicht überdecken: ein Wort, dessen Anfang als Bild und dessen
       Rest als Text vorliegt („Seh" | „winkel"), steht auch ohne Luft nebeneinander. Sonst muss Luft dazwischen sein. */
    if (hoehe >= SELBE_ZEILE) return w <= 0.1 * Math.min(a.x1 - a.x0, b.x1 - b.x0);
    return w <= -LUECKE_MIN && hoehe >= UEBERLAPP_MIN;
  }

  /**
   * Aufeinander folgende Stücke, die auf der Seite nebeneinander stehen, werden eine Reihe. Die Reihenfolge der Stücke
   * ändert das nicht: `spalten` stehen in der Lesereihenfolge; `rang` (0, 1, …) sagt der Anzeige, an welcher Stelle von links
   * sie stehen, `gewicht` wie breit sie auf der Seite waren.
   */
  function gruppiere(items, seitenBreite) {
    const schmal = (k) => !!k && breite(k) > 0 && breite(k) <= SPALTE_MAX * seitenBreite;
    const aus = [];
    for (let i = 0; i < items.length;) {
      const it = items[i];
      if (!schmal(it.kasten)) { aus.push(it); i++; continue; }
      const reihe = [it];
      let j = i + 1;
      while (j < items.length && reihe.length < REIHE_MAX) {
        const nx = items[j];
        if (!schmal(nx.kasten) || !reihe.every(r => nebeneinander(r.kasten, nx.kasten))) break;
        reihe.push(nx);
        j++;
      }
      if (reihe.length < 2) { aus.push(it); i++; continue; }
      const nachLage = reihe.slice().sort((p, q) => p.kasten.x0 - q.kasten.x0);
      aus.push({
        art: 'reihe', y: Math.min(...reihe.map(r => r.kasten.y0)),
        spalten: reihe.map(r => ({ item: r, rang: nachLage.indexOf(r), gewicht: Math.max(120, Math.round(breite(r.kasten))) }))
      });
      i = j;
    }
    return aus;
  }

  /** Die Stücke in Lesereihenfolge, Reihen aufgelöst – so, wie sie später gelesen werden (Karteikarten, Zusammenfassung). */
  function flachVon(items) {
    const aus = [];
    for (const it of items) { if (it.art === 'reihe') aus.push(...it.spalten.map(s => s.item)); else aus.push(it); }
    return aus;
  }

  global.HandschriftBlattPlan = { plane, bedeckung, ausdehnung, nebeneinander, flachVon, GROSS, BEDECKT, TABELLE_TEXTSTRICHE, TABELLE_VERHAELTNIS, VERBINDUNG_LANG };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HandschriftBlattPlan;
})(typeof window !== 'undefined' ? window : globalThis);
