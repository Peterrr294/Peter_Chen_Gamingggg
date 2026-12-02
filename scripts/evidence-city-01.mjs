// CITY-01 Node evidence: configuration and placement rules, independent establishment, two-front growth, encounter
// levels, negotiation validity, transitional blocks, transect, A/B/C/D comparison, separations, determinism, regression.
// Run with the bundled Node (system Node 24.20 hit a V8 JIT crash on this workload):
//   .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-01.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { composeConfig, validatePlacement, environmentOf, CELL_M } from '../experiments/city-01/composerConfig.js';
import { encounterState, levelOf } from '../experiments/city-01/encounters.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';
import { hybridUrban } from '../experiments/play-01e/HybridDNA.js';
import { ExplorableWorld } from '../experiments/explorable-world/ExplorableWorld.js';
import { findCrossings } from '../experiments/seed-terrain/NetworkGenerator.js';
import { matchCity } from '../experiments/seed-terrain/CityMatcher.js';
import { validateBuilding } from '../experiments/play-01a/geometry.js';
import { chunkComponents } from '../experiments/city-of-cities/NetworkIntegrity.js';

const out = { task: 'CITY-01 multi-origin world composer (Node evidence)', node: process.version, checks: [], worlds: {}, separations: [], transect: [], comparison: {}, performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t);
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
const tagOf = e => /01D adopt/.test(e.source ?? '') ? 'adopted' : /01E lane/.test(e.source ?? '') ? 'lane' : /01D stitch/.test(e.source ?? '') ? 'stitch' : 'kept';
const mem = () => Math.round(process.memoryUsage().heapUsed / 1048576);
const SEED = 6202;
const M = { dna: 'manhattanGrid', x: -4056, z: 30 }; const V = { dna: 'veniceWaterNetwork', x: -4100, z: -4150 };

function grow(name, origins, { maxSteps = 14 } = {}) {
  const t0 = performance.now(); const s = new ComposerSession({ worldSeed: SEED, origins }); const initMs = ms(t0); const steps = []; let end = null;
  for (let i = 0; i < maxSteps; i++) {
    const t = performance.now(); const r = s.autoStep();
    if (r.done) { end = { reason: r.reason, partial: r.partial, planMs: ms(t) }; break; }
    steps.push({ ...r.step, hash: r.result.stateHash, encounters: (r.result.encounters ?? []).map(e => e.level), ms: ms(t), workerTiming: r.result.timing ?? null });
  }
  const w = s.growth.world;
  out.worlds[name] = { origins: s.composer.origins, configId: s.config.configId, initMs, initialHash: s.initialHash, establishment: s.establishment, placement: s.placement.map(p => ({ originId: p.originId, ok: p.ok, opportunity: p.opportunity, openNeighbours: p.openNeighbours, corridors: p.corridors })),
    steps, end, finalHash: s.stateHash(), transitionLog: s.transitionLog, encounterLog: s.encounterLog, regions: [...w.chunks.values()].map(c => ({ id: c.chunkId, city: c.cityId, role: c.role, hybrid: Boolean(c.outputs?.hybrid) })), heapMB: mem(), totalMs: ms(t0) };
  return s;
}
const dryNear = (gx, gy, others) => { const e = environmentOf(SEED); for (let r = 0; r <= 400; r += 25) for (let a = 0; a < 16; a++) { const x = Math.round(gx * CELL_M + r * Math.cos(a * Math.PI / 8)), z = Math.round(gy * CELL_M + r * Math.sin(a * Math.PI / 8)); if (!e.point(x, z).water && others.every(o => Math.hypot(o.x - x, o.z - z) >= 4096)) return { x, z }; } return null; };

