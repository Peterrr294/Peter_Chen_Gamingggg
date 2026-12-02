# CITY-03C Morphology Grammar

Task CITY-03C, phases 2, 3 and 5. Version `CITY-03C/pocket-grammar/v1`, file `experiments/city-03c/pocketGrammar.js`.

## Position in the Pipeline

```text
terrain -> network -> blocks -> parcels -> [ shared morphology grammar ] -> building massing -> validation -> commit
```

The grammar sits between valid parcels and buildings. It reads only authoritative geometry: block polygons, parcel polygons and frontage lines, and the shoreline from the terrain fields. It never changes streets, blocks or parcels. It is **one engine for every Urban DNA**. A DNA changes only rule eligibility, rule priority and parameter distributions. There is no Manhattan or Venice code path.

## Rules

| Rule | Geometry (from the parcel) | Eligible when |
|---|---|---|
| **Street wall** | the parcel clipped to a band from its longest frontage line, depth `frontDepthM`, keeping a rear yard of `minRearYardM` | the block has frontage lines |
| **Perimeter court** | every parcel takes a shallower band of `ringDepthM`; the rear parts of all parcels together form the court void | intensity ≤ `courtIntensityMax`; at least `minCourtParcels` parcels; ≥ 90 % of parcels fronted; block short side ≥ 2 × `ringDepthM` + `minCourtWidthM`; **closed parcel ring** (no unparcelled stretch of the block edge ≥ 5 m) |
| **Corner** | a parcel with a second frontage line at ≥ 45° gets a second band (an L-shaped mass) clipped beyond the first band; both parts get `cornerAccentFloors` extra | the parcel has two such lines |
| **Waterfront** | the parcel clipped to a band from its shoreline edge, set back `waterSetbackM`, depth `waterDepthM` | the parcel has an edge whose outside probe (2.5 m) is water, and the DNA puts waterfront first (or the parcel has no street line) |

**Block rule.** The first eligible rule in the DNA's priority order. Waterfront is applied per parcel.

**Heights.**
- A block face (block plus frontage road) shares one cornice height: `wallFloors` chosen by 0.25 × face hash + 0.75 × intensity, where intensity = 1 − distance to the DNA's founded origin / `intensityRadiusM`.
- Each parcel adds a jitter of ±`corniceJitterFloors`.
- Court blocks use `courtFloors`; waterfront parts use `waterFloors`.
- Height = floors × `floorM`.

**Fixed constants (not DNA parameters):**
- party-wall inset 0.05 m;
- ring-gap limit 5 m (the GROWTH-02B courtyard opening);
- minimum part 12 m²;
- minimum line length 4 m;
- corner angle 45°;
- fronted share 0.9.

### Why the Ring-Closure Condition Exists

The first version made perimeter-court blocks wherever the size allowed, and the courtyard measure found no court in them. The cause, measured on c_-4_2: 32 of 82 Manhattan blocks have block-edge stretches of 5 m or more with no parcel (corner remnants of the parcel generator). Through such a gap the rear void connects to the street, so it is a yard, not a court. A court can only exist where the parcels close the ring, so that is now part of eligibility. After the change, every block the grammar assigns to the court rule encloses a real courtyard (Node check `real-courtyards`).

## DNA Configurations

Every value is a spatial quantity (≤ 10 per rule).

| Parameter | Manhattan grid | Venice water network |
|---|---|---|
| Priority | perimeter court, street wall | waterfront, perimeter court, street wall |
| Street wall depth / rear yard | 24 m / 5 m | 12 m / 3 m |
| Court ring depth / min court width / min parcels | 14 m / 14 m / 8 | 9 m / 8 m / 6 |
| Court only below intensity | 0.5 (outer blocks) | 1 (anywhere) |
| Street wall floors | 7–30 | 3–5 |
| Court floors | 8–12 | 3–4 |
| Waterfront depth / setback / floors | 16 m / 3 m / 6–10 | 12 m / 1.5 m / 4–5 |
| Corner accent | +3 floors | +1 floor |
| Floor height / intensity radius | 3.6 m / 1,100 m | 3.3 m / 700 m |

**Calibration.** The Manhattan floor ranges were set so that the grammar keeps the heights of the existing generator (GROWTH-02B): core P50 93.6 m before and after. A first run with 7–22 floors lowered the core to 72 m and was rejected. The Venice values follow the existing Venice building table (3–5 floors).

### Transition Regions

In a committed CITY-03A transition region, `paramsAt(primary, secondary, w)` blends every numeric parameter and floor range by the local secondary share w from the region's influence field. Priority comes from the dominant DNA (w ≥ 0.5 → secondary). It is the same engine with blended inputs, not a third generator. Window C runs with w 0.47–0.76.

The grammar does not claim cross-city fusion. It only shows that the morphology layer accepts blended parameters where the encounter engine has already committed a transition region.

## Two Distinct Organisations

| Organisation | Where | Measured result |
|---|---|---|
| Tall street-wall blocks with corner accents | Manhattan core (A1) | street wall 0.949, attached 1.0, height P50 93.6 m, std 9.4 m, no courts |
| Perimeter-court blocks | Manhattan outer ring (A2) | 2 blocks, 1 court each of 6,085 m², coverage 0.496, height P50 36 m |
| Low waterfront and street rows | Venice (B) | waterfront rows set back 1.5 m (built at water 6 → 13 of 19), attached 0.871, height P50 13.2 m, frontage 8 m |

The same engine produces all three from context: DNA priority, intensity, block size, parcel ring and shoreline.

## Rule Provenance

Every building the grammar makes records:
- `buildingType: grammar:<role>`;
- `validationFlags.grammar` (the version).

Every pocket event stores per parcel:
- the building id;
- the parcel and block;
- the rule (for example `perimeterCourt+corner`);
- the role (street wall, court ring, corner, waterfront);
- floors;
- DNA;
- w;
- the block face.

Every block records:
- its rule;
- short side;
- parcel count;
- fronted share;
- intensity;
- ring gap;
- DNA;
- w.

A parcel that keeps its original building records why, for example "Footprint leaves its authoritative parcel." (11 in window B). The page's developer overlay colours footprints by role.

## Construction Sequence (Phase 5)

A pocket event is one atomic commit:

1. select complete blocks;
2. evaluate block context and eligibility;
3. make the parts per parcel;
4. validate each footprint (PLAY-01A validator: inside the parcel at 0.5 m samples, off the water, plinth ≤ 4 m);
5. check every new footprint against every other one (40 m grid);
6. commit through the existing building-override path, or refuse with nothing changed.

On the page the regenerated fabric is shown in construction order:
- **World View:** a 1.8 s overlay sequence — street walls and court rings, then waterfront rows, then corner accents.
- **City / Explore View:** the existing progressive building reveal of the affected chunk.

The order is a presentation of the committed result; the geometry is final before the animation starts.
