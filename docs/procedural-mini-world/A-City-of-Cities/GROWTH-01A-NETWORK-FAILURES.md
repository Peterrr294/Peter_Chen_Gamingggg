# GROWTH-01A Network Failures

- **Date:** 2026-11-17.
- **Question:** why do directional growth candidates get refused by network integrity, and is each refusal a real disconnection or a validation error?
- **Companions:** [GROWTH-01A-GEOMETRY-AUDIT.md](./GROWTH-01A-GEOMETRY-AUDIT.md), [GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md](./GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md).
- **Evidence:**
  - diagnosis output `experiments/directional-growth/evidence/growth-01a-diagnosis.json`, from `node scripts/diagnose-growth-01a.mjs`;
  - checks in `experiments/directional-growth/evidence/growth-01a-verification.json`, from `scripts/verify-growth-01a.mjs`.

## 1. Reproduced Conditions

**Screenshot match.** The brief refers to two screenshots, but no image was attached to the request, so the exact camera, seed and drag are unknown. The documented equivalent is the GROWTH-01 test world.

**World:**
- seed 6202, origin region `c_-4_0` (Manhattan DNA), the EXPLORE-01 world options;
- one fresh session per drag;
- the refusal message in screenshot 2 ("orphan road components … not reachable from the city root") is the integrity gate's text, which these drags reproduce exactly.

| Drag | From → to (world m) | Outcome |
| --- | --- | --- |
| east | (-4096, 0) → (-2048, 0) | `c_-3_0` grown; `c_-2_0` **refused**: 3 orphan components, 841 m |
| north | (-4096, 0) → (-4096, -2048) | `c_-4_-1` grown; `c_-4_-2` **refused**: 1 orphan component, 3,692 m |
| west | (-4096, 0) → (-5800, 0) | `c_-5_0` refused before the gate: no parent road joined a child road (water) |
| south | (-4096, 0) → (-4096, 2048) | `c_-4_1`, `c_-4_2` grown |
| diagonal | (-4096, 0) → (-2650, 1450) | 3 regions grown, branch |

**Method.**
- The diagnostic wraps the adapter's `validate` on its own session instance only.
- This lets it read a refused candidate's generated network before the adapter removes it. No module file is changed.
- Every number below is measured on that generated network.

## 2. Refused Candidate `c_-2_0` (East)

**Region:** parent `c_-3_0`. It has 5 road components: 1 root-connected and 4 not (1,599 m).

**Cross-region ports:** all 13 road ports of the shared edge are joined, all on root-reached roads of `c_-3_0`, at 0 m position offset.

| Component | Class (gate) | Length | Edges | Extent (x; z, m) | Endpoints | Nearest root road | Passable land path to a root road | Generator's own link decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `c_-2_0:n29` | orphan | 489 m | 5 (grid lines, 4 truncated) | −2106…−1892; −429…−280 | 4, none on an edge | 13.9 m; straight line 83 % steep | **yes, 40 m** | skipped: "water between" (measured then at 148.9 m to the main network) |
| `c_-2_0:n44` | orphan | 188 m | 4 | −2165…−2010; −512…−479 | 4, one on the free minZ edge | 189.5 m | **yes, 312 m** | never attempted: 188 m < 200 m link threshold |
| `c_-2_0:n47` | orphan | 164 m | 3 | −2145…−2094; −317…−203 | 3, none on an edge | 101.5 m | **yes, 208 m** | never attempted: 164 m < 200 m |
| `c_-2_0:n26` | geographic water | 758 m | 7 | −2034…−1536; 370…512 | 6, three on free edges | 18 m; straight line 88 % water | no | skipped: "water between" (consistent) |

**Expected and actual connections.**
- No orphan touches an edge shared with the city. Their only boundary nodes face empty cells.
- So no cross-region connection was expected, and none is missing.
- The pieces are separate inside the region: they share no node with the root network, and no edge ends within snapping distance of it. The nearest gap is 13.9 m.

**Verdict: genuinely disconnected, correctly classified.** For all three orphans, an independent 4-neighbour search over passable terrain nodes (no water, slope at most the DNA road limit) finds a land route to a root road, as the gate states.

**Confirmed causes (generator, `seed-terrain`):**

1. **Length band never linked.**
   - Pieces of 150–200 m survive `pruneShortComponents` (`NETWORK_COMMON.minComponentLength = 150`).
   - The connectivity pass only links pieces of at least `CONNECTIVITY.minLinkComponentLength = 200` m, so pieces in between can never be linked.
   - Applies to `n44` and `n47` (352 m in total).
2. **Straight-line water test.**
   - `planConnectivity` gives up on a piece when the straight line between its closest raster cells and the main network crosses water ("bridge policy").
   - It does this without searching for a land route around the water.
   - Applies to `n29`.

**Plausible, not confirmed: no retry after the main network grows.**
- The pass tests `n29` once, against the main network as it stood: it recorded 148.9 m.
- In the final network a root road lies 13.9 m away, with a 40 m passable route.
- Whether a later link brought that road into the main network could not be shown from the finished graph. It needs a counterfactual run of the generator.

## 3. Refused Candidate `c_-4_-2` (North)

**Region:** parent `c_-4_-1`. It has 2 components: the root-connected `n0` and `n2` (3,692 m, 33 edges, extent x −3954…−3584, z −2472…−1536, 22 endpoints).

**Ports:**
- All 5 parent ports are joined at 0 m offset.
- One of them, at x = −3770.8, joins `n2` to `c_-4_-1:n0`.
- `c_-4_-1:n0` is a 567 m piece that the gate itself classified `geographicWater` when `c_-4_-1` was committed ("acceptedWithGeographicIsolation"). Its port is not on a root-reached road.

