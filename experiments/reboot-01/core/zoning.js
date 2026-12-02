// REBOOT-01-G1 zoning and fitness (PCG 07 city morphology & zoning, PCG 08 fitness). Pure functions of the plan, the
// origins and the block / lot frontage, so Node, the worker, replay and the page agree. A zone is read from spatial
// position only: arterial frontage and city cores -> commercial, collectors -> mixed, open plates and waterfront
// plazas -> civic / green, quiet interiors -> residential. Geometry only follows the zone in worlds that contain a DNA
// other than Manhattan / Venice (blockGeometry gates it), so the legacy two-city worlds keep every hash.
import { C, cellEdges, influenceAt } from './plan.js';
import { hash01 } from './rng.js';
import { getCityDNA, templateOf } from './cityRegistry.js';

export const ZONES = Object.freeze(['commercial', 'mixed', 'residential', 'civic']);
export const ZONE_LABEL = Object.freeze({ commercial: 'Commercial', mixed: 'Mixed', residential: 'Residential', civic: 'Civic/Green' });
// muted cartographic tints for the Zones overlay
export const ZONE_COLOR = Object.freeze({ commercial: '#b56a5c', mixed: '#c99a5a', residential: '#d4ad3f', civic: '#7f9e7b' });
// spatial thresholds (m): within CORE_M of an origin is the city's commercial core; arterial frontage counts as commercial
// within ARTERIAL_CORE_M; a share CIVIC_WATER of quiet waterfront blocks becomes a civic waterfront plaza front; a block
// is mixed when at least MIXED_SHARE of its bounding edges are collectors (its collector lots are mixed anyway, see lotZone)
export const ZONING = Object.freeze({ CORE_M: 260, ARTERIAL_CORE_M: 700, CIVIC_WATER: 0.3, MIXED_SHARE: 0.5 });

// Core and arterial catchments in metres, quiet quay civic share, and collector frontage share.
const DISTRICTS = {
  manhattan: [290, 760, 0.26, 0.45],
  chicago: [250, 650, 0.42, 0.50],
  venice: [125, 380, 0.58, 0.38],
  amsterdam: [150, 460, 0.44, 0.42],
  paris: [175, 780, 0.52, 0.34],
  barcelona: [170, 570, 0.35, 0.35],
  lisbon: [135, 450, 0.50, 0.46],
  santorini: [85, 260, 0.65, 0.57],
  tokyo: [175, 430, 0.30, 0.55],
  kyoto: [105, 320, 0.55, 0.52],
  fez: [105, 360, 0.36, 0.37],
  singapore: [225, 660, 0.63, 0.45],
};

// Each row is [minimum floors, maximum floors, built depth ratio, frontage width ratio].
// Entries follow ZONES order. Depth sets back the inner edge and leaves room for courts.
const PROPORTIONS = {
  manhattan: [[10, 18, 1.12, 1.20], [6, 11, 1.00, 1], [4, 7, 0.80, 0.85], [3, 7, 0.65, 1.2]],
  chicago: [[9, 16, 1.08, 1.15], [5, 8, 1.00, 1], [3, 5, 0.78, 0.82], [3, 6, 0.68, 1.12]],
  venice: [[4, 5, 1.08, 1.18], [3, 5, 1.00, 1], [3, 4, 0.85, 0.93], [2, 4, 0.65, 1.28]],
  amsterdam: [[4, 5, 1.08, 1.12], [4, 5, 1.00, 0.92], [3, 4, 0.74, 0.85], [2, 3, 0.62, 1.4]],
  paris: [[6, 6, 1.02, 1.02], [6, 6, 1.00, 1], [6, 6, 0.92, 1], [2, 4, 0.55, 1.25]],
  barcelona: [[5, 6, 1.05, 1.09], [5, 6, 0.96, 1], [4, 5, 0.73, 1], [2, 4, 0.58, 1.15]],
  lisbon: [[4, 5, 0.98, 1.04], [3, 5, 0.90, 1], [2, 4, 0.72, 0.88], [2, 3, 0.60, 1.25]],
  santorini: [[2, 3, 1.05, 1.08], [2, 2, 0.92, 1], [1, 2, 0.72, 0.87], [1, 1, 0.60, 1.20]],
  tokyo: [[8, 16, 1.22, 1.65], [3, 6, 0.92, 1.14], [2, 3, 0.68, 0.82], [2, 4, 0.65, 1.32]],
  kyoto: [[2, 2, 1.00, 0.94], [2, 3, 0.89, 1], [1, 2, 0.76, 0.89], [1, 2, 0.53, 1.38]],
  fez: [[2, 3, 0.94, 0.80], [2, 4, 0.95, 0.96], [2, 3, 1.05, 1.13], [1, 3, 0.65, 1.18]],
  singapore: [[12, 25, 1.08, 1.20], [6, 12, 0.89, 1], [3, 6, 0.68, 0.88], [2, 4, 0.54, 1.22]],
};

