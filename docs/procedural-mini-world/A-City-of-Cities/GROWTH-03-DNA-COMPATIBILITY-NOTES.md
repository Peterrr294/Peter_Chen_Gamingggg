# GROWTH-03 DNA Compatibility Notes (Assessment Only)

- **Date:** 2026-11-18.
- **Status:** design notes for later review. Nothing here is implemented. No new DNA nucleus, world-scale DNA propagation or topology blending was started.
- **Basis:** the GROWTH-02B grammar ([GROWTH-02B-MORPHOLOGY-GRAMMAR.md](./GROWTH-02B-MORPHOLOGY-GRAMMAR.md)).

## 1. What Is Already Shared

The G02B engine has three stages, and only the third is Manhattan-specific:

1. **Block context** (`blockContexts`). It reads the following from authoritative geometry, for any DNA:
   - block shape;
   - fronts and their road classes;
   - corners at real intersections;
   - region and water edges;
   - lot depth and frontage;
   - city-centre intensity.
2. **Eligibility** (`eligibility`). Hard geometric tests per rule, with the reasons recorded.
3. **Policy** (`MORPHOLOGY_POLICY[dna]`):
   - rule preference order;
   - density allocation;
   - numbers per rule;
   - seeded variation.

The building generator, its `ruleAt` hook, the reproduction gates and the owner and undo model are DNA-independent.

## 2. How Venice Would Use the Same Engine

The same rule set with different constraints and priorities. These are examples to test, not decisions:

| Aspect | Manhattan (implemented) | Venice (not implemented) |
| --- | --- | --- |
| Primary front | Street (`primary` / `secondary` road) | Canal front (the lot's `canalFrontage` already exists); street access stays on the road |
| Perimeter eligibility | Fully street-fronted rectangular block, no water edge | Irregular insula: eligibility would accept water edges as a front, and replace rectangularity with a minimum inner-court width |
| Street wall | Continuous to the corner; cornice by intensity | Continuous along the canal; low cornice band (2–6 floors), little height variation |
| Corner | Accent by road classes | Corner on a canal / calle meeting: an accent only where a bridge lands (bridge edges exist in the network) |
| Courtyard | Large, from 14 m rings | Small light courts (the 05.1 Fez rule already carries `courtyard.ringWidth`) |
| Density allocation | City-centre intensity | The same intensity, with a different radius and a flatter range |

The difference lies in which conditions are eligible, what counts as a front, and which rule is preferred. A colour palette or a single "Venice-ness" number would not express it.

## 3. Mixed Regions (Where DNA Meets)

**Today.** A region with a mixed Local DNA is refused by the reproduction precondition (the trait field is private). Its owner keeps its committed buildings, and G02B reports "not supported". This is the honest default.

**A possible later design.** Requires approval of a shared-module interface.
- `WorldContext` exports, per region, the trait field it used (the `parcelAt` and `buildingAt` functions or their sampled levels), versioned and backward compatible.
- The morphology layer then takes, for each block, the policy of the dominant DNA at the block centroid.
- It never blends two policies into one number. A block is either eligible for a rule under the dominant policy or it is not.
- Transitions come from neighbouring blocks choosing different rules, not from averaged parameters.

**Open questions for review:**
1. Is "dominant DNA per block" an acceptable unit of identity, or should a frontage run be the unit?
2. Should a seam between two DNAs stay unhealed (the current GROWTH-01D refusal), or be healed with a declared transition rule?

## 4. What GROWTH-03 Would Need First

1. **A versioned trait-field export from `WorldContext`.** A shared-module change; needs approval.
2. **A second policy entry** (Venice) with its own eligibility for water-fronted blocks: rule D, waterfront adaptation, which G02B did not implement.
3. **A test world** where both DNAs meet inside one growth event, with the same verification battery as G02B:
   - containment;
   - ownership;
   - undo;
   - replay;
   - animation independence.
