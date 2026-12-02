// HYBRID-01 Dual Mobility City — hybrid generator (pure data: Node and the experiment's worker).
//
// One study cell of the continuous terrain (world seed 6202, cell (2, 1): a river crosses the 512 m window). One shared
// network is built by the existing generators and explicit composition rules:
//   Venice   the real canal-street generator (canals on the water, quays, bridges, inland lanes) builds the base network.
//   Main     the designer's control points → routePlanner (hard constraints, normalised costs, explicit bridges).
//   District land within districtM of the main road becomes Manhattan: Venice inland lanes there give way (quays within
//            quayKeepM of water stay), and the real Manhattan grid (anchored at control point 1, the generator's own axis,
//            truncated at water with its own bridge rule) fills it.
// Inserted roads join the network at real nodes (every crossing is split); a land road never gets a junction with a canal
// or a bridge deck (recorded as an invalid connection). Canals stay their own network: bridges pass over them, no node is
// shared. Blocks, parcels and buildings then come from the existing generators on this network; buildings use the Manhattan
// rule in the district and the Venice rule elsewhere (BuildingGenerator ruleAt hook).
import { cellOf } from '../growing-world/growthConfig.js';
import { terrainOf } from '../growing-world/WorldGrowthController.js';
import { matchCity } from '../seed-terrain/CityMatcher.js';
import { findCrossings, generateNetwork } from '../seed-terrain/NetworkGenerator.js';
import { generateBlocks } from '../seed-terrain/BlockGenerator.js';
import { generateParcels } from '../seed-terrain/ParcelGenerator.js';
import { generateBuildings } from '../seed-terrain/BuildingGenerator.js';
import { BUILDING_RULES } from '../seed-terrain/buildingRules.js';
import { waterDistance } from '../city-of-cities/TerrainLook.js';
import { ROUTE_PRESETS, ROUTE_REFINE, ROUTE_RULES, createRouter } from './routePlanner.js';
import { CROSSING_RULES } from './crossingSolver.js';
import { normalizeEdits } from './editModel.js';
import { CANAL_RULES, canalKey, canalPhi, fieldsWithCanal, normalizeCanal, validateCanal } from './canalField.js';
import { applyBridgeEdits, bridgeRegistry, forcedMainRoute, registerVeniceBridges, snapshot, tagOf } from './bridgeEdits.js';
import { checksum } from '../cellular-noise/noise.js';
import { anchorBlockIds, anchorParcelKeys, frontageStrokes } from './blockIdentity.js';
import { densityAt, modulateRule, modulateTarget, normalizeDensity } from './densityField.js';
import { MAN_LOT, buildingWeight, hasLotStrokes, lotWeight, mixRule, mixTarget, normalizeDna } from './dnaField.js';
import { LAND_USE_RULES, activeFrontage, frontageAccess, normalizeLandUse, programRule, reconcile, ringArea as luArea, waterEdge } from './landUse.js';
import { PARCEL_RULES } from '../seed-terrain/parcelRules.js';
import { waterFieldOf } from '../hybrid-core/areaBoundary.js';
import { createGeometryField, footprintTouches, properCrossings, refineGraphEdges, stairCount, trimDeadEndsToField, turnCount } from '../hybrid-core/continuousGeometry.js';

// HYBRID-01.5 refinement of the Venice network (canals, quays, lanes; bridges stay straight). Ends, junctions and bridge
// landings are graph nodes and never move. Each line must keep its own clearance (canal: from land; road: from water,
// slope ≤ the canal-street limit) sample by sample; an edge whose refinement creates a new crossing is reverted.
export const VENICE_REFINE = Object.freeze({ canal: { tol: 6, maxCut: 8 }, road: { tol: 4.5, maxCut: 6 }, clearanceCapCells: 2, roadSlopeDeg: 15 });

export const STUDY = Object.freeze({
  worldSeed: 6202, cell: { gx: 2, gy: 1 }, windowM: 512, urbanSeed: 620221,
  districtM: 160, // m from the main road that becomes Manhattan
  quayKeepM: 20, // m from water within which Venice quays stay inside the district
  mainWidthM: 20, // Manhattan avenue width
  version: 'HYBRID-01.5 v1 (refine on by default; refine: false = HYBRID-01 v1) · Venice canalStreet 03.3 + Manhattan grid (anchor) + routePlanner v1 · Blocks 04.1b · Parcels 04.2 · Buildings 05.1 (ruleAt) · parcel identity: block anchors + frontage strokes + parcel anchors (HYBRID-05.1; parcelIdentity shape = HYBRID-05)',
});
export const BASELINE = Object.freeze({ controlPoints: Object.freeze([{ x: 1830, z: 1180 }, { x: 1990, z: 1110 }, { x: 2210, z: 1050 }, { x: 2240, z: 820 }]), preset: 'grid' });

const now = () => (globalThis.performance ?? Date).now();
const contexts = new Map(); // one cached context per study cell (HYBRID-CORE-01: more than one terrain can be tested)
export function studyContext(study = STUDY) {
  const ck = `${study.worldSeed}|${study.cell.gx},${study.cell.gy}`; if (contexts.has(ck)) return contexts.get(ck);
  const cell = cellOf(study.worldSeed, study.cell.gx, study.cell.gy); const t = terrainOf(cell, study.worldSeed);
  const cmM = matchCity(t.analysis, { override: 'manhattanGrid' }); const cmV = matchCity(t.analysis, { override: 'veniceWaterNetwork' });
  const natural = generateNetwork(t.fields, t.analysis, cmM, t.config, { loops: true });
  const axisDeg = natural.grid?.axisDeg ?? natural.orientation?.axisDeg ?? 0;
  const cache = { cell, terrain: t, cmM, cmV, axisDeg, router: createRouter(t.fields, axisDeg), water: waterDistance(t.fields, 200), geo: createGeometryField(t.fields), exact: waterFieldOf(study.worldSeed) };
  contexts.set(ck, cache); return cache;
}
// HYBRID-03: the study context with the designer canal in the authoritative water (cached per canal state). Everything
// that reads water gets the canal: planning fields (mask, surface, buildability), route planner, clearance fields, water
// distance, exact-water field (phi_total = min(environment, canal)). Axis, City DNA matches and analysis are unchanged.
const canalContexts = new Map();
export function contextFor(study = STUDY, canal = null) {
  const base = studyContext(study); if (!canal) return base;
  const k = `${study.worldSeed}|${study.cell.gx},${study.cell.gy}|${canalKey(canal)}`; if (canalContexts.has(k)) return canalContexts.get(k);
  const v = validateCanal(canal, { phiEnv: base.exact.phi, window: studyWindow(study) }); const phiK = canalPhi(v.centre, CANAL_RULES.widthM);
  const { fields, addedWaterSamples } = fieldsWithCanal(base.terrain.fields, phiK);
  const phi = (x, z) => Math.min(base.exact.phi(x, z), phiK(x, z));
  const ctx = { ...base, terrain: { ...base.terrain, fields }, router: createRouter(fields, base.axisDeg), water: waterDistance(fields, 200), geo: createGeometryField(fields), exact: { phi, sample: (x, z) => ({ ...base.exact.sample(x, z), phi: phi(x, z) }), env: base.exact.env }, canal: { points: canal.points, centre: v.centre, stats: v.stats, addedWaterSamples, phiK } };
  canalContexts.set(k, ctx); while (canalContexts.size > 6) canalContexts.delete(canalContexts.keys().next().value);
  return ctx;
}

