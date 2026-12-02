# WORLD-02 Continuous Urban Growth (Manhattan and Fez)

- **Task:** WORLD-02, 2026-11-08. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified (Node 9 of 9; browser 2 of 3 with 1 recorded FAIL, section 5). **Pending human review.** Not committed.

**Run it:**
- Open `/experiments/city-of-cities/index.html?world=growing` (seed 6202; Manhattan and Fez by default).
- Panel "Growing world (WORLD-01 / 02)":
  - City DNA (Manhattan + Fez, Manhattan, Fez, Chicago; reloads);
  - Grow one step, Auto grow, Pause, Reset to the initial world;
  - Top view, Axonometric view.
- The world seed is in the same panel.

**WORLD-01 re-checked first:** `verify-world-01.mjs` passes 9 of 9 in Node (one Chicago world: 1 → 6 chunks, seams 0 m, replay identical).

## 1. How the World Grows (existing machinery, unchanged)

- **Origins:** Manhattan and Fez origins come from the existing origin rule (`OriginPlacement`). No chunk is forced.
  - Seed 6202: Manhattan `c_-4_0`, Fez `c_-1_-3`.
  - Seed 6201: Manhattan `c_-3_-2`, Fez `c_3_1`.
- **Growth step:**
  1. The existing scheduler bids per city (rate × best front score / (1 + chunks grown)).
  2. The winner grows one 1024 m chunk from a road front of its own chunks.
  3. Terrain is sampled from the one continuous world function.
  4. The original network strategy of that city builds the roads (`gridStrategy` for Manhattan, `organicStrategy` for Fez), continuing the parent's road ends.
  5. Ramps align the heights.
  6. Blocks, parcels and buildings follow.
- **Earlier chunks never change.**

## 2. The One Real Blocker Found, and the Minimal Fix

**Problem:** on seed 6202, Fez stopped growing after 4 chunks. All its fronts were refused: "no parent road joined a child road".

**Cause (traced in code):**
- `organicStrategy` started every new chunk's network at the chunk's terrain centre, then tried to reach the parent's road entry with least-cost paths.
- Where a river or a steep slope separated the entry from the centre, no path existed. The child had no road on the parent's side, and the city was cut at the chunk edge.

**Fix (growing world only; `growth.startAtEntry`, set when the world uses continuous terrain):**
- The organic network starts one cell inside the parent's road entry, so the parent road always continues into the new chunk; centres and lanes are then joined to it as before.
- One cell inside, because paths may not end on the chunk boundary.
- Without the option, the generator runs exactly as before (all legacy experiments).

**Result:** Fez joins every growth on both seeds (5 of 5 road ends); 0 join refusals remain.

**Changed files in WORLD-02:**

| File | Change |
|---|---|
| `experiments/seed-terrain/NetworkGenerator.js` | `organicStrategy`: optional start at the parent entry (6 lines) |
| `experiments/city-of-cities/WorldContext.js` | Passes `startAtEntry` in the growing world |
| `experiments/city-of-cities/main.js` | City DNA list (`?cities=`, default Manhattan + Fez) and a City DNA selector |
| `scripts/verify-world-02.mjs` | New verifier; evidence `experiments/city-of-cities/evidence/world-02-continuous-urban-growth.json` |
| `scripts/verify-world-01.mjs` | Its page URL now names `cities=chicagoGrid` (the default changed) |

## 3. Real Runs (seed 6202, 15 steps)

**Growth order** (steps 1-15):
- Manhattan: steps 1, 3, 5, 6, 7, 9, 11, 12, 14, 15;
- Fez: steps 2, 4, 8, 10, 13.
- Result: 17 chunks (Manhattan 11, Fez 6), no stall.

**Fixed top camera over the step-15 world** (the lowest Manhattan chunk is slightly cropped by the frame):

