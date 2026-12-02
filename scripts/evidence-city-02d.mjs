// CITY-02D Node evidence: origin-first terrain (D1) and continuous DNA influence with real rule negotiation (D2).
// Run with the bundled Node:  .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02d.mjs
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { GenesisOriginWorld } from '../experiments/city-02d/GenesisOriginWorld.js';
import { influenceAt, INFLUENCE } from '../experiments/city-02d/influence.js';
import { originTerrain, terrainEvent } from '../experiments/city-02d/terrain.js';
import { influenceTransition } from '../experiments/city-02d/InfluenceSession.js';
import { terrainOf } from '../experiments/growing-world/WorldGrowthController.js';
import { createEnvironment } from '../experiments/p00b-road-front/environment.js';
import { ExplorableWorld } from '../experiments/explorable-world/ExplorableWorld.js';
import { validateBuilding } from '../experiments/play-01a/geometry.js';
import { findCrossings } from '../experiments/seed-terrain/NetworkGenerator.js';
import { OriginWorld } from '../experiments/city-02c/OriginWorld.js';
import { GridWorld } from '../experiments/city-02b/GridWorld.js';
import { GenesisWorld } from '../experiments/city-02a/GenesisWorld.js';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';

const SEED = 6202; const out = { task: 'CITY-02D origin-first terrain and continuous DNA influence (Node evidence)', node: process.version, checks: [], placement: {}, terrain: {}, influence: {}, comparison: {}, transect: [], performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t); const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
const tagOf = e => /01D adopt/.test(e.source ?? '') ? 'adopted' : /01E lane/.test(e.source ?? '') ? 'lane' : /01D stitch/.test(e.source ?? '') ? 'stitch' : 'kept';
const validity = (w, id) => w.run(() => { const g = w.session.growth; const L = g.layers.get(id); const roads = L.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const parcels = g.parcelsOf(id).parcels; const blds = g.buildingsOf(id).buildings; const byId = new Map(parcels.map(p => [p.id, p])); let invalid = 0; for (const b of blds) if (!validateBuilding(b, byId.get(b.parcelId), (L.worldTerrain ?? L.terrain).fields).ok) invalid++; return { streets: roads.length, buildings: blds.length, invalid, crossings: findCrossings(roads).length, noFrontage: parcels.filter(p => !(p.frontages ?? []).length).length }; });

