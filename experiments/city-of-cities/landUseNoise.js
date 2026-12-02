// TWIN-05: smooth value noise in world metres (bilinear, smoothstep), 0..1. Seeded by the world seed; the same world point
// gives the same value in every chunk, so the local variation is continuous across chunk edges.
const hash = (a, b, s) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

export function worldNoise(x, z, seed, scale) {
  const fx = x / scale; const fz = z / scale; const ix = Math.floor(fx); const iz = Math.floor(fz); const tx = fx - ix; const tz = fz - iz;
  const s = t => t * t * (3 - 2 * t); const a = hash(ix, iz, seed); const b = hash(ix + 1, iz, seed); const c = hash(ix, iz + 1, seed); const d = hash(ix + 1, iz + 1, seed);
  return (a * (1 - s(tx)) + b * s(tx)) * (1 - s(tz)) + (c * (1 - s(tx)) + d * s(tx)) * s(tz);
}
