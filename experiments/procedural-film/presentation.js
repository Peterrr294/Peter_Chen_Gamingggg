// WEB-PRESENTATION: classroom mode of the Interactive Procedural Film (?presentation=1). It adds no generator and no data:
// chapters 01–02 drive the film's own live generation (Part I) through its existing controls; chapters 03–04 show real runtime
// screenshots of the verified twin-world runs (TWIN-04 to TWIN-07), each with its source, and open the live worlds.
import './presentation.css';
import { PART_ONE_END, STAGES, STAGE_START } from './stageManifest.js';

const $ = id => document.getElementById(id);
const SHOT = '../../docs/assets/screenshots/procedural-mini-world/';
const urls = import.meta.glob([
  '../../docs/assets/screenshots/procedural-mini-world/twin-04-presentation-*.png',
  '../../docs/assets/screenshots/procedural-mini-world/twin-05-zoning-*.png',
  '../../docs/assets/screenshots/procedural-mini-world/twin-06-overview-before.png',
  '../../docs/assets/screenshots/procedural-mini-world/twin-07-*.png',
  '../../docs/assets/screenshots/procedural-mini-world/scale-01-street-view-frontier-after.png',
], { eager: true, query: '?url', import: 'default' });
const img = name => urls[`${SHOT}${name}.png`];
const LIVE = {
  stable: { href: '../city-of-cities/index.html?world=twin', label: 'Stable Twin World', note: 'TWIN-04 · seed 6202 · verified' },
  zoning: { href: '../city-of-cities/index.html?world=twin&zoning=1', label: 'Zoning Experiment', note: 'TWIN-05' },
  frontier: { href: '../city-of-cities/index.html?world=twin&frontierGrowth=1', label: 'Frontier Growth Experiment', note: 'TWIN-06/07 · experimental' },
  combined: { href: '../city-of-cities/index.html?world=twin&frontierGrowth=1&zoning=1', label: 'Combined Experiment', note: 'frontier + zoning · experimental' },
};
const stageStart = id => STAGE_START[STAGES.findIndex(s => s.id === id)];

const CHAPTERS = [
  { num: '01', title: 'From Terrain to City', kind: 'film', city: 'manhattanGrid', from: 'terrain',
    line: 'A city-neutral landscape is generated first. Roads, blocks, parcels and buildings then follow from the land and from one set of urban rules.',
    source: 'Live generation in this browser · one 1,024 m region · Manhattan rules · the same generators as the world' },
  { num: '02', title: 'Urban Identities', kind: 'film', city: 'fezOrganicCore', from: 'roads',
    line: 'Two rule sets on one engine. Manhattan lays a grid of 20 m avenues and 12 m streets with towers up to 115 m; Fez grows 8 m streets and 4 m lanes with one- to three-storey courtyard houses.',
    source: 'Live generation · Fez rules · dimensions measured in the generated world (SCALE-01) · two of the six implemented rule sets are shown',
    inset: { name: 'twin-04-presentation-morphology-contrast', caption: 'Where they meet: Manhattan grid (west) beside Fez lanes (east) · seed 6202' } },
  { num: '03', title: 'A Connected World', kind: 'stills', live: ['stable'],
    line: 'Manhattan and Fez grow region by region from their own origins on one continuous terrain. Their road graphs are joined by a real connection: a 28 m bridge and one recorded join.',
    source: 'Saved real run · seed 6202 · 36 regions · growth step 34 · TWIN-04, verified 11 of 11 and presentation checks 6 of 6',
    slides: [
      ['twin-04-presentation-world-axo', 'Two cities on one terrain · Manhattan 22 regions, Fez 14 regions'],
      ['twin-04-presentation-morphology-contrast', 'The meeting edge · grid and organic fabrics side by side'],
      ['twin-04-presentation-roadgraph-debug', 'RoadGraph route from root to root · 6,495 m through one recorded join (magenta) and a 28 m bridge (cyan)'],
      ['twin-04-presentation-boundary-closeup', 'The joined edge · Fez region c_-2_0 meets Manhattan region c_-2_1'],
      ['twin-04-presentation-grow-before', 'Growth, step 34'],
      ['twin-04-presentation-grow-after', 'Growth, step 35 · one more Manhattan region, generated from its parent roads'],
    ] },
  { num: '04', title: 'Emerging Landscape', kind: 'stills', live: ['zoning', 'frontier', 'combined'], experimental: true,
    line: 'Land use follows slope, flood plains, road access and development. Frontier growth lets the city edge follow its own roads instead of square storage regions.',
    source: 'Zoning (TWIN-05, 14 of 14) and frontier growth (TWIN-06/07, 13 and 14 of 14) · experimental modes, not the stable world',
    slides: [
      ['twin-05-zoning-before', 'Before land use · every parcel built (stable world)'],
      ['twin-05-zoning-after', 'Procedural land use · low-density, productive and natural parcels where terrain and access call for them'],
      ['twin-05-zoning-debug-overview', 'Land-use map', true],
      ['twin-06-overview-before', 'Before frontier growth · buildings reach the region border along 30 % of the outer edge'],
      ['twin-07-world-after', 'Experimental frontier growth · the footprint follows the roads · 10 % edge contact · 40 growth steps'],
      ['twin-07-connection-after', 'Experimental · the cities still connect: 14,547 m, one late join at step 38 (seed 6202 only)'],
      ['twin-07-city-nature', 'City to nature at the frontier · grid fingers, open land and the river'],
      ['scale-01-street-view-frontier-after', 'At eye height · 1.7 m above a Manhattan avenue (1 world unit = 1 metre)'],
    ] },
];
const LEGEND = [['Urban', '#d1495b'], ['Low-density', '#edae49'], ['Productive', '#b5d66a'], ['Natural', '#1f7a4d']];

