// Asistente con IA de la web: un modelo abierto en Workers AI que responde con los documentos del panel.
//
//   POST /chat               público  {messages: [{role, content}], lang} -> {answer, sources}
//   GET  /                   panel para subir documentos, escribir instrucciones y leer lo que preguntan
//   /api/*                   panel; requiere la clave (Authorization: Bearer …)
//
// En KV: `vec:<id>` vectores (metadatos: nombre, fragmentos, fecha) · `txt:<id>` textos · `instrucciones`
// · `preg:<orden>:<id>` lo que preguntan los visitantes: {date, question, answer, sources, lang}.
// El plan gratis da 10 ms de CPU por solicitud, por eso el panel divide el documento y lo envía por lotes.
import panel from './panel.html';
import {quantize, topK} from './busqueda.js';
import {systemPrompt} from './prompt.js';

const EMBEDDINGS = '@cf/baai/bge-m3';
const MAX_QUESTION = 600, MAX_TURNS = 6, PASSAGES = 5;
const MAX_BATCH = 16, MAX_CHUNK = 2000, MAX_FILE = 10e6, MAX_INSTRUCTIONS = 4000;
const MIN_PASSWORD = 12;
const QUESTIONS_PAGE = 30, QUESTION_TTL = 365 * 24 * 3600; // segundos: se borran solas al año

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const check = (ok, status, message) => { if (!ok) throw new HttpError(status, message); };
const body = async request => {
  try { return await request.json(); } catch { throw new HttpError(400, 'JSON inválido'); }
};
const clientIp = request => request.headers.get('CF-Connecting-IP') || 'local';

async function embed(env, text) {
  const {data} = await env.AI.run(EMBEDDINGS, {text, truncate_inputs: true});
  return data;
}

// ---------- Chat ----------
function readConversation({messages}) {
  check(Array.isArray(messages) && messages.length, 400, 'Falta la pregunta');
  const turns = messages.slice(-MAX_TURNS).map(m => {
    check(['user', 'assistant'].includes(m?.role) && typeof m.content === 'string', 400, 'Mensaje inválido');
    return {role: m.role, content: m.content.trim().slice(0, m.role === 'user' ? MAX_QUESTION : 1500)};
  });
  while (turns[0]?.role === 'assistant') turns.shift(); // el modelo espera que empiece el visitante
  check(turns.at(-1)?.role === 'user' && turns.at(-1).content, 400, 'Falta la pregunta');
  return turns;
}

async function findPassages(env, turns) {
  const {keys} = await env.KV.list({prefix: 'vec:'});
  if (!keys.length) return [];
  // Las dos últimas preguntas juntas: así "¿y cuánto tarda?" se busca con su contexto.
  const question = turns.filter(t => t.role === 'user').slice(-2).map(t => t.content).join('\n');
  const [[query], ...buffers] = await Promise.all([
    embed(env, [question]),
    ...keys.map(k => env.KV.get(k.name, 'arrayBuffer')),
  ]);
  // Un documento recién borrado puede seguir en la lista unos segundos.
  const docs = keys.map((k, i) => ({id: k.name.slice(4), name: k.metadata.name, vectors: new Int8Array(buffers[i] ?? 0)}));
  const hits = topK(query, docs, PASSAGES);
  const ids = [...new Set(hits.map(h => docs[h.doc].id))];
  const texts = new Map(await Promise.all(ids.map(async id => [id, await env.KV.get(`txt:${id}`, 'json')])));
  return hits
    .map(h => ({name: docs[h.doc].name, text: texts.get(docs[h.doc].id)?.[h.chunk]}))
    .filter(p => p.text);
}

/** Cambia las citas [n] del modelo por la lista de documentos que de verdad usó. */
function citeSources(text, passages) {
  const sources = new Set();
  const answer = text.replace(/\s*\[(\d+(?:\s*,\s*\d+)*)\]/g, (_, nums) => {
    for (const n of nums.split(',')) if (passages[n - 1]) sources.add(passages[n - 1].name);
    return '';
  }).trim();
  return {answer, sources: [...sources]};
}

