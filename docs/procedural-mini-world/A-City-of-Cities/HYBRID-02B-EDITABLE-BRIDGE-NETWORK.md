# HYBRID-02B Editable Bridge & Road Network

- **Date:** 2026-11-13.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-02b.mjs`: 23 of 23;
  - regressions on the final code: HYBRID-01 16/16, HYBRID-CORE-01 20/20, HYBRID-02 22/22 (saved as `evidence/hybrid-*-regression-after-02b.json`; their original evidence and screenshots are kept);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-02b.json`.
- **Stop condition met:** all eight original bridges of seed 6202 (7 Venice and the main-road bridge) can be selected on the map and moved through valid procedural regeneration. Venice and designer bridges can also be turned, disabled and restored, and their approach routes steered. The main-road bridge's approaches are the main road itself, edited with its control points (section 7).

## 1. Source Protection

- **Snapshot:** a new local snapshot before any change, `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-02B/`:
  - all modified or untracked source files (screenshots are in the 2026-11-12 snapshot);
  - the diff of tracked files;
  - `protected-hashes.txt` (95 files: city-of-cities, procedural-film, seed-terrain, growing-world, p00b-road-front, hybrid-core).
- **Untracked folder:** `experiments/p00b-road-front/` is still untracked, not ignored.
- **Verified unchanged:** all 95 protected files have equal sha256 after the task (check P1). Twin World, Procedural Film and Firebase are untouched.

## 2. Bridge Ownership (diagnosis)

| Owner | Where it is made | Approach roads | Before this task |
| --- | --- | --- | --- |
| Venice (7) | Shared `canalStreet` strategy: every 260 m along a canal, perpendicular, both shores within 70 m; source `'perpendicular to canal'` | The two shore cells become forced road nodes, joined to the quays by `secondary` cell paths | Not editable |
| Main road (1) | HYBRID route planner from the four control points | The main road itself | Indirectly editable through control points |
| Designer crossing (C1) | HYBRID-02 crossing anchor | Two solver connectors | Editable |

- **No stable identity:** none of the three sources had one. `NetworkGraph.finalize` keeps only `source` as a free property, and edge ids are array indices, so they change whenever the network changes.
- **Topology:** bridges are `bridgeCandidate` edges of the land network. They never share a node with a canal, and the composer refuses any junction on a deck.

## 3. Bridge Model and Stable IDs (`bridgeEdits.js`, `editModel.js`)

### Stable IDs

| ID | Rule | Why it is stable |
| --- | --- | --- |
| `V<x>_<z>` | Rounded midpoint of the DEFAULT Venice deck | The Venice base network does not depend on any edit |
| `M<k>` | k-th bridge along the main route | Fixed by route order |
| `C1` | The designer crossing | Single instance |

- **How identity survives:** it is carried in `source` as tags — `#B=<id>` on a deck and `#A=<id>` on its own approach edges. Splits copy the tag, so identity survives finalize, Apply, Undo, Reset and regeneration without depending on array order.

### Instance fields

`bridges` in every result holds, per bridge:

- id, owner (`venice` / `main` / `crossing`), enabled;
- default deck, current deck, centre, alignment, span;
- the two landing graph nodes with their degrees;
- approach edges and length;
- the override, and validation (valid plus reasons).

### Edits

- **Shape:** `bridgeEdits[id]` is `{ disabled }` or `{ anchor?, angleDeg?, vias? }`, plus `leg` for M1.
- **Normalisation:** integer metres and degrees, at most two approach waypoints, sorted ids. The same edit history therefore always gives the same input, regardless of key order or sub-metre drag noise (R7).

## 4. Edit Lifecycle (the same for every bridge)

