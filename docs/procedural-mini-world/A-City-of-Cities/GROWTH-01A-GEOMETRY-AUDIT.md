# GROWTH-01A Geometry Integrity and Urban Morphology Audit

- **Date:** 2026-11-17.
- **Task:** GROWTH-01A. It diagnoses the generated geometry behind the GROWTH-01 views; it is not a redesign.
- **Companions:** [GROWTH-01A-NETWORK-FAILURES.md](./GROWTH-01A-NETWORK-FAILURES.md), [GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md](./GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md). Basis: [GROWTH-01-IMPLEMENTATION.md](./GROWTH-01-IMPLEMENTATION.md).
- **Evidence:**
  - `experiments/directional-growth/evidence/growth-01a-geometry.json`, from `node scripts/measure-growth-01a-geometry.mjs`;
  - `growth-01a-verification.json`, from `scripts/verify-growth-01a.mjs`.

## 1. Reproduced Conditions

- **Screenshot match.** The two screenshots named in the brief were not attached to the request. The exact camera and drag are therefore unknown.
- **Equivalent test:**
  - seed 6202, Manhattan DNA, the GROWTH-01 world;
  - the origin region `c_-4_0`, plus `c_-4_1` and `c_-4_2` grown by the south drag (-4096, 0) → (-4096, 2048);
  - 4,781 parcels and 4,380 buildings in total;
  - this is the fabric the GROWTH-01 screenshots show.
- **Method.** All measurements use the generated data (parcel and footprint polygons, road centrelines and widths, terrain fields), not pixels.

## 2. What the Gaps Are

| Possible cause | Finding (measured) | Verdict |
| --- | --- | --- |
| Intentional setbacks | Building to road edge: median 1.38 m (p10 1.25, p90 1.70) in every region, although the Manhattan rule says `frontSetback: 0`. The front offset is built from the block's road-edge margin (lot boundary 0.94 m behind the road edge, median) plus the 0.4 m `sideSetback`, which the footprint field applies to **every** lot edge, the front included. | **Primary cause** of the uniform front offset. The rule as written (0 m) is not what is built. |
| Parcel-by-parcel independent footprints | Each footprint is computed alone from its own lot. Neighbour gaps: median 1.79–1.80 m, p10 1.36–1.41, min 0.98 m, on 1,293–1,574 neighbour pairs per region. Rule minimum: 2 × lot inset 0.25 + 2 × (sideSetback 0.4 − 0.1 containment tolerance) = 1.1 m; the rest comes from contouring the 1 m footprint field. | **Primary cause** of the "separate narrow rectangles" look. |
| No shared street-wall rule | Within 3 m of the frontage line, 90.7 / 91.6 / 92.2 % of frontage length is lined by a building; 7.5–8.9 % of frontage is vacant lots from the random occupancy rule (0.92). No rule coordinates neighbours. Containment rejects a footprint on a lot edge, so party walls are impossible by construction. | **Confirmed.** The street wall is near-continuous along each face but always broken every 13–15 m. |
| Inconsistent local frames | Footprint main axis vs lot frontage axis: median 0.19–0.20°, p90 ≤ 0.84°. | Not a cause. |
| Road vs parcel orientation | Lot frontage axis vs its road axis: p90 0°. Every lot has a frontage line, lying on the road edge (0 m). | Not a cause. |
| Polygon clipping | No footprint outside its lot; no footprint overlap. | Not a cause. |
| Rendering artifacts | Footprints are filled without outlines. The **water** layer was painted from the 4 m nearest-node water mask: 3 (`c_-4_0`) and 23 (`c_-4_1`) footprints touch a 4 m "water" node, but **none** lies below the shoreline the blocks were cut against (bilinear height − water surface; every touching footprint stays ≥ 1.07 m above the water surface). | **Confirmed rendering artifact** at the waterfront. Fixed (section 4). |

**Visual discontinuity versus geometric invalidity.**
- **Discontinuity.** The repetitive narrow rectangles are valid geometry: aligned lots with uniform 1.8 m side gaps and a uniform 1.4 m front offset.
- **Invalidity.** No measured relation shows invalid geometry:
  - containment, overlap and water;
  - parcel access;
  - orientation.
- **What the look shows.** It reflects a missing rule (sections 5–6), not broken geometry.

## 3. Street Access and Lot Shape

| Region | Parcels | Frontage line | Frontage road reaches city root | Frontage (p10 / p50 / p90) | Depth p50 | Building depth p50 / rear void p50 | Width p50 | Vacant |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `c_-4_0` | 1,445 | all | 1,379; **66 front only on roads not reached by the root** | 13 / 14 / 29 m | 31.2 m | 26 m / 5.2 m | 8.6 m | 127 (125 occupancy, 2 ground drop) |
| `c_-4_1` | 1,678 | all | all | 13 / 14 / 29 m | 31.3 m | 26 m / 5.3 m | 8.6 m | 144 (occupancy) |
| `c_-4_2` | 1,658 | all | all | 13 / 14 / 29 m | 31.3 m | 26 m / 5.3 m | 8.6 m | 130 (127 occupancy, 3 ground drop) |

