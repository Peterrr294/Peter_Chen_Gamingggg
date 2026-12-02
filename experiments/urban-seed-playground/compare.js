// EXP-01: comparison of two generated scenarios (pure; used by the page and the verifier).
// translationMatch(A, B, d): share of B's road length (inside the study window) that lies within 2 m of A's roads shifted by d.
// With d = B.origin − A.origin, 1 would mean B is A moved rigidly; the rest is the generators' own response to the terrain.
export function translationMatch(A, B, d, win) {
  const segs = A.roads.flatMap(r => r.points.slice(1).map((p, k) => [{ x: r.points[k].x + d.x, z: r.points[k].z + d.z }, { x: p.x + d.x, z: p.z + d.z }]));
  const dist = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l = dx * dx + dz * dz || 1e-9; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
  let on = 0; let total = 0;
  for (const r of B.roads) for (let k = 1; k < r.points.length; k += 1) {
    const a = r.points[k - 1]; const b = r.points[k]; const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    if (m.x < win.minX || m.x > win.maxX || m.z < win.minZ || m.z > win.maxZ) continue;
    const L = Math.hypot(b.x - a.x, b.z - a.z); total += L;
    if (segs.some(([p, q]) => Math.abs(p.x - m.x) < 300 && Math.abs(p.z - m.z) < 300 && dist(m, p, q) < 2)) on += L;
  }
  return total ? +(on / total).toFixed(3) : 0;
}
