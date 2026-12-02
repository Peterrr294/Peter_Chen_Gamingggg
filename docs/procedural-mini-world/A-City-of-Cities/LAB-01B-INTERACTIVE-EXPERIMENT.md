# LAB-01B Which Trips Does the Bridge Serve?

- **Date:** 2026-11-16.
- **Type:** first interactive research prototype of the Urban Futures Lab. It is not a generator: it draws six recorded cities and 60 recorded routes.
- **Route (local):** `npm run dev` → `/experiments/urban-futures-lab/index.html`; or `npm run build && npm run preview` → `http://localhost:4173/experiments/urban-futures-lab/index.html`. It is not linked from the exhibition or the landing page.
- **Verification:** [LAB-01B-VERIFICATION.md](./LAB-01B-VERIFICATION.md) (15 of 15).
- **Inputs:**
  - [LAB-01A-CONTROLLED-EXPERIMENT.md](./LAB-01A-CONTROLLED-EXPERIMENT.md) and [LAB-01A-SCENARIO-MATRIX.json](./LAB-01A-SCENARIO-MATRIX.json);
  - [LAB-01A1-RESEARCH-CORRECTION.md](./LAB-01A1-RESEARCH-CORRECTION.md), [LAB-01A1-OD-PROTOCOL.md](./LAB-01A1-OD-PROTOCOL.md) and [LAB-01A1-OD-DATASET.json](./LAB-01A1-OD-DATASET.json).
- **Not committed, not deployed, not integrated into the exhibition.**

## 1. Phase 0: Inputs Verified

| Input | Finding |
| --- | --- |
| Six scenarios | Regenerated with the recorded inputs; all six geometry hashes and signatures equal LAB-01A (export refuses otherwise) |
| 60 routes | 10 pairs × 6 scenarios with full path polylines; the dataset is copied unchanged (checked byte-equal by V1) |
| Point references | 8: six formal anchors (N-W, N-C, N-E, S-W, S-C, S-E) and the two historical endpoints H-O (2030, 1184), H-D (2030, 1244). Coordinates are used exactly as registered. |
| Protected work | Hash baseline of 204 HYBRID, hybrid-core, exhibition and LAB-01A / A.1 files taken before any change; unchanged at the end (V15) |

## 2. What Was Built

### 2.1 Read-only data export (`scripts/export-lab-01b.mjs`)

- **Cities:** regenerates the six LAB-01A states with the recorded inputs and stops unless each one equals the LAB-01A matrix. It then writes each city's generator `render` unchanged (edges, blocks, parcels, buildings, open spaces): `experiments/urban-futures-lab/data/scenario-<id>.json`, about 0.95 MB each.
- **Water:** written once as `canalField.regionsWith(fields, studyWindow(), phi_total)`, the call the HYBRID worker uses for applied water (`data/water.json`). K1 is identical in all six states.
- **`data/lab.json`:**
  - anchors, pairs, routes and geometry classification copied from the O/D dataset, with the source files' sha256;
  - changed lot and building polygons, located from the recorded centroids (no new classification);
  - added road and deck pieces from `scenario.js geometryDiff`, each crossing against its matching X0.

### 2.2 Page (`experiments/urban-futures-lab/`)

- **Read-only 2D renderer** (`lab.js`, canvas):
  - world x to the right, z down (north up), the same coordinates as HYBRID;
  - draws water, lots, Commons open spaces, buildings, roads and decks from the exported render;
  - drag to pan, wheel to zoom, "Fit corridor" and "Fit study area".
- **Validation in the page:** imports `scenario.js` from HYBRID (a module with no imports) for two checks only.
  - `geometryHash(render)` of each loaded city must equal LAB-01A.
  - `landRoute(render, anchors)` is recomputed for every selection and must equal the recorded route.
  - The result is shown in the "Data check" line.
- **Nothing is generated.** No generator, worker or seed-terrain module is ever requested (V7).

### 2.3 Reused versus new

| Part | Source |
| --- | --- |
| City geometry (roads, decks, lots, buildings, open spaces) | Generator `render` of the six LAB-01A states, unchanged |
| Water | `canalField.regionsWith` (HYBRID worker path) |
| Routes and access points | LAB-01A.1 dataset (`landRoute`), unchanged |
| Hash and route re-check | `scenario.js geometryHash`, `landRoute` (imported) |
| Change polygons | LAB-01A.1 classification (centroids) + `geometryDiff` road / deck pieces |
| New | Canvas renderer, controls, matrix, panels, verification suite |

## 3. Interaction

**CHOOSE DESTINATIONS → COMPARE BRIDGES → INSPECT ROUTES → CHANGE DESTINATIONS** (step strip at the top; the map prompt says what to do next).

- **Left panel:**
  - one north-bank and one south-bank point (West / Centre / East), also selectable by clicking the points on the map;
  - a separate "Historical reference pair" button;
  - crossing None / P1 / P2;
  - "Show all three routes" and "Show geometric changes";
  - south-bank program Procedural / Mixed Use (as F);
  - the persistent **Not measured** list: walking time, travel behaviour, equity of access, construction cost, boat clearance, waterfront activity.
- **Map (main element):**
  - the selected route is thick and solid; the other two are dashed;
  - fixed points are circles and road access points are squares, joined by a dashed access line labelled with its offset;
  - the built deck is solid and the other site is ghosted;
  - magenta outlines show geometric changes, dashed before and solid after.
