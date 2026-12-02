// HYBRID-03 designer canal geometry (pure, no dependencies; shared by the page, the worker and the generator).
export const CANAL_RULES = Object.freeze({ widthM: 12, minWidthM: 8, mouthDepthM: 2, minLandLengthM: 40, maxTurnDeg: 100, minSegmentM: 16, protectRadiusM: 48, bankBufferM: 2, freeboardSurfaceM: 1 });
export const DEFAULT_CANAL = Object.freeze({ points: Object.freeze([{ x: 2090, z: 1212 }, { x: 2010, z: 1222 }, { x: 1950, z: 1240 }]) });

const chaikin = (pts, rounds = 3) => { let cur = pts; for (let r = 0; r < rounds; r += 1) { const out = [cur[0]]; for (let i = 0; i < cur.length - 1; i += 1) { const a = cur[i]; const b = cur[i + 1]; if (i > 0) out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }); if (i < cur.length - 2) out.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 }); } out.push(cur.at(-1)); cur = out; } return cur.map(p => ({ x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 })); };
// Centreline through the mouth (in the river) and the designer's control points; ends fixed, corners rounded (continuous).
export const canalCenterline = canal => chaikin(canal.points.map(p => ({ x: p.x, z: p.z })));
const segDist = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
export const polylineDistance = (pts, p) => { let d = Infinity; for (let i = 1; i < pts.length; i += 1) d = Math.min(d, segDist(p, pts[i - 1], pts[i])); return d; };
export const canalPhi = (centre, widthM = CANAL_RULES.widthM) => { const xs = centre.map(p => p.x); const zs = centre.map(p => p.z); const pad = widthM; const box = { minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad, minZ: Math.min(...zs) - pad, maxZ: Math.max(...zs) + pad }; return (x, z) => (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ ? 1e6 : polylineDistance(centre, { x, z }) - widthM / 2); };
// Outline (for the lightweight drag preview): the two banks as offset polylines.
export function canalOutline(centre, widthM = CANAL_RULES.widthM) {
  const h = widthM / 2; const L = []; const R = [];
  centre.forEach((p, i) => { const a = centre[Math.max(0, i - 1)]; const b = centre[Math.min(centre.length - 1, i + 1)]; const dx = b.x - a.x; const dz = b.z - a.z; const n = Math.hypot(dx, dz) || 1; L.push({ x: p.x - (dz / n) * h, z: p.z + (dx / n) * h }); R.push({ x: p.x + (dz / n) * h, z: p.z - (dx / n) * h }); });
  return [...L, ...R.reverse()];
}
export const canalKey = canal => (canal?.points ? JSON.stringify(canal.points.map(p => [Math.round(p.x), Math.round(p.z)])) : 'none');
export const normalizeCanal = canal => (canal?.points?.length === 3 ? { points: canal.points.map(p => ({ x: Math.round(p.x), z: Math.round(p.z) })) } : null);

