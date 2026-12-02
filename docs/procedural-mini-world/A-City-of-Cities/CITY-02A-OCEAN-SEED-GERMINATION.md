# CITY-02A — Ocean Seed Germination: First Playable Vertical Slice

Status: stop condition met within the tested scope; pending human review. Not committed, pushed, merged or deployed. City fusion is **not** claimed by this milestone.

**Preview:** <http://127.0.0.1:4470/experiments/city-02a/index.html>.

**Raw evidence:**
- [Node evidence](../../../experiments/city-02a/evidence/genesis-evidence.json): 17/17;
- [browser](../../../experiments/city-02a/evidence/browser-verification.json): 9/9;
- [production](../../../experiments/city-02a/evidence/production-verification.json): 3/3;
- [event history](../../../experiments/city-02a/evidence/world-history.json).

## 1. Architectural investigation

**Where terrain comes from.** Every terrain read of the growing world goes through one function, `terrainOf(cell, continuousSeed)` in `growing-world/WorldGrowthController.js`. Its callers are:
- `WorldContext.probe` and `WorldContext.generateChunk`;
- `ExplorableWorld`;
- `MorphologicalGrowth.targetTerrain` (road growth).

`terrainOf` samples a module-private continuous environment, `point(x, z) → { elevation, water }`, on each cell's 4 m grid. The terrain layer key is an identity string, not a cache key.

**Terrain-dependent caches:**
- `world.probes` (per cell);
- `MorphologicalGrowth.terrainCache` and `entryCache`;
- the growth controller's candidate cache, which is off in the exploration session.

**Conclusion.** Local terrain creation can be isolated as a terrain *source*, a function of the World Seed and an ordered event list. It needs one opt-in seam in `terrainOf`, plus invalidating those caches for the cells an event touches. No other generator changes.

**The one shared change** (additive, 8 lines), in `growing-world/WorldGrowthController.js`: `withContinuousTerrain(source, fn)`. Inside the call, and only for the same seed, `terrainOf` samples `source.point` instead of the private environment. The terrain key gains the source key. Outside a scope the behaviour is unchanged: PLAY-01A, PLAY-01B and PLAY-01E hashes are unchanged, and CITY-01 world A replays to `6b657cc9`.

**The guard flags it.** PLAY-01B's byte-identity guard (280 protected sources) reports this file, so that suite is 27/28. The guard is not edited. Accepting the hook, and then refreshing the guard, is a review decision.

The file already carried unrelated uncommitted edits before this task; they are preserved.

## 2. Terrain Genesis model (`experiments/city-02a/genesis.js`, `CITY-02A/terrain-genesis/v1`)

`h(x, z) = seabed + (land − seabed) · M(x, z)`, with `M` = the maximum of the event masks; water ⇔ `h < 0`.

- **Seabed:** −7 m with gentle noise.
- **Land:** a 2.5 m plateau plus up to 3 m of relief.
- **Seabed and land relief** are world functions of the seed, the same for every event, so overlapping events join without steps.
- **Event mask:** 1 inside 75 % of a perturbed radius, a smooth coastal shelf beyond that, and **exactly 0 beyond the reach** (radius × 1.15).

| Property | How it holds | Evidence |
|---|---|---|
| Real terrain, not a reveal | The terrain the generators read is a function of the event list; there is no hidden map. Before any event, all 43,264 samples of the 13.3 km extent are water. | `ocean`, `emergence-real` |
| Bounded | The mask is 0 beyond the reach, checked on 120 directions; cells outside the footprint keep identical `terrainOf` height and water signatures. | `emergence-bounded` |
| Validated | An event is refused if its footprint contains a committed region, if any committed cell's 4 m samples would change, or if it creates almost no land. A germination must also give the seed's cell 25 % land. | `protect-committed`, `expand` |
| Reversible | Undo removes the event; the footprint returns to its exact previous signature. | `emergence-reversible` |
| Deterministic | The event id, terrain key and samples are functions of the World Seed and the event parameters. | `emergence-deterministic` |

