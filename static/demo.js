// Demo: tablero directivo con datos ficticios + asistente con respuestas predefinidas.
{
const T = JSON.parse(document.getElementById('i18n').textContent);
const D = T.dash, B = T.bot;
const $ = id => document.getElementById(id);
const nf = new Intl.NumberFormat(T.lang === 'es' ? 'es-GT' : 'en-US', {maximumFractionDigits: 0});
// Eje compacto para pantallas angostas: 12000 -> 12k ("12 mil" no cabe en el margen).
const cf = {format: v => v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v)};
const pf = new Intl.NumberFormat(T.lang === 'es' ? 'es-GT' : 'en-US', {style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero'});

// ---------- Datos ficticios deterministas: 24 meses por región ----------
let seed = 42;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const SEASON = [.86, .82, .95, .97, 1.02, .98, 1.0, 1.03, .97, 1.04, 1.12, 1.30];
const REG = D.regions.map((name, i) => {
  const base = [420, 260, 230, 310][i], growth = [.012, .009, .015, .007][i];
  const sales = Array.from({length: 24}, (_, m) => base * (1 + growth) ** m * SEASON[m % 12] * (.94 + rnd() * .12));
  const mix = D.cats.map(() => .5 + rnd());
  return {name, sales, margin: [.34, .31, .29, .36][i], mix};
});

function aggregate(sel) {
  const rs = sel === -1 ? REG : [REG[sel]];
  const sales = Array.from({length: 24}, (_, m) => rs.reduce((s, r) => s + r.sales[m], 0));
  const cur = sales.slice(12).reduce((a, b) => a + b, 0), prev = sales.slice(0, 12).reduce((a, b) => a + b, 0);
  const margin = rs.reduce((s, r) => s + r.margin * r.sales.slice(12).reduce((a, b) => a + b, 0), 0) / cur;
  // Pronóstico: tendencia lineal sobre ventas desestacionalizadas × estacionalidad del año previo.
  const ds = sales.map((v, m) => v / SEASON[m % 12]);
  const n = ds.length, xm = (n - 1) / 2, ym = ds.reduce((a, b) => a + b, 0) / n;
  const slope = ds.reduce((s, y, x) => s + (x - xm) * (y - ym), 0) / ds.reduce((s, _, x) => s + (x - xm) ** 2, 0);
  const fc = [0, 1, 2].map(k => (ym + slope * (n + k - xm)) * SEASON[(n + k) % 12]);
  const mix = D.cats.map((_, k) => rs.reduce((s, r) => s + r.mix[k] * r.sales.slice(12).reduce((a, b) => a + b, 0), 0));
  const mt = mix.reduce((a, b) => a + b, 0);
  return {sales: sales.slice(12), cur, growth: cur / prev - 1, margin, fc, cats: mix.map(v => v / mt * cur)};
}

let sel = -1, data = aggregate(sel);

function renderRegions() {
  const opts = [[-1, D.all], ...D.regions.map((r, i) => [i, r])];
  $('regions').innerHTML = opts.map(([i, l]) => `<button type="button" data-i="${i}" aria-pressed="${i === sel}">${l}</button>`).join('');
}
$('regions').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  sel = +b.dataset.i; data = aggregate(sel); renderRegions(); renderAll();
  track('demo_filter', {region: b.textContent});
});

function renderKpis() {
  const fq = data.fc.reduce((a, b) => a + b, 0);
  const k = [
    [nf.format(data.cur), ''],
    [pf.format(data.growth), data.growth >= 0 ? 'up' : 'down'],
    [pf.format(data.margin).replace('+', ''), ''],
    [nf.format(fq), ''],
  ];
  $('kpis').innerHTML = k.map(([v, cls], i) => `<div class="kpi"><span>${D.k[i]}</span><b class="${cls}">${v}</b></div>`).join('');
}

