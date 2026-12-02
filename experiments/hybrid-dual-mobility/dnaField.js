// HYBRID-07 Spatial Urban DNA Mixing (pure; shared by the page, the worker, the generator and the Node verifier).
//
// Design input: DNA strokes painted in world space, { x, z, r, s, t } (integer metres; s > 0 paints toward Manhattan,
// s < 0 toward Venice, in 0.05 steps; t = the traits the stroke acts on: 'a' all, 'b' buildings only, 'l' lots only).
// The stroke list, its canonical order and the smooth bump are the HYBRID-06 density brush's own (densityField.js).
//
// Two DNA weights per location (0 = Venice rule, 1 = Manhattan rule), each the clamped sum of a baseline and the bumps:
//   building weight  wB(x, z) = clamp( base(x, z) + Σ_{t ∈ a, b} s·(1 − (|p − c| / r)²)² , 0, 1 )   base = 1 in the
//                    Manhattan district of the main road, 0 elsewhere (the HYBRID-01 composition rule, unchanged)
//   lot weight       wL(x, z) = clamp( 0 + Σ_{t ∈ a, l} s·bump , 0, 1 )   base = 0 everywhere: HYBRID-01 cuts every lot of
//                    the cell with the Venice lot target, the district included (so the baseline district is already a
//                    trait-level hybrid: Manhattan buildings on Venice-grain lots)
// both quantised to 0.05. Where no stroke reaches, the weight is the baseline exactly and the DNA rule OBJECT itself is used,
// so the generation is bit-identical to HYBRID-06 there.
//
// Rule mixing (only the parameters in which the two existing DNA rules really differ; no polygon is interpolated):
//   building rule (BuildingGenerator ruleAt hook)  occupancy, maxDepth, floors [min, max] (rounded), floorHeight, height
//                  weights (centre / road / area) and centreRadius are blended linearly between the Venice and Manhattan
//                  rules; sideSetback, frontSetback, jitter, footprint type and courtyard are identical in both rules.
//   lot target   (ParcelGenerator targetAt hook)  targetFrontage, jitter, maxDepth, minFrontage, minArea blended.
// Order with density (HYBRID-06): DNA first, then density:  rule = modulateRule(mixRule(wB), d),
// target = modulateTarget(mixTarget(wL), d). DNA picks the morphological logic, density scales its intensity; a DNA edit
// never changes d and a density edit never changes wB / wL.
import { BUILDING_RULES } from '../seed-terrain/buildingRules.js';
import { PARCEL_RULES } from '../seed-terrain/parcelRules.js';
import { bumpSum, normalizeStrokes, quantize } from './densityField.js';

export const DNA_RULES = Object.freeze({
  maxStrokes: 40,
  radiusM: Object.freeze({ min: 20, max: 160, default: 60 }),
  strength: Object.freeze({ min: 0.1, max: 1, default: 0.6 }),
  levelStep: 0.05,
  traits: Object.freeze({ a: 'lots + buildings', b: 'buildings only', l: 'lots only' }),
  buildingFields: Object.freeze(['occupancy', 'maxDepth', 'floors', 'floorHeight', 'weights', 'centreRadius']),
  lotFields: Object.freeze(['targetFrontage', 'jitter', 'maxDepth', 'minFrontage', 'minArea']),
  rules: 'BUILDING_RULES.byDNA / PARCEL_RULES.byDNA manhattanGrid and veniceWaterNetwork (seed-terrain, unchanged)',
});
const R = DNA_RULES;
export const MAN_RULE = BUILDING_RULES.byDNA.manhattanGrid; export const VEN_RULE = BUILDING_RULES.byDNA.veniceWaterNetwork;
export const MAN_LOT = PARCEL_RULES.byDNA.manhattanGrid; export const VEN_LOT = PARCEL_RULES.byDNA.veniceWaterNetwork;

export function normalizeDna(raw) {
  return normalizeStrokes(raw, R, [['t', 'a']]).map(s => (s.t === 'a' || s.t === 'b' || s.t === 'l' ? s : { ...s, t: 'a' }));
}
export const dnaKeyPart = d => { const n = normalizeDna(d); return n.length ? n.map(s => [s.x, s.z, s.r, s.s, s.t]) : null; };
const level = v => +quantize(Math.max(0, Math.min(1, v)), R.levelStep).toFixed(2);
const onB = s => s.t !== 'l'; const onL = s => s.t !== 'b';
export const buildingWeight = (strokes, base, x, z) => (strokes.length ? level(base + bumpSum(strokes, x, z, onB)) : base);
export const lotWeight = (strokes, x, z) => (strokes.length ? level(bumpSum(strokes, x, z, onL)) : 0);
export const hasLotStrokes = strokes => strokes.some(onL);

