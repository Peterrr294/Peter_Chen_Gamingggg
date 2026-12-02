import { buildCases } from './cases.js';
import { BLOCK_CONTRACT, extractUrbanBlocks, planarFaces } from './blockContract.js';

// A City of Cities — P01-00 debug panels. Every drawn polygon is the output of extractUrbanBlocks on the shown roads;
// road bands are drawn at the contract's assumed widths. Each panel names the source of its roads.
window.__p01 = { ready: false, error: null };
const SLOTS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
const TAG = { 'real P00b growth output': ['real', 'Real P00b growth output'], 'controlled geometry fixture': ['fixture', 'Controlled geometry fixture'] };
const W = 760; const H = 560; const DPR = 2;

function frame(graph, margin = 60) {
  const xs = graph.nodes.map(n => n.x); const zs = graph.nodes.map(n => n.z);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 2 * margin;
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const s = Math.min(W, H - 40) / size;
  return { X: p => W / 2 + (p.x - cx) * s, Y: p => (H - 40) / 2 + 10 + (p.z - cz) * s, s, size, cx, cz };
}
function panel(id, title, source, caption, draw) {
  const [cls, text] = TAG[source];
  const el = document.createElement('section'); el.id = `panel-${id}`;
  el.innerHTML = `<h2>${title}</h2><span class="tag ${cls}">${text}</span><span class="tag proposed">Proposed interface output</span>`;
  const cv = document.createElement('canvas'); cv.width = W * DPR; cv.height = H * DPR; el.appendChild(cv);
  const cap = document.createElement('p'); cap.className = 'cap'; cap.textContent = caption; el.appendChild(cap);
  document.querySelector('#panels').appendChild(el);
  const ctx = cv.getContext('2d'); ctx.scale(DPR, DPR); ctx.fillStyle = '#fcfcfb'; ctx.fillRect(0, 0, W, H); draw(ctx);
}
function water(ctx, f, env) {
  const n = 90; const step = f.size / n; ctx.fillStyle = 'rgb(158,181,194)';
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) { const x = f.cx - f.size / 2 + (i + 0.5) * step; const z = f.cz - f.size / 2 + (j + 0.5) * step; if (env.point(x, z).water) ctx.fillRect(f.X({ x: x - step / 2 }) , f.Y({ z: z - step / 2 }), step * f.s + 0.5, step * f.s + 0.5); }
}
const widthOf = e => BLOCK_CONTRACT.widthByOrder[Math.min(1, e.order ?? 0)];
function roads(ctx, g, f, { bands = true, centre = '#0b0b0b', highlight = null, lw = 1.4 } = {}) {
  ctx.lineCap = 'round';
  if (bands) for (const e of g.edges) { const a = g.nodes[e.from]; const b = g.nodes[e.to]; ctx.strokeStyle = '#cfccc3'; ctx.lineWidth = widthOf(e) * f.s; ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(b), f.Y(b)); ctx.stroke(); }
  for (const e of g.edges) { const a = g.nodes[e.from]; const b = g.nodes[e.to]; const hi = highlight?.has(e.id); ctx.strokeStyle = hi ? '#eb6834' : centre; ctx.lineWidth = hi ? 4 : lw; ctx.beginPath(); ctx.moveTo(f.X(a), f.Y(a)); ctx.lineTo(f.X(b), f.Y(b)); ctx.stroke(); }
}
function poly(ctx, f, pts, fill, stroke, dash = []) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(f.X(p), f.Y(p)) : ctx.moveTo(f.X(p), f.Y(p)))); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.setLineDash(dash); ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]); } }
function nodes(ctx, g, f, labelDegree = false) { const deg = new Map(); for (const e of g.edges) for (const n of [e.from, e.to]) deg.set(n, (deg.get(n) ?? 0) + 1); for (const [id, d] of deg) { const n = g.nodes[id]; ctx.fillStyle = d >= 3 ? '#0b0b0b' : d === 1 ? '#c2187a' : '#7a7770'; ctx.beginPath(); ctx.arc(f.X(n), f.Y(n), d >= 3 ? 5 : 3.5, 0, Math.PI * 2); ctx.fill(); if (labelDegree && d !== 2) { ctx.fillStyle = '#52514e'; ctx.font = '11px Segoe UI, Arial'; ctx.fillText(d >= 3 ? `junction (${d})` : 'dead end', f.X(n) + 7, f.Y(n) - 7); } } }
function text(ctx, lines) { ctx.font = '12px Segoe UI, Arial'; lines.forEach((l, i) => { ctx.fillStyle = 'rgba(252,252,251,0.92)'; ctx.fillRect(6, H - 43 + i * 15, ctx.measureText(l).width + 8, 17); ctx.fillStyle = '#0b0b0b'; ctx.fillText(l, 10, H - 30 + i * 15); }); }
function scale(ctx, f) { const len = f.size > 1500 ? 500 : 100; const x = W - 20 - len * f.s; const y = H - 34; ctx.fillStyle = 'rgba(252,252,251,0.92)'; ctx.fillRect(x - 4, y - 6, len * f.s + 8, 26); ctx.fillStyle = '#0b0b0b'; ctx.fillRect(x, y, len * f.s, 3); ctx.font = '11px Segoe UI, Arial'; ctx.fillStyle = '#52514e'; ctx.fillText(`${len} m`, x, y + 16); }

