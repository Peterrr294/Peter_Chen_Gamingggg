# Task Dashboard: Dual-Engine Collaborative Pipeline (REBOOT-01)

> **Live Synchronization Board** for Claude Code & Codex collaboration in VS Code and Obsidian.
> **Quota Priority Rule**: Always prioritize **Claude Code** quota first; only fall back to **Codex** quota when Claude Code quota is exhausted or rate-limited.
> Last Updated: 2026-11-24 01:48 PM

---

## 1. System Architecture & Work Allocation

```mermaid
flowchart TD
    User["User Request: 12 Cities & Visual Polish"] --> Dispatcher["Antigravity Coordinator"]
    
    subgraph Stream_A["Codex Stream: REBOOT-01 12-City Architectural Synthesis"]
        A1["A1: 12-City Registry (71k tokens)"] --> A2["A2: Dynamic Plan & World Blending"]
        A2 --> A3["A3: 3D Roof Geometries & Facade Shading"]
        A3 --> A4["A4: Verification & Performance Suite"]
    end
    
    subgraph Stream_B["Claude Code Stream: PLAY-01C Growth Frontier & Discovery"]
        B1["B1: 12-Card Dynamic UI Shelf"] --> B2["B2: Discovery Curtain & Reveal Flow"]
        B2 --> B3["B3: Frontier Pulse & Growth Shaders"]
        B3 --> B4["B4: Multi-Scale Cinematic Camera & Evidence"]
    end

    Dispatcher --> Stream_A
    Dispatcher --> Stream_B
    Stream_A --> Integration["Integrated Single-World Runtime (experiments/reboot-01/)"]
    Stream_B --> Integration
    Integration --> Verification["verify-reboot-01.mjs + Browser Evidence"]
```

---

## 2. Active Tracks & Progress Checklist

### Track A: Codex Workstream (`REBOOT-01-ARCH`)
*Focus: Procedural geometry, multi-origin DNA math, lattice warp, and verification.*

| Step | Task Description | Status | Quota / Trace | Result |
| :--- | :--- | :---: | :--- | :--- |
| **A1** | Implement 12-city DNA registry (`core/cityRegistry.js`) | **DONE** | 71,907 Codex tokens | 12 cities registered (Grid, Canal, Radial, Hillside, Organic) |
| **A2** | Multi-origin world integration (`world.js`, `plan.js`) | **DONE** | 114,334 Codex tokens | 27/27 PASS, 12 cities founded & verified in browser |
| **A3** | 4-Typology Roofs (`flat`, `gabled`, `mansard`, `eaved`) | **DONE** | Codex Task-480 | 4 roof types + 12 DNA palettes verified; WebGL GPU test PASS |
| **A4** | Per-city 3D Landscape & Greening + 12-City Regression | **DONE** | 132,186 Codex tokens | 27/27 PASS, 3D trees/courts/quays, mesh p50 0.08–0.10 ms |

---

### Track B: Claude Code Workstream (`PLAY-01C-VIZ`)
*Focus: Growth frontier, discovery visualization, card UI interactions, visual Polish.*

| Step | Task Description | Status | Target File | Result |
| :--- | :--- | :---: | :--- | :--- |
| **B1** | 12-Card Art & Category Shelf (`drawCardArt`) | **DONE** | `experiments/reboot-01/main.js` | Distinct cartographic card diagrams for all 12 cities |
| **B2** | Discovery Curtain & Reveal Flow | **DONE** | `experiments/reboot-01/render.js` | Crisp 1.5px ink survey-wave edge + 4m/20m contour lines |
| **B3** | Growth Frontier Highlight & DNA Preview | **DONE** | `experiments/reboot-01/main.js`, `render.js` | <8ms frontier hover highlight, `quadOutline()`, top-2 DNA shares |
| **B4** | Playwright multi-city camera capture & screenshots | **DONE** | Claude Code (`task-624`) | 4 multi-scale screenshots verified (World, Mixed Frontier, City, Explore) |

---

### Track C: Round 2 Polish & 12-City Showcase (`Claude Code Primary`)
*Focus: Multi-city probe (3+ DNAs), compact 12-card shelf UX, per-city facade rhythm, GPU-accelerated benchmark & remaining city captures.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **C1** | 3+ DNA probe, category filter pills & facade rhythm | **DONE** | Claude Code (`task-666`) | `>=5%` multi-DNA probe + 5 filter pills + 5 procedural facade patterns |
| **C2** | GPU Chrome benchmark & Kyoto/Amsterdam/Barcelona/Santorini captures | **DONE** | Claude Code (`task-666`) | 13/13 PASS (Intel UHD D3D11), pointer p95 7.2ms, frame p95 8.0ms |
| **C3** | Full 27/27 regression + Obsidian log & link check | **DONE** | Claude Code (`task-666`) | 27/27 PASS (`mesh p50 0.08–0.12ms`), 250 MD files 0 broken links |

