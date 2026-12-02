# HYBRID-08 Spatial Land Use

- **Date:** 2026-11-15.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-08.mjs`: 22 of 22 (12 Node, 1 protected-file, 9 browser checks);
  - regressions on the final code: HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22 (evidence `hybrid-<task>-regression-after-08.json`);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-08.json`.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-08/`. The 95 protected files are unchanged (P1): the shared generators and their rule files are not modified.
- **Phase 0:** HYBRID-07 was confirmed complete before this task started:
  - its verifier passed 22 of 22, after the N6 locality question was resolved as block-local propagation in the shared generators;
  - all 11 regressions passed, including HYBRID-05 after fixing a scenario-switch slowdown that HYBRID-07 had introduced;
  - the build passed.
- **Principle:** a program is a spatial rule on real lots (what may be built and how it meets the street or the water), not a colour.

## 1. Program Capabilities of the Current Pipeline (Phase 1)

| Concept | Exists in the generators? | Used by HYBRID-08 |
| --- | --- | --- |
| 1. Land-use classification | No. The only parcel classes are frontage type (road / corner), the Manhattan / Venice zone and the canal-frontage estimate | new: designer overrides `R`, `M`, `W` per stable parcel id |
| 2. Building occupation and footprint | Yes: `occupancy`, setbacks and depth of the per-parcel building rule (`ruleAt` hook); footprint containment, plinth and exact-water filters | Residential and Mixed Use set occupancy 1; Commons sets occupancy 0; Mixed Use reduces the side setback |
| 3. Development intensity | Yes: HYBRID-06 density field | kept; the program acts after it |
| 4. Architectural morphology | Yes: HYBRID-07 DNA rule blend | kept; the program acts after it |
| 5. Actual programmed use (activities, interiors, ground-floor uses) | **No.** Buildings are extruded footprints with a floor count | not modelled. Mixed Use only records the geometric street frontage of the building |

Other real geometry used:
- **Lot frontage lines and road class:** from the parcel generator.
- **Land-network connectivity:** from the render edge components.
- **Exact water field `phi_total`:** distance from the water's edge.

## 2. Program Rules (Phase 2)

**Rule order (deterministic):** `rule = program(modulateRule(mixRule(wB), d))`. DNA chooses the logic, density scales it, and the program constrains what is built on the lot. Hard constraints still win: containment, setbacks, the plinth limit, the exact-water filter and the network. Realised values are reported, not targets.

**Residential `R`:**
- **Rule:** occupancy 1, so every lot whose footprint is geometrically feasible is built (no random vacancy). Footprint, depth and height stay DNA + density.
- **Validity:** any lot.
- **Measured:** built lots, footprint, coverage, FAR.

**Mixed Use `M`:**
- **Rule:** occupancy 1 and side setback **0.15 m** (DNA rules use 0.4 m), giving a near-continuous street wall.
- **Validity:** the lot needs a land-road frontage connected to the main land network; otherwise the assignment is rejected (conflict).
- **Measured:** every building's **active frontage**: the length of footprint edge on its lot's road frontage line (≤ 1.5 m), plus the street edge, drawn purple.

**Waterfront Commons `W`:**
- **Rule:** occupancy 0, so no building. The lot polygon becomes an **open-space polygon**.
- **Validity:** part of the lot boundary must be within 20 m of water; otherwise the assignment is rejected (conflict).
- **Measured:**
  - usable open area (the lot area);
  - water edge, meaning boundary within 12 m of water (across the quay road);
  - access, meaning the frontage line within half a road width + 3 m of a road of the **main** land component.

**Engineering details found while testing:**
- **Side setback:** 0 m would put the Mixed Use footprint on the lot edge, which the building generator correctly rejects as not contained (only 1 of 8 lots got a building). 0.15 m keeps the footprint inside.
- **Frontage tolerance:** the lot boundary lies about 0.85–1.1 m behind its road frontage line (parcel inset and road-edge offset), so a 0.75 m tolerance measured 0 m of active frontage. It is now 1.5 m.
- **Water edge:** on K1 a quay road separates every lot from the water, so a 3 m water edge was always 0. The water edge is therefore measured across the quay (12 m), and the report says so.

## 3. Overrides, Identity and Reconciliation (Phase 6)

- **Override format:** `{ id, p, ax, az, a }`:
  - the HYBRID-05.1 stable parcel id;
  - the program;
  - a lineage anchor (lot centroid at 0.1 m, and area).

  Overrides are a separate list. They never change the density or DNA strokes, and density and DNA edits never change them (N8, B5).
- **Matching after an infrastructure edit:**
  - same id → applied;
  - otherwise → the **one** current lot containing the anchor, in the same block, with an area within ½–2× the original → applied and reported as "by anchor";
  - otherwise → a reported **conflict**, not applied.

  A program is never moved to an unrelated lot.
- **Test:** a K1 crossing (C2 of HYBRID-05 scenario B) re-cuts the south-bank lots. 8 overrides match by id, 8 by anchor, 0 conflicts (N9). A fake override with an anchor in another block, and one whose lot area differs more than 2×, are both reported as conflicts.
- **Saved data:** Save State, scenarios, Verify and the effective input carry the normalised overrides. The reconciliation report is in `validity.geometry.landUse` (applied, by id, by anchor, conflicts with reasons, count per program).
- **Compatibility:** saved states without land use keep their draft key and their exact city (N1, N11).

## 4. Edit Land Use (page, Phase 3)

- **Mode button:** "Edit Land Use".
- **Selecting lots:** click a lot on the map to select or deselect it (teal outline). Any number of lots can be selected; there is no brush.
- **Buttons:**
  - Residential / Mixed Use / Waterfront Commons assign the program to the selection;
  - Restore Procedural removes the selection's overrides;
  - Clear selection; Clear all programs.
- **Preview:** draft programs tint their lots (amber R, purple M, green W), and restored lots are dashed. The panel shows the selection's lots, area, buildings, coverage, open commons and active frontage, plus the last Apply's reconciliation and conflicts. Nothing is generated until Apply; a pick takes ≤ 0.2 ms.
- **After Apply:** commons are drawn as green open-space polygons (red outline if not connected), and Mixed Use street edges are drawn purple.
- **Shared workflow:** programs are part of Undo, Reset, Save / Load State (`landUse`), scenarios (label "land use M8 R8"), Compare (scenario-table rows for overrides and open commons) and Verify.

## 5. Experiment (Phase 7)

**Same inputs in A, B and C:**
- seed 6202, cell (2, 1), K1, C1 at (1950, 925);
- density (1990, 1195), r 110 m, +0.3;
- DNA (1990, 1195), r 90 m, −0.5, buildings only.

**Selection:** the **16 lots within 32 m of K1 with centroid x 1915–1990**: 8 on the north bank (block BA466_301) and 8 on the south bank (block BA483_378). All are waterfront lots.

**The three scenarios:**
- **A:** procedural program (no overrides);
- **B:** north bank Mixed Use, south bank Residential;
- **C:** all 16 lots Waterfront Commons.

| Metric (the 16 lots, 2,210 m²) | A procedural | B Residential / Mixed Use | C Waterfront Commons |
| --- | --- | --- | --- |
| Land area by program (m²) | procedural 2,210 | R 1,244 · M 966 | W 2,210 |
| Buildings (built lots) | 12 | **16** | **0** |
| Building footprint (m²) | 1,372 | 1,970 | 0 |
| Site coverage | 0.621 | **0.891** | 0 |
| Unbuilt / open area (m²) | 839 (left-over yards) | 240 | **2,210 open-space polygons** |
| Floor area (m²) / FAR (realised) | 27,090 / 12.26 | 38,024 / 17.20 | 0 / 0 (density target there 0.05–0.30, not realised: the program forbids building) |
| Mixed Use active frontage | — | **56.9 m of 81.4 m lot frontage** (8 buildings; share 0.30–1.00) | — |
| Commons water edge / connected to the main land network | — | — | 190.6 m / **16 of 16 (2,210 m²)**, all via the main road (primary) |
| Affected lots (geometry changed) | — | 16 (10 new or wider footprints, 6 removed footprints replaced) | 12 buildings removed |
| Changes outside the 16 lots | — | **0** (incl. heights) | **0** |
| Roads, bridges, canals, water, blocks, lots | baseline | identical | identical |
| Apply time (worker / page) | — | 0.40 s / 0.74 s | 0.42 s / 0.74 s |

**Per bank in B:**
- **North (Mixed Use):** 6 → 8 buildings, coverage 0.58 → 0.93, footprint 560 → 901 m².
- **South (Residential):** 6 → 8 buildings, coverage 0.65 → 0.86, footprint 811 → 1,069 m². Every building already present in A keeps its exact footprint (N3).

**Independence (N8):** the same B programs under a different DNA field (toward Manhattan) apply to the same 16 lots (8 M + 8 R). The morphology follows the DNA: mean storey height 3.54 → 3.60 m. The active frontage stays 56.9 m.

**Rejected, not faked (N7):** Commons on an inland lot is reported as a conflict ("not a waterfront lot"). The lot keeps its building, and the 16 valid commons still apply.

## 6. Tests (`scripts/verify-hybrid-08.mjs`, 22 of 22)

**Node:**
- **N1:** compatibility with HYBRID-05.1 / 07 and with old draft keys.
- **N2:** infrastructure, blocks and lots identical; validity; open spaces are exactly the lots.
- **N3:** Residential.
- **N4:** Mixed Use.
- **N5:** Commons.
- **N6:** locality and lot ids.
- **N7:** rejected assignment.
- **N8:** program / density / DNA independence.
- **N9:** reconciliation.
- **N10:** determinism (order, repeat, reused vs full).
- **N11:** snapshot and regeneration.
- **N12:** Apply duration.

**P1:** protected files.

**Browser:**
- **B1:** page A = Node A.
- **B2:** clicking real lots, assigning programs, preview only.
- **B3:** Apply B = Node B.
- **B4:** Restore Procedural; Apply C = Node C.
- **B5:** density and DNA edits keep the programs.
- **B6:** Compare counts = Node; no road, bridge, canal or lot difference.
- **B7:** Restore, Verify, Save / Load.
- **B8:** Undo, Edit Roads, Reset.
- **B9:** timings and no browser errors.

## 7. Screenshots (same camera; close-up of world box x 1890–2010, z 1160–1270)

All screenshots: seed 6202, cell (2, 1), K1, C1, density (1990, 1195) r 110 m +0.3, DNA (1990, 1195) r 90 m −0.5 buildings only.

- **A, procedural:** ![A](../../assets/screenshots/procedural-mini-world/hybrid-08-a-procedural-after.png)
- **Draft before Apply (north Mixed Use tinted purple, south selected and Residential):** ![selection](../../assets/screenshots/procedural-mini-world/hybrid-08-selection-debug.png)
- **B, Residential / Mixed Use (purple = active-frontage street edge):** ![B](../../assets/screenshots/procedural-mini-world/hybrid-08-b-residential-mixed-after.png)
- **C, Waterfront Commons (green open space):** ![C](../../assets/screenshots/procedural-mini-world/hybrid-08-c-commons-after.png)
- **Compare, B against A:** ![B vs A](../../assets/screenshots/procedural-mini-world/hybrid-08-b-vs-a-compare.png)
- **Compare, C against A:** ![C vs A](../../assets/screenshots/procedural-mini-world/hybrid-08-c-vs-a-compare.png)
- **Scenario table:** ![metrics](../../assets/screenshots/procedural-mini-world/hybrid-08-metrics-debug.png)

## 8. Performance

| | Time |
| --- | --- |
| Full generation (Node) | 1.94–2.03 s |
| Land-use Apply (blocks + lots reused, buildings regenerated) | 0.40–0.42 s (worker); 0.74 s in the page |
| Lot pick | ≤ 0.2 ms |
| Max drag frame | 2.2 ms |

## 9. Files

- **New:**
  - `experiments/hybrid-dual-mobility/landUse.js`;
  - `scripts/verify-hybrid-08.mjs`.
- **Changed:**
  - `hybridGenerator.js`: `landUse` input, reconciliation and validation stage, program rule, active frontage, open spaces, `validity.geometry.landUse`;
  - `hybridWorker.js`;
  - `editModel.js`: draft key;
  - `hybrid.js`: Edit Land Use mode, drawing, scenarios, Save / Load, lab hooks;
  - `index.html`.
- **Unchanged:** all `seed-terrain` generators and rule files, Twin World, Procedural Film and Firebase.

## 10. Limitations

- **No real uses are modelled:** no shops, interiors, ground-floor heights or economic activity. "Mixed Use" means a fully built lot with a near-continuous street wall and a measured street frontage; "Residential" means full occupation of feasible lots.
- **Commons are lot-shaped:** the open-space polygon is the lot itself. Adjacent commons are not merged into one public space, and no paths, furniture or landscape are generated. The quay road between the commons and K1 is not changed.
- **Access is a geometric frontage test** against the main land component, not a pedestrian routing analysis.
- **Mixed Use active frontage is partial on deep or irregular lots** (share 0.30–1.00), because footprints follow the generator's depth field.
- **Reconciliation is lineage-based** (same block, anchor, area ratio). A lot that merges two old lots with different programs keeps only one program, and the other is reported as a conflict.
