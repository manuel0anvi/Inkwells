/* ══════════════════════════════════════════════════════════════════════
   Gemeinsame Logik aller Website-Seiten.
   Anmeldung wahlweise über Google oder Microsoft (siehe js/config.js
   und js/providers.js).
   ══════════════════════════════════════════════════════════════════════ */

/* Wo diese Datei liegt. Gebraucht, um js/firebase.js beim Abmelden
   nachzuladen: ein dynamisches import() in einem klassischen Script
   rechnet relative Pfade gegen die SEITE, nicht gegen das Script – aus
   dem Dashboard heraus zeigte './js/firebase.js' deshalb ins Leere. */
const INKWELLS_SCRIPT_DIR = (document.currentScript?.src)
  ? document.currentScript.src.replace(/[^/]*$/, '')
  : './';

const INKWELLS_TOKEN_KEY = 'inkwells_cloud_token';
const INKWELLS_REFRESH_KEY = 'inkwells_cloud_refresh';
const INKWELLS_EXPIRY_KEY = 'inkwells_cloud_expiry';
const INKWELLS_UID_KEY = 'inkwells_cloud_uid';
const INKWELLS_EMAIL_KEY = 'inkwells_cloud_email';
const INKWELLS_NAME_KEY = 'inkwells_cloud_name';
const INKWELLS_PICTURE_KEY = 'inkwells_cloud_picture';
const INKWELLS_PROVIDER_KEY = 'inkwells_cloud_provider';

/* ── Anbieter ─────────────────────────────────────────────────────── */

function getActiveProviderId() {
  const stored = localStorage.getItem(INKWELLS_PROVIDER_KEY);
  if (stored && CLOUD_PROVIDERS.includes(stored)) return stored;
  return defaultCloudProvider();
}

function getActiveProvider() {
  return getCloudProvider(getActiveProviderId());
}

/* ── Session ──────────────────────────────────────────────────────── */

function getInkwellsSession() {
  const token = localStorage.getItem(INKWELLS_TOKEN_KEY);
  const uid = localStorage.getItem(INKWELLS_UID_KEY);
  const expiry = Number(localStorage.getItem(INKWELLS_EXPIRY_KEY) || 0);

  if (!token || !uid) return null;
  if (expiry && Date.now() >= expiry) {
    // Nur das abgelaufene Token verwerfen. E-Mail und Name bleiben, damit
    // die stille Erneuerung einen Hinweis auf das Konto hat und der Login
    // danach ein einziger Klick ist.
    expireInkwellsToken();
    return null;
  }

  return {
    provider: getActiveProviderId(),
    accessToken: token,
    refreshToken: localStorage.getItem(INKWELLS_REFRESH_KEY) || '',
    userId: uid,
    email: localStorage.getItem(INKWELLS_EMAIL_KEY) || '',
    name: localStorage.getItem(INKWELLS_NAME_KEY) || '',
    picture: localStorage.getItem(INKWELLS_PICTURE_KEY) || '',
    expiry
  };
}

function saveInkwellsSession(session) {
  localStorage.setItem(INKWELLS_TOKEN_KEY, session.accessToken);
  localStorage.setItem(INKWELLS_REFRESH_KEY, session.refreshToken || '');
  localStorage.setItem(INKWELLS_UID_KEY, session.userId);
  localStorage.setItem(INKWELLS_EXPIRY_KEY, String(session.expiry || 0));
  localStorage.setItem(INKWELLS_EMAIL_KEY, session.email || '');
  localStorage.setItem(INKWELLS_NAME_KEY, session.name || '');
  localStorage.setItem(INKWELLS_PICTURE_KEY, session.picture || '');
  if (session.provider) localStorage.setItem(INKWELLS_PROVIDER_KEY, session.provider);
}

// Nur das Token entwerten (Ablauf), Konto-Angaben behalten
function expireInkwellsToken() {
  [INKWELLS_TOKEN_KEY, INKWELLS_UID_KEY, INKWELLS_EXPIRY_KEY]
    .forEach(k => localStorage.removeItem(k));
}

