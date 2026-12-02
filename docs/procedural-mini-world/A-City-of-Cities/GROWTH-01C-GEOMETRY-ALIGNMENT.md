# GROWTH-01C Cross-Region Urban Geometry Alignment

- **Date:** 2026-11-18.
- **Question:** are the apparent discontinuities between growth regions real geometric errors, and if so, which stage causes them?
- **Companions:** [GROWTH-01C-VERIFICATION.md](./GROWTH-01C-VERIFICATION.md), [GROWTH-01C-REMAINING-MORPHOLOGY.md](./GROWTH-01C-REMAINING-MORPHOLOGY.md). Basis: [GROWTH-01B-NETWORK-REPAIR.md](./GROWTH-01B-NETWORK-REPAIR.md).
- **Not committed, not deployed.** GROWTH-02 not started.

## 1. Conditions and Baseline

- **Screenshot.** No screenshot was attached to the request.
- **Representative equivalent:**
  - seed 6202, Manhattan origin `c_-4_0`, `networkPolicy: 'g01b'`;
  - the east drag (-4096, 0) → (-2048, 0) gives the boundaries `c_-4_0 | c_-3_0 | c_-2_0` shown in the GROWTH-01B captures;
  - plus south, north and diagonal.
- **Coverage:** two more seeds (1009, 4242; east, south and diagonal drags), and a Venice case (HYBRID study cell, Venice DNA).
- **Baseline:**
  - `git status` saved in `experiments/directional-growth/evidence/growth-01c-git-status-baseline.txt` (571 entries; unrelated work kept);
  - `ParcelGenerator.js` SHA-256 before the change in `growth-01c-shared-files-before.txt`;
  - G01B hashes: east `a080c15b`, east + north `30afeb9e`.
- **Measurement:** `node scripts/measure-growth-01c.mjs <name> <networkPolicy> <geometryPolicy>`. Outputs: `growth-01c-measure-before.json` (G01B) and `growth-01c-measure-after.json` (G01B + G01C).

## 2. Is the Mismatch Geometric or Visual? (Phase 1)

| Question | Measured | Verdict |
| --- | --- | --- |
| Debug overlay offset from the rendered road? | The overlay, the vector roads and the cached region bitmap draw the same polylines in the same world → screen transform (the cache is 1 px = 1 m at the region origin). Page signatures = Node in every region (B1). | **No offset** |
| Adjacent regions with different road centreline positions? | Every paired port on every shared edge: **0.0 m** apart (3 seeds, 22 seam measurements on 20 distinct edges, 142 pairs). | **No** |
| Centrelines connected but with a different heading? | Heading change across the seam: **0.0°** for every pair (max 0.0). | **No** |
| Corridor widths or offsets inconsistent? | Block edges sit on the corridor edge: median 0.00–0.27 m, p90 ≤ 1.7 m (1 m block field, 0.3 m simplification). No block vertex inside a corridor. | **Consistent** |
| Parcels with another orientation reference? | Frontage axis = road axis, p90 **0°**, at seams and interiors. | **No** |
| Buildings in another frame? | Footprint axis follows frontage (GROWTH-01A: median 0.2°). | **No** |
| Tint difference between regions | A real one, but the page's 1.5 s "region arrived" fade. Captures are now taken after it ends. | **Rendering transient, not geometry** |

## 3. Cross-Region Street Alignment (Phase 2)

**How a region gets its grid** (`seed-terrain/NetworkGenerator.js`, `gridStrategy`):
- Only the origin draws an axis and a phase.
- Every growth region inherits its parent's grid. `MorphologicalGrowth` passes `parent.outputs.grid`, and the phase is re-anchored by world coordinates, so the world phase Φ = phase + origin · n is invariant.

**Measured world frames:** in every neighbouring pair of all three seeds, axis difference **0.00°**, phase difference **0.00 m** for both line families. So no region initialises an independent grid.

**Unpaired ports** (a street reaching an edge with no street on the other side): 2 in seed 6202 east-south-north, 4 in the diagonal run, 14 in seed 1009, 9 in seed 4242. Each street was followed along its own axis into the other region, using that region's grid-line land rule:

| Class | Count | Meaning |
| --- | --- | --- |
| Terrain at the seam: water or slope above the DNA limit within 16 m | 6 | The grid-line stub is shorter than `minStubLength` (16 m) and is dropped (rule) |
| Terrain before the next road: water or slope at 16–118 m | 23 | The piece between seam and obstacle meets no road, so the cleanup or link rules remove it (rule) |
| **Missing continuation** (open land to the next road) | **0** | — |

