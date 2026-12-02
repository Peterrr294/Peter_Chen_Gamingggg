# A City of Cities course additions

Prepared on 2026-11-10 from PWB Class 08, Class 09 and Class 10, with a planning assumption of 20 working days remaining. This is a proposed scope and acceptance plan. Future stages remain proposed until their runtime evidence exists.

## Course evidence

The supplied decks contain 26, 31 and 30 slides respectively. Slide numbers below follow their numbered slide order. The assignment pages use conditional language such as considering whether a system belongs in the student's world. The examples establish design options. Final grading criteria and submission dates were not supplied in these decks.

| Source | Assignment content | Application in this project |
| --- | --- | --- |
| Class 08, slide 23 | Inhabitants and their behavior, state machines or schedules or behavior trees, emergence from simple rules, interacting agent species | One vehicle role with a finite state machine and a task schedule. A small bird population can later respond to vegetation and nearby vehicles. |
| Class 08, slide 26 | Define scale, keep objects proportional, relate resolution to scale and camera | Verify the repository's meter convention. Document representative road, vehicle, tree and bird dimensions. Use overview and street cameras to assess legibility and detail. |
| Class 09, slide 22 | Road strategy, plots for facilities, procedural buildings, zones controlling building height or type | Preserve existing grid and organic strategies. Audit existing parcels and building rules. Map service facilities to actual reachable sites. Identify any explicit zoning gap before adding another building system. |
| Class 09, slide 31 | Choose urban simulation variables, resource flows, agents carrying out tasks and schedules across roads and buildings | One conserved cargo type, a source facility and a destination facility, with delivery vehicles on the actual road graph. Cross-city delivery depends on an actual graph path. |
| Class 10, slide 21 | Creatures, anatomy, locomotion and behavior | One parameterized bird species, simple wing motion, and feeding, resting and flying states tied to the existing landscape. |
| Class 10, slides 27–30 | Genotype, phenotype and fitness, then selection and reproduction if evolution is adopted | Describe possible bird traits and fitness. Runtime evolution is a later stretch item requiring a reproducible generation comparison. Current Urban DNA adaptation is documented under its own mechanism. |

Class 08 also illustrates flocking, stigmergy, perception and behavior trees. Class 09 illustrates zoning and regional flows. Class 10 illustrates creature architecture and evolutionary selection. Vegetation is a project choice connecting landscape and habitat. A vector overlay is a project choice for explaining movement. Neither has a separate explicit assignment in these three decks.

## Current baseline

The local branch is experiment/procedural-growing-world. The working tree contains earlier uncommitted implementation.

- The twin showcase uses seed 6202, Manhattan and Fez, at steps 22, 27 and 34. Its saved mature stage has 36 regions.
- The existing TWIN-01 evidence reports zero cross-city road joins. Fez roads fail to reach accepted boundary gates even where the gate terrain is passable. The organic generator cause is pending verification.
- TWIN-02 already contains landscape colors and instanced vegetation. Existing Node evidence reports 21,144 instances, deterministic placement and no tested road, water or building overlap.
- TWIN-02 verification is now closed with four Node checks and five browser checks passing. The browser-only rerun reused configuration-matched Node evidence after the original Node checks also passed during this session.
- Showcase opening regenerates chunk geometry. Existing loading times are substantial and must be considered before adding agents.
- The final browser comparison measured 97.8 s before, 98.8 s after and 98 s on reopening, with vegetation itself built in 665 ms. A restored Grow completed step 35 in 4.57 s. The overview still exposes a rectangular palette change between committed terrain and its surrounding preview. These observations remain separate loading and visual issues.
- During continuation testing, snapshot restoration exposed a missing territory analysis object, then missing replay of the 34 historical events. The loader now uses the existing TerritoryModel.build history replay for real worlds without a saved analysis. The before, contact and after stages passed history-count checks, and the browser completed step 35 after the repair.

