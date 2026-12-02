// HYBRID-05.1 stable block identity for parcel generation (HYBRID-only adapter; the shared generators are unchanged).
//
// Problem (HYBRID-05): with `options.identity` the block generator names a block by a hash of its EXACT outline
// (3-decimal coordinates), and the parcel generator keys every frontage run's jitter stream to that block id. A
// 0.01 m change anywhere on a large block's outline therefore re-randomises every parcel of the block.
//
// Identity strategy: persistent spatial anchor (min-hash over a fixed world lattice).
//   - fixed world lattice: points (4 i + 1.2763, 4 j + 2.5391), off the outline grid, independent of any design input;
//   - every lattice point gets a seeded hash h(worldSeed, i, j);
//   - a block's anchor is the lattice point INSIDE the block (holes excluded) with the smallest hash;
//     its id is `BA<i>_<j>`.
// The id depends only on the final block geometry (same design state → same id, whatever the editing order). It changes
// only when the outline moves across that one anchor point (no rounding threshold on the coordinates). When a block is
// split, the part that contains the anchor keeps the id (lineage); the other part gets the anchor of its own points.
// Blocks too small to contain a lattice point keep the generator's shape id. Parcels and buildings then follow the
// existing rules: a run keeps its jitter stream when its block id, its end points and its side are unchanged, so a run
// along an unchanged street keeps its lots; a run whose street changed is laid out again (genuine local change).
import { hashParts } from '../flavor-clash-prototype/world/SeededRandom.js';

// Off-grid lattice offsets: the block generator traces outlines on an even-metre field, so a lattice on whole / even metres
// puts anchor points ON block outlines and a 1 cm move flips them (13 of 185 synthetic trials); irrational-looking
// offsets keep anchors off the outline grid (0 of 185 at ±0.01 m, 1 of 185 at ±0.1 m).
export const BLOCK_IDENTITY = Object.freeze({ scheme: 'anchor-minhash', latticeM: 4, offsetM: 1.2763, offsetZ: 2.5391 });

const inRing = (x, z, ring) => { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) ins = !ins; } return ins; };
const inBlock = (x, z, b) => inRing(x, z, b.polygon) && !(b.holes ?? []).some(h => inRing(x, z, h));

// Anchor of one block: { i, j, hash, points } or null (no lattice point inside).
export function blockAnchor(block, seed, rules = BLOCK_IDENTITY) {
  const L = rules.latticeM; const o = rules.offsetM; const oz = rules.offsetZ ?? rules.offsetM; let best = null; let n = 0;
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of block.polygon) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  for (let i = Math.ceil((minX - o) / L); i * L + o <= maxX; i += 1) for (let j = Math.ceil((minZ - oz) / L); j * L + oz <= maxZ; j += 1) {
    const x = i * L + o; const z = j * L + oz; if (!inBlock(x, z, block)) continue; n += 1;
    const h = hashParts('hybrid-block-anchor', seed, i, j); if (!best || h < best.hash || (h === best.hash && (i < best.i || (i === best.i && j < best.j)))) best = { i, j, hash: h };
  }
  return best ? { ...best, points: n } : null;
}

