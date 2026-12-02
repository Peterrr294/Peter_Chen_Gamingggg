# HYBRID-CORE-01 Continuous Geometry Contract

- **Date:** 2026-11-12.
- **Status:** Implemented and verified: `scripts/verify-hybrid-core-01.mjs` 20 of 20. Pending review.
- **Regressions on the final code:**
  - `verify-hybrid-01.mjs` 16 of 16, `verify-hybrid-01-5.mjs` 16 of 16, `verify-hybrid-01-5b.mjs` 12 of 12 (saved as `evidence/hybrid-*-regression-after-core-01.json`; the original evidence and screenshots of those tasks are kept unchanged);
  - `verify-p00b-road-front.mjs` 43 of 43, an existing `environment.js` consumer. Its record equals the earlier one in every signature; only timing fields differ.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-core-01.json`. The before state is `hybrid-core-01-node-before.json` and `hybrid-core-01-capture-before.json`, recorded on the code before this task.
- **Principle:** discrete computation is allowed. Unnecessary discretization artifacts in the resulting city geometry are not.

## 1. What Changed

| Before | After |
| --- | --- |
| `hybrid-dual-mobility/waterField.js` copied the private elevation and water formula of `environment.js` (maintenance risk) | `environment.js` exposes the authoritative field (additive); the copy is deleted |
| Geometry helpers lived inside one experiment (`geometryRefine.js`, `waterField.js`) | Two small shared modules in `experiments/hybrid-core/` (296 lines), moved from those files |
| Corner cutting was validated per run: one invalid sample dropped the smoothing of the whole run | Validated corner by corner |
| Every corner was rounded, including deliberate ones | Intentional corners are detected on the raw input and never moved or rounded |
| Marching squares could break a ring when the field was exactly 0 on a lattice vertex | Such crossings snap to the vertex; zero-length pieces are dropped |
| The study context was cached for one cell only | Cached per seed and cell, so other terrains can be tested |

The HYBRID-01 composition, the Manhattan and Venice generators, the search resolution and the UI are unchanged.

## 2. Shared Interfaces

### `p00b-road-front/environment.js` (backward-compatible extraction)

- `createEnvironment(seed).waterField(x, z)` returns `{ elevation, phi, source, sea, river }`:
  - `phi = min(elevation − seaLevel, (r − riverHalfWidth) · RIVER_PHI_SCALE_M)`;
  - `phi < 0` exactly when `isWater` is true;
  - `source` is `'sea'`, `'river'` or `'land'`, the same as `sample().constraint` for water.
- `sampleWaterField(x, z, seed)` is the cached module-level form, like `sampleEnvironment`.
- `RIVER_PHI_SCALE_M = 1 / (1.5 · riverFreq)` = 2,800 m. It only scales the river term near its zero line and does not move the boundary.
- **Compatibility:** the formula, `ENV` and every existing function are unchanged. A fingerprint of all public outputs (14,400 points, 4 seeds) is identical before and after (`668f0510ff375eee563ea0fb`). No consumer enumerates the environment object.

### `hybrid-core/areaBoundary.js` (area boundaries)

| Function | Meaning |
| --- | --- |
| `waterFieldOf(seed)` | Cached `{ phi, sample }` from `environment.js` |
| `marchingSquares({ value, x0, z0, step, c0..r1, exact })` | Inside where value < 0. Lattice aligned with the planning grid; crossings bisected on `exact`. Returns fill polygons (partial cells, plus full cells merged per row) and boundary segments that are edges of those polygons. Handles rings, holes, islands and several components; saddles are decided by the exact field. |
| `regionGeometry(fields, window, seed)` | Water (2 m lattice, exact field) and steep ground (4 m slope field at 10°) for a page |
| `waterContour(fields, window)` | Legacy HYBRID-01.5 contour, kept only for the `?fill=cell` comparison; not authoritative |

### `hybrid-core/continuousGeometry.js` (lines and networks)

| Function | Meaning |
| --- | --- |
| `segmentValid`, `polylineValid` | Every 1 m sample must pass the authoritative predicate `ok(x, z)` |
| `refineRun(pts, ok, opts)` / `refinePolyline(pts, fixed, ok, opts)` | Intentional corners fixed, then string pulling within `tol` (optional `costOk`), then Chaikin corner cutting (≤ `maxCut`) validated corner by corner. The final polyline is re-validated; fallback is the pulled line, then the input. |
| `intentionalCorners(pts, { minDeg, minSegM })` | Collinear grid steps merged into runs; a turn ≥ 60° between runs ≥ 12 m is design geometry |
| `refineGraphEdges(builder, { select, okFor, optsFor, ignore })` | Refines GraphBuilder edges in place. Ends and node-coincident vertices are fixed; an edge that would create a new crossing is reverted. |
| `trimDeadEndsToField(builder, phi, { clearM, minEdgeM })` | Dead-end land roads trimmed to `clearM` from the true water; stubs shorter than `minEdgeM` are removed |
| `footprintTouches(poly, phi)` | Footprint (corners, centroid, edges every 1 m) against `phi < 0` |
| `turnProfile`, `turnCount`, `stairCount`, `joinSegments`, `properCrossings`, `createGeometryField` | Measurement and clearance helpers |

## 3. Data Layers (separation of computation and geometry)

| Layer | Example | Rule |
| --- | --- | --- |
| A. Discrete planning data | 4 m terrain fields, least-cost cell paths, the 4 m water mask | Used to find and decide; never handed downstream as final geometry |
| B. Authoritative generated geometry | Refined polylines in the RoadGraph, exact-water exclusion, blocks / parcels / buildings built from them | Continuous; validated against the authoritative predicates (`waterField`, slope limit, clearance) |
| C. Rendered geometry | Water and steep fill, shoreline stroke, road strokes | Drawn from B or from the same field as B; never a separate decorative edge |

The planning mask and the authoritative field are proven identical at every planning sample (verifier A4), so a decision made on layer A never contradicts layer B.

## 4. Geometry Contract for New Road and Water Generators

1. **Control geometry:** accept designer control points or curves where they apply. They are mandatory vertices.
2. **Continuous output:** a cell path (layer A) must pass through `refinePolyline` / `refineGraphEdges` with a predicate for the generator's own hard rules, or produce continuous geometry directly. Area boundaries come from `marchingSquares` on a continuous field.
3. **Mandatory topology:** edge ends, junctions, bridge landings, control points and intentional corners never move. A refinement that adds a crossing is reverted.
4. **Authoritative validation:** water is `environment.waterField` (or a field proven equal to it), checked every 1 m. Never use a per-cell mask, or a smoothed Boolean, as the final water test.
5. **One geometry downstream:** blocks, parcels, buildings, collisions and rendering all read layer B. The fill and its stroke share vertices.
6. **Determinism:** no randomness in refinement; the same inputs give identical signatures and render geometry.
7. **No staircases at the presentation scale (512 m window, 1500 × 960 page):** see the acceptance criteria below.
8. **Preserved design geometry:** Manhattan grid streets are inserted unchanged and are never smoothed. Orthogonal parcels and building footprints are not smoothed.

### Practical acceptance criteria (per study window)

| Measure | Criterion |
| --- | --- |
| Stair turns (≥ 45° next to a segment ≤ 1.5 × grid spacing) on canals, quays and lanes | 0 |
| Stair turns on a designer main road | Not more than the unrefined route. A route-cost rule may keep some (it is reported). |
| Water boundary deviation from the true boundary (\|phi\| / \|∇phi\| at segment midpoints) | Max ≤ 0.5 m |
| Water boundary topology | Closed rings or lines ending at the extent; 0 branches; 0 self-crossings; same number of pieces as the planning mask |
| Roads (1 m samples) and building footprints in the authoritative water | 0 |
| Bridges | Over water, ending on land, each landing a land-road end node |
| Land components | Not more than the unrefined network |
| Performance | Apply and first result within 20 % of the unrefined version; drag preview < 50 ms per frame |

No promise of perfect curves at arbitrary zoom: boundary pieces are 2 m chords and road corners are cut to a few metres.

## 5. Tests (`scripts/verify-hybrid-core-01.mjs`, 20 of 20)

| # | Check | Result |
| --- | --- | --- |
| A1 | `environment.js` backward compatible | Fingerprint identical; only the new key `waterField` |
| A2 | `waterField` = classification and levels | 14,400 points, 0 mismatches (phi sign, elevation, sea/river source) |
| A3 | No duplicated environment formula | 6 HYBRID files scanned, 0 hits |
| A4 | Planning mask = authoritative field | 66,049 samples, 0 mismatches |
| B1 | Intentional corner | The exact 90° corner between 80 m legs survives; staircase stair turns 16 → 0 |
| B2 | Narrow canal (6 m corridor) | Never leaves the corridor (1 m samples); stair turns 30 → 0 |
| B3 | Mandatory vertices | Fixed vertices present exactly |
| B4 | Rings, holes, islands | Annulus plus separate disc: 3 closed rings, 0 branches, 0 crossings, \|phi\| ≤ 8e-6, area within 0.1 % |
| C1 | Validity, 6 scenarios on seed 6202 (3 presets × original / edited points) | All valid |
| C2 | Components vs before | 2 → 2 and 1 → 1 in every scenario |
| C3 | Authoritative water | 0 road samples, 0 buildings in all 6 |
| C4 | Bridges | Same 8 bridges, all landed on road ends |
| C5 | Control points, main road, grid | Control-point cells are main-road ends; main road dry and ≤ 10° at 1 m; grid streets straight |
| C6 | Artifacts | Stair turns never increase; Grid-Oriented 11 → 9 (baseline) and 20 → 18 (edited); others 0 → 0; intentional corners now kept 1–3 per scenario (before: 0, all rounded) |
| C7 | Determinism | Identical |
| D1 | Second terrain: seed 99173, cell (1, 0), with sea (12,215 samples) and river (1,818) | All 3 presets valid, deterministic, bridges landed; components 1 → 1, 2 → 1, 1 → 1 |
| D2 | Second terrain, water and artifacts | Unrefined: 4 road samples and 7–8 buildings in the true water. Refined: 0 and 0. Stair turns 74 → 9, 56 → 0, 76 → 0. |
| E1 | Page interaction | Drag + Apply = Node; Undo; Reset exact; all three presets apply |
| E2 | Performance | See section 7 |
| E3 | Browser errors | 0 |

## 6. Screenshots (same camera and zoom; seed 6202, cell (2, 1), baseline points, Grid-Oriented)

"Before" is the code at the start of this task (HYBRID-01.5b). Crops are of the same camera.

| View | Before | After |
| --- | --- | --- |
| Full city | ![full before](../../assets/screenshots/procedural-mini-world/hybrid-core-01-full-before.png) | ![full after](../../assets/screenshots/procedural-mini-world/hybrid-core-01-full-after.png) |
| River edge and quay (water fill polygons) | ![river before](../../assets/screenshots/procedural-mini-world/hybrid-core-01-river-before.png) | ![river after](../../assets/screenshots/procedural-mini-world/hybrid-core-01-river-after.png) |
| Bridge and landings | ![bridge before](../../assets/screenshots/procedural-mini-world/hybrid-core-01-bridge-before.png) | ![bridge after](../../assets/screenshots/procedural-mini-world/hybrid-core-01-bridge-after.png) |
| Organic main-road corners | ![corners before](../../assets/screenshots/procedural-mini-world/hybrid-core-01-corners-before.png) | ![corners after](../../assets/screenshots/procedural-mini-world/hybrid-core-01-corners-after.png) |
| Manhattan grid (unchanged by design) | ![grid before](../../assets/screenshots/procedural-mini-world/hybrid-core-01-grid-before.png) | ![grid after](../../assets/screenshots/procedural-mini-world/hybrid-core-01-grid-after.png) |

The visible difference at this scale is small by design: this task consolidates the HYBRID-01.5 and 01.5b quality into a contract. The changes are kept intentional corners and two fewer residual stair turns on the Grid-Oriented main road.

## 7. Performance (same machine, warm dev server; before = code at the start of this task)

| Measure | Before | After |
| --- | --- | --- |
| First city after page open | 2,589 ms | 2,543 ms |
| Apply (point 2 moved) | 2,957 ms | 2,764 ms |
| Reset | 2,640 ms | 2,762 ms |
| Apply per preset: shortest / terrain / grid | 2,804 / 2,692 / 2,446 ms | 3,000 / 2,762 / 2,679 ms |
| Route preview max | 15.2 ms | 18.9 ms |
| Drag frame max / mean | 16.4 / 12.8 ms | 14.9 / 11.4 ms |
| Node generation, 6 scenarios | 2.4–2.9 s | 2.1–2.9 s |
| Second terrain, Node generation | — | 2.5–2.6 s |

All within run-to-run variation (about ±300 ms).

## 8. Known Limitations

- **Grid-Oriented residual waves:** the Grid-Oriented main road keeps 9–18 short stair turns, because straightening them would cost more than 10 % above the preset's own cost. This is reported, not hidden. Shortest Valid and Terrain-Sensitive reach 0.
- **Planning grid:** decisions on layer A still use 4 m samples. HYBRID corrects their outcome (refinement, exact-water exclusion), but the shared generators themselves are not changed: parcels near a bank follow 4 m decisions.
- **Composer limitation on the second terrain:** with Grid-Oriented, the main-road bridge would cross an existing road on its deck, so the composer refuses that bridge piece. The refusal is identical without refinement, and the main road stays connected through the local network.
- **Thresholds:** intentional-corner detection is a rule (≥ 60° between runs ≥ 12 m). A deliberate corner on a very short run is treated as a grid step.
- **Area boundaries:** only `environment.js` (the continuous world) has an authoritative water field. Legacy landform terrain (`seed-terrain`) would need its own field before it can follow the contract.
- **Scope of use:** `hybrid-core` is used by HYBRID only. TWIN-04 to TWIN-07, the film and Firebase do not use it and are unchanged.

## 9. Next

Human review. HYBRID-02 is not started.