**Public genesis parameters (4, spatial):** radius 880 m; coastline perturbation ±15 %; coastal shelf 25 % of the radius; land relief 3 m.

**Emergence event 1** (Manhattan seed at E −2,048 / N 0, id `aeeda753`): 1.715 km² of new land. Real terrain change of the cells the generators read:

| Cell | In footprint | Land before → after | `terrainOf` height signature |
|---|---|---|---|
| c_-2_0 | yes | 0.000 → 0.998 | `857774DA` → `E3805A59` |
| c_-3_0 | yes | 0.000 → 0.126 | `1541C88C` → `1CE4BA89` |
| c_-1_0 | yes | 0.000 → 0.228 | `337DA4EC` → `EAB3D662` |
| c_-4_0, c_0_0, c_-2_2 | no | 0 → 0 | unchanged |

![Ocean before the emergence event](../../assets/screenshots/procedural-mini-world/city-02a-emergence-before.png)

![After emergence event 1 (real terrain)](../../assets/screenshots/procedural-mini-world/city-02a-emergence-after.png)

On the map, the previous and new terrain states cross-fade for 1.2 s. Both images are authoritative states, rendered from the same function the generators read.

## 3. Ocean world, seeds and events (`experiments/city-02a/GenesisWorld.js`)

**World record** (`CITY-02A/ocean-world/v1`):
- one World Seed;
- the minimum separation (4,096 m, configurable for controlled tests);
- the study extent (cells −6…6);
- the 256 m tile size and the policy versions;
- an ordered history.

**History events:**

| Event | What it does |
|---|---|
| plant | A seed on open ocean. Validated: separation, extent, open ocean, one seed per DNA, available DNA. Nothing is generated. |
| emerge | The seed's germination: a Terrain Genesis event. |
| found | The city is generated on the emerged land by the existing pipeline (PLAY-01E `HybridSession`, G02A grid, G02B morphology, integrity gate). The founding region must be at least 25 % buildable with a dry seed point; Venice also needs waterfront. |
| expand | An outward emergence event beyond the city, placed at the far edge of a frontier cell so that it cannot reach a committed region. Then one region growth through the session's own `apply()`. |
| play | A player's Touch or Pull. |

Every event stores its parent and result hashes. Undo and replay re-execute the history.

**Available DNAs:** only Manhattan and Venice are offered. Any other DNA is refused ("not an available Urban DNA"). See the limits for the 3-seed target.

**Placement demonstration:**

| Attempt | Result |
|---|---|
| Venice 2,048 m from Manhattan | Refused: "Too close to the Manhattan seed: 2,048 m, 4,096 m required." |
| Diagonal, 3,818 m | Refused: true distance, not a cell index |
| Second Manhattan / Chicago / outside extent | Refused with their reasons |
| Venice at E 2,150 / N 0 (4,198 m) | Planted |

![Initial ocean](../../assets/screenshots/procedural-mini-world/city-02a-ocean-before.png)

![Rejected placement with reason](../../assets/screenshots/procedural-mini-world/city-02a-placement-debug.png)

![Two seeds on the ocean](../../assets/screenshots/procedural-mini-world/city-02a-seeds-after.png)

## 4. Terrain-to-building sequence and the second origin

| Event | Result (all validated: 0 crossings, every building valid incl. shoreline, every parcel fronts a street, no road point in deep water) | Hash |
|---|---|---|
| 1–2 plant Manhattan, Venice | two seeds | `58398f8b`, `580f52ba` |
| 3 emerge (Manhattan) | 1.715 km² of land | `f6d83826` |
| 4 found Manhattan, c_-2_0 | 158 streets, 86 blocks, 1,838 parcels, 1,836 buildings; region height signature = the emerged terrain (`E3805A59`) | `1769e024` |
| 5 emerge (Venice) | 1.825 km² of land; Manhattan unchanged | `a60b6de6` |
| 6 found Venice, c_2_0 | 37 streets, 1 canal, 9 blocks, 828 parcels, 682 buildings; independent origin with its own DNA | `c88a4022` |
| 7 expand Manhattan | 1.827 km² of frontier land, with c_-2_0's samples verified unchanged (`e86f5e8a`); then region c_-1_0: 143 streets, 1,525 buildings | `d584373f` |

