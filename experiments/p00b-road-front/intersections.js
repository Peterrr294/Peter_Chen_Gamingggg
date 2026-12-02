// A City of Cities — P00b-02b road intersections, junctions and edge splitting (pure data; opt-in in roadGrowth.js).
//
// RoadIntersectionEvaluator  findIntersections(): what a straight candidate start → end meets in the committed graph:
//   A endpoint → node        (handled by the existing node join of roadGrowth.js)
//   B endpoint → edge interior   end within edgeSnap of a road, not at its nodes  → T junction at the projection
//   C interior crossing      proper XY crossing                                    → T (stop there) or X (go through)
//   D overlap / duplicate    nearly parallel and on top of a road                  → refused
//   E grade-separated        XY crossing whose heights differ by > junctionHeightTolM → refused (needs a bridge)
//   F invalid                too short, near-tangent, too near a node or junction, degenerate split → refused
// RoadGraphEdgeSplitter  planSplit(): edge A → B becomes A → J (same id) and J → B (new id); the stored 3D profile is
//   cut at J and nothing is re-sampled, so no height of the existing road changes.
// Commit is one transaction: plan → validate → apply → validate the graph → keep, or restore the snapshot.
export const INTERSECTION_RULES = Object.freeze({
  edgeSnapFactor: 0.3, // a candidate end within 0.3 × segment length of a road interior joins it (T)
  minArmFactor: 0.25, // both parts of a split road and every new piece ≥ 0.25 × segment length
  minJunctionSpacingFactor: 0.25, // a new junction ≥ 0.25 × segment length from any existing junction or node
  junctionHeightTolM: 0.05, // the candidate's ground and the existing road's height at J must agree within 5 cm
  overlapDeg: 5, overlapDistM: 1, // nearly parallel and within 1 m: overlap
  minCrossingDeg: 40, // the same limit as roadGrowth RULES.minJunctionAngleDeg
});
const DEG = Math.PI / 180;
const r3 = v => Math.round(v * 1000) / 1000;
const cumulative = pts => { const s = [0]; for (let i = 1; i < pts.length; i += 1) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return s; };
const axialAngle = (d1, d2) => { const a = Math.abs(Math.atan2(d1.x * d2.z - d1.z * d2.x, d1.x * d2.x + d1.z * d2.z)) / DEG; return Math.min(a, 180 - a); };

// Height of a stored road (its profile, unchanged) at XY distance s from its first point.
export function heightOnEdge(edge, s) {
  const S = cumulative(edge.points); let i = 1; while (i < S.length - 1 && S[i] < s) i += 1;
  const a = edge.points[i - 1]; const b = edge.points[i]; const t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1);
  return a.y + (b.y - a.y) * Math.max(0, Math.min(1, t));
}

