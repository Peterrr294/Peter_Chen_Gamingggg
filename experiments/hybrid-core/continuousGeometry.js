// A City of Cities — HYBRID-CORE-01 continuous geometry for lines and networks (pure; Node, workers and pages).
//
// Contract (HYBRID-CORE-01-CONTINUOUS-GEOMETRY.md): discrete planning data (4 m grids, least-cost cell paths) may be
// used to FIND a route; the AUTHORITATIVE geometry handed to downstream systems is a continuous polyline that
//   - keeps every mandatory vertex (ends, junction nodes, bridge landings, control points, intentional corners),
//   - removes grid-step artifacts (string pulling within a deviation bound, then corner cutting),
//   - is re-validated sample by sample against the authoritative predicate `ok(x, z)` (fallback: the input line).
// Moved here from experiments/hybrid-dual-mobility/geometryRefine.js (HYBRID-01.5) without changing the algorithms, plus
// two contract rules: corner cutting is validated corner by corner (one bad sample no longer drops the whole run), and
// intentional corners (≥ keepCorners.minDeg between segments ≥ keepCorners.minSegM) are never rounded.
import { findCrossings } from '../seed-terrain/NetworkGenerator.js';

export const SAMPLE_M = 1; // validation step along every refined segment (m)
export const KEEP_CORNERS = Object.freeze({ minDeg: 60, minSegM: 12 }); // 3 × the 4 m planning grid

// ---------- Validation ----------
export const segmentValid = (a, b, ok, step = SAMPLE_M) => { const L = Math.hypot(b.x - a.x, b.z - a.z); const k = Math.max(1, Math.ceil(L / step)); for (let s = 0; s <= k; s += 1) if (!ok(a.x + ((b.x - a.x) * s) / k, a.z + ((b.z - a.z) * s) / k)) return false; return true; };
export const polylineValid = (pts, ok, step = SAMPLE_M) => { for (let i = 1; i < pts.length; i += 1) if (!segmentValid(pts[i - 1], pts[i], ok, step)) return false; return true; };
const dev = (pts, i, j) => { const a = pts[i]; const b = pts[j]; const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; let m = 0; for (let k = i + 1; k < j; k += 1) m = Math.max(m, Math.abs((b.x - a.x) * (a.z - pts[k].z) - (a.x - pts[k].x) * (b.z - a.z)) / L); return m; };
const turnDeg = (a, b, c) => { const ux = b.x - a.x; const uz = b.z - a.z; const vx = c.x - b.x; const vz = c.z - b.z; const lu = Math.hypot(ux, uz); const lv = Math.hypot(vx, vz); if (!lu || !lv) return { deg: 0, lu, lv }; return { deg: (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uz * vz) / (lu * lv)))) * 180) / Math.PI, lu, lv }; };

// ---------- Polyline refinement ----------
// String pulling: from each kept vertex, jump to the farthest later vertex whose chord is valid, stays within `tol` of the
// skipped vertices and (optional) does not cost more than the path it replaces.
function pull(pts, ok, tol, costOk) {
  const out = [pts[0]]; let i = 0;
  while (i < pts.length - 1) {
    let best = i + 1;
    for (let j = i + 2; j < pts.length; j += 1) { if (dev(pts, i, j) > tol) break; if (segmentValid(pts[i], pts[j], ok) && (!costOk || costOk(i, j))) best = j; }
    out.push(pts[best]); i = best;
  }
  return out;
}
// One Chaikin round with a maximum cut (m), validated corner by corner; `keep` holds vertices that stay sharp.
function chaikinRound(pts, maxCut, ok, keep) {
  if (pts.length < 3) return pts; const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const p = pts[i - 1]; const v = pts[i]; const q = pts[i + 1];
    if (!keep.has(v)) {
      const lp = Math.hypot(v.x - p.x, v.z - p.z); const lq = Math.hypot(q.x - v.x, q.z - v.z);
      const dp = Math.min(maxCut, lp * 0.25); const dq = Math.min(maxCut, lq * 0.25);
      const c1 = { x: v.x + ((p.x - v.x) * dp) / lp, z: v.z + ((p.z - v.z) * dp) / lp }; const c2 = { x: v.x + ((q.x - v.x) * dq) / lq, z: v.z + ((q.z - v.z) * dq) / lq };
      if (segmentValid(out.at(-1), c1, ok) && segmentValid(c1, c2, ok)) { out.push(c1, c2); continue; }
    }
    if (!segmentValid(out.at(-1), v, ok)) return null; // cannot happen on a valid input; reported as a fallback
    out.push(v);
  }
  if (!segmentValid(out.at(-1), pts.at(-1), ok)) return null;
  out.push(pts.at(-1)); return out;
}
const r3 = p => ({ x: Math.round(p.x * 1000) / 1000, z: Math.round(p.z * 1000) / 1000 });

