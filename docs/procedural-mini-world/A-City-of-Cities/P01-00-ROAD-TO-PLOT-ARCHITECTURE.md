# P01-00 Road-to-Plot Architecture and Geometry Audit

- **Series:** P-Series. Task P01-00, 2026-11-04.
- **Branch:** `experiment/procedural-growing-world`.
- **Question:** How can a real RoadGraph become urban blocks, then parcels and buildings, without a chunk template deciding the form?
- **Status:**
  - Audit and interface design: done.
  - Minimal geometry verification: Implemented and Verified (Node and Chrome, 11 of 11).
  - **Not implemented:** no plot generator was built, the legacy generator was not connected to P00b, and no legacy file was changed.
- **Review:** Pending human review.

## 0. Preflight

**P00b-02a state (re-checked, not assumed):**
- The code and the record exist.
- A clean re-run of `scripts/run-p00b-parameter-sweep.mjs` passes the grade gate (0 violations, root-reachable 1, deterministic, 0 graph defects).
- It reproduces **all 27 signatures** of the recorded run.

**Still open:**
- P00b-01 and P00b-02a are **uncommitted** (untracked folder `experiments/p00b-road-front/`), awaiting human review.
- Human acceptance is open for both.

## 1. Legacy Block Generator (`experiments/seed-terrain/BlockGenerator.js`, `BlockRefinement.js`)

| Function | Inputs | Outputs | Chunk dependency | Reusability | Adapter needed |
|---|---|---|---|---|---|
| `buildField(fields, graph, rules)` | Terrain `fields` (grid, height, water surface), road edges (kind, width, points) | 1 m availability field: distance to road centreline - ½ width; height above water; source per sample (road id / WATER / OUTSIDE) | The field covers `fields.grid` (one chunk), padded with an OUTSIDE ring | **Reusable** | Pass a window `fields` sampled from the world environment (done in `blockContract.js`) |
| `label(field)` | Field | 4-connected positive regions | None | **Reusable** | — |
| `contours(field)`, `edgePoint` | Field | Closed boundary rings (marching squares), points | `edgePoint` clamps to the field window | **Reusable** | — |
| `edgeSource` (module-private) | Field, contour edge | Road id, WATER or **OUTSIDE (chunk edge)** | OUTSIDE = chunk boundary | Logic reusable | Re-implemented identically in the contract (not exported) |
| `ringArea`, `dedupeRing`, `simplifyRing`, `ringsIntersect` | Rings | Area, cleaned ring, validity | None | **Reusable** (pure geometry) | — |
| `generateBlocks(...)` | Chunk fields, analysis, graph, cityMatch, config | Blocks with enclosure `roads` / `roadsAndWater` / `waterOnly` / **`clipped`**, terrain stats, DNA context | **Strong:** one chunk; a region cut by the chunk edge becomes a `clipped` block; terrain stats from the chunk 4 m grid; expected grid block size from the DNA | **Not reusable as an entry point** | Replace with `extractUrbanBlocks` |
| `refineBlocks` (`BlockRefinement.js`) | Block result + hidden field | Buildable multipolygon, transition areas, fragment classes | Through the chunk field | Partly reusable | Run per window |

**Main finding.** In the legacy chain, **the chunk edge acts as a road**. A region bounded by one road and the chunk edge is still a block (`enclosure: 'clipped'`), and it is subdivided. A tree network inside one chunk therefore still yields blocks. P01 must not inherit this.

## 2. Legacy Parcel Generator (`ParcelGenerator.js`, `parcelRules.js`)

Method:
1. Walk each road edge to build frontage runs on each side.
2. Cut lots along each run at the DNA target frontage (with jitter).
3. Grow each lot inward on the 1 m field up to a DNA maximum depth.
4. Trace lot polygons with the same contour code.
5. Keep a lot only if measured contact with the road exists.

