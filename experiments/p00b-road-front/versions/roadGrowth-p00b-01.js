// FROZEN COPY of roadGrowth.js as verified in P00b-01 (8 m grade sampling), kept so that the P00b-01 record
// (evidence/road-front-growth.json) stays reproducible. Do not edit; P00b-02a fixed the grade rule in ../roadGrowth.js.
// A City of Cities — P00b-01 Minimal Autonomous Road Growth (pure data, Node and browser).
//
// One city grows its road network segment by segment from its real growth fronts. Every step:
//   A read     the committed RoadGraph; derive the growth fronts (tips, sides of straight roads, missing arms)
//   B propose  candidate polylines from every front (direction offsets from the front direction)
//   C evaluate each candidate along its whole length on the continuous environment: water, grade (hard limit),
//              crossings, clearance to other roads, junction angle, duplicate edges; feasible ones get a score
//   D select   the best feasible score over all fronts (stable keyed variation; ties by candidate id)
//   E commit   one edge (and one node, or a join to an existing node) into the city graph
//   F feedback fronts, spatial storage and the graph are what the next step reads
// Nothing is generated before it is evaluated, and nothing is discarded after it is committed. Chunks exist only as a
// spatial storage index (1024 m cells, the legacy size): a road is indexed in every cell it passes and never cut by them.
import { createEnvironment, ENV } from '../environment.js';
import { unit } from '../../growing-world/growthConfig.js';

// Six public parameters, each with a spatial meaning.
export const PARAMS = Object.freeze({
  worldSeed: { initial: 6201, min: 1, max: 99999, step: 1, meaning: 'Reproducible environment and keyed variation of every decision' },
  maxGrade: { initial: 0.08, min: 0.02, max: 0.2, step: 0.005, meaning: 'Hard limit of the longitudinal road grade along every candidate (rise / run between samples)' },
  directionalPersistence: { initial: 0.7, min: 0, max: 1, step: 0.05, meaning: 'Weight of keeping the front direction (straight continuation, right-angle branches)' },
  terrainSensitivity: { initial: 0.6, min: 0, max: 1, step: 0.05, meaning: 'Weight of the terrain cost (mean grade relative to the limit, elevation change) against persistence' },
  branchingTendency: { initial: 0.4, min: 0, max: 1, step: 0.05, meaning: 'Competition weight of side branches and loop joins against extending road tips' },
  segmentLengthM: { initial: 120, min: 40, max: 300, step: 10, meaning: 'Length of one growth step (metres)' },
});
export const DEFAULT_PARAMS = Object.freeze(Object.fromEntries(Object.entries(PARAMS).map(([k, p]) => [k, p.initial])));

// Internal rules (tolerances and search budgets; design assumptions A, not public parameters).
export const RULES = Object.freeze({
  sampleSpacingM: 8, // candidate polylines are sampled every 8 m (grade, water)
  tipOffsetsDeg: [0, -20, 20, -40, 40], // directions tried from a road tip, relative to the road direction
  sideOffsetsDeg: [90, -90, 70, -70, 110, -110], // from the side of a straight road
  armOffsetsDeg: [0, -20, 20], // the missing fourth arm of a T junction
  snapFactor: 0.45, // a candidate end within 0.45 × segment length of a node joins that node (loop)
  clearanceFactor: 0.4, // no part of a new road nearer than 0.4 × segment length to another road (except where it joins)
  minJunctionAngleDeg: 40,
  sideSpacingFactor: 0.9, // a side branch needs this × segment length to the nearest junction
  straightDeg: 150, // a degree-2 node is the side of a straight road when its two roads meet at ≥ 150°
  joinBonus: 0.3, // score added to a candidate that closes a loop
  variation: 0.1, // amplitude of the keyed score variation
  storageCellM: 1024,
  origin: { searchRadiusM: 8000, latticeM: 500, rings: [100, 200, 300], perRing: 8, flatDeg: 4, maxMeanSlopeDeg: 5 },
  initialDirections: 16,
});
const DEG = Math.PI / 180;
const r3 = v => Math.round(v * 1000) / 1000;
const r1 = v => Math.round(v * 10) / 10;
const norm360 = a => ((a % 360) + 360) % 360;
const angleDiff = (a, b) => { const d = Math.abs(norm360(a) - norm360(b)) % 360; return d > 180 ? 360 - d : d; };
const dirOf = (a, b) => norm360(Math.atan2(b.z - a.z, b.x - a.x) / DEG);
export function fnv(text) { let h = 2166136261; for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16).toUpperCase().padStart(8, '0'); }

