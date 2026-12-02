// A City of Cities — TWIN-05 procedural land use (opt-in, ?world=twin&zoning=1). Changes building outcomes only: roads,
// blocks and parcels (and so the RoadGraph and its cross-city join) are untouched.
//
// resolveLandUse(point, environment, neighbourhood, cityDNA, seed) decides, for one parcel (at its centroid), one of
//   urban       the City DNA's own building rule (unchanged)
//   low         the same rule with lower occupancy, shallower footprints, fewer floors (existing rule parameters)
//   productive  open ground kept clear: no building, no trees (no farm / park asset exists; the ground stays terrain)
//   natural     no building; the existing vegetation may grow on the parcel
// Inputs are real data only:
//   terrain     slope against the City DNA's own road slope limit (the chunk's fields)
//   flood       low-lying land near water: within floodplain.distanceM of water and less than floodplain.riseM above its surface
//   access      distance to an arterial (primary, secondary, bridge) of the chunk's network
//   intensity   neighbouring development: road-covered share of the land around the point
//   pressure    distance to the city's origin (development pressure falls with distance; half at pressureHalfM)
//   noise       one smooth field in world coordinates seeded by the world seed (spatially correlated, continuous at chunk edges)
// No input is a chunk id, and nothing depends on the order chunks were grown. Parcels that do not exist (water, unsuitable
// land) are never created here.
import { worldNoise } from './landUseNoise.js';

export { worldNoise };
export const LAND_USE = Object.freeze({ urban: 'urban', low: 'low', productive: 'productive', natural: 'natural' });
export const LAND_USE_RULES = Object.freeze({
  riparianM: 30, // m; parcels this close to water stay natural (river corridors pass through the city)
  floodplain: { distanceM: 160, riseM: 4 }, // low-lying land: within distanceM of water and less than riseM above its surface
  accessM: 260, // m from an arterial at which road access counts as zero
  intensityRadiusM: 200, // m; window for neighbouring development (clipped to the chunk, divided by its clipped area)
  fullShare: { grid: 0.36, organic: 0.15 }, // road-covered share that counts as fully developed: upper quartile measured per road strategy in the TWIN-04 world (A)
  pressureHalfM: 2400, // m from the city origin at which development pressure is one half (A)
  noise: { scaleM: 420, amplitude: 0.12 }, // correlation length of the local variation; ± added to the suitability
  weights: { terrain: 0.2, access: 0.15, intensity: 0.15, pressure: 0.5, flood: 0.35 }, // flood is subtracted
  thresholds: { natural: 0.3, productive: 0.42, low: 0.55 }, // suitability below → natural / productive / low; above → urban (A)
  low: { occupancy: 0.5, depth: 0.6, floors: 0.25 }, // low-density rule = DNA rule × these (occupancy, maxDepth, top floor)
});

// TWIN-06: frontier worlds already thin out through their road footprint, so distance from the origin weighs less (reviewed
// on seeds 6202, 6203, 6209; see TWIN-06). The TWIN-05 profile stays the default for ?zoning=1 on the TWIN-04 world.
export const LAND_USE_PROFILES = Object.freeze({
  twin05: LAND_USE_RULES,
  frontier: Object.freeze({ ...LAND_USE_RULES, weights: { terrain: 0.25, access: 0.2, intensity: 0.3, pressure: 0.2, flood: 0.35 } }),
});

const clamp01 = v => Math.max(0, Math.min(1, v));

export function resolveLandUse(point, environment, neighbourhood, cityDNA, seed, R = LAND_USE_RULES) {
  const terrain = clamp01(1 - environment.slopeDeg / environment.slopeLimitDeg);
  const flood = clamp01(1 - environment.waterM / R.floodplain.distanceM) * clamp01(1 - environment.riseM / R.floodplain.riseM);
  const access = clamp01(1 - neighbourhood.arterialM / R.accessM);
  const intensity = clamp01(neighbourhood.roadShare / neighbourhood.fullShare);
  const pressure = 0.5 ** (neighbourhood.originM / R.pressureHalfM);
  const noise = (worldNoise(point.x, point.z, seed, R.noise.scaleM) - 0.5) * 2 * R.noise.amplitude;
  const W = R.weights;
  const suitability = +(W.terrain * terrain + W.access * access + W.intensity * intensity + W.pressure * pressure - W.flood * flood + noise).toFixed(4);
  const terms = { terrain: +terrain.toFixed(3), flood: +flood.toFixed(3), access: +access.toFixed(3), intensity: +intensity.toFixed(3), pressure: +pressure.toFixed(3), noise: +noise.toFixed(3) };
  if (environment.waterM < R.riparianM) return { category: LAND_USE.natural, suitability, terms, provenance: `river corridor: water ${environment.waterM} m < ${R.riparianM} m` };
  const category = suitability < R.thresholds.natural ? LAND_USE.natural : suitability < R.thresholds.productive ? LAND_USE.productive : suitability < R.thresholds.low ? LAND_USE.low : LAND_USE.urban;
  return { category, suitability, terms, provenance: `${cityDNA.id}: ${W.terrain}·terrain ${terms.terrain} + ${W.access}·access ${terms.access} + ${W.intensity}·intensity ${terms.intensity} + ${W.pressure}·pressure ${terms.pressure} − ${W.flood}·flood ${terms.flood} + noise ${terms.noise} = ${suitability}` };
}

