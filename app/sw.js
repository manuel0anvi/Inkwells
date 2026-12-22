/* Inkwells without internet, and with threads: the browser gives memory shared between threads only to a page whose
   answers carry two headers, and the website's host sets none. So they are added here, to every answer.

   web/baue.js fills in the list of files and a mark made of their content: one changed file changes this one, and the
   browser loads the new version beside the old. It takes over with the next start (app.js says so): a running app
   starts threads from these files, and they have to be of its own version. */
'use strict';
const STAND = 'cb004d9c5e62';
const SPEICHER = 'inkwells-app-' + STAND;
const DATEIEN = ["./","app.css","app.js","bestaetigen/bestaetigen.css","bestaetigen/bestaetigen.js","bestaetigen/index.html","index.html","inkwells.js","inkwells_bg.wasm","pdfium.js","pdfium.wasm","schriften/Caveat-var-latin-ext.woff2","schriften/Caveat-var-latin.woff2","schriften/CormorantGaramond-400-latin-ext.woff2","schriften/CormorantGaramond-400-latin.woff2","schriften/CormorantGaramond-400i-latin-ext.woff2","schriften/CormorantGaramond-400i-latin.woff2","schriften/CormorantGaramond-500-latin-ext.woff2","schriften/CormorantGaramond-500-latin.woff2","schriften/CrimsonPro-var-latin-ext.woff2","schriften/CrimsonPro-var-latin.woff2","schriften/CrimsonPro-vari-latin-ext.woff2","schriften/CrimsonPro-vari-latin.woff2","schriften/DMMono-400-latin-ext.woff2","schriften/DMMono-400-latin.woff2","schriften/DMMono-OFL.txt","schriften/DMMono.ttf","schriften/Jost-400-latin-ext.woff2","schriften/Jost-400-latin.woff2","schriften/Jost-500-latin-ext.woff2","schriften/Jost-500-latin.woff2","schriften/NotoEmoji-OFL.txt","schriften/NotoEmoji.ttf","schriften/NotoSansSymbols2-OFL.txt","schriften/NotoSansSymbols2.ttf","schriften/ReenieBeanie-400-latin.woff2","schriften/schriften.css","start/index.html","start/start.css","start/start.js","web/icon-180.png","web/icon-192.png","web/icon-512.png","web/manifest.webmanifest","web/tor.js","worker.js"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SPEICHER).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))));
});

self.addEventListener('message', e => { if (e.data === 'weiter') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('inkwells-app-') && k !== SPEICHER) await caches.delete(k);
    await self.clients.claim();
  })());
});

const mitKopf = r => {
  const kopf = new Headers(r.headers);
  kopf.set('Cross-Origin-Opener-Policy', 'same-origin');
  kopf.set('Cross-Origin-Embedder-Policy', 'require-corp');
  kopf.set('Cross-Origin-Resource-Policy', 'same-origin');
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
    return mitKopf(da || await fetch(q));
  })());
});