---

### Track D: Round 3 — Extreme Stylized DNA & Macro-Control (`Claude Code Primary`)
*Focus: Eliminate homogenization across all 12 cities (Chicago Loop/alleys, Kyoto machiya, Barcelona chamfered courts, Santorini white/blue, Paris Haussmann, Fez riads, etc.) + add procedural Macro-Control directives, density control, and controlled wave growth.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **D1** | Extreme 12-city DNA network, lot, height & palette differentiation | **DONE** | Claude Code (`task-705`) | Chicago 183m Loop towers (84), Amsterdam 207 canals, Santorini 48m2 cubes, Kyoto 6-9m machiya; 27/27 PASS |
| **D2** | Procedural Macro-Control (Growth Directive, Density, Wave Grow) + Chrome Proof | **DONE** | Claude Code (`task-721`) | 4 directives, 0.6x–1.6x density, Grow Wave +6, Auto-Grow; hash `53728d2f` |
| **D3** | Final 27/27 regression + Obsidian dashboard & preview server sync | **DONE** | Claude Code (`task-721`) | `verify-reboot-01.mjs` 27/27 PASS + `verify-markdown-links.mjs` 0 broken |

---

### Track E: Round 4 — Orthogonal Grid Alignment & High-Resolution Detail (`Claude Code Primary`)
*Focus: Align 40m street lattice perpendicularly (`theta = 0`) to the 256m grid system, refine terrain (`4m` raster) and sub-grid (`SUB = 24`), add Barcelona Eixample chamfered corners, tower setback crowns, plinth bands, bridge railings, and multi-type trees.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **E1** | Orthogonal `makeFrame` (`theta = 0`) + `4m` terrain + `SUB = 24` sub-grid | **DONE** | Claude Code (`task-759`) | Perpendicular 40m lattice, 4m terrain (91–106ms worker), SUB=24 |
| **E2** | Barcelona chamfered corners, tower crowns, plinth bands & bridge railings | **DONE** | Claude Code (`task-759`) | 11m 45° Eixample chamfers, stepped tower crowns, 1.1m bridge parapets |
| **E3** | Update `verify-reboot-01.mjs` replay baselines & Chrome multi-scale proof | **DONE** | Claude Code (`task-759`) | 27/27 PASS (hashes `bbefa4b7`, `77103617`); World & City screenshots |

---

### Track F: Round 5 — Urban Micro-Life, Civic Accents & Complete Explore Polish (`Claude Code Primary`)
*Focus: Human-scale Explore richness (streetlamps, canal quay posts, civic plaza focal pieces), founded-city camera jump UX, stale probe fix, and close-up Explore verification across remaining cities (Tokyo, Singapore, Fez, Santorini, Paris, Venice).*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **F1** | Streetlamps, quay bollards, and per-city civic plaza focal pieces | **DONE** | Claude Code (`task-787`) | Lamps, bollards, 8 civic focal types (campanile, blue dome, pavilion, fountains); mesh p50 0.09–0.18 ms |
| **F2** | Click-to-fly founded city cards & clean probe state on view switch | **DONE** | Claude Code (`task-787`) | Clickable founded cards (`650m, -34°`) + probe auto-clear |
| **F3** | Close-up Explore & remaining-city Chrome showcase + 27/27 regression | **DONE** | Claude Code (`task-787`) | 27/27 PASS + 8/8 Chrome checks; Tokyo/Singapore/Fez & Explore close-ups |

---

### Track G: Round 6 — PWB Deep Integration (Adaptive Windows + Class 06/08/09/10) (`Claude Code Primary`)
*Focus: Eliminate roof/corner window clipping via adaptive floor/bay math, plus Class 09 Zoning & Parametric Morphology, Class 10 Fitness Evolution, Class 06 Slope Scattering (<33°) & Vector-Field Particles, and Class 08 Road/Canal Agents on Chicago, Venice & Santorini.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **G1** | Adaptive floor/bay window system (0 clipping) + Class 09 Zoning & Class 10 Fitness | **DONE** | Claude Code (`task-844`) | `core/zoning.js`, adaptive `mesh.js`/`render.js`, Zoning UI; `27/27 PASS` (`mesh p50 0.12–0.16ms`) |
| **G2** | Class 06 `<33°` Scattering + **Debug Particle Layer** (Vector/Slope/DNA Flow) + **Class 08 Agent Behavior** (Graph Steering/FSM) + 3-City Chrome Proof | **DONE** | Claude + Codex (`task-908`) | Chrome 14/14, Node G2 8/8, 27/27 PASS; 229 live agents, 460 yields, 0 shader errors |

