# HYBRID-01 Dual Mobility City

- **Date:** 2026-11-12.
- **Status:** Implemented and verified: `scripts/verify-hybrid-01.mjs` 16 of 16. `npm run build` bundles the new entry. Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-01.json`.
- **Question:** can one small urban area hold a Manhattan land-road system and a Venice canal system at the same time, with a designer-editable main road whose edits regenerate the dependent city?
- **Answer:** yes, as a vertical slice. A designer drags one of 4 main-road points and sees a legal candidate route, or a red invalid one with reasons. Apply regenerates roads, bridges, blocks, parcels and buildings in a worker. Reset reproduces the original city exactly.

## 1. Run

- Start: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4300` (or `npm run dev`, port 5173).
- Open http://127.0.0.1:4300/experiments/hybrid-dual-mobility/index.html.
- Steps:
  1. In **Edit Road** mode, drag a numbered black point.
  2. Watch the candidate route. A dashed green line (orange over a bridge) means valid. Red legs and a red point mean invalid, and the panel lists the reasons.
  3. Press **Apply**. It is disabled while the route is invalid or unchanged.
  4. Use **Undo** to swap back to the previous applied scenario (press it again to redo).
  5. Use **Reset** to return to the baseline, and **Save state** to download the scenario JSON.
  6. Change **Route preference**: Grid-Oriented (default), Shortest Valid or Terrain-Sensitive.
  7. Use the layer toggles: Land network, Water network, Bridges, Invalid / disconnected, Parcels and buildings.

## 2. Study Area

- **World seed:** 6202.
- **Cell:** (2, 1) of the continuous growing-world terrain (1,024 m, 4 m grid). A river crosses this cell, so both systems have a reason to meet.
- **Study area:** the central 512 × 512 m window. All metrics are measured inside it, and the view is fixed on it (same camera for every screenshot).
- **Urban seed:** 620221.

## 3. How the Two Systems Are Composed

The existing generators are reused unchanged. The only new logic is a route planner and a composer that runs inside the existing `growth.transition` hook of `generateNetwork`.

| Step | What runs | Reused or new |
| --- | --- | --- |
| 1. Main road | `routePlanner.js`: 8-direction least-cost search on the terrain grid with explicit straight bridges | New (smallest missing interface) |
| 2. Manhattan district | Distance buffer of 160 m around the main road | New, a few lines |
| 3. Manhattan grid | `generateNetwork` with the Manhattan `grid` strategy, lattice anchored at point 1 (`growth.grid`), kept only inside the district | Reused |
| 4. Venice base | `generateNetwork` with the Venice `canalStreet` strategy: canals, quays, bridges, lanes | Reused |
| 5. Composition | `growth.transition`: remove Venice lanes inside the district further than 20 m from water; insert main pieces, then grid pieces | New composer on the existing hook |
| 6. City | `generateBlocks` → `generateParcels` → `generateBuildings` with `ruleAt`: Manhattan rules inside the district, Venice rules outside | Reused |

**Insertion rule:** every inserted polyline is tested against the existing edges.

- A land road that would cross a canal is refused.
- Any crossing on a bridge deck is refused.
- Any other crossing splits the existing edge (`splitEdgeAt`) and becomes a real junction.

Refused crossings are logged and drawn as red crosses.

**Separate networks:**

- Canals (`kind: canal`) and land roads never share a node.
- Bridges (`kind: bridgeCandidate`) belong to the land network and pass over the canals without a junction.

## 4. Route Rules and Presets

- **Hard rules, never weights:**
  - A road cell is dry land with slope ≤ 10°, the Manhattan road limit.
  - Water is crossed only by a straight bridge: every cell under the deck is water, the span is ≤ 80 m (the Manhattan bridge limit), both abutments are dry and passable, and the grade is ≤ 6 %.
- **Cost per metre:** `1 + slope·(slope/limit)² + align·|sin 2(θ − axis)|`. A bridge adds `bridgeCostM`.

| Preset | slope | align | bridgeCostM |
| --- | --- | --- | --- |
| Grid-Oriented (default) | 0.5 | 2.5 | 60 |
| Shortest Valid | 0.2 | 0 | 20 |
| Terrain-Sensitive | 4 | 0.5 | 120 |

- **Same planner for preview and result:** the page and the worker run the same planner on the same fields. The preview the designer sees is therefore the route that Apply builds.
- **Public parameters (7):** 4 control points, the preset, the district radius (160 m) and the main-road width (20 m). The last two are fixed constants in `STUDY`.

## 5. Saved State

Save state downloads one JSON. It holds:

- experiment and generator version;
- world seed, cell and urban seed;
- the control points and the preset;
- the route weights, district radius, main width and quay distance;
- the network signatures and validity;
- all metrics;
- the time of Apply.

The same inputs reproduce the same city (check 1).

## 6. Results (Node, same as the page)

