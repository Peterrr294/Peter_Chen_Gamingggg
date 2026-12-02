import { replayGraph, simulate } from '../p00b-road-front/roadGrowth.js';
import { blockLedger, deriveBlocks } from './urbanBlocks.js';
import { PARCEL_PARAMS, generateParcels, parcelLedger } from './parcels.js';
import { noFrontageBlock, parcelFixtures } from './parcelFixtures.js';

// A City of Cities — P01-02a parcel page. Real growth (P00b, junctions on, 40 decisions; blocks from the P01-01a ledger)
// and labelled controlled fixtures; every polygon on this page comes from generateParcels / parcelLedger.
window.__p01p = { ready: false, error: null };
const q = new URLSearchParams(location.search);
const W = 960; const H = 720; const DPR = 2; const BUDGET = 40;
const $ = s => document.querySelector(s);
const STAGES = ['Urban block', 'Street frontage', 'Subdivision guides', 'Parcel candidates', 'Geometry validation', 'Committed parcels'];
const KIND = { primaryStreet: ['#b3261e', 'primary street (order 0)'], secondaryStreet: ['#e07b00', 'secondary street (order ≥ 1)'], environmental: ['#1f6fb2', 'environmental boundary (water)'], nonAccessible: ['#8b8b8b', 'non-accessible boundary'] };
const TONES = ['#e9d9b8', '#d9c8a2', '#efe3c8', '#d2bf96'];
const ui = { caseId: q.get('case') ?? 'seed6202', block: Number(q.get('block') ?? 0), stage: Number(q.get('stage') ?? 6), zoom: q.get('zoom') ?? 'block', pick: null };
const cache = new Map(); let fixtures = null;

function buildCase(id) {
  if (cache.has(id)) return cache.get(id);
  let c;
  if (id.startsWith('seed')) {
    const seed = Number(id.slice(4)); const city = simulate({ worldSeed: seed }, BUDGET, { junctions: true }); const L = blockLedger(city); const PL = parcelLedger(city, L, replayGraph);
    const graph = { cityId: city.cityId, rootNodeId: city.rootNodeId, nodes: city.nodes, edges: city.edges };
    const items = [...PL.results.values()].map(r => ({ block: L.all.find(b => b.blockId === r.blockId), result: r, step: r.step }));
    c = { id, title: `Seed ${seed} · 40 decisions · junctions on`, real: true, city, graph, env: city.env, items, parcels: PL.parcels, ledger: PL, blocks: L };
  } else {
    fixtures ??= parcelFixtures(); const f = fixtures[id === 'D' ? 'F' : id]; const g = f.graph;
    const blocks = id === 'D' ? [noFrontageBlock(g)].filter(Boolean) : deriveBlocks(g, g.env).blocks.filter(b => b.validationStatus === 'valid');
    const items = blocks.map(b => ({ block: b, result: generateParcels(b, g, g.env, {}, { worldSeed: 6202 }), step: null }));
    c = { id, title: id === 'D' ? 'Test D · no street frontage (island inside the lake of test F)' : `Test ${f.test} · ${f.title}`, real: false, graph: g, env: g.env, items, parcels: items.flatMap(i => i.result.validParcels.map(p => ({ ...p, status: 'committed', createdAtStep: null }))), cellEdgeX: g.cellEdgeX ?? null };
  }
  cache.set(id, c); return c;
}

function frameOf(c) {
  const it = c.items[Math.min(ui.block, c.items.length - 1)];
  const pts = ui.zoom === 'city' || !it ? c.graph.nodes : it.block.polygon; const m = ui.zoom === 'city' || !it ? 120 : 28;
  const xs = pts.map(p => p.x); const zs = pts.map(p => p.z); const size = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...zs) - Math.min(...zs)) * (W / H)) + 2 * m;
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cz = (Math.min(...zs) + Math.max(...zs)) / 2; const s = W / size;
  return { X: p => W / 2 + (p.x - cx) * s, Y: p => H / 2 + (p.z - cz) * s, s, cx, cz, size, inv: (px, py) => ({ x: cx + (px - W / 2) / s, z: cz + (py - H / 2) / s }) };
}
function path(ctx, f, rings) { ctx.beginPath(); for (const r of rings) r.forEach((p, i) => (i ? ctx.lineTo(f.X(p), f.Y(p)) : ctx.moveTo(f.X(p), f.Y(p)))); }
function fillRings(ctx, f, outer, holes, fill, stroke, lw = 1) { path(ctx, f, [outer, ...(holes ?? []).map(h => [...h].reverse())]); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill('evenodd'); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }

function drawScene(ctx, c, f, item, stage, opts = {}) {
  ctx.fillStyle = '#fcfcfb'; ctx.fillRect(0, 0, W, H);
  const n = 150; const st = f.size / n; ctx.fillStyle = '#9eb5c2';
  for (let i = 0; i < n; i += 1) for (let j = 0; j < Math.ceil(n * (H / W)) + 1; j += 1) { const x = f.cx - f.size / 2 + (i + 0.5) * st; const z = f.cz - (f.size * H) / W / 2 + (j + 0.5) * st; if (c.env.point(x, z).water) ctx.fillRect(f.X({ x: x - st / 2 }), f.Y({ z: z - st / 2 }), st * f.s + 0.6, st * f.s + 0.6); }
  if (c.cellEdgeX != null || opts.cellEdges) { ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = '#7a3fb0'; ctx.lineWidth = 1.2; for (let x = Math.floor((f.cx - f.size) / 1024) * 1024; x < f.cx + f.size; x += 1024) { ctx.beginPath(); ctx.moveTo(f.X({ x }), 0); ctx.lineTo(f.X({ x }), H); ctx.stroke(); ctx.fillStyle = '#7a3fb0'; ctx.font = '11px Segoe UI, Arial'; ctx.fillText(`storage-cell edge x = ${x} m (index only)`, f.X({ x }) + 4, 14); } ctx.restore(); }
  // Blocks (all, plain) and, at stage 6 / city view, every committed parcel.
  const all = c.items; const parcels = opts.parcels ?? c.parcels;
  for (const it of all) if (it !== item || stage === 6) fillRings(ctx, f, it.block.polygon, it.block.holes, '#f0ece2', '#a9a394', 0.8);
  if (stage === 6) parcels.forEach((p, i) => { fillRings(ctx, f, p.parcelPolygon, p.holes, p.status === 'conflict' ? '#f3c1d9' : TONES[i % 4], ui.pick === p.stableParcelId ? '#c2187a' : p.status === 'conflict' ? '#c2187a' : '#5a5246', ui.pick === p.stableParcelId ? 3 : p.corner ? 1.4 : 0.7); });
  if (item && stage < 6) {
    const r = opts.result ?? item.result; fillRings(ctx, f, item.block.polygon, item.block.holes, stage >= 4 ? '#f6f3ec' : '#e8e1cf', '#0b0b0b', 1.2);
    if (stage === 5) for (const u of r.unallocatedAreas) { ctx.save(); fillRings(ctx, f, u.polygon, u.holes, '#dcdad4', '#8b8b8b', 0.8); path(ctx, f, [u.polygon]); ctx.closePath(); ctx.clip(); ctx.strokeStyle = 'rgba(80,80,80,0.35)'; ctx.lineWidth = 1; for (let k = -H; k < W; k += 9) { ctx.beginPath(); ctx.moveTo(k, H); ctx.lineTo(k + H, 0); ctx.stroke(); } ctx.restore(); }
    if (stage >= 4) r.candidates.forEach((p, i) => { const fill = stage === 4 ? TONES[i % 4] : p.validationStatus === 'valid' ? '#a9d8b8' : '#f0a39b'; fillRings(ctx, f, p.parcelPolygon, p.holes, fill, ui.pick === p.stableParcelId ? '#c2187a' : '#3d3a33', ui.pick === p.stableParcelId ? 3 : 0.8); }); /* after the hatching: rejected candidates stay visible in red */
    if (stage >= 2 && stage <= 3) for (const s of r.boundary) { ctx.strokeStyle = KIND[s.kind][0]; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(f.X(s.a), f.Y(s.a)); ctx.lineTo(f.X(s.b), f.Y(s.b)); ctx.stroke(); }
    if (stage === 3) { ctx.save(); path(ctx, f, [item.block.polygon]); ctx.closePath(); ctx.clip(); ctx.strokeStyle = '#22262a'; ctx.lineWidth = 1; for (const g of r.guides) { /* guides end at the block boundary */ ctx.beginPath(); ctx.moveTo(f.X(g.at), f.Y(g.at)); ctx.lineTo(f.X({ x: g.at.x + g.inward.x * g.lengthM }), f.Y({ z: g.at.z + g.inward.z * g.lengthM })); ctx.stroke(); ctx.fillStyle = '#22262a'; ctx.fillRect(f.X(g.at) - 2.5, f.Y(g.at) - 2.5, 5, 5); } ctx.restore(); }
    if (stage === 4 || stage === 5) for (const p of r.candidates.filter(x => x.corner)) { const cpt = p.parcelPolygon.reduce((a, v) => ({ x: a.x + v.x / p.parcelPolygon.length, z: a.z + v.z / p.parcelPolygon.length }), { x: 0, z: 0 }); ctx.fillStyle = '#0b0b0b'; ctx.font = 'bold 11px Segoe UI, Arial'; ctx.fillText('C', f.X(cpt) - 3, f.Y(cpt) + 4); }
  }
  // Roads at stored width, then centrelines.
  // Roads: in stages 1–5 and on the board, as they stood at the growth step that created the block (no later road is shown); stage 6 shows the final state.
  ctx.lineCap = 'round'; const edges = c.real ? (item && (stage < 6 || opts.atBlockStep) ? replayGraph(c.city, item.step).edges : c.city.edges) : c.graph.edges; const nodes = c.graph.nodes;
  for (const e of edges) { const a = nodes[e.from]; const b = nodes[e.to]; ctx.strokeStyle = 'rgba(200,196,186,0.9)'; ctx.lineWidth = Math.max(1, e.width * f.s); ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(b), f.Y(b)); ctx.stroke(); }
  for (const e of edges) { const a = nodes[e.from]; const b = nodes[e.to]; ctx.strokeStyle = '#22262a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(b), f.Y(b)); ctx.stroke(); if (f.s > 0.6) { ctx.fillStyle = '#22262a'; ctx.font = '11px Segoe UI, Arial'; ctx.fillText(`e${e.id}`, (f.X(a) + f.X(b)) / 2 + 4, (f.Y(a) + f.Y(b)) / 2 - 4); } }
  // Scale bar and legend.
  const len = f.size > 1500 ? 500 : f.size > 400 ? 100 : 50; ctx.fillStyle = 'rgba(252,252,251,0.94)'; ctx.fillRect(W - 34 - len * f.s, H - 34, len * f.s + 20, 28); ctx.fillStyle = '#0b0b0b'; ctx.fillRect(W - 24 - len * f.s, H - 28, len * f.s, 3); ctx.font = '11px Segoe UI, Arial'; ctx.fillStyle = '#52514e'; ctx.fillText(`${len} m`, W - 24 - len * f.s, H - 12);
  if (stage === 2 || stage === 3) { ctx.fillStyle = 'rgba(252,252,251,0.94)'; ctx.fillRect(8, 8, 250, 82); Object.values(KIND).forEach(([col, label], i) => { ctx.fillStyle = col; ctx.fillRect(16, 18 + i * 18, 22, 5); ctx.fillStyle = '#22262a'; ctx.font = '12px Segoe UI, Arial'; ctx.fillText(label, 46, 24 + i * 18); }); }
}