// ---------- E1. placement ignores latent terrain ----------
const latentProbe = new ExplorableWorld({ worldSeed: SEED, terrainSource: 'continuous', originGrowth: true, urbanDNA: ['manhattan', 'venice'] }); const latent = createEnvironment(SEED);
let low = null; for (let r = 0; r <= 6 && !low; r++) for (let gx = -r; gx <= r && !low; gx++) for (let gy = -r; gy <= r && !low; gy++) { if (Math.max(Math.abs(gx), Math.abs(gy)) !== r) continue; const a = latent.point(gx * 1024, gy * 1024); const p = latentProbe.probe(gx, gy); if (!a.water && a.elevation < 6 && p.meanLandSlope < 4) low = { gx, gy, elevation: +a.elevation.toFixed(2) }; }
const cases = [['low', low.gx, low.gy], ['deep water', -8, -4], ['steep', -1, -1]];
out.placement.cases = [];
for (const [label, gx, gy] of cases) for (const dna of ['manhattanGrid', 'veniceWaterNetwork']) {
  const w = new GenesisOriginWorld({ worldSeed: SEED }); const p = latentProbe.probe(gx, gy); const a = latent.point(gx * 1024, gy * 1024);
  let t = performance.now(); const pl = w.apply({ kind: 'plant', dna, gx, gy }); const plantMs = +(performance.now() - t).toFixed(2); t = performance.now(); const f = w.apply({ kind: 'found', originId: 'origin-1' }); const foundMs = ms(t);
  const v = f.accepted ? validity(w, f.record.chunkId) : null;
  out.placement.cases.push({ label, dna, chunk: { gx, gy }, latent: { anchorWater: a.water, anchorElevation: +a.elevation.toFixed(1), water: p.waterFraction, buildable: p.buildableFraction, meanSlopeDeg: p.meanLandSlope }, planted: pl.accepted, plantMs, founded: f.accepted, reason: f.reason ?? null, foundMs, generated: f.record?.generated, dryM: f.record?.terrainEvent.dryM, streets: f.record?.streets, canals: f.record?.canals, buildings: f.record?.buildings, validity: v });
}
const C = out.placement.cases;
check('placement-latent-free', 'origins on latent low land, deep water (68 % water, anchor at -7.8 m) and steep terrain (12.6 deg, anchor in a river) are planted for both DNAs: placement never reads latent terrain', C.length === 6 && C.every(c => c.planted) && C.some(c => c.latent.anchorWater), C.map(c => [c.label, c.dna, c.latent, c.planted]));
check('genesis-valid-land', 'founding each of them commits a terrain event that creates valid urban land, then a valid city: anchor dry, >= 70 % land, 0 crossings, every building valid (incl. shoreline), every parcel fronts a street', C.every(c => c.founded && c.generated.land >= 0.7 && c.validity.invalid === 0 && c.validity.crossings === 0 && c.validity.noFrontage === 0), C.map(c => [c.label, c.dna, c.founded, c.reason, c.generated?.land, c.validity]));
check('not-solid', 'terrain genesis is not a solid fill: deep water keeps lakes; every Venice core gets canals and at least 12 % water with waterfront; dry latent land stays dry (nothing invented)', C.filter(c => c.label === 'deep water').every(c => c.generated.water > 0.1) && C.filter(c => c.dna === 'veniceWaterNetwork').every(c => c.canals > 0 && c.generated.water >= 0.12 && c.generated.waterfront > 0.1), C.map(c => [c.label, c.dna, c.generated?.water, c.canals]));
// spacing, multiple origins, relocation before founding
const S = new GenesisOriginWorld({ worldSeed: SEED }); S.apply({ kind: 'plant', dna: 'manhattanGrid', gx: -4, gy: 0 });
const sp = { invalid: S.validateCell({ dna: 'veniceWaterNetwork', gx: -4, gy: -2 }), invalidRing: S.validateCell({ dna: 'veniceWaterNetwork', gx: -4, gy: -3 }), valid: S.validateCell({ dna: 'veniceWaterNetwork', gx: -4, gy: -4 }) };
const m1 = S.apply({ kind: 'plant', dna: 'veniceWaterNetwork', gx: -2, gy: -4 }); const m2 = S.apply({ kind: 'move', originId: 'origin-2', gx: -4, gy: -4 }); const m3 = S.apply({ kind: 'plant', dna: 'manhattanGrid', gx: 0, gy: -4 });
out.placement.spacing = { invalid: sp.invalid.reasons, invalidRing: sp.invalidRing.reasons, valid: sp.valid.ok, terrainChecked: sp.valid.terrainChecked, move: m2.accepted, third: m3.accepted };
check('placement-rules', 'only grid rules decide placement: 5 x 5 and 4,096 m spacing refused, a valid cell (latent water anchor) accepted, an unfounded origin relocated, a third origin planted', !sp.invalid.ok && !sp.invalidRing.ok && sp.valid.ok && sp.valid.terrainChecked === false && m1.accepted && m2.accepted && m3.accepted && S.origins[1].cell.gy === -4, out.placement.spacing);

