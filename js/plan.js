/* Posting-Plan im Adminbereich. Lesen und schreiben dürfen nur das Adminkonto und das Konto für Claude
   (istPlaner in firestore.rules). Dateien liegen in Stücken in Firestore, weil ein Dokument höchstens 1 MB fasst
   und die Seite selbst öffentlich ist. Dasselbe Format schreibt werkzeug/plan.py im Branch werbung. */

import {
  getApp, getAuth, getFirestore, onAuthStateChanged,
  collection, doc, addDoc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp, Bytes
} from '../lib/firebase/kern.js';

const auth = getAuth(getApp());
const db = getFirestore(getApp());
const STUECK = 900_000;
const TYPEN = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };
const KANAELE = { instagram: 'Instagram', tiktok: 'TikTok' };

const feld = (id) => document.getElementById(id);
const tab = document.querySelector('.admin-tab[data-panel="plan"]');
const dialog = feld('plan-dialog');
const formular = feld('plan-form');

let beitraege = null;
let medien = new Map();
let offen = null;             // aufgeklappte Karten; null heißt: die nächste von selbst
let bearbeitet = null;
let gewaehlt = [];
let cover = '';
const geladen = new Map();

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function knopf(klasse, text, tun) {
  const b = el('button', klasse, text);
  b.type = 'button';
  b.addEventListener('click', tun);
  return b;
}

function melde(text = '', art = '') {
  feld('plan-status').textContent = text;
  feld('plan-status').className = 'admin-status ' + art;
}

const versuche = (tun) => Promise.resolve().then(tun).catch((err) => melde(describeAdminError(err), 'err'));

/* ── Dateien ── */

