// Recibe la cotización (JSON) del sitio y la envía por correo vía Cloudflare Email Routing.
import { EmailMessage } from 'cloudflare:email';

const MAX_FIELD = 200, MAX_DETAIL = 5000;
const FIELDS = [
  ['nombre', 'Nombre'], ['empresa', 'Empresa'], ['cargo', 'Cargo'], ['email', 'Correo'],
  ['telefono', 'Teléfono'], ['pais', 'País'], ['servicios', 'Servicios'],
  ['presupuesto', 'Presupuesto'], ['plazo', 'Plazo'], ['idioma', 'Idioma'],
];
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

const clean = (v, max = MAX_FIELD) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const wrap = s => s.replace(/.{1,76}/g, '$&\r\n');
const encodeHeader = s => `=?UTF-8?B?${b64(s)}?=`;

function cors(origin, env) {
  const allowed = env.ALLOWED_ORIGINS.split(',').map(s => s.trim());
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function parse(body) {
  const d = Object.fromEntries(FIELDS.map(([k]) => [k, clean(Array.isArray(body[k]) ? body[k].join(', ') : body[k])]));
  d.detalle = String(body.detalle ?? '').trim().slice(0, MAX_DETAIL);
  d.verificado = body.verificado === true;
  const errors = [];
  if (!d.nombre) errors.push('nombre');
  if (!d.empresa) errors.push('empresa');
  if (!EMAIL_RE.test(d.email)) errors.push('email');
  if (!d.servicios) errors.push('servicios');
  if (d.detalle.length < 20) errors.push('detalle');
  return { d, errors };
}

function buildMime(env, to, d) {
  const lines = FIELDS.filter(([k]) => d[k]).map(([k, label]) =>
    `${label}: ${d[k]}${k === 'email' && d.verificado ? ' (verificado con Google)' : ''}`);
  const text = `${lines.join('\n')}\n\nDetalle:\n${d.detalle}\n`;
  return [
    `From: ${encodeHeader('Cotizaciones web')} <${env.FROM}>`,
    `To: ${to}`,
    `Reply-To: ${d.email}`,
    `Subject: ${encodeHeader(`Nueva cotización: ${d.empresa}`)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${env.FROM.split('@')[1]}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap(b64(text.replace(/\r?\n/g, '\r\n'))),
  ].join('\r\n');
}

export default {
  async fetch(req, env) {
    const headers = cors(req.headers.get('Origin'), env);
    const reply = (status, obj) => Response.json(obj, { status, headers });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return reply(405, { success: false, message: 'Method not allowed' });
    if (headers['Access-Control-Allow-Origin'] !== req.headers.get('Origin'))
      return reply(403, { success: false, message: 'Origin not allowed' });

    let body;
    try { body = await req.json(); } catch { return reply(400, { success: false, message: 'JSON inválido' }); }
    if (body._honey) return reply(200, { success: true }); // bot: fingir éxito

    const { d, errors } = parse(body);
    if (errors.length) return reply(422, { success: false, message: `Campos inválidos: ${errors.join(', ')}` });

    const recipients = (env.TO || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!recipients.length) return reply(500, { success: false, message: 'Destino no configurado' });

    try {
      await Promise.all(recipients.map(to => env.MAIL.send(new EmailMessage(env.FROM, to, buildMime(env, to, d)))));
    } catch (err) {
      console.error('send_email:', err);
      return reply(502, { success: false, message: 'No se pudo enviar el correo' });
    }
    return reply(200, { success: true });
  },
};
