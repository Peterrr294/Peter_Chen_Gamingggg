# WORLD-01 Growing World Recovery

- **Task:** WORLD-01, 2026-11-08. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified (Node and Chrome, 13 of 13). **Pending human review.** Not committed.
- **Main line from now on:** this growing world. The P-Series stays as a research record.

**Run it:**
- Start the Vite server, then open `/experiments/city-of-cities/index.html?world=growing` (seed 6202, Chicago).
- Optional query: `worldSeed=6201`, `growCity=manhattanGrid`.
- Controls (panel "Growing world (WORLD-01)"): Grow one step, Auto grow (up to 30 steps), Pause (after the current step), Reset to the initial world, Top view, Axonometric view. The world seed field is in the same panel.

## 1. Baseline Chosen

The G-Series world viewer `experiments/city-of-cities` (G01 to G03c), in its road-front growth mode (G02c).

**It already had:**
- incremental chunk growth (one 1024 m chunk per step);
- chunk-by-chunk terrain loading and rendering;
- the original City DNA network strategies;
- the full blocks / parcels / buildings chain;
- road continuation across chunk edges (growth fronts from the parent's road ends);
- a seeded, replayable growth history.

Nothing was rebuilt.

## 2. What Blocked a Continuous Growing World, and the Minimal Fixes

| Blocker (found by running it) | Cause in code | Minimal fix |
|---|---|---|
| A one-city world could not grow | `WorldGrowthController.step` threw unless exactly six cities were placed | Require at least one city. Six-city worlds unchanged |
| A one-city world crashed after placement | `TerritoryModel` read every one of the 15 city pairs | Skip pairs whose city is not placed |
| Terrain seams of 3.5 to 7.5 m on every shared chunk edge (seed 6202, measured) | `terrainOf(cell)` builds each chunk from its own landform template | Optional continuous terrain: `terrainOf(cell, worldSeed)` samples one continuous world function on the same 4 m grid. Neighbours share their edge samples exactly. Default unchanged (`terrainSource: 'landform'`) |
| Seed 6201 stalled at step 1 after that change ("no road entry within 6 m of the target terrain") | `MorphologicalGrowth` still read the target ground from the landform template (2 calls) | Both calls use the world's terrain source |
| No growing-world entry or controls | (viewer) | `?world=growing`: one city, road fronts, 6 % baseline ramps, continuous terrain; six buttons that call existing functions (`growSteps`, `state.cancel`, `generate`, `fitOverview`) |

**Changed files:**

| File | Change |
|---|---|
| `experiments/city-of-cities/WorldGrowthController.js` | 1 line (city count check) |
| `experiments/city-of-cities/TerritoryModel.js` | 1 line (skip missing pairs) |
| `experiments/city-of-cities/WorldContext.js` | `terrainSource` option, kept in the saved state |
| `experiments/city-of-cities/MorphologicalGrowth.js` | 2 calls use the world's terrain source |
| `experiments/growing-world/WorldGrowthController.js` | `terrainOf` continuous option |
| `experiments/city-of-cities/main.js` | Growing-world mode and controls |
| `scripts/verify-world-01.mjs` | New verifier; evidence `experiments/city-of-cities/evidence/world-01-growing-world.json` |

No network, block, parcel or building generator changed.

## 3. Acceptance States (seed 6202, Chicago; real runs and real clicks)

**State A: initial world.**
- One chunk, `c_1_2`: 116 roads, 69 blocks, 2,205 parcels, 1,971 buildings.
- ![State A](../../assets/screenshots/procedural-mini-world/world-01-state-a-initial.png)

**State B: growth step 1** (click on Grow one step).
- `c_1_3` added next to `c_1_2`: 84 roads, 1,087 buildings.
- ![State B](../../assets/screenshots/procedural-mini-world/world-01-state-b-step1.png)

**State C: growth step 5.**
- Six connected chunks: `c_1_2`, `c_1_3`, `c_1_1`, `c_1_0`, `c_2_1`, `c_0_0`.
- ![State C](../../assets/screenshots/procedural-mini-world/world-01-state-c-step5.png)
- Top view: ![State C top](../../assets/screenshots/procedural-mini-world/world-01-state-c-step5-top.png)

**State C checks:**
- **Terrain seams:** 5 shared edges, height step 0 m.
- **Water continuity:** 0 water mismatches; rivers run across chunks.
- **Road continuity:** parent road ends continued into the new chunk on 34 of 35 ports (10/10, 9/9, 10/10, 4/4, 1/2).
- **Stability:** every earlier chunk keeps its signatures while the world grows.

**State D: reset and replay.**
- Reset returns to the one-chunk world.
- Growing 5 steps again gives the same chunks, signatures and history: in Node, and in Chrome by clicks.
- Chrome equals Node for States A, B and C.

**Auto grow and Pause (clicks):** the world grew to step 12 and stopped after the current step.

**Second seed (6201):** 5 steps, 6 chunks, no seam, 39 of 40 parent road ends continued, earlier chunks stable.

**Default six-city world:**
- Still places six origins on landform terrain.
- G-Series regression after the changes: `verify-morph-growth.mjs` (G02b) and `verify-city-growth.mjs` (G02) pass, Parts A and B.
- Their rewritten evidence differed only in timestamps, timings and two empty or new state keys, so the committed evidence files and screenshots were restored.

## 4. Is the Largest Terrain Mesh Pre-generated?

**No.**
- Terrain is computed for a chunk only when it is probed (origin search, growth scoring) or grown. A mesh is built only when the chunk is added.
- The initial world shows one chunk; each step adds one.
- The continuous terrain is a function, sampled per chunk on demand.

## 5. Which Original Functions Give the City Its Form

**Network:** `seed-terrain/NetworkGenerator.js`, `gridStrategy` (Chicago overrides in `networkStrategies.js`: 200 / 100 m spacing, 30 / 20 m widths, fixed cardinal axis).

**Continuation across chunks:**
- `MorphologicalGrowth` and `growthNetwork`: grid anchor and height centre from the parent;
- `RoadGrowthFrontAdapter`: growth fronts from the parent's road ends;
- `RoadRampPlanner`: grade ramps (6 % baseline).

**Fabric:** `generateBlocks`, `generateParcels`, `generateBuildings` (`seed-terrain`, DNA rules in `parcelRules.js`, `buildingRules.js`).

**DNA selection:** `matchCity` (City ID forced).

## 6. Remaining Problems

- **Road grade:**
  - On the continuous ground, 13 % of road length is steeper than 8 % (max 17.7 %, measured over 10 m runs; seed 6202, step 5).
  - The grid strategy only refuses slopes above 10°; the P-Series 8 % rule is not applied to these roads.
  - This is the R01 constraint layer, not done here.
- **Not every road end continues:** some parent road ends (1 of 35 here) have no continuation where the new chunk's grid is cut by terrain.
- **One city only:**
  - Other DNAs (Fez organic, Venice canals) are not yet tested in this mode.
  - `growCity=` accepts them, but Venice needs water at its origin, and the terrain function is not the landform template the placement was tuned for.
- **Landscape is fully urban:** every grown chunk is a city chunk. There is no natural, unbuilt chunk.
- **Old debug overlays:** territory frames and chunk labels are still drawn.
- **Speed:** a step takes about 6 to 8 s (full chunk generation).

## 7. Next (not started)

1. Human review.
2. R01: apply the 8 % grade and connectivity checks to the generated roads (trim or refuse single roads, not whole chunks).
3. Test a second DNA (Fez) in the growing world.
