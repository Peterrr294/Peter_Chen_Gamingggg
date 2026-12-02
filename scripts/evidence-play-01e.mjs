// PLAY-01E Node evidence: growth-order worlds, undo/replay, validity, transect, pure/hybrid comparison, regression.
// Run with the bundled Node (system Node 24.20 hit a V8 JIT crash on this workload):
//   .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-play-01e.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';
import { DiscoverySession } from '../experiments/play-01b/DiscoverySession.js';
import { hybridUrban } from '../experiments/play-01e/HybridDNA.js';
import { findCrossings } from '../experiments/seed-terrain/NetworkGenerator.js';
import { matchCity } from '../experiments/seed-terrain/CityMatcher.js';
import { validateBuilding } from '../experiments/play-01a/geometry.js';

const out = { task: 'PLAY-01E evolutionary DNA transition (Node evidence)', node: process.version, checks: [], worlds: {}, transect: [], comparison: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1200)); };
const ms = t => Math.round(performance.now() - t);
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
const EV = {
  north: { interaction: 'touch', gestureId: 'g1', position: { x: -3072, z: -250 }, direction: { x: 0, z: 0 } }, // c_-3_0, Manhattan dominant
  southPull: { interaction: 'pull', gestureId: 'g2', position: { x: -3072, z: 700 }, direction: { x: 0, z: 1 } }, // c_-3_1, arriving from Manhattan
  southTouch: { interaction: 'touch', gestureId: 'h1', position: { x: -3072, z: 900 }, direction: { x: 0, z: 0 } }, // c_-3_1, Venice dominant
  northPull: { interaction: 'pull', gestureId: 'h2', position: { x: -3072, z: 300 }, direction: { x: 0, z: -1 } }, // c_-3_0, arriving from Venice
};
function run(name, events) {
  const t0 = performance.now(); const s = new HybridSession({ worldSeed: 6202, originDNA: 'manhattanGrid' }); const initMs = ms(t0);
  const steps = []; for (const [k, e] of events) { const t = performance.now(); const r = s.apply(e); steps.push({ event: k, accepted: r.accepted, reason: r.reason ?? null, grownBy: r.grownBy ?? null, hash: r.stateHash, ms: ms(t), target: r.event?.target ?? null }); }
  out.worlds[name] = { initMs, initialHash: s.initialHash, steps, transitionLog: s.transitionLog, finalHash: s.stateHash() }; return s;
}
const flat = pts => pts.map(p => [+p.x.toFixed(2), +p.z.toFixed(2)]);
const tagOf = e => /01D adopt/.test(e.source ?? '') ? 'adopted' : /01E lane/.test(e.source ?? '') ? 'lane' : /01D stitch/.test(e.source ?? '') ? 'stitch' : 'kept';

// ---------- 1. growth order ----------
const H1 = run('H1-manhattan-reaches-south', [['north', EV.north], ['southPull', EV.southPull]]);
const H2 = run('H2-venice-reaches-north', [['southTouch', EV.southTouch], ['northPull', EV.northPull]]);
const a = H1.growth.world.chunks.get('c_-3_1'); const b2 = H2.growth.world.chunks.get('c_-3_1');
check('order-accepted', 'both growth orders commit both regions through the real growth validator', out.worlds['H1-manhattan-reaches-south'].steps.every(s => s.accepted) && out.worlds['H2-venice-reaches-north'].steps.every(s => s.accepted), out.worlds);
check('order-matters', 'the same cell (c_-3_1) gets a different base, negotiation and geometry depending on which city reached it', a.cityId !== b2.cityId && a.outputs.signatures.network !== b2.outputs.signatures.network, { H1: { city: a.cityId, rules: a.outputs.hybrid?.rules, counts: a.outputs.counts }, H2: { city: b2.cityId, rules: b2.outputs.hybrid?.rules, counts: b2.outputs.counts } });
out.order = { c_m3_1: { H1: { grownBy: a.cityId, rules: a.outputs.hybrid?.rules ?? null, counts: a.outputs.counts, network: a.outputs.signatures.network }, H2: { grownBy: b2.cityId, rules: b2.outputs.hybrid?.rules ?? null, counts: b2.outputs.counts, network: b2.outputs.signatures.network } } };