## Delivery sequence and time limits

The day counts below are planning limits chosen for the remaining month. They are not course deadlines. Each stage ends with a runnable scene and evidence. A failed gate produces a documented working fallback before later additions.

| Order and budget | Deliverable | Scope limit | Acceptance |
| --- | --- | --- | --- |
| 1 — 2 days | Close TWIN-02 verification, establish scale, and address one showcase loading bottleneck | One existing twin snapshot, overview and observation cameras, existing vegetation classes. First inspect existing baked presentation assets and caching mechanisms | Actual browser comparison, working vegetation switch, deterministic reload, one successful Grow or recorded stall, measured render and load times, completed results and image links. Before agents, demonstrate a faster reopen or progressive access to the observation area and record the measured limit |
| 2 — 4 days | Resolve one real Manhattan–Fez road interface | Diagnose the existing organic entry/gate path and make the smallest general fix | A recorded cross-city join and a graph path between chosen facilities, with sampled geometry and terrain validation. Preserve the old snapshot as baseline and produce a separately identified revised case. At the time limit, keep local-city tasks working and mark cross-city tasks blocked |
| 3 — 5 days | Vehicle tasks and visible vector behavior | Start with one vehicle, then cap at 12. One cargo type, two facilities, one role | Idle → loading → traveling → unloading → returning, with a blocked state for unreachable tasks. Cargo conservation, graph-following motion, readable direction/velocity overlay, pause/resume/reset, reproducible simulation at a fixed timestep |
| 4 — 4 days | One creature species inhabits the landscape | Start with one parameterized bird, then cap at 16. Three main states and simple procedural wing motion | Body proportions, wing length and speed have visible effects. Birds choose existing habitat, respond to a nearby disturbance, and remain above terrain. The same simulation seed and step sequence reproduce initial conditions and state changes |
| 5 — 5 days | Integrated presentation and reliability | One mature world, one observation area, one vehicle route and one habitat area | Open the world, select an agent, follow its task, inspect the city interface, pause/reset and repeat the demonstration. Record loading and frame costs, capture a short real runtime sequence, and resolve the most visible defects |

## Task checklist

Checked on 2026-11-10 by reading code and existing records only; nothing was re-run for this list. Labels: **Done** (runtime evidence recorded), **Pending verification** (implemented or partly evidenced, check still open), **Not started** (no code or record found). All Done items are still pending human review and are not committed. Each item gives its purpose, then its acceptance check.

### 1. World overview and loading speed

- [x] **Done — Overview and observation cameras.** Purpose: one view of both cities and one fixed view of their meeting edge. Accept: the twin scene opens on `fitRegion(-3, -1, -2, 1)` and offers an overview button ([TWIN-01](./TWIN-01-MANHATTAN-FEZ-SHOWCASE.md) section 5, `main.js` twin controls).
- [x] **Done — Loading baseline measured.** Purpose: know the current cost before adding agents. Accept: before 97.8 s, after 98.8 s, reload 98 s recorded ([TWIN-02](./TWIN-02-TERRAIN-AND-VEGETATION.md) section 3).
- [x] **Done (TWIN-03, 2026-11-11) — Progressive observation area.** Purpose: make the showcase usable for a demo. Accept: same snapshot and camera, the observation area becomes viewable measurably sooner, with the same region signatures. Result on one device: observation area 4.6 s vs 85.4 s serial; world ready 25.2 s vs 91.3 s; longest frame gap 261 ms vs 3011 ms; 10 of 10 checks (`scripts/verify-twin-03.mjs`). `&loader=serial` keeps the old load.
- [ ] **Not started — Preview boundary contrast.** Purpose: remove the rectangular palette change around loaded regions. Accept: overview screenshot with no visible rectangle between committed terrain and the preview ([TWIN-02](./TWIN-02-TERRAIN-AND-VEGETATION.md) section 5).

### 2. Two-city growth, meeting and real road connection