// Everything the segment start → end meets (edges listed by the caller from the storage index).
export function findIntersections(nodes, edges, start, end, { exclude = new Set(), edgeSnapM = Infinity } = {}) {
  const d = { x: end.x - start.x, z: end.z - start.z }; const len = Math.hypot(d.x, d.z) || 1e-9;
  const out = { crossings: [], overlaps: [], endOnEdge: null };
  for (const e of edges) {
    if (exclude.has(e.from) || exclude.has(e.to)) continue;
    const a = nodes[e.from]; const b = nodes[e.to]; const r = { x: b.x - a.x, z: b.z - a.z }; const el = Math.hypot(r.x, r.z) || 1e-9;
    const angle = axialAngle(d, r); const den = d.x * r.z - d.z * r.x;
    // Overlap: nearly parallel and lying on the road.
    const distTo = p => Math.abs((p.x - a.x) * r.z - (p.z - a.z) * r.x) / el;
    if (angle < INTERSECTION_RULES.overlapDeg && Math.min(distTo(start), distTo(end)) < INTERSECTION_RULES.overlapDistM) {
      const proj = p => ((p.x - a.x) * r.x + (p.z - a.z) * r.z) / el; const lo = Math.max(0, Math.min(proj(start), proj(end))); const hi = Math.min(el, Math.max(proj(start), proj(end)));
      if (hi - lo > INTERSECTION_RULES.overlapDistM) { out.overlaps.push({ edgeId: e.id, overlapM: r3(hi - lo) }); continue; }
    }
    if (Math.abs(den) > 1e-12) {
      const t = ((a.x - start.x) * r.z - (a.z - start.z) * r.x) / den; const u = ((a.x - start.x) * d.z - (a.z - start.z) * d.x) / den;
      if (t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9) { out.crossings.push({ edgeId: e.id, t, u, point: { x: start.x + t * d.x, z: start.z + t * d.z }, alongM: t * len, sOnEdgeM: u * el, angleDeg: angle }); continue; }
    }
    // End on the road interior (no crossing): the projection of the end onto the road.
    const u = ((end.x - a.x) * r.x + (end.z - a.z) * r.z) / (el * el);
    if (u > 0 && u < 1) { const p = { x: a.x + u * r.x, z: a.z + u * r.z }; const dist = Math.hypot(end.x - p.x, end.z - p.z); if (dist < edgeSnapM && (!out.endOnEdge || dist < out.endOnEdge.distM)) out.endOnEdge = { edgeId: e.id, u, point: p, distM: dist, sOnEdgeM: u * el, angleDeg: angle }; }
  }
  out.crossings.sort((p, q) => p.t - q.t || p.edgeId - q.edgeId);
  return out;
}

// Split plan of edge e at XY distance s along it (pure; nothing is changed).
export function planSplit(edge, s) {
  const S = cumulative(edge.points); const total = S.at(-1);
  let i = 1; while (i < S.length - 1 && S[i] <= s) i += 1;
  const a = edge.points[i - 1]; const b = edge.points[i]; const t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1);
  const J = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t };
  const first = [...edge.points.slice(0, i), J]; const second = [J, ...edge.points.slice(i)];
  return { junction: J, firstPoints: first, secondPoints: second, lengthBefore: total, firstLength: s, secondLength: total - s };
}

// Snapshot and restore of the parts of a city a transaction can touch.
export function snapshot(city) { return { nodes: city.nodes.length, edges: city.edges.length, nodeEdges: city.nodes.map(n => [...n.edges]), edgeState: city.edges.map(e => ({ to: e.to, length: e.length, points: e.points, maxGrade: e.maxGrade, versions: e.versions ? [...e.versions] : undefined })), storage: new Map([...city.storage.cells].map(([k, v]) => [k, [...v]])), edgeStorage: city.edges.map(e => e.storage) }; }
export function restore(city, snap) {
  city.nodes.length = snap.nodes; city.edges.length = snap.edges;
  city.nodes.forEach((n, i) => { n.edges = [...snap.nodeEdges[i]]; });
  city.edges.forEach((e, i) => { Object.assign(e, snap.edgeState[i]); e.storage = snap.edgeStorage[i]; });
  city.storage.cells = snap.storage;
}

// Graph checks after a transaction: no zero-length or duplicate edge, no self loop, degree ≤ 4, every node connected.
export function graphProblems(city) {
  const problems = []; const pairs = new Set();
  for (const e of city.edges) {
    if (!(e.length > 1e-6)) problems.push(`zero-length edge e${e.id}`);
    if (e.from === e.to) problems.push(`self loop e${e.id}`);
    const k = [e.from, e.to].sort((p, q) => p - q).join('-'); if (pairs.has(k)) problems.push(`duplicate edge ${k}`); pairs.add(k);
  }
  for (const n of city.nodes) { if (n.edges.length > 4) problems.push(`node ${n.id} has ${n.edges.length} roads`); for (const id of n.edges) { const e = city.edges[id]; if (!e || (e.from !== n.id && e.to !== n.id)) problems.push(`node ${n.id} lists edge ${id} that does not touch it`); } }
  const seen = new Set([city.rootNodeId]); const st = [city.rootNodeId];
  while (st.length) { const x = st.pop(); for (const id of city.nodes[x].edges) { const e = city.edges[id]; const y = e.from === x ? e.to : e.from; if (!seen.has(y)) { seen.add(y); st.push(y); } } }
  if (seen.size !== city.nodes.length) problems.push(`${city.nodes.length - seen.size} node(s) not reachable from the root`);
  return problems;
}

