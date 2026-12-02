# GROWTH-01D Cross-Region Block Completion (Seam Healing)

- **Date:** 2026-11-18.
- **Authorization:** narrowly scoped cross-region block completion with local parcel and building regeneration (opt-in). The G01C reservation rule stays as the interim state of an open frontier.
- **Companions:** [GROWTH-01D-GEOMETRY-EVIDENCE.md](./GROWTH-01D-GEOMETRY-EVIDENCE.md), [GROWTH-01D-REGRESSION.md](./GROWTH-01D-REGRESSION.md). Basis: [GROWTH-01C-GEOMETRY-ALIGNMENT.md](./GROWTH-01C-GEOMETRY-ALIGNMENT.md).
- **Not committed, not deployed.** GROWTH-02 not started. The `BuildingGenerator` envelope API is not used and not added.

## 1. Source Audit (Phase 0)

| Question | Finding |
| --- | --- |
| Where are blocks, parcels and buildings made? | `WorldContext.growthUrban`: `generateBlocks` → `generateParcels` (Local DNA `targetAt`) → `generateBuildings` (Local DNA `ruleAt`, inherited height centre), then `vacateBuildings` on ramp corridors (`RoadRampPlanner`). |
| Can a region's urban chain be repeated through public interfaces? | **Yes, when its Local DNA is a single prototype.** Seed 6202 `c_-4_0`, `c_-3_0`, `c_-2_0`: blocks, parcels and buildings reproduce the stored signatures exactly without the private `traitField`. **No, for a mixed Local DNA.** Seed 4242 `c_-3_3` is Manhattan 0.87 / Venice 0.13 (`traitField` is private in `WorldContext`). |
| What do the generators need? | Per-node terrain arrays (height, water surface, water mask, slope, buildable mask), the analysis suitability mask (optional), a road graph (edges with points, kind, width, class) and the DNA match. |
| Region state and undo | `GrowthSession` holds per-region layers, building overrides and a snapshot stack (Maps copied by reference). Generated outputs are never mutated. |
| Baseline (seed 6202, G01B + G01C, east) | Hash `c004efb3`. Region-edge reserve on the `c_-3_0 \| c_-2_0` edge: 23 strips, 3,830 m². Parcels and buildings per region are in the evidence file. |

`git status` before the task is in `experiments/directional-growth/evidence/growth-01c-git-status-baseline.txt` plus the files listed in section 6. Unrelated changes were kept.

## 2. Strategies Compared (Phase 2)

| Criterion | A · Transactional seam reconciliation | B · Canonical world-space planning |
| --- | --- | --- |
| Compatibility with current modules | Uses `generateBlocks` / `generateParcels` / `generateBuildings` / `vacateBuildings` as they are, on a stitched window | Needs the region generator (`WorldContext.generateChunk`) to see neighbours or a shared plan, and changes to generation order and inputs |
| Determinism | A pure function of two committed regions (stored terrain, roads, seeds) | Deterministic only if the planning extent is fixed before any region exists |
| Region ownership | Seam-owned objects; regions hide only the replaced fragments | A block could belong to a region that does not exist yet |
| Existing buildings | Only the fragments' parcels and buildings change | Every region generated after the change differs from its earlier self |
| Dependencies, undo, replay | The seam depends on exactly two regions; it is part of the growth event, so undo and replay come for free | The plan would have to be re-validated when regions are added or removed |
| Performance | One window run per new shared edge (2–7 s) | Paid at every region generation |
| Legacy compatibility | Opt-in; nothing changes unless a session uses `g01d` | Breaking for every growing world |

**Selected: A.** It is the least invasive option that gives authentic geometry, because the block is rebuilt by the same generators from both regions' real roads, water and terrain. It needs no change to any shared module.

## 3. Mechanism (`experiments/directional-growth/seamHealing.js`)

1. **Reproduction gate.** For both regions, the public chain must reproduce the stored blocks, parcels and buildings signatures exactly (cached per region state). Otherwise the seam is refused: "rule not public". No substitute rule is ever used.
2. **Seam window.**
   - A 1,024 m terrain window centred on the shared edge, stitched node by node from both regions' own fields. The shared edge row is identical in both, so the window terrain is the world terrain.
   - Its network is both regions' road edges, with ids remapped and every new id mapped back to (region, edge).
3. **Existing chain on the window:** `generateBlocks`, then `generateParcels` (G01C), then one `generateBuildings` call for the completed blocks (so "largest parcel of the same block" sees the whole block), then `vacateBuildings` when a region has ramps.
   - **Seed:** the older region's urban seed.
   - **Height centre:** the city's centre (both regions must agree).