---

### Track H: Overnight Rollout & Polish (`Codex Fallback while Claude resets 6:30 AM`)
*Focus: Propagate Zoning/Adaptive Proportions/Agent Behaviors across all 12 cities, fix lamppost-tree/canal-house clipping, Class 10 Genotype Crossover, and 3-seed 12-city patrol.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **H1** | Roll out Zoning, Agent Behavior tuning & Streetlight/Bollard collision clearance across all 12 cities | **DONE** | Codex + Claude (`task-913`) | 48/48 Zone cases, 336 lamps + 105 bollards 0 clipping, 27/27 + G2 8/8 PASS, live `PLAZA_GATHER` |
| **H2** | Class 10 Genotype Crossover in mixed-DNA borders & full 12-city multi-seed Chrome patrol | **DONE** | Codex + Claude (`task-913`) | 0.15 crossover threshold; 36 single + 6 mixed worlds (`6202/6203/6204`), 0 clipped windows, 0 clashes; RTX 4060 verified |

---

### Track I: Round 8 — Expanded City Area & Richer Surrounding Environment (`Claude Code Primary`)
*Focus: Expand each city's total developable area (wider DNA influence, larger founding core & reveal radius) and elevate surrounding environment detail (shallow-water bathymetry, shoreline reeds, hillside tree groves, coastal boulders, and ridge windmills).*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **I1** | Expand city area (`r1: 1750m`, `coreRadiusM: 280m`, `reveal: 880m`) + richer terrain/biome/bathymetry & Class 06 rural scattering (groves, reeds, boulders, ridge windmills) | **DONE** | Claude Code (`task-941`) | 27/27 + G2 8/8 PASS; 1,223 rocks, 7,097 shrubs, 438 reeds, 3,664 grove trees, 5 windmills; hashes `4c74bcfc`/`54b5f62c` |

---

### Track J: Round 9 — Bridge-Walkable Explore, Waterfront Embankments & Expanded Mix Proof (`Claude Code Primary`)
*Focus: Allow Explore-mode walking across built bridges, add waterfront embankment/retaining edges & visible riverbank reeds, and showcase expanded 3-city crossover + waterfront Explore in Chrome.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **J1** | Bridge-walkable Explore (`main.js`/`render.js`) + waterfront embankments & visible reeds (`core/mesh.js`) + expanded 3-city & bridge Explore Chrome proof | **DONE** | Claude Code (`task-965`) | 27/27 + G2 8/8 PASS; Explore bridge walk `pose.y=4.64m` over `-0.35m` water; hash `bc0bebfe`; 0 errors |

---

### Track K: Round 10 — Waterfront Bank Close-Up, Bridge Abutment & Expanded Border Crossover (`Claude Code Primary`)
*Focus: Smooth side-street bridge abutment entry, verify waterfront stone embankments/reeds/bollards up close, and grow expanded cities into a real mixed-DNA street junction using Corridor Expand.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **K1** | Bridge abutment apron (`main.js`), waterfront bank close-up (`reeds + embankment + bollards`), and expanded `r1: 1750m` `Corridor Expand` border crossover proof | **DONE** | Claude Code (`task-989`) | 27/27 + G2 8/8 PASS; 89° bridge entry jump `2.03m -> 0.47m`; 8 real Chicago×Kyoto junctions & 983 crossover parts |

---

### Track L: Round 11 — PWB Road Hierarchy, Rooftop Water Towers & Agent Canal Wakes (`Claude Code Primary`)
*Focus: Illustrated road hierarchy (avenue centerlines & junction crosswalks), rooftop mechanical penthouses & classic water towers on tall flat roofs, and canal boat V-wakes.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **L1** | Avenue centerlines/crosswalks + rooftop water towers/penthouses (`core/mesh.js`) + canal boat wakes (`agents.js`, `render.js`) + Chrome proof | **DONE** | Claude Code (`task-1011`) | 27/27 + G2 8/8 PASS; 395 rooftop pieces (0.18–0.33ms), crosswalk stop-lines, boat wakes; 0 errors |

---

### Track M: Round 12 — 12-City Simultaneous World Scale, Distinct Flora, Zero Clipping & 3D Agents (`Claude Code Primary`)
*Focus: Scale world to 4608m (18x18 grid, 768m min spacing) so all 12 cities fit on one map; differentiate 3D tree species per city (palms, cypress, bamboo, willows, rain-trees, plane trees); eliminate all clipping/overlaps; upgrade agents from arrows to 3D cars, pedestrians & boats.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **M1** | Scale world (`4608m`, `18x18`, `RASTER=6m`, `minSpacingM=768m`) + 12-city simultaneous founding + distinct 3D flora species + 0-clipping clearance | **DONE** | Claude Code (`task-1041`) | 27/27 + G2 8/8 + M1 8/8 PASS; all 12 cities on one map (`591e0178`), 7 tree species, 0 clipping |
| **M2** | Upgrade 3D Agent models (cars, pedestrians, boats) + Chrome 12-city simultaneous & close-up flora proof + 27/27 regression | **DONE** | Claude Code (`task-1056`) | 3D cars/pedestrians/boats (`InstancedMesh`) + 12-city simultaneous world (`607` blocks, `8,745` buildings); 0 errors |

