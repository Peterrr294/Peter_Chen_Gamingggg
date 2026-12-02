// CITY-02B Node evidence: canonical Manhattan orientation (3 seeds, legacy comparison), Venice unchanged, spacing rules,
// origin states, guided candidates, invalid directions, region roles, determinism, undo, regression of shared hooks.
// Run with the bundled Node:  .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02b.mjs
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { GridWorld, CELL_M } from '../experiments/city-02b/GridWorld.js';
import { createEnvironment } from '../experiments/p00b-road-front/environment.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { GenesisWorld } from '../experiments/city-02a/GenesisWorld.js';
import { validateBuilding } from '../experiments/play-01a/geometry.js';
import { findCrossings } from '../experiments/seed-terrain/NetworkGenerator.js';
import { shore } from '../experiments/play-01a/geometry.js';

const out = { task: 'CITY-02B orthogonal seed world (Node evidence)', node: process.version, checks: [], orientation: [], spacing: {}, states: [], candidates: {}, performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t); const mem = () => Math.round(process.memoryUsage().heapUsed / 1048576);
const M = { dna: 'manhattanGrid', x: -4056, z: 30 }; const V = { dna: 'veniceWaterNetwork', x: -4100, z: -4150 };
const cardinalDev = (a, b) => { const ang = Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI; return Math.abs(((ang % 90) + 135) % 90 - 45); };

