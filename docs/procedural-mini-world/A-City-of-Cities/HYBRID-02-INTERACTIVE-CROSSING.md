# HYBRID-02 Interactive Crossing Control

- **Date:** 2026-11-12.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-02.mjs`: 22 of 22;
  - regressions on the final code: `verify-hybrid-01.mjs` 16 of 16, `verify-hybrid-core-01.mjs` 20 of 20 (saved as `evidence/hybrid-01-regression-after-02.json` and `evidence/hybrid-core-01-regression-after-02.json`; their original evidence and screenshots are kept unchanged).

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-02.json`.
- **Question:** can a designer say where the land network should cross the canal, and have the engine decide how it can cross legally and rebuild the city?
- **Answer:** yes, for one crossing:
  - the designer drags a purple crossing anchor;
  - the worker's solver previews a legal bridge and connectors live (about 5 ms round trip, ≤ 43 ms solver);
  - Apply inserts them into the road graph and regenerates blocks, parcels and buildings;
  - Undo and Reset restore the previous and the original city exactly.

## 1. Protection of Existing Work (before any change)

- **Repository state:** branch `experiment/procedural-growing-world`, HEAD `2f5a7c7`; 22 modified and 2 deleted tracked files, 349 untracked entries. `.gitignore` does not exclude `experiments/p00b-road-front/`; it is untracked work, not ignored.
- **`environment.js`:**
  - Exists only on disk (untracked), so git cannot show a diff.
  - The only HYBRID-CORE-01 change is the additive block at lines 70–79 and 89–93 (`waterField`, `RIVER_PHI_SCALE_M`, `sampleWaterField`). All other functions are unchanged; output identity was proven in HYBRID-CORE-01.
  - sha256 at the start of this task: `9a3c32bd…c0ce48`.
- **Local snapshot (outside the repository):** `../_local-snapshots/Gameeeeeeee-2026-11-12-pre-HYBRID-02/`, containing:
  - `uncommitted-work.tar`: all 438 modified or untracked files, 187 MB;
  - `tracked-changes.diff`: including the 2 deleted files;
  - `MANIFEST.txt`;
  - `protected-hashes.txt`: sha256 of 95 files in city-of-cities, procedural-film, seed-terrain, growing-world, p00b-road-front and hybrid-core.
- **What was not used:** no git clean, reset or checkout.

## 2. Diagnosis of the Existing Crossings (seed 6202, cell (2, 1))

| Bridge | Rule | Span | Landings |
| --- | --- | --- | --- |
| 7 × Venice | `canalStreet`: every 260 m along a canal, perpendicular, both shores within 70 m; the shore cells become forced road nodes with a secondary connector | 17–68 m | Degree 2–3 graph nodes |
| 1 × main road | HYBRID route planner (designer control points): straight deck ≤ 80 m, grade ≤ 6 % | 72 m | Degree 2 |

- Only the main-road bridge was designer-controlled.
- Bridges are `bridgeCandidate` edges of the land network. They never share a node with a canal (`landWaterSharedNodes` 0).
- The HYBRID composer refuses any junction on a bridge deck and any land road across a canal.

### Section 08 finding: the remaining building / road conflicts

- **Before this task:** 4 buildings were crossed by Venice secondary roads, all at x = 1624 (outside the 512 m window). These were the 5 reported in HYBRID-01.5; one was already removed by the 01.5b water exclusion.
- **Exact cause:** the Venice strategy's width table has no `secondary` entry, so its 16 bridge-connector roads carry `width = undefined`. The block field (distance − ½ width) became NaN for them, so blocks were never cut and parcels and buildings were placed on the road.
- **Safe HYBRID fix (no shared-generator change):** in the transition hook, width-less roads get the width of the bridges they continue (`VENICE_SECONDARY_WIDTH_M = 6`). In the baseline, 17 roads were fixed; conflicts 4 → 0.

## 3. Implementation

### `crossingSolver.js` (new, pure; used by the worker for both preview and Apply)

1. **Candidates:** straight decks through water points within 48 m of the anchor, in 10° steps. A fast pass uses the 4 m planning mask; the best 10 are re-measured on the authoritative `environment.waterField`. Each landing is the first point ≥ 1 m from the true water.
2. **Hard rules:**
   - span ≤ 80 m;
   - both landings dry with slope ≤ 10°;
   - grade ≤ 6 %;
   - crosses a canal centreline;
   - crosses no land road or bridge;
   - ≥ 30 m from every existing bridge deck (no duplicates; existing bridges are never moved).
