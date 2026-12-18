/* "Walk home at night": a game on central Bhopal's real streets (js/walk-data.js, from
   OpenStreetMap). Pick a walk, or tap a start and a destination. A woman stands at the start;
   the visitor holds a button to walk her home. Two routes are found on the street graph: the
   shortest one, and one that keeps to main roads (lanes count 3.5 times their length, connecting
   roads 1.6 times). Where the two part, she stops and the visitor chooses. On the way she says
   what the street is like, and she walks faster in lanes.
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
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = m => (m / 1000).toFixed(1) + ' km';
const mins = m => Math.max(1, Math.round(m / 80));          // walking at about 4.8 km/h
const pct = (a, b) => Math.round(100 * a / (b || 1));

let D, N, E, adj, grid, ROAD, WATER, full;
let dpr = 1, cw = 0, ch = 0, view = { s: 1, ox: 0, oy: 0 }, base = null, lit = null;
let start = null, end = null, R = null, chosen = null, anim = 0;
// the walk: d = distance along the route (map units), she moves while the button is held (or auto)
let d = 0, holding = false, auto = false, wanim = 0, last = 0, phase = 0, dir = 1, here = null, bubble = null, said = 0;
const KIND = ['a main road', 'a connecting road', 'a lane or back street'];
const SAY = [['Shops are still open.', 'People at the bus stop.', 'Bright here.', 'Traffic, and people around.'],
             ['Quieter now.', 'Fewer shops open.', 'A few people about.'],
             ['Nobody around.', 'Darker here. Walk faster.', 'Phone in hand, just in case.']];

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
  const pts = [N[2 * src], N[2 * src + 1]], len = [0, 0, 0], names = [], set = new Set(path), ed = [];
  let v = src;
  for (const ei of path) {
    const e = E[ei], fwd = e.a === v, g = [];
    ed.push({ i: pts.length / 2 - 1, k: e.k, nm: e.nm, L: e.L });
    for (let j = 0; j < e.g.length; j += 2) g.push(e.g[j], e.g[j + 1]);
    if (!fwd) for (let j = g.length - 2; j >= 0; j -= 2) pts.push(g[j], g[j + 1]); else pts.push(...g);
    v = fwd ? e.b : e.a; pts.push(N[2 * v], N[2 * v + 1]);
    len[e.k] += e.L;
    if (e.nm >= 0 && !names.includes(D.names[e.nm])) names.push(D.names[e.nm]);
  }
  const cum = [0]; for (let j = 2; j < pts.length; j += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]));
  ed.forEach(x => { x.d0 = cum[x.i]; });
  return { path, set, pts, cum, ed, T: cum[cum.length - 1], len, total: len[0] + len[1] + len[2], names };
}
function compare() {
  const a = route(start.v, end.v, COST.short), b = route(start.v, end.v, COST.main);
  if (!a || !b) { R = null; panel.innerHTML = '<p class="w-q">These two points are not joined by streets on the map. Try another pair.</p>' + again(); wire(); return; }
  let shared = 0; a.path.forEach(ei => { if (b.set.has(ei)) shared += E[ei].L; });
  R = { short: a, main: b, same: shared / a.total > .9 || b.total / a.total < 1.03 };
  let f = 0; while (f < a.path.length && f < b.path.length && a.path[f] === b.path[f]) f++;
  R.fork = R.same ? -1 : f;                                  // index of the first street that differs
  R.forkD = R.same ? 0 : (f < a.ed.length ? a.ed[f].d0 : a.T);
  R.speed = a.T / Math.min(12000, Math.max(5000, a.total * 3));   // map units per ms, both routes
  stopWalking(); chosen = R.same ? 'short' : null; d = 0; here = null; bubble = null; clock(0);
  dir = at(a, Math.min(1, 6 / a.T)).x >= a.pts[0] ? 1 : -1;
  const xs = [], ys = []; [a, b].forEach(r => { for (let j = 0; j < r.pts.length; j += 2) { xs.push(r.pts[j]); ys.push(r.pts[j + 1]); } });
  flyTo([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  if (!R.same && R.forkD === 0) fork(); else ready();
}

/* ---------- the panel ---------- */
function bar(r) {
  const p = r.len.map(l => (100 * l / r.total).toFixed(1));
  return `<span class="w-bar" aria-hidden="true"><i style="width:${p[0]}%"></i><i style="width:${p[1]}%"></i><i style="width:${p[2]}%"></i></span>`;
}
function again() { return '<p class="w-more"><button type="button" class="textlink" data-x="reset">Choose another walk</button></p>'; }
function intro() {
  stopWalking(); start = end = R = chosen = null; d = 0; clock(0);
  panel.innerHTML = '<p class="w-q"><b>It is 10 pm in Bhopal, and she is walking home.</b> Choose her walk, or tap the map: first where she is, then where she is going.</p><div class="w-walks">' +
    D.walks.map((w, i) => `<button type="button" data-w="${i}">${esc(w[0])} <span aria-hidden="true">&rarr;</span><span class="vh"> to </span> ${esc(w[1])}</button>`).join('') + '</div>';
  wire(); flyTo(full);
}
function ready() {
  const r = cur(), more = d > 0;
  panel.innerHTML = `<p class="w-q"><b>${esc(start.name)} to ${esc(end.name)}.</b> ` +
    (more ? `She takes ${chosen === 'short' && !R.same ? 'the shortcut' : R.same ? 'the way home' : 'the main roads'}.` :
     R.same ? 'Here the shortest way already keeps mostly to main roads.' : 'Hold the button to walk her home. Further on, the road splits and you choose her way.') + '</p>' +
    `<p class="w-now">${nowText(r)}</p>` +
    `<p class="w-go"><button type="button" class="w-hold">${more ? 'Hold to keep walking' : 'Hold to walk'}</button></p>` +
    '<p class="w-more"><button type="button" class="textlink" data-x="auto">Let her walk by herself</button> &middot; <button type="button" class="textlink" data-x="skip">Skip ahead</button> &middot; <button type="button" class="textlink" data-x="reset">Choose another walk</button></p>';
  const b = panel.querySelector('.w-hold');
  b.style.setProperty('--go', (100 * d / r.T).toFixed(1) + '%');
  b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* old browsers */ } go(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, halt));
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); go(); } });
  b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); halt(); } });
  wire(); paint();
}
function remaining(r, from) {   // what is left of a route after the fork
  const len = [0, 0, 0]; for (let i = from; i < r.ed.length; i++) len[r.ed[i].k] += r.ed[i].L;
  return { len, total: len[0] + len[1] + len[2] };
}
function fork() {
  stopWalking(); say('Which way?');
  const a = remaining(R.short, R.fork), b = remaining(R.main, R.fork), first = d === 0;
  panel.innerHTML = `<p class="w-q"><b>${first ? esc(start.name) + ' to ' + esc(end.name) + '. Two ways home.' : 'The road splits here.'}</b> Which way should she walk?</p><div class="w-opts">` +
    `<button type="button" class="w-opt short" data-c="short"><b>The shortcut</b><span>${km(a.total)}${first ? '' : ' more'} &middot; ${mins(a.total)} min</span>${bar(a)}<span>${pct(a.len[2], a.total)}% on lanes and back streets</span></button>` +
    `<button type="button" class="w-opt main" data-c="main"><b>Keep to main roads</b><span>${km(b.total)}${first ? '' : ' more'} &middot; ${mins(b.total)} min</span>${bar(b)}<span>${pct(b.len[0], b.total)}% on main roads</span></button>` +
    '</div><p class="w-key" aria-hidden="true"><i></i>main road <i></i>connecting road <i></i>lane or back street</p>' + again();
  wire(); paint();
}
function result() {
  stopWalking(); say('Home.');
  const c = R[chosen], o = R[chosen === 'short' ? 'main' : 'short'];
  let html = `<p class="w-q"><b>She is home: ${km(c.total)}, about ${mins(c.total)} minutes.</b> `;
  if (R.same) html += `This way kept ${pct(c.len[0], c.total)}% of the walk on main roads.</p>`;
  else if (chosen === 'main') html += `Keeping to main roads added ${Math.round(c.total - o.total)} m, about ${Math.max(1, mins(c.total) - mins(o.total))} more minutes, and kept ${pct(c.len[0], c.total)}% of the walk on roads that usually have more light, open shops and people at this hour.</p>`;
  else html += `The shortcut saved about ${Math.max(1, mins(o.total) - mins(c.total))} minutes, with ${km(c.len[2])} on lanes and back streets, the kind of streets that tend to empty out after dark.</p>`;
  if (c.names.length) html += `<p class="w-roads">Along the way: ${c.names.slice(0, 4).map(esc).join(', ')}.</p>`;
  html += '<p class="w-q">Whether a few minutes are worth a busier road is a choice many women weigh every night. My research measures what goes into that choice, street by street, and <a href="#startup">Netrica.AI</a> is building routes on it.</p><p class="w-more">' +
    (R.same ? '' : '<button type="button" class="w-btn" data-x="other">Walk the other way</button>') + '<button type="button" class="w-btn" data-x="reset">Another walk</button></p>';
  panel.innerHTML = html; wire(); paint();
}
function wire() {
  panel.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => {
    const w = D.walks[+b.dataset.w], p = D.places;
    start = { v: nearest(...p[w[0]]), name: w[0] }; end = { v: nearest(...p[w[1]]), name: w[1] }; compare();
  }));
  panel.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => {
    const keep = auto; chosen = b.dataset.c; ready(); if (keep) { auto = true; run(); }
  }));
  panel.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => {
    const x = b.dataset.x;
    if (x === 'reset') intro();
    else if (x === 'other') { chosen = chosen === 'short' ? 'main' : 'short'; d = R.forkD; here = null; ready(); auto = true; run(); }
    else if (x === 'auto') { if (auto) auto = false; else { auto = true; run(); } }
    else if (x === 'skip') { stopWalking(); d = stopAt(); arrive(); }
  }));
}

