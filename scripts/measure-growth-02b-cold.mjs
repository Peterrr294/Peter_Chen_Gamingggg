// Fresh-process computation comparison: no session/seam caches shared between policies.
// OS file caches are not flushed. One sample per policy; this is a measurement, not a statistical benchmark.
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const results = [];
for (const geometryPolicy of ['g02a', 'g02b']) {
  const code = `
    import { GrowthSession } from './experiments/directional-growth/GrowthSession.js';
    const t = performance.now();
    const session = new GrowthSession({ worldSeed: 6202, networkPolicy: 'g01b', geometryPolicy: '${geometryPolicy}' });
    const initialized = performance.now();
    const event = session.apply({ from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } });
    console.log(JSON.stringify({ policy: '${geometryPolicy}', initMs: Math.round(initialized - t), eventMs: event.ms, totalMs: Math.round(performance.now() - t), hash: session.stateHash() }));
  `;
  const result = spawnSync(process.execPath, ['--max-old-space-size=8192', '--input-type=module', '-e', code], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', windowsHide: true, timeout: 180000,
  });
  if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr ?? `Child exited ${result.status}`);
  const row = JSON.parse(result.stdout.trim());
  results.push(row); console.log(row);
}
await writeFile(new URL('../experiments/directional-growth/evidence/growth-02b-cold.json', import.meta.url), `${JSON.stringify({ task: 'GROWTH-02B fresh-process computation', testedAt: new Date().toISOString(), node: process.version, worldSeed: 6202, samplesPerPolicy: 1, osCachesFlushed: false, results }, null, 2)}\n`);
