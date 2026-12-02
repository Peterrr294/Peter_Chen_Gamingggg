# CITY-02F — Camera Modes (World, City, Explore)

Pending human review. Not committed, pushed, merged or deployed.

Related: [direct placement](./CITY-02F-DIRECT-PLACEMENT.md) · [interaction verification](./CITY-02F-INTERACTION-VERIFICATION.md).

## Renderer audit (before implementation)

| Question | Finding |
| --- | --- |
| Does the CITY-02E page render 3D? | No. World View is Canvas 2D (PLAY-01E renderer); its "3D extrusion" stage is a flat drawing. |
| Is a genuine 3D path available? | Yes. Three.js 0.180 is installed, and `seed-terrain/BuildingView.js` extrudes the authoritative building records (footprint, holes, bottom elevation, roof) into one merged mesh per chunk, with a progressive reveal. |
| Is the authoritative 3D data reachable? | Yes, in the world worker: per committed chunk the terrain grid (257 x 257 at 4 m with water surface), the road network with true elevations, and the committed buildings (`renderOf`, including growth overrides). |
| Cost | Extruding one full Manhattan chunk (1,721 buildings, 226k vertices): 55 ms in Node, 98 ms in the browser including terrain and roads. |

**Conclusion:** City and Explore View are implemented as a real Three.js layer drawing the committed geometry. No flat map is tilted. No architectural change to the world or the generators was needed; the only addition is a read-only export in the worker.

## Data path

1. `FoundingWorld.city3d(chunkIds)` (worker) exports per chunk:
   - the terrain grid downsampled to 129 x 129 (8 m) with the water surface;
   - the road centrelines with elevations, widths and classes (canals and tunnels excluded);
   - every committed building (footprint, holes, base and bottom elevation, height).
2. The arrays are transferred, not copied. The export checks the state hash before and after, and is deterministic: two exports and an export of a replayed world give identical chunk keys.
3. `view3d.js` builds per chunk one terrain mesh, one water mesh, one road mesh and one `BuildingView` mesh. There is never one mesh per building: 4 geometries per chunk.
4. **Bounded loading:** at most the committed chunks within 2 chunks of the focus (at most 25); the focus chunk and its neighbours are built before the switch, the rest one per frame (14 ms budget). Chunks outside the window are disposed.

Some Venice quay and lane edges carry no width. The export then uses a per-class display width (primary 8 m, secondary 6 m, lane 4 m) and marks the edge `widthDefaulted`. Without this, those ribbons were NaN, which the first browser run reported as a Three.js warning.

## The three modes

| | World View | City View | Explore View |
| --- | --- | --- | --- |
| Renderer | Canvas 2D (unchanged CITY-02E map) | Three.js | Three.js |
| Camera | north-up top-down map | orbit around a ground target: pitch -12 to -89 deg, distance 60 m to 12 km | eye 1.7 m above the committed ground or water surface |
| Input | pan (right drag / Space), wheel zoom, cards, ghosts, double-click, Grow (Touch / Pull, candidates) | left drag orbits, right or Shift drag pans, wheel zooms | W A S D / arrows walk (6 m/s), Shift runs (18 m/s), drag looks, Esc returns to City View |
| Shows | grid, coordinates, origins, candidates, encounter regions, minimap | terrain, water, streets, extruded buildings, construction reveal | the same geometry at street level |
| Safeguards | — | — | collision against building footprints (0.6 m radius, slides along walls); movement limited to loaded chunks; near plane 0.3 m |

![World View](../../assets/screenshots/procedural-mini-world/city-02f-c-world-view-after.png)

![City View](../../assets/screenshots/procedural-mini-world/city-02f-d-city-view-after.png)

![Explore View](../../assets/screenshots/procedural-mini-world/city-02f-e-explore-view-after.png)

- **Switching:** the header control (World · City · Explore) or keys 1, 2, 3.
- **Availability:** City and Explore are disabled until a city is committed, or if WebGL is unavailable.
- **Default after founding:** City View, after the World View construction stages reach the extrusion stage.
- **Cards in 3D:** card placement is only accepted in World View; in City and Explore View, cards report "Switch to World View to place a city".

