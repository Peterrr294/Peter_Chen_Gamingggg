// A City of Cities — P02-02a Behavioral City DNA (pure data; Node and browser).
//
// One contract, one engine. A City DNA is a set of behavioural preferences handed to the shared generators:
//   network  → P00b road-front growth (createCity / growStep, junctions on)      — the engine's own public parameters
//   parcel   → P01-02a frontage-based parcels (generateParcels via parcelLedger) — the generator's own public parameters
//   building → Pending (P02-01a not implemented)
//   feedback → Pending (P02-01b not implemented)
// Hard constraints (HARD) are shared by every DNA and cannot be set by a profile. No generator reads the DNA name:
// growCity() passes only numbers to the same functions for every profile.
import { PARAMS, createCity, growStep, replayGraph } from '../p00b-road-front/roadGrowth.js';
import { blockLedger } from '../p01-road-to-plot/urbanBlocks.js';
import { PARCEL_PARAMS, parcelLedger } from '../p01-road-to-plot/parcels.js';

export const DNA_CONTRACT = Object.freeze({
  network: { fields: ['directionalPersistence', 'branchingTendency', 'segmentLengthM', 'terrainSensitivity'], generator: 'P00b roadGrowth.js (junctions on)', status: 'implemented' },
  parcel: { fields: ['preferredFrontageM', 'preferredDepthM', 'irregularity'], generator: 'P01-02a parcels.js', status: 'implemented' },
  building: { fields: ['preferredCoverageRatio', 'setbackPreference', 'heightVariation'], generator: null, status: 'Pending (P02-01a not implemented)' },
  feedback: { fields: ['developmentFeedbackStrength'], generator: null, status: 'Pending (P02-01b not implemented)' },
});
// Shared hard constraints and run conditions (same for every DNA; a profile cannot override them).
export const HARD = Object.freeze({ maxGrade: 0.08, junctions: true, minParcelAreaM2: 90, budget: 40 });

// Exploratory profiles. Status: Hypothesis (not calibrated against real cities). Each value names its evidence.
export const PROFILES = Object.freeze({
  chicago: {
    id: 'chicago', label: 'Chicago (exploratory)', status: 'Hypothesis',
    network: { directionalPersistence: 0.9, branchingTendency: 0.5, segmentLengthM: 160, terrainSensitivity: 0.4 },
    parcel: { preferredFrontageM: 20, preferredDepthM: 40, irregularity: 0 },
    building: null, feedback: null,
    evidence: {
      directionalPersistence: 'P00b-02a: P 0.9 gave the highest orthogonal coherence (3 of 3 seeds) and the smallest tip turns',
      branchingTendency: 'P00b-02a: B 0.5 already gives loops (rank 8-10); B 0.9 lowered axis order on 2 of 3 seeds',
      segmentLengthM: 'Hypothesis: longer straight runs (not swept in P00b-02a)',
      terrainSensitivity: 'Hypothesis: direction kept over terrain cost (not swept)',
      parcel: 'Hypothesis: larger, regular parcels (brief). The legacy table (parcelRules.js, src TBD) has 7.6 m x 38 m Chicago lots; not used here',
    },
  },
  fez: {
    id: 'fez', label: 'Fez (exploratory)', status: 'Hypothesis',
    network: { directionalPersistence: 0.1, branchingTendency: 0.9, segmentLengthM: 70, terrainSensitivity: 0.9 },
    parcel: { preferredFrontageM: 9, preferredDepthM: 18, irregularity: 0.4 },
    building: null, feedback: null,
    evidence: {
      directionalPersistence: 'P00b-02a: P 0.1 gave the largest tip turns (23-28 deg) on 3 of 3 seeds',
      branchingTendency: 'P00b-02a: B 0.9 gave the most degree-4 nodes and the most compact extent (3 of 3 seeds)',
      segmentLengthM: 'Hypothesis: short local steps (not swept)',
      terrainSensitivity: 'Hypothesis: roads follow terrain more (not swept)',
      parcel: 'Hypothesis: narrow, irregular parcels (brief); close to the legacy Fez row (10 m, 22 m, 0.35, src TBD)',
    },
  },
  // P02-02b Lite: terrain-led behaviour through existing parameters only. Fields without a Lisbon hypothesis keep the
  // engine / generator defaults. Unsupported: roads following contours (candidates are straight segments).
  lisbon: {
    id: 'lisbon', label: 'Lisbon (exploratory)', status: 'Hypothesis',
    network: { directionalPersistence: 0.5, branchingTendency: 0.4, segmentLengthM: 90, terrainSensitivity: 1 },
    parcel: { preferredFrontageM: 15, preferredDepthM: 30, irregularity: 0.2 },
    building: null, feedback: null,
    evidence: {
      terrainSensitivity: 'Hypothesis: maximum weight of the terrain cost (mean grade relative to the limit, elevation change) in the candidate score',
      directionalPersistence: 'Hypothesis: moderately lower than the default 0.7',
      segmentLengthM: 'Hypothesis: shorter steps than the default 120 m',
      branchingTendency: 'engine default (no Lisbon hypothesis)',
      parcel: 'generator defaults (no Lisbon parcel hypothesis in this task)',
      unsupported: 'roads following contours, curved roads, stairs and ramps: not expressible with the existing parameters; not added',
    },
  },
});
export const NEUTRAL_PARCEL = Object.freeze(Object.fromEntries(['preferredFrontageM', 'preferredDepthM', 'irregularity'].map(k => [k, PARCEL_PARAMS[k].value])));

