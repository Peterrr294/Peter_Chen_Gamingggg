// FUSION-01 shared network and fabric fusion (pure). Replaces the PLAY-01E primary/secondary negotiation for FUSION-01
// worlds only (play-01e is not edited). There is NO primary DNA: both DNA networks are generated on the SAME terrain with
// the SAME boundary inputs, every street of either network is a candidate, and each one is kept or refused by the LOCAL
// share of its own DNA at its position. The same legal operations as PLAY-01E then make one graph:
//   duplicate parallel streets  -> the one whose DNA is locally weaker leaves
//   crossings of different DNA  -> a junction at a legal angle, else the locally weaker street leaves
//   dangling ends               -> stitched to a street of the other DNA along a short, dry connector, else left
//   pieces with no boundary access (no route to the world) -> dropped
//   rectangular blocks          -> subdivided by Venice lanes as the local Venice share grows (PLAY-01E rule)
// Parcels and buildings take per-position traits from the same local shares (the existing urbanDNA blend).
// Nothing here reads which city requested the growth.
import { GraphBuilder } from '../seed-terrain/NetworkGraph.js';
import { createSampler, findCrossings } from '../seed-terrain/NetworkGenerator.js';
import { matchCity } from '../seed-terrain/CityMatcher.js';
import { generateBlocks } from '../seed-terrain/BlockGenerator.js';
import { generateParcels } from '../seed-terrain/ParcelGenerator.js';
import { generateBuildings } from '../seed-terrain/BuildingGenerator.js';
import { NETWORK_COMMON, strategyParams } from '../seed-terrain/networkStrategies.js';
import { PARCEL_RULES } from '../seed-terrain/parcelRules.js';
import { effectiveTraits } from '../city-of-cities/urbanDNA.js';
import { shore } from '../play-01a/geometry.js';
import { influenceAt } from '../city-02d/influence.js';

export const FUSION_VERSION = 'FUSION-01/shared-fusion/v1';
export const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const PROTO = { [M]: 'manhattan', [V]: 'venice' };
// Public rules (each a local DNA share or a distance). A street of DNA d is a candidate where share_d >= keep[d][class].
export const FUSION_RULES = Object.freeze({
  keep: Object.freeze({ [M]: Object.freeze({ primary: 0.15, secondary: 0.4, other: 0.5 }), [V]: Object.freeze({ canal: 0.34, other: 0.5 }) }), // Manhattan primaries persist far into the transition
  portBonus: 0.1, // a street that ends on the region boundary (continuity with a neighbour) needs 0.1 less share
  waterReachM: 110, waterLogit: 1.6, // terrain context: water within 110 m strengthens the canal DNA (PLAY-01E rule)
  minCrossDeg: 35, stitchM: 30, duplicateM: 8, duplicateDeg: 20,
  laneFrom: 0.35, laneGrade: 0.12, laneMinM: 18, blockRect: 0.85, levels: 16,
});
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mid = pts => { let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); seg.push(l); L += l; } let h = L / 2; for (let i = 1; i < pts.length; i++) { if (h <= seg[i - 1]) { const t = seg[i - 1] ? h / seg[i - 1] : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t }; } h -= seg[i - 1]; } return pts[0]; };
const axis = pts => { const d = Math.atan2(pts.at(-1).z - pts[0].z, pts.at(-1).x - pts[0].x) * 180 / Math.PI; return ((d % 180) + 180) % 180; };
const angleDiff = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };

