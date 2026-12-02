# GROWTH-01D Geometry Evidence

- **Date:** 2026-11-18.
- **Policy:** `networkPolicy: 'g01b'`, `geometryPolicy: 'g01d'`.
- **Data:** `experiments/directional-growth/evidence/growth-01d-evidence.json` (`node --max-old-space-size=8192 scripts/evidence-growth-01d.mjs`) and `growth-01d-verification.json`.
- **Design:** [GROWTH-01D-SEAM-HEALING.md](./GROWTH-01D-SEAM-HEALING.md).

**Scope.** All numbers are measured on generated geometry. "Before" is the same world under G01C (fragments plus reserve strips); "after" is G01D.

## 1. Worlds

| World | Drags | Regions | DNA | Seams healed / none / refused | Final hash |
| --- | --- | --- | --- | --- | --- |
| 6202 | east, south, north | 7 | Manhattan | 6 / 0 / 0 | `7d60df5b` |
| 6202 | diagonal | 4 | Manhattan | 4 / 0 / 0 | `d0bbc2e6` |
| 1009 | east, south, diagonal | 7 | Manhattan | 7 / 1 / 0 | `43c5a52b` |
| 4242 | east, south, diagonal | 6 | Manhattan + one mixed Local DNA region (`c_-3_3`: Manhattan 0.87 / Venice 0.13) | 2 / 1 / 1 | `f89582b2` |

**Totals.** 17 distinct seams healed and 111 blocks completed. Two seed-6202 seams occur in both 6202 runs; counting them twice gives 19 seams and 133 blocks. Every healed seam passes all geometric checks (section 4).

## 2. Per Seam (Phase 7)

**Column meanings:**
- **Reserve before:** G01C region-edge reserve strips (count / m²) inside the replaced fragments.
- **Shallow before:** artificial seam lots under half the DNA lot depth (legacy-generated origin fragments).
- **Lots, buildable area, buildings, floor area:** before → after, inside the completed blocks only.

| Seed | Seam | Blocks | Reserve before | Shallow before | Lots | Buildable lot area m² | Buildings | Floor area m² | Max area diff | No street access | Seam ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 6202 | `c_-3_0 \| c_-2_0` | 12 | 23 / 3,830 | 0 | 305 → 317 | 119,378 → 124,109 | 274 → 288 | 873,396 → 954,839 | 0.25 % | 0 | 9,065 |
| 6202 | `c_-4_0 \| c_-3_0` | 11 | 0 / 0 | 0 | 303 → 281 | 113,805 → 113,716 | 273 → 258 | 1,135,043 → 1,058,257 | 0.15 % | 0 | 5,344 |
| 6202 | `c_-4_0 \| c_-4_1` | 3 | 0 / 0 | **23** | 73 → 87 | 21,583 → 34,543 | 68 → 82 | 200,575 → 291,046 | 0.81 % | 0 | 5,346 |
| 6202 | `c_-4_1 \| c_-4_2` | 1 | 0 / 0 | 0 | 19 → 28 | 7,081 → 10,305 | 16 → 25 | 48,991 → 79,008 | 0.51 % | 0 | 5,531 |
| 6202 | `c_-4_-1 \| c_-4_0` | 2 | 0 / 0 | 0 | 107 → 103 | 38,590 → 39,026 | 98 → 93 | 413,865 → 371,924 | 0.33 % | 0 | 4,879 |
| 6202 | `c_-4_-2 \| c_-4_-1` | 5 | 0 / 0 | 0 | 110 → 102 | 37,889 → 39,685 | 101 → 95 | 292,773 → 276,365 | 0.17 % | 0 | 5,152 |
| 6202 | `c_-3_0 \| c_-3_1` | 4 | 0 / 0 | 0 | 114 → 106 | 40,333 → 41,491 | 102 → 100 | 309,755 → 293,497 | 0.21 % | 0 | 7,195 |
| 6202 | `c_-4_1 \| c_-3_1` | 10 | 0 / 0 | 0 | 280 → 261 | 104,439 → 106,912 | 257 → 232 | 792,387 → 689,905 | 0.49 % | 0 | 1,892 |
| 1009 | `c_0_-1 \| c_1_-1` | 5 | 43 / 8,122 | 1 | 63 → 98 | 25,050 → 39,512 | 61 → 88 | 286,338 → 387,016 | 0.47 % | 0 | 6,845 |
| 1009 | `c_1_-1 \| c_2_-1` | 4 | 0 / 0 | 0 | 112 → 104 | 41,136 → 41,728 | 104 → 99 | 320,681 → 292,275 | 0.00 % | 0 | 4,282 |
| 1009 | `c_0_-1 \| c_0_0` | 12 | 0 / 0 | 0 | 336 → 312 | 124,871 → 125,126 | 313 → 292 | 1,703,096 → 1,648,111 | 0.07 % | 0 | 4,009 |
| 1009 | `c_0_0 \| c_1_0` | 4 | 43 / 8,258 | 0 | 57 → 93 | 22,984 → 37,753 | 55 → 86 | 194,115 → 288,189 | 0.29 % | 0 | 3,514 |
| 1009 | `c_1_-1 \| c_1_0` | 12 | 0 / 0 | 0 | 336 → 312 | 124,863 → 125,120 | 308 → 277 | 983,560 → 905,347 | 0.07 % | 0 | 2,037 |
| 1009 | `c_1_0 \| c_2_0` | 4 | 0 / 0 | 0 | 87 → 83 | 35,385 → 36,203 | 82 → 78 | 252,230 → 245,466 | 1.30 % | 0 | 3,980 |
| 1009 | `c_2_-1 \| c_2_0` | 3 | 0 / 0 | 0 | 102 → 97 | 39,531 → 39,582 | 98 → 93 | 296,994 → 275,550 | 0.35 % | 0 | 1,704 |
| 4242 | `c_-4_2 \| c_-3_2` | 1 | 0 / 0 | 0 | 14 → 25 | 6,231 → 10,801 | 14 → 22 | 45,576 → 65,002 | 1.11 % | 0 | 4,699 |
| 4242 | `c_-5_2 \| c_-4_2` | 4 | 0 / 0 | 0 | 136 → 128 | 45,882 → 50,353 | 127 → 115 | 401,265 → 349,445 | 0.14 % | 0 | 4,157 |

