// A City of Cities — P00b-01 continuous world environment (pure data, Node and browser).
//
// One formula over world coordinates (metres), from the world seed only: no chunk, no generation order, no seam. The
// legacy terrain (seed-terrain/TerrainGenerator.js) builds each 1024 m chunk from its own landform template and seed,
// and the world-grid harmonizers repair seams afterwards; a road that plans across space needs one field instead.
// Reused: three.js SimplexNoise, the project's SeededRandom. The fBm / ridged / warp formulas follow TerrainGenerator.js
// (they are module-private there; exporting them would change a legacy module).
//   elevation   continental fBm (coast / sea) + ridged hills on land + detail; a meandering river valley carved by a
//               zero line of a low-frequency noise
//   water       elevation below sea level, or inside the river channel
//   slope       central difference over ± ENV.slopeStepM, degrees
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { SeededRandom } from '../flavor-clash-prototype/world/SeededRandom.js';

// Internal environment constants (design assumptions A; not public parameters).
export const ENV = Object.freeze({
  seaLevelM: 0,
  baseM: 30, continentalM: 70, hillM: 90, detailM: 4, // elevation composition
  continentalFreq: 1 / 6000, hillFreq: 1 / 1800, detailFreq: 1 / 260, warpM: 400, warpFreq: 1 / 3000,
  riverFreq: 1 / 4200, riverHalfWidth: 0.012, riverValleyWidth: 0.09, riverValleyDepthM: 22, // river: |noise| bands
  slopeStepM: 4,
  steepDeg: 30, // land steeper than this is not traversable at all (independent of the road grade parameter)
});

const clamp01 = v => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const noiseOf = (seed, label) => { const r = new SeededRandom(seed, 'p00b-env', label); return new SimplexNoise({ random: () => r.next() }); };
function fbm(noise, x, z, frequency, octaves, gain = 0.5, lacunarity = 2) {
  let sum = 0; let amplitude = 1; let norm = 0;
  for (let o = 0; o < octaves; o += 1) { sum += noise.noise(x * frequency, z * frequency) * amplitude; norm += amplitude; amplitude *= gain; frequency *= lacunarity; }
  return sum / norm;
}
function ridged(noise, x, z, frequency, octaves, offset = 1, gain = 2, lacunarity = 2.1) {
  let sum = 0; let weight = 1; let amplitude = 1; let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    let signal = offset - Math.abs(noise.noise(x * frequency, z * frequency));
    signal *= signal * weight; weight = clamp01(signal * gain);
    sum += signal * amplitude; norm += amplitude; amplitude *= 0.4; frequency *= lacunarity;
  }
  return sum / norm;
}

export function createEnvironment(worldSeed) {
  const n = { base: noiseOf(worldSeed, 'base'), hill: noiseOf(worldSeed, 'hill'), detail: noiseOf(worldSeed, 'detail'), river: noiseOf(worldSeed, 'river'), warp: noiseOf(worldSeed, 'warp') };
  const core = (x, z) => {
    const wx = x + fbm(n.warp, x + 113.7, z - 41.3, ENV.warpFreq, 3) * ENV.warpM;
    const wz = z + fbm(n.warp, x - 271.1, z + 97.9, ENV.warpFreq, 3) * ENV.warpM;
    const c = fbm(n.base, wx, wz, ENV.continentalFreq, 4);
    const land = smoothstep(-0.15, 0.35, c);
    let h = ENV.baseM + ENV.continentalM * c + ENV.hillM * ridged(n.hill, wx, wz, ENV.hillFreq, 4) * land * land + ENV.detailM * fbm(n.detail, x, z, ENV.detailFreq, 3);
    const r = Math.abs(fbm(n.river, wx, wz, ENV.riverFreq, 3));
    h -= ENV.riverValleyDepthM * (1 - smoothstep(0, ENV.riverValleyWidth, r)) * land;
    return { h, r };
  };
  const elevation = (x, z) => core(x, z).h;
  const isWater = (x, z) => { const { h, r } = core(x, z); return h < ENV.seaLevelM || r < ENV.riverHalfWidth; };
  const point = (x, z) => { const { h, r } = core(x, z); return { elevation: h, water: h < ENV.seaLevelM || r < ENV.riverHalfWidth }; }; // one evaluation (road profiles)
  const slopeDeg = (x, z) => {
    const d = ENV.slopeStepM;
    const gx = (elevation(x + d, z) - elevation(x - d, z)) / (2 * d); const gz = (elevation(x, z + d) - elevation(x, z - d)) / (2 * d);
    return (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI;
  };
  const sample = (x, z) => {
    const { h, r } = core(x, z);
    const water = h < ENV.seaLevelM || r < ENV.riverHalfWidth;
    const slope = water ? 0 : slopeDeg(x, z);
    const constraint = water ? (h < ENV.seaLevelM ? 'sea' : 'river') : slope > ENV.steepDeg ? 'steep' : 'land';
    return { x, z, elevation: h, slopeDeg: slope, water, constraint, traversable: constraint === 'land' };
  };
  // HYBRID-CORE-01 (additive, read-only): the continuous quantities behind `water`, so geometry code can draw and test the
  // true water boundary instead of 4 m samples. phi < 0 ⇔ water, with exactly the same rule as isWater / sample / point
  // (min of the two terms is negative ⇔ one of them is). riverPhiScaleM only scales the river term to ~metres near its zero
  // line; it does not move the zero line.
  const waterField = (x, z) => { const { h, r } = core(x, z); const sea = h - ENV.seaLevelM; const river = (r - ENV.riverHalfWidth) * RIVER_PHI_SCALE_M; return { elevation: h, phi: Math.min(sea, river), source: sea < 0 ? 'sea' : r < ENV.riverHalfWidth ? 'river' : 'land', sea, river }; };
  return { worldSeed, elevation, isWater, slopeDeg, sample, point, waterField };
}

// River term scale for waterField.phi: 1 / |grad r| near the zero line, in metres (3-octave fBm at riverFreq, gradient ≈ 1.5 × riverFreq).
export const RIVER_PHI_SCALE_M = 1 / (1.5 * ENV.riverFreq);

// sampleEnvironment(x, z, worldSeed): the public query. Environments are cached per seed (pure, so the cache cannot
// change a result).
const cache = new Map();
export function sampleEnvironment(x, z, worldSeed) {
  if (!cache.has(worldSeed)) cache.set(worldSeed, createEnvironment(worldSeed));
  return cache.get(worldSeed).sample(x, z);
}

// sampleWaterField(x, z, worldSeed): the continuous water field (HYBRID-CORE-01): { elevation, phi, source, sea, river };
// phi < 0 ⇔ sampleEnvironment(...).water.
export function sampleWaterField(x, z, worldSeed) {
  if (!cache.has(worldSeed)) cache.set(worldSeed, createEnvironment(worldSeed));
  return cache.get(worldSeed).waterField(x, z);
}
