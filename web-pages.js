import { GROWTH_DNA } from './experiments/city-of-cities/growthDNA.js';
// 1080p web edition of the 3:30 Final Review master (the >100 MB masters stay local and git-ignored).
import FINAL_FILM from './docs/assets/videos/A_CITY_OF_CITIES_FINAL_REVIEW_WEB.mp4?url';

// WEB-01 site pages around the film: The Process, Urban Identities, Research. Every number is copied from a verifier's evidence or the
// compass log; every image is a real capture. Status words follow the compass: Verified is a data check, and no task is Accepted yet.
const shot = name => `./docs/assets/screenshots/procedural-mini-world/${name}.png`;
const record = file => `#files?file=./docs/procedural-mini-world/${file}`;
const GITHUB = 'https://github.com/Peterrr294/Peter_Chen_Gamingggg';

const STATUS_NOTE = {
  Implemented: 'The code exists and runs. Its results may not have been checked.',
  Verified: 'Its automated verifier passes. This checks the data, not the spatial design.',
  Prototype: 'Runs as a minimum experiment, on limited cases. Not in the main generation.',
  Historical: 'An earlier direction. Kept runnable and on record, no longer the research mainline.',
  'Controlled Experiment': 'A research case under conditions set by hand. It says nothing about what the grown world does by itself.',
  Planned: 'Not implemented.',
};

export const PROCESS = [
  { title: 'Terrain', line: 'A city-neutral height field, water and slope.', image: 'web01-film-terrain-after', status: 'Verified', link: '#tour?stage=1', action: 'Watch in the film' },
  { title: 'Terrain Analysis', line: 'The site is read before any city exists.', image: 'web01-film-analysis-after', status: 'Verified', link: '#tour?stage=2', action: 'Watch in the film' },
  { title: 'Road Network', line: 'City DNA decides how streets grow on this site.', image: 'web01-film-roads-after', status: 'Verified', link: '#tour?stage=3', action: 'Watch in the film' },
  { title: 'Urban Blocks', line: 'Land enclosed by the finished roads.', image: 'web01-film-blocks-after', status: 'Verified', link: '#tour?stage=4', action: 'Watch in the film' },
  { title: 'Parcels', line: 'Blocks divide into lots that front a road.', image: 'web01-film-parcels-after', status: 'Verified', link: '#tour?stage=5', action: 'Watch in the film' },
  { title: 'Buildings', line: 'Volumes extrude from real footprints.', image: 'web01-film-buildings-after', status: 'Verified', link: '#tour?stage=6', action: 'Watch in the film' },
  { title: 'Six Urban Origins', line: 'Six cities placed by terrain suitability in one recorded world.', image: 'web01-film-origins-after', status: 'Verified', link: '#tour?stage=7', action: 'Watch in the film' },
  { title: 'Procedural Urban Growth', line: 'Thirty recorded growth steps, world seed 6201.', image: 'web01-film-growth-after', status: 'Prototype', link: '#tour?stage=8', action: 'Watch in the film' },
  { title: 'Urban Encounter', line: 'A controlled experiment: Chicago and Fez, placed by hand. Natural encounters are planned.', image: 'web01-film-encounter-after', status: 'Controlled Experiment', link: '#tour?stage=9', action: 'Watch in the film' },
];

