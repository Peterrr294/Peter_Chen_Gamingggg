# LAB-01B Verification

- **Date:** 2026-11-16.
- **Suite:** `scripts/verify-lab-01b.mjs`. It runs Node data checks, then real Chrome (Playwright) on the Vite dev server and on the production build (`vite preview` of `dist/`).
- **Result:** **15 of 15 pass** (second run; the first run is in section 3).
- **Output, isolated:**
  - `experiments/urban-futures-lab/evidence/lab-01b-verification.json`;
  - five new `lab-01b-*.png` screenshots in `docs/assets/screenshots/procedural-mini-world/`.
  - No existing evidence directory or screenshot is written.
- **Order:** `node scripts/export-lab-01b.mjs` (only after a change to LAB-01A data) → `npm run build` → `node scripts/verify-lab-01b.mjs`.

## 1. Checks

| # | Requirement (LAB-01B Phase 8) | Check | Result |
| --- | --- | --- | --- |
| V1 | Data provenance | Exported cities have the LAB-01A geometry hashes and signatures (recomputed in Node). Routes, pairs and anchors equal the LAB-01A.1 dataset. Source sha256 unchanged since export. Water equals `regionsWith` recomputed now. | PASS |
| V2 | 1 · displayed numbers = recorded data | 60 states (10 pairs × 3 crossings × 2 programs) set by real clicks. Every network distance, change against no crossing, C2 use and connectivity in the table equals the dataset. | PASS, 0 mismatches |
| V3 | 2 · route = authoritative path geometry | Every drawn polyline equals the recorded points, and in-page `landRoute` on the loaded city equals the recorded route, 60 / 60. | PASS |
| V4 | 3 · O/D coordinates and snapping | Fixed coordinates, snapped points and offsets in text and on the map equal the dataset in every state. Snapped points are identical in all six cities (8 / 8). | PASS |
| V5 | 4 · nine formal combinations | 9 matrix cells, each pair once; every cell click selects its pair and the map updates. | PASS, 9 / 9 |
| V6 | 5 · historical pair separate | Not a matrix cell; own button; title "not one of the nine"; no bank or matrix selection while shown. | PASS |
| V7 | 6 · no regeneration | Requested modules contain no generator, worker or seed-terrain file; from HYBRID only `scenario.js`. Crossing switch 2.5–3.7 ms. | PASS |
| V8 | 7 · matrix signs and thresholds | Cell value = P1 − P2 (sign checked); category recomputed independently with ≥ 10 m and ≥ 10 %; "neither used" exactly where both routes avoid C2; the dataset convention agrees. | PASS |
| V9 | 8 · geometry against the right baseline | All change keys are `<crossing>vsX0-<program>`. Shown values: P1 1 lot + 2 buildings, P2 0 / 0, programmed land 0 m², for both programs. Exported before / after polygons exist in the X0 and crossing cities. | PASS |
| V10 | 9 · rendering = HYBRID world coordinates | Each drawn route vertex lies on a road / deck edge of its own recorded city (worst 0.005 m over 27 vertices). Screen ↔ world round trip 0 m. Pixel at the selected anchor = ink, at the P1 deck midpoint = P1 colour. Loaded hash = LAB-01A. | PASS |
| V11 | Phase 9 walk-through | P1-shorter (N-E > S-E), P2-shorter (N-C > S-C) and neither-used (N-W > S-C) trips reached. The last reading states that neither crossing is used and gives the common distance. | PASS |
| V12 | 11 · desktop layouts | 1920 × 1080 and 1440 × 900: no horizontal overflow; map 65 % / 53 % of the width and ≥ 80 % of the height; matrix and "Not measured" visible without scrolling. | PASS |
| V13 | 12 · production build | `vite preview` of `dist/`: 12 states with recorded numbers and routes, in-page hash and route checks pass. | PASS |
| V14 | No browser errors | On every page of the run. | PASS |
| V15 | 10 · protected files | 95 / 95 snapshot-protected files unchanged. The 204-file pre-LAB-01B baseline (HYBRID, hybrid-core, exhibition, LAB-01A / A.1 data) is unchanged except the expected single build input in `vite.config.js`. | PASS |

Production build: `npm run build` passes (only the existing chunk-size warning).

## 2. Performance (from the verification run)

| Measure | Value |
| --- | --- |
| Ready (dev / production preview) | 650 ms / 98 ms |
| All six cities prefetched (dev) | 769 ms |
| One city load + hash check | 24–55 ms |
| Crossing switch after prefetch | 2.6–3.7 ms |
| Map redraw | 1.3–2.4 ms |
| Three real clicks per state (Playwright wall clock) | median 92 ms, max 109 ms |

## 3. Failures on Record

- **First suite run, 14 / 15. V10 failed: "worst vertex 5.09 m off the network".**
  - Cause: the test checked all drawn routes against the P1 city only. With "show all three routes" on, the P2 route crosses the P2 deck, which does not exist in the P1 city.
  - Node then confirmed that all 60 recorded routes lie on their own city's network (≤ 0.05 m).
  - The check now uses each route's own city. The page was not changed.
- **During development:**
  - a shell-quoting error corrupted one inserted drawing function (deck labels); found by inspection and repaired before any test;
  - top-level `await` was replaced to stay within the build target;
  - a favicon 404 was removed with an empty icon link.
- **Report error caught before hand-over:** the first draft of LAB-01B-INTERACTIVE-EXPERIMENT.md section 5 gave wrong category counts. It was corrected to the verified 1 / 3 / 3 / 2.

## 4. What the Tests Do Not Show

- They show that the page displays the recorded evidence faithfully and stays within its read-only boundary.
- They do **not** show that first-time visitors understand the trade-off or find the experience engaging. That needs a user session (recommended next step in the experiment report).
