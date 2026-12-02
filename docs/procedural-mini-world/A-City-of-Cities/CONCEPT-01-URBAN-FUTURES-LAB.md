# CONCEPT-01 A City of Cities: Urban Futures Laboratory

> **Correction (2026-11-16, LAB-01A):** the controlled 3 × 2 experiment shows that P2 does **not** re-cut the programmed south-bank lots. Their polygons are identical in all six cities; "8 by anchor" was an identity-only parcel id change. Section 6 below (Round 2 reading, conflicts 1–3, conclusions 2–3) is superseded by [LAB-01A-CONTROLLED-EXPERIMENT.md](./LAB-01A-CONTROLLED-EXPERIMENT.md). Programming the waterfront does **not** reverse the best crossing through parcel disruption. The first experiment's question is replaced by "Who is the bridge for?" ([LAB-01A1-RESEARCH-CORRECTION.md](./LAB-01A1-RESEARCH-CORRECTION.md), [LAB-01A1-OD-PROTOCOL.md](./LAB-01A1-OD-PROTOCOL.md)). Sections 1–5 (framework, audit, interaction model) still apply. The text below is kept unchanged as the record of the hypothesis.

- **Date:** 2026-11-16.
- **Type:** concept design and feasibility analysis. No code, generator, experiment, exhibition or route changed. LAB-01 is not implemented.
- **Paused:** FINAL-02 publication work, the preview deployment, and the growing-world slice proposed in DIRECTION-00 / EXPLORE-01.
- **Preserved unchanged:** the HYBRID line (`experiments/hybrid-dual-mobility/`, HYBRID-01 to HYBRID-12), its evidence, and the FINAL-01 exhibition.
- **Sources read:** experiment log entries HYBRID-03 to HYBRID-12, FINAL-01, FINAL-02, DIRECTION-00, EXPLORE-01; [FINAL-01-INTERACTIVE-EXHIBITION.md](./FINAL-01-INTERACTIVE-EXHIBITION.md) section 4; evidence `hybrid-12.json`, `hybrid-12/final-p1-vs-p2.json`; the public functions of `scenario.js`, `consequences.js`, `landUse.js`, `codesign.js`, `densityField.js`, `dnaField.js`, `massing3d.js`, `hybridWorker.js`.
- **Rule for every number below:** it is copied from a recorded evidence file. Anything not recorded is marked **Pending verification** or **Not measured**.

## 1. Research Position

The HYBRID line asked *what happens to this district when I change its infrastructure?* It answered with a working editor and a validated final design F. The answers are correct but are presented as one designer's finished proposal.

The laboratory asks a different question:

> **Why do different urban futures emerge from different rules, constraints and human choices, and what does each choice cost?**

The project stops presenting one good city. It lets a visitor see that "good" depends on what they value, and that every value has a measurable spatial cost somewhere else.

### 1.1 Three interacting layers

| Layer | What it is | Who owns it | Example (seed 6202, cell (2, 1)) |
| --- | --- | --- | --- |
| **Urban Priorities** | What the visitor says they value. A statement, not a measurement. | The visitor | "Keep the K1 waterfront as one designed public edge." |
| **Spatial Interventions** | What the visitor changes in the city. Real generator inputs. | The visitor, through HYBRID controls | Add crossing C2 at P1 or at P2; assign Waterfront Commons or Mixed Use to the 16 K1 lots. |
| **Urban Consequences** | What the generated city actually does. Measured on the generated geometry. | The generator | Route O → D 395.1 → 126.4 m; 8 south-bank lots re-cut by P2. |

Rules for the relationship between the layers:

1. **A priority never changes the city.** Only interventions change the generator inputs. Priorities only decide which consequences the interface puts first.
2. **A consequence never pretends to be a priority.** The interface reports "the route got 2.0 m shorter", not "mobility improved".
3. **The link between a priority and a measurement is declared, visible and editable.** Each priority lists the measurements the lab uses to read it (section 1.2). The visitor can see that list and disagree with it.
4. **No aggregate.** There is no universal urban quality score, no total, no weighted sum, no ranking of scenarios. Two scenarios are compared measurement by measurement, side by side.

