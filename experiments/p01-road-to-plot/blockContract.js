// A City of Cities — P01-00 PROPOSED INTERFACE (geometry verification only; not a city generator).
//
// extractUrbanBlocks(roadGraph, environment, options): RoadGraph → BlockCandidate[], with no chunk in the decision.
// Three things are kept apart:
//   graph cycle      a closed loop in the graph topology (counted as cycle rank E − V + C)
//   planar face      a bounded face of the centreline drawing (half-edge traversal; needs a crossing-free embedding)
//   buildable block  what is left of a face after road widths, water and the minimum area (legacy raster machinery)
// Reused unchanged from the legacy chain (experiments/seed-terrain/BlockGenerator.js): buildField (availability
// field: distance to road centrelines − ½ width, and height above water), label (4-connected regions), contours
// (marching squares, each boundary point tagged with its source: road id, WATER, or OUTSIDE), edgePoint, ringArea,
// dedupeRing, simplifyRing, ringsIntersect, BLOCK_RULES. The adapter replaces the chunk by a window around one face,
// sampled from the continuous environment. A region that reaches the window edge (OUTSIDE) is not enclosed by roads
// and is refused — the window edge is never used as a boundary.
import { BLOCK_RULES } from '../seed-terrain/blockRules.js';
import { OUTSIDE, WATER, buildField, contours, dedupeRing, edgePoint, label, ringArea, ringsIntersect, simplifyRing } from '../seed-terrain/BlockGenerator.js';

// Proposed assumptions (P00b roads carry no width yet): width by road order; minimum block area from the legacy rule.
export const BLOCK_CONTRACT = Object.freeze({
  widthByOrder: [12, 8], // m: order 0 (first road and its continuations), order ≥ 1 (branches); A
  minBuildableAreaM2: BLOCK_RULES.minBlockArea, // 100 m² (legacy rule)
  windowMarginM: 40, // window around a face: face bbox + this margin (> half the widest road)
  gradeSeparationM: 5, // XY crossings with a larger height difference would be grade-separated, never a junction
  fieldSpacingM: 4, // spacing of the local terrain grid fed to buildField
});

const DEG = Math.PI / 180;
const r3 = v => Math.round(v * 1000) / 1000;

// Graph integrity for a planar reading: duplicate edges, self loops, crossings without a shared node (with the height
// difference at the crossing, so a future grade-separated crossing is never mistaken for a junction).
export function graphIntegrity(graph) {
  const { nodes, edges } = graph; const pairs = new Set(); let duplicates = 0; let selfLoops = 0; const crossings = [];
  for (const e of edges) { if (e.from === e.to) selfLoops += 1; const k = [e.from, e.to].sort((a, b) => a - b).join('-'); if (pairs.has(k)) duplicates += 1; pairs.add(k); }
  const o = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  for (let i = 0; i < edges.length; i += 1) for (let j = i + 1; j < edges.length; j += 1) {
    const A = edges[i]; const B = edges[j]; if ([A.from, A.to].some(n => n === B.from || n === B.to)) continue;
    const [a, b, c, d] = [nodes[A.from], nodes[A.to], nodes[B.from], nodes[B.to]];
    if (o(a, b, c) * o(a, b, d) < -1e-9 && o(c, d, a) * o(c, d, b) < -1e-9) {
      const t = o(c, d, a) / (o(c, d, a) - o(c, d, b)); const u = o(a, b, c) / (o(a, b, c) - o(a, b, d));
      const za = (a.y ?? 0) + t * ((b.y ?? 0) - (a.y ?? 0)); const zb = (c.y ?? 0) + u * ((d.y ?? 0) - (c.y ?? 0));
      crossings.push({ edges: [A.id, B.id], heightDifferenceM: r3(Math.abs(za - zb)), kind: Math.abs(za - zb) > BLOCK_CONTRACT.gradeSeparationM ? 'gradeSeparated' : 'atGradeWithoutJunction' });
    }
  }
  const used = new Set(edges.flatMap(e => [e.from, e.to])); const adj = new Map([...used].map(n => [n, []]));
  for (const e of edges) { adj.get(e.from).push(e.to); adj.get(e.to).push(e.from); }
  const seen = new Set(); let components = 0; for (const n of used) { if (seen.has(n)) continue; components += 1; const st = [n]; seen.add(n); while (st.length) { const x = st.pop(); for (const y of adj.get(x)) if (!seen.has(y)) { seen.add(y); st.push(y); } } }
  const deg = new Map(); for (const e of edges) for (const n of [e.from, e.to]) deg.set(n, (deg.get(n) ?? 0) + 1);
  return { nodes: used.size, edges: edges.length, components, cycleRank: edges.length - used.size + components, duplicates, selfLoops, crossings, danglingNodes: [...deg].filter(([, d]) => d === 1).length, planar: !crossings.length && !duplicates && !selfLoops };
}

