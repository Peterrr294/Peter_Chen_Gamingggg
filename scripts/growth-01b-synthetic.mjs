// GROWTH-01B synthetic connectivity cases (pure; imported by verify-growth-01b.mjs). Flat 1,024 m terrain, 4 m grid, with
// optional water rectangles; the real GraphBuilder, pruneShortComponents and planConnectivity under both policies.
import { GraphBuilder } from '../experiments/seed-terrain/NetworkGraph.js';
import { createSampler } from '../experiments/seed-terrain/NetworkGenerator.js';
import { planConnectivity, withConnectivityPolicy } from '../experiments/seed-terrain/TunnelPlanner.js';
import { NETWORK_COMMON } from '../experiments/seed-terrain/networkStrategies.js';

export function flatFields(water = []) {
  const segments = 256; const columns = 257; const spacing = 4; const size = 1024; const n = columns * columns;
  const grid = { segments, columns, rows: columns, spacing, size, originX: 0, originZ: 0 };
  const height = new Float32Array(n).fill(10); const slope = new Float32Array(n); const waterMask = new Uint8Array(n); const waterSurface = new Float32Array(n).fill(NaN);
  for (let i = 0; i < n; i += 1) { const x = (i % columns) * spacing - size / 2; const z = Math.floor(i / columns) * spacing - size / 2; if (water.some(w => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1)) { waterMask[i] = 1; height[i] = 8; waterSurface[i] = 9; } }
  return { grid, height, slope, waterMask, waterSurface };
}
const line = (b, pts) => b.edge(pts.map(([x, z]) => ({ x, z })), { kind: 'road', roadClass: 'lane', width: 6, source: 'synthetic' });

// Runs one case: main road + pieces; returns per-piece outcome (linked / kept / pruned) and the decisions.
export function runCase({ water = [], pieces, policy, prefer = [{ x: -400, z: -300 }] }) {
  const fields = flatFields(water); const sampler = createSampler(fields);
  const b = new GraphBuilder(fields.grid); b.heightAt = sampler.height;
  line(b, [[-400, -300], [400, -300]]);
  for (const p of pieces) line(b, p.points);
  b.pruneShortComponents(NETWORK_COMMON.minComponentLength);
  const keyOf = p => `${Math.round(p.points[0][0] * 100)}:${Math.round(p.points[0][1] * 100)}`;
  const t0 = performance.now();
  const plan = () => planConnectivity(b, sampler, 30, prefer);
  const r = policy === 'G01B' ? withConnectivityPolicy('G01B', plan) : plan();
  const ms = performance.now() - t0;
  const comps = b.components(k => k !== 'canal').sort((x, y) => y.length - x.length);
  const main = comps.find(c => c.nodes.some(id => { const n = b.nodes.get(id); return Math.hypot(n.x + 400, n.z + 300) < 2; }));
  const nodeAt = (x, z) => [...b.nodes.values()].find(n => Math.hypot(n.x - x, n.z - z) < 1e-6);
  const outcome = pieces.map(p => { const n = nodeAt(...p.points[0]); if (!n) return { name: p.name, result: 'pruned' }; return { name: p.name, result: main.nodes.includes(n.id) ? 'linked' : 'kept separate' }; });
  const connectors = [...b.edges.values()].filter(e => e.source !== 'synthetic');
  const wetConnector = connectors.some(e => e.points.some(q => fields.waterMask[sampler.indexAt(q.x, q.z)]));
  // cycle rank E − V + C: linking separate pieces never creates a loop
  const V = b.nodes.size; const E = b.edges.size; const C = comps.length;
  return { policy, outcome, decisions: r.decisions.map(d => ({ type: d.demand.type, side: d.demand.side ?? null, length: Math.round(d.demand.length ?? 0), pass: d.pass ?? 1, decision: d.decision, reason: d.reason, surface: d.surface?.reason ?? null, cross: d.surface?.cross ?? null, pruned: d.pruned ?? false })), connectors: connectors.map(e => ({ source: e.source, lengthM: Math.round(e.points.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - e.points[i].x, q.z - e.points[i].z), 0)) })), wetConnector, cycleRank: E - V + C, ms: +ms.toFixed(1), keyOf };
}

// Boundary pieces: vertical lanes 50 m above the main road, lengths 149 / 150 / 199 / 200 / 201 m.
export const boundaryPieces = [149, 150, 199, 200, 201].map((L, i) => ({ name: `${L} m`, points: [[-300 + i * 150, -250], [-300 + i * 150, -250 + L]] }));
// Water cases: one 200 m piece above a pond (land route around it) / above a full-width river (no land route).
export const pondCase = { water: [{ x0: -80, x1: 80, z0: -160, z1: -100 }], pieces: [{ name: 'piece behind pond', points: [[0, -40], [0, 160]] }] };
export const riverCase = { water: [{ x0: -600, x1: 600, z0: -160, z1: -100 }], pieces: [{ name: 'piece across river', points: [[0, -40], [0, 160]] }] };