## Transitions

- **Animated:** camera position, orientation and height are animated (ease in-out); geometry is never rebuilt.
- **World ↔ City:** the 3D camera starts exactly above the 2D view centre, at the height that shows the same ground extent, looking north. It then tilts to the oblique orbit (1,000 ms); the reverse ends top-down (800 ms) and hands the same ground extent back to the 2D map, centred on the City View target (within 1 m in the browser check).
- **City ↔ Explore:** the camera flies down to the nearest free street point and faces along the street (1,300 ms); back to the stored orbit (1,000 ms).
- **Interruptible:** any press, wheel or movement key during a transition stops it where it is; City View then orbits around the point the camera looks at.
- **Blocked during drags:** no transition starts during a card drag or a ghost move.
- **Pure presentation:** camera movement never sends a world action and never consumes generator RNG (generation is keyed by World Seed and chunk); the browser checks this with action counts, state hashes and chunk geometry keys.

## Minimap and compass

- **World View:** the minimap draws the 2D viewport rectangle (as in CITY-02E).
- **City and Explore View:** it draws the camera's ground footprint (the four frustum corners intersected with the ground; capped at 8 km, 600 m in Explore), the camera position and its heading. Clicking it pans the orbit target (City) or moves to the nearest street point (Explore).
- **Compass:** in 3D modes a compass overlay rotates with the camera heading; north on screen is at minus the heading. It sits where the 2D compass is, left of the minimap.

## Performance (Chrome, ANGLE / Direct3D 11, NVIDIA RTX 4060 Laptop GPU, 1440 x 1000)

| Measure | Result |
| --- | --- |
| World -> City latency (data fetch + focus-chunk build, first time) | 128 ms; first 3D frame at 162 ms |
| World -> City latency (data cached) | 0 ms preparation; first 3D frame at 2-5 ms |
| Transition durations | as planned: 1,017 / 1,303 / 1,003 / 803 ms (World->City, City->Explore, Explore->City, City->World) |
| Frame intervals during transitions (p50 / p95 / max) | World->City 7.0 / 28 / 132 ms (first frames upload the new meshes); City->Explore 7.0 / 7.5 / 34; Explore->City 6.9 / 7.4 / 18; City->World 7.0 / 8.0 / 35 |
| Explore View | 1,165 moving frames: p50 7.0 ms (about 143 fps), p95 7.3 ms, max 21 ms |
| Render time per frame | p50 0.1 ms, p95 0.2 ms (rendering only when the camera or geometry changed) |
| Chunk build | Manhattan 98 ms (1,721 buildings, 226k vertices); Venice 53 ms (737 buildings, 121k vertices) |
| Memory at the end of the session | 1 chunk resident (bounded window), 4 geometries, 121k vertices, JS heap 26 MB |

These are GPU numbers. Headless software rendering (SwiftShader) is much slower; the renderer actually used is recorded in the evidence.

## Limitations and the smallest renderer upgrades

- **First-switch hitch:** World->City has 28 ms p95 frames with a single 132 ms frame while the newly built meshes are uploaded. Building and uploading the focus chunk before the transition starts (one extra frame of latency) would remove it.
- **Grey-box detail:** buildings are BuildingView grey boxes (no facades, roofs or street furniture); street-level legibility relies on mass, height and street width. Courtyards and holes are kept.
- **Terrain resolution:** the terrain is drawn at 8 m. Road ribbons use their own elevations, so a ribbon can hover or sink slightly on steep slopes, and canals appear only as the water surface.
- **Single geometry level:** no simplified distant geometry is needed at the current extent (at most 25 chunks, about 5.6M vertices worst case). A larger world would need a distant level of detail per chunk (for example roof-only boxes), which BuildingView does not provide.
- **Fixed lighting:** no shadows (one directional light, hemisphere fill).
