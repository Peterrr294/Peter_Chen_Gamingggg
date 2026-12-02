// A City of Cities — P01-02a Frontage-Based Parcel Generation (pure data; Node and browser).
//
// generateParcels(block, graph, env, params)  one validated P01-01a block → ParcelSubdivisionResult
//   1. frontage   the traced block boundary (each segment tagged road id / water / other) is read in runs; road runs
//                 that continue straight across a junction (turn < 30°) form one street frontage
//   2. pieces     each frontage is cut at the preferred frontage width; irregularity moves the cuts (bounded, seeded
//                 by world seed + block id + frontage key, never by graph order)
//   3. corners    end pieces of two frontages meeting at a corner (≤ 12 m apart) form one corner lot with two frontages
//   4. land       a 0.5 m raster on world coordinates (no chunk, no window origin) covers the block polygon minus holes;
//                 every cell goes to the nearest frontage piece within the preferred depth, else it stays unallocated
//                 (legacy 04.2 rule: nearest frontage, so neighbours share one boundary and never overlap)
//   5. validate   each candidate: frontage, area, width, depth ratio, dry land, root-reachable access road, simple polygon
//   6. residuals  everything not in a valid parcel is unallocated land with its reason; nothing is merged into a parcel
// Legacy reuse (experiments/seed-terrain): ringArea, ringsIntersect (BlockGenerator.js); frontage piece cutting, the
// 12 m corner join, group size ≤ 3 and the nearest-frontage assignment follow ParcelGenerator.js (its chunk field is
// replaced by the per-block world raster). No legacy parcel layout, template or DNA table is used.
import { fnv } from '../p00b-road-front/roadGrowth.js';
import { ringArea, ringsIntersect } from '../seed-terrain/BlockGenerator.js';

// Public subdivision parameters (≤ 4): spatial meaning, unit, range. Neutral test values, not a city DNA.
export const PARCEL_PARAMS = Object.freeze({
  preferredFrontageM: { value: 15, min: 6, max: 40, meaning: 'width of a parcel along its street (m)' },
  preferredDepthM: { value: 30, min: 10, max: 60, meaning: 'how far parcels reach into the block from the street (m); land beyond stays unallocated' },
  irregularity: { value: 0.2, min: 0, max: 0.5, meaning: 'cut positions move by up to ± half this share of the piece width (0 = even cuts)' },
  minParcelAreaM2: { value: 90, min: 30, max: 500, meaning: 'smallest valid parcel (m²); a validity limit, not a target size' },
});
export const defaultParcelParams = () => Object.fromEntries(Object.entries(PARCEL_PARAMS).map(([k, v]) => [k, v.value]));

// Fixed rules (internal; assumptions A unless a legacy source is named).
export const PARCEL_RULES = Object.freeze({
  cellM: 0.5, // raster cell on world coordinates
  minFrontageM: 5, // legacy minFrontage (5–6 m in parcelRules.js)
  cornerJoinM: 12, // legacy cornerJoin
  cornerGroupMax: 3, // legacy: a corner lot joins at most 3 pieces
  continuationDeg: 30, // two road runs turning less than this are one street frontage
  runSimplifyM: 0.5, // frontage polylines from the 1 m block raster are simplified by this
  minMeanWidthM: 4, // area / depth below this is a strip, not a parcel
  maxDepthToFrontage: 6, // depth / frontage above this is a strip, not a parcel
  waterSampleCells: 4, // dry-land check every 4 cells (2 m), on world-aligned cells
  shoreToleranceM: 2, // same shoreline tolerance as the block validity suite (P01-01a)
  steepParcelDeg: 15, // mean terrain slope above this: flagged "needs special building treatment" (not refused)
  touchFrontageM: 1.0, // a candidate must have cells within this of its frontage (block raster tolerance)
});

const r3 = v => Math.round(v * 1000) / 1000;
const hashUnit = key => parseInt(fnv(key), 16) / 4294967296; // [0, 1), stable across runtimes
const segNear = (x, z, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)); return Math.hypot(x - a.x - t * dx, z - a.z - t * dz); };
const plen = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);
const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
const pkey = p => `${Math.round(p.x * 2)},${Math.round(p.z * 2)}`; // 0.5 m

