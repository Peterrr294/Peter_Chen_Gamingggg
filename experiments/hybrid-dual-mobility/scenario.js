// HYBRID-05 Scenario Comparison (pure: the page and the Node verifier run the same code on the FINAL generated city).
//
//   scenarioSnapshot  the existing Save State object (same format, Load State reads it) plus a `scenario` block: label,
//                     selected proposal, the full effective generator input, generator version, geometry signatures and
//                     the final metrics. Nothing in it is a preview estimate.
//   finalMetrics      measures of one completed city, with an explicit spatial boundary for every value
//                     (study = the 512 m research area, cell = the whole 1024 m generated cell).
//   landRoute         the actual shortest land route between two fixed world-space access locations, on the generated
//                     RoadGraph topology (edge from / to node ids, bridges and approach roads included).
//   geometryDiff      what really differs between two cities: bridges by stable id, road / bridge geometry by coverage
//                     (robust to an edge being split by a new junction), parcels and buildings by polygon geometry.

export const SCENARIO_RULES = Object.freeze({
  // Two fixed access locations, shared by every compared scenario (world metres, seed 6202, cell (2, 1)).
  // Chosen once from the canal geometry only (not from any result): 30 m north and 30 m south of the K1 centreline,
  // halfway between the mouth and K1, i.e. "across the canal" for the Manhattan side and the Venice quays.
  access: Object.freeze([Object.freeze({ id: 'O', label: 'Origin (north of K1)', x: 2030, z: 1184 }), Object.freeze({ id: 'D', label: 'Destination (south of K1)', x: 2030, z: 1244 })]),
  snapMaxM: 40, // an access location farther than this from every land road is reported as unreachable
  sameAccessTolM: 1, // the snapped access points of two scenarios count as the same physical place within this distance
  diffStepM: 2, // sample step of the geometry coverage comparison
  diffTolM: 0.75, // a sample is unchanged when a reference edge of the same class passes within this distance
  attributionM: 40, // HYBRID-05.1: a changed lot within this distance of changed geometry has a spatial cause
  maxScenarios: 4,
});

const len = pts => { let s = 0; for (let i = 1; i < pts.length; i += 1) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return s; };
const inside = (p, w) => p.x >= w.minX && p.x <= w.maxX && p.z >= w.minZ && p.z <= w.maxZ;
const isLand = e => e.kind === 'road' || e.kind === 'bridgeCandidate';
const r1 = v => Math.round(v * 10) / 10;

// Length of a polyline clipped to a window by sub-segment midpoints (2 m pieces): the same boundary for every scenario.
function clippedLength(pts, w, step = 2) {
  let s = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]; const b = pts[i]; const L = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k += 1) { const t = (k + 0.5) / n; if (inside({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, w)) s += L / n; }
  }
  return s;
}

// FNV-1a over a string (render geometry hash; independent of the generator signatures).
export function hashString(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
export const geometryHash = render => hashString(JSON.stringify([render.edges.map(e => [e.kind, e.from, e.to, e.points]), render.parcels.map(p => p.polygon), render.buildings.map(b => [b.polygon, b.height])]));

// ---------- RoadGraph of the final city ----------
// Land graph = road + bridge edges, connected by the generator's node ids. `check` diagnoses whether the topology is
// reliable for routing: every edge has node ids, and all edge ends that share a node id are at the same place.
export function roadGraph(render) {
  const edges = render.edges.filter(isLand); const adj = new Map(); const at = new Map(); let spread = 0; let missing = 0;
  edges.forEach((e, i) => {
    if (e.from === undefined || e.to === undefined) { missing += 1; return; }
    for (const [n, p] of [[e.from, e.points[0]], [e.to, e.points.at(-1)]]) {
      if (!adj.has(n)) adj.set(n, []);
      const q = at.get(n); if (q) spread = Math.max(spread, Math.hypot(q.x - p.x, q.z - p.z)); else at.set(n, p);
    }
    const w = len(e.points); adj.get(e.from).push({ to: e.to, w, i }); adj.get(e.to).push({ to: e.from, w, i });
  });
  // components (union-find on node ids)
  const par = new Map(); const f = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const n of adj.keys()) par.set(n, n);
  for (const e of edges) if (e.from !== undefined) par.set(f(e.from), f(e.to));
  const components = new Set([...adj.keys()].map(f)).size;
  return { edges, adj, at, root: f, components, check: { edges: edges.length, nodes: adj.size, edgesWithoutNodeIds: missing, maxNodeSpreadM: +spread.toFixed(3), reliable: missing === 0 && spread < 0.05 } };
}