// Vollständige Abmeldung: alles weg
function clearInkwellsSession() {
  [INKWELLS_TOKEN_KEY, INKWELLS_REFRESH_KEY, INKWELLS_UID_KEY, INKWELLS_EXPIRY_KEY,
   INKWELLS_EMAIL_KEY, INKWELLS_NAME_KEY, INKWELLS_PICTURE_KEY]
    .forEach(k => localStorage.removeItem(k));

  // Reste aus früheren Fassungen
  ['inkwells_web_token', 'inkwells_web_uid', 'inkwells_gdrive_token',
   'inkwells_google_token', 'inkwells_google_uid', 'inkwells_google_expiry',
   'inkwells_google_email', 'inkwells_google_name', 'inkwells_google_picture']
    .forEach(k => localStorage.removeItem(k));
}

function getRememberedEmail() {
  return localStorage.getItem(INKWELLS_EMAIL_KEY) || '';
}

function isInkwellsLoggedIn() {
  return !!getInkwellsSession();
}

/* ══════════════════════════════════════════════════════════════════════
   ANGEMELDET BLEIBT, WER SICH NICHT ABGEMELDET HAT

   >>> Gemeldet: „auf dem iPhone in Safari: anmelden, Safari verlassen,
   wiederkommen – abgemeldet“ <<<
   Google gibt einer Website nur ein Zugriffstoken für eine Stunde und
   kein Erneuerungs-Token – das gibt es nur gegen das Client-Secret, und
   das darf in keiner öffentlichen Seite stehen. Erneuert wurde deshalb
   still über den Identity-Dienst, und der öffnet dafür ein kleines
   Fenster. Safari lässt ein Fenster ohne Tipp nicht zu: die Erneuerung
   scheiterte, und das Dashboard schickte zur Anmeldung zurück.

   Jetzt gilt als angemeldet, wessen Konto die Seite kennt – bis zum
   ausdrücklichen Abmelden, das die gemerkte Adresse löscht. Ist nur das
   Token abgelaufen, bleibt man im Dashboard, und ein Knopf verbindet
   wieder (erneuereMitKlick): sein Tipp darf das Fenster öffnen.
   ══════════════════════════════════════════════════════════════════════ */
function isInkwellsKnown() {
  return isInkwellsLoggedIn() || !!getRememberedEmail();
}

/** Lädt den Identity-Dienst vorab – der Klick darf auf nichts mehr warten. */
function bereiteKlickErneuerungVor() {
  if (getActiveProviderId() === 'google') getTokenClient().catch(() => {});
}

/**
 * Erneuert das Token auf einen Tipp hin. MUSS direkt im Klick aufgerufen
 * werden: das Fenster des Identity-Dienstes geht nur auf, solange der
 * Tipp frisch ist. Klappt es nicht (Fenster blockiert, Zustimmung
 * nötig), geht es über die gewöhnliche Anmeldung mit Rückkehr hierher.
 *
 * @param {string} returnTo  wohin die Anmeldung zurückführt
 * @returns {Promise<object|null>} die neue Sitzung, oder null bei Weiterleitung
 */
function erneuereMitKlick(returnTo) {
  const providerId = getActiveProviderId();
  const umweg = () => { startCloudLogin(returnTo, providerId); return null; };

  if (providerId === 'google' && _tokenClient) {
    return requestToken(_tokenClient, '', getRememberedEmail())
      .then(response => applyTokens('google', {
        accessToken: response.access_token,
        expiresIn: parseInt(response.expires_in || '3600', 10)
      }))
      .catch(err => {
        console.warn('[Auth] Wieder verbinden über das Fenster nicht möglich:', err?.message || err);
        return umweg();
      });
  }

  // Microsoft erneuert über das Refresh-Token ohnehin still; bleibt nur der Umweg
  if (providerId !== 'google') {
    return ensureFreshToken(Infinity).then(s => s || umweg());
  }
  return Promise.resolve(umweg());
}

/* ── Stille Token-Erneuerung ──────────────────────────────────────────
   Ein Zugriffstoken ist nur etwa eine Stunde gültig. Ohne Erneuerung
   wirkt das wie ein zufälliges Abmelden.

   · Google  : über den Identity-Dienst (GIS), Fenster im Hintergrund.
   · Microsoft: über das Refresh-Token – das gibt Microsoft öffentlichen
               Anwendungen auch ohne Client-Secret heraus.
   ─────────────────────────────────────────────────────────────────────── */

const GIS_SRC = 'https://accounts.google.com/gsi/client';
let _gisPromise = null;
let _tokenClient = null;
let _refreshPromise = null;
let _pendingRequest = null;

