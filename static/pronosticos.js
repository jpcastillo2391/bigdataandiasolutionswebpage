// Tablero de ventas y pronóstico por país y SKU: datos ficticios y modelos ligeros que se entrenan en el navegador.
// Todos los modelos trabajan sobre log(ventas) para que estacionalidad y promociones sean multiplicativas.
{
const T = JSON.parse(document.getElementById('i18n-lab').textContent);
const L = T.lab;
const $ = id => document.getElementById(id);
const loc = T.lang === 'es' ? 'es-GT' : 'en-US';
const nf = new Intl.NumberFormat(loc, {maximumFractionDigits: 0});
const pf = new Intl.NumberFormat(loc, {style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1});
const pfs = new Intl.NumberFormat(loc, {style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero'});
const pfg = new Intl.NumberFormat(loc, {style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero'});
const f2 = new Intl.NumberFormat(loc, {minimumFractionDigits: 2, maximumFractionDigits: 2});
// Eje compacto para pantallas angostas: 12000 -> 12k ("12 mil" no cabe en el margen).
const cf = {format: v => v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v)};

const HIST = 36, H = 12, TEST = 6, PATHS = 500, START_YEAR = 2024, SHOWN_PATHS = 40;
const Q = [.025, .1, .5, .9, .975];

// ---------- Utilidades numéricas ----------
function rng(seed) { // mulberry32: determinista para que la demo se vea igual en cada visita
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const sum = a => a.reduce((s, v) => s + v, 0);
function quantile(values, q) {
  const s = Float64Array.from(values).sort(), p = (s.length - 1) * q, i = Math.floor(p);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (p - i);
}
const mape = (actual, pred) => mean(actual.map((a, i) => Math.abs(a - pred[i]) / a));

function solve(A, b) { // Gauss con pivoteo parcial
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) x[r] = (M[r][n] - M[r].slice(r + 1, n).reduce((s, v, k) => s + v * x[r + 1 + k], 0)) / M[r][r];
  return x;
}

// Cada modelo: (z, promo, h, nPaths, r) -> {point: log[h], paths: log[nPaths][h], info}
// `promo` cubre historia + horizonte (las promociones futuras ya están planeadas).

// ---------- SARIMA(0,1,1)(0,1,1)12, el "modelo aerolínea" ----------
function sarima(z, promo, h, nPaths, r) {
  const n = z.length, S = 12;
  const w = z.map((v, t) => t > S ? v - z[t - 1] - z[t - S] + z[t - S - 1] : 0);
  const resid = (th, TH) => {
    const e = new Array(n).fill(0);
    let sse = 0;
    for (let t = S + 1; t < n; t++) {
      e[t] = w[t] + th * e[t - 1] + TH * e[t - S] - th * TH * e[t - S - 1];
      sse += e[t] ** 2;
    }
    return {e, sse, th, TH};
  };
  let best = null; // máxima verosimilitud condicional por búsqueda en malla
  for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) {
    const f = resid(i / 20, j / 20);
    if (!best || f.sse < best.sse) best = f;
  }
  const {th, TH} = best, sigma = Math.sqrt(best.sse / Math.max(1, n - S - 3));
  const run = draw => {
    const zz = z.slice(), e = best.e.slice();
    for (let t = n; t < n + h; t++) {
      e[t] = draw();
      const wt = e[t] - th * e[t - 1] - TH * e[t - S] + th * TH * e[t - S - 1];
      zz[t] = wt + zz[t - 1] + zz[t - S] - zz[t - S - 1];
    }
    return zz.slice(n);
  };
  return {
    point: run(() => 0),
    paths: Array.from({length: nPaths}, () => run(() => sigma * normal(r))),
    info: `SARIMA(0,1,1)(0,1,1)₁₂ · θ = ${f2.format(-th)} · Θ = ${f2.format(-TH)}`,
  };
}

// ---------- Holt-Winters aditivo (ETS A,A,A) en forma de corrección de error ----------
function holtWinters(z, promo, h, nPaths, r) {
  const n = z.length, S = 12;
  const l0 = mean(z.slice(0, S)), b0 = (mean(z.slice(S, 2 * S)) - l0) / S, s0 = z.slice(0, S).map(v => v - l0);
  const filter = (a, b, g) => {
    let l = l0, tr = b0, sse = 0;
    const s = s0.slice();
    for (let t = S; t < n; t++) {
      const e = z[t] - (l + tr + s[t - S]);
      sse += e * e;
      s[t] = s[t - S] + g * e;
      l += tr + a * e;
      tr += b * e;
    }
    return {l, tr, s, sse, a, b, g};
  };
  let best = null;
  for (const a of [.1, .2, .3, .4, .5, .6, .7]) for (const b of [0, .01, .03, .06, .1]) for (const g of [.05, .1, .2, .3]) {
    if (b > a || g > 1 - a) continue; // región admisible
    const f = filter(a, b, g);
    if (!best || f.sse < best.sse) best = f;
  }
  const sigma = Math.sqrt(best.sse / Math.max(1, n - S - 3));
  const run = draw => {
    let {l, tr} = best;
    const s = best.s.slice(), out = [];
    for (let t = n; t < n + h; t++) {
      const e = draw();
      out.push(l + tr + s[t - S] + e);
      s[t] = s[t - S] + best.g * e;
      l += tr + best.a * e;
      tr += best.b * e;
    }
    return out;
  };
  return {
    point: run(() => 0),
    paths: Array.from({length: nPaths}, () => run(() => sigma * normal(r))),
    info: `${L.hw_info} · α = ${f2.format(best.a)} · β = ${f2.format(best.b)} · γ = ${f2.format(best.g)}`,
  };
}

// ---------- Machine learning: regresión Ridge con tendencia, calendario y promociones ----------
// Sin rezagos de la propia venta: así un pico de promoción no contamina los meses siguientes.
function mlRegression(z, promo, h, nPaths, r) {
  const n = z.length, LAM = .05, PROMO_COL = 13;
  const feat = t => [1, t / HIST, ...Array.from({length: 11}, (_, k) => +(t % 12 === k + 1)), promo[t]];
  const X = z.map((_, t) => feat(t));
  const p = X[0].length;
  const A = Array.from({length: p}, (_, i) => Array.from({length: p}, (_, j) =>
    X.reduce((s, x) => s + x[i] * x[j], 0) + (i === j && i > 0 ? LAM : 0)));
  const beta = solve(A, Array.from({length: p}, (_, i) => X.reduce((s, x, k) => s + x[i] * z[k], 0)));
  const predict = x => x.reduce((s, v, i) => s + v * beta[i], 0);
  // Residuos inflados por grados de libertad: el bootstrap dentro de muestra subestima la incertidumbre.
  const infl = Math.sqrt(n / Math.max(1, n - p));
  const res = X.map((x, k) => (z[k] - predict(x)) * infl);
  const point = Array.from({length: h}, (_, k) => predict(feat(n + k)));
  return {
    point,
    paths: Array.from({length: nPaths}, () => point.map(v => v + res[Math.floor(r() * res.length)])),
    info: L.promo_effect.replace('{p}', pfs.format(Math.exp(beta[PROMO_COL]) - 1)),
  };
}

const BASE = [sarima, holtWinters, mlRegression];
const ensemble = fits => ({
  point: fits[0].point.map((_, k) => mean(fits.map(f => f.point[k]))),
  paths: fits[0].paths.map((_, i) => fits[0].paths[i].map((_, k) => mean(fits.map(f => f.paths[i][k])))),
  info: L.ens_info,
});
const runAll = (z, promo, h, nPaths, r) => {
  const fits = BASE.map(fit => fit(z, promo, h, nPaths, r));
  return [...fits, ensemble(fits)];
};

// ---------- SKUs ficticios ----------
const SKUS = [
  {base: 5200, g: .006, lift: .18, sd: .045, promos: [5, 17, 29, 41],
    season: [.80, .78, .92, 1.0, 1.08, 1.05, 1.02, 1.0, .95, .98, 1.10, 1.42]},
  {base: 2100, g: .016, lift: .38, sd: .05, promos: [2, 7, 11, 16, 21, 26, 31, 35, 40, 44],
    season: [.95, .92, 1.0, 1.0, 1.02, .98, 1.0, 1.03, 1.05, 1.0, 1.02, 1.08]},
  {base: 3400, g: .003, lift: .26, sd: .04, promos: [3, 9, 15, 22, 27, 33, 39, 45],
    season: [1.02, .97, 1.0, .98, 1.0, 1.01, .99, 1.0, .98, 1.0, 1.02, 1.05]},
  {base: 900, g: .01, lift: .12, sd: .07, promos: [1, 13, 25, 37],
    season: [1.25, 1.35, 1.6, 1.7, 1.3, .95, .8, .75, .7, .72, .8, 1.0]},
];
// Países, en el orden de `lab.regions`: parte de la venta de cada SKU y crecimiento mensual adicional.
const REGIONS = [
  {share: [.38, .34, .42, .24], g: .001},
  {share: [.22, .26, .20, .27], g: -.003},
  {share: [.18, .22, .21, .15], g: .004},
  {share: [.22, .18, .17, .34], g: -.001},
];
const ALL = -1; // suma de los países
const cache = new Map();

const promoOf = i => Array.from({length: HIST + H}, (_, t) => +SKUS[i].promos.includes(t));
const history = SKUS.map((def, i) => {
  const promo = promoOf(i);
  return REGIONS.map(({share, g}, k) => {
    const r = rng(101 + i * 7919 + k * 104729);
    return Array.from({length: HIST}, (_, t) => Math.round(def.base * share[i] * (1 + def.g + g) ** t
      * def.season[t % 12] * (1 + def.lift * promo[t]) * Math.exp(def.sd * normal(r))));
  });
});
const salesOf = (i, reg) => reg === ALL ? history[i][0].map((_, t) => sum(history[i].map(y => y[t]))) : history[i][reg];
const lastYear = y => sum(y.slice(-12));

function analyze(i, reg) {
  const key = `${i}:${reg}`;
  if (cache.has(key)) return cache.get(key);
  const promo = promoOf(i), y = salesOf(i, reg), r = rng(7 + i * 7919 + (reg + 1) * 15485863);
  const z = y.map(Math.log);
  // Validación en el tiempo: se entrena sin los últimos TEST meses y se mide el error en ellos.
  const errors = runAll(z.slice(0, HIST - TEST), promo, TEST, 0, r).map(f => mape(y.slice(HIST - TEST), f.point.map(Math.exp)));
  const champion = errors.indexOf(Math.min(...errors));
  const models = runAll(z, promo, H, PATHS, r).map(f => {
    const paths = f.paths.map(p => p.map(Math.exp));
    const q = Array.from({length: H}, (_, k) => Q.map(qq => quantile(paths.map(p => p[k]), qq)));
    const next3 = paths.map(p => p[0] + p[1] + p[2]);
    return {point: f.point.map(Math.exp), q, paths: paths.slice(0, SHOWN_PATHS), info: f.info,
      p50: quantile(next3, .5), safety: quantile(next3, .95) - quantile(next3, .5)};
  });
  const growth = lastYear(y) / sum(y.slice(-24, -12)) - 1;
  const out = {y, promo, errors, champion, models, year: lastYear(y), growth};
  cache.set(key, out);
  return out;
}

// ---------- Interfaz ----------
const label = t => `${L.months[t % 12]} ${String(START_YEAR + Math.floor(t / 12)).slice(2)}`;
let sku = 0, region = ALL, model = null, showPaths = false;

function segment(el, labels, current, badge) {
  el.innerHTML = labels.map((l, i) =>
    `<button type="button" data-i="${i}" aria-pressed="${i === current}">${l}${i === badge ? ' <span aria-hidden="true">★</span>' : ''}</button>`).join('');
}
function bindSegment(el, onPick) {
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-i]');
    if (b) onPick(+b.dataset.i);
  });
}
function pickRegion(reg) {
  region = reg; model = null; render();
  track('ia_lab_region', {region: L.regions[reg] || L.all});
}
bindSegment($('lab-region'), i => pickRegion(i - 1)); // el primer botón es "Todos"
bindSegment($('lab-by'), i => pickRegion(i));
bindSegment($('lab-sku'), i => { sku = i; model = null; render(); track('ia_lab_sku', {sku: L.skus[i]}); });
bindSegment($('lab-model'), i => { model = i; render(); track('ia_lab_model', {model: L.models[i]}); });
bindSegment($('lab-mape'), i => { model = i; render(); });
$('lab-paths').addEventListener('change', e => { showPaths = e.target.checked; draw(); });