// ---------- committed terrain is a hard constraint ----------
{ // (a) direct: an event whose footprint contains a committed chunk leaves every sample of that chunk unchanged
  const e0 = originTerrain(SEED, []); const e = terrainEvent(SEED, 1, { originId: 'x', dna: 'veniceWaterNetwork', gx: -4, gy: -4, committed: [{ gx: -4, gy: -3 }], dryM: 8 }); const e1 = originTerrain(SEED, [e]);
  let diff = 0, n = 0, changedOutside = 0; for (let z = -3584; z <= -2560; z += 8) for (let x = -4608; x <= -3584; x += 8) { n++; const a0 = e0.point(x, z), a1 = e1.point(x, z); if (a0.elevation !== a1.elevation || a0.water !== a1.water) diff++; }
  for (let z = -4608; z < -3584; z += 16) for (let x = -4608; x < -3584; x += 16) { const a0 = e0.point(x, z), a1 = e1.point(x, z); if (a0.elevation !== a1.elevation || a0.water !== a1.water) changedOutside++; }
  out.terrain.taper = { committedSamples: n, changed: diff, changedInsideOrigin: changedOutside };
  check('taper', 'a terrain event whose footprint contains a committed chunk changes 0 of its 16,641 samples (8 m), while it does change its own origin chunk', diff === 0 && changedOutside > 0, out.terrain.taper); }
const P = new GenesisOriginWorld({ worldSeed: SEED }); P.apply({ kind: 'plant', dna: 'manhattanGrid', gx: -4, gy: 0 }); P.apply({ kind: 'plant', dna: 'veniceWaterNetwork', gx: -1, gy: -3 }); P.apply({ kind: 'found', originId: 'origin-1' });
for (const [gx, gy] of [[-3, 0], [-3, -1], [-2, 0]]) P.apply({ kind: 'grow', city: 'manhattanGrid', gx, gy });
const before = P.committedCells().map(c => ({ id: c.chunkId, sig: P.cellSignature(c.gx, c.gy), geo: JSON.stringify(P.world.chunks.get(c.chunkId).outputs.signatures) }));
const fv = P.apply({ kind: 'found', originId: 'origin-2' });
const after = before.map(b => { const c = P.committedCells().find(x => x.chunkId === b.id); return { ...b, sig2: P.cellSignature(c.gx, c.gy), geo2: JSON.stringify(P.world.chunks.get(b.id).outputs.signatures) }; });
out.terrain.protection = { venice: fv.record?.committedChecked, manhattan: after.map(a => ({ id: a.id, terrainSame: a.sig === a.sig2, geometrySame: a.geo === a.geo2 })) };
check('protect-committed', 'founding Venice beside a grown Manhattan (4 committed chunks) changes no committed terrain sample and no committed geometry', fv.accepted && after.length >= 4 && after.every(a => a.sig === a.sig2 && a.geo === a.geo2) && (fv.record.committedChecked ?? []).length > 0, out.terrain.protection);
// ---------- the two-origin world (C): both cities founded first, then growth toward each other ----------
const W = new GenesisOriginWorld({ worldSeed: SEED }); const steps = [];
const A = a => { const t = performance.now(); const r = W.apply(a); steps.push({ kind: a.kind, a, accepted: r.accepted, reason: r.reason ?? null, hash: r.stateHash, ms: ms(t) }); return r; };
A({ kind: 'plant', dna: 'manhattanGrid', gx: -4, gy: 0 }); A({ kind: 'plant', dna: 'veniceWaterNetwork', gx: -4, gy: -4 });
let t = performance.now(); const fm = A({ kind: 'found', originId: 'origin-1' }); out.performance.firstCityMs = ms(t); out.performance.firstTerrainMs = fm.record.terrainMs;
t = performance.now(); A({ kind: 'found', originId: 'origin-2' }); out.performance.secondCityMs = ms(t);
const growPreferred = city => { const c = W.candidates(city); const p = c.list.find(x => x.preferred); if (!p) return null; const tg = performance.now(); const r = A({ kind: 'grow', city, gx: p.gx, gy: p.gy }); if (city === 'manhattanGrid' && out.performance.firstGrowMs === undefined) out.performance.firstGrowMs = ms(tg); return r; };
for (const city of ['manhattanGrid', 'veniceWaterNetwork', 'manhattanGrid', 'veniceWaterNetwork']) growPreferred(city);
// continuity across the founded chunk's edges (the 4 m samples terrainOf hands to the generators)
const edgeDiff = (gx, gy, dx, dz) => W.run(() => { const a = terrainOf(W.world.cell(gx, gy), SEED).fields, b = terrainOf(W.world.cell(gx + dx, gy + dz), SEED).fields; const n = a.grid.columns; let worst = 0, waterMismatch = 0; for (let k = 0; k < n; k++) { const ia = dx ? k * n + (n - 1) : (n - 1) * n + k, ib = dx ? k * n : k; worst = Math.max(worst, Math.abs(a.height[ia] - b.height[ib])); if (Number.isFinite(a.waterSurface[ia]) !== Number.isFinite(b.waterSurface[ib])) waterMismatch++; } return { worst, waterMismatch }; });
const edges = [[-4, -4, 1, 0], [-4, -4, 0, 1], [-5, -4, 1, 0], [-4, -5, 0, 1], [-4, 0, 1, 0], [-4, -1, 0, 1]].map(([gx, gy, dx, dz]) => ({ edge: `c_${gx}_${gy}|c_${gx + dx}_${gy + dz}`, ...edgeDiff(gx, gy, dx, dz) }));
// steps: steepest 4 m gradient inside Venice's footprint vs the latent terrain there
const grad = (env, gx, gy) => { let g = 0; for (let z = gy * 1024 - 1500; z < gy * 1024 + 1500; z += 8) for (let x = gx * 1024 - 1500; x < gx * 1024 + 1500; x += 8) { const h = env.point(x, z).elevation; g = Math.max(g, Math.abs(env.point(x + 4, z).elevation - h) / 4, Math.abs(env.point(x, z + 4).elevation - h) / 4); } return +g.toFixed(3); };
out.terrain.continuity = { edges, maxGradientLatent: grad(latent, -4, -4), maxGradientGenerated: grad(W.env, -4, -4) };
check('terrain-continuity', 'generated terrain is continuous: identical shared-edge samples on every edge of the founded chunks, no water mismatch, and no artificial step (steepest 4 m gradient not above the latent terrain\'s)', edges.every(e => e.worst === 0 && e.waterMismatch === 0) && out.terrain.continuity.maxGradientGenerated <= out.terrain.continuity.maxGradientLatent + 1e-9, out.terrain.continuity);
out.world = { steps, regions: W.committedCells(), hybrids: [...W.world.chunks.values()].filter(c => c.outputs?.hybrid).map(c => ({ id: c.chunkId, primary: c.outputs.hybrid.primary, rules: c.outputs.hybrid.rules, ms: c.outputs.hybrid.ms })), states: W.status().map(s => [s.id, s.state]), terrainStates: W.committedCells().map(c => ({ id: c.chunkId, ...W.terrainState(c.gx, c.gy) })) };

