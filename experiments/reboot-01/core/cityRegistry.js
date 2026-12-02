// REBOOT-01 procedural presets. Network spans count cells of the 40 m lattice.
// latticeWarp is a displacement amplitude in metres. Ratios and probabilities use [0, 1].
// maxWaterDistanceM is measured from the proposed origin. null means water is optional.
const minSpacingM = 768; // M1: 3 grid cells, so all 12 cities fit the 4608 m world at once

export const CITY_REGISTRY = {
  manhattan: {
    id: 'manhattan',
    name: 'Manhattan',
    descriptor: 'Avenues, cross streets, and deep lots with towers toward the core',
    category: 'grid',
    cardColor: '#2b2b2b',
    placement: { minLandRatio: 0.8, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 6, secondarySpan: 2, latticeWarp: 0, canalProb: 0, alleyProb: 0 },
    morphology: {
      depthM: 21, frontM: 9.5, courtProb: 0.25, roofType: 'flat',
      facadeStyle: 'masonry-podium', landscapeStyle: 'grid-parks',
    },
  },
  chicago: {
    id: 'chicago',
    name: 'Chicago',
    descriptor: 'Broad grid blocks, deep parcels, and service alleys',
    category: 'grid',
    cardColor: '#485c71',
    placement: { minLandRatio: 0.8, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 8, secondarySpan: 3, latticeWarp: 0, canalProb: 0, alleyProb: 0.65 },
    morphology: {
      depthM: 40, frontM: 20, courtProb: 0.15, roofType: 'flat',
      facadeStyle: 'brick-and-stone', landscapeStyle: 'riverwalks',
    },
  },
  venice: {
    id: 'venice',
    name: 'Venice',
    descriptor: 'Canals, narrow calli, and fine waterfront lots',
    category: 'canal',
    cardColor: '#1f6f8b',
    placement: { minLandRatio: 0.3, maxWaterDistanceM: 340, minSpacingM },
    network: { primarySpan: 6, secondarySpan: 4, latticeWarp: 34, canalProb: 0.16, alleyProb: 0.62 },
    morphology: {
      depthM: 12.5, frontM: 8, courtProb: 0.45, roofType: 'gabled',
      facadeStyle: 'plaster-and-stone', landscapeStyle: 'quays-and-campi',
    },
  },
  amsterdam: {
    id: 'amsterdam',
    name: 'Amsterdam',
    descriptor: 'Canal rings, radial streets, and narrow canal houses',
    category: 'canal',
    cardColor: '#37645b',
    placement: { minLandRatio: 0.55, maxWaterDistanceM: 420, minSpacingM },
    network: { primarySpan: 5, secondarySpan: 2, latticeWarp: 18, canalProb: 0.24, alleyProb: 0.2 },
    morphology: {
      depthM: 19, frontM: 6, courtProb: 0.3, roofType: 'gabled',
      facadeStyle: 'brick-canal-houses', landscapeStyle: 'tree-lined-quays',
    },
  },
  paris: {
    id: 'paris',
    name: 'Paris',
    descriptor: 'Boulevards meeting at squares, with continuous street walls and inner courts',
    category: 'radial',
    cardColor: '#806448',
    placement: { minLandRatio: 0.75, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 7, secondarySpan: 3, latticeWarp: 22, canalProb: 0, alleyProb: 0.18 },
    morphology: {
      depthM: 17, frontM: 13, courtProb: 0.7, roofType: 'mansard',
      facadeStyle: 'limestone-balconies', landscapeStyle: 'boulevard-trees',
    },
  },
  barcelona: {
    id: 'barcelona',
    name: 'Barcelona',
    descriptor: 'Chamfered grid blocks with perimeter buildings and inner courts',
    category: 'grid',
    cardColor: '#a6533d',
    placement: { minLandRatio: 0.85, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 6, secondarySpan: 3, latticeWarp: 0, canalProb: 0, alleyProb: 0.08 },
    morphology: {
      depthM: 20, frontM: 14, courtProb: 0.85, roofType: 'flat',
      facadeStyle: 'balconied-masonry', landscapeStyle: 'planted-block-courts',
    },
  },
  lisbon: {
    id: 'lisbon',
    name: 'Lisbon',
    descriptor: 'Valley streets, winding hillside lanes, and small parcels',
    category: 'hillside',
    cardColor: '#99633f',
    placement: { minLandRatio: 0.65, maxWaterDistanceM: 650, minSpacingM },
    network: { primarySpan: 5, secondarySpan: 2, latticeWarp: 26, canalProb: 0, alleyProb: 0.5 },
    morphology: {
      depthM: 16, frontM: 8, courtProb: 0.25, roofType: 'gabled',
      facadeStyle: 'glazed-tile-and-plaster', landscapeStyle: 'terraced-squares',
    },
  },
  santorini: {
    id: 'santorini',
    name: 'Santorini',
    descriptor: 'Compact hillside terraces linked by stepped lanes',
    category: 'hillside',
    cardColor: '#507996',
    placement: { minLandRatio: 0.4, maxWaterDistanceM: 300, minSpacingM },
    network: { primarySpan: 4, secondarySpan: 2, latticeWarp: 32, canalProb: 0, alleyProb: 0.8 },
    morphology: {
      depthM: 9, frontM: 6, courtProb: 0.4, roofType: 'flat',
      facadeStyle: 'whitewashed-masonry', landscapeStyle: 'stone-terraces',
    },
  },
  tokyo: {
    id: 'tokyo',
    name: 'Tokyo',
    descriptor: 'Dense station districts amid fine-grained blocks and side streets',
    category: 'polycentric',
    cardColor: '#82516a',
    placement: { minLandRatio: 0.75, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 7, secondarySpan: 2, latticeWarp: 16, canalProb: 0, alleyProb: 0.55 },
    morphology: {
      depthM: 14, frontM: 7, courtProb: 0.12, roofType: 'flat',
      facadeStyle: 'compact-mixed-use', landscapeStyle: 'pocket-parks',
    },
  },
  kyoto: {
    id: 'kyoto',
    name: 'Kyoto',
    descriptor: 'A fine street grid with long, narrow machiya plots',
    category: 'grid',
    cardColor: '#785743',
    placement: { minLandRatio: 0.8, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 5, secondarySpan: 2, latticeWarp: 3, canalProb: 0, alleyProb: 0.35 },
    morphology: {
      depthM: 24, frontM: 5, courtProb: 0.6, roofType: 'eaved',
      facadeStyle: 'timber-lattice', landscapeStyle: 'courtyard-gardens',
    },
  },
  fez: {
    id: 'fez',
    name: 'Fez',
    descriptor: 'Winding medina lanes and inward-facing courtyard houses',
    category: 'organic',
    cardColor: '#926037',
    placement: { minLandRatio: 0.8, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 4, secondarySpan: 2, latticeWarp: 30, canalProb: 0, alleyProb: 0.85 },
    morphology: {
      depthM: 18, frontM: 9, courtProb: 0.9, roofType: 'flat',
      facadeStyle: 'rendered-masonry', landscapeStyle: 'enclosed-courts',
    },
  },
  singapore: {
    id: 'singapore',
    name: 'Singapore',
    descriptor: 'Linked town centres and broad blocks separated by green corridors',
    category: 'polycentric',
    cardColor: '#376b50',
    placement: { minLandRatio: 0.65, maxWaterDistanceM: null, minSpacingM },
    network: { primarySpan: 8, secondarySpan: 4, latticeWarp: 12, canalProb: 0, alleyProb: 0.1 },
    morphology: {
      depthM: 26, frontM: 22, courtProb: 0.35, roofType: 'flat',
      facadeStyle: 'shaded-concrete', landscapeStyle: 'green-corridors',
    },
  },
};

