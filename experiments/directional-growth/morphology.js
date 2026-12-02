// A City of Cities — GROWTH-02B contextual block morphology (pure; Node and the page's worker).
//
// A layer between parcels and building massing. For every block it reads the authoritative geometry (block polygon, its
// road frontages with their classes, region-edge and water contacts, parcel frontages, corners at real intersections,
// the city height centre) into a spatial context, decides which morphology rules are eligible (hard geometric
// constraints), picks among them by the DNA policy and a density allocation, and expresses the decision as one building
// rule per parcel. The existing building generator then masses every parcel through its public per-parcel `ruleAt` hook,
// so footprints stay inside the parcel setbacks and use the same terrain, plinth and RNG chain as before.
//
//   context  → eligibility (hard) → DNA preference → density allocation → seeded variation among valid alternatives
//
// No road class, land use or relation is invented: a context field that the geometry does not carry stays null.
import { SeededRandom } from '../flavor-clash-prototype/world/SeededRandom.js';
import { BUILDING_RULES } from '../seed-terrain/buildingRules.js';

export const MORPHOLOGY_VERSION = 'G02B/v1';

// DNA policies. Only Manhattan has one in this milestone; any other DNA returns no plan (its buildings stay unchanged).
// Public parameters (each a spatial quantity):
//   ringDepthM          perimeter-block building depth from every street front (m)
//   minCourtWidthM      clear width the courtyard must keep between opposite rings (m)
//   courtIntensityMax   perimeter blocks only where the city-centre intensity is below this (density allocation)
//   wallDepthM          street-wall building depth from the street front (m), capped by the lot depth − rear yard
//   minRearYardM        rear yard a street-wall lot keeps behind its building (m)
//   wallFloors          street-wall cornice range, low → high intensity (floors)
//   courtFloors         perimeter-block cornice range (floors)
//   cornerAccentFloors  extra floors at a real intersection, by the classes of the two meeting roads
//   intensityRadiusM    reach of the city-centre intensity (m)
export const MORPHOLOGY_POLICY = Object.freeze({
  manhattanGrid: Object.freeze({
    preference: ['perimeter', 'streetWall'], // tried in this order where eligible; 'base' is the fallback
    ringDepthM: 14,
    minCourtWidthM: 14,
    courtIntensityMax: 0.5,
    wallDepthM: 26,
    minRearYardM: 5,
    wallFloors: Object.freeze([8, 26]),
    courtFloors: Object.freeze([5, 8]),
    cornerAccentFloors: Object.freeze({ 'primary+primary': 4, 'primary+secondary': 2, 'secondary+secondary': 1 }),
    intensityRadiusM: 1100,
  }),
});
// Fixed (not public) tolerances.
const FIX = Object.freeze({ partyWallSetbackM: 0.25, minRectangularity: 0.85, minFrontedShare: 0.9, minRun: 2, cornerMinAngleDeg: 45, minBlockParcels: 8, recessM: 6 });

const centroidOf = parcel => [parcel.polygon.reduce((sum, p) => sum + p.x, 0) / parcel.polygon.length, parcel.polygon.reduce((sum, p) => sum + p.z, 0) / parcel.polygon.length]; // exactly as BuildingGenerator
const keyOf = (x, z) => `${x}|${z}`;
const ringArea = r => { let s = 0; for (let i = 0; i < r.length; i += 1) { const a = r[i]; const b = r[(i + 1) % r.length]; s += a.x * b.z - b.x * a.z; } return Math.abs(s) / 2; };
const frame = (poly, deg) => { const a = -deg * Math.PI / 180; const c = Math.cos(a); const s = Math.sin(a); const xs = []; const zs = []; for (const p of poly) { xs.push(p.x * c - p.z * s); zs.push(p.x * s + p.z * c); } const L = Math.max(...xs) - Math.min(...xs); const W = Math.max(...zs) - Math.min(...zs); return { long: Math.max(L, W), short: Math.min(L, W) }; };
const lineDeg = line => { const a = line[0]; const b = line[line.length - 1]; return Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI; };
const lineAngle = (d1, d2) => { const d = Math.abs(((d1 - d2) % 180) + 180) % 180; return Math.min(d, 180 - d); };

