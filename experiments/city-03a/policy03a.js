// CITY-03A policy constants (pure, no generator imports): shared by the world (worker / Node) and the page.
export const CO_GROWTH_VERSION = 'CITY-03A/co-growth-world/v1';
export const SUPPORTED = Object.freeze({ manhattanGrid: 'Manhattan', veniceWaterNetwork: 'Venice' }); // mirrors the CITY-02B registry (checked by the evidence)
export const ORIGIN_POLICY = Object.freeze({ version: 'CITY-03A/unique-dna/v1', oneOriginPerDNA: true, capacity: 'one origin per supported DNA', supportedDNA: Object.freeze(Object.keys(SUPPORTED)) });
export const INFLUENCE_03A = Object.freeze({ version: 'CITY-03A/dna-influence/v1', coreM: 1024, outerM: 4096, minStrength: 0.05, baseline: 'no significant influence: the growing city keeps its own DNA (growth provenance), no other DNA is assumed' });
export const GROWTH_POLICY = Object.freeze({ version: 'CITY-03A/co-growth/v1', crossInfluence: 'evaluate and negotiate (no chunk-centre DNA refusal)', mixedTrigger: 'both DNAs reach 0.05 absolute somewhere in the region (CITY-02D policyFor)' });
