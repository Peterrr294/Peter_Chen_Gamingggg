// CITY-03C shared morphology grammar (pure; Node + worker). ONE engine for every Urban DNA, between valid parcels and
// building massing. DNA only changes rule eligibility, rule priorities and parameter distributions; the geometry always
// comes from the authoritative parcels (polygon, frontage lines), blocks and terrain (shoreline):
//   street wall      a frontage band of each parcel (depth from the street line, rear yard kept); block faces share a
//                    cornice band so heights vary around a coherent street edge;
//   perimeter court  every parcel of an eligible block takes a shallower band from its street line; the union of the
//                    parcels' rear parts is the courtyard (a real void, measured with the GROWTH-02B courtyard measure);
//   corner           a parcel with two street lines meeting at a real angle gets a second band (L-shaped mass) and a
//                    taller corner part;
//   waterfront       a parcel with a shoreline edge builds a band set back from the water's edge, facing the water.
// Every footprint is the parcel clipped by half-planes, so it never leaves its parcel; every result is validated with the
// PLAY-01A building validator (parcel, shoreline, plinth) and against every other new footprint; a parcel whose result
// fails keeps its original building (recorded). Deterministic: every choice is keyed by World Seed, block and parcel ids.
import { validateBuilding, footprintsOverlap } from '../play-01a/geometry.js';
import { shore } from '../play-01a/geometry.js';
import { fnv } from '../directional-growth/growthIntent.js';

