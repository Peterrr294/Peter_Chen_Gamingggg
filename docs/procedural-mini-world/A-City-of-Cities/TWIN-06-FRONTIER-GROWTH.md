# TWIN-06 Frontier-Based Urban Growth

- **Date:** 2026-11-11.
- **Status:** Experimental growth mode implemented and verified: `scripts/verify-twin-06.mjs` 13 of 13.
- **Default:** off. The TWIN-04 default demo and TWIN-05 `&zoning=1` are unchanged (section 7).
- **Git:** working tree only; not committed, not deployed.
- **Evidence:** `experiments/city-of-cities/evidence/twin-06-frontier-growth.json`.

## 1. Run

- **Frontier growth:** `/experiments/city-of-cities/index.html?world=twin&frontierGrowth=1`. Add `&zoning=1` for land use (frontier profile).
- **Why this flag name:** the suggested `&frontier=1` already switches the growth-frontier outline overlay. Using it showed dashed frontier squares in the first screenshots, so the new mode uses `&frontierGrowth=1`.
- **Snapshot:** `experiments/city-of-cities/showcase/twin-06-manhattan-fez-6202.json`, built by `node --max-old-space-size=8192 scripts/build-twin-showcase.mjs --bridges --frontier`.
- **Contents:** seed 6202, Manhattan + Fez, the same scheduler and options as TWIN-04 plus `frontier`.
- **Stages, read from the snapshot:** before contact step 14, first contact step 19, last grown step 28 (30 regions).

## 2. Root Cause of the Rectangular Cutoff (diagnosed before any change)

| Candidate | Finding |
| --- | --- |
| Region selection | A whole cell is committed per growth step. That alone does not decide where roads go. |
| **Road generation** | **The cause.** The grid strategy lays avenues and cross streets across the whole square: line offsets span more than half the diagonal, clipped only by terrain and water. The organic strategy connects gates on every side and grows lanes to random buildable cells anywhere in the square. So every growth region gets roads up to all four sides, including sides that face ungrown land. |
| Parcel coverage | It follows the roads: blocks and parcels form along every generated road. Not an independent cause. |
| City influence masks | None active in the twin world (no boundary band, no fusion). |
| Rendering / terrain | They show the result but do not cause it. The committed-land tint against the darker preview is a separate visual issue (TWIN-02). |

Measured on TWIN-04 before the change:
- Buildings stand within 40 m of the region edge along **30.2 %** of the outer territory boundary.
- Road density is 8.6 km/km² in the outer 64 m against 11.0 km/km² 320–512 m inside.
- Building coverage is 0.22 against 0.27.
- Manhattan growth regions put parcels on 61 % of their buildable land.

## 3. Frontier Generation Behaviour

- **Placement:** `experiments/city-of-cities/FrontierGrowth.js` (`frontierRoads`) runs inside the existing network builder hook of a growth region, after the original generator has built its own roads and before they are finalised. The flag is saved in the region's growth context, like `entryBridges`.
- **Frontier connections:** the region's real frontier connections are the network nodes at its saved entries (inherited parent and neighbour road ends, cross-city gates).
- **Reach budget:** an edge is kept while its weighted road distance from the frontier is within a budget.
  - Reach: grid 800 m, organic 900 m.
  - Hierarchy: primary and bridge cost 0.6, secondary 1.0, lane 1.2, so arterials carry growth further.
  - Variation: the budget varies ±45 % with one world-coordinate noise field (scale 520 m, seeded by the world seed). Some corridors cross the region and continue, some branch, some stop.
- **Always kept:** the paths between two frontier nodes (through-roads and cross-city joins).
- **Connectivity pass:** only edges still joined to the frontier stay, so no orphan piece is left.
- **Untouched:** the grid and organic generators themselves, terrain, water and slope rules, ramps, and core regions (the dense centre of each city).
- **Inputs:** the region's own network, its saved entries and world coordinates. No neighbour, no growth order, no chunk id.

