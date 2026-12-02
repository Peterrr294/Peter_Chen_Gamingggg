# LAB-01A Controlled Urban Trade-off Experiment

- **Date:** 2026-11-16.
- **Type:** controlled Node experiment. No generator, HYBRID file, exhibition or shared module changed (95 of 95 protected files and all 20 HYBRID source files unchanged; checked by the runner). No UI or renderer built.
- **Runner:** `scripts/run-lab-01a.mjs` (new; read-only use of `hybridGenerator.js`, `scenario.js`, `consequences.js`, `landUse.js`).
- **Data:** [LAB-01A-SCENARIO-MATRIX.json](./LAB-01A-SCENARIO-MATRIX.json) (every number below is read from it).
- **Concept under test:** [CONCEPT-01-URBAN-FUTURES-LAB.md](./CONCEPT-01-URBAN-FUTURES-LAB.md) section 6, "The Bridge Dilemma".
- **Assessment: CONDITIONAL PASS.** The data is valid and reproducible, but the Bridge Dilemma as stated is **not supported**. The conflict between the crossing and the programmed waterfront was an artefact of reading parcel ids. A different trade-off is real: *which part of the waterfront each bridge connects*. The research narrative must be revised before any interface is built.

## 1. Experimental Design

### 1.1 Variables

| Variable | Levels |
| --- | --- |
| **A: crossing C2 over K1** | X0 no additional crossing · P1 anchor (2060, 1213) · P2 anchor (2020, 1214) (HYBRID-04 proposals) |
| **B: south-bank program** | S0 the 8 south-bank K1 lots procedural · S1 the 8 south-bank K1 lots Mixed Use, exactly as in F |

### 1.2 Exact program assignment