---

### Track N: Round 13 — Smooth Per-Pixel SDF Riverbanks & Refined Natural Vegetation (`Claude Code Primary`)
*Focus: Eliminate jagged 6m grid river/coast triangles using continuous signed-distance `aWet` attribute + `fwidth` anti-aliased shoreline shader, and enrich unbuilt natural terrain with cohesive riparian woods, reed beds, and hillside groves.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **N1** | Per-pixel `aWet` SDF smooth river/coast shorelines (`render.js`) + cohesive riparian woods, reed beds & hillside groves (`core/mesh.js`) + Chrome natural-world proof | **DONE** | Claude Code (`task-1088`) | 27/27 + G2 8/8 + M1 8/8 PASS; 24.6k trees, 2.7k reeds, 0 sawtooth edges, 8.47m+ urban clearance |

---

### Track O: Round 14 — Intersection-Only Crosswalks, Lush Wilderness & Unique Tree Silhouettes (`Claude Code Primary`)
*Focus: Fix mid-block crosswalk bug (draw crosswalks ONLY at real perpendicular intersections), dramatically raise wilderness green coverage & meadow ground palette ("from pristine nature to city"), and give wild & urban trees distinct multi-species silhouettes and ornamental accents.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **O1** | Intersection-only crosswalks (`core/mesh.js`) + lush meadow palette (`render.js`) + dense multi-species wilderness forests & unique ornamental city trees + Chrome proof | **DONE** | Claude Code (`task-1112`) | 27/27 + G2 8/8 + M1 8/8 PASS; 73/73 real-junction zebras (0 mid-block), 60.3k wild trees (144 fps), 4 wild + 9 urban tree dressings |

---

### Track P: Round 15 — Flippable City Cards & Real-Time Prototype Chunk Growth Showcase (`Claude Code Primary`)
*Focus: Double-clicking any of the 12 city cards flips it to reveal a live 3D procedural prototype chunk diorama (using real plan/blockGeometry/blockMesh logic) with animated stage-by-stage growth and Flat / Riverbank / Hillside terrain switching.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **P1** | `chunkPreview.js` real-time 3D prototype chunk generator + 3D card flip UI (`main.js`, `style.css`) with terrain switcher & growth replay + Chrome proof | **DONE** | Claude Code (`task-1136`) | 27/27 + G2 8/8 + M1 8/8 PASS; shared WebGL chunk preview across 12 cities × 3 terrains (`14–112ms`); Venice River & Kyoto Hill Chrome verified |

---

### Track Q: Round 16 — Edge-to-Edge Canonical City Chunk Dioramas & High-Detail Card Art (`Claude Code Primary`)
*Focus: Remove unnecessary terrain buttons from card back, lock each city to its canonical signature terrain, fill 100% of the chunk tile edge-to-edge with the city's most iconic slice + tighter diorama camera + mini-agents, and upgrade front-face card art to crisp 256px cartographic illustrations.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **Q1** | Edge-to-edge canonical chunk dioramas (`chunkPreview.js`, no terrain pills) + crisp 256px card-front art (`main.js`, `style.css`) + Chrome proof | **DONE** | Codex (`task-1169`, 178.9k tokens) | Full-bleed 280m chunks (12/12 edge-to-edge, 0 terrain buttons), 256×256 card art, mini-agents; 27/27 + 8/8 + 8/8 PASS |

---

### Track R: Round 17 — Whole-Block / Clean `M × N` Lattice Chunks (Zero Sliced Buildings) (`Codex Fallback`)
*Focus: Eliminate perimeter slicing of buildings/blocks in `chunkPreview.js`; grid cities use an exact `M × N` lattice cell rectangle of complete blocks, and warped/canal cities frame a clean set of whole, intact blocks with their surrounding streets/canals.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **R1** | Whole-block / exact `M × N` lattice selection (`chunkPreview.js`, 0 sliced buildings) + Chrome proof across grid & canal cities | **DONE** | Codex (`task-1193`, 121.5k tokens) | 12 cities × 4 seeds 0 sliced buildings; Manhattan 6×6 (3 whole blocks), Venice 12 whole blocks; 27/27 + 8/8 + 8/8 PASS |

---

