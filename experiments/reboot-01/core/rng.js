// REBOOT-01 deterministic primitives: integer hashing, seeded streams, value noise. No Math.random anywhere in the core.
export function hash32(...ints) {
  let h = 0x811c9dc5;
  for (const v of ints) { h ^= v | 0; h = Math.imul(h, 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; }
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0;
}
export const hash01 = (...a) => hash32(...a) / 4294967296;
export function stream(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
export function valueNoise(seed, x, z) {
  const ix = Math.floor(x), iz = Math.floor(z); const fx = fade(x - ix), fz = fade(z - iz);
  const a = hash01(seed, ix, iz), b = hash01(seed, ix + 1, iz), c = hash01(seed, ix, iz + 1), d = hash01(seed, ix + 1, iz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
export function fbm(seed, x, z, octaves = 4) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < octaves; o++) { s += amp * valueNoise(seed + o * 1013, x * f, z * f); norm += amp; amp *= 0.5; f *= 2.03; }
  return s / norm;
}
// Streaming FNV-1a over numbers (rounded) and strings, for state signatures.
export class Hasher {
  constructor() { this.h = 0x811c9dc5 >>> 0; }
  int(v) { let x = v | 0; for (let k = 0; k < 4; k++) { this.h ^= x & 255; this.h = Math.imul(this.h, 0x01000193) >>> 0; x >>= 8; } return this; }
  num(v, q = 100) { return this.int(Math.round(v * q)); }
  str(s) { for (let i = 0; i < s.length; i++) { this.h ^= s.charCodeAt(i); this.h = Math.imul(this.h, 0x01000193) >>> 0; } return this; }
  hex() { return (this.h >>> 0).toString(16).padStart(8, '0'); }
}
