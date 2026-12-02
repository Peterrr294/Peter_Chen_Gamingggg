# GROWTH-01B Network Integrity and Connection Repair

- **Date:** 2026-11-18.
- **Authorization:** `NetworkIntegrity.js` and `seed-terrain` road reconnection, conditionally approved. `BuildingGenerator` envelope: not approved, not touched.
- **Basis:** [GROWTH-01A-NETWORK-FAILURES.md](./GROWTH-01A-NETWORK-FAILURES.md).
- **Companions:** [GROWTH-01B-REGRESSION-RESULTS.md](./GROWTH-01B-REGRESSION-RESULTS.md), [GROWTH-01B-ORIGIN-BASELINE.md](./GROWTH-01B-ORIGIN-BASELINE.md).
- **Not committed, not deployed.** GROWTH-02 not started.

## 1. Baseline (Recorded Before Any Change)

- **Git:** HEAD `2f5a7c7` on `experiment/procedural-growing-world`, 558 entries in `git status` (saved in `experiments/directional-growth/evidence/growth-01b-git-status-baseline.txt`). Pre-existing uncommitted changes, including earlier edits in `TunnelPlanner.js` and `networkStrategies.js`, were kept.
- **Shared files:** SHA-256 before and after in `growth-01b-shared-files-before.txt` / `-after.txt`. `NetworkGenerator.js` is unchanged.
- **Behaviour baseline:** `node scripts/growth-01b-compat.mjs growth-01b-compat-before` produced:
  - every core chunk of the G01 multi-origin worlds (seeds 6202 and 1009, six DNAs);
  - the HYBRID study network;
  - the five GROWTH-01 drags: state hashes, attempts and integrity report.
- **Legacy hashes (seed 6202):**
  - initial `53a1fe4b`;
  - east `e6d2869a`;
  - north `71826a8f`;
  - south `75dcceaa`;
  - west `53a1fe4b`;
  - diagonal `280531d6`.

## 2. Compatibility Mechanism

Both repairs are **versioned policies, off by default**. Each is active only inside a scoped, synchronous call, so no other experiment in the same process sees it:

| Module | Default (unchanged) | Opt-in | Scope |
| --- | --- | --- | --- |
| `city-of-cities/NetworkIntegrity.js` | G02c-R1 | `withIntegrityPolicy({ version: 'G01B', layersOf }, fn)` | the integrity gate inside `fn` |
| `seed-terrain/TunnelPlanner.js` (+ constants in `networkStrategies.js`) | 03.2 | `withConnectivityPolicy('G01B', fn)` | `planConnectivity` inside `fn` |

**Only the GROWTH experiment opts in.**
- `GrowthSession` has `networkPolicy: 'legacy' | 'g01b-validator' | 'g01b'`. The class default is `legacy`, so GROWTH-01 / GROWTH-01A evidence keeps its meaning.
- The policy wraps one growth event only. The origin region is generated before, with the legacy chain, and is never regenerated.
- The directional-growth page uses `g01b`. `?network=legacy` reproduces GROWTH-01.

**No other caller changed:**
- `RoadGrowthFrontAdapter`, `WorldContext` and the `ExplorationSession` are untouched;
- HYBRID, LAB and FINAL never call the scoped functions;
- the compatibility battery is identical before and after (T14).

## 3. Confirmed Root Causes

