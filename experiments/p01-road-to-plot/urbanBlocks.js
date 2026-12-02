// A City of Cities — P01-01a Road-Derived Urban Blocks (pure data; Node and browser).
//
// The formal block stage on top of the P01-00 extraction (blockContract.extractUrbanBlocks):
//   deriveBlocks(graph, env)   blocks of one road graph, with the road widths stored on the roads (P01-01a), a stable id
//                              from the block geometry, and the full validity suite (validateBlock)
//   blockLedger(city)          the blocks along the real growth history: after every committed step the blocks are
//                              derived again and compared by id → created / superseded / kept, so each block records
//                              the step and the roads that closed it. Committing a block = recording it in the ledger.
// A block is never filled from a template and never bounded by a chunk or analysis-window edge.
import { extractUrbanBlocks, planarFaces } from './blockContract.js';
import { fnv, replayGraph } from '../p00b-road-front/roadGrowth.js';
import { ringsIntersect } from '../seed-terrain/BlockGenerator.js';

export const BLOCK_VALIDITY = Object.freeze({
  rasterToleranceM: 1.0, // the extraction field is a 1 m raster: road-band and face checks allow this much
  idRoundingM: 0.5, // block ids hash the polygon rounded to 0.5 m
  waterSampleM: 10, // dry-land check: samples every 10 m inside the polygon
  shoreToleranceM: 2, // a wet sample within 2 m of a traced water boundary is shoreline resolution (1 m raster, 4 m terrain grid), reported apart
  frontageClosure: 0.02, // road frontage + water boundary must equal the traced boundary within 2 %
});
const r3 = v => Math.round(v * 1000) / 1000;
const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
const segDist = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
const ringDist = (p, ring) => { let d = Infinity; for (let i = 0; i < ring.length; i += 1) d = Math.min(d, segDist(p, ring[i], ring[(i + 1) % ring.length])); return d; };

// Stable id: city + the polygon rounded to 0.5 m, rotated to start at its smallest vertex (no chunk, no step, no order).
export function blockIdOf(cityId, polygon) {
  const q = polygon.map(p => [Math.round(p.x / BLOCK_VALIDITY.idRoundingM), Math.round(p.z / BLOCK_VALIDITY.idRoundingM)]);
  let k = 0; q.forEach((p, i) => { if (p[0] < q[k][0] || (p[0] === q[k][0] && p[1] < q[k][1])) k = i; });
  return `blk:${cityId}:${fnv(JSON.stringify([...q.slice(k), ...q.slice(0, k)]))}`;
}

// Validity suite of one block against the graph it came from.
export function validateBlock(block, graph, env, face) {
  const checks = {}; const poly = block.polygon; const T = BLOCK_VALIDITY.rasterToleranceM;
  checks.simplePolygon = poly.length >= 3 && !ringsIntersect([poly]);
  checks.minimumArea = block.buildableArea >= 100;
  checks.enclosedByRoadsAndWater = [block.boundary, ...(block.holeBoundaries ?? [])].every(r => r.every(p => p.source !== 'outside'));
  const edges = new Map(graph.edges.map(e => [e.id, e]));
  checks.frontageOnRealRoads = block.frontageEdges.length > 0 && block.frontageEdges.every(f => edges.has(f.roadId));
  const ringLength = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + Math.hypot(q.x - p.x, q.z - p.z); }, 0);
  const traced = ringLength(block.boundary) + (block.holeBoundaries ?? []).reduce((s, h) => s + ringLength(h), 0);
  const accounted = block.frontageEdges.reduce((s, f) => s + f.lengthM, 0) + block.waterBoundaryM;
  checks.frontageAccountsForBoundary = Math.abs(traced - accounted) / traced <= BLOCK_VALIDITY.frontageClosure;
  checks.insideItsFace = poly.every(p => inside(face.polygon, p.x, p.z) || ringDist(p, face.polygon) <= T);
  // Clear of every road band (width stored on the road), within the raster tolerance.
  let minClear = Infinity; let worstRoad = null;
  for (const e of graph.edges) { const a = graph.nodes[e.from]; const b = graph.nodes[e.to]; for (const p of poly) { const d = segDist(p, a, b) - e.width / 2; if (d < minClear) { minClear = d; worstRoad = e.id; } } }
  checks.clearOfRoadBands = minClear >= -T;
  // Dry land inside.
  const xs = poly.map(p => p.x); const zs = poly.map(p => p.z); let wet = 0; let shoreline = 0; let samples = 0;
  const shore = [block.boundary, ...(block.holeBoundaries ?? [])].flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]]).filter(([p]) => p.source === 'water'));
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += BLOCK_VALIDITY.waterSampleM) for (let z = Math.min(...zs); z <= Math.max(...zs); z += BLOCK_VALIDITY.waterSampleM) if (inside(poly, x, z) && !(block.holes ?? []).some(h => inside(h, x, z))) { samples += 1; if (env.point(x, z).water) { const d = Math.min(Infinity, ...shore.map(([a, b]) => segDist({ x, z }, a, b))); if (d <= BLOCK_VALIDITY.shoreToleranceM) shoreline += 1; else wet += 1; } }
  checks.dryLand = wet === 0;
  return { valid: Object.values(checks).every(Boolean), checks, minRoadBandClearanceM: r3(minClear), closestRoadId: worstRoad, tracedBoundaryM: r3(traced), accountedBoundaryM: r3(accounted), drySamples: samples, wetSamples: wet, shorelineSamples: shoreline };
}

