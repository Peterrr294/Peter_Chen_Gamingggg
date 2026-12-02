// A City of Cities — EXPLORE-01 player bridge (pure; runs inside the network generator's `growth.transition` hook).
//
// The player places one anchor on the water of the next region. The bridge joins the part of the region that is connected
// to the city (the inherited roads that reach the city root, and the street pieces that start at them) to a street piece on
// the other bank that is not connected yet, through the anchor:
//   near leg   least-cost path on the near bank's land from a connected street (or a connected entry port), then water to the anchor
//   deck       one straight bridge over one continuous water run, passing the anchor
//   far leg    water from the anchor, then land of the bank where the deck lands, to the nearest unconnected street piece
// The rules are those the generator already applies to bridges (TWIN-04 entry bridges and the grid's own limit):
// span ≤ params.maxBridgeSpan, deck grade ≤ entryBridges.maxBridgeGrade (6 %, the baseline ramp profile), land abutments,
// no too-steep ground under the deck. A bridge that would join nothing new is refused. A rule that fails leaves the network
// unchanged and returns the reason. Draws no random number.
import { MinHeap, createSampler } from '../seed-terrain/NetworkGenerator.js';

const ANCHOR_SNAP_CELLS = 3; // an anchor on the bank snaps to water within 3 samples (12 m)
const ANCHOR_DECK_TOLERANCE_M = 12; // the deck must pass within 12 m of the anchor
const PORT_NODE_TOLERANCE_M = 1.5; // a street piece "starts at" an entry port when one of its nodes lies this close to it