| # | Cause | Evidence |
| --- | --- | --- |
| C1 | **Validator edge shortcut.** G02c-R1 counts a piece as "not isolated" when its land reaches any edge shared with a root-connected region. It never checks that the land continues to a root road across that edge. | North `c_-4_-2`: the 3,692 m piece reaches the shared edge only on the strip x −3872…−3584, which in `c_-4_-1` leads to a water-isolated piece (GROWTH-01A). |
| C2 | **Length band never linked.** Cleanup keeps pieces of at least 150 m, but 03.2 links only pieces of at least 200 m. | East: 188 m and 164 m pieces never attempted; synthetic 150 and 199 m pieces kept unlinked (T5). |
| C3 | **Straight-line water test.** 03.2 gives up when the straight line to the main network crosses water, without trying a land route. | East 489 m piece ("water between", 149 m); synthetic pond (T6). |
| C4 | **Link rejected for touching the roads it joins** (found in this task). The grid path of a link starts inside the piece and ends inside the main network. It can therefore pass within 0.5 m of the piece's own end node, cross its own edge, or meet a main road before its goal cell. 03.2's crossing check then rejects it as "crosses existing network". | Recorded per decision with the owner of the touched road: east 164 m (crosses the source piece), east 489 m in the retry (crosses the main network), synthetic 201 m (near-touch with its own end node, so 03.2 prunes a 201 m piece on flat land). Origin pieces 286 / 251 / 234 m: same message. |

## 4. Repairs

### 4.1 Validator (G01B): classification by land traversal

- **Method.**
  - For every piece the root does not reach, a breadth-first search follows its passable land (no water, slope at most the DNA road limit).
  - The search goes across shared edges into committed same-city regions, using their own terrain.
  - It stops when it meets a root-reached road, or when the land runs out.
- **Classes:**
  - **rootConnected:** root reach on the road graph (unchanged).
  - **orphan:** a passable land path meets a root-reached road, in this region or across edges. A legitimate link may be feasible, so the candidate is refused.
  - **geographicSlope:** only a land path that crosses steep slope meets one.
  - **geographicWater:** no land path at all. Under the existing `record` rule the piece is kept and reported, never counted as root-connected.
  - **unresolved:** the land continues into a region whose terrain the caller did not supply. The candidate is refused, never accepted.
- **Evidence.** Each piece records the regions followed and the nodes visited (`evidence.passable`, `evidence.land`).
- **No exception for the test case.** The north result comes from this traversal (T2, validator stage V3 and V5).

**Validator-only stage, generator unchanged** (`scripts/test-growth-01b-validator.mjs`): **7 / 7**.
- Every legacy-accepted candidate stays accepted.
- The east orphans stay orphans.
- North becomes `geographicWater`.
- Without neighbour terrain, north is `unresolved` and refused.
- Legacy hashes are unchanged.

### 4.2 Generator (G01B): consistent links, water-aware fallback, true contacts

**Rules** (in `planConnectivity`, policy G01B only):

1. **One length rule.** Every piece that survives cleanup (≥ `NETWORK_COMMON.minComponentLength`, 150 m) is a link demand.
2. **Pass 1 is the ordinary pass.**
   - A piece whose straight line crosses water is deferred, not decided.
   - A piece with no legal link is removed by the existing ORIGIN-01 rule (growth regions only); its land stays open.
3. **Pass 2 is one bounded retry against the main network as it now stands.**
   - Water-deferred pieces get a land route from the existing grade-limited `mountainSearch`. That search treats water, slopes above 30°, grades above 15 %, the region edge and existing roads as impassable, with no corner cutting.
   - The route is built only if it does not cross a third road, passes the grade check and is at most 400 m long.
   - **A retry never removes a piece.** If it fails, the pass-1 state stands and the rejection is preserved.
4. **Anchoring at true contacts.**
   - When a link's only conflict is with its own piece or the main network, it is cut to the part between its last contact (< 0.5 m) with the piece and its first contact with the main network.
   - The cut link attaches there, snapped to a node within 0.75 m.
   - The kept part is a sub-path of the searched route. Its new end pieces are re-checked against water and grade, and the crossing check runs again.
   - A crossing of any third road still rejects the link.

**What the generator never does:** bridges, links across water, virtual edges, or tunnels outside the existing 03.2 rules.

**Bounds:**
- search cost 12,000 (as the mountain road);
- link length 400 m;
- 2 passes, so no piece is tested more than twice;
- 6 surface connectors per region (unchanged).