/** Guarda la pregunta sin IP ni otro dato del visitante. Un fallo al guardar no afecta la respuesta. */
async function saveQuestion(env, record) {
  const now = Date.now();
  // KV lista en orden alfabético: con la fecha invertida, lo más reciente sale primero.
  const key = `preg:${String(1e13 - now).padStart(13, '0')}:${crypto.randomUUID()}`;
  try {
    await env.KV.put(key, JSON.stringify({date: new Date(now).toISOString(), ...record}), {expirationTtl: QUESTION_TTL});
  } catch (err) { console.error('Guardar pregunta:', err); }
}

async function chat(request, env, ctx) {
  const {success} = await env.LIMITE_CHAT.limit({key: clientIp(request)});
  check(success, 429, 'Demasiadas preguntas seguidas');
  const input = await body(request);
  const turns = readConversation(input);
  // Solo lo que llega desde la web; las pruebas del panel no se guardan.
  const save = reply => {
    if (fromSite(request, env)) ctx.waitUntil(saveQuestion(env, {question: turns.at(-1).content, lang: input.lang === 'en' ? 'en' : 'es', ...reply}));
  };
  let reply;
  try {
    reply = await answer(env, turns, input.lang);
  } catch (err) {
    save({answer: '', sources: []}); // sin respuesta también interesa: es un cliente que se quedó esperando
    throw err;
  }
  save(reply);
  return Response.json(reply);
}

async function answer(env, turns, lang) {
  const [passages, instructions] = await Promise.all([findPassages(env, turns), env.KV.get('instrucciones')]);
  const result = await env.AI.run(env.MODELO, {
    messages: [{role: 'system', content: systemPrompt({instructions, passages, lang})}, ...turns],
    max_completion_tokens: 500,
    temperature: 0.2,
    chat_template_kwargs: {enable_thinking: false}, // sin razonamiento previo: más rápido y gasta menos cuota
  });
  const text = result.choices?.[0]?.message?.content;
  check(text, 502, 'El modelo no respondió');
  return citeSources(text, passages);
}

// ---------- Panel ----------
async function authorize(request, env) {
  check(env.CLAVE_PANEL?.length >= MIN_PASSWORD, 503, `Falta el secreto CLAVE_PANEL (mínimo ${MIN_PASSWORD} caracteres)`);
  const {success} = await env.LIMITE_PANEL.limit({key: clientIp(request)});
  check(success, 429, 'Demasiados intentos; espere un minuto');
  // Se comparan los hashes en tiempo constante para no revelar la clave por el tiempo de respuesta.
  const digest = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const [a, b] = await Promise.all([digest(given), digest(env.CLAVE_PANEL)]);
  check(a.reduce((diff, x, i) => diff | x ^ b[i], 0) === 0, 401, 'Clave incorrecta');
}