3. **Connectors:** each landing is joined to a real land-road edge on its own side, either straight if legal or through the HYBRID route planner on land only, refined by the continuous-geometry contract. A connector may not use a bridge, cross a canal or cross the new deck.
4. **Choice:** the best candidate by distance from the anchor, span, misalignment with the canal normal and connector length. Otherwise an explicit rejection that names and counts the failed rules, for example "no legal bridge near the anchor: span longer than the limit (1200)" or "no canal water within 48 m of the anchor".

### `hybridGenerator.js`

- **New input:** `crossing: { anchor }` (null = no designer crossing).
- **Insertion:** in the existing transition hook, after the main road and the grid are inserted:
  - the solver runs on that network;
  - the target road edges are split at the connector ends (real junctions);
  - connectors (`secondary`, 6 m) and the deck (`bridgeCandidate`, 8 m) are inserted through the same crossing rules as every other road.
- **Failure:** any failure or refusal makes the request invalid, so the previous city is kept and nothing is forced.
- **Also new:** the secondary-width fix, crossing metrics (road km, bridge count), and `keepPreCrossing` for the worker's preview cache.

### `hybridWorker.js`

- Keeps the pre-crossing network of the last generated city.
- New `previewCrossing` message: runs the solver on that network, the same input Apply gives it while the main road is unchanged.
- With a changed main road, Apply re-solves the crossing on the new network.

### Page (`hybrid.js`, `index.html`, `hybrid.css`)

- **One new tool:** the purple crossing anchor (hollow until moved), using the same Edit mode and drag mechanics as the control points.
- **During a drag:** only the newest preview request is kept. The preview shows the dashed bridge, the purple connectors and the landing points, or a red anchor with "no legal crossing".
- **Panel:** one compact "Canal crossing" section with state, reasons, bridge span / grade / shift and connector length.
- **Buttons:**
  - Apply is enabled only when both the route and the crossing previews are valid.
  - Undo / Reset / Save State include the crossing; Save State records the anchor, bridge and connector length.
  - Reset removes the crossing and returns the anchor to its default.

### Files

- **New:** `experiments/hybrid-dual-mobility/crossingSolver.js`, `scripts/verify-hybrid-02.mjs`.
- **Changed (HYBRID only):** `hybridGenerator.js`, `hybridWorker.js`, `hybrid.js`, `index.html`, `hybrid.css`.
- **Unchanged:** shared Manhattan and Venice generators, `environment.js` and `hybrid-core`. Twin World and the film are unchanged too: sha256 of all 95 protected files is equal to the snapshot (check P1).

## 4. Generated Geometry Differences (Node, seed 6202, baseline main road, Grid-Oriented)

| Measure | No designer crossing | Anchor (1950, 925) | Anchor (2100, 1250) |
| --- | --- | --- | --- |
| New bridge | — | (1958, 892.5) to (1958, 934.5), 42 m, grade 4.8 %, 14 m from the anchor | (2074.5, 1250) to (2140, 1250), 65.5 m, grade 0.5 %, 7.3 m from the anchor |
| Bridges (main / Venice / crossing) | 1 / 7 / 0 | 1 / 7 / 1 | 1 / 7 / 1 |
| Crossing roads | 0 | 0.05 km (connectors 9 m) | 0.07 km (connectors 8 m) |
| Venice lanes and quays km | 2.05 | 2.05 | 2.11 |
| Land components | 2 | 2 | 2 |
| Blocks (whole cell) | 48 | 48 | 49 |
| Parcels (study area) | 442 | 439 | 439 |
| Buildings (study area) | 390 | 388 | 383 |
| Generation time | 2.1 s | 2.9 s | 3.2 s |

- **What stays fixed:** all 8 existing bridges keep their landings, and the canal network keeps its end nodes.
- **Distance to other decks:** the nearest other deck is 99.8 m from the demo bridge.
- **Near an existing bridge:** an anchor at (2110, 1148) is moved 35 m by the 30 m spacing rule. The solver adjusts the location; it never duplicates a bridge.

## 5. Tests (`scripts/verify-hybrid-02.mjs`, 22 of 22)