export function studyWindow(study = STUDY) { const g = studyContext(study).terrain.fields.grid; const h = study.windowM / 2; return { minX: g.originX - h, maxX: g.originX + h, minZ: g.originZ - h, maxZ: g.originZ + h }; }

const len = pts => pts.reduce((t, q, i) => (i ? t + Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) : 0), 0);
const segX = (p, q, r, s) => { const d = (q.x - p.x) * (s.z - r.z) - (q.z - p.z) * (s.x - r.x); if (Math.abs(d) < 1e-12) return null; const t = ((r.x - p.x) * (s.z - r.z) - (r.z - p.z) * (s.x - r.x)) / d; const u = ((r.x - p.x) * (q.z - p.z) - (r.z - p.z) * (q.x - p.x)) / d; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? { t, u, x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t } : null; };

// Inserts one polyline into the builder: every crossing with an existing road becomes a real node (both edges split).
export function insert(builder, points, props, log) {
  const isBridge = props.kind === 'bridgeCandidate'; const hits = [];
  for (const e of builder.edges.values()) {
    for (let a = 1; a < points.length; a += 1) for (let b = 1; b < e.points.length; b += 1) {
      const x = segX(points[a - 1], points[a], e.points[b - 1], e.points[b]); if (!x) continue;
      if (e.kind === 'canal') { if (isBridge) continue; log.invalid.push({ reason: 'land road across a canal without a bridge', at: { x: +x.x.toFixed(1), z: +x.z.toFixed(1) }, source: props.source }); return 0; }
      if (e.kind === 'bridgeCandidate' || isBridge) { log.invalid.push({ reason: 'crossing on a bridge deck (no junction on a bridge)', at: { x: +x.x.toFixed(1), z: +x.z.toFixed(1) }, source: props.source }); return 0; }
      hits.push({ along: len(points.slice(0, a)) + x.t * Math.hypot(points[a].x - points[a - 1].x, points[a].z - points[a - 1].z), seg: a, p: { x: x.x, z: x.z } });
    }
  }
  hits.sort((m, n) => m.along - n.along);
  for (const h of hits) { // split the existing edge that now contains the point (earlier splits may have renamed it)
    for (const e of builder.edges.values()) { if (e.kind === 'canal') continue; let done = false; for (let b = 1; b < e.points.length; b += 1) { const a = e.points[b - 1]; const c = e.points[b]; const cr = (c.x - a.x) * (h.p.z - a.z) - (c.z - a.z) * (h.p.x - a.x); const within = Math.min(a.x, c.x) - 1e-6 <= h.p.x && h.p.x <= Math.max(a.x, c.x) + 1e-6 && Math.min(a.z, c.z) - 1e-6 <= h.p.z && h.p.z <= Math.max(a.z, c.z) + 1e-6; if (Math.abs(cr) < 1e-6 * Math.hypot(c.x - a.x, c.z - a.z) && within) { builder.splitEdgeAt(e.id, b - 1, h.p); done = true; break; } } if (done) break; }
  }
  // Split the new polyline at the hits and add its pieces.
  let piece = [points[0]]; let added = 0; let k = 0;
  for (let a = 1; a < points.length; a += 1) { while (k < hits.length && hits[k].seg === a) { piece.push(hits[k].p); if (builder.edge(piece, props)) added += 1; piece = [hits[k].p]; k += 1; } piece.push(points[a]); }
  if (builder.edge(piece, props)) added += 1;
  log.junctions += hits.length; return added;
}

function refineVenice(builder, geo, fields) {
  const stats = { verticesBefore: 0, verticesAfter: 0, stairsBefore: 0, stairsAfter: 0 };
  const sampleMin = (pts, field) => { let m = Infinity; for (let k = 1; k < pts.length; k += 1) { const a = pts[k - 1]; const b = pts[k]; const L = Math.hypot(b.x - a.x, b.z - a.z); const st = Math.max(1, Math.ceil(L)); for (let s = 0; s <= st; s += 1) { const i = geo.at(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st); m = Math.min(m, i < 0 ? -1 : field[i]); } } return m; };
  const core = refineGraphEdges(builder, {
    select: e => e.kind === 'canal' || e.kind === 'road',
    // canal: on water and at least as far from land as before (≤ 2 cells); road: dry, ≤ 15°, at least as far from water.
    okFor: e => { const canal = e.kind === 'canal'; const clear = Math.min(VENICE_REFINE.clearanceCapCells, sampleMin(e.points, canal ? geo.toLand : geo.toWater)); if (clear < 1) return null; return canal ? (x, z) => { const i = geo.at(x, z); return i >= 0 && fields.waterMask[i] === 1 && geo.toLand[i] >= clear; } : (x, z) => { const i = geo.at(x, z); return i >= 0 && fields.waterMask[i] !== 1 && fields.slope[i] <= VENICE_REFINE.roadSlopeDeg && geo.toWater[i] >= clear; }; },
    optsFor: e => (e.kind === 'canal' ? VENICE_REFINE.canal : VENICE_REFINE.road),
    ignore: (a, b) => (a.kind === 'canal' && b.kind === 'bridgeCandidate') || (a.kind === 'bridgeCandidate' && b.kind === 'canal'),
    measure: (e, when) => { stats[when === 'before' ? 'verticesBefore' : 'verticesAfter'] += e.points.length; stats[when === 'before' ? 'stairsBefore' : 'stairsAfter'] += stairCount(e.points); },
  });
  return { ...core, ...stats };
}

