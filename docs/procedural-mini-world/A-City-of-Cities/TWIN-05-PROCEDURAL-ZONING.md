# TWIN-05 Procedural Zoning and Urban-Nature Transition

- **Date:** 2026-11-11.
- **Status:** Experimental mode implemented and verified: `scripts/verify-twin-05.mjs` 14 of 14.
- **Default:** off. The TWIN-04 presentation build is unchanged (see section 6).
- **Git:** working tree only; not committed, not deployed.
- **Evidence:** `experiments/city-of-cities/evidence/twin-05-procedural-zoning.json`.

## 1. Run

- **Zoning mode:** `/experiments/city-of-cities/index.html?world=twin&zoning=1`
- **Default (presentation, no zoning):** `?world=twin`
- **World:** the TWIN-04 snapshot. Seed 6202, step 34, 36 regions, Manhattan + Fez.
- **Debug:** with zoning on, the Growing world panel shows "Zoning debug (TWIN-05)". Its modes are land use, development intensity, road access and terrain suitability; it is off by default.

## 2. What Existed and What Was Reused

- **No earlier land-use logic.** Before this task there was no zoning, park or farm logic. Parcels were left empty only by the DNA occupancy rule or by footprint failures.
- **Reused:** the building generator's per-parcel `ruleAt` hook (07.1 / ORIGIN-04), the core-chunk building option slot, the existing building rules (`occupancy`, `maxDepth`, `floors`), the existing vegetation classes, `waterDistance`, the twin worker loader and the verifier flow.
- **Not changed:** the terrain, road and block generators, the parcel generator and the RoadGraph. Zoning acts only through building outcomes.

## 3. Decision: `resolveLandUse(point, environment, neighbourhood, cityDNA, seed)`

One decision per parcel, at its centroid (`experiments/city-of-cities/LandUse.js`), taken from real data only:

| Term | Source | Effect |
| --- | --- | --- |
| terrain | slope against the City DNA's own road slope limit (grid 10 degrees, organic 20 degrees) | steeper means less suitable |
| flood | within 160 m of water and less than 4 m above its surface (nearest water surface) | subtracted: low-lying riverside land |
| access | distance to an arterial (primary, secondary, bridge) of the region's network; zero at 260 m | farther means less suitable |
| intensity | road-covered share within 200 m (clipped window, divided by its clipped area), against the measured upper quartile per strategy (grid 0.36, organic 0.15) | denser means more suitable |
| pressure | distance to the city's origin; one half at 2,400 m | farther means less suitable |
| noise | one smooth field in world coordinates (scale 420 m, ±0.12), seeded by the world seed | local, spatially correlated variation |

- **Suitability:** 0.2 terrain + 0.15 access + 0.15 intensity + 0.5 pressure − 0.35 flood + noise.
- **Categories:** within 30 m of water the parcel is **natural** (river corridor). Otherwise suitability below 0.30 is natural, below 0.42 productive, below 0.55 low, and above that urban.
- **Building effect per category:**

| Category | Building rule |
| --- | --- |
| urban | the DNA rule, unchanged |
| low | occupancy × 0.5, footprint depth × 0.6, top floor × 0.25 |
| productive | occupancy 0, ground kept open, no trees |
| natural | occupancy 0; the existing vegetation classes may grow on the parcel |

- **Every decision keeps its provenance:** the terms and the sum. No input is a chunk id, and no input depends on growth order.
- **Calibration:** weights and thresholds are prototype assumptions (A), tuned once on this world.
  - The first version had no flood or pressure term and came out 96 % urban.
  - Intensity first saturated at 1, because the guessed shares were below the measured ones.

## 4. Results (seed 6202, step 34)

| City | Urban | Low | Productive | Natural |
| --- | --- | --- | --- | --- |
| Manhattan (35,817 parcels) | 21,600 (60.3 %) | 10,234 (28.6 %) | 2,196 (6.1 %) | 1,787 (5.0 %) |
| Fez (8,049 parcels) | 6,748 (83.8 %) | 863 (10.7 %) | 187 (2.3 %) | 251 (3.1 %) |

- **Buildings:** 39,589 → 30,557 (urban 25,482, low 5,075). None stands on a productive or natural parcel, and no footprint vertex is on water.
- **Roads untouched:** terrain, water, network, blocks, parcels and ramps signatures equal TWIN-04 in all 36 regions; only buildings change.
- **RoadGraph:** the Manhattan–Fez path is 6,495 m with 1 cross-city join, unchanged.
- **Determinism:** the same decisions and signatures in growth order and in reverse order. A reload in the browser and the Reset button give the same land-use counts.
- **No switching at chunk edges:** nearby parcels within 60 m that sit across a shared edge disagree 16.1 % of the time (11,981 pairs; mean suitability step 0.046). Pairs inside one region disagree 14.1 % (97,910 pairs; step 0.034). Land use is not switched at region edges.
- **Grow / Pause / Reset:**
  - Step 35 adds `c_-4_5` (as TWIN-04), now 521 urban, 1,071 low and 132 productive parcels.
  - Pause, a real click during Auto grow, stopped growth at the step it was clicked in (37).
  - Reset reloads the same zoned stage.