| # | Check | Result |
| --- | --- | --- |
| N0 | Section 08 conflicts | 17 width-less roads fixed; roads inside buildings 0, buildings crossed 0 (was 4) |
| N1 | One real bridge | Landings ≥ 1 m from the true water, 42 m span, 4.8 % grade, over water |
| N2 | Connects real graph nodes | Both landings degree 2; both connector ends are split roads of degree 3 |
| N3 | Networks | Same canal end nodes, 1 water component, 0 shared nodes, land components 2 → 2, main road connected |
| N4 | No duplicate, no silent change | 8 old bridges unchanged; new deck ≥ 30 m from others; 0 refused crossings |
| N5 | Collisions | 0 roads inside buildings, 0 road samples or buildings in the true water, 0 invalid parcels |
| N6 | Real geometry change | Network, blocks, parcels and buildings change; two anchors give two different bridges |
| N7 | Rejection | Dry-land anchor: "crossing: no canal water within 48 m of the anchor"; nothing generated |
| N8 | Determinism | Identical signatures and render geometry |
| N9 | HYBRID-CORE-01 contract | Intentional main-road corners 3 → 3; grid straight; connectors valid at 1 m |
| N10 | Three route preferences | All valid with the same anchor |
| A1 | Alternate seed 99173 (sea + river) | River anchor (816, 176): 35.5 m bridge, no new refusal, no water or building conflict; sea anchor rejected (span) |
| P1 | Protected files | 95 files unchanged (sha256 vs snapshot) |
| B1–B9 | Browser | Original city = Node; drag with live preview (31 previews); preview = Node deck; Apply = Node; invalid anchor shows a reason and disables Apply; Undo, redo and Reset exact; main-road edit with a crossing re-solves it = Node; performance; 0 errors |

**Alternate seed, recorded separately:** seed 99173 already has one composer refusal without any designer crossing. With Grid-Oriented, the main-road bridge would cross an existing road on its deck at (844, 168). This is pre-existing (HYBRID-CORE-01), and the designer crossing adds no new refusal.

## 6. Screenshots (same camera; seed 6202, cell (2, 1), Grid-Oriented)

| | |
| --- | --- |
| A · original crossings, anchor at its default (not applied) | ![A](../../assets/screenshots/procedural-mini-world/hybrid-02-a-original-before.png) |
| B · dragging the crossing anchor (live preview) | ![B](../../assets/screenshots/procedural-mini-world/hybrid-02-b-dragging-debug.png) |
| C · valid candidate: 42 m bridge, 14 m from the anchor, 9 m connectors | ![C](../../assets/screenshots/procedural-mini-world/hybrid-02-c-candidate-debug.png) |
| D · applied new crossing | ![D](../../assets/screenshots/procedural-mini-world/hybrid-02-d-applied-after.png) |
| E · blocks and parcels around the crossing, before | ![E before](../../assets/screenshots/procedural-mini-world/hybrid-02-e-blocks-before.png) |
| E · after (crop of the same camera, x 1880–2040, z 840–1000) | ![E after](../../assets/screenshots/procedural-mini-world/hybrid-02-e-blocks-after.png) |
| F · final city: crossing applied and main-road point 2 moved to (1980, 960) | ![F](../../assets/screenshots/procedural-mini-world/hybrid-02-f-final-after.png) |

## 7. Performance (same machine, warm dev server)

| Measure | Value |
| --- | --- |
| First city after page open | 2,538 ms (HYBRID-CORE-01: 2,543 ms) |
| Crossing preview: solver / round trip | Max 42.7 ms / median 5 ms, max 43 ms |
| Drag frame max | 24.7 ms |
| Apply with a new crossing | 2,962 ms |
| Apply main-road edit with a crossing in place | 3,120 ms |
| Reset | 3,006 ms |

## 8. Remaining Limitations

- **One crossing:** removing it is done with Reset or Undo. There is no separate "remove crossing" control, to avoid adding a second tool.
- **Preview cache:** the preview uses the last applied network. If the designer also moves a main-road point before Apply, the crossing is re-solved at Apply and may differ from the preview; a rejection is reported and the previous city is kept.
- **Straight decks only:** bridges are straight, connectors are short land routes, and the deck width (8 m) and connector width (6 m) are fixed constants.
- **Seed 6202 rejection test:** in the 6202 window every water anchor finds a legal crossing (narrow river), so the on-water rejection path was tested on seed 99173 (sea spans over 80 m).
- **Secondary-width fix:** it changes the baseline city (17 Venice connector roads now cut blocks), so all HYBRID signatures differ from HYBRID-CORE-01. The earlier verifiers still pass because they compare page against Node.
- **Pre-existing:** the alternate seed's main-bridge refusal is unchanged.

## 9. Next

Human review. HYBRID-03 is not started.
