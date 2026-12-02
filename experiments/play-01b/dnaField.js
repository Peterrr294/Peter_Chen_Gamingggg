import { fnv } from '../directional-growth/growthIntent.js';
export const VERSION = 'PLAY-01B/v1';
export const PROTOTYPES = Object.freeze({ manhattanGrid: 'manhattan', veniceWaterNetwork: 'venice' });
export function source(dna, gx, gy, seed) {
  const n = parseInt(fnv(`${seed}:${dna}:source`), 16);
  return Object.freeze({ dna, prototype: PROTOTYPES[dna], x: gx * 1024 + 37 + n % 113, z: gy * 1024 - 61 - (n >>> 8) % 107, radiusM: 650 });
}
// Log-normalized radial influences are functions of world coordinates, never cell-local offsets or pixel colours.
export function dnaField(sources) {
  return Object.freeze({ version: 'spatial-dna/v1', sources,
    at(x, z) {
      const rows = sources.map(s => ({ s, score: -((x - s.x) ** 2 + (z - s.z) ** 2) / (2 * s.radiusM ** 2) }));
      const max = Math.max(...rows.map(r => r.score)); const sum = rows.reduce((n, r) => n + Math.exp(r.score - max), 0);
      const weights = Object.fromEntries(rows.map(r => [r.s.prototype, Math.exp(r.score - max) / sum]));
      const best = [...rows].sort((a, b) => b.score - a.score || a.s.dna.localeCompare(b.s.dna))[0];
      return { weights, dominantPrototype: best.s.prototype, engineDNA: best.s.dna };
    },
  });
}