function waterDistance(fields) {
  const g = fields.grid; const res = 8; const n = Math.round(g.size / res); const d = new Float32Array(n * n); const INF = 1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = g.originX - g.size / 2 + (i + .5) * res; const z = g.originZ - g.size / 2 + (j + .5) * res; d[j * n + i] = shore(fields, { x, z }) < 0 ? 0 : INF; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i) d[k] = Math.min(d[k], d[k - 1] + res); if (j) d[k] = Math.min(d[k], d[k - n] + res); }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; if (i < n - 1) d[k] = Math.min(d[k], d[k + 1] + res); if (j < n - 1) d[k] = Math.min(d[k], d[k + n] + res); }
  return (x, z) => { const i = clamp(Math.floor((x - (g.originX - g.size / 2)) / res), 0, n - 1); const j = clamp(Math.floor((z - (g.originZ - g.size / 2)) / res), 0, n - 1); return d[j * n + i]; };
}
// The local composition at any point: geometric Venice share of the two ABSOLUTE influences (all founded origins), shifted
// by real water nearby. `relativeAt` replaces the geometric share in controlled benchmarks (same terrain, same inputs).
export function fusionField({ sources, params, fields, relativeAt = null }) {
  const water = waterDistance(fields);
  const sample = (x, z) => {
    let rel, aM = 0, aV = 0;
    if (relativeAt) rel = clamp(relativeAt(x, z));
    else { const r = influenceAt(sources, x, z, params); aM = r.absolute[M] ?? 0; aV = r.absolute[V] ?? 0; if (aM + aV > 0) rel = aV / (aM + aV); else { const near = [...sources].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z) || a.dna.localeCompare(b.dna))[0]; rel = near?.dna === V ? 1 : 0; } }
    const wet = 1 - clamp(water(x, z) / FUSION_RULES.waterReachM);
    const v = rel <= 1e-6 ? 0 : rel >= 1 - 1e-6 ? 1 : 1 / (1 + Math.exp(-(Math.log(rel / (1 - rel)) + FUSION_RULES.waterLogit * wet)));
    return { v, geometric: rel, wet, absolute: { [M]: aM, [V]: aV } };
  };
  return { version: FUSION_VERSION, sample, v: (x, z) => sample(x, z).v, share: (d, x, z) => (d === V ? sample(x, z).v : 1 - sample(x, z).v) };
}
export function fieldComposition(field, grid) {
  const vs = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) vs.push(field.v(grid.originX - grid.size / 2 + (i + .5) * grid.size / 9, grid.originZ - grid.size / 2 + (j + .5) * grid.size / 9));
  return { veniceMin: +Math.min(...vs).toFixed(3), veniceMax: +Math.max(...vs).toFixed(3), veniceMean: +(vs.reduce((a, b) => a + b, 0) / vs.length).toFixed(3) };
}