export const GRAMMAR_VERSION = 'CITY-03C/pocket-grammar/v1';
// Shared rule set; per-DNA eligibility, priorities and distributions (every value a spatial quantity).
export const GRAMMAR_POLICY = Object.freeze({
  manhattanGrid: Object.freeze({ priority: ['perimeterCourt', 'streetWall'], waterfront: true, frontDepthM: 24, minRearYardM: 5, ringDepthM: 14, minCourtWidthM: 14, minCourtParcels: 8, courtIntensityMax: 0.5, wallFloors: [7, 30], courtFloors: [8, 12], waterFloors: [6, 10], waterDepthM: 16, waterSetbackM: 3, cornerAccentFloors: 3, corniceJitterFloors: 1, floorM: 3.6, intensityRadiusM: 1100 }),
  veniceWaterNetwork: Object.freeze({ priority: ['waterfront', 'perimeterCourt', 'streetWall'], waterfront: true, frontDepthM: 12, minRearYardM: 3, ringDepthM: 9, minCourtWidthM: 8, minCourtParcels: 6, courtIntensityMax: 1, wallFloors: [3, 5], courtFloors: [3, 4], waterFloors: [4, 5], waterDepthM: 12, waterSetbackM: 1.5, cornerAccentFloors: 1, corniceJitterFloors: 1, floorM: 3.3, intensityRadiusM: 700 }),
});
const FIX = Object.freeze({ partyWallM: 0.05, ringGapM: 5, ringProbeM: 3, minPartAreaM2: 12, minLineM: 4, cornerMinDeg: 45, minFrontedShare: 0.9, waterProbeM: 2.5 });
const NUM = ['courtIntensityMax', 'frontDepthM', 'minRearYardM', 'ringDepthM', 'minCourtWidthM', 'waterDepthM', 'waterSetbackM', 'cornerAccentFloors', 'floorM', 'intensityRadiusM'];
const RANGE = ['wallFloors', 'courtFloors', 'waterFloors'];
// Parameters at a position: a single DNA, or (transition regions) the numeric blend of the two DNA tables by the local
// secondary share w (rule priority from the dominant DNA). Never a separate generator.
export function paramsAt(primary, secondary = null, w = 0) {
  const A = GRAMMAR_POLICY[primary]; if (!secondary || w <= 0) return { ...A, dna: primary, w: 0 }; const B = GRAMMAR_POLICY[secondary];
  const mix = (a, b) => +(a + (b - a) * w).toFixed(3); const out = { priority: (w >= 0.5 ? B : A).priority, waterfront: A.waterfront || B.waterfront, minCourtParcels: Math.round(mix(A.minCourtParcels, B.minCourtParcels)), corniceJitterFloors: 1, dna: w >= 0.5 ? secondary : primary, w: +w.toFixed(3) };
  for (const k of NUM) out[k] = mix(A[k], B[k]); for (const k of RANGE) out[k] = [Math.round(mix(A[k][0], B[k][0])), Math.round(mix(A[k][1], B[k][1]))]; return out;
}
// ---------- polygon helpers ----------
const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a.x * b.z - b.x * a.z; } return Math.abs(s) / 2; };
const centroid = r => ({ x: r.reduce((s, p) => s + p.x, 0) / r.length, z: r.reduce((s, p) => s + p.z, 0) / r.length });
function clip(poly, n, c) { // keep n·p <= c (Sutherland-Hodgman against one half-plane)
  const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const da = n.x * a.x + n.z * a.z - c, db = n.x * b.x + n.z * b.z - c;
    if (da <= 0) out.push(a); if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }); } }
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p.x - q.x, p.z - q.z) > 1e-6; });
}
function inset(poly, m) { // pull every vertex toward the centroid by m (small party-wall tolerance; validated afterwards)
  const c = centroid(poly); return poly.map(p => { const d = Math.hypot(p.x - c.x, p.z - c.z) || 1; const k = Math.max(0, (d - m) / d); return { x: +(c.x + (p.x - c.x) * k).toFixed(3), z: +(c.z + (p.z - c.z) * k).toFixed(3) }; });
}
// a straight frontage reference from a polyline: origin, unit direction, inward normal toward the parcel
function lineFrame(line, parcel) {
  const a = line[0], b = line[line.length - 1]; const L = Math.hypot(b.x - a.x, b.z - a.z); if (L < FIX.minLineM) return null;
  const u = { x: (b.x - a.x) / L, z: (b.z - a.z) / L }; let n = { x: -u.z, z: u.x }; const c = centroid(parcel.polygon); if ((c.x - a.x) * n.x + (c.z - a.z) * n.z < 0) n = { x: -n.x, z: -n.z };
  return { a, u, n, length: L, deg: (Math.atan2(u.z, u.x) * 180 / Math.PI + 180) % 180 };
}
const band = (poly, f, from, to) => { let p = clip(poly, { x: -f.n.x, z: -f.n.z }, -(f.a.x * f.n.x + f.a.z * f.n.z) - from); p = clip(p, f.n, f.a.x * f.n.x + f.a.z * f.n.z + to); return p; }; // from <= (p - a)·n <= to
const depthOf = (poly, f) => Math.max(...poly.map(p => (p.x - f.a.x) * f.n.x + (p.z - f.a.z) * f.n.z));
// shoreline edges of a parcel: edge midpoints whose outside probe is water
function waterEdge(parcel, fields) {
  const r = parcel.polygon; const c = centroid(r); let best = null;
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; const L = Math.hypot(b.x - a.x, b.z - a.z); if (L < FIX.minLineM) continue; const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; let nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; if ((c.x - m.x) * nx + (c.z - m.z) * nz > 0) { nx = -nx; nz = -nz; }
    if (shore(fields, { x: m.x + nx * FIX.waterProbeM, z: m.z + nz * FIX.waterProbeM }) < 0 && (!best || L > best.length)) best = { line: [a, b], length: L }; }
  return best;
}
// longest run (m) of the block edge, probed ringProbeM inside, not covered by a parcel that holds a building: a perimeter
// ring can enclose a courtyard only when every such run is shorter than the courtyard opening (GROWTH-02B: 5 m)
function inPoly(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; }
function ringGapOf(block, ps) {
  const P = block.polygon; let run = 0, first = -1, max = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; const L = Math.hypot(c.x - a.x, c.z - a.z); if (L < 1e-6) continue; const ux = (c.x - a.x) / L, uz = (c.z - a.z) / L;
    for (let t = 0.5; t < L; t += 1) { const x = a.x + ux * t, z = a.z + uz * t; let px = x - uz * FIX.ringProbeM, pz = z + ux * FIX.ringProbeM; if (!inPoly(P, px, pz)) { px = x + uz * FIX.ringProbeM; pz = z - ux * FIX.ringProbeM; }
      if (ps.some(p => inPoly(p.polygon, px, pz))) { if (first < 0) first = run; max = Math.max(max, run); run = 0; } else run++; } }
  return first < 0 ? Infinity : Math.max(max, run + first); // the run that wraps around the start
}
const hash01 = (...k) => (parseInt(fnv(JSON.stringify(k)).slice(0, 8), 16) % 100000) / 100000;
const pick = (range, t) => Math.round(range[0] + (range[1] - range[0]) * Math.max(0, Math.min(1, t)));

