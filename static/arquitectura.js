// Página de arquitectura: recorrido de los datos por capa y nube, y guía de metodologías.
// Los textos y las tablas están en `arch` de content/*.json. Una celda que empieza con "!" tiene un problema; con "+", es nueva o ya se corrigió.
{
const {tour: T, guide: G} = JSON.parse(document.getElementById('i18n-arq').textContent);
const $ = id => document.getElementById(id);
const el = (tag, props) => Object.assign(document.createElement(tag), props);
const MARK = {'!': 'cell-bad', '+': 'cell-ok'};

function cell(text) {
  const cls = MARK[text[0]];
  return el('td', {textContent: cls ? text.slice(1) : text, className: cls || ''});
}
function row(cells) {
  const tr = el('tr');
  tr.append(...cells);
  return tr;
}
function fillTable(table, {th, rows}) {
  const head = el('thead'), body = el('tbody');
  head.append(row(th.map(t => el('th', {scope: 'col', textContent: t}))));
  body.append(...rows.map(r => row(r.map(cell))));
  table.replaceChildren(head, body);
}
const press = (buttons, current) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === current));

// ---------- Recorrido ----------
const last = T.stages.length - 1;
let cloud = 0, stage = 0;

const clouds = T.clouds.map((name, i) => el('button', {type: 'button', textContent: name, onclick: () => {
  cloud = i;
  render();
  track('arq_cloud', {cloud: name});
}}));
$('arq-cloud').append(...clouds);
const steps = [...$('arq-stages').querySelectorAll('button')];

function render() {
  const s = T.stages[stage];
  press(clouds, cloud);
  press(steps, stage);
  steps.forEach((b, i) => b.classList.toggle('done', i < stage));
  $('arq-t').textContent = `${stage + 1}. ${s.t}`;
  $('arq-d').textContent = s.d;
  $('arq-tools').replaceChildren(...s.tools[cloud].map(t => el('span', {textContent: t})));
  fillTable($('arq-table'), s);
  $('arq-prev').disabled = stage === 0;
  $('arq-next').disabled = stage === last;
}
function go(i) {
  stage = Math.min(last, Math.max(0, i));
  render();
  steps[stage].scrollIntoView({block: 'nearest', inline: 'center'});
  track('arq_stage', {stage: T.stages[stage].t});
}
steps.forEach((b, i) => b.addEventListener('click', () => go(i)));
$('arq-prev').addEventListener('click', () => go(stage - 1));
$('arq-next').addEventListener('click', () => go(stage + 1));
render();

// ---------- Metodologías ----------
const topics = [...$('met-topics').querySelectorAll('button')];

function showView(topic, i, buttons) {
  const v = topic.views[i];
  press(buttons, i);
  $('met-note').textContent = v.note;
  fillTable($('met-table'), v);
}
function showTopic(i) {
  const t = G.topics[i];
  press(topics, i);
  $('met-t').textContent = t.t;
  $('met-d').textContent = t.d;
  $('met-when').textContent = t.when;
  $('met-how').replaceChildren(...t.l.map(x => el('li', {textContent: x})));
  $('met-ref').hidden = !t.ref;
  if (t.ref) Object.assign($('met-ref').querySelector('a'), {textContent: t.ref[0], href: t.ref[1]});
  const views = t.views.map((v, k) => el('button', {type: 'button', textContent: v.n, onclick: () => {
    showView(t, k, views);
    track('arq_view', {topic: t.t, view: v.n});
  }}));
  $('met-views').replaceChildren(...views);
  showView(t, 0, views);
}
topics.forEach((b, i) => b.addEventListener('click', () => {
  showTopic(i);
  b.scrollIntoView({block: 'nearest', inline: 'center'});
  track('arq_topic', {topic: G.topics[i].t});
}));
showTopic(0);
}
