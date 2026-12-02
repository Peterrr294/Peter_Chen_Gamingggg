# WORLD-04 Final World Integration

- **Task:** WORLD-04, 2026-11-08. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified with recorded FAILs (35 of 38 checks pass; 3 recorded FAILs, section 6). **Pending human review.** Not committed.
- **Main entry (the only one for the final world):** `/experiments/city-of-cities/index.html?world=growing`
  - Manhattan + Fez + Venice, seed 6202.
  - Other parameters are optional: `cities=`, `worldSeed=`, `debug=1`, `integrity=0`.
- **Controls:**
  - World seed, City DNA, Grow one step, Auto grow, Pause, Reset, Top view, Axonometric view;
  - Terrain / Water / Roads / Buildings;
  - Debug overlays (off by default).

**Preflight:**
- WORLD-03 is really done: evidence `world-03-venice-water-land.json` and its screenshots exist from a real run.
- No blocker stopped growth.
- The one integration gap was road topology. Without a gate, Manhattan seed 6202 had 7 orphan road pieces (5.6 km): roads the original grid rule left unlinked, including 3.7 km of one grown chunk.

## 1. What Changed (minimal diff)

| File | Change |
|---|---|
| `experiments/city-of-cities/main.js` | Default City DNA = Manhattan + Fez + Venice; preset added; the growing world turns on the existing G02c-R1 network integrity gate (`&integrity=0` turns it off); one Debug switch hides or shows research folders, panels, legend, chunk labels and frames |
| `scripts/verify-world-04.mjs` | New verifier; evidence `experiments/city-of-cities/evidence/world-04-final-world.json` |
| `scripts/verify-world-01/02/03.mjs` | URL pinned to their original configuration (`cities=…&integrity=0`), so the old checks still test what they tested |

- No generator, growth rule or legacy baseline changed.
- No new module, scheduler or dependency.
- **The gate:** an existing, opt-in rule. A grown chunk is committed only if its roads reach the city root on the road graph and it adds no orphan road. A refused candidate is replaced by the next one, as usual.

## 2. Growth Loop (as run)

On each Grow:
1. A road front on the world boundary is chosen by the existing growth rules (`WorldGrowthController`, road-front adapter).
2. Terrain and water are sampled from one continuous world function.
3. The City DNA's original strategy builds roads (or canals), blocks, parcels and buildings: grid for Manhattan, organic for Fez, canalStreet for Venice.
4. The ramp, seam and integrity checks run, then the chunk is committed and the fronts updated.

Earlier chunks never change. Origins come from the existing origin rule; no city or chunk is fixed for a seed.

## 3. Results (Node; three cities, 20 steps)

**Each DNA alone (seed 6202, 5 steps):** Manhattan, Fez and Venice each grow 5 committed steps, no stall.

| | Seed 6202 | Seed 6201 | Seed 6203 |
|---|---|---|---|
| Committed growth steps | 20 of 20 | 20 of 20 | 20 of 20 |
| Terrain chunks | 23 (Manhattan 10, Fez 6, Venice 7) | 23 (6, 8, 9) | 23 (10, 8, 5) |
| Roads / blocks / parcels / buildings | 250 km / 1,059 / 26,487 / 23,517 | 167 km / 669 / 19,441 / 16,773 | 234 km / 1,001 / 25,366 / 22,405 |
| Terrain seam issues (shared edges) | 0 of 26 | 0 of 23 | 0 of 24 |
| Water seam issues | 0 (12 edges with water) | 0 (17) | 0 (13) |
| Canal ends that meet across edges | 7 of 8 | 8 of 10 | 1 of 2 |
| Visual-only road joins (ends meet, no graph join) | 0 of 134 | 0 of 57 | 0 of 99 |
| Grown chunks not reaching the city root / orphan roads | 0 / 0 m | 0 / 0 m | 0 / 0 m |
| Buildings: on water / outside chunk / overlap / duplicate | 0 / 0 / 0 m² / 0 | **2** / 0 / 0 / 0 | **1** / 0 / 0 / 0 |
| Earlier chunks unchanged | yes | yes | yes |
| Runtime (Node, 20 steps) | 110 s, median step 3.7 to 4.1 s, max 13 s | 106 s | 106 s |

**Replay (seed 6202):** identical chunks, signatures and history.

**Road reach:** share of road length that reaches its city root on the road graph.
- Seed 6202: Fez 1.00, Venice 1.00, Manhattan 0.996. The rest is 770 m inside the Manhattan origin chunk; the gate checks grown chunks, not the origin.
- Seeds 6201 and 6203: Manhattan 0.72 and 0.89. The unreached pieces are all classified `geographicWater`: whole road groups on land that water separates from the rest of the city. The existing rule records them as pending; no bridge is invented.
- Venice's road graph contains its bridge candidates (`bridge` class), so its islands count as reached through them.

