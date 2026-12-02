# WORLD-03 Venice Water-Land Growth

- **Task:** WORLD-03, 2026-11-08. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified (Node 16 of 16; browser 3 of 4, with 1 recorded FAIL, the same cause as in WORLD-02). **Pending human review.** Not committed.
- **Run it:** `/experiments/city-of-cities/index.html?world=growing&cities=veniceWaterNetwork`, or choose "Venice" in the City DNA selector.
- **Controls:** seed, City DNA, Grow one step, Auto grow, Pause, Reset, Top view, Axonometric view, and the new layer switches Terrain / Water / Roads / Buildings.

**WORLD-02 re-checked first:** `verify-world-02.mjs` Node 9 of 9. Its browser evidence was kept: it was backed up before this regression run and restored after.

## 1. Venice Reused, Not Rewritten

The original `canalStreetStrategy` (`seed-terrain/NetworkGenerator.js`, Venice overrides in `networkStrategies.js`) already has every Venice element:

| Element | Original rule |
|---|---|
| Canals | On water regions of at least 10,000 m², pulled to the centre of the water, ending at the middle of each water run on the chunk boundary |
| Quays | Streets 2 cells (8 m) inland along the shore, one tree per land body |
| Bridges | Candidates every 260 m along a canal, at most 70 m long |
| Inland lanes | The organic lane routine |
| Lots and buildings | `parcelRules` / `buildingRules`: narrow lots of 9 m along quays and lanes |

**What made it continuous:**
- Canal ends sit at the middle of each water run on the chunk edge.
- With one continuous terrain function, both sides of a shared edge see the same water runs, so a canal can continue by the rule itself. Nothing is forced to connect.
- Inland lanes reuse the organic routine, which since WORLD-02 starts from the parent's road entry.

## 2. The One Blocker, and the Minimal Fix

**Problem:** Venice's origin chunk generated fully, but Venice could not grow. Every front was refused: "canalStreet city: waterfront growth mode not implemented (G02c grows road-led cities only)" (`RoadGrowthFrontAdapter.candidates`).

**Fix:** in the growing world (continuous terrain) a canalStreet city grows from its road fronts like the others. Legacy worlds keep the refusal, so the six-city experiments are unchanged.

**Changed files in WORLD-03:**

| File | Change |
|---|---|
| `experiments/city-of-cities/RoadGrowthFrontAdapter.js` | 1 condition (canal cities in the growing world) |
| `experiments/city-of-cities/main.js` | Venice in the City DNA selector; Terrain / Water / Roads / Buildings switches; `layerSwitches()` lab hook |
| `scripts/verify-world-03.mjs` | New verifier; evidence `experiments/city-of-cities/evidence/world-03-venice-water-land.json` |

No generator was changed. No bridge or water simulation was added.

## 3. Real Runs (Venice only, 10 steps)

**Seed 6202:**
- Origin `c_-4_-4` (existing origin rule): 2,412 m of canals, 707 buildings.
- 10 growths, no stall: `c_-4_-3`, `c_-5_-4`, `c_-5_-3`, `c_-6_-3`, `c_-6_-4`, `c_-7_-3`, `c_-7_-4`, `c_-4_-2`, `c_-8_-4`, `c_-8_-3`.
- About 2.4 s per step.

**Fixed top camera over the step-10 world:**

| Step 0 | Step 1 | Step 5 | Step 10 |
|---|---|---|---|
| ![0](../../assets/screenshots/procedural-mini-world/world-03-venice-step00.png) | ![1](../../assets/screenshots/procedural-mini-world/world-03-venice-step01.png) | ![5](../../assets/screenshots/procedural-mini-world/world-03-venice-step05.png) | ![10](../../assets/screenshots/procedural-mini-world/world-03-venice-step10.png) |

**Canal across a chunk edge, and island fabric** (real captures, chosen from the run data):

| Canal crossing a shared edge | Island fabric | Same island, Buildings switched off (real click) |
|---|---|---|
| ![Seam](../../assets/screenshots/procedural-mini-world/world-03-venice-canal-seam.png) | ![Island](../../assets/screenshots/procedural-mini-world/world-03-venice-island.png) | ![No buildings](../../assets/screenshots/procedural-mini-world/world-03-venice-island-no-buildings.png) |

| Check | Seed 6202 | Seed 6201 |
|---|---|---|
| Growth to step 10 | 11 chunks, no stall | 11 chunks, no stall |
| Terrain seam (shared edges) | 14 edges, height step 0 m | 12 edges, 0 m |
| Water continuity | 12 edges with water: water level and shoreline identical on both sides | 10 edges with water: identical |
| Canals across edges (both sides have a canal end, within 8 m) | 15 of 21 canal ends on 12 edges | 9 of 10 on 10 edges |
| Roads from parent into child | 25 of 33 parent road ends (at least 1 on every growth) | 19 of 24 |
| Canals | 11 of 11 chunks, 17,592 m | 11 of 11, 14,229 m |
| Bridge candidates | 36 | 23 |
| Buildings | 6,780, centre on water 0, all inside their chunk | 6,178, on water 0 |
| Existing chunks | Unchanged to step 10 | Unchanged |
| Replay | Identical | (not run) |

**Where a canal does not continue:** the original rule decides, for example where the water on one side is a region under 10,000 m², which gets no canal. Water and shore stay continuous there.

**Where a parent road end does not continue:** the child's quay or lane does not reach that point, or a real canal separates it. No road is forced and no bridge is added.

## 4. Three Identities in One Architecture

Same World State, terrain coordinates, growth control and renderer. Original per-chunk metrics, medians:

| | Manhattan (WORLD-02) | Fez (WORLD-02) | Venice (this run) |
|---|---|---|---|
| Orientation concentration (1 = one orthogonal system) | 1.00 | 0.53 | 0.36 |
| Parcel frontage | 14 m | 9 m | 8 m |
| Mean building height | 37.6 m | 4.7 m | 8.9 m |
| Water network | none | none | canals in every chunk, bridges |

## 5. Browser Results

**Passed:**
- Steps 0, 1, 5 and 10 by real clicks: same chunks and the same terrain, water, block, parcel, building and ramp signatures as Node.
- Layer switch: a real click on Buildings hides them; Terrain, Water and Roads stay on.
- 0 browser errors.

**Recorded FAIL:** network signatures differ in 9 of 11 chunks at step 10.
- **Cause (manual diagnostic of the origin chunk):** every road point is identical; one derived field, an edge `axisDeg`, differs by 5.7 × 10⁻¹⁴° between Chrome 157 and Node 24.
- This is the same engine rounding found in WORLD-02. Venice has many more oblique edges, so it shows up in most chunks.
- **Not changed:** the signature rule (legacy saves would break). The check stays FAIL.

## 6. Not Done or Visible Problems

- **Canal artefact:** in large lakes, canals between boundary water runs can run one cell inside a chunk edge, a straight cyan line along the border (step 10, `c_-5_-3` / `c_-4_-3`). This comes from the original canal routing (paths may not use boundary cells). Not changed here.
- **Disconnected network:** Venice is several land bodies separated by canals. Each body has its own roads; bridges are candidates, not connections. No network-wide connectivity is claimed.
- **Grade:** roads steeper than 8 % remain, as in WORLD-01 and WORLD-02.
- **Not tested together:** Venice and Manhattan or Fez in one world.
- **Display:** old debug overlays (territory frames, chunk labels) remain.

## 7. Next (not started)

Human review.