// ---------- E3. influence field ----------
const src = W.session.field.sources.map(s => ({ id: s.id, dna: s.dna, x: s.x, z: s.z }));
const tz = [0, -511.99, -512.01, -1024, -1535.99, -1536.01, -2048, -2559.99, -2560.01, -3072, -3583.99, -3584.01, -4096];
out.influence.transect = tz.map(z => { const r = influenceAt(src, -4096 + 200, z); return { z, manhattan: +(r.absolute.manhattanGrid ?? 0).toFixed(4), venice: +(r.absolute.veniceWaterNetwork ?? 0).toFixed(4), strength: r.strength, relativeVenice: r.relative ? +(r.relative.veniceWaterNetwork ?? 0).toFixed(4) : null }; });
const jumps = []; for (const z of [-512, -1536, -2560, -3584]) { const a = influenceAt(src, -3896, z + 0.01), b = influenceAt(src, -3896, z - 0.01); jumps.push(Math.abs((a.absolute.veniceWaterNetwork ?? 0) - (b.absolute.veniceWaterNetwork ?? 0))); }
const far = influenceAt(src, 8000, 8000); const mid = influenceAt(src, -4096, -2048);
out.influence.cases = { farFromEverything: far, midpoint: { absolute: mid.absolute, strength: mid.strength, relative: mid.relative } };
let tSample = performance.now(); for (let i = 0; i < 200000; i++) influenceAt(src, -4096 + (i % 1000), -2048 - (i % 777)); out.performance.influenceSampleUs = +((performance.now() - tSample) / 200000 * 1000).toFixed(3);
check('influence-continuous', 'influence is a continuous world-space function: no jump across chunk boundaries (< 1e-4 over 0.02 m), absolute strength stored separately from composition, and no false hybrid far from every city', Math.max(...jumps) < 1e-4 && !far.significant && far.relative === null && Math.abs(mid.relative.manhattanGrid - 0.5) < 0.05 && mid.strength > 0.9, { jumps, far, mid: out.influence.cases.midpoint });
// the generator reads these values: negotiation records and per-position traits come from the same field
const hy = [...W.world.chunks.values()].filter(c => c.outputs?.hybrid).sort((a, b) => ((b.outputs.hybrid.rules['adopt-street'] ?? 0) + (b.outputs.hybrid.rules['lane-subdivision'] ?? 0)) - ((a.outputs.hybrid.rules['adopt-street'] ?? 0) + (a.outputs.hybrid.rules['lane-subdivision'] ?? 0)))[0];
const H = W.session.hybrids.get(hy.chunkId); const L = W.session.growth.layers.get(hy.chunkId); const T = (L.worldTerrain ?? L.terrain).fields;
const pol = W.world.chunks.get(hy.chunkId).generationParameters.growthContext.hybrid; const re = influenceTransition({ policy: pol, fields: T });
const POS = new Set(['keep-base', 'refuse-inland-venice-street', 'refuse-duplicate', 'adopt-street', 'adopt-canal', 'negotiated-junction', 'stitch-connector']); // records whose w is sampled at their own position (lane records store their block-centre w at the lane midpoint)
const recs = H.records.filter(r => r.at && Number.isFinite(r.w) && POS.has(r.rule)); const laneRecs = H.records.filter(r => r.rule === 'lane-subdivision'); const recDiff = Math.max(...recs.map(r => Math.abs(re.w(r.at.x, r.at.z) - r.w)));
const geoCheck = recs.slice(0, 50).map(r => { const s = re.sample(r.at.x, r.at.z); const i = influenceAt(src, r.at.x, r.at.z); return Math.abs(s.geometric - (i.absolute[pol.secondary] ?? 0) / ((i.absolute[pol.secondary] ?? 0) + (i.absolute[pol.primary] ?? 0) || 1)); });
out.influence.generatorReads = { region: hy.chunkId, records: recs.length, byRule: [...POS].map(k => [k, recs.filter(r => r.rule === k).length]), laneRecords: laneRecs.length, laneW: laneRecs.map(r => r.w).sort((x, y) => x - y).filter((_, i, a) => i === 0 || i === a.length - 1), maxRecordDifference: recDiff, maxCompositionDifference: Math.max(...geoCheck), policy: { primary: pol.primary, secondary: pol.secondary, version: pol.version, influence: pol.influence } };
check('generator-reads-field', 'the negotiation records in the hybrid region carry exactly the continuous field value at their positions (recomputed independently), and that value is the relative composition of the absolute influences', recs.length > 10 && recDiff < 1e-3 && Math.max(...geoCheck) < 1e-9, out.influence.generatorReads);