// Refines one run (both ends fixed). Returns the input when nothing valid is found.
// opts: tol (deviation bound, m), maxCut (first-round cut, m), rounds, costOk(i, j) (optional route-cost guard),
//       keepCorners ({ minDeg, minSegM } or null).
// Intentional corners of the raw input: collinear grid steps are merged into runs; a turn ≥ minDeg between two runs that
// are both ≥ minSegM long is design geometry (a staircase has only short runs). Returns input indices.
export function intentionalCorners(pts, { minDeg, minSegM } = KEEP_CORNERS) {
  const runs = [0]; for (let i = 1; i < pts.length - 1; i += 1) { const a = pts[i - 1]; const b = pts[i]; const c = pts[i + 1]; if (Math.abs((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)) > 1e-9) runs.push(i); } runs.push(pts.length - 1);
  const out = []; for (let k = 1; k < runs.length - 1; k += 1) { const t = turnDeg(pts[runs[k - 1]], pts[runs[k]], pts[runs[k + 1]]); if (t.deg >= minDeg && Math.min(t.lu, t.lv) >= minSegM) out.push(runs[k]); }
  return out;
}

export function refineRun(pts, ok, { tol = 4.5, maxCut = 6, rounds = 2, costOk = null, keepCorners = KEEP_CORNERS } = {}) {
  if (pts.length < 3) return { points: pts, smoothed: false, keptCorners: 0 };
  if (keepCorners) { // split at intentional corners of the input so string pulling cannot cut them
    const corners = intentionalCorners(pts, keepCorners);
    if (corners.length) { const idx = [0, ...corners, pts.length - 1]; const outPts = [pts[0]]; let sm = false; for (let k = 1; k < idx.length; k += 1) { const sub = refineRun(pts.slice(idx[k - 1], idx[k] + 1), ok, { tol, maxCut, rounds, costOk: costOk ? (i, j) => costOk(i + idx[k - 1], j + idx[k - 1]) : null, keepCorners }); sm = sm || sub.smoothed; outPts.push(...sub.points.slice(1)); } return { points: outPts, smoothed: sm, keptCorners: corners.length }; }
  }
  const pulled = pull(pts, ok, tol, costOk);
  const keep = new Set();
  if (keepCorners) for (let i = 1; i < pulled.length - 1; i += 1) { const t = turnDeg(pulled[i - 1], pulled[i], pulled[i + 1]); if (t.deg >= keepCorners.minDeg && Math.min(t.lu, t.lv) >= keepCorners.minSegM) keep.add(pulled[i]); }
  let cur = pulled; let smoothed = false;
  for (let k = 0; k < rounds; k += 1) { const next = chaikinRound(cur, maxCut / (k + 1), ok, keep); if (!next) break; cur = next; smoothed = true; }
  if (!polylineValid(cur, ok)) { cur = pulled; smoothed = false; }
  return { points: [cur[0], ...cur.slice(1, -1).map(r3), cur.at(-1)], smoothed, keptCorners: keep.size };
}

// Refines one polyline whose vertices at `fixed` indices (always 0 and last) must not move.
export function refinePolyline(points, fixed, ok, opts) {
  const idx = [...new Set([0, points.length - 1, ...fixed])].sort((a, b) => a - b); const out = [points[0]];
  for (let k = 1; k < idx.length; k += 1) { const run = points.slice(idx[k - 1], idx[k] + 1); out.push(...refineRun(run, ok, opts).points.slice(1)); }
  return out;
}

// ---------- Network helpers (GraphBuilder from seed-terrain/NetworkGraph.js) ----------
const nodeKey = p => `${Math.round(p.x * 100)}:${Math.round(p.z * 100)}`; // = NetworkGraph key()

