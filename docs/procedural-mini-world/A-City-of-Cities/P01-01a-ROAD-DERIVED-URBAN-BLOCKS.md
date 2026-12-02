# P01-01a Road-Derived Urban Blocks

- **Series:** P-Series. Task P01-01a, 2026-11-04.
- **Branch:** `experiment/procedural-growing-world`.
- **Origin:** opened because the P01-02a parcel brief requires it. Its hard gate failed (P01-01a did not exist; only the P01-00 prototype did), and the user chose to do P01-01a first.
- **Status:** Implemented and Verified (Node and Chrome, 18 of 18). **Pending human review.** Not committed (with P00b-01 / 02a / 02b and P01-00).
- **Not done:** parcels (P01-02a, next).

## 1. Question

Can urban blocks be derived from the grown road graph as formal, validated, traceable records that follow the real growth history, with stored road widths, without a chunk, a template or an analysis-window edge deciding their shape?

## 2. What Was Added

**Road width on the road record** (`roadGrowth.js`):
- `RULES.roadWidthByOrderM = [12, 8]` m (order 0, order ≥ 1; the P01-00 assumption, now stored).
- Every committed road has `width`; split halves inherit.
- Road growth signatures do not include width: the P00b-02a 27 signatures and the P00b-02b checks (17 of 17) are unchanged.

**Formal block module** (`experiments/p01-road-to-plot/urbanBlocks.js`):
- **`deriveBlocks(graph, env)`:** the P01-00 extraction with the stored widths. Stable `blockId` = city + polygon rounded to 0.5 m (no chunk, step or order), full validation, overlap check.
- **`blockLedger(city)`:** blocks re-derived after every committed growth step. Each is recorded as created, superseded (with the step) or kept; faces that did not change are not re-derived. Committing a block means recording it in this ledger.

**Holes** (`blockContract.js`):
- Water or land enclosed by a block is a hole: area net of holes; hole boundaries counted.
- Same rule as the legacy code: holes run opposite to the outer ring.
- P01-00 is unchanged (9 of 9; identical areas).

## 3. Validity Suite (nine checks per block)

| Check | Rule |
|---|---|
| Simple polygon | ≥ 3 vertices, no self-intersection (with holes) |
| Minimum area | ≥ 100 m² (legacy rule), net of holes |
| Enclosed by roads and water | No boundary point from the analysis-window edge |
| Frontage on real roads | Every frontage road id exists in the graph |
| Frontage accounts for the boundary | Road frontage + water boundary = traced boundary within 2 % |
| Inside its face | Every vertex inside the centreline face (≤ 1 m raster tolerance) |
| Clear of road bands | Every vertex at least ½ stored width from every road centreline (≤ 1 m tolerance) |
| Dry land | 10 m samples inside (outside holes): no water beyond 2 m from a traced shore. Samples within 2 m are reported as shoreline resolution (1 m raster, 4 m terrain grid) |
| No overlap | Blocks pairwise disjoint |

## 4. Results

**Real growth:** P00b with junctions, default parameters, 40 decisions.

| | 6201 | 6202 | 6203 |
|---|---|---|---|
| Graph cycles = planar faces | 7 = 7 | 6 = 6 | 6 = 6 |
| Valid blocks (all nine checks) | 7 | 6 | 6 |
| Areas (m²) | 4,602 – 140,702 | 5,636 – 40,192 | 2,806 – 26,563 |
| Overlaps | 0 | 0 | 0 |
| Refused regions | none | one 0.14 m² raster sliver | none |
| Closest road band | -0.002 m | -0.006 m | -0.002 m |
| Ledger events (step: + created / - superseded) | 17:+1 27:+1 35:+1 37:+2/-1 38:+1 39:+1 40:+1 | 10:+1 18:+1 28:+1 31:+2/-1 32:+2/-1 36:+1 | 14:+1 15:+2/-1 19:+1 28:+1 38:+1 39:+2/-1 |
| Blocks ever recorded | 8 | 8 | 8 |