// ---------- the grammar ----------
// input: { worldSeed, blocks, parcels, buildings (current, by parcel), fields, centre:{x,z}, paramsOf(x,z) -> params }
export function runGrammar({ worldSeed, blocks, parcels, buildings, fields, centre, paramsOf }) {
  const t0 = performance.now(); const byBlock = new Map(); for (const p of parcels) { if (!byBlock.has(p.blockId)) byBlock.set(p.blockId, []); byBlock.get(p.blockId).push(p); }
  const current = new Map(); for (const b of buildings) { if (!current.has(b.parcelId)) current.set(b.parcelId, []); current.get(b.parcelId).push(b); }
  const out = []; const provenance = []; const blockRules = [];
  for (const block of blocks) {
    const ps = byBlock.get(block.id); if (!ps?.length) continue; const bc = centroid(block.polygon); const P = paramsOf(bc.x, bc.z);
    // block context (authoritative geometry only)
    const axis = (block.metrics?.principalAxisDeg ?? 0) * Math.PI / 180; const along = block.polygon.map(p => p.x * Math.cos(axis) + p.z * Math.sin(axis)); const across = block.polygon.map(p => -p.x * Math.sin(axis) + p.z * Math.cos(axis));
    const minDim = Math.min(Math.max(...along) - Math.min(...along), Math.max(...across) - Math.min(...across)); const fronted = ps.filter(p => (p.frontageLines ?? []).some(l => l.length >= 2)).length / ps.length;
    const ringGap = ringGapOf(block, ps.filter(p => current.has(p.id)));
    const intensity = Math.max(0, 1 - Math.hypot(bc.x - centre.x, bc.z - centre.z) / P.intensityRadiusM);
    const eligible = { perimeterCourt: intensity <= P.courtIntensityMax && ringGap < FIX.ringGapM && ps.length >= P.minCourtParcels && fronted >= FIX.minFrontedShare && minDim >= 2 * P.ringDepthM + P.minCourtWidthM, streetWall: fronted > 0, waterfront: P.waterfront };
    const blockRule = P.priority.find(r => r !== 'waterfront' && eligible[r]) ?? 'base'; blockRules.push({ blockId: block.id, rule: blockRule, minDimM: +minDim.toFixed(1), parcels: ps.length, fronted: +fronted.toFixed(2), intensity: +intensity.toFixed(2), ringGapM: Number.isFinite(ringGap) ? ringGap : null, dna: P.dna, w: P.w });
    for (const p of ps) {
      const pp = paramsOf(...Object.values(centroid(p.polygon))); const lines = (p.frontageLines ?? []).filter(l => l.length >= 2).map(l => lineFrame(l, p)).filter(Boolean).sort((a, b) => b.length - a.length);
      const water = pp.waterfront ? waterEdge(p, fields) : null; const wf = water ? lineFrame(water.line, p) : null; const old = current.get(p.id) ?? [];
      const face = lines[0] ? `${block.id}|${p.frontageRoadId ?? Math.round(lines[0].deg)}` : `${block.id}|-`;
      const cornice = blockRule === 'perimeterCourt' ? pick(pp.courtFloors, hash01(worldSeed, block.id, 'court')) : pick(pp.wallFloors, 0.25 * hash01(worldSeed, face) + 0.75 * intensity);
      const jitter = Math.round((hash01(worldSeed, p.id, 'j') * 2 - 1) * pp.corniceJitterFloors); const floors = Math.max(1, cornice + jitter);
      const parts = []; let rule = null;
      const rear = f => Math.max(0, depthOf(p.polygon, f) - pp.minRearYardM);
      if (wf && pp.priority.indexOf('waterfront') !== -1 && (pp.priority.indexOf('waterfront') === 0 || !lines.length)) { // waterfront band, set back from the water's edge
        const d = Math.min(pp.waterDepthM, rear(wf)); if (d > 3) { parts.push({ poly: band(p.polygon, wf, pp.waterSetbackM, pp.waterSetbackM + d), floors: pick(pp.waterFloors, hash01(worldSeed, p.id, 'w')), role: 'waterfront' }); rule = 'waterfront'; }
      }
      if (!rule && lines.length) {
        const f = lines[0]; const d = Math.min(blockRule === 'perimeterCourt' ? pp.ringDepthM : pp.frontDepthM, rear(f));
        if (d > 3) { parts.push({ poly: band(p.polygon, f, 0, d), floors, role: blockRule === 'perimeterCourt' ? 'court ring' : 'street wall' }); rule = blockRule === 'perimeterCourt' ? 'perimeterCourt' : 'streetWall'; }
        const g = lines[1]; const ang = g ? Math.min(Math.abs(f.deg - g.deg), 180 - Math.abs(f.deg - g.deg)) : 0;
        if (rule && g && ang >= FIX.cornerMinDeg) { // corner: second band, not overlapping the first, and a taller corner
          const d2 = Math.min(blockRule === 'perimeterCourt' ? pp.ringDepthM : pp.frontDepthM, rear(g)); let q = band(p.polygon, g, 0, d2); q = clip(q, { x: -f.n.x, z: -f.n.z }, -(f.a.x * f.n.x + f.a.z * f.n.z) - d);
          if (q.length >= 3 && area(q) >= FIX.minPartAreaM2) { parts.push({ poly: q, floors: floors + pp.cornerAccentFloors, role: 'corner' }); parts[0].floors += pp.cornerAccentFloors; rule += '+corner'; }
        }
      }
      // build, validate, else keep the original building of this parcel
      const made = []; let failed = null;
      for (const [k, part] of parts.entries()) {
        const poly = part.poly.length >= 3 ? inset(part.poly, FIX.partyWallM) : []; if (poly.length < 3 || area(poly) < FIX.minPartAreaM2) continue;
        const ref = old[0]; const height = +(part.floors * pp.floorM).toFixed(2);
        const b = { id: `${p.id}-G${k}`, parcelId: p.id, blockId: p.blockId, footprint: { polygon: poly, holes: [] }, footprintArea: +area(poly).toFixed(2), baseElevation: ref?.baseElevation ?? 0, groundMin: ref?.groundMin ?? 0, plinthHeight: ref?.plinthHeight ?? 0, bottomElevation: ref?.bottomElevation ?? 0, height, floorsEstimate: part.floors, coverageRatio: +(area(poly) / p.area).toFixed(3), frontageRoadId: p.frontageRoadId, frontageType: p.frontageType, orientationDeg: ref?.orientationDeg ?? 0, buildingType: `grammar:${part.role}`, validationFlags: { ...(ref?.validationFlags ?? {}), grammar: GRAMMAR_VERSION, courtyard: part.role === 'court ring' } };
        if (!ref) { failed = 'no reference building for the terrain plinth (parcel had no building)'; break; }
        const v = validateBuilding(b, p, fields); if (!v.ok) { failed = v.reason; break; } made.push({ b, role: part.role });
      }
      if (!failed && made.length) { for (const m of made) { out.push(m.b); provenance.push({ buildingId: m.b.id, parcelId: p.id, blockId: p.blockId, rule, role: m.role, floors: m.b.floorsEstimate, dna: pp.dna, w: pp.w, face }); } }
      else for (const b of old) { out.push(b); provenance.push({ buildingId: b.id, parcelId: p.id, blockId: p.blockId, rule: 'kept', role: 'original', reason: failed ?? (parts.length ? 'parts too small' : rule ? 'no usable part' : 'no frontage line or water edge'), dna: pp.dna, w: pp.w }); }
    }
  }
  // no unauthorised overlaps among the new footprints (parcels are disjoint, so any overlap is a defect)
  const t1 = performance.now(); let overlaps = 0; const grid = new Map(); const cell = 40;
  for (const b of out) { const xs = b.footprint.polygon.map(p => p.x), zs = b.footprint.polygon.map(p => p.z); b.__box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; for (let x = Math.floor(b.__box[0] / cell); x <= Math.floor(b.__box[2] / cell); x++) for (let z = Math.floor(b.__box[1] / cell); z <= Math.floor(b.__box[3] / cell); z++) { const k = `${x},${z}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); } }
  const seen = new Set(); for (const list of grid.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], c = list[j]; if (a.parcelId === c.parcelId) continue; const k = a.id < c.id ? `${a.id}|${c.id}` : `${c.id}|${a.id}`; if (seen.has(k)) continue; seen.add(k); if (a.__box[2] < c.__box[0] || c.__box[2] < a.__box[0] || a.__box[3] < c.__box[1] || c.__box[3] < a.__box[1]) continue; if (footprintsOverlap(a, c)) overlaps++; }
  for (const b of out) delete b.__box;
  const signature = fnv(JSON.stringify(out.map(b => [b.id, b.height, b.footprint.polygon.map(p => [p.x, p.z])])));
  return { version: GRAMMAR_VERSION, buildings: out, provenance, blockRules, overlaps, signature, ms: { grammar: Math.round(t1 - t0), overlapCheck: Math.round(performance.now() - t1) } };
}
