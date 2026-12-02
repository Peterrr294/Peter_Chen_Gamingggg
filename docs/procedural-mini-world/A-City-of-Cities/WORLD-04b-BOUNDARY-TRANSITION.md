# WORLD-04b Boundary Transition

- **Task:** WORLD-04b, 2026-11-09. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented and Verified (13 of 13 checks: Node, then the main entry in Chrome with real clicks). **Pending human review.** Not committed.
- **Run it:**
  - After: `/experiments/city-of-cities/index.html?world=growing` (transition on by default).
  - Before: the same URL plus `&transition=0&intercity=0`.
  - Seed 6202. Grow 29 steps to reach the validation boundary.

## 1. What Changed

| File | Change |
|---|---|
| `experiments/city-of-cities/BoundaryTransition.js` | **New, small layer** (pure data): edge conditions, band rules, band revisions |
| `experiments/seed-terrain/NetworkGenerator.js` | 1 optional hook before `finalize` (`options.growth.transition`); no effect without it |
| `experiments/city-of-cities/WorldContext.js` | `boundaryTransition` flag (opt-in, saved); stores edge conditions per chunk; freezes a chunk's neighbour sides at first generation; applies recorded band revisions; `reviseBands()` |
| `experiments/city-of-cities/WorldGrowthController.js` | After a commit, calls `reviseBands()` and returns the revised neighbours |
| `experiments/city-of-cities/main.js` | Growing world: transition and the existing G03c-02 inter-city planner on (`&transition=0`, `&intercity=0` turn them off); revised neighbours are re-rendered |
| `scripts/verify-world-04b.mjs` | New verifier; evidence `experiments/city-of-cities/evidence/world-04b-boundary-transition.json` |
| `scripts/verify-world-01/02/03/04.mjs` | URLs pinned to their original configuration (`&transition=0&intercity=0`) |

## 2. How the Transition Band Works

**Edge conditions.**
- Every generated chunk stores, per side, inside a 192 m band:
  - road density (km per km²);
  - building coverage;
  - mean building height.
- They are not part of any signature.

**Who blends.**
- **The newcomer.** A new chunk reads the edge conditions and road-end positions of the neighbours committed before it. They are frozen at first generation, so regeneration is deterministic.
- **The committed neighbour (band revision).** If a committed neighbour's band facing the newcomer is denser (by at least 15 %), it records one band revision and is regenerated.
- A revision changes only its band. It never removes a road, so its road-graph ids, and every recorded join, stay valid.

**Weights.**
- `a(d) = edgeBlend × (1 - smoothstep(d / 192 m))`, with `edgeBlend = 0.6`, so identity is kept: this is not a merge.
- Openness `O(d) = a(d) × (1 - neighbour / own)` only where the own side is denser.

**Fingers.**
- One coherent noise field in world coordinates (wavelength 160 m) decides where the edge opens.
- Open land therefore comes as fingers and patches crossing the band, never as a uniform strip.

**Roads (dense side).**
- **Natural termination.** An unjoined street end on that edge is cut back by a finger-driven length: mostly short, a few up to the band width, never past its first node. Street ends stagger instead of stopping on one line.
- **Downgrade.** Some band streets are narrowed (width × 0.6).
- **Removal.** The newcomer only: band segments may be removed where the fingers open, but never a bridge of the graph and never a parent entry.
- **Continuing streets.** A street end that meets a road end across the edge is never changed.
- **Joins into the neighbouring morphology.** These come from the existing G03c-02 planner, now on in the growing world. An organic newcomer takes at most 2 gates per edge, and only where terrain allows. Nothing is forced.

**Buildings.**
- Removed where the fingers open; their parcels stay as open land.
- Heights blend toward the neighbour's edge height: lower on the dense side, slightly higher on the sparse side.

**Public parameters (4, all spatial):**

| Parameter | Value | Spatial meaning |
|---|---|---|
| `bandWidthM` | 192 | Depth of the band |
| `edgeBlend` | 0.6 | Neighbour share at the edge |
| `fingerWavelengthM` | 160 | Size of the natural / urban fingers |
| `minContrast` | 0.15 | Density difference below which a side is left alone |

## 3. Validation Case (chosen by rule)

**Rule:** the first growth step whose new chunk shares an edge with another city's chunk, where one band's building coverage is at least twice the other's.

**Seed 6202, step 29:**
- Fez `c_-2_0` grows between Manhattan `c_-3_0` and `c_-2_1`.
- Dense side: `c_-3_0.maxX`.
- Before and after grow the same chunks up to this step.

