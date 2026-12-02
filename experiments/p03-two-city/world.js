// A City of Cities — P03-00 Lite: two cities in one world (pure data; Node and browser).
//
// A world is one shared environment plus city instances made by the existing engine (createCity / growStep). Nothing of
// the engine is copied: this module only orders the calls.
//   origins   cities are placed in list order; each takes the engine's origin rule (most level dry site) among the sites
//             at least WORLD_RULES.minOriginSpacingM from the origins already placed; no site → initializationFailed
//   growth    rounds: Chicago step r, Fez step r, ...; a stalled city stays stalled (its reason is in its history)
//   space     each city reads the other cities' committed roads as read-only obstacles (otherCities in the engine):
//             crossings and clearance breaches are refused as CrossCitySpatialConflict; no cross-city junction
//   fabric    blocks and parcels per city with the existing P01 generators and the city's parcel DNA
// The shared spatial index is the set of the cities' storage grids (same 1024 m cells), queried through otherCities.
import { createCity, growStep, replayGraph } from '../p00b-road-front/roadGrowth.js';
import { createEnvironment } from '../p00b-road-front/environment.js';
import { blockLedger } from '../p01-road-to-plot/urbanBlocks.js';
import { parcelLedger } from '../p01-road-to-plot/parcels.js';
import { HARD, PROFILES, networkParams, parcelParams } from '../p02-city-dna/cityDNA.js';

export const WORLD_RULES = Object.freeze({ minOriginSpacingM: 2000, budgetPerCity: HARD.budget }); // spacing: design assumption (A)
export const WORLD_CITIES = Object.freeze(['chicago', 'fez']); // data: profiles placed in this order (origin choice and growth order)

// minOriginSpacingM: TEST ONLY override (the controlled conflict test places the cities closer); runs use WORLD_RULES.
export function createWorld(worldSeed, profiles = WORLD_CITIES.map(k => PROFILES[k]), budget = WORLD_RULES.budgetPerCity, { fabric = true, minOriginSpacingM = WORLD_RULES.minOriginSpacingM } = {}) {
  const env = createEnvironment(worldSeed); const cities = [];
  for (const dna of profiles) {
    const self = {}; // the city is not in the list yet while it initializes, so every listed city is "other"
    const city = createCity(networkParams(dna, worldSeed), dna.id, { junctions: HARD.junctions, env, avoidOrigins: cities.map(c => c.origin.site).filter(Boolean), minOriginSpacingM, otherCities: () => cities.filter(c => c !== self.city) });
    self.city = city; city.dna = dna; cities.push(city);
  }
  const order = [];
  for (let r = 1; r <= budget; r += 1) for (const c of cities) if (c.status === 'growing') { growStep(c); order.push(`${c.cityId}:${c.step}`); }
  const runs = cities.map(city => {
    if (!fabric || city.status === 'initializationFailed') return { dna: city.dna, city };
    const blocks = blockLedger(city); return { dna: city.dna, city, blocks, parcels: parcelLedger(city, blocks, replayGraph, parcelParams(city.dna)) };
  });
  return { worldSeed, env, rules: WORLD_RULES, cities: runs, order };
}

// Cross-city refusals recorded in a city's growth history (up to a step).
export const crossCityConflicts = (city, upTo = Infinity) => city.history.filter(h => h.kind === 'growth' && h.step <= upTo).flatMap(h => h.candidates.filter(c => c.reason?.startsWith('crossCity')).map(c => ({ step: h.step, candidateId: c.candidateId, reason: c.reason, polyline: c.proposedPolyline })));