// ---------- 2. determinism, undo, replay, stability of committed geometry ----------
const afterNorth = out.worlds['H1-manhattan-reaches-south'].steps[0].hash; const sig0 = JSON.stringify(H1.growth.world.chunks.get('c_-3_0').outputs.signatures);
const H1b = run('H1-repeat', [['north', EV.north], ['southPull', EV.southPull]]);
check('deterministic', 'the same events in a fresh session give the same world-state hashes', JSON.stringify(out.worlds['H1-repeat'].steps.map(s => s.hash)) === JSON.stringify(out.worlds['H1-manhattan-reaches-south'].steps.map(s => s.hash)));
check('stable-neighbour', 'growing c_-3_1 does not change the committed c_-3_0 geometry', JSON.stringify(H1.growth.world.chunks.get('c_-3_0').outputs.signatures) === sig0 && JSON.stringify(H1b.growth.world.chunks.get('c_-3_0').outputs.signatures) === sig0);
const saved = H1.export(); const t = performance.now(); const R = HybridSession.replay(saved); out.replayMs = ms(t);
check('replay', 'exported history replays exactly (events, intermediate and final hashes)', R.stateHash() === saved.resultHash, { result: saved.resultHash });
H1b.undo(); check('undo', 'Undo of the southern pull restores the exact post-north world', H1b.stateHash() === afterNorth);
out.history = saved;

// ---------- 3. validity of the transition region ----------
const g = H1.growth; const L = g.layers.get('c_-3_1'); const N = L.city.network; const T = L.worldTerrain ?? L.terrain;
const roads = N.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel');
const crossings = findCrossings(roads);
const deg = new Map(); for (const e of roads) { deg.set(e.from, (deg.get(e.from) ?? 0) + 1); deg.set(e.to, (deg.get(e.to) ?? 0) + 1); }
const parcels = g.parcelsOf('c_-3_1').parcels; const blds = g.buildingsOf('c_-3_1').buildings; const byId = new Map(parcels.map(p => [p.id, p]));
let bad = []; for (const x of blds) { const v = validateBuilding(x, byId.get(x.parcelId), T.fields); if (!v.ok) bad.push({ id: x.id, reason: v.reason }); }
const ids = new Set(blds.map(x => x.parcelId));
check('network-valid', 'no unresolved street crossings in the negotiated network; ports exist on the parent side', crossings.length === 0 && (a.outputs.ports.minZ?.length ?? 0) > 0, { crossings: crossings.length, ports: Object.fromEntries(Object.entries(a.outputs.ports).map(([k, v]) => [k, v.length])) });
check('buildings-valid', 'every hybrid building passes footprint containment, shoreline, self-intersection and height checks; one building per parcel', bad.length === 0 && ids.size === blds.length, { buildings: blds.length, invalid: bad.slice(0, 5) });
check('parcels-access', 'every parcel has a street frontage in the negotiated network', parcels.every(p => (p.frontages ?? []).length > 0), { parcels: parcels.length, withoutFrontage: parcels.filter(p => !(p.frontages ?? []).length).length });
const seams = [...g.seams.values()].filter(s => s.regions?.includes('c_-3_1')).map(s => ({ id: s.seamId, status: s.status, reason: s.reason }));
const morph = g.morph.has('c_-3_1');
out.integrity = { seams, morphologyRegenerated: morph, transitionLog: H1.transitionLog };
check('no-silent-seam', 'mixed-DNA seams of the transition region are refused or healed explicitly with a reason; G02B morphology does not overwrite it', seams.every(s => s.status && (s.status !== 'refused' || s.reason)) && !morph, { seams, morph });