| Question | Answer (code) |
|---|---|
| 1. Can parcels come directly from a block polygon? | **No.** It reads the block step's hidden 1 m raster (`blocksResult._internal`: field, labels, block of component), not the polygon |
| 2. Fixed block numbering inside a 1024 m chunk? | Ids follow label order unless `options.identity` (07.1a) gives canonical ids from geometry (`StableIdentity.js`) |
| 3. Is street frontage detected automatically? | **Yes**, by measured contact with the road edge ("only measured contact counts") |
| 4. Does it depend on a fixed road direction? | **No.** Orientation comes from each frontage run's axis |
| 5. Irregular blocks? | **Yes** (raster based) |
| 6. Road access of every parcel? | **Yes.** Lots without contact, or with contact below `minFrontage`, are rejected (residuals with reasons) |
| 7. Too small, self-intersecting, overlapping? | `minArea` and `minFrontage` per DNA; rings checked with `ringsIntersect`; lots from one shared field do not overlap |
| Chunk dependency | Lot polygons are **clamped to the chunk bounds** (`clampPoint(…, chunkMin, chunkMax)`); the field is the chunk field; targets per DNA (`byDNA`) |

**Keep:** the frontage-run and contact rules, the depth field, contour tracing, DNA targets.

**Replace:** the entry point, so that it takes one block window from `extractUrbanBlocks` instead of a whole chunk, and the chunk clamp, which becomes the window.

## 3. Legacy Building Generator (`BuildingGenerator.js`, `buildingRules.js`)

| Part | Kind | Chunk dependency |
|---|---|---|
| Footprint from a local field over the parcel bbox (`footprintAt`, `contained`, `footprintOf`); setbacks, max depth, courtyards | **Pure geometry, parcel-local** | None |
| Occupancy (vacant or built), keyed by parcel id or geometry key | Random per parcel | None with `identity` |
| Terrain height under the footprint | Bilinear on the **chunk 4 m grid** | Strong; replace with `environment.point()` |
| Height = centre gradient (`centreRadius`) + road class + parcel area + jitter | Rule | **Centre = a random point in the chunk**, unless `options.centre` (G02b passes the city core centre); area normalised by the **largest parcel in the chunk** (or in the block with `identity`) |

**Future direction:** the building must be driven by parcel geometry and city-level rules (for example network distance from the root), not by a centre point or a chunk-wide maximum. **No new height model is part of P01-00.**

## 4. Reusable Geometry (summary)

- **From `BlockGenerator.js`:** `buildField`, `label`, `contours`, `edgePoint`, `ringArea`, `dedupeRing`, `simplifyRing`, `ringsIntersect`, `BLOCK_RULES`.
- **From `ParcelGenerator.js`:** `edgePointLocal`; the frontage-run, lot-depth and contact logic (inside `generateParcels`).
- **From `BuildingGenerator.js`:** the footprint field functions.
- **From `StableIdentity.js`:** `canonicalRing`, `canonicalShape`, `geometryKey`, `pointKey`, `assignStableIds`.

## 5. Chunk Dependencies to Remove

1. The chunk edge as a block boundary (`OUTSIDE` → `clipped`).
2. Chunk-wide fields (blocks, parcels) and the chunk clamp of parcel rings.
3. Terrain read from the chunk 4 m grid.
4. The random height centre per chunk, and area normalisation by the chunk's largest parcel.
5. Block ids by label order inside one chunk.

## 6. RoadGraph → Block Contract (prototype: `experiments/p01-road-to-plot/blockContract.js`)

`extractUrbanBlocks(roadGraph, environment, options)`

- **Input:**
  - `roadGraph`: nodes with `x, z, y`; edges with `from, to, order, points, step`; `cityId`.
  - `environment`: `point(x, z) → { elevation, water }`.
  - Options: width per road.
- **Three levels, never substituted:**
  1. **Graph cycle:** cycle rank E - V + C (`graphIntegrity`).
  2. **Planar face:** bounded faces of the centreline drawing (`planarFaces`; half-edge traversal). The outer (infinite) face is traced and excluded. Dead ends inside a face are recorded as `danglingRoadIdsInside` and kept out of the face polygon.
  3. **Buildable block:** for each face, the legacy `buildField` runs on a window (face bbox + 40 m), sampled from the continuous environment. A region inside the face counts only if:
     - it is **enclosed by roads and water only**: a region that reaches the window edge (`OUTSIDE`) is refused, so the window is never a boundary;
     - its polygon is valid;
     - its area is at least 100 m² (legacy `minBlockArea`);
     - it has street frontage.
