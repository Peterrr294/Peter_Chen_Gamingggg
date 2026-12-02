# HYBRID-01.5 Geometry Refinement


> **Files moved (HYBRID-CORE-01):** `geometryRefine.js` is now `experiments/hybrid-core/continuousGeometry.js` and `areaBoundary.js`. See [HYBRID-CORE-01-CONTINUOUS-GEOMETRY.md](./HYBRID-CORE-01-CONTINUOUS-GEOMETRY.md).

- **Date:** 2026-11-12.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-01-5.mjs`: 16 of 16;
  - HYBRID-01 interaction regression `scripts/verify-hybrid-01.mjs`: 16 of 16;
  - `npm run build` bundles the page.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:**
  - `experiments/hybrid-dual-mobility/evidence/hybrid-01-5.json`;
  - the regression run on the refined code: `experiments/hybrid-dual-mobility/evidence/hybrid-01-regression-after-01-5.json` (the original `hybrid-01.json` and its screenshots are kept unchanged).
- **Question:** can the shorelines, waterways and main-road corners of HYBRID-01 become visibly cleaner at the same zoom without losing topology, validity, determinism or interactive speed?
- **Answer:** yes.
  - Sharp turns (≥ 45°) inside the study area drop from 61 to 0 on the canals and from 58 to 0 on the Venice quays and lanes.
  - On the main road they drop from 42 to 11 with the default Grid-Oriented preset, and to 0 with the other two presets.
  - The water body is now drawn from an interpolated contour instead of 4 m pixels.
  - All network, bridge, building and parcel checks hold, and Apply is as fast as before.

## 1. Root Cause of Each Artifact

| Visible artifact | Actual source | Category |
| --- | --- | --- |
| Brown stepped "shoreline" | The Venice **quay road** (brown line), not the water edge. `canalStreet` routes quays with a 4-neighbour least-cost search on the 4 m grid, and `simplifyValid` uses a 3 m Douglas–Peucker tolerance, below the 4 m step, so single-cell stairs survive. | Grid-based path discretization, plus too little simplification |
| Stepped light-blue water edge | The page painted the per-cell water mask as an image (one pixel per 4 m cell, blurred by scaling). | Raster water boundary, plus rendering |
| Stepped blue canal line | Same as the quays: a 4-neighbour least-cost path in water, simplified at 3 m. | Grid-based path discretization |
| Zigzag main road | The HYBRID-01 planner searches 8 directions on the 4 m grid; only exactly collinear points were removed. | Grid-based path discretization |
| White rings inside the main road at joins | Each road piece drew its white casing and then its fill, so the next piece's casing covered the previous fill. | Road drawing (rendering only) |

Not a cause: polygon simplification of blocks, parcels and buildings (0.15–0.3 m tolerances).

## 2. Algorithms Selected

All new code is in `experiments/hybrid-dual-mobility/`. No shared generator was edited.

### Shoreline (P0): marching squares on the mask rule

- **What it is:** the water body is drawn from a marching-squares contour of the same rule that defines the water mask: wet where height < water surface.
- **Crossing point:** on each wet–dry grid edge, the point where the wet sample's water level meets the linearly interpolated terrain height.
- **Clamping:** the point is kept strictly between the two samples (5–95 %). The drawn line therefore separates exactly the same wet and dry samples that the generators use for buildability and collisions. It is not a separate decorative shoreline.
- **Rendering:** the fill and the outline are drawn once per resize into an offscreen layer (27 ms).

### Waterways and quays (P1): validity-constrained string pulling, then Chaikin

Inside the existing `growth.transition` hook, before the main road and grid are inserted, every Venice canal, quay and lane edge is refined in two steps:

1. **String pulling.** From each kept vertex, jump to the farthest later vertex whose chord:
   - stays within a deviation bound of the original line (canals 6 m, roads 4.5 m), and
   - is valid every 1 m.
2. **Chaikin corner cutting.** Two rounds, cut ≤ 8 m (canals) or 6 m (roads). A round is kept only if every 1 m sample is still valid.

Rules that bound the refinement:

- **Validity:**
  - Canal: on water, and at least as far from land as the original line (up to 2 cells), so narrow canals cannot collapse.
  - Road: dry, slope ≤ 15° (the canal-street limit), and at least as far from water as the original line (up to 2 cells).
- **Fixed points:** edge ends are graph nodes and never move. These are junctions, canal ends and bridge landings, so topology and bridge landings are preserved. Interior vertices that coincide with a node are also fixed.
- **Crossing guard:** an edge whose refined line would create a crossing that did not exist before is reverted to its original line. This happened 0 times.
- **Fallback:** any edge whose original line fails its own validity test is left unchanged. This happened 0 of 73 times.

### Main road (P2): cost-aware string pulling, then Chaikin

- **Search unchanged:** the 4 m, 8-direction search is the same; its raster path is still the authoritative candidate.
- **Shortcut rule:** each land run between a control-point cell and a bridge abutment is straightened. A shortcut must:
  - be dry with slope ≤ 10° every 1 m;
  - stay within 8 m of the raster path;
  - cost no more than 110 % of the path it replaces, under the same preset weights.
- **Corners:** then cut (≤ 10 m) and re-validated sample by sample. If validation fails, the earlier valid alignment is kept.
- **What is never touched:**
  - Control-point cells and bridge pieces never move.
  - The Manhattan grid is not smoothed.
- **Same planner for preview and result:** the page preview and the worker call the same planner, so the preview is still exactly what Apply builds.

### Connectivity guard (found by validation)

- **Problem:** a shorter refined main road shifts the 160 m district. In the Shortest Valid scenario, one more Venice lane then gave way, and a Venice fragment east of the study area lost its link.
- **Guard:** with refinement on, a removed Venice lane is restored (through the same crossing rules) when its removal leaves a land piece cut off from the main road's component.

### Rendering

All casings of a road class are drawn first, then all fills (likewise for bridges). This removes the white rings.

### Switch

`?refine=0` (page) and `refine: false` (generator) give the original HYBRID-01 geometry, identical to its signatures.

## 3. Modified Files

- **New:**
  - `experiments/hybrid-dual-mobility/geometryRefine.js`;
  - `scripts/verify-hybrid-01-5.mjs`.
- **Changed, HYBRID experiment only:**
  - `routePlanner.js` (`ROUTE_REFINE`, the `refine` option);
  - `hybridGenerator.js` (Venice refinement, connectivity guard, geometry metrics, `refine` input);
  - `hybridWorker.js` (passes `refine` and `waterSurface`);
  - `hybrid.js` (contour water layer, drawing order, `?refine=0`, refine flag in saved state).
- **Unchanged:**
  - every file in `seed-terrain/`, `growing-world/` and `city-of-cities/`;
  - the twin world, the procedural film and Firebase.

## 4. Screenshots (same camera and zoom; seed 6202, cell (2, 1), baseline control points, Grid-Oriented)

| | |
| --- | --- |
| A · original geometry (`?refine=0`) | ![A](../../assets/screenshots/procedural-mini-world/hybrid-01-5-a-original-before.png) |
| A2 · original networks only (for comparison with C) | ![A2](../../assets/screenshots/procedural-mini-world/hybrid-01-5-a2-networks-before.png) |
| B · refined shoreline only | ![B](../../assets/screenshots/procedural-mini-world/hybrid-01-5-b-shoreline-after.png) |
| C · refined waterways, quays, lanes and main road | ![C](../../assets/screenshots/procedural-mini-world/hybrid-01-5-c-networks-after.png) |
| D · full refined hybrid city | ![D](../../assets/screenshots/procedural-mini-world/hybrid-01-5-d-city-after.png) |

## 5. Geometry Validation (`scripts/verify-hybrid-01-5.mjs`)

Five scenarios, original vs refined:

- baseline;
- point 2 moved to (1980, 960);
- Shortest Valid;
- Terrain-Sensitive;
- moved + Terrain-Sensitive.

| # | Check | Result |
| --- | --- | --- |
| 1 | Shoreline continuity | 400 contour segments form 2 lines that end only at the computed extent; 0 branch points; 0 vertices that fail to separate a wet and a dry sample |
| 2 | No new self-intersections | Contour 0; every road and canal polyline 0; parcels 0 (all scenarios) |
| 3 | Water network | Same canal end nodes, 1 component, 0 land–water shared nodes |
| 4 | Land connectivity | Components refined ≤ original in every scenario (2 → 2, 1 → 1, 2 → 2, 2 → 2, 1 → 1); main road always in one component |
| 5 | Bridge landings | Same 8 bridges at the same landing points; every landing is a land-road end node; all over water, all ending on land |
| 6 | Road / water | 0 land-road samples on water before and after; 0 refused crossings |
| 7 | Building / water and road / building | 0 building centroids in water; 1 footprint vertex on water before and after; 5 buildings crossed by roads before and after (all pre-existing Venice secondary roads) |
| 8 | Parcels | 0 zero-area and 0 self-intersecting parcels |
| 9 | Control points and main road | Every control-point cell is a main-road end; refined main road dry and ≤ 10° every 1 m; bridge pieces identical; in the page, drag + Apply equals Node (refined and original) |
| 10 | Deterministic Reset | Reset after an edit reproduces the initial city exactly (refined and original) |
| 11 | Same input, same geometry | Identical signatures and render geometry |
| 12 | Original project unchanged | `refine: false` reproduces the HYBRID-01 baseline signatures `9DDC91B1 / E5CEF26C / 607DC5E4 / 85A9E86F`; no shared generator edited |
| S | Smoothness | Sharp turns ≥ 45° (original → refined): canals 61 → 0, Venice 58 → 0, main 42 → 11 (Grid-Oriented), 12 → 0 (Shortest), 44 → 0 (Terrain-Sensitive) |
| P, E | Performance, browser errors | See below; 0 errors |

**Regression:** the HYBRID-01 verifier passes 16 of 16 on the refined code (drag, invalid preview, Apply, layer toggles, Undo, Reset, Save state).

## 6. Performance (measured, same machine, warm dev server, 1500 × 960 page)

| Measure | Original (`?refine=0`) | Refined |
| --- | --- | --- |
| First city after page open | 2,563 ms | 2,514 ms |
| Apply click to result (point 2 moved) | 2,929 ms | 2,806 ms |
| Worker generation for that Apply | 2,822 ms | 2,707 ms |
| Drag frame, mean / max | 12.5 / 15.8 ms | 10.7 / 17.0 ms |
| Route preview, max | 13.5 ms | 15.1 ms |
| Water contour layer (once per resize) | — | 27 ms |
| Node generation, baseline / moved | 2,148 / 2,669 ms | 2,590 / 2,495 ms |

There is no measurable regression. Run-to-run variation is about ±300 ms.

## 7. Known Remaining Limitations

- **Shoreline:** where the bank is very flat, the clamped crossing still leaves small notches at the 4 m sample spacing. The line is kept exact to the water rule rather than smoothed further, because a smoother line would no longer match the mask that controls buildability.
- **Main road, Grid-Oriented:** the default preset keeps some 0° / 45° alternation (11 sharp turns in the baseline). Straightening it further would cost more than 10 % above the preset's own cost, which would change the route's meaning. Points where two legs meet (the control points) keep their corner.
- **Pre-existing overlaps:** 5 buildings crossed by Venice secondary roads, and 1 footprint vertex on water. Both are pre-existing canal-street behaviour, unchanged by this task.
- **Second land component:** 4 Manhattan grid edges west of the study area, x 1590–1750 (pre-existing; the HYBRID-01 report wrongly called it a Venice fragment).
- **Raster-based checks:** water and slope are still sampled per 4 m cell (nearest cell); refinement is validated at 1 m steps against that raster.
- **Page only:** the refined water body and lines exist only in the HYBRID page. Other experiments still use the generator output as before.

## 8. Next

Human review. HYBRID-02 is not started.
