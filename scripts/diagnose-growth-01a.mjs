// GROWTH-01A diagnosis (read-only on every shared module): network failures of refused growth candidates and the
// geometry relations of generated regions (road / parcel / building). Writes only
// experiments/directional-growth/evidence/growth-01a-diagnosis.json.
//
// Capture: the session's adapter.validate is wrapped ON THIS INSTANCE ONLY, so the generated layers of a candidate that
// the integrity gate refuses can be measured before the adapter removes the chunk. No module file is changed.
import { writeFileSync } from 'node:fs';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { cityRoot, chunkComponents, rootedSides, analyseChunk } from '../experiments/city-of-cities/NetworkIntegrity.js';
import { createSampler } from '../experiments/seed-terrain/NetworkGenerator.js';
import { CONNECTIVITY, NETWORK_COMMON } from '../experiments/seed-terrain/networkStrategies.js';

const OUT = 'experiments/directional-growth/evidence/growth-01a-diagnosis.json';
const r1 = v => Math.round(v * 10) / 10;
const DRAGS = {
  east: { from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } },
  south: { from: { x: -4096, z: 0 }, to: { x: -4096, z: 2048 } },
  west: { from: { x: -4096, z: 0 }, to: { x: -5800, z: 0 } },
  north: { from: { x: -4096, z: 0 }, to: { x: -4096, z: -2048 } },
  diagonal: { from: { x: -4096, z: 0 }, to: { x: -2650, z: 1450 } },
};
const segDist = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const SIDE = { minX: [-1, 0, 'maxX'], maxX: [1, 0, 'minX'], minZ: [0, -1, 'maxZ'], maxZ: [0, 1, 'minZ'] };

