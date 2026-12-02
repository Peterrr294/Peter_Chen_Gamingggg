// GROWTH-02B evidence: contextual block morphology on real growth worlds (Node; no page).
// node --max-old-space-size=8192 --expose-gc scripts/measure-growth-02b.mjs
// Writes ONLY experiments/directional-growth/evidence/growth-02b-morphology.json.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { courtyardOf, frontageCoverage, MORPHOLOGY_POLICY, COURT_MEASURE } from '../experiments/directional-growth/morphology.js';
import { ringsIntersect } from '../experiments/seed-terrain/BlockGenerator.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'experiments/directional-growth/evidence/growth-02b-morphology.json');
const D = { east: { x: 2048, z: 0 }, south: { x: 0, z: 2048 }, north: { x: 0, z: -2048 } };
const runs = [{ seed: 6202, drags: ['east', 'south', 'north'] }, { seed: 1009, drags: ['east'] }, { seed: 4242, drags: ['east'] }, { seed: 777, drags: ['east'] }];
const r1 = v => Math.round(v * 10) / 10; const r2 = v => Math.round(v * 100) / 100;
const insideRing = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const ringDist = (ring, p) => { let d = Infinity; for (let i = 0; i < ring.length; i += 1) d = Math.min(d, segD(p, ring[i], ring[(i + 1) % ring.length])); return d; };
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const out = { task: 'GROWTH-02B morphology evidence', testedAt: new Date().toISOString(), node: process.version, policy: MORPHOLOGY_POLICY, courtMeasure: COURT_MEASURE, worlds: [] };

