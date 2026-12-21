'use strict';

/* ══════════════════════════════════════════════════════════════════════
   AUSGEBLENDETE HEFTE

   Gewünscht: Hefte – eigene wie geteilte – aus der Übersicht nehmen
   können, ohne sie zu verlieren. Sie stehen dann ganz unten hinter dem
   Knopf „Ausgeblendete Hefte" (ui/homeGrid.js für die eigenen,
   ui/sharedDocs.js für die geteilten) und lassen sich dort wieder
   anzeigen. Ein geteiltes Heft lässt sich von dort aus auch ganz
   entfernen (InkwellsShare.leaveDocument): danach kommt es nur über den
   Link oder eine neue Einladung zurück, und beim Besitzer steht man
   nicht mehr in der Liste der Eingeladenen.

   >>> Warum in den Einstellungen und nicht im Heft <<<
   Ausblenden ist eine Frage der eigenen Übersicht, nicht des Hefts. Bei
   einem geteilten Heft ginge es sonst gar nicht – an dessen Datei darf
   man nichts ändern, und der Besitzer soll davon nichts merken. Die
   Einstellungen liegen im Profil (main.js, save-settings); ein anderes
   Gerät hat seine eigene Übersicht.

   Gemerkt wird je Art und Kennung: „heft:<nbId>" und „geteilt:<docId>" –
   eine eigene Kennung könnte sonst zufällig wie eine fremde lauten.
   ══════════════════════════════════════════════════════════════════════ */
const Ausgeblendet = (function () {
  const SCHLUESSEL = 'ausgeblendeteHefte';
  const hoerer = [];

  function liste() {
    const l = typeof Settings !== 'undefined' ? Settings.get(SCHLUESSEL) : null;
    return Array.isArray(l) ? l : [];
  }
  const kennung = (art, id) => art + ':' + id;

  /** Ist dieses Heft ausgeblendet? art: 'heft' (eigenes) oder 'geteilt'. */
  function ist(art, id) {
    return liste().includes(kennung(art, id));
  }

  /** Aus- oder wieder einblenden. */
  async function setze(art, id, aus) {
    const k = kennung(art, id);
    const neu = liste().filter(x => x !== k);
    if (aus) neu.push(k);
    await Settings.update({ [SCHLUESSEL]: neu });
    for (const f of hoerer) { try { f(); } catch (e) { console.warn('[Ausgeblendet]', e); } }
  }

  /** Das Heft gibt es hier nicht mehr (ganz entfernt, gelöscht): nichts mehr merken. */
  function vergiss(art, id) {
    if (!ist(art, id)) return Promise.resolve();
    return setze(art, id, false);
  }

  function beiAenderung(f) { hoerer.push(f); }

  /* ── Der Knopf ganz unten ──────────────────────────────────────────
     Zwei Stellen füllen den Bereich: die eigenen Hefte (homeGrid.js) und
     die geteilten (sharedDocs.js). Jede meldet, wie viele sie dort
     hingelegt hat; der Knopf zeigt die Summe und erscheint nur, wenn
     es überhaupt etwas Ausgeblendetes gibt. Offen oder zu merkt er sich
     bis zum Schliessen der App. */
  const anzahl = { heft: 0, geteilt: 0 };
  let offen = false;

  function melde(art, n) {
    anzahl[art] = n;
    zeigeBereich();
  }

  function zeigeBereich() {
    const bereich = document.getElementById('ausgeblendet-bereich');
    if (!bereich) return;
    const summe = anzahl.heft + anzahl.geteilt;
    bereich.style.display = summe ? '' : 'none';
    const zahl = document.getElementById('ausgeblendet-zahl');
    if (zahl) zahl.textContent = String(summe);
    const knopf = document.getElementById('ausgeblendet-knopf');
    if (knopf) knopf.setAttribute('aria-expanded', offen ? 'true' : 'false');
    const inhalt = document.getElementById('ausgeblendet-inhalt');
    if (inhalt) inhalt.style.display = offen && summe ? '' : 'none';
    const geteilt = document.getElementById('ausgeblendet-geteilte');
    if (geteilt) geteilt.style.display = anzahl.geteilt ? '' : 'none';
    const eigene = document.getElementById('ausgeblendet-eigene');
    if (eigene) eigene.style.display = anzahl.heft ? '' : 'none';
  }

  function schalte() {
    offen = !offen;
    zeigeBereich();
  }

  function verbinde() {
    const knopf = document.getElementById('ausgeblendet-knopf');
    if (knopf) knopf.addEventListener('click', schalte);
    zeigeBereich();
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', verbinde);
    else verbinde();
  }

  return { ist, setze, vergiss, beiAenderung, melde, zeigeBereich };
})();
window.Ausgeblendet = Ausgeblendet;