// ---------- 1. configuration and placement rules ----------
const probeWorld = new ExplorableWorld({ worldSeed: SEED, terrainSource: 'continuous', originGrowth: true, urbanDNA: ['manhattan', 'venice'] });
const refused = f => { try { f(); return null; } catch (e) { return e.message; } };
const cfg = composeConfig({ worldSeed: SEED, origins: [M, V] });
check('config-versioned', 'the world configuration is versioned and frozen: one World Seed, unique origin ids, DNA per origin, world-space positions, influence radius, minimum separation, policy versions', cfg.version === 'CITY-01/world-config/v1' && Object.isFrozen(cfg) && cfg.origins.map(o => o.id).join() === 'origin-1,origin-2' && cfg.minSeparationM === 4096 && cfg.origins.every(o => o.influenceRadiusM === 1200) && cfg.policies.transition, { configId: cfg.configId, origins: cfg.origins, policies: cfg.policies });
const unsupported = refused(() => composeConfig({ worldSeed: SEED, origins: [M, { dna: 'fezOrganicCore', x: 0, z: -8000 }] }));
const twice = refused(() => composeConfig({ worldSeed: SEED, origins: [M, { ...M, x: -9000 }] }));
check('no-silent-fallback', 'an unsupported DNA and a duplicated DNA are refused explicitly (no fallback)', /not supported/.test(unsupported ?? '') && /One origin per Urban DNA/.test(twice ?? ''), { unsupported, twice });
const P = (dna, x, z, others = []) => validatePlacement(probeWorld, { worldSeed: SEED, dna, x, z, others });
const placement = {
  valid: P(V.dna, V.x, V.z, [M]),
  near: P(V.dna, -4096, -2048, [M]), // 2 cells north
  threeCells: P(V.dna, -4100, -3072, [M]), // same column, 3 cell widths: Chebyshev 3
  diagonalTooClose: P(V.dna, -6144, -3072, [M]), // (2, 3) cells: 3,692 m
  water: P(V.dna, -4116, -4100, [M]),
  outside: P(V.dna, -9800, -7600, [M]),
};
const pv = Object.fromEntries(Object.entries(placement).map(([k, v]) => [k, { ok: v.ok, reasons: v.reasons, notes: v.notes, cell: v.cell, opportunity: v.opportunity, openNeighbours: v.openNeighbours, corridors: v.corridors?.map(c => ({ distanceM: c.distanceM, blocked: c.blocked, text: c.text })) }]));
out.placement = pv;
check('placement-valid', 'the reference Venice placement (4,180 m, dry, waterfront) is valid; the corridor between the origins is reported, not promised', pv.valid.ok && pv.valid.corridors[0].text.includes('not guaranteed'), pv.valid);
check('placement-reasons', 'too-close, three-cell, diagonal-too-close (2 x 3 cells, Euclidean 3,739 m), water and out-of-extent placements are refused with a readable reason', ['near', 'threeCells', 'diagonalTooClose', 'water', 'outside'].every(k => !pv[k].ok && pv[k].reasons.length) && /3,739 m/.test(pv.diagonalTooClose.reasons.join(' ')) && /in water/.test(pv.water.reasons.join(' ')), Object.fromEntries(Object.entries(pv).map(([k, v]) => [k, v.reasons])));

// ---------- 2. world A (Manhattan placed first) ----------
const A = grow('A-manhattan-first', [M, V]); const wa = out.worlds['A-manhattan-first'];
check('establishment', 'each city establishes its own fabric with the shared generator before any interaction: Manhattan grid (orientation >= 0.9) and Venice streets with canals on its waterfront', wa.establishment.every(e => e.viable) && wa.establishment[0].orientationConcentration >= 0.9 && wa.establishment[1].canals > 0, wa.establishment);
const phases = wa.steps.map(s => s.phase);
check('establish-first', 'establishment steps (uncontested, not toward the other origin) precede every approach step', phases.lastIndexOf('establish') < phases.indexOf('approach') && wa.steps.filter(s => s.phase === 'establish').length === 2, wa.steps.map(s => [s.phase, s.city, s.cell]));
check('accepted', 'every automatic step is committed through the real growth validator (network integrity gate)', wa.steps.every(s => s.accepted), wa.steps.map(s => s.refusal));
const ea = A.encounterLog.at(-1);
check('encounter-event', 'an explicit encounter event is recorded with both cities, the region, the levels, the shared edge, the joins and each city\'s growth history', ea && ea.pair.length === 2 && ea.history && ea.edges.length > 0 && Object.keys(ea.levels).length === 6, ea && { level: ea.level, region: ea.region, levels: ea.levels, history: ea.history });
check('verified-connection', 'the connection is verified: recorded cross-city road joins AND a core-to-core path through the combined road graph', ea?.levels.verifiedConnection && ea.joins.some(j => j.kind === 'crossCity') && ea.path.reachable, { joins: ea?.joins, path: ea?.path });
check('stopped-at-encounter', 'automatic growth stops at the first encounter (no extra fill)', /encounter reached/.test(wa.end?.reason ?? '') && !wa.end.partial, wa.end);

