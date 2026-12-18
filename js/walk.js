/* "Walk home at night": a game on central Bhopal's real streets (js/walk-data.js, from
   OpenStreetMap). Pick a walk, or tap a start and a destination. Two routes are found on the
   street graph: the shortest one, and one that keeps to main roads (lanes count 3.5 times their
   length, connecting roads 1.6 times). The visitor chooses one and walks it with a lamp.
   Road type is the only thing used: no safety scores, no study data. */
(function () {
'use strict';
const box = document.getElementById('walkgame');
if (!box || !box.querySelector('canvas').getContext) return;
const cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
const panel = box.querySelector('.walk-panel'), clockEl = box.querySelector('.walk-clock');
const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const COL = {
  ground: '#0c0f15', water: '#14293b',
  road: ['rgba(239,180,92,.6)', 'rgba(239,180,92,.32)', 'rgba(214,200,176,.15)'],
  lit: ['#ffe4ab', '#ffd690', '#f1c27e'],
  short: '#9fcbff', main: '#ffc45e'
};
const WID = [2.2, 1.4, .7];
const COST = { short: [1, 1, 1], main: [1, 1.6, 3.5] };
const LABEL = { short: 'the shortcut', main: 'the main roads' };
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = m => (m / 1000).toFixed(1) + ' km';
const mins = m => Math.max(1, Math.round(m / 80));          // walking at about 4.8 km/h
const pct = (a, b) => Math.round(100 * a / (b || 1));

let D, N, E, adj, grid, ROAD, WATER, full;
let dpr = 1, cw = 0, ch = 0, view = { s: 1, ox: 0, oy: 0 }, base = null, lit = null;
let start = null, end = null, R = null, chosen = null, walked = 0, anim = 0;

/* ---------- data: loaded when the game comes near the screen ---------- */
function load() {
  if (window.WALK) { init(); return; }
  const s = document.createElement('script');
  s.src = box.dataset.src; s.onload = init;
  s.onerror = () => { panel.innerHTML = '<p class="w-q">The streets could not load. Reload the page to try again.</p>'; };
  document.head.appendChild(s);
}
function init() {
  D = window.WALK; N = D.n;
  E = D.e.map(e => ({ a: e[0], b: e[1], k: e[2], L: e[3], nm: e[4], g: e.slice(5) }));
  adj = Array.from({ length: N.length / 2 }, () => []);
  E.forEach((e, i) => { adj[e.a].push(i); adj[e.b].push(i); });
  grid = new Map();
  for (let i = 0; i < N.length / 2; i++) { const k = cell(N[2 * i], N[2 * i + 1]); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  ROAD = [0, 1, 2].map(k => { const P = new Path2D();
    E.forEach(e => { if (e.k !== k) return; P.moveTo(N[2 * e.a], N[2 * e.a + 1]); for (let j = 0; j < e.g.length; j += 2) P.lineTo(e.g[j], e.g[j + 1]); P.lineTo(N[2 * e.b], N[2 * e.b + 1]); });
    return P; });
  WATER = new Path2D();
  D.water.forEach(r => { WATER.moveTo(r[0], r[1]); for (let j = 2; j < r.length; j += 2) WATER.lineTo(r[j], r[j + 1]); WATER.closePath(); });
  full = [0, 0, D.w, D.h];
  new ResizeObserver(resize).observe(cv);
  cv.addEventListener('click', tap);
  box.classList.add('ready');
  intro();
}
const CELL = 50;
const cell = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
function nearest(x, y) {
  let best = -1, bd = Infinity; const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
  for (let r = 0; r <= 4 && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    const L = grid.get((gx + i) + ',' + (gy + j)); if (!L) continue;
    L.forEach(v => { const d = (N[2 * v] - x) ** 2 + (N[2 * v + 1] - y) ** 2; if (d < bd) { bd = d; best = v; } });
  }
  return best;
}

/* ---------- routes ---------- */
function route(src, dst, w) {
  const n = N.length / 2, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
  const H = [];
  const push = (d, v) => { H.push([d, v]); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0;
    for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } }
    return top; };
  dist[src] = 0; push(0, src);
  while (H.length) {
    const [d, v] = pop(); if (d > dist[v]) continue; if (v === dst) break;
    for (const ei of adj[v]) { const e = E[ei], u = e.a === v ? e.b : e.a, nd = d + e.L * w[e.k];
      if (nd < dist[u]) { dist[u] = nd; prev[u] = ei; push(nd, u); } }
  }
  if (prev[dst] < 0) return null;
  const path = []; for (let v = dst; v !== src;) { const ei = prev[v]; path.push(ei); const e = E[ei]; v = e.a === v ? e.b : e.a; }
  path.reverse();
  const pts = [N[2 * src], N[2 * src + 1]], len = [0, 0, 0], names = [], set = new Set(path);
  let v = src;
  for (const ei of path) {
    const e = E[ei], fwd = e.a === v, g = [];
    for (let j = 0; j < e.g.length; j += 2) g.push(e.g[j], e.g[j + 1]);
    if (!fwd) for (let j = g.length - 2; j >= 0; j -= 2) pts.push(g[j], g[j + 1]); else pts.push(...g);
    v = fwd ? e.b : e.a; pts.push(N[2 * v], N[2 * v + 1]);
    len[e.k] += e.L;
    if (e.nm >= 0 && !names.includes(D.names[e.nm])) names.push(D.names[e.nm]);
  }
  const cum = [0]; for (let j = 2; j < pts.length; j += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]));
  return { path, set, pts, cum, len, total: len[0] + len[1] + len[2], names };
}
function compare() {
  const a = route(start.v, end.v, COST.short), b = route(start.v, end.v, COST.main);
  if (!a || !b) { R = null; panel.innerHTML = '<p class="w-q">These two points are not joined by streets on the map. Try another pair.</p>' + again(); wire(); return; }
  let shared = 0; a.path.forEach(ei => { if (b.set.has(ei)) shared += E[ei].L; });
  R = { short: a, main: b, same: shared / a.total > .9 || b.total / a.total < 1.03 };
  chosen = null; walked = 0;
  const xs = [], ys = []; [a, b].forEach(r => { for (let j = 0; j < r.pts.length; j += 2) { xs.push(r.pts[j]); ys.push(r.pts[j + 1]); } });
  flyTo([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  options();
}

/* ---------- the panel ---------- */
function bar(r) {
  const p = r.len.map(l => (100 * l / r.total).toFixed(1));
  return `<span class="w-bar" aria-hidden="true"><i style="width:${p[0]}%"></i><i style="width:${p[1]}%"></i><i style="width:${p[2]}%"></i></span>`;
}
function again() { return '<p class="w-more"><button type="button" class="textlink" data-x="reset">Choose another walk</button></p>'; }
function intro() {
  start = end = R = chosen = null; walked = 0; clock(0);
  panel.innerHTML = '<p class="w-q"><b>It is 10 pm in Bhopal.</b> Choose a walk home, or tap the map: first where you are, then where you are going.</p><div class="w-walks">' +
    D.walks.map((w, i) => `<button type="button" data-w="${i}">${esc(w[0])} <span aria-hidden="true">&rarr;</span><span class="vh"> to </span> ${esc(w[1])}</button>`).join('') + '</div>';
  wire(); flyTo(full);
}
function options() {
  const a = R.short, b = R.main, head = `<p class="w-q"><b>${esc(start.name)} to ${esc(end.name)}.</b> `;
  if (R.same) {
    panel.innerHTML = head + 'Here the shortest way already keeps mostly to main roads.</p>' +
      `<div class="w-opts"><button type="button" class="w-opt main" data-c="short"><b>Walk it</b><span>${km(a.total)} &middot; ${mins(a.total)} min</span>${bar(a)}<span>${pct(a.len[0], a.total)}% on main roads</span></button></div>` + again();
  } else {
    panel.innerHTML = head + 'Two ways home. Which would you walk?</p><div class="w-opts">' +
      `<button type="button" class="w-opt short" data-c="short"><b>The shortcut</b><span>${km(a.total)} &middot; ${mins(a.total)} min</span>${bar(a)}<span>${pct(a.len[2], a.total)}% on lanes and back streets</span></button>` +
      `<button type="button" class="w-opt main" data-c="main"><b>Keep to main roads</b><span>${km(b.total)} &middot; ${mins(b.total)} min</span>${bar(b)}<span>${pct(b.len[0], b.total)}% on main roads</span></button>` +
      '</div><p class="w-key" aria-hidden="true"><i></i>main road <i></i>connecting road <i></i>lane or back street</p>' + again();
  }
  wire();
}
function result() {
  const c = R[chosen], o = R[chosen === 'short' ? 'main' : 'short'];
  let html = `<p class="w-q"><b>You are home: ${km(c.total)}, about ${mins(c.total)} minutes.</b> `;
  if (R.same) html += `This way kept ${pct(c.len[0], c.total)}% of the walk on main roads.</p>`;
  else if (chosen === 'main') html += `Keeping to main roads added ${Math.round(c.total - o.total)} m, about ${Math.max(1, mins(c.total) - mins(o.total))} more minutes, and kept ${pct(c.len[0], c.total)}% of the walk on roads that usually have more light, open shops and people at this hour.</p>`;
  else html += `The shortcut saved about ${Math.max(1, mins(o.total) - mins(c.total))} minutes, with ${km(c.len[2])} on lanes and back streets, the kind of streets that tend to empty out after dark.</p>`;
  if (c.names.length) html += `<p class="w-roads">Along the way: ${c.names.slice(0, 4).map(esc).join(', ')}.</p>`;
  html += '<p class="w-q">Whether a few minutes are worth a busier road is a choice many women weigh every night. My research measures what goes into that choice, street by street, and <a href="#startup">Netrica.AI</a> is building routes on it.</p><p class="w-more">' +
    (R.same ? '' : '<button type="button" class="w-btn" data-x="other">Walk the other way</button>') + '<button type="button" class="w-btn" data-x="reset">Another walk</button></p>';
  panel.innerHTML = html; wire();
}
function wire() {
  panel.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => {
    const w = D.walks[+b.dataset.w], p = D.places;
    start = { v: nearest(...p[w[0]]), name: w[0] }; end = { v: nearest(...p[w[1]]), name: w[1] }; compare();
  }));
  panel.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => walk(b.dataset.c)));
  panel.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.x === 'reset') intro(); else walk(chosen === 'short' ? 'main' : 'short');
  }));
}

