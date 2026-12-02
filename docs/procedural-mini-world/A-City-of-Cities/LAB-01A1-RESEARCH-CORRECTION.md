# LAB-01A.1 Research Correction: Who Is the Bridge For?

- **Date:** 2026-11-16.
- **Type:** research-integrity correction and measurement protocol. No generator, HYBRID code, scenario or evidence file of HYBRID-12, FINAL-01 or FINAL-02 changed. Scenario F is unchanged and still uses P1.
- **Basis:** [LAB-01A-CONTROLLED-EXPERIMENT.md](./LAB-01A-CONTROLLED-EXPERIMENT.md) (accepted as CONDITIONAL PASS) and [LAB-01A1-OD-PROTOCOL.md](./LAB-01A1-OD-PROTOCOL.md).
- **Data:** [LAB-01A-SCENARIO-MATRIX.json](./LAB-01A-SCENARIO-MATRIX.json), [LAB-01A1-OD-DATASET.json](./LAB-01A1-OD-DATASET.json), exhibition summary `experiments/urban-futures-lab/evidence/lab-01a1-summary.json`.

## 1. What Was Wrong

| Withdrawn claim | Where it appeared | What the evidence shows |
| --- | --- | --- |
| P2's south landing re-cuts the 8 programmed south-bank lots | FINAL-01 section 4; exhibition (final design reading); FINAL-02 QA; NEXT_SESSION; log entries FINAL-01 and CONCEPT-01; CONCEPT-01 section 6 | The 8 lots keep identical polygons (≤ 0.05 m) in all six controlled cities: no crossing, P1, P2, each with and without the program. Programmed land touched by either crossing: 0 m². |
| Programming the waterfront reverses the best crossing through parcel disruption | Exhibition (experiment A reading: "in the final design the balance reverses"); FINAL-01 section 4; CONCEPT-01 section 6 | The geometric changes caused by each crossing are identical with and without the program. The program changes buildings only. |
| F keeps P1 *because* it protects the designed waterfront | FINAL-01 section 4; exhibition; NEXT_SESSION | F keeps P1 because it was designed with P1. Neither crossing affects the designed waterfront. |

## 2. How the Error Arose

1. F's program overrides were selected on the P1 city. Each override records the lot's parcel id plus a lineage anchor (centroid and area).
2. In the X0 and P2 cities, the same 8 south-bank lots exist with **the same polygons and the same block** (BA483_378) but **different parcel ids**. This is the identity-only change recorded in HYBRID-05.1: 17–18 identity-only lots per crossing comparison here.
3. The reconciler found the 8 lots by anchor and reported "8 by anchor". That count was read as "8 lots re-cut".
4. The "12 direct changes" of P2 against P1 were real counts, but misread. Against the no-crossing city, P2 changes no lot. The four lots that differ between P1 and P2 are:
   - the one lot P1 re-cuts (by about 1 m, outside the program);
   - three lots that each crossing perturbs by less than 5 cm, but whose two perturbations add up to 6–7 cm in a direct P1-to-P2 comparison.
5. The same "8 by anchor" appears with **no crossing at all**. That alone shows it cannot be a crossing effect.

**Rule adopted:** parcel or block ids are never used as evidence of geometric change. Changes are measured against the matching no-bridge city by polygon comparison with explicit tolerances (protocol section 5).

## 3. Corrections Made

| File | Correction |
| --- | --- |
| `exhibition/exhibition.js` (experiment A reading) | "In the final design (below) the balance reverses" replaced by: which crossing gives the shorter route depends on where a trip starts and ends. The true experiment-A statement (P2 touches no lot, P1 re-cuts one) is kept. |
| `exhibition/exhibition.js` (final design reading) | Rewritten:<br>- states the correction and the parcel-id cause;<br>- keeps "F keeps P1" as the design choice;<br>- adds "Who is the bridge for?" with the O / D result.<br>Every value is read from `lab-01a1-summary.json` and `final-p1-vs-p2.json`, none is typed by hand. |
| [FINAL-01-INTERACTIVE-EXHIBITION.md](./FINAL-01-INTERACTIVE-EXHIBITION.md) section 4 | Correction note at the top. Table row reworded (re-identified, not re-cut). Corrected reading added. The original recommendation is kept verbatim, marked "withdrawn". The screenshot caption notes that the image shows the withdrawn text. |
| [FINAL-02-EXHIBITION-QA.md](./FINAL-02-EXHIBITION-QA.md) | Inline "CORRECTED by LAB-01A / LAB-01A.1" note |
| [NEXT_SESSION.md](../NEXT_SESSION.md) (FINAL-01 decision) | Inline correction note |
| [FINAL-EXPERIMENT-LOG.md](../FINAL-EXPERIMENT-LOG.md) (entries FINAL-01, CONCEPT-01) | Inline "CORRECTED by …" notes (the convention of HYBRID-05.1); past entries are not rewritten |
| [CONCEPT-01-URBAN-FUTURES-LAB.md](./CONCEPT-01-URBAN-FUTURES-LAB.md) | Correction note at the top; the original hypothesis is kept unchanged as history |
| `scripts/verify-final-02.mjs` check I1 | It asserted that the page contains "re-cut" (the withdrawn claim). It now asserts the stated correction, the "Who is the bridge for?" reading and the absence of the withdrawn sentence. |