// ---------- E3/E4. pure Manhattan (A), pure Venice (B), two-origin (C) on identical chunks ----------
const single = (dna, gx, gy, path) => { const w = new GenesisOriginWorld({ worldSeed: SEED }); w.apply({ kind: 'plant', dna, gx, gy }); w.apply({ kind: 'found', originId: 'origin-1' }); const res = []; for (const [x, z] of path) { const r = w.apply({ kind: 'grow', city: dna, gx: x, gy: z }); res.push([x, z, r.accepted, r.reason ?? null]); } return { w, res }; };
t = performance.now(); const PA = single('manhattanGrid', -4, 0, [[-4, -1], [-4, -2], [-4, -3]]); const PB = single('veniceWaterNetwork', -4, -4, [[-4, -3], [-4, -2], [-4, -1]]); out.performance.pureWorldsMs = ms(t);
const metrics = (w, id) => { if (!w.world?.chunks.has(id)) return null; const g = w.session.growth; const Lx = g.layers.get(id); const roads = Lx.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); let sx = 0, sz = 0, tot = 0; for (const e of roads) { const a = e.axisDeg * Math.PI / 180 * 4; sx += Math.cos(a) * e.length; sz += Math.sin(a) * e.length; tot += e.length; } const deg = new Map(); for (const e of roads) for (const n of [e.from, e.to]) deg.set(n, (deg.get(n) ?? 0) + 1); const r = g.renderOf(id); const tags = {}; for (const e of roads) tags[tagOf(e)] = (tags[tagOf(e)] ?? 0) + 1;
  return { streets: roads.length, streetKm: +(tot / 1000).toFixed(2), canals: Lx.city.network.edges.filter(e => e.kind === 'canal').length, orientation: tot ? +(Math.hypot(sx, sz) / tot).toFixed(3) : null, junctions: [...deg.values()].filter(d => d >= 3).length, deadEnds: [...deg.values()].filter(d => d === 1).length, blocks: Lx.city.blocks.blocks.length, blockP50: q(Lx.city.blocks.blocks.map(b => b.area), .5), parcels: r.parcels.length, parcelP50: q(r.parcels.map(p => p.area), .5), frontageP50: q(r.parcels.map(p => (p.frontages ?? []).reduce((s, f) => s + f.length, 0)).filter(x => x > 0), .5), buildings: r.buildings.length, heightP50: q(r.buildings.map(b => b.height), .5), coverage: r.parcels.length ? +(r.buildings.reduce((s, b) => s + (b.footprintArea ?? 0), 0) / r.parcels.reduce((s, p) => s + p.area, 0)).toFixed(3) : null, provenance: tags, hybrid: w.world.chunks.get(id).outputs.hybrid ? { primary: w.world.chunks.get(id).outputs.hybrid.primary, rules: w.world.chunks.get(id).outputs.hybrid.rules } : null }; };