// Values: experiments/seed-terrain/evidence/city-dna-comparison.json (`suitable` terrain of each DNA, 06.1 run). scripts/verify-procedural-film.mjs checks them.
export const CITIES = [
  { id: 'veniceWaterNetwork', name: 'Venice', dna: 'Water network and islands', site: 'Coast, seed 1101', fit: 0.23, roadKm: 5.21, deadEnds: 25, parcels: 535, frontage: 8.5, buildings: 438, height: 10.3, note: 'Weak terrain fit: no lagoon landform exists yet. This site holds 1 canal, not a water network.' },
  { id: 'manhattanGrid', name: 'Manhattan', dna: 'Orthogonal grid with avenues and cross streets', site: 'Plain, seed 1101', fit: 0.8, roadKm: 18.43, deadEnds: 0, parcels: 1836, frontage: 16.6, buildings: 1679, height: 60.2, note: 'Spatial study exists. Measured values are still planned.' },
  { id: 'fezOrganicCore', name: 'Fez', dna: 'Organic historic core', site: 'Coast, seed 1101', fit: 0.43, roadKm: 6.12, deadEnds: 38, parcels: 717, frontage: 9.4, buildings: 589, height: 5.6, note: 'Prototype city of the research base. Thresholds are assumptions.' },
  { id: 'amsterdamCanalRing', name: 'Amsterdam', dna: 'Canal-street rules, after the canal ring', site: 'Coast, seed 1101', fit: 0.31, roadKm: 5.68, deadEnds: 35, parcels: 564, frontage: 6.3, buildings: 513, height: 11.7, note: 'No research row. This site holds 1 canal and no ring forms. Never wins auto-match; 2 of 5 grown-world chunks hold no buildings.' },
  { id: 'lisbonHillCore', name: 'Lisbon', dna: 'Hills and valley axis', site: 'Coast, seed 2202', fit: 0.47, roadKm: 7.87, deadEnds: 35, parcels: 854, frontage: 7.4, buildings: 723, height: 11.6, note: 'No research row. Thresholds are assumptions.' },
  { id: 'chicagoGrid', name: 'Chicago', dna: 'Survey grid with river cut', site: 'Plain, seed 1101', fit: 0.62, roadKm: 15.36, deadEnds: 0, parcels: 2260, frontage: 6.8, buildings: 2013, height: 40.1, note: 'No research row. Road-first growth is refused on world seed 6201 (G02b).' },
];