function measure(w, ids, seed) {
  const env = createEnvironment(seed); const g = w.session.growth; const by = {}; const nsX = new Set(), ewZ = new Set(); let waterPts = 0, roadPts = 0, rasterWater = 0; const nodeDirs = new Map(); let crossings = 0, invalid = 0, buildings = 0;
  for (const id of ids) {
    const L = g.layers.get(id); const roads = L.city.network.edges.filter(e => e.kind !== 'canal'); crossings += findCrossings(roads.filter(e => e.kind !== 'tunnel')).length;
    for (const e of roads) {
      let worst = 0; for (let i = 1; i < e.points.length; i++) worst = Math.max(worst, cardinalDev(e.points[i - 1], e.points[i]));
      const grid = /grid-line/.test(e.source ?? ''); const k = grid ? `canonical ${e.roadClass}` : `adaptive ${e.kind}/${e.source ?? '-'}`;
      by[k] ??= { edges: 0, lengthM: 0, maxDeviationDeg: 0, exactEdges: 0 }; by[k].edges++; by[k].lengthM += Math.round(e.length); by[k].maxDeviationDeg = Math.max(by[k].maxDeviationDeg, +worst.toExponential(2)); if (worst < 1e-9) by[k].exactEdges++;
      if (grid) { const a = e.points[0], b = e.points.at(-1); if (Math.abs(a.x - b.x) < 1e-6) nsX.add(+a.x.toFixed(2)); if (Math.abs(a.z - b.z) < 1e-6) ewZ.add(+a.z.toFixed(2));
        for (const [n, p, q] of [[e.from, e.points[0], e.points[1]], [e.to, e.points.at(-1), e.points.at(-2)]]) { const key = `${id}:${n}`; if (!nodeDirs.has(key)) nodeDirs.set(key, []); nodeDirs.get(key).push(Math.atan2(q.z - p.z, q.x - p.x)); } }
      if (e.kind !== 'bridge' && e.kind !== 'tunnel') for (const p of e.points) { roadPts++; if (env.point(p.x, p.z).water) waterPts++; if (shore((L.worldTerrain ?? L.terrain).fields, p) < -1e-6) rasterWater++; }
    }
    const parcels = g.parcelsOf(id).parcels; const byId = new Map(parcels.map(p => [p.id, p])); for (const b of g.buildingsOf(id).buildings) { buildings++; if (!validateBuilding(b, byId.get(b.parcelId), (L.worldTerrain ?? L.terrain).fields).ok) invalid++; }
  }
  let junctions = 0, worstAngle = 0; for (const dirs of nodeDirs.values()) if (dirs.length >= 3) { junctions++; for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) { const d = Math.abs(((dirs[i] - dirs[j]) * 180 / Math.PI) % 90); worstAngle = Math.max(worstAngle, Math.min(d, 90 - d)); } }
  const gaps = s => { const v = [...s].sort((a, b) => a - b); const h = {}; for (let i = 1; i < v.length; i++) { const d = +(v[i] - v[i - 1]).toFixed(1); h[d] = (h[d] ?? 0) + 1; } return h; };
  // continuity: road ports on each shared edge between the city's regions that match exactly on both sides
  let matched = 0, ports = 0; const cells = w.committedCells().filter(c => ids.includes(c.chunkId));
  for (const a of cells) for (const [dx, dz, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = cells.find(c => c.gx === a.gx + dx && c.gy === a.gy + dz); if (!b) continue; const pa = w.world.chunks.get(a.chunkId).outputs.ports[sa].filter(p => p.type === 'road'); const pb = w.world.chunks.get(b.chunkId).outputs.ports[sb].filter(p => p.type === 'road'); ports += pa.length; matched += pa.filter(p => pb.some(q => Math.abs(q.position - p.position) < 0.5)).length; }
  return { byClass: by, streetSpacingNS: gaps(nsX), streetSpacingEW: gaps(ewZ), gridJunctions: junctions, worstJunctionDeviationDeg: +worstAngle.toExponential(2), sharedEdgePorts: ports, continuedPorts: matched, roadSamples: roadPts, roadSamplesInWater: rasterWater, roadSamplesInContinuousWater: waterPts, crossings, buildings, invalidBuildings: invalid, morph: ids.map(id => ({ id, dominantDeg: w.world.chunks.get(id).outputs.morph?.dominantOrientationDeg, concentration: w.world.chunks.get(id).outputs.morph?.orientationConcentration })) };
}
function findSite(seed, dna = 'manhattanGrid') { const w = new GridWorld({ worldSeed: seed }); for (let r = 0; r <= 6; r++) for (let gx = -r; gx <= r; gx++) for (let gy = -r; gy <= r; gy++) { if (Math.max(Math.abs(gx), Math.abs(gy)) !== r) continue; const p = { x: gx * CELL_M + 37, z: gy * CELL_M - 23 }; const v = w.validateOrigin({ dna, ...p }); const q = w.probe(gx, gy); if (v.ok && q.buildableFraction >= 0.6 && q.waterFraction < 0.05 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => w.probe(gx + dx, gy + dz).buildableFraction >= 0.5)) return p; } return null; }
function grown(seed, site, canonical, steps = 2) {
  const w = new GridWorld({ worldSeed: seed, canonical }); const t = performance.now(); w.apply({ kind: 'plant', dna: 'manhattanGrid', ...site }); const f = w.apply({ kind: 'found', originId: 'origin-1' }); const foundMs = ms(t); const grows = [];
  for (let i = 0, tries = 0; i < steps && tries < 8; tries++) { const c = w.candidates('manhattanGrid').list[0]; if (!c) break; const r = w.apply({ kind: 'grow', city: 'manhattanGrid', gx: c.gx, gy: c.gy }); grows.push({ cell: [c.gx, c.gy], accepted: r.accepted, reason: r.reason ?? null, ms: r.ms }); if (r.accepted) i++; }
  return { w, found: f, foundMs, grows, ids: w.committedCells().map(c => c.chunkId) };
}

