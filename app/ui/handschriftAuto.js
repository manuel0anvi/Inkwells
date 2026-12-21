'use strict';

/* ══════════════════════════════════════════════════════════════════════
   ALLES AUTOMATISCH UMWANDELN – FÜR AUSGEWÄHLTE HEFTE

   Für Hefte, die der Nutzer ausdrücklich gewählt hat (Einstellungen →
   Handschrift → „Automatisch umwandeln"), liest die App ALLE Seiten von
   selbst – Handschrift, PDF-Seiten, eingefügte Bilder, auch Scans und Fotos –,
   sobald sie eine Weile nicht mehr geändert wurden. Das Ergebnis ist die
   übersetzte Fassung des Hefts (ui/handschriftBlatt.js): alles, was im Original
   steht, nur ordentlicher, mit der Handschrift als Text.

   >>> Das ist die eine Stelle, an der etwas OHNE Klick hinausgeht <<<
   Darum ist hier alles eng gefasst:
     · Nur wenn die Funktion eingeschaltet und zugestimmt ist (wie überall),
       und nur für gewählte, EIGENE Hefte – nie für geteilte.
     · Auch ALTE Seiten werden nachgeholt, aber nicht auf einmal: höchstens
       eine Seite je Durchlauf, und TAGES_MAX ANFRAGEN am Tag. Ein Heft mit
       hundert Seiten braucht dafür ein bis zwei Tage – das ist gewollt.
     · Was keinen Text, kein Bild und keine Handschrift trägt, wird übersprungen;
       eine PDF-Seite, die nur gedruckten Text hat, wird LOKAL gelesen und
       zählt nicht (es geht nichts hinaus).
     · Erst, wenn eine Seite UNVERÄNDERT bleibt: sie muss mehrere
       Durchläufe lang gleich aussehen. Wer gerade schreibt, wird nicht bei
       jedem Strich gelesen. Die Seite, auf der man gerade steht, wartet
       deutlich länger.
     · Höchstens EINE Seite je Durchlauf und TAGES_MAX Anfragen am Tag – die
       Gratis-Kontingente sind klein (bei Gemini einige hundert am Tag, je
       Modell), und ein Fehler hier soll nicht ungebremst Anfragen verbrennen.
       Gezählt werden ANFRAGEN, nicht Seiten: eine Seite kostet Lesen und
       Abgleich, mit eingefügten Bildern drei. Bis 14. 11. 2026 zählte hier
       jede Seite einmal – das Kontingent war so doppelt so schnell leer, wie
       die Zahl sagte.
     · Bei jedem Fehler Pause. Ein falscher Schlüssel oder leeres Guthaben
       pausiert lange und meldet sich EINMAL.
     · Nur online, und nicht, solange das Fenster eine Seite von Hand liest.

   Gelesen wird über HandschriftSeite.lese – derselbe Weg wie im Menü, und
   main.js prüft Einschalten und Zustimmung bei jeder Anfrage selbst.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  const TICK_MS = 45000;            // so oft wird nachgesehen
  const STABIL = 3;                 // so viele Durchläufe unverändert, bevor eine Seite gelesen wird
  const STABIL_AKTIV = 8;           // dasselbe für die Seite, auf der man gerade steht (~6 Minuten)
  const MIN_STRICHE = 12;           // weniger ist ein Gekritzel oder eine Notiz, keine Seite
  const TAGES_MAX = 250;            // Anfragen je Tag (etwa 120 Seiten); lokal gelesene PDF-Seiten fragen nichts und zählen nicht
  const PAUSE_MS = 10 * 60 * 1000;  // nach einem Fehler
  const PAUSE_LANG_MS = 60 * 60 * 1000;   // nach falschem Schlüssel oder leerem Guthaben

  const gesehen = new Map();        // Seiten-Kennung → { fp, n, leer }
  let _laeuft = false;
  let _pauseBis = 0;
  let _gemeldet = false;            // eine Fehlermeldung je Sitzung genügt
  let _fertigGemeldet = false;      // und eine „fertig"-Meldung: bei einem ganzen Heft wären es sonst hundert

  const aktiv = () => Settings.get('handschriftAktiv') === true && !!Settings.get('handschriftZustimmung');
  const gewaehlt = () => {
    const m = Settings.get('handschriftAutoHefte');
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  };
  const heute = (jetzt) => new Date(jetzt).toLocaleDateString('sv-SE');          // JJJJ-MM-TT, Ortszeit
  const fehlerText = (art) => (typeof window.hsFehlerText === 'function' ? window.hsFehlerText(art) : String(art || ''));

  function tagesZahl(jetzt) {
    const z = Settings.get('handschriftAutoTag');
    return z && z.tag === heute(jetzt) ? (Number(z.n) || 0) : 0;
  }
  /** @param {number} [anfragen]  wie oft beim Anbieter gefragt wurde; fehlt die Zahl, zählt es einmal */
  async function zaehleHoch(jetzt, anfragen) {
    const n = Number.isInteger(anfragen) && anfragen >= 0 ? anfragen : 1;
    if (!n) return;
    await Settings.update({ handschriftAutoTag: { tag: heute(jetzt), n: tagesZahl(jetzt) + n } });
  }

  function tinte(strokes) {
    let n = 0;
    for (const s of strokes) if (s && !s.isHL && !s.isEraser && Array.isArray(s.path) && s.path.length) n++;
    return n;
  }

  /** Ein eingefügtes Bild, das gross genug ist, um Text zu tragen. */
  const hatBilder = (page) => ((page && page.objects) || []).some(o => o && o.kind === 'image' && o.src && o.w >= 40 && o.h >= 20);
  const istPdfSeite = (page) => !!(window.PdfSeiten && PdfSeiten.hat(page)) || !!(page?.bgImg);

  /**
   * Ein Durchlauf: findet höchstens EINE reife Seite und liest sie.
   * @returns {Promise<{art:string, seite?:string}>}
   *   art: aus | keine | offline | pause | tagesgrenze | laeuft | nichts | gelesen | fehler
   */
  async function tick(jetzt = Date.now()) {
    if (_laeuft) return { art: 'laeuft' };
    if (!aktiv()) return { art: 'aus' };
    // Unter „Iris" in den Einstellungen abgeschaltet: dann auch nicht von selbst
    if (Settings.get('irisHandschriftAus') === true) return { art: 'aus' };
    const gew = gewaehlt();
    if (!Object.keys(gew).length) return { art: 'keine' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { art: 'offline' };
    if (jetzt < _pauseBis) return { art: 'pause' };
    if (tagesZahl(jetzt) >= TAGES_MAX) return { art: 'tagesgrenze' };
    const s = window.api && window.api.handschrift;
    const seite = window.HandschriftSeite;
    if (!s || !seite) return { art: 'aus' };

    _laeuft = true;
    try {
      const staende = await s.textStaende().catch(() => ({}));
      const lebend = new Set();
      for (const nb of ownNotebooks()) {
        const ab = Date.parse(gew[nb.id]);
        if (!Number.isFinite(ab)) continue;
        for (const page of nb.pages || []) {
          lebend.add(page.id);
          const strokes = S.strokeHistory[page.id] || page.inkStrokes || [];
          // Handschrift, ein Bild oder eine PDF-Seite: dann gibt es etwas zu übersetzen
          if (tinte(strokes) < MIN_STRICHE && !hatBilder(page) && !istPdfSeite(page)) { gesehen.delete(page.id); continue; }

          const gespeichert = staende[nb.id] && staende[nb.id][page.id];
          const stand = gespeichert && gespeichert.stand;
          /* Hat der Nutzer einen Abschnitt verbessert, ist der Text SEIN Werk: ein erneutes
             Lesen würde die Korrektur überschreiben. Solche Seiten fasst nichts mehr an;
             neu lesen geht nur von Hand, mit Rückfrage (ui/handschriftSeite.js). */
          if (gespeichert?.korrigiert) { gesehen.delete(page.id); continue; }
          const fp = seite.fingerabdruck(strokes, page);
          if (fp === stand) { gesehen.delete(page.id); continue; }   // schon aktuell

          const g = gesehen.get(page.id);
          if (!g || g.fp !== fp) { gesehen.set(page.id, { fp, n: 1, leer: false }); continue; }
          g.n++;
          if (g.leer) continue;                                 // schon versucht: nichts zu lesen, bis sich etwas ändert
          const steht = S.activeNbId === nb.id && S.activePgId === page.id;
          if (g.n < (steht ? STABIL_AKTIV : STABIL)) continue;

          // Reif: lesen. Mehr als eine Seite je Durchlauf gibt es nicht.
          /* mitScan: ausdrücklich gewünscht ist hier, dass auch Bilder und gescannte Seiten gelesen werden –
             wer das Heft angekreuzt hat, hat zugestimmt, dass Seitenbilder an den Anbieter gehen. */
          const r = await seite.lese(nb, page, { mitScan: true });
          if (r.ok) {
            gesehen.delete(page.id);
            // Gedruckter Text aus einem PDF wurde lokal gelesen: kein Aufruf, also auch nichts zu zählen
            if (!(r.eintrag && r.eintrag.modell === 'PDF-Textebene')) await zaehleHoch(jetzt, r.anfragen);
            if (!_fertigGemeldet) { _fertigGemeldet = true; toast(t('hsAutoFertig')); }
            return { art: 'gelesen', seite: page.id };
          }
          if (r.art === 'beschaeftigt') return { art: 'laeuft' };
          if (r.art === 'leer') { g.leer = true; return { art: 'nichts' }; }
          if (r.art === 'nicht-erlaubt') return { art: 'aus' };

          // Ein Fehler des Anbieters: Pause, und bei Schlüssel oder Guthaben genau einmal Bescheid sagen
          // Auch eine gescheiterte Anfrage hat gefragt – mindestens einmal, auch wenn die Zahl fehlt
          await zaehleHoch(jetzt, Math.max(1, Number(r.anfragen) || 0));
          const lang =r.art === 'schluessel' || r.art === 'guthaben';
          _pauseBis = jetzt + (lang ? PAUSE_LANG_MS : PAUSE_MS);
          if (lang && !_gemeldet) { _gemeldet = true; toast(t('hsAutoFehler').replace('{grund}', fehlerText(r.art)), true); }
          return { art: 'fehler', seite: page.id, grund: r.art };
        }
      }
      for (const id of [...gesehen.keys()]) if (!lebend.has(id)) gesehen.delete(id);   // gelöschte Seiten vergessen
      return { art: 'nichts' };
    } finally {
      _laeuft = false;
    }
  }

  // Nach einer Weile anfangen: beim Start hat die App Wichtigeres zu tun
  setTimeout(() => { setInterval(() => { tick().catch(() => {}); }, TICK_MS); }, 60000);

  window.HandschriftAuto = { tick, TAGES_MAX, STABIL, STABIL_AKTIV, MIN_STRICHE };
})();
