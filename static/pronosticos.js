// Pronósticos: ventas ficticias por país y SKU, en unidades, sobre el tablero compartido (tablero.js).
{
const {L, HIST, H, nf, pf, pfg, rng, normal, sum, lastYear, segment, bars, onPick, board} = Tablero;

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

let sku = 0, region = ALL;
const refresh = board({
  event: 'ia_lab_model',
  series: () => ({key: `${sku}:${region}`, y: salesOf(sku, region), promo: promoOf(sku), seed: 7 + sku * 7919 + (region + 1) * 15485863}),
  kpis: (A, M) => [nf.format(A.year), pfg.format(A.growth), nf.format(M.p50), nf.format(M.safety),
    pf.format(M.error), L.models[A.champion]].map((v, i) => [L.k[i], v]),
  filters() {
    segment('lab-region', [L.all, ...L.regions], region + 1);
    segment('lab-sku', L.skus, sku);
    bars('lab-by', L.regions.map((name, i) => ({i, name, value: lastYear(salesOf(sku, i))})), region);
  },
});
function pickRegion(reg) {
  region = reg;
  refresh();
  track('ia_lab_region', {region: L.regions[reg] || L.all});
}
onPick('lab-region', i => pickRegion(i - 1)); // el primer botón es "Todos"
onPick('lab-by', pickRegion);
onPick('lab-sku', i => { sku = i; refresh(); track('ia_lab_sku', {sku: L.skus[i]}); });
}
