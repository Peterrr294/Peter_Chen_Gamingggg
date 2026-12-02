// HYBRID-06 local density control (pure; shared by the page, the worker, the generator and the Node verifier).
//
// Design input: density strokes painted in world space, { x, z, r, s } (integer metres, signed strength -1..1 in 0.05
// steps). The field is the clamped sum of smooth bumps, so it does not depend on the order in which strokes were painted:
//     d(x, z) = clamp( Σ s_i · (1 − (|p − c_i| / r_i)²)²  for |p − c_i| < r_i ,  −1, 1 )      (quantised to 0.05)
// "Reset to Procedural" removes strokes whose centre lies under the eraser; it is an edit of the list, not a stored stroke.
//
// Response (through the building generator's existing per-location rule hook `ruleAt`, generators unchanged): at a
// parcel centroid the City DNA rule (Manhattan or Venice) is MODULATED, never replaced:
//   occupancy  d > 0: o + (1 − o)·d     d < 0: o·(1 + d)          → share of parcels that get a building
//   maxDepth   × (1 + 0.5·d)                                      → footprint depth from the street → coverage
//   floors     [min, max(min, round(max·(1 + 0.5·d)))]            → height range (the DNA's own floor height kept)
// and, one step earlier, the lot target of the frontage runs inside the field (parcel generator's existing `targetAt` hook):
//   sparser only (d < 0): targetFrontage × (1 + 0.6·|d|) (wider lots → fewer,
//   larger buildings); minFrontage, minArea and maxDepth of the DNA stay, so no lot below the DNA minimum is produced.
//   The parcel generator takes the target at a run's midpoint, so a run crossing the field edge is re-cut as a whole.
// Each parcel keeps its own stable random draw (HYBRID-05.1 parcel anchor), so raising occupancy only ADDS buildings and
// lowering it only REMOVES them; with d = 0 the DNA rule object itself is returned (bit-identical to no density).
export const DENSITY_RULES = Object.freeze({
  maxStrokes: 40, // a design input list, not a raster
  radiusM: Object.freeze({ min: 20, max: 160, default: 60 }), // brush radius (world metres)
  strength: Object.freeze({ min: 0.1, max: 1, default: 0.6 }), // brush strength per stroke
  levelStep: 0.05, // field quantisation (rule objects are cached per level)
  depthScale: 0.5, // maxDepth multiplier range ±50 %
  floorsScale: 0.5, // max floors multiplier range ±50 %
  frontageDenser: 0, // denser keeps the lots (narrower lots fall below the DNA minimum area on shallow blocks: measured 17 → 14 lots)
  frontageSparser: 0.6, // lot frontage × (1 + 0.6·|d|) when sparser
});
const R = DENSITY_RULES;
const q = (v, step) => Math.round(v / step) * step;

// HYBRID-07: the stroke list and the bump sum are shared by every painted design field (density, Urban DNA).
// extra = further stroke keys kept verbatim (e.g. the DNA trait); they take part in the canonical order.
export function normalizeStrokes(raw, rules = R, extra = []) {
  const list = (Array.isArray(raw) ? raw : raw?.strokes ?? []).map(s => ({ x: Math.round(s.x), z: Math.round(s.z), r: Math.round(Math.min(rules.radiusM.max, Math.max(rules.radiusM.min, s.r ?? rules.radiusM.default))), s: +q(Math.max(-1, Math.min(1, s.s ?? 0)), 0.05).toFixed(2), ...Object.fromEntries(extra.map(([k, def]) => [k, s[k] ?? def])) })).filter(s => Number.isFinite(s.x) && Number.isFinite(s.z) && s.s !== 0);
  const kept = list.slice(-rules.maxStrokes);
  kept.sort((a, b) => a.x - b.x || a.z - b.z || a.r - b.r || a.s - b.s || extra.reduce((c, [k]) => c || String(a[k]).localeCompare(String(b[k])), 0)); // canonical: the field is a sum (order-free)
  return kept;
}
// Raw (unclamped, unquantised) sum of the smooth bumps of the strokes that pass the filter.
export function bumpSum(strokes, x, z, keep = null) {
  let v = 0;
  for (const s of strokes) { if (keep && !keep(s)) continue; const dx = x - s.x; const dz = z - s.z; const t2 = (dx * dx + dz * dz) / (s.r * s.r); if (t2 < 1) v += s.s * (1 - t2) * (1 - t2); }
  return v;
}
export const quantize = q;
export const normalizeDensity = raw => normalizeStrokes(raw, R);
export const densityKeyPart = d => { const n = normalizeDensity(d); return n.length ? n.map(s => [s.x, s.z, s.r, s.s]) : null; };