4. **Cross-region blocks.** A window block that reaches at least 1 m into both regions and is not clipped by the window.
   - **What cannot merge.** The window block field is built from both sides' road corridors, water and terrain, so fragments separated by a road, water or unbuildable land are never joined.
   - **Refused:**
     - corner blocks that also reach another region edge (they cannot be completed from two regions);
     - fragments that do not make up the window block (area difference > 3 %);
     - different cities, different DNA, different height centres.
5. **Validation, all-or-nothing per seam.** Each new parcel must:
   - lie inside its block;
   - have a valid polygon;
   - have street frontage on a committed road.

   Each new building must:
   - lie inside its parcel;
   - stand above the shoreline;
   - be clear of every kept building.

   One failure refuses the whole seam.
6. **Commit** (`GrowthSession.healSeams`). Each new shared edge of a growth event is processed in a fixed order, within the same event. A healed seam stores:
   - its parcels and buildings (seam-owned, depending on its two regions);
   - the removed fragment parcel and building ids per region;
   - the approved area (the completed block polygons);
   - an old → new parcel mapping by geometry, and its signature.

   Regions show their own objects minus the removed ones, plus the seam objects (`renderOf`). Generated region outputs are never modified.

## 4. Growth History (Phase 5)

| State | Behaviour |
| --- | --- |
| Only one region | Nothing is healed; G01C frontier strips stay reserve |
| A neighbour is committed | Its new shared edges are healed inside the same growth event (an explicit, recorded change to the older region's parcels and buildings) |
| Undo | The event's snapshot includes the seam map, so the new region and every seam correction of its neighbours are restored exactly |
| Replay | Same events → same seams, ids and hashes (seam ids `seam:<a>\|<b>`, block ids from geometry) |
| Save / reload | The session is persisted as seed + policies + events; reload by replay reproduces it (T17) |

**Identity:**
- Unaffected parcels and buildings keep their ids.
- Replaced parcels map to new ids by geometry (`mapping: [{ from: '<region>/<parcel id>', to: [...] }]`), never by array order.

**State hash:** gets one row per seam, only when seams exist, so all earlier hashes are unchanged.

**Intensify:**
- A seam-healed region is not regenerated building-only.
- A region with intensified buildings is not healed: either change would silently discard the other.

## 5. DNA and Spatial Context (Phase 6)

| Case | Handling | Verified |
| --- | --- | --- |
| Same-DNA street blocks (Manhattan) | Healed | Yes: seeds 6202, 1009, 4242 |
| Waterfront | Water in the window keeps fragments apart; no parcel on water, no building below the shoreline | Yes (checks) |
| Irregular or oblique roads (G01B link roads) | Part of the window network like any road | Yes (6202 `c_-2_0`) |
| Mixed Local DNA (seed 4242 `c_-3_3`, Manhattan 0.87 / Venice 0.13) | **Refused by the reproduction gate:** its parcel rule (`traitField`) is not public | **Refusal verified; healing a mixed-DNA seam is an unverified capability** (needs the trait rule exported from `WorldContext`, a separate approval) |
| Different DNA, different city | Refused (real boundary) | By rule (no such seam occurred) |

## 6. Files

**New (isolated):**
- `experiments/directional-growth/seamHealing.js`;
- `scripts/growth-01d-checks.mjs`;
- `scripts/evidence-growth-01d.mjs`;
- `scripts/verify-growth-01d.mjs`.

**Changed (GROWTH experiment only):**
- `GrowthSession.js`: policy `g01d`, seam map, `healSeams`, `renderOf`, `parcelsOf`, the reproduction cache, and the hash, snapshot and intensify guards;
- `growthWorker.js`: seam-aware region data, re-sending regions after healing and after undo, the `?debug=seams` data;
- `main.js`: page default `g01d`, the outline view.

**Shared modules changed: none.** `NetworkIntegrity.js`, `TunnelPlanner.js`, `networkStrategies.js` and `ParcelGenerator.js` keep their GROWTH-01B / 01C state.

**Compatibility:**
- Healing runs only with `geometryPolicy: 'g01d'` (class default `legacy`; the page default is `g01d`).
- `?geometry=g01c` and `?geometry=legacy` restore earlier behaviour.

## 7. Can GROWTH-02 Begin?

**Yes, for same-DNA regions,** on G01B + G01D. Completed seam blocks are ordinary blocks whose parcels front real streets on both sides of the former edge.

**Open items GROWTH-02 must respect:**
- **Mixed Local DNA seams stay refused** until the trait rule is public.
- **Corner blocks reaching a third region edge** are not completed (see the evidence note).
- **Seam-healed regions are excluded** from building-only intensification.
