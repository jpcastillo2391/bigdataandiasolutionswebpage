// Contacto: pestañas, Google Sign-In, envío de cotización (Web3Forms o FormSubmit), WhatsApp y Calendly.
{
const T = JSON.parse(document.getElementById('i18n').textContent);
const J = T.js;
const $ = id => document.getElementById(id);
const form = $('quote'), status = $('status'), send = $('send');
const esc = v => String(v).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const loadScript = src => new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), {src, async: true, onload: ok, onerror: fail})));

// ---------- Pestañas (#llamada abre la agenda) ----------
const tabs = {quote: [$('t-quote'), $('p-quote')], call: [$('t-call'), $('p-call')]};
let calLoaded = false;
function showTab(key) {
  for (const [k, [t, p]] of Object.entries(tabs)) { t.setAttribute('aria-selected', k === key); p.hidden = k !== key; }
  if (key === 'call') initCalendly();
}
$('t-quote').addEventListener('click', () => { history.replaceState(null, '', '#cotizacion'); showTab('quote'); });
$('t-call').addEventListener('click', () => { history.replaceState(null, '', '#llamada'); showTab('call'); });
addEventListener('hashchange', () => showTab(location.hash === '#llamada' ? 'call' : 'quote'));
showTab(location.hash === '#llamada' ? 'call' : 'quote');

// ---------- Servicio preseleccionado (?servicio=...) ----------
const pre = new URLSearchParams(location.search).get('servicio');
if (pre) form.querySelectorAll('[name=servicios]').forEach(ch => { ch.checked = ch.value === pre; });

// ---------- Google Sign-In ----------
function decodeJwt(token) {
  const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))));
}
function applyUser(u) {
  const on = !!u;
  $('signin-out').hidden = on; $('gbtn').hidden = on;
  $('signed').hidden = !on; $('signout').hidden = !on;
  $('correo').readOnly = on && !!u.email_verified;
  if (!on) return;
  $('s-pic').src = u.picture || ''; $('s-pic').hidden = !u.picture;
  $('s-name').textContent = u.name || '';
  $('s-mail').textContent = u.email || '';
  if (u.name) $('nombre').value = u.name;
  if (u.email) $('correo').value = u.email;
}
async function initGoogle() {
  if (!SITE.googleClientId) return;
  $('signin').hidden = false;
  applyUser(Session.get());
  try { await loadScript('https://accounts.google.com/gsi/client'); } catch { $('signin').hidden = true; return; }
  google.accounts.id.initialize({
    client_id: SITE.googleClientId,
    callback: async ({credential}) => {
      const p = decodeJwt(credential);
      const u = {name: p.name, given_name: p.given_name, email: p.email, picture: p.picture, email_verified: !!p.email_verified};
      Session.set(u); applyUser(u); track('login', {method: 'Google'});
      if (!DB.enabled) return;
      // Si Firebase falla, el visitante sigue pudiendo cotizar; solo se guarda sin la marca de verificado.
      try {
        const auth = await DB.signIn(credential);
        if (Session.get()?.email === u.email) Session.set({...u, ...auth});
      } catch (err) { console.error('Firebase Auth:', err); }
    },
  });
  google.accounts.id.renderButton($('gbtn'), {theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: T.lang});
}
$('signout').addEventListener('click', () => {
  try { google.accounts.id.disableAutoSelect(); } catch {}
  Session.set(null); applyUser(null); $('correo').value = '';
});
initGoogle();

