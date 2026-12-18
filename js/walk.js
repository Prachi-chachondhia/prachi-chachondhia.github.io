/* "Walk her home": a game on central Bhopal's real streets (js/walk-data.js, from OpenStreetMap:
   streets, water, parks, landmarks). Pick a walk, or tap a start and a destination. A woman stands
   at the start; the visitor holds a button to walk her home. Two routes are found on the street
   graph: the shortest one, and one that keeps to main roads (lanes count 3.5 times their length,
   connecting roads 1.6 times). Where the two part, she stops and the visitor chooses.
   Night (10 pm) or Day (2 pm): the streets carry a SIMULATION, placed by road type and hour with a
   fixed random seed: groups of people (men only, mixed, women only), streetlights (some broken),
   roadside trees, shops and chai stalls, and traffic. She stops to look at what she likes, thinks
   out loud, and after dark hurries past groups of men and dark stretches; a face on the map shows
   how she feels. At night the visitor can light up the dark stretches of her way and walk it again.
   Not survey data and not safety advice; no study numbers are used. */
(function () {
'use strict';
const box = document.getElementById('walkgame');
if (!box || !box.querySelector('canvas').getContext) return;
const cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
const panel = box.querySelector('.walk-panel'), clockEl = box.querySelector('.walk-clock');
const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const whenBtns = Array.from(box.querySelectorAll('.walk-when button'));
const PAL = {
  night: { ground: '#0c0f15', water: '#14293b', green: '#11221a', lake: 'rgba(150,190,222,.8)',
    road: ['rgba(239,180,92,.6)', 'rgba(239,180,92,.32)', 'rgba(214,200,176,.15)'], lit: ['#ffe4ab', '#ffd690', '#f1c27e'],
    short: '#9fcbff', main: '#ffc45e', trail: '#f4efe6', men: '#6aaaff', women: '#ff86bb', tree: 'rgba(86,168,110,.85)',
    halo: 'rgba(12,15,21,.92)', label: '#f1ebe0', badge: 'rgba(250,244,232,.96)', ring: 'rgba(255,196,94,.85)', glyph: '#3a2f22',
    post: '#a7adb8', dead: '#4b505a', bark: '#7a5a3c', leaf: '#2f7a4a', leafHi: '#55a36c', spot: '255,196,94', shade: 'rgba(0,0,0,.45)' },
  day: { ground: '#efe9dd', water: '#a6c8da', green: '#cfe2bb', lake: 'rgba(36,86,128,.85)',
    road: ['rgba(70,64,56,.78)', 'rgba(70,64,56,.5)', 'rgba(70,64,56,.2)'], lit: null,
    short: '#1f6fc4', main: '#c46f12', trail: '#2b2722', men: '#2f6fce', women: '#cf3f86', tree: 'rgba(74,138,52,.9)',
    halo: 'rgba(250,247,240,.94)', label: '#2b2722', badge: '#fffdf8', ring: 'rgba(58,47,34,.55)', glyph: '#3a2f22',
    post: '#7d776c', dead: '#7d776c', bark: '#7a5534', leaf: '#4f9a3a', leafHi: '#7cc464', spot: '196,111,18', shade: 'rgba(60,50,40,.22)' }
};
let TIME = 'night';
const P = () => PAL[TIME];
const WID = [2.2, 1.4, .7];
const COST = { short: [1, 1, 1], main: [1, 1.6, 3.5] };
// the simulation, by road type [main, connecting, lane]
const LAMP = [[32, .08], [45, .25], [60, .5]];                       // streetlight spacing (m) and share missing
const TREE = [.22, .32, .3];                                         // share of streets with roadside trees
const SHOP = [1.1, .55, .18];                                        // shops and stalls per 100 m
const OPEN = { night: [.6, .35, .12], day: [.92, .85, .7] };         // share of them open
const CROWD = { night: [.55, .35, .18], day: [.9, .7, .45] };        // groups of people per 100 m
const MIX = { night: [[.38, .5], [.55, .35], [.7, .22]], day: [[.2, .6], [.2, .55], [.15, .5]] };   // share men only, mixed (rest: women only)
const THINK = {
  night: {
    men: ["Only men standing there. I'll walk faster.", "A group of men. Don't look, keep walking.", 'Men at the corner. Phone in hand.'],
    mixed: ['Families still out. Good.', 'Women and men around. I feel okay.', 'People about. That helps!'],
    women: ['Other women walking too. Good!', 'Women out at this hour. I like that.'],
    dark: ['No streetlights for a while\u2026', 'So dark here. Walk faster.', "Can't see who's ahead."],
    light: ['A streetlight! I can see again.', 'Light here. I can breathe.'],
    newlight: ['New lights! I can see the whole lane.', 'So much better with light.', 'Bright all the way now!'],
    trees: ['Lovely trees, but they hide the light.', 'Dark under the trees.'],
    park: ["The park is dark. Can't see inside.", 'Empty park. Keep going.'],
    shop: ['Shops still open. Feels alive!', 'Light from the shops. Nice.'],
    chai: ['A chai stall, still busy. Nice!', 'Chai at this hour? Tempting.'],
    road: [['Busy main road. Bright here.', 'People at the bus stop.'], ['Quieter now.', 'Fewer shops open.'], ['A lane. Nobody around.', 'Narrow lane. Keep going.']]
  },
  day: {
    men: ['A few men chatting. Fine in daylight.', 'Men at the tea stall. Busy enough.'],
    mixed: ['Busy, happy street!', 'Lots of people around. Love it.'],
    women: ['Women shopping and chatting. Love this street!', 'Other women around. Nice.'],
    trees: ['Shade! Thank you, trees.', 'So green here, I love it!'],
    park: ['Kids playing in the park. So lively!', 'The park is full of people.'],
    traffic: ['So much traffic. Careful crossing\u2026', 'Wait for a gap\u2026 now!', 'No proper footpath here. Careful.'],
    shop: ['Shops everywhere! Window shopping later.', 'Fresh fruit on that cart!'],
    chai: ['Chai stall! Tempting.', 'Smell of samosas. Not now\u2026 maybe.'],
    road: [['Busy main road.', 'Buses, autos, everyone!'], ['A calmer road.', 'Some shops, some homes.'], ['Narrow lane, houses close by.', 'Quiet lane. Fine by day.']]
  }
};
const PRIO = { men: 5, dark: 4, newlight: 4, women: 3, mixed: 3, light: 3, mark: 3, park: 2, trees: 2, traffic: 2, shop: 2, road: 1 };
// what she stops to look at (and think about) before walking on
const LOOK = new Set(['light', 'newlight', 'women', 'mixed', 'shop', 'mark', 'trees', 'park', 'traffic']);
const PAUSE = 1500, DOTS = 520;
// how she feels: a level between 0 and 1 that each thing she passes moves, drifting back to what the street is like
const BASE = { night: [.72, .55, .4], day: [.74, .84, .82] };
const MOODD = { night: { men: -.2, dark: -.15, light: .12, newlight: .1, women: .12, mixed: .1, shop: .08, park: -.06, trees: -.04, mark: .05 },
  day: { men: -.04, traffic: -.08, trees: .08, park: .08, women: .06, mixed: .05, shop: .05, mark: .05 } };
const EASE = .62;
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = m => (m / 1000).toFixed(1) + ' km';
const mins = m => Math.max(1, Math.round(m / 80));          // walking at about 4.8 km/h
const pct = (a, b) => Math.round(100 * a / (b || 1));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const clamp = v => Math.max(0, Math.min(1, v));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

let D, N, E, adj, grid, ROAD, WATER, GREEN, GB, full, GLOW;
let dpr = 1, cw = 0, ch = 0, view = { s: 1, ox: 0, oy: 0 }, base = null, lit = null, bview = view;
// while she walks the camera follows her at street level, over a sheet drawn once for the two routes
let follow = false, st = null, camFrom = null, camT0 = 0;
let start = null, end = null, R = null, chosen = null, anim = 0;
// the walk: d = distance along the route (map units), she moves while the button is held (or auto)
let d = 0, holding = false, auto = false, wanim = 0, last = 0, phase = 0, dir = 1, here = null, bubble = null, said = 0, evi = 0;
let onSheet = false, ambUntil = 0, pauseUntil = 0, lastPause = -1e9, mood = .6, party = null, resTok = 0, vlast = 0, amb = 0, ambLast = 0, onScreen = true;
const count = {};
const KIND = ['a main road', 'a connecting road', 'a lane or back street'];

// how she feels, as a face on the map
const moodEl = document.createElement('span');
moodEl.className = 'walk-mood'; moodEl.hidden = true;
moodEl.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.6"/><circle class="e" cx="7" cy="8.2" r="1.15"/><circle class="e" cx="13" cy="8.2" r="1.15"/><path class="m" d="M6 12.6Q10 14 14 12.6"/></svg><b>She feels</b> <span></span>';
box.querySelector('.walk-map').appendChild(moodEl);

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
  GREEN = new Path2D();
  GB = D.green.map(r => { GREEN.moveTo(r[0], r[1]); let b = [r[0], r[1], r[0], r[1]];
    for (let j = 2; j < r.length; j += 2) { GREEN.lineTo(r[j], r[j + 1]); b = [Math.min(b[0], r[j]), Math.min(b[1], r[j + 1]), Math.max(b[2], r[j]), Math.max(b[3], r[j + 1])]; }
    GREEN.closePath(); return b; });
  simulate();
  GLOW = document.createElement('canvas'); GLOW.width = GLOW.height = 64;
  { const g = GLOW.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,214,130,.55)'); gr.addColorStop(.35, 'rgba(255,196,100,.22)'); gr.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  whenBtns.forEach(b => b.addEventListener('click', () => setTime(b.dataset.t)));
  full = [0, 0, D.w, D.h];
  new ResizeObserver(resize).observe(cv);
  cv.addEventListener('click', tap);
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { onScreen = es.some(e => e.isIntersecting); wake(); }).observe(box);
  document.addEventListener('visibilitychange', wake);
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

/* ---------- the simulation: streetlights, trees, shops and people on every street ---------- */
function simulate() {
  E.forEach((e, i) => {
    const pts = [N[2 * e.a], N[2 * e.a + 1]].concat(e.g, [N[2 * e.b], N[2 * e.b + 1]]), C = [0];
    for (let j = 2; j < pts.length; j += 2) C.push(C[C.length - 1] + Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]));
    e.P = pts; e.C = C; e.Lu = C[C.length - 1] || 1;
    const r = rng(i * 7919 + 17), [sp, miss] = LAMP[e.k], n = Math.floor(e.L / sp);
    e.lamps = []; e.dead = [];   // a missing light is sometimes a broken one: a post with no light
    for (let j = 0; j < n; j++) { if (r() > miss) e.lamps.push((j + .5) / n); else if (r() < .5) e.dead.push((j + .5) / n); }
    e.tree = r() < TREE[e.k] ? (r() < .4 ? 2 : 1) : 0;
    const s = rng(i * 48271 + 11); e.shops = [];
    for (let exp = SHOP[e.k] * e.L / 100; exp > 0; exp -= 1) {
      if (s() >= Math.min(1, exp)) continue;
      e.shops.push({ t: .08 + .84 * s(), side: s() < .5 ? -1 : 1, chai: s() < .25, hue: Math.floor(s() * 4), open: { night: s() < OPEN.night[e.k], day: s() < OPEN.day[e.k] } });
    }
    e.ppl = {};
    ['night', 'day'].forEach((t, ti) => {
      const q = rng(i * 104729 + 3 + ti * 991), list = [], m = MIX[t][e.k];
      for (let exp = CROWD[t][e.k] * e.L / 100; exp > 0; exp -= 1) {
        if (q() >= Math.min(1, exp)) continue;
        const u = q();
        list.push({ t: .1 + .8 * q(), side: q() < .5 ? -1 : 1, kind: u < m[0] ? 'men' : u < m[0] + m[1] ? 'mixed' : 'women', n: 2 + Math.floor(q() * 3) });
      }
      e.ppl[t] = list;
    });
  });
}
function onEdge(e, t) {   // point, normal and direction at a fraction of a street
  const dd = t * e.Lu, C = e.C, p = e.P; let j = 1; while (j < C.length - 1 && C[j] < dd) j++;
  const k = (dd - C[j - 1]) / ((C[j] - C[j - 1]) || 1), x0 = p[2 * j - 2], y0 = p[2 * j - 1], x1 = p[2 * j], y1 = p[2 * j + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1;
  return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, nx: -(y1 - y0) / L, ny: (x1 - x0) / L, tx: (x1 - x0) / L, ty: (y1 - y0) / L };
}
function pip(r, x, y) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function inPark(x, y) { for (let i = 0; i < GB.length; i++) { const b = GB[i]; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (pip(D.green[i], x, y)) return true; } return false; }
function events(r) {   // what she will pass, as distances along the route
  const ev = [], L = (r.extra || []).slice(), push = (dd, kind, extra) => ev.push(Object.assign({ d: dd, kind }, extra));
  let lastTree = -1e9, lastTraffic = -1e9, lastShop = -1e9;
  r.ed.forEach(x => {
    const e = E[x.ei], along = t => x.d0 + (x.fwd ? t : 1 - t) * e.Lu;
    e.lamps.forEach(t => L.push(along(t)));
    e.ppl[TIME].forEach(c => push(along(c.t), c.kind, { n: c.n }));
    e.shops.forEach(s => { const at = along(s.t); if (s.open[TIME] && Math.abs(at - lastShop) > 90) { push(at, 'shop', { chai: s.chai }); lastShop = at; } });
    if (e.tree && x.d0 - lastTree > 150) { push(x.d0 + e.Lu * .2, 'trees'); lastTree = x.d0; }
    if (TIME === 'day' && e.k === 0 && x.d0 - lastTraffic > 250) { push(x.d0 + e.Lu * .3, 'traffic'); lastTraffic = x.d0; }
  });
  L.sort((a, b) => a - b); r.lampsD = L;
  if (TIME === 'night') { let prev = 0; L.concat([r.T]).forEach(l => { if (l - prev > 70) { push(prev + 14, 'dark'); if (l < r.T) push(l - 6, 'light'); } prev = l; }); }
  if (r.extra) { let lastNew = -1e9; r.extra.forEach(s => { if (s - lastNew > 140) { push(s - 4, 'newlight'); lastNew = s; } }); }
  let inP = false, lastPark = -1e9;
  for (let s = 0; s < r.T; s += 12) {
    const p = at(r, s / r.T), yes = inPark(p.x, p.y) || inPark(p.x + 10, p.y) || inPark(p.x - 10, p.y) || inPark(p.x, p.y + 10) || inPark(p.x, p.y - 10);
    if (yes && !inP && s - lastPark > 200) { push(s, 'park'); lastPark = s; } inP = yes;
  }
  D.marks.forEach(m => { let best = 1e9, bd = 0; for (let s = 0; s <= r.T; s += 15) { const p = at(r, s / r.T), dd = Math.hypot(p.x - m[0], p.y - m[1]); if (dd < best) { best = dd; bd = s; } }
    if (best < 110) push(Math.max(0, bd - 20), 'mark', { name: m[3] }); });
  ev.sort((a, b) => a.d - b.d); r.ev = ev;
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
    ed.push({ i: pts.length / 2 - 1, k: e.k, nm: e.nm, L: e.L, ei, fwd });
    for (let j = 0; j < e.g.length; j += 2) g.push(e.g[j], e.g[j + 1]);
    if (!fwd) for (let j = g.length - 2; j >= 0; j -= 2) pts.push(g[j], g[j + 1]); else pts.push(...g);
    v = fwd ? e.b : e.a; pts.push(N[2 * v], N[2 * v + 1]);
    len[e.k] += e.L;
    if (e.nm >= 0 && !names.includes(D.names[e.nm])) names.push(D.names[e.nm]);
  }
  const cum = [0]; for (let j = 2; j < pts.length; j += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]));
  ed.forEach(x => { x.d0 = cum[x.i]; });
  const r = { path, set, pts, cum, ed, T: cum[cum.length - 1], len, total: len[0] + len[1] + len[2], names };
  events(r); return r;
}
function compare() {
  const a = route(start.v, end.v, COST.short), b = route(start.v, end.v, COST.main);
  if (!a || !b) { R = null; showMood(); panel.innerHTML = '<p class="w-q">These two points are not joined by streets on the map. Try another pair.</p>' + again(); wire(); return; }
  let shared = 0; a.path.forEach(ei => { if (b.set.has(ei)) shared += E[ei].L; });
  R = { short: a, main: b, same: shared / a.total > .9 || b.total / a.total < 1.03 };
  let f = 0; while (f < a.path.length && f < b.path.length && a.path[f] === b.path[f]) f++;
  R.fork = R.same ? -1 : f;                                  // index of the first street that differs
  R.forkD = R.same ? 0 : (f < a.ed.length ? a.ed[f].d0 : a.T);
  R.speed = a.T / Math.min(19000, Math.max(8500, a.total * 4.4));   // map units per ms, both routes: an unhurried walk
  follow = false; st = null; party = null; resTok++;
  R.corr = new Set(); [a, b].forEach(r => r.path.forEach(ei => { R.corr.add(ei); const e = E[ei]; adj[e.a].forEach(x => R.corr.add(x)); adj[e.b].forEach(x => R.corr.add(x)); }));
  people(); traffic(start.v);
  stopWalking(); chosen = R.same ? 'short' : null; d = 0; evi = 0; here = null; bubble = null; pauseUntil = 0; clock(0);
  mood = setOut(a); showMood();
  dir = at(a, Math.min(1, 6 / a.T)).x >= a.pts[0] ? 1 : -1;
  const xs = [], ys = []; [a, b].forEach(r => { for (let j = 0; j < r.pts.length; j += 2) { xs.push(r.pts[j]); ys.push(r.pts[j + 1]); } });
  flyTo([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  if (!R.same && R.forkD === 0) fork(); else ready();
  wake();
}
function people() {   // groups standing beside the streets near the two routes, in map units
  R.crowd = [];
  R.corr.forEach(ei => { const e = E[ei]; e.ppl[TIME].forEach((c, j) => {
    const q = onEdge(e, c.t); R.crowd.push({ x: q.x + q.nx * 8 * c.side, y: q.y + q.ny * 8 * c.side, kind: c.kind, n: c.n, s: (ei * 7 + j) % 97 }); }); });
}
function traffic(seed) {   // autos, cars, bikes and buses on the main and connecting roads near the routes
  const roads = Array.from(R.corr).filter(ei => E[ei].k <= 1), len = roads.reduce((a, ei) => a + E[ei].L, 0), q = rng(4242 + seed);
  const n = roads.length ? Math.min(26, Math.round(len / (TIME === 'night' ? 120 : 55))) : 0;
  const COLS = ['#d9534f', '#4f7bd9', '#ece8df', '#3b3f46', '#8e6bd1', '#e0883a'];
  R.cars = Array.from({ length: n }, () => { const u = q();
    return { ei: roads[Math.floor(q() * roads.length)], t: q(), fwd: q() < .5, sp: 2.2 + q() * 2.6, type: u < .38 ? 'auto' : u < .7 ? 'car' : u < .9 ? 'bike' : 'bus', col: COLS[Math.floor(q() * COLS.length)] }; });
}
function drive(dt) {   // move the traffic along the streets, turning at junctions
  if (!R || !R.cars || !dt) return;
  R.cars.forEach(c => {
    const e = E[c.ei]; c.t += (c.fwd ? 1 : -1) * c.sp * R.speed * dt / e.Lu;
    if (c.t <= 1 && c.t >= 0) return;
    const node = c.t > 1 ? e.b : e.a, nxt = adj[node].filter(x => x !== c.ei && R.corr.has(x) && E[x].k <= 1);
    if (nxt.length) { const ni = nxt[Math.floor(Math.random() * nxt.length)]; c.ei = ni; c.fwd = E[ni].a === node; c.t = c.fwd ? 0 : 1; }
    else { c.fwd = !c.fwd; c.t = clamp(c.t); }
  });
}

/* ---------- how she feels ---------- */
function gapAt(r, pos) {   // distance to the nearest streetlight
  const L = r.lampsD; let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m] < pos) lo = m + 1; else hi = m; }
  return Math.min(lo < L.length ? L[lo] - pos : 1e9, lo > 0 ? pos - L[lo - 1] : 1e9);
}
const setOut = r => (baseAt(r, 0) + .7) / 2;   // she sets out in between: hopeful, and watching the street
function baseAt(r, pos) { return BASE[TIME][street(r, pos).k] - (TIME === 'night' && gapAt(r, pos) > 35 ? .14 : 0); }
function feel(kind) { const v = MOODD[TIME][kind]; if (v) mood = clamp(mood + v); }
function drift(r, dd) { if (dd > 0) mood += (baseAt(r, d) - mood) * Math.min(1, dd * .004); }
function moodRun(r, upto) {   // the same rules, run over a whole route: share of the way she was at ease
  const T = upto === undefined ? r.T : upto, sm = []; let m = setOut(r), ease = 0, i = 0;
  for (let s = 0; s < T; s += 10) {
    while (i < r.ev.length && r.ev[i].d <= s) { const v = MOODD[TIME][r.ev[i].kind]; if (v) m = clamp(m + v); i++; }
    const h = Math.min(10, T - s); if (m >= EASE) ease += h; sm.push(m);
    m += (baseAt(r, s) - m) * Math.min(1, h * .004);
  }
  return { pct: Math.round(100 * ease / (T || 1)), m, s: sm };
}
function strips(rows) {   // how she felt along the way, from start to home: one coloured band per walk
  const st = v => v >= EASE ? 0 : v >= .38 ? 1 : 2, COL = ['#7ddc8a', '#ffc45e', '#ff7a6b'];
  const band = sm => { let out = '', i = 0; while (i < sm.length) { const k = st(sm[i]); let j = i; while (j < sm.length && st(sm[j]) === k) j++;
    out += `<rect x="${i}" width="${j - i}" height="1" fill="${COL[k]}"/>`; i = j; } return `<svg viewBox="0 0 ${sm.length} 1" preserveAspectRatio="none">${out}</svg>`; };
  return '<div class="w-felt" aria-hidden="true"><p class="w-felt-h">How she felt, from start to home</p>' +
    rows.map(([label, sm]) => `<div class="w-band">${label ? `<span>${label}</span>` : ''}${band(sm)}</div>`).join('') +
    '<p class="w-felt-k"><i class="e"></i>at ease <i class="a"></i>alert <i class="u"></i>uneasy</p></div>';
}
function showMood() {
  if (!R) { moodEl.hidden = true; return; }
  const w = mood >= EASE ? 'at ease' : mood >= .38 ? 'alert' : 'uneasy', c = (mood - .5) * 7;
  moodEl.hidden = false;
  if (moodEl.dataset.m !== w) { moodEl.dataset.m = w; moodEl.querySelector('span').textContent = w; }
  moodEl.querySelector('.m').setAttribute('d', `M6 12.6Q10 ${(12.6 + c).toFixed(1)} 14 12.6`);
}