// Owners of a session: every region (visible lots) and every seam, with blocks, lots, before / after buildings, the plan.
function owners(s) {
  const list = [];
  for (const id of [...s.world.chunks.keys()].sort()) {
    const L = s.layers.get(id); const gone = s.removedBy(id, 'removedBuildingIds');
    list.push({ id, kind: 'region', blocks: L.city.blocks.blocks, parcels: s.parcelsOf(id).parcels, before: L.city.buildings.buildings.filter(b => !gone.has(b.id)), after: s.buildingsOf(id).buildings, plan: s.morph.get(id)?.plan ?? null, fields: (L.worldTerrain ?? L.terrain).fields });
  }
  for (const c of [...s.seams.values()].sort((a, b) => (a.seamId < b.seamId ? -1 : 1))) list.push({ id: c.seamId, kind: 'seam', regions: c.regions, blocks: c.blocks, parcels: c.parcels, before: c.buildings, after: s.seamBuildingsOf(c), plan: s.morph.get(c.seamId)?.plan ?? null, fields: null });
  return list;
}
// Per-block measurement of one building set.
function blockMetrics(block, parcels, buildings, decision, withCourt) {
  const fa = buildings.reduce((t, b) => t + b.footprintArea, 0); const floorArea = buildings.reduce((t, b) => t + b.footprintArea * b.floorsEstimate, 0);
  const byP = new Map(buildings.map(b => [b.parcelId, b])); const pById = new Map(parcels.map(p => [p.id, p]));
  const runs = (decision?.context.runs ?? []).map(r => ({ ...r, parcels: r.parcels.filter(id => pById.has(id)) })).filter(r => r.parcels.length >= 2).map(r => { const ps = r.parcels.map(id => pById.get(id)); const fl = ps.map(p => byP.get(p.id)?.floorsEstimate).filter(Number.isFinite); return { roadClass: r.roadClass, lots: ps.length, frontageCoverage: frontageCoverage(ps, byP), floorsMin: fl.length ? Math.min(...fl) : null, floorsMax: fl.length ? Math.max(...fl) : null }; });
  const court = withCourt ? courtyardOf(block, buildings) : null; const c0 = court?.courtyards[0] ?? null;
  const floors = buildings.map(b => b.floorsEstimate);
  const cornice = median(buildings.map(b => b.height));
  return {
    buildings: buildings.length, footprintAreaM2: Math.round(fa), floorAreaM2: Math.round(floorArea), coverage: r2(fa / block.area), floorsMedian: median(floors), floorsMax: floors.length ? Math.max(...floors) : null, medianHeightM: cornice,
    runs, frontageCoverageMedian: r2(median(runs.map(r => r.frontageCoverage)) ?? NaN),
    courtyard: c0 ? { areaM2: c0.areaM2, xM: c0.xM, zM: c0.zM, clearWidthM: c0.clearWidthM, box: c0.box, heightToWidth: cornice ? r2(cornice / c0.clearWidthM) : null } : null, courtyards: court ? court.courtyards.length : null,
  };
}
// Water: the block generator's own shoreline term (bilinear of height − water surface on the 4 m grid, < 0 = water) at
// every footprint vertex, in the terrain of the region that contains the vertex (the 4 m nearest-node mask is up to one
// node off the shoreline, GROWTH-01A).
function wet(s, q) {
  const reg = s.regionAt(q.x, q.z); const L = reg ? s.layers.get(reg.chunkId) : null; if (!L) return false; const f = (L.worldTerrain ?? L.terrain).fields; if (!f.waterSurface) return false;
  const { columns, segments, spacing, size, originX, originZ } = f.grid; const gx = Math.min(segments, Math.max(0, (q.x - originX + size / 2) / spacing)); const gz = Math.min(segments, Math.max(0, (q.z - originZ + size / 2) / spacing));
  const c0 = Math.min(segments - 1, Math.floor(gx)); const r0 = Math.min(segments - 1, Math.floor(gz)); const tx = gx - c0; const tz = gz - r0;
  const at = (r, c) => { const sf = f.waterSurface[r * columns + c]; return Number.isFinite(sf) ? Math.max(-3, Math.min(3, f.height[r * columns + c] - sf)) : 3; };
  return (at(r0, c0) * (1 - tx) + at(r0, c0 + 1) * tx) * (1 - tz) + (at(r0 + 1, c0) * (1 - tx) + at(r0 + 1, c0 + 1) * tx) * tz < 0;
}
// Validity of every after building of an owner.
function validity(o, s) {
  const pById = new Map(o.parcels.map(p => [p.id, p])); const bad = { notInParcel: [], outsideParcel: [], selfIntersect: [], water: [], minEdgeDistM: Infinity };
  for (const b of o.after) {
    const p = pById.get(b.parcelId); if (!p) { bad.notInParcel.push(b.id); continue; }
    const ring = b.footprint.polygon;
    if (!ring.every(q => insideRing(p.polygon, q.x, q.z))) bad.outsideParcel.push(b.id);
    bad.minEdgeDistM = Math.min(bad.minEdgeDistM, ...ring.map(q => Math.min(ringDist(p.polygon, q), ...p.holes.map(h => ringDist(h, q)))));
    if (ringsIntersect([ring, ...b.footprint.holes])) bad.selfIntersect.push(b.id);
    if (ring.some(q => wet(s, q))) bad.water.push(b.id);
  }
  bad.waterBefore = o.before.filter(b => b.footprint.polygon.some(q => wet(s, q))).length;
  return { ...bad, minEdgeDistM: r2(bad.minEdgeDistM), notInParcel: bad.notInParcel.length, outsideParcel: bad.outsideParcel.length, selfIntersect: bad.selfIntersect.length, waterVertices: bad.water.length, waterBefore: bad.waterBefore };
}

