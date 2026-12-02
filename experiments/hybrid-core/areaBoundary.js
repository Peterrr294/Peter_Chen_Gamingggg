// A City of Cities — HYBRID-CORE-01 continuous area boundaries (pure; Node, workers and pages).
//
// Water: the authoritative continuous field is p00b-road-front/environment.js `waterField` (phi < 0 ⇔ water, the same
// rule as `isWater`); nothing here re-implements it. Boundaries are marching squares on a lattice aligned with the 4 m
// planning grid (every planning sample is a lattice vertex, so the region contains exactly the planning grid's wet
// samples), with each crossing refined by bisection on the continuous field (so it lies on the true boundary).
// Fill polygons and boundary segments are one geometry: the stroke is made of fill-polygon edges.
// Moved here from experiments/hybrid-dual-mobility/waterField.js (HYBRID-01.5b) and geometryRefine.js (legacy contour).
import { createEnvironment } from '../p00b-road-front/environment.js';

const fieldCache = new Map();
// { phi(x, z), sample(x, z) → { elevation, phi, source } } for one world seed (cached; pure).
export function waterFieldOf(worldSeed) {
  if (!fieldCache.has(worldSeed)) { const env = createEnvironment(worldSeed); fieldCache.set(worldSeed, { phi: (x, z) => env.waterField(x, z).phi, sample: (x, z) => env.waterField(x, z), env }); }
  return fieldCache.get(worldSeed);
}

