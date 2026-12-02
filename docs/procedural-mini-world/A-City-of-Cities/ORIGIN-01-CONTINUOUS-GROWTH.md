# ORIGIN-01 Origin-Driven Continuous Growth

- **Task:** ORIGIN-01, 2026-11-10. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified with 3 recorded FAILs (18 of 21 checks; section 8). **Pending human review.** Not committed.
- **Run it:**
  - `/experiments/city-of-cities/index.html?world=origin` (Manhattan, seed 6202).
  - `&city=fezOrganicCore` or `&city=veniceWaterNetwork` chooses the origin city.
  - The fallback baseline stays at `?world=growing` (WORLD-04 / 04b), unchanged.
- **Preflight:**
  - Git branch unchanged; nothing committed.
  - There is no WORLD-05 document in the repository; the latest WORLD note is WORLD-04b.

## 1. Real Causes of the Rectangular Hard Cuts

Measured on seed 6202 (Manhattan, 20 steps, WORLD-04 scheduler) and checked one by one:

| Suspected cause | Finding |
|---|---|
| 1. Chunk not generated | **Main cause of the black areas.** The world was only the committed city chunks; every other cell was empty background. The growth shape made it worse (below). |
| 2. Generated but not rendered | **Not a cause.** 21 of 21 committed chunks are rendered (browser check). |
| 3. Morphology switches at a chunk edge | **Only between two cities** (WORLD-04). With one city it does not happen: building coverage within 64 m of an inner edge is 0.388 vs 0.420 inside, and no inner edge drops below 25 %. |
| 4. Road ports not inherited | **Not at committed edges:** 178 road ends joined on 23 edges, 0 visual-only. **But it is the cause of the T / L shapes:** with the new order, the network integrity gate still refused 46 growth attempts near the origin because the grid generator left road pieces it could not link to the inherited roads. Those cells became permanent holes, and growth ran out along arms. |
| 5. Transition logic not called | It was called (WORLD-04b evidence). It only thins edges; it cannot fill an ungenerated cell. ORIGIN-01 does not use or change it. |
| Also: chunk side walls | The brown box sides drawn at every chunk edge made chunks read as separate blocks (render only). |

**Growth shape, WORLD-04 scheduler** (O = origin, numbers = growth step):

```
  .  O  4  . 10  .  . 19
 13  1  2  8  9 12 15 17      one arm along a grid line (steps 9, 12, 15, 17)
  . 11  3  5  6  .  .  .
 16 14  .  7  .  .  .  .
  . 18 20  .  .  .  .  .
```

## 2. What Changed

| File | Change |
|---|---|
| `experiments/city-of-cities/WorldContext.js` | `originGrowth` world flag (opt-in, saved); growth chunks pass `linkToEntries` |
| `experiments/city-of-cities/RoadGrowthFrontAdapter.js` | With `originGrowth`: each eligible candidate gets `originDistance` and `priority = score / (1 + distance in cells)` |
| `experiments/city-of-cities/WorldGrowthController.js` | Selection weight and the seeded weighted pick use `priority` when present (2 lines) |
| `experiments/seed-terrain/TunnelPlanner.js` | `planConnectivity(…, prefer)` (optional): the road piece holding an inherited road end is the main network, so other pieces link to the roads that continue the world. A piece with no legal link is not built (reason recorded); water-separated pieces are kept. |
| `experiments/seed-terrain/NetworkGenerator.js` | Passes the inherited road ends to `planConnectivity` when `linkToEntries` is set (1 line) |
| `experiments/city-of-cities/TerrainPreview.js` | **New, render only:** surrounding terrain preview |
| `experiments/city-of-cities/main.js` | `?world=origin&city=…`; Origin city selector; preview switch; no chunk side walls in this mode; `previewCells()` lab hook |
| `scripts/verify-origin-01.mjs` | New verifier; evidence `experiments/city-of-cities/evidence/origin-01-continuous-growth.json` |

**Reused unchanged:**
- the grid, organic and canal strategies;
- blocks, parcels and buildings;
- the continuous terrain function;
- road-front growth, ramps and the network integrity gate;
- chunk storage and the viewer.

Legacy calls (no flag, no `prefer`) behave exactly as before.

## 3. How the Origin Orders Growth

- Eligibility does not change: the existing score, refusals and the network integrity gate decide which cells are legal.
- Among legal cells, the seeded weighted pick (`-ln u / priority^k`) now uses `priority = score / (1 + d)`, where `d` is the distance to the city origin in cells.
- Near cells usually come first, but farther ones can still win. Distance never rejects a cell and never sets a density, so there is no radius and no termination rule.

**Result, seed 6202:**

| | WORLD-04 scheduler | Origin-driven |
|---|---|---|
| Mean distance of committed chunks to the origin | 3.00 cells | 2.28 cells |
| Farthest chunk | 6.08 cells | 4.12 cells |

```
 18 17 15  .  .  .  .  .
 19  .  6  5  .  .  .  .
 20  .  .  O  2  . 13  .
  .  .  7  1  4  9 11 12
  .  .  .  3 10 14  .  .
  .  . 16  8  .  .  .  .
```

**Holes that remain**, each with a recorded reason:
- the lake cell west of the origin: no road reaches the city root;
- the slope-barrier cell (mean slope 12.6° > 12°);
- cells whose grid pieces still cannot be linked: 33 orphan refusals in 20 steps.

They are real constraints of the existing rules, not filled to look compact.