**Loops.** A link always joins two separate components, so no loop is created: the cycle rank is unchanged (T13a).

## 5. Actual Before / After Network (Seed 6202)

### East `c_-2_0`

| | Legacy (validator G02c-R1, generator 03.2) | G01B |
| --- | --- | --- |
| Components | 5: root 13,192 m; orphans 489 / 188 / 164 m; water 758 m | 2: root 14,445 m; water 758 m |
| Road length | 14.79 km | 15.20 km |
| Link roads | 33.6 m, 95.1 m (03.2) | Same two, plus 3 new links (below) |
| Gate | refused: 3 orphans, 841 m | accepted with geographic isolation |
| Growth | stops after `c_-3_0` | `c_-3_0` and `c_-2_0` grow |

**New links** (secondary roads, 6 m; max grade 0.13–0.149 ≤ 0.15; 0 vertices on water):

| Former piece | Link | From → to (world m) | How |
| --- | --- | --- | --- |
| 188 m (C2) | 263.2 m (167.4 m + 95.8 m, split where the next link attaches) | (−2164.9, −504.9) → (−2279.5, −342.4) | Pass 1; ordinary route |
| 164 m (C2, C4) | 126.8 m | (−2144.9, −317.3) → (−2235.9, −404.2) | Pass 1; anchored at contacts (the route crossed its own piece) |
| 489 m (C3, C4) | 22.0 m | (−1944.1, −279.5) → (−1943.8, −265.6) | Pass 2; anchored at contacts (the route met a main road before its goal cell) |

**The 758 m piece.** It has no grade-limited land route within the search bound. It stays separate and is reported as geographic water: no bridge.

### North

**`c_-4_-2`:**

| | Legacy | G01B |
| --- | --- | --- |
| 3,692 m piece | orphan, so the region is refused | `geographicWater`, so the region is accepted with geographic isolation |
| Generator | water between, kept | Pass 2: no bounded land route, kept |
| Network | identical (16.51 km): the region's geometry did not change | identical |

The difference here is a **validator classification change, not a geometry repair**.

**`c_-4_-1`:**
- Legacy pruned a 228 m piece (no legal link).
- G01B links it with an anchored 272.7 m road (14.94 → 15.44 km).

### Other drags

**South, west and diagonal:** identical to legacy (same hashes). No regions in these drags had demands that the policy changes.

## 6. Constructibility of the GROWTH-01A Land Paths

GROWTH-01A measured land paths of about 40, 208 and 312 m with a 4-neighbour search. That search was reachability only. The generator's road rules give this answer:

| Piece | GROWTH-01A path | Constructible as a 4-neighbour path? | Generated link |
| --- | --- | --- | --- |
| 489 m | ≈ 40 m | No. The cheapest grade-limited route meets a main road first (03.2 rejects it as a crossing). | **22.0 m** link anchored at the real contact, grade 0.136 |
| 188 m | ≈ 312 m | Yes: a different, grade-limited route | **263.2 m** |
| 164 m | ≈ 208 m | Only after anchoring (the route crossed its own piece) | **126.8 m** |

Geometric reachability alone was not proof: two of the three needed the anchoring rule.

## 7. Directional Growth After the Repair

| Rule | Status |
| --- | --- |
| Drag still decides preference | Unchanged (`GROWTH-01/v1`); influence threshold 0.25 not relaxed |
| Generator decides geometry | Unchanged |
| Alternative when the preferred candidate fails | Unchanged |
| Hard constraints stay hard | Unchanged: the gate still refuses orphans and unresolved pieces |

**Outcomes per drag:**
- **East** now grows `c_-3_0` → `c_-2_0` and then stops: no frontier candidate inside the field.
- **North** grows `c_-4_-1` → `c_-4_-2`.
- **Undo and replay** are exact (T11, T12). Regions committed before an event keep their signatures (T10).