// Bounded planar faces by half-edge traversal (face on the left; at each node take the next outgoing half-edge clockwise
// from the reverse). Dangling roads inside a face appear twice in its walk ("spikes") and are removed from the polygon.
export function planarFaces(graph) {
  const { nodes, edges } = graph; const out = new Map();
  for (const e of edges) for (const [u, v] of [[e.from, e.to], [e.to, e.from]]) { if (!out.has(u)) out.set(u, []); out.get(u).push({ u, v, edgeId: e.id, angle: Math.atan2(nodes[v].z - nodes[u].z, nodes[v].x - nodes[u].x) }); }
  for (const list of out.values()) list.sort((a, b) => a.angle - b.angle || a.v - b.v);
  const key = h => `${h.u}>${h.v}>${h.edgeId}`; const visited = new Set(); const faces = [];
  const nextOf = h => { const list = out.get(h.v); const i = list.findIndex(x => x.v === h.u && x.edgeId === h.edgeId); return list[(i - 1 + list.length) % list.length]; };
  for (const start of [...out.values()].flat().sort((a, b) => a.u - b.u || a.v - b.v || a.edgeId - b.edgeId)) {
    if (visited.has(key(start))) continue;
    const walk = []; let h = start; let guard = 0;
    while (!visited.has(key(h)) && guard++ < 10000) { visited.add(key(h)); walk.push(h); h = nextOf(h); }
    const ring = walk.map(x => nodes[x.u]); const signed = ringArea(ring.map(p => ({ x: p.x, z: p.z })));
    const twice = new Set(walk.filter(x => walk.some(y => y.edgeId === x.edgeId && y !== x)).map(x => x.edgeId));
    // Polygon without spikes: keep half-edges whose edge is walked once.
    const core = walk.filter(x => !twice.has(x.edgeId)); const polygon = core.map(x => ({ x: nodes[x.u].x, z: nodes[x.u].z }));
    faces.push({ walk: walk.map(x => ({ from: x.u, to: x.v, edgeId: x.edgeId })), signedArea: r3(signed), bounded: signed > 1e-6, boundaryEdgeIds: [...new Set(core.map(x => x.edgeId))].sort((a, b) => a - b), spikeEdgeIds: [...twice].sort((a, b) => a - b), polygon, polygonArea: r3(Math.abs(ringArea(polygon))) });
  }
  const bounded = faces.filter(f => f.bounded).map((f, i) => ({ faceId: `face:${f.boundaryEdgeIds.join('-')}`, ...f, index: i }));
  return { faces, bounded, outer: faces.filter(f => !f.bounded).length };
}

const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };

// Local terrain window in the shape buildField expects (legacy `fields`), sampled from the continuous environment.
function windowFields(env, cx, cz, size) {
  const spacing = BLOCK_CONTRACT.fieldSpacingM; const segments = Math.ceil(size / spacing); const columns = segments + 1; const s = segments * spacing;
  const height = new Float32Array(columns * columns); const waterSurface = new Float32Array(columns * columns);
  for (let r = 0; r < columns; r += 1) for (let c = 0; c < columns; c += 1) { const p = env.point(cx - s / 2 + c * spacing, cz - s / 2 + r * spacing); height[r * columns + c] = p.elevation; waterSurface[r * columns + c] = p.water ? p.elevation + 1 : NaN; }
  return { grid: { size: s, segments, columns, rows: columns, spacing, originX: cx, originZ: cz }, height, waterSurface };
}

