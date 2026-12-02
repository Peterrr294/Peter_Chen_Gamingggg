# HYBRID-10 Desktop Spatial Visualization

- **Date:** 2026-11-15.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-10.mjs`: 10 of 10 (1 Node, 1 protected-file, 8 browser checks in software WebGL);
  - regressions on the final code: HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14 (evidence `hybrid-<task>-regression-after-10.json`);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-10.json`.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-10/`. The 95 protected files are unchanged, including the shared generators, Twin World and Procedural Film.
- **Preflight:** HYBRID-09 was confirmed complete before this task started (14/14; 13 regressions; build).
- **Principle:** one procedural city, two representations. The 2D Plan stays the only editor. 3D Massing is a read-only view of the same generated city; it never generates, cuts or edits anything.

## 1. Available 3D Data (step 02)

| Data | In the model? | Used as |
| --- | --- | --- |
| Building footprints | yes (`render.buildings[].polygon`) | extruded as they are |
| Building heights | yes: floors × the (DNA / density) rule's floor height | extrusion height |
| Building ground level | yes in the generator (`baseElevation` = highest ground under the footprint); **added to the render data** as `base` (not part of any signature or the scenario geometry hash; N1) | bottom of the volume, with a plinth down to the lowest ground under the footprint |
| Terrain elevations | yes (cell height field, 4 m grid) | terrain mesh |
| Water outline | yes: the same filled polygons the 2D map draws (`phi_total` contours, canal included) | water surfaces |
| Water surface elevation | river: yes (`waterSurface`, only on wet cells, 1 m above the bed) · designer canal K1: **no** (the authoritative terrain is not excavated) | river at its surface level; K1 water **at ground level** (+0.05 m), counted and labelled |
| Road centrelines and widths | yes | ribbons |
| Road elevations | **no** (no road profile in the model) | **inferred:** draped on the terrain (+0.25 m) |
| Bridge decks | position yes; deck height **no** | **inferred:** a straight deck from 1.5 m above one landing to 1.5 m above the other, labelled |
| Open space | yes (HYBRID-08 Waterfront Commons polygons) | flat green plates (+0.3 m) |

**No random or invented heights are used.**

## 2. Rendering Architecture

- **New `massing3d.js`:** a geometry adapter plus the view. Generation code is untouched.
  - **`buildCityMeshes(result, terrain, regions)`:** builds one city as a few merged buffers:
    - buildings (triangulated roofs, walls with simple directional shading, roof outlines);
    - roads and bridge decks;
    - water (outer rings with their holes, `ShapeUtils.triangulateShape`);
    - open space.

    It also returns **records** of what was drawn (per building: parcel id, base, top, vertex count; bridge deck end points; water area and triangulated area; open spaces). The tests compare those records with the real geometry.
  - **`createMassingView`:** Three.js renderer; an orthographic axonometric camera (OrbitControls: orbit, zoom, pan, polar angle limited); the terrain mesh of the whole cell; study frame (dark) and cell frame (grey) draped on the terrain.
  - **Mesh cache:** keyed by the city's signatures, canal, open spaces, colour mode and comparison reference. It holds at most 6 cities; evicted geometries and materials are disposed.
- **Colour modes:** Manhattan / Venice zone (default), height, DNA weight (the HYBRID-07 building weight of each building's lot), land use.
- **Compare (step 07):** the shown scenario is coloured against the reference:
  - green = only in the shown scenario;
  - amber = same footprint, new height;
  - grey = unchanged;
  - translucent red ghosts = buildings only in the reference.
- **Page (`hybrid.js`, `index.html`, `hybrid.css`):**
  - a **View: 2D Plan | 3D Massing** switch in the workspace panel (outside the map, so it never covers a map point);
  - the 3D box sits exactly over the map, with Reset view, Fit study area, Fit full cell and the colour mode;
  - a note states the limitations;
  - 3D shows what 2D shows: the applied city, or in Compare the shown scenario against its reference.
  - While 3D is shown, the hidden 2D map is not redrawn; switching never regenerates anything.

## 3. Verification (`scripts/verify-hybrid-10.mjs`, 10 of 10)

| Check | Result |
| --- | --- |
| N1 · real ground level added without changing signatures or the geometry hash | 1,213 buildings; base 19.66–59.46 m; signatures = HYBRID-05.1 A |
| B1 · 3D = the same committed city | 1,197 / 1,197 buildings, each with its real base and height (top − base = height); 130 / 130 roads; 8 / 8 bridge decks at the real end points; water triangulated 74,002 m² = 2D water polygons 74,002 m²; signatures and draft unchanged |
| B2 · drafts survive 2D → 3D → 2D | DNA draft kept, still a draft, mode unchanged, nothing applied |
| B3 · after an Apply in 2D, 3D follows | K1 + C1 + C2 city = Node; 1,213 buildings, 145 roads, 10 decks; K1 water drawn at ground level (474 vertices, 0 in the original city) |
| B4 · Manhattan- vs Venice-dominant DNA, same camera | camera restored exactly; mean building height 37.0 → 34.8 m |
| B5 · Waterfront Commons vs developed waterfront | 16 open-space plates; 28 red ghosts (buildings only in the developed scenario) |
| B6 · same-camera scenario comparison | identical camera position, orientation, zoom and coordinates; returning to a compared pair uses cached meshes (no rebuild); no regeneration |
| B7 · performance | see section 4 |
| B8 · HYBRID-09 consequence stall | measured (section 4) |
| P1 · protected files | 95 / 95 unchanged |

Regressions: all pass (status line at the top).

## 4. Performance (headless Chrome, **software WebGL**, 1500 × 960)

| Measure | Value |
| --- | --- |
| 3D view creation (renderer, terrain mesh, frames) | 37 ms (once) |
| Mesh preparation per city | 17–51 ms (then cached) |
| 2D → 3D switch | first 151 ms, later 2–50 ms |
| Orbit frame rate | 12.9 fps in software rendering (a GPU is expected to be much faster; not measured here) |
| 3D scenario switch | 4.8–5 ms when cached; 334 ms the first time a new pair is compared (mesh build + the HYBRID-05 difference of the pair for the Compare panel) |
| GPU memory | 34 geometries, 0 textures, cache 6 cities (bounded) |
| 2D editing-mode switch after using 3D | 13–32 ms (unchanged) |

**HYBRID-09 consequence analysis:**
- **Measured:**
  - it runs as one main-thread task: 473 ms after the large K1 + crossings Apply, 54–141 ms after DNA, density or land-use edits;
  - long tasks recorded: 472, 346 (that run's last Apply) and below 200 ms.
- **Finding:** there is a real **stall of up to about 0.5 s right after a large infrastructure Apply**, visible as a brief freeze after the 2–4 s generation. It is dominated by the reused HYBRID-05 geometry diff.
- **Not optimized in this phase:** the fix belongs to the analysis, not to visualization. **Recommended:** move `consequences()` into the worker (it already holds both cities).

## 5. Screenshots (actual application)

All: seed 6202, cell (2, 1).

- **A, original city, 2D Plan:** ![A](../../assets/screenshots/procedural-mini-world/hybrid-10-a-original-2d-plan-after.png)
- **B, the same city, 3D Massing, whole cell:** ![B](../../assets/screenshots/procedural-mini-world/hybrid-10-b-original-3d-massing-after.png)
- **C, Manhattan-dominant DNA area (3 × 3 strokes around (1925, 960)), colour = DNA weight:** ![C](../../assets/screenshots/procedural-mini-world/hybrid-10-c-manhattan-dominant-after.png)
- **D, Venice-dominant DNA, same area and camera:** ![D](../../assets/screenshots/procedural-mini-world/hybrid-10-d-venice-dominant-after.png)
- **E, K1 waterfront with crossings C1 / C2 (decks inferred, K1 at ground level):** ![E](../../assets/screenshots/procedural-mini-world/hybrid-10-e-k1-waterfront-bridges-after.png)
- **F, Compare in 3D: Waterfront Commons (D) against the developed waterfront (B):** ![F](../../assets/screenshots/procedural-mini-world/hybrid-10-f-commons-vs-developed-after.png)
- **G, same-camera 3D comparison, B against A:** ![G](../../assets/screenshots/procedural-mini-world/hybrid-10-g-scenario-compare-after.png)

## 6. Files

- **New:**
  - `experiments/hybrid-dual-mobility/massing3d.js`;
  - `scripts/verify-hybrid-10.mjs`.
- **Changed:**
  - `hybridGenerator.js`: one render field per building (`base`), nothing else;
  - `hybrid.js`: view switch, 3D refresh, lab hooks, no hidden 2D redraw in 3D;
  - `index.html`, `hybrid.css`.
- **Unchanged:** all generators and rule files, the worker protocol, the scenario format, Twin World and Procedural Film.

## 7. Limitations

- **K1 canal bed:** the authoritative terrain is not excavated for the designer canal, so its water is drawn at ground level and labelled. A real cut would need a terrain change, which is not in scope.
- **Bridge decks and roads:** deck heights and road profiles are not modelled. Decks are a straight line 1.5 m above their landings; roads are draped on the terrain. Both are labelled as inferred.
- **No interiors, materials, trees or furniture.** The view shows massing only.
- **Software WebGL only in the tests:** frame rates on a real GPU were not measured.
- **Tall Manhattan massing hides low streets at shallow angles:** use the camera presets (steeper axonometric) or orbit.
- **Consequence analysis stall:** up to about 0.5 s after large infrastructure edits (section 4); the recommended next step is a worker.
