// Demo en vivo: tablero directivo por país, categoría y producto, en dólares, sobre el tablero compartido (tablero.js).
{
const {L, HIST, nf, pf, pfg, rng, normal, sum, lastYear, segment, bars, onPick, board} = Tablero;
const D = JSON.parse(document.getElementById('i18n').textContent);
const $ = id => document.getElementById(id);

// ---------- Datos ficticios deterministas: ventas mensuales por país y producto ----------
const rnd = rng(42);
const SEASON = [.86, .82, .95, .97, 1.02, .98, 1.0, 1.03, .97, 1.04, 1.12, 1.30];
const REGIONS = [{base: 420, g: .012, margin: .34}, {base: 260, g: .009, margin: .31}, {base: 230, g: .015, margin: .29}, {base: 310, g: .007, margin: .36}];
// Por categoría: parte de la venta y, por producto, [parte de la categoría, crecimiento mensual adicional, margen adicional].
const CATS = [
  {share: .28, items: [[.46, .004, .02], [.30, .001, -.05], [.24, -.004, .01]]},
  {share: .22, items: [[.48, .006, .05], [.33, -.002, .02], [.19, .009, .07]]},
  {share: .20, items: [[.50, -.005, -.09], [.28, .003, .01], [.22, .002, .03]]},
  {share: .17, items: [[.52, .001, -.03], [.21, -.012, -.06], [.27, .002, 0]]},
  {share: .13, items: [[.27, .008, .10], [.43, -.001, .04], [.30, .003, .06]]},
];
const ROWS = REGIONS.flatMap((r, region) => CATS.flatMap((c, cat) => c.items.map(([share, g, margin], item) => {
  const local = .8 + rnd() * .4; // cada país prefiere productos distintos
  return {region, cat, item, margin: r.margin + margin,
    sales: Array.from({length: HIST}, (_, m) => 1000 * r.base * c.share * share * local * (1 + r.g + g) ** m * SEASON[m % 12] * Math.exp(.05 * normal(rnd)))};
})));

const ALL = -1;
const view = {region: ALL, cat: ALL, item: ALL};
const pick = f => ROWS.filter(r => Object.entries(f).every(([k, v]) => v === ALL || r[k] === v));
const total = f => sum(pick(f).map(r => lastYear(r.sales)));
const margin = f => sum(pick(f).map(r => r.margin * lastYear(r.sales))) / total(f);

// ---------- Filtros y desgloses ----------
const option = (text, cat, item) => Object.assign(document.createElement('option'), {textContent: text, value: `${cat}:${item}`});
$('lab-product').append(option(D.all_p, ALL, ALL), ...D.cats.map((name, c) => {
  const group = Object.assign(document.createElement('optgroup'), {label: name});
  group.append(option(D.all_c.replace('{c}', name), c, ALL), ...D.products[c].map((p, i) => option(p, c, i)));
  return group;
}));
function set(change) {
  Object.assign(view, change);
  refresh();
  track('demo_filter', {region: D.regions[view.region] || D.all, product: $('lab-product').selectedOptions[0].textContent});
}
$('lab-product').addEventListener('change', e => {
  const [cat, item] = e.target.value.split(':').map(Number);
  set({cat, item});
});
const pickRegion = region => set({region});
onPick('lab-region', i => pickRegion(i - 1)); // el primer botón es "Todos"
onPick('lab-by', pickRegion);
onPick('lab-cats', i => set(view.cat === ALL ? {cat: i} : {item: i}));
$('cats-back').addEventListener('click', () => set({cat: ALL, item: ALL}));

const ranked = rows => rows.sort((a, b) => b.value - a.value);
function filters() {
  const {region, cat, item} = view, inside = cat !== ALL;
  segment('lab-region', [D.all, ...D.regions], region + 1);
  $('lab-product').value = `${cat}:${item}`;
  $('cats-h').textContent = inside ? D.by_prod.replace('{c}', D.cats[cat]) : D.by;
  $('cats-back').hidden = !inside;
  bars('lab-cats', ranked(inside
    ? D.products[cat].map((name, i) => ({i, name, value: total({region, cat, item: i})}))
    : D.cats.map((name, i) => ({i, name, value: total({region, cat: i})}))), item);
  bars('lab-by', ranked(D.regions.map((name, i) => ({i, name, value: total({region: i, cat, item})}))), region);
}

const refresh = board({
  event: 'demo_model',
  filters,
  series() {
    const rows = pick(view), {region, cat, item} = view;
    return {key: `${region}:${cat}:${item}`, promo: null, seed: 11 + (region + 1) * 7919 + (cat + 1) * 104729 + (item + 1) * 15485863,
      y: Array.from({length: HIST}, (_, m) => sum(rows.map(r => r.sales[m])))};
  },
  kpis: (A, M) => [[nf.format(A.year)], [pfg.format(A.growth), A.growth >= 0 ? 'up' : 'down'], [pf.format(margin(view))],
    [nf.format(M.p50)], [pf.format(M.error)], [L.models[A.champion]]].map((v, i) => [D.k[i], ...v]),
});
}
