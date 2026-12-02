# HYBRID-03 Editable Canal

- **Date:** 2026-11-13.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-03.mjs`: 18 of 18;
  - regressions on the final code: HYBRID-02B 23/23, HYBRID-02 22/22, HYBRID-01 16/16, HYBRID-CORE-01 20/20 (saved as `evidence/hybrid-*-regression-after-03.json`; the original evidence and screenshots of those tasks are kept);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-03.json`.
- **Answer:** one canal can be shaped by the designer (Edit Canal: drag K1 / K2). It enters the authoritative water, and the shared Venice, Manhattan, block, parcel and building generators respond. The city changes measurably and reproducibly, with zero road / water and building / water conflicts. Without a canal the city is exactly the HYBRID-02B city.

## 1. Protection

- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-03/`, containing:
  - all modified or untracked source files;
  - the tracked-file diff;
  - `protected-hashes.txt` (95 files);
  - `hybrid-02b-baseline-hashes.txt`, the HYBRID folder as validated in HYBRID-02B.
- **Protected files:** unchanged afterwards (P1).
- **Feature flag:** no separate entry was needed. The canal is a draft field that is off by default (N9: no canal gives the HYBRID-02B signatures exactly).

## 2. Canal Ownership (diagnosis)

| Layer | What it is in this cell |
| --- | --- |
| Natural water | The river of `environment.js` (`waterField`: river term only; no sea in cell (2, 1)) |
| Venice canals | 3 canal edges built by `canalStreet` only on terrain-analysis water regions, joining the water runs at the cell edges. All 3 are centrelines of the river: 100 % of their points are river water. |
| Rendered water | Marching-squares fill and shoreline of the authoritative field (HYBRID-01.5b / CORE-01) |
| Navigable network | The canal edges (`kind: 'canal'`), separate from land roads; bridges pass over them |
| Dependencies | Venice quays follow the water; bridges sit on canal crossings; blocks are cut by water; parcels and buildings are excluded from water |

**Conclusion:** no existing Venice canal can be moved independently of the river. Moving one means moving the river, which is environment geometry (a rewrite), and the brief says to keep the river unchanged.

**Smallest adapter:** a designer-owned canal K1, a branch from the river, added as one more term of the authoritative water field:

`phi_total(x, z) = min( environment.waterField.phi(x, z), distance(x, z, K1 centreline) − width / 2 )`

The environment formula is reused, not copied. It is not a visual overlay: every water consumer reads `phi_total` or the planning fields derived from it.

## 3. What the Canal Changes (one geometry for everything)

`contextFor(study, canal)` in `hybridGenerator.js` (cached per canal state) derives everything from `phi_total`:

| Consumer | How it gets the canal |
| --- | --- |
| Planning fields (4 m) | `waterMask` = `phi_total < 0` at every sample (verified: 0 differences over 66,049 samples); `waterSurface` = height + 1 there (as the continuous world does); not buildable within 2 m of the canal |
| Shared generators | Venice canal-street (quays, lanes, bridges), Manhattan grid, blocks, parcels and buildings run unchanged on these fields |
| Route planner, clearances, water distance | Rebuilt on the canal fields (the main road would bridge the canal if it had to cross it) |
| Exact-water exclusion (CORE-01) | `phi_total`: dead ends trimmed, buildings removed |
| Navigable network | K1 centreline inserted as a `canal` edge, joined to the river canal at a split node (`#K=K1`); bridges may cross it, land roads may not |
| Rendering | Fill and shoreline from marching squares on `phi_total` (worker, per applied canal); the shoreline lies on `phi_total = 0` (N2) |

## 4. Canal Rules (hard; `canalField.js`)

Each rule below gives an explicit reason when it fails, and the previous valid city is kept.

