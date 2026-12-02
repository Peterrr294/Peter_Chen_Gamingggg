// A City of Cities — P02-02a factor isolation (pure data; Node and browser).
//   attribution(seed)   Test 2 fixed block (parcel DNA only) + network DNA one parameter at a time (Chicago base)
//   metricsRows(runOf)  the six paired runs as one table (network from morphology(), fabric from fabricMetrics())
import { replayGraph, simulate } from '../p00b-road-front/roadGrowth.js';
import { morphology } from '../p00b-road-front/metrics.js';
import { blockLedger } from '../p01-road-to-plot/urbanBlocks.js';
import { HARD, PROFILES, fabricMetrics, growCity } from './cityDNA.js';

const SEEDS = [6201, 6202, 6203];
const r3 = v => Math.round(v * 1000) / 1000;
const mean = l => l.reduce((a, b) => a + b, 0) / l.length;

// Test 2: the largest block ever recorded on the seed under the neutral (default) network, at the step that created it.
export function fixedBlock(seed = 6202) {
  const city = simulate({ worldSeed: seed }, HARD.budget, { junctions: true }); const L = blockLedger(city);
  const block = [...L.all].sort((a, b) => b.buildableArea - a.buildableArea)[0];
  return { block, graph: { cityId: city.cityId, rootNodeId: city.rootNodeId, nodes: city.nodes, edges: replayGraph(city, block.createdAtStep).edges }, env: city.env };
}

export function networkRow(label, list) {
  const ms = list.map(r => morphology(r.city));
  return { label, km: r3(mean(ms.map(m => m.growth.lengthM)) / 1000), entropy: r3(mean(ms.map(m => m.directional.angularEntropy))), orth: r3(mean(ms.map(m => m.directional.orthogonalCoherence))), tip: r3(mean(ms.map(m => m.directional.parentChildChangeDeg.tip))), jkm: r3(mean(ms.map(m => m.junctions.junctionsPerKm))), rank: r3(mean(ms.map(m => m.cycles.cycleRank))), extent: Math.round(mean(ms.map(m => m.growth.extentM))) };
}
// Network DNA one parameter at a time: Chicago base; each run switches one network parameter to the Fez value.
export function swaps() {
  const C = PROFILES.chicago; const F = PROFILES.fez; const rows = [networkRow('Chicago (all four Chicago values)', SEEDS.map(s => growCity(C, s, HARD.budget, { fabric: false })))];
  for (const k of Object.keys(C.network)) { const dna = { ...C, id: `swap-${k}`, network: { ...C.network, [k]: F.network[k] } }; rows.push(networkRow(`Chicago, ${k} → ${F.network[k]}`, SEEDS.map(s => growCity(dna, s, HARD.budget, { fabric: false })))); }
  rows.push(networkRow('Fez (all four Fez values)', SEEDS.map(s => growCity(F, s, HARD.budget, { fabric: false }))));
  return rows;
}
export async function attribution(seed = 6202) { return { fixed: fixedBlock(seed), parcelRuns: {}, swaps: swaps() }; }

export function metricsRows(runOf) {
  const rows = [];
  for (const seed of SEEDS) for (const dna of ['chicago', 'fez']) {
    const run = runOf(dna, seed); const m = morphology(run.city); const f = fabricMetrics(run); const decisions = m.growth.decisions || 1;
    rows.push({ seed, dna, entropy: m.directional.angularEntropy, orth: m.directional.orthogonalCoherence, tip: m.directional.parentChildChangeDeg.tip, jkm: m.junctions.junctionsPerKm, rank: m.cycles.cycleRank, deadEnds: m.junctions.deadEnds, lengthKm: r3(m.growth.lengthM / 1000), extent: m.growth.extentM, blocks: f.blocks.valid, blockMedian: Math.round(f.blocks.areaMedian), compactness: f.blocks.compactnessMean, parcels: f.parcels.valid, parcelMedian: Math.round(f.parcels.areaMedian), frontage: r3(f.parcels.frontageMedian), depth: f.parcels.depthMedian, irregularity: f.parcels.irregularity, unallocated: f.parcels.unallocatedShare, perDecisionKm: r3(m.growth.lengthM / 1000 / decisions), gradeRej: r3((m.environment.gradeRejections ?? 0) / decisions), waterRej: r3((m.environment.waterRejections ?? 0) / decisions), maxGrade: m.environment.maxGrade, stalled: m.growth.stalled });
  }
  return rows;
}