function caption(c, item, stage) {
  if (!item) return 'No block in this case.';
  const r = item.result; const v = r.validationSummary; const failed = {}; for (const x of r.rejectedCandidates) for (const [k, ok] of Object.entries(x.validation.checks)) if (!ok) failed[k] = (failed[k] ?? 0) + 1; const reasons = Object.entries(failed).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
  const base = `block ${item.block.blockId} · ${Math.round(r.totalBlockArea)} m²${item.step != null ? ` · created at growth step ${item.step}${stage < 6 ? ` (roads as at step ${item.step})` : ' (final roads; pink = crossed by a later road)'}` : ''}`;
  return [`${base}`, [`Stage 1: the validated block (P01-01a) between road bands.`, `Stage 2: boundary classified from the traced block boundary: ${r.streets.length} street frontage(s) (${r.streets.map(s => `e${s.roadIds.join('+e')} ${Math.round(s.lengthM)} m`).join('; ')}).`, `Stage 3: ${r.guides.length} cut points with their inward direction (length = preferred depth ${r.input.subdivisionParameters.preferredDepthM} m); actual boundaries follow equal distance to neighbouring frontage pieces.`, `Stage 4: ${v.candidates} candidates (C = corner lot).`, `Stage 5: ${v.valid} valid (green), ${v.rejected} rejected (red; ${reasons}), unallocated ${Math.round(r.unallocatedArea)} m² (hatched).`, `Stage 6: committed parcels${c.real ? ` of the whole city (${c.parcels.filter(p => p.status === 'committed').length} committed, ${c.parcels.filter(p => p.status === 'conflict').length} in conflict)` : ` (${v.valid})`}.`][stage - 1]].join('\n');
}

