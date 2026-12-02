// HYBRID-01 main-road route planner (pure; the page uses it for the drag preview, the worker for Apply, so both agree).
//
// Why a new planner: the network generator's own least-cost search (NetworkGenerator searchPath) is internal, moves in four
// directions and never crosses water. A designer's main road needs 8 directions, a grid-direction preference and explicit
// bridges. This is the smallest local planner for that, on the same terrain grid (4 m cells).
//
// Hard constraints (never weights): a road cell is dry land with slope ≤ slopeLimitDeg (the Manhattan grid's road limit);
// water is crossed only by a straight bridge: every cell under the deck is water, span ≤ maxBridgeSpanM (the grid strategy's
// bridge limit), both abutments dry and passable, deck grade ≤ maxBridgeGrade.
// Costs, each normalised to 0..1 and applied per metre: distance (1), slope (slope / limit)², grid misalignment
// |sin 2(θ − axis)| (0 along or across the Manhattan axis, 1 at 45°); a bridge adds bridgeCostM metres.
export const ROUTE_RULES = Object.freeze({ slopeLimitDeg: 10, maxBridgeSpanM: 80, maxBridgeGrade: 0.06 });
// HYBRID-01.5: after the raster search, each land run is straightened (chord valid, ≤ tolM from the found path, chord cost
// ≤ (1 + costTol) × the path cost it replaces under the same preset weights) and its corners cut (≤ maxCutM), re-validated
// sample by sample on the same hard rules; any failure keeps the raster alignment. Control-point cells and bridge abutments
// are run ends and never move.
export const ROUTE_REFINE = Object.freeze({ tolM: 8, costTol: 0.1, maxCutM: 10 });
export const ROUTE_PRESETS = Object.freeze({
  grid: { label: 'Grid-Oriented', slope: 0.5, align: 2.5, bridgeCostM: 60 },
  shortest: { label: 'Shortest Valid', slope: 0.2, align: 0, bridgeCostM: 20 },
  terrain: { label: 'Terrain-Sensitive', slope: 4, align: 0.5, bridgeCostM: 120 },
});
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

class Heap { constructor() { this.a = []; } push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; } get size() { return this.a.length; } }

import { refineRun } from '../hybrid-core/continuousGeometry.js';

