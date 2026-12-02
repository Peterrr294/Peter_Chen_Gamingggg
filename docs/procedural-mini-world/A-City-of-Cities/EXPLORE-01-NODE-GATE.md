# EXPLORE-01 Node Feasibility Gate

- **Date:** 2026-11-16.
- **Question:** before any browser work, can a player-chosen growth direction and a player-placed bridge drive the existing origin-driven growing world, with continued growth and reproducibility?
- **Verdict:** gate **not passed** (11 of 13 checks). Three of the four required demonstrations pass; continued growth from the bridged land reaches one region, not the required two. The browser slice was therefore not built or run (see section 5).
- **Verifier:** `scripts/verify-explore-01-gate.mjs` → `experiments/explorable-world/evidence/explore-01-gate.json`.
- **World:** seed 6202, Manhattan origin at chunk (-4, 0), DNA collection Manhattan + Venice, the ORIGIN-04 growth options (road fronts, 6 % ramps, junction ramps, continuous terrain, network integrity gate).

## 1. Implementation (isolated)

New folder `experiments/explorable-world/`; no existing file changed (368 hashed source files identical, check G8).

| File | Role |
| --- | --- |
| `ExplorationSession.js` | one session per world; the player's pick is the controller's planned event (the mechanism replays already use); every decision, also a refused one, is recorded; `replay(decisions)` rebuilds the world; obstacles are described from the recorded failure and the continuous terrain |
| `ExplorableWorld.js` | `WorldContext` subclass. Regions without a player bridge use the unchanged `generateChunk`. A region with a bridge uses a copy of the same orchestration plus the bridge in the network generator's existing `growth.transition` hook, so blocks, parcels and buildings follow the bridged network. G6 proves the copy equals `generateChunk` |
| `playerBridge.js` | the bridge rule: the generator's existing limits (one water run, span ≤ 80 m for the grid, grade ≤ 6 %, land abutments, no steep ground under the deck), the deck within 12 m of the player's anchor, and it must join a street piece not yet connected to the city |

A refused bridge changes nothing, even when the region would be valid without it.

## 2. Results

| Check | Result | Evidence |
| --- | --- | --- |
| G1 directions differ | PASS | from the origin: north, east and south grow (14.9 / 18.2 / 17.1 km of roads); west is blocked by water (all 3 entering roads meet the river) |
| G2 player pick | PASS | east (-3, 0) grows at step 1 although the scheduler would choose (-4, 1); identical signatures twice |
| G3a bridge changes connectivity | PASS | region (-5, 1): without a bridge 9,788 m of streets are cut off by a river; with the bridge they reach the city root (root-reached 5,667 → 15,535 m) |
| G3b existing bridge rules | PASS | span 41.2 m, grade 0.4 %, deck 2.3 m from the anchor, one water crossing |
| G3c invalid crossings refused | PASS | the river west of the origin is 116 m wide at its narrowest from a connected road (limit 80 m); an anchor on land is refused; the world is unchanged |
| G3d the anchor matters | PASS | a second anchor gives another valid bridge (36.9 m) and another network |
| G4a two later regions from the bridged land | **FAIL** | (-6, 1) grows; every further option is refused (section 3) |
| G4b seams of those regions | **FAIL** (follows G4a) | the one seam measured is valid: terrain continuous, water continuous, 5 roads paired / 2 unpaired |
| G4c the decision matters later | PASS | without the bridge, the same step into (-6, 1) fails: its streets are cut off behind the river |
| G5 reproduction | PASS | seed + 8 decisions (JSON, refused ones included) rebuild every region signature, the history and the failed attempts |
| G6 copied chain = original | PASS | identical outputs for 3 growth regions |
| G7 timing (Node) | PASS | median 4.5 s per grown region, max 4.9 s |
| G8 existing files | PASS | 368 files unchanged |

## 3. The Limitation (why G4 fails)

After (-6, 1), the four remaining options from the bridged land fail under the existing rules:

| Option | Refusal |
| --- | --- |
| (-5, 0) north of the bridged region | network integrity: 1 orphan road piece (173 m) |
| (-5, 2) south of the bridged region | network integrity: 1 orphan road piece (474 m) |
| (-6, 0) north of (-6, 1) | its only joining road belongs to a part of (-6, 1) that is itself cut off by water |
| (-7, 1) west of (-6, 1) | no parent road meets a child road |

- **Orphan rule.** The integrity gate (G02c-R1) refuses a region in which a road piece lies on land that also holds city-connected roads but is not linked to them. Bridging makes more land city-connected, so pieces that used to count as "cut off by water" (accepted) become "orphans" (refused). This happens both in the new neighbours and inside other bridged regions: at (-6, -3), a 12–14 m bridge joined 3.6 km of streets, but the remaining 787 m piece on that bank became an orphan and the region was refused.
- **Tried:** running the generator's own connectivity pass (`planConnectivity`) again after the bridge. It did not link these pieces.
- **Other sites checked:** (-6, -3) and (-5, 4) from a 24-step run. At (-6, -3) the orphan rule refuses the region; at (-5, 4) the cut-off streets are more than 110 m from the water.

The limitation lies in the existing generator's linking and the strict orphan rule, not in the bridge or the session.

## 4. Options for the Next Decision

| Option | Change | Risk |
| --- | --- | --- |
| A. Prototype-only acceptance of orphans as "unlinked, pending" | the explorable world records orphans instead of refusing the region; other experiments keep the strict gate | weaker validation; disconnected streets visible in the slice |
| B. Prototype-only linking pass | after generation, link orphan pieces to connected roads with short connector roads on passable land (the same limits as the generator's connectors) | a new rule to verify; more connector roads |
| C. Fix linking in the shared generator | `planConnectivity` or the growth linking | changes protected generators and every verified signature |
| D. Accept one-region continuation | build the slice now with this limit stated | the "continued growth" part of the experience stays weak |

## 5. State of the Browser Slice

Draft page files were written while the gate ran (`index.html`, `main.js`, `exploreWorker.js`, `frontierSurvey.js`, `explore.css` in the same folder). They have **not been run or verified**, and no screenshot exists. Per the gate rule, no browser work continues until a decision is made.

## 6. Other Findings

- Seed 6202 near this origin stays Manhattan 100 % for 24 steps; no Venice adaptation occurred, so Venice DNA is not yet visible in the reachable world.
- A region attempt takes 2–5 s in Node; the scheduler's own steps took up to 15 s when several candidates failed first. A player pick attempts only one candidate.
