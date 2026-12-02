# P00b-02a Parameter Sensitivity and Morphological Emergence

- **Series:** P-Series. Task P00b-02a (with P00b-01R), 2026-11-04.
- **Branch:** `experiment/procedural-growing-world`.
- **Question:** How do behavioural parameters influence the emergent morphology of a road network?
- **Status:** Implemented and Verified in Node and in Chrome. **Pending human review.** P00b-01 is **also still pending** human review.
- **Not committed:** per the P00b brief, unreviewed results are not committed.
- **Legacy:** the Legacy Chunk-First Baseline (G02c / G03c) is unchanged.

## 1. Grade Constraint Fix (P00b-01R)

**What was wrong** (code reading of P00b-01):

| Question | Answer |
|---|---|
| Terrain slope or road profile? | The road profile: road height = ground height at each sample |
| Does road Z follow terrain Z? | Only at the samples; a straight chord in between |
| Same profile for scoring and commit? | Yes, the stored road was the evaluated samples |
| Where was the maximum grade computed? | Only between samples **8 m** apart; the ground between them could be steeper |
| Any interpolation after commit? | None |

**Fix:** one `RoadGradeEvaluator` (`experiments/p00b-road-front/gradeEvaluator.js`) for evaluation, commit and verification.
- Base samples every ≤ 2 m.
- An interval is split, down to 0.25 m, when the grade of either half differs from the whole by more than 0.2 %, or when any of the three grades reaches 90 % of the limit.
- The stored road is the **unrounded** profile that was judged. Rounding heights to 1 mm had moved the grade by up to 0.4 % on 0.25 m intervals; it is now used for display and signatures only.
- The limit stays at 8 %. No road was removed after commit; candidates are refused at evaluation.

**Independent verification** of every committed road in all 27 runs:

| Measure | Result |
|---|---|
| Verification sampling interval | 0.5 m (and 1 m) |
| Maximum grade of the stored road | **≤ 8.000 %** |
| Maximum ground grade under the centreline (0.5 m and 1 m) | **≤ 8.000 %** |
| Road-to-ground contact (cut or fill implied by the chords) | ≤ 3 mm |
| Committed road grade violations | **0** |
| Candidates refused for grade | 26,991 |
| Water samples on committed roads | 0 |

**Precision note:** the terrain is a noise function with no analytic derivative or error bound in this model. This is a discrete check at 0.5 m, not an engineering guarantee for every point of the ground.

**Gate:** passed. Grade, root reachability (1 in all runs), 0 full chunk discards and determinism (each run repeated) all hold, so the parameter analysis below is valid.

**P00b-01 record:** the P00b-01 numbers were produced with the 8 m rule. That version is frozen at `experiments/p00b-road-front/versions/roadGrowth-p00b-01.js`, so its record stays reproducible.

## 2. Parameter Ranges and Levels

Ranges are read from `PARAMS` in `roadGrowth.js`. Levels are 10 %, 50 % and 90 % of each range.

| Parameter | Range | Low | Medium | High |
|---|---|---|---|---|
| Directional persistence (P) | 0–1 | 0.1 | 0.5 | 0.9 |
| Branching tendency (B) | 0–1 | 0.1 | 0.5 | 0.9 |

## 3. Experimental Setup

- **Fixed for every run:**
  - max grade 8 %;
  - terrain sensitivity 0.6;
  - segment length 120 m;
  - origin rule (one origin per seed: 6201 (-5000, -4000), 6202 (4000, -6000), 6203 (3500, -2500));
  - the same initial-road rule;
  - code version (this document).
- **Budget:** 40 growth decisions per run, regardless of how many roads are committed.
- **Sample:** 3 × 3 levels × 3 seeds = **27 runs, all executed**. 19 s in Node for 27 runs plus 27 repeats.
- **Scripts:**
  - `scripts/run-p00b-parameter-sweep.mjs`: grade gate, sweep, analysis; writes `experiments/p00b-road-front/evidence/parameter-sweep.json`.
  - `scripts/verify-p00b-parameter-sweep-browser.mjs`: boards, charts, the representative decision; writes `parameter-sweep-browser.json`.
