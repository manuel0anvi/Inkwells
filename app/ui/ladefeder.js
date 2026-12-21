'use strict';

/* ══════════════════════════════════════════════════════════════════════
   DIE LADEFEDER

   >>> Gewünscht: „wenn irgendwo etwas länger lädt, z. B. ein großes PDF,
   soll eine Ladeanimation kommen – schön, der Stift im Inkwells-Design“ <<<
   Ausgesucht aus vier Bewegungen: „Das Papier läuft durch“ (die anderen –
   Runden mit Zurückspringen, Hin und her, eine Schleife – wirkten
   abgehackt oder weniger nach Schreiben).

   Die Feder aus dem Zeichen von Inkwells (index.html, .home-logo) – im
   hellen Thema schwarz wie Tinte, im dunklen weiss – bleibt an ihrem Platz und wippt auf und ab. Unter ihr läuft
   das Papier nach links: die Linie, die sie zieht, wandert weg und
   verblasst am linken Rand. Die Farbe wechselt dabei fliessend durch die
   Gartenfarben (Salbei, Staubblau, Flieder, Rosé, Sand – css/base.css).
   Es gibt keinen Anfang und kein Ende, also auch keinen Sprung. Das läuft,
   solange geladen wird, und hört von selbst auf, sobald das Element aus
   dem Dokument genommen wird.

   >>> Erst nach einem Augenblick sichtbar <<<
   Was schnell geht, soll nicht aufblitzen: die Feder blendet erst nach
   einer Viertelsekunde ein (css/neuentwurf.css, .ladefeder). Ist es bis
   dahin geladen, hat man sie nie gesehen.

   >>> Zwei Formen <<<
     Ladefeder.element(text)    ein Stück, das man selbst irgendwo einsetzt
                                (die Unterlagen setzen es in ihre Fläche)
     Ladefeder.ueberlage(text)  frei schwebend in der Mitte des Fensters,
                                für Arbeiten, die das ganze Fenster betreffen
                                (Dokument öffnen, PDF einfügen, geteiltes Heft).
                                Gibt { text(neu), weg() } zurück.
   Beide fangen keine Klicks: die App bleibt bedienbar, wie mit den
   Meldungen vorher.

   >>> Warum Canvas und keine Spur im Speicher <<<
   Die Höhe der Linie hängt nur von der Zeit ab (yBei). Was gerade zu sehen
   ist, sind also einfach die letzten zwei Sekunden – jedes Bild rechnet
   sie neu aus, in Schritten von 12 ms. Etwa 150 kurze Striche je Bild auf
   einer kleinen Fläche: das kostet weniger als eine Millisekunde.
   ══════════════════════════════════════════════════════════════════════ */

