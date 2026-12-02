# TWIN-01 Manhattan x Fez Showcase

- **Task:** TWIN-01, 2026-11-10. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented. Node 5 of 5 (twice). Browser: the three stages equal Node (first full run); reopening verified separately; the second full run timed out because the machine was suspended (section 5). **Pending human review.** Not committed.
- **Open it:**
  - Start the dev server: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4300`.
  - Then open `http://127.0.0.1:4300/experiments/city-of-cities/index.html?world=twin`.
  - Stages: `&stage=before`, `&stage=contact`, `&stage=after` (default).
- **Controls (Growing world panel):** Showcase stage, Observation area (meeting edge), Overview (both cities), Top / Axonometric view, layer switches, Surrounding terrain (preview, not grown).
- **Rebuild the saved world:** `node --max-old-space-size=8192 scripts/build-twin-showcase.mjs` (about 3 minutes).
- **Verify:** `node --max-old-space-size=8192 scripts/verify-twin-01.mjs` (about 10 minutes). Evidence: `experiments/city-of-cities/evidence/twin-01-showcase.json` (Node checks; the browser results are in section 5, because both full runs stopped before writing the file).

## 1. Which Path Really Grows Two Cities

| Path | Two cities from their own cores? | Used here |
|---|---|---|
| `?world=growing&cities=manhattanGrid,fezOrganicCore` (WORLD-04 growing world) | **Yes.** Placement rule picks two cores; the existing scheduler grows both | **Yes** |
| `?world=origin` (ORIGIN-01 to 04) | No: one origin city by design | No |
| G03c-01 natural encounters / G03c-02 inter-city planner | Logic inside the growing world (the planner is on here) | Yes (planner) |
| G03b encounter fixture | Test only, cores placed by hand, **Chicago x Fez** (not Manhattan) | No |

**Three conditions, checked separately:**
- "fronts approaching": the nearest Manhattan chunk to the nearest Fez chunk, in cells;
- "shared edge": a Manhattan chunk and a Fez chunk side by side;
- "RoadGraph connected": a path from the Manhattan root to the Fez root over both road graphs plus recorded cross-city joins.

## 2. The Scene (reproducible)

**Configuration:**
- Seed 6202, cities Manhattan + Fez.
- Cores from the existing placement rule: Manhattan `c_-4_0`, Fez `c_-1_-3`, 3 cells apart.
- Road-front growth, 6 % ramps, junction ramps, continuous terrain, network integrity gate, G03c-02 inter-city planner.
- No boundary band.

**Budget:**
- 40 steps were explored; the saved scene stops at 34.
- Saved file: `experiments/city-of-cities/showcase/twin-01-manhattan-fez-6202.json` (36 chunks, 784 KB).

| Stage | Step | Regions (Manhattan / Fez) | Nearest | Shared edges between the cities |
|---|---|---|---|---|
| Before contact | 22 | 24 (15 / 9) | 2 cells | 0 |
| First contact | 27 | 29 (17 / 12) | 1 cell | 2: Fez `c_-2_0` grows between Manhattan `c_-3_0` and `c_-2_1` |
| After contact | 34 | 36 (22 / 14) | 1 cell | 3: Fez `c_-3_-1` also touches Manhattan `c_-3_0` |

**Observation area:**
- Cells (-3, -1) to (-2, 1): Manhattan `c_-3_0` and `c_-2_1`, with the river; Fez `c_-2_0`, `c_-2_-1` and `c_-3_-1`.
- On the Fez side, `c_-2_0` is open sloping land with river bends and no road near the Manhattan edges.

## 3. Real Results

**Road connectivity, on the RoadGraph (not by appearance):**
- **Not connected at any stage.** There are 0 recorded cross-city joins, and no path from the Manhattan root to the Fez root.
- No road ends meet in position across the two-city edges either (0 visual-only contacts).

**Why the roads did not join (every case recorded):**

| Step | Newcomer | Faces | Planner | Result |
|---|---|---|---|---|
| 27 | Fez `c_-2_0` | Manhattan `c_-2_1` | 2 gates accepted (of 4) | no Fez road on that side (`networkConflict: no child road on this side`) |
| 27 | Fez `c_-2_0` | Manhattan `c_-3_0` | 2 gates accepted (of 13) | same |
| 34 | Fez `c_-3_-1` | Manhattan `c_-3_0` | 2 gates accepted (of 4) | same |
| 37 (beyond the saved scene) | Manhattan `c_1_-2` | Fez `c_1_-3`, `c_0_-2` | 0 interfaces: the Fez chunks have no road end on that edge | a grid newcomer only continues its own lines |

