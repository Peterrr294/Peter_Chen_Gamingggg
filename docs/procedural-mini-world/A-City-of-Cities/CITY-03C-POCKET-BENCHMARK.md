# CITY-03C Pocket Benchmark

Task CITY-03C, phases 1 and 6. Seed 6202. World: Manhattan origin (-5, 2) and Venice origin (-1, 0), both founded, then grown into Manhattan (-4, 2), Venice (-2, 0), Manhattan (-4, 1), (-3, 1) and (-2, 1). Base hash `9fcda722`. After the four pocket events: `ee7cfb71` (Node = Chrome).

Evidence: [benchmark-evidence.json](../../../experiments/city-03c/evidence/benchmark-evidence.json), produced by `scripts/evidence-city-03c.mjs`.

## Method

- **Window.** Every *complete* block whose centroid lies within r of the centre, with its parcels, buildings and the streets near it. The window is an analysis frame, never a geometry boundary.
- **Same function before and after.** `measure()` in `pocketMetrics.js` reads authoritative geometry only.
- **Street wall continuity.** Points every 1 m along every frontage line, probed 2.5 m inside the parcel; a hit means the point is inside a building of that parcel.
- **Attachment.** The share of buildings whose wall faces a building of another parcel within 1.2 m. The parcel generator keeps neighbouring parcels about 1 m apart (measured P50 0.97 m in Manhattan), so a literal shared wall is impossible without changing parcels. The threshold is that separation plus 0.2 m. The median nearest-neighbour gap is reported too.
- **Courtyards.** The GROWTH-02B measure (`courtyardOf`): an enclosed void inside the block of at least 100 m², with openings up to 5 m closed.
- **Waterfront.** Parcels with a shoreline edge, and how many of them have a building within 4 m of the water.

## Windows

| Window | Region | Centre / r | Blocks / parcels | Extent | Why chosen |
|---|---|---|---|---|---|
| A1 Manhattan core | c_-5_2 | (-5120, 2048) / 100 m | 3 / 55 | 228 × 133 m | founded core, highest intensity |
| A2 Manhattan outer ring | c_-4_2 | (-4490, 2134) / 110 m | 2 / 56 | 68 × 380 m | outer blocks that qualify for a perimeter court (intensity ≤ 0.5, closed parcel ring) |
| B Venice | c_-1_0 | (-1184, -49) / 110 m | 1 / 152 | 602 × 715 m | Venice block near the origin with the most canal-fronted parcels |
| C Transition | c_-3_1 | (-3072, 1024) / 100 m | 4 / 88 | 148 × 180 m | Manhattan region with Venice share w 0.47–0.76 (the CITY-03A transition) |

The hybrid sample C is supported: c_-3_1 is a committed CITY-03A transition region with a real influence field. It was not fabricated for this task.

## Baseline (Original Generator Output)

| Measure | A1 | A2 | B | C |
|---|---|---|---|---|
| Streets near the window (edges / junctions / dead ends) | 19 / 5 / 14 | 16 / 5 / 8 | 2 / 0 / 4 | 40 / 18 / 10 |
| Street width P50 | 12 m | 12 m | 6 m | 12 m |
| Block area P50 | 8,770 m² | 12,207 m² | 238,951 m² | 5,967 m² |
| Parcel area / frontage / depth P50 | 430 m² / 15 m / 31 m | 421 m² / 14 m / 31 m | 149 m² / 8 m / 19 m | 208 m² / 11 m / 24 m |
| Parcels without a building | 0 | 0 | 28 | 8 |
| Buildings | 55 | 56 | 124 | 80 |
| Coverage of parcel area | 0.769 | 0.794 | 0.494 | 0.695 |
| Height P10 / P50 / P90 | 90 / 93.6 / 104.4 m | 32.4 / 39.6 / 43.2 m | 6.6 / 9.9 / 13.2 m | 17 / 20.6 / 24.2 m |
| Street wall continuity | 0.941 | 0.920 | 0.724 | 0.812 |
| Attached share (gap P50) | 0.20 (1.5 m) | 0 (1.8 m) | 0.008 (1.8 m) | 0.075 (1.8 m) |
| Courtyards (area) | 0 | 2 (4,066 m²) | 0 | 2 (2,849 m²) |
| Waterfront parcels / built at water | 6 / 6 | 0 | 19 / 6 | 0 |

## Why Venice Is Sparse

Counts are for whole regions, from authoritative geometry:

| Region | Blocks | Block area P50 | Parcel area / block area | Parcel depth P50 | Parcels without building | Coverage | Water |
|---|---|---|---|---|---|---|---|
| Manhattan c_-5_2 | 94 | 10,178 m² | **0.82** | 30.9 m | 5 of 1,726 | 0.77 | 2.8 % |
| Venice c_-1_0 | 43 | 639 m² | **0.17** | 19.0 m | 136 of 863 | 0.52 | 16.4 % |
| Venice c_-2_0 | 29 | 364 m² | **0.15** | 19.7 m | 124 of 763 | 0.53 | 10.6 % |

1. **Parcelization is the main cause.** The Venice parcel generator places parcels only in a frontage strip about 19 m deep along streets and canals. 83–85 % of the block area has no parcel, so no building can exist there. Window B is one block of 0.24 km² whose interior is entirely unparcelled.
2. **The network is sparse.** Few streets give a few very large blocks next to many small slivers (the P50 of 639 m² hides this skew). Window B touches two street edges.
3. **Some parcels stay empty.** 136 of 863 parcels in c_-1_0 have no building.
4. **There was no Venice morphology policy.** GROWTH-02B (`morph`) exists only for Manhattan.
5. **Terrain is a minor factor.** Water is 16 % of the chunk; the empty interiors are dry land.

