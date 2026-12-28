// Page behaviour: menu, scroll effects, photo panels, activity filters and the research sketches.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement;
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const halted = () => still || root.hasAttribute('data-paused');

// every pause button controls all looping movement on the page
const pauses = document.querySelectorAll('.pause');
pauses.forEach((b) => b.addEventListener('click', () => {
  const on = root.toggleAttribute('data-paused');
  pauses.forEach((x) => x.setAttribute('aria-label', on ? 'Play movement' : 'Pause movement'));
  dispatchEvent(new Event('motionchange'));
}));

// words: headings rise out of a mask, the opening statement lights up as it is read
const words = (el, make) => { const t = el.textContent.trim().split(/\s+/); el.replaceChildren(...t.flatMap((w, i) => [make(w, i), ' '])); return t.length; };
const node = (tag, text, name, i) => { const n = document.createElement(tag); n.append(text); if (name) n.style.setProperty(name, i); return n; };
if (!still) {
  const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove('waiting'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('[data-split]').forEach((h) => {
    words(h, (w, i) => { const o = node('span', node('span', w)); o.className = 'w'; o.style.setProperty('--i', i); return o; });
    if (h.getBoundingClientRect().top > innerHeight) h.classList.add('waiting');
    seen.observe(h);
  });
  const say = document.querySelector('.say'); say.style.setProperty('--n', words(say, (w, i) => node('i', w, '--k', i)));

  // scroll effects share one reading of the page per frame
  const cards = [...document.querySelectorAll('.paper')], fx = [...document.querySelectorAll('[data-fx]')], run = document.querySelector('.strip-run');
  const spans = { read: [0.88, 0.42], open: [1, 0.35], line: [0.75, 0.6] };
  let due = false, lastY = scrollY, speed = 0;
  const paint = () => {
    due = false; const H = innerHeight;
    for (const el of fx) {
      const b = el.getBoundingClientRect(), [a, z] = spans[el.dataset.fx];
      if (b.bottom < -H || b.top > 2 * H) continue;
      const p = el.dataset.fx === 'line' ? (H * a - b.top) / b.height : (H * a - b.top) / (H * (a - z));
      el.style.setProperty('--p', clamp(p, 0, 1).toFixed(3));
    }
    const tops = cards.map((c) => c.getBoundingClientRect().top), pinned = getComputedStyle(cards[0]).position === 'sticky';
    cards.forEach((c, i) => c.style.setProperty('--s', pinned && i < cards.length - 1 ? (1 - 0.06 * clamp(1 - (tops[i + 1] - tops[i]) / c.offsetHeight, 0, 1)).toFixed(4) : 1));
  };
  cards.forEach((c, i) => c.style.setProperty('--i', i));
  const ask = () => { if (!due) { due = true; requestAnimationFrame(paint); } };
  addEventListener('scroll', () => {
    ask(); speed = Math.min(5, Math.abs(scrollY - lastY) / 12); lastY = scrollY;   // the strip hurries while you scroll
    const a = run.getAnimations?.()[0]; if (a) { a.playbackRate = 1 + speed; clearTimeout(run.t); run.t = setTimeout(() => { a.playbackRate = 1; }, 160); }
  }, { passive: true });
  addEventListener('resize', ask); paint();
}

const bar = document.getElementById('bar');
const onScroll = () => bar.classList.toggle('solid', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// the menu marks the section you are reading; the last one counts as soon as the page ends
const links = [...document.querySelectorAll('.bar nav a')], parts = links.map((a) => document.querySelector(a.hash));
parts[2] = $('gallery'); // the photos belong to Activities
function mark() {
  let now = parts.findLastIndex((s) => s.getBoundingClientRect().top <= innerHeight * 0.45);
  if (scrollY + innerHeight >= root.scrollHeight - 4) now = parts.length - 1;
  links.forEach((a, i) => i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
}
addEventListener('scroll', mark, { passive: true }); addEventListener('resize', mark); mark();

// phone menu
const menu = document.getElementById('menu'); menu.hidden = false;
const toggle = (on) => { bar.classList.toggle('open', on); menu.setAttribute('aria-expanded', on); menu.textContent = on ? 'Close' : 'Menu'; };
menu.addEventListener('click', () => toggle(!bar.classList.contains('open')));
document.addEventListener('click', (e) => { if (!menu.contains(e.target)) toggle(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('open')) { toggle(false); menu.focus(); } });

// research cards lean towards a mouse
if (!still && matchMedia('(hover:hover) and (pointer:fine)').matches) document.querySelectorAll('.paper').forEach((c) => {
  c.addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, k = 4;
    c.classList.add('tilt');
    for (const [n, v] of [['--ry', `${(x - 0.5) * k}deg`], ['--rx', `${(0.5 - y) * k}deg`], ['--mx', `${x * 100}%`], ['--my', `${y * 100}%`]]) c.style.setProperty(n, v);
  });
  c.addEventListener('pointerleave', () => { c.classList.remove('tilt'); c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
});

// photo panels: one opens at a time, from scrolling, pointing, tabbing or tapping
const big = $('big');
{
  const row = document.querySelector('.panels'), tabs = [...$('tabs').children], photos = [...row.children];
  let shown = [], held = false, due = false;   // held: the visitor has taken over from scrolling
  const openUp = (li) => { if (!li.classList.contains('open')) photos.forEach((x) => { x.classList.toggle('open', x === li); x.firstElementChild.setAttribute('aria-expanded', x === li); }); };
  const pick = (tab, move) => {
    tabs.forEach((t) => { t.setAttribute('aria-selected', t === tab); t.tabIndex = t === tab ? 0 : -1; });
    $('panels').setAttribute('aria-labelledby', tab.id);
    photos.forEach((li) => { li.hidden = li.dataset.group !== tab.dataset.group; });
    shown = photos.filter((li) => !li.hidden); row.style.setProperty('--n', shown.length); openUp(shown[0]);
    if (move && !still) shown.forEach((li, i) => li.animate([{ clipPath: 'inset(100% 0 0 0 round 18px)' }, { clipPath: 'inset(0 0 0 0 round 18px)' }], { duration: 700, delay: i * 70, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
  };
  row.classList.add('on'); $('tabs').hidden = false; $('panels').setAttribute('role', 'tabpanel'); pick(tabs[0]);
  $('tabs').addEventListener('click', (e) => { const t = e.target.closest('button'); if (t && t.ariaSelected !== 'true') { held = true; pick(t, true); } });
  $('tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const t = tabs[1 - tabs.indexOf(document.activeElement)]; held = true; t.focus(); pick(t, true); e.preventDefault();
  });
  const follow = () => {
    due = false; const b = row.getBoundingClientRect();
    if (b.top > innerHeight || b.bottom < 0) { held = false; return; }
    if (held || still) return;
    // the first photo stays open until the row is well in view, the last opens before it leaves
    const p = (innerHeight * 0.45 - b.top) / (b.height * 0.75); openUp(shown[clamp(Math.floor(p * shown.length), 0, shown.length - 1)]);
  };
  addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(follow); } }, { passive: true });
  photos.forEach((li) => {
    // pointermove, not pointerenter: a page scrolling under a resting mouse should not count as pointing
    li.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) { held = true; openUp(li); } });
    li.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { held = true; openUp(li); } });
  });
  row.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    held = true; if (!b.parentElement.classList.contains('open')) return openUp(b.parentElement);
    const small = b.querySelector('img'), im = $('big-img');
    im.src = small.currentSrc || small.src; im.alt = small.alt; $('big-text').textContent = [...b.querySelector('span').childNodes].map((n) => n.textContent).join('. ');
    const full = new Image(); full.src = b.dataset.big; full.decode().then(() => { if (big.open && im.alt === small.alt) im.src = full.src; }).catch(() => {});  // the 4K file replaces the preview once it has arrived
    big.showModal();
  });
  $('big-close').addEventListener('click', () => big.close());
  big.addEventListener('click', (e) => { if (e.target === big || e.target.id === 'big-img') big.close(); });
}