function loadGis() {
  if (_gisPromise) return _gisPromise;

  _gisPromise = new Promise((resolve) => {
    if (window.google?.accounts?.oauth2) return resolve(true);
    // Über file:// funktioniert GIS nicht – dann direkt der Fallback
    if (window.location.protocol === 'file:') return resolve(false);

    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => resolve(!!window.google?.accounts?.oauth2);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return _gisPromise;
}

// Der Token-Client wird einmal erzeugt; die Rückmeldungen jeder einzelnen
// Anfrage laufen über _pendingRequest, damit callback und error_callback
// schon bei der Erzeugung feststehen.
async function getTokenClient() {
  if (_tokenClient) return _tokenClient;
  if (!cloudProviderIsConfigured('google')) return null;
  if (!(await loadGis())) return null;

  _tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: GOOGLE_SCOPES,
    callback: (response) => {
      const req = _pendingRequest;
      _pendingRequest = null;
      if (!req) return;
      if (response.error) req.reject(new Error(response.error));
      else req.resolve(response);
    },
    error_callback: (err) => {
      const req = _pendingRequest;
      _pendingRequest = null;
      if (req) req.reject(new Error(err?.type || 'token_request_failed'));
    }
  });
  return _tokenClient;
}

// prompt: '' = still, ohne Fenster. prompt: 'consent' = mit Zustimmungsdialog.
function requestToken(client, prompt, hint) {
  return new Promise((resolve, reject) => {
    if (_pendingRequest) return reject(new Error('request_in_progress'));
    _pendingRequest = { resolve, reject };

    const timer = setTimeout(() => {
      if (_pendingRequest) {
        _pendingRequest = null;
        reject(new Error('timeout'));
      }
    }, 30000);

    const done = () => clearTimeout(timer);
    _pendingRequest.resolve = (v) => { done(); resolve(v); };
    _pendingRequest.reject = (e) => { done(); reject(e); };

    try {
      client.requestAccessToken(hint ? { prompt, hint } : { prompt });
    } catch (err) {
      _pendingRequest = null;
      done();
      reject(err);
    }
  });
}

/** Speichert Tokens plus Profil als Sitzung. */
async function applyTokens(providerId, { accessToken, refreshToken, expiresIn, idToken, rawNonce }) {
  const provider = getCloudProvider(providerId);
  const profile = await provider.fetchProfile(accessToken);

  const session = {
    provider: providerId,
    accessToken,
    refreshToken: refreshToken || '',
    userId: profile.userId,
    email: profile.email,
    name: profile.name,
    picture: profile.picture,
    expiry: Date.now() + Math.max(0, (expiresIn || 3600) - 60) * 1000
  };
  saveInkwellsSession(session);

  // Dieselbe Anmeldung auch gegenüber Firebase gültig machen. Bewusst ohne
  // await: schlägt es fehl, funktioniert das Dashboard ganz normal weiter,
  // nur eben ohne geteilte Dokumente.
  if (idToken) {
    if (seiteHatFreigabeModul()) linkFirebaseIdentity(providerId, idToken, rawNonce);
    else merkeKennungFuerSpaeter(providerId, idToken, rawNonce);
  }

  return session;
}

/* ══════════════════════════════════════════════════════════════════════
   DER NACHWEIS FÜR FIREBASE REIST MIT INS DASHBOARD

   >>> Gemeldet: „auf dem iPhone kann ich Hefte nicht freigeben, obwohl
   ich mit Google angemeldet bin“ <<<
   Google leitet nach der Anmeldung auf die STARTSEITE zurück, und dort
   ist js/share.js gar nicht eingebunden. linkFirebaseIdentity() wartete
   also auf ein Modul, das nie kam – und die Seite sprang ohnehin sofort
   ins Dashboard weiter. Firebase lernte den Nutzer nie kennen, und das
   Freigabe-Fenster sagte „melde dich an“, obwohl man es war. Das galt
   in jedem Browser; aufgefallen ist es auf dem iPhone, wo keine ältere
   Firebase-Sitzung von früher mehr herumlag.

   Das ID-Token wird deshalb für den Seitenwechsel aufgehoben und auf der
   ersten Seite eingelöst, die das Modul hat. sessionStorage, weil es
   nur diesen einen Wechsel überleben soll – Google lässt es ohnehin nach
   einer Stunde verfallen.
   ══════════════════════════════════════════════════════════════════════ */
