# ORIGIN-04 Urban DNA Evolution

- **Task:** ORIGIN-04, 2026-11-10. Branch `experiment/procedural-growing-world`.
  - It also delivers the code for ORIGIN-02 ([City Collection](./ORIGIN-02-CITY-COLLECTION.md)) and ORIGIN-03 ([Urban DNA Library](./ORIGIN-03-URBAN-DNA-LIBRARY.md)).
- **Status:** Implemented and Verified with 2 recorded FAILs (24 of 26 checks; section 11). **Pending human review.** Not committed.
- **Run it:**
  - `/experiments/city-of-cities/index.html?world=origin` (Manhattan origin, collection Manhattan + Fez, seed 6202).
  - `&collection=manhattan,fez,venice` changes the enabled collection; `&dna=0` gives the ORIGIN-01 world.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-origin-04.mjs`, about 25 minutes. Evidence: `experiments/city-of-cities/evidence/origin-04-urban-dna.json`.
- **Preflight:** ORIGIN-01 grows reliably from the origin on seed 6202 (20 of 20). Seed 6201 stalls at step 6 because of its site (ORIGIN-01, section 8). ORIGIN-02 and ORIGIN-03 had no code before this task.

## 1. Code Changes

| File | Change |
|---|---|
| `experiments/city-of-cities/urbanDNA.js` | **New:** registry (24 entries), statuses, families, capabilities, instance ids, `resolveLocalDNA`, `effectiveTraits` |
| `experiments/city-of-cities/RoadGrowthFrontAdapter.js` | For each eligible candidate: read neighbour Local DNA, score the cell per enabled prototype with the existing `evaluateCandidate`, resolve the Local DNA; pass it to the build |
| `experiments/city-of-cities/MorphologicalGrowth.js` | The build uses the strategy of the resolved DNA (grid inheritance only for a grid region); the Local DNA and the parent's weights go into the growth context **before** generation |
| `experiments/city-of-cities/WorldContext.js` | `urbanDNA` world setting (opt-in, saved); city instance id on the origin; the region's DNA picks the generator; effective traits go through the existing parcel `targetAt` and building `ruleAt` hooks (07.1); `outputs.localDNA` |
| `experiments/city-of-cities/main.js` | Enabled City Collection switches; Urban DNA in region labels (Debug overlays) and in the clicked-region panel |
| `scripts/verify-origin-04.mjs` | **New:** Tests A-J |
| `scripts/verify-origin-01.mjs` | URL pinned with `&dna=0` |

**Not changed:**
- road, block, parcel and building algorithms;
- terrain;
- the scheduler's eligibility rules;
- committed regions.

## 2. Urban DNA Library: Real Support

| Status | Prototypes | Can grow in the world |
|---|---|---|
| Verified | manhattan, chicago, fez, venice | yes, when enabled |
| Generator Supported | lisbon, amsterdam | no (runs on an existing strategy, not verified in the growing world) |
| Profile Configured | (none) | no |
| Reference Only | 18 entries (see ORIGIN-03) | never (Test H) |

**Real capabilities:**

| Capability | Where it comes from |
|---|---|
| Grid network | `grid` strategy |
| Organic network | `organic`: least-cost lanes from entries |
| Water / canal network | `canalStreet`: needs real water |
| Terrain adaptation | slope and water masks in every strategy |
| Parcel scale variation | `targetAt` |
| Building density / height variation | `ruleAt` |

Families are tags, and an entry may have several.

## 3. Prototype / Instance / Local DNA

| Concept | Stored as | Example |
|---|---|---|
| Prototype ID | registry entry | `manhattan` |
| City Instance ID | origin record: prototype + world seed + origin cell | `city:manhattan:6202:-4_0` |
| Local DNA (per region) | `growthContext.localDNA` (saved with the chunk record), copied to `outputs.localDNA` with the instance id | see below |
| Chunk ID | storage only | `c_-7_-1` |

**Local DNA fields:**
- `dominantPrototype`, `engineDNA`, `strategy`;
- `weights`, i.e. contributing prototypes and their shares;
- `inherited` weights;
- `outcome` (origin / continuation / adaptation / mutation);
- `transition`, `environmentalInfluence` (pull, favoured prototypes, suitability per prototype), `lineageReference` (parent region and neighbours);
- `explanation`, `parentWeights`, `libraryVersion`.

**Effective network, parcel and building traits** are not stored. They come from `effectiveTraits(weights)`, which blends the existing rule tables.

## 4. Resolver: `resolveLocalDNA`

The resolver is pure: no random draw, and neighbours are read in id order. Its inputs are:
- the committed neighbours' Local DNA (the parent is one of them);
- the parent's dominant DNA;
- the existing growth evaluation of the cell, per enabled Verified prototype (`base` score, and validity: Venice needs water);
- the selection sharpness.

1. **Inheritance:** the mean of the neighbours' weights.
2. **Environmental adaptation:** if valid prototypes suit the cell better than the inherited dominant, the weights move toward them, by at most `maxShareChangePerStep` = 0.25. Otherwise the weights are inherited unchanged. An invalid prototype is removed, and shares below 0.02 are dropped.
3. **Mutation:** the dominant changes only when another prototype's share overtakes it **and** a generator can continue the parent's real roads.
   - grid → organic is supported: organic lanes start at the parent grid's road ends.
   - organic → grid is recorded as **Unsupported Transition**, and the parent strategy is kept.

There is no fixed area, no radius and no chunk-id rule. The public parameters are 2: the 0.25 bound and the 0.02 floor.

## 5. Pipeline: DNA Before Geometry

1. The frontier comes from the existing road-front candidates, ordered by the origin (ORIGIN-01).
2. The environment is sampled from the continuous world function (cell probe).
3. The parent and neighbour Local DNA are read.
4. The Local DNA is resolved.
5. The strategy is selected (grid / organic / canal).
6. The terrain region is generated.
7. Roads are built from the parent's road ends.
8. Blocks, parcels and buildings use the effective traits as a field: the parent's traits at the shared edge, the region's own at its centre.
9. Integrity, ramps and joins are validated.
10. The region and its Local DNA are committed.

A refused candidate is never committed.

## 6. Chunk Boundaries

- **What follows the chunk:** the road **strategy** is still chosen per region, so a strategy change would happen at a chunk edge. That is an architecture limit: the generators build one strategy per chunk.
- **What does not:** the **traits** (lot size, occupancy, floors) run continuously from the parent's values at the shared edge to the region's own.
- **Measured:** no inner edge has a coverage drop (Test J), but the height at the 2 edges where the DNA differs still steps by 3 to 6 m. Section 11 explains why.

## 7. Original Generators Reused

- Manhattan grid (with grid anchor inheritance) and Fez organic lanes (entries).
- Parcel generator (`targetAt`) and building generator (`ruleAt`).
- The continuous terrain function, road fronts, ramps and the network integrity gate.
- Venice `canalStreet`: Verified and growable, but not enabled in this slice. Its compatibility is the next test.

## 8. Three Seeds (Manhattan origin, collection Manhattan + Fez, 20 steps)

| Seed | Steps | Outcomes (origin / continuation / adaptation / mutation) | Regions with a Fez share | Runtime |
|---|---|---|---|---|
| 6202 | 20 of 20 | 1 / 14 / 6 / 0 | 9; up to 0.392 (`c_-7_-1`, `c_-7_0`), one lineage west of the origin 0.18 → 0.27 → 0.35 → 0.39 | 129 s |
| 6201 | **5, then stall** (site, as in ORIGIN-01) | 1 / 3 / 2 / 0 | 3; up to 0.194 | 40 s |
| 6203 | 20 of 20 | 1 / 15 / 5 / 0 | 9; up to 0.198 | 118 s |

**Real geometry change (seed 6202, same grid strategy):**

| | Pure Manhattan regions (11) | Regions with a Fez share >= 0.2 (6) |
|---|---|---|
| Median parcel frontage | 14 m | 13 m |
| Median mean building height | 37.8 m | 26.3 m |

**Mutation in the natural world: Not Observed** in 20 steps on any seed. The next candidate west of `c_-7_-1` already resolves to Fez 0.494 against Manhattan 0.506.

## 9. Evidence

Seed 6202, Manhattan origin, collection Manhattan + Fez; real clicks on `?world=origin`.

| Origin (1 region) | Step 5 (6) | Step 10 (11) | Step 20 (21) |
|---|---|---|---|
| ![0](../../assets/screenshots/procedural-mini-world/origin-04-step00.png) | ![5](../../assets/screenshots/procedural-mini-world/origin-04-step05.png) | ![10](../../assets/screenshots/procedural-mini-world/origin-04-step10.png) | ![20](../../assets/screenshots/procedural-mini-world/origin-04-step20.png) |

| Inheritance (Actual Emergent Result) | Environmental adaptation (Actual Emergent Result) |
|---|---|
| ![Inheritance](../../assets/screenshots/procedural-mini-world/origin-04-inheritance.png) | ![Adaptation](../../assets/screenshots/procedural-mini-world/origin-04-adaptation.png) |
| A continuation region and its parent: Manhattan 1.0; grid anchor and road ends inherited | `c_-7_-1` (Fez 0.392) and its parent `c_-7_-2`: same grid, smaller lots and lower buildings |

| Urban DNA debug (step 20) | Whole world, axonometric (step 20) |
|---|---|
| ![Debug](../../assets/screenshots/procedural-mini-world/origin-04-dna-debug.png) | ![Axo](../../assets/screenshots/procedural-mini-world/origin-04-adaptation-axo.png) |
| Labels are not readable at this zoom. Clicking a region shows its DNA in the panel (browser check) | Not a close-up |

**Clicked region (browser):**

> "Urban DNA: manhattan (adaptation) · instance city:manhattan:6202:-4_0 · shares fez 0.392 / manhattan 0.608 · parent c_-7_-2 · environment favours fez over manhattan here (base 0.8188 vs 0.7971) ..."

**Controlled Mutation Example (Controlled Test, resolver only; Test D):**
- A lineage where Fez stays better suited (0.84 vs 0.62) gives Fez 0.19 → 0.34 → 0.45 → **0.53 (mutation, grid → organic, supported)**.
- Venice is invalid there (no water) and never enters.
- The reverse (organic → grid) is recorded as Unsupported Transition, and Fez stays.

**Controlled Geometry Transition (Controlled Test, never committed):**
- On a replay copy of the 6202 world, candidate (-8, -1) next to `c_-7_-1` was generated with a **forced** Fez-dominant DNA (0.6 / 0.4).
- Result:
  - organic lanes only (`least-cost path`), 7.2 km;
  - joined to the Manhattan grid road end (1 parent join);
  - the network integrity gate says **connected**;
  - parcel frontage 11 m, mean height 14.8 m, 448 buildings.
- The region was then removed.
- It shows the grid → organic geometry works. It is not a natural result.

**Previous hard boundary (Test J):** no inner coverage drop on 23 edges (ORIGIN-01 found the same).

## 10. Determinism

- Same seed, origin, library version (`urban-dna-library/1`) and steps give identical growth, Local DNA and geometry (6202 replay).
- Instance ids differ per seed and repeat per seed.
- Enlarging the library to 24 entries does not change a verified world: Manhattan-only with the library equals ORIGIN-01 with no DNA, on every signature (ORIGIN-03 Test E).
- Enabling Fez in the collection does change later growth regions. That is intended and versioned by the collection in the world state.

## 11. Tests and Unresolved Limits

| Test | Result |
|---|---|
| A Origin identity | PASS |
| B Inheritance | PASS (6202, 6201, 6203) |
| C Environmental adaptation | PASS |
| D Mutation | PASS (controlled: resolver; geometry) |
| E Boundary / order independence | PASS |
| F No false geometry blend | PASS: every region uses one strategy |
| G Stable history | PASS |
| H Supported profiles | PASS |
| I Real growth | 6202 and 6203 PASS, determinism PASS; **6201 FAIL: stall at step 6 (site)** |
| J Visual boundary | **FAIL (recorded):** no coverage drop, but at the 2 DNA-different edges the height steps more at the edge (6.0 m, 3.1 m) than inside (2.2 m, 1.3 m) |

**About the J failure:**
- Both are parent-child edges, and at the edge the child uses its parent's traits.
- The difference has opposite signs on the two edges (`c_-1_1` is taller than its parent at the edge), and `c_-5_-1` has only 208 buildings with 0.109 coverage there.
- So it is the generator's own height variation on small samples, not the DNA. The criterion was not changed.

**Limits:**
- The road strategy is per region (architecture limit, section 6).
- No natural mutation in 20 steps.
- No new canal or bridge rules; Venice not enabled in this slice.
- Adaptation changes parcel and building traits only, not grid spacing (changing spacing would break the inherited road ends).
- Browser network signatures differ by the known `axisDeg` rounding (excluded from the browser equality check).

## 12. Next Minimal Improvement (not started)

1. Let the next growth steps run west of `c_-7_-1` (Fez 0.494) to observe a natural grid → organic transition.
2. Add Venice to the collection as a compatibility test.
3. Human review.