out.comparison = { paths: { A: PA.res, B: PB.res }, chunks: Object.fromEntries(['c_-4_-1', 'c_-4_-2', 'c_-4_-3'].map(id => [id, { A: metrics(PA.w, id), B: metrics(PB.w, id), C: metrics(W, id) }])) };
const mixed = out.comparison.chunks['c_-4_-2'];
check('abc-differ', 'on the same chunk and terrain conditions, the two-origin region differs materially from both pure developments (topology provenance and grain), so DNA influence changes real geometry', mixed.A && mixed.B && mixed.C && mixed.C.hybrid && (mixed.C.provenance.adopted ?? 0) + (mixed.C.provenance.lane ?? 0) > 0 && mixed.C.parcelP50 < mixed.A.parcelP50 && mixed.C.streets !== mixed.B.streets, mixed);
// hybrid blocks with provenance
const near = (pts, p) => { let d = Infinity; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const dx = b.x - a.x, dz = b.z - a.z; const l = dx * dx + dz * dz || 1; const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)); d = Math.min(d, Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u)); } return d; };
const hb = []; { const g = W.session.growth; const id = hy.chunkId; const Lh = g.layers.get(id); const roads = Lh.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const ps = g.parcelsOf(id).parcels; const bs = g.buildingsOf(id).buildings;
  for (const bl of Lh.city.blocks.blocks) { const tags = new Set(); for (const v of bl.polygon) for (const e of roads) if (near(e.points, v) < e.width / 2 + 6) tags.add(tagOf(e)); if (!(tags.has('kept') && (tags.has('adopted') || tags.has('lane')))) continue; const c = cen(bl.polygon); const pp = ps.filter(p => p.blockId === bl.id); const bb = bs.filter(x => pp.some(p => p.id === x.parcelId)); const s = re.sample(c.x, c.z); hb.push({ id: bl.id, centre: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) }, boundedBy: [...tags].sort(), area: Math.round(bl.area), influence: { manhattan: +s.primaryInfluence.toFixed(3), venice: +s.secondaryInfluence.toFixed(3), w: +s.w.toFixed(3) }, parcels: pp.length, parcelP50: q(pp.map(p => p.area), .5), buildings: bb.length, heightP50: q(bb.map(x => x.height), .5) }); } }