const trend = $('trend');
function drawTrend() {
  const W = trend.clientWidth, H = trend.clientHeight; if (!W) return;
  const narrow = W < 520;
  const m = {l: narrow ? 36 : 44, r: narrow ? 8 : 14, t: 14, b: 26};
  const all = [...data.sales, ...data.fc], N = all.length;
  const max = Math.ceil(Math.max(...all) * 1.1 / 100) * 100;
  const x = i => m.l + (W - m.l - m.r) * i / (N - 1), y = v => m.t + (H - m.t - m.b) * (1 - v / max);
  const ticks = [0, .25, .5, .75, 1].map(f => Math.round(max * f));
  const grid = ticks.map(t => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="#26337a" stroke-width="1"/><text x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end">${(narrow ? cf : nf).format(t)}</text>`).join('');
  const step = narrow ? 2 : 1;
  const monthIdx = i => (i % 12);
  const labels = all.map((_, i) => i % step ? '' : `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${D.months[monthIdx(i)]}</text>`).join('');
  const pts = data.sales.map((v, i) => `${x(i)},${y(v)}`);
  const area = `M${x(0)},${y(0)} L${pts.join(' L')} L${x(11)},${y(0)} Z`;
  const fpts = [`${x(11)},${y(data.sales[11])}`, ...data.fc.map((v, k) => `${x(12 + k)},${y(v)}`)];
  const lastF = data.fc[2];
  trend.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="tl" x1="0" x2="1"><stop offset="0" stop-color="#ff2e4d"/><stop offset=".55" stop-color="#b13bff"/><stop offset="1" stop-color="#2f7bff"/></linearGradient>
    <linearGradient id="ta" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#b13bff" stop-opacity=".35"/><stop offset="1" stop-color="#b13bff" stop-opacity="0"/></linearGradient></defs>
    ${grid}
    <rect x="${x(11)}" y="${m.t}" width="${x(N - 1) - x(11)}" height="${H - m.t - m.b}" fill="#2f7bff" opacity=".07"/>
    <path d="${area}" fill="url(#ta)"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="url(#tl)" stroke-width="3" stroke-linejoin="round"/>
    <polyline points="${fpts.join(' ')}" fill="none" stroke="#b9c2ff" stroke-width="2.5" stroke-dasharray="6 5"/>
    <circle cx="${x(N - 1)}" cy="${y(lastF)}" r="5" fill="#b9c2ff"/>
    <text x="${x(N - 1) - 8}" y="${y(lastF) - 12}" text-anchor="end" style="fill:#eef1ff;font-weight:600;paint-order:stroke;stroke:#0b1137;stroke-width:4px">${nf.format(lastF)}</text>
    ${labels}</svg>`;
}
const ro = new ResizeObserver(drawTrend); ro.observe(trend);

function renderBars() {
  const rows = D.cats.map((c, i) => [c, data.cats[i]]).sort((a, b) => b[1] - a[1]);
  const max = rows[0][1];
  $('bars').innerHTML = rows.map(([c, v]) => `<div class="bar"><span>${c}</span><span class="t"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><b>${nf.format(v)}</b></div>`).join('');
}

function renderAll() { renderKpis(); drawTrend(); renderBars(); }
renderRegions(); renderAll();

// ---------- Asistente ----------
const log = $('log');
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function add(who, text) {
  const d = document.createElement('div');
  d.className = `msg ${who}`; d.textContent = text;
  log.append(d); log.scrollTop = log.scrollHeight;
  return d;
}
function answer(q) {
  const n = norm(q);
  let best = null, score = 0;
  for (const [keys, a] of B.kb) {
    const s = keys.reduce((acc, k) => acc + (n.includes(norm(k)) ? 1 : 0), 0);
    if (s > score) { score = s; best = a; }
  }
  return best || B.fallback;
}
function ask(q) {
  q = q.trim(); if (!q) return;
  add('me', q);
  const t = add('bot typing', '…');
  track('demo_bot_question');
  setTimeout(() => { t.classList.remove('typing'); t.textContent = answer(q); log.scrollTop = log.scrollHeight; }, 650);
}
add('bot', B.hello);
// Sugerencias en una sola fila desplazable: no le quitan alto a la conversación.
$('chips').append(...B.chips.map(text => Object.assign(document.createElement('button'), {type: 'button', textContent: text, onclick: () => ask(text)})));
$('ask').addEventListener('submit', e => { e.preventDefault(); ask($('q').value); $('q').value = ''; });
}
