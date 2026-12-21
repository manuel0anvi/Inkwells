'use strict';

/* ══════════════════════════════════════════════════════════════════════
   SCHÖNE SCHRIFT: DAS GESCHRIEBENE WORT IN SCHÖNER SCHRIFT – ALS STRICHE

   Ist der Schalter an („Aa" neben Rückgängig), werden die Striche nach
   einer kurzen Schreibpause von Windows gelesen (core/schoeneErkenner.js,
   lokal, ohne Netz). Jedes Wort wird dort, wo es stand, in Caveat neu
   geschrieben – als Stiftstriche mit der eigenen Stiftbreite, nicht als
   Text (ordne, weiter unten; core/schriftStriche.js). Das gelesene Wort
   steht am Strich (`wort`) – für die Suche und das Menü der Lesarten.

   >>> Warum nicht mehr Text <<<
   Bis 3. 12. 2026 wurde das Wort ein Textkasten. Gemeldet: es liess sich
   markieren wie getippter Text, und es kam oft kleiner oder grösser und
   dicker oder dünner als geschrieben (eine Schrift wird mit ihrer Grösse
   dicker; die Grösse kam allein aus der Höhe und wurde dann noch auf die
   übliche Grösse der Seite gezogen). Wörter aus dieser Zeit bleiben
   Kästen und behalten ihr Menü.

   >>> Nichts geht verloren <<<
   Das Umschreiben ist EIN Schritt im Verlauf: Strg+Z bringt die Striche,
   wie sie geschrieben waren. Was Windows nicht sicher als Wort liest
   (Zeichnung, Formel, einzelner Buchstabe), bleibt unberührt
   (core/schoeneSchriftRechnung.js).

   >>> Warum nach einer Pause und nicht nach jedem Strich <<<
   Ein Wort besteht aus mehreren Strichen, das i-Tüpfelchen kommt oft
   zuletzt. Nach dem ersten Strich wüsste Windows noch nicht, welches
   Wort es werden soll. Nach etwa 0,8 Sekunden ohne neuen Strich gilt das
   Geschriebene als fertig. Windows teilt es selbst in Wörter.

   Nicht in geteilten Heften: die Striche sind dort schon bei den anderen,
   und ein Umschreiben hier ginge nur auf einer Seite.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const SCHLUESSEL = 'inkwells.schoeneSchrift';
  const PAUSE_MS = 800;

  let an = false;
  let verfuegbar = false;
  const ausstehend = new Map();   // seiten-id → { page, canvas, textDiv, ids:Set, timer }
  let letzte = [];                // für den Prüfstand: wie gut passte jedes Wort zur Tinte

  function lies() { try { return localStorage.getItem(SCHLUESSEL) === '1'; } catch (e) { return false; } }
  function merke(wert) { try { localStorage.setItem(SCHLUESSEL, wert ? '1' : '0'); } catch (e) { /* ohne Speicher gilt es bis zum Schliessen */ } }

  const schnittstelle = () => (window.api && window.api.schoeneSchrift) || null;
  const knopf = () => document.getElementById('btn-schoen');

  function zeigeKnopf() {
    const k = knopf();
    if (!k) return;
    k.style.display = verfuegbar ? '' : 'none';
    k.classList.toggle('active', an);
    k.setAttribute('aria-pressed', an ? 'true' : 'false');
  }

  function geteilt() {
    try { return typeof shareMarkFor === 'function' && !!shareMarkFor(getNb()); } catch (e) { return false; }
  }

  /** Darf hier umgewandelt werden? */
  function darf(page) {
    return an && verfuegbar && !S.readOnly && !geteilt() && !!page;
  }

  /* ══════════════════════════════════════════════════════════════════
     NACH JEDEM STRICH

     Drei Wege führen zum Umwandeln:
       · Das nächste Wort hat begonnen (fertigeWoerter in
         core/schoeneSchriftRechnung.js): das vorige wird sofort Text,
         ohne Pause – gewünscht: „Wort, Abstand, nächstes Wort".
       · Der Stift setzt in einer anderen Zeile an: was in der alten Zeile
         noch wartet, wird sofort Text.
       · Eine Pause (PAUSE_MS): alles, was wartet.
     Umgewandelt wird nacheinander (warteschlange) – jedes Umwandeln liest,
     was schon auf der Seite steht (Grösse, Zeile), und soll das vorige sehen.
     ══════════════════════════════════════════════════════════════════ */
  let warteschlange = Promise.resolve();
  function stelleAn(p) {
    warteschlange = warteschlange.then(() => verarbeite(p)).catch(e => console.warn('[SchoeneSchrift]', e && e.message || e));
    return warteschlange;
  }

  /** Striche, die zu p gehören und noch auf der Seite sind */
  function stricheVon(p) {
    const R = window.SchoeneSchriftRechnung;
    return (S.strokeHistory[p.page.id] || []).filter(s => p.ids.has(s.id) && R.lesbar(s));
  }

  function typischeHoehe(striche) {
    const R = window.SchoeneSchriftRechnung;
    const h = striche.map(s => { const r = R.rahmenVon([s]); return r ? r.y1 - r.y0 : 0; }).filter(x => x > 0).sort((a, b) => a - b);
    return h.length ? Math.max(6, h[h.length >> 1]) : 20;
  }

  /** Setzt der neue Strich in einer anderen Zeile an als das, was wartet? */
  function andereZeile(p, strich) {
    const R = window.SchoeneSchriftRechnung;
    const alt = stricheVon(p);
    if (!alt.length) return false;
    const box = R.rahmenVon(alt), r = R.rahmenVon([strich]);
    if (!box || !r) return false;
    const h = typischeHoehe(alt);
    const mitte = (r.y0 + r.y1) / 2;
    return mitte > box.y1 + 0.5 * h || mitte < box.y0 - 1.5 * h;
  }

  function strichFertig({ page, canvas, textDiv, strich }) {
    if (!darf(page) || !window.SchoeneSchriftRechnung.lesbar(strich) || !strich.id || !canvas) return;
    // Ein i-Punkt auf ein eben geschriebenes Wort, oder ein Tipp darauf (Menü)
    if (schlucke(page, canvas, textDiv, strich)) return;

    let p = ausstehend.get(page.id);
    if (p && andereZeile(p, strich)) {
      clearTimeout(p.timer);
      ausstehend.delete(page.id);
      stelleAn(p);
      p = null;
    }
    if (!p) { p = { page, canvas, textDiv, ids: new Set(), timer: 0, vorher: null, pruefend: false, nochmal: false }; ausstehend.set(page.id, p); }
    p.canvas = canvas; p.textDiv = textDiv;
    p.ids.add(strich.id);
    clearTimeout(p.timer);
    p.timer = setTimeout(() => {
      if (ausstehend.get(page.id) === p) ausstehend.delete(page.id);
      stelleAn(p);
    }, PAUSE_MS);
    pruefeFertige(p);
  }

  /* Liest, was wartet, und wandelt die Wörter um, die fertig sind – die
     anderen warten weiter. Läuft eine Prüfung noch, folgt eine zweite
     gleich danach (nochmal): kein Strich geht verloren. */
  async function pruefeFertige(p) {
    if (p.pruefend) { p.nochmal = true; return; }
    p.pruefend = true;
    try {
      const R = window.SchoeneSchriftRechnung;
      const striche = stricheVon(p);
      if (striche.length < 3) return;
      const antwort = await schnittstelle().erkenne(striche.map(R.flach));
      if (!antwort || !antwort.ok || ausstehend.get(p.page.id) !== p) return;
      const woerter = antwort.woerter.map(w => {
        const eigene = (w.striche || []).map(i => striche[i]).filter(Boolean);
        const r = R.rahmenVon(eigene) || { x0: 0, x1: 0 };
        return { sig: w.text + '|' + eigene.map(s => s.id).sort().join(','), x0: r.x0, x1: r.x1, anzahl: eigene.length,
                 innen: R.innenLuecke(eigene), ids: eigene.map(s => s.id), w, eigene };
      });
      const n = R.fertigeWoerter(woerter, p.vorher, typischeHoehe(striche));
      // Wie oft jedes Wort schon genau so gelesen wurde – fertig erst beim dritten Mal
      const gezaehlt = new Map();
      for (const w of woerter) gezaehlt.set(w.sig, ((p.vorher && p.vorher.get(w.sig)) || 0) + 1);
      p.vorher = gezaehlt;
      if (!n) return;
      const fertig = new Set(woerter.slice(0, n).flatMap(w => w.ids));
      for (const id of fertig) p.ids.delete(id);
      for (const w of woerter.slice(0, n)) p.vorher.delete(w.sig);
      /* Die Lesung aus dem Zusammenhang der Zeile mitgeben: allein gelesen
         liest Windows ein Wort schlechter (aus „Ja," wurde „zu,"). */
      const fertigeStriche = woerter.slice(0, n).flatMap(x => x.eigene);
      const vorab = woerter.slice(0, n).map(x => ({ text: x.w.text, alt: x.w.alt, striche: x.eigene.map(st => fertigeStriche.indexOf(st)) }));
      stelleAn({ page: p.page, canvas: p.canvas, textDiv: p.textDiv, ids: fertig, vorab: { striche: fertigeStriche, woerter: vorab } });
    } catch (e) {
      console.warn('[SchoeneSchrift]', e && e.message || e);
    } finally {
      p.pruefend = false;
      if (p.nochmal) { p.nochmal = false; pruefeFertige(p); }
    }
  }

  /* ── Wie hoch wird ein Wort in der Schrift der Seite wirklich? ───────── */
  const SCHRIFT = "'Caveat', 'Segoe Print', cursive";   // dieselbe wie .j-hand in css/pages.css
  let messflaeche = null;
  function messe(text) {
    if (!messflaeche) messflaeche = document.createElement('canvas').getContext('2d');
    messflaeche.font = '400 100px ' + SCHRIFT;
    messflaeche.textBaseline = 'alphabetic';
    const m = messflaeche.measureText(text);
    return { ueber: m.actualBoundingBoxAscent, unter: m.actualBoundingBoxDescent, links: m.actualBoundingBoxLeft,
             breite: m.actualBoundingBoxLeft + m.actualBoundingBoxRight };
  }

  async function verarbeite(p) {
    const { page, canvas, textDiv } = p;
    const R = window.SchoeneSchriftRechnung;
    if (!darf(page) || !canvas.isConnected) return;
    const liste = (S.strokeHistory[page.id] || []);
    // Schon gelesen (pruefeFertige): dieselben Striche in derselben Reihenfolge wie in der Lesung
    const striche = p.vorab ? p.vorab.striche.filter(s => liste.includes(s)) : liste.filter(s => p.ids.has(s.id) && R.lesbar(s));
    if (!striche.length) return;
    // Gemessen wird in der Handschrift-Schrift – ist sie noch nicht geladen, misst der Browser eine andere
    const laden = (document.fonts?.load) ? document.fonts.load('400 100px Caveat').catch(() => null) : null;
    const antwort = (p.vorab && striche.length === p.vorab.striche.length)
      ? { ok: true, woerter: p.vorab.woerter }
      : await schnittstelle().erkenne(striche.map(R.flach));
    if (laden) await laden;
    if (!antwort || !antwort.ok) return;
    // Während der Erkennung weitergeschrieben, radiert oder die Seite gewechselt?
    if (!darf(page) || !canvas.isConnected) return;
    const noch = new Set((S.strokeHistory[page.id] || []).map(s => s.id));

    /* Ein Wort samt Lage – oder null, wenn es kein Wort ist. Das Verhältnis
       Tinte zu Druck sagt, ob Windows Striche dazugezählt hat, die nicht
       zum Wort gehören. */
    const kenntnis = wissen(page);
    const alsAuftrag = (text, eigene, alt) => {
      if (!eigene.length || eigene.some(s => !noch.has(s.id))) return null;
      const rahmen = R.rahmenVon(eigene);
      if (!rahmen) return null;
      const roh = String(text || '').trim();
      const taugt = (x) => R.annehmbar({ text: x, x0: rahmen.x0, y0: rahmen.y0, x1: rahmen.x1, y1: rahmen.y1, striche: eigene });
      /* Nur wenn schon die erste Lesung ein Wort ist: liest Windows eine
         Formel oder Skizze, findet sich unter den Ersatzlesarten fast immer
         irgendein Wort – das wäre geraten. */
      if (!taugt(roh)) return null;
      // Die Lesarten, die als Wort taugen; gewählt nach Korrekturen und Wortschatz (lokal)
      const kandidaten = [roh, ...(alt || [])].map(x => String(x || '').trim())
        .filter((x, i, a) => x && a.indexOf(x) === i && taugt(x));
      const gewaehlt = R.waehleLesart(kandidaten, kenntnis);
      const wort = { text: taugt(gewaehlt) ? gewaehlt : roh, x0: rahmen.x0, y0: rahmen.y0, x1: rahmen.x1, y1: rahmen.y1, striche: eigene };
      const mass = messe(wort.text);
      const lage = R.setze(mass, rahmen);
      if (!lage) return null;
      return { wort, roh, kandidaten, lage, eigene, farbe: eigene[0].color, mass };
    };
    /* Bei welcher Grösse gemessen wird, zählt: eine hohe Klammer im Wort macht
       es für sich gemessen gross und damit unverdächtig. Geprüft wird deshalb
       mit der Grösse der Zeile. */
    const verhaeltnis = (a, groesse) => (a.wort.x1 - a.wort.x0) / (a.mass.breite * (groesse || a.lage.groesse) / 100);

    const lies = async (st) => {
      const x = await schnittstelle().erkenne(st.map(R.flach));
      return (x?.ok) ? x.woerter : [];
    };

    /* Ein Wort, das zur Tinte passt, gilt. Ein verdächtig breites wird
       untersucht – höchstens zwei Ebenen tief, dann bleibt es, wie es ist:

       1. An der grössten Lücke teilen. Liest Windows eine Hälfte allein
          schon als das GANZE Wort, gehört die andere nicht dazu („2) |
          Falsch,"). Sie wird für sich gelesen und bleibt Handschrift,
          wenn sie kein Wort ist.
       2. Sonst die Striche allein noch einmal lesen: ohne die Nachbarn
          teilt Windows oft anders. Jedes Teil wird wieder geprüft. */
    async function pruefe(a, tiefe, ziel, groesse) {
      if (!R.verdaechtig(verhaeltnis(a, groesse)) || tiefe >= 2) { ziel.push(a); return; }
      const aus = (ws, st) => ws.map(t => alsAuftrag(t.text, (t.striche || []).map(i => st[i]).filter(Boolean), t.alt)).filter(Boolean);

      const spalt = R.groessteLuecke(a.eigene);
      if (spalt) {
        const [l, r] = spalt;
        const rechts = await lies(r), links = await lies(l);
        const gleich = (ws) => ws.length === 1 && ws[0].text.trim() === a.roh;
        if (gleich(rechts) || gleich(links)) {
          for (const b of [...aus(links, l), ...aus(rechts, r)]) await pruefe(b, tiefe + 1, ziel, groesse);
          return;
        }
      }
      const teile = await lies(a.eigene);
      if (teile.length >= 2) {
        for (const b of aus(teile, a.eigene)) await pruefe(b, tiefe + 1, ziel, groesse);
        return;
      }
      ziel.push(a);
    }

    /* Wo ein Wort endet: zusammengeklebte Wörter trennen, auseinandergerissene
       zusammenfügen – an den Lücken dieser Zeile und mit dem Wörterbuch
       (core/schoeneSchriftRechnung.js, verbessereGrenzen). Ohne Wörterbuch
       (lädt noch, andere Sprache) bleibt, wie Windows getrennt hat. */
    let gelesen = antwort.woerter.map(w => ({ text: w.text, alt: w.alt, striche: (w.striche || []).map(i => striche[i]).filter(Boolean) }));
    if (kenntnis.klasse) {
      const W = window.Woerterbuch;
      gelesen = await R.verbessereGrenzen(gelesen, {
        lies: async (st) => (await lies(st)).map(x => ({ text: x.text, alt: x.alt })),
        klasse: kenntnis.klasse,
        rang: (t) => W.rang(t, kenntnis.sprache)
      });
      if (!darf(page) || !canvas.isConnected) return;
    }
    const roh = gelesen.map(w => alsAuftrag(w.text, w.striche, w.alt)).filter(Boolean);
    const zeilenLagen = R.ordneZeilen(roh.map(a => a.lage));
    let auftraege = [];
    for (let i = 0; i < roh.length; i++) await pruefe(roh[i], 0, auftraege, zeilenLagen[i].groesse);
    if (!darf(page) || !canvas.isConnected) return;
    if (!auftraege.length) return;
    R.ordneZeilen(auftraege.map(a => a.lage)).forEach((l, i) => { auftraege[i].lage = l; });
    // Erst jetzt steht die Grösse fest – und damit, wie breit das Wort gedruckt wird
    letzte = auftraege.map(a => ({ text: a.wort.text, verhaeltnis: verhaeltnis(a) }));
    auftraege = auftraege.filter(a => R.breitePasst(a.wort.x1 - a.wort.x0, a.mass.breite * a.lage.groesse / 100));
    if (!auftraege.length) return;
    ordne(page, canvas, auftraege);
  }

  /* ══════════════════════════════════════════════════════════════════
     DAS WORT IN SCHÖNER SCHRIFT – ALS STRICHE

     Das gelesene Wort wird in Caveat geschrieben, aber nicht als Text:
     von jeder Linie der Buchstaben bleibt die Mitte, und die wird zu
     Stiftstrichen (core/schriftStriche.js). Gemeldet am 3. 12. 2026: als
     Text war es markierbar wie Getipptes und kam oft kleiner, grösser,
     dicker oder dünner als geschrieben.

       Dicke   die Stiftbreite, mit der geschrieben wurde (stiftBreite)
       Grösse  geschätzt aus Höhe, Breite und Kern der Tinte zugleich, in
               einer Zeile nur angeglichen, wenn es ohnehin nah liegt
               (core/schoeneSchriftRechnung.js, schaetzeGroesse/setzeZeilen)
       Lage    links, wo die Handschrift begann; die Grundlinie, wo sie lag
               bzw. auf der Linie des Papiers

     Jeder neue Strich trägt das Wort: `wort`, `wortId`, und wie es gesetzt
     ist (`wortPx`, `wortBasis`, `wortLinks`) – damit eine andere Lesart oder
     die Grösse der Zeile das Wort an derselben Stelle neu schreiben kann.

     EIN Schritt im Verlauf: Strg+Z bringt die Handschrift zurück.
     ══════════════════════════════════════════════════════════════════ */

  /* Caveat gezeichnet und zu Strichen gemacht, je Wort einmal. Gemessen
     wird am Skelett, nicht an der gefüllten Schrift: auch von der
     Handschrift kennt die App nur die Mitte des Strichs. */
  const schriftBilder = new Map();
  function schriftBild(text) {
    if (schriftBilder.has(text)) return schriftBilder.get(text);
    const T = window.SchriftStriche, R = window.SchoeneSchriftRechnung;
    const S = T.GROESSE, rand = 4;
    const c = document.createElement('canvas'), g = c.getContext('2d');
    const font = '400 ' + S + 'px ' + SCHRIFT;
    g.font = font;
    const m = g.measureText(text);
    const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 2 * rand;
    const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 2 * rand;
    let bild = null;
    if (w > 2 * rand && h > 2 * rand) {
      c.width = w; c.height = h;
      g.font = font;
      const oy = m.actualBoundingBoxAscent + rand;
      g.fillText(text, m.actualBoundingBoxLeft + rand, oy);
      const d = g.getImageData(0, 0, w, h).data;
      const maske = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 110) maske[i] = 1;
      // Punkte relativ zur Grundlinie (y = 0); der Rand der Maske bleibt leer
      const pfade = T.ausMaske({ maske, w, h }).map(p => p.map(q => ({ x: q.x, y: q.y - oy })));
      const b = pfade.length ? R.band(pfade.map(path => ({ path }))) : null;
      if (b) {
        bild = { bei: S, pfade, links: b.rahmen.x0, fuss: b.unten,
          hoehe: b.rahmen.y1 - b.rahmen.y0, breite: b.rahmen.x1 - b.rahmen.x0, kern: b.hoehe };
      }
    }
    schriftBilder.set(text, bild);
    if (schriftBilder.size > 500) schriftBilder.delete(schriftBilder.keys().next().value);
    return bild;
  }

  /** Das Wort als Striche: links beginnt die Tinte bei `links`, ihr Fuss liegt auf `basis` */
  function schreibeWort(text, { groesse, basis, links }, vorlage, id) {
    const bild = schriftBild(text);
    if (!bild) return [];
    const f = groesse / bild.bei;
    return bild.pfade.map(p => ({
      ...vorlage,
      id: 's' + uid(),
      path: p.map(q => ({ x: Math.round((links + (q.x - bild.links) * f) * 100) / 100, y: Math.round((basis + (q.y - bild.fuss) * f) * 100) / 100 })),
      wort: text, wortId: id, wortPx: groesse, wortBasis: basis, wortLinks: links
    }));
  }

  /** Was ein neuer Strich vom geschriebenen übernimmt: Farbe, Stift, Breite – ohne Weg und Kennung */
  function vorlageVon(striche) {
    const { path, id, wort, wortId, wortPx, wortBasis, wortLinks, ...rest } = striche[0];
    return { ...rest, width: stiftBreite(striche), isHL: false };
  }

  /** Ersetzt in der Liste die Striche mit den Kennungen `weg` durch `neu`, an der Stelle des ersten */
  function ersetze(liste, weg, neu) {
    const bei = liste.findIndex(s => weg.has(s.id));
    const rest = liste.filter(s => !weg.has(s.id));
    const stelle = bei < 0 ? rest.length : liste.slice(0, bei).filter(s => !weg.has(s.id)).length;
    return rest.slice(0, stelle).concat(neu, rest.slice(stelle));
  }

  function ordne(page, canvas, auftraege) {
    const R = window.SchoeneSchriftRechnung;
    if (!window.SchriftStriche) return;
    const neue = [];
    for (const a of auftraege) {
      const bild = schriftBild(a.wort.text);
      const b = R.band(a.eigene);
      if (!bild || !b) continue;
      const r = b.rahmen;
      const schaetzung = R.schaetzeGroesse({ hoehe: r.y1 - r.y0, breite: r.x1 - r.x0, kern: b.hoehe }, bild);
      if (schaetzung > 0) neue.push({ a, schaetzung, basis: b.unten, links: r.x0 });
    }
    if (!neue.length) return;
    const stehende = [...gruppen(page)].filter(([, st]) => st[0].wortPx > 0).map(([id, st]) => ({
      id, striche: st, text: st[0].wort, groesse: st[0].wortPx, basis: st[0].wortBasis, links: st[0].wortLinks,
      schaetzung: woerterInfo.get(id)?.schaetzung
    }));
    const papier = (canvas.closest('.j-page') || canvas.parentElement)?.className?.match(/\bbg-([a-z]+)/);
    const plan = R.setzeZeilen(neue, stehende, R.linienFuer(papier ? papier[1] : ''));

    pushPageHistory(page);
    let liste = (S.strokeHistory[page.id] || []).slice();
    // Was schon in der Zeile steht, bekommt die Grösse, die die Zeile jetzt sicherer kennt
    for (const { i, groesse } of plan.anpassen) {
      const s = stehende[i];
      const neu = schreibeWort(s.text, { groesse, basis: s.basis, links: s.links }, vorlageVon(s.striche), s.id);
      if (neu.length) liste = ersetze(liste, new Set(s.striche.map(x => x.id)), neu);
    }
    neue.forEach(({ a, schaetzung, links }, k) => {
      const id = 'w' + uid();
      const neu = schreibeWort(a.wort.text, { ...plan.neue[k], links }, vorlageVon(a.eigene), id);
      if (!neu.length) return;
      liste = ersetze(liste, new Set(a.eigene.map(s => s.id)), neu);
      // Für das Menü der Lesarten, „Handschrift zurück", den i-Punkt und die Grösse der Zeile – nur in dieser Sitzung
      merkeWortInfo(id, {
        roh: a.roh, kandidaten: a.kandidaten, schaetzung,
        striche: JSON.parse(JSON.stringify(a.eigene)), zeit: Date.now(), seite: page.id
      });
    });
    S.strokeHistory[page.id] = liste;
    page.inkStrokes = JSON.parse(JSON.stringify(liste));
    redrawStrokes(canvas, liste);
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  }

  function massstabVon(canvas) {
    const r = canvas.getBoundingClientRect();
    return canvas.offsetWidth > 0 && r.width > 0 ? r.width / canvas.offsetWidth : 1;
  }

  /** Die Wörter einer Seite, die in schöner Schrift stehen: wortId → Striche */
  function gruppen(page) {
    const g = new Map();
    for (const s of (S.strokeHistory[page.id] || [])) {
      if (!s?.wortId) continue;
      if (!g.has(s.wortId)) g.set(s.wortId, []);
      g.get(s.wortId).push(s);
    }
    return g;
  }

  /* Mit welchem Stift ein Wort geschrieben wurde: die eingestellte Breite.
     Bewusst NICHT die Breite nach Druck – die schwankt von Wort zu Wort,
     und dann stünde derselbe Stift mal dünner, mal dicker da. */
  function stiftBreite(striche) {
    const breiten = striche.map(s => Number(s.width) || 1.2).sort((x, y) => x - y);
    return breiten.length ? breiten[breiten.length >> 1] : 0;
  }

  /* ══════════════════════════════════════════════════════════════════
     RADIEREN

     Ein Wort aus Handschrift ist Text, aber es soll sich anfühlen wie die
     Handschrift, aus der es kam: der Radierer nimmt es weg. Getroffen ist
     es, wenn der Radierer die Buchstaben berührt – gemessen an der Tinte
     des Textes (Range), nicht am Kasten, der eine ganze Zeile hoch ist.
     Gilt nur für diese Wörter; getippter Text bleibt vom Radierer
     unberührt wie bisher.
     ══════════════════════════════════════════════════════════════════ */
  function radiere(page, canvas, a, b, r) {
    const pgEl = canvas && canvas.parentElement;
    const textDiv = pgEl && pgEl.querySelector('.j-text');
    const editor = textDiv && textDiv._seitenEditor;
    if (!editor || typeof editor.entferneHandKaesten !== 'function') return 0;
    if (!textDiv.querySelector('div.j-frei.j-hand')) return 0;
    if (S.readOnly) return 0;
    const pr = canvas.getBoundingClientRect();
    const zoom = canvas.offsetWidth > 0 ? pr.width / canvas.offsetWidth : 1;
    const R = window.SchoeneSchriftRechnung;
    return editor.entferneHandKaesten((dom) => {
      const bereich = document.createRange();
      bereich.selectNodeContents(dom);
      const t = bereich.getBoundingClientRect();
      if (!t.width || !t.height) return false;
      const rechteck = {
        x0: (t.left - pr.left) / zoom, y0: (t.top - pr.top) / zoom,
        x1: (t.right - pr.left) / zoom, y1: (t.bottom - pr.top) / zoom
      };
      return R.radiererTrifft(rechteck, a, b, r);
    });
  }

  /* ══════════════════════════════════════════════════════════════════
     WAS DIE APP ÜBER DEN SCHREIBER WEISS – NUR AUF DIESEM RECHNER

       korrekturen  im Menü gewählte Lesarten: {erkannt: {gewählt: anzahl}}
                    (localStorage – bleibt auf dem Gerät)
       wortschatz   die Wörter, die schon im Heft stehen, getippt oder
                    umgewandelt. Jede Minute höchstens einmal neu gelesen.
     ══════════════════════════════════════════════════════════════════ */
  const KORREKTUREN = 'inkwells.schoeneKorrekturen';
  function korrekturen() {
    try { return JSON.parse(localStorage.getItem(KORREKTUREN) || '{}') || {}; } catch (e) { return {}; }
  }
  function merkeKorrektur(erkannt, gewaehlt) {
    if (!erkannt || !gewaehlt) return;
    const k = korrekturen();
    // Zurück zur ursprünglichen Lesung: was bisher gemerkt war, war falsch
    if (erkannt === gewaehlt) {
      if (k[erkannt]) { delete k[erkannt]; try { localStorage.setItem(KORREKTUREN, JSON.stringify(k)); } catch (e) { /* nichts */ } }
      return;
    }
    k[erkannt] = k[erkannt] || {};
    k[erkannt][gewaehlt] = (k[erkannt][gewaehlt] || 0) + 1;
    // Nicht unbegrenzt wachsen: die ältesten Einträge fallen weg
    const schluessel = Object.keys(k);
    if (schluessel.length > 2000) for (const s of schluessel.slice(0, schluessel.length - 2000)) delete k[s];
    try { localStorage.setItem(KORREKTUREN, JSON.stringify(k)); } catch (e) { /* ohne Speicher wird nichts gelernt */ }
  }

  let schatz = { heft: null, zeit: 0, woerter: new Set(), getippt: new Set() };
  function wissen() {
    const R = window.SchoeneSchriftRechnung;
    const nb = typeof getNb === 'function' ? getNb() : null;
    if (nb && (schatz.heft !== nb.id || Date.now() - schatz.zeit > 60000)) {
      const getippt = new Set();
      const tmp = document.createElement('div');
      for (const pg of (nb.pages || [])) {
        if (!pg || !pg.textContent) continue;
        tmp.innerHTML = String(pg.textContent).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
        for (const w of R.woerterIn(tmp.textContent)) getippt.add(w);
      }
      // Auch was in schöner Schrift als Striche dasteht
      const woerter = new Set(getippt);
      for (const pg of (nb.pages || [])) {
        for (const w of R.woerterIn(R.woerterAusStrichen(pg?.inkStrokes))) woerter.add(w);
      }
      schatz = { heft: nb.id, zeit: Date.now(), woerter, getippt };
    }
    /* Das Wörterbuch der App-Sprache (core/woerterbuch.js). Als bekannt zählt
       dazu nur GETIPPTES aus dem Heft: was Windows früher gelesen hat, kann
       selbst falsch zusammengeklebt sein („Nichtalle") und würde sonst nie
       mehr getrennt. */
    const W = window.Woerterbuch, sprache = appSprache();
    W?.sorge(sprache);
    const klasse = W?.hat(sprache) ? (t) => W.klasse(t, sprache, schatz.getippt) : null;
    return { korrekturen: korrekturen(), wortschatz: schatz.woerter, klasse, sprache };
  }

  const appSprache = () => (typeof getLanguage === 'function' && getLanguage()) || 'de';

  /* ── Was zu jedem umgewandelten Wort bekannt ist (nur diese Sitzung) ──
     Die Lesarten fürs Menü und die Striche für „Handschrift zurück".
     Gefunden wird das Wort über seine Lage und seinen Text – so überlebt es
     Strg+Z und Strg+Y, bei denen der Editor den Kasten neu baut. */
  const woerterInfo = new Map();
  const wortSchluessel = (links, oben, text) => Math.round(links) + ':' + Math.round(oben) + ':' + text;
  function merkeWort({ links, oben, text }, info) {
    woerterInfo.set(wortSchluessel(links, oben, text), info);
    if (woerterInfo.size > 3000) woerterInfo.delete(woerterInfo.keys().next().value);
  }
  function infoZu(kasten) {
    return woerterInfo.get(wortSchluessel(parseFloat(kasten.style.left) || 0, parseFloat(kasten.style.top) || 0, kasten.textContent)) || null;
  }
  // Ein Wort aus Strichen hat eine feste Kennung (wortId) – die überlebt Strg+Z von selbst
  function merkeWortInfo(id, info) {
    woerterInfo.set(id, info);
    if (woerterInfo.size > 3000) woerterInfo.delete(woerterInfo.keys().next().value);
  }

  /** Das Rechteck der Buchstaben eines Kastens in Seiten-Pixeln */
  function tintenRechteck(kasten, canvas) {
    const pr = canvas.getBoundingClientRect();
    const zoom = canvas.offsetWidth > 0 ? pr.width / canvas.offsetWidth : 1;
    const r = document.createRange();
    r.selectNodeContents(kasten);
    const t = r.getBoundingClientRect();
    return { x0: (t.left - pr.left) / zoom, y0: (t.top - pr.top) / zoom, x1: (t.right - pr.left) / zoom, y1: (t.bottom - pr.top) / zoom };
  }

  /* ══════════════════════════════════════════════════════════════════
     EIN PUNKT AUF EINEM UMGEWANDELTEN WORT

     Seit das Wort sofort umgewandelt wird, sobald das nächste beginnt,
     kommt der i-Punkt oft erst danach – und stünde dann als Klecks über
     dem fertigen Wort. Ein kleiner Strich auf oder knapp über einem Wort,
     das vor höchstens SCHLUCKEN_MS umgewandelt wurde, gehört zu ihm und
     verschwindet (das gedruckte Wort hat seinen Punkt schon).

     Ein Tipp (fast ohne Weg) auf ein älteres Wort öffnet das Menü der
     Lesarten. Auch der Tipp hinterlässt keinen Punkt.
     ══════════════════════════════════════════════════════════════════ */
  const SCHLUCKEN_MS = 4000;
  function schlucke(page, canvas, textDiv, strich) {
    const R = window.SchoeneSchriftRechnung;
    const r = R.rahmenVon([strich]);
    if (!r) return false;
    const gross = Math.max(r.x1 - r.x0, r.y1 - r.y0);
    if (gross > 14) return false;
    const mx = (r.x0 + r.x1) / 2, my = (r.y0 + r.y1) / 2;

    /* Ein Wort in schöner Schrift (Striche): ein langsam gesetzter i-Punkt
       verschwindet – die Schrift hat ihren Punkt schon (wortTreffer). Den
       schnellen Tipp fürs Menü fängt canvas/input.js schon vorher ab
       (tippBei). Die i-Punkte der nächsten Zeile liegen unter der
       Grundlinie und bleiben (am Prüfstand verschwanden sie früher). */
    const t = wortTreffer(page, mx, my);
    if (t && t.art === 'punkt' && !gruppen(page).get(t.id)?.some(s => s.id === strich.id)) {
      S.strokeHistory[page.id] = (S.strokeHistory[page.id] || []).filter(s => s !== strich && s.id !== strich.id);
      page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id]));
      redrawStrokes(canvas, S.strokeHistory[page.id]);
      if (typeof popPageHistory === 'function') popPageHistory(page.id);
      return true;
    }

    // Wörter, die noch als Text in einem Kasten stehen (vor dem 3. 12. 2026 umgewandelt)
    if (!textDiv) return false;
    for (const k of textDiv.querySelectorAll('div.j-frei.j-hand')) {
      const t = tintenRechteck(k, canvas);
      const g = parseFloat(k.style.fontSize) || 20;
      if (gross > 0.4 * g) continue;
      const drauf = mx >= t.x0 - 0.15 * g && mx <= t.x1 + 0.15 * g && my >= t.y0 - 0.5 * g && my <= t.y1;
      if (!drauf) continue;
      const info = infoZu(k);
      const frisch = info && Date.now() - info.zeit < SCHLUCKEN_MS;
      const tipp = gross <= 4;
      if (!frisch && !tipp) continue;
      // Der Strich kommt weg, und mit ihm der Sicherungspunkt, den sein Aufsetzen angelegt hat
      S.strokeHistory[page.id] = (S.strokeHistory[page.id] || []).filter(s => s !== strich && s.id !== strich.id);
      page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id]));
      redrawStrokes(canvas, S.strokeHistory[page.id]);
      if (typeof popPageHistory === 'function') popPageHistory(page.id);
      if (!frisch) zeigeMenue(k);
      return true;
    }
    return false;
  }

  /* ══════════════════════════════════════════════════════════════════
     DAS MENÜ DER LESARTEN

     Antippen mit dem Stift oder Rechtsklick auf ein umgewandeltes Wort:
     die anderen Lesarten von Windows, „Handschrift zurück" und „Selbst
     schreiben". Eine gewählte Lesart wird gemerkt (merkeKorrektur) – beim
     nächsten Mal liest die App das Wort gleich so.
     ══════════════════════════════════════════════════════════════════ */
  let menue = null;
  function schliesseMenue() { if (menue) { menue.remove(); menue = null; } }

  function seiteZu(kasten) {
    const pgEl = kasten.closest('[data-pgid]');
    const canvas = pgEl && pgEl.querySelector('.j-canvas:not(.live-canvas)');
    const info = pgEl && typeof getPage === 'function' ? getPage(pgEl.getAttribute('data-pgid')) : null;
    return { page: info && info.page, canvas, textDiv: kasten.closest('.j-text') };
  }

  function zeigeMenue(kasten) {
    schliesseMenue();
    const { page, canvas, textDiv } = seiteZu(kasten);
    if (!page || !canvas || !textDiv || !textDiv._seitenEditor || S.readOnly) return;
    const info = infoZu(kasten);
    const jetzt = kasten.textContent;
    const m = document.createElement('div');
    m.className = 'ctx-menu schoen-menue';
    m.setAttribute('role', 'menu');
    const eintrag = (text, handler, art) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctx-item' + (art ? ' ' + art : '');
      b.textContent = text;
      b.addEventListener('click', () => { schliesseMenue(); handler(); });
      m.appendChild(b);
      return b;
    };
    const lesarten = info ? info.kandidaten.filter(k => k !== jetzt) : [];
    for (const l of lesarten) {
      const b = eintrag(l, () => waehle(kasten, l), 'schoen-lesart');
      b.dataset.lesart = l;
    }
    if (!lesarten.length) {
      const leer = document.createElement('div');
      leer.className = 'schoen-leer';
      leer.textContent = 'Keine anderen Lesarten';
      m.appendChild(leer);
    }
    const trenner = document.createElement('div');
    trenner.className = 'schoen-trenner';
    m.appendChild(trenner);
    eintrag('Selbst schreiben …', () => selbstSchreiben(kasten));
    if (info?.striche?.length) eintrag('Handschrift zurück', () => handschriftZurueck(kasten), 'schoen-zurueck');

    document.body.appendChild(m);
    const r = kasten.getBoundingClientRect();
    const b = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - b.width - 8)) + 'px';
    m.style.top = (r.bottom + 6 + b.height > window.innerHeight ? Math.max(8, r.top - b.height - 6) : r.bottom + 6) + 'px';
    menue = m;
  }

  /** Eine andere Lesart: ein Schritt im Verlauf, und gemerkt fürs nächste Mal */
  function waehle(kasten, lesart) {
    const { page, textDiv } = seiteZu(kasten);
    if (!page || !textDiv || !textDiv._seitenEditor) return;
    const info = infoZu(kasten);
    const vorher = kasten.textContent;
    pushPageHistory(page);
    if (!textDiv._seitenEditor.setzeHandText(kasten, lesart)) { popPageHistory(page.id); return; }
    merkeKorrektur(info ? info.roh : vorher, lesart);
    if (info) merkeWort({ links: parseFloat(kasten.style.left) || 0, oben: parseFloat(kasten.style.top) || 0, text: lesart }, info);
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  }

  /** Das Wort ist Text: die Schreibmarke ans Ende, und der Zeiger übernimmt */
  function selbstSchreiben(kasten) {
    const { textDiv } = seiteZu(kasten);
    if (!textDiv || !textDiv._seitenEditor) return;
    if (typeof switchMode === 'function' && S.mode !== 'cursor') switchMode('cursor');
    const bereich = document.createRange();
    bereich.selectNodeContents(kasten);
    const t = bereich.getBoundingClientRect();
    textDiv._seitenEditor.setzeMarkeAn(t.right - 1, (t.top + t.bottom) / 2);
    textDiv._seitenEditor.fokus();
  }

  /** Das Wort weg, die Striche wieder da – ein Schritt im Verlauf */
  function handschriftZurueck(kasten) {
    const { page, canvas, textDiv } = seiteZu(kasten);
    const info = infoZu(kasten);
    if (!page || !canvas || !textDiv || !textDiv._seitenEditor || !info) return;
    pushPageHistory(page);
    textDiv._seitenEditor.entferneHandKaesten(k => k === kasten);
    const da = new Set((S.strokeHistory[page.id] || []).map(s => s.id));
    const zurueck = JSON.parse(JSON.stringify(info.striche)).filter(s => !da.has(s.id));
    S.strokeHistory[page.id] = (S.strokeHistory[page.id] || []).concat(zurueck);
    page.inkStrokes = JSON.parse(JSON.stringify(S.strokeHistory[page.id]));
    redrawStrokes(canvas, S.strokeHistory[page.id]);
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  }

  /* ══════════════════════════════════════════════════════════════════
     DAS MENÜ EINES WORTES IN SCHÖNER SCHRIFT (Striche)

     Zeigt, was gelesen wurde, und die anderen Lesarten. Eine gewählte
     Lesart schreibt das Wort an derselben Stelle in derselben Grösse neu
     und wird fürs nächste Mal gemerkt. „Handschrift zurück" bringt die
     Striche, wie sie geschrieben waren.
     ══════════════════════════════════════════════════════════════════ */
  function wortRechteckAufSchirm(canvas, st) {
    const R = window.SchoeneSchriftRechnung;
    const w = R.rahmenVon(st);
    const pr = canvas.getBoundingClientRect();
    const z = massstabVon(canvas);
    return { left: pr.left + w.x0 * z, top: pr.top + w.y0 * z, right: pr.left + w.x1 * z, bottom: pr.top + w.y1 * z };
  }

  function zeigeWortMenue(page, canvas, id) {
    schliesseMenue();
    const st = gruppen(page).get(id);
    if (!st || !st.length || S.readOnly) return;
    const info = woerterInfo.get(id);
    const jetzt = st[0].wort || '';
    const m = document.createElement('div');
    m.className = 'ctx-menu schoen-menue';
    m.setAttribute('role', 'menu');
    const eintrag = (text, handler, art) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctx-item' + (art ? ' ' + art : '');
      b.textContent = text;
      b.addEventListener('click', () => { schliesseMenue(); handler(); });
      m.appendChild(b);
      return b;
    };
    const kopf = document.createElement('div');
    kopf.className = 'schoen-leer schoen-gelesen';
    kopf.textContent = 'Gelesen: „' + jetzt + '"';
    m.appendChild(kopf);
    const lesarten = info ? info.kandidaten.filter(k => k !== jetzt) : [];
    for (const l of lesarten) {
      const b = eintrag(l, () => waehleFuerStriche(page, canvas, id, l), 'schoen-lesart');
      b.dataset.lesart = l;
    }
    const trenner = document.createElement('div');
    trenner.className = 'schoen-trenner';
    m.appendChild(trenner);
    if (info?.striche?.length) eintrag('Handschrift zurück', () => stricheZurueck(page, canvas, id), 'schoen-zurueck');

    document.body.appendChild(m);
    if (typeof obenauf === 'function') obenauf(m);
    const r = wortRechteckAufSchirm(canvas, st);
    const b = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - b.width - 8)) + 'px';
    m.style.top = (r.bottom + 6 + b.height > window.innerHeight ? Math.max(8, r.top - b.height - 6) : r.bottom + 6) + 'px';
    menue = m;
  }

  function setzeStriche(page, canvas, liste) {
    S.strokeHistory[page.id] = liste;
    page.inkStrokes = JSON.parse(JSON.stringify(liste));
    redrawStrokes(canvas, liste);
    if (window.markCurrentNotebookDirty) window.markCurrentNotebookDirty();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  }

  function waehleFuerStriche(page, canvas, id, lesart) {
    const info = woerterInfo.get(id);
    const st = gruppen(page).get(id);
    if (!st?.length) return;
    const s0 = st[0];
    const neu = schreibeWort(lesart, { groesse: s0.wortPx, basis: s0.wortBasis, links: s0.wortLinks }, vorlageVon(st), id);
    if (!neu.length) return;
    pushPageHistory(page);
    setzeStriche(page, canvas, ersetze(S.strokeHistory[page.id] || [], new Set(st.map(s => s.id)), neu));
    merkeKorrektur(info ? info.roh : s0.wort, lesart);
  }

  function stricheZurueck(page, canvas, id) {
    const info = woerterInfo.get(id);
    if (!info?.striche?.length) return;
    pushPageHistory(page);
    const ohne = (S.strokeHistory[page.id] || []).filter(s => s.wortId !== id);
    const da = new Set(ohne.map(s => s.id));
    setzeStriche(page, canvas, ohne.concat(JSON.parse(JSON.stringify(info.striche)).filter(s => !da.has(s.id))));
  }

  /** Welches Wort in schöner Schrift liegt unter diesem Bildschirmpunkt? */
  function wortUnter(clientX, clientY, ziel) {
    const s = seiteUnter(clientX, clientY, ziel);
    const t = s && wortTreffer(s.page, s.x, s.y);
    return t && t.art === 'menue' ? { page: s.page, canvas: s.canvas, id: t.id } : null;
  }

  /** Seite und Seitenpunkt unter einem Bildschirmpunkt */
  function seiteUnter(clientX, clientY, ziel) {
    const pgEl = ziel?.closest ? ziel.closest('[data-pgid]') : null;
    const canvas = pgEl?.querySelector('.j-canvas:not(.live-canvas)');
    const page = pgEl && typeof getPage === 'function' ? getPage(pgEl.getAttribute('data-pgid'))?.page : null;
    if (!canvas || !page) return null;
    const pr = canvas.getBoundingClientRect();
    const z = massstabVon(canvas);
    return { page, canvas, x: (clientX - pr.left) / z, y: (clientY - pr.top) / z };
  }

  /* ══════════════════════════════════════════════════════════════════
     TIPP ODER I-PUNKT?

     Ein Tipp auf ein Wort in schöner Schrift öffnet das Menü. Gemeldet:
     oft kam es nicht, man musste mehrmals tippen und zeichnete dabei
     Punkte. Drei Gründe:
       · Ein leichter Tipp hat mit Druck 0 aufgesetzt – dann entsteht
         absichtlich kein Strich (canvas/input.js, stiftOhneDruck), und
         ohne Strich kam die Frage hier nie an.
       · Bis 4 s nach dem Umschreiben galt JEDER kleine Strich auf dem Wort
         als i-Punkt und wurde stumm geschluckt.
       · Der Tipp durfte nur 4 Punkte wandern und musste über der
         Grundlinie liegen; und es ging nur, solange „Aa" an war.
     Jetzt fragt canvas/input.js beim Abheben selbst (tippBei): kurz und
     fast ohne Weg ist ein Tipp, ob mit oder ohne Druck, ob „Aa" an ist oder
     nicht. Ein i-Punkt ist nur, was ein frisch geschriebenes Wort an genau
     der Stelle auch hat: nahe einem seiner eigenen Punkte (ein kurzer
     Strich der Schrift) und über der Grundlinie.
     ══════════════════════════════════════════════════════════════════ */
  function wortTreffer(page, x, y) {
    const R = window.SchoeneSchriftRechnung;
    for (const [id, st] of gruppen(page)) {
      const w = R.rahmenVon(st);
      if (!w) continue;
      const g = st[0].wortPx || (w.y1 - w.y0);
      const info = woerterInfo.get(id);
      if (info && Date.now() - info.zeit < SCHLUCKEN_MS) {
        const basis = Number.isFinite(st[0].wortBasis) ? st[0].wortBasis : w.y1;
        const punktNah = st.some(s => {
          const r = R.rahmenVon([s]);
          if (!r || Math.max(r.x1 - r.x0, r.y1 - r.y0) > 0.15 * g) return false;
          return Math.abs((r.x0 + r.x1) / 2 - x) <= 0.4 * g && y < basis - 0.25 * g && y >= r.y0 - 0.6 * g;
        });
        if (punktNah) return { id, art: 'punkt' };
      }
      const rand = Math.max(3, 0.08 * g);
      if (x >= w.x0 - rand && x <= w.x1 + rand && y >= w.y0 - rand && y <= w.y1 + rand) return { id, art: 'menue' };
    }
    return null;
  }

  /**
   * Ein Tipp mit dem Stift (canvas/input.js, beim Abheben). Trifft er ein
   * Wort in schöner Schrift, öffnet sich das Menü – oder es war dessen
   * i-Punkt. Gibt true zurück, wenn der Tipp hier verbraucht wurde: dann
   * kommt der Punkt, den er gezeichnet hat, wieder weg.
   */
  function tippBei(clientX, clientY, ziel) {
    if (S.readOnly || geteilt()) return false;
    const s = seiteUnter(clientX, clientY, ziel);
    const t = s && wortTreffer(s.page, s.x, s.y);
    if (!t) return false;
    if (t.art === 'menue') zeigeWortMenue(s.page, s.canvas, t.id);
    return true;
  }

  // Rechtsklick auf ein Wort in schöner Schrift (Kasten oder Striche) – in jedem Werkzeug
  document.addEventListener('contextmenu', (e) => {
    if (S.readOnly) return;
    const k = e.target?.closest ? e.target.closest('.j-text div.j-frei.j-hand') : null;
    if (k) {
      e.preventDefault();
      e.stopPropagation();
      zeigeMenue(k);
      return;
    }
    // Nach einer Schlinge mit der rechten Taste (canvas/input.js) und über getipptem Text gilt das eigene Menü
    if (e.defaultPrevented || e.target?.closest?.('.j-frei, table')) return;
    const w = wortUnter(e.clientX, e.clientY, e.target);
    if (!w) return;
    e.preventDefault();
    e.stopPropagation();
    zeigeWortMenue(w.page, w.canvas, w.id);
  }, true);
  document.addEventListener('pointerdown', (e) => { if (menue && !menue.contains(e.target)) schliesseMenue(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') schliesseMenue(); });

  function schalte(neu) {
    an = !!neu;
    merke(an);
    // Die neue Fassung (ui/schoeneTinte.js) schliesst diese aus – zum Vergleichen immer nur eine
    if (an && window.SchoeneTinte && window.SchoeneTinte.ist()) window.SchoeneTinte.schalte(false);
    if (!an) { for (const p of ausstehend.values()) clearTimeout(p.timer); ausstehend.clear(); }
    zeigeKnopf();
  }

  async function start() {
    an = lies();
    // Das Wörterbuch der App-Sprache schon jetzt laden (4 MB), nicht erst beim ersten Wort
    if (an) setTimeout(() => window.Woerterbuch?.sorge(appSprache()), 3000);
    const k = knopf();
    if (k) k.addEventListener('click', () => schalte(!an));
    try {
      const s = schnittstelle() && await schnittstelle().status();
      verfuegbar = !!(s?.verfuegbar);
    } catch (e) { verfuegbar = false; }
    zeigeKnopf();
  }

  window.SchoeneSchrift = { strichFertig, schalte, ist: () => an, verarbeite, radiere, letzte: () => letzte,
    zeigeMenue, schliesseMenue, waehle, handschriftZurueck, infoZu, korrekturen, warte: () => warteschlange,
    zeigeWortMenue, waehleFuerStriche, stricheZurueck, tippBei, wortInfo: (id) => woerterInfo.get(id) || null };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