// ---------- 4. transect across the transition (actual committed geometry of world H1) ----------
const regionsOf = ['c_-4_0', 'c_-3_0', 'c_-3_1', 'c_-4_1'];
const allEdges = []; const allBlocks = []; const allParcels = []; const allBuildings = [];
for (const id of regionsOf.filter(id => g.layers.has(id))) { const Lx = g.layers.get(id); for (const e of Lx.city.network.edges) allEdges.push({ ...e, region: id }); for (const bl of Lx.city.blocks.blocks) allBlocks.push({ ...bl, region: id }); for (const p of g.renderOf(id).parcels) allParcels.push({ ...p, region: id }); for (const x of g.renderOf(id).buildings) allBuildings.push({ ...x, region: id }); }
const field = H1.hybrids.get('c_-3_1').field; const field0 = H1.hybrids.get('c_-3_0')?.field;
const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
const X0 = -3300, X1 = -2840; const zs = [-350, 0, 300, 560, 760, 960, 1200];
for (const z of zs) {
  const W = { x0: X0, x1: X1, z0: z - 110, z1: z + 110 }; const inW = p => p.x >= W.x0 && p.x <= W.x1 && p.z >= W.z0 && p.z <= W.z1; const areaKm2 = (W.x1 - W.x0) * (W.z1 - W.z0) / 1e6;
  const f = (z > 512 ? field : field0) ?? field; const comp = f.sample((X0 + X1) / 2, z);
  const es = allEdges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel' && e.points.some(inW));
  let sx = 0, sz = 0, tot = 0; for (const e of es) { const ang = e.axisDeg * Math.PI / 180 * 4; sx += Math.cos(ang) * e.length; sz += Math.sin(ang) * e.length; tot += e.length; }
  const tags = {}; for (const e of es) { const k = tagOf(e); tags[k] = (tags[k] ?? 0) + 1; }
  const nodes = new Map(); for (const e of es) for (const [n, p] of [[e.from, e.points[0]], [e.to, e.points.at(-1)]]) if (inW(p)) { const k = `${e.region}:${n}`; nodes.set(k, (nodes.get(k) ?? 0) + 1); }
  const bl = allBlocks.filter(x => inW(cen(x.polygon))); const pa = allParcels.filter(x => inW(cen(x.polygon))); const bu = allBuildings.filter(x => inW(cen(x.footprint.polygon)));
  const built = new Set(bu.map(x => x.parcelId)); const front = pa.map(p => (p.frontages ?? []).reduce((s, x) => s + x.length, 0));
  const frontBuilt = pa.reduce((s, p, i) => s + (built.has(p.id) ? front[i] : 0), 0); const frontAll = front.reduce((s, x) => s + x, 0);
  const aspect = pa.map(p => { const xs = p.polygon.map(v => v.x), zz = p.polygon.map(v => v.z); const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...zz) - Math.min(...zz); return Math.max(w, h) / Math.max(1, Math.min(w, h)); });
  const water = pa.filter(p => p.canalFrontage > 1);
  out.transect.push({ z, window: W, regions: [...new Set([...es, ...pa].map(x => x.region))], dna: { secondaryVenice: +comp.w.toFixed(3), geometric: +comp.geometric.toFixed(3), wet: +comp.wet.toFixed(3), historyBias: +comp.history.toFixed(3) },
    roads: { edges: es.length, kmPerKm2: +(tot / 1000 / areaKm2).toFixed(1), orientationConcentration: tot ? +(Math.hypot(sx, sz) / tot).toFixed(3) : null, provenance: tags },
    junctionsPerKm2: +([...nodes.values()].filter(d => d >= 3).length / areaKm2).toFixed(1),
    blocks: { n: bl.length, areaP50: q(bl.map(x => x.area), .5), areaP25: q(bl.map(x => x.area), .25), areaP75: q(bl.map(x => x.area), .75) },
    parcels: { n: pa.length, areaP50: q(pa.map(x => x.area), .5), areaP25: q(pa.map(x => x.area), .25), areaP75: q(pa.map(x => x.area), .75), aspectP50: q(aspect, .5), frontageP50: q(front, .5) },
    buildings: { n: bu.length, coverage: pa.length ? +(bu.reduce((s, x) => s + (x.footprintArea ?? 0), 0) / pa.reduce((s, x) => s + x.area, 0)).toFixed(3) : null, heightP50: q(bu.map(x => x.height), .5) },
    frontageContinuity: frontAll ? +(frontBuilt / frontAll).toFixed(3) : null, waterfront: { parcels: water.length, built: water.filter(p => built.has(p.id)).length } });
}
// transitional blocks: blocks bounded by kept Manhattan streets AND adopted Venice streets
const near = (pts, p) => { let d = Infinity; for (let i = 1; i < pts.length; i++) { const A = pts[i - 1], B = pts[i]; const dx = B.x - A.x, dz = B.z - A.z; const l = dx * dx + dz * dz || 1; const tt = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.z - A.z) * dz) / l)); d = Math.min(d, Math.hypot(p.x - A.x - dx * tt, p.z - A.z - dz * tt)); } return d; };
const mixedBlocks = [];
for (const bl of L.city.blocks.blocks) { const tagsB = new Set(); for (const v of bl.polygon) for (const e of roads) if (near(e.points, v) < e.width / 2 + 6) tagsB.add(tagOf(e)); if (tagsB.has('kept') && (tagsB.has('adopted') || tagsB.has('lane'))) { const c = cen(bl.polygon); const ps = parcels.filter(p => p.blockId === bl.id); mixedBlocks.push({ id: bl.id, centre: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) }, area: Math.round(bl.area), venice: +field.w(c.x, c.z).toFixed(3), parcels: ps.length, parcelAreaP50: q(ps.map(p => p.area), .5), buildings: blds.filter(x => ps.some(p => p.id === x.parcelId)).length }); } }
out.transitionalBlocks = { count: mixedBlocks.length, of: L.city.blocks.blocks.length, examples: mixedBlocks.sort((x, y) => y.parcels - x.parcels).slice(0, 8) };
check('transitional-block', 'at least one block is bounded by both kept Manhattan streets and adopted Venice streets, with blended parcel and building rules', mixedBlocks.some(m => m.parcels > 0 && m.buildings > 0), out.transitionalBlocks);
const wz = out.transect.map(x => x.dna.secondaryVenice);
check('transect', 'at least five transect samples with increasing Venice influence, each measured from committed geometry', out.transect.length >= 5 && wz.every((v, i) => !i || v >= wz[i - 1] - 0.02), wz);