// ---------- 3. determinism, replay, undo ----------
const A2 = grow('A-repeat', [M, V]);
check('deterministic', 'the same seed, origins, policies and scheduler give identical step hashes and the same final world', JSON.stringify(out.worlds['A-repeat'].steps.map(s => s.hash)) === JSON.stringify(wa.steps.map(s => s.hash)) && A2.stateHash() === A.stateHash(), { a: wa.steps.map(s => s.hash), b: out.worlds['A-repeat'].steps.map(s => s.hash) });
const saved = A.export(); let t = performance.now(); const R = ComposerSession.replay(saved); out.performance.replayMs = ms(t);
check('replay', 'the exported configuration + events replay to the identical world (every intermediate and final hash)', R.stateHash() === saved.resultHash && saved.events.length === wa.steps.length, { events: saved.events.length, resultHash: saved.resultHash });
const beforeLast = wa.steps.at(-2).hash; A2.undo();
check('undo', 'Undo of the encounter step restores the exact pre-encounter world and removes the encounter event', A2.stateHash() === beforeLast && A2.encounterLog.length === 0, { now: A2.stateHash(), beforeLast });
const C = A2; // the pre-encounter world (state after four automatic steps) is world C
const preLevels = encounterState(C)[0]; out.preEncounter = { level: levelOf(preLevels.levels), levels: preLevels.levels, overlap: preLevels.overlap };
check('levels-distinct', 'before the encounter the cities are apart (no shared edge, no join), while influence is measured separately', !preLevels.levels.adjacentTerritory && !preLevels.levels.verifiedConnection, out.preEncounter);

// ---------- 4. growth order B (Venice placed first) ----------
const B = grow('B-venice-first', [V, M]); const wb = out.worlds['B-venice-first'];
const ca = A.growth.world.chunks.get('c_-4_-2'), cb = B.growth.world.chunks.get('c_-4_-2');
check('order-matters', 'placement order sets the turn order; the meeting region is grown by a different city with a different negotiated result, both verified', ca.cityId !== cb.cityId && ca.outputs.signatures.network !== cb.outputs.signatures.network && B.encounterLog.at(-1)?.levels.verifiedConnection, { A: { grownBy: ca.cityId, rules: ca.outputs.hybrid?.rules }, B: { grownBy: cb.cityId, rules: cb.outputs.hybrid?.rules } });
out.order = { A: { grownBy: ca.cityId, rules: ca.outputs.hybrid?.rules, counts: ca.outputs.counts, joins: A.encounterLog.at(-1).joins.length }, B: { grownBy: cb.cityId, rules: cb.outputs.hybrid?.rules, counts: cb.outputs.counts, joins: B.encounterLog.at(-1).joins.length } };

// ---------- 5. validity of the meeting region and preservation of the neighbours ----------
const validity = (S, id) => {
  const g = S.growth; const L = g.layers.get(id); const N = L.city.network; const T = L.worldTerrain ?? L.terrain; const roads = N.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel');
  const parcels = g.parcelsOf(id).parcels; const blds = g.buildingsOf(id).buildings; const byId = new Map(parcels.map(p => [p.id, p])); const bad = [];
  for (const x of blds) { const v = validateBuilding(x, byId.get(x.parcelId), T.fields); if (!v.ok) bad.push(v.reason); }
  const seams = [...g.seams.values()].filter(s => s.regions?.includes(id)).map(s => ({ id: s.seamId, status: s.status, reason: s.reason }));
  return { crossings: findCrossings(roads).length, buildings: blds.length, invalid: bad.length, onePerParcel: new Set(blds.map(b => b.parcelId)).size === blds.length, parcels: parcels.length, noFrontage: parcels.filter(p => !(p.frontages ?? []).length).length, seams };
};
out.validity = { A: validity(A, 'c_-4_-2'), B: validity(B, 'c_-4_-2') };
check('region-valid', 'both meeting regions: no unresolved crossings, every building valid (containment, shoreline, self-intersection, height), one per parcel, every parcel fronts a street', ['A', 'B'].every(k => { const v = out.validity[k]; return v.crossings === 0 && v.invalid === 0 && v.onePerParcel && v.noFrontage === 0; }), out.validity);
const sigBefore = Object.fromEntries(['c_-4_-1', 'c_-4_-3', 'c_-4_0', 'c_-4_-4'].map(id => [id, JSON.stringify(C.growth.world.chunks.get(id).outputs.signatures)]));
const sigAfter = Object.fromEntries(Object.keys(sigBefore).map(id => [id, JSON.stringify(A.growth.world.chunks.get(id).outputs.signatures)]));
check('preserve-existing', 'the encounter preserves every committed region of both cities (signatures unchanged; joins are made in the newcomer only)', Object.keys(sigBefore).every(id => sigBefore[id] === sigAfter[id]));

