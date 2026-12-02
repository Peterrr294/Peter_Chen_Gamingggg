# GROWTH-02B Spatial Evidence

- **Date:** 2026-11-18. Status: implemented; pending human review.
- **Question:** do the same rules create different block organisations from actual spatial context?
- **Method:** [grammar](./GROWTH-02B-MORPHOLOGY-GRAMMAR.md), [verification](./GROWTH-02B-VERIFICATION.md).
- **Measurements:** [complete four-seed results](../../../experiments/directional-growth/evidence/growth-02b-morphology.json).
- **Geometry:** [six controlled cases](../../../experiments/directional-growth/evidence/growth-02b-case-geometry.json), including block and parcel polygons, frontage geometry, before/after building footprints, heights and decisions. World coordinates and metres; world hash `460bc90f`.

## 1. Reproducible Conditions

All controlled cases use seed **6202**, Manhattan (`manhattanGrid`), `networkPolicy: 'g01b'` and `geometryPolicy: 'g02b'`. Apply one east drag: **(-4096, 0) to (-2048, 0)**. The before condition uses the same growth event under `g02a`, with the base DNA building rule. The page is `/experiments/directional-growth/index.html`; append `?geometry=g02a&construct=0` for before, `?construct=0` for after.

The comparisons retain the same roads, blocks, parcels, terrain and camera. All numbers below come from generated geometry, not image interpretation. Floor area is **footprint area × generated floor count**, a massing estimate without setbacks between floors or usable-area deductions. No land-use or public-space assignment is inferred.

## 2. Controlled Cases

| Case / owner / block | Actual geometry and selection | Buildings before → after | Footprint m² before → after | Estimated floor area m² before → after | After frontage coverage |
| --- | --- | --- | --- | --- | --- |
| Regular street wall: `c_-3_0`, `B1ywumd91621qgo` | 180 × 68.3 m; 28 lots; both rules geometrically eligible; intensity 0.67 selects street wall | 27 → 28 | 7,877 → 7,610 | 89,824 → 157,600 | 0.98 |
| Perimeter/courtyard: `c_-3_0`, `B1vntynx09biisg` | 180 × 68.3 m; 28 lots; eligible perimeter; intensity 0.27 selects perimeter | 26 → 28 | 7,560 → 4,892 | 80,590 → 35,056 | 0.97 |
| Ineligible perimeter: `c_-2_0`, `B00qaqqx1kji5kg` | Irregular 725.5 × 696 m extent; rectangularity 0.35; 556.7 m water edge; 191 m region edge; partial buildability; perimeter rejected, street wall selected | 159 → 169 | 44,385 → 46,176 | 389,606 → 415,533 | 0.95 |
| Seam courtyard: `seam:c_-3_0\|c_-2_0`, `B1afk3ac004bk85` | Completed 180 × 68.3 m block; 26 lots; no remaining water/region cut; eligible perimeter | 24 → 26 | 7,613 → 4,933 | 84,657 → 35,618 | 0.96 |
| Ordinary-region neighbour: `c_-3_0`, `B0f4mg700w9w3e5` | 180 × 68.3 m; 28 lots; same perimeter grammar as seam | 27 → 28 | 7,946 → 4,892 | 85,977 → 30,164 | 0.97 |
| Seam street wall: `seam:c_-4_0\|c_-3_0`, `B08454hl1yedrlg` | Completed 180 × 68.3 m block; 26 lots; intensity selects street wall | 25 → 25 | 7,562 → 7,401 | 85,247 → 159,387 | 0.97 |

Frontage coverage is sampled every 0.5 m, 2.5 m inside the frontage line, over non-corner frontage runs. It is the median run coverage, not the fraction of the entire block perimeter physically joined by buildings. Parcel gaps remain.

**Courtyard difference.** The courtyard case changes from no qualifying void to **6,062 m²**, extent **152 × 40 m**, clear width **40 m**. Coverage falls from 0.62 to 0.40; median cornice falls from 11 to 7 floors. The regular street-wall case instead reaches 21 median floors, with a smaller 2,918 m² void and 28 m clear width. This is a change in footprint depth, rear space and coordinated frontage organisation, beyond building count or colour.