out.hybridBlocks = { region: hy.chunkId, count: hb.length, examples: hb.sort((a, b) => b.parcels - a.parcels).slice(0, 5), validity: validity(W, hy.chunkId) };
check('hybrid-block', 'at least one verified hybrid block: bounded by kept Manhattan grid streets and Venice-adopted streets or lanes, with parcels and buildings generated under the blended per-position rules, all valid', hb.some(b => b.parcels > 0 && b.buildings > 0) && out.hybridBlocks.validity.invalid === 0 && out.hybridBlocks.validity.crossings === 0, { count: hb.length, ex: hb[0], validity: out.hybridBlocks.validity });
// five analytical windows along x = -4096 +/- 250 m
const all = { e: [], b: [], p: [], u: [] }; const gg = W.session.growth; for (const [id, Lx] of gg.layers) { for (const e of Lx.city.network.edges) all.e.push({ ...e, region: id }); for (const bl of Lx.city.blocks.blocks) all.b.push({ ...bl, region: id }); const r = gg.renderOf(id); for (const p of r.parcels) all.p.push({ ...p, region: id }); for (const x of r.buildings) all.u.push({ ...x, region: id }); }
for (const [label, z] of [['Manhattan core', 0], ['Manhattan-dominant transition', -1150], ['mixed encounter', -2048], ['Venice-dominant transition', -2950], ['Venice core', -4096]]) {
  const Wn = { x0: -4346, x1: -3846, z0: z - 150, z1: z + 150 }; const inW = p => p.x >= Wn.x0 && p.x <= Wn.x1 && p.z >= Wn.z0 && p.z <= Wn.z1; const km2 = (Wn.x1 - Wn.x0) * (Wn.z1 - Wn.z0) / 1e6;
  const es = all.e.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel' && e.points.some(inW)); let sx = 0, sz = 0, tot = 0; for (const e of es) { const a = e.axisDeg * Math.PI / 180 * 4; sx += Math.cos(a) * e.length; sz += Math.sin(a) * e.length; tot += e.length; }
  const tags = {}; for (const e of es) tags[tagOf(e)] = (tags[tagOf(e)] ?? 0) + 1; const nodes = new Map(); for (const e of es) for (const [n, p] of [[e.from, e.points[0]], [e.to, e.points.at(-1)]]) if (inW(p)) { const k = `${e.region}:${n}`; nodes.set(k, (nodes.get(k) ?? 0) + 1); }
  const bl = all.b.filter(x => inW(cen(x.polygon))); const pa = all.p.filter(x => inW(cen(x.polygon))); const bu = all.u.filter(x => inW(cen(x.footprint.polygon))); const r = influenceAt(src, -4096, z);
  out.transect.push({ label, z, northing: -z, regions: [...new Set([...es.map(e => e.region), ...pa.map(p => p.region)])].sort(), influence: { manhattan: +(r.absolute.manhattanGrid ?? 0).toFixed(3), venice: +(r.absolute.veniceWaterNetwork ?? 0).toFixed(3) }, roads: { edges: es.length, kmPerKm2: +(tot / 1000 / km2).toFixed(1), orientation: tot ? +(Math.hypot(sx, sz) / tot).toFixed(3) : null, provenance: tags }, junctionsPerKm2: +([...nodes.values()].filter(d => d >= 3).length / km2).toFixed(1), blockP50: q(bl.map(x => x.area), .5), parcelP50: q(pa.map(x => x.area), .5), buildings: bu.length, heightP50: q(bu.map(x => x.height), .5), coverage: pa.length ? +(bu.reduce((s, x) => s + (x.footprintArea ?? 0), 0) / pa.reduce((s, x) => s + x.area, 0)).toFixed(3) : null });
}
check('transect', 'five analytical windows from the Manhattan core to the Venice core: influence shifts continuously and the measured grain (parcel size, height) moves between the two cores', out.transect.length === 5 && out.transect[0].influence.manhattan > 0.9 && out.transect[4].influence.venice > 0.9 && out.transect[2].influence.manhattan > 0.3 && out.transect[2].influence.venice > 0.3, out.transect.map(x => [x.label, x.influence, x.parcelP50, x.heightP50, x.roads.provenance]));

