# GROWTH-01B Origin-Region Baseline Defect Report

- **Date:** 2026-11-18.
- **Region:** origin `c_-4_0`, seed 6202, Manhattan DNA.
- **Status:** audit only. The origin region is **not** regenerated.
- **Run:** `node scripts/audit-growth-01b-origin.mjs`, output `experiments/directional-growth/evidence/growth-01b-origin-baseline.json`.
- **Companions:** [GROWTH-01B-NETWORK-REPAIR.md](./GROWTH-01B-NETWORK-REPAIR.md), [GROWTH-01A-GEOMETRY-AUDIT.md](./GROWTH-01A-GEOMETRY-AUDIT.md).

## 1. The Reported 66 Parcels

GROWTH-01A reported 66 of 1,445 lots (4.6 %) whose frontage roads the city root does not reach.

**Method.**
- The road components of the origin were classified with the G01B land-traversal classifier: the same function as the corrected gate, given the terrain of every committed region.
- Each lot then takes the class of its frontage roads.

| Class | Lots | Built | Road piece | Piece class | Evidence |
| --- | --- | --- | --- | --- | --- |
| Root access | 1,379 | — | root component | rootConnected | — |
| **Truly orphaned** | **41** | 37 | `c_-4_0:n50` (234 m): 18 lots, 15 built; `c_-4_0:n62` (285 m): 23 lots, 22 built | orphan | Passable land joins both pieces to root roads inside `c_-4_0` |
| **Valid isolated land** | **25** | 23 | `c_-4_0:n48` (251 m) | geographicSlope | Land joins it to the root roads, but every such path crosses slopes above the DNA limit |
| Access misclassified by the old root assumption | **0** | — | — | — | No lot has a secondary frontage on a root road; no piece's class depends on the edge shortcut |

## 2. Why the Origin Has Them

**The generator's own record** (03.2 connectivity decisions of `c_-4_0`):
- the pieces of 286, 251 and 234 m were each **unresolved: "crosses existing network"**;
- the origin core is generated without the growth prune rule (no inherited roads), so the pieces were kept, unlinked.

**Cause.** This is cause C4 of the repair note: a link rejected for touching the roads it joins. The origin was generated before any policy applies, and the brief forbids regenerating it, so G01B does not change it.

## 3. After Growth (G01B Session)

| State | Root access | Orphaned | Isolated land | Note |
| --- | --- | --- | --- | --- |
| Initial | 1,379 | 41 | 25 | — |
| After east | 1,379 | 41 | 25 | No change |
| After north | **1,404** | 41 | **0** | The city root reaches `n48` through `c_-4_-1` (a recorded neighbour join), so its 25 lots gain real access. This is new connectivity from growth, not a reclassification. |
| After south | 1,404 | 41 | 0 | No further change |

The 41 orphaned lots stay orphaned in every state. They need a link inside the origin region itself.

## 4. Recommended Future Correction (Not Done)

1. **Versioned origin regeneration (G01B-origin).**
   - Generate the origin core with the G01B connectivity policy, including anchoring at true contacts.
   - Under that policy the pieces `n50` and `n62` would get links if their routes pass the same rules.
   - **Cost.** This changes the origin signatures and every downstream GROWTH hash, so it must be a new versioned world (new evidence, old hashes kept as history), never a silent change.
2. **Until then:**
   - the 41 lots are reported as orphaned access in any morphology or access metric (GROWTH-02 must exclude or flag them);
   - the 25 lots of `n48` count as isolated land until a growth event connects them.
3. **Gate coverage.** The integrity gate checks growth candidates only. A one-time origin check with the same classifier should be part of world initialisation in a future versioned world.