- **Matrix page:** `experiments/p00b-road-front/matrix.html`. It computes all 27 runs in the browser.

## 4. Metrics

Module: `experiments/p00b-road-front/metrics.js`. Everything is computed from the real graph and history.

| Group | Metrics |
|---|---|
| Directional | Length-weighted axial orientation histogram (15° bins); angular entropy (0–1); axial coherence (one axis); orthogonal coherence (one pair of axes); deflection at degree-2 nodes; parent-to-child direction change per decision; cause of tip turns (forced by a refused straight candidate / chosen by the terrain score / other) |
| Junctions | Degree distribution; junctions (degree ≥ 3); dead ends; both per km |
| Cycles | Cycle rank E - V + C; duplicates; self-loops |
| Growth | Decisions, committed, acceptance rate, stall, active fronts, mean candidate cost, refusals by type, length, extent |
| Environment | Max grade, grade histogram, water and grade refusals, terrain cost of committed roads |
| Connectivity | Crossings, components, root reachability |

Integrity in all 27 runs: 0 crossings, 0 duplicates, 0 self-loops, 1 component.

## 5. Results

### Experiment A: directional persistence (B = 0.5)

| Metric (per seed 6201 / 6202 / 6203) | P 0.1 | P 0.5 | P 0.9 | Trend |
|---|---|---|---|---|
| Mean direction change at road tips (°) | 27.8 / 23.3 / 25.6 | 13.8 / 15.2 / 16.0 | 10.0 / 10.9 / 5.9 | **decreasing, 3 of 3** |
| Orthogonal coherence | 0.055 / 0.178 / 0.130 | 0.071 / 0.066 / 0.182 | 0.246 / 0.278 / 0.378 | highest at P 0.9 on 3 of 3; monotonic on 2 |
| Angular entropy | 0.894 / 0.942 / 0.955 | 0.818 / 0.888 / 0.922 | 0.898 / 0.777 / 0.800 | decreasing on 2 of 3 |
| Axial (single-axis) coherence | 0.175 / 0.143 / 0.231 | 0.035 / 0.172 / 0.244 | 0.151 / 0.242 / 0.064 | mixed |

Over all nine runs per level:

| | P low | P medium | P high |
|---|---|---|---|
| Tip turns chosen by the terrain score | 133 | 95 | 75 |
| Tip turns forced by a refused straight candidate | 51 | 41 | 37 |
| Mean deflection at degree-2 nodes | 40.5° | 55.7° | 58.0° |

- **The 58° figure is not "more winding roads".** Degree-2 nodes include the corners where loop joins meet, so this metric mixes through-roads and loop corners.
- **Stalls:** no run stalled through persistence (acceptance 1.0 in all Experiment A runs).

### Experiment B: branching tendency (P = 0.5)

| Metric (per seed 6201 / 6202 / 6203) | B 0.1 | B 0.5 | B 0.9 | Trend |
|---|---|---|---|---|
| Junctions per km | 1.01 / 0.41 / 0.41 | 3.08 / 3.02 / 3.43 | 2.85 / 2.90 / 3.19 | jump low → medium, plateau after |
| Cycle rank | 1 / 0 / 0 | 9 / 8 / 10 | 13 / 6 / 12 | rises from low (2 of 3 monotonic) |
| Active fronts at the end | 27 / 30 / 36 | 15 / 21 / 14 | 1 / 20 / 9 | **decreasing, 3 of 3** |
| Extent (mean bounding-box side, m) | 1,649 / 2,022 / 1,616 | 818 / 1,327 / 956 | 740 / 1,018 / 778 | **decreasing, 3 of 3** |
| Dead ends | 6 / 4 / 5 | 10 / 7 / 8 | 0 / 10 / 7 | mixed |

Over all nine runs per level:

| | B low | B medium | B high |
|---|---|---|---|
| Degree ≥ 4 nodes | 5 | 62 | 90 |
| Side branches | 2.8 | 8.0 | 6.8 |
| Fourth arms | 0.6 | 4.9 | 8.7 |
| Loop joins | 0.9 | 7.2 | 8.9 |