| Rule | Value |
| --- | --- |
| Width | 12 m (minimum 8 m) |
| Mouth | At least 2 m inside the river (keeps the water network connected; no isolated water) |
| Control points | At least 16 m apart (no zero-width or folded section) |
| Fold | Turn at K1 ≤ 100° (banks cannot overlap) |
| Self-intersection | Centreline must not cross itself |
| Reach into the land | At least 40 m |
| Extent | All points inside the study area |
| Protected geometry | Corridor at least 48 m (the bridge solver's search radius) from every designer bridge edit's anchor or approach waypoint |

**Why the bridge rule:** a designer bridge edit is never moved silently. The canal is rejected with an actionable reason, for example "conflicts with the designer edit of bridge C1 … restore or move that bridge first".

**Shape:** the centreline is a Chaikin curve through mouth, K1 and K2, so it is continuous without grid steps.

## 5. User Controls

- **Modes:** Edit Roads, Edit Bridges, **Edit Canal** (new), View.
- **In Edit Canal:**
  - The canal is highlighted (teal centreline); the fixed mouth sits in the river; K1 and K2 are draggable.
  - Before any canal exists, a dashed proposal says "drag K1 / K2 to add a canal".
- **While dragging:** a lightweight corridor preview (fill plus dashed banks) is drawn on the main thread. The worker checks the same hard rules Apply uses (≤ 10 ms round trip), and the corridor turns red with the reason when invalid. The city is not rebuilt while dragging.
- **Panel:** a "Canal" section with state, reasons, control points, length, reach into the land, width, water area, navigable length, roads crossing canals, and a "Remove canal" button.
- **Draft model:** the canal is part of the draft (draft key, network key, route preview, bridge previews), so stale replies are dropped and every preview is computed against the canal of the current draft. Apply, Undo, Reset and Save / Load State include the canal.

## 6. Experimental Comparison (seed 6202, cell (2, 1), baseline main road, Grid-Oriented, Node = page)

| Measure (study area) | No canal (HYBRID-02B) | A · original canal | B · toward the Manhattan grid | C · away from the main road |
| --- | --- | --- | --- | --- |
| K1 control points (mouth (2090, 1212)) | — | (2010, 1222) → (1950, 1240) | (2010, 1195) → (1950, 1195) | (2010, 1240) → (1955, 1258) |
| Water area | 34,480 m² | 36,048 m² | 36,016 m² | 36,048 m² |
| Navigable canal length | 587 m | 760 m | 759 m | 760 m |
| Land network components | 2 | 1 | 2 | 1 |
| Water network components | 1 | 1 | 1 | 1 |
| Bridges (all valid, ids unchanged) | 8 | 8 | 8 | 8 |
| Blocks (whole cell) | 48 | 49 | 48 | 48 |
| Parcels | 442 | 441 | 414 | 431 |
| Buildings | 390 | 398 | 366 | 381 |
| Land roads crossing a canal | 0 | 0 | 0 | 0 |
| Road samples in water (1 m, `phi_total`) | 0 | 0 | 0 | 0 |
| Buildings touching water (`phi_total`) | 0 | 0 | 0 | 0 |
| Generation time | 2.1 s | 3.0 s | 3.0 s | 2.8 s |

**Reading:**

- The canal adds about 1,550 m² of water and 173 m of navigable canal.
- The Venice quay network wraps around the new banks, which reconnects the separated grid fragment (land components 2 → 1 for A and C).
- Shifted toward the Manhattan grid (B), the canal cuts into the district block south of the main road: −28 parcels and −24 buildings against no canal, and the grid fragment stays separate.
- Shifted away from the main road (C), it takes Venice-zone land instead: −11 parcels.

## 7. Verification (`scripts/verify-hybrid-03.mjs`, 18 of 18)

| # | Check | Result |
| --- | --- | --- |
| N1 | Ownership | 3 river canal edges, all on river water; K1 edge present after Apply |
| N2 | Authoritative water | Mask = `phi_total < 0` at every sample; all 113 canal samples wet (98 newly wet); every shoreline vertex on `phi_total = 0` |
| N3 | Water network | K1 joined at a real node to the river canal, 1 water component, 0 shared nodes, 0 land roads across canals, all bridges valid, main road connected (A, B, C) |
| N4 | Conflicts | 0 road samples and 0 buildings in `phi_total` water, 0 roads in buildings, 0 invalid parcels (A, B, C) |
| N5 | Urban response | Four different building signatures; water area grows; parcels 442 / 441 / 414 / 431 |
| N6 | Rejections | Mouth on land; fold (162°); too short into the land (31 m); outside the study area; conflict with bridge edit C1 (33 m < 48 m) |
| N7 | Bridges | All 8 ids kept; a designer edit away from the canal (V1848_924 moved) has the same deck with and without the canal; conflicting edits are rejected (N6) |
| N8 | Determinism | Same input → same signatures and render geometry (sub-metre input noise normalised) |
| N9 | Inert when unused | No canal = HYBRID-02B city exactly |
| P1 | Protected files | 95 / 95 unchanged |
| B1–B8 | Browser | Original city = Node; real drags of K1 / K2 with preview; Apply A, B, C = Node; invalid fold shows the reason and disables Apply; Undo restores B exactly, Reset restores no canal, Save + Load + Apply reproduces C; performance; 0 errors |

## 8. Performance (same machine, warm dev server)

| Measure | Value |
| --- | --- |
| Canal drag preview (worker rule check) | Round trip median 4 ms, max 10 ms (worker < 1 ms) |
| Max drag frame | 5.3 ms |
| Main-route preview with a canal (canal-aware planner in the worker) | ≤ 57 ms |
| Apply A / B / C / load | 3.47 / 3.02 / 2.85 / 2.85 s (HYBRID-02B: about 2.7–2.9 s; the first canal state also builds its canal fields and router, about 0.4 s) |
| First city | 2.6 s (unchanged) |

## 9. Screenshots (same camera, study-area view; seed 6202, cell (2, 1))

| | |
| --- | --- |
| No canal (HYBRID-02B city) | ![none](../../assets/screenshots/procedural-mini-world/hybrid-03-none-before.png) |
| Edit Canal: dragging K2 (corridor preview) | ![drag](../../assets/screenshots/procedural-mini-world/hybrid-03-drag-debug.png) |
| A · original canal applied | ![A](../../assets/screenshots/procedural-mini-world/hybrid-03-a-original-after.png) |
| B · shifted toward the Manhattan grid | ![B](../../assets/screenshots/procedural-mini-world/hybrid-03-b-toward-grid-after.png) |
| C · shifted away from the main road | ![C](../../assets/screenshots/procedural-mini-world/hybrid-03-c-away-main-after.png) |
| Invalid proposal (folded) | ![invalid](../../assets/screenshots/procedural-mini-world/hybrid-03-invalid-debug.png) |

## 10. Files

- **New:**
  - `experiments/hybrid-dual-mobility/canalGeometry.js` (pure: rules, default, centreline, outline, keys);
  - `experiments/hybrid-dual-mobility/canalField.js` (validation, canal planning fields, regions on `phi_total`);
  - `scripts/verify-hybrid-03.mjs`.
- **Changed (HYBRID only):**
  - `hybridGenerator.js`: `contextFor`, canal input and validation, K1 water-network edge, water-area / navigable-length / road-canal-crossing metrics, designer-canal render flag.
  - `editModel.js`: keys include the canal.
  - `hybridWorker.js`: canal in generate / previews, `previewCanal`, regions of the applied canal.
  - `hybrid.js`, `index.html`, `hybrid.css`: Edit Canal mode, panel, preview, draft, Undo / Reset / Save / Load.
  - `scripts/verify-hybrid-02b.mjs`: its applied-key comparison includes the new canal part of the draft key.
- **Unchanged:** shared generators, `environment.js`, `hybrid-core`, Twin World, film, Firebase.

## 11. Remaining Limitations

- **One canal:** one designer branch, K1. The mouth position is fixed by default (only K1 and K2 are draggable); width is a constant 12 m; the canal ends in a basin and does not rejoin the river.
- **River canals:** Venice canals on the river itself are not editable. Doing so would require editable environment water (a different interface: an editable river term in `environment.js`).
- **Canal depth:** the canal is water in plan only. Terrain height is not carved; the water surface is height + 1 m, as the continuous world defines water elsewhere.
- **Venice canal centrelines:** canal-street does not create its own canal centreline in K1, because its canals come from the terrain analysis regions. The navigable edge is the HYBRID-inserted K1 centreline.
- **Bridges over K1:** a land road that must cross K1 does so only through a bridge (main-road planner automatically, or a designer crossing C1). No automatic Venice bridges are added over K1 in this version.
- **Draft-network build:** a new canal state costs one draft-network build (about 0.8–1 s) before bridge previews for it appear. Apply waits for that validation.

## 12. Next

Human review. HYBRID-04 is not started.