function render() {
  const c = buildCase(ui.caseId); const item = c.items[Math.min(ui.block, c.items.length - 1)]; const f = frameOf(c); ui.frame = f; ui.c = c; ui.item = item;
  $('#title').textContent = c.title; $('#tag').textContent = c.real ? 'Real P00b growth output' : 'Controlled geometry fixture'; $('#tag').className = `tag ${c.real ? 'real' : 'fixture'}`;
  drawScene(ctx, c, f, item, ui.stage); $('#cap').textContent = caption(c, item, ui.stage);
  $('#block').innerHTML = c.items.map((it, i) => `<option value="${i}" ${i === ui.block ? 'selected' : ''}>${i + 1}: ${Math.round(it.result.totalBlockArea)} m² · ${it.result.validParcels.length} parcels</option>`).join('');
  document.querySelectorAll('#stages button').forEach(b => b.classList.toggle('on', Number(b.dataset.stage) === ui.stage)); $('#zoom').textContent = ui.zoom === 'city' ? 'Block view' : 'City view';
}
function pickables() { const c = ui.c; if (ui.stage === 6) return c.parcels.map(p => ({ kind: 'parcel', p })); if (!ui.item || ui.stage < 4) return []; return [...ui.item.result.candidates.map(p => ({ kind: 'candidate', p })), ...(ui.stage === 5 ? ui.item.result.unallocatedAreas.map(u => ({ kind: 'unallocated', p: u })) : [])]; }
const inside = (ring, x, z) => { let k = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) k = !k; } return k; };
const ringOf = p => p.parcelPolygon ?? p.polygon;
function showPick(hit) {
  if (!hit) { $('#inspect').textContent = 'Selected\nNothing here (click a parcel or an unallocated area, stages 4 to 6).'; ui.pick = null; window.__p01p.picked = null; return; }
  const p = hit.p; const c = ui.c; let lines;
  if (hit.kind === 'unallocated') lines = ['Unallocated land (not a parcel)', `area ${p.area} m² · boundary ${p.boundaryType.join(', ')}`, ...p.reasons.map(x => `reason: ${x.reason} (${x.areaM2} m²)`), `potential future use: ${p.potentialFutureUse}`];
  else {
    const params = Object.entries((ui.item?.result ?? c.items.find(i => i.block.blockId === p.parentBlockId)?.result)?.input.subdivisionParameters ?? {}).map(([k, v]) => `${k} ${v}`).join(', ');
    lines = [`${hit.kind === 'parcel' ? 'Parcel' : 'Parcel candidate'} · ${c.real ? 'real P00b growth output' : 'controlled geometry fixture'}`, `parcel id ${p.stableParcelId}`, `parent block ${p.parentBlockId} · city ${p.cityId}`,
      `related road e${p.relatedRoadId} (primary) · frontages ${p.frontages.map(x => `e${x.roadId} ${x.lengthM} m (${x.kind})`).join('; ')}${p.corner ? ' · corner lot' : ''}`,
      `area ${p.parcelArea} m² · frontage ${p.frontageLength} m · depth ${p.estimatedDepth} m`, `subdivision parameters: ${params || 'Not Available'}`, `rule: ${p.subdivisionRule}`,
      `generation step ${p.createdAtStep ?? 'Not Available (fixture)'} · source growth events ${p.sourceGrowthEvents.join(', ') || 'Not Available'} · seed ${p.generationSeed ?? 'Not Available'}`,
      `validation: ${p.validationStatus}${p.rejectionReason ? ` (${p.rejectionReason})` : ''} · ${Object.entries(p.validation.checks).map(([k, ok]) => `${k} ${ok ? '✓' : '✗'}`).join(' · ')}`, `terrain: mean slope ${p.meanSlopeDeg ?? 'Not Available'}°${p.terrainFlag ? ` · ${p.terrainFlag}` : ''}`,
      ...(p.status ? [`status: ${p.status}${p.conflict ? ` · ${p.conflict.note} (step ${p.conflict.step}, roads ${p.conflict.byRoadIds.map(i => `e${i}`).join(', ')})` : ''}${p.parentNote ? ` · ${p.parentNote}` : ''}`] : [])];
  }
  ui.pick = p.stableParcelId ?? null; $('#inspect').textContent = lines.join('\n'); window.__p01p.picked = p.stableParcelId ?? `unallocated:${p.area}`; window.__p01p.pickText = lines.join('\n');
}

