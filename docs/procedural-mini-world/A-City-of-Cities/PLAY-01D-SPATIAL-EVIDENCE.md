# PLAY-01D — Spatial Evidence of the Manhattan-to-Venice Transition

All values come from committed or generated geometry: [raw evidence](../../../experiments/play-01d/evidence/transition-evidence.json) and [comparison geometry](../../../experiments/play-01d/evidence/comparison-geometry.json), produced by `scripts/evidence-play-01d.mjs`. Seed 6202, Manhattan origin, discovered Venice. History H1: survey `c_-3_0` (Touch), then a pull from Manhattan territory into `c_-3_1`. World hashes after each step: `bafc9037`, `67754737`.

## A / B / C on identical terrain (`c_-3_1`)

Same terrain (signatures: height 73CB1787, water DA6E17E0; one river crossing the region), same region, same seed. A and B are plan geometry from the public generators, without ramp vacating. C is the committed world state.

| | A · pure Manhattan | B · pure Venice | C · transition |
|---|---|---|---|
| Network edges / street km / canals | 155 / 18.1 / 0 | 57 / 5.71 / 1 | 154 / 10.91 / 1 |
| Blocks (median area) | 85 (11,467 m²) | 30 (260 m²) | 49 (3,098 m²) |
| Parcels (median area) | 1,742 (420 m²) | 724 (149 m²) | 1,380 (184 m²) |
| Buildings / median height / coverage | 1,609 / 39.6 m / 0.733 | 614 / 9.9 m / 0.511 | 1,183 / 13.5 m / 0.574 |

![A pure Manhattan, B pure Venice, C transition](../../assets/screenshots/procedural-mini-world/play-01d-compare-pure-hybrid.png)

Negotiation in C:

- **Base:** 47 base streets kept, 107 yielded, 1 kept as an access spine.
- **Adopted:** 51 Venice streets and 1 canal.
- **Joined:** 6 surviving junctions (43 were dissolved when their base street yielded) and 1 stitch connector.
- **Refused:** 2 shallow crossings and 22 stitches.

## Transect (x from -3300 to -2840, windows 220 m deep)

The transect crosses the shared cell edge at z = 512 without a break in the grid.

| z (m) | Region | Venice w | Streets (kept / adopted) | Street km/km² | Orientation concentration | Junctions /km² | Block area p50 (m²) | Parcel area p50 (m²) | Parcel aspect | Frontage p50 (m) | Coverage | Height p50 (m) | Frontage built |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| -350 | c_-3_0 | 0.13 | 12 / 0 | 16.6 | 1.00 | 39.5 | 12,220 | 371 | 2.2 | 13 | 0.72 | 32.1 | 0.94 |
| 0 | c_-3_0 | 0.28 | 17 / 0 | 24.1 | 1.00 | 59.3 | 12,220 | 318 | 2.1 | 13 | 0.66 | 28.2 | 0.86 |
| 300 | c_-3_0 | 0.47 | 12 / 0 | 16.6 | 1.00 | 39.5 | 12,220 | 259 | 2.2 | 12 | 0.66 | 24.3 | 0.90 |
| 560 | both | 0.64 | 21 / 5 | 27.5 | 1.00 | 88.9 | 6,935 | 199 | 2.0 | 10 | 0.65 | 20.4 | 0.86 |
| 760 | c_-3_1 | 0.82 | 14 / 15 | 24.7 | 0.86 | 98.8 | 8,166 | 186 | 2.1 | 10 | 0.59 | 16.8 | 0.87 |
| 960 | c_-3_1 | 0.86 | 5 / 21 | 17.9 | 0.26 | 39.5 | 449 | 177 | 2.0 | 9 | 0.53 | 13.3 | 0.84 |
| 1200 | c_-3_1 | 0.91 | 1 / 5 | 4.4 | 0.99 | 0 | — | 178 | 2.3 | 9 | 0.55 | 13.3 | 0.87 |

Reading the progression:

1. **-350 to 0, Manhattan.** A pure grid (concentration 1.0) with 12,220 m² blocks and tall buildings.
2. **0 to 300, numbers adapt first.** The streets are still a grid, but parcels shrink from 371 to 259 m², heights fall from 32 to 24 m, and coverage drops, all from the continuous field inside `c_-3_0`.
3. **560 to 760, transition zone.** Kept grid streets and adopted Venice streets coexist. Junction density peaks at 89–99 /km², blocks halve and orientation starts to scatter.
4. **960, Venice-influenced fabric.** Adopted streets dominate, orientation concentration falls to 0.26, and blocks are 449 m², close to pure Venice (260 m²). Parcels (177 m²) and heights (13.3 m) approach B.
5. **1200, sparse edge.** Very few streets: the south is open land along one inherited spine. This mirrors the sparse Venice endpoint below, not a dense Venice fabric.

Waterfront: the river runs between z ≈ 560 and z ≈ 860. Only one sampled parcel has measured canal frontage, so waterfront organisation is not a strong signal in this encounter.

## New combinations of spatial rules

- **Transitional blocks: 15 of 49** in `c_-3_1` are bounded by kept Manhattan streets and adopted Venice streets at once. Their parcels use the blended targets (for example, block `B0t9djiq1va7w4f`: 152 parcels, median 184 m², w 0.90).
- **Access spine:** one Manhattan street is kept south of the river *because* it is the only access for adopted Venice lanes (`keep-access-spine`). Venice loops and cul-de-sacs hang off a straight inherited spine, which neither policy produces alone (compare A and B).
- **Riverside negotiation:** north of the river the grid stops at an adopted Venice riverside street, joined by negotiated junctions rather than a straight cell seam.

![Debug: influence, provenance, yields and junctions](../../assets/screenshots/procedural-mini-world/play-01d-debug-dna.png)

## Growth order matters

| `c_-3_1` | H1: Manhattan reaches it (pull from north) | H2: Venice reaches it (Touch) |
|---|---|---|
| Base | Manhattan grid | Venice canal-street network |
| Rules | 47 kept, 107 yielded, 51 adopted, 6 junctions | 59 kept, 0 adopted (Manhattan influence ≤ 0.33 here) |
| Edges / parcels / buildings | 154 / 1,380 / 1,183 | 59 / 650 / 541 |

In H2 the later pull north was still grown by Manhattan, because Venice's own frontier did not list `c_-3_0` as eligible. History changes `c_-3_1`, not `c_-3_0`, in this world.

## B6: the sparse Venice endpoint

The Venice core `c_-4_1` has these measured properties:

| Property | Measured |
|---|---|
| Water | 3.1 % (waterfront-buildable 6.2 %) |
| Network | 61 edges, 5.96 km of streets, 3 canals |
| Blocks | 31; one block is 735,803 m², about 70 % of the region; median parcelled share of a block is 0 |
| Parcelled area | 12.4 % of all block area |
| Parcels | 730, all buildable, 602 built; 1 with canal frontage |
| Building coverage | 0.515 of parcels, 6 % of the region |

The cause is the network and parcel stage on dry terrain. Streets run along the little water there is, parcels exist only along street frontages, and the large interior block is never subdivided. It is not terrain-buildability, building eligibility, mixed-DNA rejection or rendering.

Existing Venice policy does not produce a fine-grained canal fabric on this terrain, and this report does not call the result a complete Venice morphology. The PLAY-01D transition inherits that limit at its strongest-Venice end (z = 1200).