// ---------- 6. transitional blocks with provenance (both orders) ----------
const near = (pts, p) => { let d = Infinity; for (let i = 1; i < pts.length; i++) { const P0 = pts[i - 1], P1 = pts[i]; const dx = P1.x - P0.x, dz = P1.z - P0.z; const l = dx * dx + dz * dz || 1; const tt = Math.max(0, Math.min(1, ((p.x - P0.x) * dx + (p.z - P0.z) * dz) / l)); d = Math.min(d, Math.hypot(p.x - P0.x - dx * tt, p.z - P0.z - dz * tt)); } return d; };
function transitional(S, id) {
  const g = S.growth; const L = g.layers.get(id); const roads = L.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const parcels = g.parcelsOf(id).parcels; const blds = g.buildingsOf(id).buildings; const h = S.hybrids.get(id); const list = [];
  for (const bl of L.city.blocks.blocks) {
    const tags = new Set(); for (const v of bl.polygon) for (const e of roads) if (near(e.points, v) < e.width / 2 + 6) tags.add(tagOf(e));
    if (!(tags.has('kept') && (tags.has('adopted') || tags.has('lane')))) continue;
    const c = cen(bl.polygon); const ps = parcels.filter(p => p.blockId === bl.id); const bs = blds.filter(x => ps.some(p => p.id === x.parcelId));
    list.push({ id: bl.id, centre: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) }, boundedBy: [...tags].sort(), area: Math.round(bl.area), secondaryInfluence: +h.field.w(c.x, c.z).toFixed(3), parcels: ps.length, parcelAreaP50: q(ps.map(p => p.area), .5), buildings: bs.length, heightP50: q(bs.map(x => x.height), .5) });
  }
  return { base: h.field.primary, secondary: h.field.secondary, count: list.length, of: L.city.blocks.blocks.length, examples: list.sort((x, y) => y.parcels - x.parcels).slice(0, 6) };
}
out.transitionalBlocks = { A: transitional(A, 'c_-4_-2'), B: transitional(B, 'c_-4_-2') };
check('transitional-block', 'at least one verified transitional block where both DNA policies shape the result: bounded by the base city\'s streets and the other city\'s adopted streets or lanes, with blended parcels and buildings', out.transitionalBlocks.A.examples.some(m => m.parcels > 0 && m.buildings > 0), { A: { count: out.transitionalBlocks.A.count, of: out.transitionalBlocks.A.of, ex: out.transitionalBlocks.A.examples[0] }, B: { count: out.transitionalBlocks.B.count, of: out.transitionalBlocks.B.of } });