// ---------- Formulario ----------
// Campos legibles comunes a ambos servicios.
function labeled(d) {
  const L = J.lbl;
  return {
    [L.name]: d.nombre, [L.company]: d.empresa, [L.role]: d.cargo, [L.email]: d.email,
    [L.verified]: d.verificado ? '✔' : '—', [L.phone]: d.telefono, [L.country]: d.pais,
    [L.services]: d.servicios.join(', '), [L.budget]: d.presupuesto, [L.when]: d.plazo,
    Detalle: d.detalle, Idioma: T.lang,
  };
}
const subjectOf = d => `${J.subject}: ${d.empresa}`;
const web3formsPayload = d => ({
  access_key: SITE.web3formsKey, subject: subjectOf(d), from_name: d.nombre, replyto: d.email,
  botcheck: form.elements._honey.value, ...labeled(d),
});
const formSubmitPayload = d => ({
  ...labeled(d),
  email: d.email, // FormSubmit necesita el campo "email" para la respuesta automática
  _subject: subjectOf(d), _replyto: d.email, _template: 'table', _captcha: 'false',
  _autoresponse: J.autoresponse.replace('{name}', d.nombre.split(' ')[0]),
  ...(SITE.ccEmails ? {_cc: SITE.ccEmails} : {}),
});
const show = (type, html) => { status.className = `status ${type}`; status.innerHTML = html; status.hidden = false; status.scrollIntoView({behavior: 'smooth', block: 'center'}); };
function collect() {
  const v = id => $(id).value.trim();
  return {
    nombre: v('nombre'), empresa: v('empresa'), email: v('correo'), telefono: v('telefono'),
    cargo: v('cargo'), pais: v('pais'), presupuesto: v('presupuesto'), plazo: v('plazo'), detalle: v('detalle'),
    servicios: [...form.querySelectorAll('[name=servicios]:checked')].map(ch => ch.value),
    verificado: !!Session.get()?.email_verified && Session.get()?.email === v('correo'),
  };
}
// Copia en la base de datos. No bloquea el envío: si falla, la cotización igual llega por correo o WhatsApp.
function saveLead(d, canal) {
  if (!DB.enabled) return;
  const {email, verificado, ...rest} = d;
  DB.saveLead({...rest, correo: email, canal, idioma: T.lang})
    .then(Visit.link) // aparte: si el vínculo falla, la cotización ya quedó guardada
    .catch(err => console.error('Base de datos:', err));
}
function validate(d, needEmail = true) {
  const e = [];
  if (!d.nombre) e.push(J.name);
  if (!d.empresa) e.push(J.company);
  if (needEmail && (!d.email || !$('correo').checkValidity())) e.push(J.email);
  if (!d.servicios.length) e.push(J.services);
  if (d.detalle.length < 20) e.push(J.detail);
  return e;
}
function asText(d) {
  const L = J.lbl;
  const lines = [
    J.title,
    `${L.name}: ${d.nombre}`, `${L.company}: ${d.empresa}`, d.cargo && `${L.role}: ${d.cargo}`,
    d.email && `${L.email}: ${d.email}${d.verificado ? ` (${L.verified})` : ''}`,
    d.telefono && `${L.phone}: ${d.telefono}`, d.pais && `${L.country}: ${d.pais}`,
    `${L.services}: ${d.servicios.join(', ')}`, `${L.budget}: ${d.presupuesto}`, `${L.when}: ${d.plazo}`,
  ].filter(Boolean);
  return `${lines.join('\n')}\n\n${d.detalle}`;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (form.elements._honey.value) return;
  const d = collect(), errs = validate(d);
  if (errs.length) return show('err', `${esc(J.missing)}: ${errs.map(esc).join(', ')}.`);
  saveLead(d, 'formulario');
  send.disabled = true; send.textContent = T.sending;
  try {
    const res = await fetch(SITE.formEndpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify(SITE.web3formsKey ? web3formsPayload(d) : formSubmitPayload(d)),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || String(body.success) === 'false') throw new Error(body.message || res.status);
    track('generate_lead', {method: 'form'});
    const keep = Session.get();
    form.reset(); applyUser(keep);
    show('ok', J.ok.replace('{name}', esc(d.nombre.split(' ')[0])) + bookingButton());
  } catch (err) {
    // El detalle del servidor (p. ej. "This form needs Activation") ayuda a diagnosticar.
    console.error('Envío de cotización:', err);
    const mail = `mailto:${SITE.email}?subject=${encodeURIComponent(`${J.subject}: ${d.empresa}`)}&body=${encodeURIComponent(asText(d))}`;
    const detail = err?.message ? `<br><small>${esc(err.message)}</small>` : '';
    show('err', J.fail.replace('{mail}', esc(mail)) + detail);
  } finally {
    send.disabled = false; send.textContent = T.send;
  }
});

$('wa').addEventListener('click', () => {
  const d = collect(), errs = validate(d, false);
  if (errs.length) return show('err', `${esc(J.missing)}: ${errs.map(esc).join(', ')}.`);
  saveLead(d, 'whatsapp');
  track('generate_lead', {method: 'whatsapp'});
  const a = Object.assign(document.createElement('a'), {href: SITE.waLink(asText(d)), target: '_blank', rel: 'noopener'});
  document.body.append(a); a.click(); a.remove();
});

// ---------- Agenda ----------
const bookingButton = () => SITE.bookingUrl
  ? `<div class="actions" style="margin:12px 0 0"><a class="btn btn-p" href="${esc(SITE.bookingUrl)}" target="_blank" rel="noopener" data-track-book>${esc(J.book)}</a></div>`
  : '';
document.querySelectorAll('[data-book]').forEach(a => {
  if (!SITE.bookingUrl) return;
  Object.assign(a, {href: SITE.bookingUrl, textContent: J.book, hidden: false});
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-book],[data-track-book]')) track('generate_lead', {method: 'booking'});
});

// ---------- Calendly ----------
async function initCalendly() {
  if (calLoaded) return;
  calLoaded = true;
  if (!SITE.calendlyUrl) { $('cal').hidden = true; $('cal-off').hidden = false; return; }
  const u = Session.get(), url = new URL(SITE.calendlyUrl);
  url.searchParams.set('hide_gdpr_banner', '1');
  url.searchParams.set('background_color', '0d1440');
  url.searchParams.set('text_color', 'eef1ff');
  url.searchParams.set('primary_color', 'b13bff');
  if (u?.name) url.searchParams.set('name', u.name);
  if (u?.email) url.searchParams.set('email', u.email);
  try {
    await loadScript('https://assets.calendly.com/assets/external/widget.js');
    Calendly.initInlineWidget({url: url.toString(), parentElement: $('cal')});
  } catch { $('cal').hidden = true; $('cal-off').hidden = false; }
}
addEventListener('message', e => {
  if (e.origin === 'https://calendly.com' && e.data?.event === 'calendly.event_scheduled') track('generate_lead', {method: 'calendly'});
});
}