const INKWELLS_PENDING_ID_KEY = 'inkwells_pending_identity';
let _kennungWirdHergestellt = null;

function seiteHatFreigabeModul() {
  return !!document.querySelector('script[src*="share.js"]');
}

function merkeKennungFuerSpaeter(providerId, idToken, rawNonce) {
  try {
    sessionStorage.setItem(INKWELLS_PENDING_ID_KEY,
      JSON.stringify({ providerId, idToken, rawNonce: rawNonce || '' }));
  } catch (e) { /* ohne Speicher: dann eben ohne geteilte Dokumente */ }
}

function loeseGemerkteKennungEin() {
  if (!seiteHatFreigabeModul()) return;
  let wartend = null;
  try { wartend = JSON.parse(sessionStorage.getItem(INKWELLS_PENDING_ID_KEY) || 'null'); }
  catch (e) { wartend = null; }
  try { sessionStorage.removeItem(INKWELLS_PENDING_ID_KEY); } catch (e) { /* egal */ }
  if (!wartend || !wartend.idToken) return;
  _kennungWirdHergestellt = linkFirebaseIdentity(wartend.providerId, wartend.idToken, wartend.rawNonce);
}

document.addEventListener('DOMContentLoaded', loeseGemerkteKennungEin);

/* ── Firebase-Kennung ─────────────────────────────────────────────────
   js/share.js ist ein ES-Modul und meldet sich über das Ereignis
   "inkwells-share-ready". Auf Seiten ohne dieses Modul passiert hier
   schlicht nichts.
   ─────────────────────────────────────────────────────────────────── */

function whenInkwellsShareReady(timeoutMs = 15000) {
  if (window.InkwellsShare) return Promise.resolve(window.InkwellsShare);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SHARE_OFFLINE')), timeoutMs);
    document.addEventListener('inkwells-share-ready', () => {
      clearTimeout(timer);
      if (window.InkwellsShare) resolve(window.InkwellsShare);
      else reject(new Error('SHARE_OFFLINE'));
    }, { once: true });
  });
}

async function linkFirebaseIdentity(providerId, idToken, rawNonce) {
  try {
    const api = await whenInkwellsShareReady();
    await api.signInWithProviderToken({ provider: providerId, idToken, rawNonce });
    console.log('[Auth] Firebase-Kennung hergestellt:', api.currentIdentity()?.email || '?');

    // Freigaben, die noch der anonymen Gerätekennung gehören, dem Konto
    // zuschlagen – sonst ließen sie sich hier nicht mehr aufheben.
    try {
      const raw = JSON.parse(localStorage.getItem('inkwells_shares') || '{}');
      const ids = Object.values(raw || {}).map(e => e?.shareId).filter(Boolean);
      const claimed = await api.claimOwnShares(ids);
      if (claimed > 0) console.log('[Auth]', claimed, 'Freigabe(n) übernommen');
    } catch (e) { /* Merkliste kaputt – nicht schlimm */ }

    document.dispatchEvent(new CustomEvent('inkwells-identity-changed'));
    return true;
  } catch (err) {
    console.warn('[Auth] Firebase-Anmeldung fehlgeschlagen:', err?.message || err);
    return false;
  }
}

/**
 * Ist die Firebase-Kennung nutzbar? Sie hält sich von selbst über
 * Seitenwechsel hinweg; erst wenn sie fehlt, muss neu angemeldet werden.
 */
async function inkwellsIdentityReady() {
  try {
    // Wird der Nachweis von der Anmeldung gerade eingelöst? Erst abwarten
    if (_kennungWirdHergestellt) await _kennungWirdHergestellt;
    const api = await whenInkwellsShareReady(8000);
    await api.whenIdentityReady();
    if (!api.hasRealIdentity()) return null;

    /* >>> Kennt Firebase noch jemand ANDEREN? <<<
       Eine Sitzung, die von einem früheren Konto stehen geblieben ist,
       würde die geteilten Dokumente dauerhaft unter der alten Adresse
       suchen. Sie wird weggeräumt; die Anmeldung mit der richtigen
       Adresse holt linkFirebaseIdentity() danach nach. */
    const known = api.currentIdentity();
    const wanted = api.normalizeEmail(getRememberedEmail() || '');
    if (wanted && known.email !== wanted) {
      console.warn('[Auth] Firebase kennt noch', known.email, '– erwartet wird', wanted);
      try { await api.signOutIdentity(); } catch (e) { /* ohne Netz: beim nächsten Mal */ }
      return null;
    }

    return known;
  } catch (err) {
    return null;
  }
}