function rdp(pts, tol) { // open polyline
  if (pts.length < 3) return pts.slice();
  let far = -1; let dmax = 0; for (let i = 1; i < pts.length - 1; i += 1) { const d = segNear(pts[i].x, pts[i].z, pts[0], pts.at(-1)); if (d > dmax) { dmax = d; far = i; } }
  if (dmax <= tol) return [pts[0], pts.at(-1)];
  return [...rdp(pts.slice(0, far + 1), tol).slice(0, -1), ...rdp(pts.slice(far), tol)];
}
function sliceRun(points, d0, d1) { // part of a polyline between arc lengths d0, d1 (legacy slice)
  const out = []; let t = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]; const b = points[i]; const L = Math.hypot(b.x - a.x, b.z - a.z); const at = d => ({ x: a.x + ((b.x - a.x) * (d - t)) / (L || 1), z: a.z + ((b.z - a.z) * (d - t)) / (L || 1) });
    if (t + L >= d0 && t <= d1) { if (!out.length) out.push(at(Math.max(d0, t))); if (t + L <= d1) out.push(b); else { out.push(at(d1)); break; } }
    t += L;
  }
  return out;
}
const pointAt = (points, d) => sliceRun(points, d, d)[0] ?? points.at(-1);
const dirOf = (a, b) => { const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / L, z: (b.z - a.z) / L }; };

// Boundary class of a traced segment source.
export function boundaryClass(source, roads) {
  if (typeof source === 'number' && roads.has(source)) return (roads.get(source).order ?? 0) === 0 ? 'primaryStreet' : 'secondaryStreet';
  if (source === 'water') return 'environmental';
  return 'nonAccessible';
}

// Edges reachable from the network root (or from the lowest node when the graph has no root).
function reachableRoads(graph) {
  const root = graph.rootNodeId ?? Math.min(...graph.edges.flatMap(e => [e.from, e.to])); const adj = new Map();
  for (const e of graph.edges) for (const [u, v] of [[e.from, e.to], [e.to, e.from]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push([v, e.id]); }
  const seen = new Set([root]); const roads = new Set(); const st = [root];
  while (st.length) { const u = st.pop(); for (const [v, id] of adj.get(u) ?? []) { roads.add(id); if (!seen.has(v)) { seen.add(v); st.push(v); } } }
  return roads;
}

// Rings of a set of raster cells (cell boundary, set on the left; pinches split), collinear points removed.
function traceCells(cells, W, i0, j0, h) {
  const inSet = new Set(cells); const has = (i, j) => i >= 0 && j >= 0 && i < W && inSet.has(j * W + i);
  const out = new Map(); const add = (a, b) => { const k = `${a[0]},${a[1]}`; if (!out.has(k)) out.set(k, []); out.get(k).push(b); };
  for (const c of cells) { const i = c % W; const j = Math.floor(c / W);
    if (!has(i, j - 1)) add([i, j], [i + 1, j]); if (!has(i + 1, j)) add([i + 1, j], [i + 1, j + 1]); if (!has(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); if (!has(i - 1, j)) add([i, j + 1], [i, j]); }
  const rings = [];
  for (const start of [...out.keys()].sort()) {
    while (out.get(start)?.length) {
      const ring = []; let [cx, cz] = start.split(',').map(Number); let dir = null; let guard = 0;
      do {
        const k = `${cx},${cz}`; const list = out.get(k); let pick = 0;
        if (list.length > 1 && dir) { const score = b => { const d = [b[0] - cx, b[1] - cz]; const cross = dir[0] * d[1] - dir[1] * d[0]; return cross > 0 ? 0 : cross === 0 ? 1 : 2; }; pick = list.map((b, i) => [score(b), i]).sort((a, b) => a[0] - b[0])[0][1]; } // left turn first
        const nb = list.splice(pick, 1)[0]; ring.push([cx, cz]); dir = [nb[0] - cx, nb[1] - cz]; [cx, cz] = nb;
      } while (`${cx},${cz}` !== start && guard++ < 1e7);
      const simple = ring.filter((p, i) => { const a = ring[(i - 1 + ring.length) % ring.length]; const b = ring[(i + 1) % ring.length]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0; });
      rings.push(simple.map(([x, z]) => ({ x: r3((i0 + x) * h), z: r3((j0 + z) * h) })));
    }
  }
  rings.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)));
  return { outer: rings[0] ?? [], holes: rings.slice(1) };
}