// Coastal transition and suburban rhythm (metres). A block with any lattice corner within COASTAL_M of the island shore is open
// waterfront (park, or a paved campo for small Venice-weighted blocks). Beyond GREEN_FROM_M from the nearest origin a
// deterministic share of blocks (GREEN_MIN at GREEN_FROM_M rising to GREEN_MAX at GREEN_FULL_M) stays open meadow / park.
// Building heights taper with the same distance: full skyline inside CORE_TALL_M (towers also on commercial lots up to
// HUB_TALL_M), mid-rise cap toward MID_M, low-rise cap beyond.
export const RHYTHM = Object.freeze({ COASTAL_M: 240, GREEN_FROM_M: 750, GREEN_FULL_M: 1100, GREEN_MIN: 0.28, GREEN_MAX: 0.36, CORE_TALL_M: 450, HUB_TALL_M: 700, MID_M: 1100, MID_CAP_M: 40, LOW_CAP_M: 15 });
export function rhythmBlockType(seed, block, coastM, originM, type) {
  if (type !== 'urban') return type;
  const open = () => (block.sV >= 0.5 && block.cells.length <= 2 ? 'campo' : 'park');
  if (coastM < RHYTHM.COASTAL_M) return open();
  if (originM > RHYTHM.GREEN_FROM_M) {
    const t = Math.min(1, (originM - RHYTHM.GREEN_FROM_M) / (RHYTHM.GREEN_FULL_M - RHYTHM.GREEN_FROM_M));
    if (hash01(seed, block.key, 61) < RHYTHM.GREEN_MIN + (RHYTHM.GREEN_MAX - RHYTHM.GREEN_MIN) * t) return open();
  }
  return type;
}
// height cap (m above the lot ground) and tower permission at `originM` from the nearest origin; `roll` in [0, 1) varies
// the cap per lot so the tapering rings keep an uneven skyline
export function rhythmHeight(originM, zone, roll) {
  if (originM <= RHYTHM.CORE_TALL_M) return { cap: Infinity, tower: true };
  const tower = zone === 'commercial' && originM <= RHYTHM.HUB_TALL_M;
  const t = Math.min(1, (originM - RHYTHM.CORE_TALL_M) / (RHYTHM.MID_M - RHYTHM.CORE_TALL_M));
  const base = originM > RHYTHM.MID_M ? RHYTHM.LOW_CAP_M : 70 + (RHYTHM.MID_CAP_M - 70) * t;
  return { cap: base * (0.8 + 0.4 * roll), tower };
}
export const usesCityZoning =origins => origins.some(o => o.dna !== 'manhattan' && o.dna !== 'venice');
// Custom cities: the template DNA's rows with the floor range scaled by massing.heightScale (citySchema.js), cached per id.
const customRows = new Map();
export function zoneProportions(dna, zone) {
  const i = ZONES.indexOf(zone); const own = PROPORTIONS[dna]; if (own) return own[i] ?? PROPORTIONS.manhattan[i];
  const city = getCityDNA(dna); const tpl = PROPORTIONS[templateOf(dna)]; if (!city || !tpl) return PROPORTIONS.manhattan[i];
  let rows = customRows.get(dna); if (!rows || rows.city !== city) {
    const k = city.massing?.heightScale ?? 1; rows = tpl.map(([a, b, d, f]) => { const lo = Math.max(1, Math.round(a * k)); return [lo, Math.max(lo, Math.round(b * k)), d, f]; }); rows.city = city; customRows.set(dna, rows); }
  return rows[i];
}