// Nearest point on a land ROAD (not a bridge deck: a person joins the network from a street) to a world location.
export function snapAccess(G, p, maxM = SCENARIO_RULES.snapMaxM) {
  let best = null;
  G.edges.forEach((e, i) => {
    if (e.kind !== 'road' || e.from === undefined) return; let along = 0;
    for (let k = 1; k < e.points.length; k += 1) {
      const a = e.points[k - 1]; const b = e.points[k]; const dx = b.x - a.x; const dz = b.z - a.z; const L = Math.hypot(dx, dz);
      const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (L * L))) : 0; const q = { x: a.x + dx * t, z: a.z + dz * t }; const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (!best || d < best.offsetM) best = { edge: i, seg: k, point: q, offsetM: d, alongM: along + L * t };
      along += L;
    }
  });
  if (!best) return { found: false, reason: 'no land road in the city' };
  const e = G.edges[best.edge]; const total = len(e.points);
  return { found: best.offsetM <= maxM, reason: best.offsetM <= maxM ? null : `nearest land road is ${r1(best.offsetM)} m away (> ${maxM} m)`, edge: best.edge, seg: best.seg, point: { x: r1(best.point.x), z: r1(best.point.z) }, exact: best.point, offsetM: r1(best.offsetM), alongM: best.alongM, edgeLengthM: total, component: G.root(e.from), roadClass: e.roadClass, origin: e.origin };
}

// Polyline of edge i from `along` metres to its start (toStart) or to its end.
function partial(e, along, toStart) {
  const pts = e.points; const out = []; let acc = 0;
  for (let k = 1; k < pts.length; k += 1) {
    const a = pts[k - 1]; const b = pts[k]; const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (acc + L >= along) { const t = L ? (along - acc) / L : 0; const q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; return toStart ? [q, ...pts.slice(0, k).reverse()] : [q, ...pts.slice(k)]; }
    acc += L; out.push(a);
  }
  return toStart ? [...pts].reverse() : [pts.at(-1)];
}