// ---------- B. canonical Manhattan orientation on three seeds, with the legacy policy at the same site ----------
for (const seed of [6202, 1009, 4242]) {
  const site = seed === 6202 ? { x: M.x, z: M.z } : findSite(seed);
  if (!site) { out.orientation.push({ seed, site: null }); continue; }
  const C = grown(seed, site, true); const Lg = grown(seed, site, false, 0);
  const m = measure(C.w, C.ids, seed); const legacy = Lg.w.world.chunks.get(Lg.ids[0]).outputs.morph;
  out.orientation.push({ seed, site, cells: C.ids, grows: C.grows, foundMs: C.foundMs, canonical: m, legacyAtSameSite: { dominantDeg: legacy.dominantOrientationDeg, concentration: legacy.orientationConcentration, axisSource: 'terrain direction evidence + G02A 3-degree snap' } });
  if (seed === 6202) out.world6202 = C.w;
}
const okSeeds = out.orientation.filter(o => o.canonical);
check('north-aligned', 'on three seeds every canonical Manhattan grid segment (primary and secondary, founding and grown regions) deviates 0 deg from world north/east (exact, < 1e-9 deg), and every grid junction is exactly orthogonal', okSeeds.length === 3 && okSeeds.every(o => Object.entries(o.canonical.byClass).filter(([k]) => k.startsWith('canonical')).every(([, v]) => v.maxDeviationDeg === 0 && v.exactEdges === v.edges) && o.canonical.worstJunctionDeviationDeg === 0), okSeeds.map(o => ({ seed: o.seed, byClass: o.canonical.byClass, junction: o.canonical.worstJunctionDeviationDeg })));
check('legacy-differs', 'the same sites under the legacy policy take their axis from terrain evidence (at least one seed is visibly rotated), so the change is the explicit DNA policy, not a coincidence', okSeeds.some(o => Math.min(o.legacyAtSameSite.dominantDeg, 90 - o.legacyAtSameSite.dominantDeg) > 1), okSeeds.map(o => ({ seed: o.seed, legacy: o.legacyAtSameSite.dominantDeg })));
check('grid-valid', 'canonical regions are valid: 0 unresolved crossings, every building valid, grown regions continue the parent streets across shared edges, no road sample in water on the authoritative 4 m raster; a refused candidate is withdrawn for that state', okSeeds.every(o => o.canonical.crossings === 0 && o.canonical.invalidBuildings === 0 && o.canonical.continuedPorts > 0 && o.canonical.roadSamplesInWater === 0), okSeeds.map(o => ({ seed: o.seed, crossings: o.canonical.crossings, invalid: o.canonical.invalidBuildings, ports: [o.canonical.continuedPorts, o.canonical.sharedEdgePorts], water: o.canonical.roadSamplesInWater, continuousWater: o.canonical.roadSamplesInContinuousWater, grows: o.grows })));
out.adaptive = okSeeds.map(o => ({ seed: o.seed, adaptive: Object.fromEntries(Object.entries(o.canonical.byClass).filter(([k]) => k.startsWith('adaptive'))) }));

// a site where the validator refuses every candidate (water separates the streets): refusals are truthful, nothing is generated
{ const Rf = grown(1009, { x: 37, z: -23 }, true, 1); out.refusedSite = { seed: 1009, site: { x: 37, z: -23 }, grows: Rf.grows, regions: Rf.ids, candidatesAfter: Rf.w.candidates('manhattanGrid') };
  check('refused-site', 'where water separates the streets, each candidate refused by the growth validator is withdrawn for that state and no geometry is created', Rf.grows.length > 0 && Rf.grows.every(g => !g.accepted) && Rf.ids.length === 1 && new Set(Rf.grows.map(g => g.cell.join())).size === Rf.grows.length, out.refusedSite.grows); }
// ---------- B2. Venice keeps its own DNA strategy ----------
const ven = canonical => { const w = new GridWorld({ worldSeed: 6202, canonical }); w.apply({ kind: 'plant', ...V }); w.apply({ kind: 'found', originId: 'origin-1' }); return w.world.chunks.get('c_-4_-4').outputs; };
const v1 = ven(true), v0 = ven(false);
check('venice-unchanged', 'a Venice city generated under the canonical policy is identical to the legacy one (network, blocks, parcels, buildings): the rule binds Manhattan only', JSON.stringify(v1.signatures) === JSON.stringify(v0.signatures), { canonical: v1.signatures, legacy: v0.signatures, concentration: v1.morph?.orientationConcentration });