// HYBRID-01.5 connectivity guard: a Venice lane that gave way to the district is put back (through the same crossing rules)
// when its removal left any land piece cut off from the main road's component. Only with refine on, so refine off stays
// identical to HYBRID-01.
function restoreOrphans(builder, removed, log) {
  let restored = 0; const refused = [];
  for (let round = 0; round < 4; round += 1) {
    const parent = new Map(); const f = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    for (const e of builder.edges.values()) if (e.kind !== 'canal') { for (const v of [e.from, e.to]) if (!parent.has(v)) parent.set(v, v); parent.set(f(e.from), f(e.to)); }
    const mainEdge = [...builder.edges.values()].find(e => e.source === 'HYBRID main road'); if (!mainEdge) break; const main = f(mainEdge.from);
    const key = p => `${Math.round(p.x * 100)}:${Math.round(p.z * 100)}`; const comp = p => (parent.has(key(p)) ? f(key(p)) : null);
    let changed = false;
    for (const e of [...removed]) {
      const a = comp(e.points[0]); const b = comp(e.points.at(-1));
      if (!((a !== null && a !== main) || (b !== null && b !== main))) continue; // one end touches a piece cut off from the main road
      const tmp = { ...log, invalid: [], junctions: 0 }; const added = insert(builder, e.points.map(p => ({ x: p.x, z: p.z })), { kind: e.kind, roadClass: e.roadClass, width: e.width, source: e.source }, tmp);
      removed.splice(removed.indexOf(e), 1);
      if (added) { restored += 1; log.junctions += tmp.junctions; log.veniceRemoved -= 1; changed = true; } else refused.push(...tmp.invalid);
    }
    if (!changed) break;
  }
  return { restored, refused: refused.length };
}

// HYBRID-01.5b exact-water exclusion (the same continuous boundary the page fills). The shared generators decide water on
// 4 m samples; between samples a dead-end street can run past the true bank and a footprint can touch it. Dead-end land
// roads are trimmed back to EXACT_WATER.clearM from the true water (a stub that would end shorter than EXACT_WATER.minEdgeM is
// removed: it is a dead end, so connectivity cannot change); buildings whose
// footprint (corners, centroid, edges every 1 m) touches the true water are removed. Junction ends never move.
export const EXACT_WATER = Object.freeze({ clearM: 1, minEdgeM: 4 });
const trimDeadEnds = (builder, phi) => trimDeadEndsToField(builder, phi, EXACT_WATER);
const footprintTouchesWater = (poly, phi) => footprintTouches(poly, phi, 1);

// HYBRID-02: Venice canal-street 'secondary' roads (bridge connectors) carry no width in the shared strategy table, so the
// block field (distance − ½ width) gets NaN and never cuts them: parcels and buildings were placed over them. In HYBRID
// they get the Venice bridge width they continue (fix confined to the transition hook; shared generators unchanged).
export const VENICE_SECONDARY_WIDTH_M = 6;
function fixMissingWidths(builder) { let fixed = 0; for (const e of builder.edges.values()) if (e.kind === 'road' && !Number.isFinite(e.width)) { e.width = VENICE_SECONDARY_WIDTH_M; fixed += 1; } return fixed; }

export { normalizeEdits };

// Raw Venice canals of the study cell (the canal network does not depend on any edit), for the main-bridge adapter.
const canalCache = new Map();
export function veniceCanals(ctx, study) { const k = `${study.worldSeed}|${study.cell.gx},${study.cell.gy}|${ctx.canal ? canalKey(ctx.canal) : 'none'}`; if (!canalCache.has(k)) { const t = ctx.terrain; canalCache.set(k, generateNetwork(t.fields, t.analysis, ctx.cmV, t.config, { loops: true }).edges.filter(e => e.kind === 'canal').map(e => ({ kind: 'canal', points: e.points }))); } return canalCache.get(k); }

// HYBRID-03: the designer canal's centreline joins the navigable water network: the river canal edge is split at the
// point nearest the mouth and the canal edge runs from there through the mouth along the centreline (kind 'canal', so
// bridges may cross it and land roads may not).
function insertDesignerCanal(builder, canal) {
  const m = canal.centre[0]; let best = null;
  for (const e of builder.edges.values()) { if (e.kind !== 'canal') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((m.x - a.x) * dx + (m.z - a.z) * dz) / (dx * dx + dz * dz || 1))); const q = { x: Math.round((a.x + dx * t) * 100) / 100, z: Math.round((a.z + dz * t) * 100) / 100 }; const d = Math.hypot(q.x - m.x, q.z - m.z); if (!best || d < best.d) best = { d, id: e.id, seg: k - 1, q }; } }
  if (!best) return { joined: false };
  builder.splitEdgeAt(best.id, best.seg, best.q);
  const pts = [best.q, ...canal.centre.filter((p, i) => i > 0 || Math.hypot(p.x - best.q.x, p.z - best.q.z) > 0.5)];
  const id = builder.edge(pts, { kind: 'canal', roadClass: 'canal', width: CANAL_RULES.widthM, source: 'HYBRID designer canal #K=K1' });
  return { joined: Boolean(id), joinDistanceM: +best.d.toFixed(1), lengthM: canal.stats.lengthM, addedWaterSamples: canal.addedWaterSamples };
}

