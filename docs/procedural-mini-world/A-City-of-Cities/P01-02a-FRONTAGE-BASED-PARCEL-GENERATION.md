# P01-02a Frontage-Based Parcel Generation

- **Series:** P-Series. Task P01-02a, 2026-11-07.
- **Branch:** `experiment/procedural-growing-world`.
- **Origin:** the P02-01b feedback brief failed its hard gate (no parcels, no buildings). The user chose to do P01-02a first.
- **Status:** Implemented and Verified (Node and Chrome, 22 of 22). **Pending human review.** Not committed (with P00b-01 / 02a / 02b, P01-00 and P01-01a).
- **Not done:** buildings (P02-01a), feedback (P02-01b), redevelopment of superseded blocks.

## 1. Research Question

Can parcels come from the street frontage of real road-derived blocks, with local rules and real geometry, instead of a chunk template? Can each parcel say why it is where it is?

**Gate (P01-01a):** all seven items met. 19 of 19 real blocks are valid with frontage on real road ids. P01-01a itself is still pending human review.

## 2. Legacy Geometry Reuse

Read: `experiments/seed-terrain/ParcelGenerator.js`, `parcelRules.js`, `BlockGenerator.js`.

| Legacy item | Used how |
|---|---|
| `ringArea`, `ringsIntersect` | Imported unchanged |
| Frontage piece cutting (`slice`), minimum frontage 5 m | Same rule, re-implemented on the block's traced boundary |
| Corner join (12 m, at most 3 pieces per lot) | Same rule |
| Nearest-frontage land assignment (neighbours share one boundary) | Same rule, on a per-block 0.5 m world raster |
| Chunk 1 m field (`blocksResult._internal`), chunk origin, `PARCEL_RULES.byDNA` tables, DNA jitter streams | **Not used** |

- The generator imports only `fnv` (P00b) and the two legacy geometry helpers. A verifier check reads the imports.
- Legacy code is unchanged (`git diff` on `experiments/seed-terrain` and `experiments/city-of-cities` is empty).

## 3. Parcel Generator Architecture

**Modules** (`experiments/p01-road-to-plot/`):
- `parcels.js`: `generateParcels(block, graph, env, params)` and `parcelLedger(city, blockLedger, replayGraph)`.
- `parcelFixtures.js`: TEST ONLY.
- Page: `parcels.html` / `parcelView.js`.

**Input (`ParcelSubdivisionInput`):**
- `blockId`, `cityId`;
- `buildableBlockPolygon`, holes, traced boundary rings with per-segment source;
- `streetFrontageSegments`, `relatedRoadIds`, `roadHierarchy` (road order);
- `environmentalBoundaries`, `terrainConstraints`, `subdivisionParameters`;
- `worldSeed`, `sourceGrowthHistory`.

**Output (`ParcelSubdivisionResult`):**
- `validParcels`, `rejectedCandidates`, `unallocatedAreas`;
- `totalBlockArea`, `totalParcelArea`, `excludedArea` (holes), `frontageCoverage`;
- `validationSummary`, plus `boundary`, `streets` and `guides` for display.

**Parcel record:**
- `stableParcelId`, `parentBlockId`, `cityId`;
- `parcelPolygon` (and holes), `primaryFrontage`, all `frontages`, `relatedRoadId`;
- `frontageLength`, `parcelArea`, `estimatedDepth`;
- `subdivisionRule` (a text saying why the parcel is here), `frontagePieces` (with geometry);
- `generationSeed`, `sourceGrowthEvents`, `meanSlopeDeg`, `terrainFlag`;
- `validation`, `validationStatus`;
- in the ledger also `createdAtStep` and `status`.

**Stable id:** `prc:<city>:` + hash of parent block id + the frontage piece keys. A piece key is its road ids plus its end points rounded to 0.5 m. The id never depends on graph order, ring order or chunk.

**Steps:**
1. **Frontage.** The block boundary traced by P01-01a carries, per segment, a road id, `water`, or another source. Consecutive road runs that turn less than 30° are one street frontage. Example: a road split at a junction stays one street.
2. **Pieces.** Each frontage is cut at the preferred width (count = round(length / width)). Irregularity moves each interior cut by up to ± (irregularity / 2) × piece width. The jitter is keyed by world seed + block id + frontage key + cut index.
3. **Corners.** The end pieces of two neighbouring frontages within 12 m form one corner lot with two frontages. The primary frontage is the longest, then the lower road order, then the lower road id.
4. **Land.** A 0.5 m raster on world coordinates (cell centres at (k + 0.5) × 0.5 m, with no window origin) covers the block polygon minus holes. Each cell goes to the nearest frontage piece within the preferred depth; otherwise it stays unallocated.
5. **Validate** each candidate (section 8). The main connected part must touch its frontage. Detached parts become residual land.
6. **Residuals.** Every cell not in a valid parcel is unallocated land. Its connected pieces are kept with reasons, the boundary they touch, and "potential future use: not decided". Nothing is merged into a parcel.

