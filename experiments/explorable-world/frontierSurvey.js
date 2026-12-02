// A City of Cities — EXPLORE-01 frontier survey (pure; runs in the page's worker). Render data only, never World State.
//
// What the player can "see from the edge" of a frontier region before growing it: the same continuous terrain function the
// generators sample (p00b-road-front/environment.js), at 16 m, and which land the city's connected roads could reach
// without crossing water. Reach starts at the shared edge, at the parent's road ports that reach the city root (the
// integrity gate's root analysis); land not reached that way is "beyond water". Nothing here decides growth.
import { cityRoot } from '../city-of-cities/NetworkIntegrity.js';
import { EXPLORE } from './ExplorationSession.js';

const N = 64; // 64 × 64 cells of 16 m

export function surveyRegion(session, option) {
  const w = session.world; const size = w.chunkSize; const step = size / N; const env = session.env;
  const ox = option.gx * size - size / 2; const oz = option.gy * size - size / 2;
  const n1 = N + 1; const elevation = new Float32Array(n1 * n1); const water = new Uint8Array(n1 * n1);
  for (let j = 0; j <= N; j += 1) for (let i = 0; i <= N; i += 1) { const f = env.waterField(ox + i * step, oz + j * step); elevation[j * n1 + i] = f.elevation; water[j * n1 + i] = f.phi < 0 ? 1 : 0; }
  const parent = w.chunks.get(option.parentChunkId); const dx = option.gx - parent.worldCoordinate.gx; const dz = option.gy - parent.worldCoordinate.gy;
  const side = dx === 1 ? 'maxX' : dx === -1 ? 'minX' : dz === 1 ? 'maxZ' : 'minZ';
  const reachSet = cityRoot(w, EXPLORE.origin).reach;
  const ports = (parent.outputs.ports[side] ?? []).filter(p => p.type === 'road' && reachSet.has(`${parent.chunkId}:${p.nodeId}`));
  // Seed cells: the edge cells of this region at the connected ports (the edge facing the parent).
  const reach = new Uint8Array(n1 * n1); const stack = [];
  for (const p of ports) {
    const t = side.endsWith('X') ? Math.round((p.position - oz) / step) : Math.round((p.position - ox) / step);
    const i = side === 'minX' ? N : side === 'maxX' ? 0 : t; const j = side === 'minZ' ? N : side === 'maxZ' ? 0 : t;
    const k = Math.max(0, Math.min(N, j)) * n1 + Math.max(0, Math.min(N, i)); if (!water[k] && !reach[k]) { reach[k] = 1; stack.push(k); }
  }
  while (stack.length) { const k = stack.pop(); const i = k % n1; const j = Math.floor(k / n1); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a; const jj = j + b; if (ii < 0 || jj < 0 || ii > N || jj > N) continue; const q = jj * n1 + ii; if (!reach[q] && !water[q]) { reach[q] = 1; stack.push(q); } } }
  let wet = 0; let reached = 0; for (let k = 0; k < n1 * n1; k += 1) { if (water[k]) wet += 1; else if (reach[k]) reached += 1; }
  const landCells = n1 * n1 - wet;
  return { gx: option.gx, gy: option.gy, n: N, step, origin: { x: ox, z: oz }, elevation, water, reach, connectedPorts: ports.length,
    stats: { waterShare: +(wet / (n1 * n1)).toFixed(3), landBeyondWaterShare: landCells ? +((landCells - reached) / landCells).toFixed(3) : 0 } };
}