// activities: the latest six first; everything else behind one button or a filter
const filters = document.getElementById('filters'), count = document.getElementById('count'), all = document.getElementById('show-all');
const items = [...document.querySelectorAll('.activities li')], LATEST = 6;
let kind = 'all', open = false;
function show() {
  items.forEach((li) => { li.hidden = kind !== 'all' ? li.dataset.kind !== kind : !open && items.indexOf(li) >= LATEST; });
  document.querySelectorAll('.year').forEach((y) => { y.hidden = !y.querySelector('li:not([hidden])'); });
  count.textContent = kind === 'all' ? '' : `Showing ${items.filter((li) => !li.hidden).length} of ${items.length}`;
  all.hidden = kind !== 'all'; all.setAttribute('aria-expanded', open);
  all.textContent = open ? 'Show fewer' : `Show all ${items.length} activities`;
}
filters.hidden = false; show();
filters.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  filters.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  kind = b.dataset.kind; show();
});
all.addEventListener('click', () => { open = !open; show(); if (!open) all.scrollIntoView({ block: 'center' }); });

// ---- research sketches: illustrative data only ----
const GOLD = '#ffc24a', AQUA = '#a4ecdf', CORAL = '#ff8a68', DIM = '#2b6665';
const seeded = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
const ease = (t) => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