const api = {
  async 'GET /api/estado'(_, env) {
    const [{keys}, instructions] = await Promise.all([env.KV.list({prefix: 'vec:'}), env.KV.get('instrucciones')]);
    return Response.json({model: env.MODELO, instructions: instructions || '', docs: keys.map(k => ({id: k.name.slice(4), ...k.metadata}))});
  },
  async 'PUT /api/instrucciones'(request, env) {
    const {text} = await body(request);
    check(typeof text === 'string' && text.length <= MAX_INSTRUCTIONS, 400, `Máximo ${MAX_INSTRUCTIONS} caracteres`);
    await env.KV.put('instrucciones', text.trim());
    return Response.json({ok: true});
  },
  // Archivo (PDF, Word, Excel…) -> texto
  async 'POST /api/convertir'(request, env) {
    const file = (await request.formData()).get('file');
    check(file instanceof File && file.size <= MAX_FILE, 400, `Archivo inválido o mayor de ${MAX_FILE / 1e6} MB`);
    const result = await env.AI.toMarkdown({name: file.name, blob: file});
    check(result.format !== 'error', 422, `No se pudo leer ${file.name}: ${result.error}`);
    return Response.json({text: result.data});
  },
  // Lote de fragmentos -> vectores int8 seguidos
  async 'POST /api/vectores'(request, env) {
    const {texts} = await body(request);
    check(Array.isArray(texts) && texts.length && texts.length <= MAX_BATCH
      && texts.every(t => typeof t === 'string' && t && t.length <= MAX_CHUNK), 400, 'Lote inválido');
    return new Response(quantize(await embed(env, texts)));
  },
  async 'POST /api/documentos'(request, env) {
    const form = await request.formData();
    const name = String(form.get('name') || '').trim().slice(0, 120), chunks = Number(form.get('chunks'));
    const texts = form.get('texts'), vectors = form.get('vectors');
    check(name && chunks > 0 && texts instanceof File && vectors instanceof File, 400, 'Documento incompleto');
    const id = crypto.randomUUID();
    // Los vectores van al final: mientras no existan, el chat no ve el documento.
    await env.KV.put(`txt:${id}`, await texts.arrayBuffer());
    await env.KV.put(`vec:${id}`, await vectors.arrayBuffer(), {metadata: {name, chunks, date: new Date().toISOString()}});
    return Response.json({id});
  },
  async 'DELETE /api/documentos'(request, env) {
    const id = new URL(request.url).searchParams.get('id');
    check(id, 400, 'Falta el documento');
    await Promise.all([env.KV.delete(`vec:${id}`), env.KV.delete(`txt:${id}`)]);
    return Response.json({ok: true});
  },
  // De la más reciente a la más antigua, por páginas.
  async 'GET /api/preguntas'(request, env) {
    const cursor = new URL(request.url).searchParams.get('cursor');
    const page = await env.KV.list({prefix: 'preg:', limit: QUESTIONS_PAGE, cursor});
    const items = await Promise.all(page.keys.map(async ({name}) => ({id: name, ...await env.KV.get(name, 'json')})));
    return Response.json({items: items.filter(q => q.question), cursor: page.list_complete ? null : page.cursor});
  },
  async 'DELETE /api/preguntas'(request, env) {
    const id = new URL(request.url).searchParams.get('id');
    check(id?.startsWith('preg:'), 400, 'Falta la pregunta');
    await env.KV.delete(id);
    return Response.json({ok: true});
  },
};

// ---------- Rutas ----------
async function route(request, env, ctx) {
  const key = `${request.method} ${new URL(request.url).pathname}`;
  if (key === 'POST /chat') return chat(request, env, ctx);
  if (key === 'GET /') {
    return new Response(panel, {headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'X-Robots-Tag': 'noindex',
    }});
  }
  check(Object.hasOwn(api, key), 404, 'No existe');
  await authorize(request, env);
  return api[key](request, env);
}

const fromSite = (request, env) => env.ORIGENES.split(',').some(o => o.trim() === request.headers.get('Origin'));

function corsHeaders(request, env) {
  if (new URL(request.url).pathname !== '/chat' || !fromSite(request, env)) return {Vary: 'Origin'};
  return {'Access-Control-Allow-Origin': request.headers.get('Origin'), 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin'};
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    let response;
    try {
      response = await route(request, env, ctx);
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(err);
      // Lo inesperado suele ser la cuota diaria agotada; el detalle queda en los registros de Cloudflare.
      response = err instanceof HttpError
        ? Response.json({error: err.message}, {status: err.status})
        : Response.json({error: 'La IA no está disponible en este momento'}, {status: 503});
    }
    for (const [k, v] of Object.entries(cors)) response.headers.set(k, v);
    return response;
  },
};