- [x] **Done — Manhattan and Fez grow in one world.** Purpose: two real city morphologies from one seed. Accept: seed 6202 snapshot with stages 22, 27 and 34; Node 5 of 5 ([TWIN-01](./TWIN-01-MANHATTAN-FEZ-SHOWCASE.md)).
- [x] **Done — Cities meet.** Purpose: a recorded contact edge between the two territories. Accept: the contact stage shows a shared Manhattan–Fez edge in the observation area ([TWIN-01](./TWIN-01-MANHATTAN-FEZ-SHOWCASE.md) section 4).
- [ ] **Pending verification — Second full browser run of TWIN-01.** Purpose: confirm reproducibility on an awake machine. Accept: all three stages match Node in a second uninterrupted run ([TWIN-01](./TWIN-01-MANHATTAN-FEZ-SHOWCASE.md) section 5).
- [x] **Done (TWIN-04, 2026-11-11) — Why no Fez lane reaches a gate.** Purpose: find the cause of 0 cross-city joins. Accept: one recorded cause in the organic generator, shown on one gate with sampled terrain. Result: a river separates the gates from the newcomer's Fez road, and the organic generator cannot cross water. The TWIN-01 claim that terrain was not the cause was wrong and is corrected in [TWIN-01](./TWIN-01-MANHATTAN-FEZ-SHOWCASE.md) section 3.
- [x] **Done (TWIN-04, 2026-11-11) — One real Manhattan–Fez road join.** Purpose: unblock cross-city delivery. Accept: at least 1 recorded cross-city join and a graph path from the Manhattan root to the Fez root in a separately named revised case; the old snapshot is kept as baseline. Result: 1 recorded join with a 28 m bridge; RoadGraph path 6,495 m; 11 of 11 checks (`scripts/verify-twin-04.mjs`). The default view is TWIN-04; `&showcase=twin-01` opens the baseline.

### 2b. Land use and urban form (added 2026-11-11; experimental modes, the default demo unchanged)

- [x] **Done (TWIN-05) — Procedural zoning.** Purpose: urban, low, productive and natural land from real terrain, access and development data. Accept: several categories per city, no switching at region edges, roads and the RoadGraph join unchanged. Result: `&zoning=1`, 14 of 14 ([report](./TWIN-05-PROCEDURAL-ZONING.md)).
- [x] **Done (TWIN-06) — Non-rectangular frontier growth.** Purpose: the city edge follows its roads, not the chunk outline. Accept: much less of the outer boundary built up to the region edge, with real geometry. Result: 30.2 % → 2.3 % ([report](./TWIN-06-FRONTIER-GROWTH.md)).
- [x] **Done (TWIN-07) — Connectivity and growth recovered in frontier mode.** Purpose: keep the join and sustained growth together with the frontier footprint. Accept: a recorded Manhattan–Fez join and at least 35 committed steps on seed 6202. Result: join at step 38 (path 14,547 m), 40 steps; `&frontierGrowth=1`, 14 of 14 ([report](./TWIN-07-CONNECTIVITY-GROWTH-RECOVERY.md)).
- [ ] **Pending verification — Joins on other seeds.** Purpose: show the connection is not specific to seed 6202. Accept: a recorded join on a second seed. Status: seeds 6203 and 6209 grow 40 steps but form no join (the cities do not meet / the interface rules refuse).

### 3. Terrain and vegetation

- [x] **Done — Landscape colors and instanced vegetation.** Purpose: readable terrain and habitat for later creatures. Accept: Node 4 of 4, browser 5 of 5; 21,144 deterministic instances with no tested road, water or building overlap ([TWIN-02](./TWIN-02-TERRAIN-AND-VEGETATION.md)).
- [x] **Done — Snapshot continuation.** Purpose: Grow can continue from the saved showcase. Accept: history replay repaired; the browser completes step 35 ([TWIN-02](./TWIN-02-TERRAIN-AND-VEGETATION.md) section 3).
- [ ] **Not started — Vegetation in the surrounding preview.** Purpose: no bare ring around the world. Accept: the preview shows the same vegetation classes at a measured added cost. Optional; only after item 1.

