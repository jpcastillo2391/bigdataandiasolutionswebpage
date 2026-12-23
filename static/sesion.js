// Sesión con Google: botón de acceso en el encabezado y, al entrar, la foto con el menú para salir.
// La sesión dura hasta que la persona la cierra. Los datos se guardan en Firestore (colección `usuarios`).
{
const KEY = 'gUser';
const who = document.getElementById('who'), menu = who.querySelector('details'), slot = who.querySelector('.who-btn');
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
let user = read(); // copia en memoria: si el almacenamiento está bloqueado, la sesión vive mientras dure la página

window.Session = {
  get: () => user,
  set(u) {
    user = u;
    try { u ? localStorage.setItem(KEY, JSON.stringify(u)) : localStorage.removeItem(KEY); } catch {}
    changed();
  },
  // Agrega datos solo si sigue conectada la misma persona (pudo salir mientras respondía el servidor).
  patch(email, data) { if (user?.email === email) Session.set({...user, ...data}); },
  signOut() {
    window.google?.accounts?.id.disableAutoSelect();
    Session.set(null);
  },
  // Dibuja el botón oficial de Google en `el`. Devuelve false si no se pudo cargar.
  async button(el, options) {
    if (!SITE.googleClientId) return false;
    try { await loadGoogle(); } catch (err) { console.warn('Google Sign-In:', err); return false; }
    google.accounts.id.renderButton(el, {theme: 'filled_black', shape: 'pill', locale: document.documentElement.lang, ...options});
    return true;
  },
};

// ---------- Google Identity Services ----------
let loading = null;
const loadGoogle = () => loading ??= new Promise((ok, fail) => {
  document.head.append(Object.assign(document.createElement('script'), {
    src: 'https://accounts.google.com/gsi/client', async: true,
    onload: ok, onerror: () => { loading = null; fail(new Error('no se pudo cargar')); },
  }));
}).then(() => google.accounts.id.initialize({client_id: SITE.googleClientId, callback: signedIn}));

function decodeJwt(token) {
  const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))));
}

async function signedIn({credential}) {
  const p = decodeJwt(credential);
  Session.set({name: p.name, given_name: p.given_name, email: p.email, picture: p.picture, email_verified: !!p.email_verified});
  track('login', {method: 'Google'});
  if (!DB.enabled) return;
  // Si Firebase falla, la persona sigue conectada; solo no queda registrada ni como correo verificado.
  try {
    const {isNew, ...auth} = await DB.signIn(credential);
    Session.patch(p.email, auth);
    await DB.saveUser({correo: auth.email, nombre: (p.name || '').slice(0, 200), foto: (p.picture || '').slice(0, 1000),
      idioma: document.documentElement.lang}, auth, isNew);
  } catch (err) { console.error('Registro de usuario:', err); }
}

// ---------- Encabezado ----------
const compact = matchMedia('(max-width: 1500px)'); // sin espacio para el texto: solo la "G"
async function drawButton() {
  if (user) return;
  slot.replaceChildren();
  const small = compact.matches;
  who.hidden = !(await Session.button(slot, {size: 'medium', ...(small ? {type: 'icon', shape: 'circle'} : {text: 'signin'})})) && !user;
}

function changed() {
  who.dataset.on = !!user;
  slot.hidden = !!user;
  menu.hidden = !user;
  menu.open = false;
  if (user) {
    who.hidden = false;
    const initial = Object.assign(document.createElement('b'), {textContent: (user.given_name || user.name || user.email || '?')[0].toUpperCase()});
    const summary = menu.querySelector('summary');
    summary.replaceChildren(initial);
    if (user.picture) {
      const img = Object.assign(document.createElement('img'), {alt: '', referrerPolicy: 'no-referrer', src: user.picture});
      img.addEventListener('error', () => summary.replaceChildren(initial));
      summary.replaceChildren(img);
    }
    menu.querySelector('.who-name').textContent = user.name || '';
    menu.querySelector('.who-mail').textContent = user.email || '';
  } else drawButton();
  document.dispatchEvent(new Event('sessionchange'));
}

menu.querySelector('button').addEventListener('click', () => Session.signOut());
document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
});
compact.addEventListener('change', drawButton);
// Entrar o salir en una pestaña se refleja en las demás.
addEventListener('storage', e => { if (e.key === KEY) { user = read(); changed(); } });
changed();
}