**Verdict.** Street terminations at seams are rule outcomes of the other region's terrain, not misalignment. No road was added; inventing one would violate the DNA land rule.

**G01B links** are intentionally non-straight continuations. Each ends on a road node or junction (degree ≥ 2 at both ends), and no road crosses another without a shared node (C3).

## 4. Road → Block → Parcel (Phase 3)

| Check | Result |
| --- | --- |
| Road-width subtraction | Correct: block edges on the corridor edge (section 2) |
| Independent block axes / origins | None: blocks are contours of one field built from the road corridors and terrain |
| Street-side offsets, winding | No vertex inside a corridor; lot orientation = road axis |
| **Per-region clipping** | **Confirmed root cause.** A region is generated alone, so a block that the region boundary clips ends at the boundary, not at a road, terrain or lot line. Where a street runs parallel to the boundary a few metres inside it, the clipped block is a strip, and the parcel step cuts it into lots 7–8 m deep (104–120 m², 15–23 m frontage): sliver lots whose rear line is the computation cell. |
| Narrow residual lots at seams | Seam band (≤ 60 m from a region edge) vs interior: up to 16× more lots under 6 m wide, almost all on the region edge (seed 4242: 49 vs 3). |

**Legitimate and not changed:**
- shallow or narrow lots caused by water, slope or a road;
- interior lots;
- lots on the boundary that keep at least half the DNA lot depth.

## 5. Repair: G01C Geometry Policy

**File:** `experiments/seed-terrain/ParcelGenerator.js` (shared, opt-in).

**Rule** (`PARCEL_G01C`: `edgeStripMinDepthRatio` 0.5, `edgeToleranceM` 2, `minEdgeRunM` 2):
- A lot is not subdivided when **all** of these hold:
  - its block is clipped by the region boundary;
  - at least 2 m of its outline lies on that boundary;
  - its depth is below 0.5 × the DNA lot depth (Manhattan 16 m, Venice 10 m).
- Its land stays **reserve**. The reason (depth, run on the boundary, threshold) is recorded in `parcels.residuals`.
- Deeper lots that end on the boundary are kept and flagged `regionEdgeRearM` (provisional, for later morphology).
- **Never:** no road is added, no region is translated or offset, and no other lot changes. Kept lots are identical to the legacy lots, with the same polygons and ids.

**Compatibility:**
- `withGeometryPolicy('G01C', fn)`, scoped and synchronous, like the G01B policies.
- `GrowthSession` takes `geometryPolicy: 'legacy' | 'g01c'` (class default `legacy`), independent of `networkPolicy`.
- The page uses `g01c` with `g01b`; `?geometry=legacy` restores G01B-only.
- The origin region is generated before any policy and is never regenerated.

### Before / after (G01B → G01B + G01C)

| World | Region | Edge strips reserved (area) | Shallow edge lots < 16 m | Narrow edge lots < 6 m | Buildings | Provisional lots flagged |
| --- | --- | --- | --- | --- | --- | --- |
| 6202 | `c_-2_0` | 27 (4,266 m²) | 27 → 0 | 15 → 0 | 1,217 → 1,193 | 33 |
| 6202 | `c_-3_0` | 19 (3,080 m²) | 19 → 0 | 8 → 1 | 1,656 → 1,638 | 118 |
| 6202 | `c_-4_-1` | 3 (516 m²) | 3 → 0 | 3 → 2 | 1,378 → 1,376 | 106 |
| 6202 | `c_-4_-2` | 48 (7,448 m²) | 48 → 0 | 23 → 0 | 1,501 → 1,455 | 58 |
| 6202 | `c_-3_1` (diagonal) | 24 (3,592 m²) | 24 → 0 | 12 → 0 | 1,630 → 1,608 | 106 |
| 6202 | `c_-4_1`, `c_-4_2` | 0 | 0 | 0 | unchanged | 54, 61 |
| 1009 | `c_1_-1` | 56 (10,714 m²) | 57 → 1 | 1 → 1 | 1,624 → 1,574 | 58 |
| 1009 | `c_1_0` | 45 (8,559 m²) | 45 → 0 | 1 → 0 | 1,322 → 1,280 | 63 |
| 1009 | `c_1_1` | 12 (2,240 m²) | 12 → 0 | 0 | 916 → 906 | 12 |
| 1009 | `c_2_0` | 1 (146 m²) | 1 → 0 | 1 → 0 | 1,599 → 1,598 | 158 |
| 4242 | `c_-3_2` | 49 (5,748 m²) | 49 → 0 | 49 → 0 | 1,277 → 1,233 | 11 |
| 4242 | `c_-4_2` | 43 (5,117 m²) | 43 → 0 | 43 → 0 | 1,227 → 1,184 | 11 |
| Venice study cell | — | 0 | — | — | 869 lots identical | 17 |

