// A City of Cities — TWIN-06 frontier-based road continuation (opt-in, growth option `frontier`; saved per growth chunk).
//
// Root cause of the rectangular city edge: a growth chunk's generator (grid lattice over the whole square, organic lanes to
// random cells anywhere in it) builds roads up to all four sides, and blocks / parcels / buildings follow every road. So each
// committed chunk is urban up to sides that face ungrown land.
//
// This rule runs on the generated road network of a growth chunk (the existing generator's own roads, through the network
// builder's growth hook) before it is finalised. Roads grow from the chunk's real frontier connections, the inherited road
// entries (and cross-city gates), along the network: an edge is kept while its road distance from an entry is within a reach
// budget. Arterials reach further than local streets (road hierarchy); the budget varies with one world-coordinate noise field
// (seeded by the world seed), so some corridors cross the chunk and continue, some branch, some stop. Paths that join two
// entries are always kept (through-roads, cross-city joins). Terrain and water were already applied by the generator.
// Inputs are the chunk's own network, its saved entries and world coordinates: no neighbour, no growth order, no chunk id.
import { worldNoise } from './landUseNoise.js';

export const FRONTIER_RULES = Object.freeze({
  reachM: { grid: 800, organic: 900 }, // mean weighted road distance from the frontier a new chunk's streets reach, per road strategy (A)
  variation: 0.45, // ± share of the reach from the noise field (corridors that go far, others that stop early)
  noiseScaleM: 520, // m; correlation length of the reach variation
  classCost: { primary: 0.6, bridge: 0.6, secondary: 1, lane: 1.2 }, // road distance multiplier: arterials carry growth on, local streets stop sooner (A)
});

export function frontierRoads(builder, { entries, seed, keepSidePorts = false }, R = FRONTIER_RULES, strategy = 'grid') { // keepSidePorts: TWIN-07 (saved per chunk as frontierPorts)
  const roads = [...builder.edges.values()].filter(e => e.kind !== 'canal');
  const len = e => e.points.reduce((t, q, i) => (i ? t + Math.hypot(q.x - e.points[i - 1].x, q.z - e.points[i - 1].z) : 0), 0);
  const adj = new Map(); for (const e of roads) for (const [a, b] of [[e.from, e.to], [e.to, e.from]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push([b, e]); }
  const nodes = [...builder.nodes.values()];
  // Frontier connections: network nodes at the saved entry points (2 m tolerance).
  const seeds = [...new Set(entries.map(p => nodes.find(n => adj.has(n.id) && Math.hypot(n.x - p.x, n.z - p.z) < 2)?.id).filter(id => id !== undefined))];
  const record = { entries: entries.length, frontierNodes: seeds.length, edgesBefore: roads.length, removed: 0, keptThrough: 0 };
  if (!seeds.length) { record.note = 'no frontier node found: network kept unchanged'; return record; }
  const dijkstra = sources => { const dist = new Map(sources.map(s => [s, 0])); const prev = new Map(); const open = new Set(sources);
    while (open.size) { let u = null; for (const n of open) if (u === null || dist.get(n) < dist.get(u) || (dist.get(n) === dist.get(u) && n < u)) u = n; open.delete(u);
      for (const [v, e] of adj.get(u) ?? []) { const d = dist.get(u) + len(e) * (R.classCost[e.roadClass] ?? 1.5); if (!dist.has(v) || d < dist.get(v)) { dist.set(v, d); prev.set(v, [u, e]); open.add(v); } } }
    return { dist, prev }; };
  // Through-roads: the path between every pair of frontier nodes is kept.
  const through = new Set();
  for (let i = 0; i < seeds.length; i += 1) { const { dist, prev } = dijkstra([seeds[i]]); for (let j = i + 1; j < seeds.length; j += 1) { if (!dist.has(seeds[j])) continue; for (let n = seeds[j]; prev.has(n); n = prev.get(n)[0]) through.add(prev.get(n)[1].id); } }
  const { dist, prev } = dijkstra(seeds);
  // TWIN-07: future frontier ports. On every side where the generator built a road end, one corridor is kept: the end with the
  // best road class (then the shortest weighted road distance), joined by its shortest road path from the frontier. The city
  // can keep growing through each side by one street; everything else follows the reach budget below.
  const rank = { primary: 0, bridge: 0, secondary: 1, lane: 2 }; const seedSet = new Set(seeds); record.corridors = [];
  if (keepSidePorts) for (const side of ['minX', 'maxX', 'minZ', 'maxZ']) {
    const ends = nodes.filter(n => !seedSet.has(n.id) && dist.has(n.id) && builder.boundarySide(n.x, n.z) === side && (adj.get(n.id) ?? []).length === 1);
    if (!ends.length) continue;
    const cls = n => Math.min(...(adj.get(n.id) ?? []).map(([, e]) => rank[e.roadClass] ?? 2));
    const best = ends.sort((a, b) => cls(a) - cls(b) || dist.get(a.id) - dist.get(b.id) || a.id.localeCompare(b.id))[0];
    for (let n = best.id; prev.has(n); n = prev.get(n)[0]) through.add(prev.get(n)[1].id);
    record.corridors.push({ side, roadClass: Object.keys(rank).find(k => rank[k] === cls(best)), weightedM: Math.round(dist.get(best.id)) });
  }
  const reach = R.reachM[strategy] ?? R.reachM.grid;
  const budget = (x, z) => reach * (1 + R.variation * (2 * worldNoise(x, z, seed ^ 0x6f1d, R.noiseScaleM) - 1));
  const keep = new Set();
  for (const e of roads) {
    if (through.has(e.id)) { record.keptThrough += 1; keep.add(e.id); continue; }
    const a = dist.get(e.from); const b = dist.get(e.to); const near = Math.min(a ?? Infinity, b ?? Infinity); const m = e.points[Math.floor(e.points.length / 2)];
    if (near + len(e) * (R.classCost[e.roadClass] ?? 1.5) <= budget(m.x, m.z)) keep.add(e.id);
  }
  // The budget varies in space, so a kept edge can sit behind a removed one: keep only what stays joined to the frontier.
  const joined = new Set(); const stack = [...seeds]; const seen = new Set(seeds);
  while (stack.length) { const n = stack.pop(); for (const [v, e] of adj.get(n) ?? []) { if (!keep.has(e.id)) continue; joined.add(e.id); if (!seen.has(v)) { seen.add(v); stack.push(v); } } }
  for (const e of roads) if (!joined.has(e.id)) { builder.removeEdge(e.id); record.removed += 1; }
  record.edgesAfter = record.edgesBefore - record.removed;
  return record;
}
