import { replayGraph, simulate } from '../p00b-road-front/roadGrowth.js';
import { blockLedger, deriveBlocks } from './urbanBlocks.js';
import { waterLoopFixture } from './blockFixtures.js';

// A City of Cities — P01-01a block page. Real growth (P00b, junctions on, 40 decisions) on three seeds plus one
// labelled fixture; every polygon comes from deriveBlocks / blockLedger on this page.
window.__p01b = { ready: false, error: null };
const SEEDS = [6201, 6202, 6203]; const BUDGET = 40; const W = 640; const H = 560; const DPR = 2;
const $ = s => document.querySelector(s);
const ui = { step: BUDGET, pick: null };
const ramp = t => { const a = [199, 220, 240]; const b = [31, 90, 166]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; }; // light → dark: older → newer
const cases = [];

function frameOf(nodes, margin = 120) { const xs = nodes.map(n => n.x); const zs = nodes.map(n => n.z); const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 2 * margin; const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cz = (Math.min(...zs) + Math.max(...zs)) / 2; const s = Math.min(W, H) / size; return { X: p => W / 2 + (p.x - cx) * s, Y: p => H / 2 + (p.z - cz) * s, s, size, cx, cz }; }
function draw(c) {
  const { ctx, f, env } = c; ctx.fillStyle = '#fcfcfb'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#9eb5c2'; const n = 110; const st = f.size / n;
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) { const x = f.cx - f.size / 2 + (i + 0.5) * st; const z = f.cz - f.size / 2 + (j + 0.5) * st; if (env.point(x, z).water) ctx.fillRect(f.X({ x: x - st / 2 }), f.Y({ z: z - st / 2 }), st * f.s + 0.6, st * f.s + 0.6); }
  const step = c.real ? ui.step : Infinity; const edges = c.real ? replayGraph(c.city, Math.min(step, c.city.step)).edges : c.graph.edges; const nodes = c.real ? c.city.nodes : c.graph.nodes;
  const blocks = c.all.filter(b => (b.createdAtStep ?? 0) <= step && (b.supersededAtStep == null || b.supersededAtStep > step));
  c.shown = blocks;
  const ring = pts => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(f.X(p), f.Y(p)) : ctx.moveTo(f.X(p), f.Y(p)))); ctx.closePath(); };
  for (const b of blocks) {
    ctx.save(); ring(b.polygon); for (const h of b.holes ?? []) { [...h].reverse().forEach((p, i) => (i ? ctx.lineTo(f.X(p), f.Y(p)) : ctx.moveTo(f.X(p), f.Y(p)))); ctx.closePath(); }
    ctx.fillStyle = c.real ? ramp(Math.min(1, (b.createdAtStep ?? 0) / BUDGET)) : '#9ccfb6'; ctx.fill('evenodd'); ctx.lineWidth = ui.pick === b.blockId ? 3 : 1.2; ctx.strokeStyle = ui.pick === b.blockId ? '#c2187a' : '#0b0b0b'; ring(b.polygon); ctx.stroke(); ctx.restore();
  }
  ctx.lineCap = 'round';
  for (const e of edges) { const a = nodes[e.from]; const z = nodes[e.to]; ctx.strokeStyle = '#cfccc3'; ctx.lineWidth = Math.max(1, e.width * f.s); ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(z), f.Y(z)); ctx.stroke(); }
  for (const e of edges) { const a = nodes[e.from]; const z = nodes[e.to]; ctx.strokeStyle = '#22262a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(z), f.Y(z)); ctx.stroke(); }
  if (c.real) { const o = nodes[c.city.rootNodeId]; ctx.fillStyle = '#c2187a'; ctx.fillRect(f.X(o) - 4, f.Y(o) - 4, 8, 8); }
  const len = f.size > 1500 ? 500 : 100; ctx.fillStyle = 'rgba(252,252,251,0.92)'; ctx.fillRect(W - 30 - len * f.s, H - 34, len * f.s + 16, 28); ctx.fillStyle = '#0b0b0b'; ctx.fillRect(W - 22 - len * f.s, H - 28, len * f.s, 3); ctx.font = '11px Segoe UI, Arial'; ctx.fillStyle = '#52514e'; ctx.fillText(`${len} m`, W - 22 - len * f.s, H - 12);
  c.status.textContent = c.real ? `step ${Math.min(step, c.city.step)}: ${blocks.length} block(s) · graph cycles ${c.summary.graphCycles} = faces ${c.summary.planarFaces} at the last step` : `${blocks.length} block(s)`;
}
function panel(c) {
  const el = document.createElement('section'); el.id = `panel-${c.id}`;
  el.innerHTML = `<h2>${c.title}</h2><span class="tag ${c.real ? 'real' : 'fixture'}">${c.real ? 'Real P00b growth output' : 'Controlled geometry fixture'}</span>`;
  const cv = document.createElement('canvas'); cv.width = W * DPR; cv.height = H * DPR; el.appendChild(cv);
  const cap = document.createElement('p'); cap.className = 'cap'; el.appendChild(cap); c.status = cap;
  $('#panels').insertBefore(el, $('#inspect'));
  c.ctx = cv.getContext('2d'); c.ctx.scale(DPR, DPR); c.canvas = cv;
  cv.addEventListener('click', ev => { const r = cv.getBoundingClientRect(); const px = ((ev.clientX - r.left) / r.width) * W; const py = ((ev.clientY - r.top) / r.height) * H; const hit = [...c.shown].reverse().find(b => insidePx(c, b.polygon, px, py) && !(b.holes ?? []).some(h => insidePx(c, h, px, py))); ui.pick = hit?.blockId ?? null; showPick(c, hit); cases.forEach(draw); });
}
function insidePx(c, ring, x, y) { let k = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = { x: c.f.X(ring[i]), y: c.f.Y(ring[i]) }; const b = { x: c.f.X(ring[j]), y: c.f.Y(ring[j]) }; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) k = !k; } return k; }
function showPick(c, b) {
  if (!b) { $('#inspect').textContent = 'Selected block\nNone (click inside a block).'; return; }
  const v = b.validation; const lines = [`Selected block · ${c.real ? 'real P00b growth output' : 'controlled geometry fixture'}`, `${b.blockId} · city ${b.cityId}`, `buildable area ${Math.round(b.buildableArea)} m² (face between centrelines ${Math.round(b.facePolygonArea)} m²)${(b.holes ?? []).length ? ` · ${b.holes.length} hole(s), water boundary ${Math.round(b.waterBoundaryM)} m` : ''}`,
    `created at growth step ${b.createdAtStep ?? 'n/a (fixture)'}${b.supersededAtStep != null ? ` · superseded at step ${b.supersededAtStep}` : ''} · source growth events ${(b.sourceGrowthEvents ?? []).join(', ') || 'Not Available'}`,
    `frontage: ${b.frontageEdges.map(fr => `e${fr.roadId} ${Math.round(fr.lengthM)} m (order ${fr.order}, ${fr.widthM} m wide)`).join('; ')}`,
    `validation: ${Object.entries(v.checks).map(([k, ok]) => `${k} ${ok ? '✓' : '✗'}`).join(' · ')}`, `closest road band ${v.minRoadBandClearanceM} m (e${v.closestRoadId}) · dry samples ${v.drySamples}, wet ${v.wetSamples}, shoreline ${v.shorelineSamples}`];
  $('#inspect').textContent = lines.join('\n'); window.__p01b.picked = b.blockId; window.__p01b.pickText = lines.join('\n');
}

