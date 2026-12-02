// REBOOT-01-G2 Node verification (no browser): Class 06 <= 33 deg slope gate on a synthetic steep terrain and on seed
// 6202, plus the behaviour-first AgentSystem on a real Chicago + Venice + Santorini world (graph, FSM, perception, budget).
// Usage: .tools/node-v24.19.0-win-x64/node.exe scripts/verify-reboot-01-g2.mjs
import { World, placementCheck } from '../experiments/reboot-01/core/world.js';
import { scatterSites, surfaceSlope, SCATTER, SCATTER_STRIDE } from '../experiments/reboot-01/core/mesh.js';
import { blockZone } from '../experiments/reboot-01/core/zoning.js';
import { GRID_N } from '../experiments/reboot-01/core/terrain.js';
import { AgentSystem, STATE } from '../experiments/reboot-01/agents.js';
import { C } from '../experiments/reboot-01/core/plan.js';
import { writeFileSync } from 'node:fs';

const out = { task: 'REBOOT-01-G2 Node verification', testedAt: new Date().toISOString(), node: process.version, checks: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text} ${JSON.stringify(detail)}`); };

// ---------- 1. synthetic steep terrain: west half a 50 deg ramp, east half a 10 deg ramp, all land ----------
{
  const n = 257, step = 4; const height = new Float32Array(n * n), wet = new Float32Array(n * n).fill(500);
  const t50 = Math.tan(50 * Math.PI / 180), t10 = Math.tan(10 * Math.PI / 180); const mid = (n - 1) * step / 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * step; height[j * n + i] = x < mid ? (mid - x) * t50 + mid * t10 : (x - mid) * t10 + mid * t10; }
  // a lake strip along z = 0 so the coastal-rock branch is exercised too (wet < 0 within 40 m of the edge)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) wet[j * n + i] = j * step - 40;
  const T = { n, step, height, wet };
  const s = scatterSites(T, 11); const st = s.stats; let max = 0, west = 0, east = 0, recomputedBad = 0;
  for (let b = 0; b < s.sites.length; b += SCATTER_STRIDE) { const x = s.sites[b], z = s.sites[b + 2]; max = Math.max(max, s.sites[b + 9]); if (x < mid - 8) west++; else if (x > mid + 8) east++; if (surfaceSlope(T, x, z)[2] > SCATTER.maxSlopeDeg) recomputedBad++; }
  const [, , dW] = surfaceSlope(T, mid / 2, 400), [, , dE] = surfaceSlope(T, mid * 1.5, 400);
  check('g2-scatter-synthetic-gate', `synthetic 50/10 deg ramps: no site on ground steeper than ${SCATTER.maxSlopeDeg} deg, the 50 deg half is empty, the 10 deg half is populated`,
    recomputedBad === 0 && max <= SCATTER.maxSlopeDeg && west === 0 && east > 50 && st.rejectedSlope > 0 && Math.abs(dW - 50) < 0.5 && Math.abs(dE - 10) < 0.5,
    { measuredWestDeg: +dW.toFixed(2), measuredEastDeg: +dE.toFixed(2), sites: s.sites.length / SCATTER_STRIDE, west, east, maxSiteDeg: +max.toFixed(2), rejectedSlope: st.rejectedSlope, rocks: st.rocks, bushes: st.bushes });
  const again = scatterSites(T, 11).sites; check('g2-scatter-deterministic', 'same terrain and seed give an identical site buffer', again.length === s.sites.length && again.every((v, i) => v === s.sites[i]), { n: again.length });
}

// ---------- 2. seed 6202 + Chicago / Venice / Santorini world ----------
const seed = 6202; const w = new World(seed);
{
  const s = scatterSites(w.T, seed); let max = 0, bad = 0; for (let b = 0; b < s.sites.length; b += SCATTER_STRIDE) { max = Math.max(max, s.sites[b + 9]); if (surfaceSlope(w.T, s.sites[b], s.sites[b + 2])[2] > SCATTER.maxSlopeDeg) bad++; }
  check('g2-scatter-6202-gate', 'seed 6202: every scattered rock / bush sits on <= 33 deg ground (recomputed per site); reports how many candidates the gate rejected', bad === 0 && max <= SCATTER.maxSlopeDeg && s.sites.length > 0, { ...s.stats, sites: s.sites.length / SCATTER_STRIDE, maxSiteDeg: +max.toFixed(2) });
}
function place(dna) { let best = null; for (let gy = 1; gy < GRID_N - 1; gy++) for (let gx = 1; gx < GRID_N - 1; gx++) { const r = placementCheck(w.T, w.origins, dna, gx, gy); if (!r.ok) continue; const d = w.origins.length ? Math.min(...w.origins.map(o => Math.hypot(o.x - r.x, o.z - r.z))) : 0; const sc = -Math.abs(d - 700) + r.land * 50; if (!best || sc > best.sc) best = { gx, gy, sc }; } return best; }
const A = new AgentSystem(w.T, seed); const feed = r => { A.addBlocks(r.blocks.map(b => ({ cx: b.cx, cz: b.cz, type: b.type, zone: blockZone(w.plan, w.origins, w.plan.blocks.get(b.key) ?? b, w.seed) }))); A.addRoads(r.roads.map(e => [e.ax, e.az, e.bx, e.bz, e.k, e.w])); };
const founded = [];
for (const dna of ['chicago', 'venice', 'santorini']) { const p = place(dna); if (!p) continue; const r = w.found(dna, p.gx, p.gy); if (r.accepted) { founded.push({ dna, gx: p.gx, gy: p.gy }); feed(r); } }
for (let i = 0; i < 24 && w.frontier.size; i++) { const o = w.origins[i % w.origins.length]; const r = w.develop(o.x, o.z, { k: 6, radius: 1e9 }); if (r.accepted) feed(r); }
check('g2-three-cities', 'Chicago, Venice and Santorini are founded on seed 6202', founded.length === 3, founded);
// run 180 simulated seconds at 60 Hz
const hist = new Set(); let maxOffEdge = 0; for (let f = 0; f < 10800; f++) { A.step(1 / 60); for (const a of A.agents) { hist.add(a.state); const E = A.edges[a.e]; if (a.s < -1e-6 || a.s > E.len + 1e-6) maxOffEdge++; if (!E.m[a.mode]) maxOffEdge++; } }
const S = A.stats(); const canalEdges = A.edges.filter(e => e.k === C.CANAL).length;
check('g2-agents-graph', 'agents live on the built street / canal graph: every agent on an edge its mode may use, inside the edge, population <= cap', S.total > 50 && S.total <= 300 && maxOffEdge === 0 && S.nodes > 0, { total: S.total, nodes: S.nodes, edges: S.edges, canalEdges, violations: maxOffEdge });
check('g2-agents-fsm', 'the FSM visits COMMUTE, PLAZA_GATHER, WANDER and CANAL_CRUISE; commuters arrive at commercial / civic hubs', [STATE.COMMUTE, STATE.GATHER, STATE.WANDER, STATE.CANAL].every(s => hist.has(s)) && S.arrivals > 0 && S.hubs > 0, { visited: [...hist].sort(), states: S.states, arrivals: S.arrivals, hubs: S.hubs, by: { pedestrian: S.pedestrian, vehicle: S.vehicle, boat: S.boat } });
check('g2-agents-perception', 'perception produces follow / junction / bridge yields and most agents keep moving', ['follow', 'junction', 'bridge'].every(k => S.yieldBy[k] > 0) && S.yields === Object.values(S.yieldBy).reduce((total, n) => total + n, 0) && S.moving > S.total / 2, { yields: S.yields, yieldBy: S.yieldBy, moving: S.moving, yieldingNow: S.yieldingNow });
check('g2-agents-budget', 'one AgentSystem.step stays below 1 ms (p95, Node)', S.stepMs.p95 < 1, S.stepMs);
const pass = out.checks.filter(c => c.pass).length; out.summary = `${pass}/${out.checks.length}`; console.log(`\n${out.summary} checks passed`);
writeFileSync('experiments/reboot-01/evidence/verify-reboot-01-g2.json', JSON.stringify(out, null, 1)); process.exit(pass === out.checks.length ? 0 : 1);