const pointer = { x: 0.8, y: 0.4 };
$('contact').addEventListener('pointermove', (e) => { const b = $('contact').getBoundingClientRect(); pointer.x = (e.clientX - b.left) / b.width; pointer.y = (e.clientY - b.top) / b.height; }, { passive: true });

const sketches = {
  // contact: loose points lean towards the pointer and link up when they are close
  gather(ctx, w, h, t) {
    const r = seeded(11), n = Math.round(clamp(w / 14, 30, 90)), px = pointer.x * w, py = pointer.y * h, d = [];
    for (let i = 0; i < n; i++) {
      let x = r() * w + Math.sin(t * 0.3 + i) * 22, y = r() * h + Math.cos(t * 0.26 + i * 2) * 22;
      const q = Math.hypot(px - x, py - y), k = 0.42 * Math.exp(-((q / 240) ** 2)); d.push([x + (px - x) * k, y + (py - y) * k, i]);
    }
    ctx.lineWidth = 1; ctx.strokeStyle = '#0c2b2d';
    for (const a of d) for (const b of d) { const q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (a[2] < b[2] && q < 105) { ctx.globalAlpha = 0.2 * (1 - q / 105); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
    ctx.globalAlpha = 0.5; for (const [x, y, i] of d) { ctx.fillStyle = ['#d8492a', '#0f7f7a', '#fff'][i % 3]; ctx.beginPath(); ctx.arc(x, y, 3 + (i % 4), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  },
  // points on either side of a sigmoid whose slope is being fitted
  logistic(ctx, w, h, t) {
    const r = seeded(7), fit = ease((t % 9) / 4), k = 1 + fit * 11, m = 0.32 + fit * 0.18;
    const px = w * 0.07, X = (x) => px + x * (w - 2 * px), Y = (y) => h * 0.86 - y * h * 0.72;
    const p = (x) => 1 / (1 + Math.exp(-k * (x - m)));
    ctx.strokeStyle = DIM; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(m), Y(1.05)); ctx.lineTo(X(m), Y(-0.05)); ctx.stroke();
    for (let i = 0; i < 90; i++) {
      const cls = i % 2, x = Math.min(0.98, Math.max(0.02, (cls ? 0.68 : 0.32) + (r() + r() + r() - 1.5) * 0.24));
      const y = p(x) + (r() - 0.5) * 0.1;
      ctx.fillStyle = cls ? CORAL : AQUA; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(X(x), Y(y), 4, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath();
    for (let i = 0; i <= 80; i++) ctx.lineTo(X(i / 80), Y(p(i / 80)));
    ctx.stroke();
  },
  // a scan outline with an attention patch that finds its spot
  heat(ctx, w, h, t) {
    const cx = w / 2, cy = h / 2, R = h * 0.4;
    const ring = (a, b, s, c) => { ctx.strokeStyle = c; ctx.lineWidth = s; ctx.beginPath(); ctx.ellipse(cx, cy, a, b, 0, 0, 7); ctx.stroke(); };
    ring(R * 1.4, R, 5, '#5b9490'); ring(R * 1.24, R * 0.84, 1.5, DIM);
    ctx.fillStyle = '#4d8582'; ctx.beginPath(); ctx.arc(cx, cy + R * 0.55, R * 0.17, 0, 7); ctx.fill();
    ctx.fillStyle = '#1c5554';
    [[-0.7, -0.25, 0.32], [0.62, -0.3, 0.36], [0.05, -0.2, 0.26], [0.55, 0.3, 0.22], [-0.3, 0.2, 0.2]].forEach(([x, y, s]) => { ctx.beginPath(); ctx.ellipse(cx + x * R, cy + y * R, s * R * 1.2, s * R, x, 0, 7); ctx.fill(); });
    const s = ease((t % 8) / 4), hx = cx + R * (0.9 - 1.6 * s), hy = cy + R * (-0.45 + 0.75 * s) + Math.sin(t) * 2;
    const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * (0.85 - 0.35 * s));
    g.addColorStop(0, '#ff8a5ef0'); g.addColorStop(0.4, '#f0b84ba0'); g.addColorStop(1, '#f0b84b00');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  },
  // a grid of noisy cells collapsing into three regions
  segment(ctx, w, h, t) {
    const n = Math.max(20, Math.round(w / 18)), s = w / n, rows = Math.ceil(h / s), r = seeded(21), front = ((t % 8) / 5) * 1.3;
    const col = ['#17504f', AQUA, GOLD];
    for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) {
      const u = x / n, v = y / rows, noise = r();
      const d1 = Math.hypot((u - 0.36) * 1.7, v - 0.5), d2 = Math.hypot((u - 0.68) * 1.8, v - 0.42);
      const region = d1 < 0.33 ? 1 : d2 < 0.25 ? 2 : 0;
      if (u < front) { ctx.fillStyle = col[region]; ctx.globalAlpha = 0.92; }
      else { ctx.fillStyle = '#8fbdb6'; ctx.globalAlpha = 0.08 + (region ? 0.3 : 0.05) + noise * 0.4; }
      ctx.fillRect(x * s + 0.5, y * s + 0.5, s - 1, s - 1);
    }
    ctx.globalAlpha = 1;
  },
  // a pulse that speeds up, then settles
  stress(ctx, w, h, t) {
    const beat = (x) => { const f = x - Math.floor(x); return Math.exp(-((f - 0.5) ** 2) / 0.0012) - 0.28 * Math.exp(-((f - 0.58) ** 2) / 0.002) + 0.12 * Math.exp(-((f - 0.28) ** 2) / 0.004); };
    ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    let prev = null;
    for (let i = 0; i <= w; i += 2) {
      const x = i / w, tense = Math.exp(-((x - 0.5) ** 2) / 0.03), phase = x * 5 + 1.1 * Math.tanh((x - 0.5) * 6) + t * 0.35;
      const y = h * 0.58 - beat(phase) * h * (0.24 + 0.16 * tense);
      if (prev) { ctx.strokeStyle = tense > 0.45 ? CORAL : AQUA; ctx.beginPath(); ctx.moveTo(...prev); ctx.lineTo(i, y); ctx.stroke(); }
      prev = [i, y];
    }
  },
  // machine signal inside its expected band, with one outlier flagged
  anomaly(ctx, w, h, t) {
    const base = (x) => h * 0.55 + Math.sin(x * 9 + t * 0.6) * h * 0.09 + Math.sin(x * 23 + t) * h * 0.025, spot = 0.72;
    ctx.fillStyle = '#15504f'; ctx.beginPath();
    for (let i = 0; i <= 60; i++) ctx.lineTo((i / 60) * w, base(i / 60) - h * 0.12);
    for (let i = 60; i >= 0; i--) ctx.lineTo((i / 60) * w, base(i / 60) + h * 0.12);
    ctx.fill();
    const y = (x) => base(x) - h * 0.34 * Math.exp(-((x - spot) ** 2) / 0.0006);
    ctx.strokeStyle = AQUA; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let i = 0; i <= 240; i++) ctx.lineTo((i / 240) * w, y(i / 240));
    ctx.stroke();
    ctx.strokeStyle = CORAL; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(spot * w, y(spot), 11 + Math.sin(t * 3) * 2, 0, 7); ctx.stroke();
  },
};

const live = new Set();
const draw = (c, t) => {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  sketches[c.dataset.viz](ctx, w, h, t);
};
let running = false;
const tick = (ms) => {
  live.forEach((c) => draw(c, ms / 1000));
  running = live.size > 0 && !halted();
  if (running) requestAnimationFrame(tick);
};
const go = () => { if (!running && live.size && !halted()) { running = true; requestAnimationFrame(tick); } };
addEventListener('motionchange', go);
const watch = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting && (still || halted())) draw(e.target, 4.5);
    if (still) continue;
    e.isIntersecting ? live.add(e.target) : live.delete(e.target);
  }
  go();
});
document.querySelectorAll('canvas[data-viz]').forEach((c) => watch.observe(c));
if (still) addEventListener('resize', () => document.querySelectorAll('canvas[data-viz]').forEach((c) => draw(c, 4.5)));
