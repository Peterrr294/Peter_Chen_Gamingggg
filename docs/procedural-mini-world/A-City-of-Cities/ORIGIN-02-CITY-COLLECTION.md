# ORIGIN-02 City Collection

- **Task:** ORIGIN-02, 2026-11-10.
- **Status:** Implemented with ORIGIN-04 (same code, same verifier). **Pending human review.** Not committed. Details and evidence: [ORIGIN-04](./ORIGIN-04-URBAN-DNA-EVOLUTION.md).
- **Run it:** `/experiments/city-of-cities/index.html?world=origin`.
  - Origin city selector: Manhattan, Fez, Venice.
  - Enabled City Collection switches: Verified prototypes only.

**Step 0 check of ORIGIN-01:**

| Item | Status |
|---|---|
| Origin city selection | Yes |
| Real outward growth from the origin | Yes (seed 6202 to step 20; 6201 stalls at step 6, site) |
| Terrain meshes on demand | Yes (committed chunks plus a faded preview) |
| Inheritance of roads and morphology | Yes (road fronts, grid anchor) |
| Same-seed determinism | Yes |

## 1. Files Changed

See ORIGIN-04, section 1. ORIGIN-02 itself adds:
- the City Collection: `urbanDNA.js`, `growablePrototypes`;
- the collection switches in `main.js`.

## 2. Six Cities: Availability

| Prototype | Family | Engine strategy | Status | Evidence |
|---|---|---|---|---|
| manhattan | Grid (F2) | grid | Verified | WORLD-02 / 04, ORIGIN-01 / 04 |
| chicago | Grid (F2) | grid | Verified | WORLD-01 |
| fez | Organic / Terrain (F4) | organic | Verified | WORLD-02 / 04 |
| lisbon | Organic / Terrain (F6, F4) | organic | Generator Supported (not verified in the growing world) | none |
| venice | Water-Based (F1) | canalStreet | Verified | WORLD-03 / 04 |
| amsterdam | Water-Based (F1) | canalStreet | Generator Supported (not verified in the growing world) | none |

No generator was copied: six profiles run on three existing strategies.

## 3. Origin Selection

- One origin city. No other city core is placed.
- The terrain seed is unchanged.
- Other DNAs can only enter through growth (section 4).

## 4. Growth Behaviours (from the real Generation History)

| Behaviour | Rule | Observed (seed 6202 / 6201 / 6203) |
|---|---|---|
| A. Continuation | Shares inherited from committed neighbours; no enabled prototype suits the cell better | 14 / 3 / 15 regions |
| B. Environmental Adaptation | A better-suited prototype (existing growth evaluation of the cell) pulls the shares, by at most 0.25 per step; lots and buildings change through the existing per-position rules | 6 / 2 / 5 regions |
| C. Morphological Transformation | Dominant changes only through a supported road transition (grid → organic) | **Not Observed** in 20 steps; shown by a Controlled Test (ORIGIN-04) |

## 5. Inheritance

- The mean of the committed neighbours' shares, read in stable order.
- No per-chunk random choice, and no chunk-id or rectangle rule.
- Every region records its parent and neighbours.

## 6. Environmental Suitability

- It uses the existing growth evaluation (terrain, water, infrastructure, urban fit) per prototype on the real cell.
- Water-based DNA is invalid without enough real water ("water required"), so Venice never enters a dry region.
- These are experimental hypotheses, not absolute rules.

## 7. Three Seeds

See ORIGIN-04, section 8:
- 6202: 20 of 20, Fez share up to 0.39;
- 6201: stall at step 6;
- 6203: 20 of 20, Fez share up to 0.20.

## 8. Screenshots

See ORIGIN-04, section 9: origin, steps 5 / 10 / 20, inheritance and adaptation.

## 9. Hard Boundaries

- No coverage drop at inner edges.
- The road strategy is still per region, so a strategy change would follow a chunk edge.
- The height step at 2 DNA-different edges is recorded as a FAIL (ORIGIN-04, section 11).

## 10. Determinism

Identical replay on seed 6202.

## 11. Known Limits

- No natural transformation in 20 steps.
- Venice is enabled only on request (`&collection=…venice`) and is not verified with the resolver.
- Lisbon and Amsterdam are not growable until verified.