// One chunk: fields + its generated network → ruleAt(x, z, baseRule) for the building generator, and the decisions taken.
export function createLandUse({ fields, network, dnaId, baseRule, strategy, slopeLimitDeg, origin, seed }, R = LAND_USE_RULES) {
  const { columns, spacing, size, originX, originZ } = fields.grid; const n = fields.height.length; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const cellOf = (x, z) => { const c = Math.min(columns - 1, Math.max(0, Math.round((x - x0) / spacing))); const r = Math.min(columns - 1, Math.max(0, Math.round((z - z0) / spacing))); return r * columns + c; };
  const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  // Multi-source chamfer distance (metres) up to cap; optional label carried from the nearest source.
  const spread = (isSource, capM, labelOf = null) => { const dist = new Float32Array(n).fill(capM); const label = labelOf ? new Float32Array(n).fill(NaN) : null; const queue = [];
    for (let i = 0; i < n; i += 1) if (isSource(i)) { dist[i] = 0; if (label) label[i] = labelOf(i); queue.push(i); }
    for (let h = 0; h < queue.length; h += 1) { const i = queue[h]; const r = Math.floor(i / columns); const c = i % columns;
      for (const [dr, dc, w] of N8) { const rr = r + dr; const cc = c + dc; if (rr < 0 || cc < 0 || rr >= columns || cc >= columns) continue; const j = rr * columns + cc; const d = dist[i] + w * spacing; if (d < dist[j] && d < capM) { dist[j] = d; if (label) label[j] = label[i]; queue.push(j); } } }
    return { dist, label }; };
  // Road raster (with width) and arterial cells.
  const road = new Uint8Array(n); const arterial = new Uint8Array(n);
  for (const e of network.edges) {
    if (e.kind === 'canal') continue; const art = ['primary', 'secondary', 'bridge'].includes(e.roadClass); const rad = Math.max(spacing / 2, (e.width ?? 6) / 2); const rc = Math.ceil(rad / spacing);
    for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / spacing));
      for (let s = 0; s <= steps; s += 1) { const i = cellOf(a.x + ((b.x - a.x) * s) / steps, a.z + ((b.z - a.z) * s) / steps); const r0 = Math.floor(i / columns); const c0 = i % columns; if (art) arterial[i] = 1;
        for (let dr = -rc; dr <= rc; dr += 1) for (let dc = -rc; dc <= rc; dc += 1) { const r = r0 + dr; const c = c0 + dc; if (r >= 0 && c >= 0 && r < columns && c < columns && Math.hypot(dr, dc) * spacing <= rad + spacing / 2) road[r * columns + c] = 1; } } }
  }
  const access = spread(i => arterial[i] === 1, R.accessM + spacing).dist;
  const water = spread(i => fields.waterMask[i] === 1, R.floodplain.distanceM + spacing, i => (Number.isFinite(fields.waterSurface?.[i]) ? fields.waterSurface[i] : fields.height[i]));
  const sat = new Float64Array((columns + 1) * (columns + 1)); const W = columns + 1;
  for (let r = 0; r < columns; r += 1) for (let c = 0; c < columns; c += 1) sat[(r + 1) * W + c + 1] = road[r * columns + c] + sat[r * W + c + 1] + sat[(r + 1) * W + c] - sat[r * W + c];
  const rw = Math.round(R.intensityRadiusM / spacing);
  const share = i => { const r = Math.floor(i / columns); const c = i % columns; const r0 = Math.max(0, r - rw); const r1 = Math.min(columns - 1, r + rw); const c0 = Math.max(0, c - rw); const c1 = Math.min(columns - 1, c + rw); const sum = sat[(r1 + 1) * W + c1 + 1] - sat[r0 * W + c1 + 1] - sat[(r1 + 1) * W + c0] + sat[r0 * W + c0]; return sum / ((r1 - r0 + 1) * (c1 - c0 + 1)); };
  const low = { ...baseRule, occupancy: +(baseRule.occupancy * R.low.occupancy).toFixed(3), maxDepth: Math.max(8, Math.round(baseRule.maxDepth * R.low.depth)), floors: [baseRule.floors[0], Math.max(baseRule.floors[0], Math.ceil(baseRule.floors[1] * R.low.floors))] };
  const open = { ...baseRule, occupancy: 0 };
  const decisions = new Map();
  const decide = (x, z) => {
    const key = `${x},${z}`; if (decisions.has(key)) return decisions.get(key);
    const i = cellOf(x, z); const waterM = Math.round(water.dist[i]); const surface = water.label[i]; const riseM = Number.isFinite(surface) ? Math.max(0, fields.height[i] - surface) : Infinity;
    const env = { slopeDeg: fields.slope[i], slopeLimitDeg, waterM, riseM };
    const nb = { arterialM: Math.round(access[i]), roadShare: share(i), fullShare: R.fullShare[strategy] ?? R.fullShare.grid, originM: Math.round(Math.hypot(x - origin.x, z - origin.z)) };
    const d = resolveLandUse({ x, z }, env, nb, { id: dnaId }, seed, R);
    const record = { x: +x.toFixed(2), z: +z.toFixed(2), ...d, slopeDeg: +env.slopeDeg.toFixed(2), waterM, riseM: Number.isFinite(riseM) ? +riseM.toFixed(2) : null, arterialM: nb.arterialM, roadShare: +nb.roadShare.toFixed(4), originM: nb.originM };
    decisions.set(key, record); return record;
  };
  // ruleAt(x, z, rule): rule = the base rule at that point (the DNA rule, or ORIGIN-04's local rule). Urban returns it unchanged.
  const ruleAt = (x, z, rule = baseRule) => { const d = decide(x, z); if (d.category === LAND_USE.urban) return rule; if (d.category === LAND_USE.low) return rule === baseRule ? low : { ...rule, occupancy: rule.occupancy * R.low.occupancy }; return open; };
  const summary = () => { const counts = { urban: 0, low: 0, productive: 0, natural: 0 }; for (const d of decisions.values()) counts[d.category] += 1; return counts; };
  return { ruleAt, decisions, summary };
}