export function validateDNA(dna) {
  const problems = [];
  for (const [k, v] of Object.entries(dna.network ?? {})) { const d = PARAMS[k]; if (!DNA_CONTRACT.network.fields.includes(k)) problems.push(`network.${k} is not a DNA field`); else if (!(v >= d.min && v <= d.max)) problems.push(`network.${k} = ${v} outside ${d.min}-${d.max}`); }
  for (const [k, v] of Object.entries(dna.parcel ?? {})) { const d = PARCEL_PARAMS[k]; if (!DNA_CONTRACT.parcel.fields.includes(k)) problems.push(`parcel.${k} is not a DNA field`); else if (!(v >= d.min && v <= d.max)) problems.push(`parcel.${k} = ${v} outside ${d.min}-${d.max}`); }
  for (const k of Object.keys(HARD)) if (k in (dna.network ?? {}) || k in (dna.parcel ?? {})) problems.push(`${k} is a hard constraint`);
  return problems;
}
export const networkParams = (dna, worldSeed) => ({ worldSeed, maxGrade: HARD.maxGrade, ...dna.network });
export const parcelParams = dna => ({ ...NEUTRAL_PARCEL, ...dna.parcel, minParcelAreaM2: HARD.minParcelAreaM2 });

// Grow one city with one DNA: the same engine for every profile; only numbers differ.
export function growCity(dna, worldSeed, budget = HARD.budget, { fabric = true } = {}) {
  const problems = validateDNA(dna); if (problems.length) throw new Error(`invalid DNA: ${problems.join('; ')}`);
  // Same city id for every profile: the engine keys its random variation by (world seed, city id, step, candidate id),
  // so paired runs share one random stream and differ only by the DNA numbers.
  const city = createCity(networkParams(dna, worldSeed), undefined, { junctions: HARD.junctions });
  for (let i = 0; i < budget && city.status === 'growing'; i += 1) growStep(city);
  if (!fabric) return { dna, worldSeed, city }; // network-only runs (attribution)
  const blocks = blockLedger(city); const parcels = parcelLedger(city, blocks, replayGraph, parcelParams(dna));
  return { dna, worldSeed, city, blocks, parcels };
}

// Fabric metrics (blocks and parcels) of one run.
const r3 = v => Math.round(v * 1000) / 1000;
const q = (l, f) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
const mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const perim = r => r.reduce((s, p, i) => { const o = r[(i + 1) % r.length]; return s + Math.hypot(o.x - p.x, o.z - p.z); }, 0);
const area = r => Math.abs(r.reduce((s, p, i) => { const o = r[(i + 1) % r.length]; return s + p.x * o.z - o.x * p.z; }, 0) / 2);
// Rectangularity: parcel area / area of its bounding rectangle aligned with its primary frontage (1 = rectangle).
function rectangularity(p) {
  const piece = p.frontagePieces.find(f => f.roadId === p.primaryFrontage.roadId) ?? p.frontagePieces[0]; const a = piece.points[0]; const b = piece.points.at(-1);
  const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; const ux = (b.x - a.x) / L; const uz = (b.z - a.z) / L;
  const u = p.parcelPolygon.map(v => v.x * ux + v.z * uz); const w = p.parcelPolygon.map(v => -v.x * uz + v.z * ux);
  const box = (Math.max(...u) - Math.min(...u)) * (Math.max(...w) - Math.min(...w)); return box ? p.parcelArea / box : 0;
}
export function fabricMetrics(run) {
  const B = run.blocks.blocks; const results = [...run.parcels.results.values()]; const P = run.parcels.parcels;
  const bArea = B.map(b => b.buildableArea); const comp = B.map(b => (4 * Math.PI * area(b.polygon)) / perim(b.polygon) ** 2);
  const pArea = P.map(p => p.parcelArea); const front = P.map(p => p.frontageLength); const depth = P.map(p => p.estimatedDepth); const rect = P.map(rectangularity);
  const cand = results.reduce((n, r) => n + r.validationSummary.candidates, 0); const raster = results.reduce((n, r) => n + r.rasterBlockArea, 0); const un = results.reduce((n, r) => n + r.unallocatedArea, 0);
  return {
    blocks: { valid: B.length, everRecorded: run.blocks.all.length, areaMedian: r3(q(bArea, 0.5) ?? 0), areaMean: r3(mean(bArea) ?? 0), areaP10: r3(q(bArea, 0.1) ?? 0), areaP90: r3(q(bArea, 0.9) ?? 0), compactnessMean: r3(mean(comp) ?? 0), perimeterMean: r3(mean(B.map(b => perim(b.polygon))) ?? 0), areas: bArea.map(Math.round) },
    parcels: { subdividedBlocks: results.length, candidates: cand, valid: P.length, conflict: P.filter(p => p.status === 'conflict').length, validRatio: r3(cand ? P.length / cand : 0), areaMedian: r3(q(pArea, 0.5) ?? 0), areaMean: r3(mean(pArea) ?? 0), areaP10: r3(q(pArea, 0.1) ?? 0), areaP90: r3(q(pArea, 0.9) ?? 0), frontageMedian: r3(q(front, 0.5) ?? 0), depthMedian: r3(q(depth, 0.5) ?? 0), rectangularityMean: r3(mean(rect) ?? 0), irregularity: r3(1 - (mean(rect) ?? 1)), unallocatedShare: r3(raster ? un / raster : 0), parcelsPerHa: r3(raster ? P.length / (raster / 10000) : 0), areas: pArea.map(Math.round) },
  };
}
