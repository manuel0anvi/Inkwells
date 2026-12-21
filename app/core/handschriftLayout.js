'use strict';

/* ══════════════════════════════════════════════════════════════════════
   HANDSCHRIFT: WAS IST TEXT, WAS IST EINE ZEICHNUNG?

   Aus den Strichen einer Seite werden Zeilen und Blöcke gebildet, BEVOR
   irgendetwas erkannt wird. Das ist der Teil, der die Zeichnungen aus der
   Texterkennung heraushält – und er braucht kein Netz und keine KI.

   >>> Warum aus den Strichen und nicht aus einem Bild <<<
   Ein Bild kennt nur Tinte. Die Striche kennen ihre Form, ihre Reihenfolge
   und ihre Länge: eine Achse ist EIN langer gerader Strich, ein Buchstabe
   sind drei kurze. Mit einer Projektion über das Bild (so schnitt der
   Probelauf) landeten Tabelle, Aufgabe und eine Randspalte in einem
   Streifen, und ein Modell las aus einer Zeichnung Formeln heraus.

   >>> Die Regel für alles Unklare: RAUSHALTEN <<<
   Was nicht eindeutig Text ist, wird nicht gesendet. Ein ungelesener
   Absatz kostet einen Klick; eine Zeichnung, die als Text in die Suche
   gerät, ist ein Fehler, den niemand sucht.

   Was herauskommt (analysiere):
     zeilen    Zeilen, die gelesen werden dürfen – mit den Strichen darin
     bloecke   was NICHT gelesen wird, mit Grund: zeichnung, tabelle, kasten
     ignoriert Striche, die zu nichts gehören (Marker, Radierer, Fussel)

   Ein Kasten und eine Tabelle zählen NICHT als Zeichnung: ihr Inhalt ist
   Text und kommt in zeilen (mit kontext), nur der Rahmen bleibt draussen.

   Die Mengen sind in Vielfachen der SCHRIFTHÖHE gemessen, nicht in
   Pixeln: wer gross schreibt, hat grössere Abstände, und auf einem
   Tablet mit anderer Seitenbreite stimmen feste Pixelwerte nicht.

   Reine Funktionen auf Strichdaten (path: [{x,y}], isHL, isEraser).
   Gelesen wird nichts verändert.
   ══════════════════════════════════════════════════════════════════════ */

