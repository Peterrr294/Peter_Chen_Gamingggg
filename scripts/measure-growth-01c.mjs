// GROWTH-01C cross-region geometry measurement (read-only). For every committed region and every shared edge between
// committed same-city regions: grid frame (axis, world phase), road ports across the edge (position, heading), every
// unpaired port with what lies across it, road-corridor-to-block consistency, parcels at seams vs interior, dead ends.
// Usage: node scripts/measure-growth-01c.mjs [out-name] [policy]  → experiments/directional-growth/evidence/<out-name>.json
import { writeFileSync } from 'node:fs';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { createSampler } from '../experiments/seed-terrain/NetworkGenerator.js';

const NAME = process.argv[2] ?? 'growth-01c-measure-before'; const POLICY = process.argv[3] ?? 'g01b'; const GEOMETRY = process.argv[4] ?? 'legacy';
const r2 = v => Math.round(v * 100) / 100; const mod = (a, n) => ((a % n) + n) % n;
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return r2(s[Math.min(s.length - 1, Math.floor(p * s.length))]); };
const dist = a => ({ n: a.length, p50: q(a, 0.5), p90: q(a, 0.9), max: a.length ? r2(Math.max(...a)) : null });
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const SIDE = { maxX: [1, 0, 'minX'], maxZ: [0, 1, 'minZ'] }; // each pair once (A's max side ↔ B's min side)
const axisAt = (net, nodeId) => { const e = net.edges.find(x => x.kind !== 'canal' && (x.from === nodeId || x.to === nodeId)); if (!e) return null; const pts = e.from === nodeId ? e.points : [...e.points].reverse(); const a = pts[0]; const b = pts[Math.min(pts.length - 1, 1)]; const c = pts.find((p, i) => i > 0 && Math.hypot(p.x - a.x, p.z - a.z) >= 8) ?? b; return { deg: ((Math.atan2(c.z - a.z, c.x - a.x) * 180 / Math.PI) % 180 + 180) % 180, source: e.source, roadClass: e.roadClass }; };
const d180 = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };

// World phase of a grid frame: Φ = phase + origin·n (invariant of the G02b re-anchoring), per family.
function frame(g) { if (!g) return null; const t = g.axisDeg * Math.PI / 180; const u = { x: Math.cos(t), z: Math.sin(t) }; const v = { x: -Math.sin(t), z: Math.cos(t) }; return { axisDeg: r2(g.axisDeg), worldPhaseA: r2(mod(g.phaseA + g.originX * v.x + g.originZ * v.z, g.primarySpacing)), worldPhaseB: r2(mod(g.phaseB + g.originX * u.x + g.originZ * u.z, g.secondarySpacing)), primarySpacing: g.primarySpacing, secondarySpacing: g.secondarySpacing, inherited: g.inherited }; }

