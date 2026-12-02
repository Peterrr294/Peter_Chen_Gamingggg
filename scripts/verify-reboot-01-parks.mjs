// REBOOT-01 park clearance probe (Node, no browser): founds all 12 city DNAs on seeds 6202 / 6203 / 6204 and checks that
// no parkDesign vertex or edge midpoint lies on any street / canal carriageway (segment distance < half width), on water
// (wetAt < 0) or outside its own plate, and that every park layer yOff stays in 0.19..0.22.
// Usage: .tools/node-v24.19.0-win-x64/node.exe scripts/verify-reboot-01-parks.mjs
import { World, placementCheck } from '../experiments/reboot-01/core/world.js';
import { GRID_N, wetAt } from '../experiments/reboot-01/core/terrain.js';

const ORDER = ['venice', 'santorini', 'amsterdam', 'lisbon', 'manhattan', 'chicago', 'paris', 'barcelona', 'tokyo', 'kyoto', 'fez', 'singapore'];
function foundAll(w) {
  for (const dna of ORDER) { let best = null;
    for (let gy = 1; gy < GRID_N - 1; gy++) for (let gx = 1; gx < GRID_N - 1; gx++) { const r = placementCheck(w.T, w.origins, dna, gx, gy); if (!r.ok) continue;
      const d = w.origins.length ? Math.min(...w.origins.map(o => Math.hypot(o.x - r.x, o.z - r.z))) : 0; const sc = -Math.abs(d - 800) + r.land * 40; if (!best || sc > best.sc) best = { gx, gy, sc }; }
    if (best) w.found(dna, best.gx, best.gy); }
}
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const B = 64; const key = (i, j) => i * 4096 + j;
let fail = false;
for (const seed of [6202, 6203, 6204]) {
  const w = new World(seed); foundAll(w);
  for (let round = 0; round < 6; round++) for (const o of w.origins) w.develop(o.x, o.z, { k: 6, radius: 1e9 });
  const roads = new Map(); // spatial hash of every committed street / canal segment in the world
  for (const b of w.committed.values()) for (const r of b.geo.streets ?? []) { const [ax, az, bx, bz, hw] = r;
    for (let i = Math.floor((Math.min(ax, bx) - hw) / B); i <= Math.floor((Math.max(ax, bx) + hw) / B); i++) for (let j = Math.floor((Math.min(az, bz) - hw) / B); j <= Math.floor((Math.max(az, bz) + hw) / B); j++) { const k = key(i, j); if (!roads.has(k)) roads.set(k, []); roads.get(k).push(r); } }
  let parks = 0, feats = 0, verts = 0, onRoad = 0, onWater = 0, offPlate = 0, badY = 0, minRoadGap = Infinity;
  for (const b of w.committed.values()) { const g = b.geo; if (!g.parkDesign?.length) continue; parks++;
    for (const f of g.parkDesign) { feats++; if (!(f.yOff >= 0.19 && f.yOff <= 0.22)) badY++;
      const pts = f.pts; for (let i = 0; i < pts.length; i += 2) { const j = (i + 2) % pts.length;
        for (const [x, z] of [[pts[i], pts[i + 1]], [(pts[i] + pts[j]) / 2, (pts[i + 1] + pts[j + 1]) / 2]]) { verts++;
          if (wetAt(w.T, x, z) < 0) onWater++;
          if (!g.plates.some(pl => pip(pl.p, x, z) && !(pl.holes ?? []).some(h => pip(h, x, z)))) offPlate++;
          for (const [ax, az, bx, bz, hw] of roads.get(key(Math.floor(x / B), Math.floor(z / B))) ?? []) { const d = segDist(x, z, ax, az, bx, bz) - hw; minRoadGap = Math.min(minRoadGap, d); if (d < 0) onRoad++; } } } } }
  const pass = parks > 0 && onRoad === 0 && onWater === 0 && offPlate === 0 && badY === 0; if (!pass) fail = true;
  console.log(`${pass ? 'PASS' : 'FAIL'} seed ${seed}: parks ${parks}, features ${feats}, vertices+midpoints ${verts}, onRoad ${onRoad}, onWater ${onWater}, offPlate ${offPlate}, yOff out of 0.19..0.22 ${badY}, min road gap ${minRoadGap.toFixed(2)} m`);
}
process.exit(fail ? 1 : 0);