// ---------- DOM ----------
document.body.classList.add('presentation');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const root = el('div', 'pres'); root.id = 'pres';
root.innerHTML = `
  <div class="pres-stage" id="presStage" hidden><figure class="pres-slide" id="presSlideA"><img alt="" /></figure><figure class="pres-slide" id="presSlideB"><img alt="" /></figure>
    <div class="pres-legend" id="presLegend" hidden></div></div>
  <header class="pres-head">
    <p class="pres-eyebrow">Procedural Worldbuilding · 11 November 2026</p>
    <h1>A City of Cities</h1>
    <p class="pres-intro">A procedural world in which cities are not placed but grown: terrain first, then roads, blocks, parcels and buildings, each city by its own rules, until two urban identities meet in one landscape.</p>
  </header>
  <figure class="pres-inset" id="presInset" hidden><img alt="" /><figcaption></figcaption></figure>
  <section class="pres-card" aria-live="polite">
    <p class="pres-num" id="presNum"></p>
    <h2 id="presTitle"></h2>
    <p class="pres-line" id="presLine"></p>
    <p class="pres-caption" id="presCaption"></p>
    <p class="pres-source" id="presSource"></p>
    <div class="pres-live" id="presLive"></div>
  </section>
  <nav class="pres-bar" aria-label="Presentation">
    <ol class="pres-chapters" id="presChapters"></ol>
    <div class="pres-controls">
      <button id="presPlay" class="pres-primary" type="button">Play</button>
      <label class="pres-speed">Speed <span id="presRateSlot"></span></label>
      <button id="presExplore" type="button">Explore 3D World</button>
      <button id="presInspect" type="button">Inspect Algorithm</button>
      <button id="presFull" type="button" aria-label="Fullscreen">Fullscreen</button>
    </div>
  </nav>`;
document.body.append(root);
$('presRateSlot').append($('rate')); // the film's own speed control (its listeners move with it)
CHAPTERS.forEach((c, i) => { const li = el('li'); const b = el('button', null); b.type = 'button'; b.innerHTML = `<span>${c.num}</span>${c.title}${c.experimental ? '<em>experimental</em>' : ''}`; b.addEventListener('click', () => go(i)); li.append(b); $('presChapters').append(li); });
$('presLegend').append(...LEGEND.map(([name, color]) => { const s = el('span', null, name); s.style.setProperty('--c', color); return s; }));

// ---------- State ----------
const film = () => window.__film;
const rate = () => Number($('rate').value) || 1;
let current = -1; let slide = 0; let slidePlaying = true; let slideTimer = 0; let front = 'A'; let exploring = false;

function showSlide(k) {
  const c = CHAPTERS[current]; if (!c?.slides) return;
  slide = (k + c.slides.length) % c.slides.length; const [name, caption, legend] = c.slides[slide];
  const next = front === 'A' ? 'B' : 'A'; const fig = $(`presSlide${next}`); fig.querySelector('img').src = img(name); fig.querySelector('img').alt = caption;
  fig.classList.add('on'); $(`presSlide${front}`).classList.remove('on'); front = next;
  $('presCaption').textContent = `${slide + 1} / ${c.slides.length} · ${caption}`; $('presLegend').hidden = !legend;
  // Preload the next image so the crossfade never waits on the network.
  const after = c.slides[(slide + 1) % c.slides.length]; if (after) { const p = new Image(); p.src = img(after[0]); }
  slideTimer = performance.now();
}

function setLive(keys) {
  $('presLive').replaceChildren(...keys.map(k => { const a = el('a', 'pres-link'); a.href = LIVE[k].href; a.innerHTML = `${LIVE[k].label} <span>${LIVE[k].note}</span>`; return a; }));
}

