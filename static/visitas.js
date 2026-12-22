// Registro de visitas: sesión, IP, ubicación aproximada y dispositivo (colección `sesiones`),
// y su vínculo con cada cotización (colección `vinculos`). Se configura con `visitas` en config.js.
{
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), b => b.toString(16).padStart(2, '0')).join('');
// El almacenamiento puede estar bloqueado (modo privado, políticas del navegador): nunca debe romper la página.
const store = area => ({
  get(k) { try { return window[area].getItem(k); } catch { return null; } },
  set(k, v) { try { window[area].setItem(k, v); } catch {} },
  del(k) { try { window[area].removeItem(k); } catch {} },
});
const local = store('localStorage'), tab = store('sessionStorage');

const bar = document.getElementById('visit-note');
const enabled = !!(SITE.visitas && DB.enabled) && !/bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent);

// ---------- Permiso ----------
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
// En Europa la ley exige aceptar antes de registrar; en el resto se registra sin mostrar el aviso,
// y "Privacidad", en el pie, explica qué se guarda y permite rechazarlo.
const inEurope = /^(Europe|Arctic)\/|^Atlantic\/(Azores|Canary|Faroe|Madeira|Reykjavik)$/.test(timeZone);
const mustAsk = SITE.visitas === 'consentimiento' || inEurope;
const YES = 'si-2'; // súbalo si se registra algo nuevo: quien aceptó antes debe volver a decidir
const choice = () => local.get('visitas'); // YES | 'no' | null
const permitted = () => !navigator.globalPrivacyControl && (choice() === YES || (!mustAsk && choice() !== 'no'));
const allowed = () => enabled && permitted();

// ---------- Datos de la sesión ----------
// GeoJS (https://www.geojs.io) devuelve la IP pública y la ciudad estimada. No pide permiso de GPS.
async function locate() {
  try {
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', {signal: AbortSignal.timeout(5000), referrerPolicy: 'no-referrer'});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('Ubicación:', err); // p. ej. un bloqueador de anuncios: la sesión se guarda sin IP
    return {};
  }
}

async function device() {
  const ua = navigator.userAgent, hints = navigator.userAgentData;
  const {model = '', platformVersion = ''} = await hints?.getHighEntropyValues?.(['model', 'platformVersion']).catch(() => ({})) ?? {};
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // iPadOS se presenta como Mac
  const android = /Android/.test(ua);
  const sistema = iPad ? 'iPadOS'
    : /iPhone|iPod/.test(ua) ? 'iOS'
    : android ? 'Android'
    // El user agent dice "Windows NT 10.0" también en Windows 11; solo platformVersion los distingue.
    : /Windows/.test(ua) ? (platformVersion ? `Windows ${parseInt(platformVersion, 10) >= 13 ? 11 : 10}` : 'Windows')
    : /CrOS/.test(ua) ? 'ChromeOS'
    : /Macintosh/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux' : 'Otro';
  // El orden importa: Edge, Opera y Samsung también dicen "Chrome", y Chrome también dice "Safari".
  const [navegador] = [['Edge', /Edg/], ['Opera', /OPR\//], ['Samsung Internet', /SamsungBrowser/], ['Firefox', /Firefox|FxiOS/],
    ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/]].find(([, re]) => re.test(ua)) || ['Otro'];
  return {
    dispositivo: iPad || (android && !/Mobile/.test(ua)) ? 'tablet' : android || /iPhone|iPod/.test(ua) ? 'movil' : 'computadora',
    sistema, navegador, modelo: model.slice(0, 100),
    pantalla: `${screen.width}x${screen.height}`,
    agente: ua.slice(0, 400),
  };
}

function origin() {
  const utm = new URLSearchParams(location.search).get('utm_source');
  if (utm) return utm.slice(0, 200);
  try {
    const ref = new URL(document.referrer);
    return ref.host === location.host ? '' : ref.host.slice(0, 200);
  } catch { return ''; } // entrada directa: referrer vacío
}

// ---------- Registro ----------
// `visitante` identifica al navegador entre visitas; `sesion`, a esta pestaña mientras siga abierta.
function identify() {
  let visitante = local.get('visitante'), sesion = tab.get('sesion');
  if (!visitante) local.set('visitante', visitante = uid());
  if (!sesion) {
    tab.set('sesion', sesion = uid());
    tab.set('origen', origin());
    tab.set('entrada', location.pathname.slice(0, 200));
    local.set('visitas_n', Math.min((Number(local.get('visitas_n')) || 0) + 1, 1e6));
  }
  return {visitante, sesion};
}

async function register() {
  const {visitante, sesion} = identify();
  if (tab.get('sesion_ok')) return;
  const [geo, dev] = await Promise.all([locate(), device()]);
  if (!allowed()) return; // rechazó mientras se consultaba la ubicación
  const visita = Number(local.get('visitas_n')) || 1;
  const cut = (v, max) => String(v ?? '').slice(0, max);
  tab.set('sesion_ok', '1'); // antes de escribir: el envío termina aunque se cambie de página
  try {
    await DB.saveSession(sesion, {
      visitante, visita, recurrente: visita > 1,
      ip: cut(geo.ip, 45), pais: cut(geo.country, 100), region: cut(geo.region, 100), ciudad: cut(geo.city, 100),
      proveedor: cut(geo.organization_name, 200), zona: cut(timeZone, 60),
      ...dev,
      idioma: cut(navigator.language, 35), origen: tab.get('origen') || '', entrada: tab.get('entrada') || '/',
    });
  } catch (err) {
    tab.del('sesion_ok');
    throw err;
  }
}

let ready = null;
const start = () => { ready ??= register().catch(err => console.error('Registro de visita:', err)); };

window.Visit = Object.freeze({
  enabled, allowed,
  // Sesión ya guardada, o null si no hay permiso o no se pudo registrar.
  async session() {
    if (!allowed()) return null;
    start();
    await ready;
    if (!tab.get('sesion_ok') || !allowed()) return null;
    return {...identify(), visita: Number(local.get('visitas_n')) || 1, mensaje: tab.get('mensaje') || ''};
  },
  // Liga una cotización ya guardada con la sesión desde la que se envió.
  async link(mensaje) {
    if (!allowed()) return;
    tab.set('mensaje', mensaje);
    const s = await Visit.session();
    if (s) await DB.linkLead(mensaje, {sesion: s.sesion, visitante: s.visitante});
  },
});

// ---------- Aviso y Analytics ----------
if (!enabled || permitted()) startAnalytics();
if (enabled) {
  const [yes, no] = bar.querySelectorAll('button');
  const decide = value => {
    local.set('visitas', value);
    bar.hidden = true;
    window[`ga-disable-${SITE.gaId}`] = value === 'no';
    if (value === YES) { startAnalytics(); return start(); }
    ['visitante', 'visitas_n'].forEach(local.del);
    ['sesion', 'sesion_ok', 'origen', 'entrada', 'mensaje', 'actividad'].forEach(tab.del);
    ready = null;
  };
  yes.addEventListener('click', () => decide(YES));
  no.addEventListener('click', () => decide('no'));
  const open = document.getElementById('visit-open');
  open.hidden = false;
  open.addEventListener('click', () => { bar.hidden = false; bar.querySelector('details').open = true; yes.focus(); });
  bar.hidden = !mustAsk || [YES, 'no'].includes(choice()) || !!navigator.globalPrivacyControl;
  if (allowed()) start();
}
}
