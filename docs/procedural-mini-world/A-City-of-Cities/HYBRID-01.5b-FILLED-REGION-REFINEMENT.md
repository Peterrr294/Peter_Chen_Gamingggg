# HYBRID-01.5b Filled Region Boundary Refinement


> **Files moved (HYBRID-CORE-01):** the copied water formula in `waterField.js` was replaced by `environment.js` `waterField`; marching squares and regions are now in `experiments/hybrid-core/areaBoundary.js`. See [HYBRID-CORE-01-CONTINUOUS-GEOMETRY.md](./HYBRID-CORE-01-CONTINUOUS-GEOMETRY.md).

- **Date:** 2026-11-12.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-01-5b.mjs`: 12 of 12;
  - regressions on the final code: `verify-hybrid-01.mjs` 16 of 16 and `verify-hybrid-01-5.mjs` 16 of 16 (saved as `evidence/hybrid-01-regression-after-01-5b.json` and `evidence/hybrid-01-5-regression-after-01-5b.json`; the original HYBRID-01 and HYBRID-01.5 evidence and screenshots are kept unchanged).

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-01-5b.json`.
- **Question:** why do the filled water and terrain patches still show stair steps after HYBRID-01.5, and can the filled regions follow a valid continuous boundary that the city's constraints also use?
- **Answer:** yes.
  - The water fill now follows the true continuous water boundary: max deviation 0.01 m, against up to 3.8 m before.
  - Steep-ground patches follow a contour of the slope field.
  - The HYBRID water exclusion (roads and buildings) now uses the same boundary as the fill.

## 1. Root Cause of Each Remaining Jagged Fill

| Layer | What it was in HYBRID-01.5 | Why it stayed jagged |
| --- | --- | --- |
| Light-blue water fill | Marching squares on the 4 m terrain fields, crossings at "water level meets terrain" | In this continuous world, water is decided by `p00b-road-front/environment.js`: `elevation < seaLevel` OR `\|river fBm\| < riverHalfWidth`. The terrain layer only receives the **Boolean** (`waterSurface = elevation + 1` where wet, `NaN` elsewhere). The "level" was therefore always 1 m above the wet sample, and the crossing collapsed onto the 5 % / 95 % clamp: a contour of a Boolean, so stepped. |
| Shoreline stroke | The edges of that same contour | Same cause; stroke and fill shared geometry, both stepped. |
| Gray-green patches (southeast) | Per-pixel tint where `slope > 10°` in the 4 m terrain image | Raster cells with a threshold, enlarged and blurred by image scaling. The slope field itself is continuous (central differences of height). |
| Canals, quays, roads | Already polylines (HYBRID-01.5) | Not part of this task. |

**Not a cause:** canvas drawing primitives. There was no cell-by-cell rectangle drawing; the steps were in the geometry.

## 2. Implementation

### Continuous water field (`waterField.js`, new)

- **Why a copy:** the two continuous quantities behind the water rule (`elevation`, river `r`) are private to `environment.js` (`core`). Exporting them would change a shared module, so the HYBRID experiment reproduces the same formula from the same seeded noise.
- **The field:** `phi = min(elevation − seaLevel, (r − riverHalfWidth) · 2800)`. It is negative exactly where the rule says water, and supports both water sources (sea and river).
- **Proven identical:** for all 66,049 samples of the cell, the class and the height equal the terrain layer's (0 mismatches). All water in this cell is river.

### Filled regions (`regionGeometry`, `marchingSquares`)

- **Water lattice:**
  - A 2 m lattice aligned with the 4 m grid, so every mask sample is a lattice vertex.
  - At mask samples the sign is the mask's; every edge crossing is refined by 18 bisection steps on `phi`, so each boundary vertex lies on the true boundary (|phi| < 1e-5).
  - Saddles are decided by `phi` at the cell centre.
- **Fill and stroke from one geometry:** the fill polygons (partial cells, plus full cells merged per row) and the stroke segments are the same geometry. Rings, holes and multiple components follow from the per-cell union; nothing is unioned or clipped afterwards.
- **Steep ground:** the same marching squares on the 4 m slope field at the main-road limit (10°), with linear crossings between real slope values. This is a real scalar, not a Boolean.
- **Where it runs:** built once in the worker at start-up (66–80 ms) and drawn once per resize (4 ms).

### Water exclusion uses the same boundary (`hybridGenerator.js`)

The shared generators decide water on 4 m samples. Measured against the true boundary, the HYBRID-01.5 city had:

- 13 land-road samples (1 m spacing) inside the water, all at Manhattan grid dead ends;
- 4 buildings touching the water.

The HYBRID composition now applies the same field (`EXACT_WATER`):

- **Dead-end streets:** dead-end land roads are trimmed back to 1 m from the true water. A stub that would end shorter than 4 m is removed; it is a dead end, so connectivity cannot change. Junction ends never move.
- **Buildings:** buildings whose footprint (corners, centroid, edges every 1 m) touches the true water are removed.
- **Effect in the baseline:** 3 ends trimmed, 2 stubs removed, 4 buildings removed.

### Switches

- `?fill=cell` gives the HYBRID-01.5 fill and city exactly (no exclusion).
- `?refine=0` gives the HYBRID-01 original.
- The worker receives `exactWater` with every Apply.

### What is not smoothed

The Manhattan grid, block, parcel and building polygons, bridge ends and control points are not smoothed. Trimming only shortens dead ends at the water.

## 3. Files Modified