### 4. Object scale and observation cameras

- [x] **Done (SCALE-01, 2026-11-11) — Meter convention confirmed.** Purpose: all later objects share one unit. Accept: a short table in this file states 1 world unit = 1 m with evidence from code (chunk size, road width, building height). Result: table below; `scripts/verify-scale-01.mjs` 6 of 6.
- [ ] **Pending verification — Representative dimensions.** Purpose: keep roads, trees, vehicles and birds proportional. Accept: the table lists road width, tree height, vehicle length and bird wingspan in meters, each measured in the running scene. Status: roads, buildings and trees are measured. The vehicle and bird rows are planned values; they can only be measured once those objects exist (sections 5 and 6).
- [x] **Done (SCALE-01) — Street-level camera.** Purpose: judge detail at human scale. Accept: one fixed low camera in the observation area, reachable from the panel, with one screenshot. Result: "Street view (eye height 1.7 m)" in the Growing world panel. It stands on the main road nearest the centre of the first Manhattan region of the observation area (chosen in a fixed order), 1.7 m above the drawn road surface, looking along the road. It works in the default and frontier modes.

**Scale table (1 world unit = 1 m).** Measured on the TWIN-04 world, seed 6202, regions `c_-3_0`, `c_-4_0`, `c_-2_0`, `c_-1_-3` (evidence `experiments/city-of-cities/evidence/scale-01-dimensions.json`).

| Object | Value | Source |
| --- | --- | --- |
| Region (chunk) | 1,024 m square; 257 × 257 height samples, 4 m apart | `CHUNK_SIZE`, terrain grid |
| Terrain height in these regions | 7.4–137.7 m | terrain fields |
| Manhattan avenue / street | 20 m / 12 m wide (9.2 km / 24.1 km of each measured) | generated network |
| Fez main street / lane / bridge | 8 m / 4 m / 8 m | generated network |
| Manhattan building | 32 / 43 / 90 m at the 5th / 50th / 95th percentile, tallest 115 m (9 / 12 / 25 floors at 3.6 m) | generated buildings |
| Fez building | 3.2 / 6.4 / 6.4 m, tallest 9.6 m (1–3 floors at 3.2 m) | generated buildings |
| Trees | woodland 9–15 m, riverbank 8–13 m, meadow 7–12 m, shrubs 2–3.5 m | vegetation meshes × instance scale |
| Street-view eye height | 1.7 m above the drawn road surface | running camera (browser) |
| Drawn road lift | about 1.5 m above the terrain (rendering offset for distant views) | running scene (browser) |
| Vehicle (planned) | car about 4.5 m long, 1.8 m wide; fits a 4 m Fez lane | real-world reference, not yet in the scene |
| Bird (planned) | wingspan about 0.6–0.7 m (pigeon size) | real-world reference, not yet in the scene |

Notes:
- Manhattan's 20 m / 12 m streets are narrower than the real 30 m / 18 m (an earlier prototype assumption).
- The 1.5 m road lift is visible at street level, where roads look like flat raised plates.

### 5. Vehicle agent, task scheduling, cargo and vector display

No vehicle, cargo or creature code exists in `experiments/city-of-cities/`. The only arrows are growth-history arrows in `GrowthOverlay.js`.

- [ ] **Not started — Two facilities on real plots.** Purpose: tasks start and end at real places. Accept: one source and one destination on existing buildings with a verified road access point.
- [ ] **Not started — One vehicle with a state machine.** Purpose: show agent behavior on the real road graph. Accept: idle → loading → traveling → unloading → returning, plus blocked for an unreachable task; motion follows graph edges at a fixed 1/30 s timestep.
- [ ] **Not started — Cargo conservation and schedule.** Purpose: one resource flow. Accept: loaded total equals delivered total plus cargo in transit at every logged step; cap of 12 vehicles.
- [ ] **Not started — Vector display.** Purpose: explain movement. Accept: direction and speed arrows shown on selection; pause, resume and reset reproduce the same run.

