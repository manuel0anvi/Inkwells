/* Inkwells without internet, and with threads: the browser gives memory shared between threads only to a page whose
   answers carry two headers, and the website's host sets none. So they are added here, to every answer.

   web/baue.js fills in the list of files and a mark made of their content: one changed file changes this one, and the
   browser loads the new version beside the old. It takes over with the next start (app.js says so): a running app
   starts threads from these files, and they have to be of its own version.

   The very first time only the page itself is fetched here; the large files (GROSS) come while the app starts and are
   kept on the way through. A new version takes over what did not change from the one before. */
'use strict';
const STAND = '6a4ad9419441';
const SPEICHER = 'inkwells-test-b-' + STAND;
/** Each file with a mark of its content */
const DATEIEN = {"app.css":"ee2406933c95","app.js":"2a0d42a01433","bestaetigen/bestaetigen.css":"1de212ccb09b","bestaetigen/bestaetigen.js":"1b893e22e45c","bestaetigen/index.html":"8be153eacce3","feder.js":"38ee29592795","./":"c438219f677c","inkwells.js":"fe700480082e","inkwells_bg.wasm":"c9bd6d780393","pdfium.js":"062187842576","pdfium.wasm":"938641b874d6","protokoll.js":"253fbb05fb2f","schriften/Caveat-var-latin-ext.woff2":"f626b95c1efa","schriften/Caveat-var-latin.woff2":"891951df5e8b","schriften/CormorantGaramond-400-latin-ext.woff2":"cfa9a397d86f","schriften/CormorantGaramond-400-latin.woff2":"d80df8ff5aec","schriften/CormorantGaramond-400i-latin-ext.woff2":"96ec6109d044","schriften/CormorantGaramond-400i-latin.woff2":"e48e58027030","schriften/CormorantGaramond-500-latin-ext.woff2":"cfa9a397d86f","schriften/CormorantGaramond-500-latin.woff2":"d80df8ff5aec","schriften/CrimsonPro-var-latin-ext.woff2":"ac89a08a6e02","schriften/CrimsonPro-var-latin.woff2":"20ce4189b9e4","schriften/CrimsonPro-vari-latin-ext.woff2":"d567f93b8ef2","schriften/CrimsonPro-vari-latin.woff2":"1fac78d86568","schriften/DMMono-400-latin-ext.woff2":"a52e19ebe039","schriften/DMMono-400-latin.woff2":"e1896b13b2b1","schriften/DMMono-OFL.txt":"2bada5ea45c3","schriften/DMMono.ttf":"55b4c98f123d","schriften/Jost-400-latin-ext.woff2":"312ef2b80cef","schriften/Jost-400-latin.woff2":"7726a5cd6f3c","schriften/Jost-500-latin-ext.woff2":"312ef2b80cef","schriften/Jost-500-latin.woff2":"7726a5cd6f3c","schriften/NotoEmoji-OFL.txt":"5b604079234b","schriften/NotoEmoji.ttf":"de6c18832938","schriften/NotoSansSymbols2-OFL.txt":"dee1e0758c6c","schriften/NotoSansSymbols2.ttf":"7d5fb73b7ca6","schriften/ReenieBeanie-400-latin.woff2":"f86de18375e3","schriften/schriften.css":"c087b515bb5c","start/index.html":"4f86d297e032","start/start.css":"265980ee5ef0","start/start.js":"399f5dd9417c","waechter.js":"49092c725aba","web/icon-180.png":"4414869979d4","web/icon-192.png":"2ccf3832bac1","web/icon-512.png":"2504cc9526e5","web/tor.js":"ec86b75e9798","woerter/de.txt.gz":"7f57eef783ea","woerter/en.txt.gz":"01284d152cc7","woerter/it.txt.gz":"81dfadf68055","worker.js":"ece17da68e0e","index.html":"c438219f677c"};
const GROSS = /\.(wasm|ttf|gz)$/, LISTE = 'dateien.json';
const adresse = d => new URL(d, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SPEICHER), alt = [];
    for (const k of await caches.keys()) {
      if (!k.startsWith('inkwells-test-b-') || k === SPEICHER) continue;
      const a = await caches.open(k), l = await a.match(LISTE);
      if (l) alt.push([a, await l.json()]);
    }
    const erstes = !self.registration.active;
    await Promise.all(Object.entries(DATEIEN).map(async ([d, marke]) => {
      for (const [a, l] of alt) {
        const r = l[d] === marke && await a.match(d);
        if (r) return c.put(d, r);
      }
      if (erstes && GROSS.test(d)) return;
      const r = await fetch(d, { cache: 'reload' });
      if (!r.ok) throw new Error(d);
      await c.put(d, r);
    }));
    await c.put(LISTE, new Response(JSON.stringify(DATEIEN)));
  })());
});

self.addEventListener('message', e => { if (e.data === 'weiter') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('inkwells-test-b-') && k !== SPEICHER) await caches.delete(k);
    await self.clients.claim();
  })());
});

const mitKopf = r => {
  const kopf = new Headers(r.headers);
  kopf.set('Cross-Origin-Opener-Policy', 'same-origin');
  kopf.set('Cross-Origin-Embedder-Policy', 'require-corp');
  kopf.set('Cross-Origin-Resource-Policy', 'same-origin');
  // Else Safari may take a file of the old version from its own memory after a change of version
  kopf.set('Cache-Control', 'no-cache');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: kopf });
};

self.addEventListener('fetch', e => {
  const q = e.request, url = new URL(q.url);
  // Only the app itself; sign-in, cloud and sharing go to the net
  if (q.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(SPEICHER);
    // It opens a window for Microsoft and has to hear from it, which those headers forbid
    if (/\/bestaetigen\/$/.test(url.pathname)) return await c.match('bestaetigen/index.html') || fetch(q);
    const da = q.mode === 'navigate'
      ? await c.match(url.pathname.endsWith('/start/') ? 'start/index.html' : './')
      : await c.match(q, { ignoreSearch: true });
    if (da) return mitKopf(da);
    const datei = Object.keys(DATEIEN).find(d => adresse(d) === url.origin + url.pathname);
    if (!datei) return mitKopf(await fetch(q));
    const r = await fetch(url.href, { cache: 'no-cache' });
    if (r.ok) e.waitUntil(c.put(datei, r.clone()));
    return mitKopf(r);
  })());
});