// ---------- RoadNetworkCycleAnalyzer ----------
export function cycleAnalysis(graph, rootNodeId) {
  const used = new Set(graph.edges.flatMap(e => [e.from, e.to])); const adj = new Map([...used].map(n => [n, []]));
  for (const e of graph.edges) { adj.get(e.from).push([e.to, e]); adj.get(e.to).push([e.from, e]); }
  const seen = new Set(); let components = 0;
  for (const n of [...used].sort((a, b) => a - b)) { if (seen.has(n)) continue; components += 1; const st = [n]; seen.add(n); while (st.length) { const x = st.pop(); for (const [y] of adj.get(x)) if (!seen.has(y)) { seen.add(y); st.push(y); } } }
  const deg = [...used].map(n => adj.get(n).length); const degree = deg.reduce((o, d) => ({ ...o, [d >= 4 ? '4+' : String(d)]: (o[d >= 4 ? '4+' : String(d)] ?? 0) + 1 }), {});
  const lengthM = graph.edges.reduce((s, e) => s + e.length, 0);
  const reach = rootNodeId !== null && used.has(rootNodeId) ? shortestPaths(graph, rootNodeId) : new Map();
  const reached = graph.edges.filter(e => reach.has(e.from) && reach.has(e.to)).reduce((s, e) => s + e.length, 0);
  return { nodes: used.size, edges: graph.edges.length, components, cycleRank: graph.edges.length - used.size + components, deadEnds: deg.filter(d => d === 1).length, junctions: deg.filter(d => d >= 3).length, degree, lengthM: r3(lengthM), junctionsPerKm: r3(lengthM ? deg.filter(d => d >= 3).length / (lengthM / 1000) : 0), rootReachableRatio: lengthM ? r3(reached / lengthM) : null };
}
// Dijkstra over road lengths: node → { dist, prevNode, prevEdge }.
export function shortestPaths(graph, source, skipEdgeIds = new Set()) {
  const adj = new Map(); for (const e of graph.edges) { if (skipEdgeIds.has(e.id)) continue; for (const [u, v] of [[e.from, e.to], [e.to, e.from]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push([v, e]); } }
  const best = new Map([[source, { dist: 0, prevNode: null, prevEdge: null }]]); const open = [[0, source]]; const done = new Set();
  while (open.length) { open.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const [d, n] = open.shift(); if (done.has(n)) continue; done.add(n); for (const [m, e] of adj.get(n) ?? []) { const nd = d + e.length; if (nd < (best.get(m)?.dist ?? Infinity) - 1e-9) { best.set(m, { dist: nd, prevNode: n, prevEdge: e.id }); open.push([nd, m]); } } }
  return best;
}
export function pathTo(paths, target) { const nodes = []; const edges = []; let n = target; if (!paths.has(n)) return null; while (n !== null) { nodes.unshift(n); const p = paths.get(n); if (p.prevEdge !== null) edges.unshift(p.prevEdge); n = p.prevNode; } return { nodes, edges, lengthM: r3(paths.get(target).dist) }; }
// The cycle a newly committed edge closes: the shortest other path between its two ends, plus the edge.
export function cycleClosedBy(graph, edgeId) {
  const e = graph.edges.find(x => x.id === edgeId); if (!e) return null;
  const p = pathTo(shortestPaths(graph, e.from, new Set([edgeId])), e.to); if (!p) return null;
  return { nodes: p.nodes, edges: [...p.edges, edgeId], lengthM: r3(p.lengthM + e.length) };
}
