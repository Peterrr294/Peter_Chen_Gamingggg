# CITY-01 — Architectural Verification

Status:
- The multi-origin system works.
- The fusion objective is met for the tested meeting regions: one verified transitional block organisation per growth order, built by shared rules.
- Pending human review.

Related: [world composer](./CITY-01-WORLD-COMPOSER.md) · [multi-origin growth](./CITY-01-MULTI-ORIGIN-GROWTH.md) · [encounter rules](./CITY-01-ENCOUNTER-RULES.md) · [performance and regression](./CITY-01-PERFORMANCE-AND-REGRESSION.md).

Controlled setting: Seed 6202, shared continuous terrain. Manhattan at E −4,056 / N −30, Venice at E −4,100 / N 4,150 (4,180 m apart, same column). The meeting region is `c_-4_-2`. Raw data: [composer evidence](../../../experiments/city-01/evidence/composer-evidence.json) (Node 23/23) · [browser](../../../experiments/city-01/evidence/browser-verification.json) (14/14).

## A/B/C/D at identical scale (window: `c_-4_-2` plus 256 m margins)

| | A · pure Manhattan | B · pure Venice | C · two origins, before encounter | D · two origins, after encounter |
|---|---|---|---|---|
| Streets / km / canals | 148 / 16.3 / 0 | 63 / 6.4 / 1 | 71 / 6.6 / 1 | 428 / 27.3 / 2 |
| Junctions / dead ends | 59 / 61 | 30 / 20 | 29 / 35 | 199 / 82 |
| Orientation (share in 0°±15 / 90°±15 bins) | 0.58 / 0.29 + 0.13 at 165° | spread over all bins | 0.37 / 0.34 | 0.45 / 0.34 |
| Blocks: count, area p25 / p50 / p75 (m²) | 84: 4,015 / 9,835 / 12,220 | 33: 126 / 164 / 302 | 35: 900 / 4,619 / 12,220 | 158: 2,930 / 5,947 / 7,606 |
| Parcels: count, area p50, depth p50, frontage p50 | 1,620: 410 m², 30.4 m, 14 m | 804: 149 m², 18.8 m, 8 m | 700: 282 m², 24.8 m, 14 m | 2,930: 223 m², 22.6 m, 12 m |
| Buildings, height p50 / p90, coverage | 1,484, 36.0 / 43.2 m, 0.727 | 651, 9.9 / 9.9 m, 0.510 | 624, 32.3 / 39.4 m, 0.695 | 2,574, 23.8 / 35.9 m, 0.665 |

A and B are the two policies on the identical terrain of the meeting region (A = its Manhattan base network before negotiation; B = the Venice network generated on it). C and D are the committed world before and after the fifth step. In C the meeting region is still unbuilt; the margins hold the two cities' approach regions.

D is neither preset:
- it keeps A's continuous grid and river corridor;
- it has 3.4× A's junctions;
- its blocks are 40 % smaller and its lots 46 % smaller than A's;
- its buildings are lower;
- it has 6.8× B's streets.

![A/B/C/D, same window and scale, no DNA colours](../../assets/screenshots/procedural-mini-world/city-01-compare-abcd-compare.png)

## Verified transitional blocks (provenance)

| Growth order | Base city | Blocks bounded by base streets and the other city's adopted streets or lanes |
|---|---|---|
| A (Manhattan placed first) | Manhattan | 79 of 123 |
| B (Venice placed first) | Venice | 29 of 74 |

**Order A example:**
- block `B04c4whx02yalvc`, centre E −4,040 / N 1,852;
- Venice influence 0.35; 12,191 m²;
- bounded by kept Manhattan streets, adopted Venice streets and a stitch connector;
- 33 parcels (median 304 m²), 29 buildings (median 27.6 m).

**Order B example:**
- block `B1cu1iwu1svoo63`, centre E −4,102 / N 2,096;
- influence 0.47; bounded by kept Venice streets and adopted Manhattan streets;
- 142 parcels (median 244 m²), 123 buildings (median 20.4 m).

**Both meeting regions are valid:**
- 0 unresolved crossings;
- every building passes containment, shoreline, self-intersection and height validation (1,950 and 1,285 buildings);
- one building per parcel;
- every parcel fronts a street;
- each region passed the real integrity gate inside its growth step.

![Meeting region and the recorded cross-city road joins](../../assets/screenshots/procedural-mini-world/city-01-encounter-zoom-after.png)

![Debug: negotiated influence and rule provenance](../../assets/screenshots/procedural-mini-world/city-01-encounter-debug.png)

## Encounter evidence (world A)

- **Event:** at step 5, the level rose from apart to *verified road connection* in `c_-4_-2`, grown by Manhattan.
- **Shared edge** `c_-4_-2` minZ ↔ `c_-4_-3` maxZ: 7 and 4 boundary blocks; 6 and 3 road ends; water share 0.027.
- **Joins:** two exact port matches (gap 0 m) at E −4,196 and E −3,788, recorded as G03c-02 cross-city connections. A core-to-core path runs through 5 regions (`c_-4_0` → `c_-4_-1` → `c_-4_-2` → `c_-4_-3` → `c_-4_-4`).
- **Before the encounter (world C):** apart, maximum influence overlap 0.15, no shared edge, no join. Overlap is not treated as a connection.
- **Existing infrastructure:** signatures of both cores and both approach regions are unchanged across the encounter.

