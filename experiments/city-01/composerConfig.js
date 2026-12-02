// CITY-01 Multi-Origin World Composer: versioned world configuration and origin-placement validation (pure; Node + worker).
// Every threshold here is an experimental default (design hypothesis), not a calibrated value.
import { fnv } from '../directional-growth/growthIntent.js';
import { PLACEMENT } from '../city-of-cities/originConfig.js';
import { createEnvironment } from '../p00b-road-front/environment.js';

export const CONFIG_VERSION = 'CITY-01/world-config/v1';
export const CELL_M = 1024; // the engine's computation unit (one generated region)
// Only the two DNAs whose full chain is verified in the growing world. Anything else is refused explicitly (no fallback).
export const SUPPORTED_DNA = Object.freeze({ manhattanGrid: 'Manhattan', veniceWaterNetwork: 'Venice' });
export const PROTOTYPE = Object.freeze({ manhattanGrid: 'manhattan', veniceWaterNetwork: 'venice' });

// Public composer parameters (6), each with a spatial meaning.
export const COMPOSER = Object.freeze({
  minSeparationCells: 4, // reference: 4 cell widths between origin centres (3 full cells between them on one row/column)
  influenceRadiusM: 1200, // per-origin Gaussian influence radius of the DNA field (world metres)
  minBuildableShare: 0.25, // founding region: at least this share of its 1,024 m cell must be buildable land (0.26 km2)
  minOpenNeighbours: 2, // growth territory: at least this many of the 4 neighbouring cells must have 10 % buildable land
  establishRegions: 1, // independent establishment: regions each city grows (away from contested land) before approaching
  maxApproachSteps: 8, // bounded approach: automatic growth steps after establishment before an honest partial stop
});
export const STUDY_EXTENT = Object.freeze({ gx0: -9, gx1: 1, gy0: -7, gy1: 3 }); // cells; 11 x 11 cells = 11.3 km square
export const extentMetres = (e = STUDY_EXTENT) => ({ x0: (e.gx0 - 0.5) * CELL_M, x1: (e.gx1 + 0.5) * CELL_M, z0: (e.gy0 - 0.5) * CELL_M, z1: (e.gy1 + 0.5) * CELL_M });
export const POLICIES = Object.freeze({ composer: CONFIG_VERSION, terrain: 'continuous/v1', network: 'g01b', geometry: 'g02b', transition: 'PLAY-01E/negotiation-v2', interCity: 'G03c-02 + TWIN-07 grid gates', scheduler: 'CITY-01/scheduler-v1', encounter: 'CITY-01/encounter-v1' });

const cellOf = p => ({ gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) });
const r1 = v => Math.round(v * 10) / 10;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Versioned, frozen world configuration. The origin list order is the placement order (the scheduler's turn order).
export function composeConfig({ worldSeed = 6202, origins = [], minSeparationCells = COMPOSER.minSeparationCells } = {}) {
  const seed = Math.round(Number(worldSeed));
  if (!Number.isFinite(seed) || seed < 1 || seed > 99999) throw new Error('World Seed must be a number between 1 and 99999.');
  if (origins.length < 1 || origins.length > 2) throw new Error('CITY-01 supports one or two city origins.');
  const list = origins.map((o, i) => {
    if (!Object.hasOwn(SUPPORTED_DNA, o.dna)) throw new Error(`Urban DNA "${o.dna}" is not supported by CITY-01 (supported: Manhattan, Venice). No fallback is applied.`);
    if (!Number.isFinite(o.x) || !Number.isFinite(o.z)) throw new Error('An origin needs a finite world-space position.');
    return Object.freeze({ id: `origin-${i + 1}`, dna: o.dna, x: r1(o.x), z: r1(o.z), influenceRadiusM: o.influenceRadiusM ?? COMPOSER.influenceRadiusM });
  });
  if (new Set(list.map(o => o.dna)).size !== list.length) throw new Error('One origin per Urban DNA: the engine keys a city by its DNA id, so two origins of the same DNA are unsupported in CITY-01.');
  const identity = { version: CONFIG_VERSION, worldSeed: seed, terrain: 'shared continuous terrain and water of the World Seed', origins: list, minSeparationM: minSeparationCells * CELL_M, extent: STUDY_EXTENT, policies: POLICIES };
  return Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) });
}

