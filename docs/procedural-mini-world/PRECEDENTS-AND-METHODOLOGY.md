# Precedents and Methodology

*A City of Cities · Cornell Procedural World Building · Fall 2026*

This page explains two things. Part 1 covers the precedents behind the project, what each one leaves unanswered and how REBOOT-01 turns it into a runtime rule. Part 2 describes the testing loop that produced each rule and the failures that forced each change of architecture. Every number on this page comes from the [technical architecture](./REBOOT-01-TECHNICAL-ARCHITECTURE.md), the [experiment log](./FINAL-EXPERIMENT-LOG.md) or the source code.

## Part 1 · Precedents: analysis, critique and transformation

The project uses precedents as **material to take apart**, not as models to copy. For each one, I asked what spatial rule it encodes, what it leaves out, and how that gap could become a testable generator.

| Precedent | What it encodes | Critique: what it cannot do | Transformation in REBOOT-01 | Where to check |
| --- | --- | --- | --- | --- |
| **Giambattista Nolli**, *Pianta Grande di Roma* (1748) | Figure-ground: built mass in black, public void (streets, piazzas, church interiors) in white. | A static engraving of one city at one moment. It records the result, not the rules that produced it, and it cannot change. | Figure-ground becomes a **generative mask**. Each block is subdivided on a 24 × 24 sub-grid per 40 m cell, then court and setback masks carve the public and private voids before extrusion. The 12 City DNA plan cards use a figure-ground and shaded-relief notation (PLAN-02, PLAN-04). | [Parcels and buildings](./REBOOT-01-TECHNICAL-ARCHITECTURE.md) · [12 DNA plans](../assets/screenshots/procedural-mini-world/reboot-01-2d-plans-12cities.png) |
| **1811 Commissioners' Plan** (Manhattan) and **Cerdà's Eixample** (Barcelona, 1859) | An abstract, extendable grid laid over land before it is built, with Cerdà's chamfered blocks and courts. | The grid is uniform and conceptually infinite. Manhattan's plan levelled hills it could not fit, and neither plan has a rule for meeting a different street system. | The grid becomes one shared **40 m lattice that warps** with local DNA influence. Slope gates decide where it may go: ≤28° mean and ≤33° peak for any block (otherwise cliff reserve), and ≤18° mean and ≤26° peak where grid or canal DNA dominates. It stops at cliffs, bends at rivers and blends into neighbouring DNA. | [Slope rules](./REBOOT-01-TECHNICAL-ARCHITECTURE.md) · log entry REBOOT-01-SLOPE-GATE |
| *SimCity* and *Cities: Skylines* | Player-painted zoning and macro-level growth controls (see [ATTRIBUTIONS](../../ATTRIBUTIONS.md)). | One ruleset governs the whole map, and districts end at hard painted borders. Identity is a label, not a spatial field. | Each founded city emits an influence field, `1 - smoothstep(240 m, 1750 m, d)`. Normalized local shares blend streets, parcels and buildings. FUSION-01 proved the result is **initiator-independent**: Manhattan or Venice requesting the same growth gives the same geometry (world hash `3dc20350`). | [FUSION-01 report](./A-City-of-Cities/FUSION-01-REPORT.md) · `INFLUENCE` in [plan.js](../../experiments/reboot-01/core/plan.js) |
| *Townscaper* (Oskar Stålberg) | Local adjacency rules on an irregular grid produce coherent, charming form from single clicks. | Adjacency alone does not create a street hierarchy, hydrology, land subdivision or a reason why a place grows. | Click-to-grow is kept, but every click runs a **five-stage urban pipeline**: placement → network → zoning → morphology → flora and narrative. Agents then move through the network that pipeline produced. | [Generator stages](./REBOOT-01-TECHNICAL-ARCHITECTURE.md) |
| *Microscope* (Ben Robbins) and **Alex McDowell's** world-building practice | A world built through successive interventions, and a world whose narrative follows from its spatial rules. | Both are authored by people at a table or in a studio. Neither keeps a machine-replayable history. | Every action is recorded as a **Found** or **Develop** event. Replaying the log with the same seed and DNA specs rebuilds the world, and **Archipelago** archives several island histories for replay. | [Replay contract](./REBOOT-01-TECHNICAL-ARCHITECTURE.md) · [ATTRIBUTIONS](../../ATTRIBUTIONS.md) |

