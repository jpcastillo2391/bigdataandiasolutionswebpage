// Asistente con IA: ventana flotante en todas las páginas y chat fijo en IA generativa. Con SITE.asistenteUrl conversa con el modelo de asistente/;
// sin ella responde con los textos predefinidos de `bot.kb`.
{
const url = SITE.asistenteUrl.replace(/\/+$/, '');
const {bot: B, lang} = JSON.parse(document.getElementById('i18n-bot').textContent);
const log = document.getElementById('log'), form = document.getElementById('ask'), input = document.getElementById('q');
const chips = document.getElementById('chips'), send = form.querySelector('button');
const human = document.getElementById('bot-human');
const TURNS = 6, TIMEOUT = 45000, KEY = 'asistente', MAX_SAVED = 40;

// La conversación sigue al cambiar de página y se borra al cerrar la pestaña del navegador.
function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}
const history = load(); // [{role, content, sources?}]
function remember(question, {answer, sources}) {
  history.push({role: 'user', content: question}, {role: 'assistant', content: answer, sources});
  history.splice(0, history.length - MAX_SAVED);
  try { sessionStorage.setItem(KEY, JSON.stringify(history)); } catch {}
}

const bottom = () => { log.scrollTop = log.scrollHeight; };
function add(who, text) {
  const el = Object.assign(document.createElement('div'), {className: `msg ${who}`, textContent: text});
  log.append(el);
  bottom();
  return el;
}
function cite(el, sources) {
  if (sources?.length) el.append(Object.assign(document.createElement('small'), {textContent: `${B.source}: ${sources.join(', ')}`}));
}
// Quien pasa a WhatsApp no repite su pregunta: va en el mensaje, que puede editar antes de enviarlo.
const handoff = question => { human.href = SITE.waLink(`${B.wa}\n${B.wa_q}: ${question}`); };

const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function canned(question) {
  const q = norm(question);
  let best = B.fallback, score = 0;
  for (const [keys, answer] of B.kb) {
    const s = keys.filter(k => q.includes(norm(k))).length;
    if (s > score) { score = s; best = answer; }
  }
  return new Promise(ok => setTimeout(ok, 650, {answer: best, sources: []}));
}

async function live(question) {
  const turns = [...history, {role: 'user', content: question}].slice(-TURNS).map(({role, content}) => ({role, content}));
  const res = await fetch(`${url}/chat`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({messages: turns, lang}),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (res.status === 429) return {error: B.busy};
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

let waiting = false;
async function ask(question, origen = 'escrita') {
  question = question.trim();
  if (!question || waiting) return;
  waiting = send.disabled = true;
  add('me', question);
  handoff(question);
  const el = add('bot typing', '…');
  track('asistente_pregunta', {origen, pagina: document.body.dataset.page}); // nunca el texto: puede traer datos personales
  let reply;
  try { reply = await (url ? live(question) : canned(question)); }
  catch (err) { console.error('Asistente:', err); reply = {error: B.down}; }
  el.classList.remove('typing');
  el.textContent = reply.error || reply.answer;
  cite(el, reply.sources);
  if (!reply.error) remember(question, reply);
  bottom();
  waiting = send.disabled = false;
}

if (url) document.getElementById('bot-note').textContent = B.note_ai;
add('bot', B.hello);
for (const {role, content, sources} of history) cite(add(role === 'user' ? 'me' : 'bot', content), sources);
const lastQuestion = history.findLast(m => m.role === 'user');
if (lastQuestion) handoff(lastQuestion.content);
// Sugerencias en una sola fila desplazable: no le quitan alto a la conversación.
chips.append(...B.chips.map(text => Object.assign(document.createElement('button'), {type: 'button', textContent: text, onclick: () => ask(text, 'sugerida')})));
form.addEventListener('submit', e => { e.preventDefault(); if (waiting) return; ask(input.value); input.value = ''; });

// ---------- Botón flotante ----------
const chat = document.getElementById('asistente'), launcher = document.querySelector('.bot-float');
if (chat.classList.contains('chat-float')) {
  const setOpen = open => {
    chat.hidden = !open;
    launcher.setAttribute('aria-expanded', open);
    if (!open) { input.blur(); launcher.focus(); return; } // en móvil el botón está oculto mientras se escribe
    bottom();
    // En pantallas táctiles el foco abriría el teclado y taparía la conversación.
    if (matchMedia('(hover: hover)').matches) input.focus();
    track('asistente_abrir', {pagina: document.body.dataset.page});
  };
  launcher.addEventListener('click', () => setOpen(true));
  chat.querySelector('.chat-x').addEventListener('click', () => setOpen(false));
  chat.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });

  // El teclado del teléfono tapa lo fijado abajo: la ventana sube lo que él ocupa.
  const vv = window.visualViewport;
  const fit = () => {
    const covered = vv.scale === 1 ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
    chat.style.setProperty('--kb', `${Math.round(covered)}px`);
  };
  for (const type of ['resize', 'scroll']) vv?.addEventListener(type, fit);
} else {
  // Con el chat de la página a la vista, el botón sobra y taparía el formulario.
  new IntersectionObserver(([e]) => { launcher.hidden = e.isIntersecting; }).observe(chat);
}
}