// Placement validation: distance plus terrain. Every reason is a sentence the player can act on.
const envs = new Map();
export const environmentOf = seed => { if (!envs.has(seed)) envs.set(seed, createEnvironment(seed)); return envs.get(seed); };
export function validatePlacement(world, { worldSeed, dna, x, z, others = [], minSeparationCells = COMPOSER.minSeparationCells }) {
  const reasons = []; const notes = []; const e = extentMetres(); const p = { x, z }; const cell = cellOf(p);
  if (!Object.hasOwn(SUPPORTED_DNA, dna)) return { ok: false, reasons: [`${dna} is not a supported Urban DNA in CITY-01.`] };
  if (x < e.x0 + CELL_M / 2 || x > e.x1 - CELL_M / 2 || z < e.z0 + CELL_M / 2 || z > e.z1 - CELL_M / 2) reasons.push('Outside the study extent: an origin needs room for one region on every side.');
  const env = environmentOf(worldSeed); const here = env.point(x, z);
  if (here.water) reasons.push('The origin point is in water. Choose dry land; the composer never fills water.');
  const minM = minSeparationCells * CELL_M;
  for (const o of others) {
    if (o.dna === dna) reasons.push(`${SUPPORTED_DNA[dna]} is already placed (one origin per DNA).`);
    const d = distance(o, p);
    if (d < minM) reasons.push(`Too close to ${SUPPORTED_DNA[o.dna]}: ${Math.round(d).toLocaleString('en-US')} m between origins, ${minM.toLocaleString('en-US')} m required so each city can establish its own identity first.`);
  }
  const probe = world.probe(cell.gx, cell.gy);
  const opportunity = { buildableShare: probe.buildableFraction, buildableKm2: +(probe.buildableFraction * (CELL_M / 1000) ** 2).toFixed(3), waterShare: probe.waterFraction, waterfrontBuildable: probe.waterfrontBuildable };
  if (probe.buildableFraction < COMPOSER.minBuildableShare) reasons.push(`Too little buildable land for a founding region: ${Math.round(probe.buildableFraction * 100)} % of this 1,024 m cell, at least ${COMPOSER.minBuildableShare * 100} % required.`);
  if (dna === 'veniceWaterNetwork' && (probe.waterFraction < PLACEMENT.waterRequiredMin || probe.waterfrontBuildable < PLACEMENT.waterfrontMin)) reasons.push('Venice needs usable waterfront: this cell has too little water or buildable land beside it.');
  const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => world.probe(cell.gx + dx, cell.gy + dz).buildableFraction >= 0.1).length;
  if (open < COMPOSER.minOpenNeighbours) reasons.push(`No room to grow: only ${open} of 4 neighbouring cells hold buildable land.`);
  // Corridor toward each other origin (informational): straight-line cells between them. Water or steep cells are a barrier the
  // composer preserves; distance alone never promises a future road connection.
  const corridors = others.map(o => {
    const a = cellOf(o); const n = Math.max(Math.abs(a.gx - cell.gx), Math.abs(a.gy - cell.gy)); const cells = [];
    for (let i = 1; i < n; i++) { const c = { gx: Math.round(cell.gx + (a.gx - cell.gx) * i / n), gy: Math.round(cell.gy + (a.gy - cell.gy) * i / n) }; const q = world.probe(c.gx, c.gy); cells.push({ ...c, buildable: q.buildableFraction, water: q.waterFraction, passable: q.buildableFraction >= 0.1 }); }
    const blocked = cells.filter(c => !c.passable).length;
    return { to: o.dna, distanceM: Math.round(distance(o, p)), cells, blocked, text: blocked ? `${blocked} of ${cells.length} cells on the straight line are mostly water or unbuildable: the cities may stay separated.` : `${cells.length} cells between the origins hold buildable land; a meeting is possible but not guaranteed.` };
  });
  if (corridors.some(c => c.blocked)) notes.push(...corridors.filter(c => c.blocked).map(c => c.text));
  return { ok: reasons.length === 0, reasons, notes, cell, point: { x, z, elevation: r1(here.elevation), water: Boolean(here.water) }, opportunity, openNeighbours: open, corridors };
}