**What is original.** None of these precedents treats urban identity as a set of overlapping, distance-decaying spatial fields that act on shared terrain. The project's contribution is to **combine** a Nolli-style void logic, a terrain-yielding grid, field-based DNA blending, a staged urban pipeline and a replayable event history. Its central question is what form emerges where two or more cities' rules overlap.

**Limits I record honestly.** The 12 plan cards are schematic per-DNA drawings, not exports of the live world. The City DNAs encode spatial relations and are not measured reproductions of the real cities. Visual quality of the plans is still pending user review (PLAN-04).

## Part 2 · Iterative methodology loop

Every task followed the same loop. I wrote one testable spatial hypothesis and built the smallest experiment that could answer it. An automated verifier then checked it, usually by running the same seed in Node and in a real browser and requiring identical hashes. A failure was diagnosed to its root cause before anything changed. When a failure came from the architecture rather than a parameter, the architecture changed. The [experiment log](./FINAL-EXPERIMENT-LOG.md) records each pass through this loop as one entry.

```mermaid
flowchart TD
    H["1 · Hypothesis: one spatial question per task"] --> B["2 · Build: smallest isolated experiment"]
    B --> V["3 · Automated verifier: same seed, Node hash = browser hash"]
    V -->|pass| R["Record evidence, screenshot and log entry"]
    V -->|fail| D["4 · Failure diagnosis: measure the root cause"]
    D -->|parameter or bug| B
    D -->|architecture limit| P["5 · Architectural pivot: change the model"]
    P --> H
    R --> H
```

### Failure → diagnosis → pivot evidence

| Milestone | Hypothesis | Measured failure | Diagnosis | Pivot |
| --- | --- | --- | --- | --- |
| **Terrain Seam / 06.3a → 06.3a-R** | Independent chunks can be joined by blending a band at each shared edge. | Seed 6201: 12 / 12 edges stepped (up to 296 m). Edge harmonising resolved only 4 / 12. | A 128 m band cannot absorb a 296 m step under 35°. The problem is the missing world-scale terrain, not the band. | One C¹ macro terrain in world coordinates: steps 0, resolved 4 → 7 / 12, road joins 8 → 22. |
| **World Grid 06.2** | Nine preset 1,024 m slots can form one world. | Mountain-adjacent edges stay unresolved on every seed. Roads lacked graph connection even where terrain lined up. | A fixed 3 × 3 layout decides adjacency before the terrain does. | Separate geometry, landform, hydrology and transport status per edge (06.3c), then move to growth. |
| **07.1 City Invasion** | One city's rules can invade a neighbour and leave the rest untouched. | 8.8% of buildings with zero influence still changed. | Index-based ids and shared random streams shift when anything upstream changes. | Spatial ids and local random streams (07.1a): **0 unstable, 0 unexplained** changes. |
| **GROWTH-01C** | Growth regions that look misaligned have broken streets. | Streets were aligned (142 ports at 0.0 m), yet 328 lots were only 7–8 m deep at seams. | Per-region clipping: the computation cell, not the street, formed the rear lot line. | Geometry policy keeps shallow seam lots as reserve. This showed that chunks must stop owning geometry. |
| **CITY-03 (03A–03C)** | One shared morphology grammar can make each DNA read differently. | Venice built-at-water rose 6 → 13 of 19, but parcels covered only 17% of block area. | Density depends on parcelization, which the chunk pipeline fixes upstream. | Morphology must sit on a shared plan, not on per-chunk parcels. |
| **FUSION-01 → REBOOT-01** | Mixed form should depend on place, not on which city asked to grow. | In CITY-03B, Manhattan could grow into a mixed chunk that refused Venice. | The initiator supplied the network, seed and access rule: **origin-owned generation**. | FUSION-01 made growth initiator-independent (hash `3dc20350`). REBOOT-01 rebuilt everything on one shared 40 m lattice with block-level commits. |

### Side-by-side evidence