function render() {
  const A = analyze(sku, region);
  if (model === null) model = A.champion;
  const M = A.models[model];
  segment($('lab-region'), [L.all, ...L.regions], region + 1);
  segment($('lab-sku'), L.skus, sku);
  segment($('lab-model'), L.models, model, A.champion);
  const k = [nf.format(A.year), pfg.format(A.growth), nf.format(M.p50), nf.format(M.safety), pf.format(A.errors[model]), L.models[A.champion]];
  $('lab-kpis').innerHTML = k.map((v, i) => `<div class="kpi"><span>${L.k[i]}</span><b>${v}</b></div>`).join('');
  $('lab-info').textContent = M.info;
  const max = Math.max(...A.errors);
  $('lab-mape').innerHTML = A.errors.map((e, i) => `
    <button type="button" class="bar" data-i="${i}" aria-pressed="${i === model}">
      <span>${L.models[i]}${i === A.champion ? ` <em class="champ">${L.champion}</em>` : ''}</span>
      <span class="t"><i style="width:${(e / max * 100).toFixed(1)}%"></i></span>
      <b>${pf.format(e)}</b>
    </button>`).join('');
  const totals = L.regions.map((_, i) => lastYear(salesOf(sku, i))), top = Math.max(...totals);
  $('lab-by').innerHTML = L.regions.map((name, i) => `
    <button type="button" class="bar" data-i="${i}" aria-pressed="${i === region}">
      <span>${name}</span>
      <span class="t"><i style="width:${(totals[i] / top * 100).toFixed(1)}%"></i></span>
      <b>${nf.format(totals[i])}</b>
    </button>`).join('');
  $('lab-table').innerHTML = M.q.map((q, k) =>
    `<tr><th scope="row">${label(HIST + k)}</th><td>${nf.format(M.point[k])}</td><td>${nf.format(q[1])} – ${nf.format(q[3])}</td><td>${nf.format(q[0])} – ${nf.format(q[4])}</td></tr>`).join('');
  draw();
}

