// HYBRID-08 Spatial Land Use (pure; shared by the page, the worker, the generator and the Node verifier).
//
// Design input: parcel overrides { id, p, ax, az, a } assigned by the designer to real lots:
//   id   the HYBRID-05.1 stable parcel id of the lot when it was assigned
//   p    program: 'R' Residential, 'M' Mixed Use, 'W' Waterfront Commons
//   ax, az, a   lineage anchor: the lot centroid (0.1 m) and area (m²) at assignment time
// Procedural default = no override (the lot follows DNA + density alone). Overrides are a separate list; they never
// rewrite the density or DNA strokes.
//
// Rule order (deterministic):  rule = program( modulateRule( mixRule(wB), d ) )
//   DNA chooses the morphological logic, density scales its intensity, the program then constrains what is built on the lot.
//   Hard constraints come last of all and win: footprint containment / setbacks / plinth (building generator) and the
//   exact-water filter (HYBRID-01.5b) can still leave a lot empty, and the realised values are reported, not the targets.
//   R  Residential          occupancy 1: every lot whose footprint is geometrically feasible is built (no random vacancy);
//                           footprint, depth and height stay those of DNA + density.
//   M  Mixed Use            occupancy 1 and side setback 0.15 m (DNA 0.4 m): the footprint fills the lot frontage almost edge
//                           to edge (a near-continuous street wall); each building records its ACTIVE FRONTAGE = footprint edges lying on the lot's
//                           land-road frontage line (length + segments). Only geometry: no shops or interiors are modelled.
//                           A lot without a land-road frontage connected to the main land network is rejected.
//   W  Waterfront Commons   occupancy 0: no building; the lot polygon becomes an open-space polygon with its usable area,
//                           its water edge length and its access to the main land (pedestrian) network. Only lots within
//                           LAND_USE_RULES.waterfrontM of water are valid; others are rejected (reported, not applied).
//
// Reconciliation after infrastructure edits: an override applies to the lot with the same id; otherwise to the ONE current
// lot that contains its anchor, lies in the same block and has an area within lineageAreaRatio of the original (a re-cut of
// the same lot); otherwise it is a conflict (reported, not applied). A program is never moved to an unrelated lot.
export const LAND_USE_RULES = Object.freeze({
  programs: Object.freeze({ R: 'Residential', M: 'Mixed Use', W: 'Waterfront Commons' }),
  maxOverrides: 400,
  waterfrontM: 20, // a Waterfront Commons lot must have part of its boundary within this distance of water
  waterEdgeM: 12, // boundary samples within this distance of water count as water edge (across a quay road)
  accessExtraM: 3, // frontage line to road centreline: half the road width + this
  frontageTolM: 1.5, // footprint edge within this distance of the lot's road frontage line = active frontage (the lot boundary itself lies about 0.85 m behind that line: parcel inset + road-edge offset)
  mixedSideSetbackM: 0.15, // Mixed Use side setback (DNA rules: 0.4 m); 0 would put the footprint ON the lot edge, which the building generator rejects as not contained
  lineageAreaRatio: 2, // anchor match accepted only for a lot of 1/2 … 2 × the original area
});
const L = LAND_USE_RULES;
const r1 = v => Math.round(v * 10) / 10;
export const centroidOf = poly => ({ x: poly.reduce((s, q) => s + q.x, 0) / poly.length, z: poly.reduce((s, q) => s + q.z, 0) / poly.length });
export const ringArea = p => { let s = 0; for (let i = 0; i < p.length; i += 1) { const a = p[i]; const b = p[(i + 1) % p.length]; s += a.x * b.z - b.x * a.z; } return Math.abs(s / 2); };
export const inside = (poly, x, z) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > z) !== (poly[j].z > z) && x < ((poly[j].x - poly[i].x) * (z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) ins = !ins; return ins; };
const segDist = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0; return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
const blockOfId = id => String(id).split('-')[0];

