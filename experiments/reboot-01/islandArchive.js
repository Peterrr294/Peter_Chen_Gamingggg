// Island Archive & Archipelago World Atlas for REBOOT-01.
// Stores completed/partial islands with minimap thumbnails & deterministic event logs,
// and renders a zoomed-out nautical archipelago sea chart to revisit any island: an archipelago summary (islands, DNA
// diversity out of the 12 registry cities, total score, blocks and trees) above island cards linked by dashed sea routes.
import { CITY_REGISTRY } from './core/cityRegistry.js';

const ARCHIVE_KEY = 'reboot-01-island-archive-v1';

export function loadArchive() {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveArchive(list) {
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list.slice(0, 24))); } catch {}
}

export function archiveCurrentIsland({ seed, events, version, score, origins, blocks, trees, minimapCanvas }) {
  const list = loadArchive();
  let thumb = '';
  try { thumb = minimapCanvas?.toDataURL('image/png') ?? ''; } catch {}
  const entry = {
    id: `isl-${Date.now().toString(36)}`,
    index: list.length + 1,
    seed,
    events: events ?? [],
    version,
    score: score?.score ?? 0,
    rank: score?.rank ?? 'Surveyor',
    cities: origins.map(o => o.dna),
    blocks: blocks.length,
    trees: trees.length,
    thumb,
    archivedAt: new Date().toISOString(),
  };
  const next = [entry, ...list];
  saveArchive(next);
  return { entry, list: next };
}

// Archipelago totals over the archived islands plus the current island (when it has founded cities).
export function archipelagoSummary(archive, current) {
  const items = [...(current ? [current] : []), ...archive];
  const dnas = [...new Set(items.flatMap(it => it.cities ?? []))].filter(d => CITY_REGISTRY[d]);
  const sum = k => items.reduce((a, it) => a + (Number(it[k]) || 0), 0);
  return { islands: items.length, archived: archive.length, dnas, total: Object.keys(CITY_REGISTRY).length, score: sum('score'), blocks: sum('blocks'), trees: sum('trees') };
}

const cityName = d => CITY_REGISTRY[d]?.name ?? d;
const cityColor = d => CITY_REGISTRY[d]?.cardColor ?? '#6b7280';
const fmt = n => Number(n || 0).toLocaleString('en-US');

export function renderAtlasGrid(host, archive, current, onLoadIsland) {
  if (!host) return;
  host._routes?.disconnect(); host._routes = null;
  // chronological voyage: Island #1 first, the current (unarchived) island last
  const items = [...archive].sort((a, b) => a.index - b.index);
  if (current) items.push({ ...current, isCurrent: true, id: 'current', index: archive.length + 1 });

  if (!items.length) {
    host.innerHTML = '<div class="atlas-empty">No islands charted yet. Found cities on this island, then use <b>Archive Island &amp; Next</b> to chart it in the Archipelago World Atlas.</div>';
    return;
  }

  const sum = archipelagoSummary(archive, current);
  const have = new Set(sum.dnas);
  const firstOn = new Map(); // which island first brought each DNA into the archipelago
  for (const it of items) for (const c of it.cities ?? []) if (!firstOn.has(c)) firstOn.set(c, it.id);
  const badges = Object.keys(CITY_REGISTRY).map(d => `<span class="dna-badge${have.has(d) ? ' on' : ''}" style="--dc:${cityColor(d)}" title="${cityName(d)}${have.has(d) ? ' · represented' : ' · not yet charted'}">${cityName(d)}</span>`).join('');

  const cards = items.map(it => {
    const cityTags = it.cities?.length
      ? it.cities.map(c => `<span class="atlas-city${firstOn.get(c) === it.id ? ' first' : ''}" style="--dc:${cityColor(c)}" title="${firstOn.get(c) === it.id ? 'First island to chart this DNA' : 'DNA also charted on an earlier island'}">${cityName(c)}</span>`).join('')
      : '<span class="atlas-city empty">Uncharted</span>';
    const fresh = (it.cities ?? []).filter(c => firstOn.get(c) === it.id).length;
    return `<article class="atlas-island${it.isCurrent ? ' current' : ''}" data-id="${it.id}">
      <div class="atlas-head"><b>${it.isCurrent ? `Current Island #${it.index}` : `Island #${it.index}`}</b><span>Seed ${it.seed}</span></div>
      <div class="atlas-thumb">${it.thumb ? `<img src="${it.thumb}" alt="Island ${it.index} chart" />` : '<div class="atlas-blank"></div>'}</div>
      <div class="atlas-cities">${cityTags}</div>
      <div class="atlas-contrib">+${fmt(it.score)} pts · +${fresh} new DNA</div>
      <div class="atlas-foot"><span>${fmt(it.blocks)} blk · ${fmt(it.trees)} trees</span>${it.isCurrent ? '<em>Active</em>' : `<button type="button" class="atlas-load" data-id="${it.id}">Revisit</button>`}</div>
    </article>`;
  }).join('');

  host.innerHTML = `<section class="atlas-summary" aria-label="Archipelago summary">
      <div class="atlas-metrics">
        <span><b>${sum.islands}</b> Island${sum.islands === 1 ? '' : 's'} Charted</span><i>·</i>
        <span><b>${sum.dnas.length} / ${sum.total}</b> City DNAs Represented</span><i>·</i>
        <span><b>${fmt(sum.score)}</b> Total Score</span><i>·</i>
        <span><b>${fmt(sum.blocks)}</b> Blocks &amp; <b>${fmt(sum.trees)}</b> Trees</span>
      </div>
      <div class="dna-strip" aria-label="City DNA diversity">${badges}</div>
    </section>
    <div class="atlas-chart"><svg class="atlas-routes" aria-hidden="true"></svg><div class="atlas-cards">${cards}</div></div>`;

  host.querySelectorAll('.atlas-load').forEach(b => {
    b.addEventListener('click', () => {
      const found = archive.find(a => a.id === b.dataset.id);
      if (found) onLoadIsland(found);
    });
  });

  // Sea routes: a dashed voyage line from each island to the next (in charting order) and fainter trade routes between
  // islands that share a city DNA. Drawn under the cards, so they read in the open water between them.
  const chart = host.querySelector('.atlas-chart'), svg = host.querySelector('.atlas-routes');
  const links = [];
  for (let i = 1; i < items.length; i++) links.push([i - 1, i, 'voyage']);
  for (let i = 0; i < items.length; i++) for (let j = i + 2; j < items.length; j++)
    if ((items[i].cities ?? []).some(c => (items[j].cities ?? []).includes(c))) links.push([i, j, 'trade']);
  const draw = () => {
    const box = chart.getBoundingClientRect(); if (!box.width) return;
    const at = [...chart.querySelectorAll('.atlas-island')].map(el => { const r = el.getBoundingClientRect(); return [r.left - box.left + r.width / 2, r.top - box.top + r.height * 0.42]; });
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`); svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    svg.innerHTML = links.map(([a, b, k], n) => {
      const [x0, y0] = at[a], [x1, y1] = at[b]; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; const dx = x1 - x0, dy = y1 - y0; const bend = (k === 'trade' ? 0.22 : 0.12) * (n % 2 ? 1 : -1);
      return `<path class="route ${k}" d="M${x0.toFixed(1)} ${y0.toFixed(1)} Q${(mx - dy * bend).toFixed(1)} ${(my + dx * bend).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}" />`;
    }).join('') + at.map(([x, y]) => `<circle class="port" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" />`).join('');
  };
  host._routes = new ResizeObserver(draw); host._routes.observe(chart); requestAnimationFrame(draw);
}
