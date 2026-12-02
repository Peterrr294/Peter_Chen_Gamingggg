# GROWTH-01E Composable Regeneration

- **Date:** 2026-11-18.
- **Question:** can a seam-healed block undergo building-only regeneration without competing geometry copies, while staying atomic, undoable and replayable?
- **Companions:** [GROWTH-01E-PERFORMANCE.md](./GROWTH-01E-PERFORMANCE.md), [GROWTH-01E-VERIFICATION.md](./GROWTH-01E-VERIFICATION.md). Basis: [GROWTH-01D-SEAM-HEALING.md](./GROWTH-01D-SEAM-HEALING.md).

## 1. Why They Excluded Each Other in GROWTH-01D

| Direction | Cause in the 01D code |
| --- | --- |
| Seam → regeneration | `runIntensify` iterated regions only, and regenerated a region from `L.city.parcels`, all its lots, including the fragments a seam had replaced. That would have recreated buildings the seam had removed: two competing copies. Seam-owned lots had no regeneration path at all. |
| Regeneration → seam | A seam plan builds the completed block's buildings at density level 0. Healing an intensified region would silently discard its density change. |

## 2. Ownership Model (One Authoritative Copy)

| Object | Owner | Where it lives | Building-only regeneration |
| --- | --- | --- | --- |
| Roads, blocks, terrain | Region | `layers` (generated, never mutated) | Never touched |
| Lots of a region | Region | `layers.city.parcels` minus the fragments a seam replaced (`parcelsOf`) | — |
| Lots of a completed seam block | Seam | `seams.get(seamId).parcels` | — |
| Buildings of a region | Region | Override for the region if regenerated, else `layers`; minus replaced fragments (`buildingsOf`) | Yes (origin only, as before), on its visible lots |
| Buildings of a completed seam block | Seam | Override for the seam if regenerated, else `seams.get(id).buildings` (`seamBuildingsOf`) | **Yes (new)** |

**Rules:**
- **One override map** (`overrides`) keyed by owner id: a chunk id or a seam id. A building is shown from exactly one place: `renderOf(region)` is the region's own visible buildings plus the buildings of every seam touching it.
- **Lots and roads are inputs only.** The same lot objects are passed in and the roads are never read for writing.

## 3. Regeneration of a Seam-Owned Block

1. **Inputs.** `seamBuildingContext` rebuilds the exact inputs the seam's buildings were made with:
   - the stitched window terrain of its two regions (the stitch is 5 ms; nothing heavy is stored);
   - the older region's seed;
   - the city height centre;
   - the ramp vacate step.
2. **Reproduction first.** The level-0 call must reproduce the seam's committed buildings exactly (complete objects). Otherwise the owner is "not supported" and nothing changes.
3. **Regeneration.** `generateBuildings` runs with the existing `ruleAt` hook: the HYBRID-06 `modulateRule(DNA rule, level)`, with levels accumulated per owner.
4. **Provenance in the event record:**
   - event id and owner;
   - rule;
   - changed, added and removed lot ids (the diff is by footprint and height, never by id alone);
   - before/after floors and floor area.

**Regions that already have seams.** They regenerate their visible lots, after an exact reproduction of those lots. Growth regions stay "not supported" for their own lots, because their Local DNA rule is private (unchanged since GROWTH-01A). Their seam-owned blocks are supported.

## 4. Atomicity

- **An event commits as a whole.** `apply` now restores the exact pre-event snapshot on any exception (T9 forces one after the origin had already been regenerated in the same event).
- **Seams stay atomic per seam** (unchanged).
- **Undo** restores the snapshot (layers, seams, overrides); **replay** reruns the events.

## 5. Event Orders

| Order | Supported | Behaviour (verified) |
| --- | --- | --- |
| Growth → seam healing → building regeneration → undo → replay | **Yes** | The seam block is regenerated (seed 6202: 102 changed + 1 added, all inside the field; floor area 954,839 → 1,038,654 m²). Undo restores the exact prior state. Replay gives the same hash (`c1987415`). |
| Growth (with seams) → regeneration of a region with seams | **Yes** | The origin regenerates its visible lots; its seam objects are untouched (T6c) |
| Building regeneration → neighbour growth → seam healing | **Refused explicitly** | The seam touching the regenerated region is refused ("a region has intensified buildings: healing would discard them"); the earlier regeneration is preserved unchanged; other seams of the event heal (T6b) |
| Seam regeneration → later growth touching the same seam | n/a | Seams are per shared edge; a new region forms new edges and the existing seam is not replanned |

**Why the reverse order is refused, not supported.** Supporting it would mean carrying the density levels of one owner (the region) into a new owner (the seam) whose lots differ: a lot can span the former edge. A level is a function of position and events, so this is possible, but it needs a rule for merging the two owners' event histories. That is a design decision for GROWTH-02 density work, not a safe default.

## 6. Capacity Accounting (Inputs for Later Density Comparisons)

Measured separately (`growth-01e-evidence.json`, `growth-01e-verification.json`):

| Change | Where it is recorded |
| --- | --- |
| Lot area from seam healing | Per seam: `parcelAreaM2 [before, after]` |
| Building footprints and floor area from seam healing | Per seam: `buildings`, `floorAreaM2 [before, after]` |
| Floor area from building regeneration | Per event and owner: `floorAreaM2 { before, after }`, `floors` |
| Changes outside the affected area | 0 (T8: every building outside the provenance list is identical) |

The GROWTH-01D floor-area variations are kept as measured outcomes: no normalisation was applied.

## 7. Files

- `experiments/directional-growth/seamHealing.js`: `seamBuildingContext`.
- `experiments/directional-growth/GrowthSession.js`:
  - the owner loop in `runIntensify`, with `regionSupportOf` and `seamSupportOf`;
  - `seamBuildingsOf` and the override-aware `renderOf`;
  - seam rows in the state hash that include a seam override when present;
  - the atomic `apply`.
- `experiments/directional-growth/growthWorker.js`: re-sends both regions of a regenerated seam.

**`BuildingGenerator` API: unchanged.** The existing `ruleAt` hook is enough.
