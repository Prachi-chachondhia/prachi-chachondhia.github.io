/* The map band at the top and the route line under the menu.
   Map: Bhopal's streets, lakes and parks from OpenStreetMap (js/city-data.js). The pointer is a
   lamp: streets near it light up and the nearest one is named. The three pins open the
   matching street in the day/night figure. Colours come from the --map-* variables in
   css/style.css, so night mode redraws the same map after dark.
   Route line: the menu's bottom edge is a transit line with a stop per section and a
   marker that rides along as you scroll. */
(function () {
'use strict';
const root = document.documentElement;
const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = () => { const s = getComputedStyle(root), v = n => s.getPropertyValue(n).trim(); return {
  ground: v('--map-ground'), water: v('--map-water'), green: v('--map-green'),
  road: [v('--map-main'), v('--map-sec'), v('--map-ter'), v('--map-local')],
  lit: [v('--lit-main'), v('--lit-sec'), v('--lit-ter'), v('--lit-local')], glow: v('--map-glow') }; };

/* ---------- the map ---------- */
const band = document.querySelector('.city'), C = window.CITY;
if (band && C && band.querySelector('canvas').getContext) {
  const cv = band.querySelector('canvas'), ctx = cv.getContext('2d');
  const read = band.querySelector('.readout'), pinBox = band.querySelector('.pins');
  const CLS = ['main road', 'secondary road', 'smaller through road', 'local street'];
  const WID = [2.1, 1.5, 1.05, .55];
  // decode the delta-encoded lines and rings
  const dec = a => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push(x, y); } return o; };
  const roads = C.roads.map(r => ({ c: r[0], n: r[1], p: dec(r.slice(2)) }));
  const water = C.water.map(dec), green = C.green.map(dec);
  // grid of road segments for "which street is this"
  const CELL = 64, grid = new Map();
  roads.forEach((r, ri) => { for (let i = 0; i + 3 < r.p.length; i += 2) {
    const k = Math.floor((r.p[i] + r.p[i + 2]) / 2 / CELL) + ',' + Math.floor((r.p[i + 1] + r.p[i + 3]) / 2 / CELL);
    (grid.get(k) || grid.set(k, []).get(k)).push(ri, i); } });
  function nearest(x, y, lim) {
    let best = null, bd = lim * lim; const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const L = grid.get((gx + i) + ',' + (gy + j)); if (!L) continue;
      for (let k = 0; k < L.length; k += 2) { const r = roads[L[k]], p = r.p, s = L[k + 1];
        const ax = p[s], ay = p[s + 1], dx = p[s + 2] - ax, dy = p[s + 3] - ay, ll = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / ll)), ex = ax + t * dx - x, ey = ay + t * dy - y;
        // prefer bigger and named roads a little
        const d = (ex * ex + ey * ey) * (1 + r.c * .25) * (r.n < 0 ? 1.2 : 1);
        if (d < bd) { bd = d; best = r; } } }
    return best;
  }
  const paths = cls => { const P = new Path2D(); roads.forEach(r => { if (r.c !== cls) return; P.moveTo(r.p[0], r.p[1]); for (let i = 2; i < r.p.length; i += 2) P.lineTo(r.p[i], r.p[i + 1]); }); return P; };
  const poly = rings => { const P = new Path2D(); rings.forEach(p => { P.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) P.lineTo(p[i], p[i + 1]); P.closePath(); }); return P; };
  const ROAD = [0, 1, 2, 3].map(paths), WATER = poly(water), GREEN = poly(green);

  let dpr = 1, cw = 0, ch = 0, s = 1, ox = 0, oy = 0, base = null, lit = null, lamp = null, col = null;
  const CX = 3408, CY = 1610;   // middle of the three pins; the Upper Lake sits between them
  function layer(colours, widthK, withFill) {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const g = c.getContext('2d');
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
    if (withFill) { g.fillStyle = col.green; g.fill(GREEN); g.fillStyle = col.water; g.fill(WATER); }
    g.lineCap = g.lineJoin = 'round';
    for (let k = 3; k >= 0; k--) { g.strokeStyle = colours[k]; g.lineWidth = WID[k] * widthK / s; g.stroke(ROAD[k]); }
    if (withFill) { // fade the edges of the data into the ground
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const L = ox, R = ox + C.w * s, T = oy, B = oy + C.h * s, f = 80, h = col.ground.replace('#', '');
      const clear = `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},0)`;
      const strip = (x, y, w, hh, a, b, c2, d) => { const gr = g.createLinearGradient(a, b, c2, d); gr.addColorStop(0, col.ground); gr.addColorStop(1, clear); g.fillStyle = gr; g.fillRect(x, y, w, hh); };
      strip(L, T, f, B - T, L, 0, L + f, 0); strip(R - f, T, f, B - T, R, 0, R - f, 0);
      strip(L, T, R - L, f, 0, T, 0, T + f); strip(L, B - f, R - L, f, 0, B, 0, B - f);
    }
    return c;
  }
  function size() {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    // keep the pins and the lake in view (3300 x 1400 units); fill the width as long as 1250 units of height stay
    s = Math.max(Math.min(ch / 1400, cw / 3300), Math.min(cw / C.w, ch / 1250));
    const fit = (view, full, c) => full * s >= view ? Math.min(0, Math.max(view - full * s, view / 2 - c * s)) : (view - full * s) / 2;
    ox = fit(cw, C.w, CX); oy = fit(ch, C.h, CY);
    col = css(); base = layer(col.road, 1, true); lit = layer(col.lit, 1.7, false);
    placePins(); draw();
  }
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = col.ground; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(base, 0, 0);
    const spots = lamp ? [[lamp[0], lamp[1], 1]] : (root.getAttribute('data-theme') === 'dark' ? Object.values(C.pins).map(p => [ox + p[0] * s, oy + p[1] * s, .55]) : []);
    spots.forEach(([x, y, k]) => {
      const R = (lamp ? 110 : 60) * dpr, X = x * dpr, Y = y * dpr;
      const t = document.createElement('canvas'); t.width = t.height = 2 * R; const g = t.getContext('2d');
      g.drawImage(lit, X - R, Y - R, 2 * R, 2 * R, 0, 0, 2 * R, 2 * R);
      g.globalCompositeOperation = 'destination-in';
      const gr = g.createRadialGradient(R, R, 0, R, R, R); gr.addColorStop(0, `rgba(0,0,0,${k})`); gr.addColorStop(.55, `rgba(0,0,0,${k * .8})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 2 * R, 2 * R);
      const h = ctx.createRadialGradient(X, Y, 0, X, Y, R); h.addColorStop(0, col.glow); h.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = h; ctx.fillRect(X - R, Y - R, 2 * R, 2 * R);
      ctx.drawImage(t, X - R, Y - R);
    });
  }
  function point(e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    lamp = [x, y]; draw();
    const road = nearest((x - ox) / s, (y - oy) / s, 18 / s);
    read.textContent = road ? (road.n >= 0 ? `${C.names[road.n]} · ${CLS[road.c]}` : `A ${CLS[road.c]}`) : 'Between streets';
  }
  cv.addEventListener('pointermove', point);
  cv.addEventListener('pointerdown', point);
  cv.addEventListener('pointerleave', () => { lamp = null; read.textContent = ''; draw(); });

  // pins: open the matching street in the figure below
  const fig = document.getElementById('street');
  const pins = Object.entries(C.pins).map(([k, p]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.loc = k;
    const label = fig && fig.querySelector(`.places button[data-loc="${k}"]`);
    b.innerHTML = '<i></i><span></span>'; b.querySelector('span').textContent = p[2];
    b.setAttribute('aria-label', `${p[2]}: open ${label ? label.textContent.toLowerCase() : 'this street'} by day and night`);
    b.addEventListener('click', () => { if (label) label.click(); fig.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); });
    pinBox.appendChild(b); return [b, p];
  });
  function placePins() { pins.forEach(([b, p]) => { const x = ox + p[0] * s;
    b.style.left = x + 'px'; b.style.top = (oy + p[1] * s) + 'px';
    b.classList.toggle('flip', (cw < 700 && x > cw / 2) || x > cw - 150); b.classList.remove('low'); });  // label to the left of the dot
    // where two labels would overlap (narrow screens), put the later one under its dot
    const box = b => { const a = b.querySelector('span').getBoundingClientRect(), d = b.querySelector('i').getBoundingClientRect();   // label and dot
      return { left: Math.min(a.left, d.left), right: Math.max(a.right, d.right), top: Math.min(a.top, d.top), bottom: Math.max(a.bottom, d.bottom) }; };
    pins.forEach(([b], j) => { for (let i = 0; i < j; i++) { const a = box(pins[i][0]), c = box(b);
      if (a.left < c.right + 4 && c.left < a.right + 4 && a.top < c.bottom + 2 && c.top < a.bottom + 2) { b.classList.add('low'); break; } } }); }
  function markPin() { const on = fig && fig.querySelector('.places button[aria-pressed="true"]'); pins.forEach(([b]) => b.classList.toggle('on', !!on && on.dataset.loc === b.dataset.loc)); }
  if (fig) { new MutationObserver(markPin).observe(fig.querySelector('.places'), { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] }); markPin(); }

  // which way the streets run: a rose of street bearings, weighted by length
  const rose = band.querySelector('.rose');
  if (rose) {
    const n = C.rose.length, step = 2 * Math.PI / n, R = 44;
    let d = '';
    C.rose.forEach((v, i) => { const r = R * Math.sqrt(v), a0 = i * step - Math.PI / 2, a1 = a0 + step;
      d += `M50 50L${(50 + r * Math.cos(a0)).toFixed(1)} ${(50 + r * Math.sin(a0)).toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(50 + r * Math.cos(a1)).toFixed(1)} ${(50 + r * Math.sin(a1)).toFixed(1)}Z`; });
    rose.querySelector('.wedges').setAttribute('d', d);
  }

  const ro = new ResizeObserver(size); ro.observe(cv);
  new MutationObserver(size).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
}

/* ---------- the route line under the menu ---------- */
const top = document.querySelector('.top'), line = document.querySelector('.route');
if (top && line) {
  const links = Array.from(top.querySelectorAll('nav a[href^="#"]'));
  // measure whole sections: the titles are sticky, so their own position does not say where a section is
  const secs = links.map(a => { const h = document.querySelector(a.getAttribute('href')); return h && (h.closest('.sec') || h); }).filter(Boolean);
  const stops = secs.map((sec, i) => { const b = document.createElement('a'); b.href = links[i].getAttribute('href'); b.tabIndex = -1; b.title = links[i].textContent; line.appendChild(b); return b; });
  const me = document.createElement('span'); me.className = 'me'; line.appendChild(me);
  let pos = [];
  function measure() {
    const H = document.documentElement.scrollHeight - innerHeight || 1;
    pos = secs.map(sec => Math.min(1, Math.max(0, (sec.getBoundingClientRect().top + scrollY - top.offsetHeight - 8) / H)));
    stops.forEach((b, i) => { b.style.left = (pos[i] * 100) + '%'; });
    tick();
  }
  function tick() {
    const H = document.documentElement.scrollHeight - innerHeight || 1, f = Math.min(1, Math.max(0, scrollY / H));
    line.style.setProperty('--f', (f * 100) + '%');
    let cur = -1; const edge = top.offsetHeight + 24;
    secs.forEach((sec, i) => { if (sec.getBoundingClientRect().top <= edge) cur = i; });
    if (f > .995) cur = secs.length - 1;
    stops.forEach((b, i) => b.classList.toggle('past', i <= cur));
    links.forEach((a, i) => { if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  }
  addEventListener('scroll', tick, { passive: true });
  const ro2 = new ResizeObserver(measure); ro2.observe(document.body);
  addEventListener('load', measure);
  line.hidden = false; measure();
}
})();