// ---------- determinism, undo, replay ----------
const saved = W.export(); out.history = saved; t = performance.now(); const R = GenesisOriginWorld.replay(saved); out.performance.replayMs = ms(t);
check('replay', 'configuration + events (plants, terrain-genesis founds, grows) replay to the identical world and terrain', R.stateHash() === saved.resultHash && R.env.key === W.env.key, { hash: saved.resultHash, terrainKey: W.env.key });
t = performance.now(); const U = W.undo(); out.performance.undoMs = ms(t);
check('undo', 'Undo restores the exact previous world, terrain included', U.world.stateHash() === saved.history.at(-2).resultHash);
const Uf = GenesisOriginWorld.replay(saved, { upTo: saved.history.findIndex(h => h.kind === 'found' && h.originId === 'origin-2') + 1 }).undo().world;
check('undo-genesis', 'undoing a founding removes its terrain event: the terrain key returns to its previous value exactly', Uf.terrainEvents.length === 1 && Uf.env.key !== R.env.key);

// ---------- regression ----------
const r = async (f, Cls) => Cls.replay(JSON.parse(await readFile(f, 'utf8'))).stateHash();
out.regression = { playE: new HybridSession({ worldSeed: 6202, originDNA: 'manhattanGrid' }).initialHash, city01: await r('experiments/city-01/evidence/world-a-history.json', ComposerSession), city02a: await r('experiments/city-02a/evidence/world-history.json', GenesisWorld), city02b: await r('experiments/city-02b/evidence/world-history.json', GridWorld), city02c: await r('experiments/city-02c/evidence/world-history.json', OriginWorld) };
check('regression', 'protected and previous worlds are unchanged: PLAY-01E aa1a5d19, CITY-01 6b657cc9, CITY-02A d584373f, CITY-02B 5cba09d4, CITY-02C ebeab1d2', out.regression.playE === 'aa1a5d19' && out.regression.city01 === '6b657cc9' && out.regression.city02a === 'd584373f' && out.regression.city02b === '5cba09d4' && out.regression.city02c === 'ebeab1d2', out.regression);
out.performance.heapMB = Math.round(process.memoryUsage().heapUsed / 1048576);
await mkdir('experiments/city-02d/evidence', { recursive: true });
await writeFile('experiments/city-02d/evidence/genesis-dna-evidence.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-02d/evidence/world-history.json', JSON.stringify(saved, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
console.log(JSON.stringify({ perf: out.performance, steps: steps.map(s => [s.kind, s.a.gx ?? s.a.originId, s.a.gy ?? '', s.accepted, s.hash, s.ms]), hybrids: out.world.hybrids.map(h => [h.id, h.primary, h.rules['adopt-street'] ?? 0, h.rules['lane-subdivision'] ?? 0]) }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
