# TWIN-04 Presentation Readiness — Manhattan x Fez

- **Date:** 2026-11-11 (presentation day).
- **Status:** Demo configuration verified in a real browser, 6 of 6 presentation checks. Connectivity (11 of 11) and the TWIN-03 loader regression (10 of 10) were verified earlier the same day.
- **Git:** working tree only. Nothing committed, pushed, merged or deployed.
- **Evidence files:** `experiments/city-of-cities/evidence/twin-04-presentation.json`, `twin-04-inter-city-roads.json`, `twin-03-observation-first-loading.json`.

## 1. Demo Configuration

| Item | Value |
| --- | --- |
| Start | `npm run dev` (Vite), then open the URL below. The port is the one Vite prints, normally 5173. |
| Demo URL | `http://localhost:5173/experiments/city-of-cities/index.html?world=twin` |
| Baseline (no connection) | add `&showcase=twin-01` |
| Snapshot | `experiments/city-of-cities/showcase/twin-04-manhattan-fez-6202.json` |
| Recommended seed | **6202** (the only verified twin snapshot) |
| Stage / growth step | after contact, **step 34**; one Grow gives step 35 |
| Regions | **36**: Manhattan 22, Fez 14 |
| Active City DNA | `manhattanGrid` (grid, origin `c_-4_0`), `fezOrganicCore` (organic, origin `c_-1_-3`) |
| RoadGraph connectivity | **Connected.** Path from the Manhattan root to the Fez root: 6,495 m over 9 regions, using 1 recorded cross-city join |

## 2. Road Connectivity Status (verified)

- **Cause of the earlier disconnection:** terrain and water.
  - A river separated the Manhattan gates from the newcomer Fez road, and the organic generator had no water crossing.
  - It was not a port mismatch, a RoadGraph merge problem, a coordinate conversion error, a worker merge error or a rendering gap.
  - The worker merge reproduces all 36 region signatures (network excluded: known `axisDeg` rounding).
- **Fix:** opt-in `entryBridges`. One `bridgeCandidate` edge under the existing grid bridge rules: at most 80 m of water, at most 6 % grade, abutments on passable land, no steep ground under the deck. Joins stay few: one per shared edge; any further join only within a 320 m lane.
- **Result:**
  - 1 join at step 27, between Manhattan `c_-2_1` and Fez `c_-2_0`: a 28 m bridge at 3.6 %, height step 0 m, dry land.
  - 3 other gates refused, each with its reason.
  - 34 of 36 regions identical to TWIN-01. `c_-2_0` changed by design; at step 34 the scheduler grows `c_-1_-2` instead of `c_-3_-1`.
- **Morphology:** every Manhattan region is grid and every Fez region organic. No road runs through a building. The road added along the city edge is +65 m.

## 3. Code Changes (TWIN-04, working tree)

| File | Change |
| --- | --- |
| `experiments/seed-terrain/NetworkGenerator.js` | `bridgeEntries`: bridge link for unreachable cross-city gates (opt-in) |
| `experiments/seed-terrain/networkStrategies.js` | organic `entryBridges` parameters (span 80 m, grade 6 %, water cost factor) |
| `experiments/city-of-cities/WorldContext.js`, `MorphologicalGrowth.js`, `WorldGrowthController.js` | option passed through, saved per chunk and in the World State |
| `experiments/city-of-cities/RoadGrowthFrontAdapter.js` | candidate cache key includes the option |
| `experiments/city-of-cities/UrbanEncounter.js` | `path()` also returns the route (node ids) |
| `experiments/city-of-cities/CrossCityPathView.js` (new) | debug layer: the RoadGraph path, the join and the bridge |
| `experiments/city-of-cities/main.js` | TWIN-04 snapshot by default (`&showcase=twin-01` baseline); debug toggle; in the showcase, Reset reloads the saved stage |
| `experiments/city-of-cities/WorldGrowthController.js` (presentation fix) | `resetToOrigins` keeps the growth options. They were dropped, and a later cross-city commit would have read an undefined list. Node check: reset, then 34 regrown steps reproduce the showcase exactly, with 1 join. |
| `scripts/build-twin-showcase.mjs` | `--bridges` builds the TWIN-04 snapshot (a rebuild is identical apart from timing fields) |
| `scripts/verify-twin-04.mjs`, `scripts/verify-twin-04-presentation.mjs` (new) | verification; `verify-twin-03.mjs` now targets `&showcase=twin-01` |

## 4. Performance (same device, browser, 6 workers)

| Measure | TWIN-03 record (2026-11-10, TWIN-01 snapshot) | TWIN-01 snapshot, today | TWIN-04 demo, today | TWIN-04 reload, today |
| --- | --- | --- | --- | --- |
| First region visible | 2.6 s | 3.2 s | 2.1 s | n/a |
| Observation area visible | 4.6 s (6 regions) | 5.9 s (6 regions) | 5.2 s (5 regions) | 5.2 s |
| Full world ready | 25.2 s | 36.5 s | 32.8 s | 32.6 s |
| Longest main-thread stall while loading | 261 ms | 397 ms | 469 ms | 342 ms |

