'use strict';

/* ══════════════════════════════════════════════════════════════════════
   GEDRUCKTER TEXT EINER PDF-SEITE: AUS DER TEXTEBENE, NICHT AUS DEM BILD

   Ein PDF aus einem Textprogramm trägt seinen Text selbst (die „Textebene").
   Den kann pdf.js direkt auslesen – buchstabengenau, kostenlos, und ohne dass
   irgendetwas an einen Anbieter geht. Ein Modell würde dasselbe aus dem Bild
   nur raten (und bei Formeln und Zahlen verlesen).

   Dieses Modul macht aus den losen Textstücken von pdf.js Abschnitte:
   Stücke → Zeilen → Absätze, jeder mit seinem Gebiet auf der Seite. Es ist
   reine Rechnung (kein pdf.js, keine Oberfläche) und deshalb getestet.

   Grenzen, die bleiben: Spalten eines zweispaltigen Textes werden nicht
   getrennt (die Zeilen laufen über beide), und Formeln kommen so, wie das PDF
   sie setzt – oft zerstückelt. Hat die Seite keine Textebene (Scan), liefert
   `hatTextebene` false, und die Oberfläche fragt dann das Modell.

   Eingabe: [{ str, x, y, w, h }] in Seiteneinheiten, y = Oberkante, h = Schrifthöhe.
   ══════════════════════════════════════════════════════════════════════ */