## 4. Terrain On Demand

| Layer | What it is |
|---|---|
| Continuous terrain data | One world function (`p00b-road-front/environment.js`), sampled on demand |
| Generated terrain chunks | Only chunks that are generated: the origin and every committed growth chunk |
| Committed world | The chunk records in the World State (21 at step 20) |
| Rendered meshes | The 21 committed chunks, plus a **preview** of the 2 rings of uncommitted cells around them (77 cells at step 20, 24 at the origin) |

**The preview:**
- It is drawn from the same function at 16 m vertex spacing, with muted colours. It fades out by distance (vertex alpha), so there is no visible outer edge.
- It has no roads, parcels, buildings, chunk record or signature, and it is rebuilt after every step.
- A browser check proves that no preview cell overlaps a committed chunk, and that a real click on "Surrounding terrain (preview, not grown)" hides all of it.
- Beyond the preview is background: not generated.
- Nothing changes any real elevation.
- The first run faded by colour, and that left grey squares under the scene lights. That was replaced with an alpha fade.

## 5. How Roads and Morphology Are Inherited

- **Roads:** a new chunk starts from the parent's real road ends (road fronts), with the grid anchor inherited from the parent for Manhattan. Joins are recorded on the road graph.
- **Integrity:** the gate still requires every new chunk to reach the city root. On seed 6202, 0.96 of the road length reaches the root; the rest is water-separated.
- **New in ORIGIN-01:** generator pieces are linked to the inherited roads first.
- **Not built:** pieces that cannot legally join (a link would cross the grid, and no tunnel is valid). Seed 6202: `c_-4_-1` 228 m, `c_-5_-1` 3,241 m and 1,027 m, `c_-7_0` 457 m. Their land stays open.
- **Parcels and buildings:** these come from the original Manhattan rules on the generated roads.
- **Identity:** orientation concentration 1.00, frontage 14 m, mean height 37.8 m.

## 6. Results (Node; browser for steps)

| Step | Generated regions (chunks) | Notes |
|---|---|---|
| 0 | 1 | Origin `c_-4_0`, preview 24 cells |
| 1 | 2 | |
| 5 | 6 | |
| 10 | 11 | |
| 20 | 21 | 340 km roads, 1,512 blocks, 33,136 parcels, 30,466 buildings, 151 s |

| Check | Seed 6202 | Seed 6201 |
|---|---|---|
| Starts from one origin, no other core | yes | yes |
| Committed steps | 20 of 20 | **5, then stall** (see section 8) |
| Committed chunks unchanged | yes | yes |
| Terrain seam | 0 m on 23 edges | 0 m on 6 edges |
| Road ends joined / visual-only | 178 / 0 | 33 / 0 |
| Replay (same seed, 20 steps) | identical | |
| Browser equals Node (steps 0, 1, 5, 10, 20) | yes (network signature: known `axisDeg` rounding) | |

## 7. Real Browser Screenshots (seed 6202, Manhattan origin, real clicks)

Fixed top camera over cells (-9, -4) to (2, 5) for every step. Region counts are the committed chunks.

| Step 0 (1 region) | Step 1 (2) | Step 5 (6) |
|---|---|---|
| ![0](../../assets/screenshots/procedural-mini-world/origin-01-step00.png) | ![1](../../assets/screenshots/procedural-mini-world/origin-01-step01.png) | ![5](../../assets/screenshots/procedural-mini-world/origin-01-step05.png) |

| Step 10 (11) | Step 20 (21) | Growth frontier debug, step 20 (21) |
|---|---|---|
| ![10](../../assets/screenshots/procedural-mini-world/origin-01-step10.png) | ![20](../../assets/screenshots/procedural-mini-world/origin-01-step20.png) | ![Frontier](../../assets/screenshots/procedural-mini-world/origin-01-frontier-debug.png) |

| Committed world + terrain preview (21) | Committed world only, preview off (21) |
|---|---|
| ![Preview on](../../assets/screenshots/procedural-mini-world/origin-01-terrain-preview-on.png) | ![Preview off](../../assets/screenshots/procedural-mini-world/origin-01-terrain-preview-off.png) |

| Road continuity close-up (21) | Urban-to-nature close-up (21) |
|---|---|
| ![Roads](../../assets/screenshots/procedural-mini-world/origin-01-road-continuity.png) | ![Nature](../../assets/screenshots/procedural-mini-world/origin-01-urban-nature.png) |

## 8. Boundary Problems Still Present

- **Seed 6201 stalls after 5 steps (recorded FAIL).**
  - Every candidate around the origin is refused: grid pieces cut off by water, or parent roads that do not join.
  - The WORLD-04 scheduler stalls at the same step on this seed (checked), so this is the site, not the new order.
  - Nothing was added to reach 20 steps.
- **Manhattan is nearly all built (recorded FAIL of the city / nature mix check).**
  - Only 4 of 21 chunks are 5-95 % built (64 m cells). Nature appears only where water or steep slope is.
  - That is the original Manhattan rule; no density field was added.
- **The committed world still has chunk-aligned edges where growth has not reached.** The preview shows terrain beyond them, not city. Inner holes refused by the gate also stay as preview terrain.
- **Network signature differs in up to 3 of 21 chunks (recorded FAIL):** the known `axisDeg` rounding; every point is identical.
- Roads steeper than 8 % remain; grid pieces separated by water are not bridged.

## 9. Next (not started)

Human review.