export function generateHybrid({ controlPoints, preset = 'grid', refine = true, exactWater = refine, crossing = null, bridgeEdits = null, canal = null, keepPreCrossing = false, stage = 'full', parcelIdentity: parcelIdentityIn = null, density = null, dna = null, landUse = null, reuseUrban = true }, study = STUDY) {
  // HYBRID-05.1: stable parcel identity by default; refine: false (the original HYBRID-01 v1 mode) keeps the HYBRID-05 'shape' identity
  const parcelIdentity = parcelIdentityIn ?? (refine ? 'stable' : 'shape');
  const T0 = now(); const canalN = normalizeCanal(canal);
  // HYBRID-03: the designer canal is validated first (hard rules); designer bridge edits near it are protected (explicit rejection).
  if (canalN) { const pre = normalizeEdits({ ...(crossing?.anchor ? { C1: { anchor: crossing.anchor } } : {}), ...(bridgeEdits ?? {}) }); const protectedPoints = Object.entries(pre).filter(([, e]) => e.target !== 'K1').flatMap(([id, e]) => [...(e.anchor ? [{ id, p: e.anchor }] : []), ...(e.vias ?? []).map(p => ({ id, p }))]); const v = validateCanal(canalN, { phiEnv: studyContext(study).exact.phi, window: studyWindow(study), protectedPoints }); if (!v.valid) return { valid: false, input: { controlPoints, preset, canal: canalN, bridgeEdits: pre }, reasons: v.reasons.map(r => `canal: ${r}`), canalCheck: v, ms: { total: Math.round(now() - T0) } }; }
  const ctx = contextFor(study, canalN); const { terrain: t, cmM, cmV, axisDeg, router, water, geo } = ctx; const { fields, analysis, config } = t;
  const weights = ROUTE_PRESETS[preset] ?? ROUTE_PRESETS.grid; const cps = controlPoints.map(p => ({ x: Math.round(p.x), z: Math.round(p.z) }));
  const edits = normalizeEdits({ ...(crossing?.anchor ? { C1: { anchor: crossing.anchor } } : {}), ...(bridgeEdits ?? {}) });
  const input = { worldSeed: study.worldSeed, cell: study.cell, controlPoints: cps, preset, crossing: edits.C1?.anchor ? { anchor: edits.C1.anchor } : null, bridgeEdits: edits, canal: canalN, refine, exactWater, exactWaterRules: exactWater ? EXACT_WATER : null, refineRules: refine ? { route: ROUTE_REFINE, venice: VENICE_REFINE } : null, weights, routeRules: ROUTE_RULES, districtM: study.districtM, quayKeepM: study.quayKeepM, axisDeg, urbanSeed: study.urbanSeed, version: parcelIdentity === 'shape' ? study.version.replace(/ · parcel identity:.*$/, '') : study.version, parcelIdentity };
  // HYBRID-06: density strokes are a design input of the BUILDING stage only. When everything else is the same as the last
  // full generation, its blocks and parcels are reused and only the buildings are generated again (same functions).
  const densityN = normalizeDensity(density); const urbanKey = JSON.stringify([input, Boolean(keepPreCrossing)]);
  if (densityN.length) input.density = densityN;
  // HYBRID-07: Urban DNA strokes are a design input of the lot + building stage as well (blocks reused).
  const dnaN = normalizeDna(dna); if (dnaN.length) input.dna = dnaN;
  // HYBRID-08: land-use overrides (parcel programs) act on the building stage only; lots are reused.
  const landUseN = normalizeLandUse(landUse); if (landUseN.length) input.landUse = landUseN;
  if (stage === 'full' && reuseUrban && URBAN?.key === urbanKey) return buildingStage(URBAN, input, densityN, T0, true, dnaN, landUseN);
  const gridB = fields.grid; const cellWindow = { minX: gridB.originX - gridB.size / 2, maxX: gridB.originX + gridB.size / 2, minZ: gridB.originZ - gridB.size / 2, maxZ: gridB.originZ + gridB.size / 2 };
  const defaultRoute = router.plan(cps, weights, { refine }); let route = defaultRoute;
  if (route.valid && edits.M1) route = forcedMainRoute(cps, weights, edits.M1, { router, phi: ctx.exact.phi, fields, window: cellWindow, edges: veniceCanals(ctx, study) });
  const mainDefaults = (defaultRoute.pieces ?? []).filter(p => p.kind === 'bridge').map((p, k) => ({ id: `M${k + 1}`, source: 'main', defaultDeck: { a: { ...p.points[0] }, b: { ...p.points.at(-1) } } }));
  for (const id of Object.keys(edits).filter(x => x.startsWith('C'))) mainDefaults.push({ id, source: 'crossing', defaultDeck: null }); // designer crossings C1 (HYBRID-02) and C2 (HYBRID-04, bound to K1)
  const T1 = now();
  if (!route.valid) return { valid: false, input, reasons: route.reasons, route, ms: { route: Math.round(T1 - T0) } };
  // District: grid cells within districtM of the main road (raster distance from the road's cells).
  const { columns: n, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const cell = p => { const c = Math.round((p.x - x0) / spacing); const r = Math.round((p.z - z0) / spacing); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
  const dist = new Float32Array(n * n).fill(Infinity); const queue = [];
  for (const pc of route.pieces) for (let k = 1; k < pc.points.length; k += 1) { const a = pc.points[k - 1]; const b = pc.points[k]; const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)); for (let s = 0; s <= steps; s += 1) { const i = cell({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps }); if (i >= 0 && dist[i] !== 0) { dist[i] = 0; queue.push(i); } } }
  for (let h = 0; h < queue.length; h += 1) { const i = queue[h]; const c = i % n; const r = Math.floor(i / n); for (const [dc, dr, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]) { const cc = c + dc; const rr = r + dr; if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue; const j = rr * n + cc; const d = dist[i] + w * spacing; if (d < dist[j] && d <= study.districtM + spacing) { dist[j] = d; queue.push(j); } } }
  const inDistrict = p => { const i = cell(p); return i >= 0 && dist[i] <= study.districtM; };
  const mid = e => e.points[Math.floor(e.points.length / 2)];
  // Manhattan lattice anchored at control point 1 (real grid generator), kept inside the district and off the main road corridor.
  const gridNet = generateNetwork(fields, analysis, cmM, config, { loops: true, growth: { grid: { axisDeg, phaseA: 0, phaseB: 0, originX: cps[0].x, originZ: cps[0].z, fromChunkId: 'control point 1' } } });
  const nearMain = p => { const i = cell(p); return i >= 0 && dist[i] < study.mainWidthM * 0.7; };
  const gridEdges = gridNet.edges.filter(e => e.kind !== 'canal' && inDistrict(mid(e)) && e.points.filter(nearMain).length < e.points.length * 0.5);
  const T2 = now();
  let preEdits = null; let venice = [];
  const log = { veniceRemoved: 0, mainPieces: 0, gridPieces: 0, junctions: 0, invalid: [], refine: null, exactWater: null };
  const hybridize = builder => {
    if (refine) log.refine = refineVenice(builder, geo, fields);
    venice = registerVeniceBridges(builder); // HYBRID-02B stable bridge identities (before any HYBRID change)
    if (ctx.canal) log.canal = insertDesignerCanal(builder, ctx.canal);
    const removed = [];
    for (const e of [...builder.edges.values()]) if (e.kind === 'road' && inDistrict(mid(e)) && water(cell(mid(e))) > study.quayKeepM) { removed.push(e); builder.removeEdge(e.id); log.veniceRemoved += 1; }
    let mb = 0; for (const pc of route.pieces) log.mainPieces += insert(builder, pc.points, pc.kind === 'bridge' ? { kind: 'bridgeCandidate', roadClass: 'bridge', width: study.mainWidthM, source: `HYBRID main bridge #B=M${(mb += 1)}` } : { kind: 'road', roadClass: 'primary', width: study.mainWidthM, source: 'HYBRID main road' }, log);
    for (const e of gridEdges) log.gridPieces += insert(builder, e.points.map(p => ({ x: p.x, z: p.z })), { kind: e.kind, roadClass: e.roadClass, width: e.width, source: `HYBRID Manhattan grid${e.kind === 'bridgeCandidate' ? ' bridge' : ''}` }, log);
    if (refine) log.widthsFixed = fixMissingWidths(builder);
    if (keepPreCrossing || stage === 'pre') preEdits = snapshot(builder);
    if (stage !== 'pre') log.bridgeResults = applyBridgeEdits(builder, edits, venice, { phi: ctx.exact.phi, router, fields, weights, window: cellWindow, insert }, log);
    if (refine) log.restored = restoreOrphans(builder, removed, log);
    if (exactWater) log.exactWater = trimDeadEnds(builder, ctx.exact.phi);
    return log;
  };
  const network = generateNetwork(fields, analysis, cmV, config, { loops: true, growth: { transition: hybridize } });
  if (stage === 'pre') return { valid: true, stage, input, route, preEdits, venice, mainDefaults, ms: { total: Math.round(now() - T0) } };
  const failed = Object.values(log.bridgeResults ?? {}).filter(r => !r.valid);
  if (failed.length) return { valid: false, input, reasons: failed.map(r => (r.id === 'C1' ? `crossing: ${r.reasons.join('; ')}` : edits[r.id]?.target === 'K1' ? `crossing ${r.id} (bound to canal K1): ${r.reasons.join('; ')} — select another proposal or keep K1 without a crossing` : `bridge ${r.id}: ${r.reasons.join('; ')}`)), route, bridgeResults: log.bridgeResults, crossing: log.bridgeResults?.C1 ? { valid: false, reasons: log.bridgeResults.C1.reasons } : null, ms: { route: Math.round(T1 - T0), total: Math.round(now() - T0) } };
  const c1 = log.bridgeResults?.C1?.solution; log.crossing = c1 ? { ...c1, valid: true } : null;
  const T3 = now();
  const id = { identity: { worldSeed: study.urbanSeed } }; const MAN = BUILDING_RULES.byDNA.manhattanGrid; const VEN = BUILDING_RULES.byDNA.veniceWaterNetwork;
  const blocks = generateBlocks(fields, analysis, network, cmV, config, id);
  // HYBRID-05.1: parcels keyed to persistent block anchors instead of the exact-outline hash ('shape' = HYBRID-05 behaviour)
  const TA = now(); if (parcelIdentity !== 'shape') log.blockIdentity = anchorBlockIds(blocks, study.urbanSeed);
  // HYBRID-05.1 'stable': the parcel generator walks frontage strokes (streets continuing straight through a node)
  const TP0 = now(); let parcelNet = network; if (parcelIdentity === 'stable') { const ts = now(); const st = frontageStrokes(network); parcelNet = st.graph; log.strokes = { ...st.report, ms: Math.round((now() - ts) * 10) / 10 }; }
  const S = { key: urbanKey, ctx, fields, cmV, config, id, MAN, VEN, route, network, blocks, parcelNet, parcelIdentity, TA, TP0, inDistrict, cell, water, log, venice, mainDefaults, edits, preEdits, keepPreCrossing, exactWater, study, ms: { route: Math.round(T1 - T0), grid: Math.round(T2 - T1), network: Math.round(T3 - T2), blocksParcels: Math.round(now() - T3) } };
  if (stage === 'full') URBAN = S;
  return buildingStage(S, input, densityN, T0, false, dnaN, landUseN);
}

