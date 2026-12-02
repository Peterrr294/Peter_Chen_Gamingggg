// PLAY-01D evolutionary DNA transition: one region generated through the SHARED generators under a continuous,
// world-space DNA field. No new generator, no coordinate interpolation between cities, no 0.5 label switch.
//
//  field      w(x,z) = secondary-DNA influence in [0,1]: log-normal source influences (play-01b dnaField radii) shifted
//             by real terrain context (distance to water from the region's own terrain) and by growth history
//             (distance from the edge the region grew from). Queried per edge midpoint, parcel and building position.
//  topology   explicit, recorded selection on one graph: the primary (growing) city's network is the base; each base
//             road either stays or yields; each road/canal of the secondary DNA's network ON THE SAME TERRAIN is
//             adopted or refused; crossings become junctions only at legal angles; dangling ends are stitched only
//             along dry, short connectors; adopted pieces without access to kept streets are dropped.
//  numbers    parcel and building traits per position from effectiveTraits() (the existing urbanDNA blend), in 16
//             quantised levels so rule objects are shared.
import { generateNetwork, createSampler, findCrossings } from '../seed-terrain/NetworkGenerator.js';
import { GraphBuilder } from '../seed-terrain/NetworkGraph.js';
import { matchCity } from '../seed-terrain/CityMatcher.js';
import { generateBlocks } from '../seed-terrain/BlockGenerator.js';
import { generateParcels } from '../seed-terrain/ParcelGenerator.js';
import { generateBuildings } from '../seed-terrain/BuildingGenerator.js';
import { NETWORK_COMMON, strategyParams } from '../seed-terrain/networkStrategies.js';
import { PARCEL_RULES } from '../seed-terrain/parcelRules.js';
import { effectiveTraits } from '../city-of-cities/urbanDNA.js';
import { shore } from '../play-01a/geometry.js'; // PLAY-01E: authoritative per-node water test (as drawn and as validated)

export const HYBRID_VERSION = 'PLAY-01E/negotiation-v2';
// Public rule parameters (each with a spatial meaning). Thresholds are per class, not one 0.5 cut.
export const RULES = Object.freeze({
  yieldAt: Object.freeze({ primary: 0.88, secondary: 0.76, local: 0.62 }), // secondary influence at which a base street of this class yields
  adoptAt: Object.freeze({ canal: 0.34, road: 0.5 }), // secondary influence at which a secondary canal / street is adopted
  historyM: 220, historyBias: 0.14, // within this distance of the parent edge, base streets resist yielding (inherited structure)
  waterReachM: 110, waterLogit: 1.6, // water within this distance strengthens the canal-city influence (terrain context)
  minCrossDeg: 35, stitchM: 30, duplicateM: 8, duplicateDeg: 20, levels: 16,
  // PLAY-01E negotiation-v2 (grid base): every base street is kept (primary/secondary continuity); secondary streets
  // are adopted only near real water; grid blocks are subdivided by Venice lanes (calli) as influence grows.
  keepAllBase: true, waterfrontWet: 0.5, laneFrom: 0.35, laneGrade: 0.12, laneMinM: 18, blockRect: 0.85,
});
const PROTO = { manhattanGrid: 'manhattan', veniceWaterNetwork: 'venice' };
const WATERY = 'veniceWaterNetwork';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mid = pts => { let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); seg.push(l); L += l; } let h = L / 2; for (let i = 1; i < pts.length; i++) { if (h <= seg[i - 1]) { const t = seg[i - 1] ? h / seg[i - 1] : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t }; } h -= seg[i - 1]; } return pts[0]; };
const axis = pts => { const d = Math.atan2(pts.at(-1).z - pts[0].z, pts.at(-1).x - pts[0].x) * 180 / Math.PI; return ((d % 180) + 180) % 180; };
const angleDiff = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };

