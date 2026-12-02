import { replayGraph } from '../p00b-road-front/roadGrowth.js';
import { morphology } from '../p00b-road-front/metrics.js';
import { generateParcels } from '../p01-road-to-plot/parcels.js';
import { DNA_CONTRACT, HARD, PROFILES, fabricMetrics, growCity, parcelParams } from './cityDNA.js';
import { createWorld, crossCityConflicts } from '../p03-two-city/world.js';

// A City of Cities — P02-02a comparison page. Every drawing comes from growCity() (shared engine) on this page.
window.__p02 = { ready: false, error: null };
const q = new URLSearchParams(location.search);
const W = 760; const H = 620; const DPR = 2; const SIDES = ['chicago', 'fez'];
const $ = s => document.querySelector(s);
const LAYERS = [['terrain', 'Terrain'], ['roads', 'Road network'], ['junctions', 'Junctions / cycles'], ['blocks', 'Urban blocks'], ['parcels', 'Parcels'], ['buildings', 'Buildings (Pending)'], ['intensity', 'Intensity (Pending)']];
const ui = { seed: Number(q.get('seed') ?? 6202), step: Number(q.get('step') ?? HARD.budget), layer: q.get('layer') ?? 'parcels', pick: null };
const runs = new Map(); const runOf = (k, s, budget = HARD.budget) => { const key = `${k}|${s}|${budget}`; if (!runs.has(key)) runs.set(key, growCity(PROFILES[k], s, budget)); return runs.get(key); };
const TONES = ['#e9d9b8', '#d9c8a2', '#efe3c8', '#d2bf96'];

