/* One thread of the app (web/std/src/thread.rs). It never comes back from its function: between two jobs it sleeps in
   Rust, so nothing after that call runs and no event arrives.

   app.js puts this file behind inkwells.js (and pdfium.js for the one thread that reads PDFs) and starts both as one
   text: what a worker loads by itself, Safari fetches past the service worker, so without internet it had nothing. */
globalThis.inkwellsMoreWorkers = n => postMessage({ mehr: n });
// What Rust asks the page for (src/web.rs) as far as a thread may ask it too; the rest belongs to the page alone
globalThis.inkwellsOffset = sekunden => -new Date(sekunden * 1000).getTimezoneOffset() * 60;
globalThis.inkwellsOpen = url => { postMessage({ oeffne: url }); return true; };
globalThis.inkwellsOnline = () => navigator.onLine;
globalThis.inkwellsStream = (id, url) => postMessage({ strom: [id, url] });
globalThis.inkwellsRenew = (ab, url) => postMessage({ erneuern: [ab, url] });
globalThis.inkwellsCopy = text => postMessage({ kopiere: text });

onmessage = async ({ data }) => {
  Protokoll.verbinde(data.protokoll.sab, data.protokoll.n);
  globalThis.inkwellsLanguage = () => data.sprache;
  globalThis.inkwellsDark = () => data.dunkel;
  globalThis.inkwellsHeap = () => data.speicher.buffer.byteLength;
  try {
    const exports = await wasm_bindgen({ module_or_path: data.modul, memory: data.speicher, thread_stack_size: 2097152 });
    if (data.pdf) {
      const pdfium = await globalThis.inkwellsPdfium(data.pdfium);
      if (!wasm_bindgen.initialize_pdfium_render(pdfium, { ...wasm_bindgen, ...exports }, false)) console.error('pdfium passt nicht');
      wasm_bindgen.inkwells_worker_pdf();
    } else {
      wasm_bindgen.inkwells_worker();
    }
  } catch (e) {
    postMessage({ fehler: String(e && e.stack || e) });
  }
};
