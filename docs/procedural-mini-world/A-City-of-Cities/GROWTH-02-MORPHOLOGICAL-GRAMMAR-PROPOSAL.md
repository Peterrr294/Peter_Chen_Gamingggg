# GROWTH-02 Morphological Grammar: Proposal

- **Date:** 2026-11-17.
- **Status:** architecture proposal only. Nothing in this document is implemented, and GROWTH-02 is not started.
- **Basis:** the measurements in [GROWTH-01A-GEOMETRY-AUDIT.md](./GROWTH-01A-GEOMETRY-AUDIT.md) (sections 2 and 5) and [GROWTH-01A-NETWORK-FAILURES.md](./GROWTH-01A-NETWORK-FAILURES.md).
- **Principle:** a richer city should come from coherent spatial relations between lots, streets, blocks and water, not from more randomly shaped buildings. The three behaviours below are **responses to measured conditions**, never styles that a user picks.

## 1. Problem in One Paragraph

Today one DNA rule builds every lot alone (audit, section 2):
- the same setback is applied on all four lot edges;
- footprints are capped at 26 m depth;
- 8 % of lots are left empty at random;
- containment forbids building on a shared lot line.

The result is the same 1.8 m side gap and 1.4 m front offset on every street. Nothing reacts to the following conditions:
- the road class;
- the block depth;
- a corner;
- the water edge.

The missing piece is a layer that reads the **relations** of a lot and decides its building envelope before the footprint is drawn.

## 2. Architecture

Insert one pure stage between parcels and buildings. Terrain, network, blocks and parcels stay unchanged:

```
parcels ──► 1 Edge Context ──► 2 Grammar ──► 3 Envelope ──► BuildingGenerator (existing, via an envelope hook)
              (measure)          (decide)       (geometry)       (footprint, height, validation)
```

**1. Edge Context (measure; no decisions).** For every lot edge, it records:
- **kind:** road frontage / party line (shared with a neighbour lot) / rear line / water edge / region edge;
- **road class;**
- **block-face id;**
- **lot and block measures:** block depth across the face, distance to water, corner angle, slope, density level.

Much of this exists already: frontage lines, `frontages`, `canalFrontage`, corner lots, block metrics and HYBRID-06 density. Party lines need one addition: the shared lot boundary **before** the 0.25 m inset.

**2. Grammar (decide; deterministic, ordered rules).**
- **Input and output.** Each rule is `condition(context) → envelope operator`. It works on a **block face** or a **block**, not a lot, so neighbours are coordinated by construction.
- **Order.** Rules fire in a fixed priority:
  1. water;
  2. block;
  3. face;
  4. lot default.
- **Conflicts.** The first match on an edge wins. The record lists which rule fired and why, as the HYBRID-08 rule order does.

**3. Envelope (geometry).** The output per lot is:
- the build polygon;
- a build-to line (front);
- party edges where a zero setback is allowed;
- optionally a void polygon (court).

The existing `BuildingGenerator` still makes the footprint inside the envelope, and still runs its containment, plinth and water checks. Party edges are the only exemption from the side setback.

**Determinism and identity.**
- Rules use no new random streams. Where a choice is needed, the existing stable lot key seeds it (07.1a identity).
- An unchanged block gives an unchanged envelope.
- So building-only regeneration (GROWTH-01 intensify) keeps working.

## 3. The Three Behaviours as Rules