// Lattice marching squares for a scalar field (inside where value < 0). Lattice spacing `step`, origin (x0, z0), columns
// c0..c1 and rows r0..r1 (vertex indices). `value(c, r)` reads the lattice; `exact(x, z)` (optional) refines every edge
// crossing by bisection on the continuous field. Returns inside polygons (partial cells, plus full cells merged per row;
// their union is the region, holes and islands included) and boundary segments (each is an edge of those polygons).
export function marchingSquares({ value, x0, z0, step, c0, c1, r0, r1, exact = null, iterations = 18 }) {
  const cols = c1 - c0 + 1; const v = new Float64Array(cols * (r1 - r0 + 1));
  for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) v[(r - r0) * cols + (c - c0)] = value(c, r);
  const at = (c, r) => v[(r - r0) * cols + (c - c0)]; const P = (c, r) => ({ x: x0 + c * step, z: z0 + r * step });
  const memo = new Map(); // crossings shared by the two cells on either side of an edge (identical vertex objects)
  const cross = (a, b) => {
    const k = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a}|${b}` : `${b}|${a}`; if (memo.has(k)) return memo.get(k);
    const pa = P(...a); const pb = P(...b); const va = at(...a); const vb = at(...b); let t;
    if (exact) { let lo = 0; let hi = 1; const sa = va < 0; for (let i = 0; i < iterations; i += 1) { const m = (lo + hi) / 2; const vm = exact(pa.x + (pb.x - pa.x) * m, pa.z + (pb.z - pa.z) * m); if ((vm < 0) === sa) lo = m; else hi = m; } t = (lo + hi) / 2; }
    else t = va / (va - vb);
    // A crossing that converges onto a lattice vertex (the field is exactly 0 there) is snapped to that vertex, so the
    // neighbouring cells share it exactly; zero-length pieces are dropped below.
    const p = t < 1e-4 ? { ...pa } : t > 1 - 1e-4 ? { ...pb } : { x: pa.x + (pb.x - pa.x) * t, z: pa.z + (pb.z - pa.z) * t }; memo.set(k, p); return p;
  };
  const polys = []; const segments = [];
  let run = null; const flush = r => { if (run !== null) { polys.push([P(run.c0, r), P(run.c1 + 1, r), P(run.c1 + 1, r + 1), P(run.c0, r + 1)]); run = null; } }; // full cells merged per row
  for (let r = r0; r < r1; r += 1) { flush(r - 1); for (let c = c0; c < c1; c += 1) {
    const q = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]]; const inside = q.map(p => at(...p) < 0);
    if (inside.every(Boolean)) { if (run) run.c1 = c; else run = { c0: c, c1: c }; continue; }
    flush(r);
    if (!inside.some(Boolean)) continue;
    const xs = []; for (let k = 0; k < 4; k += 1) if (inside[k] !== inside[(k + 1) % 4]) xs.push({ k, p: cross(q[k], q[(k + 1) % 4]) });
    if (xs.length === 2) {
      const poly = []; for (let k = 0; k < 4; k += 1) { if (inside[k]) poly.push(P(...q[k])); const x = xs.find(e => e.k === k); if (x) poly.push(x.p); }
      polys.push(poly); segments.push([xs[0].p, xs[1].p]);
    } else { // saddle: decide by the centre value (exact field if available)
      const ctr = P(c + 0.5, r + 0.5); const cv = exact ? exact(ctr.x, ctr.z) : q.reduce((s, p) => s + at(...p), 0) / 4; const joined = cv < 0;
      const byK = Object.fromEntries(xs.map(e => [e.k, e.p]));
      if (joined) { const poly = []; for (let k = 0; k < 4; k += 1) { if (inside[k]) poly.push(P(...q[k])); if (byK[k]) poly.push(byK[k]); } polys.push(poly); }
      else for (let k = 0; k < 4; k += 1) if (inside[k]) polys.push([byK[(k + 3) % 4], P(...q[k]), byK[k]]);
      // boundary pieces: pair each crossing with its neighbour around the inside corner (separated) or the outside corner (joined)
      for (let k = 0; k < 4; k += 1) if (inside[k] !== joined) segments.push([byK[(k + 3) % 4], byK[k]]);
    }
  } }
  flush(r1 - 1);
  const same = (a, b) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.z - b.z) < 1e-9;
  return { polys, segments: segments.filter(([a, b]) => !same(a, b)), lattice: { x0, z0, step, c0, c1, r0, r1 }, value: at };
}


// Filled regions for one study window:
//   water  marching squares on a waterStep lattice aligned with the 4 m grid; at planning samples the sign is the planning
//          mask's (identical to phi, verified), crossings bisected on phi.
//   steep  marching squares on the 4 m slope field at steepDeg (slope > steepDeg is inside), linear crossings.
export function regionGeometry(fields, win, worldSeed, { waterStep = 2, steepDeg = 10, margin = 32 } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now(); const W = waterFieldOf(worldSeed);
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const span = (lo, hi, step) => [Math.max(0, Math.floor((lo - margin - x0) / step)), Math.ceil((hi + margin - x0) / step)];
  const spanZ = (lo, hi, step) => [Math.max(0, Math.floor((lo - margin - z0) / step)), Math.ceil((hi + margin - z0) / step)];
  const k = spacing / waterStep; const [wc0, wc1] = span(win.minX, win.maxX, waterStep); const [wr0, wr1] = spanZ(win.minZ, win.maxZ, waterStep);
  const water = marchingSquares({ value: (c, r) => (c % k === 0 && r % k === 0 && c / k < n && r / k < n ? (fields.waterMask[(r / k) * n + c / k] ? -Math.max(1e-6, -W.phi(x0 + c * waterStep, z0 + r * waterStep)) : Math.max(1e-6, W.phi(x0 + c * waterStep, z0 + r * waterStep))) : W.phi(x0 + c * waterStep, z0 + r * waterStep)), x0, z0, step: waterStep, c0: wc0, c1: Math.min(wc1, (n - 1) * k), r0: wr0, r1: Math.min(wr1, (n - 1) * k), exact: W.phi });
  const [sc0, sc1] = span(win.minX, win.maxX, spacing); const [sr0, sr1] = spanZ(win.minZ, win.maxZ, spacing);
  const steep = marchingSquares({ value: (c, r) => { const s = fields.slope[r * n + c]; return s > steepDeg ? Math.min(-1e-6, steepDeg - s) : Math.max(1e-6, steepDeg - s); }, x0, z0, step: spacing, c0: sc0, c1: Math.min(sc1, n - 1), r0: sr0, r1: Math.min(sr1, n - 1) });
  const strip = m => ({ polys: m.polys, segments: m.segments });
  return { water: strip(water), steep: strip(steep), waterStep, steepDeg, ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) };
}


// Legacy (HYBRID-01.5, kept for the ?fill=cell comparison only): contour of the 4 m Boolean water mask with crossings
// clamped between samples. Not authoritative: it cannot represent the true boundary when water arrives as a Boolean.
export function waterContour(fields, win) {
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const f = i => { const s = fields.waterSurface[i]; return Number.isFinite(s) ? s - fields.height[i] : -1; };
  const c0 = Math.max(0, Math.floor((win.minX - x0) / spacing) - 1); const c1 = Math.min(n - 2, Math.ceil((win.maxX - x0) / spacing) + 1);
  const r0 = Math.max(0, Math.floor((win.minZ - z0) / spacing) - 1); const r1 = Math.min(n - 2, Math.ceil((win.maxZ - z0) / spacing) + 1);
  // Where the wet sample's water level meets the terrain between the two samples (linear height), clamped strictly between
  // them so the line still separates exactly the same wet and dry samples as the mask.
  const crossT = (a, b, aWet) => { const ia = a[1] * n + a[0]; const ib = b[1] * n + b[0]; const level = fields.waterSurface[aWet ? ia : ib]; const ha = fields.height[ia]; const hb = fields.height[ib]; const t = Math.abs(hb - ha) < 1e-9 ? 0.5 : (level - ha) / (hb - ha); return Math.min(0.95, Math.max(0.05, t)); };
  const segments = []; const polys = [];
  const P = (c, r) => ({ x: x0 + c * spacing, z: z0 + r * spacing });
  for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) {
    const corners = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]]; const v = corners.map(([cc, rr]) => f(rr * n + cc)); const wet = v.map(x => x > 0);
    if (!wet.some(Boolean)) continue;
    if (wet.every(Boolean)) { polys.push(corners.map(([cc, rr]) => P(cc, rr))); continue; }
    // walk the square: wet corners and edge crossings in order
    const poly = []; const cross = [];
    for (let k = 0; k < 4; k += 1) {
      const a = corners[k]; const b = corners[(k + 1) % 4];
      if (wet[k]) poly.push(P(...a));
      if (wet[k] !== wet[(k + 1) % 4]) { const t = crossT(a, b, wet[k]); const pa = P(...a); const pb = P(...b); const x = { x: pa.x + (pb.x - pa.x) * t, z: pa.z + (pb.z - pa.z) * t }; poly.push(x); cross.push(x); }
    }
    polys.push(poly);
    // contour pieces: crossings pair up along the wet polygon boundary; ambiguous saddles (2 wet diagonal) use the
    // centre value to choose (deterministic)
    if (cross.length === 2) segments.push([cross[0], cross[1]]);
    else if (cross.length === 4) { const centreWet = v.reduce((s, x) => s + x, 0) / 4 > 0; if (wet[0] === centreWet) { segments.push([cross[0], cross[1]], [cross[2], cross[3]]); } else { segments.push([cross[1], cross[2]], [cross[3], cross[0]]); } }
  }
  return { segments, polys };
}