try {
  const cases = buildCases(); const res = Object.fromEntries(Object.entries(cases).map(([k, g]) => [k, extractUrbanBlocks(g, g.env)]));
  window.__p01.cases = Object.fromEntries(Object.entries(res).map(([k, r]) => [k, { planarFaces: r.planarFaces, cycleRank: r.graphCycles, blockAreas: r.blocks.map(b => b.buildableArea) }]));
  { const g = cases.A; const r = res.A; const f = frame(g); panel('1-tree-no-block', '1 · Tree network: no valid block', g.source, `${g.label}. ${r.integrity.edges} roads, ${r.integrity.danglingNodes} dead ends, graph cycles ${r.graphCycles}, bounded faces ${r.planarFaces}, blocks ${r.blocks.length}. Nothing is filled: open land between roads is not a block.`, ctx => { water(ctx, f, g.env); roads(ctx, g, f); nodes(ctx, g, f); scale(ctx, f); text(ctx, [`graph cycles 0 · bounded planar faces 0 · buildable blocks 0`]); }); }
  const B = cases.B; const rB = res.B; const fB = frame(B); const faceB = planarFaces(B).bounded[0]; const blockB = rB.blocks[0];
  panel('2-loop-graph-cycle', '2 · Closed loop: graph cycle', B.source, `${B.label}. The cycle (orange) is a fact of the graph topology: ${rB.graphCycles} independent cycle (E − V + C = ${rB.integrity.edges} − ${rB.integrity.nodes} + ${rB.integrity.components}).`, ctx => { water(ctx, fB, B.env); roads(ctx, B, fB, { bands: false, highlight: new Set(faceB.boundaryEdgeIds) }); nodes(ctx, B, fB, true); scale(ctx, fB); text(ctx, [`cycle edges ${faceB.boundaryEdgeIds.join(', ')} · cycle rank ${rB.graphCycles}`]); });
  panel('3-loop-planar-face', '3 · Closed loop: planar face', B.source, `Bounded face of the centreline drawing (half-edge traversal): ${faceB.polygonArea} m² between road centrelines. The unbounded outer face is traced too and excluded.`, ctx => { water(ctx, fB, B.env); poly(ctx, fB, faceB.polygon, 'rgba(235,104,52,0.18)', '#eb6834', [6, 4]); roads(ctx, B, fB, { bands: false }); nodes(ctx, B, fB); scale(ctx, fB); text(ctx, [`planar face ${faceB.polygonArea} m² (centrelines) · outer face: not a block`]); });
  panel('4-loop-buildable-block', '4 · Closed loop: buildable block polygon', B.source, `Face minus half road widths (order 0: ${BLOCK_CONTRACT.widthByOrder[0]} m, order ≥ 1: ${BLOCK_CONTRACT.widthByOrder[1]} m; assumed): ${blockB.buildableArea} m² (analytic 152 × 148 = 22,496 m²). Region enclosed by roads only (no window edge).`, ctx => { water(ctx, fB, B.env); roads(ctx, B, fB); poly(ctx, fB, blockB.polygon, 'rgba(27,175,122,0.28)', '#0f7a54'); nodes(ctx, B, fB); scale(ctx, fB); text(ctx, [`buildable block ${blockB.buildableArea} m² · ${blockB.frontageEdges.length} frontage roads · status ${blockB.validationStatus}`]); });
  const C = cases.C; const rC = res.C; const fC = frame(C); const faceC = planarFaces(C).bounded[0]; const blockC = rC.blocks[0];
  panel('5-irregular-boundary', '5 · Irregular loop: actual boundary', C.source, `${C.label}. The block keeps the irregular outline (${blockC.polygon.length} vertices; dashed: centreline face ${faceC.polygonArea} m²) and is notched by the dead-end road ${blockC.danglingRoadIdsInside.join(', ')} inside it: ${blockC.buildableArea} m².`, ctx => { water(ctx, fC, C.env); roads(ctx, C, fC); poly(ctx, fC, faceC.polygon, null, '#eb6834', [6, 4]); poly(ctx, fC, blockC.polygon, 'rgba(27,175,122,0.28)', '#0f7a54'); nodes(ctx, C, fC, true); scale(ctx, fC); text(ctx, [`buildable ${blockC.buildableArea} m² of face ${faceC.polygonArea} m² · minimum ${BLOCK_CONTRACT.minBuildableAreaM2} m² → valid`]); });
  panel('6-width-frontage-overlay', '6 · Road width and street frontage', C.source, `Block boundary coloured by the road it fronts (source of each boundary point from the legacy contour tracing). Frontage per road: ${blockC.frontageEdges.map(fr => `e${fr.roadId} ${Math.round(fr.lengthM)} m`).join(', ')}.`, ctx => { water(ctx, fC, C.env); roads(ctx, C, fC, { centre: '#9a958a', lw: 1 }); const ids = blockC.frontageEdges.map(fr => fr.roadId); const bd = blockC.boundary; ctx.lineWidth = 3.5; for (let i = 0; i < bd.length; i += 1) { const p = bd[i]; const q = bd[(i + 1) % bd.length]; ctx.strokeStyle = typeof p.source === 'number' ? SLOTS[ids.indexOf(p.source) % SLOTS.length] : '#888'; ctx.beginPath(); ctx.moveTo(fC.X(p), fC.Y(p)); ctx.lineTo(fC.X(q), fC.Y(q)); ctx.stroke(); } ids.forEach((id, i) => { ctx.fillStyle = SLOTS[i % SLOTS.length]; ctx.fillRect(10 + i * 92, 12, 12, 10); ctx.fillStyle = '#52514e'; ctx.font = '11px Segoe UI, Arial'; ctx.fillText(`road e${id}`, 26 + i * 92, 21); }); scale(ctx, fC); text(ctx, [`frontage length ${Math.round(blockC.frontageEdges.reduce((s, fr) => s + fr.lengthM, 0))} m on ${ids.length} roads (both sides of the dead end count)`]); });
  const D = cases.D; const rD = res.D; const fD = frame(D, 120);
  panel('7-real-loops', '7 · Real P00b loops: faces and blocks', D.source, `${D.label}. Graph cycles ${rD.graphCycles} = bounded faces ${rD.planarFaces}; buildable blocks ${rD.blocks.length} (${rD.blocks.map(b => Math.round(b.buildableArea)).sort((a, b) => a - b).join(', ')} m²); rejected ${rD.rejected.length}. These loops come from P00b joins, not from any template.`, ctx => { water(ctx, fD, D.env); roads(ctx, D, fD); rD.blocks.forEach((b, i) => poly(ctx, fD, b.polygon, `${SLOTS[i % 3]}40`, SLOTS[i % 3])); nodes(ctx, D, fD); scale(ctx, fD); text(ctx, [`${rD.graphCycles} cycles · ${rD.planarFaces} faces · ${rD.blocks.length} blocks · root-reachable roads only`]); });
  document.querySelector('#status').textContent = 'done';
  window.__p01.ready = true;
} catch (error) { window.__p01.error = error.message; document.querySelector('#status').textContent = `ERROR ${error.message}`; throw error; }
