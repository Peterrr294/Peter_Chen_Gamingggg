// FUSION-01 preparation: rebuilds the CITY-03B nine-event world (same actions) as a FusionWorld and saves it as
// experiments/fusion-01/evidence/pre-growth-world.json, then grows (-3, 1) once from a Manhattan request as a smoke test.
// Run before scripts/evidence-fusion-01.mjs. Bundled Node, --max-old-space-size=8192.
import { FusionWorld } from '../experiments/fusion-01/FusionWorld.js';
import { writeFileSync, readFileSync } from 'node:fs';
const nine = JSON.parse(readFileSync('experiments/city-03b/evidence/nine-event-history-03b.json', 'utf8')).history;
let t = performance.now(); const w = new FusionWorld({ worldSeed: 6202 });
for (const e of nine) { const { index, id, parentHash, resultHash, detail, ...a } = e; const r = w.apply(a); console.log(a.kind, a.city ?? a.dna ?? a.originId, a.gx ?? '', a.gy ?? '', r.accepted, (r.reason ?? '').slice(0, 200), r.event?.detail?.steward ?? '', JSON.stringify(r.event?.detail?.spatialPolicy?.meanAbsolute ?? '')); }
console.log('world ms', Math.round(performance.now() - t), w.stateHash());
writeFileSync('experiments/fusion-01/evidence/pre-growth-world.json', JSON.stringify(w.export()));
t = performance.now(); const r = w.apply({ kind: 'grow', city: 'manhattanGrid', gx: -3, gy: 1 });
console.log('M -> (-3,1)', r.accepted, (r.reason ?? '').slice(0, 300), Math.round(performance.now() - t), 'ms');
if (r.accepted) { const c = w.world.chunks.get('c_-3_1'); console.log(JSON.stringify({ steward: r.event.detail.steward, fusion: c.outputs.fusion, sig: c.outputs.signatures, counts: c.outputs.counts }).slice(0, 2500)); }