**Not changed:**
- HYBRID-12 scenario F and its exports;
- `final-p1-vs-p2.json`, whose numbers are correct and reproduced exactly;
- `hybrid-12.json`;
- every HYBRID source file;
- the FINAL-01 / FINAL-02 evidence files and screenshots. The QA reruns were saved under new names and the originals restored byte for byte.

## 4. Revised Research Question

> **Who is the bridge for? How does the location of origin and destination affect the accessibility consequences of different bridge placements?**

The four kinds of result are kept apart:

| Kind | Status in this model | LAB-01A / A.1 result |
| --- | --- | --- |
| Route accessibility | Measured: road-network distance between fixed anchors | Strongly endpoint-dependent (section 5) |
| Actual geometric change | Measured: polygon comparison against the matching no-bridge city | P1: 1 lot, 2 buildings shifted ≤ 1 m; P2: none; both +15 m deck, +8–9 m road |
| Program assignment | Measured: program on lots, buildings per program | Independent of the crossing; changes buildings only |
| Social, economic, pedestrian outcomes | **Not measured** | No claim |

## 5. Research Conclusions (within this model)

All results are for seed 6202, cell (2, 1) and the LAB-01A states, with distances in metres along land roads.

1. **A crossing shortens most, not all, trips.** Against no crossing, at least one of P1 / P2 shortens 7 of the 9 registered pairs (by 13.9–358.7 m). The two trips from the west of the north bank to the centre and west of the south bank are unaffected by either.
2. **The advantage between P1 and P2 depends on the endpoints** (registered rule: ≥ 10 m and ≥ 10 %):
   - P1 is shorter for 1 pair: east-to-east (83.2 vs 167.6 m).
   - P2 is shorter for 3 pairs: every trip from the centre of the north bank (99.8 vs 121.8, 86.8 vs 198.5 and 163.6 vs 220.5 m).
   - 5 pairs show no meaningful difference. Two of them (the west anchors) use no C2 at all, because routes pass around the inland end of K1.
3. **The historical O / D pair is uninformative about the choice.** It sits between both anchors and shows 2.0 m, which is why the original framing found a near-tie.
4. **Physical disruption is small for both crossings and lower for P2.** Neither touches programmed land.
5. **Programming the south bank does not interact with the crossing choice** in the measured geometry or routes.
6. **No overall preference.** A designer who wants to serve trips between the two mouth-side ends would choose P1. One who wants to serve the centre of the north bank, including the north Commons, would choose P2. Who actually makes these trips is not known to the model.

These are statements about a procedural model. They are not claims about walking time, equity of access, actual use or real-world bridge planning.

## 6. Verification

| Check | Result |
| --- | --- |
| LAB-01A runner (`run-lab-01a.mjs`), rerun | All runs valid, reproducible, invariant holds; matrix identical apart from time fields |
| LAB-01A.1 runner (`run-lab-01a1-od.mjs`), run twice | States = LAB-01A; 60 / 60 routes reproduced; program invariance holds; dataset identical apart from time fields |
| FINAL-01 exhibition QA (`verify-final-01.mjs`) | 8 of 8 (dev and production build); result saved as `evidence/final-01-regression-after-lab-01a1.json` |
| FINAL-02 hosting QA (`verify-final-02.mjs`, local `firebase serve` of `dist/`, nothing published) | 6 of 6, with the strengthened check I1; result saved as `evidence/final-02-regression-after-lab-01a1.json` |
| Production build (`npm run build`) | Passes (existing chunk-size warning only) |
| Protected files | 95 of 95 unchanged (both runners and FINAL-01 P1) |
| HYBRID regression suites | Not rerun. No HYBRID source changed (hash-checked). F is reproduced exactly by LAB-01A, and `verify-hybrid-12.mjs` would overwrite its evidence files. |
| Markdown links | `verify-markdown-links.mjs` passes |

Corrected exhibition (production build, 1920 × 1080, seed 6202, final design reading with the correction and the O / D result):

![LAB-01A.1 corrected exhibition reading](../../assets/screenshots/procedural-mini-world/lab-01a1-exhibition-correction-after.png)

## 7. Is LAB-01B Ready?

**Yes, with a minimal scope.** Preconditions met:

- disproven claims corrected;
- O / D protocol registered and run;
- dataset reproducible, with path geometry for all 60 routes;
- geometry measured against the matching no-bridge city with explicit tolerances.

**Recommended LAB-01B (not started):**

1. The visitor picks one north anchor and one south anchor from the six registered anchors. Free placement is excluded at first because it would need live snapping and validity rules.
2. The visitor switches between no bridge, P1 and P2. The program toggle is optional: it changes buildings, not routes.
3. The map draws the real route polyline from the dataset (`routes.<scenario>.<pair>.points`), the snapped access points and the C2 deck, all on the authoritative generated geometry. No other road network is drawn.
4. A geometry panel shows the changes against the matching no-bridge city: lots and buildings by tolerance class, plus "programmed land affected: 0 m²".
5. Changing the anchors shows the advantage moving between P1, P2 and no meaningful difference. The "not measured" list stays visible.

**Remaining open items (not blocking):**

- The 2D renderer is still embedded in `hybrid.js`; LAB-01B needs a read-only renderer or a precomputed image per scenario.
- The general 5 cm compounding in `geometryDiff` remains for other comparisons.
- The anchor set is one registered rule. A different rule could shift the counts.
