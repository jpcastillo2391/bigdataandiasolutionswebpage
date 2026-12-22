// Asistente de la Demo y de la página de IA. Con SITE.asistenteUrl conversa con el modelo de asistente/;
// sin ella responde con los textos predefinidos de `bot.kb`.
{
const box = document.getElementById('asistente');
const url = SITE.asistenteUrl.replace(/\/+$/, '');
if (url || !('liveOnly' in box.dataset)) {
  box.hidden = false;
  const {bot: B, lang} = JSON.parse(document.getElementById('i18n-bot').textContent);
  const log = document.getElementById('log'), form = document.getElementById('ask'), input = document.getElementById('q');
  const chips = document.getElementById('chips'), send = form.querySelector('button');
  const TURNS = 6, TIMEOUT = 45000;
  const history = []; // solo vive en la página: la conversación no se guarda

  const bottom = () => { log.scrollTop = log.scrollHeight; };
  function add(who, text) {
    const el = Object.assign(document.createElement('div'), {className: `msg ${who}`, textContent: text});
    log.append(el);
    bottom();
    return el;
  }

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
    const res = await fetch(`${url}/chat`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({messages: [...history, {role: 'user', content: question}].slice(-TURNS), lang}),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (res.status === 429) return {error: B.busy};
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reply = await res.json();
    history.push({role: 'user', content: question}, {role: 'assistant', content: reply.answer});
    return reply;
  }

  let waiting = false;
  async function ask(question) {
    question = question.trim();
    if (!question || waiting) return;
    waiting = send.disabled = true;
    add('me', question);
    const el = add('bot typing', '…');
    track('demo_bot_question');
    let reply;
    try { reply = await (url ? live(question) : canned(question)); }
    catch (err) { console.error('Asistente:', err); reply = {error: B.down}; }
    el.classList.remove('typing');
    el.textContent = reply.error || reply.answer;
    if (reply.sources?.length) el.append(Object.assign(document.createElement('small'), {textContent: `${B.source}: ${reply.sources.join(', ')}`}));
    bottom();
    waiting = send.disabled = false;
  }

  if (url) document.getElementById('bot-note').textContent = B.note_ai;
  add('bot', B.hello);
  // Sugerencias en una sola fila desplazable: no le quitan alto a la conversación.
  chips.append(...B.chips.map(text => Object.assign(document.createElement('button'), {type: 'button', textContent: text, onclick: () => ask(text)})));
  form.addEventListener('submit', e => { e.preventDefault(); if (waiting) return; ask(input.value); input.value = ''; });
}
}
