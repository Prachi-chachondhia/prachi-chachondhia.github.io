/* The street at the top of the page: frames from my day-and-night route surveys of Bhopal,
   the same place filmed by day and again after dark, lined up so the line wipes between them.
   Four ways to read it: the photograph, what an off-the-shelf segmentation model labels,
   the cues my studies ask about, and a short safety game for the visitor.
   Faces and number plates are blurred. */
(function () {
'use strict';

const GROUPS = [
  ['road', 'road', '#5a5e70'], ['footpath', 'footpath', '#d8bd86'], ['building', 'building, wall', '#a3907d'],
  ['poles', 'poles, signs', '#f1c232'], ['greenery', 'greenery', '#3f9a4b'], ['sky', 'sky', '#86b6e6'],
  ['people', 'people', '#dc4a3b'], ['vehicles', 'vehicles', '#7a62b8']
];

/* Shares (% of pixels) from DeepLabV3+ (ResNet-101) trained on Cityscapes, run on these frames. */
const PLACES = {
  market: {
    name: 'Market street, Bairagarh',
    alt: {
      day: 'A market street in Bairagarh by day: shop signs, goods out on the footpath, scooters parked and a couple riding down the middle of the road.',
      night: 'The same street after dark: most shutters down, one glaring street lamp, a food stall still lit on the right.'
    },
    text: 'A market street in Bairagarh. By day the goods come out onto the footpath and everyone shares the road. After dark most shutters come down; one food stall stays open.',
    model: 'By day the model finds the shops, the road and the riders, and mistakes some stalls for people. After dark it decides the street is mostly \u201cvehicle\u201d and \u201cpeople\u201d.',
    shares: { day: { road: 15.6, footpath: 5.4, building: 55.4, poles: 0, greenery: 0.4, sky: 10.4, people: 10.8, vehicles: 2 },
              night: { road: 3.2, footpath: 1.2, building: 3.9, poles: 0, greenery: 0, sky: 0, people: 31.5, vehicles: 60.2 } },
    spots: [
      { t: 'night', x: 32, y: 29, label: 'One glaring lamp', text: 'One bright lamp. It dazzles more than it lights, and the street beyond it is in shadow.' },
      { t: 'night', x: 9, y: 55, label: 'Shutters down', text: 'The shops that watched the street by day are shuttered. Nobody is looking out.' },
      { t: 'night', x: 88, y: 62, label: 'One stall open', text: 'A food stall still open, with people around it. A single lit, busy edge changes how a stretch feels.' },
      { t: 'day', x: 10, y: 52, label: 'Goods out front', text: 'Shops spill onto the footpath. Shopkeepers sit facing the street all day.' },
      { t: 'day', x: 56, y: 76, label: 'A shared road', text: 'Scooters, carts and people walking share the same road; there is no separate footpath.' },
      { t: 'day', x: 83, y: 80, label: 'Chairs outside', text: 'Plastic chairs outside a food stall: a place where people stop and stay.' }
    ]
  },
  trees: {
    name: 'Tree-lined road near New Market',
    alt: {
      day: 'A wide road near New Market lined with large trees, a blue road sign and an old-style lamp post, in late-afternoon sun.',
      night: 'The same road at night: the trees are dark masses, a bright lamp flares above them and the footpath beneath is in shadow.'
    },
    text: 'A tree-lined road near New Market. By day the trees are shade. After dark the same canopy sits between the lamps and the footpath.',
    model: 'The one the model gets mostly right after dark: it still finds the trees and the road. But it turns the night sky into \u201cbuilding\u201d.',
    shares: { day: { road: 21, footpath: 6.8, building: 3.7, poles: 1.3, greenery: 50.1, sky: 16.1, people: 0.1, vehicles: 0.9 },
              night: { road: 20, footpath: 4.9, building: 23.2, poles: 0.3, greenery: 46.9, sky: 0.9, people: 3.2, vehicles: 0.6 } },
    spots: [
      { t: 'night', x: 22, y: 30, label: 'Dark canopy', text: 'The trees that shade the road by day are a dark mass at night.' },
      { t: 'night', x: 15, y: 82, label: 'Footpath in shadow', text: 'The footpath under the trees gets almost none of the lamp light.' },
      { t: 'night', x: 61, y: 30, label: 'Lamp above the trees', text: 'A bright lamp, mounted high over the road. Where the light lands matters as much as how bright it is.' },
      { t: 'day', x: 24, y: 25, label: 'Shade', text: 'Large old trees over the footpath: the kind of greenery that street-view studies count.' },
      { t: 'day', x: 8, y: 41, label: 'Old lamp post', text: 'A decorative lamp post among the trees. It looks good by day; at night the question is whether it lights anything.' },
      { t: 'day', x: 62, y: 86, label: 'Wide, quiet road', text: 'A wide road with few people walking, even by day.' }
    ]
  },
  flyover: {
    name: 'Under the flyovers, MP Nagar',
    alt: {
      day: 'A road under two flyovers in MP Nagar by day: concrete pillars, a long striped barrier, autos parked in the shade.',
      night: 'The same underpass at night: the road is almost black, with glare from a few lamps and headlights.'
    },
    text: 'A road under the flyovers in MP Nagar. Concrete, barriers and no footpath, by day and by night. After dark the road itself almost disappears.',
    model: 'By day it reads the concrete and the road. After dark it finds no road at all: it calls three quarters of the frame \u201cvehicle\u201d.',
    shares: { day: { road: 32.3, footpath: 1.4, building: 53.8, poles: 0, greenery: 2.1, sky: 8, people: 0.1, vehicles: 2.2 },
              night: { road: 0, footpath: 0, building: 0.5, poles: 0, greenery: 0, sky: 0, people: 22.3, vehicles: 77.2 } },
    spots: [
      { t: 'night', x: 22, y: 28, label: 'Under the deck', text: 'Under the flyover the lamps on the deck above do not reach the road.' },
      { t: 'night', x: 55, y: 50, label: 'Glare', text: 'Headlights and floodlights glare at eye level without lighting the edges of the road.' },
      { t: 'night', x: 37, y: 84, label: 'Dark road', text: 'The road you would walk on is the darkest part of the scene.' },
      { t: 'day', x: 7, y: 45, label: 'Pillars and walls', text: 'Massive pillars and blank walls: nothing faces the road.' },
      { t: 'day', x: 78, y: 56, label: 'Long barrier', text: 'A continuous barrier: no way across, nowhere to step aside.' },
      { t: 'day', x: 44, y: 83, label: 'No footpath', text: 'There is no footpath here. Anyone walking walks on the road.' }
    ]
  }
};

const MODES = {
  photo: 'The same place, filmed by day and again after dark on my route surveys of Bhopal. Drag the line to pull night across the street. Faces and number plates are blurred.',
  model: 'Coloured by an off-the-shelf segmentation model (DeepLabV3+, trained on Cityscapes: daytime streets in European cities). Shares like these are the raw material of street-view measures such as the green view index.',
  cues: 'Things my studies ask about: lighting, visibility, enclosure, greenery and people on the street. Pick a number; drag the line to see the other side.',
  quiz: 'A safety game: the question my research starts from, for three Bhopal streets.'
};
const ANS = [['safe', 'Safe'], ['unsure', 'Not sure'], ['unsafe', 'Unsafe']];
const SAY = { safe: 'safe', unsure: 'not sure', unsafe: 'unsafe' };
const RANK = { safe: 2, unsure: 1, unsafe: 0 };
/* What could make each street feel safer after dark: [night cue (index in spots), option]. */
const FIX = {
  market: [[0, 'Softer, even lighting'], [1, 'Shops open later'], [2, 'More people around']],
  trees: [[0, 'Light below the trees'], [1, 'A lit footpath'], [2, 'Lamps aimed at the walkway']],
  flyover: [[0, 'Lights under the flyover'], [1, 'Less glare'], [2, 'A lit place to walk']]
};

const pct = v => (v >= 10 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')) + '%';
function summary(sh) {
  return GROUPS.map(g => [g[1], sh[g[0]]]).filter(x => x[1] >= 1).sort((a, b) => b[1] - a[1])
    .slice(0, 4).map(x => `${x[0]} ${pct(x[1])}`).join(', ');
}

function mount(fig) {
  const stage = fig.querySelector('.stage');
  const ph = { day: stage.querySelector('.ph.day'), night: stage.querySelector('.ph.night') };
  const sg = { day: stage.querySelector('.sg.day'), night: stage.querySelector('.sg.night') };
  const spotsEl = stage.querySelector('.spots');
  const range = fig.querySelector('.wipe input');
  const tabs = Array.from(fig.querySelectorAll('.street-tabs [role="tab"]'));
  const placeBtns = Array.from(fig.querySelectorAll('.places button'));
  const legend = fig.querySelector('.legend');
  const textEl = fig.querySelector('.street-text');
  const noteEl = fig.querySelector('.street-note');
  const cueList = fig.querySelector('.cue-list');
  const quizEl = fig.querySelector('.quiz');
  let place = fig.dataset.loc || 'market', mode = fig.dataset.mode || 'photo', p = fig.dataset.p ? +fig.dataset.p : 50, picked = -1;
  const answers = {};
  let anim = 0;
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  legend.innerHTML = GROUPS.map(g => `<span><i style="background:${g[2]}"></i>${g[1]}</span>`).join('');

  function setP(v) {
    p = Math.max(0, Math.min(100, v));
    stage.style.setProperty('--p', p + '%');
    range.value = String(Math.round(p));
    range.setAttribute('aria-valuetext', `${Math.round(p)}% night`);
    spotsEl.querySelectorAll('.spot').forEach(b => {
      const s = PLACES[place].spots[+b.dataset.i];
      const vis = s.t === 'night' ? s.x < p : s.x > p;
      b.classList.toggle('off', !vis);
      b.tabIndex = vis ? 0 : -1;
    });
  }

  function note() {
    const P = PLACES[place];
    if (mode === 'model') {
      noteEl.innerHTML = `<b>Day:</b> ${summary(P.shares.day)}. <b>Night:</b> ${summary(P.shares.night)}. ${P.model}`;
    } else if (mode === 'cues') {
      noteEl.textContent = picked >= 0 ? `${picked + 1}. ${P.spots[picked].label}: ${P.spots[picked].text}` : 'Pick a number on the photo or below.';
    } else if (mode === 'quiz') {
      noteEl.textContent = '';
    } else {
      noteEl.textContent = P.text;
    }
  }

  // Animate the divider: 0 = all day, 100 = all night.
  function slideTo(target, done) {
    cancelAnimationFrame(anim);
    if (still) { setP(target); if (done) done(); return; }
    const from = p, t0 = performance.now(), ms = 1100;
    const step = now => {
      const k = Math.min(1, (now - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setP(from + (target - from) * e);
      if (k < 1) anim = requestAnimationFrame(step); else if (done) done();
    };
    anim = requestAnimationFrame(step);
  }

  function choices(when) {
    return '<div class="qa">' + ANS.map(([v, l]) => `<button type="button" data-a="${v}" data-when="${when}">${l}</button>`).join('') + '</div>';
  }

  function renderQuiz() {
    const a = answers[place] || (answers[place] = {});
    const keys = Object.keys(PLACES);
    let html;
    if (!a.day) {
      html = '<p class="q"><b>Daytime.</b> How safe would you feel walking down this street alone?</p>' + choices('day');
    } else if (!a.night) {
      html = '<p class="q"><b>Now it is dark.</b> How safe would you feel walking here alone?</p>' + choices('night');
    } else {
      const d = RANK[a.night] - RANK[a.day];
      html = `<p class="q">Daytime: <b>${SAY[a.day]}</b>. After dark: <b>${SAY[a.night]}</b>. ${d < 0 ? 'The street did not change; the hour did.' : d > 0 ? 'Safer after dark, for you.' : 'The same at both hours.'}</p>`;
      if (a.fix == null) {
        html += '<p class="q"><b>What would make it feel safer after dark?</b></p><div class="qa">' +
          FIX[place].map((f, i) => `<button type="button" data-fix="${i}">${f[1]}</button>`).join('') + '</div>';
      } else {
        const sp = PLACES[place].spots[FIX[place][a.fix][0]];
        html += `<p class="q pickd">You chose <b>${FIX[place][a.fix][1].toLowerCase()}</b>. ${sp.text}</p>`;
        const done = keys.filter(k => answers[k] && answers[k].fix != null);
        if (done.length === keys.length) {
          const worse = done.filter(k => RANK[answers[k].night] < RANK[answers[k].day]).length;
          html += `<p class="q">After dark you felt less safe on <b>${worse} of ${keys.length}</b> streets. Light, open shopfronts, people around and a lit place to walk: these are the things my research measures, street by street, for the people who walk them.</p>` +
            '<div class="qa"><button type="button" data-go="cues">See what I look for</button><button type="button" data-go="again">Play again</button></div>';
        } else {
          const next = keys.find(k => !(answers[k] && answers[k].fix != null));
          html += `<div class="qa"><button type="button" data-go="${next}">Next street: ${PLACES[next].name} &rarr;</button></div>`;
        }
      }
    }
    quizEl.innerHTML = html;
    const steps = keys.map(k => { const x = answers[k] || {}; return x.fix != null ? 'done' : k === place ? 'now' : ''; });
    quizEl.insertAdjacentHTML('afterbegin', '<p class="qstep" aria-hidden="true">' + keys.map((k, i) => `<i class="${steps[i]}"></i>`).join('') + `<span>Street ${keys.indexOf(place) + 1} of ${keys.length}</span></p>`);
    quizEl.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => {
      a[b.dataset.when] = b.dataset.a;
      quizEl.querySelectorAll('button').forEach(x => { x.disabled = true; });
      if (b.dataset.when === 'day') slideTo(100, renderQuiz); else renderQuiz();
    }));
    quizEl.querySelectorAll('[data-fix]').forEach(b => b.addEventListener('click', () => {
      a.fix = +b.dataset.fix; pick(FIX[place][a.fix][0]); renderQuiz();
    }));
    quizEl.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
      const g = b.dataset.go;
      if (g === 'cues') { setMode('cues'); slideTo(50); }
      else if (g === 'again') { Object.keys(answers).forEach(k => delete answers[k]); setPlace(keys[0]); }
      else setPlace(g);
    }));
  }

  function startQuiz() {
    const a = answers[place];
    if (a && a.day && a.night) { renderQuiz(); return; }
    answers[place] = {};
    renderQuiz();
    slideTo(0);
  }

  function pick(i) {
    picked = i;
    const s = PLACES[place].spots[i];
    if (s.t === 'night' && s.x >= p) setP(Math.min(100, s.x + 12));
    if (s.t === 'day' && s.x <= p) setP(Math.max(0, s.x - 12));
    fig.querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === i)));
    note();
  }

  function buildSpots() {
    const P = PLACES[place];
    spotsEl.innerHTML = ''; cueList.innerHTML = '';
    P.spots.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'spot ' + s.t; b.dataset.i = i; b.textContent = i + 1;
      b.style.left = s.x + '%'; b.style.top = s.y + '%';
      b.setAttribute('aria-label', `${i + 1}, ${s.t}: ${s.label}`); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('pointerdown', e => e.stopPropagation());
      b.addEventListener('click', () => pick(i));
      spotsEl.appendChild(b);
      const c = document.createElement('button');
      c.type = 'button'; c.dataset.i = i; c.setAttribute('aria-pressed', 'false');
      c.innerHTML = `<span class="n ${s.t}">${i + 1}</span>${s.label}`;
      c.addEventListener('click', () => pick(i));
      cueList.appendChild(c);
    });
  }

  function setPlace(k) {
    place = k; picked = -1;
    const P = PLACES[k];
    ['day', 'night'].forEach(t => {
      ph[t].src = `assets/img/street/${k}-${t}.jpg`; ph[t].alt = P.alt[t];
      sg[t].src = `assets/img/street/${k}-${t}-seg.png`;
    });
    placeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.loc === k)));
    buildSpots(); setP(p); note();
    if (mode === 'quiz') startQuiz();
  }

  function setMode(m) {
    mode = m; fig.dataset.mode = m;
    tabs.forEach(t => {
      const on = t.dataset.mode === m;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
    });
    textEl.textContent = MODES[m];
    note();
    if (m === 'quiz') startQuiz(); else cancelAnimationFrame(anim);
  }

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => setMode(t.dataset.mode));
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); setMode(n.dataset.mode); e.preventDefault();
    });
  });
  placeBtns.forEach(b => b.addEventListener('click', () => setPlace(b.dataset.loc)));
  // "Try the question yourself" links elsewhere on the page open the Your turn mode
  document.querySelectorAll('a[data-try]').forEach(a => a.addEventListener('click', () => setMode('quiz')));
  range.addEventListener('input', () => setP(+range.value));

  let dragging = false;
  const fromEvent = e => { const r = stage.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; };
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    cancelAnimationFrame(anim);
    dragging = true; stage.setPointerCapture(e.pointerId); stage.classList.add('dragging'); setP(fromEvent(e));
  });
  stage.addEventListener('pointermove', e => { if (dragging) setP(fromEvent(e)); });
  const stop = () => { dragging = false; stage.classList.remove('dragging'); };
  stage.addEventListener('pointerup', stop); stage.addEventListener('pointercancel', stop);

  // warm the cache for the other places once the page is idle
  const warm = () => Object.keys(PLACES).forEach(k => ['day', 'night'].forEach(t => { new Image().src = `assets/img/street/${k}-${t}.jpg`; }));
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(warm);

  setMode(mode); setPlace(place);
  fig.classList.add('ready');
}

function start() { document.querySelectorAll('figure.street').forEach(mount); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