CITY-03C does **not** add parcels or fill interiors. The grammar works only on authoritative parcels; densifying Venice would mean inventing parcels. The dependency is recorded instead: Venice needs interior lanes (*calli*) and interior parcelization before its blocks can approach the reference density. See [limitations](./CITY-03C-VERIFICATION.md#limitations).

## After the Grammar (Same Windows, Same Function)

| Measure | A1 | A2 | B | C |
|---|---|---|---|---|
| Buildings | 55 → 61 | 56 → 64 | 124 → 124 | 80 → 87 |
| Coverage | 0.769 → 0.784 | 0.794 → **0.496** | 0.494 → 0.498 | 0.695 → 0.705 |
| Height P10 / P50 / P90 | 82.8 / 93.6 / 104.4 m | 32.4 / 36 / 43.2 m | 9.9 / 13.2 / 16.5 m | 17.1 / 24.1 / 27.6 m |
| Height std | 5.5 → 9.4 m | 4.2 → 5.0 m | 1.9 → 2.8 m | 3.7 → 3.6 m |
| Street wall continuity | 0.941 → 0.949 | 0.920 → 0.955 | 0.724 → 0.715 | 0.812 → 0.858 |
| Attached share (gap P50) | 0.20 → **1.0** (1.0 m) | 0 → **1.0** (1.1 m) | 0.008 → **0.871** (1.1 m) | 0.075 → **0.954** (1.0 m) |
| Courtyards (area) | 0 | 2 → 2 (4,066 → **12,170 m²**) | 0 | 2 → 2 (2,849 → 3,505 m²) |
| Built at water | 6 of 6 | — | 6 → **13** of 19 | — |
| Rules applied | street wall 49, + corner 12 | perimeter court 48, + corner 16 | street wall 102, waterfront 11, kept 11 | street wall 73, + corner 14 |

Reading the result:

- **A1:** Manhattan core heights are kept (P50 93.6 m). The street wall closes and every building now meets its neighbour across the parcel gap. Corner accents add height variance (std 5.5 → 9.4 m).
- **A2:** Both blocks become perimeter rings around one large court each (2,033 → 6,085 m² per block). GROWTH-02B already produced smaller courts here, so the change is a shallower 14 m ring with a larger void, not "courts where there were none". Coverage drops on purpose: the void is the court.
- **B:** 11 canal parcels become waterfront rows set back 1.5 m from the water; buildings at the water rise from 6 to 13 of 19. The other frontage parcels become attached 3–5 floor rows. 11 parcels kept their original building because the validator refused the grammar footprint ("Footprint leaves its authoritative parcel"). The empty interior stays empty.
- **C:** The same street-wall rule runs with parameters blended by the local Venice share (w 0.47–0.76). Heights sit between the two DNAs (P50 24.1 m).

## Captures

Seed 6202, the world above, 1440 × 1000 viewport, GPU Chrome (ANGLE / D3D11). Top-down pairs use an identical camera (`focus` at the window centre, span 460 m; 760 m for B). The oblique pairs use an identical City View orbit (yaw 28°, pitch −36°, distance 520 m; 620 m for B). The 3D material is the existing neutral greybox; court-ring buildings carry the existing courtyard tint.

| Window | Before | After | Rule overlay | Oblique | Close-up |
|---|---|---|---|---|---|
| A1 | ![A1 before](../../assets/screenshots/procedural-mini-world/city-03c-a1-core-topdown-before.png) | ![A1 after](../../assets/screenshots/procedural-mini-world/city-03c-a1-core-topdown-after.png) | ![A1 rules](../../assets/screenshots/procedural-mini-world/city-03c-a1-core-rules-debug.png) | — | — |
| A2 | ![A2 before](../../assets/screenshots/procedural-mini-world/city-03c-a2-court-topdown-before.png) | ![A2 after](../../assets/screenshots/procedural-mini-world/city-03c-a2-court-topdown-after.png) | ![A2 rules](../../assets/screenshots/procedural-mini-world/city-03c-a2-court-rules-debug.png) | ![A2 oblique before](../../assets/screenshots/procedural-mini-world/city-03c-a2-court-oblique-before.png) ![A2 oblique after](../../assets/screenshots/procedural-mini-world/city-03c-a2-court-oblique-after.png) | ![A2 explore](../../assets/screenshots/procedural-mini-world/city-03c-a2-court-explore-after.png) |
| B | ![B before](../../assets/screenshots/procedural-mini-world/city-03c-b-venice-topdown-before.png) | ![B after](../../assets/screenshots/procedural-mini-world/city-03c-b-venice-topdown-after.png) | ![B rules](../../assets/screenshots/procedural-mini-world/city-03c-b-venice-rules-debug.png) | ![B oblique before](../../assets/screenshots/procedural-mini-world/city-03c-b-venice-oblique-before.png) ![B oblique after](../../assets/screenshots/procedural-mini-world/city-03c-b-venice-oblique-after.png) | ![B explore](../../assets/screenshots/procedural-mini-world/city-03c-b-venice-explore-after.png) |
| C | ![C before](../../assets/screenshots/procedural-mini-world/city-03c-c-transition-topdown-before.png) | ![C after](../../assets/screenshots/procedural-mini-world/city-03c-c-transition-topdown-after.png) | ![C rules](../../assets/screenshots/procedural-mini-world/city-03c-c-transition-rules-debug.png) | — | — |

The clearest pair is the A2 oblique view: two filled blocks become perimeter rings around open courts. In plain top-down 2D the change is subtle, because both versions are attached footprints in the same colour. The rule overlay shows which rule made each footprint.