// ---------- 5. pure Manhattan / pure Venice / hybrid on identical terrain (c_-3_1) ----------
const H = H1.hybrids.get('c_-3_1'); const urbanSeed = g.world.chunks.get('c_-3_1').generationParameters.urbanSeed; const centre = g.world.chunks.get('c_-3_1').generationParameters.growthContext.centre;
const constant = (primary, secondary) => ({ primary, secondary, w: () => 0 });
const t1 = performance.now(); const pureM = hybridUrban({ terrain: T, network: H.baseNetwork, cityMatch: L.city.cityMatch, urbanSeed, centre, field: constant('manhattanGrid', 'veniceWaterNetwork') });
const vm = matchCity(T.analysis, { override: 'veniceWaterNetwork' }); const pureV = hybridUrban({ terrain: T, network: H.other, cityMatch: vm, urbanSeed, centre, field: constant('veniceWaterNetwork', 'manhattanGrid') }); out.comparisonMs = ms(t1);
const pack = (label, c, note) => ({ label, note, network: c.network.edges.map(e => ({ k: e.kind, c: e.roadClass, w: e.width, t: tagOf(e), p: flat(e.points) })), parcels: c.parcels.parcels.map(p => flat(p.polygon)), buildings: c.buildings.buildings.map(x => ({ p: flat(x.footprint.polygon), h: +x.height.toFixed(1) })),
  metrics: { edges: c.network.edges.length, roadKm: +(c.network.stats.roadLength / 1000).toFixed(2), canals: c.network.edges.filter(e => e.kind === 'canal').length, blocks: c.blocks.blocks.length, blockAreaP50: q(c.blocks.blocks.map(x => x.area), .5), parcels: c.parcels.parcels.length, parcelAreaP50: q(c.parcels.parcels.map(x => x.area), .5), buildings: c.buildings.buildings.length, heightP50: q(c.buildings.buildings.map(x => x.height), .5), coverage: +(c.buildings.buildings.reduce((s, x) => s + (x.footprintArea ?? 0), 0) / c.parcels.parcels.reduce((s, x) => s + x.area, 0)).toFixed(3) } });
