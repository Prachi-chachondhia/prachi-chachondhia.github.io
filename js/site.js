/* Night mode, the photography filters, and the photo viewer. */
(function () {
'use strict';
const root = document.documentElement;

/* Night / Day: the page keeps Bhopal time (window.BHOPAL, in index.html) until the visitor
   picks day or night with the switch; "Follow Bhopal time" (above the walk game) hands it back to the clock. */
const toggle = document.getElementById('theme'), clockEl = document.querySelector('.bhopal-time');
const hm = m => { m = Math.round(m) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const chosen = () => { try { return localStorage.getItem('theme'); } catch (e) { return null; } };
function refresh() {
  const sun = window.BHOPAL ? window.BHOPAL() : { night: false }, pick = chosen();
  const t = pick === 'dark' || pick === 'light' ? pick : (sun.night ? 'dark' : 'light');
  if (t === 'dark') root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
  if (toggle) { toggle.textContent = t === 'dark' ? 'Day' : 'Night'; toggle.setAttribute('aria-pressed', String(t === 'dark')); }
  if (clockEl && window.BHOPAL) {
    const now = `Now in Bhopal: ${hm(sun.min)}`;
    clockEl.textContent = pick ? `${now}. You picked ${pick === 'dark' ? 'night' : 'day'} for this page. `
      : sun.night ? `${now}, after dark, so this page is at night. The sun rises at ${hm(sun.rise)}.`
      : `${now}. This page turns to night at sunset, ${hm(sun.set)}.`;
    if (pick) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'textlink'; b.textContent = 'Follow Bhopal time';
      b.addEventListener('click', () => { try { localStorage.removeItem('theme'); } catch (e) { /* private mode */ } refresh(); });
      clockEl.appendChild(b);
    }
  }
}
if (toggle) {
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const t = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', t); } catch (e) { /* private mode */ }
    refresh();
    if (!chosen()) { if (t === 'dark') root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme'); toggle.textContent = t === 'dark' ? 'Day' : 'Night'; }
  });
}
refresh();
setInterval(refresh, 30000);   // at sunset or sunrise the page turns by itself

/* Photography: show one state at a time, or all */
const chips = Array.from(document.querySelectorAll('.chips button'));
chips.forEach(c => c.addEventListener('click', () => {
  const s = c.dataset.state;
  chips.forEach(x => x.setAttribute('aria-pressed', String(x === c)));
  document.querySelectorAll('.diary a').forEach(a => { a.hidden = s !== 'all' && a.dataset.state !== s; });
}));
document.querySelectorAll('.chips').forEach(el => { el.hidden = false; });

/* Photo viewer: any link inside [data-gallery] opens here; the arrows walk that gallery */
const dlg = document.getElementById('lightbox');
if (!dlg || typeof dlg.showModal !== 'function') return;
const img = dlg.querySelector('img'), caption = dlg.querySelector('.lb-cap');
let list = [], idx = 0, group = null;

function show(i) {
  idx = (i + list.length) % list.length;
  const a = list[idx], t = a.querySelector('img');
  img.src = a.getAttribute('href');
  img.alt = (t && t.alt) || a.dataset.alt || '';
  const words = a.dataset.caption || (group && group.dataset.caption) || '';
  caption.textContent = list.length > 1 ? `${words}  \u00b7  ${idx + 1} / ${list.length}` : words;
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-gallery] a');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  group = a.closest('[data-gallery]');
  list = Array.from(group.querySelectorAll('a')).filter(x => !x.hidden);
  show(list.indexOf(a));
  dlg.showModal();
});
dlg.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
dlg.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
dlg.querySelector('.lb-close').addEventListener('click', () => dlg.close());
dlg.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') show(idx - 1);
  else if (e.key === 'ArrowRight') show(idx + 1);
});
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.classList.contains('lb-stage')) dlg.close(); });
let sx = null;
dlg.addEventListener('pointerdown', e => { sx = e.clientX; });
dlg.addEventListener('pointerup', e => {
  if (sx !== null && Math.abs(e.clientX - sx) > 50) show(idx + (e.clientX < sx ? 1 : -1));
  sx = null;
});
dlg.addEventListener('close', () => { img.removeAttribute('src'); });
})();
