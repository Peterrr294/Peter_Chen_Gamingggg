# FUSION-01 Report: Eliminate Origin-Owned Generation

Seed 6202. Manhattan origin (-5, 2), Venice origin (-1, 0). Pre-growth world: the CITY-03B nine-event actions, rebuilt as a FusionWorld (hash `21deb16a`). Target chunk: (-3, 1), which borders Manhattan (-3, 2) and Venice (-2, 1), with mean absolute influence 0.617 / 0.617.

## 1. Confirmed Root Cause

The user's exact screenshot world was not exported, so it cannot be reproduced. No Seed 6202 layout gives Venice 0.74 / Manhattan 0.19 at (-1, -1). The same failure class was reproduced on the recorded CITY-03B world. On identical copies, growth into (-3, 1) gave:

| Initiator | Result (CITY-03B world) |
|---|---|
| Manhattan | accepted; Manhattan network as base: 160 base streets kept, Venice streets only "adopted" |
| Venice | **refused**: "The 3 street(s) that lead here belong to land your city cannot reach: water already separates them from your city in c_-2_1" |

The outcome and the morphology both depended on the initiator. The initiator entered generation at these places:

| # | Where | What the initiator decided |
|---|---|---|
| 1 | `city-02d/InfluenceSession.js:91-99, 108-114` (`addGrowthChunk` wrapper, `policyFor`) | the hybrid policy's `primary` and `localDNA.engineDNA` |
| 2 | `city-of-cities/WorldContext.js:154-155, 376` (`generateChunk`, `growthNetwork`) | `matchCity({ override: engine })`: the whole base network strategy |
| 3 | `play-01e/HybridDNA.js:88-109` (`negotiateNetwork`) | the base graph; `keepAllBase` only when the primary is Manhattan; the other DNA can only be adopted |
| 4 | `play-01e/HybridDNA.js:183, 187-191` (`traitLevels`, `hybridUrban`) | the trait engine and the `cityMatch` of blocks, parcels and buildings |
| 5 | `city-of-cities/WorldContext.js:207, 211` (`addGrowthChunk`) | `urbanSeed` from the initiator's citySeed |
| 6 | `city-of-cities/MorphologicalGrowth.js:127-141` (`buildFront`) | entry ports from the initiator's parent edge only, its grid anchor, and the height centre of its core |
| 7 | `city-03b/FrontierWorld.js:102` (`genesisEvent`) | terrain genesis shaped by the initiator's DNA |
| 8 | `city-of-cities/NetworkIntegrity.js:217-228` (`integrityOfCandidate`) | the region must reach the **initiator's** root through the **initiator's** parent: the Venice refusal above |

**Adjacency was treated as the end.** The CITY-03B corridor planner stops at `already adjacent` (`city-03b/FrontierWorld.js:67`). After that, no step makes the two fabrics share a region; a chunk between them was simply one city's chunk.

**Displayed DNA weights.** The weights were used per position for parcel and building traits, and to choose which streets the initiator's base yields or adopts. The topology itself always started from the initiator's single-DNA strategy.

## 2. Change (Isolated, Versioned)

New `experiments/fusion-01/`. No shared or protected module was edited.

- **`FusionWorld.js`** (`FUSION-01/fusion-world/v1`, extends the CITY-03C PocketWorld). A grow request `{ city, gx, gy }` only checks that the initiator borders the target. `spatialPolicy(gx, gy)` resolves everything else and never reads the initiator:
  - absolute influences of all founded origins on 9 × 9 samples;
  - the **steward** (storage owner and access route): neighbouring cities ordered by mean absolute influence, tie by DNA id; the next is tried only if the validators refuse the first;
  - the Manhattan grid anchor from a committed Manhattan neighbour;
  - a world-seeded `urbanSeed`;
  - the height centre of the structurally dominant DNA;
  - other cities' road ends as gates (the existing `interCityPlan`).

  The initiator is stored only as `initiatedBy` in the event.
- **`fusionNetwork.js`** (`FUSION-01/shared-fusion/v1`). There is no primary. Both DNA networks are generated on the same terrain with the same boundary inputs. Every street is a candidate, kept by the **local share of its own DNA** at its position:
  - Manhattan primaries from share 0.15, secondaries 0.4, others 0.5;
  - Venice streets 0.5, canals 0.34;
  - 0.1 less for streets that continue a boundary port.

  The legal operations then make one graph, without interpolation or stitching two cities:
  - near-parallel duplicates: the locally weaker street leaves;
  - crossings: a junction at ≥ 35°, else the weaker street leaves;
  - short dry stitches;
  - pieces with no boundary access are dropped;
  - Venice lanes subdivide rectangular blocks as the Venice share grows.

  Parcels and buildings take per-position traits from the same shares.
- Validation, atomic refusal, undo and replay are the existing ones.
- The page `experiments/fusion-01/index.html` is the CITY-03C page with its worker on FusionWorld. There is no UI change; the History text now says "requested by X; generated from the spatial DNA field; stored by Y".

## 3. Decisive Experiment: Manhattan-Initiated vs Venice-Initiated

Two replays of the same pre-growth world; (-3, 1) grown once per initiator.