// ---------- continuous field ----------
// Water distance from the region's authoritative terrain (8 m grid, two-pass chamfer), used as spatial context.
function waterDistance(fields) {
  const g = fields.grid; const res = 8; const n = Math.round(g.size / res); const sampler = createSampler(fields);
  const d = new Float32Array(n * n); const INF = 1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = g.originX - g.size / 2 + (i + .5) * res; const z = g.originZ - g.size / 2 + (j + .5) * res; d[j * n + i] = shore(fields, { x, z }) < 0 ? 0 : INF; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i) d[k] = Math.min(d[k], d[k - 1] + res); if (j) d[k] = Math.min(d[k], d[k - n] + res); }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; if (i < n - 1) d[k] = Math.min(d[k], d[k + 1] + res); if (j < n - 1) d[k] = Math.min(d[k], d[k + n] + res); }
  return (x, z) => { const i = clamp(Math.floor((x - (g.originX - g.size / 2)) / res), 0, n - 1); const j = clamp(Math.floor((z - (g.originZ - g.size / 2)) / res), 0, n - 1); return d[j * n + i]; };
}
// sources: play-01b source records { dna, x, z, radiusM }. primary: the growing city's engine DNA. parentSide: side of
// the region facing its parent ('minX' | 'maxX' | 'minZ' | 'maxZ' | null).
export function transitionField({ sources, primary, fields, parentSide }) {
  const secondary = sources.find(s => s.dna !== primary)?.dna; const src = Object.fromEntries(sources.map(s => [s.dna, s]));
  const water = waterDistance(fields); const g = fields.grid; const h = g.size / 2;
  const parentDist = (x, z) => parentSide === 'minX' ? x - (g.originX - h) : parentSide === 'maxX' ? g.originX + h - x : parentSide === 'minZ' ? z - (g.originZ - h) : parentSide === 'maxZ' ? g.originZ + h - z : Infinity;
  const score = (s, x, z) => -((x - s.x) ** 2 + (z - s.z) ** 2) / (2 * s.radiusM ** 2);
  const sample = (x, z) => {
    const geometric = score(src[secondary], x, z) - score(src[primary], x, z); // log-ratio of the two source influences
    const wet = 1 - clamp(water(x, z) / RULES.waterReachM);
    const terrain = (secondary === WATERY ? 1 : -1) * RULES.waterLogit * wet; // water favours the canal city wherever it is
    const w = 1 / (1 + Math.exp(-(geometric + terrain)));
    return { w, geometric: 1 / (1 + Math.exp(-geometric)), wet, history: RULES.historyBias * clamp(1 - parentDist(x, z) / RULES.historyM) };
  };
  return { version: HYBRID_VERSION, primary, secondary, parentSide, sample, w: (x, z) => sample(x, z).w };
}
// Composition of a region (9 × 9 samples): is there a genuine transition inside it?
export function composition(field, grid) {
  const ws = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) ws.push(field.w(grid.originX - grid.size / 2 + (i + .5) * grid.size / 9, grid.originZ - grid.size / 2 + (j + .5) * grid.size / 9));
  return { min: Math.min(...ws), max: Math.max(...ws), mean: ws.reduce((a, b) => a + b, 0) / ws.length };
}

