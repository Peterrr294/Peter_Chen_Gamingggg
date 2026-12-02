// GROWTH-01D seam evidence over three seeds (read-only on shared modules). Writes
// experiments/directional-growth/evidence/growth-01d-evidence.json.
//   node --max-old-space-size=8192 scripts/evidence-growth-01d.mjs
import { writeFileSync } from 'node:fs';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { checkSeam } from './growth-01d-checks.mjs';

const O = { x: -4096, z: 0 }; const D = { east: { x: 2048, z: 0 }, south: { x: 0, z: 2048 }, north: { x: 0, z: -2048 }, diagonal: { x: 1446, z: 1450 } };
const runs = [{ seed: 6202, drags: ['east', 'south', 'north'] }, { seed: 6202, drags: ['diagonal'] }, { seed: 1009, drags: ['east', 'south', 'diagonal'] }, { seed: 4242, drags: ['east', 'south', 'diagonal'] }];
const out = { task: 'GROWTH-01D seam evidence', policy: { network: 'g01b', geometry: 'g01d' }, worlds: [] };
const r1 = v => Math.round(v * 10) / 10;
for (const run of runs) {
  const s = new GrowthSession({ worldSeed: run.seed, networkPolicy: 'g01b', geometryPolicy: 'g01d' });
  const o = [...s.world.chunks.values()][0]; const c = { x: o.worldCoordinate.gx * 1024, z: o.worldCoordinate.gy * 1024 };
  const events = [];
  for (const name of run.drags) { const t0 = Date.now(); const e = s.apply({ from: c, to: { x: c.x + D[name].x, z: c.z + D[name].z } }); events.push({ drag: name, ms: Date.now() - t0, grown: e.result.grown ?? [], seams: (e.result.seams ?? []).map(x => ({ edge: x.edge, status: x.status, reason: x.reason ?? null, ms: x.ms, metrics: x.metrics ? { ...x.metrics, blocks: x.metrics.blocks.length, blockAreas: x.metrics.blocks.map(b => b.areaM2), areaDiffPctMax: Math.max(...x.metrics.blocks.map(b => b.areaDiffPct)) } : null, refusedBlocks: (x.blocks ?? []).filter(b => b.status === 'refused').map(b => ({ reason: b.reason, area: b.area, at: b.at })), boundaries: (x.boundaries ?? []).map(b => ({ region: b.region, reason: b.reason, area: b.area, at: b.at })), mappingSample: (x.mapping ?? []).slice(0, 3) })) }); }
  const checks = [...s.seams.values()].map(sm => checkSeam(s, sm));
  // G01C edge lots left after healing (shallow < 16 m or narrow < 6 m touching a region edge), with what is across that edge
  const leftovers = [];
  for (const [id, L] of s.layers) {
    const g = (L.worldTerrain ?? L.terrain).fields.grid; const h = g.size / 2; const ch = s.world.chunks.get(id);
    const side = v => (Math.abs(v.x - (g.originX - h)) < 2 ? 'minX' : Math.abs(v.x - (g.originX + h)) < 2 ? 'maxX' : Math.abs(v.z - (g.originZ - h)) < 2 ? 'minZ' : Math.abs(v.z - (g.originZ + h)) < 2 ? 'maxZ' : null);
    const width = p => 2 * p.area / p.polygon.reduce((a, v, i) => a + Math.hypot(p.polygon[(i + 1) % p.polygon.length].x - v.x, p.polygon[(i + 1) % p.polygon.length].z - v.z), 0);
    for (const p of s.parcelsOf(id).parcels) { const sides = [...new Set(p.polygon.map(side).filter(Boolean))]; if (!sides.length || !((p.depth ?? 99) < 16 || width(p) < 6)) continue;
      const nb = sides.map(sd => { const d = { minX: [-1, 0], maxX: [1, 0], minZ: [0, -1], maxZ: [0, 1] }[sd]; const n = s.world.chunkAt(ch.worldCoordinate.gx + d[0], ch.worldCoordinate.gy + d[1]); return `${sd}:${n?.chunkId ?? 'empty'}`; });
      leftovers.push({ region: id, origin: id === o.chunkId, parcel: p.id, depthM: r1(p.depth ?? 0), widthM: r1(width(p)), areaM2: r1(p.area), frontageM: r1(p.frontageLength), type: p.frontageType, edges: nb, regionEdgeRearM: p.regionEdgeRearM ?? null, at: { x: r1(p.polygon[0].x), z: r1(p.polygon[0].z) } }); }
  }
  out.worlds.push({ seed: run.seed, drags: run.drags, origin: o.chunkId, regions: [...s.world.chunks.keys()].sort(), dna: [...new Set([...s.layers.values()].map(L => L.city.cityMatch.selectedDNA.id))], localDNA: [...s.world.chunks.values()].map(ch => [ch.chunkId, ch.generationParameters.growthContext?.localDNA?.weights ?? 'origin']), stateHash: s.stateHash(), events, checks, leftovers });
  console.log(`seed ${run.seed} [${run.drags}] hash ${s.stateHash()} seams ${s.seams.size}`);
  for (const e of events) for (const x of e.seams) console.log(`  ${e.drag} ${x.edge} ${x.status} ${x.reason ?? ''} ${x.metrics ? `blocks ${x.metrics.blocks} parcels ${x.metrics.parcelsBefore}->${x.metrics.parcelsAfter} bld ${x.metrics.buildingsBefore}->${x.metrics.buildingsAfter} reserve ${x.metrics.reserveAreaBeforeM2} m2 refused ${x.refusedBlocks.length} boundaries ${x.boundaries.length}` : ''} ${x.ms}ms`);
  for (const k of checks) console.log(`  check ${k.seamId} ok=${k.ok} ${k.ok ? '' : JSON.stringify(k)}`);
  console.log(`  leftovers ${leftovers.length}: ${JSON.stringify(leftovers.slice(0, 6).map(l => [l.region, l.depthM, l.widthM, l.edges, l.origin]))}`);
}
writeFileSync('experiments/directional-growth/evidence/growth-01d-evidence.json', JSON.stringify(out, null, 1));