- **Right panel:**
  - **Difference matrix (3 × 3)** of the nine formal trips. Value = P1 − P2 network metres. Categories follow the registered rule (≥ 10 m and ≥ 10 % of the shorter route): P1 shorter, P2 shorter, no meaningful difference, or neither added crossing used (dashed). Clicking a cell selects the trip.
  - **Selected trip:** network distance, change against no crossing, C2 use and connectivity for all three crossings; fixed and snapped points with access offsets, labelled as not part of network distance and not walking time; deck-to-trip-line distance (descriptive); a neutral reading built from the numbers.
  - **Geometric change** against the matching no-crossing city (same program), with the tolerances stated.
  - **"What the nine trips show"** (closed by default) and the data-check line.

There are no scores, rankings, rewards or success states, and no bridge is recommended.

## 4. Actual Behaviour (recorded walk-through, 1920 × 1080)

**1 · A trip where P1 is shorter:** North East → South East, P1 selected. The P1 route crosses directly at the mouth (83.2 m). The dashed P2 route runs west along the north quay to P2 and back east (167.6 m). Without a crossing: 441.9 m around the inland end of K1.

![LAB-01B P1 shorter](../../assets/screenshots/procedural-mini-world/lab-01b-p1-shorter-after.png)

Seed 6202, cell (2, 1), N-E > S-E, P1, south bank Mixed Use (as F).

**2 · Change destinations, P2 is shorter:** North Centre → South Centre. P2 lies 29.3 m from the trip line and gives 86.8 m. P1 lies 85.1 m away and gives 198.5 m. Same bridges, opposite outcome.

![LAB-01B P2 shorter](../../assets/screenshots/procedural-mini-world/lab-01b-p2-shorter-after.png)

Seed 6202, N-C > S-C, P2, Mixed Use (as F).

**3 · Neither added crossing used:** North West → South Centre. All three routes are 216.8 m and go around the inland end of K1. The reading says: "Neither added crossing is on the shortest route for this trip … Building P1 or P2 changes nothing for this trip in this model."

![LAB-01B neither used](../../assets/screenshots/procedural-mini-world/lab-01b-neither-used-after.png)

Seed 6202, N-W > S-C, P2, Mixed Use (as F).

**Geometric change with P1** (close-up): one re-cut lot (+1 vertex, +0.75 m²) and two buildings shifted by up to 1 m, outside the programmed lots. With P2 the panel reads "0: none".

![LAB-01B P1 geometry](../../assets/screenshots/procedural-mini-world/lab-01b-p1-geometry-debug.png)

Seed 6202, N-C > S-C, P1 against X0, Mixed Use (as F).

**Does the map make the differences understandable?** This is our reading of the screenshots, not a user test.

- **Where one bridge wins:** yes. The losing route visibly travels along the quay to the farther deck, and the deck-to-trip-line distances name the reason.
- **Where neither bridge is used:** partly. The three routes coincide, so the map shows one line; the absence of benefit is carried by the text and by three identical numbers.
- **Geometric change:** visible only at close zoom, which matches its real size (≤ 1 m). At corridor scale it is a thin magenta outline.
- **First-time users:** whether they find this clear or engaging is **not tested**.

## 5. Research Interpretation Available in the Page

All of it is computed from the dataset and shown under "What the nine trips show" (categories checked by V8):

- **P1 shorter for 1 trip:** North East → South East.
- **P2 shorter for 3 trips:** all from the north-bank centre.
- **No meaningful difference for 3 trips:** North East → South Centre and South West (5.3 m each); North West → South East (13.9 m, below 10 % of 279.7 m; only P2 is on that route).
- **Neither added crossing used for 2 trips:** North West → South Centre and South West. Routes pass around the inland end of K1.
- **The historical pair** alone shows 2.0 m between P1 and P2; it cannot characterise the corridor.
- **The south-bank program changes no route:** all 30 trip × crossing distances and polylines are identical under both programs.

The protocol report (LAB-01A.1 §6) groups the last two kinds together as 5 trips with "no meaningful difference". The page shows them separately (3 + 2), as LAB-01B asks; the counts agree.

These are statements about this procedural model only. They say nothing about walking time, use, equity or real transport benefit.

## 6. Performance (dev server unless stated; from the verification run)

| Measure | Value |
| --- | --- |
| Page ready (first city drawn) | 650 ms dev · 98 ms production preview |
| All six cities prefetched | 769 ms after opening |
| Loading one recorded city (incl. geometry-hash check) | 24–55 ms |
| Switching crossing after prefetch | 2.6–3.7 ms |
| Map redraw | 1.3–2.4 ms |
| In-page `landRoute` re-check | about 1 ms |

## 7. Known Limitations

1. The matrix needs the explanatory note under it. Cells are text-heavy at 380 px.
2. Where routes coincide (neither crossing used), the map shows one line; the text carries the explanation.
3. Geometric changes are small and visible only when zoomed in.
4. Six fixed anchors only. Free placement would need live snapping rules and validity flags, and is not offered.
5. The page ships about 6 MB of static city data, loaded from local files; fine on a desktop, not tuned for slow networks.
6. 2D only; no 3D view in this prototype.
7. Network distance on land roads is not walking time. Who makes which trip is not modelled.
8. Desktop only (tested at 1920 × 1080 and 1440 × 900).
9. Not tested with first-time users.

## 8. Recommended Next Step

The prototype shows what LAB-01A.1 measured, so the next useful step is evidence about people rather than more code: **a short session with 3 first-time users**. Ask them to explain why the same bridge serves one trip and not another, and whether the "neither used" trips read correctly. Any change to the coinciding-routes display or to the anchor set should follow from that session.