// ---------- network failure analysis of one captured candidate ----------
function failureRecord(session, cap) {
  const { built, joins, result } = cap; const { chunk, layers, event } = built; const w = session.world;
  const net = layers.city.network; const fields = (layers.worldTerrain ?? layers.terrain).fields;
  const root = cityRoot(w, chunk.cityId, joins);
  const sides = rootedSides(w, chunk, root.reach);
  const comps = analyseChunk(chunk, net, fields, root.reach, sides);
  const raw = chunkComponents(chunk.chunkId, chunk.outputs.roadGraph);
  const nodeById = new Map(net.nodes.map(n => [n.id, n]));
  const roadEdges = net.edges.filter(e => e.kind !== 'canal');
  const compOfNode = new Map(); raw.forEach(c => c.nodes.forEach(n => compOfNode.set(n, c.componentId)));
  const deg = new Map(); for (const e of roadEdges) { deg.set(e.from, (deg.get(e.from) ?? 0) + 1); deg.set(e.to, (deg.get(e.to) ?? 0) + 1); }
  const rootEdges = roadEdges.filter(e => root.reach.has(`${chunk.chunkId}:${e.from}`));
  const sampler = createSampler(fields);
  const connectivity = (layers.net?.network ?? net).connectivity?.decisions ?? [];
  const pieces = comps.filter(c => !c.rootReachable).map(c => {
    const rc = raw.find(x => x.componentId === c.componentId);
    const edges = roadEdges.filter(e => compOfNode.get(e.from) === c.componentId);
    const pts = edges.flatMap(e => e.points);
    const xs = pts.map(p => p.x); const zs = pts.map(p => p.z);
    // Nearest root-reached road of the same chunk (gap a link would have to bridge) and whether water lies on that line.
    let gap = { distanceM: null };
    for (const p of pts) for (const e of rootEdges) for (let i = 1; i < e.points.length; i += 1) { const d = segDist(p, e.points[i - 1], e.points[i]); if (gap.distanceM === null || d < gap.distanceM) gap = { distanceM: d, from: p, toEdge: e.id }; }
    if (gap.from) {
      const e = roadEdges.find(x => x.id === gap.toEdge); let best = null;
      for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((gap.from.x - a.x) * dx + (gap.from.z - a.z) * dz) / l2)); const q = { x: a.x + dx * t, z: a.z + dz * t }; const d = Math.hypot(q.x - gap.from.x, q.z - gap.from.z); if (!best || d < best.d) best = { d, q }; }
      let wet = 0; let steep = 0; const n = 40; const maxSlope = net.params?.maxSlopeDeg ?? 90;
      for (let k = 0; k <= n; k += 1) { const x = gap.from.x + (best.q.x - gap.from.x) * k / n; const z = gap.from.z + (best.q.z - gap.from.z) * k / n; const i = sampler.indexAt(x, z); if (fields.waterMask[i]) wet += 1; if (fields.slope[i] > maxSlope) steep += 1; }
      gap = { toEdgeSource: e.source, toEdgeLengthM: r1(e.length), distanceM: r1(gap.distanceM), from: { x: r1(gap.from.x), z: r1(gap.from.z) }, to: { x: r1(best.q.x), z: r1(best.q.z) }, straightLineWaterShare: +(wet / (n + 1)).toFixed(2), straightLineSteepShare: +(steep / (n + 1)).toFixed(2) };
    }
    const nodes = rc.nodes.map(id => nodeById.get(id)).filter(Boolean);
    const endpoints = nodes.filter(n => deg.get(n.id) === 1).map(n => ({ x: r1(n.x), z: r1(n.z), onBoundary: Boolean(n.onBoundary), side: n.side ?? null }));
    const boundary = nodes.filter(n => n.onBoundary).map(n => {
      const [dx, dz, other] = SIDE[n.side]; const nb = w.chunkAt(chunk.worldCoordinate.gx + dx, chunk.worldCoordinate.gy + dz);
      const pos = n.side.endsWith('X') ? n.z : n.x;
      const nbPorts = nb?.outputs ? nb.outputs.ports[other].filter(p => p.type === 'road') : [];
      const nearest = nbPorts.map(p => ({ position: p.position, d: Math.abs(p.position - pos), onRoot: root.reach.has(`${nb.chunkId}:${p.nodeId}`) })).sort((a, b) => a.d - b.d)[0] ?? null;
      const joined = joins.some(j => j.child.chunkId === chunk.chunkId && j.child.nodeId === n.id);
      return { side: n.side, position: r1(pos), neighbour: nb ? { chunkId: nb.chunkId, sameCity: nb.cityId === chunk.cityId, committed: Boolean(nb.outputs) } : null, nearestNeighbourPort: nearest ? { position: nearest.position, offsetM: r1(nearest.d), onRoot: nearest.onRoot } : null, joined };
    });
    // Independent check of the gate's land rule: 4-neighbour search over passable terrain nodes (no water, slope ≤ the
    // DNA road limit) from this piece to any root-reached road of the same chunk. Path length is in grid steps × spacing.
    const { columns, rows, spacing } = fields.grid; const maxSlope = net.params?.maxSlopeDeg ?? 90;
    const ok = i => !fields.waterMask[i] && fields.slope[i] <= maxSlope;
    const cellsOf = list => { const set = new Set(); for (const e of list) for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)); for (let k = 0; k <= n; k += 1) set.add(sampler.indexAt(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n)); } return set; };
    const goal = cellsOf(rootEdges); const src = [...cellsOf(edges)];
    const distArr = new Int32Array(columns * rows).fill(-1); const queue = []; for (const i of src) { distArr[i] = 0; queue.push(i); }
    let found = null; for (let h = 0; h < queue.length && found === null; h += 1) { const c = queue[h]; if (goal.has(c)) { found = c; break; } const r = Math.floor(c / columns); const k = c % columns; for (const m of [r > 0 ? c - columns : -1, r < rows - 1 ? c + columns : -1, k > 0 ? c - 1 : -1, k < columns - 1 ? c + 1 : -1]) if (m >= 0 && distArr[m] < 0 && ok(m)) { distArr[m] = distArr[c] + 1; queue.push(m); } }
    const landPath = found === null ? { exists: false } : { exists: true, lengthM: distArr[found] * spacing, reachedAt: (() => { const p = sampler.toWorld ? sampler.toWorld(found) : null; return p ? { x: r1(p.x), z: r1(p.z) } : null; })() };
    // Counterfactual (not wired into the gate): the edge rule checked across the edge. The piece's passable land on the
    // shared edge row is followed into the neighbour's own passable field; it counts as connected only if it reaches a
    // root-reached road there. One hop only (land that continues into a third chunk is not followed).
    let edgeCheck = null;
    if (c.class === 'orphan' && /edge, shared with root-connected/.test(c.reason ?? '')) {
      const side = Object.keys(sides).find(sd => c.reason.includes(`the ${sd} edge`)); const nbId = sides[side]; const nbL = session.layers.get(nbId); const nf = (nbL.worldTerrain ?? nbL.terrain).fields; const ns = createSampler(nf);
      const lab = new Uint8Array(columns * rows); const qq = []; for (const i of src) if (ok(i)) { lab[i] = 1; qq.push(i); }
      for (let h = 0; h < qq.length; h += 1) { const cc = qq[h]; const r = Math.floor(cc / columns); const k = cc % columns; for (const m of [r > 0 ? cc - columns : -1, r < rows - 1 ? cc + columns : -1, k > 0 ? cc - 1 : -1, k < columns - 1 ? cc + 1 : -1]) if (m >= 0 && !lab[m] && ok(m)) { lab[m] = 1; qq.push(m); } }
      const seg = fields.grid.segments; const edgeIdx = i => (side === 'minX' ? i * columns : side === 'maxX' ? i * columns + seg : side === 'minZ' ? i : seg * columns + i);
      const nbEdgeIdx = i => (side === 'minX' ? i * columns + seg : side === 'maxX' ? i * columns : side === 'minZ' ? seg * columns + i : i);
      const nOk = i => !nf.waterMask[i] && nf.slope[i] <= maxSlope;
      const nbNet = nbL.city.network; const nbRoot = nbNet.edges.filter(e => e.kind !== 'canal' && root.reach.has(`${nbId}:${e.from}`));
      const goalN = new Set(); for (const e of nbRoot) for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)); for (let k = 0; k <= n; k += 1) goalN.add(ns.indexAt(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n)); }
      const seen = new Uint8Array(columns * rows); const q2 = []; let edgeCells = 0; for (let i = 0; i <= seg; i += 1) if (lab[edgeIdx(i)] && nOk(nbEdgeIdx(i))) { edgeCells += 1; seen[nbEdgeIdx(i)] = 1; q2.push(nbEdgeIdx(i)); }
      let hit = false; for (let h = 0; h < q2.length && !hit; h += 1) { const cc = q2[h]; if (goalN.has(cc)) { hit = true; break; } const r = Math.floor(cc / columns); const k = cc % columns; for (const m of [r > 0 ? cc - columns : -1, r < rows - 1 ? cc + columns : -1, k > 0 ? cc - 1 : -1, k < columns - 1 ? cc + 1 : -1]) if (m >= 0 && !seen[m] && nOk(m)) { seen[m] = 1; q2.push(m); } }
      edgeCheck = { side, neighbour: nbId, edgeCells, reachesRootRoadInNeighbour: hit, correctedClass: hit ? 'orphan' : (landPath.exists ? 'orphan' : 'geographicWater or geographicSlope (not orphan)') };
    }
    return {
      edgeCheck,
      landPathToRoot: landPath,
      componentId: c.componentId, class: c.class, reason: c.reason, lengthM: c.lengthM, edges: c.edges, nodeCount: c.nodeCount, sources: c.sources,
      bbox: { x: [r1(Math.min(...xs)), r1(Math.max(...xs))], z: [r1(Math.min(...zs)), r1(Math.max(...zs))] },
      geometry: edges.map(e => e.points.map(p => [r1(p.x), r1(p.z)])),
      endpoints, boundaryNodes: boundary, nearestRootRoad: gap,
      belowLinkThreshold: c.lengthM < CONNECTIVITY.minLinkComponentLength,
    };
  });
  // Every parent / neighbour port on the candidate's sides: expected joins versus actual joins.
  const ports = [];
  for (const [side, [dx, dz, other]] of Object.entries(SIDE)) {
    const nb = w.chunkAt(chunk.worldCoordinate.gx + dx, chunk.worldCoordinate.gy + dz);
    if (!nb?.outputs || nb.cityId !== chunk.cityId) continue;
    const childPorts = chunk.outputs.ports[side].filter(p => p.type === 'road');
    for (const p of nb.outputs.ports[other].filter(q => q.type === 'road')) {
      const j = joins.find(x => x.parent.chunkId === nb.chunkId && x.parent.nodeId === p.nodeId);
      const near = childPorts.map(q => ({ q, d: Math.abs(q.position - p.position) })).sort((a, b) => a.d - b.d)[0];
      ports.push({ neighbour: nb.chunkId, side, position: p.position, onRoot: root.reach.has(`${nb.chunkId}:${p.nodeId}`), joined: Boolean(j), joinedTo: j ? compOfNode.get(j.child.nodeId) : null, nearestChildPortOffsetM: near ? r1(near.d) : null });
    }
  }
  return {
    candidate: chunk.chunkId, parent: event.parentChunkId, reason: result?.reason ?? null,
    components: comps.length, rootConnected: comps.filter(c => c.rootReachable).length, unreachable: pieces.length,
    unreachableLengthM: pieces.reduce((s, p) => s + p.lengthM, 0), pieces,
    ports: { total: ports.length, onRoot: ports.filter(p => p.onRoot).length, joined: ports.filter(p => p.joined).length, unmatched: ports.filter(p => !p.joined), list: ports },
    generatorConnectivity: connectivity.map(d => ({ demand: d.demand, decision: d.decision, reason: d.reason, straightDistance: d.straightDistance ? r1(d.straightDistance) : null, surface: d.surface ?? null, pruned: d.pruned ?? false })), boundaryTransition: (layers.net?.network ?? net).boundaryTransition ? 'present' : null, frontier: (layers.net?.network ?? net).frontier ? 'present' : null,
    thresholds: { minLinkComponentLength: CONNECTIVITY.minLinkComponentLength, minComponentLength: NETWORK_COMMON.minComponentLength, maxSurfaceConnectors: CONNECTIVITY.maxSurfaceConnectors },
  };
}