// ---------- Frontage strokes (what the parcel generator walks) ----------
// The parcel generator traces frontage runs per network edge, sampling every 2 m FROM THE EDGE START, and keys each run's
// jitter to its end points. A new junction on a street (e.g. a bridge approach meeting a quay from the other side) splits
// one edge into two: both halves are sampled with a new phase and get new keys, so every lot along the whole street is
// laid out again although its street side did not change. The adapter hands the parcel generator a view of the network
// in which a street that continues straight through a node is ONE frontage edge (a "stroke"):
//   - at each node, two road edges of the same class and width are paired when each is the other's straightest
//     continuation (mutual best, deflection ≤ maxTurnDeg);
//   - paired edges are chained into strokes; a junction vertex that lies on the line between its neighbours
//     (≤ dropVertexM) is dropped, so a street split at a new junction is the same polyline as before;
//   - strokes are oriented canonically (start at the lexicographically smaller end point), so the sample phase does not
//     depend on the original edge direction.
// Only the parcel generator sees the strokes; the network, blocks, routing and rendering keep the real edges. Runs still
// break wherever the real block changes (the generator probes the real block field on each side), so a lot can never
// cross a road or a block boundary.
export const STROKE_RULES = Object.freeze({ maxTurnDeg: 15, tangentM: 6, dropVertexM: 0.05, maxDegree: 3 }); // merge at bends and T-junctions only: a true crossing breaks the frontage on both sides anyway
const nodeKey = p => `${p.x},${p.z}`;
function tangentAway(points, atStart, m) {
  const pts = atStart ? points : [...points].reverse(); const a = pts[0]; let acc = 0;
  for (let i = 1; i < pts.length; i += 1) { acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); if (acc >= m || i === pts.length - 1) { const L = Math.hypot(pts[i].x - a.x, pts[i].z - a.z) || 1; return { x: (pts[i].x - a.x) / L, z: (pts[i].z - a.z) / L }; } }
  return { x: 1, z: 0 };
}
export function frontageStrokes(graph, rules = STROKE_RULES) {
  const roads = graph.edges.filter(e => e.kind === 'road'); const ends = new Map();
  roads.forEach((e, i) => { for (const atStart of [true, false]) { const n = atStart ? e.from : e.to; if (!ends.has(n)) ends.set(n, []); ends.get(n).push({ i, atStart, dir: tangentAway(e.points, atStart, rules.tangentM) }); } });
  const cosMax = Math.cos(((180 - rules.maxTurnDeg) * Math.PI) / 180); const partner = new Map(); // `${i}:${atStart}` → { i, atStart }
  for (const list of ends.values()) {
    if (list.length < 2 || list.length > rules.maxDegree) continue;
    const best = list.map(a => { let b = null; let bd = cosMax; for (const c of list) { if (c === a) continue; const ea = roads[a.i]; const ec = roads[c.i]; if (ea.roadClass !== ec.roadClass || (ea.width ?? 0) !== (ec.width ?? 0) || c.i === a.i) continue; const d = a.dir.x * c.dir.x + a.dir.z * c.dir.z; if (d < bd || (d === bd && b && c.i < b.i)) { bd = d; b = c; } } return b; });
    list.forEach((a, k) => { const b = best[k]; if (!b) return; const kb = list.indexOf(b); if (best[kb] === a) partner.set(`${a.i}:${a.atStart}`, b); });
  }
  const used = new Set(); const strokes = []; let dropped = 0; let merged = 0;
  const walk = (i, fromStart) => { // start at edge i, entering it at its start (fromStart) or end
    const chain = []; let cur = { i, atStart: fromStart };
    while (cur && !used.has(cur.i)) { used.add(cur.i); const e = roads[cur.i]; const pts = cur.atStart ? e.points : [...e.points].reverse(); chain.push({ e, pts, entry: cur.atStart ? e.from : e.to, exit: cur.atStart ? e.to : e.from }); const exit = partner.get(`${cur.i}:${!cur.atStart}`); cur = exit ? { i: exit.i, atStart: exit.atStart } : null; }
    return chain;
  };
  const order = roads.map((_, i) => i);
  // open chains first (start at an edge end without a partner), then closed loops (start at the smallest edge id)
  for (const i of order) for (const atStart of [true, false]) if (!used.has(i) && !partner.has(`${i}:${atStart}`)) { const c = walk(i, atStart); if (c.length) strokes.push(c); }
  for (const i of [...order].sort((a, b) => roads[a].id - roads[b].id)) if (!used.has(i)) strokes.push(walk(i, true));
  const edges = strokes.map(chain => {
    let pts = []; for (const { pts: p } of chain) for (const q of p) { const last = pts.at(-1); if (!last || last.x !== q.x || last.z !== q.z) pts.push(q); }
    if (chain.length > 1) { merged += chain.length - 1; const joints = new Set(chain.slice(1).map(c => nodeKey(c.pts[0]))); pts = pts.filter((q, k) => { if (k === 0 || k === pts.length - 1 || !joints.has(nodeKey(q))) return true; const a = pts[k - 1]; const b = pts[k + 1]; const dx = b.x - a.x; const dz = b.z - a.z; const L = Math.hypot(dx, dz) || 1; const off = Math.abs((q.x - a.x) * dz - (q.z - a.z) * dx) / L; if (off <= rules.dropVertexM) { dropped += 1; return false; } return true; }); }
    const a = pts[0]; const b = pts.at(-1); const flip = b.x < a.x || (b.x === a.x && b.z < a.z); if (flip) pts = [...pts].reverse();
    const first = chain[0].e; const ids = chain.map(c => c.e.id); const s = chain[0].entry; const t = chain.at(-1).exit;
    return { ...first, id: Math.min(...ids), from: flip ? t : s, to: flip ? s : t, points: pts, strokeOf: ids };
  });
  return { graph: { ...graph, edges: [...graph.edges.filter(e => e.kind !== 'road'), ...edges] }, report: { roadEdges: roads.length, strokes: edges.length, joinsMerged: merged, junctionVerticesDropped: dropped, maxDegree: rules.maxDegree } };
}

