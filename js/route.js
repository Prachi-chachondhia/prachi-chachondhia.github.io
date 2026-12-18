/* The route line: the menu's bottom edge is a transit line with a stop for each section of this
   page and a marker that rides along as you scroll. */
(function () {
'use strict';
const top = document.querySelector('.top'), line = document.querySelector('.route');
// measure whole sections: the titles are sticky, so their own position does not say where a section is
const heads = Array.from(document.querySelectorAll('.sec .sec-h h2[id]'));
if (top && line && heads.length > 1) {
  const secs = heads.map(h => h.closest('.sec'));
  const stops = heads.map(h => { const b = document.createElement('a'); b.href = '#' + h.id; b.tabIndex = -1; b.title = h.textContent; line.appendChild(b); return b; });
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
  }
  addEventListener('scroll', tick, { passive: true });
  const ro2 = new ResizeObserver(measure); ro2.observe(document.body);
  addEventListener('load', measure);
  line.hidden = false; measure();
}
})();
