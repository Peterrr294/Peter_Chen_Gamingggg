// CITY-01 encounter detection (pure, read-only). Derived from the committed world state only; detection never generates.
// Levels are separate facts, not one enum: influence can overlap while territories are apart, territories can touch
// without a road, and a road join counts only when a core-to-core path exists in the combined road graph.
import { chunkComponents } from '../city-of-cities/NetworkIntegrity.js';
import { CELL_M } from './composerConfig.js';

export const ENCOUNTER = Object.freeze({ overlapW: 0.2, portMatchM: 30, edgeWaterBarrier: 0.8 });
const SIDES = [[1, 0, 'maxX', 'minX'], [-1, 0, 'minX', 'maxX'], [0, 1, 'maxZ', 'minZ'], [0, -1, 'minZ', 'maxZ']];
const key = (c, n) => `${c}:${n}`;

function allJoins(w) {
  const out = [];
  for (const e of w.growth.history) for (const [kind, list] of [['parent', e.connections], ['neighbour', e.neighbourConnections], ['crossCity', e.crossCityConnections]]) for (const l of list ?? []) out.push({ ...l, kind, step: e.step });
  return out;
}
// Combined road graph of every committed region plus every recorded join (same semantics as cityGraph, all cities).
export function worldPath(w, cityA, cityB) {
  const adj = new Map(); const add = (a, b) => { for (const n of [a, b]) if (!adj.has(n)) adj.set(n, []); adj.get(a).push(b); adj.get(b).push(a); };
  for (const c of w.chunks.values()) if (c.outputs) for (const [f, t] of c.outputs.roadGraph) add(key(c.chunkId, f), key(c.chunkId, t));
  for (const l of allJoins(w)) if (adj.has(key(l.parent.chunkId, l.parent.nodeId)) && adj.has(key(l.child.chunkId, l.child.nodeId))) add(key(l.parent.chunkId, l.parent.nodeId), key(l.child.chunkId, l.child.nodeId));
  const coreA = w.chunks.get(w.cities.get(cityA).originChunkId); const coreB = w.cities.get(cityB).originChunkId;
  const comps = coreA?.outputs ? chunkComponents(coreA.chunkId, coreA.outputs.roadGraph) : [];
  if (!comps.length) return { reachable: false, chunks: [] };
  const root = [...comps].sort((a, b) => b.lengthM - a.lengthM || a.nodes[0] - b.nodes[0])[0];
  const prev = new Map(); const queue = root.nodes.map(n => key(coreA.chunkId, n)); queue.forEach(n => prev.set(n, null)); let hit = null;
  for (let i = 0; i < queue.length && !hit; i++) for (const m of adj.get(queue[i]) ?? []) if (!prev.has(m)) { prev.set(m, queue[i]); if (m.startsWith(`${coreB}:`)) { hit = m; break; } queue.push(m); }
  if (!hit) return { reachable: false, chunks: [], reached: prev.size };
  const route = []; for (let n = hit; n; n = prev.get(n)) route.unshift(n);
  return { reachable: true, nodes: route.length, chunks: [...new Set(route.map(n => n.split(':')[0]))], reached: prev.size };
}

export function encounterState(session) {
  const w = session.growth.world; const field = session.field; const cities = [...w.cities.keys()].sort(); const pairs = [];
  const chunks = [...w.chunks.values()].filter(c => c.outputs);
  for (let i = 0; i < cities.length; i++) for (let j = i + 1; j < cities.length; j++) {
    const A = cities[i], B = cities[j]; const pa = field.sources.find(s => s.dna === A).prototype; const pb = field.sources.find(s => s.dna === B).prototype;
    // 1. influence overlap inside committed regions (5 x 5 samples per region)
    let overlap = 0; const overlapChunks = [];
    for (const c of chunks) { let m = 0; for (let u = 0; u < 5; u++) for (let v = 0; v < 5; v++) { const ws = field.at(c.worldOrigin.x - CELL_M / 2 + (u + .5) * CELL_M / 5, c.worldOrigin.z - CELL_M / 2 + (v + .5) * CELL_M / 5).weights; m = Math.max(m, Math.min(ws[pa], ws[pb])); } overlap = Math.max(overlap, m); if (m >= ENCOUNTER.overlapW) overlapChunks.push(c.chunkId); }
    // 2-4. shared region edges between the two territories
    const edges = [];
    for (const a of chunks.filter(c => c.cityId === A)) for (const [dx, dz, sideA, sideB] of SIDES) {
      const b = w.chunkAt(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dz); if (!b?.outputs || b.cityId !== B) continue;
      const ra = (a.outputs.ports[sideA] ?? []).filter(p => p.type === 'road'); const rb = (b.outputs.ports[sideB] ?? []).filter(p => p.type === 'road');
      const potential = ra.flatMap(p => rb.filter(q => Math.abs(p.position - q.position) <= ENCOUNTER.portMatchM).map(q => ({ a: p.position, b: q.position, gapM: +Math.abs(p.position - q.position).toFixed(1) })));
      const probe = w.probe(a.worldCoordinate.gx, a.worldCoordinate.gy).edges[sideA];
      edges.push({ a: a.chunkId, b: b.chunkId, sideA, sideB, blocksA: a.outputs.boundaryBlocks?.[sideA]?.count ?? 0, blocksB: b.outputs.boundaryBlocks?.[sideB]?.count ?? 0, roadEndsA: ra.length, roadEndsB: rb.length, potential, waterShare: probe?.waterShare ?? null, barrier: (probe?.waterShare ?? 0) >= ENCOUNTER.edgeWaterBarrier });
    }
    // 5. recorded joins between the two territories, and a core-to-core path through the combined road graph
    const cityOf = id => w.chunks.get(id)?.cityId;
    const joins = allJoins(w).filter(l => new Set([cityOf(l.parent.chunkId), cityOf(l.child.chunkId)]).size === 2 && [A, B].includes(cityOf(l.parent.chunkId)) && [A, B].includes(cityOf(l.child.chunkId)));
    const path = edges.length ? worldPath(w, A, B) : { reachable: false, chunks: [] };
    const levels = {
      influenceOverlap: overlap >= ENCOUNTER.overlapW, adjacentTerritory: edges.length > 0, adjacentBlocks: edges.some(e => e.blocksA > 0 && e.blocksB > 0),
      potentialConnection: edges.some(e => e.potential.length > 0), verifiedConnection: joins.length > 0 && path.reachable, terrainSeparated: edges.length > 0 && edges.every(e => e.barrier),
    };
    pairs.push({ pair: [A, B], levels, overlap: +overlap.toFixed(3), overlapChunks, edges, joins: joins.map(l => ({ kind: l.kind, step: l.step, parent: l.parent, child: l.child, connectionId: l.connectionId })), path });
  }
  return pairs;
}
export const levelOf = l => l.verifiedConnection ? 'verified road connection' : l.terrainSeparated ? 'terrain-separated' : l.potentialConnection ? 'potential road connection' : l.adjacentBlocks ? 'adjacent urban blocks' : l.adjacentTerritory ? 'adjacent territory' : l.influenceOverlap ? 'influence overlap' : 'apart';