// Refines selected edges in place. Ends are graph nodes (never move); interior vertices that coincide with a node are fixed.
// okFor(edge) → predicate or null (skip); optsFor(edge) → refineRun options. An edge whose input fails its own predicate is
// skipped; an edge whose refinement creates a crossing that did not exist before is reverted (repeated until stable).
export function refineGraphEdges(builder, { select, okFor, optsFor, ignore = () => false, measure = null }) {
  const stats = { edges: 0, refined: 0, skippedInvalidInput: 0, revertedForCrossing: 0 };
  const pairKey = ([a, b]) => [a, b].sort().join('#'); const before = new Set(findCrossings([...builder.edges.values()], { ignore }).map(pairKey));
  const original = new Map(); const seen = [];
  for (const e of builder.edges.values()) {
    if (!select(e)) continue; stats.edges += 1; seen.push(e.id); if (measure) measure(e, 'before');
    const ok = okFor(e); if (!ok || !polylineValid(e.points, ok)) { stats.skippedInvalidInput += 1; continue; }
    const fixed = e.points.map((p, k) => (k > 0 && k < e.points.length - 1 && builder.nodes.has(nodeKey(p)) ? k : -1)).filter(k => k >= 0);
    original.set(e.id, e.points); e.points = refinePolyline(e.points.map(p => ({ x: p.x, z: p.z })), fixed, ok, optsFor(e)); stats.refined += 1;
  }
  for (let round = 0; round < 6; round += 1) {
    const fresh = findCrossings([...builder.edges.values()], { ignore }).filter(p => !before.has(pairKey(p))); if (!fresh.length) break;
    for (const pair of fresh) for (const id of pair) if (original.has(id)) { builder.edges.get(id).points = original.get(id); original.delete(id); stats.revertedForCrossing += 1; stats.refined -= 1; }
  }
  if (measure) for (const id of seen) measure(builder.edges.get(id), 'after');
  return stats;
}

// Dead-end land roads trimmed back to `clearM` from the authoritative water (phi < 0); a stub that would end shorter than
// minEdgeM is removed (a dead end: connectivity cannot change). Junction ends never move.
export function trimDeadEndsToField(builder, phi, { clearM = 1, minEdgeM = 4 } = {}) {
  const stats = { trimmedEnds: 0, removedStubs: 0, interiorWetEdges: 0 }; const L = pts => pts.reduce((t, q, i) => (i ? t + Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) : 0), 0);
  const cutBack = pts => {
    for (let k = pts.length - 1; k > 0; k -= 1) { const a = pts[k - 1]; const b = pts[k]; const len = Math.hypot(b.x - a.x, b.z - a.z); const st = Math.max(1, Math.ceil(len / 0.25)); for (let s = st; s >= 0; s -= 1) { const q = { x: a.x + ((b.x - a.x) * s) / st, z: a.z + ((b.z - a.z) * s) / st }; if (phi(q.x, q.z) >= clearM) return [...pts.slice(0, k), { x: +q.x.toFixed(3), z: +q.z.toFixed(3) }]; } }
    return null;
  };
  for (const e of [...builder.edges.values()]) {
    if (e.kind !== 'road') continue; let pts = e.points.map(p => ({ x: p.x, z: p.z })); let changed = false; let drop = false;
    for (const end of ['to', 'from']) {
      const node = builder.nodes.get(end === 'to' ? e.to : e.from); const tip = end === 'to' ? pts.at(-1) : pts[0];
      if (phi(tip.x, tip.z) >= clearM || node.edges.size !== 1) continue;
      const cut = cutBack(end === 'to' ? pts : [...pts].reverse());
      if (!cut || L(cut) < minEdgeM) { drop = true; break; }
      pts = end === 'to' ? cut : cut.reverse(); changed = true; stats.trimmedEnds += 1;
    }
    if (drop) { builder.removeEdge(e.id); stats.removedStubs += 1; continue; }
    if (changed) { const { id, from, to, points, ...props } = e; builder.removeEdge(id); builder.edge(pts, props); }
  }
  for (const e of builder.edges.values()) if (e.kind === 'road' && e.points.some((p, k) => k > 0 && k < e.points.length - 1 && phi(p.x, p.z) < 0)) stats.interiorWetEdges += 1;
  return stats;
}

// True when a footprint (corners, centroid, edges every stepM) touches the region phi < 0.
export function footprintTouches(poly, phi, stepM = 1) {
  const c = poly.reduce((s, p) => ({ x: s.x + p.x / poly.length, z: s.z + p.z / poly.length }), { x: 0, z: 0 }); if (phi(c.x, c.z) < 0) return true;
  for (let i = 0; i < poly.length; i += 1) { const a = poly[i]; const b = poly[(i + 1) % poly.length]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / stepM)); for (let s = 0; s < st; s += 1) if (phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) return true; }
  return false;
}

