// A City of Cities — GROWTH-01 page: Hover → Drag → Release → Generate → Settle.
// The world, the frontier evaluation and every generator run in growthWorker.js. This page draws the generated data
// (terrain raster, roads, parcels, buildings) and turns one drag into one growth event. The drag preview is computed
// here from growthIntent.js and the last frontier evaluation, and is labelled as an intention, never as a result.
import { GROWTH_POLICY as P, makeEvent, influence, rankCandidates, validOf } from './growthIntent.js';
import { createConstruction, drawBuilding, drawRoads, southOrder, PAD_M, LAYERS, setMorphologyTint } from './construction.js';
setMorphologyTint(new URLSearchParams(location.search).get('debug') === 'morphology'); // GROWTH-02B debug layer: roof tint by morphology rule

const $ = id => document.getElementById(id);
const canvas = $('map'); const ctx = canvas.getContext('2d');
const R = P.regionM;
const state = { phase: 'loading', regions: new Map(), frontier: [], drag: null, hover: null, attempt: null, last: null, highlight: [], canUndo: false, events: 0, worldSeed: null, stateHash: null };
// GROWTH-01A temporary debug layer (?debug=network): road components, unmatched ports, refused pieces. No control is added.
const DEBUG = new URLSearchParams(location.search).get('debug') === 'network';
// GROWTH-01D temporary outline view (?debug=seams): roads, blocks, parcels and buildings as separate outlines.
const SEAM_DEBUG = new URLSearchParams(location.search).get('debug') === 'seams'; let seamDbg = [];
let netDebug = {};
const metrics = { readyMs: null, events: [], frameGapsMs: [], longTasks: [], previewMs: [], drawMs: [], construction: [] };
// GROWTH-02A construction sequence (page only; ?construct=0 starts with it off)
const C = createConstruction(); C.enabled = new URLSearchParams(location.search).get('construct') !== '0';
const view = { s: 0.2, ox: 0, oz: 0, w: 0, h: 0, dpr: 1 };
const toScreen = p => ({ x: (p.x - view.ox) * view.s, y: (p.z - view.oz) * view.s });
const toWorld = q => ({ x: q.x / view.s + view.ox, z: q.y / view.s + view.oz });
const cellOf = p => ({ gx: Math.round(p.x / R), gy: Math.round(p.z / R) });
const regionAtCell = (gx, gy) => [...state.regions.values()].find(r => r.gx === gx && r.gy === gy) ?? null;
const developedAt = p => { const c = cellOf(p); return regionAtCell(c.gx, c.gy); };
const km = m => `${(m / 1000).toFixed(1)} km`;
let dirty = true; const redraw = () => { dirty = true; };
try { new PerformanceObserver(l => { for (const e of l.getEntries()) metrics.longTasks.push({ at: Math.round(e.startTime), ms: Math.round(e.duration), phase: state.phase }); }).observe({ type: 'longtask', buffered: true }); } catch { /* not supported */ }