**Totals (distinct seams):**
- 109 artificial reserve strips (20,210 m²) and 24 artificial shallow lots replaced by subdivision of whole blocks.
- 0 geometrically invalid lots; 0 lots without street access.
- Nothing changed outside the completed blocks (section 4).

**Reading the table:**
- **Where strips or shallow lots existed,** buildable lot area rises inside the completed blocks, because the strips become lots: +4.0 % at `c_-3_0 | c_-2_0` (small strips across 12 blocks), and +57.7 % to +64.3 % on the 1009 seams and on 6202 `c_-4_0 | c_-4_1`.
- **Where the fragments were already fully subdivided,** completing the block gives fewer, regular lots (for example 303 → 281). The two half-subdivisions had produced extra remainder lots on each side of the edge.
- **Floor area changes** by −13 % to +61 %. Heights depend on "largest lot of the same block" and on each lot's own random stream, and both change when the block is subdivided as one. This is the generator's own rule applied to the real block, not a target.
- **Reserve left inside completed blocks** is all generator residue: land without real frontage (1,149 m²), frontage contact below the minimum (640 m²), disconnected lot parts (403 m²), under-minimum area (50 m²). None is a region-edge strip, so it stays unbuilt as legitimate.

## 3. What Was Not Stitched, and Why

| Case | Count | Reason (recorded per block or fragment) |
| --- | --- | --- |
| Corner blocks | 2–5 per seam | The block also reaches another region edge, so two regions cannot complete it |
| Fragments whose window block stays on one side | e.g. 2 on 1009 `c_1_0 \| c_1_1` | A road corridor, water or unbuildable land lies on the shared edge (a real boundary) |
| Fragment with no window block | 1 on 6202 `c_-4_0 \| c_-3_0` | Water or unbuildable land in the window |
| 1009 `c_1_0 \| c_1_1`, 4242 `c_-5_2 \| c_-5_3` | whole seam "none" | Only corner blocks and real boundaries on these edges |
| 4242 `c_-3_2 \| c_-3_3` | whole seam refused | Reproduction gate: `c_-3_3` has a mixed Local DNA whose parcel rule is not public |