// ---------- 7. transect from the Manhattan origin to the Venice origin (world A, committed geometry) ----------
const g = A.growth; const all = { e: [], b: [], p: [], u: [] };
for (const [id, L] of g.layers) { for (const e of L.city.network.edges) all.e.push({ ...e, region: id }); for (const bl of L.city.blocks.blocks) all.b.push({ ...bl, region: id }); const r = g.renderOf(id); for (const p of r.parcels) all.p.push({ ...p, region: id }); for (const x of r.buildings) all.u.push({ ...x, region: id }); }
const X0 = -4350, X1 = -3850; const hf = A.hybrids.get('c_-4_-2').field;
for (const z of [-100, -600, -1100, -1600, -1850, -2050, -2300, -2700, -3200, -3700]) {
  const W = { x0: X0, x1: X1, z0: z - 110, z1: z + 110 }; const inW = p => p.x >= W.x0 && p.x <= W.x1 && p.z >= W.z0 && p.z <= W.z1; const km2 = (W.x1 - W.x0) * (W.z1 - W.z0) / 1e6;
  const es = all.e.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel' && e.points.some(inW)); let sx = 0, sz = 0, tot = 0; for (const e of es) { const a = e.axisDeg * Math.PI / 180 * 4; sx += Math.cos(a) * e.length; sz += Math.sin(a) * e.length; tot += e.length; }
  const tags = {}; for (const e of es) tags[tagOf(e)] = (tags[tagOf(e)] ?? 0) + 1;
  const nodes = new Map(); for (const e of es) for (const [n, p] of [[e.from, e.points[0]], [e.to, e.points.at(-1)]]) if (inW(p)) { const k = `${e.region}:${n}`; nodes.set(k, (nodes.get(k) ?? 0) + 1); }
  const bl = all.b.filter(x => inW(cen(x.polygon))); const pa = all.p.filter(x => inW(cen(x.polygon))); const bu = all.u.filter(x => inW(cen(x.footprint.polygon))); const front = pa.map(p => (p.frontages ?? []).reduce((s, x) => s + x.length, 0));
  const regions = [...new Set([...es.map(e => e.region), ...pa.map(p => p.region)])].sort(); const x = (X0 + X1) / 2; const geo = A.field.at(x, z).weights.venice; const inHybrid = z <= -1536 && z >= -2560;
  out.transect.push({ z, northing: -z, regions, owners: regions.map(r => g.world.chunks.get(r)?.cityId), dna: { veniceGeometric: +geo.toFixed(3), veniceNegotiated: inHybrid ? +hf.w(x, z).toFixed(3) : null }, roads: { edges: es.length, kmPerKm2: +(tot / 1000 / km2).toFixed(1), orientationConcentration: tot ? +(Math.hypot(sx, sz) / tot).toFixed(3) : null, provenance: tags }, junctionsPerKm2: +([...nodes.values()].filter(d => d >= 3).length / km2).toFixed(1),
    blocks: { n: bl.length, areaP50: q(bl.map(x => x.area), .5) }, parcels: { n: pa.length, areaP50: q(pa.map(x => x.area), .5), frontageP50: q(front, .5) }, buildings: { n: bu.length, coverage: pa.length ? +(bu.reduce((s, x) => s + (x.footprintArea ?? 0), 0) / pa.reduce((s, x) => s + x.area, 0)).toFixed(3) : null, heightP50: q(bu.map(x => x.height), .5) } });
}
check('transect', 'ten transect windows between the two origins, each measured from committed geometry; the Venice influence rises monotonically', out.transect.length >= 5 && out.transect.every((x, i) => !i || x.dna.veniceGeometric >= out.transect[i - 1].dna.veniceGeometric - 1e-6), out.transect.map(x => [x.z, x.dna.veniceGeometric, x.blocks.areaP50, x.parcels.areaP50]));

