import { startFluid } from './fluid.js';

// Native scrolling only. Scenes read how far they have been scrolled and ease towards it.
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = v => v * v * (3 - 2 * v);

/* ---------- Scroll scenes ---------- */
const scenes = [];
let queued = 0;
const place = el => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
const wake = () => { queued ||= requestAnimationFrame(tick); };
function tick() {
  queued = 0;
  const targets = scenes.map(s => place(s.el));
  let moving = false;
  scenes.forEach((s, i) => {
    const gap = targets[i] - s.at;
    if (!gap) return;
    const done = still || Math.abs(gap) < 4e-4;
    s.at = done ? targets[i] : s.at + gap * (touch ? .5 : .22);
    moving ||= !done;
    s.el.style.setProperty('--p', s.at.toFixed(4));
    s.run(s.at);
  });
  if (moving) wake();
}
function scene(name, run) {
  const el = $(`[data-pin="${name}"]`), s = { el, run, at: place(el) };
  el.style.setProperty('--p', s.at.toFixed(4));
  scenes.push(s);
  run(s.at);
  return el;
}
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', wake, { passive: true });
const pick = (list, n) => list.forEach((el, i) => el.classList.toggle('is-on', i === n));

const seen = new IntersectionObserver(all => all.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px', threshold: .12 });
$$('.rise').forEach(el => seen.observe(el));
const near = (el, run, margin = '20%') => new IntersectionObserver(e => run(e.at(-1).isIntersecting), { rootMargin: `${margin} 0px` }).observe(el);

/* ---------- Menu ---------- */
const bar = $('.bar'), menu = $('.menu');
const openMenu = on => { bar.classList.toggle('is-open', on); menu.setAttribute('aria-expanded', on); };
menu.addEventListener('click', () => openMenu(!bar.classList.contains('is-open')));
$('nav', bar).addEventListener('click', () => openMenu(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && bar.classList.contains('is-open')) { openMenu(false); menu.focus(); } });

/* ---------- Opening ---------- */
new IntersectionObserver(([e]) => root.classList.toggle('at-top', e.isIntersecting), { rootMargin: '-52px 0px 0px' }).observe($('h1'));
startFluid($('#fluid'), still);
{
  const shelf = $('.shelf'), tools = $$('button', shelf), tip = $('.tip'), resting = tip.innerHTML;
  const tell = tool => {
    if (!tool) { tip.innerHTML = resting; return; }
    const name = document.createElement('b');
    name.textContent = `${tool.dataset.name}:`;
    tip.replaceChildren(name, ` used at ${tool.dataset.where}.`.replace('at my thesis', 'for my thesis').replace('at every', 'in every').replace('and my thesis', 'and for my thesis'));
  };
  tools.forEach(t => { ['pointerenter', 'focus', 'click'].forEach(e => t.addEventListener(e, () => tell(t))); t.addEventListener('blur', () => tell()); });
  shelf.addEventListener('pointerleave', () => { tell(); tools.forEach(t => t.style.removeProperty('--s')); });
  if (!still && !touch) {
    let centers = [];
    shelf.addEventListener('pointerenter', () => { centers = tools.map(t => { const b = t.getBoundingClientRect(); return b.left + b.width / 2; }); });
    shelf.addEventListener('pointermove', e => tools.forEach((t, i) => t.style.setProperty('--s', (1 + .5 * smooth(Math.max(0, 1 - Math.abs(e.clientX - centers[i]) / 105))).toFixed(3))));
  }
}

/* ---------- Selected work ---------- */
{
  const stage = $('.zoom .stage'), set = (k, v) => stage.style.setProperty(k, v.toFixed(4));
  const top = [40, 105, 170, 240, 305, 360], low = [30, 90, 160, 225, 290, 365];
  $('.net').innerHTML = top.map((x, i) => low.map((y, j) => `<path d="M${x} 40C${x} 120 ${y} 120 ${y} 200" fill="none" stroke="#cfe0ff" stroke-width="${(i * 5 + 1) % 6 === j ? 4 : 1}" opacity="${(i * 5 + 1) % 6 === j ? .9 : .22}"/>`).join('')).join('') + top.map(x => `<rect x="${x - 24}" y="18" width="48" height="24" rx="8" fill="#7db7ff"/>`).join('') + low.map(x => `<rect x="${x - 24}" y="198" width="48" height="24" rx="8" fill="#ffcf4a"/>`).join('');
  scene('zoom', p => {
    set('--grow', smooth(clamp(p / .42)));
    set('--into', smooth(clamp((p - .42) / .28)));
    set('--said', smooth(clamp((p - .67) / .11)));
  });
}

/* ---------- Results and platform ---------- */
const active = (p, n) => clamp(Math.round(p * (n - 1)), 0, n - 1);
{
  const cards = $$('.card'), names = $$('.results .names li');
  scene('results', p => { const n = active(p, cards.length); pick(names, n); cards.forEach((c, i) => c.classList.toggle('is-active', i === n)); });
  const steps = $$('.platform .names li'), shots = $$('.shot');
  scene('platform', p => {
    pick(steps, active(p, steps.length));
    const covered = Math.floor(p * 4 + .2); // screens that are fully hidden behind the next one
    shots.forEach((s, i) => { s.style.visibility = i < covered ? 'hidden' : ''; });
  });
}

