// A City of Cities — P00b-02a morphological metrics of a grown road network (pure data; reads the graph and history).
// Only real graph structure counts: a junction is a node with degree ≥ 3, a cycle is an independent graph cycle.
// Road direction is axial (0° and 180° are the same road direction).
import { GRADE_RULES, verifyRoad } from './gradeEvaluator.js';

const r3 = v => Math.round(v * 1000) / 1000;
const r1 = v => Math.round(v * 10) / 10;
const DEG = Math.PI / 180;
const axial = (a, b) => (((Math.atan2(b.z - a.z, b.x - a.x) / DEG) % 180) + 180) % 180;
const angleDiff = (a, b) => { const d = Math.abs((((a - b) % 360) + 360) % 360); return d > 180 ? 360 - d : d; };
const tally = l => l.reduce((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {});
const BINS = 12; // 15° axial bins

export function morphology(city) {
  const { nodes, edges } = city; const lengthM = edges.reduce((s, e) => s + e.length, 0); const km = lengthM / 1000;
  // A. Directional coherence (length-weighted, axial).
  const hist = new Array(BINS).fill(0); let c2 = 0; let s2 = 0; let c4 = 0; let s4 = 0;
  for (const e of edges) { const t = axial(nodes[e.from], nodes[e.to]); hist[Math.min(BINS - 1, Math.floor(t / (180 / BINS)))] += e.length; c2 += e.length * Math.cos(2 * t * DEG); s2 += e.length * Math.sin(2 * t * DEG); c4 += e.length * Math.cos(4 * t * DEG); s4 += e.length * Math.sin(4 * t * DEG); }
  const p = hist.map(h => (lengthM ? h / lengthM : 0)); const entropy = -p.filter(x => x > 0).reduce((s, x) => s + x * Math.log(x), 0) / Math.log(BINS);
  // Turning at degree-2 nodes (deflection from straight), and parent-to-child direction change per committed decision.
  const turns = []; for (const n of nodes) if (n.edges.length === 2) { const [a, b] = n.edges.map(id => edges[id]).map(e => nodes[e.from === n.id ? e.to : e.from]); const d1 = Math.atan2(a.z - n.z, a.x - n.x) / DEG; const d2 = Math.atan2(b.z - n.z, b.x - n.x) / DEG; turns.push(180 - angleDiff(d1, d2)); }
  const changes = { tip: [], side: [], arm: [] }; const turnCause = { straight: 0, forcedByConstraint: 0, chosenByTerrainScore: 0, chosenOtherwise: 0 };
  for (const ev of city.history.filter(x => x.kind === 'growth' && x.status === 'committed')) {
    const f = ev.frontsBefore.find(x => x.frontId === ev.sourceFrontId); const c = ev.candidates.find(x => x.candidateId === ev.selected);
    if (!f || !c || c.kind === 'join') continue;
    const dev = f.kind === 'side' ? Math.min(angleDiff(c.proposedDirection, f.direction + 90), angleDiff(c.proposedDirection, f.direction - 90)) : angleDiff(c.proposedDirection, f.direction);
    changes[f.kind].push(dev);
    if (f.kind !== 'tip') continue;
    const straight = ev.candidates.find(x => x.candidateId === `cand:${ev.step}:${f.frontId}:0`);
    if (dev < 1e-6) turnCause.straight += 1;
    else if (!straight || straight.status === 'rejected') turnCause.forcedByConstraint += 1;
    else if (straight.terms && c.terms && straight.terms.terrainCost > c.terms.terrainCost) turnCause.chosenByTerrainScore += 1;
    else turnCause.chosenOtherwise += 1;
  }
  // B. Junctions, C. cycles, F. connectivity and integrity.
  const deg = nodes.map(n => n.edges.length); const degree = tally(deg.map(d => (d >= 4 ? '4+' : String(d))));
  const junctions = deg.filter(d => d >= 3).length; const deadEnds = deg.filter(d => d === 1).length;
  const seen = new Set(); let components = 0;
  for (const n of nodes) { if (seen.has(n.id) || !n.edges.length) continue; components += 1; const st = [n.id]; seen.add(n.id); while (st.length) { const x = st.pop(); for (const id of nodes[x].edges) { const e = edges[id]; const y = e.from === x ? e.to : e.from; if (!seen.has(y)) { seen.add(y); st.push(y); } } } }
  const usedNodes = nodes.filter(n => n.edges.length).length;
  const pairs = new Set(); let duplicates = 0; let selfLoops = 0; for (const e of edges) { if (e.from === e.to) selfLoops += 1; const k = [e.from, e.to].sort((a, b) => a - b).join('-'); if (pairs.has(k)) duplicates += 1; pairs.add(k); }
  const o = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x); let crossings = 0;
  for (let i = 0; i < edges.length; i += 1) for (let j = i + 1; j < edges.length; j += 1) { const A = edges[i]; const B = edges[j]; if ([A.from, A.to].some(n => n === B.from || n === B.to)) continue; const [a, b, c, d] = [nodes[A.from], nodes[A.to], nodes[B.from], nodes[B.to]]; if (o(a, b, c) * o(a, b, d) < -1e-6 && o(c, d, a) * o(c, d, b) < -1e-6) crossings += 1; }
  // D. Growth performance, E. environment.
  const growth = city.history.filter(x => x.kind === 'growth'); const cands = growth.flatMap(x => x.candidates);
  const feasible = cands.filter(c => c.status !== 'rejected');
  const rejections = tally(cands.filter(c => c.status === 'rejected').map(c => c.reason.split(':')[0]));
  const gradeHist = tally(edges.map(e => `${Math.min(7, Math.floor(e.maxGrade * 100))}`)); // max grade per road, 1 % bins (7 = 7–8 %)
  const committedCost = growth.filter(x => x.status === 'committed').map(x => x.candidates.find(c => c.candidateId === x.selected)?.terms?.terrainCost).filter(v => v !== undefined);
  const xs = nodes.map(n => n.x); const zs = nodes.map(n => n.z);
  const mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  return {
    directional: { orientationHistogram: p.map(r3), angularEntropy: r3(entropy), axialCoherence: r3(lengthM ? Math.hypot(c2, s2) / lengthM : 0), orthogonalCoherence: r3(lengthM ? Math.hypot(c4, s4) / lengthM : 0), meanTurnAtStraightNodesDeg: r1(mean(turns) ?? 0), turnsDeg: turns.map(r1), parentChildChangeDeg: { tip: r1(mean(changes.tip) ?? 0), side: r1(mean(changes.side) ?? 0), arm: r1(mean(changes.arm) ?? 0), counts: { tip: changes.tip.length, side: changes.side.length, arm: changes.arm.length } }, tipTurnCause: turnCause },
    junctions: { degree, junctions, deadEnds, junctionsPerKm: r3(km ? junctions / km : 0), deadEndsPerKm: r3(km ? deadEnds / km : 0) },
    cycles: { edges: edges.length, nodes: usedNodes, components, cycleRank: edges.length - usedNodes + components, joins: edges.filter(e => e.kind === 'join').length, duplicates, selfLoops },
    growth: { decisions: growth.length, committed: growth.filter(x => x.status === 'committed').length, acceptanceRate: r3(growth.length ? growth.filter(x => x.status === 'committed').length / growth.length : 0), stalled: city.status === 'stalled', stalledAtStep: city.status === 'stalled' ? city.step : null, activeFronts: city.fronts.length, candidates: cands.length, feasible: feasible.length, meanCandidateCost: r3(mean(feasible.map(c => c.terms?.terrainCost).filter(v => v !== undefined)) ?? 0), rejections, lengthM: r1(lengthM), extentM: r1(Math.max(...xs) - Math.min(...xs) + Math.max(...zs) - Math.min(...zs)) / 2 },
    environment: { maxGrade: r3(Math.max(0, ...edges.map(e => e.maxGrade))), gradeHistogramPct: gradeHist, waterRejections: rejections.water ?? 0, gradeRejections: rejections.grade ?? 0, committedTerrainCost: { mean: r3(mean(committedCost) ?? 0), max: r3(Math.max(0, ...committedCost)) } },
    connectivity: { crossings },
  };
}

