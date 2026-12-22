// Base de datos (Firestore), sesión verificada (Firebase Auth) y newsletter.
// Usa las API REST con fetch, sin SDK. La seguridad está en firestore.rules: el público solo puede escribir, nunca leer.
{
const FB = SITE.firebase;
const enabled = !!(FB.projectId && FB.apiKey);

const post = async (url, body, {token, type = 'application/json'} = {}) => {
  const res = await fetch(`${url}?key=${encodeURIComponent(FB.apiKey)}`, {
    method: 'POST',
    keepalive: true, // el envío termina aunque el visitante salga de la página (p. ej. hacia WhatsApp)
    headers: {'Content-Type': type, ...(token ? {Authorization: `Bearer ${token}`} : {})},
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
  return data;
};

// Valores JS -> formato tipado de Firestore.
const toValue = v => Array.isArray(v) ? {arrayValue: {values: v.map(toValue)}}
  : typeof v === 'boolean' ? {booleanValue: v}
  : Number.isInteger(v) ? {integerValue: String(v)}
  : {stringValue: String(v ?? '')};
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), b => b.toString(16).padStart(2, '0')).join('');

// Guarda un documento. `set` son valores que calcula el servidor (fechas y contadores), no el reloj del visitante.
const NOW = {now: true};
function write(collection, id, data, {token, createOnly = false, merge = false, set = {creado: NOW}} = {}) {
  const root = `projects/${FB.projectId}/databases/(default)/documents`;
  return post(`https://firestore.googleapis.com/v1/${root}:commit`, {
    writes: [{
      update: {
        name: `${root}/${collection}/${id}`,
        fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toValue(v)])),
      },
      updateTransforms: Object.entries(set).map(([fieldPath, v]) => v === NOW
        ? {fieldPath, setToServerValue: 'REQUEST_TIME'}
        : {fieldPath, increment: toValue(v.increment)}),
      ...(merge ? {updateMask: {fieldPaths: Object.keys(data)}} : {}),
      ...(createOnly || merge ? {currentDocument: {exists: merge}} : {}),
    }],
  // text/plain evita la consulta previa de CORS, que se pierde si la persona ya está saliendo de la página.
  }, {token, type: 'text/plain'});
}

// La sesión de Firebase dura una hora; con `refresh` se renueva sin pedir que la persona vuelva a entrar.
const tokens = (token, refresh, seconds) => ({token, refresh, tokenExp: Date.now() + (Number(seconds) - 60) * 1000});
async function freshToken() {
  const s = Session.get();
  if (!s?.token) return null;
  if (s.tokenExp > Date.now()) return s.token;
  try {
    const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(FB.apiKey)}`, {
      method: 'POST', body: new URLSearchParams({grant_type: 'refresh_token', refresh_token: s.refresh}),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const r = await res.json();
    Session.patch(s.email, tokens(r.id_token, r.refresh_token, r.expires_in));
    return r.id_token;
  } catch (err) { console.warn('Renovación de sesión:', err); return null; }
}

window.DB = Object.freeze({
  enabled,
  // Cambia la credencial de Google por una sesión de Firebase (el usuario queda en Authentication > Users).
  async signIn(credential) {
    const r = await post('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp', {
      requestUri: 'http://localhost', // valor fijo del SDK oficial al usar id_token; no depende del dominio del sitio
      postBody: new URLSearchParams({id_token: credential, providerId: 'google.com'}).toString(),
      returnSecureToken: true,
    });
    return {uid: r.localId, email: r.email, isNew: !!r.isNewUser, ...tokens(r.idToken, r.refreshToken, r.expiresIn)};
  },
  // Ficha de quien inicia sesión: el id es el de Authentication. `creado` queda fijo; cada acceso suma uno.
  async saveUser(data, {uid, token}, isNew) {
    const create = () => write('usuarios', uid, data, {token, createOnly: true, set: {creado: NOW, ultimoAcceso: NOW, accesos: {increment: 1}}});
    const update = () => write('usuarios', uid, data, {token, merge: true, set: {ultimoAcceso: NOW, accesos: {increment: 1}}});
    // isNew puede no coincidir con la ficha (p. ej. entró antes de que existiera la colección): se intenta lo otro.
    const [first, second] = isNew ? [create, update] : [update, create];
    try { await first(); } catch { await second(); }
  },
  // Devuelve el id del mensaje guardado.
  async saveLead(lead) {
    const token = Session.get()?.email === lead.correo ? await freshToken() : null;
    // Sin sesión vigente no se puede demostrar que el correo es suyo, y las reglas lo rechazarían.
    const id = newId();
    await write('mensajes', id, {...lead, verificado: !!token}, {token, createOnly: true});
    return id;
  },
  saveSession: (id, data) => write('sesiones', id, data, {createOnly: true}),
  // Se reescribe completa conforme avanza la sesión.
  saveActivity: (id, data) => write('actividad', id, data, {set: {actualizado: NOW}}),
  // Mismo id que el mensaje: de una cotización se llega directo a su vínculo.
  linkLead: (mensaje, data) => write('vinculos', mensaje, {mensaje, ...data}, {createOnly: true}),
  // El correo es el id: suscribirse dos veces no duplica ni revela si ya estaba en la lista.
  subscribe(email, idioma) {
    const correo = email.trim().toLowerCase();
    return write('newsletter', correo, {correo, idioma, pagina: location.pathname.slice(0, 200)});
  },
});

// ---------- Newsletter (pie de página) ----------
const box = document.getElementById('news');
if (box && enabled) {
  box.hidden = false;
  const form = box.querySelector('form'), input = form.elements.correo;
  const btn = form.querySelector('button'), msg = box.querySelector('[role=status]');
  const say = (key, bad = false) => { msg.textContent = box.dataset[key]; msg.classList.toggle('bad', bad); };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (form.elements._honey.value) return;
    // Mismo formato que exige firestore.rules (más estricto que type=email).
    if (!/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(input.value.trim())) { say('invalid', true); input.focus(); return; }
    btn.disabled = true;
    try {
      await DB.subscribe(input.value, document.documentElement.lang);
      track('newsletter_signup');
      form.reset(); say('ok');
    } catch (err) {
      console.error('Newsletter:', err);
      say('fail', true);
    } finally { btn.disabled = false; }
  });
}
}
