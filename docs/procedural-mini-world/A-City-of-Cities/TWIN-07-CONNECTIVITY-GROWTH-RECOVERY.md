# TWIN-07 Connectivity and Growth Recovery (frontier mode)

- **Date:** 2026-11-11.
- **Status:** Both TWIN-06 regressions addressed and verified: `scripts/verify-twin-07.mjs` 14 of 14. Regressions all pass: A 6 of 6, B 14 of 14, TWIN-06 13 of 13 (section 7).
- **Default:** the default `?world=twin` and `&zoning=1` are unchanged.
- **Git:** working tree only; not committed, not deployed.
- **Evidence:** `experiments/city-of-cities/evidence/twin-07-connectivity-growth.json`.

## 1. Run (recommended demonstration modes)

| Mode | URL (`/experiments/city-of-cities/index.html` + …) | Use |
| --- | --- | --- |
| A — stable demo | `?world=twin` | **Recommended for any audience**: TWIN-04, verified presentation build |
| B | `?world=twin&zoning=1` | TWIN-05 land use on the demo world |
| C | `?world=twin&frontierGrowth=1` | **TWIN-07**: non-rectangular growth, connected cities, 40 steps |
| D | `?world=twin&frontierGrowth=1&zoning=1` | C with land use (frontier profile) |
| — | `?world=twin&frontierGrowth=1&showcase=twin-06` | the TWIN-06 run, kept for comparison |

- **Snapshot:** `experiments/city-of-cities/showcase/twin-07-manhattan-fez-6202.json`, built by `scripts/build-twin-showcase.mjs --bridges --frontier --grid-gates --frontier-ports --steps=40`.
- **Contents:** seed 6202, 42 regions.
- **Stages:** before contact step 18, first contact step 23, after (the join exists) step 40.

## 2. Regression 1: Lost Road Connection

**Diagnosis** (TWIN-06 run, step 19: Manhattan newcomer `c_-2_-1` next to Fez `c_-2_-2`, 1 accepted Fez gate):

| Region generated… | Road ends on the shared edge | Ramp plan for the Fez gate |
| --- | --- | --- |
| without frontier pruning | at −2170 and −2370 (gate at −2204) | "nearest child road end is 33.53 m away": no join |
| with frontier pruning (TWIN-06) | none | "no child road on this side" |

- **The failure exists before pruning.** The planner is asymmetric: an organic newcomer routes lanes to accepted gates, but a grid newcomer ignores them ("own lines only; a mismatch stays a plan"). A grid line meets a gate only by coincidence.
- **Pruning then made it worse.** The gate had no network node, so it was not a frontier seed and its side was removed.
- **Not the cause:** coordinates, worker merge, RoadGraph merge or rendering.