const fig = $('lab-fig'), tip = $('lab-tip');
let geo = null;

function draw() {
  const W = fig.clientWidth, Hh = fig.clientHeight;
  if (!W) return;
  const A = analyze(sku, region), M = A.models[model], N = HIST + H;
  const narrow = W < 520, fy = narrow ? cf : nf;
  const m = {l: narrow ? 36 : 52, r: narrow ? 8 : 14, t: 14, b: 28};
  const top = Math.max(...A.y, ...M.q.map(q => q[4])) * 1.08;
  const step = 10 ** Math.floor(Math.log10(top / 4)), tickStep = Math.ceil(top / 4 / step) * step;
  const max = tickStep * 4;
  const x = t => m.l + (W - m.l - m.r) * t / (N - 1), y = v => m.t + (Hh - m.t - m.b) * (1 - v / max);
  const last = HIST - 1, anchor = `${x(last)},${y(A.y[last])}`;
  const grid = [0, 1, 2, 3, 4].map(i => i * tickStep).map(v =>
    `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="#26337a"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${fy.format(v)}</text>`).join('');
  const every = narrow ? 12 : W < 900 ? 6 : 3;
  const xl = Array.from({length: N}, (_, t) => t % every ? '' : `<text x="${x(t)}" y="${Hh - 8}" text-anchor="middle">${label(t)}</text>`).join('');
  const band = (lo, hi) => `M${anchor} ${M.q.map((q, k) => `L${x(HIST + k)},${y(q[hi])}`).join(' ')} ${M.q.map((q, k) => `L${x(HIST + k)},${y(q[lo])}`).reverse().join(' ')} Z`;
  const hist = A.y.map((v, t) => `${x(t)},${y(v)}`).join(' ');
  const fc = [anchor, ...M.point.map((v, k) => `${x(HIST + k)},${y(v)}`)].join(' ');
  const paths = showPaths ? M.paths.map(p => `<polyline points="${[anchor, ...p.map((v, k) => `${x(HIST + k)},${y(v)}`)].join(' ')}" fill="none" stroke="#b9c2ff" stroke-width="1" opacity=".22"/>`).join('') : '';
  const promos = A.promo.map((p, t) => p ? `<rect x="${x(t) - 4}" y="${y(0) - 10}" width="8" height="8" rx="1" transform="rotate(45 ${x(t)} ${y(0) - 6})" fill="#ffb648"/>` : '').join('');
  fig.querySelector('svg')?.remove();
  fig.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${L.chart}">
    <defs><linearGradient id="lab-g" x1="0" x2="1"><stop offset="0" stop-color="#ff2e4d"/><stop offset=".55" stop-color="#b13bff"/><stop offset="1" stop-color="#2f7bff"/></linearGradient></defs>
    ${grid}
    <rect x="${x(last)}" y="${m.t}" width="${x(N - 1) - x(last)}" height="${Hh - m.t - m.b}" fill="#2f7bff" opacity=".06"/>
    <path d="${band(0, 4)}" fill="#5a8bff" opacity=".18"/>
    <path d="${band(1, 3)}" fill="#5a8bff" opacity=".3"/>
    ${paths}
    <polyline points="${hist}" fill="none" stroke="url(#lab-g)" stroke-width="2.5" stroke-linejoin="round"/>
    <polyline points="${fc}" fill="none" stroke="#dfe4ff" stroke-width="2.5" stroke-dasharray="6 5"/>
    ${promos}${xl}
    <g id="lab-hover" visibility="hidden"><line y1="${m.t}" y2="${Hh - m.b}" stroke="#eef1ff" stroke-opacity=".5"/><circle r="5" fill="#eef1ff" stroke="#070b24" stroke-width="2"/></g>
  </svg>`);
  geo = {x, y, m, W, N};
}

function hover(ev) {
  if (!geo) return;
  const A = analyze(sku, region), M = A.models[model];
  const rect = fig.getBoundingClientRect(), px = ev.clientX - rect.left;
  const t = Math.round((px - geo.m.l) / (geo.W - geo.m.l - geo.m.r) * (geo.N - 1));
  if (t < 0 || t >= geo.N) return leave();
  const isFc = t >= HIST, k = t - HIST, v = isFc ? M.point[k] : A.y[t];
  const g = fig.querySelector('#lab-hover');
  g.setAttribute('visibility', 'visible');
  g.querySelector('line').setAttribute('x1', geo.x(t));
  g.querySelector('line').setAttribute('x2', geo.x(t));
  g.querySelector('circle').setAttribute('cx', geo.x(t));
  g.querySelector('circle').setAttribute('cy', geo.y(v));
  const rows = isFc
    ? [[L.tip_fc, nf.format(v)], [L.band80, `${nf.format(M.q[k][1])} – ${nf.format(M.q[k][3])}`], [L.band95, `${nf.format(M.q[k][0])} – ${nf.format(M.q[k][4])}`]]
    : [[L.actual, nf.format(v)]];
  if (A.promo[t]) rows.push([L.promo, '◆']);
  tip.innerHTML = `<b>${label(t)}</b>${rows.map(([a, b]) => `<span>${a}<em>${b}</em></span>`).join('')}`;
  tip.hidden = false;
  const left = geo.x(t) + 14 + tip.offsetWidth > rect.width ? geo.x(t) - 14 - tip.offsetWidth : geo.x(t) + 14;
  tip.style.transform = `translate(${left}px, ${geo.m.t}px)`;
}
function leave() {
  tip.hidden = true;
  fig.querySelector('#lab-hover')?.setAttribute('visibility', 'hidden');
}
// Ratón: sigue al puntero. Táctil: un toque fija el detalle hasta tocar fuera de la gráfica.
fig.addEventListener('pointermove', hover);
fig.addEventListener('pointerdown', hover);
fig.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') leave(); });
document.addEventListener('pointerdown', e => { if (!fig.contains(e.target)) leave(); });
new ResizeObserver(draw).observe(fig);
render();
}
