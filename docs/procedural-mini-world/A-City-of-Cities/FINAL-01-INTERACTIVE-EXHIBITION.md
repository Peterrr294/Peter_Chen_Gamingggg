# FINAL-01 Interactive Architectural Exhibition

- **Date:** 2026-11-16.
- **Status:** QA `scripts/verify-final-01.mjs` 8 of 8, on the dev server **and** the production build (`vite preview` of `dist/`); HYBRID regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14, 10 10/10, 11 9/9, 12 6/6 (evidence `hybrid-<task>-regression-after-final-01.json`)), run sequentially after the final build; `npm run build` passes. Pending review.
- **Git:** not committed. Not deployed (see [FINAL-01-DEPLOYMENT-READINESS.md](./FINAL-01-DEPLOYMENT-READINESS.md)).
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-01/`. The 95 protected files are unchanged, including the shared generators, rule files, Twin World and Procedural Film. No urban generation rule was modified.
- **Principle:** show what human-controlled procedural hybridization teaches about architecture. Every number on the page is read from the verified HYBRID-12 evidence; every image is an application screenshot of a generated city.

## 1. Routes and Information Architecture

| Route | What it is | Built from |
| --- | --- | --- |
| `/index.html` (landing) | existing site home; its main navigation gained one link, **Exhibition** | existing page |
| **`/exhibition/index.html`** (new) | the exhibition: hero, **01 Explore the Research**, **02 Design Your City**, **03 Compare the Outcomes**, **Limits** | `exhibition/index.html`, `exhibition.css`, `exhibition.js` (new) |
| `/experiments/hybrid-dual-mobility/index.html` | the validated HYBRID sandbox (editor, scenarios, 2D / 3D, Presentation) | existing |
| `…/hybrid-dual-mobility/index.html?from=exhibition` | the same sandbox opened from the exhibition (nothing preloaded) | existing |
| `…?from=exhibition&load=final` | opens the exported final design F (`evidence/hybrid-12/final-design.json`) and generates it; the status line says so; Undo returns to the procedural city | new URL entry point |
| `…?from=exhibition&present=1` | opens Presentation Mode (the five-stage design story) | new URL entry point |

- **Back to the exhibition:** an **Exhibition** link in the editor header and in the Presentation panel.
- **Build:** the exhibition is a Vite page (`vite.config.js` input `exhibition`); no new dependency.

### The three visitor experiences

**01 Explore the Research:**
- the question and the hypothesis, quoted as tested and not assumed;
- the method;
- the two inherited rule systems (values from the rule files, labelled as prototype assumptions);
- the human controls;
- findings on three separate levels: **coexistence** (FAR 14.38 vs 5.00), **spatial interaction** (route 398.7 → 126.4 m) and **local hybridization** (51 of 83 buildings);
- the **83-building analysis** as a bar: **32** match a pure city, **25** come from blended rules, **26** are pure-rule buildings changed by the neighbouring DNA. It states explicitly that this is **not a new urban typology**: orientation, blocks and waterfront are inherited, and the averages lie between the two cities.

**02 Design Your City:** six steps for a first-time visitor and three entries into the working sandbox:
- *Start designing*;
- *Open the final design F*;
- *Walk through the design story*.

The sandbox is not duplicated, and nothing is prerecorded.

**03 Compare the Outcomes:** four experiment panels, each with:
- the question;
- the controlled inputs (scenario, seed, boundary);
- tabs of same-camera application screenshots;
- a table of verified metrics, including direct / secondary / unexpected changes;
- a short reading.

| Panel | Tabs |
| --- | --- |
| A · Infrastructure | none / P1 / P2 |
| B · Urban DNA | 3D Manhattan / Venice / mixed with the identical camera; plans of the same experiment |
| C · Program | procedural / Residential + Mixed Use / Waterfront Commons on the same 16 K1 lots |
| Final design F vs O | plans, 3D views and Compare views |

**Limits:** the seven HYBRID-12 limitations, plus co-location ≠ causation and the network-signature note.

## 2. Research Evidence Mapping

| Exhibition statement | Source (read at run time) |
| --- | --- |
| FAR 14.38 vs 5.00; mixed-area rules, footprints, floors, storey heights, orientation | `evidence/hybrid-12.json` → `experiments.dna` |
| 32 / 25 / 26 of 83; 22 of 88 lots cut in neither pure city | `experiments.dna.patchworkTest` |
| Routes 398.7 / 126.4 / 124.4 m, spans 14.5 / 15.0 m, changes 6 / 0 | `experiments.infrastructure` |
| Program 12 → 16 → 0 buildings, 2,210 m² in 2 groups, frontage 56.9 of 81.4 m | `experiments.program` |
| Final F vs O (water, bridges, route, buildings, 3,143 / 2 / 0) | `final` |
| P1 vs P2 in F | `evidence/hybrid-12/final-p1-vs-p2.json` (new, section 4) |
| Signature note (`Math.atan2(80, -124)`) | `evidence/hybrid-12/network-signature-diagnosis.json` |
| Figures | 18 screenshots from HYBRID-07 / 08 / 09 / 12 (`docs/assets/screenshots/procedural-mini-world/`); captions carry scenario, seed, boundary and controlled inputs. Plans and 3D views are application screenshots cropped to the map area |

**Every figure caption** names its scenario, seed, measurement boundary and controlled inputs. In QA, all 17 experiment-tab figures loaded with such a caption (Q2).

## 3. Presentation Decisions (step 02)

- **Network signature:** the algorithm is unchanged. The Node / Chrome `axisDeg` floating-point discrepancy is documented on the exhibition's Limits section, in HYBRID-12 and in the deployment report. Historical verification is not redefined; FINAL-01 compares cities by signature and, where engines may differ, by geometry and its export (Q5).
- **First-comparison stall (Presentation Mode), fixed.**
  - *Cause (confirmed):* the first view of a new stage pair computed, on the main thread, the HYBRID-05 Compare difference (`geometryDiff`) and the HYBRID-09 consequences, and the stage build also computed the stage-to-stage consequences on the main thread.
  - *Fix:*
    1. after the five stages are generated, the existing consequences worker precomputes all 20 ordered stage pairs (Compare difference + consequences, most-used pairs first, about 4.8 s in the background);
    2. the results go into the existing caches;
    3. the stage build no longer computes on the main thread;
    4. until a pair is ready, the panel says "measuring … in a background worker" instead of blocking.
  - *Result:* the same functions with default options, so **numerical outputs are unchanged** (the HYBRID-11 replay and comparison checks pass). In the production build the first view of a comparison pair took **7.8–14.6 ms (was 695–1,059 ms)**, with **no main-thread long task** during the comparisons (Q6).
- **P1 or P2 in the final design F:** see section 4. F is **not** modified.

## 4. P1 vs P2 for the Final Design F (evidence; corrected 2026-11-16)

> **Correction (LAB-01A, LAB-01A.1):** this section originally said that P2's south landing re-cuts the 8 programmed south-bank lots, and that programming the waterfront reverses the best crossing. Both statements were wrong. They came from reading parcel-**id** changes ("carried over by lineage anchor") as geometric changes. A controlled 3 × 2 experiment shows that the 8 lots keep identical polygons with no crossing, P1 or P2, with or without the program. Details: [LAB-01A1-RESEARCH-CORRECTION.md](./LAB-01A1-RESEARCH-CORRECTION.md). Scenario F and all evidence files are unchanged.

F was generated with each crossing (`final-p1-vs-p2.json`; the numbers are reproduced exactly by LAB-01A):

| | F with P1 (as designed) | F with P2 |
| --- | --- | --- |
| Land route O → D | 126.4 m | 124.4 m (−2.0 m, −1.6 %) |
| Crossing span | 14.5 m | 15.0 m |
| Land taken by the deck (HYBRID-04 estimate) | 60 m² | 54 m² |
| The 16 programmed K1 lots | 16 by id | 16 still programmed: 8 by id, 8 by anchor. **Same polygons as with P1** (re-identified, not re-cut) |
| Changes P2 against P1 | — | 12 "direct" (4 lots, 2 buildings each way). Against the no-crossing city, P2 changes 0 lots; three of the four lots differ from P1 only by 6–7 cm |
| Mixed Use active frontage / Commons | 37.3 m / 966 m² | 37.2 m / 966 m² |

**Corrected reading:**
- F keeps P1, the crossing it was designed with. The choice is the designer's; it is **not** required to protect the waterfront.
- Neither crossing touches a programmed lot. Against no crossing, P1 re-cuts one lot outside the program (by about 1 m) and P2 none.
- Which crossing gives the shorter route depends on where a trip starts and ends (LAB-01A.1: nine registered O / D pairs, P1 shorter for 1, P2 for 3, no meaningful difference for 5).

*Original recommendation (withdrawn, kept for the record):* "Keep P1 in F. P2's south landing sits on the designed, programmed south quay and re-cuts it, for a 2 m shorter route. P1 lands east of the designed waterfront and leaves the designed edge intact. In Experiment A, where the south quay is not programmed, P2 is the better crossing."

## 5. QA (`scripts/verify-final-01.mjs`, 8 of 8)

| Check | Result |
| --- | --- |
| Q1 · build output | `dist/exhibition/index.html`, `dist/experiments/hybrid-dual-mobility/index.html`, landing with the Exhibition link |
| Q2 · exhibition (dev) | 3 chapters + limits; numbers = evidence (FAR 14.38 vs 5.00; 398.7 → 126.4 m; 51 of 83; 32 / 25 / 26); all 6 page figures and all 17 tab figures load, all captioned; no horizontal overflow at 1920 × 1080 |
| Q3 · production build | same numbers; every figure asset resolves from `dist/` |
| Q4 · sandbox entry and return | *Start designing* → working editor (generated city, nothing preloaded); *Exhibition* link → back |
| Q5 · real scenario loading | *Open the final design F* generates exactly the exported F (signatures = export = Node); 3D shows 1,207 / 1,207 buildings and all decks; view and mode switches do not regenerate |
| Q6 · Presentation | 20 / 20 pairs precomputed in the worker (4.8 s); first comparison 7.8–14.6 ms; no long task |
| Q7 · desktop layouts | sandbox map fully in view at 1920 × 1080 (978 px) and 1440 × 900 (798 px), modes visible, panel scrolls, no overflow; exhibition fits at 1440 × 900 |
| P1 · integrity | 95 protected files unchanged; no browser error on any route |

**QA history:**
- The first QA run hung on lazy-loaded off-screen figures; the verifier now forces eager loading and caps the wait.
- Two checks were then corrected:
  - Q2 now clicks each experiment tab and waits for its figure, instead of counting images present;
  - Q4 accepts that the URL intent is recorded after the first city.

## 6. Screenshots (actual application, production build)

- **Opening view, 1920 × 1080:** ![](../../assets/screenshots/procedural-mini-world/final-01-exhibition-hero-after.png)
- **Explore the Research: findings and the 83-building analysis:** ![](../../assets/screenshots/procedural-mini-world/final-01-exhibition-research-after.png)
- **Design Your City:** ![](../../assets/screenshots/procedural-mini-world/final-01-exhibition-design-after.png)
- **Compare: Urban DNA:** ![](../../assets/screenshots/procedural-mini-world/final-01-exhibition-compare-dna-after.png)
- **Compare: final design F vs O with the P1 / P2 reading** (captured before the LAB-01A.1 correction; it shows the withdrawn text; the corrected page is `lab-01a1-exhibition-correction-after.png`, linked in the correction report): ![](../../assets/screenshots/procedural-mini-world/final-01-exhibition-compare-final-after.png)
- **Exhibition at 1440 × 900 (experiment A):** ![](../../assets/screenshots/procedural-mini-world/final-01-exhibition-1440-after.png)
- **Sandbox opened from the exhibition with F, 3D:** ![](../../assets/screenshots/procedural-mini-world/final-01-sandbox-final-3d-after.png)
- **Presentation from the exhibition, E vs D, 2D | 3D:** ![](../../assets/screenshots/procedural-mini-world/final-01-presentation-compare-after.png)
- **Sandbox at 1440 × 900:** ![](../../assets/screenshots/procedural-mini-world/final-01-sandbox-1440-after.png)

## 7. Files

- **New:**
  - `exhibition/index.html`, `exhibition/exhibition.css`, `exhibition/exhibition.js`;
  - `scripts/verify-final-01.mjs`;
  - `experiments/hybrid-dual-mobility/evidence/final-01.json`, `evidence/hybrid-12/final-p1-vs-p2.json`.
- **Changed:**
  - `vite.config.js`: the `exhibition` input;
  - `index.html` (landing): one nav link;
  - `experiments/hybrid-dual-mobility/index.html` and `hybrid.css`: Exhibition links;
  - `hybrid.js`: URL entry points, presentation pair warm-up, non-blocking stage panel;
  - `consequencesWorker.js`: the `pair` message, store of 10 cities.
- **Unchanged:** all generators and rule files, the scenario format, editor behaviour (regressions).

## 8. Local Preview

```
npm run build
npm run preview          # then open http://localhost:4173/exhibition/index.html
# or during development:
npm run dev              # http://localhost:5173/exhibition/index.html
```

## 9. Remaining Issues

- **Images:** exhibition figures are full-application screenshots cropped by CSS to the map area. They are real, but a clean plan export (map only) would read better at large sizes.
- **Mobile:** no mobile layout (out of scope); the exhibition is laid out for ≥ 1440 px.
- **Signature engine sensitivity:** documented; a decision on rounding `axisDeg` before hashing is pending.
- **Research scope:** one site, one seed, one brush pattern per experiment (stated on the page).
- **Deployment blockers:** see the deployment report.