> **Correction (TWIN-04, 2026-11-11):** the conclusion below is wrong. The gate cells are passable, but a river separates them from the newcomer's own Fez road. In `c_-2_0` the Fez road starts on a 4,446-cell land patch and all 4 gates lie on the 54,928-cell patch across the water. In `c_-3_-1` the two gates lie on separate patches of 9,750 and 109 cells. The organic generator has no water crossing, so no lane can reach them. See the TWIN-04 entry in the experiment log.

**Terrain is not the cause (superseded, see the correction above):**
- The accepted gate cells slope 0.9 to 8.7 degrees against the Fez road limit of 20 degrees, and none is water.
- Passable land connects every gate to the Fez roads of the newcomer.
- Yet the Fez organic network of `c_-2_0` (13 lanes) stays on the east side, 756 to 1,136 m from the gates, already before the ramp plan.
- The gates are passed to the organic generator as targets. Why no lane reaches them is inside that generator and is **Pending verification**.
- This also corrects WORLD-04b, which wrongly gave slope as the reason.

**G03b fixture:** it is Chicago x Fez with hand-placed cores. A Manhattan x Fez meeting with a real road join is still missing because no Fez lane reaches a gate (above). A Manhattan newcomer offers only its own coincident lines.

## 4. Screenshots (real program output, seed 6202)

**Overview, after contact** (step 34, 36 regions):
- Fez in the north: organic lanes on hilly land with river bends.
- Manhattan in the south: grid.
- Natural land between them: faded terrain preview, not grown.

![Overview](../../assets/screenshots/procedural-mini-world/twin-01-overview.png)

**Observation area, same camera for every stage** (cells (-3, -1) to (-2, 1)):

| Before contact (step 22, 24 regions) | First contact (step 27, 29 regions) | After contact (step 34, 36 regions) |
|---|---|---|
| ![Before](../../assets/screenshots/procedural-mini-world/twin-01-observe-before.png) | ![Contact](../../assets/screenshots/procedural-mini-world/twin-01-observe-contact.png) | ![After](../../assets/screenshots/procedural-mini-world/twin-01-observe-after.png) |

**Reading the observation area:**
- **Where the cities come close:** Manhattan's grid ends on the north edge of `c_-3_0` and the east edge of `c_-2_1`. Fez `c_-2_0` (centre) and `c_-3_-1` (top left, after contact) touch those edges.
- **Roads that really join:** none.
- **What separates them:**
  - In `c_-2_0` the Fez lanes stay on the east side; the land facing Manhattan is open (gentle, passable) and has no road.
  - In `c_-3_-1` the lanes stop short of the shared edge.
  - The river runs through Manhattan near the edge but does not block the Fez gates. The terrain check says passable land reaches them.

## 5. Reproducibility

| Check | Result |
|---|---|
| Saved state restores; every chunk regenerates to its saved signatures | PASS (36 chunks, Node, twice) |
| Each stage opens at its step; regions, cities and geometry equal Node | PASS for before, contact and after (first full browser run; network signature excluded: known `axisDeg` rounding) |
| Reopening the showcase | PASS in a separate run (`scratchpad` reopen test, one browser, two loads): identical stage, step, cities, regions and signatures |
| Second full browser run | **Timed out (recorded):** the machine was suspended. The Node restore took 7.7 hours instead of 108 s, and the next page load exceeded 15 minutes. Not a reproducibility failure; re-run on an awake machine is **Pending verification**. |

The camera opens on the same cells every time (`fitRegion(-3, -1, -2, 1)`).

## 6. Not Done or Pending

- **Cross-city road join:** not achieved. Root cause in the Fez organic generator: Pending verification.
- **Loading time:** the showcase regenerates every chunk from the saved state (no geometry cache), so opening a stage takes 83 to 233 s in the verification runs (24 to 36 chunks; it varies with machine load). The saved state does skip the candidate search and the refused builds of growth.
- **Grid newcomer:** Manhattan never offers a connector to Fez roads (no connector hook, G03c-02 limit).
- **Out of scope here:** vegetation, Vector, vehicle agents and characters.