**Ledger:**
- Every superseded block was entered by a road of that step (0 unexplained). A road growing through a block splits it into two; nothing else changes a block.
- Ids and steps are identical on a re-run.

**Frontage:** 37 / 34 / 26 frontage records, each with road id, length, order and width. Every block lists its source growth events.

**27-run matrix (junctions on):** faces = cycle rank in every run; **185 cycles → 185 valid blocks**, 0 overlaps. The 5 tree runs (rank 0) give 0 blocks.

**Controlled geometry fixtures (TEST ONLY):**

| Fixture | Result |
|---|---|
| Real tree | 0 blocks |
| Square loop | 1 block, 22,494 m² |
| Irregular loop | 1 block, 46,841 m², 20 vertices |
| Square loop moved across a 1024 m storage-cell edge | 1 valid block, same area |
| Water loop: square road loop around the first suitable lake near the seed 6202 origin (search rule in `blockFixtures.js`) | 1 valid block, 99,776 m² **net of the lake hole**; water boundary 1,560 m; water never counted as frontage; 0 wet samples away from the shore (8 within 2 m); a land island inside the lake was refused, "no street frontage" |

**Chrome and the page:**
- Chrome derives the same final block ids as Node on all three seeds.
- A real slider click shows the ledger state of that step.
- A real click on a block opens its record.
- 0 browser errors.

## 5. Evidence (`scripts/verify-p01-blocks.mjs`; record `experiments/p01-road-to-plot/evidence/urban-blocks.json`; page `experiments/p01-road-to-plot/blocks.html`)

Real P00b growth; colour = the growth step that closed the block (light = early, dark = late); roads at stored width.

| Seed 6201 | Seed 6202 | Seed 6203 |
|---|---|---|
| ![6201](../../assets/screenshots/procedural-mini-world/p01-01a-seed6201-blocks.png) | ![6202](../../assets/screenshots/procedural-mini-world/p01-01a-seed6202-blocks.png) | ![6203](../../assets/screenshots/procedural-mini-world/p01-01a-seed6203-blocks.png) |

- **Seed 6202 at growth step 20** (real slider click): only the blocks closed by then. ![Timeline](../../assets/screenshots/procedural-mini-world/p01-01a-seed6202-timeline.png)
- **Block record** (real click): ![Inspector](../../assets/screenshots/procedural-mini-world/p01-01a-block-inspector.png)
- **Controlled geometry fixture**, water-constrained block: ![Water](../../assets/screenshots/procedural-mini-world/p01-01a-water-fixture.png)

## 6. Status Against the P01-02a Hard Gate

| Gate item | Now |
|---|---|
| 1. RoadGraph → Buildable Block really implemented | Yes: `deriveBlocks` + `blockLedger`, with stored widths |
| 2. Geometric validity tested | Yes: nine checks; 185 of 185 matrix blocks valid |
| 3. Source road ids | Yes |
| 4. Street frontage identified | Yes: per road, with order and width; traced to 1 m |
| 5. Water / window / chunk edge never a road | Yes: water separate (including holes); window edge refused; no chunk involved |
| 6. Independent of the 1024 m chunk | Yes: moved-loop test; ids from geometry |
| 7. A valid block for parcel tests | Yes: 19 real blocks on three seeds, and fixtures (square, irregular, water) |

**Recommendation:** the gate can pass once a human reviews this record. Not marked as accepted here.

## 7. Known Limitations

- Road width is an assumption by order (12 / 8 m), with no right-of-way detail.
- Frontage and boundaries come from the legacy 1 m raster: lengths are approximate to about 1 m, and polygons are simplified at 0.25 m.
- A block superseded by a new road is re-derived as two new blocks. No partial identity is kept for its parts (parcels will need this, see P01-02a section 8).
- Blocks are small in number (6–7 per seed after 40 decisions); loops still mostly come from joins.

## 8. Next

**P01-02a Frontage-Based Parcel Generation**, after review of this task. Not started.