| Step 0 | Step 1 | Step 5 | Step 15 |
|---|---|---|---|
| ![0](../../assets/screenshots/procedural-mini-world/world-02-step00.png) | ![1](../../assets/screenshots/procedural-mini-world/world-02-step01.png) | ![5](../../assets/screenshots/procedural-mini-world/world-02-step05.png) | ![15](../../assets/screenshots/procedural-mini-world/world-02-step15.png) |

**Step 15, axonometric** (Manhattan blue frames, Fez orange):
![15 axo](../../assets/screenshots/procedural-mini-world/world-02-step15-axo.png)

**Checks (Node):**

| Check | Result |
|---|---|
| Initial world | 2 origins: Manhattan 135 roads / 1,318 buildings; Fez 55 roads / 487 buildings |
| Steps 1, 5, 15 | Each step adds one chunk next to the same city; no stall |
| Existing geometry | Every chunk keeps its signatures from the step it was added to step 15 |
| Terrain and water | 18 shared edges: height step 0 m, water mismatches 0 |
| Roads within a city | Manhattan 70 of 71 parent road ends continued (10 edges); Fez 5 of 5 (5 edges) |
| Buildings and parcels | 19,721 buildings and 21,742 parcels, all inside their own chunk (0 cross-chunk overlap) |
| Replay | Same seed, same 15 steps: identical chunks, signatures and history |
| Seed 6201 | 15 steps, 17 chunks (Manhattan 10 grown, Fez 5), no seam, earlier chunks stable |

The two cities did not touch by step 15 (0 shared edges between them), so no cross-city boundary was tested.

## 4. Manhattan and Fez: Identity After Growth

Medians over each city's chunks at step 15, using the original per-chunk metrics (`outputs.morph`):

| | Manhattan (11 chunks) | Fez (6 chunks) |
|---|---|---|
| Orientation concentration (1 = one orthogonal system) | 1.00 | 0.53 |
| Road density | 16.1 km/km² | 5.1 km/km² |
| Parcel frontage | 14 m | 9 m |
| Mean building height | 37.6 m | 4.7 m |
| Block area | 12,183 m² | 15,979 m² |

- **Manhattan** stays a continuous orthogonal grid with tall blocks across all its chunks.
- **Fez** stays organic: low-rise, narrow lots, lanes along the valleys.
- **Note:** Fez blocks are not smaller than Manhattan's, because Fez lanes are sparse on this terrain.

## 5. Browser Results

**Recorded FAIL: Chrome equals Node, except one derived value.**
- Steps 0, 1, 5 and 15 have the same chunks as Node.
- One network signature differs from step 1 on (`c_-4_1`).
- **Cause (traced, manual diagnostic):** every road point, block, parcel, building and ramp is identical. One derived field differs: the direction of edge 110, `axisDeg`, is 178.79999999999984° in Node 24.20 and 178.7999999999999° in Chrome 157. That is a 6 × 10⁻¹⁴° rounding difference between the two JavaScript engines, and it enters the legacy network signature.
- **Not fixed:** changing the signature rule would invalidate every saved legacy state. The check stays FAIL.

**Passed:**
- City DNA selection: a real select reloads with Manhattan only.
- 0 browser errors.

**Regression after the WORLD-02 changes:**
- `verify-world-01.mjs` (Node) 9 of 9;
- `verify-morph-growth.mjs` (G02b, includes legacy Fez growth) passed, Parts A and B.
- Its rewritten evidence differed only in timestamps, so the committed evidence and screenshots were restored.

## 6. Not Done

- **Roads steeper than 8 %** remain (measured in WORLD-01: 13 % of road length for Chicago). No grade layer on the legacy roads yet.
- **Untested:** Manhattan and Fez meeting (cross-city boundary). Venice and the other DNAs in this mode.
- **All urban:** every grown chunk is urban; there are no natural chunks.
- **Display:** old debug overlays (territory frames, chunk labels) are still drawn. The fixed top frame crops the lowest chunk slightly.
- **Speed:** about 5 to 8 s per step.

## 7. Next (not started)

Human review; then the grade and connectivity layer on the generated roads (R01).