## 8. Visual Evidence

All captures: seed 6202, Manhattan DNA, origin `c_-4_0`. Drags are in world metres; the policy is G01B unless noted.

![East before, legacy](../../assets/screenshots/procedural-mini-world/growth-01b-east-before-legacy-debug.png)

*East before. `?network=legacy&debug=network`, drag (-4096, 0) → (-2048, 0): `c_-2_0` is refused. Dashed: the 3 orphans and the 758 m water piece.*

![East after, G01B](../../assets/screenshots/procedural-mini-world/growth-01b-east-after-debug.png)

*East after. `?debug=network`, same drag: `c_-2_0` grown.*
- *Green: the two links anchored at contacts (126.8 m and 22.0 m).*
- *The 263.2 m link of the former 188 m piece follows the ordinary route type, so it is drawn as a blue root road.*
- *The 758 m water piece (warm colour, bottom right) stays separate.*

![East links detail](../../assets/screenshots/procedural-mini-world/growth-01b-east-links-detail.png)

*Detail of the new links and the urban fabric generated around them.*

![North classification](../../assets/screenshots/procedural-mini-world/growth-01b-north-classification-debug.png)

*North classification. Drag (-4096, 0) → (-4096, -2048): `c_-4_-2` accepted with geographic isolation; its 3.7 km piece is kept, not linked across water.*

![East urban result](../../assets/screenshots/procedural-mini-world/growth-01b-east-urban-after.png)

*East result without the debug layer. The coastline is drawn from the generator's shoreline (GROWTH-01A).*

## 9. Modified Files

**Shared modules (approved):**
- `experiments/city-of-cities/NetworkIntegrity.js`: G01B policy, `withIntegrityPolicy`, `analyseChunkTraversal`, the `unresolved` class.
- `experiments/seed-terrain/TunnelPlanner.js`: `withConnectivityPolicy`, consistent length rule, two passes, land route around water, contact anchoring, crossing diagnostics. Diagnostics are recorded under G01B only.
- `experiments/seed-terrain/networkStrategies.js`: new `CONNECTIVITY_G01B` (existing constants unchanged).

**GROWTH experiment:**
- `experiments/directional-growth/`:
  - `GrowthSession.js`: `networkPolicy`;
  - `growthWorker.js`, `main.js`: page policy and green link highlight in the debug layer.

**New scripts:**
- `scripts/growth-01b-compat.mjs`;
- `scripts/test-growth-01b-validator.mjs`;
- `scripts/growth-01b-synthetic.mjs`;
- `scripts/audit-growth-01b-origin.mjs`;
- `scripts/verify-growth-01b.mjs`.

## 10. Remaining Failures and Limits

- **Water-isolated pieces stay separate.** Examples: `c_-2_0` 758 m, `c_-4_-2` 3,692 m, `c_-4_-1` 567 m. This is intended: separate-settlement or bridge growth is not implemented.
- **Third-road crossings still block a link.** Making a junction at a crossing would be a new rule and was not added.
- **The origin keeps its 2 orphan pieces** (41 parcels; [origin baseline](./GROWTH-01B-ORIGIN-BASELINE.md)). It is not regenerated.
- **Coverage:** only seed 6202 near one origin and five drags were tested. Other seeds and DNAs have not been run under G01B.
- **Engine difference.** The Chrome / Node network signatures can still differ on `axisDeg` digits. In this run, every page hash equalled Node.

## 11. Can GROWTH-02 Proceed?

**Yes, on the network side, with one caveat.**
- Grown regions are now accepted only with root-connected or verified geographic pieces.
- Legacy scenes are unchanged.
- **Caveat:** GROWTH-02 must run with `networkPolicy: 'g01b'`, and its morphology metrics must exclude water-isolated pieces.
- **Still blocked:** the `BuildingGenerator` envelope interface remains unapproved.