// Connected components (4-neighbour) of a cell list.
function components(cells, W) {
  const set = new Set(cells); const seen = new Set(); const comps = [];
  for (const c of cells) { if (seen.has(c)) continue; const comp = []; const st = [c]; seen.add(c);
    while (st.length) { const x = st.pop(); comp.push(x); const i = x % W; for (const y of [x - W, x + W, i > 0 ? x - 1 : -1, i < W - 1 ? x + 1 : -1]) if (y >= 0 && set.has(y) && !seen.has(y)) { seen.add(y); st.push(y); } }
    comps.push(comp.sort((a, b) => a - b)); }
  return comps;
}

// ParcelSubdivisionInput from a P01-01a block record and its graph.
export function parcelInput(block, graph, env, params = {}, worldSeed = env?.worldSeed ?? null) {
  const roads = new Map(graph.edges.map(e => [e.id, e]));
  return { blockId: block.blockId, cityId: block.cityId, buildableBlockPolygon: block.polygon, holes: block.holes ?? [], boundaryRings: [block.boundary, ...(block.holeBoundaries ?? [])], streetFrontageSegments: block.frontageEdges, relatedRoadIds: block.sourceRoadIds, roadHierarchy: Object.fromEntries(block.sourceRoadIds.map(id => [id, roads.get(id)?.order ?? null])), environmentalBoundaries: { waterBoundaryM: block.waterBoundaryM }, terrainConstraints: { steepParcelDeg: PARCEL_RULES.steepParcelDeg }, subdivisionParameters: { ...defaultParcelParams(), ...params }, worldSeed, sourceGrowthHistory: block.sourceGrowthEvents ?? [], buildableArea: block.buildableArea };
}