// ---------- 1. spatial context ----------
// One record per block (world coordinates, authoritative geometry only).
export function blockContexts(blocks, parcels, centre, policy) {
  const byBlock = new Map(); for (const p of parcels) { if (!byBlock.has(p.blockId)) byBlock.set(p.blockId, []); byBlock.get(p.blockId).push(p); }
  const out = [];
  for (const b of blocks) {
    const ps = byBlock.get(b.id); if (!ps?.length) continue;
    const axis = b.metrics?.principalAxisDeg ?? 0; const dims = frame(b.polygon, axis);
    const roads = (b.adjacentRoads ?? []).filter(r => r.kind === 'road' || r.kind === undefined);
    const classes = [...new Set(roads.map(r => r.roadClass))].sort();
    const perimeter = b.metrics?.perimeter ?? null; const fronted = roads.reduce((s, r) => s + r.frontage, 0);
    const dx = b.centroid.x - centre.x; const dz = b.centroid.z - centre.z;
    const corners = ps.filter(p => p.frontageLines.length >= 2 && new Set(p.frontages.map(f => f.edgeId)).size >= 2 && maxPairAngle(p.frontageLines) >= FIX.cornerMinAngleDeg);
    const runs = new Map(); for (const p of ps) { if (corners.includes(p) || !p.frontages.length) continue; const k = p.frontageRoadId; if (!runs.has(k)) runs.set(k, []); runs.get(k).push(p); }
    out.push({
      blockId: b.id, stableKey: b.stableKey ?? b.id, centroid: { x: b.centroid.x, z: b.centroid.z },
      area: b.area, longM: dims.long, shortM: dims.short, rectangularity: b.area / Math.max(1, dims.long * dims.short), axisDeg: axis,
      roadClasses: classes, frontedShare: perimeter ? fronted / perimeter : null,
      regionEdgeM: b.boundaryEdges?.chunkBoundaryLength ?? 0, waterEdgeM: b.boundaryEdges?.waterLength ?? 0,
      clipped: Boolean(b.clippedByBoundary), buildable: b.buildableStatus, maxSlopeDeg: b.terrainStats?.maxSlope ?? null,
      parcels: ps.length, parcelDepthM: median(ps.map(p => p.depth)), parcelFrontageM: median(ps.map(p => p.frontageLength)),
      withoutFrontage: ps.filter(p => !p.frontages.length).length,
      corners: corners.map(p => ({ parcelId: p.id, classes: p.frontages.map(f => f.roadClass).sort().join('+') })),
      runs: [...runs.entries()].map(([roadId, list]) => ({ roadId, roadClass: list[0].frontages.find(f => f.edgeId === roadId)?.roadClass ?? list[0].frontages[0].roadClass, parcels: list.map(p => p.id) })),
      intensity: Math.exp(-(dx * dx + dz * dz) / policy.intensityRadiusM ** 2), // city-centre intensity (the generator's own height centre)
    });
  }
  return out;
}
const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
function maxPairAngle(lines) { let best = 0; for (let i = 0; i < lines.length; i += 1) for (let j = i + 1; j < lines.length; j += 1) best = Math.max(best, lineAngle(lineDeg(lines[i]), lineDeg(lines[j]))); return best; }

