/* ══════════════════════════════════════════════════════════════════════
   DIE STARTSEITE – was nur sie braucht

   Die Zeichenfläche und das sanfte Springen zum Herunterladen, beides wie
   in der früheren js/start-bewegung.js. Alles andere (Anmelden,
   Sprachen, Versionen, Fenster) macht js/seite-start.js wie dort.
   Keine Bewegung beim Scrollen: die Startseite bleibt ruhig.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const $ = s => document.querySelector(s);
  const sag = (k, ersatz) => (typeof t === 'function' && t(k) !== k) ? t(k) : ersatz;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Buchrücken unten im Download-Bereich, wie in website/ ---------- */
  const spines = $('#spines');
  if (spines) {
    spines.innerHTML = Array.from({ length: 64 }, (_, i) => {
      const w = 1 + (i * 7 % 5) * .45, h = 76 + (i * 13 % 24), c = [1, 3, 2, 5, 4, 2, 1, 4, 3, 5, 2, 3][i % 12];
      return '<i style="flex:' + w + ';height:' + h + '%;background-color:var(--g' + c + ')"></i>';
    }).join('');
  }

  /* ---------- Zum Ausprobieren: stillhalten ergibt eine Gerade ---------- */
  const pad = $('#pad'), S = $('#padS'), say = $('#padSay'), txt = $('#padTxt'), leeren = $('#padClr');
  if (pad && S) {
    let pfad = null, pts = [], halt = null;
    const NS = 'http://www.w3.org/2000/svg';
    const zuD = p => { let s = 'M' + p[0][0] + ' ' + p[0][1]; for (let i = 1; i < p.length - 1; i++) s += 'Q' + p[i][0] + ' ' + p[i][1] + ' ' + (p[i][0] + p[i + 1][0]) / 2 + ' ' + (p[i][1] + p[i + 1][1]) / 2; return s + (p.length < 3 ? 'l.1 .1' : ''); };
    function gerade() { /* nur wenn es wie eine Gerade aussieht, wie in der App (siehtWieGeradeAus) */
      if (!pfad || pts.length < 4) return;
      const a = pts[0], b = pts.at(-1), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 40) return;
      let weg = 0, ab = 0;
      for (let i = 1; i < pts.length; i++) {
        weg += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        ab = Math.max(ab, Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L);
      }
      if (weg / L > 1.25 || ab / L > .14) { txt.textContent = sag('n_try_krumm', 'Das sah nicht nach einer Geraden aus, also bleibt deine Handschrift.'); return; }
      pfad.setAttribute('d', 'M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1]);
      pfad.setAttribute('class', 'g');
      txt.textContent = sag('n_try_gerade', 'Eine Gerade. Ziehe noch einen krummen Strich und halte wieder still.');
    }
    pad.addEventListener('pointerdown', e => {
      pad.setPointerCapture(e.pointerId); say.style.opacity = 0;
      const r = pad.getBoundingClientRect();
      pts = [[e.clientX - r.left, e.clientY - r.top]];
      pfad = document.createElementNS(NS, 'path'); pfad.setAttribute('d', zuD(pts)); S.append(pfad);
      halt = setTimeout(gerade, 480);
    });
    pad.addEventListener('pointermove', e => {
      if (!pfad) return;
      const r = pad.getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top], l = pts.at(-1);
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 2) return;
      if (pfad.getAttribute('class') === 'g') return;
      pts.push(p); pfad.setAttribute('d', zuD(pts));
      clearTimeout(halt); halt = setTimeout(gerade, 480);
    });
    const hoch = () => { clearTimeout(halt); pfad = null; };
    pad.addEventListener('pointerup', hoch);
    pad.addEventListener('pointercancel', hoch);
    if (leeren) leeren.addEventListener('click', () => { S.replaceChildren(); say.style.opacity = 1; txt.textContent = sag('n_try_d', txt.textContent); });
  }

  /* ---------- „Herunterladen“ gleitet hin, statt zu springen ---------- */
  document.querySelectorAll('a[href="#download"]').forEach(a => a.addEventListener('click', e => {
    const ziel = $('#download');
    if (!ziel) return;
    e.preventDefault();
    ziel.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
  }));

  /* ---------- Der kurze Film läuft nur, solange man ihn sieht; wer wenig
     Bewegung will, startet ihn selbst ---------- */
  const film = $('#film');
  if (film && (RM || !('IntersectionObserver' in window))) film.controls = true;
  else if (film) new IntersectionObserver(([e]) => { e.isIntersecting ? film.play().catch(() => { film.controls = true; }) : film.pause(); }, { threshold: .4 }).observe(film);

  /* ---------- Abschnitte tauchen einmal auf, wenn sie ins Bild kommen ----------
     Erst mit dem Skript versteckt (.zeigt-an), damit ohne es nichts fehlt.
     Was schon beim Laden zu sehen ist, taucht gleich auf. Aussehen in
     css/rund-start.css („Ein paar leise Bewegungen“). */
  if (!RM && 'IntersectionObserver' in window) {
    const ziele = document.querySelectorAll('.unter-fenster, .funktionen h2, .zeile, .probieren-t, .notiz, .download h2, .geraet, .aeltere, .band h2, .rw, .note-foto');
    document.documentElement.classList.add('zeigt-an');
    const beobachter = new IntersectionObserver(treffer => {
      for (const t of treffer) {
        if (!t.isIntersecting) continue;
        t.target.classList.add('sichtbar');
        beobachter.unobserve(t.target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    ziele.forEach(el => beobachter.observe(el));
  }
})();