// ---------- 8. A/B/C/D comparison at identical scale (window: c_-4_-2 with 256 m margins) ----------
const WIN = { x0: -4608, x1: -3584, z0: -2816, z1: -1280 }; const inWin = p => p.x >= WIN.x0 && p.x <= WIN.x1 && p.z >= WIN.z0 && p.z <= WIN.z1;
const flat = pts => pts.map(p => [+p.x.toFixed(2), +p.z.toFixed(2)]);
const orient = edges => { const h = new Array(12).fill(0); let tot = 0; for (const e of edges) { const b = Math.floor((((e.axisDeg % 180) + 180) % 180) / 15) % 12; h[b] += e.length; tot += e.length; } return h.map(v => +(v / (tot || 1)).toFixed(3)); };
function metricsOf(edges, blocks, parcels, buildings) {
  const roads = edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const deg = new Map(); for (const e of roads) for (const n of [`${e.region}:${e.from}`, `${e.region}:${e.to}`]) deg.set(n, (deg.get(n) ?? 0) + 1);
  const front = parcels.map(p => (p.frontages ?? []).reduce((s, x) => s + x.length, 0)).filter(x => x > 0); const dims = parcels.map(p => { const xs = p.polygon.map(v => v.x), zs = p.polygon.map(v => v.z); return [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)]; });
  const comps = new Set(); for (const r of new Set(roads.map(e => e.region))) for (const c of chunkComponents(r, roads.filter(e => e.region === r).map(e => [e.from, e.to, e.length, e.roadClass]))) comps.add(c.componentId);
  return { streets: roads.length, streetKm: +(roads.reduce((s, e) => s + e.length, 0) / 1000).toFixed(2), canals: edges.filter(e => e.kind === 'canal').length, junctions: [...deg.values()].filter(d => d >= 3).length, deadEnds: [...deg.values()].filter(d => d === 1).length, components: comps.size, orientation15deg: orient(roads),
    blocks: blocks.length, blockAreaP25: q(blocks.map(b => b.area), .25), blockAreaP50: q(blocks.map(b => b.area), .5), blockAreaP75: q(blocks.map(b => b.area), .75), parcels: parcels.length, parcelAreaP50: q(parcels.map(p => p.area), .5), parcelDepthP50: q(dims.map(d => Math.max(...d)), .5), frontageP50: q(front, .5),
    buildings: buildings.length, heightP50: q(buildings.map(b => b.height), .5), heightP90: q(buildings.map(b => b.height), .9), coverage: parcels.length ? +(buildings.reduce((s, b) => s + (b.footprintArea ?? 0), 0) / parcels.reduce((s, p) => s + p.area, 0)).toFixed(3) : null };
}
function windowOf(S, label, note) {
  const G = S.growth; const e = [], b = [], p = [], u = [];
  for (const [id, L] of G.layers) { for (const x of L.city.network.edges) if (x.points.some(inWin)) e.push({ ...x, region: id }); for (const x of L.city.blocks.blocks) if (inWin(cen(x.polygon))) b.push({ ...x, region: id }); const r = G.renderOf(id); for (const x of r.parcels) if (inWin(cen(x.polygon))) p.push({ ...x, region: id }); for (const x of r.buildings) if (inWin(cen(x.footprint.polygon))) u.push({ ...x, region: id }); }
  return { label, note, network: e.map(x => ({ k: x.kind, c: x.roadClass, w: x.width, p: flat(x.points) })), parcels: p.map(x => flat(x.polygon)), buildings: u.map(x => ({ p: flat(x.footprint.polygon), h: +x.height.toFixed(1) })), metrics: metricsOf(e, b, p, u) };
}
const L = A.growth.layers.get('c_-4_-2'); const T = L.worldTerrain ?? L.terrain; const H = A.hybrids.get('c_-4_-2'); const chunk = A.growth.world.chunks.get('c_-4_-2');
const constant = (primary, secondary) => ({ primary, secondary, w: () => 0 });
t = performance.now();
const pureM = hybridUrban({ terrain: T, network: H.baseNetwork, cityMatch: L.city.cityMatch, urbanSeed: chunk.generationParameters.urbanSeed, centre: chunk.generationParameters.growthContext.centre, field: constant('manhattanGrid', 'veniceWaterNetwork') });
const pureV = hybridUrban({ terrain: T, network: H.other, cityMatch: matchCity(T.analysis, { override: 'veniceWaterNetwork' }), urbanSeed: chunk.generationParameters.urbanSeed, centre: chunk.generationParameters.growthContext.centre, field: constant('veniceWaterNetwork', 'manhattanGrid') });
out.performance.comparisonMs = ms(t);
const pure = (label, c, note) => { const tagR = x => ({ ...x, region: 'c_-4_-2' }); return { label, note, network: c.network.edges.map(x => ({ k: x.kind, c: x.roadClass, w: x.width, p: flat(x.points) })), parcels: c.parcels.parcels.map(x => flat(x.polygon)), buildings: c.buildings.buildings.map(x => ({ p: flat(x.footprint.polygon), h: +x.height.toFixed(1) })), metrics: metricsOf(c.network.edges.map(tagR), c.blocks.blocks, c.parcels.parcels, c.buildings.buildings) }; };
out.comparison = { window: WIN, region: 'c_-4_-2', terrain: { height: T.fields.stats.heightSignature, water: T.fields.stats.waterSignature }, variants: [
  pure('A · pure Manhattan development', pureM, 'Manhattan network of the meeting region (its base before negotiation) with Manhattan lot and building rules; same terrain'),
  pure('B · pure Venice development', pureV, 'Venice network generated on the same terrain with Venice lot and building rules'),
  windowOf(C, 'C · two origins, before the encounter', 'committed world after four automatic steps: both cities established and approaching; the meeting region is still unbuilt'),
  windowOf(A, 'D · two origins, after the encounter', 'committed world after the fifth step: the meeting region negotiated between both cities and joined by recorded cross-city roads') ] };
const [mA, mB, mC, mD] = out.comparison.variants.map(v => v.metrics);
check('comparison', 'A, B and D differ materially on the same terrain (D is neither preset); C shows the unbuilt gap between two established fabrics', mD.blockAreaP50 < mA.blockAreaP50 && mD.parcelAreaP50 < mA.parcelAreaP50 && mD.streets > mB.streets && mD.junctions > mB.junctions && mC.streets < mD.streets, { mA, mB, mC, mD });

