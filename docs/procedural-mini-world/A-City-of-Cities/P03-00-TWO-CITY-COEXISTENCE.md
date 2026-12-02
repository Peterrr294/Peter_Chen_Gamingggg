# P03-00 Lite Two-City Coexistence

- **Task:** P03-00 Lite, 2026-11-07. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified (Node and Chrome, 31 of 31). **Pending human review.** Not committed.
- **Question:** can Chicago and Fez grow independently in one continuous world with the existing engine, sharing the environment and seeing each other's roads, without merging?
- **Prerequisite:** P02-02a (one engine, two DNAs, deterministic) is verified and pending review. Object ids already carry the city id.

## 1. Changed Files

| File | Change |
|---|---|
| `experiments/p00b-road-front/roadGrowth.js` | Three optional hooks, all off by default (section 2) |
| `experiments/p03-two-city/world.js` | New, about 40 lines: shared environment, origins, round order, fabric per city |
| `experiments/p02-city-dna/dna.js` | World view `?world=1` on the existing page (overlay drawing, city colour, All / Chicago / Fez filter, conflict marks; inspector reused) |
| `scripts/verify-p03-two-city.mjs` | New verifier; evidence `experiments/p03-two-city/evidence/two-city.json` |

- **No new class, dependency or copied generator.**
- **Blocks and parcels** use the existing P01 generators per city.

## 2. Shared World Architecture

**World:** one environment object, the city instances, and the round order.

**City instance:** the engine's own city state:
- `cityId`, DNA, origin, nodes / edges (roads), `fronts`, `status`;
- `history`, its own storage grid.

**Engine hooks (optional; without them the engine behaves exactly as before):**

| Hook | Effect |
|---|---|
| `env` | `createCity` uses a given environment (one sampler for the world) |
| `avoidOrigins`, `minOriginSpacingM` | `chooseOrigin` skips sites too near existing origins |
| `otherCities()` | `evaluate` checks the other cities' committed roads with the same crossing and clearance rule. Read-only, no cross-city junction. A breach is refused as `crossCity: CrossCitySpatialConflict` |

**Shared spatial index:** the set of the cities' storage grids (same 1024 m cells), queried through `otherCities`. Each city keeps its own index of its own roads.

## 3. City Identity and Independent State

- **City ids:** `chicago` and `fez`.
- **Object ids:** block ids `blk:<city>:...` and parcel ids `prc:<city>:...` carry the city id; there are no duplicates across cities.
- **Lineage:** each parcel keeps `cityId`, `relatedRoadId`, `parentBlockId` and `createdAtStep`.
- **Buildings:** Pending (P02-01a).
- **Own random stream:** each city's random variation is keyed by its own city id.

## 4. Origin Rule

- Cities are placed in data order (`WORLD_CITIES = ['chicago', 'fez']`).
- **Chicago** takes the engine rule unchanged: the most level fully dry site on a 500 m lattice within 8 km.
- **Fez** takes the same rule among the sites at least **2,000 m** from Chicago's origin (design assumption).
- No preset coordinates; the result does not depend on chunk order.
- If no site qualifies, the city gets the status `initializationFailed` with the reason.

## 5. Alternating Growth

- **Round r:** Chicago step r, then Fez step r; 40 steps per city.
- A stalled city stays stalled, with its reason in its history. None stalled here.
- No new scheduler or score.

## 6. Three-Seed Results (40 steps per city)

| Seed | City | Origin | Distance | Length | Decisions | Conflicts | Root reach | Blocks / parcels | Status |
|---|---|---|---|---|---|---|---|---|---|
| 6201 | Chicago | (-5000, -4000) | 11,511 m | 6.51 km | 40 | 0 | 1 | 9 / 278 | growing |
| 6201 | Fez | (6500, -4500) | | 2.90 km | 40 | 0 | 1 | 10 / 142 | growing |
| 6202 | Chicago | (4000, -6000) | 3,905 m | 6.71 km | 40 | 0 | 1 | 7 / 158 | growing |
| 6202 | Fez | (1500, -3000) | | 2.90 km | 40 | 0 | 1 | 7 / 126 | growing |
| 6203 | Chicago | (3500, -2500) | 11,662 m | 6.67 km | 40 | 0 | 1 | 10 / 231 | growing |
| 6203 | Fez | (-2500, 7500) | | 2.85 km | 40 | 0 | 1 | 4 / 89 | growing |