const lerp = (a, b, w) => a + (b - a) * w;
const rcache = new Map(); const tcache = new Map();
// Building rule at weight w (0 Venice, 1 Manhattan); the end points return the DNA rule objects themselves.
export function mixRule(w) {
  if (w <= 0) return VEN_RULE; if (w >= 1) return MAN_RULE; if (rcache.has(w)) return rcache.get(w);
  const V = VEN_RULE; const M = MAN_RULE; const r4 = v => +v.toFixed(4);
  const out = Object.freeze({ ...V, occupancy: r4(lerp(V.occupancy, M.occupancy, w)), maxDepth: r4(lerp(V.maxDepth, M.maxDepth, w)), floors: Object.freeze([Math.round(lerp(V.floors[0], M.floors[0], w)), Math.round(lerp(V.floors[1], M.floors[1], w))]), floorHeight: r4(lerp(V.floorHeight, M.floorHeight, w)), weights: Object.freeze(Object.fromEntries(Object.keys(V.weights).map(k => [k, r4(lerp(V.weights[k], M.weights[k], w))]))), centreRadius: Math.round(lerp(V.centreRadius, M.centreRadius, w)), dnaWeight: w });
  rcache.set(w, out); return out;
}
// Lot target at weight w; the end points return the DNA targets themselves.
export function mixTarget(w) {
  if (w <= 0) return VEN_LOT; if (w >= 1) return MAN_LOT; if (tcache.has(w)) return tcache.get(w);
  const V = VEN_LOT; const M = MAN_LOT; const r2 = v => +v.toFixed(2);
  const out = Object.freeze({ ...V, label: `mixed lots (Manhattan weight ${w})`, targetFrontage: r2(lerp(V.targetFrontage, M.targetFrontage, w)), jitter: +lerp(V.jitter, M.jitter, w).toFixed(4), maxDepth: r2(lerp(V.maxDepth, M.maxDepth, w)), minFrontage: r2(lerp(V.minFrontage, M.minFrontage, w)), minArea: Math.round(lerp(V.minArea, M.minArea, w)), dnaWeight: w });
  tcache.set(w, out); return out;
}

// Edit operations used by the page (pure).
export const addDnaStroke = (strokes, { x, z, r, s, t = 'a' }) => normalizeDna([...strokes, { x, z, r, s, t }]);
export const eraseDnaStrokes = (strokes, { x, z, r }) => normalizeDna(strokes.filter(s => Math.hypot(s.x - x, s.z - z) > r));
export const inDnaInfluence = (strokes, p) => strokes.some(s => Math.hypot(p.x - s.x, p.z - s.z) < s.r);