// Blocks of one road graph. graph: { cityId, nodes, edges (with width, order, step, points) }.
export function deriveBlocks(graph, env) {
  const r = extractUrbanBlocks(graph, env, { widthOf: e => e.width });
  const faces = new Map(planarFaces(graph).bounded.map(f => [f.faceId, f]));
  const blocks = r.blocks.map(b => {
    const v = validateBlock(b, graph, env, faces.get(b.faceId));
    const roads = new Map(graph.edges.map(e => [e.id, e]));
    return { blockId: blockIdOf(graph.cityId, b.polygon), cityId: graph.cityId, polygon: b.polygon, holes: b.holes, holeBoundaries: b.holeBoundaries, buildableArea: b.buildableArea, facePolygonArea: b.facePolygonArea, faceId: b.faceId, sourceRoadIds: b.sourceRoadIds, frontageEdges: b.frontageEdges.map(f => ({ ...f, order: roads.get(f.roadId)?.order ?? null, widthM: roads.get(f.roadId)?.width ?? null })), waterBoundaryM: b.waterBoundaryM, sourceGrowthEvents: b.sourceGrowthEvents, danglingRoadIdsInside: b.danglingRoadIdsInside, boundary: b.boundary, validation: v, validationStatus: v.valid ? 'valid' : 'invalid' };
  });
  // Blocks never overlap (disjoint faces): no vertex of one inside another, no crossing edges.
  let overlaps = 0; for (let i = 0; i < blocks.length; i += 1) for (let j = i + 1; j < blocks.length; j += 1) { const A = blocks[i].polygon; const B = blocks[j].polygon; if (A.some(p => inside(B, p.x, p.z)) || B.some(p => inside(A, p.x, p.z)) || ringsIntersect([A, B])) overlaps += 1; }
  return { cityId: graph.cityId, graphCycles: r.graphCycles, planarFaces: r.planarFaces, integrity: r.integrity, blocks, rejected: r.rejected.map(x => ({ faceId: x.faceId ?? null, area: x.area ?? null, reason: x.reason })), overlaps };
}

// Ledger along the real growth history of a P00b city (graph replayed at every committed step).
export function blockLedger(city) {
  const events = []; let current = new Map(); const steps = city.history.filter(e => e.status === 'committed').map(e => e.step);
  const all = new Map(); // every block ever recorded, with createdAtStep / supersededAtStep
  const cache = new Map(); // face boundary (edge ids + their lengths) → derived blocks of that face; faces unchanged since the last step are not re-derived
  for (const step of steps) {
    const g = replayGraph(city, step); const graph = { cityId: city.cityId, nodes: city.nodes, edges: g.edges };
    const key = JSON.stringify(planarFaces(graph).bounded.map(f => f.boundaryEdgeIds.map(id => [id, g.edges.find(e => e.id === id).length])));
    const d = cache.get(key) ?? deriveBlocks(graph, city.env); cache.set(key, d);
    const next = new Map(d.blocks.filter(b => b.validationStatus === 'valid').map(b => [b.blockId, b]));
    const created = [...next.keys()].filter(id => !current.has(id)); const superseded = [...current.keys()].filter(id => !next.has(id));
    const ev = city.history.find(e => e.step === step);
    if (created.length || superseded.length) events.push({ step, created, superseded, byEvent: { selected: ev.selected, edgeIds: ev.edgeIds ?? [ev.edgeId], split: ev.split ?? null }, invalid: d.blocks.filter(b => b.validationStatus !== 'valid').map(b => ({ blockId: b.blockId, failed: Object.entries(b.validation.checks).filter(([, ok]) => !ok).map(([k]) => k) })) });
    for (const id of created) { next.get(id).createdAtStep = step; all.set(id, { ...next.get(id), createdAtStep: step, supersededAtStep: null }); }
    for (const id of superseded) all.get(id).supersededAtStep = step;
    for (const [id, b] of next) if (current.has(id)) b.createdAtStep = current.get(id).createdAtStep;
    current = next;
  }
  return { events, blocks: [...current.values()].sort((a, b) => a.createdAtStep - b.createdAtStep || a.blockId.localeCompare(b.blockId)), all: [...all.values()] };
}
