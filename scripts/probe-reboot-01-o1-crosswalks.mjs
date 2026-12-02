// REBOOT-01-O1 probe: avenue crosswalks only at real intersections. Seed 6202, Manhattan on its best-land cell, 4 growth
// rounds; counts stripe ends in the real roadMesh output and checks each against the lattice topology. Usage: node scripts/probe-reboot-01-o1-crosswalks.mjs
import { World, placementCheck } from '../experiments/reboot-01/core/world.js';
import { GRID_N } from '../experiments/reboot-01/core/terrain.js';
import { roadMesh, MARK } from '../experiments/reboot-01/core/mesh.js';
import { C, edgeNodes, nodeSpokes } from '../experiments/reboot-01/core/plan.js';
const w = new World(6202); let best = null;
for (let gy = 1; gy < GRID_N - 1; gy++) for (let gx = 1; gx < GRID_N - 1; gx++) { const r = placementCheck(w.T, w.origins, 'manhattan', gx, gy); if (r.ok && (!best || r.land > best.land)) best = { gx, gy, land: r.land }; }
w.found('manhattan', best.gx, best.gy); for (let k = 0; k < 4; k++) w.develop(w.origins[0].x, w.origins[0].z, { k: 6, radius: 1e9 });
const F = w.F, at = n => w.frozenNodes.get(n) ?? [w.plan.nx[n], w.plan.nz[n]];
const links = []; for (const [e, fr] of w.frozenEdges) { const k = w.builtEdges.get(e)?.k ?? fr?.[0] ?? 0; if (!k) continue; const [a, b] = edgeNodes(F, e); const [ax, az] = at(a), [bx, bz] = at(b); links.push({ ax, az, bx, bz, k }); }
let ends = 0, painted = 0, paintedReal = 0, paintedMid = 0, realEnds = 0, realMissed = 0, oldPainted = 0;
for (const r of w.builtEdges.values()) { if (r.k !== C.AVENUE) continue;
  const [ax, az] = at(r.a), [bx, bz] = at(r.b); const l = Math.hypot(bx - ax, bz - az); const tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz, nz = tx;
  const m = roadMesh(w.T, [{ ...r, ax, az, bx, bz }], 0, links); const hw = Math.max(1.2, r.w / 2); const c1 = hw + MARK.padM + MARK.crossM;
  const end = [false, false];
  for (let i = 0; i < m.length; i += 8) { if (m[i + 6] < 2) continue; const px = m[i] - ax, pz = m[i + 2] - az; const s = px * tx + pz * tz, c = Math.abs(px * nx + pz * nz);
    if (c > MARK.lineW) { if (s < c1 + 0.01) end[0] = true; else if (s > l - c1 - 0.01) end[1] = true; } } // a stripe vertex (wider than the centreline)
  const dir = nodeSpokes(F, r.a).find(([e]) => e === r.e); // lattice direction (di, dj) of this edge
  [r.a, r.b].forEach((n, k) => { ends++; if (l >= 2 * c1 + 2) oldPainted++;
    // independent topology test: a built or frozen-planned non-canal spoke at the node whose lattice direction is perpendicular
    const real = nodeSpokes(F, n).some(([e, di, dj]) => { const kk = w.builtEdges.get(e)?.k ?? w.frozenEdges.get(e)?.[0] ?? 0; return e !== r.e && di * dir[1] + dj * dir[2] === 0 && kk && kk !== C.CANAL; });
    if (real) realEnds++; if (end[k]) { painted++; if (real) paintedReal++; else paintedMid++; } else if (real) realMissed++; });
}
const res = { city: best, avenueEnds: ends, oldRuleCrosswalkEnds: oldPainted, crosswalkEnds: painted, atRealIntersection: paintedReal, midBlock: paintedMid, realIntersectionEnds: realEnds, realWithoutCrosswalk: realMissed };
console.log(JSON.stringify(res)); if (res.midBlock !== 0 || res.realWithoutCrosswalk !== 0) process.exit(1);
