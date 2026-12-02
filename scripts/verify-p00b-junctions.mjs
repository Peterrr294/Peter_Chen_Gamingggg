// A City of Cities — P00b-02b road intersection and loop closure: verification (Node part; --browser adds the viewer).
// Usage: node --max-old-space-size=8192 scripts/verify-p00b-junctions.mjs [--browser]   (do not edit sources while it runs)
import { access, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const I = await mod('experiments/p00b-road-front/intersections.js');
const { FIXTURES } = await mod('experiments/p00b-road-front/junctionFixtures.js');
const { gradeAudit, morphology } = await mod('experiments/p00b-road-front/metrics.js');
const { extractUrbanBlocks, planarFaces } = await mod('experiments/p01-road-to-plot/blockContract.js');
const out = { task: 'P00b-02b road intersection and loop closure', testedAt: new Date().toISOString(), node: process.version, rules: I.INTERSECTION_RULES, checks: [], fixtures: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const graphSig = c => JSON.stringify({ n: c.nodes.map(n => [n.id, n.x, n.z, n.y, [...n.edges]]), e: c.edges.map(e => [e.id, e.from, e.to, e.length, e.points.length, e.points.at(-1)]) });
const rank = c => I.cycleAnalysis(c, c.rootNodeId).cycleRank;

// ---------- Controlled fixtures (TEST ONLY) ----------
const run = (name, opts = {}) => { const f = FIXTURES[name](); Object.assign(f.city.options, opts); const before = { rank: rank(f.city), edges: f.city.edges.length, nodes: f.city.nodes.length, sig: graphSig(f.city), road0: JSON.stringify(f.city.edges[0].points), road0Length: f.city.edges[0].length }; const r = G.attemptRoad(f.city, f.from, f.dir, f.pick); const after = { rank: rank(f.city), edges: f.city.edges.length, nodes: f.city.nodes.length }; out.fixtures[name] = { note: f.note, before: { rank: before.rank, edges: before.edges }, after, pick: r.pick, candidates: r.candidates.map(c => ({ id: c.candidateId, kind: c.kind, status: c.status, reason: c.reason, junction: c.junction ?? null })), split: r.split, rolledBack: r.rolledBack ?? null, problems: I.graphProblems(f.city) }; return { f, r, before, after }; };
{ const { f, r, before, after } = run('tJunction'); const e0 = f.city.edges[0]; const J = f.city.nodes[r.split?.junctionNodeId];
  const kept = r.split && JSON.stringify([...e0.points.slice(0, -1), ...f.city.edges[r.split.newEdgeId].points.slice(1)]) === before.road0;
  check('A T-junction: road split A → J → B, J degree 3, three arms connected, road geometry and length unchanged', r.committed && r.pick.kind === 'junctionT' && J?.edges.length === 3 && kept && Math.abs(e0.length + f.city.edges[r.split.newEdgeId].length - before.road0Length) < 0.11 && !I.graphProblems(f.city).length, r.split ? `e0 → e0 + e${r.split.newEdgeId} at ${r.split.atM} m; J ${J.id} height ${J.y.toFixed(3)} m = road height (Δ ${r.pick.junction.heightDifferenceM} m); lengths ${r.split.lengthsAfter.join(' + ')} = ${r.split.lengthBefore} m` : JSON.stringify(r.pick.reason)); }
{ const { f, r } = run('crossJunction'); const J = f.city.nodes[r.split?.junctionNodeId]; const pairs = new Set(f.city.edges.map(e => [e.from, e.to].sort((a, b) => a - b).join('-')));
  check('B cross junction: four arms at J, no duplicate edge, grades within the limit', r.committed && r.pick.kind === 'junctionX' && J?.edges.length === 4 && pairs.size === f.city.edges.length && f.city.edges.every(e => e.maxGrade <= f.city.params.maxGrade), r.split ? `J degree ${J.edges.length}; ${f.city.edges.length} edges; max grade ${Math.max(...f.city.edges.map(e => e.maxGrade))}` : r.pick.reason); }
{ const { f, r, before, after } = run('loopClosure'); const cyc = r.edge ? I.cycleClosedBy(f.city, r.edge.id) : null;
  check('C loop closure (endpoint → road interior): cycle rank +1, graph connected, real junction', r.committed && before.rank === 0 && after.rank === 1 && I.cycleAnalysis(f.city, 0).components === 1 && cyc, cyc ? `rank ${before.rank} → ${after.rank}; cycle nodes ${cyc.nodes.join('-')} edges ${cyc.edges.map(e => `e${e}`).join(' ')}` : r.pick.reason); }
{ const { r, before, after } = run('differentElevation');
  check('D different elevation: no junction, no connection, reason grade-separated', !r.committed && r.candidates.every(c => c.status === 'rejected' && /^grade-separated/.test(c.reason)) && after.edges === before.edges && after.rank === before.rank, r.candidates.map(c => `${c.kind}: ${c.reason}`).join(' | ')); }
for (const [name, re] of [['shortPiece', /^invalid: new road piece/], ['duplicate', /^overlap/], ['nearTangent', /^invalid: near-tangent/], ['nearJunction', /^invalid: near existing junction/], ['degenerateSplit', /^invalid: degenerate split/]]) {
  const { r, before, after } = run(name);
  check(`E ${name}: refused safely with its own reason, graph unchanged`, !r.committed && r.candidates.some(c => re.test(c.reason ?? '')) && after.edges === before.edges && after.nodes === before.nodes, r.candidates.map(c => `${c.kind}: ${c.reason}`).join(' | '));
}
{ const f = FIXTURES.tJunction(); f.city.options.failAfterApply = true; const sig = graphSig(f.city); const storage = JSON.stringify([...f.city.storage.cells]); const r = G.attemptRoad(f.city, f.from, f.dir, f.pick);
  check('rollback: a junction transaction that fails after apply leaves the graph, the existing road and the storage exactly as before', !r.committed && r.rolledBack?.length && graphSig(f.city) === sig && JSON.stringify([...f.city.storage.cells]) === storage && f.city.history.length === 0, r.rolledBack?.join('; ')); }

// ---------- Real growth: before (crossing refused) / after (junctions) ----------
const SEEDS = [6201, 6202, 6203]; const BUDGET = 40;
const summarise = c => { const ev = c.history.filter(e => e.kind === 'growth'); const cands = ev.flatMap(e => e.candidates); const ca = I.cycleAnalysis(c, c.rootNodeId); const m = morphology(c); const g = gradeAudit(c);
  const rej = cands.filter(x => x.status === 'rejected').reduce((o, x) => { const k = x.reason.split(':')[0]; o[k] = (o[k] || 0) + 1; return o; }, {});
  const jc = cands.filter(x => x.junction); const faces = planarFaces({ nodes: c.nodes, edges: c.edges }).bounded.length;
  return { status: c.status, decisions: ev.length, committed: ev.filter(e => e.status === 'committed').length, lengthM: ca.lengthM, nodes: ca.nodes, edges: ca.edges, components: ca.components, cycleRank: ca.cycleRank, planarFaces: faces, junctions: ca.junctions, junctionsPerKm: ca.junctionsPerKm, deadEnds: ca.deadEnds, degree: ca.degree, rootReachableRatio: ca.rootReachableRatio, crossingRefusals: rej.crossing ?? 0, intersectionsEvaluated: jc.length, validJunctions: ev.filter(e => e.split).length, junctionCandidatesFeasible: jc.filter(x => x.status !== 'rejected').length, junctionRejections: jc.filter(x => x.status === 'rejected').reduce((o, x) => { const k = x.reason.split(':')[0]; o[k] = (o[k] || 0) + 1; return o; }, {}), loopJoins: c.edges.filter(e => e.kind === 'join').length, rejections: rej, maxGrade: g.maxRoadGrade, gradeAudit: g, problems: I.graphProblems(c), crossingsWithoutJunction: m.connectivity.crossings, axialCoherence: m.directional.axialCoherence, orthogonalCoherence: m.directional.orthogonalCoherence, ms: c.ms };
};
out.real = {};
for (const seed of SEEDS) {
  const before = G.simulate({ worldSeed: seed }, BUDGET); const after = G.simulate({ worldSeed: seed }, BUDGET, { junctions: true }); const ablation = G.simulate({ worldSeed: seed }, BUDGET, { junctions: true, junctionBonusShare: 0 }); const again = G.simulate({ worldSeed: seed }, BUDGET, { junctions: true });
  const firstSplit = after.history.find(e => e.split);
  const cyc = firstSplit ? I.cycleClosedBy(G.replayGraph(after, firstSplit.step), firstSplit.edgeId) : null;
  const rgBefore = firstSplit ? G.replayGraph(after, firstSplit.step - 1) : null; const rgAfter = firstSplit ? G.replayGraph(after, firstSplit.step) : null;
  const far = [...I.shortestPaths(after, after.rootNodeId)].sort((a, b) => b[1].dist - a[1].dist || a[0] - b[0])[0][0];
  const viaJunction = after.nodes.filter(n => n.edges.length >= 3).map(n => I.pathTo(I.shortestPaths(after, after.rootNodeId), n.id)).filter(Boolean).sort((a, b) => b.lengthM - a.lengthM)[0];
  out.real[seed] = {
    before: summarise(before), after: summarise(after), ablationNoJunctionBonus: summarise(ablation), deterministic: JSON.stringify(G.signatures(after)) === JSON.stringify(G.signatures(again)), signatures: { before: G.signatures(before), after: G.signatures(after) },
    firstJunctionEvent: firstSplit ? { step: firstSplit.step, selected: firstSplit.selected, split: firstSplit.split, closesCycle: cyc, edgesBefore: rgBefore.edges.length, edgesAfter: rgAfter.edges.length, splitEdgeBefore: rgBefore.edges.find(e => e.id === firstSplit.split.edgeId)?.to, splitEdgeAfter: rgAfter.edges.find(e => e.id === firstSplit.split.edgeId)?.to } : null,
    pathfinding: { rootNodeId: after.rootNodeId, farthestNode: far, path: I.pathTo(I.shortestPaths(after, after.rootNodeId), far), longestPathToAJunction: viaJunction },
    blockReadiness: (() => { const r = extractUrbanBlocks({ cityId: after.cityId, nodes: after.nodes, edges: after.edges }, after.env); return { graphCycles: r.graphCycles, planarFaces: r.planarFaces, blockCandidates: r.blocks.length, rejected: r.rejected.map(x => x.reason), stableRoadIds: after.edges.every((e, i) => e.id === i), junctionNodes: after.nodes.filter(n => n.edges.length >= 3).length, actualGeometry: after.edges.every(e => e.points.length >= 2), roadWidth: 'not stored (P01 assumption 12 / 8 m by order)', sourceGrowthEvents: after.edges.every(e => Number.isInteger(e.step)), cityId: after.cityId, elevation3D: after.edges.every(e => e.points.every(p => Number.isFinite(p.y))) }; })(),
  };
  const R = out.real[seed];
  console.log(`seed ${seed}: before rank ${R.before.cycleRank} / junctions ${R.before.junctions} / crossing refusals ${R.before.crossingRefusals}; after rank ${R.after.cycleRank} / junctions ${R.after.junctions} / valid splits ${R.after.validJunctions} / junction candidates ${R.after.intersectionsEvaluated} (${JSON.stringify(R.after.junctionRejections)}); ablation rank ${R.ablationNoJunctionBonus.cycleRank} splits ${R.ablationNoJunctionBonus.validJunctions}`);
}
for (const seed of SEEDS) {
  const R = out.real[seed];
  check(`${seed}: after — root-reachable 1, no graph problem, faces = cycle rank, grade ≤ 8 % at 0.5 m, deterministic`, R.after.rootReachableRatio === 1 && !R.after.problems.length && R.after.crossingsWithoutJunction === 0 && R.after.planarFaces === R.after.cycleRank && R.after.gradeAudit.violations === 0 && R.deterministic, `crossings without a junction ${R.after.crossingsWithoutJunction}; rank ${R.after.cycleRank}, faces ${R.after.planarFaces}, max grade ${R.after.maxGrade}, splits ${R.after.validJunctions}`);
  if (R.firstJunctionEvent) check(`${seed}: replay shows the split road before and after its junction step`, R.firstJunctionEvent.edgesAfter > R.firstJunctionEvent.edgesBefore && R.firstJunctionEvent.splitEdgeBefore !== R.firstJunctionEvent.splitEdgeAfter, `step ${R.firstJunctionEvent.step}: e${R.firstJunctionEvent.split.edgeId} ends at node ${R.firstJunctionEvent.splitEdgeBefore} before, at J ${R.firstJunctionEvent.splitEdgeAfter} after`);
}
// The 27-run matrix with junctions (same levels as P00b-02a).
out.matrix = [];
for (const seed of SEEDS) for (const P of [0.1, 0.5, 0.9]) for (const B of [0.1, 0.5, 0.9]) {
  const off = G.simulate({ worldSeed: seed, directionalPersistence: P, branchingTendency: B }, BUDGET); const on = G.simulate({ worldSeed: seed, directionalPersistence: P, branchingTendency: B }, BUDGET, { junctions: true });
  const a = I.cycleAnalysis(off, off.rootNodeId); const b = I.cycleAnalysis(on, on.rootNodeId);
  out.matrix.push({ id: `${seed}-P${P}-B${B}`, off: { cycleRank: a.cycleRank, junctionsPerKm: a.junctionsPerKm, deadEnds: a.deadEnds, crossingRefusals: on && off.history.flatMap(e => e.candidates ?? []).filter(x => x.reason?.startsWith('crossing')).length }, on: { cycleRank: b.cycleRank, junctionsPerKm: b.junctionsPerKm, deadEnds: b.deadEnds, splits: on.history.filter(e => e.split).length, problems: I.graphProblems(on).length, crossings: morphology(on).connectivity.crossings, root: b.rootReachableRatio, gradeViolations: gradeAudit(on).violations } });
}
const M = out.matrix; const sum = k => M.reduce((s, r) => s + k(r), 0);
check('27-run matrix with junctions: every run sound (root 1, 0 graph problems, 0 crossings without a junction, 0 grade violations)', M.every(r => r.on.root === 1 && !r.on.problems && !r.on.crossings && !r.on.gradeViolations), `splits ${sum(r => r.on.splits)} in 27 runs; cycle rank ${sum(r => r.off.cycleRank)} → ${sum(r => r.on.cycleRank)}; crossing refusals before ${sum(r => r.off.crossingRefusals)}`);
await writeFile(path.join(root, 'experiments/p00b-road-front/evidence/junctions.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} Node checks pass.`);
