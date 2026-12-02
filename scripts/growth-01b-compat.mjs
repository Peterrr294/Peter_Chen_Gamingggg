// GROWTH-01B legacy-compatibility battery (read-only). Computes deterministic signatures of shared-generator entry points
// that existing experiments use, under the DEFAULT (legacy) policies. Run once before the shared changes (baseline) and
// again after; the two files must be identical.
//   node scripts/growth-01b-compat.mjs <out-name>   → experiments/directional-growth/evidence/<out-name>.json
import { writeFileSync } from 'node:fs';
import { WorldContext } from '../experiments/city-of-cities/WorldContext.js';
import { studyContext } from '../experiments/hybrid-dual-mobility/hybridGenerator.js';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { networkIntegrityReport } from '../experiments/city-of-cities/NetworkIntegrity.js';

const name = process.argv[2] ?? 'growth-01b-compat';
const out = { task: 'GROWTH-01B compatibility battery', name, multiOrigin: {}, hybrid: null, growth01: {} };
const t0 = Date.now();
// 1. G01 multi-origin world (six DNAs, unchanged WorldContext path): every core chunk's signatures.
for (const seed of [6202, 1009]) {
  const w = new WorldContext({ worldSeed: seed }); w.initialise();
  out.multiOrigin[seed] = Object.fromEntries([...w.chunks.keys()].sort().map(id => { const { chunk } = w.generateChunk(id); return [id, { dna: chunk.cityId, ...chunk.outputs.signatures }]; }));
}
// 2. HYBRID study context (natural network of the HYBRID study cell).
{ const c = studyContext(); out.hybrid = { network: c.terrain && c.cmM ? (await import('../experiments/seed-terrain/NetworkGenerator.js')).generateNetwork(c.terrain.fields, c.terrain.analysis, c.cmM, c.terrain.config, { loops: true }).signature : null }; }
// 3. GROWTH-01 / EXPLORE-01 origin world with growth and the integrity gate (legacy GrowthSession): the five drags.
const D = { east: [-2048, 0], north: [-4096, -2048], south: [-4096, 2048], west: [-5800, 0], diagonal: [-2650, 1450] };
for (const [k, [x, z]] of Object.entries(D)) {
  const s = new GrowthSession(); const r = s.apply({ from: { x: -4096, z: 0 }, to: { x, z } });
  out.growth01[k] = { stateHash: r.stateHashAfter, grown: r.result.grown, attempts: r.result.attempts.map(a => [a.gx, a.gy, a.result, a.obstacle?.reason ?? null]), integrity: networkIntegrityReport(s.world) };
}
out.ms = Date.now() - t0;
writeFileSync(`experiments/directional-growth/evidence/${name}.json`, JSON.stringify(out, null, 1));
console.log(name, 'written', out.ms, 'ms', JSON.stringify(Object.fromEntries(Object.entries(out.growth01).map(([k, v]) => [k, v.stateHash]))));