/* ── Die Adminsitzung endet mit der Adminseite ────────────────────────
   Wer sich in der Verwaltung anmeldet und danach zurück auf die Website
   geht, war dort weiterhin Admin: Beiträge und Antworten ließen sich
   löschen und alles Geschriebene ging unter „Inkwells Team" hinaus. Das
   war nie beabsichtigt – die Werkzeuge gehören in die Verwaltung.

   Abgemeldet wird beim BETRETEN jeder anderen Seite, nicht beim Verlassen
   der Adminseite: ein Fenster, das zugemacht wird, kommt nicht mehr dazu,
   und ein „beforeunload" darf ohnehin nichts mehr abwarten.

   Nicht zu verwechseln mit inkwellsAdminSignOut() weiter unten: das räumt
   beim ausdrücklichen Abmelden auf und fragt deshalb nicht erst nach.
   Hier MUSS gefragt werden – sonst würde ein ganz normal angemeldeter
   Nutzer mit hinausgeworfen.

   >>> Warum das die Firebase-Sitzung als Ganzes trifft <<<
   Forum und Freigaben teilen sich EINE Anmeldung (js/firebase.js und
   js/share.js starten dieselbe Anwendung). Das Adminkonto hat die
   Google- bzw. Microsoft-Kennung also schon beim Anmelden verdrängt;
   hier bleibt danach schlicht keine übrig. Für die geteilten Dokumente
   heißt das: einmal neu bei Google bzw. Microsoft anmelden.
   ─────────────────────────────────────────────────────────────────── */

/* Läuft, sobald die Frage geklärt ist. Wer wie die Community-Seite davon
   abhängt, ob moderiert werden darf, muss das abwarten – sonst zeichnet
   er seine Löschen-Knöpfe in der Lücke zwischen „noch angemeldet" und
   „abgemeldet". */
window.inkwellsAdminSessionEnded = Promise.resolve();

function endAdminSessionOutsideAdmin() {
  if (window.location.pathname.includes('/admin/')) return;

  const done = (weg) => console.log('[Admin] Außerhalb der Verwaltung abgemeldet über', weg);

  // Seiten mit dem Forum-Modul (Community, Datenschutz, Startseite)
  const viaForum = new Promise((resolve) => {
    if (window.InkwellsForum) return resolve(window.InkwellsForum);
    if (!document.querySelector('script[src*="firebase.js"]')) return resolve(null);
    document.addEventListener('inkwells-forum-ready',
      () => resolve(window.InkwellsForum || null), { once: true });
    setTimeout(() => resolve(null), 15000);
  }).then(async (api) => {
    if (!api?.adminReady) return false;
    if (!await api.adminReady()) return false;
    await inkwellsAdminSignOut();
    done('das Forum-Modul');
    return true;
  });

  /* Das Dashboard bindet js/firebase.js nicht ein, wohl aber js/share.js –
     und beide hängen an derselben Anmeldung. Deshalb dort dieser Weg. */
  const viaShare = viaForum.then(async (schonErledigt) => {
    if (schonErledigt) return;
    if (!document.querySelector('script[src*="share.js"]')) return;

    const api = await whenInkwellsShareReady(8000);
    await api.whenIdentityReady();
    const me = api.currentIdentity();
    if (!me || me.email !== api.normalizeEmail(ADMIN_EMAIL)) return;

    await api.signOutIdentity();
    document.body.dataset.inkwellsAdmin = 'no';
    done('das Freigabe-Modul');
  });

  window.inkwellsAdminSessionEnded = viaShare.catch(err => {
    console.warn('[Admin] Abmelden übersprungen:', err?.message || err);
  });
}

document.addEventListener('DOMContentLoaded', endAdminSessionOutsideAdmin);

/**
 * Sorgt für ein gültiges Token. Gibt die Sitzung zurück oder null, wenn
 * eine echte Neuanmeldung nötig ist. Mehrfachaufrufe teilen sich den Vorgang.
 */