export const RESEARCH = [
  { method: 'Landform rules over seeded noise, then derived slope and masks. Analysis reads the fields only.', title: 'Terrain-first', tasks: '02.2–02.5', status: 'Verified', question: 'Can a site be generated and read before any city exists?', output: 'A 1024 m chunk with four landform algorithms, and height, water, slope and buildability fields.', image: 'web01-film-analysis-after', parameters: 'Seed, landform, variation, transition width 32–256 m.', measured: '12 of 12 landform and seed pairs reproducible.', limits: 'Thresholds are design assumptions.', links: [['Record', record('03-generative-system/terrain-and-water.md')], ['Open', '#seedTerrain']] },
  { method: 'Weighted terrain conditions per DNA; score = fit × evidence coverage.', title: 'City DNA', tasks: '02.6, 06.1', status: 'Verified', question: 'Can cities be chosen to fit a site, and differ only by their rules?', output: 'Six DNAs ranked by terrain fit, with a manual override.', image: '06-1-six-cities-shared-terrain', parameters: 'Street spacing, lot size, floors, match weights.', measured: '72 of 72 runs valid. The original three DNAs stayed bit-identical.', limits: 'Every number is an assumption. Chicago and Amsterdam never win auto-match. Terrain fit is not identity.', links: [['Record', record('03-generative-system/city-dna-matching.md')]] },
  { method: 'Network strategy, availability field for blocks, frontage subdivision, per-parcel extrusion.', title: 'Independent City Generator', tasks: '03.1–05.1b', status: 'Verified', question: 'Does one chain turn a site and a DNA into streets, blocks, parcels and buildings?', output: 'The full single-chunk chain, watched in the film on this site.', image: '05-1-buildings-overall', parameters: 'City DNA rule tables, seed.', measured: '22 verifiers passed on 2026-10-19. Six film cities equal their 06.1 signatures.', limits: 'Heights are not measured. One tunnel defect is isolated, not fixed (mountain 7922, Chicago).', links: [['Record', record('03-generative-system/system-architecture.md')], ['Watch', '#tour']] },
  { method: 'Fixed layout of nine chunks with layered rebuilds.', title: 'World Grid', tasks: '06.2', status: 'Historical', question: 'Can nine preset chunks share one world?', output: 'A 3 × 3 world with one City ID per slot and layered rebuilds.', image: '06-2-world-grid-overall', parameters: 'World seed, City ID per slot.', measured: '12 of 12 shared edges stepped at first (5.2–296 m). One City ID change rebuilds one chunk.', limits: 'World size and city borders are fixed before any rule runs. This led to the growth research.', links: [['Record', record('03-generative-system/world-grid-and-seam.md')], ['Open', '#miniWorld']] },
  { method: 'Correction inside a transition band; edges classified by geometry, landform, water and transport.', title: 'Terrain Seam', tasks: '06.3a–06.3c', status: 'Historical', question: 'Can shared edges join without hiding what cannot join?', output: 'Band-only terrain correction, a road seam, and four separate statuses for every edge.', image: '06-3c-seam-classes-overall', parameters: 'Transition width 128 m, maximum slope 35°.', measured: 'World 6201: 4 of 12 edges joined in 06.3a; 7 of 12 resolved and 4 of 4 corners shared in 06.3a-R.', limits: 'Mountain edges stay reported escarpment candidates. Not applied to grown chunks.', links: [['Record', record('03-generative-system/world-grid-and-seam.md')]] },
  { method: 'Network switch per edge; parcel and building rules blended by an influence field.', title: 'City Invasion & Fusion', tasks: '07.1, 07.1a', status: 'Historical', question: 'Can one city\'s rules invade a neighbour and form a mixed boundary?', output: 'One source, one target, blended by an influence weight.', image: '07-1a-original-vs-fused-compare', parameters: 'Strength, radius, id mode.', measured: 'Unexplained changes at weight 0: 46 parcels with legacy ids, 0 with spatial ids (seed 6201).', limits: 'One boundary only. Not on the public site yet.', links: [['Record', record('03-generative-system/city-influence.md')]] },
  { method: 'Suitability-based placement, then a seeded bid among cities and a weighted choice of cell.', title: 'Multi-Origin Growth', tasks: 'G01, G02', status: 'Verified', question: 'Can six cities grow into a world whose size and borders are outcomes?', output: 'Six origins and one chunk per step, reproducible with save and load.', image: 'g02-growth-seed-compare', parameters: '4 placement and 5 growth parameters, all design hypotheses.', measured: 'Seeds 6201, 6202, 6203: 30 steps, 36 chunks, equal in Node and the browser.', limits: 'City size is nearly fixed by the scheduler. Some Amsterdam chunks are empty. No continuous seams.', links: [['G01', record('A-City-of-Cities/G01-Multi-Origin-Initialization.md')], ['G02', record('A-City-of-Cities/G02-Procedural-Urban-Growth.md')], ['Open', '#world']] },
  { method: 'A read-only analysis of the growth record, recomputed after each step.', title: 'Urban Territory', tasks: 'G03a', status: 'Verified', question: 'Can growth be read as organised space without changing it?', output: 'Territories, non-urban land, boundary classes and a relationship graph.', image: 'g03a-territory-step30', parameters: 'Constraint rules (slope, buildable share, water share).', measured: 'At step 30: 1, 4 and 0 shared edges on the three seeds. Built footprint 14–19 % of coverage.', limits: 'Cities rarely meet. Only the steep-terrain rule fires. Barrier evidence is a straight line, not a route.', links: [['Record', record('A-City-of-Cities/G03a-Urban-Territory.md')]] },
  { method: 'New chunks inherit the grid anchor and height centre of their parent; roads join at ports.', title: 'Morphological Continuity', tasks: 'G02b', status: 'Prototype', question: 'Does a grown chunk continue its city\'s structure, or only carry its City ID?', output: 'Road-first growth for Manhattan and Fez on seed 6201.', image: 'g02b-manhattan-three-chunks', parameters: 'Inherited grid axis and phases, inherited height centre.', measured: 'Manhattan: 17 of 17 parent roads joined at 0 m position error, height steps up to 2.41 m. Regenerating the same cells independently aligned 0 of 18. Chicago refused, with measured reasons.', limits: 'Not used by the multi-city scheduler. Water cities not implemented. One Manhattan road end stays unjoined.', links: [['Record', record('A-City-of-Cities/G02b-Morphological-Growth.md')]] },
  { method: 'Both boundaries are read; the edge resolves by connection, a plan, or separation.', title: 'Urban Encounter', tasks: 'G03b', status: 'Controlled Experiment', question: 'When two cities meet, can the edge resolve by connection, separation or a plan?', output: 'A Chicago × Fez experiment on a hand-placed test fixture, in three scenarios.', image: 'g03b-before-after-compare', parameters: 'Fixture positions on seed 6201, join tolerance.', measured: '2 cross-city joins at 0.3 m. The connector plan of 39.7 m is pending, not generated.', limits: 'The fixture is placed by hand, not by growth. All thresholds are hypotheses.', links: [['Record', record('A-City-of-Cities/G03b-Urban-Encounter.md')]] },
];

