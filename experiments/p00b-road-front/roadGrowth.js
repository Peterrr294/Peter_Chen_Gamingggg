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
import { createEnvironment, ENV } from './environment.js';
import { unit } from '../growing-world/growthConfig.js';
import { GRADE_RULES, profileGrades, roadProfile } from './gradeEvaluator.js';
import { INTERSECTION_RULES as IR, findIntersections, graphProblems, heightOnEdge, planSplit, restore, snapshot } from './intersections.js';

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
  sampleSpacingM: GRADE_RULES.baseSpacingM, // P00b-01R: base spacing of the shared grade evaluator (was 8 m), adaptive to 0.5 m
  tipOffsetsDeg: [0, -20, 20, -40, 40], // directions tried from a road tip, relative to the road direction
  sideOffsetsDeg: [90, -90, 70, -70, 110, -110], // from the side of a straight road
  armOffsetsDeg: [0, -20, 20], // the missing fourth arm of a T junction
  snapFactor: 0.45, // a candidate end within 0.45 × segment length of a node joins that node (loop)
  clearanceFactor: 0.4, // no part of a new road nearer than 0.4 × segment length to another road (except where it joins)
  minJunctionAngleDeg: 40,
  sideSpacingFactor: 0.9, // a side branch needs this × segment length to the nearest junction
  straightDeg: 150, // a degree-2 node is the side of a straight road when its two roads meet at ≥ 150°
  joinBonus: 0.3, // score added to a candidate that closes a loop
  roadWidthByOrderM: [12, 8], // P01-01a: carriageway + verges stored on every road; order 0 (first road and its continuations), order ≥ 1 (branches); A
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
  remove(edge) { for (const k of edge.storage ?? []) this.cells.set(k, (this.cells.get(k) ?? []).filter(id => id !== edge.id)); }
  near(minX, minZ, maxX, maxZ) { const ids = new Set(); for (const k of this.keysOf(minX, minZ, maxX, maxZ)) for (const id of this.cells.get(k) ?? []) ids.add(id); return [...ids].sort((a, b) => a - b); }
}
function bbox(points, pad = 0) { let minX = Infinity; let minZ = Infinity; let maxX = -Infinity; let maxZ = -Infinity; for (const p of points) { minX = Math.min(minX, p.x); minZ = Math.min(minZ, p.z); maxX = Math.max(maxX, p.x); maxZ = Math.max(maxZ, p.z); } return { minX: minX - pad, minZ: minZ - pad, maxX: maxX + pad, maxZ: maxZ + pad }; }
function segDist(p, a, b) { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz)); }
function crosses(a, b, c, d) { const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < -1e-6 && o(c, d, a) * o(c, d, b) < -1e-6; }

// ---------- city ----------
// Origin: the most level fully dry site on a lattice around (0, 0); the same rule for every seed. No site → failed.
// P03-00: avoid = origins of cities already in the world; sites nearer than minSpacingM to any of them are skipped.
export function chooseOrigin(env, avoid = [], minSpacingM = 0) {
  const o = RULES.origin; const n = Math.round(o.searchRadiusM / o.latticeM); const sites = [];
  for (let i = -n; i <= n; i += 1) for (let j = -n; j <= n; j += 1) {
    const x = i * o.latticeM; const z = j * o.latticeM; if (Math.hypot(x, z) > o.searchRadiusM) continue;
    if (avoid.some(a => Math.hypot(x - a.x, z - a.z) < minSpacingM)) continue;
    const pts = [{ x, z }, ...o.rings.flatMap(r => Array.from({ length: o.perRing }, (_, k) => ({ x: x + r * Math.cos((k * 2 * Math.PI) / o.perRing), z: z + r * Math.sin((k * 2 * Math.PI) / o.perRing) })))];
    const s = pts.map(p => env.sample(p.x, p.z));
    if (s.some(q => !q.traversable)) continue;
    const meanSlope = s.reduce((a, q) => a + q.slopeDeg, 0) / s.length;
    if (meanSlope > o.maxMeanSlopeDeg) continue;
    sites.push({ x, z, flatShare: s.filter(q => q.slopeDeg <= o.flatDeg).length / s.length, meanSlope, distance: Math.hypot(x, z) });
  }
  sites.sort((a, b) => b.flatShare - a.flatShare || a.meanSlope - b.meanSlope || a.distance - b.distance || a.x - b.x || a.z - b.z);
  return { site: sites[0] ?? null, qualified: sites.length, rule: `most level site with every sample dry and slope ≤ ${ENV.steepDeg}°, mean slope ≤ ${o.maxMeanSlopeDeg}°, on a ${o.latticeM} m lattice within ${o.searchRadiusM} m of (0, 0)${avoid.length ? `, at least ${minSpacingM} m from ${avoid.length} existing origin(s)` : ''}` };
}