export const BUILTIN_CITY_IDS = Object.freeze(Object.keys(CITY_REGISTRY));

export function getCityDNA(id) {
  return Object.hasOwn(CITY_REGISTRY, id) ? CITY_REGISTRY[id] : null;
}

export function listCities() {
  return Object.values(CITY_REGISTRY);
}

// MOUNTAIN-01 terrain rules per spatial family. maxSlopeDeg: the steepest mean ground slope (degrees, over the 224 m
// founding sample) on which the DNA may be founded. slopeAffinity in [-1, 1]: how strongly frontier growth seeks (+) or
// avoids (-) terraced hillside blocks (12-28 deg); 0 is indifferent. A spec's own `terrain` group overrides the family.
export const TERRAIN_RULES = Object.freeze({
  grid: { maxSlopeDeg: 14, slopeAffinity: -1 },
  canal: { maxSlopeDeg: 12, slopeAffinity: -0.6 },
  radial: { maxSlopeDeg: 18, slopeAffinity: -0.3 },
  polycentric: { maxSlopeDeg: 18, slopeAffinity: -0.3 },
  organic: { maxSlopeDeg: 22, slopeAffinity: 0.4 },
  hillside: { maxSlopeDeg: 28, slopeAffinity: 1 },
});
export function terrainRules(city) {
  const fam = TERRAIN_RULES[city?.category] ?? TERRAIN_RULES.organic;
  return { maxSlopeDeg: city?.terrain?.maxSlopeDeg ?? fam.maxSlopeDeg, slopeAffinity: city?.terrain?.slopeAffinity ?? fam.slopeAffinity };
}

// Runtime registration (custom / API cities). The spec must already be normalised by core/citySchema.js; built-in ids
// cannot be replaced. Listeners run after every successful registration (UI cards, worker sync).
const listeners = new Set();
export function onCityRegistered(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function addCityToRegistry(spec) {
  if (!spec?.id) throw new Error('City spec without id');
  if (BUILTIN_CITY_IDS.includes(spec.id)) throw new Error(`"${spec.id}" is a built-in city and cannot be replaced`);
  CITY_REGISTRY[spec.id] = spec;
  for (const fn of listeners) fn(spec);
  return spec;
}
export const customCities = () => listCities().filter(c => !BUILTIN_CITY_IDS.includes(c.id));
// Per-city lookup tables (storey heights, district radii, floor proportions, card-preview settings) exist only for the 12
// built-in DNAs; a custom city reads them from its `template` built-in DNA (chosen by its category in citySchema.js).
export const templateOf = id => (BUILTIN_CITY_IDS.includes(id) ? id : getCityDNA(id)?.template ?? null);
