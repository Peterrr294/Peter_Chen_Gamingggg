# HYBRID-05.1 Stable Parcel Generation and Change Attribution

- **Date:** 2026-11-15.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-05-1.mjs`: 20 of 20;
  - regressions on the final code: HYBRID-05 18/18, 04 17/17, 03 18/18, 02B 23/23, 02 22/22 (check N6 updated: buildings may now stay unchanged when no affected lot carries one), 01 16/16, 01.5b 12/12, CORE-01 20/20, 01.5 15/16 (check 12 fails on the refine-off NETWORK signature, 57509F68 vs the recorded 9DDC91B1; pre-existing; CORRECTED by the HYBRID-06 audit: introduced by HYBRID-02B's bridge-identity tags in the edge source text, metadata only, geometry identical; the check now compares the tag-free network and passes 16/16);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-05-1.json`.
- **Baseline kept:** the HYBRID-05 A / B / C scenario exports are saved unchanged in `experiments/hybrid-dual-mobility/evidence/hybrid-05-baseline/` (written with the HYBRID-05 code before any change). `parcelIdentity: 'shape'` still reproduces them exactly (D1). The HYBRID-05 evidence and screenshots are not overwritten.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-05.1/`. The 95 protected files are unchanged (P1), including the shared block, parcel and building generators and `StableIdentity.js`.

## 1. Root Cause

Reproduced case: seed 6202, K1, A (no crossing), B (P1), C (P2). The HYBRID-05 comparison reported about 104 changed parcels, 102 of them in one large Venice block (78,063 m², centre (1959, 1408)).

The chain, traced in the shared generators (all with `options.identity`):

| Step | Code | Effect of adding bridge P1 |
| --- | --- | --- |
| Block id | `BlockGenerator` → `StableIdentity.geometryKey`: hash of the exact outline (3-decimal coordinates) | The large block's outline moved by **0.01 m** at one vertex → new id `B0ulhc…` → `B05gsn…` |
| Run jitter seed | `ParcelGenerator`: one jitter stream per frontage run, key = `block id \| run end points \| side` | New block id → every run of the block gets a new stream |
| Frontage sampling | Samples every 2 m from **each edge start**; a run is cut inside one edge | The new approach road joins the 300 m quay edge 52–53 → the edge splits at (2061.5, 1224.4) → new sample phase and new run end points along the whole quay |
| Parcel id | `block id + '-P' + exact parcel shape key` | Changes with the block id even when the polygon is unchanged |
| Building seed | `BuildingGenerator`: the parcel's exact shape key | A parcel moved by 1 cm gets a different building |

**Classification of the HYBRID-05 differences** (A → B, changed lots removed / added). The categories:

- **identity-only:** same polygon, different parcel id;
- **genuine:** inside a new or split block, or within 40 m of changed geometry;
- **propagated:** further away, but inside a reshaped block or along a street whose geometry changed;
- **unexplained:** none of the above.

| | Total | Area | Identity-only | Genuine (local) | Propagated | **Unexplained re-randomisation** |
| --- | --- | --- | --- | --- | --- | --- |
| Parcels | 104 / 105 | 15,787 m² | 1 | 15 / 15 | 0 | **89 / 90 (13,746 m²)** |
| Buildings | 91 / 92 | 9,911 m² | — | 13 / 14 | 0 | **78 / 78** |

A → C and B → C: 64 and 77 unexplained parcels. Most of HYBRID-05's lot changes were therefore re-randomisation by changed ids and run keys, not spatial consequences of the bridge.

## 2. Identity Strategy (HYBRID-only adapter, `blockIdentity.js`)

The shared generators are not modified. `hybridGenerator.js` gains `parcelIdentity`:

| Value | Meaning |
| --- | --- |
| `'stable'` (default) | The three steps below |
| `'anchor'` | Step 1 only (for diagnosis) |
| `'shape'` | HYBRID-05 behaviour (baseline reproduction); also the default when `refine: false` (the original HYBRID-01 v1 mode stays exact) |

1. **Block anchors (persistent spatial anchor, min-hash):**
   - a fixed world lattice: 4 m, offset (1.2763, 2.5391) m, independent of any design input;
   - each lattice point has a seeded hash;
   - a block's id is the inside point with the smallest hash (`BA<i>_<j>`), set between `generateBlocks` and `generateParcels`; the generator's shape id is kept as `shapeId`.

   The id changes only if the outline moves across that one point. That is not coordinate rounding: there is no grid threshold on the outline itself.

   The offsets matter. The block generator traces outlines on an even-metre field, so a lattice on even metres (first version: 4 i + 2) put anchor points exactly ON outlines. In the synthetic test, ±0.01 m vertex moves then flipped 13 of 185 block ids; with the off-grid offsets, 0 of 180 at ±0.01 m and 0 of 180 at ±0.1 m. When a block is split, the part that keeps the anchor keeps the id (lineage); the other part gets its own anchor. Result: 52 / 52 blocks anchored, 0 collisions.
2. **Frontage strokes:** the parcel generator receives a view of the network in which a street continuing straight through a node is one frontage edge. The pairing rule:
   - at bends and T-junctions only (at most 3 road edges at the node; a true crossing breaks the frontage on both sides anyway);
   - same road class and width;
   - mutual straightest continuation, deflection of 15° or less.

   A junction vertex lying on the line (5 mm or less) is dropped, so a street split by a new junction is the same polyline as before. Strokes are oriented canonically (smaller end first), so the sample phase does not depend on the original edge direction. Runs still break wherever the real block changes, because the generator probes the real block field, so a lot can never cross a road. Only the parcel generator sees the strokes; the network, blocks, routing and rendering keep the real edges. Result: 141 road edges become 111 strokes (30 joins, 24 vertices dropped).
3. **Parcel anchors for building seeds:** the parcel's `stableKey`, which the building generator seeds from, becomes a min-hash anchor inside the parcel (1 m lattice, offset (0.3191, 0.6347) m). 1,414 / 1,414 parcels anchored, 0 collisions. Parcel geometry and ids are unchanged.

**The result depends only on the final design state** (D3, T6, B2):

- edits given in another order and a second run give identical signatures;
- B loaded from a file equals B reached by Apply;
- Save / Load, Verify, Undo and scenario restore reproduce identical cities.

## 3. Before / After (seed 6202, K1, C1 at (1950, 925); changed lots removed / added)

| Comparison | HYBRID-05 (`shape`): changed parcels (area) / unexplained | HYBRID-05.1 (`stable`): changed parcels (area) / unexplained | Buildings changed, before → after |
| --- | --- | --- | --- |
| A → B (P1) | 104 / 105 (15,787 m²) / 89 | **1 / 1 (119 m²) / 0** | 91 / 92 → 2 / 2 |
| A → C (P2) | 104 / 106 (15,787 m²) / 64 | **0 / 0 / 0** | 91 / 86 → 0 / 0 |
| B → C | 104 / 105 (15,509 m²) / 77 | **4 / 4 (540 m²) / 0** | 91 / 85 → 2 / 2 |
| C1 bridge moved 4 m (small local edit) | 28 / 28 (3,895 m²) / 4 | **1 / 1 (179 m²) / 0** | 25 / 21 → 1 / 1 |
| Main-road point 2 moved 30 m (real change) | 258 / 258 (39,646 m²) | 58 / 61 (9,242 m²) / 1 | 226 / 233 → 53 / 56 |
| Canal tip K2 moved 6 m (893 m of quay roads replaced) | 888 / 853 (134,674 m²) | 262 / 223 (40,229 m²) / 0 | 772 / 743 → 219 / 195 |

- **A → B:**
  - the large block keeps its id `BA483_378` and is reported as "perturbed (0.01 m)";
  - the one changed lot lies at most 10 m from the new junction;
  - 15 parcels change only their id: same polygon to 0.1 m, their exact shape hash moved by millimetres; buildings are unaffected;
  - 3 parcels moved by 5 cm or less and are matched as the same lot.
- **Synthetic tests (independent of A / B / C), every real block with 20 or more lattice points (36 blocks), 5 random trials per amplitude:**

| Every vertex moved by up to | Block id changed (anchor) | Exact-shape id changed (HYBRID-05) |
| --- | --- | --- |
| ±0.01 m | 0 of 180 | all |
| ±0.1 m | 0 of 180 | all |
| ±0.5 m | 11 of 180 | all |
| ±2 m | 23 of 180 | all |

- **Split / merge:** a 120 × 60 m block split into two halves: the half holding the anchor keeps the id (`506_327`), the other half gets its own (`528_328`), and merging them back gives the original id. In the real case, removing C2 (B → A) merges the split blocks back with the same lineage.
- **Real changes still regenerate:**
  - moving the main road re-lays 58 lots: 45 local (24 in new or split blocks, 21 within 40 m of the change), 7 propagated through reshaped blocks, 5 along the main road, which really changed upstream (frontage lots are cut sequentially along a street);
  - 1 lot (81 m²) remains unexplained;
  - moving K2 replaces 893 m of quay roads; 262 lots are re-laid (216 local, 46 propagated), all with a spatial cause.

## 4. Validity (stable vs HYBRID-05 city, whole cell)

| | A legacy | A stable | B stable | C stable |
| --- | --- | --- | --- | --- |
| Parcels (study / cell) | 441 / 1,406 | 448 / 1,414 | 448 / 1,414 | 448 / 1,414 |
| Buildings (study / cell) | 402 / 1,219 | 395 / 1,213 | 395 / 1,213 | 395 / 1,213 |
| Zero-area / self-intersecting parcels | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Roads through buildings | 0 | 0 | 0 | 0 |
| Road samples / buildings in the authoritative water | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

The strokes change where frontage runs start, so the stable city is a **new documented baseline** (counts within 1 %). Network and block signatures are unchanged; parcel and building signatures change:

| | Network / blocks (unchanged) | Parcels HYBRID-05 → 05.1 | Buildings HYBRID-05 → 05.1 | Geometry hash HYBRID-05 → 05.1 |
| --- | --- | --- | --- | --- |
| A | F3FF553F / 94D36D77 | 0FB54FCD → 1A5A6F4D | 31D8B12B → 77825712 | b0fb8220 → a944fe88 |
| B | 28B1176C / 09F5E08D | 42F820DC → EA5432A4 | 1AA65E7D → 06DFD569 | ff900bc8 → 39f410dd |
| C | 6B58C97B / 462A7885 | 67F02095 → 47F3556D | E7C5B3FD → 32B8F18D | 72b36c0e → 71de35c7 |
 The HYBRID-05 exports are kept, and loading one in the page regenerates it with the current generator and says so explicitly (B1).

## 5. Change Attribution in the Comparison (`scenario.js`)

- **Blocks are matched by id first:**
  - same id with a moved outline: "perturbed" (0.1 m or less, drawn as a thin grey dotted outline, not a change) or "reshaped, same id";
  - then removed / added blocks of nearly the same area and centre are paired: "re-identified" (HYBRID-05 case) or "reshaped";
  - the rest: "new or split outline".
- **Parcels and buildings:**
  - lots whose vertices all match within 5 cm are the same lot (this fixes a 0.1 m rounding threshold in the HYBRID-05 key);
  - each changed lot is then classed as explained (new or split block; within 40 m of changed roads, decks or block outlines that moved more than 5 mm), propagated (reshaped block that kept its id; or its frontage street changed), or unexplained;
  - identity-only parcels are counted separately.
- **The page** shows "Changed parcels with a spatial cause" and "Identity-only / perturbed ≤ 5 cm parcels" in the Differences panel.

## 6. Accessibility Ratio Audit

The HYBRID-05 detour ratio used the **snapped** points as denominator: 46.2 m, not the 60 m between O and D. It was consistent (network distance snap → snap ÷ straight line snap → snap) but not labelled. It is now reported in full:

| | A | B | C |
| --- | --- | --- | --- |
| Straight line O (2030, 1184) – D (2030, 1244) | 60 m | 60 m | 60 m |
| Straight line between the snapped road points (2030, 1180) – (2029, 1226.2) | 46.2 m | 46.2 m | 46.2 m |
| RoadGraph distance, snap → snap | 398.7 m | 126.4 m | 124.4 m |
| Off-network access offsets O / D | 4 / 17.9 m | 4 / 17.9 m | 4 / 17.9 m |
| Complete route O → D | 420.6 m | 148.3 m | 146.3 m |
| **Network detour ratio** = network ÷ snapped straight line (HYBRID-05 value, unchanged) | 8.63 | 2.74 | 2.69 |
| **Door-to-door ratio** = complete route ÷ O–D straight line | 7.01 | 2.47 | 2.44 |

Both ratios are now in the metrics table and on the map caption with their definitions. The routes do not change with HYBRID-05.1, because parcels do not affect the RoadGraph.

## 7. Tests (`scripts/verify-hybrid-05-1.mjs`, 20 of 20)

| # | Check |
| --- | --- |
| D1 | HYBRID-05 baseline reproduced exactly with `'shape'` |
| D2 | Diagnosis: about 104 changed, large block re-identified by 0.01 m, 89 unexplained |
| D3 | Stable identity: all blocks anchored, strokes, parcel anchors, 0 collisions; independent of edit order |
| T1 | Tiny perturbation: large block keeps its id; changed parcels 104 → 1 |
| T2 | A / B / C: 0 unexplained parcels and buildings |
| T3 | Valid geometry; counts within 3 % of the legacy city |
| T4 | Small local edit (C1 moved 4 m): 28 → 1 changed parcels |
| T5 | Real changes (main road 30 m, K2 6 m) regenerate validly; 2 or fewer unexplained |
| T6 | Snapshot regeneration identical; version records the identity |
| T7 | Ratio audit (60 / 46.2 m; both ratios consistent) |
| T8 | Performance |
| S1 | Synthetic perturbations: 0 id changes at ±0.01 m and ±0.1 m (exact-shape id changes in all) |
| S2 | Synthetic split / merge: lineage keeps one id, the other part gets a new one |
| P1 | Protected files unchanged |
| B1 | A HYBRID-05 export loads; version change reported; = Node |
| B2 | A / B / C in the page = Node |
| B3 | Page differences and attribution = Node |
| B4 | Verify and export → load in a new page identical |
| B5 | Edit Roads, Apply / Undo / Reset; road and water constraints |
| B6 | Page performance; no browser errors |

## 8. Performance

| Measure | Value |
| --- | --- |
| Full generation, `shape` / `stable` (mean of 3, B; two runs) | 2,521 / 2,640 ms and 2,690 / 2,567 ms (within ±5 %, run-to-run noise) |
| Adapter: block anchors + parcel anchors / strokes | 79–128 ms (final run 91–100 ms) / 1–2 ms |
| Geometry difference A → B | 133 ms (legacy) → 40 ms (stable; fewer changed lots) |
| Page: Apply / Verify / max drag frame | 2.1–3.1 s / 2.6 s / 2.8 ms |

## 9. Screenshots (seed 6202, K1 and C1 as above, same camera)

| | |
| --- | --- |
| Before (HYBRID-05): B against A, about 104 lots re-laid | ![before](../../assets/screenshots/procedural-mini-world/hybrid-05-b-vs-a-compare.png) |
| After: B against A, only C2, its approaches and one lot at the junction | ![after](../../assets/screenshots/procedural-mini-world/hybrid-05-1-b-vs-a-after.png) |
| After: C against B | ![C vs B](../../assets/screenshots/procedural-mini-world/hybrid-05-1-c-vs-b-after.png) |

## 10. Files

- **New:**
  - `experiments/hybrid-dual-mobility/blockIdentity.js`: `anchorBlockIds`, `frontageStrokes`, `anchorParcelKeys`;
  - `scripts/verify-hybrid-05-1.mjs`;
  - `evidence/hybrid-05-baseline/` (HYBRID-05 exports).
- **Changed (HYBRID only):**
  - `hybridGenerator.js`: `parcelIdentity` option, adapter calls and timing, version string; render parcels carry `id` / `blockId`, render blocks carry `shapeId` / `anchor`.
  - `scenario.js`: block matching by id, 5 cm lot matching, change attribution, both access ratios.
  - `hybrid.js`: Differences panel rows, both ratios, perturbed blocks drawn grey, loading of older scenario files reports the version change.
  - `scripts/verify-hybrid-05.mjs`: N6 now checks the stable attribution; protected hashes from the new snapshot.
  - `scripts/verify-hybrid-02.mjs`: N6 no longer requires the building signature to change. With the stable identity, the HYBRID-02 demo crossing changes 2 / 1 parcels, none of them built (legacy: 30 / 27 parcels and 23 / 21 buildings, 4 / 2 unexplained). Its default-anchor case was even larger in legacy mode: 182 changed parcels, 143 unexplained.
- **Unchanged:** all shared generators (Block, Parcel, Building, StableIdentity, Network), Twin World, film, Firebase.

## 11. Remaining Limitations

- **Sequential frontage subdivision:** inside one frontage run the lots are still cut one after another from the run start (shared generator). A real change at a run's start (a moved street end, a reshaped block corner) re-cuts the whole run; it is reported as "propagated", not hidden. Example: moving the main road 30 m re-lays 12 lots this way, plus 1 lot (81 m²) that stays unexplained. Removing this would need an opt-in interface in the shared parcel generator: world-anchored cut positions, or a run key without the run end points. It is not done here.
- **Anchor flips:** an anchor changes when an outline moves across the block's (or parcel's) anchor point. The chance is proportional to the moved strip, small for small edits, and the result is still deterministic.
- **Identity-only parcel ids:** parcel ids still contain the exact shape hash, so about 15 parcels per comparison change only their id (no geometry or building change). They are counted, not hidden.
- **Old exports:** HYBRID-05 exports regenerate with the current generator (a new baseline). The page does not switch back to the legacy identity; Node can (`parcelIdentity: 'shape'`).
- **Pre-existing, not caused by HYBRID-05.1 (corrected 2026-11-15 by the HYBRID-06 audit):** `verify-hybrid-01-5` check 12 failed on the refine-off network signature (57509F68 vs the recorded 9DDC91B1). This report first said the pre-HYBRID-02 snapshot already gave 57509F68. That was wrong: the bisect extracted the wrong archive name (`uncommitted-source.tar`; that snapshot uses `uncommitted-work.tar`), so it ran current files. With the correct archives, pre-HYBRID-02 and pre-HYBRID-02B give 9DDC91B1 and pre-HYBRID-03 gives 57509F68. The cause is HYBRID-02B's `#A=` / `#B=` identity tags in the edge source text, which the network signature hashes; removing them reproduces 9DDC91B1 exactly. See [HYBRID-06-LOCAL-DENSITY-CONTROL.md](./HYBRID-06-LOCAL-DENSITY-CONTROL.md).
- **Not done:** no density, land use or City DNA editing.