async function ladeDatei(m, fortschritt) {
  if (geladen.has(m.id)) return geladen.get(m.id);
  const stuecke = new Array(m.teile);
  let naechstes = 0, fertig = 0;
  await Promise.all(Array.from({ length: Math.min(4, m.teile) }, async () => {
    while (naechstes < m.teile) {
      const nr = naechstes++;
      const stueck = await getDoc(doc(db, 'plan_medien', m.id, 'teile', String(nr)));
      if (!stueck.exists()) throw new Error(t('plan_datei_kaputt'));
      stuecke[nr] = stueck.data().daten.toUint8Array();
      fortschritt(stuecke[nr].length, ++fertig);
    }
  }));
  // Ohne richtigen Typ bietet das iPhone „In Fotos sichern“ nicht an, und Android zeigt die Datei nicht in der Galerie
  const datei = new File(stuecke, m.name, { type: /^(image|video)\//.test(m.typ) ? m.typ : TYPEN[m.name.split('.').pop().toLowerCase()] ?? m.typ });
  geladen.set(m.id, datei);
  return datei;
}

async function vorschaubild(datei) {
  const url = URL.createObjectURL(datei);
  try {
    let quelle, breite, hoehe;
    if (datei.type.startsWith('video/')) {
      quelle = el('video');
      Object.assign(quelle, { muted: true, playsInline: true, preload: 'auto', src: url });
      await new Promise((ja, nein) => { quelle.onloadeddata = ja; quelle.onerror = nein; setTimeout(nein, 8000); });
      await new Promise((ja) => { quelle.onseeked = ja; quelle.currentTime = Math.min(1, quelle.duration / 2); });
      [breite, hoehe] = [quelle.videoWidth, quelle.videoHeight];
    } else {
      quelle = await createImageBitmap(datei);
      [breite, hoehe] = [quelle.width, quelle.height];
    }
    const bild = el('canvas');
    bild.width = 240;
    bild.height = Math.round(240 * hoehe / breite);
    bild.getContext('2d').drawImage(quelle, 0, 0, bild.width, bild.height);
    return bild.toDataURL('image/jpeg', 0.75);
  } catch {
    return '';
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function ladeHoch(datei, fortschritt) {
  const ziel = doc(collection(db, 'plan_medien'));
  const teile = Math.ceil(datei.size / STUECK);
  for (let nr = 0; nr < teile; nr++) {
    const stueck = new Uint8Array(await datei.slice(nr * STUECK, (nr + 1) * STUECK).arrayBuffer());
    await setDoc(doc(ziel, 'teile', String(nr)), { daten: Bytes.fromUint8Array(stueck) });
    fortschritt((nr + 1) / teile);
  }
  // Der Kopf zuletzt: Was abbricht, taucht so nirgends halb auf
  await setDoc(ziel, {
    name: datei.name, typ: datei.type || 'application/octet-stream', groesse: datei.size, teile,
    vorschau: await vorschaubild(datei), erstellt: serverTimestamp()
  });
  return ziel.id;
}

async function loescheDatei(m) {
  for (let nr = 0; nr < m.teile; nr++) await deleteDoc(doc(db, 'plan_medien', m.id, 'teile', String(nr)));
  await deleteDoc(doc(db, 'plan_medien', m.id));
}

function speichere(dateien) {
  for (const datei of dateien) {
    const link = el('a');
    link.href = URL.createObjectURL(datei);
    link.download = datei.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
}

const mb = (bytes) => (bytes / 1e6).toLocaleString(lang, { maximumFractionDigits: 1 }) + ' MB';

/* In die Galerie: Android zeigt dort alles, was heruntergeladen ist. iPhone und iPad legen Heruntergeladenes in „Dateien“;
   in die Fotos kommt eine Website nur über das Teilen-Menü. Das geht nur direkt auf ein Antippen auf, und das ist nach
   dem Laden schon zu lange her: deshalb dort zwei Schritte. Android bekommt nach dem Laden zwei Knöpfe, Galerie und Teilen. */
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const android = /Android/.test(navigator.userAgent);

function dateiKnopf(liste, wort, klasse, vorschau) {
  const summe = liste.reduce((s, m) => s + m.groesse, 0);
  let dateien = null;
  const kannTeilen = () => !!navigator.canShare?.({ files: dateien });
  const teilbar = () => apple && kannTeilen();
  const teile = () => navigator.share({ files: dateien }).catch((err) => { if (err.name !== 'AbortError') throw err; });

  const zeigeFertig = () => {
    b.textContent = `${wort}: ${t(teilbar() ? 'plan_sichern' : android ? 'plan_in_galerie' : 'plan_nochmal')}`;
    if (android && kannTeilen()) b.after(knopf('btn-m', `${wort}: ${t('plan_teilen')}`, () => versuche(teile)));
    vorschau?.(dateien);
  };
  const ruhe = `${wort} ${t('plan_laden')} (${mb(summe)})`;
  const b = knopf(klasse, ruhe, () => versuche(async () => {
    if (dateien && teilbar()) {
      melde(t('plan_galerie'));
      return teile();
    }
    if (dateien) return speichere(dateien);
    b.disabled = true;
    try {
      let da = 0;
      const neu = [];
      for (const m of liste) {
        neu.push(await ladeDatei(m, (n) => { da += n; b.textContent = `${Math.round(100 * da / summe)} %`; }));
      }
      dateien = neu;
      zeigeFertig();
      if (teilbar()) melde(t('plan_galerie'));
      else if (!android) speichere(dateien);
    } catch (err) {
      b.textContent = ruhe;
      throw err;
    } finally {
      b.disabled = false;
    }
  }));
  if (liste.every((m) => geladen.has(m.id))) {
    dateien = liste.map((m) => geladen.get(m.id));
    queueMicrotask(zeigeFertig);
  }
  return b;
}

/* ── Liste ── */

const erledigt = (p) => p.kanaele.length > 0 && p.kanaele.every((k) => p.gepostet?.[k]);
const wann = (p) => `${p.datum} ${p.zeit}`;
const dateienVon = (p) => p.medien.map((id) => medien.get(id)).filter(Boolean);

function datumText(p) {
  const tag = new Date(`${p.datum}T${p.zeit || '00:00'}`);
  if (Number.isNaN(tag.getTime())) return wann(p);
  return tag.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' }) + (p.zeit ? `, ${p.zeit}` : '');
}

function vorschauBild(m) {
  // Nur eingebettete Bilder, nie eine fremde Adresse aus der Datenbank
  if (!m?.vorschau?.startsWith('data:image/')) return el('span', 'plan-bild');
  const bild = el('img', 'plan-bild');
  bild.src = m.vorschau;
  bild.alt = '';
  return bild;
}

function karte(p) {
  const k = el('details', 'plan-karte');
  k.open = offen.has(p.id);
  k.addEventListener('toggle', () => k.open ? offen.add(p.id) : offen.delete(p.id));

  const kopf = el('summary');
  const worte = el('span', 'plan-worte');
  worte.append(el('span', 'plan-wann', datumText(p)), el('span', 'plan-titel', p.titel));
  const marken = el('span', 'n-marken');
  marken.append(el('span', 'marke wie', t('plan_art_' + p.art)));
  for (const kanal of p.kanaele) marken.append(el('span', 'marke wen', (p.gepostet?.[kanal] ? '✓ ' : '') + KANAELE[kanal]));
  if (p.wer) marken.append(el('span', 'marke wen', p.wer));
  if (!erledigt(p) && new Date(`${p.datum}T${p.zeit || '23:59'}`) < new Date()) marken.append(el('span', 'marke plan-spaet', t('plan_ueberfaellig')));
  worte.append(marken);
  kopf.append(vorschauBild(medien.get(p.cover) ?? dateienVon(p)[0]), worte);

  const inhalt = el('div', 'plan-inhalt');
  if (p.notiz) inhalt.append(el('p', 'plan-notiz', p.notiz));

  const dateien = dateienVon(p);
  const titelbild = medien.get(p.cover);
  if (dateien.length) {
    const schau = el('div', 'plan-schau');
    const zeige = (fertig) => {
      schau.replaceChildren(...fertig.map((datei) => {
        const e = el(datei.type.startsWith('video/') ? 'video' : 'img');
        if (e.tagName === 'VIDEO') Object.assign(e, { controls: true, playsInline: true });
        e.src = URL.createObjectURL(datei);
        return e;
      }));
    };
    if (dateien.length > 1) schau.append(...dateien.map(vorschauBild));
    const knoepfe = el('div', 'plan-knoepfe');
    knoepfe.append(dateiKnopf(dateien, t('plan_art_' + p.art), 'btn-p', zeige));
    if (titelbild) knoepfe.append(dateiKnopf([titelbild], t('plan_cover'), 'btn-m'));
    inhalt.append(knoepfe, schau);
  } else if (titelbild) {
    inhalt.append(dateiKnopf([titelbild], t('plan_cover'), 'btn-m'));
  }

  if (p.text) {
    const kopieren = knopf('btn-m', t('plan_kopieren'), () => versuche(async () => {
      await navigator.clipboard.writeText(p.text);
      kopieren.textContent = t('plan_kopiert');
      setTimeout(() => { kopieren.textContent = t('plan_kopieren'); }, 1800);
    }));
    inhalt.append(el('p', 'plan-text', p.text), kopieren);
  }

  const haken = el('div', 'plan-haken');
  for (const kanal of p.kanaele) {
    const zeile = el('label', 'admin-check');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = !!p.gepostet?.[kanal];
    box.addEventListener('change', () => versuche(() => updateDoc(doc(db, 'plan_posts', p.id), { ['gepostet.' + kanal]: box.checked })));
    zeile.append(box, el('span', '', t('plan_gepostet').replace('{k}', KANAELE[kanal])));
    haken.append(zeile);
  }

  const termin = el('form', 'plan-termin');
  termin.hidden = true;
  const [tag, uhr, ok] = [el('input'), el('input'), el('button', 'btn-p', t('plan_verschieben'))];
  Object.assign(tag, { type: 'date', required: true, value: p.datum });
  Object.assign(uhr, { type: 'time', value: p.zeit });
  termin.append(tag, uhr, ok);
  termin.addEventListener('submit', (event) => {
    event.preventDefault();
    versuche(() => updateDoc(doc(db, 'plan_posts', p.id), { datum: tag.value, zeit: uhr.value, geaendert: serverTimestamp() }));
  });
  const taten = el('div', 'plan-knoepfe');
  taten.append(
    knopf('btn-m', t('plan_verschieben'), () => { termin.hidden = !termin.hidden; }),
    knopf('btn-m', t('plan_bearbeiten'), () => oeffne(p)),
    knopf('btn-m gefahr', t('plan_loeschen'), () => versuche(() => loesche(p))));
  inhalt.append(haken, taten, termin);

  k.append(kopf, inhalt);
  return k;
}

function zeichne() {
  if (!beitraege) return;
  const sortiert = beitraege.toSorted((a, b) => wann(a).localeCompare(wann(b)));
  const kommt = sortiert.filter((p) => !erledigt(p));
  const fertig = sortiert.filter(erledigt).reverse();
  offen ??= new Set(kommt.slice(0, 1).map((p) => p.id));

  feld('plan-liste').replaceChildren(...kommt.length ? kommt.map(karte) : [el('p', 'admin-hint', t('plan_leer'))]);
  feld('plan-fertig').replaceChildren(...fertig.map(karte));
  feld('plan-fertig-block').hidden = !fertig.length;
  feld('plan-namen').replaceChildren(...[...new Set(beitraege.map((p) => p.wer).filter(Boolean))].map((n) => new Option(n)));
}

/* ── Bearbeiten ── */

function zeichneGewaehlt() {
  const bilder = [...medien.values()].filter((m) => m.typ.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name));
  feld('plan-cover').replaceChildren(new Option(t('plan_kein_cover'), ''), ...bilder.map((m) => new Option(m.name, m.id)));
  feld('plan-cover').value = cover;
  feld('plan-dateien').replaceChildren(...gewaehlt.map((id) => {
    const zeile = el('div', 'plan-datei');
    const m = medien.get(id);
    zeile.append(vorschauBild(m), el('span', '', m?.name ?? '…'),
      knopf('btn-m', t('plan_entfernen'), () => { gewaehlt = gewaehlt.filter((x) => x !== id); zeichneGewaehlt(); }));
    return zeile;
  }));
  const frei = [...medien.values()].filter((m) => !gewaehlt.includes(m.id)).sort((a, b) => a.name.localeCompare(b.name));
  feld('plan-vorhandene').replaceChildren(new Option(t('plan_vorhandene'), ''), ...frei.map((m) => new Option(m.name, m.id)));
}

function oeffne(p) {
  bearbeitet = p;
  gewaehlt = [...p?.medien ?? []];
  cover = p?.cover ?? '';
  formular.reset();
  const f = formular.elements;
  f.datum.value = p?.datum ?? new Date().toLocaleDateString('sv');
  f.zeit.value = p?.zeit ?? '18:30';
  for (const name of ['titel', 'text', 'notiz', 'wer']) f[name].value = p?.[name] ?? '';
  f.art.value = p?.art ?? 'video';
  for (const kanal in KANAELE) f[kanal].checked = p ? p.kanaele.includes(kanal) : true;
  feld('plan-dialog-titel').textContent = t(p ? 'plan_bearbeiten' : 'plan_neu');
  feld('plan-dialog-status').textContent = '';
  zeichneGewaehlt();
  dialog.showModal();
}

async function imDialog(tun) {
  const knoepfe = dialog.querySelectorAll('button, input, select, textarea');
  knoepfe.forEach((b) => { b.disabled = true; });
  try {
    await tun();
  } catch (err) {
    feld('plan-dialog-status').textContent = describeAdminError(err);
  } finally {
    knoepfe.forEach((b) => { b.disabled = false; });
  }
}

formular.addEventListener('submit', (event) => {
  event.preventDefault();
  const f = formular.elements;
  const daten = {
    datum: f.datum.value, zeit: f.zeit.value, titel: f.titel.value.trim(), art: f.art.value,
    text: f.text.value.trim(), notiz: f.notiz.value.trim(), wer: f.wer.value.trim(),
    kanaele: Object.keys(KANAELE).filter((k) => f[k].checked), medien: gewaehlt, cover, geaendert: serverTimestamp()
  };
  imDialog(async () => {
    if (bearbeitet) {
      await updateDoc(doc(db, 'plan_posts', bearbeitet.id), daten);
    } else {
      const neu = await addDoc(collection(db, 'plan_posts'), { ...daten, gepostet: {} });
      offen?.add(neu.id);
      zeichne();
    }
    dialog.close();
  });
});

function nimmDateien(eingabe, nimm) {
  eingabe.addEventListener('change', () => {
    const dateien = [...eingabe.files];
    imDialog(async () => {
      for (const datei of dateien) {
        nimm(await ladeHoch(datei, (anteil) => {
          feld('plan-dialog-status').textContent = `${datei.name}: ${Math.round(anteil * 100)} %`;
        }));
        zeichneGewaehlt();
      }
      feld('plan-dialog-status').textContent = '';
      eingabe.value = '';
    });
  });
}
nimmDateien(feld('plan-hochladen'), (id) => gewaehlt.push(id));
nimmDateien(feld('plan-cover-hochladen'), (id) => { cover = id; });

feld('plan-cover').addEventListener('change', (event) => { cover = event.target.value; });

feld('plan-vorhandene').addEventListener('change', (event) => {
  if (event.target.value) gewaehlt.push(event.target.value);
  zeichneGewaehlt();
});

async function loesche(p) {
  if (!await askConfirm({ title: t('plan_loeschen_titel'), body: t('plan_loeschen_text'), confirm: t('plan_loeschen'), danger: true })) return;
  const seine = [...dateienVon(p), medien.get(p.cover)].filter(Boolean);
  const gebraucht = new Set(beitraege.filter((b) => b.id !== p.id).flatMap((b) => [...b.medien, b.cover]));
  await deleteDoc(doc(db, 'plan_posts', p.id));
  for (const m of new Set(seine)) if (!gebraucht.has(m.id)) await loescheDatei(m);
}

feld('plan-neu').addEventListener('click', () => oeffne(null));
feld('plan-abbrechen').addEventListener('click', () => dialog.close());

/* ── Start ── */

let laeuft = false;
function starte() {
  if (laeuft) return;
  laeuft = true;
  const fehler = (err) => { laeuft = false; melde(describeAdminError(err), 'err'); };
  onSnapshot(collection(db, 'plan_medien'), (s) => {
    medien = new Map(s.docs.map((d) => [d.id, { ...d.data(), id: d.id }]));
    zeichne();
    if (dialog.open) zeichneGewaehlt();
  }, fehler);
  onSnapshot(collection(db, 'plan_posts'), (s) => {
    beitraege = s.docs.map((d) => ({ kanaele: [], medien: [], ...d.data(), id: d.id }));
    zeichne();
  }, fehler);
}

tab.addEventListener('click', starte);
for (const t of document.querySelectorAll('.admin-tab')) {
  t.addEventListener('click', () => history.replaceState(null, '', t === tab ? '#plan' : location.pathname));
}
addLangChangeListener(zeichne);

// inkwells.eu/admin/#plan öffnet gleich den Plan, etwa vom Startbildschirm des Handys
const stopp = onAuthStateChanged(auth, (konto) => {
  stopp();
  if (konto && location.hash === '#plan') tab.click();
});
