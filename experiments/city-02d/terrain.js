// CITY-02D origin-first terrain (pure; Node + worker). Latent terrain = the World Seed's continuous terrain
// (p00b environment), never an obstacle to planting. Founding a city commits a versioned terrain event that conditions the
// terrain around its origin chunk for its DNA, through the same function for every DNA:
//
//   m(p)      = conditioning mask: 1 over the origin chunk and 100 m beyond it, smoothly 0 at 480 m beyond (square, grid
//               aligned: no island silhouette), multiplied by a taper that is exactly 0 inside every chunk committed before
//               the event and reaches 1 at 160 m from it (committed terrain and its edges are hard constraints);
//   elevation = lerp(latent, max(plateau, plateau + 0.3 * (latent - plateau)), m)   (low land raised to the plateau,
//               high land flattened by 70 %; plateau = latent elevation at the anchor, at least 1.5 m);
//   water     = latent water-field phi + dryM * m < 0  or  (dna.canals and m > 0.55 and canal(p))
//               dryM is computed once per event from the latent terrain of the origin chunk: the smallest lift (>= minDryM)
//               that leaves the DNA's land target AND the origin anchor dry (Manhattan 80 %, Venice 70 % before its canals). The deepest water
//               stays water, so a chunk is never simply filled solid; Venice adds deterministic canals inside its core
//               (their width is chosen per event so canals cover 14 % of the core).
// Events apply in order; outside a mask (m = 0) every sample is exactly the latent or previous value.
import { createEnvironment } from '../p00b-road-front/environment.js';
import { fnv } from '../directional-growth/growthIntent.js';

export const TERRAIN_VERSION = 'CITY-02D/origin-terrain/v1';
export const CELL_M = 1024;
export const GENESIS = Object.freeze({ fullBeyondM: 100, fadeBeyondM: 480, committedTaperM: 160, flatten: 0.7, plateauMinM: 1.5,
  dna: Object.freeze({ manhattanGrid: Object.freeze({ minDryM: 4, landTarget: 0.8, canals: false }), veniceWaterNetwork: Object.freeze({ minDryM: 3, landTarget: 0.7, canals: true, canalShare: 0.14, minCanalWidth: 0.05, canalFreq: 1 / 260 }) }) });
export const reachM = CELL_M / 2 + GENESIS.fadeBeyondM; // Chebyshev reach of an event from its chunk centre
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (s, i, j) => { let h = (s * 374761393 + i * 668265263 + j * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; };
const vnoise = (s, x, z) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); const a = hash(s, i, j), b = hash(s, i + 1, j), c = hash(s, i, j + 1), d = hash(s, i + 1, j + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; };