// HYBRID-06: the last urban stage (blocks + parcels of a full generation), reused when only the density design input changed.
let URBAN = null;
export const clearUrbanCache = () => { URBAN = null; };
// Parcels + buildings + evaluation from an urban stage (blocks cached). The density field narrows (denser) or widens
// (sparser) the lot target of runs inside it through the parcel generator's existing `targetAt` hook, and
// Buildings + evaluation from an urban stage. The density field modulates the City DNA rule at each parcel through the
// building generator's existing `ruleAt` hook (no density: the DNA rule objects themselves, i.e. unchanged output).
// HYBRID-07: the Urban DNA field first selects the rule (Venice ... Manhattan blend) at each lot run / parcel, then the
// density field modulates that rule (dnaField.js: rule = modulateRule(mixRule(wB), d), target = modulateTarget(mixTarget(wL), d)).
function buildingStage(S, input, densityN, T0, reused, dnaN = [], landUseN = []) {
  const { ctx, fields, cmV, config, id, MAN, VEN, route, network, blocks, parcelNet, parcelIdentity, inDistrict, cell, water, venice, mainDefaults, edits, preEdits, keepPreCrossing, exactWater, study } = S;
  const log = { ...S.log, exactWater: S.log.exactWater ? { ...S.log.exactWater } : S.log.exactWater, density: densityN.length ? { strokes: densityN.length, reusedUrban: reused } : null, dna: dnaN.length ? { strokes: dnaN.length, lotStrokes: dnaN.filter(s => s.t !== 'b').length, reusedUrban: reused } : null };
  const TB = now();
  const target = PARCEL_RULES.byDNA[cmV.selectedDNA.id];
  const dnaLots = hasLotStrokes(dnaN); const lotTarget = dnaLots ? (x, z) => mixTarget(lotWeight(dnaN, x, z)) : () => target;
  // HYBRID-07: lots depend only on the lot inputs (density + lot-trait DNA strokes); a buildings-only DNA edit reuses them.
  const lotKey = JSON.stringify([densityN, dnaN.filter(s => s.t !== 'b')]);
  if (reused && S.lots?.key === lotKey) { log.parcelKeys = S.lots.parcelKeys; log.lotsReused = true; return finishBuildings(S, input, S.lots.parcels, log, T0, TB, reused, densityN, dnaN, landUseN); }
  const parcels = generateParcels(blocks, fields, parcelNet, cmV, config, densityN.length || dnaLots ? { ...id, targetAt: (x, z) => modulateTarget(lotTarget(x, z), densityN.length ? densityAt(densityN, x, z) : 0), maxDepthBound: dnaLots ? Math.max(target.maxDepth, MAN_LOT.maxDepth) : target.maxDepth } : id);
  const tK = now(); if (parcelIdentity === 'stable') log.parcelKeys = anchorParcelKeys(parcels, study.urbanSeed); // building seeds from parcel anchors
  if (log.blockIdentity) log.blockIdentity = { ...log.blockIdentity, adapterMs: Math.round((now() - tK + (S.TP0 - S.TA)) * 10) / 10 };
  S.lots = { key: lotKey, parcels, parcelKeys: log.parcelKeys };
  return finishBuildings(S, input, parcels, log, T0, TB, reused, densityN, dnaN, landUseN);
}
function finishBuildings(S, input, parcels, log, T0, TB, reused, densityN, dnaN, landUseN = []) {
  const { ctx, fields, cmV, config, id, MAN, VEN, route, network, blocks, inDistrict, cell, water, venice, mainDefaults, edits, preEdits, keepPreCrossing, exactWater, study } = S;
  const centre = route.pieces[Math.floor(route.pieces.length / 2)].points[0];
  const baseRule = dnaN.length ? (x, z) => { const b = inDistrict({ x, z }) ? 1 : 0; const w = buildingWeight(dnaN, b, x, z); return w === b ? (b ? MAN : VEN) : mixRule(w); } : (x, z) => (inDistrict({ x, z }) ? MAN : VEN);
  const ruleDD = densityN.length ? (x, z) => modulateRule(baseRule(x, z), densityAt(densityN, x, z)) : baseRule;
  // HYBRID-08: the program constrains the DNA + density rule of its lot (rule = program(modulateRule(mixRule(wB), d))).
  const lu = landUseN.length ? landUseStage(landUseN, parcels, network, ctx.exact.phi) : null;
  const ruleAt = lu ? (x, z) => { const r = ruleDD(x, z); const p = lu.byCentroid.get(`${x},${z}`); return p ? programRule(r, p) : r; } : ruleDD;
  const buildings = generateBuildings(parcels, fields, cmV, config, { ...id, centre, ruleAt });
  if (exactWater) { const before = buildings.buildings.length; buildings.buildings = buildings.buildings.filter(b => !footprintTouchesWater(b.footprint.polygon, ctx.exact.phi)); log.exactWater.buildingsRemoved = before - buildings.buildings.length; if (log.exactWater.buildingsRemoved) buildings.signature = checksum(new TextEncoder().encode(JSON.stringify(buildings.buildings.map(b => [b.id, b.footprint.polygon, b.height, b.baseElevation])))); }
  if (lu) landUseBuildings(lu, buildings.buildings);
  const T4 = now();
  const bridges = bridgeRegistry(network, venice, mainDefaults, edits, { ...(log.bridgeResults ?? {}), ...(route.constraint ? { M1: { valid: true } } : {}) }, studyWindow(study));
  const m = S.ms; const urban = (reused ? 0 : m.blocksParcels) + Math.round(T4 - TB);
  return { valid: true, input, route, crossing: log.crossing ?? null, bridges, bridgeResults: log.bridgeResults ?? {}, ...(keepPreCrossing ? { preEdits, venice, mainDefaults } : {}), ...evaluate({ network, blocks, parcels, buildings, fields, study, inDistrict, cell, water, log, lu }), ms: reused ? { route: 0, grid: 0, network: 0, urban, buildings: Math.round(T4 - TB), total: Math.round(now() - T0), reusedUrban: true, ...(log.lotsReused ? { lotsReused: true } : {}) } : { route: m.route, grid: m.grid, network: m.network, urban, buildings: Math.round(T4 - TB), total: Math.round(now() - T0) } };
}