/* ---------- tapping the map ---------- */
function tap(e) {
  if (anim || wanim) return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left - view.ox) / view.s, y = (e.clientY - r.top - view.oy) / view.s;
  const v = nearest(x, y); if (v < 0) return;
  if (!start || (start && end)) {
    stopWalking(); start = { v, name: 'Start' }; end = null; R = null; chosen = null;
    panel.innerHTML = '<p class="w-q"><b>Now tap where she is going.</b></p>' + again(); wire(); paint();
  } else if (v !== start.v) { end = { v, name: 'Home' }; compare(); }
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
function fit(b) {   // room above the route for her and what she says
  const pad = 36, top = b === full ? pad : 92, s = Math.min(fitScale(full) * 6, Math.min((cw - 2 * pad) / (b[2] - b[0] || 1), (ch - pad - top) / (b[3] - b[1] || 1)));
  return { s, ox: cw / 2 - s * (b[0] + b[2]) / 2, oy: top + (ch - pad - top) / 2 - s * (b[1] + b[3]) / 2 };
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
function pin(v, text, fill, below) {
  if (!v && v !== 0) return;
  const x = X(N[2 * v]), y = Y(N[2 * v + 1]);
  ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#0c0f15'; ctx.stroke();
  ctx.font = '700 13.5px "Courier Prime", "Courier New", monospace';
  // label above the pin (below it near the top edge), so it does not sit on the route
  const w = ctx.measureText(text).width + 10, left = Math.max(4, Math.min(cw - w - 4, x - w / 2)), top = below || y < 40 ? y + 12 : y - 34;
  ctx.fillStyle = 'rgba(12,15,21,.85)'; ctx.fillRect(left, top, w, 22);
  ctx.fillStyle = '#fff'; ctx.fillText(text, left + 5, top + 15.5);
}
function at(r, f) {   // point at a fraction of the way along a route
  const d = f * r.cum[r.cum.length - 1]; let i = 1; while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const k = (d - r.cum[i - 1]) / ((r.cum[i] - r.cum[i - 1]) || 1);
  return { x: r.pts[2 * i - 2] + (r.pts[2 * i] - r.pts[2 * i - 2]) * k, y: r.pts[2 * i - 1] + (r.pts[2 * i + 1] - r.pts[2 * i - 1]) * k, j: 2 * i - 2 };
}
function lamp(x, y) {   // light the streets around her
  const Rr = 70 * dpr, px = X(x) * dpr, py = Y(y) * dpr;
  const t = document.createElement('canvas'); t.width = t.height = 2 * Rr; const g = t.getContext('2d');
  g.drawImage(lit, px - Rr, py - Rr, 2 * Rr, 2 * Rr, 0, 0, 2 * Rr, 2 * Rr);
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createRadialGradient(Rr, Rr, 0, Rr, Rr, Rr); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.5, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 2 * Rr, 2 * Rr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const h = ctx.createRadialGradient(px, py, 0, px, py, Rr); h.addColorStop(0, 'rgba(255,190,100,.22)'); h.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = h; ctx.fillRect(px - Rr, py - Rr, 2 * Rr, 2 * Rr); ctx.drawImage(t, px - Rr, py - Rr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function woman(x, y, moving) {   // a small walking figure in a kurta and dupatta, feet at (x, y)
  const a = moving ? Math.sin(phase) * .55 : 0, bob = moving ? -Math.abs(Math.cos(phase)) * 1.2 : 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(1.35 * dir, 1.35);
  ctx.beginPath(); ctx.ellipse(0, 1, 8, 2.6, 0, 0, 7); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill();
  ctx.translate(0, bob); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const leg = s => { ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(Math.sin(s) * 11, -11 + Math.cos(s) * 11); ctx.stroke(); };
  ctx.lineWidth = 3; ctx.strokeStyle = '#8f8a80'; leg(-a); ctx.strokeStyle = '#e8e2d6'; leg(a);
  ctx.beginPath(); ctx.moveTo(-1, -22); ctx.quadraticCurveTo(-9, -15 + a * 3, -8 - Math.abs(a) * 3, -6); ctx.lineWidth = 2.6; ctx.strokeStyle = '#ffd27a'; ctx.stroke();   // dupatta
  ctx.beginPath(); ctx.moveTo(-3.2, -22); ctx.lineTo(3.2, -22); ctx.lineTo(5.8, -9); ctx.lineTo(-5.8, -9); ctx.closePath();
  ctx.fillStyle = '#e0703a'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,240,220,.7)'; ctx.stroke();                     // kurta
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(-Math.sin(a) * 7, -13); ctx.lineWidth = 2.4; ctx.strokeStyle = '#c68a5e'; ctx.stroke();   // arm
  ctx.beginPath(); ctx.arc(.6, -26, 3.8, 0, 7); ctx.fillStyle = '#c68a5e'; ctx.fill();                                                  // head
  ctx.beginPath(); ctx.arc(.6, -26.4, 4, Math.PI * .55, Math.PI * 1.75); ctx.lineTo(.6, -26.4); ctx.fillStyle = '#241812'; ctx.fill();
  ctx.beginPath(); ctx.arc(-3.6, -27.5, 2.2, 0, 7); ctx.fill();                                                                         // hair and bun
  ctx.beginPath(); ctx.arc(.6, -26, 4.4, 0, 7); ctx.lineWidth = .8; ctx.strokeStyle = 'rgba(255,240,220,.55)'; ctx.stroke();
  ctx.restore();
}
function talk(x, y, now) {   // what she says, above her head
  if (!bubble) return;
  const age = now - bubble.t, alpha = Math.max(0, Math.min(1, age / 150, (3200 - age) / 500));
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = 'italic 14px Georgia, serif';
  const w = ctx.measureText(bubble.text).width + 16, left = Math.max(4, Math.min(cw - w - 4, x - w / 2)), top = Math.max(4, y - 76);
  ctx.fillStyle = 'rgba(250,246,238,.95)'; ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(left, top, w, 24, 8); else ctx.rect(left, top, w, 24); ctx.fill();
  const tx = Math.max(left + 8, Math.min(left + w - 8, x));
  ctx.beginPath(); ctx.moveTo(tx - 5, top + 24); ctx.lineTo(tx, top + 30); ctx.lineTo(tx + 5, top + 24); ctx.fill();
  ctx.fillStyle = '#1d1c1a'; ctx.fillText(bubble.text, left + 8, top + 16); ctx.restore();
}
function paint(now) {
  if (!base) return;
  now = now || performance.now();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(base, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = ctx.lineJoin = 'round';
  let her = null;
  if (R) {
    const order = chosen && !R.same ? [chosen === 'short' ? 'main' : 'short'] : R.same ? [] : ['short', 'main'];
    order.forEach(k => line(R[k].pts, Infinity, COL[k], chosen ? 2 : 3.5, chosen ? [4, 6] : (k === 'short' ? [7, 5] : null)));
    const r = cur(), p = at(r, d / r.T);
    if (chosen) line(r.pts, Infinity, COL[chosen] + '66', 3.5);
    lamp(p.x, p.y);
    if (d > 0) line(r.pts.slice(0, p.j + 2).concat([p.x, p.y]), Infinity, chosen ? COL[chosen] : '#f4efe6', 4);
    if (R.fork > 0 && !chosen) { const q = at(R.short, R.forkD / R.short.T);
      ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), 5, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = '#f4efe6'; ctx.stroke(); }
    her = p;
  }
  if (start) pin(start.v, start.name, '#fff', !!R && d * view.s < 60);   // label under the pin until she is clear of it
  if (end) pin(end.v, end.name, COL.main);
  if (her) { const x = X(her.x), y = Y(her.y); woman(x, y, holding || auto); talk(x, y, now); }
}
function clock(min) {
  const m = Math.round(min), h = 10 + Math.floor(m / 60), mm = m % 60;
  clockEl.textContent = `${h > 12 ? h - 12 : h}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'am' : 'pm'}`.replace(/^0:/, '12:');
}

/* ---------- walking ---------- */
const cur = () => R[chosen || 'short'];
function street(r, at) { let i = 0; while (i < r.ed.length - 1 && r.ed[i + 1].d0 <= at) i++; return r.ed[i]; }
function nowText(r) {
  const e = street(r, d); if (!e) return '';
  const nm = e.nm >= 0 ? D.names[e.nm] : '';
  return (d > 0 ? 'Now on ' : 'Starting on ') + (nm ? `<b>${esc(nm)}</b>, ${KIND[e.k]}` : KIND[e.k]) + `.<span aria-hidden="true"> ${km(Math.max(0, r.total * (1 - d / r.T)))} to go.</span>`;
}
function say(text) { bubble = { text, t: performance.now() }; }
function stopAt() { return !chosen && R.fork >= 0 ? R.forkD : cur().T; }
function stopWalking() { holding = auto = false; cancelAnimationFrame(wanim); wanim = 0; }
function go() { if (!R) return; holding = true; run(); }
function halt() { holding = false; }
function run() {
  if (still) { d = stopAt(); arrive(); return; }
  if (wanim) return;
  last = performance.now(); wanim = requestAnimationFrame(step);
}
function step(now) {
  const dt = Math.min(50, now - last); last = now;
  if (!holding && !auto) { wanim = 0; label('Hold to keep walking'); paint(now); return; }
  const r = cur(), e = street(r, d), fast = e.k === 2 ? 1.35 : 1;
  d = Math.min(stopAt(), d + R.speed * fast * dt);
  phase += dt * .013 * fast;
  const p = at(r, Math.min(.999, d / r.T)), q = at(r, Math.min(1, (d + 2) / r.T));
  if (Math.abs(q.x - p.x) > .05) dir = q.x > p.x ? 1 : -1;
  const now2 = street(r, d);
  if (!here || now2.k !== here.k) say(SAY[now2.k][said++ % SAY[now2.k].length]);
  here = now2;
  const t = nowText(r), n = panel.querySelector('.w-now'); if (n && n.dataset.t !== t) { n.innerHTML = t; n.dataset.t = t; }
  clock(mins(r.total) * d / r.T);
  const b = panel.querySelector('.w-hold');
  if (b) b.style.setProperty('--go', (100 * d / r.T).toFixed(1) + '%');
  label('Walking…');
  paint(now);
  if (d >= stopAt()) { wanim = 0; arrive(); return; }
  wanim = requestAnimationFrame(step);
}
function label(t) {
  const b = panel.querySelector('.w-hold'); if (b && b.textContent !== t) b.textContent = t;
  const a = panel.querySelector('[data-x="auto"]'), u = auto ? 'Pause' : 'Let her walk by herself'; if (a && a.textContent !== u) a.textContent = u;
}
function arrive() {   // she has reached the fork, or home
  const r = cur(); clock(mins(r.total) * d / r.T);
  if (!chosen && R.fork >= 0) { const keep = auto; fork(); auto = keep; }
  else result();
}

// load the streets when the game is about to be seen
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
  io.observe(box);
} else load();
box.hidden = false;
})();