// ---------- Morphology metrics of a final city (render data only) ----------
const ringArea = p => { let s = 0; for (let i = 0; i < p.length; i += 1) { const a = p[i]; const b = p[(i + 1) % p.length]; s += a.x * b.z - b.x * a.z; } return Math.abs(s / 2); };
const centroid = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
// Minimum-area bounding rectangle over the hull edge directions: long side, short side, long-axis direction (0..180°).
export function footprintShape(poly) {
  let best = null;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]; const b = poly[(i + 1) % poly.length]; const L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 1e-6) continue;
    const ux = (b.x - a.x) / L; const uz = (b.z - a.z) / L; let u0 = Infinity; let u1 = -Infinity; let v0 = Infinity; let v1 = -Infinity;
    for (const p of poly) { const u = p.x * ux + p.z * uz; const v = -p.x * uz + p.z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0); if (!best || area < best.area - 1e-9) best = { area, du: u1 - u0, dv: v1 - v0, ux, uz };
  }
  if (!best) return { long: 0, short: 0, aspect: 1, axisDeg: 0 };
  const long = Math.max(best.du, best.dv); const short = Math.min(best.du, best.dv);
  const ang = best.du >= best.dv ? Math.atan2(best.uz, best.ux) : Math.atan2(best.ux, -best.uz);
  return { long, short, aspect: short > 1e-6 ? long / short : 1, axisDeg: ((ang * 180) / Math.PI + 360) % 180 };
}
const segDist = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0; return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
const median = l => { if (!l.length) return 0; const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const mean = l => (l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0);
const cv = l => { const m = mean(l); return m ? Math.sqrt(mean(l.map(v => (v - m) ** 2))) / m : 0; };
// region: stroke list (union of discs) or null (whole render). phi: authoritative water field (phi < 0 water) or null.
// axisDeg: the Manhattan grid axis; orientation is reported as the deviation of each footprint's long axis from that grid
// (0° = parallel or perpendicular to the grid, 45° = diagonal).
export function morphologyMetrics(render, { region = null, phi = null, axisDeg = 0 } = {}) {
  const inR = p => (region ? inDnaInfluence(region, p) : true);
  const lots = render.parcels.filter(p => inR(centroid(p.polygon))); const bs = render.buildings.filter(b => inR(centroid(b.polygon)));
  const roads = render.edges.filter(e => e.kind !== 'canal' && e.kind !== 'bridgeCandidate');
  const roadSegs = roads.flatMap(e => e.points.slice(1).map((b, i) => [e.points[i], b]));
  const nearRoad = p => { let d = Infinity; for (const [a, b] of roadSegs) { if (Math.abs(a.x - p.x) > d + 200 && Math.abs(b.x - p.x) > d + 200) continue; d = Math.min(d, segDist(p, a, b)); } return d; };
  const lotArea = lots.reduce((s, p) => s + ringArea(p.polygon), 0); const fp = bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)), 0);
  const shapes = bs.map(b => footprintShape(b.polygon)); const dev = shapes.map(s => { const d = (((s.axisDeg - axisDeg) % 90) + 90) % 90; return Math.min(d, 90 - d); });
  const hist = [0, 0, 0]; for (const d of dev) hist[d < 15 ? 0 : d < 30 ? 1 : 2] += 1;
  const roadD = bs.map(b => nearRoad(centroid(b.polygon)));
  // distance to water: nearest phi < 0 sample of a 2 m lattice around the buildings (capped at 60 m)
  let water = [];
  if (phi && bs.length) {
    const cs = bs.map(b => centroid(b.polygon)); const pad = 62; const x0 = Math.floor(Math.min(...cs.map(c => c.x)) - pad); const x1 = Math.ceil(Math.max(...cs.map(c => c.x)) + pad); const z0 = Math.floor(Math.min(...cs.map(c => c.z)) - pad); const z1 = Math.ceil(Math.max(...cs.map(c => c.z)) + pad);
    const wet = new Map(); for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) if (phi(x, z) < 0) { const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`; if (!wet.has(k)) wet.set(k, []); wet.get(k).push([x, z]); }
    water = cs.map(c => { let d = 60; const gx = Math.floor(c.x / 20); const gz = Math.floor(c.z / 20); for (let i = -3; i <= 3; i += 1) for (let j = -3; j <= 3; j += 1) for (const [x, z] of wet.get(`${gx + i},${gz + j}`) ?? []) d = Math.min(d, Math.hypot(x - c.x, z - c.z)); return d; });
  }
  const fronts = lots.map(p => footprintShape(p.polygon).short);
  const r1 = v => +v.toFixed(1); const r2 = v => +v.toFixed(2); const r3 = v => +v.toFixed(3);
  return {
    parcels: lots.length, buildings: bs.length, builtLots: new Set(bs.map(b => b.parcelId)).size,
    siteCoverage: lotArea ? r3(fp / lotArea) : 0, footprintM2: Math.round(fp), meanFootprintM2: bs.length ? Math.round(fp / bs.length) : 0,
    floorAreaM2: Math.round(bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)) * (b.floors ?? 0), 0)), far: lotArea ? r2(bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)) * (b.floors ?? 0), 0) / lotArea) : 0,
    meanFloors: r1(mean(bs.map(b => b.floors ?? 0))), maxFloors: Math.max(0, ...bs.map(b => b.floors ?? 0)), meanStoreyM: r2(mean(bs.filter(b => b.floors).map(b => b.height / b.floors))),
    aspect: { median: r2(median(shapes.map(s => s.aspect))), mean: r2(mean(shapes.map(s => s.aspect))) }, shortSideM: { median: r1(median(shapes.map(s => s.short))) }, longSideM: { median: r1(median(shapes.map(s => s.long))) },
    orientation: { gridAxisDeg: r1(axisDeg), meanDeviationDeg: r1(mean(dev)), within15: hist[0], from15to30: hist[1], from30to45: hist[2] },
    roadDistanceM: { median: r1(median(roadD)), mean: r1(mean(roadD)) }, waterDistanceM: phi ? { median: r1(median(water)), within20: water.filter(v => v <= 20).length } : null,
    lotWidthM: { median: r1(median(fronts)), cv: r3(cv(fronts)) },
  };
}