Depends on section 2 for cross-city tasks; local-city tasks can start without it.

### 6. One creature: anatomy, locomotion and behavior

- [ ] **Not started — Parameterized bird.** Purpose: one species with visible anatomy. Accept: body length, wing length and speed change the visible model and flight.
- [ ] **Not started — Wing motion and three states.** Purpose: locomotion and behavior. Accept: feeding, resting and flying, chosen from existing vegetation; birds react to a nearby vehicle and stay above terrain; cap of 16.
- [ ] **Not started — Reproducible run.** Purpose: evidence, not a one-off. Accept: the same simulation seed and step count give the same initial positions and state changes.

### 7. Final demonstration and performance check

- [x] **Done — Growth step timing split.** Purpose: measure where step time goes. Accept: evaluate / generate / refresh / render times recorded per step ([ORIGIN-04 performance](./ORIGIN-04-PERFORMANCE-AND-GROW-STAGES.md), 9 of 9).
- [ ] **Not started — Integrated demo script.** Purpose: one repeatable course demonstration. Accept: open the world, select an agent, follow its task, inspect the city interface, pause and reset, then repeat with the same result.
- [ ] **Not started — Frame and load costs per layer.** Purpose: keep the scene playable. Accept: added simulation below 3 ms per frame and about 30 fps in the observation view, measured per layer on the same device and camera.
- [ ] **Not started — Short runtime capture.** Purpose: final evidence. Accept: a real browser capture of the demo saved with seed, stage and parameters.

## Constraints on all additions

1. Retain the terrain-first city growth pipeline and the established city morphology generators. New elements read world data through existing interfaces wherever possible.
2. Preserve the established world seed and assign separate deterministic random streams to vegetation, task scheduling and creatures. Record their configuration with any saved demonstration.
3. Use existing graph connections for vehicles. A missing graph route yields an explicit blocked task. Position coincidence alone does not authorize traversal.
4. New facilities reference actual existing plots or buildings with a verified road access point. Keep their roles visible through selection and task information.
5. Represent object dimensions and speed in the verified world units. Population limits above are initial caps. Increase them only after measuring the same camera and world on the same device.
6. Use a fixed simulation timestep, initially 1/30 second, with a bounded amount of catch-up work after a suspended tab. Test pause, reset, world reload and chunk disposal.
7. Keep heavy spatial searches outside the per-frame path. Reuse vegetation instances and spatial indexes. Measure each added layer separately. Target an added simulation cost below 3 ms per frame on the test device and a playable observation view near 30 fps. If the baseline cannot meet the target, reduce the active view and population before increasing content.
8. Give each new module one responsibility. Begin each stage by searching existing code and tests. Reuse existing UI controls, screenshots and verification scripts where they cover the behavior.
9. Timebox scope. A second cargo type, a second creature species and runtime evolutionary optimization enter only after the integrated scene meets the acceptance checks.
10. Keep actual failures in the experiment record. Label a fixture or controlled test accurately. Record implemented, tested and proposed items separately.

## Evidence for the final course review

Use the same world and fixed cameras to demonstrate road/plot/building morphology, proportional scale, habitat placement, the vehicle state machine and cargo flow, and creature anatomy and behavior. Expose vector arrows and agent state on selection. Each demonstrated course concept must point to actual runtime behavior or be explicitly described as a design proposal.

The unfinished TWIN-02 browser verification and its results documentation have been completed. Stage 1 still includes reducing the measured showcase loading delay and confirming representative object scales. The next city-generation implementation is the road-interface gate, since the planned cross-city task depends on it.