### Track S: Round 18 — Real-Time Sun Shadows, Warm/Cool Lighting & Ink-Outlined Card Art (`Codex Fallback`)
*Focus: Eliminate flat/monotonous look by adding real-time PCFSoftShadowMap directional sun shadows, warm sunlight vs cool sky shadow contrast, building-base AO, and water shimmer in both Scene3D & chunkPreview, plus Watabou-style ink-outlined cartographic watercolor covers for all 12 city cards.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **S1** | Real-time directional sun shadows (`2048×2048` `PCFSoftShadowMap`) + warm/cool lighting & AO (`render.js`, `chunkPreview.js`) + ink-outlined 12-city card covers (`main.js`) + Chrome proof | **DONE** | Codex (`task-1217`, 182.0k tokens) | 118,067 shadow pixels verified; warm sun / cool shadow / AO + 12 ink-outlined 256×256 card covers; 0 shader/WebGL errors; 27/27 + 8/8 + 8/8 PASS |

---

### Track T: Round 19 — Real-World Gouache Postcard Cartoon City Card Covers (`Image-Generator + Codex/Claude`)
*Focus: Replace procedural card-front maps with 12 cohesive warm gouache / hand-drawn postcard cartoon illustrations combining iconic landmarks and streetscape atmosphere, keeping 3D prototype chunks on the flipped card back.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **T1** | Generate 12 unified warm gouache postcard city illustrations (`experiments/reboot-01/assets/cards/*.png`) | **DONE (12/12)** | `image-generator` | All 12 square 1:1 PNGs (`manhattan`–`singapore`) verified loaded in Edge (`12/12`) |
| **T2** | Wire card images into `main.js` / `style.css` + verify Chrome & 27/27 + 8/8 + 8/8 | **DONE** | Claude Code (`task-1307`) | 10/10 PNG covers loaded (`naturalWidth > 0`), `fez`/`singapore` clean fallback, Paris flip OK, 0 console/WebGL errors; 27/27 + 8/8 + 8/8 PASS |

---

### Track U: Round 20 — High-Contrast Survey Sheet, Lat/Lon Neatline Frame & Compass HUD (`Claude Code Primary`)
*Focus: Separate the 18×18 unknown-world grid from its backdrop, add a 3D world-space USGS-style lat/lon coordinate neatline, and add a rotating compass rose, dynamic scale bar, and live cursor coordinate readout.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **U1** | High-contrast survey sheet (`#ece9e0` on `#b2bac3`), 3D lat/lon neatline frame (`render.js`), and compass/scale/coord HUD (`index.html`, `style.css`, `main.js`) | **DONE** | Claude Code (`task-1367`) | 27/27 + 8/8 + 8/8 PASS; Chrome seed 6202 verified `500 m` scale bar, `GRID L9 · 45°09'N 12°11'E`, 0 console errors |

---

### Track V: Round 21 — Santorini Cliff-Rim Clamping & Minimalist Cartographic Card Covers (`Claude Code Primary`)
*Focus: Prevent Santorini prototype blocks/roads from plunging off the caldera cliff into the sea, and restore clean, minimalist ink-outlined cartographic covers across all 12 city cards.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **V1** | Santorini cliff-rim `wetAt >= 28` block / `>= 24` edge clamp (`chunkPreview.js`) + clean 12-city `cardPrint` covers (`main.js`, `style.css`) | **DONE** | Claude Code (`task-1401`) | 27/27 + 8/8 + 8/8 PASS; 12/12 `<canvas>` covers, Santorini 12 intact plateau blocks, 0 console/WebGL errors |

---

### Track W: Round 22 — Minimalist Architectural Postcard Covers (`cardArt.js`)
*Focus: Replace busy street scenes and top-down linework with clean, minimalist Ligne-Claire architectural landmark illustrations across all 12 city cards.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **W1** | Minimalist architectural postcard renderer (`cardArt.js`) wired into `cardPrint` (`main.js`) + 12-city verification | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; 12/12 `<canvas>` covers verified in Edge, 0 console errors |

---

### Track X: Round 23 — Iconic 3D Chunk Landmarks, Fez Souk Road/Flora & Legible Agents (`Claude Code Primary`)
*Focus: Add one unmistakable 3D architectural landmark per city in `chunkPreview.js`, promote Fez's central souk street & plaza greenery, and make pedestrians/vehicles/boats clearly legible in every prototype chunk.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **X1** | 12 city 3D landmarks + Fez `souk` collector road & plaza trees + scaled/pre-stepped chunk agents (`chunkPreview.js`) | **DONE** | Claude Code + Antigravity | 27/27 + 8/8 + 8/8 PASS; Edge verified Fez (`[16,3,0]`, minaret+gate) & Manhattan (`[10,4,0]`, Art Deco tower), 0 errors |

