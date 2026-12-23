// Recorrido de la arquitectura: los mismos datos en cada paso (fuentes -> consumo) y las herramientas de cada nube.
// Los textos y las tablas están en `arch.tour` de content/*.json. Una celda que empieza con "!" tiene un problema; con "+", ya se corrigió.
{
const T = JSON.parse(document.getElementById('i18n-arq').textContent);
const $ = id => document.getElementById(id);
const el = (tag, props) => Object.assign(document.createElement(tag), props);
const MARK = {'!': 'cell-bad', '+': 'cell-ok'};
const last = T.stages.length - 1;
let cloud = 0, stage = 0;

const clouds = T.clouds.map((name, i) => el('button', {type: 'button', textContent: name, onclick: () => {
  cloud = i;
  render();
  track('arq_cloud', {cloud: name});
}}));
$('arq-cloud').append(...clouds);
const steps = [...$('arq-stages').querySelectorAll('button')];

function cell(text) {
  const cls = MARK[text[0]];
  return el('td', {textContent: cls ? text.slice(1) : text, className: cls || ''});
}
function row(cells) {
  const tr = el('tr');
  tr.append(...cells);
  return tr;
}

function render() {
  const s = T.stages[stage];
  clouds.forEach((b, i) => b.setAttribute('aria-pressed', i === cloud));
  steps.forEach((b, i) => { b.setAttribute('aria-pressed', i === stage); b.classList.toggle('done', i < stage); });
  $('arq-t').textContent = `${stage + 1}. ${s.t}`;
  $('arq-d').textContent = s.d;
  $('arq-tools').replaceChildren(...s.tools[cloud].map(t => el('span', {textContent: t})));
  const head = el('thead'), body = el('tbody');
  head.append(row(s.th.map(t => el('th', {scope: 'col', textContent: t}))));
  body.append(...s.rows.map(r => row(r.map(cell))));
  $('arq-table').replaceChildren(head, body);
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
}