export function normalizeLandUse(raw) {
  const list = (Array.isArray(raw) ? raw : raw?.overrides ?? []).filter(o => o && o.id && L.programs[o.p]).map(o => ({ id: String(o.id), p: o.p, ax: r1(o.ax ?? 0), az: r1(o.az ?? 0), a: Math.round(o.a ?? 0) }));
  const byId = new Map(); for (const o of list) byId.set(o.id, o); // last assignment of a lot wins
  return [...byId.values()].slice(-L.maxOverrides).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
export const landUseKeyPart = raw => { const n = normalizeLandUse(raw); return n.length ? n.map(o => [o.id, o.p]) : null; };
// Edit operations (pure): assign a program to lots (render parcels), or restore them to the procedural default.
export const assignProgram = (list, parcels, p) => normalizeLandUse([...normalizeLandUse(list).filter(o => !parcels.some(q => q.id === o.id)), ...parcels.map(q => { const c = centroidOf(q.polygon); return { id: q.id, p, ax: c.x, az: c.z, a: ringArea(q.polygon) }; })]);
export const restoreProcedural = (list, ids) => normalizeLandUse(list).filter(o => !ids.includes(o.id));

// Overrides → current lots. parcels: generator or render parcels ({ id, blockId, polygon }).
export function reconcile(overrides, parcels) {
  const byId = new Map(parcels.map(p => [p.id, p])); const active = new Map(); const report = { overrides: overrides.length, byId: 0, byAnchor: [], conflicts: [] };
  for (const o of overrides) {
    if (byId.has(o.id)) { active.set(o.id, o.p); report.byId += 1; continue; }
    const hits = parcels.filter(p => inside(p.polygon, o.ax, o.az));
    const lot = hits.length === 1 ? hits[0] : null; const area = lot ? ringArea(lot.polygon) : 0;
    if (!lot) { report.conflicts.push({ id: o.id, program: o.p, reason: hits.length ? 'anchor inside more than one lot' : 'lot no longer exists (anchor not inside any lot)' }); continue; }
    if (lot.blockId !== blockOfId(o.id)) { report.conflicts.push({ id: o.id, program: o.p, reason: `anchor now in another block (${lot.blockId})` }); continue; }
    if (o.a && (area > o.a * L.lineageAreaRatio || area * L.lineageAreaRatio < o.a)) { report.conflicts.push({ id: o.id, program: o.p, reason: `lot re-cut beyond the lineage limit (${o.a} → ${Math.round(area)} m²)` }); continue; }
    if (active.has(lot.id)) { report.conflicts.push({ id: o.id, program: o.p, reason: `its lineage lot ${lot.id} already has a program` }); continue; }
    active.set(lot.id, o.p); report.byAnchor.push({ from: o.id, to: lot.id, program: o.p });
  }
  return { active, report };
}

// Program applied to a (DNA + density) building rule; cached per rule object.
const cache = new WeakMap();
export function programRule(rule, p) {
  if (!p) return rule;
  if (!cache.has(rule)) cache.set(rule, {}); const c = cache.get(rule); if (c[p]) return c[p];
  const out = Object.freeze(p === 'W' ? { ...rule, occupancy: 0, program: 'W' } : p === 'M' ? { ...rule, occupancy: 1, sideSetback: L.mixedSideSetbackM, program: 'M' } : { ...rule, occupancy: 1, program: 'R' });
  c[p] = out; return out;
}

// ---------- Geometry of the programs (exact water field phi: phi < 0 water) ----------
// Water edge of a polygon: boundary samples (1 m) within waterEdgeM of water (8 directions); and whether any boundary sample
// lies within waterfrontM of water.
export function waterEdge(poly, phi) {
  let edge = 0; let near = false; const dirs = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
  const wetWithin = (p, R) => { for (let r = 1; r <= R; r += 1) for (const [dx, dz] of dirs) if (phi(p.x + dx * r, p.z + dz * r) < 0) return true; return false; };
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]; const b = poly[(i + 1) % poly.length]; const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
    for (let k = 0; k < n; k += 1) { const p = { x: a.x + ((b.x - a.x) * (k + 0.5)) / n, z: a.z + ((b.z - a.z) * (k + 0.5)) / n }; const seg = Math.hypot(b.x - a.x, b.z - a.z) / n; if (wetWithin(p, L.waterEdgeM)) { edge += seg; near = true; } else if (!near && k % 2 === 0 && wetWithin(p, L.waterfrontM)) near = true; }
  }
  return { waterEdgeM: r1(edge), waterfront: near };
}
// Access: a frontage line whose midpoint lies within (half width + accessExtraM) of a land road / bridge edge of the MAIN
// land component. edges: render edges ({ kind, width, points, component }); main: render.mainComponent.
export function frontageAccess(frontageLines, edges, main) {
  const land = edges.filter(e => e.kind !== 'canal');
  let best = null;
  for (const line of frontageLines ?? []) {
    if (line.length < 2) continue; const m = line[Math.floor(line.length / 2)]; const mid = line.length % 2 ? m : { x: (line[line.length / 2 - 1].x + m.x) / 2, z: (line[line.length / 2 - 1].z + m.z) / 2 };
    for (const e of land) { const lim = (e.width ?? 6) / 2 + L.accessExtraM; for (let i = 1; i < e.points.length; i += 1) { const d = segDist(mid, e.points[i - 1], e.points[i]); if (d <= lim && (!best || d < best.d)) best = { d: r1(d), main: e.component === main, kind: e.kind, roadClass: e.roadClass ?? null, point: { x: r1(mid.x), z: r1(mid.z) } }; } }
  }
  return best ? { connected: best.main, viaRoadClass: best.roadClass, point: best.point, distanceM: best.d } : { connected: false, viaRoadClass: null, point: null, distanceM: null };
}
// Active frontage: length of footprint edges lying on the lot's frontage lines (within frontageTolM), sampled every 0.5 m.
export function activeFrontage(footprint, frontageLines) {
  const segs = (frontageLines ?? []).flatMap(l => l.slice(1).map((b, i) => [l[i], b])); let len = 0; let frontLen = 0;
  for (const [a, b] of segs) frontLen += Math.hypot(b.x - a.x, b.z - a.z);
  for (let i = 0; i < footprint.length; i += 1) {
    const a = footprint[i]; const b = footprint[(i + 1) % footprint.length]; const L0 = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.max(1, Math.ceil(L0 / 0.5));
    for (let k = 0; k < n; k += 1) { const p = { x: a.x + ((b.x - a.x) * (k + 0.5)) / n, z: a.z + ((b.z - a.z) * (k + 0.5)) / n }; if (segs.some(([c, d]) => segDist(p, c, d) <= L.frontageTolM)) len += L0 / n; }
  }
  return { activeFrontageM: r1(len), lotFrontageM: r1(frontLen), share: frontLen ? +(Math.min(1, len / frontLen)).toFixed(3) : 0 };
}

