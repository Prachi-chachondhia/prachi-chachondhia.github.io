/* Photography as one line with five stops, one per journey. Pick a stop, then step through
   its photographs; after the last one the line carries on to the next journey. "View large"
   opens the current photograph in the photo viewer (js/site.js). Without scripts the
   photographs are plain links, journey by journey. */
(function () {
'use strict';
const box = document.querySelector('.trips');
if (!box) return;
const stops = Array.from(box.querySelectorAll('.trip-stops button'));
const sets = Array.from(box.querySelectorAll('.trip-set')).map(d => ({
  name: d.dataset.caption, line: d.dataset.line, links: Array.from(d.querySelectorAll('a'))
}));
const view = box.querySelector('.trip-view'), frame = box.querySelector('.trip-frame'), img = frame.querySelector('img');
const lineEl = box.querySelector('.trip-line'), nEl = box.querySelector('.trip-n'), altEl = box.querySelector('.trip-alt');
let t = 0, i = 0;

function show(nt, ni) {
  t = (nt + sets.length) % sets.length; i = ni;
  const set = sets[t], a = set.links[i];
  img.src = a.getAttribute('href'); img.alt = a.dataset.alt;
  lineEl.textContent = set.name + ': ' + set.line;
  nEl.textContent = `${i + 1} / ${set.links.length}`;
  altEl.textContent = a.dataset.alt;
  stops.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === t)); b.classList.toggle('past', k < t); });
  box.style.setProperty('--at', `${(t + (i + 1) / set.links.length) / sets.length * 100}%`);
  // fetch the next photograph while this one is looked at
  const nx = set.links[i + 1] || sets[(t + 1) % sets.length].links[0];
  new Image().src = nx.getAttribute('href');
}
function step(d) {
  const n = sets[t].links.length;
  if (i + d >= n) show(t + 1, 0);
  else if (i + d < 0) show(t - 1, sets[(t - 1 + sets.length) % sets.length].links.length - 1);
  else show(t, i + d);
}
stops.forEach((b, k) => b.addEventListener('click', () => show(k, 0)));
box.querySelector('.trip-next').addEventListener('click', () => step(1));
box.querySelector('.trip-prev').addEventListener('click', () => step(-1));
box.querySelector('.trip-big').addEventListener('click', () => sets[t].links[i].click());
frame.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
  if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
});
// swipe on touch screens
let x0 = null;
frame.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') x0 = e.clientX; });
frame.addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) step(e.clientX < x0 ? 1 : -1); x0 = null; });

box.querySelector('.trip-stops').hidden = false; view.hidden = false; box.classList.add('live');
show(0, 0);
})();