async function ensureFreshToken(minRemainingMs = 5 * 60 * 1000) {
  const current = getInkwellsSession();
  if (current && current.expiry - Date.now() > minRemainingMs) return current;

  if (_refreshPromise) return _refreshPromise;

  const providerId = getActiveProviderId();
  const provider = getCloudProvider(providerId);
  const hint = current?.email || getRememberedEmail();
  const storedRefresh = localStorage.getItem(INKWELLS_REFRESH_KEY) || '';

  _refreshPromise = (async () => {
    try {
      // Microsoft: über das Refresh-Token
      if (provider.refresh && storedRefresh) {
        const tokens = await provider.refresh(storedRefresh);
        if (tokens?.accessToken) {
          const session = await applyTokens(providerId, tokens);
          console.log('[Auth] OneDrive-Sitzung still erneuert');
          return session;
        }
      }

      // Google: über den Identity-Dienst
      if (providerId === 'google') {
        const client = await getTokenClient();
        if (!client) return current || null;

        const response = await requestToken(client, '', hint);
        const session = await applyTokens('google', {
          accessToken: response.access_token,
          expiresIn: parseInt(response.expires_in || '3600', 10)
        });
        console.log('[Auth] Google-Token still erneuert');
        return session;
      }

      return getInkwellsSession();
    } catch (err) {
      console.warn('[Auth] Stille Erneuerung nicht möglich:', err.message);
      return getInkwellsSession();
    } finally {
      _refreshPromise = null;
    }
  })();

  return _refreshPromise;
}

/* ── Anmeldung ────────────────────────────────────────────────────── */

// Eigene Domain der Website (siehe website/CNAME). Wird nur gebraucht, wenn
// die Seite ohne echte Herkunftsadresse geöffnet wurde – etwa per Doppelklick
// auf die HTML-Datei. Im Normalbetrieb ergibt sie sich aus der Adresszeile.
const INKWELLS_SITE_URL = 'https://inkwells.eu/';

function inkwellsLoginRedirectUri() {
  if (!window.location.origin || window.location.origin === 'null' || window.location.protocol === 'file:') {
    return INKWELLS_SITE_URL;
  }
  // Der Login läuft immer über die Startseite, damit je Anbieter nur EINE
  // Weiterleitungs-Adresse hinterlegt werden muss.
  const path = window.location.pathname;
  const root = path.replace(/(?:(?:de|en|it)\/)?(?:(?:dashboard|community|datenschutz)\/?)?$/, '');
  return window.location.origin + (root.endsWith('/') ? root : root + '/');
}

/**
 * Startet die Anmeldung.
 * @param {string} [returnTo] Ziel nach erfolgreicher Anmeldung
 * @param {string} [providerId] 'google' | 'microsoft'
 */
