/* The route line: the menu's bottom edge is a transit line with a stop per section and a
   marker that rides along as you scroll. */
(function () {
'use strict';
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