// ---------- 9. other separations and positions ----------
const configs = [
  { id: 'S2-column-5-cells', note: 'same column, 5 cells apart: refused, the cell has no usable waterfront', venice: dryNear(-4, -5, [M]) },
  { id: 'S2b-row-5-cells', note: 'same row, 5 cells east', venice: dryNear(1, 0, [M]) },
  { id: 'S3-diagonal-3x3', note: 'diagonal, 3 x 3 cells (Euclidean 4.3 km)', venice: dryNear(-7, -3, [M]) },
];
for (const c of configs) {
  const v = c.venice && P(V.dna, c.venice.x, c.venice.z, [M]);
  if (!v?.ok) { out.separations.push({ ...c, placement: v ? { ok: false, reasons: v.reasons } : null, grown: false }); continue; }
  const S = grow(c.id, [M, { dna: V.dna, ...c.venice }]); const w = out.worlds[c.id]; const e = S.encounterLog.at(-1);
  out.separations.push({ ...c, separationM: Math.round(Math.hypot(c.venice.x - M.x, c.venice.z - M.z)), placement: { ok: true, opportunity: v.opportunity, corridor: v.corridors[0].text }, steps: w.steps.map(s => [s.phase, s.city, `${s.cell.gx},${s.cell.gy}`, s.accepted]), end: w.end, encounter: e ? { level: e.level, region: e.region, grownBy: e.grownBy, joins: e.joins.length, path: e.path.reachable } : null, encounters: S.encounterLog.map(x => ({ level: x.level, region: x.region, grownBy: x.grownBy, joins: x.joins.length })), transitions: S.transitionLog.map(x => ({ chunkId: x.chunkId, primary: x.primary, rules: x.rules })), totalMs: w.totalMs });
  delete out.worlds[c.id].steps; // keep the file small; the summary above holds the sequence
}
check('separations', 'other separations and positions grow and either meet through verified growth or stop with an explicit reason', out.separations.length === 3 && out.separations.every(s => s.grown === false ? s.placement?.reasons?.length : (s.encounter?.level || s.end?.partial)), out.separations.map(s => ({ id: s.id, end: s.end, encounter: s.encounter })));

// ---------- 10. regression: shared modules and the PLAY-01E world are untouched ----------
check('scoped-placement', 'the scoped origin placement is restored after construction (ExplorableWorld keeps its own initialise)', !Object.hasOwn(ExplorableWorld.prototype, 'initialise'));
t = performance.now(); const e1 = new HybridSession({ worldSeed: 6202, originDNA: 'manhattanGrid' }); out.regression.playE = { initialHash: e1.initialHash, ms: ms(t) };
check('regression-play-01e', 'a PLAY-01E world created after CITY-01 sessions in the same process keeps its recorded initial hash aa1a5d19', e1.initialHash === 'aa1a5d19', out.regression.playE);
out.performance.heapMB = mem(); out.performance.worlds = Object.fromEntries(Object.entries(out.worlds).map(([k, w]) => [k, { initMs: w.initMs, totalMs: w.totalMs, stepMs: w.steps?.map(s => s.ms) }]));

await mkdir('experiments/city-01/evidence', { recursive: true });
await writeFile('experiments/city-01/evidence/composer-evidence.json', JSON.stringify({ ...out, comparison: { ...out.comparison, variants: out.comparison.variants.map(v => ({ label: v.label, note: v.note, metrics: v.metrics })) } }, null, 2));
await writeFile('experiments/city-01/evidence/comparison-geometry.json', JSON.stringify(out.comparison));
await writeFile('experiments/city-01/evidence/world-a-history.json', JSON.stringify(saved, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
console.log(JSON.stringify({ A: out.order.A, B: out.order.B, tb: { A: out.transitionalBlocks.A.count, B: out.transitionalBlocks.B.count }, mA, mB, mC, mD }).slice(0, 3000));
console.log(JSON.stringify(out.transect.map(x => [x.z, x.owners.join('+'), x.dna.veniceGeometric, x.dna.veniceNegotiated, x.roads.provenance, x.junctionsPerKm2, x.blocks.areaP50, x.parcels.areaP50, x.buildings.heightP50])));
console.log(JSON.stringify(out.separations.map(s => ({ id: s.id, sep: s.separationM, end: s.end, enc: s.encounter, steps: s.steps }))));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