// ---------- Grid-distance helper for clearance rules on the 4 m planning grid ----------
export function createGeometryField(fields) {
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const at = (x, z) => { const c = Math.round((x - x0) / spacing); const r = Math.round((z - z0) / spacing); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
  const distTo = target => {
    const d = new Float32Array(n * n).fill(Infinity);
    for (let i = 0; i < n * n; i += 1) if (target(i)) d[i] = 0;
    const pass = (dirs, order) => { for (const i of order) { const c = i % n; const r = Math.floor(i / n); for (const [dc, dr, w] of dirs) { const cc = c + dc; const rr = r + dr; if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue; const v = d[rr * n + cc] + w; if (v < d[i]) d[i] = v; } } };
    const fwd = []; for (let i = 0; i < n * n; i += 1) fwd.push(i); const bwd = [...fwd].reverse();
    pass([[-1, 0, 1], [0, -1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2]], fwd); pass([[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2]], bwd);
    return d;
  };
  return { at, n, spacing, x0, z0, toWater: distTo(i => fields.waterMask[i] === 1), toLand: distTo(i => fields.waterMask[i] !== 1), fields };
}

// ---------- Measurement ----------
// stair: turn ≥ 45° next to a segment ≤ 1.5 × spacing (a grid step); kept: turn ≥ 60° between segments ≥ 3 × spacing.
export function turnProfile(pts, spacing = 4) {
  let stair = 0; let kept = 0;
  for (let i = 1; i < pts.length - 1; i += 1) { const t = turnDeg(pts[i - 1], pts[i], pts[i + 1]); if (!t.lu || !t.lv) continue; if (t.deg >= 45 && Math.min(t.lu, t.lv) <= 1.5 * spacing) stair += 1; if (t.deg >= 60 && Math.min(t.lu, t.lv) >= 3 * spacing) kept += 1; }
  return { stair, kept };
}
export function stairCount(points, maxSeg = 8.5) { let k = 0; for (let i = 1; i < points.length - 1; i += 1) { const t = turnDeg(points[i - 1], points[i], points[i + 1]); if (t.lu && t.lv && t.lu <= maxSeg && t.lv <= maxSeg && t.deg >= 60) k += 1; } return k; }
export function turnCount(points, minDeg = 45) { let k = 0; for (let i = 1; i < points.length - 1; i += 1) { const t = turnDeg(points[i - 1], points[i], points[i + 1]); if (t.lu && t.lv && t.deg >= minDeg) k += 1; } return k; }
export function joinSegments(segments) {
  const key = p => `${Math.round(p.x * 1000)}:${Math.round(p.z * 1000)}`; const ends = new Map();
  segments.forEach((s, i) => { for (const p of s) { const k = key(p); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  let openEnds = 0; let branchEnds = 0; for (const l of ends.values()) { if (l.length === 1) openEnds += 1; else if (l.length > 2) branchEnds += 1; }
  const used = new Uint8Array(segments.length); const lines = [];
  for (let i = 0; i < segments.length; i += 1) {
    if (used[i]) continue; used[i] = 1; const line = [...segments[i]];
    for (const dir of [1, 0]) { for (;;) { const tip = dir ? line.at(-1) : line[0]; const next = (ends.get(key(tip)) ?? []).find(j => !used[j]); if (next === undefined) break; used[next] = 1; const s = segments[next]; const other = key(s[0]) === key(tip) ? s[1] : s[0]; if (dir) line.push(other); else line.unshift(other); } }
    lines.push(line);
  }
  return { lines, openEnds, branchEnds };
}
export function properCrossings(segs) {
  const cell = 16; const buckets = new Map(); let count = 0;
  segs.forEach(([a, b], i) => { for (let x = Math.floor(Math.min(a.x, b.x) / cell); x <= Math.floor(Math.max(a.x, b.x) / cell); x += 1) for (let z = Math.floor(Math.min(a.z, b.z) / cell); z <= Math.floor(Math.max(a.z, b.z) / cell); z += 1) { const k = `${x},${z}`; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i); } });
  const cr = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); const seen = new Set();
  for (const list of buckets.values()) for (let u = 0; u < list.length; u += 1) for (let w = u + 1; w < list.length; w += 1) {
    const [a, b] = segs[list[u]]; const [c, d] = segs[list[w]]; const d1 = cr(a, b, c); const d2 = cr(a, b, d); const d3 = cr(c, d, a); const d4 = cr(c, d, b);
    if (((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))) { const k = list[u] < list[w] ? `${list[u]}#${list[w]}` : `${list[w]}#${list[u]}`; if (!seen.has(k)) { seen.add(k); count += 1; } }
  }
  return count;
}