// ---------- spatial storage (index only) ----------
export class StorageGrid {
  constructor(size = RULES.storageCellM) { this.size = size; this.cells = new Map(); }
  keysOf(minX, minZ, maxX, maxZ) { const s = this.size; const out = []; for (let gx = Math.round(minX / s); gx <= Math.round(maxX / s); gx += 1) for (let gz = Math.round(minZ / s); gz <= Math.round(maxZ / s); gz += 1) out.push(`s_${gx}_${gz}`); return out; }
  add(edge) { const b = bbox(edge.points); edge.storage = this.keysOf(b.minX, b.minZ, b.maxX, b.maxZ); for (const k of edge.storage) { if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(edge.id); } }
  near(minX, minZ, maxX, maxZ) { const ids = new Set(); for (const k of this.keysOf(minX, minZ, maxX, maxZ)) for (const id of this.cells.get(k) ?? []) ids.add(id); return [...ids].sort((a, b) => a - b); }
}
function bbox(points, pad = 0) { let minX = Infinity; let minZ = Infinity; let maxX = -Infinity; let maxZ = -Infinity; for (const p of points) { minX = Math.min(minX, p.x); minZ = Math.min(minZ, p.z); maxX = Math.max(maxX, p.x); maxZ = Math.max(maxZ, p.z); } return { minX: minX - pad, minZ: minZ - pad, maxX: maxX + pad, maxZ: maxZ + pad }; }
function segDist(p, a, b) { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz)); }
function crosses(a, b, c, d) { const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < -1e-6 && o(c, d, a) * o(c, d, b) < -1e-6; }

// ---------- city ----------
// Origin: the most level fully dry site on a lattice around (0, 0); the same rule for every seed. No site → failed.
export function chooseOrigin(env) {
  const o = RULES.origin; const n = Math.round(o.searchRadiusM / o.latticeM); const sites = [];
  for (let i = -n; i <= n; i += 1) for (let j = -n; j <= n; j += 1) {
    const x = i * o.latticeM; const z = j * o.latticeM; if (Math.hypot(x, z) > o.searchRadiusM) continue;
    const pts = [{ x, z }, ...o.rings.flatMap(r => Array.from({ length: o.perRing }, (_, k) => ({ x: x + r * Math.cos((k * 2 * Math.PI) / o.perRing), z: z + r * Math.sin((k * 2 * Math.PI) / o.perRing) })))];
    const s = pts.map(p => env.sample(p.x, p.z));
    if (s.some(q => !q.traversable)) continue;
    const meanSlope = s.reduce((a, q) => a + q.slopeDeg, 0) / s.length;
    if (meanSlope > o.maxMeanSlopeDeg) continue;
    sites.push({ x, z, flatShare: s.filter(q => q.slopeDeg <= o.flatDeg).length / s.length, meanSlope, distance: Math.hypot(x, z) });
  }
  sites.sort((a, b) => b.flatShare - a.flatShare || a.meanSlope - b.meanSlope || a.distance - b.distance || a.x - b.x || a.z - b.z);
  return { site: sites[0] ?? null, qualified: sites.length, rule: `most level site with every sample dry and slope ≤ ${ENV.steepDeg}°, mean slope ≤ ${o.maxMeanSlopeDeg}°, on a ${o.latticeM} m lattice within ${o.searchRadiusM} m of (0, 0)` };
}