- **Morphology:** the grid and organic road networks are unchanged. Manhattan keeps a dense core and grid; its far east turns low-density, the ridge and river corridors open up. Fez keeps its organic lanes with mostly dense parcels.

## 5. City-to-Nature Boundary (measured)

| Distance from an outer territory edge (a side facing an ungrown cell) | Parcels | Urban share |
| --- | --- | --- |
| 0–100 m | 4,422 | 0.556 |
| 100–250 m | 7,520 | 0.548 |
| 250–500 m | 13,443 | 0.605 |

- **Inside the territory:** the transition is real and comes from terrain, rivers, access and distance from the origin. See the close-up: the ridge in `c_2_-1` becomes a natural band with productive and low-density parcels around it.
- **At the outer territory edge the rectangular cutoff remains.** Its cause is the territory limit itself, not land-use classification, parcel generation, DNA switching or rendering. The cell beyond the edge was never grown, so it has no roads or parcels.
- **Why zoning can't soften that edge:** the land-use inputs deliberately ignore unoccupied neighbours. Reading them would make a region's result depend on when its neighbours were grown, so reloads and replays would differ. The urban share falls only slightly near the edge (0.605 to 0.556).
- **Not solved here.** Softening that edge needs a growth-time rule (for example parcels thinning toward ungrown cells, decided when the region is committed). That rule would belong to the growth model, not to zoning.

## 6. Default Presentation Build Protected

- **With zoning off, nothing changes:** all 36 regions reproduce the saved TWIN-04 signatures, in Node and in the browser. Nothing is passed to the generators.
- **TWIN-04 presentation verifier, rerun after this change:** 6 of 6. The page loads (ready 24.6 s), the camera works, Grow reaches step 35, Reset works, a reload is identical (vegetation hash 255180679, unchanged), and there are no console errors.

## 7. Performance (same device and session)

| Measure | Default | `&zoning=1` |
| --- | --- | --- |
| First region | 1.9 s | 2.0 s |
| Observation area | 4.2 s | 4.3 s |
| World ready | 24.6 s | 25.5 s |
| Longest frame gap while loading | 323 ms | 237 ms |
| Node: generate all 36 regions | 111.0 s | 108.2 s (fewer buildings to extrude) |

The added load time is about 0.9 s (+3.5 %), within run-to-run variation on this machine.

## 8. Screenshots (real runtime, seed 6202, step 34)

| Subject | File |
| --- | --- |
| Before (default), Manhattan `c_2_-1` and neighbours | ![Before](../../assets/screenshots/procedural-mini-world/twin-05-zoning-before.png) |
| After (`&zoning=1`), same camera | ![After](../../assets/screenshots/procedural-mini-world/twin-05-zoning-after.png) |
| City-to-nature close-up, before | ![Close-up before](../../assets/screenshots/procedural-mini-world/twin-05-edge-closeup-before.png) |
| City-to-nature close-up, after (ridge kept natural; productive and low parcels around it) | ![Close-up after](../../assets/screenshots/procedural-mini-world/twin-05-edge-closeup-after.png) |
| Zoning debug, land use (red urban, amber low, light green productive, dark green natural) | ![Debug](../../assets/screenshots/procedural-mini-world/twin-05-zoning-debug.png) |
| Zoning debug, whole world | ![Debug overview](../../assets/screenshots/procedural-mini-world/twin-05-zoning-debug-overview.png) |

## 9. Files

| File | Change |
| --- | --- |
| `experiments/city-of-cities/LandUse.js` (new) | `resolveLandUse`, `createLandUse` (rasters, distances, `ruleAt`, decisions), 10 parameter groups |
| `experiments/city-of-cities/landUseNoise.js` (new) | world-coordinate value noise |
| `experiments/city-of-cities/ZoningView.js` (new) | zoning debug layer |
| `experiments/city-of-cities/WorldContext.js` | `zoning` option (constructor, restore, serialise); land use through `ruleAt` in both urban paths; `outputs.landUse` counts and `layers.landUse` decisions only when on |
| `experiments/city-of-cities/main.js` | `&zoning=1` (showcase only); the flag goes to the workers through the saved state; natural parcels free for vegetation; debug dropdown; lab hooks `landUse`, `setZoningDebug` |
| `scripts/verify-twin-05.mjs` (new) | verification above |

## 10. Known Limitations

- The outer territory edge is still a rectangular cutoff (section 5). This is not claimed as solved.
- Productive land has no farm or park asset. It is open terrain ground without trees, with a minimal ground treatment.
- Pressure (distance to the origin) carries half the weight. Manhattan therefore thins mostly with distance from its origin: the east half is largely low-density. The 2,400 m half distance is an assumption (A).
- Weights, thresholds and road-share references are calibrated on seed 6202 only.
- A Grow step blocks the page for about 5 s (main thread). During Auto grow a click registers at the end of the running step.
- Natural parcels inside the city get the existing vegetation classes; no new vegetation type was added.