function captureSession() {
  const s = new GrowthSession();
  const caps = []; const adapter = s.ex.growth.adapter; const orig = adapter.validate.bind(adapter);
  adapter.validate = built => {
    const joins = [...built.event.connections, ...adapter.morph.connectNeighbours(built.chunk, built.event.parentChunkId).connections];
    const result = orig(built); const cap = { built, joins, result }; caps.push(cap);
    if (result && /network integrity/.test(result.reason)) cap.record = failureRecord(s, cap); // measured before the chunk is removed
    return result;
  };
  return { s, caps };
}

const out = { task: 'GROWTH-01A', date: '2026-11-17', worldSeed: 6202, origin: 'c_-4_0', drags: {}, failures: [] };
for (const [name, drag] of Object.entries(DRAGS)) {
  const { s, caps } = captureSession(); const t0 = Date.now();
  const rec = s.apply(drag);
  const attempts = rec.result.attempts.map(a => ({ gx: a.gx, gy: a.gy, role: a.role, result: a.result, obstacle: a.obstacle?.kind ?? null, reason: a.obstacle?.reason ?? null }));
  const rounds = rec.result.rounds.map(r => ({ round: r.round, energy: r.energy, candidates: r.candidates.filter(c => c.influence > 0.01).map(c => ({ gx: c.gx, gy: c.gy, influence: c.influence, considered: c.considered, hardConstraint: c.hardConstraint ?? null, rank: c.rank ?? null })) }));
  out.drags[name] = { drag, kind: rec.kind, attempts, rounds, grown: rec.result.grown, stop: rec.result.stop, stateHashAfter: rec.stateHashAfter, ms: Date.now() - t0 };
  for (const c of caps) if (c.record) out.failures.push({ drag: name, ...c.record });
  for (const c of caps) if (c.result && !c.record) out.failures.push({ drag: name, candidate: c.built.chunk.chunkId, parent: c.built.event.parentChunkId, reason: c.result.reason, nonIntegrity: true });
  console.log(name, JSON.stringify(attempts.map(a => [a.gx, a.gy, a.result, a.obstacle])), rec.result.stop);
}
for (const [n, d] of Object.entries(out.drags)) for (const r of d.rounds) console.log(n, 'round', r.round, JSON.stringify(r.candidates));
for (const f of out.failures) {
  console.log(`\n${f.drag} ${f.candidate} (parent ${f.parent}): ${f.reason}`);
  if (f.nonIntegrity) continue;
  console.log(` components ${f.components}, root ${f.rootConnected}, unreachable ${f.unreachable} (${f.unreachableLengthM} m); ports ${f.ports.total} onRoot ${f.ports.onRoot} joined ${f.ports.joined}`);
  for (const p of f.pieces) console.log(`  ${p.componentId} edgeCheck=${JSON.stringify(p.edgeCheck)} land=${JSON.stringify(p.landPathToRoot)} ${p.class} ${p.lengthM} m e${p.edges} src=${JSON.stringify(p.sources)} bbox x${p.bbox.x} z${p.bbox.z} gap=${JSON.stringify(p.nearestRootRoad)} ends=${p.endpoints.length} bnd=${JSON.stringify(p.boundaryNodes)}`);
  console.log('  unmatched ports', JSON.stringify(f.ports.unmatched.map(p => [p.neighbour, p.position, p.onRoot, p.nearestChildPortOffsetM])));
  console.log('  generator connectivity', JSON.stringify(f.generatorConnectivity));
}
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log('\nwrote', OUT);