// Independent grade verification of every committed road at GRADE_RULES.verifySpacingM (and at 1 m).
export function gradeAudit(city) {
  const per = city.edges.map(e => { const prof = e.points.map(p => ({ s: Math.hypot(p.x - e.points[0].x, p.z - e.points[0].z), y: p.y })); const a = city.nodes[e.from]; const b = city.nodes[e.to]; return { fine: verifyRoad(city.env, a, b, prof, GRADE_RULES.verifySpacingM), metre: verifyRoad(city.env, a, b, prof, 1) }; });
  const max = k => r3(Math.max(0, ...per.map(x => x.fine[k])));
  return { verifySpacingM: GRADE_RULES.verifySpacingM, maxRoadGrade: max('maxRoadGrade'), maxGroundGrade: max('maxGroundGrade'), maxGroundGrade1m: r3(Math.max(0, ...per.map(x => x.metre.maxGroundGrade))), maxContactM: max('maxContactM'), wetSamples: per.reduce((s, x) => s + x.fine.wetSamples, 0), violations: per.filter(x => x.fine.maxRoadGrade > city.params.maxGrade + 1e-9 || x.fine.maxGroundGrade > city.params.maxGrade + 1e-9 || x.metre.maxGroundGrade > city.params.maxGrade + 1e-9).length, roads: per.length };
}
