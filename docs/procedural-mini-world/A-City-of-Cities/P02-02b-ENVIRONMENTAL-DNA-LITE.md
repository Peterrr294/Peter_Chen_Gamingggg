# P02-02b Lite Environmental Behavioral DNA

- **Task:** P02-02b Lite, 2026-11-07. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified (Node and Chrome, 18 of 18). **Pending human review.** Not committed.
- **Question:** does a terrain-led DNA (Lisbon, exploratory hypothesis) respond differently to the same terrain, using only the existing parameters of the shared engine?
- **Prerequisite:** P02-02a (one engine; Chicago and Fez) is implemented and verified, still pending review.

## 1. Changed Files

| File | Change |
|---|---|
| `experiments/p02-city-dna/cityDNA.js` | One new profile `lisbon` (data only) |
| `experiments/p02-city-dna/dna.js` | New board `?board=cities` (all profiles × 3 seeds, layer buttons kept). Existing boards unchanged |
| `scripts/verify-p02-lisbon.mjs` | New verifier |
| `experiments/p02-city-dna/evidence/lisbon-lite.json` | Evidence record |

- **Generators unchanged:** road growth, junctions, blocks and parcels.
- **Legacy code unchanged.**
- **No new algorithm, class or dependency.**

## 2. Parameters (no new field)

**Lisbon profile (Hypothesis):**

| Field | Lisbon | Chicago | Fez | Note |
|---|---|---|---|---|
| terrainSensitivity | **1.0** | 0.4 | 0.9 | Terrain cost weight in the candidate score: `P × persistence - T × terrainCost + ...` |
| directionalPersistence | **0.5** | 0.9 | 0.1 | Moderately lower than the default 0.7 |
| segmentLengthM | **90** | 160 | 70 | Shorter than the default 120 m |
| branchingTendency | 0.4 | 0.5 | 0.9 | Engine default (no Lisbon hypothesis) |
| Parcel (frontage / depth / irregularity) | 15 m / 30 m / 0.2 | 20 / 40 / 0 | 9 / 18 / 0.4 | Generator defaults |

**Unsupported (not added):** roads following contours, curved roads, stairs and ramps. Candidates are straight segments.

**Shared hard constraints:** max grade 0.08, junctions on, minimum parcel 90 m², 40 decisions.

## 3. Nine Runs (40 decisions; same terrain, origin, root, random stream and constraints per seed)

| Seed | City | Length | Tip turn | Max sampled grade | Grade / water refusals | Committed terrain cost | Junctions / cycle rank | Blocks / parcels |
|---|---|---|---|---|---|---|---|---|
| 6201 | Chicago | 6.77 km | 4.0° | 0.079 | 564 / 216 | 0.382 | 17 / 12 | 12 / 300 |
| 6201 | Fez | 2.77 km | 25.9° | 0.076 | 309 / 0 | 0.395 | 14 / 10 | 10 / 179 |
| 6201 | Lisbon | 3.68 km | 22.2° | 0.070 | 445 / 44 | **0.279** | 10 / 5 | 5 / 130 |
| 6202 | Chicago | 6.58 km | 9.0° | 0.077 | 1,316 / 15 | 0.401 | 12 / 9 | 9 / 180 |
| 6202 | Fez | 2.97 km | 22.4° | 0.079 | 303 / 0 | 0.454 | 13 / 10 | 10 / 187 |
| 6202 | Lisbon | 3.66 km | 16.9° | 0.080 | 878 / 0 | **0.288** | 8 / 3 | 3 / 58 |
| 6203 | Chicago | 6.73 km | 10.0° | 0.077 | 1,057 / 125 | 0.379 | 17 / 8 | 8 / 210 |
| 6203 | Fez | 2.85 km | 17.5° | 0.079 | 98 / 0 | **0.315** | 14 / 9 | 9 / 165 |
| 6203 | Lisbon | 3.75 km | 23.5° | 0.076 | 696 / 0 | 0.324 | 14 / 8 | 8 / 102 |

**Column notes:**
- Tip turn: mean direction change at road tips.
- Committed terrain cost: mean of the chosen roads (grade relative to the limit, elevation change).
- Buildings: Pending (P02-01a).

**Every run:**
- every road reachable from the root;
- dense grade check: 0 violations;
- 0 crossings without a junction;
- all blocks and parcels valid, 0 overlaps;
- identical on a re-run.

**Chrome:** grows the same 9 cities. **No regression:** Chicago and Fez reproduce every P02-02a metric.

## 4. Terrain Sensitivity Alone (seed 6202, Lisbon DNA, T = 0 / 0.5 / 1)

**First split:** the runs split at step 1.
- Both runs see the same candidates with the same terrain cost. Only the score weight differs.
- T 0 picks `cand:1:front:0:tip:0`: terrain cost 0.39; score 1.137, which drops to 0.747 at T 1.
- T 1 picks `cand:1:front:1:tip:0`: terrain cost 0.325; score 1.127 at T 0, 0.802 at T 1.

**Over 40 decisions:**

| | T 0 | T 0.5 | T 1 |
|---|---|---|---|
| Committed terrain cost | 0.72 | 0.354 | 0.288 |
| Tip turn | 12.5° | 15.7° | 16.9° |

The parameter changes real scores and choices.

## 5. Behaviour Differences (hypotheses)

| Hypothesis | Seeds holding | Outcome |
|---|---|---|
| Lisbon meets fewer grade refusals than Chicago | 3 of 3 | Supported |
| Lisbon commits the lowest terrain cost of the three | 2 of 3 | **Not supported** |

On 6203, Fez is slightly lower (0.315 vs 0.324): its own terrain weight is 0.9, and its 70 m steps sample less slope.

**Observed:**
- Lisbon grows long, winding corridors with few loops (cycle rank 5 / 3 / 8). In this model, low persistence plus maximum terrain weight leads roads along easy ground rather than around blocks.
- Lisbon forms fewer blocks and parcels than Chicago and Fez on 6201 and 6202.
- None of this is calibrated against the real Lisbon.

## 6. Screenshots (`scripts/verify-p02-lisbon.mjs`; page `experiments/p02-city-dna/index.html?board=cities&layer=roads`)

3 cities × 3 seeds; each seed row shares one frame and scale; real clicks on the layer buttons. Buildings show "Pending".

**Roads:**
![Roads](../../assets/screenshots/procedural-mini-world/p02-02b-cities-roads.png)

**Terrain (elevation shading) and roads:**
![Terrain](../../assets/screenshots/procedural-mini-world/p02-02b-cities-terrain.png)

**Blocks and parcels:**
![Parcels](../../assets/screenshots/procedural-mini-world/p02-02b-cities-parcels.png)

## 7. Known Limitations

- **Small sample:** three seeds, 40 decisions.
- **Uncalibrated values:** profile values are hypotheses; segment length and terrain sensitivity were never swept across seeds.
- **Straight candidates only:** no contour-following or curved roads, so "hill city" behaviour can only appear as turns between straight segments.
- **Lower layers:** buildings and feedback Pending; parcel behaviour uses defaults for Lisbon.

## 8. Next

1. Human review of P00b-01 to P02-02b.
2. P02-01a parcel-based buildings.
3. A small sweep of segment length × terrain sensitivity (junctions on) before further city profiles.

Not started.