| Measure (inside 512 m) | Baseline | Point 2 moved to (1980, 960) |
| --- | --- | --- |
| Main road km | 0.77 | 0.95 |
| Manhattan grid km | 2.18 | 1.85 |
| Venice lanes and quays km | 1.91 | 1.95 |
| Canals km | 1.33 | 1.33 |
| Bridges main / grid / Venice | 1 / 0 / 7 | 1 / 0 / 7 |
| Main-road bridge | 72 m, grade 0.2 % | 80 m, grade 1.0 % |
| Blocks (whole cell) | 43 | 38 |
| Parcels Manhattan / Venice | 319 / 111 | 362 / 65 |
| Waterfront parcels (≤ 30 m) | 103 | 96 |
| Buildings Manhattan / Venice | 296 / 94 | 330 / 54 |
| Mean height Manhattan / Venice | 87.2 / 12.8 m | 85.0 / 13.2 m |
| Land network components (largest share) | 2 (95.7 %) | 1 (100 %) |
| Water network components | 1 | 1 |
| Land–water shared nodes | 0 | 0 |
| Refused crossings / junctions inserted | 0 / 16 | 0 / 14 |

The Terrain-Sensitive preset with the baseline points gives a 753 m route instead of 768 m, with a different network.

## 7. Performance (measured, 1500 × 960 page, headless Chrome)

| Measure | Value |
| --- | --- |
| First city after page open (warm dev server) | 2.7 s |
| First city after page open (cold dev server, first module transform) | about 15 s |
| Apply click to result | 2.0–2.9 s |
| Worker time per Apply | route 13–15 ms, grid 140–210 ms, network 550–800 ms, blocks / parcels / buildings 1.4–1.9 s |
| Route preview during drag | max 18.7 ms |
| Drag frame (preview + redraw) | mean 13.1 ms, max 20.8 ms over 48 frames |
| Redraw only | about 2–4 ms |

## 8. Verification (`scripts/verify-hybrid-01.mjs`, 16 of 16)

**Node:**

1. Determinism.
2. One point moved: network, blocks, parcels and buildings all change.
3. Control point on water: rejected with a reason, nothing generated.
4. Separate networks.
5. Bridges over water and on land at both ends, within the span and grade limits.
6. No building in water; no inserted road through a building.
7. No illegal crossing built.
8. The preset changes the route.

**Browser (real mouse):**

9. The first city equals Node.
10. A drag moves the point and updates the preview without regenerating.
11. An invalid drag shows red and disables Apply.
12. Apply equals Node for the same points.
13. The layer toggles change the drawing.
14. Undo, redo, and Reset from the edited city reproduce the baseline exactly.
15. No main-thread stall; the saved state is complete.
16. No browser errors.

## 9. Screenshots (same camera; seed 6202, cell (2, 1), preset Grid-Oriented)

| | |
| --- | --- |
| A · baseline | ![A](../../assets/screenshots/procedural-mini-world/hybrid-01-a-baseline-before.png) |
| B · dragging point 2, valid preview | ![B](../../assets/screenshots/procedural-mini-world/hybrid-01-b-preview-debug.png) |
| C · point 2 on water, invalid | ![C](../../assets/screenshots/procedural-mini-world/hybrid-01-c-invalid-debug.png) |
| D · after Apply | ![D](../../assets/screenshots/procedural-mini-world/hybrid-01-d-applied-after.png) |
| E · networks only (debug) | ![E](../../assets/screenshots/procedural-mini-world/hybrid-01-e-networks-debug.png) |
| F · after Reset, identical to A | ![F](../../assets/screenshots/procedural-mini-world/hybrid-01-f-reset-compare.png) |

## 10. Files

- **New experiment:** `experiments/hybrid-dual-mobility/`:
  - `index.html`, `hybrid.js`, `hybrid.css`;
  - `hybridWorker.js`;
  - `hybridGenerator.js` (study, composer, metrics);
  - `routePlanner.js`.
- **New verifier:** `scripts/verify-hybrid-01.mjs`.
- **Changed:** `vite.config.js`, one entry `hybridDualMobility`.
- **Unchanged:** the twin world (TWIN-04 to TWIN-07), the procedural film, all generators in `seed-terrain/`, and Firebase production.

## 11. Limitations (honest)

- **Baseline land network has 2 components:** one fragment of 4 Manhattan grid edges west of the study area (x 1590–1750, 4.3 % of length) is not joined. (Corrected in HYBRID-01.5: an earlier version of this report called it a Venice lane fragment.) The main road itself is always in one component. The edited scenario has 1 component.
- **Pre-existing Venice behaviour:** 17 road samples fall inside Venice buildings, and 2 buildings touch bank water. The same counts appear in pure Venice, so the composer does not cause them; they are reported, not fixed.
- **District shape:** the Manhattan district is a fixed 160 m buffer around the main road. The grid is clipped to it, not grown, and no grid street crosses the river (grid bridges 0).
- **Router limits:** the router works on the 4 m raster in 8 directions. Main-road corners therefore look stepped, and bridges are straight only.
- **Heights:** Manhattan buildings average about 86 m. These are the Manhattan rules as they are, and were not tuned here.
- **Signatures:** the network signature differs between Node and the browser (known `axisDeg` rounding, as in TWIN and EXP-01). The other signatures and all metrics are equal.
- **View and history:** the view is 2D top-down only, and Undo is a single level.

## 12. Next Experiment (not started)

HYBRID-02 could let the grid grow across the river with its own bridges and replace the fixed buffer with a district shaped by water distance. It waits for human review of HYBRID-01.