| | A · Continuous street wall | B · Perimeter block / courtyard | C · Waterfront adaptive fabric |
| --- | --- | --- | --- |
| **Condition (measured)** | Face fronts a primary or secondary road, density level ≥ θ_wall, and ≥ 2 adjacent lots on the face are buildable | Block depth across both faces ≥ 2 × wall depth + minimum court (e.g. ≥ 2 × 14 + 12 m), block aspect ≤ 2.5, density ≥ θ_block | Lot edge within d_water of water, with land-road access elsewhere on the lot |
| **Operator** | One build-to line per face (the face median of the road-edge offset); party edges at 0 m setback; random vacancy suppressed on that face | Ring of depth D along every road face of the block, the inner remainder becomes one shared court; corner lots get an L-shaped envelope joining both faces | Keep a public edge strip of width s_quay along the water; a lower height cap within the strip's band; the lot's secondary frontage faces the water |
| **Uses existing** | Frontage lines, `frontages` road class, HYBRID-06 density, HYBRID-08 Mixed Use precedent (0.15 m) | Block polygons and `BlockRefinement` metrics; Fez `courtyard` ring (lot scale) | Shoreline term, `canalFrontage`, `waterfrontReserve`, HYBRID-08 Waterfront Commons |
| **What it measurably changes** | Street-wall coverage within 1 m of the build-to line (audit: 0 % within 1 m, 91 % within 3 m) and party-gap length per face (audit: 1.8 m × lots) | Court area share per block; rear-void length (audit: 5 m strips) | Share of water edge that is public, height step at the water, number of water-facing frontages |
| **Fails safely when** | A lot is not buildable → the wall breaks there, reported | The court would be below the minimum → falls back to face rules | No land access → the lot stays reserve, reported |

**Corners.** The audit found the `cornerFrontage` label with no geometry. Corners belong to A and B:
- A gives one envelope that turns the corner, so both faces' build-to lines meet;
- B gives the L-shaped ring piece.

## 4. Public Parameters (≤ 10, each spatial)

| # | Parameter | Spatial meaning |
| --- | --- | --- |
| 1 | `wallDensity` θ_wall | Density level above which a face holds a street wall |
| 2 | `wallRoadClass` | Lowest road class that carries a street wall |
| 3 | `buildToTolerance` | m; how far a lot front may sit from the face build-to line |
| 4 | `blockDensity` θ_block | Density level above which a block becomes a perimeter block |
| 5 | `ringDepth` D | m; depth of the perimeter ring |
| 6 | `minCourt` | m; smallest inner court width |
| 7 | `waterBand` d_water | m; lots within this distance of water respond to it |
| 8 | `quayWidth` s_quay | m; public strip kept along water |
| 9 | `waterHeightCap` | floors; height cap inside the water band |

DNA supplies default values; the conditions decide where each applies. A Manhattan block can therefore become a street wall on an avenue and stay as separate lots on a lane.

## 5. Shared-Module Changes Needed (Approval Required)

1. **`seed-terrain/BuildingGenerator.js`:**
   - an opt-in `envelopeAt(parcel)` hook, as `ruleAt` is today;
   - party edges exempt from the side setback;
   - `frontSetback` measured separately from `sideSetback` (fixes the audit's 1.4 m offset under a 0 m rule).
2. **`seed-terrain/ParcelGenerator.js`:** expose the shared lot lines (pre-inset) per lot. This is read-only data, so the existing outputs are unchanged.

Both changes are opt-in. With the hook absent, every signature must stay identical: the first test of GROWTH-02, as EXPLORE-01 did for `composedChunk`.

## 6. Smallest First Step (Proposed GROWTH-02a)

1. **Scope.** Implement **A only**, in an isolated experiment, on the three measured regions.
2. **Gate 1, Node.** With the grammar off, all buildings signatures are identical. With it on:
   - roads and parcels are unchanged;
   - street-wall coverage within 1 m rises on qualifying faces only;
   - lanes and unqualified faces are unchanged.
3. **Gate 2.** Building-only regeneration in GROWTH-01 still reproduces its base call first.
4. **B and C.** Add them later, one per task, each with its own measure from section 3.

## 7. Network Prerequisites (Not Grammar)

The morphology work does not fix directional growth stopping early. That needs the two proposed patches from the network report, each a separate approved task:
- **Gate edge rule.** Count an edge only where the land strip, across it, reaches the root. This corrects the north misclassification.
- **Generator link pass.** Change the 150–200 m band and the straight-line water skip. This links the east orphans.
