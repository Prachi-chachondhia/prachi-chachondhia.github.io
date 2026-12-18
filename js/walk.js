/* "Walk home at night": a game on central Bhopal's real streets (js/walk-data.js, from
   OpenStreetMap: streets, water, parks, landmarks). Pick a walk, or tap a start and a destination.
   A woman stands at the start; the visitor holds a button to walk her home. Two routes are found on
   the street graph: the shortest one, and one that keeps to main roads (lanes count 3.5 times their
   length, connecting roads 1.6 times). Where the two part, she stops and the visitor chooses.
   Night (10 pm) or Day (2 pm): the streets carry a SIMULATION, placed by road type and hour with a
   fixed random seed: groups of people (men only, mixed, women only), streetlights, roadside trees.
   As she passes them she thinks out loud, and after dark she hurries past groups of men and dark
   stretches. Not survey data and not safety advice; no study numbers are used. */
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
    halo: 'rgba(12,15,21,.92)', label: '#f1ebe0', badge: 'rgba(250,244,232,.96)', ring: 'rgba(255,196,94,.85)', glyph: '#3a2f22' },
  day: { ground: '#efe9dd', water: '#a6c8da', green: '#cfe2bb', lake: 'rgba(36,86,128,.85)',
    road: ['rgba(70,64,56,.78)', 'rgba(70,64,56,.5)', 'rgba(70,64,56,.2)'], lit: null,
    short: '#1f6fc4', main: '#c46f12', trail: '#2b2722', men: '#2f6fce', women: '#cf3f86', tree: 'rgba(74,138,52,.9)',
    halo: 'rgba(250,247,240,.94)', label: '#2b2722', badge: '#fffdf8', ring: 'rgba(58,47,34,.55)', glyph: '#3a2f22' }
};
let TIME = 'night';
const P = () => PAL[TIME];
const WID = [2.2, 1.4, .7];
const COST = { short: [1, 1, 1], main: [1, 1.6, 3.5] };
// the simulation, by road type [main, connecting, lane]
const LAMP = [[32, .08], [45, .25], [60, .5]];                       // streetlight spacing (m) and share missing
const TREE = [.22, .32, .3];                                         // share of streets with roadside trees
const CROWD = { night: [.55, .35, .18], day: [.9, .7, .45] };        // groups of people per 100 m
const MIX = { night: [[.38, .5], [.55, .35], [.7, .22]], day: [[.2, .6], [.2, .55], [.15, .5]] };   // share men only, mixed (rest: women only)
const THINK = {
  night: {
    men: ["Only men standing there. I'll walk faster.", "A group of men. Don't look, keep walking.", 'Men at the corner. Phone in hand.'],
    mixed: ['Families still out. Good.', 'Women and men around. I feel okay.', 'People about. That helps.'],
    women: ['Other women here. I feel safer.', 'A few women walking too. Good.'],
    dark: ['No streetlights for a while\u2026', 'So dark here. Walk faster.', "Can't see who's ahead."],
    light: ['A streetlight. I can see again.', 'Light here. I feel safer.'],
    trees: ['Trees block the light here.', 'Dark under the trees.'],
    park: ["The park is dark. Can't see inside.", 'Empty park. Keep going.'],
    road: [['Shops are still open.', 'People at the bus stop.', 'Bright here.'], ['Quieter now.', 'Fewer shops open.'], ['Nobody around.', 'A lane. Keep going.']]
  },
  day: {
    men: ['A few men chatting. Fine in daylight.', 'Men at the tea stall. Busy enough.'],
    mixed: ['Busy and mixed. Comfortable.', 'Lots of people around.'],
    women: ['Women shopping here. Nice.', 'Other women around.'],
    trees: ['Shade from the trees. Pleasant.', 'Green and cool here.'],
    park: ['The park is full of people.', 'Children playing in the park.'],
    traffic: ['So much traffic. Careful crossing.', 'Noisy, fast traffic here.', 'No proper footpath. Walking with the traffic.'],
    road: [['Busy main road.', 'Shops and buses everywhere.'], ['A quieter road.', 'Some shops, some homes.'], ['Narrow lane, houses close by.', 'Quiet lane. Fine by day.']]
  }
};
const PRIO = { men: 5, dark: 4, women: 3, mixed: 3, light: 3, mark: 3, park: 2, trees: 2, traffic: 2, road: 1 };
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = m => (m / 1000).toFixed(1) + ' km';
const mins = m => Math.max(1, Math.round(m / 80));          // walking at about 4.8 km/h
const pct = (a, b) => Math.round(100 * a / (b || 1));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