**Iterations on record:**
1. Reach 640 / 560 m, cost 1 / 1.5 / 1.6: growth stalled at step 9. New regions kept only 0–2 outward ports.
2. Primary cost 0.6, reach 700 / 800 m: stalled at step 16. One cause was orphan pieces, because a spatially varying budget can keep an edge behind a removed one; this was fixed by the connectivity pass. The other cause was a direction bias: Manhattan cross streets could never cross a region, so Manhattan could not grow east.
3. Secondary 1.0, lane 1.2, reach 800 / 900 m: grows 28 steps. Step 29 stalls with ordinary candidate failures (an orphan piece in the candidate's own network, an unjoined entry) once the narrower frontier offers no alternatives. The run is kept at 28 steps and the stall is recorded.

## 4. Geometry Changes (seed 6202)

| Measure | TWIN-04 | TWIN-06 |
| --- | --- | --- |
| Regions (Manhattan / Fez) | 36 (22 / 14) at step 34 | 30 (17 / 13) at step 28 |
| Edges kept in growth regions | n/a | 1,494 of 2,793 generated (107 through-road edges protected) |
| **Outer boundary with buildings within 40 m of the region edge** | **30.2 %** | **2.3 %** (with zoning 2.0 %) |
| Roads, 0–64 / 64–160 / 160–320 / 320–512 m from the outer edge (km/km²) | 8.64 / 9.71 / 11.11 / 11.00 | 0.54 / 0.81 / 2.02 / 3.81 |
| Building coverage, same bands | 0.221 / 0.250 / 0.260 / 0.270 | 0.015 / 0.026 / 0.048 / 0.090 |
| Manhattan growth regions: parcels on buildable land | 0.606 (0 of 21 below 50 %) | 0.264 (15 of 16 below 50 %) |
| Fez growth regions: parcels on buildable land | 0.150 | 0.135 |

- **Shape:** the city edge is now set by how far roads reach from the frontier, not by the chunk outline. Development rises from the outer edge inward, and urban fingers and open land coexist inside new regions.
- **Sample region, Manhattan `c_-2_1`:** parcels on buildable land fall from 0.637 to 0.052.

## 5. RoadGraph Connectivity

- **TWIN-04 default world:** unchanged. The Manhattan–Fez path is 6,495 m with 1 cross-city join.
- **TWIN-06 frontier world: no cross-city join, so no path.**
  - The cities first share an edge at step 19.
  - This time Manhattan grew into the meeting cells. A grid newcomer continues only its own lines (TWIN-01 rule), and only an organic newcomer takes cross-city gates (TWIN-04).
  - A different growth order followed from the narrower frontiers. This is reported, not hidden.
  - Restoring a join here would need the grid newcomer to accept cross-city gates. That is a planner change outside this task.

## 6. Zoning Compatibility and the Origin-Distance Review

- **Same resolver:** the frontier world uses `LandUse.js` unchanged, with the same water, slope and building constraints. No second density fade is added.
- **Frontier profile:** frontier worlds use a reduced origin weight (`LAND_USE_PROFILES.frontier`):
  - pressure 0.5 → 0.2
  - terrain 0.25, access 0.2, intensity 0.3, flood 0.35
  - same thresholds
- **The TWIN-05 profile is still used for `&zoning=1` on the TWIN-04 world**, with identical counts.
- **Review across three seeds:** frontier runs of seeds 6202 (28 steps), 6203 and 6209 (24 steps each). ρ is the rank correlation between origin distance and suitability.

| Seed / city | TWIN-05 profile: urban / low / prod. / nat. %, ρ | Frontier profile: urban / low / prod. / nat. %, ρ |
| --- | --- | --- |
| 6202 Manhattan | 85.1 / 10.3 / 1.6 / 3.0, −0.667 | 88.5 / 6.7 / 1.8 / 2.9, −0.327 |
| 6202 Fez | 83.6 / 8.4 / 2.6 / 5.4, −0.639 | 79.2 / 10.7 / 4.1 / 6.0, −0.351 |
| 6203 Manhattan | 91.7 / 4.4 / 0.9 / 2.9, −0.662 | 92.2 / 3.9 / 0.9 / 3.0, −0.340 |
| 6203 Fez | 89.6 / 8.5 / 1.0 / 0.9, −0.670 | 84.0 / 11.7 / 3.0 / 1.3, −0.240 |
| 6209 Manhattan | 88.2 / 6.8 / 1.4 / 3.6, −0.655 | 85.7 / 8.9 / 1.7 / 3.6, −0.432 |
| 6209 Fez | 86.1 / 10.1 / 2.4 / 1.3, −0.528 | 80.2 / 13.2 / 4.2 / 2.3, −0.213 |

- **Effect:** origin distance's influence on suitability roughly halves on every seed, with a similar category mix.
- **Fewer low parcels than in TWIN-05:** parcels now exist only where roads reach, so the fringe comes from the footprint itself.
- **Zoning on the TWIN-06 world:** deterministic in both orders; buildings only on urban or low parcels, none on water.
  - Manhattan: 11,180 urban, 846 low, 233 productive, 367 natural.
  - Fez: 5,184 urban, 701 low, 269 productive, 391 natural.

## 7. Determinism, Default Protection, Performance

- **Determinism:**
  - The TWIN-06 replay reproduces every saved signature in growth order and in reverse order.
  - A rebuild with the same seed and growth sequence has 0 differences outside timing fields.
  - A committed region is generated once from its saved context and never changes when a neighbour grows.
- **Defaults protected:**
  - The TWIN-04 default regenerates all 36 saved signatures.
  - TWIN-05 zoning counts are unchanged.
  - The TWIN-04 presentation verifier was rerun after this change: 6 of 6 (load, camera, Grow to step 35, Reset, identical reload with vegetation hash 255180679, no console errors).
- **Loader:** the six-worker loader opens the TWIN-06 run with all saved signatures (network excluded: known `axisDeg` rounding).
- **Grow and Reset:** Grow from the contact stage adds the same region as the saved run (step 20, `c_-2_2`), and Reset reloads the stage.

| Measure (same device, same session) | TWIN-04 default | TWIN-06 frontier |
| --- | --- | --- |
| First region | 2.0 s | 1.2 s |
| Observation area | 4.3 s | 3.3 s |
| World ready | 25.0 s | 15.4 s (30 regions, fewer buildings) |
| Longest frame gap while loading | 311 ms | 199 ms |
| Build in Node | 189 s for 34 steps (5.6 s per step) | 73 s for 28 steps (2.6 s per step) |

## 8. Screenshots (real runtime, seed 6202, same cameras)

| Subject | File |
| --- | --- |
| Before: TWIN-04 default, top view | ![Before overview](../../assets/screenshots/procedural-mini-world/twin-06-overview-before.png) |
| After: TWIN-06, top view | ![After overview](../../assets/screenshots/procedural-mini-world/twin-06-overview-after.png) |
| Before: Manhattan around `c_-2_1` | ![Before close](../../assets/screenshots/procedural-mini-world/twin-06-frontier-before.png) |
| After: same camera | ![After close](../../assets/screenshots/procedural-mini-world/twin-06-frontier-after.png) |
| After with zoning (frontier profile), same camera | ![After zoning](../../assets/screenshots/procedural-mini-world/twin-06-frontier-zoning-after.png) |
| Zoning debug on the frontier world | ![Zoning debug](../../assets/screenshots/procedural-mini-world/twin-06-zoning-debug.png) |

## 9. Files

| File | Change |
| --- | --- |
| `experiments/city-of-cities/FrontierGrowth.js` (new) | `frontierRoads` (4 parameter groups) |
| `experiments/city-of-cities/FootprintMetrics.js` (new) | edge coincidence, edge profiles, coverage (analysis only) |
| `experiments/seed-terrain/NetworkGenerator.js` | `growth.frontier` hook next to the WORLD-04b hook (opt-in) |
| `experiments/city-of-cities/WorldContext.js` | passes the frontier rule for flagged regions; saves and restores `growth.frontier`; land-use profile selection |
| `experiments/city-of-cities/MorphologicalGrowth.js`, `WorldGrowthController.js`, `RoadGrowthFrontAdapter.js` | option, per-region flag, reset keeps it, cache key |
| `experiments/city-of-cities/LandUse.js` | `LAND_USE_PROFILES` (`twin05` unchanged, `frontier`) |
| `experiments/city-of-cities/main.js` | `&frontierGrowth=1`; stages read from the snapshot; the stage switch keeps the other URL flags (it used to drop `&zoning=1`) |
| `scripts/build-twin-showcase.mjs` | `--frontier`, `--seed=`, `--steps=`, `--out=`; frontier runs record a stall and their real stages |
| `scripts/verify-twin-06.mjs` (new) | verification above |

## 10. Known Limitations

- **No cross-city join in the frontier world** (section 5). The TWIN-04 default keeps its join.
- **Growth stops at step 28** on seed 6202 (step 29: no candidate passes validation). Seeds 6203 and 6209 grew 24 steps without a stall.
- **Core regions are not pruned.** Their square outline is still visible where a neighbouring growth region stayed open. This is a deliberate choice (dense centre near the origin), not solved.
- **Straight segments remain.** Edges shared with a parent are always fully joined, so a straight line can appear there when the parent was dense.
- **Reach and costs are prototype assumptions (A)**, calibrated on the seed 6202 growth run (three iterations recorded). Frontier regions are much sparser than TWIN-04: Manhattan growth regions fall from 61 % to 26 % parcel coverage.
- **The committed-land tint against the terrain preview** still shows the territory outline in overviews. It is a visual issue only, not counted as a fix.