// ---------- topology: explicit negotiation on one graph ----------
export function negotiateNetwork({ base, fields, analysis, config, field }) {
  const t0 = performance.now(); const grid = fields.grid; const sampler = createSampler(fields);
  const secondaryMatch = matchCity(analysis, { override: field.secondary });
  const other = generateNetwork(fields, analysis, secondaryMatch, config, { loops: true }); // the secondary DNA on the SAME terrain
  const b = new GraphBuilder(grid); b.heightAt = sampler.height;
  const records = []; const origin = new Map(); // builder edge id → 'base' | 'adopted' | 'stitch'
  const add = (pts, props, tag) => { const id = b.edge(pts, props); if (id) origin.set(id, tag); return id; };
  const nodeAt = (net, i) => net.nodes[i];
  const W = (pts, history = false) => { const m = mid(pts); const s = field.sample(m.x, m.z); return { ...s, at: m, eff: history ? s.w - s.history : s.w }; };
  // 1. base streets: all enter the graph; those past their class limit are only CANDIDATES to yield (decided in step 5,
  //    after adoption, so a base street that is the only access for adopted streets is kept). Canals/tunnels stay.
  const candidate = new Map(); // source marker → yield info
  const gridBase = RULES.keepAllBase && field.primary === 'manhattanGrid'; // v2 hard rule: grid continuity
  for (const e of base.edges) {
    const props = { kind: e.kind, roadClass: e.roadClass, width: e.width, ...(e.rule ? { rule: e.rule } : {}), ...(e.tunnel ? { tunnel: e.tunnel } : {}) };
    const s = W(e.points, true); const port = nodeAt(base, e.from).onBoundary || nodeAt(base, e.to).onBoundary;
    const limit = (RULES.yieldAt[e.roadClass] ?? RULES.yieldAt.local) + (port ? 0.06 : 0);
    if (e.kind === 'canal' || e.kind === 'tunnel' || s.eff < limit || gridBase) { add(e.points, { ...props, source: `${e.source ?? ''} [01D keep ${field.primary}]` }, 'base'); records.push({ rule: 'keep-base', kind: e.kind, roadClass: e.roadClass, w: +s.w.toFixed(3), history: +s.history.toFixed(3), at: s.at }); }
    else { const mark = `[01D may-yield #${candidate.size}]`; candidate.set(mark, { kind: e.kind, roadClass: e.roadClass, w: +s.w.toFixed(3), history: +s.history.toFixed(3), limit: +limit.toFixed(3), at: s.at }); add(e.points, { ...props, source: `${e.source ?? ''} ${mark}` }, 'base'); }
  }
  const kept = [...b.edges.values()].filter(e => e.kind !== 'canal' && !/may-yield/.test(e.source));
  // 2. secondary streets and canals: adopt or refuse
  for (const e of other.edges) {
    if (e.kind === 'tunnel' || e.kind === 'bridgeCandidate') continue;
    const s = W(e.points); const need = e.kind === 'canal' ? RULES.adoptAt.canal : RULES.adoptAt.road;
    if (s.w < need) continue;
    if (gridBase && e.kind !== 'canal' && s.wet < RULES.waterfrontWet) { records.push({ rule: 'refuse-inland-venice-street', kind: e.kind, roadClass: e.roadClass, w: +s.w.toFixed(3), at: s.at }); continue; }
    if (e.kind !== 'canal') { // an aligned street already there: the base street serves (no duplicate parallel street)
      const a = axis(e.points); const dup = kept.some(k => { const m = mid(k.points); return Math.hypot(m.x - s.at.x, m.z - s.at.z) < RULES.duplicateM + Math.max(e.length, 0) / 2 && angleDiff(axis(k.points), a) < RULES.duplicateDeg && nearPolyline(k.points, s.at) < RULES.duplicateM; });
      if (dup) { records.push({ rule: 'refuse-duplicate', kind: e.kind, roadClass: e.roadClass, w: +s.w.toFixed(3), at: s.at }); continue; }
    }
    const id = add(e.points, { kind: e.kind, roadClass: e.roadClass, width: e.width, source: `${e.source ?? ''} [01D adopt ${field.secondary}]`, ...(e.rule ? { rule: e.rule } : {}) }, 'adopted');
    if (id) records.push({ rule: e.kind === 'canal' ? 'adopt-canal' : 'adopt-street', kind: e.kind, roadClass: e.roadClass, w: +s.w.toFixed(3), at: s.at, edgeKey: id });
  }
  // 3. crossings between streets of different origin: junction at a legal angle, otherwise the adopted street is refused
  for (let round = 0; round < 600; round++) {
    const pairs = findCrossings([...b.edges.values()].filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'));
    const mixed = pairs.filter(([p, q]) => origin.get(p) !== origin.get(q)); if (!mixed.length) break;
    const [p, q] = mixed[0]; const ep = b.edges.get(p); const eq = b.edges.get(q); const hit = intersection(ep.points, eq.points);
    const adopted = origin.get(p) === 'adopted' ? p : q;
    if (!hit || hit.angle < RULES.minCrossDeg) { const e = b.edges.get(adopted); b.removeEdge(adopted); origin.delete(adopted); records.push({ rule: 'refuse-shallow-crossing', kind: e.kind, roadClass: e.roadClass, angle: hit ? +hit.angle.toFixed(1) : null, at: hit?.point ?? mid(e.points) }); continue; }
    const tp = origin.get(p); const tq = origin.get(q);
    const before = new Set(b.edges.keys()); b.splitEdgeAt(p, hit.si, hit.point); const node = b.splitEdgeAt(findOn(b, ep, hit.point, before, q) ?? q, hit.sj, hit.point);
    for (const id of b.edges.keys()) if (!before.has(id) && !origin.has(id)) { const e = b.edges.get(id); origin.set(id, e.source?.includes('adopt') ? 'adopted' : e.source?.includes('stitch') ? 'stitch' : 'base'); }
    void tp; void tq; void node;
    records.push({ rule: 'negotiated-junction', angle: +hit.angle.toFixed(1), at: hit.point, w: +field.w(hit.point.x, hit.point.z).toFixed(3) });
  }
  // 4. stitch dangling street ends to a street of the other origin along a short, dry connector
  const degree = id => b.nodes.get(id)?.edges.size ?? 0;
  for (const [id, e] of [...b.edges]) {
    if (!b.edges.has(id) || e.kind === 'canal' || e.kind === 'tunnel') continue;
    for (const end of [e.from, e.to]) {
      const n = b.nodes.get(end); if (!n || degree(end) !== 1 || b.boundarySide(n.x, n.z)) continue;
      const mine = origin.get(id); let best = null;
      for (const [oid, o] of b.edges) { if (oid === id || o.kind === 'canal' || o.kind === 'tunnel' || origin.get(oid) === mine) continue; const c = closest(o.points, n); if (c && c.d < RULES.stitchM && c.d > 1 && (!best || c.d < best.d)) best = { ...c, oid }; }
      if (!best) continue;
      const seg = [{ x: n.x, z: n.z }, best.point];
      if (!dry(fields, seg) || findCrossings([...b.edges.values()].filter(x => x.kind !== 'canal').concat([{ id: '__s', points: seg }])).some(pr => pr.includes('__s'))) { records.push({ rule: 'refuse-stitch', at: { x: n.x, z: n.z }, reason: 'wet or crossing connector' }); continue; }
      const before = new Set(b.edges.keys()); const node = b.splitEdgeAt(best.oid, best.si, best.point);
      for (const nid of b.edges.keys()) if (!before.has(nid)) origin.set(nid, origin.get(best.oid) ?? 'base');
      const nn = b.nodes.get(node); const sid = add([{ x: n.x, z: n.z }, { x: nn.x, z: nn.z }], { kind: 'road', roadClass: 'local', width: e.width, source: '[01D stitch connector]' }, 'stitch');
      if (sid) records.push({ rule: 'stitch-connector', lengthM: +best.d.toFixed(1), at: { x: n.x, z: n.z }, w: +field.w(n.x, n.z).toFixed(3) });
    }
  }
  // 5. yield: candidate base streets leave, strongest secondary influence first, unless the removal would cut adopted
  //    streets off from every kept base street (then the base street stays as an access spine and is recorded).
  const adoptedReach = () => { for (const comp of b.components(k => k !== 'canal')) { const tags = [...comp.edges].map(id => origin.get(id)); if (tags.includes('adopted') && !tags.includes('base')) return false; } return true; };
  const groups = new Map(); for (const [id, e] of b.edges) { const m = /\[01D may-yield #\d+\]/.exec(e.source ?? ''); if (m) { if (!groups.has(m[0])) groups.set(m[0], []); groups.get(m[0]).push(id); } }
  for (const [mark, ids] of [...groups].sort((x, y) => candidate.get(y[0]).w - candidate.get(x[0]).w || x[0].localeCompare(y[0]))) {
    const info = candidate.get(mark); const saved = ids.map(id => ({ id, e: b.edges.get(id), tag: origin.get(id) }));
    const reachBefore = adoptedReach(); for (const { id } of saved) { b.removeEdge(id); origin.delete(id); }
    if (reachBefore && !adoptedReach()) { for (const { e, tag } of saved) { const { id: _i, from: _f, to: _t, points, ...props } = e; add(points, { ...props, source: props.source.replace(mark, '[01D keep access-spine]') }, tag); } records.push({ rule: 'keep-access-spine', ...info }); }
    else records.push({ rule: 'yield-base', ...info });
  }
  for (const [id, e] of b.edges) if (/may-yield/.test(e.source ?? '')) e.source = e.source.replace(/\[01D may-yield #\d+\]/, '[01D keep]');
  // 6. access: an adopted street piece that never touches a kept base street has no route to the city: dropped
  for (const comp of b.components(k => k !== 'canal')) {
    const tags = new Set([...comp.edges].map(id => origin.get(id)));
    if (!tags.has('base')) { for (const id of comp.edges) b.removeEdge(id); records.push({ rule: 'refuse-no-access', edges: comp.edges.size, lengthM: Math.round(comp.length) }); }
  }
  if (gridBase) addLanes(b, sampler, fields, analysis, config, field, origin, records);
  b.pruneShortComponents(NETWORK_COMMON.minComponentLength);
  // A recorded junction survives only if its node still joins three or more streets after yielding and pruning.
  for (const r of records) if (r.rule === 'negotiated-junction') { let alive = false; for (const n of b.nodes.values()) if (Math.abs(n.x - r.at.x) < 0.01 && Math.abs(n.z - r.at.z) < 0.01) { alive = [...n.edges].filter(id => b.edges.get(id)?.kind !== 'canal').length >= 3; break; } if (!alive) r.rule = 'junction-dissolved'; }
  const { nodes: _n, edges: _e, edgePorts: _p, components: _c, removed: _r, stats: _s, signature: _g, units: _u, ...meta } = base;
  const counts = {}; for (const r of records) counts[r.rule] = (counts[r.rule] ?? 0) + 1;
  const network = b.finalize(sampler, { transitionWidth: config.transitionWidth, meta: { ...meta, hybrid: { version: HYBRID_VERSION, primary: field.primary, secondary: field.secondary, rules: RULES, counts, otherSignature: other.signature } } });
  return { network, records, counts, other, ms: performance.now() - t0 };
}
function nearPolyline(pts, p) { return closest(pts, p)?.d ?? Infinity; }
function closest(pts, p) { let best = null; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], q = pts[i]; const dx = q.x - a.x, dz = q.z - a.z; const L = dx * dx + dz * dz; if (!L) continue; const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / L, 0.02, 0.98); const x = a.x + dx * t, z = a.z + dz * t; const d = Math.hypot(p.x - x, p.z - z); if (!best || d < best.d) best = { d, si: i - 1, point: { x, z } }; } return best; }
function intersection(A, B) {
  for (let i = 1; i < A.length; i++) for (let j = 1; j < B.length; j++) {
    const p = A[i - 1], r = { x: A[i].x - p.x, z: A[i].z - p.z }, q = B[j - 1], s = { x: B[j].x - q.x, z: B[j].z - q.z };
    const den = r.x * s.z - r.z * s.x; if (Math.abs(den) < 1e-9) continue;
    const t = ((q.x - p.x) * s.z - (q.z - p.z) * s.x) / den; const u = ((q.x - p.x) * r.z - (q.z - p.z) * r.x) / den;
    if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) return { si: i - 1, sj: j - 1, point: { x: p.x + r.x * t, z: p.z + r.z * t }, angle: angleDiff(Math.atan2(r.z, r.x) * 180 / Math.PI, Math.atan2(s.z, s.x) * 180 / Math.PI) };
  }
  return null;
}
// After splitting p, the edge q is unchanged unless p === q; return q's id (still valid) or the piece containing the point.
function findOn(b, _ep, _pt, _before, q) { return b.edges.has(q) ? q : null; }
function dry(fields, seg) { for (let k = 0; k <= 8; k++) { const x = seg[0].x + (seg[1].x - seg[0].x) * k / 8; const z = seg[0].z + (seg[1].z - seg[0].z) * k / 8; if (shore(fields, { x, z }) < 0) return false; } return true; }

// ---------- numbers: per-position traits through the existing blend ----------
export function traitLevels(field) {
  const L = RULES.levels; const levels = [];
  for (let i = 0; i <= L; i++) { const t = i / L; levels.push(effectiveTraits({ engineDNA: field.primary, weights: { [PROTO[field.primary]]: 1 - t, [PROTO[field.secondary]]: t } })); }
  const at = (x, z) => levels[Math.round(clamp(field.w(x, z)) * L)];
  return { parcelAt: (x, z) => at(x, z).parcel, buildingAt: (x, z) => at(x, z).building, maxDepth: Math.max(...levels.map(l => l.parcel.maxDepth)) };
}
export function hybridUrban({ terrain, network, cityMatch, urbanSeed, centre, field }) {
  const { fields, analysis, config } = terrain; const id = { identity: { worldSeed: urbanSeed } }; const t = traitLevels(field);
  const blocks = generateBlocks(fields, analysis, network, cityMatch, config, id);
  const parcels = generateParcels(blocks, fields, network, cityMatch, config, { ...id, targetAt: t.parcelAt, maxDepthBound: t.maxDepth });
  const buildings = generateBuildings(parcels, fields, cityMatch, config, { ...id, ...(centre ? { centre } : {}), ruleAt: t.buildingAt });
  return { cityMatch, network, rawNetwork: network, blocks, parcels, buildings, traits: t };
}

// ---------- PLAY-01E: block subdivision by Venice lanes (connection candidates; hard constraints first) ----------
// Lane spacing follows Venice lots: two rows of maximum lot depth back to back (2 x maxDepth = 40 m). Below laneFrom no
// lane; from laneFrom to 1 the spacing tightens from 2.5x to 1x (100 m to 40 m), so subdivision grows with influence, block by block.
const LANE_SPACING_M = 2 * PARCEL_RULES.byDNA.veniceWaterNetwork.maxDepth; const LANE_WIDTH_M = strategyParams('veniceWaterNetwork').widths.lane;
function addLanes(b, sampler, fields, analysis, config, field, origin, records) {
  const interim = b.finalize(sampler, { transitionWidth: config.transitionWidth, meta: {} });
  const blocks = generateBlocks(fields, analysis, interim, matchCity(analysis, { override: field.primary }), config, { identity: { worldSeed: 1 } }).blocks;
  for (const bl of blocks) {
    const poly = bl.polygon; if (poly.length < 4) continue;
    let best = null; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; const L = Math.hypot(q.x - p.x, q.z - p.z); if (L > 0 && (!best || L > best.L)) best = { L, u: { x: (q.x - p.x) / L, z: (q.z - p.z) / L } }; }
    const u = best.u, v = { x: -u.z, z: u.x }; const pu = poly.map(p => p.x * u.x + p.z * u.z), pv = poly.map(p => p.x * v.x + p.z * v.z);
    const a0 = Math.min(...pu), a1 = Math.max(...pu), b0 = Math.min(...pv), b1 = Math.max(...pv); const rect = bl.area / ((a1 - a0) * (b1 - b0));
    const c = { x: poly.reduce((t, p) => t + p.x, 0) / poly.length, z: poly.reduce((t, p) => t + p.z, 0) / poly.length }; const w = field.w(c.x, c.z);
    if (w < RULES.laneFrom || rect < RULES.blockRect) continue;
    const t = (w - RULES.laneFrom) / (1 - RULES.laneFrom); const spacing = LANE_SPACING_M * (2.5 - 1.5 * t); const n = Math.floor((a1 - a0) / spacing) - 1;
    if (n < 1) { records.push({ rule: 'no-lane-block-short', w: +w.toFixed(3), at: c, lengthM: Math.round(a1 - a0), spacingM: Math.round(spacing) }); continue; }
    for (let k = 1; k <= n; k++) {
      const along = a0 + (a1 - a0) * k / (n + 1); const mid = (b0 + b1) / 2;
      const P = s2 => ({ x: u.x * along + v.x * s2, z: u.z * along + v.z * s2 });
      const fail = reason => records.push({ rule: 'refuse-lane', reason, w: +w.toFixed(3), at: P(mid) });
      const ray = [P(b0 - 30), P(b1 + 30)]; let lo = null, hi = null;
      for (const [id, e] of b.edges) { if (e.kind === 'canal' || e.kind === 'tunnel') continue; for (let i = 1; i < e.points.length; i++) { const h = segHit(ray[0], ray[1], e.points[i - 1], e.points[i]); if (!h) continue; const s2 = h.x * v.x + h.z * v.z; if (s2 < mid && (!lo || s2 > lo.s2)) lo = { s2, id, si: i - 1, point: h }; if (s2 > mid && (!hi || s2 < hi.s2)) hi = { s2, id, si: i - 1, point: h }; } }
      if (!lo || !hi || lo.id === hi.id) { fail('no distinct bounding street on both sides'); continue; }
      const lane = [lo.point, hi.point]; const len = Math.hypot(hi.point.x - lo.point.x, hi.point.z - lo.point.z);
      if (len < RULES.laneMinM || len > (b1 - b0) + 60) { fail('length outside the block'); continue; }
      if (!dry(fields, lane)) { fail('crosses water'); continue; }
      let steep = false; for (let j = 1; j <= 6; j++) { const A = { x: lane[0].x + (lane[1].x - lane[0].x) * (j - 1) / 6, z: lane[0].z + (lane[1].z - lane[0].z) * (j - 1) / 6 }, B = { x: lane[0].x + (lane[1].x - lane[0].x) * j / 6, z: lane[0].z + (lane[1].z - lane[0].z) * j / 6 }; if (Math.abs(sampler.height(B.x, B.z) - sampler.height(A.x, A.z)) / (len / 6) > RULES.laneGrade) steep = true; }
      if (steep) { fail('grade above 12 %'); continue; }
      const loTag = origin.get(lo.id) ?? 'base', hiTag = origin.get(hi.id) ?? 'base';
      const before = new Set(b.edges.keys()); const n1 = b.splitEdgeAt(lo.id, lo.si, lo.point);
      for (const id of b.edges.keys()) if (!before.has(id)) origin.set(id, loTag);
      const before2 = new Set(b.edges.keys()); const n2 = b.splitEdgeAt(hi.id, hi.si, hi.point);
      for (const id of b.edges.keys()) if (!before2.has(id)) origin.set(id, hiTag);
      const A = b.nodes.get(n1), B = b.nodes.get(n2);
      const id = b.edge([{ x: A.x, z: A.z }, { x: B.x, z: B.z }], { kind: 'road', roadClass: 'lane', width: LANE_WIDTH_M, source: `[01E lane venice w=${w.toFixed(2)}]` });
      if (id) { origin.set(id, 'lane'); records.push({ rule: 'lane-subdivision', w: +w.toFixed(3), at: P(mid), lengthM: Math.round(len), spacingM: Math.round(spacing), block: bl.id, bounds: [loTag, hiTag] }); }
    }
  }
}
function segHit(p, q, a, c) { const r = { x: q.x - p.x, z: q.z - p.z }, s = { x: c.x - a.x, z: c.z - a.z }; const den = r.x * s.z - r.z * s.x; if (Math.abs(den) < 1e-9) return null; const t = ((a.x - p.x) * s.z - (a.z - p.z) * s.x) / den, u = ((a.x - p.x) * r.z - (a.z - p.z) * r.x) / den; return t > 0 && t < 1 && u >= 0 && u <= 1 ? { x: p.x + r.x * t, z: p.z + r.z * t } : null; }
