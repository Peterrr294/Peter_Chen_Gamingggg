# P00b-02b Road Intersection and Emergent Loop Closure

- **Series:** P-Series. Task P00b-02b, 2026-11-04.
- **Branch:** `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified (Node 17 of 17; browser 8 of 8). **Pending human review.**
- **Re-verified 2026-11-06** (after P01-01a stored road widths): Node 17 of 17, browser 8 of 8, same signatures. One browser click check had failed on timing (click before the camera settled after focus); the verifier now waits 400 ms before projecting. Test-only change, no model or viewer change.
- **Not committed:** P00b-01, P00b-02a, P01-00 and this task are uncommitted, awaiting review.
- **Opt-in:** junction construction is the option `junctions` (viewer `?junctions=1`). With it off, the model is exactly P00b-02a: all 27 sweep signatures were re-checked as unchanged after every change in this task.

## 1. Research Question

Can road-first growth build valid junctions with roads it meets, so that loops emerge from local decisions, without predefined blocks, without moving committed roads, and without a reward that makes roads grow just to close loops?

## 0. Preflight Gate (checked in code, not assumed)

| Item | State |
|---|---|
| P00b-01 growth runs | Yes |
| All committed roads reach the root | Yes |
| 8 % grade defect | Fixed (P00b-01R): 0 violations at 0.5 m in 27 runs |
| Deterministic | Yes |
| P00b-02a | Ran; reproduces all 27 recorded signatures |
| P01-00 contract | Exists; 9 of 9 Node checks pass |

## 2. Previous Crossing Logic (the Before baseline)

- `roadGrowth.evaluate` refuses any proper XY crossing with a road not touching the candidate's start (`crossing: crosses road eN without a junction`).
- An end that lands on a road interior is not recognised; it falls under the clearance rule (`clearance:`), the same reason as a road that merely runs too close.
- Loops existed only through **node joins**: a candidate end within 0.45 × segment length of an existing node.
- Edge splits did not exist. Node and edge ids are array indices (append-only, deterministic). Road profiles are stored in `edge.points`.

## 3. New Intersection Evaluation (`experiments/p00b-road-front/intersections.js`)

`findIntersections` classifies what a straight candidate meets; each case has its own reason.

| Case | Detection | Outcome |
|---|---|---|
| A endpoint → node | Existing node join | Join (unchanged) |
| B endpoint → road interior | End within 0.3 × segment length of a road interior | T junction at the projection |
| C interior crossing | Proper XY crossing | Two variants: **T** (stop at the crossing) and **X** (go through, only if exactly one road is crossed) |
| D overlap / duplicate | Within 5° and 1 m of a road | `overlap:` refused |
| E grade-separated | Height difference at the crossing > 0.05 m | `grade-separated: … requires infrastructure`; no junction, no edge, no bridge |
| F invalid | New piece < 0.25 × length; angle < 40°; split arm < 0.25 × length; junction within 0.25 × length of an existing junction; several roads crossed | `invalid: …` refused |

## 4. Junction Geometry and Vertical Continuity

- **Junction height:** the junction J takes the **existing road's height** from its stored profile; that road is never re-sampled.
- **3D check:** the candidate's ground at J must agree with that height within 0.05 m, before any other check. The order matters: the profile end is set to the road height, so a viaduct would otherwise appear as a grade failure.
- **Grade:** the candidate profile, ending at J at the road height, goes through the same grade evaluator, with the 8 % hard limit.
- **Real junctions:** the observed height difference at J was 0.000–0.002 m (roads follow the ground; the chords stay within 3 mm of it).

## 5. Edge Split Algorithm (`planSplit` and the transaction in `roadGrowth.commitJunction`)

1. **Split:** existing edge A → B becomes **A → J** (same id, first part of its stored points) and **J → B** (next free id, the remaining points). A J → B edge records `splitFrom` and `lineage { splitOf, originalStep, splitAtStep }`.
2. **Attributes:** order, kind, front and candidate ids are inherited.
3. **New road:** one edge (T) or two edges through J (X).
4. **Validation after apply:**
   - the stored points of the old road are all kept, unchanged;
   - its length is conserved;
   - no zero-length or duplicate edge, no self loop, degree ≤ 4;
   - every node is reachable from the root.
5. **On any failure, restore the snapshot:** nodes, edges, node edge lists and the storage index. The next-best candidate is then tried.
6. **History:** the event records `split { edgeId, newEdgeId, junctionNodeId, atM, junctionHeightM, lengthBefore, lengthsAfter, existingPointsKept }`. Edges keep `versions`, so `replayGraph` shows each road as it was at any step.

## 6. Candidate Selection Changes

- No new weight. Junction candidates are scored with the existing terms (persistence, terrain cost, kind, variation). They receive the existing join bonus (0.3 × branching tendency) times `junctionBonusShare` (1).
- **Ablation** (`junctionBonusShare = 0`): valid junctions per seed fall from 1 / 2 / 1 to 0 / 1 / 1. The bonus matters a little; most junctions are chosen without it.
- No city-, seed- or position-specific rule.

## 7. Controlled Fixtures (TEST ONLY, `junctionFixtures.js`; seed 6202 terrain; the real code path through `attemptRoad`)

| Test | Result |
|---|---|
| A T junction | Road e0 split at 120 m into 120 + 120 m. J has degree 3 and the road's height (Δ 0 m). Stored points and length unchanged |
| B cross junction | J degree 4, 6 edges, no duplicate, max grade 6.7 % |
| C loop closure (endpoint → road interior) | Cycle rank 0 → 1. Cycle nodes 3-2-0-4, edges e2 e1 e0 e4 |
| D road lifted 10 m | `grade-separated: … 10 m … requires infrastructure`; no edge added |
| E1 short piece | `invalid: new road piece 15 m < 30 m` |
| E2 duplicate | `overlap: lies on road e0 for 60 m` |
| E3 near tangent | `invalid: near-tangent, 20° < 40°` |
| E4 near junction | `invalid: near existing junction n4 (25 m < 30 m)` |
| E5 degenerate split | `invalid: degenerate split, arm 10 m < 30 m` |
| Rollback | An injected failure after apply leaves the graph, the road and the storage exactly as before, with no history entry |

During development the transaction safety caught a real bug: a sample lookup by a rounded length. The commit threw, the snapshot was restored, and the bug was then fixed.

## 8. Actual Three-Seed Results

Default parameters (P 0.7, B 0.4, grade 8 %, sensitivity 0.6, segment 120 m), **40 decisions**; same seeds and rules.

| | 6201 before → after | 6202 before → after | 6203 before → after |
|---|---|---|---|
| Decisions / committed | 40 / 40 → 40 / 40 | 40 / 40 → 40 / 40 | 40 / 40 → 40 / 40 |
| Road length (m) | 4,876 → 5,030 | 4,901 → 4,967 | 5,092 → 4,974 |
| Crossing refusals | 5 → **0** | 32 → **0** | 22 → **0** |
| Junction candidates evaluated | 0 → 3 | 0 → 203 | 0 → 49 |
| Valid junctions (edge splits) | 0 → **1** (X) | 0 → **2** (T, X) | 0 → **1** (T) |
| Junction candidates refused | — | grade 47, clearance 62, invalid 82 | clearance 17, invalid 26, grade 3 |
| Cycle rank (= bounded faces) | 6 → **7** | 5 → **6** | 6 → **6** |
| Junctions per km | 2.67 → 3.18 | 3.06 → 3.02 | 2.75 → 3.22 |
| Dead ends | 5 → 7 | 8 → 10 | 11 → 11 |
| Root-reachable ratio | 1 → 1 | 1 → 1 | 1 → 1 |
| Max grade (stored road; 0.5 m audit, 0 violations) | 7.3 → 7.6 % | 6.9 → 7.9 % | 7.5 → 7.5 % |
| Stalls | none | none | none |

- **Same-step evidence:** each first junction happens at the step where the baseline refused a crossing of the same road:
  - 6201 step 17 on e16 (X, 90°);
  - 6202 step 10 on e9 (T, 70°);
  - 6203 step 15 on e14 (T, 85°).
- **Comparability:** decisions are keyed by step and candidate id, not by call order. After the first different decision the two runs grow different networks, so later figures are not paired. On 6203 the run with a junction ends with the same cycle rank.
- **27-run matrix** (P00b-02a levels, junctions on):
  - cycle rank 153 → 185 in total; up in 12 runs, equal in 13, down in 2;
  - 35 splits;
  - every run has root-reachable 1, 0 graph problems, 0 crossings without a junction and 0 grade violations.

  By branching level:

  | Branching | Cycle rank | Splits | Junctions per km | Dead ends |
  |---|---|---|---|---|
  | B 0.1 | 8 → 9 | 1 | 0.81 → 0.83 | 43 → 42 |
  | B 0.5 | 65 → 92 | 21 | 2.84 → 3.46 | 76 → 72 |
  | B 0.9 | 80 → 84 | 13 | 2.95 → 3.22 | 77 → 94 |

## 9. Real Emergent Loop

**Seed 6202, step 10.** Candidate `cand:10:front:0:side:0:T` (from node 0, 0°, 84 m, max grade 6.4 %, score 1.021) stops on road e9.
- **Split:** e9 (120 m) → e9 (84 m) + e10 (36 m) at junction node 11.
- **Cycle closed:** nodes **0-1-4-11**, edges **e0 e3 e9 e11**, 408 m.
- **Pathfinding:** the page's Dijkstra gives the root → junction 11 path as e11 (84 m), equal to Node.

Nothing was placed by hand.

## 10. Growth Efficiency

- Every crossing that the baseline refused is now evaluated as a junction candidate: 0 crossing refusals remain.
- Most junction candidates are still refused (6202: 191 of 203; 12 feasible, 2 committed), by:
  - **clearance:** the new road runs too close to another road before reaching the junction;
  - **invalid:** near a junction, degenerate split, or crossing several roads;
  - **grade.**
- Default parameters give 1–2 junctions per 40 decisions. Medium branching gives the most (21 of 35 splits in the matrix).

## 11. Visual Evidence (real captures; `scripts/verify-p00b-junctions-browser.mjs`)

**Real event (seed 6202, step 10, city `p00b-city-1`, T junction on road e9 at node 11), same camera for all states:**
1. Before, crossing refused (P00b-02a model, same seed, step and camera): ![Before](../../assets/screenshots/procedural-mini-world/p00b-02b-1-before-crossing-rejected.png)
2. The eight states:
   ![01](../../assets/screenshots/procedural-mini-world/p00b-02b-event-1-existing-network.png)
   ![02](../../assets/screenshots/procedural-mini-world/p00b-02b-event-2-growth-front.png)
   ![03](../../assets/screenshots/procedural-mini-world/p00b-02b-event-3-candidate-intersection.png)
   ![04 3D junction check](../../assets/screenshots/procedural-mini-world/p00b-02b-event-4-junction-feasibility.png)
   ![05 Edge split](../../assets/screenshots/procedural-mini-world/p00b-02b-event-5-edge-split.png)
   ![06 Commit](../../assets/screenshots/procedural-mini-world/p00b-02b-event-6-new-road-commit.png)
   ![07 Cycle](../../assets/screenshots/procedural-mini-world/p00b-02b-event-7-cycle-analysis.png)
   ![08 Fronts](../../assets/screenshots/procedural-mini-world/p00b-02b-event-8-updated-fronts.png)
   - Valid T junction: states 5–6.
   - 3D elevation check: state 4 (inspector: existing road 16.767 m, candidate ground 16.767 m, Δh 0 m, 70°).
   - Edge split before / after: states 1 and 5.

**Real cross junction (seed 6201, step 17, topology view; black = junction, magenta = dead end):** ![X](../../assets/screenshots/procedural-mini-world/p00b-02b-2-cross-junction-real.png)

**Pathfinding on the real graph (seed 6202):** ![Path](../../assets/screenshots/procedural-mini-world/p00b-02b-6-pathfinding.png)

**Three seeds, before and after.** Same frame size; the cycle-highlight view draws every bounded face of the graph. Junction nodes carry no marker in this view; see the topology view.

| Seed | Before | After |
|---|---|---|
| 6201 | ![6201 before](../../assets/screenshots/procedural-mini-world/p00b-02b-seed6201-before.png) | ![6201 after](../../assets/screenshots/procedural-mini-world/p00b-02b-seed6201-after.png) |
| 6202 | ![6202 before](../../assets/screenshots/procedural-mini-world/p00b-02b-seed6202-before.png) | ![6202 after](../../assets/screenshots/procedural-mini-world/p00b-02b-seed6202-after.png) |
| 6203 | ![6203 before](../../assets/screenshots/procedural-mini-world/p00b-02b-seed6203-before.png) | ![6203 after](../../assets/screenshots/procedural-mini-world/p00b-02b-seed6203-after.png) |

**Browser checks (all pass, real mouse):**
- Chrome = Node for both modes on all seeds;
- the default viewer keeps 6 phases, junction mode has 8;
- click on the refused crossing candidate;
- the junction candidate's record;
- the cycle ids;
- the path;
- 0 errors.

## 12. Known Limitations

- **One junction per candidate.** A candidate crossing several roads is refused.
- **No grade-separated crossing** (bridges are out of scope). Rivers still stop roads.
- **Straight segments; greedy selection.**
- **Junctions stay rare** (1–2 per 40 decisions at default values). Outward growth meets few roads, and clearance and junction spacing refuse most approaches.
- **No save / load in the prototype.** Persistence is verified as a deterministic re-run plus a history replay (edge versions); Chrome equals Node.
- **Road width is still not stored.**

## 13. Determinism and Cross-Runtime

- **Same runtime (Node):** identical signatures on re-run.
- **Cross-runtime:** Chrome 157 equals Node (V8 13.6) for the baseline and junction modes on 6201 / 6202 / 6203.

## 14. Road-to-Block Readiness (P01-00 contract, read-only)

| | 6201 | 6202 | 6203 |
|---|---|---|---|
| Graph cycles = planar faces | 7 = 7 | 6 = 6 | 6 = 6 |
| Block candidates (diagnostic, not committed) | 7 | 6 (+1 raster sliver refused) | 6 |

**Data the contract needs:**

| Field | Available? |
|---|---|
| Stable road ids | yes |
| Junction nodes | 16 / 15 / 16 |
| 3D geometry | yes |
| Source growth events | yes |
| City id | yes |
| **Road width** | **not stored** (P01 assumes 12 / 8 m by order) |

No block, parcel or building was committed.

## 15. P01 Road-Derived Block Prerequisites

1. Human review of P00b-01 / 02a / 02b and P01-00, and a commit.
2. Road width in the road record.
3. The P01-00 Block → Parcel adapter.
4. A decision on whether junction frequency is enough. Today's cycles are modest, so a later experiment may vary the clearance and spacing rules (documented internal rules), not add a loop reward.

## Files

**New:**
- `experiments/p00b-road-front/intersections.js`
- `junctionFixtures.js` (TEST ONLY)
- `scripts/verify-p00b-junctions.mjs`
- `scripts/verify-p00b-junctions-browser.mjs`
- evidence `junctions.json`, `junctions-browser.json`
- screenshots `p00b-02b-*`

**Changed (all gated by `junctions`):**
- `roadGrowth.js`: options, variants, junction checks, transaction, versions, replay, `attemptRoad` test path;
- `main.js`: junction mode, topology and cycle views, path hook.

**Not changed:** legacy G02c / G03c, P01-00 code.
