// A City of Cities — TWIN-01 Manhattan x Fez showcase: builds the saved World State the showcase entry loads.
// Usage: node --max-old-space-size=8192 scripts/build-twin-showcase.mjs [--bridges]
// --bridges (TWIN-04): the same run with entryBridges on (an organic newcomer may bridge a river to a cross-city gate), saved
// as a separate file; the TWIN-01 file is not touched.
// Reproducible: the same seed, origins (existing placement rule), scheduler and parameters always give the same file.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
export const TWIN = Object.freeze({
  worldSeed: 6202, cities: ['manhattanGrid', 'fezOrganicCore'], steps: 34,
  // The existing growing world (?world=growing): road fronts, 6 % ramps, junction ramps, continuous terrain, network
  // integrity gate, G03c-02 inter-city joins; no boundary transition band.
  options: { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true, interCity: true },
  stages: { before: 22, contact: 27, after: 34 }, // nearest two cells / first shared edge / second Fez contact (seed 6202 run)
});
const BRIDGES = process.argv.includes('--bridges'); const FRONTIER = process.argv.includes('--frontier'); const GRID_GATES = process.argv.includes('--grid-gates'); const PORTS = process.argv.includes('--frontier-ports'); // TWIN-06: --bridges --frontier; TWIN-07: --grid-gates
const SEED = Number(process.argv.find(a => a.startsWith('--seed='))?.slice(7)) || TWIN.worldSeed; const STEPS = Number(process.argv.find(a => a.startsWith('--steps='))?.slice(8)) || TWIN.steps;
const t0 = Date.now();
const w = new WorldContext({ worldSeed: SEED, terrainSource: 'continuous' }); w.initialise(TWIN.cities); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
const g = new WorldGrowthController(w, { ...TWIN.options, ...(BRIDGES ? { entryBridges: true } : {}), ...(FRONTIER ? { frontier: true } : {}), ...(GRID_GATES ? { gridGates: true } : {}), ...(PORTS ? { frontierPorts: true } : {}), cities: TWIN.cities });
let stalled = null; for (let i = 0; i < STEPS; i += 1) { const r = g.step(); if (r.stalled) { stalled = { step: i + 1, reason: w.growth.stalled.reason }; if (!FRONTIER) throw new Error(`stalled at step ${i + 1}: ${w.growth.stalled.reason}`); break; } } // TWIN-06: other seeds record a stall
// TWIN-06: stages from the actual run (first shared Manhattan–Fez edge, five steps before it, the last step).
const contactStep = (() => { for (const e of w.growth.history) { const c = w.chunks.get(e.newChunkId); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = w.chunkAt(c.worldCoordinate.gx + dx, c.worldCoordinate.gy + dy); if (n && n.cityId !== c.cityId && n.growthStep <= e.step) return e.step; } } return null; })();
const stages = FRONTIER ? { before: Math.max(1, (contactStep ?? w.growth.step) - 5), contact: contactStep ?? w.growth.step, after: w.growth.step } : TWIN.stages;
const saved = { ...w.serialise(), showcase: { id: FRONTIER && GRID_GATES ? 'twin-07-manhattan-fez' : FRONTIER ? 'twin-06-manhattan-fez' : BRIDGES ? 'twin-04-manhattan-fez' : 'twin-01-manhattan-fez', ...TWIN, worldSeed: SEED, steps: STEPS, ...(BRIDGES || FRONTIER ? { options: { ...TWIN.options, ...(BRIDGES ? { entryBridges: true } : {}), ...(FRONTIER ? { frontier: true } : {}), ...(GRID_GATES ? { gridGates: true } : {}), ...(PORTS ? { frontierPorts: true } : {}) } } : {}), ...(stalled ? { stalled } : {}), stages, steps: w.growth.step, builtAt: new Date().toISOString(), buildS: Math.round((Date.now() - t0) / 1000) } };
await mkdir(path.join(root, 'experiments/city-of-cities/showcase'), { recursive: true });
const OUT = process.argv.find(a => a.startsWith('--out='))?.slice(6); // evaluation runs: write outside the showcase folder
const file = OUT ? path.resolve(OUT) : path.join(root, `experiments/city-of-cities/showcase/${FRONTIER && GRID_GATES ? 'twin-07' : FRONTIER ? 'twin-06' : BRIDGES ? 'twin-04' : 'twin-01'}-manhattan-fez-${SEED}.json`);
await writeFile(file, `${JSON.stringify(saved)}\n`);
console.log(`saved ${path.relative(root, file)}: ${w.chunks.size} chunks, step ${w.growth.step}, ${Math.round((Date.now() - t0) / 1000)} s`);