## 4. Street Frontage Rules

| Boundary class | Source | Gives access |
|---|---|---|
| Primary street | Road of order 0 | Yes |
| Secondary street | Road of order ≥ 1 | Yes |
| Environmental boundary | Water (shore, lake holes) | No |
| Non-accessible boundary | Anything else | No |

- **Frontage is real contact,** never distance to a road: the boundary segment must be traced against that road band. The block boundary already sits at half the stored road width (P01-01a), so road width and frontage use one definition.
- **Every frontage road** must be reachable from the network root.
- **Corner lots** hold the end pieces of both streets. Each frontage piece belongs to exactly one parcel, so the two streets never claim the same corner twice.

## 5. Subdivision Parameters (4 public)

| Parameter | Default | Range | Spatial meaning |
|---|---|---|---|
| `preferredFrontageM` | 15 m | 6 – 40 | Parcel width along its street |
| `preferredDepthM` | 30 m | 10 – 60 | How far parcels reach into the block; land beyond stays unallocated |
| `irregularity` | 0.2 | 0 – 0.5 | Cut positions move by up to ± half this share of the piece width |
| `minParcelAreaM2` | 90 m² | 30 – 500 | Validity limit, not a target size |

- These are neutral test values, not a city DNA.
- Values outside the range are refused.
- **Fixed rules** (`PARCEL_RULES`): cell 0.5 m; minimum frontage 5 m (legacy); corner join 12 m (legacy); straight continuation < 30°; minimum mean width 4 m; depth / frontage ≤ 6; water sample every 2 m with 2 m shoreline tolerance (as P01-01a); steep flag above 15° mean slope.

## 6. Irregular Geometry Handling

- Parcels follow the real block. Nothing is orthogonalised and the block boundary never moves.
- Nearest-frontage assignment handles convex, concave, trapezoidal and wedge blocks without special cases.
- A dead-end road inside a block (P01-00 case C; real seed 6202) gives frontage on both sides and around its end.

## 7. Terrain and Water Constraints

- **Block polygon:** parcels use the validated block polygon (water already a hole). The parcel stage makes no new land boundary.
- **Water:** every parcel is sampled every 2 m. A wet sample beyond 2 m of a traced shore refuses the parcel.
- **Slope:** the mean slope is recorded. Above 15°, the parcel is flagged "needs special building treatment" but not refused. No terraces or retaining walls.

## 8. Parcel Validity (six checks per candidate)

| Check | Rule |
|---|---|
| Street frontage | Frontage ≥ 5 m and cells within 1 m of its own frontage |
| Access road root-reachable | Every frontage road is reachable from the network root |
| Minimum area | ≥ `minParcelAreaM2` |
| Not a strip | Mean width (area / depth) ≥ 4 m and depth / frontage ≤ 6 |
| Dry land | No wet sample away from the shore |
| Simple polygon | Traced polygon has no self-intersection, and its area equals the cell area exactly |

**Area conservation:**
- Valid parcel area + unallocated area = raster block area exactly (partition of cells). Excluded area (holes) is reported apart.
- Raster block area vs the vector block area: within 1 % (measured ≤ 0.4 %).

**No overlap:** checked by sampling 0.5 m cell centres inside every pair of overlapping bounding boxes.

## 9. Controlled Tests (TEST ONLY: roads on the real seed 6202 terrain)

Each test runs through the real block stage (`deriveBlocks`) and the real parcel generator.

