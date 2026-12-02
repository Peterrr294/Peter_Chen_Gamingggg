# HYBRID-05 Scenario Comparison Lab

> **Update (HYBRID-05.1, 2026-11-15):** the parcel and building differences below were mostly re-randomisation by changed block ids and run keys (89 of 104 changed parcels had no spatial cause). With the stable parcel identity, A → B / A → C / B → C change 1 / 0 / 4 parcels; the detour ratio below uses the snapped points (46.2 m) as denominator, and a door-to-door ratio (complete route ÷ 60 m) is now reported as well. The values in this report are kept as the historical HYBRID-05 baseline. See [HYBRID-05.1-STABLE-PARCEL-GENERATION.md](./HYBRID-05.1-STABLE-PARCEL-GENERATION.md).

- **Date:** 2026-11-13.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-05.mjs`: 18 of 18;
  - regressions on the final code: HYBRID-04 17/17, 03 18/18, 02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20 (HYBRID-01's first browser load timed out once while `npm run build` ran at the same time; it passed 16/16 when run alone) (saved as `evidence/hybrid-*-regression-after-05.json`; their original evidence and screenshots are kept);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-05.json`.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-05/` (source tar, tracked diff, file list, protected hashes). The 95 protected files are unchanged (P1).
- **Workflow demonstrated end to end (page, real clicks):**
  1. Apply K1, then **Save scenario**: A.
  2. Propose crossings, select P1 on the map, Apply, Save scenario: B.
  3. Select P2, Apply, Save scenario: C.
  4. **Compare**: show A / B / C with the same camera, differences against a reference, and the land route O → D.
  5. **Restore** B, Undo, **Verify** A, **Export** B, then load the file in a new page and Apply: reproduced exactly.

## 1. Scenario Snapshot Architecture

A scenario is a completed, validated applied city, never a preview. `scenario.js` (pure, shared by the page and Node) adds one block to the existing Save State object, so there is only one serialization format:

| Part | Content |
| --- | --- |
| Save State fields (unchanged format) | `worldSeed`, `cell`, `urbanSeed`, `version`, `controlPoints`, `preset`, `bridgeEdits` (C1, C2, ...), `canal`, refine and route parameters, bridge registry, network signatures and validity, generator metrics |
| `scenario` block (HYBRID-05) | `id`, `label`, selected proposal (`{ slot: 'C2', id, anchor, target, deck }` or null), `effectiveInput` (the full generator input), `generatorVersion`, `signatures`, `geometryHash` (FNV-1a over the final edges, parcels and buildings), `finalMetrics`, access locations and the route summary |

- **Save scenario** copies the applied result (it keeps the geometry in memory) and does not change the draft or the applied city. Up to 4 slots (A–D). A city already saved is recognised by its draft key.
- **Restore** makes the stored result the applied city again and restores its draft. The previous city goes to Undo. Restoring takes no regeneration.
- **Verify** asks the worker to generate the saved input again. The page compares the signatures and the geometry hash, and does not replace the applied city.
- **Export** downloads the snapshot. **Load state** reads it like any saved state. After Apply, the new city is checked against the saved signatures and geometry hash; when they match, it is kept as that scenario.

## 2. The Three Scenarios (seed 6202, cell (2, 1))

All three use the same environment, main-road control points, preset `grid`, canal K1 = mouth (2090, 1212) → (1990, 1215) → (1860, 1225), and the unrelated designer crossing C1 at (1950, 925). They differ only in the co-design slot C2:

| | A | B | C |
| --- | --- | --- | --- |
| C2 | none | P1, anchor (2060, 1213) | P2, anchor (2020, 1214) |
| C2 deck | — | (2058.7, 1205.6) – (2061.2, 1219.9) | (2002.9, 1207.6) – (2005.5, 1222.4) |
| Network signature | F3FF553F | 28B1176C | 6B58C97B |
| Geometry hash | b0fb8220 | ff900bc8 | 72b36c0e |

P1 and P2 come from the HYBRID-04 solver for this draft; they were not chosen by hand.

## 3. Final Urban Metrics (final generated city; page = Node)

**Boundaries:** *study* = 512 m research area (x 1792–2304, z 768–1280 world metres); *cell* = whole 1024 m generated cell.

| Metric | A | B | C |
| --- | --- | --- | --- |
| Water area, study (planning grid, canal included) | 37,104 m² | 37,104 m² | 37,104 m² |
| Land-road length, study / cell | 4,904 / 11,141 m | 4,913 / 11,150 m | 4,912 / 11,150 m |
| Land-road components, cell (RoadGraph) | 2 | 2 | 2 |
| Bridges, cell / study | 9 / 5 | 10 / 6 | 10 / 6 |
| Blocks, cell | 52 | 53 | 53 |
| Parcels, study / cell | 441 / 1,406 | 443 / 1,407 | 441 / 1,408 |
| Buildings, study / cell | 402 / 1,219 | 404 / 1,220 | 403 / 1,214 |
| Route O → D on the network | 398.7 m | 126.4 m | 124.4 m |
| Road / water conflicts, cell (authoritative field, 1 m samples; plus roads crossing canals) | 0 | 0 | 0 |
| Building / water conflicts, cell (authoritative field) | 0 | 0 | 0 |

- **Definitions:** land-road length is clipped to the boundary in 2 m pieces. Conflicts use `phi_total`, the same field as the water. The generator's own 4 m raster checks are kept in the snapshot.
- **Not a ranking:** a shorter route or more buildings is not better by itself; the table only states what each choice produces.

## 4. Actual Network Accessibility

- **Access places:** two fixed world locations, the same for every scenario. O = (2030, 1184), north of K1, Manhattan side; D = (2030, 1244), south of K1, Venice quays. They were set from the canal geometry before any result: 30 m either side of the K1 centreline, between the mouth and K1. Straight line: 60 m.
- **RoadGraph:** land edges (roads and bridge decks) of the final city, connected by the generator's own node IDs. HYBRID-05 adds `from` / `to` to the render edges; signatures are unchanged.
- **Reliability check before routing:**
  - every land edge carries node IDs;
  - edge ends that share a node coincide (maximum spread 0 m);
  - 150 edges and 130 nodes in A.

  If either check failed, the route would be reported as unavailable instead of being approximated.
- **Snapping:** each place snaps to the nearest point on a land road, not on a bridge deck:
  - O snaps to (2030, 1180), offset 4 m, Manhattan primary;
  - D snaps to (2029, 1226.2), offset 17.9 m, Venice lane.

  The snapped points are identical in A, B and C, so the same physical places are compared. A place farther than 40 m from every road, or on another land component, is reported as unreachable with its reason (tested).
- **Route:** Dijkstra on the RoadGraph, starting and ending part-way along the snapped edges. Bridges and approach roads are ordinary edges of the graph.

| | A | B | C |
| --- | --- | --- | --- |
| Network distance (snap → snap) | **398.7 m** | **126.4 m** | **124.4 m** |
| Access offsets O / D | 4 / 17.9 m | 4 / 17.9 m | 4 / 17.9 m |
| Complete route incl. offsets | 420.6 m | 148.3 m | 146.3 m |
| Detour ratio (network ÷ straight line between the snapped points, 46.2 m) | 8.63 | 2.74 | 2.69 |
| Edges used / bridge deck on the route | 5 / 0 m | 7 / 14.5 m | 7 / 15 m |
| By road class (grid / Venice / new crossing) | 64.5 / 334.2 / 0 m | 50.7 / 51.7 / 24 m | 64.5 / 36 / 23.9 m |
| Bridges used | none (around the canal tip) | C2 | C2 |

- **Cross-check:** every distance equals an independent Dijkstra on a coordinate-keyed graph (the HYBRID-04 `landGraph`) within 0.1 m. The drawn polyline has the same length and lies on generated land edges.
- **Comparison with HYBRID-04:** the proposal panel's "detour 445 m → 14.5 m" was a deck-to-deck estimate before the final repair steps. This measure is the complete land route of the final city between two fixed places: B shortens O → D by 272.3 m, C by 274.3 m. Route computation takes about 1 ms per city and runs only when a scenario is saved.

## 5. Geometry Comparison Method

`geometryDiff(ref, cur)` never uses array indices:

- **Bridges:** by stable registry ID (`V<x>_<z>`, `M1`, `C1`, `C2`). Added, removed, or moved (deck ends more than 0.5 m apart).
- **Roads, bridge decks and canals:** by coverage. Each edge is sampled every 2 m; a piece is unchanged when an edge of the same class in the other city passes within 0.75 m. This is robust to an edge being split by a new junction. Lengths are reported per boundary (study / cell).
- **Blocks:** by the block generator's stable ID, an exact-geometry identity. A removed and an added block of nearly the same area (1 %) and centre (2 m) are paired and their outline shift is measured. Each changed block is classed as "new or split outline", "reshaped", or "re-identified" (outline moved by 0.1 m or less).
- **Parcels and buildings:** by polygon geometry (vertices to 0.1 m, rotation-invariant key), then attributed to changed blocks.

| Compared | Bridges (ID) | Road added / removed (cell) | Deck added / removed | Blocks changed (cell) | Parcels changed, study / cell | Buildings changed, study / cell |
| --- | --- | --- | --- | --- | --- | --- |
| A → B | +C2 | 8 / 0 m | 15 / 0 m | +4 / −3 (1 re-identified) | +32 −30 / +105 −104 | +29 −27 / +92 −91 |
| A → C | +C2 | 9 / 0 m | 15 / 0 m | +4 / −3 (1 reshaped by 1.0 m) | +30 −30 / +106 −104 | +28 −27 / +86 −91 |
| B → C | C2 moved 55.9 m | 9 / 8 m | 15 / 15 m | +4 / −4 | +30 −32 / +105 −104 | +28 −29 / +85 −91 |
| A → A | none | 0 / 0 m | 0 / 0 m | 0 | 0 | 0 |

**What the comparison reveals:** the added network is small and local: one 15 m deck and 8–9 m of approach road next to it. The lot changes are large and come from one block:

- 102 of the 104 changed parcels (and 90 of the 91 buildings) lie in the large Venice block south of K1 (78,063 m², centre (1959, 1408)), whose corner touches the new landing.
- In B, its outline moved by only 0.01 m. That still changes its exact-geometry ID, and the parcel generator keys each frontage run's jitter to the block ID, so the whole block is re-laid out to about 200 m from the bridge.
- In C, the same block is reshaped by 1.0 m at one corner.
- The small blocks split by the crossing hold no parcels.

The page shows this attribution and labels such blocks "re-identified". It is a property of the shared parcel generator, recorded here and not changed.

## 6. Visual Comparison

- **Compare mode** (fifth mode button, or Compare in the Scenarios panel) draws the shown scenario's own city and water.
- **Same camera:** the camera does not change between scenarios. The 512 m study frame (560 m view) and the 1024 m cell frame (1048 m view) are separate toggles, and the metric table labels each row's boundary.
- **Overlays against a chosen reference:**
  - green: geometry only in the shown city;
  - red, dashed: geometry only in the reference;
  - `+C2` / `C2 moved` labels by stable ID;
  - changed blocks (dashed outlines) and buildings (green fill: new; red outline: gone).
- **Routes:** the shown route in teal, the reference route in grey dashes, O / D markers with their snap lines. A caption states the scenario, the route length and the legend.
- **Switching** uses the stored results and a per-pair difference cache. Nothing is regenerated.

## 7. Performance (same machine, warm dev server)

| Measure | Value |
| --- | --- |
| Save scenario (route + metrics + snapshot + hash) | 5–6 ms (page click to list: 22–24 ms) |
| Scenario switch | 1.8–2.8 ms; the first view of a new pair includes the difference, 11 ms |
| Geometry difference (Node) | 8–13 ms per pair |
| Shortest route | 0.7–1.4 ms per city |
| Verify (worker regeneration) | 1.9 s; the applied city is not replaced |
| Load scenario file + Apply | 2.2 s |
| Apply (edits after comparing) | 1.8–2.1 s |
| Max drag frame | 2.3 ms (no route or difference work while dragging) |

## 8. Tests (`scripts/verify-hybrid-05.mjs`, 18 of 18)

| # | Check |
| --- | --- |
| N1 | A, B, C complete and valid from the same environment; only C2 differs; no water conflict |
| N2 | RoadGraph reliable; same access places (identical snapped points) |
| N3 | Shortest route on the actual RoadGraph = independent Dijkstra; polyline on generated edges; B and C use C2 |
| N4 | Unreachable places reported explicitly (too far; other component) |
| N5 | Difference highlights are real: A → A empty; +C2 and approach roads only next to the deck; B → C C2 moved |
| N6 | Changed lots attributed to changed blocks (re-identified / reshaped) |
| N7 | Snapshot = Save State + scenario block; regeneration gives the same signatures and geometry hash |
| P1 | Protected files unchanged |
| B1 | A, B, C captured with the real UI = Node; capture changes neither the applied city nor the draft |
| B2 | Final metrics in the page = Node |
| B3 | Identical camera for every scenario; switching shows the requested one |
| B4 | Page difference = Node |
| B5 | Study and cell frames distinct |
| B6 | Restore reproduces B; Undo; Verify regenerates A identically |
| B7 | Exported file loads in a new page; Apply reproduces it exactly |
| B8 | Edit Roads, Edit Bridges and Edit Canal still work; Apply / Undo / Reset valid |
| B9 | Performance (switch ≤ 50 ms, capture ≤ 200 ms, Apply ≤ 4 s, drag frames ≤ 50 ms) |
| B10 | No browser errors |

## 9. Screenshots (seed 6202, cell (2, 1), K1 and C1 as above, O (2030, 1184) / D (2030, 1244), same camera)

| | |
| --- | --- |
| A, with its route O → D (398.7 m) | ![A](../../assets/screenshots/procedural-mini-world/hybrid-05-a-compare.png) |
| B against A: added C2 and approach roads, re-laid block, routes 126.4 vs 398.7 m | ![B vs A](../../assets/screenshots/procedural-mini-world/hybrid-05-b-vs-a-compare.png) |
| C against A | ![C vs A](../../assets/screenshots/procedural-mini-world/hybrid-05-c-vs-a-compare.png) |
| C against B: same O / D, routes 124.4 vs 126.4 m, C2 moved 55.9 m | ![routes](../../assets/screenshots/procedural-mini-world/hybrid-05-routes-c-vs-b-compare.png) |
| Final metrics table | ![metrics](../../assets/screenshots/procedural-mini-world/hybrid-05-metrics-debug.png) |
| B restored as the applied city | ![restore](../../assets/screenshots/procedural-mini-world/hybrid-05-restore-after.png) |

## 10. Files

- **New:**
  - `experiments/hybrid-dual-mobility/scenario.js`: `SCENARIO_RULES`, `roadGraph`, `snapAccess`, `landRoute`, `sameAccess`, `exactConflicts`, `finalMetrics`, `geometryDiff`, `diffSummary`, `geometryHash`, `scenarioSnapshot`;
  - `scripts/verify-hybrid-05.mjs`.
- **Changed (HYBRID only):**
  - `hybridGenerator.js`: render edges carry `from` / `to`; render includes block polygons and IDs. Additive; signatures unchanged.
  - `hybridWorker.js`:
    - `exactConflicts` attached to each generated city;
    - `regenerate` message;
    - **fix:** the canal preview no longer protects crossings bound to K1, matching Apply. Before, loading a saved scenario with K1 + C2 into a fresh page left Apply disabled.
  - `hybrid.js`, `index.html`, `hybrid.css`:
    - Scenarios panel, Compare mode, Save State shared via `savedStateOf`;
    - Load State verifies scenario files;
    - Undo now also restores the applied water layer.
- **Unchanged:** shared generators, `environment.js`, `hybrid-core`, Twin World, film, Firebase.

## 11. Limitations

- **Lot changes are generator-driven:** a crossing re-lays a whole large block when its exact-geometry block ID changes, even by 0.01 m. The comparison reports and attributes this; making parcel identity tolerant is a change to the shared parcel generator and is not part of this task.
- **One access pair:** O / D are fixed in `SCENARIO_RULES`; they cannot be edited in the page. The route is a land route by distance only (no slope, width or mode weights).
- **Scenarios are kept in page memory:** at most 4 at a time. Export / Load State keeps them across sessions (one file per scenario).
- **Water area metric:** water area uses the 4 m planning grid (as in HYBRID-03); conflicts use the authoritative field.
- **Not done:** no density, land use or new canal editing; no new City DNA. Nothing beyond HYBRID-05 is started.