function regionMetrics(s, id) {
  const L = s.layers.get(id); const net = L.city.network; const f = (L.worldTerrain ?? L.terrain).fields; const sm = createSampler(f);
  const half = f.grid.size / 2; const { originX: ox, originZ: oz } = f.grid; const edgeDist = p => Math.min(p.x - (ox - half), ox + half - p.x, p.z - (oz - half), oz + half - p.z);
  const roads = net.edges.filter(e => e.kind === 'road' || e.kind === 'bridgeCandidate');
  // block vertices: distance to the nearest road centreline minus half its width (0 = on the corridor edge)
  const blockOff = []; const near = [];
  for (const b of L.city.blocks.blocks ?? []) for (const p of b.polygon) { if (edgeDist(p) < 2) continue; let best = Infinity; let w = 0; for (const e of roads) for (let i = 1; i < e.points.length; i += 1) { const d = segD(p, e.points[i - 1], e.points[i]); if (d < best) { best = d; w = e.width; } } const off = best - w / 2; if (off < 3) { blockOff.push(off); if (off < -0.05) near.push({ x: r2(p.x), z: r2(p.z), offM: r2(off) }); } }
  // parcels: seam band (≤ 60 m from the region edge) vs interior
  const ps = L.city.parcels.parcels; const band = p => { const c = { x: p.polygon.reduce((a, v) => a + v.x, 0) / p.polygon.length, z: p.polygon.reduce((a, v) => a + v.z, 0) / p.polygon.length }; return edgeDist(c) <= 60; };
  const width = p => 2 * p.area / p.polygon.reduce((a, v, i) => a + Math.hypot(p.polygon[(i + 1) % p.polygon.length].x - v.x, p.polygon[(i + 1) % p.polygon.length].z - v.z), 0);
  const edgeById = new Map(net.edges.map(e => [e.id, e]));
  const stat = list => ({ n: list.length, widthP10: q(list.map(width), 0.1), areaP10: q(list.map(p => p.area), 0.1), under6mWide: list.filter(p => width(p) < 6).length, axisVsRoadP90: q(list.map(p => { const e = edgeById.get(p.frontageRoadId); return e && p.orientation ? d180(p.orientation.frontageAxisDeg, e.axisDeg) : 0; }), 0.9) });
  // dead ends: road nodes of degree 1 not on the region edge, with what stops them
  const deg = new Map(); for (const e of roads) { deg.set(e.from, (deg.get(e.from) ?? 0) + 1); deg.set(e.to, (deg.get(e.to) ?? 0) + 1); }
  const maxSlope = net.params?.maxSlopeDeg ?? 90;
  const dead = net.nodes.filter(n => deg.get(n.id) === 1 && !n.onBoundary).map(n => { const e = roads.find(x => x.from === n.id || x.to === n.id); const pts = e.from === n.id ? e.points : [...e.points].reverse(); const a = pts[0]; const b = pts[1]; const L2 = Math.hypot(a.x - b.x, a.z - b.z) || 1; let why = 'none within 12 m'; for (let k = 2; k <= 12; k += 2) { const x = a.x + (a.x - b.x) / L2 * k; const z = a.z + (a.z - b.z) / L2 * k; const i = sm.indexAt(x, z); if (f.waterMask[i]) { why = 'water'; break; } if (f.slope[i] > maxSlope) { why = `slope > ${maxSlope}°`; break; } } return { x: r2(n.x), z: r2(n.z), source: e.source, ahead: why }; });
  const deadBy = dead.reduce((m, d) => ((m[`${d.source} → ${d.ahead}`] = (m[`${d.source} → ${d.ahead}`] ?? 0) + 1), m), {});
  const touchesEdge = p => p.polygon.some(v => edgeDist(v) < 2); const strips = (L.city.parcels.residuals ?? []).filter(r => /region-edge strip/.test(r.reason));
  const edgeLots = { narrowUnder6mOnEdge: ps.filter(p => touchesEdge(p) && width(p) < 6).length, shallowUnder16mOnEdge: ps.filter(p => touchesEdge(p) && (p.depth ?? 99) < 16).length, flaggedRegionEdgeRear: ps.filter(p => p.regionEdgeRearM).length, stripsReserved: strips.length, stripAreaM2: Math.round(strips.reduce((a, r) => a + r.area, 0)) };
  return { id, dna: L.city.cityMatch.selectedDNA.id, edgeLots, frame: frame(net.grid ?? s.world.chunks.get(id).outputs.grid), blockToCorridorM: dist(blockOff), blockVerticesInsideCorridor: near.length, blockInsideExamples: near.slice(0, 5), parcelsSeam: stat(ps.filter(band)), parcelsInterior: stat(ps.filter(p => !band(p))), deadEnds: dead.length, deadEndsBy: deadBy, buildings: s.buildingsOf(id).buildings.length };
}

// Street that stops at a seam: follow its axis into the other region with that region's grid-line land test (water or
// slope above the DNA limit stops a grid line; pieces < minStubLength are dropped) until a road of that region is met.
function walkAcross(start, axisDeg, normal, f, sm, net) {
  const t = axisDeg * Math.PI / 180; let d = { x: Math.cos(t), z: Math.sin(t) }; if (d.x * normal.x + d.z * normal.z < 0) d = { x: -d.x, z: -d.z };
  const maxSlope = net.params?.maxSlopeDeg ?? 90; const minStub = net.params?.minStubLength ?? 16; const roads = net.edges.filter(e => e.kind !== 'canal');
  let obstacle = null; let road = null;
  for (let k = 2; k <= 400; k += 2) {
    const p = { x: start.x + d.x * k, z: start.z + d.z * k }; const i = sm.indexAt(p.x, p.z);
    if (!obstacle && (f.waterMask[i] || f.slope[i] > maxSlope)) obstacle = { atM: k, kind: f.waterMask[i] ? 'water' : `slope ${f.slope[i].toFixed(1)}° > ${maxSlope}°` };
    if (!road) for (const e of roads) { for (let j = 1; j < e.points.length && !road; j += 1) if (segD(p, e.points[j - 1], e.points[j]) < 1.5) road = { atM: k, source: e.source }; if (road) break; }
    if (road) break;
  }
  const cls = obstacle && obstacle.atM < minStub ? `terrain at the seam: ${obstacle.kind} within ${minStub} m (stub below minStubLength dropped, rule)`
    : obstacle && (!road || obstacle.atM < road.atM) ? `terrain before the next road: ${obstacle.kind} at ${obstacle.atM} m (piece too short or not linkable, removed by rule)`
    : road ? `MISSING CONTINUATION: open land to a road ${road.atM} m in` : 'no road within 400 m and no obstacle';
  return { obstacle, road, class: cls };
}