- **Refused before faces:** graphs with crossings without a shared node, duplicate edges or self loops. A crossing is reported with its **height difference**; above 5 m it is `gradeSeparated` and is never treated as a junction.
- **Output `BlockCandidate`:** `blockId`, `polygon`, `buildableArea`, `sourceRoadIds`, `frontageEdges` (road id, length), `waterBoundaryM`, `cityId`, `sourceGrowthEvents`, `faceId`, `facePolygonArea`, `danglingRoadIdsInside`, `boundary` (each point with its source), `validationStatus`, `rejectionReason`. Refused regions are kept with their reason.
- **Assumptions (marked A):** P00b roads have no width yet, so width is 12 m for order 0 and 8 m for higher orders.

## 7. Block → Parcel Contract (proposed; not implemented)

- **`ParcelSubdivisionInput`:** `blockCandidate` (polygon, `boundary` with sources, `frontageEdges`), `roadGraph` (edges near the block, with width), `environment`, `subdivisionRules` (legacy `PARCEL_RULES.byDNA[…]`: `targetFrontage`, `jitter`, `maxDepth`, `minFrontage`, `minArea`), `cityDNA`, `seed` (keyed by the block's canonical shape, as in 07.1a).
- **Minimum change:** an adapter that builds the legacy `blocksResult._internal` for **one block window** (the same `buildField` call as the contract) and calls the unchanged lot logic. The chunk clamp becomes the window, which the enclosure rule already proves is never reached.
- **Output `ParcelCandidate[]`:** the legacy Parcel fields (`polygon`, `frontageRoadId`, `frontages`, `frontageType`, `depth`, `orientation`, `buildableStatus`) plus `blockId` and `cityId`; residuals with reasons.

## 8. Parcel → Building Contract (proposed; not implemented)

- **`BuildingGenerationInput`:** `parcelCandidate`, `roadAccess` (frontage lines, road order), `localMorphologyParameters` (setbacks, depth, courtyard; legacy `BUILDING_RULES.byDNA`), `cityDNA`, `terrain` (`environment.point`), `seed` (parcel geometry key).
- **Keep:** the footprint functions unchanged.
- **Replace:**
  - heights from a chunk centre → a city-level rule (deferred);
  - chunk-max area normalisation → a block-local or city-level reference;
  - chunk-grid terrain → environment sampling.
- **Output `BuildingCandidate[]`:** footprint, base elevation, height, flags; vacant parcels with reasons.

## 9. Geometry Verification (`scripts/verify-p01-road-to-plot.mjs`; record `experiments/p01-road-to-plot/evidence/road-to-plot-verification.json`)

| Case | Roads from | Result |
|---|---|---|
| A: tree | **Real P00b growth output** (seed 6202, P 0.9, B 0.1, 40 decisions; 41 roads, 3 dead ends) | 0 cycles, 0 bounded faces, **0 blocks** |
| B: closed loop | **Controlled geometry fixture** (160 m square on seed 6202 terrain; one corner a degree-3 junction) | 1 cycle, 1 face (25,600 m² between centrelines), **1 block 22,494 m²**; the analytic face minus half widths is 152 × 148 = 22,496 m²; 4 frontage roads; the outer face is excluded |
| C: irregular loop | **Controlled geometry fixture** (six roads of unequal length and angle; one dead end inside) | 1 block, **20 vertices** (not orthogonal), 46,841 m² of a 52,450 m² face; frontage on all 7 roads (the dead end on both sides) |
| D: real loops | **Real P00b growth output** (seed 6201, P 0.5, B 0.9; cycle rank 13) | **13 cycles = 13 faces = 13 blocks** (3,849–29,014 m²), 0 refused |
| All 27 P00b-02a runs | Real P00b | **Faces = cycle rank in every run**; 153 faces → 153 blocks; 3 leftover raster slivers (0.02–0.25 m²) refused by the minimum area; the 5 tree runs (rank 0) give 0 blocks |
| Chunk independence | Case B moved across a 1024 m storage-cell edge | 1 block spanning 2 storage cells, **identical area** (22,493.94 m²) |
| Grade separation | Fixture: two roads crossing in plan, 10 m apart in height | Reported as `gradeSeparated`; **no junction, no block** |
| Determinism; browser | — | Identical second run; Chrome computes the same faces and blocks as Node; 0 browser errors |

**Real P00b loops exist:** P00b-02a produced 153 bounded faces across 27 runs. All of them come from loop joins.

## 10. Visual Evidence (`experiments/p01-road-to-plot/index.html`; each panel names its source)

1. Tree network, no valid block (**real P00b**). ![1](../../assets/screenshots/procedural-mini-world/p01-00-1-tree-no-block.png)
2. Closed loop, graph cycle (**fixture**). ![2](../../assets/screenshots/procedural-mini-world/p01-00-2-loop-graph-cycle.png)
3. Closed loop, planar face (**fixture**). ![3](../../assets/screenshots/procedural-mini-world/p01-00-3-loop-planar-face.png)
4. Closed loop, buildable block polygon (**fixture**). ![4](../../assets/screenshots/procedural-mini-world/p01-00-4-loop-buildable-block.png)
5. Irregular loop, actual boundary (**fixture**). ![5](../../assets/screenshots/procedural-mini-world/p01-00-5-irregular-boundary.png)
6. Road width and frontage overlay (**fixture**): each boundary piece coloured by its source road. ![6](../../assets/screenshots/procedural-mini-world/p01-00-6-width-frontage-overlay.png)
7. Real P00b loops, faces and blocks (**real P00b**). ![7](../../assets/screenshots/procedural-mini-world/p01-00-7-real-loops.png)

Every polygon shown is the output of the prototype interface; road bands use the assumed widths.

## 11. Chunk as Storage Only (proposal)

- **Chunks keep four roles:** spatial index, geometry cache, rendering unit, data partition.
- **Chunks never decide:** block shape, parcel frontage, orientation, height or city identity.
- **A block crossing a chunk edge stays one block:**
  - **id:** from its canonical shape (`StableIdentity.canonicalShape` + city id), not from a chunk;
  - **owner:** the storage cell containing the block's reference point (its deepest interior sample), so ownership is unique and stable;
  - **index:** every other cell it overlaps holds an index entry pointing to the owner, the same pattern the P00b `StorageGrid` uses for roads;
  - **rendering:** a cell may draw a clipped view, but no data is cut.
- Not implemented in this round.

## 12. P00b-02b Dependency Review (minimum scope; not implemented)

| Need | Minimum design |
|---|---|
| Detect a crossing | Reuse the P00b `crosses` test on the stored roads near the candidate (storage grid), and compute the intersection point and both parameters |
| Split an existing edge | Replace edge e (a → b) by e (a → j) and a new edge (j → b); split its stored profile at the crossing distance (no new heights) |
| Stable junction node | New node id = next id; record `splitOf: e` and the crossing parameters in the growth event |
| 3D compatibility | Both roads follow the ground, so they meet at the same height at j. Require the height difference at j ≤ 0.05 m, else refuse (a future grade separation, never a silent junction) |
| Rules at the junction | Minimum junction angle (40°), clearance, both halves of the split road ≥ 0.25 × segment length (else snap to the existing node) |
| Root reachability | Preserved: the split keeps the old edge's connectivity, and the new road attaches to a root-reached node |
| Graph cycle | Each insertion adds one cycle; test: cycle rank rises by 1, and bounded faces = cycle rank (the P01-00 check) |
| Growth history | The event records the split edge, the new edge ids and the junction node; `replayGraph` must apply splits in order |
| Tests | 0 crossings without a junction; faces = cycle rank; grade gate; determinism and Chrome = Node; the P00b-02a matrix re-run as a before / after comparison |

## 13. Preconditions for P01 Formal Implementation

1. Human review of P00b-01, P00b-02a and P01-00, and a commit of the P00b work.
2. **P00b-02b junction insertion**, so that networks form blocks through real crossings, not only near-node joins.
3. Road width as part of the road record. P00b roads have none yet; P01-00 assumes 12 / 8 m by order.
4. The Block → Parcel adapter: legacy lot logic on one block window, with the chunk clamp removed.
5. A city-level rule for building height to replace the chunk centre (a separate task).
6. The storage ownership scheme of section 11.

## 14. Files

**New, isolated:**
- `experiments/p01-road-to-plot/blockContract.js`, `cases.js`, `index.html`, `main.js`, `evidence/road-to-plot-verification.json`
- `scripts/verify-p01-road-to-plot.mjs`
- screenshots `p01-00-*`

**Changed:** none of the legacy files, P00b or G02c / G03c.