for (const r of runs) {
  const perPolicy = {};
  for (const geometryPolicy of ['g02a', 'g02b']) {
    globalThis.gc?.();
    const t0 = Date.now(); const s = new GrowthSession({ worldSeed: r.seed, networkPolicy: 'g01b', geometryPolicy }); const initMs = Date.now() - t0;
    const o = [...s.world.chunks.values()][0]; const c = { x: o.worldCoordinate.gx * 1024, z: o.worldCoordinate.gy * 1024 };
    const events = r.drags.map(n => { const e = s.apply({ from: c, to: { x: c.x + D[n].x, z: c.z + D[n].z } }); return { drag: n, ms: e.ms, grown: e.result.grown, hash: e.stateHashAfter, morphology: [...e.result.attempts.filter(a => a.morphology).map(a => a.morphology), ...(e.result.seams ?? []).filter(x => x.morphology).map(x => x.morphology)].map(m => ({ owner: m.owner, status: m.status, reason: m.reason ?? null, blocks: m.blocks, buildings: m.buildings, gateMs: m.gateMs, ms: m.ms })) }; });
    const sig = { regions: Object.fromEntries([...s.world.chunks.values()].map(x => [x.chunkId, [x.outputs.signatures.network, x.outputs.signatures.parcels, x.outputs.signatures.buildings]])), seams: Object.fromEntries([...s.seams.values()].map(x => [x.seamId, x.signature])) };
    perPolicy[geometryPolicy] = { s, initMs, events, sig, hash: s.stateHash() };
    if (geometryPolicy === 'g02a') { perPolicy.g02a.s = null; }
    console.log(`seed ${r.seed} ${geometryPolicy} init ${initMs} ms events ${events.map(e => `${e.drag}:${e.ms}`).join(' ')} hash ${perPolicy[geometryPolicy].hash}`);
  }
  const s = perPolicy.g02b.s; const W = { seed: r.seed, drags: r.drags, hash: { g02a: perPolicy.g02a.hash, g02b: perPolicy.g02b.hash }, initMs: { g02a: perPolicy.g02a.initMs, g02b: perPolicy.g02b.initMs }, events: { g02a: perPolicy.g02a.events.map(({ morphology, ...e }) => e), g02b: perPolicy.g02b.events }, initialMorphology: s.initialMorphology.map(m => ({ owner: m.owner, status: m.status, blocks: m.blocks, gateMs: m.gateMs, ms: m.ms })) };
  W.unchangedOutsideScope = { roadsParcelsBuildingsCommitted: JSON.stringify(perPolicy.g02a.sig) === JSON.stringify(perPolicy.g02b.sig), detail: 'every region network / parcel / committed-building signature and every seam signature equal under G02A and G02B' };
  // duplicate ownership: every visible building's lot belongs to exactly one owner
  const own = owners(s); const lotOwner = new Map(); let dup = 0; for (const o of own) for (const b of o.after) { if (lotOwner.has(b.parcelId)) dup += 1; lotOwner.set(b.parcelId, o.id); }
  const allBlocks = [];
  W.owners = own.map(o => {
    const v = validity(o, s); const decisions = new Map((o.plan?.blocks ?? []).map(d => [d.context.blockId, d]));
    const blocks = [];
    for (const blk of o.blocks) {
      const d = decisions.get(blk.id); if (!d) continue;
      const ps = o.parcels.filter(p => p.blockId === blk.id); const ids = new Set(ps.map(p => p.id)); if (!ps.length) continue; // a fragment block a seam replaced
      const withCourt = d.chosen !== 'base' || d.eligibility.perimeter.eligible;
      const row = { owner: o.id, kind: o.kind, blockId: blk.id, centroid: { x: r1(blk.centroid.x), z: r1(blk.centroid.z) }, chosen: d.chosen, why: d.why, variation: d.variation,
        context: { areaM2: Math.round(d.context.area), longM: r1(d.context.longM), shortM: r1(d.context.shortM), rectangularity: r2(d.context.rectangularity), roadClasses: d.context.roadClasses, frontedShare: d.context.frontedShare === null ? null : r2(d.context.frontedShare), regionEdgeM: r1(d.context.regionEdgeM), waterEdgeM: r1(d.context.waterEdgeM), parcels: d.context.parcels, parcelDepthM: r1(d.context.parcelDepthM), intensity: r2(d.context.intensity), intensityExact: d.context.intensity, corners: d.context.corners.length, runs: d.context.runs.length },
        eligibility: { perimeter: d.eligibility.perimeter.eligible ? true : d.eligibility.perimeter.reasons, streetWall: d.eligibility.streetWall.eligible, corner: d.eligibility.corner.count },
        before: blockMetrics(blk, ps, o.before.filter(b => ids.has(b.parcelId)), d, withCourt), after: blockMetrics(blk, ps, o.after.filter(b => ids.has(b.parcelId)), d, withCourt),
        corners: d.context.corners.map(cn => { const b = o.after.find(x => x.parcelId === cn.parcelId); const b0 = o.before.find(x => x.parcelId === cn.parcelId); return { parcelId: cn.parcelId, classes: cn.classes, floorsBefore: b0?.floorsEstimate ?? null, floorsAfter: b?.floorsEstimate ?? null, footprintBefore: b0 ? Math.round(b0.footprintArea) : null, footprintAfter: b ? Math.round(b.footprintArea) : null }; }) };
      blocks.push(row); allBlocks.push(row);
    }
    return { owner: o.id, kind: o.kind, regions: o.regions ?? null, planned: Boolean(o.plan), counts: o.plan?.counts ?? null, buildings: { before: o.before.length, after: o.after.length }, validity: v, blocks: blocks.length };
  });
  W.duplicateLotOwnership = dup;
  // rule selection consistency across owners (no region-edge / owner dependence): every perimeter-eligible block takes
  // perimeter below the intensity threshold and street wall at or above it, in regions and seams alike
  const P = MORPHOLOGY_POLICY.manhattanGrid; const elig = allBlocks.filter(b => b.eligibility.perimeter === true);
  W.selectionConsistency = { perimeterEligible: elig.length, inconsistent: elig.filter(b => (b.context.intensityExact < P.courtIntensityMax) !== (b.chosen === 'perimeter')).map(b => [b.owner, b.blockId, b.context.intensityExact, b.chosen]), byOwnerKind: ['region', 'seam'].map(k => ({ kind: k, blocks: allBlocks.filter(b => b.kind === k).length, chosen: allBlocks.filter(b => b.kind === k).reduce((a, b) => { a[b.chosen] = (a[b.chosen] ?? 0) + 1; return a; }, {}) })) };
  // per-rule aggregates (after) and the same blocks before
  W.byRule = Object.fromEntries(['perimeter', 'streetWall', 'base'].map(rule => { const bs = allBlocks.filter(b => b.chosen === rule); const agg = side => ({ coverage: median(bs.map(b => b[side].coverage)), floorsMedian: median(bs.map(b => b[side].floorsMedian)), frontageCoverage: median(bs.map(b => b[side].frontageCoverageMedian)), courtyardShare: bs.length ? r2(bs.filter(b => b[side].courtyard).length / bs.length) : null, courtClearWidthM: median(bs.map(b => b[side].courtyard?.clearWidthM)), courtAreaM2: median(bs.map(b => b[side].courtyard?.areaM2)), heightToWidth: median(bs.map(b => b[side].courtyard?.heightToWidth)), floorAreaM2: bs.reduce((t, b) => t + b[side].floorAreaM2, 0), footprintAreaM2: bs.reduce((t, b) => t + b[side].footprintAreaM2, 0), buildings: bs.reduce((t, b) => t + b[side].buildings, 0) }); return [rule, { blocks: bs.length, before: agg('before'), after: agg('after') }]; }));
  W.ineligibleReasons = allBlocks.filter(b => b.eligibility.perimeter !== true).reduce((a, b) => { for (const x of b.eligibility.perimeter) { const k = x.replace(/[0-9.]+/g, '#'); a[k] = (a[k] ?? 0) + 1; } return a; }, {});
  W.blocks = allBlocks;
  out.worlds.push(W);
  console.log(`  owners ${W.owners.map(o => `${o.owner}:${o.planned ? JSON.stringify(o.counts) : 'none'}`).join(' ')} dup ${dup} unchanged ${W.unchangedOutsideScope.roadsParcelsBuildingsCommitted} inconsistent ${JSON.stringify(W.selectionConsistency.inconsistent)}`);
  console.log(`  byRule ${JSON.stringify(Object.fromEntries(Object.entries(W.byRule).map(([k, v]) => [k, { n: v.blocks, cov: [v.before.coverage, v.after.coverage], fl: [v.before.floorsMedian, v.after.floorsMedian], front: [v.before.frontageCoverage, v.after.frontageCoverage], court: [v.before.courtClearWidthM, v.after.courtClearWidthM], hw: [v.before.heightToWidth, v.after.heightToWidth] }])))}`);
  console.log(`  validity ${JSON.stringify(W.owners.map(o => [o.owner, o.validity.outsideParcel, o.validity.selfIntersect, o.validity.waterVertices, o.validity.waterBefore, o.validity.minEdgeDistM]))}`);
  perPolicy.g02b.s = null;
}