export function generateParcels(block, graph, env, params = {}, options = {}) {
  const R = PARCEL_RULES; const h = R.cellM; const input = parcelInput(block, graph, env, params, options.worldSeed);
  const P = input.subdivisionParameters; for (const [k, d] of Object.entries(PARCEL_PARAMS)) if (!(P[k] >= d.min && P[k] <= d.max)) throw new Error(`parameter ${k} = ${P[k]} outside ${d.min}–${d.max}`);
  const roads = new Map(graph.edges.map(e => [e.id, e])); const reach = reachableRoads(graph);
  const seedKey = `${input.worldSeed}|${block.blockId}`;

  // 1. Boundary segments, classified; road runs; straight continuations merged into one frontage.
  const boundary = []; const frontages = [];
  for (const ring of input.boundaryRings) {
    const n = ring.length; if (n < 3) continue;
    const segs = ring.map((p, i) => ({ a: p, b: ring[(i + 1) % n], source: p.source }));
    segs.forEach(s => boundary.push({ ...s, kind: boundaryClass(s.source, roads) }));
    let start = segs.findIndex((s, i) => s.source !== segs[(i - 1 + n) % n].source); if (start < 0) start = 0;
    const runs = []; let cur = null;
    for (let k = 0; k < n; k += 1) { const s = segs[(start + k) % n]; if (cur && cur.source === s.source) cur.segs.push(s); else { cur = { source: s.source, segs: [s] }; runs.push(cur); } }
    const roadRuns = runs.map(r => ({ ...r, isRoad: boundaryClass(r.source, roads).endsWith('Street') }));
    // Merge consecutive road runs that continue straight (turn < 30°, touching).
    const merged = [];
    for (const r of roadRuns) {
      const pts = [r.segs[0].a, ...r.segs.map(s => s.b)]; const piece = { roadIds: [r.source], parts: [{ roadId: r.source, points: pts }], isRoad: r.isRoad };
      const last = merged.at(-1);
      if (last && last.isRoad && piece.isRoad) { const A = last.parts.at(-1).points; const da = dirOf(A[Math.max(0, A.length - 12)], A.at(-1)); const db = dirOf(pts[0], pts[Math.min(pts.length - 1, 11)]); const turn = (Math.acos(Math.max(-1, Math.min(1, da.x * db.x + da.z * db.z))) * 180) / Math.PI;
        if (turn < R.continuationDeg) { last.parts.push(piece.parts[0]); if (!last.roadIds.includes(r.source)) last.roadIds.push(r.source); continue; } } // the raster boundary alternates sources around a concave corner: list each road once
      merged.push(piece);
    }
    if (merged.length > 1 && merged[0].isRoad && merged.at(-1).isRoad) { const A = merged.at(-1).parts.at(-1).points; const B = merged[0].parts[0].points; const da = dirOf(A[Math.max(0, A.length - 12)], A.at(-1)); const db = dirOf(B[0], B[Math.min(B.length - 1, 11)]); if ((Math.acos(Math.max(-1, Math.min(1, da.x * db.x + da.z * db.z))) * 180) / Math.PI < R.continuationDeg) { const m = merged.pop(); merged[0].parts.unshift(...m.parts); merged[0].roadIds = [...new Set([...m.roadIds, ...merged[0].roadIds])]; } }
    const ringFrontages = merged.map(f => {
      const raw = f.parts.flatMap((p, i) => (i ? p.points.slice(1) : p.points)); const points = rdp(raw, R.runSimplifyM);
      // Road id along the frontage (by arc length), so every piece knows the road it actually touches.
      const marks = []; let t = 0; for (const p of f.parts) { const L = plen(p.points); marks.push({ roadId: p.roadId, from: t, to: t + L }); t += L; }
      const scale = plen(points) / (t || 1); marks.forEach(m => { m.from *= scale; m.to *= scale; });
      return { ...f, points, length: plen(points), marks, ring: input.boundaryRings.indexOf(ring) };
    });
    frontages.push({ list: ringFrontages });
  }
  // Valid street frontages; keys from geometry (rounded ends) and road ids, never from graph or ring order.
  const streets = []; const neighbours = [];
  for (const { list } of frontages) {
    const ids = list.map(f => { if (!f.isRoad) return null; const access = f.roadIds.every(id => reach.has(id)); const key = `${f.roadIds.join('+')}@${pkey(f.points[0])}>${pkey(f.points.at(-1))}`; streets.push({ ...f, key, access }); return streets.length - 1; });
    ids.forEach((id, k) => { const next = ids[(k + 1) % ids.length]; if (id !== null && next !== null && id !== next) neighbours.push([id, next]); });
  }

  // 2. Pieces at the preferred frontage width; irregularity moves the interior cuts.
  const pieces = []; const guides = [];
  for (const [si, s] of streets.entries()) {
    const count = Math.max(1, Math.round(s.length / P.preferredFrontageM)); const sp = s.length / count; const cuts = [0];
    for (let k = 1; k < count; k += 1) cuts.push(k * sp + P.irregularity * sp * (hashUnit(`${seedKey}|${s.key}|${k}`) - 0.5));
    cuts.push(s.length);
    for (let k = 1; k < cuts.length; k += 1) {
      const pts = sliceRun(s.points, cuts[k - 1], cuts[k]); if (pts.length < 2) continue;
      const mid = (cuts[k - 1] + cuts[k]) / 2; const roadId = s.marks.find(m => mid >= m.from && mid <= m.to + 1e-9)?.roadId ?? s.roadIds[0];
      const touching = [...new Set(s.marks.filter(m => m.to > cuts[k - 1] && m.from < cuts[k]).map(m => m.roadId))];
      pieces.push({ street: si, index: k - 1, first: k === 1, last: k === cuts.length - 1, points: pts, length: cuts[k] - cuts[k - 1], roadId, roadIds: touching, key: `${s.key}#${k - 1}` });
    }
    for (let k = 1; k < cuts.length - 1; k += 1) { // guide: cut point and inward direction (normal into the block)
      const p = pointAt(s.points, cuts[k]); const q = pointAt(s.points, Math.min(s.length, cuts[k] + 0.5)); const o = pointAt(s.points, Math.max(0, cuts[k] - 0.5)); const d = dirOf(o, q);
      let nrm = { x: -d.z, z: d.x }; if (!inside(input.buildableBlockPolygon, p.x + nrm.x * 2, p.z + nrm.z * 2)) nrm = { x: d.z, z: -d.x };
      guides.push({ street: si, at: { x: r3(p.x), z: r3(p.z) }, inward: { x: r3(nrm.x), z: r3(nrm.z) }, lengthM: P.preferredDepthM });
    }
  }

  // 3. Corner lots (legacy rule): end pieces of two neighbouring frontages within 12 m; groups of ≤ 3 pieces.
  const parent = pieces.map((_, i) => i); const size = pieces.map(() => 1); const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (const [a, b] of neighbours) {
    const pa = pieces.findIndex(p => p.street === a && p.last); const pb = pieces.findIndex(p => p.street === b && p.first); if (pa < 0 || pb < 0) continue;
    const A = pieces[pa].points.at(-1); const B = pieces[pb].points[0];
    const ra = find(pa); const rb = find(pb);
    if (Math.hypot(A.x - B.x, A.z - B.z) <= R.cornerJoinM && ra !== rb && size[ra] + size[rb] <= R.cornerGroupMax) { const [lo, hi] = ra < rb ? [ra, rb] : [rb, ra]; parent[hi] = lo; size[lo] += size[hi]; }
  }
  const lotsMap = new Map(); pieces.forEach((p, i) => { const r = find(i); if (!lotsMap.has(r)) lotsMap.set(r, []); lotsMap.get(r).push(p); });
  const lots = [...lotsMap.values()].map(ps => {
    const byRoad = new Map(); for (const p of ps) byRoad.set(p.roadId, (byRoad.get(p.roadId) ?? 0) + p.length);
    const frontagesOf = [...byRoad].map(([roadId, lengthM]) => ({ roadId, lengthM: r3(lengthM), order: roads.get(roadId)?.order ?? null, kind: boundaryClass(roadId, roads) }));
    frontagesOf.sort((a, b) => b.lengthM - a.lengthM || (a.order ?? 9) - (b.order ?? 9) || a.roadId - b.roadId); // primary: longest, then lower order, then lower id (stable)
    const key = ps.map(p => p.key).sort().join('|');
    return { pieces: ps, frontages: frontagesOf, primary: frontagesOf[0], frontageLength: ps.reduce((s, p) => s + p.length, 0), corner: new Set(ps.map(p => p.street)).size > 1, key, access: ps.every(p => streets[p.street].access) };
  }).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const segs = lots.flatMap((l, li) => l.pieces.flatMap(p => p.points.slice(1).map((b, i) => ({ a: p.points[i], b, lot: li }))));

  // 4. Raster on world coordinates; nearest frontage piece within the preferred depth.
  const xs = input.buildableBlockPolygon.map(p => p.x); const zs = input.buildableBlockPolygon.map(p => p.z);
  const i0 = Math.floor(Math.min(...xs) / h) - 1; const j0 = Math.floor(Math.min(...zs) / h) - 1; const W = Math.ceil(Math.max(...xs) / h) + 2 - i0; const H = Math.ceil(Math.max(...zs) / h) + 2 - j0;
  const owner = new Int32Array(W * H).fill(-1); const dist = new Float32Array(W * H).fill(Infinity);
  const B = 8; const buckets = new Map(); const reachM = P.preferredDepthM + 1;
  segs.forEach((s, k) => { for (let gx = Math.floor((Math.min(s.a.x, s.b.x) - reachM) / B); gx <= Math.floor((Math.max(s.a.x, s.b.x) + reachM) / B); gx += 1) for (let gz = Math.floor((Math.min(s.a.z, s.b.z) - reachM) / B); gz <= Math.floor((Math.max(s.a.z, s.b.z) + reachM) / B); gz += 1) { const key = gx * 1000003 + gz; if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(k); } });
  const rings = [input.buildableBlockPolygon, ...input.holes]; let blockCells = 0;
  for (let j = 0; j < H; j += 1) {
    const zc = (j0 + j + 0.5) * h; const cross = [];
    for (const ring of rings) for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) { const p = ring[a]; const q = ring[b]; if ((p.z > zc) !== (q.z > zc)) cross.push(p.x + ((zc - p.z) * (q.x - p.x)) / (q.z - p.z)); }
    cross.sort((a, b) => a - b);
    for (let c = 0; c + 1 < cross.length; c += 2) for (let i = Math.max(0, Math.ceil(cross[c] / h - 0.5) - i0); i < W && (i0 + i + 0.5) * h < cross[c + 1]; i += 1) {
      const xc = (i0 + i + 0.5) * h; const k = j * W + i; blockCells += 1; let best = Infinity; let lot = -2;
      for (const s of buckets.get(Math.floor(xc / B) * 1000003 + Math.floor(zc / B)) ?? []) { const d = segNear(xc, zc, segs[s].a, segs[s].b); if (d < best - 1e-9 || (Math.abs(d - best) <= 1e-9 && segs[s].lot < lot)) { best = d; lot = segs[s].lot; } }
      owner[k] = best <= P.preferredDepthM ? lot : -2; dist[k] = best;
    }
  }
  const cellsOf = new Map(); for (let k = 0; k < owner.length; k += 1) if (owner[k] >= 0) { if (!cellsOf.has(owner[k])) cellsOf.set(owner[k], []); cellsOf.get(owner[k]).push(k); }

  // 5. Candidates and validation.
  const shore = boundary.filter(s => s.kind === 'environmental');
  const residualReason = new Map(); for (let k = 0; k < owner.length; k += 1) if (owner[k] === -2) residualReason.set(k, streets.length ? `beyond the preferred depth (${P.preferredDepthM} m) from any street frontage` : 'no street frontage on this block (no road access; no road is invented)');
  const validParcels = []; const rejectedCandidates = []; const candidates = [];
  lots.forEach((lot, li) => {
    const cells = cellsOf.get(li) ?? []; const comps = components(cells, W);
    const touch = comp => Math.min(...comp.map(k => dist[k]));
    const main = comps.map(c => ({ c, t: touch(c) })).sort((a, b) => a.t - b.t || b.c.length - a.c.length)[0];
    for (const c of comps) if (c !== main?.c) for (const k of c) residualReason.set(k, 'detached from its frontage (cut off by the block shape)');
    const comp = main?.c ?? []; const area = comp.length * h * h; const depth = comp.length ? Math.max(...comp.map(k => dist[k])) : 0;
    const ring = comp.length ? traceCells(comp, W, i0, j0, h) : { outer: [], holes: [] };
    let wet = 0; let shoreline = 0; let slopeSum = 0; let slopeN = 0;
    for (const k of comp) { const gi = i0 + (k % W); const gj = j0 + Math.floor(k / W);
      if (gi % R.waterSampleCells === 0 && gj % R.waterSampleCells === 0) { const x = (gi + 0.5) * h; const z = (gj + 0.5) * h; if (env.point(x, z).water) { if (shore.some(s => segNear(x, z, s.a, s.b) <= R.shoreToleranceM)) shoreline += 1; else wet += 1; } }
      if (gi % 8 === 0 && gj % 8 === 0 && env.slopeDeg) { slopeSum += env.slopeDeg((gi + 0.5) * h, (gj + 0.5) * h); slopeN += 1; } }
    const meanSlopeDeg = slopeN ? slopeSum / slopeN : null;
    const checks = {
      streetFrontage: lot.frontageLength >= R.minFrontageM && !!main && main.t <= R.touchFrontageM,
      accessRoadRootReachable: lot.access,
      minimumArea: area >= P.minParcelAreaM2,
      notAStrip: comp.length > 0 && area / Math.max(depth, h) >= R.minMeanWidthM && depth / Math.max(lot.frontageLength, 1e-9) <= R.maxDepthToFrontage,
      dryLand: wet === 0,
      simplePolygon: ring.outer.length >= 4 && !ringsIntersect([ring.outer, ...ring.holes]) && Math.abs(Math.abs(ringArea(ring.outer)) - ring.holes.reduce((s, x) => s + Math.abs(ringArea(x)), 0) - area) < 1e-6,
    };
    const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
    const reasonText = { streetFrontage: `no valid street contact (frontage ${r3(lot.frontageLength)} m, needs ≥ ${R.minFrontageM} m and contact)`, accessRoadRootReachable: 'access road not reachable from the network root', minimumArea: `area ${r3(area)} m² < ${P.minParcelAreaM2} m²`, notAStrip: `strip: mean width ${r3(area / Math.max(depth, h))} m, depth / frontage ${r3(depth / Math.max(lot.frontageLength, 1e-9))}`, dryLand: `${wet} wet sample(s) away from the shore`, simplePolygon: 'invalid polygon' };
    const roadSteps = [...new Set(lot.frontages.map(f => roads.get(f.roadId)?.step).filter(v => v !== undefined && v !== null))].sort((a, b) => a - b);
    const rec = {
      stableParcelId: `prc:${input.cityId}:${fnv(`${block.blockId}|${lot.key}`)}`, parentBlockId: block.blockId, cityId: input.cityId,
      parcelPolygon: ring.outer, holes: ring.holes, primaryFrontage: lot.primary, frontages: lot.frontages, relatedRoadId: lot.primary.roadId, frontageLength: r3(lot.frontageLength), parcelArea: r3(area), estimatedDepth: r3(depth),
      corner: lot.corner, subdivisionRule: `${lot.corner ? `corner lot (${lot.pieces.length} pieces on ${lot.frontages.map(f => `e${f.roadId}`).join(' + ')})` : `frontage piece on e${lot.primary.roadId}`}: preferred width ${P.preferredFrontageM} m, depth ${P.preferredDepthM} m, irregularity ${P.irregularity}; land = nearest frontage within the depth`,
      frontagePieces: lot.pieces.map(p => ({ roadId: p.roadId, lengthM: r3(p.length), points: p.points.map(q => ({ x: r3(q.x), z: r3(q.z) })) })),
      generationSeed: input.worldSeed, randomKey: `${seedKey}|<frontage key>|<cut index>`, sourceGrowthEvents: roadSteps, meanSlopeDeg: meanSlopeDeg === null ? null : r3(meanSlopeDeg),
      terrainFlag: meanSlopeDeg !== null && meanSlopeDeg > R.steepParcelDeg ? `steep (${r3(meanSlopeDeg)}° mean): needs special building treatment` : null,
      validation: { checks, wetSamples: wet, shorelineSamples: shoreline }, validationStatus: failed.length ? 'rejected' : 'valid', rejectionReason: failed.map(k => reasonText[k]).join('; ') || null,
    };
    candidates.push(rec);
    if (failed.length) { rejectedCandidates.push(rec); for (const k of comp) residualReason.set(k, `rejected candidate: ${rec.rejectionReason}`); } else validParcels.push({ ...rec, _cells: comp });
  });

  // 6. Unallocated land: connected pieces of everything not in a valid parcel, with reasons and touching boundary.
  const segBuckets = new Map(); boundary.forEach((s, k) => { for (let gx = Math.floor((Math.min(s.a.x, s.b.x) - 1) / B); gx <= Math.floor((Math.max(s.a.x, s.b.x) + 1) / B); gx += 1) for (let gz = Math.floor((Math.min(s.a.z, s.b.z) - 1) / B); gz <= Math.floor((Math.max(s.a.z, s.b.z) + 1) / B); gz += 1) { const key = gx * 1000003 + gz; if (!segBuckets.has(key)) segBuckets.set(key, []); segBuckets.get(key).push(k); } });
  const unallocatedAreas = components([...residualReason.keys()].sort((a, b) => a - b), W).map(comp => {
    const reasons = new Map(); const touches = new Set();
    for (const k of comp) { const why = residualReason.get(k); reasons.set(why, (reasons.get(why) ?? 0) + 1);
      const x = (i0 + (k % W) + 0.5) * h; const z = (j0 + Math.floor(k / W) + 0.5) * h; for (const s of segBuckets.get(Math.floor(x / B) * 1000003 + Math.floor(z / B)) ?? []) if (segNear(x, z, boundary[s].a, boundary[s].b) <= R.touchFrontageM) touches.add(boundary[s].kind); }
    const ring = traceCells(comp, W, i0, j0, h);
    return { polygon: ring.outer, holes: ring.holes, area: r3(comp.length * h * h), reasons: [...reasons].sort((a, b) => b[1] - a[1]).map(([reason, n]) => ({ reason, areaM2: r3(n * h * h) })), boundaryType: touches.size ? [...touches].sort() : ['interior'], potentialFutureUse: 'Not decided (future study: shared courtyard, public space, later subdivision)' };
  });

  // Summary and area conservation (raster partition is exact; raster vs vector block area within the declared tolerance).
  const parcelArea = validParcels.reduce((s, p) => s + p.parcelArea, 0); const unallocated = unallocatedAreas.reduce((s, u) => s + u.area, 0); const rasterArea = blockCells * h * h;
  const roadFrontage = streets.reduce((s, f) => s + f.length, 0); const used = validParcels.reduce((s, p) => s + p.frontageLength, 0);
  let overlaps = 0; for (let a = 0; a < validParcels.length; a += 1) for (let b = 0; b < validParcels.length; b += 1) { if (a === b) continue; const A = validParcels[a]; const Bp = validParcels[b]; for (let t = 0; t < A._cells.length; t += Math.max(1, Math.floor(A._cells.length / 40))) { const k = A._cells[t]; const x = (i0 + (k % W) + 0.5) * h; const z = (j0 + Math.floor(k / W) + 0.5) * h; if (inside(Bp.parcelPolygon, x, z) && !Bp.holes.some(hh => inside(hh, x, z))) { overlaps += 1; break; } } }
  const out = validParcels.map(({ _cells, ...p }) => p);
  return {
    blockId: block.blockId, cityId: input.cityId, input: { ...input, boundaryRings: undefined },
    validParcels: out, rejectedCandidates, candidates, unallocatedAreas,
    totalBlockArea: r3(block.buildableArea), rasterBlockArea: r3(rasterArea), totalParcelArea: r3(parcelArea), unallocatedArea: r3(unallocated), excludedArea: r3((block.holes ?? []).reduce((s, x) => s + Math.abs(ringArea(x)), 0)),
    frontageCoverage: roadFrontage ? r3(used / roadFrontage) : 0,
    boundary: boundary.map(s => ({ a: { x: s.a.x, z: s.a.z }, b: { x: s.b.x, z: s.b.z }, source: s.source, kind: s.kind })),
    streets: streets.map(s => ({ roadIds: s.roadIds, key: s.key, lengthM: r3(s.length), points: s.points, access: s.access, kind: boundaryClass(s.roadIds[0], roads) })), guides,
    validationSummary: { candidates: candidates.length, valid: out.length, rejected: rejectedCandidates.length, overlaps, areaPartitionM2: r3(rasterArea - parcelArea - unallocated), rasterVsBlockRelative: r3(Math.abs(rasterArea - block.buildableArea) / block.buildableArea), cornerParcels: out.filter(p => p.corner).length, steepFlagged: out.filter(p => p.terrainFlag).length },
  };
}

