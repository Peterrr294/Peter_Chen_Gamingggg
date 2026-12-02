// EXP-01: terrain suitability around a point (pure; shared by the page, the worker and the verifier). Fields are the real
// terrain fields of the study cell (height grid, water mask, slope in degrees, buildable mask).
// Terrain suitability around a point (radius 160 m): buildable share, mean land slope against the DNA's road slope limit, water share.
export const SUITABILITY_RADIUS_M = 160;
export function suitabilityAt(fields, p, slopeLimitDeg) {
  const { columns, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2; const R = SUITABILITY_RADIUS_M;
  const c0 = Math.max(0, Math.floor((p.x - R - x0) / spacing)); const c1 = Math.min(columns - 1, Math.ceil((p.x + R - x0) / spacing)); const r0 = Math.max(0, Math.floor((p.z - R - z0) / spacing)); const r1 = Math.min(columns - 1, Math.ceil((p.z + R - z0) / spacing));
  let n = 0; let water = 0; let buildable = 0; let slope = 0; let land = 0;
  for (let r = r0; r <= r1; r += 2) for (let c = c0; c <= c1; c += 2) { const x = x0 + c * spacing; const z = z0 + r * spacing; if ((x - p.x) ** 2 + (z - p.z) ** 2 > R * R) continue; const i = r * columns + c; n += 1; if (fields.waterMask[i]) water += 1; else { land += 1; slope += fields.slope[i]; } if (fields.buildableMask[i]) buildable += 1; }
  const meanSlope = land ? slope / land : 0; const b = buildable / Math.max(1, n); const wsh = water / Math.max(1, n);
  const score = b * Math.max(0, 1 - meanSlope / slopeLimitDeg) * (1 - wsh);
  return { score: +score.toFixed(3), buildableShare: +b.toFixed(3), meanSlopeDeg: +meanSlope.toFixed(1), waterShare: +wsh.toFixed(3), slopeLimitDeg, radiusM: R };
}
