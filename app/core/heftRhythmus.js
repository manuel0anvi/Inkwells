'use strict';

/* ══════════════════════════════════════════════════════════════════════
   WELCHES HEFT UM DIESE ZEIT?

   Links auf der Startseite steht groß ein Heft (ui/homeGrid.js,
   zeigeWeiterschreiben). Wer montags um acht immer Mathe aufschlägt,
   soll montags um acht Mathe dort finden – auch wenn am Sonntagabend
   zuletzt das Tagebuch offen war.

   >>> Nur auf diesem Gerät <<<
   Die Besuche stehen in den Einstellungen (core/settings.js →
   inkwells-settings.json im Datenordner). Die Datei geht weder in die
   Cloud noch in eine Freigabe, und ins Heft selbst kommt nichts. Wann
   jemand an welchem Heft sitzt, geht niemanden sonst etwas an.

   >>> Ausnahmen ohne eigene Regel <<<
   Ein einzelner Samstag mit Mathe bleibt ein einzelner Besuch gegen
   viele wiederkehrende, und ein Vorschlag braucht mindestens zwei
   verschiedene Tage. Ändert sich der Rhythmus dauerhaft (neuer
   Stundenplan, Ferien), verliert das Alte mit der Halbwertszeit an
   Gewicht: nach etwa zwei Wochen gilt das Neue.

   >>> Lieber kein Vorschlag als ein falscher <<<
   Solange zu wenig gelernt ist – die erste Woche, oder ein Zeitfenster,
   in dem bisher nie etwas offen war – gibt schlageHeftVor null zurück,
   und vorn steht wie früher das zuletzt geöffnete Heft.
   ══════════════════════════════════════════════════════════════════════ */

const HEFT_BESUCHE_KEY = 'heftBesuche';      // [[nbId, beginnMs, dauerSek], …]
const HEFT_BESUCH_MIN_SEK = 30;               // darunter nur hineingeschaut
const HEFT_BESUCH_MAX_SEK = 3 * 3600;         // ein offen vergessenes Fenster zählt nicht mehr
const HEFT_BESUCHE_MAX = 1500;
const HEFT_BESUCHE_TAGE = 120;

const RHYTHMUS_HALBWERT_TAGE = 14;
const RHYTHMUS_UHR_BREITE_MIN = 60;           // Breite der Glocke um die damalige Zeit
const RHYTHMUS_MIN_TAGE = 7;                  // so lange wird nur gelernt
const RHYTHMUS_MIN_BESUCHE = 20;
const RHYTHMUS_MIN_PUNKTE = 1.0;              // etwa zwei passende Wochen
const RHYTHMUS_VORSPRUNG = 1.5;               // so klar muss das beste vorn liegen
const RHYTHMUS_MIN_TAGE_JE_HEFT = 2;          // ein einzelner Tag ist eine Ausnahme

const TAG_MS = 864e5;

/* Der offene Besuch steht nur im Speicher: erst sein Ende macht ihn zu
   einem Eintrag. Stürzt die App ab, fehlt er – das kostet nichts. */
let _offenerBesuch = null;      // { nbId, beginn }
let _pausiertesHeft = null;     // Fenster verborgen, Heft noch offen
let _besucheTimer = null;

function heftVorneVorschlag() {
  return typeof Settings !== 'undefined' && Settings.get('heftVorne') !== 'zuletzt';
}

function heftBesuche() {
  const alle = typeof Settings !== 'undefined' ? Settings.get(HEFT_BESUCHE_KEY) : null;
  return Array.isArray(alle) ? alle : [];
}

/** Ein Heft ist aufgeschlagen. Ein noch offener Besuch eines anderen endet damit. */
function beginneHeftBesuch(nbId, jetzt = Date.now()) {
  _pausiertesHeft = null;
  if (!nbId) return;
  if (_offenerBesuch && _offenerBesuch.nbId === String(nbId)) return;
  beendeHeftBesuch(jetzt);
  // Wer „zuletzt geöffnet“ gewählt hat, wird auch nicht beobachtet
  if (!heftVorneVorschlag()) return;
  _offenerBesuch = { nbId: String(nbId), beginn: jetzt };
}

/** Das Heft ist zu (Startseite, anderes Heft, Beenden). */
function beendeHeftBesuch(jetzt = Date.now()) {
  _pausiertesHeft = null;
  const b = _offenerBesuch;
  _offenerBesuch = null;
  if (!b) return;
  const dauer = Math.round((jetzt - b.beginn) / 1000);
  if (!(dauer >= HEFT_BESUCH_MIN_SEK)) return;

  const alle = heftBesuche().slice();
  alle.push([b.nbId, b.beginn, Math.min(dauer, HEFT_BESUCH_MAX_SEK)]);
  const grenze = jetzt - HEFT_BESUCHE_TAGE * TAG_MS;
  const behalten = alle.filter(e => Array.isArray(e) && e[1] >= grenze).slice(-HEFT_BESUCHE_MAX);
  Settings.stash(HEFT_BESUCHE_KEY, behalten);

  // Verzögert wie die Merkstelle (core/settings.js): beim Blättern
  // zwischen Heften muss nicht jedes Mal die Datei angefasst werden
  clearTimeout(_besucheTimer);
  _besucheTimer = setTimeout(() => { _besucheTimer = null; Settings.save(); }, 2000);
}

