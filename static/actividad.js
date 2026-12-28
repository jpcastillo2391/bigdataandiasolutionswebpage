// Actividad de cada sesión: páginas, servicios, clics, avance de la cotización y puntaje de interés.
// Se guarda en `actividad` con el mismo id que `sesiones`. Nunca guarda lo que la persona escribe.
{
const KEY = 'actividad';
const IDLE_MS = 60_000;      // sin mouse, teclado ni scroll durante este tiempo, el reloj se detiene
const FLUSH_MS = 1500;       // agrupa los clics seguidos en una sola escritura
const MIN_SERVICE_SEC = 3;   // menos que esto es pasar por encima, no interés

// ---------- Puntaje (0 a 100): ajuste aquí cuánto vale cada señal ----------
const scoreOf = (a, visits) => Math.min(100, Math.round(
  Math.min(20, a.segundos / 15)                                         // 5 minutos activos = 20
  + Math.min(15, Object.keys(a.paginas).length * 3)
  + Math.min(10, a.laboratorio * 3 + a.demo * 2)
  + (a.whatsapp ? 15 : 0) + (a.agenda ? 20 : 0) + (a.correo ? 10 : 0)
  + ({incompleta: 15, enviada: 60}[a.cotizacion] || 0)
  + (visits > 1 ? 10 : 0)));
const levelOf = score => score >= 60 ? 'alto' : score >= 30 ? 'medio' : 'bajo';

// ---------- Estado: vive en la pestaña y sobrevive al cambio de página ----------
const blank = () => ({
  segundos: 0, paginas: {}, servicios: {},
  whatsapp: 0, agenda: 0, correo: 0, laboratorio: 0, demo: 0,
  cotizacion: 'no', ultimo_campo: '', fuente: '', medio: '', campana: '',
});
function load() {
  try { return {...blank(), ...JSON.parse(sessionStorage.getItem(KEY) || '{}')}; } catch { return blank(); }
}
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

const page = document.body.dataset.page;
let state = load(), dirty = false, timer = 0, lastInput = Date.now(), entered = false;

// Todo cambio pasa por aquí: sin permiso no se mide nada y se olvida lo anterior.
function update(change, {soon = false} = {}) {
  if (!Visit.allowed()) { state = blank(); entered = dirty = false; return; }
  if (!entered) {
    entered = true;
    state.paginas[page] ??= 0;
    const q = new URLSearchParams(location.search);
    for (const [field, param] of [['fuente', 'utm_source'], ['medio', 'utm_medium'], ['campana', 'utm_campaign']]) {
      if (q.get(param)) state[field] = q.get(param).slice(0, 200);
    }
    const asked = page === 'contacto' && q.get('servicio');
    if (asked && knownServices.has(asked)) state.servicios[asked] = Math.max(MIN_SERVICE_SEC, state.servicios[asked] || 0);
  }
  change?.(state);
  dirty = true;
  save();
  if (soon) { clearTimeout(timer); timer = setTimeout(flush, FLUSH_MS); }
}
// El parámetro ?servicio= lo puede escribir cualquiera: solo cuentan los servicios que existen en el formulario.
const knownServices = new Set(Array.from(document.querySelectorAll('#quote [name=servicios]'), ch => ch.value));

const withTime = (times, min = 0) => Object.entries(times).filter(([, s]) => s >= min).map(([k, s]) => `${k} · ${s} s`);

async function flush() {
  clearTimeout(timer);
  if (!dirty) return;
  dirty = false;
  try {
    const session = await Visit.session();
    if (!session) { dirty = true; return; }
    const {visita, ...ids} = session;
    const puntaje = scoreOf(state, visita);
    await DB.saveActivity(ids.sesion, {
      ...state, visitante: ids.visitante, mensaje: ids.mensaje,
      paginas: withTime(state.paginas), // en el orden en que las vio
      servicios: withTime(Object.fromEntries(Object.entries(state.servicios).sort((a, b) => b[1] - a[1])), MIN_SERVICE_SEC),
      puntaje, nivel: levelOf(puntaje),
    });
  } catch (err) {
    dirty = true; // se reintenta en el siguiente envío
    console.error('Actividad:', err);
  }
}

if (Visit.enabled) {
  // ---------- Tiempo activo por página y por servicio ----------
  for (const type of ['pointermove', 'pointerdown', 'keydown', 'scroll']) {
    addEventListener(type, () => { lastInput = Date.now(); }, {passive: true, capture: true});
  }
  const touch = matchMedia('(hover: none)').matches;
  // Con mouse, el servicio que se está señalando; en pantallas táctiles, el que está al centro.
  const currentService = () => (touch
    ? document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('[data-service]')
    : document.querySelector('[data-service]:hover'))?.dataset.service;
  update();
  setInterval(() => {
    if (document.hidden || Date.now() - lastInput > IDLE_MS) return;
    update(s => {
      s.segundos++;
      s.paginas[page] = (s.paginas[page] || 0) + 1;
      const service = currentService();
      if (service) s.servicios[service] = (s.servicios[service] || 0) + 1;
    });
  }, 1000);

  // ---------- Clics y uso: se apoya en los eventos que el sitio ya envía a Analytics ----------
  const count = field => update(s => { s[field]++; }, {soon: true});
  const sent = () => update(s => { s.cotizacion = 'enviada'; s.ultimo_campo = ''; }, {soon: true});
  const analytics = window.track;
  window.track = (name, params = {}) => {
    analytics(name, params);
    if (name === 'whatsapp_click') count('whatsapp');
    else if (/^(ia_lab|arq)_/.test(name)) count('laboratorio');
    else if (name === 'asistente_pregunta') count('demo');
    else if (name === 'generate_lead') {
      if (params.method === 'form' || params.method === 'whatsapp') sent();
      else count('agenda'); // booking o calendly
    }
  };
  document.addEventListener('click', e => { if (e.target.closest('[data-mail]')) count('correo'); });

  // ---------- Cotización sin terminar: solo el nombre del campo, nunca su contenido ----------
  document.getElementById('quote')?.addEventListener('input', e => {
    const field = e.target.id || e.target.name;
    if (!field || field === '_honey' || state.cotizacion === 'enviada') return;
    if (state.cotizacion === 'incompleta' && state.ultimo_campo === field) return;
    update(s => { s.cotizacion = 'incompleta'; s.ultimo_campo = field; });
  });

  // Al salir o cambiar de pestaña; `pagehide` cubre los Safari que no avisan con visibilitychange.
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);
}
}
