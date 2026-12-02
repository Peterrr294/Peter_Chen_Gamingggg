// CITY-02A Terrain Genesis (pure; Node + worker). The world starts as calm ocean; land exists only where versioned emergence
// events have raised it. Terrain is a deterministic function of (World Seed, ordered emergence events): changing the event
// list changes the terrain; nothing is hidden and revealed.
//
//   h(x, z) = seabed(x, z) + (land(x, z) - seabed(x, z)) * M(x, z),   M = max over events of mask_e(x, z)
//   water  <=>  h < 0 (sea level of the shared terrain model)
//
// mask_e is exactly 0 beyond the event's reach (1.15 x radius), so an event cannot change a single sample outside its
// bounded disc; inside its disc it can only raise M (land is never removed by a later event). Undo removes the event.
import { fnv } from '../directional-growth/growthIntent.js';

export const GENESIS_VERSION = 'CITY-02A/terrain-genesis/v1';
// Public genesis parameters (4), each spatial. Design hypotheses, not calibrated.
export const GENESIS = Object.freeze({
  radiusM: 880, // nominal radius of one emergence event
  coastNoise: 0.15, // radial coastline perturbation (+/- share of the radius): reach = radius x (1 + coastNoise)
  shelfShare: 0.25, // outer share of the effective radius over which land falls to the seabed (coastal shelf)
  landReliefM: 3, // amplitude of the gentle land relief above the 2.5 m plateau
});
export const SEABED_M = -7;
export const reachOf = e => e.radiusM * (1 + GENESIS.coastNoise);

// Small deterministic value noise (integer hash, smooth interpolation). Independent of every other generator.
const hash = (seed, i, j) => { let h = (seed * 374761393 + i * 668265263 + j * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; };
const smooth = t => t * t * (3 - 2 * t);
function noise(seed, x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = smooth(x - i), fz = smooth(z - j);
  const a = hash(seed, i, j), b = hash(seed, i + 1, j), c = hash(seed, i, j + 1), d = hash(seed, i + 1, j + 1);
  return (a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz) * 2 - 1;
}
const fbm = (seed, x, z, f, oct = 3) => { let s = 0, a = 1, n = 0; for (let o = 0; o < oct; o++) { s += a * noise(seed + o * 7919, x * f, z * f); n += a; a *= 0.5; f *= 2; } return s / n; };
const clamp01 = v => Math.max(0, Math.min(1, v));

function mask(seed, e, x, z) {
  const dx = x - e.centre.x, dz = z - e.centre.z; const d = Math.hypot(dx, dz); if (d >= reachOf(e)) return 0;
  const ang = Math.atan2(dz, dx); const eSeed = parseInt(e.id.slice(0, 7), 16);
  const wobble = 0.6 * noise(eSeed, Math.cos(ang) * 2.2 + 11, Math.sin(ang) * 2.2 + 5) + 0.4 * noise(eSeed + 3, Math.cos(ang) * 5 + 2, Math.sin(ang) * 5 - 7);
  const R = e.radiusM * (1 + GENESIS.coastNoise * Math.max(-1, Math.min(1, wobble * 1.6)));
  if (d >= R) return 0;
  const inner = R * (1 - GENESIS.shelfShare); if (d <= inner) return 1;
  return smooth(clamp01((R - d) / (R - inner)));
}

// The terrain source passed to terrainOf (via withContinuousTerrain) for this world. `key` identifies the event list.
export function genesisEnvironment(worldSeed, events) {
  const list = Object.freeze([...events]); const s = worldSeed | 0;
  const key = fnv(JSON.stringify({ v: GENESIS_VERSION, worldSeed: s, events: list.map(e => [e.id, e.centre.x, e.centre.z, e.radiusM]) }));
  const seabed = (x, z) => SEABED_M + 1.5 * fbm(s + 101, x, z, 1 / 700);
  const land = (x, z) => 2.5 + GENESIS.landReliefM * (0.5 + 0.5 * fbm(s + 202, x, z, 1 / 520));
  const M = (x, z) => { let m = 0; for (const e of list) { const v = mask(s, e, x, z); if (v > m) m = v; } return m; };
  const elevation = (x, z) => { const m = M(x, z); const b = seabed(x, z); return m === 0 ? b : b + (land(x, z) - b) * m; };
  const point = (x, z) => { const h = elevation(x, z); return { elevation: h, water: h < 0 }; };
  return Object.freeze({ seed: worldSeed, key, version: GENESIS_VERSION, events: list, point, elevation, maskAt: M, waterField: (x, z) => ({ phi: elevation(x, z) }) });
}

// Event identity: a function of the world seed, the ordinal and the spatial parameters (no clock, no randomness).
export function emergenceEvent(worldSeed, ordinal, { centre, radiusM = GENESIS.radiusM, reason, seedId = null }) {
  const body = { version: GENESIS_VERSION, kind: 'emerge', ordinal, seedId, centre: { x: Math.round(centre.x * 10) / 10, z: Math.round(centre.z * 10) / 10 }, radiusM, reason };
  return Object.freeze({ ...body, id: fnv(JSON.stringify({ worldSeed, ...body })) });
}
// Cells whose square intersects the event's reach (the event's bounded footprint).
export function affectedCells(e, size = 1024) {
  const r = reachOf(e); const out = [];
  for (let gx = Math.floor((e.centre.x - r) / size) - 1; gx <= Math.ceil((e.centre.x + r) / size) + 1; gx++) for (let gy = Math.floor((e.centre.z - r) / size) - 1; gy <= Math.ceil((e.centre.z + r) / size) + 1; gy++) {
    const dx = Math.max(Math.abs(e.centre.x - gx * size) - size / 2, 0), dz = Math.max(Math.abs(e.centre.z - gy * size) - size / 2, 0);
    if (Math.hypot(dx, dz) < r) out.push({ gx, gy, clearanceM: Math.round(Math.hypot(dx, dz)) });
  }
  return out;
}
// Land statistics of one cell on a regular grid (exact function samples, default 16 m).
export function landShare(env, gx, gy, step = 16, size = 1024) {
  let land = 0, n = 0; for (let z = gy * size - size / 2 + step / 2; z < gy * size + size / 2; z += step) for (let x = gx * size - size / 2 + step / 2; x < gx * size + size / 2; x += step) { n++; if (!env.point(x, z).water) land++; }
  return land / n;
}
