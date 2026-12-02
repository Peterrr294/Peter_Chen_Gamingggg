// HYBRID-03 designer canal (pure; Node, worker; the page imports only canalCenterline / canalOutline).
//
// Ownership (HYBRID-03-EDITABLE-CANAL.md): in this cell every Venice canal edge is the centreline of the NATURAL RIVER
// (canal-street builds canals only on terrain-analysis water regions), so no Venice canal can be moved without moving the
// river (environment). The smallest adapter is a designer-owned canal K1: a branch from the river into the land, added to
// the AUTHORITATIVE water definition as one more field term
//     phi_total(x, z) = min( environment waterField.phi(x, z),  distance(x, z, K1 centreline) − width / 2 )
// (the environment formula is reused, never copied). Every consumer reads phi_total or the planning fields derived from
// it: water mask, water surface and buildability of the 4 m planning grid (so the shared Venice / Manhattan / block /
// parcel / building generators respond), the route planner, the exact-water exclusion, the drawn water fill and
// shoreline. The canal centreline also becomes a real edge of the navigable water network, joined to the river canal.
import { marchingSquares } from '../hybrid-core/areaBoundary.js';
import { properCrossings } from '../hybrid-core/continuousGeometry.js';

import { CANAL_RULES, canalCenterline, canalPhi } from './canalGeometry.js';
export { CANAL_RULES, DEFAULT_CANAL, canalCenterline, canalPhi, canalOutline, canalKey, normalizeCanal, polylineDistance } from './canalGeometry.js';

// Hard rules; env: { phiEnv(x, z), window, protectedPoints: [{ id, p }] }. Returns { valid, reasons, centre, stats }.
export function validateCanal(canal, env, rules = CANAL_RULES) {
  const reasons = []; const pts = canal.points; const centre = canalCenterline(canal);
  if (rules.widthM < rules.minWidthM) reasons.push(`canal width ${rules.widthM} m is below the minimum ${rules.minWidthM} m`);
  for (const p of pts) if (p.x < env.window.minX || p.x > env.window.maxX || p.z < env.window.minZ || p.z > env.window.maxZ) { reasons.push('a canal point is outside the study area'); break; }
  if (env.phiEnv(pts[0].x, pts[0].z) > -rules.mouthDepthM) reasons.push(`the canal mouth must lie in the river (at least ${rules.mouthDepthM} m inside the water) to keep the water network connected`);
  for (let i = 1; i < pts.length; i += 1) if (Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) < rules.minSegmentM) { reasons.push(`control points closer than ${rules.minSegmentM} m (zero-width / folded section)`); break; }
  { const a = pts[0]; const b = pts[1]; const c = pts[2]; const u = { x: b.x - a.x, z: b.z - a.z }; const v = { x: c.x - b.x, z: c.z - b.z }; const t = (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.z * v.z) / ((Math.hypot(u.x, u.z) * Math.hypot(v.x, v.z)) || 1)))) * 180) / Math.PI; if (t > rules.maxTurnDeg) reasons.push(`the canal folds back (${Math.round(t)}° turn > ${rules.maxTurnDeg}°): banks would overlap`); }
  if (properCrossings(centre.slice(1).map((p, i) => [centre[i], p])) > 0) reasons.push('the canal centreline crosses itself');
  let land = 0; for (let i = 1; i < centre.length; i += 1) { const a = centre[i - 1]; const b = centre[i]; const L = Math.hypot(b.x - a.x, b.z - a.z); const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; if (env.phiEnv(m.x, m.z) >= 0) land += L; }
  if (land < rules.minLandLengthM) reasons.push(`the canal must reach at least ${rules.minLandLengthM} m into the land (it is ${Math.round(land)} m)`);
  const phiK = canalPhi(centre, rules.widthM);
  for (const { id, p } of env.protectedPoints ?? []) if (phiK(p.x, p.z) < rules.protectRadiusM) reasons.push(`conflicts with the designer edit of bridge ${id} (its anchor is ${Math.max(0, Math.round(phiK(p.x, p.z)))} m from the canal bank, < ${rules.protectRadiusM} m): restore or move that bridge first`);
  const length = centre.reduce((t, q, i) => (i ? t + Math.hypot(q.x - centre[i - 1].x, q.z - centre[i - 1].z) : 0), 0);
  return { valid: reasons.length === 0, reasons, centre, stats: { lengthM: Math.round(length), landLengthM: Math.round(land), widthM: rules.widthM, areaOnLandM2: Math.round(land * rules.widthM) } };
}

// Planning fields with the canal (copies; the cached base fields are never changed). Wet where phi_total < 0 at the
// sample (the same rule as the mask), water surface = height + 1 there (as the continuous world does), not buildable
// within bankBufferM of the canal.
export function fieldsWithCanal(fields, phiK, rules = CANAL_RULES) {
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const waterMask = fields.waterMask.slice(); const waterSurface = fields.waterSurface.slice(); const buildableMask = fields.buildableMask.slice(); let added = 0;
  for (let i = 0; i < n * n; i += 1) { const x = x0 + (i % n) * spacing; const z = z0 + Math.floor(i / n) * spacing; const d = phiK(x, z); if (d < 0 && !waterMask[i]) { waterMask[i] = 1; waterSurface[i] = fields.height[i] + rules.freeboardSurfaceM; added += 1; } if (d < rules.bankBufferM) buildableMask[i] = 0; }
  return { fields: { ...fields, waterMask, waterSurface, buildableMask }, addedWaterSamples: added };
}

// Filled regions (water: phi_total on a 2 m lattice aligned with the planning grid, bisection on phi_total; steep: slope
// contour), the same construction as hybrid-core regionGeometry, with the total field instead of the environment field.
export function regionsWith(fields, win, phi, { waterStep = 2, steepDeg = 10, margin = 32 } = {}) {
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const span = (lo, hi, step, o) => [Math.max(0, Math.floor((lo - margin - o) / step)), Math.ceil((hi + margin - o) / step)];
  const k = spacing / waterStep; const [wc0, wc1] = span(win.minX, win.maxX, waterStep, x0); const [wr0, wr1] = span(win.minZ, win.maxZ, waterStep, z0);
  const water = marchingSquares({ value: (c, r) => (c % k === 0 && r % k === 0 && c / k < n && r / k < n ? (fields.waterMask[(r / k) * n + c / k] ? -Math.max(1e-6, -phi(x0 + c * waterStep, z0 + r * waterStep)) : Math.max(1e-6, phi(x0 + c * waterStep, z0 + r * waterStep))) : phi(x0 + c * waterStep, z0 + r * waterStep)), x0, z0, step: waterStep, c0: wc0, c1: Math.min(wc1, (n - 1) * k), r0: wr0, r1: Math.min(wr1, (n - 1) * k), exact: phi });
  const [sc0, sc1] = span(win.minX, win.maxX, spacing, x0); const [sr0, sr1] = span(win.minZ, win.maxZ, spacing, z0);
  const steep = marchingSquares({ value: (c, r) => { const s = fields.slope[r * n + c]; return s > steepDeg ? Math.min(-1e-6, steepDeg - s) : Math.max(1e-6, steepDeg - s); }, x0, z0, step: spacing, c0: sc0, c1: Math.min(sc1, n - 1), r0: sr0, r1: Math.min(sr1, n - 1) });
  return { water: { polys: water.polys, segments: water.segments }, steep: { polys: steep.polys, segments: steep.segments }, waterStep, steepDeg };
}