out.comparison = { region: 'c_-3_1', grid: T.fields.grid, terrain: { height: T.fields.stats.heightSignature, water: T.fields.stats.waterSignature },
  variants: [pack('A · pure Manhattan policy', pureM, 'base network of the region + Manhattan traits; plan geometry (no ramp vacating)'), pack('B · pure Venice policy', pureV, 'Venice network on the same terrain + Venice traits; plan geometry'), pack('C · Manhattan-to-Venice transition', { network: N, blocks: L.city.blocks, parcels: { parcels }, buildings: { buildings: blds } }, 'committed world state (H1), including ramp vacating')] };
const [mA, mB, mC] = out.comparison.variants.map(v => v.metrics); console.log(JSON.stringify({ mA, mB, mC }));

// ---------- 5b. field continuity across the cell boundary (z = 512) ----------
const f0 = H1.hybrids.get('c_-3_0').field, f1 = H1.hybrids.get('c_-3_1').field; const cont = [];
for (let x = -3500; x <= -2650; x += 85) { const a0 = f0.sample(x, 511), a1 = f1.sample(x, 513); cont.push({ x, north: +a0.w.toFixed(4), south: +a1.w.toFixed(4), geometric: [+a0.geometric.toFixed(4), +a1.geometric.toFixed(4)], wet: [+a0.wet.toFixed(3), +a1.wet.toFixed(3)] }); }
out.fieldContinuity = cont; const maxJump = Math.max(...cont.map(c => Math.abs(c.north - c.south)));
check('field-continuous', 'the sampled DNA influence is continuous across the shared cell edge (world-space field, not a per-cell label)', maxJump < 0.05, { maxJump, samples: cont.length });

