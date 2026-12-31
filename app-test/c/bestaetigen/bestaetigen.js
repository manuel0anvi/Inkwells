/* Microsoft at Firebase (the same as firebase_page in src/account.rs): sharing needs an identity there, and one from
   Microsoft counts only if Firebase itself began the sign-in. It does so in a window, which needs a tap here. The token
   of that session goes back to the app, which checks it at Google. */
import { initializeApp, initializeAuth, inMemoryPersistence, browserPopupRedirectResolver, OAuthProvider, GoogleAuthProvider, signInWithPopup, linkWithCredential } from '../../../lib/firebase/kern.js';

const TEXTE = {
  de: { titel: 'Geteilte Hefte mit Microsoft', text: 'Damit du mit deinem Microsoft-Konto teilen und geteilte Hefte öffnen kannst, bestätigt Firebase (Google) die Anmeldung einmal selbst. Danach bleibt sie bestehen.', ja: 'Mit Microsoft bestätigen', zurueck: 'Zurück zu Inkwells', google: 'Diese Adresse ist bei Inkwells schon über Google angemeldet. Bestätige einmal mit Google – danach gehören beide Wege zu einem Konto.', jaGoogle: 'Mit Google bestätigen', zu: 'Das Fenster wurde geschlossen. Noch einmal versuchen?', blockiert: 'Der Browser hat das Anmeldefenster blockiert. Erlaube Pop-ups für inkwells.eu und versuche es noch einmal.', fehler: 'Das hat nicht geklappt:' },
  en: { titel: 'Shared notebooks with Microsoft', text: 'So that you can share and open shared notebooks with your Microsoft account, Firebase (Google) confirms the sign-in once itself. After that it stays.', ja: 'Confirm with Microsoft', zurueck: 'Back to Inkwells', google: 'This address is already signed in to Inkwells through Google. Confirm once with Google – after that both ways belong to one account.', jaGoogle: 'Confirm with Google', zu: 'The window was closed. Try again?', blockiert: 'The browser blocked the sign-in window. Allow pop-ups for inkwells.eu and try again.', fehler: 'That did not work:' },
  it: { titel: 'Quaderni condivisi con Microsoft', text: 'Per condividere e aprire quaderni condivisi con il tuo account Microsoft, Firebase (Google) conferma l’accesso una volta. Poi resta valido.', ja: 'Conferma con Microsoft', zurueck: 'Torna a Inkwells', google: 'Questo indirizzo è già collegato a Inkwells tramite Google. Conferma una volta con Google – poi entrambi gli accessi appartengono a un solo account.', jaGoogle: 'Conferma con Google', zu: 'La finestra è stata chiusa. Riprovare?', blockiert: 'Il browser ha bloccato la finestra di accesso. Consenti i pop-up per inkwells.eu e riprova.', fehler: 'Non ha funzionato:' },
};
const sprache = ['de', 'en', 'it'].find(s => (navigator.language || 'en').toLowerCase().startsWith(s)) || 'en';
const T = TEXTE[sprache], $ = id => document.getElementById(id);
document.documentElement.lang = sprache;
for (const id of ['titel', 'text', 'ja', 'zurueck']) $(id).textContent = T[id];
const wer = new URLSearchParams(location.search).get('wer') || '';
history.replaceState(null, '', location.pathname);
const heim = () => location.replace('../');
$('zurueck').onclick = heim;

// An app of its own name: the website's sign-in on this device stays as it is. Kept in memory only: on an iPad the window
// is a tab that hides this page, and Firebase refuses its database on a hidden page ("Database is closing/hidden").
const auth = initializeAuth(initializeApp({ apiKey: 'AIzaSyDUoA5cET9qRoMEdi3K9hItLY7HkVL23z8', authDomain: 'inkwell-53ab9.firebaseapp.com', projectId: 'inkwell-53ab9' }, 'inkwells-app'), { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
let wartet = null;
const fertig = user => { sessionStorage.setItem('inkwells-test-c_bestaetigt', user.refreshToken); heim(); };
$('ja').onclick = async () => {
  $('ja').disabled = true;
  try {
    if (!wartet) {
      const m = new OAuthProvider('microsoft.com');
      m.addScope('email');
      m.setCustomParameters({ tenant: 'consumers', ...(wer && { login_hint: wer }) });
      fertig((await signInWithPopup(auth, m)).user);
    } else {
      const g = new GoogleAuthProvider();
      g.addScope('email');
      if (wartet.email) g.setCustomParameters({ login_hint: wartet.email });
      const { user } = await signInWithPopup(auth, g);
      // Both ways one account; without it sharing works all the same
      if (wartet.cred) await linkWithCredential(user, wartet.cred).catch(() => {});
      fertig(auth.currentUser);
    }
  } catch (e) {
    $('ja').disabled = false;
    const code = e?.code || '';
    if (code === 'auth/account-exists-with-different-credential') {
      wartet = { cred: OAuthProvider.credentialFromError(e), email: e.customData?.email || wer };
      $('text').textContent = T.google;
      $('ja').textContent = T.jaGoogle;
    } else {
      $('text').textContent = /popup-closed|cancelled-popup/.test(code) ? T.zu : code === 'auth/popup-blocked' ? T.blockiert : `${T.fehler} ${code || e?.message || ''}`;
    }
  }
};