// ---------- 2. eligibility (hard constraints) ----------
export function eligibility(ctx, policy) {
  const why = {};
  const perimeterFails = [];
  if (ctx.buildable !== 'buildable') perimeterFails.push(`block ${ctx.buildable}`);
  if (ctx.regionEdgeM > 1) perimeterFails.push(`cut by a region edge (${ctx.regionEdgeM.toFixed(0)} m)`);
  if (ctx.waterEdgeM > 1) perimeterFails.push(`water edge (${ctx.waterEdgeM.toFixed(0)} m): no street front to close the ring`);
  if (ctx.rectangularity < FIX.minRectangularity) perimeterFails.push(`rectangularity ${ctx.rectangularity.toFixed(2)} < ${FIX.minRectangularity}`);
  if (ctx.frontedShare !== null && ctx.frontedShare < FIX.minFrontedShare) perimeterFails.push(`street frontage ${(ctx.frontedShare * 100).toFixed(0)} % of the perimeter`);
  const need = 2 * policy.ringDepthM + policy.minCourtWidthM;
  if (ctx.shortM < need) perimeterFails.push(`short side ${ctx.shortM.toFixed(0)} m < ${need} m (two rings + court)`);
  if (ctx.parcels < FIX.minBlockParcels) perimeterFails.push(`${ctx.parcels} lots < ${FIX.minBlockParcels}`);
  if (ctx.withoutFrontage) perimeterFails.push(`${ctx.withoutFrontage} lots without a street front`);
  why.perimeter = perimeterFails.length ? { eligible: false, reasons: perimeterFails } : { eligible: true };
  const wallRuns = ctx.runs.filter(r => r.parcels.length >= FIX.minRun);
  why.streetWall = ctx.buildable === 'unbuildable' ? { eligible: false, reasons: ['block unbuildable'] } : wallRuns.length ? { eligible: true, runs: wallRuns.length } : { eligible: false, reasons: [`no frontage run of ≥ ${FIX.minRun} lots on one street`] };
  why.corner = { eligible: ctx.corners.length > 0, count: ctx.corners.length };
  return why;
}

