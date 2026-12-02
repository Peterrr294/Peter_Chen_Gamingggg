import { ringsIntersect } from '../seed-terrain/BlockGenerator.js';

export const centre = polygon => ({ x: polygon.reduce((s, p) => s + p.x, 0) / polygon.length, z: polygon.reduce((s, p) => s + p.z, 0) / polygon.length });
export function inside(ring, p) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]; const b = ring[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
  }
  return hit;
}
export const within = (polygon, holes, p) => inside(polygon, p) && !(holes ?? []).some(h => inside(h, p));
export function sample(fields, values, x, z, transform = v => v) {
  const g = fields.grid;
  const gx = Math.min(g.segments, Math.max(0, (x - g.originX + g.size / 2) / g.spacing));
  const gz = Math.min(g.segments, Math.max(0, (z - g.originZ + g.size / 2) / g.spacing));
  const c = Math.min(g.segments - 1, Math.floor(gx)); const r = Math.min(g.segments - 1, Math.floor(gz));
  const tx = gx - c; const tz = gz - r; const at = (rr, cc) => { const i = rr * g.columns + cc; return transform(values[i], i); };
  return (at(r, c) * (1 - tx) + at(r, c + 1) * tx) * (1 - tz) + (at(r + 1, c) * (1 - tx) + at(r + 1, c + 1) * tx) * tz;
}
export const shore = (f, p) => f.waterSurface ? sample(f, f.height, p.x, p.z, (h, i) => Number.isFinite(f.waterSurface[i]) ? Math.max(-3, Math.min(3, h - f.waterSurface[i])) : 3) : 3;
export function footprintsOverlap(a, b) {
  const A = a.footprint.polygon; const B = b.footprint.polygon;
  const box = r => [Math.min(...r.map(p => p.x)), Math.min(...r.map(p => p.z)), Math.max(...r.map(p => p.x)), Math.max(...r.map(p => p.z))];
  const aa = box(A); const bb = box(B);
  if (aa[0] >= bb[2] || bb[0] >= aa[2] || aa[1] >= bb[3] || bb[1] >= aa[3]) return false;
  if (A.some(p => within(B, b.footprint.holes, p)) || B.some(p => within(A, a.footprint.holes, p))) return true;
  const cross = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  return A.some((p, i) => B.some((r, j) => { const q = A[(i + 1) % A.length]; const s = B[(j + 1) % B.length]; return cross(p, q, r) * cross(p, q, s) < 0 && cross(r, s, p) * cross(r, s, q) < 0; }));
}
export function validateBuilding(b, parcel, fields) {
  if (!b || b.parcelId !== parcel.id) return { ok: false, reason: 'No valid generated building for this parcel.' };
  const rings = [b.footprint.polygon, ...b.footprint.holes];
  if (ringsIntersect(rings)) return { ok: false, reason: 'Self-intersecting footprint.' };
  const points = [];
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i]; const z = ring[(i + 1) % ring.length]; const n = Math.max(1, Math.ceil(Math.hypot(z.x - a.x, z.z - a.z) / 0.5));
    for (let k = 0; k < n; k++) points.push({ x: a.x + (z.x - a.x) * k / n, z: a.z + (z.z - a.z) * k / n });
  }
  const ring = b.footprint.polygon; const xs = ring.map(p => p.x); const zs = ring.map(p => p.z);
  for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x++) for (let z = Math.min(...zs) + 0.5; z < Math.max(...zs); z++) if (within(ring, b.footprint.holes, { x, z })) points.push({ x, z });
  if (points.some(p => !within(parcel.polygon, parcel.holes, p))) return { ok: false, reason: 'Footprint leaves its authoritative parcel.' };
  if (points.some(p => shore(fields, p) < -1e-6)) return { ok: false, reason: 'Footprint crosses the authoritative shoreline.' };
  if (!Number.isFinite(b.height) || b.height <= 0 || b.plinthHeight > 4) return { ok: false, reason: 'Invalid height or terrain plinth.' };
  return { ok: true, samples: points.length, legalFrontages: parcel.frontages.length };
}