try {
  for (const seed of SEEDS) {
    const city = simulate({ worldSeed: seed }, BUDGET, { junctions: true }); const L = blockLedger(city);
    const summary = deriveBlocks({ cityId: city.cityId, nodes: city.nodes, edges: city.edges }, city.env);
    cases.push({ id: `seed${seed}`, title: `Seed ${seed} · 40 decisions · junctions on`, real: true, city, env: city.env, all: L.all, events: L.events, summary, f: frameOf(city.nodes) });
  }
  const g = waterLoopFixture();
  if (g) { const d = deriveBlocks(g, g.env); cases.push({ id: 'water-fixture', title: `Water-constrained block · ${g.label}`, real: false, graph: g, env: g.env, all: d.blocks.filter(b => b.validationStatus === 'valid'), summary: d, f: frameOf(g.nodes, 80) }); }
  cases.forEach(panel); cases.forEach(draw);
  $('#step').oninput = ev => { ui.step = Number(ev.target.value); $('#stepLabel').textContent = String(ui.step); cases.forEach(draw); };
  Object.assign(window.__p01b, {
    seeds: Object.fromEntries(cases.map(c => [c.id, { ids: c.all.map(b => b.blockId).sort(), final: c.summary.blocks.filter(b => b.validationStatus === 'valid').map(b => b.blockId).sort(), cycles: c.summary.graphCycles, faces: c.summary.planarFaces, events: (c.events ?? []).map(e => `${e.step}:+${e.created.length}/-${e.superseded.length}`) }])),
    shown: id => cases.find(c => c.id === id).shown.map(b => b.blockId),
    centroidPx: (id, blockId) => { const c = cases.find(x => x.id === id); const b = c.all.find(x => x.blockId === blockId); const r = c.canvas.getBoundingClientRect(); let best = null; const xs = b.polygon.map(p => p.x); const zs = b.polygon.map(p => p.z); for (let x = Math.min(...xs); x <= Math.max(...xs); x += 4) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 4) { const px = c.f.X({ x }); const py = c.f.Y({ z }); if (insidePx(c, b.polygon, px, py) && !(b.holes ?? []).some(h => insidePx(c, h, px, py))) { const d = Math.min(...b.polygon.map(p => Math.hypot(c.f.X(p) - px, c.f.Y(p) - py))); if (!best || d > best.d) best = { d, px, py }; } } return { x: r.left + (best.px / W) * r.width, y: r.top + (best.py / H) * r.height }; },
  });
  $('#status').textContent = 'done'; window.__p01b.ready = true;
} catch (error) { window.__p01b.error = error.message; $('#status').textContent = `ERROR ${error.message}`; throw error; }
