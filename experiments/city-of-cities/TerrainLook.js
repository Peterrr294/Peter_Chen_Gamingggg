// A City of Cities — TWIN-02 landscape look of the terrain (render only; heights, water and every signature unchanged).
// Recolours a chunk terrain mesh from its own fields so river banks, slopes and the city edge read under the scene light:
//   absolute height bands (lowland -> upland), slope toward rock (bare above BARE_DEG), wet banks near water, and a
//   soft hillshade from the terrain normal. Every term is a function of world data, so colours continue across chunks.
// It replaces the analysis colours of the 'classes' view (buildable / steep / pink transition band) in the showcase only.
import * as THREE from 'three';

export const LOOK = Object.freeze({ bankM: 40, rockFromDeg: 12, rockFullDeg: 32, bareDeg: 35, lowM: -10, highM: 140, sun: [-0.45, 0.8, -0.4] });
const C = { low: new THREE.Color('#86b26d'), high: new THREE.Color('#a3a46b'), bank: new THREE.Color('#4e8a55'), rock: new THREE.Color('#9b8768'), bare: new THREE.Color('#8b7d6c'), bed: new THREE.Color('#2f6f86') };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Distance to water in metres on the field grid (4-neighbour BFS, capped).
export function waterDistance(fields, capM) {
  const { columns, spacing } = fields.grid; const n = fields.height.length; const cap = Math.ceil(capM / spacing); const d = new Int16Array(n).fill(cap + 1); const q = new Int32Array(n); let h = 0; let t = 0;
  for (let i = 0; i < n; i += 1) if (fields.waterMask[i]) { d[i] = 0; q[t++] = i; }
  while (h < t) { const i = q[h++]; if (d[i] >= cap) continue; const r = Math.floor(i / columns); const c = i % columns; for (const j of [c > 0 ? i - 1 : -1, c < columns - 1 ? i + 1 : -1, r > 0 ? i - columns : -1, r < columns - 1 ? i + columns : -1]) if (j >= 0 && d[j] > d[i] + 1) { d[j] = d[i] + 1; q[t++] = j; } }
  return i => Math.min(capM, d[i] * spacing);
}

export function applyLandscape(geometry, fields) {
  const { columns, spacing } = fields.grid; const colors = geometry.attributes.color; const dw = waterDistance(fields, LOOK.bankM);
  const sun = new THREE.Vector3(...LOOK.sun).normalize(); const nrm = new THREE.Vector3(); const c = new THREE.Color();
  for (let i = 0; i < fields.height.length; i += 1) {
    if (fields.waterMask[i]) { c.copy(C.bed); colors.setXYZ(i, c.r, c.g, c.b); continue; }
    const r = Math.floor(i / columns); const k = i % columns; const h = fields.height[i]; const s = fields.slope[i];
    c.copy(C.low).lerp(C.high, smooth(LOOK.lowM, LOOK.highM, h));
    c.lerp(C.bank, 0.75 * (1 - dw(i) / LOOK.bankM));
    c.lerp(C.rock, smooth(LOOK.rockFromDeg, LOOK.rockFullDeg, s)); if (s > LOOK.bareDeg) c.lerp(C.bare, 0.6);
    const hx = fields.height[r * columns + Math.min(columns - 1, k + 1)] - fields.height[r * columns + Math.max(0, k - 1)];
    const hz = fields.height[Math.min(columns - 1, r + 1) * columns + k] - fields.height[Math.max(0, r - 1) * columns + k];
    nrm.set(-hx, 4 * spacing, -hz).normalize(); c.multiplyScalar(0.78 + 0.32 * Math.max(0, nrm.dot(sun)));
    colors.setXYZ(i, c.r, c.g, c.b);
  }
  colors.needsUpdate = true;
}
