# Next Session — Procedural Mini World Hand-off

## Update 2026-11-24 (latest): REBOOT-01 Playable World Prototype (read first)

- **Open:** <http://127.0.0.1:4470/experiments/reboot-01/index.html> (`?seed=`, `?lookahead=0` for cold timing). Scripts (bundled Node `.tools/node-v24.19.0-win-x64/node.exe`): `scripts/verify-reboot-01.mjs`, then `scripts/play-reboot-01-browser.mjs 6202 6203` (dev server on 4470, GPU Chrome; records `experiments/reboot-01/evidence/reboot-01-playthrough.avi`, 31 MB).
- **Architecture:** one shared spatial plan per world (`core/plan.js`, 40 m lattice). A development action commits planned blocks (`core/blockGeometry.js`), and commits freeze their nodes and edges. The worker look-ahead is bounded to 40 blocks. The legacy chunk pipeline is not used.
- **Verified:** Node 27/27, browser 12/12; Chrome = Node hash. Development p95 7 ms cached and 16 ms cold (legacy grow 16 s). Mixed fabric: 28 Manhattan-Venice junctions, 36 blocks bounded by both systems (seed 6202).
- **Note:** `VISION.md`, `ACCEPTANCE.md` and `studio.css` in `experiments/reboot-01/` come from another session and are unused by the page.
- **Read:** entry REBOOT-01 in [FINAL-EXPERIMENT-LOG.md](./FINAL-EXPERIMENT-LOG.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-24: FUSION-01 Eliminate Origin-Owned Generation (read first)

- **Open:** <http://127.0.0.1:4470/experiments/fusion-01/index.html>. Scripts (bundled Node, `--max-old-space-size=8192`): `prepare-fusion-01-world.mjs`, then `evidence-fusion-01.mjs`, then `verify-fusion-01-browser.mjs <geometry folder>`.
- **Rule:** the initiating city only picks the location; `FusionWorld.spatialPolicy` and `fusionNetwork.js` decide the geometry from all origins' absolute influences per position.
- **Verified:** Manhattan- and Venice-initiated (-3, 1) give identical geometry and hash `3dc20350`; five compositions give different networks, blocks and parcels; Node 6/6, browser 3/3.
- **Read:** [FUSION-01 report](./A-City-of-Cities/FUSION-01-REPORT.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-23: CITY-03C Pocket-Scale Urban Morphology Benchmark

- **Open:** <http://127.0.0.1:4470/experiments/city-03c/index.html>. In "History and debug", use "Regenerate pocket here" (camera centre, 110 m) and "Morphology rule overlay"; or open with `?debug=pocket`. Run the scripts with `.tools/node-v24.19.0-win-x64/node.exe --max-old-space-size=8192`, Node benchmark first.
- **Grammar:** one engine between parcels and buildings: street wall, perimeter court, corner, waterfront. A DNA changes only eligibility, priority and spatial parameters; transition regions blend them by the local w. It is committed as an atomic, undoable `pocket` event through the building-override path.
- **Result:** Manhattan core street walls (height kept), Manhattan outer perimeter courts (real courtyards of 6,085 m²), Venice waterfront rows. Venice stays sparse because only 17 % of its block area is parcelled; the next dependency is interior lanes and parcelization.
- **Verified:** Node 8/8, browser 7/7 (GPU, Node = Chrome `ee7cfb71`), production 4/4. PLAY-01B 27/28: only the guard on the CITY-02A/02B hooks.
- **Read:** [verification](./A-City-of-Cities/CITY-03C-VERIFICATION.md) · [benchmark](./A-City-of-Cities/CITY-03C-POCKET-BENCHMARK.md) · [grammar](./A-City-of-Cities/CITY-03C-MORPHOLOGY-GRAMMAR.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-23: CITY-03B Blocked Encounter Corridor

- **Open:** <http://127.0.0.1:4470/experiments/city-03b/index.html>. Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe` (add `--max-old-space-size=8192` for the 03B audit).
- **Root cause:** frontier chunks were refused before generation by DNA terrain rules on latent terrain (no genesis tried), eligible chunks beyond the top four were hidden and could not be grown, and the preferred label was computed apart from the ranking. Network refusals after generation were genuine and stay.
- **Repair:** every frontier chunk has a state (UNKNOWN, TERRAIN_GENESIS_ELIGIBLE, TERRAIN_COMMITTED, URBAN_GROWTH_ELIGIBLE, URBANIZED, BLOCKED_WITH_REASON; TERRAIN_GENERATING / URBANIZING while working); genesis-eligible chunks get the CITY-02D terrain event, then real urban growth, or a terrain-only commit; a corridor planner ranks the frontier and writes the label.
- **Verified:** Node 11/11, browser 5/5 (GPU), production 4/4. PLAY-01B 27/28: only the guard on the CITY-02A/02B hooks. DNA fusion is not claimed.
- **Read:** [verification](./A-City-of-Cities/CITY-03B-VERIFICATION.md) · [root cause](./A-City-of-Cities/CITY-03B-FRONTIER-ROOT-CAUSE.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-23: CITY-03A Urban DNA Co-Growth

- **Open:** <http://127.0.0.1:4470/experiments/city-03a/index.html> (`?debug=dna` or History and debug, "DNA diagnostics"). Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **Unique origins:** one origin per DNA in a new world; used cards are greyed with a "Placed" tag; undo frees them. Legacy duplicate worlds open under their recorded policy (hash unchanged) and convert only through an explicit branch.
- **Encounters:** cities can now grow into the transition (the old chunk-centre DNA refusal, which also refused empty ground, is removed in this world); a refused chunk is no longer suggested again. No generator exception in 50+ traced events; the CITY-02E root cause is still pending verification.
- **Hybrid morphology:** influence 1 - smoothstep(1,024 m, 4,096 m); 298 verified hybrid blocks between Manhattan (-5, 2) and Venice (-1, 0). Seams inside negotiated areas stay refused; the needed planSeam interface is documented.
- **Verified:** Node 13/13 + 4/4, browser 10/10 (GPU), production 4/4. PLAY-01B 27/28: only the guard on the CITY-02A/02B hooks.
- **Read:** [verification](./A-City-of-Cities/CITY-03A-VERIFICATION.md) · [hybrid morphology](./A-City-of-Cities/CITY-03A-HYBRID-MORPHOLOGY.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-22: CITY-02F Direct City Placement and Multi-Scale Exploration

- **Open:** <http://127.0.0.1:4470/experiments/city-02f/index.html>. Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **Founding:** drag a city card onto the map; its ghost stays and can be dragged; double-click the ghost to found the city (no Found button). One double-click is exactly one found event.
- **Views:** World (2D map), City (oblique 3D) and Explore (street-level 3D, W A S D, collision) through the header control or keys 1, 2, 3. City View opens on its own after a founding. Camera movement never changes the world.
- **Fixed:** a failed founding no longer leaves the generated chunk in the session (inherited from CITY-02D).
- **Verified:** Node 8/8, browser 18/18 (GPU), production 5/5. PLAY-01B 27/28: only the guard on the CITY-02A/02B hooks.
- **Read:** [interaction verification](./A-City-of-Cities/CITY-02F-INTERACTION-VERIFICATION.md) · [direct placement](./A-City-of-Cities/CITY-02F-DIRECT-PLACEMENT.md) · [camera modes](./A-City-of-Cities/CITY-02F-CAMERA-MODES.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-22: CITY-02E World Composer UX, City Ghost Placement and Encounter Stability

- **Open:** <http://127.0.0.1:4470/experiments/city-02e/index.html> (`?seed=1009` for another world). Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **New:**
  - City library: data-driven DNA cards with real-geometry thumbnails; drag a card onto the map, or click it and then a chunk;
  - ghost: approximate at once, then "verified", which is the real founding (six signatures equal);
  - minimap (upper right): 16 x 16-chunk study world, viewport, click-to-pan, capacity readouts;
  - History and debug: the last failure with stack, stage, chunk and world hash;
  - encounter states from real flags; FUSED is never reported.
- **Gate A (crash) partial:**
  - "Invalid array length" was not reproduced;
  - recovery is atomic and verified by fault injection;
  - a chunk can be retried once, then it is withdrawn;
  - root cause pending verification: keep the debug record if it happens again.
- **Findings:**
  - geometry signatures differ between Node and Chrome for some networks (last-bit `axisDeg`), so compare within one runtime;
  - the seed field had been hidden by an inherited `form` rule (fixed in CITY-02E only).
- **Verified:** Node 12/12 and 3/3, browser 19/19, production 5/5. PLAY-01B 27/28: only the guard on the CITY-02A/02B hooks.
- **Read:** [UX and regression](./A-City-of-Cities/CITY-02E-UX-AND-REGRESSION.md) · [crash repair](./A-City-of-Cities/CITY-02E-ENCOUNTER-CRASH-REPAIR.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-22: CITY-02D DNA-Driven Terrain Genesis and Continuous Urban Hybridization

- **Open:** <http://127.0.0.1:4470/experiments/city-02d/index.html> (`?debug=dna` for the influence field). Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **D1 passes:**
  - origins are placed anywhere the grid allows (latent water, deep lakes and steep slopes never block);
  - founding commits a versioned terrain event that creates valid land (Venice with canals), validated and reversible;
  - committed terrain is never changed.
- **D2 passes for the transition region:**
  - continuous absolute influence (1 - smoothstep 1,024 to 3,072 m) feeds the PLAY-01E negotiation per street, block, parcel and building;
  - 81 hybrid blocks in c_-4_-2.
- **Residual:** street density still switches at the chunk edge where the base city changes. Proposal: a negotiation-rules parameter and a mixed-DNA seam rule.
- **Verified:** Node 16/16, browser 8/8, production 4/4. PLAY-01B 27/28: only the guard on the CITY-02A/02B hooks.
- **Read:** [verification](./A-City-of-Cities/CITY-02D-VERIFICATION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-22: CITY-02C Grid-Locked City Origins and Convergent Growth

- **Open:** <http://127.0.0.1:4470/experiments/city-02c/index.html>. Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **Grid:**
  - the map grid is the 1,024 m growth-chunk grid; origins snap to chunk centres;
  - forbidden chunks (5 x 5, plus the 4,096 m different-DNA ring) are tinted and come from the same function as the commit.
- **Origins:** planted origins can be dragged (Esc cancels; invalid drops change nothing); founded origins never move, and Branch plan re-plans them.
- **Growth:** translucent candidate chunks; the preferred one makes the most progress toward the nearest unencountered origin; every candidate stays clickable.
- **Verified:** Node 17/17, browser 19/19, production 4/4. PLAY-01B 27/28: only the guard on the CITY-02A/02B hooks.
- **Limits:**
  - one founded city per DNA;
  - no growth into the other DNA's influence;
  - no fusion.
- **Read:** [verification](./A-City-of-Cities/CITY-02C-INTERACTION-VERIFICATION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-22: CITY-02B Orthogonal Seed World and Guided Growth

- **Open:** <http://127.0.0.1:4470/experiments/city-02b/index.html>. Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **World:**
  - the world is unknown until generated, with no terrain preview;
  - generated cells are full rectangles on a quiet grid;
  - Manhattan grids are fixed to world north (`withCanonicalGrid`, opt-in).
- **Origins:**
  - different DNAs 4,096 m apart, same DNA 3,072 m;
  - states PLANTED, ESTABLISHING, ESTABLISHED, APPROACHING_ENCOUNTER, ENCOUNTER_ELIGIBLE are measured from geometry.
- **Guided growth:** select a city, then click one of at most 4 chevrons (eligible regions of the real evaluator). Touch and Pull are unchanged.
- **Verified:** Node 14/14, browser 15/15, production 3/3. PLAY-01B 27/28: the byte-identity guard flags the two opt-in shared hooks and needs review.
- **Limits:**
  - same-DNA cities blocked;
  - 1,024 m growth steps;
  - no adaptive Manhattan connector observed;
  - no fusion.
- **Read:** [verification](./A-City-of-Cities/CITY-02B-VERIFICATION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-22: CITY-02A Ocean Seed Germination

- **Open:** <http://127.0.0.1:4470/experiments/city-02a/index.html>. Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **Flow:**
  - the world starts as ocean;
  - plant Manhattan and Venice seeds (4,096 m apart);
  - per seed: Raise land (a Terrain Genesis event), Found city, Expand;
  - the Grow tool allows Touch and Pull; Undo re-executes the history.
- **Shared change to review:** `withContinuousTerrain` in `growing-world/WorldGrowthController.js` (opt-in, default unchanged). The PLAY-01B byte-identity guard flags it (27/28).
- **Verified:** Node 17/17, browser 9/9, production 3/3. Hash `d584373f` is equal across Node, replay, browser and built page.
- **Limits:**
  - two DNAs only (the 3-seed target is blocked by DNA-keyed cities);
  - 1,024 m growth steps;
  - no encounter or fusion yet.
- **Read:** [report](./A-City-of-Cities/CITY-02A-OCEAN-SEED-GERMINATION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-22: CITY-01 Multi-Origin World Composer

- **Open:** <http://127.0.0.1:4470/experiments/city-01/index.html>. Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **Setup:**
  - place Manhattan and Venice on the shared terrain map;
  - 4,096 m minimum separation (Euclidean), dry land, a buildable founding region, room to grow, waterfront for Venice;
  - invalid placements show their reason;
  - then Generate World.
- **Growth:** a deterministic scheduler emits ordinary pull events (establish, approach, meet), so Undo and replay are unchanged. Pause allows Touch and Pull.
- **Encounter:** read-only levels from influence overlap to verified road connection (recorded cross-city join plus a core-to-core path). The meeting region uses PLAY-01E negotiation-v2.
- **Verified:** Node 23/23, browser 14/14, production 4/4, PLAY-01B 28/28. Hashes: A `6b657cc9` (browser = Node = built page); diagonal `8a69fafe`.
- **Limits:**
  - mixed-DNA seam healing still refused (straight far edge of the meeting region);
  - 1,024 m growth steps;
  - terrain separation untested;
  - two DNAs only.
- **Read:** [composer](./A-City-of-Cities/CITY-01-WORLD-COMPOSER.md) · [growth](./A-City-of-Cities/CITY-01-MULTI-ORIGIN-GROWTH.md) · [encounter](./A-City-of-Cities/CITY-01-ENCOUNTER-RULES.md) · [verification](./A-City-of-Cities/CITY-01-ARCHITECTURAL-VERIFICATION.md) · [performance](./A-City-of-Cities/CITY-01-PERFORMANCE-AND-REGRESSION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-21: PLAY-01E Cartographic World Interface and Genuine DNA Negotiation

- **Open:** <http://127.0.0.1:4470/experiments/play-01e/index.html>. Run its scripts with `.tools/node-v24.19.0-win-x64/node.exe`.
- **Map:**
  - loaded cells show complete rectangular terrain on a cool neutral background, with no masks or cutouts;
  - graticule in projected metres (E = x, N = -z), compass, dynamic scale bar, cursor readout, Seed and DNA;
  - cell lines appear only in `?debug=cells`.
- **Negotiation-v2:**
  - every Manhattan street is kept;
  - Venice enters as lanes that subdivide grid blocks (100 → 40 m spacing with influence), finer lots and lower buildings, plus waterfront streets only along the real river;
  - `c_-3_1`: 96 lanes, 26 waterfront streets, 16 junctions; 176 of 200 blocks are hybrid;
  - `?debug=dna` shows provenance; `compare.html` shows A/B/C.
- **Verified:** Node 15/15, browser 17/17, production 5/5, PLAY-01B 28/28. Hashes `fc2ad39d` and `051b3c81`; browser `373164d5` replays exactly.
- **Limits:**
  - seam to the Venice core still refused;
  - one encounter only;
  - orthogonal lanes;
  - one 120 ms stall at region presentation.
- **Read:** [map](./A-City-of-Cities/PLAY-01E-CARTOGRAPHIC-INTERFACE.md) · [negotiation](./A-City-of-Cities/PLAY-01E-DNA-NEGOTIATION.md) · [verification](./A-City-of-Cities/PLAY-01E-SPATIAL-VERIFICATION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-21: PLAY-01D Organic Discovery Frontier and Evolutionary DNA Transition

- **Open:** <http://127.0.0.1:4470/experiments/play-01d/index.html>. Start with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4470 --strictPort`. Run the PLAY-01D scripts with `.tools/node-v24.19.0-win-x64/node.exe`, because system Node 24.20 hit a V8 JIT crash.
- **Frontier:**
  - what the city knows now follows committed streets, buildings and surveys, not region squares;
  - computed-but-unknown data stays slate and is shown in `?debug=cells`;
  - edge pixels near cell perimeters fall from 100 % to 47 %.
- **Transition:**
  - survey east of Manhattan, then pull south into `c_-3_1`;
  - the Manhattan grid negotiates with Venice streets on the same terrain: 47 kept, 107 yielded, 51 adopted, 6 junctions, 1 access spine, 15 transitional blocks;
  - parcel and building numbers blend per position;
  - `?debug=dna` shows the influence field and provenance; `compare.html` shows pure Manhattan, pure Venice and the transition side by side.
- **Verified:** Node 15/15, browser 15/15, production 5/5, PLAY-01B 28/28. Hashes `bafc9037` and `67754737`; the browser history replays exactly.
- **Limits:**
  - mixed-DNA seam healing is still refused;
  - only one encounter is verified;
  - the strongest-Venice end is sparse (the Venice policy leaves large unsubdivided blocks on dry terrain);
  - the edge veils up to 150 m of computed fabric.
- **Read:** [frontier](./A-City-of-Cities/PLAY-01D-DISCOVERY-FRONTIER.md) · [transition](./A-City-of-Cities/PLAY-01D-DNA-TRANSITION.md) · [evidence](./A-City-of-Cities/PLAY-01D-SPATIAL-EVIDENCE.md) · [verification](./A-City-of-Cities/PLAY-01D-VERIFICATION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-21: PLAY-01C Growth Frontier and Discovery Visualization

- **Open:** <http://127.0.0.1:4470/experiments/play-01c/index.html>. Start with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4470 --strictPort`. PLAY-01B is unchanged at its own route.
- **What changed:** presentation only, on top of the PLAY-01B worker:
  - unexplored space is cool slate, with a soft, irregular world-space edge drawn inside committed data;
  - revealed terrain keeps its warm raster, and established buildings are blue-grey;
  - vacant legal lots beside built fabric form a faint warm frontier;
  - hover shows the real 120 m solver reach and the next lot (dashed = provisional);
  - a survey lifts the fog with a 1.6 s front, then plays the GROWTH-02A stages;
  - refusals show a brief label at the place.
- **Verified:** browser 26/26, production 4/4, PLAY-01B Node 28/28. Hashes `b443edf9` and `45b6f659` (after one survey) are identical to PLAY-01B. Construction frames p50 7 ms against 76 ms in PLAY-01B.
- **Limits:**
  - the edge band veils real data within about 42 m;
  - discovery is still 1,024 m regions;
  - a third of vacant lots are refused by the generator and leave the frontier only after a refusal;
  - devices, memory and human acceptance are Pending verification.
- **Read:** [visual language](./A-City-of-Cities/PLAY-01C-VISUAL-LANGUAGE.md) · [frontier implementation](./A-City-of-Cities/PLAY-01C-FRONTIER-IMPLEMENTATION.md) · [visual verification](./A-City-of-Cities/PLAY-01C-VISUAL-VERIFICATION.md).
- **Next:** human review. Not committed, pushed, merged or deployed.

## Update 2026-11-19: PLAY-01B Responsive Growth and Multi-City Discovery

- **Open:** <http://127.0.0.1:4460/experiments/play-01b/index.html>. Start with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4460 --strictPort`. The previous PLAY-01A route remains unchanged.
- **Interaction:** same legal-parcel solver, 120 ms hold activation or 6 px movement, 90 ms scheduling, 120 m influence cursor. A real hold commits across both city owners. Gesture Undo and artifact-only Replay/Skip remain exact.
- **Discovery:** default 6202 has Manhattan and Venice in the same WorldContext, with actual Venice canals and narrower/lower waterfront buildings. Discover Venice moves the camera. Off-centre world-space sources and immutable recipe data are recorded. Inter-city road integration is visibly NOT INTEGRATED; incompatible seams are refused.
- **Switching:** persistent worker, worker-prepared OffscreenCanvas layers, yielding main spatial indexing, atomic latest-only activation, three retained world instances. Old world stays visible and navigable. Controlled single-city cold 1009 switch 6172 ms; cached return 6202 109 ms (application timing 7.7 ms); no measured switch-phase main long tasks. Baseline also had no long tasks; severe user-device stalls were not reproduced. Default two-core generation still takes seconds.
- **Verified:** Node 28/28, browser 22/22, finish 4/4, production 4/4; real four-event browser history replays exactly to `5502e479`. All 280 pre-existing experiment/exhibition sources are byte-identical to the task baseline; old A initial hash `3af591d0` retained. Build passes with existing bundle-size warnings.
- **Evidence:** three runtime PNGs with identical-scale before/after comparison, a playable real 17-frame browser recording, raw morphology counterfactuals and native network graphs. Portable network identity excludes only derived floating math metadata; every actual node/edge point remains unchanged.
- **Not passed:** cross-city road graph integration and removal of 1024 m terrain-generation ownership. Core DNA is not retroactively blended. Physical devices, whole-browser memory, long-session stability, human acceptance and generic Taste certification remain Pending verification (`GATE: ERROR` inherited; no rerun per skill).
- **Read:** [performance](./A-City-of-Cities/PLAY-01B-PERFORMANCE.md), [continuous interaction and recording](./A-City-of-Cities/PLAY-01B-CONTINUOUS-INTERACTION.md), [multi-DNA geometry](./A-City-of-Cities/PLAY-01B-MULTI-DNA-VERTICAL-SLICE.md), [verification and exact file scope](./A-City-of-Cities/PLAY-01B-VERIFICATION.md).
- **Final documentation check:** 194 Markdown files checked; no broken local links or image targets.
- **Next:** human review of this bounded slice. No downstream milestone, dependency installation, commit, push, merge or deployment.

## Update 2026-11-19: PLAY-01A Continuous Growth and World Configuration

- **Open:** <http://127.0.0.1:4450/experiments/play-01a/index.html>. Start with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4450 --strictPort`.
- **Touch:** click a legally accessed parcel. The actual existing building generator produces one-parcel infill or one additional floor. Other object identities and upstream geometry are retained.
- **Pull:** hold 220 ms or move 6 px while pressed. The same solver continues to commit independent parcels without release. One executing transaction + one replaceable pending intention; release drops unstarted work. Limits: 24 commits per gesture, 64 gestures per world.
- **World setup:** compact World settings; Seed and Origin DNA are independent drafts. Manhattan and Venice are verified on seeds 6202 and 1009. Create a separate immutable instance; up to three worlds retained in session memory, with exact return and histories. Fourth creation is refused. Export histories before reload; no persistent storage or UI import.
- **Ordinary-region support:** additive `WorldContext.buildingRulesV1` exposes the real Local DNA building chain. Region and seam owners both reproduce before changing geometry. Seam history conflicts are refused explicitly.
- **World reveal:** clicking an eligible unrevealed frontier uses the existing generator for one 1,024 m region. It takes seconds and is labelled separately; committed terrain is not transformed. Legacy large-scale directional growth remains at its original route as a separate session.
- **Verified:** Node **37/37**, real browser **25/25**, exact replay of a real five-event browser history to `1982727e`, production build, 190 Markdown link checks. The old G02B east hash remains `460bc90f`; all protected source hashes outside four documented integration files are unchanged.
- **Measured:** dedicated fresh process initialized in 7.22 s; local transactions 4.90–17.24 ms. Browser local worker transactions 3.3–8.8 ms; first visible committed change 4.5–97.8 ms; frame p95 13.9 ms. Real frontier reveal worker request 6.09 s. Measurements are headless/single-run observations, not engagement or real-device claims.
- **Open:** human playability review, whole-browser/worker memory, real devices; Taste gate could not walk the application and timed out (`GATE: ERROR`), separate project-specific browser checks passed. No downstream milestone, commit, push, merge or deployment.
- **Read:** [architecture](./A-City-of-Cities/PLAY-01A-INTERACTION-ARCHITECTURE.md) · [Seed and DNA](./A-City-of-Cities/PLAY-01A-WORLD-SEED-AND-DNA.md) · [tests, screenshots and exact modified-file list](./A-City-of-Cities/PLAY-01A-PLAYABILITY-TESTS.md).

## Update 2026-11-18: GROWTH-02B Contextual Morphology

- **Continued existing work:** retained the G02B context model, block grammar, growth/owner integration, construction playback and DNA assessment.
- **Completed gap:** actual-footprint courtyard validation. Eleven dimension-eligible candidates failed realised enclosure and now explicitly fall back to street walls. Across seeds 6202, 1009, 4242 and 777, all 317 retained perimeter blocks have clear court width ≥14 m under the documented 0.5 m raster / 5 m opening-tolerance method.
- **Evidence:** [spatial evidence](./A-City-of-Cities/GROWTH-02B-SPATIAL-EVIDENCE.md), [verification and reproduction commands](./A-City-of-Cities/GROWTH-02B-VERIFICATION.md), [grammar](./A-City-of-Cities/GROWTH-02B-MORPHOLOGY-GRAMMAR.md), [DNA compatibility assessment](./A-City-of-Cities/GROWTH-03-DNA-COMPATIBILITY-NOTES.md).
- **Page:** `/experiments/directional-growth/index.html` defaults to `g02b`; `?geometry=g02a` preserves the previous scene; `?debug=morphology` shows rule provenance. No new controls.
- **Controlled case:** seed 6202, Manhattan, G01B + G02B, east drag (-4096, 0) to (-2048, 0), hash `460bc90f`. [Raw case geometry](../../experiments/directional-growth/evidence/growth-02b-case-geometry.json) includes before/after footprints, parcel polygons and generated heights.
- **Limits:** courts retain existing parcel gaps; waterfront adaptation D is not implemented; growth-region intensify and mixed Local DNA chains remain explicitly unsupported. Node event overhead is +2.3–9.3 s; browser measurements are in the verification record.
- **Next:** human spatial review. No GROWTH-03 implementation. Not committed, pushed, merged or deployed.
- **Final checks:** 21 / 21; production build passed; animation on/off world hashes and settled pixels identical; legacy battery and protected module hashes unchanged. Browser worker mean 10.5 → 16.1 s; 0 generating-phase main-thread long tasks. Existing narrow-screen overlap and missing automatic reduced-motion handling are recorded in verification.

## Update 2026-11-18: GROWTH-02A Grid Fidelity and Construction Sequence

- **Roads:**
  - every grid segment lies on its grid family (0.000°);
  - the visible skew was a legitimate 88.8° water-derived axis;
  - opt-in `geometryPolicy: 'g02a'` (page default) snaps such an axis to the frame when it is within 3° (`withGridPolicy` in `NetworkGenerator.js`).
- **Construction sequence (page only):**
  - each committed region plays terrain → roads → blocks → parcels → footprints → 3D extrusion from its real artifacts while the worker continues;
  - seams animate only their completed blocks;
  - no land-use stage (no program data);
  - controls: Construction, Skip, Replay.
- **Settled picture:** identical with the sequence on and off.
- **Run:** see [GROWTH-02A-VERIFICATION.md](./A-City-of-Cities/GROWTH-02A-VERIFICATION.md) (18 / 18).
- **Reports:** [GROWTH-02A-ROAD-GEOMETRY.md](./A-City-of-Cities/GROWTH-02A-ROAD-GEOMETRY.md) · [GROWTH-02A-CONSTRUCTION-SEQUENCE.md](./A-City-of-Cities/GROWTH-02A-CONSTRUCTION-SEQUENCE.md).
- **Not committed, not deployed.** GROWTH-02B not started.

## Update 2026-11-18: GROWTH-01E Seam Performance and Composable Regeneration

- **Policy:** `geometryPolicy: 'g01e'` (page default) gives the same geometry as G01D.
- **Seam cost:**
  - cold: +3.4 s per east event instead of +16 s;
  - warm (replay or redo in the same worker): 0 s.
- **How:**
  - a reproduction gate on the replaced fragments only;
  - parcels for the completed blocks only (opt-in `onlyBlockIds` in `ParcelGenerator.js`);
  - bounded caches keyed by every input.
- **Building-only regeneration now works on seam-owned blocks** and on regions with seams (owner-based, one override map, atomic events).
- **Reverse order** (regenerate, then grow a neighbour): the seam is refused explicitly.
- **Run:** see [GROWTH-01E-VERIFICATION.md](./A-City-of-Cities/GROWTH-01E-VERIFICATION.md) (20 / 20).
- **Reports:** [GROWTH-01E-PERFORMANCE.md](./A-City-of-Cities/GROWTH-01E-PERFORMANCE.md) · [GROWTH-01E-REGENERATION-COMPATIBILITY.md](./A-City-of-Cities/GROWTH-01E-REGENERATION-COMPATIBILITY.md).
- **Not committed, not deployed.** GROWTH-02 not started.

## Update 2026-11-18: GROWTH-01D Cross-Region Block Completion

- **What changed:** with `geometryPolicy: 'g01d'` (page default), when both regions of a shared edge are committed, every block the edge cuts is rebuilt from both regions' real terrain and roads. `experiments/directional-growth/seamHealing.js` does this with the existing generators, on a seam-centred window. Only the fragments' parcels and buildings are replaced, inside the same growth event, atomically.
- **Safety rules:**
  - a reproduction gate (each region must be reproduced exactly through public generators);
  - corner blocks and real boundaries are not stitched;
  - no shared module was changed.
- **Result:**
  - 17 seams healed across seeds 6202, 1009 and 4242;
  - 20,210 m² of G01C reserve strips became lots;
  - 0 changes outside the completed blocks;
  - undo and replay exact.
- **Open:**
  - mixed Local DNA seams are refused (trait rule not public);
  - blocks spanning three regions are not completed;
  - the event takes 11 → 25 s.
- **Run:** see [GROWTH-01D-REGRESSION.md](./A-City-of-Cities/GROWTH-01D-REGRESSION.md) (21 / 21).
- **Reports:** [GROWTH-01D-SEAM-HEALING.md](./A-City-of-Cities/GROWTH-01D-SEAM-HEALING.md) · [GROWTH-01D-GEOMETRY-EVIDENCE.md](./A-City-of-Cities/GROWTH-01D-GEOMETRY-EVIDENCE.md).
- **Not committed, not deployed.** GROWTH-02 not started.

## Update 2026-11-18: GROWTH-01C Cross-Region Geometry Alignment

- **Finding:** streets are aligned across regions:
  - one world grid phase and axis;
  - paired ports at 0.0 m and 0.0°, measured on 3 seeds;
  - streets that stop at seams are ended by terrain rules (0 missing continuations).
- **The real seam defect:** per-region clipping produced 7–8 m deep lots along region edges.
- **Change:** opt-in G01C geometry policy in `seed-terrain/ParcelGenerator.js`. Such lots stay reserve; deeper boundary lots are flagged provisional. `GrowthSession` `geometryPolicy: 'g01c'` is the page default; `?geometry=legacy` restores G01B.
- **Run:** see [GROWTH-01C-VERIFICATION.md](./A-City-of-Cities/GROWTH-01C-VERIFICATION.md) (18 / 18).
- **Reports:** [GROWTH-01C-GEOMETRY-ALIGNMENT.md](./A-City-of-Cities/GROWTH-01C-GEOMETRY-ALIGNMENT.md) · [GROWTH-01C-REMAINING-MORPHOLOGY.md](./A-City-of-Cities/GROWTH-01C-REMAINING-MORPHOLOGY.md).
- **Not committed, not deployed.** GROWTH-02 not started. Proposed but unapproved: cross-region block completion and the `BuildingGenerator` envelope.

## Update 2026-11-18: GROWTH-01B Network Integrity and Connection Repair

- **What changed:** versioned opt-in policies in `NetworkIntegrity.js` (land traversal across shared edges) and `seed-terrain/TunnelPlanner.js`:
  - consistent link length;
  - a bounded land route around water;
  - links anchored at true contacts;
  - a retry never removes a piece.
- **Defaults:** unchanged for every other experiment. GROWTH sessions opt in with `networkPolicy: 'g01b'` (the page default; `?network=legacy` = GROWTH-01).
- **Result:**
  - east now grows `c_-2_0` with three real links;
  - north `c_-4_-2` is accepted with geographic isolation;
  - the origin keeps 41 orphaned lots (not regenerated).
- **Run:** see [GROWTH-01B-REGRESSION-RESULTS.md](./A-City-of-Cities/GROWTH-01B-REGRESSION-RESULTS.md) (18 / 18).
- **Reports:** [GROWTH-01B-NETWORK-REPAIR.md](./A-City-of-Cities/GROWTH-01B-NETWORK-REPAIR.md) · [GROWTH-01B-ORIGIN-BASELINE.md](./A-City-of-Cities/GROWTH-01B-ORIGIN-BASELINE.md).
- **Not committed, not deployed.** GROWTH-02 not started; `BuildingGenerator` envelope not approved.

## Update 2026-11-17: GROWTH-01A Geometry and Network Audit

- **What it found:**
  - The east refusal is a real disconnection, caused by gaps in the generator link pass: the 150–200 m band and the straight-line water skip.
  - The north refusal is a misclassification by the integrity gate's edge rule.
  - Ports and tolerances are correct.
  - The "disconnected rectangles" are valid geometry from per-lot setbacks. No street-wall, party-wall, perimeter-block, corner or waterfront rule exists.
  - The waterfront "clipping" was a 4 m water-drawing artifact.
- **Changed (isolated):**
  - the GROWTH-01 page draws water from the generator shoreline;
  - a temporary `?debug=network` layer (components, unmatched ports, refused pieces);
  - no shared module changed.
- **Run:** `node scripts/diagnose-growth-01a.mjs`, `node scripts/measure-growth-01a-geometry.mjs`, `npm run build`, `node scripts/verify-growth-01a.mjs`.
- **Proposed, needs approval (shared modules):**
  - the gate edge-rule correction;
  - the generator link-pass changes;
  - the GROWTH-02 envelope hook.
- **Reports:** [GROWTH-01A-GEOMETRY-AUDIT.md](./A-City-of-Cities/GROWTH-01A-GEOMETRY-AUDIT.md) · [GROWTH-01A-NETWORK-FAILURES.md](./A-City-of-Cities/GROWTH-01A-NETWORK-FAILURES.md) · [GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md](./A-City-of-Cities/GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md).
- **Not committed, not deployed.** GROWTH-02 not started.

## Update 2026-11-17: GROWTH-01 Directional Urban Growth

- **Open:** `npm run dev` → `/experiments/directional-growth/index.html` (or `npm run build && npm run preview` → `http://localhost:4173/experiments/directional-growth/index.html`).
- **What it is:** one left-drag is a growth intention. The existing growing world (EXPLORE-01 session, unchanged generators, integrity gate, seams) decides which regions actually grow, branch or are refused. A drag inside the city regenerates only the buildings of the origin region (HYBRID-06 density rule). Undo is exact.
- **Run:** `npm run build`, then `node scripts/verify-growth-01.mjs` (about 10 minutes, 15 / 15).
- **Known limits:**
  - 1,024 m regions; 7–10 s per event (progressive, the page stays responsive);
  - the integrity rule stops eastward growth after one region;
  - building regeneration in the origin region only;
  - everything near this origin is Manhattan DNA.
- **Reports:** [GROWTH-01-IMPLEMENTATION.md](./A-City-of-Cities/GROWTH-01-IMPLEMENTATION.md) · [GROWTH-01-VERIFICATION.md](./A-City-of-Cities/GROWTH-01-VERIFICATION.md) · [GROWTH-01-NEXT-STEPS.md](./A-City-of-Cities/GROWTH-01-NEXT-STEPS.md).
- **Not committed, not deployed.** Next: human review and a play-test. GROWTH-02 not started.

## Update 2026-11-17: LAB-01C First-Time User Test

- **Ready:** [LAB-01C-USER-TEST-PROTOCOL.md](./A-City-of-Cities/LAB-01C-USER-TEST-PROTOCOL.md) (5-minute script, tasks A N-E > S-E, B N-C > S-C, C N-W > S-C, hint ladder, separate readings for comprehension, interaction and engagement) and [LAB-01C-OBSERVATION-TEMPLATE.md](./A-City-of-Cities/LAB-01C-OBSERVATION-TEMPLATE.md).
- **To do:** run three sessions with first-time visitors on the LAB-01B page (reload before each), fill the template, then apply protocol section 8 to choose LAB-02.
- **No results yet.** Nothing simulated. Not committed, not deployed. LAB-02 not started.

## Update 2026-11-16: LAB-01B Which Trips Does the Bridge Serve?

- **Open:** `npm run dev` → `/experiments/urban-futures-lab/index.html` (not linked from the exhibition).
- **What it is:** a read-only page over the six recorded LAB-01A cities and the 60 recorded LAB-01A.1 routes.
  - Pick a north and a south point, switch None / P1 / P2, and see the real route on the generated map.
  - A 3 × 3 matrix (P1 − P2, registered tolerance) and geometric change against the matching no-crossing city.
  - A persistent "Not measured" list. Nothing is regenerated.
- **Findings shown:** P1 shorter 1 trip, P2 shorter 3, no meaningful difference 3, neither added crossing used 2; the historical pair shows 2.0 m.
- **Run:**
  - `node scripts/export-lab-01b.mjs` (data; refuses unless the cities equal LAB-01A);
  - `npm run build`;
  - `node scripts/verify-lab-01b.mjs` (15 / 15).
- **Changed outside the new folder:** one build input in `vite.config.js`.
- **Reports:** [LAB-01B-INTERACTIVE-EXPERIMENT.md](./A-City-of-Cities/LAB-01B-INTERACTIVE-EXPERIMENT.md) · [LAB-01B-VERIFICATION.md](./A-City-of-Cities/LAB-01B-VERIFICATION.md).
- **Not committed, not deployed.**
- **Next:** a short session with 3 first-time users. LAB-02 not started.

## Update 2026-11-16: LAB-01A.1 Research Correction & O/D Protocol

- **Question now:** *Who is the bridge for?* The waterfront-conflict claim (P2 re-cuts the programmed south quay) is withdrawn. The lots only received new parcel ids. Corrected in the exhibition, FINAL-01 section 4, FINAL-02 QA, CONCEPT-01 and the log.
- **O/D protocol:** 6 registered anchors (thirds of K1, ±30 m), 9 pairs + the historical pair. P1 is shorter for 1 pair, P2 for 3, and 5 show no meaningful difference. Geometry against no bridge: P1 changes 1 lot + 2 buildings, P2 none; programmed land touched: 0 m².
- **Run:** `node scripts/run-lab-01a.mjs` (six states), then `node scripts/run-lab-01a1-od.mjs` (routes; reads the LAB-01A matrix). Both reproduce exactly.
- **Verification:** FINAL-01 QA 8/8, FINAL-02 QA 6/6 (check I1 strengthened), build passes, 95 protected files unchanged.
- **Reports:** [LAB-01A1-RESEARCH-CORRECTION.md](./A-City-of-Cities/LAB-01A1-RESEARCH-CORRECTION.md) · [LAB-01A1-OD-PROTOCOL.md](./A-City-of-Cities/LAB-01A1-OD-PROTOCOL.md) · [LAB-01A-CONTROLLED-EXPERIMENT.md](./A-City-of-Cities/LAB-01A-CONTROLLED-EXPERIMENT.md).
- **Paused:** FINAL-02 publication; growing world (DIRECTION-00 / EXPLORE-01).
- **Not committed, not deployed.**
- **Next:** human review; then LAB-01B (anchor picker over the 60 recorded routes). Not started.

## Update 2026-11-16: FINAL-02 Production QA & Preview Readiness

- **Verdict:** PASS. Production build tested under the real Firebase Hosting rules (`firebase serve`, local, nothing published): 6 of 6 checks.
- **Fixed:** exhibition deep links (`#compare`) open at their chapter.
- **Verification:** `scripts/verify-final-02.mjs` 6 of 6; regressions final-01 8/8, HYBRID-12 6/6 (first run: Node exited with a segmentation fault after checks A and B passed; a rerun alone passed 6/6), HYBRID-11 9/9, HYBRID-10 10/10, HYBRID-09 14/14; build passes; 95 protected files unchanged.
- **Reports:** [FINAL-02-EXHIBITION-QA.md](./A-City-of-Cities/FINAL-02-EXHIBITION-QA.md) · [FINAL-02-PREVIEW-DEPLOYMENT-PLAN.md](./A-City-of-Cities/FINAL-02-PREVIEW-DEPLOYMENT-PLAN.md).
- **Proposed (not executed):** `npm run build` then `npx firebase hosting:channel:deploy exhibition-preview --expires 7d --project gameeeee-zc626`.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-02/`.
- **Not committed, not deployed.**
- **Next:** human review. FINAL-03 is not started.

## Update 2026-11-16: FINAL-01 Interactive Architectural Exhibition

- **Open:**
  - `npm run dev` → `/exhibition/index.html`;
  - or `npm run build && npm run preview` → `http://localhost:4173/exhibition/index.html`.

  The landing page links to it ("Exhibition").
- **Exhibition:** 01 Explore the Research (hypothesis, the two rule systems, three levels of evidence, the 83-building analysis 32 / 25 / 26, not a new typology) · 02 Design Your City (Start designing / Open the final design F / Walk through the design story) · 03 Compare the Outcomes (infrastructure, DNA, program, final design; same-camera screenshots, verified metrics) · Limits.
- **Sandbox entry points:** `?from=exhibition`, `&load=final` (generates the exported F), `&present=1`; Exhibition links back.
- **Fixed:** Presentation's first-comparison stall; all stage pairs are precomputed in the consequences worker (first comparison 8–15 ms, was 0.7–1.1 s).
- **Decision recorded:** F keeps P1. P2 is 2 m shorter but re-cuts the programmed south quay. **CORRECTED by LAB-01A / LAB-01A.1:** the re-cut was a parcel-id change, not a geometric one; F still keeps P1 as designed.
- **Verification:** `scripts/verify-final-01.mjs` 8 of 8 (dev and production build); all 17 HYBRID suites pass; build passes; 95 protected files unchanged.
- **Reports:** [FINAL-01-INTERACTIVE-EXHIBITION.md](./A-City-of-Cities/FINAL-01-INTERACTIVE-EXHIBITION.md) · [FINAL-01-DEPLOYMENT-READINESS.md](./A-City-of-Cities/FINAL-01-DEPLOYMENT-READINESS.md).
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-01/`.
- **Not committed, not deployed.** Deployment (an isolated preview channel first) needs explicit approval.
- **Next:** FINAL-02 (done, see above).

## Update 2026-11-16: HYBRID-12 Architectural Research & Final Validation

- **Research:** [HYBRID-12-ARCHITECTURAL-RESEARCH.md](./A-City-of-Cities/HYBRID-12-ARCHITECTURAL-RESEARCH.md) · evidence: [HYBRID-12-EVIDENCE-INDEX.md](./A-City-of-Cities/HYBRID-12-EVIDENCE-INDEX.md).
- **Experiments (seed 6202, all generated, browser = Node):**
  - Infrastructure: P1 / P2 shorten O → D from 398.7 to 126.4 / 124.4 m with 14.5 / 15.0 m spans.
  - DNA: in the mixed area 39 % patchwork, 30 % blended-rule buildings, 31 % neighbour-changed buildings.
  - Program: 12 → 16 → 0 buildings, 2,210 m² commons in 2 separate groups.
- **Final design F:** `experiments/hybrid-dual-mobility/evidence/hybrid-12/final-design.json` (reproduces identically; Load State it in the page).
- **Conclusion:** the hypothesis is supported in a qualified form. Hybridization lies in building / lot rules at the DNA transitions; network, blocks, orientation and waterfront are inherited.
- **Fix:** the HYBRID-09 consequence analysis now runs in `consequencesWorker.js`; HYBRID-03 previews are back to 13–18 ms (they had regressed to 177–275 ms).
- **Known:** the baseline network signature differs browser / Node because `Math.atan2(80, -124)` differs by one unit in the last place (edge `axisDeg`, signature-only); a decision is pending. Presentation's first-comparison stall is still on the main thread.
- **Verification:** `scripts/verify-hybrid-12.mjs` 6 of 6; all 16 regression suites pass; build passes; 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-16-pre-HYBRID-12/`.
- **Not committed, not deployed.**
- **Next:** FINAL-01 (done, see above).

## Update 2026-11-15: HYBRID-11 Interactive Design Showcase

- **Run:** `/experiments/hybrid-dual-mobility/index.html` → "Presentation mode" (under the title).
  - Five real stages: A original → B canal K1 → C crossing C2 → D DNA + density → E Waterfront Commons.
  - For each: intention, intervention, measured consequence and final metrics.
  - Comparison with any other stage (2D overlay, 3D colouring, direct / secondary / unexpected); 2D Plan / 3D Massing / 2D | 3D; six camera presets; Export view (1920 × 1080 PNG + metrics JSON).
  - "Back to the design editor" restores everything (draft, mode, view, scenarios).
- **Verification:** `scripts/verify-hybrid-11.mjs` 9 of 9 (stages reproduced in Node); regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18 (first run 17/18: B7 canal preview 216 ms over its 200 ms limit while diagnostic probes ran in parallel; rerun alone 18/18 at 188 ms), 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14, 10 10/10); 95 protected files unchanged.
- **Known:**
  - The browser worker's plain-baseline network signature (48E935B5) differs from Node's (83597867), with identical geometry. It is pre-existing and the cause is open.
  - The first view of a new comparison pair stalls about 0.7–1.1 s. Recommended next fix: move the difference / consequence computation to the worker.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-11/`.
- **Report:** [HYBRID-11-INTERACTIVE-DESIGN-SHOWCASE.md](./A-City-of-Cities/HYBRID-11-INTERACTIVE-DESIGN-SHOWCASE.md).
- **Not committed, not deployed.**
- **Next:** HYBRID-12 (done, see above).

## Update 2026-11-15: HYBRID-10 Desktop Spatial Visualization

- **Run:** `/experiments/hybrid-dual-mobility/index.html` → **View: 2D Plan | 3D Massing** (workspace panel).
  - **2D Plan** is still the only editor.
  - **3D Massing** shows the same generated city (or, in Compare, the shown scenario against its reference: green new, amber new height, red ghosts removed) with orbit / pan / zoom, Reset view, Fit study area, Fit full cell, and colour by zone / height / DNA weight / land use.
- **Data:** real footprints, heights, ground levels, terrain, river level and water outlines; roads draped and bridge decks inferred (labelled); the K1 canal bed is not excavated (water at ground level, labelled).
- **Verification:** `scripts/verify-hybrid-10.mjs` 10 of 10 (3D records = render geometry, drafts kept, same-camera compare, cache); regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14); 95 protected files unchanged.
- **Measured issue:** the HYBRID-09 consequence analysis blocks the main thread up to about 0.5 s after a large infrastructure Apply; recommended next fix: run it in the worker.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-10/`.
- **Report:** [HYBRID-10-DESKTOP-SPATIAL-VISUALIZATION.md](./A-City-of-Cities/HYBRID-10-DESKTOP-SPATIAL-VISUALIZATION.md).
- **Not committed, not deployed.**
- **Next:** HYBRID-11 (done, see above).

## Update 2026-11-15: HYBRID-09 Integrated Design Experience

- **Run:** `/experiments/hybrid-dual-mobility/index.html`. The right panel is now one workspace:
  - **1 Shape the city** (Roads, Bridges, Canal) · **2 Define urban character** (Density, DNA) · **3 Program the space** (Land use) · **4 Evaluate alternatives** (View, Compare);
  - only the current mode's panel is shown;
  - the state bar always says whether the map shows the generated city, a draft preview, an invalid draft or a generation in progress, and whether the city is saved as a scenario;
  - "Consequences of the last Apply" lists the real changes (A direct / B secondary / C unexpected);
  - "Guided demonstration" walks through five real steps (Exit at any time).
- **Recorded session:** invalid road edit rejected → K1 → C2 crossing → DNA + density → Waterfront Commons → K1 re-edit (3 visible conflicts) → save, compare, verify, reload. Every city = Node; 0 unexpected changes.
- **Verification:** `scripts/verify-hybrid-09.mjs` 14 of 14; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22); 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-09/`.
- **Report:** [HYBRID-09-INTEGRATED-DESIGN-EXPERIENCE.md](./A-City-of-Cities/HYBRID-09-INTEGRATED-DESIGN-EXPERIENCE.md).
- **Not committed, not deployed.**
- **Next:** HYBRID-10 (done, see above).

## Update 2026-11-15: HYBRID-08 Spatial Land Use

- **Run:** `/experiments/hybrid-dual-mobility/index.html` → **Edit Land Use**:
  - click lots to select or deselect them;
  - Residential / Mixed Use / Waterfront Commons / Restore Procedural;
  - the preview tints the draft programs (nothing generated);
  - Apply regenerates buildings only (blocks and lots reused, about 0.4 s);
  - programs are part of Undo, Reset, Save / Load State, scenarios, Compare and Verify.
- **Rules (after DNA and density):**
  - Residential builds every feasible lot;
  - Mixed Use builds a near-continuous street wall (side setback 0.15 m) and records its active frontage;
  - Waterfront Commons leaves the lot unbuilt as an open-space polygon with its water edge and network access (waterfront lots only; otherwise a reported conflict).
- **Overrides:** keyed by stable parcel id with a lineage anchor; after an infrastructure edit they match by id, then by anchor (same block, area ½–2×), else conflict.
- **Experiment (16 K1 lots, same density and DNA):**
  - A: 12 buildings, coverage 0.62;
  - B (Residential / Mixed Use): 16 buildings, coverage 0.89, 56.9 m active frontage;
  - C (Commons): 0 buildings, 2,210 m² open space, all connected;
  - 0 changes outside the lots.
- **Verification:** `scripts/verify-hybrid-08.mjs` 22 of 22; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22); 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-08/`.
- **Report:** [HYBRID-08-SPATIAL-LAND-USE.md](./A-City-of-Cities/HYBRID-08-SPATIAL-LAND-USE.md).
- **Not committed, not deployed.**
- **Next:** HYBRID-09 (done, see above).

## Update 2026-11-15: HYBRID-07 Spatial Urban DNA Mixing

- **Run:** `/experiments/hybrid-dual-mobility/index.html` → **Edit DNA**:
  - Toward Manhattan / Toward Venice / Reset to Baseline, brush radius, influence strength, traits painted (lots + buildings, buildings only, lots only);
  - the preview tints the lots whose rule would change (nothing generated);
  - Apply regenerates lots and buildings (blocks reused); a buildings-only edit also reuses the lots (0.37 s);
  - DNA is part of Undo, Reset, Save / Load State, scenarios, Compare and Verify.
- **How:** `dnaField.js` sums world-space strokes (HYBRID-06 brush engine) into a building weight (baseline: the Manhattan district) and a lot weight (baseline: Venice grain everywhere). The real Manhattan and Venice rules are blended per parcel / frontage run through the generators' existing hooks. DNA first, then density. Generators unchanged.
- **Experiments (same area, same density):** A Manhattan-dominant: fewer, wider lots, footprints 91 → 167 m², storey 3.52 m; B Venice-dominant: FAR 11.93 → 5.00, storey 3.34 m, no change outside; C mixed: Venice, blended and Manhattan rules in the same blocks. Storey height changes with DNA only. Infrastructure identical.
- **Known effect:** a lot-level edit can change lot edges and heights elsewhere inside very large blocks crossing the area (shared generator rules); every other block is untouched.
- **Verification:** `scripts/verify-hybrid-07.mjs` 22 of 22; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18 (after fixing a scenario-switch slowdown found by the first run, see section 6), 05.1 20/20, 06 19/19); 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-07/`.
- **Report:** [HYBRID-07-SPATIAL-URBAN-DNA-MIXING.md](./A-City-of-Cities/HYBRID-07-SPATIAL-URBAN-DNA-MIXING.md).
- **Not committed, not deployed.**
- **Next:** HYBRID-08 (done, see above).

## Update 2026-11-15: HYBRID-06 Local Density Control

- **Run:** `/experiments/hybrid-dual-mobility/index.html` → **Edit Density**:
  - Increase / Decrease / Reset to Procedural, brush radius and strength; click or drag;
  - the preview tints the lots under the draft field (nothing generated);
  - Apply regenerates lots and buildings only (blocks reused, about 1.5 s);
  - density is part of Undo, Reset, Save / Load State, scenarios, Compare (height-only changes in amber) and Verify.
- **How:** `densityField.js` sums world-space strokes into a field and modulates the City DNA rule through the generators' existing hooks (`ruleAt`: occupancy, footprint depth, floors; `targetAt`: wider lots when sparser). Generators unchanged; with no density the city is bit-identical to HYBRID-05.1.
- **Experiments (inside the brush):**
  - B, denser near the Manhattan grid: buildings 28 → 29, FAR 18.96 → 21.57, 26 buildings taller, 0 changes outside;
  - C, sparser along K1: buildings 31 → 21, lots 38 → 30, coverage 0.71 → 0.63, FAR 16.8 → 14.0, mean footprint 121 → 159 m²; 17 changes outside within 24 m of the edge (run-level spill);
  - roads, water and bridges unchanged in both.
- **Phase 0 audit:** HYBRID-01.5 check 12 was an outdated expected signature after HYBRID-02B's bridge-identity tags (metadata only); removing the tags gives the recorded 9DDC91B1 exactly. Check 12 now compares the tag-free network. The 05.1 records are corrected (a bisect had used the wrong snapshot archive).
- **Verification:** `scripts/verify-hybrid-06.mjs` 19 of 19; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20); 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-06/`.
- **Report:** [HYBRID-06-LOCAL-DENSITY-CONTROL.md](./A-City-of-Cities/HYBRID-06-LOCAL-DENSITY-CONTROL.md).
- **Not committed, not deployed.**
- **Next:** human review. HYBRID-07 is not started.

## Update 2026-11-15: HYBRID-05.1 Stable Parcel Generation

- **Problem fixed:** in HYBRID-05 one bridge (P1) re-laid about 104 parcels, 102 in one 78,000 m² block whose outline moved 0.01 m. The chain:
  - the block id is an exact-outline hash;
  - parcel run jitter is keyed to the block id and the run end points;
  - frontage is sampled from each edge start, so a new junction re-phases the whole street;
  - building seeds use the exact parcel shape.

  89 of the 104 changes had no spatial cause.
- **Fix (HYBRID-only adapter `blockIdentity.js`; shared generators unchanged):** `parcelIdentity: 'stable'` (default):
  1. block ids from a persistent spatial anchor: min-hash over a fixed off-grid 4 m world lattice;
  2. frontage strokes: a street continuing straight through a bend or T-junction is one frontage edge for the parcel generator;
  3. building seeds from parcel anchors (1 m lattice).

  `'shape'` reproduces HYBRID-05 exactly; the HYBRID-05 exports are kept in `evidence/hybrid-05-baseline/`.
- **Result (changed parcels, HYBRID-05 → HYBRID-05.1):**
  - A → B 104 → 1; A → C 104 → 0; B → C 104 → 4 (all next to the junctions; 0 unexplained);
  - C1 moved 4 m: 28 → 1;
  - real edits still regenerate: main road 30 m: 58 lots, 1 unexplained; K2 6 m: 262 lots, 0 unexplained;
  - synthetic ±0.01 m / ±0.1 m outline moves: 0 of 180 block ids change.
- **Comparison:** changed lots are classed as local, propagated (reshaped block or changed street) or unexplained; identity-only parcels and lots moved ≤ 5 cm are counted separately. Perturbed blocks are drawn grey.
- **Ratio audit:** the HYBRID-05 detour ratio used the snapped points (46.2 m), not O–D (60 m). Both ratios are now reported: network ÷ snapped straight line 8.63 / 2.74 / 2.69; complete route ÷ O–D 7.01 / 2.47 / 2.44.
- **New baseline:** stable A: 1,414 parcels and 1,213 buildings in the cell (legacy 1,406 / 1,219). Network and block signatures unchanged; parcel and building signatures change (documented). HYBRID-05 files load with a version notice.
- **Verification:** `scripts/verify-hybrid-05-1.mjs` 20 of 20; HYBRID-05 18/18, 04 17/17, 03 18/18, 02B 23/23, 02 22/22 (check N6 updated: buildings may now stay unchanged when no affected lot carries one), 01 16/16, 01.5b 12/12, CORE-01 20/20, 01.5 15/16 (check 12 fails on the refine-off NETWORK signature, 57509F68 vs the recorded 9DDC91B1; pre-existing; CORRECTED by the HYBRID-06 audit: introduced by HYBRID-02B's bridge-identity tags in the edge source text, metadata only, geometry identical; the check now compares the tag-free network and passes 16/16); 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-05.1/`.
- **Report:** [HYBRID-05.1-STABLE-PARCEL-GENERATION.md](./A-City-of-Cities/HYBRID-05.1-STABLE-PARCEL-GENERATION.md).
- **Not committed, not deployed.**
- **Next:** human review. HYBRID-06 is not started.

## Update 2026-11-13: HYBRID-05 Scenario Comparison Lab

- **Run:** `/experiments/hybrid-dual-mobility/index.html`. After each Apply, press **Save scenario** (A–D). **Compare** shows saved scenarios with the same camera; choose "Show" and "Differences against"; toggle the 512 m study frame / 1024 m cell frame. Each scenario has **Restore**, **Verify** (regenerate and check), **Export** (Save State file with a `scenario` block; Load State + Apply checks it).
- **What happens:**
  - `scenario.js` (pure, page = Node) computes the final metrics with labelled boundaries.
  - It computes the actual shortest land route between two fixed places on the generated RoadGraph (generator node ids; bridges and approaches included; snapped offsets reported separately; unreachable cases explicit).
  - It computes geometry differences: bridges by stable id; roads by coverage; blocks by stable id with outline shift; parcels and buildings by geometry, attributed to changed blocks.
- **Result (K1; A none / B P1 / C P2):**
  - Route O (2030, 1184) → D (2030, 1244): 398.7 / 126.4 / 124.4 m, detour ratio 8.63 / 2.74 / 2.69.
  - Bridges 9 / 10 / 10; blocks 52 / 53 / 53; buildings (study) 402 / 404 / 403; 0 water conflicts.
  - Differences: +C2 plus 8–9 m of approach road; about 104 parcels re-laid, 102 of them in one large Venice block whose id changed (0.01 m outline shift in B, 1 m in C).
- **Fix on the way:** the canal preview protected crossings bound to K1 (Apply does not), so a loaded K1 + C2 scenario could not be applied.
- **Verification:** `scripts/verify-hybrid-05.mjs` 18 of 18; HYBRID-04 17/17, 03 18/18, 02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20; 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-05/`.
- **Report:** [HYBRID-05-SCENARIO-COMPARISON.md](./A-City-of-Cities/HYBRID-05-SCENARIO-COMPARISON.md).
- **Not committed, not deployed.**
- **Next:** human review. No density, land use or new canal editing started.

## Update 2026-11-13: HYBRID-04 Water–Road Co-Design

- **Run:** `/experiments/hybrid-dual-mobility/index.html` → **Edit Canal**. Shape and apply K1, press **Propose crossings**, click a proposal (P1–P4) on the map or in the list, or choose "Keep K1 without a crossing", then Apply.
- **What happens:**
  - `codesign.js` diagnoses the canal on the real draft network and authoritative water (roads cut, dead ends at the new shore, components, reachable length, bridges still valid, overrides to reconcile).
  - It proposes legal crossings over K1 from the existing bridge solver, each measured on the graph (span, added road, detour removed, reachable road).
  - The selection becomes crossing C2 bound to K1 (never touches C1 or other bridge edits). Proposals are tied to the draft and go stale on change; Apply revalidates the whole draft.
- **Result (long K1):**
  - 4 proposals; detours across K1 188–445 m → about 15 m.
  - A / B (P1) / C (P2): bridges 9 / 10 / 10; blocks 52 / 53 / 53; parcels 441 / 443 / 441; buildings 402 / 404 / 403; 0 conflicts.
  - Proposals in about 0.4 s; Apply about 3 s.
- **Verification:** `scripts/verify-hybrid-04.mjs` 17 of 17; HYBRID-03 18/18, 02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20; 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-04/`.
- **Report:** [HYBRID-04-WATER-ROAD-CODESIGN.md](./A-City-of-Cities/HYBRID-04-WATER-ROAD-CODESIGN.md).
- **Not committed, not deployed.**
- **Next:** human review. HYBRID-05 is not started.

## Update 2026-11-13: HYBRID-03 Editable Canal (read first)

- **Run:** `/experiments/hybrid-dual-mobility/index.html`. Choose **Edit Canal**, drag K1 / K2 (the mouth stays in the river), watch the corridor preview, press Apply. Undo, Reset and Save / Load include the canal.
- **Diagnosis:** all Venice canals of the cell are centrelines of the natural river, so they cannot move without moving the river. The smallest adapter is a designer canal K1 added to the authoritative water: `phi_total = min(environment phi, canal distance − 6 m)`. Mask, buildability, route planner, exclusion, fill and shoreline, and a real canal edge in the water network all use it; the shared generators respond unchanged.
- **Result (A / B / C vs no canal):**
  - Water area +1,550 m²; navigable canal 587 → 760 m.
  - Parcels 442 → 441 / 414 / 431; buildings 390 → 398 / 366 / 381.
  - Land components 2 → 1 / 2 / 1.
  - 0 road / water and building / water conflicts; 8 bridges valid.
  - Designer bridge edits near the canal are rejected explicitly.
- **Verification:** `scripts/verify-hybrid-03.mjs` 18 of 18; HYBRID-02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20; 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-03/`.
- **Report:** [HYBRID-03-EDITABLE-CANAL.md](./A-City-of-Cities/HYBRID-03-EDITABLE-CANAL.md).
- **Not committed, not deployed.**
- **Next:** human review. HYBRID-04 is not started.

## Update 2026-11-13: HYBRID-02B Editable Bridge & Road Network (read first)

- **Run:** `/experiments/hybrid-dual-mobility/index.html`. Choose **Edit Bridges** (whole cell, all 8 bridges labelled), click a bridge, then:
  - drag its centre (move), the teal dot (alignment) or the purple squares (approach waypoints);
  - Disable / Restore default;
  - Apply. Undo, Reset, Save / Load State work as before.
- **Model:** stable ids carried in edge `source` tags (`V<x>_<z>` Venice default midpoint, `M1` main road, `C1` designer crossing). One edit layer (`bridgeEdits.js`) around the generated network: remove the old deck and its own approach, re-solve with the shared solver, insert, rebuild; atomic Apply.
- **Main-road bridge:** a move becomes a crossing constraint for the main-road planner (control points keep precedence; no second planner).
- **Preview = Apply:** one draft; the worker builds the draft network once per road state (about 0.8 s) and applies all edits with the Apply functions. Replies carry the draft key; stale ones are dropped.
- **Result:**
  - All 8 original bridges selected on the map and moved 19–42 m through valid regeneration.
  - Alignment, approach waypoints, disable / restore and the main bridge tested.
  - Previews about 23 ms; Apply about 2.7–2.9 s.
- **Verification:** `scripts/verify-hybrid-02b.mjs` 23 of 23; HYBRID-01 16/16, HYBRID-CORE-01 20/20, HYBRID-02 22/22; 95 protected files unchanged.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-02B/`.
- **Report:** [HYBRID-02B-EDITABLE-BRIDGE-NETWORK.md](./A-City-of-Cities/HYBRID-02B-EDITABLE-BRIDGE-NETWORK.md).
- **Not committed, not deployed.**
- **Next:** human review. No canal editing, no new City DNA, HYBRID-03 not started.

## Update 2026-11-12: HYBRID-02 Interactive Crossing Control (read first)

- **Run:** `/experiments/hybrid-dual-mobility/index.html`. Drag the purple diamond onto the canal, watch the live bridge preview, press Apply; Undo and Reset as before.
- **What happens:**
  - A new pure `crossingSolver.js` finds a legal straight bridge near the anchor (true-water landings, span ≤ 80 m, grade ≤ 6 %, crosses a canal, no road / bridge conflict, ≥ 30 m from other bridges) and connectors to real road nodes.
  - The worker previews it in about 5 ms and inserts it on Apply.
  - Blocks, parcels and buildings are rebuilt. Rejections name the failed rule.
- **Also fixed:** Venice secondary roads had no width, so buildings stood on them. In HYBRID they now get 6 m: road / building conflicts 4 → 0.
- **Verification:** `scripts/verify-hybrid-02.mjs` 22 of 22 (seed 6202 plus seed 99173); HYBRID-01 16/16 and HYBRID-CORE-01 20/20 on the final code; 95 protected files unchanged.
- **Safety:** local snapshot of all 438 uncommitted files at `../_local-snapshots/Gameeeeeeee-2026-11-12-pre-HYBRID-02/`. `experiments/p00b-road-front/` is untracked, not ignored.
- **Report:** [HYBRID-02-INTERACTIVE-CROSSING.md](./A-City-of-Cities/HYBRID-02-INTERACTIVE-CROSSING.md).
- **Not committed, not deployed.**
- **Next:** human review. HYBRID-03 is not started.

## Update 2026-11-12: HYBRID-CORE-01 Continuous Geometry Contract (read first)

- **What:** a reusable geometric quality standard for HYBRID experiments, without rewriting the generators.
  - `environment.js` now exposes `waterField` / `sampleWaterField`: additive, all existing outputs identical (fingerprint over 14,400 points). The copied water formula in HYBRID is deleted.
  - Shared modules `experiments/hybrid-core/continuousGeometry.js` (validated polyline refinement, intentional corners kept, graph refinement, exact-water trimming, metrics) and `areaBoundary.js` (marching squares on the authoritative field: fills, holes, islands).
- **Contract and acceptance criteria:** [HYBRID-CORE-01-CONTINUOUS-GEOMETRY.md](./A-City-of-Cities/HYBRID-CORE-01-CONTINUOUS-GEOMETRY.md), sections 3–4. Read before writing any new road or water generator.
- **Verification:** `scripts/verify-hybrid-core-01.mjs` 20 of 20:
  - seed 6202: 3 presets × original / edited points;
  - seed 99173 cell (1, 0): sea + river;
  - synthetic corner, narrow canal and ring / hole / island cases;
  - browser.

  Regressions: HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, P00b road front 43/43 (same signatures).
- **Open:**
  - The Grid-Oriented main road keeps 9–18 cost-protected stair turns.
  - A composer refusal on the second terrain (main bridge over an existing road) is pre-existing.
- **Not committed, not deployed.** TWIN-04 to TWIN-07, the film and Firebase are unchanged.
- **Next:** human review. HYBRID-02 is not started.

## Update 2026-11-12: HYBRID-01.5b Filled Region Boundary Refinement (read first)

- **Run:** `/experiments/hybrid-dual-mobility/index.html` (now the default), `?fill=cell` (the HYBRID-01.5 fill and city) and `?refine=0` (the HYBRID-01 original), all with the same camera.
- **Root cause:**
  - In the continuous world, water is a Boolean in the terrain layer (`waterSurface = elevation + 1`), so the HYBRID-01.5 contour interpolated a Boolean.
  - The steep patches were per-pixel thresholds.
- **Fix (HYBRID only):**
  - `waterField.js` reproduces the environment's continuous water rule (0 mismatches over 66,049 samples).
  - Water fill and shoreline: a 2 m marching-squares contour with bisection on that field (one geometry for both).
  - Steep patches: a slope contour at 10°.
  - The HYBRID water exclusion uses the same boundary: dead-end streets trimmed, wet stubs and 4 touching buildings removed.
- **Result:**
  - Water boundary max deviation 3.8 m → 0.01 m; sharp turns 8.2 → 0 per 100 m.
  - Steep patches 12.1 → 1.8 per 100 m.
  - 0 roads or buildings in the true water. Speed unchanged.
- **Verification:** `scripts/verify-hybrid-01-5b.mjs` 12 of 12; HYBRID-01 and HYBRID-01.5 verifiers 16 of 16 each on the final code.
- **Report:** [HYBRID-01.5b-FILLED-REGION-REFINEMENT.md](./A-City-of-Cities/HYBRID-01.5b-FILLED-REGION-REFINEMENT.md).
- **Not committed, not deployed.** Shared generators and `environment.js` unchanged.
- **Next:** human review. HYBRID-02 is not started.

## Update 2026-11-12: HYBRID-01.5 Geometry Refinement (read first)

- **Run:** `/experiments/hybrid-dual-mobility/index.html` (refined, default) and the same page with `?refine=0` (original HYBRID-01 geometry, same camera).
- **Root causes:**
  - The brown stepped "shoreline" is the Venice quay road, and the blue canal line is a canal path. Both are 4-neighbour paths on the 4 m grid, simplified at only 3 m.
  - The water edge was the per-cell mask painted as pixels.
  - The main road was an 8-direction raster path.
- **Fixes (HYBRID folder only):**
  - Venice canals, quays and lanes: validity-constrained string pulling plus Chaikin, with ends, junctions and bridge landings fixed.
  - Water body: marching-squares contour of the mask rule.
  - Main road: cost-aware string pulling plus Chaikin, re-validated sample by sample.
  - Casings drawn before fills.
  - A connectivity guard restores a Venice lane when its removal would cut a piece off.
- **Result:** sharp turns: canals 61 → 0, Venice 58 → 0, main 42 → 11 (Grid-Oriented) or 0 (other presets). All geometry checks pass, and Apply takes about 2.8 s as before. `refine: false` reproduces HYBRID-01 exactly.
- **Verification:** `scripts/verify-hybrid-01-5.mjs` 16 of 16; `scripts/verify-hybrid-01.mjs` 16 of 16 on the refined code.
- **Report:** [HYBRID-01.5-GEOMETRY-REFINEMENT.md](./A-City-of-Cities/HYBRID-01.5-GEOMETRY-REFINEMENT.md).
- **Not committed, not deployed.** Shared generators unchanged.
- **Next:** human review. HYBRID-02 is not started.

## Update 2026-11-12: HYBRID-01 Dual Mobility City (read first)

- **Run:** `/experiments/hybrid-dual-mobility/index.html`. Drag one of 4 main-road points, check the candidate route (green valid, red invalid with reasons), press Apply, then Undo or Reset.
- **What happens:**
  - Seed 6202, cell (2, 1), 512 m study area across a river.
  - A Venice canal network (canals, quays, lanes, bridges) and a Manhattan grid inside a 160 m district around a designer main road form one land network. The water network stays separate, and bridges cross it without junctions.
  - Apply regenerates roads, bridges, blocks, parcels and buildings in a worker in 2.0–2.9 s. The drag preview takes at most 21 ms per frame.
- **Result:** 16 of 16 checks: deterministic, edit changes the city, illegal edits rejected, bridges legal, Reset exact, page = Node.
- **Open:** the baseline land network has 2 components (a 4-edge Manhattan grid fragment west of the study area, 4.3 %; corrected in HYBRID-01.5); Venice buildings overlapping lanes are pre-existing.
- **Report:** [HYBRID-01-DUAL-MOBILITY.md](./A-City-of-Cities/HYBRID-01-DUAL-MOBILITY.md).
- **Not committed, not deployed.** The twin world, film and generators are unchanged (one Vite entry added).
- **Next:** human review. HYBRID-02 is not started.

## Update 2026-11-12: EXP-01 Urban Seed Playground, the first human-interactive experiment (read first)

- **Direction change:** from automated world growth toward a small, directly controllable procedural urban sandbox.
- **Run:** `/experiments/urban-seed-playground/index.html`. Drag the city origin, press Apply, save A and B, compare.
- **What happens:**
  - Seed 6202, cell (0, 0), 512 m study window. The real generators run again in a worker.
  - Fez: the organic network starts at the origin. Manhattan: the grid is anchored at the origin. Buildings use the origin as the height centre.
  - Apply takes 1.5 s (Fez) / 2.9 s (Manhattan); drag frames about 1 ms.
- **Result:** reproducible, terrain-dependent, not a rigid move (B roads on A moved: Fez 3 %, Manhattan 74 %). 16 of 16 checks.
- **Report:** [EXP-01-URBAN-SEED-PLAYGROUND.md](./A-City-of-Cities/EXP-01-URBAN-SEED-PLAYGROUND.md).
- **Not committed, not deployed.** The twin world, film and generators are unchanged (one Vite entry added).
- **Next:** human review. EXP-02 is not started.

## Update 2026-11-11 (latest): WEB-PRESENTATION classroom site on a Firebase preview channel (read first)

- **Presentation:** https://gameeeee-zc626--pwb-presentation-20261111-55rowtv7.web.app/experiments/procedural-film/index.html?presentation=1 (channel `pwb-presentation-20261111`, expires 2026-11-18).
- **Stable Twin World:** …/experiments/city-of-cities/index.html?world=twin. The zoning, frontier and combined modes are linked from chapter 04.
- **Verified on the hosted URL:** 17 of 17 checks. Production Hosting is unchanged (last live release 2026-11-01).
- **Report:** [WEB-PRESENTATION-RELEASE.md](./A-City-of-Cities/WEB-PRESENTATION-RELEASE.md).
- **Build fix:** the twin snapshots are now bundled assets (a plain `fetch` would have failed on Firebase).
- **Open:** the hosted twin world takes about 41–44 s to be fully ready (the meeting edge appears after 4–6 s). Not committed.

## Update 2026-11-11 (latest): SCALE-01 metre convention and street-level camera (read first)

- **Done (pending review):**
  - 1 world unit = 1 m, confirmed.
  - A scale table with measured roads, buildings and trees, plus planned vehicle and bird sizes, is in [course-addition-plan.md](./A-City-of-Cities/course-addition-plan.md) section 4.
  - New panel button "Street view (eye height 1.7 m)" in the twin view (default and `&frontierGrowth=1`).
- **Verification:** `scripts/verify-scale-01.mjs` 6 of 6; TWIN-04 presentation regression 6 of 6 after the change.
- **Open:** roads are drawn 1.5 m above the terrain (visible at street level). The vehicle and bird sizes can only be measured once they exist.
- **Next:** the next checklist item is chosen by the user (proposed: section 5, one vehicle on the verified road graph).

## Update 2026-11-11 (latest): TWIN-07 connectivity and growth recovery in frontier mode (read first)

- **Run:** `/experiments/city-of-cities/index.html?world=twin&frontierGrowth=1` (add `&zoning=1` for land use). `&showcase=twin-06` opens the TWIN-06 run. The default `?world=twin` is unchanged and remains **the recommended stable demo**.
- **Regression 1, lost join:** the inter-city planner was asymmetric. A grid newcomer ignored accepted gates, and the gate then had no node, so frontier pruning removed its side.
  - Fix: opt-in `gridGates`, one short grid connector per shared edge to a real split node.
  - Result: 1 join at step 38, path 14,547 m from root to root.
- **Regression 2, stall at step 28:** frontier pruning removed the outward road ends (28 of 30 candidates had no port). The two remaining candidates also fail without pruning.
  - Fix: opt-in `frontierPorts`, one corridor kept per reached side.
  - Result: seeds 6202, 6203 and 6209 each grow 40 steps without a stall.
- **Footprint:** still non-rectangular (edge coincidence 10.4 % against TWIN-04's 30.2 %).
- **Checks:** 14 of 14. Report: [TWIN-07-CONNECTIVITY-GROWTH-RECOVERY.md](./A-City-of-Cities/TWIN-07-CONNECTIVITY-GROWTH-RECOVERY.md).
- **Open:** only one late join on 6202; 6203 and 6209 do not join (no meeting / interface rules). Not committed.
- **Next (proposed, not started):** human review. Do not start TWIN-08 automatically.

## Update 2026-11-11 (latest): TWIN-06 frontier-based growth, experimental (read first)

- **Run:** `/experiments/city-of-cities/index.html?world=twin&frontierGrowth=1` (add `&zoning=1` for land use). The default `?world=twin` is unchanged (presentation verifier: 6 of 6). `&frontier=1` was already the frontier-outline overlay, hence the new name.
- **Root cause of the rectangular edge:** road generation. Grid lattices and organic lanes covered every growth region up to all four sides, and parcels followed the roads.
- **Fix (opt-in, saved per growth region):** `FrontierGrowth.js` keeps the generator's own roads only within a road-distance budget from the region's real entries. Arterials reach further, the budget varies with a world-noise field, and through-roads are kept.
- **Result (seed 6202):** outer boundary with buildings within 40 m of the region edge 30.2 % → 2.3 %; building coverage now rises from the outer edge inward; 13 of 13 checks. Report: [TWIN-06-FRONTIER-GROWTH.md](./A-City-of-Cities/TWIN-06-FRONTIER-GROWTH.md).
- **Trade-offs on record:** the frontier run has no cross-city join (Manhattan grew into the meeting cells; grid newcomers do not take gates). Growth stops at step 28. Core regions stay fully built.
- **Zoning:** frontier worlds use a reduced origin weight (0.2), reviewed on seeds 6202 / 6203 / 6209; the origin correlation roughly halves. `&zoning=1` on the default world is unchanged.
- **Next (proposed, not started):** human review; then decide whether a grid newcomer may take cross-city gates (planner change), or start Urban Activity.

## Update 2026-11-11 (later): TWIN-05 procedural zoning, experimental (read first)

- **Run:** `/experiments/city-of-cities/index.html?world=twin&zoning=1`. The default `?world=twin` is the unchanged TWIN-04 presentation build (presentation verifier rerun: 6 of 6).
- **What:** one land-use decision per parcel (urban, low, productive, natural). Inputs: slope, flood plain, arterial access, road intensity, distance from the city origin and world-coordinate noise. Applied through the existing building `ruleAt` hook, so roads, blocks, parcels and the RoadGraph join are unchanged.
- **Result:** Manhattan 60 % urban, 29 % low, 6 % productive, 5 % natural; Fez 84 / 11 / 2 / 3 %. No switching at chunk edges (16.1 % vs 14.1 % disagreement); deterministic; Grow, Pause and Reset work; 14 of 14 checks. Report: [TWIN-05-PROCEDURAL-ZONING.md](./A-City-of-Cities/TWIN-05-PROCEDURAL-ZONING.md).
- **Not solved:** the outer territory edge is still a rectangular cutoff. Its cause is the territory limit (ungrown cells); softening it needs a growth-time rule, not zoning.
- **Next (proposed, not started):** human review of TWIN-05; then decide on that growth-time edge rule or Urban Activity.

## Update 2026-11-11: TWIN-03 loading, TWIN-04 connectivity and presentation readiness (read first)

- **Demo (verified, 6 of 6):** `npm run dev`, then `/experiments/city-of-cities/index.html?world=twin`. Seed 6202, 36 regions, step 34, Manhattan + Fez. Readiness, timings, screenshots and the 5-minute sequence: [TWIN-04-PRESENTATION-READINESS.md](./A-City-of-Cities/TWIN-04-PRESENTATION-READINESS.md).
- **TWIN-03 (10 of 10):** observation-first loading in 6 module workers (`chunkWorker.js`). The camera stays free while loading, and Grow is locked until the world is ready. `&loader=serial` gives the old load.
- **TWIN-04 (11 of 11):**
  - The real cause of the disconnection is a river between the gates and the newcomer Fez road; the TWIN-01 explanation is corrected.
  - Opt-in `entryBridges` gives 1 recorded join with a 28 m bridge. The RoadGraph path from root to root is 6,495 m.
  - Snapshot `twin-04-manhattan-fez-6202.json` is the default; `&showcase=twin-01` opens the baseline.
- **Presentation fixes:** in the showcase, Reset reloads the saved stage. `resetToOrigins` keeps the growth options; regrowing 34 steps after a reset reproduces the showcase.
- **Not committed, not deployed.** Earlier uncommitted work stays in the tree.
- **Next:** after the presentation, Procedural Zoning and Urban Activity. No generator rewrite.

## Course additions plan, 2026-11-10

- The user requested a constrained plan based on PWB Class 08–10 and continuation of unfinished work.
- Plan and course slide references are in [course-addition-plan.md](./A-City-of-Cities/course-addition-plan.md). Day budgets and population caps are proposed project constraints.
- TWIN-02 is verified with 4 Node and 5 browser checks. Its results and screenshot placeholders are filled. Snapshot continuation now replays territory history and reaches step 35. Loading and preview-boundary issues remain.
- The next implementation gate is one real Manhattan–Fez road interface. The current TWIN-01 snapshot has zero cross-city joins, so cross-city delivery is blocked until a graph route exists.
- Later proposed scope is one vehicle role and cargo type, then one bird species. Runtime evolutionary optimization is a stretch item.

## Update 2026-11-10: ORIGIN-01 to ORIGIN-04 origin-driven world and Urban DNA (read first)

- **Done, not committed (pending review):** [ORIGIN-01](./A-City-of-Cities/ORIGIN-01-CONTINUOUS-GROWTH.md), [ORIGIN-02](./A-City-of-Cities/ORIGIN-02-CITY-COLLECTION.md), [ORIGIN-03](./A-City-of-Cities/ORIGIN-03-URBAN-DNA-LIBRARY.md), [ORIGIN-04](./A-City-of-Cities/ORIGIN-04-URBAN-DNA-EVOLUTION.md).
- **Run:** `/experiments/city-of-cities/index.html?world=origin`.
  - Manhattan origin; collection Manhattan + Fez; seed 6202.
  - `&dna=0` gives the ORIGIN-01 world; `?world=growing` is the WORLD-04 / 04b baseline, unchanged.
- **ORIGIN-01:**
  - The origin orders growth (priority = score / (1 + distance)). Mean distance 3.00 → 2.28 cells; farthest chunk 6.08 → 4.12.
  - The generator links pieces to the inherited roads first; pieces with no legal link are not built.
  - Faded terrain preview around the committed world (render only); no chunk walls.
  - Verifier `verify-origin-01.mjs`: 18 of 21.
- **ORIGIN-02 / 03 / 04:**
  - `urbanDNA.js` registry: 24 entries, 10 research families; 4 Verified, 2 Generator Supported, 18 Reference Only.
  - City instance ids.
  - `resolveLocalDNA` decides each region's DNA before generation: inherit the neighbours' shares; better-suited prototypes pull them by at most 0.25 per step; the dominant changes only through a supported road transition.
  - Traits go through the existing parcel `targetAt` and building `ruleAt` hooks.
  - Verifier `verify-origin-04.mjs`: 24 of 26.
- **Results:**
  - Adaptation is real (6202: Fez share up to 0.39; lots 14 → 13 m; heights 37.8 → 26.3 m; same grid).
  - Natural mutation Not Observed in 20 steps; shown only by Controlled Tests.
  - Seed 6201 stalls at step 6 (site).
- **Recorded FAILs:**
  - 6201 stall;
  - city / nature mix (Manhattan builds every buildable cell);
  - height step at 2 DNA-different edges (generator variance);
  - `axisDeg` rounding.
- **Next:** human review. Not started.

## Update 2026-11-09: WORLD-04b boundary transition

- **Done, not committed (pending review):** [WORLD-04b](./A-City-of-Cities/WORLD-04b-BOUNDARY-TRANSITION.md).
  - After: `/experiments/city-of-cities/index.html?world=growing`.
  - Before: add `&transition=0&intercity=0`.
  - Seed 6202; grow 29 steps.
- **Change:** one small layer, `BoundaryTransition.js`.
  - A 192 m band along edges shared with committed neighbours blends road density, coverage and height toward the neighbour.
  - Street ends are shortened at staggered lengths; some streets are narrowed; buildings thin out along one coherent noise field ("fingers").
  - A denser committed neighbour gets a recorded band revision. It never removes a road, so graph ids and joins stay; nothing beyond 192 m changes.
  - The existing G03c-02 inter-city planner is on in the growing world.
  - Hooks: 1 line in `NetworkGenerator.js`; `WorldContext.js`, `WorldGrowthController.js`, `main.js`.
  - Old verifiers are pinned with `&transition=0&intercity=0`.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-world-04b.mjs` (13 of 13; about 20 minutes).
- **Case (by rule):** step 29, Manhattan `c_-3_0` next to Fez `c_-2_0`.
  - Edge coverage 0.435 to 0.159 (inner 0.478).
  - Street ends at 0 m before; 4 to 189 m after.
  - Built / open runs 6 / 6, with no open run of 256 m or more.
  - Geometry beyond the band unchanged; replay and regeneration identical.
- **Limits:** no urban penetration into the Fez side here (4 gates proposed, no Fez lane reached them; the earlier slope explanation was wrong, corrected in TWIN-01; root cause Pending verification); revised chunks only shorten and narrow streets; one verified case.
- **Next:** human review. Not started.

## Update 2026-11-08: WORLD-04 final world integration

- **Done, not committed (pending review):** [WORLD-04](./A-City-of-Cities/WORLD-04-FINAL-WORLD-INTEGRATION.md).
  - Main entry: `/experiments/city-of-cities/index.html?world=growing` (Manhattan + Fez + Venice, seed 6202).
  - Debug overlays are off by default; one switch shows them.
- **Change:**
  - `main.js`: three cities by default; the growing world turns on the existing G02c-R1 network integrity gate (`&integrity=0` turns it off); one Debug switch.
  - Old verifiers pinned to their original URL configuration.
  - No generator changed.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-world-04.mjs` (35 of 38; about 20 minutes).
- **Results:**
  - Seeds 6202, 6201, 6203: 20 of 20 committed steps; terrain and water seams 0; 0 visual-only road joins; every grown chunk reaches its city root; replay identical (6202).
  - Three morphologies in one world: orientation concentration 1.00 / 0.53 / 0.43.
- **Recorded FAILs:**
  - 3 shoreline buildings on water (seeds 6201 / 6203, 4 m raster);
  - `axisDeg` rounding in browser network signatures.
- **Limits:** the cities do not meet within 20 steps; water-separated Manhattan roads are recorded, not joined; grade above 8 %.
- **Next:** human review. Not started.

## Update 2026-11-08: WORLD-03 Venice water-land growth

- **Done, not committed (pending review):** [WORLD-03](./A-City-of-Cities/WORLD-03-VENICE-WATER-LAND-GROWTH.md).
  - Open `/experiments/city-of-cities/index.html?world=growing&cities=veniceWaterNetwork` (or the City DNA selector).
  - Layer switches: Terrain / Water / Roads / Buildings.
- **Fix:** canal cities were refused by the road-front adapter; in the growing world (continuous terrain) they now grow from their road fronts (`RoadGrowthFrontAdapter.js`, 1 condition). Legacy worlds unchanged. The original `canalStreetStrategy` continues canals by itself because both sides of an edge see the same water runs.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-world-03.mjs` (Node 16 of 16; browser 3 of 4).
- **Recorded FAIL:** network signatures differ by one `axisDeg` value (5.7e-14°, engine rounding), as in WORLD-02.
- **Results:**
  - Seeds 6202 and 6201: 10 steps each; seams 0 m; water identical across edges; canals in every chunk (17.6 km / 14.2 km); 0 buildings on water; replay identical.
  - Orientation concentration: Manhattan 1.00, Fez 0.53, Venice 0.36.
- **Regression:** WORLD-02 Node 9 of 9.
- **Visible problem left:** in large lakes some canals run along a chunk edge (original routing).
- **Next:** human review. Not started.

## Update 2026-11-08: WORLD-02 continuous urban growth

- **Done, not committed (pending review):** [WORLD-02](./A-City-of-Cities/WORLD-02-CONTINUOUS-URBAN-GROWTH.md).
  - Open `/experiments/city-of-cities/index.html?world=growing`: Manhattan and Fez by default, City DNA selector.
- **Fix:** Fez stopped at chunk edges where water or slope separated the parent entry from the chunk centre. In the growing world only, the organic network now starts one cell inside the parent entry (`NetworkGenerator.js`, `growth.startAtEntry`); legacy runs unchanged.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-world-02.mjs` (Node 9 of 9; browser 2 of 3).
- **Recorded FAIL:** Chrome and Node differ in one derived value, edge `axisDeg` (6e-14°, engine rounding). Every point, block, parcel, building and ramp is identical; the signature rule was not changed.
- **Results (seed 6202, 15 steps):**
  - Manhattan 11 and Fez 6 chunks; seams 0 m; road ends continued 70/71 (Manhattan) and 5/5 (Fez); earlier chunks stable; replay identical.
  - Identity kept: orientation concentration 1.00 vs 0.53, frontage 14 vs 9 m, height 37.6 vs 4.7 m.
  - Seed 6201: 15 steps.
- **Regression:** WORLD-01 9 of 9; G02b passed.
- **Next:** human review; grade and connectivity layer on the generated roads. Not started.

## Update 2026-11-08: WORLD-01 growing world recovery

- **Final direction:** the growing world is the main line; the P-Series stays a research record.
- **Done, not committed (pending review):** [WORLD-01](./A-City-of-Cities/WORLD-01-GROWING-WORLD-RECOVERY.md).
  - Open `/experiments/city-of-cities/index.html?world=growing` (seed 6202, Chicago).
  - Controls: Grow one step, Auto grow, Pause, Reset, Top view, Axonometric view.
- **Minimal fixes in the G-Series viewer stack:**
  - one-city worlds may grow (was: six cities required);
  - territory pairs skip missing cities;
  - optional continuous terrain (`terrainSource: 'continuous'`, no seams);
  - `MorphologicalGrowth` uses the world's terrain source.
  - Defaults unchanged.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-world-01.mjs` (13 checks).
- **Results:**
  - States A to D on seed 6202: 1 → 2 → 6 chunks; seams 0 m; 34 of 35 road ends continued; earlier chunks never change; same seed replays exactly; Chrome = Node.
  - Seed 6201: 6 chunks.
  - G02 and G02b verifiers pass.
- **Remaining:** 13 % of road length steeper than 8 % (R01 constraint layer); only Chicago tested; no natural chunks.
- **Next:** human review; R01 grade and connectivity checks on the generated roads. Not started.

## Update 2026-11-07: R00 original growth recovery audit

- **Direction change:** P03 and later multi-city work are paused; the P-Series stays as an experimental baseline.
- **Done, not committed (pending review):** [R00 audit](./A-City-of-Cities/R00-ORIGINAL-GROWTH-RECOVERY-AUDIT.md).
- **Terrain cause (from code):** the P00b viewer grew the whole budget first, then built one terrain mesh over the final extent before step 0. The P-Series model itself is a lazy continuous function; the original G-Series loaded terrain per chunk.
- **Minimal fix:** P00b viewer terrain is now one tile per 1024 m storage cell, built on demand (seed 6202: 9 tiles at step 0, 15 at step 30, seams 0 m).
  - `verify-r00.mjs` 10 of 10; P00b viewer regression 43 of 43 and 8 of 8.
- **Morphology:** original identity comes from `gridStrategy`, `organicStrategy` and `canalStreetStrategy` with DNA overrides. The P-Series replaced all three with one straight-segment road-front generator.
  - Same-terrain comparison page `/experiments/r00-recovery/index.html`: the legacy chain runs unchanged on the continuous terrain.
  - Legacy keeps identity but breaks rules (0.8-6 % of roads above 8 %, Venice 2-3 components); the P-Series keeps rules but loses identity.
- **No generator changed this round.**
- **Next:** human review; R01 (legacy strategy as morphology, P-Series rules as constraints, Chicago first) only after a decision. Not started.

## Update 2026-11-07: P03-00 Lite two-city coexistence

- **Done, not committed (pending review):** [P03-00 Lite](./A-City-of-Cities/P03-00-TWO-CITY-COEXISTENCE.md).
  - Chicago and Fez grow in one world: one environment, alternating steps (40 each).
  - Origins by the engine rule with 2,000 m minimum spacing.
  - Other cities' roads checked as read-only obstacles (`CrossCitySpatialConflict`), no cross-city junction.
  - Engine: three optional hooks in `roadGrowth.js` (env, avoidOrigins / minOriginSpacingM, otherCities), off by default.
  - New `experiments/p03-two-city/world.js`; world view `/experiments/p02-city-dna/index.html?world=1`.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-p03-two-city.mjs` (31 checks).
- **Results:**
  - Three worlds valid, deterministic, Chrome = Node.
  - Natural cross-city conflicts 0 (cities 3.9 to 11.7 km apart); a controlled obstacle test refuses 140 candidates.
  - A city without conflicts equals the same city grown alone.
- **Regression after the engine hooks:** P00b junctions 17 of 17, P00b road front 43 of 43, P01-01a blocks and P02-02b Lisbon re-run in full; P02-02a metrics reproduced exactly.
- **Next:** human review; P02-01a buildings. Not started.

## Update 2026-11-07: P02-02b Lite environmental DNA

- **Done, not committed (pending review):** [P02-02b Lite](./A-City-of-Cities/P02-02b-ENVIRONMENTAL-DNA-LITE.md).
  - One new data profile `lisbon` in `experiments/p02-city-dna/cityDNA.js` (terrain 1.0, persistence 0.5, segment 90 m).
  - New board `/experiments/p02-city-dna/index.html?board=cities` (3 cities × 3 seeds, layer buttons).
  - No generator change; no new algorithm.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-p02-lisbon.mjs` (18 checks).
- **Results:**
  - 9 runs valid and deterministic; Chrome = Node; Chicago and Fez unchanged against P02-02a.
  - Terrain sensitivity alone changes choices from step 1 (committed terrain cost 0.72 / 0.354 / 0.288 at T 0 / 0.5 / 1).
  - Lisbon has fewer grade refusals than Chicago (3 of 3); lowest terrain cost only on 2 of 3 seeds.
- **Unsupported:** contour-following or curved roads.
- **Next:** human review; P02-01a buildings. Not started.

## Update 2026-11-07: P02-02a behavioral city DNA

- **Done, not committed (pending review):** [P02-02a](./A-City-of-Cities/P02-02a-BEHAVIORAL-CITY-DNA.md).
  - One DNA contract and one engine; Chicago and Fez exploratory profiles (Hypothesis).
  - Six paired runs on seeds 6201 to 6203 with the same terrain, origin and random stream.
  - Factor isolation; five boards; side-by-side page `/experiments/p02-city-dna/index.html`.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-p02-city-dna.mjs` (21 checks; 4 pending; 9 hypotheses).
- **Results:**
  - Supported on 3 of 3 seeds: entropy, tip turning, block size, parcel size and frontage.
  - Not supported: orthogonal coherence (2 of 3), junctions per decision (1 of 3), parcel irregularity (2 of 3).
  - Seed 6201 Chicago stalls at step 138; Fez does not.
- **Scope:** P02-01a and P02-01b are still not implemented; this task covers the verified layers only (roads, blocks, parcels).
- **Fixed during the task:** profiles first used different city ids, which gave them different random streams; corrected before the results above.
- **Next:** human review; P02-01a buildings; a sweep of segment length and terrain sensitivity. Not started.

## Update 2026-11-07: P01-02a frontage-based parcels

- **Why:** the P02-01b feedback brief failed its hard gate (no parcels, no buildings). The user chose P01-02a first. P02-01a and P02-01b are not started.
- **Done, not committed (pending review):** [P01-02a](./A-City-of-Cities/P01-02a-FRONTAGE-BASED-PARCEL-GENERATION.md).
  - Parcels from the street frontage of real P01-01a blocks.
  - Four public parameters; corner lots; residual land with reasons.
  - Parcel ledger along the growth history: crossed parcels marked as conflicts, never removed.
  - Page `/experiments/p01-road-to-plot/parcels.html` (six stages, inspector, `?board=sensitivity`).
- **Verify:** `node --max-old-space-size=8192 scripts/verify-p01-parcels.mjs` (22 checks).
- **Results:**
  - Fixtures A to G pass.
  - Valid parcels: 229 / 195 / 137 on 6201 / 6202 / 6203; 0 overlaps.
  - Chrome = Node.
- **Also this round:** P00b-02b re-verified (17 of 17 Node, 8 of 8 browser after a test-timing fix in `verify-p00b-junctions-browser.mjs`).
- **Next:** human review; then P02-01a parcel-based buildings. Not started.

## Update 2026-11-04: P01-01a road-derived urban blocks

- **Why:** the P01-02a parcel brief's hard gate failed (P01-01a did not exist). The user chose to do P01-01a first.
- **Done, not committed (pending review):** [P01-01a](./A-City-of-Cities/P01-01a-ROAD-DERIVED-URBAN-BLOCKS.md).
  - Road width stored on every road.
  - Formal blocks (`experiments/p01-road-to-plot/urbanBlocks.js`) with stable ids, a nine-check validity suite and a ledger along the growth history.
  - Holes (water) supported.
  - Page `/experiments/p01-road-to-plot/blocks.html`.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-p01-blocks.mjs` (18 checks).
- **Results:** 7 / 6 / 6 valid blocks on 6201 / 6202 / 6203; 185 of 185 valid in the 27-run matrix; water fixture valid with the lake as a hole; Chrome = Node.
- **Next:** P01-02a Frontage-Based Parcel Generation, after review. Not started.

## Update 2026-11-04: P00b-02b road intersection and loop closure

- **Done, not committed (pending review):** [P00b-02b](./A-City-of-Cities/P00b-02b-ROAD-INTERSECTION-AND-LOOP-CLOSURE.md).
  - Opt-in `junctions` (viewer `?junctions=1`): T, X and endpoint-to-interior junctions; existing roads are split without changing their geometry; the commit is atomic with rollback.
  - Off, the model is P00b-02a: all 27 signatures were re-checked unchanged.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-p00b-junctions.mjs` (17 checks) and `node scripts/verify-p00b-junctions-browser.mjs` (8 checks).
- **Results:**
  - Crossing refusals drop to 0; 1 / 2 / 1 valid junctions in 40 decisions; cycle rank 6 / 5 / 6 → 7 / 6 / 6; root-reachable 1.
  - Real emergent loop: 6202 step 10, nodes 0-1-4-11.
  - Matrix: cycle rank 153 → 185.
- **Open:** junctions stay rare; road width not stored; human review of P00b-01, 02a, 02b and P01-00.
- **Not started:** P01 formal blocks.

## Update 2026-11-04: P01-00 road-to-plot architecture

- **Done (audit and proposed interface, not committed):** [P01-00](./A-City-of-Cities/P01-00-ROAD-TO-PLOT-ARCHITECTURE.md).
  - Legacy block, parcel and building generators audited.
  - The chunk edge acts as a road in legacy blocks (`clipped`).
  - Prototype `extractUrbanBlocks` in `experiments/p01-road-to-plot/` reuses the legacy raster code on a window per face.
- **Verified:**
  - real P00b tree: 0 blocks;
  - real P00b loops: faces = cycle rank in all 27 runs (153 faces, 153 blocks);
  - fixtures: loop and irregular loop;
  - chunk independence and grade separation.
  - Command: `node scripts/verify-p01-road-to-plot.mjs`, 11 of 11.
- **Not started:** P00b-02b (junction insertion; minimum scope in section 12) and P01 formal generation.
- **P00b-02a re-checked:** reproduces all 27 recorded signatures.

## Update 2026-11-04: P00b-02a parameter sensitivity

- **Done, not committed (pending review):** [P00b-02a](./A-City-of-Cities/P00b-02a-PARAMETER-SENSITIVITY.md).
  - **P00b-01R grade fix:** one grade evaluator, adaptive 2 m to 0.25 m, unrounded stored profile. 0 violations at 0.5 m verification in 27 runs.
  - **Sweep:** 27 runs (persistence × branching 0.1 / 0.5 / 0.9 × seeds 6201 / 6202 / 6203, 40 decisions each).
  - **Outputs:** three boards, five charts, one replayed decision.
- **Commands:**
  - Sweep: `node scripts/run-p00b-parameter-sweep.mjs` (about 20 s).
  - Browser: `node scripts/verify-p00b-parameter-sweep-browser.mjs`.
  - Page: `/experiments/p00b-road-front/matrix.html`.
- **Finding:**
  - Persistence straightens tips and raises orthogonal coherence.
  - Branching compacts the network, raises junction density and creates loops (only through joins).
  - No direction hierarchy. Topological expressiveness is limited.
- **Proposed next, not started:** P00b-02b, junction insertion on crossing.
- **Review:** human review of P00b-01 and P00b-02a is still open.

## Update 2026-11-04: P00b-01 minimal autonomous road growth

- **Done, not committed (pending review):** [P00b-01](./A-City-of-Cities/P00b-01-MINIMAL-AUTONOMOUS-ROAD-GROWTH.md).
  - Isolated prototype in `experiments/p00b-road-front/`: one city grows roads segment by segment from real fronts on a continuous terrain field; chunks are storage only.
  - Open `/experiments/p00b-road-front/?seed=6202`.
  - Verify: `node scripts/verify-p00b-road-front.mjs` (about 3 min; 43 checks; do not edit source files while it runs).
- **Results:**
  - seeds 6201 / 6202 / 6203: 30 of 30 decisions committed;
  - root-reachable ratio 1; 0 full chunk discards;
  - Chrome reproduces the Node signatures.
- **Known:** grade is checked every 8 m; at 2 m, 1–2 roads per seed reach 8.1–8.5 % (limit 8 %).
- **Proposed next, not started:** P00b-02, a parameter-to-form measurement (document section 12).
- **Legacy Chunk-First Baseline:** G02c / G03c in `experiments/city-of-cities/`, unchanged.

## Earlier entry: P00b — Minimal Autonomous Road-Front Growth

- **Goal:**
  - generate candidate roads from the real road-network front;
  - evaluate them beforehand on a continuous world terrain field (slope and water as costs, before any block or building is generated);
  - use chunks only as spatial storage units.
- **Where:** an isolated new folder, `experiments/p00b-road-front/`. Plan: [P00a section 10](./A-City-of-Cities/P00a-GENERATIVE-CAUSALITY-AUDIT.md).
- **Legacy Baseline:** the existing G02c / G03c code in `experiments/city-of-cities/` stays as the baseline to compare against. Do not change it for P00b.
- **Status:** not started. Start only on a new instruction.

**State at this checkpoint:**

| Item | Status |
|---|---|
| P00a audit | Done; pending human review |
| P00b | Plan only, not implemented |
| G02c-R1 network integrity gate | Implemented and tested; **off by default** (`&integrity=1`); pending human review |
| G02c-R | CONDITIONAL GO |
| G02c-03b | **Not implemented** |
| G02c-R Review Board | **Not completed** (Pending) |
| Node / Chrome network signatures | **4 differ** (Amsterdam, Venice and Lisbon cores, Fez `c_3_-1`; seed 6202); not fixed |
| Human spatial review | Not done for any of G02c-R, G02c-R1, P00a |
| G02c / G03c feature work | Frozen |

## Update 2026-11-04: P00a generative causality audit

- **State:** P-Series started; G02c / G03c feature work is **frozen**.
- **Done:** audit [P00a](./A-City-of-Cities/P00a-GENERATIVE-CAUSALITY-AUDIT.md). Read-only scripts: `node --max-old-space-size=8192 scripts/audit-growth-causality.mjs` (about 6 min) and `node scripts/capture-growth-causality.mjs`.
- **Finding:** the chunk template decides city form; terrain enters as a cell summary and as post-generation repairs; City DNA selects a template and score weights.
- **Proposed, not started:** P00b, a minimal road-front growth prototype in `experiments/p00b-road-front/` (audit section 10).
- **Also done before the freeze:** [G02c-R1](./A-City-of-Cities/G02c-R1-Network-Integrity.md), an opt-in network integrity gate (`&integrity=1`), verified, pending review.
- **Open from G02c-R:** the Review Board and browser check 10 are **Pending**; the Node / Chrome network-signature difference is not fixed.
- **Rule:** do not edit source files while a browser verifier runs (Vite reloads the page).

## Update 2026-11-04: G02c-R road growth milestone review

- **Done:** review only. Report: [G02c-R](./A-City-of-Cities/G02c-ROAD-GROWTH-MILESTONE-REVIEW.md); note: [G02c-R note](./A-City-of-Cities/G02c-R-Road-Growth-Review.md). Measure: `node --max-old-space-size=12288 scripts/review-road-growth.mjs` (about 15 min); browser: `node scripts/review-road-growth-browser.mjs`; board: `node scripts/render-road-review-board.mjs`.
- **Recommendation:** CONDITIONAL GO, pending human review (5 items in section 13).
- **Defects found, not fixed:** unreachable street pieces inside accepted chunks; Amsterdam 6203 core without roads.
- **Not implemented:** G02c-03b. **Not started:** G03c-02.

## Update 2026-11-04: G02c-03a ramp through one junction

- **Done:** opt-in `junctionRamps` (`&junctions=1`). Note: [G02c-03a](./A-City-of-Cities/G02c-03a-Intersection-Aware-Ramp.md). Verify: `node --max-old-space-size=8192 scripts/verify-junction-ramp.mjs` (Node about 17 min).
- **Waiting:** human spatial review. G02c-03b (two junctions) was requested but not started, because its own gate requires G02c-03a to pass review.
- **Known:** the G01 page verifier fails on an outdated saved state (pre-existing since G02b).

## Update 2026-11-03: VIS-01a growth observatory

- **Done:** stage timeline of one real event. Note: [VIS-01](./A-City-of-Cities/VIS-01-Procedural-Growth-Observatory.md). Open `/experiments/city-of-cities/?worldSeed=6202&growthMode=road&grade=baseline&replay=1`. Verify: `node --max-old-space-size=8192 scripts/verify-growth-observatory.mjs`.
- **Waiting:** review of VIS-01a before VIS-01b.

## Update 2026-11-03: G03c-03 urban interface, Phase A

- **Done:** height lineage and continuity analysis. Note: [G03c-03](./A-City-of-Cities/G03c-03-Urban-Interface.md). Verify: `node --max-old-space-size=8192 scripts/verify-urban-interface.mjs`.
- **Finding:** the Chicago drop is the single-centre DNA rule, not a reset. No building changed.

## Update 2026-11-03: G03c-02 inter-city connection

- **Done:** connection planned inside the newcomer's commit. Note: [G03c-02](./A-City-of-Cities/G03c-02-Inter-City-Road-Connection.md). Verify: `node --max-old-space-size=8192 scripts/verify-inter-city-connection.mjs`. View: add `&intercity=1`.
- **Finding:** no real connection; the blocker is that a ramp must end before the first junction.
- **Next fix proposed:** G02c-03 ramps through a junction.
- **Seed search:** finished, 17 of 30 seeds become adjacent by growth.

## Update 2026-11-02: G03c-01 natural encounters

- **Done:** detection after every commit. Note: [G03c-01](./A-City-of-Cities/G03c-01-Emergent-Urban-Encounter.md). Verify: `node --max-old-space-size=8192 scripts/verify-emergent-encounter.mjs`. View: `/experiments/city-of-cities/?growthMode=road&grade=baseline&emergent=1`.
- **Finding:** one adjacency on the known seeds (6202, Chicago × Fez), adaptation proposed, not connected.
- **Seed search:** `node --max-old-space-size=8192 scripts/search-emergent-encounters.mjs 6204 30` (about 5 min per seed).

## Update 2026-11-02: G02c-02 grade-aware ramps

- **Done:** ramps in the uncommitted chunk, joins continuous in height and graph. Note: [G02c-02](./A-City-of-Cities/G02c-02-Grade-Aware-Road-Growth.md). Verify: `node --max-old-space-size=12288 scripts/verify-grade-aware-growth.mjs` (slow: hours for the full Node part). View: `/experiments/city-of-cities/?growthMode=road&grade=baseline`.
- **Key fact:** every old height step was the raw terrain seam.
- **Risk:** free growth stalls (6201: 7 chunks, 6203: 1).

## Update 2026-11-01: G02c-01 road-driven growth

- **Done:** real road fronts as scheduler candidates, opt-in by `growthMode: 'road'`. Note: [G02c-Road-Driven-Growth](./A-City-of-Cities/G02c-Road-Driven-Growth.md). Check with `node --max-old-space-size=8192 scripts/verify-road-driven-growth.mjs`. View at `/experiments/city-of-cities/?growthMode=road`.
- **State:** pending review, uncommitted, on `experiment/procedural-growing-world`. Not on `main`, not on the site.
- **Next decision:** what to do with the road ends that meet in the image but are not joined (41 on seed 6202), before G03c.
- **Careful:**
  - `verify-morph-growth.mjs` and `verify-urban-encounter.mjs` with `--node-only` overwrite their evidence and clear its browser record. Restore the file after a regression run.
  - `verify-inspector-docs.mjs` reports 3 needs-review items until the summaries are re-read against the changed files.

## Update 2026-11-02: WEB-01 frozen, back to growth research

- **Next work:** G02c / G03c: road-first growth and encounters in the multi-city scheduler, with morphological continuity. Start from the [G02b note](./A-City-of-Cities/G02b-Morphological-Growth.md) and the [G03b note](./A-City-of-Cities/G03b-Urban-Encounter.md), then the [Research Compass](./A-City-of-Cities-Research-Compass.md) and compass §1. Code: `experiments/city-of-cities/`. Choose the single task first; it is not chosen yet.
- **Website:** https://gameeeee-zc626.web.app, commit `ad6acd6`, tag `release/city-of-cities-web-v1`. Maintenance only: see [WEB-01 summary](./A-City-of-Cities/WEB-01-Interactive-Research-Website.md).
- **Careful:** a push to `main` deploys. Develop on `experiment/procedural-growing-world`.
- **If generators change:** the bake stops when output differs from the saved state. That is expected for new behaviour: keep the released replay until a new verified run exists.
- **Still with a person:** sign [Algorithm-Review.md](./A-City-of-Cities/Algorithm-Review.md) (0 of 26), and try Firefox, Safari, a real phone, an ordinary laptop.
- **Rollback until about 2026-12-02:** `firebase hosting:clone gameeeee-zc626:pre-web01-backup gameeeee-zc626:live`.

## Update 2026-11-02: WEB-01e

- **Preview:** https://gameeeee-zc626--web01e-rc1-jt90taw2.web.app (commit `84488ab`, channel `web01e-rc1`, expires after 14 days). Production and `main` are unchanged.
- **Branch:** `experiment/procedural-growing-world`, pushed.
- **To do by a person:** watch the film; sign [Algorithm-Review.md](./A-City-of-Cities/Algorithm-Review.md) (0 of 25 signed); test a real phone and an ordinary laptop, plus Firefox and Safari.
- **Do not:** merge to `main` (it deploys automatically) or open a pull request (it creates another preview) before that review.
- **If generators change:** run `node scripts/bake-film-world.mjs`, `node scripts/record-film-part2.mjs`, `node scripts/verify-inspector-docs.mjs`. Check a deployed copy with `node scripts/verify-preview.mjs <url>`.
- **Open from before:** two root PNGs are deleted in the working tree, origin unknown, not committed.

## Update 2026-11-01: WEB-01

The site now opens on the Interactive Procedural Film. Run `npm run dev` and open `http://localhost:5173/`. Check it with `node scripts/verify-procedural-film.mjs`. Not deployed, not committed. Next: review the film in a browser, then WEB-01c. Full record and known issues: log entries WEB-01 and WEB-01b-R1 (speed, Watch / Inspect, Algorithm Inspector; press I in the film), and WEB-01c (Part II: recorded world and case study). Log entry WEB-01d adds the Guided Tour and the Inspector audit: run `node scripts/verify-inspector-docs.mjs` after changing a generator. If the generators change, re-run `node scripts/bake-film-world.mjs`; it stops if the output no longer equals the saved verified state.

## Hand-off 2026-10-28

Open this page first next session. It is a summary, not a second compass:

- **Stage status:** [project compass](./FINAL-EXPERIMENT-LOG.md) §1 and §5.
- **Research framing:** [A City of Cities — Research Compass](./A-City-of-Cities-Research-Compass.md).

### A. Where the project stands

**Research mainline:** *A City of Cities — The Emergence of a Plural Urban World through Procedural Growth.* Six cities (Venice, Manhattan, Fez, Amsterdam, Lisbon, Chicago) start from their own core chunks and grow chunk by chunk. The world map is the outcome, not a preset 3 × 3 layout.

| Stage | Status | Note / log entry |
| --- | --- | --- |
| G00 Preserve & Recover | Done (checkpoint `79687a0`) | log G00 |
| G00-R Research Compass | Written, pending review | [Research Compass](./A-City-of-Cities-Research-Compass.md), log G00-R |
| G01 Multi-Origin Initialization | Implemented, verified on seeds 6201 / 6202 / 6203, pending review | [G01 note](./A-City-of-Cities/G01-Multi-Origin-Initialization.md) (§11 = placement v2 fix), log G01-MO, G01-FIX |
| G02 Procedural Urban Growth | Implemented, verified (Node + browser, 30 steps, three seeds), pending review | [G02 note](./A-City-of-Cities/G02-Procedural-Urban-Growth.md), log G02, G02-V |
| G02b Morphological Growth (road-first, one city) | Implemented, verified (seed 6201: Manhattan, Fez; Chicago failure path), pending review | [G02b note](./A-City-of-Cities/G02b-Morphological-Growth.md), log G02b |
| G03a Urban Territory & Spatial Relationships | Implemented, verified (6201 / 6202 / 6203, 0 / 10 / 30 steps), pending review | [G03a note](./A-City-of-Cities/G03a-Urban-Territory.md), log G03a |
| PRESENTATION-01 class film | Done: 75 s MP4, real output of seed 6201 | [presentation/city-of-cities/README.md](../../presentation/city-of-cities/README.md), log PRESENTATION-01 |
| G03b Urban Encounter & Morphological Negotiation (Chicago × Fez, test fixture) | Implemented, verified (seed 6201, Node + browser), pending review | [G03b note](./A-City-of-Cities/G03b-Urban-Encounter.md), log G03b |
| G03c–G05 | Not started (encounters in the scheduler proposed in the G03b note §10) | — |

**Earlier, exploratory:** the growth prototype `/experiments/growing-world/` (log G01, 2026-10-27) stays runnable and is superseded by `/experiments/city-of-cities/`. The static 3 × 3 World Grid, Terrain Seam and City Influence experiments are unchanged and are history.

**Nothing has been accepted yet.** Passing verifiers are data checks, not a spatial review.

### B. Git

- **Branch:** `experiment/procedural-growing-world`, local only, **not pushed**; `main` and the public site are unchanged.
- **Commits today:**
  - `79687a0`: G00 checkpoint (07.1 / 07.1a)
  - `c3e2e5f`: growth prototype + Research Compass
  - `69b3a1f`: G01 Multi-Origin Initialization
  - `91efb1e`: G02 + G01 placement v2
- **Uncommitted:** the whole `presentation/` folder (film tooling, poster, storyboard, `capture-config.json`, this hand-off and the log entry). The MP4 (73.9 MB) and the decoded check frames are git-ignored by `presentation/city-of-cities/.gitignore`.
- **Still open from M06:** the root files `terrain-seam-overview.png` and `terrain-seam-topology.png` are deleted in the working tree but not staged (origin unknown). Decide: `git restore` them or commit the deletion.

### C. Start again tomorrow

```bash
npm run dev            # Vite; open the URLs below (use 127.0.0.1 if localhost does not resolve)
```

| What | URL / command |
| --- | --- |
| G01 + G02 world (origins, Grow one / multiple steps, frontier, territory, history, save / load) | <http://127.0.0.1:5173/experiments/city-of-cities/> (add `?worldSeed=6202`, or `&steps=10` to grow on load) |
| Growth prototype (2026-10-27, history) | <http://127.0.0.1:5173/experiments/growing-world/> |
| Static 3 × 3 World Grid (history) | <http://127.0.0.1:5173/experiments/world-grid/> |
| Film render page (preview) | <http://127.0.0.1:5173/presentation/city-of-cities/>, then `await __film.prepare()` and `__film.renderFrame(seconds)` in the console |
| The film | `presentation/city-of-cities/A-City-of-Cities.mp4`; re-export with `node presentation/city-of-cities/capture.mjs` (≈ 3 min) |
| G01 verifier | `node scripts/verify-city-of-cities.mjs` (≈ 6 min; `--browser-only` reuses the Node record) |
| G02 verifier | `node scripts/verify-city-growth.mjs` (≈ 25 min; `--node-only`, `--browser-only`, `--seeds=6201`) |
| G03a verifier | `node scripts/verify-city-territory.mjs` (≈ 25 min; same flags) |
| G02b verifier | `node --max-old-space-size=8192 scripts/verify-morph-growth.mjs` (≈ 8 min; `--node-only`, `--browser-only`) |
| G03b verifier | `node --max-old-space-size=8192 scripts/verify-urban-encounter.mjs` (≈ 5 min; `--node-only`, `--browser-only`); page `?fixture=compatible` / `incompatible` / `barrier` |
| Single-chunk regression | `node scripts/verify-city-dna.mjs`, then restore its re-rendered 06.1 files with `git checkout -- docs/assets/screenshots/procedural-mini-world/06-1-*.png experiments/seed-terrain/evidence/city-dna-comparison.json` |
| Docs link check | `node scripts/verify-markdown-links.mjs` |

**The dev server does not survive a closed session;** start it again each time.

### D. Known open problems (all recorded, none fixed)

1. **G02 near-fixed quotas.** The scheduler bid term 1 / (1 + chunks grown) dominates: Manhattan and Chicago reach 8 chunks on every seed. Suitability decides *where* a city grows more than *how much*.
2. **Empty chunks.** Some Amsterdam chunks (including the 6203 core) generate 0 buildings. Neither placement nor growth checks generator output.
3. **Trapped city.** On 6203 Venice ends with 0 eligible candidates.
4. **G01 placement v2 trade-off.** Water-required cities often get river-valley sites with lower suitability (0.43–0.50).
5. **Seams.** 0 continuous shared edges, 94–127 unpaired road ports; the cliffs between chunks are visible in the film.
6. **Performance.** Generation is synchronous (2–8 s UI pause per step); about 15 MB per rendered chunk; no unloading.
7. **Film.** It depends on the mp4-muxer CDN for re-export (FFmpeg is not installed). The parcels stage uses a presentation-only grey for interior land. One tag briefly overlaps geometry near 66 s.

### E. Next single task (to choose after the class)

- **First:** review G01-FIX, G02, G03a and the film; decide whether to commit `presentation/` and the uncommitted G03a work.
- **Then one of:**
  - (a) the G02 scheduler quota decision;
  - (b) a generator viability check (`nonViable` chunks);
  - (c) start G03 Territory & Encounter (Research Compass §8).
- **Rules (AGENTS.md):** one task at a time; no G03 before the review.

---

*Previous hand-off (M06, 2026-10-21), kept as history:*

> Written 2026-10-21 (release M06). Open this first when you return to VS Code / Codex / Claude Code. Stage authority stays the [project compass](./FINAL-EXPERIMENT-LOG.md) §1 and §5; this page is the practical entry point.

## 1. Where the project stands

- **Stage:** T7 (≥ 3 tiles joined, delivery) — World Grid seams. Tasks 06.3b (road seam), 06.3a-R (macro-ramp terrain), 06.3a-R2 (core-preserving terrain, now the default), 06.3c (seam classification) are **implemented and verified, all Pending review**. Nothing in T1–T7 is accepted yet; the midterm review decisions are still open.
- **What works now (world seed 6201, W 128):** 12 / 12 shared edges one continuous surface (Δh 0, 4 / 4 corners); chunk cores unchanged; 5 smooth seams + 7 valid escarpments, 0 candidates, 0 failures; 17 cross-chunk road joins on smooth edges; every chunk's city layers rebuilt on the stitched network.
- **Full record:** [FINAL-EXPERIMENT-LOG.md](./FINAL-EXPERIMENT-LOG.md) entries 06.3b, 06.3a-R, 06.3a-R2, 06.3c, M06.

## 2. Git

| Item | Value |
| --- | --- |
| Working branch | `experiment/terrain-seam` (pushed to `origin`) |
| Release commit | `1f63e6f` — "M06 checkpoint: World Grid seams, terrain coordination, World State checkpoint" (also `main`, fast-forward) |
| Hand-off commit | the commit that adds this page, on `experiment/terrain-seam` only (documentation; `main` stays at `1f63e6f` so no second deployment) |
| Left uncommitted on purpose | deletion of `terrain-seam-overview.png` and `terrain-seam-topology.png` at the repository root — origin unknown, the files are still in Git. Decide: `git restore` them, or commit the deletion. |

## 3. Public site

- **URL:** <https://gameeeee-zc626.web.app> · World Grid: <https://gameeeee-zc626.web.app/experiments/world-grid/> · with the saved world: <https://gameeeee-zc626.web.app/experiments/world-grid/?checkpoint=default>
- **Deployed by:** GitHub Actions "Deploy to Firebase Hosting on merge", run 39550615439 (push of `1f63e6f` to `main`), success 2026-10-21 05:38:43 UTC. Firebase project `gameeeee-zc626` (unchanged, no manual deploy).
- **Verified on the public URL (2026-10-21 05:39 UTC):** `verify-world-checkpoint` 7 / 7, `verify-live-release` 10 / 10, `verify-hosted-experiments` all routes, 0 browser errors.

## 4. Saved World State

- **File:** [experiments/world-grid/checkpoints/world-6201-checkpoint-v1.json](../../experiments/world-grid/checkpoints/world-6201-checkpoint-v1.json) — `procedural-mini-world/world-checkpoint`, version 1: world seed 6201, transition width 128 m, variation 0.5, terrain `coordinated` (06.3a-R2 + 06.3c), roads `joined`; the 3 × 3 layout with grid coordinates, origins, landforms, terrain seeds, City IDs and Auto / Manual / Empty mode; the parameters and version labels of every rule set; the expected signatures of all 9 chunks and the 12 seam classes. No meshes: the world is regenerated from seeds and configuration.
- **Restore:** open `/experiments/world-grid/?checkpoint=default` (bundled file), or GUI **Load world checkpoint** and pick the JSON. The panel's *Saved config* line reports "reproduced: all signatures match" or the mismatches. **Export world checkpoint** downloads the current world in the same format. The older **Save / Restore city config** (browser localStorage) still works across a page reload.
- **Code:** [worldCheckpoint.js](../../experiments/world-grid/worldCheckpoint.js) (wraps `serialiseWorld` / `restoreWorld` from [worldConfig.js](../../experiments/world-grid/worldConfig.js)).

## 5. Recent results

![Public site: the saved world loaded from the checkpoint (seed 6201, W 128)](../assets/screenshots/procedural-mini-world/m06-live-world-checkpoint-after.png)

![Public site: seam debug at the mountain | plain escarpment (x 0, z −512)](../assets/screenshots/procedural-mini-world/m06-live-seam-debug.png)

More: [06.3c seam classes](../assets/screenshots/procedural-mini-world/06-3c-seam-classes-overall.png), [06.3a-R2 cross-sections](../assets/screenshots/procedural-mini-world/06-3a-r2-sections.png), [06.3b road pairs](../assets/screenshots/procedural-mini-world/06-3b-road-pair-closeup-compare.png).

## 6. Open problems

- **Seam:** at W 64 mountain scarps exceed 75° (candidates: need cliff geometry); the 75° / 1 m / 2° thresholds are assumptions; no `incompatibleLevels` case has occurred yet.
- **Water:** sea enters plain bands lowered toward a sea-held corner; rivers end at chunk edges (no river joins); band shorelines move more at W 256.
- **Road:** the road seam joins smooth edges only; passable stretches on scarp edges are not used; Amsterdam on coast chunk_-1_1 (seed 6201) generates 0 km of road and 0 buildings.
- **Tunnel:** known 05.1b-2 defect (world seed 6202, chunk_0_-1, Chicago: open cut, isolated, not fixed); tunnel algorithm frozen.
- **Data:** auto-matched City DNAs follow the coordinated terrain (band correction), not the datum shift (audit exact).

## 7. Next single task

**Decide one of the two 06.3c follow-ups** (your decision, then one task): (a) dedicated geometry for scarps steeper than 75° (cliff mesh) — files `experiments/world-grid/TerrainCoordinator.js`, `SeamClassifier.js`; or (b) let the road seam use passable stretches on escarpment edges — file `experiments/world-grid/RoadSeam.js`. Before either: record the review decisions for 06.3b–06.3c in the compass.

## 8. Start the project locally

```text
cd <repository root>                     (the folder with AGENTS.md, under D:\Documents\GitHub\)
git switch experiment/terrain-seam      (already the checked-out branch)
npm run dev                              (VS Code terminal; bundled Node: .tools\node-v24.19.0-win-x64)
```

- Verified on 2026-10-21 after stopping every server: a fresh `npm run dev` (bundled Node 24.19, Vite 7.3.6) is ready in 0.3 s and `node scripts/verify-world-checkpoint.mjs http://localhost:5173` passes 7 / 7 (the saved world is reproduced exactly).
- `dev.cmd` could not be verified from the agent shell: a newly started `cmd` reported "dev.cmd is not recognized" when launched there, probably because of the full-width character at the end of the repository folder name. If double-clicking `dev.cmd` fails for you as well, use `npm run dev` (or rename the folder to ASCII in a separate, deliberate step).

- Local pages: <http://localhost:5173/> (hub), <http://localhost:5173/experiments/world-grid/> (World Grid), `?checkpoint=default` for the saved world, `?seams=1` for the seam debug layer, `?terrain=harmonized|macroRamp|raw` and `?roads=independent` for earlier variants, <http://localhost:5173/experiments/seed-terrain/> (single chunk).
- Verifiers (each starts its own Vite server): `node scripts/verify-seam-classes.mjs`, `verify-terrain-coordinator.mjs`, `verify-road-seam.mjs`, `verify-world-grid.mjs`; release checks against any URL: `node scripts/verify-world-checkpoint.mjs <url>`, `verify-live-release.mjs <url>`, `verify-hosted-experiments.mjs <url>`. Most verifiers overwrite their evidence files and screenshots — back them up or restore with Git afterwards.
- Deployment: push to `main` deploys automatically (GitHub Actions); do not also run `firebase deploy`.