**Unchanged in every region:** roads, blocks and network signatures, the remaining lots, and the origin regions.

**Remaining edge lots** (5 narrow, 1 shallow) are not region-edge strips by this rule: they have under 2 m of outline on the boundary, or keep enough depth. They are left as legitimate and listed in the verification evidence.

**Hashes (Node = page):**

| | G01B | G01B + G01C |
| --- | --- | --- |
| east | `a080c15b` | `c004efb3` |
| east + north | `30afeb9e` | `34b559c6` |
| east + south + north | `010fdd5f` | `8db50cf7` |
| diagonal | `280531d6` | `95301364` |

## 6. Visual Evidence

All captures: seed 6202, Manhattan DNA, east drag (-4096, 0) → (-2048, 0), G01B. Each pair uses identical cameras: "before" is `?geometry=legacy`, "after" is G01C. The table also says which source geometry changed.

| View | Before | After | Source geometry changed |
| --- | --- | --- | --- |
| A · centrelines across `c_-4_0 \| c_-3_0 \| c_-2_0` (debug) | ![A before](../../assets/screenshots/procedural-mini-world/growth-01c-a-centrelines-before.png) | ![A after](../../assets/screenshots/procedural-mini-world/growth-01c-a-centrelines-after.png) | None (roads identical; 0.0 m, 0.0° at seams) |
| B · streets, blocks, lots at seam `c_-3_0 \| c_-2_0` (x = −2560) | ![B before](../../assets/screenshots/procedural-mini-world/growth-01c-b-seam-blocks-before.png) | ![B after](../../assets/screenshots/procedural-mini-world/growth-01c-b-seam-blocks-after.png) | The 7 m strip of `c_-2_0` between its road and the region boundary is reserve instead of sliver lots |
| C · frontier edge of `c_-3_0` (z = −512) | ![C before](../../assets/screenshots/procedural-mini-world/growth-01c-c-frontier-before.png) | ![C after](../../assets/screenshots/procedural-mini-world/growth-01c-c-frontier-after.png) | Lots cut by the open frontier are reserve |
| D · seam with `?debug=network` | ![D before](../../assets/screenshots/procedural-mini-world/growth-01c-d-debug-seam-before.png) | ![D after](../../assets/screenshots/procedural-mini-world/growth-01c-d-debug-seam-after.png) | Network unchanged |
| E · waterfront / irregular block in `c_-2_0` | ![E before](../../assets/screenshots/procedural-mini-world/growth-01c-e-waterfront-before.png) | ![E after](../../assets/screenshots/procedural-mini-world/growth-01c-e-waterfront-after.png) | Unchanged unless a lot is a region-edge strip |

## 7. Modified Files

**Shared module:** `experiments/seed-terrain/ParcelGenerator.js`. New:
- `PARCEL_G01C`;
- `withGeometryPolicy`;
- `regionEdgeRun`;
- the strip rule and the `regionEdgeRearM` flag (G01C only).

**GROWTH experiment:** `experiments/directional-growth/GrowthSession.js`, `growthWorker.js`, `main.js` (the `geometryPolicy` option and the page default).

**New scripts:** `scripts/measure-growth-01c.mjs`, `scripts/verify-growth-01c.mjs`.

**Untouched:**
- the G01B modules;
- the `BuildingGenerator`, blocks and networks;
- HYBRID, LAB and FINAL, and their evidence.

## 8. Root Causes Confirmed

1. **Region-edge strips (repaired by G01C).** Per-region clipping lets the computation cell form the rear of lots.
2. **Street ends at seams (not an error).** The other region's own land rule ends the line.
3. **Region tint (rendering transient).** The arrival fade.
4. **Repetitive footprints (missing morphology, GROWTH-02).** See [GROWTH-01C-REMAINING-MORPHOLOGY.md](./GROWTH-01C-REMAINING-MORPHOLOGY.md).

No cross-region street misalignment exists in any tested world.
