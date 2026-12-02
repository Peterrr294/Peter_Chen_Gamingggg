// A City of Cities — R00 comparison data (pure data; Node and browser): legacy network strategies vs P-Series
// road-front growth on the SAME continuous terrain, in the SAME 1024 m window. Diagnostic only; no generator changed.
//   legacy    legacyChunkOnEnv (unchanged chain, DNA chicagoGrid / fezOrganicCore / veniceWaterNetwork)
//   P-Series  growCity (P02-02a profiles chicago / fez, 40 decisions); no Venice profile exists
// Measured with one rule set for both: roads clipped to the window, axial orientation (12 bins, length-weighted),
// grade along the ground every 2 m over 10 m runs (legacy roads are laid on the ground; bridges excluded).
import { chooseOrigin } from '../p00b-road-front/roadGrowth.js';
import { createEnvironment } from '../p00b-road-front/environment.js';
import { PROFILES, growCity } from '../p02-city-dna/cityDNA.js';
import { legacyChunkOnEnv } from './legacyOnEnv.js';

export const CASES = Object.freeze([
  { city: 'Chicago', legacyDna: 'chicagoGrid', profile: 'chicago', site: 'origin' },
  { city: 'Fez', legacyDna: 'fezOrganicCore', profile: 'fez', site: 'origin' },
  { city: 'Venice', legacyDna: 'veniceWaterNetwork', profile: null, site: 'water' },
]);
const HALF = 512; const r3 = v => Math.round(v * 1000) / 1000;

// Venice window: the nearest lattice point (512 m steps within 4 km of the origin) whose window is 15-50 % water.
export function waterSite(env, o) {
  const pts = []; for (let i = -8; i <= 8; i += 1) for (let j = -8; j <= 8; j += 1) pts.push({ x: o.x + i * 512, z: o.z + j * 512 });
  pts.sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z) || a.x - b.x || a.z - b.z);
  for (const p of pts) { let w = 0; let n = 0; for (let x = -HALF + 16; x < HALF; x += 32) for (let z = -HALF + 16; z < HALF; z += 32) { n += 1; if (env.point(p.x + x, p.z + z).water) w += 1; } if (w / n >= 0.15 && w / n <= 0.5) return { ...p, waterShare: r3(w / n) }; }
  return null;
}
// Clip a segment to the window (Liang-Barsky).
function clip(a, b, c) {
  let t0 = 0; let t1 = 1; const dx = b.x - a.x; const dz = b.z - a.z;
  for (const [p, q] of [[-dx, a.x - (c.x - HALF)], [dx, c.x + HALF - a.x], [-dz, a.z - (c.z - HALF)], [dz, c.z + HALF - a.z]]) { if (p === 0) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); }
  return t0 < t1 ? [{ x: a.x + t0 * dx, z: a.z + t0 * dz }, { x: a.x + t1 * dx, z: a.z + t1 * dz }] : null;
}
// Metrics of a list of road polylines { points, kind, roadClass, width } inside the window around c.
export function measure(roads, env, c) {
  const hist = new Array(12).fill(0); let len = 0; let c4 = 0; let s4 = 0; let steep = 0; let maxGrade = 0; const classes = {};
  for (const r of roads) for (let i = 1; i < r.points.length; i += 1) {
    const s = clip(r.points[i - 1], r.points[i], c); if (!s) continue; const L = Math.hypot(s[1].x - s[0].x, s[1].z - s[0].z); if (L < 1e-6) continue;
    len += L; const t = ((((Math.atan2(s[1].z - s[0].z, s[1].x - s[0].x) * 180) / Math.PI) % 180) + 180) % 180; hist[Math.min(11, Math.floor(t / 15))] += L; c4 += L * Math.cos((4 * t * Math.PI) / 180); s4 += L * Math.sin((4 * t * Math.PI) / 180);
    classes[`${r.roadClass ?? r.kind}`] = (classes[`${r.roadClass ?? r.kind}`] ?? 0) + L;
    if (r.kind === 'bridge') continue;
    const n = Math.max(1, Math.floor(L / 2)); const h = Array.from({ length: n + 1 }, (_, k) => env.elevation(s[0].x + ((s[1].x - s[0].x) * k) / n, s[0].z + ((s[1].z - s[0].z) * k) / n)); const step = L / n; const w = Math.max(1, Math.round(10 / step));
    for (let k = w; k <= n; k += 1) { const g = Math.abs(h[k] - h[k - w]) / (w * step); maxGrade = Math.max(maxGrade, g); if (g > 0.08) steep += step; }
  }
  const p = hist.map(x => (len ? x / len : 0)); const entropy = -p.filter(x => x > 0).reduce((a, x) => a + x * Math.log(x), 0) / Math.log(12);
  return { roadKm: r3(len / 1000), entropy: r3(entropy), orthogonal: r3(len ? Math.hypot(c4, s4) / len : 0), maxGrade: r3(maxGrade), shareAbove8pct: r3(len ? steep / len : 0), classesKm: Object.fromEntries(Object.entries(classes).map(([k, v]) => [k, r3(v / 1000)])) };
}

export function runComparison(worldSeed) {
  const env = createEnvironment(worldSeed); const o = chooseOrigin(env).site; const out = { worldSeed, origin: { x: o.x, z: o.z }, cases: [] };
  for (const k of CASES) {
    const centre = k.site === 'origin' ? { x: o.x, z: o.z } : waterSite(env, o);
    if (!centre) { out.cases.push({ ...k, centre: null, legacy: null, pseries: null, note: 'no window with 15-50 % water within 4 km' }); continue; }
    const L = legacyChunkOnEnv(worldSeed, { x: centre.x, z: centre.z }, k.legacyDna); const net = L.city.network;
    const legacyRoads = net.edges.map(e => ({ points: e.points, kind: e.kind, roadClass: e.roadClass, width: e.width }));
    const legacy = { ...measure(legacyRoads, env, centre), edges: net.edges.length, strategy: net.strategy, components: net.components?.length ?? null, unresolvedCrossings: Array.isArray(net.unresolvedCrossings) ? net.unresolvedCrossings.length : net.unresolvedCrossings ?? null, blocks: L.city.blocks.blocks.length, parcels: L.city.parcels.parcels.length, buildings: L.city.buildings.buildings.length, widths: [...new Set(net.edges.map(e => e.width))].sort((a, b) => a - b) };
    let pseries = null; let run = null;
    if (k.profile) { run = growCity(PROFILES[k.profile], worldSeed); const pr = run.city.edges.map(e => ({ points: [run.city.nodes[e.from], run.city.nodes[e.to]], kind: 'road', roadClass: `order ${Math.min(e.order, 1) ? '≥1' : '0'}`, width: e.width })); pseries = { ...measure(pr, env, centre), edges: run.city.edges.length, blocks: run.blocks.blocks.length, parcels: run.parcels.parcels.length, buildings: 'Pending (P02-01a)', widths: [...new Set(run.city.edges.map(e => e.width))].sort((a, b) => a - b) }; }
    out.cases.push({ ...k, centre, legacy, pseries, legacyRun: L, pseriesRun: run, note: k.profile ? null : 'No Venice profile in the P-Series: straight road segments refuse water; canals, quays and bridges cannot be expressed' });
  }
  return out;
}