### 1.2 Priorities versus measurable performance

A priority is mapped to zero or more existing measurements. When nothing measures it, the lab says so instead of inventing a proxy.

| Priority (visitor's words) | Measurement the lab reads | Status |
| --- | --- | --- |
| Short land connections across the water | Road-graph route O → D (`landRoute`), detour ratio | Measured (one fixed O / D pair) |
| An intact, designed waterfront | Programmed K1 lots re-cut or re-identified (`geometryDiff`, land-use reconciliation `byId` / `byAnchor`) | Measured |
| Public open space on the water | Commons area, water edge length, frontage-connected spaces (`landUseMetrics`) | Measured; "connected" is a frontage test, not pedestrian routing |
| Active street life on the quay | Mixed Use active frontage length (`landUseMetrics`) | Proxy: building frontage on a street line, not activity |
| More floor space near the water | Floor area, FAR, coverage in a region (`densityMetrics`, `landUseMetrics`) | Measured as geometry; not population, not jobs |
| Keep the existing fabric stable | Direct / secondary / unexpected changes (`consequences`) | Measured; classes are co-location, not proven causation |
| Venice or Manhattan character | Footprint, aspect, floors, storey height, lot width (`morphologyMetrics`) | Measured as form; "character" itself is interpretation |
| Boats can still pass | Navigable canal length (HYBRID-03) | Partly: length measured; bridge clearance **not modelled** (deck height inferred 1.5 m) |
| Walkable to the commons from homes | — | **Not measured** (no pedestrian network, no population) |
| Cost of the bridge | — | **Not measured** (span is the only proxy) |

## 2. Audit of Existing Capabilities

All capabilities below exist in `experiments/hybrid-dual-mobility/` and are verified by the HYBRID-01 to HYBRID-12 suites (all 16 regression suites pass after FINAL-01).

### 2.1 Measurements already supported

| Measurement | Where in code | Verified by | Notes and limits |
| --- | --- | --- | --- |
| Network connectivity | `finalMetrics().landComponents` (scenario.js), `landGraph` and `reachableRoadM` (codesign.js) | HYBRID-04, 05, 12 | Components count is cell-wide. In this cell K1 causes detours, not disconnection (components 2 in every scenario). |
| Road travel distance | `landRoute` (scenario.js): road-graph distance between fixed access points O (2030, 1184) and D (2030, 1244), snap ≤ 40 m | HYBRID-05, 05.1, 12 | **One O / D pair only.** Both "network" and "door-to-door" (complete) lengths reported. Not travel time, not traffic. |
| Building coverage and density | `finalMetrics`, `densityMetrics`, `landUseMetrics`: buildings, footprint, coverage, floor area, FAR, floors | HYBRID-06, 08, 12 | Geometric density. Not population or use intensity. |
| Morphological differences | `morphologyMetrics` (dnaField.js): footprint, aspect, floors, storey height, orientation, lot width, road distance; HYBRID-12 patchwork test | HYBRID-07, 12 | Orientation is road-driven and never changes under DNA. |
| Programmed open space | `landUseMetrics`: Commons area, water edge, connected spaces, groups | HYBRID-08, 12 | Commons are lot-shaped, not merged. Access is a frontage test. |
| Parcel changes | `geometryDiff` with HYBRID-05.1 stable identity and change attribution; land-use `reconcile` (by id / by anchor / conflicts) | HYBRID-05.1, 08, FINAL-01 | Sequential frontage subdivision can still re-cut a whole run (recorded as propagation). |
| Scenario comparison | `scenarioSnapshot`, Compare mode, `consequences` in `consequencesWorker.js`, scenario export / restore / verify | HYBRID-05, 09, 11, FINAL-01 | Scenarios live in page memory; export for persistence. First comparison of a pair 7.8–14.6 ms after warm-up. |
| Crossing alternatives | `proposeCrossings` (codesign.js), `solveCrossing` (crossingSolver.js) | HYBRID-04 | Proposal metrics (detour without bridge, land taken) are **pre-repair estimates**; only the generated city is authoritative. |
| Water and conflicts | `exactConflicts` on the authoritative field `phi_total`; planning-grid checks | HYBRID-03, 05, 12 | 0 conflicts in every recorded scenario. |
| 2D and 3D views of the same city | Plan drawing in `hybrid.js`; `createMassingView` (massing3d.js) | HYBRID-10, 11 | Footprints, heights, terrain, water real; road profiles and deck heights inferred; K1 bed not excavated. |

### 2.2 Proxies and missing simulation

| Question a visitor may ask | Current state | What it would need |
| --- | --- | --- |
| How do people actually move? | One O / D road distance | Many O / D pairs or a network-wide measure (for example mean reachable distance); pedestrian graph separate from roads |
| Who benefits from the commons? | Commons area and frontage connection | Population or dwelling estimate per lot, walking catchment |
| Is the quay lively? | Active frontage metres | Use and footfall model; outside this project |
| Do boats still pass under C2? | Navigable length; deck height inferred | Deck clearance and canal section model |
| Is the bridge worth it? | Span 14.5 / 15.0 m | Cost model; deliberately not built (would invite a fake score) |
| Does the result hold elsewhere? | One site, one seed, one brush pattern per experiment | Repeating the experiment on more cells or seeds (Pending verification) |
| Does change A cause change B? | Co-location classes (direct / secondary / unexpected) | Controlled single-variable runs (already the method of HYBRID-12) |

**Conclusion of the audit:** the lab can be built on measured geometry for connectivity, route length, density, morphology, programmed open space and parcel stability. Everything about people (movement, use, benefit) and cost is either a proxy or absent, and must be shown as such.

## 3. Interaction Model: DEFINE → INTERVENE → DISCOVER → RECONSIDER

The visitor is not playing for points. They are running one small, honest experiment on a real generated city.

| Step | Visitor does | System does | Ends when |
| --- | --- | --- | --- |
| **DEFINE** | Chooses an urban question from a short list and picks up to three priorities, in order. | Shows the question on the map (study area, K1, O and D). Lists, for each priority, which measurement will read it and which are "not measured". | The visitor confirms "this is what I care about". |
| **INTERVENE** | Makes one real design decision, for example choosing crossing none / P1 / P2. | Shows the alternatives as previews (existing HYBRID-04 proposals), then generates the full city with the generator (Apply 2–4 s, existing path). | A complete, valid city exists for the decision. |
| **DISCOVER** | Inspects what happened. | Shows the measured consequences, ordered by the visitor's priorities: route trace, changed lots highlighted on the map, measurements side by side with the reference. Each priority gets a plain sentence: "Measured: 8 programmed south-bank lots re-cut." No verdict, no colour for "good". | The visitor has seen every consequence linked to their priorities and the list of what is not measured. |
| **RECONSIDER** | Decides: keep, revise the same decision, or make a second decision (for example re-program the quay). May change the priority order. | Keeps both cities as scenarios. Shows which consequence changed because of the second decision. Records the visitor's reasoning sentence (optional, local only). | The visitor stops or starts a new round. |

Anti-game rules:

- No score, stars, rewards, unlocks, success screens or "optimal" labels.
- No hidden right answer. The lab never says which scenario is better.
- Every comparison has a reference the visitor chose (the procedural city O or their own previous scenario).
- Uncertainty is shown at the point of use, not only on a separate page.

## 4. Visual Research Interface (Desktop First, 1440 × 900 and Larger)

### 4.1 Proposed screen layout

```
+----------------------------------------------------------------------------------+
| A City of Cities . Urban Futures Lab   Question: Where should the second bridge go?|
| [1 DEFINE] -> [2 INTERVENE] -> [3 DISCOVER] -> [4 RECONSIDER]       seed 6202 (2,1) |
+------------------+------------------------------------------+--------------------+
| PRIORITIES       |                                          | CONSEQUENCES       |
| 1 Intact quay  v |        AUTHORITATIVE CITY MAP            | vs reference O     |
| 2 Short link   v |        (2D plan, default)                |                    |
| 3 Public water v |                                          | Priority 1 quay    |
|  reads: re-cut   |    K1 ======[P1]=====[P2]======          |  re-cut lots  0 | 8|
|  lots, anchors   |          O *            * D              | Priority 2 link    |
|                  |    changed lots outlined, route traced   |  route m 126.4|124.4|
| INTERVENTION     |                                          | Priority 3 water   |
| Crossing C2      |  [2D Plan] [3D Massing] [Side by side]   |  commons m2 966|966|
|  ( ) none        |  layers: route . changed . program .     |                    |
|  (o) P1  ( ) P2  |          water . DNA                     | NOT MEASURED       |
|  [Generate]      |                                          |  walking, cost,    |
| Waterfront       |                                          |  boat clearance    |
|  north: Commons  |                                          |                    |
|  south: Mixed Use|                                          | [Why? method]      |
+------------------+------------------------------------------+--------------------+
| SCENARIOS  [O procedural] [F-P1 *] [F-P2] [+ save]    compare: F-P1 vs F-P2        |
| trade-off strip: route -2.0 m | quay lots re-cut 0 -> 8 | buildings changed 2+2    |
+----------------------------------------------------------------------------------+
```

- Left column (about 280 px): what the visitor values and what they change.
- Centre: the map is the authority. Every number on the right can be located on it with one click.
- Right column (about 320 px): consequences, ordered by the visitor's priorities, with the "not measured" box always visible.
- Bottom strip: saved scenarios and a one-line trade-off reading of the current pair.

### 4.2 Control hierarchy

1. **Question** (one, chosen first, sets the study area and which interventions are offered).
2. **Priorities** (at most three, ordered; reorderable at any time; never alter the city).
3. **Primary intervention** (the one decision the question is about; for LAB-01 the crossing C2).
4. **Secondary intervention** (offered only in RECONSIDER; for LAB-01 the waterfront program).
5. **Fixed context** (shown read-only: terrain, K1, DNA and density strokes of F). The full HYBRID editor stays one link away for experts (`?from=lab`, a later task), not inside the lab.

### 4.3 Visualization hierarchy

1. **Map state** of the selected scenario (plan by default).
2. **Spatial impact overlay:** changed lots and buildings outlined (from `geometryDiff`), route trace (from `landRoute`), affected priority highlighted in the same colour as its row.
3. **Paired numbers** for the visitor's priorities, reference | current, no colour judgement.
4. **Trade-off strip** for the current pair: one line per priority, measured direction only.
5. **3D massing** on request (same camera for both scenarios, existing presets).
6. **Method and uncertainty** panel: source evidence file, boundary, what is a proxy, what is not measured.

### 4.4 Reuse versus new work

| Feature | Existing code | New work |
| --- | --- | --- |
| City generation for each decision | `generateHybrid` via a worker (as in `hybridWorker.js`) | A lab worker that imports the same generator (no generator change) |
| Crossing alternatives P1 / P2 | `proposeCrossings`, recorded proposals in `final-p1-vs-p2.json` | Fixed presentation of the two recorded anchors |
| Route, metrics, diff, consequences | `landRoute`, `finalMetrics`, `geometryDiff`, `consequences`, `landUseMetrics` | None (imported read-only) |
| Scenario store and compare | `scenarioSnapshot`, scenario export format | Lab-local list of named scenarios |
| 3D view | `createMassingView`, `buildCityMeshes` | Embedding only |
| 2D plan map | Drawing lives inside `hybrid.js` (not exported) | **New** read-only canvas renderer of the `render` data (edges, parcels, buildings, water, overlays); about 150–250 lines. Exporting from `hybrid.js` is avoided to keep HYBRID unchanged. |
| Priorities panel and priority → measurement mapping | — | **New** (static table from section 1.2) |
| DEFINE / INTERVENE / DISCOVER / RECONSIDER flow | HYBRID-11 Presentation stage idea | **New** step controller |
| Uncertainty / not-measured panel | Data honesty notes of HYBRID-10, 12 | **New** UI, text from evidence |
| Verification | Playwright flow of `scripts/verify-hybrid-*.mjs` | **New** `scripts/verify-lab-01.mjs` |

## 5. Technical Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| The 2D plan renderer is embedded in `hybrid.js` | Reuse would require editing a validated file | Write a small read-only renderer in the lab folder; compare its geometry with `geometryHash` |
| Generation time: Apply 2–4 s; opening F 8.9 s | Waiting breaks the DISCOVER moment | Generate once per decision in a worker, cache by input key; show "generating" on the map; optionally prepare the 2 × 3 matrix in the background |
| Main-thread long tasks recorded in FINAL-02 (388 ms save, 612 ms on result) | Choppy first-time experience | Keep consequence work in `consequencesWorker.js`; measure in LAB-01 QA |
| Browser and Node network signature differ by one `atan2` ulp (edge 22 `axisDeg`) | A naive "page = Node" check fails | Use the known exception, as HYBRID-11 / 12 do (all other signatures and metrics equal) |
| Confound between experiment A and F (different DNA, density, C1) | A wrong causal claim about the waterfront | LAB-01 generates every cell of the matrix with the same F context (section 6.6) |
| One O / D pair | Route results look general but are local | Show O and D on the map and state "one pair" next to every route number |
| Co-location attribution read as causation | Over-claiming | Label as "changed near the intervention", not "caused by" |
| Visitors expect a verdict | Pressure to add a score | Section 3 rules are acceptance criteria (section 9) |

## 6. First Experiment: The Bridge Dilemma

### 6.1 Setting (all inputs from recorded evidence)

- Seed 6202, cell (2, 1), generator HYBRID-01.5 v1, 512 m study area.
- K1 designer canal: mouth (2090, 1212) → (1990, 1215) → (1860, 1225), width 12 m.
- Access points O (2030, 1184) north of K1, D (2030, 1244) south of K1; straight distance 60 m.
- Context of the final design F: mixed DNA (3 × 3 strokes at (1925, 960)), density +0.3 at (1990, 1195) r 110 m, 16 K1 lots programmed: 8 north-bank lots (966 m²) Waterfront Commons, 8 south-bank lots (1,244 m²) Mixed Use.
- Crossing alternatives from HYBRID-04: **P1** anchor (2060, 1213), 30 m from the mouth; **P2** anchor (2020, 1214), 70 m from the mouth.

### 6.2 The visitor's starting question

> "K1 has cut the quay in two. People on the north bank now travel almost 400 m by road to reach a point 60 m away across the water. Where should a second crossing go, and what does it cost the waterfront?"

Priorities the visitor might choose (DEFINE): *Short link across K1*, *Intact designed quay*, *Public water edge*.

### 6.3 Meaningful alternative choices (INTERVENE)

| Choice | Meaning |
| --- | --- |
| No crossing | Accept the detour; keep the quay untouched |
| P1 (near the mouth) | Bridge east of the programmed quay |
| P2 (70 m upstream) | Bridge in the middle of the quay, closest to the O / D desire line |

### 6.4 Verified measurements

**Round 1: waterfront not programmed** (experiment A of HYBRID-12; context K1 + C1, no DNA, no density, no land use):

| | No C2 | P1 | P2 |
| --- | --- | --- | --- |
| Route O → D (road graph) | 398.7 m | 126.4 m | 124.4 m |
| Door-to-door (complete) | 420.6 m | 148.3 m | 146.3 m |
| Deck span | — | 14.5 m | 15.0 m |
| Land components (cell) | 2 | 2 | 2 |
| Changes against No C2 | — | 6 direct (1 lot, 2 buildings re-cut) | 0 |
| Bridges (cell) | 9 | 10 | 10 |

Source: `evidence/hybrid-12.json`, check A and `experiments.infrastructure`.

Reading: with an unprogrammed quay, **P2 is shorter and touches nothing**. P1 re-cuts one lot.

**Round 2: waterfront programmed as in F** (north Commons, south Mixed Use, with F's DNA and density):

| | F with P1 | F with P2 |
| --- | --- | --- |
| Route O → D | 126.4 m | 124.4 m (−2.0 m, −1.6 %) |
| Door-to-door | 148.3 m | 146.3 m |
| Deck span | 14.5 m | 15.0 m |
| Land taken by the deck (HYBRID-04 estimate) | 60 m² | 54 m² |
| Programmed lots still programmed | 16 of 16, all by id | 16 of 16: 8 by id, **8 south-bank lots by anchor (re-cut)**, 0 conflicts |
| Changes P2 against P1 | — | 12 direct: 4 lots added / 4 removed, 2 buildings added / 2 removed; 0 secondary, 0 unexpected |
| Commons area / water edge | 966 m² / 100.5 m | 966 m² / 100.5 m |
| Mixed Use active frontage | 37.3 m | 37.2 m |
| Floor area on the 16 lots | 26,157 m² | 26,150 m² |

Source: `evidence/hybrid-12/final-p1-vs-p2.json`; recommendation recorded in FINAL-01 section 4.

Reading: once the south quay is designed, **P2 lands on it and re-cuts it** for 2.0 m of route. P1 leaves the designed edge intact.

Context against the procedural city O (no K1): route 395.1 m in O; 126.4 m in F with P1.

### 6.5 Spatial conflicts the visitor discovers

1. **Desire line versus designed edge.** The crossing closest to the O / D line (P2) is the one that lands on the programmed south quay.
2. **Order of decisions matters.** The same bridge is the least disruptive choice before the quay is programmed and the more disruptive one afterwards. Bridge suitability is not a property of the bridge; it depends on what has already been decided about the waterfront.
3. **Small gains, local costs.** P2 saves 2.0 m (1.6 %) of a 126 m route; it re-cuts 4 lots and 2 buildings. Whether that is worth it is the visitor's priority, not the lab's verdict.
4. **What the numbers do not say.** Whether more people would walk over P2, whether boats clear either deck, and what either bridge costs are **not measured**.

### 6.6 The second decision (RECONSIDER)

Having seen Round 2, a visitor who ranked *Short link* first may ask: "Can I keep P2 and protect the waterfront in another way?" The lab offers decisions on the waterfront program, not on the bridge:

| Second decision | What it tests | Evidence status |
| --- | --- | --- |
| Keep P1 and the F program | The designer's recorded choice | **Verified** (F with P1) |
| Accept P2 with the re-cut south quay | Short link first, quay second | **Verified** (F with P2) |
| Swap the program: Commons on the south bank (8 lots, 1,244 m² before any re-cut), Mixed Use on the north | Does P2 then land on public open space instead of Mixed Use? | **Pending verification** (not generated) |
| Leave the south quay procedural, Commons only north | Is the conflict caused by programming the south quay at all? | **Pending verification** (not generated) |
| No C2 with the F program | The cost of no crossing in the F context | **Pending verification** (experiment A had a different context) |

Important limitation: Round 1 and Round 2 differ in more than the program. Round 1 has C1 and no DNA, density or land use; Round 2 (F) has DNA, density and land use and no C1. The statement "the program changes the best crossing" is therefore **supported but confounded**. LAB-01 must remove the confound by generating a controlled 3 × 2 matrix with the F context held fixed:

| F context, crossing → | none | P1 | P2 |
| --- | --- | --- | --- |
| South quay procedural | Pending | Pending | Pending |
| South quay programmed (F) | Pending | **Verified** | **Verified** |

### 6.7 Research conclusions (what can be claimed now)

1. **Verified:** with an unprogrammed quay (experiment A), P2 is the shorter crossing and changes no lot; P1 re-cuts one lot.
2. **Verified:** with the F waterfront program, P2 re-cuts the 8 programmed south-bank lots (12 direct changes) for a 2.0 m shorter route; P1 changes nothing on the programmed quay.
3. **Supported, confounded:** the preferred crossing reverses when the waterfront program is decided first. The clean test is the matrix of section 6.6.
4. **Not claimed:** any statement about pedestrian use, liveliness, boat navigation, cost, or other sites and seeds.
5. **Research reading:** in this system, infrastructure and land use are not separable decisions. The value of a bridge is defined relative to earlier decisions about the edge it lands on. This is the interdependence the lab is built to make visible.

![FINAL-01 compare: F with the P1 / P2 reading](../../assets/screenshots/procedural-mini-world/final-01-exhibition-compare-final-after.png)

Existing capture (FINAL-01): seed 6202, cell (2, 1), final design F against the procedural city O, with the P1 / P2 trade-off. No new screenshot was taken for this text-only task.

## 7. Minimal LAB-01 Implementation Scope (Proposed, Not Started)

- **Folder:** new isolated `experiments/urban-futures-lab/` with one Vite entry. No change to `experiments/hybrid-dual-mobility/` or `exhibition/`.
- **One question:** the Bridge Dilemma (section 6). One site, seed 6202, cell (2, 1).
- **Priorities:** fixed list of 5 from section 1.2 (choose up to 3, ordered). Static mapping table.
- **Interventions:** crossing none / P1 / P2 (primary); south quay procedural / Mixed Use (F) (secondary). Six cities in total, all with the F context.
- **Generation:** lab worker importing the existing generator; same inputs as the exported F with only C2 and the south-quay overrides varied.
- **Views:** new read-only 2D plan renderer (default), existing 3D massing on request, side by side.
- **Consequences:** existing `landRoute`, `finalMetrics`, `geometryDiff`, `consequences`, `landUseMetrics`; output ordered by priority; "not measured" panel always visible.
- **Scenarios:** the six matrix cities plus the procedural city O as reference; no free editing.
- **Verification:** new `scripts/verify-lab-01.mjs`: every lab city equals its Node generation (with the known `axisDeg` exception); the two verified cells reproduce `final-p1-vs-p2.json` exactly; the four new cells are recorded as new evidence; no number on screen without a source field; protected HYBRID and exhibition files unchanged.
- **Public parameters:** none new. The two interventions map to existing generator inputs.

## 8. Explicit Exclusions

- No new generation algorithm, no generator or parcel-rule change, no new City DNA.
- No changes to HYBRID-01 to HYBRID-12 code or evidence, or to the FINAL-01 exhibition.
- No score, ranking, optimisation, recommendation engine or AI advice inside the lab.
- No population, traffic, pedestrian, economic, cost, flood or sunlight simulation.
- No free-form editing in the lab (the full editor remains the HYBRID sandbox).
- No second site, seed or question in LAB-01.
- No mobile layout, no visual polish beyond legibility, no deployment.
- No growing-world integration (DIRECTION-00 / EXPLORE-01 remain paused).

## 9. Acceptance Criteria for First-Time Users

Tested with at least 3 people who have not seen the project, on a desktop at 1440 × 900 or larger, without help after a one-sentence introduction.

| # | Criterion | Pass condition |
| --- | --- | --- |
| U1 | Understands the question | States in their own words what K1 did and what C2 is for, within 1 minute |
| U2 | Separates values from results | Can say which panel shows what they chose to value and which shows what the city did |
| U3 | Makes a real decision | Generates at least one crossing without help |
| U4 | Finds a consequence on the map | Points to the re-cut south-quay lots or the route trace on the map after seeing the number |
| U5 | Sees the trade-off | Explains that P2 is shorter but re-cuts the designed quay (or the equivalent for their choice) |
| U6 | Reconsiders | Makes a second, different decision and compares it with the first |
| U7 | Knows the limits | Names at least one thing the lab does not measure (walking, cost, boats) |
| U8 | Does not see a winner | When asked "which one won?", answers that it depends on priorities, not that the lab chose |
| U9 | Responsive | No wait over 5 s for a decision; no main-thread long task over 200 ms during compare |
| U10 | Honest numbers | Every number shown reproduces from its evidence file (checked by `verify-lab-01.mjs`) |

U1–U8 need real user sessions and are **Pending verification** until LAB-01 exists. U9–U10 are automated.

## 10. Feasibility Assessment

- **Feasible with existing code:** generation, crossing alternatives, routing, metrics, change attribution, land-use metrics, scenario comparison, 3D massing. The core evidence of the experiment already exists (2 of the 6 matrix cells verified, plus experiment A as an unprogrammed reference).
- **New but small:** a read-only 2D renderer, the step controller, the priorities and uncertainty panels, a lab worker and a verifier.
- **Main open risk:** the four pending matrix cells. If the south-quay procedural cells show P2 still re-cutting lots, conclusion 3 is revised, not hidden.
- **Out of reach for the semester:** any measure about people or cost. The lab must keep saying so.

**Recommendation:** proceed to LAB-01 only after human review of this concept, with the matrix generation in Node as the first gate (as in EXPLORE-01) before any UI work.