/* ---------- Thesis ---------- */
{
  const panel = $('.panel'), svg = $('svg', panel), steps = $$('.steps li');
  // Pairs of lines: a sentence and its translation. Few at first, then many, then a model linking the words.
  const wide = i => 78 + (i * 47) % 62;
  const pair = (c, r, tone, d) => { const x = 44 + c * 182, y = 86 + r * 34; return `<rect style="--d:${d}" x="${x}" y="${y}" width="${wide(c * 3 + r) * .52}" height="10" rx="5" fill="${tone}"/><rect style="--d:${d}" x="${x + 84}" y="${y}" width="${wide(c + r * 5) * .56}" height="10" rx="5" fill="${tone}" opacity=".5"/>`; };
  const few = [[0, 0], [2, 1], [1, 4], [3, 6], [0, 8], [2, 10]], had = few.map(String);
  let more = '', links = '', d = 0;
  for (let r = 0; r < 12; r++) for (let c = 0; c < 4; c++) if (!had.includes(String([c, r]))) more += pair(c, r, '#ffcf4a', d++);
  const top = [92, 64, 118, 76, 104, 70, 84], low = [70, 110, 66, 96, 120, 74, 72], cells = (a, y, tone) => { let x = 40; return a.map(w => { const m = x + w / 2, s = `<rect x="${x}" y="${y}" width="${w}" height="38" rx="12" fill="${tone}"/>`; x += w + 18.5; return { m, s }; }); };
  const a = cells(top, 100, '#7db7ff'), b = cells(low, 372, '#ffcf4a');
  d = 0;
  a.forEach((p, i) => b.forEach((q, j) => { const w = Math.exp(-(((i * 5 + 2) % 7 - j) ** 2) / 2.2); links += `<path pathLength="1" style="--d:${d++}" d="M${p.m} 138C${p.m} 250 ${q.m} 260 ${q.m} 372" stroke="#cfe0ff" stroke-width="${(1 + w * 5).toFixed(1)}" opacity="${(.12 + w * .8).toFixed(2)}"/>`; }));
  svg.innerHTML = `<g class="s1"><text x="44" y="52">Translated examples</text>${few.map(([c, r]) => pair(c, r, '#e8eefb', 0)).join('')}</g><g class="s2"><text x="756" y="52" text-anchor="end" style="fill:#ffcf4a">New examples</text>${more}</g><g class="s3"><text x="40" y="70">Words in Myaamia</text><text x="40" y="446">Words in English</text>${links}${a.concat(b).map(c => c.s).join('')}</g>`;
  scene('thesis', p => { const n = Math.min(2, Math.floor(p * 3)); panel.dataset.step = n; pick(steps, n); });
}

/* ---------- Career timeline ---------- */
{
  const buttons = $$('.rail button'), stops = $$('.stop'), last = stops.length - 1;
  const track = scene('career', p => {
    const n = active(p, stops.length);
    pick(buttons, n); pick(stops, n);
    buttons.forEach((b, i) => { b.classList.toggle('was', i < n); b.setAttribute('aria-current', i === n ? 'step' : 'false'); });
  });
  buttons.forEach((b, i) => b.addEventListener('click', () => {
    const box = track.getBoundingClientRect();
    scrollTo({ top: scrollY + box.top + (box.height - innerHeight) * i / last, behavior: still ? 'auto' : 'smooth' });
  }));
}

/* ---------- Onboarding example ---------- */
{
  const buttons = $$('.seg button'), items = $$('.path li'), note = $('.route .note');
  const paths = [
    [[0, 1, 2, 3, 4], 'New DNA customers activate the kit first, then start a tree.'],
    [[2, 4, 0, 1, 3], 'Customers with a tree continue building it first.'],
    [[3, 4, 2, 1, 0], 'Customers with both connect their DNA to the tree first.'],
  ];
  buttons.forEach((b, n) => b.addEventListener('click', () => {
    buttons.forEach(x => x.setAttribute('aria-pressed', x === b));
    paths[n][0].forEach((item, spot) => {
      const el = items[item];
      el.style.setProperty('--at', spot); el.classList.toggle('is-next', !spot); $('b', el).textContent = spot + 1;
    });
    note.textContent = paths[n][1];
  }));
}

