// REBOOT-01-D1 probe: found each listed city alone on one seed, grow it, and print its spatial signature.
// Usage: node scripts/probe-reboot-01-dna.mjs [seed] [city,city,...]
import { World, placementCheck } from '../experiments/reboot-01/core/world.js';
import { blockMesh } from '../experiments/reboot-01/core/mesh.js';
import { CLASS_NAME, C } from '../experiments/reboot-01/core/plan.js';
import { GRID_N } from '../experiments/reboot-01/core/terrain.js';
import { writeFileSync } from 'node:fs';
const seed = +(process.argv[2] ?? 6202);
const cities = (process.argv[3] ?? 'chicago,santorini,kyoto,amsterdam,barcelona').split(',');
const q = (a, k) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(k * s.length))].toFixed(1); };
const polyArea = p => { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(s) / 2; };
const rows = {};
for (const dna of cities) {
  const w = new World(seed); const mid = GRID_N / 2; let pick = null;
  for (let gy = 1; gy <= GRID_N - 2; gy++) for (let gx = 1; gx <= GRID_N - 2; gx++) { const c = placementCheck(w.T, [], dna, gx, gy); if (!c.ok) continue; const d = Math.hypot(gx - mid, gy - mid); if (!pick || d < pick.d) pick = { gx, gy, d, x: c.x, z: c.z }; }
  if (!pick) { rows[dna] = { error: 'no valid placement' }; continue; }
  const f = w.found(dna, pick.gx, pick.gy); for (let s = 0; s < 12; s++) w.develop(pick.x, pick.z, { radius: 900 });
  const hs = [], lots = [], foot = [], ms = []; let trees = 0, towers = 0, courts = 0;
  for (const b of w.committed.values()) {
    const lotH = new Map(); // building height per lot = its tallest part (a tower, or a podium that kept the full height)
    for (const p of b.geo.parts) { lotH.set(p.lot, Math.max(lotH.get(p.lot) ?? 0, p.y1 - p.y0)); if (p.role === 'tower') towers++; if (p.role !== 'tower') { foot.push(p.area); courts += p.holes.length; } }
    hs.push(...lotH.values());
    for (const p of b.geo.parcels) lots.push(polyArea(p)); trees += b.geo.trees.length;
    const t = performance.now(); blockMesh(w.T, b.geo); ms.push(performance.now() - t);
  }
  const roads = {}; for (const r of w.builtEdges.values()) roads[CLASS_NAME[r.k]] = (roads[CLASS_NAME[r.k]] ?? 0) + 1;
  const plannedCanals = [...w.plan.cls].filter(k => k === C.CANAL).length;
  rows[dna] = { cell: [pick.gx, pick.gy], foundBlocks: f.blocks.length, blocks: w.committed.size, buildings: hs.length, towers, heightP50: q(hs, 0.5), heightMax: q(hs, 1), lotM2P50: q(lots, 0.5), footprintM2P50: q(foot, 0.5), courts, trees, builtEdges: roads, canalsPlanned: plannedCanals, meshMsP50: q(ms, 0.5), hash: w.stateHash() };
}
console.table(Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, { ...v, builtEdges: JSON.stringify(v.builtEdges) }])));
writeFileSync('experiments/reboot-01/evidence/reboot-01-d1-probe.json', JSON.stringify({ task: 'REBOOT-01-D1', seed, rows }, null, 1));