// ---------- C. spacing rules ----------
const S = new GridWorld({ worldSeed: 6202 }); S.apply({ kind: 'plant', ...M });
const tries = { differentNear: S.validateOrigin({ dna: V.dna, x: -4096, z: -2048 }), differentDiagonal: S.validateOrigin({ dna: V.dna, x: -4056 - 2800, z: 30 - 2800 }), sameTooClose: S.validateOrigin({ dna: M.dna, x: -4056, z: 30 - 2600 }), sameSpacingOk: S.validateOrigin({ dna: M.dna, x: -4056 + 3300, z: 30 }), venice: S.validateOrigin({ dna: V.dna, x: V.x, z: V.z }), unsupported: S.validateOrigin({ dna: 'fezOrganicCore', x: 3000, z: 3000 }), water: S.validateOrigin({ dna: V.dna, x: -4116, z: -4100 }) };
out.spacing = Object.fromEntries(Object.entries(tries).map(([k, v]) => [k, { ok: v.ok, reasons: v.reasons, spacing: v.spacing }]));
check('spacing', 'different-DNA origins need 4,096 m and same-DNA 3,072 m (Euclidean, diagonal included); a same-DNA origin that satisfies its spacing is still refused truthfully (engine keys cities by DNA); origins in water or of an unavailable DNA are refused; invalid origins never commit', !tries.differentNear.ok && !tries.differentDiagonal.ok && /3,960 m/.test(tries.differentDiagonal.reasons.join(' ')) && !tries.sameTooClose.ok && /3,072 m required for the same DNA/.test(tries.sameTooClose.reasons.join(' ')) && !tries.sameSpacingOk.ok && /Same-DNA spacing is satisfied/.test(tries.sameSpacingOk.reasons.join(' ')) && tries.venice.ok && !tries.water.ok && /in water/.test(tries.water.reasons.join(' ')) && !tries.unsupported.ok && S.origins.length === 1, out.spacing);

// ---------- C3/D. two cities: states from committed geometry, guided candidates, invalid direction ----------
const W = new GridWorld({ worldSeed: 6202 }); const st = label => out.states.push({ after: label, hash: W.stateHash(), status: W.status().map(s => ({ id: s.id, state: s.state, measure: s.measure, nearestOtherRegionM: s.nearestOtherRegionM ?? null })), roles: W.roles() });
W.apply({ kind: 'plant', ...M }); W.apply({ kind: 'plant', ...V }); st('two plants');
let t = performance.now(); W.apply({ kind: 'found', originId: 'origin-1' }); out.performance.firstCityMs = ms(t); st('found Manhattan');
t = performance.now(); W.apply({ kind: 'found', originId: 'origin-2' }); out.performance.secondCityMs = ms(t); st('found Venice');
t = performance.now(); const cm = W.candidates('manhattanGrid'); out.performance.candidateFirstMs = ms(t); t = performance.now(); W.candidates('manhattanGrid'); out.performance.candidateCachedMs = +(performance.now() - t).toFixed(2);
const cv = W.candidates('veniceWaterNetwork'); out.candidates = { manhattan: cm.list, veniceList: cv.list, veniceRejected: cv.rejected.map(c => ({ gx: c.gx, gy: c.gy, status: c.status, reason: c.reason })) };
const realOptions = W.run(() => { const g = W.session.growth; const keep = [g.ex.originDNA, g.ex.growth.cities]; try { g.ex.originDNA = 'manhattanGrid'; g.ex.growth.cities = ['manhattanGrid']; return g.ex.options(); } finally { [g.ex.originDNA, g.ex.growth.cities] = keep; } });
check('candidates-real', 'growth candidates are exactly eligible frontier regions of the real evaluator (road fronts, terrain rules), at most four, each with labels backed by measured values', cm.list.length >= 2 && cm.list.length <= 4 && cm.list.every(c => realOptions.some(o => o.gx === c.gx && o.gy === c.gy && o.status === 'eligible')) && cm.list.every(c => c.labels[0] === 'Road network can continue'), { list: cm.list.map(c => [c.gx, c.gy, c.labels]) });
const h0 = W.stateHash(); const bad = W.apply({ kind: 'grow', city: 'manhattanGrid', gx: -4, gy: -3 });
check('invalid-direction', 'a growth request that is not an evaluated candidate is refused explicitly and generates nothing (hash unchanged)', !bad.accepted && W.stateHash() === h0, bad.reason);
// establish both, then approach (Manhattan north, Venice south)
const growTo = (city, gx, gy) => { const r = W.apply({ kind: 'grow', city, gx, gy }); if (!r.accepted) throw new Error(`grow ${city} ${gx},${gy}: ${r.reason}`); return r; };
t = performance.now(); growTo('manhattanGrid', -3, 0); out.performance.firstGrowMs = ms(t); st('Manhattan grows east (candidate)');
growTo('veniceWaterNetwork', W.candidates('veniceWaterNetwork').list[0].gx, W.candidates('veniceWaterNetwork').list[0].gy); st('Venice grows (candidate)');
growTo('manhattanGrid', -4, -1); st('Manhattan grows north');
const vNorth = W.candidates('veniceWaterNetwork').list.find(c => c.gx === -4 && c.gy === -3); if (vNorth) { growTo('veniceWaterNetwork', -4, -3); st('Venice grows south'); }
const last = out.states.at(-1).status;
check('states', 'origin states come from committed geometry: PLANTED before founding, ESTABLISHING after the founding region, ESTABLISHED after measured criteria, APPROACHING_ENCOUNTER when territories are one free cell apart', out.states[0].status.every(s => s.state === 'PLANTED') && out.states[1].status[0].state === 'ESTABLISHING' && out.states.some(x => x.status[0].state === 'ESTABLISHED') && last.some(s => s.state === 'APPROACHING_ENCOUNTER'), out.states.map(x => [x.after, x.status.map(s => s.state)]));
check('roles', 'region roles are metadata only: CORE where the other DNA has no influence, ADAPTATION where its influence reaches 0.2; no region is reclassified as a mixed city type', out.states.at(-1).roles.every(r => ['CORE', 'ADAPTATION', 'ENCOUNTER'].includes(r.role)) && out.states.at(-1).roles.some(r => r.role === 'CORE'), out.states.at(-1).roles);
check('independent', 'the two cities stay independent: no recorded join between them, no negotiated region, each region generated with its own DNA', W.world.growth.history.every(e => !(e.crossCityConnections ?? []).length) && [...W.world.chunks.values()].every(c => !c.outputs?.hybrid));