The browser, a fresh Node world, the Node replay and the built page all reach `d584373f`. The browser history with a player Touch replays exactly in Node.

![Manhattan founded on its emerged land](../../assets/screenshots/procedural-mini-world/city-02a-founding-after.png)

![Two independent cities; Manhattan expanded; Growth Tiles](../../assets/screenshots/procedural-mini-world/city-02a-world-after.png)

## 5. Growth Tiles (256 m prototype)

World Cells (1,024 m) stay the computation unit. Growth Tiles are a derived, grid-aligned territory layer:

| Tile state | Definition |
|---|---|
| Urban | A tile holding a committed building, owned by the city with most buildings in it |
| Frontier | A land tile next to urban tiles |
| Encounter | A frontier tile adjacent to two cities |

Encounter tiles keep an explicit shared region instead of assigning a whole cell to one DNA.

Tiles are drawn as outlines and never clip roads, parcels, buildings or the shoreline. In the reference world there are 46 urban, 23 frontier and 0 encounter tiles: the cities are 4 km apart, so encounter logic has not started.

## 6. Performance (headless Chrome with a hardware GPU; Node 24.19; single runs)

| Measure | Value |
|---|---|
| Ocean map ready | 0.18 s (0.06 s worker) |
| Time to first actual land commit | 83 ms worker (10 ms Node); visible after 1.3 s, including the before/after fade |
| Urban generation: found Manhattan / Venice | 8.3 s / 2.0 s (worker) |
| Expansion (land + region) | 4.7 s |
| Frame interval while founding | p50 7.0 ms, p95 7.4 ms, max 111 ms; no long tasks |
| Undo / Node replay of 7 to 8 events | 14.1 s / 15.4 s (exact re-execution) |
| JS heap after the session | 30.2 MB; Node heap 229 MB after all evidence worlds |

One worker handles one request at a time; actions are disabled while one runs. No city is generated in parallel and no queue builds up.

## 7. Exact modified files

- **New, `experiments/city-02a/`:**
  - `genesis.js`, `GenesisWorld.js`, `worker.js`;
  - `main.js` (from the CITY-01 page with an ocean layer), `index.html`, `ocean.css`;
  - `evidence/`.
- **Changed (shared):** `experiments/growing-world/WorldGrowthController.js` — the opt-in scoped terrain source described in §1.
- **New scripts:** `scripts/evidence-city-02a.mjs`, `scripts/verify-city-02a-browser.mjs`, `scripts/verify-city-02a-production.mjs`.
- **New captures:** 8 files, `docs/assets/screenshots/procedural-mini-world/city-02a-*.png`.
- **Changed:**
  - `vite.config.js`: one input, `oceanSeeds`;
  - `FINAL-EXPERIMENT-LOG.md`, `NEXT_SESSION.md`;
  - `dist/`: regenerated.

## 8. Remaining blockers and limits

- **Shared file change.** One shared file changed; the PLAY-01B byte-identity guard flags it (27/28). This needs review approval before the guard's snapshot is refreshed.
- **Three-seed target blocked.**
  - Only Manhattan and Venice have a verified growing-world chain, and the engine keys a city by its DNA id, so at most two cities.
  - A third or fourth seed needs per-instance city ids (an interface change in `WorldContext`) and a third verified DNA.
- **Growth still steps by 1,024 m cells.** A founded region fills its whole cell when the island covers it, so the first city reads as a square block. Growth Tiles track territory but do not yet drive growth.
- **One genesis shape.** Emergence is the same for every DNA. Venice on a plain island coast is sparse (9 blocks).
- **Automatic expansion direction.** Expansion picks its direction automatically (most existing land, then away from other seeds). Seeds are removed only by Undo.
- **Slow undo.** Undo and replay re-execute the whole history (about 10–15 s for 7 events). Snapshots would be faster but were not needed for exactness.
- **Not started:** encounter, fusion and full-map completion.
- **Pending verification:** devices, long sessions and human acceptance.
