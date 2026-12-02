# PLAY-01E — DNA Negotiation (negotiation-v2)

Status: one Manhattan-to-Venice transition with a verified hybrid block organisation (Seed 6202, regions `c_-3_0` and `c_-3_1`); pending human review. Related: [cartographic interface](./PLAY-01E-CARTOGRAPHIC-INTERFACE.md) · [spatial verification](./PLAY-01E-SPATIAL-VERIFICATION.md).

## Diagnosis: why PLAY-01D still looked separated

| Candidate cause | Finding |
|---|---|
| 1. Cell-level DNA selection | **Partly.** One base network (the growing city's strategy) per region. The field was continuous, but the base choice is per region. |
| 2. Rules sampled once per region | **No** for numbers (per position since PLAY-01D). Before PLAY-01D, yes. |
| 3. Incompatible network strategies | **Yes, the main cause.** PLAY-01D made the grid *yield* where Venice influence was high and adopted the canal-street network's few streets. On dry terrain the canal-street strategy produces only 57 edges and 5.7 km of streets, so where the grid yielded, little Venice structure replaced it: 107 streets removed, 51 added, open land between. |
| 4. Failed mixed-DNA reconciliation | Seams between differently generated regions stay refused (reproduction gate); the cell edge to the Venice core remains straight. |
| 5. Sparse Venice generation | **Yes.** The Venice core has one block of 735,803 m² (about 70 % of the region); only 12.4 % of block area is parcelled; 3.1 % water. |
| 6. Terrain constraints | Partly. Only a narrow river; the canal city has little water to organise around. |
| 7. Missing morphology grammar | **Yes.** No rule described how a grid block becomes finer-grained under a lane-and-court DNA. |
| 8. Rendering | No. It was authoritative geometry, plus PLAY-01D's cutout mask. |

**Defect found in PLAY-01D:** its water tests used the sampler's water-surface level, which is defined within centimetres of the ground on this flat terrain. As a result, 130 of 324 dry samples counted as "wet", which over-refused stitches and inflated the water context. PLAY-01E uses the authoritative per-node `shore()` test, the same one that draws water and validates buildings. PLAY-01D is left unchanged and documented.

## Endpoint audit (identical terrain `c_-3_1`)

| | Pure Manhattan | Pure Venice |
|---|---|---|
| Edges / street km / canals | 155 / 18.1 / 0 | 57 / 5.71 / 1 |
| Orientation | two orthogonal families (concentration 1.0) | one dominant spine plus organic lanes |
| Blocks (median) | 85 (11,467 m²) | 30 (260 m²; plus very large residual blocks) |
| Parcels (median, frontage) | 1,742 (420 m², 15 m target) | 724 (149 m², 9 m target) |
| Buildings / median height / coverage | 1,609 / 39.6 m / 0.733 | 614 / 9.9 m / 0.511 |

The Venice sparsity comes from the generator, not from building eligibility or rendering:

- the canal-street network only places streets along water and one spine;
- parcels exist only along street frontages;
- the large interior blocks are never subdivided.

No building counts were inflated.

## Negotiation-v2 (`experiments/play-01e/HybridDNA.js`)

### Hard constraints (never traded against DNA preference)

- authoritative water (`shore()`);
- grade of 12 % or less for new lanes;
- no unresolved crossings;
- lanes end in T-junctions on existing streets;
- G02c-02 vertical alignment;
- the G01B network integrity gate inside the real growth step;
- parcel containment and shoreline validation for every building.

### DNA preferences, on the grid base, by spatial unit

| Unit | Rule | Provenance record |
|---|---|---|
| Network segments | **Every base street is kept**, so primary and secondary grid continuity is preserved. | `keep-base` |
| Connection candidates | Venice streets are adopted only where real water is within reach (`wet ≥ 0.5`, at influence 0.5 or more). Inland Venice streets are refused, so no artificial canal fabric appears. Crossings at 35° or more become junctions; dry stitches of 30 m or less are allowed. | `adopt-street`, `refuse-inland-venice-street`, `negotiated-junction`, `stitch-connector` |
| Blocks | Rectangular grid blocks (rectangularity 0.85 or more) with influence 0.35 or more are cut by **Venice lanes** (`lane`, 4 m wide, Venice lane width) across their short dimension. Spacing follows Venice lots (2 × 20 m maximum depth = 40 m) and tightens from 100 m at influence 0.35 to 40 m at 1.0. | `lane-subdivision`, `no-lane-block-short`, `refuse-lane` (with reason) |
| Parcel groups | The shared `ParcelGenerator` runs on the subdivided blocks with frontage, depth and area targets blended per position. | parcel targets at `w(x, z)` |
| Building groups | The shared `BuildingGenerator` runs with floors, coverage and setbacks blended per position. Lane-fronting lots receive Venice-scaled buildings around small courts. | building rule at `w(x, z)` |

A Venice-based region (grown by Venice) keeps the PLAY-01D behaviour: Manhattan streets are adopted only at Manhattan influence of 0.5 or more.

### Growth history

The base is the network of the city that reached the region:

- **Pull:** a pull arriving from a city's territory lets that city grow the region.
- **Touch:** a Touch uses the DNA dominant at the click.

Committed regions are never regenerated. Undo and replay are exact.

## Result

| Region | Rules recorded |
|---|---|
| `c_-3_0` (Manhattan, w 0.10–0.59) | 147 kept, 13 lanes, 17 blocks too short for a lane, 5 lanes refused (no distinct bounding streets) |
| `c_-3_1` (grown from Manhattan, w 0.63–0.97) | 155 kept, 0 yielded, 96 lanes, 26 waterfront Venice streets and 1 canal adopted, 24 inland Venice streets refused, 16 junctions, 14 stitches; 200 blocks |

At least one block of each kind meets every requirement of a verifiable hybrid. For example, block `B04mqzwz05hp6le` (9,262 m², w 0.93, 42 parcels, median 148 m², 39 buildings) is bounded by kept Manhattan streets and Venice lanes:

- **Network:** the Manhattan grid's topology and continuity.
- **Subdivision:** Venice lane spacing and lot dimensions.
- **Buildings:** blended rules.

Neither preset produces it alone: pure Manhattan gives 11,467 m² blocks with 420 m² lots, and pure Venice has no grid. The spatial and topological checks are in the [spatial verification](./PLAY-01E-SPATIAL-VERIFICATION.md).

## Growth-order outcomes

| `c_-3_1` | A: Manhattan-side growth (pull from north) | B: Venice-side growth (Touch) |
|---|---|---|
| Base | Manhattan grid, all kept | Venice canal-street network |
| Rules | 96 lanes, 26 waterfront streets, 16 junctions | 59 kept, 0 adopted (Manhattan influence ≤ 0.33 there) |
| Geometry | 515 edges, 200 blocks, 3,481 parcels, 2,980 buildings | 59 edges, 30 blocks, 650 parcels, 541 buildings |
| Hashes | `fc2ad39d` → `051b3c81` | `1b0ec592` → `2125ffee` |

Both outcomes are valid and distinguishable by geometry, not by colour or label. In order B, the later pull north was still grown by Manhattan, because Venice's frontier did not list `c_-3_0` as eligible.

## Blockers and limits

- **Straight cell seam with the Venice core.** Mixed-DNA seam healing is still refused by the shared reproduction gate, so the `c_-3_1` / `c_-4_1` edge stays straight. Fixing this needs a shared seam-healing change, which was not made.
- **Lanes are orthogonal.** They cut grid blocks across their short dimension, so street orientation stays orthogonal (concentration 1.0). The change is in grain, junction density and lots, not in street direction.
- **Weak Venice influence under Venice-side growth.** Venice-based transition regions get little Manhattan structure because Manhattan influence there is weak.
- **One encounter only.** No support for other seeds or DNA pairs is claimed.