/* ---------- the panel ---------- */
function bar(r) {
  const p = r.len.map(l => (100 * l / r.total).toFixed(1));
  return `<span class="w-bar" aria-hidden="true"><i style="width:${p[0]}%"></i><i style="width:${p[1]}%"></i><i style="width:${p[2]}%"></i></span>`;
}
function again() { return '<p class="w-more"><button type="button" class="textlink" data-x="reset">Choose another walk</button></p>'; }
function intro() {
  stopWalking(); follow = false; st = null; party = null; resTok++; start = end = R = chosen = null; d = 0; clock(0); showMood();
  panel.innerHTML = `<p class="w-q"><b>It is ${TIME === 'night' ? '10 pm' : '2 pm'} in Bhopal, and she is walking home.</b> Choose her walk, or tap the map: first where she is, then where she is going. Switch between <b>Night</b> and <b>Day</b> on the map to see how the same streets change.</p><div class="w-walks">` +
    D.walks.map((w, i) => `<button type="button" data-w="${i}">${esc(w[0])} <span aria-hidden="true">&rarr;</span><span class="vh"> to </span> ${esc(w[1])}</button>`).join('') + '</div>';
  wire(); flyTo(full);
}
function ready() {
  const r = cur(), more = d > 0;
  panel.innerHTML = `<p class="w-q"><b>${esc(start.name)} to ${esc(end.name)}.</b> ` +
    (r.extra && !more ? `Now with ${plural(r.extra.length, 'new streetlight', 'new streetlights')} on her way.` :
     more ? `She takes ${chosen === 'short' && !R.same ? 'the shortcut' : R.same ? 'the way home' : 'the main roads'}.` :
     R.same ? 'Here the shortest way already keeps mostly to main roads.' : 'Hold the button to walk her home. Further on, the road splits and you choose her way.') + '</p>' +
    `<p class="w-now">${nowText(r)}</p>` +
    `<p class="w-go"><button type="button" class="w-hold">${more ? 'Hold to keep walking' : 'Hold to walk'}</button></p>` +
    '<p class="w-more"><button type="button" class="textlink" data-x="auto">Let her walk by herself</button> &middot; <button type="button" class="textlink" data-x="skip">Skip ahead</button> &middot; <button type="button" class="textlink" data-x="reset">Choose another walk</button></p>' + key();
  const b = panel.querySelector('.w-hold');
  b.style.setProperty('--go', (100 * d / r.T).toFixed(1) + '%');
  b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* old browsers */ } go(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, halt));
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); go(); } });
  b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); halt(); } });
  wire(); paint();
}
const ICON = {   // small pictures for the key, drawn like the ones on the map
  she: '<svg viewBox="0 0 18 20"><ellipse cx="9" cy="17.6" rx="8" ry="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="9" cy="4" r="2.6" fill="#c68a5e"/><path d="M6.4 7.6h5.2l2 7.6H4.4z" fill="#e0703a"/><path d="M6.4 8c-2 2-2.4 5-2.6 7" stroke="#ffd27a" stroke-width="1.6" fill="none"/></svg>',
  man: '<svg viewBox="0 0 12 20"><circle cx="6" cy="3.4" r="2.3"/><rect x="3.4" y="6.6" width="5.2" height="6.4" rx="1.2"/><path d="M4.6 12.6v6m2.8-6v6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  woman: '<svg viewBox="0 0 12 20"><circle cx="6" cy="3.4" r="2.3"/><circle cx="3.9" cy="2.4" r="1.1"/><path d="M4.4 6.6h3.2l2.8 8.4H1.6z"/><path d="M4.8 15v3.6m2.4-3.6v3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  lamp: '<svg viewBox="0 0 14 20"><circle cx="9" cy="5" r="5" fill="#ffd690" opacity=".45"/><path d="M4 19V4h5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="9" cy="5" r="1.8" fill="#fff3cf"/></svg>',
  dead: '<svg viewBox="0 0 14 20"><path d="M4 19V4h5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="9" cy="5" r="1.8" fill="#2a2e36" stroke="currentColor" stroke-width=".8"/></svg>',
  tree: '<svg viewBox="0 0 14 20"><path d="M7 19v-6" stroke="#8a6a48" stroke-width="1.8"/><circle cx="7" cy="9" r="5.4" fill="currentColor"/><circle cx="5.5" cy="7.6" r="2.2" fill="#ffffff" opacity=".25"/></svg>',
  dark: '<svg viewBox="0 0 16 20"><path d="M10.5 4.5a6.5 6.5 0 1 0 4 11.6A7.5 7.5 0 0 1 10.5 4.5z" fill="currentColor"/></svg>',
  shop: '<svg viewBox="0 0 16 20"><rect x="2" y="9" width="12" height="9" fill="#5c5348"/><rect x="4" y="11" width="8" height="5" fill="#ffd98a"/><path d="M1 9h14l-1-4H2z" fill="#e4572e"/><path d="M5 5l-.6 4m3.6-4v4m3-4l.6 4" stroke="#fff" stroke-width="1.2"/></svg>'
};
function key() {
  const k = (cls, name, label) => `<span class="ic ${cls}">${ICON[name]}</span>${label} `;
  return '<p class="w-key w-sim" aria-hidden="true">' + k('she', 'she', 'her') + k('m', 'man', 'men') + k('f', 'woman', 'women') +
    (TIME === 'night' ? k('l', 'lamp', 'streetlight') + k('x', 'dead', 'broken light') : '') + k('t', 'tree', 'trees') + k('s', 'shop', 'shops') + '</p>';
}
function ahead(r) {   // what the simulation puts on a route after the fork
  const c = { men: 0, mixed: 0, women: 0, dark: 0 }; r.ev.forEach(e => { if (e.d > R.forkD && e.kind in c) c[e.kind]++; });
  return TIME === 'night' ? `${plural(r.lampsD.filter(l => l > R.forkD).length, 'streetlight', 'streetlights')} &middot; ${plural(c.dark, 'dark stretch', 'dark stretches')} &middot; ${plural(c.men, 'group', 'groups')} of only men`
    : `${plural(c.men + c.mixed + c.women, 'group', 'groups')} of people, ${c.women} of only women`;
}
function remaining(r, from) {   // what is left of a route after the fork
  const len = [0, 0, 0]; for (let i = from; i < r.ed.length; i++) len[r.ed[i].k] += r.ed[i].L;
  return { len, total: len[0] + len[1] + len[2] };
}
function fork() {
  stopWalking(); say('Which way?');
  const a = remaining(R.short, R.fork), b = remaining(R.main, R.fork), first = d === 0;
  panel.innerHTML = `<p class="w-q"><b>${first ? esc(start.name) + ' to ' + esc(end.name) + '. Two ways home.' : 'The road splits here.'}</b> Which way should she walk?</p><div class="w-opts">` +
    `<button type="button" class="w-opt short" data-c="short"><b>The shortcut</b><span>${km(a.total)}${first ? '' : ' more'} &middot; ${mins(a.total)} min</span>${bar(a)}<span>${pct(a.len[2], a.total)}% on lanes and back streets</span><span>${ahead(R.short)}</span></button>` +
    `<button type="button" class="w-opt main" data-c="main"><b>Keep to main roads</b><span>${km(b.total)}${first ? '' : ' more'} &middot; ${mins(b.total)} min</span>${bar(b)}<span>${pct(b.len[0], b.total)}% on main roads</span><span>${ahead(R.main)}</span></button>` +
    '</div><p class="w-key" aria-hidden="true"><i></i>main road <i></i>connecting road <i></i>lane or back street</p>' + again();
  wire(); paint();
}
function tally(r) {   // what she passed, as a row of small pictures and numbers
  const c = { men: 0, mixed: 0, women: 0, dark: 0, park: 0, trees: 0, shop: 0 };
  r.ev.forEach(e => { if (e.kind in c) c[e.kind]++; });
  const chip = (ic, n, label) => `<span><span class="ic ${ic[0]}">${ICON[ic[1]]}</span>${n} ${label}</span>`;
  return '<p class="w-key w-sim w-tally">' + (TIME === 'night' ? chip(['l', 'lamp'], r.lampsD.length, 'lights') + chip(['k', 'dark'], c.dark, 'dark stretches') : '') +
    chip(['m', 'man'], c.men, 'men only') + `<span><span class="ic m">${ICON.man}</span><span class="ic f">${ICON.woman}</span>${c.mixed} mixed</span>` + chip(['f', 'woman'], c.women, 'women only') +
    chip(['t', 'tree'], c.park + c.trees, 'green') + chip(['s', 'shop'], c.shop, 'shops') + '</p>';
}
function result() {
  const c = R[chosen], o = R[chosen === 'short' ? 'main' : 'short'], night = TIME === 'night', run = moodRun(c);
  stopWalking(); mood = .85; showMood();   // home
  say(night ? (run.pct >= 50 ? 'Home! That felt okay.' : 'Home. Finally, phew.') : 'Home! Lovely walk.');
  if (!still) {   // a little celebration where she arrives, then the whole walk comes back into view
    const p = at(c, 1), tok = ++resTok; party = { t0: performance.now(), x: p.x, y: p.y };
    setTimeout(() => { if (tok === resTok) overview(); }, 1600);
  } else overview();
  const diff = plural(Math.max(1, Math.abs(mins(c.total) - mins(o.total))), 'minute', 'minutes');
  let html = `<p class="w-q"><b>Home! ${km(c.total)}, ${mins(c.total)} min.</b> `;
  if (c.extra) html += `With ${plural(c.extra.length, 'new streetlight', 'new streetlights')}, she felt at ease for <b>${run.pct}%</b> of the way, up from ${c.before}%. Testing streets before they are built: that is what I want to do next.</p>`;
  else html += `She felt at ease for <b>${run.pct}%</b> of the way.` + (R.same ? '' : chosen === 'main' ? ` The main roads took ${diff} more.` : ` The shortcut saved ${diff}.`) + '</p>';
  html += strips(c.extra ? [['Before', c.beforeS], ['With lights', run.s]] : [['', run.s]]) + tally(c);
  html += (night ? '<p class="w-q">In my research, after dark it is mostly the light and who else is around that make a street feel safe. <a href="research.html#startup">Netrica.AI</a> builds routes on this.</p>'
    : '<p class="w-q">In my research, by day the street and its traffic count for more; after dark, the light and who else is around.</p>') +
    '<p class="w-more">' + (night && c.ev.some(e => e.kind === 'dark') && !c.extra ? '<button type="button" class="w-btn w-light" data-x="light">Light up her way</button>' : '') +
    (R.same ? '' : '<button type="button" class="w-btn" data-x="other">Other way</button>') +
    `<button type="button" class="w-btn" data-x="flip">${night ? 'By day' : 'At night'}</button><button type="button" class="w-btn" data-x="reset">New walk</button></p>`;
  panel.innerHTML = html; wire(); paint(); wake();
}
function lightUp() {   // new streetlights every 60 m along each dark stretch of her way, then the same walk again
  const r = R[chosen], add = []; let prev = 0;
  { const b = moodRun(r); r.before = b.pct; r.beforeS = b.s; }
  r.lampsD.concat([r.T]).forEach(l => { if (l - prev > 70) for (let s = prev + 30; s < l - 15; s += 30) add.push(s); prev = l; });
  r.extra = add;
  r.newPts = add.map(s => { const p = at(r, s / r.T), q = at(r, Math.min(1, (s + 2) / r.T)), dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1;
    return { x: p.x - dy / L * 4.5, y: p.y + dx / L * 4.5 }; });
  events(r);
  st = null; follow = false; party = null; resTok++; cache();
  d = 0; evi = 0; here = null; pauseUntil = 0; mood = setOut(r); showMood();
  ready(); say('Lights! Let me try that again.'); bubble.stay = false;
  auto = true; run();
}
function wire() {
  panel.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => {
    const w = D.walks[+b.dataset.w], p = D.places;
    start = { v: nearest(...p[w[0]]), name: w[0] }; end = { v: nearest(...p[w[1]]), name: w[1] }; compare();
  }));
  panel.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => {
    const keep = auto; chosen = b.dataset.c; seek(); ready(); if (keep) { auto = true; run(); }
  }));
  panel.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => {
    const x = b.dataset.x;
    if (x === 'reset') intro();
    else if (x === 'other') { chosen = chosen === 'short' ? 'main' : 'short'; d = R.forkD; here = null; party = null; seek(); ready(); auto = true; run(); }
    else if (x === 'flip') setTime(TIME === 'night' ? 'day' : 'night');
    else if (x === 'light') lightUp();
    else if (x === 'auto') { if (auto) auto = false; else { auto = true; run(); } }
    else if (x === 'skip') { stopWalking(); d = stopAt(); seek(); pauseUntil = 0; mood = moodRun(cur(), d).m; showMood(); if (follow) camera(performance.now(), at(cur(), d / cur().T), true); arrive(); }
  }));
}

