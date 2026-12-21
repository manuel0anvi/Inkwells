'use strict';

/* ══════════════════════════════════════════════════════════════════════
   SCHÖNE SCHRIFT: WAS WIRD ZUM WORT, UND WIE GROSS STEHT ES DA?

   Reine Rechnung, ohne Oberfläche – damit sie sich ohne App prüfen lässt
   (scripts/test-schoene-schrift.js).

   >>> Die Regel: im Zweifel bleibt die Handschrift <<<
   Wer eine Skizze zeichnet, will keinen Buchstaben darin. Windows liest
   aus jedem Kringel ein „o" und aus jedem Strich ein „l". annehmbar()
   lässt deshalb nur durch, was nach Wort aussieht: Buchstaben und Ziffern
   mit etwas Satzzeichen, nicht zu viele Striche je Zeichen, nicht grösser
   als Schrift sein kann. Ein einzelner Buchstabe bleibt stehen – er ist
   in Mathe fast immer die Beschriftung einer Zeichnung.

   >>> Die Grösse kommt aus der Tinte, nicht aus der Zeilenhöhe <<<
   „Genau gleich gross" heisst: die sichtbare Höhe des Wortes. Gemessen
   wird deshalb, wie hoch das Wort in der Schrift der Seite WIRKLICH wird
   (Zeichenhöhe über und unter der Grundlinie, vom Browser gemessen) – ein
   „Hund" ist höher als ein „nun", und beide sollen so hoch stehen, wie
   sie geschrieben wurden.
   ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  const GROESSE_MIN = 9;      // darunter wird Schrift unleserlich
  const GROESSE_MAX = 72;     // darüber ist es eine Überschrift oder eine Zeichnung
  const MAX_HOEHE = 130;      // höher als das ist kein Wort mehr (Seiten-Pixel)
  const MAX_BREITE = 650;
  const STRICHE_JE_ZEICHEN = 4.5;

  /** Gehört dieses Erkennungsergebnis in ein Textfeld? */
  function annehmbar(wort) {
    if (!wort || typeof wort.text !== 'string') return false;
    const text = wort.text.trim();
    if (!text) return false;
    const zeichen = [...text];
    const buchstaben = zeichen.filter(z => /\p{L}/u.test(z)).length;
    const ziffern = zeichen.filter(z => /\p{N}/u.test(z)).length;
    // Ein einzelnes Zeichen: nur eine Ziffer. Ein Buchstabe allein ist meist Beschriftung.
    if (zeichen.length === 1 && !ziffern) return false;
    // Nur Satzzeichen und Rechenzeichen: ein Strich der Zeichnung
    if (!buchstaben && !ziffern) return false;
    // Zeichen, die ein Wort nicht hat – dort liest Windows eine Formel oder Skizze
    if (/[\[\]{}|\\^_~<>=+*\/@#$%&]/.test(text)) return false;
    // Zu viel Zeichensetzung
    if ((zeichen.length - buchstaben - ziffern) > Math.max(2, zeichen.length * 0.4)) return false;
    // Buchstaben und Ziffern gemischt: Formel oder Nummer wie „mx2d" – nur „1.8", „P2", „3)" sind keine
    if (buchstaben && ziffern && !/^\p{L}\p{N}$|^\p{N}+[.)]?\p{L}*$/u.test(text)) return false;
    const b = wort.x1 - wort.x0, h = wort.y1 - wort.y0;
    if (!(b > 0 && h > 0)) return false;
    if (h > MAX_HOEHE || b > MAX_BREITE) return false;
    const n = Array.isArray(wort.striche) ? wort.striche.length : 0;
    if (n > Math.max(3, zeichen.length * STRICHE_JE_ZEICHEN)) return false;
    return true;
  }

  /**
   * Schriftgrösse und Lage, damit das Wort so hoch steht, wie es geschrieben wurde.
   *
   * @param {{ueber:number, unter:number, links:number}} m
   *        was der Browser für DIESES Wort bei 100 px gemessen hat:
   *        Tinte über der Grundlinie, unter ihr, und wie weit sie links vom Ursprung beginnt
   * @param {{x0:number,y0:number,x1:number,y1:number}} rahmen  Rahmen der Striche
   * @returns {{groesse:number, grundlinie:number, links:number}|null}
   *          grundlinie und links in Seiten-Pixeln
   */
  function setze(m, rahmen) {
    const hoeheTinte100 = m.ueber + m.unter;
    if (!(hoeheTinte100 > 0)) return null;
    const hoehe = rahmen.y1 - rahmen.y0;
    let groesse = hoehe / hoeheTinte100 * 100;
    if (!Number.isFinite(groesse)) return null;
    groesse = Math.max(GROESSE_MIN, Math.min(GROESSE_MAX, groesse));
    // Handgeschriebene Schrift ist halbe Pixel unruhig: auf ganze Pixel, das hält die Kästen ruhig
    groesse = Math.round(groesse);
    const f = groesse / 100;
    return {
      groesse,
      // Die Tinte endet unten im Rahmen; die Grundlinie liegt um die Unterlänge darüber
      grundlinie: rahmen.y1 - m.unter * f,
      links: rahmen.x0 + m.links * f
    };
  }

  /* ══════════════════════════════════════════════════════════════════
     EINE ZEILE, EINE GRÖSSE

     Jedes Wort für sich gemessen ergibt eine unruhige Zeile: ein „es"
     wird klein, ein „Umgebung" gross, weil die Hand die Buchstaben nicht
     im Verhältnis einer Druckschrift schreibt. Wörter, deren Grundlinien
     nahe beieinander liegen, gehören zu einer Zeile; sie bekommen die
     mittlere Grösse und eine gemeinsame Grundlinie. Wer bewusst grösser
     schreibt (eine Überschrift), schreibt meist eine eigene Zeile.
     ══════════════════════════════════════════════════════════════════ */
  function ordneZeilen(lagen) {
    const rest = lagen.map((l, i) => ({ l, i })).sort((a, b) => a.l.grundlinie - b.l.grundlinie);
    const zeilen = [];
    for (const e of rest) {
      const z = zeilen.at(-1);
      const mitte = z && median(z.map(x => x.l.grundlinie));
      const gr = z && median(z.map(x => x.l.groesse));
      if (z && Math.abs(e.l.grundlinie - mitte) <= 0.45 * Math.max(gr, e.l.groesse)) z.push(e);
      else zeilen.push([e]);
    }
    const aus = lagen.slice();
    for (const z of zeilen) {
      const groesse = Math.round(median(z.map(x => x.l.groesse)));
      const grundlinie = median(z.map(x => x.l.grundlinie));
      for (const x of z) aus[x.i] = { ...x.l, groesse, grundlinie };
    }
    return aus;
  }

  function median(zahlen) {
    const s = zahlen.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  /* ══════════════════════════════════════════════════════════════════
     PASST DAS WORT ZUR TINTE?

     Windows rechnet manchmal Striche zu einem Wort, die nicht darin
     vorkommen: aus „2) Falsch," wurde das Wort „Falsch," mit allen neun
     Strichen. Ersetzt hätte die App die „2)" mit – sie wäre einfach weg
     gewesen. Ist die Tinte deutlich breiter als das gedruckte Wort, liest
     die App diese Striche allein noch einmal (ui/schoeneSchrift.js); ist
     sie VIEL breiter oder schmaler, bleibt die Handschrift stehen.
     ══════════════════════════════════════════════════════════════════ */
  const VERDACHT = 1.35;       // ab hier liest die App die Striche des Wortes allein noch einmal
  const BREITE_MAX = 2.4;      // ein weit abgesetztes Komma („Ja ,") bleibt darunter
  const BREITE_MIN = 0.45;
  function verdaechtig(verhaeltnis) { return !(verhaeltnis <= VERDACHT && verhaeltnis >= 0.6); }
  function breitePasst(tinte, text) {
    if (!(tinte > 0) || !(text > 0)) return false;
    const v = tinte / text;
    return v <= BREITE_MAX && v >= BREITE_MIN;
  }

  /**
   * Teilt die Striche eines Wortes an der breitesten Lücke von links nach
   * rechts – dort, wo am ehesten etwas anderes beginnt („2) | Falsch,").
   * @returns {[Array, Array]|null}  links, rechts – oder null ohne Lücke
   */
  function groessteLuecke(striche) {
    const mit = striche.map(s => ({ s, r: rahmenVon([s]) })).filter(x => x.r).sort((a, b) => a.r.x0 - b.r.x0);
    if (mit.length < 2) return null;
    let rechtsBis = mit[0].r.x1, beste = -1, breite = 0;
    for (let i = 1; i < mit.length; i++) {
      const luecke = mit[i].r.x0 - rechtsBis;
      if (luecke > breite) { breite = luecke; beste = i; }
      rechtsBis = Math.max(rechtsBis, mit[i].r.x1);
    }
    if (beste < 0) return null;
    return [mit.slice(0, beste).map(x => x.s), mit.slice(beste).map(x => x.s)];
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE LINIEN DES PAPIERS

     Wo die Linien liegen, steht in css/pages.css (Muster ab 83, 75 und
     63 px, je eine Kachel von 32 bzw. 24 px; css/neuentwurf.css verschiebt
     nur die Fläche, nicht die Linien). Hier in Seiten-Pixeln:
       liniert   Linie bei 114,5 + 32·n   (die 1-px-Linie am Kachelende)
       kariert   Linie bei  75,5 + 24·n   (die 1-px-Linie am Kachelanfang)
       gepunktet Punkte bei 75   + 24·n   (Kachelmitte)
     Weiss, Craft und Notenpapier haben keine Schreiblinien.
     ══════════════════════════════════════════════════════════════════ */
  const LINIEN = {
    ruled: { start: 114.5, abstand: 32 },
    grid: { start: 75.5, abstand: 24 },
    dots: { start: 75, abstand: 24 }
  };
  function linienFuer(papier) { return LINIEN[papier] || null; }

  /* ══════════════════════════════════════════════════════════════════
     WELCHE LESART?

     Windows liefert je Wort bis zu fünf Lesarten. Genommen wurde immer die
     erste. Jetzt zählt, was man über den Schreiber weiss – alles lokal:

       1. Korrekturen: hat er „rot" schon einmal zu „Rot" verbessert, wird
          „rot" künftig so gelesen – wenn die Verbesserung unter den
          Lesarten ist, oder wenn er sie mindestens zweimal gewählt hat.
       2. Wortschatz: steht die erste Lesart nirgends im Heft, eine andere
          aber schon („Nullstelle" statt „Nullstalle"), gilt die andere.
       3. Sonst die erste.

     @param kandidaten  [erste, ...ersatz]
     @param wissen      { korrekturen: {erkannt: {gewaehlt: anzahl}},
                          wortschatz: Set (klein, ohne Satzzeichen) }
     ══════════════════════════════════════════════════════════════════ */
  const kern = (w) => String(w || '').toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

  /** Unterscheiden sich a und b in genau einem Buchstaben (ersetzt, eingefügt oder weggelassen)? */
  function einBuchstabeAnders(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  function waehleLesart(kandidaten, wissen) {
    const k = (kandidaten || []).map(x => String(x || '').trim()).filter(Boolean);
    if (!k.length) return '';
    const w = wissen || {};
    const erste = k[0];
    const korr = w.korrekturen && w.korrekturen[erste];
    if (korr) {
      let beste = null, anzahl = 0;
      for (const [gewaehlt, n] of Object.entries(korr)) if (n > anzahl) { beste = gewaehlt; anzahl = n; }
      if (beste && (k.includes(beste) || anzahl >= 2)) return beste;
    }
    const schatz = w.wortschatz;
    if (schatz?.size && kern(erste) && !schatz.has(kern(erste))) {
      const bekannt = k.slice(1).find(x => kern(x) && schatz.has(kern(x)));
      if (bekannt) return bekannt;
    }
    /* 4. Wörterbuch (core/woerterbuch.js), klasse(text):
            3 = gebräuchliches Wort (oder steht im Heft), 2 = seltenes Wort,
            1 = aus gebräuchlichen Wörtern zusammengesetzt, 0 = unbekannt.
          Gewechselt wird vorsichtig – in der Liste stehen auch Tippfehler aus
          Untertiteln („Potentiometer" wurde am Prüfstand zu „Potentiameter"):
          zu einem gebräuchlichen Wort, wenn die erste Lesart keins ist und
          nicht im Wörterbuch steht; zu einem seltenen nur von etwas Unbekanntem. */
    /* An 379 echten Zeilen half ein freier Wechsel etwa so oft („Dubdi" →
       „Dubbi", „Penno" → „Penso"), wie er schadete („Belasteter" →
       „Belasteten", „urzen" → „orten", Formelteile wie „Rges" → „Rger"):
       Windows hat selbst ein Sprachmodell, seine Ersatzlesarten sind meist
       schlechter. Deshalb nur der enge Fall – die erste Lesart ist gar kein
       Wort, die andere ein gebräuchliches, und sie unterscheiden sich in
       genau einem Buchstaben eines Wortes ab fünf Buchstaben. */
    const reinesWort = (x) => /^\p{L}{5,}[.,;:!?]?$/u.test(x);
    if (typeof w.klasse === 'function' && reinesWort(erste) && w.klasse(erste) === 0) {
      const besser = k.slice(1).find(x => reinesWort(x) && w.klasse(x) >= 3 && einBuchstabeAnders(kern(erste), kern(x)));
      if (besser) return besser;
    }
    return erste;
  }

  /** Die Wörter eines Textes für den Wortschatz: klein, ohne Satzzeichen, ab drei Zeichen */
  function woerterIn(text) {
    const aus = [];
    for (const w of String(text || '').split(/\s+/)) {
      const k = kern(w);
      if (k.length >= 3 && /\p{L}/u.test(k)) aus.push(k);
    }
    return aus;
  }

  /* ══════════════════════════════════════════════════════════════════
     IST EIN WORT FERTIG – AUCH OHNE PAUSE?

     Nach jedem Strich liest Windows alles noch nicht Umgewandelte und
     teilt es in Wörter. Ein Wort ist fertig, wenn ALLES davon stimmt:
       · Luft: die Lücke zum nächsten Wort ist mindestens 0,8 Strichhöhen
         UND 1,6-mal so gross wie die grösste Lücke innerhalb der beiden
         Wörter. Wer Buchstaben einzeln mit Abstand schreibt, hat auch
         grosse Lücken im Wort – gemessen wird an seiner eigenen Schrift.
       · Das nächste Wort ist wirklich angefangen: mindestens 3 Striche
         und 1,2 Strichhöhen breit – sonst ist es vielleicht nur der
         nächste Buchstabe.
       · Stabil: dreimal hintereinander gleich gelesen (dieselben Striche,
         derselbe Text). Solange ein Wort wächst, ändert es sich noch.
     Nur von links her: ist ein Wort nicht fertig, sind es die rechts
     davon auch nicht. Was hier nicht fertig wird, wird es bei der Pause.

     >>> Gemeldet: „Deswegen" wurde schon bei „Des" umgewandelt <<<
     Vorher genügten ein Drittel Strichhöhe Luft, zwei Striche und zwei
     gleiche Lesungen. Nachgespielt an 45 echten Zeilen (Strich für Strich,
     17. 11. 2026): 29-mal zu früh bei 128 Umwandlungen ohne Pause – mit
     diesen Regeln einmal (ein Wort vor einem Kritzel), dafür werden 33 %
     der Wörter schon ohne Pause fertig statt 59 %. Zu früh ist schlimmer
     als zu spät: zu spät kommt die Pause, zu früh zerreisst ein Wort.

     @param woerter   [{sig, x0, x1, anzahl, innen}] in Lesereihenfolge;
                      innen = grösste Lücke zwischen den Strichen des Wortes
     @param vorher    Map sig → wie oft schon so gelesen (ohne diese Lesung)
     @param hoehe     typische Strichhöhe
     @returns die Zahl der fertigen Wörter von links
     ══════════════════════════════════════════════════════════════════ */
  const FERTIG = { luft: 0.8, innen: 1.6, striche: 3, breite: 1.2, lesungen: 3 };
  function fertigeWoerter(woerter, vorher, hoehe) {
    let n = 0;
    for (let i = 0; i < woerter.length - 1; i++) {
      const w = woerter[i], naechstes = woerter[i + 1];
      const danach = woerter.slice(i + 1);
      const links = Math.min(...danach.map(d => d.x0));
      const rechts = Math.max(...danach.map(d => d.x1));
      const striche = danach.reduce((s, d) => s + d.anzahl, 0);
      const grenze = Math.max(FERTIG.luft * hoehe, FERTIG.innen * Math.max(w.innen || 0, naechstes.innen || 0));
      const luft = links - w.x1 >= grenze;
      const angefangen = striche >= FERTIG.striche && rechts - links >= FERTIG.breite * hoehe;
      const gelesen = vorher && typeof vorher.get === 'function' ? (vorher.get(w.sig) || 0) + 1 : 1;
      if (!(luft && angefangen && gelesen >= FERTIG.lesungen)) break;
      n++;
    }
    return n;
  }

  /** Die grösste Lücke zwischen den Strichen eines Wortes (von links nach rechts) */
  function innenLuecke(striche) {
    const r = striche.map(s => rahmenVon([s])).filter(Boolean).sort((a, b) => a.x0 - b.x0);
    let rechts = -Infinity, max = 0;
    for (const b of r) { if (rechts > -Infinity) max = Math.max(max, b.x0 - rechts); rechts = Math.max(rechts, b.x1); }
    return max;
  }

  /** Abstand eines Punktes zur Strecke a–b */
  function abstandZurStrecke(px, py, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  }

  /** Berührt der Radierer (Strecke a–b, Radius r) das Rechteck? */
  function radiererTrifft(rechteck, a, b, r) {
    const { x0, y0, x1, y1 } = rechteck;
    const drin = (p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
    if (drin(a) || drin(b)) return true;
    // Der nächste Punkt des Rechtecks zur Strecke: an einer der vier Kanten oder Ecken
    const ecken = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    for (const e of ecken) if (abstandZurStrecke(e.x, e.y, a, b) <= r) return true;
    for (const p of [a, b]) {
      const nx = Math.max(x0, Math.min(x1, p.x)), ny = Math.max(y0, Math.min(y1, p.y));
      if (Math.hypot(p.x - nx, p.y - ny) <= r) return true;
    }
    // Quer hindurch, ohne dass ein Ende drin liegt
    const mitte = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    return abstandZurStrecke(mitte.x, mitte.y, a, b) <= Math.min(x1 - x0, y1 - y0) / 2 + r
      && Math.min(a.x, b.x) <= x1 && Math.max(a.x, b.x) >= x0 && Math.min(a.y, b.y) <= y1 && Math.max(a.y, b.y) >= y0;
  }

  /** Eine Erkennung samt Rahmen, nur aus den Strichen, die wirklich noch da sind */
  function rahmenVon(striche) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of striche) {
      for (const p of (s.path || [])) {
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      }
    }
    return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
  }

  /** Die Punkte eines Strichs flach: [x0,y0,x1,y1,…] (so geht er an die Erkennung) */
  function flach(strich) {
    const aus = [];
    for (const p of (strich.path || [])) aus.push(Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100);
    return aus;
  }

  /** Nur das, was die Erkennung einer Zeichnung gar nicht erst sehen soll */
  function lesbar(strich) {
    return !!strich && !strich.isEraser && !strich.isHL && !strich.isGeometric && !strich._lasso
      && Array.isArray(strich.path) && strich.path.length > 0;
  }

  /* ══════════════════════════════════════════════════════════════════
     DIE SCHÖNE SCHRIFT ALS STRICHE

     Das gelesene Wort wird in Caveat geschrieben – aber als Stiftstriche
     (core/schriftStriche.js), nicht als Text. Gemeldet am 3. 12. 2026: als
     Text war es markierbar wie Getipptes, und es kam oft kleiner oder
     grösser und dicker oder dünner als geschrieben.

       Dicke   Die Striche haben die Stiftbreite, mit der geschrieben wurde –
               unabhängig von der Grösse. (Eine Schrift wird mit der Grösse
               dicker; das war die eine Hälfte der Meldung.)
       Grösse  schaetzeGroesse: aus Höhe, Breite UND dem Kern der Tinte
               zugleich. An 169 echten Zeilen (Windows-Erkennung, 3 Hefte)
               schwankte jedes Mass allein um 16–25 % zwischen Wörtern, die
               gleich gross geschrieben waren; kombiniert am wenigsten.
       Zeile   setzeZeilen: Wörter einer Zeile bekommen deren Grösse nur,
               wenn sie höchstens ZEILE_GLEICH davon abweichen (früher 45 bis
               165 % und dazu „die übliche Grösse der Seite" – damit wurde
               ein bewusst kleiner geschriebenes Wort gross gemacht).
       Lage    Die Grundlinie der Schrift sitzt dort, wo 90 % der Tinte der
               Handschrift darüber liegen (band) – an echten Heften im Median
               0–2 Punkte neben der Papierlinie. Liegt eine Linie des Papiers
               nah genug (LINIE_FANG), gilt sie.
     ══════════════════════════════════════════════════════════════════ */

  /* ── Wo die Tinte eines Wortes liegt ───────────────────────────────
     oben/unten: über KOPF (10 %) bzw. FUSS (90 %) der Tinte, gezählt
     entlang des Strichs alle halben Seitenpunkte, damit schnelle Striche
     nicht weniger zählen. unten ist die Grundlinie, unten − oben der Kern. */
  const FUSS = 0.9, KOPF = 0.1;
  function band(striche) {
    const r = rahmenVon(striche);
    if (!r) return null;
    const ys = [];
    for (const s of striche) {
      const p = s.path || [];
      if (p.length === 1) ys.push(p[0].y);
      for (let i = 0; i + 1 < p.length; i++) {
        const a = p[i], b = p[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
        for (let k = 0; k < n; k++) ys.push(a.y + (b.y - a.y) * k / n);
      }
      if (p.length > 1) ys.push(p[p.length - 1].y);
    }
    ys.sort((a, b) => a - b);
    const an = (q) => ys[Math.min(ys.length - 1, Math.floor(q * ys.length))];
    const unten = an(FUSS), oben = an(KOPF);
    return { oben, unten, hoehe: Math.max(1, unten - oben), rahmen: r };
  }

  /**
   * Wie gross muss die Schrift sein, damit das Wort so gross steht wie geschrieben?
   * @param hand    { hoehe, breite, kern }  der Handschrift (Seitenpunkte): Rahmen und band
   * @param schrift { hoehe, breite, kern, bei }  dasselbe Wort in Caveat, gezeichnet bei `bei` px
   * @returns Schriftgrösse in Seitenpunkten, oder 0
   */
  function schaetzeGroesse(hand, schrift) {
    const bei = schrift.bei || 100;
    const teile = [
      hand.hoehe / schrift.hoehe, hand.breite / schrift.breite, hand.kern / schrift.kern
    ].map(x => x * bei).filter(x => Number.isFinite(x) && x > 0);
    if (!teile.length) return 0;
    const g = Math.exp(teile.reduce((s, x) => s + Math.log(x), 0) / teile.length);
    return Math.max(GROESSE_MIN, Math.min(GROESSE_MAX, Math.round(g * 2) / 2));
  }

  /* ── Grösse und Grundlinie je Zeile ────────────────────────────────
     @param neue      [{ schaetzung, basis }]   die eben gelesenen Wörter
     @param stehende  [{ groesse, basis, schaetzung? }]  die schon geschriebenen
                      (schaetzung nur, wenn in dieser Sitzung geschrieben)
     @param linien    {start, abstand}|null
     @returns { neue: [{groesse, basis}], anpassen: [{i, groesse}] }
              anpassen: stehende Wörter (Index), die mit der besseren Schätzung
              der Zeile eine andere Grösse bekommen – nur solche mit schaetzung */
  const ZEILE_GLEICH = 0.3;
  const LINIE_FANG = 0.4;
  function setzeZeilen(neue, stehende, linien) {
    const alt = stehende || [];
    const aus = new Array(neue.length);
    const anpassen = [];
    const folge = neue.map((w, i) => ({ w, i })).sort((a, b) => a.w.basis - b.w.basis);
    const zeilen = [];
    for (const e of folge) {
      const z = zeilen.at(-1);
      const basis = z && median(z.map(x => x.w.basis));
      const g = z && median(z.map(x => x.w.schaetzung));
      if (z && Math.abs(e.w.basis - basis) <= 0.4 * Math.max(g, e.w.schaetzung)) z.push(e);
      else zeilen.push([e]);
    }
    // Symmetrisch: 30 % grösser und 30 % kleiner liegen gleich weit weg – sonst hinge die Grösse davon ab, welches Wort zuerst kam
    const passt = (x, zu) => Math.abs(Math.log(x / zu)) <= Math.log(1 + ZEILE_GLEICH);
    for (const z of zeilen) {
      const basis = median(z.map(x => x.w.basis));
      const g = median(z.map(x => x.w.schaetzung));
      const nachbarn = alt.map((x, i) => ({ x, i })).filter(({ x }) => Math.abs(x.basis - basis) <= 0.4 * Math.max(x.groesse, g));
      /* Was die Zeile sagt: die grösste Gruppe von Schätzungen, die zueinander
         passen (stehende ohne Schätzung mit ihrer Grösse). Ein Mittel aller
         zöge ein bewusst grosses Wort und die anderen aufeinander zu. Bei
         Gleichstand gilt, was schon steht. */
      const kandidaten = z.map(x => ({ g: x.w.schaetzung, alt: false }))
        .concat(nachbarn.map(({ x }) => ({ g: x.schaetzung || x.groesse, alt: true })));
      let bester = null, stuetze = -1;
      for (const k of kandidaten) {
        const n = kandidaten.filter(o => passt(o.g, k.g)).length;
        if (n > stuetze || (n === stuetze && k.alt && !bester.alt)) { stuetze = n; bester = k; }
      }
      const zeilenGroesse = Math.round(median(kandidaten.filter(o => passt(o.g, bester.g)).map(o => o.g)) * 2) / 2;
      let zu = nachbarn.length ? median(nachbarn.map(({ x }) => x.basis)) : basis;
      if (!nachbarn.length && linien) {
        const n = Math.round((zu - linien.start) / linien.abstand);
        const linie = linien.start + n * linien.abstand;
        if (n >= 0 && Math.abs(linie - zu) <= LINIE_FANG * linien.abstand) zu = linie;
      }
      for (const { w, i } of z) aus[i] = { groesse: passt(w.schaetzung, zeilenGroesse) ? zeilenGroesse : w.schaetzung, basis: zu };
      for (const { x, i } of nachbarn) {
        if (x.schaetzung && passt(x.schaetzung, zeilenGroesse) && Math.abs(x.groesse / zeilenGroesse - 1) > 0.03) anpassen.push({ i, groesse: zeilenGroesse });
      }
    }
    return { neue: aus, anpassen };
  }

  /* ══════════════════════════════════════════════════════════════════
     WO EIN WORT ENDET

     Windows trennt Wörter an Lücken. Gemeldet: wer eng schreibt, bekommt
     zusammengeklebte Wörter. An 379 echten Zeilen (3 Hefte) überlappten
     die Lücken IN Wörtern und ZWISCHEN Wörtern stark: bei jeder festen
     Schwelle lag etwa jede siebte auf der falschen Seite; gefunden wurden
     „Nichtalle", „suppongoche", „chelcredoche". Von der Form allein ist das
     nicht zu entscheiden – das Wörterbuch muss mitreden.

       Trennen   Hat ein Wort innen eine Lücke, die für DIESE Zeile gross ist
                 (TRENN_KERN · Kern, mindestens TRENN_TYPISCH · übliche
                 Buchstabenlücke der Zeile), werden beide Seiten allein
                 gelesen. Getrennt wird, wenn beide Seiten Wörter sind, die
                 so im Wörterbuch stehen, und das Ganze keins ist – oder
                 viel seltener als seine Teile (SELTEN; „dasist" steht als
                 Tippfehler in den Untertiteln, ist aber 50 000-mal seltener
                 als „das" und „ist"). Eine echte Zusammensetzung („Bauteile")
                 bleibt: ihre Teile sind kaum häufiger als sie selbst.
       Kleben    Stehen zwei Wörter einer Zeile enger als KLEBEN_KERN · Kern
                 und ist eins davon kein Wort, wird beides zusammen gelesen.
                 Ist das ein Wort, gilt es.

     @param woerter  [{ text, alt, striche }] wie von Windows, in seiner Reihenfolge
     @param h        { lies(striche) → Promise<[{text, alt}]>,
                       klasse(text) → 0…3 (siehe waehleLesart), rang(text) → n|0 }
     @returns dieselbe Form, an den Grenzen verbessert
     ══════════════════════════════════════════════════════════════════ */
  const TRENN_KERN = 0.45, TRENN_TYPISCH = 2, TRENN_UNBEKANNT = 0.25, KLEBEN_KERN = 0.3, SELTEN = 30, HAEUFIG_TEIL = 1000, KURZ_RANG = 300, TEIL_RANG = 5000;
  /* Nur bei Wörtern aus Buchstaben (ein Satzzeichen am Ende darf sein) – in
     Formeln machte das Trennen am Prüfstand aus Unsinn anderen Unsinn. */
  const wortartig = (t) => /^\p{L}+[.,;:!?]?$/u.test(String(t || '').trim());

  /** Die Striche von links nach rechts zu Gruppen, die sich waagrecht überlappen */
  function spalten(striche) {
    const r = striche.map(s => ({ s, r: rahmenVon([s]) })).filter(x => x.r).sort((a, b) => a.r.x0 - b.r.x0);
    const g = [];
    for (const { s, r: b } of r) {
      const l = g.at(-1);
      if (l && b.x0 <= l.x1) { l.x1 = Math.max(l.x1, b.x1); l.striche.push(s); } else g.push({ x0: b.x0, x1: b.x1, striche: [s] });
    }
    return g;
  }

  async function verbessereGrenzen(woerter, h) {
    const mit = woerter.map(w => band(w.striche)).filter(Boolean);
    if (!mit.length) return woerter;
    const kernZeile = median(mit.map(b => b.hoehe));
    const innen = [];
    for (const w of woerter) {
      const g = spalten(w.striche);
      for (let i = 1; i < g.length; i++) innen.push(g[i].x0 - g[i - 1].x1);
    }
    const typisch = innen.length ? median(innen) : 0;
    const schwelle = Math.max(TRENN_KERN * kernZeile, TRENN_TYPISCH * typisch);
    /* Ist das Ganze gar kein Wort („Nichtalle"), genügt eine kleinere Lücke –
       ein echtes Wort wird dabei nicht angefasst, und die Teile müssen
       gebräuchliche Wörter sein. */
    const schwelleUnbekannt = Math.min(schwelle, Math.max(TRENN_UNBEKANNT * kernZeile, 1.2 * typisch));
    const buchstaben = (t) => (String(t).match(/\p{L}/gu) || []).length;

    async function teile(w, tiefe) {
      if (tiefe >= 2 || !wortartig(w.text) || buchstaben(w.text) < 4) return [w];
      const ganz = h.klasse(w.text), rang = h.rang(w.text);
      const g = spalten(w.striche);
      const luecken = [];
      const ab = ganz <= 1 ? schwelleUnbekannt : schwelle;
      for (let i = 1; i < g.length; i++) { const l = g[i].x0 - g[i - 1].x1; if (l >= ab) luecken.push({ i, l }); }
      luecken.sort((a, b) => b.l - a.l);
      for (const { i } of luecken.slice(0, 2)) {
        const links = g.slice(0, i).flatMap(x => x.striche), rechts = g.slice(i).flatMap(x => x.striche);
        const [a, b] = await Promise.all([h.lies(links), h.lies(rechts)]);
        if (a.length !== 1 || b.length !== 1) continue;
        const ta = String(a[0].text || '').trim(), tb = String(b[0].text || '').trim();
        // Beide Seiten gebräuchliche Wörter; ganz kurze („in", „er") nur, wenn sehr häufig („Er|on" war falsch)
        if (!wortartig(ta) || !wortartig(tb) || h.klasse(ta) < 3 || h.klasse(tb) < 3) continue;
        const ra = h.rang(ta), rb = h.rang(tb);
        if ((buchstaben(ta) <= 2 && !(ra && ra <= KURZ_RANG)) || (buchstaben(tb) <= 2 && !(rb && rb <= KURZ_RANG))) continue;
        /* Und beide unter den häufigsten: zusammengeklebt werden fast immer
           kleine, häufige Wörter („Nicht|alle", „Wert|in", „suppongo|che").
           Seltenere Teile waren am Prüfstand Fehlgriffe („Belaste|ter",
           „par|live"). Wörter aus dem Heft (Rang 0) zählen als häufig. */
        if (Math.max(ra, rb) > TEIL_RANG) continue;
        // Das Ganze steht im Wörterbuch: nur wenn es viel seltener ist als seine Teile
        if (ganz >= 2 && !(rang > SELTEN * Math.max(ra, rb, 1))) continue;
        // Aus bekannten Teilen zusammengesetzt („Nullstelle"): nur wenn beide Teile sehr häufig sind („Nicht|alle")
        if (ganz === 1 && !(ra && rb && Math.max(ra, rb) <= HAEUFIG_TEIL)) continue;
        return [...await teile({ text: ta, alt: a[0].alt || [], striche: links }, tiefe + 1),
                ...await teile({ text: tb, alt: b[0].alt || [], striche: rechts }, tiefe + 1)];
      }
      return [w];
    }

    const liste = [];
    for (const w of woerter) liste.push(...await teile(w, 0));

    for (let i = 0; i < liste.length - 1; i++) {
      const a = liste[i], b = liste[i + 1];
      if (!wortartig(a.text) || !wortartig(b.text) || (h.klasse(a.text) >= 3 && h.klasse(b.text) >= 3)) continue;
      const ba = band(a.striche), bb = band(b.striche);
      if (!ba || !bb || Math.abs(ba.unten - bb.unten) > kernZeile) continue;
      const luecke = spalten(b.striche)[0].x0 - spalten(a.striche).at(-1).x1;
      if (!(luecke >= -0.2 * kernZeile && luecke < KLEBEN_KERN * kernZeile)) continue;
      const beide = [...a.striche, ...b.striche];
      const r = await h.lies(beide);
      if (r.length !== 1) continue;
      const t = String(r[0].text || '').trim();
      if (!wortartig(t) || h.klasse(t) < 3) continue;
      liste.splice(i, 2, { text: t, alt: r[0].alt || [], striche: beide });
      i--;
    }
    return liste;
  }

  /* ── Was auf einer Seite geschrieben steht ─────────────────────────
     Die Striche eines geordneten Wortes tragen `wortId` und `wort`. Für
     die Suche und den Wortschatz: Zeile für Zeile, links nach rechts. */
  function woerterAusStrichen(striche) {
    const gruppen = new Map();
    for (const s of (striche || [])) {
      if (!s || !s.wortId || typeof s.wort !== 'string') continue;
      const g = gruppen.get(s.wortId) || { text: s.wort, striche: [] };
      g.striche.push(s);
      gruppen.set(s.wortId, g);
    }
    const woerter = [];
    for (const g of gruppen.values()) {
      const r = rahmenVon(g.striche);
      if (r) woerter.push({ text: g.text, x: r.x0, y: r.y1, h: Math.max(1, r.y1 - r.y0) });
    }
    woerter.sort((a, b) => a.y - b.y);
    const zeilen = [];
    for (const w of woerter) {
      const z = zeilen.at(-1);
      if (z && Math.abs(w.y - z[0].y) <= 0.5 * Math.max(w.h, z[0].h)) z.push(w);
      else zeilen.push([w]);
    }
    return zeilen.map(z => z.sort((a, b) => a.x - b.x).map(w => w.text).join(' ')).join('\n');
  }

  const api = { annehmbar, setze, ordneZeilen, breitePasst, verdaechtig, groessteLuecke, radiererTrifft,
    linienFuer, waehleLesart, woerterIn, fertigeWoerter, innenLuecke, rahmenVon, flach, lesbar,
    band, schaetzeGroesse, setzeZeilen, verbessereGrenzen, spalten, woerterAusStrichen, GROESSE_MIN, GROESSE_MAX };
  global.SchoeneSchriftRechnung = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
