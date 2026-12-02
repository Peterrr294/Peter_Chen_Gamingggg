// A City of Cities — GROWTH-01D cross-region block completion ("seam healing"). Pure; Node and the page's worker.
//
// A region is generated alone, so a block that the shared edge of two regions crosses is computed as two clipped
// fragments (GROWTH-01C keeps the shallow ones as reserve). Once BOTH regions are committed, this module rebuilds such a
// block from authoritative geometry and replaces only the fragments' parcels and buildings:
//   1. Reproduction gate  each region's blocks, parcels and buildings must be reproduced EXACTLY (stored signatures) by
//                         the existing generators from its stored terrain and network. Otherwise its rules are not
//                         reproducible through public interfaces (e.g. a mixed Local DNA rule) and the seam is refused.
//   2. Seam window        a 1,024 m terrain window centred on the shared edge, stitched node by node from the two
//                         regions' own fields (the shared edge row is the same world line), with both regions' roads.
//   3. Existing chain     generateBlocks → generateParcels (G01C) → generateBuildings (+ the ramp vacate step) on the
//                         window. No generator rule is copied or changed; no envelope API is used.
//   4. Cross blocks       window blocks that cross the shared edge and are not clipped by the window. Because the window
//                         block field is built from the real road corridors, water and terrain of both sides, a road,
//                         a waterway or unbuildable land between the fragments keeps them separate by construction.
//   5. Validation         the fragments must make up the window block (area within tolerance), same DNA, same height
//                         centre, every new parcel inside its block with street frontage, every building inside its
//                         parcel, above the shoreline and clear of kept buildings. Any failure refuses the whole seam.
// Nothing is mutated here: the caller commits the returned result atomically (or not at all).
import { generateBlocks, ringsIntersect } from '../seed-terrain/BlockGenerator.js';
import { generateParcels, withGeometryPolicy } from '../seed-terrain/ParcelGenerator.js';
import { generateBuildings } from '../seed-terrain/BuildingGenerator.js';
import { vacateBuildings } from '../city-of-cities/RoadRampPlanner.js';
import { PARCEL_RULES } from '../seed-terrain/parcelRules.js';
import { fnv } from './growthIntent.js';

export const SEAM_RULES = Object.freeze({
  version: 'G01D/v1',
  areaTolerance: 0.03, // fragments vs window block: relative area difference accepted (1 m block field, 0.3 m simplification)
  edgeTolM: 2, // a vertex this close to a line lies on it (the block generator's own boundary tolerance)
  crossM: 1, // a block crosses the shared edge when it reaches this far into both regions
  networkMarginM: 60, // roads within this distance of the window are part of the window network
});

const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
const centroid = ring => ({ x: ring.reduce((s, p) => s + p.x, 0) / ring.length, z: ring.reduce((s, p) => s + p.z, 0) / ring.length });
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const ringDist = (ring, p) => { let d = Infinity; for (let i = 0; i < ring.length; i += 1) d = Math.min(d, segD(p, ring[i], ring[(i + 1) % ring.length])); return d; };
const bbox = r => { const xs = r.map(p => p.x); const zs = r.map(p => p.z); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };
const segX = (p, q, a, b) => { const o = (u, v, w) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x); return o(p, q, a) * o(p, q, b) < 0 && o(a, b, p) * o(a, b, q) < 0; };
const overlap = (A, B) => A.some(p => inside(B, p.x, p.z)) || B.some(p => inside(A, p.x, p.z)) || A.some((p, i) => B.some((a, j) => segX(p, A[(i + 1) % A.length], a, B[(j + 1) % B.length])));
const r1 = v => Math.round(v * 10) / 10;
const clock = () => (globalThis.performance ?? Date).now();
// GROWTH-01E profiling: stage timer (ms), recorded on every result; no effect on geometry.
const timer = () => { const ms = {}; let t = clock(); return { ms, lap: k => { const n = clock(); ms[k] = Math.round((ms[k] ?? 0) + n - t); t = n; } }; };

