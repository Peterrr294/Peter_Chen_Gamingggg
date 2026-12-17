# REBOOT-01 Technical Architecture

[Run the capstone locally](../../README.md#run-locally) · [Attributions](../../ATTRIBUTIONS.md) · [Experiment log](./FINAL-EXPERIMENT-LOG.md)

## Inputs, state and data flow

```mermaid
flowchart TD
  Seed["World seed"] --> Terrain["Terrain and water"]
  Terrain --> Place["Placement"]
  DNA["City DNA"] --> Place
  Place --> Plan["Shared 40 m lattice"]
  Plan --> Grow["Zoning and slope"]
  Req["Develop requests"] --> Grow
  Grow --> Geo["Parcels, buildings, flora"]
  Geo --> Commit["Committed blocks"]
  Commit -. replan .-> Plan
  Commit --> View["Render, agents, weather"]
  Commit --> Log["Event log, Archipelago"]
```

The dashed edge is the replan after a new founding. A simulation clock drives agents and weather, and Archipelago replays the Found and Develop event log.

[world.js](../../experiments/reboot-01/core/world.js) owns seed, origins, plan, committed cell ownership, frozen nodes and edges, and the event log. [worker.js](../../experiments/reboot-01/worker.js) generates geometry and transfers mesh buffers to the page. The main thread owns the camera, controls, discovery mask, animation and display layers. Integer hashes and seeded pseudorandom streams give each spatial decision a reproducible input. A bounded look-ahead queue prepares likely frontier geometry, and a replan invalidates that cache. Founding replans the unbuilt lattice while preserving committed geometry and the frozen network around it. [rng.js](../../experiments/reboot-01/core/rng.js)

## Terrain, hydrology and coastline

- **Island.** Subtract radial distance from a polar shoreline radius centred at (2,304, 2,304) m. The 2,660 m mean radius is modulated by six seeded harmonics at frequencies 2, 3, 5, 7, 9 and 13. This signed-distance-like field is positive inland. A generated skirt extends the continuous coastline outside the 4,608 m planning sheet. Four harbours are selected from the deepest sampled coves with a target separation of 1.2 radians and 1,100 m. Harbour positions and sea-facing normals vary with the seed.
- **River.** Choose its axis from the seed. Its centreline combines a sine wave with three octaves of FBM. Sine amplitude spans 170–300 m, wavelength 1,700–2,600 m, and half-width 36–70 m. The signed wetness field measures distance from the centreline corrected by local tangent slope, minus river half-width. Four-octave FBM varies inland elevation, and the coastal plain tapers over 420 m. A shader animates the water surface while the underlying water boundary stays fixed.
- **Massifs.** Attempt to place two or three bowed ridge spines with seeded orientation, 750–1,600 m length, 220–340 m half-width and 190–240 m peak contribution. River and coast setbacks constrain placement. Closest distance to the spine controls flank and foothill profiles. Ridged three-octave FBM forms spurs, and a Gaussian notch makes a saddle along each spine. The maximum massif contribution is tapered over 150–265 m from river water and 560–860 m inland from the shoreline.
- **Raster.** Store elevation and signed river distance as 769 × 769 Float32 samples at 6 m intervals. All world queries use bilinear interpolation. Central differences at ±6 m along X and Z give the gradient. Ground slope is `atan(hypot(dx, dz))` in degrees. The rendering shoreline eases over the ±4 m wetness band.

[Terrain implementation](../../experiments/reboot-01/core/terrain.js) · [Terrain and water rendering](../../experiments/reboot-01/render.js)

![Seed 6202 island under the chart graticule, with its irregular coastline and river before any city is founded](../assets/screenshots/procedural-mini-world/reboot-01-full-grid-island-after.png)

*REBOOT-01-ROUND38. Seed 6202, no City DNA, 2,660 m mean island radius.*

![Massif with contour lines and a rock band, with the custom Zermatt DNA growing on its flank](../assets/screenshots/procedural-mini-world/reboot-01-mountains-api-after.png)

*REBOOT-01-ROUND41. Seed 6202, Zermatt (custom API city), Lisbon, Manhattan and Venice, Balanced at 1.0x, nine waves.*

## Five-stage City DNA pipeline

### 1. Placement

Snap candidate origins to the centres of an 18 × 18 grid of 256 m cells. Interior candidates must lie at least 512 m inside the coastline, satisfy 768 m nominal spacing between distinct origins, and have dry centres. The 224 m founding patch checks minimum land coverage. Water-dependent cities also sample rings for nearby open water.

The same patch uses 81 slope samples at 28 m intervals. Founding requires a mean within the DNA's `terrain.maxSlopeDeg`, a sampled maximum of **33° or less**, and at most **15%** of samples above **28°**. For example, Chicago and Manhattan use a 14° mean cap and canal-family defaults use 12°. The peak and coverage rules detect sharp flanks even when the valley lowers the mean. [Placement rules](../../experiments/reboot-01/core/world.js) · [DNA defaults](../../experiments/reboot-01/core/cityRegistry.js)

![Rejected Manhattan founding preview at chart cell E04, 444 m inland, with the valid founding zone shaded green](../assets/screenshots/procedural-mini-world/reboot-01-coast-reject-after.png)

*Placement rejection. E04 lies inside the 512 m coastal setback, so the preview reports "Too close to coast".*

### 2. Network

Generate one indexed 40 m lattice and evaluate DNA influence in world space. Each origin contributes `1 - smoothstep(240 m, 1750 m, distance)`. Normalize contributions into local shares for blending, keeping the absolute field for growth extent. Blend FBM and seed-keyed node jitter into the base lattice according to local warp weights. Use periodic line spans and deterministic edge choices for avenues, streets, collectors, alleys and canals. Terrain and water add shoreline quays, water crossings and bridge runs. Connected cells enclosed by network edges form blocks. Street and canal ribbons use the terrain-based surface height at endpoints, class-based width and walks. Bridge decks have a 2.6 m minimum elevation before the class lift. [Plan and influence](../../experiments/reboot-01/core/plan.js) · [Road meshes](../../experiments/reboot-01/core/mesh.js)

![City View where the Manhattan avenue grid and Venetian canals share one lattice, with the Venice share of each commit listed](../assets/screenshots/procedural-mini-world/reboot-01-mixed-debug.png)

*Seed 6202, Manhattan and Venice. The trace lists the Venice share of each commit, from 0.00 to 1.00.*

![Avenue at street level with crosswalks, centre dash and streetlamps ending at a four-way junction](../assets/screenshots/procedural-mini-world/reboot-01-l1-road-hierarchy-explore.png)

*REBOOT-01-ROUND11. Seed 6202, Chicago, Venice and Manhattan, a 22 m avenue in Explore view.*

### 3. Zoning and growth eligibility

The core, arterial access, local DNA shares, water and seeded choices produce commercial, mixed, residential and civic zoning. Coast and outer-green rules reserve space for open land. A new block must lie within the coast and feathered sheet margins. Founding starts an urban block within 280 m and adds reachable core neighbours. Development extends the adjacent frontier through the existing network. Standard Develop requests rank up to five blocks within 240 m. Balanced, Core Intensify, Corridor Expand and Green & Open adjust ranking, with up to 70 m of directive bias.

| Scope | Slope rule |
| --- | --- |
| All new blocks | Sample a 5 × 5 grid of sub-cell centres in each warped 40 m cell. Keep blocks at **≤28° mean and ≤33° maximum**. Either excess classifies the entire block as cliff reserve. |
| Grid- or canal-dominant blocks | Also require **≤18° mean and ≤26° maximum**. The dominant DNA is evaluated at the block centre when selecting the block for commitment. |
| Terraces | Eligible blocks with **12°–28° mean** are classed as terraces. The slope affinity trades up to 90 m against frontier-distance ranking. Lisbon, Santorini and the custom hillside example Zermatt can seek terraces. Fez is organic and also has positive terrace affinity. |
| Rural scatter | Apply a separate **≤33° point slope** test on the rendered surface. |

The slope shader colours local ground angles. Block eligibility uses the aggregate statistics above. These are sampled terrain rules. Narrow features between samples and longitudinal road-grade limits are outside the slope test. [Growth rules](../../experiments/reboot-01/core/world.js) · [Zoning and landscape rhythm](../../experiments/reboot-01/core/zoning.js)

![Zones overlay in City View with a commercial Chicago core, mixed and residential frontier, and civic and green land](../assets/screenshots/procedural-mini-world/reboot-01-g1-zones-overlay-debug.png)

*REBOOT-01-G1. Seed 6202, Chicago, Venice and Santorini, Balanced at 1.0x, Zones on.*

![Manhattan and Chicago growing next to the protected massif, with the full Lab bar visible](../assets/screenshots/procedural-mini-world/reboot-01-slope-gate-fix-after.png)

*Slope-gate run. Steep blocks around the massif stay as cliff reserve instead of building land.*

### 4. Parcels, footprints and massing

The local lattice frame provides an oriented bounding box for each block's working domain. Subdivide the exact block polyomino inside that domain on a 24 × 24 sub-grid per base cell, about 1.67 m per sample. This is a lattice-aligned OBB workflow with an irregular mask, rather than minimum-area rectangle fitting. Remove road and canal setbacks, water cells and quay space from buildable land. A two-pass chamfer distance transform labels frontage by nearest boundary, and street distance and frontage width determine lot splits. Corner lots, courtyard voids and Barcelona's 11 m corner chamfers modify the masks. Trace and group boundary loops with holes, then map vertices through the same bilinear warp as the street graph.

Building footprints follow a DNA-weighted frontage ring. Local DNA and zoning set depth, frontage, storeys, roof forms and façades. The two strongest DNA parents can contribute discrete roof, façade and courtyard genes when the second share reaches 0.15 in the multi-DNA grammar. Manhattan–Venice also has a dedicated continuously blended rule path. Seeded lot hashes produce setbacks and variations such as podiums, towers, courts and rooftop details. Building parts extrude vertically from lot-level base heights, allowing successive lots to step with terrain. The Skyline Density control scales heights from 0.6× to 1.6× in 0.1 steps. [Parcel and massing implementation](../../experiments/reboot-01/core/blockGeometry.js) · [Mesh generation](../../experiments/reboot-01/core/mesh.js)

![Roof comparison of flat Manhattan, gabled Venice, mansard Paris and eaved Kyoto blocks](../assets/screenshots/procedural-mini-world/reboot-01-roofs-typologies-after.png)

*REBOOT-01-ROOFS. City and roof labels come from the archived comparison. Its seed was not recorded.*

![Manhattan block 2772 with 39 rooftop pieces, including 32 water towers inside the roof outlines](../assets/screenshots/procedural-mini-world/reboot-01-l1-rooftops-debug.png)

*REBOOT-01-ROUND11. Seed 6202, City View, yaw 0.65 rad, pitch -0.62 rad, 240 m.*

### 5. Flora, civic elements and narrative

Landscape styles choose candidate sites for avenues, quays, courts, terraces, parks and rear yards. Clearance tests check footprints, carriageways and adjacent sites. Nine botanical profiles generate oak, plane, cypress, palm, willow, umbrella tree, maple, pine and bamboo geometry from parametric trunks, branches, fronds or lathed crowns. Kyoto selects among maple, pine and bamboo by deterministic site coordinates. Civic pieces, kerbs, road markings, streetlights and other furniture are generated from committed geometry and available clearance.

Rural scatter starts with a seed-jittered 12 m lattice. Wetness, coast, noise-defined forest patches, slope and species-specific probabilities control rocks, trees, reeds, grass and other elements. An urban occupancy mask with 6 m cells suppresses scatter close to plates and road/canal ribbons as the city grows. The library reads descriptions and colours from the DNA registry. Its 3D study previews are generated from the same spatial rules. [Landscape placement](../../experiments/reboot-01/core/blockGeometry.js) · [Flora, furniture and scatter](../../experiments/reboot-01/core/mesh.js) · [Library previews](../../experiments/reboot-01/chunkPreview.js)

![Fez courtyard with leaning segmented palms and star crowns](../assets/screenshots/procedural-mini-world/reboot-01-m1-flora-fez-palms-after.png)

*REBOOT-01-M1. Seed 6202, all 12 DNAs, City View on the eight Fez trees within 500 m of the origin.*

![Venice river bank with smooth curved edges, reeds, rocks and trees](../assets/screenshots/procedural-mini-world/reboot-01-n1-smooth-river-and-woods.png)

*REBOOT-01-ROUND13. Seed 6202, Venice, City View on the bank site with 26 reeds, 21 rocks and 18 trees.*

**Library study previews.** The preview samples a canonical per-city landform at 6 m and runs the shared network and block generators over it. It selects a connected street-bounded grid sample or a plan-connected cluster, then reveals terrain, network, parcels, and buildings and flora. Its landmark accents are preset compositions of generated primitives, drawn for the study preview as authored illustrations of a city type. The island world and its development events are separate from these previews. [Preview implementation](../../experiments/reboot-01/chunkPreview.js)

## Registration and parameter ranges

Open **+ Custom City** for simple fields or JSON. In the console, `window.__reboot.citySchema()` exposes the schema and a Zermatt example, and `window.__reboot.registerCity(spec)` validates and registers the spec locally. Custom categories are grid, canal, radial, hillside, organic and polycentric. Category-matched templates supply omitted rules. Spatial values are clamped and enum fields resolved to supported styles. The worker receives the same normalized spec, and world exports record custom DNAs used in the world.

| Schema group | Supported values |
| --- | --- |
| Placement | Land share 0.20–0.95. Water distance 150–900 m or `null`. Origin spacing fixed at 768 m. |
| Network | Primary span 3–10 cells. Secondary span 1–6 cells and no larger than the primary span. Warp 0–40 m. Canal probability 0–0.30. Alley probability 0–0.90. |
| Morphology | Lot depth 6–45 m. Frontage 4–24 m. Court probability 0–0.90. Roof, façade and landscape styles are schema enums. |
| Terrain | Mean founding cap 6°–28°. Terrace affinity −1 to +1. Hard slope rules apply independently. |
| Massing | Custom height scale 0.5×–2× the template range. |

[Schema and SVG cover generator](../../experiments/reboot-01/core/citySchema.js) · [Browser registration](../../experiments/reboot-01/main.js)

## Runtime simulation and inspection

**Agents.** Build a mode-filtered graph from committed roads, quays, bridges and canals. Pedestrians can walk quays, vehicles use qualifying streets at least 6 m wide, and boats use canal channels. Population scales at 0.45 agents per edge up to 300. The four FSM states are **COMMUTE**, **PLAZA_GATHER**, **WANDER** and **CANAL_CRUISE**. Dijkstra distance fields guide commuters to commercial or civic hubs. Other states pause at a hub or choose eligible local edges with seeded weights. Look-ahead distances for pedestrians, vehicles and boats are 4, 16 and 14 m. Their minimum following gaps are 1.1, 6.5 and 8 m. Agents yield behind leaders, at busy junctions and at narrow bridges, with a 2.5 s maximum yield. Agent Vision displays perception, velocity and state. [Agent implementation](../../experiments/reboot-01/agents.js)

![Venice close-up with Agent Vision: perception wedges by yield cause, velocity arrows and the state legend](../assets/screenshots/procedural-mini-world/reboot-01-pwb-agents-vision-after.png)

*Seed 6202, Venice, Agent Vision on, time 0.25x, City View 270 m from the busiest agent cluster.*

**Atmosphere.** A three-component wind field starts with a 6.5 m/s veering breeze. Terrain gradients deflect uphill flow toward contours and lift the remaining flow. Analytic curl adds eddies. This field drives 1,600 mist, alpine wisp and breeze sprites. A seeded 24-cloud deck uses layered cumulus sprites. A generated 256 × 256 weather texture encodes cloud opacity, altitude and exposure. The terrain and building shaders project the drifting cloud pattern along the sun direction. Rain Squall adds slanted rain and moving storm haze. Clear, Breeze, Coastal Fog and Rain Squall vary cloud cover, deck height (310–500 m), mist, shadow intensity and storm strength. Atmosphere toggles these rendering effects. [Weather and wind implementation](../../experiments/reboot-01/wind.js)

![Rain Squall with slanted rain, low coastal mist and three founded cities behind Harbor 1](../assets/screenshots/procedural-mini-world/reboot-01-weather-rain-after.png)

*Rain Squall at Harbor 1, yaw -0.515 rad, pitch -13 degrees, 1,100 m camera distance.*

**Clock and audio.** Pause holds agents, water animation, weather and Auto-Grow. Step advances one 1/60 s frame while paused. The running rates are 0.25×, 1× and 4×. Auto-Grow issues ordinary Develop requests when its timer fires, so its geometry changes are recorded as events. The Web Audio sound engine synthesizes card, founding, development and inspection cues with sine or triangle oscillators, 15 ms gain attacks and exponential decays. The cue pitches span 330–660 Hz and use no audio samples. [Clock and controls](../../experiments/reboot-01/main.js) · [Audio](../../experiments/reboot-01/gameLoop.js)

**Rendering.** Painterly, Slope & Cliffs, Hypsometric, Normals, Wireframe and DNA Blend read the same generated world. Materials shade from terrain height, gradients, noise, weather and DNA uniforms. Wireframe exposes mesh topology, and DNA Blend displays the local weighting of origins. The Lab bar reports FPS, draw calls, triangles, agents and particles. Camera mode and display settings leave the world hash unchanged. The hash covers generated world state, while live frame timing and camera-dependent effects are presentation. [Renderer](../../experiments/reboot-01/render.js)

**Inspection and progress.** A 144 × 144 discovery mask at 32 m resolution reveals surrounding terrain and scatter as blocks commit. The minimap combines that mask with the terrain, built network and origin markers. Debug Flow samples terrain descent, DNA influence and frontier attraction for animated particles, while the Inspector and Growth Trace report which rules produced a selected result. The progress score adds weighted counts of origins, blocks, bridges, Manhattan–Venice crossover, capped tree counts and parks. It is calculated from committed outputs for display and does not enter growth ranking. [Debug and discovery code](../../experiments/reboot-01/main.js) · [Minimap](../../experiments/reboot-01/minimap.js) · [Score and local autosave](../../experiments/reboot-01/gameLoop.js)

## Reproducing variants

1. Use the same seed, accepted actions and DNA specs to reproduce one world. **Found** records the DNA ID and founding grid cell. **Develop** records the exact request position, radius, block count and any non-default directive or density. Events also record the committed block IDs. Node replay checks those IDs, and the browser fixtures verify the resulting hash. Old action logs can diverge when their blocks were eligible under earlier slope rules.
2. Keep the seed fixed and change origin positions, select one of 12 built-in DNAs, register a custom DNA, or place two origins to inspect the blended area. Compare land-use, lots and building profiles in the Inspector and use DNA Blend to locate transitions.
3. Keep the DNA and change the seed to vary the coastline, harbours, river, massifs, network noise and scatter. Use weather and shader modes to inspect or present a single geometry variant.
4. **Archive Island & Next** stores up to 24 islands locally. The atlas shows their generated minimap thumbnails, seeds, City DNAs and summary counts. Reopening an entry replays its saved event sequence. The next island picks a new seed, which can be reused directly for a controlled repeat. [World replay](../../experiments/reboot-01/core/world.js) · [Archipelago](../../experiments/reboot-01/islandArchive.js)

The [Node verification suite](../../scripts/verify-reboot-01.mjs) checks geometry, determinism, caches and browser replay. [G2](../../scripts/verify-reboot-01-g2.mjs) checks scatter and mobility. [M1](../../scripts/verify-reboot-01-m1.mjs) checks three 12-city worlds at 768 m spacing and tests geometric overlaps between buildings, trees, civic elements, furniture, roads and scatter. The [slope-gate experiment](./FINAL-EXPERIMENT-LOG.md#reboot-01-slope-gate--cliff-reserve-and-capstone-documentation) records the headless Edge capture and its parameters.

![Top-down World View of seed 6202 with all 12 built-in City DNAs founded on one island](../assets/screenshots/procedural-mini-world/reboot-01-m1-12-city-world-after.png)

*REBOOT-01-M1. Seed 6202, all 12 DNAs, two Grow Waves, default World View framing.*

![Archipelago World Atlas with Archived Island 1 (Manhattan) and Current Island 2 (Venice)](../assets/screenshots/procedural-mini-world/reboot-01-archipelago-atlas-after.png)

*Archipelago capture. Each card stores the seed, City DNAs and summary counts used for replay.*