function nearest(origins, x, z) { let d = Infinity; for (const o of origins) d = Math.min(d, Math.hypot(o.x - x, o.z - z)); return d; }
export function blockTraits(plan, block, mixedShare = ZONING.MIXED_SHARE) {
  const F = plan.F; let arterial = false, water = false, fronts = 0, coll = 0;
  for (const c of block.cells) for (const e of cellEdges(F, c)) { const k = plan.cls[e]; if (!k) continue; fronts++; if (k === C.AVENUE || k === C.BRIDGE) arterial = true; else if (k === C.COLLECTOR) coll++; else if (k === C.CANAL || k === C.EDGE) water = true; }
  return { arterial, collector: fronts > 0 && coll / fronts >= mixedShare, water };
}
// block-level zone from the plan only (also used for planned, not yet generated blocks)
export function blockZone(plan, origins, block, seed = 0) {
  if (block.type !== 'urban') return 'civic';
  if (usesCityZoning(origins)) {
    const { dominantDna } = influenceAt(origins, block.cx, block.cz);
    const origin = origins.find(o => o.dna === dominantDna);
    const [core, arterial, civicWater, mixedShare] = DISTRICTS[dominantDna] ?? DISTRICTS[templateOf(dominantDna)] ?? DISTRICTS.manhattan;
    const t = blockTraits(plan, block, mixedShare);
    const d = origin ? Math.hypot(origin.x - block.cx, origin.z - block.cz) : Infinity;
    if (d < core || (t.arterial && d < arterial)) return 'commercial';
    if (t.water && !t.arterial && d > core && hash01(seed, block.key, 11) < civicWater) return 'civic';
    return t.collector || t.arterial ? 'mixed' : 'residential';
  }
  const t = blockTraits(plan, block); const d = nearest(origins, block.cx, block.cz);
  if (d < ZONING.CORE_M || (t.arterial && d < ZONING.ARTERIAL_CORE_M)) return 'commercial';
  if (t.collector || t.arterial) return 'mixed';
  if (t.water && hash01(seed, block.key, 11) < ZONING.CIVIC_WATER) return 'civic';
  return 'residential';
}
// lot-level refinement from the lot's own frontage: avenue / bridge -> commercial, collector -> mixed (commercial in a
// commercial block); inside a commercial block only corner lots stay commercial, the rest of its street lots are mixed
export function lotZone(blockZ, frontKind, frontClass, dna) {
  if (dna) {
    if (blockZ === 'civic') return 'civic';
    if (blockZ === 'commercial' && (dna === 'tokyo' || dna === 'fez' || dna === 'kyoto' || dna === 'paris' || dna === 'singapore')) {
      return frontKind === 'back' ? 'mixed' : 'commercial';
    }
  }
  if (frontClass === C.AVENUE || frontClass === C.BRIDGE) return 'commercial';
  if (frontClass === C.COLLECTOR) return blockZ === 'commercial' ? 'commercial' : 'mixed';
  if (blockZ === 'commercial') return frontKind === 'corner' ? 'commercial' : 'mixed';
  return blockZ;
}
export const FACADE_ZONE = Object.freeze({ commercial: 1, mixed: 0, residential: 2, civic: 3 });
// Fitness (0-100) of a block under a directive: half the directive's own spatial preference (bias 0..1, the same function
// World.candidates uses; Balanced has none, so its term is compactness = closeness to the nearest origin), half the
// affinity of the block's zone for that directive.
const AFFINITY = {
  balanced: { commercial: 0.7, mixed: 0.8, residential: 0.7, civic: 0.6 },
  core: { commercial: 1, mixed: 0.6, residential: 0.25, civic: 0.4 },
  corridor: { commercial: 0.6, mixed: 1, residential: 0.4, civic: 0.3 },
  green: { commercial: 0.1, mixed: 0.3, residential: 0.6, civic: 1 },
};
export function fitness(zone, directive, bias, nearestM) {
  const a = (AFFINITY[directive] ?? AFFINITY.balanced)[zone] ?? 0.5;
  const term = directive === 'balanced' || bias == null ? Math.max(0, 1 - nearestM / 1500) : bias;
  return Math.round(100 * (0.5 * term + 0.5 * a));
}
export { nearest as nearestOriginM };