(function () {
  // Die Gartenfarben aus css/base.css – als Zahlen, weil fliessend gemischt wird
  const FARBEN = [[127, 166, 140], [125, 156, 184], [160, 143, 188], [201, 151, 165], [212, 180, 131]];
  const FARBE_MS = 2200;                    // so lange braucht ein Wechsel zur nächsten Farbe
  let naechsteFarbe = 0;                    // jede neue Feder fängt bei der nächsten an

  /* Die Feder aus dem Logo (Kappe und Spitze, um 40° gedreht). Ihre Spitze
     liegt nach der Drehung bei (25.57, 79.11) – dorthin wird verschoben,
     damit die Spitze genau auf der Linie schreibt. */
  const SPITZE_X = 25.57, SPITZE_Y = 79.11, GROESSE = 0.42;
  let federForm = null;
  const form = () => federForm || (federForm = {
    kappe: (() => { const p = new Path2D(); p.roundRect(36, 12, 28, 20, 5); return p; })(),
    spitze: new Path2D('M36 37h28c2 3 3 7 3 10 0 11-9 25-17 41-8-16-17-30-17-41 0-3 1-7 3-10ZM55.77 58A6.5 6.5 0 1 0 44.23 58L50 88Z')
  });

  // Die Fläche in CSS-Pixeln (css/neuentwurf.css, .ladefeder canvas)
  const B = 200, H = 64;
  const TEMPO = 0.075;                      // so schnell läuft das Papier, px je ms
  const FEDER_X = B * 0.66, MITTE = H * 0.6, HUB = 8;

  const ruhig = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const klemme = (v) => Math.max(0, Math.min(1, v));
  /** Zwei Schwingungen übereinander – flach und nie ganz gleich, wie von Hand */
  const yBei = (s) => MITTE + HUB * (Math.sin(s / 1000 * Math.PI * 2 / 0.95) * 0.75
    + Math.sin(s / 1000 * Math.PI * 2 / 2.4 + 1) * 0.35);

  function farbeBei(f) {
    const i = Math.floor(f), t = f - i;
    const a = FARBEN[((i % 5) + 5) % 5], b = FARBEN[(((i + 1) % 5) + 5) % 5];
    return 'rgb(' + a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(',') + ')';
  }

  // Dunkles Thema: dann ist die Feder weiss statt schwarz
  function dunkel() {
    const th = document.documentElement.dataset.theme;
    if (th === 'dark') return true;
    if (th === 'light') return false;
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function zeichneFeder(ctx, x, y, winkel, istDunkel) {
    const f = form();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(winkel);
    ctx.scale(GROESSE, GROESSE);
    ctx.translate(-SPITZE_X, -SPITZE_Y);
    ctx.translate(50, 50); ctx.rotate(40 * Math.PI / 180); ctx.translate(-50, -50);
    ctx.shadowColor = 'rgba(20, 25, 35, .25)';
    ctx.shadowBlur = 3 / GROESSE;
    ctx.shadowOffsetY = 1 / GROESSE;
    /* Im hellen Thema schwarz wie Tinte, im dunklen weiss (gewünscht) –
       eine schwarze Feder ging auf der dunklen Karte unter */
    ctx.fillStyle = istDunkel ? '#f1f2ee' : '#1a1510';
    ctx.fill(f.kappe);
    ctx.fill(f.spitze, 'evenodd');
    ctx.restore();
  }

  function zeichne(ctx, t, versatz, istDunkel) {
    ctx.clearRect(0, 0, B, H);
    const sichtbar = FEDER_X / TEMPO;       // so weit zurück reicht die Linie
    const SCHRITT = 12;
    ctx.save();
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    let s0 = t - sichtbar, x0 = FEDER_X - sichtbar * TEMPO, y0 = yBei(s0);
    for (let s1 = s0 + SCHRITT; s1 <= t + 0.5; s1 += SCHRITT) {
      const x1 = FEDER_X - (t - s1) * TEMPO, y1 = yBei(s1);
      // Links verblasst das Papier
      ctx.globalAlpha = klemme((x0 - B * 0.06) / (B * 0.3));
      ctx.strokeStyle = farbeBei(versatz + s1 / FARBE_MS);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      s0 = s1; x0 = x1; y0 = y1;
    }
    ctx.restore();
    // Die Feder neigt sich ein wenig mit dem Schwung der Linie
    const steigung = Math.atan2(yBei(t) - yBei(t - 16), 16 * TEMPO);
    zeichneFeder(ctx, FEDER_X, yBei(t), steigung * 0.35, istDunkel);
  }

  function baue(text) {
    const wurzel = document.createElement('div');
    wurzel.className = 'ladefeder';
    wurzel.setAttribute('role', 'status');

    const leinwand = document.createElement('canvas');
    leinwand.setAttribute('aria-hidden', 'true');
    wurzel.appendChild(leinwand);

    const zeile = document.createElement('div');
    zeile.className = 'ladefeder-text';
    zeile.textContent = text || '';
    wurzel.appendChild(zeile);

    starte(wurzel, leinwand);
    return wurzel;
  }

  function starte(wurzel, leinwand) {
    const versatz = naechsteFarbe++ % FARBEN.length;
    let beginn = null, warten = 0, ctx = null, dpr = 0;

    const bild = (jetzt) => {
      if (!wurzel.isConnected) {
        // Noch nicht eingesetzt: ein paar Bilder warten – danach ist das Laden vorbei
        if (beginn === null && ++warten < 30) requestAnimationFrame(bild);
        return;
      }
      if (beginn === null) beginn = jetzt;
      const neuDpr = window.devicePixelRatio || 1;
      if (neuDpr !== dpr) {
        dpr = neuDpr;
        leinwand.width = Math.round(B * dpr);
        leinwand.height = Math.round(H * dpr);
        ctx = leinwand.getContext('2d');
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Etwas Vorlauf, damit von Anfang an eine Linie da ist und nicht erst wächst
      const t = jetzt - beginn + 2600;
      zeichne(ctx, ruhig() ? 2600 : t, versatz, dunkel());
      if (!ruhig()) requestAnimationFrame(bild);
    };
    requestAnimationFrame(bild);
  }

  /** Eine schwebende Feder in der Mitte des Fensters. */
  function ueberlage(text) {
    const huelle = document.createElement('div');
    huelle.className = 'ladefeder-schwebe';
    const feder = baue(text);
    huelle.appendChild(feder);
    document.body.appendChild(huelle);
    const zeile = feder.querySelector('.ladefeder-text');
    return {
      text(neu) { if (zeile) zeile.textContent = neu || ''; },
      weg() {
        if (!huelle.isConnected) return;
        /* Vom Wert aus ausblenden, auf dem sie gerade steht: noch gar nicht
           eingeblendet (css: erst nach 300 ms) heisst still weg, halb
           eingeblendet heisst von halb aus – nie erst aufblitzen. */
        const jetzt = parseFloat(getComputedStyle(huelle).opacity) || 0;
        if (jetzt < 0.05) { huelle.remove(); return; }
        huelle.style.animation = 'none';
        huelle.style.opacity = String(jetzt);
        void huelle.offsetWidth;
        huelle.style.transition = 'opacity .2s ease';
        huelle.style.opacity = '0';
        setTimeout(() => huelle.remove(), 220);
      }
    };
  }

  window.Ladefeder = { element: baue, ueberlage };
})();