function go(i) {
  current = Math.max(0, Math.min(CHAPTERS.length - 1, i)); const c = CHAPTERS[current];
  history.replaceState(null, '', `?presentation=1&chapter=${current + 1}`);
  [...$('presChapters').querySelectorAll('button')].forEach((b, k) => b.setAttribute('aria-current', String(k === current)));
  $('presNum').textContent = `Chapter ${c.num}${c.experimental ? ' · experimental' : ''}`; $('presTitle').textContent = c.title; $('presLine').textContent = c.line; $('presSource').textContent = c.source;
  document.body.dataset.presKind = c.kind; $('presStage').hidden = c.kind !== 'stills';
  $('presInset').hidden = !c.inset; if (c.inset) { $('presInset').querySelector('img').src = img(c.inset.name); $('presInset').querySelector('figcaption').textContent = c.inset.caption; }
  setLive(c.live ?? (current === 0 ? [] : ['stable']));
  $('presExplore').textContent = c.kind === 'stills' ? 'Open Live World' : 'Explore 3D World';
  if (exploring) toggleExplore(false);
  if (c.kind === 'stills') { if (film()?.playing) $('play').click(); slidePlaying = true; showSlide(0); $('presCaption').hidden = false; }
  else { $('presCaption').hidden = true; startFilm(c); }
  syncPlay();
}

// Film chapters: the film's own city select and timeline; generation runs in its worker. Part II (archival) is not entered.
let pending = null;
function startFilm(c) {
  pending = c;
  if (film()?.city !== c.city) { $('city').value = c.city; $('city').dispatchEvent(new Event('change')); }
}
function tick() {
  const f = film(); const c = CHAPTERS[current];
  if (f && c?.kind === 'film') {
    if (pending && f.ready && f.city === pending.city) { f.seek(stageStart(pending.from)); if (!f.playing) $('play').click(); pending = null; }
    if (f.playing && f.t >= PART_ONE_END - 0.05) { $('play').click(); f.seek(PART_ONE_END - 0.01); } // stop at the finished city: Part II is archival
  }
  if (c?.kind === 'stills' && slidePlaying && performance.now() - slideTimer > 6500 / rate()) showSlide(slide + 1);
  syncPlay(); requestAnimationFrame(tick);
}
function syncPlay() { const c = CHAPTERS[current]; const playing = c?.kind === 'stills' ? slidePlaying : Boolean(film()?.playing); $('presPlay').textContent = playing ? 'Pause' : 'Play'; }
function togglePlay() {
  const c = CHAPTERS[current];
  if (c.kind === 'stills') { slidePlaying = !slidePlaying; slideTimer = performance.now(); }
  else { const f = film(); if (!f?.ready) return; if (!f.playing && f.t >= PART_ONE_END - 0.05) f.seek(stageStart(c.from)); $('play').click(); }
  syncPlay();
}
function toggleExplore(on = !exploring) {
  const c = CHAPTERS[current];
  if (c.kind === 'stills') { location.href = LIVE[c.live[0]].href; return; }
  exploring = on; document.body.classList.toggle('pres-exploring', on);
  (on ? $('viewExplore') : $('viewTour')).click(); $('presExplore').textContent = on ? 'Back to the Film' : 'Explore 3D World';
}
function inspect() {
  if (CHAPTERS[current].kind === 'stills') go(0);
  (film()?.mode === 'inspect' ? $('modeWatch') : $('modeInspect')).click();
}
async function fullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* not allowed here: the page still works */ } }
document.addEventListener('fullscreenchange', () => { $('presFull').textContent = document.fullscreenElement ? 'Exit Fullscreen' : 'Fullscreen'; });

$('presPlay').addEventListener('click', togglePlay);
$('presExplore').addEventListener('click', () => toggleExplore());
$('presInspect').addEventListener('click', inspect);
$('presFull').addEventListener('click', fullscreen);
document.addEventListener('keydown', event => {
  if (event.target.closest('select, input, textarea')) return;
  if (event.key === ' ') { event.preventDefault(); togglePlay(); }
  else if (event.key === 'ArrowRight' || event.key === 'PageDown') { if (CHAPTERS[current].kind === 'stills' && slide < CHAPTERS[current].slides.length - 1) showSlide(slide + 1); else go(current + 1); }
  else if (event.key === 'ArrowLeft' || event.key === 'PageUp') { if (CHAPTERS[current].kind === 'stills' && slide > 0) showSlide(slide - 1); else go(current - 1); }
  else if (event.key === 'f' || event.key === 'F') fullscreen();
  else if (/^[1-4]$/.test(event.key)) go(Number(event.key) - 1);
});

const startAt = Math.max(1, Math.min(CHAPTERS.length, Number(new URLSearchParams(location.search).get('chapter')) || 1)) - 1;
go(startAt); requestAnimationFrame(tick);
window.__presentation = { get chapter() { return current + 1; }, get slide() { return slide; }, get slides() { return CHAPTERS[current].slides?.length ?? 0; }, get playing() { return CHAPTERS[current].kind === 'stills' ? slidePlaying : Boolean(film()?.playing); }, get exploring() { return exploring; }, imageOf: name => img(name) };