---

### Track Y: Round 24 — 3-State Card Flip, Richer Urban Flora & Clickable Plant/City Inspector (`Claude Code Primary`)
*Focus: Single-click 2D Plan + DNA face, double-click 3D Chunk face, Locate button on founded cards, richer urban street/yard trees, and clickable 3D plant/city-label debug & code inspectors.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **Y1** | Richer `PLANTING` & street trees (`blockGeometry.js`, `worker.js`), 3-state card flip & `#inspector` (`main.js`, `index.html`, `style.css`) | **DONE** | Claude Code (`task-1518`) | 27/27 + 8/8 + 8/8 PASS; 2D Plan flip & Oak Plant Debug/Code Inspector verified in screenshots |

---

### Track Z: Round 25 — Urban-Fabric Landmark Integration (`chunkPreview.js`)
*Focus: Embed urban landmarks directly into dense city blocks (replacing a tall/central building footprint) so parks remain pure green and landmarks rise naturally among neighboring buildings.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **Z1** | Urban-block landmark placement & footprint replacement (`chunkPreview.js`) + Manhattan/Chicago Edge proof | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; Manhattan & Chicago landmarks verified inside urban blocks, 0 console errors |

---

### Track AA: Round 26 — Connected-Waterway 2D Satellite Plans, Drafting-Print Covers & UI Polish (`main.js`, `cardArt.js`, `style.css`)
*Focus: Connect all waterways edge-to-edge in 2D plans at 512px, refine cardArt.js into topographic architectural prints, and polish the frosted-paper HUD panels.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AA1** | Connected `venice`/`amsterdam`/`chicago`/`paris` waterways (`main.js`), topographic `cardArt.js`, and frosted HUD polish (`style.css`) | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; Edge verified polished UI & connected Venice canals, 0 console errors |

---

### Track AB: Round 27 — Gouache Cover Restoration, Iconified Toolbar, Founding Guide Overlay & HUD Refactor (`main.js`, `index.html`, `style.css`)
*Focus: Restore warm gouache card covers, iconify every top-bar command, add a 3-step city-founding guide overlay, and refactor left-drawer telemetry into a collapsible drawer.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AB1** | Restore `CARD_ILLUSTRATIONS` gouache covers + iconified top bar + `#guideBar` 3-step guide + `#telemetryBox` (`main.js`, `index.html`, `style.css`) | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; Edge verified 10/10 PNG covers, `Step 1/3` guide, 0 console errors |

---

### Track AC: Round 28 — Codex TasteCode UI/UX Layout Optimization (`Codex`)
*Focus: Apply TasteCode UI/UX design principles via Codex to fix `#guideBar` neatline overlap/truncation, balance the left drawer & Macro-Control, and verify zero overlaps at `1440×900`, `1280×720`, and `390×844`.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AC1** | TasteCode UI/UX refinement (`index.html`, `style.css`, `main.js`) + 3-viewport Edge layout & overlap verification | **DONE** | Codex (`task-1676`) | 27/27 + 8/8 + 8/8 PASS; 0 overlaps at 1440×900 / 1280×720 / 390×844, 0 console/WebGL errors |

---

### Track AD: Round 29 — Translucent Growth & Research Debug Layer (`debugOverlay.js`)
*Focus: Extract a modular translucent Growth & Research Debug Layer inside `.map-hud` so lingering during city generation reveals the live 5-stage code pipeline, per-commit spatial reasoning, and research grammar.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AD1** | `debugOverlay.js` (`Growth` / `Code` / `Research` tabs) + `#traceBtn` & `#debugLayer` wiring (`index.html`, `style.css`, `main.js`) | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; Edge verified `traceVisible: true` on Manhattan founding + wave, 0 errors |

---

### Track AE: Round 31 — Playable Game Loop: Harmony Score, Auto-Save/Resume & Web Audio (`gameLoop.js`)
*Focus: Add live spatial harmony scoring & architect ranks, deterministic `localStorage` auto-save/resume, and gentle toggleable Web Audio feedback.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AE1** | `gameLoop.js` (`computeWorldScore`, `saveWorldState`/`loadSavedWorld`, `createSoundEngine`) + `#scorePill` / `#resumeBtn` / `#soundBtn` (`index.html`, `style.css`, `main.js`) | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; Edge E2E verified `404 pts · Town Planner` & reload `Resume` `hashMatch: true`, 0 errors |

---

### Track AF: Round 32 — Oil-Painting Card Grading, 60%-Screen Showcase Modal & Road-Network Intros (`cityStories.js`)
*Focus: Mute card covers to oil-painting harmony, add curated road-network intros for all 12 cities, and enlarge single/double-click card views to a 60%-screen modal.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AF1** | `cityStories.js` (`NETWORK_INTRO`) + `#cardModal` 60%-screen modal + oil-painting cover filter (`index.html`, `style.css`, `main.js`) | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; Edge verified `880×576` modal in 2D Plan & 3D Chunk modes, 0 errors |