export function planPlayerBridge({ fields, params, builder, entryPorts, connectedPoints = [], anchor }) {
  const sampler = createSampler(fields); const { waterMask, slope, height } = fields; const spacing = sampler.grid.spacing;
  const { columns, segments } = sampler.grid;
  const span = params.maxBridgeSpan; const grade = params.entryBridges?.maxBridgeGrade ?? 0.06; const waterCost = params.entryBridges?.waterCostFactor ?? 12;
  const record = { anchor: { x: anchor.x, z: anchor.z }, rules: { maxSpanM: span, maxGrade: grade } };
  const refuse = reason => Object.assign(record, { status: 'refused', reason });
  const ports = entryPorts.filter(p => p.type === 'road' && p.point);
  if (!ports.length) return refuse('no road from your city enters this region');
  const neighbours = i => { const r = Math.floor(i / columns); const c = i % columns; const out = []; for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const rr = r + dr; const cc = c + dc; if (rr >= 0 && cc >= 0 && rr <= segments && cc <= segments) out.push([rr * columns + cc, Math.hypot(dr, dc)]); } return out; };
  // Anchor on water (snapped from the bank when close).
  let a0 = sampler.indexAt(anchor.x, anchor.z);
  if (!waterMask[a0]) {
    const [r0, c0] = sampler.rowCol(a0); let best = null;
    for (let dr = -ANCHOR_SNAP_CELLS; dr <= ANCHOR_SNAP_CELLS; dr += 1) for (let dc = -ANCHOR_SNAP_CELLS; dc <= ANCHOR_SNAP_CELLS; dc += 1) {
      const r = r0 + dr; const c = c0 + dc; if (r < 0 || c < 0 || r > segments || c > segments) continue; const i = r * columns + c;
      if (waterMask[i] && (!best || dr * dr + dc * dc < best.d)) best = { i, d: dr * dr + dc * dc };
    }
    if (!best) return refuse('the anchor is not on water');
    a0 = best.i;
  }
  // Streets of the region (rasterised edges) and their pieces; pieces that start at a connected entry port are connected.
  const owner = new Map(); const pieceOf = new Map();
  const pieces = builder.components(kind => kind !== 'canal');
  for (const comp of pieces) for (const id of comp.edges) pieceOf.set(id, comp);
  for (const e of builder.edges.values()) {
    if (e.kind === 'canal') continue;
    for (let k = 1; k < e.points.length; k += 1) { const p = e.points[k - 1]; const q = e.points[k]; const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (spacing / 2)));
      for (let s = 0; s <= steps; s += 1) { const i = sampler.indexAt(p.x + ((q.x - p.x) * s) / steps, p.z + ((q.z - p.z) * s) / steps); if (!owner.has(i)) owner.set(i, [e.id, k - 1]); } }
  }
  // Connected: pieces that start at a connected entry port, or at any root-connected road end of another committed neighbour.
  const anchorsOfCity = [...ports.map(p => p.point), ...connectedPoints];
  const connected = new Set(pieces.filter(comp => comp.nodes.some(id => { const n = builder.nodes.get(id); return anchorsOfCity.some(p => Math.hypot(n.x - p.x, n.z - p.z) <= PORT_NODE_TOLERANCE_M); })));
  const portCells = new Map(ports.filter(p => !waterMask[sampler.indexAt(p.point.x, p.point.z)]).map(p => [sampler.indexAt(p.point.x, p.point.z), p]));
  // Near bank: land reachable without water from a connected entry port or a connected street.
  const sources = new Set(portCells.keys());
  for (const [i, [id]] of owner) if (!waterMask[i] && connected.has(pieceOf.get(id))) sources.add(i);
  if (!sources.size) return refuse('no connected street of your city reaches this region');
  const near = new Uint8Array(sampler.count); const stack = [...sources]; for (const i of stack) near[i] = 1;
  while (stack.length) { const i = stack.pop(); for (const [j] of neighbours(i)) if (!near[j] && !waterMask[j]) { near[j] = 1; stack.push(j); } }
  if (near[a0]) return refuse('the anchor is not on water');
  const land = i => !waterMask[i] && slope[i] <= params.maxSlopeDeg && !sampler.onBoundary(i);
  const step = (to, d) => spacing * d * (waterMask[to] ? waterCost : 1 + 3 * (slope[to] / params.maxSlopeDeg) ** 2);
  // Two-phase least-cost search: the path only moves forward through its phases (water, then land), so it leaves the water
  // once. State = phase × cell.
  const search = (starts, phases, isGoal) => {
    const n = sampler.count; const dist = new Float64Array(n * phases.length).fill(Infinity); const prev = new Int32Array(n * phases.length).fill(-1); const heap = new MinHeap();
    for (const s of starts) { dist[s] = 0; heap.push(0, s); }
    while (heap.size) { const [d, s] = heap.pop(); if (d > dist[s]) continue; const ph = Math.floor(s / n); const i = s % n;
      if (isGoal(i, ph)) { const path = [i]; let k = s; while (prev[k] >= 0) { k = prev[k]; path.push(k % n); } return path.reverse(); }
      for (const [j, len] of neighbours(i)) for (let q = ph; q < Math.min(ph + 2, phases.length); q += 1) { if (!phases[q](j)) continue; const t = q * n + j; const nd = d + step(j, len); if (nd < dist[t]) { dist[t] = nd; prev[t] = s; heap.push(nd, t); } } }
    return null;
  };
  // Both legs are searched from the anchor: back to the nearest connected start on the near bank, and on to the nearest
  // unconnected street on the bank where the deck lands.
  const back = search([a0], [i => waterMask[i] === 1, i => near[i] === 1 && (land(i) || sources.has(i))], (i, ph) => ph === 1 && sources.has(i));
  if (!back) return refuse('no path from your connected streets to the anchor');
  const farLeg = search([a0], [i => waterMask[i] === 1, i => !near[i] && land(i)], (i, ph) => ph === 1 && owner.has(i) && !connected.has(pieceOf.get(owner.get(i)[0])));
  if (!farLeg) return refuse('no unconnected street on the other bank: this bridge would join nothing new');
  const path = [...back.slice().reverse(), ...farLeg.slice(1)];
  const wet = path.map(i => waterMask[i] === 1); const first = wet.indexOf(true); const last = wet.lastIndexOf(true);
  record.runs = wet.reduce((l, w) => { if (l.length && l.at(-1).water === w) l.at(-1).m += spacing; else l.push({ water: w, m: spacing }); return l; }, []); // land / water runs along the path (m, approximate)
  if (wet.slice(first, last + 1).some(w => !w)) return refuse('more than one water crossing');
  if (first <= 0 || last >= path.length - 1) return refuse('no land abutment');
  const ia = path[first - 1]; const ib = path[last + 1]; const pa = sampler.toWorld(ia); const pb = sampler.toWorld(ib);
  const length = Math.hypot(pb.x - pa.x, pb.z - pa.z); const rise = Math.abs(height[ib] - height[ia]);
  record.bridge = { from: pa, to: pb, spanM: +length.toFixed(1), riseM: +rise.toFixed(2), grade: +(rise / Math.max(length, 1e-6)).toFixed(4) };
  const ax = sampler.toWorld(a0); const t = Math.max(0, Math.min(1, ((ax.x - pa.x) * (pb.x - pa.x) + (ax.z - pa.z) * (pb.z - pa.z)) / Math.max(length * length, 1e-9)));
  record.bridge.anchorOffsetM = +Math.hypot(pa.x + (pb.x - pa.x) * t - ax.x, pa.z + (pb.z - pa.z) * t - ax.z).toFixed(1);
  if (length > span) return refuse(`the water is ${length.toFixed(0)} m wide here; a bridge may span at most ${span} m`);
  if (rise / Math.max(length, 1e-6) > grade) return refuse(`the banks differ by ${rise.toFixed(1)} m: deck grade ${(100 * rise / length).toFixed(1)} % > ${100 * grade} %`);
  if (record.bridge.anchorOffsetM > ANCHOR_DECK_TOLERANCE_M) return refuse(`the shortest valid deck passes ${record.bridge.anchorOffsetM} m from the anchor`);
  const steps = Math.max(2, Math.ceil(length / spacing));
  for (let k = 1; k < steps; k += 1) { const i = sampler.indexAt(pa.x + ((pb.x - pa.x) * k) / steps, pa.z + ((pb.z - pa.z) * k) / steps); if (!waterMask[i] && slope[i] > params.maxSlopeDeg) return refuse('too-steep ground under the deck line'); }
  // Build. Each leg starts at an exact port point or at a point on an existing street (that edge is split there).
  const simplify = pts => pts.filter((p, k, l) => k === 0 || k === l.length - 1 || Math.abs((l[k - 1].x - p.x) * (l[k + 1].z - p.z) - (l[k - 1].z - p.z) * (l[k + 1].x - p.x)) > 1e-6);
  const joinAt = cell => { const [edgeId, seg] = owner.get(cell); const e = builder.edges.get(edgeId); const p = e.points[seg]; const q = e.points[seg + 1]; const c = sampler.toWorld(cell);
    const L2 = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 || 1; const u = Math.max(0, Math.min(1, ((c.x - p.x) * (q.x - p.x) + (c.z - p.z) * (q.z - p.z)) / L2)); return { edgeId, seg, point: { x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u } }; };
  const startCell = path[0]; const startPort = owner.has(startCell) ? null : portCells.get(startCell) ?? null;
  const nearJoin = startPort ? null : joinAt(startCell); const farJoin = joinAt(path.at(-1));
  const target = pieceOf.get(farJoin.edgeId);
  const nearPts = simplify([startPort ? { x: startPort.point.x, z: startPort.point.z } : nearJoin.point, ...path.slice(1, first).map(i => sampler.toWorld(i))]);
  const farPts = simplify([pb, ...path.slice(last + 2, -1).map(i => sampler.toWorld(i)), farJoin.point]);
  if (nearJoin) builder.splitEdgeAt(nearJoin.edgeId, nearJoin.seg, nearJoin.point);
  builder.splitEdgeAt(farJoin.edgeId, farJoin.seg, farJoin.point);
  const width = params.widths.primary; const src = 'player bridge approach (EXPLORE-01)';
  if (nearPts.length >= 2 && Math.hypot(nearPts[0].x - nearPts.at(-1).x, nearPts[0].z - nearPts.at(-1).z) > 1e-6) builder.edge(nearPts, { kind: 'road', roadClass: 'primary', width, source: src });
  builder.edge([pa, pb], { kind: 'bridgeCandidate', roadClass: 'bridge', width: params.widths.bridge ?? width, source: 'player bridge (EXPLORE-01)' });
  if (farPts.length >= 2 && Math.hypot(farPts[0].x - farPts.at(-1).x, farPts[0].z - farPts.at(-1).z) > 1e-6) builder.edge(farPts, { kind: 'road', roadClass: 'primary', width, source: src });
  record.start = startPort ? { port: startPort.connectionId } : { street: nearJoin.point };
  record.legsM = { near: Math.round(polyLength(nearPts)), far: Math.round(polyLength(farPts)) };
  record.joinedPieceM = Math.round(target?.length ?? 0);
  return Object.assign(record, { status: 'built' });
}

const polyLength = pts => pts.reduce((s, p, k) => (k ? s + Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z) : s), 0);