// ---------- region cache: one 1024 × 1024 px canvas per region (1 px = 1 m), rebuilt only when the region changes ----------
function paintRegion(c, r, scale, ox, oz, skip = null) { // draw region r into context c with the given transform (world → px); skip: parcel ids to leave out
  const P2 = (x, z) => [(x - ox) * scale, (z - oz) * scale];
  const poly = a => { c.beginPath(); for (let i = 0; i < a.length; i += 2) { const [x, y] = P2(a[i], a[i + 1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); };
  const line = a => { c.beginPath(); for (let i = 0; i < a.length; i += 2) { const [x, y] = P2(a[i], a[i + 1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); } };
  const half = r.grid.size / 2; const [tx, ty] = P2(r.grid.originX - half, r.grid.originZ - half);
  c.imageSmoothingEnabled = true; c.drawImage(r.terrain, tx, ty, r.grid.size * scale, r.grid.size * scale);
  c.lineWidth = Math.max(0.3, 0.5 * scale); c.strokeStyle = 'rgba(34,37,43,.14)'; r.parcels.forEach((a, i) => { if (skip && skip.parcelIndex.has(i)) return; poly(a); c.stroke(); });
  drawRoads(c, r.roads, P2, scale);
  // GROWTH-02A: buildings as volumes at their real height (oblique projection), south-most last
  for (const i of r.southOrder ?? southOrder(r.buildings)) { const b = r.buildings[i]; if (skip && skip.buildingParcel.has(b.id)) continue; drawBuilding(c, b, P2, scale, b.h); }
}
// The cache has PAD_M of headroom above the region, where its tallest roofs reach; regions are drawn north to south.
// GROWTH-02A: a cache is built progressively (the same drawing commands in the same order, a few milliseconds per frame),
// so a large region never blocks the main thread; until it is complete the previous picture stays on screen.
function cacheJob(r, skip = null) {
  if (!r.terrain) { const n = r.grid.imgN ?? r.grid.n; const t = new OffscreenCanvas(n, n); t.getContext('2d').putImageData(new ImageData(r.image, n, n), 0, 0); r.terrain = t; }
  let c = null; let g = null; const half = r.grid.size / 2;
  const ox = r.grid.originX - half; const oz = r.grid.originZ - half - PAD_M; const P2 = (x, z) => [x - ox, z - oz];
  const poly = a => { g.beginPath(); for (let k = 0; k < a.length; k += 2) { const [x, y] = P2(a[k], a[k + 1]); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  const job = { canvas: null, steps: [], i: 0 }; const steps = job.steps;
  steps.push(() => { c = new OffscreenCanvas(R, R + PAD_M); g = c.getContext('2d'); job.canvas = c; });
  const ground = fn => () => { g.save(); g.beginPath(); g.rect(0, PAD_M, R, R); g.clip(); fn(); g.restore(); }; // ground layers stay inside the region
  steps.push(ground(() => { g.imageSmoothingEnabled = true; g.drawImage(r.terrain, 0, PAD_M, R, R); }));
  for (let k = 0; k < r.parcels.length; k += 150) { const from = k; steps.push(ground(() => { g.lineWidth = 0.5; g.strokeStyle = 'rgba(34,37,43,.14)'; for (let q = from; q < Math.min(r.parcels.length, from + 150); q += 1) { if (skip && skip.parcelIndex.has(q)) continue; poly(r.parcels[q]); g.stroke(); } })); }
  steps.push(ground(() => drawRoads(g, r.roads, P2, 1)));
  const order = r.southOrder; for (let k = 0; k < order.length; k += 40) { const from = k; steps.push(() => { for (let q = from; q < Math.min(order.length, from + 40); q += 1) { const b = r.buildings[order[q]]; if (skip && skip.buildingParcel.has(b.id)) continue; drawBuilding(g, b, P2, 1, b.h); } }); }
  return job;
}
// GROWTH-02A construction layers of one region, drawn progressively in the same frame as the cache (and with the same
// drawing functions): roads, blocks, draft parcels, flat footprints, ground (terrain + parcels + roads), buildings at
// 1/3 and 2/3 of their real height; 'final' is the region cache itself.
function layerJob(r, name) {
  let c = null; let g = null; const half = r.grid.size / 2; // the canvas is allocated by the first step (not all layers at once)
  const ox = r.grid.originX - half; const oz = r.grid.originZ - half - PAD_M; const P2 = (x, z) => [x - ox, z - oz];
  const poly = a => { g.beginPath(); for (let k = 0; k < a.length; k += 2) { const [x, y] = P2(a[k], a[k + 1]); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  const steps = [() => { c = new OffscreenCanvas(R, R + PAD_M); g = c.getContext('2d'); job.canvas = c; }]; const ground = fn => () => { g.save(); g.beginPath(); g.rect(0, PAD_M, R, R); g.clip(); fn(); g.restore(); };
  if (name === 'roads') steps.push(ground(() => drawRoads(g, r.roads, P2, 1)));
  if (name === 'blocks') steps.push(ground(() => { g.fillStyle = 'rgba(222,214,196,.55)'; g.strokeStyle = '#c4b89c'; g.lineWidth = 1; for (const b of r.blocks ?? []) { poly(b.p); g.fill(); g.stroke(); } }));
  if (name === 'parcels') for (let k = 0; k < r.parcels.length; k += 150) { const f = k; steps.push(ground(() => { g.strokeStyle = 'rgba(140,110,60,.75)'; g.lineWidth = 0.7; for (let q = f; q < Math.min(r.parcels.length, f + 150); q += 1) { poly(r.parcels[q]); g.stroke(); } })); }
  if (name === 'ground') { steps.push(ground(() => { g.imageSmoothingEnabled = true; g.drawImage(r.terrain, 0, PAD_M, R, R); })); for (let k = 0; k < r.parcels.length; k += 150) { const f = k; steps.push(ground(() => { g.lineWidth = 0.5; g.strokeStyle = 'rgba(34,37,43,.14)'; for (let q = f; q < Math.min(r.parcels.length, f + 150); q += 1) { poly(r.parcels[q]); g.stroke(); } })); } steps.push(ground(() => drawRoads(g, r.roads, P2, 1))); }
  const hf = { foot: 0, h33: 1 / 3, h66: 2 / 3 }[name];
  if (hf !== undefined) for (let k = 0; k < r.southOrder.length; k += 40) { const f = k; steps.push(() => { for (let q = f; q < Math.min(r.southOrder.length, f + 40); q += 1) { const b = r.buildings[r.southOrder[q]]; drawBuilding(g, b, P2, 1, b.h * hf); } }); }
  const job = { canvas: null, steps, i: 0 }; return job;
}
function layerSet(r) { // the layers of one construction job; 'final' is the region cache (or its build)
  const set = new Map(); const pending = new Map(); for (const n of LAYERS) if (n !== 'final') pending.set(n, layerJob(r, n));
  return { get: n => (n === 'final' ? r.cache : set.get(n)), ready: n => (n === 'final' ? Boolean(r.cache) && !building.has(`${r.chunkId}|cache`) : set.has(n)), pending, set };
}
const layering = new Set(); // layer sets still being drawn
function pumpLayers(budgetMs, t) {
  for (const ls of layering) {
    for (const [n, job] of ls.pending) { while (job.i < job.steps.length && performance.now() - t < budgetMs) job.steps[job.i++](); if (job.i >= job.steps.length) { ls.set.set(n, job.canvas); ls.pending.delete(n); } if (performance.now() - t >= budgetMs) return; }
    if (!ls.pending.size) layering.delete(ls);
  }
}
// progressive builds keyed by region id and target: a region's final cache must belong to its current data; a pre-seam
// cache (built from the data before the seam) survives the region being re-sent and is assigned to the current object
const building = new Map(); // `${chunkId}|${target}` → { job, target, r }
function rebuildCache(r, target = 'cache', skip = null) { r.southOrder = southOrder(r.buildings); building.set(`${r.chunkId}|${target}`, { job: cacheJob(r, skip), target, r }); }
function pumpCaches(budgetMs = 6) {
  const t = performance.now(); pumpLayers(budgetMs, t); if (performance.now() - t >= budgetMs) return;
  for (const [k, b] of building) {
    const cur = state.regions.get(b.r.chunkId);
    if (!cur || (b.target === 'cache' && cur !== b.r)) { building.delete(k); continue; } // removed, or a stale final cache
    while (b.job.i < b.job.steps.length && performance.now() - t < budgetMs) b.job.steps[b.job.i++]();
    if (b.job.i >= b.job.steps.length) { cur[b.target] = b.job.canvas; building.delete(k); redraw(); }
    if (performance.now() - t >= budgetMs) return;
  }
}


// ---------- drawing ----------
function resize() { const b = canvas.getBoundingClientRect(); view.dpr = devicePixelRatio || 1; view.w = b.width; view.h = b.height; canvas.width = Math.round(b.width * view.dpr); canvas.height = Math.round(b.height * view.dpr); redraw(); }
function fitTo(minX, minZ, maxX, maxZ) { view.s = Math.min(view.w / (maxX - minX), view.h / (maxZ - minZ)); view.ox = (minX + maxX) / 2 - view.w / 2 / view.s; view.oz = (minZ + maxZ) / 2 - view.h / 2 / view.s; redraw(); }
function cellRect(gx, gy) { const a = toScreen({ x: gx * R - R / 2, z: gy * R - R / 2 }); return [a.x, a.y, R * view.s, R * view.s]; }
function label(text, x, y, { color = '#22252b', bg = 'rgba(251,250,247,.92)', align = 'center', bold = false } = {}) {
  ctx.save(); ctx.font = `${bold ? 600 : 400} 12px system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; const w = ctx.measureText(text).width; const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.fillStyle = bg; ctx.fillRect(x0 - 4, y - 9, w + 8, 18); ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore();
}
// GROWTH-01A debug layer: root-reached roads blue, every other road component its own warm colour, unmatched ports on
// shared same-city edges as red rings, and the non-root pieces of a refused candidate dashed with class and length.
const PIECE = ['#d1495b', '#edae49', '#8e44ad', '#00798c', '#e07a1f', '#6a994e'];
function drawNetworkDebug() {
  const line = a => { ctx.beginPath(); for (let i = 0; i < a.length; i += 2) { const q = toScreen({ x: a[i], z: a[i + 1] }); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } };
  ctx.save(); ctx.lineCap = 'round';
  for (const [id, d] of Object.entries(netDebug)) {
    const r = state.regions.get(id); if (!r) continue; let k = 0; const colour = d.comps.map(c => (c.root ? '#1f6fb2' : PIECE[k++ % PIECE.length]));
    r.roads.forEach((e, i) => { const c = d.edgeComp[i]; if (c < 0) return; ctx.strokeStyle = colour[c]; ctx.lineWidth = d.comps[c].root ? 1.5 : 3; line(e.p); ctx.stroke(); });
    for (const e of r.roads) if (e.g01b) { ctx.strokeStyle = '#1a9e5c'; ctx.lineWidth = 5; line(e.p); ctx.stroke(); } // GROWTH-01B links (green)
    for (const p of d.unmatched) { const q = toScreen(p); ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 6, 0, 2 * Math.PI); ctx.stroke(); }
  }
  for (const a of state.last?.result?.attempts ?? []) for (const [j, p] of (a.debug?.pieces ?? []).entries()) {
    ctx.strokeStyle = p.class === 'orphan' ? PIECE[j % PIECE.length] : '#5c6b73'; ctx.lineWidth = 3; ctx.setLineDash([7, 5]);
    for (const l of p.lines) { line(l); ctx.stroke(); }
    ctx.setLineDash([]); const l = p.lines[0]; if (l && view.s > 0.12) { const q = toScreen({ x: l[0], z: l[1] }); label(`${p.class} · ${p.lengthM} m`, q.x, q.y - 12, { color: ctx.strokeStyle }); }
  }
  ctx.restore();
  label('debug: road components (blue = reaches city root) · green = G01B link · red rings = unmatched ports · dashed = refused pieces', 12, view.h - 60, { align: 'left' });
}
// GROWTH-01D outline view: blue = road centrelines, dashed orange = region blocks (grey dashed = fragments replaced by a
// completed seam block), green = completed seam blocks, thin dark = parcels, black = building outlines.
function drawSeamDebug() {
  const path = (a, close) => { ctx.beginPath(); for (let i = 0; i < a.length; i += 2) { const q = toScreen({ x: a[i], z: a[i + 1] }); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); } if (close) ctx.closePath(); };
  const replaced = new Set(seamDbg.flatMap(sm => sm.fragments));
  ctx.save(); ctx.fillStyle = 'rgba(251,250,246,.55)'; ctx.fillRect(0, 0, view.w, view.h);
  for (const r of state.regions.values()) {
    for (const b of r.blocks ?? []) { const gone = replaced.has(`${r.chunkId}/${b.id}`); ctx.setLineDash(gone ? [3, 4] : [6, 4]); ctx.strokeStyle = gone ? 'rgba(120,120,120,.8)' : '#d0701f'; ctx.lineWidth = 1.5; path(b.p, true); ctx.stroke(); }
    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(34,37,43,.55)'; ctx.lineWidth = 0.8; for (const p of r.parcels) { path(p, true); ctx.stroke(); }
    ctx.strokeStyle = '#111'; ctx.lineWidth = 1; for (const b of r.buildings) { path(b.p, true); ctx.stroke(); }
    ctx.strokeStyle = '#1f6fb2'; ctx.lineWidth = 1.2; for (const e of r.roads) if (e.k !== 'canal') { path(e.p, false); ctx.stroke(); }
  }
  ctx.setLineDash([]); ctx.strokeStyle = '#1a9e5c'; ctx.lineWidth = 3; for (const sm of seamDbg) for (const b of sm.blocks) { path(b, true); ctx.stroke(); }
  ctx.restore();
  label('outlines: blue = road centrelines · orange dashed = region blocks · grey dashed = fragments replaced · green = completed seam blocks · dark = parcels · black = buildings', 12, view.h - 60, { align: 'left' });
}
function draw() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.fillStyle = '#e6e1d5'; ctx.fillRect(0, 0, view.w, view.h);
  // regions: cached bitmap, or vectors when zoomed in beyond the cache resolution (visible regions only)
  const t0d = performance.now(); const seamRegions = C.seamRegions(); const pad = PAD_M * view.s;
  const ordered = [...state.regions.values()].sort((a, b) => a.gy - b.gy || a.gx - b.gx);
  for (const r of ordered) {
    const [x, y, w] = cellRect(r.gx, r.gy); if (x > view.w || y - pad > view.h || x + w < 0 || y + w < 0) continue;
    if (C.regionActive(r.chunkId)) { ctx.fillStyle = '#e6e1d5'; ctx.fillRect(x, y, w, w); continue; } // drawn by its construction job below
    const cache = seamRegions.has(r.chunkId) && r.seamCache ? r.seamCache : r.cache; if (!cache) continue;
    if (view.s > 1.3 && cache === r.cache && !building.has(`${r.chunkId}|cache`)) { ctx.save(); ctx.beginPath(); ctx.rect(x, y - pad, w, w + pad); ctx.clip(); paintRegion(ctx, r, view.s, view.ox, view.oz); ctx.restore(); }
    else ctx.drawImage(cache, x, y - pad, w, w + pad);
  }
  for (const j of C.jobs()) {
    const P2 = (px, pz) => { const q = toScreen({ x: px, z: pz }); return [q.x, q.y]; };
    if (j.kind === 'region') { const r = state.regions.get(j.id); if (!r) continue; const [x, y, w] = cellRect(r.gx, r.gy); ctx.save(); ctx.beginPath(); ctx.rect(x, y - pad, w, w + pad); ctx.clip(); C.drawRegion(ctx, j, r, [x, y, w], pad); ctx.restore(); if (w > 160) label(`${j.mode === 'replay' ? 'Replay of recorded artifacts' : `Committed${j.meta?.genMs ? ` after ${(j.meta.genMs / 1000).toFixed(1)} s` : ''}`} · ${j.id} · ${C.stageOf(j)}`, x + w / 2, y + 16, { bold: true }); }
    else { C.drawSeam(ctx, j, P2, view.s); const r = state.regions.get(j.data.regions[1]); if (r) { const [x, y, w] = cellRect(r.gx, r.gy); if (w > 160) label(`Seam ${j.data.regions.join(' | ')} · ${C.stageOf(j)}`, x + w / 2, y + 36, { bold: true }); } }
  }
  if (C.active) metrics.drawMs.push(Math.round((performance.now() - t0d) * 10) / 10);
  // frontier cells: blocked ones hatched; during a drag, tinted by the influence the gesture gives them
  const ev = state.drag?.event ?? null; const rows = ev && state.drag.kind === 'grow' ? rankCandidates(ev, state.frontier, 1) : [];
  for (const c of state.frontier) {
    const [x, y, w] = cellRect(c.gx, c.gy); const row = rows.find(r => r.gx === c.gx && r.gy === c.gy);
    if (row && row.influence > 0.02) { ctx.fillStyle = `rgba(196,80,26,${0.08 + 0.4 * row.influence})`; ctx.fillRect(x, y, w, w); }
    ctx.save(); ctx.strokeStyle = c.status === 'eligible' ? 'rgba(34,37,43,.35)' : 'rgba(179,38,30,.55)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1; ctx.strokeRect(x + 1, y + 1, w - 2, w - 2); ctx.restore();
    if (row && row.influence > 0.02 && w > 80) label(`${row.considered ? (row.hardConstraint ? 'blocked' : 'candidate') : 'outside'} · I ${row.influence.toFixed(2)}`, x + w / 2, y + w / 2, { color: row.hardConstraint ? '#b3261e' : '#22252b' });
  }
  // changed buildings of the last intensify (magenta: after; dashed: before)
  if (state.highlight.length) { ctx.save(); ctx.strokeStyle = '#b0168a'; ctx.lineWidth = 1.5; for (const h of state.highlight) { if (h.after) { polyS(h.after); ctx.stroke(); } } ctx.restore(); }
  // refused cells of the last event
  for (const a of state.last?.result?.attempts ?? []) if (a.result === 'refused') { const [x, y, w] = cellRect(a.gx, a.gy); ctx.save(); ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + w * 0.4, y + w * 0.4); ctx.lineTo(x + w * 0.6, y + w * 0.6); ctx.moveTo(x + w * 0.6, y + w * 0.4); ctx.lineTo(x + w * 0.4, y + w * 0.6); ctx.stroke(); ctx.restore(); if (w > 120) label(`refused: ${a.obstacle.kind === 'other' ? String(a.obstacle.reason ?? 'rule').split(':')[0] : a.obstacle.kind}`, x + w / 2, y + w * 0.68, { color: '#b3261e' }); }
  if (DEBUG) drawNetworkDebug();
  if (SEAM_DEBUG) drawSeamDebug();
  // the cell being generated
  if (state.attempt) { const [x, y, w] = cellRect(state.attempt.gx, state.attempt.gy); ctx.save(); ctx.strokeStyle = '#f0b429'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.lineDashOffset = -performance.now() / 40; ctx.strokeRect(x + 2, y + 2, w - 4, w - 4); ctx.restore(); label(`generating (${state.attempt.role})…`, x + w / 2, y + 18, { bold: true }); dirty = true; }
  // hover cell
  if (state.hover && !state.drag) { const c = cellOf(state.hover); const [x, y, w] = cellRect(c.gx, c.gy); ctx.save(); ctx.strokeStyle = 'rgba(34,37,43,.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, w); ctx.restore(); }
  // the gesture: intention arrow + influence band (preview only)
  if (ev) drawIntent(ev, state.drag.kind);
  drawScale();
}
function polyS(a) { ctx.beginPath(); for (let i = 0; i < a.length; i += 2) { const s = toScreen({ x: a[i], z: a[i + 1] }); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); } ctx.closePath(); }
function drawIntent(ev, kind) {
  const d = ev.direction; const n = { x: -d.z, z: d.x }; const s = ev.start; const L = ev.reachM; const W = ev.widthM;
  const pts = [[0, -W], [L, -W], [L, W], [0, W]].map(([a, b]) => toScreen({ x: s.x + d.x * a + n.x * b, z: s.z + d.z * a + n.z * b }));
  ctx.save(); ctx.fillStyle = 'rgba(196,80,26,.10)'; ctx.strokeStyle = 'rgba(196,80,26,.55)'; ctx.setLineDash([5, 5]); ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  const a = toScreen(s); const b = toScreen({ x: s.x + d.x * L, z: s.z + d.z * L });
  ctx.save(); ctx.strokeStyle = '#c4501a'; ctx.fillStyle = '#c4501a'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const ang = Math.atan2(b.y - a.y, b.x - a.x); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - 16 * Math.cos(ang - 0.4), b.y - 16 * Math.sin(ang - 0.4)); ctx.lineTo(b.x - 16 * Math.cos(ang + 0.4), b.y - 16 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill(); ctx.restore();
  label(`${kind === 'grow' ? 'grow' : 'intensify buildings'} · reach ${km(L)} · width ${Math.round(W)} m · intention preview, not generated`, b.x, b.y - 22, { bold: true });
}
function drawScale() {
  const m = [50, 100, 200, 500, 1000, 2000].find(v => v * view.s >= 80) ?? 2000; const x = 16; const y = view.h - 52;
  ctx.save(); ctx.strokeStyle = '#22252b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + m * view.s, y); ctx.stroke(); ctx.font = '11px system-ui'; ctx.fillStyle = '#22252b'; ctx.fillText(`${m >= 1000 ? `${m / 1000} km` : `${m} m`} · north up`, x, y - 6); ctx.restore();
}
let lastFrame = performance.now();
function loop(t) {
  const gap = t - lastFrame; lastFrame = t;
  if (state.phase === 'generating') { metrics.frameGapsMs.push(Math.round(gap)); if (metrics.frameGapsMs.length > 4000) metrics.frameGapsMs.shift(); }
  if (building.size || layering.size) pumpCaches();
  if (C.active) { dirty = true; for (const j of C.tick()) onJobDone(j); }
  if (dirty) { dirty = false; draw(); }
  requestAnimationFrame(loop);
}

// ---------- worker ----------
const worker = new Worker(new URL('./growthWorker.js', import.meta.url), { type: 'module' });
let workerPosts = 0; { const post = worker.postMessage.bind(worker); worker.postMessage = (...a) => { workerPosts += 1; return post(...a); }; } // counted: a replay must not post
const t0 = performance.now(); let pending = null;
worker.onmessage = ({ data }) => {
  if (data.type === 'error') { setStatus(`Error: ${data.message}`); state.phase = 'idle'; console.error(data.message); return; }
  if (data.type === 'region') {
    const prev = state.regions.get(data.chunkId); const r = { ...data }; if (prev?.cache) r.cache = prev.cache; if (prev?.terrain && prev.image === r.image) r.terrain = prev.terrain; if (prev?.seamCache) r.seamCache = prev.seamCache; state.regions.set(r.chunkId, r); rebuildCache(r);
    const fresh = !prev && state.phase === 'generating';
    if (fresh && C.enabled) { r.southOrder = southOrder(r.buildings); if (!r.terrain) { const n = r.grid.imgN ?? r.grid.n; const tc = new OffscreenCanvas(n, n); tc.getContext('2d').putImageData(new ImageData(r.image, n, n), 0, 0); r.terrain = tc; } const ls = layerSet(r); layering.add(ls); C.addRegion(r, { genMs: r.genMs, parentDir: r.parentDir }, 'live', ls); }
    if (fresh) { metrics.construction.push({ region: r.chunkId, committedAtMs: pending ? Math.round(performance.now() - pending.t0) : null, genMs: r.genMs }); }
    if (pending && !pending.firstRegionMs) pending.firstRegionMs = Math.round(performance.now() - pending.t0);
    if (state.regions.size === 1) { const h = R * 1.6; fitTo(r.gx * R - h, r.gy * R - h, r.gx * R + h, r.gy * R + h); }
    redraw(); return;
  }
  if (data.type === 'buildings') { const r = state.regions.get(data.chunkId); if (r) { r.buildings = data.buildings; rebuildCache(r); redraw(); } return; }
  if (data.type === 'ready') { metrics.readyMs = Math.round(performance.now() - t0); state.worldSeed = data.worldSeed; state.networkPolicy = data.networkPolicy; state.geometryPolicy = data.geometryPolicy; state.stateHash = data.stateHash; state.phase = 'settling'; setStatus('Ready · drag from the city to grow it'); return; } // idle once the first frontier arrives (the drag preview needs it)
  if (data.type === 'frontier') { state.frontier = data.candidates; state.stateHash = data.stateHash; for (const id of [...state.regions.keys()]) if (!data.regions.includes(id)) state.regions.delete(id); redraw(); if (state.phase === 'settling') { state.phase = 'idle'; } return; }
  if (data.type === 'progress') { if (data.kind === 'attempt') { state.attempt = { gx: data.gx, gy: data.gy, role: data.role }; setStatus(`Generating region (${data.gx}, ${data.gy}) · ${data.role} · the camera stays free`, true); } if (data.kind === 'attempted') state.attempt = null; if (data.kind === 'seam') { state.attempt = null; if (pending && !pending.firstSeamMs) pending.firstSeamMs = Math.round(performance.now() - pending.t0); setStatus(`Completing blocks across ${data.edge.replace('|', ' | ')} · regions are already shown`, true); } redraw(); return; }
  if (data.type === 'networkDebug') { netDebug = data.regions; redraw(); return; }
  if (data.type === 'seamDebug') { seamDbg = data.seams; redraw(); return; }
  if (data.type === 'seamBuild') { onSeamBuild(data); return; }
  if (data.type === 'event') { onEvent(data.record, data.canUndo); return; }
  if (data.type === 'undone') { state.canUndo = data.canUndo; $('undo').disabled = !data.canUndo; state.last = null; state.highlight = []; renderEvent(); state.phase = 'settling'; setStatus(data.result ? `Undone · world state ${data.result.stateHash}${data.result.matchesSnapshot ? ' (identical to before the event)' : ''}` : 'Nothing to undo'); metrics.lastUndo = data.result; redraw(); }
};
// GROWTH-01B / 01C / 01D: the page uses the G01B network policy and the G01D geometry policy (G01C + seam healing);
// ?network=legacy, ?geometry=g01c and ?geometry=legacy restore the earlier behaviour.
worker.postMessage({ type: 'init', debug: DEBUG, seamDebug: SEAM_DEBUG, networkPolicy: new URLSearchParams(location.search).get('network') === 'legacy' ? 'legacy' : 'g01b', geometryPolicy: new URLSearchParams(location.search).get('geometry') ?? 'g02b', waterMode: new URLSearchParams(location.search).get('water') === 'nearest' ? 'nearest' : 'shore' });

// GROWTH-02A: a seam committed in this event. The affected regions keep a temporary cache of their pre-seam state without
// the replaced fragments until the seam job ends; the job draws the replaced fragments shrinking and the completed block.
const seamSkip = new Map(); // region id → parcel ids replaced by every seam of the current event that touches it
function onSeamBuild(d) {
  const removed = []; const mine = new Set(Object.values(d.removedParcelIds).flat());
  for (const id of d.regions) {
    const r = state.regions.get(id); if (!r) continue;
    const acc = seamSkip.get(id) ?? new Set(); for (const x of d.removedParcelIds[id] ?? []) acc.add(x); seamSkip.set(id, acc); // a region in two seams excludes both seams' fragments
    for (const b of r.buildings) if (mine.has(b.id)) removed.push(b);
    r.seamCache = null; if (C.enabled) rebuildCache(r, 'seamCache', { parcelIndex: new Set(), buildingParcel: acc });
  }
  const data = { ...d, removed, removedOrder: southOrder(removed), buildingOrder: southOrder(d.buildings), ready: () => d.regions.every(id => !state.regions.get(id) || state.regions.get(id).seamCache) };
  C.addSeam(data); metrics.construction.push({ seam: d.id, committedAtMs: pending ? Math.round(performance.now() - pending.t0) : null, removed: removed.length, added: d.buildings.length });
}
function onJobDone(j) {
  if (j.kind === 'seam') for (const id of j.data.regions) if (!C.seamRegions().has(id)) { const r = state.regions.get(id); if (r) r.seamCache = null; seamSkip.delete(id); }
  if (j.layers) { layering.delete(j.layers); j.layers.set.clear(); j.layers.pending.clear(); }
  metrics.construction.push({ done: j.kind, id: j.id, atMs: Math.round(performance.now()), waitMs: Math.round(j.waitMs ?? 0) });
  if (!C.active) { $('skip').hidden = true; if (state.phase === 'idle' && !pending) setStatus('Settled · drag to grow again'); }
  redraw();
}
function setStatus(text, busy = false) { const s = $('status'); s.textContent = text; s.classList.toggle('busy', busy); }
function onEvent(rec, canUndo) {
  const totalMs = Math.round(performance.now() - pending.t0);
  metrics.events.push({ id: rec.event.id, kind: rec.kind, releaseToFirstRegionMs: pending.firstRegionMs ?? null, releaseToSeamStageMs: pending.firstSeamMs ?? null, seamMs: (rec.result.seams ?? []).reduce((t, x) => t + (x.ms ?? 0), 0), releaseToSettledMs: totalMs, workerMs: rec.ms, changed: rec.changed });
  C.endEvent(); $('replay').disabled = !C.lastEvent(); metrics.events.at(-1).constructionActiveAtSettleMs = C.active ? Math.max(0, ...C.jobs().map(j => j.t0 + (j.kind === 'region' ? 4400 : 3200) - performance.now())) : 0;
  pending = null; state.attempt = null; state.last = rec; state.canUndo = canUndo; $('undo').disabled = !canUndo; state.events += 1;
  state.highlight = rec.kind === 'intensify' ? rec.result.regions.flatMap(g => g.changedOutlines ?? []) : [];
  state.phase = 'settling'; renderEvent(); redraw();
  if (rec.kind === 'grow') { const g = rec.result.grown.length; const f = rec.result.attempts.filter(a => a.result === 'refused').length; setStatus(`${g ? `${g} region${g > 1 ? 's' : ''} grew` : 'Nothing grew'}${f ? ` · ${f} refused by the city's rules` : ''} · ${(totalMs / 1000).toFixed(1)} s · ${rec.result.stop}`); }
  else { const n = rec.result.regions.filter(x => x.status === 'regenerated').reduce((s, x) => s + x.changes.changed.n + x.changes.added.n + x.changes.removed.n, 0); setStatus(`${n} buildings regenerated · roads and parcels kept · ${(totalMs / 1000).toFixed(1)} s`); }
  if ($('eventToggle').getAttribute('aria-pressed') !== 'true') toggleEvent(true);
}
function renderEvent() {
  const box = $('event'); const r = state.last; if (!r) { box.innerHTML = '<p class="muted">No event yet.</p>'; return; }
  const e = r.event; const head = `<h2>${e.id} · ${r.kind}</h2><p class="muted">start (${e.start.x}, ${e.start.z}) · direction ${e.angleDeg}° · reach ${e.reachM} m · width ${e.widthM} m · strength ${e.strength} · seed ${e.seed} · ${e.policy}</p>`;
  if (r.kind === 'grow') {
    const items = r.result.attempts.map(a => a.result === 'grown'
      ? `<li><span class="ok">grew</span> ${a.chunkId} (${a.role}) · I ${a.influence} · score ${a.score} · ${a.counts.roadKm} km roads, ${a.counts.buildings} buildings · seam with ${a.seams.map(s => `${s.with}: ${s.roads.paired}/${s.roads.here} roads paired, terrain ${s.geometry}, water ${s.hydrology}`).join('; ')} · integrity ${a.integrity?.result ?? '–'} · ${(a.ms / 1000).toFixed(1)} s</li>`
      : `<li><span class="no">refused</span> (${a.gx}, ${a.gy}) (${a.role}) · I ${a.influence} · ${a.obstacle.text}</li>`).join('');
    const br = r.result.rounds.map(x => x.branch ? `round ${x.round}: ${x.branch.taken ? 'branched' : 'no branch'} (${x.branch.reason})` : null).filter(Boolean);
    box.innerHTML = `${head}<ul>${items || '<li>no attempt</li>'}</ul><p><b>Stopped:</b> ${r.result.stop}</p><p class="muted">${br.join('<br>')}</p><p class="muted">Energy ${r.result.rounds[0]?.energy ?? 1} → ${r.result.finalEnergy} · world ${r.stateHashBefore} → ${r.stateHashAfter} · worker ${(r.ms / 1000).toFixed(1)} s</p>`;
  } else {
    const items = r.result.regions.map(g => g.status === 'regenerated'
      ? `<li><span class="ok">regenerated</span> ${g.chunkId}: ${g.changes.changed.n} changed, ${g.changes.added.n} added, ${g.changes.removed.n} removed (all inside the field: ${g.changes.changed.inField + g.changes.added.inField + g.changes.removed.inField === g.changes.changed.n + g.changes.added.n + g.changes.removed.n ? 'yes' : 'no'}), ${g.changes.unchanged} unchanged · floors ${g.floors.before} → ${g.floors.after} · roads ${g.kept.roadsSignature} and parcels ${g.kept.parcelsSignature} kept</li>`
      : `<li><span class="no">${g.status}</span> ${g.chunkId}: ${g.reason}</li>`).join('');
    box.innerHTML = `${head}<ul>${items || '<li>no developed parcel inside the field</li>'}</ul><p class="muted">Building-only regeneration with the HYBRID-06 density rule; magenta = regenerated footprints.</p>`;
  }
}
function toggleEvent(on) { const v = on ?? $('eventToggle').getAttribute('aria-pressed') !== 'true'; $('eventToggle').setAttribute('aria-pressed', String(v)); $('event').hidden = !v; if (v) renderEvent(); }
$('eventToggle').addEventListener('click', () => toggleEvent());
function undo() { if (!state.canUndo || state.phase === 'generating') return; state.phase = 'generating'; setStatus('Undoing…', true); worker.postMessage({ type: 'undo' }); }
$('undo').addEventListener('click', undo);
// GROWTH-02A minimal playback controls: animation on/off, skip to the committed state, replay the last event from its
// recorded artifacts (no message to the worker: nothing is regenerated)
function setAnim(v) { C.enabled = v; $('anim').setAttribute('aria-pressed', String(v)); if (!v) { for (const r of state.regions.values()) r.seamCache = null; $('skip').hidden = true; } redraw(); }
$('anim').setAttribute('aria-pressed', String(C.enabled));
$('anim').addEventListener('click', () => setAnim(!C.enabled));
$('skip').addEventListener('click', () => { C.skip(); seamSkip.clear(); for (const r of state.regions.values()) r.seamCache = null; $('skip').hidden = true; redraw(); });
$('replay').addEventListener('click', () => { const ev = C.lastEvent(); if (!ev || !C.enabled) return; C.skip(); let n = 0; for (const x of ev.regions) { const r = state.regions.get(x.id); if (r) { const ls = layerSet(r); layering.add(ls); C.addRegion(r, x.meta, 'replay', ls); n += 1; } } metrics.replays = (metrics.replays ?? 0) + 1; if (n) { $('skip').hidden = false; setStatus(`Replay of the last event from recorded artifacts (${n} region${n > 1 ? 's' : ''}; seam blocks shown in their final state) · nothing is regenerated`); } redraw(); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } if (e.code === 'Space') state.space = true; });
addEventListener('keyup', e => { if (e.code === 'Space') state.space = false; });

// ---------- input: Hover → Drag → Release ----------
let pan = null;
const local = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  const q = local(e); canvas.setPointerCapture(e.pointerId);
  if (e.button === 2 || e.button === 1 || state.space) { pan = { q, ox: view.ox, oz: view.oz }; canvas.classList.add('panning'); return; }
  if (e.button !== 0 || state.phase !== 'idle') return;
  const w = toWorld(q); state.drag = { from: w, to: w, event: null, kind: null };
});
canvas.addEventListener('pointermove', e => {
  const q = local(e);
  if (pan) { view.ox = pan.ox - (q.x - pan.q.x) / view.s; view.oz = pan.oz - (q.y - pan.q.y) / view.s; redraw(); return; }
  state.hover = toWorld(q);
  if (state.drag) {
    const t = performance.now(); state.drag.to = toWorld(q);
    if (Math.hypot(state.drag.to.x - state.drag.from.x, state.drag.to.z - state.drag.from.z) * view.s > 6) {
      const ev = makeEvent(state.drag, { worldSeed: state.worldSeed, stateHash: 'preview', index: 0 });
      const end = { x: ev.start.x + ev.direction.x * ev.reachM, z: ev.start.z + ev.direction.z * ev.reachM };
      state.drag.event = ev; state.drag.kind = developedAt(ev.start) && developedAt(end) ? 'intensify' : 'grow';
      setStatus(state.drag.kind === 'grow' ? 'Release to let the city grow in this direction' : 'Release to intensify the buildings along this direction');
    }
    metrics.previewMs.push(Math.round((performance.now() - t) * 10) / 10);
  }
  redraw();
});
canvas.addEventListener('pointerup', e => {
  if (pan) { pan = null; canvas.classList.remove('panning'); return; }
  const d = state.drag; state.drag = null; if (!d) return;
  if (!d.event) { redraw(); return; } // a click, not a drag
  state.phase = 'generating'; state.highlight = []; pending = { t0: performance.now(), firstRegionMs: null }; C.skip(); seamSkip.clear(); C.beginEvent('live'); $('skip').hidden = !C.enabled;
  setStatus(d.kind === 'grow' ? 'Evaluating the frontier…' : 'Regenerating buildings…', true);
  worker.postMessage({ type: 'apply', drag: { from: d.from, to: d.to } }); redraw();
});
canvas.addEventListener('pointerleave', () => { state.hover = null; redraw(); });
canvas.addEventListener('wheel', e => { e.preventDefault(); const q = local(e); const w = toWorld(q); view.s = Math.min(8, Math.max(0.03, view.s * Math.exp(-e.deltaY * 0.0015))); view.ox = w.x - q.x / view.s; view.oz = w.z - q.y / view.s; redraw(); }, { passive: false });
addEventListener('resize', resize);

window.__growth = { state, view, metrics, toScreen, toWorld, fitTo, ready: () => state.phase !== 'loading', idle: () => state.phase === 'idle' && !pending, settled: () => state.phase === 'idle' && !pending && !C.active && building.size === 0 && layering.size === 0, influence, validOf, construction: C, workerPosts: () => workerPosts };
resize(); requestAnimationFrame(loop); renderEvent();