// HYBRID-08 land use: reconcile the overrides with the current lots, validate each program on its lot (Waterfront Commons
// only on waterfront lots; Mixed Use only with a land-road frontage on the main land network), key the programs by the
// exact parcel centroid the building generator passes to ruleAt, and build the open-space geometry of the commons.
function landUseStage(overrides, parcels, network, phi) {
  const { active, report } = reconcile(overrides, parcels.parcels);
  // land (pedestrian) network components: roads and bridges, canals excluded; main = the longest component
  const land = network.edges.filter(e => e.kind !== 'canal'); const parent = new Map(); const f = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const e of land) for (const v of [e.from, e.to]) if (!parent.has(v)) parent.set(v, v); for (const e of land) parent.set(f(e.from), f(e.to));
  const size = new Map(); for (const e of land) size.set(f(e.from), (size.get(f(e.from)) ?? 0) + len(e.points)); const main = [...size.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const edges = land.map(e => ({ kind: e.kind, width: e.width ?? 6, roadClass: e.roadClass, points: e.points, component: f(e.from) }));
  const byId = new Map(parcels.parcels.map(p => [p.id, p])); const openSpaces = []; const access = new Map();
  for (const [id, p] of [...active]) {
    const lot = byId.get(id); const acc = frontageAccess(lot.frontageLines, edges, main); access.set(id, acc);
    if (p === 'W') { const we = waterEdge(lot.polygon, phi); if (!we.waterfront) { active.delete(id); report.conflicts.push({ id, program: 'W', reason: `not a waterfront lot (no boundary within ${LAND_USE_RULES.waterfrontM} m of water)` }); continue; } openSpaces.push({ parcelId: id, blockId: lot.blockId, polygon: lot.polygon.map(q => ({ x: +q.x.toFixed(2), z: +q.z.toFixed(2) })), areaM2: Math.round(luArea(lot.polygon) - (lot.holes ?? []).reduce((s, h) => s + luArea(h), 0)), waterEdgeM: we.waterEdgeM, access: acc }); }
    if (p === 'M' && !acc.connected) { active.delete(id); report.conflicts.push({ id, program: 'M', reason: 'no land-road frontage connected to the main land network' }); }
  }
  const key = poly => `${poly.reduce((s, q) => s + q.x, 0) / poly.length},${poly.reduce((s, q) => s + q.z, 0) / poly.length}`;
  const byCentroid = new Map(parcels.parcels.filter(p => active.has(p.id)).map(p => [key(p.polygon), active.get(p.id)]));
  return { active, report, byCentroid, openSpaces: openSpaces.filter(o => active.has(o.parcelId)), byId };
}
// Program attributes linked to the real building geometry (Mixed Use: active frontage on the lot's road frontage).
function landUseBuildings(lu, buildings) {
  for (const b of buildings) { const p = lu.active.get(b.parcelId); if (!p) continue; b.program = p; if (p === 'M') { const a = activeFrontage(b.footprint.polygon, lu.byId.get(b.parcelId).frontageLines); b.activeFrontageM = a.activeFrontageM; b.lotFrontageM = a.lotFrontageM; b.activeFrontageShare = a.share; b.frontageLines = lu.byId.get(b.parcelId).frontageLines; } }
}