1. **Identify:** the instance is found by its tag.
2. **Remove:** the old deck is removed, together with its OWN approach chain (tagged edges reachable from its landings). No duplicate is left behind, and other roads are untouched.
3. **Re-solve:** the shared solver (`crossingSolver.js`) runs against the current draft network. It searches decks near the anchor (± 10° when an alignment is requested); landings must be ≥ 1 m from the true water; the hard rules are checked (span — Venice 70 m, crossing and main 80 m — slope, grade ≤ 6 %, canal crossing, no road or bridge conflict, ≥ 30 m from other decks). It then plans approaches to real road nodes, through the designer waypoints if given.
4. **Insert:** the target roads are split into real junctions, and the deck and approaches are inserted through the composer's crossing rules, tagged with the same id.
5. **Rebuild:** the existing pipeline rebuilds blocks, parcels and buildings, with the HYBRID exclusions and the continuous-geometry contract.
6. **Commit atomically:** if any edited bridge fails, the whole Apply is rejected with reasons and the previous city is kept.

- **Disable:** steps 1–2 only. The bridge stays absent on every regeneration until Restore Default removes the edit.
- **Approach-only edits:** step 2 for the waypoint's side only, then a new approach from the same landing through the waypoint to the road nearest it. The deck is unchanged.
- **Edit order:** fixed — main-road constraint with the route, then Venice ids sorted, then C1.

## 5. Preview = Apply (the HYBRID-02 limitation is fixed)

- **One draft:** a single draft holds the control points, preset and all bridge edits.
- **Worker draft network:** the worker keeps the network of a draft's road state (control points, preset, M1 constraint) just before bridge edits. It is built once per road state (about 0.8 s) and cached for the last 4 road states.
- **Preview path:** every bridge preview applies all of the draft's edits to a copy of that network, with the same functions Apply uses. Verified equal to Apply for a combined draft of 4 edited bridges (R8), and for the page (B3–B5, B8).
- **Stale replies:** each reply carries the draft key it was computed for. The page drops replies that do not match the current draft and asks again. Previews are not sent while a road point is still being dragged; one is sent at drag end.
- **Apply gate:** Apply is enabled only when the route preview and the bridge preview of the current draft are both valid. The worker validates the whole draft again on Apply, and a failure keeps the previous city.

## 6. User Controls (main map first)

- **Modes:**
  - **Edit Roads:** control points and the C1 anchor.
  - **Edit Bridges:** the map shows the whole 1,024 m cell, so all 8 bridges, 4 of them outside the 512 m study area, are on the map. The study area is outlined and still the metric area; the generation area is unchanged.
  - **View.**
- **Selecting a bridge** (click a deck):
  - teal highlight of the deck and its approach roads, with its id label;
  - inspector with id, owner, state, span and alignment, landing node degrees, approach roads and the owner's rules.
- **Selected-bridge tools:**
  - **Move:** drag the centre handle.
  - **Align:** drag the teal dot.
  - **Steer approaches:** drag the two purple squares, one waypoint per side.
  - **Disable / Enable** and **Restore default** buttons.
  - Apply, Undo, Reset, Save State and Load State.
- **Preserved:** route preferences and layer toggles are unchanged.

## 7. Main-Road Bridge (adapter and precedence)

- **Rule:** the four control points own the main road. A move or alignment edit of M1 becomes an explicit crossing constraint for the leg it belongs to. That leg is planned to the constrained deck's landing, over the deck, and on from the other landing (`forcedMainRoute`).
- **Interplay:** control-point edits then re-plan around the constraint. Verified: moving point 3 keeps the main road on the constrained deck, still with exactly one main bridge (R10). If no legal route reaches a legal deck, the request is rejected, so two planners never write the same bridge.
- **Adapter limits:** M1 cannot be disabled (the main road needs its crossing), and its approach routes are the main road, edited through control points. The inspector says so.

## 8. Tested Cases (`scripts/verify-hybrid-02b.mjs`, 23 of 23)

### Every original bridge moved (Node, one edit each; all valid)

