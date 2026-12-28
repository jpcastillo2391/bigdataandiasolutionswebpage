// Comportamiento común: banner fijo, fondo animado, WhatsApp y Analytics.
{
const root = document.documentElement;
const body = document.body;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// ---------- Analytics (solo si hay gaId). visitas.js lo carga, según el permiso del visitante ----------
window.track = (name, params = {}) => { try { window.gtag?.('event', name, params); } catch {} };
window.startAnalytics = () => {
  if (!SITE.gaId || window.gtag) return;
  const s = Object.assign(document.createElement('script'), {async: true, src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(SITE.gaId)}`});
  document.head.append(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date());
  // `content_group` junta español e inglés; el evento por pestaña (ver_nosotros, ver_ia_generativa…) lleva el nombre
  // propio porque Analytics no muestra los parámetros en sus informes sin configurarlos antes.
  const page = body.dataset.page;
  gtag('config', SITE.gaId, {content_group: page});
  gtag('event', `ver_${page.replaceAll('-', '_')}`);
};

// ---------- Banner fijo que se compacta y se desvanece ----------
// En móvil la barra de direcciones cambia innerHeight al desplazarse: solo se recalcula si cambia el ancho,
// así el contenido no "salta" ni el fondo se regenera mientras el usuario baja.
const top = document.querySelector('.top');
const banner = top.querySelector('.banner');
let h0 = 0, hmin = 58, lastW = 0;
function measure(force = false) {
  const w = innerWidth, h = innerHeight;
  if (!force && w === lastW) return;
  lastW = w;
  hmin = parseFloat(getComputedStyle(root).getPropertyValue('--hmin')) || 0;
  h0 = body.dataset.hero === 'full'
    ? Math.round(Math.min(w * 941 / 1672, h * .62))
    : Math.round(Math.max(130, Math.min(w * .26, h * .3)));
  root.style.setProperty('--h0', `${h0}px`);
  onScroll();
}
function onScroll() {
  const y = Math.max(0, scrollY);
  const p = clamp(y / Math.max(1, h0 - hmin));
  const hb = Math.max(hmin, h0 - y);
  top.style.setProperty('--hb', `${hb}px`);
  top.style.setProperty('--hb-now', `${hb}px`);
  top.style.setProperty('--p', p.toFixed(3));
  top.style.setProperty('--io', clamp(1 - p * 1.15).toFixed(3));
  top.style.setProperty('--mo', clamp((p - .5) / .45).toFixed(3));
}
addEventListener('scroll', onScroll, {passive: true});
addEventListener('resize', () => measure());
measure(true);

// ---------- Menú móvil (hamburguesa) ----------
{
  const tabs = top.querySelector('.tabs'), btn = tabs.querySelector('.burger'), scrim = top.querySelector('.scrim');
  const mq = matchMedia('(max-width: 960px)');
  const setOpen = open => {
    tabs.toggleAttribute('data-open', open);
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? btn.dataset.close : btn.dataset.open);
    scrim.hidden = !open;
    body.style.overflow = open ? 'hidden' : '';
  };
  btn.addEventListener('click', () => {
    const open = !tabs.hasAttribute('data-open');
    setOpen(open);
    if (open) track('menu_open');
  });
  scrim.addEventListener('click', () => setOpen(false));
  tabs.querySelector('.list').addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && tabs.hasAttribute('data-open')) { setOpen(false); btn.focus(); }
  });
  mq.addEventListener('change', () => { setOpen(false); measure(true); });
}

// ---------- Fondo animado: red de nodos neón ----------
const cv = document.getElementById('bg');
const ctx = cv.getContext('2d');
const STOPS = [[255, 46, 77], [177, 59, 255], [47, 123, 255]];
const colorAt = t => {
  const i = t < .5 ? 0 : 1, k = (t - i * .5) * 2, a = STOPS[i], b = STOPS[i + 1];
  return a.map((v, j) => Math.round(v + (b[j] - v) * k));
};
let W = 0, H = 0, dpr = 1, nodes = [], running = true, last = 0;
function resizeBg() {
  // Altura = máxima vista: al ocultarse la barra del navegador móvil no se regenera la red.
  const w = innerWidth, h = Math.max(innerHeight, W === w ? H : 0);
  if (w === W && h === H) return;
  dpr = Math.min(2, devicePixelRatio || 1);
  W = w; H = h;
  cv.style.height = `${H}px`;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = Math.round(clamp(W * H / 16000, 36, 110));
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  nodes = Array.from({length: n}, () => ({x: rnd() * W, y: rnd() * H, vx: (rnd() - .5) * .28, vy: (rnd() - .5) * .28, r: 1 + rnd() * 1.8, ph: rnd() * 6.28}));
}
function frame(t) {
  if (!running) return;
  const dt = Math.min(48, t - last || 16) / 16; last = t;
  ctx.clearRect(0, 0, W, H);
  const fade = 1 - clamp(scrollY / (H * 2.5)) * .45;   // el fondo baja de intensidad al bajar
  const R = Math.min(170, Math.max(110, W / 9)), R2 = R * R;
  for (const p of nodes) {
    if (!reduce) { p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
    if (p.y < -20) p.y = H + 20; else if (p.y > H + 20) p.y = -20;
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 > R2) continue;
      const [r, g, bl] = colorAt(clamp((a.x + b.x) / 2 / W));
      ctx.strokeStyle = `rgba(${r},${g},${bl},${((1 - d2 / R2) * .42 * fade).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  for (const p of nodes) {
    const [r, g, bl] = colorAt(clamp(p.x / W));
    const pulse = .65 + .35 * Math.sin(t / 900 + p.ph);
    ctx.fillStyle = `rgba(${r},${g},${bl},${(.25 * pulse * fade).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${(.85 * fade).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * .8, 0, 6.283); ctx.fill();
  }
  if (!reduce) requestAnimationFrame(frame);
}
resizeBg();
requestAnimationFrame(frame);
addEventListener('resize', () => { resizeBg(); if (reduce) requestAnimationFrame(frame); });
document.addEventListener('visibilitychange', () => {
  running = !document.hidden;
  if (running && !reduce) requestAnimationFrame(t => { last = t; frame(t); });
});

// ---------- WhatsApp ----------
const waText = body.dataset.wa || '';
// Solo enlaces: <body> también lleva data-wa (el texto por defecto) y contaría cualquier clic de la página.
document.querySelectorAll('a[data-wa]').forEach(a => {
  a.href = SITE.waLink(a.dataset.wa || waText);
  a.target = '_blank'; a.rel = 'noopener';
  a.addEventListener('click', () => track('whatsapp_click', {page: location.pathname}));
});
document.querySelectorAll('[data-cta]').forEach(a => a.addEventListener('click', () => track('cta_click', {place: a.dataset.cta, page: location.pathname})));
// La dirección no se escribe en la página (ni al pasar el cursor): solo se usa al abrir el mensaje.
document.querySelectorAll('[data-mail]').forEach(b => b.addEventListener('click', () => { location.href = `mailto:${SITE.email}`; }));
document.querySelectorAll('[data-linkedin]').forEach(a => { a.href = SITE.linkedin; });
document.querySelectorAll('[data-instagram]').forEach(a => { a.href = SITE.instagram; });
document.querySelectorAll('[data-jobs]').forEach(a => { a.href = SITE.linkedinJobs; });
}