// Venice canal pattern of one event: deterministic noise keyed by World Seed and origin chunk; its width is chosen per event
// so that canals cover canalShare of the core (water organisation guaranteed on any latent terrain, never a solid fill).
export function canalNoise(worldSeed, gx, gy, x, z) { const p = GENESIS.dna.veniceWaterNetwork; const k = (worldSeed * 7919 + gx * 104729 + gy * 1299709) | 0; return vnoise(k, x * p.canalFreq, z * p.canalFreq) * 0.7 + vnoise(k + 17, x * p.canalFreq * 2.1, z * p.canalFreq * 2.1) * 0.3; }
export function canalWidthFor(worldSeed, gx, gy) { const p = GENESIS.dna.veniceWaterNetwork; const v = []; for (let z = gy * CELL_M - 496; z < gy * CELL_M + 512; z += 32) for (let x = gx * CELL_M - 496; x < gx * CELL_M + 512; x += 32) v.push(Math.abs(canalNoise(worldSeed, gx, gy, x, z))); v.sort((a, b) => a - b); return Math.round(Math.max(p.minCanalWidth, v[Math.floor(p.canalShare * v.length)]) * 1e4) / 1e4; }
export function dryLiftFor(latent, dna, gx, gy) { const rule = GENESIS.dna[dna]; const phis = []; for (let z = gy * CELL_M - 496; z < gy * CELL_M + 512; z += 32) for (let x = gx * CELL_M - 496; x < gx * CELL_M + 512; x += 32) phis.push(latent.waterField(x, z).phi); phis.sort((a, b) => a - b); const q = phis[Math.floor((1 - rule.landTarget) * phis.length)]; const anchor = latent.waterField(gx * CELL_M, gy * CELL_M).phi; return Math.round(Math.max(rule.minDryM, -q + 0.25, -anchor + 0.25) * 100) / 100; } // the anchor itself must become dry
export function terrainEvent(worldSeed, ordinal, { originId, dna, gx, gy, committed, dryM }) {
  const canalWidth = GENESIS.dna[dna].canals ? canalWidthFor(worldSeed, gx, gy) : null;
  const body = { version: TERRAIN_VERSION, kind: 'genesis', ordinal, originId, dna, chunk: { gx, gy }, dryM, canalWidth, committed: committed.map(c => [c.gx, c.gy]).sort((a, b) => a[0] - b[0] || a[1] - b[1]) };
  return Object.freeze({ ...body, id: fnv(JSON.stringify({ worldSeed, ...body })) });
}
// Cells an event can touch (Chebyshev reach from its chunk centre), each with its clearance.
export function footprint(e) { const out = []; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) out.push({ gx: e.chunk.gx + dx, gy: e.chunk.gy + dz }); return out; } // reach 992 m < 1.5 chunks

export function originTerrain(worldSeed, events) {
  const latent = createEnvironment(worldSeed); const list = Object.freeze([...events]); const s = worldSeed | 0;
  const key = fnv(JSON.stringify({ v: TERRAIN_VERSION, worldSeed: s, events: list.map(e => e.id) }));
  const plateau = new Map(); for (const e of list) plateau.set(e.id, Math.max(GENESIS.plateauMinM, latent.point(e.chunk.gx * CELL_M, e.chunk.gy * CELL_M).elevation));
  const maskOf = (e, x, z) => {
    const dx = Math.abs(x - e.chunk.gx * CELL_M) - CELL_M / 2, dz = Math.abs(z - e.chunk.gy * CELL_M) - CELL_M / 2; const d = Math.max(dx, dz, 0);
    let m = 1 - smooth(GENESIS.fullBeyondM, GENESIS.fadeBeyondM, d); if (m <= 0) return 0;
    for (const [cx, cz] of e.committed) { const ex = Math.abs(x - cx * CELL_M) - CELL_M / 2, ez = Math.abs(z - cz * CELL_M) - CELL_M / 2; const c = Math.hypot(Math.max(ex, 0), Math.max(ez, 0)); if (ex <= 0 && ez <= 0) return 0; m *= smooth(0, GENESIS.committedTaperM, c); if (m <= 0) return 0; }
    return m;
  };
  const canal = (e, x, z) => Math.abs(canalNoise(worldSeed, e.chunk.gx, e.chunk.gy, x, z)) < e.canalWidth;
  const point = (x, z) => {
    let h = latent.point(x, z).elevation; let phi = latent.waterField(x, z).phi; let canalWater = false; let touched = false;
    for (const e of list) {
      const m = maskOf(e, x, z); if (m === 0) continue; touched = true; const P = plateau.get(e.id); const rule = GENESIS.dna[e.dna];
      h = h + (Math.max(P, P + (1 - GENESIS.flatten) * (h - P)) - h) * m; phi = phi + e.dryM * m;
      if (rule.canals && m > 0.55 && canal(e, x, z)) canalWater = true;
    }
    if (!touched) return latent.point(x, z);
    return { elevation: h, water: phi < 0 || canalWater };
  };
  return Object.freeze({ seed: worldSeed, key, version: TERRAIN_VERSION, events: list, point, maskAt: (x, z) => list.reduce((m, e) => Math.max(m, maskOf(e, x, z)), 0), waterField: (x, z) => ({ phi: point(x, z).water ? -1 : 1 }), latent });
}