// Networks, validity and metrics (study window), plus plain render data.
function evaluate({ network, blocks, parcels, buildings, fields, study, inDistrict, cell, water, log, lu = null }) {
  const w = studyWindow(study); const inW = p => p.x >= w.minX && p.x <= w.maxX && p.z >= w.minZ && p.z <= w.maxZ;
  const origin = e => (e.kind === 'canal' ? 'canal' : /crossing/.test(e.source ?? '') || /#[AB]=C/.test(e.source ?? '') ? 'crossing' : /main/.test(e.source ?? '') ? 'main' : /Manhattan/.test(e.source ?? '') ? 'grid' : 'venice');
  const comps = edges => { const parent = new Map(); const f = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; }; for (const e of edges) for (const v of [e.from, e.to]) if (!parent.has(v)) parent.set(v, v); for (const e of edges) parent.set(f(e.from), f(e.to)); const size = new Map(); for (const e of edges) { const r = f(e.from); size.set(r, (size.get(r) ?? 0) + len(e.points)); } const total = [...size.values()].reduce((s, v) => s + v, 0); return { components: size.size, largestShare: total ? +(Math.max(...size.values()) / total).toFixed(3) : 0, rootOf: e => f(e.from) }; };
  const land = network.edges.filter(e => e.kind !== 'canal'); const canals = network.edges.filter(e => e.kind === 'canal');
  const L = comps(land); const W = comps(canals);
  const mainRoots = new Set(land.filter(e => origin(e) === 'main').map(L.rootOf));
  const canalNodes = new Set(canals.flatMap(e => [e.from, e.to])); const sharedNodes = land.filter(e => canalNodes.has(e.from) || canalNodes.has(e.to)).length;
  const isWater = p => { const i = cell(p); return i >= 0 && fields.waterMask[i] === 1; };
  const bridges = land.filter(e => e.kind === 'bridgeCandidate').map(e => ({ origin: origin(e), spanM: +len(e.points).toFixed(1), overWater: (() => { const a = e.points[0]; const b = e.points.at(-1); let k = 0; for (let s2 = 1; s2 < 10; s2 += 1) if (isWater({ x: a.x + ((b.x - a.x) * s2) / 10, z: a.z + ((b.z - a.z) * s2) / 10 })) k += 1; return k >= 5; })(), endsOnLand: !isWater(e.points[0]) && !isWater(e.points.at(-1)) }));
  const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
  const inPoly = (p, poly) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > p.z) !== (poly[j].z > p.z) && p.x < ((poly[j].x - poly[i].x) * (p.z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) ins = !ins; return ins; };
  const bs = buildings.buildings; let onWater = 0; let touchingWater = 0; const roadInBuilding = {};
  for (const b of bs) { if (isWater(cen(b.footprint.polygon))) onWater += 1; else if (b.footprint.polygon.some(isWater)) touchingWater += 1; }
  const bIndex = new Map(); for (const b of bs) { const c = cen(b.footprint.polygon); const k = `${Math.floor(c.x / 40)},${Math.floor(c.z / 40)}`; if (!bIndex.has(k)) bIndex.set(k, []); bIndex.get(k).push(b); }
  const buildingsHit = {};
  for (const e of land) for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4)); for (let s = 0; s <= steps; s += 1) { const p = { x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps }; const gx = Math.floor(p.x / 40); const gz = Math.floor(p.z / 40); for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) for (const q of bIndex.get(`${gx + dx},${gz + dz}`) ?? []) if (inPoly(p, q.footprint.polygon)) { roadInBuilding[origin(e)] = (roadInBuilding[origin(e)] ?? 0) + 1; (buildingsHit[origin(e)] ??= new Set()).add(q); } } }
  const ps = parcels.parcels.filter(p => inW(cen(p.polygon))); const bw = bs.filter(b => inW(cen(b.footprint.polygon)));
  const km = o => +(land.filter(e => origin(e) === o && inW(e.points[Math.floor(e.points.length / 2)])).reduce((s, e) => s + len(e.points), 0) / 1000).toFixed(2);
  const zone = p => (inDistrict(p) ? 'manhattan' : 'venice');
  const { columns: n, spacing, size, originX, originZ } = fields.grid; let cells = 0; let buildable = 0; for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) { const p = { x: originX - size / 2 + c * spacing, z: originZ - size / 2 + r * spacing }; if (!inW(p)) continue; cells += 1; buildable += fields.buildableMask[r * n + c]; }
  const metrics = {
    landRoadKm: { main: km('main'), grid: km('grid'), venice: km('venice'), crossing: km('crossing') }, canalKm: +(canals.filter(e => inW(e.points[Math.floor(e.points.length / 2)])).reduce((s, e) => s + len(e.points), 0) / 1000).toFixed(2),
    bridges: { main: bridges.filter(b => b.origin === 'main').length, grid: bridges.filter(b => b.origin === 'grid').length, venice: bridges.filter(b => b.origin === 'venice').length, crossing: bridges.filter(b => b.origin === 'crossing').length },
    blocks: blocks.stats.blocks, parcels: ps.length, parcelsManhattan: ps.filter(p => zone(cen(p.polygon)) === 'manhattan').length, parcelsVenice: ps.filter(p => zone(cen(p.polygon)) === 'venice').length,
    waterfrontParcels: ps.filter(p => water(cell(cen(p.polygon))) <= 30).length, zeroAreaParcels: parcels.parcels.filter(p => !(p.area > 0)).length,
    buildings: bw.length, buildingsManhattan: bw.filter(b => zone(cen(b.footprint.polygon)) === 'manhattan').length, buildingsVenice: bw.filter(b => zone(cen(b.footprint.polygon)) === 'venice').length,
    meanHeightM: { manhattan: (() => { const l = bw.filter(b => zone(cen(b.footprint.polygon)) === 'manhattan'); return l.length ? +(l.reduce((s, b) => s + b.height, 0) / l.length).toFixed(1) : 0; })(), venice: (() => { const l = bw.filter(b => zone(cen(b.footprint.polygon)) === 'venice'); return l.length ? +(l.reduce((s, b) => s + b.height, 0) / l.length).toFixed(1) : 0; })() },
    buildableShare: +(buildable / Math.max(1, cells)).toFixed(3),
  };
  // HYBRID-01.5 geometry measures (study window).
  const inWe = e => inW(e.points[Math.floor(e.points.length / 2)]);
  const stairs = {}; const sharpTurns = {}; for (const e of network.edges) if (inWe(e) && e.kind !== 'bridgeCandidate') { const o = e.kind === 'canal' ? 'canal' : origin(e); stairs[o] = (stairs[o] ?? 0) + stairCount(e.points); sharpTurns[o] = (sharpTurns[o] ?? 0) + turnCount(e.points, 45); }
  const roadOnWater = {}; for (const e of land) if (e.kind === 'road') for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)); for (let q = 0; q <= st; q += 1) if (isWater({ x: a.x + ((b.x - a.x) * q) / st, z: a.z + ((b.z - a.z) * q) / st })) roadOnWater[origin(e)] = (roadOnWater[origin(e)] ?? 0) + 1; }
  const ring = poly => poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
  const selfIntersectingParcels = ps.filter(p => properCrossings(ring(p.polygon)) > 0).length;
  const buildingVerticesOnWater = bw.reduce((t, b) => t + b.footprint.polygon.filter(isWater).length, 0);
  // HYBRID-03 measures: water area of the study area (planning grid, 4 m samples) and land roads crossing a canal edge.
  let wetIn = 0; for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) { const p = { x: originX - size / 2 + c * spacing, z: originZ - size / 2 + r * spacing }; if (inW(p) && fields.waterMask[r * n + c]) wetIn += 1; }
  const roadCanalCrossings = findCrossings(network.edges.filter(e => e.kind === 'road' || e.kind === 'canal'), { ignore: (a, b) => (a.kind === 'canal') === (b.kind === 'canal') }).length;
  let navM = 0; for (const e of network.edges) if (e.kind === 'canal') for (let k = 1; k < e.points.length; k += 1) { const p = e.points[k - 1]; const q = e.points[k]; if (inW({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 })) navM += Math.hypot(q.x - p.x, q.z - p.z); }
  const geometry = { navigableCanalM: Math.round(navM), waterAreaM2: wetIn * spacing * spacing, roadCanalCrossings, designerCanal: log.canal ?? null, widthsFixed: log.widthsFixed ?? 0, exactWater: log.exactWater, sharpTurns, buildingsCrossedByRoads: Object.fromEntries(Object.entries(buildingsHit).map(([k, v]) => [k, v.size])), stairs, roadSamplesOnWater: roadOnWater, selfIntersectingParcels, buildingVerticesOnWater, refine: log.refine, blockIdentity: log.blockIdentity ? { ...log.blockIdentity, mode: log.strokes ? 'stable' : 'anchor', strokes: log.strokes ?? null, parcelKeys: log.parcelKeys ?? null } : null, density: log.density ?? null, ...(lu ? { landUse: { ...lu.report, applied: lu.active.size, programs: [...lu.active.values()].reduce((o, p) => ({ ...o, [p]: (o[p] ?? 0) + 1 }), {}) } } : {}), ...(log.dna ? { dna: { ...log.dna, lotsReused: Boolean(log.lotsReused) } } : {}) };
  const validity = { geometry, landNetwork: { components: L.components, largestShare: L.largestShare, mainRoadInOneComponent: mainRoots.size === 1 }, waterNetwork: { components: W.components, largestShare: W.largestShare }, landWaterSharedNodes: sharedNodes, bridges: { total: bridges.length, overWater: bridges.filter(b => b.overWater).length, endsOnLand: bridges.filter(b => b.endsOnLand).length }, buildingsInWater: onWater, buildingsTouchingBankWater: touchingWater, roadSamplesInsideBuildings: roadInBuilding, invalidConnections: log.invalid, composition: { veniceLanesRemoved: log.veniceRemoved, mainPieces: log.mainPieces, gridPieces: log.gridPieces, junctions: log.junctions } };
  const r2 = p => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) });
  return {
    metrics, validity, signatures: { network: network.signature, blocks: blocks.signature, parcels: parcels.signature, buildings: buildings.signature },
    render: {
      edges: network.edges.map(e => ({ from: e.from, to: e.to, tag: tagOf(e.source), ...(/#K=/.test(e.source ?? '') ? { designerCanal: true } : {}), origin: origin(e), kind: e.kind, roadClass: e.roadClass, width: e.width ?? 6, points: e.points.map(r2), component: e.kind === 'canal' ? null : L.rootOf(e) })),
      mainComponent: [...mainRoots][0] ?? null,
      blocks: blocks.blocks.map(b => ({ id: b.id, shapeId: b.shapeId ?? b.id, anchor: b.anchor ?? null, polygon: b.polygon.map(r2), holes: (b.holes ?? []).map(h => h.map(r2)) })),
      parcels: parcels.parcels.map(p => ({ id: p.id, blockId: p.blockId, polygon: p.polygon.map(r2), zone: zone(cen(p.polygon)), ...(lu?.active.has(p.id) ? { program: lu.active.get(p.id) } : {}) })),
      buildings: bs.map(b => ({ polygon: b.footprint.polygon.map(r2), height: b.height, zone: zone(cen(b.footprint.polygon)), parcelId: b.parcelId, floors: b.floorsEstimate, area: +b.footprintArea.toFixed(1), base: +b.baseElevation.toFixed(2), ...(b.program ? { program: b.program, ...(b.program === 'M' ? { activeFrontageM: b.activeFrontageM, lotFrontageM: b.lotFrontageM, activeFrontage: b.activeFrontageShare, frontageLines: b.frontageLines } : {}) } : {}) })),
      ...(lu ? { openSpaces: lu.openSpaces } : {}),
    },
  };
}
