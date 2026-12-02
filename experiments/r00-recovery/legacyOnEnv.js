// A City of Cities — R00 diagnostic adapter (pure data; Node and browser). Runs the UNCHANGED legacy single-chunk
// chain (world-grid generateRawLayer → generateTerrainLayer → generateCityLayer: City Match override → network strategy
// → blocks → parcels → buildings) on one 1024 m chunk whose height and water come from the P-Series continuous
// environment instead of the landform template. Only the two surface arrays are replaced (the legacy layer accepts
// them as surfaceData); every legacy rule, DNA override and generator runs as written. Purpose: compare legacy city
// morphology and the P-Series road-front growth on the same terrain, at the same place.
import { createEnvironment } from '../p00b-road-front/environment.js';
import { generateCityLayer, generateRawLayer, generateTerrainLayer } from '../world-grid/WorldGrid.js';
import { TRANSITION } from '../seed-terrain/config.js';

export function legacyChunkOnEnv(worldSeed, centre, dnaId) {
  const env = createEnvironment(worldSeed);
  const world = { variation: 0.5, transitionWidth: TRANSITION.initial };
  const slot = { chunkId: `r00:${worldSeed}:${centre.x}:${centre.z}`, landform: 'plain', terrainSeed: worldSeed, worldOrigin: { x: centre.x, z: centre.z }, cityId: dnaId };
  const raw = generateRawLayer(world, slot); const g = raw.chunk.grid; // 257 × 257 samples, 4 m, centred on worldOrigin
  const n = g.columns * g.columns; const height = new Float32Array(n); const waterSurface = new Float32Array(n).fill(NaN);
  for (let r = 0; r < g.columns; r += 1) for (let c = 0; c < g.columns; c += 1) { const p = env.point(g.originX - g.size / 2 + c * g.spacing, g.originZ - g.size / 2 + r * g.spacing); height[r * g.columns + c] = p.elevation; if (p.water) waterSurface[r * g.columns + c] = p.elevation + 1; }
  const terrain = generateTerrainLayer(world, slot, raw, { height, waterSurface }, `${slot.chunkId}|env`);
  const city = generateCityLayer(world, slot, terrain);
  return { worldSeed, centre, dnaId, env, terrain, city };
}
