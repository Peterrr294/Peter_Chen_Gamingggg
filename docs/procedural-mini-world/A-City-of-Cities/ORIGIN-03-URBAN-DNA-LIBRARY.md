# ORIGIN-03 Urban DNA Library

- **Task:** ORIGIN-03, 2026-11-10.
- **Status:** Implemented with ORIGIN-04. **Pending human review.** Not committed. Evidence: [ORIGIN-04](./ORIGIN-04-URBAN-DNA-EVOLUTION.md), `scripts/verify-origin-04.mjs`.
- **Data:** `experiments/city-of-cities/urbanDNA.js` (`REGISTRY`, `LIBRARY_VERSION = urban-dna-library/1`).
- **Reused:** the existing research list [city-longlist-60.md](../research/city-longlist-60.md) (60 cities, families F1-F10) and the six existing City DNA configurations.

## 1. Six Implemented City DNAs

| Prototype | Engine DNA | Status |
|---|---|---|
| manhattan | `manhattanGrid` (grid) | Verified |
| chicago | `chicagoGrid` (grid) | Verified |
| fez | `fezOrganicCore` (organic) | Verified |
| venice | `veniceWaterNetwork` (canalStreet) | Verified |
| lisbon | `lisbonHillCore` (organic) | Generator Supported |
| amsterdam | `amsterdamCanalRing` (canalStreet) | Generator Supported |

The six share three strategies; their differences are configuration (`networkStrategies.js`, `parcelRules.js`, `buildingRules.js`, `growthDNA.js`).

## 2. Families

- The brief suggests 8 families. The project's research database already classifies its 60 cities into **10 families** (F1 water network / island fabric, F2 orthogonal grid, F3 radial / axis / ring, F4 organic historic core, F5 wall / gate boundary, F6 mountain / slope, F7 river / delta / flood, F8 modernist / superblock, F9 coast / narrow corridor, F10 polycentric / nodes).
- These are reused rather than invented again.
- Families are tags, and an entry may have several (for example Lisbon F6 + F4).

## 3. First Batch: 24 Entries

Each entry has `prototypeId`, `displayName`, `families`, `terrainAffinity`, `waterAffinity`, `networkTraits`, `parcelTraits`, `buildingTraits`, `supportedGenerator` and `status`.

| Status | Entries |
|---|---|
| Verified (4) | manhattan, chicago, fez, venice |
| Generator Supported (2) | lisbon, amsterdam |
| Reference Only (18) | suzhou, stockholm, barcelona, kyoto, buenosAires, paris, washington, marrakesh, naples, jaipur, dubrovnik, chongqing, valparaiso, rotterdam, brasilia, chandigarh, rioDeJaneiro, tokyo |

- The 24 entries cover all 10 families.
- Reference Only entries have no generator (`supportedGenerator: null`) and can never grow (Test H).
- **Plan to 60:** add the remaining longlist cities as Reference Only entries with the same fields. Promote an entry only when an existing strategy runs it and a growing-world verifier passes.

## 4. Prototype and Instance IDs

| ID | Rule | Example |
|---|---|---|
| CityPrototypeID | registry id | `manhattan` |
| CityInstanceID | `city:<prototype>:<worldSeed>:<gx>_<gy>` of the origin; no array order | `city:manhattan:6202:-4_0`, `city:manhattan:6201:-3_-2`, `city:manhattan:6203:4_4` |
| ChunkID | storage cell only | `c_-4_0` |

- One prototype gives a different instance per seed or origin. The same seed and origin give the same instance (Test A / B).
- Every region carries its instance id.

## 5. Supported DNA Parameters and Rules

- **Shares (weights) over Verified, enabled prototypes.** They select:
  - the road strategy of the dominant prototype;
  - blended parcel targets (`targetFrontage`, `jitter`, `maxDepth`, `minFrontage`, `minArea`);
  - blended building rules (`occupancy`, setbacks, `floors`, `floorHeight`, `jitter`, `centreRadius`, height weights), both through the existing per-position hooks.
- **Rules:**
  - inherit the neighbours' mean;
  - better-suited valid prototypes pull the shares by at most 0.25 per step;
  - shares below 0.02 are dropped;
  - a dominant change needs a supported road transition.

## 6. Morphological Capabilities Not Supported

- **Missing strategies:** radial / axis / ring networks, city walls and gates, superblocks, polycentric node networks and narrow coastal corridors.
- **Missing structures:** dual waterway / street grids, perimeter blocks with inner courts (Barcelona), and vertical links (Chongqing).
- **Missing transitions and grades:** changing grid spacing across a region boundary, organic → grid road continuation, and new canal or bridge rules.

## 7. Inheritance and Evolution Status

- **Continuation:** implemented and observed.
- **Environmental adaptation:** implemented and observed. It changes real lot and building geometry.
- **Mutation:** implemented, but Not Observed naturally in 20 steps; it is verified by Controlled Tests (ORIGIN-04, section 9).

## 8. Three Seeds

| Test | Result |
|---|---|
| A. Same prototype, different seeds | Different traceable worlds: `city:manhattan:6202:-4_0`, `…6201:-3_-2`, `…6203:4_4`; different growth and DNA histories |
| B. Same seed | Identical replay (6202) |
| C. Morphology inherited along real edges | 14 / 3 / 15 continuation regions |
| D. No whole-chunk switch | Each region uses one strategy (Test F); traits change continuously from the parent edge; no natural strategy switch |
| E. Library enlarged from 6 to 24 entries | The verified Manhattan world is unchanged (every signature, 5 steps) |

## 9. Screenshots

See ORIGIN-04, section 9.

## 10. Files Changed

See ORIGIN-04, section 1. The library itself is `experiments/city-of-cities/urbanDNA.js` (data first; no generator copied).