async function startCloudLogin(returnTo, providerId) {
  const id = providerId || getActiveProviderId();

  if (!cloudProviderIsConfigured(id)) {
    alert(`Zugangsdaten für ${getCloudProvider(id).label} fehlen. `
      + 'Bitte in website/js/config.js eintragen (Anleitung: CLOUD_SETUP.md).');
    return;
  }

  // Anbieter merken, damit die Rückleitung weiß, wer geantwortet hat
  localStorage.setItem(INKWELLS_PROVIDER_KEY, id);

  const provider = getCloudProvider(id);
  const redirectUri = inkwellsLoginRedirectUri();

  /* Google lief hier früher ohne Seitenwechsel über den Identity-Dienst.
     Der gibt aber nur ein Zugriffstoken heraus, kein ID-Token – und ohne
     das kennt Firebase den Nutzer nicht. Die erste Anmeldung geht deshalb
     jetzt über die Weiterleitung; die stille Erneuerung danach läuft
     weiterhin über den Identity-Dienst (ensureFreshToken). */

  const url = await provider.buildAuthUrl(redirectUri, {
    // Zurück geht es über die Startseite ohne Sprache, danach wieder in die Sprache von hier
    state: (window.location.pathname.match(/^\/(?:de|en|it)\//)?.[0].slice(1) ?? '') + (returnTo || 'dashboard/'),
    loginHint: getRememberedEmail()
  });
  window.location.href = url;
}

// Alter Name, damit bestehende Aufrufe weiterlaufen
function startGoogleLogin(returnTo) {
  return startCloudLogin(returnTo, 'google');
}

/**
 * Verarbeitet die Rückleitung des Anmeldedienstes.
 * Liefert true, wenn eine Rückleitung erkannt und behandelt wurde.
 */
async function handleCloudCallback() {
  const providerId = getActiveProviderId();
  const provider = getCloudProvider(providerId);

  const params = provider.readCallback();
  if (!params) return false;

  const error = params.get('error');
  const state = params.get('state') || '';

  // Adresszeile sofort säubern
  history.replaceState({}, document.title, window.location.pathname);

  if (error) {
    console.error(`${provider.label} OAuth error:`, error, params.get('error_description') || '');
    alert(error === 'access_denied'
      ? 'Anmeldung abgebrochen.'
      : `Anmeldung bei ${provider.label} fehlgeschlagen: ${params.get('error_description') || error}`);
    return true;
  }

  try {
    const tokens = await provider.completeAuth(params);
    if (!tokens?.accessToken) throw new Error('Kein Zugriffstoken erhalten');

    await applyTokens(providerId, tokens);
    window.location.replace(state || 'dashboard/');
  } catch (err) {
    console.error('OAuth processing error:', err);
    alert(`Anmeldung bei ${provider.label} fehlgeschlagen: ${err.message}`);
  }

  return true;
}

// Alter Name
function handleGoogleCallback() {
  return handleCloudCallback();
}

/* ── Abmelden ──────────────────────────────────────────────────────
   >>> Warum das Abmelden zwei Sitzungen beenden muss <<<

   Die Anmeldung bei Google bzw. Microsoft und die des Adminkontos bei
   Firebase sind zwei völlig getrennte Dinge. Firebase bewahrt seine
   Sitzung im Browser auf und überlebt damit jedes Neuladen, auch ein
   hartes. Wer sich abgemeldet hatte, konnte deshalb weiterhin Beiträge
   löschen und schrieb weiter unter „Inkwells Team" – der einzige Weg
   hinaus war das Logo im Adminbereich, und darauf kommt niemand.

   js/firebase.js wird dafür bei Bedarf geholt: die meisten Seiten binden
   es gar nicht ein, und dann gibt es auch keine Adminsitzung zu beenden.
   ─────────────────────────────────────────────────────────────────── */

async function inkwellsAdminSignOut() {
  try {
    const module = await import(INKWELLS_SCRIPT_DIR + 'firebase.js');
    const api = module.default || window.InkwellsForum;
    if (api?.adminSignOut) await api.adminSignOut();
    document.body.dataset.inkwellsAdmin = 'no';
  } catch (err) {
    console.warn('[Inkwells] Adminsitzung nicht beendet:', err?.message || err);
  }
}

function inkwellsLogout() {
  const session = getInkwellsSession();
  const providerId = getActiveProviderId();
  clearInkwellsSession();

  // Zugriff zurückziehen – nur Google bietet dafür einen Endpunkt
  if (providerId === 'google' && session?.accessToken) {
    fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(session.accessToken)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      mode: 'no-cors'
    }).catch(() => {});
  }

  /* >>> Abmelden muss ZWEI Firebase-Sitzungen beenden <<<
     Beide sind von der Anmeldung bei Google bzw. Microsoft unabhängig und
     überleben jedes Neuladen, auch ein hartes:

       · die Kennung für geteilte Dokumente. Blieb sie stehen, wurden sie
         danach weiter unter der ALTEN Adresse gesucht – auch nachdem man
         sich längst mit einer anderen angemeldet hatte.
       · die Adminsitzung, siehe inkwellsAdminSignOut(). Blieb sie stehen,
         konnte man weiter Beiträge löschen und schrieb weiter unter
         „Inkwells Team".

     Gibt ein Promise zurück, auf das der Aufrufer warten MUSS, bevor er
     die Seite wechselt: sonst schneidet die Navigation das Abmelden ab
     und beide Sitzungen bleiben doch stehen. */
  const identityOut = whenInkwellsShareReady(3000)
    .then(api => api.signOutIdentity())
    .then(() => document.dispatchEvent(new CustomEvent('inkwells-identity-changed')))
    .catch(err => console.warn('[Auth] Firebase-Abmeldung übersprungen:', err?.message || err));

  return Promise.all([identityOut, inkwellsAdminSignOut()]).then(() => {});
}