// ---------- 3. selection + per-parcel rules ----------
// Returns { version, dna, blocks: [{ context, eligibility, chosen, why, variation }], ruleAt(x, z), parcelRule: Map }
export function planMorphology({ blocks, parcels, dna, centre, worldSeed, perimeterFailures = new Map() }) {
  const policy = MORPHOLOGY_POLICY[dna]; if (!policy) return null;
  const base = BUILDING_RULES.byDNA[dna];
  const pById = new Map(parcels.map(p => [p.id, p]));
  const parcelRule = new Map(); // parcelId → { rule, tags }
  const decided = [];
  const rules = new Map(); // dedupe frozen rule objects
  const ruleOf = (maxDepth, floors, tag) => { const k = `${maxDepth}|${floors}|${tag}`; if (!rules.has(k)) rules.set(k, Object.freeze({ ...base, occupancy: 1, sideSetback: FIX.partyWallSetbackM, maxDepth, floors: Object.freeze([floors, floors]), morphology: tag })); return rules.get(k); };
  const lerp = (r, t) => Math.round(r[0] + (r[1] - r[0]) * Math.max(0, Math.min(1, t)));
  for (const ctx of blockContexts(blocks, parcels, centre, policy)) {
    const el = eligibility(ctx, policy);
    if (perimeterFailures.has(ctx.blockId)) el.perimeter = { eligible: false, reasons: [perimeterFailures.get(ctx.blockId)] };
    const rnd = new SeededRandom(worldSeed, 'morphology', MORPHOLOGY_VERSION, dna, ctx.stableKey); // own stream; never the generator's
    let chosen = 'base'; let why = 'no eligible morphology rule: DNA base rule';
    for (const name of policy.preference) {
      if (!el[name].eligible) continue;
      if (name === 'perimeter' && ctx.intensity >= policy.courtIntensityMax) continue; // density allocation: dense core keeps walls
      chosen = name; why = name === 'perimeter' ? `perimeter eligible and intensity ${ctx.intensity.toFixed(2)} < ${policy.courtIntensityMax}` : el.perimeter.eligible ? `intensity ${ctx.intensity.toFixed(2)} ≥ ${policy.courtIntensityMax}: dense street wall preferred` : `perimeter ineligible (${el.perimeter.reasons.join('; ')}): street wall`;
      break;
    }
    const variation = {};
    const corners = new Map(ctx.corners.map(c => [c.parcelId, c]));
    if (chosen === 'perimeter') {
      const cornice = lerp(policy.courtFloors, ctx.intensity / policy.courtIntensityMax) + (rnd.next() < 0.5 ? 0 : 1);
      variation.cornice = cornice;
      for (const p of parcels.filter(q => q.blockId === ctx.blockId)) {
        const c = corners.get(p.id);
        parcelRule.set(p.id, c ? { rule: ruleOf(policy.ringDepthM, cornice + 1, 'perimeter+corner'), tags: ['perimeter', 'corner'], corner: c.classes } : { rule: ruleOf(policy.ringDepthM, cornice, 'perimeter'), tags: ['perimeter'] });
      }
    } else if (chosen === 'streetWall') {
      const runRule = new Map();
      const patterns = ['flat', 'alternate', 'riseToCorners']; const depthPatterns = ['uniform', 'alternateRecess'];
      for (const run of ctx.runs) {
        if (run.parcels.length < FIX.minRun) continue;
        const cornice = lerp(policy.wallFloors, ctx.intensity) + (run.roadClass === 'primary' ? 2 : 0) + Math.floor(rnd.next() * 3) - 1;
        const pattern = patterns[Math.floor(rnd.next() * patterns.length)]; const depthPattern = depthPatterns[Math.floor(rnd.next() * depthPatterns.length)];
        variation[`run:${run.roadId}`] = { cornice, pattern, depthPattern, roadClass: run.roadClass };
        // order along the run (frontage axis), so 'alternate' and 'riseToCorners' follow the street
        const list = run.parcels.map(id => pById.get(id)); const ax = (list[0].orientation?.frontageAxisDeg ?? 0) * Math.PI / 180;
        list.sort((a, b) => { const [ax1, az1] = centroidOf(a); const [bx1, bz1] = centroidOf(b); return (ax1 * Math.cos(ax) + az1 * Math.sin(ax)) - (bx1 * Math.cos(ax) + bz1 * Math.sin(ax)); });
        const depthFor = p => Math.max(4, Math.min(policy.wallDepthM, p.depth - policy.minRearYardM));
        list.forEach((p, i) => {
          const fromEnd = Math.min(i, list.length - 1 - i);
          const floors = pattern === 'flat' ? cornice : pattern === 'alternate' ? cornice + (i % 2) : cornice + (fromEnd === 0 ? 1 : 0);
          const d = depthFor(p); const depth = depthPattern === 'alternateRecess' && i % 2 === 1 ? Math.max(4, d - FIX.recessM) : d;
          parcelRule.set(p.id, { rule: ruleOf(+depth.toFixed(2), floors, 'streetWall'), tags: ['streetWall'], run: run.roadId });
        });
        runRule.set(run.roadId, cornice);
      }
      // corners: full lot depth to both streets, the taller of the two meeting walls + an accent by the two road classes
      for (const [pid, c] of corners) {
        const p = pById.get(pid); const meet = p.frontages.map(f => runRule.get(f.edgeId)).filter(Number.isFinite);
        const accent = policy.cornerAccentFloors[c.classes] ?? 0; const floors = (meet.length ? Math.max(...meet) : lerp(policy.wallFloors, ctx.intensity)) + accent;
        parcelRule.set(pid, { rule: ruleOf(+Math.max(4, p.depth).toFixed(2), floors, 'streetWall+corner'), tags: ['streetWall', 'corner'], corner: c.classes, accent });
      }
    }
    decided.push({ context: ctx, eligibility: el, chosen, why, variation });
  }
  const byCentroid = new Map();
  for (const [pid, r] of parcelRule) { const p = pById.get(pid); byCentroid.set(keyOf(...centroidOf(p)), r.rule); }
  return {
    version: MORPHOLOGY_VERSION, dna, blocks: decided, parcelRule,
    ruleAt: (x, z) => byCentroid.get(keyOf(x, z)) ?? base,
    counts: decided.reduce((a, b) => { a[b.chosen] = (a[b.chosen] ?? 0) + 1; return a; }, {}),
  };
}