// nets: { [M]: network, [V]: network } generated on the same terrain with the same boundary inputs. structural: the DNA
// whose network metadata (strategy, grid record) the fused graph carries for the block generator (spatially resolved).
export function fuseNetwork({ nets, fields, analysis, config, field, structural }) {
  const t0 = performance.now(); const grid = fields.grid; const sampler = createSampler(fields); const R = FUSION_RULES;
  const b = new GraphBuilder(grid); b.heightAt = sampler.height; const records = []; const tag = new Map();
  const dnaOf = e => (/\[F01 venice/.test(e.source ?? '') ? V : /\[F01 lane/.test(e.source ?? '') ? 'lane' : M);
  const add = (pts, props, d) => { const id = b.edge(pts, props); if (id) tag.set(id, d); return id; };
  const retag = () => { for (const [id, e] of b.edges) if (!tag.has(id)) tag.set(id, dnaOf(e)); };
  const shareAt = (d, p) => field.share(d, p.x, p.z);
  // 1. candidates from both networks, by local share of their own DNA
  for (const d of [M, V]) for (const e of nets[d].edges) {
    if (e.kind === 'bridgeCandidate') continue;
    const m = mid(e.points); const sh = shareAt(d, m); const port = nets[d].nodes[e.from]?.onBoundary || nets[d].nodes[e.to]?.onBoundary;
    const thr = (e.kind === 'canal' ? R.keep[d].canal ?? 1.01 : R.keep[d][e.roadClass] ?? R.keep[d].other) - (port ? R.portBonus : 0);
    if (sh < thr) { records.push({ rule: 'refuse-low-share', dna: d, kind: e.kind, roadClass: e.roadClass, share: +sh.toFixed(3), at: m }); continue; }
    const id = add(e.points, { kind: e.kind, roadClass: e.roadClass, width: e.width, source: `${e.source ?? ''} [F01 ${PROTO[d]} share=${sh.toFixed(2)}]`, ...(e.rule ? { rule: e.rule } : {}), ...(e.tunnel ? { tunnel: e.tunnel } : {}) }, d);
    if (id) records.push({ rule: `keep-${PROTO[d]}`, kind: e.kind, roadClass: e.roadClass, share: +sh.toFixed(3), at: m });
  }
  const roads = () => [...b.edges].filter(([, e]) => e.kind !== 'canal' && e.kind !== 'tunnel');
  // 2. duplicates: near-parallel streets of the two DNAs at the same place; the locally weaker one leaves
  for (const [vid, ve] of roads().filter(([id]) => tag.get(id) === V)) {
    if (!b.edges.has(vid)) continue; const m = mid(ve.points); const a = axis(ve.points);
    for (const [mid2, me] of roads().filter(([id]) => tag.get(id) === M)) {
      if (!b.edges.has(mid2)) continue; const mm = mid(me.points);
      if (Math.hypot(mm.x - m.x, mm.z - m.z) > R.duplicateM + Math.max(ve.length, me.length) / 2 || angleDiff(axis(me.points), a) >= R.duplicateDeg || nearPolyline(me.points, m) >= R.duplicateM) continue;
      const loser = shareAt(V, m) > shareAt(M, m) ? mid2 : vid; const e = b.edges.get(loser); b.removeEdge(loser); tag.delete(loser);
      records.push({ rule: 'refuse-duplicate', dna: loser === vid ? V : M, at: m }); if (loser === vid) break;
    }
  }
  // 3. crossings between streets of different DNA: junction at a legal angle, otherwise the locally weaker street leaves
  for (let round = 0; round < 800; round++) {
    const pairs = findCrossings(roads().map(([, e]) => e)); const mixed = pairs.filter(([p, q]) => tag.get(p) !== tag.get(q)); if (!mixed.length) break;
    const [p, q] = mixed[0]; const ep = b.edges.get(p); const eq = b.edges.get(q); const hit = intersection(ep.points, eq.points);
    if (!hit || hit.angle < R.minCrossDeg) { const at = hit?.point ?? mid(ep.points); const sp = tag.get(p) === 'lane' ? 1.01 : shareAt(tag.get(p), at), sq = tag.get(q) === 'lane' ? 1.01 : shareAt(tag.get(q), at); const loser = sp < sq || (sp === sq && tag.get(p) === V) ? p : q; const e = b.edges.get(loser); b.removeEdge(loser); tag.delete(loser); records.push({ rule: 'refuse-shallow-crossing', dna: dnaOf(e), angle: hit ? +hit.angle.toFixed(1) : null, at }); continue; }
    b.splitEdgeAt(p, hit.si, hit.point); if (b.edges.has(q)) b.splitEdgeAt(q, hit.sj, hit.point); retag();
    records.push({ rule: 'fused-junction', angle: +hit.angle.toFixed(1), at: hit.point, venice: +field.v(hit.point.x, hit.point.z).toFixed(3) });
  }
  // 4. stitch dangling ends to a street of the other DNA along a short, dry, non-crossing connector
  const degree = id => b.nodes.get(id)?.edges.size ?? 0;
  for (const [id, e] of [...b.edges]) {
    if (!b.edges.has(id) || e.kind === 'canal' || e.kind === 'tunnel') continue;
    for (const end of [e.from, e.to]) {
      const n = b.nodes.get(end); if (!n || degree(end) !== 1 || b.boundarySide(n.x, n.z)) continue;
      const mine = tag.get(id); let best = null;
      for (const [oid, o] of b.edges) { if (oid === id || o.kind === 'canal' || o.kind === 'tunnel' || tag.get(oid) === mine) continue; const c = closest(o.points, n); if (c && c.d < R.stitchM && c.d > 1 && (!best || c.d < best.d)) best = { ...c, oid }; }
      if (!best) continue; const seg = [{ x: n.x, z: n.z }, best.point];
      if (!dry(fields, seg) || findCrossings(roads().map(([, x]) => x).concat([{ id: '__s', points: seg }])).some(pr => pr.includes('__s'))) { records.push({ rule: 'refuse-stitch', at: { x: n.x, z: n.z } }); continue; }
      const node = b.splitEdgeAt(best.oid, best.si, best.point); retag(); const nn = b.nodes.get(node);
      const sid = add([{ x: n.x, z: n.z }, { x: nn.x, z: nn.z }], { kind: 'road', roadClass: 'local', width: e.width, source: `[F01 stitch ${PROTO[mine] ?? 'lane'}]` }, mine);
      if (sid) records.push({ rule: 'stitch-connector', lengthM: +best.d.toFixed(1), at: { x: n.x, z: n.z } });
    }
  }
  // 5. access: a street piece that never reaches the region boundary has no route to the world: dropped (no fake links)
  for (const comp of b.components(k => k !== 'canal')) {
    let open = false; for (const id of comp.edges) { const e = b.edges.get(id); for (const nid of [e.from, e.to]) { const n = b.nodes.get(nid); if (n && b.boundarySide(n.x, n.z)) open = true; } }
    if (!open) { for (const id of comp.edges) { b.removeEdge(id); tag.delete(id); } records.push({ rule: 'refuse-no-access', edges: comp.edges.size, lengthM: Math.round(comp.length) }); }
  }
  addLanes(b, sampler, fields, analysis, config, field, tag, records);
  b.pruneShortComponents(NETWORK_COMMON.minComponentLength);
  const { nodes: _n, edges: _e, edgePorts: _p, components: _c, removed: _r, stats: _s, signature: _g, units: _u, ...meta } = nets[structural];
  const counts = {}; for (const r of records) counts[r.rule] = (counts[r.rule] ?? 0) + 1;
  const network = b.finalize(sampler, { transitionWidth: config.transitionWidth, meta: { ...meta, fusion: { version: FUSION_VERSION, rules: FUSION_RULES, counts, inputSignatures: { [M]: nets[M].signature, [V]: nets[V].signature }, structural } } });
  const byDNA = { [M]: 0, [V]: 0, lane: 0, stitch: 0 }; for (const e of network.edges) if (e.kind !== 'canal') { const s = e.source ?? ''; const k = /F01 lane/.test(s) ? 'lane' : /F01 stitch/.test(s) ? 'stitch' : /F01 venice/.test(s) ? V : M; byDNA[k] += e.length; }
  return { network, records, counts, lengthByOrigin: Object.fromEntries(Object.entries(byDNA).map(([k, v]) => [k, Math.round(v)])), ms: performance.now() - t0 };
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
function dry(fields, seg) { for (let k = 0; k <= 8; k++) { const x = seg[0].x + (seg[1].x - seg[0].x) * k / 8; const z = seg[0].z + (seg[1].z - seg[0].z) * k / 8; if (shore(fields, { x, z }) < 0) return false; } return true; }
function segHit(p, q, a, c) { const r = { x: q.x - p.x, z: q.z - p.z }, s = { x: c.x - a.x, z: c.z - a.z }; const den = r.x * s.z - r.z * s.x; if (Math.abs(den) < 1e-9) return null; const t = ((a.x - p.x) * s.z - (a.z - p.z) * s.x) / den, u = ((a.x - p.x) * r.z - (a.z - p.z) * r.x) / den; return t > 0 && t < 1 && u >= 0 && u <= 1 ? { x: p.x + r.x * t, z: p.z + r.z * t } : null; }

// PLAY-01E lane rule on the fused graph: rectangular blocks are subdivided by Venice lanes (calli) as the local Venice
// share grows (spacing 100 m at 0.35 down to 40 m at 1); hard constraints first (bounding streets, dry, grade <= 12 %).
const LANE_SPACING_M = 2 * PARCEL_RULES.byDNA[V].maxDepth; const LANE_WIDTH_M = strategyParams(V).widths.lane;
function addLanes(b, sampler, fields, analysis, config, field, tag, records) {
  const R = FUSION_RULES; const interim = b.finalize(sampler, { transitionWidth: config.transitionWidth, meta: {} });
  const blocks = generateBlocks(fields, analysis, interim, matchCity(analysis, { override: M }), config, { identity: { worldSeed: 1 } }).blocks;
  for (const bl of blocks) {
    const poly = bl.polygon; if (poly.length < 4) continue;
    let best = null; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; const L = Math.hypot(q.x - p.x, q.z - p.z); if (L > 0 && (!best || L > best.L)) best = { L, u: { x: (q.x - p.x) / L, z: (q.z - p.z) / L } }; }
    const u = best.u, v = { x: -u.z, z: u.x }; const pu = poly.map(p => p.x * u.x + p.z * u.z), pv = poly.map(p => p.x * v.x + p.z * v.z);
    const a0 = Math.min(...pu), a1 = Math.max(...pu), b0 = Math.min(...pv), b1 = Math.max(...pv); const rect = bl.area / ((a1 - a0) * (b1 - b0));
    const c = { x: poly.reduce((t, p) => t + p.x, 0) / poly.length, z: poly.reduce((t, p) => t + p.z, 0) / poly.length }; const w = field.v(c.x, c.z);
    if (w < R.laneFrom || rect < R.blockRect) continue;
    const t = (w - R.laneFrom) / (1 - R.laneFrom); const spacing = LANE_SPACING_M * (2.5 - 1.5 * t); const n = Math.floor((a1 - a0) / spacing) - 1; if (n < 1) continue;
    for (let k = 1; k <= n; k++) {
      const along = a0 + (a1 - a0) * k / (n + 1); const m2 = (b0 + b1) / 2; const P = s2 => ({ x: u.x * along + v.x * s2, z: u.z * along + v.z * s2 });
      const ray = [P(b0 - 30), P(b1 + 30)]; let lo = null, hi = null;
      for (const [id, e] of b.edges) { if (e.kind === 'canal' || e.kind === 'tunnel') continue; for (let i = 1; i < e.points.length; i++) { const h = segHit(ray[0], ray[1], e.points[i - 1], e.points[i]); if (!h) continue; const s2 = h.x * v.x + h.z * v.z; if (s2 < m2 && (!lo || s2 > lo.s2)) lo = { s2, id, si: i - 1, point: h }; if (s2 > m2 && (!hi || s2 < hi.s2)) hi = { s2, id, si: i - 1, point: h }; } }
      if (!lo || !hi || lo.id === hi.id) { records.push({ rule: 'refuse-lane', reason: 'no distinct bounding street', at: P(m2) }); continue; }
      const lane = [lo.point, hi.point]; const len = Math.hypot(hi.point.x - lo.point.x, hi.point.z - lo.point.z);
      if (len < R.laneMinM || len > (b1 - b0) + 60 || !dry(fields, lane)) { records.push({ rule: 'refuse-lane', reason: 'length or water', at: P(m2) }); continue; }
      let steep = false; for (let j = 1; j <= 6; j++) { const A = { x: lane[0].x + (lane[1].x - lane[0].x) * (j - 1) / 6, z: lane[0].z + (lane[1].z - lane[0].z) * (j - 1) / 6 }, B = { x: lane[0].x + (lane[1].x - lane[0].x) * j / 6, z: lane[0].z + (lane[1].z - lane[0].z) * j / 6 }; if (Math.abs(sampler.height(B.x, B.z) - sampler.height(A.x, A.z)) / (len / 6) > R.laneGrade) steep = true; }
      if (steep) { records.push({ rule: 'refuse-lane', reason: 'grade above 12 %', at: P(m2) }); continue; }
      const n1 = b.splitEdgeAt(lo.id, lo.si, lo.point); const hiId = b.edges.has(hi.id) ? hi.id : null; if (!hiId) continue; const n2 = b.splitEdgeAt(hiId, hi.si, hi.point);
      for (const [id, e] of b.edges) if (!tag.has(id)) tag.set(id, /\[F01 venice/.test(e.source ?? '') ? V : M);
      const A = b.nodes.get(n1), B = b.nodes.get(n2);
      const id = b.edge([{ x: A.x, z: A.z }, { x: B.x, z: B.z }], { kind: 'road', roadClass: 'lane', width: LANE_WIDTH_M, source: `[F01 lane venice=${w.toFixed(2)}]` });
      if (id) { tag.set(id, 'lane'); records.push({ rule: 'lane-subdivision', venice: +w.toFixed(3), at: P(m2), lengthM: Math.round(len), spacingM: Math.round(spacing) }); }
    }
  }
}

// Fabric: blocks from the fused graph; parcel and building traits per position from the local shares.
export function fusedTraits(field, structural) {
  const L = FUSION_RULES.levels; const levels = [];
  for (let i = 0; i <= L; i++) { const t = i / L; levels.push(effectiveTraits({ engineDNA: structural, weights: { manhattan: 1 - t, venice: t } })); }
  const at = (x, z) => levels[Math.round(clamp(field.v(x, z)) * L)];
  return { parcelAt: (x, z) => at(x, z).parcel, buildingAt: (x, z) => at(x, z).building, maxDepth: Math.max(...levels.map(l => l.parcel.maxDepth)) };
}
export function fusedUrban({ terrain, network, structural, urbanSeed, centre, field }) {
  const { fields, analysis, config } = terrain; const id = { identity: { worldSeed: urbanSeed } }; const t = fusedTraits(field, structural); const cityMatch = matchCity(analysis, { override: structural });
  const blocks = generateBlocks(fields, analysis, network, cityMatch, config, id);
  const parcels = generateParcels(blocks, fields, network, cityMatch, config, { ...id, targetAt: t.parcelAt, maxDepthBound: t.maxDepth });
  const buildings = generateBuildings(parcels, fields, cityMatch, config, { ...id, ...(centre ? { centre } : {}), ruleAt: t.buildingAt });
  return { cityMatch, network, rawNetwork: network, blocks, parcels, buildings, traits: t };
}