**Remaining artificial strips** (not repaired, and not hidden):
- **Seed 4242:** the origin `c_-5_2` keeps 18 lots 8.5–9.3 m deep along its edge with `c_-5_3`. Their blocks are corner blocks (they also reach another region edge), so this pair cannot complete them.
- **Remedy:** completing a block across three or more regions. Not attempted.

**Seed 1009 G01C residual lot.** The one shallow lot that G01C left in `c_1_-1` lies in a completed block of the `c_0_-1 | c_1_-1` seam. It is replaced, so it was a true seam artifact.

**Remaining narrow or shallow edge lots after healing,** all legitimate, not seam strips:
- 6202: 2 origin lots (15.5 m deep, 7.1 m wide; 20.9 m deep, 4.7 m wide), and two grown-region lots 5.0–5.1 m wide but 23 m deep;
- 1009: 1 origin lot, 31.7 m deep and 5.5 m wide, facing an empty cell.

## 4. Geometric Checks per Healed Seam (`scripts/growth-01d-checks.mjs`)

Every healed seam of all four worlds (17 distinct seams): **all zero / pass.**

| Check | Result |
| --- | --- |
| Parcels outside the completed blocks | 0 |
| Buildings outside the completed blocks or their parcel | 0 |
| Buildings below the shoreline, parcels on water | 0 |
| Parcels without frontage, or with a frontage road missing from the committed networks | 0 |
| Frontage axis vs one of its frontage roads | ≤ 1° |
| Road centreline points inside a completed block | 0 |
| Building overlaps (new with new, new with kept) | 0 |
| Removed objects outside the replaced fragments | 0 |

## 5. Visual Evidence

All captures: seed 6202, Manhattan DNA, east drag (-4096, 0) → (-2048, 0), G01B. Pairs use identical cameras. Most use the temporary outline view (`?debug=seams`):
- blue: road centrelines;
- orange dashed: region blocks;
- green: completed seam blocks;
- thin dark: parcels;
- black: buildings.

**Artificial strip → completed block.** Shared edge `c_-3_0 | c_-2_0` (x = −2560).

![A before](../../assets/screenshots/procedural-mini-world/growth-01d-a-strip-before.png)

*Before (`?geometry=g01c`). The `c_-3_0` fragments stop at the edge; the 7 m G01C reserve strip of `c_-2_0` lies between them and the street.*

![A after](../../assets/screenshots/procedural-mini-world/growth-01d-a-strip-after.png)

*After (G01D). One completed block from street to street (green), subdivided once; corner lots and buildings span the former edge.*

**Completed blocks with parcels and buildings.**

![B before](../../assets/screenshots/procedural-mini-world/growth-01d-b-block-before.png)

*Before (`?geometry=g01c`).*

![B after](../../assets/screenshots/procedural-mini-world/growth-01d-b-block-after.png)

*After (G01D).*

**Frontage and building alignment, without overlay.**

![C after](../../assets/screenshots/procedural-mini-world/growth-01d-c-frontage-after.png)

*Lots of a completed block front both streets; buildings follow the frontage.*

**A real boundary that prevents stitching.** Near (−2662, −504), at the open north edge of `c_-3_0`.

![D before](../../assets/screenshots/procedural-mini-world/growth-01d-d-boundary-before.png)

*Before (`?geometry=g01c`).*

![D after](../../assets/screenshots/procedural-mini-world/growth-01d-d-boundary-after.png)

*After (G01D). The strips at the top belong to corner blocks reaching the frontier edge: they stay reserve. The completed block below crosses x = −2560.*

**Undo.**

![E before undo](../../assets/screenshots/procedural-mini-world/growth-01d-e-undo-before.png)

*Before undo: seams healed after the east drag.*

![E after undo](../../assets/screenshots/procedural-mini-world/growth-01d-e-undo-after.png)

*After undo: `c_-3_0` and `c_-2_0` are removed, so the view is empty. The `c_-4_0` seam correction (outside this view) is reverted too. The proof is the hash: the page and Node both give the initial state `53a1fe4b`.*

Captures wait 1.7 s, so no arrival tint is shown. Geometry claims rest on the measurements above, not on the pictures.