- **Cycle rank equals the number of loop joins in every run:** joins are the only source of cycles.
- **Stall:** run 6201 at P 0.5, B 0.9 stalled at decision 39, with 1 front left after joins had consumed the others.

### Experiment C: interaction (all nine combinations)

- **Cycle rank:**
  - 0–1 in 8 of 9 low-branching runs (the exception is 6201 at P 0.1, rank 5);
  - 5–13 at B 0.5 and 0.9.
  - Persistence changes cycle rank much less than branching does.
- **The hypothesis "high persistence + high branching gives a clearer direction hierarchy" is not supported:**
  - Orthogonal coherence at P 0.9 / B 0.9 is 0.372 / 0.070 / 0.163, against P 0.9 / B 0.5 at 0.246 / 0.278 / 0.378.
  - High branching compacts the network into loops, and that lowers the axis order on 2 of 3 seeds.
  - The data show no consistent interaction beyond each parameter's own effect, at this sample size.

### Growth performance and environment

- Acceptance rate 1.0 in 26 of 27 runs; the stall is described above.
- Refusals over all runs:
  - grade 26,991;
  - water 1,526;
  - junction 1,309;
  - clearance 761;
  - crossing 215.
- Grade dominates at every combination (chart 5).

**Three seeds are an exploratory sample.** These are observations of this model, not general laws of urban form.

## 6. Visualisation Matrices

Same world frame in all nine cells of a board; top orthographic view; city root marked; no chunk grid. Each cell is labelled with parameters, roads and decisions, length, junctions per km, cycle rank, root reachability and orthogonal coherence.

- Board A, seed 6201: ![Board A](../../assets/screenshots/procedural-mini-world/p00b-02a-board-a-seed6201.png)
- Board B, seed 6202: ![Board B](../../assets/screenshots/procedural-mini-world/p00b-02a-board-b-seed6202.png)
- Board C, seed 6203: ![Board C](../../assets/screenshots/procedural-mini-world/p00b-02a-board-c-seed6203.png)

## 7. Statistical Charts

Five charts from the 27 runs, plus a table of every run. Seeds use three validated categorical colours with different marker shapes and direct labels.

1. Persistence vs tip direction change.
2. Persistence vs orthogonal coherence.
3. Branching vs junction density.
4. Combination vs cycle rank.
5. Combination vs growth success (accepted length; the caption names the stalled run), and refusals by reason and combination.

![Charts](../../assets/screenshots/procedural-mini-world/p00b-02a-metric-charts.png)

## 8. Representative Growth Replay

- **Run:** seed 6202, P 0.9, B 0.5. This is Board B, top row, middle column.
- **Step:** 28, front `front:23:tip`.
- **Chosen by rule:** the first committed tip decision whose straight continuation was refused for grade. The same run in Chrome has the same history signature as in Node (`B2AD1739`).

Six phases, same camera:

| Phase | Shows | Capture |
|---|---|---|
| 1 | Existing roads and growth fronts | ![1](../../assets/screenshots/procedural-mini-world/p00b-02a-decision-1-existing-road-and-fronts.png) |
| 2 | 78 candidates from 17 fronts | ![2](../../assets/screenshots/procedural-mini-world/p00b-02a-decision-2-candidates.png) |
| 3 | Terrain evaluation: 14 feasible; 64 refused (grade 53, junction 6, clearance 5) | ![3](../../assets/screenshots/procedural-mini-world/p00b-02a-decision-3-terrain-evaluation.png) |
| 4 | Selection with scores | ![4](../../assets/screenshots/procedural-mini-world/p00b-02a-decision-4-selection-and-scores.png) |
| 5 | Commit of e28 | ![5](../../assets/screenshots/procedural-mini-world/p00b-02a-decision-5-commit.png) |
| 6 | Updated fronts | ![6](../../assets/screenshots/procedural-mini-world/p00b-02a-decision-6-updated-fronts.png) |

**Why this road turned 20°:**
- The straight continuation `cand:28:front:23:tip:0` was refused: **grade 8.29 % > 8 % at 82.5 m** (real click).
- The selected `tip:2` (40°, max grade 5.4 %) scored `1.192 = 0.9 × 0.94 - 0.6 × 0.327 + 0.5 + 0.042`.

