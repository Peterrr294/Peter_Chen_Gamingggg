# HYBRID-09 Integrated Design Experience

- **Date:** 2026-11-15.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-09.mjs`: 14 of 14 (1 Node, 1 protected-file, 12 browser checks, one recorded multi-system session);
  - regressions on the final code: HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22 (evidence `hybrid-<task>-regression-after-09.json`);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-09.json` (checks, the recorded session, timings).
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-09/`. The 95 protected files are unchanged (P1), including the shared generators, rule files, Twin World and Procedural Film files.
- **Preflight:** HYBRID-07 and HYBRID-08 were confirmed complete before this task started (22/22 each; all 12 regressions; build).
- **Scope:**
  - **What changed:** the existing HYBRID-01…08 tools were organised into one workspace.
  - **Not added:** a new generator, a new design dimension or a 3D renderer.
  - **Geometry:** generated geometry is not changed for presentation; every committed city is compared with a Node generation of the same input.

## 1. UI Architecture

| Layer | What it is | Built from |
| --- | --- | --- |
| Design canvas (map, dominant) | Same 2D renderer. The 512 m study frame is the measurement boundary, labelled on the map; Compare can switch to the whole 1024 m cell | existing `draw*` functions |
| Mode selector, four groups | **1 Shape the city** (Roads, Bridges, Canal) · **2 Define urban character** (Density, DNA) · **3 Program the space** (Land use) · **4 Evaluate alternatives** (View, Compare). Any order | the existing mode buttons (ids unchanged) |
| Contextual inspector | Only the panel of the current mode is shown (`data-show`); View / Compare show the generated-city metrics and networks | existing panels |
| State bar (always visible) | Chips **City** (generated / generating), **Draft** (none / draft / invalid), **Scenario** (saved as X / not saved), plus one sentence saying what the map shows | new `renderState`, from the draft key and previews |
| Map badge and frame | GENERATED CITY (green), DRAFT PREVIEW · not generated (orange badge, dashed frame), INVALID DRAFT (red), GENERATING… (grey) | new `drawBadge` |
| Apply / Undo / Reset / Save / Load | Unchanged. Apply revalidates the whole draft (worker versioning and stale-response protection untouched) | existing |
| Consequences of the last Apply | Measured changes between the previous and the current generated city, classified A / B / C | new `consequences.js`, reusing the HYBRID-05 geometry diff and the metric utilities |
| Scenarios / Compare | Unchanged, plus land-use rows; same camera and scale for every scenario | existing HYBRID-05 code |
| Guided demonstration | Optional five-step walkthrough with real inputs and the normal Apply; Exit at any time | new `DEMO` steps, using the editors' own functions |

**Draft vs committed:** the draft is compared with the applied input per dimension (roads, bridges, canal, density, DNA, land use). The state bar names the pending dimensions (for example "Unapplied draft: density, DNA"). A draft is never committed by switching modes (B2, B3).

## 2. Interaction Walkthrough (the recorded session, real values)

| Step | What the designer does | Result (generated, = Node) |
| --- | --- | --- |
| 1 | Opens the page | Procedural city; Roads panel only; chips "generated · no draft · not saved"; saved as scenario A |
| 2 | Drags main-road point 3 into the river | **Invalid draft:** "leg 2 / leg 3: control point on water"; red badge and frame; Apply disabled; city unchanged. Reset returns the draft |
| 3 | Canal: drags the two K1 handles; Apply | Water 34,480 → 37,104 m²; 3,052 direct changes, 2 secondary, 0 unexpected; Apply 2.15 s |
| 4 | Propose crossings, choose P1; Apply | Bridge C2 on K1; land route O→D 398.7 → 126.4 m; 6 direct changes; Apply 2.17 s |
| 5 | DNA: nine strokes toward Manhattan; Density: one denser stroke along K1; one Apply | DNA area: storey 3.46 → 3.52 m, aspect 1.79 → 1.48, footprint 90 → 162 m²; realised FAR in the density area 18.49 → 19.46; 340 direct, 75 secondary (same blocks), 0 unexpected; K1 and C2 preserved; Apply 1.84 s |
| 6 | Land use: clicks 16 K1 lots, Waterfront Commons; Apply | 16 commons, 2,210 m² open space; those lots 13 → 0 buildings, coverage 0.651 → 0 (realised density 0 although the density target is positive); density and DNA inputs untouched; Apply 0.63 s |
| 7 | Moves K1 again (4 m) | Lots re-cut: 13 overrides matched by lineage anchor, **3 conflicts shown** (2 lots no longer exist, 1 would duplicate a program); none silently moved; Apply 2.64 s |
| 8 | Save scenario; Compare B with A | "Scenario: saved as B"; same camera (scale 1.532, origin (1768, 744)) for both; switch ≤ 11 ms |
| 9 | Verify B; Save state; Load in a new page; load a HYBRID-05 file | Verify identical; reload identical; the historical file generates the same city as Node with its draft key unchanged |
| 10 | Undo, Undo, Reset | Undo toggles deterministically; Reset gives exactly the initial city; scenarios kept |

## 3. Cross-System Conflicts and Resolutions

| Conflict | Visible handling |
| --- | --- |
| Invalid road / bridge / canal draft (for example a point in water, or a bridge that no longer fits after a canal change) | Draft marked INVALID (chip, red badge and frame, reasons in the panel); Apply disabled; the generated city is kept. HYBRID-03/04 rule: a K1-bound crossing that no longer fits is rejected with "select another proposal or keep K1 without a crossing" |
| Parcel identity changes after an infrastructure edit | HYBRID-08 reconciliation (by id, by lineage anchor, else conflict). Counts and reasons appear in the Land use panel and in the scenario table; nothing is moved to an unrelated lot (step 7) |
| Density target vs Waterfront Commons | The program wins (it forbids building). The consequences show the realised result (0 buildings, coverage 0) next to the unchanged density input |
| DNA edits with block-wide secondary effects | Shown, not hidden: class **B secondary** counts the changes elsewhere in blocks that also changed directly (the generators' block-local rules, HYBRID-07) |
| Unexpected changes | Class **C** with locations; 0 in every recorded step |

## 4. Design Consequences (A / B / C)

`consequences.js` reuses `geometryDiff` / `diffSummary` (HYBRID-05/05.1), `densityMetrics`, `morphologyMetrics`, `landUseMetrics` and `landRoute`. For every changed building or lot:
- **A direct:** inside a changed density or DNA stroke disc, on a lot whose program changed, or within 40 m of changed road / bridge / canal / block-outline geometry (the HYBRID-05.1 spatial-cause radius);
- **B secondary:** not direct, but in a block that also holds a direct change;
- **C unexpected:** neither.

This is location, not proven causation, and the panel says so.

**Known cases (N1):**

| Case | Direct | Secondary | Unexpected |
| --- | --- | --- | --- |
| HYBRID-07 DNA A | 289 | 88 | 0 |
| HYBRID-08 Commons | 12 | 0 | 0 |
| C2 crossing (route 398.7 → 126.4 m) | 6 | 0 | 0 |

**Also shown per Apply:**
- roads / bridges / canal changes and water area;
- blocks, lots and buildings added / removed, and buildings with a new height;
- cell coverage;
- realised FAR in the edited density area;
- DNA-area storey height and footprint aspect;
- programmed lots and open commons;
- the land route O→D.

## 5. Tests (`scripts/verify-hybrid-09.mjs`, 14 of 14)

**Node and protected files:**
- **N1:** consequence classification.
- **P1:** protected files, including Twin World and Film.

**Browser:**
- **B1:** initial workspace.
- **B2:** every mode opens with only its panel; the same city and draft persist across 8 mode switches.
- **B3:** an invalid operation is rejected; nothing is committed.
- **B4:** canal, then crossing (HYBRID-04 workflow) = Node.
- **B5:** DNA + density = Node; infrastructure overrides preserved; secondary changes classified.
- **B6:** land use = Node; density and DNA independent; realised outcome reported.
- **B7:** reconciliation after an infrastructure edit, conflicts visible.
- **B8:** scenarios hold all six dimensions; consistent Compare camera and coordinates; fast switching.
- **B9:** Save / Restore / Verify / Load and a historical file.
- **B10:** Undo / Reset determinism.
- **B11:** guided demonstration. All five steps run on real inputs: K1 + C2; DNA 9 + density 1; 33 lots assigned and 32 applied (1 reported conflict); Compare B vs A; Exit.
- **B12:** performance.

## 6. Performance (headless Chrome, 1500 × 960)

| Measure | Value |
| --- | --- |
| Initial load (page ready, first city) | 2.5 s |
| Mode switch | ≤ 23.5 ms |
| Lot pick / DNA / density stroke | ≤ 0.2 ms |
| Drag frame (max / mean) | 8.0 / 2.5 ms |
| Bridge preview round trip | 25–640 ms (worker) |
| Apply (canal / crossing / DNA + density / land use / canal re-edit) | 2.15 / 2.17 / 1.84 / 0.63 / 2.64 s |
| Consequences per Apply | 29–369 ms |
| Scenario switch | ≤ 11.2 ms |

**About the consequence timing:**
- It runs once per Apply, after the generated city is drawn ("measuring…" in the meantime), so Apply and editing are not delayed.
- The cost is dominated by the reused HYBRID-05 geometry diff: about 235 ms in Node for a canal edit.
- The first version took up to 411 ms. Caching the land route per result and indexing the changed geometry on a 40 m grid fixed it.
- The budget is ≤ 600 ms.

## 7. Screenshots (actual application, 1500 × 960)

All: seed 6202, cell (2, 1), K1 = (2090, 1212) → (1990, 1215) → (1860, 1225), C2 = proposal P1, DNA 3 × 3 strokes around (1925, 960), density (1990, 1195) r 110 m +0.3, 16 K1 lots Waterfront Commons.

- **A, initial workspace:** ![A](../../assets/screenshots/procedural-mini-world/hybrid-09-a-initial-workspace-after.png)
- **B, road editing with an invalid draft:** ![B](../../assets/screenshots/procedural-mini-world/hybrid-09-b-road-bridge-editing-debug.png)
- **C, canal moved and crossing chosen (draft):** ![C](../../assets/screenshots/procedural-mini-world/hybrid-09-c-canal-crossing-debug.png)
- **D, DNA + density draft:** ![D](../../assets/screenshots/procedural-mini-world/hybrid-09-d-density-dna-debug.png)
- **E, land-use draft:** ![E](../../assets/screenshots/procedural-mini-world/hybrid-09-e-land-use-debug.png)
- **F, Compare B against A:** ![F](../../assets/screenshots/procedural-mini-world/hybrid-09-f-scenario-compare.png)
- **G, integrated design result:** ![G](../../assets/screenshots/procedural-mini-world/hybrid-09-g-integrated-result-after.png)

**The recorded session** (every step's inputs, state, signatures and consequences) is in `evidence/hybrid-09.json` (`session`).

## 8. Files

- **New:**
  - `experiments/hybrid-dual-mobility/consequences.js`;
  - `scripts/verify-hybrid-09.mjs`.
- **Changed:**
  - `index.html`: grouped modes, state bar, demo, consequences panel, `data-show` panels, legend;
  - `hybrid.css`: workspace styles;
  - `hybrid.js`: contextual panels, state feedback, map badge, consequences after Apply / Undo, guided demo, map sizing from the window height, lab hooks.
- **Unchanged:** generators, worker protocol, scenario format, and all HYBRID-01…08 behaviour (regressions above).

## 9. Remaining Limitations

- **Consequence classes are spatial co-location** (40 m, same block). They are not a causal proof.
- **Consequence timing:** up to about 0.4 s on the main thread after a large infrastructure Apply. It is deferred, but it could move to the worker later.
- **Guided demonstration:** it prepares drafts and chooses the first proposal in the test; it does not explain every control. If a step's draft is invalid, the normal invalid state is shown.
- **Small screens:** the panels are still long on a narrow screen (the existing ≤ 900 px single-column layout); no mobile-specific design.
- **No 3D view.** Heights appear only as shading in the 2D map.