const element = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const link = (href, text, className) => { const a = element('a', className, text); a.href = href; if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; } return a; };
const statusTag = status => { const tag = element('span', `tag tag-${status.toLowerCase().replace(/ /g, '-')}`, status); tag.title = STATUS_NOTE[status] ?? ''; return tag; };
const heading = (title, lead) => { const head = element('header', 'page-head'); head.append(element('h1', '', title), element('p', 'lead', lead)); return head; };

const nextLink = (href, text) => { const p = element('p', 'next-link'); p.append(link(href, text, 'more')); return p; };

export function finalReviewLinks({ summaries = true } = {}) {
  const nav = element('nav', summaries ? 'review-links detailed' : 'review-links');
  nav.setAttribute('aria-label', 'Final review reading order');
  const list = element('ol');
  const entries = [
    ['Learning Journey', record('LEARNING-JOURNEY.md'), 'Where the project started, what it learned, what went wrong and where it ended up, with linked evidence.'],
    ['Procedural Algorithms & Parameters', record('REBOOT-01-TECHNICAL-ARCHITECTURE.md'), 'Generator stages from terrain to flora, their key spatial parameters and the reproducible output variants.'],
    ['Debug Layers', record('DEBUG-LAYERS.md'), 'Shader views and zoning, agent, weather and growth traces used to inspect the simulation, with runtime captures.'],
    ['Non-Procedural & AI Disclosures', '#files?file=./ATTRIBUTIONS.md', 'Downloaded models, AI-generated card covers, AI coding assistance and narration, outside the graded procedural output.'],
    ['Final Review Film Companion', record('FINAL-REVIEW-COMPANION.md'), 'The 3:30 film chapter by chapter, matched to timecodes, captures and methods.'],
  ];
  for (const [label, href, summary] of entries) {
    const item = element('li');
    const anchor = link(href, label);
    if (summaries) item.append(anchor, element('span', '', summary));
    else { anchor.title = summary; item.append(anchor); }
    list.append(item);
  }
  nav.append(list);
  return nav;
}

export function showFilm(content, images) {
  const page = element('section', 'web-page film-page');
  page.append(heading('A City of Cities — Final Review', 'Is growth the same as evolution? The 3:30 film follows the project from early terrain experiments to live development in REBOOT-01.'));
  const video = element('video', 'film-player');
  video.src = FINAL_FILM;
  video.controls = true;
  video.preload = 'metadata';
  video.playsInline = true;
  const poster = images['./docs/assets/screenshots/procedural-mini-world/final-review-film-poster.jpg'];
  if (poster) video.poster = poster;
  video.setAttribute('aria-label', 'A City of Cities, Final Review film, 3 minutes 30 seconds');
  const chapters = element('ol', 'film-chapters');
  [[0, '00:00', 'Part 01 · Genesis'], [30, '00:30', 'Part 02 · Evolution Through Experimentation'], [150, '02:30', 'Part 03 · A World in Motion']].forEach(([time, stamp, label]) => {
    const item = element('li');
    const jump = element('button', 'film-chapter', `${stamp}  ${label}`);
    jump.type = 'button';
    jump.addEventListener('click', () => { video.currentTime = time; video.play().catch(() => {}); });
    item.append(jump);
    chapters.append(item);
  });
  const more = element('p', 'links page-note');
  more.append(link('#play', 'Play the world (REBOOT-01) →', 'more'), link(GITHUB, 'Public GitHub repository', 'more'), link(FINAL_FILM, 'Download film (MP4)', 'more'));
  page.append(video, chapters, more, finalReviewLinks());
  content.append(page);
  return () => { video.pause(); video.removeAttribute('src'); video.load(); };
}