**The gate's reason:**

> passable land runs from it to the maxZ edge, shared with root-connected c_-4_-1; its roads are not joined there

**Independent checks:**
- **Inside `c_-4_-2`:** no passable land path joins `n2` to a root road. The generator also skipped it: "water between", 42.5 m.
- **On the shared edge:** `n2`'s passable land reaches the edge only at x −3872…−3584 (73 nodes).
- **Across the edge in `c_-4_-1`:**
  - the edge row splits into two passable runs;
  - x −4608…−3908 reaches a root road;
  - x −3872…−3584 reaches none, being the land of the water-isolated piece `n0`;
  - the two rows are identical on both sides of the edge (continuous terrain).

**Verdict: incorrectly classified by the validator.**
- **The faulty rule.** `rootedSides` counts a whole edge as connected when the neighbour has any root-reached road port on it. Land that reaches that edge anywhere is then treated as reaching the city.
- **What the evidence shows instead.** Here the land reaches the edge on a strip that, across the edge, is cut off by water. The piece is geographically isolated, the same class its parent piece received one step earlier.
- **Consequence:**
  - under the existing rule `INTEGRITY_RULES.geographicIsolation = 'record'`, the candidate would be accepted with geographic isolation, as `c_-4_-1` was;
  - the refusal stopped northward growth for a reason that the evidence does not support.

**Counterfactual (not wired into the gate).** The diagnostic re-runs the edge rule across the edge: it follows the piece's edge cells into the neighbour's own passable field and requires a root road there. Results:
- `n2`: not reached, so the corrected class is geographic (not orphan);
- the three east orphans: unaffected (they connect inside their own region).

## 4. Primary Cause per Refusal

| Candidate | Missing continuation | Coordinate / tolerance mismatch | Boundary clipping | Water obstruction | Graph assembly | Validator assumption |
| --- | --- | --- | --- | --- | --- | --- |
| `c_-2_0` (east) | **yes**: generator link pass (200 m threshold; straight-line water skip) | no (13 / 13 joined, 0 m) | no (no orphan meets a city edge) | only on the straight line; land routes exist | no (no coincident unshared nodes) | no |
| `c_-4_-2` (north) | no | no (5 / 5 joined, 0 m) | no | **yes**: the piece is water-isolated | no | **yes**: edge rule too coarse |
| `c_-5_0` (west) | n/a | n/a | n/a | **yes**: every entering road meets the river 8 m inside | n/a | n/a |

## 5. Fallback Review (Phase 4)

**The search already falls back.**
- A refused region is excluded and the frontier is re-evaluated in the next round, up to 6 attempts.
- In every refusal above, the other frontier regions received influence I = 0.169 (east, north) or 0.077 (west), below the 0.25 consideration threshold. They lie outside the drag's field.

**So no valid alternative exists inside the field.**
- The world stays unchanged for that attempt, and the event card states "no valid candidate inside the influence field (hard constraints)".
- Nothing was widened, no fake edge was added and the reach was not exceeded.
- No change was made to the fallback.

## 6. Fixes

| Cause | Fix | Applied? |
| --- | --- | --- |
| Gate edge rule (`city-of-cities/NetworkIntegrity.js`, `rootedSides` / `analyseChunk`) | Count an edge only for the land strips that, across it, reach a root-reached road in the neighbour (the counterfactual above, made recursive over further neighbours). This is a correction, not a weakening: real orphans stay refused. | **No.** Shared protected module, used by HYBRID, LAB and the exhibition worlds. Proposed patch; needs approval, then a re-run of the affected verifiers. |
| 150–200 m band (`seed-terrain/networkStrategies.js`) | Make `minLinkComponentLength` equal to `minComponentLength` (150 m), or prune below 200 m. | **No.** Shared generator: changes every network signature. |
| Straight-line water skip (`seed-terrain/TunnelPlanner.js`) | Run the existing grade-limited `mountainSearch` before giving up on "water between", and retry pieces once after the main network grows. | **No.** Same reason. |
| Hard to see what was refused (GROWTH-01 page) | Temporary debug layer, `?debug=network`: road components coloured (blue = reaches the city root), unmatched ports on same-city edges as red rings, refused candidate pieces dashed with class and length. | **Yes.** Isolated in `experiments/directional-growth/`; no control added; the world hash is unchanged (A1, B1). |

![East refusal, debug layer](../../assets/screenshots/procedural-mini-world/growth-01a-east-refusal-debug.png)

*GROWTH-01A, seed 6202, Manhattan DNA, `?debug=network`, east drag (-4096, 0) → (-2048, 0). Refused `c_-2_0`: dashed pieces are the 3 orphans (841 m) and the water-isolated piece (758 m); blue roads reach the city root.*

![North refusal, debug layer](../../assets/screenshots/procedural-mini-world/growth-01a-north-refusal-debug.png)

*GROWTH-01A, seed 6202, Manhattan DNA, `?debug=network`, north drag (-4096, 0) → (-4096, -2048). Refused `c_-4_-2`: the 3.7 km dashed piece joins only the water-isolated piece of `c_-4_-1`.*

## 7. Remaining Problems

- The north misclassification and the generator link gaps remain in the shared modules until a patch is approved.
- Directional growth therefore still stops after one region east and north of this origin.
- The "no retry" cause is unconfirmed (it needs a generator counterfactual).
- Only seed 6202 near one origin was examined. Five drags gave two integrity refusals; the frequency on other seeds is unknown.
