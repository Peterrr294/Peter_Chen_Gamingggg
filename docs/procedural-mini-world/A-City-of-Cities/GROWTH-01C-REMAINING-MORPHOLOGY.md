# GROWTH-01C Remaining Morphology (Input for GROWTH-02)

- **Date:** 2026-11-18.
- **Scope:** what still looks discontinuous or repetitive after GROWTH-01C. Each item states why it is not a geometric alignment error and which stage would address it.
- **Companions:** [GROWTH-01C-GEOMETRY-ALIGNMENT.md](./GROWTH-01C-GEOMETRY-ALIGNMENT.md), [GROWTH-01C-VERIFICATION.md](./GROWTH-01C-VERIFICATION.md), [GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md](./GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md).
- **Nothing here is implemented.** GROWTH-02 is not started; the `BuildingGenerator` envelope is not approved.

## 1. Classification of What the Screenshot Shows

| Visible effect | Class (brief, Phase 4) | Measured fact | Owner |
| --- | --- | --- | --- |
| Streets that seem to shift at a region boundary | **None: not an error** | Same axis and world grid phase in every neighbouring pair (0.00 m, 0.00°); paired ports 0.0 m apart, heading change 0.0° (3 seeds, 142 pairs on 20 distinct edges) | — |
| Streets that stop at a region boundary | **B: rule outcome** | Each one: the other region's own land rule (water, or slope above 10° for Manhattan) ends the grid line before the next road; the leftover is < 16 m or unlinked and is removed by rule. 0 missing continuations. | Terrain / DNA (unchanged) |
| Thin 7–8 m lots along region edges | **A: geometric artifact, repaired** | Lots whose depth the region boundary cut (19–49 per grown region) | G01C (this task) |
| Empty bands where those strips were | **B: provisional, by design** | 4,266 m² (`c_-2_0`), 3,080 m² (`c_-3_0`), 7,448 m² (`c_-4_-2`) … | Future cross-region block completion (§3.1) |
| Rows of identical narrow rectangles | **C: missing coordinated morphology** | GROWTH-01A: per-lot footprints, uniform 1.8 m side gaps, 1.4 m front offset, 8 % random vacancy | GROWTH-02 (§3.2) |
| Blocks ending in a dead-end lane at water or slope | **B: valid termination** | Dead ends inside regions are all truncated grid lines at water or slope above the DNA limit | Terrain (unchanged); treatment in GROWTH-02 (§3.3) |
| Link roads at odd angles (green in the debug layer) | **B: valid irregular geometry** | G01B links are grade-limited routes anchored at real junctions | — |

## 2. What GROWTH-01C Did Not Change

- **The origin region and every region committed before the policy.** Their edge strips stay (for example, 24 shallow lots on the edges of `c_-4_0`). Changing them needs a versioned regeneration event.
- **Frontage-run splitting, lot inset and building setbacks.** The audit's 1.8 m gaps are rule values, not misalignment.

## 3. Proposals

### 3.1 Cross-region block completion (precondition for a continuous fabric)

- **The problem.** A block that straddles a seam is computed as two halves, one per region. G01C stops the thin half from becoming sliver lots, but the land stays empty.
- **Proposal.** Once both regions of a seam are committed, run a **versioned seam event**:
  1. rebuild only the blocks that touch that seam, from both regions' roads and terrain;
  2. subdivide them once;
  3. record the event like a growth step, so undo and replay stay exact.
- **Scope of the change.** Roads, and every block not on the seam, are untouched.
- **Approval.** This is the only correct way to fill the strips. It changes committed parcels, so it needs explicit approval and its own regression suite.

### 3.2 Coordinated street-wall morphology (GROWTH-02 A)

- **Existing proposal:** the GROWTH-02 morphological-grammar proposal.
- **This task's measurement.** Lots along a face already share one road-edge line (frontage axis = road axis, p90 0°). The missing parts are the shared build-to line and party walls (envelope interface, not approved).

### 3.3 Frontier and termination treatment

**The problem.** Lanes ending at water or steep ground are valid, but their blocks end abruptly.

**Proposal:**
- an end treatment (turning head or corner lot) as a generator rule keyed to the measured termination cause;
- G01C's `regionEdgeRearM` flag marks the lots that are provisional at frontiers, so morphology metrics can exclude them.

## 4. Can GROWTH-02 Begin?

**Yes, for coordinated morphology inside regions,** under `networkPolicy: 'g01b'` and `geometryPolicy: 'g01c'`.

**Before it starts, GROWTH-02 must:**
- exclude lots flagged `regionEdgeRearM`, the G01C strip reserves and the origin's 41 orphaned lots from its street-wall metrics;
- not try to fill seam strips. That is §3.1, a separate approved task.

**Still unapproved:** the envelope interface.