**Dense side `c_-3_0.maxX`, before and after the band revision:**

| Check | Before (no transition) | After (transition band) |
|---|---|---|
| 1. Building coverage per strip, 0-64 / 64-128 / 128-192 / 192-384 m from the edge | 0.435 / 0.519 / 0.376 / 0.478 (full to the edge) | 0.159 / 0.457 / 0.376 / 0.478 (falls toward the edge, never to zero) |
| 2. Street-end distances to the edge | 13 of 15 ends at 0 m (one line) | 4, 21, 23, 27, 27, 35, 49, 65, 76, 82, 83, 88, 89, 168, 189 m (staggered) |
| 3. Buildings in the band | 294 | 196 |
| 4. Open share along the edge (32 m cells, 0-96 m) | 0.09 | 0.28; the Fez side stays fully natural (1.00) |
| 5. Built / open runs along the edge; longest open run | 4 / 3; 32 m | 6 / 6; 96 m (no new empty strip; the check fails at 256 m or more) |
| 6. Geometry farther than 192 m from the edge | | identical before and after the revision |

**World-level checks:**
- Every chunk regenerates to its stored signatures (32 chunks).
- Replay is identical, including the band revisions.
- Shared edges have a 0 m height step (37 edges).
- Every grown chunk still passes the network integrity gate.
- 12 steps revised 14 committed neighbour bands.

**Browser:** the boundary chunks equal Node. The network signature is excluded because of the known `axisDeg` rounding. "Before" differs from "after" in real output, not only on screen. There were 0 errors.

**Tuning (recorded):**
- The first version (`edgeBlend` 0.75, street ends cut up to 1.4 x the band) passed the first checks.
- Its close-up, however, showed the edge simply moved about 170 m inward, leaving a new empty strip.
- The blend and the cut length were reduced.
- Checks 1 and 5 were tightened (edge strip at least 20 % of inner coverage; no open run of 256 m or more along the edge). The first version would fail them.

| Before (no transition) | After (transition band) |
|---|---|
| ![Before](../../assets/screenshots/procedural-mini-world/world-04b-boundary-before.png) | ![After](../../assets/screenshots/procedural-mini-world/world-04b-boundary-after.png) |

| Close-up before (768 m) | Close-up after (768 m, the transition band) |
|---|---|
| ![Close-up before](../../assets/screenshots/procedural-mini-world/world-04b-transition-band-closeup-before.png) | ![Close-up after](../../assets/screenshots/procedural-mini-world/world-04b-transition-band-closeup.png) |

All four images are real captures from the main entry: seed 6202, growth step 29 by real clicks, same camera.

## 4. What Remained Unchanged

- City DNA rules and generators: grid, organic and canalStreet; blocks, parcels and buildings.
- Growth selection: the history to step 29 is identical with and without the transition.
- The terrain: shared edges have a 0 m height step.
- Committed geometry farther than 192 m from a revised edge, checked before and after the revision.
- Legacy worlds, and WORLD-01 to WORLD-04 verifiers: pinned to `&transition=0&intercity=0`; the transition is opt-in.

## 5. Known Limitations

- **No urban penetration into Fez at this boundary.**
  - The inter-city planner proposed 4 gates, and no Fez lane reached them.
  - **Correction (TWIN-01, 2026-11-10):** the earlier explanation (land steeper than the Fez road limit) was an unverified inference and is wrong. The gate cells measure 0.9 to 3.6 degrees against a 20 degree limit, and passable land links them to the Fez roads. The organic generator simply builds no lane toward them; the root cause is Pending verification ([TWIN-01](./TWIN-01-MANHATTAN-FEZ-SHOWCASE.md)).
  - Those proposals were dropped (`networkConflict`) and none was forced.
  - The sparse side therefore stays natural; it only changes building heights where it has buildings.
- **Street ends on revised (committed) chunks are only shortened and narrowed, never removed.**
  - Removal would renumber the road graph and break recorded joins.
  - Where a street end is not a single dead end (for example `c_-2_1.minZ`, 3 of its ends), that edge stays straighter.
- **No new roads are built inside the band.** Streets only continue across an edge where the existing gates join them.
- **Same-city edges are revised too** where density differs by at least 15 % (for example next to water). Each revision regenerates one chunk, about 3 s.
- **Only one case is verified:** seed 6202, step 29. Other seeds and other city pairs are not.
- **Parameters are not calibrated:** 192 m, 0.6, 160 m, 0.15.

## 6. Next (not started)

Human review.
