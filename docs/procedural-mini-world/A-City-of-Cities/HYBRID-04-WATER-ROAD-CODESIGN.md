# HYBRID-04 Water–Road Co-Design

- **Date:** 2026-11-13.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-04.mjs`: 17 of 17;
  - regressions on the final code: HYBRID-03 18/18, 02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20 (saved as `evidence/hybrid-*-regression-after-04.json`; their original evidence and screenshots are kept);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-04.json`.
- **Workflow demonstrated end to end (page, real clicks):**
  1. Edit canal K1 and Apply.
  2. **Propose crossings:** a diagnosis plus 4 legal alternatives from the existing bridge solver.
  3. Select P1 on the map, Apply; select P2, Apply.
  4. Keep K1 without a crossing, Apply.
  5. Each Apply regenerates roads, bridges, blocks, parcels and buildings.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-04/`. The 95 protected files are unchanged (P1).

## 1. Canal-Induced Road Changes (diagnosis)

`codesign.js` `diagnoseCanal` compares the same draft's network without and with the canal. It uses the actual generated edges (the worker's draft networks) and the authoritative water (`phi_total`), never visual overlap.

Results for K1 = mouth (2090, 1212) → (1990, 1215) → (1860, 1225), with designer crossing C1 at (1950, 925):

| Item | Result |
| --- | --- |
| Roads cut by the new water (edges of the no-canal network with a 2 m sample in K1) | 3 edges, 324 m |
| Dead ends at the new shore (degree-1 nodes within 10 m of the bank) | 2 |
| Land components, draft network before the final repair steps | 3 → 5 |
| Reachable road length from the main road (study area), same network | 4,455 → 5,068 m |
| Bridges still valid (landings dry, deck over water) | 9 of 9 |
| Designer overrides to reconcile | none (C1 is far from K1) |

**What the diagnosis shows:** the canal does cut roads. In the final city, however, the Venice quays re-route around the canal tip, and the generator's repair steps (restoring cut-off lanes, trimming dead ends) reconnect the pieces: 2 components, the same as without the canal (section 4). The real cost of the canal is therefore a detour, not a disconnection: two places facing each other across K1 are 188–445 m apart along the roads.

## 2. Crossing Proposals (existing solver only)

`proposeCrossings`:

- **Anchors:** every 20 m along the K1 centreline (from 30 m after the mouth), passed to the existing crossing solver (HYBRID-02 / 02B rules). A crossing bound to K1 must cross K1 itself (`canalFilter`).
- **Duplicates:** decks less than 30 m apart are merged.
- **Measurement:** each candidate is inserted into a copy of the draft network with the same functions Apply uses, then measured on that graph.
- **Nothing is applied automatically,** and nothing is invented: when no position is legal, the reply lists the failed rules.

| Proposal | Along K1 | Deck centre | Span | Added road | Detour without it → with it | Land taken (approaches) | Reachable road (estimate) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | 30 m | (2060, 1213) | 14.5 m | 10 m | 445 → 14.5 m | 60 m² | 5,092 m |
| P2 | 70 m | (2004, 1215) | 15 m | 9 m | 332 → 15 m | 54 m² | 5,092 m |
| P3 | 130 m | (1968, 1217) | 15 m | 9 m | 260 → 15 m | 54 m² | 5,091 m |
| P4 | 150 m | (1932, 1220) | 15 m | 9 m | 188 → 15 m | 54 m² | 5,091 m |

- **Every proposal is legal:** landings ≥ 1 m from the true water, deck over water, two real road connections, detour shortened (D2).
- **Estimates:** proposal metrics come from the draft network before the final repair steps, and the panel says so. Apply computes the authoritative city.

## 3. Designer Selection, Draft and Apply

- **Map:** in Edit Canal, "Propose crossings" draws P1–P4 on the map (dashed decks, purple connectors, numbered labels).
- **Selecting:** clicking a label, or the list entry, selects it. The selection becomes the co-design crossing `C2 = { anchor, target: 'K1' }` of the draft and is validated by the normal bridge preview. "Keep K1 without a crossing" removes it.
- **Designer bridges are never overwritten:** the selection only uses slot C2. C1 and every bridge edit keep their decks (D5). The canal's bridge-protection rule exempts crossings bound to K1.
- **Draft versioning:** proposals are tied to the draft without the C2 slot. After the canal or the road changes they are marked stale, are no longer drawn, and cannot be chosen (B6, B7). Stale worker replies are dropped.
- **Apply:** it revalidates the whole draft. If K1 is later removed or moved so that C2 no longer crosses it, Apply is rejected explicitly ("crossing C2 (bound to canal K1): … select another proposal or keep K1 without a crossing") and the previous city is kept.

## 4. Outcome Comparison (seed 6202, same K1, full generation = page)

| Measure | A · no additional crossing | B · P1, nearest the Manhattan grid (13 m) | C · P2, alternative |
| --- | --- | --- | --- |
| Bridges | 9 | 10 | 10 |
| New deck | — | (2058.7, 1205.6) – (2061.2, 1219.9) | (2002.9, 1207.6) – (2005.5, 1222.4) |
| Detour across K1 at that place | 445 m (P1) / 332 m (P2) | 14.5 m | 15 m |
| Land components | 2 | 2 | 2 |
| Reachable road length (main-road component, study area) | 5,147 m | 5,171 m | 5,170 m |
| Blocks (whole cell) | 52 | 53 | 53 |
| Parcels | 441 | 443 | 441 |
| Buildings | 402 | 404 | 403 |
| Land roads across a canal / road samples in water / buildings in water | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Generation | 2.5 s | 2.8 s | 3.1 s |

The three building signatures differ, so different bridge locations give demonstrably different valid cities (D4, B4). Each crossing adds a block (52 → 53) by closing a loop across K1.

## 5. Performance (same machine, warm dev server)

| Measure | Value |
| --- | --- |
| Propose crossings (page click to list) | 404 ms (worker 371 ms: diagnosis 2 ms, proposals 302 ms; draft networks cached) |
| First proposals for a new draft (two draft networks built once) | About 1.4 s (Node) |
| Apply: canal / B / C / keep without | 3.02 / 3.08 / 3.75 / 3.07 s |
| Max drag frame | 5.6 ms |

## 6. Tests (`scripts/verify-hybrid-04.mjs`, 17 of 17)

| # | Check |
| --- | --- |
| D1 | Diagnosis on the real draft network and authoritative water |
| D2 | ≥ 2 distinct legal proposals from the solver only |
| D3 | Selection = Apply (exact deck) |
| D4 | Different valid outcomes, 0 conflicts, water network unchanged |
| D5 | C1 never overwritten; a bound crossing without its canal is rejected explicitly |
| D6 | Determinism |
| P1 | Protected files unchanged |
| B1 | Canal edited on the map |
| B2 | Proposals in the page = Node, tied to the draft |
| B3 | Selection on the map → C2, validated by the preview |
| B4 | Apply B and C = Node, different cities |
| B5 | Keep without crossing returns exactly to A |
| B6–B7 | Stale proposals after moving K2 cannot be chosen |
| B8 | Undo / Reset |
| B9 | Performance |
| B10 | No browser errors |

## 7. Screenshots (same camera, study-area view; K1 and C1 as above)

| | |
| --- | --- |
| A · K1 applied, no additional crossing | ![A](../../assets/screenshots/procedural-mini-world/hybrid-04-a-no-crossing-after.png) |
| Proposals P1–P4 with diagnosis | ![proposals](../../assets/screenshots/procedural-mini-world/hybrid-04-proposals-debug.png) |
| P1 selected on the map (preview) | ![selected](../../assets/screenshots/procedural-mini-world/hybrid-04-selected-debug.png) |
| B · P1 applied | ![B](../../assets/screenshots/procedural-mini-world/hybrid-04-b-grid-crossing-after.png) |
| C · P2 applied | ![C](../../assets/screenshots/procedural-mini-world/hybrid-04-c-alternative-after.png) |

## 8. Files

- **New:** `experiments/hybrid-dual-mobility/codesign.js` (`landGraph`, `diagnoseCanal`, `proposeCrossings`), `scripts/verify-hybrid-04.mjs`.
- **Changed (HYBRID only):**
  - `crossingSolver.js`: optional `canalFilter`, so a crossing bound to K1 must cross K1.
  - `bridgeEdits.js`: bound crossings use that filter.
  - `editModel.js`: keeps `target: 'K1'`.
  - `hybridGenerator.js`: all designer crossing ids registered; bound crossings exempt from the canal's protection rule; explicit rejection text.
  - `hybridWorker.js`: `proposeCrossings` on the cached draft networks.
  - `hybrid.js`, `index.html`, `hybrid.css`: "Crossings over K1" section, proposals on the map, selection, keep without, stale handling.
- **Unchanged:** shared generators, `environment.js`, `hybrid-core`, Twin World, film, Firebase.

## 9. Limitations

- **Estimated metrics:** proposal metrics (components, reachable length) are measured on the draft network before the generator's final repair steps; the authoritative values come with Apply. Parcel and building impacts are known only after Apply; proposals report only the approach land taken.
- **One co-design slot:** C2. Choosing another proposal replaces the previous selection; C1 and all bridge edits are untouched.
- **Canal disconnection:** in this cell no canal disconnects the final network (the Venice quays wrap around its tip), so a crossing changes detours, blocks, parcels and buildings, not the component count. The experiment records this rather than forcing a case.
- **Search:** proposals sample one anchor every 20 m and keep at most 4 decks at least 30 m apart.
- **Not done:** no new canals, no river edits, no new City DNA. HYBRID-05 is not started.
