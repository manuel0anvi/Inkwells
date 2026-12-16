/* ══════════════════════════════════════════════════════════════════════
   DIE WAHL, DIE HINÜBERFLIESST

   >>> Gewünscht: „beim Wechseln zwischen eigenen und geteilten Heften,
   zwischen Abschnitten, Kategorien, Verwaltungs-Reitern und Sprachen soll
   die Animation wie bei Apples Liquid Glass sein – das Aussehen nicht“ <<<

   Die Bewegung der Schalter von Apple: die gewählte Pille fliesst zum
   neuen Knopf. Ihre vordere Kante eilt voraus, die hintere zieht nach –
   so dehnt sie sich wie ein Tropfen und wird dabei etwas flacher –, dann
   schiesst sie eine Spur übers Ziel und federt zurück. Eine halbe Sekunde.
   Aussehen wie vorher, eine erhabene Pille (css/glas.css).

   Die Seiten selbst wissen davon nichts: sie setzen wie bisher .active
   bzw. .aktiv, und dieses Skript folgt der Klasse. Darum genügt es, eine
   Gruppe unten in GRUPPEN einzutragen. Aussehen in css/glas.css.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  // Behälter, Knopf, Klasse der Wahl
  const GRUPPEN = [
    ['.dash-tabs', '.dash-tab', 'active'],
    ['.viewer-abschnitte', '.abschnitt-knopf', 'aktiv'],
    ['.forum-filter-bar', '.forum-filter-btn', 'active'],
    ['.admin-tabs', '.admin-tab', 'active'],
    ['.sprach-reiter', '.sprach-tab', 'active'],
    ['.lang-sw', '.lb', 'active']
  ];
  const RUHIG = matchMedia('(prefers-reduced-motion: reduce)');
  const stand = new WeakMap();   // Behälter → { glas, knopf, lage }

  const lageVon = k => ({ x: k.offsetLeft, y: k.offsetTop, w: k.offsetWidth, h: k.offsetHeight });
  const rahmen = l => ({ transform: `translate(${l.x}px, ${l.y}px)`, width: l.w + 'px', height: l.h + 'px' });

  function setze(glas, l) {
    glas.style.transform = `translate(${l.x}px, ${l.y}px)`;
    glas.style.width = l.w + 'px';
    glas.style.height = l.h + 'px';
  }

  function gleite(glas, von, nach) {
    const rechts = nach.x > von.x;
    const vonL = von.x, vonR = von.x + von.w, nachL = nach.x, nachR = nach.x + nach.w;
    // Unterwegs: die Kante in Fahrtrichtung hat drei Viertel des Wegs hinter
    // sich, die andere erst ein Fünftel – die Pille ist gedehnt und flacher
    const vorn = .75, hinten = .2;
    const l = vonL + (nachL - vonL) * (rechts ? hinten : vorn);
    const r = vonR + (nachR - vonR) * (rechts ? vorn : hinten);
    const flach = nach.h * .88;
    const gedehnt = { x: l, y: nach.y + (nach.h - flach) / 2, w: r - l, h: flach };
    // Kurz übers Ziel hinaus, je weiter der Weg, desto mehr – höchstens 5 px
    const drueber = Math.min(5, Math.abs(nach.x - von.x) * .05) * (rechts ? 1 : -1);
    const ueber = { x: nach.x + drueber, y: nach.y, w: nach.w, h: nach.h };
    glas.getAnimations().forEach(a => a.cancel());
    glas.animate([
      rahmen(von),
      { ...rahmen(gedehnt), offset: .38, easing: 'cubic-bezier(.3, .6, .4, 1)' },
      { ...rahmen(ueber), offset: .72, easing: 'cubic-bezier(.3, 0, .3, 1)' },
      rahmen(nach)
    ], { duration: 500, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    setze(glas, nach);
  }

  function abgleichen() {
    for (const [behaelterWahl, knopfWahl, klasse] of GRUPPEN) {
      for (const behaelter of document.querySelectorAll(behaelterWahl)) {
        let s = stand.get(behaelter);
        // Baut eine Seite die Knöpfe neu (innerHTML), ist das Glas mit weg
        if (!s || s.glas.parentNode !== behaelter) {
          const glas = document.createElement('span');
          glas.className = 'glas';
          glas.setAttribute('aria-hidden', 'true');
          behaelter.prepend(glas);
          behaelter.classList.add('glas-gruppe');
          s = { glas, knopf: null, lage: null };
          stand.set(behaelter, s);
        }
        const aktiv = [...behaelter.querySelectorAll(knopfWahl)]
          .find(k => k.classList.contains(klasse) && k.offsetParent !== null);
        if (!aktiv) {
          s.glas.classList.remove('da');
          s.knopf = null; s.lage = null;
          continue;
        }
        const neu = lageVon(aktiv);
        const gleich = s.lage && neu.x === s.lage.x && neu.y === s.lage.y && neu.w === s.lage.w && neu.h === s.lage.h;
        if (!gleich) {
          // Gleiten nur, wenn wirklich ein anderer Knopf gewählt wurde –
          // ändert sich bloß die Breite (Sprache, Fenstergrösse), springt es
          if (s.lage && s.knopf && s.knopf !== aktiv && s.knopf.isConnected && !RUHIG.matches) gleite(s.glas, s.lage, neu);
          else setze(s.glas, neu);
        }
        s.glas.classList.add('da');
        s.knopf = aktiv; s.lage = neu;
      }
    }
  }

  let geplant = false;
  const bald = () => {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => { geplant = false; abgleichen(); });
  };

  // Jede Wahl ist ein Klassenwechsel, jeder Neubau eine Kindänderung.
  // Was das Glas selbst an sich ändert, zählt nicht – sonst Endlosschleife.
  new MutationObserver(liste => {
    if (liste.every(m => m.target.classList?.contains('glas'))) return;
    bald();
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  addEventListener('resize', bald);
  if (document.fonts?.ready) document.fonts.ready.then(bald);
  bald();
})();