| | Manhattan request (A) | Venice request (B) |
|---|---|---|
| Accepted | yes | yes (refused before FUSION-01) |
| Steward (storage) | Manhattan | Manhattan |
| Terrain / water | `944606AE` / `DA6E17E0` | `944606AE` / `DA6E17E0` |
| Network / blocks | `4738B833` / `02D4B412` | `4738B833` / `02D4B412` |
| Parcels / buildings / ramps | `4CBA1D07` / `449B91E5` / `C8D300E4` | `4CBA1D07` / `449B91E5` / `C8D300E4` |
| World hash | `3dc20350` | `3dc20350` |
| Event id (metadata) | differs | differs |

Chrome reached the same hash from a Venice request in the page.

## 4. Controlled DNA Sensitivity (Same Chunk, Terrain, Boundary Roads, Seed)

The mixed cases use a share gradient of ±0.2 along the Manhattan → Venice axis around 0.25, 0.5 and 0.75.

| Case | Manhattan / Venice / lane km | Junctions | Blocks (area P50) | Parcels (frontage / depth P50) |
|---|---|---|---|---|
| A Manhattan-only | 17.9 / 0 / 0 | 64 | 96 (11,654 m²) | 1,762 (15 m / 30.9 m) |
| B Manhattan-dominant | 17.2 / 2.2 / 0.2 | 101 | 106 (7,080 m²) | 2,081 (13 m / 26.9 m) |
| C Balanced | 14.3 / 4.7 / 1.5 | 137 | 119 (5,768 m²) | 2,293 (11 m / 23.3 m) |
| D Venice-dominant | 5.1 / 7.0 / 1.5 | 104 | 67 (1,675 m²) | 1,532 (10 m / 21 m) |
| E Venice-only | 0 / 7.0 / 0 | 38 | 30 (355 m²) | 815 (8 m / 19 m) |

- All five road graphs, block sets and parcel sets differ.
- Block size, frontage and depth decrease monotonically from A to E.
- In C, Manhattan streets, Venice canal-side streets and Venice lanes meet at fused junctions.

![A](../../assets/screenshots/procedural-mini-world/fusion-01-dna-a-compare.png)
![B](../../assets/screenshots/procedural-mini-world/fusion-01-dna-b-compare.png)
![C](../../assets/screenshots/procedural-mini-world/fusion-01-dna-c-compare.png)
![D](../../assets/screenshots/procedural-mini-world/fusion-01-dna-d-compare.png)
![E](../../assets/screenshots/procedural-mini-world/fusion-01-dna-e-compare.png)

## 5. Intermediate Region and Full World

Chunk (-3, 1), requested by Venice in the page:

![before](../../assets/screenshots/procedural-mini-world/fusion-01-intermediate-before.png)
![after](../../assets/screenshots/procedural-mini-world/fusion-01-intermediate-after.png)
![oblique](../../assets/screenshots/procedural-mini-world/fusion-01-intermediate-oblique-after.png)

The full transition from Manhattan (-5, 2) to Venice (-1, 0):

![world](../../assets/screenshots/procedural-mini-world/fusion-01-world-after.png)

Details:
- **Connections.** The region joins Manhattan (-3, 2) through parent joins and Venice (-2, 1) through 6 cross-city port-identity joins. 8 inter-city connection records exist; none is invented.
- **Field continuity.** The geometric share differs by 0 on both shared edges.
- **Ownership is not morphology.** Venice-owned c_-2_1 contains 2.7 km of Manhattan streets, and Manhattan-owned c_-2_2 is mostly Venice fabric (8.5 km of Venice streets).

## Verification

| Suite | Result |
|---|---|
| Node evidence (`scripts/prepare-fusion-01-world.mjs`, then `scripts/evidence-fusion-01.mjs`) | 6/6 |
| Browser (`scripts/verify-fusion-01-browser.mjs`) | 3/3 |
| Replay / undo | Replay is exact (`3dc20350`); undo returns the pre-growth hash |
| Legacy | CITY-03C world `ee7cfb71` replays unchanged |
| Production build | passes |

Modified files:
- **New:**
  - `experiments/fusion-01/` (2 modules, 4 page files, evidence);
  - `scripts/prepare-fusion-01-world.mjs`, `scripts/evidence-fusion-01.mjs`, `scripts/verify-fusion-01-browser.mjs`;
  - 9 PNGs;
  - this report.
- **Modified:**
  - `vite.config.js` (input `fusion`);
  - the log and the handoff.

Nothing is committed, pushed or deployed.

## Remaining Blockers

1. **Steward is a single label.** It still selects the access route: the parent edge's ramp plan and the integrity root. Geometry no longer depends on the initiator. It can still depend on which neighbour city the field ranks first when both are equal; ties go to DNA id order.
2. **Structural DNA.** The dominant DNA keys block grid mode and the random streams. Traits and topology are per position.
3. **Terrain genesis** still uses one DNA's genesis event (now the steward's, which is spatial, not the initiator's). A blended genesis is not implemented.
4. **Cost.** Two full DNA generations per region: grow 11–14 s, replay of 11 events 93 s.
5. **Older worlds.** FUSION-01 applies to new FUSION-01 worlds only; earlier worlds replay under their own classes, as required.
6. The user's exact (-1, -1) world could not be reproduced because no export exists.