| Test | Result |
|---|---|
| **A** Rectangle 220 × 140 m | 40 parcels, 4 corner lots. 16,558 m² parcels + 10,064 m² unallocated = 26,622 m² raster (block 26,621.9 m²). 0 overlaps. Deterministic. |
| **B** Irregular (6 roads + dead-end inside), trapezoid, concave L | 69 / 36 / 42 parcels; 109 non-rectangular. All inside their block, 0 overlaps. |
| **C** Corner frontage (A, trapezoid, concave) | 13 corner lots, each with 2 frontages and primary = longest (e.g. e3 16.4 m + e0 14.4 m, primary e3). Every frontage piece in exactly one parcel. Same result on re-run. |
| **D** No street frontage (real island inside the lake of F, refused by the block stage) | 0 parcels; all 1,083.5 m² unallocated, "no street frontage". No road invented. |
| **E** Narrow block (roads 16 m apart) and 10° wedge | Narrow: 22 candidates refused (area < 90 m²), 750 m² residual, 0 parcels. Wedge: 12 valid, 7 refused, 350.5 m² residual at the tip. |
| **F** Block around a lake | 104 parcels, 0 wet samples (15 shoreline samples). Lake 65,086 m² excluded. Water never used as frontage. 54,817 m² of shore land unallocated (beyond 30 m from any street). |
| **G** Cross-chunk | Rectangle across the cell edge x = 4096 m: 2 parcels span the edge, none is cut by it. The same block, roads and terrain translated by 1,644 m across x = 5120 m (irregularity 0): 40 parcels identical. Ids stable on re-run. |

## 10. Actual Three-Seed Results

**Setup:** real P00b growth, junctions on, default parameters, 40 decisions. Blocks come from the P01-01a ledger; parcels are made at the step that created their block.

| | 6201 | 6202 | 6203 |
|---|---|---|---|
| Blocks ever recorded / final valid | 8 / 7 | 8 / 6 | 8 / 6 |
| Blocks subdivided | 6 | 4 | 4 |
| Child blocks not re-subdivided (hold committed parcels) | 2 | 4 | 4 |
| Parcel candidates | 230 | 195 | 137 |
| Valid parcels | 229 | 195 | 137 |
| Refused candidates | 1 (area) | 0 | 0 |
| In conflict (crossed by a later road) | 5 (step 37) | 9 (steps 31, 32) | 7 (steps 15, 39) |
| Parcel area | 88,371 m² | 77,846 m² | 49,757 m² |
| Unallocated area | 115,255 m² | 42,451 m² | 14,208 m² |
| Frontage coverage (parcel frontage / street frontage) | 0.992 | 1.0 | 1.0 |
| Invalid geometry / overlaps | 0 / 0 | 0 / 0 | 0 / 0 |

**Ledger events** (step: parcels created):
- 6201: 17:+99, 27:+46, 35:+24, 37: 5 conflicts, 38:+21, 39:+19, 40:+20;
- 6202: 10:+20, 18:+21, 28:+118, 31: 5 conflicts, 32: 4 conflicts, 36:+36;
- 6203: 14:+37, 15: 4 conflicts, 19:+19, 28:+19, 38:+62, 39: 3 conflicts.

**Growth history:**
- No parcel is removed. A parcel crossed by a later road is marked `Urban Fabric Conflict / Requires Redevelopment`, with the step and road ids.
- An independent check finds 0 committed parcels under a later road band.
- Same seed gives the same parcel ids, status and steps.

**Not re-subdivided:** when a road splits a block that already has parcels, the child blocks keep those parcels and are not subdivided again. Redevelopment is a later stage. This is why only 4–6 of 8 blocks are subdivided.

## 11. Parameter Sensitivity

**Setup:**
- One real block: seed 6202, `blk:p00b-city-1:76129B6E`, 89,832 m², created at step 28.
- Same geometry, same roads as at step 28; only width and depth change.

| Width / depth | Parcels | Mean area | Median | Unallocated | Invalid candidates |
|---|---|---|---|---|---|
| 10 m / 20 m | 174 | 198 m² | 199 m² | 62 % | 3 % |
| 15 m / 20 m | 118 | 295 m² | 299 m² | 61 % | 0 % |
| 25 m / 20 m | 69 | 504 m² | 495 m² | 61 % | 0 % |
| 10 m / 30 m | 174 | 287 m² | 298 m² | 44 % | 3 % |
| 15 m / 30 m | 118 | 427 m² | 448 m² | 44 % | 0 % |
| 25 m / 30 m | 69 | 730 m² | 744 m² | 44 % | 0 % |
| 10 m / 45 m | 174 | 396 m² | 445 m² | 23 % | 3 % |
| 15 m / 45 m | 118 | 587 m² | 667 m² | 23 % | 0 % |
| 25 m / 45 m | 69 | 1,004 m² | 1,109 m² | 23 % | 0 % |

**Reading:**
- Width sets the parcel count.
- Depth sets the parcel size and how much of the block interior stays unallocated.
- The same block gives clearly different, valid subdivisions. These are parameter settings, not named cities.

