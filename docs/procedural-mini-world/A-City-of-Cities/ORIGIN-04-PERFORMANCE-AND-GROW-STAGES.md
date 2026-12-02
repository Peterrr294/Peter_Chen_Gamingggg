# ORIGIN-04 Performance and Grow Stages

- **Task:** ORIGIN-04 performance pass, 2026-11-10. Branch `experiment/procedural-growing-world`.
- **Scope:** generation time and the Grow animation only. City morphology, DNA rules and world growth are unchanged.
- **Status:** Verified (performance and animation 9 of 9; ORIGIN-04 regression 24 of 26, the same 2 known FAILs, no new regression). **Pending human review.** Not committed.
- **Run it:** `/experiments/city-of-cities/index.html?world=origin&worldSeed=6202`. Origin city Manhattan; collection Manhattan + Fez (both defaults).
- **Verify:** `node --max-old-space-size=8192 scripts/verify-origin-04-perf.mjs`, about 4 minutes. Evidence: `experiments/city-of-cities/evidence/origin-04-perf.json`.

## 1. Starting Point

The three changes named in the brief were already in the working tree from the previous round and were checked, not rewritten:

| File | Change found |
|---|---|
| `experiments/seed-terrain/ParcelGenerator.js` | Candidate lots indexed by spatial bucket and then by block; the projection terms of each frontage segment computed once |
| `experiments/seed-terrain/BuildingView.js` | One merged building mesh, revealed by draw range (`update(…, { progressive })`, `reveal(fraction)`) |
| `experiments/city-of-cities/main.js` | A normal Grow plays the new region: terrain & water → roads → blocks → parcels → buildings; switch "Animate growth stages" |

## 2. Files Changed in This Pass

| File | Change |
|---|---|
| `experiments/city-of-cities/main.js` | Timing split per step: evaluate / generate / refresh (territory) / render / animation (animation separate, not in the step total); panel text; `revealState()` read-only lab hook; `&stageScale=` (test capture only: slows playback, never the geometry) |
| `scripts/verify-origin-04-perf.mjs` | New verifier |
| `experiments/city-of-cities/evidence/origin-04-perf-baseline-6202.json` | Fingerprint and timing measured with the original `ParcelGenerator.js` (Git HEAD) |

**Tried and reverted (no evidence of gain):**
- An exact bounding-box pruning of the lots evaluated per parcel sample. Results were identical, but there was no speed-up.
- Measured cause: each sample still needs about 7.9 of its 8.4 bucket lots, at 9.5 segments each, over about 876,000 samples per chunk.

## 3. Same World Before and After (seed 6202)

Run once with the original `ParcelGenerator.js` (Git HEAD) and once with the current file, using the same configuration.

**Identical:**
- the initial region and the first 5 steps;
- the growth order (`c_-4_1 c_-3_0 c_-4_2 c_-3_1 c_-4_-1`);
- every Local DNA;
- failed attempts (1 and 1);
- the terrain, water, road, block, parcel, building and ramp signatures.

## 4. Time (Node, seed 6202, first 5 steps, medians)

| | Before (HEAD parcels) | After (current) |
|---|---|---|
| Step (candidate evaluation + region generation) | 3.72 s | 2.85 to 3.05 s |
| Step + region refresh (territory) | 4.53 s | 3.64 to 3.85 s |
| Of the generation: urban layer (blocks, parcels, buildings) | | 2.7 s |
| Region refresh | 0.72 s | 0.66 to 0.75 s |
| 5-step sum | 22.5 s | 17.9 to 18.0 s |

- Ranges are repeated runs on this machine.
- The previous round reported 5.52 → 4.39 s on a slower run. This pass measured the current checkout.

**Browser, the same world** (real clicks, normal playback speed):

| Step | Evaluate | Generate | Refresh | Render | Animation (separate) | Step total |
|---|---|---|---|---|---|---|
| 1 | 1 ms | 2,442 ms | 644 ms | 170 ms | 1,280 ms | 3,257 ms |
| 2 | 1 ms | 2,549 ms | 614 ms | 176 ms | 899 ms | 3,339 ms |
| 3 (animation off) | 2,536 ms (one refused candidate generated first) | 2,625 ms | 611 ms | 166 ms | off | 5,938 ms |

**Still the slowest part:** region generation, about 2.6 s, almost all in the urban layer.
- Parcels: about 1.35 s. `lotNearest` and `lotsNear` take about 40 % of a parcel profile, because of the sample count.
- Buildings: about 0.8 s. Blocks: about 0.2 s.
- A refused candidate costs one more full generation in "evaluate" (step 3).
- A further real gain needs a different parcel assignment method (for example a distance transform). That is outside this pass.

## 5. Grow Stages (browser, real clicks)

| Check | Result |
|---|---|
| One Grow shows terrain & water → roads → blocks → parcels → buildings | PASS: in that order; no new roads or buildings in the terrain stage; no new buildings in the road stage |
| Existing city visible during playback | PASS: the parent region keeps roads and buildings visible at every stage |
| Buildings appear in batches from the parent road entries | PASS: first fifth 159 m from the entries on average, last fifth 920 m (same buildings, order only) |
| Continuous Grow, Pause during a building batch | PASS: the click reached the page after step 2 and growth stopped at step 2; every region fully shown |
| "Animate growth stages" off | PASS: no stage playback; the new region is fully shown when generated |
| Reset | PASS: back to the origin region |
| Browser regions equal Node | PASS (network signature: known `axisDeg` rounding) |
| Browser errors | none |

| Road stage (step 1) | Building stage, same step |
|---|---|
| ![Roads](../../assets/screenshots/procedural-mini-world/origin-04-perf-stage-roads.png) | ![Buildings](../../assets/screenshots/procedural-mini-world/origin-04-perf-stage-buildings.png) |

- Seed 6202, Manhattan origin, collection Manhattan + Fez, step 1 (`c_-4_1` from `c_-4_0`).
- The two images were captured with playback slowed ×6 (`&stageScale=6`) so the stages could be photographed. The geometry is the same.

## 6. ORIGIN-04 Regression (6202, 6201, 6203)

`scripts/verify-origin-04.mjs` (Node, then the browser with the Grow playback on): **24 of 26, identical to the ORIGIN-04 run.**

| Check | Result |
|---|---|
| A-I on 6202 and 6203, determinism, controlled tests, library E, browser equals Node, region click, no errors | PASS |
| J visual boundary, 6202 | FAIL, known (ORIGIN-04, section 11: height step at 2 DNA-different edges, generator variance) |
| I seed 6201 | FAIL, known: stalls at step 6, after 5 committed steps (every candidate refused by the network integrity gate or by unjoined parent roads; site) |
| New regressions | none |

## 7. Next (not started)

Human review.