| Bridge | Owner | In study area | Moved | New span | Notes |
| --- | --- | --- | --- | --- | --- |
| M1 | main | yes | 25.3 m | 71 m | constraint on leg 2 |
| V1606_682 | venice | no | 25.4 m | 22.5 m | |
| V1624_962 | venice | no | 42.4 m | 50.5 m | |
| V1750_566 | venice | no | 24.7 m | 16.5 m | |
| V1848_924 | venice | yes | 26.2 m | 42.5 m | |
| V2070_950 | venice | yes | 19.4 m | 53.5 m | |
| V2114_1148 | venice | yes | 25.3 m | 65.5 m | |
| V2144_1380 | venice | no | 20.4 m | 60 m | |

All eight moves meet every validity rule:

- the old deck is gone and there are still 8 bridges;
- landings join the road graph;
- the water network is unchanged, with 0 shared nodes;
- all decks are over water and land on dry ground;
- 0 roads inside buildings, 0 roads or buildings in the true water;
- 0 invalid parcels, 0 refused crossings;
- the main road stays connected.

### Other Node checks

| # | Check | Result |
| --- | --- | --- |
| R1 | Registry and stable ids | 8 ids, the same on regeneration; Venice ids also the same after a main-road edit |
| R4 | Alignment | V1848_924 asked for 60° (default 79°) → legal deck at 60° |
| R5 | Approach route | V2114_1148 through waypoint (2170, 1185): approach 8 → 52 m, 5 edges, joins real junctions, deck unchanged; parcels 442 → 439, buildings 390 → 386 |
| R6 | Disable / Restore | V2070_950 and its approach absent, stays absent on regeneration; no edit reproduces the original city exactly; land components 2 → 2 |
| R7 | Combined history | Move V1848_924, approach V2114_1148, disable V2070_950, move M1, crossing C1: valid, no duplicates, deterministic, independent of key order and sub-metre noise |
| R8 | Preview = Apply | Equal decks and approaches for all 4 edited bridges of that draft |
| R9 | Rejections | Bridge onto land ("no canal water within 48 m"); approach waypoint in the river ("approach through the waypoint is not legal"); main bridge away from water. Nothing generated. |
| R10 | Main-road precedence | See section 7 |
| P1 | Protected files | 95 / 95 unchanged |

### Browser (real clicks and drags)

| # | Check | Result |
| --- | --- | --- |
| B1 | Opens with the original city | Equal to Node |
| B2 | All 8 bridges selectable on the map | Selection handler at most 6 ms |
| B3 | V1848_924 drag | Live valid preview for the current draft |
| B4 | Apply the move | Old deck gone; new deck = preview; city = Node; 8 bridges |
| B5 | Approach waypoint of V2114_1148 | Preview valid; Apply = Node |
| B6 | Alignment handle on V2070_950 | Asked 100° (default 135°) → preview deck 100° |
| B7 | Disable, Apply, Restore Default | 7 bridges after disable; procedural bridge back exactly after restore |
| B8 | M1 through the same UI | Constrained main-route preview; Apply = Node; one main bridge |
| B9 | Illegal move | Reason shown; Apply disabled; previous city kept |
| B10 | Undo, redo, Reset, Save + Load + Apply | All exact |
| B11 | Performance | See section 10 |
| B12 | Browser errors | 0 |

## 9. Generated Geometry Differences (examples, seed 6202, Grid-Oriented)

| Edit | Bridges | Land components | Parcels | Buildings |
| --- | --- | --- | --- | --- |
| None (original) | 8 | 2 | 442 | 390 |
| Move V1848_924 → (1873, 919) | 8 | 2 | 437 | 389 |
| Approach waypoint V2114_1148 | 8 | 2 | 439 | 386 |
| Disable V2070_950 | 7 | 2 | 442 | 390 |
| Move M1 → (2140, 1077) | 8 | 2 | 453 | 397 |

## 10. Performance (same machine, warm dev server)