// One frame for both sides: union of both final networks (same world range, same scale), or a given window.
function frameFor(list, win) {
  let x0; let x1; let z0; let z1;
  if (win) ({ x0, x1, z0, z1 } = win); else { const pts = list.flatMap(r => r.city.nodes); x0 = Math.min(...pts.map(p => p.x)) - 120; x1 = Math.max(...pts.map(p => p.x)) + 120; z0 = Math.min(...pts.map(p => p.z)) - 120; z1 = Math.max(...pts.map(p => p.z)) + 120; }
  const s = Math.min(W / (x1 - x0), H / (z1 - z0)); const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
  return { s, cx, cz, X: p => W / 2 + (p.x - cx) * s, Y: p => H / 2 + (p.z - cz) * s, inv: (px, py) => ({ x: cx + (px - W / 2) / s, z: cz + (py - H / 2) / s }), w: W / s, h: H / s };
}
function ring(ctx, f, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(f.X(p), f.Y(p)) : ctx.moveTo(f.X(p), f.Y(p)))); ctx.closePath(); }
function onCycle(edges) { // an edge is on a cycle when its ends stay connected without it
  const adj = new Map(); for (const e of edges) for (const [u, v] of [[e.from, e.to], [e.to, e.from]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push([v, e.id]); }
  return new Set(edges.filter(e => { const seen = new Set([e.from]); const st = [e.from]; while (st.length) { const u = st.pop(); for (const [v, id] of adj.get(u)) if (id !== e.id && !seen.has(v)) { if (v === e.to) return true; seen.add(v); st.push(v); } } return false; }).map(e => e.id));
}
function draw(ctx, run, f, layer, step, opts = {}) {
  // opts.overlay: a further city on the same canvas (P03-00 world view): no background, no scale bar; opts.tint: city colour.
  const { city } = run; const env = city.env; if (!opts.overlay) { ctx.fillStyle = '#fcfcfb'; ctx.fillRect(0, 0, W, H); }
  const n = opts.overlay ? 0 : 150; const st = f.w / 150; const rows = Math.ceil(f.h / st) + 1;
  for (let i = 0; i < n; i += 1) for (let j = 0; j < rows; j += 1) { const x = f.cx - f.w / 2 + (i + 0.5) * st; const z = f.cz - f.h / 2 + (j + 0.5) * st; const p = env.point(x, z);
    if (p.water) ctx.fillStyle = '#9eb5c2'; else if (layer === 'terrain') { const t = Math.max(0, Math.min(1, (p.elevation - 10) / 110)); ctx.fillStyle = `rgb(${Math.round(236 - 70 * t)},${Math.round(232 - 60 * t)},${Math.round(214 - 70 * t)})`; } else continue;
    ctx.fillRect(f.X({ x: x - st / 2 }), f.Y({ z: z - st / 2 }), st * f.s + 0.6, st * f.s + 0.6); }
  const g = replayGraph(city, Math.min(step, city.step)); const edges = g.edges; const nodes = city.nodes;
  if (layer === 'blocks' || layer === 'parcels') for (const b of run.blocks.all.filter(b => b.createdAtStep <= step && (b.supersededAtStep == null || b.supersededAtStep > step))) { ring(ctx, f, b.polygon); ctx.fillStyle = layer === 'blocks' ? '#d9cfb8' : '#f0ece2'; ctx.fill(); ctx.strokeStyle = '#8f8878'; ctx.lineWidth = 0.8; ctx.stroke(); }
  if (layer === 'parcels') run.parcels.parcels.filter(p => p.createdAtStep <= step).forEach((p, i) => { const conflict = p.conflict && p.conflict.step <= step; ring(ctx, f, p.parcelPolygon); ctx.fillStyle = conflict ? '#f3c1d9' : TONES[i % 4]; ctx.fill(); ctx.strokeStyle = ui.pick === p.stableParcelId ? '#c2187a' : '#5a5246'; ctx.lineWidth = ui.pick === p.stableParcelId ? 3 : 0.5; ctx.stroke(); });
  const cyc = layer === 'junctions' ? onCycle(edges) : null; ctx.lineCap = 'round';
  for (const e of edges) { const a = nodes[e.from]; const b = nodes[e.to]; ctx.strokeStyle = 'rgba(200,196,186,0.9)'; ctx.lineWidth = Math.max(1, e.width * f.s); ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(b), f.Y(b)); ctx.stroke(); }
  for (const e of edges) { const a = nodes[e.from]; const b = nodes[e.to]; ctx.strokeStyle = ui.pick === `${run.dna.id}:e${e.id}` ? '#c2187a' : cyc?.has(e.id) ? '#1f6fb2' : (opts.tint ?? '#22262a'); ctx.lineWidth = ui.pick === `${run.dna.id}:e${e.id}` ? 4 : cyc?.has(e.id) ? 2.2 : 1.2; ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(b), f.Y(b)); ctx.stroke(); }
  if (layer === 'junctions') { const deg = new Map(); for (const e of edges) for (const id of [e.from, e.to]) deg.set(id, (deg.get(id) ?? 0) + 1); for (const [id, d] of deg) { if (d === 2) continue; const p = nodes[id]; ctx.fillStyle = d >= 3 ? '#b3261e' : '#e07b00'; ctx.beginPath(); ctx.arc(f.X(p), f.Y(p), d >= 3 ? 4 : 3, 0, 7); ctx.fill(); } }
  if (opts.candidates) for (const c of opts.candidates) { const pl = c.proposedPolyline; ctx.strokeStyle = { grade: '#e07b00', water: '#1f6fb2', junction: '#7a3fb0', clearance: '#8b8b8b' }[c.reason?.split(':')[0]] ?? '#b3261e'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(f.X(pl[0]), f.Y(pl[0])); ctx.lineTo(f.X(pl.at(-1)), f.Y(pl.at(-1))); ctx.stroke(); ctx.setLineDash([]); }
  if (opts.conflicts) for (const c of opts.conflicts) { const pl = c.polyline; ctx.strokeStyle = '#d0021b'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(f.X(pl[0]), f.Y(pl[0])); ctx.lineTo(f.X(pl.at(-1)), f.Y(pl.at(-1))); ctx.stroke(); ctx.setLineDash([]); const e = pl.at(-1); ctx.beginPath(); ctx.moveTo(f.X(e) - 5, f.Y(e) - 5); ctx.lineTo(f.X(e) + 5, f.Y(e) + 5); ctx.moveTo(f.X(e) + 5, f.Y(e) - 5); ctx.lineTo(f.X(e) - 5, f.Y(e) + 5); ctx.stroke(); }
  const o = nodes[city.rootNodeId]; ctx.fillStyle = opts.tint ?? '#c2187a'; ctx.fillRect(f.X(o) - 5, f.Y(o) - 5, 10, 10); if (opts.tint) { ctx.font = 'bold 12px Segoe UI, Arial'; ctx.fillText(`${city.cityId} origin`, f.X(o) + 8, f.Y(o) - 8); }
  if (opts.overlay) return;
  const len = f.w > 1500 ? 500 : f.w > 600 ? 200 : 100; ctx.fillStyle = 'rgba(252,252,251,0.94)'; ctx.fillRect(W - 34 - len * f.s, H - 34, len * f.s + 20, 28); ctx.fillStyle = '#0b0b0b'; ctx.fillRect(W - 24 - len * f.s, H - 28, len * f.s, 3); ctx.font = '11px Segoe UI, Arial'; ctx.fillStyle = '#52514e'; ctx.fillText(`${len} m`, W - 24 - len * f.s, H - 12);
  if (layer === 'buildings' || layer === 'intensity') { ctx.fillStyle = 'rgba(252,252,251,0.86)'; ctx.fillRect(0, H / 2 - 30, W, 60); ctx.fillStyle = '#52514e'; ctx.font = '15px Segoe UI, Arial'; ctx.fillText(`${layer === 'buildings' ? 'Buildings' : 'Intensity field'}: Pending (${layer === 'buildings' ? 'P02-01a' : 'P02-01b'} not implemented); nothing is drawn in its place`, 24, H / 2 + 5); }
}
function caption(run, step) {
  const g = replayGraph(run.city, Math.min(step, run.city.step)); const len = g.edges.reduce((s, e) => s + e.length, 0); const blocks = run.blocks.all.filter(b => b.createdAtStep <= step && (b.supersededAtStep == null || b.supersededAtStep > step)).length; const parcels = run.parcels.parcels.filter(p => p.createdAtStep <= step).length;
  const n = run.dna.network; const p = run.dna.parcel;
  return `step ${Math.min(step, run.city.step)} of ${HARD.budget} · roads ${g.edges.length}, ${(len / 1000).toFixed(2)} km · blocks ${blocks} · parcels ${parcels} · buildings Pending\nDNA: persistence ${n.directionalPersistence}, branching ${n.branchingTendency}, segment ${n.segmentLengthM} m, terrain ${n.terrainSensitivity}; parcel ${p.preferredFrontageM} m × ${p.preferredDepthM} m, irregularity ${p.irregularity} · shared: max grade ${HARD.maxGrade}, junctions on, min parcel ${HARD.minParcelAreaM2} m²`;
}
const panels = {}; for (const k of SIDES) { const el = $(`#panel-${k}`); const cv = el.querySelector('canvas'); cv.width = W * DPR; cv.height = H * DPR; const ctx = cv.getContext('2d'); ctx.scale(DPR, DPR); panels[k] = { el, cv, ctx, cap: el.querySelector('.cap') }; }
function render() {
  if (WORLD) return renderWorld();
  const pair = SIDES.map(k => runOf(k, ui.seed)); const f = frameFor(pair); ui.frame = f;
  SIDES.forEach((k, i) => { draw(panels[k].ctx, pair[i], f, ui.layer, ui.step); panels[k].cap.textContent = caption(pair[i], ui.step); });
  document.querySelectorAll('#layers button').forEach(b => b.classList.toggle('on', b.dataset.layer === ui.layer)); $('#stepLabel').textContent = String(ui.step);
}
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]; const b = r[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
function inspect(k, w, worldRun = null) {
  const run = worldRun ?? runOf(k, ui.seed); const { city } = run; const edges = replayGraph(city, Math.min(ui.step, city.step)).edges; const dna = run.dna; let lines;
  const parcel = ui.layer === 'parcels' ? run.parcels.parcels.filter(p => p.createdAtStep <= ui.step).find(p => inside(p.parcelPolygon, w.x, w.z)) : null;
  const near = edges.map(e => ({ e, d: segD(w, city.nodes[e.from], city.nodes[e.to]) })).sort((a, b) => a.d - b.d)[0];
  const head = [`${dna.label} · status ${dna.status} · seed ${ui.seed}${worldRun ? ` · city id ${city.cityId} · origin (${city.origin.site.x}, ${city.origin.site.z}) · cross-city conflicts ${crossCityConflicts(city).length}` : ''}`, `DNA network ${JSON.stringify(dna.network)}`, `DNA parcel ${JSON.stringify(dna.parcel)} · building ${DNA_CONTRACT.building.status} · feedback ${DNA_CONTRACT.feedback.status}`];
  if (parcel) { ui.pick = parcel.stableParcelId; lines = [...head, `parcel ${parcel.stableParcelId} · block ${parcel.parentBlockId}`, `area ${parcel.parcelArea} m² · frontage ${parcel.frontageLength} m on e${parcel.relatedRoadId} · depth ${parcel.estimatedDepth} m${parcel.corner ? ' · corner lot' : ''}`, `rule: ${parcel.subdivisionRule}`, `created at growth step ${parcel.createdAtStep} · status ${parcel.status}${parcel.conflict ? ` (${parcel.conflict.note}, step ${parcel.conflict.step})` : ''}`]; }
  else if (near && near.d * ui.frame.s < 12) {
    const e = near.e; ui.pick = `${k}:e${e.id}`; const ev = city.history.find(h => h.step === e.step); const sel = ev?.candidates.find(c => c.candidateId === ev.selected);
    const rej = {}; for (const c of ev?.candidates ?? []) if (c.status === 'rejected') { const r = c.reason.split(':')[0]; rej[r] = (rej[r] ?? 0) + 1; }
    const top = [...(ev?.candidates ?? [])].filter(c => c.status !== 'rejected').sort((a, b) => b.score - a.score).slice(0, 4);
    lines = [...head, `road e${e.id} · order ${e.order} · ${Math.round(e.length)} m · width ${e.width} m · max grade ${e.maxGrade}`, `growth step ${e.step} · selected ${ev?.selected ?? 'n/a'} from front ${ev?.sourceFrontId ?? 'n/a'} (${ev?.candidates.length ?? 0} candidates)`,
      `selected score ${sel?.score ?? 'n/a'} · terms ${JSON.stringify(sel?.terms ?? {})}`, `best feasible scores: ${top.map(c => `${c.kind} ${c.score}`).join(', ') || 'none'}`, `rejections at this step: ${Object.entries(rej).map(([r, n]) => `${r} ${n}`).join(', ') || 'none'}`];
  } else { ui.pick = null; lines = [...head, 'Nothing selected (click a road, or a parcel in the Parcels layer).']; }
  $('#inspect').textContent = lines.join('\n'); window.__p02.picked = ui.pick; window.__p02.pickText = lines.join('\n');
}
for (const k of SIDES) panels[k].cv.addEventListener('click', ev => { const r = panels[k].cv.getBoundingClientRect(); const w = ui.frame.inv(((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H);
  if (!WORLD) { inspect(k, w); render(); return; }
  // World view: the shown city with a parcel under the click, else the one with the nearest road.
  const shown = worldShown(); const dist = run => Math.min(...replayGraph(run.city, Math.min(ui.step, run.city.step)).edges.map(e => segD(w, run.city.nodes[e.from], run.city.nodes[e.to])));
  const hit = shown.find(run => ui.layer === 'parcels' && run.parcels.parcels.some(p => p.createdAtStep <= ui.step && inside(p.parcelPolygon, w.x, w.z))) ?? [...shown].sort((a, b) => dist(a) - dist(b))[0];
  inspect(hit.dna.id, w, hit); render(); });

// P03-00 world view (?world=1): both cities of one world on one canvas, same engine; filter All / Chicago / Fez.
const WORLD = q.get('world') === '1'; const TINT = { chicago: '#1f5fa0', fez: '#c96a12' }; ui.city = q.get('city') ?? 'all';
const worlds = new Map(); const worldOf = s => { if (!worlds.has(s)) worlds.set(s, createWorld(s)); return worlds.get(s); };
const worldShown = () => worldOf(ui.seed).cities.filter(r => ui.city === 'all' || r.dna.id === ui.city);
function renderWorld() {
  const w = worldOf(ui.seed); const shown = worldShown(); const f = frameFor(shown); ui.frame = f; const P = panels.chicago;
  shown.forEach((r, i) => draw(P.ctx, r, f, ui.layer, ui.step, { overlay: i > 0, tint: TINT[r.dna.id], conflicts: crossCityConflicts(r.city, ui.step) }));
  const [a, b] = w.cities.map(r => r.city.origin.site); const d = a && b ? Math.round(Math.hypot(a.x - b.x, a.z - b.z)) : null;
  P.el.querySelector('h2').textContent = `World seed ${ui.seed} · ${ui.city === 'all' ? 'all cities' : ui.city} · one shared environment`;
  P.el.querySelector('.tag').textContent = 'Real two-city world (P03-00)';
  P.cap.textContent = [`origin distance ${d ?? 'n/a'} m (minimum ${w.rules.minOriginSpacingM} m) · step ${ui.step} of ${w.rules.budgetPerCity} per city · order: Chicago step r, Fez step r · red dashed: CrossCitySpatialConflict`,
    ...w.cities.map(r => { const g = replayGraph(r.city, Math.min(ui.step, r.city.step)); return `${r.dna.label} (${TINT[r.dna.id]}): origin (${r.city.origin.site.x}, ${r.city.origin.site.z}) · ${r.city.status} · ${g.edges.length} roads, ${(g.edges.reduce((s, e) => s + e.length, 0) / 1000).toFixed(2)} km · cross-city conflicts ${crossCityConflicts(r.city, ui.step).length} · blocks ${r.blocks.all.filter(x => x.createdAtStep <= ui.step && (x.supersededAtStep == null || x.supersededAtStep > ui.step)).length} · parcels ${r.parcels.parcels.filter(p => p.createdAtStep <= ui.step).length} · buildings Pending`; })].join('\n');
  document.querySelectorAll('#layers button').forEach(x => x.classList.toggle('on', x.dataset.layer === ui.layer)); document.querySelectorAll('#cities button').forEach(x => x.classList.toggle('on', x.dataset.city === ui.city)); $('#stepLabel').textContent = String(ui.step);
}

// Boards (real outputs only).
function panel(title, cap, drawFn, cls = '') { const el = document.createElement('section'); if (cls) el.className = cls; el.innerHTML = `<h2>${title}</h2>`; const cv = document.createElement('canvas'); cv.width = W * DPR; cv.height = H * DPR; const ctx = cv.getContext('2d'); ctx.scale(DPR, DPR); drawFn(ctx); el.appendChild(cv); const p = document.createElement('p'); p.className = 'cap'; p.textContent = cap; el.appendChild(p); $('#board').appendChild(el); }
const short = m => `${(m.growth.lengthM / 1000).toFixed(2)} km · entropy ${m.directional.angularEntropy} · orthogonal ${m.directional.orthogonalCoherence} · tip turn ${m.directional.parentChildChangeDeg.tip}° · junctions/km ${m.junctions.junctionsPerKm} · cycle rank ${m.cycles.cycleRank}`;
function boardNetwork() { $('#board').className = 'g2'; for (const s of [6201, 6202, 6203]) { const pair = SIDES.map(k => runOf(k, s)); const f = frameFor(pair); pair.forEach(r => { const m = morphology(r.city); panel(`Seed ${s} · ${r.dna.label}`, `Actual result · ${short(m)}`, ctx => draw(ctx, r, f, 'junctions', HARD.budget)); }); } }
// P02-02b Lite: every profile × 3 seeds; one frame per seed row (same world range and scale for all profiles); shared layer.
function boardCities() { const ks = Object.keys(PROFILES); $('#board').className = 'g3'; for (const s of [6201, 6202, 6203]) { const row = ks.map(k => runOf(k, s)); const f = frameFor(row); row.forEach(r => { const m = morphology(r.city); panel(`Seed ${s} · ${r.dna.label}`, `Actual result · ${(m.growth.lengthM / 1000).toFixed(2)} km · tip turn ${m.directional.parentChildChangeDeg.tip}° · grade refusals ${m.environment.gradeRejections} · junctions ${m.junctions.junctions}, cycle rank ${m.cycles.cycleRank} · blocks ${r.blocks.blocks.length} · parcels ${r.parcels.parcels.length} · buildings Pending (P02-01a)`, ctx => draw(ctx, r, f, ui.layer, HARD.budget)); }); } }
function boardFabric() { $('#board').className = 'g2'; const s = ui.seed; const pair = SIDES.map(k => runOf(k, s)); const o = pair[0].city.nodes[pair[0].city.rootNodeId]; const win = { x0: o.x - 330, x1: o.x + 330, z0: o.z - 270, z1: o.z + 270 };
  for (const [f, label] of [[frameFor(pair), 'full extent (shared frame)'], [frameFor(pair, win), 'same 660 m × 540 m window around the shared origin']]) pair.forEach(r => { const fm = fabricMetrics(r); panel(`Seed ${s} · ${r.dna.label} · ${label}`, `Actual result · blocks ${fm.blocks.valid} (median ${Math.round(fm.blocks.areaMedian)} m²) · parcels ${fm.parcels.valid} (median ${Math.round(fm.parcels.areaMedian)} m², frontage ${fm.parcels.frontageMedian} m) · buildings Pending`, ctx => draw(ctx, r, f, 'parcels', HARD.budget)); }); }
function boardAttribution() { $('#board').className = 'g2'; const A = window.__p02.attribution; const { block, graph, env } = A.fixed; const f = (() => { const xs = block.polygon.map(p => p.x); const zs = block.polygon.map(p => p.z); return frameFor([], { x0: Math.min(...xs) - 30, x1: Math.max(...xs) + 30, z0: Math.min(...zs) - 30, z1: Math.max(...zs) + 30 }); })();
  for (const k of SIDES) { const r = generateParcels(block, graph, env, parcelParams(PROFILES[k]), { worldSeed: ui.seed }); A.parcelRuns[k] = { parcels: r.validParcels.length, median: Math.round([...r.validParcels.map(p => p.parcelArea)].sort((a, b) => a - b)[Math.floor(r.validParcels.length / 2)] ?? 0), unallocated: Math.round((r.unallocatedArea / r.rasterBlockArea) * 1000) / 1000 };
    panel(`Parcel DNA only · ${PROFILES[k].label}`, `Controlled comparison: same real block ${block.blockId} (${Math.round(block.buildableArea)} m², neutral network, seed ${ui.seed}); parcel DNA ${JSON.stringify(PROFILES[k].parcel)} → ${A.parcelRuns[k].parcels} parcels, median ${A.parcelRuns[k].median} m², unallocated ${Math.round(A.parcelRuns[k].unallocated * 100)} %`, ctx => { ctx.fillStyle = '#fcfcfb'; ctx.fillRect(0, 0, W, H); ring(ctx, f, block.polygon); ctx.fillStyle = '#f0ece2'; ctx.fill(); r.validParcels.forEach((p, i) => { ring(ctx, f, p.parcelPolygon); ctx.fillStyle = TONES[i % 4]; ctx.fill(); ctx.strokeStyle = '#5a5246'; ctx.lineWidth = 0.7; ctx.stroke(); }); ctx.lineCap = 'round'; for (const e of graph.edges) { const a = graph.nodes[e.from]; const b = graph.nodes[e.to]; ctx.strokeStyle = 'rgba(200,196,186,0.9)'; ctx.lineWidth = e.width * f.s; ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(b), f.Y(b)); ctx.stroke(); ctx.strokeStyle = '#22262a'; ctx.lineWidth = 1; ctx.stroke(); } }); }
  const t = document.createElement('section'); t.className = 'wide'; t.innerHTML = `<h2>Network DNA, one parameter at a time (Chicago base; each row switches one parameter to the Fez value; mean of seeds 6201–6203)</h2><table><tr><th>Run</th><th>Length km</th><th>Entropy</th><th>Orthogonal</th><th>Tip turn °</th><th>Junctions / km</th><th>Cycle rank</th><th>Extent m</th></tr>${A.swaps.map(r => `<tr><td>${r.label}</td><td>${r.km}</td><td>${r.entropy}</td><td>${r.orth}</td><td>${r.tip}</td><td>${r.jkm}</td><td>${r.rank}</td><td>${r.extent}</td></tr>`).join('')}</table><p class="cap">Actual results (12 runs + 6 profile runs). Controlled comparison: everything else equal.</p>`; $('#board').appendChild(t); }
function boardMetrics() { $('#board').className = 'g3'; const rows = window.__p02.metricsRows; const keys = [['entropy', 'Angular entropy'], ['orth', 'Orthogonal coherence'], ['tip', 'Tip turn (°)'], ['jkm', 'Junctions per km'], ['rank', 'Cycle rank'], ['blockMedian', 'Block median area (m²)'], ['parcelMedian', 'Parcel median area (m²)'], ['frontage', 'Parcel median frontage (m)'], ['irregularity', 'Parcel irregularity'], ['unallocated', 'Unallocated share'], ['perDecisionKm', 'Road km per decision'], ['gradeRej', 'Grade rejections per decision']];
  for (const [k, label] of keys) { const el = document.createElement('section'); const max = Math.max(...rows.map(r => r[k])) || 1; const bw = 34; const svg = `<svg viewBox="0 0 330 170" role="img" aria-label="${label}">${[6201, 6202, 6203].map((s, i) => SIDES.map((d, j) => { const r = rows.find(x => x.seed === s && x.dna === d); const hgt = (r[k] / max) * 110; const x = 20 + i * 104 + j * (bw + 4); return `<rect x="${x}" y="${130 - hgt}" width="${bw}" height="${hgt}" fill="${d === 'chicago' ? '#1f5fa0' : '#c96a12'}"/><text x="${x + bw / 2}" y="${124 - hgt}" font-size="10" text-anchor="middle" fill="#22262a">${r[k]}</text>`; }).join('') + `<text x="${20 + i * 104 + bw}" y="148" font-size="11" text-anchor="middle" fill="#52514e">${s}</text>`).join('')}<rect x="20" y="156" width="10" height="10" fill="#1f5fa0"/><text x="34" y="165" font-size="11" fill="#22262a">Chicago</text><rect x="100" y="156" width="10" height="10" fill="#c96a12"/><text x="114" y="165" font-size="11" fill="#22262a">Fez</text></svg>`;
    el.innerHTML = `<h2>${label}</h2>${svg}`; $('#board').appendChild(el); }
  const note = document.createElement('section'); note.className = 'wide'; note.innerHTML = '<p class="cap">Actual results, 40 decisions per run, same origin per seed. Building coverage and intensity: Pending (P02-01a, P02-01b). Three seeds are an exploratory sample.</p>'; $('#board').appendChild(note); }
function boardFailure() { $('#board').className = 'g2'; const F = window.__p02.failure; const pair = SIDES.map(k => runOf(k, 6201, F.budget)); const f = frameFor(pair); const last = pair[0].city.history.at(-1);
  panel(`Seed 6201 · Chicago · stalled at step ${F.step}`, `Actual result. ${last.reason}; refused candidates of the last decision dashed (orange grade, blue water, purple junction, grey clearance): ${Object.entries(last.rejectionsByType).map(([r, n]) => `${r} ${n}`).join(', ')}. Not repaired by hand.`, ctx => draw(ctx, pair[0], f, 'terrain', F.budget, { candidates: last.candidates }));
  panel(`Seed 6201 · Fez · same terrain, same decision budget (${F.budget})`, `Actual result: ${pair[1].city.status} at step ${pair[1].city.step}, ${pair[1].city.fronts.length} active fronts. The same terrain stops one behaviour and not the other.`, ctx => draw(ctx, pair[1], f, 'terrain', F.budget)); }

try {
  $('#seed').value = String(ui.seed); $('#step').value = String(ui.step);
  $('#layers').innerHTML = LAYERS.map(([k, l]) => `<button type="button" data-layer="${k}" class="${k === 'buildings' || k === 'intensity' ? 'pending' : ''}">${l}</button>`).join(' ');
  $('#layers').addEventListener('click', ev => { const l = ev.target.dataset?.layer; if (!l) return; ui.layer = l; if (q.get('board') === 'cities') { $('#board').innerHTML = ''; boardCities(); document.querySelectorAll('#layers button').forEach(b => b.classList.toggle('on', b.dataset.layer === l)); } else render(); });
  if (WORLD) { $('#panel-fez').style.display = 'none'; $('#panel-chicago').style.gridColumn = '1 / -1'; const s = document.createElement('span'); s.id = 'cities'; s.innerHTML = ['all', 'chicago', 'fez'].map(c => `<button type="button" data-city="${c}">${c === 'all' ? 'All' : PROFILES[c].label.split(' ')[0]}</button>`).join(' '); $('#bar').appendChild(s); s.addEventListener('click', ev => { const c = ev.target.dataset?.city; if (c) { ui.city = c; ui.pick = null; render(); } }); }
  $('#seed').onchange = ev => { ui.seed = Number(ev.target.value); ui.pick = null; render(); };
  $('#step').oninput = ev => { ui.step = Number(ev.target.value); render(); };
  const board = q.get('board');
  if (board) {
    for (const k of SIDES) $(`#panel-${k}`).style.display = 'none'; $('#inspect').style.display = 'none';
    if (board === 'cities') { for (const el of ['#seed', '#step', '#stepLabel', 'label[for=seed]', 'label[for=step]']) $(el).style.display = 'none'; document.querySelectorAll('#layers button').forEach(b => b.classList.toggle('on', b.dataset.layer === ui.layer)); } else $('#bar').style.display = 'none'; // the cities board keeps the layer buttons
    if (board === 'attribution') window.__p02.attribution = await (await import('./attribution.js')).attribution(ui.seed);
    if (board === 'metrics') window.__p02.metricsRows = (await import('./attribution.js')).metricsRows(runOf);
    if (board === 'failure') window.__p02.failure = { budget: 138, step: 138 };
    ({ cities: boardCities, network: boardNetwork, fabric: boardFabric, attribution: boardAttribution, metrics: boardMetrics, failure: boardFailure })[board]();
  } else render();
  Object.assign(window.__p02, {
    signature: (k, s, budget = HARD.budget) => { const r = runOf(k, s, budget); return { edges: r.city.edges.map(e => [e.id, e.from, e.to, Math.round(e.length * 1000)]), blocks: r.blocks.all.map(b => [b.blockId, b.createdAtStep, b.supersededAtStep]), parcels: r.parcels.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep]).sort(), status: r.city.status, step: r.city.step }; },
    layer: () => ui.layer, step: () => ui.step, city: () => ui.city,
    worldSignature: s => worldOf(s).cities.map(r => ({ cityId: r.city.cityId, origin: r.city.origin.site, status: r.city.status, step: r.city.step, edges: r.city.edges.map(e => [e.id, e.from, e.to, Math.round(e.length * 1000)]), blocks: r.blocks.all.map(b => [b.blockId, b.createdAtStep, b.supersededAtStep]), parcels: r.parcels.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep]).sort(), conflicts: crossCityConflicts(r.city).length })),
    worldRoadPx: (cityId, edgeId) => { const r = worldShown().find(x => x.city.cityId === cityId); const e = r.city.edges.find(x => x.id === edgeId); const a = r.city.nodes[e.from]; const b = r.city.nodes[e.to]; const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; const rc = panels.chicago.cv.getBoundingClientRect(); return { x: rc.left + (ui.frame.X(m) / W) * rc.width, y: rc.top + (ui.frame.Y(m) / H) * rc.height }; },
    roadPx: (k, edgeId) => { const r = runOf(k, ui.seed); const e = replayGraph(r.city, Math.min(ui.step, r.city.step)).edges.find(x => x.id === edgeId); const a = r.city.nodes[e.from]; const b = r.city.nodes[e.to]; const m = { x: a.x + (b.x - a.x) * 0.5, z: a.z + (b.z - a.z) * 0.5 }; const rc = panels[k].cv.getBoundingClientRect(); return { x: rc.left + (ui.frame.X(m) / W) * rc.width, y: rc.top + (ui.frame.Y(m) / H) * rc.height }; },
  });
  $('#status').textContent = 'done'; window.__p02.ready = true;
} catch (error) { window.__p02.error = error.message; $('#status').textContent = `ERROR ${error.message}`; throw error; }