// ---------- 1. reproduction gate ----------
// The region's urban chain as WorldContext.generateChunk runs it (blocks, parcels, buildings, ramp vacate), through the
// public generators only. Returns { ok, reason, inputs } — inputs are reused for the window.
export function regionInputs(session, chunkId, geometryPolicy) {
  const L = session.layers.get(chunkId); const chunk = session.world.chunks.get(chunkId); const gp = chunk.generationParameters; const ctx = gp.growthContext ?? null;
  const T = L.worldTerrain ?? L.terrain; const net = L.net?.network ?? L.city.network; const cityMatch = L.city.cityMatch;
  return { chunkId, chunk, L, ctx, T, net, cityMatch, dna: cityMatch.selectedDNA.id, urbanSeed: gp.urbanSeed, centre: L.city.buildings.source.centre, vertical: Boolean(ctx?.vertical), shownHeight: L.terrain.fields.height, g01c: Boolean(ctx) && geometryPolicy !== 'legacy' };
}
export function reproduces(inp) {
  const tm = timer(); const done = r => ({ ...r, ms: tm.ms });
  const id = { identity: { worldSeed: inp.urbanSeed } };
  const blocks = generateBlocks(inp.T.fields, inp.T.analysis, inp.net, inp.cityMatch, inp.T.config, id);
  tm.lap('blocks');
  if (blocks.signature !== inp.L.city.blocks.signature) return done({ ok: false, reason: `blocks of ${inp.chunkId} are not reproduced by the public generator` });
  const run = () => generateParcels(blocks, inp.T.fields, inp.net, inp.cityMatch, inp.T.config, id);
  const parcels = inp.g01c ? withGeometryPolicy('G01C', run) : run(); tm.lap('parcels');
  if (parcels.signature !== inp.L.city.parcels.signature) return done({ ok: false, reason: `parcels of ${inp.chunkId} need a rule that is not public (Local DNA ${JSON.stringify(inp.ctx?.localDNA?.weights ?? null)})` });
  let b = generateBuildings(parcels, inp.T.fields, inp.cityMatch, inp.T.config, { ...id, ...(inp.ctx?.centre ? { centre: inp.ctx.centre } : {}) });
  if (inp.vertical) b = vacateBuildings(b, inp.T.fields, inp.shownHeight).buildings;
  tm.lap('buildings');
  if (b.signature !== inp.L.city.buildings.signature) return done({ ok: false, reason: `buildings of ${inp.chunkId} need a rule that is not public (Local DNA ${JSON.stringify(inp.ctx?.localDNA?.weights ?? null)})` });
  return done({ ok: true });
}

// ---------- GROWTH-01E: bounded caches (module level: survive sessions in one worker / process) ----------
// A value is reused only for a key that contains every input it depends on; values are never mutated after creation.
const lru = cap => { const m = new Map(); return { get: k => { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; }, set: (k, v) => { m.delete(k); m.set(k, v); if (m.size > cap) m.delete(m.keys().next().value); }, get size() { return m.size; }, clear: () => m.clear() }; };
export const SEAM_CACHE = Object.freeze({ gate: lru(64), plan: lru(16), version: 'G01E/v1' });
const J = x => JSON.stringify(x);
// Everything a region contributes to a seam result: identity, stored outputs, seeds and growth order.
export const regionKey = (session, inp) => J([session.worldSeed, inp.chunkId, inp.chunk.outputs.signatures, inp.urbanSeed, inp.chunk.growthStep ?? -1, inp.g01c]);