**Three morphologies in one world state (seed 6202, medians per chunk):**

| | Manhattan | Fez | Venice |
|---|---|---|---|
| Orientation concentration (1 = one orthogonal system) | 1.00 | 0.53 | 0.43 |
| Parcel frontage | 14 m | 9 m | 8 m |
| Mean building height | 38.5 m | 4.7 m | 8.9 m |
| Block area | 12,198 m² | 19,527 m² | 500 m² |
| Canals | none | none | 12.3 km, 29 bridge candidates |

## 4. Real Screenshots (seed 6202, main entry, real clicks)

Same top camera and world coordinates for every step: cells (-8, -5) to (1, 3).

| Initial | Step 1 | Step 5 |
|---|---|---|
| ![0](../../assets/screenshots/procedural-mini-world/world-04-step00.png) | ![1](../../assets/screenshots/procedural-mini-world/world-04-step01.png) | ![5](../../assets/screenshots/procedural-mini-world/world-04-step05.png) |

| Step 10 | Step 20 | Step 20, axonometric |
|---|---|---|
| ![10](../../assets/screenshots/procedural-mini-world/world-04-step10.png) | ![20](../../assets/screenshots/procedural-mini-world/world-04-step20.png) | ![Axo](../../assets/screenshots/procedural-mini-world/world-04-step20-axo.png) |

| Terrain seam (`c_-1_-4` / `c_-1_-3`, 81 m relief on the edge, step 0 m; Roads and Buildings off) | Road seam (`c_-3_2` / `c_-2_2`, 13 ends joined on the graph) |
|---|---|
| ![Terrain](../../assets/screenshots/procedural-mini-world/world-04-terrain-seam.png) | ![Roads](../../assets/screenshots/procedural-mini-world/world-04-road-seam.png) |

| Venice water and land (`c_-4_-3`) | Shared world: Venice and Fez at their closest point (2 cells apart) |
|---|---|
| ![Venice](../../assets/screenshots/procedural-mini-world/world-04-venice-water-land.png) | ![Shared](../../assets/screenshots/procedural-mini-world/world-04-shared-world.png) |

## 5. Browser (main entry, real clicks)

**Passed:**
- Only the world controls show at start; the Debug switch shows the 9 research folders and hides them again.
- Reset, then Grow one step to step 20: same chunks and the same terrain, water, block, parcel, building and ramp signatures as Node at steps 0, 1, 5, 10 and 20.
- Layer switches: Roads and Buildings off, then on again.
- Reset returns the initial world; Auto grow, then Pause: the click reached the page after step 8 and growth stopped at step 8, equal to Node. (First run: FAIL. The check used a fixed window of steps 3 to 5 after the test sent the click, but the automated click reached the page only after step 8. The check now uses the step at which the page received the click; the requirement is still "stop after the current step".)
- 0 browser errors.

## 6. Recorded FAILs (not hidden)

1. **Buildings on water, seeds 6201 (2) and 6203 (1), all Manhattan.**
   - Each building centre lies 0.02 to 0.13 m below the water level, 1 to 5 m from land; most corners are on land.
   - Cause: the generator decides land and water on its 4 m terrain cells; the check samples the continuous function at the exact centre. This is a shoreline resolution issue, smaller than one cell.
   - Not fixed: building rules unchanged. The check stays at 0.
2. **Browser network signatures:** differ from Node in up to 11 of 23 chunks.
   - Same derived `axisDeg` rounding (about 6e-14°) as WORLD-02 / 03; every point, block, parcel and building is identical.
   - Not changed: the signature rule.

## 7. Known Limits

- **Cities do not meet within 20 steps:** no edge between two cities in any seed; the closest pair is 2 cells apart. Cross-city joins are untested in this world.
- **Water-separated roads:** Manhattan road groups cut off by water (seeds 6201 / 6203) are recorded, not connected.
- **Grade:** roads steeper than 8 % remain (as in WORLD-01 to 03).
- **Canals:** in large lakes some canals run along a chunk edge (original routing, WORLD-03).
- **Runtime:** about 3 to 4 s per step, up to 16 s when the gate refuses several candidates.
- **Display:** the research panel "Growth per city" still lists all six DNAs.

## 8. Run and Verify

- `node --max-old-space-size=8192 scripts/verify-world-04.mjs`: about 20 minutes. Do not edit sources while it runs.
- Regression run: `verify-world-03.mjs` with its pinned URL, 19 of 20 (same as WORLD-03: only the `axisDeg` FAIL). Its original evidence and screenshots were restored after the run.

## 9. Next (not started)

Human review.