// Renames the blocks of a generateBlocks result in place (before generateParcels). Keeps the generator's shape id as
// `shapeId`. Returns a short report.
export function anchorBlockIds(blocksResult, seed, rules = BLOCK_IDENTITY) {
  const used = new Map(); let fallback = 0; let collisions = 0;
  for (const b of blocksResult.blocks) {
    b.shapeId = b.id; const a = blockAnchor(b, seed, rules);
    if (!a) { fallback += 1; b.anchor = null; continue; }
    let id = `BA${a.i}_${a.j}`; if (used.has(id)) { collisions += 1; id = `${id}~${b.shapeId}`; }
    used.set(id, b); b.id = id; b.anchor = { x: a.i * rules.latticeM + rules.offsetM, z: a.j * rules.latticeM + (rules.offsetZ ?? rules.offsetM), latticePoints: a.points };
  }
  return { scheme: rules.scheme, latticeM: rules.latticeM, blocks: blocksResult.blocks.length, anchored: blocksResult.blocks.length - fallback, shapeIdFallback: fallback, collisions };
}

// Building seeds: the building generator seeds each building with its parcel's exact-shape key (`parcel.stableKey`), so a
// parcel that moved by 1 cm gets a different building. In 'stable' mode the key becomes the parcel's own anchor
// (min-hash over a 1 m world lattice inside the parcel); parcels too small for a lattice point keep their shape key.
export const PARCEL_ANCHOR = Object.freeze({ scheme: 'parcel-anchor-minhash', latticeM: 1, offsetM: 0.3191, offsetZ: 0.6347 });
export function anchorParcelKeys(parcelsResult, seed, rules = PARCEL_ANCHOR) {
  let fallback = 0; const used = new Set(); let collisions = 0;
  for (const p of parcelsResult.parcels) {
    const a = blockAnchor({ polygon: p.polygon, holes: p.holes ?? [] }, `${seed}|parcel`, rules); p.shapeKey = p.stableKey;
    if (!a) { fallback += 1; continue; }
    let k = `PA${a.i}_${a.j}`; if (used.has(k)) { collisions += 1; k = `${k}~${p.shapeKey}`; } used.add(k); p.stableKey = k;
  }
  return { scheme: rules.scheme, latticeM: rules.latticeM, parcels: parcelsResult.parcels.length, shapeKeyFallback: fallback, collisions };
}