export function createCity(params = DEFAULT_PARAMS, cityId = 'p00b-city-1') {
  const p = { ...DEFAULT_PARAMS, ...params };
  const env = createEnvironment(p.worldSeed);
  const city = { cityId, params: p, env, nodes: [], edges: [], storage: new StorageGrid(), history: [], step: 0, status: 'growing', origin: null, rootNodeId: null, fronts: [] };
  const origin = chooseOrigin(env);
  city.origin = origin;
  if (!origin.site) { city.status = 'initializationFailed'; city.history.push({ step: 0, kind: 'initialization', status: 'failed', reason: `no qualified origin: ${origin.rule}` }); return city; }
  const root = addNode(city, origin.site.x, origin.site.z, 0);
  city.rootNodeId = root.id;
  // Initial segment: the same evaluation as growth, from the origin in 16 directions (no persistence term yet).
  const front = { frontId: `front:${root.id}:origin`, roadNodeId: root.id, parentRoadId: null, cityId, position: { x: root.x, z: root.z }, direction: 0, elevation: root.y, localRoadHierarchy: 0, generationStep: 0, kind: 'origin' };
  const cands = Array.from({ length: RULES.initialDirections }, (_, k) => propose(city, front, (360 / RULES.initialDirections) * k, k, 0));
  cands.forEach(c => evaluate(city, c, front));
  const ok = cands.filter(c => c.status === 'feasible');
  for (const c of ok) { c.terms = { terrain: c.terrainCost }; c.score = r3(-c.terrainCost); }
  ok.sort((a, b) => b.score - a.score || a.candidateId.localeCompare(b.candidateId));
  if (!ok.length) { city.status = 'initializationFailed'; city.history.push({ step: 0, kind: 'initialization', status: 'failed', reason: 'no initial direction meets the hard constraints', candidates: cands.map(summary) }); return city; }
  ok[0].status = 'selected';
  const edge = commit(city, ok[0], front, 0);
  city.fronts = deriveFronts(city);
  city.history.push({ step: 0, kind: 'initialization', status: 'committed', origin: origin.site, fronts: [front], candidates: cands.map(summary), selected: ok[0].candidateId, edgeId: edge.id, frontsAfter: city.fronts.map(f => f.frontId) });
  return city;
}

function addNode(city, x, z, step) { const n = { id: city.nodes.length, x: r3(x), z: r3(z), y: r3(city.env.elevation(x, z)), step, edges: [] }; city.nodes.push(n); return n; }
const degree = n => n.edges.length;
const otherEnd = (city, e, nodeId) => city.nodes[e.from === nodeId ? e.to : e.from];

// A: growth fronts derived from the committed graph (deterministic: node order).
export function deriveFronts(city) {
  const out = []; const L = city.params.segmentLengthM;
  const junctions = city.nodes.filter(n => degree(n) >= 3);
  for (const n of city.nodes) {
    const es = n.edges.map(id => city.edges[id]);
    const dirs = es.map(e => dirOf(n, otherEnd(city, e, n.id)));
    const base = { roadNodeId: n.id, cityId: city.cityId, position: { x: n.x, z: n.z }, elevation: n.y, generationStep: n.step };
    if (es.length === 1) out.push({ ...base, frontId: `front:${n.id}:tip`, kind: 'tip', parentRoadId: es[0].id, direction: norm360(dirs[0] + 180), localRoadHierarchy: es[0].order });
    else if (es.length === 2 && angleDiff(dirs[0], dirs[1]) >= RULES.straightDeg && junctions.every(j => Math.hypot(j.x - n.x, j.z - n.z) >= RULES.sideSpacingFactor * L)) {
      const roadDir = dirOf(otherEnd(city, es[0], n.id), n); const parent = es[0].id < es[1].id ? es[0] : es[1];
      out.push({ ...base, frontId: `front:${n.id}:side`, kind: 'side', parentRoadId: parent.id, direction: roadDir, localRoadHierarchy: parent.order + 1 });
    } else if (es.length === 3) {
      for (let i = 0; i < 3; i += 1) { const [a, b] = dirs.filter((_, k) => k !== i); if (angleDiff(a, b) >= RULES.straightDeg) { out.push({ ...base, frontId: `front:${n.id}:arm`, kind: 'arm', parentRoadId: es[i].id, direction: norm360(dirs[i] + 180), localRoadHierarchy: es[i].order }); break; } }
    }
  }
  return out;
}