/* ---------- LandChain: scrolling links the plots, one sale at a time ---------- */
{
  const canvas = $('.land canvas'), ctx = canvas.getContext('2d'), N = 23;
  const rand = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const corner = (i, j) => [i - N / 2 + (rand(i * 57 + j) - .5) * .5, j - N / 2 + (rand(i * 91 + j * 3 + 7) - .5) * .5];
  const plots = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const c = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)], mx = (c[0][0] + c[2][0]) / 2, my = (c[0][1] + c[2][1]) / 2;
    if (Math.hypot(mx, my) < N / 2) plots.push({ c: c.map(([x, y]) => [mx + (x - mx) * .93, my + (y - my) * .93]), mx, my, tone: rand(i * 13 + j * 29), h: .1 + .5 * rand(i * 7 + j * 17) ** 3 });
  }
  const chain = Array.from({ length: 34 }, (_, k) => plots[Math.floor(rand(k * 9.7 + 3) * plots.length)]).filter(p => Math.hypot(p.mx, p.my) < N * .42);
  let W, H, on = false, id = 0, p = 0;
  const resize = () => { const d = Math.min(devicePixelRatio, 2); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); paint(0); };
  function paint(now) {
    const turn = now / 60000 + p * 1.5 + .5, close = 1.42 - .42 * smooth(clamp(p * 1.6)), cs = Math.cos(turn), sn = Math.sin(turn), S = Math.max(Math.min(W * .037, H * .062), H * .034) * close;
    const spot = (x, y, z) => { const a = x * cs - y * sn, b = x * sn + y * cs, k = 26 / (26 - b * .7); return [W / 2 + a * S * k, H * .4 + b * S * k * .5 - z * S * k, k, b]; };
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#05080f'); sky.addColorStop(.5, '#081326'); sky.addColorStop(1, '#04060c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const step = p * 13.98, head = Math.floor(step), part = step - head, lit = new Map();
    for (let k = Math.min(head + 1, 14); k >= 0; k--) lit.set(chain[head + 1 - k], k ? 1 - Math.max(0, k - 2 + part) / 15 : smooth(part));
    // Far plots are drawn first
    plots.map(p => ({ p, b: p.mx * sn + p.my * cs })).sort((x, y) => x.b - y.b).forEach(({ p, b }) => {
      const glow = lit.get(p) || 0, z = p.h + glow * .35, up = p.c.map(([x, y]) => spot(x, y, z)), low = p.c.map(([x, y]) => spot(x, y, 0));
      const fade = clamp((1.04 - Math.hypot(p.mx, p.my) / (N / 2)) * 3, .1, 1);
      ctx.globalAlpha = fade;
      ctx.fillStyle = `rgb(${8 + glow * 30},${22 + glow * 70},${48 + glow * 120})`;
      for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; ctx.beginPath(); ctx.moveTo(...up[e].slice(0, 2)); ctx.lineTo(...up[f].slice(0, 2)); ctx.lineTo(...low[f].slice(0, 2)); ctx.lineTo(...low[e].slice(0, 2)); ctx.fill(); }
      ctx.beginPath(); up.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
      const v = p.tone;
      ctx.fillStyle = `rgb(${18 + v * 22 + glow * 90},${48 + v * 42 + glow * 110},${78 + v * 46 + glow * 130})`; ctx.fill();
      ctx.strokeStyle = glow ? `rgba(190,222,255,${.2 + glow * .8})` : 'rgba(125,183,255,.16)'; ctx.lineWidth = glow ? 1.6 : .8; ctx.stroke();
    });
    ctx.lineCap = 'round';
    for (let k = Math.min(head, 13); k >= 0; k--) {
      const a = chain[head - k], b = chain[head - k + 1], end = k ? 1 : smooth(part), rise = 1.1 + Math.hypot(a.mx - b.mx, a.my - b.my) * .2, dots = 40;
      const on = q => spot(a.mx + (b.mx - a.mx) * q, a.my + (b.my - a.my) * q, .5 + 4 * rise * q * (1 - q));
      ctx.globalAlpha = clamp(1.05 - (k - 1 + part) / 15); ctx.strokeStyle = k ? '#7db7ff' : '#ffcf4a'; ctx.lineWidth = k ? 1.6 : 2.6;
      ctx.beginPath();
      for (let i = 0; i <= dots; i++) { const q = on(end * i / dots); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
      ctx.stroke();
      if (!k) { const q = on(end); ctx.fillStyle = '#fff'; ctx.shadowColor = '#ffcf4a'; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(q[0], q[1], 5, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
    }
    ctx.globalAlpha = 1;
  }
  const loop = now => { id = 0; if (!on) return; paint(now); id = requestAnimationFrame(loop); };
  resize(); new ResizeObserver(resize).observe(canvas);
  const names = $$('.land li'), lines = $$('.land .now p'), photo = $('.land figure');
  scene('land', at => {
    p = at;
    const n = Math.min(names.length - 1, Math.floor(p * names.length));
    pick(names, n); pick(lines, n);
    photo.classList.toggle('is-on', n === names.length - 1);
    if (!on || still) paint(0);
  });
  if (!still) near(canvas, v => { on = v; if (on) id ||= requestAnimationFrame(loop); }, '0%');
}

/* ---------- Video: loads YouTube only when asked ---------- */
$('.video a').addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${e.currentTarget.dataset.video}?autoplay=1`;
  f.title = 'How Bishal from Nepal found a remote developer job in the US';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
  $('.video').replaceChildren(f); f.focus();
});