// ---------- cases (seed 6202 east world: first event of the 6202 run is reproduced separately for exact cameras) ----------
{
  globalThis.gc?.();
  const s = new GrowthSession({ worldSeed: 6202, networkPolicy: 'g01b', geometryPolicy: 'g02b' }); s.apply({ from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } });
  const own = owners(s); const rows = [];
  for (const o of own) { const dec = new Map((o.plan?.blocks ?? []).map(d => [d.context.blockId, d])); for (const blk of o.blocks) { const d = dec.get(blk.id); if (d) rows.push({ o, blk, d }); } }
  const measure = ({ o, blk, d }) => { const ps = o.parcels.filter(p => p.blockId === blk.id); const ids = new Set(ps.map(p => p.id)); return { owner: o.id, kind: o.kind, blockId: blk.id, centroid: { x: r1(blk.centroid.x), z: r1(blk.centroid.z) }, polygon: blk.polygon.map(p => [r1(p.x), r1(p.z)]), chosen: d.chosen, why: d.why, variation: d.variation, intensity: r2(d.context.intensity), eligibility: { perimeter: d.eligibility.perimeter.eligible ? true : d.eligibility.perimeter.reasons, streetWall: d.eligibility.streetWall.eligible, corners: d.eligibility.corner.count }, context: { longM: r1(d.context.longM), shortM: r1(d.context.shortM), rectangularity: r2(d.context.rectangularity), roadClasses: d.context.roadClasses, waterEdgeM: r1(d.context.waterEdgeM), regionEdgeM: r1(d.context.regionEdgeM), parcels: d.context.parcels }, before: blockMetrics(blk, ps, o.before.filter(b => ids.has(b.parcelId)), d, true), after: blockMetrics(blk, ps, o.after.filter(b => ids.has(b.parcelId)), d, true), corners: d.context.corners.map(cn => { const b = o.after.find(x => x.parcelId === cn.parcelId); const b0 = o.before.find(x => x.parcelId === cn.parcelId); const nb = o.after.filter(x => ids.has(x.parcelId) && !d.context.corners.some(k => k.parcelId === x.parcelId)); const near = nb.map(x => ({ x, d: Math.hypot(x.footprint.polygon[0].x - b?.footprint.polygon[0].x, x.footprint.polygon[0].z - b?.footprint.polygon[0].z) })).sort((p, q) => p.d - q.d).slice(0, 2); return { parcelId: cn.parcelId, classes: cn.classes, floorsBefore: b0?.floorsEstimate ?? null, floorsAfter: b?.floorsEstimate ?? null, neighbourFloorsAfter: near.map(n => n.x.floorsEstimate), footprintBefore: b0 ? Math.round(b0.footprintArea) : null, footprintAfter: b ? Math.round(b.footprintArea) : null, depthToFrontsM: b ? null : null }; }) }; };
  const regular = x => x.d.context.rectangularity >= 0.95 && x.d.context.parcels >= 20;
  const dist = (x, p) => Math.hypot(x.blk.centroid.x - p.x, x.blk.centroid.z - p.z);
  const wall = rows.filter(x => x.o.kind === 'region' && x.d.chosen === 'streetWall' && regular(x) && x.d.eligibility.perimeter.eligible).sort((a, b) => dist(a, { x: -3400, z: -300 }) - dist(b, { x: -3400, z: -300 }))[0];
  const court = rows.filter(x => x.o.kind === 'region' && x.o.id === 'c_-3_0' && x.d.chosen === 'perimeter' && regular(x)).sort((a, b) => dist(a, { x: -2900, z: -300 }) - dist(b, { x: -2900, z: -300 }))[0];
  const inel = rows.filter(x => x.o.kind === 'region' && x.d.context.intensity < MORPHOLOGY_POLICY.manhattanGrid.courtIntensityMax && x.d.chosen === 'streetWall' && x.d.context.waterEdgeM > 1).sort((a, b) => b.d.context.parcels - a.d.context.parcels)[0];
  const seamCourt = rows.filter(x => x.o.kind === 'seam' && x.d.chosen === 'perimeter').sort((a, b) => b.d.context.parcels - a.d.context.parcels)[0];
  const twin = seamCourt ? rows.filter(x => x.o.kind === 'region' && x.d.chosen === 'perimeter' && regular(x) && seamCourt.o.regions.includes(x.o.id)).sort((a, b) => dist(a, seamCourt.blk.centroid) - dist(b, seamCourt.blk.centroid))[0] : null;
  const seamWall = rows.filter(x => x.o.kind === 'seam' && x.d.chosen === 'streetWall').sort((a, b) => b.d.context.parcels - a.d.context.parcels)[0];
  out.cases = { world: 'seed 6202, Manhattan DNA, G01B + G02B, east drag (-4096, 0) → (-2048, 0)', streetWall: wall && measure(wall), courtyard: court && measure(court), corner: wall && { block: wall.blk.id, corners: measure(wall).corners }, ineligible: inel && measure(inel), seamCourtyard: seamCourt && measure(seamCourt), seamTwinRegionBlock: twin && measure(twin), seamStreetWall: seamWall && measure(seamWall) };
  for (const [k, v] of Object.entries(out.cases)) if (v?.blockId) console.log(`case ${k}: ${v.owner} ${v.blockId} ${v.chosen} @ ${v.centroid.x},${v.centroid.z} cov ${v.before.coverage}→${v.after.coverage} court ${v.before.courtyard?.clearWidthM ?? '-'}→${v.after.courtyard?.clearWidthM ?? '-'} floors ${v.before.floorsMedian}→${v.after.floorsMedian}`);
  // intensify on top of morphology, and undo
  const h0 = s.stateHash(); const ie = s.apply({ from: { x: -4300, z: 100 }, to: { x: -3900, z: 100 } });
  const reg = ie.result.regions.filter(g => g.status === 'regenerated');
  const u = s.undo();
  out.intensifyOnMorphology = { regenerated: reg.map(g => ({ owner: g.chunkId, rule: g.provenance.rule, changed: g.changes.changed.n, floorAreaM2: g.floorAreaM2 })), notSupported: ie.result.regions.filter(g => g.status !== 'regenerated').map(g => [g.chunkId, g.status, g.reason]), undoRestores: u.stateHash === h0 };
  console.log('intensify', JSON.stringify(out.intensifyOnMorphology).slice(0, 600));
}
await writeFile(OUT, JSON.stringify(out, null, 1));
console.log('→', path.relative(root, OUT));