| Measure | Value |
| --- | --- |
| Bridge selection (click to selected) | ≤ 10 ms (handler ≤ 6 ms) |
| Bridge drag preview round trip | Median 23 ms, max 39 ms |
| First bridge preview of a new road state (draft network build) | 0.80 s, once per road state |
| Main-bridge route preview round trip | ≤ 18 ms (the canal set for the adapter is prepared once, idle, after the first city) |
| Max drag frame | 5.6 ms |
| Apply: move / approach / disable / restore / main / load | 2.87 / 2.69 / 2.69 / 2.74 / 2.76 / 2.75 s (HYBRID-02: about 3.0 s) |
| First city | 2.67 s |

## 11. Screenshots (Edit Bridges view of the whole cell unless noted; seed 6202, cell (2, 1))

| | |
| --- | --- |
| A · initial 8-bridge city with stable ids | ![A](../../assets/screenshots/procedural-mini-world/hybrid-02b-a-initial-before.png) |
| B · Venice bridge V1848_924 selected | ![B](../../assets/screenshots/procedural-mini-world/hybrid-02b-b-select-debug.png) |
| C · dragging it (live preview) | ![C](../../assets/screenshots/procedural-mini-world/hybrid-02b-c-drag-debug.png) |
| D · moved bridge committed | ![D](../../assets/screenshots/procedural-mini-world/hybrid-02b-d-moved-after.png) |
| E · approach route of V2114_1148 steered through a waypoint | ![E](../../assets/screenshots/procedural-mini-world/hybrid-02b-e-approach-debug.png) |
| F · main-road bridge M1 moved (constrained main route) | ![F](../../assets/screenshots/procedural-mini-world/hybrid-02b-f-main-bridge-debug.png) |
| G · V2070_950 disabled and applied (restored afterwards, B7) | ![G](../../assets/screenshots/procedural-mini-world/hybrid-02b-g-disabled-after.png) |
| H · final city, connectivity debug (study-area view, buildings hidden) | ![H](../../assets/screenshots/procedural-mini-world/hybrid-02b-h-final-debug.png) |

## 12. Files

- **New:**
  - `experiments/hybrid-dual-mobility/bridgeEdits.js` (registry, tags, edit lifecycle, main-road adapter);
  - `experiments/hybrid-dual-mobility/editModel.js` (normalised draft, keys, rule texts);
  - `scripts/verify-hybrid-02b.mjs`.
- **Changed (HYBRID only):**
  - `crossingSolver.js`: one solver for all owners, with alignment, waypoints, per-owner rules, and separate deck and approach steps.
  - `hybridGenerator.js`: `bridgeEdits` input, registration, tagged main bridges, `stage: 'pre'`, bridge registry, atomic rejection.
  - `hybridWorker.js`: draft-network cache, `previewDraft`, `previewMain`.
  - `hybrid.js`, `index.html`, `hybrid.css`: modes, whole-cell bridge view, selection, handles, inspector, Load State.
  - `scripts/verify-hybrid-02.mjs`: measures Apply from the moment it is enabled, and reports draft-network builds separately.
- **Unchanged:** shared Manhattan and Venice generators, `environment.js`, `hybrid-core`, Twin World, film, Firebase.

## 13. Limitations

- **Deck shape:** decks are straight. Alignment is limited to ± 10° around the request, and the deck width is fixed per owner.
- **Main-road bridge:** cannot be disabled, and its approaches are edited only through the control points (adapter, section 7).
- **Approach editing:** one waypoint per side. The approach then joins the road nearest the waypoint.
- **Draft-network build:** a new road state costs one draft-network build (about 0.8 s) before bridge previews for it appear. Apply waits for that validation.
- **Canals:** a disabled or moved bridge can change land connectivity; that is reported, not prevented. Canals themselves are not editable (out of scope).
- **Bridge view:** Edit Bridges shows the whole cell at about 1.3 px/m, coarser than the study view. Handles are snapped to whole metres.
- **Not done:** no canal editing and no new City DNA. HYBRID-03 is not started.