(function (global) {
  const MIN_ZEICHEN = 30;            // weniger Text als das auf einer Seite: kein echter Text, eher ein Scan
  const MAX_ABSCHNITTE = 150;        // main.js nimmt 400 Abschnitte je Seite, die Handschrift braucht auch Platz
  const MAX_ZEICHEN = 7500;          // main.js kürzt bei 8000 – lieber hier teilen als dort abschneiden

  const median = (zahlen) => {
    const s = zahlen.slice().sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)] : 0;
  };

  /** Hat die Seite genug echten Text, um das Modell gar nicht erst zu fragen? */
  function hatTextebene(stuecke) {
    let n = 0;
    for (const s of stuecke || []) n += String((s && s.str) || '').replace(/\s+/g, '').length;
    return n >= MIN_ZEICHEN;
  }

  /** Stücke gleicher Höhe der Seite zu Zeilen: gleiche Grundlinie (halbe Schrifthöhe Spielraum). */
  function zeilenAus(stuecke) {
    const brauchbar = (stuecke || [])
      .filter(s => s && typeof s.str === 'string' && s.str.trim() && [s.x, s.y, s.w, s.h].every(Number.isFinite))
      .map(s => ({ ...s, grund: s.y + s.h }))
      .sort((a, b) => a.grund - b.grund || a.x - b.x);
    const zeilen = [];
    for (const s of brauchbar) {
      const z = zeilen.at(-1);
      if (z && Math.abs(s.grund - z.grund) <= 0.5 * Math.max(s.h, z.h)) {
        z.teile.push(s);
        z.grund = (z.grund * (z.teile.length - 1) + s.grund) / z.teile.length;
        z.h = Math.max(z.h, s.h);
      } else {
        zeilen.push({ teile: [s], grund: s.grund, h: s.h });
      }
    }
    return zeilen.map(z => {
      const teile = z.teile.sort((a, b) => a.x - b.x);
      let text = '';
      let ende = null;
      for (const t of teile) {
        // pdf.js liefert Wörter und Wortzwischenräume mal getrennt, mal zusammen: nur einfügen, was fehlt
        const luecke = ende == null ? 0 : t.x - ende;
        if (ende != null && luecke > 0.15 * z.h && !/\s$/.test(text) && !/^\s/.test(t.str)) text += luecke > 3 * z.h ? '   ' : ' ';
        text += t.str;
        ende = Math.max(ende == null ? -Infinity : ende, t.x + t.w);
      }
      return {
        text: text.replace(/\s+$/, '').replace(/^\s+/, ''), grund: z.grund, h: z.h,
        x0: Math.min(...teile.map(t => t.x)), x1: Math.max(...teile.map(t => t.x + t.w)),
        y0: Math.min(...teile.map(t => t.y)), y1: Math.max(...teile.map(t => t.y + t.h))
      };
    }).filter(z => z.text);
  }

  const rund = (g) => ({ x0: Math.round(g.x0), y0: Math.round(g.y0), x1: Math.round(g.x1), y1: Math.round(g.y1) });

  /**
   * Absätze: eine Lücke deutlich über dem üblichen Zeilenabstand oder ein Wechsel der
   * Schriftgrösse (Überschrift) beginnt einen neuen. Ein Bindestrich am Zeilenende vor
   * einem Kleinbuchstaben wird zusammengezogen („Wider-" + „stand" = „Widerstand").
   *
   * @returns {Array<{text:string, gebiet:{x0,y0,x1,y1}}>} von oben nach unten
   */
  function abschnitteAus(stuecke) {
    const zeilen = zeilenAus(stuecke);
    if (!zeilen.length) return [];
    const abstaende = [];
    for (let i = 1; i < zeilen.length; i++) {
      const d = zeilen[i].grund - zeilen[i - 1].grund;
      if (d > 0) abstaende.push(d);
    }
    /* Der übliche Zeilenabstand: der mittlere Abstand, aber nie mehr als das Anderthalbfache der Schrifthöhe –
       sonst wäre bei zwei Absätzen auf einer Seite die Lücke dazwischen selbst „üblich“. */
    const ueblich = Math.min(median(abstaende) || Infinity, 1.6 * median(zeilen.map(z => z.h))) || (zeilen[0].h * 1.3);

    const gruppen = [];
    zeilen.forEach((z, i) => {
      const g = gruppen.at(-1);
      const vor = zeilen[i - 1];
      const neu = !g
        || (z.grund - vor.grund) > 1.45 * ueblich
        || Math.abs(z.h - vor.h) > 0.25 * Math.max(z.h, vor.h)
        || g.zeichen + z.text.length > MAX_ZEICHEN;
      if (neu) gruppen.push({ zeilen: [z], zeichen: z.text.length });
      else { g.zeilen.push(z); g.zeichen += z.text.length; }
    });

    let aus = gruppen.map(g => {
      let text = '';
      for (const z of g.zeilen) {
        if (!text) text = z.text;
        else if (/[A-Za-zÄÖÜäöüß]-$/.test(text) && /^[a-zäöüß]/.test(z.text)) text = text.slice(0, -1) + z.text;
        else text += '\n' + z.text;
      }
      return {
        text,
        gebiet: rund({
          x0: Math.min(...g.zeilen.map(z => z.x0)), x1: Math.max(...g.zeilen.map(z => z.x1)),
          y0: Math.min(...g.zeilen.map(z => z.y0)), y1: Math.max(...g.zeilen.map(z => z.y1))
        })
      };
    });

    // Zu viele kleine Absätze (Tabellen, Formulare): die letzten zusammenfassen statt wegzuwerfen
    if (aus.length > MAX_ABSCHNITTE) {
      const rest = aus.splice(MAX_ABSCHNITTE - 1);
      aus.push({
        text: rest.map(r => r.text).join('\n').slice(0, MAX_ZEICHEN),
        gebiet: { x0: Math.min(...rest.map(r => r.gebiet.x0)), y0: Math.min(...rest.map(r => r.gebiet.y0)), x1: Math.max(...rest.map(r => r.gebiet.x1)), y1: Math.max(...rest.map(r => r.gebiet.y1)) }
      });
    }
    return aus;
  }

  /* ── Abbildungen auf einer PDF-Seite ─────────────────────────────────
     Was auf einer PDF-Seite KEIN Text ist, ist eine Abbildung: ein Foto, ein Diagramm, eine Skizze.
     Gefunden wird es ohne das PDF zu zerlegen (Vektorgrafik hat keine „Bildobjekte"): die Seite wird
     gezeichnet, ihr Text (aus der Textebene bekannt) wird übermalt, und was dann noch nicht Papier ist,
     wird zu Flächen zusammengefasst. Rechnen tut dieser Teil ohne Bildschirm: er bekommt ein Raster
     aus Ja/Nein-Zellen und liefert Rechtecke. */

  const MIN_BREITE = 36, MIN_HOEHE = 28;     // kleiner ist ein Zierstrich, eine Trennlinie oder ein Punkt

  /**
   * Fasst belegte Zellen eines Rasters zu Rechtecken zusammen. Zellen, die höchstens `luecke` Zellen
   * auseinanderliegen, gehören zusammen (eine Abbildung mit Lücken bleibt eine).
   *
   * @param {Uint8Array|number[]} belegt  gw*gh Werte, 1 = belegt
   * @param {number} zelle  Seiteneinheiten je Zelle
   * @param {number} luecke  so viele leere Zellen dürfen zwischen zwei belegten liegen
   * @returns {Array<{x0:number,y0:number,x1:number,y1:number}>} in Seiteneinheiten, von oben nach unten
   */
  function flaechen(belegt, gw, gh, zelle, luecke) {
    const n = gw * gh;
    const eltern = new Int32Array(n).fill(-1);
    const wurzel = (i) => { while (eltern[i] !== i) { eltern[i] = eltern[eltern[i]]; i = eltern[i]; } return i; };
    for (let i = 0; i < n; i++) if (belegt[i]) eltern[i] = i;
    const L = Math.max(0, luecke | 0) + 1;       // luecke leere Zellen dazwischen sind erlaubt
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (!belegt[i]) continue;
        // Nur nach rechts und unten schauen: jedes Paar wird einmal verbunden
        for (let dy = 0; dy <= L; dy++) {
          for (let dx = -L; dx <= L; dx++) {
            if (dy === 0 && dx <= 0) continue;
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= gw || ny >= gh) continue;
            const j = ny * gw + nx;
            if (!belegt[j]) continue;
            const a = wurzel(i), b = wurzel(j);
            if (a !== b) eltern[a] = b;
          }
        }
      }
    }
    const kasten = new Map();
    for (let i = 0; i < n; i++) {
      if (!belegt[i]) continue;
      const w = wurzel(i);
      const x = i % gw, y = (i / gw) | 0;
      const k = kasten.get(w);
      if (!k) kasten.set(w, { x0: x, y0: y, x1: x, y1: y });
      else { if (x < k.x0) k.x0 = x; if (x > k.x1) k.x1 = x; if (y < k.y0) k.y0 = y; if (y > k.y1) k.y1 = y; }
    }
    const rechtecke = Array.from(kasten.values())
      .map(k => ({ x0: k.x0 * zelle, y0: k.y0 * zelle, x1: (k.x1 + 1) * zelle, y1: (k.y1 + 1) * zelle }));
    return vereinige(rechtecke)
      .filter(k => (k.x1 - k.x0) >= MIN_BREITE && (k.y1 - k.y0) >= MIN_HOEHE)
      // Eine lange, flache Fläche ist eine Zierlinie (unter einer Überschrift, vor einem Kasten), keine Abbildung
      .filter(k => !((k.y1 - k.y0) < 48 && (k.x1 - k.x0) > 5 * (k.y1 - k.y0)))
      .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  }

  /**
   * Rechtecke, die einander überlappen oder ineinander liegen, werden eins: ein Diagramm in einem Rahmen
   * besteht aus dem Rahmen und dem, was darin steht – zwei Flächen im Raster, aber eine Abbildung.
   * Erst vereinigt, dann nach Grösse gefiltert, damit ein kleines Stück in einem grossen nicht verloren geht.
   */
  function vereinige(liste) {
    const r = liste.map(k => ({ ...k }));
    let geaendert = true;
    while (geaendert) {
      geaendert = false;
      for (let i = 0; i < r.length && !geaendert; i++) {
        for (let j = i + 1; j < r.length; j++) {
          const a = r[i], b = r[j];
          if (Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0)) {
            a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0); a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1);
            r.splice(j, 1);
            geaendert = true;
            break;
          }
        }
      }
    }
    return r;
  }

  const inFlaeche = (g, f) => {
    const w = Math.min(g.x1, f.x1) - Math.max(g.x0, f.x0), h = Math.min(g.y1, f.y1) - Math.max(g.y0, f.y0);
    if (w <= 0 || h <= 0) return 0;
    return (w * h) / Math.max(1, (g.x1 - g.x0) * (g.y1 - g.y0));
  };

  /**
   * Absätze, die zum grössten Teil IN einer Abbildung liegen (Beschriftungen eines Diagramms), gehören
   * zur Abbildung und stehen nicht zusätzlich als Text da.
   */
  function ohneBeschriftungen(abschnitte, abbildungen) {
    return abschnitte.filter(a => !abbildungen.some(f => inFlaeche(a.gebiet, f) > 0.6));
  }

  global.HandschriftPdf = { abschnitteAus, zeilenAus, hatTextebene, flaechen, ohneBeschriftungen, MIN_ZEICHEN, MAX_ABSCHNITTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HandschriftPdf;
})(typeof window !== 'undefined' ? window : globalThis);