## Transect between the origins (x from −4,350 to −3,850, windows 220 m deep, world A)

| N (m) | Owner | Venice w (field / negotiated) | Streets kept / adopted / stitch / lane | Junctions /km² | Block p50 (m²) | Lot p50 (m²) | Frontage p50 (m) | Coverage | Height p50 (m) | Orientation |
|---|---|---|---|---|---|---|---|---|---|---|
| 100 | Manhattan | 0.00 | 14 / 0 / 0 / 0 | 36 | 12,220 | 391 | 14 | 0.71 | 93.6 | 1.00 |
| 600 | Manhattan | 0.01 | 23 / 0 / 0 / 0 | 55 | 12,220 | 350 | 14 | 0.74 | 39.6 | 1.00 |
| 1,100 | Manhattan | 0.06 | 25 / 0 / 0 / 0 | 82 | 12,220 | 405 | 14 | 0.71 | 35.9 | 1.00 |
| 1,600 | meeting | 0.21 / 0.21 | 33 / 15 / 3 / 0 | 164 | 5,674 | 327 | 13 | 0.69 | 31.7 | 0.86 |
| 1,850 | meeting | 0.35 / 0.35 | 34 / 20 / 7 / 0 | 218 | 10,566 | 287 | 12 | 0.64 | 24.4 | 0.79 |
| 2,050 | meeting | 0.49 / 0.49 | 35 / 9 / 1 / 6 | 209 | 5,947 | 206 | 11 | 0.68 | 20.8 | 0.88 |
| 2,300 | meeting | 0.67 / 0.73 | 39 / 9 / 3 / 10 | 255 | 4,118 | 170 | 10 | 0.65 | 16.9 | 0.88 |
| 2,700 | Venice | 0.87 | 17 / 0 / 0 / 0 | 73 | 3,750 | 152 | 8 | 0.53 | 9.9 | 0.26 |
| 3,200 | Venice | 0.97 | 3 / 0 / 0 / 0 | 9 | 494 | 185 | 9 | 0.46 | 13.2 | 0.81 |
| 3,700 | Venice | 0.99 | 5 / 0 / 0 / 0 | 18 | 19,977 | 148 | 8 | 0.54 | 13.2 | 0.93 |

### Is it only an abrupt boundary moved elsewhere?

**Grain is gradual.** Inside the meeting region the change is graded over about 900 m:
- lot area falls 327 → 170 m²;
- frontage 13 → 10 m;
- height 31.7 → 16.9 m;
- junction density rises 164 → 255 /km²;
- Venice lanes appear from w ≈ 0.5.

Across the region's far edge into Venice's own region (N 2,560), lots (170 → 152 m²), frontage (10 → 8 m) and height (17 → 10 m) continue the same trend.

**Street geometry is not gradual at the far edge.** The orientation concentration drops from 0.88 to 0.26 at that straight cell edge, and junction density from 255 to 73. The edge is crossed by the two recorded joins, but mixed-DNA seam healing is still refused there. That edge is the remaining abrupt element.

The Venice core (N 3,200–3,700) is sparse on this dry site: few streets, and very large leftover blocks.

## Other separations and positions

| Configuration | Venice origin | Separation | Result |
|---|---|---|---|
| S1 reference, same column | E −4,100 / N 4,150 | 4,180 m | Verified connection in step 5 (2 joins). Order B: Venice grows the meeting region, 4 joins. |
| S2 same column, 5 cells | E −4,096 / N 5,120 | 5,120 m | **Refused at placement:** "Venice needs usable waterfront". Nothing generated. |
| S2b same row, 5 cells east | E 1,024 / N 0 | 5,080 m | Influence overlap at step 5, then a verified connection at step 6: Venice grew `c_-1_0` and took 11 Manhattan road ends as gates. |
| S3 diagonal, 3 × 3 cells | E −7,043 / N 3,072 | 4,306 m | Influence overlap, then potential connection (Manhattan-grown `c_-5_-2`: 35 lanes, but no join). A **meet** step by Venice (`c_-6_-1`, 51 adopted streets) then made 1 join; verified path through 7 regions. |
| Too close (2 × 3 cells diagonal) | E −6,144 / N 3,072 | 3,739 m | Refused: Euclidean distance, not cell index |

![Version 2: diagonal placement after a meet step](../../assets/screenshots/procedural-mini-world/city-01-version2-diagonal-after.png)

In S3, the diagonal meeting is weaker than the column meeting: a single join, and the Venice side of it is sparse.

## Gameplay verification (real Chrome, one session)

| Step | Result |
|---|---|
| 1. Open the terrain map | 0.46 s request to map; extent 11.3 km |
| 2. Place Manhattan | Real click; validated in the worker |
| 3. Invalid nearby Venice | Refused: "Too close to Manhattan: 2,078 m between origins, 4,096 m required…"; nothing placed |
| 4. Valid Venice | Placed, moved by drag (re-validated), removed and re-placed |
| 5. Start growth | Generate World |
| 6. Both identities established | Founding regions visible after 9.4 s; two establishment steps |
| 7. Watch or influence | Camera zoom and pan during growth; in a second run, Pause → Touch a lot → Resume, recorded and replayed |
| 8. Real encounter | Verified road connection |
| 9. Inspect | Debug provenance, growth log, encounter markers |
| 10. Reproduce | Browser export replays in Node to `6b657cc9`, equal to Node world A |