let D, N, E, adj, grid, ROAD, WATER, GREEN, GB, full, GLOW;
let dpr = 1, cw = 0, ch = 0, view = { s: 1, ox: 0, oy: 0 }, base = null, lit = null, bview = view;
// while she walks the camera follows her at street level, over a sheet drawn once for the two routes
let follow = false, st = null, camFrom = null, camT0 = 0;
let start = null, end = null, R = null, chosen = null, anim = 0;
// the walk: d = distance along the route (map units), she moves while the button is held (or auto)
let d = 0, holding = false, auto = false, wanim = 0, last = 0, phase = 0, dir = 1, here = null, bubble = null, said = 0, evi = 0;
const count = {};
const KIND = ['a main road', 'a connecting road', 'a lane or back street'];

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

/* ---------- the simulation: streetlights, trees and people on every street ---------- */
function simulate() {
  E.forEach((e, i) => {
    const pts = [N[2 * e.a], N[2 * e.a + 1]].concat(e.g, [N[2 * e.b], N[2 * e.b + 1]]), C = [0];
    for (let j = 2; j < pts.length; j += 2) C.push(C[C.length - 1] + Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]));
    e.P = pts; e.C = C; e.Lu = C[C.length - 1] || 1;
    const r = rng(i * 7919 + 17), [sp, miss] = LAMP[e.k], n = Math.floor(e.L / sp);
    e.lamps = []; for (let j = 0; j < n; j++) if (r() > miss) e.lamps.push((j + .5) / n);
    e.tree = r() < TREE[e.k] ? (r() < .4 ? 2 : 1) : 0;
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
  const ev = [], L = [], push = (dd, kind, extra) => ev.push(Object.assign({ d: dd, kind }, extra));
  let lastTree = -1e9, lastTraffic = -1e9;
  r.ed.forEach(x => {
    const e = E[x.ei], along = t => x.d0 + (x.fwd ? t : 1 - t) * e.Lu;
    e.lamps.forEach(t => L.push(along(t)));
    e.ppl[TIME].forEach(c => push(along(c.t), c.kind, { n: c.n }));
    if (e.tree && x.d0 - lastTree > 150) { push(x.d0 + e.Lu * .2, 'trees'); lastTree = x.d0; }
    if (TIME === 'day' && e.k === 0 && x.d0 - lastTraffic > 250) { push(x.d0 + e.Lu * .3, 'traffic'); lastTraffic = x.d0; }
  });
  L.sort((a, b) => a - b); r.lampsD = L;
  if (TIME === 'night') { let prev = 0; L.concat([r.T + 999]).forEach(l => { if (l - prev > 70) { push(prev + 14, 'dark'); if (l <= r.T) push(l - 6, 'light'); } prev = l; }); }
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
  if (!a || !b) { R = null; panel.innerHTML = '<p class="w-q">These two points are not joined by streets on the map. Try another pair.</p>' + again(); wire(); return; }
  let shared = 0; a.path.forEach(ei => { if (b.set.has(ei)) shared += E[ei].L; });
  R = { short: a, main: b, same: shared / a.total > .9 || b.total / a.total < 1.03 };
  let f = 0; while (f < a.path.length && f < b.path.length && a.path[f] === b.path[f]) f++;
  R.fork = R.same ? -1 : f;                                  // index of the first street that differs
  R.forkD = R.same ? 0 : (f < a.ed.length ? a.ed[f].d0 : a.T);
  R.speed = a.T / Math.min(12000, Math.max(5000, a.total * 3));   // map units per ms, both routes
  follow = false; st = null;
  R.corr = new Set(); [a, b].forEach(r => r.path.forEach(ei => { R.corr.add(ei); const e = E[ei]; adj[e.a].forEach(x => R.corr.add(x)); adj[e.b].forEach(x => R.corr.add(x)); }));
  stopWalking(); chosen = R.same ? 'short' : null; d = 0; evi = 0; here = null; bubble = null; clock(0);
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
  stopWalking(); follow = false; st = null; start = end = R = chosen = null; d = 0; clock(0);
  panel.innerHTML = `<p class="w-q"><b>It is ${TIME === 'night' ? '10 pm' : '2 pm'} in Bhopal, and she is walking home.</b> Choose her walk, or tap the map: first where she is, then where she is going. Switch between <b>Night</b> and <b>Day</b> on the map to see how the same streets change.</p><div class="w-walks">` +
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
function key() {
  return '<p class="w-key w-sim" aria-hidden="true"><i class="m"></i>men <i class="f"></i>women ' + (TIME === 'night' ? '<i class="l"></i>streetlight ' : '') + '<i class="t"></i>trees, parks</p>';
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
function tally(r) {
  const c = { men: 0, mixed: 0, women: 0, dark: 0, park: 0, trees: 0 }, marks = [];
  r.ev.forEach(e => { if (e.kind in c) c[e.kind]++; if (e.kind === 'mark') marks.push(e.name); });
  const g = `${c.men} of only men, ${c.mixed} mixed, ${c.women} of only women`;
  let t = TIME === 'night' ? `In the simulation she passed ${plural(r.lampsD.length, 'streetlight', 'streetlights')}, ${plural(c.dark, 'long dark stretch', 'long dark stretches')} and groups of people: ${g}.`
    : `In the simulation she passed groups of people: ${g}.`;
  if (c.park + c.trees) t += ` Trees or a park: ${plural(c.park + c.trees, 'time', 'times')}.`;
  if (marks.length) t += ` On the way: ${marks.map(esc).join(', ')}.`;
  return t;
}
function result() {
  stopWalking(); say('Home.'); overview();
  const c = R[chosen], o = R[chosen === 'short' ? 'main' : 'short'], night = TIME === 'night';
  let html = `<p class="w-q"><b>She is home: ${km(c.total)}, about ${mins(c.total)} minutes.</b> `;
  if (R.same) html += `This way kept ${pct(c.len[0], c.total)}% of the walk on main roads.</p>`;
  else if (chosen === 'main') html += night ? `Keeping to main roads added ${Math.round(c.total - o.total)} m, about ${Math.max(1, mins(c.total) - mins(o.total))} more minutes, and kept ${pct(c.len[0], c.total)}% of the walk on roads that usually have more light, open shops and people at this hour.</p>`
    : `Keeping to main roads added ${Math.round(c.total - o.total)} m, about ${Math.max(1, mins(c.total) - mins(o.total))} more minutes, and more traffic to cross.</p>`;
  else html += night ? `The shortcut saved about ${Math.max(1, mins(o.total) - mins(c.total))} minutes, with ${km(c.len[2])} on lanes and back streets, the kind of streets that tend to empty out after dark.</p>`
    : `The shortcut saved about ${Math.max(1, mins(o.total) - mins(c.total))} minutes. By day its lanes have people and open doors, so the minutes are easy to take.</p>`;
  html += `<p class="w-roads">${tally(c)}</p>`;
  if (c.names.length) html += `<p class="w-roads">Along ${c.names.slice(0, 4).map(esc).join(', ')}.</p>`;
  html += (night ? '<p class="w-q">Whether a few minutes are worth a busier road is a choice many women weigh every night. In my research, what makes a street feel safe changes with the hour: after dark it is mostly the light and who else is around. <a href="research.html#startup">Netrica.AI</a> is building routes on this, street by street.</p>'
    : '<p class="w-q">In my research, what makes a street feel safe changes with the hour: by day the street itself and the traffic count for more; after dark, the light and who else is around. Walk the same streets at night to see the difference.</p>') +
    '<p class="w-more">' + (R.same ? '' : '<button type="button" class="w-btn" data-x="other">Walk the other way</button>') +
    `<button type="button" class="w-btn" data-x="flip">${night ? 'Walk it by day' : 'Walk it at night'}</button><button type="button" class="w-btn" data-x="reset">Another walk</button></p>`;
  panel.innerHTML = html; wire(); paint();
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
    else if (x === 'other') { chosen = chosen === 'short' ? 'main' : 'short'; d = R.forkD; here = null; seek(); ready(); auto = true; run(); }
    else if (x === 'flip') setTime(TIME === 'night' ? 'day' : 'night');
    else if (x === 'auto') { if (auto) auto = false; else { auto = true; run(); } }
    else if (x === 'skip') { stopWalking(); d = stopAt(); seek(); if (follow) camera(performance.now(), at(cur(), d / cur().T), true); arrive(); }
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
    stopWalking(); follow = false; st = null; start = { v, name: 'Start' }; end = null; R = null; chosen = null;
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
  const pad = 36, top = b === full ? pad : 108, s = Math.min(fitScale(full) * 6, Math.min((cw - 2 * pad) / (b[2] - b[0] || 1), (ch - pad - top) / (b[3] - b[1] || 1)));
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
    base = layer(P().road, true); bview = { ...view }; paint();
    if (k < 1) anim = requestAnimationFrame(step); else { anim = 0; cache(); paint(); }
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
  const saved = [view, cw, ch];
  view = { s: sc, ox: -b[0] * sc, oy: -b[1] * sc }; cw = Math.ceil(bw * sc); ch = Math.ceil(bh * sc);
  const c = layer(P().road, true); sim(c.getContext('2d'));
  st = { s: sc, ox: view.ox, oy: view.oy, cv: c, lit: TIME === 'night' ? layer(P().lit, false) : null, r: R };
  [view, cw, ch] = saved;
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
function person(g, x, y, col, z) {   // a tiny standing figure, feet at (x, y)
  g.fillStyle = col;
  g.beginPath(); g.arc(x, y - 6 * z, 1.7 * z, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(x - 2.1 * z, y); g.lineTo(x + 2.1 * z, y); g.lineTo(x + 1.3 * z, y - 4.2 * z); g.lineTo(x - 1.3 * z, y - 4.2 * z); g.closePath(); g.fill(); g.stroke();
}
function sim(g) {   // the simulation along the two routes and the streets that meet them
  const pal = P(), night = TIME === 'night', z = Math.max(.95, Math.min(1.7, view.s * 2.4));
  const vis = (x, y) => x > -20 && y > -20 && x < cw + 20 && y < ch + 20, edges = Array.from(R.corr, i => E[i]);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = pal.tree; const tr = Math.max(1.7, Math.min(3.4, view.s * 5));
  edges.forEach(e => { if (!e.tree) return; const st = 7 / e.Lu;
    for (let t = st / 2; t < 1; t += st) { const q = onEdge(e, t); (e.tree === 2 ? [-1, 1] : [1]).forEach(sd => {
      const x = X(q.x + q.nx * 6 * sd), y = Y(q.y + q.ny * 6 * sd); if (vis(x, y)) { g.beginPath(); g.arc(x, y, tr, 0, 7); g.fill(); } }); } });
  const gr = Math.max(7, Math.min(18, view.s * 26));
  edges.forEach(e => e.lamps.forEach((t, j) => {
    const q = onEdge(e, t), sd = j % 2 ? 1 : -1, x = X(q.x + q.nx * 4 * sd), y = Y(q.y + q.ny * 4 * sd); if (!vis(x, y)) return;
    if (night) { g.globalCompositeOperation = 'lighter'; g.drawImage(GLOW, x - gr, y - gr, 2 * gr, 2 * gr); g.globalCompositeOperation = 'source-over'; }
    g.beginPath(); g.arc(x, y, night ? 1.5 : 1.2, 0, 7); g.fillStyle = night ? '#fff3cf' : '#8a8478'; g.fill();
  }));
  g.lineWidth = .7; g.strokeStyle = pal.halo;
  edges.forEach(e => e.ppl[TIME].forEach(c => {
    const q = onEdge(e, c.t), x0 = X(q.x + q.nx * 8 * c.side), y0 = Y(q.y + q.ny * 8 * c.side); if (!vis(x0, y0)) return;
    for (let k = 0; k < c.n; k++) { const off = (k - (c.n - 1) / 2) * 4.2 * z, col = c.kind === 'men' ? pal.men : c.kind === 'women' ? pal.women : (k % 2 ? pal.men : pal.women);
      person(g, x0 + q.tx * off, y0 + q.ty * off, col, z); }
  }));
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
function landmarks(g) {
  const pal = P(), boxes = [];
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textBaseline = 'middle';
  g.font = 'italic 13.5px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = pal.lake;
  D.lakes.forEach(l => { const x = X(l[0]), y = Y(l[1]); if (x > 40 && x < cw - 40 && y > 10 && y < ch - 10) g.fillText(l[2], x, y); });
  g.textAlign = 'left'; g.font = '600 13.5px system-ui, sans-serif';
  const seen = D.marks.map(m => [X(m[0]), Y(m[1]), m]).filter(([x, y]) => x > -12 && y > -12 && x < cw + 12 && y < ch + 12);
  seen.forEach(([x, y]) => boxes.push([x - 10, y - 10, x + 10, y + 10]));   // names keep clear of every badge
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
function lamp(x, y) {   // light the streets around her (after dark)
  const sh = follow && st ? { c: st.lit, s: st.s, ox: st.ox, oy: st.oy } : { c: lit, s: bview.s, ox: bview.ox, oy: bview.oy };
  if (!sh.c) return;
  const Rr = 70 * dpr, px = X(x) * dpr, py = Y(y) * dpr, k = sh.s / view.s, sx = (sh.ox + x * sh.s) * dpr, sy = (sh.oy + y * sh.s) * dpr, sr = Rr * k;
  const t = document.createElement('canvas'); t.width = t.height = 2 * Rr; const g = t.getContext('2d');
  g.drawImage(sh.c, sx - sr, sy - sr, 2 * sr, 2 * sr, 0, 0, 2 * Rr, 2 * Rr);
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
function talk(x, y, now) {   // what she thinks, in a cloud above her head
  if (!bubble) return;
  const age = now - bubble.t, alpha = bubble.stay ? 1 : Math.max(0, Math.min(1, age / 150, (3400 - age) / 500));
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = 'italic 14px Georgia, serif';
  const maxW = Math.min(240, cw - 28), lines = [''];
  bubble.text.split(' ').forEach(w => { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; });
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 22, h = lines.length * 18 + 12;
  const left = Math.max(4, Math.min(cw - w - 4, x - w / 2)), top = Math.max(4, y - 58 - h);
  ctx.fillStyle = 'rgba(250,246,238,.97)'; ctx.strokeStyle = 'rgba(40,36,30,.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(left, top, w, h, 14); else ctx.rect(left, top, w, h); ctx.fill(); ctx.stroke();
  [[Math.max(left + 12, Math.min(left + w - 12, x + 7 * dir)), top + h + 7, 3.6], [x + 3 * dir, top + h + 14, 2.3]].forEach(([cx, cy, r]) => {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke(); });
  ctx.fillStyle = '#1d1c1a'; ctx.textBaseline = 'alphabetic'; lines.forEach((l, k) => ctx.fillText(l, left + 11, top + 20 + k * 18));
  ctx.restore();
}
function paint(now) {
  if (!base) return;
  now = now || performance.now();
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
    her = p;
  }
  if (start) pin(start.v, start.name, '#fff', !!R && d * view.s < 60);   // label under the pin until she is clear of it
  if (end) pin(end.v, end.name, P().main, !!R && !!chosen && (R[chosen].T - d) * view.s < 60);
  if (her) { const x = X(her.x), y = Y(her.y); woman(x, y, holding || auto); talk(x, y, now); }
}
function clock(min) {   // the walk starts at 10 pm (night) or 2 pm (day)
  const t = (TIME === 'night' ? 22 * 60 : 14 * 60) + Math.round(min), h = Math.floor(t / 60) % 24, m = t % 60;
  clockEl.textContent = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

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
function think(kind, text, now) {   // a new thought replaces an old one, or a less pressing one
  const pr = PRIO[kind] || 1, age = bubble ? now - bubble.t : 1e9;
  if (bubble && !(age > 1500 || (pr > bubble.p && age > 600))) return;
  bubble = { text, t: now, p: pr };
}
function fire(e, now) {
  if (e.kind === 'mark') { think('mark', TIME === 'night' ? `${e.name}. I know where I am now.` : `There's ${e.name}.`, now); return; }
  const L = THINK[TIME][e.kind]; if (!L) return;
  count[e.kind] = (count[e.kind] || 0) + 1; think(e.kind, L[count[e.kind] % L.length], now);
}
function seek() { const ev = cur().ev; evi = 0; while (evi < ev.length && ev[evi].d <= d + 10) evi++; }
function pace(r) {   // after dark she hurries past groups of men and through dark stretches
  if (TIME !== 'night') return 1;
  for (let i = Math.max(0, evi - 5); i < Math.min(r.ev.length, evi + 5); i++) if (r.ev[i].kind === 'men' && Math.abs(r.ev[i].d - d) < 30) return 1.45;
  const L = r.lampsD; let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m] < d) lo = m + 1; else hi = m; }
  return Math.min(lo < L.length ? L[lo] - d : 1e9, lo > 0 ? d - L[lo - 1] : 1e9) > 30 ? 1.25 : 1;
}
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
  const r = cur(), fast = pace(r);
  d = Math.min(stopAt(), d + R.speed * fast * dt);
  phase += dt * .013 * fast;
  const p = at(r, Math.min(.999, d / r.T)), q = at(r, Math.min(1, (d + 2) / r.T));
  if (Math.abs(q.x - p.x) > .05) dir = q.x > p.x ? 1 : -1;
  camera(now, at(r, d / r.T));
  while (evi < r.ev.length && r.ev[evi].d <= d + 10) fire(r.ev[evi++], now);
  const now2 = street(r, d);
  if (!here || now2.k !== here.k) { const L = THINK[TIME].road[now2.k]; think('road', L[said++ % L.length], now); }
  here = now2;
  const t = nowText(r, fast > 1.2), n = panel.querySelector('.w-now'); if (n && n.dataset.t !== t) { n.innerHTML = t; n.dataset.t = t; }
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
