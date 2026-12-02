// A City of Cities — P01-01a CONTROLLED GEOMETRY FIXTURES (TEST ONLY; never a growth result).
// waterLoop: a square road loop around the first small lake near the seed 6202 origin (search rule below), so a block
// encloses real water from the continuous environment. Roads are hand-placed; profiles follow the ground.
import { createEnvironment } from '../p00b-road-front/environment.js';
import { chooseOrigin, roadWidthOf } from '../p00b-road-front/roadGrowth.js';
import { roadProfile } from '../p00b-road-front/gradeEvaluator.js';

const env = createEnvironment(6202);
const O = chooseOrigin(env).site;

export function graphFixture(id, label, corners, { order = 0 } = {}) {
  const nodes = corners.map(([x, z], i) => ({ id: i, x, z, y: env.elevation(x, z) }));
  const edges = corners.map((_, i) => { const a = nodes[i]; const b = nodes[(i + 1) % nodes.length]; return { id: i, from: a.id, to: b.id, order, width: roadWidthOf(order), step: null, kind: 'fixture', length: Math.hypot(b.x - a.x, b.z - a.z), points: roadProfile(env, a, b, 1).map(({ x, z, y }) => ({ x, z, y })) }; });
  return { cityId: `fixture-${id}`, label, source: 'controlled geometry fixture', nodes, edges, env };
}

// Search: 20 m grid within 4 km of the origin; water components of 15–700 cells (narrow rivers break into 1-cell pieces at this grid and fail the dry-sides test) not touching the search edge; the first
// (by distance to the origin, then position) whose surrounding square (40 m margin) has dry, non-crossing sides.
export function waterLoopFixture() {
  const step = 20; const R = 4000; const n = Math.round((2 * R) / step); const wet = new Uint8Array((n + 1) * (n + 1));
  for (let i = 0; i <= n; i += 1) for (let j = 0; j <= n; j += 1) wet[i * (n + 1) + j] = env.point(O.x - R + j * step, O.z - R + i * step).water ? 1 : 0;
  const seen = new Uint8Array(wet.length); const comps = [];
  for (let k = 0; k < wet.length; k += 1) {
    if (!wet[k] || seen[k]) continue; const cells = []; const st = [k]; seen[k] = 1; let edge = false;
    while (st.length) { const c = st.pop(); cells.push(c); const i = Math.floor(c / (n + 1)); const j = c % (n + 1); if (i === 0 || j === 0 || i === n || j === n) edge = true; for (const m of [i > 0 ? c - n - 1 : -1, i < n ? c + n + 1 : -1, j > 0 ? c - 1 : -1, j < n ? c + 1 : -1]) if (m >= 0 && wet[m] && !seen[m]) { seen[m] = 1; st.push(m); } }
    if (!edge && cells.length >= 15 && cells.length <= 700) { const xs = cells.map(c => O.x - R + (c % (n + 1)) * step); const zs = cells.map(c => O.z - R + Math.floor(c / (n + 1)) * step); comps.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), cells: cells.length, d: Math.hypot((Math.min(...xs) + Math.max(...xs)) / 2 - O.x, (Math.min(...zs) + Math.max(...zs)) / 2 - O.z) }); }
  }
  comps.sort((a, b) => a.d - b.d || a.x0 - b.x0 || a.z0 - b.z0);
  for (const c of comps) {
    const m = 40; const corners = [[c.x0 - m, c.z0 - m], [c.x1 + m, c.z0 - m], [c.x1 + m, c.z1 + m], [c.x0 - m, c.z1 + m]];
    const dry = corners.every((p, i) => { const q = corners[(i + 1) % 4]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 0; s <= L; s += 2) { const t = s / L; if (env.point(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t).water) return false; } return true; });
    if (dry) return { ...graphFixture('water-loop', `square road loop around a lake of about ${c.cells * step * step} m² (20 m search grid), 40 m margin`, corners), lake: c };
  }
  return null;
}
