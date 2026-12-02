// A City of Cities — GROWTH-01A temporary network debug data (pure; read-only on the world).
// Used only when the page is opened with ?debug=network. Nothing here changes generation, validation or the state hash.
//   regionNetwork   road graph components of one committed region (union-find over its road edges), each marked
//                   root-reached or not with the integrity gate's own cityRoot reach
//   unmatchedPorts  road ports on an edge shared with a committed same-city region that no recorded join uses
//   refusalPieces   the non-root components of a refused candidate (captured before the adapter removes it)
import { cityRoot } from '../city-of-cities/NetworkIntegrity.js';

const SIDES = { minX: [-1, 0, 'maxX'], maxX: [1, 0, 'minX'], minZ: [0, -1, 'maxZ'], maxZ: [0, 1, 'minZ'] };
const flat = pts => { const a = new Float32Array(pts.length * 2); pts.forEach((q, i) => { a[2 * i] = q.x; a[2 * i + 1] = q.z; }); return a; };

// Per road edge (index into network.edges, canals = -1): component index; per component: root-reached, length.
export function regionNetwork(chunkId, network, reach) {
  const parent = new Map(); const find = a => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
  const add = a => { if (!parent.has(a)) parent.set(a, a); };
  for (const e of network.edges) if (e.kind !== 'canal') { add(e.from); add(e.to); const a = find(e.from); const b = find(e.to); if (a !== b) parent.set(Math.max(a, b), Math.min(a, b)); }
  const index = new Map(); const comps = [];
  const edgeComp = network.edges.map(e => {
    if (e.kind === 'canal') return -1;
    const r = find(e.from); if (!index.has(r)) { index.set(r, comps.length); comps.push({ root: false, lengthM: 0 }); }
    const i = index.get(r); comps[i].lengthM += e.length; if (reach.has(`${chunkId}:${e.from}`)) comps[i].root = true; return i;
  });
  return { edgeComp, comps: comps.map(c => ({ root: c.root, lengthM: Math.round(c.lengthM) })) };
}

export function unmatchedPorts(world, chunk) {
  const joined = new Set(world.growth.history.flatMap(e => [...(e.connections ?? []), ...(e.neighbourConnections ?? [])]).flatMap(l => [`${l.parent.chunkId}:${l.parent.nodeId}`, `${l.child.chunkId}:${l.child.nodeId}`]));
  const out = []; const size = world.chunkSize; const cx = chunk.worldCoordinate.gx * size; const cz = chunk.worldCoordinate.gy * size;
  for (const [side, [dx, dz]] of Object.entries(SIDES)) {
    const nb = world.chunkAt(chunk.worldCoordinate.gx + dx, chunk.worldCoordinate.gy + dz);
    if (!nb?.outputs || nb.cityId !== chunk.cityId) continue;
    for (const p of chunk.outputs.ports[side]) if (p.type === 'road' && !joined.has(`${chunk.chunkId}:${p.nodeId}`)) {
      const pt = side.endsWith('X') ? { x: cx + (side === 'minX' ? -size / 2 : size / 2), z: p.position } : { x: p.position, z: cz + (side === 'minZ' ? -size / 2 : size / 2) };
      out.push({ side, neighbour: nb.chunkId, x: pt.x, z: pt.z });
    }
  }
  return out;
}

// Every committed region of the city: components (with root flag) and unmatched ports.
export function worldNetworkDebug(world, layersOf, cityId) {
  const { reach } = cityRoot(world, cityId); const regions = {};
  for (const c of world.chunks.values()) if (c.cityId === cityId && c.outputs && layersOf(c.chunkId)) regions[c.chunkId] = { ...regionNetwork(c.chunkId, layersOf(c.chunkId).city.network, reach), unmatched: unmatchedPorts(world, c) };
  return regions;
}

// Non-root pieces of a refused candidate, from the integrity record the adapter returned and the generated network.
export function refusalPieces(built, integrity) {
  if (!integrity?.components?.length) return null;
  const net = built.layers.city.network; const byNode = new Map();
  const roads = net.edges.filter(e => e.kind !== 'canal');
  const parent = new Map(); const find = a => { while (parent.get(a) !== a) a = parent.get(a); return a; }; const add = a => { if (!parent.has(a)) parent.set(a, a); };
  for (const e of roads) { add(e.from); add(e.to); const a = find(e.from); const b = find(e.to); if (a !== b) parent.set(Math.max(a, b), Math.min(a, b)); }
  for (const e of roads) { const r = find(e.from); if (!byNode.has(r)) byNode.set(r, []); byNode.get(r).push(e); }
  return integrity.components.map(c => {
    const smallest = Number(c.componentId.split(':n')[1]); const edges = byNode.get(find(smallest)) ?? [];
    return { componentId: c.componentId, class: c.class, lengthM: c.lengthM, reason: c.reason, lines: edges.map(e => flat(e.points)) };
  });
}