export function createRouter(fields, axisDeg, rules = ROUTE_RULES) {
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const land = i => !fields.waterMask[i] && fields.slope[i] <= rules.slopeLimitDeg;
  const cellOf = p => { const c = Math.round((p.x - x0) / spacing); const r = Math.round((p.z - z0) / spacing); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
  const world = i => ({ x: x0 + (i % n) * spacing, z: z0 + Math.floor(i / n) * spacing });
  const ax = (axisDeg * Math.PI) / 180;
  const misalign = (dc, dr) => Math.abs(Math.sin(2 * (Math.atan2(dr, dc) - ax)));
  // Bridge from a dry cell along one direction: water all the way, then a dry passable abutment within the span limit.
  const bridgeFrom = (i, dc, dr) => {
    const c0 = i % n; const r0 = Math.floor(i / n); const step = Math.hypot(dc, dr) * spacing; let k = 1;
    for (;; k += 1) { const c = c0 + dc * k; const r = r0 + dr * k; if (c < 0 || r < 0 || c >= n || r >= n) return null; const j = r * n + c; if (k * step > rules.maxBridgeSpanM) return null; if (!fields.waterMask[j]) { if (k === 1 || !land(j)) return null; const span = k * step; const grade = Math.abs(fields.height[j] - fields.height[i]) / span; return grade <= rules.maxBridgeGrade ? { to: j, span, grade } : null; } }
  };
  // One leg between two control points; null with a reason when no legal road exists.
  const leg = (a, b, w) => {
    const s = cellOf(a); const t = cellOf(b);
    if (s < 0 || t < 0) return { error: 'control point outside the study cell' };
    if (!land(s) || !land(t)) return { error: `control point on ${fields.waterMask[land(s) ? t : s] ? 'water' : `ground steeper than ${rules.slopeLimitDeg}°`}` };
    const g = new Float64Array(n * n).fill(Infinity); const prev = new Int32Array(n * n).fill(-1); const via = new Map(); const heap = new Heap();
    const tc = t % n; const tr = Math.floor(t / n); const h = i => Math.hypot((i % n) - tc, Math.floor(i / n) - tr) * spacing;
    g[s] = 0; heap.push(h(s), s);
    while (heap.size) {
      const [f, i] = heap.pop(); if (i === t) break; if (f - h(i) > g[i] + 1e-9) continue;
      const c = i % n; const r = Math.floor(i / n);
      for (const [dc, dr] of DIRS) {
        const cc = c + dc; const rr = r + dr; if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue; const j = rr * n + cc;
        if (land(j)) { const len = Math.hypot(dc, dr) * spacing; const cost = len * (1 + w.slope * (fields.slope[j] / rules.slopeLimitDeg) ** 2 + w.align * misalign(dc, dr)); if (g[i] + cost < g[j]) { g[j] = g[i] + cost; prev[j] = i; via.delete(j); heap.push(g[j] + h(j), j); } }
        else if (fields.waterMask[j]) { const br = bridgeFrom(i, dc, dr); if (br) { const cost = br.span * (1 + w.align * misalign(dc, dr)) + w.bridgeCostM; if (g[i] + cost < g[br.to]) { g[br.to] = g[i] + cost; prev[br.to] = i; via.set(br.to, br); heap.push(g[br.to] + h(br.to), br.to); } } }
      }
    }
    if (!Number.isFinite(g[t])) return { error: 'no legal road: water wider than the bridge limit or ground too steep between these points' };
    const cells = []; const bridges = [];
    for (let i = t; i !== -1; i = prev[i]) { cells.push(i); if (via.has(i)) bridges.push({ from: prev[i], to: i, ...via.get(i) }); }
    cells.reverse(); bridges.reverse();
    return { cells, bridges, cost: g[t] };
  };
  // Polyline with bridges kept as their own straight pieces; land runs simplified (collinear points removed).
  const simplify = pts => pts.filter((p, k, a) => k === 0 || k === a.length - 1 || Math.abs((a[k - 1].x - p.x) * (a[k + 1].z - p.z) - (a[k - 1].z - p.z) * (a[k + 1].x - p.x)) > 1e-6);
  const stepCost = (a, b, w) => { const dc = (b % n) - (a % n); const dr = Math.floor(b / n) - Math.floor(a / n); return Math.hypot(dc, dr) * spacing * (1 + w.slope * (fields.slope[b] / rules.slopeLimitDeg) ** 2 + w.align * misalign(dc, dr)); };
  const chordCost = (p, q, w) => { const L = Math.hypot(q.x - p.x, q.z - p.z); const k = Math.max(1, Math.ceil(L / 2)); const mis = misalign(q.x - p.x, q.z - p.z); let c = 0; for (let s = 1; s <= k; s += 1) { const i = cellOf({ x: p.x + ((q.x - p.x) * s) / k, z: p.z + ((q.z - p.z) * s) / k }); c += (L / k) * (1 + w.slope * (fields.slope[i] / rules.slopeLimitDeg) ** 2 + w.align * mis); } return c; };
  const okAt = (x, z) => { const i = cellOf({ x, z }); return i >= 0 && land(i); };
  const refineCells = (run, w) => { const pts = run.map(world); const pre = [0]; for (let k = 1; k < run.length; k += 1) pre.push(pre[k - 1] + stepCost(run[k - 1], run[k], w)); return refineRun(pts, okAt, { tol: ROUTE_REFINE.tolM, maxCut: ROUTE_REFINE.maxCutM, rounds: 2, costOk: (i, j) => chordCost(pts[i], pts[j], w) <= (pre[j] - pre[i]) * (1 + ROUTE_REFINE.costTol) + 1e-6 }).points; };
  const plan = (points, weights, { refine = true } = {}) => {
    const legs = []; const reasons = [];
    for (let k = 1; k < points.length; k += 1) { const l = leg(points[k - 1], points[k], weights); if (l.error) reasons.push(`leg ${k} (point ${k} → ${k + 1}): ${l.error}`); legs.push(l); }
    const pointErrors = points.map((p, k) => { const i = cellOf(p); return i < 0 ? 'outside' : !land(i) ? (fields.waterMask[i] ? 'water' : 'steep') : null; });
    if (reasons.length) return { valid: false, reasons, pointErrors, legs: legs.map(l => (l.error ? null : l)) };
    // Pieces: alternating land runs and bridges, in order.
    const pieces = [];
    for (const l of legs) {
      let run = [l.cells[0]];
      for (let k = 1; k < l.cells.length; k += 1) {
        const i = l.cells[k]; const br = l.bridges.find(b => b.to === i);
        if (br) { if (run.length > 1) pieces.push({ kind: 'road', points: refine ? refineCells(run, weights) : simplify(run.map(world)) }); pieces.push({ kind: 'bridge', points: [world(br.from), world(br.to)], spanM: +br.span.toFixed(1), grade: +br.grade.toFixed(4) }); run = [i]; }
        else run.push(i);
      }
      if (run.length > 1) pieces.push({ kind: 'road', points: refine ? refineCells(run, weights) : simplify(run.map(world)) });
    }
    const lengthM = pieces.reduce((s, p) => s + p.points.reduce((t, q, i) => (i ? t + Math.hypot(q.x - p.points[i - 1].x, q.z - p.points[i - 1].z) : 0), 0), 0);
    return { valid: true, reasons: [], pointErrors, pieces, bridges: pieces.filter(p => p.kind === 'bridge').map(p => ({ spanM: p.spanM, grade: p.grade })), lengthM: Math.round(lengthM), cost: Math.round(legs.reduce((s, l) => s + l.cost, 0)) };
  };
  return { plan, land, cellOf, world };
  // (refine defaults to true; plan(points, weights, { refine: false }) reproduces HYBRID-01 exactly)
}
