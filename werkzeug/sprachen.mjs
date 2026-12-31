/* Erzeugt de/, en/, it/ und sitemap.xml aus den Seiten ohne Sprache (index.html, community/ …) und js/i18n.js. Nach jeder
   Änderung daran:   node werkzeug/sprachen.mjs
   Mit --pruefen schreibt es nichts und meldet nur, was veraltet ist. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ADRESSE = 'https://inkwells.eu/';
const SPRACHEN = { de: 'de_DE', en: 'en_GB', it: 'it_IT' };
const SEITEN = ['', 'community/', 'datenschutz/', 'dashboard/', 'admin/'];
const GESUCHT = ['', 'community/', 'datenschutz/'];   // die anderen sind hinter einer Anmeldung
const pruefen = process.argv.includes('--pruefen');

const lies = (datei) => readFileSync(join(WURZEL, datei), 'utf8').replaceAll('\r\n', '\n');
const { T, I18N_ATTRIBUTE } = vm.runInNewContext(`${lies('js/i18n.js')}\n;({ T, I18N_ATTRIBUTE })`,
  { window: {}, document: { addEventListener() {} } });

function text(sprache, schluessel) {
  const wert = T[sprache][schluessel];
  if (wert === undefined) throw new Error(`js/i18n.js: ${sprache}.${schluessel} fehlt`);
  return wert.replaceAll('{provider}', 'Google Drive');
}

/* Der Inhalt jedes Elements mit data-i18n, bis zu SEINEM schließenden Tag: darin können gleichnamige stecken. */
function uebersetzeInhalte(html, sprache) {
  const anfang = /<([a-z][a-z0-9]*)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>/g;
  let aus = '', stelle = 0, m;
  while ((m = anfang.exec(html))) {
    const tags = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, 'g');
    tags.lastIndex = anfang.lastIndex;
    let tiefe = 1, tag;
    while (tiefe && (tag = tags.exec(html))) tiefe += tag[1] ? -1 : 1;
    if (!tag) throw new Error(`Kein Ende zu ${m[0]}`);
    aus += html.slice(stelle, anfang.lastIndex) + text(sprache, m[2]);
    stelle = anfang.lastIndex = tag.index;
  }
  return aus + html.slice(stelle);
}

function uebersetzeAttribute(html, sprache) {
  return html.replace(/<[a-z][^>]*\sdata-i18n-[^>]*>/g, (tag) => {
    for (const [angabe, attribute] of Object.entries(I18N_ATTRIBUTE)) {
      const schluessel = tag.match(new RegExp(`\\s${angabe}="([^"]+)"`))?.[1];
      if (!schluessel) continue;
      const wert = text(sprache, schluessel).replaceAll('&', '&amp;').replaceAll('"', '&quot;');
      for (const attribut of attribute) tag = tag.replace(new RegExp(`(\\s${attribut}=")[^"]*`), (_, vorn) => vorn + wert);
    }
    return tag;
  });
}

function seite(pfad, sprache) {
  let html = lies(`${pfad}index.html`).replace(/[ \t]*<!--[\s\S]*?-->\n?/g, '');
  html = uebersetzeAttribute(uebersetzeInhalte(html, sprache), sprache);
  return html
    .replace('<html lang="de">', `<!-- Erzeugt von werkzeug/sprachen.mjs aus ${pfad}index.html, nicht von Hand ändern -->\n<html lang="${sprache}">`)
    .replace('class="lb active"', 'class="lb"')
    .replace(new RegExp(`class="lb"( href="[^"]*" hreflang="${sprache}")`), 'class="lb active"$1')
    .replace(/(<link rel="canonical" href="|<meta property="og:url" content=")https:\/\/inkwells\.eu\/de\//g, `$1${ADRESSE}${sprache}/`)
    .replace('content="de_DE"', `content="${SPRACHEN[sprache]}"`);
}

const dateien = {};
for (const sprache of Object.keys(SPRACHEN)) for (const pfad of SEITEN) dateien[`${sprache}/${pfad}index.html`] = seite(pfad, sprache);
dateien['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(SPRACHEN).flatMap((s) => GESUCHT.map((p) => `  <url><loc>${ADRESSE}${s}/${p}</loc></url>`)).join('\n')}
</urlset>
`;

for (const [datei, inhalt] of Object.entries(dateien)) {
  if (existsSync(join(WURZEL, datei)) && lies(datei) === inhalt) continue;
  if (pruefen) { console.error(`veraltet: ${datei}`); process.exitCode = 1; continue; }
  mkdirSync(dirname(join(WURZEL, datei)), { recursive: true });
  writeFileSync(join(WURZEL, datei), inhalt);
  console.log(`geschrieben: ${datei}`);
}
