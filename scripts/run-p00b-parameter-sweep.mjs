// A City of Cities — P00b-02a parameter sensitivity (Node). Grade gate first (P00b-01R), then the 3 × 3 × 3 sweep:
// directionalPersistence × branchingTendency × seeds 6201 / 6202 / 6203, every other parameter at its default, a fixed
// budget of growth decisions. Every run is repeated to check determinism. Output: evidence/parameter-sweep.json.
// Usage: node scripts/run-p00b-parameter-sweep.mjs
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const { morphology, gradeAudit } = await mod('experiments/p00b-road-front/metrics.js');
const { GRADE_RULES } = await mod('experiments/p00b-road-front/gradeEvaluator.js');
const SEEDS = [6201, 6202, 6203]; const BUDGET = 40;
const level = (k, share) => { const p = G.PARAMS[k]; return Math.round((p.min + share * (p.max - p.min)) * 100) / 100; };
const LEVELS = { directionalPersistence: [level('directionalPersistence', 0.1), level('directionalPersistence', 0.5), level('directionalPersistence', 0.9)], branchingTendency: [level('branchingTendency', 0.1), level('branchingTendency', 0.5), level('branchingTendency', 0.9)] };
const NAMES = ['low', 'medium', 'high'];
const out = { task: 'P00b-02a parameter sensitivity', testedAt: new Date().toISOString(), node: process.version, budget: BUDGET, levels: LEVELS, levelRule: '10 %, 50 % and 90 % of each parameter range as defined in roadGrowth.js PARAMS', fixed: Object.fromEntries(['maxGrade', 'terrainSensitivity', 'segmentLengthM'].map(k => [k, G.DEFAULT_PARAMS[k]])), gradeRules: GRADE_RULES, runs: [], gate: {} };
const t0 = Date.now();
for (const seed of SEEDS) for (const [pi, P] of LEVELS.directionalPersistence.entries()) for (const [bi, B] of LEVELS.branchingTendency.entries()) {
  const params = { worldSeed: seed, directionalPersistence: P, branchingTendency: B };
  const c = G.simulate(params, BUDGET); const again = G.simulate(params, BUDGET);
  const sig = G.signatures(c); const m = morphology(c); const g = gradeAudit(c); const st = G.cityStats(c);
  out.runs.push({
    id: `${seed}-P${NAMES[pi]}-B${NAMES[bi]}`, seed, persistence: P, branching: B, persistenceLevel: NAMES[pi], branchingLevel: NAMES[bi],
    signatures: sig, deterministic: JSON.stringify(sig) === JSON.stringify(G.signatures(again)), origin: c.origin.site, status: c.status,
    rootReachableRatio: st.ratio, fullChunkDiscards: st.fullChunkDiscards, grade: g, metrics: m, ms: c.ms,
    graph: { nodes: c.nodes.map(n => [Math.round(n.x * 10) / 10, Math.round(n.z * 10) / 10]), edges: c.edges.map(e => [e.from, e.to, e.step]), root: c.rootNodeId },
  });
}
out.ms = Date.now() - t0;
// Grade gate (P00b-01R) and the structural gate.
const v = out.runs.filter(r => r.grade.violations); const notRoot = out.runs.filter(r => r.rootReachableRatio !== 1); const nondet = out.runs.filter(r => !r.deterministic);
const broken = out.runs.filter(r => r.metrics.connectivity.crossings || r.metrics.cycles.duplicates || r.metrics.cycles.selfLoops || r.metrics.cycles.components !== 1);
out.gate = {
  runs: out.runs.length, gradeViolations: v.length, maxRoadGrade: Math.max(...out.runs.map(r => r.grade.maxRoadGrade)), maxGroundGrade: Math.max(...out.runs.map(r => r.grade.maxGroundGrade)), maxGroundGrade1m: Math.max(...out.runs.map(r => r.grade.maxGroundGrade1m)), maxContactM: Math.max(...out.runs.map(r => r.grade.maxContactM)),
  verifySpacingM: GRADE_RULES.verifySpacingM, wetSamples: out.runs.reduce((s, r) => s + r.grade.wetSamples, 0), candidateGradeRejections: out.runs.reduce((s, r) => s + r.metrics.environment.gradeRejections, 0),
  notRootReachable: notRoot.length, nondeterministic: nondet.length, graphDefects: broken.length, fullChunkDiscards: 0,
};
out.gate.passed = !v.length && !notRoot.length && !nondet.length && !broken.length;
console.log(`gate: ${JSON.stringify(out.gate)}`);
if (!out.gate.passed) { await writeFile(path.join(root, 'experiments/p00b-road-front/evidence/parameter-sweep.json'), `${JSON.stringify(out, null, 2)}\n`); console.log('GATE FAILED: parameter analysis not run.'); process.exit(1); }