// RoadGraph → BlockCandidate[] (proposed contract). roadGraph: { nodes[{id,x,z,y}], edges[{id,from,to,order,points?,
// step?}], cityId, rootNodeId? }. environment: { point(x,z) → { elevation, water } }.
export function extractUrbanBlocks(roadGraph, environment, options = {}) {
  const rules = { ...BLOCK_RULES, cuttingKinds: ['road'] };
  const integrity = graphIntegrity(roadGraph);
  const result = { cityId: roadGraph.cityId ?? null, integrity, graphCycles: integrity.cycleRank, planarFaces: 0, blocks: [], rejected: [] };
  if (!integrity.planar) { result.rejected.push({ reason: `no planar reading: ${integrity.crossings.length} crossing(s) (${integrity.crossings.map(c => c.kind).join(', ')}), ${integrity.duplicates} duplicate(s), ${integrity.selfLoops} self loop(s)` }); return result; }
  const { bounded } = planarFaces(roadGraph); result.planarFaces = bounded.length;
  const widthOf = e => options.widthOf?.(e) ?? BLOCK_CONTRACT.widthByOrder[Math.min(1, e.order ?? 0)];
  const legacyGraph = { edges: roadGraph.edges.map(e => ({ id: e.id, kind: 'road', width: widthOf(e), points: e.points ?? [roadGraph.nodes[e.from], roadGraph.nodes[e.to]] })) };
  for (const face of bounded) {
    const xs = face.polygon.map(p => p.x); const zs = face.polygon.map(p => p.z);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 2 * BLOCK_CONTRACT.windowMarginM;
    const fields = windowFields(environment, cx, cz, size);
    const field = buildField(fields, legacyGraph, rules); const { labels } = label(field); const { rings } = contours(field);
    const byComponent = new Map();
    for (const ring of rings) { const comp = labels[ring.ref]; if (!byComponent.has(comp)) byComponent.set(comp, []); byComponent.get(comp).push({ points: ring.ids.map(id => edgePoint(field, id)), sources: ring.ids.map(id => sourceOf(field, id)) }); }
    let kept = 0;
    for (const [comp, list] of [...byComponent].sort((a, b) => a[0] - b[0])) {
      const outer = list.map(r => ({ ...r, area: ringArea(r.points) })).sort((a, b) => b.area - a.area)[0];
      const probe = refPoint(field, labels, comp); if (!probe || !inside(face.polygon, probe.x, probe.z)) continue; // a region of this face
      const touchesOutside = list.some(r => r.sources.includes(OUTSIDE));
      // P01-01a: the other rings of the region are holes (water or roads enclosed by the block); area is net of them.
      const holeRings = list.filter(r => r !== outer && r.points.length >= 3 && Math.sign(ringArea(r.points)) === -Math.sign(outer.area)); // legacy rule: holes run the other way
      const polygon = simplifyRing(dedupeRing(outer.points), 0.25); const holes = holeRings.map(h => simplifyRing(dedupeRing(h.points), 0.25)).filter(h => h.length >= 3);
      const area = Math.abs(ringArea(polygon)) - holes.reduce((t, h) => t + Math.abs(ringArea(h)), 0);
      const frontage = new Map(); let waterLength = 0;
      for (const ring of [outer, ...holeRings]) ring.points.forEach((p, i) => { const q = ring.points[(i + 1) % ring.points.length]; const d = Math.hypot(q.x - p.x, q.z - p.z); const src = ring.sources[i]; if (src === WATER) waterLength += d; else if (src >= 0) frontage.set(src, (frontage.get(src) ?? 0) + d); });
      const valid = polygon.length >= 3 && !ringsIntersect([polygon, ...holes]);
      const base = { faceId: face.faceId, cityId: result.cityId, area: r3(area), polygon: polygon.map(p => ({ x: r3(p.x), z: r3(p.z) })), sourceRoadIds: [...frontage.keys()].sort((a, b) => a - b), frontageEdges: [...frontage].sort((a, b) => a[0] - b[0]).map(([roadId, length]) => ({ roadId, lengthM: r3(length) })), waterBoundaryM: r3(waterLength), sourceGrowthEvents: [...new Set([...frontage.keys()].map(id => roadGraph.edges.find(e => e.id === id)?.step).filter(v => v !== undefined))].sort((a, b) => a - b), facePolygonArea: face.polygonArea, faceBoundaryRoadIds: face.boundaryEdgeIds, danglingRoadIdsInside: face.spikeEdgeIds, boundary: outer.points.map((p, i) => ({ x: r3(p.x), z: r3(p.z), source: outer.sources[i] === OUTSIDE ? 'outside' : outer.sources[i] === WATER ? 'water' : outer.sources[i] })), holes: holes.map(h => h.map(p => ({ x: r3(p.x), z: r3(p.z) }))), holeBoundaries: holeRings.map(h => h.points.map((p, i) => ({ x: r3(p.x), z: r3(p.z), source: h.sources[i] === OUTSIDE ? 'outside' : h.sources[i] === WATER ? 'water' : h.sources[i] }))) };
      const reason = touchesOutside ? 'not enclosed: the region reaches the analysis window edge' : !valid ? 'invalid polygon (self-intersection or < 3 points)' : area < BLOCK_CONTRACT.minBuildableAreaM2 ? `buildable area ${r3(area)} m² < ${BLOCK_CONTRACT.minBuildableAreaM2} m²` : !frontage.size ? 'no street frontage' : null;
      if (reason) result.rejected.push({ ...base, validationStatus: 'rejected', reason });
      else { kept += 1; result.blocks.push({ blockId: `${face.faceId}#${kept}`, ...base, buildableArea: r3(area), validationStatus: 'valid', rejectionReason: null }); }
    }
    if (!kept && !result.rejected.some(r => r.faceId === face.faceId)) result.rejected.push({ faceId: face.faceId, facePolygonArea: face.polygonArea, validationStatus: 'rejected', reason: 'no buildable land left inside the face after road widths and water' });
  }
  return result;
}
// Source of a contour edge (road id, WATER, OUTSIDE) — same rule as the legacy edgeSource (module-private there).
function sourceOf(field, id) {
  const { value, source, m } = field; const vertical = id >= m * m; const local = vertical ? id - m * m : id; const i = Math.floor(local / m); const j = local % m;
  const a = i * m + j; const b = vertical ? (i + 1) * m + j : i * m + j + 1; const outside = value[a] > 0 ? b : a;
  const oi = Math.floor(outside / m); const oj = outside % m;
  if (oi === 0 || oj === 0 || oi === m - 1 || oj === m - 1) return OUTSIDE;
  return source[outside];
}
function refPoint(field, labels, comp) { const { m, h, x0, z0, value } = field; let best = null; for (let k = 0; k < labels.length; k += 1) { if (labels[k] !== comp) continue; if (!best || value[k] > value[best]) best = k; } if (best === null) return null; const i = Math.floor(best / m) - 1; const j = (best % m) - 1; return { x: x0 + j * h, z: z0 + i * h }; }