// Minimal binary heap for Dijkstra.
class Heap { constructor() { this.a = []; } push(d, n) { const a = this.a; a.push([d, n]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; } get size() { return this.a.length; } }

// Actual shortest land route between two access locations on the final RoadGraph.
export function landRoute(render, access = SCENARIO_RULES.access, rules = SCENARIO_RULES) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const G = roadGraph(render); const [o, d] = access; const so = snapAccess(G, o, rules.snapMaxM); const sd = snapAccess(G, d, rules.snapMaxM);
  const base = { access: access.map(a => ({ id: a.id, x: a.x, z: a.z })), straightM: r1(Math.hypot(d.x - o.x, d.z - o.z)), graph: G.check, snapped: { origin: so.found ? { point: so.point, offsetM: so.offsetM, roadClass: so.roadClass, origin: so.origin } : null, destination: sd.found ? { point: sd.point, offsetM: sd.offsetM, roadClass: sd.roadClass, origin: sd.origin } : null } };
  if (!G.check.reliable) return { ...base, reachable: false, reason: `RoadGraph not reliable for routing: ${G.check.edgesWithoutNodeIds} edge(s) without node ids, node spread ${G.check.maxNodeSpreadM} m` };
  if (!so.found || !sd.found) return { ...base, reachable: false, reason: [!so.found && `origin: ${so.reason}`, !sd.found && `destination: ${sd.reason}`].filter(Boolean).join('; ') };
  if (so.component !== sd.component) return { ...base, reachable: false, reason: 'the two access locations are on different land components (no land route exists)' };
  const eo = G.edges[so.edge]; const ed = G.edges[sd.edge];
  const dist = new Map(); const prev = new Map(); const h = new Heap();
  const seed = (n, w, via) => { if (w < (dist.get(n) ?? Infinity)) { dist.set(n, w); prev.set(n, via); h.push(w, n); } };
  seed(eo.from, so.alongM, { start: true, toStart: true }); seed(eo.to, so.edgeLengthM - so.alongM, { start: true, toStart: false });
  while (h.size) { const [du, u] = h.pop(); if (du > (dist.get(u) ?? Infinity)) continue; for (const { to, w, i } of G.adj.get(u)) seed(to, du + w, { from: u, edge: i }); }
  // arrive on the destination edge from either end (or directly along the shared edge)
  const viaFrom = (dist.get(ed.from) ?? Infinity) + sd.alongM; const viaTo = (dist.get(ed.to) ?? Infinity) + (sd.edgeLengthM - sd.alongM);
  const direct = so.edge === sd.edge ? Math.abs(so.alongM - sd.alongM) : Infinity; const networkM = Math.min(viaFrom, viaTo, direct);
  if (!Number.isFinite(networkM)) return { ...base, reachable: false, reason: 'no path found on the land RoadGraph' };
  // reconstruct the edges used and the route polyline (origin snap → destination snap)
  const used = []; let points;
  if (direct === networkM) { const a = Math.min(so.alongM, sd.alongM); const b = Math.max(so.alongM, sd.alongM); const seg = partial(eo, a, false); const keep = []; let acc = 0; keep.push(seg[0]); for (let k = 1; k < seg.length; k += 1) { const L = Math.hypot(seg[k].x - seg[k - 1].x, seg[k].z - seg[k - 1].z); if (a + acc + L >= b) { const t = L ? (b - a - acc) / L : 0; keep.push({ x: seg[k - 1].x + (seg[k].x - seg[k - 1].x) * t, z: seg[k - 1].z + (seg[k].z - seg[k - 1].z) * t }); break; } acc += L; keep.push(seg[k]); } points = so.alongM <= sd.alongM ? keep : keep.reverse(); used.push({ i: so.edge, m: b - a }); }
  else {
    const endNode = viaFrom <= viaTo ? ed.from : ed.to; const tail = partial(ed, sd.alongM, viaFrom <= viaTo).reverse();
    used.push({ i: sd.edge, m: viaFrom <= viaTo ? sd.alongM : sd.edgeLengthM - sd.alongM });
    const chain = []; let n = endNode; let guard = 0;
    while (guard < 100000) { guard += 1; const p = prev.get(n); if (p.start) { const head = partial(eo, so.alongM, p.toStart); chain.unshift(head); used.unshift({ i: so.edge, m: p.toStart ? so.alongM : so.edgeLengthM - so.alongM }); break; } const e = G.edges[p.edge]; const fwd = e.from === p.from; chain.unshift(fwd ? e.points : [...e.points].reverse()); used.unshift({ i: p.edge, m: len(e.points) }); n = p.from; }
    points = []; for (const piece of [...chain, tail]) for (const q of piece) { const last = points.at(-1); if (!last || Math.hypot(last.x - q.x, last.z - q.z) > 1e-6) points.push(q); }
  }
  const sumBy = f => used.filter(u => f(G.edges[u.i])).reduce((s, u) => s + u.m, 0);
  const bridges = [...new Set(used.map(u => G.edges[u.i]).filter(e => e.kind === 'bridgeCandidate').map(e => e.tag?.bridge ?? `${e.origin} bridge`))];
  const snapStraight = Math.hypot(sd.exact.x - so.exact.x, sd.exact.z - so.exact.z);
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    ...base, reachable: true, networkM: r1(networkM), completeM: r1(networkM + so.offsetM + sd.offsetM), accessOffsetM: { origin: so.offsetM, destination: sd.offsetM },
    // HYBRID-05.1 audit: two ratios with explicit, consistent numerator / denominator pairs
    //   detourRatio   = network distance (snap → snap)            ÷ straight line between the SNAPPED points (snap → snap)
    //   completeRatio = complete route (O → snap → … → snap → D)  ÷ straight line between the ORIGINAL O and D
    snappedStraightM: r1(snapStraight), detourRatio: +(networkM / Math.max(1e-6, snapStraight)).toFixed(2), completeRatio: +((networkM + so.offsetM + sd.offsetM) / Math.max(1e-6, Math.hypot(d.x - o.x, d.z - o.z))).toFixed(2),
    edges: used.length, bridgeDeckM: r1(sumBy(e => e.kind === 'bridgeCandidate')), roadM: r1(sumBy(e => e.kind === 'road')), bridgesUsed: bridges,
    byOrigin: Object.fromEntries(['main', 'grid', 'venice', 'crossing'].map(k => [k, r1(sumBy(e => e.origin === k))])),
    points: points.map(q => ({ x: +q.x.toFixed(2), z: +q.z.toFixed(2) })), polylineM: r1(len(points)), ms: +(t1 - t0).toFixed(1),
  };
}