/* ── Navigation / Sprachmenü ──────────────────────────────────────── */

function toggleMobileLangMenu(event) {
  if (event) event.stopPropagation();
  const dropdown = document.getElementById('lang-dropdown-mobile');
  if (!dropdown) return;
  const isShown = dropdown.style.display === 'block';
  dropdown.style.display = isShown ? 'none' : 'block';
}

document.addEventListener('click', (event) => {
  const dropdown = document.getElementById('lang-dropdown-mobile');
  const btn = document.getElementById('lang-btn-mobile');
  if (dropdown && btn && !dropdown.contains(event.target) && event.target !== btn && !btn.contains(event.target)) {
    dropdown.style.display = 'none';
  }
});

// Zustand des Login-/Dashboard-Buttons in der Navigationsleiste
function checkCommonAuth(isLandingPage = false, relativePathToRoot = './') {
  // Ein abgelaufenes Token ist kein Abmelden – siehe isInkwellsKnown
  const loggedIn = isInkwellsKnown();
  const isDashboard = window.location.pathname.includes('/dashboard/');

  const btnOpenLogin = document.getElementById('btn-open-login');
  if (!btnOpenLogin) return;

  const span = btnOpenLogin.querySelector('span');
  const userIcon = btnOpenLogin.querySelector('.nav-icon-user');
  const homeIcon = btnOpenLogin.querySelector('.nav-icon-home');

  /* Das Adminkonto hat kein Dashboard: es gehört zu keinem Google- oder
     Microsoft-Konto und hat deshalb auch keine Notizbücher in der Cloud.
     Statt eines Verweises, der ins Leere führt, führt der Knopf zurück in
     die Verwaltung. Gesetzt wird das Kennzeichen von js/admin.js, sobald
     Firebase die Anmeldung bestätigt hat. */
  if (document.body.dataset.inkwellsAdmin === 'yes') {
    if (span) {
      span.textContent = window.t ? t('admin_page_title') : 'Verwaltung';
      span.removeAttribute('data-i18n');
    }
    if (userIcon) userIcon.style.display = 'inline-block';
    if (homeIcon) homeIcon.style.display = 'none';

    btnOpenLogin.onclick = (e) => {
      e.preventDefault();
      window.location.href = relativePathToRoot + 'admin/';
    };
    return;
  }

  if (loggedIn) {
    if (isDashboard) {
      if (span) {
        span.textContent = window.t ? t('dash_home', 'Startseite') : 'Startseite';
        span.setAttribute('data-i18n', 'dash_home');
      }
      if (userIcon) userIcon.style.display = 'none';
      if (homeIcon) homeIcon.style.display = 'inline-block';

      btnOpenLogin.onclick = (e) => {
        e.preventDefault();
        window.location.href = relativePathToRoot + '?home=true';
      };
    } else {
      if (span) {
        span.textContent = 'Dashboard';
        span.removeAttribute('data-i18n');
      }
      if (userIcon) userIcon.style.display = 'inline-block';
      if (homeIcon) homeIcon.style.display = 'none';

      btnOpenLogin.onclick = (e) => {
        e.preventDefault();
        window.location.href = `${relativePathToRoot}dashboard/`;
      };
    }
  } else {
    if (span) span.textContent = (window.t ? t('nav_login') : null) || 'Anmelden';
    if (userIcon) userIcon.style.display = 'inline-block';
    if (homeIcon) homeIcon.style.display = 'none';

    if (isLandingPage) {
      btnOpenLogin.onclick = null; // Startseite öffnet das Modal selbst
    } else {
      btnOpenLogin.onclick = (e) => {
        e.preventDefault();
        window.location.href = `${relativePathToRoot}?login=true`;
      };
    }
  }
}

function _inkwellsNavContext() {
  const path = window.location.pathname;
  const isSub = path.includes('/dashboard/') || path.includes('/community/') || path.includes('/datenschutz/');
  return { rel: isSub ? '../' : './', isLanding: !isSub };
}

if (typeof addLangChangeListener === 'function') {
  addLangChangeListener(() => {
    const { rel, isLanding } = _inkwellsNavContext();
    checkCommonAuth(isLanding, rel);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const { rel, isLanding } = _inkwellsNavContext();
  checkCommonAuth(isLanding, rel);
});