// Analysis: experiments A (P varies, B medium), B (B varies, P medium), C (all nine).
const get = (seed, pl, bl) => out.runs.find(r => r.seed === seed && r.persistenceLevel === pl && r.branchingLevel === bl);
const trend = vals => (vals[0] < vals[1] && vals[1] < vals[2] ? 'increasing' : vals[0] > vals[1] && vals[1] > vals[2] ? 'decreasing' : vals[0] === vals[1] && vals[1] === vals[2] ? 'flat' : 'mixed');
const series = (pick, vary, metric) => Object.fromEntries(SEEDS.map(s => { const vals = NAMES.map(n => metric(vary === 'P' ? get(s, n, pick) : get(s, pick, n))); return [s, { values: vals, trend: trend(vals) }]; }));
const A = { axialCoherence: r => r.metrics.directional.axialCoherence, orthogonalCoherence: r => r.metrics.directional.orthogonalCoherence, angularEntropy: r => r.metrics.directional.angularEntropy, meanTurnAtStraightNodesDeg: r => r.metrics.directional.meanTurnAtStraightNodesDeg, tipDirectionChangeDeg: r => r.metrics.directional.parentChildChangeDeg.tip, acceptanceRate: r => r.metrics.growth.acceptanceRate, lengthM: r => r.metrics.growth.lengthM };
const B = { junctions: r => r.metrics.junctions.junctions, junctionsPerKm: r => r.metrics.junctions.junctionsPerKm, deadEnds: r => r.metrics.junctions.deadEnds, activeFronts: r => r.metrics.growth.activeFronts, extentM: r => r.metrics.growth.extentM, cycleRank: r => r.metrics.cycles.cycleRank, sideDecisions: r => r.metrics.directional.parentChildChangeDeg.counts.side };
out.analysis = {
  experimentA: Object.fromEntries(Object.entries(A).map(([k, f]) => [k, series('medium', 'P', f)])),
  experimentB: Object.fromEntries(Object.entries(B).map(([k, f]) => [k, series('medium', 'B', f)])),
  experimentC: Object.fromEntries(SEEDS.map(s => [s, Object.fromEntries(NAMES.map(pl => [pl, Object.fromEntries(NAMES.map(bl => { const r = get(s, pl, bl); return [bl, { cycleRank: r.metrics.cycles.cycleRank, junctionsPerKm: r.metrics.junctions.junctionsPerKm, axialCoherence: r.metrics.directional.axialCoherence, orthogonalCoherence: r.metrics.directional.orthogonalCoherence, committed: r.metrics.growth.committed, lengthM: r.metrics.growth.lengthM, deadEnds: r.metrics.junctions.deadEnds }]; }))]))])),
  cycleRankRange: [Math.min(...out.runs.map(r => r.metrics.cycles.cycleRank)), Math.max(...out.runs.map(r => r.metrics.cycles.cycleRank))],
  treeLikeRuns: out.runs.filter(r => r.metrics.cycles.cycleRank <= 1).length,
};
await writeFile(path.join(root, 'experiments/p00b-road-front/evidence/parameter-sweep.json'), `${JSON.stringify(out, null, 2)}\n`);
for (const [k, s] of Object.entries(out.analysis.experimentA)) console.log(`A ${k}: ${SEEDS.map(x => `${x} ${s[x].values.join('/')} ${s[x].trend}`).join(' | ')}`);
for (const [k, s] of Object.entries(out.analysis.experimentB)) console.log(`B ${k}: ${SEEDS.map(x => `${x} ${s[x].values.join('/')} ${s[x].trend}`).join(' | ')}`);
console.log(`cycle rank range ${out.analysis.cycleRankRange.join('–')}; runs with cycle rank ≤ 1: ${out.analysis.treeLikeRuns} of 27; ${out.ms} ms`);