(function (global) {
  const KOPF = 58;                 // CFG.HDR: im Seitenkopf steht nie ein Strich

  // ── Vielfache der Schrifthöhe ──────────────────────────────────────
  const LINIE_LANG = 6;            // so lang muss ein gerader Strich sein, um mehr als ein Buchstabe zu sein
  const BRUCH_MIN = 2.2;           // so kurz kann ein Bruchstrich sein – ein Gleichheitszeichen ist deutlich kürzer
  const SYMBOL_MAX_HOEHE = 8;      // ein hohes, schmales Zeichen (Wurzel, Klammer) ist noch Schrift
  const GROSS_HOEHE = 4;           // höher als vier Zeilenhöhen: kein Buchstabe
  const GROSS_BREIT = 10;          // so breit UND …
  const GROSS_BREIT_HOEHE = 2.5;   // … so hoch: ein Bogen oder Kreis, keine zusammenhängende Schrift
  const ZEILE_TOLERANZ = 0.9;      // wie weit die Mitte eines Strichs von der der Zeile abweichen darf
  const SPALTE_LUECKE = 4.5;       // so viel Luft trennt zwei Spalten in derselben Zeile
  const RAND_ZEICHNUNG = 1.5;      // Beschriftungen in dieser Entfernung gehören zur Zeichnung
  const KASTEN_MIN_INNEN = 3;      // so viele Striche müssen im Rahmen stehen
  const BESCHRIFTUNG_ABSTAND = 3.5; // eine kurze Zeile so dicht an einer Zeichnung ist ihre Beschriftung
  const BESCHRIFTUNG_MAX = 6;       // … und besteht aus höchstens so vielen Strichen

  // Wie in canvas/input.js (siehtWieGeradeAus): Schrift läuft auf und ab, eine Gerade kaum
  const GERADE_MAX_UMWEG = 1.25;
  const GERADE_MAX_ABWEICHUNG = 0.1;
  const GERADE_MIN_ABWEICHUNG = 6;

  function mitte(liste) {
    if (!liste.length) return 0;
    const s = liste.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function istGerade(pts, spanne, weg) {
    if (pts.length < 2 || spanne <= 0) return false;
    if (weg > spanne * GERADE_MAX_UMWEG) return false;
    const a = pts[0], b = pts.at(-1);
    const dx = b.x - a.x, dy = b.y - a.y;
    let abw = 0;
    for (const p of pts) {
      const d = Math.abs(dx * (p.y - a.y) - dy * (p.x - a.x)) / spanne;
      if (d > abw) abw = d;
    }
    return abw <= Math.max(GERADE_MIN_ABWEICHUNG, spanne * GERADE_MAX_ABWEICHUNG);
  }

  /** Kennzahlen eines Strichs – oder null, wenn er nicht mitzählt. */
  function kennzahlen(s, i, ignoriert) {
    const id = (s && s.id) || ('#' + i);
    if (!s) return null;
    if (s.isEraser) { ignoriert.push({ strichId: id, grund: 'radierer' }); return null; }
    if (s.isHL) { ignoriert.push({ strichId: id, grund: 'marker' }); return null; }
    const pts = Array.isArray(s.path) ? s.path.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : [];
    if (!pts.length) return null;

    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, weg = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
      if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      if (k) weg += Math.hypot(p.x - pts[k - 1].x, p.y - pts[k - 1].y);
    }
    if (y1 < KOPF) { ignoriert.push({ strichId: id, grund: 'kopf' }); return null; }

    const a = pts[0], b = pts.at(-1);
    const spanne = Math.hypot(b.x - a.x, b.y - a.y);
    const k = {
      i, id, pts, x0, y0, x1, y1, b: x1 - x0, h: y1 - y0, weg, spanne,
      mx: (x0 + x1) / 2, my: (y0 + y1) / 2,
      gerade: pts.length >= 2 && istGerade(pts, spanne, weg),
      rolle: null          // 'rahmen' | 'unterstrich' | 'bruchstrich' | 'linie' | 'gross' | 'figur' | 'text'
    };
    return k;
  }

  /** Typische Höhe eines Buchstabens: der Mittelwert der kleinen Striche. */
  function schriftHoehe(liste) {
    const hoehen = liste.filter(k => k.h >= 4 && k.h <= 80).map(k => k.h);
    const m = mitte(hoehen);
    return Math.min(40, Math.max(8, m || 20));
  }

  function ueberschneidet(a, b, rand) {
    return a.x0 - rand <= b.x1 && a.x1 + rand >= b.x0 && a.y0 - rand <= b.y1 && a.y1 + rand >= b.y0;
  }

  function huelle(liste) {
    const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const k of liste) {
      if (k.x0 < r.x0) r.x0 = k.x0; if (k.y0 < r.y0) r.y0 = k.y0;
      if (k.x1 > r.x1) r.x1 = k.x1; if (k.y1 > r.y1) r.y1 = k.y1;
    }
    return r;
  }

  function rund(r) {
    return { x0: Math.round(r.x0), y0: Math.round(r.y0), x1: Math.round(r.x1), y1: Math.round(r.y1) };
  }

  function istWaagrecht(k) { return k.gerade && Math.abs(k.y1 - k.y0) <= 0.25 * Math.max(1, k.b); }
  function istSenkrecht(k) { return k.gerade && Math.abs(k.x1 - k.x0) <= 0.25 * Math.max(1, k.h); }

  /** Ein Strich ist geschlossen, wenn Anfang und Ende nah beieinander liegen. */
  function istGeschlossen(k, schrift) {
    if (k.pts.length < 6) return false;
    return k.spanne <= 0.2 * Math.max(k.b, k.h) && Math.min(k.b, k.h) >= 0.8 * schrift;
  }

  function abstandZurStrecke(px, py, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  }

  /** Kleine Striche an einem Ende der Linie: die Spitze eines Pfeils. */
  function spitzenVon(linie, drin, schrift) {
    const a = linie.pts[0], b = linie.pts.at(-1);
    return drin.filter(k => k.b <= 1.5 * schrift && k.h <= 1.5 * schrift
      && Math.min(Math.hypot(k.mx - a.x, k.my - a.y), Math.hypot(k.mx - b.x, k.my - b.y)) <= 1.2 * schrift);
  }

  /* Eine einzelne Gerade, nichts Gebogenes daneben, und sie wird nicht von
     Teilstrichen gekreuzt (das wäre ein Zahlenstrahl, also eine Zeichnung).
     Schrift in der Nähe zählt NICHT dagegen – zwischen Schrift steht ein Pfeil ja. */
  function istVerbindung(linien, andere, drin, schrift) {
    if (linien.length !== 1 || andere.length) return false;
    const l = linien[0];
    const a = l.pts[0], b = l.pts.at(-1);
    const spitzen = new Set(spitzenVon(l, drin, schrift));
    const kreuzend = drin.filter(k => !spitzen.has(k) && k.b <= 1.5 * schrift && k.h <= 1.5 * schrift
      && abstandZurStrecke(k.mx, k.my, a, b) <= 0.5 * schrift);
    return kreuzend.length < 3;
  }

  /**
   * @param {Array} strokes  die Striche einer Seite (page.inkStrokes)
   * @returns {{schrift:number, zeilen:Array, bloecke:Array, ignoriert:Array}}
   */
  function analysiere(strokes) {
    const ignoriert = [];
    const alle = [];
    (Array.isArray(strokes) ? strokes : []).forEach((s, i) => {
      const k = kennzahlen(s, i, ignoriert);
      if (k) alle.push(k);
    });
    const leer = { schrift: 20, zeilen: [], bloecke: [], ignoriert };
    if (!alle.length) return leer;

    const schrift = schriftHoehe(alle);
    const bloecke = [];

    // ── 1. Kästen: ein grosser geschlossener Strich mit Schrift darin ─────
    for (const r of alle) {
      if (r.rolle || !istGeschlossen(r, schrift)) continue;
      if (r.b < 3 * schrift || r.h < 1.2 * schrift) continue;
      const innen = alle.filter(k => k !== r && !k.rolle && k.mx > r.x0 && k.mx < r.x1 && k.my > r.y0 && k.my < r.y1);
      if (innen.length < KASTEN_MIN_INNEN) continue;
      // Steckt eine Zeichnung im Rahmen, ist es ein Bildrahmen und kein Kasten
      if (innen.some(k => k.b > GROSS_BREIT * schrift || k.h > GROSS_HOEHE * schrift)) continue;
      r.rolle = 'rahmen';
      for (const k of innen) k.kasten = r.id;
      bloecke.push({ typ: 'kasten', bbox: rund(r), strichIds: [r.id], grund: 'Rahmen, Inhalt wird als Text gelesen' });
    }

    // ── 2. Lange Gerade: Unterstrich, Bruchstrich – oder Linie einer Zeichnung ─
    const kurz = alle.filter(k => !k.rolle && k.b < GROSS_BREIT * schrift && k.h < GROSS_HOEHE * schrift);
    for (const k of alle) {
      if (k.rolle || !k.gerade || k.spanne < BRUCH_MIN * schrift) continue;
      const lang = k.spanne >= LINIE_LANG * schrift;
      const breit = Math.max(1, k.b);
      const teilt = (o) => o !== k && Math.min(o.x1, k.x1) - Math.max(o.x0, k.x0) >= 0.4 * Math.min(o.b || 1, breit);
      const darueber = kurz.some(o => teilt(o) && o.y1 <= k.my + 0.5 * schrift && o.y1 >= k.my - 1.5 * schrift);
      const darunter = kurz.some(o => teilt(o) && o.y0 >= k.my - 0.5 * schrift && o.y0 <= k.my + 1.5 * schrift);
      if (istWaagrecht(k) && darueber && darunter) k.rolle = 'bruchstrich';
      else if (!lang) continue;                    // ein kurzer Strich bleibt Schrift: Minus, Unterlänge, Strich im Buchstaben
      else if (istWaagrecht(k) && darueber) k.rolle = 'unterstrich';
      else k.rolle = 'linie';
    }

    // ── 3. Grosse Striche: Bogen, Kreis, Kurve – keine Buchstaben ────────
    for (const k of alle) {
      if (k.rolle) continue;
      if (k.h > GROSS_HOEHE * schrift || (k.b > GROSS_BREIT * schrift && k.h > GROSS_BREIT_HOEHE * schrift)) k.rolle = 'gross';
    }

    // ── 4. Zeichnungen und Tabellen: Keime zusammenfassen ─────────────────
    const keime = alle.filter(k => k.rolle === 'linie' || k.rolle === 'gross');
    const haufen = [];
    const rand = RAND_ZEICHNUNG * schrift;
    for (const k of keime) {
      const treffer = haufen.filter(h => ueberschneidet(h.box, k, rand));
      const neu = { keime: [k], box: { x0: k.x0, y0: k.y0, x1: k.x1, y1: k.y1 } };
      for (const h of treffer) { neu.keime.push(...h.keime); haufen.splice(haufen.indexOf(h), 1); }
      Object.assign(neu.box, huelle(neu.keime));
      haufen.push(neu);
    }

    for (const h of haufen) {
      /* Ein einzelner hoher, schmaler Strich ist keine Zeichnung: Wurzelzeichen,
         grosse Klammern und Schlangenlinien vor einem Bruch sind Schrift. Eine
         Zeichnung braucht mehr als eine Linie oder einen breiten Bogen. */
      if (h.keime.length === 1 && h.keime[0].rolle === 'gross') {
        const k = h.keime[0];
        if (k.h <= SYMBOL_MAX_HOEHE * schrift && k.b <= 0.5 * k.h) { k.rolle = null; continue; }
      }
      /* Eine grosse geschweifte Klammer über zwei Zeilen wird oft aus zwei oder drei Strichen geschrieben
         (oben die Hälfte, unten die andere). Jeder für sich ist hoch und schmal, zusammen waren sie bisher
         eine „Zeichnung" – und fehlten dem Text, zu dem sie gehören (im echten Heft: „N(0,25|0)" ohne die
         Klammer). Besteht ein Haufen NUR aus solchen Strichen, ist er Schrift. */
      if (h.keime.length <= 3 && h.keime.every(k => k.rolle === 'gross' && k.h <= SYMBOL_MAX_HOEHE * schrift && k.b <= 0.7 * k.h)) {
        for (const k of h.keime) k.rolle = null;
        continue;
      }
      const box = h.box;
      const drin = alle.filter(k => !k.rolle && k.mx >= box.x0 - rand && k.mx <= box.x1 + rand
                                    && k.my >= box.y0 - rand && k.my <= box.y1 + rand);
      const linien = h.keime.filter(k => k.rolle === 'linie');
      const andere = h.keime.filter(k => k.rolle === 'gross');
      const waag = linien.filter(istWaagrecht), senk = linien.filter(istSenkrecht);
      const schraeg = linien.filter(k => !istWaagrecht(k) && !istSenkrecht(k));

      /* Tabelle: ein Gitter aus waagrechten und senkrechten Linien, nichts
         Schräges oder Gebogenes, und auf BEIDEN Seiten einer senkrechten
         Linie steht Schrift. Eine Achse hat Teilstriche nur auf einer Seite. */
      let tabelle = false;
      let tabellenFeld = box;
      if (senk.length && !schraeg.length && !andere.length) {
        const nahe = (v) => alle.filter(k => !k.rolle && k.b < GROSS_BREIT * schrift
                                             && k.my >= v.y0 - schrift && k.my <= v.y1 + schrift
                                             && Math.abs(k.mx - v.mx) <= 8 * schrift);
        const spalte = senk.find(v => {
          const n = nahe(v);
          return n.filter(k => k.mx < v.mx).length >= 3 && n.filter(k => k.mx > v.mx).length >= 3;
        });
        if (spalte && (waag.length || senk.length === 1)) {
          tabelle = true;
          tabellenFeld = { x0: box.x0 - 8 * schrift, y0: box.y0 - schrift, x1: box.x1 + 8 * schrift, y1: box.y1 + schrift };
        }
      }

      const ids = h.keime.concat(drin).map(k => k.id);
      if (tabelle) {
        for (const k of h.keime) k.rolle = 'figur';
        for (const k of alle) {
          if (!k.rolle && k.mx >= tabellenFeld.x0 && k.mx <= tabellenFeld.x1
              && k.my >= tabellenFeld.y0 && k.my <= tabellenFeld.y1) k.kontext = 'tabelle';
        }
        bloecke.push({ typ: 'tabelle', bbox: rund(tabellenFeld), strichIds: h.keime.map(k => k.id),
                       grund: 'Gitterlinien, Inhalt wird als Text gelesen' });
      } else if (istVerbindung(linien, andere, drin, schrift)) {
        /* ── Ein Pfeil oder Strich ZWISCHEN Schrift ist keine Zeichnung ──────
           „D = ℝ", darunter ein Pfeil, daneben die Erklärung: der Pfeil sagt,
           was zusammengehört. Als Zeichnung ausgesondert, sah die Erkennung nur
           zwei Textstücke ohne Verbindung. Eine einzelne Gerade mit höchstens
           einer kleinen Spitze wird deshalb mitgezeichnet – nur gelesen wird
           sie nicht. Ein Diagramm hat mehr als eine Linie. */
        // Nur Schaft und Spitze gehören dazu; die Schrift ringsum bleibt Schrift
        const teile = h.keime.concat(spitzenVon(linien[0], drin, schrift));
        for (const k of teile) k.rolle = 'verbindung';
        bloecke.push({ typ: 'verbindung', bbox: rund(huelle(teile)), strichIds: teile.map(k => k.id), grund: 'Pfeil oder Strich zwischen Schrift' });
      } else {
        for (const k of h.keime.concat(drin)) k.rolle = 'figur';
        bloecke.push({ typ: 'zeichnung', bbox: rund(box), strichIds: ids, grund: 'Linien, Kurven und Beschriftung' });
      }
    }

    // ── 5. Alles Übrige ist Schrift: Zeilen nach der Mitte der Striche ─────
    const text = alle.filter(k => !k.rolle).sort((a, b) => a.my - b.my);
    const zeilenGruppen = [];
    for (const k of text) {
      let beste = null, abstand = Infinity;
      for (const g of zeilenGruppen) {
        const d = Math.abs(k.my - g.mitte);
        if (d < abstand) { abstand = d; beste = g; }
      }
      if (beste && abstand <= ZEILE_TOLERANZ * schrift) {
        beste.striche.push(k);
        // Hohe Striche (Klammern, Bruchstriche) verschieben die Zeilenmitte nicht
        if (k.h <= 2.2 * schrift) { beste.mitten.push(k.my); beste.mitte = mitte(beste.mitten); }
      } else {
        zeilenGruppen.push({ striche: [k], mitten: [k.my], mitte: k.my });
      }
    }

    /* ── Ein Bruchstrich macht aus zwei Zeilen eine ────────────────────
       Zähler und Nenner liegen eine Zeilenhöhe auseinander und wären
       sonst zwei Streifen: oben „U_ges“, unten „I_ges“ – und kein Modell
       kann daraus einen Bruch machen. Der Strich selbst wird mitgezeichnet,
       er IST der Bruch. Ein Unterstrich hängt nur an seiner Zeile. */
    const gruppeVon = (k) => zeilenGruppen.find(g => g.striche.includes(k));
    for (const bar of alle.filter(k => k.rolle === 'bruchstrich' || k.rolle === 'unterstrich')) {
      const ueber = text.filter(o => Math.min(o.x1, bar.x1) - Math.max(o.x0, bar.x0) > 0 && o.y1 <= bar.my + 0.5 * schrift && o.y1 >= bar.my - 1.8 * schrift);
      const unter = text.filter(o => Math.min(o.x1, bar.x1) - Math.max(o.x0, bar.x0) > 0 && o.y0 >= bar.my - 0.5 * schrift && o.y0 <= bar.my + 1.8 * schrift);
      const oben = ueber.length ? gruppeVon(ueber.sort((a, b) => b.y1 - a.y1)[0]) : null;
      if (!oben) { ignoriert.push({ strichId: bar.id, grund: bar.rolle }); continue; }
      oben.striche.push(bar);
      if (bar.rolle === 'bruchstrich' && unter.length) {
        const nenner = gruppeVon(unter.sort((a, b) => a.y0 - b.y0)[0]);
        if (nenner && nenner !== oben) {
          oben.striche.push(...nenner.striche);
          zeilenGruppen.splice(zeilenGruppen.indexOf(nenner), 1);
        }
        /* Und die Schrift links und rechts vom Bruch: „R = “ steht auf der Höhe
           des Bruchstrichs, also zwischen Zähler und Nenner, und fiel bisher in
           eine eigene Zeile. */
        for (const g of zeilenGruppen.slice()) {
          if (g === oben || Math.abs(g.mitte - bar.my) > 1.2 * schrift) continue;
          if (!g.striche.some(k => Math.max(k.x0 - bar.x1, bar.x0 - k.x1, 0) <= 3 * schrift)) continue;
          oben.striche.push(...g.striche);
          zeilenGruppen.splice(zeilenGruppen.indexOf(g), 1);
        }
      }
    }

    // Jede Zeile in Spalten teilen, wo viel Luft ist
    const segmente = [];
    for (const g of zeilenGruppen) {
      const sortiert = g.striche.slice().sort((a, b) => a.x0 - b.x0);
      let teile = [], aktuell = [], rechts = -Infinity;
      for (const k of sortiert) {
        if (aktuell.length && k.x0 - rechts > SPALTE_LUECKE * schrift) { teile.push(aktuell); aktuell = []; rechts = -Infinity; }
        aktuell.push(k);
        rechts = Math.max(rechts, k.x1);
      }
      if (aktuell.length) teile.push(aktuell);

      for (const t of teile) segmente.push({ striche: t, mitte: g.mitte });
    }

    /* Ein Komma, ein Index, ein Punkt über dem i liegt oft ausserhalb der
       Zeilenmitte und wäre sonst eine eigene Zeile – „,“ liest niemand.
       Winzige Gruppen wandern in die nächste Zeile, wenn sie dicht daran liegen. */
    const winzig = (sg) => sg.striche.length <= 2 && huelle(sg.striche).x1 - huelle(sg.striche).x0 < 1.3 * schrift
                           && huelle(sg.striche).y1 - huelle(sg.striche).y0 < 1.3 * schrift;
    for (const sg of segmente.filter(winzig)) {
      const r = huelle(sg.striche);
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      let ziel = null, nah = Infinity;
      for (const o of segmente) {
        if (o === sg || winzig(o)) continue;
        const q = huelle(o.striche);
        const dx = Math.max(q.x0 - cx, 0, cx - q.x1), dy = Math.max(q.y0 - cy, 0, cy - q.y1);
        const d = Math.hypot(dx, dy);
        if (d < nah) { nah = d; ziel = o; }
      }
      if (ziel && nah <= 1.2 * schrift) { ziel.striche.push(...sg.striche); sg.striche = []; }
    }

    /* Beschriftungen einer Zeichnung: „I_1“, „R_3“, „U_0“ am Schaltbild, „W“
       und „t“ an den Achsen. Als Zeile gelesen wären es einzelne Buchstaben
       ohne Sinn – sie gehören zur Zeichnung und bleiben mit ihr draussen.

       Ausnahme: ein Teilstück, das in DERSELBEN ZEILE ein Textstück neben sich hat, ist Teil eines Wortes oder
       Satzes. Im echten Heft stand „Sehwinkel" neben einer Skizze; „Seh" (drei Buchstaben, dicht an der Zeichnung)
       galt als Beschriftung und wurde abgetrennt, übrig blieb „winkel". Eine Beschriftung steht allein. */
    const zeichnungen = bloecke.filter(b => b.typ === 'zeichnung');
    const mitNachbar = (sg) => {
      const a = huelle(sg.striche);
      return segmente.some(o => o !== sg && o.striche.length >= 3 && Math.abs(o.mitte - sg.mitte) <= 0.9 * schrift && (() => {
        const q = huelle(o.striche);
        return Math.max(q.x0 - a.x1, a.x0 - q.x1, 0) <= 8 * schrift;
      })());
    };
    for (const sg of segmente) {
      if (!sg.striche.length || sg.striche.length > BESCHRIFTUNG_MAX) continue;
      const r = huelle(sg.striche);
      if (r.x1 - r.x0 > 6 * schrift || r.y1 - r.y0 > 3 * schrift) continue;
      if (mitNachbar(sg)) continue;
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, rand = BESCHRIFTUNG_ABSTAND * schrift;
      const z = zeichnungen.find(b => cx >= b.bbox.x0 - rand && cx <= b.bbox.x1 + rand && cy >= b.bbox.y0 - rand && cy <= b.bbox.y1 + rand);
      if (!z) continue;
      z.strichIds.push(...sg.striche.map(k => k.id));
      z.bbox = { x0: Math.min(z.bbox.x0, Math.round(r.x0)), y0: Math.min(z.bbox.y0, Math.round(r.y0)),
                 x1: Math.max(z.bbox.x1, Math.round(r.x1)), y1: Math.max(z.bbox.y1, Math.round(r.y1)) };
      sg.striche = [];
    }

    const zeilen = [];
    for (const sg of segmente) {
      const t = sg.striche;
      if (!t.length) continue;
      const r = huelle(t);
      /* Ein Fussel (ein Punkt, ein Fleck), der zu nichts gehört: zu klein, um etwas zu sein. */
      if (t.length === 1 && t[0].b < 0.6 * schrift && t[0].h < 0.6 * schrift) {
        ignoriert.push({ strichId: t[0].id, grund: 'fussel' });
        continue;
      }
      const kontext = t.every(k => k.kasten) ? 'kasten' : (t.every(k => k.kontext === 'tabelle') ? 'tabelle' : null);
      zeilen.push({ id: 'z' + (zeilen.length + 1), bbox: rund(r), strichIds: t.map(k => k.id), kontext, mitte: sg.mitte });
    }

    /* ── Lesereihenfolge: Spalte für Spalte ──────────────────────────────
       Hier wurde streng von oben nach unten sortiert. Steht links eine Tabelle
       und rechts eine Rechnung, liefen beide ineinander: „1", „50",
       „Grundmenge …", „2 75" – im echten Lauf genau so gelesen. Für die
       Rechenprüfung ist das schlimm, sie rechnet Zeile für Zeile weiter.

       Jetzt werden untereinanderstehende Zeilen zu einem Stapel gefasst (wenig
       Abstand nach oben, überlappend nach der Seite), und die Stapel werden
       nacheinander gelesen. Eine Tabelle bleibt EIN Stapel und wird Zeile für
       Zeile gelesen – „0 | 105" gehört zusammen, nicht „0 1 2 … 105 90 75". */
    const zeilenweise = (a, b) => (Math.round(a.mitte / schrift) - Math.round(b.mitte / schrift)) || (a.bbox.x0 - b.bbox.x0);
    /* Die Tabelle läuft als EIN Stück durch die Stapelbildung: so reiht sie sich
       unter ihrer Überschrift („2) t | W(t)") ein, statt hinter allem zu landen,
       was rechts daneben steht. Erst beim Ausrollen wird sie wieder zu Zeilen. */
    const tabZeilen = zeilen.filter(z => z.kontext === 'tabelle').sort(zeilenweise);
    const stuecke = zeilen.filter(z => z.kontext !== 'tabelle');
    if (tabZeilen.length) {
      const r = { x0: Math.min(...tabZeilen.map(z => z.bbox.x0)), y0: Math.min(...tabZeilen.map(z => z.bbox.y0)),
                  x1: Math.max(...tabZeilen.map(z => z.bbox.x1)), y1: Math.max(...tabZeilen.map(z => z.bbox.y1)) };
      stuecke.push({ tabelle: tabZeilen, bbox: r, mitte: r.y0 });
    }
    const stapel = [];
    for (const z of stuecke.sort(zeilenweise)) {
      let ziel = null, beste = Infinity;
      for (const st of stapel) {
        const letzte = st.at(-1);
        const luecke = z.bbox.y0 - letzte.bbox.y1;
        const ueber = Math.min(z.bbox.x1, letzte.bbox.x1) - Math.max(z.bbox.x0, letzte.bbox.x0);
        const schmal = Math.max(1, Math.min(z.bbox.x1 - z.bbox.x0, letzte.bbox.x1 - letzte.bbox.x0));
        // Eine Tabelle darf etwas weiter unter ihrer Überschrift beginnen
        const erlaubt = (z.tabelle || letzte.tabelle ? 4 : 2.5) * schrift;
        if (luecke > -schrift && luecke <= erlaubt && ueber >= 0.3 * schmal && luecke < beste) { ziel = st; beste = luecke; }
      }
      if (ziel) ziel.push(z); else stapel.push([z]);
    }
    stapel.sort((a, b) => (Math.min(...a.map(z => z.bbox.y0)) - Math.min(...b.map(z => z.bbox.y0))) || (a[0].bbox.x0 - b[0].bbox.x0));
    zeilen.length = 0;
    for (const st of stapel) for (const z of st) { if (z.tabelle) zeilen.push(...z.tabelle); else zeilen.push(z); }
    zeilen.forEach((z, n) => { z.id = 'z' + (n + 1); delete z.mitte; });
    bloecke.sort((a, b) => (a.bbox.y0 - b.bbox.y0) || (a.bbox.x0 - b.bbox.x0));

    return { schrift: Math.round(schrift * 10) / 10, zeilen, bloecke, ignoriert };
  }

  /* ══════════════════════════════════════════════════════════════════════
     DIE SEITE ALS BILD – FÜR DAS LESEN IN ABSCHNITTEN

     Gelesen wird nicht mehr Zeile für Zeile, sondern die ganze Seite auf
     einmal: nur so sieht die Erkennung, dass links Übung 1 und rechts Übung 2
     steht, und dass ein Pfeil eine Erklärung an „D = ℝ" hängt.

     Ins Bild kommt alle Schrift samt Pfeilen, Klammern, Unter- und
     Bruchstrichen, Kästen und Tabellenlinien. NICHT hinein kommen
     Zeichnungen (Diagramme, Schaltbilder, Kurven) – an ihrer Stelle bleibt
     das Bild leer. Marker, Radierer und der Seitenkopf zählen nicht.

     Sehr lange Seiten werden in Teile von oben nach unten zerlegt, und zwar
     an einer LEEREN Stelle: ein Schnitt mitten durch eine Zeile hinterliesse
     zwei halbe Zeilen, die niemand lesen kann.
     ══════════════════════════════════════════════════════════════════════ */
  const TEIL_MAX_HOEHE = 1800;       // Seiteneinheiten je Bild

  /**
   * @param {Array} strokes
   * @param {Array<{x0,y0,x1,y1}>} [extra]  weitere Flächen, die im Bild sichtbar sein sollen (die Anker für Bilder, Zeichnungen und
   *   getippten Text, siehe ui/handschriftSeite.js): sie weiten den Ausschnitt, kommen aber nicht in `strichIds`
   */
  function seitenAuswahl(strokes, extra) {
    const r = analysiere(strokes);
    const raus = new Set();
    for (const b of r.bloecke) if (b.typ === 'zeichnung') for (const id of b.strichIds) raus.add(id);

    const rein = [];
    const spannen = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    (Array.isArray(strokes) ? strokes : []).forEach((s, i) => {
      if (!s || s.isHL || s.isEraser || !Array.isArray(s.path)) return;
      const id = s.id || ('#' + i);
      if (raus.has(id)) return;
      let a = Infinity, b = -Infinity, l = Infinity, rr = -Infinity;
      for (const p of s.path) {
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        if (p.y < a) a = p.y; if (p.y > b) b = p.y;
        if (p.x < l) l = p.x; if (p.x > rr) rr = p.x;
      }
      if (!Number.isFinite(a) || b < KOPF) return;
      rein.push(id);
      spannen.push([a, b]);
      if (l < x0) x0 = l; if (rr > x1) x1 = rr; if (a < y0) y0 = a; if (b > y1) y1 = b;
    });
    if (!rein.length) return { strichIds: [], bbox: null, teile: [], zeichnungen: 0, schrift: r.schrift };
    for (const k of Array.isArray(extra) ? extra : []) {
      if (!k || ![k.x0, k.y0, k.x1, k.y1].every(Number.isFinite) || k.y1 < KOPF) continue;
      const a = Math.max(KOPF, k.y0);
      spannen.push([a, k.y1]);
      if (k.x0 < x0) x0 = k.x0; if (k.x1 > x1) x1 = k.x1; if (a < y0) y0 = a; if (k.y1 > y1) y1 = k.y1;
    }

    // Wo zwischen den Strichen Platz ist: dort darf geschnitten werden
    spannen.sort((p, q) => p[0] - q[0]);
    const luecken = [];
    let unten = spannen[0][1];
    for (const [a, b] of spannen.slice(1)) {
      if (a > unten) luecken.push((a + unten) / 2);
      if (b > unten) unten = b;
    }
    const teile = [];
    let oben = y0;
    while (y1 - oben > TEIL_MAX_HOEHE) {
      const moeglich = luecken.filter(g => g > oben + TEIL_MAX_HOEHE / 3 && g <= oben + TEIL_MAX_HOEHE);
      const schnitt = moeglich.length ? moeglich.at(-1) : oben + TEIL_MAX_HOEHE;
      teile.push({ y0: oben, y1: schnitt });
      oben = schnitt;
    }
    teile.push({ y0: oben, y1 });

    return {
      strichIds: rein,
      bbox: { x0: Math.floor(x0), y0: Math.floor(y0), x1: Math.ceil(x1), y1: Math.ceil(y1) },
      teile: teile.map(t => ({ y0: Math.floor(t.y0), y1: Math.ceil(t.y1) })),
      zeichnungen: r.bloecke.filter(b => b.typ === 'zeichnung').length,
      // Die ausgelassenen Zeichnungen selbst: aus ihnen werden später Bilder in der verstandenen Seite
      zeichnungsBloecke: r.bloecke.filter(b => b.typ === 'zeichnung').map(b => ({ bbox: b.bbox, strichIds: b.strichIds.slice() })),
      schrift: r.schrift
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     WO STEHT EIN ABSCHNITT AUF DER SEITE?

     Das Modell nennt zu jedem Abschnitt eine Box [ymin, xmin, ymax, xmax]
     von 0 bis 1000, bezogen auf SEIN Bild. Im Probelauf (7. 11.) traf sie
     den Ort gut, war aber oft zu knapp: bei „Grundmenge → G = ℕ" lag das
     Wort „Grundmenge" links ausserhalb, und „prinzipiell möglich" darunter.

     Deshalb wird die Box nie unmittelbar benutzt. Sie dient nur als
     Anhaltspunkt: JEDER Strich der Seite gehört zu dem Abschnitt, dessen Box
     ihm am nächsten liegt (liegt seine Mitte darin, ist der Abstand null;
     bei Überlappung gewinnt die kleinere Box). Das Gebiet des Abschnitts ist
     dann die Hülle SEINER Striche – genau, auch wo die Box danebenlag.
     Was weiter als acht Schrifthöhen von jeder Box entfernt liegt, gehört
     zu keinem Abschnitt („rest").

     Die Box ist eine Schätzung, die Zuordnung deshalb auch. Sie dient der
     Anzeige (Hervorheben, Ausschnitt) und nie dem Inhalt.
     ══════════════════════════════════════════════════════════════════════ */
  const RAND_BILD = 16;              // Seiteneinheiten um das Bild; wie in ui/handschriftSeite.js

  /** Wo das Bild eines Teils auf der Seite liegt: x0/y0 oben links, breite/hoehe in Seiteneinheiten. */
  function bildFlaeche(auswahl, teilNr) {
    const t = auswahl.teile[Math.max(0, Math.min(auswahl.teile.length - 1, (teilNr || 1) - 1))];
    return {
      x0: auswahl.bbox.x0 - RAND_BILD, y0: t.y0 - RAND_BILD,
      breite: (auswahl.bbox.x1 - auswahl.bbox.x0) + 2 * RAND_BILD,
      hoehe: (t.y1 - t.y0) + 2 * RAND_BILD
    };
  }

  /** Die Box des Modells (0–1000) als Rechteck in Seiteneinheiten. */
  function boxAlsRechteck(auswahl, teilNr, box) {
    const f = bildFlaeche(auswahl, teilNr);
    return {
      x0: f.x0 + box.x0 * f.breite / 1000, x1: f.x0 + box.x1 * f.breite / 1000,
      y0: f.y0 + box.y0 * f.hoehe / 1000, y1: f.y0 + box.y1 * f.hoehe / 1000
    };
  }

  function abstandZumRechteck(px, py, r) {
    const dx = Math.max(r.x0 - px, 0, px - r.x1), dy = Math.max(r.y0 - py, 0, py - r.y1);
    return Math.hypot(dx, dy);
  }

  /**
   * @param {Array} strokes     die Striche der Seite
   * @param {object} auswahl    Ergebnis von seitenAuswahl
   * @param {Array} abschnitte  [{teil, box:{y0,x0,y1,x1}}] – Einträge ohne Box werden übersprungen
   * @returns {{zuordnung: Array<{gebiet:object|null, strichIds:string[]}|null>, rest: string[]}}
   *   zuordnung[i] gehört zu abschnitte[i]; null, wenn er keine Box hat
   */
  function ordneZu(strokes, auswahl, abschnitte) {
    const rest = [];
    if (!auswahl || !auswahl.bbox || !auswahl.teile.length) return { zuordnung: abschnitte.map(() => null), rest };
    const aus = abschnitte.map(a => (a?.box ? { rect: boxAlsRechteck(auswahl, a.teil, a.box), striche: [], huelle: null } : null));
    if (!aus.some(Boolean)) return { zuordnung: aus.map(() => null), rest };
    const rein = new Set(auswahl.strichIds);
    const grenze = 8 * (auswahl.schrift || 20);

    (Array.isArray(strokes) ? strokes : []).forEach((s, i) => {
      if (!s || s.isHL || s.isEraser || !Array.isArray(s.path)) return;
      const id = s.id || ('#' + i);
      if (!rein.has(id)) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of s.path) {
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      }
      if (!Number.isFinite(x0)) return;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;

      let beste = -1, abstand = Infinity, flaeche = Infinity;
      aus.forEach((a, k) => {
        if (!a) return;
        const d = abstandZumRechteck(mx, my, a.rect);
        const f = (a.rect.x1 - a.rect.x0) * (a.rect.y1 - a.rect.y0);
        if (d < abstand - 1e-6 || (Math.abs(d - abstand) <= 1e-6 && f < flaeche)) { beste = k; abstand = d; flaeche = f; }
      });
      if (beste < 0 || abstand > grenze) { rest.push(id); return; }
      const a = aus[beste];
      a.striche.push(id);
      a.huelle = a.huelle
        ? { x0: Math.min(a.huelle.x0, x0), y0: Math.min(a.huelle.y0, y0), x1: Math.max(a.huelle.x1, x1), y1: Math.max(a.huelle.y1, y1) }
        : { x0, y0, x1, y1 };
    });

    return {
      zuordnung: aus.map(a => (a ? {
        gebiet: a.huelle ? rund(a.huelle) : rund(a.rect),
        strichIds: a.striche
      } : null)),
      rest
    };
  }

  /**
   * Die Reihenfolge der verstandenen Seite: die Abschnitte, wie das Modell sie
   * geliefert hat, und die Zeichnungen DAZWISCHEN – jede nach dem Abschnitt, der
   * direkt über ihr steht (mit gemeinsamer Breite), sonst nach dem nächsten.
   * Abschnitte ohne Gebiet bleiben, wo sie sind; Zeichnungen ohne Anhaltspunkt
   * kommen ans Ende.
   *
   * @param {Array<{gebiet:object|null}>} abschnitte
   * @param {Array<{bbox:object}>} zeichnungen
   * @returns {Array<{art:'abschnitt'|'bild', nr:number}>}  nr zählt ab 0 in der jeweiligen Liste
   */
  function reihenfolge(abschnitte, zeichnungen) {
    const nachher = abschnitte.map(() => []);
    const ende = [];
    zeichnungen.forEach((z, zi) => {
      let ziel = -1, beste = Infinity;
      abschnitte.forEach((a, ai) => {
        if (!a || !a.gebiet) return;
        const g = a.gebiet, b = z.bbox;
        const breite = Math.min(g.x1, b.x1) - Math.max(g.x0, b.x0);
        const darueber = g.y1 <= b.y0 + 10;
        const luecke = darueber ? b.y0 - g.y1 : Infinity;
        // Direkt darüber und sich in der Breite überlappend: der beste Anschluss
        if (darueber && breite > 0 && luecke < beste) { beste = luecke; ziel = ai; }
      });
      if (ziel < 0) {
        // Sonst der Abschnitt mit dem nächsten Mittelpunkt
        const zx = (z.bbox.x0 + z.bbox.x1) / 2, zy = (z.bbox.y0 + z.bbox.y1) / 2;
        let d0 = Infinity;
        abschnitte.forEach((a, ai) => {
          if (!a || !a.gebiet) return;
          const d = Math.hypot((a.gebiet.x0 + a.gebiet.x1) / 2 - zx, (a.gebiet.y0 + a.gebiet.y1) / 2 - zy);
          if (d < d0) { d0 = d; ziel = ai; }
        });
      }
      if (ziel < 0) ende.push(zi); else nachher[ziel].push(zi);
    });
    const aus = [];
    abschnitte.forEach((a, ai) => {
      aus.push({ art: 'abschnitt', nr: ai });
      nachher[ai].sort((p, q) => zeichnungen[p].bbox.y0 - zeichnungen[q].bbox.y0).forEach(zi => aus.push({ art: 'bild', nr: zi }));
    });
    ende.forEach(zi => aus.push({ art: 'bild', nr: zi }));
    return aus;
  }

  global.HandschriftLayout = { analysiere, seitenAuswahl, ordneZu, reihenfolge, bildFlaeche, boxAlsRechteck, RAND_BILD };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HandschriftLayout;
})(typeof window !== 'undefined' ? window : globalThis);