// G01E precondition: a region whose Local DNA is a single prototype (or the origin). A mixed Local DNA uses the private
// trait field, so its seams stay refused exactly as in G01D (no partial acceptance of a mixed rule).
export function singlePrototype(inp) {
  const l = inp.ctx?.localDNA; if (!l) return { ok: true };
  const keys = Object.keys(l.weights ?? {}); const pk = Object.keys(l.parentWeights ?? l.weights ?? {});
  return keys.length === 1 && pk.length === 1 && keys[0] === pk[0] ? { ok: true } : { ok: false, reason: `parcels and buildings of ${inp.chunkId} need a rule that is not public (Local DNA ${J(l.weights)})` };
}
// G01E reproduction gate on exactly the objects a seam replaces: the public chain (stored blocks → parcels → buildings →
// ramp vacate) restricted to the fragment blocks must give the stored parcels and buildings of those blocks, compared as
// complete objects. Blocks have no Local DNA hook; their stored result (with its 1 m fields) is the authoritative input.
export function reproducesBlocks(inp, blockIds) {
  const tm = timer(); const done = r => ({ ...r, ms: tm.ms }); const set = new Set(blockIds);
  const id = { identity: { worldSeed: inp.urbanSeed } };
  const run = () => generateParcels(inp.L.city.blocks, inp.T.fields, inp.net, inp.cityMatch, inp.T.config, { ...id, onlyBlockIds: [...set] });
  const parcels = inp.g01c ? withGeometryPolicy('G01C', run) : run(); tm.lap('parcels');
  const stored = inp.L.city.parcels.parcels.filter(p => set.has(p.blockId));
  if (J(parcels.parcels) !== J(stored)) return done({ ok: false, reason: `parcels of the ${set.size} fragment block(s) of ${inp.chunkId} are not reproduced by the public generator` });
  let b = generateBuildings(parcels, inp.T.fields, inp.cityMatch, inp.T.config, { ...id, ...(inp.ctx?.centre ? { centre: inp.ctx.centre } : {}) });
  if (inp.vertical) b = vacateBuildings(b, inp.T.fields, inp.shownHeight).buildings;
  tm.lap('buildings');
  const pid = new Set(stored.map(p => p.id)); const storedB = inp.L.city.buildings.buildings.filter(x => pid.has(x.parcelId));
  if (J(b.buildings) !== J(storedB)) return done({ ok: false, reason: `buildings of the fragment blocks of ${inp.chunkId} are not reproduced by the public generator` });
  return done({ ok: true, parcels: stored.length, buildings: storedB.length });
}

// ---------- 2. seam window ----------
// side: 'maxX' (B east of A) or 'maxZ' (B south of A). The window's centre column (row) is the shared edge.
function stitch(fa, fb, side) {
  const { columns, segments } = fa.grid; const h = segments / 2; const n = columns * columns;
  const pick = (r, c) => (side === 'maxX' ? (c <= h ? ['a', r * columns + c + h] : ['b', r * columns + c - h]) : (r <= h ? ['a', (r + h) * columns + c] : ['b', (r - h) * columns + c]));
  const map = new Int32Array(n); const from = new Uint8Array(n);
  for (let r = 0; r < columns; r += 1) for (let c = 0; c < columns; c += 1) { const [s, i] = pick(r, c); map[r * columns + c] = i; from[r * columns + c] = s === 'a' ? 0 : 1; }
  const copy = (xa, xb) => { const out = new xa.constructor(n); for (let k = 0; k < n; k += 1) out[k] = from[k] ? xb[map[k]] : xa[map[k]]; return out; };
  return { copy, grid: { ...fa.grid, originX: fa.grid.originX + (side === 'maxX' ? fa.grid.size / 2 : 0), originZ: fa.grid.originZ + (side === 'maxZ' ? fa.grid.size / 2 : 0) } };
}
function windowFields(a, b, side) {
  const { copy, grid } = stitch(a.T.fields, b.T.fields, side); const fields = { grid };
  for (const [k, v] of Object.entries(a.T.fields)) if (ArrayBuffer.isView(v) && v.length === grid.columns * grid.columns && ArrayBuffer.isView(b.T.fields[k])) fields[k] = copy(v, b.T.fields[k]);
  const analysis = a.T.analysis?.suitabilityMask && b.T.analysis?.suitabilityMask ? { suitabilityMask: copy(a.T.analysis.suitabilityMask, b.T.analysis.suitabilityMask) } : {};
  return { fields, analysis, shownHeight: copy(a.shownHeight, b.shownHeight) };
}
function windowNetwork(a, b, grid) {
  const h = grid.size / 2 + SEAM_RULES.networkMarginM; const inWin = p => Math.abs(p.x - grid.originX) <= h && Math.abs(p.z - grid.originZ) <= h;
  const edges = []; const ref = new Map();
  for (const inp of [a, b]) for (const e of inp.net.edges) if (e.points.some(inWin)) { const id = edges.length; ref.set(id, { chunkId: inp.chunkId, edgeId: e.id }); edges.push({ ...e, id }); }
  return { graph: { edges, nodes: [], strategy: a.net.strategy, signature: `seam:${a.net.signature}:${b.net.signature}` }, ref };
}