// Parcels along the real growth history (P01-01a block ledger). A block created at step s is subdivided at s. When a
// later road supersedes a block, its parcels are never removed silently: parcels the new road crosses are marked
// "Urban Fabric Conflict / Requires Redevelopment"; the others stay committed. The new child blocks are not
// re-subdivided while they contain committed parcels (redevelopment is a later stage).
export function parcelLedger(city, ledger, replayGraph, params = {}) {
  const committed = new Map(); const results = new Map(); const events = []; const blocked = [];
  const blocks = [...ledger.all].sort((a, b) => a.createdAtStep - b.createdAtStep || a.blockId.localeCompare(b.blockId));
  const steps = [...new Set(blocks.flatMap(b => [b.createdAtStep, b.supersededAtStep]).filter(v => v != null))].sort((a, b) => a - b);
  for (const step of steps) {
    const g = replayGraph(city, step); const graph = { cityId: city.cityId, rootNodeId: city.rootNodeId, nodes: city.nodes, edges: g.edges };
    const ev = city.history.find(e => e.step === step); const added = g.edges.filter(e => (ev.edgeIds ?? [ev.edgeId]).includes(e.id) || e.id === ev.split?.newEdgeId);
    const conflicts = [];
    const within = (p, b) => p.parentBlockId === b.blockId || p.parcelPolygon.filter(q => inside(b.polygon, q.x, q.z)).length > p.parcelPolygon.length / 2; // by parent, or by location: parcels kept from an earlier parent lie in child blocks too
    for (const b of blocks.filter(x => x.supersededAtStep === step)) for (const p of committed.values()) {
      if (p.status !== 'committed' || !within(p, b)) continue;
      const crossed = added.some(e => { const pts = e.points; for (let i = 1; i < pts.length; i += 1) { if (inside(p.parcelPolygon, pts[i].x, pts[i].z)) return true; if (p.parcelPolygon.some(q => segNear(q.x, q.z, pts[i - 1], pts[i]) < e.width / 2)) return true; if (ringsIntersect([p.parcelPolygon, [pts[i - 1], pts[i], pts[i - 1]]])) return true; } return false; });
      if (crossed) { p.status = 'conflict'; p.conflict = { step, note: 'Urban Fabric Conflict / Requires Redevelopment', byRoadIds: added.map(e => e.id) }; conflicts.push(p.stableParcelId); }
      else p.parentNote = `parent block superseded at step ${step}; parcel unchanged`;
    }
    const created = [];
    for (const b of blocks.filter(x => x.createdAtStep === step)) {
      const holdsParcels = [...committed.values()].some(p => within(p, b));
      if (holdsParcels) { blocked.push({ blockId: b.blockId, step, reason: 'contains committed parcels of a superseded block: not re-subdivided (redevelopment pending)' }); continue; }
      const r = generateParcels(b, graph, city.env, params, { worldSeed: city.params?.worldSeed ?? city.env.worldSeed }); results.set(b.blockId, { ...r, step });
      for (const p of r.validParcels) { committed.set(p.stableParcelId, { ...p, createdAtStep: step, status: 'committed' }); created.push(p.stableParcelId); }
    }
    if (created.length || conflicts.length) events.push({ step, created: created.length, conflicts });
  }
  return { events, parcels: [...committed.values()], results, blocked };
}