- Selection is the same as in `verify-hybrid-12.mjs`. It uses the lots of the P1 city without any program, with centroid less than 32 m from K1 and 1915 < x < 1990. Lots with z < 1215 are on the north bank; the rest are on the south bank.
- North bank: 8 lots, 966 m², **Waterfront Commons in all six runs** (part of F's context, held constant).
- South bank: 8 lots, 1,244 m². S0 leaves them procedural; S1 assigns Mixed Use.
- Each override records its lot id, centroid anchor and area (lineage). The S1 list is identical to F's exported override list (`S1EqualsFOverrideList: true`).

### 1.3 Shared conditions (all six runs)

Seed 6202, urban seed and cell (2, 1); generator HYBRID-01.5 v1; baseline main road (grid preset); K1 (2090, 1212) → (1990, 1215) → (1860, 1225); DNA = HYBRID-07 C (3 × 3 alternating strokes at (1925, 960)); density +0.3 at (1990, 1195) r 110 m; **C1 absent** (as in F; M1 and the Venice bridges are generated); O (2030, 1184), D (2030, 1244); metrics over the 512 m study area, changes over the 1024 m cell; quay analysis by 0.25 m raster over the 16 reference K1 lot polygons.

### 1.4 Which earlier runs qualify

| Earlier run | Conditions match? | Used |
| --- | --- | --- |
| HYBRID-12 final F | Yes | Reproduced by P1-S1: signatures and geometry hash `127e02ee` identical, route 126.4 m |
| FINAL-01 F with P2 (`final-p1-vs-p2.json`) | Yes | Reproduced by P2-S1: route, 8 by anchor, Mixed Use frontage 37.2 m, 12 direct changes P2 vs P1 identical |
| HYBRID-12 experiment A (none / P1 / P2) | No: C1 present, no DNA, density or land use | Not used |
| HYBRID-12 experiment C (programs) | No: C1 present, no C2, different DNA and density | Not used |
| HYBRID-12 baseline O | No: no K1 | Not used |

## 2. Six-Scenario Matrix

All six are valid cities. In every run: 0 road samples and 0 buildings in the authoritative water, 0 road samples inside buildings, 0 road–canal crossings, 0 self-intersecting lots, land components 2 (cell). Each input was generated twice; signatures and geometry hash were equal both times. Generation took 3.2–3.6 s per run in Node.

| | X0-S0 | X0-S1 | P1-S0 | P1-S1 (= F) | P2-S0 | P2-S1 |
| --- | --- | --- | --- | --- | --- | --- |
| C2 deck | — | — | (2058.7, 1205.6) → (2061.2, 1219.9), 14.5 m | same | (2002.9, 1207.6) → (2005.5, 1222.4), 15.0 m | same |
| C2 landing to nearest K1 program lot | — | — | 74.2 m (south) / 75.9 m (north) | same | 20.3 m / 21.1 m | same |
| Route O → D, network / door-to-door | 398.7 / 420.6 m | 398.7 / 420.6 m | 126.4 / 148.3 m | 126.4 / 148.3 m | 124.4 / 146.3 m | 124.4 / 146.3 m |
| Bridges used by the route | none | none | C2 | C2 | C2 | C2 |
| Network / blocks / parcels signature | 98294835 / 608D5028 / 2E82CE91 | identical to X0-S0 | 35D48E1E / E0B88C02 / 9471CF14 | identical to P1-S0 | 4FD6DD85 / 2FEAF802 / 69183F67 | identical to P2-S0 |
| Buildings signature | DD6EBDE6 | 3702CA22 | 6BACD285 | 7B211C07 | BC4546C3 | 2AFFF938 |
| Blocks / lots / buildings (cell) | 52 / 1409 / 1205 | 52 / 1409 / 1207 | 53 / 1409 / 1205 | 53 / 1409 / 1207 | 53 / 1409 / 1205 | 53 / 1409 / 1207 |
| Lots changed vs X0 (same program) | — | — | 1 re-cut (+3 within 5 cm) | same | 0 (+1 within 5 cm) | same |
| Buildings changed vs X0 | — | — | 2 shifted | same | 0 | same |
| South K1 lots geometrically unchanged | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 |
| South programmed area (Mixed Use) | 0 | 1,244 m² | 0 | 1,244 m² | 0 | 1,244 m² |
| South programmed area affected by C2 | n/a | 0 m² | n/a | 0 m² | n/a | 0 m² |
| South quay buildings / floor area / FAR | 6 / 18,447 m² / 14.83 | 8 / 26,152 m² / 21.03 | 6 / 18,449 / 14.83 | 8 / 26,157 / 21.03 | 6 / 18,444 / 14.83 | 8 / 26,150 / 21.03 |
| Mixed Use active frontage | — | 37.2 m | — | 37.3 m | — | 37.2 m |
| North Commons (all runs) | 966 m², 100.5 m water edge, 8 of 8 frontage-connected | same | same | same | same | same |
| Land-use reconciliation | 8 by id | 8 by id + **8 by anchor** | 8 by id | 16 by id | 8 by id | 8 by id + **8 by anchor** |
| Conflicts | 0 | 0 | 0 | 0 | 0 | 0 |

The floor-area differences of 2–7 m² between crossings on identical south lots are attributed to footprint perturbations below 5 cm. That attribution is **not separately verified**.

## 3. Interaction Effects

### 3.1 Invariant: land use alone does not change geometry. **Holds.**

For each crossing, S0 and S1 have identical network, block and parcel signatures, identical lot polygons and identical lot ids, and 0 lots added or removed. The program changes only the buildings on the 8 south lots: 6 procedural buildings are replaced by 8 Mixed Use buildings (14 direct changes, 0 secondary, 0 unexpected). This result is the same under X0, P1 and P2.

### 3.2 Physical geometry changes caused by crossing placement

| Comparison | Lots changed (geometry) | Buildings | Infrastructure | On the K1 program lots |
| --- | --- | --- | --- | --- |
| P1 vs X0 | 1 lot at (2042, 1239), 119 → 120 m², one extra vertex; 3 more within 5 cm | 2 towers (93.6 / 97.2 m) shifted ≤ 1 m, same footprint and height | +8 m road, +15 m deck; blocks +4 / −3 | 0 m² |
| P2 vs X0 | 0 (1 within 5 cm) | 0 | +9 m road, +15 m deck; blocks +4 / −3 | 0 m² |
| P2 vs P1 | 4 counted: the P1 lot above + 3 lots shifted 6–7 cm | the same 2 towers | — | 0 m² |

- The changed-lot sets are **identical under S0 and S1** for every pair. Crossing geometry does not depend on the program.
- In P2 vs P1, three of the four "changed" lots moved only 6–7 cm. Each crossing perturbs them by less than 5 cm against X0, but the two shifts add up and pass the 5 cm tolerance of `geometryDiff` when P1 and P2 are compared directly. The same 12 "direct changes" were reported in FINAL-01.
- No changed lot overlaps any of the 16 programmed K1 lots (raster overlap 0 m² in all six comparisons).

### 3.3 Consequences for the program, and the source of the discrepancy

The earlier reading (FINAL-01 section 4, the exhibition text, CONCEPT-01 section 6) said "P2 re-cuts the 8 programmed south-bank lots". It came from the land-use report showing **8 by anchor** in F with P2. LAB-01A shows the cause:

- The 8 south lots have the same polygons and the same block (BA483_378) in all six cities.
- Their **parcel ids** differ between the P1 city (where F's selection was made) and the X0 / P2 cities. This is the identity-only id change already recorded as an open item in HYBRID-05.1 (14–16 identity-only lots per comparison here).
- The reconciler therefore finds them by anchor in X0 *and* P2, even with no crossing at all. "8 by anchor" means "re-identified", not "re-cut".

Conclusion: in this configuration the crossing choice has **no consequence** for the programmed waterfront. Programming the south bank does not change what either crossing disrupts.

## 4. Supplementary: Where the Connection Matters

The matrix route uses one O / D pair at x = 2030, which lies almost halfway between the two anchors. The existing `landRoute` was re-run on the S0 cities with mirrored pairs at the same z (1184 / 1244). This check is supplementary and is not part of the matrix boundary.

| Pair at x | X0 | P1 | P2 | Note |
| --- | --- | --- | --- | --- |
| 1950 (middle of the programmed quay) | 247.4 m | 247.4 m | 247.4 m | No route uses C2 |
| 1990 (east end of the programmed quay) | 314.7 m | 185.5 m | **73.8 m** | P2 is 111.7 m shorter |
| 2030 (matrix O / D) | 398.7 m | 126.4 m | 124.4 m | 2.0 m difference |
| 2070 (near the mouth) | 487.6 m | **76.5 m** | 188.0 m | P1 is 111.5 m shorter |
| 2110 | 55.3 m | 55.3 m | 55.3 m | No route uses C2 |

The difference between P1 and P2 is not 2 m. Each bridge cuts the distance by about 110 m around itself and does nothing beyond roughly 40–80 m. Only five pairs were tested, all on one line in z.

## 5. Architectural Interpretation

**Does P1 or P2 give a meaningful O–D advantage?** For the fixed O / D, no: 2.0 m (1.6 %). Both crossings cut the route by 68 % against no crossing (398.7 → 126.4 / 124.4 m). Between them, the advantage is local and symmetric (section 4). P2 serves the east end of the programmed quay; P1 serves the area near the mouth.

**Which crossing disrupts more physical geometry?** P1, slightly: one lot re-cut by about 1 m and two towers shifted by up to 1 m, outside the programmed quay. P2 changes no lot or building against no crossing. Both add about 15 m of deck and 8–9 m of approach road. At the scale of the 1024 m cell, both disruptions are negligible.

**Does programming the south bank change the consequences of that disruption?** No. The disrupted geometry is identical under S0 and S1, and it never touches a programmed lot.

**Is there an actual conflict between connectivity and waterfront use?** Not in the measured geometry. The measured relation between the bridge and the waterfront is **proximity**: the P2 landing is about 20 m from both programmed banks; the P1 landing is about 75 m away.

**Under which stated priorities would a designer prefer P1 or P2?**

| Stated priority | Measured basis | Preference |
| --- | --- | --- |
| Link the programmed waterfront (Commons, Mixed Use) across K1 | Pair x = 1990: 73.8 vs 185.5 m; landing 20 vs 75 m | P2 |
| Link the area near the canal mouth | Pair x = 2070: 76.5 vs 188.0 m | P1 |
| Disturb existing fabric as little as possible | 0 vs 1 lot / 2 buildings | P2 (marginal) |
| Keep bridge traffic and road approaches away from the designed waterfront | Landing distance 75 vs 20 m | P1, but the *effect* of a nearby landing is **not measured** |
| Shortest link between O and D | 124.4 vs 126.4 m | Neither (difference within the variation shown in section 4) |

**Which claims cannot be established with current metrics?** Whether people would use either bridge; walking time or comfort; the effect of a landing on the commons or the Mixed Use frontage (noise, footfall, views); boat clearance; cost; whether the result holds for other O / D sets, other program selections, seeds or cells; and any causal claim beyond spatial co-location.

**Model versus the real world.** All statements above are demonstrated within this procedural model, on one site, one seed and one set of rules. They say nothing general about bridges and waterfronts in real cities. What the model *does* show is that here infrastructure and land use are separable decisions, and that the value of a crossing depends on which destinations it serves.

## 6. Data Integrity

- **Reproducibility:** 6 of 6 runs regenerate identically (signatures and geometry hash).
- **Historical agreement:** F and F with P2 are reproduced exactly; their numbers were right, and only their spatial reading was wrong.
- **Identical boundaries:** the same study window, cell, O / D and reference lot polygons are used in every run.
- **Not modified:** 95 of 95 protected files and all 20 HYBRID source files are unchanged during the run.
- **Open items (recorded, not fixed):**
  - `geometryDiff` uses a 5 cm tolerance between two cities. Two crossings that each move a lot by less than 5 cm can show a "change" when compared directly.
  - Land-use reports call every re-identified lot "by anchor", which reads as re-cut.
  - Parcel ids change while the geometry stays the same (identity-only changes, HYBRID-05.1).
- **Corrections required elsewhere (not made here, by scope):**
  - FINAL-01 section 4 and its recommendation "keep P1".
  - The exhibition reading at `exhibition/exhibition.js` lines 68 and 80 ("in the final design the balance reverses"; "its south landing cuts the programmed south quay").
  - CONCEPT-01 section 6 (a correction note is added at its top).

## 7. Recommended Minimal LAB-01B Interaction (Not Implemented)

Built only on what LAB-01A measured:

1. **Question:** "Which side of the quay should a second bridge connect?" (not "what does the bridge destroy?").
2. **DEFINE:** the visitor places, or picks from 3–5 fixed choices, one north and one south *destination* on the quay. These stand in for "who should be connected" and are drawn on the map.
3. **INTERVENE:** choose X0, P1 or P2; precomputed matrix cities only, so the wait is 0 s.
4. **DISCOVER:** the route trace for the visitor's own pair, next to the fixed O / D, plus:
   - landing distance to the programmed banks;
   - *geometric* lot changes (raster overlap), never id-based counts;
   - an explicit "programmed waterfront affected: 0 m²".
5. **RECONSIDER:** move the destinations and see the preference flip (section 4). Toggle the south program to see that it changes buildings but not the crossing's footprint.
6. **Always visible:** "not measured": use, walking time, landing effects on the waterfront, boats, cost.

Before LAB-01B, three things must be in place:

- The O / D set must be formalised as a declared measurement boundary and re-run as evidence, not supplementary.
- Comparisons must use a lot-change measure that compares each city with a common reference (X0), so the 5 cm effect cannot compound.
- The exhibition correction must be decided.

## 8. Exclusions Kept

No generator rule, HYBRID file, exhibition, renderer or UI changed; no FINAL-02, growing-world, commit, push or deployment.