// ---------- Metrics of a final city over a set of lots (ids) ----------
export function landUseMetrics(render, ids = null) {
  const sel = ids ? new Set(ids) : null; const lots = render.parcels.filter(p => !sel || sel.has(p.id)); const lotIds = new Set(lots.map(p => p.id));
  const bs = render.buildings.filter(b => lotIds.has(b.parcelId));
  const lotArea = lots.reduce((s, p) => s + ringArea(p.polygon), 0); const fp = bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)), 0);
  const byProgram = { procedural: 0, R: 0, M: 0, W: 0 }; for (const p of lots) byProgram[p.program ?? 'procedural'] += Math.round(ringArea(p.polygon));
  const open = (render.openSpaces ?? []).filter(o => lotIds.has(o.parcelId));
  const mixed = bs.filter(b => b.program === 'M');
  return {
    lots: lots.length, lotAreaM2: Math.round(lotArea), landAreaByProgramM2: byProgram, buildings: bs.length, builtLots: new Set(bs.map(b => b.parcelId)).size,
    footprintM2: Math.round(fp), siteCoverage: lotArea ? +(fp / lotArea).toFixed(3) : 0, unbuiltM2: Math.round(lotArea - fp),
    floorAreaM2: Math.round(bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)) * (b.floors ?? 0), 0)), far: lotArea ? +(bs.reduce((s, b) => s + (b.area ?? ringArea(b.polygon)) * (b.floors ?? 0), 0) / lotArea).toFixed(2) : 0,
    commons: { spaces: open.length, areaM2: Math.round(open.reduce((s, o) => s + o.areaM2, 0)), waterEdgeM: r1(open.reduce((s, o) => s + o.waterEdgeM, 0)), connected: open.filter(o => o.access.connected).length, connectedAreaM2: Math.round(open.filter(o => o.access.connected).reduce((s, o) => s + o.areaM2, 0)) },
    mixedUse: { buildings: mixed.length, activeFrontageM: r1(mixed.reduce((s, b) => s + (b.activeFrontageM ?? 0), 0)), lotFrontageM: r1(mixed.reduce((s, b) => s + (b.lotFrontageM ?? 0), 0)) },
  };
}