// options (not public parameters): junctions — P00b-02b valid intersection construction (off = the P00b-02a model);
// junctionBonusShare — share of the existing join bonus given to junction candidates (1; 0 for the ablation test).
// P03-00 (shared world, all optional): env — one environment shared by every city of the world; avoidOrigins and
// minOriginSpacingM — origin rule (chooseOrigin); otherCities() — the other cities, whose roads are read-only obstacles.
export function createCity(params = DEFAULT_PARAMS, cityId = 'p00b-city-1', options = {}) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const env = options.env ?? createEnvironment(p.worldSeed);
  const city = { cityId, params: p, options: { junctions: false, junctionBonusShare: 1, ...options }, env, nodes: [], edges: [], storage: new StorageGrid(), history: [], step: 0, status: 'growing', origin: null, rootNodeId: null, fronts: [] };
  const origin = chooseOrigin(env, options.avoidOrigins ?? [], options.minOriginSpacingM ?? 0);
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

function addNode(city, x, z, step, y = null) { const n = { id: city.nodes.length, x: r3(x), z: r3(z), y: r3(y ?? city.env.elevation(x, z)), step, edges: [] }; city.nodes.push(n); return n; }
const degree = n => n.edges.length;
const otherEnd = (city, e, nodeId) => city.nodes[e.from === nodeId ? e.to : e.from];
export const roadWidthOf = order => RULES.roadWidthByOrderM[Math.min(RULES.roadWidthByOrderM.length - 1, order ?? 0)];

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
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const samples = roadProfile(city.env, start, end, city.params.maxGrade); // P00b-01R: the one profile that is judged, scored and stored
  return { candidateId: `cand:${step}:${front.frontId}:${index}`, sourceFrontId: front.frontId, kind: joinNodeId !== null ? 'join' : front.kind, offsetIndex: index, proposedDirection: r1(dirOf(start, end)), proposedLength: r1(length), proposedPolyline: [{ x: start.x, z: start.z }, { x: r3(end.x), z: r3(end.z) }], joinNodeId, terrainSamples: samples, proposedElevationProfile: samples.map(q => [q.s, q.y]) };
}