function seamMetrics(s, a, b, side) {
  const A = s.world.chunks.get(a); const B = s.world.chunks.get(b); const other = SIDE[side][2];
  const LA = s.layers.get(a); const LB = s.layers.get(b); const nA = LA.city.network; const nB = LB.city.network;
  const pa = A.outputs.ports[side].filter(p => p.type === 'road'); const pb = B.outputs.ports[other].filter(p => p.type === 'road');
  const fB = (LB.worldTerrain ?? LB.terrain).fields; const smB = createSampler(fB); const fA = (LA.worldTerrain ?? LA.terrain).fields; const smA = createSampler(fA);
  const size = s.world.chunkSize; const edgeCoord = side === 'maxX' ? A.worldCoordinate.gx * size + size / 2 : A.worldCoordinate.gy * size + size / 2;
  const pt = pos => (side === 'maxX' ? { x: edgeCoord, z: pos } : { x: pos, z: edgeCoord });
  const used = new Set(); const pairs = []; const unpairedA = [];
  for (const p of pa) {
    const m = pb.map((x, i) => ({ x, i, d: Math.abs(x.position - p.position) })).filter(o => !used.has(o.i)).sort((x, y) => x.d - y.d)[0];
    if (m && m.d <= 0.5) { used.add(m.i); const ha = axisAt(nA, p.nodeId); const hb = axisAt(nB, m.x.nodeId); pairs.push({ position: p.position, offsetM: r2(m.d), headingDiffDeg: ha && hb ? r2(d180(ha.deg, hb.deg)) : null, a: ha, b: hb }); continue; }
    // unpaired: what lies across the edge, 8 m into B
    const into = side === 'maxX' ? { x: edgeCoord + 8, z: p.position } : { x: p.position, z: edgeCoord + 8 }; const i = smB.indexAt(into.x, into.z);
    let nearest = Infinity; for (const e of nB.edges) if (e.kind !== 'canal') for (let k = 1; k < e.points.length; k += 1) nearest = Math.min(nearest, segD(pt(p.position), e.points[k - 1], e.points[k]));
    const axA = axisAt(nA, p.nodeId); const walk = axA ? walkAcross(pt(p.position), axA.deg, side === 'maxX' ? { x: 1, z: 0 } : { x: 0, z: 1 }, fB, smB, nB) : null;
    unpairedA.push({ side: `${a}→${b}`, position: p.position, source: axA?.source ?? null, walk, acrossIsWater: Boolean(fB.waterMask[i]), acrossSlopeDeg: r2(fB.slope[i]), nearestRoadAcrossM: r2(nearest), nearestPortAcrossM: m ? r2(m.d) : null });
  }
  const unpairedB = pb.map((x, i) => ({ x, i })).filter(o => !used.has(o.i)).map(({ x }) => { const into = side === 'maxX' ? { x: edgeCoord - 8, z: x.position } : { x: x.position, z: edgeCoord - 8 }; const i = smA.indexAt(into.x, into.z); let nearest = Infinity; for (const e of nA.edges) if (e.kind !== 'canal') for (let k = 1; k < e.points.length; k += 1) nearest = Math.min(nearest, segD(pt(x.position), e.points[k - 1], e.points[k])); const axB = axisAt(nB, x.nodeId); const walk = axB ? walkAcross(pt(x.position), axB.deg, side === 'maxX' ? { x: -1, z: 0 } : { x: 0, z: -1 }, fA, smA, nA) : null; return { side: `${b}→${a}`, position: x.position, source: axB?.source ?? null, walk, acrossIsWater: Boolean(fA.waterMask[i]), acrossSlopeDeg: r2(fA.slope[i]), nearestRoadAcrossM: r2(nearest) }; });
  const fa = frame(nA.grid); const fb = frame(nB.grid);
  const phase = fa && fb ? { axisDiffDeg: r2(d180(fa.axisDeg, fb.axisDeg)), phaseADiffM: r2(Math.min(mod(fa.worldPhaseA - fb.worldPhaseA, fa.primarySpacing), mod(fb.worldPhaseA - fa.worldPhaseA, fa.primarySpacing))), phaseBDiffM: r2(Math.min(mod(fa.worldPhaseB - fb.worldPhaseB, fa.secondarySpacing), mod(fb.worldPhaseB - fa.worldPhaseB, fa.secondarySpacing))) } : null;
  return { edge: `${a}|${b}`, side, frames: phase, portsA: pa.length, portsB: pb.length, paired: pairs.length, maxOffsetM: pairs.length ? Math.max(...pairs.map(p => p.offsetM)) : null, headingDiffDeg: dist(pairs.map(p => p.headingDiffDeg).filter(v => v !== null)), bentPairs: pairs.filter(p => p.headingDiffDeg > 1).map(p => ({ position: p.position, headingDiffDeg: p.headingDiffDeg, a: p.a, b: p.b })), unpaired: [...unpairedA, ...unpairedB] };
}