// Do two routes start and end at the same physical places? (same fixed locations and the same snapped road points)
export function sameAccess(ra, rb, tol = SCENARIO_RULES.sameAccessTolM) {
  const d = (p, q) => (p && q ? Math.hypot(p.point.x - q.point.x, p.point.z - q.point.z) : Infinity);
  const locs = JSON.stringify(ra.access) === JSON.stringify(rb.access); const dO = d(ra.snapped.origin, rb.snapped.origin); const dD = d(ra.snapped.destination, rb.snapped.destination);
  return { sameLocations: locs, originShiftM: Number.isFinite(dO) ? r1(dO) : null, destinationShiftM: Number.isFinite(dD) ? r1(dD) : null, same: locs && dO <= tol && dD <= tol };
}

// Water conflicts of a final city against the AUTHORITATIVE water field phi_total (phi < 0 = water, canal included):
// land-road samples every 1 m in water, buildings with a footprint vertex or centroid in water (whole cell).
export function exactConflicts(render, phi) {
  let road = 0; let bld = 0;
  for (const e of render.edges) {
    if (e.kind !== 'road') continue;
    for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let s = i === 1 ? 0 : 1; s <= st; s += 1) if (phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) road += 1; }
  }
  for (const b of render.buildings) { const p = b.polygon; const c = { x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length }; if (phi(c.x, c.z) < 0 || p.some(q => phi(q.x, q.z) < 0)) bld += 1; }
  return { field: 'phi_total (authoritative water incl. the designer canal), whole cell', roadSamplesInWater: road, buildingsInWater: bld };
}

// ---------- Final metrics of one completed city ----------
export function finalMetrics(result, win, route = null) {
  const R = result.render; const v = result.validity; const m = result.metrics; const g = v.geometry; const cellParcels = R.parcels.length;
  const roads = R.edges.filter(e => e.kind === 'road'); const decks = R.edges.filter(e => e.kind === 'bridgeCandidate');
  const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
  const G = roadGraph(R); const sum = o => Object.values(o ?? {}).reduce((s, x) => s + x, 0);
  return {
    boundary: { study: '512 m research area', cell: '1024 m generated cell' },
    waterAreaM2: { study: g.waterAreaM2 }, // planning grid, 4 m samples, includes the designer canal
    landRoadM: { study: Math.round(roads.reduce((s, e) => s + clippedLength(e.points, win), 0)), cell: Math.round(roads.reduce((s, e) => s + len(e.points), 0)) },
    landComponents: { cell: G.components, generator: v.landNetwork.components },
    bridges: { cell: decks.length, study: decks.filter(e => inside(e.points[Math.floor(e.points.length / 2)], win) || inside(e.points[0], win) || inside(e.points.at(-1), win)).length },
    blocks: { cell: m.blocks },
    parcels: { study: m.parcels, cell: cellParcels },
    buildings: { study: m.buildings, cell: R.buildings.length },
    buildingsStudyByCentroid: R.buildings.filter(b => inside(cen(b.polygon), win)).length,
    route: route ? (route.reachable ? { networkM: route.networkM, completeM: route.completeM, straightM: route.straightM, snappedStraightM: route.snappedStraightM, detourRatio: route.detourRatio, completeRatio: route.completeRatio, bridgesUsed: route.bridgesUsed } : { unreachable: route.reason }) : null,
    // authoritative field (when the worker / Node attached it) + the generator's planning-grid checks (4 m raster)
    conflicts: { exact: result.exactConflicts ?? null, planningGrid: { roadSamplesInWater: sum(g.roadSamplesOnWater), roadsCrossingCanals: g.roadCanalCrossings, buildingsInWater: v.buildingsInWater, buildingsTouchingBankCells: v.buildingsTouchingBankWater } },
  };
}