export function showProcess(content, images) {
  const page = element('section', 'web-page');
  page.append(heading('The Process', 'Part I generates one city live on this page. Part II replays a recorded world and one controlled case study. They are separate runs, with different terrain.'));
  const grid = element('ol', 'process-grid');
  PROCESS.forEach((stage, index) => {
    const item = element('li', 'process-item');
    const picture = element('a', 'figure-link');
    picture.href = stage.link;
    const image = element('img');
    image.src = images[shot(stage.image)];
    image.alt = `${stage.title}: real capture from the running generator`;
    image.loading = 'lazy';
    picture.append(image);
    const title = element('h2', '', `${index + 1}  ${stage.title} `);
    title.append(statusTag(stage.status));
    item.append(picture, title, element('p', '', stage.line), link(stage.link, stage.action, 'more'));
    grid.append(item);
  });
  page.append(grid, nextLink('#cities', 'Next: six urban identities →'));
  content.append(page);
}

export function showCities(content, images) {
  const page = element('section', 'web-page');
  page.append(heading('Urban Identities', 'Six rule sets, shown at one scale and one camera angle on the terrain each fits best. The same generator runs in every case; only the rules and the site differ.'));
  const grid = element('div', 'city-grid');
  for (const city of CITIES) {
    const card = element('article', 'city-card');
    const picture = element('a', 'figure-link');
    picture.href = `#tour?city=${city.id}&t=51.99&cam=axon`;
    const image = element('img');
    image.src = images[shot(`web01-city-${city.id}-after`)];
    image.alt = `${city.name}: generated chunk, axonometric view`;
    image.loading = 'lazy';
    picture.append(image);
    const facts = element('dl', 'facts');
    for (const [term, value] of [
      ['Streets', `${city.roadKm.toFixed(1)} km · ${city.deadEnds} % dead ends`],
      ['Parcels', `${city.parcels.toLocaleString('en-US')} · ${city.frontage.toFixed(1)} m frontage`],
      ['Buildings', `${city.buildings.toLocaleString('en-US')} · ${city.height.toFixed(1)} m mean height`],
      ['Terrain fit', `${city.fit.toFixed(2)} on ${city.site}`],
    ]) facts.append(element('dt', '', term), element('dd', '', value));
    const growth = element('p', 'hypothesis');
    growth.append(element('strong', '', 'Growth behaviour, hypothesis: '), `${GROWTH_DNA[city.id].hypothesis}.`);
    card.append(picture, element('h2', '', city.name), element('p', 'dna', city.dna), facts, growth, element('p', 'note', city.note), link(picture.href, 'Watch this city generate', 'more'));
    grid.append(card);
  }
  page.append(grid);
  page.append(element('p', 'note page-note', 'Measured from the 06.1 verifier. Heights and spacing are uncalibrated design assumptions, and growth behaviours are hypotheses in the growth rules. Whether a chunk reads as its city is an open review question.'), nextLink('#tour?stage=8', 'Next: watch them grow →'), nextLink('#research', 'Or read the research and evidence →'));
  content.append(page);
}