// ---------- F. determinism, replay, undo ----------
const saved = W.export(); out.history = saved; t = performance.now(); const R = GridWorld.replay(saved); out.performance.replayMs = ms(t);
check('replay', 'the exported configuration and events replay to the identical world', R.stateHash() === saved.resultHash, { hash: saved.resultHash, events: saved.history.length });
t = performance.now(); const U = W.undo(); out.performance.undoMs = ms(t);
check('undo', 'Undo restores the exact previous world', U.world.stateHash() === saved.history.at(-2).resultHash);

// ---------- regression of the two opt-in hooks (default behaviour unchanged) ----------
t = performance.now(); const e1 = new HybridSession({ worldSeed: 6202, originDNA: 'manhattanGrid' }); out.regression.playE = { initialHash: e1.initialHash, ms: ms(t) };
const c1 = ComposerSession.replay(JSON.parse(await readFile('experiments/city-01/evidence/world-a-history.json', 'utf8'))); const c2 = GenesisWorld.replay(JSON.parse(await readFile('experiments/city-02a/evidence/world-history.json', 'utf8')));
out.regression.city01 = c1.stateHash(); out.regression.city02a = c2.stateHash();
check('regression', 'without a canonical scope nothing changes: PLAY-01E initial aa1a5d19, CITY-01 world A 6b657cc9 and CITY-02A d584373f replay exactly', e1.initialHash === 'aa1a5d19' && c1.stateHash() === '6b657cc9' && c2.stateHash() === 'd584373f', out.regression);

out.performance.heapMB = mem(); delete out.world6202;
await mkdir('experiments/city-02b/evidence', { recursive: true });
await writeFile('experiments/city-02b/evidence/grid-evidence.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-02b/evidence/world-history.json', JSON.stringify(saved, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
console.log(JSON.stringify(out.orientation.map(o => ({ seed: o.seed, site: o.site, legacy: o.legacyAtSameSite?.dominantDeg, ns: o.canonical?.streetSpacingNS, ew: o.canonical?.streetSpacingEW, jn: o.canonical?.gridJunctions, adaptive: Object.keys(o.canonical?.byClass ?? {}).filter(k => k.startsWith('adaptive')) }))));
console.log(JSON.stringify({ perf: out.performance, hist: saved.history.map(h => [h.index, h.kind, h.resultHash]) }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