![Straight rejected](../../assets/screenshots/procedural-mini-world/p00b-02a-decision-straight-rejected.png)

## 9. Failed and Stalled Cases

- **One stall:** 6201, P 0.5, B 0.9, at decision 39. High branching closed loops until only 1 front remained, and its candidates were all refused.
- **Refusals** are by design; no candidate was forced through.

## 10. Architectural Interpretation

### Q1. Can directional persistence produce recognisable street orientation systems without a predefined grid?

- **Observed:**
  - Higher persistence makes roads continue straighter: tip direction change falls from about 25° to 11°.
  - Higher persistence raises the share of road length on one orthogonal pair of axes: orthogonal coherence 0.10 → 0.24 on average.
  - The coherence values stay low (at most 0.38). The boards show straighter spines with right-angle side roads, not a recognisable street system.
- **Hypothesis:** with longer runs and side branches that inherit a road's axis, persistence might build local orientation fields. Not tested.

### Q2. Can branching behaviour control the density and hierarchy of intersections?

- **Observed:**
  - Branching controls **density and compactness**:
    - junctions per km rise from about 0.8 to about 2.9;
    - degree-4 nodes rise from 5 to 90;
    - the extent shrinks by half;
    - the fronts are used up.
  - It also controls **loops**, because the loop-join bonus is scaled by it.
  - It does **not** control hierarchy. Road order is recorded but takes no part in any decision, and no main-road or local-road distinction appears.
- **Hypothesis:** separating "branch" from "close a loop" into different behaviours would make density and loopiness separately controllable. Not tested.

### Q3. What remains impossible under the current model?

- **Curved streets:** every road is a straight 120 m segment.
- **Through-crossings:** a crossing is refused, not turned into a junction, so grids cannot interlock.
- **Planned routes:** selection is greedy, so there are no long routes towards a goal and no ring roads beyond what local joins happen to close.
- **Crossing rivers:** there are no bridges.
- **Blocks:** no block-sized cycle is aimed for. Cycles appear only when an end lands near a node.
- **Hierarchy:** no main roads.

Low-branching networks are **almost all trees** (cycle rank 0–1 in 8 of 9 runs). Medium and high branching networks have cycles, all from local joins. **Current topological expressiveness is limited.** None of these networks is a Chicago or a Fez; no city name is claimed.

## 11. Known Model Limitations (kept in this round)

- Straight segments only.
- Greedy selection.
- Crossings refused.
- Rivers block roads.
- Loops only by near-node joins.
- Road order unused.
- Three seeds.
- One terrain model.

## 12. Recommended Next Algorithmic Capability (P00b-02b; not started)

**Junction insertion on crossing:** split the crossed road at the intersection point when the angle is at least 40°, instead of refusing the candidate.

**Why this one:**
- It is the main operator missing for grid-like or interlocking networks.
- It would let the persistence effect become street systems.
- Its effect can be measured with the same matrix and metrics, against this baseline.

Also recommended as a measurement fix: split the branching tendency into a branching weight and a separate loop-join weight, or report them apart. Not started.

## 13. Determinism and Cross-Runtime

| Check | Result |
|---|---|
| Same runtime (Node): each of the 27 runs repeated | Identical signatures in all 27 |
| Cross-runtime (Chrome 157 matrix page against Node V8 13.6 record) | **27 of 27 equal** |
| Viewer (Chrome) for the representative run | Equal to Node |

## 14. Files

**New:**
- `experiments/p00b-road-front/gradeEvaluator.js`
- `metrics.js`
- `matrix.html`, `matrix.js`
- `versions/roadGrowth-p00b-01.js` (frozen copy)
- `scripts/run-p00b-parameter-sweep.mjs`
- `scripts/verify-p00b-parameter-sweep-browser.mjs`
- evidence `parameter-sweep.json`, `parameter-sweep-browser.json`
- screenshots `p00b-02a-*`

**Changed:**
- `roadGrowth.js` (uses the grade evaluator);
- `environment.js` (added a single-evaluation `point()`);
- `main.js` (the run button shows the real budget).

**Legacy files changed:** none.