/* ---------- tapping the map ---------- */
function tap(e) {
  if (anim) return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left - view.ox) / view.s, y = (e.clientY - r.top - view.oy) / view.s;
  const v = nearest(x, y); if (v < 0) return;
  if (!start || (start && end)) {
    start = { v, name: 'Your start' }; end = null; R = null; chosen = null;
    panel.innerHTML = '<p class="w-q"><b>Now tap where you are going.</b></p>' + again(); wire(); paint();
  } else if (v !== start.v) { end = { v, name: 'home' }; compare(); }
}

/* ---------- drawing ---------- */
function layer(colours, withGround) {
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
  const g = c.getContext('2d');
  if (withGround) { g.fillStyle = COL.ground; g.fillRect(0, 0, c.width, c.height); }
  g.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.ox, dpr * view.oy);
  if (withGround) { g.fillStyle = COL.water; g.fill(WATER); }
  g.lineCap = g.lineJoin = 'round';
  const zoom = Math.min(1.6, Math.max(.8, view.s / fitScale(full)));
  for (let k = 2; k >= 0; k--) { g.strokeStyle = colours[k]; g.lineWidth = WID[k] * zoom / view.s; g.stroke(ROAD[k]); }
  return c;
}
function fitScale(b) { return Math.min((cw - 32) / (b[2] - b[0] || 1), (ch - 32) / (b[3] - b[1] || 1)); }
function fit(b) {
  const pad = 36, s = Math.min(fitScale(full) * 6, Math.min((cw - 2 * pad) / (b[2] - b[0] || 1), (ch - 2 * pad) / (b[3] - b[1] || 1)));
  return { s, ox: cw / 2 - s * (b[0] + b[2]) / 2, oy: ch / 2 - s * (b[1] + b[3]) / 2 };
}
let target = null;
function flyTo(b) {
  target = b; if (!cw) return;
  const to = fit(b);
  if (still || !cw || !base) { view = to; cache(); paint(); return; }
  cancelAnimationFrame(anim); const from = { ...view }, t0 = performance.now(), ms = 650;
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    view = { s: from.s * Math.pow(to.s / from.s, e), ox: from.ox + (to.ox - from.ox) * e, oy: from.oy + (to.oy - from.oy) * e };
    base = layer(COL.road, true); paint();
    if (k < 1) anim = requestAnimationFrame(step); else { anim = 0; cache(); paint(); }
  };
  anim = requestAnimationFrame(step);
}
function cache() { base = layer(COL.road, true); lit = layer(COL.lit, false); }
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  dpr = Math.min(2, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  view = fit(target || full); cache(); paint();
}
const X = x => view.ox + x * view.s, Y = y => view.oy + y * view.s;
function line(pts, upto, colour, w, dash) {
  ctx.beginPath(); ctx.moveTo(X(pts[0]), Y(pts[1]));
  for (let j = 2; j < pts.length && j <= upto; j += 2) ctx.lineTo(X(pts[j]), Y(pts[j + 1]));
  ctx.setLineDash(dash || []); ctx.strokeStyle = colour; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]);
}
function pin(v, text, fill) {
  if (!v && v !== 0) return;
  const x = X(N[2 * v]), y = Y(N[2 * v + 1]);
  ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#0c0f15'; ctx.stroke();
  ctx.font = '700 12px "Courier Prime", "Courier New", monospace';
  // label above the pin (below it near the top edge), so it does not sit on the route
  const w = ctx.measureText(text).width + 10, left = Math.max(4, Math.min(cw - w - 4, x - w / 2)), top = y < 40 ? y + 12 : y - 32;
  ctx.fillStyle = 'rgba(12,15,21,.85)'; ctx.fillRect(left, top, w, 20);
  ctx.fillStyle = '#fff'; ctx.fillText(text, left + 5, top + 14);
}
function at(r, f) {   // point at a fraction of the way along a route
  const d = f * r.cum[r.cum.length - 1]; let i = 1; while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const k = (d - r.cum[i - 1]) / ((r.cum[i] - r.cum[i - 1]) || 1);
  return { x: r.pts[2 * i - 2] + (r.pts[2 * i] - r.pts[2 * i - 2]) * k, y: r.pts[2 * i - 1] + (r.pts[2 * i + 1] - r.pts[2 * i - 1]) * k, j: 2 * i - 2 };
}
function paint() {
  if (!base) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(base, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = ctx.lineJoin = 'round';
  if (R) {
    const order = chosen ? [chosen === 'short' ? 'main' : 'short'] : ['short', 'main'];
    order.forEach(k => line(R[k].pts, Infinity, COL[k], chosen ? 2 : 3.5, chosen ? [4, 6] : (k === 'short' ? [7, 5] : null)));
    if (chosen) {
      const r = R[chosen], p = at(r, walked);
      line(r.pts, Infinity, COL[chosen] + '55', 3.5);
      // the lamp: light the streets around the walker
      const Rr = 70 * dpr, px = X(p.x) * dpr, py = Y(p.y) * dpr;
      const t = document.createElement('canvas'); t.width = t.height = 2 * Rr; const g = t.getContext('2d');
      g.drawImage(lit, px - Rr, py - Rr, 2 * Rr, 2 * Rr, 0, 0, 2 * Rr, 2 * Rr);
      g.globalCompositeOperation = 'destination-in';
      const gr = g.createRadialGradient(Rr, Rr, 0, Rr, Rr, Rr); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.5, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 2 * Rr, 2 * Rr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const h = ctx.createRadialGradient(px, py, 0, px, py, Rr); h.addColorStop(0, 'rgba(255,190,100,.22)'); h.addColorStop(1, 'rgba(255,190,100,0)');
      ctx.fillStyle = h; ctx.fillRect(px - Rr, py - Rr, 2 * Rr, 2 * Rr); ctx.drawImage(t, px - Rr, py - Rr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pts = r.pts.slice(0, p.j + 2).concat([p.x, p.y]);
      line(pts, Infinity, COL[chosen], 4);
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    }
  }
  if (start) pin(start.v, start.name === 'Your start' ? 'You' : start.name, '#fff');
  if (end) pin(end.v, end.name === 'home' ? 'Home' : end.name, COL.main);
}
function clock(min) {
  const m = Math.round(min), h = 10 + Math.floor(m / 60), mm = m % 60;
  clockEl.textContent = `${h > 12 ? h - 12 : h}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'am' : 'pm'}`.replace(/^0:/, '12:');
}

/* ---------- walking ---------- */
function walk(which) {
  chosen = which; walked = 0; cancelAnimationFrame(anim);
  const r = R[which], total = mins(r.total);
  panel.innerHTML = `<p class="w-q"><b>Walking ${R.same ? 'home' : LABEL[which]}&hellip;</b></p><p class="w-more"><button type="button" class="w-btn" data-x="skip">Skip to the end</button></p>`;
  panel.querySelector('[data-x="skip"]').addEventListener('click', () => { cancelAnimationFrame(anim); anim = 0; walked = 1; clock(total); paint(); result(); });
  if (still) { walked = 1; clock(total); paint(); result(); return; }
  const ms = Math.min(9000, Math.max(3500, r.total * 2.6)), t0 = performance.now();
  const step = now => {
    walked = Math.min(1, (now - t0) / ms); clock(total * walked); paint();
    if (walked < 1) anim = requestAnimationFrame(step); else { anim = 0; result(); }
  };
  anim = requestAnimationFrame(step);
}

// load the streets when the game is about to be seen
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
  io.observe(box);
} else load();
box.hidden = false;
})();