---

### Track AG: Round 33 — Island Emergence, Fill Island, Archive & Archipelago World Atlas (`islandArchive.js`)
*Focus: Frame each 18×18 grid as an emerging island, add Fill Island & Archive & Next actions, and build a zoomed-out Archipelago World Atlas to revisit archived islands.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AG1** | `islandArchive.js` + ocean emergence (`render.js`, `style.css`) + `#fillIslandBtn` / `#archiveBtn` / `#atlasModal` (`index.html`, `main.js`) | **DONE** | Antigravity | 27/27 + 8/8 + 8/8 PASS; Edge E2E verified Island #1 Archive -> Island #2 -> Atlas (`atlasCount: 2`), 0 errors |

---

### Track AH: Round 34 — Soft Island Boundary & Sea-Chart Graticule (`VS Code Claude Code`)
*Focus: Remove the rigid black-and-white alternating boundary box and heavy ink lines; extend a faint 256 m sea-chart grid outward to the visible screen edges and softly feather the island edge into the sea.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AH1** | Remove black/white neatline box + add sea-chart grid (`-4000..WORLD+4000`) & feathered island edge (`render.js`) | **DONE** | VS Code Claude Code (`task-1875`) | 27/27 + 8/8 + 8/8 PASS; Edge verified `0` errors, soft feathered island & extended sea grid |

---

### Track AI: Round 35 — 3D Island Emergence from Sea & Archipelago Worldview (`VS Code Claude Code`)
*Focus: Physically rise the 3D island landform out of the sea on newWorld (`uIslandRise`), clarify Convert All to City (DNA) vs Archive Island & Next, and show connected Archipelago DNA diversity & shipping routes in World Atlas.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AI1** | 3D `uIslandRise` coastal emergence (`render.js`) + connected Archipelago Worldview (`islandArchive.js`, `index.html`, `main.js`, `style.css`) | **DONE** | VS Code Claude Code (`task-1888`) | 27/27 + 8/8 + 8/8 PASS; Edge verified 3D emerging island & 4-island 9/12 DNA Archipelago Atlas, 0 errors |

---

### Track AJ: Round 36 — Top-Down World View & Irregular Raised-Plateau Island (`VS Code Claude Code`)
*Focus: Restore straight top-down initial World View (`-89.5°`, `dist: 7000`) and replace the square outline with an irregular 6-harmonic natural island plateau (`+4.5 m`, no pre-baked hills/rivers).*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AJ1** | Restore `-89.5°` top-down World View (`render.js`, `main.js`) + irregular polar coastline & simple raised plateau (`render.js`) | **DONE** | VS Code Claude Code (`task-1920`) | 27/27 + 8/8 + 8/8 PASS; Edge verified `-89.5°` pitch, `0` console/WebGL errors, irregular coastline |

---

### Track AK: Round 37 — Shared Island Boundary Constraints (`>= 2 Cells` Inland Founding & Coastal Growth Limit) (`VS Code Claude Code`)
*Focus: Share exact `islandSignedDist(seed, x, z)` between `core/terrain.js`, `core/world.js`, `render.js`, and `main.js`; require `>= 512 m` (`2` cells) inland for city founding, bound urban expansion to the island coastline, and highlight the valid founding zone while dragging.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AK1** | `islandSignedDist` (`core/terrain.js`) + `>= 512 m` founding & coastal block clamp (`core/world.js`) + `aCoast` & drag zone highlight (`render.js`, `main.js`) | **DONE** | VS Code Claude Code (`task-1936`) | 27/27 + 8/8 + 8/8 PASS; Edge verified coastal rejection at `(E,4)` & 260-block island-bounded Manhattan, 0 errors |

---

### Track AL: Round 38 — Full-Area Irregular Island Breaking 18×18 Bounds & Full-Viewport Lat/Lon Grid (`VS Code Claude Code`)
*Focus: Expand `islandSignedDist` (`meanR = 2620 m`, `±460 m`) so peninsulas extend organically past `0..4608` without shrinking buildable area, extend the coastal terrain skirt to `[-1400..WORLD+1400]`, and span the 256 m / 768 m lat/lon graticule continuously across the entire viewport.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AL1** | Expanded `islandSignedDist` (`core/terrain.js`) + outer coastal skirt & full-viewport 256m/768m lat/lon grid (`render.js`) | **DONE** | VS Code Claude Code (`task-1968`) | 27/27 + 8/8 + 8/8 PASS; Edge verified peninsulas past `0..4608` & continuous viewport graticule, 0 errors |