export function measureSession(s) {
  const ids = [...s.world.chunks.keys()].filter(id => s.layers.has(id)).sort();
  const regions = ids.map(id => regionMetrics(s, id)); const seams = [];
  for (const id of ids) { const c = s.world.chunks.get(id); for (const [side, [dx, dz]] of Object.entries(SIDE)) { const n = s.world.chunkAt(c.worldCoordinate.gx + dx, c.worldCoordinate.gy + dz); if (n && s.layers.has(n.chunkId) && n.cityId === c.cityId) seams.push(seamMetrics(s, id, n.chunkId, side)); } }
  return { regions, seams, stateHash: s.stateHash() };
}

const O = { x: -4096, z: 0 }; const D = { east: { from: O, to: { x: -2048, z: 0 } }, north: { from: O, to: { x: -4096, z: -2048 } }, south: { from: O, to: { x: -4096, z: 2048 } }, diagonal: { from: O, to: { x: -2650, z: 1450 } } };
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('measure-growth-01c.mjs')) {
  const out = { task: 'GROWTH-01C measurement', policy: POLICY, geometry: GEOMETRY, worlds: [] };
  // seed 6202: east + south + north (one session), and diagonal (separate: the branch case)
  const runs = [{ seed: 6202, drags: ['east', 'south', 'north'] }, { seed: 6202, drags: ['diagonal'] }, { seed: 1009, drags: ['east', 'south', 'diagonal'] }, { seed: 4242, drags: ['east', 'south', 'diagonal'] }];
  for (const r of runs) {
    let s; try { s = new GrowthSession({ worldSeed: r.seed, networkPolicy: POLICY, geometryPolicy: GEOMETRY }); } catch (e) { out.worlds.push({ seed: r.seed, error: e.message }); continue; }
    const origin = [...s.world.chunks.values()][0]; const c = { x: origin.worldCoordinate.gx * 1024, z: origin.worldCoordinate.gy * 1024 };
    const events = r.drags.map(n => { const d = D[n]; const rel = { from: c, to: { x: c.x + d.to.x - O.x, z: c.z + d.to.z - O.z } }; const e = s.apply(rel); return { drag: n, grown: e.result.grown ?? [], refused: (e.result.attempts ?? []).filter(a => a.result === 'refused').map(a => [a.gx, a.gy, a.obstacle?.reason]) }; });
    const m = measureSession(s); out.worlds.push({ seed: r.seed, origin: origin.chunkId, events, ...m });
    console.log(`seed ${r.seed} [${r.drags}] origin ${origin.chunkId}: ${m.regions.map(x => `${x.id}:${x.dna}`).join(' ')}`);
    for (const sm of m.seams) console.log(`  seam ${sm.edge} ${JSON.stringify(sm.frames)} ports ${sm.portsA}/${sm.portsB} paired ${sm.paired} maxOff ${sm.maxOffsetM} heading ${JSON.stringify(sm.headingDiffDeg)} bent ${sm.bentPairs.length} unpaired ${JSON.stringify(sm.unpaired.map(u => [u.side, u.position, u.walk?.class]))}`);
    for (const x of m.regions) console.log(`  region ${x.id} edgeLots ${JSON.stringify(x.edgeLots)} blockToCorridor ${JSON.stringify(x.blockToCorridorM)} inside ${x.blockVerticesInsideCorridor} seam ${JSON.stringify(x.parcelsSeam)} interior ${JSON.stringify(x.parcelsInterior)} dead ${x.deadEnds} ${JSON.stringify(x.deadEndsBy)}`);
  }
  writeFileSync(`experiments/directional-growth/evidence/${NAME}.json`, JSON.stringify(out, null, 1));
}
