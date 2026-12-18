/* About: the story as a river. CSS lays out the stops (a meander of three columns on wide screens, one
   column on phones); this draws the water through their dots, lets it flow in when the section is
   reached, and redraws it when the layout changes. Without JavaScript the stops are still all there. */
(function () {
  const box = document.getElementById('river'); if (!box) return;
  const svg = box.querySelector('.river-water'), paths = svg.querySelectorAll('path');
  const dots = Array.from(box.querySelectorAll('.rs-dot'));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown = false, last = '';

  function shape() {
    const b = box.getBoundingClientRect(), W = b.width;
    const P = dots.map(d => { const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top }; });
    const f = n => Math.round(n * 10) / 10;
    const C = (a, b, c) => ` C${f(a.x)} ${f(a.y)} ${f(b.x)} ${f(b.y)} ${f(c.x)} ${f(c.y)}`;
    const wave = (p, q, amp) => { const dx = q.x - p.x, dy = q.y - p.y;   // an S-bend between two points
      return Math.abs(dx) > Math.abs(dy) ? C({ x: p.x + dx * .38, y: p.y + amp }, { x: q.x - dx * .38, y: q.y - amp }, q)
        : C({ x: p.x + amp, y: p.y + dy * .38 }, { x: q.x - amp, y: q.y - dy * .38 }, q); };
    if (P.every(p => Math.abs(p.x - P[0].x) < 30)) {   // one column: the river runs down the left
      let d = `M${f(P[0].x)} ${f(Math.max(0, P[0].y - 34))} L${f(P[0].x)} ${f(P[0].y)}`;
      for (let i = 1; i < P.length; i++) d += wave(P[i - 1], P[i], i % 2 ? 15 : -15);
      return d + ` L${f(P[P.length - 1].x)} ${f(P[P.length - 1].y + 40)}`;
    }
    // a meander: along each row through the dots, round a bend in the side margin to the next row
    const gl = 14, gr = W - 14;
    let d = `M0 ${f(P[0].y)}` + wave({ x: 0, y: P[0].y }, P[0], 6);
    for (let i = 1; i < P.length; i++) {
      const p = P[i - 1], q = P[i];
      if (Math.abs(q.y - p.y) < 60) { d += wave(p, q, i % 2 ? 24 : -24); continue; }
      const g = p.x > W / 2 ? gr : gl, s = g === gr ? 1 : -1;
      d += wave(p, { x: g, y: p.y }, 10) + C({ x: g + 20 * s, y: p.y }, { x: g + 20 * s, y: q.y }, { x: g, y: q.y }) + wave({ x: g, y: q.y }, q, -10);
    }
    const z = P[P.length - 1], y = P[P.length - 2];   // the last stretch runs on, the way the river was going
    const left = Math.abs(z.y - y.y) < 60 ? z.x < y.x : y.x > W / 2;
    return d + wave(z, { x: left ? Math.max(4, z.x - 34) : W - 30, y: z.y + 3 }, left ? 4 : 12);
  }
  function draw() {
    const d = shape(); if (d === last) return; last = d;
    paths.forEach(p => p.setAttribute('d', d));
    if (shown || still) { paths.forEach(p => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; }); return; }
    const L = paths[1].getTotalLength();
    [paths[0], paths[1]].forEach(p => { p.style.transition = 'none'; p.style.strokeDasharray = L; p.style.strokeDashoffset = L; });
  }
  function reveal() {   // the river flows in, and each stop lights up as the water reaches it
    if (shown) return; shown = true;
    if (still) { box.classList.add('shown', 'flowing'); return; }
    const L = paths[1].getTotalLength(), T = 2600;
    [paths[0], paths[1]].forEach(p => { p.getBoundingClientRect(); p.style.transition = `stroke-dashoffset ${T}ms cubic-bezier(.45,.05,.4,1)`; p.style.strokeDashoffset = 0; });
    dots.forEach((dot, i) => setTimeout(() => dot.closest('.rs').style.opacity = 1, 250 + i * (T - 400) / dots.length));
    setTimeout(() => { box.classList.add('shown', 'flowing'); [paths[0], paths[1]].forEach(p => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; p.style.transition = ''; }); }, T + 100);
  }
  draw();
  if ('ResizeObserver' in window) new ResizeObserver(() => requestAnimationFrame(draw)).observe(box);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  if ('IntersectionObserver' in window && !still) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); reveal(); } }, { threshold: .25 });
    io.observe(box);
  } else reveal();
})();