| Before | After |
| --- | --- |
| ![06.3a edge-harmonised world, seed 6201, with steps left at mountain edges](../assets/screenshots/procedural-mini-world/06-3a-r-world-before.png) | ![06.3a-R world-coordinated terrain, seed 6201, one continuous surface](../assets/screenshots/procedural-mini-world/06-3a-r-world-after.png) |

*Terrain Seam pivot, 06.3a → 06.3a-R. Seed 6201, transition width W 128 m, 3 × 3 World Grid.*

![World Grid 06.2 seam debug with every shared edge coloured by status](../assets/screenshots/procedural-mini-world/06-2-world-grid-seams-debug.png)

*World Grid 06.2 seam debug. Seed 6201, nine fixed 1,024 m slots, raw terrain before any seam correction.*

| Before | After |
| --- | --- |
| ![07.1 invasion boundary close-up at strength 0](../assets/screenshots/procedural-mini-world/07-1-boundary-closeup-before.png) | ![07.1 invasion boundary close-up at strength 100 percent](../assets/screenshots/procedural-mini-world/07-1-boundary-closeup-after.png) |

*City Invasion 07.1. Invasion strength 0% (left) and 100% (right), same camera (`focus=-120,400,620`). The 07.1a stability fix is in the [City Influence note](./03-generative-system/city-influence.md).*

| Before | After |
| --- | --- |
| ![GROWTH-01C network debug at a growth seam before the G01C geometry policy](../assets/screenshots/procedural-mini-world/growth-01c-d-debug-seam-before.png) | ![GROWTH-01C network debug at the same seam after the G01C geometry policy, network unchanged](../assets/screenshots/procedural-mini-world/growth-01c-d-debug-seam-after.png) |

*GROWTH-01C pair D, seed 6202, Manhattan DNA, `?debug=network`. The network is unchanged, which is the finding: streets were already aligned, so the fault lay in lot clipping, not roads.*

| Before | After |
| --- | --- |
| ![CITY-03C Venice window top-down before the pocket grammar](../assets/screenshots/procedural-mini-world/city-03c-b-venice-topdown-before.png) | ![CITY-03C Venice window top-down after the pocket grammar, with waterfront rows](../assets/screenshots/procedural-mini-world/city-03c-b-venice-topdown-after.png) |

*CITY-03C window B, seed 6202, Venice at (−1, 0), radius 110 m, grammar `CITY-03C/pocket-grammar/v1`.*

| Before | After |
| --- | --- |
| ![FUSION-01 intermediate chunk before growth](../assets/screenshots/procedural-mini-world/fusion-01-intermediate-before.png) | ![FUSION-01 intermediate chunk after initiator-independent growth](../assets/screenshots/procedural-mini-world/fusion-01-intermediate-after.png) |

*FUSION-01, seed 6202, intermediate chunk (−3, 1), here requested by Venice. Requesting it from Manhattan gives the same geometry and world hash `3dc20350`.*

![REBOOT-01 seed 6202: Manhattan and Chicago grow on the shared lattice beside the protected massif](../assets/screenshots/procedural-mini-world/reboot-01-slope-gate-fix-after.png)

*REBOOT-01-SLOPE-GATE. Seed 6202, Manhattan (10, 3), Chicago (12, 6), six growth waves. All 73 committed blocks pass the grid slope thresholds, with highest mean 5.7° and peak 22.9°.*

## What the loop taught me

1. **A passing verifier is not an accepted result.** Verifiers check validity and reproducibility, while spatial quality still needs a human review. The log keeps these as separate status words.
2. **The most useful failures were architectural.** Parameter tuning could not fix the seam band, index-based ids, per-region clipping or origin-owned generation. Each one needed a change of model.
3. **Keep old experiments runnable.** Every pivot was compared against an earlier experiment that still ran. That is how the before and after pairs above were made with the same seed and camera.

Related: [Learning Journey](./LEARNING-JOURNEY.md) · [Experiment Index](./EXPERIMENT-INDEX.md) · [Debug Layers](./DEBUG-LAYERS.md) · [Asset and influence disclosure](../../ATTRIBUTIONS.md)
