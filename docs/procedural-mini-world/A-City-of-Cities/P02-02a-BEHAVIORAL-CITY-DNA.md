# P02-02a Behavioral City DNA

- **Series:** P-Series. Task P02-02a, 2026-11-07.
- **Branch:** `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified for the layers that exist: road network, blocks, parcels (Node and Chrome, 21 of 21 correctness checks). **Pending human review.** Not committed.
- **Pending (not implemented, not faked):** buildings (P02-01a), feedback (P02-01b), and Tests 3 and 4. The page shows "Pending" for those layers.
- **Profiles:** Chicago and Fez are **exploratory hypotheses**, not calibrated models of the real cities.

## 1. Research Question

Can one road-first growth engine, given two different sets of behavioural parameters, produce measurably different urban morphology on the same terrain, without predefined networks, blocks or compositions?

**Prerequisite status:**

| Layer | Status | Evidence |
|---|---|---|
| Road growth, 8 % grade (P00b-01 / 01R) | Verified | `road-front-growth.json` 33 / 33 |
| Junctions, edge split (P00b-02b) | Verified | `junctions.json` 17 / 17, `junctions-browser.json` 8 / 8 |
| Blocks (P01-01a) | Verified | `urban-blocks.json` 18 / 18 |
| Parcels (P01-02a) | Verified | `frontage-parcels.json` 22 / 22 |
| Buildings (P02-01a) | **Pending** | not implemented |
| Feedback (P02-01b) | **Pending** | not implemented |

All verified layers are still pending human review.

## 2. Shared DNA Architecture

**Code** (`experiments/p02-city-dna/`):
- `cityDNA.js`: the contract, the two profiles, `growCity`, fabric metrics.
- `attribution.js`: factor isolation.
- `index.html` / `dna.js`: comparison page.
- `scripts/verify-p02-city-dna.mjs`: verifier.

**`BehavioralCityDNA` fields:**

| Group | Fields | Passed to | Status |
|---|---|---|---|
| network | `directionalPersistence`, `branchingTendency`, `segmentLengthM`, `terrainSensitivity` | P00b `createCity` / `growStep` | Implemented (existing engine parameters, unchanged meaning) |
| parcel | `preferredFrontageM`, `preferredDepthM`, `irregularity` | P01-02a `parcelLedger` / `generateParcels` | Implemented (existing generator parameters) |
| building | `preferredCoverageRatio`, `setbackPreference`, `heightVariation` | none | Pending |
| feedback | `developmentFeedbackStrength` | none | Pending |

- `localTurningPreference` was not added: the engine has no such parameter, and no new behaviour was invented for this task.

**Shared hard constraints and run conditions (`HARD`; a profile cannot set them):**
- max grade 0.08;
- junctions on;
- minimum parcel area 90 m²;
- 40 growth decisions.

`validateDNA` refuses hard-constraint keys, unknown fields and out-of-range values.

**One engine:**
- `growCity(dna, seed)` passes only numbers to the same four functions for every profile.
- A verifier check confirms:
  - no city name appears in any generator file;
  - `growCity` never branches on the profile;
  - 0 seed-specific overrides; 0 manual geometry.

**One random stream per seed:**
- The engine keys its random variation by (world seed, city id, step, candidate id).
- Both profiles use the same city id, so a paired run differs only by the DNA numbers.
- A first version used one city id per profile. That mixed two random streams into the comparison, and it was corrected before any result in this note.

## 3. Chicago Behavioural Hypothesis

**Intended behaviour:**
- direction kept;
- long straight runs;
- a stable direction system;
- larger, regular parcels.

## 4. Fez Behavioural Hypothesis

**Intended behaviour:**
- flexible local turns;
- short steps;
- dense branching;
- narrow, irregular parcels.

## 5. Actual Parameter Values

| Field | Chicago | Fez | Evidence |
|---|---|---|---|
| directionalPersistence | 0.9 | 0.1 | P00b-02a: P 0.9 gave the highest orthogonal coherence and the smallest tip turns (3 of 3 seeds); P 0.1 the largest tip turns |
| branchingTendency | 0.5 | 0.9 | P00b-02a: B 0.5 already gives loops; B 0.9 gave the most degree-4 nodes and the most compact extent |
| segmentLengthM | 160 | 70 | Hypothesis (not swept in P00b-02a) |
| terrainSensitivity | 0.4 | 0.9 | Hypothesis (not swept) |
| preferredFrontageM | 20 | 9 | Hypothesis |
| preferredDepthM | 40 | 18 | Hypothesis |
| irregularity | 0 | 0.4 | Hypothesis |

- P00b-02a was measured before junctions existed (P00b-02b), so even the P and B choices are only partly supported here.
- **Open question for review:** the legacy table (`parcelRules.js`, source TBD) lists Chicago lots as 7.6 m × 38 m (25 × 125 ft), narrow and deep. The brief asked for larger Chicago parcels, so 20 m × 40 m was used; the legacy value was not.

## 6. Six Controlled Runs (40 decisions each)

**Same in each pair (checked):** terrain samples, origin and root node, random stream, max grade, junction mode, decision budget.

| Seed | Profile | Roads | Length | Blocks | Parcels (conflict) | Max grade |
|---|---|---|---|---|---|---|
| 6201 | Chicago | 43 | 6.77 km | 12 | 300 (11) | 0.079 |
| 6201 | Fez | 45 | 2.77 km | 10 | 179 (7) | 0.076 |
| 6202 | Chicago | 41 | 6.58 km | 9 | 180 (4) | 0.077 |
| 6202 | Fez | 42 | 2.97 km | 10 | 187 (0) | 0.079 |
| 6203 | Chicago | 43 | 6.73 km | 8 | 210 (0) | 0.077 |
| 6203 | Fez | 43 | 2.85 km | 9 | 165 (4) | 0.079 |

**Correctness, all six runs:**
- every road reachable from the root;
- an independent dense grade check finds 0 violations;
- 0 crossings without a junction;
- every block and parcel valid;
- 0 parcel overlaps (scanline check);
- identical on a re-run.

## 7. Factor Isolation

- **Test 1, network DNA only** (both profiles with the neutral parcel parameters 15 m / 30 m / 0.2):
  - Parcel parameters do not change the network (6 of 6 runs identical to the full profiles).
  - Parcel frontage is then the same within 6 % (15.1 / 15.5, 14.8 / 15.7, 15.0 / 15.8 m), so the frontage difference in section 8 comes from the parcel DNA.
  - The network alone still makes Chicago parcels larger (447 / 262, 413 / 291, 441 / 339 m²): bigger blocks allow the full preferred depth. **The network DNA reaches the parcel layer through block size.**
- **Test 2, parcel DNA only** (same real block: seed 6202, neutral network, `76129B6E`, 89,832 m², created at step 28):

  | | Parcels | Median area | Unallocated | Refused candidates |
  |---|---|---|---|---|
  | Chicago parcel DNA | 87 | 791 m² | 26,286 m² | 0 |
  | Fez parcel DNA | 191 | 162 m² | 58,805 m² | 9 |

- **Test 3, building DNA only:** Pending (no buildings).
- **Test 4, feedback DNA only:** Pending (no feedback).

**One network parameter at a time** (Chicago base; each row switches one parameter to the Fez value; mean of 3 seeds):

| Run | Tip turn | Entropy | Orthogonal | Length | Junctions / km | Cycle rank |
|---|---|---|---|---|---|---|
| Chicago | 7.7° | 0.847 | 0.284 | 6.70 km | 2.29 | 9.7 |
| persistence → 0.1 | **23.7°** | 0.898 | 0.125 | 6.60 km | 2.07 | 8.3 |
| branching → 0.9 | 12.5° | **0.914** | 0.219 | 6.67 km | 2.35 | 9.7 |
| segment → 70 m | 7.8° | 0.851 | 0.371 | **2.89 km** | **5.31** | 8.7 |
| terrain sensitivity → 0.9 | **14.1°** | 0.890 | 0.180 | 6.51 km | 2.57 | 9.0 |
| Fez | 21.9° | 0.923 | 0.215 | 2.87 km | 4.78 | 9.7 |

- **Persistence** sets tip turning.
- **Branching** mostly raises direction entropy.
- **Segment length** sets length and extent. It alone doubles junctions per km, so junctions per km is not a fair density measure between the profiles.
- **Terrain sensitivity** also raises turning.
- No single parameter reproduces Fez; all four move the network.

## 8. Morphological Metrics: Hypotheses (Chicago / Fez per seed 6201; 6202; 6203)

| # | Hypothesis | Seeds holding | Outcome | Values |
|---|---|---|---|---|
| H1 | Chicago lower angular entropy | 3 of 3 | Supported | 0.79 / 0.89; 0.85 / 0.95; 0.90 / 0.92 |
| H2 | Chicago higher orthogonal coherence | 2 of 3 | **Not supported** | 0.51 / 0.26; 0.26 / 0.21; 0.09 / 0.18 |
| H3 | Chicago smaller tip turns | 3 of 3 | Supported | 4 / 26°; 9 / 22°; 10 / 18° |
| H4 | Chicago fewer junctions per decision | 1 of 3 | **Not supported** | 0.42 / 0.35; 0.30 / 0.32; 0.42 / 0.35 |
| H5 | Chicago larger blocks (median) | 3 of 3 | Supported | 21,195 / 2,943; 10,701 / 2,947; 19,854 / 3,552 m² |
| H6 | Chicago larger parcels, wider frontage | 3 of 3 | Supported | 757 / 152, 20.4 / 8.9 m; 622 / 155, 20.7 / 9.0 m; 745 / 156, 19.9 / 9.0 m |
| H7 | Fez parcels more irregular (1 - rectangularity) | 2 of 3 | **Not supported** | 0.11 / 0.18; 0.18 / 0.16; 0.14 / 0.17 |
| H8 | Same parcel parameters: frontage within 10 % | 3 of 3 | Supported | Test 1 |
| H9 | Network alone makes Chicago parcels larger | 3 of 3 | Supported | Test 1 |

**Also reported** (no direction claimed): cycle rank 12 / 10, 9 / 10, 8 / 9; dead ends 8 / 8, 4 / 5, 12 / 9.

A hypothesis that is not supported is recorded as a result, not a test failure.

## 9. Visual Comparison Boards (`experiments/p02-city-dna/index.html`; record `experiments/p02-city-dna/evidence/city-dna.json`)

**Board A: network morphology** (3 seeds × 2 profiles; each seed pair shares one frame; red junctions, orange dead ends, blue roads on a cycle):
![Board A](../../assets/screenshots/procedural-mini-world/p02-02a-board-a-network.png)

**Board B: urban fabric** (seed 6202; blocks and parcels; buildings Pending; full shared frame and a shared 660 × 540 m window):
![Board B](../../assets/screenshots/procedural-mini-world/p02-02a-board-b-fabric.png)

**Board C: parameter attribution** (parcel DNA on one real block; network one parameter at a time):
![Board C](../../assets/screenshots/procedural-mini-world/p02-02a-board-c-attribution.png)

**Board D: metrics** (six paired runs):
![Board D](../../assets/screenshots/procedural-mini-world/p02-02a-board-d-metrics.png)

**Board E: failure case** (section 12):
![Board E](../../assets/screenshots/procedural-mini-world/p02-02a-board-e-failure.png)

**Comparison page:**
- **Shared controls:** seed, growth step, layer.
- **Shared frame:** one world range and one scale for both sides.
- **Layers:** terrain, roads, junctions / cycles, blocks, parcels; buildings and intensity show "Pending".
- **Inspector:** the DNA, the road's growth step with the selected candidate's score and terms, the best feasible scores and the rejection reasons, or the parcel record.

| Seed 6202, parcels, step 40 | Seed 6202, junctions, step 20 (shared slider) | Inspector (real click on a Fez road) |
|---|---|---|
| ![Parcels](../../assets/screenshots/procedural-mini-world/p02-02a-compare-seed6202-parcels.png) | ![Step 20](../../assets/screenshots/procedural-mini-world/p02-02a-compare-seed6202-step20.png) | ![Inspector](../../assets/screenshots/procedural-mini-world/p02-02a-inspector.png) |

## 10. Environmental Responses

| Per 40 decisions | 6201 C / F | 6202 C / F | 6203 C / F |
|---|---|---|---|
| Grade refusals | 564 / 309 | 1,316 / 303 | 1,057 / 98 |
| Water refusals | 216 / 0 | 15 / 0 | 125 / 0 |
| Tip continued straight | 7 / 0 | 2 / 0 | 0 / 0 |
| Tip turn forced by a refused straight candidate | 1 / 2 | 4 / 1 | 3 / 0 |

- Long Chicago segments meet the grade limit and water much more often: the same terrain constrains Chicago much more than Fez.
- On seed 6203 no Chicago tip continued straight. The terrain overrode the persistence preference, which is why H2 fails there.

## 11. Seed Determinism

- Every run is identical on a re-run in Node.
- Chrome grows the same six cities (roads, blocks with steps, parcels with status and steps).
- Browser checks used real clicks on the seven layer buttons, the shared step slider and a road. 0 browser errors.

## 12. Failure Case

**What happened:** seed 6201, Chicago, grown on past the budget, **stalls at step 138**. "No feasible candidate among 204 from 46 fronts": grade 114, water 69, junction 14, clearance 6, invalid 1.

**The other profile:** Fez on the same terrain, with the same 138 decisions, is still growing (18 active fronts).

**Reading:** the long, terrain-insensitive Chicago behaviour runs into the coast and the slopes. It was not repaired by hand.

## 13. Architectural Interpretation

1. **One engine, two road organisations?**
   - Yes, measurably, for direction entropy and tip turning (3 of 3 seeds), and for length and extent.
   - Not for the orthogonal order (2 of 3) or for junctions per decision (not supported).
   - The Chicago runs are not grids: persistence keeps directions, but branches meet at mixed angles.
2. **From roads to blocks and parcels?**
   - Yes. Blocks follow the network (Chicago medians 3.6 to 7.2 times larger).
   - The network alone already changes parcel size through block size (H9).
   - Frontage comes from the parcel DNA (Test 1 and Test 2).
   - Buildings: Pending.
3. **Different responses to the same environment?**
   - Yes. Chicago meets 1.8 to 10.8 times more grade refusals and stalls on 6201 at step 138, where Fez does not.
4. **Which differences come from the DNA, and which from randomness or terrain?**
   - From the DNA: tip turning (persistence, terrain sensitivity), entropy (branching), length and junctions per km (segment length), parcel size and frontage (parcel DNA).
   - From terrain: the orthogonal order on 6203 and the junction counts.
   - From the random stream: an artefact of the first version, removed (section 2).
   - **Observed:** the numbers above. **Hypothesis:** that these differences resemble Chicago and Fez.
5. **Ready for four more cities?**
   - The contract and the engine are, technically (one engine, data-only profiles, validated fields).
   - The morphological range is not:
     - straight segments only;
     - no grid rule;
     - two of nine hypotheses fail on the network;
     - parcel irregularity barely differs;
     - no buildings;
     - no water-transport behaviour.

## 14. Known Limitations

- **Small sample:** three seeds, 40 decisions; an exploratory sample, not statistics.
- **Uncalibrated values:** profile values are hypotheses; segment length and terrain sensitivity were never swept.
- **Network expressiveness:** straight segments only, so no curved Fez lanes; persistence gives directional runs, not an orthogonal grid.
- **Irregularity measure:** rectangularity is computed on 0.5 m staircase polygons; irregularity moves cut positions only.
- **Inherited from P01-02a:** parcels stay in superseded blocks without re-subdivision; corner lots are shallow.
- **Pending:** buildings and feedback, so Tests 3 and 4 and the intensity layer are not done.

## 15. Next Research Recommendation

1. Human review of P00b-01 to P02-02a.
2. P02-01a parcel-based buildings (needed for the building DNA and Test 3).
3. A small sweep of segment length and terrain sensitivity with junctions on, so these two values can stop being pure hypotheses.
4. Only then consider more city DNAs.

Not started.