- **New:**
  - `experiments/hybrid-dual-mobility/waterField.js`;
  - `scripts/verify-hybrid-01-5b.mjs`.
- **Changed (HYBRID only):**
  - `hybridGenerator.js` (`EXACT_WATER`, dead-end trimming, building exclusion, `exactWater` input);
  - `hybridWorker.js` (`regions` at start-up, `exactWater` per Apply);
  - `hybrid.js` (filled regions from the worker, `?fill=cell`, no per-pixel steep tint in field mode).
- **Unchanged:** `seed-terrain/`, `growing-world/`, `p00b-road-front/environment.js`, `city-of-cities/`, the film and Firebase.

## 4. Same-Camera Comparisons

Seed 6202, cell (2, 1), baseline control points, Grid-Oriented. "Before" is `?fill=cell`, the HYBRID-01.5 state. Close-ups are crops of the same camera, not a different zoom. There is no separate river junction in the window (one river, no branch), so the close-up uses the river bend at the main-road bridge.

| View | Before (HYBRID-01.5) | After |
| --- | --- | --- |
| Full 512 m city | ![full before](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-full-before.png) | ![full after](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-full-after.png) |
| North riverbank (x 1792–1972, z 880–1000) | ![bank before](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-bank-before.png) | ![bank after](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-bank-after.png) |
| River bend at the bridge (x 1990–2170, z 940–1060) | ![bend before](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-bend-before.png) | ![bend after](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-bend-after.png) |
| Southeast steep patches (x 2140–2288, z 1080–1264) | ![steep before](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-steep-before.png) | ![steep after](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-steep-after.png) |
| Filled regions only (all lines hidden) | — | ![fill after](../../assets/screenshots/procedural-mini-world/hybrid-01-5b-fill-after.png) |

## 5. Measured Boundary Artifacts (study window)

Deviation is measured from the true water boundary: |phi| / |∇phi| at 3 points per segment.

| Boundary | Length | Sharp turns ≥ 45° per 100 m | Axis-aligned share | Mean / p95 / max deviation |
| --- | --- | --- | --- | --- |
| Water, raster pixels (HYBRID-01) | 1,560 m | 10.45 | 1.00 | 0.93 / 1.88 / 2.20 m |
| Water, Boolean-mask contour (HYBRID-01.5) | 1,458 m | 8.16 | 0.61 | 1.43 / 3.18 / 3.80 m |
| Water, continuous-field contour (now) | 1,304 m | 0 | 0.07 | 0.00 / 0.00 / 0.01 m |
| Steep patches, raster pixels (HYBRID-01.5) | 792 m | 12.12 | 1.00 | — |
| Steep patches, slope contour (now) | 613 m | 1.80 | 0.09 | — |

The 1.8 remaining turns per 100 m on steep patches are real corners of small slope islands on the 4 m slope samples.

## 6. Geometry Validity (`scripts/verify-hybrid-01-5b.mjs`, 12 of 12)

1. **Field fidelity:** 0 class and 0 height mismatches over 66,049 samples.
2. **Fill matches the water constraint:** 2,333 wet samples all inside or on the filled polygons; 0 dry samples inside (point-in-polygon on the union).
3. **Boundary vertices on the true boundary:** max |phi| 7e-6.
4. **Stroke on fill edges:** all 862 shoreline segments are edges of fill polygons.
5. **Topology:**
   - 2 continuous boundary lines ending only at the computed extent, the same pieces as before;
   - 0 branch points and 0 self-crossings;
   - no new islands.
6. **Steep patches:** match all 327 steep samples; 14 boundary pieces (11 closed rings); 0 self-crossings.
7. **Artifacts drop:** the table above.
8. **Exclusion:**
   - With it: 0 land-road samples and 0 building footprints in the true water; bridges still end on land and span water.
   - Without it: the city equals HYBRID-01.5 exactly.
9. **Interaction:** drag + Apply equals Node; Undo, Reset (exact) and Save state work.
10. **Performance:** see below.
11. **Browser:** 0 errors.
12. **Validity with the exclusion:**
    - land components 2 → 2 (baseline) and 1 → 1 (edited); main road connected;
    - same water network and 8 bridges; 0 refused crossings;
    - parcels valid;
    - deterministic.

## 7. Performance (same machine, warm dev server)

| Measure | Before (`?fill=cell`) | After |
| --- | --- | --- |
| First city after page open | 2,548 ms | 2,546 ms |
| Region geometry (worker, once at start-up) | — | 66–80 ms |
| Filled-region layer draw (once per resize) | 46 ms | 4 ms |
| Apply click to result | about 2.8 s (HYBRID-01.5) | 2,756 ms |
| Drag frame max / mean | about 17 / 11 ms (HYBRID-01.5) | 17.0 / 11.5 ms |

## 8. Remaining Limitations

- **A copied formula:** the water field copies the private formula of `environment.js`. If that module changes, `waterField.js` must change too. Check 1 of the verifier fails loudly if they drift.
- **4 m decisions in the shared generators:** the generators still decide water and buildability on 4 m samples. The HYBRID exclusion fixes what reaches the city (trimmed dead ends, removed buildings), but parcels near the bank can still extend to the true water. Only building footprints are checked.
- **Steep patches:** they follow the 4 m slope samples (central differences), not an analytic slope. Small islands of one or two samples stay small rounded patches.
- **Display only:** the continuous water fill exists only in the HYBRID page; other experiments still draw their own terrain.
- **Sea:** the cell has no sea water. The field supports it, but it was not exercised here.

## 9. Next

Human review. HYBRID-02 is not started.
