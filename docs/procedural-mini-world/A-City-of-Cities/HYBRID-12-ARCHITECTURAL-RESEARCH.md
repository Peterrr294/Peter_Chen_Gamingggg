# HYBRID-12 Architectural Research & Final Validation

- **Date:** 2026-11-16.
- **Status:** research runner and verification `scripts/verify-hybrid-12.mjs`: 6 of 6:
  - three controlled experiments;
  - the integrated final design;
  - data integrity;
  - browser evidence.

  Regressions on the final code: HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18 (and 18/18 in three further isolated runs), 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14, 10 10/10, 11 9/9 (evidence `hybrid-<task>-regression-after-12.json`). `npm run build` passes. Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:**
  - `experiments/hybrid-dual-mobility/evidence/hybrid-12.json`;
  - the scenario exports in `evidence/hybrid-12/`;
  - the index: [HYBRID-12-EVIDENCE-INDEX.md](./HYBRID-12-EVIDENCE-INDEX.md).
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-16-pre-HYBRID-12/`. No generator was changed and no UI feature was added. Changes in HYBRID-12:
  - new research runner `scripts/verify-hybrid-12.mjs`;
  - new read-only diagnostic `scripts/diagnose-network-signature.mjs`;
  - one performance fix for a demonstrable regression (section 8): new `consequencesWorker.js`, `hybrid.js` (posts to it), `scenario.js` (opt-in `{ attribution: false }`, default unchanged) and `consequences.js` (uses that option);
  - the HYBRID-09 verifier waits for the asynchronous consequence result.
- **Step 00:**
  - HYBRID-10: 10/10, 2D / 3D consistency validated;
  - HYBRID-11: 9/9, all 15 regressions, build;
  - working 2D editor, 3D massing, same-city consistency, Compare, Presentation Mode, replay, and Save / Load / Verify were all confirmed by those verifiers before this task started.
- **Common parameters:** every result below is a committed, generated city (seed 6202, cell (2, 1), generator "HYBRID-01.5 v1", parcel identity HYBRID-05.1). Metric boundaries are stated per experiment.

## 1. Research Question and Hypothesis

**Question:** can human control of procedural rule systems turn two inherited urban logics (a Manhattan-type grid and a Venice-type canal-street city) into an *integrated* urban morphology on one site, rather than two neighbouring cities?

**Working hypothesis (tested, not assumed):** *"Human-controlled interventions allow Manhattan and Venice procedural rule systems to generate distinct but spatially integrated urban morphologies within the same site."*

**Three levels of evidence, kept apart:**
1. **Coexistence:** both systems are present on the site, each in its own region.
2. **Spatial interaction:** one system's presence measurably changes the other's output (shared network, re-cut lots, block-scale effects).
3. **Morphological hybridization:** forms appear that neither system produces on its own: blended rules, new lot cuts, new building types.

## 2. What Is Actually Inherited (method)

**Manhattan:**
- **Network:** the generator's own grid (`networkStrategies` grid, anchored on the designer main road, axis from terrain analysis), in a 160 m district along the main road.
- **Building rule** (`BUILDING_RULES.manhattanGrid`): occupancy 0.92, footprint depth 26 m, 3–32 floors × 3.6 m, height weighted to a centre.
- **Lot target** (`PARCEL_RULES.manhattanGrid`): 15 m frontage, regular (jitter 0), 32 m deep, ≥ 90 m².

**Venice:**
- **Network:** the generator's `canalStreet` strategy (canals on the water, quays, inland lanes, bridges).
- **Building rule:** occupancy 0.85, depth 14 m, 2–6 floors × 3.3 m.
- **Lot target:** 9 m frontage, jitter 0.25, 20 m deep, ≥ 50 m².

**Approximations (stated in the rule files as prototype assumptions "A", not measured data):**
- all numeric values;
- footprints as a depth field from the street edge;
- no courtyards for either city;
- no canal-specific setback;
- orientation inherited from the roads only;
- no interiors, uses, materials or terrain cut for the designer canal (K1);
- deck heights inferred in 3D.

**Human controls (HYBRID-02 … 08):**
- main road and bridges;
- canal K1 and its crossings;
- density field;
- Urban DNA field (blends the two rule sets per lot and parcel);
- parcel programs.

Each control enters the same generator; nothing is drawn by hand.

**Method:**
- **Isolation:** each experiment holds every input but one fixed (controlled variables per experiment below).
- **Evidence:** results are final generated cities, compared with the HYBRID-05 geometry difference and classified (HYBRID-09) as **direct** (where the input changed), **secondary** (elsewhere in an affected block, the generators' block-local rules) or **unexpected**.
- **Reproducibility:** the inputs come from HYBRID-04 / 07 / 08, re-run on the current generator; browser cities equal Node cities.

## 3. Experiment A — Infrastructure

**Setup:**
- **Controlled:** seed, terrain, main road, K1 (2090, 1212) → (1990, 1215) → (1860, 1225), crossing C1; no density / DNA / land use.
- **Variable:** the K1 crossing C2:
  - **A:** none;
  - **B:** P1 at (2060, 1213);
  - **C:** P2 at (2020, 1214) (both bridge-solver proposals from HYBRID-04).
- **Route:** fixed access points O (2030, 1184) and D (2030, 1244), 60 m apart across K1, snapped to the nearest road.

| | A · no extra crossing | B · P1 | C · P2 |
| --- | --- | --- | --- |
| Bridges (cell) | 9 | 10: **C2 span 14.5 m** | 10: **C2 span 15.0 m** |
| Land route O → D on the network | 398.7 m | **126.4 m** | **124.4 m** |
| Complete route (+ access 4.0 / 17.9 m) | 420.6 m | 148.3 m | 146.3 m |
| Detour ratio (network ÷ snapped straight) / door to door (complete ÷ 60 m) | 8.63 / 7.01 | 2.74 / 2.47 | 2.69 / 2.44 |
| Land road length, study area | 4,904 m | 4,913 m | 4,912 m |
| Land components, cell | 2 | 2 | 2 |
| Blocks, cell | 52 | 53 (4 new / 3 replaced) | 53 (4 new / 3 replaced) |
| Lots / buildings, study | 448 / 395 | 448 / 395 | 448 / 395 |
| Changed lots and buildings against A | — | 6, **all direct** (2 + 2 buildings, 1 + 1 lots) | **0** |

**Reading:**
- **Span vs route:** a 14.5–15 m deck shortens the route between two places 60 m apart by 272–274 m (−68 %). The span is a local quantity; the route is a network quantity.
- **P1 vs P2:** they differ by 2 m in route but not in fabric. P1 lands where its approach re-cuts one lot and replaces two buildings; P2 lands without touching any lot. That is a real design argument for P2.
- **Connectivity:** the number of land components stays 2 (the network outside the cell edge), so the crossing changes *distance*, not reachability.
- **Water and roads:** no road is in water and no road crosses a canal at grade in A, B or C.

**Level reached:** spatial interaction. A designer decision on the Venice-type canal changes the distances of the Manhattan-type grid. It is an interaction of networks, not of forms.

## 4. Experiment B — Urban DNA (the hybridization test)

**Setup:**
- **Controlled:** seed, terrain, K1, C1, every road, bridge and block (network and block signatures identical in O, A, B, C), density (1925, 960) r 120 m +0.3, no land use.
- **Variable:** DNA over one area: 3 × 3 strokes, 45 m spacing, r 60 m, around (1925, 960), on the Manhattan / Venice district edge and the river-branch waterfront:
  - **O:** no DNA;
  - **A:** all toward Manhattan;
  - **B:** all toward Venice;
  - **C:** alternating.
- **Region:** the union of the nine discs, the same for all four.

| Metric (region) | O | A Manhattan | B Venice | C mixed |
| --- | --- | --- | --- | --- |
| Building rules: Venice / blended / Manhattan | 40 / 0 / 45 | 3 / 18 / 39 | 67 / 16 / 1 | 24 / **27** / 32 |
| Buildings / lots | 85 / 91 | 60 / 65 | 84 / 91 | 83 / 88 |
| Mean footprint (m²); short / long side (median, m) | 91; 7.0 / 12.6 | 167; 10.1 / 15.7 | 87; 7.0 / 12.6 | 102; 7.7 / 13.0 |
| Footprint aspect (median) | 1.78 | 1.49 | 1.74 | 1.78 |
| Site coverage | 0.707 | 0.696 | 0.668 | 0.709 |
| Floors 1–5 / 6–10 / 11–20 / 21–30 / 31+ | 40 / 0 / 0 / 38 / 7 | 5 / 13 / 3 / 34 / 5 | 68 / 0 / 8 / 8 / 0 | 25 / 13 / 8 / 30 / 7 |
| Distinct storey heights | 2 | 10 | 11 | **18** |
| Mean storey height / FAR | 3.46 m / 11.9 | 3.52 m / 14.4 | 3.34 m / 5.0 | 3.46 m / 11.7 |
| Lot width median / variation (CV) | 8.1 m / 0.24 | 11.3 m / 0.28 | 8.1 m / 0.24 | 8.7 m / 0.26 |
| Orientation: mean deviation from the grid | 3.2° | 3.8° | 3.2° | 3.3° |
| Buildings within 20 m of water | 32 | 24 | 32 | 31 |
| Changes against O: direct / same-block secondary / unexpected | — | 289 / 88 / 0 | 58 / 0 / 0 | 165 / 28 / 0 |

### Patchwork test (C against A and B)

For each of the 83 buildings in the mixed area C (footprint at 0.1 m plus height), and each of its 88 lots, is it identical to the same object in the Manhattan-dominant city A or the Venice-dominant city B?

**Buildings (83):**

| Building class | Count | Share |
| --- | --- | --- |
| Identical to A only (pure Manhattan copy) | 13 | 16 % |
| Identical to B only (pure Venice copy) | 18 | 22 % |
| Identical in both (untouched by DNA) | 1 | 1 % |
| **In neither:** from a **blended rule** (0 < weight < 1) | **25** | **30 %** |
| **In neither:** pure rule, but on a lot or with a block height scale that exists in neither pure city | **26** | **31 %** |

**Lots (88):**
- 17 Manhattan lots and 47 Venice lots;
- 2 lots identical in both pure cities;
- 22 lots (25 %) cut in neither pure city: frontage runs re-cut where the lot DNA changes along the run.

**Architectural interpretation:**
- **Coexistence:** clearly present (A and B are measurably different cities on the same site).
- **More than a patchwork:** only 39 % of the mixed area's buildings are copies of a pure city. **30 % are produced by blended rules** that neither city contains: intermediate depths, floor ranges and storey heights (18 distinct storey heights instead of 2). **31 % are pure-rule buildings changed by their neighbours** (new lot cuts, block-scale height normalisation). This is real spatial interaction at the scale of the block and the street run.
- **Hybridization is partial and of a specific kind:**
  - it acts on *occupation, depth, height and lot grain*;
  - **not on orientation** (3.2–3.8° in all cases: the roads fix it);
  - **not on block structure** (blocks identical by construction);
  - **not on waterfront behaviour** (no DNA-specific waterfront rule exists).
- **The mixed city's averages are mostly in-between** (FAR, coverage, aspect). Its distinctiveness is in the *distribution* and in the *transition bands* of the strokes, not in a new type:
  - the widest height spread of the four: 25 / 13 / 8 / 30 / 7 buildings across the floor bands, where A is concentrated at 21+ floors (39 of 60) and B at 1–5 floors (68 of 84);
  - 18 distinct storey heights.
- **Not proven:**
  - that the blended forms are architecturally meaningful types, beyond being parametric intermediates;
  - that the result would hold for other areas or seeds;
  - whether the blended band survives a coarser or finer brush pattern.

## 5. Experiment C — Urban Program

**Setup:**
- **Controlled:** seed, terrain, K1, C1, every road, bridge, block and **lot** (parcels signature identical in A, B, C), density (1990, 1195) r 110 m +0.3, DNA (1990, 1195) r 90 m −0.5 (buildings only).
- **Variable:** the program of the 16 lots within 32 m of K1 (x 1915–1990; 2,210 m²):
  - **A:** procedural;
  - **B:** north bank Mixed Use, south bank Residential;
  - **C:** all Waterfront Commons.

| Metric (16 lots) | A procedural | B Residential / Mixed Use | C Waterfront Commons |
| --- | --- | --- | --- |
| Program area (m²) | procedural 2,210 | R 1,244 · M 966 | W 2,210 |
| Buildings / footprint (m²) | 12 / 1,372 | 16 / 1,970 | 0 / 0 |
| Site coverage / unbuilt area (m²) | 0.621 / 839 | 0.891 / 240 | 0 / **2,210** |
| Realised FAR (density target 0.05–0.30 here) | 12.26 | 17.20 | **0** |
| Geometric active frontage (Mixed Use) | — | 56.9 of 81.4 m lot frontage | — |
| Boundary within 12 m of water (across the quay) | — | — | 190.6 m |
| Frontage within reach of a main-network road | — | — | 16 of 16 lots |
| Contiguity of the open space | — | — | **2 separate groups:** north bank 8 lots (966 m²), south bank 8 lots (1,244 m²) |
| Changes against A: direct / secondary / unexpected | — | 16 / 0 / 0 | 12 / 0 / 0 |

**Interpretation:**
- **Program as a spatial rule:** the program changes occupation decisively (12 → 16 → 0 buildings on identical lots) and does not disturb anything else (0 secondary changes).
- **Constraint on density:** under Commons the realised density is 0 although the density field asks for more. That is the intended priority, and it is reported, not hidden.
- **Not claimed:**
  - "**Active frontage**" is a geometric street edge, not commercial activity.
  - "**Frontage within reach of a main-network road**" is a geometric adjacency test, not a verified pedestrian route; no pedestrian routing was run.
  - The commons are **two groups separated by K1** (no bridge joins them inside the selection), and within each bank they are a row of lot-shaped spaces divided by the 0.25 m lot insets. They are not one continuous public space.

**Level reached:** the program is a real spatial rule on top of DNA and density (interaction of controls), but it does not create new *forms*.

## 6. Integrated Final Design

**Inputs (scenario F):**
- K1;
- crossing C2 at P1;
- the *mixed* DNA pattern of Experiment B;
- density +0.3 along K1 (1990, 1195, r 110 m);
- the 16 K1 lots: **north bank Waterfront Commons (8), south bank Mixed Use (8)**.

**Exports:** F and the baseline O are saved as scenario files (`evidence/hybrid-12/final-design.json`, `baseline.json`). F regenerates from its file identically (signatures and geometry hash). In the browser, Save state → Load → Apply in a new page reproduces it, and Verify confirms it.

| | Baseline O | Final design F |
| --- | --- | --- |
| Water area, study | 34,480 m² | 37,104 m² |
| Bridges, cell | 8 | 9 (+ C2) |
| Land route O → D | 395.1 m | **126.4 m** |
| Buildings / lots, study | 399 / 449 | 389 / 443 |
| K1 lots | — | 8 Mixed Use buildings (37.3 of 75.7 m geometric frontage), 8 commons (966 m², boundary within 12 m of water 100.5 m) |
| Changes against O: direct / secondary / unexpected | — | 3,143 / 2 / 0 |

**What the final design argues:**
1. **Canal:** it gives the Manhattan district a waterfront.
2. **Crossing:** one designer-chosen 14.5 m crossing restores a short land connection across it.
3. **DNA:** it makes the district edge a zone of blended and interacting fabric rather than a line.
4. **Program:** it gives the new waterfront two different edges, an open north quay and a built, street-facing south quay.

Every element is generated and reproducible. **It is not optimised:** no alternative final designs were compared.

## 7. Conclusions

- **The hypothesis is supported in a qualified form.** Human-controlled interventions make the two inherited rule systems produce *distinct* morphologies (Experiment B: A vs B on the same site) that are *spatially integrated*:
  - through the shared network (Experiment A);
  - through blended and interacting fabric in the DNA transition zone (Experiment B: 61 % of the mixed area's buildings exist in neither pure city);
  - through programs layered on the same lots (Experiment C).
- **Real hybridization is limited** to the building and lot rules (occupation, depth, height, lot grain) in the transition bands. Street orientation, block structure and waterfront behaviour are inherited from the network and water geometry, not hybridized.
- **The architectural knowledge gained:** in this system, hybridity is a property of **edges and transitions** (stroke overlaps, re-cut frontage runs, block-scale interactions), which the designer can place and measure. It is not a property of whole districts.

## 8. Data Integrity and Known Issues

**Integrity checks:**
- every number above is recomputed from the final generated geometry of committed cities (check I);
- boundaries and the route definition are stored per experiment;
- lot identity is stable under program changes (identical parcel signatures);
- browser cities equal Node cities (check E);
- the 95 protected files (shared generators, Twin World, Procedural Film) are unchanged;
- historical baselines and recorded signatures are untouched.

**Known issues:**
- **Baseline network signature, browser vs Node (diagnosed, not changed):**
  - *Finding:* of the network data the signature hashes (127 nodes, 141 edges), exactly one field differs: edge 22 `axisDeg` = 147.17145820858747 (Node 24, V8 13.6) vs 147.17145820858752 (Chrome 157).
  - *Minimal reproduction:* `Math.atan2(80, -124)` returns 2.568626510701087 in Node and 2.5686265107010873 in Chrome. The difference is one unit in the last place, and the language specification permits it (`Math.atan2` is implementation-approximated).
  - *Scope:* `axisDeg` is an informational edge attribute included in the hash. Nothing in HYBRID reads it, so geometry, render data, blocks, lots, buildings, the geometry hash and metrics are identical; every city with K1 happens to match exactly.
  - *Risk:* a network signature compared across JavaScript engines can differ in this way; geometry and geometry-hash comparisons are not affected.
  - *Options (not done; changing them would rewrite recorded signatures):* round `axisDeg` before hashing, or exclude it from the signature.
  - *Script:* `scripts/diagnose-network-signature.mjs`; result: `evidence/hybrid-12/network-signature-diagnosis.json`.
- **HYBRID-03 preview performance:** a real regression, found and **fixed** in HYBRID-12.
  - *Before the fix:* two isolated runs failed B7 (worst canal preview 256 / 275 ms, limit 200 ms; worst main-road preview 428 / 432 ms).
  - *History in the evidence:* 13–20 / 38–73 ms through HYBRID-08; 177–191 / 317–334 ms after HYBRID-09–11, still passing but close to the limit.
  - *Cause:* the HYBRID-09 consequence analysis ran on the main thread right after every Apply (up to about 0.47 s after a canal edit). HYBRID-03 drags the canal immediately after an Apply, so the worker's preview replies waited behind that task. The earlier attribution of the 216 ms value to parallel probes (HYBRID-11) was wrong; that report is left as written and corrected here.
  - *Fix:*
    1. the analysis runs in a dedicated worker, `consequencesWorker.js`: each applied city is posted once, trimmed; the panel shows "measuring…";
    2. `geometryDiff` gained an opt-in `{ attribution: false }` that skips only the HYBRID-05.1 attribution, which the panel does not use (default unchanged);
    3. the HYBRID-09 verifier now waits for the asynchronous result.
  - *After the fix, three sequential isolated runs:* 18/18 each; worst canal preview **13 / 17 / 18 ms**; worst main-road preview **39 / 67 / 64 ms**. Back at the pre-HYBRID-09 level.
- **Remaining main-thread stall:** the first view of a new comparison pair in Presentation Mode (0.7–1.1 s, HYBRID-11) still runs on the main thread. Moving it to the same worker is the next step.
- **Rule values are assumptions** (section 2); one site, one seed and one brush pattern per experiment, so generality is not shown.

## 9. Performance and First-Time Use (measured in the evidence runs)

| Step | Measured |
| --- | --- |
| Initial load (page ready, first city) | 2.8 s |
| Apply of the full final design from a fresh page (infrastructure + DNA + density + land use) | 4.4 s |
| Save state → Load in a new page → Apply (reproduces F) | 6.4 s |
| Scenario Verify (regenerates from scratch, identical) | 3.7 s |
| Consequence analysis after an Apply | in its own worker (HYBRID-12 fix); no longer blocks the main thread or the previews |
| HYBRID-03 worst canal / main-road preview after the fix | 13–18 ms / 39–67 ms (three isolated runs) |
| 2D / 3D switching, Presentation, comparison | HYBRID-10 / 11 reports (unchanged code) |

**Usability blockers:** none found in the scripted first-time flow, so no interface changes were made:
1. understand the initial city;
2. make one valid intervention;
3. see the generated result;
4. view it in 3D;
5. compare;
6. save and reproduce.

## 10. Final Design Evidence

See the [evidence index](./HYBRID-12-EVIDENCE-INDEX.md): baseline and final design in 2D and in 3D with the identical camera; F against O in 2D and 3D Compare; the scenario files.