// ---------- GROWTH-01E: building generation context of a committed seam ----------
// The exact inputs the seam's buildings were generated with (window terrain of its two regions, the older region's seed,
// the city height centre, ramp vacate), so building-only regeneration of a seam-owned block uses the same chain.
export function seamBuildingContext(session, seam, geometryPolicy) {
  const [aId, bId] = seam.regions; const a = regionInputs(session, aId, geometryPolicy); const b = regionInputs(session, bId, geometryPolicy);
  const W = windowFields(a, b, seam.side);
  const parcels = { parcels: seam.parcels, signature: seam.signature, stats: { parcels: seam.parcels.length, parcelArea: seam.parcels.reduce((t, x) => t + x.area, 0) } };
  const generate = (ruleAt = null) => { let r = generateBuildings(parcels, W.fields, a.cityMatch, a.T.config, { identity: { worldSeed: seam.seamSeed }, centre: a.centre, ...(ruleAt ? { ruleAt } : {}) }); if (a.vertical || b.vertical) r = vacateBuildings(r, W.fields, W.shownHeight).buildings; return r; };
  return { generate, dna: a.dna, fields: W.fields, roadsSignature: [a.chunk.outputs.signatures.network, b.chunk.outputs.signatures.network] }; // PLAY-01A: read-only terrain for local footprint validation
}