// Field value at a point (quantised). strokes must be normalised.
export function densityAt(strokes, x, z) {
  return +q(Math.max(-1, Math.min(1, bumpSum(strokes, x, z))), R.levelStep).toFixed(2);
}

// The DNA rule modulated by a density level (cached; level 0 returns the rule itself).
const cache = new WeakMap();
export function modulateRule(rule, d) {
  if (!d) return rule;
  if (!cache.has(rule)) cache.set(rule, new Map()); const m = cache.get(rule); if (m.has(d)) return m.get(d);
  const o = rule.occupancy; const occupancy = d > 0 ? o + (1 - o) * d : o * (1 + d);
  const maxF = Math.max(rule.floors[0], Math.round(rule.floors[1] * (1 + R.floorsScale * d)));
  const out = Object.freeze({ ...rule, occupancy: +occupancy.toFixed(4), maxDepth: +(rule.maxDepth * (1 + R.depthScale * d)).toFixed(2), floors: Object.freeze([rule.floors[0], maxF]), densityLevel: d });
  m.set(d, out); return out;
}

// The DNA lot target modulated by a density level (cached; level 0 returns the target itself).
const tcache = new WeakMap();
export function modulateTarget(target, d) {
  if (!d) return target;
  if (!tcache.has(target)) tcache.set(target, new Map()); const m = tcache.get(target); if (m.has(d)) return m.get(d);
  const f = d > 0 ? 1 - R.frontageDenser * d : 1 + R.frontageSparser * -d;
  const out = Object.freeze({ ...target, targetFrontage: +Math.max(target.minFrontage, target.targetFrontage * f).toFixed(2), densityLevel: d });
  m.set(d, out); return out;
}

// Edit operations used by the page (pure).
export const addStroke = (strokes, { x, z, r, s }) => normalizeDensity([...strokes, { x, z, r, s }]);
export const eraseStrokes = (strokes, { x, z, r }) => normalizeDensity(strokes.filter(s => Math.hypot(s.x - x, s.z - z) > r));

// ---------- Metrics (final city; the influence area is the union of the stroke discs of the compared design) ----------
const ringArea = p => { let s = 0; for (let i = 0; i < p.length; i += 1) { const a = p[i]; const b = p[(i + 1) % p.length]; s += a.x * b.z - b.x * a.z; } return Math.abs(s / 2); };
const centroid = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
export const inInfluence = (strokes, p) => strokes.some(s => Math.hypot(p.x - s.x, p.z - s.z) < s.r);
// Building data used: footprint polygon / area, floorsEstimate (from the building generator); lots: parcel polygons.
export function densityMetrics(render, region = null) {
  const inR = p => (region ? inInfluence(region, p) : true);
  const lots = render.parcels.filter(p => inR(centroid(p.polygon))); const bs = render.buildings.filter(b => inR(centroid(b.polygon)));
  const lotArea = lots.reduce((s, p) => s + ringArea(p.polygon), 0); const fp = bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)), 0); const gfa = bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)) * (b.floors ?? 0), 0);
  return { parcels: lots.length, lotAreaM2: Math.round(lotArea), buildings: bs.length, builtLots: new Set(bs.map(b => b.parcelId)).size, footprintM2: Math.round(fp), siteCoverage: lotArea ? +(fp / lotArea).toFixed(3) : 0, floorAreaM2: Math.round(gfa), far: lotArea ? +(gfa / lotArea).toFixed(2) : 0, meanFloors: bs.length ? +(bs.reduce((s, b) => s + (b.floors ?? 0), 0) / bs.length).toFixed(1) : 0, meanFootprintM2: bs.length ? Math.round(fp / bs.length) : 0 };
}