export function showResearch(content, images) {
  const page = element('section', 'web-page');
  page.append(heading('Research', 'A City of Cities asks how distinct urban identities can emerge and develop on one shared spatial plan.'), finalReviewLinks());
  const capstone = element('article', 'research-item');
  const overview = element('div');
  overview.append(
    element('h2', '', 'REBOOT-01 · Shared spatial plan'),
    element('p', '', 'A seeded island, a shared 40 m warped lattice and twelve City DNAs produce streets, canals and local building forms. Influence decays with distance from each origin. Development commits individual blocks and preserves the existing network around them.'),
    element('p', '', 'On seed 6202, place Manhattan and Venice within overlapping influence and use DNA Blend to trace their transition. Then compare the streets and frontage parcels in City View. Archipelago saves each island’s seed and development history for replay.'),
    nextLink('#play', 'Open the interactive capstone →'),
  );
  const world = element('img');
  world.src = images['./docs/assets/screenshots/procedural-mini-world/reboot-01-research-web.webp'];
  world.alt = 'Manhattan’s grid and Venetian canals in a shared generated island';
  world.width = 768;
  world.height = 432;
  capstone.append(overview, world);
  page.append(capstone);
  const archive = element('details', 'research-archive');
  archive.append(element('summary', '', 'Earlier experiments · Terrain Seam through G03b'));
  const legend = element('ul', 'legend');
  for (const [status, note] of Object.entries(STATUS_NOTE)) {
    const item = element('li');
    item.append(statusTag(status), ` ${note}`);
    legend.append(item);
  }
  const accepted = element('li');
  accepted.append(element('span', 'tag tag-accepted', 'Accepted'), ' A recorded human review decision. No task has one yet.');
  legend.append(accepted);
  archive.append(legend);
  for (const item of RESEARCH) {
    const row = element('article', 'research-item');
    const text = element('div');
    const title = element('h2', '', `${item.title} `);
    title.append(statusTag(item.status));
    text.append(title, element('p', 'tasks', `Tasks ${item.tasks}`), element('p', 'question', item.question));
    const facts = element('dl', 'facts');
    for (const [term, value] of [['Output', item.output], ['Method', item.method], ['Parameters', item.parameters], ['Measured', item.measured], ['Limits', item.limits]]) facts.append(element('dt', '', term), element('dd', '', value));
    const links = element('p', 'links');
    item.links.forEach(([label, href]) => links.append(link(href, label, 'more')));
    text.append(facts, links);
    const image = element('img');
    image.src = images[shot(item.image)];
    image.alt = `${item.title}: real capture`;
    image.loading = 'lazy';
    row.append(text, image);
    archive.append(row);
  }
  page.append(archive);
  const more = element('p', 'links page-note');
  more.append(link(record('README.md'), 'Knowledge base', 'more'), link(record('FINAL-EXPERIMENT-LOG.md'), 'Compass and full log', 'more'), link(record('PROJECT-FEEDBACK.md'), 'AI feedback', 'more'), link(GITHUB, 'GitHub', 'more'));
  page.append(more);
  content.append(page);
}

// Landing page: what the final game is, and one clear way into it. Every image is a real REBOOT-01 runtime capture.
const PLAY_STEPS = [
  ['Choose a seed, drag a city card', 'Pick a World Seed, then drag one of twelve City DNA cards onto the 18 × 18 island grid. A ghost preview shows where it will stand.', 'reboot-01-t2-gouache-cards-and-world'],
  ['Double-click to found, then grow', 'Double-click the preview to found the city. Click warm frontier blocks, use Grow Wave, or let Auto-Grow spread it across terrain, slopes and water.', 'reboot-01-gameloop-after'],
  ['Inspect and explore', 'Switch shaders (Painterly, DNA Blend, Zones, Debug Flow) to read the rules, then move from World to City to Explore and walk the streets.', 'reboot-01-explore-hero-trees-after'],
];
const DNA_NAMES = ['Manhattan', 'Chicago', 'Barcelona', 'Paris', 'Venice', 'Amsterdam', 'Santorini', 'Lisbon', 'Kyoto', 'Tokyo', 'Fez', 'Singapore'];