// P00b-02b: what a candidate meets on its way. Without the option, or when it joins a node, the candidate is unchanged.
// A crossing gives a T variant (stop at the crossing) and, if it is the only road crossed, an X variant (go through);
// an end that lands on a road interior gives a T variant at its projection; an overlap is refused.
function proposeVariants(city, front, dirDeg, index, step) {
  const base = propose(city, front, dirDeg, index, step);
  if (!city.options.junctions || base.joinNodeId !== null) return [base];
  const L = city.params.segmentLengthM; const start = city.nodes[front.roadNodeId]; const end = base.proposedPolyline[1];
  const snap = IR.edgeSnapFactor * L; const b = bbox([start, end], snap);
  const near = city.storage.near(b.minX, b.minZ, b.maxX, b.maxZ).map(id => city.edges[id]);
  const hit = findIntersections(city.nodes, near, start, end, { exclude: new Set([start.id]), edgeSnapM: snap });
  if (hit.overlaps.length) return [{ ...base, kind: 'overlap', presetReason: `overlap: lies on road e${hit.overlaps[0].edgeId} for ${hit.overlaps[0].overlapM} m` }];
  if (hit.crossings.length) {
    const c1 = hit.crossings[0]; const out = [junctionCandidate(city, front, base, c1, 'T', step)];
    const x = junctionCandidate(city, front, base, c1, 'X', step);
    if (hit.crossings.length > 1) x.presetReason = `invalid: crosses ${hit.crossings.length} roads in one segment (e${hit.crossings.map(c => c.edgeId).join(', e')}); several junctions at once are not handled`;
    out.push(x); return out;
  }
  if (hit.endOnEdge) return [junctionCandidate(city, front, base, hit.endOnEdge, 'T', step)];
  return [base];
}
// A T or X candidate through junction point J on road hit.edgeId. The road's height at J comes from its stored profile.
function junctionCandidate(city, front, base, hit, mode, step) {
  const start = city.nodes[front.roadNodeId]; const edge = city.edges[hit.edgeId]; const J = { x: r3(hit.point.x), z: r3(hit.point.z) };
  const existingY = heightOnEdge(edge, hit.sOnEdgeM);
  const p1 = roadProfile(city.env, start, J, city.params.maxGrade); const groundJ = p1.at(-1).y; p1[p1.length - 1] = { ...p1.at(-1), y: existingY };
  let samples = p1; let polyline = [{ x: start.x, z: start.z }, J];
  if (mode === 'X') { const end = base.proposedPolyline[1]; const len1 = p1.at(-1).s; const p2 = roadProfile(city.env, J, end, city.params.maxGrade); p2[0] = { ...p2[0], y: existingY }; samples = [...p1, ...p2.slice(1).map(q => ({ ...q, s: q.s + len1 }))]; polyline = [...polyline, end]; }
  const length = samples.at(-1).s; const edgeLength = edge.length;
  return { ...base, candidateId: `${base.candidateId}:${mode}`, kind: mode === 'T' ? 'junctionT' : 'junctionX', proposedPolyline: polyline, proposedLength: r1(length), proposedDirection: r1(dirOf(start, polyline.at(-1))), terrainSamples: samples, proposedElevationProfile: samples.map(q => [q.s, q.y]), joinNodeId: null,
    junction: { mode, edgeId: edge.id, point: J, sOnEdgeM: r3(hit.sOnEdgeM), splitArmsM: [r1(hit.sOnEdgeM), r1(edgeLength - hit.sOnEdgeM)], existingHeightM: r3(existingY), candidateGroundM: r3(groundJ), heightDifferenceM: r3(Math.abs(groundJ - existingY)), crossingAngleDeg: r1(hit.angleDeg), firstPieceM: r1(p1.at(-1).s), firstPieceExactM: p1.at(-1).s } };
}

