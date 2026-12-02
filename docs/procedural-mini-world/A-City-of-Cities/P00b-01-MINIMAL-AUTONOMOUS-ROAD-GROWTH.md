# P00b-01 Minimal Autonomous Road Growth

- **Series:** P-Series. Task P00b-01, 2026-11-04.
- **Branch:** `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified in Node and in the browser (43 of 43 checks). **Pending human review**; not Human Accepted.
- **Not committed:** results not yet reviewed are not committed, as the brief requires.
- **Legacy:** G02c / G03c in `experiments/city-of-cities/` stay unchanged as the **Legacy Chunk-First Baseline**.
- **Superseded rule:** the 8 m grade sampling recorded here was fixed in P00b-01R (see [P00b-02a](./P00b-02a-PARAMETER-SENSITIVITY.md)).
  - The version these numbers come from is frozen at `experiments/p00b-road-front/versions/roadGrowth-p00b-01.js`.
  - Re-running `verify-p00b-road-front.mjs` now uses the fixed rule and overwrites this record.

## 1. Research Question

Can one city grow its road network segment by segment from its real growth fronts, on a continuous terrain field, with every decision evaluated before commit and chunks used only as storage?

## 2. System Architecture

| Part | File | Role |
|---|---|---|
| Continuous environment | `experiments/p00b-road-front/environment.js` | `sampleEnvironment(x, z, worldSeed)`: elevation, slope, water / land, terrain constraint, traversability |
| Growth model | `experiments/p00b-road-front/roadGrowth.js` | Parameters, origin, fronts, candidates, evaluation, selection, commit, feedback, storage index, statistics, signatures, replay |
| Viewer | `experiments/p00b-road-front/index.html`, `main.js` | Terrain, roads, candidates, timeline, phases, inspector, four views, statistics |
| Verifier | `scripts/verify-p00b-road-front.mjs` | 33 Node checks + 10 browser checks (real mouse input) and the evidence captures |
| Record | `experiments/p00b-road-front/evidence/road-front-growth.json` | — |

**Reused:**
- three.js `SimplexNoise`, the project's `SeededRandom` and `unit()` hash;
- three.js rendering, `OrbitControls` and `Line2`;
- the 1024 m storage-cell size.

**Not reused, and why:**
- **Legacy terrain** (`seed-terrain/TerrainGenerator.js`): it builds each chunk from its own landform template and seed, and the world-grid harmonizers repair seams afterwards. It is not one function of world coordinates. Its fBm / ridged / warp formulas are module-private, so they are re-written in `environment.js` rather than exported from a legacy module.
- **Legacy `NetworkGraph`:** it is built around a cell-network finalize step for one chunk. The prototype's graph is a minimal node / edge list.
- **The chunk generator:** never called.

## 3. Continuous Environment

- **Elevation** is one formula over world metres:
  - warped continental fBm (sea, coast);
  - ridged hills, scaled by land;
  - small detail;
  - a meandering river valley carved along the zero line of a low-frequency noise.
- **Water:** elevation below sea level, or inside the river channel.
- **Slope:** central difference over ± 4 m.
- **Traversable:** dry land with slope ≤ 30°. Steeper land is not traversable at all; the road grade limit is separate.

Measured (Node):
- 300 points give identical samples in two environments and in reversed query order.
- Across 1,274 points on 1024 m cell edges, the height difference over 0.02 m is at most 0.017 m: no seam.

**Difference from the legacy terrain:** this is a new, simpler field. It does not reproduce the legacy landforms or their look.

## 4. Initialisation (one city)

- **City id:** `p00b-city-1`.
- **Origin rule** (the same for every seed): the most level site on a 500 m lattice within 8 km of (0, 0). All 25 samples in a 300 m disc must be dry and traversable, with mean slope ≤ 5°. Ranking: level share, then mean slope, then distance, then coordinates.
- **No site:** the result is **Initialization Failed**. There is no fallback position.
- **Initial road:** 16 directions from the origin, evaluated with the same hard constraints; the lowest terrain cost is committed.
- **Root:** the origin node.

| Seed | Origin | Qualified sites |
|---|---|---|
| 6201 | (-5000, -4000) | 202 |
| 6202 | (4000, -6000) | 272 |
| 6203 | (3500, -2500) | 232 |

## 5. Six Public Parameters

| Parameter | Default | Where it acts |
|---|---|---|
| `worldSeed` | 6201 | Environment noise and the keyed score variation |
| `maxGrade` | 0.08 | Hard limit on rise / run between 8 m samples along every candidate |
| `directionalPersistence` | 0.7 | Score weight of `cos(angle to the front direction)`: straight on for tips, perpendicular for side branches |
| `terrainSensitivity` | 0.6 | Score weight of the terrain cost: mean grade / limit + elevation change / (limit × length) |
| `branchingTendency` | 0.4 | Score term: tips get `1 - b`, side branches and missing arms get `b`, a loop join adds `0.3 × b` |
| `segmentLengthM` | 120 | Candidate length, snap radius, clearance and side-branch spacing |

Every parameter was checked: changing it alone changes the growth history on seed 6202. No seed has its own parameters.

**Internal rules** (all in one place, `RULES`):
- sample spacing 8 m;
- direction offsets;
- join (snap) radius 0.45 × length;
- clearance 0.4 × length;
- junction angle ≥ 40° and at most 4 roads per node;
- side spacing 0.9 × length;
- straight road ≥ 150°;
- join bonus 0.3;
- variation ± 0.05;
- origin search settings.

## 6. Growth Loop

1. **Read.** Growth fronts are derived from the committed graph; each records `frontId`, `roadNodeId`, `parentRoadId`, `cityId`, position, direction, elevation, `localRoadHierarchy` (road order) and `generationStep`.
   - **tip:** a degree-1 node; continues the road;
   - **side:** a degree-2 node on a straight road, at least 0.9 × length from any junction; branches;
   - **arm:** a T junction; offers the missing fourth arm.
2. **Propose.** From every front, 5 / 6 / 3 directions (tip / side / arm).
   - Each candidate is a straight polyline of the segment length, with terrain samples every 8 m and its elevation profile.
   - A candidate whose end falls within 0.45 × length of an existing node becomes a **join** to that node, which closes a loop.
3. **Evaluate** before anything is committed. Refusal types:
   - `water` (any sample);
   - `grade` (max rise / run between samples above the limit);
   - `join` (too short);
   - `junction` (angle below 40°, or a node already with 4 roads);
   - `duplicate`;
   - `crossing` (crosses a road without a junction);
   - `clearance` (nearer than 0.4 × length to another road).

   Existing roads are fetched from the storage cells around the candidate.
4. **Select** the highest score over all feasible candidates of all fronts. Ties go by candidate id; the variation is keyed by seed, city, step and candidate id. Every candidate keeps its score terms or its refusal reason.
5. **Commit** one edge, plus one new node or a join to an existing node. The edge is indexed in every storage cell it passes.
6. **Feedback.** The next step derives its fronts from the updated graph:
   - new tips, sides and arms appear;
   - used fronts disappear;
   - the new road blocks crossings and constrains clearance;
   - joins close loops.

   No feasible candidate means **Stalled**, with the refusals by type.

## 7. Three-Seed Results

Same parameters for every seed, budget 30 decisions.

| | 6201 | 6202 | 6203 |
|---|---|---|---|
| Decisions / committed | 30 / 30 | 30 / 30 | 30 / 30 |
| Stalled fronts at the end | none (still growing) | none | none |
| Candidates evaluated | 2,308 | 2,526 | 1,413 |
| Rejected: grade / water / crossing / junction / clearance | 488 / 30 / 5 / 9 / 5 | 933 / 0 / 82 / 46 / 27 | 461 / 0 / 9 / 35 / 44 |
| Loops closed (joins) | 2 | 0 | 8 |
| Roads / nodes | 31 / 30 | 31 / 32 | 31 / 24 |
| Total road length | 3,704 m | 3,720 m | 3,917 m |
| Max grade (8 m rule) | 7.0 % | 8.0 % | 8.0 % |
| Max grade re-sampled every 2 m | 8.2 % (1 road above 8 %) | 8.1 % (1 road) | 8.5 % (2 roads) |
| Root-reachable road ratio | **1** | **1** | **1** |
| Roads in 2+ storage cells (one edge each) | 2 | 3 | 8 |
| Full chunk discards | **0** | **0** | **0** |
| Runtime (Node) | 216 ms | 191 ms | 132 ms |

- **No seed stalled** within 30 decisions.
- **Grade is the largest refusal type on every seed**, so terrain decides most refusals.
- 6202 grows on steeper ground: 933 grade refusals and many crossings.
- 6203 closes the most loops.

## 8. Determinism and Cross-Runtime

| Check | Result |
|---|---|
| Same runtime (Node), two runs per seed | Identical origin and identical graph, history and front signatures |
| Replay | The growth history alone rebuilds the graph (31 roads) |
| Cross-runtime (Chrome 157 against Node V8 13.6) | **Same** graph, history and front signatures for all three seeds |

The cross-runtime check first failed on 6203. A candidate's computed length landed a few ulps above 120 m in one engine, so `ceil(length / 8)` gave one more sample, and the grade was measured at 67.5 m instead of 64 m. The last bit of `Math.cos` / `Math.sin` can differ between JavaScript engines.

**Fix:** round the end point to 1 mm, and give the sample count a 1e-6 tolerance. This is not a seed rule.

**Hypothesis, Pending verification:** the same last-bit effect may explain the 4 legacy network-signature differences recorded in G02c-R.

## 9. Visual Evidence (real captures, `scripts/verify-p00b-road-front.mjs`)

### A. One growth event

Seed 6202, city `p00b-city-1`, growth step 3, source front `front:2:tip`. Same camera for all six phases, centred on the step's candidates.

| Phase | Shows | Capture |
|---|---|---|
| 1 | Existing road and growth fronts (magenta) | ![1](../../assets/screenshots/procedural-mini-world/p00b-01-event-1-existing-road.png) |
| 2 | 22 candidate directions from 4 fronts (grey) | ![2](../../assets/screenshots/procedural-mini-world/p00b-01-event-2-candidates.png) |
| 3 | Environment evaluation: 14 feasible (blue-grey), 8 rejected for grade (red dashed) | ![3](../../assets/screenshots/procedural-mini-world/p00b-01-event-3-evaluation.png) |
| 4 | Selection: `cand:3:front:2:tip:0`, 270°, 120 m, max grade 8.0 %, score 0.928 (orange) | ![4](../../assets/screenshots/procedural-mini-world/p00b-01-event-4-selection.png) |
| 5 | Commit: edge e3 and node 4 | ![5](../../assets/screenshots/procedural-mini-world/p00b-01-event-5-commit.png) |
| 6 | Updated fronts: +2 / -1, now 5 | ![6](../../assets/screenshots/procedural-mini-world/p00b-01-event-6-updated-fronts.png) |

The inspector shows the selected score as `0.928 = 0.7 × persistence 1 - 0.6 × terrain 0.65 + kind 0.6 + variation 0.018`.

### B. Three seeds

Same parameters, final step, road network view, top camera with the same frame size (largest network + 600 m); dashed lines are the 1024 m storage cells.

![6201](../../assets/screenshots/procedural-mini-world/p00b-01-seed6201-network.png)
![6202](../../assets/screenshots/procedural-mini-world/p00b-01-seed6202-network.png)
![6203](../../assets/screenshots/procedural-mini-world/p00b-01-seed6203-network.png)

### C. Failure case

Seed 6202, step 3. Real click on `cand:3:front:2:tip:2`, direction 290°: **grade 8.5 % > limit 8 % at 96 m**, elevation change 3.1 m.

![Failure](../../assets/screenshots/procedural-mini-world/p00b-01-failure-grade-debug.png)

### D. Growth statistics

Seed 6203 panel. Bars: candidates per step (feasible / rejected); line: cumulative road length. All values come from the run.

![Statistics](../../assets/screenshots/procedural-mini-world/p00b-01-statistics.png)

### Browser interaction checks (all pass, real mouse)

- six phase buttons;
- a click on a rejected candidate in the canvas;
- a table row;
- four view buttons;
- previous / next;
- Replay and Play / Pause;
- the slider end;
- a parameter edit plus Run (segment length 90 m gives the same history signature as Node);
- 0 browser errors.

## 10. Comparison with the Legacy Chunk-First Baseline (P00a)

| Aspect | G02c (legacy) | P00b-01 |
|---|---|---|
| Decision unit | A 1024 m cell (whole chunk) | One road segment |
| Terrain evaluation | Cell summary before; cuts, ramps, refusals after | Along every candidate, before commit |
| Parent network dependency | Grid anchor or gates; joins matched at chunk edges afterwards | The new road starts at a committed node; joins are graph edges |
| RoadGraph continuity | Assembled from chunk graphs + join records; pieces possible (G02c-R1) | One graph; root-reachable ratio 1 by construction and by test |
| Geometry rejection timing | After the whole chunk is generated | Before commit, per candidate |
| Full chunk discards (12 steps) | 3 / 1 / 6 (P00a) | 0 |
| Seed-specific overrides | None (per-DNA generator values) | None |
| Growth feedback | Ports, bid divisor, compactness | Fronts, clearance, crossings, junction angles and joins from the accumulated graph |
| Visual traceability | Replay with recorded and reconstructed stages | Every candidate, score term and refusal of every step |

The prototype makes roads only, so it is not compared with the legacy system on buildings, chunks or performance.

## 11. Known Limitations

- **Straight segments only.** A road turns only between segments; there are no curves and no earthwork. A road follows the ground, so its grade is the ground grade along the line.
- **Grade is checked every 8 m.** Re-sampled every 2 m, 1–2 roads per seed reach 8.1–8.5 % (limit 8 %). A finer sample or a tolerance is needed for a strict limit.
- **Greedy selection:** one segment per step, the highest score over all fronts. There is no look-ahead.
- **Loop closing** happens only when a candidate end falls near an existing node.
- **Short crossings are refused** rather than turned into junctions on the crossed road.
- **No road hierarchy beyond order:** order is recorded but not used in the score.
- **One city, no blocks, no water crossings.** Rivers stop roads.
- **New terrain field:** not the legacy landforms. The origins lie 4–6 km from (0, 0), because the rule prefers level ground over distance.
- **Morphology:** short networks of about 3.7–3.9 km after 30 decisions. They are trees with a few loops; there are no district-scale patterns yet.

## 12. Next Experiment Proposal (P00b-02; not started)

- **Option A:** measure what each parameter does to form:
  - sweep `directionalPersistence` and `branchingTendency` on one seed;
  - report intersection density, loop count, orientation spread and mean block size (from cycles).
- **Option B:** add an accessibility term (network distance from the root) to the score as the first city-level feedback field (P00a change 3).

Recommendation: do A first, so that later behaviour (and any City DNA comparison) rests on measured parameter effects. Not started.
