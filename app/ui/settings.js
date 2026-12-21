'use strict';

// Settings UI Management
(function() {
  const settingsOverlay = E('ov-settings');
  const settingsBtn = E('btn-settings');
  const settingsClose = E('settings-close');
  const settingsOk = E('settings-ok');
  
  const languageSelect = E('language-select');
  const saveLocationDisplay = E('save-location-display');
  const btnPickSaveLocation = E('btn-pick-save-location');
  
  const settingsVersion = E('settings-version');
  const chatNotifyChk = E('chat-notify-on');
  const irisHandschriftChk = E('iris-handschrift-on');
  const irisMatheChk = E('iris-mathe-on');
  const irisFragenChk = E('iris-fragen-on');

  /* Die Schalter unter „Was Iris tun darf" wirken erst, wenn Iris eingeschaltet ist. Der Satz darunter
     sagt das nur, solange sie aus ist – danach wäre er bloss Rauschen. */
  /* Was unter „Handschrift in Text umwandeln" steht (Hefte, Abgleich), gilt nur, solange der Schalter an ist –
     sonst steht es blass da. Sofort beim Umlegen, nicht erst nach dem Speichern. */
  function zeigeHandschriftMehr() {
    const mehr = E('iris-handschrift-mehr');
    if (mehr && irisHandschriftChk) mehr.classList.toggle('aus', !irisHandschriftChk.checked);
  }
  if (irisHandschriftChk) irisHandschriftChk.addEventListener('change', zeigeHandschriftMehr);

  function zeigeIrisHinweis(settings) {
    const h = E('iris-aus-hinweis');
    if (!h) return;
    const an = settings && settings.handschriftAktiv === true && !!settings.handschriftZustimmung;
    h.style.display = an ? 'none' : '';
  }
  const textFlussSel = E('text-fluss');
  const textFlussHinweis = E('text-fluss-hinweis');
  const heftVorneSel = E('heft-vorne');
  const heftVorneHinweis = E('heft-vorne-hinweis');
  const heftVorneVergessen = E('heft-vorne-vergessen');

  let _pendingNewLocation = null;

  // Open settings modal
  settingsBtn.addEventListener('click', () => {
    loadSettingsToUI();
    zeigeFenster(settingsOverlay);
  });

  // Close settings modal
  const closeSettings = () => {
    settingsOverlay.close();
  };

  settingsClose.addEventListener('click', () => {
    // Die Sprache wird schon beim Wählen vorgeführt – ✕ heisst: doch nicht
    const gespeichert = Settings.get('language');
    if (gespeichert && typeof getLanguage === 'function' && getLanguage() !== gespeichert) setLanguage(gespeichert);
    closeSettings();
  });
  settingsOk.addEventListener('click', async () => {
    await saveSettingsFromUI();
    closeSettings();
    toast(t('settingsSaved'));
  });

  // Close on overlay click
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) closeSettings();
  });

  // Pick save location - with migration dialog
  btnPickSaveLocation.addEventListener('click', async () => {
    const folder = await window.api.pickFolder();
    if (!folder) return;
    
    // Update display immediately
    saveLocationDisplay.value = folder;
    
    const currentLocation = Settings.get('saveLocation');
    const hasNotebooks = S.notebooks && S.notebooks.length > 0;
    
    // If same folder or no notebooks, just save it
    if (folder === currentLocation || !hasNotebooks) {
      await Settings.update({ saveLocation: folder });
      return;
    }
    
    // Show migration dialog (display already updated)
    _pendingNewLocation = folder;
    zeigeFenster(E('ov-migration'));
  });
  
  /* Das Feld zeigt den neuen Ordner schon, während gefragt wird. Bleibt er nach
     einem Abbruch stehen, stellt „OK“ ihn trotzdem ein (saveSettingsFromUI) –
     die Übersicht zeigte dann auf einen Ort, an dem die Hefte gar nicht liegen. */
  const speicherortZuruecksetzen = () => {
    saveLocationDisplay.value = Settings.get('saveLocation') || '';
  };

  // Migration dialog handlers
  E('migration-keep').addEventListener('click', async () => {
    E('ov-migration').close();
    if (_pendingNewLocation) {
      // Save immediately
      await Settings.update({ saveLocation: _pendingNewLocation });
      _pendingNewLocation = null;
    }
  });
  
  E('migration-transfer').addEventListener('click', async () => {
    E('ov-migration').close();
    if (!_pendingNewLocation) return;
    
    const newLocation = _pendingNewLocation;
    const oldLocation = Settings.get('saveLocation');
    _pendingNewLocation = null;
    
    toast(t('transferring'));
    
    try {
      // Use S.notebooks directly - they're already loaded in memory
      console.log('[Settings] Transferring', S.notebooks.length, 'notebooks from', oldLocation, 'to', newLocation);
      
      /* ══════════════════════════════════════════════════════════════
         WAS NICHT ANKOMMT, DARF NICHT ALS ANGEKOMMEN GEMELDET WERDEN

         Hier wurde gezählt, was gelang – und am Ende unabhängig davon
         transferComplete gemeldet und der Speicherort umgestellt.
         Scheiterte das Verschieben (bis zu dieser Fassung der Regelfall:
         der neue Ordner war noch nicht erlaubt, siehe erlaubteOrdner in
         main.js), lagen die Hefte weiter am alten Ort, der ab jetzt
         nicht mehr erlaubt war. Weitere Speichervorgänge schlugen fehl,
         fileExists sagte nein, und beim nächsten Start räumte
         loadNotebooksFromRegistry die Einträge weg wie fehlende Dateien.
         Für den Nutzer waren die Hefte verschwunden.

         Jetzt wird gezählt, was NICHT ankam, und der Speicherort wird
         nur umgestellt, wenn wirklich alles drüben ist.
         ══════════════════════════════════════════════════════════════ */
      let transferred = 0;
      const misslungen = [];
      for (const nb of S.notebooks) {
        /* ── Fremde Dokumente bleiben, wo sie sind: nirgends ──────────
           Ein für mich freigegebenes Dokument gehört jemand anderem. Es
           hat hier keine .jrnl-Datei und steht auch nicht in der
           Übersicht (core/registry.js) – sein Zuhause ist der Raum in
           Firestore.

           Ohne diese Zeile lief es genau deshalb in den Zweig
           „Quelle nicht gefunden, dann eben frisch speichern" darunter:
           der Umzug legte eine Datei für ein Dokument an, das mir gar
           nicht gehört, und meldete dabei einen Fehler. Gemeldet aus der
           Nutzung, August 2026. */
        if (typeof isSharedNotebook === 'function' && isSharedNotebook(nb)) {
          console.log('[Settings] Übersprungen, gehört jemand anderem:', nb.name);
          continue;
        }

        // Get current path from registry or generate from old location
        const registryEntry = Registry.find(nb.id);
        const currentPath = registryEntry?.path || (oldLocation + '\\' + nb.name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim() + '.jrnl');
        
        // Get filename and create new path
        const fileName = currentPath.split('\\').pop();
        const newPath = newLocation + '\\' + fileName;
        
        console.log('[Settings] Moving:', currentPath, '->', newPath);
        
        // Check if source file exists
        const exists = await window.api.fileExists(currentPath);
        if (!exists) {
          console.log('[Settings] Source not found, saving fresh to new location');
          // Save notebook to new location instead
          const saveData = { notebooks: [nb] };
          const result = await window.api.saveToPath(newPath, saveData);
          if (result.success) {
            await Registry.add(nb, newPath);
            transferred++;
            console.log('[Settings] ✓ Saved fresh:', fileName);
          } else {
            console.error('[Settings] ✗ Neu speichern fehlgeschlagen:', newPath, result.error);
            misslungen.push(nb.name);
          }
          continue;
        }
        
        // Move the file
        const result = await window.api.moveFile(currentPath, newPath);
        if (result.success) {
          // Lag dort schon eine gleichnamige Datei, heisst das Heft jetzt anders
          await Registry.add(nb, result.path || newPath);
          transferred++;
          console.log('[Settings] ✓ Moved:', fileName);
        } else {
          console.error('[Settings] ✗ Failed to move:', currentPath, result.error);
          misslungen.push(nb.name);
        }
      }
      
      if (misslungen.length) {
        /* Der Speicherort bleibt, wo er ist: sonst zeigte die Übersicht
           auf einen Ort, an dem die Hefte gar nicht liegen. */
        console.error('[Settings] Umzug unvollständig:', misslungen.join(', '));
        toast((t('transferFailed') || 'Nicht übertragen: {namen}. Der Speicherort bleibt unverändert.')
          .replace('{namen}', misslungen.join(', ')), true);
        speicherortZuruecksetzen();
        return;
      }

      // Erst jetzt – alles ist wirklich drüben
      await Settings.update({ saveLocation: newLocation });
      
      console.log('[Settings] Transfer complete:', transferred, 'files moved');
      toast(t('transferComplete'));
    } catch (err) {
      console.error('[Settings] Transfer error:', err);
      speicherortZuruecksetzen();
      toast(t('saveError'), true);
    }
  });
  
  // Close migration dialog on overlay click
  E('ov-migration').addEventListener('click', (e) => {
    if (e.target.id === 'ov-migration') {
      E('ov-migration').close();
      _pendingNewLocation = null;
      speicherortZuruecksetzen();
    }
  });




  // Language change - apply immediately for preview
  languageSelect.addEventListener('change', () => {
    setLanguage(languageSelect.value);
  });

  // Load settings into UI
  function loadSettingsToUI() {
    const settings = Settings.getAll();
    
    languageSelect.value = settings.language || 'de';
    saveLocationDisplay.value = settings.saveLocation || '';

    /* Gespeichert wird das ABSCHALTEN, nicht das Anschalten: eine
       Einstellungsdatei aus der Zeit davor kennt den Wert nicht, und
       „nicht bekannt" muss hier „an" heissen. */
    if (chatNotifyChk) chatNotifyChk.checked = !settings.chatNotifyOff;
    // Iris: was sie tun darf – ebenfalls als Abschalten gespeichert, ab Werk ist alles an, was Iris kann
    if (irisHandschriftChk) irisHandschriftChk.checked = settings.irisHandschriftAus !== true;
    zeigeHandschriftMehr();
    if (irisMatheChk) irisMatheChk.checked = settings.irisMatheAus !== true;
    if (irisFragenChk) irisFragenChk.checked = settings.irisFragenAus !== true;
    zeigeIrisHinweis(settings);

    if (textFlussSel) {
      textFlussSel.value = settings.textFluss || 'elastisch';
      zeigeFlussHinweis();
    }

    if (heftVorneSel) {
      heftVorneSel.value = settings.heftVorne === 'zuletzt' ? 'zuletzt' : 'vorschlag';
      zeigeHeftVorneHinweis();
    }



    if (settingsVersion && window.api?.getAppVersion) {
      window.api.getAppVersion().then((version) => {
        settingsVersion.textContent = `Version ${version}`;
      }).catch(() => {
        settingsVersion.textContent = '';
      });
    }
  }
  
  /* Der Satz unter der Auswahl sagt, was die gewählte Art tut – und in
     einem fremden Dokument, dass sie dort gar nichts tut: darin gilt
     die Wahl des Besitzers, solange man darin ist (canvas/text.js,
     ausweichArt). Eine Auswahl, die stillschweigend wirkungslos wäre,
     ist schlimmer als keine. */
  function zeigeFlussHinweis() {
    if (!textFlussHinweis || !textFlussSel) return;
    const nb = (typeof getNb === 'function') ? getNb() : null;
    const fremdBestimmt = !!(nb?.textFluss);
    const schluessel = {
      elastisch: 'textFlussHinweisElastisch',
      fest: 'textFlussHinweisFest'
    }[textFlussSel.value] || 'textFlussHinweisElastisch';

    textFlussHinweis.textContent = t(schluessel)
      + (fremdBestimmt ? ' ' + t('textFlussGeteilt') : '');
    textFlussHinweis.dataset.i18n = schluessel;
  }

  textFlussSel?.addEventListener('change', zeigeFlussHinweis);

  /* Beim Vorschlag sagt der Hinweis, wie weit die App ist: „lernt noch“
     heisst, vorn steht vorerst weiter das zuletzt geöffnete Heft. */
  function zeigeHeftVorneHinweis() {
    if (!heftVorneHinweis || !heftVorneSel) return;
    const stand = typeof heftRhythmusStand === 'function'
      ? heftRhythmusStand() : { besuche: 0, bereit: false };
    let satz;
    if (heftVorneSel.value === 'zuletzt') satz = t('heftVorneHinweisZuletzt');
    else if (stand.bereit) satz = (t('heftVorneGelernt') || '').replace('{n}', stand.besuche);
    else satz = t('heftVorneLernt');
    heftVorneHinweis.textContent = satz + ' ' + t('heftVorneLokal');
    if (heftVorneVergessen) heftVorneVergessen.disabled = !stand.besuche;
  }

  heftVorneSel?.addEventListener('change', zeigeHeftVorneHinweis);

  heftVorneVergessen?.addEventListener('click', async () => {
    const ja = typeof showConfirm === 'function'
      ? await showConfirm(t('heftVorneVergessenFrage')) : true;
    if (!ja || typeof vergissHeftBesuche !== 'function') return;
    await vergissHeftBesuche();
    zeigeHeftVorneHinweis();
    if (typeof renderHomeGrid === 'function') renderHomeGrid();
  });


  // Save settings from UI
  async function saveSettingsFromUI() {
    const updates = {
      language: languageSelect.value,
      saveLocation: saveLocationDisplay.value || null
    };
    
    // Cloud settings
    if (chatNotifyChk) updates.chatNotifyOff = !chatNotifyChk.checked;
    if (irisHandschriftChk) updates.irisHandschriftAus = !irisHandschriftChk.checked;
    if (irisMatheChk) updates.irisMatheAus = !irisMatheChk.checked;
    if (irisFragenChk) updates.irisFragenAus = !irisFragenChk.checked;
    if (textFlussSel) updates.textFluss = textFlussSel.value;
    if (heftVorneSel) updates.heftVorne = heftVorneSel.value;

    await Settings.update(updates);

    // Das große Heft links gleich nach der neuen Wahl
    if (typeof renderHomeGrid === 'function') renderHomeGrid();

    /* ── Sofort sichtbar, und im geteilten Heft auch beim anderen ────
       Die Wahl greift beim nächsten Ordnen der freien Absätze. Ohne
       diesen Anstoss sähe man sie erst beim nächsten Anschlag – und im
       geteilten Dokument nie, weil der Kopf nur beim Sichern hinausgeht
       (ui/sharedDocs.js schreibt textFluss nur als Besitzer). */
    if (typeof window.wendeTextFlussAn === 'function') window.wendeTextFlussAn();

    // If cloud enabled, init CloudSync
    try {
      if (typeof CloudSync_ !== 'undefined' && CloudSync_) {
        await CloudSync_.init();
      }
    } catch (e) {
      console.warn('[Settings] Cloud init error:', e);
    }
  }



  // Toggle settings button visibility based on view
  function updateSettingsButtonVisibility() {
    const homeView = E('view-home');
    const isHomeVisible = homeView.style.display !== 'none';
    settingsBtn.style.display = isHomeVisible ? 'flex' : 'none';
  }

  // Monitor view changes
  const observer = new MutationObserver(() => {
    updateSettingsButtonVisibility();
  });

  observer.observe(E('view-home'), { attributes: true, attributeFilter: ['style'] });
  observer.observe(E('view-journal'), { attributes: true, attributeFilter: ['style'] });

  // Initial visibility check
  updateSettingsButtonVisibility();
})();