/** Vor dem Beenden: offenen Besuch abschließen und sofort schreiben. */
function flushHeftBesuche() {
  beendeHeftBesuch();
  if (!_besucheTimer) return Promise.resolve();
  clearTimeout(_besucheTimer);
  _besucheTimer = null;
  return Settings.save();
}

/** „Gelerntes löschen“ in den Einstellungen. */
async function vergissHeftBesuche() {
  _offenerBesuch = null;
  _pausiertesHeft = null;
  clearTimeout(_besucheTimer);
  _besucheTimer = null;
  await Settings.set(HEFT_BESUCHE_KEY, []);
}

/** Für den Hinweis in den Einstellungen. */
function heftRhythmusStand(jetzt = Date.now()) {
  const alle = heftBesuche();
  const aeltester = alle.reduce((m, e) => Math.min(m, e[1]), Infinity);
  const tage = Number.isFinite(aeltester) ? Math.floor((jetzt - aeltester) / TAG_MS) : 0;
  return {
    besuche: alle.length,
    tage,
    bereit: tage >= RHYTHMUS_MIN_TAGE && alle.length >= RHYTHMUS_MIN_BESUCHE
  };
}

/* Wie gut passt ein früherer Besuch zu jetzt? Gemessen in Ortszeit:
   „montags um acht“ meint die Uhr an der Wand. */
function _rhythmusGewicht(besuch, jetzt) {
  const [, beginnMs, dauerSek] = besuch;
  const beginn = new Date(beginnMs);

  const tagJ = jetzt.getDay(), tagB = beginn.getDay();
  const wochenende = d => d === 0 || d === 6;
  const gleicherTag = tagJ === tagB;
  const tagGewicht = gleicherTag ? 1 : (wochenende(tagJ) === wochenende(tagB) ? 0.3 : 0.1);

  // Abstand zur damaligen Spanne; liegt jetzt darin, ist er null
  const minJ = jetzt.getHours() * 60 + jetzt.getMinutes();
  const von = beginn.getHours() * 60 + beginn.getMinutes();
  const bis = von + dauerSek / 60;
  let abstand;
  if (minJ >= von && minJ <= bis) abstand = 0;
  else if (minJ + 1440 <= bis) abstand = 0;                 // über Mitternacht hinaus
  else abstand = Math.min(Math.abs(minJ - von), Math.abs(minJ - bis), Math.abs(minJ + 1440 - bis));
  const uhrGewicht = Math.exp(-(abstand * abstand) / (2 * RHYTHMUS_UHR_BREITE_MIN ** 2));

  const alterTage = Math.max(0, (jetzt.getTime() - beginnMs) / TAG_MS);
  const altersGewicht = Math.pow(0.5, alterTage / RHYTHMUS_HALBWERT_TAGE);

  const dauerGewicht = Math.max(0.25, Math.min(1, dauerSek / 60 / 20));

  return {
    punkte: tagGewicht * uhrGewicht * altersGewicht * dauerGewicht,
    // Zählt als „derselbe Termin“ für die Frage, an wie vielen Tagen
    passtGenau: gleicherTag && abstand <= 90
  };
}

/**
 * Das Heft, das um diese Zeit meist offen ist – oder null, wenn das
 * Gelernte dafür nicht reicht. Vorgeschlagen werden nur Hefte aus
 * `hefte`: ein gelöschtes kommt nie nach vorn.
 * @param {{id: string}[]} hefte
 * @param {Date} [jetzt]
 * @returns {string|null}
 */
function schlageHeftVor(hefte, jetzt = new Date()) {
  if (!heftRhythmusStand(jetzt.getTime()).bereit) return null;
  const vorhanden = new Set((hefte || []).map(h => String(h.id)));

  const punkte = new Map(), tage = new Map();
  for (const besuch of heftBesuche()) {
    const id = String(besuch[0]);
    if (!vorhanden.has(id) || besuch[1] > jetzt.getTime()) continue;
    const g = _rhythmusGewicht(besuch, jetzt);
    punkte.set(id, (punkte.get(id) || 0) + g.punkte);
    if (g.passtGenau) {
      if (!tage.has(id)) tage.set(id, new Set());
      tage.get(id).add(new Date(besuch[1]).toDateString());
    }
  }

  const rang = [...punkte].sort((a, b) => b[1] - a[1]);
  if (!rang.length) return null;
  const [bestes, p1] = rang[0];
  const p2 = rang[1] ? rang[1][1] : 0;
  if (p1 < RHYTHMUS_MIN_PUNKTE) return null;
  if (p1 < p2 * RHYTHMUS_VORSPRUNG) return null;
  if ((tage.get(bestes)?.size || 0) < RHYTHMUS_MIN_TAGE_JE_HEFT) return null;
  return bestes;
}

/* Läuft die App verborgen weiter (minimiert, anderer Desktop), zählt die
   Zeit nicht als Arbeit am Heft. Beim Zurückkommen beginnt ein neuer
   Besuch desselben Hefts. */
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      const offen = _offenerBesuch && _offenerBesuch.nbId;
      beendeHeftBesuch();
      _pausiertesHeft = offen || null;
    } else if (_pausiertesHeft) {
      beginneHeftBesuch(_pausiertesHeft);
    }
  });
}