export function showHome(content, images) {
  const page = element('section', 'web-page home-page');
  const hero = element('div', 'home-hero');
  const intro = element('div', 'home-intro');
  intro.append(
    element('p', 'eyebrow', 'Final project · REBOOT-01 · plays in the browser'),
    element('h1', '', 'A City of Cities'),
    element('p', 'lead', 'A procedural world-building sandbox. Seed an island, plant up to twelve urban DNAs and watch their rules grow, meet and blend on one shared 40 m street-and-canal lattice — then explore the result from World to City to Street scale.'),
  );
  const actions = element('p', 'home-actions');
  actions.append(link('#play', 'Start Playing (REBOOT-01) →', 'button-primary'), link('#film', 'Watch the 3:30 Final Film', 'button-secondary'));
  const dna = element('p', 'home-dna');
  dna.append(element('strong', '', 'Twelve City DNAs: '), DNA_NAMES.join(' · '));
  intro.append(actions, dna);
  const preview = link('#play', '', 'home-preview figure-link');
  preview.setAttribute('aria-label', 'Start playing REBOOT-01');
  const image = element('img');
  image.src = images[shot('reboot-01-m2-12cities-simultaneous')];
  image.alt = 'REBOOT-01 World View: twelve cities founded on one island of seed 6202, with a river and coast';
  image.width = 1600;
  image.height = 1000;
  preview.append(image, element('span', 'caption', 'Live runtime capture · seed 6202 · all twelve DNAs founded'));
  hero.append(intro, preview);
  const guide = element('section', 'home-guide');
  guide.setAttribute('aria-labelledby', 'howToPlay');
  const guideTitle = element('h2', 'section-title', 'How to play in three steps');
  guideTitle.id = 'howToPlay';
  const steps = element('ol', 'home-steps');
  PLAY_STEPS.forEach(([title, text, file], index) => {
    const item = element('li', 'home-step');
    const picture = element('img');
    picture.src = images[shot(file)];
    picture.alt = `Step ${index + 1}: ${title}`;
    picture.loading = 'lazy';
    item.append(picture, element('span', 'step-number', String(index + 1).padStart(2, '0')), element('h3', '', title), element('p', '', text));
    steps.append(item);
  });
  const keys = element('p', 'note', 'Keys inside the game: 1 World · 2 City · 3 Explore · Z Zones · P Debug Flow · WASD walk in Explore · Esc back to City View. Best on a desktop browser.');
  guide.append(guideTitle, steps, keys, nextLink('#play', 'Start Playing (REBOOT-01) →'));
  const more = element('p', 'links page-note');
  more.append(link('#archive', 'Documentation and archive', 'more'), link(GITHUB, 'Public GitHub repository', 'more'));
  page.append(hero, guide, more);
  content.append(page);
}

// One place for everything that is not the game or the film: the final review reading order first, earlier course work second.
const EARLIER = [
  ['#research', 'Research', 'Research question, the REBOOT-01 capstone and the earlier experiments Terrain Seam to G03b, with methods and status.'],
  ['#process', 'The Process', 'One chunk from terrain to buildings: nine stages, each with a real capture.'],
  ['#cities', 'Urban Identities', 'Six earlier City DNAs on the terrain each fits best, with measured values.'],
  ['#tour', 'Procedural Film (WEB-01)', 'The earlier interactive film: one live chunk, then a recorded six-city world.'],
  ['#world', 'Six Origins and Growth', 'The G-Series multi-origin growth prototype.'],
  ['./exhibition/index.html', 'Exhibition', 'The exhibition edition of the project.'],
  ['./experiments/procedural-film/index.html?presentation=1', 'Presentation', 'The WEB-01 film in presentation mode.'],
  ['#files', 'Files & Notes', 'Every Markdown note and source file of the repository, rendered.'],
];

export function showArchive(content, sections) {
  const page = element('section', 'web-page');
  page.append(heading('Archive & Docs', 'Read the final review documents in order, then browse the earlier course experiments that led to REBOOT-01.'));
  page.append(element('h2', 'section-title', 'Final review · reading order'), finalReviewLinks());
  const records = element('p', 'links');
  records.append(link(record('EXPERIMENT-INDEX.md'), 'Experiment Index', 'more'), link(record('FINAL-EXPERIMENT-LOG.md'), 'Historical Log', 'more'), link(record('midterm-review/00-midterm-review.md'), 'Midterm Review', 'more'));
  page.append(records);
  const earlier = element('section', 'archive-earlier');
  earlier.append(element('h2', 'section-title', 'Earlier course experiments'));
  const research = element('div', 'archive-grid');
  for (const [href, title, text] of EARLIER) {
    const card = link(href, '', 'archive-card');
    card.append(element('h3', '', title), element('p', '', text));
    research.append(card);
  }
  const labs = element('div', 'archive-grid');
  for (const [key, section] of Object.entries(sections)) {
    if (section.main || section.parent || key === 'files') continue;
    const card = link(`#${key}`, '', 'archive-card');
    card.append(element('h3', '', section.title.split(' / ')[0]), element('p', '', section.description));
    labs.append(card);
  }
  earlier.append(research, element('h3', 'subsection-title', 'Course labs and first experiments'), labs);
  page.append(earlier);
  const more = element('p', 'links page-note');
  more.append(link(GITHUB, 'GitHub repository', 'more'));
  page.append(more);
  content.append(page);
}