// B: one candidate polyline from a front in direction dirDeg (joins a node near its end instead, if there is one).
function propose(city, front, dirDeg, index, step) {
  const L = city.params.segmentLengthM; const start = city.nodes[front.roadNodeId];
  // End rounded to 1 mm first, and a tolerance on the sample count: the last bit of Math.cos / sin may differ between
  // JavaScript engines, and must not change the number of samples (P00b-01 cross-runtime check).
  let end = { x: r3(start.x + L * Math.cos(dirDeg * DEG)), z: r3(start.z + L * Math.sin(dirDeg * DEG)) };
  const blocked = new Set([start.id, ...start.edges.map(id => otherEnd(city, city.edges[id], start.id).id)]);
  let joinNodeId = null; let best = RULES.snapFactor * L;
  for (const n of city.nodes) { if (blocked.has(n.id)) continue; const d = Math.hypot(n.x - end.x, n.z - end.z); if (d < best) { best = d; joinNodeId = n.id; } }
  if (joinNodeId !== null) end = { x: city.nodes[joinNodeId].x, z: city.nodes[joinNodeId].z };
  const length = Math.hypot(end.x - start.x, end.z - start.z); const count = Math.max(2, Math.ceil(length / RULES.sampleSpacingM - 1e-6));
  const samples = Array.from({ length: count + 1 }, (_, i) => { const t = i / count; const x = start.x + (end.x - start.x) * t; const z = start.z + (end.z - start.z) * t; const s = city.env.sample(x, z); return { s: r1(t * length), x: r3(x), z: r3(z), y: r3(s.elevation), water: s.water }; });
  return { candidateId: `cand:${step}:${front.frontId}:${index}`, sourceFrontId: front.frontId, kind: joinNodeId !== null ? 'join' : front.kind, offsetIndex: index, proposedDirection: r1(dirOf(start, end)), proposedLength: r1(length), proposedPolyline: [{ x: start.x, z: start.z }, { x: r3(end.x), z: r3(end.z) }], joinNodeId, terrainSamples: samples, proposedElevationProfile: samples.map(q => [q.s, q.y]) };
}

// C: hard constraints along the whole candidate, then the terrain cost.
function evaluate(city, c, front) {
  const p = city.params; const L = p.segmentLengthM; const start = city.nodes[front.roadNodeId]; const end = c.proposedPolyline[1];
  const S = c.terrainSamples; let maxG = 0; let at = 0; let sumG = 0;
  for (let i = 1; i < S.length; i += 1) { const g = Math.abs(S[i].y - S[i - 1].y) / (S[i].s - S[i - 1].s || 1); sumG += g; if (g > maxG) { maxG = g; at = S[i].s; } }
  c.maxGrade = r3(maxG); c.meanGrade = r3(sumG / (S.length - 1)); c.elevationChangeM = r1(Math.abs(S.at(-1).y - S[0].y));
  const fail = reason => { c.status = 'rejected'; c.reason = reason; return c; };
  const wet = S.find(q => q.water); if (wet) return fail(`water: crosses water at ${wet.s} m of ${c.proposedLength} m`);
  if (maxG > p.maxGrade) return fail(`grade: ${r1(maxG * 100)} % > limit ${r1(p.maxGrade * 100)} % at ${at} m`);
  if (c.proposedLength < 0.5 * L) return fail(`join: too short, ${c.proposedLength} m < ${r1(0.5 * L)} m`);
  // Junction angle at the start (and at the joined node).
  for (const [node, dir] of [[start, c.proposedDirection], ...(c.joinNodeId !== null ? [[city.nodes[c.joinNodeId], norm360(c.proposedDirection + 180)]] : [])]) {
    for (const id of node.edges) { const a = angleDiff(dir, dirOf(node, otherEnd(city, city.edges[id], node.id))); if (a < RULES.minJunctionAngleDeg) return fail(`junction: angle ${r1(a)}° < ${RULES.minJunctionAngleDeg}° at node ${node.id}`); }
    if (degree(node) >= 4) return fail(`junction: node ${node.id} already has 4 roads`);
  }
  if (c.joinNodeId !== null && city.nodes[c.joinNodeId].edges.some(id => otherEnd(city, city.edges[id], c.joinNodeId).id === start.id)) return fail('duplicate: an edge to this node exists');
  // Crossings and clearance against the roads stored near the candidate.
  const clear = RULES.clearanceFactor * L; const b = bbox(c.proposedPolyline, clear);
  const ends = new Set([start.id, ...(c.joinNodeId !== null ? [c.joinNodeId] : [])]);
  for (const id of city.storage.near(b.minX, b.minZ, b.maxX, b.maxZ)) {
    const e = city.edges[id]; const a = city.nodes[e.from]; const z = city.nodes[e.to];
    if (!ends.has(e.from) && !ends.has(e.to) && crosses(start, end, a, z)) return fail(`crossing: crosses road e${e.id} without a junction`);
    if (ends.has(e.from) || ends.has(e.to)) continue;
    for (const q of S) {
      if (Math.hypot(q.x - start.x, q.z - start.z) < clear) continue;
      if (c.joinNodeId !== null && Math.hypot(q.x - end.x, q.z - end.z) < clear) continue;
      const d = segDist(q, a, z); if (d < clear) return fail(`clearance: ${r1(d)} m from road e${e.id} < ${r1(clear)} m at ${q.s} m`);
    }
  }
  c.status = 'feasible';
  c.terrainCost = r3(c.meanGrade / p.maxGrade + c.elevationChangeM / (p.maxGrade * L));
  return c;
}

