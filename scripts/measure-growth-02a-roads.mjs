// GROWTH-02A road-geometry measurement (read-only). Classifies every road segment against the region's grid frame and
// the world frame, under G01E and G02A, for several worlds. Writes experiments/directional-growth/evidence/growth-02a-roads.json.
//   node --max-old-space-size=8192 --expose-gc scripts/measure-growth-02a-roads.mjs
import { writeFileSync } from 'node:fs';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { generateNetwork, withGridPolicy } from '../experiments/seed-terrain/NetworkGenerator.js';
import { studyContext } from '../experiments/hybrid-dual-mobility/hybridGenerator.js';

const r3 = v => Math.round(v * 1000) / 1000;
const d90 = a => { const x = ((a % 90) + 90) % 90; return Math.min(x, 90 - x); };
const CLASS = src => (/^grid-line$/.test(src) ? 'primary/secondary grid' : /grid-line \(truncated\)/.test(src) ? 'grid (truncated by terrain or water)' : /over water/.test(src) ? 'grid bridge candidate' : /connector/.test(src) ? 'adaptive connector' : 'other');
const D = { east: { x: 2048, z: 0 }, south: { x: 0, z: 2048 }, north: { x: 0, z: -2048 } };

function measure(s) {
  const regions = [];
  for (const [id, L] of [...s.layers].sort()) {
    const net = L.city.network; const axis = net.grid?.axisDeg ?? net.orientation?.axisDeg ?? 0; const cls = {};
    let kinks = 0;
    for (const e of net.edges.filter(x => x.kind !== 'canal')) {
      const k = CLASS(e.source ?? ''); cls[k] ??= { edges: 0, lengthM: 0, devGridW: 0, devGridMax: 0, devWorldW: 0, deviatingLengthM: 0 };
      if (/grid/.test(k) && e.points.length > 2) kinks += 1;
      cls[k].edges += 1;
      for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.5) continue; const brg = Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI; const dg = d90(brg - axis); const dw = d90(brg); const c = cls[k]; c.lengthM += l; c.devGridW += l * dg; c.devGridMax = Math.max(c.devGridMax, dg); c.devWorldW += l * dw; if (dg > 0.1) c.deviatingLengthM += l; }
    }
    for (const c of Object.values(cls)) { c.meanDevFromGridDeg = r3(c.devGridW / c.lengthM); c.meanDevFromWorldFrameDeg = r3(c.devWorldW / c.lengthM); c.devGridMax = r3(c.devGridMax); c.lengthM = Math.round(c.lengthM); c.deviatingLengthM = Math.round(c.deviatingLengthM); delete c.devGridW; delete c.devWorldW; }
    // lots on the region edge: rectangularity in the grid frame (area / grid-aligned bounding box) — wedges taper along the edge
    const g = (L.worldTerrain ?? L.terrain).fields.grid; const h = g.size / 2; const t = axis * Math.PI / 180; const u = { x: Math.cos(t), z: Math.sin(t) }; const v = { x: -u.z, z: u.x };
    const onEdge = p => p.polygon.some(q => Math.min(q.x - (g.originX - h), g.originX + h - q.x, q.z - (g.originZ - h), g.originZ + h - q.z) < 2);
    const rect = p => { const a = p.polygon.map(q => q.x * u.x + q.z * u.z); const b = p.polygon.map(q => q.x * v.x + q.z * v.z); return p.area / ((Math.max(...a) - Math.min(...a)) * (Math.max(...b) - Math.min(...b))); };
    const edgeLots = s.parcelsOf(id).parcels.filter(onEdge); const wedges = edgeLots.filter(p => rect(p) < 0.85);
    const strips = (L.city.parcels.residuals ?? []).filter(r => /region-edge strip/.test(r.reason));
    const deadEnds = (() => { const deg = new Map(); for (const e of net.edges.filter(x => x.kind !== 'canal')) { deg.set(e.from, (deg.get(e.from) ?? 0) + 1); deg.set(e.to, (deg.get(e.to) ?? 0) + 1); } return net.nodes.filter(n => deg.get(n.id) === 1 && !n.onBoundary).length; })();
    regions.push({ id, axisDeg: r3(axis), axisSource: net.orientation?.source ?? null, snappedFromDeg: net.orientation?.snappedFromDeg ?? null, streetToRegionEdgeDeg: r3(d90(axis)), spacing: net.grid ? [net.grid.primarySpacing, net.grid.secondarySpacing] : null, classes: cls, gridKinks: kinks, edgeLots: edgeLots.length, wedgeLots: wedges.length, regionEdgeStrips: strips.length, deadEnds, signatures: s.world.chunks.get(id).outputs.signatures });
  }
  return regions;
}
const runs = [{ seed: 6202, drags: ['east', 'south', 'north'] }, { seed: 1009, drags: ['east'] }, { seed: 4242, drags: ['east'] }, { seed: 777, drags: ['east'] }];
const out = { task: 'GROWTH-02A road geometry', worlds: [] };
for (const r of runs) for (const geometryPolicy of ['g01e', 'g02a']) {
  const s = new GrowthSession({ worldSeed: r.seed, networkPolicy: 'g01b', geometryPolicy }); const o = [...s.world.chunks.values()][0]; const c = { x: o.worldCoordinate.gx * 1024, z: o.worldCoordinate.gy * 1024 };
  const events = r.drags.map(n => { const t0 = Date.now(); const e = s.apply({ from: c, to: { x: c.x + D[n].x, z: c.z + D[n].z } }); return { drag: n, ms: Date.now() - t0, grown: e.result.grown, refused: e.result.attempts.filter(a => a.result === 'refused').map(a => [a.gx, a.gy, a.obstacle?.reason]), integrity: e.result.attempts.filter(a => a.result === 'grown').map(a => [a.chunkId, a.integrity?.result]), seams: (e.result.seams ?? []).map(x => [x.edge, x.status, x.metrics?.blocks?.length ?? 0]) }; });
  out.worlds.push({ seed: r.seed, geometryPolicy, hash: s.stateHash(), events, regions: measure(s) });
  const w = out.worlds.at(-1); console.log(`seed ${r.seed} ${geometryPolicy} hash ${w.hash} axis ${w.regions.map(x => `${x.id}:${x.axisDeg}`).join(' ')} wedges ${w.regions.reduce((t, x) => t + x.wedgeLots, 0)} strips ${w.regions.reduce((t, x) => t + x.regionEdgeStrips, 0)} seams ${JSON.stringify(events.flatMap(e => e.seams))}`);
  globalThis.gc?.();
}
// non-Manhattan reference: the Venice network of the HYBRID study cell is not a grid strategy; the policy must not change it
const c = studyContext(); const t = c.terrain; const v0 = generateNetwork(t.fields, t.analysis, c.cmV, t.config, { loops: true }).signature; const v1 = withGridPolicy('G02A', () => generateNetwork(t.fields, t.analysis, c.cmV, t.config, { loops: true })).signature;
out.venice = { dna: c.cmV.selectedDNA.id, legacy: v0, g02a: v1, identical: v0 === v1 };
console.log('venice reference identical:', out.venice.identical);
writeFileSync('experiments/directional-growth/evidence/growth-02a-roads.json', JSON.stringify(out, null, 1));