// ---------- 5c. B6: why the Venice core reads as sparse canal-side fabric ----------
{
  const id = 'c_-4_1'; const Lv = g.layers.get(id); const Nv = Lv.city.network; const pv = g.parcelsOf(id).parcels; const bv = g.buildingsOf(id).buildings; const builtIds = new Set(bv.map(x => x.parcelId));
  const status = {}; for (const p of pv) status[p.buildableStatus] = (status[p.buildableStatus] ?? 0) + 1;
  const blocksV = Lv.city.blocks.blocks; const parcelArea = new Map(); for (const p of pv) parcelArea.set(p.blockId, (parcelArea.get(p.blockId) ?? 0) + p.area);
  const share = blocksV.map(bl => (parcelArea.get(bl.id) ?? 0) / bl.area);
  const probe = g.world.probe(-4, 1);
  out.veniceEndpoint = { region: id, terrain: { waterFraction: probe.waterFraction, buildableFraction: probe.buildableFraction, waterfrontBuildable: probe.waterfrontBuildable },
    network: { edges: Nv.edges.length, canals: Nv.edges.filter(e => e.kind === 'canal').length, roadKm: +(Nv.stats.roadLength / 1000).toFixed(2), byClass: Nv.edges.reduce((m, e) => (m[`${e.kind}/${e.roadClass}`] = (m[`${e.kind}/${e.roadClass}`] ?? 0) + 1, m), {}) },
    blocks: { n: blocksV.length, areaP50: q(blocksV.map(x => x.area), .5), areaMax: Math.round(Math.max(...blocksV.map(x => x.area))), parcelledShareP50: q(share, .5), parcelledShareOfAllBlockArea: +(pv.reduce((s, p) => s + p.area, 0) / blocksV.reduce((s, x) => s + x.area, 0)).toFixed(3) },
    parcels: { n: pv.length, status, built: pv.filter(p => builtIds.has(p.id)).length, canalFrontage: pv.filter(p => p.canalFrontage > 1).length, areaP50: q(pv.map(p => p.area), .5) },
    buildings: { n: bv.length, heightP50: q(bv.map(x => x.height), .5), coverageOfParcels: +(bv.reduce((s, x) => s + (x.footprintArea ?? 0), 0) / pv.reduce((s, p) => s + p.area, 0)).toFixed(3), coverageOfRegion: +(bv.reduce((s, x) => s + (x.footprintArea ?? 0), 0) / (1024 * 1024)).toFixed(4) } };
  console.log('venice endpoint', JSON.stringify(out.veniceEndpoint));
}

// ---------- 6. regression: worlds without a transition are geometrically unchanged ----------
for (const seed of [6202, 1009]) {
  const t2 = performance.now(); const d = new DiscoverySession({ worldSeed: seed, originDNA: 'manhattanGrid' }); const dMs = ms(t2); const t3 = performance.now(); const h = new HybridSession({ worldSeed: seed, originDNA: 'manhattanGrid' }); const hMs = ms(t3);
  const sig = s => JSON.stringify([...s.growth.world.chunks.values()].map(c => [c.chunkId, c.outputs.signatures]));
  const same = sig(d) === sig(h); out.regression[seed] = { discoverySessionMs: dMs, hybridSessionMs: hMs, sameInitialGeometry: same, transitionCells: [] };
  // a non-transition growth event gives identical geometry in both sessions
  const c = d.index().find(r => d.current.has(r.parcel.id) && (d.current.get(r.parcel.id).floorsEstimate < r.maxFloors));
  const ra = d.apply({ interaction: 'touch', gestureId: 'r', position: c.position, direction: { x: 0, z: 0 }, targetId: c.parcel.id }); const rb = h.apply({ interaction: 'touch', gestureId: 'r', position: c.position, direction: { x: 0, z: 0 }, targetId: c.parcel.id });
  out.regression[seed].touch = { accepted: [ra.accepted, rb.accepted], sameGeometry: sig(d) === sig(h) };
  check(`regression-${seed}`, `seed ${seed}: initial geometry and a local Touch are identical to PLAY-01B (DiscoverySession)`, same && ra.accepted && rb.accepted && sig(d) === sig(h), out.regression[seed]);
}
await mkdir('experiments/play-01e/evidence', { recursive: true });
await writeFile('experiments/play-01e/evidence/transition-evidence.json', JSON.stringify({ ...out, comparison: { ...out.comparison, variants: out.comparison.variants.map(v => ({ label: v.label, note: v.note, metrics: v.metrics })) } }, null, 2));
await writeFile('experiments/play-01e/evidence/comparison-geometry.json', JSON.stringify(out.comparison));
await writeFile('experiments/play-01e/evidence/h1-history.json', JSON.stringify(out.history, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
console.log(JSON.stringify(out.transect.map(x => [x.z, x.dna.secondaryVenice, x.roads.provenance, x.junctionsPerKm2, x.blocks.areaP50, x.parcels.areaP50, x.buildings.coverage, x.frontageContinuity, x.roads.orientationConcentration])));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
