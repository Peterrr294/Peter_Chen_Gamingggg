# GROWTH-02B Contextual Block Morphology Grammar

- **Date:** 2026-11-18.
- **Question:** can the same generator give different, context-dependent block organisations (street wall, perimeter block with courtyard, corner emphasis) from shared rules, without new player controls and without changing roads, blocks or lots?
- **Companions:** [GROWTH-02B-SPATIAL-EVIDENCE.md](./GROWTH-02B-SPATIAL-EVIDENCE.md), [GROWTH-02B-VERIFICATION.md](./GROWTH-02B-VERIFICATION.md), [GROWTH-03-DNA-COMPATIBILITY-NOTES.md](./GROWTH-03-DNA-COMPATIBILITY-NOTES.md).
- **Code:**
  - `experiments/directional-growth/morphology.js` (new);
  - `GrowthSession.js` (`geometryPolicy: 'g02b'`);
  - `growthWorker.js`, `main.js`, `construction.js` (page default and debug layer).
- **Preview:** `http://localhost:4173/experiments/directional-growth/index.html`.
  - `?geometry=g02a` shows the GROWTH-02A city (DNA base rule on every lot).
  - `?debug=morphology` tints buildings by the rule that massed them.

## 1. Phase 0: What the Pipeline Offers

| Question | Finding |
| --- | --- |
| Building inputs | `generateBuildings(parcels, fields, cityMatch, config, { identity, centre, ruleAt })`. One building per lot. The footprint is the lot minus a side setback, limited to `maxDepth` from the nearest street front, and its containment is verified. Floors come from the rule's floor range. `ruleAt(x, z)` is called once per lot, at the lot centroid. |
| Determinism | Each lot has its own random stream, keyed by world seed and the lot's stable key. The height reference is the largest lot of the same block. Results are therefore independent of other lots and blocks. |
| Block geometry | Each block carries its polygon, principal axis, adjacent roads (with `roadClass` and frontage length), region-edge and water-edge lengths, and terrain statistics. |
| Lot geometry | Each lot carries its street fronts (road edge, class, length, front polylines), front type (`road` / `corner`), depth and orientation. |
| Road hierarchy | Real classes from the network generator: `primary` (avenues), `secondary` (streets), `lane`, `bridge`. No other classification is used. |
| Land use | None exists (see GROWTH-02A). Nothing in this grammar depends on it. |
| Building-only regeneration | Already existed for the origin and for seams (GROWTH-01E). Ordinary growth regions were refused, because their rule passes through the Local DNA trait field inside `WorldContext`. |
| Undo / ownership | One owner per lot (a region or a seam). Undo snapshots every map. The state hash has one row per owner. |

**Minimum safe interface (no shared-module change).**
- A single-prototype growth region uses the trait field only at identity (GROWTH-01E precondition). Its buildings are therefore the output of the public chain:
  - `generateBuildings` with the region's stored lots, terrain, seed and city height centre;
  - then the ramp vacate step.
- G02B runs that chain first and compares it with the committed buildings, object for object. It regenerates only when they are identical.
- A seam uses its own chain, `seamBuildingContext` (GROWTH-01E), gated the same way.
- No change to `BuildingGenerator`, `WorldContext` or any other shared module was needed. Their hashes are checked in V13.

**Not needed, not done:**
- no new BuildingGenerator API;
- no envelope interface;
- no Local DNA export.

## 2. Model

```
lots (authoritative) → block context → eligibility (hard) → DNA preference → density allocation
                     → seeded variation among valid alternatives → one rule per lot → existing massing (ruleAt)
```

**Context.** One record per block, in world coordinates, from stored geometry only. `blockContexts`:
- **Dimensions:** long and short side in the block's own axis frame; rectangularity (area ÷ axis-frame box).
- **Road classes** along the block.
- **Street-fronted share** of the perimeter.
- **Region-edge and water-edge lengths.**
- **Lots:** count, median depth and frontage; lots without a street front.
- **Frontage runs:** consecutive lots on one road edge, with the road class.
- **Corners:** lots with fronts on two different roads meeting at ≥ 45°, i.e. a real intersection; the classes of the two roads.
- **Intensity:** exp(−d² / R²), with d the distance from the block centroid to the city's own height centre (the centre the building generator already uses).

**Rules** (A–C implemented; D not implemented):

| Rule | Eligible when (hard) | What it sets per lot |
| --- | --- | --- |
| **A · Street wall** | A frontage run of ≥ 2 lots on one street | Built to the front at 0.25 m from the lot line, on every lot (no vacancy gaps). Depth `min(26 m, lot depth − 5 m rear yard)`. One cornice per run from the density allocation, +2 floors on an avenue. |
| **B · Perimeter block** | Block buildable; no region-edge cut; no water edge; rectangularity ≥ 0.85; ≥ 90 % of the perimeter fronted by streets; short side ≥ 2 × 14 m + 14 m; ≥ 8 lots; every lot fronted | Every lot built to a 14 m depth from every street front it has. The ring closes at the avenue ends and corners. One mid-rise cornice for the block. |
| **C · Corner** | A lot at a real intersection (two fronts, two roads, ≥ 45°) | Street wall: the full lot along both streets, the taller of the two meeting cornices plus an accent by the two road classes (avenue + avenue +4, avenue + street +2, street + street +1). Perimeter: the ring depth on both fronts, +1 floor. |
| D · Waterfront | — | **Not implemented.** Water-edge blocks are only made ineligible for B, because the ring cannot close along water. No real test case was needed for A–C. |
| Base | Fallback | The DNA rule, unchanged (05.1). |

