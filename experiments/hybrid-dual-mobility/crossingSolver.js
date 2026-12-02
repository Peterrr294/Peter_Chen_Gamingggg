// HYBRID-02 / 02B crossing solver (pure; the HYBRID worker uses it for previews and for Apply, so both agree).
//
// The designer states an intention ("cross the canal about here", optionally "in this direction", optionally "approach
// through this point"); the solver decides how the crossing can be built legally:
//   1. Deck candidates: straight decks through water points near the anchor (all directions in 10° steps, or ± alignTolDeg
//      around a requested alignment), fast pass on the 4 m planning mask; the best ones are re-measured on the
//      authoritative water field (environment waterField): each landing is the first point ≥ landingClearM from the true
//      water (HYBRID-CORE-01 contract).
//   2. Hard rules per deck (never weights): span ≤ maxSpanM (per bridge source); both landings dry with slope ≤ the
//      main-road limit; grade ≤ maxGrade; the deck crosses a canal centreline (it connects the two banks of the canal
//      network); it crosses no land road or bridge; it keeps ≥ minBridgeGapM from every other bridge deck.
//   3. Connectors (approach routes): each landing is joined to an actual land-road edge on its own side, straight if legal,
//      else the HYBRID route planner on land only (refined by the continuous-geometry rules). A designer waypoint ("via")
//      makes the approach pass through it and connect to the road nearest that waypoint. A connector may not use a bridge,
//      cross a canal or cross the new deck.
//   4. The best legal candidate by score: distance from the anchor, span, misalignment with the canal normal (unless an
//      alignment was requested), connector length. Otherwise an explicit rejection naming the failed rules.
import { segmentValid } from '../hybrid-core/continuousGeometry.js';

export const CROSSING_RULES = Object.freeze({ searchRadiusM: 48, centreStepM: 8, angleStepDeg: 10, alignTolDeg: 10, maxSpanM: 80, maxGrade: 0.06, landingClearM: 1, minBridgeGapM: 30, connectorMaxM: 160, deckWidthM: 8, roadWidthM: 6, topCandidates: 10 });

const sub = (a, b) => ({ x: a.x - b.x, z: a.z - b.z });
const cross2 = (a, b) => a.x * b.z - a.z * b.x;
function segHit(p, q, r, s) { const d = cross2(sub(q, p), sub(s, r)); if (Math.abs(d) < 1e-12) return false; const t = cross2(sub(r, p), sub(s, r)) / d; const u = cross2(sub(r, p), sub(q, p)) / d; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6; }
const ptSeg = (p, a, b) => { const d = sub(b, a); const L2 = d.x * d.x + d.z * d.z || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.z - a.z) * d.z) / L2)); const q = { x: a.x + d.x * t, z: a.z + d.z * t }; return { d: Math.hypot(p.x - q.x, p.z - q.z), q, t }; };
export const segSegDist = (a, b, c, d) => (segHit(a, b, c, d) ? 0 : Math.min(ptSeg(a, c, d).d, ptSeg(b, c, d).d, ptSeg(c, a, b).d, ptSeg(d, a, b).d));
const polyHitsSeg = (pts, a, b) => { for (let i = 1; i < pts.length; i += 1) if (segHit(pts[i - 1], pts[i], a, b)) return true; return false; };
const len = pts => pts.reduce((t, q, i) => (i ? t + Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) : 0), 0);
const r2 = p => ({ x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 });
const top3 = reasons => Object.entries(reasons).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join('; ');