**Findings:**
- **Street access is valid.** Every lot fronts a real road edge.
- **Origin-core lots facing cut-off roads.** In the origin region, 66 lots (4.6 %) face roads of the core that the city root does not reach. These lots are built but not connected; the gate checks only growth regions.
- **Rear void.** Buildings stop at `maxDepth` 26 m on 31 m lots, so each block keeps a 5 m rear strip on both sides of its spine.
- **Corner lots.** 175–218 per region are labelled `cornerFrontage`, but their footprint uses the same rule as any lot: the label has no geometric treatment.

## 4. Fix Applied

| Problem | Fix | Where | Verified |
| --- | --- | --- | --- |
| Water drawn up to one 4 m node off the generator's shoreline, so buildings appeared to sit in water | The worker paints water at 2 m from the block generator's own shoreline term (bilinear of height − water surface on the 4 m grid, < 0 is water), using the terrain the blocks were cut against. `?water=nearest` keeps the GROWTH-01 drawing for comparison only. | `experiments/directional-growth/growthWorker.js` (drawing only) | B2: identical world state with both drawings |

![Waterfront before](../../assets/screenshots/procedural-mini-world/growth-01a-waterfront-before.png)

*Before. GROWTH-01 drawing (`?water=nearest`), seed 6202, Manhattan DNA, south drag, shore of `c_-4_1` near (-4130, 610).*

![Waterfront after](../../assets/screenshots/procedural-mini-world/growth-01a-waterfront-after.png)

*After. Same view, water from the generator's shoreline. Same world state; no building below the shoreline.*

**Fixes not applied** (they would change validated shared generators; see the proposal):
- **Front setback.** Honouring `frontSetback` separately from `sideSetback` needs a change in `seed-terrain/BuildingGenerator.js`.
- **Party walls.** Allowing footprints on shared lot lines needs a change to the containment rule.
- **Not wanted as a fix.** Forcing every building to touch its neighbour, which the brief rules out in any case.

## 5. Morphology Rules That Exist (Implemented vs Not)

| Capability | Status in the generator chain | Evidence |
| --- | --- | --- |
| Continuous street walls | **Not implemented.** Lots are built independently; containment forbids party walls. HYBRID-08 "Mixed Use" lowers the side setback to 0.15 m, but only on lots a designer assigns by hand (it is a program, not a spatial rule). | `BuildingGenerator.contained`, `hybrid-dual-mobility/landUse.js` |
| Shared or coordinated setbacks | **Not implemented.** One DNA rule per lot; no block-face build-to line. The front offset is an implicit side effect. | Section 2 |
| Perimeter blocks and courtyards | **Partial.** A courtyard ring only on large Fez lots (`courtyard` rule: ring 4.5 m, lot ≥ 140 m²) inside one lot. No block-level perimeter ring. Barcelona ("perimeter blocks, inner courts") is a research reference only. | `buildingRules.js`, `urbanDNA.js` |
| Corner-building treatments | **Label only** (`cornerFrontage`). The corner lot is built by the same rule. | `BuildingGenerator`, `ParcelGenerator` step 3 |
| Meaningful parcel frontage | **Implemented.** Measured contact with the road edge, corner lots joined, frontage target per DNA. | Section 3 |
| Waterfront-adaptive parcel geometry | **Minimal.** Blocks are cut against the shoreline; thin water strips become `waterfrontReserve`; `canalFrontage` is measured and `canalFacing` flagged (Venice orientation only); HYBRID-08 "Waterfront Commons" is hand-assigned. No water-facing lot cut, setback or height response. | `BlockRefinement.js`, `ParcelGenerator.js`, `landUse.js` |
| Context-dependent typology | **Not implemented.** The typology is chosen by DNA (and the Local DNA trait blend at growth seams). Density (HYBRID-06) scales intensity. Nothing reacts to road class, block depth, corner or water within a DNA. | `BUILDING_RULES.byDNA`, `densityField.modulateRule` |

**Why the urban fabric lacks variation.**
- Near this origin every region is Manhattan DNA, a single rule.
- Inside one DNA the only varying inputs are the following, so the form is the same everywhere:
  - lot area;
  - the height gradient;
  - random vacancy.

## 6. Remaining Problems

- The declared front setback is not built: the effective offset is 1.4 m. This is a shared generator issue and is proposed, not fixed.
- The 66 origin-core lots facing roads not reached by the city root are only reported. The origin core is not checked by the gate.
- Only Manhattan DNA and seed 6202 were measured. The Fez, Venice and Amsterdam rules have different setbacks and were not measured here.
- Rendering at other zoom levels was checked only visually, in the screenshots.