const canvas = $('#canvas'); canvas.width = W * DPR; canvas.height = H * DPR; const ctx = canvas.getContext('2d'); ctx.scale(DPR, DPR);
canvas.addEventListener('click', ev => { const r = canvas.getBoundingClientRect(); const w = ui.frame.inv(((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H); const hit = pickables().find(h => inside(ringOf(h.p), w.x, w.z) && !(h.p.holes ?? []).some(hh => inside(hh, w.x, w.z))); showPick(hit); render(); });

// Sensitivity board: the same real block, the same frame; only frontage width and depth change.
function board() {
  const c = buildCase(ui.caseId); const item = c.items[Math.min(ui.block, c.items.length - 1)]; const f = frameOf(c); const out = [];
  $('#view').style.display = 'none'; $('#inspect').style.display = 'none';
  for (const depth of [20, 30, 45]) for (const width of [10, 15, 25]) {
    const r = generateParcels(item.block, c.real ? { ...c.graph, edges: replayGraph(c.city, item.step).edges } : c.graph, c.env, { preferredFrontageM: width, preferredDepthM: depth }, { worldSeed: c.real ? c.city.params.worldSeed : 6202 });
    const el = document.createElement('section'); const cv = document.createElement('canvas'); cv.width = W * DPR; cv.height = H * DPR; const x = cv.getContext('2d'); x.scale(DPR, DPR);
    drawScene(x, c, f, item, 6, { parcels: r.validParcels.map(p => ({ ...p, status: 'committed' })), atBlockStep: true });
    const areas = r.validParcels.map(p => p.parcelArea).sort((a, b) => a - b); const mean = areas.reduce((s, a) => s + a, 0) / (areas.length || 1); const med = areas[Math.floor(areas.length / 2)] ?? 0;
    const m = { width, depth, parcels: r.validParcels.length, meanArea: Math.round(mean), medianArea: Math.round(med), minArea: Math.round(areas[0] ?? 0), maxArea: Math.round(areas.at(-1) ?? 0), meanFrontage: Math.round((r.validParcels.reduce((s, p) => s + p.frontageLength, 0) / (r.validParcels.length || 1)) * 10) / 10, unallocatedShare: Math.round((r.unallocatedArea / r.rasterBlockArea) * 1000) / 1000, invalidRate: Math.round((r.validationSummary.rejected / (r.validationSummary.candidates || 1)) * 1000) / 1000 };
    out.push(m); el.innerHTML = `<h2>Frontage ${width} m · depth ${depth} m</h2>`; el.appendChild(cv);
    const cap = document.createElement('p'); cap.className = 'cap'; cap.textContent = `${m.parcels} parcels · mean ${m.meanArea} m² (median ${m.medianArea}, ${m.minArea}–${m.maxArea}) · mean frontage ${m.meanFrontage} m · unallocated ${Math.round(m.unallocatedShare * 100)} % · invalid candidates ${Math.round(m.invalidRate * 100)} %`; el.appendChild(cap); $('#board').appendChild(el);
  }
  $('#title').textContent = ''; window.__p01p.board = { blockId: item.block.blockId, area: item.result.totalBlockArea, runs: out };
}

try {
  const ids = ['seed6201', 'seed6202', 'seed6203', 'A', 'B1', 'B2', 'B3', 'D', 'E1', 'E2', 'F', 'G'];
  const names = { A: 'Test A · rectangle', B1: 'Test B · irregular', B2: 'Test B · trapezoid', B3: 'Test B · concave', D: 'Test D · no frontage', E1: 'Test E · narrow', E2: 'Test E · wedge', F: 'Test F · water', G: 'Test G · cross-chunk' };
  $('#case').innerHTML = ids.map(id => `<option value="${id}" ${id === ui.caseId ? 'selected' : ''}>${id.startsWith('seed') ? `Seed ${id.slice(4)} (real growth)` : `${names[id]} (fixture)`}</option>`).join('');
  $('#stages').innerHTML = STAGES.map((s, i) => `<button type="button" data-stage="${i + 1}">${i + 1} ${s}</button>`).join(' ');
  $('#stages').addEventListener('click', ev => { const s = ev.target.dataset?.stage; if (s) { ui.stage = Number(s); render(); } });
  $('#case').onchange = ev => { ui.caseId = ev.target.value; ui.block = 0; ui.pick = null; render(); };
  $('#block').onchange = ev => { ui.block = Number(ev.target.value); ui.pick = null; render(); };
  $('#zoom').onclick = () => { ui.zoom = ui.zoom === 'city' ? 'block' : 'city'; render(); };
  if (q.get('board') === 'sensitivity') board(); else render();
  Object.assign(window.__p01p, {
    params: PARCEL_PARAMS,
    summary: id => { const c = buildCase(id); return { blocks: c.items.map(i => ({ blockId: i.block.blockId, valid: i.result.validParcels.map(p => p.stableParcelId).sort(), area: i.result.totalParcelArea })), parcels: c.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep]).sort() }; },
    shownCandidates: () => (ui.item ? ui.item.result.candidates.length : 0), stage: () => ui.stage, caseId: () => ui.caseId,
    pointPx: id => { const hit = pickables().find(h => (h.p.stableParcelId ?? `unallocated:${h.p.area}`) === id); if (!hit) return null; const ring = ringOf(hit.p); const xs = ring.map(p => p.x); const zs = ring.map(p => p.z); let best = null;
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5) if (inside(ring, x, z) && !(hit.p.holes ?? []).some(hh => inside(hh, x, z))) { const d = Math.min(...ring.map((p, i) => { const b = ring[(i + 1) % ring.length]; const dx = b.x - p.x; const dz = b.z - p.z; const t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p.x - t * dx, z - p.z - t * dz); })); if (!best || d > best.d) best = { d, x, z }; }
      const r = canvas.getBoundingClientRect(); return { x: r.left + (ui.frame.X(best) / W) * r.width, y: r.top + (ui.frame.Y(best) / H) * r.height }; },
    pickIds: () => pickables().map(h => h.p.stableParcelId ?? `unallocated:${h.p.area}`),
  });
  $('#status').textContent = 'done'; window.__p01p.ready = true;
} catch (error) { window.__p01p.error = error.message; $('#status').textContent = `ERROR ${error.message}`; throw error; }