/* ---------- night or day ---------- */
function setTime(t) {
  if (t === TIME || !D) return;
  TIME = t; box.classList.toggle('is-day', t === 'day');
  whenBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
  stopWalking(); bubble = null; clock(0);
  if (start && end) compare(); else if (!start) intro(); else { cache(); paint(); }
}

/* ---------- tapping the map ---------- */
function tap(e) {
  if (anim || wanim) return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left - view.ox) / view.s, y = (e.clientY - r.top - view.oy) / view.s;
  const v = nearest(x, y); if (v < 0) return;
  if (!start || (start && end)) {
    stopWalking(); follow = false; st = null; party = null; resTok++; start = { v, name: 'Start' }; end = null; R = null; chosen = null; showMood();
    panel.innerHTML = '<p class="w-q"><b>Now tap where she is going.</b></p>' + again(); wire(); paint();
  } else if (v !== start.v) { end = { v, name: 'Home' }; compare(); }
}

/* ---------- drawing ---------- */
function layer(colours, withGround) {
  const c = document.createElement('canvas'); c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr);
  const g = c.getContext('2d');
  const pal = P();
  if (withGround) { g.fillStyle = pal.ground; g.fillRect(0, 0, c.width, c.height); }
  g.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.ox, dpr * view.oy);
  if (withGround) { g.fillStyle = pal.green; g.fill(GREEN); g.fillStyle = pal.water; g.fill(WATER); }
  g.lineCap = g.lineJoin = 'round';
  const zoom = Math.min(1.6, Math.max(.8, view.s / fitScale(full)));
  for (let k = 2; k >= 0; k--) { g.strokeStyle = colours[k]; g.lineWidth = WID[k] * zoom / view.s; g.stroke(ROAD[k]); }
  if (withGround) landmarks(g);
  return c;
}
function fitScale(b) { return Math.min((cw - 32) / (b[2] - b[0] || 1), (ch - 32) / (b[3] - b[1] || 1)); }
function fit(b) {   // room above the route for her and what she says
  const pad = 36, top = b === full ? 44 : 124, s = Math.min(fitScale(full) * 6, Math.min((cw - 2 * pad) / (b[2] - b[0] || 1), (ch - pad - top) / (b[3] - b[1] || 1)));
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
    base = layer(P().road, true); bview = { ...view }; paint(now);
    if (k < 1) anim = requestAnimationFrame(step); else { anim = 0; cache(); paint(now); wake(); }
  };
  anim = requestAnimationFrame(step);
}
function cache() {
  base = layer(P().road, true); bview = { ...view };
  if (R && R.corr) sim(base.getContext('2d'));
  lit = TIME === 'night' ? layer(P().lit, false) : null;
}
function street_sheet() {   // the two routes and their surroundings at street level, drawn once
  const xs = [], ys = []; [R.short, R.main].forEach(r => { for (let j = 0; j < r.pts.length; j += 2) { xs.push(r.pts[j]); ys.push(r.pts[j + 1]); } });
  const m = Math.max(160, Math.max(cw, ch) * .7 / 1.25), b = [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m], bw = b[2] - b[0], bh = b[3] - b[1];
  const sc = Math.min(1.25, 3600 / (dpr * bw), 3600 / (dpr * bh), Math.sqrt(6e6 / (dpr * dpr * bw * bh)));
  const saved = [view, cw, ch]; onSheet = true;
  view = { s: sc, ox: -b[0] * sc, oy: -b[1] * sc }; cw = Math.ceil(bw * sc); ch = Math.ceil(bh * sc);
  const c = layer(P().road, true); sim(c.getContext('2d'));
  st = { s: sc, ox: view.ox, oy: view.oy, cv: c, lit: TIME === 'night' ? layer(P().lit, false) : null, r: R };
  [view, cw, ch] = saved; onSheet = false;
}
function sheet(c, s0, ox0, oy0) {   // draw a canvas made at another view under the current one
  const k = view.s / s0; ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(c, (view.ox - ox0 * k) * dpr, (view.oy - oy0 * k) * dpr, c.width * k, c.height * k);
}
function camera(now, p, jump) {   // ease in to street level, then keep her a little below the middle
  if (!st || st.r !== R) street_sheet();
  if (!follow) { follow = true; camFrom = { ...view }; camT0 = now; cancelAnimationFrame(anim); anim = 0; }
  const to = { s: st.s, ox: cw / 2 - p.x * st.s, oy: ch * .6 - p.y * st.s }, k = jump || still ? 1 : Math.min(1, (now - camT0) / 700);
  if (k < 1) { const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    view = { s: camFrom.s * Math.pow(to.s / camFrom.s, e), ox: camFrom.ox + (to.ox - camFrom.ox) * e, oy: camFrom.oy + (to.oy - camFrom.oy) * e }; }
  else if (jump) view = to;
  else view = { s: to.s, ox: view.ox + (to.ox - view.ox) * .14, oy: view.oy + (to.oy - view.oy) * .14 };
}
function overview() { if (follow) { follow = false; if (target) flyTo(target); } }
function sim(g) {   // streetlights, trees and shops along the two routes and the streets that meet them
  const pal = P(), night = TIME === 'night', edges = Array.from(R.corr, i => E[i]);
  const vis = (x, y) => x > -24 && y > -30 && x < cw + 24 && y < ch + 24;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round';
  if (view.s < .75) {   // seen from above: dots of green and of light
    g.fillStyle = pal.tree; const tr = Math.max(1.7, Math.min(3.4, view.s * 5));
    edges.forEach(e => { if (!e.tree) return; const sp = 7 / e.Lu;
      for (let t = sp / 2; t < 1; t += sp) { const q = onEdge(e, t); (e.tree === 2 ? [-1, 1] : [1]).forEach(sd => {
        const x = X(q.x + q.nx * 6 * sd), y = Y(q.y + q.ny * 6 * sd); if (vis(x, y)) { g.beginPath(); g.arc(x, y, tr, 0, 7); g.fill(); } }); } });
    const gr = Math.max(7, Math.min(18, view.s * 26));
    const dot = (x, y) => { if (!vis(x, y)) return;
      if (night) { g.globalCompositeOperation = 'lighter'; g.drawImage(GLOW, x - gr, y - gr, 2 * gr, 2 * gr); g.globalCompositeOperation = 'source-over'; }
      g.beginPath(); g.arc(x, y, night ? 1.5 : 1.2, 0, 7); g.fillStyle = night ? '#fff3cf' : '#8a8478'; g.fill(); };
    edges.forEach(e => e.lamps.forEach((t, j) => { const q = onEdge(e, t), sd = j % 2 ? 1 : -1; dot(X(q.x + q.nx * 4 * sd), Y(q.y + q.ny * 4 * sd)); }));
    [R.short, R.main].forEach(r => (r.newPts || []).forEach(p => dot(X(p.x), Y(p.y))));
    return;
  }
  // at street level: little standing pictures, drawn from the back to the front
  const z = Math.min(1.5, Math.max(.95, view.s * 1.15)), items = [];
  const put = (q, off, side, o) => items.push(Object.assign({ x: X(q.x + q.nx * off * side), y: Y(q.y + q.ny * off * side) }, o));
  edges.forEach(e => {
    if (e.tree) { const sp = 12 / e.Lu; for (let t = sp / 2; t < 1; t += sp) { const q = onEdge(e, t); (e.tree === 2 ? [-1, 1] : [1]).forEach(sd => put(q, 7, sd, { k: 'tree', v: (t * 37) % 1 })); } }
    e.lamps.forEach((t, j) => put(onEdge(e, t), 4.5, j % 2 ? 1 : -1, { k: 'lamp' }));
    e.dead.forEach((t, j) => put(onEdge(e, t), 4.5, j % 2 ? -1 : 1, { k: 'dead' }));
    e.shops.forEach(s => put(onEdge(e, s.t), 11, s.side, { k: s.chai ? 'chai' : 'shop', open: s.open[TIME], hue: s.hue }));
  });
  [R.short, R.main].forEach(r => (r.newPts || []).forEach(p => items.push({ x: X(p.x), y: Y(p.y), k: 'new' })));
  const show = items.filter(it => vis(it.x, it.y)).sort((a, b) => a.y - b.y);
  if (night) {   // pools of light first, under everything
    g.globalCompositeOperation = 'lighter';
    show.forEach(it => {
      if (it.k === 'lamp' || it.k === 'new') { const r = (it.k === 'new' ? 22 : 18) * z, hx = it.x + 3 * z; g.drawImage(GLOW, hx - r, it.y - r * .45, 2 * r, r * .9); g.drawImage(GLOW, hx - 7 * z, it.y - 17.5 * z, 14 * z, 14 * z); }
      else if ((it.k === 'shop' || it.k === 'chai') && it.open) { const r = 13 * z; g.drawImage(GLOW, it.x - r, it.y - r * .7, 2 * r, r * 1.2); }
    });
    g.globalCompositeOperation = 'source-over';
  }
  show.forEach(it => symbol(g, it, z, pal, night));
}
const AWN = ['#e4572e', '#29a19c', '#f2b630', '#7b6cd9'];
function symbol(g, it, z, pal, night) {
  const x = it.x, y = it.y;
  g.beginPath(); g.ellipse(x, y, (it.k === 'shop' || it.k === 'chai' ? 5 : 2.4) * z, 1 * z, 0, 0, 7); g.fillStyle = pal.shade; g.fill();
  if (it.k === 'tree') {
    const h = (.85 + it.v * .35) * z;
    g.strokeStyle = pal.bark; g.lineWidth = 1.5 * z; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 4.5 * h); g.stroke();
    g.fillStyle = pal.leaf; g.beginPath(); g.arc(x, y - 8 * h, 4.2 * h, 0, 7); g.arc(x - 2.6 * h, y - 6.4 * h, 2.6 * h, 0, 7); g.arc(x + 2.6 * h, y - 6.6 * h, 2.6 * h, 0, 7); g.fill();
    g.fillStyle = pal.leafHi; g.beginPath(); g.arc(x - 1.3 * h, y - 9.2 * h, 1.8 * h, 0, 7); g.fill();
  } else if (it.k === 'lamp' || it.k === 'dead' || it.k === 'new') {
    const broken = it.k === 'dead' && night;
    g.strokeStyle = broken ? pal.dead : it.k === 'new' ? '#e9e2c9' : pal.post; g.lineWidth = 1.2 * z;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 11 * z); g.quadraticCurveTo(x, y - 12.2 * z, x + 1.4 * z, y - 12.2 * z); g.lineTo(x + 3 * z, y - 12.2 * z); g.stroke();
    g.beginPath(); g.ellipse(x + 3 * z, y - 11.4 * z, 1.7 * z, 1 * z, 0, 0, 7);
    g.fillStyle = !night ? '#d8d2c4' : broken ? '#23262d' : '#fff4d1'; g.fill();
    if (broken) { g.strokeStyle = '#6b707b'; g.lineWidth = .7 * z; g.stroke(); }
    if (it.k === 'new') { g.strokeStyle = '#7ddc8a'; g.lineWidth = 1 * z; g.beginPath(); g.moveTo(x + 6.2 * z, y - 14.5 * z); g.lineTo(x + 6.2 * z, y - 11.5 * z); g.moveTo(x + 4.7 * z, y - 13 * z); g.lineTo(x + 7.7 * z, y - 13 * z); g.stroke(); }
  } else if (it.k === 'shop') {
    const w = 10 * z, h = 7 * z, col = AWN[it.hue];
    g.fillStyle = night ? '#3a342c' : '#efe2cb'; g.fillRect(x - w / 2, y - h, w, h);
    if (it.open) { g.fillStyle = night ? '#ffd98a' : '#fff6e0'; g.fillRect(x - w / 2 + 1.3 * z, y - h + 2.2 * z, w - 2.6 * z, h - 2.6 * z);
      if (!night) { g.fillStyle = col; g.fillRect(x - 2.5 * z, y - 3 * z, 1.6 * z, 1.6 * z); g.fillRect(x + .6 * z, y - 2.6 * z, 1.6 * z, 1.2 * z); } }
    else { g.fillStyle = night ? '#5a5e67' : '#a39e94'; g.fillRect(x - w / 2 + 1.3 * z, y - h + 2.2 * z, w - 2.6 * z, h - 2.6 * z);
      g.strokeStyle = night ? '#454952' : '#8c877d'; g.lineWidth = .6 * z; g.beginPath(); for (let k = 1; k < 4; k++) { const yy = y - h + 2.2 * z + k * (h - 2.6 * z) / 4; g.moveTo(x - w / 2 + 1.3 * z, yy); g.lineTo(x + w / 2 - 1.3 * z, yy); } g.stroke(); }
    g.globalAlpha = night && !it.open ? .45 : 1;
    g.fillStyle = col; g.beginPath(); g.moveTo(x - w / 2 - z, y - h); g.lineTo(x + w / 2 + z, y - h); g.lineTo(x + w / 2, y - h - 2.6 * z); g.lineTo(x - w / 2, y - h - 2.6 * z); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = .9 * z; g.beginPath(); [-.25, .08, .4].forEach(f => { g.moveTo(x + f * w - .3 * z, y - h - 2.4 * z); g.lineTo(x + f * w - .8 * z, y - h); }); g.stroke();
    g.globalAlpha = 1;
  } else if (it.k === 'chai') {
    const col = AWN[it.hue];
    g.globalAlpha = night && !it.open ? .45 : 1;
    g.strokeStyle = night ? '#9aa0ab' : '#6d675d'; g.lineWidth = .9 * z; g.beginPath(); g.moveTo(x, y - 3 * z); g.lineTo(x, y - 10 * z); g.stroke();
    g.fillStyle = col; g.beginPath(); g.moveTo(x - 6 * z, y - 9.4 * z); g.quadraticCurveTo(x, y - 14.5 * z, x + 6 * z, y - 9.4 * z); g.closePath(); g.fill();
    g.fillStyle = night ? '#6b4f36' : '#a8784e'; g.fillRect(x - 4.5 * z, y - 3.4 * z, 9 * z, 3.4 * z);
    if (it.open) { g.strokeStyle = night ? 'rgba(255,240,220,.75)' : 'rgba(110,100,90,.7)'; g.lineWidth = .7 * z; g.beginPath();
      g.moveTo(x - 2 * z, y - 4 * z); g.quadraticCurveTo(x - 3 * z, y - 5.5 * z, x - 2 * z, y - 7 * z); g.moveTo(x + 1 * z, y - 4 * z); g.quadraticCurveTo(x, y - 5.5 * z, x + 1 * z, y - 7 * z); g.stroke(); }
    g.globalAlpha = 1;
  }
}
function glyph(g, kind, x, y) {   // little pictures for the landmarks
  g.fillStyle = g.strokeStyle = P().glyph; g.lineWidth = 1.3; g.beginPath();
  if (kind === 'mosque') { g.arc(x, y + 1.5, 3.6, Math.PI, 0); g.rect(x - 4.4, y + 1.5, 8.8, 3); g.fill(); g.beginPath(); g.moveTo(x - 6.3, y + 4.5); g.lineTo(x - 6.3, y - 4.5); g.moveTo(x + 6.3, y + 4.5); g.lineTo(x + 6.3, y - 4.5); g.stroke(); }
  else if (kind === 'temple') { g.moveTo(x - 4, y + 5); g.lineTo(x - 4, y + 1); g.quadraticCurveTo(x - 3, y - 4.5, x, y - 5.5); g.quadraticCurveTo(x + 3, y - 4.5, x + 4, y + 1); g.lineTo(x + 4, y + 5); g.closePath(); g.fill(); g.beginPath(); g.moveTo(x, y - 5.5); g.lineTo(x, y - 7.5); g.lineTo(x + 2.6, y - 6.6); g.stroke(); }
  else if (kind === 'museum') { g.moveTo(x - 5.5, y - 2); g.lineTo(x, y - 5.5); g.lineTo(x + 5.5, y - 2); g.closePath(); g.fill(); g.beginPath(); [-4, 0, 4].forEach(o => { g.moveTo(x + o, y - 1); g.lineTo(x + o, y + 4); }); g.moveTo(x - 5.5, y + 5); g.lineTo(x + 5.5, y + 5); g.stroke(); }
  else if (kind === 'dome') { g.arc(x, y + 2, 5, Math.PI, 0); g.rect(x - 6, y + 2, 12, 2.6); g.fill(); }
  else if (kind === 'ground') { g.rect(x - 5.5, y - 3.5, 11, 7); g.moveTo(x, y - 3.5); g.lineTo(x, y + 3.5); g.stroke(); }
  else if (kind === 'mall') { g.rect(x - 4, y - 1.5, 8, 6.5); g.fill(); g.beginPath(); g.arc(x, y - 1.5, 2.4, Math.PI, 0); g.stroke(); }
  else if (kind === 'station') { if (g.roundRect) g.roundRect(x - 4, y - 5.5, 8, 8, 2); else g.rect(x - 4, y - 5.5, 8, 8); g.fill(); g.beginPath(); g.moveTo(x - 3, y + 3); g.lineTo(x - 5, y + 6); g.moveTo(x + 3, y + 3); g.lineTo(x + 5, y + 6); g.stroke(); }
}
function reserved() {   // the clock, the night/day switch and the mood face sit over the map: keep landmarks out from under them
  if (onSheet) return [];
  const c = cv.getBoundingClientRect(), out = [];
  [box.querySelector('.walk-top'), moodEl].forEach(el => { if (!el || el.hidden) return; const r = el.getBoundingClientRect();
    if (r.width) out.push([r.left - c.left - 4, r.top - c.top - 4, r.right - c.left + 4, r.bottom - c.top + 4]); });
  return out;
}
function landmarks(g) {
  const pal = P(), boxes = reserved(), res = boxes.slice();
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textBaseline = 'middle';
  g.font = 'italic 13.5px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = pal.lake;
  D.lakes.forEach(l => { const x = X(l[0]), y = Y(l[1]); if (x > 40 && x < cw - 40 && y > 10 && y < ch - 10) g.fillText(l[2], x, y); });
  g.textAlign = 'left'; g.font = '600 13.5px system-ui, sans-serif';
  const seen = D.marks.map(m => [X(m[0]), Y(m[1]), m]).filter(([x, y]) => x > -12 && y > -12 && x < cw + 12 && y < ch + 12 && !res.some(o => x + 10 > o[0] && x - 10 < o[2] && y + 10 > o[1] && y - 10 < o[3]));
  seen.forEach(([x, y]) => boxes.push([x - 10, y - 10, x + 10, y + 10]));   // names keep clear of every badge
  g.font = '700 13.5px "Courier Prime", "Courier New", monospace';   // and of the start and home pins with their names
  [start, end].forEach(q => { if (!q) return; const x = X(N[2 * q.v]), y = Y(N[2 * q.v + 1]), w = g.measureText(q.name).width + 10;
    boxes.push([x - 9, y - 9, x + 9, y + 9], [x - w / 2, y - 34, x + w / 2, y - 12]); });
  seen.forEach(([x, y, m]) => {
    g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = pal.badge; g.fill(); g.lineWidth = 1.3; g.strokeStyle = pal.ring; g.stroke();
    glyph(g, m[2], x, y);
    g.font = '600 13.5px system-ui, sans-serif';
    const w = g.measureText(m[3]).width, free = b => b[0] > 2 && b[2] < cw - 2 && !boxes.some(o => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]));
    const bx = [[x + 12, y - 9, x + 16 + w, y + 9], [x - 16 - w, y - 9, x - 12, y + 9]].find(free);
    if (!bx) return;   // the name goes right or left of its badge, only where it fits
    boxes.push(bx); g.lineWidth = 3.5; g.strokeStyle = pal.halo; g.lineJoin = 'round';
    g.strokeText(m[3], bx[0] + 1, y + .5); g.fillStyle = pal.label; g.fillText(m[3], bx[0] + 1, y + .5);
  });
}
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  dpr = Math.min(2, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  const keep = follow ? { ...view } : null;
  view = fit(target || full); cache();
  if (keep) view = keep;
  paint();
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
let LC = null;
function lamp(x, y) {   // light the streets around her (after dark)
  const sh = follow && st ? { c: st.lit, s: st.s, ox: st.ox, oy: st.oy } : { c: lit, s: bview.s, ox: bview.ox, oy: bview.oy };
  if (!sh.c) return;
  const Rr = 70 * dpr, px = X(x) * dpr, py = Y(y) * dpr, k = sh.s / view.s, sx = (sh.ox + x * sh.s) * dpr, sy = (sh.oy + y * sh.s) * dpr, sr = Rr * k;
  if (!LC || LC.width !== 2 * Rr) { LC = document.createElement('canvas'); LC.width = LC.height = 2 * Rr; }
  const g = LC.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 2 * Rr, 2 * Rr);
  g.drawImage(sh.c, sx - sr, sy - sr, 2 * sr, 2 * sr, 0, 0, 2 * Rr, 2 * Rr);
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createRadialGradient(Rr, Rr, 0, Rr, Rr, Rr); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.5, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 2 * Rr, 2 * Rr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const h = ctx.createRadialGradient(px, py, 0, px, py, Rr); h.addColorStop(0, 'rgba(255,190,100,.22)'); h.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = h; ctx.fillRect(px - Rr, py - Rr, 2 * Rr, 2 * Rr); ctx.drawImage(LC, px - Rr, py - Rr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function figure(x, y, z, female, col, sway, wave) {   // a person on the street: a plain pictogram, feet at (x, y)
  ctx.save(); ctx.translate(x, y); ctx.scale(z, z);
  ctx.beginPath(); ctx.ellipse(0, .2, 2.6, .8, 0, 0, 7); ctx.fillStyle = P().shade; ctx.fill();
  ctx.translate(0, sway); ctx.fillStyle = ctx.strokeStyle = col; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -8.4, 1.55, 0, 7); ctx.fill();
  if (female) {
    ctx.beginPath(); ctx.arc(-1.35, -9.1, .75, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-1.1, -6.5); ctx.lineTo(1.1, -6.5); ctx.lineTo(2.5, -2); ctx.lineTo(-2.5, -2); ctx.closePath(); ctx.fill();
    ctx.lineWidth = .9; ctx.beginPath(); ctx.moveTo(-.8, -2); ctx.lineTo(-.8, 0); ctx.moveTo(.8, -2); ctx.lineTo(.8, 0); ctx.stroke();
  } else {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(-1.4, -6.6, 2.8, 3.9, .6); ctx.fill(); } else ctx.fillRect(-1.4, -6.6, 2.8, 3.9);
    ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-.7, -3); ctx.lineTo(-.8, 0); ctx.moveTo(.7, -3); ctx.lineTo(.8, 0); ctx.stroke();
  }
  ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(-1.3, -6.1); ctx.lineTo(-2, -3.6);
  if (wave) { ctx.moveTo(1.3, -6.1); ctx.lineTo(2.6, -8); } else { ctx.moveTo(1.3, -6.1); ctx.lineTo(2, -3.6); }
  ctx.stroke();
  ctx.restore();
}
function crowd(now) {   // the groups of people, standing about and chatting
  if (!R || !R.crowd) return;
  const pal = P(), big = view.s >= .7, z = Math.min(2, Math.max(1, view.s * 1.5));
  R.crowd.forEach(c => {
    const x0 = X(c.x), y0 = Y(c.y); if (x0 < -30 || y0 < -10 || x0 > cw + 30 || y0 > ch + 30) return;
    for (let k = 0; k < c.n; k++) {
      const female = c.kind === 'women' || (c.kind === 'mixed' && k % 2 === 0), col = female ? pal.women : pal.men;
      if (!big) { ctx.beginPath(); ctx.arc(x0 + (k - (c.n - 1) / 2) * 3, y0, 1.7, 0, 7); ctx.fillStyle = col; ctx.fill(); continue; }
      const sway = still ? 0 : Math.sin(now / 420 + c.s + k * 1.7) * .35, wave = !still && ((now / 1000 + c.s * .37 + k * 1.3) % 5) < .7;
      figure(x0 + (k - (c.n - 1) / 2) * 4.4 * z, y0 + (k % 2 ? -1.6 : 0) * z, z, female, col, sway, wave);
    }
  });
}
function vehicles() {   // traffic, seen from above; headlights after dark
  if (!R || !R.cars || view.s < .45) return;
  const night = TIME === 'night', z = Math.min(1.7, Math.max(.7, view.s * 1.3));
  R.cars.forEach(c => {
    const e = E[c.ei], q = onEdge(e, clamp(c.t)), sg = c.fwd ? 1 : -1, tx = q.tx * sg, ty = q.ty * sg;
    const x = X(q.x + ty * 3), y = Y(q.y - tx * 3);   // they keep to the left
    if (x < -40 || y < -40 || x > cw + 40 || y > ch + 40) return;
    const L = c.type === 'bus' ? 18 : c.type === 'car' ? 10 : c.type === 'auto' ? 8 : 6, W = c.type === 'bus' ? 6 : c.type === 'bike' ? 1.8 : 5;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(ty, tx)); ctx.scale(z, z);
    if (night) {
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createLinearGradient(L / 2, 0, L / 2 + 26, 0); gr.addColorStop(0, 'rgba(255,236,180,.5)'); gr.addColorStop(1, 'rgba(255,236,180,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(L / 2, -W / 2.6); ctx.lineTo(L / 2 + 26, -W * 1.4); ctx.lineTo(L / 2 + 26, W * 1.4); ctx.lineTo(L / 2, W / 2.6); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    const box = (x0, y0, w, h, r, col) => { ctx.fillStyle = col; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0, y0, w, h, r); else ctx.rect(x0, y0, w, h); ctx.fill(); };
    if (c.type === 'auto') { box(-L / 2, -W / 2, L, W, 2, '#f2c230'); box(-L / 2 + .6, -W / 2 + .4, L * .55, W - .8, 1.2, '#2e7d4f'); }
    else if (c.type === 'car') { box(-L / 2, -W / 2, L, W, 1.8, c.col); box(L / 2 - 3.6, -W / 2 + .7, 1.8, W - 1.4, .6, night ? '#2b3a46' : '#a9c6d8'); box(-L / 2 + 1, -W / 2 + .8, 1.4, W - 1.6, .5, night ? '#2b3a46' : '#a9c6d8'); }
    else if (c.type === 'bus') { box(-L / 2, -W / 2, L, W, 1.6, '#c0392b'); box(-L / 2 + 1.2, -W / 2 + .7, L - 2.4, 1, .4, '#f5e9d8'); box(-L / 2 + 1.2, W / 2 - 1.7, L - 2.4, 1, .4, '#f5e9d8'); }
    else { box(-L / 2, -W / 2, L, W, .8, '#30343b'); ctx.beginPath(); ctx.arc(-.4, 0, 1.4, 0, 7); ctx.fillStyle = c.col; ctx.fill(); }
    if (night) { ctx.fillStyle = '#fffbe6'; ctx.fillRect(L / 2 - .8, -W / 2 + .3, .9, .9); ctx.fillRect(L / 2 - .8, W / 2 - 1.2, .9, .9); ctx.fillStyle = '#ff4b3e'; ctx.fillRect(-L / 2, -W / 2 + .3, .7, .9); ctx.fillRect(-L / 2, W / 2 - 1.2, .7, .9); }
    ctx.restore();
  });
}
function woman(x, y, moving, now) {   // her: larger than the people on the street, in a kurta and dupatta, with a ring of light at her feet
  const look = now < pauseUntil, hop = party ? Math.max(0, 1 - (now - party.t0) / 1100) : 0, pal = P();
  const a = moving && !look ? Math.sin(phase) * .55 : 0;
  const bob = (moving && !look ? -Math.abs(Math.cos(phase)) * 1.2 : 0) - (hop ? Math.abs(Math.sin((now - party.t0) / 150)) * 8 * hop : 0);
  const pu = still ? 0 : (now % 1600) / 1600;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x, y + 1, 16 + pu * 11, 5.4 + pu * 3.6, 0, 0, 7); ctx.strokeStyle = `rgba(${pal.spot},${(.8 * (1 - pu)).toFixed(2)})`; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x, y + 1, 15, 5, 0, 0, 7); ctx.fillStyle = `rgba(${pal.spot},.3)`; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(${pal.spot},.95)`; ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.translate(x, y); ctx.scale(1.6 * dir, 1.6);
  ctx.translate(0, bob); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const leg = s => { ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(Math.sin(s) * 11, -11 + Math.cos(s) * 11); ctx.stroke(); };
  ctx.lineWidth = 3; ctx.strokeStyle = '#8f8a80'; leg(-a); ctx.strokeStyle = '#e8e2d6'; leg(a);
  ctx.beginPath(); ctx.moveTo(-1, -22); ctx.quadraticCurveTo(-9, -15 + a * 3, -8 - Math.abs(a) * 3 - (look ? 0 : 1), -6); ctx.lineWidth = 2.6; ctx.strokeStyle = '#ffd27a'; ctx.stroke();   // dupatta
  ctx.beginPath(); ctx.moveTo(-3.2, -22); ctx.lineTo(3.2, -22); ctx.lineTo(5.8, -9); ctx.lineTo(-5.8, -9); ctx.closePath();
  ctx.fillStyle = '#e0703a'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,240,220,.7)'; ctx.stroke();                     // kurta
  ctx.beginPath(); ctx.moveTo(-5.3, -11); ctx.lineTo(5.3, -11); ctx.lineWidth = 1.2; ctx.strokeStyle = '#ffd27a'; ctx.stroke();          // its border
  ctx.fillStyle = '#ffe3b0'; [[-1.6, -18], [1.6, -16], [-2.4, -14], [2.2, -13]].forEach(([u, v]) => { ctx.beginPath(); ctx.arc(u, v, .45, 0, 7); ctx.fill(); });
  ctx.beginPath(); ctx.moveTo(-2.4, -21.6); ctx.lineTo(3.4, -12.4); ctx.lineWidth = .9; ctx.strokeStyle = '#1f6f68'; ctx.stroke();          // bag strap
  ctx.fillStyle = '#2a9d8f'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(2.2, -13.4, 4.4, 4, 1); else ctx.rect(2.2, -13.4, 4.4, 4); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -20);
  if (look || hop) ctx.lineTo(7.5, -25 - hop * 4); else ctx.lineTo(-Math.sin(a) * 7, -13);
  ctx.lineWidth = 2.4; ctx.strokeStyle = '#c68a5e'; ctx.stroke();                                                                      // arm: pointing when she looks
  const hx = look ? 1.4 : .6, hy = look ? -26.6 : -26;
  ctx.beginPath(); ctx.arc(hx, hy, 3.8, 0, 7); ctx.fillStyle = '#c68a5e'; ctx.fill();                                                   // head
  ctx.beginPath(); ctx.arc(hx, hy - .4, 4, Math.PI * .55, Math.PI * 1.75); ctx.lineTo(hx, hy - .4); ctx.fillStyle = '#241812'; ctx.fill();
  ctx.beginPath(); ctx.arc(hx - 4.2, hy - 1.5, 2.2, 0, 7); ctx.fill();                                                                  // hair and bun
  ctx.beginPath(); ctx.arc(hx, hy, 4.4, 0, 7); ctx.lineWidth = .8; ctx.strokeStyle = 'rgba(255,240,220,.55)'; ctx.stroke();
  ctx.restore();
}
function spot(x, y, w, h) {   // where her cloud goes: above her head, clear of the clock, the night/day switch and the mood face
  const ov = reserved(), head = y - 50, near = l => Math.abs(l + w / 2 - x) < w / 2 + 40;
  const free = (l, t) => t >= 4 && t + h <= ch - 4 && !ov.some(o => l < o[2] && l + w > o[0] && t < o[3] && t + h + 16 > o[1]);
  const left = Math.max(4, Math.min(cw - w - 4, x - w / 2)), top = y - 68 - h;
  if (free(left, top)) return { left, top };
  const low = Math.max(4, ...ov.map(o => o[3] + 4));                       // just under the bar, if there is room above her head
  if (low + h + 10 <= head && free(left, low)) return { left, top: low };
  for (const o of ov) for (const l of [o[0] - w - 6, o[2] + 6])           // beside what is in the way
    if (l >= 4 && l + w <= cw - 4 && near(l) && free(l, Math.max(4, top))) return { left: l, top: Math.max(4, top) };
  return { left, top: Math.min(ch - h - 4, y + 24), up: true };          // under her feet
}
function talk(x, y, now) {   // what she thinks, in a cloud above her head: first she thinks (dots), then the words
  if (!bubble) return;
  const age = now - bubble.t;
  ctx.save(); ctx.font = 'italic 14px Georgia, serif';
  const cloud = (b, w, h) => {
    const { left, top, up } = b, tx = Math.max(left + 12, Math.min(left + w - 12, x + 7 * dir));
    ctx.fillStyle = 'rgba(250,246,238,.97)'; ctx.strokeStyle = 'rgba(40,36,30,.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(left, top, w, h, 14); else ctx.rect(left, top, w, h); ctx.fill(); ctx.stroke();
    (up ? [[tx, top - 7, 3.6], [x + 3 * dir, top - 14, 2.3]] : [[tx, top + h + 7, 3.6], [x + 3 * dir, Math.min(top + h + 14, y - 46), 2.3]]).forEach(([cx, cy, r]) => {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke(); });
  };
  if (bubble.dots && age < DOTS) {
    const w = 50, h = 28, b = spot(x, y, w, h);
    ctx.globalAlpha = Math.min(1, age / 120); cloud(b, w, h);
    for (let i = 0; i < 3; i++) { ctx.globalAlpha = .35 + .65 * Math.max(0, Math.sin(age / 110 - i * .9)); ctx.beginPath(); ctx.arc(b.left + 15 + i * 10, b.top + h / 2, 2.6, 0, 7); ctx.fillStyle = '#5c574f'; ctx.fill(); }
    ctx.restore(); return;
  }
  const a2 = bubble.dots ? age - DOTS : age, alpha = bubble.stay ? 1 : Math.max(0, Math.min(1, a2 / 150, (3400 - a2) / 500));
  if (alpha <= 0) { ctx.restore(); return; }
  ctx.globalAlpha = alpha;
  const maxW = Math.min(240, cw - 28), lines = [''];
  bubble.text.split(' ').forEach(w => { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; });
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 22, h = lines.length * 18 + 12, b = spot(x, y, w, h);
  cloud(b, w, h);
  ctx.fillStyle = '#1d1c1a'; ctx.textBaseline = 'alphabetic'; lines.forEach((l, k) => ctx.fillText(l, b.left + 11, b.top + 20 + k * 18));
  ctx.restore();
}
function confetti(now) {   // she is home
  if (!party) return;
  const age = now - party.t0; if (age > 2200) { party = null; return; }
  const x = X(party.x), y = Y(party.y) - 30, q = rng(77), t = age / 1000, COLS = ['#ffc45e', '#ff86bb', '#6aaaff', '#7ddc8a', '#e0703a'];
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, (2200 - age) / 600));
  for (let i = 0; i < 64; i++) {
    const an = q() * Math.PI * 2, v = 70 + q() * 150, spin = q() * 10, px = x + Math.cos(an) * v * t, py = y + Math.sin(an) * v * t * .8 - 90 * t + 170 * t * t;
    ctx.save(); ctx.translate(px, py); ctx.rotate(spin + t * 8); ctx.fillStyle = COLS[i % COLS.length]; ctx.fillRect(-2.6, -1.3, 5.2, 2.6); ctx.restore();
  }
  ctx.restore();
}
function paint(now) {
  if (!base) return;
  now = now || performance.now();
  const dt = Math.min(60, Math.max(0, now - (vlast || now))); vlast = now; if (!still) drive(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (follow && st) { ctx.fillStyle = P().ground; ctx.fillRect(0, 0, cv.width, cv.height); sheet(base, bview.s, bview.ox, bview.oy); sheet(st.cv, st.s, st.ox, st.oy); }
  else ctx.drawImage(base, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = ctx.lineJoin = 'round';
  let her = null;
  if (R) {
    const order = chosen && !R.same ? [chosen === 'short' ? 'main' : 'short'] : R.same ? [] : ['short', 'main'];
    const pal = P();
    order.forEach(k => line(R[k].pts, Infinity, pal[k], chosen ? 2 : 3.5, chosen ? [4, 6] : (k === 'short' ? [7, 5] : null)));
    const r = cur(), p = at(r, d / r.T);
    if (chosen) line(r.pts, Infinity, pal[chosen] + '66', 3.5);
    lamp(p.x, p.y);
    if (d > 0) line(r.pts.slice(0, p.j + 2).concat([p.x, p.y]), Infinity, chosen ? pal[chosen] : pal.trail, 4);
    if (R.fork > 0 && !chosen) { const q = at(R.short, R.forkD / R.short.T);
      ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), 5, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = pal.trail; ctx.stroke(); }
    vehicles(); crowd(now);
    her = p;
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  if (start) pin(start.v, start.name, '#fff', !!R && d * view.s < 60);   // label under the pin until she is clear of it
  if (end) pin(end.v, end.name, P().main, !!R && !!chosen && (R[chosen].T - d) * view.s < 60);
  if (her) { const x = X(her.x), y = Y(her.y); woman(x, y, holding || auto, now); talk(x, y, now); confetti(now); }
}
function clock(min) {   // the walk starts at 10 pm (night) or 2 pm (day)
  const t = (TIME === 'night' ? 22 * 60 : 14 * 60) + Math.round(min), h = Math.floor(t / 60) % 24, m = t % 60;
  clockEl.textContent = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
// between walks the street stays alive: traffic, people chatting, the arrival celebration
function ambient(now) {
  amb = 0;
  if (!R || still || !onScreen || document.hidden || now > ambUntil) return;
  if (!wanim && !anim && now - ambLast > 33) { ambLast = now; paint(now); }
  amb = requestAnimationFrame(ambient);
}
function wake() { ambUntil = performance.now() + 60000; if (!amb && R && !still && onScreen && !document.hidden) { vlast = performance.now(); amb = requestAnimationFrame(ambient); } }

/* ---------- walking ---------- */
const cur = () => R[chosen || 'short'];
function street(r, at) { let i = 0; while (i < r.ed.length - 1 && r.ed[i + 1].d0 <= at) i++; return r.ed[i]; }
function nowText(r, hurry) {
  const e = street(r, d); if (!e) return '';
  const nm = e.nm >= 0 ? D.names[e.nm] : '';
  return (d > 0 ? 'Now on ' : 'Starting on ') + (nm ? `<b>${esc(nm)}</b>, ${KIND[e.k]}` : KIND[e.k]) + '.' + (hurry ? ' <i>She walks faster.</i>' : '') +
    `<span aria-hidden="true"> ${km(Math.max(0, r.total * (1 - d / r.T)))} to go.</span>`;
}
function say(text) { bubble = { text, t: performance.now(), p: 9, stay: true }; }
function think(kind, text, now, dots) {   // a new thought replaces an old one, or a less pressing one
  const pr = PRIO[kind] || 1, age = bubble ? now - bubble.t : 1e9;
  if (bubble && !(age > 1500 || (pr > bubble.p && age > 600))) return false;
  bubble = { text, t: now, p: pr, dots: !!dots && !still }; return true;
}
function fire(e, now) {
  let text;
  if (e.kind === 'mark') text = TIME === 'night' ? `${e.name}. I know where I am now.` : `Ooh, ${e.name}! Never gets old.`;
  else { const L = THINK[TIME][e.kind === 'shop' && e.chai ? 'chai' : e.kind]; if (!L) return;
    count[e.kind] = (count[e.kind] || 0) + 1; text = L[count[e.kind] % L.length]; }
  feel(e.kind);
  const stop = LOOK.has(e.kind) && now - lastPause > 2600;   // she stops to look, now and then
  if (think(e.kind, text, now, stop) && stop) { pauseUntil = now + PAUSE; lastPause = pauseUntil; }
}
function seek() { const ev = cur().ev; evi = 0; while (evi < ev.length && ev[evi].d <= d + 10) evi++; }
function pace(r) {   // after dark she hurries past groups of men and through dark stretches
  if (TIME !== 'night') return 1;
  for (let i = Math.max(0, evi - 5); i < Math.min(r.ev.length, evi + 5); i++) if (r.ev[i].kind === 'men' && Math.abs(r.ev[i].d - d) < 30) return 1.45;
  return gapAt(r, d) > 30 ? 1.25 : 1;
}
function stopAt() { return !chosen && R.fork >= 0 ? R.forkD : cur().T; }
function stopWalking() { holding = auto = false; cancelAnimationFrame(wanim); wanim = 0; }
function go() { if (!R) return; holding = true; run(); }
function halt() { holding = false; }
function run() {
  resTok++; party = null;
  if (still) { d = stopAt(); seek(); mood = moodRun(cur(), d).m; showMood(); arrive(); return; }
  if (wanim) return;
  last = performance.now(); wanim = requestAnimationFrame(step);
}
function step(now) {
  const dt = Math.min(50, now - last); last = now;
  if (!holding && !auto) { wanim = 0; label('Hold to keep walking'); paint(now); wake(); return; }
  const r = cur();
  if (now < pauseUntil) { camera(now, at(r, d / r.T)); label('She stops to look\u2026'); paint(now); wanim = requestAnimationFrame(step); return; }
  const fast = pace(r), d0 = d;
  d = Math.min(stopAt(), d + R.speed * fast * dt);
  drift(r, d - d0);
  phase += dt * .011 * fast;
  const p = at(r, Math.min(.999, d / r.T)), q = at(r, Math.min(1, (d + 2) / r.T));
  if (Math.abs(q.x - p.x) > .05) dir = q.x > p.x ? 1 : -1;
  camera(now, at(r, d / r.T));
  while (evi < r.ev.length && r.ev[evi].d <= d + 10) { fire(r.ev[evi++], now); if (now < pauseUntil) break; }   // one thing at a time
  const now2 = street(r, d);
  if (!here || now2.k !== here.k) { const L = THINK[TIME].road[now2.k]; think('road', L[said++ % L.length], now); }
  here = now2;
  const t = nowText(r, fast > 1.2), n = panel.querySelector('.w-now'); if (n && n.dataset.t !== t) { n.innerHTML = t; n.dataset.t = t; }
  clock(mins(r.total) * d / r.T); showMood();
  const b = panel.querySelector('.w-hold');
  if (b) b.style.setProperty('--go', (100 * d / r.T).toFixed(1) + '%');
  label(fast > 1.2 ? 'Walking fast\u2026' : 'Walking\u2026');
  paint(now);
  if (d >= stopAt() && now >= pauseUntil) { wanim = 0; arrive(); return; }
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