- **Buildings:** Pending.
- **Distance:** the next qualified site is far from the first on every seed.
- **Grade and validity:** every city stays within 8 % (dense check), and its blocks and parcels are valid without overlap.
- **Distances, not results:** these origins and distances come from the two-city rule. They differ from P02-02a, where both profiles used the same origin.

## 7. Screenshots (`experiments/p02-city-dna/index.html?world=1&seed=6202&layer=terrain`)

Chicago is blue, Fez orange; origins are labelled; red dashed lines would mark CrossCitySpatialConflict (none in these runs).

| Seed 6201 | Seed 6202 | Seed 6203 |
|---|---|---|
| ![6201](../../assets/screenshots/procedural-mini-world/p03-00-world-6201-all.png) | ![6202](../../assets/screenshots/procedural-mini-world/p03-00-world-6202-all.png) | ![6203](../../assets/screenshots/procedural-mini-world/p03-00-world-6203-all.png) |

| Seed 6202, filter Fez, parcels | Inspector (real click on a Fez road, step 20) |
|---|---|
| ![Fez](../../assets/screenshots/procedural-mini-world/p03-00-world-6202-fez-parcels.png) | ![Inspector](../../assets/screenshots/procedural-mini-world/p03-00-world-inspector.png) |

## 8. Determinism and Regression

- **Determinism:** the whole world (both cities: roads, blocks, parcels, conflicts) is identical on a re-run; Chrome builds the same three worlds as Node.
- **Independence:** a city with no cross-city refusal is identical to the same city grown alone (6 of 6).
- **Single-city mode unchanged:** the six P02-02a runs reproduce every recorded metric after the engine change.
- **Earlier verifiers re-run:** see the result line in `NEXT_SESSION.md` for this task.
- **Legacy and terrain:** legacy code and terrain sampling are unchanged; no chunk takes part in any decision.

## 9. Cross-City Conflict

**Natural runs:**
- 0 conflicts on all three seeds. The cities are 3.9 to 11.7 km apart, and on seed 6202 water separates them.
- A probe (not part of the results) grew seed 6202 to 350 steps per city: still 0. Both cities densify locally rather than spreading toward each other.
- Contact was not forced.

**Controlled test (TEST ONLY):**
- A hand-placed obstacle road of another "city", 1,200 m long, 150 m east of the Chicago origin (seed 6202).
- 140 candidates refused as `CrossCitySpatialConflict` (the first at step 1: 63.9 m from the obstacle, under the 64 m clearance).
- The nearest Chicago road ends 102 m away; the obstacle is not moved; Chicago stays root-connected.
- Growth differs from the run without the obstacle.

**Space between the natural cities (checked):**
- no crossing, no shared node;
- centreline distance at least the smaller clearance;
- no parcel under the other city's road, no parcel overlap across cities.

## 10. Known Limitations

- **Spacing:** the 2,000 m minimum is a design assumption.
- **Origin order:** the first city always takes the best site.
- **Clearance:** a city uses its own clearance (0.4 × its segment length) against the other's roads, so the limit is asymmetric (Chicago 64 m, Fez 28 m).
- **Blocks:** blocks see only their own city's roads. This is safe here (checked: no parcel under the other city's roads), but a city growing inside another city's block is not prevented by the block stage.
- **Not built:** no cross-city junction, merging or competition (out of scope). Buildings and feedback are Pending.
- **Small sample:** three seeds, 40 steps; natural contact never happened, so conflict behaviour is shown only by the controlled test.

## 11. Next

1. Human review of P00b-01 to P03-00.
2. P02-01a buildings.
3. Only then city interaction (contact, junction rules).

Not started.