---

### Track AM: Round 39 — Natural Coastal Transition, Procedural Harbors & Rhythmic Density Falloff (`VS Code Claude Code`)
*Focus: Convert coastal belt blocks (`48..140 m`) to waterfront parks/promenades, taper building heights/density outward with ~30–40% outer green parks, and generate 4 procedural 3D coastal harbors around the island shoreline.*

| Step | Task Description | Status | Engine | Result |
| :--- | :--- | :---: | :--- | :--- |
| **AM1** | `islandHarbors(seed)` (`core/terrain.js`) + coastal greenbelt & radial density falloff (`core/world.js`, `core/blockGeometry.js`) + 3D harbors & markers (`render.js`, `main.js`) | **DONE** | VS Code Claude Code (`task-1990`) | 27/27 + 8/8 + 8/8 PASS; Edge verified rhythmic skyline tapering to coastal parks & 4 harbors, 0 errors |

---

## 3. Real-time Audit Trail & Step Reports

- **Step A1 Report**:
  - Module created: [experiments/reboot-01/core/cityRegistry.js](../../experiments/reboot-01/core/cityRegistry.js)
  - Cities added: Manhattan, Chicago, Venice, Amsterdam, Paris, Barcelona, Lisbon, Santorini, Tokyo, Kyoto, Fez, Singapore.
  - Automated Node unit tests: 12/12 city configurations valid, 0 link errors.
  - Logged in Obsidian: [FINAL-EXPERIMENT-LOG.md](FINAL-EXPERIMENT-LOG.md#reboot-01-dna--12-city-dna-registry)

- **Step A2 Report**:
  - Engine integration: [core/world.js](../../experiments/reboot-01/core/world.js), [core/plan.js](../../experiments/reboot-01/core/plan.js), [core/blockGeometry.js](../../experiments/reboot-01/core/blockGeometry.js), [main.js](../../experiments/reboot-01/main.js)
  - Quota consumed: **114,334 Codex tokens**
  - Verification: `scripts/verify-reboot-01.mjs` **27/27 PASS** across seed 6202, 6203, 6204 + all 12 cities tested
  - Chrome live capture: [reboot-01-dna-integration-cards-after.png](../assets/screenshots/procedural-mini-world/reboot-01-dna-integration-cards-after.png)
  - Logged in Obsidian: [FINAL-EXPERIMENT-LOG.md](FINAL-EXPERIMENT-LOG.md#reboot-01-dna-integration--12-city-registry-in-the-playable-world)

- **Step A3 & A4 Report (Codex)**:
  - Roofs & Greening: [core/mesh.js](../../experiments/reboot-01/core/mesh.js), [core/blockGeometry.js](../../experiments/reboot-01/core/blockGeometry.js), [scripts/verify-reboot-01.mjs](../../scripts/verify-reboot-01.mjs)
  - Quota consumed: **132,186 Codex tokens** (Step A4)
  - Verification: `scripts/verify-reboot-01.mjs` **27/27 PASS**; mesh build p50 **0.08–0.10 ms**; 4 roof types (`flat`, `gabled`, `mansard`, `eaved`) + per-city 3D trees
  - Logged in Obsidian: [FINAL-EXPERIMENT-LOG.md](FINAL-EXPERIMENT-LOG.md#reboot-01-landscape--step-a4-3d-landscape-and-greening)

- **Step B1–B4 Report (Claude Code — `PLAY-01C`)**:
  - Visualization & UI: [main.js](../../experiments/reboot-01/main.js), [render.js](../../experiments/reboot-01/render.js), [style.css](../../experiments/reboot-01/style.css)
  - Features: 12-city custom card art, `<8ms` frontier hover probe + `quadOutline()`, crisp `1.5px` ink discovery edge + `4m/20m` contours
  - Browser Check (seed `6202`, Manhattan + Venice + Paris): **7/7 checks PASS**, 53 mixed blocks, world hash `435db475`, 0 console/page errors
  - Evidence: [World View](../assets/screenshots/procedural-mini-world/reboot-01-b4-12cards-world.png), [Mixed Frontier](../assets/screenshots/procedural-mini-world/reboot-01-b4-mixed-frontier-probe.png), [City Roofs & Trees](../assets/screenshots/procedural-mini-world/reboot-01-b4-city-roofs-trees.png), [Pocket Explore](../assets/screenshots/procedural-mini-world/reboot-01-b4-pocket-explore.png)
  - Logged in Obsidian: [FINAL-EXPERIMENT-LOG.md](FINAL-EXPERIMENT-LOG.md#play-01c-viz--step-b1b4-12-city-cards-frontier-probe-discovery-edge-and-integrated-browser-evidence)