// Score of a feasible candidate (D). Every term is recorded.
function score(city, c, front, step) {
  const p = city.params;
  const ideal = front.kind === 'side' ? [norm360(front.direction + 90), norm360(front.direction - 90)] : [front.direction];
  const persistence = Math.max(...ideal.map(d => Math.cos(angleDiff(c.proposedDirection, d) * DEG)));
  const kindTerm = front.kind === 'tip' || front.kind === 'origin' ? 1 - p.branchingTendency : p.branchingTendency;
  const variation = RULES.variation * (unit('p00b-candidate', p.worldSeed, city.cityId, step, c.candidateId) - 0.5);
  c.terms = { persistence: r3(persistence), terrainCost: c.terrainCost, kind: r3(kindTerm), join: c.joinNodeId !== null ? RULES.joinBonus * p.branchingTendency : 0, variation: r3(variation) };
  c.score = r3(p.directionalPersistence * persistence - p.terrainSensitivity * c.terrainCost + kindTerm + c.terms.join + variation);
}

// E: commit one candidate.
function commit(city, c, front, step) {
  const start = city.nodes[front.roadNodeId];
  const end = c.joinNodeId !== null ? city.nodes[c.joinNodeId] : addNode(city, c.proposedPolyline[1].x, c.proposedPolyline[1].z, step);
  const parent = front.parentRoadId !== null ? city.edges[front.parentRoadId] : null;
  const order = front.kind === 'tip' || front.kind === 'arm' ? (parent?.order ?? 0) : front.kind === 'origin' ? 0 : (parent?.order ?? 0) + 1;
  const edge = { id: city.edges.length, from: start.id, to: end.id, length: c.proposedLength, order, step, kind: c.kind, frontId: front.frontId, candidateId: c.candidateId, maxGrade: c.maxGrade, points: c.terrainSamples.map(q => ({ x: q.x, z: q.z, y: q.y })) };
  city.edges.push(edge); start.edges.push(edge.id); end.edges.push(edge.id); city.storage.add(edge);
  return edge;
}
const summary = c => ({ candidateId: c.candidateId, sourceFrontId: c.sourceFrontId, kind: c.kind, proposedDirection: c.proposedDirection, proposedLength: c.proposedLength, proposedPolyline: c.proposedPolyline, joinNodeId: c.joinNodeId, maxGrade: c.maxGrade, meanGrade: c.meanGrade, elevationChangeM: c.elevationChangeM, status: c.status, reason: c.reason ?? null, score: c.score ?? null, terms: c.terms ?? null, profile: c.proposedElevationProfile });

// One growth decision. Returns the history event.
export function growStep(city) {
  if (city.status !== 'growing') return null;
  const step = city.step + 1; const fronts = deriveFronts(city);
  const offsets = { tip: RULES.tipOffsetsDeg, side: RULES.sideOffsetsDeg, arm: RULES.armOffsetsDeg };
  const cands = [];
  for (const f of fronts) offsets[f.kind].forEach((o, k) => cands.push({ c: propose(city, f, norm360(f.direction + o), k, step), f }));
  for (const { c, f } of cands) { evaluate(city, c, f); if (c.status === 'feasible') score(city, c, f, step); }
  const ok = cands.filter(x => x.c.status === 'feasible').sort((a, b) => b.c.score - a.c.score || a.c.candidateId.localeCompare(b.c.candidateId));
  const event = { step, kind: 'growth', frontsBefore: fronts, candidates: cands.map(x => summary(x.c)), randomInputs: `unit('p00b-candidate', ${city.params.worldSeed}, ${city.cityId}, ${step}, candidateId)` };
  city.step = step;
  if (!ok.length) {
    city.status = 'stalled';
    const reasons = {}; for (const { c } of cands) { const k = c.reason.split(':')[0]; reasons[k] = (reasons[k] ?? 0) + 1; }
    Object.assign(event, { status: 'stalled', reason: fronts.length ? `no feasible candidate among ${cands.length} from ${fronts.length} fronts` : 'no growth front', rejectionsByType: reasons });
    city.history.push(event); return event;
  }
  const chosen = ok[0]; chosen.c.status = 'selected';
  event.candidates.find(x => x.candidateId === chosen.c.candidateId).status = 'selected';
  const edge = commit(city, chosen.c, chosen.f, step);
  city.fronts = deriveFronts(city);
  const before = new Set(fronts.map(f => f.frontId)); const after = new Set(city.fronts.map(f => f.frontId));
  Object.assign(event, { status: 'committed', selected: chosen.c.candidateId, sourceFrontId: chosen.f.frontId, edgeId: edge.id, newNodeId: chosen.c.joinNodeId === null ? edge.to : null, joinedNodeId: chosen.c.joinNodeId, frontsAdded: [...after].filter(k => !before.has(k)), frontsRemoved: [...before].filter(k => !after.has(k)), frontsAfter: [...after] });
  city.history.push(event);
  return event;
}