// C: hard constraints along the whole candidate, then the terrain cost.
function evaluate(city, c, front) {
  const p = city.params; const L = p.segmentLengthM; const start = city.nodes[front.roadNodeId]; const end = c.proposedPolyline[1];
  const S = c.terrainSamples; const G = profileGrades(S); const maxG = G.maxGrade; const at = r1(G.at);
  c.maxGrade = r3(maxG); c.meanGrade = r3(G.meanGrade); c.profileSamples = G.samples; c.elevationChangeM = r1(Math.abs(S.at(-1).y - S[0].y));
  const fail = reason => { c.status = 'rejected'; c.reason = reason; return c; };
  if (c.presetReason) return fail(c.presetReason);
  // P00b-02b: 3D compatibility first (the profile end is set to the existing road's height, so a grade-separated
  // crossing would otherwise show up as a grade failure).
  if (c.junction && c.junction.heightDifferenceM > IR.junctionHeightTolM) return fail(`grade-separated: the road e${c.junction.edgeId} is ${c.junction.heightDifferenceM} m from the candidate's ground at the crossing (> ${IR.junctionHeightTolM} m); requires infrastructure`);
  const wet = S.find(q => q.water); if (wet) return fail(`water: crosses water at ${wet.s} m of ${c.proposedLength} m`);
  if (maxG > p.maxGrade) return fail(`grade: ${(maxG * 100).toFixed(2)} % > limit ${r1(p.maxGrade * 100)} % at ${at} m`);
  if (!c.junction && c.proposedLength < 0.5 * L) return fail(`join: too short, ${c.proposedLength} m < ${r1(0.5 * L)} m`);
  const jn = c.junction;
  if (jn) { // P00b-02b junction checks (3D first: no silent junction between roads at different heights)
    const minArm = IR.minArmFactor * L; const J = jn.point;
    if (jn.heightDifferenceM > IR.junctionHeightTolM) return fail(`grade-separated: the road e${jn.edgeId} is ${jn.heightDifferenceM} m from the candidate's ground at the crossing (> ${IR.junctionHeightTolM} m); requires infrastructure`);
    if (jn.crossingAngleDeg < IR.minCrossingDeg) return fail(`invalid: near-tangent, ${jn.crossingAngleDeg}° to road e${jn.edgeId} < ${IR.minCrossingDeg}°`);
    if (jn.firstPieceM < minArm) return fail(`invalid: new road piece ${jn.firstPieceM} m < ${r1(minArm)} m`);
    if (jn.mode === 'X' && c.proposedLength - jn.firstPieceM < minArm) return fail(`invalid: piece beyond the junction ${r1(c.proposedLength - jn.firstPieceM)} m < ${r1(minArm)} m`);
    if (Math.min(...jn.splitArmsM) < minArm) return fail(`invalid: degenerate split, arm ${Math.min(...jn.splitArmsM)} m of road e${jn.edgeId} < ${r1(minArm)} m (too near its node)`);
    const close = city.nodes.find(n => n.edges.length >= 3 && Math.hypot(n.x - J.x, n.z - J.z) < IR.minJunctionSpacingFactor * L);
    if (close) return fail(`invalid: near existing junction n${close.id} (${r1(Math.hypot(close.x - J.x, close.z - J.z))} m < ${r1(IR.minJunctionSpacingFactor * L)} m)`);
  }
  // Junction angle at the start (and at the joined node).
  for (const [node, dir] of [[start, c.proposedDirection], ...(c.joinNodeId !== null ? [[city.nodes[c.joinNodeId], norm360(c.proposedDirection + 180)]] : [])]) {
    for (const id of node.edges) { const a = angleDiff(dir, dirOf(node, otherEnd(city, city.edges[id], node.id))); if (a < RULES.minJunctionAngleDeg) return fail(`junction: angle ${r1(a)}° < ${RULES.minJunctionAngleDeg}° at node ${node.id}`); }
    if (degree(node) >= 4) return fail(`junction: node ${node.id} already has 4 roads`);
  }
  if (c.joinNodeId !== null && city.nodes[c.joinNodeId].edges.some(id => otherEnd(city, city.edges[id], c.joinNodeId).id === start.id)) return fail('duplicate: an edge to this node exists');
  // Crossings and clearance against the roads stored near the candidate.
  const clear = RULES.clearanceFactor * L; const b = bbox(c.proposedPolyline, clear);
  const ends = new Set([start.id, ...(c.joinNodeId !== null ? [c.joinNodeId] : [])]);
  const pieces = c.proposedPolyline.slice(1).map((q, i) => [c.proposedPolyline[i], q]);
  for (const id of city.storage.near(b.minX, b.minZ, b.maxX, b.maxZ)) {
    const e = city.edges[id]; const a = city.nodes[e.from]; const z = city.nodes[e.to];
    const isJunctionRoad = jn && e.id === jn.edgeId;
    if (!isJunctionRoad && !ends.has(e.from) && !ends.has(e.to) && pieces.some(([p, q]) => crosses(p, q, a, z))) return fail(`crossing: crosses road e${e.id} without a junction`);
    if (ends.has(e.from) || ends.has(e.to)) continue;
    for (const q of S) {
      if (Math.hypot(q.x - start.x, q.z - start.z) < clear) continue;
      if (c.joinNodeId !== null && Math.hypot(q.x - end.x, q.z - end.z) < clear) continue;
      if (isJunctionRoad && Math.hypot(q.x - jn.point.x, q.z - jn.point.z) < clear) continue; // where it meets the road it joins
      const d = segDist(q, a, z); if (d < clear) return fail(`clearance: ${r1(d)} m from road e${e.id} < ${r1(clear)} m at ${q.s} m`);
    }
  }
  // P03-00: roads of other cities in the same world are read-only obstacles (no cross-city junction): same crossing and
  // clearance rule, refused as CrossCitySpatialConflict.
  for (const o of city.options.otherCities?.() ?? []) for (const id of o.storage.near(b.minX, b.minZ, b.maxX, b.maxZ)) {
    const e = o.edges[id]; const a = o.nodes[e.from]; const z = o.nodes[e.to];
    if (pieces.some(([p0, q]) => crosses(p0, q, a, z))) return fail(`crossCity: CrossCitySpatialConflict, crosses road e${e.id} of ${o.cityId}`);
    for (const q of S) { const d = segDist(q, a, z); if (d < clear) return fail(`crossCity: CrossCitySpatialConflict, ${r1(d)} m from road e${e.id} of ${o.cityId} < ${r1(clear)} m at ${q.s} m`); }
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
  c.terms = { persistence: r3(persistence), terrainCost: c.terrainCost, kind: r3(kindTerm), join: c.joinNodeId !== null ? RULES.joinBonus * p.branchingTendency : c.junction ? r3(RULES.joinBonus * p.branchingTendency * city.options.junctionBonusShare) : 0, variation: r3(variation) };
  c.score = r3(p.directionalPersistence * persistence - p.terrainSensitivity * c.terrainCost + kindTerm + c.terms.join + variation);
}

// E (P00b-02b): commit a junction candidate as one transaction. Returns { edge, split } or { failed }.
function commitJunction(city, c, front, step) {
  const snap = snapshot(city); const jn = c.junction; const e = city.edges[jn.edgeId];
  try {
    const plan = planSplit(e, jn.sOnEdgeM); const before = e.points; const oldTo = e.to;
    const J = addNode(city, plan.junction.x, plan.junction.z, step, plan.junction.y);
    e.versions ??= [{ fromStep: e.step, to: e.to, length: e.length, points: e.points, maxGrade: e.maxGrade }];
    city.storage.remove(e);
    const second = { id: city.edges.length, from: J.id, to: oldTo, length: r1(plan.secondLength), order: e.order, width: e.width ?? roadWidthOf(e.order), step, kind: e.kind, frontId: e.frontId, candidateId: e.candidateId, maxGrade: r3(profileGrades(plan.secondPoints.map((q, i, a) => ({ ...q, s: i ? Math.hypot(q.x - a[0].x, q.z - a[0].z) : 0 }))).maxGrade), points: plan.secondPoints, splitFrom: e.id, lineage: { splitOf: e.id, originalStep: e.step, splitAtStep: step } };
    second.versions = [{ fromStep: step, to: second.to, length: second.length, points: second.points, maxGrade: second.maxGrade }];
    Object.assign(e, { to: J.id, length: r1(plan.firstLength), points: plan.firstPoints, maxGrade: r3(profileGrades(plan.firstPoints.map((q, i, a) => ({ ...q, s: i ? Math.hypot(q.x - a[0].x, q.z - a[0].z) : 0 }))).maxGrade) });
    e.versions.push({ fromStep: step, to: e.to, length: e.length, points: e.points, maxGrade: e.maxGrade });
    city.edges.push(second); city.nodes[oldTo].edges = city.nodes[oldTo].edges.map(id => (id === e.id ? second.id : id)); J.edges.push(e.id, second.id);
    city.storage.add(e); city.storage.add(second);
    // The new road: one edge to J (T), or two edges through J (X).
    const start = city.nodes[front.roadNodeId]; const parent = front.parentRoadId !== null ? city.edges[front.parentRoadId] : null;
    const order = front.kind === 'tip' || front.kind === 'arm' ? (parent?.order ?? 0) : (parent?.order ?? 0) + 1;
    const cut = jn.mode === 'T' ? c.terrainSamples.length - 1 : c.terrainSamples.findIndex(q => q.s === jn.firstPieceExactM); // exact sample of J (no rounding)
    if (cut < 1) throw new Error(`junction sample not found on the candidate profile (${jn.firstPieceExactM} m)`);
    const firstSamples = c.terrainSamples.slice(0, cut + 1); const make = (from, to, pts, kind) => { const ed = { id: city.edges.length, from: from.id, to: to.id, length: r1(pts.at(-1).s - pts[0].s), order, width: roadWidthOf(order), step, kind, frontId: front.frontId, candidateId: c.candidateId, maxGrade: r3(profileGrades(pts.map(q => ({ ...q, s: q.s - pts[0].s }))).maxGrade), points: pts.map(q => ({ x: q.x, z: q.z, y: q.y })) }; ed.versions = [{ fromStep: step, to: ed.to, length: ed.length, points: ed.points, maxGrade: ed.maxGrade }]; city.edges.push(ed); from.edges.push(ed.id); to.edges.push(ed.id); city.storage.add(ed); return ed; };
    const first = make(start, J, firstSamples, c.kind); const added = [first.id];
    if (jn.mode === 'X') { const endP = c.proposedPolyline[2]; const end = addNode(city, endP.x, endP.z, step); const rest = c.terrainSamples.slice(cut); added.push(make(J, end, rest, c.kind).id); }
    // Validate: the existing road keeps every stored point and its length; the graph is sound and root-connected.
    const kept = [...plan.firstPoints.slice(0, -1), ...plan.secondPoints.slice(1)];
    const pointsKept = kept.length === before.length && kept.every((q, i) => q.x === before[i].x && q.z === before[i].z && q.y === before[i].y);
    const lengthKept = Math.abs(plan.firstLength + plan.secondLength - plan.lengthBefore) < 1e-6;
    const problems = [...graphProblems(city), ...(pointsKept ? [] : ['existing road profile changed']), ...(lengthKept ? [] : ['existing road length changed']), ...(city.options.failAfterApply ? ['test: injected failure after apply'] : [])];
    if (problems.length) { restore(city, snap); return { failed: problems }; }
    return { edge: first, addedEdgeIds: added, split: { edgeId: e.id, newEdgeId: second.id, junctionNodeId: J.id, atM: jn.sOnEdgeM, junctionHeightM: J.y, lengthBefore: r1(plan.lengthBefore), lengthsAfter: [e.length, second.length], existingPointsKept: pointsKept } };
  } catch (error) { restore(city, snap); return { failed: [`error: ${error.message}`] }; }
}

// E: commit one candidate.
function commit(city, c, front, step) {
  const start = city.nodes[front.roadNodeId];
  const end = c.joinNodeId !== null ? city.nodes[c.joinNodeId] : addNode(city, c.proposedPolyline[1].x, c.proposedPolyline[1].z, step);
  const parent = front.parentRoadId !== null ? city.edges[front.parentRoadId] : null;
  const order = front.kind === 'tip' || front.kind === 'arm' ? (parent?.order ?? 0) : front.kind === 'origin' ? 0 : (parent?.order ?? 0) + 1;
  const edge = { id: city.edges.length, from: start.id, to: end.id, length: c.proposedLength, order, width: roadWidthOf(order), step, kind: c.kind, frontId: front.frontId, candidateId: c.candidateId, maxGrade: c.maxGrade, points: c.terrainSamples.map(q => ({ x: q.x, z: q.z, y: q.y })) };
  city.edges.push(edge); start.edges.push(edge.id); end.edges.push(edge.id); city.storage.add(edge);
  return edge;
}
const summary = c => ({ ...(c.junction ? { junction: c.junction } : {}), candidateId: c.candidateId, sourceFrontId: c.sourceFrontId, kind: c.kind, proposedDirection: c.proposedDirection, proposedLength: c.proposedLength, proposedPolyline: c.proposedPolyline, joinNodeId: c.joinNodeId, maxGrade: c.maxGrade, meanGrade: c.meanGrade, elevationChangeM: c.elevationChangeM, status: c.status, reason: c.reason ?? null, score: c.score ?? null, terms: c.terms ?? null, profile: c.proposedElevationProfile });

// One growth decision. Returns the history event.
export function growStep(city) {
  if (city.status !== 'growing') return null;
  const step = city.step + 1; const fronts = deriveFronts(city);
  const offsets = { tip: RULES.tipOffsetsDeg, side: RULES.sideOffsetsDeg, arm: RULES.armOffsetsDeg };
  const cands = [];
  for (const f of fronts) offsets[f.kind].forEach((o, k) => { for (const c of proposeVariants(city, f, norm360(f.direction + o), k, step)) cands.push({ c, f }); });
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
  let chosen = null; let edge = null; let split = null; let addedEdgeIds = null; const rolledBack = [];
  for (const x of ok) {
    if (!x.c.junction) { chosen = x; edge = commit(city, x.c, x.f, step); break; }
    const r = commitJunction(city, x.c, x.f, step);
    if (r.failed) { rolledBack.push({ candidateId: x.c.candidateId, problems: r.failed }); const rec = event.candidates.find(y => y.candidateId === x.c.candidateId); rec.status = 'rejected'; rec.reason = `transaction: rolled back (${r.failed.join('; ')})`; continue; }
    chosen = x; edge = r.edge; split = r.split; addedEdgeIds = r.addedEdgeIds; break;
  }
  if (rolledBack.length) event.rolledBack = rolledBack;
  if (!chosen) { city.status = 'stalled'; Object.assign(event, { status: 'stalled', reason: 'every feasible candidate failed its transaction' }); city.history.push(event); return event; }
  chosen.c.status = 'selected';
  event.candidates.find(x => x.candidateId === chosen.c.candidateId).status = 'selected';
  city.fronts = deriveFronts(city);
  const before = new Set(fronts.map(f => f.frontId)); const after = new Set(city.fronts.map(f => f.frontId));
  Object.assign(event, { status: 'committed', selected: chosen.c.candidateId, sourceFrontId: chosen.f.frontId, edgeId: edge.id, newNodeId: chosen.c.joinNodeId === null && !split ? edge.to : null, joinedNodeId: chosen.c.joinNodeId, ...(split ? { split, junctionNodeId: split.junctionNodeId, edgeIds: addedEdgeIds } : {}), frontsAdded: [...after].filter(k => !before.has(k)), frontsRemoved: [...before].filter(k => !after.has(k)), frontsAfter: [...after] });
  city.history.push(event);
  return event;
}

// TEST path (controlled fixtures only): one road attempt from a node in a given direction, through the same
// proposeVariants → evaluate → score → commit / transaction code as growStep. pickKind chooses which variant is committed.
export function attemptRoad(city, nodeId, dirDeg, pickKind = null) {
  const step = city.step + 1; const node = city.nodes[nodeId];
  const front = { frontId: `front:${nodeId}:test`, kind: 'tip', roadNodeId: nodeId, parentRoadId: node.edges[0] ?? null, cityId: city.cityId, position: { x: node.x, z: node.z }, direction: dirDeg, elevation: node.y, localRoadHierarchy: 0, generationStep: node.step };
  const cands = proposeVariants(city, front, dirDeg, 0, step);
  for (const c of cands) { evaluate(city, c, front); if (c.status === 'feasible') score(city, c, front, step); }
  const pick = (pickKind ? cands.find(c => c.kind === pickKind) : null) ?? cands[0];
  if (pick.status !== 'feasible') return { candidates: cands.map(summary), pick: summary(pick), committed: false };
  const r = pick.junction ? commitJunction(city, pick, front, step) : { edge: commit(city, pick, front, step) };
  if (r.failed) return { candidates: cands.map(summary), pick: summary(pick), committed: false, rolledBack: r.failed };
  city.step = step; city.history.push({ step, kind: 'test', status: 'committed', selected: pick.candidateId, edgeId: r.edge.id, ...(r.split ? { split: r.split, edgeIds: r.addedEdgeIds } : {}) });
  return { candidates: cands.map(summary), pick: summary(pick), committed: true, edge: r.edge, split: r.split ?? null };
}

export function simulate(params = DEFAULT_PARAMS, maxSteps = 30, options = {}) {
  const t0 = Date.now(); const city = createCity(params, undefined, options);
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
  let edges;
  if (!city.edges.some(e => e.versions)) { const ids = city.history.filter(e => e.status === 'committed' && e.step <= upTo).map(e => e.edgeId); edges = ids.map(id => city.edges[id]); }
  else edges = city.edges.map(e => { if (!e.versions) return e.step <= upTo ? e : null; const v = e.versions.filter(x => x.fromStep <= upTo).at(-1); return v ? { ...e, to: v.to, length: v.length, points: v.points, maxGrade: v.maxGrade } : null; }).filter(Boolean);
  const nodeIds = new Set(edges.flatMap(e => [e.from, e.to])); if (city.rootNodeId !== null) nodeIds.add(city.rootNodeId);
  return { nodes: city.nodes.filter(n => nodeIds.has(n.id)), edges };
}