// ---------- Geometry difference between two completed cities (ref → cur) ----------
function segIndex(edges, cell = 8) {
  const grid = new Map();
  for (const e of edges) for (let k = 1; k < e.points.length; k += 1) {
    const a = e.points[k - 1]; const b = e.points[k];
    for (let gx = Math.floor(Math.min(a.x, b.x) / cell); gx <= Math.floor(Math.max(a.x, b.x) / cell); gx += 1) for (let gz = Math.floor(Math.min(a.z, b.z) / cell); gz <= Math.floor(Math.max(a.z, b.z) / cell); gz += 1) { const key = `${gx},${gz}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push([a, b]); }
  }
  return (p, tol) => {
    const gx = Math.floor(p.x / cell); const gz = Math.floor(p.z / cell);
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) for (const [a, b] of grid.get(`${gx + dx},${gz + dz}`) ?? []) { const ex = b.x - a.x; const ez = b.z - a.z; const L2 = ex * ex + ez * ez; const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / L2)) : 0; if (Math.hypot(a.x + ex * t - p.x, a.z + ez * t - p.z) <= tol) return true; }
    return false;
  };
}
// Pieces of `edges` not covered by `other` (same class), as polylines with their length inside each boundary.
function uncovered(edges, other, win, rules) {
  const near = segIndex(other); const pieces = []; let study = 0; let cell = 0;
  for (const e of edges) {
    let run = null;
    for (let k = 1; k < e.points.length; k += 1) {
      const a = e.points[k - 1]; const b = e.points[k]; const L = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.max(1, Math.ceil(L / rules.diffStepM));
      for (let s = 0; s < n; s += 1) {
        const p = { x: a.x + ((b.x - a.x) * s) / n, z: a.z + ((b.z - a.z) * s) / n }; const q = { x: a.x + ((b.x - a.x) * (s + 1)) / n, z: a.z + ((b.z - a.z) * (s + 1)) / n }; const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
        if (!near(mid, rules.diffTolM)) { if (!run) { run = { kind: e.kind, origin: e.origin, tag: e.tag ?? null, points: [p] }; pieces.push(run); } run.points.push(q); cell += L / n; if (inside(mid, win)) study += L / n; } else run = null;
      }
    }
  }
  return { pieces: pieces.map(p => ({ ...p, lengthM: r1(len(p.points)) })), studyM: Math.round(study), cellM: Math.round(cell) };
}
const inPoly = (p, poly) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > p.z) !== (poly[j].z > p.z) && p.x < ((poly[j].x - poly[i].x) * (p.z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) ins = !ins; return ins; };
const polyKey = poly => { const pts = poly.map(p => `${Math.round(p.x * 10)}:${Math.round(p.z * 10)}`); let k = 0; for (let i = 1; i < pts.length; i += 1) if (pts[i] < pts[k]) k = i; return [...pts.slice(k), ...pts.slice(0, k)].join('|'); };
function polygonDiff(ref, cur, win) {
  const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
  const rk = new Map(ref.map(p => [polyKey(p.polygon), p])); const ck = new Map(cur.map(p => [polyKey(p.polygon), p]));
  let added = [...ck].filter(([k]) => !rk.has(k)).map(([, p]) => p); let removed = [...rk].filter(([k]) => !ck.has(k)).map(([, p]) => p);
  // HYBRID-05.1: a key mismatch can be a 0.1 m rounding boundary; polygons whose vertices all match within 5 cm are the
  // same lot, only perturbed (not a change)
  const near = (p, q) => p.length === q.length && p.every(a => q.some(b => Math.hypot(a.x - b.x, a.z - b.z) <= 0.05)) && q.every(a => p.some(b => Math.hypot(a.x - b.x, a.z - b.z) <= 0.05));
  const perturbed = []; const usedA = new Set();
  for (const r of removed) { const cr = cen(r.polygon); const m = added.find(a => !usedA.has(a) && Math.hypot(cen(a.polygon).x - cr.x, cen(a.polygon).z - cr.z) <= 0.1 && near(r.polygon, a.polygon)); if (m) { usedA.add(m); perturbed.push(r); } }
  const pr = new Set(perturbed); removed = removed.filter(r => !pr.has(r)); added = added.filter(a => !usedA.has(a));
  const n = (list, w) => list.filter(p => inside(cen(p.polygon), w)).length;
  return { added: added.map(p => p.polygon), removed: removed.map(p => p.polygon), unchanged: cur.length - added.length, perturbedWithin5cm: perturbed.length, count: { added: { cell: added.length, study: n(added, win) }, removed: { cell: removed.length, study: n(removed, win) }, perturbedWithin5cm: perturbed.length } };
}
// Bridges by stable id (registry: V<x>_<z>, M1, C1, C2), plus decks without an id compared by geometry.
function bridgeDiff(refBridges, curBridges) {
  const on = list => new Map(list.filter(b => b.enabled && b.deck).map(b => [b.id, b]));
  const R = on(refBridges ?? []); const C = on(curBridges ?? []); const moved = [];
  for (const [id, b] of C) if (R.has(id)) { const a = R.get(id).deck; const d = Math.max(Math.hypot(a.a.x - b.deck.a.x, a.a.z - b.deck.a.z), Math.hypot(a.b.x - b.deck.b.x, a.b.z - b.deck.b.z)); if (d > 0.5) moved.push({ id, shiftM: r1(d) }); }
  return { added: [...C.keys()].filter(id => !R.has(id)).map(id => ({ id, deck: C.get(id).deck, source: C.get(id).source })), removed: [...R.keys()].filter(id => !C.has(id)).map(id => ({ id, deck: R.get(id).deck, source: R.get(id).source })), moved };
}
// HYBRID-12: { attribution: false } skips only the HYBRID-05.1 change attribution (the HYBRID-09 consequence panel classifies on its own);
// the default is unchanged.
export function geometryDiff(ref, cur, win, rules = SCENARIO_RULES, { attribution = true } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cls = k => e => (k === 'bridge' ? e.kind === 'bridgeCandidate' : e.kind === k);
  const out = { bridgesById: bridgeDiff(ref.bridges, cur.bridges) };
  for (const k of ['road', 'bridge', 'canal']) { const a = cur.render.edges.filter(cls(k)); const b = ref.render.edges.filter(cls(k)); out[k] = { added: uncovered(a, b, win, rules), removed: uncovered(b, a, win, rules) }; }
  out.parcels = polygonDiff(ref.render.parcels, cur.render.parcels, win); out.buildings = polygonDiff(ref.render.buildings, cur.render.buildings, win);
  // HYBRID-06: same footprint, different height (a real 3D change, e.g. a denser density stroke raises floors)
  { const rh = new Map(ref.render.buildings.map(b => [polyKey(b.polygon), b.height])); const hc = cur.render.buildings.filter(b => rh.has(polyKey(b.polygon)) && Math.abs(rh.get(polyKey(b.polygon)) - b.height) > 0.01); const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length }); out.buildings.heightChanged = hc.map(b => ({ polygon: b.polygon, from: rh.get(polyKey(b.polygon)), to: b.height })); out.buildings.count.heightChanged = { cell: hc.length, study: hc.filter(b => inside(cen(b.polygon), win)).length }; }
  // Blocks and change attribution (HYBRID-05.1).
  // Block ids are either persistent anchors (HYBRID-05.1 'stable' / 'anchor': the same block keeps its id when its outline
  // moves) or the generator's exact-shape hash (HYBRID-05 'shape': any outline change gives a new id). Blocks are therefore
  // matched by id first (same id, outline changed → 'perturbed' ≤ 0.1 m or 'reshaped, same id'), then removed / added
  // blocks of nearly the same area and centre are paired ('re-identified' ≤ 0.1 m or 'reshaped'), the rest are
  // 'new or split outline'. A changed parcel / building is EXPLAINED when it lies in a new or split block or within
  // attributionM of changed geometry (roads, bridge decks, block outlines changed by more than 5 mm); otherwise it is an
  // UNEXPLAINED re-layout (identity or seed change without a spatial cause). Same polygon with a different parcel id is
  // counted separately as identity-only.
  if (ref.render.blocks && cur.render.blocks) {
    const ri = new Map(ref.render.blocks.map(b => [b.id, b])); const ci = new Map(cur.render.blocks.map(b => [b.id, b]));
    const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
    const area = p => { let s = 0; for (let i = 0; i < p.length; i += 1) { const a = p[i]; const b = p[(i + 1) % p.length]; s += a.x * b.z - b.x * a.z; } return Math.abs(s / 2); };
    const shift = (p, q) => Math.max(...p.map(a => Math.min(...q.map(b => Math.hypot(a.x - b.x, a.z - b.z)))), ...q.map(a => Math.min(...p.map(b => Math.hypot(a.x - b.x, a.z - b.z)))));
    const desc = (b, kind, s = null) => ({ id: b.id, areaM2: Math.round(area(b.polygon)), centre: (({ x, z }) => ({ x: Math.round(x), z: Math.round(z) }))(cen(b.polygon)), inStudy: inside(cen(b.polygon), win), polygon: b.polygon, kind, ...(s !== null ? { maxShiftM: +s.toFixed(3) } : {}) });
    const sameId = []; for (const [id, b] of ci) if (ri.has(id)) { const a = ri.get(id); if (polyKey(a.polygon) === polyKey(b.polygon) && a.polygon.length === b.polygon.length && a.polygon.every((p, i) => p.x === b.polygon[i].x && p.z === b.polygon[i].z)) continue; const sh = shift(a.polygon, b.polygon); sameId.push({ ref: desc(a, sh <= 0.1 ? 'perturbed' : 'reshaped, same id', sh), cur: desc(b, sh <= 0.1 ? 'perturbed' : 'reshaped, same id', sh) }); }
    const removed = [...ri.values()].filter(b => !ci.has(b.id)); const added = [...ci.values()].filter(b => !ri.has(b.id));
    const twin = new Map();
    for (const b of removed) { const cb = cen(b.polygon); const ab = area(b.polygon); for (const a of added) { const ca = cen(a.polygon); if ([...twin.values()].includes(a) || Math.abs(area(a.polygon) - ab) > 0.01 * ab || Math.hypot(ca.x - cb.x, ca.z - cb.z) > 2) continue; twin.set(b.id, a); break; } }
    const twinOf = new Map([...twin].map(([r, a]) => [a.id, ri.get(r)]));
    const kindOf = (b, o) => { if (!o) return desc(b, 'new or split outline'); const sh = shift(b.polygon, o.polygon); return desc(b, sh <= 0.1 ? 're-identified' : 'reshaped', sh); };
    out.blocks = { removed: [...removed.map(b => kindOf(b, twin.get(b.id))), ...sameId.map(x => x.ref)], added: [...added.map(b => kindOf(b, twinOf.get(b.id))), ...sameId.map(x => x.cur)], keptId: sameId.length };
    const KINDS = ['new or split outline', 'reshaped', 're-identified', 'reshaped, same id', 'perturbed'];
    const kinds = list => Object.fromEntries(KINDS.map(k => [k, list.filter(b => b.kind === k).length]));
    out.blocks.count = { added: { cell: out.blocks.added.length, study: out.blocks.added.filter(b => b.inStudy).length, ...kinds(out.blocks.added) }, removed: { cell: out.blocks.removed.length, study: out.blocks.removed.filter(b => b.inStudy).length, ...kinds(out.blocks.removed) } };
    if (attribution) {
    // changed geometry G: road / deck pieces + block-outline pieces that moved more than 5 mm
    const ring = b => ({ kind: 'outline', points: [...b.polygon, b.polygon[0]] });
    const ol = { ...rules, diffTolM: 0.005 }; const ra = ref.render.blocks.map(ring); const ca = cur.render.blocks.map(ring);
    const outline = [...uncovered(ca, ra, win, ol).pieces, ...uncovered(ra, ca, win, ol).pieces];
    const G = [...outline, ...['road', 'bridge'].flatMap(k => [...out[k].added.pieces, ...out[k].removed.pieces])];
    const R = rules.attributionM; const nearG = segIndex(G, Math.max(8, R));
    const distToG = poly => { if (!G.length) return Infinity; for (const r of [1, 5, 10, 20, R]) if (poly.some(p => nearG(p, r))) return r; return Infinity; };
    const structural = new Set(['new or split outline']); // a reshaped block explains only the lots near its moved outline (distance test)
    // propagated: beyond R, but inside a block that KEPT its id while its outline really moved (> 0.1 m): the generator's
    // sequential frontage subdivision re-cuts the whole run of a changed street side (a geometric cause, not a local one)
    // frontage street of a lot = its nearest land road edge; that street "changed" when any of its geometry is in G
    const streetChanged = (poly, edges) => { let best = null; let bd = Infinity; for (const e of edges) { if (e.kind !== 'road') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz; for (const p of poly) { const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0; const d = Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); if (d < bd) { bd = d; best = e; } } } } if (!best) return false; for (let k = 1; k < best.points.length; k += 1) { const a = best.points[k - 1]; const b = best.points[k]; const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)); for (let i = 0; i <= n; i += 1) if (nearG({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }, 1)) return true; } return false; };
    const classify = (list, blocks, edges) => { const n = { total: list.length, explainedByBlock: 0, explainedByNearbyChange: 0, propagatedInReshapedBlock: 0, propagatedAlongChangedStreet: 0, unexplained: 0, propagatedAreaM2: 0, unexplainedAreaM2: 0, areaM2: 0, byDistanceM: {} }; for (const poly of list) { const a = area(poly); n.areaM2 += a; const c = cen(poly); const b = blocks.find(x => inPoly(c, x.polygon)); if (b && structural.has(b.kind)) { n.explainedByBlock += 1; continue; } const d = distToG(poly); if (d <= R) { n.explainedByNearbyChange += 1; n.byDistanceM[`≤${d}`] = (n.byDistanceM[`≤${d}`] ?? 0) + 1; } else if (b && b.kind === 'reshaped, same id') { n.propagatedInReshapedBlock += 1; n.propagatedAreaM2 += a; } else if (streetChanged(poly, edges)) { n.propagatedAlongChangedStreet += 1; n.propagatedAreaM2 += a; } else { n.unexplained += 1; n.unexplainedAreaM2 += a; } } for (const k of ['areaM2', 'unexplainedAreaM2', 'propagatedAreaM2']) n[k] = Math.round(n[k]); return n; };
    const rp = ref.render.parcels; const cp = cur.render.parcels; const idOnly = rp[0]?.id !== undefined && cp[0]?.id !== undefined ? (() => { const m = new Map(rp.map(p => [polyKey(p.polygon), p.id])); return cp.filter(p => m.has(polyKey(p.polygon)) && m.get(polyKey(p.polygon)) !== p.id).length; })() : null;
    out.attribution = {
      radiusM: R, changedOutlineM: Math.round(outline.reduce((s, p) => s + p.lengthM, 0)),
      parcels: { identityOnly: idOnly, removed: classify(out.parcels.removed, out.blocks.removed, ref.render.edges), added: classify(out.parcels.added, out.blocks.added, cur.render.edges) },
      buildings: { removed: classify(out.buildings.removed, out.blocks.removed, ref.render.edges), added: classify(out.buildings.added, out.blocks.added, cur.render.edges) },
    };
    }
  }
  out.identical =!out.bridgesById.added.length && !out.bridgesById.removed.length && !out.bridgesById.moved.length && ['road', 'bridge', 'canal'].every(k => !out[k].added.pieces.length && !out[k].removed.pieces.length) && !out.parcels.added.length && !out.parcels.removed.length && !out.buildings.added.length && !out.buildings.removed.length && !out.buildings.heightChanged.length;
  out.ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  return out;
}
// Compact summary of a diff (no geometry), for panels, evidence and the log.
export const diffSummary = d => ({
  identical: d.identical,
  bridges: { added: d.bridgesById.added.map(b => b.id), removed: d.bridgesById.removed.map(b => b.id), moved: d.bridgesById.moved },
  roadM: { added: { study: d.road.added.studyM, cell: d.road.added.cellM }, removed: { study: d.road.removed.studyM, cell: d.road.removed.cellM } },
  bridgeDeckM: { added: { study: d.bridge.added.studyM, cell: d.bridge.added.cellM }, removed: { study: d.bridge.removed.studyM, cell: d.bridge.removed.cellM } },
  canalM: { added: d.canal.added.cellM, removed: d.canal.removed.cellM },
  parcels: d.parcels.count, buildings: d.buildings.count,
  blocks: d.blocks ? { ...d.blocks.count, removedBlocks: d.blocks.removed.map(({ polygon, ...b }) => b), addedBlocks: d.blocks.added.map(({ polygon, ...b }) => b) } : null, attribution: d.attribution ?? null,
});

// ---------- Scenario snapshot (Save State format + scenario block) ----------
export function scenarioSnapshot(saved, result, { id, label, proposal = null, route = null, win }) {
  return {
    ...saved, experiment: 'HYBRID-05',
    scenario: {
      id, label, proposal, generatorVersion: result.input.version, effectiveInput: result.input,
      signatures: result.signatures, geometryHash: geometryHash(result.render),
      finalMetrics: finalMetrics(result, win, route), access: SCENARIO_RULES.access,
      route: route ? { reachable: route.reachable, networkM: route.networkM ?? null, completeM: route.completeM ?? null, accessOffsetM: route.accessOffsetM ?? null, straightM: route.straightM ?? null, snappedStraightM: route.snappedStraightM ?? null, detourRatio: route.detourRatio ?? null, completeRatio: route.completeRatio ?? null, bridgesUsed: route.bridgesUsed ?? [], reason: route.reason ?? null } : null,
    },
  };
}