**Fix (symmetric adaptation, opt-in saved flag `gridGates`):** `connectGridGates` in `NetworkGenerator.js` runs in a grid newcomer after its own lattice is built. For each accepted gate of the other city it does the following:
- One least-cost street from the gate to the nearest grid road, on passable land (no water, slope within the grid's 10° limit).
- It never enters another road cell, so it crosses nothing.
- It is at most one avenue spacing long (200 m), and at most one per shared edge.
- The grid edge it reaches is split, so the join is a real graph node.
- The gate is then a frontier node, so frontier pruning keeps the through-road to it.
- The planner, the ramp plan, join validation and the organic path are reused unchanged.

**Result (seed 6202):**
- 1 recorded join at step 38, built in Manhattan `c_1_0` (a grid newcomer) to Fez `c_1_-1`.
  - The connector is 16 m long. Height step 0 m, slope 1.9 degrees, dry land, 0 crossings.
- RoadGraph path from the Manhattan root to the Fez root:

| Stage | Step | Path |
| --- | --- | --- |
| before | 18 | none |
| contact | 23 | none |
| after | 40 | **14,547 m over 15 regions** |

- **Components:**
  - Combined graph of both cities: 4 components; the largest holds 2,366 of 2,380 nodes and includes both roots.
  - Manhattan alone: 4 components (3 small pieces, 14 nodes in total).
  - Fez alone: 1 component.
- **The two Fez contacts before step 38 got gates but were refused by the existing ramp rules:**
  - Step 23: no junction height passes, because a branch needs 83 m at 9 % and 60 m is available.
  - Step 26: no straight continuation at a junction.
  - Both refusals are recorded, not overridden.

## 3. Regression 2: Growth Exhaustion at Step 28

**Diagnosis** (TWIN-06 settings plus grid gates, rejection data per step):
- **At the stall** (step 29), 28 of 30 frontier candidates are refused before generation with "no road port on this side". The rest are occupied cells and one slope barrier. Frontier pruning had removed the outward road ends, so there was nothing to grow from.
- **The only 2 eligible candidates** (Manhattan `-4,-1` and `-5,0`) fail validation every time: an orphan road piece in the candidate's own network, and an unjoined entry.
- **They fail the same way in the TWIN-04 run, which has no pruning,** and were never grown there.
- **Conclusion:** pruning removed the alternatives that normally absorb such failures.

**Fix (opt-in saved flag `frontierPorts`):** the frontier pass keeps, on every side where the generator built a road end, one corridor to it. That is the best-class end (then the shortest weighted road distance), joined by its shortest road path from the frontier. Everything else still follows the reach budget.

**Result:**

| Seed | Committed steps (target ≥ 35) | Stall | Eligible candidates per step, late | Cross-city join |
| --- | --- | --- | --- | --- |
| 6202 | **40** (step 41 also commits) | none | Fez 5–8, Manhattan 11–17 | yes, step 38 |
| 6203 | 40 | none | Fez 5–8, Manhattan 7–8 | no: the cities never meet (8 cells apart at step 40) |
| 6209 | 40 | none | Fez 7–8, Manhattan 14–15 | no, see below |

**Seed 6209 contacts:**
- Step 18, Manhattan newcomer: the one Fez road end on the shared edge arrives at 45°, over the planner's 30° crossing limit.
- Step 39, Fez newcomer: the Manhattan regions it touches have no road end on those edges.

**Rejection histogram, seed 6202 TWIN-07 run (all 40 steps):**

| Reason | Count |
| --- | --- |
| Fez candidate: no road port on this side | 189 |
| Manhattan candidate: no road port on this side | 67 |
| Cell occupied by the other city (each direction) | 43 + 43 |
| Manhattan: terrain slope barrier (mean slope over 12°) | 16 |
| Validation, network integrity: orphan road component (Manhattan / Fez) | 11 / 2 |
| Validation: no parent road joined a child road (Manhattan / Fez) | 4 / 1 |

No step was forced, no step limit was raised, and no candidate was bypassed.

## 4. Footprint Stays Non-Rectangular

| Measure | TWIN-04 | TWIN-06 | TWIN-07 |
| --- | --- | --- | --- |
| Outer boundary with buildings within 40 m of the region edge | 30.2 % | 2.3 % | **10.4 %** |
| Building coverage 0–64 / 64–160 / 160–320 / 320–512 m from the outer edge | 0.22 / 0.25 / 0.26 / 0.27 | 0.02 / 0.03 / 0.05 / 0.09 | 0.08 / 0.09 / 0.14 / 0.18 |
| Manhattan growth regions: parcels on buildable land | 0.61 | 0.26 | 0.36 |

The side corridors give some edge contact back (one street per reached side). Coverage still rises from the outer edge inward, and edge coincidence is about a third of TWIN-04.

## 5. Determinism and Stability

- **Replay:** the TWIN-07 replay reproduces every saved signature in growth order and in reverse order.
- **Rebuild:** a rebuild with the same seed and growth sequence gives an identical world (timing fields aside).
- **Committed regions** are generated once from their saved context. The new rules are saved per region (`gridGates`, `frontierPorts`), so the TWIN-06 run still replays to its own saved signatures.
- **Zoning (mode D):**
  - Deterministic in both orders; buildings only on urban or low parcels; RoadGraph path unchanged.
  - Manhattan: 21,544 urban, 2,244 low, 702 productive, 779 natural.
  - Fez: 7,084 urban, 924 low, 343 productive, 304 natural.

## 6. Performance (same device, same session, six workers)

| Measure | TWIN-06 (30 regions) | TWIN-07 (42 regions) | TWIN-07 + zoning |
| --- | --- | --- | --- |
| First region | 1.5 s | 1.3 s | 1.2 s |
| Observation area | 3.3 s | 3.3 s | 3.3 s |
| World ready | 16.5 s | 27.3 s | 25.3 s |
| Longest frame gap while loading | 283 ms | 442 ms | 456 ms |
| Build in Node | 73 s, 28 steps | 124 s, 40 steps (3.1 s per step) | n/a |

TWIN-07 has 40 % more regions than TWIN-06 and loads in about the time the 36-region TWIN-04 demo takes (24.6–25.0 s measured today). Grow continues in the browser after step 40 (step 41 `c_2_-1`, equal to Node).

## 7. Regression Results (configurations A–D)

- C and D are covered by `verify-twin-07.mjs` (14 of 14).
- A, B and TWIN-06: see the line below, filled from the regression run.

| Configuration | Verifier | Result |
| --- | --- | --- |
| A `?world=twin` | `verify-twin-04-presentation.mjs` | 6 of 6 (load, camera, Grow to step 35, Reset, identical reload, no console errors) |
| B `&zoning=1` | `verify-twin-05.mjs --browser-only` (Node evidence reused; the TWIN-05 counts are also re-checked by `verify-twin-07.mjs`) | 14 of 14 |
| TWIN-06 run | `verify-twin-06.mjs` (full, including the rebuild) | 13 of 13 |
| C `&frontierGrowth=1` | `verify-twin-07.mjs` | 14 of 14 (with D) |
| D `&frontierGrowth=1&zoning=1` | `verify-twin-07.mjs` | included above |

## 8. Screenshots (real runtime, seed 6202)

| Subject | File |
| --- | --- |
| Connection before: TWIN-06 run, path debug on, no path | ![Before](../../assets/screenshots/procedural-mini-world/twin-07-connection-before.png) |
| Connection after: path Manhattan root → Fez root (14,547 m) | ![After](../../assets/screenshots/procedural-mini-world/twin-07-connection-after.png) |
| The join: grid gate connector in `c_1_0` | ![Join](../../assets/screenshots/procedural-mini-world/twin-07-join-closeup.png) |
| Full frontier world, top view | ![World](../../assets/screenshots/procedural-mini-world/twin-07-world-after.png) |
| Full frontier world, axonometric | ![World axo](../../assets/screenshots/procedural-mini-world/twin-07-world-axo.png) |
| City-to-nature transition | ![City-nature](../../assets/screenshots/procedural-mini-world/twin-07-city-nature.png) |
| Same view with zoning | ![Zoning](../../assets/screenshots/procedural-mini-world/twin-07-zoning.png) |
| Growth sequence: step 18 | ![Before contact](../../assets/screenshots/procedural-mini-world/twin-07-growth-before.png) |
| Growth sequence: step 23 | ![Contact](../../assets/screenshots/procedural-mini-world/twin-07-growth-contact.png) |
| Growth sequence: step 40 | ![After](../../assets/screenshots/procedural-mini-world/twin-07-growth-after.png) |

## 9. Files

| File | Change |
| --- | --- |
| `experiments/seed-terrain/NetworkGenerator.js` | `connectGridGates` and its opt-in call (grid newcomers with `growth.gridGates`) |
| `experiments/city-of-cities/FrontierGrowth.js` | side corridors (`keepSidePorts`, passed from the saved `frontierPorts` flag) |
| `experiments/city-of-cities/WorldContext.js`, `MorphologicalGrowth.js`, `WorldGrowthController.js`, `RoadGrowthFrontAdapter.js` | options `gridGates`, `frontierPorts`: saved per region and in the World State, kept by reset, part of the cache key |
| `experiments/city-of-cities/main.js` | `&frontierGrowth=1` opens TWIN-07, `&showcase=twin-06` the TWIN-06 run; stage labels |
| `scripts/build-twin-showcase.mjs` | `--grid-gates`, `--frontier-ports` (file `twin-07-…`) |
| `scripts/verify-twin-07.mjs` (new) | verification above |
| `scripts/verify-twin-06.mjs` | URLs now add `&showcase=twin-06` (the only test change; TWIN-06 is no longer the default frontier file) |

## 10. Remaining Limitations

- **One join on seed 6202, late (step 38).** The two earlier Fez contacts are refused by grade rules. Seed 6203 never brings the cities together within 40 steps, and seed 6209 has no road end that passes the interface rules (45° crossing; no Manhattan road end on the touched edges).
- **Corridors cost some edge contact:** edge coincidence is 10.4 % against 2.3 % in TWIN-06.
- **Manhattan keeps 3 small disconnected road pieces** (14 nodes in total) inside committed regions.
- **The recurring candidate failures remain:** orphan pieces in the candidate's own network and unjoined entries (18 attempts in 40 steps). They also occur without frontier pruning. In frontier mode the scheduler now always has alternatives.
- **A Grow step still blocks the page** for several seconds (main-thread generation).
- **Calibration covers seed 6202**; growth was checked on 6203 and 6209.