// ---------- 4. measurement (verification of the realised geometry) ----------
// Courtyard: block raster at 0.5 m. Buildings never merge (lots are about 1 m apart and the parcel generator leaves an
// unparcelled mid-block strip of 4–5 m that reaches the avenue fronts), so enclosure is measured with an explicit opening
// tolerance: built cells are dilated by openingM / 2 (a closing), a free component of the dilated raster that never
// reaches the block boundary is an enclosed void, and it is grown back through unbuilt cells to its real extent.
// `openingM` is reported with every result; 0 would mean a fully closed ring, which these lots cannot form.
const insideRing = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
const insidePoly = (poly, holes, x, z) => insideRing(poly, x, z) && !(holes ?? []).some(h => insideRing(h, x, z));
export const COURT_MEASURE = Object.freeze({ cellM: 0.5, openingM: 5, minAreaM2: 100 });
// Eligibility from block dimensions is necessary but not sufficient: irregular lots and terrain restrictions can
// leave an opening in the realised ring. Validate actual footprints before accepting the perimeter organisation.
// Failed blocks use the same deterministic grammar with perimeter explicitly ineligible; other blocks keep their rules.
export function realizeMorphology(inputs, generate, plan) {
  let buildings = generate(plan.ruleAt);
  const byBlock = new Map();
  for (const b of buildings.buildings) {
    if (!byBlock.has(b.blockId)) byBlock.set(b.blockId, []);
    byBlock.get(b.blockId).push(b);
  }
  const blocks = new Map(inputs.blocks.map(b => [b.id, b]));
  const failures = new Map();
  const policy = MORPHOLOGY_POLICY[inputs.dna];
  for (const d of plan.blocks) {
    if (d.chosen !== 'perimeter') continue;
    const court = courtyardOf(blocks.get(d.context.blockId), byBlock.get(d.context.blockId) ?? []);
    if (!court.courtyards.some(c => c.clearWidthM >= policy.minCourtWidthM)) {
      failures.set(d.context.blockId, `realised footprints do not form a courtyard of at least ${policy.minCourtWidthM} m clear width (opening tolerance ${COURT_MEASURE.openingM} m)`);
    }
  }
  if (failures.size) {
    plan = planMorphology({ ...inputs, perimeterFailures: failures });
    buildings = generate(plan.ruleAt);
  }
  return { plan, buildings };
}
export function courtyardOf(block, buildings, { cellM: h = COURT_MEASURE.cellM, openingM = COURT_MEASURE.openingM, minAreaM2 = COURT_MEASURE.minAreaM2 } = {}) {
  const xs = block.polygon.map(p => p.x); const zs = block.polygon.map(p => p.z);
  const x0 = Math.min(...xs) - h; const z0 = Math.min(...zs) - h; const nx = Math.ceil((Math.max(...xs) - x0) / h) + 2; const nz = Math.ceil((Math.max(...zs) - z0) / h) + 2; const N = nx * nz;
  const inB = new Uint8Array(N); const built = new Uint8Array(N);
  const boxes = buildings.map(b => { const bx = b.footprint.polygon.map(p => p.x); const bz = b.footprint.polygon.map(p => p.z); return [Math.min(...bx), Math.min(...bz), Math.max(...bx), Math.max(...bz)]; });
  for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) {
    const x = x0 + (i + 0.5) * h; const z = z0 + (j + 0.5) * h; const k = j * nx + i;
    if (!insidePoly(block.polygon, block.holes, x, z)) continue; inB[k] = 1;
    for (let q = 0; q < buildings.length; q += 1) { const bb = boxes[q]; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue; if (insidePoly(buildings[q].footprint.polygon, buildings[q].footprint.holes, x, z)) { built[k] = 1; break; } }
  }
  const r = Math.max(1, Math.ceil(openingM / 2 / h));
  const tmp = new Uint8Array(N); const dil = new Uint8Array(N); // separable square dilation of the built cells
  for (let j = 0; j < nz; j += 1) { let last = -Infinity; for (let i = 0; i < nx; i += 1) { if (built[j * nx + i]) last = i; if (i - last <= r) tmp[j * nx + i] = 1; } last = Infinity; for (let i = nx - 1; i >= 0; i -= 1) { if (built[j * nx + i]) last = i; if (last - i <= r) tmp[j * nx + i] = 1; } }
  for (let i = 0; i < nx; i += 1) { let last = -Infinity; for (let j = 0; j < nz; j += 1) { if (tmp[j * nx + i]) last = j; if (j - last <= r) dil[j * nx + i] = 1; } last = Infinity; for (let j = nz - 1; j >= 0; j -= 1) { if (tmp[j * nx + i]) last = j; if (last - j <= r) dil[j * nx + i] = 1; } }
  const seen = new Uint8Array(N); const comps = [];
  for (let s = 0; s < N; s += 1) {
    if (!inB[s] || dil[s] || seen[s]) continue;
    const stack = [s]; seen[s] = 1; let open = false; const core = [];
    while (stack.length) { const k = stack.pop(); core.push(k); const i = k % nx; for (const m of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) { if (m < 0 || m >= N || !inB[m]) { open = true; continue; } if (!dil[m] && !seen[m]) { seen[m] = 1; stack.push(m); } } }
    if (open) continue;
    // grow back by r cells through unbuilt block cells (the closing removed at most r cells of the void's edge)
    const inC = new Uint8Array(N); let front = core; for (const k of core) inC[k] = 1;
    for (let step = 0; step < r; step += 1) { const next = []; for (const k of front) { const i = k % nx; for (const m of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (m >= 0 && m < N && inB[m] && !built[m] && !inC[m]) { inC[m] = 1; next.push(m); } } front = next; }
    const cells = []; for (let k = 0; k < N; k += 1) if (inC[k]) cells.push(k);
    if (cells.length * h * h < minAreaM2) continue;
    let a = Infinity; let b = -Infinity; let c = Infinity; let d = -Infinity; for (const k of cells) { const i = k % nx; const j = (k - i) / nx; a = Math.min(a, i); b = Math.max(b, i); c = Math.min(c, j); d = Math.max(d, j); }
    comps.push({ cells, inC, areaM2: cells.length * h * h, xM: (b - a + 1) * h, zM: (d - c + 1) * h, box: [x0 + a * h, z0 + c * h, x0 + (b + 1) * h, z0 + (d + 1) * h] });
  }
  comps.sort((p, q) => q.areaM2 - p.areaM2);
  const clear = comp => { const dist = new Map(); const q = []; for (const k of comp.cells) { const i = k % nx; if ([i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx].some(m => m < 0 || !comp.inC[m])) { dist.set(k, 1); q.push(k); } } for (let qi = 0; qi < q.length; qi += 1) { const k = q[qi]; const i = k % nx; for (const m of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (m >= 0 && comp.inC[m] && !dist.has(m)) { dist.set(m, dist.get(k) + 1); q.push(m); } } let best = 0; for (const v of dist.values()) best = Math.max(best, v); return 2 * best * h; };
  const blockArea = inB.reduce((s, v) => s + v, 0) * h * h; let builtArea = 0; for (let k = 0; k < N; k += 1) if (built[k] && inB[k]) builtArea += h * h;
  return {
    openingM, cellM: h,
    courtyards: comps.map(c => ({ areaM2: Math.round(c.areaM2), xM: +c.xM.toFixed(1), zM: +c.zM.toFixed(1), clearWidthM: +clear(c).toFixed(1), box: c.box.map(v => +v.toFixed(1)) })),
    blockAreaM2: Math.round(blockArea), builtAreaM2: Math.round(builtArea),
  };
}

// Street-wall continuity of one frontage run: share of the run's frontage line (sampled every 0.5 m, 2.5 m from the line, inside the
// lot; frontage lines run along the road corridor edge, about 1.3 m outside the lot) that a building of the run covers.
export function frontageCoverage(runParcels, buildingsByParcel) {
  let n = 0; let hit = 0;
  for (const p of runParcels) {
    const b = buildingsByParcel.get(p.id); const line = p.frontageLines.find(l => l.length >= 2); if (!line) continue;
    for (let i = 0; i + 1 < line.length; i += 1) {
      const a = line[i]; const c = line[i + 1]; const len = Math.hypot(c.x - a.x, c.z - a.z); if (len < 1e-6) continue; const ux = (c.x - a.x) / len; const uz = (c.z - a.z) / len;
      for (let t = 0.25; t < len; t += 0.5) {
        const x = a.x + ux * t; const z = a.z + uz * t; let pt = null;
        for (const s of [1, -1]) { const px = x - uz * 2.5 * s; const pz = z + ux * 2.5 * s; if (insidePoly(p.polygon, p.holes, px, pz)) { pt = [px, pz]; break; } }
        if (!pt) continue; n += 1; if (b && insidePoly(b.footprint.polygon, b.footprint.holes, pt[0], pt[1])) hit += 1;
      }
    }
  }
  return n ? hit / n : null;
}

export const ringAreaM2 = ringArea;
