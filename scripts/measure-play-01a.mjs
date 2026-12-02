// Fresh Node process: measure the local path separately from world initialization and its existing region generators.
import { writeFile } from 'node:fs/promises';
import { PlaySession } from '../experiments/play-01a/PlaySession.js';
import { within } from '../experiments/play-01a/geometry.js';
const before = process.memoryUsage(); const started = performance.now();
const s = new PlaySession({ worldSeed: 6202, originDNA: 'manhattanGrid' });
const initMs = performance.now() - started; const afterInitialization = process.memoryUsage();
const t = performance.now();
const c = s.index().find(c => s.current.has(c.parcel.id) && s.current.get(c.parcel.id).floorsEstimate < c.maxFloors && within(c.parcel.polygon, c.parcel.holes, c.position));
const indexMs = performance.now() - t; const changes = [];
for (let i = 0; i < 10; i++) {
  const r = s.apply({ interaction: i ? 'pull' : 'touch', gestureId: i ? 'measured-hold' : 'measured-touch', position: c.position, direction: { x: i % 2 ? 1 : -1, z: .25 } });
  if (!r.accepted) throw new Error(r.reason);
  changes.push({ operation: r.operation, hash: r.stateHash, timing: r.timing });
}
const output = { task: 'PLAY-01A fresh-process local computation and memory', testedAt: new Date().toISOString(), node: process.version, worldSeed: 6202, originDNA: 'manhattanGrid', initMs, indexMs, before, afterInitialization, afterTenCommits: process.memoryUsage(), changes, memoryScope: 'Node RSS and JS heap of authoritative generation process; browser main/worker memory are separate', samples: 1 };
await writeFile('experiments/play-01a/evidence/performance.json', JSON.stringify(output, null, 2));
console.log(JSON.stringify({ initMs, indexMs, localMs: changes.map(r => r.timing.totalMs), rssMiB: output.afterTenCommits.rss / 1048576, heapMiB: output.afterTenCommits.heapUsed / 1048576 }));