**Actual corners.** The street-wall case has four lots fronting a `primary` and a `secondary` road at real intersections. Corner floors are **23, 24, 23, 24**; measured nearby non-corner floors are **[19,22], [22,19], [21,22], [21,22]**. Corresponding corner footprint areas change **202→211, 233→243, 166→175, 190→197 m²**. The same lots address both streets; no decorative geometry is added.

**Compatible owners.** The seam courtyard has a **6,061 m²**, **152 × 40 m** void, versus **6,062 m²**, **152 × 40 m** in its ordinary-region neighbour. Both have 40 m clear width. Owner identity does not select the grammar; context and city-centre intensity do.

## 3. Real Runtime Captures

Task GROWTH-02B, seed 6202, Manhattan DNA, policies G01B + G02A/G02B, east drag above. These are browser captures with identical before/after cameras.

![Before: DNA base massing](../../assets/screenshots/procedural-mini-world/growth-02b-a-area-before.png)

![After: contextual street walls and courtyard organisations](../../assets/screenshots/procedural-mini-world/growth-02b-a-area-after.png)

![After: courtyard case](../../assets/screenshots/procedural-mini-world/growth-02b-b-courtyard-after.png)

Additional runtime captures and captions are indexed in [verification JSON](../../../experiments/directional-growth/evidence/growth-02b-verification.json), including corner/street-wall, ineligible waterfront, seam, debug, footprint and extrusion views.

## 4. Four-Seed Evidence

Seed 6202 uses east, south and north drags, in that order from the original centre. Other seeds use one east drag from their own origin centre, with the same 2,048 m growth intention.

| Seed | Perimeter blocks | Street-wall blocks | Base blocks | Failed realised courtyard candidates correctly reverted |
| --- | --- | --- | --- | --- |
| 6202 | 183 | 254 | 8 | 10 |
| 1009 | 75 | 169 | 3 | 0 |
| 4242 | 58 | 102 | 4 | 1 |
| 777 | 1 | 84 | 0 | 0 |

All **317 retained perimeter blocks** have measured courtyard clear width ≥14 m. Median courtyard clear width is 40 m for seeds 6202/1009/4242 and 42 m for seed 777. Perimeter coverage medians are 0.40; street-wall coverage medians are 0.64/0.66/0.63/0.64 respectively.

The initial implementation passed the dimension tests but failed actual enclosure in **11 of 328** perimeter candidates. The completed implementation validates realised footprints and records the failure as a hard ineligibility reason before deterministically selecting the street-wall fallback. Tests retain these cases as regression evidence.

## 5. Scope and Limits

- Every region's road, parcel and committed-building signature and every seam signature match G02A; morphology is an owner-specific building view. No road, block or lot boundary is edited.
- No duplicate visible lot ownership, footprint vertex outside its lot, self-intersecting footprint, or wet footprint vertex was measured. Minimum measured distance from footprint vertices to parcel boundaries is 0.15 m.
- Courts are real unbuilt space, but **not fully sealed rings**. Existing lots have roughly 1 m gaps and a 4–5 m unparcelled strip reaching the avenues. Enclosure is measured on a 0.5 m raster with **5 m opening tolerance**; clear width is a raster distance estimate, not an exact inscribed-circle measurement.
- Waterfront context excludes perimeter organisation; dedicated waterfront adaptation rule D is not implemented. Existing shoreline-cut parcels and terrain restrictions remain authoritative.
- Mixed Local DNA and unsupported owner chains are refused with reasons. Density intensification still cannot regenerate ordinary growth regions; the morphology pass itself can reproduce and regenerate supported single-DNA ordinary regions. See the verification report for this distinction.
- Human playability, engagement, real-device performance and architectural acceptance remain **Pending verification**. No user-study outcome is claimed.