export function simulate(params = DEFAULT_PARAMS, maxSteps = 30) {
  const t0 = Date.now(); const city = createCity(params);
  for (let i = 0; i < maxSteps && city.status === 'growing'; i += 1) growStep(city);
  city.ms = Date.now() - t0;
  return city;
}

// Root reach, statistics and signatures (from the graph only).
export function rootReach(city) {
  if (city.rootNodeId === null) return { reachableNodes: 0, ratio: null };
  const seen = new Set([city.rootNodeId]); const st = [city.rootNodeId];
  while (st.length) { const n = st.pop(); for (const id of city.nodes[n].edges) { const m = otherEnd(city, city.edges[id], n).id; if (!seen.has(m)) { seen.add(m); st.push(m); } } }
  const total = city.edges.reduce((s, e) => s + e.length, 0); const on = city.edges.filter(e => seen.has(e.from)).reduce((s, e) => s + e.length, 0);
  return { reachableNodes: seen.size, nodes: city.nodes.length, roadLengthM: r1(total), rootReachableLengthM: r1(on), ratio: total ? r3(on / total) : null };
}
export function cityStats(city) {
  const growth = city.history.filter(e => e.kind === 'growth'); const cands = growth.flatMap(e => e.candidates);
  const reasons = {}; for (const c of cands.filter(x => x.status === 'rejected')) { const k = c.reason.split(':')[0]; reasons[k] = (reasons[k] ?? 0) + 1; }
  return {
    status: city.status, origin: city.origin.site, qualifiedOrigins: city.origin.qualified, decisions: growth.length, committed: growth.filter(e => e.status === 'committed').length,
    stalledAtStep: city.status === 'stalled' ? city.step : null, candidates: cands.length, feasible: cands.filter(c => c.status !== 'rejected').length, rejected: cands.filter(c => c.status === 'rejected').length, rejectionsByType: reasons,
    nodes: city.nodes.length, edges: city.edges.length, joins: city.edges.filter(e => e.kind === 'join').length, maxGrade: r3(Math.max(0, ...city.edges.map(e => e.maxGrade))),
    edgesInSeveralStorageCells: city.edges.filter(e => e.storage.length > 1).length, storageCells: city.storage.cells.size, fullChunkDiscards: 0, ...rootReach(city), ms: city.ms ?? null,
  };
}
export function signatures(city) {
  const graph = JSON.stringify({ nodes: city.nodes.map(n => [n.id, n.x, n.z, n.y]), edges: city.edges.map(e => [e.id, e.from, e.to, e.length, e.order, e.kind]) });
  const history = JSON.stringify(city.history.map(e => [e.step, e.status, e.selected ?? null, (e.candidates ?? []).map(c => [c.candidateId, c.status, c.score, c.reason])]));
  const fronts = JSON.stringify(deriveFronts(city).map(f => f.frontId));
  return { graph: fnv(graph), history: fnv(history), fronts: fnv(fronts) };
}
// Replay: the graph after `upTo` committed events, rebuilt from the history only (for the timeline and its test).
export function replayGraph(city, upTo) {
  const ids = city.history.filter(e => e.status === 'committed' && e.step <= upTo).map(e => e.edgeId);
  const edges = ids.map(id => city.edges[id]); const nodeIds = new Set(edges.flatMap(e => [e.from, e.to])); if (city.rootNodeId !== null) nodeIds.add(city.rootNodeId);
  return { nodes: city.nodes.filter(n => nodeIds.has(n.id)), edges };
}