// ---------- 3–5. one shared edge ----------
// Returns { seamId, status: 'healed' | 'refused' | 'none', reason, blocks: [...], change } without mutating anything.
// mode 'g01d': region-wide reproduction gate, parcels for the whole window (the validated GROWTH-01D path).
// mode 'g01e': single-prototype precondition + reproduction gate on the fragment blocks, parcels only for the blocks being
//              completed, and the bounded plan cache. Same inputs, same generators: the result must equal 'g01d'.
export function planSeam(session, aId, bId, side, { geometryPolicy = 'g01c', onValidate = null, mode = 'g01d' } = {}) {
  const seamId = `seam:${aId}|${bId}`; const t0 = (globalThis.performance ?? Date).now(); const tm = timer(); const gate = {};
  const a = regionInputs(session, aId, geometryPolicy); const b = regionInputs(session, bId, geometryPolicy);
  const fast = mode === 'g01e';
  // the seam's complete inputs: both regions, what other seams already removed from them, their building overrides
  const planKey = fast && !onValidate ? J([SEAM_CACHE.version, side, geometryPolicy, regionKey(session, a), regionKey(session, b), [aId, bId].map(c => [[...session.removedBy(c, 'removedParcelIds')].sort(), [...session.removedBy(c, 'removedBuildingIds')].sort(), session.overrides.get(c)?.buildings.signature ?? null])]) : null;
  if (planKey) { const hit = SEAM_CACHE.plan.get(planKey); if (hit) return { ...hit, cached: true, ms: Math.round((globalThis.performance ?? Date).now() - t0), profile: { cacheHit: Math.round((globalThis.performance ?? Date).now() - t0) } }; }
  const keep = r => { if (planKey) SEAM_CACHE.plan.set(planKey, r); return r; };
  const refuse = reason => ({ seamId, edge: `${aId}|${bId}`, side, status: 'refused', reason, blocks: [], ms: Math.round((globalThis.performance ?? Date).now() - t0) });
  if (a.chunk.cityId !== b.chunk.cityId) return refuse('different cities: a city boundary is a real urban boundary');
  if (a.dna !== b.dna) return refuse(`different DNA (${a.dna} | ${b.dna}): blending is not implemented`);
  if (Math.hypot(a.centre.x - b.centre.x, a.centre.z - b.centre.z) > 0.01) return refuse('different building height centres');
  tm.lap('inputs');
  if (fast) for (const inp of [a, b]) { const r = singlePrototype(inp); if (!r.ok) return keep(refuse(`reproduction gate: ${r.reason}`)); }
  if (!fast) for (const inp of [a, b]) { const r = session.reproduction(inp); gate[inp.chunkId] = r.cached ? 'cached' : r.ms; if (!r.ok) return refuse(`reproduction gate: ${r.reason}`); }
  tm.lap('gate');
  const W = windowFields(a, b, side); const { graph, ref } = windowNetwork(a, b, W.fields.grid); tm.lap('window');
  const seamSeed = [a, b].sort((x, y) => (x.chunk.growthStep ?? -1) - (y.chunk.growthStep ?? -1) || x.chunkId.localeCompare(y.chunkId))[0].urbanSeed; // the older region's seed
  const id = { identity: { worldSeed: seamSeed } };
  const blocks = generateBlocks(W.fields, W.analysis, graph, a.cityMatch, a.T.config, id); tm.lap('windowBlocks');
  const seamLine = side === 'maxX' ? W.fields.grid.originX : W.fields.grid.originZ; const coord = p => (side === 'maxX' ? p.x : p.z);
  const crosses = blk => { const v = blk.polygon.map(coord); return Math.min(...v) < seamLine - SEAM_RULES.crossM && Math.max(...v) > seamLine + SEAM_RULES.crossM; };
  const touchesSeam = blk => blk.polygon.some(p => Math.abs(coord(p) - seamLine) <= SEAM_RULES.edgeTolM);
  const candidates = blocks.blocks.filter(blk => crosses(blk));
  let parcels = null;
  if (!fast) { const runParcels = () => generateParcels(blocks, W.fields, graph, a.cityMatch, a.T.config, id); parcels = geometryPolicy !== 'legacy' ? withGeometryPolicy('G01C', runParcels) : runParcels(); tm.lap('windowParcels'); }
  const report = []; const healed = [];
  // fragments of each region touching the shared edge (for the "real boundary" report)
  const frags = inp => inp.L.city.blocks.blocks.filter(blk => blk.clippedByBoundary && touchesSeam(blk));
  for (const blk of candidates) {
    const key = `${seamId}:${blk.id}`;
    if (blk.clippedByBoundary) { report.push({ blockId: blk.id, status: 'refused', reason: 'the block also reaches another region edge (corner block): it cannot be completed from these two regions', area: r1(blk.area) }); continue; }
    if (blk.kind && blk.kind !== 'block' && blk.kind !== 'buildableFragment') { report.push({ blockId: blk.id, status: 'refused', reason: `window block is ${blk.kind} (not a building block)`, area: r1(blk.area) }); continue; }
    const fa = frags(a).filter(f => inside(blk.polygon, centroid(f.polygon).x, centroid(f.polygon).z)); const fb = frags(b).filter(f => inside(blk.polygon, centroid(f.polygon).x, centroid(f.polygon).z));
    if (!fa.length || !fb.length) { report.push({ blockId: blk.id, status: 'refused', reason: `no fragment on ${!fa.length ? aId : bId} inside the window block`, area: r1(blk.area) }); continue; }
    const fragArea = [...fa, ...fb].reduce((s, f) => s + f.area, 0); const diff = Math.abs(fragArea - blk.area) / blk.area;
    if (diff > SEAM_RULES.areaTolerance) { report.push({ blockId: blk.id, status: 'refused', reason: `fragments (${r1(fragArea)} m²) do not make up the window block (${r1(blk.area)} m², ${(diff * 100).toFixed(1)} % apart)`, area: r1(blk.area) }); continue; }
    healed.push({ key, blk, fa, fb, fragArea, diff });
  }
  // fragments on the shared edge that no cross block covers: the seam is a real boundary there (road, water, terrain)
  const boundaries = [];
  for (const [inp, other] of [[a, b], [b, a]]) for (const f of frags(inp)) {
    if (healed.some(h => (inp === a ? h.fa : h.fb).includes(f))) continue;
    const c = centroid(f.polygon); const wb = blocks.blocks.find(x => inside(x.polygon, c.x, c.z));
    const why = !wb ? 'no window block at the fragment (water or unbuildable land in the window)' : !crosses(wb) ? 'the window block stays on one side: a road corridor, water or unbuildable land lies on the shared edge' : wb.clippedByBoundary ? 'corner block (another region edge)' : 'refused (see blocks)';
    boundaries.push({ region: inp.chunkId, blockId: f.id, area: r1(f.area), reason: why, at: { x: r1(c.x), z: r1(c.z) } });
  }
  for (const e of report) { const blk = blocks.blocks.find(x => x.id === e.blockId); if (blk) { const c = centroid(blk.polygon); e.at = { x: r1(c.x), z: r1(c.z) }; } }
  if (!healed.length) return keep({ seamId, edge: `${aId}|${bId}`, side, status: 'none', reason: candidates.length ? 'no cross-region block passed the checks' : 'no window block crosses the shared edge', blocks: report, boundaries, ms: Math.round((globalThis.performance ?? Date).now() - t0) });
  tm.lap('detect');

  // G01E: the reproduction gate on exactly the fragments this seam replaces (cached per region state and block set)
  if (fast) for (const [inp, key] of [[a, 'fa'], [b, 'fb']]) {
    const ids = [...new Set(healed.flatMap(h => h[key].map(f => f.id)))].sort(); const gk = J([regionKey(session, inp), ids]);
    let r = SEAM_CACHE.gate.get(gk); const hit = Boolean(r); if (!r) { r = reproducesBlocks(inp, ids); SEAM_CACHE.gate.set(gk, r); }
    gate[inp.chunkId] = hit ? 'cached' : r.ms; if (!r.ok) return keep(refuse(`reproduction gate: ${r.reason}`));
  }
  if (fast) { tm.lap('gate'); const runParcels = () => generateParcels(blocks, W.fields, graph, a.cityMatch, a.T.config, { ...id, onlyBlockIds: healed.map(h => h.blk.id) }); parcels = geometryPolicy !== 'legacy' ? withGeometryPolicy('G01C', runParcels) : runParcels(); tm.lap('windowParcels'); }

  // parcels and buildings of the healed blocks (one building call, so "largest parcel of the same block" sees the block)
  const healedIds = new Set(healed.map(h => h.blk.id));
  const newParcels = parcels.parcels.filter(p => healedIds.has(p.blockId)).map(p => ({ ...p, frontageRefs: (p.frontages ?? []).map(f => ref.get(f.edgeId)), seamId }));
  const subset = { ...parcels, parcels: newParcels };
  let built = generateBuildings(subset, W.fields, a.cityMatch, a.T.config, { ...id, centre: a.centre });
  if (a.vertical || b.vertical) built = vacateBuildings(built, W.fields, W.shownHeight).buildings;
  const newBuildings = built.buildings; tm.lap('buildings');

  // what is replaced
  const fragIds = { [aId]: new Set(healed.flatMap(h => h.fa.map(f => f.id))), [bId]: new Set(healed.flatMap(h => h.fb.map(f => f.id))) };
  const removed = {}; const reserveBefore = {};
  for (const inp of [a, b]) {
    const ps = inp.L.city.parcels.parcels.filter(p => fragIds[inp.chunkId].has(p.blockId)); const pid = new Set(ps.map(p => p.id));
    removed[inp.chunkId] = { parcels: ps, buildings: session.buildingsOf(inp.chunkId).buildings.filter(x => pid.has(x.parcelId)) };
    reserveBefore[inp.chunkId] = (inp.L.city.parcels.residuals ?? []).filter(r => fragIds[inp.chunkId].has(r.blockId) && /region-edge strip/.test(r.reason));
  }

  tm.lap('replaced');
  // validation (any failure refuses the whole seam)
  const problems = [];
  const f = W.fields; const g = f.grid; const hh = g.size / 2;
  const shore = (x, z) => { const gx = Math.min(g.segments, Math.max(0, (x - g.originX + hh) / g.spacing)); const gz = Math.min(g.segments, Math.max(0, (z - g.originZ + hh) / g.spacing)); const c0 = Math.min(g.segments - 1, Math.floor(gx)); const r0 = Math.min(g.segments - 1, Math.floor(gz)); const tx = gx - c0; const tz = gz - r0; const at = (r, c) => { const sf = f.waterSurface[r * g.columns + c]; return Number.isFinite(sf) ? Math.max(-3, Math.min(3, f.height[r * g.columns + c] - sf)) : 3; }; return (at(r0, c0) * (1 - tx) + at(r0, c0 + 1) * tx) * (1 - tz) + (at(r0 + 1, c0) * (1 - tx) + at(r0 + 1, c0 + 1) * tx) * tz; };
  const blockOf = new Map(healed.map(h => [h.blk.id, h.blk]));
  for (const p of newParcels) {
    const blk = blockOf.get(p.blockId);
    if (!p.frontageLines?.length || !p.frontageRefs.length || p.frontageRefs.some(x => !x)) problems.push(`parcel ${p.id}: no street frontage on a committed road`);
    if (!p.polygon.every(v => inside(blk.polygon, v.x, v.z) || ringDist(blk.polygon, v) <= 0.5)) problems.push(`parcel ${p.id}: outside its block`);
    if (ringsIntersect([p.polygon, ...(p.holes ?? [])])) problems.push(`parcel ${p.id}: invalid polygon`);
  }
  const parcelById = new Map(newParcels.map(p => [p.id, p]));
  const kept = [a, b].flatMap(inp => { const gone = new Set(removed[inp.chunkId].buildings.map(x => x.id)); return session.buildingsOf(inp.chunkId).buildings.filter(x => !gone.has(x.id)); });
  const keptNear = kept.map(x => ({ x, bb: bbox(x.footprint.polygon) }));
  for (const nb of newBuildings) {
    const ring = nb.footprint.polygon; const p = parcelById.get(nb.parcelId);
    if (!p || !ring.every(v => inside(p.polygon, v.x, v.z))) problems.push(`building ${nb.id}: outside its parcel`);
    if (ring.some(v => shore(v.x, v.z) < 0)) problems.push(`building ${nb.id}: below the shoreline`);
    const bb = bbox(ring); for (const k of keptNear) if (k.bb[0] <= bb[2] && bb[0] <= k.bb[2] && k.bb[1] <= bb[3] && bb[1] <= k.bb[3] && overlap(ring, k.x.footprint.polygon)) problems.push(`building ${nb.id}: overlaps kept building ${k.x.id}`);
  }
  if (onValidate) problems.push(...(onValidate({ newParcels, newBuildings }) ?? []));
  if (problems.length) return (onValidate ? r => r : keep)({ seamId, edge: `${aId}|${bId}`, side, status: 'refused', reason: `validation: ${problems.slice(0, 5).join('; ')}${problems.length > 5 ? ` (+${problems.length - 5})` : ''}`, blocks: report, boundaries, ms: Math.round((globalThis.performance ?? Date).now() - t0) });

  tm.lap('validate');
  // old → new mapping by overlap (stable ids, never array order)
  const mapping = [...removed[aId].parcels.map(p => [aId, p]), ...removed[bId].parcels.map(p => [bId, p])].map(([cid, p]) => { const c = centroid(p.polygon); const to = newParcels.filter(q => inside(q.polygon, c.x, c.z) || overlap(p.polygon, q.polygon)).map(q => q.id); return { from: `${cid}/${p.id}`, to }; });
  const area = list => list.reduce((s, p) => s + p.area, 0); const floor = list => list.reduce((s, x) => s + x.footprintArea * x.floorsEstimate, 0);
  const shallowOld = [a, b].flatMap(inp => removed[inp.chunkId].parcels.filter(p => (p.depth ?? 99) < 0.5 * (PARCEL_RULES.byDNA[a.dna]?.maxDepth ?? 32) && p.polygon.some(v => Math.abs(coord(v) - seamLine) <= SEAM_RULES.edgeTolM)));
  const metrics = {
    blocks: healed.map(h => ({ blockId: h.blk.id, areaM2: r1(h.blk.area), fragments: { [aId]: h.fa.map(x => x.id), [bId]: h.fb.map(x => x.id) }, fragmentAreaM2: r1(h.fragArea), areaDiffPct: +(h.diff * 100).toFixed(2) })),
    reserveStripsBefore: [...reserveBefore[aId], ...reserveBefore[bId]].length, reserveAreaBeforeM2: r1([...reserveBefore[aId], ...reserveBefore[bId]].reduce((s, r) => s + r.area, 0)),
    parcelsBefore: removed[aId].parcels.length + removed[bId].parcels.length, shallowSeamParcelsBefore: shallowOld.length, parcelsAfter: newParcels.length,
    buildableAreaBeforeM2: r1(area([...removed[aId].parcels, ...removed[bId].parcels])), buildableAreaAfterM2: r1(area(newParcels)),
    buildingsBefore: removed[aId].buildings.length + removed[bId].buildings.length, buildingsAfter: newBuildings.length,
    floorAreaBeforeM2: Math.round(floor([...removed[aId].buildings, ...removed[bId].buildings])), floorAreaAfterM2: Math.round(floor(newBuildings)),
    reserveAfter: (parcels.residuals ?? []).filter(r => healedIds.has(r.blockId)).map(r => ({ area: r1(r.area), reason: r.reason })),
    invalidParcels: 0, parcelsWithoutStreetAccess: newParcels.filter(p => !p.frontageLines?.length).length,
  };
  tm.lap('mapping');
  const signature = fnv(JSON.stringify([newParcels.map(p => [p.id, p.polygon]), newBuildings.map(x => [x.id, x.footprint.polygon, x.height])]));
  return keep({
    seamId, edge: `${aId}|${bId}`, side, status: 'healed', policy: SEAM_RULES.version, mode, seamSeed, blocks: report, boundaries, metrics, mapping,
    change: { removedParcelIds: { [aId]: removed[aId].parcels.map(p => p.id), [bId]: removed[bId].parcels.map(p => p.id) }, removedBuildingIds: { [aId]: removed[aId].buildings.map(x => x.id), [bId]: removed[bId].buildings.map(x => x.id) }, parcels: newParcels, buildings: newBuildings, blocks: healed.map(h => h.blk), regions: [aId, bId], approvedArea: healed.map(h => h.blk.polygon) },
    signature, ms: Math.round((globalThis.performance ?? Date).now() - t0), profile: { ...tm.ms, gateByRegion: gate },
  });
}