- Today the machine runs slower than yesterday. The same TWIN-01 snapshot took 36.5 s instead of 25.2 s, so compare within a column day.
- Against the same-day TWIN-01 run, TWIN-04 adds no load time.
- The longest stall varied from 342 to 469 ms between runs. That is a small measurable spread and stays under 0.5 s.

## 5. Presentation Safety (verified, 6 of 6)

| Check | Result |
| --- | --- |
| Page loads | 36 regions, step 34, path connected; ready 32.8 s |
| Camera controls | drag and zoom move the camera after loading (and during loading, TWIN-03) |
| Grow after loading | step 35 adds `c_-4_5` (Manhattan), equal to the Node reference |
| Reset | "Reset (reload saved stage)" returns step 34 with identical signatures, vegetation hash and path; Grow is enabled again |
| Reload | identical signatures, vegetation hash 255180679, path 6,495 m |
| Console | no page or console errors over the whole sequence |

## 6. Screenshots (real runtime, seed 6202)

| # | Subject | File |
| --- | --- | --- |
| 1 | Full twin world, axonometric | ![World axonometric](../../assets/screenshots/procedural-mini-world/twin-04-presentation-world-axo.png) |
| 2 | Road network, top view (buildings and vegetation off) | ![Roads top](../../assets/screenshots/procedural-mini-world/twin-04-presentation-roads-top.png) |
| 3 | Inter-city boundary close-up (`c_-2_0` / `c_-2_1`) | ![Boundary](../../assets/screenshots/procedural-mini-world/twin-04-presentation-boundary-closeup.png) |
| 4 | RoadGraph connection debug (path, join, bridge) | ![RoadGraph debug](../../assets/screenshots/procedural-mini-world/twin-04-presentation-roadgraph-debug.png) |
| 5a | Growth before (step 34) | ![Grow before](../../assets/screenshots/procedural-mini-world/twin-04-presentation-grow-before.png) |
| 5b | Growth after (step 35, same camera) | ![Grow after](../../assets/screenshots/procedural-mini-world/twin-04-presentation-grow-after.png) |
| 6 | Morphology contrast at the meeting edge | ![Morphology](../../assets/screenshots/procedural-mini-world/twin-04-presentation-morphology-contrast.png) |
| extra | Connection before / after (TWIN-01 vs TWIN-04) | ![Before](../../assets/screenshots/procedural-mini-world/twin-04-join-before.png) ![After](../../assets/screenshots/procedural-mini-world/twin-04-join-closeup-after.png) |

## 7. Five-Minute Demonstration

Open the demo URL **before** the talk. A full load takes about 33 s; the observation area appears after about 5 s.

1. **0:00–0:45 · Loading.** Reload the page. The meeting edge appears in about 5 s while the outer regions keep loading. Drag and zoom to show the camera stays free, and point at the status line counting regions.
2. **0:45–1:30 · Two identities.** Press "Overview (both cities)" or "Axonometric view". Manhattan is a grid that crosses the river with grid bridges. Fez is organic lanes that follow the terrain. Both come from one terrain function, one seed and two City DNAs.
3. **1:30–2:30 · Meeting edge and connection.** Press "Observation area (meeting edge)". Turn on "Cross-city RoadGraph path (debug)": the yellow path runs from root to root, the magenta point is the recorded join and the cyan mark is the 28 m bridge. Say what it is: a real graph path over recorded joins, not a visual overlap.
4. **2:30–3:15 · Before and after.** Optionally open `&showcase=twin-01` in a second tab, already loaded. The same seed shows no path: the Fez road stopped at the river.
5. **3:15–4:15 · Growth continues.** Press "Grow one step". Step 35 adds a Manhattan region. The page pauses about 4–6 s during the step, because generation runs on the main thread.
6. **4:15–5:00 · Reset and wrap-up.** Press "Reset (reload saved stage)" (about 33 s; talk over it). Close with the limits (section 8) and the next phase: Procedural Zoning and Urban Activity.

## 8. Known Limitations

- **One** cross-city join. Wider fusion is not attempted, and the other three gates are refused by rule.
- A Grow step blocks the page for about 4–6 s (main-thread generation); only loading uses workers.
- A full load takes about 33 s on this device today. A slower laptop is **Pending verification**.
- The network signature in the browser differs from Node by the known `axisDeg` rounding. Every other signature matches.
- The surrounding terrain preview still shows a rectangular palette change.
- Verified for seed 6202 only. Other seeds are not prepared for the demo.
- The demo runs on the local Vite server; Firebase is not updated.

## 9. Planned Next (not started)

- Procedural Zoning and Urban Activity (the next phase after the presentation).
- Course additions still open: scale table and street camera, one vehicle role on the verified path, one bird species.
