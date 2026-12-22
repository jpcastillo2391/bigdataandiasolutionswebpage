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

// Guarda un documento; la fecha (`creado`) la pone el servidor, no el reloj del visitante.
function write(collection, id, data, {token, createOnly = false, stamp = 'creado'} = {}) {
  const root = `projects/${FB.projectId}/databases/(default)/documents`;
  return post(`https://firestore.googleapis.com/v1/${root}:commit`, {
    writes: [{
      update: {
        name: `${root}/${collection}/${id}`,
        fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toValue(v)])),
      },
      updateTransforms: [{fieldPath: stamp, setToServerValue: 'REQUEST_TIME'}],
      ...(createOnly ? {currentDocument: {exists: false}} : {}),
    }],
  // text/plain evita la consulta previa de CORS, que se pierde si la persona ya está saliendo de la página.
  }, {token, type: 'text/plain'});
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
    return {token: r.idToken, tokenExp: Date.now() + (Number(r.expiresIn) - 60) * 1000};
  },
  // Devuelve el id del mensaje guardado.
  async saveLead(lead) {
    const s = Session.get();
    const token = s?.tokenExp > Date.now() && s.email === lead.correo ? s.token : null;
    // Sin sesión vigente no se puede demostrar que el correo es suyo, y las reglas lo rechazarían.
    const id = newId();
    await write('mensajes', id, {...lead, verificado: !!token}, {token, createOnly: true});
    return id;
  },
  saveSession: (id, data) => write('sesiones', id, data, {createOnly: true}),
  // Se reescribe completa conforme avanza la sesión.
  saveActivity: (id, data) => write('actividad', id, data, {stamp: 'actualizado'}),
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