## 12. Visual Evidence (`scripts/verify-p01-parcels.mjs`; record `experiments/p01-road-to-plot/evidence/frontage-parcels.json`; page `experiments/p01-road-to-plot/parcels.html`)

**Six stages, real P00b growth output.**
- Seed 6202, block `76129B6E`, created at step 28, same camera.
- Default parameters (15 m, 30 m, 0.2, 90 m²).
- Stages 1 to 5 show the roads as at step 28; stage 6 shows the final roads.

| 1 Block | 2 Frontage | 3 Guides |
|---|---|---|
| ![1](../../assets/screenshots/procedural-mini-world/p01-02a-stage1-block.png) | ![2](../../assets/screenshots/procedural-mini-world/p01-02a-stage2-frontage.png) | ![3](../../assets/screenshots/procedural-mini-world/p01-02a-stage3-guides.png) |
| **4 Candidates** | **5 Validation and residual** | **6 Committed (pink: conflict)** |
| ![4](../../assets/screenshots/procedural-mini-world/p01-02a-stage4-candidates.png) | ![5](../../assets/screenshots/procedural-mini-world/p01-02a-stage5-validation.png) | ![6](../../assets/screenshots/procedural-mini-world/p01-02a-stage6-parcels.png) |

**Three seeds, real growth, final state:**

| Seed 6201 | Seed 6202 | Seed 6203 |
|---|---|---|
| ![6201](../../assets/screenshots/procedural-mini-world/p01-02a-seed6201-parcels.png) | ![6202](../../assets/screenshots/procedural-mini-world/p01-02a-seed6202-parcels.png) | ![6203](../../assets/screenshots/procedural-mini-world/p01-02a-seed6203-parcels.png) |

**Controlled geometry fixtures:**

| Irregular (B) | Concave (B) | Wedge (E) |
|---|---|---|
| ![B1](../../assets/screenshots/procedural-mini-world/p01-02a-irregular-fixture.png) | ![B3](../../assets/screenshots/procedural-mini-world/p01-02a-concave-fixture.png) | ![E2](../../assets/screenshots/procedural-mini-world/p01-02a-wedge-fixture.png) |
| **Water (F)** | **Cross-chunk (G)** | **Inspector (real click)** |
| ![F](../../assets/screenshots/procedural-mini-world/p01-02a-water-fixture.png) | ![G](../../assets/screenshots/procedural-mini-world/p01-02a-cross-chunk-fixture.png) | ![I](../../assets/screenshots/procedural-mini-world/p01-02a-parcel-inspector.png) |

**Parameter comparison:** same real block and frame; columns are width 10 / 15 / 25 m, rows are depth 20 / 30 / 45 m.
![Parameters](../../assets/screenshots/procedural-mini-world/p01-02a-parameter-comparison.png)

**Browser checks:**
- Chrome produces the same parcels (ids, status, step) as Node on 3 seeds and 8 fixtures.
- Real clicks on the six stage buttons, on a parcel (inspector), and on the case selector.
- The board equals the Node runs.
- 0 browser errors.

## 13. Known Limitations

- **Corner lots** reach only about their frontage width into the block; the next pieces on the two streets meet behind them at about 45°. Some real corner lots are shallow (e.g. 31 m frontage, 6 m depth, still valid).
- **Superseded blocks:**
  - Child blocks of a superseded block are not re-subdivided, and frontage on the new road is not used there.
  - Conflict parcels are only marked, not redeveloped.
- **Block interiors** beyond the preferred depth stay unallocated (up to 56 % of the area in 6201). No rule for rear lots, courtyards or interior access yet.
- **Raster boundaries:** parcel edges follow the 0.5 m raster (staircase outlines); frontage comes from the 1 m block raster.
- **Irregularity** moves cut positions only; depth and orientation are not varied.
- **Water and slope:** parcels on water are refused by sampling; slope is only flagged; no terrain-specific parcel rule.
- **Block count:** only 14 real blocks subdivided across three seeds after 40 decisions.

## 14. P02 Building Generation Prerequisites

**Available now:**
- Valid parcels with polygon, frontage pieces (geometry and road id, giving the street side and orientation), depth, area, slope flag, creation step and status.
- Parcels are traceable to their block, roads and growth events.

**Needed before or in P02-01a:**
- Building rules (setback, coverage, height, footprint) with sources.
- A decision on conflict parcels and non-re-subdivided child blocks (skip, or redevelop).
- Building ids derived from parcel ids.
- Tests that buildings stay inside parcels and do not overlap.

**Recommendation:** P02-01a may start after human review of this record. Not marked as accepted here.