function context({ fields, router, edges }) {
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const cell = p => { const c = Math.round((p.x - x0) / spacing); const r = Math.round((p.z - z0) / spacing); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
  return { cell, wetMask: p => { const i = cell(p); return i >= 0 && fields.waterMask[i] === 1; }, landOk: p => { const i = cell(p); return i >= 0 && router.land(i); }, canals: edges.filter(e => e.kind === 'canal'), bridges: edges.filter(e => e.kind === 'bridgeCandidate'), roads: edges.filter(e => e.kind === 'road') };
}

// Legal decks near the anchor, best first (no connectors). opts: { angleDeg, alignTolDeg, ...rule overrides }.
export function solveDecks(anchor, env, opts = {}) {
  const rules = { ...CROSSING_RULES, ...opts }; const { phi, fields, window } = env; const C = context(env);
  const reasons = {}; const fail = r => { reasons[r] = (reasons[r] ?? 0) + 1; };
  if (!anchor || anchor.x < window.minX || anchor.x > window.maxX || anchor.z < window.minZ || anchor.z > window.maxZ) return { decks: [], reasons, reject: 'the anchor is outside the editable area' };
  const centres = [];
  for (let dz = -rules.searchRadiusM; dz <= rules.searchRadiusM; dz += rules.centreStepM) for (let dx = -rules.searchRadiusM; dx <= rules.searchRadiusM; dx += rules.centreStepM) { const p = { x: anchor.x + dx, z: anchor.z + dz }; const d = Math.hypot(dx, dz); if (d <= rules.searchRadiusM && C.wetMask(p)) centres.push({ p, d }); }
  centres.sort((a, b) => a.d - b.d || a.p.x - b.p.x || a.p.z - b.p.z);
  if (!centres.length) return { decks: [], reasons, reject: `no canal water within ${rules.searchRadiusM} m of the anchor` };
  const canalTangent = p => { let best = null; for (const e of C.canals) for (let i = 1; i < e.points.length; i += 1) { const h = ptSeg(p, e.points[i - 1], e.points[i]); if (!best || h.d < best.d) { const a = e.points[i - 1]; const b = e.points[i]; const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; best = { d: h.d, t: { x: (b.x - a.x) / L, z: (b.z - a.z) / L } }; } } return best?.t ?? null; };
  const angles = []; if (Number.isFinite(rules.angleDeg)) { for (let d = -rules.alignTolDeg; d <= rules.alignTolDeg; d += 2) angles.push(rules.angleDeg + d); } else for (let deg = 0; deg < 180; deg += rules.angleStepDeg) angles.push(deg);
  const coarse = []; const seen = new Set();
  for (const { p: c } of centres) for (const deg of angles) {
    const th = (deg * Math.PI) / 180; const u = { x: Math.cos(th), z: Math.sin(th) };
    const walk = sgn => { for (let t = 0; t <= rules.maxSpanM; t += 2) { const q = { x: c.x + sgn * u.x * t, z: c.z + sgn * u.z * t }; if (!C.wetMask(q)) return t; } return null; };
    const tp = walk(1); const tm = walk(-1); if (tp === null || tm === null || tp + tm > rules.maxSpanM) { fail('span longer than the limit'); continue; }
    const a = { x: c.x - u.x * tm, z: c.z - u.z * tm }; const b = { x: c.x + u.x * tp, z: c.z + u.z * tp };
    const key = `${Math.round(a.x / 4)},${Math.round(a.z / 4)},${Math.round(b.x / 4)},${Math.round(b.z / 4)}`; if (seen.has(key)) continue; seen.add(key);
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; const tan = canalTangent(mid); const mis = Number.isFinite(rules.angleDeg) ? Math.abs(deg - rules.angleDeg) / 90 : tan ? Math.abs(tan.x * u.x + tan.z * u.z) : 1;
    coarse.push({ u, c, deg, score: Math.hypot(mid.x - anchor.x, mid.z - anchor.z) + 0.25 * (tp + tm) + 30 * mis });
  }
  coarse.sort((p, q) => p.score - q.score);
  const exactLanding = (c, u, sgn) => { for (let t = 0; t <= rules.maxSpanM + 4; t += 0.5) { const q = { x: c.x + sgn * u.x * t, z: c.z + sgn * u.z * t }; if (phi(q.x, q.z) >= rules.landingClearM) return q; } return null; };
  const decks = [];
  for (const cand of coarse) {
    if (decks.length >= rules.topCandidates) break;
    const a = exactLanding(cand.c, cand.u, -1); const b = exactLanding(cand.c, cand.u, 1);
    if (!a || !b) { fail('span longer than the limit'); continue; }
    const span = Math.hypot(b.x - a.x, b.z - a.z); if (span > rules.maxSpanM) { fail('span longer than the limit'); continue; }
    if (!C.landOk(a) || !C.landOk(b)) { fail('landing on ground steeper than the road limit or not dry'); continue; }
    const grade = Math.abs(fields.height[C.cell(b)] - fields.height[C.cell(a)]) / span; if (grade > rules.maxGrade) { fail('deck grade above the limit'); continue; }
    if (!(rules.canalFilter ? C.canals.filter(rules.canalFilter) : C.canals).some(e => polyHitsSeg(e.points, a, b))) { fail(rules.canalFilter ? 'does not cross the canal it is bound to' : 'does not cross a canal centreline'); continue; } // HYBRID-04: a crossing bound to K1 must cross K1
    if ([...C.roads, ...C.bridges].some(e => polyHitsSeg(e.points, a, b))) { fail('crosses an existing road or bridge'); continue; }
    if (C.bridges.some(e => segSegDist(a, b, e.points[0], e.points.at(-1)) < rules.minBridgeGapM)) { fail(`closer than ${rules.minBridgeGapM} m to another bridge`); continue; }
    decks.push({ ...cand, a: r2(a), b: r2(b), span, grade });
  }
  return { decks, reasons, reject: decks.length ? null : `no legal bridge near the anchor: ${top3(reasons)}` };
}

// One approach route from landing L to the land-road network (optionally through `via`). null when none is legal.
export function solveConnector(L, deck, env, via = null, opts = {}) {
  const rules = { ...CROSSING_RULES, ...opts }; const { router, weights } = env; const C = context(env);
  const landLine = (p, q) => { if (segmentValid(p, q, (x, z) => C.landOk({ x, z }))) return [p, q]; const r = router.plan([p, q], weights, { refine: true }); if (r.valid && !r.bridges.length && r.pieces.length === 1) return [p, ...r.pieces[0].points.slice(1, -1), q]; return null; };
  const clean = pts => !(polyHitsSeg(pts, deck.a, deck.b) || [...C.canals, ...C.bridges].some(e => { for (let i = 1; i < pts.length; i += 1) if (polyHitsSeg(e.points, pts[i - 1], pts[i])) return true; return false; }));
  let head = [L]; const from = via ?? L;
  if (via) { if (!C.landOk(via)) return null; const leg = landLine(L, via); if (!leg || !clean(leg)) return null; head = leg; }
  const targets = [];
  for (const e of C.roads) for (let i = 1; i < e.points.length; i += 1) { const h = ptSeg(from, e.points[i - 1], e.points[i]); if (h.d <= rules.connectorMaxM) targets.push({ edgeId: e.id, seg: i - 1, point: r2(h.q), d: h.d }); }
  targets.sort((p, q) => p.d - q.d); const tried = new Set(); let best = null;
  for (const t of targets) {
    if (tried.has(t.edgeId) || tried.size >= 5) continue; tried.add(t.edgeId);
    const tail = landLine(from, t.point); if (!tail) continue;
    const pts = [...head, ...tail.slice(1)]; if (!clean(pts)) continue;
    const L2 = len(pts); if (L2 > rules.connectorMaxM * (via ? 2.5 : 1.5)) continue;
    if (!best || L2 < best.lengthM) best = { points: pts.map(r2), lengthM: L2, target: t };
  }
  return best;
}

// Full crossing: deck + one connector per landing. opts: { angleDeg, vias: [point, …] (each used by its nearest landing),
// rule overrides }. Result: { valid, deck, connectors, targets, connectorM, shiftM, reasons }.
export function solveCrossing(anchor, env, opts = {}) {
  const rules = { ...CROSSING_RULES, ...opts }; const vias = (opts.vias ?? []).filter(Boolean);
  const { decks, reasons, reject } = solveDecks(anchor, env, opts);
  const out = (valid, extra) => ({ valid, anchor, angleDeg: Number.isFinite(rules.angleDeg) ? rules.angleDeg : null, vias, counts: reasons, reasons: [], ...extra });
  if (!decks.length) return out(false, { reasons: [reject] });
  const fail = r => { reasons[r] = (reasons[r] ?? 0) + 1; };
  let chosen = null;
  for (const deck of decks) {
    // each waypoint goes to its nearest landing (second waypoint to the other landing when both are nearest to one)
    const side = [null, null]; const near = v => (Math.hypot(v.x - deck.a.x, v.z - deck.a.z) <= Math.hypot(v.x - deck.b.x, v.z - deck.b.z) ? 0 : 1);
    for (const v of vias) { const s = near(v); if (!side[s]) side[s] = v; else side[1 - s] ??= v; }
    const ca = solveConnector(deck.a, deck, env, side[0], opts); if (!ca) { fail(side[0] ? 'approach through the waypoint is not legal' : 'no land road reachable from one landing'); continue; }
    const cb = solveConnector(deck.b, deck, env, side[1], opts); if (!cb) { fail(side[1] ? 'approach through the waypoint is not legal' : 'no land road reachable from one landing'); continue; }
    if (ca.target.edgeId === cb.target.edgeId && Math.hypot(ca.target.point.x - cb.target.point.x, ca.target.point.z - cb.target.point.z) < 1) { fail('both landings reach the same road point'); continue; }
    const total = deck.score + 0.5 * (ca.lengthM + cb.lengthM);
    if (!chosen || total < chosen.total) chosen = { deck, ca, cb, total, side };
  }
  if (!chosen) return out(false, { reasons: [`no legal connection near the anchor: ${top3(reasons)}`] });
  const { deck, ca, cb } = chosen; const mid = { x: (deck.a.x + deck.b.x) / 2, z: (deck.a.z + deck.b.z) / 2 };
  return out(true, {
    deck: { a: deck.a, b: deck.b, spanM: +deck.span.toFixed(1), grade: +deck.grade.toFixed(4), angleDeg: Math.round((Math.atan2(deck.u.z, deck.u.x) * 180) / Math.PI) },
    connectors: [ca.points, cb.points], targets: [ca.target, cb.target], connectorM: Math.round(ca.lengthM + cb.lengthM), shiftM: +Math.hypot(mid.x - anchor.x, mid.z - anchor.z).toFixed(1),
  });
}