**Selection (Phase 3).** Each step is kept separate:
1. **Hard constraints.** The lots and their setbacks; terrain under the footprint (the generator's plinth limit); water (blocks and lots are cut against the shoreline). The generator verifies containment.
2. **Eligibility.** The table above. Every failed condition is recorded as a reason.
3. **DNA preference.** For Manhattan: `['perimeter', 'streetWall']`, then base.
4. **Density allocation.** The perimeter rule is taken only where intensity < 0.5. The dense core keeps street walls even on blocks that could hold a court. Cornices scale with intensity: street walls 8–26 floors, perimeter blocks 5–8.
5. **Seeded variation among valid alternatives.** A block stream keyed by world seed, version, DNA and the block's stable key; it never touches the generator's streams. It picks:
   - the cornice offset;
   - for each street-wall run, one height pattern (flat, alternating ±1 floor, or rising to the corners) and one depth pattern (uniform, or alternating 6 m rear recess).
6. **Realised geometry gate.** `realizeMorphology` measures each candidate perimeter block's actual generated footprints using the stated courtyard method. A candidate without a qualifying void of at least 14 m clear width becomes explicitly ineligible for perimeter organisation. The deterministic plan is rebuilt with that reason, then the existing building chain generates the street-wall fallback. Rules for other blocks remain identical. Four-seed verification found and corrected 11 such candidates; 317 perimeter blocks remain valid.

**Coexistence.** Several relationships coexist in one block:
- a street-wall block has avenue runs (taller), street runs and four corner accents;
- a perimeter block has a ring, corners and a court.

**Provenance.**
- `plan.blocks[]` keeps the context, eligibility with reasons, the chosen rule, why it was chosen, and the variation drawn.
- `plan.parcelRule` keeps the rule and tags for each lot.
- Event records carry each owner's counts by rule and by building.

**Public parameters** (9, each a spatial quantity; `MORPHOLOGY_POLICY.manhattanGrid`):
- `ringDepthM` 14;
- `minCourtWidthM` 14;
- `courtIntensityMax` 0.5;
- `wallDepthM` 26;
- `minRearYardM` 5;
- `wallFloors` [8, 26];
- `courtFloors` [5, 8];
- `cornerAccentFloors`;
- `intensityRadiusM` 1100.

Fixed tolerances (not public): party-wall setback 0.25 m, rectangularity 0.85, fronted share 0.9, minimum run 2 lots, corner angle 45°, minimum 8 lots per block, recess 6 m.

All numbers are prototype assumptions (A), like the 05.1 building rules. None is a measured Manhattan value.

## 3. Where It Runs (Phase 5)

The `g02b` sequence for each growth event:

```
Existing city (origin: morphology once, part of the initial state)
→ directional growth: each committed region gets its morphology before the page sees it
→ seam completion (G01E): each healed seam gets its morphology from its own chain
→ building-only: roads, blocks, lots and committed signatures unchanged
→ undo / replay: the morphology map is in the undo snapshot and the state hash (one ":m<signature>" per owner)
```

**Ownership.**
- The result is stored per owner (`session.morph`), never in the committed layers.
- `buildingsOf` and `seamBuildingsOf` show, in order of precedence: the intensify override, else the morphology, else the committed buildings.
- A seam's removed fragment buildings are filtered by id, as before.

**Intensify.** Composes with morphology: the density modulation is applied to the lot's morphology rule. It never replaces it.

**Explicit rejection.** Morphology on an owner that already has density modifications is refused with a reason, never overwritten. In the current flow this cannot occur:
- new regions and new seams have no modifications;
- a seam with an intensified region is already refused by GROWTH-01D.

**Other DNA** (e.g. Venice) has no policy: the owner reports `none` and keeps its buildings.

## 4. Construction (Phase 6)

- The GROWTH-02A sequence is reused unchanged. Its footprint and extrusion stages draw the region's committed payload, which now carries the morphology buildings.
- The footprint stage therefore shows the rings and their open courts, and the street walls' continuous fronts. The extrusion stage raises corner accents and cornices to their generated heights.
- No stage was added, no land-use stage exists, and the animation sends nothing to the worker.

## 5. Limits

- **Lots never touch.**
  - Lots are about 1 m apart.
  - The parcel generator leaves an unparcelled 4–5 m strip in the middle of each block, which reaches the avenue fronts.
  - Buildings stay inside their lots, so walls have 1.5 m joints and a court opens to the avenue through that strip.
  - Enclosure is therefore measured with a stated opening tolerance of 5 m (see the evidence note). A closed ring would need lot-boundary changes, which are out of scope.
- **Selection is by intensity, not by a land-use model.** The only density signal in the world is the city height centre.
- **Waterfront adaptation (D) is not implemented**; water edges only exclude B.
- **Building-only regeneration of growth regions by intensify** is still refused, as before. G02B proves reproduction for its own pass only.
- **Cost:** reproduction, massing and the realised-courtyard gate add computation; measured event overhead is 2.3–9.3 s across the Node cases. See [verification](./GROWTH-02B-VERIFICATION.md) for the full conditions and browser measurements.
