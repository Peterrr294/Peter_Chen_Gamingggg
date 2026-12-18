# Procedural Mini World — Final Experiment Log

> This file is the single master record of experiments for this semester's final procedural-world project. Each completed stage records its goal, operations, evidence, conclusion, failures, and next step here. It does not replace the technical notes beside the code, and it is not mixed with the old Assignment 1 checklist. (Sections originally written in Chinese were translated to English on 2026-10-20; the original wording is in Git history, commit `7b21c3e`.)

## 1. Project Status

- **Project type:** a controllable procedural world, not a traditional game
- **Restructure start date:** 2026-10-17
- **Pipeline (from 2026-10-18, Terrain-first):** Seed terrain → geographic feature detection → City DNA matching → road network → parcels → building extrusion. Terrain is generated city-neutral first; City DNA is matched to detected features instead of being imposed on a fixed city-shaped tile.
- **Current stage (2026-10-19):** Midterm review. T1–T6 implemented, T7 partial (see §5); all pending review.
- **Current state:** T1 implemented in `experiments/seed-terrain/` (entries 02.2–02.4; frozen 1024 m chunk, 4 landform algorithms, adjustable transition weight field); T2 terrain analysis (02.5), T3 terrain-to-City-DNA matching (02.6), T4 road / canal network (03.1), mountain roads + tunnels (03.2), T5 urban blocks (04.1), organic / canal-street loop closure (03.3), block refinement (04.1b), road-oriented parcels (04.2), grey-box buildings (05.1), closed solid terrain (05.1b-1), tunnel excavation (05.1b-2), City DNA 3 → 6 by configuration (06.1: + Chicago, Amsterdam, Lisbon), the 3 × 3 World Grid with per-chunk City ID and seam detection (06.2), and multi-chunk terrain / water seam harmonisation with unresolved-edge reporting (06.3a) implemented. All pending review. Stage 0 research outputs (00.2, 00.3, 01.1) and 02.1 Manhattan greybox remain pending review. Deployed to Firebase Hosting (M01); GitHub knowledge base and `main` updated (M02, M02b); Midterm Review entry: [midterm-review/00-midterm-review.md](./midterm-review/00-midterm-review.md) (M03).
- **Update (2026-10-20, task 06.3 by user instruction):** world development resumed. 06.3a re-verified (verifier passes, numbers reproduced); 06.3b cross-chunk road network seam implemented, pending review (entry 06.3b in §7).
- **Update (2026-10-21, task 06.3a-R by user instruction):** world-coherent terrain (global macro base + shared boundary surface) implemented as the default World Grid terrain, pending review (entry 06.3a-R in §7). 06.3a (`?terrain=harmonized`) and 06.2 (`?terrain=raw`) stay runnable.
- **Update (2026-10-21, task 06.3a-R2 by user instruction):** core-preserving world terrain (world datum + band-only seam correction) is now the default World Grid terrain, pending review (entry 06.3a-R2 in §7). 06.3a-R stays runnable as `?terrain=macroRamp`, 06.3a as `?terrain=harmonized`, 06.2 as `?terrain=raw`.
- **Update (2026-10-21, task 06.3c by user instruction):** seam classification (geometry / landform / hydrology / transport per shared edge) added to the World Grid; R2 corner pin shortened to one band width. Pending review (entry 06.3c in §7).
- **Update (2026-10-21, release M06):** checkpoint commit `1f63e6f` on `experiment/terrain-seam` and `main`, deployed by CI to <https://gameeeee-zc626.web.app>; World State saved in `experiments/world-grid/checkpoints/world-6201-checkpoint-v1.json`. Hand-off: [NEXT_SESSION.md](./NEXT_SESSION.md).
- **Update (2026-10-21, task 07.1 by user instruction):** City Influence & Fusion — one source city invades one neighbouring chunk (network switch per edge, parcel and building rules blended by weight; terrain, water, tunnels and other chunks unchanged). Pending review (entry 07.1 in §7).
- **Update (2026-10-21, task 07.1a by user instruction):** City Influence is now a formal experiment line of T7 (blend), no longer a forbidden item. 07.1a adds an opt-in spatial identity mode (geometry ids, random streams keyed by worldSeed + stable identity) so that unaffected areas stay identical under invasion; legacy ids stay the default and keep every verified signature. Pending review (entry 07.1a in §7).
- **Update (2026-10-27, G00 by user instruction):** checkpoint commit `79687a0` on `experiment/terrain-seam` preserves the 3 × 3 World Grid, Terrain Seam and City Invasion & Fusion work (07.1, 07.1a) with evidence and screenshots; new work continues on branch `experiment/procedural-growing-world`.
- **Research mainline (from 2026-10-27, by teacher feedback): Multi-Origin Procedural Urban Growth.** The world is no longer a static assembly of pre-placed chunks (06.2–07.1a) but the result of a process: six City DNAs each start from one core chunk and grow outward chunk by chunk; map size, city territories and boundaries emerge from the growth rules (terrain-first scores, fair scheduling, first-occupant ownership). Reason: in a fixed 3 × 3 grid the world size, the neighbourhoods and the city boundaries were decided before any rule ran, so they could not be studied as outcomes. The static World Grid and the City Influence line stay runnable as earlier experiments.
- **Update (2026-10-27, task G01 by user instruction):** `WorldGrowthController` + Growth Debug UI in `experiments/growing-world/` — six city cores, one chunk per step from a growth frontier, save / load and continuation; verified on 3 world seeds. Pending review (entry G01 in §7).
- **Update (2026-10-28, task G00-R by user instruction):** research framing re-established as **A City of Cities — The Emergence of a Plural Urban World through Procedural Growth** in [A-City-of-Cities-Research-Compass.md](./A-City-of-Cities-Research-Compass.md). That page is the authority for question, theory, World / City / Chunk levels, hypotheses H1–H3, experiments A–C and the G00–G05 roadmap; this section and §5 stay the authority for stage status. Roadmap mapping: the entry logged as G01 (2026-10-27) covers roadmap G01 and a baseline of G02.
- **Update (2026-10-28, task G01-MO by user instruction):** roadmap G01 Multi-Origin Initialization implemented as `experiments/city-of-cities/` (World Context, City Origins, independent core chunks, origin suitability, World State v1, no growth). Verified on 3 seeds; pending review (entry G01-MO). It replaces the proposed G01-R. The 2026-10-27 growth prototype stays runnable as an earlier exploratory experiment.
- **Update (2026-10-28, task G02 by user instruction):** growth frontier, suitability, scheduler and single-step growth implemented in `experiments/city-of-cities/`; Node verification passed on seeds 6201 and 6203 (30 steps). **Stopped:** seed 6202 cannot initialise six cities because of a G01 origin-screen defect (entry G02). Browser stage, screenshots and the G02 note pending.
- **Update (2026-10-28, tasks G01-FIX and G02-V by user instruction):** G01 origin placement v2 (water-aware screen, waterfront check, bounded expansion, atomic failure) fixes seed 6202; G01 re-verified on 6201 / 6202 / 6203; G02 verified on all three seeds in Node and the browser up to 30 steps. Both pending review (entries G01-FIX, G02-V).
- **Update (2026-10-28, task PRESENTATION-01 by user instruction):** 75 s class film *A City of Cities* rendered from the real seed-6201 world (G01 origins + 30 verified G02 steps) in `presentation/city-of-cities/`; no generator, experiment or deployment changed (entry PRESENTATION-01). Day hand-off in [NEXT_SESSION.md](./NEXT_SESSION.md).
- **Update (2026-10-28, task G03a by user instruction):** urban territory and spatial-relationship analysis layer (`TerritoryModel`) on top of G02: world spatial states, territories, boundary classes, inter-city adjacencies, relationship graph, metrics; verified on 6201 / 6202 / 6203 (entry G03a). Growth, placement and generation unchanged.
- **Update (2026-10-28, task G02b by user instruction):** principle added to the compass: **Growth is the extension of urban structure, not the replication of isolated city chunks.** Road-first morphological growth implemented as a minimum viable experiment (Manhattan grid, Fez organic, Chicago failure path) on seed 6201 and verified; default G01 / G02 generation unchanged (entry G02b).
- **Update (2026-10-28, task G03b by user instruction):** Urban Encounter & Morphological Negotiation implemented as a Chicago × Fez minimum experiment on a hand-placed **test fixture** (seed 6201, three scenarios: connection, pending plan, separation) and verified in Node and the browser; default G01 / G02 / G02b generation unchanged (entry G03b).
- **Update (2026-11-01, task WEB-01a / WEB-01b by user instruction):** the website is restructured around an Interactive Procedural Film (`experiments/procedural-film/`, new read-only playback layer): one real chunk from terrain to buildings, six verified city configurations, main navigation Explore the World / The Process / Urban Identities / Research / Archive. No generator changed; all old routes keep working. Implemented and verified in a local browser, pending review, **not deployed** (entry WEB-01). WEB-01c (multi-city film) and WEB-01d not started.
- **Update (2026-11-01, task WEB-01b-R1 by user instruction):** six playback speeds, Watch / Inspect modes and a semi-transparent Algorithm Inspector added to the film; debug layers and object picking read the same scene. No generator changed. Verified in a local browser, pending review, **not deployed** (entry WEB-01b-R1).
- **Update (2026-11-01, task WEB-01c by user instruction):** the film now has two chapters. Part I is the live single chunk; Part II replays the recorded world of seed 6201 (six origins, 30 growth steps) and the Chicago × Fez controlled case study, on one timeline. No generator changed. Verified in a local browser, pending review, **not deployed** (entry WEB-01c).
- **Update (2026-11-02, task WEB-01d by user instruction):** the site is organised as an exhibition: a Guided Tour of six chapters on the existing timeline, four main navigation entries with Archive apart, scale-based camera presets, a Research page with methods and a collapsed archive, an audit that ties the Inspector to the source code, and a light view for slow devices. No generator changed. Verified in a local browser, pending review, **not deployed** (entry WEB-01d).
- **Update (2026-11-02, task WEB-01e by user instruction):** first public preview. Branch pushed; site commit `84488ab` deployed to Firebase Preview Channel `web01e-rc1` (https://gameeeee-zc626--web01e-rc1-jt90taw2.web.app), expiring after 14 days. Production Hosting and `main` are unchanged. Part II has three viewing levels. Pending review (entry WEB-01e).
- **Update (2026-11-02, task WEB-01f by user instruction):** WEB-01 is complete as a stage and in Maintenance Mode ([summary](./A-City-of-Cities/WEB-01-Interactive-Research-Website.md)). Release details: entry WEB-01f.
- **Update (2026-11-01, task G02c-01 by user instruction):** the multi-city scheduler can take its candidates from real road fronts (opt-in `growthMode: 'road'`), with Plan → Generate → Validate → Commit. Default G01 / G02 path unchanged. Verified on 6201 / 6202 / 6203, pending review (entry G02c-01).
- **Update (2026-11-02, task G02c-02 by user instruction):** grade-aware road connection: ramps with sampled vertical alignment in the uncommitted chunk, joins continuous in height and graph; the old 3 m steps were all terrain seams (entry G02c-02). Default paths and G02c-01 unchanged. Pending review.
- **Update (2026-11-02, task G03c-01 by user instruction):** natural encounters are detected inside real six-city growth (6 % ramp plan); one adjacency on the known seeds (6202, Chicago × Fez, adaptation proposed); nothing connected (entry G03c-01). Pending review.
- **Update (2026-11-03, task G03c-02 by user instruction):** inter-city connection planned inside the newcomer's commit; no connection in real growth (6202 / 6209 / 6215) and none Connected in the controlled cases; blocker: ramps end before the first junction (entry G03c-02). Pending review.
- **Update (2026-11-03, task G03c-03 by user instruction):** Phase A: the Chicago 171 m / 38 m drop is a continuous single-centre gradient, not a chunk reset; every building height is decomposed and reproduced (41,755 of 41,755); no height changed; inter-city interfaces classified (no connected type) (entry G03c-03). Pending review.
- **Update (2026-11-03, task VIS-01a by user instruction):** stage timeline of one real growth event in the World Viewer, every stage labelled recorded / reconstructed / presentation; browser 16 of 16 (entry VIS-01a). Pending review.
- **Update (2026-11-04, tasks G02c-03a / G02c-03b gate by user instruction):** ramps may pass one junction (opt-in); G02c-03a verified in Node and the browser. G02c-03b not started: its brief requires G02c-03a to pass first, and this stage stops for human review (entry G02c-03a). Pending review.
- **Update (2026-11-04, task G02c-R by user instruction):** road growth milestone review (review only, no generator change). Recommendation CONDITIONAL GO; two defects recorded, not fixed (unreachable street pieces accepted; Amsterdam 6203 core without roads); G02c-03b NOT IMPLEMENTED (entry G02c-R). Pending review.
- **Update (2026-11-04, task G02c-R1 by user instruction):** opt-in network integrity gate (`&integrity=1`); all root-reachable ratios 1 on 6202 / 6203; 6201 unchanged (entry G02c-R1). Pending review. Then frozen by P00a.
- **Update (2026-11-04, task P00a by user instruction):** P-Series started; G02c / G03c feature work frozen. Generative causality audit done; three architectural bottlenecks and a P00b prototype proposed (entry P00a). Pending review.
- **Update (2026-11-04, task P00b-01 by user instruction):** isolated road-front growth prototype; 43 of 43 checks; not committed (pending review) (entry P00b-01).
- **Update (2026-11-04, task P00b-02a by user instruction):** grade fix P00b-01R plus a 27-run parameter sweep; not committed (pending review) (entry P00b-02a).
- **Update (2026-11-04, task P01-00 by user instruction):** road-to-plot audit and a proposed RoadGraph → Block interface, verified on real P00b output and fixtures; not committed (entry P01-00).
- **Update (2026-11-04, task P00b-02b by user instruction):** valid road intersections and edge splits (opt-in); loops now also emerge from junctions; not committed (entry P00b-02b).
- **Update (2026-11-04, task P01-01a by user instruction):** the P01-02a hard gate failed (no P01-01a); the user chose P01-01a first. Formal road-derived blocks with stored road widths, validity suite and ledger; not committed (entry P01-01a).
- **Update (2026-11-07, task P01-02a by user instruction):** the P02-01b hard gate failed (no parcels, no buildings); the user chose P01-02a first. Frontage-based parcels on real blocks, with ledger; not committed (entry P01-02a).
- **Update (2026-11-07, task P02-02a by user instruction):** behavioral city DNA on the verified layers (roads, blocks, parcels); buildings and feedback Pending; not committed (entry P02-02a).
- **Update (2026-11-07, task P02-02b Lite by user instruction):** Lisbon data profile on the shared engine; 3 cities × 3 seeds; not committed (entry P02-02b Lite).
- **Update (2026-11-07, task P03-00 Lite by user instruction):** two cities in one world on the shared engine; not committed (entry P03-00 Lite).
- **Update (2026-11-07, task R00 by user instruction):** P03 paused; audit of the original growth system against the P-Series; terrain on demand in the P00b viewer; not committed (entry R00).
- **Update (2026-11-08, task WORLD-01 by user instruction):** final direction set to the terrain-first growing world on the G-Series viewer; minimal fixes; not committed (entry WORLD-01).
- **Update (2026-11-08, task WORLD-02 by user instruction):** Manhattan and Fez grow in the continuous world; organic growth starts at the parent entry; not committed (entry WORLD-02).
- **Update (2026-11-08, task WORLD-03 by user instruction):** Venice grows in the continuous world with its original canal strategy; not committed (entry WORLD-03).
- **Update (2026-11-08, task WORLD-04 by user instruction):** one growing-world entry with Manhattan, Fez and Venice; integration verified with 3 recorded FAILs; not committed (entry WORLD-04).
- **Update (2026-11-09, task WORLD-04b by user instruction):** boundary transition band along edges shared with committed neighbours; verified; not committed (entry WORLD-04b).
- **Update (2026-11-10, tasks ORIGIN-01 to ORIGIN-04 by user instruction):** origin-driven growing world with one origin city and a Local Urban DNA per region; not committed (entries ORIGIN-01, ORIGIN-02 / 03 / 04).
- **Update (2026-11-18, GROWTH-02B continuation by user instruction):** retained the existing contextual morphology implementation and completed its missing realised-courtyard fallback, spatial evidence, raw case geometry, verification and hand-off. See the GROWTH-02B entry in §7 and [verification report](./A-City-of-Cities/GROWTH-02B-VERIFICATION.md). No GROWTH-03 implementation, commit or deployment.
- **Update (2026-11-19, PLAY-01A by user instruction):** implemented an isolated continuous-growth browser prototype with one-parcel Touch/Pull commits, explicit Seed/origin-DNA configuration, three preserved session worlds, gesture Undo and exact replay. Node 37/37 and browser 25/25 pass; human review pending. [Tests and local URL](./A-City-of-Cities/PLAY-01A-PLAYABILITY-TESTS.md). No WFC, new morphology grammar, terrain transformation or deployment.
- **Update (2026-11-19, PLAY-01B by user instruction):** isolated responsive-growth continuation with worker-prepared bitmap layers, retained-world switching, 90 ms incremental input and actual Manhattan/Venice cores in one continuous world. Node 28/28 and browser 22/22 pass; inter-city graph integration and organic terrain-front reveal are not passed. [Verification and limits](./A-City-of-Cities/PLAY-01B-VERIFICATION.md). No legacy source changes, commit or deployment.
- **Update (2026-11-21, PLAY-01C by user instruction):** presentation-only growth frontier and discovery layer over PLAY-01B. Unexplored, revealed terrain, growing and established states are separated, with a world-space discovery mask, solver-faithful influence preview and a progressive survey front. Geometry hashes are identical to PLAY-01B; browser 26/26, production 4/4 (entry PLAY-01C).
- **Update (2026-11-21, PLAY-01D by user instruction):** discovery coverage derived from committed streets, buildings and surveys instead of region squares, plus one Manhattan-to-Venice transition generated through the shared generators: a world-space DNA field, explicit topology negotiation and numbers blended per position. Node 15/15, browser 15/15, production 5/5 (entry PLAY-01D).
- **Update (2026-11-21, PLAY-01E by user instruction):** cartographic world interface (full rectangular loaded terrain, graticule, compass, scale bar, Easting/Northing) and negotiation-v2. Grid continuity is kept; Venice enters as block lanes, lot grain and waterfront streets; one verified hybrid block organisation in `c_-3_1`. Node 15/15, browser 17/17, production 5/5 (entry PLAY-01E).
- **Update (2026-11-22, CITY-01 by user instruction):** Multi-Origin World Composer replaces origin-driven single-city expansion as the primary multi-city experiment. The player places Manhattan and Venice on one shared terrain (4,096 m minimum separation, terrain-validated); both establish independently and grow toward each other through the same pipeline; the meeting region is negotiated and joined by verified cross-city roads. Node 23/23, browser 14/14, production 4/4 (entry CITY-01).
- **Update (2026-11-22, CITY-02A by user instruction):** Ocean Seed Germination vertical slice. The world starts as ocean; planted DNA seeds raise real land through versioned Terrain Genesis events (bounded, validated against committed cells, reversible, deterministic); cities are founded and expand on that land with the shared pipeline. Node 17/17, browser 9/9, production 3/3; one opt-in shared terrain hook awaits review (entry CITY-02A).
- **Update (2026-11-22, CITY-02B by user instruction):** Orthogonal Seed World and Guided Growth. The world uses the shared continuous terrain, hidden until generated, with complete rectangular cells; new Manhattan grids are fixed to world north by an opt-in versioned policy; origins follow 4,096 m / 3,072 m spacing with measured development states; players grow cities by choosing candidates evaluated by the real frontier rules. Node 14/14, browser 15/15, production 3/3 (entry CITY-02B).
- **Update (2026-11-22, CITY-02C by user instruction):** Grid-Locked City Origins and Convergent Growth. The placement grid is the 1,024 m growth-chunk grid; origins snap to chunk centres and can be moved while planted; exclusion is drawn as chunk cells from the commit's own rule; candidate growth chunks are translucent and ranked toward the nearest unencountered origin. Node 17/17, browser 19/19, production 4/4 (entry CITY-02C).
- **Update (2026-11-22, CITY-02D by user instruction):** DNA-Driven Terrain Genesis and Continuous Urban Hybridization. D1 passes: origins are placed independently of latent terrain and found their cities on terrain created by a versioned, validated, reversible event. D2 passes for the transition region: a continuous absolute influence field drives the PLAY-01E negotiation per position, with verified hybrid blocks; a street-density residual at the base-city chunk edge needs a documented interface change. Node 16/16, browser 8/8, production 4/4 (entry CITY-02D).
- **Update (2026-11-22, CITY-02E by user instruction):** World Composer UX, City Ghost Placement and Encounter Stability. City cards (data-driven registry, real-geometry thumbnails, drag to place), a two-stage ghost whose verified stage equals the founding, a 16 x 16-chunk minimap, a clearer sidebar and encounter states that never fake fusion. The reported "Invalid array length" growth crash was not reproduced: atomic recovery, bounded retry and full diagnostics are verified, and the root cause is pending verification. Node 12/12 + 3/3, browser 19/19, production 5/5 (entry CITY-02E).
- **Update (2026-11-22, CITY-02F by user instruction):** Direct City Placement and Multi-Scale Exploration. A dropped city card leaves an editable ghost; one double-click on it founds the city (no Found button; states DRAGGING -> PREVIEWING -> CONFIRMING -> GENERATING -> ESTABLISHED; exactly one found event). Three camera modes: World View (2D map), City View and Explore View (genuine Three.js 3D of the committed geometry, collision, bounded speed), with interruptible transitions that never change the World State. A failed founding now leaves no residue (inherited CITY-02D defect fixed in the CITY-02F world). Node 8/8, browser 18/18, production 5/5 (entry CITY-02F).
- **Update (2026-11-23, CITY-03A by user instruction):** Urban DNA Co-Growth. One origin per DNA in every new world (cards disabled from the world's DNA slots; legacy duplicate worlds reproduce their hashes and convert only by an explicit branch). Encounter "stuck" growth traced to the CITY-02C chunk-centre DNA refusal (also refusing empty ground as "undefined influence") and to a refused chunk being suggested and regenerated again; both fixed in the CITY-03A world, no generator exception in 50+ traced events. DNA influence 1 - smoothstep(1,024 m, 4,096 m); 298 verified hybrid blocks with both DNA policies. Seams inside negotiated areas stay explicitly refused (interface documented). Node 13/13 + 4/4, browser 10/10, production 4/4 (entry CITY-03A).
- **Update (2026-11-23, CITY-03B by user instruction):** Blocked encounter corridor repaired. Root causes: pre-generation terrain rules applied to latent terrain without any genesis, the CITY-02C four-candidate cap hiding eligible frontier chunks, and a preferred label computed apart from the ranking; genuine network refusals kept. Repair (CITY-03B world): complete frontier with explicit eligibility states, growth-time terrain genesis (CITY-02D event) with atomic urban growth or an explicit terrain-only commit, and a bounded corridor planner as the single source of the preferred chunk and label. Node 11/11, browser 5/5, production 4/4. DNA fusion not claimed (entry CITY-03B).
- **Update (2026-11-23, CITY-03C by user instruction):** Pocket-scale morphology benchmark. One shared grammar (street wall, perimeter court, corner, waterfront) between valid parcels and buildings; DNA changes only eligibility, priority and parameters. It is committed as an atomic, undoable `pocket` event. Same engine, three organisations: Manhattan core street walls, Manhattan outer perimeter courts, Venice waterfront rows; plus a blended transition. Venice sparsity is traced to parcelization (17 % of block area parcelled) and not filled. Node 8/8, browser 7/7, production 4/4 (entry CITY-03C).
- **Update (2026-11-24, FUSION-01 by user instruction):** Origin-owned generation eliminated in a new isolated FusionWorld. Root cause: the initiating city was the hybrid primary, the base network strategy, the trait engine, the urban seed, the parent-edge context, the genesis DNA and the integrity root. Now a spatial policy resolver (initiator not an input) and a symmetric network fusion by local DNA shares. Manhattan- and Venice-initiated growth of (-3, 1) give identical geometry and hash 3dc20350; five compositions give five different networks, blocks and parcels. Node 6/6, browser 3/3 (entry FUSION-01).
- **Update (2026-11-24, REBOOT-01 by user instruction):** Playable world prototype in `experiments/reboot-01/`: one shared spatial plan (40 m lattice) for a 3072 m world replaces per-chunk generation. Founding, click and hold-and-move growth, World / City / Explore views, new seed. Development p95 7 ms cached / 16 ms cold in Chrome (legacy grow 16 s). Mixed Manhattan-Venice fabric from shared rules; Node 27/27, browser 12/12, Chrome = Node hash (entry REBOOT-01).
- **Current single task:** Human review of REBOOT-01. Do not automatically begin a downstream milestone.
- *Previous (superseded 2026-11-24, REBOOT-01):* Human review of FUSION-01.
- *Previous (superseded 2026-11-24, FUSION-01):* Human review of CITY-03C.
- *Previous (superseded 2026-11-23, CITY-03C):* Human review of CITY-03B.
- *Previous (superseded 2026-11-23, CITY-03B):* Human review of CITY-03A.
- *Previous (superseded 2026-11-23, CITY-03A):* Human review of CITY-02F.
- *Previous (superseded 2026-11-22, CITY-02F):* Human review of CITY-02E (Gate A open: crash root cause pending verification).
- *Previous (superseded 2026-11-22, CITY-02E):* Human review of CITY-02D and its proposed interface changes (negotiation-rules parameter, mixed-DNA seam rule).
- *Previous (superseded 2026-11-22, CITY-02D):* Human review of CITY-02C (and the two opt-in shared hooks from CITY-02A/02B).
- *Previous (superseded 2026-11-22, CITY-02C):* Human review of CITY-02B, including the two opt-in shared hooks.
- *Previous (superseded 2026-11-22, CITY-02B):* Human review of CITY-02A, including the shared terrain hook.
- *Previous (superseded 2026-11-22, CITY-02A):* Human review of the CITY-01 World Composer, the two-front growth and the negotiated meeting region with their documented limits.
- *Previous (superseded 2026-11-22, CITY-01):* Human review of the PLAY-01E map interface and the negotiated `c_-3_1` fabric with their documented limits.
- *Previous (superseded 2026-11-21, PLAY-01E):* Human review of the PLAY-01D frontier and the `c_-3_1` transition with their documented limits.
- *Previous (superseded 2026-11-19, PLAY-01B):* Human review of PLAY-01A Touch/Pull, world configuration and its documented limits.
- *Previous (superseded 2026-11-19, PLAY-01A):* Human review of GROWTH-02B contextual street walls and courtyard organisations, including its opening-tolerance and regeneration limits. GROWTH-03 remains assessment-only.
- *Previous (superseded 2026-11-18, GROWTH-02B):* Review the verified TWIN-02 scene and the bounded Class 08–10 additions plan. The remaining first-stage work was showcase loading and scale, followed by one real Manhattan–Fez road interface.
- *Previous (superseded 2026-11-10, ORIGIN):* "Human review of WORLD-01 to WORLD-04b. Not started beyond that."
- *Previous (superseded 2026-11-09, WORLD-04b):* "Human review of WORLD-01 to WORLD-04. Not started beyond that."
- *Previous (superseded 2026-11-08, WORLD-04):* "Human review of WORLD-01, WORLD-02 and WORLD-03. Not started beyond that."
- *Previous (superseded 2026-11-08, WORLD-03):* "Human review of WORLD-01 and WORLD-02; then the grade and connectivity layer on the generated roads. Not started."
- *Previous (superseded 2026-11-08, WORLD-02):* "Human review of WORLD-01 (with R00 and the P-Series record); then R01 grade and connectivity checks on the generated roads. Not started."
- *Previous (superseded 2026-11-08, WORLD-01):* "Human review of R00 and the P-Series; then a decision on R01 (legacy strategy as morphology with P-Series constraints). Not started."
- *Previous (superseded 2026-11-07, R00):* "Human review of P00b-01 to P03-00 Lite; then P02-01a Parcel-Based Buildings. Not started."
- *Previous (superseded 2026-11-07, P03-00 Lite):* "Human review of P00b-01, P00b-02a, P00b-02b, P01-00, P01-01a, P01-02a, P02-02a and P02-02b Lite; then P02-01a Parcel-Based Buildings. Not started."
- *Previous (superseded 2026-11-07, P02-02b Lite):* "Human review of P00b-01, P00b-02a, P00b-02b, P01-00, P01-01a, P01-02a and P02-02a; then P02-01a Parcel-Based Buildings. Not started."
- *Previous (superseded 2026-11-07, P02-02a):* "Human review of P00b-01, P00b-02a, P00b-02b, P01-00, P01-01a and P01-02a; then P02-01a Parcel-Based Buildings. Not started."
- *Previous (superseded 2026-11-07, P01-02a):* "Human review of P00b-01, P00b-02a, P00b-02b, P01-00 and P01-01a; then P01-02a Frontage-Based Parcel Generation. Not started."
- *Previous (superseded 2026-11-04, P01-01a):* "Human review of P00b-01, P00b-02a, P00b-02b and P01-00; then P01 Road-Derived Urban Blocks (preconditions in P00b-02b section 15). Not started."
- *Previous (superseded 2026-11-04, P00b-02b):* "Human review of P00b-01, P00b-02a and P01-00. Next proposed: P00b-02b (junction insertion), then P01 formal implementation (preconditions in P01-00 section 13). Not started."
- *Previous (superseded 2026-11-04, P01-00):* "Human review of P00b-01 and P00b-02a; P00b-02b (junction insertion) is Proposed, not started."
- *Previous (superseded 2026-11-04, P00b-02a):* "Human review of P00b-01; P00b-02 is Proposed, not started. G02c / G03c remain the Legacy Chunk-First Baseline."
- *Previous (superseded 2026-11-04, P00b-01):* "Next entry: P00b, Minimal Autonomous Road-Front Growth (plan in P00a section 10; not started). Human review of P00a, G02c-R and G02c-R1 is still open. G02c / G03c code is kept as the Legacy Baseline."
- *Previous (superseded 2026-11-04, P00a):* "Human review of G02c-R (5 items); then the task chosen there (suggested: refuse or trim unreachable street pieces; then G02c-03b). G03c-02 not started."
- *Previous (superseded 2026-11-04, G02c-R):* "Human spatial review of G02c-03a; then G02c-03b (up to two junctions)."
- *Previous (superseded 2026-11-04, G02c-03a):* "Review VIS-01a; VIS-01b only after that review."
- *Previous (superseded 2026-11-03, VIS-01a):* "VIS-01 Procedural Growth Observatory, VIS-01a first (by user instruction 2026-11-03)."
- *Previous (superseded 2026-11-03, G03c-03):* "G03c-03 Urban Interface (by user instruction 2026-11-03): Phase A (same-city morphology); inter-city part limited to classification."
- *Previous (superseded 2026-11-03, G03c-02):* "G03c-02 Inter-City Road Connection (by user instruction 2026-11-02), after the G03c-01 gate."
- *Previous (superseded 2026-11-02, G03c-01):* "G03c-01 Emergent Urban Encounter (by user instruction 2026-11-02), after the G02c-02 gate."
- *Previous (superseded 2026-11-02, G02c-02):* "Review G02c-01 ([note](./A-City-of-Cities/G02c-Road-Driven-Growth.md)), especially the 41 visually aligned but unjoined road ends. G03c is not started."
- *Previous (superseded 2026-11-01, G02c-01):* "Return to urban growth research: choose G02c / G03c (road-first growth and encounters in the multi-city scheduler). Website work: maintenance only."
- *Previous (superseded 2026-11-02, WEB-01f):* "Human review of the preview and of [Algorithm-Review.md](./A-City-of-Cities/Algorithm-Review.md), a test on a real phone and an ordinary laptop; then a production decision."
- *Previous (superseded 2026-11-02, WEB-01e):* "Human review of the site in a browser (WEB-01b to WEB-01d) and of the Inspector checklist; then a deployment decision; then G02c / G03c (road-first growth and encounters in the multi-city scheduler)."
- *Previous (superseded 2026-11-02, WEB-01d):* "Review WEB-01c in the browser (with WEB-01b, WEB-01b-R1), and G03b and G02b, G03a (with G01-FIX, G02); then choose G02c / G03c (road-first growth and encounters in the multi-city scheduler)."
- *Previous (superseded 2026-11-01, WEB-01c):* "Review WEB-01b and WEB-01b-R1 in the browser (then WEB-01c), and G03b and G02b, G03a (with G01-FIX, G02); then choose G02c / G03c (road-first growth and encounters in the multi-city scheduler)."
- *Previous (superseded 2026-11-01, WEB-01b-R1):* "Review WEB-01b in the browser (then WEB-01c), and G03b and G02b, G03a (with G01-FIX, G02); then choose G02c / G03c (road-first growth and encounters in the multi-city scheduler)."
- *Previous (superseded 2026-11-01, WEB-01):* "Review G03b and G02b, G03a (with G01-FIX, G02); then choose G02c / G03c (road-first growth and encounters in the multi-city scheduler)."
- *Previous (superseded 2026-10-28, G03b):* "Review G02b and G03a (with G01-FIX, G02); then choose G02c (road-first growth in the multi-city scheduler) or G03b (encounter zones)."
- *Previous (superseded 2026-10-28, G02b):* "Review G03a (with G01-FIX, G02); then choose G03b (encounter zones proposed)."
- *Previous (superseded 2026-10-28, G03a):* "Review G01-FIX and G02 (spatial review of the seed comparison); no G03 work before the review."
- *Previous (superseded 2026-10-28, G02-V):* "Decide the G01 origin-screen fix (or a replacement seed for 6202); then finish G02 verification."
- *Previous (superseded 2026-10-28, G02):* "Review G01-MO (and G01 prototype, G00-R); G02 Rule-Based Growth only after the review."
- *Previous (superseded 2026-10-28, G01-MO):* "Review G01 and the Research Compass (G00-R); if accepted, G01-R (City Agent record and cell-state field, outputs unchanged; compass §14)."
- *Previous (superseded 2026-10-28):* "Review G01 (growth rules, territories, reported seams); then choose G02 (see the G01 entry)."
- **Forbidden now:** City Invasion & Fusion in the growing world, cross-city road fusion, new tunnel system, new building assets, rewriting the Terrain Seam system, new cities beyond the six DNAs, gameplay, visual polish — until the G01 review sets the next task.
- *Previous (superseded 2026-10-27):* Current single task "Review 06.3c (and 06.3a-R2, 06.3a-R, 06.3b), then the midterm review of T1–T7"; forbidden: new cities, City DNA / road topology / parcel / building / tunnel-algorithm changes outside the City Influence experiment line, multi-source city competition, bridges, ramps, canal joins, city expansion beyond one source and one neighbouring target, complex UI, new assets, gameplay, visual polish.
- *Previous (superseded 2026-10-19):* Current stage T1 — Seed terrain; single task "Review T1 terrain fields (height, water, slope, buildability)"; forbidden: city, road, parcel, or building generation; new assets; gameplay; world stitching; visual polish.
- *Previous (superseded 2026-10-18):* Stage 0 — research framework and city candidate set; the single task was to choose 3 prototype cities and the first city to implement.

## 2. Core Proposition

> **Current research question (from 2026-10-28):** *How can distinct urban identities emerge, expand, and collectively form a world through procedural growth?* See [A City of Cities — Research Compass](./A-City-of-Cities-Research-Compass.md) §1–§4. The proposition and question below are the original framing (2026-10-17); they are kept as history and as the sub-question of hypothesis H1 (identity preservation).

A city's identity does not come only from its landmarks, but from the spatial relations between terrain, water, streets, plots, and buildings. This project turns those relations into adjustable parameters and, through different seeds, parameter changes, and city-mixing experiments, studies within what range a city's identity is kept, and when it is weakened, transformed, or recombined.

### Core Question

> How can a city's characteristics be encoded as controllable procedural rules? When those rules change continuously, mix with each other, or are stitched together, how is the city's identity kept, weakened, or re-formed?

## 3. Minimum Complete Result by the End of the Semester

1. Three City DNAs with clearly different structures.
2. One complete generation chain: terrain → network → parcels → building volumes.
3. Parameter changes produce stable, explainable spatial change.
4. At least three city modules can be joined or mixed into one Mini World.
5. Seeds are reproducible; key results have debug views, numeric statistics, and source evidence.
6. A runnable program, project documentation, parameter documentation, process images, and a demo video.

The 60 cities form a research database; they are not the number of cities to implement this semester.

## 4. Non-Negotiable Work Rules

- Advance only one verifiable question at a time.
- Do not start a downstream system before the upstream data structure is frozen.
- A seed only produces reproducible variation within the rules; it does not represent city identity.
- Every public parameter must correspond to a clear spatial relation.
- Use at least two reliable sources for every city.
- Distinguish source facts, analytical inferences, and artistic choices.
- A successful build does not mean a correct spatial result; check both the data and the image.
- Do not add features just because a new idea is interesting. Work outside the current stage goes to the post-semester candidate list.
- Do not commit, push, or deploy without an explicit instruction.

## 5. Stage Roadmap

**Current bounded milestone (2026-11-24): REBOOT-01 — Playable world prototype** (entry REBOOT-01): one shared spatial plan; growth is a block-level commit, not a chunk regeneration.

**Current bounded milestone (2026-11-24): FUSION-01 — Eliminate origin-owned generation.** [Report](./A-City-of-Cities/FUSION-01-REPORT.md): growth initiation picks the location; the spatial DNA field decides the geometry.

*Previous milestone (2026-11-23): CITY-03C — Pocket-scale urban morphology benchmark.* [Verification](./A-City-of-Cities/CITY-03C-VERIFICATION.md): one shared grammar produces three distinct valid organisations in the World State (street-wall core, perimeter courts, Venice waterfront rows); Venice density depends on parcelization, which is not changed.

*Previous milestone (2026-11-23): CITY-03B — Blocked encounter corridor repair.* [Verification](./A-City-of-Cities/CITY-03B-VERIFICATION.md): root cause confirmed, correction validated, reproducible multi-event paths reach the other city without bypassing hard constraints; DNA fusion not claimed.

**Previous bounded milestone (2026-11-23): CITY-03A — Urban DNA co-growth: unique origins, stable encounters, real hybrid morphology.** [Verification](./A-City-of-Cities/CITY-03A-VERIFICATION.md): Gates A, B and C pass (B with the CITY-02E root cause still pending verification); seams in negotiated areas stay refused with a documented interface.

**Previous bounded milestone (2026-11-22): CITY-02F — Direct city placement and multi-scale exploration.** [Verification](./A-City-of-Cities/CITY-02F-INTERACTION-VERIFICATION.md): Node 8/8, browser 18/18, production 5/5. One double-click founds a city; World, City and genuine 3D Explore views; camera switching leaves hash and geometry unchanged.

**Previous bounded milestone (2026-11-22): CITY-02E — World Composer UX, ghost placement and encounter stability.** [Verification](./A-City-of-Cities/CITY-02E-UX-AND-REGRESSION.md): Node 12/12 and 3/3, browser 19/19, production 5/5. Gates B, C and D pass; Gate A is partial (recovery verified, crash not reproduced, root cause pending); overall not claimed complete.

**Previous bounded milestone (2026-11-22): CITY-02D — Origin-first terrain and continuous DNA hybridization.** [Verification](./A-City-of-Cities/CITY-02D-VERIFICATION.md): Node 16/16, browser 8/8, production 4/4. D1 passes; D2 passes for the transition region with one documented seam residual; overall not claimed complete.

**Previous bounded milestone (2026-11-22): CITY-02C — Grid-Locked City Origins and Convergent Growth.** [Verification](./A-City-of-Cities/CITY-02C-INTERACTION-VERIFICATION.md): Node 17/17, browser 19/19, production 4/4. Chunk-snapped movable origins, grid exclusion, translucent ranked candidates; encounter recorded without fusion.

**Previous bounded milestone (2026-11-22): CITY-02B — Orthogonal Seed World and Guided Growth.** [Verification](./A-City-of-Cities/CITY-02B-VERIFICATION.md): Node 14/14, browser 15/15, production 3/3. World-north Manhattan grids (0 deg on three seeds), spaced origins, guided growth; fusion not started; shared hooks pending review.

**Previous bounded milestone (2026-11-22): CITY-02A — Ocean Seed Germination (first playable vertical slice).** [Report](./A-City-of-Cities/CITY-02A-OCEAN-SEED-GERMINATION.md): Node 17/17, browser 9/9, production 3/3. Real local land emergence and a full terrain-to-building sequence; fusion not claimed; shared hook pending review.

**Previous bounded milestone (2026-11-22): CITY-01 — Multi-Origin World Composer (place, grow and merge).** [Architectural verification](./A-City-of-Cities/CITY-01-ARCHITECTURAL-VERIFICATION.md): Node 23/23, browser 14/14, production 4/4. Verified road connection in every tested configuration that passes placement; mixed-DNA seam healing still refused. Human review pending.

**Previous bounded milestone (2026-11-21): PLAY-01E — cartographic world interface and genuine DNA negotiation.** [Spatial verification](./A-City-of-Cities/PLAY-01E-SPATIAL-VERIFICATION.md): Node 15/15, browser 17/17, production 5/5. One verified encounter; mixed-DNA seam healing still refused. Human review pending.

**Previous bounded milestone (2026-11-21): PLAY-01D — organic discovery frontier and evolutionary DNA transition.** [Verification](./A-City-of-Cities/PLAY-01D-VERIFICATION.md): Node 15/15, browser 15/15, production 5/5. One reproducible encounter (Seed 6202, `c_-3_1`); mixed-DNA seam healing still refused. Human review pending.

**Previous bounded milestone (2026-11-21): PLAY-01C — growth frontier and discovery visualization.** [Visual verification](./A-City-of-Cities/PLAY-01C-VISUAL-VERIFICATION.md): browser 26/26, production 4/4; world hashes identical to PLAY-01B. Presentation only; region-sized discovery and an edge band that veils some computed data remain. Human review pending.

**Previous bounded milestone (2026-11-19): PLAY-01B — responsive growth and multi-city discovery.** [Prototype verification](./A-City-of-Cities/PLAY-01B-VERIFICATION.md): Node 28/28, browser 22/22, exact real-history replay and production verification passed. Acceptance is partial: cross-city road integration and organic non-cell terrain generation are not passed; human review pending. PLAY-01A and GROWTH-02B retain their prior implementations and review status. Historical roadmap statuses below are preserved. GROWTH-03 remains assessment-only.

### Terrain-first pipeline (current, 2026-10-18)

| Stage | Content | Evidence of completion | Status |
| --- | --- | --- | --- |
| R | Research base: city longlist, families, prototype cities, Manhattan study | Docs, CSV, sources | Pending review |
| T1 | Seed terrain: continuous height + water, slope, buildability fields | Same-seed reproducibility, 3 seeds, stats, 1 screenshot | Implemented, pending review |
| T2 | Geographic feature detection (coast, rivers, ridges, flats, basins) | Feature maps + counts per seed | Implemented, pending review (02.5) |
| T3 | City DNA matching to detected features | Match scores for ≥3 DNAs | Implemented, pending review (02.6; 6 DNAs in 06.1) |
| T4 | Road / canal network | Connectivity, hierarchy, boundary interface | Implemented, pending review (03.1, 03.2, 03.3, 05.1b-2) |
| T5 | Blocks and parcels | Parcel stats, conflict checks | Implemented, pending review (04.1, 04.1b, 04.2) |
| T6 | Building extrusion | Density, height, coverage, collision checks | Implemented, pending review (05.1, 05.1b-1) |
| T7 | ≥3 tiles joined or blended; final delivery | Continuity of roads, water, height, density; video | Partial, pending review: 3 × 3 World Grid (06.2); terrain + water seams joined where a natural slope is possible, others reported unresolved (06.3a); road ports joined across harmonised edges into one world NetworkGraph, the others reported with a reason (06.3b); world-coordinated terrain: every shared edge and corner one continuous C¹ surface, edges whose zone exceeds 35° reported unresolved (06.3a-R); default since 06.3a-R2: world datum + band-only correction, chunk cores unchanged, unresolved edges reported as escarpment candidates; 06.3c: every edge classified smooth / valid escarpment / candidate / failed with separate geometry, landform, hydrology and transport status; City Influence (formal experiment line): one source city invades one neighbouring chunk with rule fusion (07.1), stable generation of unaffected areas with spatial ids (07.1a) |

### A City of Cities roadmap (current, from 2026-10-28)

Goals, reuse, new components, dependencies, verification and visual output per stage: [Research Compass §11](./A-City-of-Cities-Research-Compass.md). The T1–T6 single-chunk chain runs unchanged inside every chunk.

| Stage | Content | Status (2026-10-28) |
| --- | --- | --- |
| G00 | Preserve & Recover: earlier experiments, Git baseline, independent chunk generator | Done: checkpoint `79687a0` (entry G00) |
| G01 | Multi-Origin Initialization: six cores, spacing, suitability recorded | Implemented, verified, pending review: `experiments/city-of-cities/` (entry G01-MO); earlier prototype with growth in `experiments/growing-world/` (entry G01, commit `c3e2e5f`) |
| G02 | Rule-Based Growth: frontier, Growth DNA scoring, single step, save / load; random and uniform modes | Implemented, verified, pending review: [G02 note](./A-City-of-Cities/G02-Procedural-Urban-Growth.md) (entries G02, G01-FIX, G02-V); G02b road-first morphological growth (minimum viable experiment, one city): [G02b note](./A-City-of-Cities/G02b-Morphological-Growth.md); random / uniform modes proposed |
| G03 | City Territory & Encounter: reserves, encounter zones, corridors, boundary types | G03a implemented, verified, pending review: [G03a note](./A-City-of-Cities/G03a-Urban-Territory.md) (spatial states, territories, boundary classes, relationships, constraints as analysis); G03b encounter & negotiation (Chicago × Fez test fixture) implemented, verified, pending review: [G03b note](./A-City-of-Cities/G03b-Urban-Encounter.md); encounters in the scheduler, acting reserves and corridors proposed |
| G04 | Morphological Growth: DNA and growth stage in roads, blocks, buildings | Not started |
| G05 | Evaluation & Replay: replay, metrics, experiments A–C | Partial (history, save / load); rest proposed |

### Procedural growth pipeline (2026-10-27, superseded 2026-10-28 by the roadmap above)

| Stage | Content | Status then |
| --- | --- | --- |
| G00 | Protect the static-world experiments; reliable Git checkpoint | Done: `79687a0` |
| G01 | Multi-origin growth: cores, frontier, scheduler, territories, save / load, Growth Debug UI | Implemented, pending review |
| G02 | Proposed in the G01 entry | Not started |

### Original roadmap (superseded 2026-10-18, kept for history)

| Stage | Content | Evidence of completion | Status |
| --- | --- | --- | --- |
| 0 | Project proposition, research template, 60-city candidate set, city families, 3 prototypes | Documents, CSV, sources, and selection rationale | In progress |
| 1 | Research and City DNA of the first city | Analysis drawings, parameter configuration, three core rules | Not started |
| 2 | Terrain system of the first city | 3 reproducible seeds, debug views, statistics | Not started |
| 3 | Road or canal network | Connectivity, hierarchy, and boundary-interface checks | Not started |
| 4 | Blocks and parcels | Parcel states, size statistics, conflict checks | Not started |
| 5 | Building volumes | Density, height, coverage, and collision checks | Not started |
| 6 | Second and third City DNA | Structural differences within the same generation framework | Not started |
| 7 | Module joining or city mixing | Continuity of roads, water, elevation, and density | Not started |
| 8 | Final presentation and delivery | Runnable version, documents, video, and backup | Not started |

## 6. Experiment Record Format

EXP-00 to EXP-00.2 used the original format below (written in Chinese, translated 2026-10-20). From 2026-10-18, new entries are written in English with the template that follows; agent rules live in [AGENTS.md](../../AGENTS.md).

```text
Experiment ID and name: / Date: / Stage: / Single question: / Inputs: / Explicitly out of scope:
Operations: / Verification evidence (files, values, visual check, sources): / Result: / Limits or failures: / Conclusion: / Next single task:
```

```text
### <Task ID> — <short title>
- Date / Stage / Single question:
- Reused files or functions:
- Changed files + commit or working-tree state:
- Seed / City DNA / key parameters:
- Entry point + verification method:
- Result + checked data:
- Screenshots: image link to ../assets/screenshots/procedural-mini-world/<task-id>-<subject>-after.png + seed, params — or "none (text-only)"
- Confirmed:
- Open issues:
- Review status: Pending review | Accepted | Rejected
- Next single task:
```

## 7. Experiment Records

### EXP-00 — Project reset and research framework

- **Date:** 2026-10-17 to 2026-10-18
- **Stage:** Stage 0
- **Single question:** How can a divergent idea of a city world be narrowed into a procedural system that can be completed, explained, and verified within two months?
- **Inputs:** the instructor's core requirements, existing project experience, the City DNA concept.
- **Out of scope:** no generation code, no new assets, no world stitching.

#### Operations

1. Redefined the project from a "game" to a "controllable procedural world".
2. Froze the core proposition that "city identity is kept, transformed, and mixed under parameter change".
3. Built a unified city research template and a CSV data table.
4. Defined the 60 cities as a research database, not the number of cities to implement this semester.

#### Verification evidence

- `research/city-research-template.md`: field definitions, scoring criteria, the distinction between fact / inference / artistic choice, the two-source requirement, and the seed principle.
- `research/city-research-template.csv`: 40 fields, 60 data rows.
- The first three candidate records are Venice, Manhattan, and Fez el-Bali, all with status "to be researched".
- The field count declared in the Markdown matches the actual CSV field count: 40 in both.
- This experiment did not change the generator, terrain, buildings, or assets.
- **Visual check:** not applicable; this experiment only builds the research structure.

#### Result

The research framework can now compare different cities in one format and condense research findings into programmable city rules. The template structure check passed.

#### Limits

The 60-city candidate list did not exist yet, and it had not been checked whether the city families cover enough spatial types. The three prototype cities were still only provisional candidates.

#### Conclusion

The Stage 0 research tools are in place. Candidate city selection can begin, but procedural generation code still cannot start.

#### Next single task

Build a longlist of 60 candidate cities with sufficiently different geography, street-network structure, block scale, and building types, and group them into 8–12 city families.

### EXP-00.2 — 60-city longlist and classification

- **Date:** 2026-10-18
- **Stage:** Stage 0
- **Single question:** How can a global set of candidate cities be built from codable dominant spatial logics, without reducing cities too early to unverified parameters?
- **Inputs:** the project compass, the unified city research template, authoritative source anchors for representative cities.
- **Out of scope:** no complete City DNA, no final prototype choice, no change to code, branches, or assets.

#### Operations

1. Defined 10 city families, each by one kind of dominant spatial generation logic.
2. Chose 6 cities per family, 60 in total, and limited a study area for each city.
3. Recorded 3 candidate spatial features, potential generation rules, and a research priority for each city.
4. Marked everything without completed two-source verification explicitly as "to be verified".
5. Recorded each family's shared patterns, representative cities, and differences from other families.

#### Verification evidence

- `research/city-longlist-60.md`: 60 cities, 10 families, and classification statistics.
- City entries: 60; unique cities: 60; duplicate entries: 0.
- Families: 10, with 6 cities each.
- IDs run continuously from 01 to 60; missing IDs: 0.
- Venice, Manhattan (New York), and Fez el-Bali are all included, without presetting the final selection.
- The document uses standard Markdown tables and links and does not rely on HTML.
- **Visual check:** this task is a Markdown research document; no visual check of the procedural world was done.

#### Result

The Stage 0 candidate-city coverage framework is in place. The classification can be translated into different generation problems: water networks, grids, radial plans, organic growth, boundaries, hillsides, hydrology, superblocks, linear corridors, and polycentric networks.

#### Limits

The longlist is not a complete research conclusion. Most cities do not yet have two-source support, study-area scales are not yet unified, and secondary families and mixing ratios between cities are not defined.

#### Conclusion

Task 00.2 passes its structural check and can move on to prototype comparison. Until source verification is complete, candidate features must not be written directly as final parameters or generation code.

#### Next single task

Starting from the 10 high-priority candidates, complete two-source verification, compare structural differences, source quality, and implementation feasibility, and choose 3 prototype cities and the first city to implement.

### OPS-01 — Codex + Obsidian collaboration rules

- **Date / Stage / Single question:** 2026-10-18 / Stage 0 (per §1) / How do agents and notes stay aligned with this compass without duplicate documents?
- **Reused files or functions:** this log (§1–5 as compass, §6–7 as log), `docs/standards/documentation/knowledge-base-rules.md`, `scripts/verify-markdown-links.mjs`, screenshot path already used by `scripts/verify-manhattan-terrain.mjs`.
- **Changed files + working-tree state:** new `AGENTS.md`; this log (§6 template, this entry); `docs/_meta/project-map.md` (one row). Uncommitted on `experiment/terrain-seam`. No generator, scene, dependency, branch, or asset change.
- **Seed / City DNA / key parameters:** n/a.
- **Entry point + verification method:** `node scripts/verify-markdown-links.mjs`.
- **Result + checked data:** link check passed before and after edits.
- **Screenshots:** none (text-only).
- **Confirmed:** vault = repository root; no prior `AGENTS.md` or standalone compass file exists; screenshot folder `docs/assets/screenshots/procedural-mini-world/` is reserved but not yet created.
- **Open issues (Pending verification):** §1 still says Stage 0, while `research/prototype-city-selection.md` (00.3), `research/manhattan-spatial-study.md` (01.1) and `experiments/manhattan-terrain-greybox/` exist without log entries or screenshots; their status needs human review before §1 is updated. `experiment/venice-vertical-slice` worktree sits at the same commit as `main` history (`a38c73d`) with no extra commits.
- **Review status:** Pending review.
- **Next single task:** Human confirms the current stage in §1 and whether 00.3 / 01.1 / greybox should be logged as accepted or pending.

### 02.1 — Manhattan terrain / water / buildability greybox (reuse run)

- **Date / Stage / Single question:** 2026-10-18 / Stage 2 work, while §1 still reads Stage 0 (see OPS-01) / Can an existing seeded terrain + water + buildable-area greybox for the first city (Manhattan, per `research/prototype-city-selection.md`) run reproducibly?
- **Reused files or functions:** existing `experiments/manhattan-terrain-greybox/` (already built, never verified); `sampleHeight`, `checksum` from `experiments/cellular-noise/noise.js`; `hashParts` from `experiments/flavor-clash-prototype/world/SeededRandom.js`; `SurfaceQuery` from `experiments/iceland-region/`; `scripts/verify-manhattan-terrain.mjs`. `terrain-seam` (asset/seam focus) and `venice-vertical-slice` (no extra commits) were not needed.
- **Changed files + working-tree state:** no code changed. Generated `experiments/manhattan-terrain-greybox/evidence/seed-validation.json` and the screenshot below. All untracked on `experiment/terrain-seam`.
- **Seed / City DNA / key parameters:** seeds `MANHATTAN-1101 / 2202 / 3303`; map 44 × 72, resolution 112, waterLevel 0, baseElevation 0.78, relief 0.24, coastTransition 2.4, shoreSetback 2.8, maxBuildableSlope 8°. City DNA is only an implied two-river island strip; not yet derived from 01.1 measurements.
- **Entry point + verification method:** `/experiments/manhattan-terrain-greybox/?seed=<seed>` via Vite; `node scripts/verify-manhattan-terrain.mjs` loads each seed twice and compares height-field checksums.
- **Result + checked data:** each seed reproducible across 2 loads; 3 unique signatures; 0 browser errors. Samples (total 12,769) water / buildable / buffer: 1101 → 3208 / 7637 / 1924 (sig `7A91A32A`); 2202 → 3090 / 7765 / 1914 (`1DE833E4`); 3303 → 3132 / 7723 / 1914 (`9654BA61`).
- **Screenshots:** ![Manhattan greybox, seed MANHATTAN-1101, default params](../assets/screenshots/procedural-mini-world/manhattan-terrain-greybox.png) — seed `MANHATTAN-1101`, default parameters, 1440 × 1000 viewport.
- **Confirmed:** terrain, water, and buildability mask render; same seed → identical heights; different seeds → different heights.
- **Open issues:** seed variation is small (class counts differ by < 2%); a dark square artifact sits mid-tile (likely the default shadow-camera bounds); config exposes 11 non-seed values, some not spatial (resolution), which conflicts with the ≤10 spatial-parameter rule once UI is added; shoreline and thresholds remain provisional until 01.1 measurements exist.
- **Review status:** Pending review.
- **Next single task:** Human accepts or rejects this greybox as the Stage 2 terrain base; if accepted, reduce the public parameter set to ≤10 spatially meaningful values.

### 02.2 — T1 Seed terrain with live parameters and terrain fields

- **Date / Stage / Single question:** 2026-10-18 / T1 (Terrain-first) / Can a city-neutral seeded terrain expose reproducible height, water, slope, and buildability fields with a live preview?
- **Reused files or functions:** `IcelandTerrain` (height generation, unchanged) from `experiments/iceland-region/`; `checksum` from `experiments/cellular-noise/noise.js`; slope method from `experiments/manhattan-terrain-greybox/ManhattanTerrain.js`; lil-gui panel pattern from `iceland-region/ControlPanel.js`; page CSS from the Manhattan greybox; `scripts/verify-manhattan-terrain.mjs` as the verifier template. `terrain-seam` was not reused: its terrain is tied to Venice/Japan presets and assets.
- **Changed files + working-tree state:** new `experiments/seed-terrain/` (`index.html`, `main.js`, `config.js`, `TerrainFields.js`), new `scripts/verify-seed-terrain.mjs`; compass §1 and §5 updated to the Terrain-first pipeline. No other experiment, dependency, or branch changed. Uncommitted on `experiment/terrain-seam`.
- **Seed / City DNA / key parameters:** seeds `TERRAIN-01/02/03`; no City DNA. Map 64 × 64, 129 × 129 samples (fixed). Public parameters (8): heightScale 6, largeNoiseScale 18, detailNoiseScale 4, ridgeStrength 0.5, coastFalloff 0.25, waterLevel 0.8, shoreFreeboard 0.3, maxBuildableSlope 12°.
- **Entry point + verification method:** `/experiments/seed-terrain/?seed=<seed>` (any parameter can be added as a URL query); `node scripts/verify-seed-terrain.mjs` loads each seed twice and compares height and buildability checksums. Field data: `window.__seedTerrainLab.fields()` or the *Export fields JSON* button.
- **Result + checked data:** all 3 seeds reproducible; 3 unique signatures; 0 browser errors. Counts (16,641 samples) water / buildable / steep / low shore: 01 → 3371 / 5540 / 7362 / 368 (`1C504EDD`); 02 → 3320 / 5324 / 7646 / 351 (`DDE36D41`); 03 → 3331 / 5764 / 7189 / 357 (`145B5383`). Mean land slope 17.7–18.8°.
- **Screenshots:** ![T1 seed terrain, TERRAIN-01, default parameters](../assets/screenshots/procedural-mini-world/02-2-seed-terrain-after.png) — seed `TERRAIN-01`, default parameters, 1440 × 1000 viewport.
- **Confirmed:** same seed → identical fields; different seeds → different fields; live sliders regenerate the fields; no city, road, parcel, or building output.
- **Open issues:** water appears only as the outer sea ring (no inland rivers or lakes), so T2 will find few water features; the coast reads as a square plateau edge; aggregate class ratios barely change between seeds (variation is mainly spatial); field export was not exercised by the verifier; `experiments/seed-terrain/` is not yet in the `vite.config.js` build inputs (dev server only).
- **Review status:** Pending review.
- **Next single task:** Decide whether T1 needs inland water (river/lake) before T2 feature detection starts.

### 02.2b — T1 revision: full square tile, inland water, transition zone

- **Date / Stage / Single question:** 2026-10-18 / T1 / Can the seed terrain cover the whole square tile (no island/sea), hold inland rivers, lakes, and plains, and mark an edge transition zone with boundary samples?
- **Reused files or functions:** `IcelandTerrain` unchanged (run with `coastFalloff: 0`); `sampleHeight`, `checksum` (cellular-noise); `hashParts` (flavor-clash); 02.2 page, fields, and verifier. No river code existed in earlier experiments.
- **Changed files + working-tree state:** new `experiments/seed-terrain/TileShape.js` (fixed noise floor 0.5, lowland flattening, seeded edge-to-edge river, water plane clipped to the tile); updated `config.js`, `TerrainFields.js` (transition mask, boundary lines, river/lake counts), `main.js`, `index.html`, `scripts/verify-seed-terrain.mjs`. Uncommitted; no other experiment changed.
- **Seed / City DNA / key parameters:** seeds `TERRAIN-01/02/03`; no City DNA. 10 public parameters: heightScale 6, largeNoiseScale 18, detailNoiseScale 4, ridgeStrength 0.5, lowlandFlattening 0.25, riverWidth 2.2, waterLevel 0.35, shoreFreeboard 0.1, maxBuildableSlope 12°, transitionWidth 0.10 (= 13 of 128 segments). Water defaults were picked from a height-percentile probe (water ≈ lowest 10% of ground).
- **Entry point + verification method:** `/experiments/seed-terrain/?seed=<seed>`; `node scripts/verify-seed-terrain.mjs` loads each seed twice and also asserts complete boundary lines (outer + inner, 129 samples per edge) and 4 corners shared by two edges.
- **Result + checked data:** all seeds reproducible, unique signatures, 0 browser errors. Water river / lake · buildable · steep · shore: 01 → 1109 / 1807 · 3906 · 8279 · 1540 (`D4274A4F`); 02 → 1121 / 1674 · 3638 · 8903 · 1305 (`87566160`); 03 → 1123 / 1877 · 3735 · 8308 · 1598 (`68F6BC81`). Transition 6032 samples, corners 676 (= 4 × 13²), identical for all seeds. Each river crosses two opposite edges (axis x for 01/03, z for 02); water runs per outer edge 3–8.
- **Screenshots:** ![T1 square tile, TERRAIN-01, default parameters](../assets/screenshots/procedural-mini-world/02-2-seed-terrain-after.png) — seed `TERRAIN-01`, defaults above, 1440 × 1000 viewport (replaces the 02.2 island capture at the same path).
- **Confirmed:** no surrounding sea; inland river and lakes present for every seed; transition zone only marked (heights not flattened, no stitching); corners carry both edge bits; boundary heights and water flags exported via `window.__seedTerrainLab.boundary()` and the JSON export.
- **Open issues:** about half of the land is steeper than 12° (mean land slope 18–20°), so buildable plains are limited (22–23%); the river is a carved channel at a flat water level, not a downhill flow; per-edge water runs are high because lakes touch edges; per-tile boundary matching with neighbours is untested by design.
- **Review status:** Pending review.
- **Next single task:** Accept or tune T1 defaults (slope vs. plains balance), then start T2 feature detection on the exported fields.

### 02.3 — T1 frozen chunk with four landform rule sets

- **Date / Stage / Single question:** 2026-10-18 / T1 / Can one frozen chunk format produce plain, river valley, coast, and mountain terrain, where water appears only by landform rule, through one shared data interface?
- **Reused files or functions:** `IcelandTerrain` unchanged; `sampleHeight`, `checksum`, `hashParts`; 02.2b `TileShape`, `TerrainFields` (slope, transition mask, boundary lines), page, and verifier.
- **Changed files + working-tree state:** `experiments/seed-terrain/config.js` (chunk constants + 4 landform presets), `TileShape.js` (rule per landform: ponds / valley + river / one-sided sea / none), `TerrainFields.js` (river / sea / pond counts), `main.js`, `index.html`, `scripts/verify-seed-terrain.mjs`. Uncommitted; no other experiment changed.
- **Seed / City DNA / key parameters:** frozen chunk 1024 × 1024 m, 257 × 257 samples (4 m), 128 m edge zone (32 samples), freeboard 1 m, buildable slope ≤ 10°. UI: landform, seed slider 1–9999 (rebuild on release) + random button, variation intensity 0–1 (default 0.5; scales relief and river/coast irregularity). Seeds 1101 / 2202 / 3303. Preset relief at default variation: plain 24 m, river valley 90 m, coast 60 m, mountain 150 m. No City DNA.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=<plain|riverValley|coast|mountain>&seed=<1–9999>&variation=<0–1>`; `node scripts/verify-seed-terrain.mjs` runs 12 landform × seed pairs twice each and asserts 257² samples, a 32-sample zone with 4 × 32² corner samples, 257-sample boundary lines, and each water rule (plain: ponds only; valley: river only, wet on exactly 2 opposite edges; coast: sea only, sea edge wet and opposite edge dry; mountain: no water; no landform except plain may be wet on all 4 edges).
- **Result + checked data:** all 12 pairs reproducible, 12 unique signatures, 0 browser errors. Water / buildable / mean land slope ranges over 3 seeds: plain 2.6–4.3% / 75–80% / 2.8–2.9°; river valley 6.0–6.1% / 51–56% / 8.9–10.4°; coast 29–34% / 57–63% / 6.1–6.6° (sea edges maxZ, minX, maxX); mountain 0% / 3.7–4.3% / 37–40°.
- **Screenshots:** ![Four landforms, seed 1101, variation 0.5](../assets/screenshots/procedural-mini-world/02-3-landforms-compare.png) — 2 × 2 grid of four real canvas captures, seed 1101, default variation.
- **Confirmed:** one chunk format and one data interface (`stats`, `boundary`, `fields`) for all landforms; water no longer surrounds the chunk; edge zone marked only, not flattened.
- **Open issues:** plain ponds touch 3 edges for some seeds (allowed by the rule, but they will need edge matching later); plain shore band is wide (17–21%) because 1 m freeboard is large on 3° ground; heights are true metres, so plain relief looks almost flat in 3D; the river is a carved channel at one level, not a downhill flow; landform presets are tuned by probe for these 3 seeds only.
- **Review status:** Pending review.
- **Next single task:** Accept the T1 chunk format and landform presets, then start T2 feature detection on the shared field interface.

### 02.4 — Landform algorithms and adjustable transition zone

- **Date / Stage / Single question:** 2026-10-18 / T1 / Can each landform come from an explicit algorithm (fBm, valley cut, warped shoreline, ridged multifractal) inside the frozen chunk, with an adjustable, continuous edge transition weight that leaves terrain untouched?
- **Reused files or functions:** three's bundled `SimplexNoise` (seeded with `SeededRandom` from flavor-clash; no new dependency); `checksum` (cellular-noise); 02.3 page, lil-gui controls, slope method, boundary-sample layout, and Playwright verifier. `IcelandTerrain` and `TileShape.js` were dropped from this experiment: the cellular-F1 base cannot express fBm or ridged noise, and it computed heights inside the mesh class. `IcelandTerrain` itself is unchanged.
- **Changed files + working-tree state:** new `experiments/seed-terrain/TerrainGenerator.js` (pure height generator in world metres), `ChunkView.js` (render-only terrain + water meshes, transition debug view); rewritten `TerrainFields.js` (pure fields), `config.js`, `main.js`; edited `index.html`; deleted `TileShape.js`; `scripts/verify-seed-terrain.mjs` rewritten for 02.4. Uncommitted; no other experiment changed.
- **Seed / City DNA / key parameters:** chunk 1024 × 1024 m, 257 × 257 samples, 4 m spacing (fixed, shown not editable). Controls: landform, seed 1–9999 (+ random), variation 0–1 (default 0.5), transition width 32–256 m in 16 m steps (default 128), debug view. Rules: plain base 20 m + 7 m fBm + 0.2–0.5° tilt, no water; river valley 32 m channel, 3 m deep, 18 m banks, 230 m valley half-width, water surface falling 2 m/km; coast sea level 0, warped shoreline ±90 m, open sea or enclosed bay chosen by seed; mountain ridged multifractal (4 octaves, base 1/900 m⁻¹) on a 1/1600 m⁻¹ massif mask, relief 300 m. Seeds 1101 / 2202 / 3303. No City DNA.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…&variation=…&transitionWidth=…&view=transition`; `node scripts/verify-seed-terrain.mjs`. Data API: `window.__seedTerrainLab.fields()` → `height`, `slope`, `waterMask`, `buildableMask`, `transitionWeight`, `boundarySamples` (+ `grid`, `stats`); `neighbors(edges)` is the reserved neighbour-constraint interface.
- **Result + checked data:** all 12 landform × seed pairs reproducible; height and water identical at 32 / 128 / 256 m widths (only the weight field changes); 12 unique height fields; 0 browser errors. River: 0 off-channel water, 0 bank samples below the water surface, max depth 3.0 m, river crosses the chunk for every seed. Coast: 0 land/sea mismatches against the shoreline potential; seed 2202 gives an enclosed bay, 1101 / 3303 cross two edges; water 9–17%. Plain: no water, mean slope 0.8–1.0°, p95 < 2°. Mountain: mean slope 27–30°, p95 54–60°, about 175–200 local peaks/km². Transition: max adjacent weight step 0.1836 / 0.0468 / 0.0235 at 32 / 128 / 256 m vs smoothstep bound 1.5·4/W (+1e-4 export rounding); corners = 1, outer edges = 1, interior = 0, symmetric under both diagonal flips; boundary lines 257 samples, inner line at exactly W. Neighbour interface: identity without neighbours, explicit refusal with neighbour data.
- **Screenshots:** ![Four landforms, seed 1101, default settings](../assets/screenshots/procedural-mini-world/02-4-landforms-overall.png) — overall view, seed 1101, variation 0.5, width 128 m. ![Transition weight debug, coast 1101, widths 32/128/256 m](../assets/screenshots/procedural-mini-world/02-4-transition-debug.png) — weight ramp with 0.25 iso-lines; corners round off continuously.
- **Confirmed:** four rule-based landforms in one chunk format; water only where a rule puts it; transition zone stays inside the chunk and is a weight field only; data generation is separate from rendering.
- **Open issues:** neighbour blending itself is not implemented (interface only, by scope); the mountain still has a steep tail (p99 62–71°) and dense small peaks from ridge creases at 4 m sampling; the plain reads as flat in 3D at true metre scale; the continuity bound needed one correction during testing (a diagonal near a corner may move both edge weights, so the bound is 2× rather than √2×); presets are tuned on 3 seeds only; the 02.3 rule "plain has ponds" was replaced by "plain has no water" to match the 02.4 spec.
- **Review status:** Pending review.
- **Next single task:** Review landform presets and the transition weight; then define the neighbour boundary-blend contract before any multi-chunk test.

### 02.5 — T2 terrain analysis: constraints for city generation

- **Date / Stage / Single question:** 2026-10-18 / T2 / Can explainable geographic features and buildability be extracted automatically from the existing 02.4 fields, as one renderer-independent `terrainAnalysis` object?
- **Reused files or functions:** 02.4 `fields` only (`height`, `slope`, `waterMask`, `buildableMask`, `waterSurface`, `boundarySamples`, `grid`) — no regeneration; `EDGES` from `TerrainFields.js`; `checksum` (cellular-noise); `ChunkView` debug-view mechanism; 02.4 verifier helpers (server, browser, composite capture).
- **Changed files + working-tree state:** new `experiments/seed-terrain/TerrainAnalysis.js`; `ChunkView.js` (+ slope and suitability views), `main.js` (+ analysis call, `analysis()` API, two view options), `index.html` (+ one stats row, one legend row); new `scripts/verify-terrain-analysis.mjs`. Generator, chunk spec, and transition logic unchanged (02.4 verifier re-run: pass). Uncommitted.
- **Seed / City DNA / key parameters:** 4 landforms × seeds 1101 / 2202 / 3303, variation 0.5, transition 128 m. Thresholds (all exported in `analysis.thresholds`): suitability high ≤ 5°, medium ≤ 10° (= absolute `buildableMask`), low ≤ 20° and dry above 1 m freeboard (needs grading, not buildable), otherwise unsuitable; fragment < 2,500 m²; direction evidence — linear water elongation ≥ 4, shoreline elongation ≥ 3, relief anisotropy ≥ 0.3, slope coherence ≥ 0.5 and ≥ 0.1°.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…&view=suitability` (or `view=slope`); `window.__seedTerrainLab.analysis()`; `node scripts/verify-terrain-analysis.mjs` checks reproducibility, exact area totals, component counts against an independent BFS, label/area/edge-contact consistency, suitability ⇔ buildableMask, boundary samples ⇔ waterMask and edge water lengths, direction claims only with passing evidence, and river/coast water–land relations.
- **Data interface (`terrainAnalysis`):** `elevationStats` (min, max, range, area-weighted mean, p5/p50/p95), `slopeStats` (mean, land mean, land p50–p99, 8-bin area histogram), `waterCoverage`, `waterRegions` / `buildableRegions` (count, significant/fragment counts, largest share, up to 12 regions with area, centroid, world/grid bounds, touched edges, plus a full label grid), `dominantDirection` (primary type or `unknown`, every candidate with metric, value, threshold, pass), `boundaryConnections` (per edge: water and buildable runs in world metres with region ids), `suitabilityMask` (0–3 per sample), plus `units`, `grid` (layout and world-coordinate formulas), `areaCheck`, and `signature`. Areas use vertex Voronoi weights (edge ½, corner ¼), so the total is exactly 1,048,576 m².
- **Result + checked data:** 12/12 pass, 0 browser errors. Water / buildable / significant buildable regions / direction: plain 0% / 100% / 1 / unknown (tilt coherence 0.29–0.50 < 0.5); river valley 3.3–3.5% / 49–50% / 19–22 / waterAxis 179°, 83.7°, 4.3° (matches each crossing within 30°); coast 8.6–16.8% / 53–60% / 3–9 / shoreline 19.9° with seaward 297° and 136.9° with seaward 46° (toward the wet edges), enclosed bay 2202 → unknown; mountain 0% / 11–16% / 7–10 / unknown, unknown, reliefGrain 84.6° (anisotropy 0.52).
- **Screenshots:** ![Suitability debug view, four landforms, seed 1101](../assets/screenshots/procedural-mini-world/02-5-suitability-debug.png) — dark green high, light green medium, orange low (grading), maroon unsuitable, blue water; seed 1101, variation 0.5.
- **Confirmed:** statistics, regions, edge connections, and suitability come from existing fields with traceable thresholds; directions are reported only with passing evidence; analysis is independent of rendering.
- **Open issues:** `signature` hashes masks and labels only, so uniform plains (2202, 3303) share one signature although their statistics differ; plain tilt is real in the generator but below the coherence threshold, so it stays `unknown` (threshold not tuned to pass); buildable areas on river/mountain terrain are fragmented (250–440 components, most below 2,500 m²); 4-neighbour connectivity is a stated choice; direction thresholds are judged on 12 samples only. No upstream data errors found.
- **Review status:** Pending review.
- **Next single task:** Review the `terrainAnalysis` contract and thresholds; then define how T3 City DNA matching reads it.

### 02.6 — T3 terrain-to-city matching (terrain fit, not identity)

- **Date / Stage / Single question:** 2026-10-18 / T3 / Can the existing `terrainAnalysis` rank the three prototype City DNAs by terrain fit, transparently and deterministically, without claiming city identity or inventing research thresholds?
- **Reused files or functions:** `terrainAnalysis` (02.5) only — no re-analysis; prototype decision and rules M1–M3 / V1–V3 / F1–F3 (`research/prototype-city-selection.md`), families F1 / F2 / F4 (`research/city-longlist-60.md`), Manhattan evidence and TBD list (`research/manhattan-spatial-study.md`), evidence classes from `research/city-research-template.md`; page, GUI, panel rows, and verifier helpers.
- **Changed files + working-tree state:** new `experiments/seed-terrain/cityMatchRules.js` (all weights, thresholds, evidence tags, hints), `CityMatcher.js` (pure matcher); `main.js` (+ match after analysis, City DNA override, `cityMatch()` / `selectDNA()` API), `index.html` (+ match row with top-3 reasons); new `scripts/verify-city-match.mjs`. Terrain, transition, and analysis code unchanged (02.4 and 02.5 verifiers re-run: pass). Uncommitted.
- **Seed / City DNA / key parameters:** 4 landforms × seeds 1101 / 2202 / 3303, variation 0.5, width 128 m. DNAs: `manhattanGrid` (F2), `veniceWaterNetwork` (F1), `fezOrganicCore` (F4). Scoring: fitScore = weighted mean of scored conditions (linear ramps / lookups, conflicts cap it); evidenceCoverage = scored weight / total weight (TBD counts in total); rankScore = fit × coverage; weak fit < 0.4; confidence "medium" needs coverage ≥ 0.8 and ≥ 50% V-tagged weight, otherwise "low". The research CSV rows are empty, so every numeric threshold is tagged A (design assumption, uncalibrated); TBD conditions are never scored.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…&dna=<auto|manhattanGrid|veniceWaterNetwork|fezOrganicCore>`; `window.__seedTerrainLab.cityMatch()`; `node scripts/verify-city-match.mjs` checks determinism, required keys, no geometry in hints, sorted ranks, score = fit × coverage, weak-fit flags, TBD never scored, auto = top, plausibility rules (no water ⇒ Venice 0 via conflict; plain ⇒ grid top and not weak; mountain ⇒ all weak; orientation hint only from a passing direction), manual override for all 3 DNAs without changing terrain, analysis, or ranking, and empty / partial analysis handled without errors.
- **Result + checked data:** 12/12 pass, 0 browser errors. Rankings (rankScore, w = weak): plain → Manhattan 0.80 > Fez 0.29w > Venice 0w (all seeds); river valley → Fez 0.23–0.25w > Venice 0.19w > Manhattan 0.04–0.05w; coast 1101 / 2202 → Manhattan 0.56 / 0.48 > Fez 0.43 > Venice 0.22–0.23w; coast 3303 → Fez 0.40w > Manhattan 0.22w > Venice 0.20w; mountain → all weak (≤ 0.09). Empty analysis → all scores 0, all conditions missing/TBD.
- **Screenshots:** ![Coast 1101 suitability view, auto (Manhattan) vs manual Venice](../assets/screenshots/procedural-mini-world/02-6-city-match-auto-vs-manual.png) — same terrain signature `4A69CE05 · 602F2BF4` in both; panel shows score, fit × coverage, confidence, and the three decisive reasons.
- **Confirmed:** ranking is config-driven, deterministic, and traceable to tagged conditions; terrain fit and identity are separate fields (`selectedDNA.identityRules`, `identityNote`); hints are constraints only; unknowns are listed in `unresolvedEvidence`.
- **Open issues:** first ranking draft let Fez win coast with fit 1.00 from two lenient A-tagged conditions (5 TBD) — fixed by ranking on fit × coverage, which penalises missing research rather than terrain; Venice never fits because no landform makes lagoons or islands (island metric derived from water labels exists, but no terrain produces islands); Fez has no discriminating terrain condition in the research yet; all thresholds are uncalibrated assumptions; plain gives identical scores for every seed (uniform buildable land); an empty analysis still names Manhattan via tie-break (flagged weak fit, score 0); confidence can never reach "high" until research values exist.
- **Review status:** Pending review.
- **Next single task:** Review the rule table in `cityMatchRules.js` (weights, A-tagged ramps, rank formula); then decide whether research calibration (01.1 measurements) or T4 network generation comes first.

### 03.1 — T4 procedural road / canal network (NetworkGraph)

- **Date / Stage / Single question:** 2026-10-18 / T4 / Can one NetworkGraph structure, driven by three strategy configs (Grid, Organic, Canal-Street), produce deterministic, terrain-legal networks with chunk edge ports from fields + terrainAnalysis + cityMatch?
- **Reused files or functions:** `SurfaceQuery.sampleHeight` (iceland-region; bilinear height via a surfaceData adapter); `RoadMeshBuilder` + `DEFAULT_ROAD_MESH_OPTIONS` (road-mesh; debug ribbons, recoloured per class); `SeededRandom` (flavor-clash); `checksum` (cellular-noise); `terrainAnalysis` (regions, labels, boundary runs) and `cityMatch` (selected DNA, orientation hint); page, GUI, DNA override, verifier helpers. Reviewed but not reused: `RoadProjector` (bound to Iceland's single water level), `WFCRoadGenerator` (tile solver, no graph), flavor-clash Venice canal lanes (hand-placed polylines, not generated water).
- **Changed files + working-tree state:** new `experiments/seed-terrain/networkStrategies.js` (all spacings, widths, limits), `NetworkGraph.js` (GraphBuilder, chain collapse, ports, stats), `NetworkGenerator.js` (sampler, Dijkstra, three strategies), `NetworkView.js` (debug layer); `main.js` (+ network after match, layer toggle, `network()` API), `index.html` (+ network row, legend); new `scripts/verify-road-network.mjs`. Terrain, transition, analysis, and matching code unchanged (02.4–02.6 verifiers re-run: pass). Uncommitted on `experiment/terrain-seam`.
- **Seed / City DNA / key parameters:** seeds 1101 / 2202 / 3303 × 4 landforms × 3 DNAs. DNA → strategy: manhattanGrid → grid, fezOrganicCore → organic, veniceWaterNetwork → canalStreet. Grid: avenues 200 m / cross streets 80 m, widths 20 / 12 m, slope ≤ 10°, orientation from `cityMatch.networkHints.orientation` (else 0°, recorded), seed sets lattice phase, primary-only bridge candidates ≤ 80 m. Organic: slope ≤ 20°, gates = longest buildable boundary run per side, centres = buildable-region centroids (proxies; real gates/markets TBD), 26 lanes 40–320 m, widths 8 / 4 m. Canal-Street: canals = least-cost paths inside generated water (kept central), quays 2 cells (8 m) inland, bridge candidates every 260 m ≤ 70 m span, 14 lanes. All values are design assumptions (A); research spacing/width values are TBD. Transition width 128 m (existing control).
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…&dna=…&network=on|off`; `window.__seedTerrainLab.network()`; `node scripts/verify-road-network.mjs` recomputes in the page: determinism (signature + full JSON), finite in-chunk coordinates, edge endpoints = nodes, every 2 m road sample off water and within the strategy slope, canal samples in water, bridge ends on legal land and span limit, duplicate edges, proper crossings (canal ↔ bridge excepted), nodes on other edges' interiors, port side / elevation / legality / outward direction / incidence, components and dead-end ratio vs stats, terrain + analysis unchanged across DNAs, and structural differences.
- **Result + checked data:** 36/36 combinations pass with 0 issues of every type; 0 browser errors. Plain: grid 148–175 edges, 18.4–19.5 km, 1 component, 0% dead ends, mean degree 2.93–3.02, orientation entropy 0.85–0.90, straightness 1.00, 36–38 ports; organic 40–44 edges, ≈ 5.3 km, 44% dead ends, degree ≈ 1.95, entropy 1.19–1.23, straightness 0.94–0.96, 4 ports. River valley canal-street: 1 canal, 4–5 bridge candidates, 1 road component, 23–27% dead ends, 9–10 ports. Grid on river valley / coast: 4–7 / 14–15 components, 62–66% dead ends (strict 10° limit and no secondary bridges). Mountain: every strategy ≤ 3 km of road.
- **Screenshots:** ![Overall: grid on plain, organic on coast, canal-street on river valley (seed 1101)](../assets/screenshots/procedural-mini-world/03-1-network-overall.png) — terrain classes view; white primary, orange secondary, sand lanes, cyan canal, pink bridge candidates, white dots nodes, red dots edge ports. ![Debug: river valley 1101, three strategies, slope view](../assets/screenshots/procedural-mini-world/03-1-network-strategies-debug.png) — same terrain, different DNA overrides.
- **Confirmed:** one graph structure and builder for all strategies; networks only read upstream data; roads never on water or beyond the strategy slope, water crossings only as bridge candidates; every edge port lies on its side, is incident to a network edge, and carries a redirect anchor at the transition inner line (`neighborPortId` reserved, unused).
- **Open issues:** grid fragments on coast and river valley (14–15 components, many dead-end stubs) because truncation is strict and cross streets never bridge — needs a design decision; organic and canal-street are trees (mean degree < 2, few loops), and their gates/centres are terrain proxies, not researched nodes; organic does not cross rivers (gates on the far bank stay unconnected); the enclosed bay (coast 2202) gets no canal, only quays; canal-street on waterless terrain falls back to land streets with a warning; road grade along edges is checked only via terrain slope at samples; the terrain-unchanged check compares the analysis signature and a 4,000-value height prefix, not the full height array; spacings and widths are uncalibrated.
- **Review status:** Pending review.
- **Next single task:** Decide grid truncation / bridge policy and whether organic needs loops; then start T5 block closure from the NetworkGraph.

### 03.2 — Mountain roads and tunnel connectivity

- **Date / Stage / Single question:** 2026-10-18 / T4 / When steep terrain cuts the network, can the generator link it with a grade-limited surface road first and, only when justified, a small number of checked tunnels — inside the existing NetworkGraph?
- **Reused files or functions:** 03.1 `GraphBuilder` (extended), `MinHeap`, `findCrossings`, `createSampler` (`SurfaceQuery` heights), Dijkstra pattern, `terrainAnalysis` / fields; `NetworkView` and `RoadMeshBuilder` ribbons; 03.1 verifier helpers.
- **Changed files + working-tree state:** new `experiments/seed-terrain/TunnelPlanner.js`, new `scripts/verify-tunnels.mjs`; `networkStrategies.js` (+ `CONNECTIVITY`), `NetworkGraph.js` (tunnel kind, `portal` nodes, `splitEdgeAt`, graded split elevations, tunnel stats), `NetworkGenerator.js` (planner call after pruning; exports), `NetworkView.js` (x-ray tunnel line, portal markers; tunnels excluded from ribbons), `main.js` / `index.html` (counts, legend), `scripts/verify-road-network.mjs` (mountain-road and tunnel rules). Terrain, analysis, matching, and DNA rules unchanged. Uncommitted.
- **Seed / City DNA / key parameters:** mountain seeds 1101 / 2202 / 3303 × 3 DNAs; transition 128 m. Demands: road components ≥ 200 m cut off from the main network, and chunk sides without a road port that have ≥ 40 m of legal boundary land; water-separated demands are skipped (bridge policy). Mountain road (A): 16-direction moves, terrain slope ≤ 30°, step grade ≤ 15%. Tunnel (A, test assumptions): 80–700 m, grade ≤ 6%, clearance 7 m, cover ≥ 10 m outside 30 m portal zones, ground ≥ road level in portal zones, no water, entirely outside the transition zone, portals reached by grade-limited approach roads, cost 8 × length + approaches. A tunnel is built only if no surface route exists, or detour > 3 and tunnel cost < 0.6 × surface cost; ≤ 2 per chunk, a second only for a component ≥ 500 m.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=mountain&seed=…&dna=…&view=slope`; `network().connectivity.decisions`; `node scripts/verify-tunnels.mjs` recomputes each tunnel profile from raw heights (length, grade, cover, daylight, water, transition), portal level vs ground (< 0.5 m), portals joined to surface roads, necessity (removing the tunnel disconnects the graph), justification against the recorded surface alternative, duplicates, reproducibility, unchanged analysis, and scenario coverage. `verify-road-network.mjs` re-run on all 36 combinations with mountain-road grade rules: pass.
- **Result + checked data:** 9/9 mountain runs pass, 0 browser errors. Tunnels: 2202 → 0 for every DNA (side demands have no reachable portal outside the transition zone); 1101 → 0 for grid (15 feasible alignments, all rejected because their approach roads would cross the network) and 1 for organic / canal-street (630 m, −0.38%, min cover 11.2 m); 3303 → 1 for every DNA (146–150 m, 2.5–4.5%, min cover 19.5–21.6 m) chosen from 47 feasible of 18,178 evaluated alignments. Every built tunnel had no surface alternative, is necessary, and its portals sit on ground joined to surface roads. Mountain roads: 1–6 per run. Other landforms: 0 tunnels; surface connectors only where slopes split the grid (coast / river valley).
- **Screenshots:** ![Mountain seeds 2202 / 1101 / 3303: 0 / 1 / 1 tunnels](../assets/screenshots/procedural-mini-world/03-2-mountain-tunnels-overall.png) — classes view; sand mountain roads, violet dashed tunnels, yellow portals. ![Tunnel x-ray and recorded profile, mountain 3303 grid](../assets/screenshots/procedural-mini-world/03-2-tunnel-xray-profile.png) — slope view with x-ray line; profile plotted from the stored `tunnel.profile` data.
- **Confirmed:** tunnels are ordinary NetworkGraph edges (`kind: 'tunnel'`) with portals, plan / 3D length, grade, cover profile, approach lengths, demand, surface alternative, candidate counts, and cost; surface roads are always tried first; no tunnel is forced to reach the limit; upstream terrain is never modified.
- **Open issues:** terrain mesh is not opened at portals — geometry is centreline + markers only (TODO: portal cut or frame mesh); the x-ray line is faint at full-chunk camera distance; most side demands on mountains stay unresolved (no grade-limited route and no valid tunnel); during testing two defects were found and fixed — a connector joined the wrong edge in a shared cell (now attaches to the sample closest to the cell centre) and a split point on a mountain road took terrain height instead of the graded profile (now interpolated); mountain-road grade is checked per vertex segment (≥ 3 m), not continuously between vertices; all engineering thresholds are uncalibrated assumptions; no seed produced two tunnels, so the second-tunnel rule is untested.
- **Review status:** Pending review.
- **Next single task:** Decide on portal geometry (terrain cut vs frame mesh) and whether unresolved side demands need another strategy; then resume T5 block closure.

### 04.1 — T5 procedural urban blocks

- **Date / Stage / Single question:** 2026-10-18 / T5 / Can valid closed block polygons (with holes) be extracted from the existing surface roads (real widths), water, and chunk edge, with buildability from the existing fields, for all three network strategies?
- **Reused files or functions:** NetworkGraph (surface edges, widths, node/edge ids), fields (`height`, `waterSurface`, `slope`, `buildableMask`), `terrainAnalysis.suitabilityMask`, `cityMatch` (selected DNA, parcel hint), grid spacing from `networkStrategies.js`, `checksum`, ChunkView debug-view mechanism, verifier helpers. No geometry library is installed; none was added.
- **Method:** availability field on a 1 m grid = min(exact distance to each surface road / bridge centreline − ½ width, bilinear height − water surface); tunnels and canals never enter it. Blocks = 4-connected positive regions; boundaries = marching-squares zero contours with saddles resolved to match the labelling, so rings are closed, simple, and disjoint; holes come out naturally. Each boundary vertex records its cause (road edge id, water, chunk edge). Douglas–Peucker 0.3 m is kept only if the block stays valid. Buildable status from the share of the block in `buildableMask` (≥ 0.8 buildable, ≥ 0.3 partial). Pieces < 100 m² are remnants.
- **Changed files + working-tree state:** new `experiments/seed-terrain/blockRules.js`, `BlockGenerator.js`, `BlockView.js`, `scripts/verify-blocks.mjs`; `ChunkView.js` (+ "Blocks" debug view), `main.js` (+ block generation after the network, `blocks()` API, `waterSurface` added to `fields()` export, view option), `index.html` (+ blocks row, legend). Terrain, analysis, matching, network, and tunnel code unchanged (03.1 and 02.6 verifiers re-run: pass). Uncommitted.
- **Seed / City DNA / key parameters:** seeds 1101 / 2202 / 3303; grid (manhattanGrid) on plain, organic (fezOrganicCore) on coast, canal-street (veniceWaterNetwork) on river valley, plus grid and organic on mountain for tunnel checks. Resolution 1 m, field cap 3 m, min block 100 m², status thresholds 0.8 / 0.3 (all A).
- **Data interface:** `blocks()` → `{ blocks[], terrainBlockIndex (257² lookup: block index, −2 road, −3 water, −4 remnant), stats, signature, units, rules }`; each block has `id, polygon, holes, area, sampleArea, centroid, boundaryEdges {roads[{edgeId,length}], waterLength, chunkBoundaryLength}, adjacentRoads [{edgeId, roadClass, kind, frontage, nodes}], terrainStats, buildableStatus, enclosure (roads | roadsAndWater | waterOnly | clipped), clippedByBoundary, metrics, dnaContext, valid`. Example: grid plain 1101 `B15`, 12,218.5 m², enclosed by edges 1, 15 (primary) and 71, 77 (secondary), buildable share 1.0 (grid design block 12,512 m²; corners are rounded by the road distance field).
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…&dna=…&view=blocks`; `node scripts/verify-blocks.mjs` checks in the page: ring length, self-intersection, orientation, holes inside, area ≥ 100 m², chunk bounds, overlap / water / road-corridor occupancy on a 2 m lattice (tolerances 0.3 m water, 0.6 m road edge), NetworkGraph references, no tunnel frontage, tunnel invariance (blocks recomputed without tunnel edges must match), area accounting, reproducibility.
- **Result + checked data:** 15/15 runs pass with 0 issues of every type; 0 invalid blocks; 0 browser errors; area residual < 1 m²; lattice area within 1% of polygon area. Grid / plain: 83–84 blocks, 48–60 road-enclosed, 23–36 clipped, all buildable; blocks 78–80 ha, road corridors 24.7–26.4 ha. Organic / coast: 4–5 blocks, 0 road-enclosed (1 road + water), 4 clipped regions; blocks 84–92 ha, roads 3.7–4.3 ha, water 9.1–17.6 ha, buildable inside blocks 52–59 ha. Canal-street / river valley: 7–10 blocks, 2–3 enclosed by quays + water, 4–7 clipped, 71–135 remnants; blocks ≈ 98 ha, roads 3.5 ha, water 3.7 ha, buildable inside 50–51 ha. Mountain: 1–2 clipped regions, mostly unbuildable (11–16 ha buildable in ≈ 103 ha); with tunnels present, blocks are identical with or without tunnel edges.
- **Screenshots:** ![Blocks view for grid / organic / canal-street, seed 1101](../assets/screenshots/procedural-mini-world/04-1-blocks-strategies.png) — status colours, clipped tint, outlines. ![Block debug, grid plain 1101, workspace with labels and stats](../assets/screenshots/procedural-mini-world/04-1-blocks-grid-debug.png).
- **Confirmed:** blocks are valid, disjoint, inside the chunk, off water and road corridors, linked to NetworkGraph edges and nodes; tunnels never cut blocks; buildability is measured, not assumed; data is separate from rendering.
- **Open issues:** organic and canal-street networks are tree-like, so they form almost no road-enclosed blocks — their "blocks" are large clipped open regions; a closed-block result for them needs loop-forming networks (not faked here); canal-street leaves 71–135 thin remnants between quays and water; grid blocks have rounded corners (distance-field geometry) instead of sharp road-boundary corners; unbuildable land is reported per block, not cut out of the polygon; transition-zone share per block is not yet recorded; port 4190 would not serve during testing (verifier moved to 4195; cause not investigated).
- **Review status:** Pending review.
- **Next single task:** Decide whether organic / canal-street need loop closure before parcels, and whether steep land should be cut out of blocks; then start parcel subdivision on grid blocks.

### 03.3 — Organic / canal-street loop closure

- **Date / Stage / Single question:** 2026-10-18 / T4 → T5 / Can a local loop-closure step make the tree-like organic and canal-street networks form real enclosed blocks, without faking closures, flattening their character, or touching grid and tunnels?
- **Reused files or functions:** 03.1 `CellNetwork` (shared cells become nodes), `searchPath` (extended), `landCost`, `cellDistance`, seeded `random`; 04.1 Block Generator unchanged (re-run for Before/After); verifier helpers.
- **Algorithm (after lanes, before emitting edges; organic and canal-street only):** (1) dead ends in seeded order, at most `closeShare` of them: try a straight extension along the dead end's heading (greedy 4-neighbour march), else a least-cost link; (2) branch links from mid-lane cells sampled every 40 m. Other road cells are barriers in the search (reached, never crossed), so every meeting point is a shared cell → topological node. A candidate is accepted only if: every interior cell is land, within the strategy slope, outside the transition zone, and not a road; length ≤ `maxLinkLength`; loop perimeter (network distance + new path) within [min, max]; network distance ≥ 2.5 × new path (a real shortcut, not a parallel road); ≥ 2 cells (8 m) from other roads except near its ends; ≥ 50% of cells buildable. Bridges are not in the cell network, so no loop closes across water. Each accepted link is recorded in `network().loops.links`.
- **Changed files + working-tree state:** `experiments/seed-terrain/NetworkGenerator.js` (`closeLoops`, `networkDistances`, `searchPath` gains step count + barrier, `generateNetwork(..., options)`), `networkStrategies.js` (`loops` blocks for organic and canal-street), `main.js` (`?loops=off` reproduces the Before network); new `scripts/verify-loops.mjs`. Grid, tunnels, terrain, analysis, matching, and blocks code unchanged. Uncommitted.
- **Seed / City DNA / key parameters:** seeds 1101 / 2202 / 3303; organic (fezOrganicCore) on coast and plain; canal-street (veniceWaterNetwork) on river valley and coast. Organic loops: link ≤ 200 m, extension ≤ 120 m, perimeter 180–1,000 m, close ≤ 50% of dead ends, ≤ 6 branch links. Canal-street loops: link ≤ 140 m, extension ≤ 100 m, perimeter 140–700 m, close ≤ 60%, ≤ 6 branch links. All A: cityMatch gives no numeric block scale for Fez or Venice (research TBD). During tuning the organic link limit was raised from 160 m to 200 m and the max perimeter from 900 m to 1,000 m because organic lanes are ≈ 180 m apart; the search cost budget was raised from 6× to 10× link length.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…&dna=…&view=blocks[&loops=off]`; `node scripts/verify-loops.mjs` compares Before/After per run and checks every recorded link (transition, water, slope, length, perimeter, goal on the network), invalid blocks, exactly one new cycle per link, all EdgePorts kept, dead-end ratio > 15%, straightness < 0.99, reproducibility. `verify-road-network`, `verify-tunnels`, `verify-blocks` re-run: pass (tunnel results identical to 03.2).
- **Result + checked data (Before → After):** organic coast 1101 / 2202 / 3303: cycles 0→4 / 0→5 / 0→13, dead ends 45→38 / 44→36 / 44→25%, enclosed blocks 0→4 / 1→6 / 0→13 (0→6.4 / 0.1→8.8 / 0→7.1 ha). Organic plain: cycles 0→8–10, dead ends 44→28–29%, enclosed blocks 0→8–10 (10.4–15.4 ha). Canal-street river valley: cycles 3–4→7–8, dead ends 23–27→19–20%, enclosed blocks 2–3→5–9 (≤ 3.8→2.8–4.2 ha). Canal-street coast: cycles 0→1–4, enclosed 6–14→7–18 (0.1–0.3→1.0–4.6 ha). Road length +0.2–1.2 km. Invalid blocks 0→0 everywhere; remnants unchanged or lower.
- **Screenshots:** ![Network Before/After — organic coast 3303, canal-street river valley 3303](../assets/screenshots/procedural-mini-world/03-3-loops-network-before-after.png) ![Blocks Before/After — same runs](../assets/screenshots/procedural-mini-world/03-3-loops-blocks-before-after.png)
- **Confirmed:** new links always create topology (shared cells), never cross water or the transition zone, never remove EdgePorts; organic keeps 25–38% dead ends and curved paths (straightness < 0.99); grid and tunnels unaffected.
- **Open issues:** gains are uneven — coast 1101 / 2202 organic and coast 2202 canal-street add only 1–5 loops; most `noPath` rejections come from sparse networks where no acceptable goal lies within the link limit; enclosed areas stay small relative to the chunk (most land is still in large clipped regions); canal-street enclosed blocks are mostly small quay + water strips; loop size limits are assumptions, not Fez / Venice measurements; two link types (endpoint joins and branch links) were validated, but extension links were rarely accepted (1 per run at most).
- **Review status:** Pending review.
- **Next single task:** Accept or tune the loop limits; then begin parcel subdivision on enclosed blocks.

### 04.1b — Block refinement: buildable polygons, waterfront fragments, transition shares

- **Date / Stage / Single question:** 2026-10-18 / T5 / Can each existing block carry an accurate buildable MultiPolygon, classified fragments (nothing deleted), and transition-band shares, without changing block outlines, roads, or terrain?
- **Reused files or functions:** 04.1 availability field, labelling, marching squares, `dedupeRing` / `simplifyRing` / `ringsIntersect` (now exported); fields (`slope`, `height`, `waterSurface`), `CHUNK.maxBuildableSlope` (10°) and `CHUNK.shoreFreeboard` (1 m) as the existing buildable rule; ChunkView "Blocks" view and BlockView outlines; verifier helpers.
- **Method:** (1) Buildable field on the same 1 m grid = min(block availability, distance to the block's final simplified edges − 0.6 m, (10° − bilinear slope)·0.2, height − water surface − 1 m); contoured with the 04.1 marching squares → MultiPolygons with holes, each inside its block (pieces < 25 m² counted as unbuildable; a simplified piece is kept only if valid and contained, else the raw contour). (2) Former remnants (< 100 m²) are kept as `fragments`; they and thin water-touching blocks (< 2,500 m², width 2A/P < 10 m) are classified in order: buildableFragment → publicSpaceCandidate → waterfrontReserve → unbuildable, with reasons. Merge candidates (regions within 2 samples) are recorded with their separator; a merge is legal only with no road, water, or chunk edge between. (3) Transition areas by exact Sutherland–Hodgman clipping against the inner square (corners counted once), for blocks and buildable pieces.
- **Changed files + working-tree state:** new `experiments/seed-terrain/BlockRefinement.js`, `scripts/verify-block-refinement.mjs`; `BlockGenerator.js` (remnants kept as fragments, helpers exported, refinement call, fragment codes ≤ −10 in `terrainBlockIndex`), `blockRules.js` (`buildable`, `fragments`), `ChunkView.js` / `BlockView.js` (unbuildable shading, buildable outlines, fragment colours, transition inner line), `main.js` / `index.html` (panel, legend). Block outlines, roads, tunnels, terrain unchanged (04.1 and 03.3 verifiers re-run: pass). Uncommitted.
- **Data interface (added per block; polygon, id, road refs, DNA context unchanged):** `buildablePolygons [{polygon, holes, area}]`, `buildableArea`, `unbuildableArea`, `buildableRasterArea`, `buildableAreaError`, `transitionArea`, `transitionAreaRatio`, `buildableTransitionArea`, `buildableTransitionRatio`, `fragmentClassification` (null or `{source, class, reasons, width, area, roadFrontage, waterFrontage, buildableShare, meanSlope}`). New `result.fragments[]` (same buildable/transition fields) and `result.refinement` (before/after fragment counts, classes, merge candidates, area totals, transition totals).
- **Seed / City DNA / key parameters:** seeds 1101 / 2202 / 3303; grid / plain, organic / coast, canal-street / river valley and coast; transition 128 m (+ 32 / 256 m width test). Edge margin 0.6 m, min piece 25 m², fragment thresholds as in `blockRules.js` (all A, test parameters, not building codes).
- **Entry point + verification method:** `/experiments/seed-terrain/?…&view=blocks`; `blocks()`; `node scripts/verify-block-refinement.mjs` checks with stratified-jitter sampling (one random point per 2 m cell): ring validity / orientation / holes, buildable inside its own block and chunk, not on water (freeboard), not steep, not on road corridors, area relations, polygon vs sample area (total < 1%, mean boundary offset < 1 m), transition area vs samples, band upper bound, fragments all classified and none deleted, no legal merge forced, reproducibility, width series.
- **Result + checked data:** 12/12 runs + width series pass, 0 invalid / uncontained pieces, 0 browser errors. Grid / plain: blocks 78–80 ha → buildable 76–78 ha; the 1.9–2.0 ha difference is the 0.6 m edge margin (all of it is otherwise buildable). Organic / coast: 84–92 ha → buildable 51–59 ha, unbuildable 25–35 ha (steep land). Canal-street / river valley: ≈ 98 ha → buildable 49–50 ha. Area error vs samples: total ≤ 0.04%, mean boundary offset ≤ 0.24 m. Fragments: canal-street river valley 72–134 classified (almost all waterfrontReserve, 0.09–0.2 ha in total), coast 36–93 (waterfrontReserve, plus 2 publicSpaceCandidate on 3303); organic coast 2202: 3 waterfrontReserve + 1 publicSpaceCandidate; grid plain 3303: 15 unbuildable; deleted 0 everywhere. Merge candidates 0–145 per run, legal 0 (separated by water or road). Transition band (128 m): 39–48% of block area, buildable share in band 40–51%; width 32 / 128 / 256 m → grid plain block area in band 10.0 / 34.9 / 59.8 ha with unchanged block polygons; river valley network geometry changes with width (03.3 loops avoid the band), so its blocks differ by width.
- **Screenshots:** ![Blocks view with buildable outlines — grid / organic / canal-street, seed 1101](../assets/screenshots/procedural-mini-world/04-1b-buildable-strategies.png) ![Canal-street river valley 1101 — blocks, buildable, waterfront reserves, transition line, panel](../assets/screenshots/procedural-mini-world/04-1b-canal-refinement-debug.png)
- **Problems found during testing (fixed / explained):** buildable outlines could cross block outlines where both were simplified independently → margin now measured to the final block edges, and applied to samples outside the block too (one sample had sat exactly on a raw edge); the verifier's regular 2 m lattice aliased against the grid (≈ 2% bias) → stratified jitter; per-block relative error was meaningless for thin blocks → mean boundary offset; "network changes with width" was metadata only on the grid → geometry-only comparison.
- **Open issues:** no legal fragment merge exists under the current geometry (every pair is separated by water or road), so merging is effectively a no-op; waterfront fragments are mostly 1–50 m² slivers — classified, not consolidated; the 0.6 m margin removes ≈ 2% of buildable area on grid blocks; transition shares for canal-street depend on the network, which depends on the width; buildable rule uses only slope and freeboard (no flood, legal, or setback rules, by scope).
- **Review status:** Pending review.
- **Next single task:** Start parcel subdivision on `buildablePolygons` of enclosed grid blocks first; decide later whether waterfront reserves become a public-edge layer.

### 04.2 — Road-oriented parcel subdivision

- **Date / Stage / Single question:** 2026-10-18 / T5 → T6 / Can parcels be generated from real surface-road frontage inside `buildablePolygons`, at the selected DNA's lot scale, with valid geometry, real topological frontage, and explicit reserve for land that cannot be parcelled?
- **Reused files or functions:** 04.1 / 04.1b block field, labels, buildable field (exposed as hidden `_internal`), `contours`, `label`, `dedupeRing`, `simplifyRing`, `ringsIntersect`, `transitionArea`; NetworkGraph edges (surface roads, widths, nodes); `cityMatch.selectedDNA`; `SeededRandom`; Blocks debug view and BlockView; verifier helpers.
- **Method:** (1) Frontage runs: every `road` edge (bridges and tunnels excluded) is walked in 2 m steps; on each side a probe 2 m inside the road edge finds the fronting block; consecutive hits form a run on the road-edge line (road id, class, nodes). (2) Runs are cut at the DNA target frontage (grid equal, organic / canal seeded jitter); remainders below `minFrontage` are merged. End pieces of two different roads within 12 m in one block form a corner lot. (3) Lot cells: each buildable 1 m sample takes its nearest lot; the cell value is min over other lots X of (dX − dP) / |eP − eX| (first-order distance to the shared bisector), capped by the depth limit, combined with the buildable field and a 0.25 m inset; the pairwise term is antisymmetric, so neighbours share one boundary and cannot overlap. (4) Polygons by local marching squares per lot; disconnected parts and lots that fail area, contact, or validity rules become residuals with reasons. (5) Frontage contact is measured, not assumed: each piece is walked in 1 m steps and probed inward up to 2.35 m for samples of the kept polygon; only roads with measured contact count. (6) Buildable land in blocks not covered by a valid parcel is reserve (reason: no road frontage, or beyond lot depth / unresolved).
- **Changed files + working-tree state:** new `experiments/seed-terrain/parcelRules.js`, `ParcelGenerator.js`, `ParcelView.js`, `scripts/verify-parcels.mjs`; `BlockGenerator.js` (hidden `_internal`), `BlockRefinement.js` (exports `transitionArea`, keeps the buildable field), `ChunkView.js` ("parcels" view), `main.js` (parcel step, `parcels()` API, view option, `?focus=x,z,distance` camera start), `index.html` (row, legend). Terrain, network, tunnels, and block outlines unchanged (04.1 and 04.1b verifiers re-run: pass). Uncommitted.
- **Seed / City DNA / key parameters:** seeds 1101 / 2202 / 3303; grid (manhattanGrid) / plain, organic (fezOrganicCore) / coast, canal-street (veniceWaterNetwork) / river valley. Targets (A, lot sizes TBD in research): grid frontage 15 m, depth ≤ 32 m, min frontage 6 m, min area 90 m²; organic 10 m ± 35%, depth ≤ 22 m, min 5 m / 50 m²; canal-street 9 m ± 25%, depth ≤ 20 m, min 5 m / 50 m². Inset 0.25 m, simplify 0.2 m, corner join 12 m.
- **Data interface:** `parcels()` → `{ parcels[], residuals[], reserve[], terrainParcelIndex, stats, signature, rules }`; each parcel: `id, blockId, polygon, holes, area, frontageRoadId, frontages[{edgeId, roadClass, length, roadNodes}], frontageType (road | corner), frontageLength (measured contact), canalFrontage, orientation{inwardDeg, frontageAxisDeg}, depth, terrainStats, buildableStatus, transitionRatio, mayBeAdjusted, clippedBlock, roadNodes, frontageLines, buildingInputs {setback, coverage, height: null — TBD}`. Example: grid plain 1101 `B15-P0` corner lot, 217.8 m², frontage 16 m on primary edge 1 + 14 m on secondary edge 71; `B15-P5` 387.8 m², 14 m on primary edge 15, depth 31.7 m.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…&dna=…&view=parcels[&focus=x,z,distance]`; `node scripts/verify-parcels.mjs` checks ring validity and orientation, min area, chunk bounds, frontage topology (fronting edge is a `road` of the parcel's own block and the parcel reaches its road edge within 2.35 m), overlap / buildable containment (0.6 m edge tolerance) / water / slope / road corridor on stratified 2 m samples, polygon vs sampled area (< 1%), reproducibility, abnormal blocks (> 1,000 m² buildable with no parcel).
- **Result + checked data:** 9/9 runs pass with 0 issues; valid frontage 100%; 0 browser errors; area error ≤ 0.29%; abnormal blocks: none. Grid / plain: 1,810–1,862 parcels (260 corner), mean frontage 16.0–16.6 m, mean 359–366 m², depth 28.4–28.5 m, uses 86.3–86.4% of buildable land, reserve 8.7–9.3 ha; 3303 has 50 lots below 90 m² left unresolved. Organic / coast: 660–717 parcels (40–75 corner), mean frontage 9.4–10.2 m, mean 169–182 m², uses 20.9–21.9%, reserve 39.8–45.9 ha. Canal-street / river valley: 465–520 parcels (30–36 corner), mean frontage 8.3–8.7 m, mean 151–153 m², uses 14.4–15.8%, reserve ≈ 42 ha. Unresolved lots per organic / canal run: 300–600 (below min area, disconnected by steep land, no real contact, nothing buildable within depth). Parcels in the transition band (flagged `mayBeAdjusted`): 137–874 per run.
- **Screenshots:** ![Parcels view — grid / organic / canal-street, seed 1101](../assets/screenshots/procedural-mini-world/04-2-parcels-strategies.png) ![Close-ups — grid block B15 frontage and corner lots; canal-street lots on lanes and quays](../assets/screenshots/procedural-mini-world/04-2-parcels-frontage-closeup.png)
- **Problems found during testing (fixed):** the first lot-cell term ((d2 − d1)/2) is not a metric distance; with the inset it shrank lots to ≈ 7 m width → replaced by the first-order bisector distance (grid utilisation 49% → 86%); corner lots recorded a frontage road they did not reach → frontage is now measured contact on the kept polygon part only; per-lot neighbour evaluation was slow (4.5 s) → foreign samples use only their nearest lot (same shared boundary), now ≈ 2.3 s for grid chunks.
- **Open issues:** organic and canal-street use only 14–22% of buildable land: most of it lies farther than one lot depth from any road (sparse networks), so it stays reserve — not forced into parcels; canal-street lots almost never face water (0–4 canal-facing parcels) because quays sit 8 m inland and the quay–water strip is a waterfront fragment; parcel fills in the 3D view are blurry (4 m vertex colours) while outlines are exact; lot sizes, depths, and courtyard rules are assumptions (research TBD); building envelope inputs are placeholders; grid chunks take ≈ 2.3 s to parcel.
- **Review status:** Pending review.
- **Next single task:** Decide whether interior reserve in organic / canal-street needs secondary access lanes (upstream network) or stays reserve; then define the building envelope rules (setback, coverage, height) for grid parcels.

### 05.1 — Building footprints and grey-box extrusion

- **Date / Stage / Single question:** 2026-10-18 / T6 / Can each valid parcel receive 0 or 1 grey-box building whose footprint follows its road frontage and setbacks, whose height follows the selected DNA, and whose base sits on the terrain without floating or cutting it?
- **Pre-check:** all 04.2 parcels carry a valid polygon, measured frontage lines, a road reference, buildable status, and terrain stats (verified in 04.2); no random point placement was needed.
- **Reused files or functions:** 04.2 parcels (`frontageLines`, `frontages`, `orientation`, `mayBeAdjusted`), `contours`, `label`, `dedupeRing`, `simplifyRing`, `ringsIntersect`, `edgePointLocal` (now exported); `SeededRandom`; three's `ExtrudeGeometry` and `BufferGeometryUtils.mergeGeometries`; ParcelView, network ribbons, debug-view mechanism; verifier helpers.
- **Method:** footprint = contour of a per-parcel local field min(signed distance inside parcel − side setback, distance from frontage line − front setback, max depth − distance from frontage line) at 1 m; footprints not contained (≥ setback − 0.1 m inside, no edge crossing) are recomputed at 0.5 m, then 0.25 m, else the parcel stays vacant. Organic (Fez) parcels ≥ 140 m² use a 4.5 m ring band; the courtyard is kept only if the void is ≥ 12 m², otherwise a solid footprint is used. Occupancy and height jitter use a per-parcel random stream keyed by the parcel id (independent of terrain / network seeds). Height = DNA floor range × clamp(centre gradient around a seeded centre + road class + parcel area, × bounded jitter). Ground: terrain sampled under the footprint (edges every 0.5 m + 1 m lattice); ground floor at the highest point, mesh bottom 0.5 m below the lowest point (plinth); drops > 4 m leave the parcel vacant. One merged mesh for all buildings.
- **Changed files + working-tree state:** new `experiments/seed-terrain/buildingRules.js`, `BuildingGenerator.js`, `BuildingView.js`, `scripts/verify-buildings.mjs`; `ParcelGenerator.js` (exports `edgePointLocal`), `main.js` (building step, "Buildings" view, `buildings()` API), `index.html` (row, legend). Terrain, network, tunnels, blocks, parcels unchanged (04.2 verifier re-run: pass). Uncommitted on `experiment/terrain-seam` (`experiments/seed-terrain/` and `scripts/` untracked).
- **Seed / City DNA / key parameters (all A, research TBD):** seeds 1101 / 2202 / 3303. Grid (manhattanGrid) / plain: occupancy 0.92, floors 3–32 × 3.6 m, max depth 26 m, centre radius 380 m. Organic (fezOrganicCore) / coast: occupancy 0.85, floors 1–4 × 3.2 m, depth 16 m, courtyard ring 4.5 m. Canal-street (veniceWaterNetwork) / river valley: occupancy 0.85, floors 2–6 × 3.3 m, depth 14 m. Side setback 0.4 m, front setback 0 m.
- **Data interface:** `buildings()` → `{ buildings[], vacant[{parcelId, blockId, reason}], stats, signature, rules }`; each building: `id, parcelId, blockId, footprint{polygon, holes}, footprintArea, baseElevation, groundMin, plinthHeight, bottomElevation, height, floorsEstimate, coverageRatio, frontageRoadId, frontageType, orientationDeg, buildingType (streetFrontage | cornerFrontage | courtyard), validationFlags{inTransition, plinth, courtyard, canalFacing, multiPartDropped, refinedResolution}`. Example: grid `B15-P5-H` 330 m², 12 floors / 43.2 m, coverage 0.85, plinth 0.42 m; organic `B0-P0-H` courtyard house, 204 m² with one void, 2 floors, plinth 1.69 m.
- **Entry point + verification method:** `/experiments/seed-terrain/?…&view=buildings[&focus=x,z,distance]`; `node scripts/verify-buildings.mjs` checks footprint validity / orientation / holes, containment in the parcel with setback, chunk bounds, height = floors × floor height within the DNA range, ground contact re-sampled independently (mesh bottom below the lowest ground, floor not below the highest ground, plinth ≤ 4 m), collisions / water / slope / road corridor on stratified 2 m samples, footprint area vs samples (< 2%), occupancy within the density rule, ≥ 3 distinct floor counts, grid p90 / p10 ≥ 1.8, street-wall share, orientation deviation, reproducibility, upstream signatures unchanged.
- **Result + checked data:** 9/9 runs pass with 0 issues; 0 browser errors. Grid: 1,664–1,702 buildings (91–92% of parcels), mean height 60.1–60.5 m (p10 36–40, p50 54, p90 90–94, max 115; 25–26 floor counts), coverage 79% of built parcels (72–73% of all parcels), 236–249 corner buildings. Organic: 517–589 buildings (78–82%), mean 5.1–5.6 m (1–3 floors), coverage 69–71%, 98–132 courtyard houses. Canal-street: 374–436 buildings (79–84%), mean 10.0–10.8 m (2–5 floors), coverage 63–64%. Street-wall share 100% everywhere (footprint within 3.0 m of the road edge); mean axis deviation from frontage 9–14°. Vacant: density rule plus 8–36 narrow footprints per organic / canal run and 1 terrain drop > 4 m.
- **Screenshots:** ![Full-chunk grey box — grid / organic / canal-street, seed 1101](../assets/screenshots/procedural-mini-world/05-1-buildings-overall.png) ![Close-ups — grid street wall, canal-street lanes and quays, organic courtyards](../assets/screenshots/procedural-mini-world/05-1-buildings-street-closeup.png)
- **Problems found during testing (fixed / explained):** 54 grid footprints crossed sharp parcel corners at 1 m resolution → containment check with finer-grid retry; one organic floor sat below a local ground high point missed by 2 m sampling → 1 m lattice + 0.5 m edge sampling; street-wall share first used an arbitrary 2.0 m threshold (70% on seed 1101, all buildings actually within 2.5 m) → derived 3.0 m threshold from the intended offsets; in-page regeneration used 3-decimal exported heights, so it now only checks that upstream state is untouched (reproducibility comes from reload comparison).
- **Open issues:** grid heights are tall overall (mean ≈ 60 m) — a prototype assumption with no Manhattan measurement yet; organic heights use only 3 floor counts; canal-street buildings almost never face water (0–3 per run) because lots front lanes / quays; courtyard ring is a simplified void; full page rebuild for grid chunks now takes ≈ 5–6 s (blocks + parcels + buildings); no façades, roofs, or materials by scope.
- **Review status:** Pending review.
- **Next single task:** Review DNA height / coverage assumptions against research (Manhattan PLUTO heights first); decide whether pipeline performance needs work before multi-chunk tests.

### 05.1b-1 — Volumetric terrain foundation (closed solid chunk)

- **Date / Stage / Single question:** 2026-10-18 / T6 (tunnel prerequisite) / Can the open terrain surface become a closed, manifold solid (surface + walls + base) without a second terrain, voxels, or any change to heights and downstream interfaces?
- **Reused files or functions:** the rendered surface `PlaneGeometry` (257 × 257, indexed) in `ChunkView` and its vertex positions; fields `height` (sole elevation authority); `checksum`-style hashing; 02.4 evidence for height comparison; verifier helpers.
- **Mesh structure:** surface unchanged (66,049 vertices, 131,072 triangles). Walls: one quad per surface boundary half-edge (edges used by exactly one surface triangle), wound opposite to it, down to a flat base → 1,024 quads; consistent outward orientation by construction. Base: fan from one centre vertex to the 1,024-vertex base ring (a corner fan would create degenerate triangles, since ring points along each side are collinear). Welded result: 67,074 vertices, 201,216 edges, 134,144 faces, Euler characteristic 2. Walls + base are a separate flat-shaded mesh whose top ring copies the surface boundary coordinates bit for bit. Base elevation = min(−60 m, min terrain − 20 m) (A; one common base simplifies later joins and leaves room below roads for tunnels).
- **Changed files + working-tree state:** new `experiments/seed-terrain/TerrainShell.js` (shell builder, closed-mesh check, prism volume), `scripts/verify-solid-terrain.mjs`; `ChunkView.js` (shell mesh, `solidReport`), `main.js` (`?camera=side`, `solid()` API). Terrain generator, heights, water, roads, tunnels, blocks, parcels, buildings unchanged (02.4 and 05.1 verifiers re-run: pass). Uncommitted.
- **Seed / parameters:** plain 1101, river valley 2202, coast 3303, mountain 1101 at variation 0.5; low-elevation coast 1101 and high-relief mountain 3303 at variation 1.0; transition 128 m; base −60 m, min thickness 20 m.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=…&seed=…[&camera=side]`; `window.__seedTerrainLab.solid()`; `node scripts/verify-solid-terrain.mjs` welds the rendered surface and shell by exact position and checks open / non-manifold / inconsistently oriented edges, degenerate and duplicate faces, Euler characteristic, signed (divergence) volume vs the exact prism volume of the height field, base below terrain by ≥ 20 m, rendered surface y = height field, heights identical to the 02.4 evidence, reproducibility, plus a synthetic terrain dipping to −75 m (base must move to −95 m).
- **Result + checked data:** 6/6 cases + synthetic pass; 0 browser errors. Every case: 0 open, 0 non-manifold, 0 inconsistent edges, 0 degenerate / duplicate faces, χ = 2, volume relative error ≤ 1.4e-14 (positive → outward normals). Terrain vs base: plain 18–28 m (78 m thick), river valley 26–92 m (86 m), coast −10–45 m (50 m), mountain 157–337 m (217 m), low coast −10–60 m (50 m), high mountain 150–471 m (210 m). Heights for the four default cases are identical to 02.4. Synthetic low case: base −95 m, watertight, χ = 2.
- **Screenshots:** ![Solid chunks — plain, river valley, coast, mountain](../assets/screenshots/procedural-mini-world/05-1b-solid-terrain-overall.png) ![Side views — low coast, high mountain, plain: thickness above the −60 m base](../assets/screenshots/procedural-mini-world/05-1b-solid-terrain-side.png)
- **Confirmed:** a closed, consistently oriented, manifold solid from the existing surface plus 1,024 wall quads and a base fan; no second terrain, no voxels; all world coordinates and sampling interfaces unchanged.
- **Open issues:** water stays a separate open sheet (the sea is not part of the solid); the debug view is a side camera, not a capped cross-section (a capped cut needs stencil or boolean work — deferred with the tunnel step); the solid exists only as render geometry plus its check, no exported mesh file yet; a common base of −60 m is an assumption that later chunk joins should confirm.
- **Review status:** Pending review.
- **Next single task:** 05.1b-2 — cut real tunnel openings into this solid at the planned portals (local surface re-triangulation + tube), keeping the closed-mesh check passing.

### 05.1b-2 — Tunnel excavation and geometry

- **Date / Stage / Single question:** 2026-10-18 / T6 / Can each valid NetworkGraph tunnel edge become a real excavated passage — open cuts, portal faces, and an arch tube — inside the closed solid, while the solid stays a valid closed manifold and the height field stays untouched?
- **Pre-checks:** 05.1b-1 solid closed (χ = 2, 0 open edges); tunnel edges carry portals, straight plan line, linear road level (grade ≤ 6%), cover profile. Existing tools: no mesh boolean / CSG / SDF-mesh library in the repo (`three-mesh-bvh` is ray acceleration and `webgl-sdf-generator` is text SDF, both pulled in by drei); only `ShapeUtils` (earcut) and the 04.x marching-squares helpers. A global boolean or voxel pass was therefore replaced by local reconstruction.
- **Geometry strategy (local reconstruction):** portal stations sA / sB = first points from each end where ground covers the arch by ≥ 1 m; open cuts [u0, sA] and [sB, u1] = rotated rectangles 12 m wide (9 m tube + 2 × 1.5 m) whose start u0 / end u1 is as far out as ground stays ≥ 0.2 m above the road. Surface triangles crossed by a cut are replaced by T − R from an exact boundary walk (only canonical edge-intersection points and rectangle corners, shared by both neighbours) triangulated with earcut; fully covered triangles are dropped. Each cut is rebuilt as road floor at design level (centroid fan), two vertical side walls and a lip wall (strips from the hole boundary down to road level), and a vertical portal face with an arch notch (earcut on the simple polygon; a zipper triangulation folded under the arch dome and was replaced). The tube is an arch section (9 m wide, 7 m clearance, 2.5 m walls + semicircle) lofted every ≈ 4 m between the portal rings, which are the portal notches themselves. Expected topology: χ = 2 − 2·tunnels; expected volume = prism − cut volume − tube volume (both exact).
- **Rejection rules (tunnel kept in the graph, solid left untouched):** no portal location, tube < 20 m, tube vertex with < 1 m ground above (daylight), cut needing fill or not monotone, cut / tube over water, road < 5 m above the base, cut within 8 m of the chunk edge, portal road > 0.5 m off the ground, open approach > 1.5 m off the ground, overlap with an accepted tunnel's cuts or tube, cut crossing another surface road or a building, per-chunk limit (2).
- **Changed files + working-tree state:** new `experiments/seed-terrain/TunnelGeometry.js`, `scripts/verify-tunnel-excavation.mjs`; `ChunkView.js` (full index kept, cut-aware surface index, rim and tunnel meshes, rim recolouring, `setXray`, tunnel-aware `solidReport`), `TerrainShell.js` (Euler count uses referenced vertices only), `main.js` (tunnel step after buildings with current heights, `tunnels()` API, `?xray=1`, debug handle `__seedTerrainScene`). Network, terrain, parcels, buildings, chunk size, DNA unchanged (05.1b-1, 03.2, 05.1 verifiers re-run: pass). Uncommitted on `experiment/terrain-seam` (37 untracked paths incl. `experiments/seed-terrain/`, `scripts/`).
- **Seed / DNA / parameters (all A):** A — plain 1101 grid, mountain 2202 grid (no tunnels); B — mountain 3303 grid, mountain 1101 organic, mountain 3303 organic (one tunnel each); C — synthetic candidates on mountain 3303 (4 m shifted copy, 60° crossing copy, limit 0); D — tunnel raised 20 m, tunnel across the plain, tunnel from the sea on coast 1101. Width 9 m, clearance 7 m, cut margin 1.5 m, portal cover 1 m, min rock 1 m, min cut depth 0.2 m, ring step 4 m.
- **Entry point + verification method:** `/experiments/seed-terrain/?landform=mountain&seed=3303&dna=manhattanGrid[&xray=1][&focus=x,z,d]`; `window.__seedTerrainLab.tunnels()` and `solid()`; `node scripts/verify-tunnel-excavation.mjs` checks the rendered solid (open / non-manifold / inconsistent edges, degenerate / duplicate faces, χ vs 2 − 2·tunnels, volume vs prism − excavation), through-passage rays at the centre (half clearance) and near both walls from cut start to cut end against every solid triangle, floor at design level, clearance and half-width, cover over tube vertices, patch-edge / surface-triangle crossings, grade change against approach roads, reproducibility, identity with 05.1b-1 when there is no tunnel, and the C / D refusals leaving the solid untouched.
- **Result + checked data:** all checks pass, 0 browser errors. A: 67,074 V / 134,144 F, χ = 2, identical to 05.1b-1. B: 3 tunnels built — mountain 3303 grid: tube 120.5 m, cuts 12.5 / 10.5 m, lips 0.48 / 1.15 m, grade 4.53%, min tube cover 4.5 m; mountain 1101 organic: tube 601.2 m, cuts 14.5 / 11.0 m, lips 0.85 / 0.55 m, grade −0.38%, cover 3.4 m; mountain 3303 organic: tube 123.4 m, cuts 11.5 / 13.5 m, grade 2.52%, cover 4.4 m. Each: χ = 0, 0 open / inconsistent / degenerate, volume error ≤ 5.9e-12, rays blocked 0 / 3, crossings 0, clearance 7 m, floor at design level. C: real accepted, 4 m copy rejected (intersects tunnel real), 60° copy rejected (cut would need fill), limit 0 rejects. D: raised (portal road 20 m off the ground), plain (no portal location), sea (portal road 0.6 m off the ground) — all rejected with nothing cut. Geometry time ≈ 25–30 ms per tunnel.
- **Screenshots:** ![Portal close-ups — mountain 3303 grid and mountain 1101 organic, both ends](../assets/screenshots/procedural-mini-world/05-1b2-tunnel-portals.png) ![X-ray — tubes inside the solid](../assets/screenshots/procedural-mini-world/05-1b2-tunnel-xray.png)
- **Problems found during testing (fixed):** zipper portal triangulation folded under the arch (8–10 inconsistent edges) → earcut on the portal polygon; a tunnel raised 20 m above the ground was accepted because portals were only searched inside the hill → portal ground-contact and open-approach rules; tunnel rebuild first ran before the new seed's heights were written → ordering fixed; Euler count included cut-away grid vertices → counts referenced vertices only.
- **Open issues:** grade change at portals reaches 12.8–19.0% (15% mountain approach roads meet 0.4–4.5% tunnels) — reported, not enforced; the water rule was not exercised by scenario D (the sea candidate failed ground contact first); lips of 0.25–1.15 m remain where the open cut starts (a step, not a ramp); minimum tube cover inside the portal zones is 3.4–4.5 m (the 10 m rule applies only beyond 30 m); portal close-ups at 70 m height show the cut and arch only partly (no near-ground camera); no portal frame / lining / lighting by scope; the 60° crossing candidate was rejected by its own cut rule, so a geometric crossing between two otherwise valid tunnels was not directly exercised.
- **Review status:** Pending review.
- **Next single task:** Decide whether portal grade transitions need vertical curves on the approach roads (03.2 rule change) before any visual polish of portals.

### 06.1 — City DNA 3 → 6 (Chicago, Amsterdam, Lisbon by configuration)

- **Date / Stage / Single question:** 2026-10-18 / T3–T6 / Can three more cities (Chicago, Amsterdam, Lisbon) be added purely as City DNA configuration on the existing Grid / Organic / Canal-Street strategies, selectable manually and in auto-match, while the original three DNAs and all upstream terrain stay bit-identical?
- **Pre-checks:** schema = `CITY_DNA` (conditions, conflicts, hints) + `DNA_STRATEGY` + `PARCEL_RULES.byDNA` + `BUILDING_RULES.byDNA`; the network read `STRATEGIES[strategy]` only, so a per-DNA parameter variant was impossible without one hook. Research available: longlist rows 02 Amsterdam (F1), 10 Chicago (F2), 35 Lisbon (F6) — candidate features only, all "to be verified", no study, no source anchor, no research-template row. Baseline of the original DNAs recorded first (`city-dna-baseline.json`, 36 runs).
- **Changes:** `networkStrategies.js` — 3 `DNA_STRATEGY` entries, `DNA_NETWORK_OVERRIDES`, `strategyParams(dna)` (strategy defaults + one-level merge); `NetworkGenerator.js` — params from `strategyParams`, optional `fixedAxisDeg` in the grid strategy (2 lines); `BlockGenerator.js` — expected grid block for any grid-strategy DNA (informational stat); `cityMatchRules.js` — 3 DNA entries with conditions / conflicts / hints and a new `unsupported` list, order extended to 6; `CityMatcher.js` — two report strings; `parcelRules.js`, `buildingRules.js` — 3 `byDNA` entries; `scripts/verify-city-match.mjs` — 6 DNAs, Amsterdam no-water check; new `scripts/verify-city-dna.mjs`. No new generator, no terrain / tunnel / chunk / transition change. The selector lists DNAs from `CITY_DNA`, so no UI code changed.
- **New DNA configs (all numbers A; "src TBD" = commonly cited figure without a registered source):**
  - `chicagoGrid` (Grid): 200 × 100 m spacing, widths 30 / 20 m, fixed cardinal axis 0°, bridges on every street (span ≤ 120 m); lots 7.6 × 38 m (25 × 125 ft, src TBD); 2–45 floors, centre weight 0.9, radius 220 m (tight tower core). Match: continuous land (w3), flat land (w2), water crossing the grid (w2: splitsLand 1 / boundaryOnly 0.6 / none 0.3), 2 TBD.
  - `amsterdamCanalRing` (Canal-Street): canal width 20 m, bridges every 120 m (Venice 260), 24 lanes, max slope 10°, loop close share 0.85; lots 7 m × 30 m deep; 3–5 floors, occupancy 0.95, building depth 18 m. Match: water fraction ramp 0.03–0.2 (w3), flat land (w2), land split by water (w1), 2 TBD (ring canals, widths); no-water conflict cap 0.
  - `lisbonHillCore` (Organic): 5 hill centres, slope penalty 1.5 + climb penalty 2 (contour-following lanes), 32 lanes, valley primary 10 m; lots 8 m, depth 18 m; 3–6 floors, street-driven height. Match: mixed-slope share ramp 0.4–0.8 (w2), buildable core (w1), water as edge (w1), 2 TBD (hill count, valley axis).
- **Unsupported (recorded in `CITY_DNA.*.unsupported`, not faked):** Chicago — mid-block alleys, height peaks at transit nodes, lake vs river edge, diagonal arterials. Amsterdam — concentric ring canals (would need canals written into the height field = upstream change), canal-facing perpendicular lots, back gardens. Lisbon — stairs / funiculars, orthogonal Baixa grid in the valley, hill-top centres / viewpoints, terraced platforms.
- **Seed / parameters / method:** 4 landforms × seeds 1101 / 2202 / 3303 × 6 DNAs = 72 runs via manual `selectDNA` on one loaded terrain; variation 0.5, transition 128 m. Shared terrain for the visual comparison: coast 1101. Suitable terrain per DNA = test terrain with the highest rankScore (data, not hand-picked). `node scripts/verify-city-dna.mjs [baseline]` checks config validity, selection / GUI label / strategy / network params / parcel + building rule = config, terrain signatures unchanged by a city switch, ranking unchanged by a manual switch, fresh `?dna=` load = switch result, switch-back stability, and baseline regression.
- **Result:** 72 / 72 runs ok and non-empty; 0 invalid blocks; 0 browser errors; mean rebuild 2.0 s (max 4.7 s, Chicago on plain). Original DNAs 36 / 36 bit-identical to the baseline (network, blocks, parcels, buildings signatures). Reproducibility 6 / 6; switch-back stable. All 13 seed-terrain verifiers re-run: pass. Auto-match change: 1 of 12 (coast 3303 Fez 0.40 → Lisbon 0.46); plain still Manhattan; mountain weak for all 6. Chicago and Amsterdam never win auto-match on the 12 test terrains (best: plain 1101 0.62 and coast 1101 0.31) — the landform set has no flat land with a river or canal belt.
- **Shared terrain (coast 1101):** Manhattan 7.34 km road, 8 blocks, 585 parcels, 529 buildings, mean 57 m, FAR 4.5; Chicago 6.64 km, axis 0° (vs 19.9°), 10 blocks, 536 parcels (6.9 m frontage, 33.5 m deep), 468 buildings, p50 22.8 m / p90 98.8 m / max 163 m, FAR 1.45; Venice 5.21 km, 438 buildings, mean 10.3 m; Amsterdam 5.68 km, 564 parcels (6.3 m frontage), 513 buildings, 2 distinct heights (10.2 / 13.6 m), FAR 0.32; Fez 6.12 km, 589 buildings, 132 courtyards, mean 5.6 m; Lisbon 7.06 km, 37 junctions, 1001 parcels, 866 buildings, mean 11.9 m, FAR 0.49. Bridges on river valleys: Chicago 1–3 (Manhattan 0), Amsterdam 5–9 (Venice 4–5).
- **Similarity to the sibling DNA (median relative difference of 13 metrics):** Chicago 0.07–0.32, Amsterdam 0.01–0.28, Lisbon 0.14–0.28. Low-difference cases (< 0.1), with causes measured: Amsterdam vs Venice on mountain 1101 (0.01) — no water, so canals, quays, and bridges never run; the remaining lane routine produces identical roads (primary 630 m, mountain road 1912 m); only lots and heights differ. Chicago vs Manhattan on mountain 1101 (0.10) and coast 2202 (0.07) — the land mask truncates 103 / 115 (coast 2202) and 115 / 115 (mountain 1101) grid lines, so road length follows the buildable area (coast 2202: 5.44 vs 5.52 km), not the spacing; parcels and heights still differ by 30–75%. No decoration was added to separate them.
- **Screenshots:** ![Six City DNAs on the same terrain, coast 1101](../assets/screenshots/procedural-mini-world/06-1-six-cities-shared-terrain.png) ![Each City DNA on its best-scoring test terrain](../assets/screenshots/procedural-mini-world/06-1-six-cities-suitable-terrain.png) Evidence: `experiments/seed-terrain/evidence/city-dna-comparison.json`, `city-dna-baseline.json`.
- **Problems found during testing (fixed):** verifier read `network.meta` (meta is spread onto the graph) and `parcels.rules.byDNA` (stored as `rules.target`); one 404 from the composed screenshot page's favicon.
- **Open issues:** every new threshold is A and the three cities have no research row or source anchor; Amsterdam's identity rule A1 (ring canals) is absent from the output; Chicago's tower core is a seeded point, not a transit node; Lisbon's lanes are climb-averse least-cost paths, not checked against real contour alignment; canal-facing lots remain rare for both canal DNAs (0–2 per chunk).
- **Review status:** Pending review.
- **Next single task:** Decide whether a terrain-side rule (river through a plain; canal belt) is needed so Chicago and Amsterdam can be auto-selected, or keep them manual-only.

### 06.2 — World Grid and city placement (3 × 3 chunks)

- **Date / Stage / Single question:** 2026-10-18 / T7 preparation / Can nine fixed chunks share one world frame, each running the unchanged single-chunk chain with its own derived terrain seed and a user-chosen City ID, so that editing one slot rebuilds only that slot's invalidated layers, while seams are measured but not hidden?
- **Concepts kept apart:** chunk = fixed 1024 m computation unit at a fixed grid coordinate; cityId = user identity choice per slot (`null` empty / `'auto'` / a `CITY_DNA` key); city influence = future cross-chunk field, not implemented (no expansion, no network blending).
- **Pre-checks:** downstream generators always offset by `fields.grid.originX/Z`; `ChunkView` built its plane at (0, 0) and tunnel cutting combines those surface vertices with world-coordinate portals, so it assumed origin 0. The landform rules sample absolute coordinates (river centred near x = 0, coast potential linear in x / z), so sampling a chunk at x ∈ [512, 1536] would lose its river or coast.
- **Placement decision:** each chunk is generated in the chunk-local frame (origin 0, exactly as the single-chunk page) and placed by translating its grid origin before `deriveFields`, so every downstream layer is in world coordinates. Consequence (accepted, measured): same-seed noise is not continued across chunks. Terrain algorithm untouched.
- **World Grid data structure:** `createWorldConfig` → `{ version, worldSeed, transitionWidth, variation, chunkSize, slots[9] }`; slot = `{ chunkId: 'chunk_<gx>_<gy>', gridX, gridY ∈ {−1, 0, 1}, worldOrigin: { x: gx·1024, z: gy·1024 }, landform, terrainSeed, cityId, cityMode }`; `terrainSeed = 1 + hash('world-grid-terrain', worldSeed, gridX, gridY, landform) mod 9999` (slot order never enters the hash). Runtime `WorldGrid`: per chunk `terrain` layer (key = landform, seed, variation, transition, origin) and `city` layer (key = terrain key + cityId), status, build counters; `dirty()` lists invalidated layers; `build(chunkId)` reruns only those. Saved form = `serialiseWorld` (worldSeed, transition, variation, per slot landform / cityId / terrainSeed); `restoreWorld` re-derives seeds and rejects a saved seed that does not match.
- **Changed files + working-tree state:** new `experiments/world-grid/` (`worldConfig.js`, `WorldGrid.js`, `SeamCheck.js`, `SeamView.js`, `main.js`, `index.html`, `evidence/world-grid.json`), new `scripts/verify-world-grid.mjs`; `experiments/seed-terrain/ChunkView.js` — terrain plane translated to the grid origin when it is non-zero (origin 0 path unchanged). No change to terrain, analysis, matching, network, blocks, parcels, buildings, tunnels (`TunnelPlanner.js`, `TunnelGeometry.js`, `TerrainShell.js`), chunk size, or transition. Single-chunk verifiers re-run after the change: seed-terrain, solid-terrain, tunnels, tunnel-excavation pass. Uncommitted on `experiment/terrain-seam` (HEAD a38c73d; `experiments/seed-terrain/`, `experiments/world-grid/`, `scripts/` untracked).
- **World configuration tested (world seed 6201, variation 0.5, transition 128 m):** row gy = −1: mountain 5704 empty · mountain 2264 auto → Fez · river valley 9187 Fez; gy = 0: plain 5718 Chicago · plain 2085 Manhattan · river valley 2361 auto → Fez; gy = 1: coast 1385 Amsterdam · coast 3051 auto → Lisbon · coast 6678 Lisbon. Tunnel cases: chunk_0_-1 (mountain, origin x 0 / z −1024) set to Chicago in world seeds 6203 (terrain seed 5326) and 6202 (terrain seed 7922); the default world produces no accepted tunnel (one candidate in world seed 6204 is rejected by the 05.1b-2 approach rule at origin 0 as well).
- **Interaction:** oblique view of the whole 3 × 3 world (`?camera=top` for plan, `?focus=x,z,d` close-up); click a chunk (or the Selected chunk list) to select it (yellow outline); City ID list = Empty slot / Auto / every `CITY_DNA` label (from the database, not hard-coded); panel shows chunk id, grid, origin, landform, terrain seed, cityId → resolved DNA, status, layer counts, stage times, and the measured state of each of its edges; Save / Restore city config (localStorage + `__worldGridLab.save / restore`); Seam debug layer (`?seams=1`). Each chunk carries a label `chunkId · landform` / `DNA · seed`.
- **Verification:** `node scripts/verify-world-grid.mjs` — placement (data origin = gridX · 1024, mesh bounds error < 1 mm, overlap 0, covered area = 3072²), seed formula and slot independence (editing chunk_1_1's landform changes only chunk_1_1's seed; a new world seed changes all 9), three slot states and ≥ 4 DNAs, cityId = resolved DNA for manual / = auto top for auto / no city layers for empty, 12 shared edges + 4 interior corners coincide (position error 0, 257 samples in the same increasing order, equal transition widths), one City ID change (chunk_1_0 → Amsterdam) rebuilds only that chunk's city layer with its terrain signatures unchanged and the other 8 summaries identical, GUI / panel label = DNA label, empty → Manhattan reproduces the original signatures, save → edit two slots → restore = saved config and saved signatures, tampered seed rejected, all 9 solids closed, tunnel at a non-zero origin = same chunk at origin 0, reload identical, centre chunk = single-chunk page bit-identical, every placed chunk = its origin-0 generation (heights, counts).
- **Result:** all checks pass, 0 browser errors. Centre chunk signatures (height, water, network, blocks, parcels, buildings) identical to `seed-terrain/?landform=plain&seed=2085&dna=manhattanGrid`; 7 / 7 placed city chunks have identical heights and identical block / parcel / building / port counts to their origin-0 generation. Tunnel at a non-zero origin (6203): 1 tunnel accepted, solid watertight, χ = 0, excavated 15,307 m³ = origin-0 result (relative difference 1e-14). All 9 default chunks closed (χ = 2, no tunnels).
- **Performance (3 runs):** first full world build 18.3–21.8 s data + render for 9 chunks (one at a time, the page stays responsive between chunks); per chunk: terrain 75–120 ms, city 1.1–5.2 s (grid plains slowest: parcels 2.3–2.7 s), render 90–210 ms; empty slot 0.2 s; one City ID change 2.3–3.2 s (one chunk, city layer only); restore of two changed slots 5.5–7.1 s; reload ≈ 18 s; JS heap 338–382 MB. No simplified distant view was needed.
- **Seams (detection only, nothing flattened):** all 12 shared edges have height discontinuities (|Δh| max 5.2 m plain | plain … 296 m mountain | plain; mean 2.3–227 m); one-sided water on 6 / 12 edges (e.g. river valley | coast 257 / 257 samples, coast | coast 146 + 111 shared); edge ports: 7 paired by position on 2 edges (plain | plain Chicago–Manhattan: 6 pairs, all offset 9.5 m, 3 with elevation difference > 2 m, up to 5.1 m), 9 edges flagged (unpaired or elevation mismatch; e.g. plain | mountain 12 unpaired), 2 edges n/a (empty slot), 1 edge without ports; interior corner height spread 25–251 m. Expected: chunks have independent seeds and landforms and no neighbour constraint is applied yet (`applyNeighborConstraints` stays the reserved interface).
- **Screenshots:** ![Whole 3 × 3 world, oblique, world seed 6201](../assets/screenshots/procedural-mini-world/06-2-world-grid-overall.png) ![Selected chunk_1_0 after City ID → Amsterdam, panel state](../assets/screenshots/procedural-mini-world/06-2-world-grid-selected-chunk.png) ![Seam debug at chunk_0_0 | chunk_1_0: red risers = |Δh| > 0.5 m, magenta = one-sided water](../assets/screenshots/procedural-mini-world/06-2-world-grid-seams-debug.png) Evidence: `experiments/world-grid/evidence/world-grid.json`.
- **Problems found during testing (fixed):** canvas rendered at the default 300 × 150 (shared CSS sizes `#terrainCanvas` only) → own canvas rule; plan-view seam capture could not show height steps → `?focus` oblique close-up.
- **Defect found in a frozen system (not fixed, reported):** on mountain terrain seed 7922 with Chicago grid, the 05.1b-2 tunnel geometry accepts tunnel 8 but the cut solid is not closed — 6 non-manifold / 6 inconsistent edges, 8 degenerate and 3 duplicate faces, χ = 6 (expected 0), trench volume NaN. Reproduced identically on the single-chunk page at origin 0 (`seed-terrain/?landform=mountain&seed=7922&dna=chicagoGrid`), so it is a pre-existing 05.1b-2 issue exposed by a new terrain / DNA combination, not a world-placement effect. Tunnel system left unchanged per the 06.2 scope.
- **Open issues:** seams everywhere (expected; blending / neighbour constraints not started); landforms sample a chunk-local frame, so the world is a mosaic, not one continuous terrain; NetworkView's edge-port and node markers are sized for one chunk and clutter the world view; first build 18 s with nine full chunks (sequential, main thread; no worker); the default world produces no tunnel (covered by the 6204 case); outer world edges are not checked; the City ID list shows long DNA labels truncated in the 330 px panel.
- **Review status:** Pending review.
- **Next single task:** Define the neighbour constraint for one shared edge (height + water + port pairing through `applyNeighborConstraints` / port `redirect`) and measure it on the plain | plain edge before any city influence.

### 06.3a — Multi-chunk terrain and water seam (3 × 3 world)

- **Date / Stage / Single question:** 2026-10-19 / T7 / Can adjacent chunks of the 3 × 3 world get one continuous, reproducible terrain surface and consistent water at shared edges — inside the existing transition bands, without hiding seams — and where that is impossible, is the reason measured and reported?
- **Pre-checks / reuse:** `experiments/terrain-seam` + `flavor-clash-prototype/generation/TerrainGenerator.js` blend two continuous height functions across a band (`connectedTransitionHeight`, smoothstep) — the principle is reused (shared target, smoothstep weight inside the band), but chunks here are discrete 257² fields whose neighbour has no data inside the other chunk, so the blend is applied as a per-chunk correction field. Reused unchanged: `edgeWeight` (TerrainFields), `deriveFields`, `analyseTerrain`, the whole city chain, `ChunkView` shell / tunnel rebuild, `boundarySamples`, `NetworkGraph.edgePorts`. 06.2 seams (world seed 6201): 12 / 12 edges with height steps (5.2–296 m), 6 one-sided water edges, interior corner spread 25–251 m.
- **Algorithm (`experiments/world-grid/TerrainHarmonizer.js`):**
  - Raw height fields are never modified; harmonisation produces a separate height and water-level field per chunk (layer `harmony` between `raw` and `terrain`).
  - Per shared edge (A | B, identical 257 samples): joint target T(i) = (hA + hB) / 2, blended at both ends to the corner target of its corner group; slope target S(i) = −(sA + sB) / 2 (raw inward first differences) plus a term that cancels the discrete first difference of the corner ramp.
  - Each side gets D(i)·w(d) + S(i)·b(d) inside its own transition band (w = 1 − smoothstep(0, W, d), the existing edge weight; b(d) = d (1 − d/W)², normalised so the first difference at the edge equals S). Corners use a Coons boolean sum of the four edge terms (value Dc, slopes S1c, S2c, zero twist), so an active edge keeps its exact target inside the corner square. Edge samples are finally set to T(i): both chunks hold the identical Float32 value.
  - Corner groups: chunks meeting at a point are grouped through active edges; each group gets the mean of its members' raw corner heights (an unresolvable neighbour never pulls a joinable edge toward its height).
  - Resolution: a cell is "made steep" if its harmonised slope > 35° (A, ≈ angle of repose) and > raw slope + 2°. Each edge is first tested alone: slope-matched (C¹) join → if made steep, height-only (C⁰) join → if still made steep, unresolved. Then all surviving edges together; a blamed edge drops C¹, then is deactivated; repeated until no made-steep cell remains. An unresolved edge keeps its raw step (no wall is generated, the band is not widened).
  - Water: connected flooding only — from each chunk's raw water cells (sea level or local river surface) through band cells below level + freeboard; sea crosses an edge only where the neighbour's edge sample lies below sea level (+ freeboard) and only into that edge's band; rivers never continue into a neighbour without a channel; band cells lowered below a raw river surface but not connected stay dry (no fake lakes). Outside the bands the water level equals the raw one. Then `deriveFields` recomputes slope, waterMask, buildableMask, boundarySamples; `analyseTerrain` recomputes the analysis.
  - Deterministic and order-independent: canonical chunk order, simultaneous edge exchange rounds; independent of City ID.
- **Changed files + working-tree state:** new `experiments/world-grid/TerrainHarmonizer.js`, `scripts/verify-world-seam.mjs`, `experiments/world-grid/evidence/world-seam.json`; changed `experiments/world-grid/WorldGrid.js` (raw → harmony → terrain → city layers with keys; raw-vs-harmonised difference), `worldConfig.js` (`terrainMode` 'harmonized' | 'raw'), `SeamCheck.js` (slope kink, band slope, water-interface classification), `SeamView.js` (edge status, band limits, water state), `main.js` (Terrain mode + Transition width controls, harmonisation step, tunnel isolation, lab checks), `index.html` (legend), `scripts/verify-world-grid.mjs` (06.2 checks run with `terrain=raw`). No change to `experiments/seed-terrain/` (terrain generator, City DNA, network, parcels, buildings, tunnels), grid positions, or chunk size. Uncommitted on `experiment/terrain-seam` (HEAD a38c73d; `experiments/world-grid/`, `experiments/seed-terrain/`, `scripts/` untracked).
- **Parameters:** world seeds 6201 / 6202 / 6203; transition width 128 m (also 64 and 256 m on 6201); variation 0.5; maxTransitionSlopeDeg 35, createdSlopeMargin 2°, water level tolerance 1 m, freeboard 1 m, 2 sea-exchange rounds.
- **Entry point + method:** `/experiments/world-grid/` (harmonised, default) and `?terrain=raw` (06.2); `?seams=1` debug; GUI Terrain + Transition width. `node scripts/verify-world-seam.mjs` checks every shared edge (positions, Δh, bilinear sampler at off-grid points, rendered vertex normals, slope kink, band slope), corners, made-steep cells, cells changed outside the band, rendered mesh = fields, all 9 solids closed, water interfaces vs the raw world, City ID switch without terrain rebuild, input-order independence (reversed / rotated input), reload identity, transition widths 64 / 256 / 128 with stale-layer check, three world seeds, and the known tunnel failure; `node scripts/verify-world-grid.mjs` re-checks 06.2 in raw mode.
- **Result (6201, W 128):** all checks pass, 0 browser errors. 4 / 12 edges joined (all C¹): plain | plain (raw step 5.2 m), plain | coast ×2 (34.1, 26.0 m), coast | coast (17.5 m) — Δh 0 at all 257 samples (identical Float32 values), bilinear sampler difference 0 at off-grid points, rendered mesh = fields (height and plan error 0). Slope kink across joined edges: median 0.000°, max 8.6° (within ≈ 45 m of the closed corner, where the Coons corner terms cannot meet both slope targets); rendered vertex normals across joined edges: median 0.06–1.0°, max 8.9°. No cell made steeper than 35° by the join (band max 34.3°, raw relief included). 8 / 12 edges unresolved, each already when tested alone: 4 mountain edges (raw steps 164–296 m; the join would create 73–74° slopes), river valley | mountain (25.3 m, 37.5° in 7 cells), plain | river valley (53.9 m, 44° in 29 cells), river valley | coast (100.9 m, 51.3°), coast | coast (47.1 m, 40.6° in 39 cells) — they keep their raw step and are drawn red. Corners: 1 / 4 closed (x −512 / z 512, spread 25.3 → 0 m); the 3 others stay open (spread 248, 211, 74.5 m; 3–4 corner groups). Changed cells: 23.4% of each joined chunk, only inside the band (0 outside); max height change 17.7 m, mean 1.6–2.5 m. All 9 solids closed (χ 2, volume error < 1e-6).
- **Water (6201):** raw one-sided edges 6 → 4. Resolved (2): plain | coast chunk_-1_0 | chunk_-1_1 (60 one-sided samples) and plain | coast chunk_0_0 | chunk_0_1 (9) — the joined edge lies above sea level, the shore moved inside the coast band (wet cells 20 850 → 19 585 and 11 040 → 10 660), both sides now dry at the edge. Retained (4), all on unresolved terrain edges, with the water bodies named: river 31 m | mountain without water (8), river 29 m | plain without water (9), sea 0 m | river valley with river level 29–31 m (257 — incompatible levels: the river would have to drop ≈ 30 m), sea 0 m | sea 0 m on coast | coast (169; levels compatible, terrain step 47 m blocks the join; 146 one-sided in the raw world, 23 more after the neighbouring joins changed chunk_0_1's corner band). No river channel was generated across an edge. Other seeds also show river 29 m | river 31 m (6203, level step) and river 31 m | sea 0 m (6202).
- **Widths and seeds:** 6201: W 64 → 5 / 12 joined (river valley | mountain joins C⁰; band slope 36.6°), W 128 → 4 / 12, W 256 → 5 / 12 (coast | coast joins C⁰, coast | coast 17.5 m drops to C⁰; band slope 44.5°); water discontinuous 4 / 4 / 3. Wider is not always better: a wider band also spreads the slope-matching term over more existing relief. Seeds at W 128 (raw → harmonised): 6201 joined 4 (4 C¹), water edges 6 → 4; 6202 joined 6 (4 C¹, 2 C⁰), water 3 → 2; 6203 joined 4 (3 C¹, 1 C⁰), water 6 → 3. Max seam step on joined edges 0 m in every run; max seam step overall unchanged (296 / 315 / 293 m, all on unresolved mountain edges). Edges joined C⁰ keep a slope kink (6202 max 41.8°, 6203 24.3°); interior corners closed 1 / 4 in every seed.
- **Architecture checks:** City ID change (chunk_0_1 → Amsterdam): harmonisation not re-run, 0 raw rebuilds, 1 chunk city layer only, all terrain signatures unchanged. Reversed and rotated input → identical output checksums. Reload → identical signatures and edge report. Transition-width change rebuilds terrain and every city layer (no stale roads / parcels / buildings); raw layers are reused. Raw fields unchanged (raw checksums identical to the raw world). Downstream effect: chunk_0_1 (cityId 'auto') changes its auto-matched DNA from Lisbon to Manhattan because the harmonised terrain changes its terrainAnalysis; manual City IDs are unaffected.
- **Tunnels:** the existing 05.1b-2 flow re-cuts tunnels from the current network on the harmonised fields. Known failure (world seed 6202, chunk_0_-1, Chicago, tunnel 8: 6 non-manifold / 6 inconsistent edges, χ 6) is detected after the cut and isolated — cut removed, tunnel edge kept in the network data, solid closed (χ 2), reported in the panel and `tunnelIsolation()`; the valid case (6203) keeps its tunnel (χ 0). Tunnel algorithm not changed.
- **Performance:** harmonisation of the whole world 0.54–0.64 s (one pass + edge screening, main thread); full world build raw 22.3–24.1 s vs harmonised 21.6–24.5 s (difference within run-to-run noise, < 1 s); transition-width change rebuilds the whole world in 21–24 s (all terrain + city layers, raw layers cached); City ID change 4.0 s (one chunk, no harmonisation).
- **Screenshots:** ![3 × 3 world, harmonised, world seed 6201, W 128](../assets/screenshots/procedural-mini-world/06-3a-world-harmonized-overall.png) ![Closed corner x −512 / z 512 (Chicago plain · Manhattan plain · coast · coast): raw vs harmonised](../assets/screenshots/procedural-mini-world/06-3a-seam-closeup-compare.png) ![Seam debug: edge status, band limits, water state, unresolved steps](../assets/screenshots/procedural-mini-world/06-3a-seam-debug.png) Evidence: `experiments/world-grid/evidence/world-seam.json`.
- **Problems found during testing (fixed):** the 4-chunk corner target averaged mountain heights into a 5 m plain | plain edge, which then failed the slope rule → corner groups through active edges + each edge screened alone first; slope matching transplanted steep raw banks across the edge and blocked otherwise joinable edges → C¹ first, C⁰ fallback per edge; first-difference kink from the corner ramp → compensated in S.
- **Unresolved seam issues:** (1) 8 / 12 edges in world 6201 cannot be joined within 32–256 m without slopes > 35°: every mountain edge (raw steps 116–315 m across seeds) and the river-valley edges with steep banks; (2) only 1 of 4 interior corners closes per seed; open corners keep 74–255 m spreads; (3) slope continuity is not achieved on C⁰ edges (kink up to 41.8°) or within ≈ 45 m of closed corners (up to 8.6°); rendered normals differ by up to 8.9° at joined edges because each chunk computes its own vertex normals; (4) water stays discontinuous on unresolved edges and where levels are incompatible (river ≈ 30 m vs sea 0 m; river 29 vs 31 m); rivers end at chunk edges where the neighbour has no channel; (5) edge ports are not paired or redirected (out of scope); (6) the outer world edge is not harmonised; (7) the known tunnel failure (6202 / chunk_0_-1 / Chicago) is isolated, not fixed.
- **Review status:** Pending review.
- **Next single task:** Decide how unresolvable edges are handled (wider band by explicit user choice, a landform-compatibility rule at slot assignment, or a dedicated escarpment / shore rule) before any city-network join across edges.

### M01 — Procedural Mini World midterm release (Firebase Hosting)

- **Date / Stage / Single question:** 2026-10-19 / release (no stage change) / Can the locally verified Procedural Mini World be published to the existing Firebase Hosting site and be confirmed working at the public URL?
- **Target (confirmed, nothing created):** Firebase project `gameeeee-zc626` (`.firebaserc` default); the only Hosting site `gameeeee-zc626`; public dir `dist` (`firebase.json`); build `npm run build` (Vite). CI deploys `live` on push to `main` (`.github/workflows/firebase-hosting-merge.yml`); this release was deployed locally with `firebase deploy --only hosting` (firebase-tools 15.31.0), so `main` was not pushed and Firestore rules / Authentication / Storage were not touched.
- **Pre-release finding:** the live site (released 2026-09-28 23:14:19, entry `/assets/main-D55VH64K.js`) did not contain Procedural Mini World — `seed-terrain` and `world-grid` were not Vite inputs, and `/experiments/world-grid/` fell through the SPA rewrite to the hub page.
- **Changed files (release only, no generator change):** `vite.config.js` (+ `seedTerrain`, `worldGrid` inputs); `site.js` (+ `miniWorld` → `experiments/world-grid/`, `seedTerrain` → `experiments/seed-terrain/` sections); `index.html` (+ "Mini World" nav link). During the task an external process replaced the working-tree `index.html` with the old R3F scene from commit 221f957; with the user's approval it was rebuilt from the hub version read earlier in the session plus the nav link.
- **Release snapshot:** tag `release/m01-2026-10-19` → commit `7b21c3e` (parent HEAD `a38c73d`), built from a temporary index: the full working tree of `experiment/terrain-seam` at deploy time except `*.glb`, `*.fbx` (≈ 390 MB of untracked terrain-seam models, not in the build) and `.firebase/`. Not on any branch, not pushed; working tree, index, and branch unchanged.
- **Build / tests:** `npm run build` ok (6.8 s, 255 files, 5.8 MB; chunk-size warnings only: three.module 705 kB, firebase 533 kB). `verify-world-grid` pass (147 s), `verify-world-seam` pass (321 s), `verify-city-dna` pass (218 s), `verify-seed-terrain` pass (143 s), `verify-flavor-clash` pass. `verify-markdown-links` fails on 20 pre-existing targets, all in `docs/projects/flavor-clash/terrain-seam-building-scatter.md` (missing `flavor-clash/terrain-seam-buildings/2026-10-13-*` screenshot folders) — unrelated to this release, not changed.
- **Deploy:** 2026-10-19 21:42:54–21:43:22 −0400, message "M01 Procedural Mini World midterm (tag release/m01-2026-10-19, 7b21c3e)"; `live` release time 2026-10-19 21:43:20. Public URL: <https://gameeeee-zc626.web.app/#miniWorld> (direct pages `/experiments/world-grid/`, `/experiments/seed-terrain/`).
- **Online verification (Playwright + system Chrome against the public URL, same script run first on `vite preview` of `dist`; 11 / 11 checks pass in both):** `/`, `/experiments/world-grid/`, `/experiments/seed-terrain/` return 200 with their own entry scripts (live hub entry now `/assets/main-CIzbo2qH.js`), JS assets served as JavaScript; 22 / 22 browser requests 200, 0 console / page errors; hub `#miniWorld` opens the world-grid iframe; 3 × 3 World Grid (world seed 6201, W 128 m, harmonised) reaches READY in 17.2 s — 9 / 9 chunks ready, 4 / 12 edges joined, 1 / 4 corners closed, 6 resolved DNAs incl. Chicago, Manhattan, Fez, Lisbon, Amsterdam; City ID switch chunk_1_0 Fez → Amsterdam rebuilds one chunk in 2.3 s with height signature unchanged (725 buildings); `?worldSeed=6202` yields different terrain seeds; single chunk `?landform=plain&seed=2085&dna=manhattanGrid` generates (1619 buildings).
- **Screenshots:** ![Live site, Mini World tab: 3 × 3 world, chunk_1_0 switched to Amsterdam](../assets/screenshots/procedural-mini-world/m01-live-world-grid-after.png) world seed 6201, transition 128 m, harmonised terrain, chunk_1_0 City ID amsterdamCanalRing, 1600 × 1000.
- **Rollback:** previous live version cloned to preview channel `m01-rollback` (<https://gameeeee-zc626--m01-rollback-tyjrl79u.web.app>, expires 2026-10-26 21:32:32); it also stays in Firebase Console → Hosting → Release history (roll back from there, or redeploy the 2026-09-28 tree).
- **Known limitations:** first world build ≈ 17 s on the main thread (no worker); open seams and corners as recorded in 06.3a; known 05.1b-2 tunnel defect (world seed 6202 / chunk_0_-1 / Chicago) isolated, not fixed; Amsterdam on chunk_-1_1 (coast 1385) produces 0 buildings in the default world; Google sign-in on the hub not re-tested in this task; the deployed source is not on `main`, so the next push to `main` will redeploy whatever `main` contains (currently the older hub without Mini World).
- **Review status:** Pending review.
- **Next single task:** Decide whether the release source goes to `main` (so CI deployments keep Procedural Mini World) — requires an explicit commit / merge instruction.

### M02 — GitHub midterm knowledge base

- **Date / Stage / Single question:** 2026-10-19 / documentation (no stage change) / Can a first-time reader of the GitHub repository understand the project, how to run it, its past experiments, and its current results within about three minutes, without duplicating long documents?
- **Changed files:** `README.md` (rewritten for Procedural Mini World: concept, research question, status, live link, run steps, knowledge-base entry, screenshot, limitations; earlier Game Lab work condensed to links); new [EXPERIMENT-INDEX.md](./EXPERIMENT-INDEX.md) (8 categories + archived experiments; per task: purpose, files, logged result, screenshot, test status, lifecycle, next step — all taken from this log, nothing new claimed); `docs/README.md` and `docs/_meta/project-map.md` (point to the index); `docs/projects/flavor-clash/terrain-seam-building-scatter.md` (20 image embeds for four capture runs whose folders no longer exist turned into "Image not preserved" notes; text kept); `.gitignore` (secrets / `.env*`, Firebase deploy cache, Obsidian per-device state, logs, `*.glb` / `*.fbx`, OS files); `.firebase/hosting.ZGlzdA.cache` and `.obsidian/workspace.json` untracked (local files kept). No generator, page, or site code changed.
- **Counts:** 24 logged tasks indexed (20 active, 4 superseded: 02.1, 02.2, 02.2b, 02.3); 2 research files without a log entry (00.3, 01.1) marked Pending verification; 11 earlier experiments marked archived, 4 of them still imported by active code (dependency).
- **Commits:** before M02, all Procedural Mini World work was uncommitted. The branch `experiment/terrain-seam` was fast-forwarded to the M01 release snapshot `7b21c3e` (`git reset --soft`, working tree untouched; it holds the pre-M02 working tree, including the previous README), and M02 is committed on top.
- **Verification:** all 22 `scripts/verify-*.mjs` browser verifiers pass on 2026-10-19 (5 during M01, 17 during M02). These runs rewrite evidence JSON and screenshots, so the 35 files they changed during M02 were restored to the committed versions to keep the evidence consistent with the logged numbers. The M01 runs had already rewritten the evidence of world-grid, world-seam, city-dna, and seed-terrain before the snapshot, so those files hold the 2026-10-19 re-run output. `node scripts/verify-markdown-links.mjs`: no broken local link or image targets (was 20 broken before M02). `npm run build` ok.
- **Screenshots:** none (text-only).
- **Open issues:** compass §5 still lists T2–T6 as "Not started" while §1 records them as implemented — needs a human decision (not changed here). The large Terrain Seam models are not in Git, so that archived page runs without models after a fresh clone. The release smoke test (M01) is not in `scripts/`. `main` does not contain this work yet; merging triggers a Firebase deploy.
- **Review status:** Pending review.
- **Next single task:** Human review of the README and index; then decide whether `experiment/terrain-seam` is merged into `main`.

### M02b — Follow-up: main branch, compass §5, Terrain Seam models, live verifier

- **Date / Stage / Single question:** 2026-10-19 / documentation + release (no stage change) / Can the four M02 open issues the user decided on be closed without changing generators or site features?
- **Decisions (user, 2026-10-19):** fast-forward `main`; align §5 with §1; document the Terrain Seam models only; add the M01 smoke test to `scripts/`.
- **Changed files:** this log §5 (Status column of T2–T7 only: "Implemented, pending review" + task IDs; T7 "Partial, pending review"; §1 unchanged); `docs/projects/flavor-clash/terrain-seam-building-scatter.md` (new "Local Model Files" section); new `scripts/verify-live-release.mjs` + `package.json` script `verify:live`; `README.md` (source branch, run step, limitations); `EXPERIMENT-INDEX.md` (M01, M02b, Terrain Seam rows).
- **Pre-checks for `main`:** `npm ci --dry-run` accepts the lockfile; a build from a clean `git archive` of the commit gives the same 256 output files as the local build, with byte-identical world-grid, seed-terrain, and three.js chunks (other chunks differ only by CRLF inside preserved comments and bundled Markdown).
- **Terrain Seam finding:** checked with Playwright. With the local models, the page loads 11 model requests and exposes `__terrainSeamLab`. With the models blocked (fresh clone), `tiny_tokyo.glb` returns 404 and the uncaught top-level `await` stops `main.js`. On the public site since M01 the same URL falls through the SPA rewrite to `index.html` ("Unexpected token '<'"), so the deployed Terrain Seam page does not initialise. The previous release (2026-09-28) had no Terrain Seam page. Not fixed (document-only decision); the M01 smoke test did not cover this page.
- **Verification:** `node scripts/verify-live-release.mjs` against the public site: 10/10 checks, 51 / 51 requests 200, 0 browser errors (before the `main` push). `verify-markdown-links`: clean.
- **`main` push and CI deploy:** `main` fast-forwarded `a38c73d..b59b26c` (no force); the merge workflow published a new `live` release at 2026-10-19 22:51:43 −0400 (hub entry `/assets/main-CF2seIHF.js`). `verify-live-release.mjs` after the CI deploy: 10/10, 51 / 51 requests 200, 0 browser errors. (Recorded after the push, so this line is not in `b59b26c`.)
- **Screenshots:** none (text-only).
- **Open issues:** the live Terrain Seam page (see above); §1 "Current stage: T1" / "Current single task" / "Forbidden now" still describe T1 and were not changed.
- **Review status:** Pending review.
- **Next single task:** Decide how the Terrain Seam page should behave without its models (catch the reference-model load, drop it from the build, or ship the models).

### M03 — Obsidian Midterm Review entry

- **Date / Stage / Single question:** 2026-10-19 / midterm review (documentation only) / Can an architecture-design teacher read the research statement, generation logic, actual results, and limitations in a fixed order inside the existing vault, without a copy of this log?
- **Changed files:** new folder `docs/procedural-mini-world/midterm-review/` with [00-midterm-review.md](./midterm-review/00-midterm-review.md) (home, reading order, status words, missing-evidence list) and chapters 01 Project Statement, 02 System Workflow, 03 Key Parameters, 04 Experiments, 05 Midterm Results, 06 Limitations, 07 Next Steps (each with previous / home / next links); this log §1 (current stage, state, single task, forbidden scope; old values kept as "superseded 2026-10-19"); `README.md` and `EXPERIMENT-INDEX.md` (link to the review). No generator, page, or deployment change.
- **Sources reused:** this log (§1–§7), `research/` (prototype selection, Manhattan study, 60-city longlist), `experiments/seed-terrain/config.js` and `experiments/world-grid/worldConfig.js` for parameter ranges, `experiments/seed-terrain/evidence/city-dna-comparison.json` (best-fit terrain per DNA), existing screenshots. Every number in the review is taken from a logged verifier run or the M01 / M02b live check.
- **Screenshots:** none new. The review embeds 19 existing captures (18 from task verifiers, 1 from the live check), each captioned with seed / world seed, landform, City DNA, and transition width as recorded in its task entry.
- **Checks:** `verify-markdown-links` (all relative links and image paths); Obsidian wikilinks: none used in the vault; duplicate files: `docs/assets/screenshots/firebase-hosting-home.png` and `game-lab-home.png` are byte-identical (the Assignment 1 checklist presents them as separate local and hosted captures; not changed), `.obsidian/app.json` = `appearance.json` (both `{}`); many folders contain `README.md` (unambiguous with relative links).
- **Missing evidence (TBD), listed in the review home:** T7 video; Manhattan DEM / street-centreline / PLUTO measurements; log entries for 00.3 and 01.1; research rows for Chicago, Amsterdam, Lisbon; screenshot of the failing tunnel case (mountain 7922, Chicago); cross-tile streets, city influence, and DNA mixing (not implemented); human review of every task; original 02.2 capture (overwritten by 02.2b).
- **Review status:** Pending review.
- **Next single task:** Instructor / author review of T1–T7 using the Midterm Review; record accept or reject per task in this log.

### DOC-01 — Obsidian knowledge base reorganisation

- **Date / Stage / Single question:** 2026-10-19 / 20 / documentation only (no stage change) / Can the existing vault present research logic, implementation, results, and next stage in six categories, without moving files, duplicating records, or claiming unverified results?
- **Inventory:** active vault = repository root; the other registered vault (`URBAN DATA`) holds one empty note; the Venice worktree's untracked experiments are a file-identical subset of the main tree. Before the change: 54 notes + 65 asset files (manifest kept in session scratch); `HEAD` `b59b26c`.
- **Changes:** no file moved, renamed, or deleted. 21 new notes: [HOME](./HOME.md) (six categories + attachments, by index); `01-foundation/project-foundation.md` (original proposal kept verbatim, design evolution early → current → future, three independent concepts, roadmap mirroring §5); `research/city-dna-library.md` (values read from the config modules, all tagged A); `03-generative-system/` (architecture + 7 subsystem notes + City Influence marked planned); `04-experiments/` (Terrain, Network, Urban Form, World, Archived: one card per task with date, question, method, reuse, seed / parameters, test numbers, screenshots, conclusion, open issues, commit); `06-release/` (release and resources, deployment history); `99-attachments/screenshot-index.md`; `docs/_meta/doc-01-migration-report.md`. `midterm-review/00-midterm-review.md` rewritten in place as the Midterm Overview (8 sections); chapter 5 targets aligned with §3; superseded banner on `docs/_meta/current-project-state.md`; one HOME link each in `README.md`, `docs/README.md`, `docs/_meta/project-map.md`, `EXPERIMENT-INDEX.md`.
- **Checks:** links and images resolve (`verify-markdown-links`); 0 wikilinks; 0 orphan notes; 34 / 34 PMW screenshots indexed and referenced; 119 / 119 pre-change files present; external project URLs 200 (GitHub 404 anonymously: private); research-source URLs on four sites 403 to automated requests (Unverified).
- **Not changed:** Three.js code, generators, Git branches, Firebase deployment. Nothing committed.
- **Open items:** see the [migration report](../_meta/doc-01-migration-report.md) §6 (duplicate Assignment 1 screenshot, orphan note naming, 3D model licences TBD, 00.3 / 01.1 log entries, Terrain Seam page, 403 sources).
- **Review status:** Pending review.
- **Next single task:** Human review of the knowledge base (HOME and Midterm Overview); then decide the open items.

### DOC-02 — Standalone experiment archive (one page)

- **Date / Stage / Single question:** 2026-10-20 / documentation only / Can the later phase (02.1 → 06.3a + release) be read top to bottom in one note, with every stage's real screenshots in place?
- **Changes:** new folder `docs/procedural-mini-world/04-experiments/EXP-Procedural-Mini-World/` with one note, [Procedural-Mini-World.md](./04-experiments/EXP-Procedural-Mini-World/Procedural-Mini-World.md) (13 sections in build order, incl. superseded algorithms and fixed failures), and `Screenshots/` holding 35 images. Of these, 34 are byte-identical copies of the committed captures under stage names (`NN-stage-x-subject-kind.png`) and 1 is the 2026-10-19 22:52 live-site capture from `verify-live-release.mjs`, previously only in `%TEMP%`. Originals not modified. One entry link each in the Midterm Overview and HOME; the storage notes in HOME and the screenshot index updated to mention the copies.
- **Checks:** 35 / 35 `![[…]]` embeds resolve to exactly one vault file; each image embedded once, in its stage; 1 H1, 13 H2 in order, no level skip; 14 / 14 heading links resolve; `verify-markdown-links` clean.
- **Coverage:** stages 02–09, 11–13 have screenshots; 01 is text only; **10 Tunnel-Building Constraints has no capture** (Partial; rules exist in 04.1 / 05.1b-2, no dedicated test).
- **Missing screenshots:** 02.2 original; 03.2 defects (before images); tunnel near buildings; failing tunnel 7922 + Chicago; cross-tile streets (not implemented); T7 video.
- **Not changed:** code, models, branches, deployment. Nothing committed.
- **Review status:** Pending review.
- **Next single task:** Human review of the archive page.

### M04 — Public midterm experiment archive + complete Flavor Clash assets

- **Date / Stage / Single question:** 2026-10-20 / midterm review release (no stage change) / Can every prior experiment be reached from the public site, with all five Flavor Clash labs actually runnable online?
- **Reused files or functions:** existing Firebase project `gameeeee-zc626`, Vite multi-page inputs, M01 `verify-live-release.mjs`, Flavor Clash runtime-ready hooks, and the local active Terrain Seam model set.
- **Changed files + working-tree state:** `site.js` and `site.css` add grouped experiment switchers; new `scripts/verify-hosted-experiments.mjs`; this entry; screenshot below. Existing dirty and untracked documentation work was preserved. No generator, City DNA, asset transform, branch, commit, push, Firestore, Authentication, or Storage change.
- **Seed / City DNA / key parameters:** no generator parameter change. Flavor Clash screenshot uses its default `FLAVOR-CLASH-01` world seed. Terrain Seam ships only the 11 model files referenced by the current page (`tiny_tokyo`, Japan `04`–`11`, Venice `v_01`–`v_02`), 129,376,672 bytes in the release; inactive local models remain excluded.
- **Entry point + verification method:** <https://gameeeee-zc626.web.app/#flavor>; `node scripts/verify-hosted-experiments.mjs https://gameeeee-zc626.web.app`; `node scripts/verify-live-release.mjs https://gameeeee-zc626.web.app`.
- **Result + checked data:** Vite production build passed (297 published files after active models were added to `dist`; size warnings only). The fully verified release was Hosting version `5b309451df21cb8d`, release `1792472195310000`, at 2026-10-20 00:56:35 −0400; a final log-sync release published the same experiment payload plus this M04 entry as version `ff8f42787443ff0f`, release `1792472347592000`, at 00:59:07 −0400. All 12 experiment routes returned their own HTML entry and JavaScript asset with HTTP 200. The five Flavor Clash pages (map prototype, Iceland, road projection, road mesh, Terrain Seam) and Manhattan greybox reached their runtime-ready hooks with 0 console, page, or HTTP errors. The hub exposes five Flavor Clash tabs and three Mini World tabs. The existing Mini World live verifier passed 10 / 10 checks and 51 / 51 browser requests (3 × 3 world ready, City ID switch, alternate world seed, single chunk), with 0 errors.
- **Screenshots:** ![Public Flavor Clash archive with all five experiment tabs](../assets/screenshots/procedural-mini-world/m04-all-experiments-live-after.png) — public Firebase site, `FLAVOR-CLASH-01`, 1440 × 900.
- **Confirmed:** the previous live Terrain Seam failure was missing deployment assets, not a generator defect; shipping the active GLBs makes the public page initialise normally. All public experiment entries remain available; the switcher changes only discovery/navigation.
- **Open issues:** active GLBs remain ignored local files, so a future clean-clone or GitHub Actions deployment will omit them and can break Terrain Seam again unless an explicit durable asset-hosting decision is made. The current live release is verified, but this release state is not committed or pushed.
- **Review status:** Pending review.
- **Next single task:** Instructor review of the public experiment archive; separately decide durable versioned hosting for the 11 active Terrain Seam models before the next CI deployment.

### DOC-03 — English-only Markdown

- **Date / Stage / Single question:** 2026-10-20 / documentation only / Can every Markdown file in the vault be fully English, with no Chinese characters, without changing any recorded fact?
- **Rule (user, 2026-10-20):** all Markdown files are written in English only; no Chinese may appear in any note.
- **Changes:** full faithful translations of the four research notes (`city-research-template.md`, `city-longlist-60.md`, `prototype-city-selection.md`, `manhattan-spatial-study.md`), each with a translation note pointing to the original wording in Git (`7b21c3e`); this log's compass §1–§6 and entries EXP-00 / EXP-00.2 translated line by line (96 lines, structure unchanged); Chinese fragments replaced in `docs/logs/2026-10-18.md`, `2026-10-19.md`, `project-foundation.md` (proposal quote now in English), `EXPERIMENT-INDEX.md`, `city-dna-library.md`, `archived-experiments.md`, `doc-01-migration-report.md`. The repository folder name, which ends in a full-width exclamation mark, is written with an ASCII "!" and the difference stated in words.
- **Not changed:** `research/city-research-template.csv` (not Markdown); its header row keeps the original field names, mapped one-to-one by position to the English field list.
- **Checks:** CJK / full-width scan over all 76 Markdown files: 0 lines; `verify-markdown-links`: clean.
- **Review status:** Pending review.

### DOC-04 — Visual knowledge-base entry for the midterm review

- **Date / Stage / Single question:** 2026-10-20 / documentation only / Can a first-time reader see the question, the pipeline, the T1–T7 status, the evidence, and the decisions the next step waits for, on one page?
- **Audit findings:** no `docs/procedural-mini-world/README.md`; `HOME.md` was a file map without diagrams; 0 Mermaid diagrams in the PMW notes; no `.canvas` files; status words Completed / Partial / Planned did not separate Verified from Accepted. The site's Files & Notes page lists no `docs/procedural-mini-world/` notes (no matching category in `site.js`, no fallback group), and its image lookup only covers the top level of `docs/assets/screenshots/`. Both need a `site.js` change and were **not changed** (out of scope).
- **Changes:** new [README.md](./README.md) with the 10 requested sections; 3 Mermaid diagrams (Terrain-first pipeline, stage dashboard with status classes, study loop); review-status table; 7-step reading route; stage dashboard with code / screenshot / data / verifier per stage; 8-image evidence gallery with standard Markdown embeds; decisions table. `HOME.md` kept as a one-line pointer; 12 entry links repointed to README. Status vocabulary in 17 existing notes changed to Implemented / Verified / Pending review / Implemented (partial) / Proposed / Historical, with status words only, no content change. No task is recorded as Accepted or Rejected.
- **Checks:** all 5 Mermaid diagrams in the PMW notes and dated logs parse and render with Mermaid 11 in headless Chrome; `verify-markdown-links` clean; English-only scan clean.
- **Not changed:** code, page features, Firebase, generated results, `.obsidian/`, screenshots, the in-progress changes of other work in the tree (`site.js`, `site.css`, `experiments/terrain-seam/main.js`, `.gitignore`, new `.glb` files and `m04-…` screenshot). Nothing committed.
- **Review status:** Pending review.
- **Next single task:** Human review of the README and of the decisions table (accept / reject per task).

### DOC-05 — Knowledge base on the website's Files & Notes page

- **Date / Stage / Single question:** 2026-10-20 / documentation delivery (no stage change) / Can the website's Files & Notes page list the Procedural Mini World notes and show their nested screenshots and Mermaid diagrams, without disturbing other work in `site.js`?
- **Pre-check:** `site.js` already held another task's uncommitted change (sections / experiment switcher / `navigate()`, 38 added lines). No other agent session was running; my edits touch different regions. The file was backed up first, and afterwards all 38 lines of the other change were confirmed present.
- **Changes (`site.js` only, 3 hunks):**
  - (1) document-image lookup widened from `./docs/assets/screenshots/*` to `./docs/**/*.{png,jpg,jpeg,webp,gif,svg}`, excluding the Experiment Archive's `Screenshots/` copies (byte-identical, Obsidian-only `![[…]]` references, 11.8 MB);
  - (2) new category "PROCEDURAL MINI WORLD / MIDTERM KNOWLEDGE BASE" for `docs/procedural-mini-world/`, with its README pinned first;
  - (3) fallback group "OTHER NOTES" for any note no rule matches.
  - The Markdown renderer (`markdown-viewer.js`, which already normalises relative image paths and loads Mermaid 11 once from the CDN) is unchanged; no library added.
- **Build:** `npm run build` ok; the README and every knowledge-base note are bundled; all 8 README gallery images are emitted; 0 archive copies emitted. Images in `dist`: 16.9 MB (previously 1.8 MB). `dist` is 145 MB in total, of which ≈ 124 MB are 11 Terrain Seam `.glb` models added by the other task's uncommitted `experiments/terrain-seam/main.js` change, not by DOC-05.
- **Verification (headless Chrome on `vite preview` of `dist`):**
  - Files & Notes lists 77 / 77 notes (previously 40; 36 PMW notes and `AGENTS.md` were not listed). The new group has 36 notes with the README first; "OTHER NOTES" holds `AGENTS.md`.
  - README: 8 / 8 images decoded, 3 / 3 Mermaid diagrams rendered as SVG. A note link from the README opens the Midterm Overview (2 / 2 images). `02-system-workflow.md` 8 / 8 images; `world-grid-and-seam.md` 1 / 1.
  - Regression: the 10 old categories have identical counts under the old and new rules. Images load in `docs/README.md` (1 / 1, top level), `terrain-seam-building-scatter.md` (12 / 12, nested folder, previously not resolvable), `first-shader-experiments.md` (16 / 16), and `experiments/voxel-terrain/README.md` (5 / 5). Home shows 10 cards; World Grid reaches READY. 0 page errors, 0 HTTP errors.
- **Screenshots:** ![Files & Notes list with the Procedural Mini World group](../assets/screenshots/procedural-mini-world/doc05-files-notes-list-after.png) ![README rendered on the site with Mermaid diagrams](../assets/screenshots/procedural-mini-world/doc05-files-notes-readme-after.png) Local preview of `dist` (not the public site), 1600 × 1000.
- **Open issues:** the Experiment Archive note shows its 35 `![[…]]` embeds as plain text on the site (Obsidian-only syntax; the renderer was not extended). In the README stage table the narrow first and last columns wrap. Not deployed and not pushed: the public site still runs the M02b build.
- **Review status:** Pending review.

### M05 — Durable Terrain Seam model bundling

- **Date / Stage / Single question:** 2026-10-20 / release repair (no stage change) / Can a clean GitHub Actions build include every active Terrain Seam model and initialise the production page without changing terrain or scene geometry?
- **Changed files:** `.gitignore` explicitly unignores the 11 active runtime GLBs; `experiments/terrain-seam/main.js` imports those files with Vite `?url` handling and passes the emitted URLs to the existing loaders. No terrain algorithm, geometry, City DNA, placement transform, or Venice / Tokyo scene logic changed.
- **Active assets:** `tiny_tokyo.glb`, Japan `04.glb`–`11.glb`, Venice `v_01.glb`–`v_02.glb`; 11 files, 129,376,672 bytes total. All exist and are no longer ignored, but remain untracked until explicitly staged and committed.
- **Clean-build verification:** bundled Node `npm ci` passed, followed by `npm run build` (Vite 7.3.6). The working-tree build transformed 1056 modules; an isolated `git archive` of `HEAD` overlaid with only this runtime fix and the 11 models transformed 956 modules and also passed. `dist/assets/` contains exactly 11 hashed GLBs whose combined byte count matches the sources. Production preview served every model with HTTP 200 and `model/gltf-binary`; 0 console or page errors.
- **Runtime verification:** `window.__terrainSeamLab.ready = true`; Seam Check max and mean height error = 0, compared vertices = 121, left / right spacing = 0.45 / 0.45, shared boundary x = 0; Venice / Japan buildings = 1021 / 51; Japan GLB meshes = 151. Canvas rendered at 1008 × 650 in the headless production-preview check.
- **Screenshots:** none; request/response and runtime metrics provide the verification evidence.
- **Deployment status:** locally verified only. Nothing committed, pushed, or deployed. The currently working public Firebase release is the earlier manual M04 release; the durable CI fix remains Pending deployment.
- **Review status:** Pending review.
- **Next single task:** After approval, stage only the two source-control changes, these 11 GLBs, and this log hunk; commit on the experiment branch, integrate into `main`, and let the existing Firebase Hosting merge workflow build and publish it.

### 06.3b — Road network seam across chunks (3 × 3 world)

- **Date / Stage / Single question:** 2026-10-20 / T7 / On the shared edges that 06.3a joined, can road EdgePorts of neighbouring chunks become one connected network topology (one joint node, routable across chunks), changing roads only inside both transition bands, with every port that is not joined carrying a measured reason?
- **Step 1 — 06.3a re-check (gate):** `node scripts/verify-world-seam.mjs` re-run before any change: passes, numbers identical to the 06.3a entry (6201 W 128: 4 / 12 edges joined C¹, Δh 0 on joined edges, 8 / 12 unresolved with reasons, corners 1 / 4 closed, one-sided water edges 6 → 4; seeds 6202 / 6203: 6 / 4 joined; W 64 / 256: 5 / 5). Committed evidence restored after the run. Judgement: 06.3a passes its own definition (join where possible, report where not). Unresolved edges are an upstream limit, handled in 06.3b as "no road join, reason = terrain edge unresolved" — not repaired, not bypassed.
- **Changed files:** new `experiments/world-grid/RoadSeam.js` (stitching, world graph, Dijkstra), `scripts/verify-road-seam.mjs`, `experiments/world-grid/evidence/world-road-seam.json`; changed `WorldGrid.js` (city layer split: network → world road seam → blocks / parcels / buildings on the stitched network), `worldConfig.js` (`roadMode` 'joined' | 'independent'), `main.js` (two-pass rebuild, Roads control, panel, lab `roadSeam / roadAudit / reach / roadOrderTest`), `SeamView.js` (port join status, joints, connectors), `index.html` (legend); `scripts/verify-world-seam.mjs` runs with `roads=independent`; `scripts/verify-world-grid.mjs` compares signatures without the new `rawNetwork` field and asserts it equals `network` in raw mode. Unchanged: everything in `experiments/seed-terrain/` (single-chunk entry, terrain, City DNA, network generator, tunnels 05.1b-2), chunk size, City IDs, TerrainHarmonizer. Nothing committed.
- **Algorithm (`RoadSeam.js`):** input = each chunk's unchanged NetworkGraph + harmonised fields + the 06.3a edge report. Per shared edge in canonical order: (1) gate — empty neighbour → pending; canal ports → pending (canal joins not in this task); terrain edge unresolved / raw → rejected. (2) Pairs — road ports grouped by boundary node, candidates within 2·W·tan 25° (119 m at W 128), nearest first: class gap ≤ 1, approach ≤ 60° from the edge normal, joint J = midpoint (or the frozen side's position: bridges, tunnels, and graded mountain roads are never moved), joint heights equal within 0.5 m, each road re-routed from its redirect anchor (inner band line) or its first inner node straight to J — lean ≤ 25°, bend ≤ 40°, on land, cell slope ≤ the DNA's road limit (`maxSlopeDeg`, same land test as the network), no crossing or node contact without a junction. (3) Stubs — a remaining road port may continue straight into the neighbour's band to the nearest neighbour road (T-junction; split, or snap ≤ 2 m), same checks. Changed chunks get a rebuilt NetworkGraph via the existing `GraphBuilder.finalize` (ports, stats, signature recomputed); unchanged chunks keep the original object. World graph = all chunk graphs + one zero-length seam link per connection. 6 public rules, all spatial.
- **Data:** connection = { edge, kind pair | stub, joint {x, z, yA, yB}, port positions, offset, shifts, classes, Δy, grade, bend, lean, connector polylines + width, node id in each stitched graph }; port record = { chunk, edge, side, position, class, status connected | rejected | pending, reason, failed pair attempt }.
- **Shared-edge statistics (W 128):** 6201 — 12 edges, 4 terrain-joined, 2 with road joins; 68 ports: 14 connected, 44 rejected, 10 pending; 8 joins = 6 pairs on chunk_-1_0 | chunk_0_0 (Chicago | Manhattan, offset 9.48 m, re-route lean 4.4° per side, connectors ≤ 71 m deep) + 2 stubs on chunk_0_0 | chunk_0_1 (17 m and 67 m, bends 8° and 20°). 6202 — 6 terrain-joined, 6 with road joins, 26 joins (0 pairs, 26 stubs); ports 26 / 34 / 11. 6203 — 4 terrain-joined, 2 with road joins, 9 joins (5 pairs, 4 stubs); ports 14 / 45 / 12. Rejection reasons (6201): terrain edge unresolved 22; no neighbour road inside its band 13 (Amsterdam chunk_-1_1 has 0 km of road; the Chicago and Manhattan ports facing it have nothing to join); stub turn > 40° 6; connector over terrain steeper than the 10° Manhattan limit 3. Pending: empty slot 10.
- **Tests (`node scripts/verify-road-seam.mjs`, all pass, 0 browser errors):** every joint = one `port` node in each stitched graph, position error 0, Δy 0 (all seeds); visual-only contacts (ports of both chunks at one point without a link) 0; new crossings 0 per chunk; connectors: 0 wet samples, inside the band, cell slope within the DNA limit (along-road grade max 8.7° / 16.1° / 10.9° per seed); no join on an unresolved or raw edge; every unjoined port has a reason; every joint traversable in the world graph; chunks sharing a world component routed by Dijkstra (6201: chunk_-1_0 → chunk_0_1 1932 m over 2 seam links; 6202: chunk_-1_0 → chunk_1_1 5210 m over 3 seam links; components {-1_0, 0_0, 0_1} in 6201 / 6203, {-1_0, -1_1, 0_0, 0_1, 1_1} + {1_-1, 1_0} in 6202); terrain signatures identical to independent roads; unchanged chunks bit-identical to independent roads (network, blocks, parcels, buildings); changed chunks: city layer rebuilt on the stitched graph (`blocks.source.networkSignature` = stitched signature), 0 buildings on a connector corridor; input-order independence (reversed / rotated) identical; reload identical; each seed loaded twice identical; all 9 solids closed. City ID change chunk_0_1 → Amsterdam: 0 terrain rebuilds, 1 network rebuilt, city layers rebuilt for chunk_0_1 + chunk_0_0 (its stub set changed), others unchanged; back to auto → seam signature and all layers identical to the start. Regression: `verify-world-seam.mjs` (06.3a) and `verify-world-grid.mjs` (06.2, raw) pass; their evidence files and screenshots restored to the committed versions.
- **Downstream change (6201, independent → joined):** chunk_-1_0 Chicago buildings 2066 → 2056 (mean height 40.5 → 39.8 m); chunk_0_0 Manhattan blocks 73 → 74, parcels 1739 → 1732, buildings 1599 → 1597; chunk_0_1 blocks 12 → 13, parcels 464 → 462, buildings 416 → 405. No stale buildings kept.
- **Performance:** road seam 7–12 ms per world; full world load 21–23 s (independent 22.5 s; unchanged within noise); one City ID change next to joined edges 7.4–8.2 s (2 city layers instead of 1).
- **Screenshots (seed 6201, W 128, `?seams=1`; spheres = port status green connected / red rejected / orange pending, green cubes = joints, white = re-routed connector, pink = stub):** ![Whole world with road joins](../assets/screenshots/procedural-mini-world/06-3b-road-seam-overall-after.png) ![Chicago | Manhattan pairs, before (independent) / after (joined), focus x −512 z −500](../assets/screenshots/procedural-mini-world/06-3b-road-pair-closeup-compare.png) ![Stubs on chunk_0_0 | chunk_0_1, before / after, focus x 119 z 512](../assets/screenshots/procedural-mini-world/06-3b-road-stub-closeup-compare.png) Evidence: `experiments/world-grid/evidence/world-road-seam.json`.
- **Problems found during testing (fixed):** after a re-stitch, an unchanged chunk's city layer kept the previous (identical-signature) graph object → rebound to the current stitched graph; the reachability test anchored on each chunk's largest component and missed a smaller joined component → anchors per shared component.
- **Observations:** on seed 6202 the Chicago | Manhattan ports are offset 61 m. A straight re-route would lean 28.7° (> 25°), so each street ends as a T on the neighbour's first parallel street (10 stubs, staggered junctions) instead of 5 through-streets — connected, but a different street pattern. A wider lean limit would turn them into pairs.
- **Open issues:** (1) 8 / 12 edges (6201) cannot carry roads because 06.3a left them unresolved; no ramp / bridge / escarpment rule exists (upstream decision still open). (2) Canal ports are pending (canal joins not implemented). (3) Along-road grade is not limited separately — connectors use the network's cell-slope test, so a connector can climb 16° along its line where the DNA limit is 20° (organic). (4) The stub rule can create many parallel T-junctions on one edge; there is no spacing or hierarchy preference beyond the class gap. (5) Several rejections sit at the bend (40°) and slope (10°) thresholds (e.g. 40.3°, 10.2°); thresholds are A, not calibrated. (6) NetworkView's port markers still clutter the world view. (7) The outer world edge and the known tunnel defect (6202 / chunk_0_-1 / Chicago) are unchanged.
- **Review status:** Pending review.
- **Next single task:** Decide the rule for unresolved edges (ramp / escarpment road, bridge over a level step, or landform compatibility at slot assignment) — the main limit on world-wide road connectivity.

### 06.3a-R — World-coherent terrain (global macro terrain + shared boundary surface)

- **Date / Stage / Single question:** 2026-10-21 / T7 / Can the 3 × 3 world get one continuous large-scale relief in world coordinates — same height and slope on every shared edge, one value at every corner — while each chunk keeps its landform, the transition width stays user-set, and edges that cannot be joined within a reasonable slope are reported instead of being cliffed or flattened?
- **Pre-checks / reuse:** 06.3b report: 8 / 12 edges (6201) carried no road because 06.3a left them unresolved; raw steps up to 296 m cannot be absorbed by an edge-local join inside 128 m without slopes > 35°. Reused: raw single-chunk generation + seeds (`generateRawLayer`, `terrainSeedOf`), `edgeWeight` (smoothstep band weight), `deriveFields` / `analyseTerrain`, `slopeField`, the 06.3a water rules (extracted unchanged into `floodWater`), `SeamCheck`, `SeamView`, the 06.3b `RoadSeam` and audit hooks.
- **Algorithm (`experiments/world-grid/WorldTerrain.js`, terrain mode `coordinated`, now the default):**
  - **Global macro base:** one C¹ field over the chunk lattice in world coordinates. Control values: chunk base b_c = mean raw height (coast: sea level, its datum) and relief R_c = landform relief × variation strength. Every shared edge (mid-point) and every corner (2 or 4 chunks) gets one relief-weighted value (weights 1 / R: base = weighted mean, relief = harmonic mean), so the flatter landform keeps its level and the rougher one carries the climb (foothills). Along an edge the value runs corner → mid → corner with smoothstep.
  - **Local layer:** L = T_c + E_c·(raw − b_c). T_c ramps from b_c to the edge values over the landform ramp distance D (Coons sum over shared sides; φ = 1 − smoothstep(0, D, d), so zero slope at the edge); E_c fades the local relief toward the shared relief over the same distance (never amplifies). Cells farther than D from every shared edge are raw exactly.
  - **Shared boundary surface S (inside the user band W):** relief-weighted mean of both raw edge profiles, low-passed along the edge (64 m) and pinned at the ends to the shared corner value, plus worldSeed fBm in world metres (share 0.35 of the shared relief, wavelength 400 m), faded out below sea level so a sea crossing the edge stays sea. At 4-chunk corners: corner value + the same fBm. Both chunks evaluate the same function.
  - **Final height:** h = L(1 − w) + S·w with w = `edgeWeight` (w = 1, w′ = 0 at the edge); corner squares use the bilinear combination with the corner surface. So both chunks hold the same height and the same cross-edge slope on every shared edge (C¹ by construction) and all chunks share one corner value. No edge is flattened or clamped.
  - **Check:** a cell is made steep if slope > 35° and > raw slope + 2° (06.3a rule); it is blamed on the nearest shared edge whose zone (D) contains it. Such an edge is unresolved: geometry stays continuous (no cliff), the reason gives the steep cells in band vs ramp, and a feasible adjustment is estimated (transition width needed, longer ramp, landform pair, escarpment rule). The band is never widened automatically.
  - **Water:** sea keeps level 0; a river level takes the same transform as its ground; wet cells come only from connected flooding from raw water; river water stays in its raw channel cells (`riverSpread: false`), so no lake is created by lowered ground. Then `deriveFields` recomputes slope, water, buildability, boundary samples; `analyseTerrain` recomputes the analysis.
- **Public parameters (6, spatial):** `rampDistance` plain 0 / coast 128 / river valley 384 / mountain 512 m (never < W, ≤ 512 m); `sharedReliefShare` 0.35; `sharedWavelength` 400 m; `boundarySmoothing` 64 m; `maxTransitionSlopeDeg` 35°; `createdSlopeMargin` 2° (water tolerances reused from 06.3a). Transition width stays the user slider (32–256 m).
- **Changed files:** new `experiments/world-grid/WorldTerrain.js`, `scripts/verify-world-terrain.mjs`, `experiments/world-grid/evidence/world-terrain.json`; changed `TerrainHarmonizer.js` (water section extracted into exported `floodWater`, new option `riverSpread`; 06.3a output verified bit-identical: height, water, network, building signatures and edge water interfaces of seeds 6201 / 6202 before = after), `WorldGrid.js` (mode `coordinated`; harmony key includes the world seed), `worldConfig.js` (default `coordinated`; `harmonized` / `raw` kept), `main.js` (Terrain control, lab `waterAudit / crossability / landformStats / memory`, order test per mode), `SeamView.js` (difference overlay: |coordinated − raw| colour ramp, magenta = made-steep cells), `index.html` (legend, intro); `scripts/verify-world-seam.mjs` and `scripts/verify-road-seam.mjs` pinned to `terrain=harmonized` (their tasks were measured on 06.3a terrain). Unchanged: `experiments/seed-terrain/` (single-chunk page, terrain generator, City DNA, network, parcels, buildings, tunnels), chunk size, sampling (257², 4 m), road topology rules. Nothing committed.
- **Results, world seed 6201, W 128 (raw 06.2 → harmonised 06.3a → coordinated 06.3a-R):** edges with a height step 12 → 8 → 0 (max 296.4 → 296.4 → 0 m); resolved 0 → 4 → 7 / 12; interior corners shared 0 → 1 → 4 / 4 (spread 250.7 m → 0); off-grid sampler difference across edges 295 m → 0; slope kink max over all edges 88.0° → 88.0° → 27.4° (resolved edges 8.6° → 6.2°); rendered normal difference max 93.5° → 26.4°; one-sided water samples 489 → 443 → 11, discontinuous water edges 6 → 4 → 1 (river reaches the mountain edge, neighbour has no channel — not extended); road-candidate transects (dry, ≤ 20°, no step, through both bands) 1.5% → 24.8% → 49.2% of edge positions, edges with a ≥ 40 m crossable run 1 → 4 → 12; 06.3b road joins 0 → 8 → 22. All 9 solids closed; rendered mesh = fields; raw fields unchanged; sea cells all at level 0; 0 river cells outside the raw channel.
- **Unresolved edges (6201), all continuous, each with reason + suggestion:** mountain | mountain (raw 163.5 m; 5550 cells > 35°, max 73.1°, 4098 in the band → would need W ≈ 608 m, beyond the 256 m slider), mountain | plain ×2 and mountain | river valley (raw 235–296 m; 1040–2298 cells, max 62.7–63.2°, almost all in the 512 m mountain ramp → a 200 m base drop with mountain relief does not fit in half a chunk under 35°), coast | coast chunk_0_1 | chunk_1_1 (raw 47.1 m; 27 cells, max 40.0°, all in the band → W ≈ 160 m by explicit choice).
- **Seeds (W 128, harmonised → coordinated):** 6201 resolved 4 → 7, crossable 24.8 → 49.2%, road joins 8 → 22; 6202 resolved 6 → 6 (one different set: coast | coast 0_1 | 1_1 resolved → unresolved, plain | river valley 0_0 | 1_0 unresolved → resolved), crossable 27.6 → 47.9%, road joins 26 → 37, water discontinuous 2 → 0; 6203 resolved 4 → 5 (river valley | coast 1_0 | 1_1 resolved → unresolved; coast | coast -1_1 | 0_1 and plain | river valley 0_0 | 1_0 unresolved → resolved — *corrected 2026-10-21 in 06.3a-R2: this line first said coast | coast -1_1 | 0_1 "resolved → unresolved", the reverse of the data*), crossable 18.3 → 42.9%, road joins 9 → 18. Every seed: 0 edges with a step, 4 / 4 corners shared, mountain edges always unresolved. Each coordinated seed loaded twice → identical signatures and edge report.
- **Transition widths (6201):** W 64 → 5 / 12 resolved (resolved band slope 27.2°, crossable 61.4%), W 128 → 7 / 12 (35.6°, 49.2%), W 256 → 8 / 12 (53.0°, 46.7%); geometry valid at every width (Δh 0, corners 0, mesh = fields, solids closed, no non-finite height); each width change rebuilt every changed terrain layer and its city layer (no stale roads / parcels / buildings; city layers on the current stitched network). "Resolved" means no cell made steeper than 35° *and* its raw slope + 2°; the band maximum on resolved edges (up to 53° at W 256) is existing raw relief (river banks, coastal hills), not created by the join.
- **Landform character (6201, raw → coordinated):** plains relief 5.1–5.7 → 5.2–10.3 m, mean slope 0.9 → 1.3–1.6°, buildable 100%; river valleys mean slope 11.1 → 8.9–11.6°, river wet share 3.4 → 3.1–3.6%; coasts wet share 31.6 / 16.7 / 33.2% → 29.2 / 11.3 / 21.6%; mountains mean slope 29–32 → 27–30°, relief range p5–p95 128–141 → 227–268 m (the massif now descends to its foothills at the plain / valley edges). Untouched (raw) share: plains 56–66%, coasts 66–77%, river valleys 16–39%, mountains 0.2–25% (512 m ramps on three sides).
- **Architecture checks:** City ID change (chunk_0_1 → Amsterdam): coordination not re-run, 0 raw rebuilds, raw / height / water signatures of all 9 chunks unchanged; city layers of chunk_0_1 and chunk_0_0 rebuilt (06.3b stub change), all on the current stitched graph. Reversed / rotated input → identical coordination output. Reload identical. Auto-matched DNAs follow the new terrain analysis (6201: chunk_1_0 auto → Lisbon, chunk_0_1 auto → Fez, previously Fez / Manhattan); manual City IDs unaffected.
- **Performance (heap after forced GC):** coordination 736–752 ms per world (harmonisation 06.3a 493–540 ms); full world load 21.2–24.4 s coordinated vs 20.8–23.0 s harmonised vs 20.4–23.5 s raw (within run-to-run noise); heap 327–333 MB coordinated vs 319–368 MB harmonised vs 309–351 MB raw. Transition-width change rebuilds the world in 18.4–22.1 s.
- **Regression:** single-chunk `verify-seed-terrain.mjs` and `verify-solid-terrain.mjs` pass with identical evidence except timestamps (files restored to the committed versions); `verify-world-grid.mjs` (06.2), `verify-world-seam.mjs` (06.3a) and `verify-road-seam.mjs` (06.3b) pass with their logged numbers; their evidence files and screenshots restored.
- **Screenshots (6201, W 128):** ![Before: 06.3a edge-harmonised world](../assets/screenshots/procedural-mini-world/06-3a-r-world-before.png) ![After: 06.3a-R world-coordinated terrain](../assets/screenshots/procedural-mini-world/06-3a-r-world-after.png) ![Seam debug at x 512, z −512 (mountain · river valley · plain · river valley): |Δh| overlay, magenta unresolved cells, edge status, panel report](../assets/screenshots/procedural-mini-world/06-3a-r-seam-debug.png) Evidence: `experiments/world-grid/evidence/world-terrain.json`.
- **Problems found during testing (fixed):** (1) a boundary surface built from chunk-mean bases lifted the sea along coast | coast edges to land (all edges reported "no water") → surface from the weighted raw edge profiles + noise faded below sea level; (2) lowered band ground let river water spread into a lake strip along a plain | river edge (87 wet edge samples; river wet cells +45%) → river water kept in its raw channel cells; (3) coast bases from the chunk mean (13–19 m, a land / sea share effect) lifted sea floors → coast base = sea level; (4) heap readings without GC varied 454–1971 MB → measured after forced GC.
- **Measured trade-off (not adopted):** coast ramp 256 m instead of 128 m gives gentler coastal transitions (band slope 17–24° vs 27–31°) and more road joins (47 vs 22) but loses much more sea (6201 chunk_1_1 wet cells 21 913 → 8 218 vs 14 240).
- **Open issues:** (1) every edge touching a mountain stays unresolved in all seeds: the base difference (~200 m) plus mountain relief does not fit under 35° within a 512 m ramp, and a mountain | mountain join would need W ≈ 600 m; options: landform-compatibility rule at slot assignment, an escarpment rule, or a lower slope criterion for mountain zones (all decisions). (2) Coasts next to a higher landform lose sea (6203 chunk_0_1 wet 18.4 → 6.1%). (3) Not monotone per edge: some edges resolved by 06.3a are unresolved here (6202 coast | coast 0_1 | 1_1, 6203 river valley | coast 1_0 | 1_1; *corrected 2026-10-21*) and vice versa. (4) Discrete slope kink up to 6.3° on resolved edges and 27° on unresolved mountain edges, although the construction is C¹ (finite differences on steep relief, per-chunk normals). (5) Rivers still end at chunk edges where the neighbour has no channel; river levels follow the ramp but monotonic flow along the channel is not checked. (6) The mountain chunk next to plains is almost entirely re-based (0.2% untouched). (7) Auto-matched City DNAs change with the coordinated terrain.
- **Review status:** Pending review.
- **Next single task:** Decide the handling of mountain-adjacent edges (landform compatibility at slot assignment vs escarpment rule vs a mountain-specific slope criterion) before any bridge, ramp or further road work.

### 06.3a-R2 — World terrain preservation & seam constraints

- **Date / Stage / Single question:** 2026-10-21 / T7 / Can the world stay geometrically continuous at every shared edge and corner while each chunk's core (farther than W from all four edges), its water and its buildable land are kept exactly, with seam corrections confined to the user transition band and edges that need a steep step reported as escarpment candidates instead of being repaired by large-scale deformation?
- **Problem in 06.3a-R (measured there):** macro ramps up to 512 m re-shaped whole chunks (mountain chunk_0_-1 0.2% untouched; 6203 chunk_0_1 sea 18.4 → 6.1%); some 06.3a joins were lost. Review of the 06.3a-R entry also found one reversed statement (6203 coast | coast), corrected in place and marked.
- **Datum audit (task 1.4):** the single-chunk landform rules each add their own base elevation: plain `baseHeight` 20 m (+ tilt, 0–7 m relief), river valley 30 m (surface datum), coast sea level 0, mountain `baseHeight` 120 m + relief term 0–300 m (mean ≈ 100). The mountain floor therefore sits ≈ 100 m above every neighbour before any noise — an architectural step that no edge blend should be asked to hide. It is now removed at the datum level, not by the seam.
- **Layers (`experiments/world-grid/TerrainCoordinator.js`, terrain mode `coordinated`, default):**
  - `rawLocalTerrain` — the unchanged single-chunk generation (seed → local landform), kept for comparison.
  - `worldMacroTerrain` — one world datum field D = 20 m + 6 m·fBm(worldSeed, world metres, wavelength 4096 m). Each land chunk gets one constant shift s = D(chunk centre) − its landform datum (coast: s = 0, sea level is the world zero). World base = raw + s; river levels + s. Shifts (6201): mountains −99.8 / −102.8 m, river valleys −13.0 / −9.6 m, plains +1.4 / 0 m, coasts 0. A constant shift keeps core shape, slope, water extent and buildability identical.
  - `coordinatedTerrain` — correction inside the band only: h = base·(1 − w) + S·w (w = existing smoothstep `edgeWeight`: w′ = 0 at the edge and at d = W, so no crease where the band meets the core); corner squares h = base(1−w1)(1−w2) + S1·w1(1−w2) + S2·w2(1−w1) + Sk·w1·w2 (joint corner, no double lift). Outside every band h = base exactly.
  - Shared surface S of an edge (one world function for both chunks): S = P(s) + G(s)·n — P = relief-weighted mean of both base edge profiles, G = relief-weighted mean of both cross-edge slopes (8 m stencil), both low-passed 64 m along the edge and pinned at the ends to the corner values; corner Sk = Pk + Gx·dx + Gz·dz. So the edge keeps a natural cross slope (C¹, no level shelf). Fallback: an edge whose pass-1 join makes cells too steep drops its cross slope (G = 0) and is checked again (06.3a C¹ → C⁰ idea).
  - Sea: where only one side is sea at an edge sample, P is held ≥ 1 m (freeboard) below sea level; the lowering is spread along the edge (max filter + low-pass over W/2) so the profile has no along-edge cliff. The land side then drops inside its band; if that is too steep the edge is a `waterConflict` (sea-cliff candidate). Water is never removed to make a join pass.
  - Check: a band cell is made steep if slope > 35° and > its base slope + 2°. Unresolved edge → `escarpmentCandidates` (runs along the edge with from / to, both base heights, max step, max slope, cause: base step vs the band's slope budget W·tan 35° / 0.75 = 119.5 m at W 128, existing relief, or waterConflict). No escarpment geometry is built; the band is never widened.
  - Water: sea level 0; connected flooding from raw water only (`floodWater`, river water kept in its raw channel cells); core water untouched by construction.
- **Parameters (7):** macroDatum 20 m, macroAmplitude 6 m, macroWavelength 4096 m, boundarySmoothing 64 m, maxTransitionSlopeDeg 35°, createdSlopeMargin 2°, smoothKinkTargetDeg 2° (test target only). Transition width = user slider 32–256 m.
- **Changed files:** new `experiments/world-grid/TerrainCoordinator.js`, `scripts/verify-terrain-coordinator.mjs`, `experiments/world-grid/evidence/terrain-coordinator.json`; changed `WorldGrid.js`, `worldConfig.js` (modes `coordinated` R2 default · `macroRamp` R1 · `harmonized` · `raw`), `WorldTerrain.js` (mode label only), `main.js` (Terrain list, lab `coreAudit`, `section`, order test per mode), `SeamCheck.js` (passes escarpment candidates), `SeamView.js` (magenta posts on escarpment-candidate runs), `index.html` (legend); `scripts/verify-world-terrain.mjs` pinned to `terrain=macroRamp`. Unchanged: `experiments/seed-terrain/` (single chunk, City DNA, roads, parcels, buildings, tunnels), chunk size, sampling, 06.3a / 06.3b algorithms. Nothing committed.
- **Results (W 128; 06.3a → 06.3a-R → 06.3a-R2):**
  - Max height discontinuity on shared edges: 296 / 315 / 293 m → 0 → 0 m (6201 / 6202 / 6203); interior corners shared 1 → 4 → 4 / 4 per seed; off-grid sampler difference 0.
  - Resolved edges: 6201 4 → 7 → 5; 6202 6 → 6 → 7; 6203 4 → 5 → 6. Degradations against 06.3a: 0 / 0 / 0. 06.3a coast | coast successes (6201 -1_1 | 0_1; 6202 -1_1 | 0_1 and 0_1 | 1_1; 6203 has none) are all resolved in R2. Against 06.3a-R, R2 resolves fewer edges on 6201 (plain | river 0_0 | 1_0 and river | coast 1_0 | 1_1 become escarpment candidates) — the price of not re-shaping cores.
  - Chunk cores changed against the world base: 0 cells in every chunk, every seed, every width. Against raw, cores differ only by the constant datum shift.
  - Measured slope kink (one-sided 4 m differences): resolved edges max 2.22° / 1.80° / 2.91° (06.3a 8.6 / 41.8 / 24.3°; R1 6.2 / 6.3 / 3.7°); resolved edges over the 2° target: 1 (6201 river | river 1_-1 | 1_0, 2.22°), 0, 2 (6203 plain | river 0_0 | 1_0 2.86°, river | coast 1_0 | 1_1 2.91°); escarpment-candidate edges max 7.7° / 8.6° / 9.6° (separate class). With 4 m spacing a first difference resolves ≈ 0.2° per 1.4 cm, so ≥ 2° is a real kink, mainly where the base step is 30–55 m within 128 m.
  - Modified area (band) per chunk: 23–44% (the band itself: one / two / three / four shared sides); max |Δh| vs base: mountains 135–215 m, river valleys 31–82 m, plains 4.9–30 m, coasts 14–47 m; mean |Δh| of changed cells: mountains 24–51 m, river valleys 5.7–17.8 m, plains 1.3–4.9 m, coasts 1.9–9.0 m. Slope change in the band (p50 / p95): plains 0.1–1.2° / 1.8–13.4°, coasts −1.2–0.5° / 3.5–15.2°, river valleys −0.8–1.4° / 5.8–26.5°, mountains 2.8–7.7° / 23–39°.
  - Coast water coverage (raw → R2): 6201 31.6 / 16.7 / 33.2% → 31.6 / 16.4 / 34.3%; 6202 18.6 / 17.2 / 18.7% → 18.6 / 16.6 / 18.7%; 6203 33.6 / 18.4 / 29.6% → 33.5 / 22.4 / 30.8% (06.3a-R had 24.4 / 6.1 / 25.0%). Core water lost: 0 everywhere. Band losses are listed per edge (e.g. 6202 coast | coast 0_1 | 1_1 399 cells, 6201 river | coast 1_0 | 1_1 307); gains are the sea entering band ground lowered below sea level next to it (6203 chunk_0_1 +2680 cells, plain chunk_0_0 +1585).
  - Escarpment candidates (6201): every mountain edge (base steps 145–195 m > 119.5 m budget, max slopes 70.8–74.5°), river | coast 1_0 | 1_1 (91 m, 50.9°, waterConflict), coast | coast 0_1 | 1_1 (47 m, 41.9°, waterConflict), plain | river 0_0 | 1_0 (44 m, 40.1°, existing relief). 6203 coast | coast -1_1 | 0_1 (61 m, sea against a 61 m coast, 38.1°) is a waterConflict — it was also unresolved in 06.3a.
  - Second width: W 256 resolves 7 / 8 / 8 edges (kink on resolved max 0.73 / 0.44 / 0.61°), but band shorelines move more (6202 chunk_0_1 17.2 → 12.7%, 6203 chunk_-1_1 33.6 → 25.5%; core water still 0 lost); W 64 (6201) resolves 3 / 12 with kink 4.57°. Every width: Δh 0, corners shared, cores unchanged, solids closed, dependent city layers rebuilt.
  - Reproducibility and architecture: each seed loaded twice → identical; reversed / rotated input identical; City ID change → no terrain rebuild and all terrain signatures unchanged; city layers always on the current stitched network.
  - Performance (heap after GC): coordination 0.35 s per world (06.3a-R 0.74 s, 06.3a 0.49–0.54 s); world load 21.5–24.1 s (06.3a 21.7–23.7 s); heap 324–336 MB (06.3a 313–342 MB).
- **Regression (2026-10-21, final code):** `verify-world-grid` (06.2, raw), `verify-world-seam` (06.3a, pinned `harmonized`), `verify-road-seam` (06.3b, pinned `harmonized`), `verify-world-terrain` (06.3a-R, pinned `macroRamp`) all pass with their logged numbers; single-chunk `verify-seed-terrain` and `verify-solid-terrain` pass with evidence identical except timestamps. All their evidence files and screenshots restored to the committed / previous versions.
- **Screenshots (6201, W 128):** ![Before (06.3a-R macro ramps) / after (06.3a-R2), same view](../assets/screenshots/procedural-mini-world/06-3a-r2-world-compare.png) ![Cross-sections from runtime fields: raw, world base, coordinated](../assets/screenshots/procedural-mini-world/06-3a-r2-sections.png) ![Seam debug at x −512, z 512: |coordinated − raw| overlay, band limits, edge status, escarpment posts, panel](../assets/screenshots/procedural-mini-world/06-3a-r2-seam-debug.png) The overlay compares with the raw chunk, so plain cores show the uniform +1.4 m datum shift as a light tint; the band correction is the stronger colour along the edges. Evidence: `experiments/world-grid/evidence/terrain-coordinator.json`.
- **Problems found during testing (fixed):** (1) holding a sea joint at the sea-floor depth dropped neighbouring land below sea level and flooded land bands (6203 plain +3474 wet cells) → joint held only freeboard below sea level; (2) the per-sample sea clamp made an along-edge cliff in the shared profile (6201 plain | coast 72°) → lowering spread along the edge; (3) the C¹ cross slope made 6202 coast | coast 0_1 | 1_1 marginally steep (35.6°) → per-edge cross-slope fallback.
- **Open issues:** (1) all mountain edges stay escarpment candidates: after the datum fix their base steps (115–215 m) still exceed the 119.5 m band budget at W 128 — an escarpment rule (task out of scope) or a mountain-relief taper at the edge are the next options. (2) Coasts next to higher land: waterConflict instead of water loss, so two coast | coast edges and one river | coast edge stay unresolved; the sea can gain band cells where land is lowered next to it. (3) 3 resolved edges exceed the 2° kink target (≤ 2.91°). (4) All unresolved edges used the cross-slope fallback (level cross-section at the edge). (5) Datum shifts change absolute core heights (mountains −100 m); shapes are unchanged, but auto-matched City DNAs and any absolute-height rule downstream see the new values. (6) Rivers still end at chunk edges without a channel (no river joins, as required).
- **Review status:** Pending review.
- **Next single task:** Decide the escarpment handling for mountain edges and the waterConflict rule for coasts (accept as reported candidates, or a dedicated escarpment / sea-cliff geometry task).

### 06.3c — Seam classification and geometric continuity

- **Date / Stage / Single question:** 2026-10-21 / T7 / Can every shared edge be classified by four separate questions — is the surface continuous, what landform seam is it (smooth, valid escarpment, candidate, unresolved), how do the waters meet, can a road cross — so that steep but natural seams are no longer counted as failures, while nothing unresolved is renamed into a success?
- **Pre-checks:** 06.3a-R2 regression round finished before this task (all pass, see the R2 entry). History note honoured: 6203 has no 06.3a coast | coast success; the 06.3a coast | coast regression cases are 6201 -1_1 | 0_1 and 6202 -1_1 | 0_1, 0_1 | 1_1.
- **Seam status interface (`experiments/world-grid/SeamClassifier.js`, pure data, run after every seam check; lab `seamClasses()`):** per edge `{ geometryStatus, geometry, landformStatus, landform, hydrologyStatus, hydrology, transportStatus, transport, overall, color, legacyStatus }`.
  - `geometryStatus`: continuous (Δh 0 on all 257 samples, corner spread 0, finite heights) · discontinuous · invalid. Geometry details: max step, corner spread, band max slope, measured kink (max, p95, median).
  - `landformStatus`: smooth (no cell made steeper than 35° and its base slope + 2°) · escarpment (made-steep cells, but continuous geometry AND a landform pair that carries a scarp — at least one side mountain, river valley or coast — AND max slope ≤ 75° (steepest face a 4 m heightfield represents; one cell rises ≥ 15 m) AND no pit / ridge: coordinated heights stay within both sides' base range ± 1 m along every steep run, in corner squares within the four chunks' corner-square range) · escarpmentCandidate (a check fails: reason names it and the geometry still needed, e.g. "needs a cliff mesh") · unresolved (discontinuous, or steep with no landform reason, e.g. plain | plain).
  - `hydrologyStatus`: none · continuousWater · riverValleyContinues · shoreline (sea held at the edge, gentle land side) · coastalEscarpment (sea held, land side is a scarp) · riverEndsAtEdge (not extended, not a failure) · incompatibleLevels · coreWaterLost · discontinuous.
  - `transportStatus`: passable (continuous and a ≥ 40 m stretch whose transects through both bands are dry and ≤ 20°) · impassable. Terrain only: the 06.3b road seam still joins smooth (legacy resolved) edges only; a passable stretch on a scarp edge is reported, not used.
  - `overall`: smooth · smoothKink (smooth, measured kink > 2°) · escarpment · candidate · failed (geometry, unexplained scarp, incompatible water or lost core water). Guard: legacy resolved edges = smooth edges exactly (asserted), so no unresolved edge became a success by renaming.
- **Change to 06.3a-R2 (TerrainCoordinator):** the shared corner value used to fade into the edge profile over half the edge (512 m); with two mountains and two plains at a corner, the plain-weighted corner value pulled the mountain | mountain profile ~100 m below both mountains (pit) up to 156 m from the corner (overshoot 61 / 40 / 100 m on seeds 6201 / 6202 / 6203). New parameter `cornerPinBands` = 1: the corner value fades in over one band width (the corner square). Tested 2·W (pits 24–47 m remain) and 1·W (none). R2 verifier re-run with 1·W: resolved 5 / 7 / 6 (unchanged), regressions vs 06.3a 0, 06.3a coast | coast cases resolved, measured kink on resolved edges max 1.23° / 0.57° / 1.40° (before 2.22 / 1.80 / 2.91°; now 0 edges over the 2° target), cores unchanged, coast water 31.6 / 16.7 / 33.2% → 31.6 / 16.8 / 35.2% (6201), 6203 18.4 → 23.0%. The R2 evidence file keeps the R2 run; the 1·W numbers are recorded here.
- **Datum audit (task 8, lab `datumAudit()`):** each chunk analysed on raw terrain and on raw + its exact world datum shift (no seam correction): relative terrainAnalysis metrics differ in 0 values, water / buildable masks flip in 0 cells, auto City DNA identical for every chunk and seed; only absolute values move (elevation statistics, heights, water levels: 6 values per shifted chunk). All City Match conditions use relative metrics (buildable shares, slope classes, water fraction / role), and water metrics compare height with a water level shifted by the same amount. Auto DNA changes seen since 06.3a-R come from the band correction (e.g. 6201 chunk_0_1 Lisbon → Manhattan, chunk_0_-1 Fez → Manhattan), not from the shift. Manual City IDs unchanged in every run. *Correction:* an interim statement in this task that Float32 rounding moved chunk_1_-1 slope statistics by 0.011° was wrong — the audit had used the 2-decimal rounded shift for water levels (76 river cells flipped); with the exact shift (`macro.shiftExact`) every difference is 0.
- **Classification, W 128 (overall · hydrology · transport):**
  - 6201 (5 smooth, 7 escarpment, 0 candidate, 0 failed): mountain | mountain -1_-1 | 0_-1 escarpment 71.4° · none · impassable; mountain | plain -1_-1 | -1_0 escarpment 73.0° · impassable; mountain | river 0_-1 | 1_-1 escarpment 70.8° · passable (44 m stretch); mountain | plain 0_-1 | 0_0 escarpment 74.5° · impassable; river | river 1_-1 | 1_0 smooth (kink 0.57°) · passable; plain | plain -1_0 | 0_0 smooth (0.06°) · passable 1028 m; plain | coast -1_0 | -1_1 smooth (1.23°) · shoreline · passable; plain | river 0_0 | 1_0 escarpment 39.0° (valley wall) · continuousWater · passable; plain | coast 0_0 | 0_1 smooth (0.55°) · shoreline · passable; river | coast 1_0 | 1_1 escarpment 50.9° · coastalEscarpment · impassable; coast | coast -1_1 | 0_1 smooth (0.30°) · passable; coast | coast 0_1 | 1_1 escarpment 41.9° · coastalEscarpment · impassable.
  - 6202 (7 smooth, 5 escarpment): four mountain escarpments (60.5–72.3°), plain | river 0_0 | 1_0 escarpment 39.0°; all other edges smooth (kink ≤ 0.57°), river | coast 1_0 | 1_1 riverEndsAtEdge; passable 9 / 12.
  - 6203 (6 smooth, 6 escarpment): four mountain escarpments (58.7–67.0°), coast | coast -1_1 | 0_1 and 0_1 | 1_1 coastalEscarpment (38.1°, 42.3°); smooth edges kink ≤ 1.40°; passable 6 / 12 (plain | coast 0_0 | 0_1 smooth but impassable: no 40 m dry stretch).
- **Other widths:** W 64 — 6201: 2 smooth, 1 smoothKink (2.95°), 6 escarpment, 3 candidate (mountain scarps 75.4–79.5° > 75°: need a cliff mesh); 6202: 4 / 1 / 5 / 2 / 0; 6203: 0 smooth, 2 smoothKink (up to 4.9°), 7 escarpment, 2 candidate (one pit 3.2 m on mountain | mountain, one 75.4° scarp), 1 failed (plain | plain -1_0 | 0_0: 28 cells at 36.8°, no landform reason for a scarp). W 256 — 6201: 7 smooth, 4 escarpment, 1 candidate (coast | coast 0_1 | 1_1, pit 2.98 m); 6202: 8 / 0 / 4 / 0 / 0; 6203: 8 / 0 / 4 / 0 / 0; smooth kink ≤ 0.74°. Narrow bands produce scarps the heightfield cannot represent; wide bands move more shoreline (6202 chunk_0_1 17.2 → 12.7%).
- **Negative controls:** raw terrain (6201) → 12 / 12 failed (discontinuous); macro-ramp terrain (06.3a-R, no run data) → 4 smooth, 3 smoothKink, 5 candidate, 0 escarpment — the classifier never validates a scarp without evidence.
- **Checks per run (all seeds × W 128 / 64 / 256, `node scripts/verify-seam-classes.mjs`, all pass, 0 browser errors):** every edge has four statuses and one overall class consistent with them; geometry continuous on all 12 edges; cores unchanged against the world base and 0 core water lost; legacy resolved = smooth; datum audit exact; classes reproducible on reload.
- **Debug layer (reused):** the seam debug edge line takes the class colour (green smooth · yellow-green kink > 2° · blue valid escarpment · orange candidate · red failed), drawn twice for visibility; magenta posts mark escarpment runs; the |Δh| overlay and band limits are unchanged; the panel lists the four statuses per edge. No new UI controls.
- **Changed files:** new `experiments/world-grid/SeamClassifier.js`, `scripts/verify-seam-classes.mjs`, `experiments/world-grid/evidence/seam-classes.json`; changed `TerrainCoordinator.js` (`cornerPinBands`, exact shift in the report), `main.js` (classification after the seam check, panel line, lab `seamClasses / datumAudit`, crossability through `transectFeasibility`), `SeamView.js` (class colours), `index.html` (legend). Unchanged: roads, tunnels, parcels, buildings, City DNA, `experiments/seed-terrain/`. Nothing committed.
- **Regression (final code):** `verify-terrain-coordinator` (06.3a-R2, numbers above), `verify-world-terrain` (06.3a-R), `verify-world-seam` (06.3a), `verify-world-grid` (06.2), `verify-road-seam` (06.3b) pass with their logged numbers; single-chunk `verify-seed-terrain` and `verify-solid-terrain` pass with evidence identical except timestamps. Their evidence files and screenshots restored.
- **Performance:** world load 21.4–28.6 s, terrain coordination 0.52–0.89 s (W 64–256), classification inside the seam check; heap after GC 327–352 MB.
- **Screenshots (6201, W 128):** ![Seam classes, whole world, top view](../assets/screenshots/procedural-mini-world/06-3c-seam-classes-overall.png) ![Mountain | plain escarpment at x 0, z −512, with panel statuses](../assets/screenshots/procedural-mini-world/06-3c-escarpment-closeup.png) ![Coastal escarpment river valley | coast at x 1024, z 512 (sea held at the edge)](../assets/screenshots/procedural-mini-world/06-3c-coastal-escarpment-closeup.png) In the top view the class lines are thin at full-world scale; the close-ups show them clearly. Evidence: `experiments/world-grid/evidence/seam-classes.json`.
- **Acceptance (self-check against the task):** statuses split (yes); smooth seams still measured by height and finite-difference slope with the 2° target, no threshold relaxed (yes); mountain steps become continuous scarps inside the band without touching cores (yes); scarps validated only with geometry + landform + representability + no pit / ridge (yes); waterConflict split into coastal escarpment / river ends / incompatible (yes; no incompatible case occurred); no extra river network or cliff mesh (yes, candidates name the missing geometry); datum audit (yes, exact); seeds × widths (yes); Seam Debug reused (yes).
- **Open issues:** (1) at W 64, mountain scarps exceed 75° and stay candidates — they need cliff geometry (a near-vertical face or overhang the heightfield cannot hold). (2) Sea water enters plain bands lowered toward a sea-held corner (6203 plain | plain reports continuousWater; R2 measured +1585 wet cells in plain chunk_0_0). (3) The road seam joins smooth edges only; passable stretches on scarp edges (e.g. 6201 mountain | river 44 m) are not used. (4) The 75° limit, 1 m pit tolerance and 40 m / 20° transport test are A, not calibrated. (5) No `incompatibleLevels` case appeared in these seeds, so that branch is untested on real data.
- **Review status:** Pending review.
- **Next single task:** Decide whether valid escarpments and coastal escarpments need dedicated geometry (cliff mesh for > 75°) or whether the road seam should use passable stretches on scarp edges — one at a time.

### M06 — Checkpoint commit, World State checkpoint, Firebase release

- **Date / Stage / Single question:** 2026-10-21 / release (no stage change; requested as "M04", renumbered because M04 is the 2026-10-20 archive release) / Can the verified state be committed and pushed, the working world saved as a reproducible checkpoint, the site deployed through the existing pipeline and checked at the public URL, and the next session given one clear entry?
- **Pre-checks:** branch `experiment/terrain-seam`, `origin/main` = branch = `b59b26c`; Firebase project `gameeeee-zc626` (`.firebaserc`), Hosting `dist`, CI "Deploy to Firebase Hosting on merge" on push to `main` (last runs success); 77 uncommitted paths (06.3b–06.3c work, DOC-01–05, M04 / M05 work incl. the 11 active Terrain Seam GLBs, 0.2–26 MB each, needed by the CI build after M05); no secrets among them. Two root screenshots (`terrain-seam-overview.png`, `terrain-seam-topology.png`) are deleted in the working tree with no copy anywhere and no record of why — the deletion was left out of the commit (files stay in Git).
- **World State checkpoint:** `experiments/world-grid/worldCheckpoint.js` wraps the existing `serialiseWorld` / `restoreWorld` in a versioned JSON (`procedural-mini-world/world-checkpoint`, v1): world seed, transition width, variation, terrain / road mode, the 3 × 3 layout (grid, origin, landform, terrain seed, City ID, Auto / Manual / Empty), rule parameters and version labels of every stage, expected per-chunk signatures and seam classes. Saved: `experiments/world-grid/checkpoints/world-6201-checkpoint-v1.json` (10.7 KB, the default working world: seed 6201, W 128, coordinated, joined). Restore: `?checkpoint=default` (bundled via Vite `?url`), GUI **Load world checkpoint** (file), **Export world checkpoint** (download); the existing localStorage Save / Restore now also restores transition width, terrain and road mode in the GUI. No meshes stored.
- **Tests before the commit:** `vite build` (11 GLBs + checkpoint in `dist`); against `vite preview`: `verify-world-checkpoint` 7 / 7 (URL checkpoint reproduced, content, export equal, file load reproduced, tampered checkpoint reported as mismatch, localStorage across reload, default world = checkpoint), `verify-live-release` 10 / 10, `verify-hosted-experiments` pass; `verify-world-grid` pass (evidence restored). The 06.3a–06.3c, 06.3a-R2, single-chunk verifiers had passed on the same generator code (06.3c entry). A clean `git archive` export of the commit built on its own (11 GLBs, checkpoint asset).
- **Git:** commit `1f63e6f` "M06 checkpoint: World Grid seams, terrain coordination, World State checkpoint" (134 files) on `experiment/terrain-seam`; pushed; `main` fast-forwarded to `1f63e6f` (`git push origin HEAD:main`, no force, no reset, no branch switch). This entry, `NEXT_SESSION.md` and the two live screenshots are a follow-up documentation commit on `experiment/terrain-seam` only, so `main` and the live site stay at `1f63e6f` (no second deployment).
- **Deployment:** GitHub Actions run 39550615439 (push of `1f63e6f` to `main`) success, 2026-10-21 05:37:35–05:38:43 UTC; no manual `firebase deploy`. Live World Grid entry `assets/worldGrid-Dm_EG34_.js`.
- **Public verification (2026-10-21 05:39 UTC, <https://gameeeee-zc626.web.app>):** `verify-world-checkpoint` 7 / 7 — `/experiments/world-grid/?checkpoint=default` reaches READY in 19.1 s with "reproduced: all signatures match", 9 / 9 chunks ready, 17 road joins, buildings in every city chunk except Amsterdam on coast chunk_-1_1 (0 km road, 0 buildings — known since 06.3b); `verify-live-release` 10 / 10 (hub → Mini World iframe, City ID switch rebuilds one chunk, world seed, single-chunk page); `verify-hosted-experiments` all routes; 0 console / page errors, 0 HTTP ≥ 400.
- **Screenshots (public site):** ![Saved world loaded from the checkpoint, seed 6201, W 128](../assets/screenshots/procedural-mini-world/m06-live-world-checkpoint-after.png) ![Seam debug at the mountain | plain escarpment](../assets/screenshots/procedural-mini-world/m06-live-seam-debug.png)
- **Restart test:** all Vite servers stopped; fresh `npm run dev` (bundled Node 24.19, Vite 7.3.6, ready in 271 ms) → `verify-world-checkpoint http://localhost:5173` 7 / 7, `/experiments/seed-terrain/` 200. `dev.cmd` launched from the agent shell failed ("not recognized" in a new `cmd`, likely the full-width character in the folder name) — not verified, documented in NEXT_SESSION §8.
- **Hand-off:** [NEXT_SESSION.md](./NEXT_SESSION.md) (linked from the knowledge base Start Here and compass §1).
- **Open issues:** `dev.cmd` start unverified (use `npm run dev`); root-screenshot deletion undecided; Amsterdam chunk without roads on seed 6201; the CI build warns about large chunks (three.js 705 kB, firebase 533 kB) as before; all 06.3x tasks still pending review.
- **Review status:** Pending review.
- **Next single task:** see NEXT_SESSION.md §7.

### 07.1 — City Invasion & Fusion (single source city)

- **Date / Stage / Single question:** 2026-10-21 / T7 (blend), by user instruction / Can one city's spatial rules invade a neighbouring chunk so that the boundary shows a mixed morphology (streets, parcels, buildings) that changes with an influence weight, while chunk grid, terrain, water and unaffected chunks stay unchanged?
- **Reused files or functions:** World Grid pipeline (`WorldGrid.js`: network → road seam → city layers, keyed caches), `generateNetwork` / `matchCity` (the invader network is the unchanged generator with the source DNA forced on the target terrain), `GraphBuilder` (`splitEdgeAt`, `pruneShortComponents`, `finalize` → ports and stats), `findCrossings`, `PARCEL_RULES` / `BUILDING_RULES` per DNA, `RoadSeam.stitchRoads` (unchanged), verifier pattern of `verify-road-seam.mjs`.
- **Model:**
  - *Influence field:* d = distance to the source chunk square; w = strength · (1 − smoothstep(d / radius)). Applied only inside the target chunk. Seam guard: w × smoothstep((e − W) / W), e = distance to the nearest target side not shared with the source, W = transition width (128 m) — added after the first run showed the fusion zone reaching the target | Chicago seam and changing Chicago through the road seam.
  - *Base / invading DNA:* base = target's resolved DNA (manual > auto; empty slots are not invaded), invading = source's resolved DNA.
  - *Continuous rules (interpolated by w, 65-level table):* parcel target frontage, depth, jitter, min frontage, min area (per frontage run / per lot); building occupancy, setbacks, depth, floor range, floor height, height weights, centre radius (per parcel centroid).
  - *Discrete rules (switch + smooth transition):* street topology (grid / organic / canal-street incl. quays and canals) — every edge of the base network and of the invader network is clipped at its own threshold τ ∈ [0.35, 0.65] (hashed from its end points); base kept where w < τ, invader where w ≥ τ, so the switch is a band, not a line. Road crossings between the two systems become junctions; cut ends are joined to the other system by a straight lane when ≤ 40 m, dry and ≤ 15°. Courtyard rule from w ≥ 0.5. Base tunnels kept, invader tunnels dropped (tunnel algorithm untouched). No numeric averaging of topologies.
  - *Rule summary (`RULES`, 8 named rules):* networkRegularity, waterfrontPreference, organicity (strategy-level, A, discrete); streetDensity (measured per band); parcelRegularity, parcelScale, buildingDensity, buildingHeight (continuous, from the DNA configs).
  - *Local regeneration:* only the target's network (fused, before the road seam) and its blocks / parcels / buildings; the road seam then rebuilds the city layer of any chunk whose stitched roads changed (here the source, through its shared edge). Influence 0 → no fusion layer, every cache key as before.
- **Changed files (working tree, nothing committed):** new `experiments/world-grid/CityInfluence.js` (field, mixed rules, `fuseNetwork`, band statistics), `experiments/world-grid/InfluenceView.js` (debug layer), `scripts/verify-city-influence.mjs`, `experiments/world-grid/evidence/city-influence.json`; changed `experiments/world-grid/WorldGrid.js` (`setInfluence`, `influenceWeight`, `influenceState`, `fuse`, fused network into the road seam and city key), `main.js` (GUI folder, rebuild step, panel summary, lab API, URL parameters), `index.html` (panel row, legend, intro); `experiments/seed-terrain/ParcelGenerator.js` and `BuildingGenerator.js` take an optional last `options` argument (`targetAt`, `maxDepthBound` / `ruleAt`) — without it the code path and output are unchanged (checkpoint signatures below).
- **Seed / City DNA / key parameters:** world seed 6201, W 128, terrain coordinated, roads joined (defaults). Source chunk_0_1 (coast) set manually to Venice (`veniceWaterNetwork`); target chunk_0_0 (plain) Manhattan (`manhattanGrid`, default layout). Radius 384 m; strength 0 / 50 / 100 %. Reverse run: source chunk_0_0 Manhattan → target chunk_0_1 Venice, 100 %, 384 m.
- **Entry point + verification method:** `/experiments/world-grid/?city=chunk_0_1:veniceWaterNetwork&invade=chunk_0_1>chunk_0_0&strength=100&radius=384&field=1&zone=1` (GUI folder "City Influence (07.1)": Source city, Invasion target, Strength (%), Radius (m), Show influence field, Show fusion zone; panel "City influence (07.1)" lists the rule changes and band statistics). `node scripts/verify-city-influence.mjs` (own Vite server) — passes, 0 browser errors.
- **Result + checked data (target bands use the 100 % field, before → after):**
  1. *Influence 0 = original world:* all 9 chunk signatures (raw, height, water, network, blocks, parcels, buildings) identical to the world without influence; also after returning from 100 % to 0.
  2. *Fusion core w ≥ 0.65 (0.09 km²), Venice → Manhattan 100 %:* invader street share 0 → 92.5 %, road density 19.7 → 4.6 km/km² (Venice rules on dry plain land give a sparse lane network), mean parcel 354.5 → 239.7 m², mean frontage 16.9 → 9.8 m, parcel coverage 0.76 → 0.53, mean building height 57.6 → 17.1 m (max 79.2 → 30.5 m). Network: 148 base edges → 123 kept, 10 clipped, 15 dropped; 3 invader edges in; 11 cut ends, 3 connectors, 0 junctions, 0 remaining crossings. Target totals 18.47 → 16.72 km road, 82 → 66 blocks, 1705 → 1602 buildings.
  3. *Gradient:* band 0.35–0.65: road 17.1 → 10.5 km/km², parcel 357 → 440 m², height 67.6 → 36.8 m; band 0–0.35: parcel 359 → 323 m², frontage 16.6 → 15.4 m, height 72.6 → 63.5 m. At 50 %: only 5 base edges dropped / 3 clipped and no invader edge (w ≤ 0.5 rarely passes τ), core band parcels 311.5 m², height 33.4 m — the continuous rules move before the street switch.
  4. *Unaffected areas:* the 7 chunks other than source and target are bit-identical at 50 % and 100 % (both directions). Source and target terrain / water signatures unchanged. In the target's w = 0 band 98.9 % of parcels and 91.2 % of buildings are identical (see open issue 2). The source chunk changes only through the road seam on the shared edge (its ports 18 → 10, buildings 410 → 428).
  5. *Reproducible:* same parameters → identical signatures and fused-network signature after 0 → 100 % (cache path) and after a page reload with the URL parameters.
  6. *Reverse, Manhattan → Venice 100 %:* core band invader share 100 %, road 7.2 → 11.8 km/km², parcel 177 → 321 m², frontage 9.6 → 16.7 m, coverage 0.55 → 0.72, mean height 12.7 → 66.7 m (max 93.5 m); 15 + 5 invader edges in, 3 connectors; other 7 chunks identical.
- **Performance:** world load 31.6 s; changing strength rebuilds 2 chunk city layers in 9–14 s; fusion step 5 ms (invader network cached per target terrain + DNA).
- **Regression:** `verify-world-checkpoint` 7 / 7 against a local server (M06 checkpoint reproduced: all signatures match, including parcels and buildings through the changed generators).
- **Screenshots (seed 6201, W 128, Venice chunk_0_1 → Manhattan chunk_0_0, radius 384 m):**
  - Overall, 100 %, fusion zone on: ![Whole world with the fusion zone](../assets/screenshots/procedural-mini-world/07-1-fusion-overall-after.png)
  - Boundary close-up before (0 %) and after (100 %), same camera (`focus=-120,400,620`): ![Boundary before, strength 0](../assets/screenshots/procedural-mini-world/07-1-boundary-closeup-before.png) ![Boundary after, strength 100 %](../assets/screenshots/procedural-mini-world/07-1-boundary-closeup-after.png) Manhattan towers on frontage lots give way to low, small Venice-rule lots along new lanes; Venice quay buildings across the seam unchanged.
  - Influence debug, 100 %, top-down (`camera=top&focus=0,256,1500`): ![Ownership tint, heat in the target, invader streets red, tau limits white](../assets/screenshots/procedural-mini-world/07-1-influence-debug.png) Ownership: Chicago violet, Manhattan blue, Venice teal, Amsterdam pink, Lisbon green, Fez amber; heat fades at the guarded seams.
- **Confirmed:** influence 0 identical; morphology change measured in all three layers and in both directions; unaffected chunks bit-identical; reproducible; terrain, water, tunnels, seams untouched.
- **Open issues:** (1) Dropping base streets is not always matched by invader streets: Venice rules on dry land are sparse, so the core road density falls (19.7 → 4.6 km/km²) and at 50 % base streets disappear with no replacement; 0 junctions formed between the two systems in the forward run. (2) Block and parcel ids are order-based: where fusion removes blocks, later ids shift and their per-parcel random stream (occupancy, height jitter) changes — 8.8 % of buildings in the w = 0 band differ in height or occupancy though their parcels are identical. (3) waterfrontPreference only acts through the invader network; with little water in the zone it has no visible effect. (4) The seam guard keeps a W-wide strip of the target at the base rules even next to the source corner. (5) Thresholds (τ 0.35–0.65, connector 40 m / 15°, courtyard 0.5) and the strategy-level rule values are A, uncalibrated. (6) Only edge-adjacent invasion was run; corner (diagonal) targets are allowed by the code but untested. (7) The source chunk is rebuilt through the road seam (expected, but its city layer changes slightly).
- **Review status:** Pending review.
- **Next single task:** Review 07.1; then decide whether the street switch should keep base streets until an invader street covers the same area (no gaps), before any multi-source or larger-radius work.

### 07.1a — City Invasion stable generation (spatial ids, local random streams)

- **Date / Stage / Single question:** 2026-10-21 / T7, City Influence line (formal since this task) / After an invasion, do areas with w = 0 and unchanged upstream geometry keep exactly the same blocks, parcels and buildings (occupancy, height, type, footprint), instead of the 07.1 result where 8.8 % of w = 0 buildings changed?
- **Order dependencies found (legacy code):**
  - **Blocks:** `B${index}` / `F${index}` in flood-fill label order; removing one block shifts every later id.
  - **Network:** edge ids are array indices; the fused graph (07.1) and the road-seam rebuild renumber them. Blocks and parcels key their frontage on them and use them as a sort tie-break.
  - **Parcels:**
    - one jitter random stream through all frontage runs, consumed in graph edge order;
    - lots, the corner-lot union-find and nearest-lot ties follow piece order, which follows edge order;
    - ids are `${block.id}-P${k}`.
  - **Buildings:** the random stream (occupancy, height jitter) is keyed by the order-based parcel id; the height area factor divides by the chunk-wide largest parcel, which is not local.
- **Scheme (`options.identity = { worldSeed }`, opt-in; new `experiments/seed-terrain/StableIdentity.js`):**
  - **Block id:** `B` + a 64-bit hash of the canonical plan geometry: the 3-decimal world coordinates already stored, with the ring rotated to its smallest (x, z) vertex and holes sorted.
  - **Parcel id:** `${blockId}-P` + a hash of the parcel's own canonical geometry. Its `stableKey` (geometry only) keys the building stream, so an identical parcel keeps its building even if its parent block id changes.
  - **Collisions:** two distinct shapes with the same hash get a suffix ordered by their canonical strings, never by array order. 0 collisions in all runs.
  - **Frontage runs:** sorted canonically (block id + run end points + side). Jitter comes from one stream per run: `(worldSeed, 'parcel-run', DNA, run key)`.
  - **Buildings:** stream `(worldSeed, 'building', DNA, parcel stableKey)`; the area reference is the largest parcel of the same block (local).
  - **What counts as the same object:** the same coordinates under a different parent block are not assumed to be the same object; matching uses the full canonical shape.
  - **What still changes:** any geometric change gives a new key, so the object is regenerated (no stale building is kept). Network, terrain and tunnels are untouched.
- **Mode:** World Grid `idMode` `legacy` (default; the M06 checkpoint world) or `spatial` (`?ids=spatial`, GUI "Generation ids"); the city cache key carries the mode. The 07.1 fusion hooks are unchanged and combine with the identity option.
- **Stability check (`stabilityReport` in `CityInfluence.js`, page panel + `?stability=1` tiles):** each w = 0 parcel of the last unfused city (same id mode) is matched to the current city by geometry, never by array index. Classes:
  - `stable`: same building outcome.
  - `unstable` (defect): same parcel, same block, same roads, different outcome.
  - `unexplained` (defect): parcel replaced with block, roads and every w > 0 lot of the block unchanged.
  - Legal changes, reported separately:
    - `blockChanged`: same parcel, but its block changed shape;
    - `roadChanged`: block or frontage road geometry / class changed;
    - `siblingChanged`: the block straddles the fusion zone and one of its w > 0 lots was regenerated; lots of one block share boundaries and the block area reference;
    - `added`.
- **Changed files (working tree, nothing committed):**
  - New: `experiments/seed-terrain/StableIdentity.js`, `scripts/verify-city-influence-stable.mjs`, `experiments/world-grid/evidence/city-influence-stable.json`.
  - Changed: `BlockGenerator.js` (optional last `options` argument), `ParcelGenerator.js` and `BuildingGenerator.js` (identity branch in the existing `options`), `WorldGrid.js` (`idMode`, `cityKeyOf`, baseline city per chunk), `CityInfluence.js` (`stabilityReport`), `InfluenceView.js` (stability tiles), `main.js` (URL / GUI / panel / lab), `index.html` (legend).
- **Setup:** seeds 6201 / 6202 / 6203, W 128, terrain coordinated, roads joined. Venice set manually on chunk_0_1 invades Manhattan on chunk_0_0, radius 384 m, strength 0 / 25 / 50 / 100 %. Reverse run: Manhattan invades Venice at 100 %.
- **Legacy regression (no option = old output):**
  - `verify-blocks`, `verify-parcels` and `verify-buildings` (single chunk, generators without options) pass. Their evidence is identical except `testedAt`; evidence and screenshots restored.
  - `verify-world-checkpoint` 7 / 7: the M06 checkpoint is reproduced with all signatures.
  - World Grid legacy influence 0 = original on all 3 seeds.
  - Spatial mode leaves raw, height, water and network signatures of every chunk identical to legacy. Only blocks, parcels and buildings get new ids, streams and the block area reference.
- **Results, w = 0 zone of the target (base parcels):**

| Seed | Legacy 100 %: stable / unstable / sibling / block + road / added | Spatial 25 % | Spatial 50 % | Spatial 100 % |
| --- | --- | --- | --- | --- |
| 6201 | 1202 / **46** / 57 / 12 / 14 | 1309 stable, 8 sibling, 8 added | 1308, 9 sibling, 9 added | 1287, 15 block, 3 road, 12 sibling, 14 added |
| 6202 | 1179 / **82** / 6 / 0 / 0 | 1267 stable | 1267 stable | 1265, 2 sibling |
| 6203 | 628 / **465** / 164 / 8 / 5 | 1262, 3 sibling, 2 added | 1259, 4 block, 1 road, 1 sibling, 2 added | 1247, 13 block, 1 road, 4 sibling, 5 added |

  - Spatial ids: **0 unstable and 0 unexplained** in every seed and strength. At 100 % (6201) 97.7 % of the w = 0 parcels are stable; the rest are legal upstream changes on the zone edge.
  - Influence 0 (spatial) = the spatial original; back from 100 % to 0 restores it. The other 7 chunks are bit-identical at 25 / 50 / 100 %. A reload with the same URL reproduces the result.
  - Reverse, Manhattan invades Venice (Venice lots use jitter, so this tests the per-run streams):
    - 6201: 225 stable, 175 road-changed, 170 added, 0 defects.
    - 6202: 271 stable, 87 road-changed, 85 added, 0 defects.
    - 6203: uninformative; the Venice chunk has no parcels in its baseline (7 network edges).
- **Affected zone (w ≥ 0.65 band, spatial, 100 %):**
  - 6201: invader streets 0 → 92.5 %, mean parcel 354.5 → 224.4 m², mean height 61.9 → 16.6 m.
  - 6202: invader streets → 100 %, mean parcel 439.1 → 235.5 m², mean height 73.7 → 19.7 m.
  - 6203: invader streets → 100 %, 45 → 4 parcels, mean height 73.6 → 22.0 m.
  - Of the 525 / 513 / 386 baseline parcels with w > 0, 32 / 12 / 31 keep their outcome at 100 %.
- **Screenshots (seed 6201, spatial ids, Venice → Manhattan, radius 384 m):**
  - ![Original (influence 0) and fused (100 %) from the same camera](../assets/screenshots/procedural-mini-world/07-1a-original-vs-fused-compare.png)
  - ![w = 0 stability tiles, top-down: green stable, blue block reshaped, orange road changed, yellow sibling lot changed, pale added, red would be a defect (none)](../assets/screenshots/procedural-mini-world/07-1a-w0-stability-debug.png)
- **Performance:** world load 15.8–37.8 s; one strength change rebuilds 2 city layers in 3.0–10.8 s.
- **Confirmed:** the order-dependent sources are removed in spatial mode; w = 0 buildings on unchanged parcels, blocks and roads are identical on 3 seeds × 3 strengths and in the reverse direction; the legacy output and checkpoint are unchanged.
- **Open issues:**
  1. Spatial ids are opt-in. The default World Grid and the M06 checkpoint stay legacy, so the 07.1 instability persists there. Making spatial the default needs a new checkpoint version, and the checkpoint does not yet record the id mode.
  2. The block-level area reference changes heights against legacy: in the spatial original, Manhattan core mean height is 61.9 m against 57.6 m in legacy.
  3. Frontage runs are keyed by their end points. An edge that is clipped in the zone (or split by the road seam) gives new runs along its whole remaining length, so road-changed counts are large in the reverse run (6201: 175), even far from the zone.
  4. The sibling class allows w = 0 lots in blocks that straddle the zone to change. This is legal by construction, but it is not tested separately.
  5. Fragment ids (`F${index}`) stay order-based; nothing downstream uses them.
  6. The 6203 reverse run had no parcels to test.
- **Review status:** Pending review.
- **Next single task:** Review 07.1a; then decide whether spatial ids become the World Grid default (checkpoint v2 with the id mode recorded).

### G00 — Checkpoint before Procedural Growth

- **Date / Stage / Single question:** 2026-10-27 / G00, by user instruction / Are the static-world experiments safe before the world model changes?
- **Operations:** The uncommitted 07.1 / 07.1a work (City Influence code, verifiers, evidence, 6 screenshots, log entries) is committed as checkpoint `79687a0` on `experiment/terrain-seam`. New branch: `experiment/procedural-growing-world`. The working-tree deletion of `terrain-seam-overview.png` / `terrain-seam-topology.png` (origin unknown, see M06) is left unstaged. No reset, no rewrite. The single-chunk page `/experiments/seed-terrain/` and the World Grid `/experiments/world-grid/` are unchanged.
- **Review status:** Done (checkpoint only).

### G01 — Multi-Origin Procedural World Growth

- **Date / Stage / Single question:** 2026-10-27 / G01, by user instruction (teacher feedback) / Can six City DNAs each start from one independent core chunk and grow a map chunk by chunk from a terrain-first, seeded and reproducible growth frontier? The map size, the territories and the boundaries should come out of the process, not out of a fixed grid.
- **Why the change (Static Chunk Assembly → Procedural Growth):** In the 3 × 3 World Grid the world size, every chunk position, the neighbourhoods and every city boundary were fixed by the layout before any rule ran. They could only be stitched, never studied as results. Growth makes them outcomes of rules that can be tuned and reproduced: where a city can go, who reaches a cell first, and how large the map becomes.
- **Reused files or functions:**
  - **Single-chunk chain, unchanged:** 06.2 layer functions `generateRawLayer`, `generateTerrainLayer`, `generateNetworkLayer`, `generateUrbanLayer` (`WorldGrid.js`).
  - **Ids and seeds:** 07.1a spatial ids (`identity = { worldSeed }`); 06.2 `terrainSeedOf`; `hashParts`.
  - **City Match:** 02.6 `matchCity` / `computeMatchMetrics` give the terrain fit of all six DNAs per cell.
  - **Rendering:** `ChunkView`, `NetworkView`, `BuildingView`.
  - **Verifier pattern:** `verify-world-grid.mjs`.
- **Model:** see [Procedural Growth](./03-generative-system/procedural-growth.md). In short:
  - **Cells:** the map is a sparse integer grid with no fixed size.
  - **Landform:** from a world value-noise field (worldSeed + cell only).
  - **Cores:** each city in fixed order takes the best of 10 sampled sites at Chebyshev distance ≥ `coreMinDistance`.
  - **Scheduling:** a fair scheduler picks the city with the fewest chunks / rate.
  - **Scoring:** frontier cells are scored on real terrain probes. Score = weighted terrain fit, slope, roads toward the cell, water and DNA tendency, plus seeded jitter keyed by (worldSeed, city, cell, step). Cells with < 3 % buildable land are excluded.
  - **Contests:** a contested cell is reserved for a rival scoring > 0.05 higher.
  - **Parent:** the adjacent same-city chunk with the most ports toward the cell.
  - **Records:** immutable once created; the first occupant keeps a cell; no DNA fusion.
  - **Seams:** every shared edge is measured once (identity / geometry / hydrology / transport) and not corrected.
- **Record per chunk:** chunkId, cityId, originCityId, coreChunkId, parentChunkId, worldGridCoordinate, worldOrigin, generationIndex, growthStep, terrainSeed, landform, variation (0.35–0.65 by cell), growthReason (score, terms, jitter, options, contests, text), generationStatus (network → city → ready), suitability (fitScore, autoTopId, conflicts), ports per side, edge profiles (8 m), signatures.
- **Changed files:**
  - **New:** `experiments/growing-world/` (`growthConfig.js`, `WorldGrowthController.js`, `GrowthView.js`, `main.js`, `index.html`, `evidence/growing-world.json`), `scripts/verify-growing-world.mjs`, `docs/procedural-mini-world/03-generative-system/procedural-growth.md`.
  - **Changed:** `vite.config.js` (one build input `growingWorld`).
  - No existing generator was modified.
- **Parameters (9 public):** worldSeed; coreMinDistance 3; coreSpread 5; jitter 0.12; weights terrain 3 / slope 2 / roads 2 / water 1 / DNA 2. Run controls: steps, target chunk count. All weights and the six growth profiles are design hypotheses, uncalibrated. The first run used coreMinDistance 4 / coreSpread 7: cities did not meet within 48 chunks, so the defaults were tightened to 3 / 5 (first contact at 20–27 chunks on seeds 6201 / 4242 / 1234).
- **Entry point:** `/experiments/growing-world/` (`npm run dev`). Panel controls:
  - World seed; Generate six city cores; Grow one step; Grow multiple steps; Target chunk count + Grow to target; Stop.
  - Reset world; Save / Load growth state (browser storage); Export / Import state (JSON).
  - Show growth frontier; Show city ownership; Show seam conflicts; growth rules folder; click a chunk to inspect it.
  - URL: `?worldSeed=…&steps=N&target=N&frontier=1&seams=1&camera=top`.
- **Verification:** `node scripts/verify-growing-world.mjs` (Part A in Node, Part B in the browser with its own Vite server). Passes, 0 browser errors. Seeds 6201 / 1234 / 4242, 24 steps each in Part A.
  1. *Six cores:* exactly 6 chunks after initialisation, one per City ID, distinct cells, min Chebyshev distance 3 = parameter, on all seeds. Seed 6201 cores:
     - Venice (−3, −4) coast, fit 0.62
     - Manhattan (1, −3) plain, fit 0.93
     - Fez (−1, 3) coast, fit 1.0
     - Amsterdam (4, 2) coast, fit 0.53
     - Lisbon (4, −1) mountain, fit 0.32 (recorded as a suitability issue, City ID kept)
     - Chicago (−2, 0) plain, fit 0.80
  2. *One step = one chunk:* checked after every step; 0 stalls.
  3. *Traceable:* every chunk is edge-adjacent to a same-city parent with a lower generation index, and its parent chain ends at its own core (originCityId = core city).
  4. *No overlap:* unique chunk ids and cells; `place` throws on an occupied cell.
  5. *Free shape:* bounds after 30 chunks 10 × 9, 11 × 10, 9 × 14 cells (not 3 × 3); in the browser at 48 chunks x −6…6, y −5…3.
  6. *Reproducible:* a second controller with the same seed / parameters / steps serialises identically (timings excluded).
  7. *Seed variation:* the three seeds give different core layouts and growth histories.
  8. *Unchanged:* cores and the 14 chunks of step 8 are identical after 16 more steps (records), and the rendered content signatures (network, blocks, parcels, buildings) of cores and early chunks are unchanged at 48 chunks. A chunk regenerated alone from its cell + City ID matches its record, so content is order-independent.
  9. *Save / load:* 12 steps → JSON → restore → 12 steps equals 24 uninterrupted steps (Node). In the browser, the 16-chunk save loaded into a fresh page regenerates all 16 chunks with identical signatures (0 mismatches), and Grow one step continues at step 11 / 17 chunks.
  10. *Original generators:* every core and every grown chunk resolves to its own City DNA (`resolvedDNA = cityId`). `verify-city-dna.mjs` passes (72 / 72 runs, regression 36 / 36 identical; its re-rendered 06.1 screenshots and evidence were restored from Git).
- **Territories (seed 6201, 48 chunks, step 42):**
  - Chunks per city: Venice 7, Manhattan 9, Fez 6, Amsterdam 8, Lisbon 7, Chicago 11 (the scheduler follows the rates 0.8 / 1 / 0.7 / 0.9 / 0.8 / 1.2; no city monopolises).
  - 60 shared edges: 47 inside one city, 13 city boundaries (Manhattan | Chicago ×5, Venice | Chicago ×2, Manhattan | Lisbon ×3, Venice | Manhattan, Fez | Chicago, Fez | Amsterdam).
  - Contests in Part A: 21 / 2 / 22 (6201 / 1234 / 4242), each resolved by the margin rule; no chunk was overwritten.
- **Scale and performance (browser, seed 6201, headless Chrome):**
  - Times: six cores 23.2 s; +10 steps 32.1 s; 16 → 48 chunks 108.4 s; per chunk median 2.75 s, mean 3.15 s, max 6.35 s (placement + urban layer + render; the page yields a frame between chunks, and Stop ends a run after the current chunk); restoring 16 chunks 48.5 s.
  - JS heap 853 MB at 48 chunks (≈ 15–18 MB per rendered chunk, mostly geometry).
  - Content: 444.4 km roads, 46,813 buildings.
  - Node, data only (terrain + network, no urban layer): ≈ 0.8 s per placed chunk including terrain probes; the state JSON is ≈ 7 kB per chunk.
- **Screenshots (seed 6201, default parameters, real runtime, top view unless noted):**
  - Six cores (step 0): ![Six city cores](../assets/screenshots/procedural-mini-world/g01-six-cores-after.png)
  - Early growth, 16 chunks, frontier on (white dashed = contested): ![Early growth with frontier](../assets/screenshots/procedural-mini-world/g01-early-growth-after.png)
  - Large world, 48 chunks, frontier + seams: ![48-chunk world](../assets/screenshots/procedural-mini-world/g01-large-world-after.png)
  - Oblique debug, 48 chunks: ownership walls, seam lines (yellow = step, red = cliff, dashed = city boundary), height risers: ![Seam debug](../assets/screenshots/procedural-mini-world/g01-large-world-seams-debug.png)
- **Confirmed:** six independent cores with stable ids and seeds; one chunk per step from a frontier; full traceability; no overlap; no fixed map size; reproducible by seed; seed changes the layout; chunks never change after creation; save / load continues growth; the original single-chunk generators and the six DNAs are unchanged. City identity (ownership, DNA per chunk) and map geometry (seams) are verified separately.
- **Open issues (reported, not hidden):**
  1. **Geometry:**
     - Seed 6201, 48 chunks: 0 of 60 shared edges are continuous (≤ 2 m); 34 are steps (≤ 30 m) and 26 are cliffs.
     - Plain | mountain boundaries reach Δh 270–297 m (Manhattan | Lisbon).
     - The Terrain Seam system (06.3a-R2) is not applied to grown chunks; independent chunks share only the world frame and the height datum.
  2. **Hydrology:** 18 of 60 edges have wet / dry mismatches (sea and lakes end at chunk edges).
  3. **Transport:** 212 unpaired road / canal ports; no cross-chunk road joining in G01.
  4. **Empty Amsterdam chunks:** 5 of 8 Amsterdam chunks (seed 6201) generate 0 km of road and 0 buildings on coast cells (fit 0.53). The 02.6 fit score does not predict generator output; growth still extends into such cells.
  5. **Suitability issues kept as specified:** 6 on seed 6201. Examples: the Lisbon core on a mountain (fit 0.32); inherited Venice on a river valley (0.25); Amsterdam on a river valley (0.18).
  6. **Performance:** generation is synchronous per chunk (2–6 s UI pause per chunk); memory grows linearly (853 MB at 48 chunks), and no level of detail or unloading exists.
  7. **Rendering:**
     - Tunnel excavation is not cut in grown chunks (tunnels stay in the network data).
     - Port / portal markers are hidden because they are screen-sized.
  8. **Calibration:** the landform field and all growth weights and profiles are design hypotheses, not calibrated against real urban growth.
- **Review status:** Pending review.
- **Next single task (proposal G02):** seam-aware growth. When a chunk is placed, correct only the new chunk's transition band toward its already generated neighbours, so that existing chunks stay unchanged. This reuses the 06.3a-R2 band-only correction one-sidedly, and edges that cannot be joined are still reported. Measure how many edges become continuous on the same three seeds. Alternatives for the review: a generator-output check in the score (avoid cells where the DNA produces no network), or chunk unloading / level of detail for worlds above 50 chunks.

### G00-R — A City of Cities: research compass and generative framework

- **Date / Stage / Single question:** 2026-10-28 / framing task between G01 and G01-R, by user instruction / Can the project's direction be restated as one research framework (question, theory, system levels, hypotheses, experiments, roadmap) that matches the code as it actually is?
- **Checked state before writing:**
  - Branch `experiment/procedural-growing-world`; last commit `79687a0` (G00 checkpoint).
  - G01 (`experiments/growing-world/`, verifier, 4 screenshots, docs) is implemented and verified, but **uncommitted and pending review**. No task in the project is accepted yet.
  - The World Grid, Terrain Seam and City Influence code is unchanged since `79687a0`.
- **Outputs:**
  - New [A-City-of-Cities-Research-Compass.md](./A-City-of-Cities-Research-Compass.md): title, question, theory (Urban Autonomy, Emergent Urban Form, Urban Coexistence), design argument, old vs new logic, World / City / Chunk diagram, Morphology DNA mapped to existing rule tables, Growth DNA hypotheses for six cities, growth architecture and step flow, territory / encounter state model, H1–H3 with metric availability, Experiments A–C, minimum demonstration (+10 / 30 / 60 chunks), G00–G05 roadmap with real status, reuse and missing lists, limitations, next task, rule conflicts.
  - Updated: compass §1 (framing update, current single task), §2 (pointer to the new question; original kept as history), §5 (G00–G05 roadmap; the 2026-10-27 table kept as superseded); [README](./README.md); [Procedural Growth](./03-generative-system/procedural-growth.md); [Project Foundation](./01-foundation/project-foundation.md); [NEXT_SESSION](./NEXT_SESSION.md); [Experiment Index](./EXPERIMENT-INDEX.md).
- **References:** only the bibliographic details were checked (publisher and library listings) for Ungers, Koolhaas et al., *The City in the City* (2013 critical edition, Lars Müller) and Batty, *Cities and Complexity* (MIT Press, 2005). Both are used as conceptual references only, with no quotations. The difference to the Berlin manifesto (shrinking city, selective retention vs generation and expansion) is stated in the compass.
- **Rule conflicts (proposed, not applied):** AGENTS.md source-of-truth line; "join or blend" in AGENTS.md and compass §3 item 4; ≤ 10 public parameters vs per-city Growth DNA tables; two sources per city vs unsourced Growth DNA. See compass §15.
- **Not done (by scope):** no code change, no generator change, no UI, no deployment, no new screenshots (text-only task).
- **Verification:** `node scripts/verify-markdown-links.mjs` passes. All 3 Mermaid diagrams render without error with Mermaid 10.9.1 in headless Chrome (scratch check, no dependency installed). Display inside the Obsidian app was not opened in this task (**Pending verification** in Obsidian).
- **Review status:** Pending review.
- **Next single task:** G01-R (Research Compass §14), after the G01 review.

### G01-MO — Multi-Origin Initialization (A City of Cities, roadmap G01)

- **Date / Stage / Single question:** 2026-10-28 / G01, by user instruction / Can six reproducible, independent city core chunks be created in one shared, unbounded world frame, each placed by the world seed and an explainable origin suitability evaluation, and each generated by the unchanged single-chunk chain with its own City DNA, with no growth?
- **Preflight:**
  - G00 is done (checkpoint `79687a0`).
  - The earlier uncommitted work (growth prototype, entry G01; research compass, entry G00-R) was committed as checkpoint `c3e2e5f` before this task's docs were edited.
  - Branch: `experiment/procedural-growing-world`.
  - The single-chunk entry `/experiments/seed-terrain/` is unchanged.
- **Note:** [A-City-of-Cities/G01-Multi-Origin-Initialization.md](./A-City-of-Cities/G01-Multi-Origin-Initialization.md): architecture, seed rules, placement logic, core table, tests, screenshots, limitations, G02 suggestions.
- **Implementation:** new isolated experiment `experiments/city-of-cities/`:
  - `WorldContext.js`: world seed, cell ↔ world coordinates, on-demand terrain probes, city / chunk / occupancy registries, read-only `frontierOf`, `dependenciesOf`, versioned World State with `growth.generation = 0`.
  - `OriginPlacement.js`: per-city keyed sites, terrain probes, hard rejections, five-term suitability, weighted reproducible choice, data-derived claim order, minimum distance, explicit failures.
  - `originConfig.js`: 4 public parameters; origin profiles (A); seed hierarchy worldSeed → citySeed → chunk urbanSeed; Morphology DNA read from the 07.1 `RULES`; basic Growth DNA.
  - `OriginView.js`, `main.js`, `index.html`: UI.
  - Verifier: `scripts/verify-city-of-cities.mjs`.
  - Changed: `vite.config.js` (build inputs).
  - No generator changed: the urban seed reaches parcels and buildings through the existing optional 07.1a `identity` argument.
- **Parameters:** worldSeed; minOriginDistance 3 chunks; searchRadius 6 chunks; selectionSharpness 4. Profiles and weights are design hypotheses (A).
- **Results (seeds 6201 / 1234 / 4242):**
  - 6 origins each, 0 placement failures, minimum distance 3.
  - 41 / 38 / 36 terrain probes, placement 3.4–3.8 s.
  - Rejected sites: 33 / 13 / 11 (mountain incompatible at screen; 02.6 `noWater`); distance-blocked sites: 3 / 5 / 5.
  - Seed 6201 cores (cell, suitability):

    | City | Cell | Landform | Suitability |
    | --- | --- | --- | --- |
    | Amsterdam | (0, 3) | coast | 0.68 |
    | Fez | (−1, −3) | plain | 0.74 |
    | Lisbon | (5, 0) | coast | 0.80 |
    | Chicago | (4, −4) | plain | 0.97 |
    | Venice | (0, 6) | coast | 0.79 |
    | Manhattan | (−2, 0) | plain | 0.99, 4th weighted site; 3 blocked by Fez and Chicago |

  - Every core resolves to its own DNA. Seed 6201 roads 5.1–18.4 km, buildings 325–2021 per core.
- **Verification:** `node scripts/verify-city-of-cities.mjs` passes, 0 browser errors.
  - Identity: six cores, correct and distinct ids, seeds and cells.
  - Determinism: repeat, reversed input order, reversed generation order, Regenerate in the page.
  - Visibility toggles rebuild nothing.
  - Explainable scores (stored score = weighted mean of stored terms, re-evaluation equal).
  - Non-zero origin regression: same terrain, network (0 m deviation), blocks, parcels, buildings at origin 0 and at (−2048, 0).
  - Save / load: Node JSON round trip; browser Save → reload → Load, 0 mismatches.
  - `verify-city-dna` 36 / 36 identical (06.1 artifacts restored from Git afterwards).
- **First-run finding fixed:** claim-order ties were broken by cityId, so Venice always claimed last. They are now broken by hash(worldSeed, cityId), and the order differs per seed.
- **Performance (headless Chrome, seed 6201):** placement 3.36 s; first city rendered 6.62 s; all six cores 25.2 s (per core 1.9–5.7 s data, 0.10–0.18 s render); heap 209 MB; restore 21.5 s.
- **Screenshots (seed 6201, default parameters):**
  - ![Six origins](../assets/screenshots/procedural-mini-world/g01-origins-overview-after.png)
  - ![ID and coordinate debug](../assets/screenshots/procedural-mini-world/g01-origins-ids-debug.png)
  - ![Manhattan core close-up](../assets/screenshots/procedural-mini-world/g01-origins-city-closeup-after.png)
  - ![Origin suitability, Manhattan](../assets/screenshots/procedural-mini-world/g01-origins-suitability-debug.png)
  - ![Regenerate comparison](../assets/screenshots/procedural-mini-world/g01-origins-regenerate-compare.png)
- **Open issues:**
  1. Seed 1234 Amsterdam core: suitability 0.71, but 0 km road and 0 buildings. The score does not predict generator output.
  2. Plain sites saturate (Manhattan's qualified sites all score 0.987), so the weighted choice among them is uniform.
  3. The screen rejects a cell by its coarse landform only.
  4. The sequential claim leaves later cities fewer sites.
  5. Network signatures differ between Node and Chrome in 3 / 6 chunks (`axisDeg` at ≤ 7e-16 relative; geometry identical), so cross-runtime restore reports them.
  6. Growth DNA still lacks three fields.
- **Review status:** Pending review.
- **Next single task:** after review, G02 Rule-Based Growth on `WorldContext` (suggestions in the note §10). Stop here.

### G02 — Procedural Urban Growth (in progress: blocked by a G01 placement defect on seed 6202)

- **Date / Stage / Single question:** 2026-10-28 / G02, by user instruction / Can the six cities grow chunk by chunk from their own growth frontiers, with explainable suitability, a fair seeded scheduler and real chunk generation, reproducibly and with save / load continuation?
- **Status:** **Implemented, partially verified, stopped.**
  - Required seeds: 6201 / 6202 / 6203.
  - Seed **6202 cannot initialise six cities** with the G01 rules. Per the task rule, G02 stopped at this point and waits for a decision on G01.
  - Browser verification, screenshots and the G02 Obsidian note are **Pending**.
- **G01 defect found (not patched):**
  - On seed 6202 Amsterdam gets a placement failure: all 8 probed sites are dry plains rejected by `noWater`.
  - The G01 screen ranks sites only by landform compatibility. For Amsterdam, plain and coast both rate 0.9, so wet coast / river-valley cells are never probed.
  - The failure message's suggestion is also wrong: searchRadius 8 still fails (checked).
  - A fix (make the screen water-aware for water-required cities) would change G01 origins on other seeds, so it needs a review decision.
- **Implementation (uncommitted), in `experiments/city-of-cities/`:**
  - `growthDNA.js`: 5 public growth weights; six Growth DNA profiles (A); rule constants.
  - `GrowthEvaluation.js`: terrain, water, infrastructure and urban groups from real probes; flood risk marked unavailable; distance to water beyond the cell falls back to wet neighbour landforms (flagged).
  - `WorldGrowthController.js`: N / S / E / W frontier, merged candidates and parent rule, city bid = rate × best score / (1 + grown) × seeded ±10 %, weighted seeded choice, deterministic occupation ruling, stalled state, conflict records, history events.
  - `GrowthOverlay.js`: frontier and history overlays.
  - `WorldContext.js` extended: probe slope / water / edge inputs, ports and edge profiles per generated chunk, `addGrowthChunk`, World State schema v2 (v1 still loads).
  - `main.js` / `index.html`: Grow one / multiple (cap 30), Stop, Reset to origins, frontier / territory / history layers, chunk inspection.
  - Verifier: `scripts/verify-city-growth.mjs`.
  - No generator changed.
- **Part A results (Node, seeds 6201 and 6203; stages A–D all passed):**
  - Exactly one chunk per step; no overlap; every chunk traces to its core; each city territory 4-connected; generation = parent + 1.
  - Every growth chunk generated by the full chain with its own DNA.
  - 10-step twin run identical; save at step 5 → load → regenerate → continue to 10 identical to uninterrupted growth; cores and first five growth chunks unchanged at step 30; the two seeds give different histories.
  - The static scan finds no call path into the World Grid class, seams or City Invasion.
  - 30 steps, 36 chunks on both seeds, no stall, 0 contested cells.
  - Chunks per city (Amsterdam / Chicago / Fez / Lisbon / Manhattan / Venice): 6201: 5 / 8 / 4 / 6 / 8 / 5; 6203: 5 / 8 / 5 / 6 / 8 / 4.
  - Shared edges: 33 (6201) and 32 (6203), each with 1 city boundary; geometry 13 / 16 steps and 20 / 16 cliffs, 0 continuous; water discontinuous on 17 / 14; unpaired road ports 127 / 101.
  - Per-step time median 2.3 s (6201) and 3.0 s (6203), max 6.4 / 7.6 s; 30 steps + checks 4.2–4.6 min per seed.
- **Open issues (seen so far):**
  1. The G01 placement defect above blocks seed 6202.
  2. City chunk counts are almost identical across seeds: the bid's 1 / (1 + grown) term dominates, so the growth rate sets near-fixed quotas.
  3. Empty chunks: Amsterdam growth chunks (and the 6203 Amsterdam core) generate 0 buildings.
  4. 6203 Venice ends with 0 eligible candidates (mountain and `noWater` all around).
  5. Seams are recorded, not repaired.
  6. Jitter can push a score slightly above 1.
- **Review status:** Pending; G02 is not complete.
- **Next single task:** decide the G01 fix (water-aware origin screen) or a replacement seed for 6202; then run the browser stage and screenshots and write the G02 note.

### G01-FIX — Origin placement v2 (water-aware screen, waterfront check, bounded expansion, atomic failure)

- **Date / Stage / Single question:** 2026-10-28 / G01 fix, by user instruction (option 1 after entry G02) / Can seed 6202 initialise six cities by fixing only the origin screen for water-required cities, verifying real water, waterfront access and buildable land, without changing terrain, City DNA or growth rules?
- **Changed files:**
  - `experiments/city-of-cities/OriginPlacement.js`: water-aware screen, waterfront rejection, failure categories, bounded expansion rounds, `placementVersion`.
  - `originConfig.js`: `waterfrontMin` 0.005, `expansionStep` 2, `maxExpansions` 2, `PLACEMENT_VERSION` 2.
  - `WorldContext.js`: `waterfrontBuildable` probe field; atomic initialise; placement version in the saved state.
  - `scripts/verify-city-of-cities.mjs`: seeds 6201 / 6202 / 6203, forced-failure test, legacy-state test.
  - Legacy copy `experiments/city-of-cities/evidence/legacy/world-6201-g01-state.placement-v1.json`.
- **Calibration:** a 12 m waterfront band was tried first and rejected all Venice sites on 6201 / 4242. Measuring 46 wet cells gave 32 m and 0.5 %.
- **Before → after:**
  - 6202: Amsterdam failure → 6 origins.
  - 6201 and 4242: unchanged.
  - 6203: 3 origins moved.
  - 1234: 3 origins moved.
  - Details: [G01 note §11](./A-City-of-Cities/G01-Multi-Origin-Initialization.md) and `evidence/placement-v1-v2-compare.json`.
- **Verification:** G01 verifier passes on 6201 / 6202 / 6203 (Node + browser):
  - forced failure classified, 0 cities registered;
  - pre-fix saved state loads unchanged;
  - `verify-city-dna` 36 / 36 identical (06.1 artifacts restored from Git afterwards).
- **Review status:** Pending review.

### G02-V — Procedural Urban Growth, verification completed (seeds 6201 / 6202 / 6203)

- **Date / Stage / Single question:** 2026-10-28 / G02 / Does the G02 growth (entry G02) pass stages A–D on the three required seeds after G01-FIX, in Node and in the browser, with reproducible history, persistence and real chunk generation?
- **Code:** unchanged since entry G02. No growth rule was changed; G02 results change only through the new origins on 6202 / 6203.
- **Note:** [A-City-of-Cities/G02-Procedural-Urban-Growth.md](./A-City-of-Cities/G02-Procedural-Urban-Growth.md): algorithm, Growth DNA, suitability parameters, scheduler, seeds, history, results, screenshots, limitations.
- **Results:** `node scripts/verify-city-growth.mjs` passed: Part A in Node (824 s), Part B in the browser, 0 errors.
  - All stages A (6 origins) / B (1 step) / C (10 steps) / D (30 steps) pass on all three seeds, with invariants after every step: no overlap, traceable to the core, 4-connected territory, generation = parent + 1.
  - Determinism and persistence: 10-step twin identical; save at 5 → load → continue = uninterrupted; earlier chunks unchanged; the three histories differ.
  - The browser history equals Node on every seed. Save at 30 → reload → load (0 mismatches) → step 31 equal to the uninterrupted step.
  - Static scan: no World Grid class, seam or City Invasion calls.
- **Chunks per city at step 30 (Venice / Manhattan / Fez / Amsterdam / Lisbon / Chicago):**
  - 6201: 5 / 8 / 4 / 5 / 6 / 8
  - 6202: 5 / 8 / 5 / 6 / 4 / 8
  - 6203: 4 / 8 / 5 / 6 / 5 / 8
  - No stall. 3 contested cells, all on 6202.
- **Performance:**
  - Node: step median 2.3–3.7 s, max 7.6 s.
  - Browser: steps 11–30 53–64 s; heap 556–673 MB at 36 chunks; restore of 36 chunks 96 s.
- **Screenshots:**
  - ![Origins](../assets/screenshots/procedural-mini-world/g02-growth-origins-after.png)
  - ![Frontier debug](../assets/screenshots/procedural-mini-world/g02-growth-frontier-debug.png)
  - ![Step 1](../assets/screenshots/procedural-mini-world/g02-growth-step1-after.png)
  - ![Step 10](../assets/screenshots/procedural-mini-world/g02-growth-step10-after.png)
  - ![Step 30](../assets/screenshots/procedural-mini-world/g02-growth-step30-after.png)
  - ![Growth chunk close-up](../assets/screenshots/procedural-mini-world/g02-growth-chunk-closeup-after.png)
  - ![Seed comparison](../assets/screenshots/procedural-mini-world/g02-growth-seed-compare.png)
- **Open issues:**
  1. Near-fixed quotas from the bid's 1 / (1 + grown) term.
  2. Empty Amsterdam chunks (6201: 2; 6203: core + 2).
  3. Venice trapped on 6203 (0 eligible).
  4. Seams: 0 continuous edges, 94–127 unpaired road ports.
  5. Few city boundaries (0–4).
  6. Jitter can push a score above 1.
  7. Synchronous generation, memory without unloading.
- **Review status:** Pending review.
- **Next single task:** spatial review of G02 (seed sheet), then a decision on the scheduler quota effect and a generator viability check before G03.

### PRESENTATION-01 — Class film "A City of Cities"

- **Date / Stage / Single question:** 2026-10-28 / presentation, by user instruction; G-stage development paused / Can a 60–80 s research film be produced from the real program output, showing terrain → city chain → six origins → procedural growth, without new generation features?
- **Preflight:** checkpoint commit `91efb1e` (G02 + G01-FIX) before starting. All film work is in the new folder `presentation/city-of-cities/`; `experiments/`, `scripts/` and `docs/` were not modified by it.
- **Method:**
  - `index.html` + `film.js` build the real world in Chrome: seed 6201, G01 origins, 30 steps of the verified `WorldGrowthController`, the unchanged chunk chain.
  - Frames are rendered deterministically from a timeline (orthographic axonometric camera, 2D typography).
  - Encoding is H.264 in the page (WebCodecs `avc1.640028`, 8 Mbit/s) with mp4-muxer 5.1.3 from a pinned CDN URL. **FFmpeg is not installed**, and nothing was installed.
  - `capture.mjs` (Playwright) checks that the film's growth history equals the G02 verifier record (30 / 30 steps), saves the stills, poster and MP4, and verifies the MP4 by decoding and playing it in Chrome.
- **Result:** `presentation/city-of-cities/A-City-of-Cities.mp4`: 75.0 s, 1920 × 1080, 16:9, 30 fps, 2,250 frames, H.264 High, 73.9 MB, no sound (git-ignored).
  - Poster: `poster.png`.
  - Storyboard: `storyboard.md` + 16 rendered stills + 10 frames decoded from the MP4.
  - Settings: `capture-config.json`.
  - Render on an RTX 4060 (ANGLE / D3D11): world build ≈ 105 s, encode ≈ 15 s.
- **Scenes:**
  - Title (0–4 s)
  - S01 terrain of c_5_0 (4–12 s)
  - S02 six pipeline stages on the same chunk (12–28 s)
  - S03 six origins + six-panel comparison (28–42 s)
  - S04 growth steps 0–30 on a fixed camera (42–62 s)
  - S05 close-up → whole world + final title, marked "Procedural Growth Prototype" (62–75 s)
- **Honesty notes:** no invented steps or geometry. A new chunk's rise animation is an animation of the real chunk. The parcels stage shows interior land without lots in a presentation-only grey instead of the debug magenta, and says so on screen. Seams, empty Amsterdam chunks and the yellow "partial" block are shown as generated.
- **Review status:** Done (film delivered); presentation folder uncommitted.

### G03a — Urban Territory & Spatial Relationships

- **Date / Stage / Single question:** 2026-10-28 / G03 (first part), by user instruction / Can the multi-city growth of G02 be read as organised space, using a data layer that does not change growth? The layer records territories, non-urban space (evaluated, ecologically constrained, unexplored), boundaries and measurable city relationships.
- **Preflight:**
  - G01-FIX and G02 are verified on record (`city-origins.json`, `city-growth.json`; commit `91efb1e`).
  - Venice / Amsterdam placement fixed; six cores stable; one chunk per step; reproducible; save / load / continue exact.
  - No blocking issue.
- **Note:** [A-City-of-Cities/G03a-Urban-Territory.md](./A-City-of-Cities/G03a-Urban-Territory.md).
- **Changed files:**
  - **New:** `experiments/city-of-cities/TerritoryModel.js` (spatial states, territories, boundaries, adjacencies, relationship graph, metrics, snapshot / restore), `TerritoryView.js` (five overlays), `scripts/verify-city-territory.mjs`, evidence `city-territory.json` and `world-6201-g03a-step30-territory.json`.
  - **Changed:** `WorldContext.generateChunk` (additive: `outputs.areas` = building footprint and parcel m²); `main.js` / `index.html` (Territory folder, three panel rows; the analysis follows every growth step and is saved with the World State).
  - No terrain, growth, placement or city-generation rule changed.
- **Constraint rules (A, from 243 probed cells):** steepTerrain (mean land slope ≥ 18°), unbuildable (< 5 %), waterBody (≥ 50 % water). Only steepTerrain fires on the test seeds. No protection policy exists (0 protected cells).
- **Verification:** `node scripts/verify-city-territory.mjs` passed (Node 1,337 s on 6201 / 6202 / 6203; browser on 6201; 0 errors).
  - **After every step 0–30:** City IDs unchanged; territories = occupancy; areas = generated outputs; every boundary segment and frontier flag re-derived independently; ecological cells only where a rule holds, never unexplored; adjacencies = brute-force edge scan; adjacency never claimed as a connection.
  - **Run level:** incremental = replay; same seed twice identical; save at 10 → load (analysis reproduced) → continue to 30 = uninterrupted; G02 history unchanged; no World Grid / City Invasion call path.
  - **Browser:** reproduces the Node analysis; Save → reload → Load exact.
- **Results at step 30 (6201 / 6202 / 6203):**
  - 36 chunks each; chunk coverage 37.75 km²; built footprint 5.40 / 7.13 / 5.85 km² (14–19 % of coverage).
  - Ecological cells 21 / 19 / 12.
  - Inter-city shared edges 1 / 4 / 0 (pairs 1 / 3 / 0); corner contacts 2 / 2 / 1. All contact edges are steps or cliffs; aligned ports on 2 edges, roads not joined.
  - 6203: Venice stopped (no eligible frontier: noWater ×4, mountain ×5).
  - Urban chunks on constrained terrain: 1 / 1 / 0.
  - Analysis cost: 154–223 ms per step (mean).
- **Screenshots (seed 6201):**
  - ![Origins](../assets/screenshots/procedural-mini-world/g03a-territory-origins.png)
  - ![Step 10](../assets/screenshots/procedural-mini-world/g03a-territory-step10.png)
  - ![Step 30](../assets/screenshots/procedural-mini-world/g03a-territory-step30.png)
  - ![Frontier and constraints](../assets/screenshots/procedural-mini-world/g03a-frontier-constraints-debug.png)
  - ![Boundary close-up](../assets/screenshots/procedural-mini-world/g03a-boundary-closeup.png)
  - ![Relationships](../assets/screenshots/procedural-mini-world/g03a-city-relationships.png)
- **Open issues:**
  1. Constraint rules coincide with mountains.
  2. Barrier evidence is a straight line, not route proof; `unknown` is common.
  3. The evaluated set depends on which cells the algorithms probed (it is saved).
  4. Few adjacencies, all on stepped or cliff edges.
  5. Growth may urbanise constrained terrain (reported, not prevented).
  6. Chunk-level analysis only.
- **Review status:** Pending review.
- **Next single task (proposal):** G03b encounter zones (shared frontier cells and contests over time), data only; see the note §10.

### DOC-06 — Teacher-facing entry: exercises, commits, research path, AI feedback

- **Date / Stage / Single question:** 2026-10-28 / documentation only (no stage change), by user instruction / Can a teacher find every main exercise with its link, record, and real commit, see where work is happening now, follow why each exercise led to the next, and read AI feedback on every part of the project, without the GitHub entry becoming long?
- **Checked before writing:** branch `experiment/procedural-growing-world`; `main` and `origin/main` at `1f63e6f`; `79687a0`, `c3e2e5f`, `69b3a1f`, `91efb1e` exist only locally (`git branch -r --contains` empty; GitHub commit pages 404), `4d2c3b6` and earlier return 200. Public URLs: `/experiments/seed-terrain/` and `/experiments/world-grid/` serve their pages; `/experiments/growing-world/` and `/experiments/city-of-cities/` fall back to the hub (not deployed). All 79 screenshots in `docs/assets/screenshots/procedural-mini-world/` were already referenced; none moved. Files & Notes globs `docs/**/*.md`, so no `site.js` change was needed.
- **Changed files (working tree, uncommitted):**
  - Root `README.md`: rewritten as a short entry: question, Current Work (stage, branch, code, uncommitted items, review queue), one representative image with conditions, Exercises table (7 rows, open link or local path, study record, commit), learning route, record links, short run section. Midterm-era detail stays in the knowledge base.
  - [README.md](./README.md): new §4 Research Path (two Mermaid diagrams with reason labels, transition table separating chronology, dependency and motivation); status table completed (06.3b–06.3c, 07.1 / 07.1a, M06, PRESENTATION-01) and reordered; stage dashboard City Influence node updated; §11 marked as the historical midterm state.
  - [EXPERIMENT-INDEX.md](./EXPERIMENT-INDEX.md): rows for 06.3b, 06.3a-R, 06.3a-R2, 06.3c, 07.1, 07.1a, PRESENTATION-01, M03–M06, DOC-06; growth rows in chronological order; new Commit map.
  - New [PROJECT-FEEDBACK.md](./PROJECT-FEEDBACK.md): AI feedback per area with Confirmed / Inference / Next check / Pending tags.
  - Navigation tables and short study-notebook summaries with one captioned screenshot each: [System Architecture](./03-generative-system/system-architecture.md), [World Grid & Seam](./03-generative-system/world-grid-and-seam.md) (+ later seam work section), [City Influence & Fusion](./03-generative-system/city-influence.md) (status corrected from "Proposed"; original plan kept as historical), [Procedural Growth](./03-generative-system/procedural-growth.md), [G01](./A-City-of-Cities/G01-Multi-Origin-Initialization.md), [G02](./A-City-of-Cities/G02-Procedural-Urban-Growth.md), [G03a](./A-City-of-Cities/G03a-Urban-Territory.md).
  - [docs/README.md](../README.md): one pointer line.
- **Not changed:** code, generators, `site.js`, `.obsidian/`, `sources/`, earlier log entries, screenshots. No commit, push, or deploy.
- **Screenshots:** none new (text-only task); existing images reused with captions.
- **Verification:** `node scripts/verify-markdown-links.mjs` passes (86 files, no broken local link or image). New in-page anchors (`#exercises`, `#commit-map`, `#7-evidence-gallery`, `#later-seam-work-063b063c`) checked against their headings by hand; the link script does not check anchors. All 5 Mermaid blocks of [README.md](./README.md) render with Mermaid 10.9.1 in headless Chrome (scratch check, nothing installed). No CJK or full-width characters in the changed files. Commit links: pushed commits return 200, local ones are not linked. Display in the Obsidian app and on the site's Files & Notes page was not opened (**Pending verification**); no build was run because no code or site index changed.
- **Review status:** Pending review.
- **Next single task:** unchanged (compass §1): review G03a, G02, G01-FIX.

### G02b — Morphological Continuity & Urban Growth (minimum viable experiment)

- **Date / Stage / Single question:** 2026-10-28 / G02 (second part), by user instruction / Does a grown chunk continue its city's structure (roads, blocks, density gradient) or only carry the City ID? Can road-first growth make it continue?
- **Preflight:**
  - G02 is verified (entries G02, G02-V).
  - The risk was confirmed in the code: the grid strategy draws new phases per chunk, and buildings draw a new height centre per chunk.
  - The working tree held uncommitted documentation from DOC-06 and G03a; it was left untouched.
- **Note:** [A-City-of-Cities/G02b-Morphological-Growth.md](./A-City-of-Cities/G02b-Morphological-Growth.md).
- **Changed files:**
  - **New:** `experiments/city-of-cities/MorphologicalGrowth.js`, `MorphView.js`, `scripts/verify-morph-growth.mjs`, evidence `morph-growth.json`.
  - **Optional inputs (default path unchanged, verified):** `NetworkGenerator` `options.growth` (grid anchor, entry gates) + grid anchor metadata; `BuildingGenerator` `options.centre`.
  - **Data layer:** `WorldContext` growth-context path (stored in the chunk parameters), port ids, road graph, boundary blocks, morphology metrics.
  - **Page:** `main.js` / `index.html` G02b folder.
- **Rules:** road-first fronts from real ports; entry check 3 m (A); joins by identity at ≤ 0.5 m; city height centre inherited.
- **Results (seed 6201):**
  - **Backward compatibility:** six G01 cores identical; G02 steps 1–5 identical.
  - **Chicago:** road-first growth refused with measured reasons (river valley 33–46 m above the road ends, mountain, two slope barriers); no chunk created.
  - **Manhattan (grid):**
    - B east 4 / 4 joins, C south 13 / 13 joins, all at 0 m position error; height steps ≤ 2.41 m;
    - grid phase error 0 m; road graph 1 component, 55.3 km, 100 % reachable;
    - core unchanged;
    - independent regeneration of the same cells aligns 0 of 5 and 0 of 13 parent roads.
  - **Morphology:** grid quantities identical across the boundaries (flat plain); mean height 63.6 → 39.1 / 38.5 m (inherited centre gradient instead of one downtown per chunk).
  - **Fez (organic):** 2 growth steps, 1 / 1 joins each, road graph 1 component (19.1 km). Independent regeneration happens to align as well on these flat edges (stated).
  - **Stability:** twin identical; save → load → joins recomputed identically → continue = uninterrupted; the browser reproduces Node; 0 errors.
- **Verification:** `node scripts/verify-morph-growth.mjs` passed. The first full run crashed with a native segmentation fault (exit 139) while holding several worlds in memory; the verifier now releases them, and both parts passed on rerun.
- **Screenshots:**
  - ![No borders](../assets/screenshots/procedural-mini-world/g02b-manhattan-no-borders.png)
  - ![First growth](../assets/screenshots/procedural-mini-world/g02b-manhattan-first-growth.png)
  - ![Metrics](../assets/screenshots/procedural-mini-world/g02b-metrics-comparison.png)
  - More in the note §6.
- **Open issues:**
  1. Chicago cannot grow on seed 6201.
  2. One unjoined Manhattan road end (> 3 m).
  3. Height steps at the joins (seams not repaired).
  4. Parcel frontage traceability is weak in B.
  5. The Fez evidence does not prove the necessity of inheritance.
  6. Water cities not implemented (interface recorded).
  7. Road-first growth not yet used by the multi-city scheduler.
- **Review status:** Pending review.
- **Next single task (proposal):** G02c, road-first growth as an option of the multi-city scheduler, then G03a re-analysis.

### G03b — Urban Encounter & Morphological Negotiation (Chicago × Fez minimum experiment)

- **Date / Stage / Single question:** 2026-10-28 / G03 (second part), by user instruction / When two growing cities meet, can the encounter be detected, both boundaries read, and the shared edge resolved by connection, separation or a pending plan, changing only the new chunk?
- **Preflight:**
  - Verified upstream: G02b record (Manhattan joins 4 + 13, graph 1 component; Fez 1 + 1; save / load / continue) and G03a record (3 seeds, browser). No blocker.
  - G03a's relationship graph needs six cities, so the fixture uses its own detector and reuses `constraintOf`.
  - Chicago's G01 core on 6201 cannot grow (G02b), so the cores are placed by hand: a **test fixture, not a placement rule**.
- **Note:** [A-City-of-Cities/G03b-Urban-Encounter.md](./A-City-of-Cities/G03b-Urban-Encounter.md).
- **Changed files:**
  - **New:** `experiments/city-of-cities/UrbanEncounter.js`, `encounterFixture.js`, `EncounterView.js`, `scripts/verify-urban-encounter.mjs`, evidence `urban-encounter.json`.
  - **Optional inputs (default path unchanged, verified by the G02b verifier):**
    - `NetworkGenerator` organic entries may carry their own side;
    - `MorphologicalGrowth.grow` options `target` / `crossCityEntries` / `encounterId`;
    - `verifyConnections` re-checks cross-city joins;
    - `WorldContext` passes cross-city entries, saves `encounterDecisions`, and adds `directionDeg` to the ports.
  - **Page:** `main.js` / `index.html`: `?fixture=` mode, G03b folder, panel row.
- **Rules (hypotheses):**
  - approaching ≤ 3 cells;
  - interface entry step ≤ 3 m, grade ≤ 0.1 over 32 m, crossing ≤ 30°;
  - ≤ 2 interfaces, ≥ 200 m apart;
  - shared-edge barrier: ≥ 50 % water or median step > 3 m.
- **Results (seed 6201, Node = browser):**
  - **S1 compatible (row -7,-10):**
    - Fez arrives second; 2 of 5 Chicago avenues accepted as Fez entry gates (1 rejected: step -4.09 m; 2 passed but not selected);
    - 2 cross-city joins at 0.3 m; core ↔ core path 2288 m; Chicago unchanged.
  - **S2 incompatible (same row):** Chicago's grid arrives second and cannot adapt. A connector plan of 39.7 m is recorded, **Pending verification (not generated)**; 0 coincident joins.
  - **S3 barrier (row 1,-7):**
    - both cities refused at the river valley (entry steps 25.5–58.8 m), giving separation twice;
    - the cell is not urbanised; it meets no G03a constraint rule (the barrier is the valley depth).
  - **Morphology:**
    - Chicago core, Chicago edge chunk and Fez core identical across S1 and S2;
    - Fez edge chunk with vs. without negotiation: road density 5.71 → 6.53 km/km², block median 30751 → 12442 m², dead ends 13 → 10, frontage 9 → 9 m;
    - 0 abnormal parcels.
  - **Identity:**
    - Chicago concentration 1.0 (grid recognisable);
    - the Fez hypothesis "concentration ≤ 0.6" **failed for every Fez chunk, including untouched cores** (0.647–0.755), so the metric is not valid for organic identity.
  - **Stability:**
    - twin identical; save after step 1 → load → continue = uninterrupted;
    - save at the end → load: joins and encounters reproduced, re-run adds nothing;
    - 0 page errors.
- **Verification:** `node --max-old-space-size=8192 scripts/verify-urban-encounter.mjs` passed (Node and browser). Regression: `verify-morph-growth.mjs --node-only` reproduced the G02b Node record (timing excluded); the saved record was kept.
- **Screenshots** (seed 6201, chicagoGrid × fezOrganicCore, task G03b, test fixture):
  - ![Connection](../assets/screenshots/procedural-mini-world/g03b-connection-closeup.png)
  - ![Plan](../assets/screenshots/procedural-mini-world/g03b-incompatible-plan-closeup.png)
  - ![Barrier](../assets/screenshots/procedural-mini-world/g03b-barrier-separation.png)
  - ![Before / after](../assets/screenshots/procedural-mini-world/g03b-before-after-compare.png)
  - More in the note §7.
- **Open issues:**
  1. The test fixture is placed by hand.
  2. Grid connector not generated (plan pending).
  3. One encounter record per city pair.
  4. Invalid crossings not measured.
  5. The identity metric failed for organic.
  6. All thresholds are hypotheses.
- **Review status:** Pending review.
- **Next single task (proposal):** G02c / G03c, encounters inside the multi-city scheduler with road-first growth (no hand placement); see the note §10.

### WEB-01 — Interactive research website and procedural film (WEB-01a navigation, WEB-01b terrain-to-building film)

- **Date / Stage / Single question:** 2026-11-01 / presentation layer, by user instruction (the visual work overrides the compass "visual polish" limit for this task only) / Can a first-time visitor watch one real city generate from terrain to buildings, with a timeline that never alters the model, and find the research structure without the old exercise list?
- **Reused, unchanged:** the single-chunk chain (`generateChunk` … `generateBuildings`, same order as `seed-terrain/main.js`), `ChunkView` (terrain, water, solid), `RoadMeshBuilder`, `NetworkView.samples`, `createSampler`, `SeededRandom`, the `film.js` axonometric idea, Growth DNA hypotheses (read for the city page).
- **New:** `experiments/procedural-film/`: `stageManifest.js`, `snapshotWorker.js` + `SnapshotSource.js` (generation in a Worker, one job at a time, cache of 3), `revealModel.js`, `TimelineController.js`, `CameraRig.js`, `FilmScene.js`, `main.js`, `index.html`, `film.css`. Root `web-pages.js`, `web.css`. `scripts/verify-procedural-film.mjs`. Evidence `experiments/procedural-film/evidence/film-acceptance.json`.
- **Changed:** `site.js` (main sections, Firebase loaded only on archive pages, old home removed), `index.html` (navigation), `vite.config.js` (one build input), `scripts/verify-live-release.mjs` (two expectations of the old navigation).
- **Method:** each element carries its reveal time as a vertex attribute; `setTime(t)` only writes uniforms, so play, pause, scrub and replay never rebuild or change geometry. Roads grow along graph edges by weighted distance from the best-connected main-network node (main roads first, seeded ± 12 % speed); a block appears after its adjacent roads end; parcels follow their block; buildings rise from real footprints, taller ones longer.
- **Honest limit of the animation:** the generators log no events. The order is **derived from the data's own topology**, not a replay of the algorithm's run. The page says so under Advanced.
- **Configurations (no free seed input):** the terrain each DNA scored best on in 06.1: Lisbon coast 2202 (default), Venice / Fez / Amsterdam coast 1101, Manhattan / Chicago plain 1101.
- **Verification:** `node scripts/verify-procedural-film.mjs` 54 / 54 in real Chrome at 1440 × 860 and 390 × 844, 0 browser errors. `verify-live-release` 10 / 10 and the film (same signatures) against a production build served locally, 2026-11-01. `verify-markdown-links` passes.
  - **Real output:** network, block, parcel and building signatures of all six cities equal `city-dna-comparison.json`; City ID correct; numbers on the city page equal the same file.
  - **Timeline:** play, pause, previous, next, stage labels, slider, restart, camera presets, orbit without a jump, refresh restores position paused.
  - **Determinism:** same t after scrubbing and after a reload gives the same frame (worst 4 of 1,238,400 pixels differ, by 1 / 255: GPU rasteriser noise, tolerance stated in the script); reveal signature 80264A8D (Lisbon) stable.
  - **Camera:** largest 50 ms step along the film 3.2 m, 0.96°, 1.2 % zoom.
  - **Fallbacks:** reduced motion (no autoplay, finished model, stages step); no WebGL (real stills on the same controls).
  - **Site:** 5 navigation entries; `#noise`, `#voxel`, `#flavor`, `#miniWorld`, `#seedTerrain`, `#world` and Files & Notes still open; no horizontal overflow on a phone.
- **Bugs found by testing, fixed:** an empty still image covered the canvas (CSS overrode `hidden`); the slider snapped back because `pause()` re-synced it before it was read; the frustum offset drifted with zoom and clipped the model; a one-vertex road mark showed before the road stage; Vite reloaded open pages when the verifier wrote images (screenshots are now written at the end).
- **Performance (headless Chrome, RTX 4060; not an ordinary laptop, Pending verification there):** fresh visit to playing 1.9 s (Lisbon); city load 2.0–4.7 s (generation in the Worker, so the page stays responsive); scene build on the main thread 101–245 ms; ≈ 190–211 k triangles; 142 fps during playback, worst frame at least 100 ms (timer capped). Production output is 192 MB in total, mostly earlier experiment assets; the film page loads only its own scripts and one poster.
- **Screenshots (real runtime, default parameters, seeds as above):**
  - Home, stage 1 (Lisbon coast 2202): ![Home with the film](../assets/screenshots/procedural-mini-world/web01-home-after.png)
  - Road stage: ![Roads growing along their edges](../assets/screenshots/procedural-mini-world/web01-film-roads-ui-after.png)
  - Building stage, close view: ![Buildings rising](../assets/screenshots/procedural-mini-world/web01-film-buildings-ui-after.png)
  - Six cities at one scale: ![Urban Identities page](../assets/screenshots/procedural-mini-world/web01-cities-after.png)
  - Nine stages: ![The Process page](../assets/screenshots/procedural-mini-world/web01-process-after.png)
  - Phone: ![Film on a phone](../assets/screenshots/procedural-mini-world/web01-film-mobile-after.png)
- **Known issues:**
  1. Stages 7–9 (origins, growth, relationships) are not in the film: they link to the existing experiment and show its dark debug captures. WEB-01c.
  2. Explore World opens the existing `/experiments/city-of-cities/` debug page (Prototype), with its dense panel. Its name is close to the navigation entry "Explore the World", which opens the film.
  3. Road ribbons show small notches at junctions in close view (existing `RoadMeshBuilder` joins). Tunnels are not drawn; the six configurations have none.
  4. Files & Notes and the archived pages keep their dark look; the written visual standard (`docs/standards/visual-language/interface-system.md`, black and Klein Blue) now differs from the new pages and needs a decision.
  5. The 77 MB MP4 stays git-ignored, so the no-WebGL fallback uses stills, not video. The stills show the default city only.
  6. Terrain Analysis looks almost uniform on the plain configurations (Manhattan, Chicago: 100 % buildable). This is real data.
  7. Not tested: real phones, Safari, Firefox, a low-end laptop.
- **Not done (by scope):** no deployment, no commit. A push to `main` deploys automatically, so this reaches the public site only when `main` moves.
- **Review status:** Pending review.
- **Next single task:** human review of WEB-01b in the browser; then WEB-01c (six origins and growth history in the timeline).

### WEB-01b-R1 — Variable playback speed and Algorithm Inspector

- **Date / Stage / Single question:** 2026-11-01 / presentation layer, by user instruction / Can a visitor control the pace of the film and read, in a panel over the same scene, what each stage really computed, without changing the model?
- **Changed:** `experiments/procedural-film/`: new `inspectorContent.js`; `main.js` (one state for player, Inspector and layers), `FilmScene.js` (layers, picking, live counts), `CameraRig.js` (framing makes room for the panel), `SnapshotSource.js` (counts generator runs), `index.html`, `film.css`. `scripts/verify-procedural-film.mjs` extended. No generator changed.
- **Speed:** 0.25, 0.5, 1, 1.5, 2, 4 ×, default 1 ×. The rate scales real elapsed time on the one timeline; t is clamped at the end. Measured rates: 0.250, 0.500, 0.998, 1.500, 2.005, 3.999. The 0.25 × and 4 × runs end on the same frame (0 pixels differ) with full counts; no generator re-ran.
- **Modes:** Watch keeps Play / Pause, timeline, speed, stage, city, camera and the Inspect entry. Inspect opens a panel over the same scene and adds Prev, Next, Restart and stage metrics. Switching keeps t, City, camera direction and target; the framing eases to make room. Keys: I toggles, Esc closes.
- **Inspector, what it shows:** identity summary; stage input, process, output; parameters per stage; generated so far; debug layers; world and city identity; How it works with source links; saved world data.
- **Inspector, what it refuses to show:**
  - The film chunk stands alone, so world seed, chunk ID, growth step and parent chunk read **Not Available**.
  - Counts rise only as the timeline reaches them.
  - Origins, growth and encounter (Phase D) read the saved verifier files `world-6201-g02-step30-state.json` and `urban-encounter.json`, labelled as not the chunk on screen. Encounter is Prototype on a hand-placed fixture, shown for Chicago and Fez only.
- **Debug layers:** surface colours come from the existing `ChunkView` views (classes, transition, slope, suitability, blocks, parcels); node and port markers from the existing `NetworkView`. Footprint lines are new, drawn from real footprints. Layers of later stages stay locked until the timeline reaches them. Not Available here: contours, City ID territory, growth frontiers, parent-child links, encounter candidates.
- **Picking:** a click in Inspect selects a road, building, parcel, block or chunk by stable ID, only if the timeline has revealed it. It reads the snapshot and runs no generator. A click on empty space returns to the stage overview. A click no longer takes the camera out of the film; only a drag or wheel does.
- **Verification:** `node scripts/verify-procedural-film.mjs` 87 / 87 in real Chrome, desktop and phone, 0 browser errors. Against a production build served locally: `verify-live-release` 10 / 10, and the Inspector with saved world data opens without errors.
- **Performance (headless Chrome, RTX 4060; an ordinary laptop is Pending verification):** 143 fps with the panel open, 142 fps without; scene build 98–148 ms for the coast cities; fresh visit to playing 1.9 s. Inspector counters update at most 4 times per second.
- **Screenshots (real runtime, Lisbon coast 2202, default parameters):**
  - Watch mode, t 30 s: ![Watch mode](../assets/screenshots/procedural-mini-world/web01r1-watch-after.png)
  - Inspect mode, t 38 s: ![Inspector with City ID, algorithm and parameters](../assets/screenshots/procedural-mini-world/web01r1-inspect-after.png)
  - Debug layers, close-up, buildings off, road nodes and footprints on: ![Road nodes and footprints](../assets/screenshots/procedural-mini-world/web01r1-debug-after.png)
  - Picked road edge 26: ![Selected road edge](../assets/screenshots/procedural-mini-world/web01r1-pick-after.png)
  - Phone: ![Bottom sheet](../assets/screenshots/procedural-mini-world/web01r1-inspect-mobile-after.png)
- **Known issues:**
  1. Stages 7–9 are still not on the timeline, so growth appears only as saved data in the panel (WEB-01c).
  2. The Inspector's "How it works" steps are hand-written summaries checked against generator code and comments; no test compares them to the code.
  3. Close-up camera views can pass under the panel; the panel can be collapsed.
  4. On a phone the sheet takes 32 % of the height; the model stays visible above it, smaller.
  5. Not tested: real phones, Safari, Firefox, a low-end laptop.
- **Review status:** Pending review.
- **Next single task:** human review in the browser; then WEB-01c.

### WEB-01c — From one city to a world: Part II of the film

- **Date / Stage / Single question:** 2026-11-01 / presentation layer, by user instruction / Can the verified multi-city results play on the same player as the single chunk, without inventing data or presenting separate runs as one simulation?
- **Regression first:** the full acceptance was re-run after the last WEB-01b-R1 text change: 87 / 87.
- **New:** `experiments/procedural-film/sceneManifest.js` (source of truth per scene: source type, seeds, files, validation, limitations), `WorldScene.js`, `worldWorker.js`; `scripts/bake-film-world.mjs`; replay data `experiments/procedural-film/world/world-6201-step30.json` (8.8 MB, 2.6 MB gzip) and `encounter-case.json` (4.5 MB).
- **Changed:** `stageManifest.js`, `TimelineController.js`, `CameraRig.js`, `FilmScene.js`, `inspectorContent.js`, `main.js`, `index.html`, `film.css`; `web-pages.js`, `web.css` (The Process and Research; historical work moved into a collapsed Research Archive); `scripts/verify-procedural-film.mjs`.
- **Why a bake:** generating 36 chunks takes minutes, too long for a page. The bake runs the real generators once in Node and **stops if any chunk differs from the signatures in the saved verifier state**. All 36 world chunks and all three encounter scenarios matched. Baked from the working tree after commit `91efb1e`.
- **Scenes:**
  - Part I, stages 1–6: Live Generated Scene, unchanged.
  - Stage 7 Six Urban Origins: Recorded Replay. The six saved origin chunks at their saved positions, shown in claim order.
  - Stage 8 Procedural Urban Growth: Recorded Replay. The 30 saved events in order (parent, new chunk, score, bids, seams).
  - Stage 9 Urban Encounter: Controlled Case Study, three scenarios equal to the G03b evidence, labelled hand-placed on a card, a permanent tag and the Inspector.
- **Honest limits, stated on the page:**
  - Part II is a separate run. A card says it does not continue the city of Part I.
  - The record holds one event per chunk. Roads, lots and buildings appearing inside a chunk present its final geometry; they are not recorded events.
  - G02 generates chunks independently: Inherited Road reads Not Available, Verified Connections reads 0, height steps at chunk edges stay visible.
  - Terrain in Part II is resampled to 16 m; roads and buildings keep their geometry.
- **Verification:** `node scripts/verify-procedural-film.mjs` 114 / 114 in real Chrome, desktop and phone, 0 browser errors. Production build served locally: replay loads, `verify-live-release` 10 / 10.
  - **Chapters and separation:** Part I shows no world seed and Chunk ID Not Available; Part II shows seed 6201 and its source file.
  - **Replay:** Stage 7 shows exactly the 6 saved origins; steps 1, 2, 7, 15, 22, 30 equal the saved history; after step 30 exactly the 36 saved chunks.
  - **Speed:** measured in the world replay 0.25, 1.00, 4.00; same t gives the same frame after 4 × playback; 0.25 × and 4 × reach the same final frame.
  - **Missing data:** with the replay file blocked, the page shows a clear message and a retry, the film waits and draws nothing.
  - **Selection and layers:** clicking a chunk or city generates nothing; world layers change the view.
- **Bugs found by testing, fixed:** a failed replay load retried forever and never showed its error; a panel opened before the data arrived kept a wrong Version row; on a phone the panel covered the stage title when the control bar grew.
- **Performance (headless Chrome, RTX 4060; an ordinary laptop is Pending verification):** Part I playback 142 fps; world ready about 3 s here; up to about 780 k triangles at step 11 and more at step 30. Part II is the heaviest part of the site, and its behaviour on weak hardware is unknown.
- **Screenshots (real runtime, world seed 6201 unless noted):**
  - Six origins: ![Six-city overview](../assets/screenshots/procedural-mini-world/web01c-world-overview-after.png)
  - Growth replay, step 23: ![Growth replay](../assets/screenshots/procedural-mini-world/web01c-growth-replay-after.png)
  - Growth Inspector, step 15: ![Growth Inspector](../assets/screenshots/procedural-mini-world/web01c-growth-inspector-after.png)
  - Case study, compatible road interface: ![Chicago × Fez case study](../assets/screenshots/procedural-mini-world/web01c-case-study-after.png)
  - Inspect on the same frame as the replay above: ![Inspect mode](../assets/screenshots/procedural-mini-world/web01c-compare-inspect-after.png)
  - Phone: ![World replay on a phone](../assets/screenshots/procedural-mini-world/web01c-world-mobile-after.png)
- **Not connected, and why:**
  1. G02b road-first growth: its data covers Manhattan and Fez only and is not part of this run, so it stays on the Research page.
  2. G03a territory analysis: not baked. The City ID colours are chunk ownership only.
  3. Active growth frontiers per step: not saved in the history.
  4. Object-level selection in Part II: only chunks can be selected.
  5. Natural encounters: the multi-city scheduler does not produce them yet (proposed G02c / G03c).
- **Known issues:** the world is small on screen at full extent (click a city to enter); labels crowd on a phone; the City selector keeps its last value in Part II; "Terrain Analysis" shortens on the timeline; replay data adds 13 MB to the repository; real phones, Safari, Firefox and low-end devices not tested.
- **Review status:** Pending review.
- **Next single task:** human review in the browser; then WEB-01d or G02c / G03c.

### WEB-01d — Curated research exhibition and production readiness

- **Date / Stage / Single question:** 2026-11-02 / presentation layer, by user instruction / Can an outside viewer follow the research without help, and can the Inspector's explanations be traced to the code?
- **Status check first:** WEB-01c is real: Part II runs on baked data with 114 / 114 at its last acceptance, so nothing had to be limited.
- **New:** `experiments/procedural-film/algorithmSources.js`, `algorithm-review.json`; `scripts/verify-inspector-docs.mjs`, `scripts/measure-film-performance.mjs`; evidence `film-performance.json`.
- **Changed:** `stageManifest.js` (TOUR), `main.js`, `index.html`, `film.css`, `CameraRig.js`, `inspectorContent.js`; root `index.html`, `site.js`, `web.css`, `web-pages.js`; `scripts/verify-procedural-film.mjs`.
- **Guided Tour:** six chapters over the one timeline, so the tour and Explore share one loaded scene and switching regenerates nothing. It plays straight through; Next Chapter jumps ahead. The last chapter is marked as a controlled case study with natural encounters Planned.
- **Navigation:** Explore, Process, Cities, Research; Archive is a small link apart. All old hash routes still open.
- **Camera presets:** Terrain, Network, Morphology and Close-up in Part I; World, Network and Close-up in Part II; Encounter in the case study.
- **Algorithm audit:** `node scripts/verify-inspector-docs.mjs` checks 49 bound symbols and 759 parameter rows on real data of all six cities and the whole recorded run, and fails when a bound source file changes until the summary is re-read. It proves references, not meaning: 24 statements are in a checklist with their basis, compared with the code by an AI. **Human review of the checklist is pending.**
- **Errors the audit and its review found, fixed:** the case-study barrier scenario showed "undefined" in the Inspector (the last acceptance had missed it); `placeOrigins` was not a real function name; the building summary left out the occupancy rule; the grid summary left out short bridges.
- **Verification:** `node scripts/verify-procedural-film.mjs` 129 / 129 in real Chrome, desktop and phone, 0 browser errors. Production build served locally: `verify-live-release` 10 / 10 (its navigation check updated for the Archive link); Part II loads.
  - Keyboard: N, Space, I, Esc, Tab to the tour buttons. Text contrast of 12 sampled elements: lowest 4.92 : 1. Reduced motion and no-WebGL fallbacks pass. No dead internal links on the main pages.
- **Performance (`film-performance.json`, headless, automated):**

  | Measure | RTX 4060 | Low-end proxy: software WebGL, CPU ÷ 4, 1366 × 768 |
  | --- | --- | --- |
  | Controls visible | 0.3 s | 0.5 s |
  | First model | 2.4 s | 3.6 s |
  | Part I, buildings stage | 144 fps | 18 fps |
  | Part I with Inspector | 143 fps | 17 fps |
  | City switch, new / cached | 6.4 s / 0.25 s | 7.2 s / 1.1 s |
  | Part II, full, step 30 | 144 fps | 3 fps |
  | Part II, light view, with Inspector | not triggered | 7 fps |
  | JS heap, Part I / with world | 221 / 340 MB | 225 / 314 MB |
  | Geometries after six city switches | 10 → 10 | 10 → 10 |

  The proxy is not a real device. The heaviest view has 1.57 million triangles.
- **Light view:** when Part II stays under 12 fps for 2.5 s, building volumes and lots are hidden, a tag says so, and the viewer can turn them back on. Events and chunks do not change. It helps but does not make Part II smooth on the proxy. The timeline now follows real elapsed time, so a slow device shows fewer frames, not a slower film.
- **Screenshots (real runtime; Lisbon coast 2202):**
  - Guided Tour: ![Guided Tour, first chapter](../assets/screenshots/procedural-mini-world/web01d-tour-landscape-after.png)
  - Phone: ![Guided Tour on a phone](../assets/screenshots/procedural-mini-world/web01d-tour-mobile-after.png)
  - Site home: ![Site with the four-entry navigation](../assets/screenshots/procedural-mini-world/web01-home-after.png)
- **Not complete:**
  1. A City of Cities chapter is a hand-placed case study; cities do not meet in the grown world.
  2. No Save / Load in the film: viewing state survives a refresh, and saving worlds stays in `/experiments/city-of-cities/`, not re-tested here.
  3. Animation and tour pacing have not been judged by a person.
  4. Part II on weak hardware stays poor. A recorded video fallback was not added: the 77 MB film is git-ignored.
  5. Files & Notes and archived pages keep their dark look.
  6. Firefox, Safari, real phones and real low-end devices are not tested; Firefox and WebKit are not installed here.
- **Review status:** Pending review.
- **Next single task:** human review, then the deployment decision.

### WEB-01e — Release candidate, performance fallback and content audit

- **Date / Stage / Single question:** 2026-11-02 / release, by user instruction / Can a first outside viewer reach an accurate, watchable preview, with a way back at each step?
- **Git:** checkpoint before any change: `ea9905a` (G02b, G03a, G03b), `fced166` (WEB-01 to WEB-01d), `45b7200` (records), then `84488ab` (WEB-01e). Branch `experiment/procedural-growing-world` is pushed. Scan before committing: no secrets, env files or personal paths; the Firebase Web key in `src/firebase.js` was already public config. The 77 MB film stays git-ignored. The working-tree deletion of two root PNGs (origin unknown) stays uncommitted.
- **Bottleneck, measured:** of 1,572,723 triangles at step 30, about 323 k were water surface, mostly hidden under dry land; walls 586 k; roofs 236 k; terrain 313 k. Removing the hidden water changed no visible result (Live 3D 1,249,695).
- **Three levels of Part II, one timeline:**
  - **Live 3D:** full geometry.
  - **Lightweight Replay:** same stored data: roofs at real positions and heights instead of full volumes, 32 m terrain, centreline roads, no parcel lines, per-vertex light. 389,333 triangles.
  - **Recorded Film:** `part2-film.mp4`, 8.9 MB, 1280 × 720, 70 s, recorded frame by frame from the Live 3D render, so video time = t − 52 s. FFmpeg is not installed; encoded in Chrome (WebCodecs). The check compares the decoded video with live renders at 4 times: mean difference about 1 of 255. The file is written only if the check passes.
  - **Choice:** by measured frames per second, not device names: Part I under 24 starts Part II lightweight; Live under 20 and Lightweight under 12 step down over a 2.5 s window. These are starting values. The viewer can choose by hand, and a manual choice is not overridden.
  - **Honest limits:** Recorded Film has no selection, layers or free camera, and says so. If the film file is missing, the page says so and stays in 3D.
- **Performance, automated and headless:**

  | Part II at step 30 | RTX 4060 | Low-end proxy: software WebGL, CPU ÷ 4, 1366 × 768 |
  | --- | --- | --- |
  | Live 3D, before | 144 fps | 3 fps |
  | Live 3D, after | 144 fps | 3.3 fps |
  | Lightweight, before | not triggered | 7 fps |
  | Lightweight, after | 141 fps | 10.7 fps |
  | Recorded Film | 143 fps | 76 fps page rate; video decoding not measured separately |

  Part I on the proxy: about 19 fps. No real low-end device was tested. On the proxy, Auto ends on Recorded Film.
- **Algorithm review:** [Algorithm-Review.md](./A-City-of-Cities/Algorithm-Review.md) holds 25 statements (the brief counted 24; one was added for the origin order): 19 Accurate, 3 Simplified, 3 Corrected, by an AI reading of the code. **0 signed by a human; all stay Needs Human Review.** The audit fails if a statement is no longer shown or its symbol is gone.
- **UI:** navigation **World**, Process, Cities, Research, with Archive apart; film button **Explore Scene**; Files & Notes in the light system with its function unchanged; **Controlled Experiment** used for Chicago × Fez everywhere; natural encounters listed as **Planned**; archived experiments untouched.
- **Verification:**
  - Local: `verify-procedural-film.mjs` 140 / 140 in real Chrome, desktop and phone; `verify-inspector-docs.mjs` passes; `verify-markdown-links.mjs` passes.
  - Public, at the preview address: `verify-preview.mjs` 22 / 22; `verify-live-release` 10 / 10. Real film file plays; signatures equal the evidence; six speeds measured; replay load 1.9 s and film first frame 0.45 s from this connection.
  - Save / Load: the entry exists on the world experiment page, and the film's source is the saved World State. The round trip was last verified by G02-V, not re-run.
  - Production: `live` channel last released 2026-10-21, still the old title; `main` still `1f63e6f`.
- **Preview:** https://gameeeee-zc626--web01e-rc1-jt90taw2.web.app · commit `84488ab` · deployed 2026-11-02 · anyone with the link can open it, so it is not private. It uses the production Firebase backend: signing in and saving in archived pages would reach real data; not exercised, and the preview domain may not be authorised for sign-in.
- **Screenshots (real runtime, public preview):**
  - ![Home](../assets/screenshots/procedural-mini-world/web01e-preview-home-after.png)
  - Recorded Film: ![Recorded Film with the Inspector](../assets/screenshots/procedural-mini-world/web01e-preview-film-after.png)
  - Controlled Experiment: ![Case study](../assets/screenshots/procedural-mini-world/web01e-preview-case-after.png)
  - Phone: ![Phone](../assets/screenshots/procedural-mini-world/web01e-preview-mobile-after.png)
  - Levels: ![Live 3D](../assets/screenshots/procedural-mini-world/web01e-level-live-after.png) ![Lightweight Replay](../assets/screenshots/procedural-mini-world/web01e-level-light-after.png)
- **Not tested or not solved:** Firefox, Safari, real phones and real low-end devices; thresholds not tuned on real hardware; Lightweight Replay is not smooth on the proxy; the Part I live chunk has no lighter level (about 19 fps on the proxy); pacing not judged by a person; no accepted task yet.
- **Go / No-Go:** **Go** for sharing this preview for review. **No-Go** for production until a person signs the review, watches the film, and tests a real phone and laptop.
- **Review status:** Pending review.
- **Next single task:** human review of the preview, stop here.

### WEB-01f — Final release and project freeze

- **Date / Stage / Single question:** 2026-11-02 / release, by user instruction / Can the verified site go public, traceable to its source, and WEB-01 close?
- **Release:** https://gameeeee-zc626.web.app · commit `ad6acd6` · tag `release/city-of-cities-web-v1` · `main` fast-forwarded from `1f63e6f` to `ad6acd6` · GitHub Actions run 41380010790, success · live channel released 2026-11-01 21:53 local time.
- **Order followed:** acceptance, commit and tag, preview channel `web01f-rc` (https://gameeeee-zc626--web01f-rc-ihg8f2tg.web.app) checked at its public address, backup of the old live site, fast-forward of `main`, deployment by the existing workflow, check of the public address.
- **Rollback:** the previous site (`1f63e6f`) is kept on channel `pre-web01-backup` (https://gameeeee-zc626--pre-web01-backup-u7vghh10.web.app), expiring after 30 days. To restore it: `firebase hosting:clone gameeeee-zc626:pre-web01-backup gameeeee-zc626:live`. After 30 days: a new release from a chosen commit.
- **Content corrected:**
  - Amsterdam read as a "Canal ring" though the run holds 1 canal and no ring. Venice read as a water network with 1 canal. Cities page and Inspector now say so.
  - How it works states that it is a simplified summary compared by an AI, human review pending.
  - Road inheritance (Not Available in G02), growth history (saved events only), Controlled Experiment and Planned labels were re-checked.
- **Recorded film:** the 77 MB class film is real output but older, dark and edited, with its own timing, and stays git-ignored. The release uses `part2-film.mp4` (8.9 MB), recorded from the current Live 3D render with a quality check, and present in the deployed build.
- **Review:** [Algorithm-Review.md](./A-City-of-Cities/Algorithm-Review.md) holds 26 statements (the brief counted 24; origin order and canals were added): 19 Accurate, 3 Simplified, 4 Corrected, by an AI reading of the code. **0 signed by a human.**
- **Verification:**
  - Before release: `verify-procedural-film.mjs` 141 / 141, desktop and phone; `verify-inspector-docs.mjs` passes; `verify-markdown-links.mjs` passes.
  - Preview address: `verify-preview.mjs` 22 / 22, `verify-live-release` 10 / 10.
  - **Production address: `verify-preview.mjs` 22 / 22, `verify:live` 10 / 10,** 0 browser errors. First model 2.8 s, replay 1.9 s, film first frame 0.8 s from this connection.
- **Performance, automated and headless:** RTX 4060: about 143 fps in all views. Low-end proxy (software WebGL, CPU ÷ 4, 1366 × 768, not a real device): Part I 19.6 fps; Part II Live 3D 3.4, Lightweight Replay 11.5, Recorded Film plays. Geometries after six city switches: 10 → 10.
- **Screenshots (production):**
  - ![Home](../assets/screenshots/procedural-mini-world/web01f-production-home-after.png)
  - ![Recorded Film](../assets/screenshots/procedural-mini-world/web01f-production-film-after.png)
  - ![Controlled Experiment](../assets/screenshots/procedural-mini-world/web01f-production-case-after.png)
  - ![Phone](../assets/screenshots/procedural-mini-world/web01f-production-mobile-after.png)
- **Not verified:** Firefox, Safari, real phones, real low-end devices; sign-in and saving on archived pages; the Save / Load round trip (last verified in G02-V).
- **Noted, not changed:** `website-submission.zip` has been tracked since `effd5b9` (3 files, 1 MB, no sensitive file names). The two deleted root PNGs stay uncommitted. Nobody has accepted a task yet, and film pacing has not been judged by a person.
- **Status:** WEB-01 complete as a stage, Maintenance Mode. Natural encounters, road-first growth in the scheduler and DNA calibration stay open as research.
- **Next single task:** G02c / G03c, in the growth research.

### G02c-01 — Road-driven growth integration

- **Date / Stage / Single question:** 2026-11-01 / G02 / Can the six-city scheduler grow from real road fronts, without a second scheduler?
- **Reused:** G02 bids, weighted pick and occupation ruling; G02b fronts, joins, generator inputs and connection checks.
- **Changed (working tree, uncommitted):**
  - new `RoadGrowthFrontAdapter.js`, `verify-road-driven-growth.mjs`, evidence `road-driven-growth.json`, `world-6202-g02c-step12-state.json`;
  - changed `WorldGrowthController.js` (road mode), `MorphologicalGrowth.js` (`buildFront`, `connectNeighbours`, entry cache), `WorldContext.js` (rollback, mode in the state), `GrowthEvaluation.js` (optional port list), `TerritoryModel.js` (error detail), `main.js`, `index.html`, `MorphView.js`.
- **Seed / City DNA / parameters:** world seeds 6201, 6202, 6203; 12 steps; Test A Chicago on 6202, Manhattan on 6201. No public parameter added. Entry limit 3 m, join tolerance 0.5 m (from G02b).
- **Entry and verification:** `/experiments/city-of-cities/?growthMode=road`; `node --max-old-space-size=8192 scripts/verify-road-driven-growth.mjs`, Node and browser pass.
- **Result:**
  - Test A: Chicago c_1_2 → c_1_3 (4 joins) → c_0_3 (2 joins); Manhattan c_-2_1 (7), c_-1_0 (4). Graph reaches all 3 chunks. Independent regeneration aligned 0 of 10, 0 of 5, 0 of 13, 0 of 5.
  - Test B growth counts: 6201 Manhattan 4, Fez 8. 6202 Chicago 5, Manhattan 5, Fez 2. 6203 Manhattan 9, Chicago 3. Venice, Amsterdam and Lisbon did not grow.
  - All 36 events came from real ports. Max join height step 2.98 m, 0 crossings, unique occupancy, earlier chunks unchanged.
  - A real `networkConflict` on seed 6203 (steps 6, 11) rolled back and the next candidate grew.
  - Reproducibility, save / load / continue in Node and the browser, and failure injection pass. Default G02 path equals the saved 30-step state.
- **Screenshots (seed 6202, chicagoGrid except the last, which shows all six; task G02c-01):**
  - ![Core](../assets/screenshots/procedural-mini-world/g02c-01-chicago-core-before.png)
  - ![Road fronts](../assets/screenshots/procedural-mini-world/g02c-01-road-fronts-debug.png)
  - ![First growth](../assets/screenshots/procedural-mini-world/g02c-01-first-growth-after.png)
  - ![Boundary](../assets/screenshots/procedural-mini-world/g02c-01-boundary-closeup-debug.png)
  - ![No borders](../assets/screenshots/procedural-mini-world/g02c-01-chicago-no-borders-after.png)
  - ![Six cities](../assets/screenshots/procedural-mini-world/g02c-01-six-city-scheduler-after.png)
- **Confirmed:** road-driven candidates work in the existing scheduler on three seeds; the default path did not change.
- **Open issues:**
  - seed 6202 holds 32 joins and 41 boundary points where roads meet in the image but are not joined;
  - only 3 of 6 cities grow;
  - Fez median block ratio ranges from 0.023 to 12.7;
  - heights fall sharply beside the core;
  - height steps remain at joins;
  - `verify-inspector-docs.mjs` reports 3 needs-review items (changed source files), review record unchanged;
  - the site on `main` is unchanged.
- **Review status:** Pending review.
- **Next single task:** Review G02c-01, then decide the unjoined road ends before G03c.

### G02c-02 — Grade-aware road growth and ramp connection

- **Date / Stage / Single question:** 2026-11-02 / G02 / Can grown chunks continue roads in 3D (same point, same height, one graph), and say why not when they cannot?
- **Reused:** G02c-01 scheduler, fronts, joins, rollback; terrain samplers; NetworkView ribbons.
- **Changed:** new `RoadRampPlanner.js`, `RampView.js`, `verify-grade-aware-growth.mjs`, evidence `grade-aware-growth.json`; changed `WorldContext.js`, `MorphologicalGrowth.js`, `RoadGrowthFrontAdapter.js`, `WorldGrowthController.js`, `main.js`, `NetworkView.js`; `verify-road-driven-growth.mjs` gained `--no-record`. Baseline commit `e3457f4` (G02c-01).
- **Seed / parameters:** 6202 replay of the G02c-01 run; free runs 6201 / 6202 / 6203; profiles 4 / 6 / 8 %, class factors 1 / 1.25 / 1.5, junction stand-off 12 m, earthwork limit 6 m, tolerance 0.05 m (all assumptions).
- **Result:**
  - Diagnosis: 97 of 97 steps are terrain seams, 0 m horizontal offset.
  - Historic 41: 13 resolved, 23 insufficient length, 5 seam above 6 m.
  - Historic 32 (joined with steps up to 2.92 m): 21 resolved, 11 now unjoined.
  - Replay 6 %: 51 continuous joins, residual 0 m, max grade 7.48 %, 414 buildings vacated (2.1 %).
  - Free runs stall: 6201 at 7 chunks, 6203 at 1, long run at 16 of 20 steps.
  - Determinism, cache on / off, save / load / continue, failure injection, browser parity pass.
- **Screenshots (seed 6202, chicagoGrid, task G02c-02):**
  - ![Before](../assets/screenshots/procedural-mini-world/g02c-02-chicago-ramp-before.png)
  - ![After](../assets/screenshots/procedural-mini-world/g02c-02-chicago-ramp-after.png)
  - ![Long sections](../assets/screenshots/procedural-mini-world/g02c-02-long-sections.png)
- **Open issues:**
  - growth stalls under the strict rule;
  - ramps stop before the first junction;
  - vacated buildings;
  - seams beside the corridor remain;
  - `verify-inspector-docs.mjs` needs-review items (see below);
  - Amsterdam 6203 core without roads.
- **Review status:** Pending review. Note: [G02c-02](./A-City-of-Cities/G02c-02-Grade-Aware-Road-Growth.md).
- **Next single task:** G03c-01 (user instruction), gate on this entry.

### G03c-01 — Emergent urban encounter

- **Date / Stage / Single question:** 2026-11-02 / G03 / Do cities meet when they grow by their own rules, and what does the meeting say about roads, terrain and morphology?
- **Gate:** G02c-02 pass (51 of 51 joins continuous; save / load).
- **Reused:** G03b detection ideas, boundary context and path; G02c-02 ramp planner; G03a constraint rules; the road-driven scheduler.
- **Changed:** new `EmergentEncounter.js`, `EmergentEncounterView.js`, `verify-emergent-encounter.mjs`, `search-emergent-encounters.mjs`; changed `WorldGrowthController.js` (detection after commit), `UrbanEncounter.js` (path reads neighbour joins, validates joins), `WorldContext.js` (encounters in the state, world terrain in the layers), `main.js`, `index.html`.
- **Seeds / parameters:** 6201 / 6202 / 6203, 6 % profile, budget 60 steps; approaching 3 cells, adaptation offset 48 m (assumptions). Seed search 6204–6233, 30 steps.
- **Result:**
  - 6201: 7 steps, stalled; Fez × Manhattan approaching from step 2.
  - 6202: 16 steps, stalled; 5 encounters by growth. Chicago × Fez became adjacent at step 16: 10 Chicago street ends, 1 Fez lane end; nearest pair 26.4 m apart, so adaptation proposed; 9 separated.
  - 6203: 1 step, stalled.
  - No connection. Every check of the task list passes; detection does not change growth.
  - Determinism, save / load / continue, browser parity pass.
  - Reference run without the ramp plan: 3 adjacencies (adaptation proposed twice, separation once).
- **Seed search:** in progress at this checkpoint; finished afterwards: 30 of 30 seeds placed, 21 stalled before 30 steps, 24 with an encounter by growth, **17 with an adjacency by growth** (Chicago × Manhattan 9). Summary added to the G03c-01 note §6 with the G03c-02 checkpoint.
- **Screenshots (task G03c-01):**
  - ![Adjacent](../assets/screenshots/procedural-mini-world/g03c-01-adjacent-road-proposals.png) seed 6202, step 16, Chicago × Fez, layers boundary / proposals / states;
  - ![Local](../assets/screenshots/procedural-mini-world/g03c-01-seed6201-encounter-local.png) seed 6201, step 7, Fez × Manhattan approaching.
- **Open issues:**
  - growth stalls early;
  - no generator hook for grid connectors;
  - organic newcomers do not read neighbours before commit.
- **Review status:** Pending review. Note: [G03c-01](./A-City-of-Cities/G03c-01-Emergent-Urban-Encounter.md).
- **Next single task:** G03c-02 (user instruction).

### G03c-02 — Inter-city road connection

- **Date / Stage / Single question:** 2026-11-03 / G03 / Can cities that meet by growth be joined by a 3D-continuous road with a real core-to-core path?
- **Gate:** G02c-02 pass, G03c-01 pass.
- **Changed:** new `InterCityConnectionPlanner.js`, `verify-inter-city-connection.mjs`, evidence `inter-city-connection.json`; changed `MorphologicalGrowth.js`, `RoadGrowthFrontAdapter.js`, `WorldGrowthController.js`, `RoadRampPlanner.js` (snap tolerance 2 m, half a terrain sample, uncommitted ends only), `EmergentEncounter.js`, `WorldContext.js`, `RampView.js`, `main.js`.
- **Result:**
  - Controlled (TEST ONLY): under the scheduler rule every scenario loses its growth step before a connection; with the rule off a cross-city ramp is built (40 m, 5.4 %, XY and height 0 m), reaches the Fez core, but is not Connected (Chicago's chunk has no path to its core).
  - Natural: seeds 6202, 6209, 6215: 0 connections.
    - 6202: 2 × insufficient length;
    - 6209: 4 × insufficient length + 1 grid offset 37.8 m;
    - 6215: seam 49.6 m.
  - Determinism and save / load pass; G02c-02 and G03c-01 regressions unchanged.
- **Blocker:** ramps end before the first junction (organic gates meet a junction 4 m inside the edge). Proposed G02c-03: ramps through the first junction.
- **Screenshots (task G03c-02):**
  - ![Seed 6202](../assets/screenshots/procedural-mini-world/g03c-02-seed6202-intercity-attempt.png) seed 6202, step 16, Fez × Chicago, layers unconnected ends / labels / encounter;
  - ![Long section](../assets/screenshots/procedural-mini-world/g03c-02-controlled-cross-ramp-long-section.png) controlled fixture, seed 6201.
- **Review status:** Pending review. Note: [G03c-02](./A-City-of-Cities/G03c-02-Inter-City-Road-Connection.md).
- **Next single task:** G03c-03 Phase A (user instruction).

### G03c-03 — Urban interface (Phase A)

- **Date / Stage / Single question:** 2026-11-03 / G03 / Is the Chicago height drop a chunk reset or a gradient, and does the city keep one morphology across chunks?
- **Gate:** G02c pass; G03c-01 pass; G03c-02: no verified inter-city connection, so the inter-city part is classification only.
- **Changed:** new `UrbanMorphologyField.js` (analysis), `verify-urban-interface.mjs`, evidence `urban-interface.json`; no generator changed.
- **Result:**
  - The case is reproduced (core 171 m, growth 38 m).
  - At equal distance from the inherited centre the two sides differ by 0.8 m or less beyond 400 m (−4.5 m in the 300–400 m ring).
  - Cause: the Chicago rule concentrates height in one 220 m centre, so the city is a 19–23 m plateau beyond 450 m. Not a reset.
  - Lineage: 41,755 of 41,755 heights reproduced exactly from the rule.
  - 18 of 20 same-city edges read continuous; the flagged one is explained by 92 buildings vacated by ramp corridors.
  - Core lineage stable after growth and after save / load.
  - Interfaces: A 0, B 3, C 1, D 7. No public space (no verified connection).
- **Screenshots (seed 6202, Chicago, task G03c-03):**
  - ![Profile](../assets/screenshots/procedural-mini-world/g03c-03-chicago-height-profile.png)
  - ![Axonometric](../assets/screenshots/procedural-mini-world/g03c-03-chicago-axonometric.png)
- **Open issues:**
  - the single-centre rule (a DNA decision);
  - corridor vacancies;
  - no viewer layer for the field;
  - Inspector needs-review items.
- **Review status:** Pending review. Note: [G03c-03](./A-City-of-Cities/G03c-03-Urban-Interface.md).
- **Next single task:** VIS-01a (user instruction).

### VIS-01a — Single growth event timeline

- **Date / Stage / Single question:** 2026-11-03 / visualisation / Can one real growth event be followed stage by stage, from real data, without the picture claiming more than the data holds?
- **Changed:** new `GrowthReplay.js`, `ReplayController.js`, `verify-growth-observatory.mjs`, evidence `growth-observatory.json`; `main.js` (`&replay=N`, road click). No generator changed; WEB-01 untouched.
- **Event:** seed 6202, step 1, Chicago c_1_2 → c_1_3, 6 % ramp plan; equal to the Node reference.
- **Result:** 8 stages, each labelled:
  - recorded: before, site, front, roads, commit;
  - reconstructed: blocks, parcels;
  - presentation: building order.

  Six speeds, play / pause / seek, Inspector with source, road origin on click. Browser: 16 of 16 checks; seeking regenerates nothing; 4× plays at the right rate; 0 errors.
- **Screenshots (seed 6202, step 1, chicagoGrid, fixed top camera):**
  - ![Front](../assets/screenshots/procedural-mini-world/vis-01a-stage3-front.png)
  - ![Roads](../assets/screenshots/procedural-mini-world/vis-01a-stage4-roads.png)
  - ![Buildings](../assets/screenshots/procedural-mini-world/vis-01a-stage7-buildings.png)
  - ![Commit](../assets/screenshots/procedural-mini-world/vis-01a-stage8-commit.png)
- **Open issues:**
  - ramps hard to read at this camera;
  - the real pointer click is not automated;
  - other viewer verifiers not re-run;
  - VIS-01b–d not started (stop condition).
- **Review status:** Pending review. Note: [VIS-01](./A-City-of-Cities/VIS-01-Procedural-Growth-Observatory.md).
- **Next single task:** review VIS-01a, then VIS-01b.

### G02c-03a — Intersection-aware ramp

- **Date / Stage / Single question:** 2026-11-04 / G02 / Can a ramp pass one real junction, with every road at that junction sharing its height and the graph intact, without touching committed buildings?
- **Gate for G02c-03b:** this entry. G02c-03b was requested next, but its brief stops at an unverified G02c-03a, so only G02c-03a was finished.
- **Changed:** `RoadRampPlanner.js` (single-junction plan, level zone, impact report, node heights along ramps), new `ConnectionOverlay.js`, `junctionFixture.js` (TEST ONLY), `verify-junction-ramp.mjs`, evidence `junction-ramp.json`; option plumbing in `MorphologicalGrowth.js`, `RoadGrowthFrontAdapter.js`, `WorldGrowthController.js`, `WorldContext.js`, `main.js`; `RampView.js` (junction status); Inspector review record (`algorithm-review.json`, AI re-read only).
- **Parameters (assumptions):** level zone 8 m each side of the junction, straight continuation within 30°, 21 junction heights tried; G02c-02 grades and limits unchanged.
- **Result:**
  - Fixture: feasible case accepted (junction raised 20 → 20.75 m, max 5.8 %); seam 8 m and 20 m branches refused with reasons.
  - Replay 6202: accepted 51 → 62 (11 through a junction), chunks without a parent join 4 → 0, Chicago and Manhattan 6 of 6 chunks reachable.
  - Free growth: 6201 7 → 19 steps (stalled at 20), 6202 12 → 30, 6203 1 → 30 (budgets 12 and 30).
  - Committed chunks changed 0 everywhere; junction height spread at most 0.0045 m; node / road gaps at most 0.046 m (tolerance 0.05); max grade 7.36 % (limit 7.5 %).
  - New candidates excluded about 2 %.
  - Browser: real clicks on a junction and a ramp, overlay on / off, timeline, impact off / on, 0 errors.
  - Determinism and save / load pass; option off equals G02c-02.
- **Regressions:**
  - G02c-01, G02b, G03b (Node) pass.
  - G02, G03a, G02b, G03b page verifiers pass.
  - **G01 page verifier fails, pre-existing:** its saved state predates two empty fields added by G02b. Not changed.
  - VIS-01a passes 16 / 16.
  - G03c full verifiers not re-run.
- **Screenshots (seed 6202, step 2, Manhattan c_-4_0 → c_-3_0, junction 16):**
  - ![Top](../assets/screenshots/procedural-mini-world/g02c-03a-overlay-top.png)
  - ![3D](../assets/screenshots/procedural-mini-world/g02c-03a-junction-3d.png)
  - ![Profile](../assets/screenshots/procedural-mini-world/g02c-03a-junction-pick-profile.png)
  - ![Impact on](../assets/screenshots/procedural-mini-world/g02c-03a-building-impact-on.png)
- **Open issues:**
  - one junction only;
  - overlay marks whole edges;
  - about 2 % candidates excluded;
  - three cities still do not grow;
  - Chicago Hierarchical Polycentricity recorded as a Proposed Design Decision, not implemented.
- **Review status:** Pending human spatial review. Note: [G02c-03a](./A-City-of-Cities/G02c-03a-Intersection-Aware-Ramp.md).
- **Next single task:** human review, then G02c-03b.

### G02c-R — Road growth milestone review

- **Date / Stage / Single question:** 2026-11-04 / G02 / Does the road system support continuous, terrain-aware and morphologically meaningful urban growth?
- **Changed:** no generator code. Added test scripts `review-road-growth.mjs`, `review-road-growth-browser.mjs` and `render-road-review-board.mjs`; evidence `road-growth-review.json`, `road-growth-review-browser.json` and `world-6202-g02c-review-state.json`.
- **Parameters:** grade baseline 6 %, junction ramps on, budget 60 steps, seeds 6201 / 6202 / 6203.
- **Result:**
  - Joins continuous (residual 0).
  - Aligned same-city ends joined, seed 6202 replay: 36 → 51 → 62 of 97 (G02c-01 → 02 → 03a).
  - Free growth: 107/150, 421/634 and 290/433 aligned ends joined.
  - Steps reached: 19 / 60 / 41.
  - Committed chunks and buildings changed 0; new candidates excluded about 2.4 %; max grade 7.36 %.
  - Determinism and save / load pass.
- **Defects (recorded, not fixed):**
  - Accepted chunks carry street pieces with no road link: Manhattan 14 and 15 components, Chicago 6203 8. The cause is the base grid on split land; validation needs one join only.
  - The Amsterdam 6203 core has 0 road edges and no warning.
  - G02c-03b NOT IMPLEMENTED.
- **Screenshot:** ![Junction pick](../assets/screenshots/procedural-mini-world/g02c-r-junction-pick-debug.png). Seed 6202, step 2, Manhattan c_-4_0 to c_-3_0, junction ramps on, real click on junction 16. Review Board: Pending (not rendered).
- **Review status:** Recommendation CONDITIONAL GO. Pending human review (5 items). Report: [G02c-R](./A-City-of-Cities/G02c-ROAD-GROWTH-MILESTONE-REVIEW.md).
- **Next single task:** human review; G03c-02 not started.

### G02c-R1 — Network integrity gate

- **Date / Stage / Single question:** 2026-11-04 / G02 / Can growth refuse chunks whose roads cannot be traced to the city root, and explain every piece it keeps?
- **Changed:**
  - new `NetworkIntegrity.js` and `NetworkIntegrityView.js`;
  - option plumbing in `RoadGrowthFrontAdapter.js`, `WorldGrowthController.js`, `WorldContext.js`, `main.js`;
  - verifiers `verify-network-integrity.mjs` and `verify-network-integrity-browser.mjs`.
- **Parameters:** 1 public rule, `geographicIsolation: record | reject`. Classes use the DNA's `maxSlopeDeg` and water.
- **Result:**
  - Root cause: grid lines cut by terrain, plus validation that needed one join. 6202: 12 orphan + 1 slope piece; 6203: 19 orphan + 2 slope; none separated by water alone.
  - With the gate: every root-reachable ratio is 1 on 6202 (60 steps) and 6203 (30 steps); steps reached are unchanged. 6203 valid commit rate 0.714 → 0.638.
  - 6201: 0 refusals.
  - Stability and save / load pass. Browser 9 of 9.
- **Screenshot:** ![After](../assets/screenshots/procedural-mini-world/g02c-r1-component-map-after.png). Seed 6202, Manhattan, 60 steps, gate on; refused cells `c_-4_-3` (step 45) and `c_-3_-1` (step 43).
- **Review status:** Pending human review. Note: [G02c-R1](./A-City-of-Cities/G02c-R1-Network-Integrity.md).

### P00a — Generative causality audit

- **Date / Stage / Single question:** 2026-11-04 / P-Series / Who decides where a city grows, and why?
- **Changed:** no generator code. Added read-only scripts `audit-growth-causality.mjs` and `capture-growth-causality.mjs`; records `growth-causality-audit.json` and `growth-causality-capture.json`.
- **Result:**
  - The scheduler picks a 1024 m cell, then a full DNA template is generated there. In the traced event (6202 step 2), 148 grid edges were generated and 1 road joined.
  - Terrain enters as a cell summary before generation, and as cuts, ramps and refusals after.
  - Feedback is limited to ports, the bid divisor and compactness.
  - Whole chunks discarded after generation in 12 steps: 3 / 1 / 6 (6201 / 6202 / 6203).
  - No seed-specific rule was found.
- **Screenshot:** ![Front](../assets/screenshots/procedural-mini-world/p00a-3-growth-front.png). Seed 6202, Manhattan, step 2, recorded growth front.
- **Review status:** Pending human review. Three changes and P00b are Proposed. Note: [P00a](./A-City-of-Cities/P00a-GENERATIVE-CAUSALITY-AUDIT.md).
- **Next single task:** human review; then P00b only if accepted.

### P00b-01 — Minimal autonomous road growth

- **Date / Stage / Single question:** 2026-11-04 / P-Series / Can one city grow its roads segment by segment from real fronts on a continuous terrain field, evaluating every candidate before commit, with chunks as storage only?
- **Changed:**
  - new isolated folder `experiments/p00b-road-front/` (`environment.js`, `roadGrowth.js`, `index.html`, `main.js`);
  - `scripts/verify-p00b-road-front.mjs`;
  - record `experiments/p00b-road-front/evidence/road-front-growth.json`.
  - No legacy file changed.
- **Parameters:** worldSeed, maxGrade 0.08, directionalPersistence 0.7, terrainSensitivity 0.6, branchingTendency 0.4, segmentLengthM 120.
- **Result:**
  - 30 of 30 decisions committed on 6201 / 6202 / 6203; road length 3.70 / 3.72 / 3.92 km.
  - Root-reachable ratio 1; 0 full chunk discards; grade is the main refusal.
  - Deterministic; history replay rebuilds the graph; Chrome reproduces the Node signatures (after a sampling-count fix).
  - Every public parameter changes the result.
- **Screenshot:** ![Evaluation](../assets/screenshots/procedural-mini-world/p00b-01-event-3-evaluation.png). Seed 6202, p00b-city-1, step 3, phase 3, front:2:tip.
- **Review status:** Pending human review. Not committed. Note: [P00b-01](./A-City-of-Cities/P00b-01-MINIMAL-AUTONOMOUS-ROAD-GROWTH.md).
- **Next single task:** human review; P00b-02 (Proposed).

### P00b-02a — Parameter sensitivity (with P00b-01R grade fix)

- **Date / Stage / Single question:** 2026-11-04 / P-Series / How do directional persistence and branching tendency change the measured morphology of the grown road network?
- **Changed:**
  - new `gradeEvaluator.js`, `metrics.js`, `matrix.html` / `matrix.js`;
  - frozen `versions/roadGrowth-p00b-01.js`;
  - `roadGrowth.js` uses the evaluator;
  - `environment.js` gained `point()`;
  - scripts `run-p00b-parameter-sweep.mjs` and `verify-p00b-parameter-sweep-browser.mjs`.
  - No legacy file changed.
- **Parameters:** P and B at 0.1 / 0.5 / 0.9; fixed grade 8 %, terrain sensitivity 0.6, segment 120 m; 40 decisions; seeds 6201 / 6202 / 6203.
- **Result:**
  - Grade gate passed: 0 violations at 0.5 m; contact ≤ 3 mm.
  - 27 of 27 runs; root-reachable 1; 0 chunk discards; deterministic; Chrome equals Node 27 of 27.
  - Persistence: tip direction change 25° → 11°; orthogonal coherence 0.10 → 0.24.
  - Branching: junctions per km 0.8 → 2.9; cycle rank 0.9 → 8.9 (all from joins); extent halves.
  - 1 stall.
- **Screenshot:** ![Board B](../assets/screenshots/procedural-mini-world/p00b-02a-board-b-seed6202.png). Seed 6202, 3 × 3 matrix, 40 decisions per cell.
- **Review status:** Pending human review. Not committed. Note: [P00b-02a](./A-City-of-Cities/P00b-02a-PARAMETER-SENSITIVITY.md).
- **Next single task:** human review; P00b-02b (Proposed).

### P01-00 — Road-to-plot architecture and geometry audit

- **Date / Stage / Single question:** 2026-11-04 / P-Series / How can a real RoadGraph become blocks, parcels and buildings without a chunk template deciding the form?
- **Changed:**
  - new isolated `experiments/p01-road-to-plot/` (`blockContract.js` proposed interface, `cases.js`, `index.html` / `main.js`);
  - `scripts/verify-p01-road-to-plot.mjs`.
  - No legacy, P00b or G02c / G03c file changed.
- **Result:**
  - Legacy blocks treat the chunk edge as a boundary (`clipped`).
  - The parcel lot logic (frontage contact, depth) and the building footprints are reusable through an adapter; heights depend on a chunk centre.
  - Prototype checks: real tree 0 blocks; real loops faces = cycle rank in all 27 runs; fixtures B and C as expected; chunk independence; grade separation.
  - 11 of 11 checks pass.
- **Screenshot:** ![Real loops](../assets/screenshots/procedural-mini-world/p01-00-7-real-loops.png). Seed 6201, P 0.5, B 0.9, 40 decisions: 13 cycles = 13 faces = 13 blocks.
- **Review status:** Pending human review. Not committed. Note: [P01-00](./A-City-of-Cities/P01-00-ROAD-TO-PLOT-ARCHITECTURE.md).
- **Next single task:** human review; P00b-02b (Proposed).

### P00b-02b — Road intersection and emergent loop closure

- **Date / Stage / Single question:** 2026-11-04 / P-Series / Can growing roads build valid junctions with roads they meet, so loops emerge without predefined blocks?
- **Changed:**
  - new `intersections.js`, `junctionFixtures.js` (TEST ONLY);
  - `roadGrowth.js` (opt-in junctions, transaction, versions) and `main.js` (junction mode, topology and cycle views);
  - scripts `verify-p00b-junctions.mjs` and `verify-p00b-junctions-browser.mjs`.
  - Baseline unchanged (27 signatures).
- **Parameters:** six public parameters unchanged (defaults); internal rules: edge snap 0.3, arms and spacing 0.25 × segment length, height tolerance 0.05 m, crossing angle ≥ 40°.
- **Result:**
  - Fixtures A–E and rollback pass.
  - Seeds 6201 / 6202 / 6203: crossing refusals 5 / 32 / 22 → 0; valid junctions 1 / 2 / 1; cycle rank 6 / 5 / 6 → 7 / 6 / 6.
  - Root-reachable 1; 0 crossings without a junction; grade ≤ 8 %; Chrome = Node.
  - Matrix cycle rank 153 → 185.
- **Screenshot:** ![Cycle](../assets/screenshots/procedural-mini-world/p00b-02b-event-7-cycle-analysis.png). Seed 6202, step 10, T junction on e9: cycle nodes 0-1-4-11, edges e0 e3 e9 e11.
- **Review status:** Pending human review. Not committed. Note: [P00b-02b](./A-City-of-Cities/P00b-02b-ROAD-INTERSECTION-AND-LOOP-CLOSURE.md).
- **Next single task:** human review; then P01.

### P01-01a — Road-derived urban blocks

- **Date / Stage / Single question:** 2026-11-04 / P-Series / Can blocks be derived from the grown road graph as validated, traceable records that follow the growth history?
- **Changed:**
  - `roadGrowth.js` stores road width (signatures unchanged);
  - new `urbanBlocks.js`, `blockFixtures.js` (TEST ONLY), `blocks.html` / `blocks.js`;
  - `blockContract.js` handles holes (P01-00 unchanged, 9 of 9);
  - `scripts/verify-p01-blocks.mjs`.
- **Parameters:** road width 12 / 8 m by order; validity tolerances: raster 1 m, shoreline 2 m, frontage closure 2 %.
- **Result:**
  - 7 / 6 / 6 valid blocks (faces = cycle rank); 0 overlaps.
  - The ledger explains every supersession; deterministic ids.
  - Matrix: 185 of 185 valid blocks.
  - Water fixture: valid, lake as a hole.
  - Chrome = Node; 18 of 18.
- **Screenshot:** ![6201](../assets/screenshots/procedural-mini-world/p01-01a-seed6201-blocks.png). Seed 6201, junctions on, 40 decisions; colour = growth step that closed the block.
- **Review status:** Pending human review. Not committed. Note: [P01-01a](./A-City-of-Cities/P01-01a-ROAD-DERIVED-URBAN-BLOCKS.md).
- **Next single task:** human review; P01-02a.

### P01-02a — Frontage-based parcel generation

- **Date / Stage / Single question:** 2026-11-07 / P-Series / Can parcels come from the street frontage of real road-derived blocks, with local rules, instead of a chunk template?
- **Changed:**
  - new `parcels.js`, `parcelFixtures.js` (TEST ONLY), `parcels.html` / `parcelView.js` in `experiments/p01-road-to-plot/`;
  - `scripts/verify-p01-parcels.mjs`;
  - test-timing fix in `scripts/verify-p00b-junctions-browser.mjs`.
- **Parameters:** preferred frontage 15 m, preferred depth 30 m, irregularity 0.2, minimum parcel area 90 m²; raster 0.5 m on world coordinates.
- **Result:**
  - Fixtures A to G pass (rectangle, irregular / trapezoid / concave, corners, no frontage, narrow / wedge, water, cross-chunk).
  - Seeds 6201 / 6202 / 6203: 229 / 195 / 137 valid parcels; 5 / 9 / 7 in conflict; 0 overlaps.
  - Sensitivity on one real block: 174 / 118 / 69 parcels for width 10 / 15 / 25 m.
  - Chrome = Node; 22 of 22.
- **Screenshot:** ![6202](../assets/screenshots/procedural-mini-world/p01-02a-stage6-parcels.png). Seed 6202, block 76129B6E (step 28), default parameters; pink = crossed by a later road.
- **Review status:** Pending human review. Not committed. Note: [P01-02a](./A-City-of-Cities/P01-02a-FRONTAGE-BASED-PARCEL-GENERATION.md).
- **Next single task:** human review; P02-01a.

### P02-02a — Behavioral city DNA

- **Date / Stage / Single question:** 2026-11-07 / P-Series / Can one growth engine with two behavioural parameter sets give measurably different morphology on the same terrain?
- **Changed:** new `experiments/p02-city-dna/` (`cityDNA.js`, `attribution.js`, `index.html`, `dna.js`); `scripts/verify-p02-city-dna.mjs`. Generators unchanged.
- **Parameters:**
  - Chicago: P 0.9, B 0.5, segment 160 m, terrain 0.4; parcel 20 m × 40 m, irregularity 0.
  - Fez: P 0.1, B 0.9, segment 70 m, terrain 0.9; parcel 9 m × 18 m, irregularity 0.4.
  - Shared: max grade 0.08, junctions on, minimum parcel 90 m², 40 decisions.
  - Status: Hypothesis.
- **Result:**
  - 21 of 21 correctness checks (Chrome = Node); 4 pending (buildings, feedback, Tests 3 and 4).
  - Hypotheses supported 6 of 9: entropy, tip turns, block size, parcel size and frontage (3 of 3 seeds).
  - Not supported: orthogonal coherence, junctions per decision, parcel irregularity.
  - Failure case: seed 6201 Chicago stalls at step 138.
- **Screenshot:** ![Board A](../assets/screenshots/procedural-mini-world/p02-02a-board-a-network.png). Seeds 6201 to 6203, Chicago and Fez profiles, 40 decisions, junctions layer.
- **Review status:** Pending human review. Not committed. Note: [P02-02a](./A-City-of-Cities/P02-02a-BEHAVIORAL-CITY-DNA.md).
- **Next single task:** human review; P02-01a.

### P02-02b Lite — Environmental behavioral DNA (Lisbon)

- **Date / Stage / Single question:** 2026-11-07 / P-Series / Does a terrain-led DNA respond differently to the same terrain using only existing parameters?
- **Changed:**
  - `cityDNA.js`: `lisbon` profile (data only);
  - `dna.js`: `?board=cities`;
  - `scripts/verify-p02-lisbon.mjs`.
  - Generators unchanged.
- **Parameters:** Lisbon: terrain sensitivity 1.0, persistence 0.5, segment 90 m, branching 0.4, default parcels (Hypothesis). Shared hard constraints unchanged.
- **Result:**
  - 18 of 18 (Chrome = Node; no Chicago or Fez regression).
  - Terrain sensitivity alone changes choices.
  - Lisbon: fewer grade refusals than Chicago (3 of 3); lowest committed terrain cost on 2 of 3 seeds; long winding corridors, few loops.
- **Screenshot:** ![3 x 3](../assets/screenshots/procedural-mini-world/p02-02b-cities-terrain.png). Seeds 6201 to 6203, Chicago / Fez / Lisbon, 40 decisions, terrain layer.
- **Review status:** Pending human review. Not committed. Note: [P02-02b Lite](./A-City-of-Cities/P02-02b-ENVIRONMENTAL-DNA-LITE.md).
- **Next single task:** human review; P02-01a.

### P03-00 Lite — Two-city coexistence

- **Date / Stage / Single question:** 2026-11-07 / P-Series / Can Chicago and Fez grow independently in one world with the shared engine?
- **Changed:**
  - `roadGrowth.js`: three optional hooks, off by default;
  - new `experiments/p03-two-city/world.js`;
  - `dna.js` world view;
  - `scripts/verify-p03-two-city.mjs`.
- **Parameters:** minimum origin spacing 2,000 m (A); 40 steps per city; order Chicago then Fez per round.
- **Result:**
  - 31 of 31 (Chrome = Node).
  - Natural cross-city conflicts 0 on 3 seeds; controlled obstacle test 140 refusals.
  - Single-city runs unchanged.
- **Screenshot:** ![6202](../assets/screenshots/procedural-mini-world/p03-00-world-6202-all.png). World seed 6202, Chicago blue and Fez orange, terrain layer, 40 steps each.
- **Review status:** Pending human review. Not committed. Note: [P03-00 Lite](./A-City-of-Cities/P03-00-TWO-CITY-COEXISTENCE.md).
- **Next single task:** human review; P02-01a.

### R00 — Original growth recovery audit

- **Date / Stage / Single question:** 2026-11-07 / R-Series / Why does terrain appear before growth, and which original rules gave the cities their form?
- **Changed:**
  - `p00b-road-front/main.js` (terrain tiles on demand);
  - new `experiments/r00-recovery/` (diagnostic adapter and comparison page);
  - `scripts/verify-r00.mjs`.
  - No generator changed.
- **Parameters:** 1024 m tiles; same-terrain comparison in a 1024 m window; P02-02a profiles, 40 decisions.
- **Result:**
  - Terrain cause: the viewer framed the final run.
  - Fix: 9 tiles at step 0, 15 at step 30, seams 0 m.
  - Legacy grid / organic / canal identity kept on the same terrain, but 0.8-6 % of roads above 8 %; the P-Series keeps rules, loses identity.
  - 10 of 10; regression 43 of 43 and 8 of 8.
- **Screenshot:** ![6202](../assets/screenshots/procedural-mini-world/r00-compare-seed6202.png). Seed 6202, legacy (left) vs P-Series (right), Chicago / Fez / Venice, same 1024 m window.
- **Review status:** Pending human review. Not committed. Note: [R00](./A-City-of-Cities/R00-ORIGINAL-GROWTH-RECOVERY-AUDIT.md).
- **Next single task:** human review; decide R01.

### WORLD-01 — Growing world recovery

- **Date / Stage / Single question:** 2026-11-08 / WORLD / Can one terrain grow, chunk by chunk, into a continuous city landscape with the original generators?
- **Changed:**
  - `city-of-cities/WorldGrowthController.js`, `TerritoryModel.js`, `WorldContext.js`, `MorphologicalGrowth.js`, `main.js`;
  - `growing-world/WorldGrowthController.js`;
  - `scripts/verify-world-01.mjs`.
  - No generator changed.
- **Parameters:** seed 6202, Chicago (`chicagoGrid`), road-front growth, 6 % baseline ramps, continuous terrain; 1024 m chunks.
- **Result:**
  - 13 of 13: States A, B, C, D pass; seams 0 m; earlier chunks stable; replay identical; Chrome = Node; seed 6201 grows 5 steps.
  - G02 and G02b regression pass.
  - Remaining: 13 % of roads above 8 % grade.
- **Screenshot:** ![Step 5](../assets/screenshots/procedural-mini-world/world-01-state-c-step5.png). Seed 6202, Chicago, growth step 5, six chunks, axonometric view.
- **Review status:** Pending human review. Not committed. Note: [WORLD-01](./A-City-of-Cities/WORLD-01-GROWING-WORLD-RECOVERY.md).
- **Next single task:** human review; R01.

### WORLD-02 — Continuous urban growth (Manhattan and Fez)

- **Date / Stage / Single question:** 2026-11-08 / WORLD / Does the world keep growing continuously with two original urban identities?
- **Changed:**
  - `seed-terrain/NetworkGenerator.js` (optional organic start at the parent entry);
  - `city-of-cities/WorldContext.js`, `main.js`;
  - `scripts/verify-world-02.mjs`, `verify-world-01.mjs` (URL).
- **Parameters:** seed 6202 (and 6201), Manhattan and Fez, road-front growth, 6 % ramps, continuous terrain, 15 steps.
- **Result:**
  - Node 9 of 9: 17 chunks, seams 0 m, in-city road continuity, buildings inside their chunks, replay identical; identity kept.
  - Browser: 1 recorded FAIL (one `axisDeg` differs by 6e-14° between Chrome and Node; geometry identical).
- **Screenshot:** ![Step 15](../assets/screenshots/procedural-mini-world/world-02-step15.png). Seed 6202, step 15, Manhattan (blue) and Fez (orange), fixed top camera.
- **Review status:** Pending human review. Not committed. Note: [WORLD-02](./A-City-of-Cities/WORLD-02-CONTINUOUS-URBAN-GROWTH.md).
- **Next single task:** human review; grade layer.

### WORLD-03 — Venice water-land growth

- **Date / Stage / Single question:** 2026-11-08 / WORLD / Can Venice grow continuously with its original canals, islands and fabric?
- **Changed:**
  - `city-of-cities/RoadGrowthFrontAdapter.js` (canal cities in the growing world);
  - `main.js` (Venice preset, layer switches);
  - `scripts/verify-world-03.mjs`.
  - No generator changed.
- **Parameters:** Venice (`veniceWaterNetwork`), seeds 6202 and 6201, road-front growth, 6 % ramps, continuous terrain, 10 steps.
- **Result:**
  - Node 16 of 16: seams 0 m, water continuous, canals cross edges where the rule allows, roads from every parent, 0 buildings on water, replay identical.
  - Browser 3 of 4: 1 recorded FAIL (`axisDeg` rounding).
- **Screenshot:** ![Step 10](../assets/screenshots/procedural-mini-world/world-03-venice-step10.png). Venice, seed 6202, step 10, fixed top camera.
- **Review status:** Pending human review. Not committed. Note: [WORLD-03](./A-City-of-Cities/WORLD-03-VENICE-WATER-LAND-GROWTH.md).
- **Next single task:** human review.

### WORLD-04 — Final world integration

- **Date / Stage / Single question:** 2026-11-08 / WORLD / Does one entry grow a complete world (terrain, water, roads, blocks, parcels, buildings) with three City DNAs, continuously and reproducibly?
- **Changed:**
  - `city-of-cities/main.js` (three-city default, integrity gate on, Debug switch);
  - `scripts/verify-world-04.mjs`;
  - URLs pinned in `verify-world-01/02/03.mjs`.
  - No generator changed.
- **Parameters:** Manhattan + Fez + Venice, seeds 6202 / 6201 / 6203, road-front growth, 6 % ramps, junction ramps, continuous terrain, G02c-R1 gate, 20 steps.
- **Result:**
  - 35 of 38: 20 of 20 steps on all seeds; seams 0; 0 visual-only road joins; replay identical; browser equals Node except `axisDeg`.
  - FAILs: 3 shoreline buildings on water; `axisDeg`.
- **Screenshot:** ![Step 20](../assets/screenshots/procedural-mini-world/world-04-step20.png). Seed 6202, step 20, three cities, fixed top camera.
- **Review status:** Pending human review. Not committed. Note: [WORLD-04](./A-City-of-Cities/WORLD-04-FINAL-WORLD-INTEGRATION.md).
- **Next single task:** human review.

### WORLD-04b — Boundary transition

- **Date / Stage / Single question:** 2026-11-09 / WORLD / Can the edge between a dense chunk and a sparse or natural neighbour become a gradual, interwoven band instead of a hard cut?
- **Changed:**
  - New `city-of-cities/BoundaryTransition.js`;
  - 1 hook in `seed-terrain/NetworkGenerator.js`;
  - `WorldContext.js` (flag, frozen sides, band revisions);
  - `WorldGrowthController.js` (revise after commit);
  - `main.js` (on in the growing world, inter-city on);
  - `scripts/verify-world-04b.mjs`;
  - old verifier URLs pinned.
- **Parameters:** band 192 m, edgeBlend 0.6, finger wavelength 160 m, minContrast 0.15; seed 6202; Manhattan + Fez + Venice; validation case by rule (step 29, `c_-3_0` / `c_-2_0`).
- **Result:** 13 of 13.
  - Edge coverage falls 0.435 to 0.159; street ends stagger 4 to 189 m; built / open runs 6 / 6.
  - Geometry beyond the band unchanged; replay and regeneration deterministic; seams 0 m; browser equals Node at the boundary.
- **Screenshot:** ![After](../assets/screenshots/procedural-mini-world/world-04b-boundary-after.png). Seed 6202, step 29, Manhattan `c_-3_0` / Fez `c_-2_0`, transition on.
- **Review status:** Pending human review. Not committed. Note: [WORLD-04b](./A-City-of-Cities/WORLD-04b-BOUNDARY-TRANSITION.md).
- **Next single task:** human review.

### ORIGIN-01 — Origin-driven continuous growth

- **Date / Stage / Single question:** 2026-11-10 / ORIGIN / Can one origin city grow a continuous world without T / L arms and black right angles?
- **Changed:**
  - `originGrowth` flag (`WorldContext.js`);
  - origin priority (`RoadGrowthFrontAdapter.js`, `WorldGrowthController.js`);
  - links to the inherited roads first (`TunnelPlanner.js`, 1 line in `NetworkGenerator.js`);
  - new `TerrainPreview.js` (render only);
  - `main.js` `?world=origin`;
  - `scripts/verify-origin-01.mjs`.
- **Parameters:** Manhattan, seeds 6202 / 6201, road fronts, 6 % ramps, integrity gate, 20 steps.
- **Result:** 18 of 21.
  - Mean distance 3.00 → 2.28 cells; seams 0; 0 visual-only joins; replay identical.
  - FAILs: 6201 stall (site), city / nature mix, `axisDeg`.
- **Screenshot:** ![Step 20](../assets/screenshots/procedural-mini-world/origin-01-step20.png). Seed 6202, Manhattan origin, step 20, 21 regions.
- **Review status:** Pending human review. Not committed. Note: [ORIGIN-01](./A-City-of-Cities/ORIGIN-01-CONTINUOUS-GROWTH.md).
- **Next single task:** human review.

### ORIGIN-02 / 03 / 04 — City Collection, Urban DNA Library, Local DNA evolution

- **Date / Stage / Single question:** 2026-11-10 / ORIGIN / Can each growth region resolve a reproducible Local DNA (inherit, adapt, mutate) before its geometry is generated?
- **Changed:**
  - new `city-of-cities/urbanDNA.js` (registry, ids, resolver, traits);
  - adapter, `MorphologicalGrowth.js` and `WorldContext.js` wiring;
  - `main.js` collection switches and DNA debug;
  - `scripts/verify-origin-04.mjs`.
- **Parameters:** Manhattan origin; collection Manhattan + Fez; maxShareChangePerStep 0.25; minShare 0.02; seeds 6202 / 6201 / 6203; 20 steps.
- **Result:** 24 of 26.
  - Continuation 14 / 3 / 15; adaptation 6 / 2 / 5; natural mutation 0 (controlled tests pass).
  - The 24-entry library leaves the verified world unchanged.
  - FAILs: 6201 stall, height step at 2 DNA-different edges.
- **Screenshot:** ![Adaptation](../assets/screenshots/procedural-mini-world/origin-04-adaptation.png). Seed 6202, `c_-7_-1` Fez share 0.392 next to its parent.
- **Review status:** Pending human review. Not committed. Notes: [ORIGIN-02](./A-City-of-Cities/ORIGIN-02-CITY-COLLECTION.md), [ORIGIN-03](./A-City-of-Cities/ORIGIN-03-URBAN-DNA-LIBRARY.md), [ORIGIN-04](./A-City-of-Cities/ORIGIN-04-URBAN-DNA-EVOLUTION.md).
- **Next single task:** human review.

### ORIGIN-04 — Growth performance and staged reveal

- **Date / stage / question:** 2026-11-10, ORIGIN-04. Can origin growth spend less time on parcel queries and show the committed geometry in stages?
- **Reused:** parcel frontage buckets, the existing terrain debug views, and the Growth Replay building reveal order.
- **Changes:** `ParcelGenerator.js` groups bucket entries by block and reuses segment projection data. `BuildingView.js` and `city-of-cities/main.js` reveal one merged building mesh after terrain, roads, blocks and parcels. Local working tree.
- **Parameters:** Seed 6202, Manhattan origin, Manhattan + Fez, continuous terrain, baseline ramps and integrity gate.
- **Verification:** Paired Node runs with the original and updated parcel module. Median of steps 1–5 including territory refresh: 5.522 s to 4.386 s. The origin and all five committed regions kept identical signatures and attempt counts. Seed 6202 Fez and Venice origin signatures also matched.
- **Browser:** Real Grow clicks in `?world=origin&worldSeed=6202` showed all five phases in order. The Animate growth stages switch bypassed the reveal on the second click. No page errors.
- **Screenshot:** ![After the first animated growth step](../assets/screenshots/procedural-mini-world/origin-growth-animation-after.png). Seed 6202, Manhattan + Fez, step 1.
- **Open:** Generation still runs synchronously. The timings exclude the optional reveal. The full ORIGIN-04 multi-seed suite remains to be rerun after this change.


### TWIN-02 review and Class 08–10 additions plan

- **Date / question:** 2026-11-10. Bound the remaining additions using the supplied classes and finish the pending terrain/vegetation verification.
- **Course evidence:** Class 08 slides 23/26, Class 09 slides 22/31, Class 10 slides 21/27–30. The decks provide conditional assignments and examples. Proposed budgets assume 20 remaining working days.
- **Plan:** [Course additions](./A-City-of-Cities/course-addition-plan.md). Ordered work covers the current scene/loading/scale, one city road interface, one vehicle task and cargo type (cap 12), one bird species (cap 16), and integrated presentation. Runtime evolution is a stretch item.
- **Reused / changed:** Existing TWIN-02 geometry and verification. The main viewer now replays TerritoryModel history when loading a real world without saved territory analysis. The verifier supports a browser-only rerun, saves Node evidence before browser execution, and recognizes ERROR in the Grow wait.
- **Failures retained:** Initial continuation had missing territory analysis. The first repair exposed missing event replay (step 35 after 0). The final repair uses the existing TerritoryModel.build method.
- **Verification:** Four Node checks passed during this session. Final browser rerun reused configuration-matched Node evidence and passed all five browser checks. History counts passed for steps 22, 27 and 34. Restored Grow reached step 35, 37 regions, in 4570 ms. Reload reproduced vegetation hash 2389144611.
- **Timing:** Final browser load before 97.8 s, after 98.8 s, reopen 98 s. Vegetation build 665 ms. Synchronous renderer samples are recorded in the evidence and are not application frame-rate measurements.
- **Screenshot:** ![TWIN-02 after](../assets/screenshots/procedural-mini-world/twin-02-overview-after.png). Seed 6202, Manhattan and Fez, step 34, 36 regions.
- **Open issues:** Showcase geometry regeneration takes about 1.5–2 minutes. Preview palette and rectangular committed-area outline remain visible. Cross-city road joins remain zero. [TWIN-02 results](./A-City-of-Cities/TWIN-02-TERRAIN-AND-VEGETATION.md).
- **Review status:** Pending human review. Local working tree. Future additions remain proposed.

### TWIN-03 — Observation-first loading of the Manhattan x Fez showcase

- **Date / stage / question:** 2026-11-11. Course additions stage 1. Can the observation area appear early while the rest loads, without stalls and without changing the world?
- **Reused:** `WorldContext.restore` / `generateChunk` (unchanged generators), `TWIN_OBSERVE`, existing timing and signature checks, the TWIN-02 Playwright / Vite flow, and the module-worker pattern of `experiments/procedural-film/`.
- **Changed (working tree, not committed):** new `experiments/city-of-cities/chunkWorker.js`; `experiments/city-of-cities/main.js` (progressive loader, shared restore / finish steps, Grow lock, frame-gap monitor, `twinLoad` lab hook); new `scripts/verify-twin-03.mjs`.
- **Method:** A pool of module workers generates the 6 observation regions first, then the rest in growth order. Records and layers are plain data. structuredClone of real output was checked: no class instance and no function, and the signatures and vegetation are reproduced. The frontier evaluation inside the territory analysis (8.9 s on the main thread in Node) runs once in a worker. Its derivable caches (terrain probes and adapter target terrain) are copied back, and the main-thread finish takes 7 ms with an identical analysis. The camera is aimed at once and is not moved again. `&loader=serial` keeps the TWIN-01 load for comparison; `&workers=N` sets the pool size (default 6 here).
- **Seed / DNA / parameters:** 6202, Manhattan + Fez, stage after (step 34), 36 regions, 6 workers, Chrome headless with GPU, one device (i9-14900HX, 32 GB).
- **Result (second run; first run gave the same picture):**

| Measure | Serial (before) | Progressive (after) |
| --- | --- | --- |
| First region shown | 1.5 s | 2.6 s |
| Observation area complete | 85.4 s | 4.6 s |
| All regions drawn | 85.4 s | 19.1 s |
| World ready (connections + territory, Grow enabled) | 91.3 s | 25.2 s |
| Longest frame gap while loading | 3011 ms | 261 ms |

- **Checks:** 10 of 10.
  - All 36 signatures equal the saved showcase in both loaders, except the network field (known `axisDeg` rounding). The same 13 regions show a network-only load mismatch in both loaders, and serial and progressive agree including network.
  - Vegetation is identical: 21,144 instances, hash 2389144611.
  - Camera dragged and zoomed while regions 7 to 15 of 36 loaded; the loader kept that camera. Page response max 105 ms.
  - Grow was disabled until ready. Grow then reached step 35 with region `c_-4_5`, equal to the Node reference.
- **Why first region is slower:** about 1 s of worker start-up and module loading before the first region. The full load is faster because 6 regions generate in parallel. The 6.1 s frontier warm-up is now off the main thread.
- **Screenshots:** ![TWIN-03 observation area early](../assets/screenshots/procedural-mini-world/twin-03-observe-early-after.png) Observation area complete at 4.6 s, 7 of 36 regions drawn. ![TWIN-03 world loaded](../assets/screenshots/procedural-mini-world/twin-03-world-loaded-after.png) Full world ready, overview camera. Seed 6202, step 34.
- **Open issues:** Main-thread region meshes still give a few frames of 200–260 ms. The 1.2 s preview refresh after ready is unchanged. Timings are from one device; a slower laptop is Pending verification. Cross-city road joins remain zero.
- **Review status:** Pending review.
- **Next single task:** one real Manhattan–Fez road interface.

### TWIN-04 — Inter-city road connectivity (Manhattan x Fez)

- **Date / stage / question:** 2026-11-11. Course additions stage 2. Why do the two cities never join, and can one real RoadGraph join be built without faking it?
- **Root cause (replaces the TWIN-01 explanation):** terrain and water.
  - The accepted gates are passable, and the organic generator does receive them as targets.
  - But a river separates them from the newcomer's own Fez road, which starts at its parent entry. In `c_-2_0` the road starts on a 4,446-cell land patch and all 4 gates lie on the 54,928-cell patch across the water. In `c_-3_-1` the gates lie on separate 9,750- and 109-cell patches.
  - The organic strategy has no water crossing, so the path search fails. The connectivity planner had also recorded "water between (bridge policy)".
  - It was not a port mismatch, a RoadGraph merge problem, a visual-only contact or a rendering gap.
- **Change (opt-in, saved per chunk):** growth option `entryBridges`. An organic newcomer that has cross-city gates may join one gate across a river with one `bridgeCandidate` edge. It follows the rules the grid strategy already uses: at most 80 m of continuous water, abutments on passable interior land, no too-steep ground under the deck, deck grade at most 6 % (the baseline ramp profile). Joins stay few: one per shared edge, and any further gate only if its new road is at most `laneMaxLength` (320 m). The flag is stored in the chunk's growth context, so old snapshots regenerate unchanged.
- **Files (working tree, not committed):**
  - `experiments/seed-terrain/NetworkGenerator.js` (`bridgeEntries`) and `networkStrategies.js` (3 organic parameters)
  - `experiments/city-of-cities/WorldContext.js`, `MorphologicalGrowth.js`, `WorldGrowthController.js` (option and serialisation)
  - `experiments/city-of-cities/RoadGrowthFrontAdapter.js` (cache key) and `UrbanEncounter.js` (`path` also returns the route)
  - new `experiments/city-of-cities/CrossCityPathView.js` (debug layer) and `main.js` (default snapshot, debug toggle)
  - `scripts/build-twin-showcase.mjs --bridges`, new `scripts/verify-twin-04.mjs`; `scripts/verify-twin-03.mjs` now targets `&showcase=twin-01`
- **Seed / DNA / parameters:** 6202, Manhattan + Fez, the TWIN-01 run settings plus `entryBridges`. Snapshot `twin-04-manhattan-fez-6202.json`. Stage after = step 34.
- **Result:**
  - 1 recorded cross-city join at step 27 (`c_-2_1` to `c_-2_0`), with a 28 m bridge at 3.6 % grade. Height step 0 m, slope at the join 3.3 degrees, dry land.
  - The RoadGraph path from the Manhattan root to the Fez root is 6,495 m over 9 regions at the contact and after stages, and absent before contact.
  - Three gates were refused with reasons: one per shared edge, and two because their new road would be 976 m and 1,216 m (> 320 m).
- **Generation differences from TWIN-01:**
  - 34 of 36 regions are identical.
  - `c_-2_0` changed by design (bridge): roads 0.79 to 6.75 km, buildings 84 to 741; road samples inside buildings 0.
  - At step 34 the scheduler chose Fez `c_-1_-2` instead of `c_-3_-1` (a consequence of the new fronts). No unexpected difference.
- **Iterations kept on record:**
  - The first version joined all 4 gates. It traced a straight primary road about 4 m inside the Manhattan edge.
  - An edge-band cost penalty only moved that road about 48 m inland, so it was removed.
  - Joining only by lane length still left a 204 m link along the south edge. The one-join-per-edge rule removed it.
  - The edge check first used an absolute 320 m, which TWIN-01 itself nearly reaches (310 m). It now measures the increase: 310 to 375 m.
- **Verification:** `scripts/verify-twin-04.mjs` 11 of 11.
  - Replay in two generation orders, the differences classified, the RoadGraph path, the join on terrain and water, the bridge rules, morphology and buildings, and Node step 35 `c_-4_5`.
  - In the browser: the TWIN-03 loader reproduces all 36 signatures (network excluded: known `axisDeg` rounding), the page path equals Node, Grow reaches step 35, no errors.
  - Rebuilding the snapshot gives 0 differences outside timing fields.
  - TWIN-03 regression on `&showcase=twin-01`: 10 of 10.
- **Load (same session, slower machine state than the TWIN-03 entry):** TWIN-01 observation area 5.9 s, ready 36.5 s; TWIN-04 observation area 5.6 s (5 regions), ready 34.4 s.
- **Screenshots (seed 6202, step 34):**
  - ![Before](../assets/screenshots/procedural-mini-world/twin-04-join-before.png) Before: Fez `c_-2_0`, gates unjoined.
  - ![After close-up](../assets/screenshots/procedural-mini-world/twin-04-join-closeup-after.png) After, debug on: bridge (cyan), join (magenta), path (yellow).
  - ![RoadGraph debug](../assets/screenshots/procedural-mini-world/twin-04-roadgraph-debug.png) RoadGraph path, root to root.
  - ![Full world](../assets/screenshots/procedural-mini-world/twin-04-world-after.png) Full twin world.
  - Also saved: `twin-04-observe-before.png` and `twin-04-observe-after.png`.
- **Open issues:**
  - One join only. `c_-3_-1` is not in this run (the step 34 choice changed), so its tested bridges are not shown.
  - The gate approach rule that refuses a bridge at the gate itself was seen in an isolated test only.
  - `c_-2_0` now carries 741 buildings. Its west bank is reachable and filled with ordinary Fez lanes, and the upper meadow stays open.
  - Cross-city delivery is not started.
- **Review status:** Pending review.
- **Next single task:** human review of TWIN-04; then one vehicle role on this path (course additions stage 3).

### TWIN-04 presentation readiness

- **Date:** 2026-11-11. Demo configuration `?world=twin` checked in the browser: `scripts/verify-twin-04-presentation.mjs` 6 of 6 (load, camera, Grow, Reset, reload, console). Report: [TWIN-04-PRESENTATION-READINESS.md](./A-City-of-Cities/TWIN-04-PRESENTATION-READINESS.md).
- **Fixes:** in the showcase, Reset reloads the saved stage. `resetToOrigins` keeps the growth options; reset plus 34 regrown steps reproduce the showcase in Node.
- **Review status:** Pending review.

### TWIN-05 — Procedural zoning and urban-nature transition (experimental)

- **Date / question:** 2026-11-11. Can parcels take local land uses (urban, low, productive, natural) from real terrain, access and development data without changing roads or the default build?
- **Change (opt-in `&zoning=1`):**
  - New `LandUse.js` with `resolveLandUse`: slope, flood plain, arterial access, road intensity, distance from the city origin and world-coordinate noise. It acts through the existing building `ruleAt` hook.
  - New `ZoningView.js` debug layer and `landUseNoise.js`.
  - `WorldContext.js` and `main.js` carry the flag.
- **Seed / parameters:** 6202, TWIN-04 snapshot, step 34. The parameters are listed in the report.
- **Result:**
  - Manhattan: 60.3 % urban, 28.6 % low, 6.1 % productive, 5.0 % natural.
  - Fez: 83.8 % urban, 10.7 % low, 2.3 % productive, 3.1 % natural.
  - Buildings 39,589 → 30,557; none on productive or natural parcels or on water.
  - Non-building signatures are unchanged in all 36 regions, and the RoadGraph path is still 6,495 m.
  - Deterministic in both generation orders.
  - Cross-edge disagreement 16.1 % against 14.1 % inside regions.
- **Verification:** `scripts/verify-twin-05.mjs` 14 of 14. The default build is unchanged, and the TWIN-04 presentation verifier was rerun with 6 of 6.
- **Failures on record:**
  - The first version was 96 % urban (no flood or pressure term).
  - Intensity saturated because the guessed road shares were below the measured ones.
  - A `-0.00` / `0.00` centroid key mismatch in the viewer lookup was fixed.
  - A Playwright Pause click took 45 s while steps blocked the main thread; the test now uses a real mouse click.
- **Open:** the outer territory edge remains a rectangular cutoff, caused by ungrown cells and not by zoning. Productive land has no asset. Calibration covers one seed only.
- **Screenshots:** ![TWIN-05 after](../assets/screenshots/procedural-mini-world/twin-05-zoning-after.png) ![TWIN-05 close-up](../assets/screenshots/procedural-mini-world/twin-05-edge-closeup-after.png). Seed 6202, step 34, `&zoning=1`.
- **Review status:** Pending review.
- **Next single task:** human review of TWIN-05.

### TWIN-06 — Frontier-based urban growth (experimental)

- **Date / question:** 2026-11-11. Where does the rectangular city edge come from, and can growth itself avoid it?
- **Diagnosis:** road generation. The grid lattice spans the whole region, and organic lanes go to random cells anywhere in it. Parcels follow the roads, so each growth region was built up to all four sides.
- **Change (opt-in `&frontierGrowth=1`):**
  - New `FrontierGrowth.js`, applied through the network builder's growth hook. Roads of a growth region are kept within a road-distance budget from its real entries: hierarchy-weighted, varied by world noise, through-roads kept, then a connectivity pass.
  - New `FootprintMetrics.js`.
  - The flag is saved per region, kept by reset and part of the cache key.
  - A frontier land-use profile (origin weight 0.2).
  - The builder gains `--frontier`, `--seed=`, `--steps=` and `--out=`.
- **Seed / parameters:** 6202, TWIN-04 options plus `frontier`. Reach grid 800 m / organic 900 m; costs 0.6 / 1.0 / 1.2; ±45 % noise at 520 m.
- **Result:**
  - Outer boundary with buildings within 40 m of the region edge: 30.2 % → 2.3 %.
  - Roads from the outer edge inward: 0.54 → 3.81 km/km² (TWIN-04: 8.6 → 11.0).
  - Manhattan growth regions: parcel share of buildable land 0.61 → 0.26.
  - 28 steps, 30 regions.
- **Verification:** `scripts/verify-twin-06.mjs` 13 of 13.
  - The default and TWIN-05 are unchanged.
  - Replay holds in both orders, and the rebuild is identical.
  - Browser: load, Grow from the contact stage and Reset all pass.
  - The TWIN-04 presentation verifier was rerun with 6 of 6.
- **Failures on record:**
  - Stall at step 9, then at step 16: orphan pieces were fixed by the connectivity pass, and a direction bias (cross streets could not cross a region) by adjusting the costs.
  - Stall at step 29 is kept.
  - `&frontier=1` collided with the frontier-outline overlay and was renamed.
- **Open:**
  - No cross-city join in the frontier run (a grid newcomer reached the meeting cells).
  - Core regions are not pruned; their outline is still visible.
  - Calibration covers seed 6202 only; zoning was reviewed on three seeds.
- **Screenshots:** ![TWIN-06 before](../assets/screenshots/procedural-mini-world/twin-06-frontier-before.png) ![TWIN-06 after](../assets/screenshots/procedural-mini-world/twin-06-frontier-after.png). Seed 6202, same camera around Manhattan `c_-2_1`; before TWIN-04 step 34, after TWIN-06 step 28.
- **Review status:** Pending review.
- **Next single task:** human review of TWIN-06.

### TWIN-07 — Connectivity and growth recovery (frontier mode)

- **Date / question:** 2026-11-11. Why did the TWIN-06 frontier run lose the cross-city join and stall at step 28, and what is the smallest fix for each?
- **Join, diagnosis:**
  - The failure exists before pruning: a grid newcomer ignores accepted gates (its nearest line ended 33.5 m away).
  - After pruning, the gate side was removed because the gate was not a node.
- **Join, fix:** opt-in `gridGates`, the `connectGridGates` connector (land path, 200 m at most, one per edge, no crossings, split node).
- **Stall, diagnosis:**
  - At step 29, 28 of 30 candidates had "no road port on this side".
  - The two eligible candidates fail identically in TWIN-04 too.
- **Stall, fix:** opt-in `frontierPorts`, one corridor per reached side.
- **Both flags** are saved per region, so the TWIN-06 run still replays.
- **Seed / parameters:** 6202, TWIN-06 options plus `gridGates` and `frontierPorts`, 40 steps (`twin-07-manhattan-fez-6202.json`).
- **Result:**
  - Join at step 38 (Manhattan newcomer `c_1_0`, 16 m connector, height step 0 m). Path 14,547 m over 15 regions.
  - 40 steps without a stall; step 41 also commits. Seeds 6203 and 6209 also grow 40 steps.
  - Edge coincidence 10.4 % (TWIN-04 30.2 %, TWIN-06 2.3 %).
  - World ready in 27.3 s for 42 regions.
- **Verification:** `scripts/verify-twin-07.mjs` 14 of 14. Regressions: TWIN-04 presentation 6 of 6, TWIN-05 14 of 14, TWIN-06 13 of 13.
- **Failures on record:**
  - The first seed check ran with side corridors off (a flag change during the run); it was stopped and rerun.
  - Fez contacts at steps 23 and 26 were refused by grade rules.
  - On seed 6209 the interfaces were refused (45° crossing) or had no road end.
- **Screenshots:** ![TWIN-07 connection](../assets/screenshots/procedural-mini-world/twin-07-connection-after.png) ![TWIN-07 join](../assets/screenshots/procedural-mini-world/twin-07-join-closeup.png). Seed 6202, step 40, `&frontierGrowth=1`.
- **Review status:** Pending review.
- **Next single task:** human review of TWIN-07.

### SCALE-01 — Metre convention, representative dimensions, street-level camera

- **Date / question:** 2026-11-11 (chosen by the user from the checklist). Do all objects share one unit, are their sizes plausible, and can the scene be judged at human scale?
- **Change:**
  - `main.js` gains `streetView()`, the panel button "Street view (eye height 1.7 m)" and the lab hooks `streetView` / `cameraState`.
  - The overview and observation cameras restore the 5 m near plane.
  - New `scripts/verify-scale-01.mjs`.
  - The checklist gains a scale table (course-addition-plan section 4).
- **Result:**
  - 1 unit = 1 m (region 1,024 m, grid 4 m, building height = floors × floor height in metres).
  - Manhattan roads 20 / 12 m, buildings median 43 m; Fez roads 8 / 4 m, buildings median 6.4 m; trees 2–15 m.
  - The vehicle and bird rows are planned values only.
- **Verification:** 6 of 6. Street view in default and frontier modes: eye 1.7 m above the drawn road, near plane 0.3 m, observation camera restored, no errors. TWIN-04 presentation regression: see NEXT_SESSION.
- **Failures on record:**
  - The first street view was lifted 2.5 m by the orbit limit (polar ≤ 0.49π); it now looks 2° down.
  - The region choice depended on worker arrival order; it is now sorted.
  - Eye height measured over the terrain sat only 0.2 m above the drawn road (roads are drawn 1.5 m above the terrain); it is now measured over the road surface.
- **Screenshots:** ![Street view](../assets/screenshots/procedural-mini-world/scale-01-street-view-after.png) ![Street view frontier](../assets/screenshots/procedural-mini-world/scale-01-street-view-frontier-after.png). Seed 6202; default step 34 (`c_-2_1`) and frontier step 40 (`c_-2_0`).
- **Open:** roads drawn 1.5 m above the terrain look like plates at street level; untextured boxes and a black sky.
- **Review status:** Pending review.
- **Next single task:** human review of SCALE-01; then the next checklist item chosen by the user.

### WEB-PRESENTATION — Classroom showcase on a Firebase preview channel

- **Date / question:** 2026-11-11 (user request). Can the existing film site present the real world reliably in class, from a public URL?
- **Change:**
  - `?presentation=1` mode in the film (new `presentation.js` / `presentation.css`; 2 lines in its `main.js`).
  - Four chapters: two with live generation, two with real TWIN-04 to TWIN-07 and SCALE-01 captures; chapter 04 is labelled experimental.
  - The twin snapshots load through `new URL(…, import.meta.url)` so the build emits them.
  - A "Presentation" link on the home page.
  - New `scripts/verify-web-presentation.mjs`.
- **Deployment:** `firebase hosting:channel:deploy pwb-presentation-20261111 --expires 7d --project gameeeee-zc626`. Channel URL https://gameeeee-zc626--pwb-presentation-20261111-55rowtv7.web.app; live is untouched.
- **Verification:** 17 of 17 on the local `vite preview` and 17 of 17 on the hosted URL (load, play, chapters, Inspect, Explore, Fullscreen, four live worlds, no failed requests, no console errors, same hashed bundles as `dist`).
- **Load timeline (hosted twin world):** meeting edge at 6.2 s, ready at 43.8 s.
- **Screenshots:** ![Presentation chapter 03](../assets/screenshots/procedural-mini-world/web-presentation-hosted-ch3.png). Hosted, chapter 03, TWIN-04 capture of seed 6202.
- **Open:** the full twin-world load is slower when hosted than in development (cause unknown); chapters 03–04 are stills with live links.
- **Review status:** Pending review.
- **Next single task:** classroom use; then human review.

### EXP-01 — Urban Seed Playground (first human-interactive experiment)

- **Date / question:** 2026-11-12 (new research direction). Can a designer move a city origin on a fixed terrain and change the real generated morphology?
- **Change:**
  - New isolated `experiments/urban-seed-playground/`: page, worker, study adapter, suitability, comparison.
  - One Vite entry.
  - New `scripts/verify-exp-01.mjs`.
  - The origin enters the existing generators through their optional growth inputs (Fez entry start; Manhattan grid anchor) and the building height centre. No generator code changed.
- **Seed / parameters:** world seed 6202, cell (0, 0), 512 m study window, urban seed 620200, Fez (default) and Manhattan.
- **Result:**
  - Apply regenerates in 1.5 s (Fez) / 2.9 s (Manhattan); drag frames are about 1 ms.
  - Moving the origin by (+150, −110) m changes suitability 0.40 → 0.80 and the real geometry.
  - B roads on A moved by the same offset: Fez 3 %, Manhattan 74 % (the lattice is periodic; the rest is the terrain's response).
- **Verification:** 16 of 16 (reproducibility, drag, preview without regeneration, Apply, page = Node, A / B, stale requests, Reset, Manhattan, no stalls, no errors).
- **Failures on record:** two checks first compared network signatures across Node and the browser; they now use the known `axisDeg` exception (other signatures and all metrics equal).
- **Screenshots:** ![EXP-01 A and B](../assets/screenshots/procedural-mini-world/exp-01-playground-ab.png). Seed 6202, Fez A at the window centre, B at (+150, −110) m.
- **Review status:** Pending review.
- **Next single task:** human review. EXP-02 is not started.

### HYBRID-01 — Dual Mobility City (Manhattan roads and Venice canals in one editable area)

- **Date / question:** 2026-11-12 (user request). Can one urban area hold a Manhattan land-road system and a Venice canal system, with a designer-editable main road whose edits regenerate the dependent city?
- **Change:**
  - New isolated `experiments/hybrid-dual-mobility/`: page, worker, study generator and composer, route planner.
  - One Vite entry.
  - New `scripts/verify-hybrid-01.mjs`.
  - Composition runs in the existing `growth.transition` hook. Buildings use the existing `ruleAt`. No generator code changed.
  - The only new interface is a main-road planner: 8 directions, explicit straight bridges, slope ≤ 10°, span ≤ 80 m, grade ≤ 6 %.
- **Seed / parameters:** world seed 6202, cell (2, 1), 512 m study area, urban seed 620221, district 160 m, main width 20 m, baseline points (1830, 1180), (1990, 1110), (2210, 1050), (2240, 820), preset Grid-Oriented.
- **Result:**
  - Moving point 2 to (1980, 960) gives: main road 0.77 → 0.95 km, grid 2.18 → 1.85 km, parcels Manhattan / Venice 319 / 111 → 362 / 65, buildings 390 → 384.
  - Land and water share 0 nodes. All 8 bridges cross water and land on both ends. Refused crossings 0.
  - Apply takes 2.0–2.9 s; drag frames are at most 21 ms.
- **Verification:** 16 of 16 (determinism, edit, invalid rejection, separate networks, bridges, buildings and water, crossings, presets, page = Node, drag preview, invalid display, Apply, toggles, Undo / Reset, no stalls, no errors).
- **Failures on record:**
  - Two inline comments broke syntax during development.
  - The first building and road-overlap checks counted pre-existing Venice overlaps; they now separate inserted roads from Venice lanes.
  - The route panel was stale after Apply (fixed).
- **Screenshots:** ![HYBRID-01 after Apply](../assets/screenshots/procedural-mini-world/hybrid-01-d-applied-after.png). Seed 6202, cell (2, 1), point 2 moved to (1980, 960), Grid-Oriented. A to F (same camera) are in the report.
- **Open:** the baseline land network has 2 components (a 4-edge Manhattan grid fragment west of the study area, 4.3 %; first recorded as a Venice fragment, corrected in HYBRID-01.5); the grid does not cross the river.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-02 is not started.

### HYBRID-01.5 — Geometry Refinement (shorelines, waterways, road corners)

- **Date / question:** 2026-11-12 (user request). Can the HYBRID-01 shorelines, waterways and main-road corners be visibly cleaner at the same zoom without losing topology, validity, determinism or speed?
- **Root causes:**
  - Quay roads (the brown "shoreline") and canals are 4-neighbour least-cost paths on the 4 m grid, simplified at 3 m (below the step).
  - The water body was the per-cell mask drawn as pixels.
  - The main road was an 8-direction raster path.
  - White rings came from the casing-then-fill order per road piece.
- **Change (HYBRID folder only):**
  - New `geometryRefine.js`: validity-constrained string pulling plus Chaikin with fixed nodes; marching-squares water contour; metrics.
  - Refinement of Venice edges inside the existing `growth.transition` hook, with a new-crossing revert.
  - Cost-aware main-road refinement in `routePlanner.js`.
  - A connectivity guard for Venice lanes.
  - Drawing order fix.
  - `?refine=0` / `refine: false` switch.
  - New `scripts/verify-hybrid-01-5.mjs`.
- **Seed / parameters:** world seed 6202, cell (2, 1); canals tolerance 6 m, cut 8 m; roads 4.5 m, 6 m; main road 8 m, cost ≤ 110 %, cut 10 m; clearance kept up to 2 cells.
- **Result:**
  - Sharp turns ≥ 45°: canals 61 → 0, Venice 58 → 0, main 42 → 11 (Grid-Oriented), 0 with the other presets.
  - Same canal topology and 8 bridges at the same landings; land components never increased.
  - 0 new road/water, building/water or parcel defects.
  - Apply 2.9 → 2.8 s; drag frames ≤ 17 ms.
- **Verification:** 16 of 16 (`verify-hybrid-01-5.mjs`); HYBRID-01 interaction regression 16 of 16.
- **Failures on record:**
  - The first water contour used a constant value on dry cells and stayed stepped; it now interpolates the water level against terrain height.
  - The first refined Shortest Valid run lost a Venice link (3 land components); fixed by the connectivity guard.
  - The HYBRID-01 report misidentified its second component (corrected).
- **Screenshots:** ![HYBRID-01.5 refined city](../assets/screenshots/procedural-mini-world/hybrid-01-5-d-city-after.png). Seed 6202, cell (2, 1), baseline points, Grid-Oriented; before / after A–D (same camera) are in the report.
- **Open:** small notches remain on very flat banks (kept exact to the water rule); the Grid-Oriented main road keeps some 0° / 45° alternation by its cost rule.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-02 is not started.

### HYBRID-01.5b — Filled Region Boundary Refinement (water fill, shoreline, steep patches)

- **Date / question:** 2026-11-12 (user request). Why do the filled water and terrain patches still show stair steps after HYBRID-01.5, and can the fill follow a valid continuous boundary that the city's constraints also use?
- **Root cause:**
  - The continuous world passes water to the terrain layer as a Boolean (`waterSurface = elevation + 1`), so the HYBRID-01.5 contour interpolated a Boolean, and its crossings sat on the clamp.
  - The steep patches were per-pixel thresholds of the 4 m slope.
- **Change (HYBRID only):**
  - New `waterField.js`: a copy of the private water rule of `environment.js`, `phi = min(elevation − sea, (r − riverHalfWidth) · 2800)`, plus marching squares with bisection, plus `regionGeometry`.
  - Water fill and shoreline from one 2 m contour (worker, once).
  - Steep patches from a 10° slope contour.
  - `EXACT_WATER` exclusion in `hybridGenerator.js`: dead ends trimmed to 1 m, stubs under 4 m removed, buildings touching the true water removed.
  - `?fill=cell` switch.
  - New `scripts/verify-hybrid-01-5b.mjs`.
- **Seed / parameters:** world seed 6202, cell (2, 1); water lattice 2 m, 18 bisection steps; steep limit 10°; exclusion clearance 1 m, minimum edge 4 m.
- **Result:**
  - Field fidelity: 0 mismatches over 66,049 samples.
  - Water boundary deviation (mean / max) 1.43 / 3.80 m → 0.00 / 0.01 m; sharp turns 8.16 → 0 per 100 m.
  - Steep 12.12 → 1.80 per 100 m.
  - Land-road samples in the true water 13 → 0; buildings touching it 4 → 0.
  - Same topology and bridges.
  - First result 2.5 s and drag frames 17 ms, as before; layer draw 46 → 4 ms.
- **Verification:** 12 of 12; HYBRID-01 and HYBRID-01.5 verifiers 16 of 16 each on the final code.
- **Failures on record:**
  - The first exclusion left one 14 m grid stub in the water (its trimmed rest would have been 3.8 m); such stubs are now removed.
  - The first fill check relied on polygon corners and broke when full cells were merged; it now uses point-in-polygon.
- **Screenshots:** ![HYBRID-01.5b riverbank after](../assets/screenshots/procedural-mini-world/hybrid-01-5b-bank-after.png). Seed 6202, cell (2, 1), north riverbank crop of the same camera; before / after pairs for the full city, bank, bend and steep patches are in the report.
- **Open:** the water field copies a private formula (guarded by check 1); parcels near the bank still follow the 4 m generator decisions.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-02 is not started.

### HYBRID-CORE-01 — Continuous Geometry Contract (shared interfaces and quality rules)

- **Date / question:** 2026-11-12 (user request). Can the HYBRID geometry quality become a reusable, validated interface with no duplicated environment logic and without a generator rewrite?
- **Change:**
  - `environment.js`: additive `waterField` / `sampleWaterField` / `RIVER_PHI_SCALE_M`; formula unchanged.
  - New `experiments/hybrid-core/continuousGeometry.js` and `areaBoundary.js`, moved from HYBRID `geometryRefine.js` / `waterField.js` (deleted). Additions:
    - corner-by-corner validated corner cutting;
    - intentional corners (≥ 60° between ≥ 12 m runs) fixed on the raw input;
    - degenerate marching-squares crossings snapped to the vertex.
  - Study context cached per seed and cell.
  - New `scripts/capture-hybrid-core-01.mjs` and `scripts/verify-hybrid-core-01.mjs`.
  - Older verifiers repointed; the 01.5b HYBRID-01.5 signature pin removed.
- **Seed / parameters:** seed 6202 cell (2, 1) (baseline points and point 2 at (1980, 960), 3 presets); seed 99173 cell (1, 0), points (832, 192), (960, 128), (1088, 128), (1216, 64); keep-corner 60° / 12 m; other rules as in HYBRID-01.5 / 01.5b.
- **Result:**
  - Environment fingerprint identical; `waterField` = classification and levels (0 mismatches).
  - Seed 6202: all 6 scenarios valid, 0 road samples and 0 buildings in the true water; stair turns 11 → 9 and 20 → 18 (Grid-Oriented), 0 elsewhere; 1–3 intentional corners kept.
  - Seed 99173: stair turns 74 / 56 / 76 → 9 / 0 / 0; water collisions 4 + 8 → 0.
  - Performance unchanged (Apply 2.8 s, preview < 19 ms).
- **Verification:** 20 of 20; regressions HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, P00b road front 43/43 with identical signatures.
- **Failures on record:**
  - String pulling first cut an intentional 90° corner within its tolerance; corners are now detected on the raw input.
  - A ring test broke at lattice vertices exactly on the boundary; crossings are now snapped.
  - The first second-terrain check counted a pre-existing composer refusal as a new failure.
- **Screenshots:** ![HYBRID-CORE-01 full city after](../assets/screenshots/procedural-mini-world/hybrid-core-01-full-after.png). Seed 6202, cell (2, 1), baseline, Grid-Oriented; before / after crops (river, bridge, corners, grid) are in the report.
- **Open:** cost-protected stair turns on the Grid-Oriented main road; 4 m decisions inside the shared generators; only `environment.js` has an authoritative water field.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-02 is not started.

### HYBRID-02 — Interactive Crossing Control (one designer crossing anchor)

- **Date / question:** 2026-11-12 (user request). Can the designer choose where the land network crosses the canal while the engine decides how it can cross legally, with the city rebuilt?
- **Change:**
  - Local snapshot of all uncommitted work, plus protected-file hashes, before any edit.
  - New `crossingSolver.js`: deck candidates, true-water landings, hard rules, connectors to real road nodes, explicit rejections.
  - `crossing` input in `hybridGenerator.js` (inserted in the transition hook; target edges split; same crossing rules).
  - Width fix for width-less Venice secondary roads.
  - Worker `previewCrossing`.
  - Page: crossing anchor, live preview, compact panel section; Undo / Reset / Save State include the crossing.
  - New `scripts/verify-hybrid-02.mjs`.
- **Seed / parameters:** seed 6202 cell (2, 1), baseline main road; anchors (1950, 925) (demo), (2100, 1250) (default), (1900, 1100) (dry, rejected); seed 99173 cell (1, 0) anchors (816, 176) and (784, −240) (sea, rejected); rules: search 48 m, span ≤ 80 m, grade ≤ 6 %, landing clearance 1 m, bridge gap 30 m, deck 8 m, connector 6 m.
- **Result:**
  - Demo anchor: a 42 m bridge 14 m from the anchor, connectors 9 m to two new junctions.
  - Parcels 442 → 439, buildings 390 → 388; land components 2 → 2; all 8 old bridges unchanged.
  - Road / building conflicts 4 → 0 (width fix).
  - Preview about 5 ms round trip; Apply about 3.0 s.
- **Verification:** 22 of 22; regressions HYBRID-01 16/16, HYBRID-CORE-01 20/20; protected files 95/95 unchanged.
- **Failures on record:**
  - The first insertion missed the connector targets (rounded 1 cm off the road line; now a 2 cm distance tolerance).
  - The route preview drew the main road as edited when only the crossing changed (route and crossing comparisons separated).
- **Screenshots:** ![HYBRID-02 applied crossing](../assets/screenshots/procedural-mini-world/hybrid-02-d-applied-after.png). Seed 6202, cell (2, 1), Grid-Oriented, crossing anchor (1950, 925); A–F are in the report.
- **Open:** one crossing only; the preview uses the last applied network; straight decks only; the pre-existing main-bridge refusal on seed 99173.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-03 is not started.

### HYBRID-02B — Editable Bridge & Road Network (every bridge a design object)

- **Date / question:** 2026-11-13 (user request). Can every bridge of the hybrid city be selected, moved, turned, disabled, restored and connected by designer-steered approach routes, with validity enforced by the engine?
- **Diagnosis:**
  - 7 Venice bridges from the shared canal-street strategy (secondary approach paths); 1 main-road bridge from the HYBRID planner; C1 from HYBRID-02.
  - No stable ids: finalize keeps only `source`, and edge ids are array indices.
- **Change:**
  - Local snapshot plus protected hashes.
  - New `bridgeEdits.js`: tags `#B=` / `#A=` in `source`, Venice registration in the transition hook, one edit lifecycle, main-road adapter `forcedMainRoute`, registry.
  - New `editModel.js`: normalised draft.
  - `crossingSolver.js` generalised (alignment, waypoints, per-owner rules).
  - Generator: `bridgeEdits` input, `stage: 'pre'`, atomic rejection.
  - Worker: draft-network cache, `previewDraft`, `previewMain`.
  - Page: Edit Roads / Edit Bridges / View, whole-cell bridge view, selection, handles, inspector, Load State.
  - New `scripts/verify-hybrid-02b.mjs`.
- **Seed / parameters:** seed 6202, cell (2, 1). Move targets per bridge are in the report. Alignment V1848_924 60° (map test V2070_950 100°); waypoint (2170, 1185) for V2114_1148; disable V2070_950; M1 to (2140, 1077) on leg 2. Rules: Venice span 70 m, crossing / main 80 m, grade 6 %, bridge gap 30 m, landing clearance 1 m.
- **Result:**
  - All 8 original bridges moved 19–42 m with all validity rules met.
  - Disable / restore exact; approach 8 → 52 m through the waypoint.
  - Combined history deterministic; preview = Apply.
  - Selection ≤ 10 ms, bridge previews median 23 ms, draft-network build 0.8 s once per road state, Apply 2.7–2.9 s.
- **Verification:** 23 of 23; regressions HYBRID-01 16/16, HYBRID-CORE-01 20/20, HYBRID-02 22/22 (Apply timed from enable; draft builds reported separately); protected files 95/95.
- **Failures on record:**
  - Draft previews were rebuilt during road drags (now deferred to drag end).
  - The first main-bridge preview took 0.87 s (canal set now prepared after the first city).
  - Two verifier lines broken by mid-line comments.
  - A rejection test case that was actually legal (replaced by a waypoint in the river).
- **Screenshots:** ![HYBRID-02B selected bridge](../assets/screenshots/procedural-mini-world/hybrid-02b-b-select-debug.png). Seed 6202, cell (2, 1), Edit Bridges view, V1848_924 selected; A–H are in the report.
- **Open:** straight decks with ± 10° alignment; M1 cannot be disabled (approaches are the main road); one waypoint per side; one draft-network build per new road state.
- **Review status:** Pending review.
- **Next single task:** human review. No canal editing, no new City DNA, HYBRID-03 not started.

### HYBRID-03 — Editable Canal (designer canal K1 in the authoritative water)

- **Date / question:** 2026-11-13 (user request). Can the designer edit one canal and have the real urban morphology respond safely and reproducibly?
- **Diagnosis:** the 3 Venice canal edges of cell (2, 1) are river centrelines (canal-street builds canals only on analysis water regions), so no Venice canal is separable from the natural river.
- **Change:**
  - Snapshot plus protected hashes.
  - New `canalGeometry.js` and `canalField.js`: designer canal K1 as one more term of the authoritative water field (`phi_total = min(environment, canal)`), hard rules, canal planning fields, regions on `phi_total`.
  - `contextFor` in the generator (every water consumer gets the canal); K1 inserted as a canal edge joined to the river canal; new metrics.
  - Edit model and worker: canal in keys and previews, `previewCanal`.
  - Page: Edit Canal mode and panel.
  - New `scripts/verify-hybrid-03.mjs`; the 02B verifier's applied-key comparison updated.
- **Seed / parameters:** seed 6202, cell (2, 1); mouth (2090, 1212); A (2010, 1222) → (1950, 1240); B (2010, 1195) → (1950, 1195); C (2010, 1240) → (1955, 1258); width 12 m (min 8), mouth depth 2 m, reach ≥ 40 m, fold ≤ 100°, bridge-edit protection 48 m.
- **Result:**
  - Water area 34,480 → 36,048 / 36,016 / 36,048 m²; navigable 587 → 760 m.
  - Blocks 48 → 49 / 48 / 48; parcels 442 → 441 / 414 / 431; buildings 390 → 398 / 366 / 381; land components 2 → 1 / 2 / 1.
  - 0 conflicts; bridges 8 valid.
  - Canal preview ≤ 10 ms; Apply 2.8–3.5 s.
- **Verification:** 18 of 18; regressions HYBRID-02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20; protected files 95/95.
- **Failures on record:**
  - The first default mouth was on the bank (rejected by the mouth rule; moved into the river).
  - The 12 m canal's navigable line hid its water fill (now drawn thinner).
  - The 02B verifier timed out on the extended draft key (comparison updated).
- **Screenshots:** ![HYBRID-03 canal B](../assets/screenshots/procedural-mini-world/hybrid-03-b-toward-grid-after.png). Seed 6202, cell (2, 1), canal B applied, study-area view; none / drag / A / B / C / invalid are in the report.
- **Open:** one branch canal with a fixed mouth and width; river canals not editable (would need an editable environment water term); no terrain carving; no automatic Venice bridges over K1.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-04 is not started.

### HYBRID-04 — Water–Road Co-Design (canal edit → crossing alternatives → designer selection → regeneration)

- **Date / question:** 2026-11-13 (user request). Can the edited canal and the land network respond to each other through a designer-controlled workflow?
- **Change:**
  - Snapshot plus protected hashes.
  - New `codesign.js` (`landGraph`, `diagnoseCanal`, `proposeCrossings`).
  - Solver `canalFilter`: a crossing bound to K1 must cross K1.
  - Co-design slot C2 `{ anchor, target: 'K1' }`.
  - Worker `proposeCrossings` on the cached draft networks.
  - Page: "Crossings over K1" (propose, select on the map, keep without, stale handling).
  - New `scripts/verify-hybrid-04.mjs`.
- **Seed / parameters:** seed 6202, cell (2, 1); K1 mouth (2090, 1212) → (1990, 1215) → (1860, 1225); C1 (1950, 925); anchors every 20 m from 30 m, decks ≥ 30 m apart, at most 4.
- **Result:**
  - Diagnosis: 3 roads (324 m) cut, 2 dead ends at the shore, 9 / 9 bridges valid.
  - 4 legal proposals with detours 445 / 332 / 260 / 188 m → 14.5–15 m.
  - A / P1 / P2: bridges 9 / 10 / 10, blocks 52 / 53 / 53, parcels 441 / 443 / 441, buildings 402 / 404 / 403; 0 conflicts; components 2 in all.
  - Proposals 0.4 s; Apply 3.0–3.7 s.
- **Verification:** 17 of 17; regressions HYBRID-03 18/18, 02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20; protected files 95/95.
- **Failures on record:**
  - Anchor spacing first produced 1 anchor (fractional distances).
  - A bound crossing re-solved over the river after K1 was removed (now must cross K1).
  - The proposal-label hit test had the wrong offset sign.
  - The reachable length read 0 on render edges (main road detected by origin now).
- **Screenshots:** ![HYBRID-04 proposals](../assets/screenshots/procedural-mini-world/hybrid-04-proposals-debug.png). Seed 6202, cell (2, 1), K1 and C1 as above, proposals P1–P4; A, selection, B and C are in the report.
- **Open:** proposal metrics are pre-repair estimates; one co-design slot; in this cell canals cause detours rather than disconnection.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-05 is not started.

### HYBRID-05 — Scenario Comparison Lab (save, restore and compare complete generated cities)

- **Date / question:** 2026-11-13 (user request). Can the designer preserve three fully generated alternatives and compare their actual spatial consequences, including complete land routes between the same places?
- **Change:**
  - Snapshot plus protected hashes.
  - New `scenario.js`: RoadGraph routing, final metrics, geometry difference, snapshot.
  - Render edges carry generator node ids; render includes block polygons.
  - Worker: exact water conflicts and `regenerate`; canal-preview fix for bound crossings.
  - Page: Scenarios panel, Compare mode, Restore / Verify / Export, scenario files through Load State.
  - New `scripts/verify-hybrid-05.mjs`.
- **Seed / parameters:** seed 6202, cell (2, 1); K1 mouth (2090, 1212) → (1990, 1215) → (1860, 1225); C1 (1950, 925); C2 none / P1 (2060, 1213) / P2 (2020, 1214); O (2030, 1184), D (2030, 1244); snap ≤ 40 m; diff step 2 m, tolerance 0.75 m.
- **Result:**
  - Routes O → D 398.7 / 126.4 / 124.4 m (offsets 4 / 17.9 m, the same in all).
  - Bridges 9 / 10 / 10, blocks 52 / 53 / 53, parcels (study) 441 / 443 / 441, buildings (study) 402 / 404 / 403; 0 conflicts.
  - Differences: +C2, 8–9 m of approach road; 102 of 104 changed parcels lie in one large block re-identified by a 0.01 m outline shift (B) or reshaped by 1 m (C).
  - Performance: capture 5–6 ms; switch about 2 ms; Verify 1.9 s.
- **Verification:** 18 of 18; regressions HYBRID-04 17/17, 03 18/18, 02B 23/23, 02 22/22, 01 16/16, CORE-01 20/20; protected files 95/95.
- **Failures on record:**
  - The page stayed at "canal invalid" after loading a K1 + C2 scenario (the preview protected the bound crossing; fixed to match Apply).
  - The block summary overwrote its counts (`undefined` in the panel).
  - The frame check first compared pixels instead of the world frame.
- **Screenshots:** ![HYBRID-05 B vs A](../assets/screenshots/procedural-mini-world/hybrid-05-b-vs-a-compare.png). Seed 6202, cell (2, 1), K1 and C1 as above, B (P1) against A, routes O → D; the other views are in the report.
- **Open:** lot differences are dominated by the parcel generator's exact block identity; one fixed access pair; scenarios live in page memory (export for persistence).
- **Review status:** Pending review.
- **Next single task:** human review. No density, land use or new canal editing started.

### HYBRID-05.1 — Stable Parcel Generation and Change Attribution

- **Date / question:** 2026-11-15 (user request). Why does one small bridge re-lay about 104 parcels, and can procedural identity persist where spatial structure persists?
- **Change:**
  - Snapshot; HYBRID-05 A / B / C exports kept as baseline.
  - New HYBRID-only `blockIdentity.js`:
    - off-grid min-hash block anchors;
    - frontage strokes at bends and T-junctions;
    - parcel anchors for building seeds.
  - `hybridGenerator.js` option `parcelIdentity` (`'stable'` default, `'shape'` = HYBRID-05).
  - `scenario.js`: id-first block matching, 5 cm lot matching, change attribution, both access ratios.
  - Page panel and drawing updated.
  - New `scripts/verify-hybrid-05-1.mjs`.
- **Seed / parameters:** seed 6202, cell (2, 1); K1, C1 as in HYBRID-05; block lattice 4 m, offset (1.2763, 2.5391) m; parcel lattice 1 m, offset (0.3191, 0.6347) m; strokes ≤ 15° deflection, node degree ≤ 3; attribution radius 40 m.
- **Result:**
  - Root cause: a 0.01 m outline move gives a new block id, hence a new run-jitter stream; a new junction splits the quay edge (new sample phase and run keys). 89 of 104 changes were unexplained.
  - After: A → B / A → C / B → C changed parcels 1 / 0 / 4 (0 unexplained); C1 moved 4 m: 28 → 1; main road 30 m: 58 lots (1 unexplained, 81 m²); K2 6 m: 262 lots (0 unexplained).
  - Synthetic ±0.01 / ±0.1 m: 0 of 180 id changes.
  - Ratio audit: the denominator was the 46.2 m between snapped points; the door-to-door ratio is now added.
  - Generation within ±5 %.
- **Verification:** 20 of 20; regressions HYBRID-05 18/18, 04 17/17, 03 18/18, 02B 23/23, 02 22/22 (check N6 updated: buildings may now stay unchanged when no affected lot carries one), 01 16/16, 01.5b 12/12, CORE-01 20/20, 01.5 15/16 (check 12 fails on the refine-off NETWORK signature, 57509F68 vs the recorded 9DDC91B1; pre-existing; CORRECTED by the HYBRID-06 audit: introduced by HYBRID-02B's bridge-identity tags in the edge source text, metadata only, geometry identical; the check now compares the tag-free network and passes 16/16); protected files 95/95.
- **Failures on record:**
  - Block anchors alone left 41 changed lots (the split quay edge re-phased the whole street; strokes fixed it).
  - Phase-anchored stroke lead-ins were tried and removed (no effect).
  - The first lattice (4 i + 2) sat on the outline grid: 13 of 185 id flips at ±1 cm (fixed by off-grid offsets).
  - The comparison's 0.1 m polygon key flipped on a 1 cm move (5 cm matching added).
  - Unexplained lots after the main-road edit were traced to the main road's own rerouted frontage (class "along a changed street").
- **Screenshots:** ![HYBRID-05.1 B vs A after](../assets/screenshots/procedural-mini-world/hybrid-05-1-b-vs-a-after.png). Seed 6202, cell (2, 1), K1, C1, B (P1) against A, same camera as `hybrid-05-b-vs-a-compare.png` (before).
- **Open:** sequential frontage subdivision still re-cuts a whole run when its start changes (reported as propagation; the fix would need an opt-in in the shared parcel generator); identity-only parcel id changes (about 15) are counted.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-06 is not started.

### HYBRID-06 — Local Density Control (paint density; the City DNA decides how it is built)

- **Date / question:** 2026-11-15 (user request). Can a designer paint local development intensity and get a deterministic city with real building changes while roads, water, bridges and the rest of the fabric stay stable?
- **Phase 0:** HYBRID-01.5 check 12 audited.
  - The refine-off network signature changed only by HYBRID-02B's `#A=` / `#B=` identity tags (the network hash includes the edge source text). Without them: 9DDC91B1 = HYBRID-01.
  - Snapshots: pre-02 and pre-02B give 9DDC91B1, pre-03 gives 57509F68.
  - The check now compares the tag-free network; the HYBRID-05.1 records are corrected.
- **Change:**
  - New `densityField.js` (stroke field, rule and lot-target modulation, metrics).
  - Generator: `density` input, urban-stage cache (density-only Apply regenerates lots and buildings), render buildings with floors and area.
  - Edit Density mode with brush and preview.
  - Density in the draft key (only when present), Save / Load, scenarios, Verify; Compare shows height-only changes.
  - New `scripts/verify-hybrid-06.mjs`.
- **Seed / parameters:** seed 6202, K1, C1 (1950, 925); B (2012, 1068) r 60 m +0.8; C (1935, 1218) and (2035, 1214) r 55 m −0.8; occupancy, depth ×(1 ± 0.5 d), floors ×(1 ± 0.5 d), sparser lot frontage ×(1 + 0.6 |d|).
- **Result (inside the brush):**
  - B: buildings 28 → 29, floor area 94,649 → 107,670 m², FAR 18.96 → 21.57, mean floors 26.5 → 30.0; 0 changes outside.
  - C: buildings 31 → 21, lots 38 → 30, coverage 0.710 → 0.634, FAR 16.78 → 14.00, mean footprint 121 → 159 m²; 17 changes outside, within 24 m of the edge.
  - Network / blocks / bridges / water identical. Density Apply 1.47–1.55 s (worker) vs 2.45–2.52 s full.
- **Verification:** 19 of 19; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20); protected files 95/95.
- **Failures on record:**
  - Narrower lots for "denser" fell below the DNA minimum area (17 → 14 lots), so they were dropped.
  - Apply stayed disabled after painting (bridge-preview key included density).
  - A density scenario was a duplicate of A (scenario key without density).
  - Verify regenerated without density.
  - The first DNA test assumed Venice-zone buildings ≤ 9 floors, but edge lots carry the Manhattan rule even in A.
- **Screenshots:** ![HYBRID-06 C vs A](../assets/screenshots/procedural-mini-world/hybrid-06-c-vs-a-compare.png). Seed 6202, cell (2, 1), K1, C1, C (two −0.8 strokes along K1) against A, same camera; the other views are in the report.
- **Open:** run-level spill of lot widening (per-run target in the shared parcel generator); "denser" mostly adds height where lots are full; both experiments are in the Manhattan rule zone.
- **Review status:** Pending review.
- **Next single task:** human review. HYBRID-07 is not started.


### HYBRID-07 — Spatial Urban DNA Mixing (Manhattan and Venice rules blended in one area)

- **Date / question:** 2026-11-15 (user request). Can a designer change the Manhattan / Venice influence inside one shared urban area and get real, deterministic, valid morphology changes, independent of density, with the infrastructure fixed?
- **Step 00:** HYBRID-06 confirmed complete first (19/19, all regressions, build).
- **Change:**
  - New `dnaField.js` (world-space DNA strokes on the HYBRID-06 brush engine; building weight with the district as baseline, lot weight with Venice grain as baseline; rule and lot-target blending; morphology metrics).
  - Generator: `dna` input, DNA first then density, lot cache for buildings-only edits.
  - Edit DNA mode (toward Manhattan / Venice, Reset to Baseline, radius, strength, traits painted, preview).
  - DNA in the draft key, Save / Load, scenarios, Verify, Compare.
  - New `scripts/verify-hybrid-07.mjs`.
- **Seed / parameters:** seed 6202, K1, C1 (1950, 925); density (1925, 960) r 120 m +0.3 in every case; area = 3 × 3 strokes around (1925, 960), 45 m spacing, r 60 m; A all toward Manhattan, B all toward Venice, C alternating.
- **Result (same area):**
  - A: lots 91 → 65, buildings 85 → 60, mean footprint 91 → 167 m², aspect 1.78 → 1.49, floors 16.4 → 20.0, storey 3.46 → 3.52 m.
  - B: lots unchanged, FAR 11.93 → 5.00, floors 16.4 → 7.1, storey 3.34 m; nothing changes outside.
  - C: 24 Venice / 27 blended / 32 Manhattan building rules in the same blocks; values between A and B.
  - Storey height is DNA-only: a density change (0.3 → 0.9) changes it on 0 of 1,187 lots.
  - Orientation unchanged (road-driven). Roads, water, bridges, blocks identical.
  - Changes outside the area only in the 3 large blocks crossing it (shared parcel depth field, block-local height scale).
  - Buildings-only Apply 0.37 s; lot-level Apply 1.4–1.6 s; full 2.3 s.
- **Verification:** 22 of 22; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18 (after fixing a scenario-switch slowdown found by the first run, see section 6), 05.1 20/20, 06 19/19); protected files 95/95.
- **Failures on record:**
  - The first locality test assumed a 40 m spill limit; the measured block-local propagation reaches 53 m (lots) and 290 m (heights) inside three large blocks. The test now requires every outside change to lie in a block with changed lots inside the area.
  - Storey-height and DNA-weight checks first used the building centroid; the generator samples the rule at the parcel centroid.
  - A timing check first measured with the lot cache holding another scenario's lots.
  - The first regression run failed HYBRID-05 B9 (scenario switch about 38 ms instead of about 3 ms): the new scenario-table morphology row recomputed on every redraw. Now cached per result; 05 passes 18/18.
- **Screenshots:** ![HYBRID-07 A vs D](../assets/screenshots/procedural-mini-world/hybrid-07-a-vs-d-compare.png). Seed 6202, cell (2, 1), K1, C1, density +0.3, A (Manhattan-dominant) against the baseline D, same camera; the other views are in the report.
- **Open:** orientation and waterfront rules are not DNA parameters in the generators; block-local propagation in very large blocks; asymmetric lot baseline (Venice grain everywhere).
- **Review status:** Pending review.
- **Next single task:** human review. (HYBRID-08 then followed on user request.)

### HYBRID-08 — Spatial Land Use (programs on real lots: Residential, Mixed Use, Waterfront Commons)

- **Date / question:** 2026-11-15 (user request). Can a designer select real parcels, assign a program and get valid, reproducible, measurable geometry changes, without disturbing infrastructure, density or DNA?
- **Phase 0:** HYBRID-07 confirmed complete first (22/22, all regressions after fixing the HYBRID-05 scenario-switch slowdown, build).
- **Change:**
  - New `landUse.js` (overrides with lineage anchors, reconciliation, program rules, water edge, frontage access, active frontage, metrics).
  - Generator: `landUse` input; program applied after DNA and density through `ruleAt`; Commons open-space polygons; Mixed Use active frontage; reconciliation report.
  - Edit Land Use mode (click-to-select lots, assign, Restore Procedural, preview); land use in the draft key, Save / Load, scenarios, Verify, Compare.
  - New `scripts/verify-hybrid-08.mjs`.
- **Seed / parameters:** seed 6202, K1, C1 (1950, 925); density (1990, 1195) r 110 m +0.3 and DNA (1990, 1195) r 90 m −0.5 (buildings only) in every case; selection = 16 lots within 32 m of K1, centroid x 1915–1990; B north Mixed Use + south Residential, C all Waterfront Commons.
- **Result (16 lots, 2,210 m²):**
  - A: 12 buildings, coverage 0.621, FAR 12.26.
  - B: 16 buildings, coverage 0.891, FAR 17.20; Mixed Use active frontage 56.9 of 81.4 m.
  - C: 0 buildings, 2,210 m² open space in 16 polygons, 190.6 m water edge, all 16 connected to the main land network; realised FAR 0 against a density target of 0.05–0.30.
  - 0 changes outside the 16 lots. Roads, bridges, canals, blocks and lots identical. Land-use Apply 0.40 s (lots reused).
  - Reconciliation after a K1 crossing: 8 by id, 8 by anchor, 0 conflicts. An inland Commons assignment is rejected and reported.
- **Verification:** 22 of 22; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22); protected files 95/95.
- **Failures on record:**
  - Mixed Use side setback 0 put footprints on the lot edge and the generator rejected them (1 of 8 built); now 0.15 m.
  - Active frontage measured 0 with a 0.75 m tolerance (the lot boundary lies about 1 m behind the frontage line); now 1.5 m.
  - A 3 m water edge was 0 on every K1 lot (quay road between lot and water); now measured across the quay (12 m).
  - The open-space polygon used a different rounding from the render lots (one vertex 0.01 m off); now identical.
- **Screenshots:** ![HYBRID-08 C](../assets/screenshots/procedural-mini-world/hybrid-08-c-commons-after.png). Seed 6202, cell (2, 1), K1, C1, density and DNA as above, C (Waterfront Commons on the 16 K1 lots), close-up, same camera as A and B; the other views are in the report.
- **Open:** no real uses (shops, interiors) are modelled; commons are lot-shaped and not merged; access is a frontage test, not pedestrian routing.
- **Review status:** Pending review.
- **Next single task:** human review. (HYBRID-09 then followed on user request.)

### HYBRID-09 — Integrated Design Experience (one workspace for HYBRID-01…08)

- **Date / question:** 2026-11-15 (user request). Can a first-time user understand the workspace, make a multi-system intervention, see its real consequences, save alternatives and compare them, without knowing the generator internals?
- **Preflight:** HYBRID-07 and HYBRID-08 confirmed complete (22/22 each, all regressions, build).
- **Change:**
  - Grouped mode selector (Shape the city / Define urban character / Program the space / Evaluate alternatives); contextual panels per mode.
  - State bar (city / draft / scenario) and map badge + frame (generated / draft preview / invalid / generating).
  - New `consequences.js` (A direct / B secondary / C unexpected, reusing the HYBRID-05 diff and existing metrics), computed once per Apply / Undo.
  - Optional five-step guided demonstration on real inputs; map sized from the window height.
  - New `scripts/verify-hybrid-09.mjs`. No generator, worker or scenario-format change.
- **Seed / parameters:** seed 6202; session = invalid road point in the river → K1 drag → C2 (proposal P1) → DNA 3 × 3 toward Manhattan + density (1990, 1195) r 110 m +0.3 → 16 K1 lots Waterfront Commons → K1 re-edit → save, compare, verify, reload.
- **Result:**
  - Every committed city = Node.
  - Invalid draft rejected with reasons.
  - Canal: water 34,480 → 37,104 m². C2: route 398.7 → 126.4 m. DNA + density: 340 direct, 75 secondary, 0 unexpected. Commons: 2,210 m² open, realised 0 buildings.
  - K1 re-edit: 13 overrides by anchor, 3 conflicts shown.
  - Mode switch ≤ 24 ms; scenario switch ≤ 11 ms; Apply 0.6–2.6 s; consequences 29–369 ms (deferred).
- **Verification:** 14 of 14; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22); protected files 95/95 (Twin World and Film included).
- **Failures on record:**
  - The new two-row legend pushed the map below the window (sizing measured a container that grows with the map); now sized from the window height.
  - The demo first asked for crossings before the canal was applied (Apply never enabled); it now follows the HYBRID-04 workflow (canal Apply, then proposals).
  - The session test also first proposed on an unapplied canal.
  - The consequences took up to 411 ms (route computed twice, brute-force distance test); now cached and grid-indexed.
- **Screenshots:** ![HYBRID-09 G](../assets/screenshots/procedural-mini-world/hybrid-09-g-integrated-result-after.png). Seed 6202, cell (2, 1), K1 + C2, DNA and density, Waterfront Commons; integrated design result in View mode with state chips and consequences; the other six views are in the report.
- **Open:** consequence classes are co-location, not causation; consequence timing could move to the worker; no mobile layout; no 3D.
- **Review status:** Pending review.
- **Next single task:** human review. (HYBRID-10 then followed on user request.)

### HYBRID-10 — Desktop Spatial Visualization (2D Plan editor + 3D Massing view of the same city)

- **Date / question:** 2026-11-15 (user request). Can the user switch between the validated 2D editor and a consistent, readable 3D massing view of the same generated city, including scenario comparison?
- **Preflight:** HYBRID-09 confirmed complete (14/14, 13 regressions, build).
- **Change:**
  - New `massing3d.js`: read-only adapter from the render data to merged Three.js buffers, with records for testing; orthographic axonometric camera with OrbitControls; mesh cache of 6 cities with disposal; colour modes zone / height / DNA weight / land use; compare colouring against a reference.
  - Render buildings carry the generator's real ground level `base` (no signature or geometry-hash change).
  - View switch 2D Plan / 3D Massing in the workspace panel; Reset / Fit study / Fit cell; no hidden 2D redraw while in 3D.
  - New `scripts/verify-hybrid-10.mjs`.
- **Data honesty:**
  - footprints, heights, ground levels, terrain, river level and water outlines are real;
  - road profiles and bridge-deck heights are inferred (draped / 1.5 m above the landings);
  - the K1 canal bed is not excavated (water drawn at ground level, labelled).
- **Result:**
  - 3D records = render geometry: 1,197 / 1,197 buildings with real base and height, 130 / 130 roads, 8 / 8 decks, water 74,002 m² = 2D polygons.
  - K1 city: 474 ground-level canal vertices.
  - Manhattan vs Venice DNA, same camera: mean height 37.0 → 34.8 m. Commons vs developed: 16 plates, 28 ghosts.
  - Same-camera compare; cached switch 5 ms.
  - Preparation 17–51 ms per city; 2D → 3D 151 ms first, then ≤ 50 ms; 12.9 fps in software WebGL; 2D mode switch 13–32 ms.
- **Investigation:** the HYBRID-09 consequence analysis is one main-thread task of up to 473 ms after a large infrastructure Apply (54–141 ms otherwise). Recommended: move it to the worker (not done here).
- **Verification:** 10 of 10; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14); protected files 95/95.
- **Failures on record:**
  - River water was first lowered to ground level at the shorelines (waterSurface exists only on wet cells); now a polygon level from the nearest wet cells, ground level only for canal vertices without a river cell.
  - The first camera views hid K1 behind tall towers; steeper axonometric presets.
  - The first 3D switch timing included the HYBRID-05 pair difference and the hidden 2D redraw; the hidden 2D redraw is now skipped.
  - The view switch first floated over the map's corner; moved into the panel.
- **Screenshots:** ![HYBRID-10 F](../assets/screenshots/procedural-mini-world/hybrid-10-f-commons-vs-developed-after.png). Seed 6202, cell (2, 1), K1 + C1 / C2, Venice DNA, 16 K1 lots Waterfront Commons (scenario D) against the developed waterfront (B), 3D Compare; the other six views are in the report.
- **Open:** canal bed and deck heights not modelled; GPU frame rate not measured; consequence stall.
- **Review status:** Pending review.
- **Next single task:** human review. (HYBRID-11 then followed on user request.)

### HYBRID-11 — Interactive Design Showcase (Presentation Mode over real generated stages)

- **Date / question:** 2026-11-15 (user request). Can a first-time desktop user follow a design narrative on the actual hybrid city, inspect its consequences in 2D and 3D, compare reproducible scenarios and return to the full editor without losing anything?
- **Phase 0:** HYBRID-10 confirmed complete (10/10 incl. 2D / 3D consistency, 14 regressions, build).
- **Change:**
  - Presentation Mode (compact panel, large view, editor hidden).
  - Five stages generated by a new worker `story` message (the Apply path), stored as a separate scenario list: A original, B + K1, C + C2 crossing, D + DNA / density, E + 16 Waterfront Commons.
  - Replay by cuts; comparison of any two stages (2D overlay, 3D colouring, metrics side by side, direct / secondary / unexpected); six camera presets; 2D | 3D side by side.
  - 1920 × 1080 export with a caption band + metrics JSON.
  - New `scripts/verify-hybrid-11.mjs`.
- **Result:**
  - Every stage reproduced in Node (hash, metrics, route; S2–S5 signatures). Route O → D 395.1 → 398.7 (K1) → 126.4 m (C2). E vs D: 13 buildings removed, all direct.
  - Same preset = same camera on every stage, target centred.
  - Back to editor keeps the DNA draft, mode, view and scenarios.
  - First start 8.9 s (once), re-enter 0.7 s; stage switch ≤ 38 ms; first comparison of a new pair 0.7–1.1 s (cached afterwards).
- **Verification:** 9 of 9; regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18 (first run 17/18: B7 canal preview 216 ms over its 200 ms limit while diagnostic probes ran in parallel; rerun alone 18/18 at 188 ms), 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14, 10 10/10); protected files 95/95.
- **Failures on record:**
  - N1 first required identical signatures for S1. The browser worker's baseline network signature (48E935B5) differs from Node's (83597867) while blocks, lots, buildings, geometry hash and metrics are identical. This is pre-existing (in the HYBRID-01.5 evidence since HYBRID-05.1, checks 10 / 11) and documented; the root cause is open (worker start-up, keepPreCrossing, route preview and region geometry ruled out).
  - The first timing check mixed normal stage switches with first-time comparison pairs (1.06 s); they are now measured separately and reported.
- **Screenshots:** ![HYBRID-11 F](../assets/screenshots/procedural-mini-world/hybrid-11-f-synchronized-2d-3d-compare.png). Seed 6202, cell (2, 1), Presentation Mode, stage E (Waterfront Commons) against D, 2D | 3D side by side; the other six views are in the report.
- **Open:** baseline network-signature difference; first-comparison stall (worker offload recommended, as for HYBRID-09 / 10); fixed narrative.
- **Review status:** Pending review.
- **Next single task:** human review. (HYBRID-12 then followed on user request.)

### HYBRID-12 — Architectural Research & Final Validation

- **Date / question:** 2026-11-16 (user request). Does human control of the Manhattan and Venice rule systems produce distinct but spatially integrated morphologies on one site, and is that coexistence, interaction or genuine hybridization?
- **Step 00:** HYBRID-10 (10/10) and HYBRID-11 (9/9, 15 regressions, build) confirmed.
- **Change:**
  - New research runner `scripts/verify-hybrid-12.mjs` (three controlled experiments re-run on the current generator with HYBRID-04 / 07 / 08 inputs, final design, integrity, browser evidence) and read-only `scripts/diagnose-network-signature.mjs`.
  - Final design exported as scenario files.
  - Performance fix: the consequence analysis moved to `consequencesWorker.js`; opt-in `geometryDiff(..., { attribution: false })` with the default unchanged; the HYBRID-09 verifier waits for the asynchronous result.
- **Seed / parameters:** seed 6202, cell (2, 1).
  - A: K1 + C1, C2 none / P1 (2060, 1213) / P2 (2020, 1214).
  - B: K1 + C1 + density, DNA 3 × 3 at (1925, 960) all-Manhattan / all-Venice / alternating.
  - C: 16 K1 lots, procedural / Residential + Mixed Use / Waterfront Commons.
  - F: K1 + C2 (P1) + mixed DNA + density +0.3 + 8 Commons (north) / 8 Mixed Use (south).
- **Result:**
  - A: route O → D 398.7 → 126.4 (P1) / 124.4 m (P2); spans 14.5 / 15.0 m; P1 re-cuts 1 lot (6 direct changes), P2 none; components unchanged.
  - B: mixed area: 39 % of buildings are copies of a pure city (patchwork), 30 % come from blended rules, 31 % are pure-rule buildings changed by neighbours (re-cut lots, block height scale); 18 distinct storey heights; orientation unchanged (road-driven).
  - C: 12 → 16 → 0 buildings on identical lots, 2,210 m² open space in 2 separate groups (north / south of K1), 0 secondary changes.
  - F: reproduces from its file; route 395.1 → 126.4 m; 3,143 direct / 2 secondary / 0 unexpected against the baseline.
- **Interpretation:** the hypothesis is supported in a qualified form. Hybridization is real but limited to building / lot rules in the DNA transition bands; network, block structure, orientation and waterfront behaviour are inherited, not hybridized.
- **Verification:** 6 of 6; all 16 regression suites pass; HYBRID-03 18/18 in three further isolated runs; protected files 95/95.
- **Failures on record:**
  - Two isolated HYBRID-03 runs failed B7 (worst canal preview 256 / 275 ms; history 13–20 ms through HYBRID-08, 177–191 ms after HYBRID-09–11). The cause was the main-thread consequence analysis introduced in HYBRID-09. The HYBRID-11 statement that blamed parallel probes was wrong. Fixed by the consequence worker: 13–18 ms.
  - A probe was run in parallel with a regression run and code changed mid-run; that run was stopped and discarded.
  - The first DNA reading claimed a "three-band" height profile unique to the mixed city; A also has middle bands, so the text now states the measured spread.
- **Signature diagnosis:**
  - The only differing hashed field is edge 22 `axisDeg`.
  - Reproduction: `Math.atan2(80, -124)` = 2.568626510701087 (Node 24, V8 13.6) vs 2.5686265107010873 (Chrome 157), one unit in the last place.
  - Signature-only; nothing in HYBRID reads it. Not changed.
- **Screenshots:** ![HYBRID-12 final vs baseline](../assets/screenshots/procedural-mini-world/hybrid-12-final-vs-baseline-3d-compare.png). Seed 6202, cell (2, 1), final design F against the procedural baseline O, 3D Compare with the identical camera; the full set is in the evidence index.
- **Open:** first-comparison stall in Presentation (main thread); signature engine sensitivity (decision pending); one site, one seed, one brush pattern per experiment.
- **Review status:** Pending review.
- **Next single task:** human review. (FINAL-01 then followed on user request.)

### FINAL-01 — Interactive Architectural Exhibition

- **Date / question:** 2026-11-16 (user request). Can a desktop visitor understand the research, enter the working sandbox, inspect validated alternatives and return, through one coherent website faithful to the generated results?
- **Change:**
  - New Vite page `/exhibition/index.html` (01 Explore the Research, 02 Design Your City, 03 Compare the Outcomes, Limits). All numbers are read from `evidence/hybrid-12.json`; all figures are application screenshots with scenario, seed, boundary and controlled inputs.
  - Sandbox entry points `?from=exhibition`, `&load=final` (generates the exported F) and `&present=1`, plus Exhibition links in the editor.
  - Landing-page nav link; `vite.config.js` input.
  - Presentation comparison work precomputed in the consequences worker.
  - New `scripts/verify-final-01.mjs`.
- **Decisions:**
  - The network-signature algorithm is unchanged (the atan2 discrepancy is documented).
  - The first-comparison stall is fixed: 20 stage pairs are warmed in the worker; the first comparison took 7.8–14.6 ms instead of 695–1,059 ms, with no long task.
  - P1 vs P2: F keeps P1. P2 shortens the route by 2.0 m but re-cuts the 8 programmed south-quay lots (4 lots and 2 buildings change); P1 leaves the designed waterfront intact. **CORRECTED by LAB-01A / LAB-01A.1:** the 8 lots keep identical polygons with either crossing; they were re-identified (new parcel ids), not re-cut.
- **Audits:**
  - The Firebase web apiKey is a public client identifier; Firestore rules allow only the owner's `users/{uid}/terrainConfigs`; no private credentials in `dist/`.
  - `dist/` is 497 MB (11 legacy GLB models, 124 MB); the exhibition and sandbox never load them; the landing page loads them only lazily from the terrain-seam view.
- **Verification:** QA 8 of 8 on the dev server and the production build (`vite preview`); regressions all pass (HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20, 06 19/19, 07 22/22, 08 22/22, 09 14/14, 10 10/10, 11 9/9, 12 6/6 (evidence `hybrid-<task>-regression-after-final-01.json`)); build passes; protected files 95/95.
- **Failures on record:**
  - The first QA run hung waiting for lazy-loaded off-screen figures.
  - Two QA checks counted images instead of loading every tab, and expected the URL intent before it is recorded; corrected.
  - A GLB lookup was first run while the build rewrote `dist/` and was repeated on the finished build.
- **Screenshots:** ![FINAL-01 research](../assets/screenshots/procedural-mini-world/final-01-exhibition-research-after.png). Exhibition at 1920 × 1080 (production build): findings on three levels and the 83-building analysis (scenario B-C vs B-A / B-B, seed 6202); the other eight views are in the report.
- **Open:** deployment awaits explicit approval (preview channel proposed); screenshots are app captures cropped to the map; no mobile layout.
- **Review status:** Pending review.
- **Next single task:** human review. (FINAL-02 then followed on user request.)

### FINAL-02 — Production QA & Preview Readiness

- **Date / question:** 2026-11-16 (user request). Does the exhibition and sandbox work as one production website under the real Firebase Hosting rules, without performance regressions or research inaccuracies, and is it ready for a preview channel?
- **Change:**
  - `exhibition/exhibition.js`: a direct link with a hash (for example `#compare`) now opens at its chapter after the JS-rendered content exists.
  - New `scripts/verify-final-02.mjs` (6 checks against `firebase serve --only hosting` of `dist/`, local only).
- **Results:**
  - Routes, rewrite, 301 for `/exhibition`, MIME types of modules, Workers, JSON, GLB, PNG and CSS correct.
  - Journey at 1920 x 1080 and layout at 1440 x 900 pass; F opened from the exhibition equals its export (buildings `7B211C07`), also after reload.
  - Exhibition load 94 ms, no GLB on exhibition or sandbox; open F 8.9 s; 3D init 27 ms; background warm-up 20 pairs in 5.6 s with the UI responsive (stage switch 19.7 ms); first comparison 8.5-10.4 ms.
  - Pre-existing sandbox long tasks (388 ms on save, 612 ms on generation result, about 0.5 s first manual comparison) recorded, not changed: not regressions.
- **Audits:** `dist/` 501 MB (PNG 342 MB, GLB 123 MB); no private credentials; Firebase web key is public by design; cache headers proposed only.
- **Verification:** QA 6 of 6; regressions final-01 8/8, HYBRID-12 6/6 (first run: Node exited with a segmentation fault after checks A and B passed; a rerun alone passed 6/6), HYBRID-11 9/9, HYBRID-10 10/10, HYBRID-09 14/14; build passes; protected files 95/95 unchanged (incl. `NetworkGraph.js`).
- **Failures on record:** the first journey run expected Save to be enabled although F is imported as scenario F (test corrected); `firebase serve` spawned by the verifier died mid-run (now run separately and reused).
- **Screenshots:** ![FINAL-02 comparison](../assets/screenshots/procedural-mini-world/final-02-e-scenario-comparison-after.png). Production build via Firebase Hosting local server, 1920 x 1080, seed 6202: scenario F vs the procedural city, bridge C2 added. The other five views are in the QA report.
- **Reports:** [FINAL-02-EXHIBITION-QA.md](./A-City-of-Cities/FINAL-02-EXHIBITION-QA.md) · [FINAL-02-PREVIEW-DEPLOYMENT-PLAN.md](./A-City-of-Cities/FINAL-02-PREVIEW-DEPLOYMENT-PLAN.md).
- **Open:** deployment awaits explicit approval; not tested on Firebase's CDN; desktop only.
- **Review status:** Pending review.
- **Next single task:** human review. FINAL-03 is not started.

### DIRECTION-00 — Reassessment of A City of Cities

- **Date / question:** 2026-11-16 (user request). Why does the application behave like a fixed architectural editor rather than an explorable procedural world, and what is the smallest playable slice that shows discovery, spatial conflict, human intervention and continued growth?
- **Type:** design and feasibility audit; no code, generator, experiment or route changed. FINAL-02 and publication work paused.
- **Diagnosis:** HYBRID is one fixed 512 m window with an edit → Apply → compare loop; nothing is hidden, nothing grows after an edit, the edge is final. The origin world grows, but the scheduler chooses where and each step is synchronous (about 4.4 s).
- **Comparison:** A (extend HYBRID to neighbouring windows) keeps the editor experience and immediately needs cross-window regeneration; B (origin growing world as the spine, one HYBRID control applied to the next region before commit) matches the intended experience and avoids re-opening committed regions.
- **Recommendation:** B. Slice: seed 6202, Manhattan origin, Manhattan + Venice, at most 15 regions, visitor-picked growth, one intervention type (crossing first, DNA bias as fallback), fog and staged reveal; first gate in Node before any UI.
- **Acceptance:** nine experience criteria (E1–E9), including a responsive page during growth, an unscripted conflict within 6 steps, two later regions growing from the intervention, and 3 of 3 first-time users able to explain what happened.
- **Report:** [DIRECTION-00-REASSESSMENT.md](./A-City-of-Cities/DIRECTION-00-REASSESSMENT.md).
- **Screenshots:** none (text-only task).
- **Review status:** Pending review.
- **Next single task:** human review and choice of the intervention type. Implementation not started.

### EXPLORE-01 — Node feasibility gate (player-chosen growth and bridge)

- **Date / question:** 2026-11-16 (user request after DIRECTION-00). Can a player-chosen direction and a player-placed bridge drive the origin-driven growing world, with continued growth and reproducibility, before any browser work?
- **Change:** new isolated `experiments/explorable-world/` (session, `WorldContext` subclass for bridge regions through the existing `growth.transition` hook, bridge rule with the generator's existing limits) and `scripts/verify-explore-01-gate.mjs`. No existing file changed (368 hashed source files identical).
- **Seed / parameters:** 6202, Manhattan origin (-4, 0), DNA collection Manhattan + Venice, ORIGIN-04 growth options; bridge span ≤ 80 m, grade ≤ 6 %, deck within 12 m of the anchor.
- **Result:** 11 of 13. Directions differ (west blocked by water); player pick deterministic; a 41 m bridge joins 9.8 km of cut-off streets in (-5, 1) and makes (-6, 1) growable (it fails without the bridge); invalid crossings refused; seed + decisions reproduce the world; copied chain equals the original.
- **Failure:** only one region grows from the bridged land; further options are refused by the existing integrity rule (orphan road pieces) and by water splits. Re-running the generator's connectivity pass did not link the pieces. Details and options A–D in [EXPLORE-01-NODE-GATE.md](./A-City-of-Cities/EXPLORE-01-NODE-GATE.md).
- **Browser slice:** not built or run (gate rule); draft page files exist, unverified.
- **Screenshots:** none (Node-only gate).
- **Review status:** Pending review; stopped at the gate.
- **Next single task:** user decision among options A–D.

### CONCEPT-01 — Urban Futures Laboratory (concept and feasibility)

- **Date / question:** 2026-11-16 (user request). Can A City of Cities become a laboratory where a visitor states priorities, makes a real design decision, inspects measured consequences and reconsiders, without a universal quality score?
- **Type:** concept design and feasibility audit; no code, generator, HYBRID experiment, evidence or FINAL-01 exhibition changed. FINAL-02 publication work and the DIRECTION-00 / EXPLORE-01 growing-world slice are paused.
- **Framework:** three layers (Urban Priorities, Spatial Interventions, Urban Consequences); priorities never change the city; every priority maps to declared measurements or to "not measured"; no aggregate score.
- **Audit:** connectivity, one-pair road distance, coverage / FAR, morphology, programmed open space, parcel change attribution and scenario comparison are measured on generated geometry; pedestrian use, population, liveliness, boat clearance and cost are proxies or absent.
- **First experiment (Bridge Dilemma), from recorded evidence only:** unprogrammed quay (HYBRID-12 A): P2 124.4 m and 0 changes vs P1 126.4 m and 6 direct changes; F waterfront program (`hybrid-12/final-p1-vs-p2.json`): P2 re-cuts the 8 south-bank lots (12 direct changes) for 2.0 m (**CORRECTED by LAB-01A:** not re-cut; parcel ids only). The reversal is supported but confounded (different DNA, density and C1); a 3 × 2 matrix with the F context fixed is proposed, 4 of 6 cells Pending verification.
- **LAB-01 (proposed, not started):** isolated `experiments/urban-futures-lab/`, one question, crossing none / P1 / P2 × south quay procedural / programmed, new read-only 2D renderer, existing metrics and 3D view, `scripts/verify-lab-01.mjs`; Node matrix gate first.
- **Report:** [CONCEPT-01-URBAN-FUTURES-LAB.md](./A-City-of-Cities/CONCEPT-01-URBAN-FUTURES-LAB.md).
- **Screenshots:** none (text-only task); the report links the existing FINAL-01 compare capture.
- **Review status:** Pending review.
- **Next single task:** human review of CONCEPT-01. LAB-01 not started.

### LAB-01A — Controlled urban trade-off experiment (Bridge Dilemma, 3 x 2)

- **Date / question:** 2026-11-16 (user request after CONCEPT-01). With every other input fixed at F, does the best crossing (none / P1 / P2) depend on whether the south bank is programmed?
- **Change:** new `scripts/run-lab-01a.mjs` (Node only; read-only use of the HYBRID generator, scenario, consequences and land-use modules). No generator, HYBRID file or exhibition changed.
- **Seed / parameters:** seed 6202, cell (2, 1), HYBRID-01.5 v1; K1, DNA HYBRID-07 C, density +0.3 at (1990, 1195) r 110 m, no C1, north 8 K1 lots Waterfront Commons in all runs; south 8 K1 lots procedural (S0) or Mixed Use as in F (S1); O (2030, 1184), D (2030, 1244).
- **Result:**
  - 6 of 6 valid, clean (0 water / building / canal conflicts) and reproducible; P1-S1 = F (geometry hash 127e02ee); P2-S1 = FINAL-01 F with P2.
  - Invariant holds: for each crossing, S0 and S1 have identical network, blocks, parcels and lot polygons; the program changes 14 buildings on the south lots only.
  - Route 398.7 → 126.4 (P1) / 124.4 m (P2). P2 vs X0: 0 lot or building changes; P1 vs X0: 1 lot re-cut by about 1 m and 2 towers shifted by up to 1 m, outside the program lots.
  - No crossing touches a programmed lot (0 m² overlap). The FINAL-01 "8 south-bank lots re-cut" was an identity-only parcel id change ("8 by anchor" also appears with no crossing).
  - Supplementary O / D pairs: P2 is 111.7 m shorter at x = 1990, P1 is 111.5 m shorter at x = 2070.
- **Assessment:** CONDITIONAL PASS. The data is valid; the connectivity versus waterfront conflict is not supported. The revised narrative is about which destinations each bridge connects.
- **Failures on record:** a syntax error in the first landing-distance edit of the runner (fixed); the first run read P2 vs P1 as 4 re-cut lots until the per-lot check showed three 6–7 cm compounded perturbations.
- **Corrections required (not made, by scope):** FINAL-01 section 4 and `exhibition/exhibition.js` lines 68 and 80; CONCEPT-01 section 6 carries a correction note.
- **Report:** [LAB-01A-CONTROLLED-EXPERIMENT.md](./A-City-of-Cities/LAB-01A-CONTROLLED-EXPERIMENT.md) · data [LAB-01A-SCENARIO-MATRIX.json](./A-City-of-Cities/LAB-01A-SCENARIO-MATRIX.json).
- **Screenshots:** none (Node-only experiment).
- **Review status:** Pending review.
- **Next single task:** human review; decide the exhibition correction and the formal O / D set. LAB-01B not started.

### LAB-01A.1 — Research correction and O/D measurement protocol

- **Date / question:** 2026-11-16 (user request; LAB-01A accepted as CONDITIONAL PASS). Correct the disproven waterfront-conflict claim everywhere, and measure "Who is the bridge for?" with a registered, reproducible O/D protocol.
- **Change:**
  - Exhibition: experiment A and final-design readings in `exhibition/exhibition.js`, now reading the new `experiments/urban-futures-lab/evidence/lab-01a1-summary.json`.
  - Docs: FINAL-01 section 4 (original kept as withdrawn), inline corrections in FINAL-02 QA, NEXT_SESSION and this log (FINAL-01, CONCEPT-01 entries), CONCEPT-01 note.
  - Verifier: `verify-final-02.mjs` check I1 now asserts the corrected reading.
  - New `scripts/run-lab-01a1-od.mjs`.
  - No generator, HYBRID code, scenario F or HYBRID / FINAL evidence changed.
- **Cause of the error:** the 8 south-bank lots kept identical polygons but received new parcel ids; "8 by anchor" (also present with no crossing) was read as "8 re-cut".
- **Protocol (registered before routing):** anchors at the centres of the three thirds of K1 by arc length, ±30 m in z (N-E (2051.6, 1183.2), N-C (1974.9, 1186.2), N-W (1898.3, 1192.1), S-E (2051.6, 1243.2), S-C (1974.9, 1246.2), S-W (1898.3, 1252.1)); 9 pairs + historical H; `landRoute`; advantage when ≥ 10 m and ≥ 10 %; geometry against the matching X0 with 0.05 / 0.25 m tolerances.
- **Result:**
  - 8 / 8 anchors valid and stable (offset 3.2–18.6 m); 60 / 60 routes reproduced; S0 = S1 for every route.
  - P1 shorter for 1 pair (east to east, 83.2 vs 167.6 m), P2 for 3 (all from the north-bank centre), no meaningful difference for 5 (2 use no C2); H: 2.0 m.
  - Geometry vs X0: P1 1 lot + 2 buildings, P2 none; program overlap 0 m².
- **Verification:** LAB-01A runner rerun (identical apart from time fields); O/D runner twice (identical); FINAL-01 QA 8 / 8; FINAL-02 QA 6 / 6 (local `firebase serve`, nothing published); `npm run build` passes; 95 / 95 protected files; HYBRID suites not rerun (no HYBRID source changed; the HYBRID-12 verifier would overwrite evidence). QA results saved as `final-0[12]-regression-after-lab-01a1.json`; FINAL evidence and screenshots restored byte for byte.
- **Failures on record:** FINAL-02 I1 passed at first only because the corrected text still contains "re-cut"; the check was strengthened and rerun.
- **Screenshots:** ![LAB-01A.1 corrected exhibition](../assets/screenshots/procedural-mini-world/lab-01a1-exhibition-correction-after.png). Production build, seed 6202, final design reading with the correction and the O/D result.
- **Reports:** [LAB-01A1-RESEARCH-CORRECTION.md](./A-City-of-Cities/LAB-01A1-RESEARCH-CORRECTION.md) · [LAB-01A1-OD-PROTOCOL.md](./A-City-of-Cities/LAB-01A1-OD-PROTOCOL.md) · data [LAB-01A1-OD-DATASET.json](./A-City-of-Cities/LAB-01A1-OD-DATASET.json).
- **Review status:** Pending review.
- **Next single task:** human review; LAB-01B (anchor picker over the 60 recorded routes) is ready to start but not started.

### LAB-01B — Which trips does the bridge serve? (interactive research prototype)

- **Date / question:** 2026-11-16 (user request). Can a visitor choose real waterfront destinations, compare the recorded crossing alternatives on the generated map, and see why the same bridge serves different trips differently?
- **Change:**
  - New isolated `experiments/urban-futures-lab/`:
    - read-only canvas renderer, controls, 3 × 3 matrix, panels;
    - imports HYBRID `scenario.js` only to re-check `geometryHash` and `landRoute` in the page.
  - New `scripts/export-lab-01b.mjs` (exports the six LAB-01A cities' render unchanged, the worker's water regions, and `lab.json` from the O/D dataset; refuses unless every city equals LAB-01A).
  - New `scripts/verify-lab-01b.mjs`.
  - One build input in `vite.config.js`. Not linked from the exhibition.
- **Seed / parameters:** seed 6202, cell (2, 1); scenarios X0 / P1 / P2 × S0 / S1 (LAB-01A); 6 registered anchors + historical pair (LAB-01A.1); tolerances ≥ 10 m and ≥ 10 % (routes), 0.05 / 0.25 m (geometry).
- **Result:**
  - All 60 recorded states reachable by clicks.
  - Matrix: P1 shorter 1, P2 shorter 3, no meaningful difference 3, neither added crossing used 2.
  - Geometry against the matching X0: P1 1 lot + 2 buildings (non-programmed), P2 none; programmed land 0 m².
  - Crossing switch 2.6–3.7 ms; ready 650 ms (dev) / 98 ms (production preview).
- **Verification:** 15 / 15 (numbers, routes and in-page `landRoute`, snapping, nine combinations, historical pair separate, no regeneration, matrix signs and thresholds, X0 baseline, world coordinates, layouts at 1920 × 1080 and 1440 × 900, production build, no browser errors, 95 + 204 protected files); `npm run build` passes.
- **Failures on record:**
  - First suite run 14 / 15: V10 checked the P2 route against the P1 city; fixed in the test, not the page.
  - A shell-quoting error corrupted one inserted drawing function during development (repaired).
  - The first report draft had wrong category counts (corrected to 1 / 3 / 3 / 2).
- **Screenshots:** ![LAB-01B P2 shorter](../assets/screenshots/procedural-mini-world/lab-01b-p2-shorter-after.png). Seed 6202, N-C > S-C, P2, south bank Mixed Use (as F); the P1-shorter, neither-used, P1-geometry and 1440 views are in the report.
- **Reports:** [LAB-01B-INTERACTIVE-EXPERIMENT.md](./A-City-of-Cities/LAB-01B-INTERACTIVE-EXPERIMENT.md) · [LAB-01B-VERIFICATION.md](./A-City-of-Cities/LAB-01B-VERIFICATION.md).
- **Review status:** Pending review. First-time-user understanding not tested.
- **Next single task:** human review; a short session with 3 first-time users. LAB-02 not started.

### LAB-01C — First-time user test protocol (preparation only)

- **Date / question:** 2026-11-17 (user request). How should we test whether first-time visitors discover why the same bridge serves different trips in LAB-01B (comprehension, interaction, engagement, kept separate)?
- **Change:** two documents; no code, page, generator, evidence or exhibition changed.
- **Content:**
  - A 5-minute session script (intro, first contact, tasks A–C, open exploration, debrief) with neutral wording, an operation-only hint ladder and per-dimension readings.
  - Test cases from verified LAB-01B states: A N-E > S-E (P1 83.2 vs P2 167.6 m), B N-C > S-C (P2 86.8 vs P1 198.5 m), C N-W > S-C (neither used, 216.8 m).
  - An observation template separating observed behaviour from interpretation, with a cross-participant "x of 3" summary and the LAB-02 decision rules.
- **Results:** none yet. Sessions will be run separately; no participant was simulated.
- **Screenshots:** none (text-only task).
- **Reports:** [LAB-01C-USER-TEST-PROTOCOL.md](./A-City-of-Cities/LAB-01C-USER-TEST-PROTOCOL.md) · [LAB-01C-OBSERVATION-TEMPLATE.md](./A-City-of-Cities/LAB-01C-OBSERVATION-TEMPLATE.md).
- **Review status:** Pending review.
- **Next single task:** run the three sessions and fill the template. LAB-02 not started.

### GROWTH-01 — Directional urban growth (first playable prototype)

- **Date / question:** 2026-11-17 (user request). Can one mouse drag express a growth intention that the existing growing-world generator turns into a real, verifiable and reversible urban response?
- **Change:**
  - New isolated `experiments/directional-growth/` (`growthIntent.js` intention layer, `GrowthSession.js` on the unchanged EXPLORE-01 `ExplorationSession`, worker, 2D plan page).
  - New `scripts/verify-growth-01.mjs`; one build input in `vite.config.js`.
  - No generator rule copied or written. Reused unchanged: frontier evaluation, generators, integrity gate, seam records, `generateBuildings` `ruleAt` and the HYBRID-06 `modulateRule`.
- **Seed / parameters:** seed 6202, Manhattan origin `c_-4_0`, policy `GROWTH-01/v1`:
  - influence `I = exp(−(lateral/W)²) · decay`, W = clamp(0.375·reach, 80, 768) m, tail = clamp(0.5·reach, 64, 512) m;
  - candidates with I ≥ 0.25; rank = E·I·(0.5 + 0.5·score); branch at ≥ 0.6 × best and ≥ 25°;
  - E × 0.7 per committed round; stop at rank 0.2; at most 3 regions and 6 attempts per event.
  - Test drags are listed in the implementation note.
- **Result:**
  - east grows 1 region (the next is refused by the integrity rule); south 2; west is refused (water barrier); the diagonal branches (3 regions).
  - Every seam is continuous with roads paired, and every region's integrity is "connected".
  - Intensify regenerates 322 buildings in the origin region, all inside the field, with roads and parcels unchanged; growth regions are not supported (Local DNA rule not exported).
  - Undo is exact.
  - Events take 7.5–10.3 s in the page with progressive regions; max frame gap 14 ms.
- **Verification:** 15 / 15 (third run); `npm run build` passes; 360 protected files unchanged. A known Chrome / Node network-signature difference (`axisDeg` in the last digits, geometry identical) is reported.
- **Failures on record:** seven, listed in the verification note (intensify order, influence width and tail, progress message field, preview race, V11b hash criterion, refusal label).
- **Screenshots:** ![GROWTH-01 branch](../assets/screenshots/procedural-mini-world/growth-01-c-branch-after.png). Seed 6202, diagonal drag (-4096, 0) → (-2650, 1450), branch into c_-4_1 and c_-3_0, then c_-3_1; A, B, D (before / after) and E are in the verification note.
- **Reports:** [GROWTH-01-IMPLEMENTATION.md](./A-City-of-Cities/GROWTH-01-IMPLEMENTATION.md) · [GROWTH-01-VERIFICATION.md](./A-City-of-Cities/GROWTH-01-VERIFICATION.md) · [GROWTH-01-NEXT-STEPS.md](./A-City-of-Cities/GROWTH-01-NEXT-STEPS.md).
- **Review status:** Pending review. Not play-tested with people.
- **Next single task:** human review and a short play-test. GROWTH-02 not started.

### GROWTH-01A — Geometry integrity and network failure audit

- **Date / question:** 2026-11-17 (user request). Are the GROWTH-01 integrity refusals real disconnections or validation errors, and are the "disconnected rectangles" and waterfront clipping geometric faults?
- **Conditions:** the screenshots named in the brief were not attached. Equivalent test: seed 6202, Manhattan origin `c_-4_0`, drags east, north, west, south and diagonal.
- **Change:**
  - New diagnostics `scripts/diagnose-growth-01a.mjs`, `scripts/measure-growth-01a-geometry.mjs` and verifier `scripts/verify-growth-01a.mjs`.
  - In `experiments/directional-growth/`:
    - water is drawn from the generator's shoreline term at 2 m (it was the 4 m nearest-node mask);
    - a temporary `?debug=network` layer (`networkDebug.js`): road components, unmatched ports, refused pieces;
    - `?water=nearest` keeps the old drawing for evidence.
  - No shared module changed.
- **Result:**
  - **East `c_-2_0`:** genuinely disconnected. 3 orphans (489 / 188 / 164 m), all with passable land routes (40 / 312 / 208 m). The generator link pass skips pieces of 150–200 m and gives up on a straight-line water test.
  - **North `c_-4_-2`:** misclassified by the gate. The edge rule treats land reaching an edge shared with a root-connected region as connected, but across that edge the strip leads to a water-isolated piece. The corrected counterfactual gives a geographic class: it would be accepted with geographic isolation under the existing rule.
  - **Ports:** all joined at 0 m offset (13 / 13, 5 / 5).
  - **Geometry:** valid.
    - No footprint is outside its lot, overlapping another or below the shoreline.
    - Every lot fronts a road edge, and frontage and footprint axes align.
    - The gaps are rule effects: side gaps median 1.8 m; front offset 1.4 m despite `frontSetback: 0`; 8 % random vacancy.
    - 66 origin-core lots face roads the root does not reach.
  - **Morphology:** no street-wall, party-wall, block-level perimeter, corner or waterfront rule exists.
- **Verification:** 13 / 13. World hashes equal GROWTH-01 with and without the debug layer; undo is exact; replay is exact; production build passes; 360 protected files unchanged.
  - **Failure on record:** run 1 B1 failed because the north drag started off-screen after a close-up (a test sequence fault); fixed by resetting the view.
- **Screenshots:**
  - ![GROWTH-01A north refusal](../assets/screenshots/procedural-mini-world/growth-01a-north-refusal-debug.png)
  - Seed 6202, Manhattan DNA, `?debug=network`, north drag (-4096, 0) → (-4096, -2048).
  - The east debug view and the waterfront before / after are in the reports.
  - The GROWTH-01 screenshots were not rewritten.
- **Reports:** [GROWTH-01A-GEOMETRY-AUDIT.md](./A-City-of-Cities/GROWTH-01A-GEOMETRY-AUDIT.md) · [GROWTH-01A-NETWORK-FAILURES.md](./A-City-of-Cities/GROWTH-01A-NETWORK-FAILURES.md) · [GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md](./A-City-of-Cities/GROWTH-02-MORPHOLOGICAL-GRAMMAR-PROPOSAL.md).
- **Review status:** Pending review.
- **Next single task:** decide on the proposed shared-module patches (gate edge rule; generator link pass). GROWTH-02 not started.

### GROWTH-01B — Network integrity and connection repair

- **Date / question:** 2026-11-18 (user request; `NetworkIntegrity.js` and `seed-terrain` reconnection conditionally approved). Can the two GROWTH-01A network faults be repaired without weakening any constraint or changing existing scenes?
- **Change:** versioned, scoped opt-in policies (defaults unchanged); only the GROWTH session enables them (`networkPolicy: 'g01b'`; the page uses it, `?network=legacy` reproduces GROWTH-01).
  - **Validator (G01B):** a piece's land is traversed across shared edges into committed same-city regions. Classes: root / orphan / geographic slope or water / unresolved (refused).
  - **Generator (G01B):**
    - every retained piece (≥ 150 m) is a link demand;
    - a land route around water as a bounded pass-2 fallback;
    - a retry never removes a piece;
    - links anchored at their true contacts with the piece and the main network.
  - The `BuildingGenerator` envelope was not touched.
- **Root causes:**
  - C1: validator edge shortcut;
  - C2: 150–200 m pieces never linked;
  - C3: straight-line water skip;
  - C4 (new): links rejected for touching the roads they join.
- **Result (seed 6202):**
  - **East:** `c_-2_0` grows; its three orphans are linked by real roads (263.2 / 126.8 / 22.0 m, grade ≤ 0.149, none on water); the 758 m water piece stays separate.
  - **North:** `c_-4_-2` is accepted with geographic isolation. This is a classification change; its geometry is identical.
  - **South, west and diagonal:** unchanged.
  - **Origin (not regenerated):** 41 truly orphaned lots, 25 isolated-land lots (reached by the root after north growth), 0 misclassified.
- **Verification:** 18 / 18; validator-only stage 7 / 7.
  - Legacy battery identical before and after: G01 worlds for two seeds, HYBRID study network, five GROWTH-01 drags.
  - Undo and replay are exact; page = Node; the production build passes; event time × 1.004.
- **Failures on record:** water routing first took another link's corridor; a destructive retry; contact rejection (C4); T9 expectation (fixed to the measured behaviour).
- **Screenshots:**
  - ![GROWTH-01B east after](../assets/screenshots/procedural-mini-world/growth-01b-east-after-debug.png)
  - Seed 6202, Manhattan DNA, `?debug=network`, east drag (-4096, 0) → (-2048, 0).
  - Before (legacy), detail, north and the urban result are in the repair note.
- **Reports:** [GROWTH-01B-NETWORK-REPAIR.md](./A-City-of-Cities/GROWTH-01B-NETWORK-REPAIR.md) · [GROWTH-01B-REGRESSION-RESULTS.md](./A-City-of-Cities/GROWTH-01B-REGRESSION-RESULTS.md) · [GROWTH-01B-ORIGIN-BASELINE.md](./A-City-of-Cities/GROWTH-01B-ORIGIN-BASELINE.md).
- **Review status:** Pending review.
- **Next single task:** human review of the repair. GROWTH-02 can start on G01B once approved; the envelope interface is still unapproved.

### GROWTH-01C — Cross-region urban geometry alignment

- **Date / question:** 2026-11-18 (user request). Are the apparent discontinuities between growth regions real geometric errors, and in which stage?
- **Conditions:** no screenshot was attached. Equivalent test: seed 6202 (east, south, north, diagonal; G01B), seeds 1009 and 4242, and the Venice HYBRID study cell.
- **Findings (measured):**
  - Streets are aligned. Every pair of neighbouring Manhattan regions shares one axis and one world grid phase (0.00°, 0.00 m); 142 paired ports meet at 0.0 m with 0.0° heading change. The debug overlay and the render use the same geometry.
  - The 29 streets that stop at a seam are ended by the other region's own land rule (6 within 16 m, 23 before the next road); 0 missing continuations.
  - Corridor → block → parcel relations are consistent.
  - Confirmed root cause: per-region clipping. Blocks clipped by the region boundary yield 7–8 m deep lots whose rear line is the computation cell (328 such lots in the grown regions tested).
- **Change:** G01C geometry policy in `seed-terrain/ParcelGenerator.js` (scoped opt-in `withGeometryPolicy`).
  - Such lots, under half the DNA lot depth, stay reserve with the reason recorded; deeper boundary lots are flagged provisional.
  - Roads, blocks, kept lots and origin regions are unchanged.
  - `GrowthSession` `geometryPolicy` (default legacy); the page uses G01B + G01C, and `?geometry=legacy` restores G01B.
- **Verification:** 18 / 18. Default-policy battery identical to the pre-GROWTH-01B baseline; page = Node; production build passes. Hashes: east `a080c15b` → `c004efb3`, east + north `30afeb9e` → `34b559c6`.
- **Failures on record:** Node segmentation fault (memory; sessions released); captures taken during the arrival tint (now wait 1.7 s); report counts corrected to the measured values.
- **Screenshots:**
  - ![GROWTH-01C seam after](../assets/screenshots/procedural-mini-world/growth-01c-b-seam-blocks-after.png)
  - Seed 6202, Manhattan DNA, G01B + G01C, east drag (-4096, 0) → (-2048, 0); seam `c_-3_0 | c_-2_0` at x = −2560.
  - Before / after pairs A–E are in the alignment note.
- **Reports:** [GROWTH-01C-GEOMETRY-ALIGNMENT.md](./A-City-of-Cities/GROWTH-01C-GEOMETRY-ALIGNMENT.md) · [GROWTH-01C-VERIFICATION.md](./A-City-of-Cities/GROWTH-01C-VERIFICATION.md) · [GROWTH-01C-REMAINING-MORPHOLOGY.md](./A-City-of-Cities/GROWTH-01C-REMAINING-MORPHOLOGY.md).
- **Review status:** Pending review.
- **Next single task:** human review. GROWTH-02 may begin on G01B + G01C once approved; cross-region block completion is a separate approval.

### GROWTH-01D — Cross-region block completion (seam healing)

- **Date / question:** 2026-11-18 (user request; narrowly scoped local regeneration authorised). Can a block that a region edge cuts be completed from authoritative geometry, deterministically, reversibly and locally?
- **Strategy:** transactional seam reconciliation (A) was chosen over canonical world-space planning (B), which would have required changing the region generator.
- **Change:** no shared module was changed.
  - New `experiments/directional-growth/seamHealing.js`, used as follows:
    - a reproduction gate (each region's chain must reproduce exactly through public generators);
    - a seam-centred 1,024 m window stitched from both regions' own fields and roads;
    - the existing block → parcel (G01C) → building → ramp-vacate chain;
    - cross-region blocks only (no corner blocks; fragments must make up the block within 3 %);
    - validation, then an atomic commit per seam.
  - `GrowthSession` `geometryPolicy: 'g01d'`: seam-owned objects, regions hide replaced fragments, seams in the state hash (only when present), snapshot and undo.
  - The page default is `g01d`; `?geometry=g01c` / `legacy` restore earlier behaviour; `?debug=seams` shows the outline view.
- **Result (seeds 6202, 1009, 4242):**
  - 17 distinct seams healed (111 blocks), replacing 109 artificial reserve strips (20,210 m²) and 24 artificial shallow lots.
  - 0 invalid lots, 0 lots without street access, nothing changed outside the completed blocks.
  - Corner blocks and real boundaries (road, water, unbuildable land) are not stitched.
  - The mixed Local DNA region (4242 `c_-3_3`, Venice 0.13) is refused by the reproduction gate.
  - Seed 4242 origin keeps 18 strip lots (corner blocks).
- **Verification:** 21 / 21. Undo and replay are exact; save and reload by replay; forced failures leave no change; road centrelines are unchanged; the default-policy battery is identical; page = Node; the production build passes.
  - Hashes (6202 east): G01C `c004efb3` → G01D `69da108c`.
  - Performance: the event takes 11.1 → 25.4 s.
- **Failures on record:** interrupted session; frontage check too strict for corner lots; T13 test-order bug (two runs).
- **Screenshots:**
  - ![GROWTH-01D completed block](../assets/screenshots/procedural-mini-world/growth-01d-a-strip-after.png)
  - Seed 6202, Manhattan DNA, G01B + G01D, `?debug=seams`, east drag (-4096, 0) → (-2048, 0); shared edge `c_-3_0 | c_-2_0` at x = −2560.
  - The before / after pairs are in the evidence note.
- **Reports:** [GROWTH-01D-SEAM-HEALING.md](./A-City-of-Cities/GROWTH-01D-SEAM-HEALING.md) · [GROWTH-01D-GEOMETRY-EVIDENCE.md](./A-City-of-Cities/GROWTH-01D-GEOMETRY-EVIDENCE.md) · [GROWTH-01D-REGRESSION.md](./A-City-of-Cities/GROWTH-01D-REGRESSION.md).
- **Review status:** Pending review.
- **Next single task:** human review. GROWTH-02 may begin for same-DNA regions on G01B + G01D. A public Local DNA trait rule (for mixed-DNA seams) needs separate approval.

### GROWTH-01E — Seam performance and composable regeneration

- **Date / question:** 2026-11-18 (user request). Can the GROWTH-01D seam overhead be cut without weakening correctness, and can seam-healed blocks take part in building-only regeneration?
- **Profile (G01D, seed 6202 east):**
  - the reproduction gate re-ran whole region chains: 66 % of a 16.8 s overhead;
  - window parcels subdivided every window block: 25 %.
- **Change:**
  - Opt-in `onlyBlockIds` in `seed-terrain/ParcelGenerator.js` (identity mode; lots are "same block only"; default path unchanged).
  - `geometryPolicy: 'g01e'` in `seamHealing.js` / `GrowthSession.js`:
    - single-prototype Local DNA precondition;
    - a reproduction gate on exactly the replaced fragments (complete objects);
    - window parcels for the completed blocks only;
    - bounded LRU caches keyed by every input.
  - Building-only regeneration became owner-based: a region regenerates its visible lots, and a seam regenerates its completed blocks with its own window chain after an exact level-0 reproduction. One override map; events are atomic (any exception restores the pre-event snapshot).
  - The page default is `g01e`; the `BuildingGenerator` API is unchanged.
- **Result:**
  - **Reference case:** seed 6202 east, clean run: 11.4 s G01C, 27.5 s G01D, **14.7 s G01E cold (+3.4 s)**, 11.1 s G01E warm.
  - **All worlds** (seeds 6202 ×2, 1009, 4242): identical hashes; cold seam time 4.7–11.4× lower; warm 0 s.
  - **Seam block regeneration:** 102 changed + 1 added, all inside the field; roads and lots identical; undo exact; replay `c1987415`.
  - **Reverse order:** refused explicitly, earlier regeneration preserved.
- **Verification:** 20 / 20. Default-policy battery identical; page = Node; max frame gap 38 ms; production build passes.
- **Failures on record:** reason-text mismatch in the equivalence check; T6c expectation (the field genuinely reaches the seam block); Node segmentation fault (sessions released).
- **Screenshots:**
  - ![GROWTH-01E seam regeneration](../assets/screenshots/procedural-mini-world/growth-01e-b-seam-after-regeneration.png)
  - Seed 6202, Manhattan DNA, G01B + G01E, `?debug=seams`, building-only drag (-2620, -80) → (-2500, -80) after the east drag.
- **Reports:** [GROWTH-01E-PERFORMANCE.md](./A-City-of-Cities/GROWTH-01E-PERFORMANCE.md) · [GROWTH-01E-REGENERATION-COMPATIBILITY.md](./A-City-of-Cities/GROWTH-01E-REGENERATION-COMPATIBILITY.md) · [GROWTH-01E-VERIFICATION.md](./A-City-of-Cities/GROWTH-01E-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review. GROWTH-02A may begin for same-DNA regions on G01B + G01E.

### GROWTH-02A — Urban grid fidelity and animated world construction

- **Date / question:** 2026-11-18 (user request). Why does the Manhattan grid look skewed, and can one growth event show, with real data, how its city forms?
- **Road geometry:**
  - Every grid segment lies on its grid family in every tested world (max 0.000°); only adaptive connectors deviate.
  - The skew is the origin axis of 88.8°, set by a terrain water-direction rule and inherited by every region: 1.2° to the region frame. This is legitimate, not a bug.
- **Change:**
  - **Grid policy.** Opt-in cardinal survey snap in `seed-terrain/NetworkGenerator.js` (`withGridPolicy('G02A')`): a terrain-derived axis within 3° of the frame is snapped; inherited and DNA-fixed axes and real rotations are kept. `GrowthSession` `geometryPolicy: 'g02a'` (page default).
  - **Construction sequence** (page only). Each committed region plays terrain → roads → blocks → parcels → footprints → 3D extrusion from its committed artifacts while the worker computes the next region; completed seams animate only their blocks. Land use is not shown (no program data).
  - **Rendering.** Buildings are drawn as oblique volumes; caches and stage layers are drawn progressively. Controls: Construction, Skip, Replay (from recorded artifacts).
- **Result:**
  - **Seed 6202:** streets meet the region frame at 0° (was 1.2°); wedge edge lots 61 → 21. More frontier reserve strips remain until neighbours grow (22,094 vs 11,480 m² after healing).
  - **Other worlds:** seeds 1009, 4242 and 777 (19.2° shoreline axis) are byte-identical; the Venice reference is unchanged.
  - **Construction:** the settled picture is pixel-identical with the sequence on and off. Worker time is +0.6 s in headless runs. 0 long tasks; p95 frame gap 4 ms.
- **Verification:** 18 / 18; the default-policy battery is identical; the production build passes. Hash: G02A east `43385d8b`.
- **Failures on record:**
  - blocking cache rebuild;
  - per-frame vector extrusion;
  - a dark palette;
  - test-harness issues: hover state, hidden toolbar, polling;
  - seam ghosting (pre-seam cache dropped; a region in two seams);
  - one timing outlier.
- **Screenshots:**
  - ![GROWTH-02A extrusion stage](../assets/screenshots/procedural-mini-world/growth-02a-c5-extrusion.png)
  - Seed 6202, Manhattan DNA, G01B + G02A, east drag (-4096, 0) → (-2048, 0): `c_-3_0` at its 3D extrusion stage while the next region is generated.
  - The full sequence and the grid before / after are in the reports.
- **Reports:** [GROWTH-02A-ROAD-GEOMETRY.md](./A-City-of-Cities/GROWTH-02A-ROAD-GEOMETRY.md) · [GROWTH-02A-CONSTRUCTION-SEQUENCE.md](./A-City-of-Cities/GROWTH-02A-CONSTRUCTION-SEQUENCE.md) · [GROWTH-02A-VERIFICATION.md](./A-City-of-Cities/GROWTH-02A-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review; then GROWTH-02B morphology grammar.

### GROWTH-02B — Contextual morphology completion and realised courtyard validation

- **Date / Stage / Single question:** 2026-11-18 / directional urban growth / can the existing generator produce valid, context-dependent street-wall and courtyard organisations while preserving growth, seam ownership and reproducible local regeneration?
- **Reused files or functions:** existing `directional-growth/morphology.js`, `GrowthSession`, construction playback, G01E owner/reproduction chains, `BuildingGenerator.ruleAt`, G01D seam checker, G02B measurement/browser verification and protected legacy battery. Existing completed G02B work was retained.
- **Changed files + working-tree state:** added realised-courtyard validation and deterministic fallback in `morphology.js`, integrated it for region/seam owners in `GrowthSession.js`; completed the existing verifier and added `scripts/export-growth-02b-cases.mjs`; added spatial-evidence and verification reports and raw geometry; updated grammar, hand-off, documentation index and active compass. No shared generator edits, dependencies, commits, pushes, merges or deployments.
- **Seed / City DNA / key parameters:** seeds 6202, 1009, 4242, 777; Manhattan; G01B + G02B; ring depth 14 m, minimum court width 14 m, intensity threshold 0.5, opening tolerance 5 m, measurement raster 0.5 m. Controlled east drag (-4096, 0) to (-2048, 0).
- **Entry point + verification method:** `/experiments/directional-growth/index.html`; commands and results in [GROWTH-02B-VERIFICATION.md](./A-City-of-Cities/GROWTH-02B-VERIFICATION.md). Four-seed Node measurements, raw footprint export, real headless Chrome screenshots, undo/replay, animation on/off pixel comparison, production page and legacy signatures.
- **Result + checked data:** **21 / 21 passed**; production build passed. Eleven of 328 initial perimeter candidates lacked valid realised courts; they now record ineligibility and revert to street walls. All **317 retained perimeter blocks** have ≥14 m measured court clear width. Controlled courtyard: coverage 0.62→0.40, footprint 7,560→4,892 m², 6,062 m² court with 40 m clear width. Controlled street wall: frontage coverage 0.94→0.98, median 11→21 floors. Four actual intersection corners have 23/24/23/24 floors.
- **Regeneration:** ordinary single-DNA regions and seams use their own reproduction-gated morphology chains. Origin/seam density regeneration composes with morphology; unsupported growth-region intensify is explicitly refused. Undo/replay reproduce exact geometry; controlled east hash `460bc90f`. Roads/parcels/committed signatures match G02A; no duplicate ownership or measured wet/outside-lot footprint vertices. Settled pixels and world state are identical with animation on/off.
- **Performance:** Node event overhead +2.3–9.3 s; headless browser worker mean 10,474→16,137 ms, release-to-settle mean 10,709→16,365 ms, 0 generating-phase main-thread long tasks. No performance improvement or user-engagement claim.
- **Fresh-process cold measurement:** separate Node processes, one sample per policy, seed 6202 east: initialization 4,472→6,691 ms, event 14,049→21,788 ms, total 18,522→28,480 ms. No shared process/seam caches; OS caches not flushed. [Recorded data](../../experiments/directional-growth/evidence/growth-02b-cold.json).
- **Screenshots:** task GROWTH-02B, seed 6202, Manhattan, G01B + G02A/G02B, controlled east drag above; same cameras.
  - ![Before: base DNA buildings](../assets/screenshots/procedural-mini-world/growth-02b-a-area-before.png)
  - ![After: contextual morphology](../assets/screenshots/procedural-mini-world/growth-02b-a-area-after.png)
  - ![After: real courtyard space](../assets/screenshots/procedural-mini-world/growth-02b-b-courtyard-after.png)
- **Confirmed:** two context-dependent organisations, corners, correct ineligibility/fallback, compatible region/seam behaviour, unchanged protected modules and legacy battery, exact undo/replay and animation independence. Runtime captures and [exported geometry](../../experiments/directional-growth/evidence/growth-02b-case-geometry.json) are available.
- **Open issues:** courts retain existing parcel gaps and use stated opening tolerance; waterfront rule D and other DNA policies are not implemented; mixed Local DNA and growth-region intensify remain unsupported; existing 390/320 px panel overlap, sub-44 px toolbar targets and missing automatic reduced-motion handling remain. Taste gate reports `GATE: OFF (no build active)`. Human playability/spatial acceptance and real-device performance are **Pending verification**.
- **Reports:** [grammar](./A-City-of-Cities/GROWTH-02B-MORPHOLOGY-GRAMMAR.md) · [spatial evidence](./A-City-of-Cities/GROWTH-02B-SPATIAL-EVIDENCE.md) · [verification](./A-City-of-Cities/GROWTH-02B-VERIFICATION.md) · [DNA compatibility assessment only](./A-City-of-Cities/GROWTH-03-DNA-COMPATIBILITY-NOTES.md).
- **Review status:** Pending review.
- **Next single task:** human review of GROWTH-02B and its limitations. Do not automatically begin GROWTH-03.

### PLAY-01A — Continuous local growth and immutable world configuration

- **Date / Stage / Single question:** 2026-11-19 / playable continuous-growth interaction slice / can one coherent solver support real Touch/Pull commits and reproducible Seed/DNA worlds without replacing the validated city pipeline?
- **Reused files or functions:** `GrowthSession`, `ExplorationSession`, G01B integrity and `cityRoot`, G01C parcels, G01E owner/seam chains, G02B morphology, `BuildingGenerator.ruleAt`, existing Local DNA trait field, G02A drawing functions and construction stages. The large-scale directional-growth page remains a separate runnable experiment.
- **Changed files + working-tree state:** new isolated `experiments/play-01a/` prototype, four new verification/measurement scripts, three requested reports and three runtime captures; one Vite page entry. Four additive/default-preserving integration files: `ExplorationSession.js`, `GrowthSession.js`, `WorldContext.js` (`buildingRulesV1`) and `seamHealing.js` (read-only seam terrain fields). Exact list in the [test report](./A-City-of-Cities/PLAY-01A-PLAYABILITY-TESTS.md). Pre-edit status and 270 source hashes retained in [baseline.json](../../experiments/play-01a/evidence/baseline.json). Branch `experiment/procedural-growing-world`, HEAD `2f5a7c7`; no branch switch, commit, push, merge, deployment or dependency installation.
- **Seed / City DNA / key parameters:** seeds 6202 and 1009 × Manhattan and Venice; explicit immutable WorldConfig; G01B + G02B + PLAY-01A/v1; automatic origin placement/v2. Pull radius 120 m, 220 ms hold/interval, 6 px movement threshold. Maximum 24 commits per gesture, 64 gestures per world, three session worlds.
- **Entry point + verification method:** <http://127.0.0.1:4450/experiments/play-01a/index.html>. Existing Node/Vite/Chrome/Playwright; deterministic tests, actual mouse holds and reversals, extended hold, release during real frontier computation, gesture Undo, exact browser-history replay, production page, six viewport widths and live reduced-motion change.
- **Result + checked data:** **37/37 Node checks and 25/25 browser checks passed**. A click performs one actual parcel infill or one-floor regeneration; the generator recomputes the footprint and terrain chain, validates it and commits atomically. Other object identities and upstream geometry remain unchanged. Ordinary growth regions and seam owners are both supported through exact reproduction, not replaced by an origin-only or seam-only demonstration.
- **Continuous evidence:** one real pointer hold committed four distinct parcels before release, with visible first feedback; subsequent direction reversal affected the next unstarted selection. Result hashes `36d931e8`, `186fd6c0`, `e0d2a8d2`, `1982727e`. The complete five-event browser history (earlier Touch plus this hold) replays exactly to `1982727e`. A separate extended hold committed 24 parcels, explicitly stopped at its limit, and undid as one gesture.
- **World state:** Seed/DNA drafts do not mutate active geometry. Three immutable session instances retain geometry/history on return; fourth creation is refused. Initial PLAY hashes: 6202 Manhattan `3af591d0`, 1009 Manhattan `f4650290`, 6202 Venice `884d82a0`, 1009 Venice `3aeb63f4`. Unsupported DNA labels reject, never fall back. G02B legacy east hash stays `460bc90f`; all other protected baseline source hashes unchanged. No duplicate parcel/building ownership after seam completion.
- **Reveal / animation:** unrevealed eligible frontier requests invoke one actual 1,024 m growth transaction. Releasing while it computed left only that transaction to finish; Undo reproduced the earlier city, with existing terrain unchanged. Terrain transformation is not implemented. Local animation uses only footprint/extrusion; Skip/Replay are read-only; animation on/off hashes are identical.
- **Performance:** fresh-process initialization 7.22 s, ten local transactions 4.90–17.24 ms. Headless browser: local worker 3.3–8.8 ms, first drawn committed change 4.5–97.8 ms, frame p95 13.9 ms, 0 recorded main-thread long tasks; controlled hold commits 229–244 ms apart. Real region reveal worker request 6.09 s. Queue max one running + one pending. Dedicated Node process 273.5 MiB RSS / 87.6 MiB used heap; sampled browser main heap max 21,945,881 bytes, excluding worker/graphics. No engagement or real-device result was fabricated.
- **Corrections on record:** repeated directional normalization initially changed replay IDs; recorded fixed-precision vectors now replay exactly. The first browser reduced-motion assertion preceded its media event; it now waits for the actual control state. Release testing was strengthened to an actual multi-second frontier computation. Taste gate timed out and could not walk/copy-check the page (`GATE: ERROR`); those generic checks remain pending, separate from successful project-specific browser QA.
- **Screenshots:** task PLAY-01A, G01B + G02B, PLAY-01A/v1. First two: seed 6202 Manhattan, 430 m controlled local view, Touch and held/reversed Pull. Third: seed 6202 Venice, full origin view and compact configuration.
  - ![PLAY-01A Touch commit](../assets/screenshots/procedural-mini-world/play-01a-touch-after.png)
  - ![PLAY-01A real continuous held gesture](../assets/screenshots/procedural-mini-world/play-01a-pull-held-after.png)
  - ![PLAY-01A world configuration and Venice](../assets/screenshots/procedural-mini-world/play-01a-world-settings-after.png)
- **Confirmed:** real small procedural commits, continuous held input, deterministic direction changes, immutable Seed/DNA branching, exact gesture undo/replay, root access and owner validation, unchanged protected legacy behavior, successful build and linked evidence.
- **Open issues:** local growth primarily increases existing mass rather than extending streets/blocks; region reveal remains 1,024 m and takes seconds; three worlds are memory-only, with export but no UI import/persistent storage. Existing morphology limitations and history-sensitive seam refusal remain. Whole-browser/worker memory, real devices, complete Taste gate, human learnability/playability and architectural acceptance are **Pending verification**.
- **Reports:** [architecture](./A-City-of-Cities/PLAY-01A-INTERACTION-ARCHITECTURE.md) · [World Seed and DNA](./A-City-of-Cities/PLAY-01A-WORLD-SEED-AND-DNA.md) · [tests, performance and exact file list](./A-City-of-Cities/PLAY-01A-PLAYABILITY-TESTS.md).
- **Review status:** Pending review.
- **Next single task:** human review/play-test of PLAY-01A and its explicit limits. Do not automatically start a downstream milestone.

### PLAY-01B — Responsive growth and multi-city discovery

- **Date / Stage / Single question:** 2026-11-19 / responsive continuous-growth vertical slice / can the existing solver respond continuously and expose actual Manhattan and Venice organizations in one navigable world while preserving deterministic geometry and explicit safety refusals?
- **Reused files or functions:** PLAY-01A `PlaySession`, incremental scheduler and scene export; G02A drawing and construction; existing `WorldContext`, origin registration, network strategies, Local DNA traits, G01B integrity, G02B morphology and seam healer. No protected legacy source was edited.
- **Changed files + working-tree state:** isolated `experiments/play-01b/` (nine source files and raw evidence), six measurement/verification scripts, four reports, three PNGs and real browser recording; one Vite input; active compass, handoff and documentation index. [Exact scope and baseline](./A-City-of-Cities/PLAY-01B-VERIFICATION.md). Existing dirty tree preserved, branch and HEAD unchanged. No dependencies, commit, push, merge or deployment.
- **Seed / City DNA / key parameters:** 6202 and 1009; Manhattan and Venice. PLAY-01B/v1, G01B + G02B, 650 m source radius, 120 m pointer influence, 120 ms hold, 6 px movement, 90 ms scheduler. Seed 6202 sources (-4011, -165) and (-3948, 963) m. Actual cores occupy `c_-4_0` and `c_-4_1`; source positions are off cell centres.
- **Entry point + verification method:** <http://127.0.0.1:4460/experiments/play-01b/index.html>. Node geometry/counterfactual checks, actual Chrome A/B/C interactions, CDP recording, immutable-world switches, source byte guards, independent replay and built-page smoke test. [Reproduction commands and outputs](./A-City-of-Cities/PLAY-01B-VERIFICATION.md).
- **Result + checked data:** Node 28/28, browser 22/22, finish 4/4 and production 4/4 passed. The actual four-event browser history replays to `5502e479`. One real held gesture commits across both city owners and reverses direction; Undo restores both owners exactly. All 280 pre-task sources are byte-identical; old A initial hash remains `3af591d0`. Production build passes with existing bundle-size warnings.
- **Performance:** controlled 6202 → 1009 → 6202 single-city sequence: before usable 6293 / 5845 ms, after 6172 / 109 ms. After cold worker 6094.6 ms, yielding main preparation 21.3 ms (maximum batch 3.1 ms), atomic swap 0.1 ms; cached application return 7.7 ms. No main long tasks in either run; the user's severe baseline stall was not reproduced. Local held commits occur approximately every 97–102 ms. [Measured limits](./A-City-of-Cities/PLAY-01B-PERFORMANCE.md).
- **Spatial evidence:** same-terrain Manhattan/Venice counterfactual preserves height `0E853714` and water `9E83711C`; road edges 154/58, canals 0/3, parcels 1727/730, median parcel area 413.85/148.59 m², median floors 16/3. Actual source-world geometry and full native graphs retained. New scoped network identity removes only derived floating metadata from identity, preserving all geometry coordinates and legacy summaries.
- **Screenshots:** task PLAY-01B, Seed 6202, parameters above. Before/after use camera (-4096, 512), 2400 m span, 1440 × 1000. Before has one generated core; unrevealed background is not transformed terrain. Held view is the actual cross-owner input.
  - ![PLAY-01B before: unchanged single-core experiment](../assets/screenshots/procedural-mini-world/play-01b-switch-before.png)
  - ![PLAY-01B after: actual grid and canal organizations](../assets/screenshots/procedural-mini-world/play-01b-discovery-after.png)
  - ![PLAY-01B held multi-owner commits](../assets/screenshots/procedural-mini-world/play-01b-pull-held-after.png)
  - [Real 17-frame timed browser recording](../assets/screenshots/procedural-mini-world/play-01b-continuous-growth.html).
- **Confirmed:** worker-prepared bitmap layers, explicit disposal, one active and one latest pending initialization, atomic recipe/scene activation, navigable old view, retained exact world instances, multi-event continuous input, true DNA morphology differences, reduced-motion independence, five responsive widths and protected compatibility within tested scope.
- **Open issues:** acceptance is partial. Cross-city road integration is NOT INTEGRATED and unsafe seams are refused. Technical cell-independent local input works, but terrain generation/reveal remains 1024 m and is not a fully organic front. Initial prototype cores are not retroactively graph-blended. Cold two-core initialization still takes seconds. Whole-browser memory, physical devices, long sessions, learnability and architectural acceptance are Pending verification. Inherited general Taste gate `GATE: ERROR` was not rerun per skill; application-specific browser checks passed.
- **Reports:** [performance](./A-City-of-Cities/PLAY-01B-PERFORMANCE.md) · [continuous interaction](./A-City-of-Cities/PLAY-01B-CONTINUOUS-INTERACTION.md) · [multi-DNA vertical slice](./A-City-of-Cities/PLAY-01B-MULTI-DNA-VERTICAL-SLICE.md) · [verification](./A-City-of-Cities/PLAY-01B-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of PLAY-01B and its explicit integration limits. No downstream milestone started.

### PLAY-01C — Growth frontier and discovery visualization

- **Date / Stage / Single question:** 2026-11-21 / presentation of the playable growing world / can unexplored space, revealed natural terrain, active growth and established fabric be told apart at a glance, without changing geometry, RNG or responsiveness?
- **Reused files or functions:** PLAY-01B `DiscoverySession`, worker protocol, scene preparation, world switching and input; PLAY-01A scheduler, `PlaySession.select` rules and terrain raster; GROWTH-02A construction stages and drawing. No shared module edited.
- **Changed files + working-tree state:** new isolated `experiments/play-01c/` (nine files plus evidence), three scripts, three reports, 16 PNGs and one recording; one Vite input line; this log and the handoff. [Exact list](./A-City-of-Cities/PLAY-01C-VISUAL-VERIFICATION.md#exact-modified-files). Existing dirty tree preserved; not committed.
- **Seed / City DNA / key parameters:** 6202, Manhattan origin with discovered Venice. Fog B (cartographic shadow): feather 44 m, edge noise 36 m, inner shadow 16 % over 70 m, 4 m mask; frontier adjacency 30 m; fog front 1.6 s; solver radius 120 m (mirrored).
- **Entry point + verification method:** <http://127.0.0.1:4470/experiments/play-01c/index.html>. Real Chrome interaction and hash comparison against PLAY-01B, Node infill outcomes for all vacant lots, built-page check, PLAY-01B regression.
- **Result + checked data:** browser 26/26, production 4/4, PLAY-01B Node 28/28. Hashes `b443edf9` (initial) and `45b6f659` (after one real survey) are identical in PLAY-01B and PLAY-01C. Classification: 1,793/1,793 sampled water pixels and 161/161 vacant lots are available data; veiled ones lie within the 42 m edge band. Preview equals the committed lot in 7/7 events. Undo, Replay and Skip restore discovery exactly. A stale seed preparation was discarded.
- **Performance:** hardware GPU (headless Chrome, RTX 4060 via ANGLE D3D11). Pointer to feedback p95 0.1 ms. Hover and pull frames p95 13.6 / 7.1 ms with no long tasks. Survey mask rebuild 24–28 ms; fog step p95 at most 2.5 ms. In the aligned survey, construction frames are p50 7.0 / p95 14.0 ms against PLAY-01B's 76.4 / 159.7 ms, because settled regions now use their bitmaps instead of redrawing every building each frame.
- **Screenshots:** task PLAY-01C, Seed 6202, parameters above, reference camera 0.3827 px/m at origin (-5860.7, -765) m, 1440 × 1000.
  - ![PLAY-01C before (PLAY-01B)](../assets/screenshots/procedural-mini-world/play-01c-a-before.png)
  - ![PLAY-01C after: unexplored, revealed, established](../assets/screenshots/procedural-mini-world/play-01c-b-after.png)
  - ![PLAY-01C survey front in progress](../assets/screenshots/procedural-mini-world/play-01c-d3-reveal-front.png)
  - All A–G captures and the [recording](../assets/screenshots/procedural-mini-world/play-01c-growth-recording.html) are listed in the [verification report](./A-City-of-Cities/PLAY-01C-VISUAL-VERIFICATION.md).
- **Confirmed:** four legible states; the internal soft-fog alternative was captured and rejected because it veils more real waterfront; cell boundaries only in `?debug=cells`; continuous pulls never reset the mask; seed transitions keep the old world navigable; reduced motion still disables playback.
- **Open issues:** the edge band veils computed data within about 42 m (and tints up to about 156 m); discovery is still region-sized (1,024 m); 54/161 vacant legal lots are refused by the generator and leave the frontier tint only after a refusal; a stationary pull can stall on a refused lot (existing behaviour); visible terrain-raster seams between regions; physical devices, memory and human acceptance are Pending verification.
- **Reports:** [visual language](./A-City-of-Cities/PLAY-01C-VISUAL-LANGUAGE.md) · [frontier implementation](./A-City-of-Cities/PLAY-01C-FRONTIER-IMPLEMENTATION.md) · [visual verification](./A-City-of-Cities/PLAY-01C-VISUAL-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of PLAY-01C legibility and limits. No downstream milestone started.

### PLAY-01D — Organic discovery frontier and evolutionary DNA transition

- **Date / Stage / Single question:** 2026-11-21 / playable growing world / can the discovery edge follow real world state instead of cell squares, and can one Manhattan-to-Venice encounter produce a real morphological transition through the shared generators?
- **Reused files or functions:**
  - PLAY-01B `DiscoverySession`, worker protocol and source field;
  - PLAY-01C page, frontier lots and renderer;
  - public `generateNetwork`, `GraphBuilder`, `generateBlocks`, `generateParcels`, `generateBuildings`, `effectiveTraits`;
  - G02c-02 `planVertical` and `vacateBuildings`; the G01B integrity gate inside the real growth step.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/play-01d/` (14 files plus evidence), three scripts, four reports, 10 PNGs and one recording;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/PLAY-01D-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202, Manhattan origin with discovered Venice; region `c_-3_1` reached by a pull from Manhattan territory.
  - Discovery reach: streets 150 m, buildings 110 m, surveys 340 m; inset 0–150 m.
  - Yield at 0.62 / 0.76 / 0.88; adopt at 0.5 (streets) and 0.34 (canals); crossing angle at least 35°.
  - History: 220 m and 0.14. Water: 110 m and logit 1.6.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/play-01d/index.html>;
  - Node evidence (growth orders, determinism, Undo/replay, validity, transect, A/B/C);
  - real Chrome interaction with Node replay of the browser history;
  - built-page check and PLAY-01B regression.
- **Result + checked data:**
  - Node 15/15, browser 15/15, production 5/5, PLAY-01B 28/28.
  - Discovery-edge pixels near the cell perimeter fall from 100 % to 46.9 % (Seed 6202) and 53.4 % (Seed 1009); nothing is shown outside computed data.
  - `c_-3_1` negotiation: 47 kept, 107 yielded, 51 adopted Venice streets, 6 surviving junctions, 1 access spine; 15 transitional blocks.
  - Transect: block p50 12,220 → 449 m², parcels 371 → 177 m², orientation concentration 1.00 → 0.26.
  - Hashes: `bafc9037`, `67754737`; browser history `dad2dc05` replays exactly.
- **Performance:**
  - hardware GPU; no long task ≥ 50 ms during growth;
  - hover feedback p95 0.1 ms; growth frames p95 7.8 ms;
  - the transition survey takes 6.3 s in the browser (Node: 2.8 s of hybrid negotiation and urban regeneration).
- **Screenshots:** task PLAY-01D, Seed 6202, Manhattan + Venice, parameters above.
  - ![PLAY-01D frontier before (PLAY-01C)](../assets/screenshots/procedural-mini-world/play-01d-frontier-before.png)
  - ![PLAY-01D frontier after](../assets/screenshots/procedural-mini-world/play-01d-frontier-after.png)
  - ![PLAY-01D A pure Manhattan, B pure Venice, C transition (c_-3_1)](../assets/screenshots/procedural-mini-world/play-01d-compare-pure-hybrid.png)
  - Debug provenance, transition views and the [recording](../assets/screenshots/procedural-mini-world/play-01d-growth-recording.html) are listed in the [verification report](./A-City-of-Cities/PLAY-01D-VERIFICATION.md).
- **Confirmed:**
  - topology is selected and negotiated, never interpolated; numbers are blended per position in world space;
  - growth order changes the result;
  - committed neighbours stay stable;
  - legacy worlds without a transition are geometrically unchanged.
- **Open issues:**
  - mixed-DNA seam healing is still refused (shared reproduction gate);
  - only one verified encounter;
  - the strongest-Venice end is sparse, as in the Venice core (large unsubdivided blocks on dry terrain);
  - the discovery edge veils up to 150 m of computed fabric, and data is still 1,024 m regions;
  - devices, memory and human acceptance are Pending verification.
- **Reports:** [discovery frontier](./A-City-of-Cities/PLAY-01D-DISCOVERY-FRONTIER.md) · [DNA transition](./A-City-of-Cities/PLAY-01D-DNA-TRANSITION.md) · [spatial evidence](./A-City-of-Cities/PLAY-01D-SPATIAL-EVIDENCE.md) · [verification](./A-City-of-Cities/PLAY-01D-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of the frontier and the `c_-3_1` transition. No downstream milestone started.

### PLAY-01E — Cartographic world interface and genuine DNA negotiation

- **Date / Stage / Single question:** 2026-11-21 / playable growing world / can the world read as a clear map with complete loaded terrain, and can one Manhattan-to-Venice transition produce a verified hybrid block organisation through shared rules?
- **Reused files or functions:**
  - PLAY-01D page, `HybridSession` and field;
  - PLAY-01C frontier and renderer;
  - public network, block, parcel and building generators, `effectiveTraits`, `PARCEL_RULES`, `strategyParams`;
  - PLAY-01A `shore()` water test; G02c-02 vertical alignment; G01B integrity gate.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/play-01e/` (13 files plus evidence), three scripts, three reports, 9 PNGs and one recording;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/PLAY-01E-SPATIAL-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202, Manhattan origin with discovered Venice; `c_-3_0` surveyed, then `c_-3_1` reached by a pull from Manhattan.
  - Lanes from influence 0.35; spacing 100 → 40 m (2 × Venice maximum lot depth); lane width 4 m; grade 12 % or less; rectangularity 0.85 or more.
  - Waterfront adoption at `wet ≥ 0.5`.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/play-01e/index.html>;
  - Node evidence, real Chrome interaction with map checks, Node replay of the browser history;
  - built-page check and PLAY-01B regression.
- **Result + checked data:**
  - Node 15/15, browser 17/17, production 5/5, PLAY-01B 28/28.
  - Loaded cells are fully rectangular (0 veiled samples) with graticule, compass, scale bar and E/N readout; 0 of 444 graticule lines coincide with cells.
  - `c_-3_1`: 155 grid streets kept, 0 yielded, 96 Venice lanes, 26 waterfront streets, 16 junctions; 176 of 200 blocks combine grid streets with Venice lanes or streets.
  - Transect: block 12,220 → about 3,800 m², lots 371 → about 135 m², junctions about 9×, starting inside `c_-3_0`.
  - Hashes: `fc2ad39d`, `051b3c81`; browser `373164d5` replays exactly.
- **Performance:**
  - hardware GPU; hover p95 13.9 ms; growth frames p95 8.3 ms;
  - one 120 ms task when the denser region is first presented;
  - transition survey 8.8 s (4.4 s of negotiation in Node).
- **Screenshots:** task PLAY-01E, Seed 6202, Manhattan + Venice, parameters above.
  - ![PLAY-01E map before (PLAY-01D)](../assets/screenshots/procedural-mini-world/play-01e-map-before.png)
  - ![PLAY-01E map after](../assets/screenshots/procedural-mini-world/play-01e-map-after.png)
  - ![PLAY-01E A pure Manhattan, B pure Venice, C negotiated](../assets/screenshots/procedural-mini-world/play-01e-compare-pure-hybrid.png)
  - Debug provenance, transition zoom and the [recording](../assets/screenshots/procedural-mini-world/play-01e-growth-recording.html) are listed in the [spatial verification](./A-City-of-Cities/PLAY-01E-SPATIAL-VERIFICATION.md).
- **Confirmed:**
  - hard constraints are separate from DNA preferences;
  - grid continuity is preserved;
  - Venice organisation enters as block subdivision and lot grain, plus waterfront streets only where water exists;
  - growth order gives distinguishable valid outcomes.
  - A PLAY-01D water-test defect is found and documented (not changed there).
- **Open issues:**
  - mixed-DNA seam healing is still refused (straight seam to the Venice core);
  - one encounter only;
  - lanes are orthogonal; the sparse Venice endpoint is a generator limitation;
  - one 120 ms stall;
  - devices, memory and human acceptance are Pending verification.
- **Reports:** [cartographic interface](./A-City-of-Cities/PLAY-01E-CARTOGRAPHIC-INTERFACE.md) · [DNA negotiation](./A-City-of-Cities/PLAY-01E-DNA-NEGOTIATION.md) · [spatial verification](./A-City-of-Cities/PLAY-01E-SPATIAL-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of the map interface and the negotiated `c_-3_1` fabric. No downstream milestone started.

### CITY-01 — Multi-Origin World Composer: place, grow and merge

- **Date / Stage / Single question:** 2026-11-22 / playable growing world / can a player place two separated Urban DNA origins on one terrain, watch both establish independently, and get one coherent world in which they meet through verified growth and genuine rule negotiation?
- **Reused files or functions:**
  - PLAY-01E `HybridSession` (negotiation-v2), page, renderer, coverage and frontier;
  - PLAY-01B DNA field; `WorldContext.registerOrigin` and `generateChunk`;
  - the growth controller with G03c-02 inter-city interfaces and TWIN-07 grid gates;
  - `NetworkIntegrity.chunkComponents`; the continuous terrain sampler.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-01/` (9 files plus evidence);
  - three scripts, five reports, 10 PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-01-PERFORMANCE-AND-REGRESSION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan at E -4,056 / N -30, Venice at E -4,100 / N 4,150 (4,180 m apart).
  - Minimum separation 4,096 m (Euclidean); influence radius 1,200 m; founding region at least 25 % buildable; at least 2 open neighbours.
  - One establishment region per city; approach and meet budget 8 steps.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-01/index.html>;
  - Node evidence (placement rules, establishment, both growth orders, determinism, replay, undo, validity, transitional blocks, transect, A/B/C/D, separations);
  - a real Chrome player session; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Node 23/23, browser 14/14, production 4/4, PLAY-01B 28/28.
  - World A: founding, two establishment steps, three approach steps; the meeting region `c_-4_-2` is grown by Manhattan and negotiated (148 kept, 33 adopted, 25 lanes, 26 junctions); 2 cross-city road joins with a core-to-core path; 79 of 123 blocks are transitional.
  - Order B: Venice grows the meeting region (75 adopted Manhattan streets, 4 joins).
  - Diagonal 3 x 3 and 5-cell row placements also reach verified connections; a dry 5-cell column site is refused at placement.
  - Hashes: A `ffb62a92` to `6b657cc9` (browser, Node replay and built page equal); B `62156516` to `a53da919`; diagonal `8a69fafe` (Node and browser version 2 equal).
- **Performance:**
  - map 0.46 s; both cities 9.3 s; steps 3.1 to 7.6 s; settled 39.6 s with playback;
  - frame p95 13.9 ms, no long tasks; one worker request in flight.
- **Screenshots:** task CITY-01, Seed 6202, Manhattan + Venice, parameters above.
  - ![CITY-01 setup with two valid origins](../assets/screenshots/procedural-mini-world/city-01-setup-after.png)
  - ![CITY-01 final combined world](../assets/screenshots/procedural-mini-world/city-01-world-after.png)
  - ![CITY-01 A/B/C/D comparison](../assets/screenshots/procedural-mini-world/city-01-compare-abcd-compare.png)
  - Before, invalid-placement, intermediate, zoom, debug and version-2 captures are in the [reports](./A-City-of-Cities/CITY-01-ARCHITECTURAL-VERIFICATION.md).
- **Confirmed:**
  - origins are player-placed and validated by distance and terrain;
  - both cities establish before interacting;
  - growth is deterministic and replayable, and Undo is exact;
  - encounter levels are distinct and influence overlap is not a connection;
  - existing regions are preserved;
  - grain changes gradually across the meeting region.
- **Open issues:**
  - mixed-DNA seam healing is still refused, so the meeting region's far edge keeps a straight edge where street orientation changes;
  - growth steps are 1,024 m regions;
  - terrain separation was not triggered (Pending verification);
  - only two DNAs, one origin each;
  - the Venice core is sparse on dry sites;
  - devices, memory and human acceptance are Pending verification.
- **Reports:** [world composer](./A-City-of-Cities/CITY-01-WORLD-COMPOSER.md) · [multi-origin growth](./A-City-of-Cities/CITY-01-MULTI-ORIGIN-GROWTH.md) · [encounter rules](./A-City-of-Cities/CITY-01-ENCOUNTER-RULES.md) · [architectural verification](./A-City-of-Cities/CITY-01-ARCHITECTURAL-VERIFICATION.md) · [performance and regression](./A-City-of-Cities/CITY-01-PERFORMANCE-AND-REGRESSION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-01. No downstream milestone started.

### CITY-02A — Ocean Seed Germination: first playable vertical slice

- **Date / Stage / Single question:** 2026-11-22 / playable growing world / can a player plant separated city DNA seeds on an initially oceanic world and observe at least one authentic, deterministic local land-and-city growth event?
- **Reused files or functions:**
  - PLAY-01E `HybridSession`, renderer and coverage; the CITY-01 page;
  - PLAY-01B DNA field; `WorldContext.registerOrigin` and `generateChunk`; the growth controller.
- **Shared change:** one opt-in scoped terrain source, `withContinuousTerrain`, in `growing-world/WorldGrowthController.js`. The default is unchanged.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-02a/` (6 files plus evidence);
  - three scripts, one report, 8 PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-02A-OCEAN-SEED-GERMINATION.md#7-exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan seed at E -2,048 / N 0, Venice seed at E 2,150 / N 0 (4,198 m).
  - Minimum separation 4,096 m (configurable).
  - Emergence radius 880 m, coastline +/- 15 %, shelf 25 %, relief 3 m.
  - Growth Tiles 256 m.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-02a/index.html>;
  - Node evidence (ocean, placement, emergence real/bounded/deterministic/reversible, city on land, second city, committed protection, expansion, tiles, replay, undo, hook regression);
  - a real Chrome session; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Node 17/17, browser 9/9, production 3/3. PLAY-01B 27/28: only its byte-identity guard flags the one shared file; every behavioural hash is unchanged.
  - Emergence 1: 1.715 km² of land; the c_-2_0 terrain signature changes `857774DA` to `E3805A59`, and cells outside the footprint are unchanged.
  - Manhattan founded on it: 158 streets, 1,836 buildings, all valid.
  - Venice founded independently.
  - The expansion keeps c_-2_0's samples unchanged.
  - Hashes `58398f8b` to `d584373f` (Node, replay, browser and built page equal).
- **Performance:**
  - first land commit 83 ms (worker); founding 8.3 s / 2.0 s;
  - expansion 4.7 s;
  - frame p95 7.4 ms, no long tasks;
  - undo / replay 14 / 15 s.
- **Screenshots:** task CITY-02A, Seed 6202, Manhattan + Venice, parameters above.
  - ![CITY-02A initial ocean](../assets/screenshots/procedural-mini-world/city-02a-ocean-before.png)
  - ![CITY-02A emergence after](../assets/screenshots/procedural-mini-world/city-02a-emergence-after.png)
  - ![CITY-02A two cities on emerged land](../assets/screenshots/procedural-mini-world/city-02a-world-after.png)
  - Placement, seeds, emergence-before and founding captures are in the [report](./A-City-of-Cities/CITY-02A-OCEAN-SEED-GERMINATION.md).
- **Confirmed:**
  - terrain changes by versioned events (no reveal);
  - events are bounded, validated against committed cells, reversible and deterministic;
  - a full terrain-to-building sequence runs on emerged land;
  - a second independent origin is founded;
  - undo and replay are exact.
- **Open issues:**
  - the shared hook needs review approval (byte-identity guard);
  - the 3-seed target is blocked: two verified DNAs, and cities are keyed by DNA id;
  - growth still steps by 1,024 m cells;
  - one genesis shape for every DNA;
  - undo by re-execution is slow;
  - encounter and fusion are not started;
  - devices and human acceptance are Pending verification.
- **Reports:** [CITY-02A ocean seed germination](./A-City-of-Cities/CITY-02A-OCEAN-SEED-GERMINATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-02A, including the shared terrain hook. No downstream milestone started.

### CITY-02B — Orthogonal Seed World and Guided Growth

- **Date / Stage / Single question:** 2026-11-22 / playable growing world / can the seed world read as a complete orthogonal grid map with world-north Manhattan grids, spaced multi-DNA origins, and player-chosen growth that triggers real generation?
- **Reused files or functions:**
  - PLAY-01E `HybridSession`, renderer and rectangular coverage; the CITY-02A page and event history;
  - CITY-01 encounter levels and environment; the exploration frontier evaluator (`options()`);
  - the existing DNA-fixed-axis path (06.1).
- **Shared change:** one opt-in scoped canonical grid policy, `withCanonicalGrid` in `seed-terrain/NetworkGenerator.js`. The default is unchanged.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-02b/` (5 files plus evidence);
  - three scripts, five reports, 9 PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-02B-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202 (plus 1009 and 4242 for orientation).
  - Spacing: different DNA 4,096 m, same DNA 3,072 m (Euclidean).
  - ESTABLISHED: at least 2 regions all reached by the root, at least 40 blocks, at least 500 buildings, at least 60 % of street length root-connected.
  - At most 4 candidates; Manhattan axis 0 deg (`CITY-02B/canonical-grid/v1`).
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-02b/index.html>;
  - Node evidence (3-seed orientation with legacy comparison, Venice unchanged, spacing, states, candidates, invalid directions, replay, undo, regression);
  - a real Chrome session with captures A to H; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Node 14/14, browser 15/15, production 3/3. PLAY-01B 27/28: only the byte-identity guard, which flags the two opt-in shared hooks.
  - 0 deg deviation on all 1,344 Manhattan grid edges (three seeds) and on 444 browser segments; every grid junction is exactly orthogonal; streets at 80 m and 200 m; all ports continued; 0 road samples in water on the 4 m raster.
  - Legacy at the same sites: 89.98, 0 and 69.89 deg.
  - Hashes: Node `972554f7` to `5cba09d4`; browser `87021741` replays exactly.
- **Performance:**
  - empty world 0.13 s; placement feedback 0.54 s; candidates 1.1 s first, then cached;
  - guided growth 4.2 s to commit;
  - hover frame p95 13.5 ms, no long tasks;
  - undo / replay about 18 to 24 s.
- **Screenshots:** task CITY-02B, Seed 6202, Manhattan + Venice, parameters above.
  - ![CITY-02B A island before](../assets/screenshots/procedural-mini-world/city-02b-a-island-before.png)
  - ![CITY-02B B grid after](../assets/screenshots/procedural-mini-world/city-02b-b-grid-after.png)
  - ![CITY-02B F candidates](../assets/screenshots/procedural-mini-world/city-02b-f-candidates-after.png)
  - Captures C, D, E, G, H and the unknown-world capture are in the [verification report](./A-City-of-Cities/CITY-02B-VERIFICATION.md).
- **Confirmed:**
  - complete rectangular cells and a hidden unknown world;
  - explicit north contract;
  - spacing and truthful refusals;
  - states from geometry;
  - candidates from the evaluator;
  - a single growth path for every interaction;
  - legacy hashes unchanged.
- **Open issues:**
  - two shared hooks need review;
  - same-DNA cities are blocked by DNA-keyed cities;
  - growth steps are 1,024 m regions;
  - no adaptive Manhattan connector observed (Pending verification);
  - undo by re-execution is slow;
  - encounter and fusion are not started.
- **Reports:** [grid world](./A-City-of-Cities/CITY-02B-GRID-WORLD.md) · [Manhattan orientation](./A-City-of-Cities/CITY-02B-MANHATTAN-ORIENTATION.md) · [seed spacing](./A-City-of-Cities/CITY-02B-SEED-SPACING.md) · [guided growth](./A-City-of-Cities/CITY-02B-GUIDED-GROWTH.md) · [verification](./A-City-of-Cities/CITY-02B-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-02B, including both shared hooks. No fusion milestone started.

### CITY-02C — Grid-Locked City Origins and Convergent Growth

- **Date / Stage / Single question:** 2026-11-22 / playable growing world / can players place and move origins on the real growth-chunk grid with grid-drawn exclusion, see translucent candidate chunks, and have cities prefer growth toward other origins within real constraints?
- **Reused files or functions:**
  - the CITY-02B `GridWorld` (extended, not edited), page and worker;
  - the exploration frontier evaluator; `WorldContext.worldToCell`;
  - CITY-01 encounter levels; GROWTH-02A playback.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-02c/` (6 files plus evidence);
  - three scripts, four reports, 9 PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-02C-INTERACTION-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; growth chunk = World Cell = 1,024 m, anchor at the chunk centre.
  - Exclusion: Chebyshev <= 2 (5 x 5), plus the kept 4,096 m different-DNA and 3,072 m same-DNA spacing (45 and 25 chunks).
  - Origins: Manhattan (-2, 0), Venice (2, 0), and planted Manhattan (-1, -4) and Venice (3, 4).
  - Ranking `CITY-02C/convergent-ranking/v1`.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-02c/index.html>;
  - Node evidence (grid equality, snapping, moves, branch, exclusion vs validator, candidates, convergence to an encounter, retargeting, determinism, undo, regression);
  - a real Chrome session with captures A to I; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Node 17/17, browser 19/19, production 4/4. PLAY-01B 27/28: only the guard on the two earlier opt-in hooks.
  - Forbidden-cell preview and commit agree on every cell.
  - Cities preferred progress toward each other; a validator refusal (water) was withdrawn and later re-evaluated.
  - Territories met at event 16 with "fusion: not attempted"; Manhattan then retargeted to the planted origin-3.
  - Hashes `32f0fd51` to `ebeab1d2`.
- **Performance:**
  - drag preview draw p95 0.5 ms; chunk terrain check about 0.6 s, then cached;
  - candidate to commit 4.3 s;
  - undo 13.5 s, replay 18 to 26 s.
- **Screenshots:** task CITY-02C, Seed 6202, Manhattan + Venice, parameters above.
  - ![CITY-02C D exclusion](../assets/screenshots/procedural-mini-world/city-02c-d-exclusion-5x5.png)
  - ![CITY-02C G preferred candidate](../assets/screenshots/procedural-mini-world/city-02c-g-preferred-candidate.png)
  - All captures A to I are in the [verification report](./A-City-of-Cities/CITY-02C-INTERACTION-VERIFICATION.md).
- **Confirmed:**
  - one placement grid that is the chunk grid;
  - exact snapping; movable planted origins; protected founded origins with Branch plan;
  - grid exclusion equal to the validator;
  - translucent candidates without reveal;
  - deterministic convergent ranking; no false fusion.
- **Open issues:**
  - one founded city per DNA;
  - no growth into the other DNA's influence;
  - no verified road joins and no fusion;
  - undo by re-execution is slow;
  - the earlier shared hooks still await review.
- **Reports:** [chunk grid](./A-City-of-Cities/CITY-02C-CHUNK-GRID.md) · [origin editing](./A-City-of-Cities/CITY-02C-ORIGIN-EDITING.md) · [growth priority](./A-City-of-Cities/CITY-02C-GROWTH-PRIORITY.md) · [verification](./A-City-of-Cities/CITY-02C-INTERACTION-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-02C. No fusion milestone started.

### CITY-02D — DNA-Driven Terrain Genesis and Continuous Urban Hybridization

- **Date / Stage / Single question:** 2026-11-22 / playable growing world / can origins be placed independently of latent terrain and create their own valid land (D1), and can two continuous DNA fields change real geometry in a transition region without a chunk-level city switch (D2)?
- **Reused files or functions:**
  - the CITY-02C world (extended); the CITY-02A opt-in terrain-source hook;
  - the PLAY-01E negotiation (`negotiateNetwork`, `hybridUrban`, `traitLevels`) through a scripted copy of its session with a new field;
  - the shared generators, G02c-02 vertical alignment, G01B integrity gate.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-02d/` (8 files plus evidence);
  - three scripts, five reports, 11 PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-02D-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan in chunk (-4, 0), Venice in chunk (-4, -4) (latent anchor in water).
  - Terrain event: square mask (full to 100 m, zero at 480 m beyond the chunk), flatten 70 %, adaptive dry lift (Manhattan 80 %, Venice 70 % land, anchor dry), Venice canals over 14 % of the core, 160 m taper around committed chunks.
  - Influence: 1 - smoothstep(1,024 m, 3,072 m); mixed region when both DNAs reach 0.05.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-02d/index.html>;
  - Node evidence (6 latent-terrain placements, spacing and move, taper, protection, continuity, influence field, generator read-back, A/B/C comparison, hybrid blocks, transect, replay, undo, regression);
  - a real Chrome session; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Node 16/16, browser 8/8, production 4/4. PLAY-01B 27/28: only the guard on the two earlier hooks.
  - D1: low, deep-water (68 % water) and steep (12.6 deg, anchor in a river) chunks host valid Manhattan and Venice cities; 0 committed samples changed; edges identical.
  - D2: c_-4_-2 negotiated (168 grid streets kept, 32 Venice streets adopted, 29 lanes, 18 junctions), 81 hybrid blocks; neighbouring chunks change their rules (Manhattan height 61 to 36 m).
  - Residual: street density switches at the chunk edge where the base city changes; interface proposal documented.
  - Hashes `51111b44` to `2978ecb4`; the browser equals Node `fcb3c18f`.
- **Performance:**
  - placement 17 ms; terrain event 172 ms;
  - founding 5.1 s / 2.4 s (Node);
  - influence sample 0.73 us; hybrid region 4.2 s;
  - frame p95 13.8 ms, no long tasks.
- **Screenshots:** task CITY-02D, Seed 6202, Manhattan + Venice, parameters above.
  - ![CITY-02D Venice genesis](../assets/screenshots/procedural-mini-world/city-02d-venice-genesis-after.png)
  - ![CITY-02D mixed region](../assets/screenshots/procedural-mini-world/city-02d-view-3-mixed.png)
  - All captures are in the [reports](./A-City-of-Cities/CITY-02D-MORPHOLOGY-COMPARISON.md).
- **Confirmed:**
  - placement ignores latent terrain;
  - origins create versioned, validated, reversible terrain;
  - committed terrain is a hard constraint;
  - continuous absolute influence is read by the generators;
  - real hybrid blocks with provenance.
- **Open issues:**
  - D2 seam residual (needs a negotiation-rules parameter and a mixed-DNA seam rule);
  - MODIFIED terrain never produced;
  - growth per 1,024 m chunk;
  - one city per DNA;
  - slow undo and replay.
- **Reports:** [origin-first terrain](./A-City-of-Cities/CITY-02D-ORIGIN-FIRST-TERRAIN.md) · [influence field](./A-City-of-Cities/CITY-02D-DNA-INFLUENCE-FIELD.md) · [rule negotiation](./A-City-of-Cities/CITY-02D-RULE-NEGOTIATION.md) · [morphology comparison](./A-City-of-Cities/CITY-02D-MORPHOLOGY-COMPARISON.md) · [verification](./A-City-of-Cities/CITY-02D-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-02D and of the proposed interface changes. Overall CITY-02D is not claimed complete.

### CITY-02E — World Composer UX, City Ghost Placement and Encounter Stability

- **Date / Stage / Single question:** 2026-11-22 / playable growing world / can the world composer place cities through DNA cards with a ghost that is the real founding, navigate a finite world with a minimap, and survive the reported encounter-adjacent growth crash without damaging the world?
- **Reused files or functions:**
  - the CITY-02D world (`GenesisOriginWorld`, extended as `StudioWorld`), its worker and page (generated copies);
  - the CITY-02D founding path (terrain event, probe validation, G02A core chunk) mirrored in `preview.js`;
  - CITY-02C placement rules and encounter levels.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-02e/` (8 files plus evidence);
  - five scripts, five reports, eight PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-02E-UX-AND-REGRESSION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202 (and 1009); Manhattan origin in chunk (-5, 2), Venice origin in chunk (0, -1) (the reported crash world).
  - Study world: 16 x 16 chunks (gx -10 to 5, gy -8 to 7); capacity 4 origins, 2 DNAs (8 origins recorded as design capacity only).
  - Ghost: 48 % opacity; authoritative preview after 280 ms on a stable chunk; one job in flight; latest wins; cache of 12.
  - Generator exceptions: at most 2 attempts per chunk and territory.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-02e/index.html>;
  - Node evidence: contracts, preview = founding, fault injection on the real growth path, retry, encounter states, seeds 6202 and 1009, replay, undo, regression;
  - encounter evidence on the CITY-02D reference world;
  - a real Chrome session with captures A-I; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Node 12/12 and 3/3, browser 19/19, production 5/5. PLAY-01B 27/28: only the guard on the two earlier hooks.
  - Gate A partial: the crash was not reproduced (16-event preferred path, 72 random grows, 15-grow convergent path, seed 1009). Static analysis excluded prev-chain cycles, tunnel sampling and snapshot restore; nothing was changed in the generators. An injected `RangeError` leaves hash, history, chunks and terrain unchanged, is recorded with its full stack, and the chunk can be retried once.
  - Gates B, C and D pass. In Chrome, the founded cities equal their verified ghosts on all six signatures; in Node, the preview equals the founding on both seeds.
  - Encounter: the crash layout stays APPROACHING (cities stop one chunk apart); the CITY-02D reference world reaches MORPHOLOGICALLY_NEGOTIATED (`c_-4_-2`); FUSED is never reported.
  - Findings:
    - geometry signatures differ between Node and Chrome for some networks (one `axisDeg` differs in the last bit);
    - the PLAY-01A `form` rule had hidden the seed field (fixed in CITY-02E only; the CITY-02B to 02D pages share it).
  - Regression: PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4`, CITY-02C `ebeab1d2`, CITY-02D `2978ecb4`.
  - Evidence world `be02a65e` (17 events).
- **Performance:**
  - approximate ghost p95 0.1 ms; authoritative preview p50 2.5 s;
  - minimap redraw p95 0.1 ms;
  - frames p50 7.0 ms, p95 9.7 ms;
  - founding (browser) 13.0 s / 9.7 s;
  - undo 96 s and replay 107 s (17 events).
- **Screenshots:** task CITY-02E, Seed 6202, Manhattan (-5, 2) + Venice (0, -1), parameters above.
  - ![CITY-02E verified ghost](../assets/screenshots/procedural-mini-world/city-02e-d-ghost-verified-after.png)
  - ![CITY-02E failure and retry](../assets/screenshots/procedural-mini-world/city-02e-i-retry-debug.png)
  - All captures A-I are in the [UX and regression report](./A-City-of-Cities/CITY-02E-UX-AND-REGRESSION.md#captures).
- **Confirmed:**
  - card registry with real-geometry thumbnails, drag to place;
  - the authoritative ghost equals the founding;
  - stale previews discarded;
  - minimap with click-to-pan;
  - a failed growth never changes the world, and retries are bounded;
  - encounter states from real flags, no fake fusion.
- **Open issues:**
  - Gate A root cause (pending verification; diagnostics in place);
  - runtime-specific signatures (proposal: round values in the shared `NetworkGraph` signature);
  - no contact on the crash layout;
  - slow undo and replay;
  - one city per DNA.
- **Reports:** [crash repair](./A-City-of-Cities/CITY-02E-ENCOUNTER-CRASH-REPAIR.md) · [card library](./A-City-of-Cities/CITY-02E-CITY-CARD-LIBRARY.md) · [ghost placement](./A-City-of-Cities/CITY-02E-GHOST-PLACEMENT.md) · [world navigator](./A-City-of-Cities/CITY-02E-WORLD-NAVIGATOR.md) · [UX and regression](./A-City-of-Cities/CITY-02E-UX-AND-REGRESSION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-02E. Overall CITY-02E is not claimed complete (Gate A open).

### CITY-02F — Direct City Placement and Multi-Scale Exploration

- **Date / Stage / Single question:** 2026-11-22 / playable growing world / can a city be founded with one double-click on its ghost, and can the resulting authoritative world be explored at map, city and street scale without changing it?
- **Reused files or functions:**
  - the CITY-02E studio world (extended as `FoundingWorld`), page, worker, preview worker and DNA registry;
  - `seed-terrain/BuildingView.js` (merged building extrusions, progressive reveal);
  - the existing construction stages.
  - No shared module was edited; the urban DNA fusion algorithm is untouched.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-02f/` (6 files plus evidence);
  - three scripts, three reports, six PNGs and one WebM recording;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-02F-INTERACTION-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan in chunk (-5, 2), Venice in chunk (0, -1).
  - Explore: eye 1.7 m, walk 6 m/s, run 18 m/s, collision radius 0.6 m.
  - City orbit: pitch -12 to -89 deg, distance 60 m to 12 km.
  - Transitions 800-1,300 ms.
  - 3D window: committed chunks within 2 chunks of the focus; terrain at 8 m.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-02f/index.html>;
  - Node evidence (atomic founding with fault injection, single founding, read-only deterministic 3D export, replay, undo, regression);
  - a Chrome session on the GPU (ANGLE / D3D11, RTX 4060) with captures and a screencast recording;
  - a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Node 8/8, browser 18/18, production 5/5. PLAY-01B 27/28: only the guard on the two earlier hooks.
  - One double-click = one found event; duplicates ignored; a double-click on empty ground never founds.
  - The founded city equals its verified ghost (six signatures, same runtime).
  - Rollback: a failed founding left chunk, city and layers in the session (CITY-02D defect); the CITY-02F world restores the snapshot, hash and history unchanged.
  - Camera cycles keep hash `877c4180` and every chunk key and signature.
  - Final world `30c3567f` (browser = Node = built-page replay); chunk key `c_-5_2` `f04b5361` (Node = Chrome).
  - Regression: PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4`, CITY-02C `ebeab1d2`, CITY-02D `2978ecb4`, CITY-02E `be02a65e`.
- **Performance:**
  - World -> City 128 ms first time (first 3D frame 162 ms), cached 2-5 ms;
  - transition frames p95 7.4-8.0 ms (first World -> City 28 ms);
  - Explore p50 7.0 ms (about 143 fps);
  - double-click acknowledged in 3-7 ms; first genuine construction frame 9.9 s / 6.0 s (the founding computation);
  - memory bounded (1 chunk, 4 geometries, heap 26 MB at the end).
- **Screenshots:** task CITY-02F, Seed 6202, Manhattan (-5, 2) + Venice (0, -1), parameters above.
  - ![CITY-02F City View](../assets/screenshots/procedural-mini-world/city-02f-d-city-view-after.png)
  - ![CITY-02F Explore View](../assets/screenshots/procedural-mini-world/city-02f-e-explore-view-after.png)
  - Recording: [drag-to-double-click founding](../assets/screenshots/procedural-mini-world/city-02f-double-click-founding.webm). All captures are in the [verification report](./A-City-of-Cities/CITY-02F-INTERACTION-VERIFICATION.md#recording-and-captures).
- **Confirmed:**
  - one-step founding with explicit states;
  - input separation (ghost chunk owns its input; no growth, zoom or duplicate founding from a double-click);
  - genuine 3D City and Explore views of the authoritative geometry;
  - smooth, interruptible transitions;
  - minimap footprint and compass synchronisation;
  - camera never changes the world.
- **Open issues:**
  - the cached preview is not adopted into the World State (the founding is recomputed, then verified equal);
  - founding takes 6-10 s;
  - grey-box 3D, 8 m terrain, no distant level of detail, first-switch frame hitch;
  - carried over: CITY-02E Gate A root cause, runtime-specific signatures, one city per DNA, slow undo and replay.
- **Reports:** [direct placement](./A-City-of-Cities/CITY-02F-DIRECT-PLACEMENT.md) · [camera modes](./A-City-of-Cities/CITY-02F-CAMERA-MODES.md) · [interaction verification](./A-City-of-Cities/CITY-02F-INTERACTION-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-02F.

### CITY-03A — Urban DNA Co-Growth: Unique Origins, Stable Encounters and Real Hybrid Morphology

- **Date / Stage / Single question:** 2026-11-23 / playable growing world / can each DNA be used once per world, can growth near an encounter proceed without failing or stalling, and do two decaying DNA fields produce real mixed geometry?
- **Reused files or functions:**
  - the CITY-02F world (extended as `CoGrowthWorld`) and page;
  - the CITY-02D influence field (new parameters) and `InfluenceSession` negotiation;
  - PLAY-01E `negotiateNetwork` / `hybridUrban` (unchanged);
  - CITY-02E diagnostics and retry;
  - seam healing (unchanged, outcomes classified).
- **Changed files + working-tree state:**
  - new isolated `experiments/city-03a/` (7 files plus evidence);
  - six scripts, five reports, seven PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-03A-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan (-5, 2), Venice (-1, 0); legacy reproduction with a second Venice (0, -3).
  - Influence: core 1,024 m, outer 4,096 m, minimum strength 0.05.
  - Origin policy `CITY-03A/unique-dna/v1` (slots = DNA registry).
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-03a/index.html>;
  - Phase 0 reproduction on the unchanged CITY-02F code;
  - traced encounter growth in three orders, before and after the fix;
  - A/B/C geometry on the same chunks with a seven-point transect;
  - Node evidence (uniqueness, legacy, transactions, seams, replay, regression);
  - a GPU Chrome session; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Gate A pass:
    - duplicate plants refused atomically; replay and branching validate;
    - used cards disabled and restored by undo;
    - legacy `393d723a` reproduced, explicit branch `52541ef4`.
  - Gate B pass for the reported failures:
    - causes: chunk-centre DNA refusal (including null-dominant "undefined influence") and repeated suggestion of a refused chunk (8.9 s each);
    - 0 exceptions; repeated preferred refusals 2 -> 0;
    - an injected fault rolls back, is traced to "growth-front build" with its stack, and the chunk then grows;
    - CITY-02E root cause still pending verification.
  - Gate C pass:
    - 298 hybrid blocks (c_-4_1 27, c_-3_1 107, c_-2_1 164);
    - at the midpoint c_-3_1 (0.63 / 0.63): 41 streets (25 kept, 9 adopted, 4 lanes, 3 stitches), parcels 223 m², height 20.7 m, versus pure Manhattan 16 streets, 419 m², 28.8 m;
    - 0 invalid buildings, 0 crossings, no duplicate ownership.
  - Seams: 10 unsupported mixed (gate kept), 4 urban boundaries, 1 healed.
  - Regression: PLAY-01E to CITY-02F hashes unchanged.
- **Performance:**
  - Manhattan growth 8-12 s (negotiated chunk generates base plus hybrid);
  - Venice 2-7 s;
  - DNA sample 0.8 µs;
  - browser frames p50 7 ms, p95 13.9 ms;
  - seed switch under 0.3 s.
- **Screenshots:** task CITY-03A, Seed 6202, Manhattan (-5, 2) + Venice (-1, 0), parameters above.
  - ![CITY-03A transition City View](../assets/screenshots/procedural-mini-world/city-03a-d-transition-city-view-after.png)
  - ![CITY-03A DNA diagnostics](../assets/screenshots/procedural-mini-world/city-03a-b-dna-diagnostics-debug.png)
  - All captures, including the A/B/C comparison, are in the [verification](./A-City-of-Cities/CITY-03A-VERIFICATION.md#captures) and [hybrid morphology](./A-City-of-Cities/CITY-03A-HYBRID-MORPHOLOGY.md) reports.
- **Confirmed:**
  - unique DNA origins with authoritative card state;
  - encounter growth no longer blocked or stuck on a repeated failure;
  - atomic transactions with stage traces;
  - continuous world-space decay;
  - real hybrid blocks from both DNA policies;
  - Manhattan grid canonical.
- **Open issues:**
  - seam completion inside negotiated areas (planSeam interface);
  - duplicated base generation in negotiated chunks;
  - Venice terrain rules limit Venice-side growth;
  - carried over: CITY-02E root cause, runtime-specific signatures, slow undo and replay.
- **Reports:** [unique DNA origins](./A-City-of-Cities/CITY-03A-UNIQUE-DNA-ORIGINS.md) · [encounter stability](./A-City-of-Cities/CITY-03A-ENCOUNTER-STABILITY.md) · [DNA decay](./A-City-of-Cities/CITY-03A-DNA-DECAY.md) · [hybrid morphology](./A-City-of-Cities/CITY-03A-HYBRID-MORPHOLOGY.md) · [verification](./A-City-of-Cities/CITY-03A-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-03A.

### CITY-03B — Fix the Blocked Encounter Corridor

- **Date / Stage / Single question:** 2026-11-23 / playable growing world / why can the chunks between two established cities not be grown, and can a validated correction let a city advance toward the other without bypassing hard constraints?
- **Reused files or functions:**
  - the CITY-03A world (extended as `FrontierWorld`) and page;
  - the CITY-02D origin-first terrain event (`terrainEvent`, `originTerrain`, `dryLiftFor`) for growth-time genesis;
  - the unchanged candidate evaluation, generators and validators.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-03b/` (5 files plus evidence);
  - four scripts, four reports, four PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-03B-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan (-5, 2), Venice (-1, 0).
  - Nine-event reconstruction: founding plus Manhattan (-4, 2), Venice (-2, 0), Manhattan (-3, 2), Venice (-2, 1), Manhattan (-2, 2).
  - Genesis policy `CITY-03B/growth-genesis/v1` (growing city's DNA, at least 25 % buildable after genesis).
  - Corridor costs 1 / 1.5 / 2 / 3 / +6; window: both cities plus 2 chunks.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-03b/index.html>;
  - frontier audit of every chunk between the territories, before and after, on the same nine events;
  - bounded genesis search;
  - Node evidence (paths, genesis, terrain-only, blocked reasons, ranking = label, retries, validity, replay, uniqueness, legacy);
  - a GPU Chrome session; a built-page check; PLAY-01B regression.
- **Result + checked data:**
  - Before:
    - Venice (-3, 0) "water required 0.008" and (-1, -1) "slope barrier 12.18 deg" were refused before generation, with no genesis;
    - Manhattan (-5, 1) was eligible but hidden by the cap;
    - Manhattan (-1, 2) and Venice (-3, 1) were refused after generation (genuine).
  - After:
    - (-3, 0) genesis → network refusal → terrain-only commit (`e49ec5f4`, Node = Chrome);
    - (-1, -1) genesis + urban region (valid);
    - (-5, 1) listed and grown;
    - the genuine refusals unchanged;
    - genesis search: 8 genesis + urban, 2 terrain-only.
  - Path "both" (free gap 3 → 0) and Venice-led path (3 → 0) replay exactly (`d3dd9184`, `6a1dcb34`).
  - All regions valid; 0 duplicate building owners (the 181 "duplicates" first counted were one healed seam shown in both regions).
  - Regression: CITY-03A `1c2a5240`, CITY-02F `30c3567f`.
- **Performance:**
  - genesis + urban 3.6-9.0 s; terrain-only 2.0-4.9 s;
  - repeat refusals 0 ms;
  - replay 34-62 s;
  - browser heap 187 MB.
- **Screenshots:** task CITY-03B, Seed 6202, nine-event world, parameters above.
  - ![CITY-03B frontier states](../assets/screenshots/procedural-mini-world/city-03b-a-frontier-states-after.png)
  - ![CITY-03B terrain committed](../assets/screenshots/procedural-mini-world/city-03b-c-genesis-result-after.png)
- **Confirmed:**
  - unknown frontier territory is now an opportunity for genesis;
  - terrain and urban eligibility are separate;
  - terrain-only commits are explicit;
  - the complete frontier is visible;
  - one source for ranking and label;
  - no remote growth, no invented roads, atomic refusals, exact replay.
- **Open issues:**
  - genesis is not influence-blended and reshapes strongly;
  - the landform classifier ignores genesis;
  - terrain-only chunks have no 2D terrain imagery;
  - the exact screenshot world is unavailable;
  - one bundled-Node segfault in a replay-heavy run (not investigated);
  - carried-over CITY-03A / CITY-02E limits.
- **Reports:** [root cause](./A-City-of-Cities/CITY-03B-FRONTIER-ROOT-CAUSE.md) · [terrain growth repair](./A-City-of-Cities/CITY-03B-TERRAIN-GROWTH-REPAIR.md) · [encounter corridor](./A-City-of-Cities/CITY-03B-ENCOUNTER-CORRIDOR.md) · [verification](./A-City-of-Cities/CITY-03B-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-03B. DNA fusion is not claimed by this repair.

### CITY-03C — Pocket-Scale Urban Morphology Benchmark

- **Date / Stage / Single question:** 2026-11-23 / playable growing world / can one shared, rule-based morphology grammar make a 150–250 m window spatially richer, and produce visibly different organisations per DNA, without inventing parcels?
- **Reused files or functions:**
  - the CITY-03B world (extended as `PocketWorld`) and page;
  - the building-override path of PLAY intensification;
  - the PLAY-01A validator and `footprintsOverlap`;
  - the GROWTH-02B courtyard measure;
  - the CITY-03A influence field for transition parameters.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new isolated `experiments/city-03c/` (7 files plus evidence);
  - three scripts, five reports, 18 PNGs;
  - one Vite input; this log and the handoff.
  - [Exact list](./A-City-of-Cities/CITY-03C-VERIFICATION.md#exact-modified-files). Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan (-5, 2), Venice (-1, 0).
  - Growth into M(-4, 2), V(-2, 0), M(-4, 1), M(-3, 1), M(-2, 1); base hash `9fcda722`.
  - Grammar `CITY-03C/pocket-grammar/v1`.
  - Windows: A1 (-5120, 2048) r 100; A2 (-4490, 2134) r 110; B (-1184, -49) r 110; C (-3072, 1024) r 100.
  - [Parameters](./A-City-of-Cities/CITY-03C-MORPHOLOGY-GRAMMAR.md#dna-configurations).
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/city-03c/index.html>;
  - same-function baseline and after measurements;
  - Node integrity, determinism and replay checks;
  - a GPU Chrome session with identical-camera captures;
  - a built-page check; PLAY-01B guard.
- **Result + checked data:**
  - Manhattan core: street wall 0.941 → 0.949, attached 0.20 → 1.0, height P50 kept at 93.6 m, corners add variance.
  - Manhattan outer: 2 perimeter-court blocks, courts 2,033 → 6,085 m² each (real enclosure).
  - Venice: waterfront rows; built at water 6 → 13 of 19; attached 0.008 → 0.871; 11 validator fallbacks.
  - Transition (w 0.47–0.76): blended street walls.
  - All 325 grammar footprints are valid, with no overlaps; streets, blocks and parcels are unchanged; buildings outside the windows are unchanged.
  - Node = Chrome `ee7cfb71`; replay and undo are exact; the camera is neutral.
  - Two defects were found and fixed during the task:
    - a missing court-intensity gate;
    - court blocks whose parcel ring is open (now refused).
  - Venice sparsity is due to parcels covering 17 % of block area; it was not filled.
- **Performance:**
  - grammar 5–24 ms per window;
  - request to visible 0.92–1.03 s;
  - City View P95 7.3 ms;
  - browser heap 121 MB.
- **Screenshots:** task CITY-03C, Seed 6202, world and windows above. [All captures](./A-City-of-Cities/CITY-03C-POCKET-BENCHMARK.md#captures).
  - ![CITY-03C A2 oblique after](../assets/screenshots/procedural-mini-world/city-03c-a2-court-oblique-after.png)
  - ![CITY-03C Venice rules](../assets/screenshots/procedural-mini-world/city-03c-b-venice-rules-debug.png)
- **Confirmed:**
  - one engine, DNA as data;
  - three distinct organisations;
  - real courtyards;
  - atomic, undoable pocket events;
  - no new view-mode buttons;
  - bounded detail.
- **Open issues:**
  - Venice needs interior lanes and parcelization;
  - parcels keep a 1 m gap, so there are no literal party walls;
  - court eligibility is rare (open parcel rings);
  - 11 half-plane fallbacks on non-convex parcels;
  - no recording;
  - DNA fusion not claimed.
- **Reports:** [reference study](./A-City-of-Cities/CITY-03C-REFERENCE-STUDY.md) · [pocket benchmark](./A-City-of-Cities/CITY-03C-POCKET-BENCHMARK.md) · [morphology grammar](./A-City-of-Cities/CITY-03C-MORPHOLOGY-GRAMMAR.md) · [multi-scale exploration](./A-City-of-Cities/CITY-03C-MULTISCALE-EXPLORATION.md) · [verification](./A-City-of-Cities/CITY-03C-VERIFICATION.md).
- **Review status:** Pending review.
- **Next single task:** human review of CITY-03C.

### FUSION-01 — Eliminate Origin-Owned Generation

- **Date / Stage / Single question:** 2026-11-24 / playable growing world / does the city that requests growth decide the geometry of the new region, and can the spatial DNA field decide it instead?
- **Reused files or functions:**
  - the CITY-03C world and page;
  - the existing generators (raw `generateChunk` per DNA);
  - `interCityPlan` gates;
  - the existing validators, undo and replay.
  - The PLAY-01E legal operations were copied into `fusionNetwork.js` without the primary role.
  - No shared module was edited.
- **Changed files + working-tree state:**
  - new `experiments/fusion-01/`;
  - three scripts, nine PNGs, one report;
  - Vite input `fusion`; this log and the handoff.
  - Not committed.
- **Seed / City DNA / key parameters:**
  - Seed 6202; Manhattan (-5, 2), Venice (-1, 0).
  - The CITY-03B nine-event actions (pre-growth `21deb16a`); target (-3, 1).
  - [Rules](./A-City-of-Cities/FUSION-01-REPORT.md#2-change-isolated-versioned).
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/fusion-01/index.html>;
  - root-cause audit on identical copies;
  - decisive A/B experiment;
  - five controlled compositions;
  - field continuity, connections, replay and undo;
  - GPU Chrome.
- **Result + checked data:**
  - Before: on the CITY-03B world, Manhattan growth was accepted with a Manhattan base and Venice growth was refused (initiator's integrity root).
  - After: both requests give identical signatures and hash `3dc20350`.
  - The five compositions give 0 → 7.0 km of Venice streets and block area P50 11,654 → 355 m².
  - The balanced case mixes Manhattan streets, Venice streets and lanes at fused junctions.
  - 6 cross-city joins to Venice.
- **Performance:** fused grow 11–14 s; replay of 11 events 93 s.
- **Screenshots:** task FUSION-01, Seed 6202, world above.
  - ![FUSION-01 balanced composition](../assets/screenshots/procedural-mini-world/fusion-01-dna-c-compare.png)
  - ![FUSION-01 world](../assets/screenshots/procedural-mini-world/fusion-01-world-after.png)
- **Confirmed:**
  - geometry does not depend on the initiator;
  - the DNA field changes topology, blocks and parcels;
  - real joins to both cities;
  - exact replay and undo.
- **Open issues:**
  - the steward label still selects the access route;
  - the structural DNA keys block mode and random streams;
  - genesis is not blended;
  - the cost is 2 DNA generations per region;
  - the user's exact (-1, -1) world was not available.
- **Reports:** [FUSION-01 report](./A-City-of-Cities/FUSION-01-REPORT.md).
- **Review status:** Pending review.
- **Next single task:** human review of FUSION-01.

### REBOOT-01 — A Compact, Responsive, Spatially Rich Procedural World Prototype

- **Date / Stage / Single question:** 2026-11-24 / playable world prototype / can one shared spatial plan for a compact 3072 m world replace per-chunk generation, so that growth is immediate, mixed-DNA fabric is real, and the result can be explored at every scale?
- **Reused files or functions:**
  - concepts only: the CITY-02F camera modes and collision, the CITY-03C morphology rules (street wall, courtyard, corner, waterfront), the PLAY-01E palette;
  - no legacy generator is called. Profiling showed why: one legacy grow regenerates a whole 1024 m chunk ([legacy profile](../../experiments/reboot-01/evidence/legacy-profile.json)).
- **Changed files + working-tree state:**
  - new `experiments/reboot-01/`: `core/` (rng, terrain, plan, blockGeometry, world, mesh), `worker.js`, `render.js`, `minimap.js`, `main.js`, `index.html`, `style.css`, `evidence/`;
  - new `scripts/verify-reboot-01.mjs` and `scripts/play-reboot-01-browser.mjs`;
  - Vite input `reboot`, this log, the handoff.
  - `VISION.md`, `ACCEPTANCE.md` and `studio.css` in the folder were written by another session and are not used by the page.
  - Not committed.
- **Seed / City DNA / key parameters:**
  - Seeds 6202, 6203 (browser) and 6204 (Node); Manhattan and Venice, one origin each.
  - 3072 m world; 12 × 12 interaction grid of 256 m; origin spacing ≥ 1,024 m.
  - One 40 m lattice in a seed-fixed frame; 2.5 m morphology sub-grid.
  - Influence: 1 − smoothstep(180 m, 1300 m); development where the total influence is ≥ 0.1.
- **Method:**
  - **Shared plan.** Every street, canal and block is a decision on the lattice, taken from the absolute and relative DNA influence at its position:
    - avenues where Manhattan's influence is ≥ 0.18 and its share is ≥ 0.3;
    - cross streets by Manhattan share; Venice collectors, calli and canals by Venice share;
    - short bridges only on major lines.
  - **Development unit = one block.** It has frontage lots, corner lots, a ring of buildings with rear yards and corti, and waterfront quays. Heights rise toward Manhattan's core, with towers only on avenue and corner lots.
  - **Freezing.** A commit freezes its nodes and edges, so founding a second city re-plans only unbuilt land.
  - **Worker look-ahead.** A bounded queue of at most 40 blocks.
  - **Construction.** Stages are played on the GPU from per-vertex birth times.
- **Entry point + verification method:**
  - <http://127.0.0.1:4470/experiments/reboot-01/index.html> (`?lookahead=0` gives cold timing).
  - Node: `.tools/node-v24.19.0-win-x64/node.exe scripts/verify-reboot-01.mjs`.
  - Browser (GPU Chrome, real pointer input, records the session): `scripts/play-reboot-01-browser.mjs 6202 6203`.
- **Result + checked data:**
  - **Node 27/27**, on three seeds:
    - refused actions leave the world unchanged;
    - founding Venice leaves committed Manhattan geometry unchanged;
    - the two cities join into one street-and-quay network;
    - geometry: 0 footprint vertices inside a carriageway, 0 on water, 0 overlaps;
    - export → replay is exact;
    - cached = cold;
    - a balanced block (Venice share 0.48) is identical when reached from either side;
    - both Chrome-played worlds replay in Node to the Chrome hash (`03fe16ff`, `6de96def`).
  - **Browser 12/12**, no page errors. Unknown world → card drag → translucent preview → double-click → both cities → click and hold-and-move growth → views → new seed → repeat.
  - **Mixed DNA, seed 6202** (Venice share 0–0.2 → 0.8–1):
    - block area P50 19,200 → 1,600 m²;
    - lots per ha 10 → 50;
    - building height P50 54 → 18 m.
  - Avenues hand over to collectors; 28 junctions where Manhattan streets meet calli or canals; 36 blocks bounded by both systems.
- **Performance (before → after):**
  - Legacy FUSION-01 path: one grow 16.3 s; replay of 9 events 86 s; 57 % of CPU in parcel and building generation.
  - REBOOT-01 (RTX 4060, Chrome, request → result applied on the page):

    | Measure | n | Result | Target |
    |---|---|---|---|
    | Cached development | 210 | p50 2.5 ms, p95 7.3 ms | < 500 ms |
    | Cold development (`?lookahead=0`) | 22 | p50 7.1 ms, p95 15.7 ms | 1–2 s |
    | Founding (8 / 32 core blocks) | 2 | 51 / 75 ms | — |
    | Pointer feedback | — | p95 7.7 ms | < 100 ms |
    | Frame interval while the look-ahead runs | — | p95 7.5 ms, p99 10.6 ms | stable |

  - Look-ahead queue: at most 37 (bound 40). JS heap: 45 MB.
  - Node: cold develop p50 1.8–2.3 ms; replay of about 70 events 160–215 ms.
- **Screenshots + recording:** seed 6202, Manhattan (1, 1), Venice (4, 4) unless noted.
  - ![REBOOT-01 world](../assets/screenshots/procedural-mini-world/reboot-01-world-after.png)
  - ![REBOOT-01 city](../assets/screenshots/procedural-mini-world/reboot-01-city-after.png)
  - ![REBOOT-01 pocket](../assets/screenshots/procedural-mini-world/reboot-01-pocket-after.png)
  - ![REBOOT-01 explore](../assets/screenshots/procedural-mini-world/reboot-01-explore-after.png)
  - ![REBOOT-01 transition](../assets/screenshots/procedural-mini-world/reboot-01-mixed-debug.png)
  - Seed 6203: [world](../assets/screenshots/procedural-mini-world/reboot-01-seed-6203-world-after.png).
  - Unknown world: [before](../assets/screenshots/procedural-mini-world/reboot-01-s6202-unknown-before.png); preview: [debug](../assets/screenshots/procedural-mini-world/reboot-01-s6202-preview-debug.png).
  - Recording: `experiments/reboot-01/evidence/reboot-01-playthrough.avi` (MJPEG, 76 s, 960 × 600, 31 MB).
- **Confirmed:**
  - growth no longer recomputes chunks;
  - mixed fabric is generated by shared rules on one lattice (not labels or colours);
  - committed geometry is frozen across re-plans;
  - all views draw the same buffers (the hash is unchanged by view changes).
- **Open issues:**
  - Buildings are extruded footprints: no roof forms or façade detail.
  - Venice coastline and canals sit on a 2.5 m raster.
  - Canals are drawn at ground level (not sunk).
  - Hold-and-move picks the frontier nearest the pointer, so growth cannot jump water wider than 160 m.
  - No undo in this prototype.
  - 2 DNAs only. Older worlds are untouched.
- **Review status:** Pending review.
- **Next single task:** human review of REBOOT-01.

### REBOOT-01-DNA ? 12-city DNA registry
- Date / Stage / Single question: 2026-11-24 / REBOOT-01 / Can one ES module expose the same placement, network, and morphology schema for all 12 requested cities?
- Reused files or functions: REBOOT-01 placement, lattice, frontage, depth, and card defaults. Earlier City DNA profiles provided spatial references.
- Changed files + commit or working-tree state: Added [cityRegistry.js](../../experiments/reboot-01/core/cityRegistry.js) in the working tree.
- Seed / City DNA / key parameters: Seed-independent. Twelve city presets with network spans in 40 m lattice cells and a 1,024 m minimum origin spacing.
- Entry point + verification method: Imported the ES module in Node and checked city IDs, field types and ranges, roof types, helper behavior, and matching Manhattan and Venice baseline values.
- Result + checked data: All 12 entries passed. Known IDs returned their preset and unknown IDs returned `null`. The list returned all presets in registry order.
- Screenshots: None (data-only module).
- Confirmed: The registry can be imported independently of the world generator.
- Open issues: Runtime generation from the registry is outside this task. The new values are exploratory presets.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01.

### REBOOT-01-DNA-INTEGRATION — 12-city registry in the playable world
- Date / Stage / Single question: 2026-11-24 / REBOOT-01 / Can the shared world found every registered city while preserving the Manhattan and Venice replay signatures?
- Reused files or functions: City registry, terrain placement probes, shared warped lattice, block geometry metadata, and city card drag and founding flow.
- Changed files + commit or working-tree state: Updated the REBOOT-01 world, plan, block geometry, and card UI in the working tree.
- Seed / City DNA / key parameters: Existing suite on 6202, 6203, and 6204. Independent founding for all 12 presets on 6202, using each preset's land and water thresholds and 1,024 m origin spacing. Influence retains the 180–1,300 m falloff.
- Entry point + verification method: `node scripts/verify-reboot-01.mjs`; Node founding, building metadata, replay, and influence checks; Chrome pointer interaction and card layout checks at 1,440, 768, 390, and 320 px.
- Result + checked data: 27/27 existing checks passed, including matching hashes for two archived browser worlds. All 12 cities founded separately and produced building parts with matching city, roof, and façade metadata; all 12 replay hashes matched. The mixed Paris and Fez warp matched the mean of both registered warps at equal influence. In Chrome, dragging and double-clicking Paris founded four core blocks with 293 building parts.
- Screenshots: REBOOT-01-DNA-INTEGRATION, seed 6202, Paris at cell (2, 1), 200 m core radius, 22 m lattice warp, 1,024 m origin spacing. ![Registry cards and founded Paris core](../assets/screenshots/procedural-mini-world/reboot-01-dna-integration-cards-after.png)
- Confirmed: The registry drives placement, influence, lattice warp, card data, and building metadata. The shared baseline supplies building depth and height for shares outside the Manhattan and Venice rules.
- Open issues: Roof and façade styles are metadata only. The street and canal topology still follows the existing shared rules. Pending verification: touch-device gestures and hardware-browser performance for the expanded library.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01.

### REBOOT-01-ROOFS — Step A3, roof typologies

- Date / Stage / Single question: Evidence captured 2026-11-24 and checked 2027-02-15 / REBOOT-01 / Can the building mesh express four roof types from City DNA?
- Reused files or functions: City DNA roof and façade metadata, `blockMesh`, and its building buffer.
- Changed files + commit or working-tree state: The roof implementation was already in the working tree. This entry records its evidence and verification.
- Seed / City DNA / key parameters: Seed-independent rectangular roof verification fixture, 24 × 14 m footprint and 12 m wall height. Manhattan uses flat, Venice gabled, Paris mansard, and Kyoto eaved roofs.
- Entry point + verification method: Built the four fixture meshes in Node and checked finite vertices and maximum height. Inspected the existing four-panel roof comparison.
- Result + checked data: Peak heights were 12.00 m, 14.80 m, 14.20 m, and 14.48 m in the city order above.
- Screenshots: REBOOT-01-ROOFS, Manhattan, Venice, Paris, and Kyoto. The archived comparison supplies city and roof labels. Its seed and dimensions were unrecorded. ![Flat, gabled, mansard, and eaved roof comparison](../assets/screenshots/procedural-mini-world/reboot-01-roofs-typologies-after.png)
- Confirmed: The four roof types produce the expected flat or raised profiles in the fixture.
- Open issues: None in the rectangular fixture.
- Review status: Pending review.
- Next single task: Review Step A4 and the combined world appearance.

### REBOOT-01-LANDSCAPE — Step A4, 3D landscape and greening

- Date / Stage / Single question: 2027-02-15 / REBOOT-01 / Can local City DNA place distinct 3D planting while keeping tree crowns clear of buildings and carriageways?
- Reused files or functions: City DNA influence and landscape styles, the block's yard and plate masks, frozen edge widths, terrain height sampling, and the existing building buffer and extrusion timing.
- Changed files + commit or working-tree state: Updated `core/blockGeometry.js`, `core/mesh.js`, and `scripts/verify-reboot-01.mjs` in the working tree. The verifier can write its JSON report to a temporary path via `REBOOT_VERIFICATION_OUTPUT`.
- Seed / City DNA / key parameters: World seeds 6202, 6203, and 6204. Twelve city DNA fixtures on seed 6202. Crowns use a 0.15 m clearance pad and tree extrusion starts 0.15 s after the corresponding building stage delay. Amsterdam and Chicago reserve at least two subcells for natural-shore planting strips.
- Entry point + verification method: Ran `node scripts/verify-reboot-01.mjs`. Fixtures checked canopy clearance, stable anchors, City DNA style, buffer bounds, ground heights, and extrusion delays. Founded Paris in Chrome by dragging and double-clicking its card preview, then checked the building buffer and viewport width.
- Result + checked data: 27/27 checks passed. Block mesh p50 was 0.08, 0.10, and 0.09 ms respectively across 120 samples per world seed. The fixtures produced 49 Manhattan park trees, 24 Amsterdam quay trees, 20 Paris boulevard trees, and 24 Singapore collector trees. Venice produced zero street trees and planted 6 of 20 seeded campi. Chrome rendered foliage across four Paris core blocks and showed no horizontal overflow at 1,440 or 390 px.
- Screenshots: REBOOT-01-LANDSCAPE, seed 6202, Paris at cell (2, 1), 420 m camera distance, 1,440 × 900 capture. The real Chrome capture `reboot-01-landscape-after.png` is in the system temporary folder to respect the four-file edit scope.
- Confirmed: Identical anchors on replay and on cold and cached generation. Park, courtyard, quay, corridor, and contour-aligned terrace planting use city-specific faceted canopies. Venice planting is limited to sparse courtyard and campo trees.
- Open issues: Terrace trees follow the existing terrain contour through yards. Amsterdam planting uses existing canal edges and natural shorelines. Pending verification: visual inspection of the other city DNAs in Chrome and physical touch-device behavior.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01.

### PLAY-01C-VIZ — Step B1–B4, 12-city cards, frontier probe, discovery edge, and integrated browser evidence

- Date / Stage / Single question: 2026-11-24 / REBOOT-01 / Do the PLAY-01C UI layers (12-city card shelf, blended-DNA frontier probe and highlight, discovery edge) work in the browser together with the 12-city roofs and 3D greenery?
- Reused files or functions: `__reboot` test hooks (`validCells`, `worldToScreen`, `idle`), the card drag, double-click founding, and frontier-click helpers from `scripts/play-reboot-01-browser.mjs`, and the existing Playwright Chrome flow. No new installs.
- Changed files + commit or working-tree state: Added four PNGs and this entry. No code changed. The temporary capture script was deleted after the run. Not committed.
- Seed / City DNA / key parameters: Seed 6202, 1,440 × 900 viewport, Vite dev server on port 4475. Founded Manhattan at cell (1, 1), Venice at (4, 4) (1,086 m apart), and Paris at (7, 1). Ran 22 alternating frontier clicks between Manhattan and Venice, then 10 clicks at Paris. Final world hash `435db475`: 132 committed blocks, 53 mixed blocks (Venice share 0.3–0.7), and 3,255 building parts.
- Entry point + verification method: Ran a headless Chrome script (`--use-angle=d3d11`) with real pointer input for card drags, double-click founding, and frontier clicks and hovers. Checked the DOM, the `__reboot` state, and console and page errors.
- Result + checked data: 7/7 checks passed.
  - 12 cards rendered, each with art, a title, and a nonzero size, with no horizontal overflow.
  - A third city (Paris) founded at a valid cell.
  - At least 10 mixed blocks appeared (53 in total).
  - Hovering the frontier block nearest the mixed blocks (73 m away) highlighted its candidate set and showed this probe text: `Frontier block · Venice 61% / Manhattan 39% · click grows 3 blocks · geometry ready`.
  - Explore mode was active, and the hash stayed `435db475` across the City and Explore views.
  - Zero console or page errors.
- Screenshots: PLAY-01C-VIZ, seed 6202, City DNA Manhattan + Venice + Paris, world hash `435db475`.
  - World View, top-down at 4,300 m. The card shelf shows the first four of 12 cards and scrolls for the rest. The discovery edge runs around the grown area. ![12 cards and World View](../assets/screenshots/procedural-mini-world/reboot-01-b4-12cards-world.png)
  - City View at 700 m, pitch -0.75 rad. The warm hover set and the dark hovered block sit on the Venice/Manhattan frontier, with the probe in the side panel. ![Mixed frontier probe](../assets/screenshots/procedural-mini-world/reboot-01-b4-mixed-frontier-probe.png)
  - Oblique City View at 650 m, aimed at the centroid of the three origins (1152, 640). It shows Manhattan flat-roof towers, Venice gabled roofs, and Paris mansard roofs with courtyard and boulevard trees. ![Roofs and trees](../assets/screenshots/procedural-mini-world/reboot-01-b4-city-roofs-trees.png)
  - Explore View at eye level, spawned near the Paris origin. It shows a boulevard with conical street trees, continuous facades, and mansard roof edges. ![Pocket Explore](../assets/screenshots/procedural-mini-world/reboot-01-b4-pocket-explore.png)
- Confirmed: The 12-city shelf, blended-DNA hover probe, and highlight work alongside the registry roofs and 3D planting in one live session, with no errors and no geometry change from switching views.
- Open issues:
  - At 1,440 × 900 the shelf shows only four cards at once.
  - The probe percentages are the top two influence shares, so they omit any third-city share.
  - Pending verification: GPU hardware frame rate (this run was headless), touch input, and other seeds.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01 with PLAY-01C-VIZ.

### REBOOT-01-ROUND2 — Multi-city probe, card filters, facade rhythm, and GPU showcase

- Date / Stage / Single question: 2026-11-24 / REBOOT-01 / Can the player read three-city blends, browse all 12 cards by spatial family, and tell city styles apart from facade rhythm, with real GPU Chrome evidence for Kyoto, Amsterdam, and Barcelona?
- Reused files or functions: Influence shares from `influenceAt`, the registry `category` field, the existing building buffer layout (11 floats per vertex), the `__reboot` test hooks, and the PLAY-01C-VIZ Playwright card-drag and frontier-click pattern. No new installs.
- Changed files + commit or working-tree state: Updated `experiments/reboot-01/main.js`, `index.html`, `style.css`, `render.js`, and `core/mesh.js` in the working tree. Not committed.
  - The probe lists every influence share of at least 5% (up to four cities, strongest first) instead of the top two.
  - Five filter pills above the shelf: All (12), Grid (4), Canal (2), Hillside (2), and Organic / Poly (4: Paris, Fez, Tokyo, Singapore). Drag-to-place and the used state are unchanged.
  - Facade rhythm: the mesh writes a rhythm code into the wall red channel (`r + 2 × code`), so the vertex stride is unchanged. The shader draws five rhythms in wall space: (1) glazed mullion grid, used for Manhattan, Tokyo, Singapore, and any non-timber part over 36 m; (2) punched windows with string courses, a rusticated ground floor, and a warm cornice for Paris, Barcelona, and Chicago; (3) narrow framed canal-house windows with a light coping for Amsterdam and Venice; (4) timber posts and rails over plaster for Kyoto; (5) sparse small openings in whitewash or render for Santorini, Lisbon, and Fez. Stripes fade to their mean tone when they fall below one pixel, so the City view keeps each style's average tone.
- Seed / City DNA / key parameters: Seed 6202. Kyoto at cell (1, 1), Amsterdam at (2, 5), and Barcelona at (5, 2): the most compact valid triad under the 1,024 m spacing. Each city got 9 frontier clicks with 700 ms pauses. Santorini was then founded at (10, 1). World hash `7802def0` before Santorini and `51e86b03` after, with 48 committed blocks and 3,530 building parts.
- Entry point + verification method: `node scripts/verify-reboot-01.mjs`. The browser run used a temporary Playwright script, deleted after the run, against system Chrome (`channel: 'chrome'`, headless, `--use-angle=d3d11`) and Vite on port 4476. It used real pointer input for filter pills, card drags, double-click founding, frontier clicks, and hovers. The mobile check used a 390 × 844 touch context.
- Result + checked data: 27/27 verifier checks passed. Block mesh p50 was 0.12 ms on seed 6204. Browser: 13/13 checks passed.
  - The WebGL renderer was a real GPU: `ANGLE (Intel, Intel(R) UHD Graphics, Direct3D11)`.
  - Pointer feedback: p50 3.3 ms, p95 7.2 ms, max 28.4 ms, over 87 events.
  - Cached growth: p50 4.1 ms, max 8.6 ms, over 27 clicks. All 27 hit the cache, so cold growth was not measured.
  - City View frame interval: p95 8.0 ms over 120 frames.
  - Probe text: `Frontier block · Barcelona 37% / Kyoto 33% / Amsterdam 30% · click grows 2 blocks · geometry ready`.
  - Filter counts were 12 / 4 / 2 / 2 / 4, and the four founded cards kept the used state.
  - Mobile: document width 390 px, no panel overflow, and the rightmost pill ended at 285 px.
  - Zero console or page errors.
- Screenshots: REBOOT-01-ROUND2, seed 6202, City DNA Kyoto + Amsterdam + Barcelona, world hash `7802def0`, 1,440 × 900.
  - City View at 1,500 m, yaw -45°, pitch -40°, aimed near the triad centroid. It shows Kyoto's eaved dark roofs on a fine grid, Amsterdam's canal houses along the river, and Barcelona's chamfered courts with court trees. The Grid filter is active. ![Kyoto, Amsterdam and Barcelona in City View](../assets/screenshots/procedural-mini-world/reboot-01-c2-kyoto-amsterdam-barcelona.png)
  - Explore View at eye level, spawned near the Barcelona origin. It shows punched windows, string courses, and warm cornices, with the Grid filter pill active and the Barcelona and Kyoto cards greyed as founded. ![Card filters and Explore facade rhythm](../assets/screenshots/procedural-mini-world/reboot-01-c2-card-filters-and-explore.png)
- Confirmed: The probe now shows a third city's share. The filter pills cut the shelf to at most 4 cards per family. Facade rhythm separates European masonry, canal-house, and timber styles at Explore scale with no change to geometry, hashes, or buffer layout.
- Open issues:
  - The mullion rhythm (code 1) and the whitewash rhythm (code 5) were not captured, because the triad had no towers or whitewashed cities.
  - The probe line keeps the last hover text after the view changes.
  - The run used a headless window, not a visible one.
  - Pending verification: physical touch devices, cold growth timing in this session, and other seeds.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01-ROUND2.

### REBOOT-01-D1 — Extreme 12-city DNA differentiation

- Date / Stage / Single question: 2026-11-24 / REBOOT-01 / Can the registry values (spans, lane and canal rates, lot depth and frontage) plus per-city massing make all ten non-Manhattan / Venice cities measurably distinct, while legacy Manhattan / Venice worlds stay identical?
- Reused files or functions: `CITY_REGISTRY` network and morphology fields, `influenceAt` shares, the Venice canal growth pass, the existing frontage-ring, corner-lot, podium / tower, and roof code. No new installs.
- Changed files + commit or working-tree state: Updated `experiments/reboot-01/core/plan.js`, `core/blockGeometry.js`, and `core/mesh.js`. Added `scripts/probe-reboot-01-dna.mjs`. Working tree only, not committed.
  - Legacy gate: the new rules run only when an origin is neither Manhattan nor Venice. Otherwise the original code path runs unchanged.
  - `plan.js`: each DNA votes for its own line class with its local share. Primary lines run every `primarySpan` cells and secondary lines every `secondarySpan`. A line holds at a share of 0.45 or more and becomes a collector hand-over between 0.2 and 0.45. Other edges become lanes (`C.CALLE`) at the share-weighted `alleyProb`. Grid DNAs (Chicago, Barcelona, Kyoto) put their lane on the mid-block line, continuous along the block. Organic and hillside DNAs scatter lanes per edge. Canal growth is shared by every DNA with `canalProb > 0`, so Amsterdam (0.24) now cuts canals as well as Venice (0.16). Park and square blocks follow the landscape style, but never within 260 m of an origin.
  - `blockGeometry.js`: lot depth (arithmetic mean) and frontage (geometric mean) blend the registry `depthM` and `frontM` by share. Chicago builds 70% of its 40 m lot depth, which leaves a rear yard toward the alley. Fez lots become riads at `courtProb` (0.9): the whole lot is built around a court carved 5 m, or 2.5 m, in from the lot line. The per-city floor counts used are Chicago 16–50 (podium plus tower near the core, on avenues and corners) or 5–8, Tokyo 10–16 or 2–4, Singapore 14–32 sky towers on low podiums or 4–6, Paris 6–7, Barcelona 5–6, Kyoto 2–3, Santorini 1–3, Fez 2–4, Amsterdam 3–5 (+1 on water), and Lisbon 3–5. Storey heights vary by city. Mixed positions blend heights geometrically by share.
  - `mesh.js`: per-city wall and roof sets are picked per building by a footprint hash. Santorini is whitewash `#f4f6f8` with Aegean blue `#2d6ea3` roofs on about 20% of buildings. Fez is ochre and sandstone, and Kyoto dark cedar with slate roofs. Chicago is brick and limestone, with steel above 42 m. Barcelona is terracotta and ochre. Singapore is pale concrete with emerald roof gardens. The Venice share still tints transitions. Manhattan and Venice parts keep the old palette, and the vertex layout is unchanged.
- Seed / City DNA / key parameters: Seed 6202. Each city was founded alone at the valid cell nearest the world centre, then grown with 12 develop calls (radius 900 m) at its origin.
- Entry point + verification method: `node scripts/verify-reboot-01.mjs`, then `node scripts/probe-reboot-01-dna.mjs 6202 <cities>` (output in `experiments/reboot-01/evidence/reboot-01-d1-probe.json`). A mixed world on seed 6202 (Chicago, Amsterdam, Venice, Manhattan) was also checked with export and replay.
- Result + checked data: 27/27 verifier checks passed, including `browser-6202-replay` and `browser-6203-replay` with unchanged hashes. The 12-city landscape fixtures also passed. Probe on seed 6202:

| City | Blocks | Height p50 / max (m) | Lot p50 (m²) | Towers | Courts | Trees | Canals planned | Mesh p50 (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chicago | 54 | 27.4 / 183.2 | 469 | 84 | 10 | 449 | 0 | 0.2 |
| Santorini | 81 | 6.0 / 9.0 | 48 | 0 | 0 | 1,164 | 0 | 0.1 |
| Kyoto | 57 | 6.3 / 9.3 | 90 | 0 | 0 | 1,074 | 0 | 0.9 |
| Amsterdam | 68 | 13.4 / 16.6 | 78 | 0 | 0 | 446 | 207 | 0.1 |
| Barcelona | 47 | 20.6 / 20.6 | 431 | 0 | 2 | 1,651 | 0 | 0.2 |
| Paris | 52 | 20.4 / 23.6 | 191 | 0 | 6 | 1,041 | 0 | 1.0 |
| Fez | 110 | 9.5 / 12.6 | 158 | 0 | 526 | 172 | 0 | 0.0 |
| Tokyo | 75 | 10.6 / 51.4 | 84 | 0 | 0 | 122 | 0 | 0.0 |
| Singapore | 27 | 22.0 / 113.0 | 541 | 113 | 16 | 2,298 | 0 | 0.6 |
| Lisbon | 73 | 13.3 / 16.5 | 107 | 0 | 0 | 172 | 0 | 0.1 |

  - Built edges: Chicago 116 avenue / 273 street / 169 lane edges. Barcelona 154 avenue / 297 street / 13 lane. Kyoto 324 street / 61 lane. Amsterdam 66 canal edges built. Fez 235 lane / 40 collector. Santorini 185 lane / 29 collector.
  - The mixed world committed 147 blocks across all four cities and replayed to the same hash.
- Screenshots: none. The changes produce visual output, but no browser capture was made in this task.
- Confirmed: Legacy Manhattan / Venice worlds are byte-identical in hashes. The ten other DNAs now differ in road mix, lot size (48–541 m²), height profile, court count, and canal presence.
- Open issues:
  - Pending verification: the visual check in Chrome, and seeds other than 6202.
  - Saved worlds that contain non-Manhattan / Venice cities get new hashes. The ROUND2 triad hash `7802def0` no longer reproduces.
  - Tokyo station towers reach 51 m but stay single full-height parts, because their lots are too small for a podium split.
  - Paris and Kyoto mesh p50 is 0.9–1.0 ms in the probe, at the 1 ms budget. The verifier's legacy worlds stay well below it.
  - The task text had damaged floor ranges ("16?0", "6?" and so on). The ranges used above were my reading of it.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01-D1, with a Chrome capture of Chicago, Santorini, and Kyoto.

### REBOOT-01-D2 — Procedural macro-control and stylized 12-city browser showcase

- Date / Stage / Single question: 2026-11-24 / REBOOT-01 / Can a player steer growth at the macro level (a directive, a skyline density, waves of 6 blocks, auto-grow) with deterministic, replayable results, while default worlds keep every hash? Do Chicago, Santorini, and Kyoto read as distinct cities in real GPU Chrome?
- Reused files or functions: `World.candidates` / `develop` / `replay`, `generateBlock`, the worker `develop` message, the existing panel and button styles, and the `play-reboot-01-browser.mjs` drag-and-double-click founding flow (copied into a temporary script, now deleted). No new installs.
- Changed files + commit or working-tree state: Updated `experiments/reboot-01/core/world.js`, `core/blockGeometry.js`, `worker.js`, `index.html`, `style.css`, and `main.js`. Working tree only, not committed.
  - `world.js`: `develop(x, z, { k, radius, directive = 'balanced', density = 1 })`. `directive` and `density` are written on the `develop` event only when they are not the default, and `replay()` passes them back. `candidates(x, z, radius, directive)` scores `d - 70 m × bias`, where the bias is between 0 and 1. `balanced` keeps the plain distance sort. `core` uses origin proximity within 900 m (0.75) plus avenue or bridge frontage (0.25). `corridor` uses progress from the block's own origin toward the nearest other origin, or toward the world centre if there is only one origin. `green` gives 1 for park and campo blocks, 0.8 for canal, waterfront, or water-edge blocks, and 0 otherwise. Block traits come only from the plan and the terrain. Density is rounded to 0.1 and clamped to 0.6–1.6, then stored on the committed record.
  - `blockGeometry.js`: `generateBlock(..., density = 1)` and `applyDensity(geo, density)` set `y1 = y0 + (y1 - y0) × density` for every part. The cache always holds density-1 geometry. Any other density is a pure scaling of that geometry, so a slider change applies to the next committed block, and density 1 returns the original object.
  - `worker.js`: forwards `directive` and `density` for live and replayed develop events. Look-ahead meshes are density 1, so they are not reused for other densities.
  - UI: a Macro-Control section in `#panel` holds a Directive `<select>` (Balanced, Core Intensify, Corridor Expand, Green & Open) and a Skyline Density range (0.6–1.6, step 0.1) with a live `1.0x` readout. **Grow Wave (+6)** is one ordinary `develop` event with k = 6 and an unbounded radius, anchored at the last focus: the last develop point, or the last founded origin. **Auto-Grow** sends one wave every 350 ms while no request is in flight. It stops when toggled off, when a wave is refused (frontier exhausted), or on a new world. Clicks and hold-and-move also use the active directive and density.
- Seed / City DNA / key parameters: Seed 6202. Chicago was placed at cell (1, 1), Kyoto at (5, 2), and Santorini at (2, 5), a valid triangle with sides of about 1 km. Each city first got Balanced 1.0x waves (Kyoto 3, Santorini 3, Chicago 2). Then 4 Core Intensify 1.3x waves at Chicago, then Auto-Grow for about 1.6 s.
- Entry point + verification method: `node scripts/verify-reboot-01.mjs`. Vite ran on 127.0.0.1:4478 with Playwright `channel: 'chrome'`, headless with GPU flags. The renderer was ANGLE Intel UHD Graphics, Direct3D11. Founding used real pointer input (card drag + double-click). The UI was driven through the real select, slider, and buttons. The browser export was then replayed in Node.
- Result + checked data:
  - Verifier: 27/27 before the change, after the core change, and at the end. This includes `browser-6202-replay` and `browser-6203-replay`.
  - Chrome: 0 console errors and 0 page errors. The three cities were founded, and the readout showed `core, 1.3, 1.3x`. The 4 waves committed exactly 24 blocks (100 → 124, round trip 4–11 ms). Auto-Grow added 24 more blocks (→ 148), and no blocks were committed in the 1.2 s after it was switched off.
  - Determinism: the browser world hash `53728d2f` (19 events, 8 with `core@1.3`) was the same on two separate Chrome runs, and it replays in Node to `53728d2f`. 48 blocks were committed at 1.3x, with a tallest part of 214.8 m.
  - Directive ranking (Node, seed 6202, same world, top 6 from Chicago's origin after growth): `corridor` moved the mean block x from 709 m to 886 m toward Kyoto. `core` reordered the same set as `balanced`. `green` matched `balanced`, because there were no waterfront or park blocks on Chicago's frontier.
- Screenshots (seed 6202, City DNA Chicago + Kyoto + Santorini, Core Intensify 1.3x for the last 8 events, world hash `53728d2f`, 1,440 × 900, task REBOOT-01-D2):
  - City View of the three cities. Chicago's Loop towers and alleys, Kyoto's low dark machiya grid, and Santorini's white and blue cubes across the river: ![REBOOT-01-D2 Chicago, Santorini and Kyoto](../assets/screenshots/procedural-mini-world/reboot-01-d2-chicago-santorini-kyoto.png)
  - Macro-Control panel, plus a low City View of Chicago's skyline along a street: ![REBOOT-01-D2 macro-control and Chicago skyline](../assets/screenshots/procedural-mini-world/reboot-01-d2-macro-control-explore.png)
- Confirmed: The default directive and density 1 produce identical hashes, and both browser replays pass. Macro events are recorded, replay to the same hash, and are identical across runs. Density changes affect newly developed blocks immediately.
- Open issues:
  - The second screenshot is a low-angle City View, not the walking Explore mode, although its file name says `explore`.
  - The directives are biases of at most 70 m. With few frontier candidates near the anchor, `core` and `green` can select the same blocks as `balanced`. A stronger weight is a tuning question that has not been tested.
  - The Santorini block in the first screenshot sits partly at the frame edge. Other seeds and the other nine cities have not been checked in Chrome with macro-control (Pending verification).
  - Running the verifier rewrites `experiments/reboot-01/evidence/node-verification.json`. This was already its behaviour before this task.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01-D2.

### REBOOT-01-ROUND4 — Orthogonal grid alignment, 4m terrain, SUB=24, and architectural micro-detail

- Date / Stage / Single question: 2026-11-24 / REBOOT-01 / With an orthogonal lattice, a 4 m terrain raster and a 1.67 m block sub-grid, do grid cities line up with the 256 m interaction grid, does Barcelona get chamfered Eixample corners, and do towers, perimeter blocks, bridges and trees gain readable detail, while init stays under 150 ms, mesh p50 stays under 2 ms and replay stays deterministic?
- Reused files or functions: `makeFrame`, `buildTerrain`, `generateBlock` (corner detection, `trace`, `erode`), `eaveOutline` for the offset bands, `addTree`, `roadMesh`, the verifier's landscape fixtures and browser replay checks, and the D2 drag-and-double-click founding flow (copied into a temporary script, now deleted). No new installs.
- Changed files + commit or working-tree state: Working tree only, not committed (`experiments/reboot-01/` is still untracked).
  - `core/plan.js`: `SUB = 24` (`SUB_M = 1.667 m`). `makeFrame` now uses `theta = 0` (`ux = 1, uz = 0, vx = 0, vz = 1`), and the half-extent `R = ceil(WORLD / 2 / L) + 1` covers the world square without the old rotated overhang. Organic DNAs still bend the lattice through `latticeWarp`.
  - `core/terrain.js`: `RASTER = 4` (769 x 769 samples). The river centre line, its half width and the coast line depend on one axis only, so they are now computed once per raster row or column using the `wetAtExact` formulas. Across 5 seeds the largest difference from `wetAtExact` was 0. Height noise is skipped where its weight is 0.
  - `core/blockGeometry.js`: Sub-cell constants are now set in metres: `minLotCells` = 75 m2 (27 cells), tower erosion 5 / 7.5 m, the riad court ring 5 / 2.5 m, park spacing 12.5 m, and the minimum yard 25 m2. Barcelona chamfer (dominant DNA, or a Barcelona share >= 0.45): at each convex street corner, sub-cells with `a + b < chamferSpan` (`CHAMFER_M = 11 m` along each building line, measured from the real mask) become corner sidewalk. On these blocks, traced building and parcel outlines turn 45-degree staircases into straight diagonals. This only removes half cells, so no footprint grows into a street. Towers get a `crown` part: a cap set back 2.5 m and 2.5-4.5 m tall, plus a second, smaller step on large shafts. Crowns are left out of the height stats, the footprint and the minimap, and Skyline Density moves them with the scaled tower top. Avenue, canal and shore trees carry `pit: 1`. Yard trees now stand on the yard's most open cell and try a smaller crown if the full one does not fit. Curb trees only need 0.3 m of trunk clearance from the plate edge, and the carriageway clearance test is unchanged.
  - `core/mesh.js`: Crown parts use plain cladding and darker colours. Paris, Barcelona, Chicago and Amsterdam buildings and podiums get a 0.95 m plinth ledge (0.22 m out) and a 0.6 m cornice (0.38 m out) on the footprint and courtyard loops. Eaved roofs, towers and crowns get neither. Tree canopies now vary by landscape style. Lisbon, Santorini and Fez get a slender cone. Paris, Barcelona and Singapore get two layered wide tiers. Kyoto gets three compact tiers. The other styles keep a single crown. Pit trees get a raised stone collar (top ring plus kerb, inside the canopy radius). `treeVertexCount(tree)` is exported for the verifier. Bridge segments in `roadMesh` get a 1.1 m parapet with a 0.3 m coping on both edges.
  - `render.js`: The terrain mesh uses analytic heightfield normals instead of `computeVertexNormals`, and the index buffer is filled without per-quad arrays.
  - `scripts/verify-reboot-01.mjs`: The tree mesh check uses per-tree vertex counts. The mesh threshold is now p50 < 2 ms. A browser replay that diverges is reported as FAIL instead of crashing. The 6202 geometry check also runs a Round 4 fixture: orthogonal frame, `RASTER = 4`, `SUB = 24`, Barcelona block diagonals, no diagonals on a Paris control block, crowns on tower tops, and the parapet vertex count. There are still 27 checks.
  - `experiments/reboot-01/evidence/browser-world-6202.json` and `browser-world-6203.json` were re-recorded in Chrome (46 events each). `node-verification.json` was rewritten by the verifier.
- Seed / City DNA / key parameters: Replay worlds: seed 6202 with Manhattan (1, 1) and Venice (4, 4), and seed 6203 with Manhattan (4, 1) and Venice (7, 4), each followed by 44 frontier clicks. Showcase: seed 6202 with Barcelona (5, 5), Chicago (2, 2), Lisbon (8, 8) and Paris (9, 2), then Balanced 1.0x waves (Barcelona 4 + 2, Chicago 5, Lisbon 2, Paris 3), 20 events, 136 blocks.
- Entry point + verification method: `node scripts/verify-reboot-01.mjs`. Vite ran on 127.0.0.1:4479 and was stopped afterwards. Playwright `channel: 'chrome'` ran headless with GPU flags on ANGLE Intel UHD Graphics, Direct3D11. Founding used real pointer input (card drag + double-click), and clicks went on frontier blocks. Waves used `__reboot.wave()`.
- Result + checked data:
  - Verifier: 27/27, including `browser-6202-replay` (hash `bbefa4b7`) and `browser-6203-replay` (hash `77103617`). Two separate Chrome runs recorded the same hashes. The showcase world (`3f6eb348`) also replays in Node to `3f6eb348`.
  - Round 4 fixture: theta 0, raster 4, sub 24. The Barcelona block has 4 chamfer diagonals and the Paris block has 0. Chicago has 7 tower parts and 4 crowns, and every crown sits on a tower top. The parapets add 288 floats.
  - Showcase world contents: 90 tower parts, 80 crowns, 38 chamfered blocks, 2,031 trees (554 with pits), and 2 bridges.
  - Timings: Node `World` init was 92-115 ms (the 4 m terrain alone took 82-88 ms, compared with 374-467 ms before the per-axis precompute). In Chrome the worker init took 91-106 ms. The page-side seed switch, including the terrain mesh, took about 200 ms warm and 305 ms on the first cold load. Before this round, at 8 m, it took 157-192 ms. Mesh build p50 was 0.08-0.11 ms on the Manhattan + Venice worlds and 0.27 ms on the showcase (p95 2.61 ms). Cold develop p50 was 2.8-5.2 ms. Browser click round trip p50 was 6.6-7.3 ms, with a maximum of 19.1 ms. There were 0 console errors and 0 page errors.
- Screenshots (seed 6202, City DNA Barcelona + Chicago + Lisbon + Paris, Balanced 1.0x, world hash `3f6eb348`, 1,440 x 900, task REBOOT-01-ROUND4):
  - World View from above, with the 256 m grid overlay turned on for the capture. Chicago's and Barcelona's streets run parallel to the grid, Barcelona's corners are chamfered, and Lisbon's warped lanes are on the far side of the river: ![REBOOT-01-ROUND4 orthogonal world](../assets/screenshots/procedural-mini-world/reboot-01-e3-orthogonal-world.png)
  - City View (oblique; target (1100, 1180), yaw -0.6, pitch -0.4, distance 560 m). Barcelona's chamfered blocks and layered park canopies are in front. The bridge with its parapets is at the bottom, and Chicago's crowned towers are behind: ![REBOOT-01-ROUND4 detail City View](../assets/screenshots/procedural-mini-world/reboot-01-e3-detail-city-explore.png)
- Confirmed: The lattice is orthogonal and lines up with the 256 m grid. Terrain is at 4 m, the sub-grid is 1.67 m, Barcelona blocks have chamfered corners, towers have stepped crowns, bridges have parapets, and tree data and meshes are deterministic. All 27 checks pass, and both browser worlds and the showcase replay to their Chrome hashes. Worker init is under 150 ms, and mesh p50 is under 2 ms.
- Open issues:
  - The detail capture is a City View, not the walking Explore mode, although its file name says `explore`. At 560 m the crowns, parapets and cornices are small. No avenue or quay trees are in frame, so the pits are checked only by the fixtures and the counts above. Close-up visual checks of the cornices, plinths, pits and the cone and tier tree forms are Pending verification.
  - The lattice is aligned with the 256 m grid but does not land on its lines: lattice nodes fall on a 256 m line only every 1,280 m.
  - The page-side seed switch is about 10-40 ms slower than with the 8 m terrain (about 200 ms now), because the terrain mesh has 4x more vertices. A chamfer diagonal may keep one sub-cell step at each end.
  - The yard and curb tree rules changed as described above, so tree positions changed in every city.
  - `play-reboot-01-browser.mjs` (port 4470), `browser-playthrough.json` and the AVI were not re-run. They still describe the earlier rotated, 8 m baseline, and so do the screenshots from earlier rounds.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01-ROUND4.

### REBOOT-01-ROUND5 — Street furniture, civic accents, city-jump UX, and close-up Explore proof

- Date / Stage / Single question: 2026-11-25 / REBOOT-01 / Can render-only street furniture (lamps, quay bollards) and one small per-city civic piece per plaza or core yard be added without changing any `World` signature? Can a founded card fly the camera to its city, and does the probe clear on view switches, new worlds and pointer leave? The goal is to keep 27/27, mesh p50 < 2 ms and both browser replay hashes.
- Reused files or functions: `roadMesh` (the `along` / delay attributes), `blockMesh` and its `BuildingBuffer`, the building shader's facade-code channel (code 5 for the belfry openings), `view.setOrbit`, the `drawHover` overlays, the card renderer, the founding flow from `play-reboot-01-browser.mjs` (copied into temporary scripts outside the repo), and `World.replay` to check every browser world in Node. No installs.
- Changed files + commit or working-tree state: Working tree only, not committed (`experiments/reboot-01/` is still untracked).
  - `core/mesh.js` (render-only; no committed geometry or signature changes):
    - Street furniture:
      - `addStreetFurniture` writes into the road buffer: avenues get lamps on both kerbs, collectors on one kerb, alternating sides. Lamps stand about every 28 m, 0.7 m outside the carriageway (or 0.35 x the sidewalk width if that is less). Each is a 5.4 m dark-iron pole with a collar and a pale lantern with a dark cap.
      - Canals get 0.7 m mooring bollards about every 12 m on both quays, 0.55 m outside the 9 m channel.
      - Nothing is placed where the ground is below water level + 0.3 m. Every piece carries its edge's `along` value, so it appears as the road extends.
    - Civic pieces:
      - `civicSite(geo)` chooses at most one piece per block. Campo and park plates get the owning city's piece:
        - Venice and Lisbon: a campanile (brick shaft, belfry with code 5 openings, green spire).
        - Santorini: a whitewashed drum with an Aegean-blue dome.
        - Paris: a fountain basin with an obelisk.
        - Barcelona: a tiered fountain.
        - Kyoto: a dark-wood pavilion with a slate roof.
        - Singapore and Tokyo: a terraced green planter under a steel canopy.
        - Fez: a zellige-green riad fountain.
      - About 40 % of core urban blocks (chosen by a stable key hash) get a yard piece. Santorini blocks get a dome (18 %), Paris a fountain, Kyoto a stone lantern, Fez a riad fountain and Venice a well-head.
      - The owner is the first part's `dominantDna`, or else the city of the first tree's landscape style.
    - Civic placement:
      - The site is the most open sample of the plate. It must be inside the plate, outside every non-crown footprint (or inside a courtyard), and at least the piece's clear radius (1.6-4.6 m) from every plate and footprint edge.
      - Trees only choose among valid sites (trunk distance first, then canopy) and scale the piece (0.55-1.25). The piece type and vertex count never depend on trees, and the piece is written before the trees. The verifier's tree-slice check therefore still holds.
  - `main.js`:
    - A founded card is no longer `disabled`. Its badge reads "Founded · click to fly there", it has an aria-label, and clicking it runs `flyToCity(dna)`. That switches to City View (also from Explore) and calls `view.setOrbit({ target: origin, pitch: -34 deg, dist: 650 }, 1100)`. Dragging a founded card still does nothing.
    - `clearProbe()` empties `#probe`, clears `S.hover` and the hover set, removes the `hover` and `hoverCore` overlays, and resets the cursor. It runs in `setView`, in `newWorld`, and on `#stage` `pointerleave` (not during a drag or growth hold).
  - `style.css`: a founded card shows a pointer cursor and a green hover and focus state.
- Seed / City DNA / key parameters:
  - Showcase world:
    - Seed 6202, all four cities founded with real card drags and double-clicks: Tokyo (1, 1), Singapore (5, 1), Fez (3, 5) and Venice (7, 5).
    - Growth: 5 rounds of Balanced 1.0x waves anchored on each city, then 10 extra Fez and Venice rounds looking for a river bridge (none was built).
    - Result: 351 blocks, world hash `5bd611b2`. The page hash matches the Node replay.
  - Close-up world 2: seed 6202, Barcelona (2, 5) and Chicago (2, 1), 8 Balanced waves each, 18 events, 104 blocks, hash `0bf1f14e` (page = Node). It was also checked that the Round 4 showcase plan replays in the browser to its recorded `3f6eb348`.
- Entry point + verification method: `node scripts/verify-reboot-01.mjs`. Vite ran on 127.0.0.1:4481 and was stopped afterwards; port 4480 was not touched. Playwright drove the installed Chrome executable headless with GPU flags, on ANGLE NVIDIA GeForce RTX 4060 Laptop GPU, Direct3D11, at 1,440 x 900. The temporary scripts are outside the repo.
- Result + checked data:
  - Verifier: 27/27, including `browser-6202-replay` (`bbefa4b7`) and `browser-6203-replay` (`77103617`). Block mesh p50 was 0.12 / 0.18 / 0.09 ms on seeds 6202 / 6203 / 6204 (p95 0.78 / 1.5 / 0.66 ms).
  - Browser checks (8/8 pass, 0 console errors, 0 page errors):
    - `node-replay`: the page and Node agree.
    - `probe-clears-on-setView`: after hovering a frontier block, the probe read "Frontier block · Tokyo 61% / Fez 20% / Singapore 19% · ...". After pressing `2`, the text, hover and overlay were all empty.
    - `probe-clears-on-pointerleave`: moving onto the panel clears all three.
    - `fly-to-fez` and `fly-to-tokyo`: the card is enabled, the tween label is `fly to <dna>`, the target equals the origin exactly, dist = 650, pitch = -34 deg, and City View is pressed.
    - `fly-from-explore`: the Venice card from Explore returns to City View and hides the help.
    - `ux-does-not-change-world`: the hash is unchanged.
    - `no-errors`.
  - Civic sites, Node scratch probes:
    - Tokyo + Singapore + Fez + Venice world: 21 Fez riad fountains, 30 Venice well-heads, 13 Venice campaniles, 2 Singapore canopies.
    - Paris + Kyoto + Santorini + Barcelona probe: 25 Paris yard fountains, 53 Kyoto lanterns, 26 Santorini domes (18 % rate), 5 Barcelona park fountains, 2 Paris park obelisks, 1 Kyoto pavilion.
    - 0 sites fall inside a building footprint.
    - The nearest tree trunk to the checked Barcelona fountains is 8.2-10.9 m away, while the basin radius is 3.8 m.
- Screenshots (task REBOOT-01-ROUND5):
  - City View of seed 6202, Tokyo + Singapore + Fez + Venice, Balanced 1.0x, hash `5bd611b2` (target (736, 845), yaw -0.5, pitch -0.72, distance 2,000 m). It shows Tokyo's dense grey micro-lots, Singapore's green-roofed tower slabs and planted parks, Fez's enclosed riad blocks beside the river, and the Venice edge at the bottom right: ![REBOOT-01-ROUND5 Tokyo Singapore Fez](../assets/screenshots/procedural-mini-world/reboot-01-f3-tokyo-singapore-fez.png)
  - Street-level Explore in the same world (eye 1.7 m, camera (2016.9, 1453.5), yaw 0.333, pitch 7 deg). It shows a Venice campo campanile with belfry openings and a green spire, collector lamps (dark iron poles, pale lanterns), punched-window Venice facades, and a cone tree: ![REBOOT-01-ROUND5 close-up Explore detail](../assets/screenshots/procedural-mini-world/reboot-01-f3-closeup-explore-detail.png)
  - Explore over the river in world 2 (seed 6202, Barcelona + Chicago, hash `0bf1f14e`; camera (1230, 1418), eye 5 m, yaw -1.82, pitch -5 deg). It shows a footbridge with a 1.1 m parapet and coping on both edges, leading into Barcelona perimeter blocks with plinths, cornices and punched windows: ![REBOOT-01-ROUND5 bridge detail](../assets/screenshots/procedural-mini-world/reboot-01-f3-closeup-bridge-detail.png)
- Confirmed: Lamps, bollards and civic pieces are render-only. Every World hash, both browser replays and the verifier's tree-slice check are unchanged (27/27). Mesh p50 is at most 0.18 ms. The founded-card camera jump and probe clearing work with real pointer and keyboard input in Chrome, with 0 errors.
- Open issues:
  - No single frame shows every requested detail. Bridge railings are in a separate world, because Fez and Venice built no bridge on seed 6202 even after 10 extra rounds. Barcelona's only park fountain near its bridge is 137 m away, behind buildings.
  - Stone tree collars are in neither close-up. Pit trees in these worlds belong to Singapore and Chicago avenues, and the Barcelona park trees and Venice cone trees have no pits. A close-up check of the collars is Pending verification.
  - Quay bollards appear only in a scratch frame taken before the final mesh change, not in a saved image. Their close-up check is Pending verification.
  - Lamps can stand inside a curb-tree canopy, and bollards on canals lined directly by houses can sit inside a facade, because furniture does not test tree or building positions. Founded city labels on the map (`.olabel`) are still not clickable; only the cards fly.
  - Small white triangular shapes are visible on unbuilt ground in the city view. They were not investigated, and nothing from this round is placed on unbuilt land.
  - `play-reboot-01-browser.mjs`, `browser-playthrough.json` and the AVI were not re-run.
- Review status: Pending review.
- Next single task: Human review of REBOOT-01-ROUND5.

### REBOOT-01-G1 — Adaptive floor/bay windows, Class 09 Zoning, and Class 10 Fitness

- Date / Stage / Single question: 2026-11-25 / REBOOT-01 verification / Do fitted facade openings and spatial zoning and fitness read correctly in the running world?
- Reused files or functions: `core/mesh.js` wall-local attributes, `core/zoning.js`, the worker's frontier data, the Zones overlay, and the Explore camera.
- Changed files + commit or working-tree state: The working-tree fix in `experiments/reboot-01/render.js` gives commercial shopfronts and civic arcades their own ground-floor opening pattern. Ordinary windows no longer overlap those openings. The capture script checks the wall buffers and the live zoning controls.
- Seed / City DNA / key parameters: Seed 6202, Chicago (1, 1), Venice (2, 5), Santorini (6, 5). Nine Balanced waves at 1.0× density. The facade grid reserves 0.2 m at each corner and 0.45 m below the eave, above a 0.35 m or 0.85 m plinth.
- Entry point + verification method: `/experiments/reboot-01/index.html?seed=6202` in Playwright Chrome at 1440 × 900. Toggle Zones with `Z`, validate the frontier data, enter Explore with `3`, and read the wall buffers submitted to Three.js. Compare the calculated nominal window extents with the actual wall dimensions and inspect the street-level capture.
- Result + checked data: 5,898 wall quads with zero invalid wall attributes. The 7,316 opening grids span 41 distinct fitted floor counts and 17 bay counts, with zero nominal bounds crossing an eave or corner. All 60 frontier blocks had valid zone labels and integer fitness scores in 0–100 for all four directives. One commercial frontier scored 73 Balanced, 85 Core Intensify, 32 Corridor Expand, and 5 Green & Open. `Z` showed the four zone categories and restored the frontier view on toggle off.
- Screenshots: Venice in Explore, seed 6202, Chicago + Venice + Santorini, eye height 1.7 m, position (725.25, 1358.79) m, yaw −90.7°, pitch 11.0°, Agents on, Debug Flow off. The visible eaves and corners leave room around the window frames. ![REBOOT-01-G1 Venice fitted windows in Explore](../assets/screenshots/procedural-mini-world/reboot-01-g2-adaptive-windows-explore.png)
- Confirmed: The fitted window pattern varies by wall dimensions. The Chrome capture shows the resolved shopfronts, window bays, and roof margins. The standard Node regression passed 27/27.
- Open issues: The visual check covers the Venice street framing shown. The numerical check covers nominal opening extents across the three-city world.
- Review status: Pending review.
- Next single task: Human review of the fitted facades and zoning overlay.

### REBOOT-01-G2 — Behavior-first agents, debug particle layer, <33deg scattering, and 3-city proof

- Date / Stage / Single question: 2026-11-25 / REBOOT-01 verification / Do agent behavior, field particles, and slope-gated scatter work in the same three-city runtime?
- Reused files or functions: `AgentSystem`, `scatterSites`, the renderer's instanced agents and GPU particle layers, and the existing Node and Playwright scripts.
- Changed files + commit or working-tree state: `experiments/reboot-01/main.js` refreshes the active particle layer when the growth directive changes and clears old particle telemetry when the world resets. The reusable verification scripts and their JSON reports remain in the working tree. The temporary browser probe was removed.
- Seed / City DNA / key parameters: Seed 6202, Chicago (1, 1), Venice (2, 5), Santorini (6, 5). The Chrome run founded all three by card drag and double-click, followed by nine Balanced waves at 1.0× density. The Node agent fixture ran 24 growth requests and 180 simulated seconds at 60 Hz. The synthetic scatter fixture used seed 11 with 50° and 10° ramps. The scatter gate rejects terrain above 33°.
- Entry point + verification method: `node scripts/verify-reboot-01-g2.mjs`, `node scripts/verify-reboot-01.mjs`, and `node scripts/capture-reboot-01-g2.mjs 4483`. Playwright used `channel: 'chrome'`, with hardware WebGL on ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11. The temporary Vite server ran on 127.0.0.1:4483 and was stopped after verification.
- Result + checked data:
  - Node G2 passed 8/8. The synthetic ramps yielded 965 slope rejections and zero sites on the 50° half. The 971 accepted sites had a maximum measured slope of 10°. Seed 6202 had zero slope rejections and a maximum accepted slope of 20.13°.
  - The 300-agent Node run visited `COMMUTE`, `PLAZA_GATHER`, `WANDER`, and `CANAL_CRUISE`. It recorded 70 arrivals and 460 yields (100 following, 275 junction, 85 bridge), with 296 agents moving at the final sample and zero edge or mode violations. Step p95 was 0.033 ms.
  - Chrome passed 14/14 with zero console errors, page errors, failed WebGL programs or context loss. The 144-block world replayed in Node to the Chrome hash `0c427fc8`. `A` hid and restored the instances in the map views. `P` toggled the particles. Switching Balanced to Green & Open updated the frontier particles from 240 to 95. Resetting the world cleared the particles while preserving the toggle state. The canvas and toggle also passed at widths of 1024, 768 and 390 px.
  - The Chrome capture had 229 agents (156 pedestrians, 57 vehicles and 16 boats), 36 accumulated yields, and a step p95 of 0.2 ms. The particle layer generated 3,544 points (144 slope, 3,160 DNA gradient and 240 frontier), and 2,450 scatter sites were visible. Chrome frame interval p95 was 7.4 ms across the sampled 300 frames. The standard Node regression passed 27/27.
- Screenshots: Venice City View, seed 6202, Chicago + Venice + Santorini, Balanced at 1.0×, orbit distance 520 m, yaw 20.1°, pitch −54.4°, Agents and Debug Flow on, panel scrolled to the live HUD. ![REBOOT-01-G2 agents, live telemetry and debug particles in City View](../assets/screenshots/procedural-mini-world/reboot-01-g2-agents-and-debug-particles.png)
- Confirmed: The three methods of verification agree on the tested behavior. The numerical reports are [G2 Node evidence](../../experiments/reboot-01/evidence/verify-reboot-01-g2.json) and [G2 Chrome evidence](../../experiments/reboot-01/evidence/browser-g2.json).
- Open issues: `PLAZA_GATHER` appeared during the long Node simulation. A live Chrome frame with agents in that state is Pending verification.
- Review status: Pending review.
- Next single task: Human review of G1 and G2.

### REBOOT-01-H1 — 12-city Zoning rollout, collision-free street furniture, and seed 6203 Chrome proof

- **Date, stage, and question** — On 2026-11-25, REBOOT-01 tested whether 12 City DNAs can express four zoning responses while the same world supports clear sidewalks and quays and visible plaza activity.
- **Reused code** — H1 extends the existing zoning and City DNA profiles, parcel and courtyard generator, facade shader, road mesh, and G2 agent graph.
- **Working-tree changes** — City-specific core catchments, frontage widths, building depths, floor counts, and courtyard rules drive commercial, mixed, residential, and civic massing. The worker rechecks furniture against committed geometry after growth. Lamps clear tree canopies and footprints by 1.2 m. Bollards require a dry quay plate with room for the full base. Pedestrians approach and dwell at plaza-side nodes, while road class and local DNA weight cruising speed and population.
- **Seed and settings** — Chrome founded Paris (2, 2), Amsterdam (6, 2), Tokyo (6, 6), and Barcelona (2, 6) on seed 6203, then applied 16 Balanced waves at 1.0× density. The 145 committed blocks replayed to `55f4d248`. A seed 6202 run used Chicago (1, 1) and Venice (2, 5) with 12 Balanced waves for the supplemental traffic and campo check.
- **Entry point and verification** — [The H1 capture script](../../scripts/capture-reboot-01-h1.mjs) used Playwright with `channel: 'chrome'` and Vite on 127.0.0.1:4484. The script closed Chrome and Vite. Chrome used ANGLE on an NVIDIA RTX 4060 Laptop GPU with Direct3D 11.
- **Results** — The standard regression passed 27/27, with Manhattan and Venice replay hashes `bbefa4b7` and `77103617`. G2 passed 8/8. All 48 synthetic city and zone combinations generated buildings. Paris street walls were 20.4 m across commercial, mixed, and residential fixtures, with a 10.8 m civic median. Tokyo commercial and residential medians were 37.8 m and 7.2 m. The Fez residential fixture produced 24 building footprints with enclosed courts, and the Singapore residential fixture produced 18 inset upper volumes with green roof terraces.
- **Chrome evidence** — `Z`, `A`, and `P` passed. At one live sample, seven agents were in `PLAZA_GATHER`, with arrivals at park and civic nodes. The Chicago and Venice run added a campo arrival. Traffic moved on Amsterdam canals, Paris avenues, Tokyo calli, Chicago avenues, and Venice canals. The sampled movement stayed within the acceleration and braking bounds outside the plaza dwell transition. Population increased by at most six agents in one frame. The four-city clearance audit checked 336 lamps and 105 bollards with zero violations, and the smallest measured lamp-to-canopy gap was 1.43 m. The canvas and Debug Flow toggle passed at widths of 1024, 768, and 390 px. Both sessions had zero console, page, and WebGL errors.
- **Screenshots (REBOOT-01-H1, seed 6203, Paris + Amsterdam + Tokyo + Barcelona, Balanced, 1.0×)** — City View shows the four zoning categories and the live gather count. Camera target (1040, 1220) m, yaw −0.14 rad, pitch −1.05 rad, distance 2550 m. ![REBOOT-01-H1 four-city zoning in City View](../assets/screenshots/procedural-mini-world/reboot-01-h1-paris-amsterdam-tokyo-zoning.png)
- **Explore screenshot (same seed and settings)** — Amsterdam quay with fitted windows, a clear lamp, tree collars, and mooring bollards. Camera (1649.7, 581.5) m, eye height 1.7 m, yaw −0.30 rad, pitch 0.10 rad. ![REBOOT-01-H1 Amsterdam quay in Explore](../assets/screenshots/procedural-mini-world/reboot-01-h1-explore-lamps-clean.png)
- **Confirmed scope** — The default Manhattan/Venice worlds keep their geometry and signatures. Revised zoning applies once a different City DNA is founded. The furniture and agent layers run independently of world signatures.
- **Verification limits** — The Tokyo core built `C.CALLE` lanes in the recorded world. A connected Node fixture exercised Tokyo's `C.STREET` and `C.CALLE` speed and density weights. The screenshots cover the recorded Chrome viewpoints.
- **Review status** — Pending review.
- **Next single task** — Human review of H1.

### REBOOT-01-H2 — Class 10 genotype crossover and 12-city multi-seed patrol

- **Date, stage, and question** — On 2026-11-25, REBOOT-01 tested whether two City DNAs can express a mixed street while keeping the existing dimensional blends and clearance rules.
- **Reused code** — H2 uses the influence field, city registry, lot zoning, directive fitness, H1's share-weighted dimensions, adaptive facade grid, and existing roof geometry.
- **Working-tree changes** — A lot takes its two highest-share DNAs when both have at least 0.25 share and at least one is outside the Manhattan/Venice pair. Local zoning and the growth directive weight the deterministic roof choice. A separate share-weighted draw chooses the facade material and window rhythm. Parts record both parents, their shares, and the selected roof and facade DNAs. Mechanical crowns retain flat caps. Look-ahead uses Balanced at density 1.0×, and directive-specific crossover geometry is meshed from the committed selection.
- **Seed and settings** — The Node patrol used seeds 6202, 6203, and 6204. Each seed covered all 12 single-city worlds and the Tokyo/Kyoto and Paris/Amsterdam transitions. Chrome founded Tokyo (4, 4), Kyoto (4, 8), Lisbon (8, 8), and Singapore (8, 4) on seed 6204, then aimed 18 Corridor Expand waves along the Tokyo–Kyoto border at 1.0× density.
- **Entry point and verification** — [Node patrol](../../scripts/verify-reboot-01-h2.mjs) checks finite buffers, valid footprint rings and heights, footprint edges against carriageway widths, nominal shader opening extents against wall dimensions, and furniture against dry plates, streets, canals, buildings, and trees. It also compares crossover inheritance on Balanced and Core Intensify and checks exact part metadata after replay. [Chrome capture](../../scripts/capture-reboot-01-h2.mjs) uses Playwright's Chrome channel and Vite on 127.0.0.1:4485.
- **Results** — The standard verifier passed 27/27 and reproduced Manhattan/Venice hashes `bbefa4b7` and `77103617`. G2 passed 8/8. The patrol checked 42 worlds, 55,791 building parts, 9,789 crossover lots, 9,639,874 nominal facade openings, 4,221 lamps, and 571 bollards. It found zero carriageway penetrations, clipped openings, or furniture clearance violations. Both mixed pairs produced both parents' roofs, both facade styles, and lots that inherited roof and facade from different parents.
- **Chrome results** — The four-city scene replayed to `40ca0183` with 183 committed blocks, 1,426 Tokyo/Kyoto crossover parts, 192 Singapore corridor trees, and 6.20 m of relief within 200 m of the Lisbon origin. The live building vertex count matched the replay. Chrome used ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11. Console, page, and WebGL errors were zero. The canvas fit 1024, 768, and 390 px widths without horizontal overflow. Chrome and Vite closed, and port 4485 refused a subsequent connection.
- **City screenshot** — REBOOT-01-H2, seed 6204, Tokyo + Kyoto + Lisbon + Singapore, Corridor Expand at 1.0×. The frame shows the developed Tokyo–Kyoto border west of the river and the Lisbon and Singapore cores east of it. Camera target (1500, 1665) m, yaw 0.10 rad, pitch −0.96 rad, distance 2320 m. ![REBOOT-01-H2 four-city view and Tokyo–Kyoto crossover](../assets/screenshots/procedural-mini-world/reboot-01-h2-crossover-tokyo-kyoto.png)
- **Explore screenshot** — Same seed, cities, and settings. A Tokyo–Kyoto street shows Kyoto eaves and timber lattice, Tokyo glazing with fitted bays, and two live agents. Camera (933.80, 1536.30) m, eye height 1.7 m, yaw −1.623 rad, pitch 0.12 rad. ![REBOOT-01-H2 crossover street in Explore](../assets/screenshots/procedural-mini-world/reboot-01-h2-crossover-explore.png)
- **Verification limits** — The numeric road audit measures footprint edges against the carriageway, and the opening audit measures the shader's nominal bounds. The Chrome scene adds rendered evidence for the Tokyo–Kyoto street. Other DNA pairings and seeds were outside this patrol.
- **Review status** — Pending review.
- **Next single task** — Human review of H2.

### REBOOT-01-H1 — Full 12-city rollout, Class 10 genotype crossover, and multi-seed Chrome showcase

- **Date, stage, and question** — On 2026-11-25 (Round 7), REBOOT-01 tested whether discrete genotype crossover, per-city agent weights, and the 12-city zoning profiles hold together on two new four-city seeds.
- **Reused code** — Round 7 reuses the 12-city `DISTRICTS` and `PROPORTIONS` zoning tables from the first H1 entry, the H2 roof and facade crossover, the H1 furniture clearance rules, the G2 agent graph, and the H2 Node patrol and Chrome capture flow.
- **Working-tree changes** — `core/blockGeometry.js` exports `CROSSOVER_MIN_SHARE = 0.15`. The previous threshold was 0.25. Manhattan/Venice pairs still never cross. Each crossed lot now inherits two more discrete genes. `floorDna` takes one parent's storey count and tower rule instead of a blended height. Tower DNAs are favored on commercial lots and low-rise DNAs on residential and civic lots, independent of the directive. `courtDna` lets each lot in a mixed block inherit one parent's riad court rule. `agents.js` adds activity weights for Kyoto, Fez, Barcelona, Singapore, and Lisbon, plus Tokyo avenues. The walkable organic cores get more pedestrians and fewer, slower vehicles. The tower cities get stronger avenue vehicle flow. Amsterdam canal boats already spawned on any `C.CANAL` edge, so that code is unchanged. `main.js` exposes `__reboot.agentSystem()` for the per-DNA agent audit. The H2 patrol now asserts the new threshold and `floorDna` parentage. Furniture placement in `core/mesh.js` already met the requested clearance (lamps 1.2 m from canopies and footprints, bollards inset 0.55 m toward the water on dry quay plates) and is unchanged.
- **Seed and settings** — Seed 6203: Paris (2, 2), Amsterdam (6, 2), Kyoto (6, 6), and Barcelona (2, 6). Seed 6204: Tokyo (4, 4), Singapore (8, 4), Lisbon (8, 8), and Fez (4, 8). Each seed was founded by card drag and double-click, then grown with 16 Balanced waves at 1.0× density.
- **Entry point and verification** — `node scripts/verify-reboot-01.mjs`, `node scripts/verify-reboot-01-g2.mjs`, `node scripts/verify-reboot-01-h2.mjs`, and [the Round 7 capture script](../../scripts/capture-reboot-01-h1-showcase.mjs) `4484`. The capture used Playwright with `channel: 'chrome'`, Vite on 127.0.0.1:4484, and ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11. Each Chrome export was replayed in Node and audited with the H2 `auditWorld`. Chrome and Vite closed afterwards, and port 4484 had no listener.
- **Node results** — The standard verifier passed 27/27, and the browser replays still match `bbefa4b7` and `77103617`. G2 passed 8/8. The H2 patrol covered seeds 6202–6204, with all 12 single-city worlds and two mixed pairs per seed. It checked 2,451 blocks and 12,314 crossover lots. It found zero carriageway penetrations, clipped openings, and furniture violations.
- **Seed 6203 results** — The world replayed to `e84e93ff` with 129 committed blocks and 2,889 parts. The scene had 422 mansard parts, 597 eaved parts, and 96 chamfered blocks. Crossover covered 1,731 parts across Paris/Amsterdam, Paris/Barcelona, Kyoto/Amsterdam, and Kyoto/Barcelona. Of these, 1,042 parts mixed parents across the roof, facade, and floor genes, and 561 took their floor gene from the minority parent. The audit checked 266,243 nominal openings with zero clipped, plus 269 lamps and 67 bollards. Agents numbered 170 (84 pedestrians, 75 vehicles, and 11 boats), with 164 moving. All 11 boats were on Amsterdam canal edges. Three pedestrians were in `PLAZA_GATHER`.
- **Seed 6204 results** — The world replayed to `c868516d` with 210 committed blocks and 1,909 parts. There were six Tokyo and 12 Singapore tower shafts and 119 Singapore green-corridor trees. Fez had 300 court parts, and the Lisbon core had 6.92 m of relief within 200 m. Crossover covered 862 parts across Tokyo/Singapore, Lisbon/Singapore, Tokyo/Fez, and Lisbon/Fez, with 468 crossed genotypes. The audit checked 301,238 openings with zero clipped and 121 lamps. Agents numbered 153, with 151 moving. Fez had 37 pedestrians and 14 vehicles. Tokyo had 24 pedestrians and 34 vehicles. Both sessions had zero console, page, and WebGL errors.
- **Seed 6203 screenshot** — Seed 6203, Paris + Amsterdam + Kyoto + Barcelona, Balanced, 1.0×, City View. Camera target (1152, 1152) m, yaw 0.12 rad, pitch −0.98 rad, distance 3038 m. ![REBOOT-01-H1 seed 6203 Paris, Barcelona, Kyoto, and Amsterdam](../assets/screenshots/procedural-mini-world/reboot-01-h1-paris-barcelona-kyoto-amsterdam.png)
- **Seed 6204 screenshot** — Seed 6204, Tokyo + Singapore + Lisbon + Fez, Balanced, 1.0×, City View. Camera target (1664, 1664) m, yaw 0.12 rad, pitch −0.98 rad, distance 3038 m. ![REBOOT-01-H1 seed 6204 Tokyo, Singapore, Fez, and Lisbon](../assets/screenshots/procedural-mini-world/reboot-01-h1-tokyo-singapore-fez-lisbon.png)
- **Verification limits** — Both screenshots are 3 km overviews. Roof forms, window fit, boats, and street furniture are confirmed numerically, not at street level. The two existing riad and zoning tables were not retuned in this round. Under Balanced, Barcelona took most of the 6203 growth while Paris and Kyoto stayed small. The 6204 cities did not grow into one another, so the crossover there comes from overlapping influence fields (`r1` = 1300 m), not from a visible shared street. Seed 6204 has no canals, so it has no boats. `PLAZA_GATHER` was zero at the 6204 sample. The lower 0.15 threshold widens the crossover band, and its visual effect on city identity is Pending verification.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 7, including whether 0.15 is the right crossover threshold.

### REBOOT-01-ROUND8 — Expanded city area and surrounding environment detail

- **Date, stage, and question** — On 2026-11-25 (Round 8, Step I1), REBOOT-01 tested whether larger city territories and a richer non-urban surround can be added without breaking replay determinism, the Class 06 slope rule, or building clearance.
- **Reused code** — The influence field, `World.found` / `develop`, the G2 Class 06 `scatterSites` gate and urban scatter mask, the terrain shader (1.5 px discovery front, 4 m / 20 m contours unchanged), and the H1 Chrome capture flow.
- **Working-tree changes** — `core/plan.js` `INFLUENCE` is now `{ r0: 240, r1: 1750, devMin: 0.08 }` (was 180 / 1300 / 0.1). `core/world.js` `PLACEMENT.coreRadiusM` is 280 m (was 200) and `DEVELOP` is `{ k: 5, radiusM: 240 }` (was 4 / 200). `main.js` reveals 880 m around a founding (was 620) and 340 m per block (was 280), and Grow Wave commits 8 blocks (was 6). `render.js` `setTerrain` adds biome tints: valley meadow `#dfe3c8` on moist lowland, limestone `#efeadd` to sandstone `#dfd5bc` with height, and water from shallow `#a9ccd8` (wet >= -12 m) to deep `#89afc4` by -60 m. `core/mesh.js` `scatterSites` now emits five kinds: boulder clusters (`coastM` 36 m), reed tufts on the bank (wet 1.5..8 m, ground below 3 m), two-scale shrubs, 2-4 tree wild groves with about 12 % autumn accents, and up to `windmillN` = 5 ridge windmills, at least 420 m apart. `SCATTER` has exactly 10 public parameters. Every emitted object, grove members included, passes the <= 33 deg gate. `render.js` draws each kind as instanced parts (tree trunk + crown, windmill tower + cap + sails). `main.js` hides a site when any urban mask cell lies within its clearance radius (`SCATTER_CLEAR_M` + 2 x scale, with 14 m extra for windmills and 5 m for trees). As a result, no tree or windmill reaches a committed plate or road. Not committed.
- **Verifier fixture changes** — `scripts/verify-reboot-01.mjs` had two fixture assumptions that the larger core broke. (1) The refused-develop check asked for (10, 10), which is now within 240 m of a frontier block. It now uses the world corner farthest from the frontier, and it compares against the hash taken before the request (the old comparison checked the hash against itself). The extra accepted event had also caused the `cached-equals-cold` failures on seeds 6202 and 6204. (2) The request-independence check picked the lowest-key block with sV 0.4-0.6, and Venice-side guidance cannot reach that block under the `dOwn <= dOther + 150` rule. It now picks the balanced block nearest to equidistant from both origins. The checks still test the same properties.
- **Seed and settings** — Seeds 6202 and 6203, Manhattan + Venice at the verifier's pair cells (6202: M (1, 1), V (4, 4); 6203: M (4, 1), V (7, 4)). Founded by card drag and double-click, then 14 alternating frontier clicks and 6 Grow Wave (+8) clicks, Balanced, 1.0x.
- **Entry point and verification** — [The I1 capture script](../../scripts/capture-reboot-01-i1.mjs) runs Playwright with `channel: 'chrome'` and a temporary Vite server on 127.0.0.1:4486 (ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11). It re-records `experiments/reboot-01/evidence/browser-world-6202.json` and `-6203.json` and replays each export in Node. Chrome and Vite closed afterwards, and port 4480 was not touched.
- **Results** — `verify-reboot-01.mjs` passed 27/27. The new Chrome worlds replay to `4c74bcfc` (6202, 22 events, 145 blocks) and `54b5f62c` (6203, 22 events, 153 blocks). A second capture run produced the same hashes. Every Grow Wave committed 8 blocks. `verify-reboot-01-g2.mjs` passed 8/8, including the synthetic 50 / 10 deg ramp gate. The H2 patrol (`verify-reboot-01-h2.mjs`) still reports zero carriageway penetrations, clipped openings, and furniture violations on seeds 6202-6204. On seed 6202, `scatterSites` yields 1,223 rocks, 7,097 shrubs, 438 reeds, 3,664 trees, and 5 windmills in about 28 ms (Node), with a maximum site slope of 20.1 deg and 0 slope rejections on this terrain. In the Chrome session, 2,621 sites were visible on revealed, non-urban land. Page, console, and WebGL errors were zero.
- **World screenshot** — REBOOT-01-ROUND8, seed 6202, Manhattan + Venice, Balanced, 1.0x, City View. Camera target (768, 768) m, yaw 0.35 rad, pitch -0.82 rad, distance 2300 m. ![REBOOT-01-ROUND8 expanded Manhattan and Venice territories](../assets/screenshots/procedural-mini-world/reboot-01-i1-expanded-world.png)
- **Environment screenshot** — Same seed and settings. The ridge windmill at (1605, 1217) m stands 199 m from the nearest committed Venice block, with groves (autumn accents), shrubs, and boulders in the foreground and the river behind. Camera target from the script's open-land rule, yaw -1.932 rad, pitch -0.20 rad, distance 300 m. ![REBOOT-01-ROUND8 windmill, groves, and Venice edge](../assets/screenshots/procedural-mini-world/reboot-01-i1-environment-detail.png)
- **Deviations** — The windmill rule uses a slope band of 1..28 deg instead of the requested 4..28 deg. Ground above 6 m on seed 6202 is at most about 3 deg on the 4 m raster, so 4 deg produced zero windmills. Reeds and shoreline boulders are present in the data and visible in the overview, but the environment shot shows the river only in the background, so reeds are not legible at that range. The overview at 2.3 km reads the biome tint and shoreline bathymetry but not individual scatter objects.
- **Verification limits** — The older playthrough evidence (`browser-playthrough.json`, `reboot-01-playthrough.avi`) and the H1 and H2 Chrome showcases were recorded with the previous parameters and were not re-run. Earlier log entries cite the replaced hashes `bbefa4b7` / `77103617`. Clearance is enforced on the 6 m urban mask (plate triangle bounding boxes and road ribbons), and was confirmed visually in two frames, not by a per-object geometric audit. Whether the wider `r1` = 1750 m changes visible crossover identity in multi-city worlds is Pending verification.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 8.

### REBOOT-01-ROUND9 — Bridge-walkable Explore, waterfront embankments, and expanded 3-city proof

- **Date, stage, and question** — On 2026-11-26 (Round 9, Step J1), REBOOT-01 tested whether Explore mode can walk across built bridge decks at deck eye level, and whether waterfront plates and riverbank reeds can read more clearly, without changing any `World` state hash.
- **Reused code** — `roadSurfaceY` deck rule from `core/mesh.js` (`max(ground, 2.6) + 0.34` m for `C.BRIDGE`), the worker's `roadLines` records, `blocked()` / `stepWalk()`, the G2 / I1 scatter pipeline, and the I1 Chrome capture flow.
- **Working-tree changes** — `main.js` indexes built bridge segments (`S.bridges`, `roadLines` with class 7) on a 32 m hash. New `onBridge(x, z)` (within the deck half-width minus a 0.4 m parapet) and `walkSurfaceAt(x, z)` (deck height on a bridge, else ground clamped to 0). `blocked()` no longer treats water under a bridge deck as blocking. `render.js` `frame()` / `stepWalk()` take an optional `surfaceY` callback, so the eye sits at surface + 1.7 m. `core/mesh.js` `blockMesh` adds a display-only stone embankment (stone wall `#8f877a` plus a 0.25 m pale coping) from the plate top down to `WATER_Y - 0.5` on every non-park plate boundary edge whose ground dips below 0.2 m. Reed sites now use scale 0.82..1.32 and muted marsh-olive tints. The reed mesh in `render.js` has six slender blades (1.20..1.40 m), so clusters stand about 1.1..1.8 m. New [J1 capture script](../../scripts/capture-reboot-01-j1.mjs). Not committed.
- **Seed and settings** — Seed 6202. Chicago (3, 2) + Venice (3, 6) + Kyoto (8, 4), founded by card drag and double-click, then 6 Grow Wave (+8) clicks, Balanced, 1.0x. A Node probe of seed 6202 placements showed that Paris + Barcelona + Amsterdam built no bridges at any of 6 placements tried, so the chosen combo is the one where 3 river bridges were built.
- **Entry point and verification** — The J1 script runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4487 (ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11). It does not rewrite `browser-world-*.json`, and writes only `experiments/reboot-01/evidence/browser-j1-showcase.json`. Vite and Chrome closed afterwards, and port 4480 was not touched.
- **Results** — `verify-reboot-01.mjs` passed 27/27. The recorded Chrome worlds still replay to `4c74bcfc` (6202) and `54b5f62c` (6203). `verify-reboot-01-g2.mjs` passed 8/8. The J1 world (9 events, 146 committed blocks) replays in Node to the Chrome hash `bc0bebfe`. Bridge walk: the player starts 10 m before the bridge segment (2614, 1137)-(2655, 1136) and holds `W`. In 19 samples over water (ground -0.35 m) the player stayed on the deck with `pose.y` = 4.64 m (deck 2.94 m + 1.7 m), above the 4.0 m threshold. Page, console, and WebGL errors were zero. 6,316 scatter sites were visible, including some of the 270 reeds.
- **3-city screenshot** — REBOOT-01-ROUND9, seed 6202, Chicago + Venice + Kyoto, Balanced, 1.0x, City View. Camera target (1323, 1152) m, yaw 0.35 rad, pitch -0.90 rad, distance 3000 m. ![REBOOT-01-ROUND9 Chicago, Venice, and Kyoto territories](../assets/screenshots/procedural-mini-world/reboot-01-j1-expanded-3city-mix.png)
- **Bridge Explore screenshot** — Same world, Explore view. The player is on the bridge deck at (2626, 1136) m, eye 4.64 m, yaw 4.451 rad, pitch -0.10 rad. The heading is picked by the script: it has water 20..120 m ahead and the most committed blocks in view. The shot shows the deck and parapets, the river, and the Kyoto waterfront. ![REBOOT-01-ROUND9 bridge deck view of the Kyoto waterfront](../assets/screenshots/procedural-mini-world/reboot-01-j1-bridge-waterfront-explore.png)
- **Deviations** — The requested Paris + Barcelona + Amsterdam showcase built no bridges on seed 6202, so Chicago + Venice + Kyoto is used for both shots. In the overview the three territories meet in the influence field, but the committed blocks of the three cities do not touch after 6 waves. So the overview does not show Class 10 crossover lots between the cities.
- **Verification limits** — The embankment is visible only as a pale edge along the Kyoto bank in the Explore shot. Neither shot clearly shows the wall dropping to the water, reeds, or streetlamps, so their legibility is Pending verification (a close-up of the bank is needed). Only one bridge was walked, and only along its axis. Walking onto a bridge from a side street and the ramp step between land and the 2.94 m deck (eased by the existing 12/s height smoothing) were not tested separately.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 9.

### REBOOT-01-ROUND10 — Bridge abutment entry, waterfront bank close-up, and expanded Corridor-Expand crossover

- **Date, stage, and question** — On 2026-11-26 (Round 10, Step K1), REBOOT-01 tested three things without changing any `World` state hash: whether Explore can walk onto a bridge deck from an angled side street without snags or height jumps; whether a waterfront bank view shows the embankment and reeds; and whether Chicago and Kyoto, founded about 1.79 km apart, grow under Corridor Expand until their blocks share real street junctions with Class 10 crossover lots.
- **Reused code** — J1 `S.bridges` / 32 m `bridgeHash`, `walkSurfaceAt` and `blocked()`, the deck rule `max(ground, 2.6) + 0.34` m, the H2 `borderTarget` anchor rule, and the J1 Chrome capture flow.
- **Working-tree changes** — `main.js`: new `bridgeSurfaceAt(x, z)` returns the highest walk surface on a deck or abutment apron, or null. Each bridge end on land gets a `BRIDGE_APRON` = 2.0 m apron lengthwise. Within 2 m of that end, the apron also flares `BRIDGE_APRON_FLARE` = 1.0 m past the deck edge on each side. Across the apron the surface eases from the street to the deck with a smoothstep, both lengthwise and sideways. Mid-span, the 0.4 m parapet still bounds the deck. Deck-to-deck joints over water get no apron. `onBridge` and `walkSurfaceAt` now use it, and `blocked()` treats water under any deck or apron as walkable. The hash index is padded by the apron and the flare. `window.__reboot` gains two read-only debug accessors, `bridgeSurfaceAt` and `scatterVisible`. New [K1 capture script](../../scripts/capture-reboot-01-k1.mjs). Rendering, meshes, and `World` are unchanged. Not committed.
- **Seed and settings** — Seed 6202. Bridge world: the J1 world rebuilt (Chicago (3, 2) + Venice (3, 6) + Kyoto (8, 4), 6 Grow Wave (+8) clicks, Balanced, 1.0x, hash `bc0bebfe`, 146 blocks, 3 bridges). Crossover world: Chicago (2, 1) + Kyoto (9, 1), with origins (640, 384) and (2432, 384), 1,792 m apart. Directive Corridor Expand, 1.0x. Before each Grow Wave (+8) click, the anchor is set to the H2 border frontier block. These cells were picked by a Node probe: they were the first 1.7..1.8 km pair to meet within 6 waves.
- **Entry point and verification** — `node scripts/capture-reboot-01-k1.mjs 4488 6202` runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4488 (ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11). It writes only `experiments/reboot-01/evidence/browser-k1-showcase.json` and the two screenshots. Vite and Chrome closed afterwards, and port 4480 was not touched. A "meet" is a road node with at least 3 distinct segments that is shared by streets of a Chicago-dominant block and a Kyoto-dominant block (dominance taken at the block centre). The roads come from re-running the exported events in Node, which reproduces the same hash.
- **Results** — `verify-reboot-01.mjs` passed 27/27, and the recorded worlds still replay to `4c74bcfc` (6202) and `54b5f62c` (6203). `verify-reboot-01-g2.mjs` passed 8/8.
  - Side-street entry: a class-2 street meets the end (2733.9, 1135.5) of the 39.5 m bridge at 89 deg. With `W` held and steered, the player walked from 16 m up the side street to 3 m before the corner, then diagonally onto the deck, ending 2 m short of the far abutment. Results: 90 samples, 0 snags, target reached. On the 13 samples over water (ground -0.35 m), `pose.y` was 4.64 m (deck 2.94 + 1.7). Page, console, and WebGL errors were zero.
  - Path audit every 0.25 m: no point was blocked by water under either the J1 rule or the K1 rule. The largest surface step fell from 1.81 m (J1) to 0.47 m (K1), and the largest eye change per 80 ms sample was 0.68 m.
  - All-entries audit (2 street entries at land bridge ends, at 2 and 89 deg): the largest step fell from 2.03 m to 0.47 m, with 0 water-blocked entries under both rules.
  - Crossover: the cities met at wave 6 (8 events, hash `9ff7a7dd`, 83 committed blocks, 6 Corridor Expand develop events), with 8 shared junctions along x = 1536 m. There are 983 Chicago x Kyoto crossover parts, 608 of them in blocks within 300 m of the framed junction. They carry both roof types (eaved, flat) and both facade DNAs, and 387 mix the roof of one parent with the facade of the other.
- **Waterfront screenshot** — REBOOT-01-ROUND10, seed 6202, Chicago + Venice + Kyoto, Balanced, 1.0x, Explore pose (1918.8, 2.95, 1815.0), yaw -0.093 rad, pitch -0.05 rad. The camera stands 7 m behind a cluster of 8 visible reeds and looks 115 m across the river at a built Kyoto bank, (1872, 1702). The frame shows the reeds in the foreground and the pale coping edge along the Kyoto waterfront. ![REBOOT-01-ROUND10 reeds and Kyoto embankment across the river](../assets/screenshots/procedural-mini-world/reboot-01-k1-waterfront-reeds-embankment.png)
- **Crossover screenshot** — REBOOT-01-ROUND10, seed 6202, Chicago + Kyoto, Corridor Expand, 1.0x, City View. Camera target is the shared junction (1536.3, 375.9) m, yaw 3.142 rad, pitch -0.55 rad, distance 760 m. The low Kyoto-side fabric (left) and the Chicago towers (right) meet across shared avenue and street junctions. ![REBOOT-01-ROUND10 Chicago and Kyoto meeting at shared junctions](../assets/screenshots/procedural-mini-world/reboot-01-k1-expanded-crossover-junction.png)
- **Deviations** — Origins are 1,792 m apart (grid cells are 256 m), not exactly 1,750 m. The waterfront shot is not a close-up. On seed 6202, visible reeds never share a dry shore with a built bank, and the nearest such pair is about 115 m apart across the river. Two closer framings, from the water 24 m and 40 m off a built bank, showed mostly a sandy terrain slope, so they were not used.
- **Verification limits** — In the waterfront shot, the stone wall dropping to the water, the mooring bollards, and the pit trees are not legible; only the pale coping edge reads. Their legibility is **Pending verification**. The J1 rule did not block the tested entries by water either, so the apron's proven gain on this seed is the smoother height (largest step down from 1.81 m to 0.47 m), not snag removal. Only 2 street entries exist at land bridge ends in this world. The meet test uses influence dominance at block centres, not which city's growth committed the block.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 10.

### REBOOT-01-ROUND11 — Illustrated road hierarchy, rooftop details, and agent canal wakes

- **Date, stage, and question** — On 2026-11-26 (Round 11, Step L1), REBOOT-01 tested whether display-only detail makes the road hierarchy and tower-city skylines read better without changing any `World` state hash. The detail is avenue centrelines and crosswalks, rooftop water towers and penthouses, boat wakes, and avenue stop lines.
- **Reused code** — The `roadMesh` ribbon and junction-pad rule, the `frustum` / `box` civic-piece builders, the `within` / `nearBoundary` loop tests, the G2 `AgentSystem` junction-occupancy rule, the agent `InstancedMesh`, and the K1 Chrome capture flow.
- **Working-tree changes** — None of the changes feed `World` or its signatures. Not committed.
  - `core/mesh.js`, road markings: `C.AVENUE` ribbons get a dashed centreline (3 m dash, 4.5 m gap, 0.25 m wide, centred train). They also get a zebra crosswalk at each end, 3 m deep with 0.5 m stripes, set 0.8 m outside the junction pad and 0.6 m in from each kerb. Markings sit 0.015 m above the ribbon plane in `#e6e2d8` (`MARK`, 10 values).
  - `core/mesh.js`, rooftop pieces: on flat roofs more than 18 m above the street, roughly 35% (by a centroid hash) get one rooftop piece. The roof and facade DNA must both be in {manhattan, chicago, tokyo, singapore}. The piece is either a water tower (timber tank on four steel legs, two hoops, a conical cap) or a mechanical penthouse (machine room, coping slab, vent stack, aligned to the longest wall). It sits at the first candidate point whose clear circle fits inside the roof and its courts. Tank share is 70% for Manhattan, 55% for Chicago, 15% for Tokyo, and 10% for Singapore. Roofs capped by a setback crown are skipped, and crowns themselves qualify. The pieces are added before the tree slice, so the tree layout stays last in the buffer.
  - `render.js`: the road shader tags marking vertices with `along + 2`, gives them a 1.5e-6 clip-space depth bias, and drops them beyond 1,100 m. New `setWakes` draws a translucent Kelvin V (19.5 deg half-angle) from the stern of each moving boat (`v` > 0.4 m/s). Wake length grows with speed.
  - `agents.js`: at a busy avenue junction (3 or more spokes, one of them an avenue), a vehicle that must give way brakes smoothly to a stop line. On the avenue, the line is behind the crosswalk (half-width + `stopLineM` 4.8 m). On a side street, it is behind the avenue kerb. Before, the vehicle stopped at the node. The wait clock runs only once the vehicle is at the line. A new `avenueStops` counter is added to `stats()`.
  - New [L1 capture script](../../scripts/capture-reboot-01-l1.mjs).
- **Seed and settings** — Seed 6202. Chicago (3, 2) + Venice (3, 6) + Manhattan (8, 4), 9 Grow Wave (+8) clicks with anchors round-robin over the three origins, Balanced, 1.0x. Result: hash `6e4d7dfb`, 12 events, 160 committed blocks. Agents on.
- **Entry point and verification** — `node scripts/capture-reboot-01-l1.mjs 4489 6202` runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4489 (ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11). It writes only `experiments/reboot-01/evidence/browser-l1-showcase.json` and three screenshots. Vite and Chrome closed afterwards, and port 4480 was not touched. The exported world replays in Node to the same hash.
- **Results** — `verify-reboot-01.mjs` passed 27/27, and the recorded worlds still replay to `4c74bcfc` (6202) and `54b5f62c` (6203). Block mesh build p50 was 0.33 / 0.26 / 0.18 ms (limit 2 ms). `verify-reboot-01-g2.mjs` passed 8/8, with yields of every kind and an agent step p95 of 0.037 ms. In Chrome: 0 page, console, or WebGL errors.
  - Rooftops in the capture world: 1,249 eligible roofs. 261 got water towers and 134 got penthouses (395, 31.6%). The rest failed the 35% hash or had no clear spot.
  - Agents: 300 (221 pedestrians, 75 vehicles, 4 boats). The run recorded 16 avenue stop-line yields and 6 forced passes; at most 1 vehicle was stopped at an avenue line in the 6 s sample. 3 or 4 wakes were drawn per frame.
- **Road screenshot** — REBOOT-01-ROUND11, seed 6202, Chicago + Venice + Manhattan, Balanced, 1.0x, Explore pose (893.6, 10.68, 890.7), yaw -3.244 rad, pitch -0.2 rad. The eye is raised to 6.5 m above the street on a 40.7 m avenue segment (width 22 m) ending at a 4-way junction. The frame shows both crosswalks, the centre dash, further avenue markings, and streetlamps. ![REBOOT-01-ROUND11 avenue crosswalks and centreline in Explore](../assets/screenshots/procedural-mini-world/reboot-01-l1-road-hierarchy-explore.png)
- **Skyline screenshot** — REBOOT-01-ROUND11, same world, City View. The orbit target (695.4, 1427.5) is 30% of the way from boat 32 at (600.9, 1612.3) to the nearest tall Chicago block (916, 996), with yaw 0.473 rad, pitch -0.36 rad, distance 460 m. Venice is in the foreground; the boat and its white V wake are lower left, and the Chicago skyline is across the river. ![REBOOT-01-ROUND11 Venice canal boat wake with the Chicago skyline](../assets/screenshots/procedural-mini-world/reboot-01-l1-skyline-rooftops-wakes.png)
- **Rooftop debug screenshot** — REBOOT-01-ROUND11, same world, City View on the block with the most rooftop pieces: Manhattan block 2772 at (2025.0, 1485.8), with 39 pieces (32 tanks). Yaw 0.65 rad, pitch -0.62 rad, distance 240 m. Water towers on legs sit inside the roof outlines, and an avenue crosswalk shows in the street. ![REBOOT-01-ROUND11 Manhattan rooftop water towers](../assets/screenshots/procedural-mini-world/reboot-01-l1-rooftops-debug.png)
- **Deviations** — A third (debug) screenshot was added. In the combined skyline frame, the Chicago towers are about 690 m behind the boat, so rooftop pieces are only a few pixels there. On seed 6202, no valid Venice cell lies within about 3 cells of Chicago. A first version also put tanks on Venice-facade crossover lots that carried a Chicago roof DNA, so the rule now also requires a tower-city facade DNA. The 18 m test uses height above the street (the crown's `ground`), not the part's own wall height, so setback crowns can carry pieces.
- **Verification limits** — In the road screenshot, pedestrians and vehicles are not legible. The on-screen counts (78 pedestrians, 16 vehicles) come from projection and ignore occlusion by buildings; their legibility in this frame is **Pending verification**. Penthouses are counted (134) but not clearly framed in any screenshot. Crosswalks and marking depth were checked visually in one Explore frame and one City frame, not across scales or angles. Whether vehicles visibly hold the stop line was not checked in a frame; only the counters show it.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 11.

### REBOOT-01-M1 — 4608m 12-city simultaneous world, distinct 3D flora, and zero clipping

- **Date, stage, and question** — On 2026-11-26 (Round 12, Step M1), REBOOT-01 tested three things. Can all 12 city DNAs be founded on one map at the same time if the world grows from 3072 m to 4608 m? Can each DNA get its own 3D tree silhouette, not just a tint? Can trees, civic pieces, street furniture and rural scatter be shown not to overlap buildings, carriageways, canals, bridges or each other?
- **Reused code** — The `placementCheck` / `World.found` / `develop` pipeline, the I1 card-drag founding flow, the ring builders behind `frustum`, the planter's canopy clearance (`r + 0.15` from footprints and the block's own street lines), the H1 furniture clearance tests, and the G2 Class 06 scatter.
- **Working-tree changes** — Not committed.
  - World scale: `core/terrain.js` sets `WORLD = 4608`, `GRID_N = 18` (256 m cells), and `RASTER = 6`, giving 769 x 769 samples, the same vertex budget as 3072 / 4. `cityRegistry.js` and `world.js` lower `minSpacingM` from 1024 to 768 m (3 cells). `render.js`, `main.js` and `worker.js` now centre the default view on `(WORLD / 2, WORLD / 2)`. The World View distance goes from 4300 to 6400, max zoom from 6500 to 9500, and the pan bounds to `[-300, WORLD + 300]`. Fog now starts at 7000 m instead of 5000 m. `DISC_N` goes from 96 to 144, so a discovery cell stays 32 m. `minimap.js` draws `GRID_N` grid lines and ghost cells at `n / GRID_N` px instead of a fixed 12 x 16 px grid, and colours each origin with its card colour.
  - Flora (`core/mesh.js`): `addTree` builds one silhouette per landscape style (`SPECIES_OF_STYLE`, `treeSpecies`):
    - oak: faceted 7-sided crown (Manhattan, Chicago, Tokyo).
    - plane: clipped 8-sided ellipsoid, always in a stone pit (Paris, Barcelona).
    - cypress: twisted narrow flame, 1.2 h, dark olive (Lisbon, Venice campi).
    - palm: 3-segment leaning trunk with a star of 7 arched fronds (Fez, Santorini).
    - willow: dome over two drooping skirts with jagged hems (Amsterdam).
    - umbrella: flat-topped rain-tree on 3 boughs (Singapore).
    - Kyoto: a mix of 5-cane bamboo clumps (50%), a 3-tier cloud pine (25%) and a 2-tier autumn maple (25%), picked by position.

    Every vertex stays inside the planter's canopy radius `r`, so clearance is unchanged. `treeVertexCount` now counts each species once with a counting buffer.
  - Clearance: civic pieces (`civicSite`) now fit their true footprint radius (`CIVIC_R`, for example canopy 6.1 m and pavilion 5.0 m against the old nominal 4.6 / 3.6 m). The radius must keep 0.3 m clear of footprints, plate edges and the block's own street lines (new `geo.streets`, written by the planter in `blockGeometry.js`), and 0.2 m clear of every canopy. If trees leave no room, the piece collapses to scale 0, so its vertex count does not depend on trees. Lampposts and bollards also keep clear of the civic piece's disc. The scatter urban mask moved from `main.js` into `core/mesh.js` (`UrbanMask`, `scatterVisible`). The road verge grows from 2 to 4 m, and `SCATTER_CLEAR_M` goes from `[0, 0, 0, 5, 14]` to `[3, 3, 3, 8, 18]` (rock, bush, reed, tree, windmill) plus 2 m per unit of site scale.
  - Scripts: new [M1 verifier](../../scripts/verify-reboot-01-m1.mjs) and [M1 capture](../../scripts/capture-reboot-01-m1.mjs). In `verify-reboot-01.mjs`, the Round 4 fixture now expects `RASTER === 6`. In `verify-reboot-01-h2.mjs`, the old fixed Tokyo/Kyoto cells and 1024 m span were tied to the 3072 m terrain. It now searches all 16 x 16 interior cells for the closest legal pair (within 126 m above `minSpacingM`).
- **Seed and settings** — Seeds 6202 / 6203 / 6204. All 12 DNAs, founded in this order: venice, santorini, amsterdam, lisbon, manhattan, chicago, paris, barcelona, tokyo, kyoto, fez, singapore. Each takes the valid cell whose nearest other origin is closest to 800 m, with land share as the tie-breaker. Then 3 rounds of `develop(k = 6)` per origin. Balanced, 1.0x.
- **Entry points and verification** — `node scripts/verify-reboot-01-m1.mjs` (Node), plus `verify-reboot-01.mjs`, `verify-reboot-01-g2.mjs` and `verify-reboot-01-h2.mjs`. `node scripts/capture-reboot-01-m1.mjs 4487` runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4487 (ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11). Port 4480 was not touched, and Vite and Chrome were closed afterwards.
- **Results**
  - `verify-reboot-01.mjs` 27/27, `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8. `verify-reboot-01-h2.mjs` passed on all 3 seeds with 0 carriageway penetrations, 0 clipped windows and 0 furniture violations.
  - Terrain init in Node: 85-124 ms. Block mesh p50: 0.24 / 0.37 / 0.34 ms in the 2-city runs, and 0.16 / 0.25 / 0.16 ms in the 12-city worlds (limit 2 ms).
  - 12 cities: all 12 found on every seed. The closest pair of origins is 768 / 810 / 810 m apart, and the worlds reach 807 / 840 / 889 committed blocks. Every DNA has 47-245 valid cells on an empty map; the water-bound ones are tightest (Santorini 47 on 6204).
  - Zero clipping, audited on exact geometry in each 12-city world (seeds 6202 / 6203 / 6204): 3,324 / 3,452 / 3,470 trees, 103 / 101 / 90 civic pieces (3 / 4 / 2 collapsed by trees), and 1,070 / 1,172 / 1,177 lamps and bollards. Overlaps of footprints, carriageways (including canals and bridges) or each other: 0. Visible scatter sites: 22,377 / 22,849 / 26,271; 0 of them lie within 1 m of a plate, footprint or ribbon, and the closest is 8.4 m away.
  - Before the fix, seed 6204 had 3 civic pieces (1 dome, 2 lanterns) reaching up to 0.02 m into Venice calli. The cause: a calle plate edge sits inside the 4 m ribbon, so the plate-only fit missed it. The street-line test fixes this. Trees had no overlaps before or after.
  - Flora: 9 species. Their silhouettes (widest radius in 5 height bands, plus top height) differ by at least 0.36 r; the closest pair is oak and willow. Vertices per tree range from 108 (maple) to 348 (plane with pit).
  - Chrome: 0 page, console or WebGL errors. Seed 6202: all 12 cards founded through the UI (same cells as the Node rule), plus 2 Grow Waves; 14 events, 607 committed blocks, hash `591e0178`. Seed 6203: the I1 Manhattan (7, 1) + Venice (10, 4) flow; 22 events, 161 blocks, hash `92d6a121`. Both replay in Node to the same hash and replace the old `4c74bcfc` / `54b5f62c` recordings.
- **World screenshot** — REBOOT-01-M1, seed 6202, all 12 DNAs, 2 Grow Waves, World View at the default framing (target 2304, 2304; distance 6400; top-down). The whole 4608 m square fits the frame; the grey area is undiscovered land. ![REBOOT-01-M1 12-city world on seed 6202](../assets/screenshots/procedural-mini-world/reboot-01-m1-12-city-world-after.png)
- **Fez palms screenshot** — Same world, City View, origin pins hidden. Target (1931.3, 1310), yaw -0.6, pitch -0.62, distance 62. The window holds the most Fez trees (8) within 500 m of the Fez origin: leaning segmented palms with star crowns in a courtyard. ![REBOOT-01-M1 Fez courtyard palms](../assets/screenshots/procedural-mini-world/reboot-01-m1-flora-fez-palms-after.png)
- **Amsterdam willows screenshot** — Same world and camera rule. Target (4197.5, 1857.3); 13 Amsterdam trees in the window: domed willows with drooping skirts. ![REBOOT-01-M1 Amsterdam willows](../assets/screenshots/procedural-mini-world/reboot-01-m1-flora-amsterdam-willows-after.png)
- **Deviations** — Two flora screenshots were added (3 in total), because one frame cannot show species from distant cities. Founding all 12 needed no change to `maxWaterDistanceM`. H2's fixed founding cells had to become a search (see Scripts above). The re-recorded seed 6202 world is now a 12-city world, not the Manhattan + Venice pair.
- **Verification limits** — The world screenshot is taken from 6400 m, so trees are sub-pixel there. Plane, cypress, umbrella, bamboo, pine and maple were checked only by the Node silhouette fixture, not in a Chrome frame; their in-browser appearance is **Pending verification**. Zero clipping is a 2D footprint / disc audit. Vertical overlap of a canopy with a neighbouring eave, or a tall cypress against a balcony, was not modelled. Willow skirts use open, double-sided bands. The 768 m spacing lets city influence fields overlap more than before; how this changes the mixed-DNA blend zones was not measured.
- **Review status** — Pending review.
- **Next single task** — Human review of M1.

### REBOOT-01-M2 — 3D agent models (cars, pedestrians, boats) and 12-city simultaneous Chrome proof

- **Date, stage, and question** — On 2026-11-26 (Round 12, Step M2), REBOOT-01 asked whether the flat chevron agents can become recognizable low-poly 3D cars, pedestrians and canal boats while keeping all FSM behaviour and a sub-millisecond agent layer, and whether a 12-city world on the 4608 m map still runs cleanly in Chrome with those models.
- **Reused code** — The G2 agent system (`agents.js`: COMMUTE / PLAZA_GATHER / WANDER / CANAL_CRUISE, lane discipline, perception, avenue stop-line yielding), unchanged. Also reused: the L1 Kelvin wake, the scatter light rig and merge helper pattern, and the M1 capture flow (card-drag founding, founding rule, Node replay hash).
- **Working-tree changes** — Not committed.
  - `render.js`: the single chevron `InstancedMesh` is replaced by 7 batched `InstancedMesh` parts sharing one Lambert material. All models point their nose along local -z (the agent heading) at true metric size:
    - Vehicle: 3.8 x 1.7 m chassis (0.2-0.9 m) with a bonnet lip, a setback dark-glass cabin (0.9-1.45 m), and 4 wheels (r 0.32 m).
    - Pedestrian: two legs (0-0.85 m), a torso (0.85-1.45 m) and a skin-tone octahedron head, 1.75 m tall.
    - Canal boat: 5.4 x 1.8 m extruded hull tapering over the front 1.5 m to a pointed bow, with a raised canopy on 4 posts and a cabin box aft.
  - Agent colours are unchanged: pedestrians by FSM state, vehicles and boats by mode, amber while yielding. Glass, wheels, heads and canopies keep fixed tones. City and World views still enlarge the models with camera distance (unchanged `k` rule). The wake now starts at the hull's stern (+2.7 m), and its length is 5.4-13.4 m times the scale.
  - `agentMesh` is kept as a read-only view (`visible`, `count`, `instanceMatrix.array` in list order), so the G2 / H1 / H2 / L1 capture scripts still read it.
  - New script: [M2 capture](../../scripts/capture-reboot-01-m2.mjs).
- **Seed and settings** — Seed 6202. All 12 DNAs founded through the UI in this order and on these cells: venice (16, 1), santorini (16, 4), amsterdam (15, 7), lisbon (12, 6), manhattan (13, 2), chicago (10, 1), paris (7, 2), barcelona (4, 1), tokyo (1, 2), kyoto (2, 5), fez (6, 5), singapore (7, 8). Then 2 Grow Waves (+8). Balanced, 1.0x. Agents on.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs`, `node scripts/verify-reboot-01-g2.mjs`, and `node scripts/capture-reboot-01-m2.mjs 4490`. The capture runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4490 (ANGLE / NVIDIA RTX 4060 Laptop GPU / Direct3D 11). Port 4480 was not touched, and Vite and Chrome were closed afterwards.
- **Results**
  - `verify-reboot-01.mjs` 27/27; `verify-reboot-01-g2.mjs` 8/8.
  - Chrome: 0 page, console or WebGL errors (`gl.getError() = 0`, context not lost). All 12 cards show `Founded`, with 12 origins, 14 events and 607 committed blocks. Hash `591e0178` matches the Node replay and the M1 recording.
  - Agent layer: 300 live agents (198 pedestrians, 75 vehicles, 27 boats) in 7 instanced draws. Vertices per instance: car 72 + 36 + 384, pedestrian 108 + 96, boat 48 + 216. `setAgents()` takes 0.055 ms on average over 200 calls (budget < 1 ms).
  - Agent clipping: each agent's true-size model is audited against every replayed building footprint, as a half-width disc swept along its length. Result: 0 / 300 hits.
- **World screenshot** — REBOOT-01-M2, seed 6202, all 12 DNAs, World View (target 2304, 2304; distance 6400; top-down). ![REBOOT-01-M2 12 cities founded simultaneously on seed 6202](../assets/screenshots/procedural-mini-world/reboot-01-m2-12cities-simultaneous.png)
- **Canal close-up screenshot** — Same world, City View at true agent size (k = 1), origin pins hidden. Target (4208.2, 111), yaw -1.408 (looking along the boat's heading), pitch -1.2, distance 62. Venice canal: four 3D boats with canopies and V wakes. Pedestrians stand on the fondamenta; at this height they read only as small dark figures. ![REBOOT-01-M2 3D canal boats in Venice](../assets/screenshots/procedural-mini-world/reboot-01-m2-3d-agents-and-flora.png)
- **Inland close-up screenshot** — Same world and view rule. Target (462.3, 1358.1), yaw -0.6, pitch -0.95, distance 51. Kyoto: a 3D car with a setback cabin, a pedestrian, and the Kyoto tree mix in a courtyard garden (14 trees in the window: autumn maple, bamboo clumps, cloud pine). ![REBOOT-01-M2 3D car, pedestrian and Kyoto flora](../assets/screenshots/procedural-mini-world/reboot-01-m2-3d-agents-inland-flora-after.png)
- **Deviations**
  - The task asked for one close-up with cars, pedestrians, boats and distinct flora. In this world only Venice has canal edges (Amsterdam has none after 2 waves), so all 27 boats are in Venice, and Venice has only 13 trees (campo cypresses), none near a boat. The evidence is therefore split into a canal close-up and an inland (Kyoto) close-up, which is 3 screenshots in total.
  - The capture freezes `AgentSystem.step` (a capture-only no-op patch) once a window is chosen, so the subjects stay in frame.
  - Both close-ups use low City View rather than Explore. City View draws agents at true size below 240 m and avoids eye-level occlusion.
- **Verification limits**
  - The close-up windows come from the live, frame-rate-dependent simulation, so each run picks a different window. The cameras recorded above belong to this run only.
  - In the canal frame, the pedestrians are small, and no car and no cypress made it into the final frame. Cars are shown only in the Kyoto frame.
  - Agent clipping is a 2D footprint test at one instant. Agent-to-agent overlap, agents against trees / furniture, and boat hulls against quay walls were not audited (**Pending verification**).
  - Flora clipping was not re-audited in M2. M2 does not change the flora geometry, so M1's Node result still applies.
  - The world screenshot is taken from 6400 m, where agents are sub-pixel.
- **Review status** — Pending review.
- **Next single task** — Human review of M2.

### REBOOT-01-ROUND13 — Smooth SDF river shorelines and refined natural vegetation

- **Date, stage, and question** — On 2026-11-26 (Round 13, Step N1), REBOOT-01 tested whether the continuous signed water distance (`T.wet`, metres) can draw curved rivers and coasts without the 6 m grid staircase, and whether the unbuilt landscape can read as cohesive woodland, reed beds and rocky banks from the first reveal, without changing any `World` signature.
- **Reused code** — The terrain raster and `wet` field (`core/terrain.js`), the discovery-curtain terrain shader, the G2 Class 06 scatter (`scatterSites`, `surfaceSlope`, `UrbanMask` clearance), the M1 zero-clipping audit, and the M2 card-drag founding flow.
- **Working-tree changes** — Render-only; nothing feeds `World` or its signatures. Not committed.
  - `core/terrain.js`: new `shoreY(wet, h)`. The drawn ground eases from the water plane (-0.35 m) to the land height across wet -4..4 m (smoothstep). It keeps the sign: land >= 0.27 m, water <= -0.13 m, so every `ground >= 0` land test keeps its meaning.
  - `render.js`: `setTerrain` writes vertex heights with `shoreY` and a new `aWet` attribute (the raw signed distance). `MAT.terrain` colours water and bank per pixel from the interpolated `vWet`, anti-aliased with `fw = max(fwidth(vWet), 0.15)`. Water runs from shallow turquoise `#a8ced9` at the line to deep blue `#7fa6bd` by -60 m; land gets a damp silt rim `#d8d2bc` easing into riparian meadow `#d9dfc2` by 3.5 m, then the existing meadow / limestone / sandstone vertex tint. `groundAt` uses the same `shoreY` surface.
  - `core/mesh.js`: `surfNode` (the slope gate) samples the `shoreY` surface. `scatterSites` now places sites at the rendered ground height and adds clusters:
    - Reed beds: inside a 60 m noise patch, a bank candidate carries an 8-14 blade bed (radius 3.6 m) with chance `reedP`; outside patches, sparse 1-3 tufts.
    - Woodland groves: 4-8 trees in phyllotaxis spacing (about 3.4 m apart), larger trees in the centre, with an understory ring of 2-4 shrubs. The grove chance scales with a 240 m woodland noise and is strongest in river valleys (wet 6..55 m) and on gentle hills (height > 4 m). Olive / meadow tints vary per grove; autumn accents are more common uphill.
    - Coastal boulders are often paired with 1-2 low shrubs, and hillside shrubs come in clumps of 1-3.
    - A per-node slope cache keeps the cost down. `SCATTER` keeps its 10 public parameters; values retuned: `bushP` 0.12 -> 0.07, `bushHillP` 0.16 -> 0.09, `reedP` 0.55 -> 0.8, `groveP` 0.018 -> 0.035.
  - New [N1 capture script](../../scripts/capture-reboot-01-n1.mjs).
- **Seed and settings** — Seed 6202. Venice founded through the UI at cell (9, 9) (2432, 2432), the valid Venice cell with the most water-adjacent land near the world centre. No Grow Wave. Balanced, 1.0x. Agents on.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs`, `node scripts/verify-reboot-01-g2.mjs`, `node scripts/verify-reboot-01-m1.mjs`, and `node scripts/capture-reboot-01-n1.mjs 4491`. The capture runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4491 and writes `experiments/reboot-01/evidence/browser-n1-showcase.json`. Port 4480 was not touched, and Vite and Chrome were closed afterwards.
- **Results**
  - `verify-reboot-01.mjs` 27/27, `verify-reboot-01-g2.mjs` 8/8 (synthetic 50 / 10 deg slope gate and seed 6202 gate still hold), `verify-reboot-01-m1.mjs` 8/8.
  - Zero clipping on the seed 6204 12-city world: 53,613 visible scatter sites (26,271 before), 0 within 1 m of a plate, footprint or ribbon; the closest gap is 8.47 m.
  - Seed 6202 scatter (whole map): 24,556 trees in 4,088 groves (8,299 before), 2,674 reeds in 280 beds (637 before), 1,902 rocks, 33,797 shrubs, 5 windmills; max site slope 13.22 deg. After founding Venice: 5,473 visible (1,608 trees, 518 reeds, 444 rocks).
  - `scatterSites` time in Node on seed 6202: warm median 60.6 ms over 7 calls (43.3 ms before); single cold calls measured 75-90 ms.
  - Chrome: 0 page, console or WebGL errors.
- **City screenshot** — REBOOT-01-ROUND13, seed 6202, Venice, City View. The bank window is the visible reed site with the best score of reeds + 2 x rocks + 1.5 x trees within 70 m plus a curvature bonus: (2541.3, 1890.7), 26 reeds, 21 rocks, 18 trees. Target 25 m toward the water from it, yaw toward the water, pitch -0.6, distance 190. Both curved banks are smooth and anti-aliased with a silt rim; reed tufts, boulders and groves line the banks. ![REBOOT-01-ROUND13 smooth river bend and woodland groves](../assets/screenshots/procedural-mini-world/reboot-01-n1-smooth-river-and-woods.png)
- **Explore screenshot** — Same world, Explore view. Eye at (2514.3, 2.96, 1873), 24 m inland of the bank site with no scatter object within 9 m. Yaw is the bisector of the water direction and the centroid of the 45 trees 25-110 m away; pitch -0.09. The frame shows a woodland grove with an autumn accent, boulders with shrubs, reeds, and the curved shoreline. ![REBOOT-01-ROUND13 natural riverbank in Explore](../assets/screenshots/procedural-mini-world/reboot-01-n1-natural-bank-explore.png)
- **Deviations**
  - `groundAt` and the slope gate now follow the smoothed shore surface. Near the line (wet about -1..0 m) the ground lies between -0.2 and -0.13 m, so Explore can step about 1 m into the shallows before `blocked` (ground < -0.2) stops it.
  - The task asked for scatter init < 80 ms. The warm median meets it; single cold calls (JIT warm-up) measured up to about 90 ms in Node, so a cold browser init under 80 ms is **Pending verification**.
- **Verification limits** — The orange dashed lines in the City frame are the existing frontier / plan overlay, not part of N1. The shoreline was checked visually in these two frames only; other seeds and the coast edge were not captured (**Pending verification**). The clipping audit is the M1 2D test; vertical overlap of grove canopies with each other is allowed by design and not audited.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 13.

### REBOOT-01-ROUND14 — Intersection-only crosswalks, lush wilderness, and multi-species trees

- **Date, stage, and question** — On 2026-11-26 (Round 14, Step O1), REBOOT-01 tested three display-only changes: (1) can avenue crosswalks appear only at real cross streets, (2) can unbuilt land read as dense living nature that the cities are carved into, and (3) can wild and urban trees carry distinct silhouettes and per-city dressings, all without changing any `World` signature.
- **Reused code** — The L1 avenue markings (`addAvenueMarkings`), the plan lattice (`nodeSpokes`, `edgeNodes`, frozen edges), the N1 scatter (`scatterSites`, slope cache, `UrbanMask` clearance), the M1 species set (`addTree`, `treeVertexCount`) and zero-clipping audit, and the N1 capture flow.
- **Working-tree changes** — Render-only; nothing feeds `World` or its signatures. Not committed.
  - `core/mesh.js` `roadMesh(T, roads, t0, links)`: builds a node adjacency map keyed by the endpoint rounded to 0.1 m and stores the unit directions of all non-canal segments at each node. An avenue end gets a zebra only if another segment there satisfies `|dot| < 0.65` (`CROSS_DOT`). A straight-through end gets no zebra; the dashed centreline runs up to half a gap before that node, so the dashes continue across it.
  - `worker.js`: new `junctionLinks()` passes the built or frozen-planned road spokes at the batch's nodes as `links`. This catches junctions with streets built in another action; links add no geometry.
  - `render.js` terrain: land tint `#c6d3a5` in valleys and lowlands, `#ced7ad` on mid-hills, `#dad5bc` only on high ridges (was `#dfe3c8` / `#efeadd` / `#dfd5bc`). The riparian bank colour is greener too (`0.784, 0.835, 0.663`).
  - `core/mesh.js` `scatterSites`:
    - Forest patches come from a 320 m fbm, sampled on a 48 m lattice and bilinear between samples.
    - Each forest cell holds 1-4 trees, more in the patch core, and core crowns are up to 1.45x larger.
    - Species follow the ground: pine share rises with height (ridges), birches favour wet valley floors, blossom trees are rare in the forest and common as lone meadow trees. Oaks fill the rest.
    - Meadow cells get grass tufts.
    - The hash is inlined (same values as `hash01`) and sites go into a growing `Float32Array`.
    - New site kinds: 5 pine, 6 birch, 7 blossom, 8 grass. `SCATTER_CLEAR_M` and `SCATTER_FOOT_M` are extended for them.
    - `SCATTER` keeps its 10 public parameters. The new forest constants live in the display-only `WILD` object.
  - `render.js` `setScatter`: four wild tree meshes, each built from instanced parts, plus a grass tuft. Instance capacity is sized from the site buffer, and the old fixed cap of 12,000 per kind is gone.
    - Pine: dark trunk and three stacked cones.
    - Oak: trunk with two angled limbs and four asymmetric crown lobes.
    - Silver birch: pale `#dcd9ce` trunk with dark bands and an upright golden-green crown.
    - Blossom tree: forked trunk with a pink `#e8c4c8` or cream `#ede4c8` crown.
    - Every part stays inside `SCATTER_FOOT_M` per unit scale.
  - `core/mesh.js` `addTree` urban dressings. Colour varies by city or position only, so `treeVertexCount` stays a function of species + pit.
    - Kyoto maples: sakura pink tiers or crimson-amber momiji tiers.
    - Paris / Barcelona planes: square stone-framed pit with a cast-iron grille and an iron tree guard.
    - Fez / Santorini palms: round raised planter, terracotta for Fez, whitewash with a blue rim for Santorini.
    - Amsterdam willows: a third skirt and 14 drooping tips.
    - Singapore rain-trees: kerbed mulch bed with 7 flowering shrub mounds.
  - New [O1 capture script](../../scripts/capture-reboot-01-o1.mjs) and [crosswalk probe](../../scripts/probe-reboot-01-o1-crosswalks.mjs).
- **Seed and settings** — Seed 6202. Manhattan was founded through the UI at cell (9, 9) (2432, 2432). Kyoto was founded through the UI at cell (5, 15) (1408, 3968), the valid cell at least 1400 m from Manhattan with the most wild tree sites 200-600 m away. An earlier Kyoto at 768 m from Manhattan was blended into towers by Manhattan influence (sM about 0.4), so it was not used. No Grow Wave. Balanced, 1.0x. Agents on.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs`, `node scripts/verify-reboot-01-g2.mjs`, `node scripts/verify-reboot-01-m1.mjs`, `node scripts/probe-reboot-01-o1-crosswalks.mjs`, and `node scripts/capture-reboot-01-o1.mjs 4492`. The capture runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4492 and writes `experiments/reboot-01/evidence/browser-o1-showcase.json`. Port 4480 was not touched, and Vite and Chrome were closed afterwards.
- **Results**
  - `verify-reboot-01.mjs` 27/27 (signatures and replays unchanged), `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8.
  - M1 flora check: the 9 urban silhouettes still differ by at least 0.46 r (closest pair palm / bamboo), every vertex stays inside the canopy radius, and vertex counts match `treeVertexCount` (plane 468, palm 492, willow 402, umbrella 624).
  - Crosswalk probe (seed 6202, Manhattan, 4 growth rounds, real `roadMesh` output):
    - 146 avenue ends. The old rule painted all 146.
    - Now 73 zebras, all 73 at real intersections, 0 mid-block.
    - 0 real intersections without a zebra.
    - The probe checks each painted end independently against the lattice: a perpendicular built or planned spoke.
  - Seed 6202 scatter, whole map: 103,528 sites (62,934 in Round 13).
    - 60,305 trees, 2.5x Round 13's 24,556: 15,027 forest cells, plus meadow copses and lone trees.
    - 8,206 grass tufts, 30,436 shrubs, 2,674 reeds, 1,902 rocks, 5 windmills.
    - Trees, shrubs and grass together are 98,947, about 10% above the requested 45k-90k.
    - Max site slope 13.22 deg, 0 rejected by the 33 deg gate.
  - After founding Manhattan and Kyoto in Chrome: 18,109 visible sites, of which 10,384 trees (5,961 oaks, 2,411 pines, 1,545 birches, 467 blossom trees) and 1,620 grass tufts.
  - Zero clipping on all three 12-city worlds. Visible scatter: 77,644 / 80,690 / 95,003. 0 sites within 1 m of a plate, footprint or ribbon; closest gap 8.37 m.
  - `scatterSites` time in Node on seed 6202: warm median 64.2 ms over 15 calls. Single cold calls measured 83-106 ms.
  - Chrome: 0 page, console or WebGL errors; 144 fps over 2 s in the final frame.
- **City screenshot (crosswalks)** — REBOOT-01-ROUND14, seed 6202, Manhattan, City View.
  - Framing: the Manhattan avenue at (2784, 2324) with the most visible wild trees 30-120 m away (130). Target shifted 35 m toward the trees, yaw along the avenue + 0.35, pitch -0.85, distance 210.
  - The frame shows zebras only where the cross street and the city-edge road meet the avenue, and a clean dashed centreline mid-block, beside a mixed wild woodland on meadow-green ground.
  - ![REBOOT-01-ROUND14 Manhattan avenue with crosswalks only at real intersections](../assets/screenshots/procedural-mini-world/reboot-01-o1-real-crosswalks-manhattan.png)
- **City screenshot (wilderness and trees)** — Same world, City View, low angle.
  - Framing: the Kyoto block at (1603.3, 4123.8) with the most visible wild trees (248, all 4 species) 40-170 m beyond it in a +-40 deg sector pointing away from the Kyoto origin. Target 30 m outward of the block, looking back toward the city, pitch -0.4, distance 120.
  - The foreground shows forked oaks, layered pines, pale birches, autumn and blossom crowns. Behind them are the Kyoto machiya blocks with small sakura-pink and crimson-amber courtyard accents.
  - ![REBOOT-01-ROUND14 lush multi-species wilderness meeting Kyoto](../assets/screenshots/procedural-mini-world/reboot-01-o1-lush-wilderness-and-trees.png)
- **Deviations**
  - The task asked for scatter init under 80 ms. The warm median meets it; single cold calls (JIT warm-up) measured up to about 106 ms in Node, so a cold browser init under 80 ms is **Pending verification**.
  - The task asked for 45k-90k trees, shrubs and grass. The total is 98,947 (60,305 trees), because closing the forest canopy needed denser patch cores.
  - The task named a `scatterMesh` function. No such function exists; the wild tree meshes live in `render.js` `setScatter`.
  - The Kyoto "sakura" is a colour variant of the maple tier geometry, not a new species. A new species would change the M1 species count (9) and the per-species vertex counting.
  - Crosswalks drawn before this round's worker change are not repainted. Within a session, an avenue mesh is built once at commit time. Junctions use frozen-planned spokes, so a cross street that is planned but not yet built already gets its zebra.
- **Verification limits** — Only Manhattan and Kyoto were captured. The new Paris / Barcelona pits, Fez / Santorini planters, Amsterdam willow tips and Singapore flowering beds are verified in Node only (inside the canopy radius, exact vertex counts, zero clipping), not visually in Chrome (**Pending verification**). In this frame the Kyoto courtyard accents are small and partly hidden behind roofs. The status line still reads "Forming Kyoto..." after founding; this is the existing status text, not part of O1. The UI panel covers the left of both frames.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 14.

### REBOOT-01-ROUND15 - Flippable city cards with live 3D prototype chunk showcase

- **Date, stage, and question** - On 2026-11-26 (Round 15, Step P1), REBOOT-01 tested whether each of the 12 city cards can flip to show a live 3D prototype chunk that is grown by the real REBOOT-01 pipeline on a chosen terrain preset, with one shared WebGL renderer, without breaking card drag-to-found, fly-to-city, or any `World` signature.
- **Reused code** - `computePlan` and the `World` block / freeze / commit rules (`commitBlock` -> `generateBlock`), `blockMesh` and `roadMesh` with their per-vertex birth times, the staged shaders of `render.js` (`MAT`), the terrain colouring and `shoreY` bank ramp, and the O1 Chrome capture flow.
- **Working-tree changes** - Render and UI only; nothing feeds the page `World`, the worker, or its signatures. Not committed.
  - New `chunkPreview.js`:
    - One `ChunkPreview` with a single `THREE.WebGLRenderer` and one canvas. The canvas is moved into whichever card is flipped; it is created on the first flip.
    - Three synthetic 6 m terrain presets around cell (9, 9): `flat` (dry land), `river` (a meandering 44 m channel), `hill` (a diagonal ridge, crest about 30 m, falling eastward). Outside the chunk window the raster is plain dry land.
    - `buildChunk(dna, preset, seed)` builds a `World` on that preset terrain with one origin of the card's DNA, runs the real plan, then commits planned blocks nearest-first while their plates stay inside the 420 m chunk. The origin is pushed without `placementCheck`, so Venice can also be shown on flat or hill land.
    - Growth timeline: terrain reveal by distance, roads extend by distance, plates and parcel lines, building footprints and extrusion, trees and civic pieces. About 2.8 s of real time. Stage label: `Terrain`, `Network`, `Parcels`, `Buildings & Flora`, `Complete`.
    - A closed earth skirt under the chunk hides geometry that is parked below ground before its birth time.
    - Drag on the chunk orbits, the wheel zooms. Pointer events stop at the canvas, so an orbit never starts a card drag.
    - Public parameters (`CHUNK`, 9): chunk half size, terrain margin, origin cell (2), river half width, meander amplitude and wavelength, hill crest height and ridge width.
  - `render.js`: `MAT` is exported (no other change).
  - `main.js`:
    - A card is now a flip container: the old front button (drag, fly, art) plus a back.
    - Double-click on the front flips the card. Only one card is flipped at a time.
    - The back shows the city name, a DNA tag (for example `Canal - 6x4 - Gabled roofs - Canals - Cypresses`), `Flat` / `River` / `Hill` pills, the chunk canvas (220 px), the live stage readout, `Replay`, and `Flip Back`.
    - A card press without movement (under 4 px) no longer rebuilds the card list on pointerup, so a double-click lands on the same element. A drag still places the preview as before.
    - Re-rendering the card list (founding, ghosts) keeps the running chunk animation; flipping, a terrain switch, or `Replay` restarts it.
  - `style.css`: flip container, 3D flip animation, back layout; a flipped card spans both columns of `#cards`.
  - New [P1 capture script](../../scripts/capture-reboot-01-p1.mjs). Evidence: `experiments/reboot-01/evidence/browser-p1-showcase.json`.
- **Seed and settings** - Seed 6202. Chunk origin cell (9, 9), centre (2432, 2432). Chunk camera yaw -0.28 (after the orbit test drag), pitch -0.67, distance 560. Balanced, 1.0x. Agents on.
- **Entry points and verification** - `node scripts/verify-reboot-01.mjs`, `node scripts/verify-reboot-01-g2.mjs`, `node scripts/verify-reboot-01-m1.mjs`, and `node scripts/capture-reboot-01-p1.mjs 4493`. The capture runs Playwright with `channel: 'chrome'` on a temporary Vite server at 127.0.0.1:4493. Port 4480 was not touched, and Vite and Chrome were closed afterwards.
- **Results**
  - `verify-reboot-01.mjs` 27/27, `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8.
  - Chunk stats (seed 6202; build time measured in the browser):

    | City | Terrain | Blocks | Parts | Lots | Trees | Roads | Building base (m) | Build |
    | --- | --- | --- | --- | --- | --- | --- | --- | --- |
    | Venice | River | 26 | 268 | 513 | 4 | 35 calle, 34 canal, 25 collector, 3 bridge | -0.26 to 3.89 | 98 ms |
    | Venice | Flat | 22 | 348 | 479 | 4 | 62 calle, 31 collector | 0.72 to 1.09 | 71 ms |
    | Venice | Hill | 22 | 348 | 479 | 4 | 62 calle, 31 collector | 1.87 to 36.18 | 58 ms |
    | Kyoto | Hill | 5 | 287 | 361 | 88 | 36 street, 10 calle | 3.53 to 34.81 | 52 ms |

  - Every chunk passed through all 5 stages in order and reached `Complete` in 2.80-2.86 s. `Replay` repeated the full sequence.
  - Drag on the chunk changed the orbit yaw and created no ghost. A double-click on the chunk did not flip the card back.
  - Flipping Kyoto unflipped Venice. One `canvas.chunk-canvas` existed in the page throughout.
  - With Kyoto still flipped, Manhattan was dragged onto the map and founded through the UI (15 blocks). A single click on its founded card flew the camera to it in City View (target 2432, 2432) and flipped nothing. `Flip Back` unflipped Kyoto and detached the canvas.
  - Chrome: 0 page, console, or WebGL errors. `getError()` was 0 on both the world renderer and the chunk renderer.
  - Node, all 12 DNAs x 3 presets: every chunk built, in 14-112 ms.
- **Screenshot (River)** - REBOOT-01-ROUND15, seed 6202, Venice card flipped, terrain `River`, stage `Complete`. The meandering channel crosses the chunk. Venice puts canals along it and through the islands, with bridges, gabled roofs, and campanili on the campi.
  - ![REBOOT-01-ROUND15 Venice card back with the live River prototype chunk](../assets/screenshots/procedural-mini-world/reboot-01-p1-card-flip-prototype-river.png)
- **Screenshot (Hill)** - Same session, Kyoto card flipped, terrain `Hill`, stage `Complete`. Long Kyoto blocks with eaved machiya rows and courtyard trees sit on the ridge flank, with contour lines; building bases step from 3.5 m to 34.8 m.
  - ![REBOOT-01-ROUND15 Kyoto card back with the live Hill prototype chunk](../assets/screenshots/procedural-mini-world/reboot-01-p1-card-flip-prototype-hill.png)
- **Deviations**
  - The page now has two WebGL contexts: the world renderer and the one shared chunk renderer. There are never 12.
  - Hill adaptation is what the real pipeline already does. Each building part sits at the lowest ground under it, roads and plates follow the ground, and Lisbon / Santorini terrace planting follows the contour. The plan itself does not read slope, so a Venice network on the hill is the same as on flat land. No extra terracing geometry was added, so the chunk stays faithful to the real pipeline.
  - Venice on `Flat` and `Hill` has no canals, because canals need water in the plan. Canal and bridge adaptation shows only on `River`.
  - The task's "~320 x 320 m" chunk is a 320 m block-selection window inside a 420 m terrain tile, so that whole blocks fit.
  - The chunk preview skips the placement screen. A card shows the DNA's spatial rules on each terrain, not whether founding there would be accepted.
- **Verification limits** - Only Venice (River, Flat, Hill) and Kyoto (Hill) were captured in Chrome. The other 10 cities and the remaining presets were built in Node only (**Pending verification** in the browser). The flip animation was not checked frame by frame; touch input was not tested.
- **Review status** - Pending review.
- **Next single task** - Human review of Round 15.

### REBOOT-01-ROUND16 — Edge-to-edge canonical city chunks and high-detail card art

- **Date, stage, and question** — 2026-11-26, Round 16 (Step Q1). Can each City DNA show its signature spatial structure in a 280 × 280 m live card preview?
- **Reused code** — The shared lattice plan, `World.commitBlock`, block and street meshes, staged materials, and the G2 agent simulation. The card fronts retain their city-specific cartographic layouts.
- **Working-tree changes** — The 12 cards now choose a canonical landscape per DNA. The preview commits blocks that intersect the square and crops their plates, buildings, and road meshes at its edges. A solid skirt follows the terrain profile. The orthographic camera fits the built skyline in a 260 px canvas at up to 2× device pixel ratio. The card back has Replay and a close button. Growth retains five stages, with pedestrians, cars, and boats using eligible routes after completion. Card fronts use 256 × 256 rasters with finer parcel lines, footprint shadows, and planted courts. A preview-specific lot zone puts Fez into its residential riad rules and pairs Singapore's residential sky gardens with commercial towers. These settings belong to the card previews.
- **Seed and settings** — Seed 6202, origin cell (9, 9), 280 m section, default orbit at a pitch of −0.77 radians. Venice yaw −0.22 and Manhattan yaw −0.32. The screenshot viewport is 1600 × 1000 at device pixel ratio 2.
- **Entry points and results** — `node scripts/verify-reboot-01.mjs` 27/27, `node scripts/verify-reboot-01-g2.mjs` 8/8, and `node scripts/verify-reboot-01-m1.mjs` 8/8. [Chrome capture](../../scripts/capture-reboot-01-q1.mjs) used `channel: 'chrome'` and a temporary Vite server on port 4494. It verified 12 distinct prints and 12 chunks, with committed geometry or open water at every tile edge. Venice and Manhattan went through all five stages, and Venice Replay repeated them. The card backs had zero terrain buttons, and Chrome reported zero console, page, or WebGL errors. The keyboard flip and reduced motion also passed at 390 px viewport width.
- **Screenshots** — REBOOT-01-ROUND16, seed 6202, complete stage.
  - ![Venice's lagoon section, canal bridges, campanile, and adjacent card prints](../assets/screenshots/procedural-mini-world/reboot-01-q1-venice-full-chunk.png)
  - ![Manhattan's avenue section, skyscrapers, rooftop tanks, and pocket park](../assets/screenshots/procedural-mini-world/reboot-01-q1-manhattan-full-chunk.png)
- **Verified limits** — Venice and Manhattan received screenshot review. The other ten cities received automated Chrome checks for edge coverage and WebGL errors. Their landmark placement and framing are pending visual review.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 16.


### REBOOT-01-ROUND17 — Whole-block and clean M×N lattice prototype chunks

- **Date, stage, and question** — 2026-11-26, Round 17 (Step R1). Can every live card show a complete urban sample with zero sliced buildings, block plates, or bridges?
- **Reused code** — The 40 m lattice, City DNA network spans, `World.commitBlock`, the shared block and street meshes, growth materials, and the G2 agent simulation.
- **Working-tree changes** — The six grid cards use orthogonal rectangles on their primary and secondary street lines. They commit only whole planned blocks inside the rectangle and retain all planned roads and alleys of those cells. The outer road centerlines form the exact slab edges. Only pavement and street furniture use the grid edge trim. The other six cards grow a connected group of up to 12 complete blocks through shared cell edges and complete bridge runs. The slab encloses the full urban mesh with an 8 m margin before rounding outward to whole metres.
- **Seed and settings** — Showcase seed 6202, origin cell (9, 9), default pitch −0.77 radians, viewport 1600 × 1000 at device pixel ratio 2.
- **Verification** — `node scripts/verify-reboot-01.mjs` 27/27, `node scripts/verify-reboot-01-g2.mjs` 8/8, and `node scripts/verify-reboot-01-m1.mjs` 8/8. [Round 17 verifier](../../scripts/capture-reboot-01-r1.mjs) matched parts, plates, footprints, and mesh vertices against the source generator for all 12 DNAs on seeds 6201–6204. It verified six exact road-bounded rectangles per seed, connected clusters, and complete bridge runs. Seed 6202 produced 1,353 intact building parts.
- **Chrome results** — Vite on temporary port 4495, closed after capture. All 12 cards rendered with zero page, console, or WebGL errors. Manhattan and Venice passed the five stages in about 2.9 s each at 2× canvas resolution. Venice Replay repeated all five stages. Active cars and boats were observed. The close button restored focus, and keyboard flip, reduced motion, and card overflow checks passed at 390 px.
- **Screenshots** — REBOOT-01-ROUND17, seed 6202, complete stage.
  - Manhattan, 6 × 6 cells and a 240 × 240 m slab, 3 complete blocks including the park, 40 building parts, yaw −0.32 radians.
    ![Manhattan whole-block lattice prototype](../assets/screenshots/procedural-mini-world/reboot-01-r1-manhattan-whole-grid.png)
  - Venice, 310 × 314 m slab, 12 complete blocks, 129 building parts, 27 canal segments and 2 bridge segments, with a campo and campanile, yaw −0.22 radians.
    ![Venice whole-block canal prototype](../assets/screenshots/procedural-mini-world/reboot-01-r1-venice-whole-blocks.png)
- **Limits** — At seed 6202, the Chicago window lies south of the river to keep all four perimeter roads continuous and preserve bridge geometry. Paris fits four complete blocks because its larger planned blocks reach the cluster span limit. Visual framing beyond the Manhattan and Venice captures and touch orbit are pending verification.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 17.

### REBOOT-01-ROUND18 — Real-time directional sun shadows, warm/cool lighting, and ink-outlined card covers

- **Date, stage, and question** — 2026-11-26, Round 18 (Step S1). Can directional shadows and illustrated covers make urban form easier to read in the live world and whole-block previews?
- **Reused code** — The Three.js scene, shared construction shaders, complete-block preview, and the 12 city-specific card layouts.
- **Working-tree changes** — `render.js`, `chunkPreview.js`, `main.js`, and `style.css`. The main and shared preview renderers use PCF soft shadows. Building depth and color passes share the same staged extrusion. Buildings and the larger scatter meshes cast shadows, and roads, plates, and terrain receive them. Warm sun and cool skylight distinguish lit and shaded surfaces. Walls pick up contact darkening at the ground and under the eaves. Rivers and canals show a fine bank line and animated ripples, with a still surface under reduced motion. The 256 × 256 covers use inked roof outlines and ridges, clustered trees, layered banks, and field hatching.
- **Seed and settings** — Seed 6202. Founded Chicago at cell (6, 6), Venice at (3, 6), and Kyoto at (9, 9) through the placement UI. The sun points toward its target from direction `(-0.58, 0.68, 0.45)`. The world renderer uses a 2048 × 2048 map with ±2400 m in World and ±650 m in City and Explore. The preview uses a 1024 × 1024 map with ±220 m. Both use a bias of −0.0005 and a normal bias of 0.04.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8. All five values returned by `World.signatures()` matched the pre-change run on seeds 6202, 6203, and 6204.
- **Chrome results** — Playwright ran Chrome against temporary Vite port 4496. World, City, Explore, and all 12 live previews rendered with zero console or shader warnings or errors and zero WebGL errors. The 12 cover rasters were distinct at 256 × 256. With the City camera fixed, switching off shadow intensity brightened 118,067 pixels by more than 12 red-channel levels in a 1060 × 590 sample. Card overflow checks passed at widths 1600, 1440, 1024, 768, and 390 px. The founded Venice card opened with Shift+Enter at 390 px under reduced motion. The browser and temporary server closed after the run.
- **Screenshots** — REBOOT-01-ROUND18, seed 6202, Chrome viewport 1600 × 1000.
  - City View over Chicago and Venice, target (1276, 1677) m, yaw 0.33 radians, pitch −0.83 radians, distance 1000 m. Shadows fall across buildings, streets, and the wooded gap.
    ![Chicago towers, Venice gabled roofs, and trees casting directional shadows in City View](../assets/screenshots/procedural-mini-world/reboot-01-s1-shadows-city-view.png)
  - Venice complete preview, 310 × 314 m, 12 whole blocks, 129 gabled building parts, yaw −0.22 radians and pitch −0.77 radians. Manhattan and Chicago card covers sit above it.
    ![Ink-outlined city card covers and the completed Venice canal block preview](../assets/screenshots/procedural-mini-world/reboot-01-s1-card-covers-and-chunk.png)
- **Limits** — Captures were reviewed on Chrome with an RTX 4060 Laptop GPU. Performance on other devices and touch orbit remain pending verification.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 18.


### REBOOT-01-ROUND19 — Real-world warm gouache postcard cartoon card covers

- **Date, stage, and question** — 2026-11-26, Round 19 (Track T: Steps T1–T2). Can replacing procedural card-front maps with cohesive real-world warm gouache travel postcard illustrations make the 12 cities immediately recognizable while keeping the 3D prototype chunk on the flipped card back?
- **Reused code** — `experiments/reboot-01/main.js` (`renderCards`, `cardPrint`, `flipCard`, `ChunkPreview`), `style.css`, and the intact 3D world/chunk pipeline.
- **Working-tree changes** —
  - Generated 10 full-bleed 1:1 warm gouache & fine-ink travel postcard PNGs (`512×512`) in `experiments/reboot-01/assets/cards/`: `manhattan.png`, `chicago.png`, `venice.png`, `amsterdam.png`, `paris.png`, `barcelona.png`, `lisbon.png`, `santorini.png`, `tokyo.png`, `kyoto.png`.
  - Updated `experiments/reboot-01/main.js` (`CARD_ILLUSTRATIONS`, `cardCover(city)`, `renderCards()`) to render `./assets/cards/<id>.png` with `draggable="false"` and an `error` fallback to `cardPrint(city)` (used directly for `fez` and `singapore`).
  - Updated `experiments/reboot-01/style.css` so `.card-front img` shares `aspect-ratio: 1; object-fit: cover; border-radius: 4px;` and `.card.used .card-front img` dims cleanly (`opacity: .62; filter: saturate(.55)`).
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Chrome results** — Playwright (`channel: 'chrome'`) against temporary Vite port `4497` (closed after capture) verified all 10 `<img>` covers loaded (`count: 10, loaded: 10`), 2 fallback canvases (`fez`, `singapore`), double-click flip on `paris` mounting the live WebGL chunk (`gl: { error: 0, lost: false }`, 4 blocks, 143 mansard parts), and `0` console or page errors.
- **Screenshots** — REBOOT-01-ROUND19, seed 6202, Chrome viewport 1440 × 900.
  - ![Warm gouache postcard city card covers and 3D world](../assets/screenshots/procedural-mini-world/reboot-01-t2-gouache-cards-and-world.png)
- **Open issues / limits** — `fez` and `singapore` hit the `image-generator` model's 5-hour quota limit (`RESOURCE_EXHAUSTED`, HTTP 429) and currently retain the cartographic fallback until quota resets.
- **Review status** — Pending review.
- **Next single task** — Generate `fez.png` and `singapore.png` once `image-generator` quota resets and add them to `CARD_ILLUSTRATIONS`.

### REBOOT-01-ROUND20 — High-contrast survey sheet, lat/lon neatline frame, and compass HUD

- **Date, stage, and question** — 2026-11-26, Round 20 (Track U). Can high-contrast figure-ground separation, a 3D world-space latitude/longitude neatline frame, and a dynamic compass/scale HUD make the initial unknown-world map immediately legible?
- **Reused code** — `experiments/reboot-01/render.js` (`Scene3D`, `MAT.terrain`), `index.html`, `style.css`, `main.js`.
- **Working-tree changes** —
  - `experiments/reboot-01/render.js`: updated `SLATE` to warm survey vellum (`#ece9e0`) and `SKY` to muted drafting slate (`#b2bac3`), strengthened `256 m` terrain grid lines (`0.58`), added `buildCartoFrame()` with drop-shadow and paper-margin rings (`depthWrite: false`, layered draw order), alternating black/ivory USGS neatline bars, `A–R` / `01–18` indices, and `12°00'E–12°18'E` / `45°18'N–45°00'N` degree ticks; raised initial World camera distance to `7000`.
  - `experiments/reboot-01/index.html` & `style.css`: updated `--fog` / `theme-color` to `#b2bac3` and added bottom-right `#cartoHud` (`#compassSvg`, `#compassDial`, `#scaleBar`, `#scaleLabel`, `#coordOut`).
  - `experiments/reboot-01/main.js`: updated `newWorld` distance to `7000`, added per-frame `cartoHud()` rotation/scale updates, and live pointer coordinate readout on `#view`.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Chrome results** — Headless Chrome on seed 6202 verified zero console errors, camera distance `7000`, scale bar `500 m`, live coordinate readout `GRID L9 · 45°09'N 12°11'E`, and crisp framing of the 18×18 sheet.
- **Screenshots** — REBOOT-01-ROUND20, seed 6202, initial World View.
  - ![High-contrast 18x18 survey sheet, lat/lon neatline frame, and compass HUD](../assets/screenshots/procedural-mini-world/reboot-01-carto-frame-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 20.

### REBOOT-01-ROUND21 — Santorini cliff-rim clamping and minimalist cartographic card covers

- **Date, stage, and question** — 2026-11-26, Round 21 (Track V). Can clamping Santorini's prototype cluster to the caldera rim plateau eliminate cliff-edge road/plate tearing, while returning card fronts to minimalist cartographic diagrams that match the world's spatial DNA?
- **Reused code** — `experiments/reboot-01/chunkPreview.js` (`canonicalTerrain`, `selectCluster`), `main.js` (`cardPrint`, `renderCards`), `style.css`.
- **Working-tree changes** —
  - `experiments/reboot-01/chunkPreview.js`: eased Santorini's caldera cliff (`1.6 + 32·smoothstep(w, 0, 32) + 12·smoothstep(w, 36, 180)`) and filtered Santorini `selectCluster` blocks (`wetAt >= 28` at all corner nodes) and edges (`wetAt >= 24` at both endpoints), preventing any road, plate, or building from plunging off the cliff into the sea.
  - `experiments/reboot-01/main.js` & `style.css`: removed `CARD_ILLUSTRATIONS` / `cardCover` so all 12 cards render clean, ink-outlined `cardPrint(city)` cartographic plans (`<canvas>`), with `.card.used .card-front canvas` dimmed cleanly.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Browser results** — Headless Edge on temporary Vite port `5291` (closed after capture), seed `6202`, verified all 12 `<canvas>` covers (`0` `<img>`), Santorini preview completed with `12` intact plateau blocks, `0` console errors, and `0` WebGL errors.
- **Screenshots** — REBOOT-01-ROUND21, seed 6202, Santorini card flipped.
  - ![Santorini caldera rim plateau chunk and minimalist cartographic card covers](../assets/screenshots/procedural-mini-world/reboot-01-santorini-clean-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 21.

### REBOOT-01-ROUND22 — Minimalist architectural postcard covers for all 12 city cards

- **Date, stage, and question** — 2026-11-27, Round 22 (Track W). Can a clean Ligne-Claire / flat-ink architectural postcard style make all 12 city cards immediately recognizable without the visual clutter of busy street scenes?
- **Reused code** — `experiments/reboot-01/main.js` (`cardPrint`, `renderCards`) and the 12-city registry.
- **Working-tree changes** —
  - Created `experiments/reboot-01/cardArt.js` (`drawMinimalCityCard(cv, city)`): renders crisp, minimalist architectural landmark silhouettes in a muted warm/slate palette with fine `#22252b` ink outlines for all 12 cities (`manhattan`, `chicago`, `venice`, `amsterdam`, `paris`, `barcelona`, `lisbon`, `santorini`, `tokyo`, `kyoto`, `fez`, `singapore`).
  - Updated `experiments/reboot-01/main.js` so `cardPrint(city)` calls `drawMinimalCityCard(print, city)`.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Browser results** — Headless Edge on temporary Vite port `4498` (closed after capture), seed `6202`, verified all `12` `<canvas>` covers rendered with `0` console or page errors.
- **Screenshots** — REBOOT-01-ROUND22, seed 6202, initial World View.
  - ![Minimalist architectural postcard covers for Manhattan, Chicago, Venice, and Amsterdam](../assets/screenshots/procedural-mini-world/reboot-01-minimal-cards-after.png)
  - ![Minimalist architectural postcard covers for Paris, Barcelona, Lisbon, and Santorini](../assets/screenshots/procedural-mini-world/reboot-01-minimal-cards-scroll-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 22.

### REBOOT-01-ROUND23 — Iconic 3D chunk landmarks, Fez souk road/flora fix, and legible chunk agents

- **Date, stage, and question** — 2026-11-27, Round 23 (Track X). Can adding one recognizable 3D landmark per city, promoting Fez's central souk street & plaza greenery, and scaling/pre-stepping chunk agents make every 3D card-back prototype lively and immediately identifiable?
- **Reused code** — `experiments/reboot-01/chunkPreview.js` (`CANONICAL`, `buildChunk`, `ChunkPreview`, `AgentSystem`).
- **Working-tree changes** —
  - `experiments/reboot-01/chunkPreview.js`:
    - Increased agent `InstancedMesh` capacity (`24`) and limits (`[16, 8, 4]`), scaled agents (`1.8x` pedestrian, `1.45x` vehicle/boat) for 260px diorama legibility, and pre-stepped `traffic.step(0.05)` 40 times in `replay()`.
    - Gave `fez` a central `campo` souk plaza, promoted 4 connected `calle` edges to `C.COLLECTOR` (`souk: 4`) so vehicles and pedestrians circulate visibly, and added plaza greenery for `fez` / `venice` (`plazaTrees: 10` in Venice).
    - Added one shadow-casting iconic 3D architectural landmark per city (`landmarkGroup`, shown from Stage 3 `Buildings & Flora` onward and included in `fit()`): Art Deco setback tower (`manhattan`), twin-antenna dark tower & Cloud Gate (`chicago`), St. Mark's Campanile (`venice`), Westerkerk bell tower (`amsterdam`), Eiffel lattice tower (`paris`), Sagrada Familia 4-spire basilica (`barcelona`), Santa Justa/Monumental arch tower (`lisbon`), twin cobalt-blue domed church (`santorini`), Tokyo Tower (`tokyo`), 5-tier wooden pagoda (`kyoto`), Moorish minaret & cobalt horseshoe gate (`fez`), and Marina Bay Sands 3-tower SkyPark (`singapore`).
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Browser results** — Headless Edge on temporary Vite port `4499` (closed after capture), seed `6202`, verified `fez` (`agents: [16, 3, 0]`, `souk: 4`, `trees: 23`, Moorish minaret & horseshoe gate), `manhattan` (`agents: [10, 4, 0]`, `trees: 58`, Art Deco setback tower), `venice` (`trees: 11`, Campanile), and `0` console or WebGL errors.
- **Screenshots** — REBOOT-01-ROUND23, seed 6202, Complete stage.
  - ![Fez prototype chunk with Moorish minaret, cobalt horseshoe gate, souk road, and active agents](../assets/screenshots/procedural-mini-world/reboot-01-fez-landmark-agents-after.png)
  - ![Manhattan prototype chunk with Art Deco setback tower, avenues, Central Park, and active agents](../assets/screenshots/procedural-mini-world/reboot-01-manhattan-landmark-agents-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 23.

### REBOOT-01-ROUND24 — 3-state card flip, richer urban flora, and clickable plant/city inspector

- **Date, stage, and question** — 2026-11-27, Round 24 (Track Y). Can adding a single-click 2D plan + DNA spec face, boosting urban sidewalk/courtyard planting, and making every 3D plant and city label clickable with debug & code traces turn the prototype into an inspectable urban lab?
- **Reused code** — `experiments/reboot-01/core/blockGeometry.js`, `worker.js`, `main.js`, `index.html`, `style.css`, `drawCardArt`, `ChunkPreview`.
- **Working-tree changes** —
  - `experiments/reboot-01/core/blockGeometry.js` & `worker.js`: increased `PLANTING` `yardRate` across styles (`grid-parks` `0.48`, `riverwalks` `0.52`, `quays-and-campi` `0.26`, `tree-lined-quays` / `boulevard-trees` `0.58`, `pocket-parks` `0.78`, `terraced-squares` `0.80`, `stone-terraces` `0.72`), enabled `C.AVENUE` and `C.STREET` sidewalk trees across additional styles while keeping all clearance checks intact, and forwarded `trees: b.geo.trees` in `worker.js`.
  - `experiments/reboot-01/main.js` & `style.css`: implemented 3-state card interaction (Front cover · Single-click `mode: 'plan'` with `drawCardArt` 2D plan + `getCityDNA` spatial specs + `3D Chunk →` · Double-click `mode: 'chunk'` 3D growth) and added a separate `Locate` button (`.card-fly`) on founded cards.
  - `experiments/reboot-01/index.html`, `style.css`, `main.js`: added floating `#inspector` panel, clickable `.olabel` city labels (City Inspector mode), and 3D world click-picking for both urban trees (`S.urbanTrees`) and Class 06 scatter (`G2.scatter.sites`) with clickable plant tag drawer, debug metrics, and code rule trace (`window.__reboot.inspectPlantAt`, `window.__reboot.inspectCity`).
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Screenshots** — REBOOT-01-ROUND24, seed 6202.
  - ![Single-click Manhattan 2D plan and City DNA spatial specs](../assets/screenshots/procedural-mini-world/reboot-01-plan-flip-after.png)
  - ![Manhattan City View with richer urban trees and clickable Plant Debug & Code Inspector](../assets/screenshots/procedural-mini-world/reboot-01-plant-inspector-after.png)
- **Review status** — Pending review.
- **Next single task** — Once `image-generator` quota resets (~03:55), optionally regenerate minimalist hand-drawn postcard covers for the 12 card fronts.

### REBOOT-01-ROUND25 — Urban-fabric landmark integration (replacing building footprints instead of park lawns)

- **Date, stage, and question** — 2026-11-27, Round 25 (Track Z). Should city landmarks sit inside their authentic urban block fabric—surrounded by neighboring buildings, podiums, and streets—rather than standing isolated in green parks?
- **Reused code** — `experiments/reboot-01/chunkPreview.js` (`planLandmark`, `landmarkBlockGeo`, `LANDMARKS`).
- **Working-tree changes** —
  - `experiments/reboot-01/chunkPreview.js`: added `URBAN_LANDMARKS` (`manhattan`, `chicago`, `barcelona`, `tokyo`, `lisbon`, `singapore`, `amsterdam`, `santorini`). For these cities, `planLandmark` selects the tallest/largest building footprint on an `urban` block (`block 7493` in Manhattan & Chicago) and `landmarkBlockGeo` removes only the overlapping building part (`lm.r * 0.85`), leaving Central Park and pocket parks as pure green space while the landmark rises organically out of the surrounding city blocks. Civic/temple landmarks (`venice`, `paris`, `kyoto`, `fez`) remain on their piazzas/gardens.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8 (`5,291` urban trees on seed 6202 with `treeHits: 0`).
- **Screenshots** — REBOOT-01-ROUND25, seed 6202, Complete stage.
  - ![Manhattan Empire State setback tower integrated into Midtown urban block beside pure green Central Park](../assets/screenshots/procedural-mini-world/reboot-01-manhattan-urban-landmark-after.png)
  - ![Chicago Willis bundled-tube tower integrated into Loop urban block](../assets/screenshots/procedural-mini-world/reboot-01-chicago-urban-landmark-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 25.

### REBOOT-01-ROUND26 — Connected-waterway 2D satellite plans, drafting-print covers, and UI polish

- **Date, stage, and question** — 2026-11-27, Round 26 (Track AA). Can connecting all waterways edge-to-edge in `drawCardArt`, refining `cardArt.js` into topographic architectural drafting prints, and polishing the frosted-paper HUD panels elevate the in-game interface?
- **Reused code** — `experiments/reboot-01/main.js` (`drawCardArt`, `cardPlanBack`), `cardArt.js`, `style.css`.
- **Working-tree changes** —
  - `experiments/reboot-01/main.js`: upgraded `venice`, `amsterdam`, `chicago`, and `paris` in `drawCardArt` so all rivers, canals, and *rii* connect continuously to the sea/lagoon/harbor with bridges, and rendered `cardPlanBack` at `512×512`.
  - `experiments/reboot-01/cardArt.js`: replaced bright cartoon sky/sun fills with warm survey-vellum gradients and subtle topographic contour arcs (`#ded7c8` / `#c9c1b0`).
  - `experiments/reboot-01/style.css`: added frosted-paper `backdrop-filter` surfaces, `10px` card radii, elevated hover states, refined section dividers, pill `#worldLabel`, and live status dot in `footer`.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Screenshots** — REBOOT-01-ROUND26, seed 6202.
  - ![Polished frosted-paper HUD and topographic architectural card covers](../assets/screenshots/procedural-mini-world/reboot-01-ui-polish-after.png)
  - ![Venice 2D plan with Grand Canal and branching rii connected cleanly to the lagoon](../assets/screenshots/procedural-mini-world/reboot-01-venice-plan-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 26.

### REBOOT-01-ROUND27 — Gouache cover restoration, iconified top toolbar, founding guide overlay & HUD refactor

- **Date, stage, and question** — 2026-11-27, Round 27 (Track AB). Can restoring the warm gouache card covers, adding crisp architectural SVG icons to the top toolbar, adding a step-by-step founding guide banner, and collapsing telemetry into an expandable drawer elevate the in-game HUD?
- **Reused code** — `experiments/reboot-01/assets/cards/*.png` (`10` warm gouache covers), `main.js`, `index.html`, `style.css`.
- **Working-tree changes** —
  - `experiments/reboot-01/main.js` & `style.css`: restored `CARD_ILLUSTRATIONS` + `cardCover(city)` (`10/10` PNG covers + `drawCardArt` fallback for `fez`/`singapore`), added `updateGuide()` and `#guideClose` to drive the 3-step founding guide.
  - `experiments/reboot-01/index.html` & `style.css`: added `14×14` inline SVG icons to every top-bar button (`World`, `City`, `Explore`, `New world`, `Random`, `Zones`, `Agents · on`, `Debug Flow`, `Export`), grouped utility toggles in `.tool-cluster`, added top-center `#guideBar`, wrapped `#stats`/`#probe`/`#log` in collapsible `<details id="telemetryBox">`, and styled `<kbd>` hints in `footer`.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Browser results** — Headless Edge on temporary Vite port `4503` (closed after capture), seed `6202`, verified `10/10` PNG covers loaded, `guideStep: "Step 1/3"`, `guideVisible: true`, and `0` console/page errors.
- **Screenshots** — REBOOT-01-ROUND27, seed 6202, initial World View.
  - ![Iconified top toolbar, 3-step founding guide bar, gouache card covers, and refactored HUD](../assets/screenshots/procedural-mini-world/reboot-01-hud-refactor-after.png)
- **Review status** — Pending review.
- **Next single task** — Continue with remaining HUD/UX polish or regenerate `fez.png` & `singapore.png` once `image-generator` quota resets (~03:55).

### REBOOT-01-ROUND28 — Codex TasteCode UI/UX layout optimization

- **Date, stage, and question** — 2026-11-27, Round 28 (Track AC). Can applying TasteCode UI/UX principles via Codex eliminate `#guideBar` truncation/neatline overlap, balance the left drawer and right HUD proportions at `1440×900` and `1280×720`, and polish the overall spatial hierarchy?
- **Reused code** — `experiments/reboot-01/index.html`, `style.css`, `main.js`.
- **Working-tree changes** —
  - `experiments/reboot-01/index.html`, `style.css`, `main.js` (via Codex): relocated `#guideBar` to the bottom-center clear of the map neatline with extra bottom camera margin (`~21 px` at `1440×900`, `~16 px` at `1280×720`), refined left drawer card spacing and `Macro-Control` range/directive controls, and unified `#miniBox`, `#inspector`, and `#cartoHud` glassmorphic/paper surface hierarchy with zero overlaps across `1440×900`, `1280×720`, and `390×844` (reduced motion).
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8. Headless Edge verified `0` console/page/WebGL errors and zero HUD overlaps across `1440×900`, `1280×720`, and `390×844`.
- **Screenshots** — REBOOT-01-ROUND28, seed 6202, initial World View.
  - ![Codex TasteCode UI/UX layout with non-overlapping bottom guide bar, balanced card deck, and unified HUD](../assets/screenshots/procedural-mini-world/reboot-01-tastecode-ui-after.png)
- **Review status** — Pending review.
- **Next single task** — Address remaining game completeness items (goal/progression loop, undo/demolish, save slots, audio, and 2 remaining AI card covers `fez` & `singapore`).


### REBOOT-01-TASTECODE — Gallery layout and clear map margins

- Date / Stage / Single question: 2026-11-27 / REBOOT-01 playable prototype / Can the city library, command bar, and map HUD remain readable and clear of the coordinate labels at both desktop sizes?
- Reused files or functions: Existing city card illustrations and flip faces, Vite entry, founding guide, HUD, inspector, and Edge capture flow.
- Changed files + commit or working-tree state: `experiments/reboot-01/index.html`, `style.css`, and `main.js` in the working tree. The desktop map reserves a 58 px strip for the guide. The navigator, optional legends, inspector, and compass share a right-hand column.
- Seed / City DNA / key parameters: Seed 6202, 18×18 board, initial World View with no founded cities for the capture. Interaction checks used Manhattan, the Core Intensify directive, and skyline density 1.1×.
- Entry point + verification method: Headless Edge at `/experiments/reboot-01/index.html?seed=6202` on temporary Vite port 4517. Checked rendered bounds, static IDs and attributes, controls, and WebGL. Closed the browser and server and confirmed the port stopped responding.
- Result + checked data: `verify-reboot-01.mjs` passed 27/27, `verify-reboot-01-g2.mjs` passed 8/8, and `verify-reboot-01-m1.mjs` passed 8/8. At 1440×900 and 1280×720, the toolbar fit on one row and visible HUD panels had zero overlaps, including with both legends and the expanded plant inspector. The initial guide cleared the map frame by 20.8 px and 16.3 px, respectively. Edge reported zero console, page, and WebGL errors.
- Screenshots: REBOOT-01-TASTECODE, seed 6202, 1440×900, initial World View, Balanced directive, skyline density 1.0×.
  - ![City library, map, and bottom founding guide in Headless Edge](../assets/screenshots/procedural-mini-world/reboot-01-tastecode-ui-after.png)
- Confirmed: All 12 cards were available and all 10 gouache images loaded. Checked cover, plan, and chunk transitions, drag-to-preview, founding, Grow Wave, Locate, clicking a city label and a tree, expanding plant details, and guide visibility when entering and leaving Explore. At 390×844 the guide remained readable and the card flip respected reduced motion.
- Open issues: None in the tested states.
- Review status: Pending review.
- Next single task: Human review of the updated REBOOT-01 interface.

### REBOOT-01-ROUND29 — Persistent translucent Growth & Research Debug Layer (`debugOverlay.js`)

- **Date, stage, and question** — 2026-11-27, Round 29 (Track AD). Can a persistent, modular translucent debug & research trace overlay let players linger during city generation to watch the 5-stage code pipeline, per-commit spatial reasoning, and research grammar?
- **Reused code** — `experiments/reboot-01/main.js`, `index.html`, `style.css`.
- **Working-tree changes** —
  - Created `experiments/reboot-01/debugOverlay.js` (`createDebugOverlay`): provides a 3-tab translucent overlay (`Growth` 5-stage live pipeline + per-commit `FOUND`/`WAVE`/`GROW` reasoning cards + live frontier probe; `Code` live execution call chain & counts; `Research` Class 06/08/09/10/G1/N1 rules).
  - Updated `experiments/reboot-01/index.html`, `style.css`, and `main.js`: added `#traceBtn` (`Growth Trace`) in `.tool-cluster`, `#debugLayer` inside `.map-hud`, auto-opened on city founding (`recordFound` / `recordDevelop`), and ticked live during `loop()`.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Browser results** — Headless Edge on temporary Vite port `4505` (closed after capture), seed `6202`, founded Manhattan via drag + double-click + `Grow Wave (+8)`, verified `traceVisible: true` and `0` console/page/WebGL errors.
- **Screenshots** — REBOOT-01-ROUND29, seed 6202, Manhattan founded + Wave committed.
  - ![Translucent Growth & Research Debug Layer showing 5-stage pipeline and live commit trace](../assets/screenshots/procedural-mini-world/reboot-01-debug-layer-after.png)
- **Review status** — Pending review.
- **Next single task** — Continue with game loop / AI Q&A / anime cover refinement once `image-generator` quota resets.

### REBOOT-01-ROUND30 — Completing all 12 anime/gouache card covers (Fez & Singapore)

- **Date, stage, and question** — 2026-11-30, Round 30 (Track T completion). Can generating serene, clutter-free anime/gouache postcard illustrations for `fez` and `singapore` complete the 12-city card deck?
- **Working-tree changes** —
  - Saved `512×512` PNG covers `experiments/reboot-01/assets/cards/fez.png` (Bab Bou Jeloud turquoise horseshoe arch, ochre medina walls, minaret, date palms) and `experiments/reboot-01/assets/cards/singapore.png` (Marina Bay Sands reflection, Supertrees, quiet promenade).
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8. Headless Edge on temporary Vite port `4506` (closed after capture) verified `imgCheck: { count: 12, loaded: 12 }` and `0` console/page/WebGL errors.
- **Screenshots** — REBOOT-01-ROUND30, seed 6202, bottom of card deck.
  - ![All 12 city card covers completed including Fez and Singapore](../assets/screenshots/procedural-mini-world/reboot-01-12cards-complete-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of the complete 12-card deck.

### REBOOT-01-ROUND31 — Game loop completeness: World Harmony Score, Auto-Save/Resume & Web Audio (`gameLoop.js`)

- **Date, stage, and question** — 2026-11-30, Round 31 (Track AE). Can adding a spatial harmony & architect-rank score pill, deterministic `localStorage` auto-save/resume, and gentle toggleable Web Audio feedback complete the core playable game loop?
- **Reused code** — `experiments/reboot-01/worker.js` (`init` `events` replay), `main.js`, `index.html`, `style.css`.
- **Working-tree changes** —
  - Created `experiments/reboot-01/gameLoop.js`: `computeWorldScore(S)` (scoring cities, blocks, bridges, DNA crossovers, urban trees, and parks across 5 ranks from `Surveyor` to `City of Cities`), `saveWorldState` / `loadSavedWorld` / `clearSavedWorld` (`localStorage`), and `createSoundEngine` (lazy Web Audio API chimes for flip, found, develop, inspect).
  - Updated `experiments/reboot-01/index.html`, `style.css`, and `main.js`: added `#scorePill`, `#resumeBtn`, and `#soundBtn` in `header`, auto-saved on every commit, and wired `newWorld(seed, events)` replay for deterministic one-click resume.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8.
- **Browser results** — Headless Edge on temporary Vite port `4507` (closed after capture), seed `6202`: founded Manhattan + Wave (`hash: cf32bf4d`, `404 pts · Town Planner`), reloaded page, clicked `Resume`, verified exact `hashMatch: true`, `404 pts · Town Planner`, and `0` console/page/WebGL errors.
- **Screenshots** — REBOOT-01-ROUND31, seed 6202, resumed Manhattan world.
  - ![Resumed Manhattan world with World Harmony Score pill, Resume button, Sound toggle, and Growth Trace](../assets/screenshots/procedural-mini-world/reboot-01-gameloop-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 31; next optional steps are Undo/Demolish and AI Guide Q&A.

### REBOOT-01-ROUND32 — Oil-painting card grading, 60%-screen Card Showcase Modal & Road-Network Intros

- **Date, stage, and question** — 2026-11-30, Round 32 (Track AF). Can muting card cover saturation to an oil-painting harmony and expanding single/double-click card inspection into a centered 60%-screen modal with curated road-network introductions elevate readability and typographic balance?
- **Working-tree changes** —
  - Created `experiments/reboot-01/cityStories.js` (`NETWORK_INTRO` with subtitle, spatial narrative, and 3 key street/canal traits for all 12 cities).
  - Updated `experiments/reboot-01/index.html`, `style.css`, and `main.js`: muted `.card-front img` (`saturate(0.72) contrast(0.94) sepia(0.12)`), added `#cardModal` (`min(62vw, 880px) × min(64vh, 600px)`), wired `2D Plan | 3D Chunk` mode toggle, `NETWORK_INTRO`, and `CITY DNA SPATIAL SPECS`.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8. Headless Edge verified `880×576` modal on `1440×900` for both Venice 2D Plan and Manhattan 3D Chunk (`0` errors).
- **Screenshots** — REBOOT-01-ROUND32, seed 6202.
  - ![60%-screen Venice 2D Plan modal with road-network intro and DNA specs](../assets/screenshots/procedural-mini-world/reboot-01-modal-plan-after.png)
  - ![60%-screen Manhattan 3D Chunk modal with road-network intro and DNA specs](../assets/screenshots/procedural-mini-world/reboot-01-modal-chunk-after.png)
- **Review status** — Pending review.

### REBOOT-01-ROUND33 — Island Emergence, Fill Island, Archive & Archipelago World Atlas (`islandArchive.js`)

- **Date, stage, and question** — 2026-11-30, Round 33 (Track AG). Can reframing each 18×18 grid as an emerging ocean island with one-click Fill Island, Archive & Next, and a zoomed-out Archipelago World Atlas turn isolated sessions into a persistent multi-island collection?
- **Working-tree changes** —
  - Created `experiments/reboot-01/islandArchive.js` (`loadArchive`, `saveArchive`, `archiveCurrentIsland`, `renderAtlasGrid`).
  - Updated `experiments/reboot-01/render.js`, `index.html`, `style.css`, and `main.js`: sea-chart backdrop (`#9fb3c1`), `#stage.emerging` emergence animation, `#fillIslandBtn`, `#archiveBtn` (`Archive & Next`), `#atlasBtn` (`Atlas (N)`), and `#atlasModal` displaying archived islands with minimap thumbnails, founded cities, scores, and `Revisit` replay.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8. Headless Edge on temporary Vite port `4509` (closed after capture) founded Manhattan on Island #1, archived it (`Atlas (1)`), founded Venice on Island #2, and opened the World Atlas (`atlasCount: 2`, `0` errors).
- **Screenshots** — REBOOT-01-ROUND33, seed 6202 + next island.
  - ![Archipelago World Atlas showing Archived Island #1 (Manhattan) and Current Island #2 (Venice)](../assets/screenshots/procedural-mini-world/reboot-01-archipelago-atlas-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Rounds 32–33.

### REBOOT-01-ROUND34 — Open sea-chart frame: remove the neatline box, soften the 18x18 grid

- **Date, stage, and question** — 2026-11-30, Round 34. Does replacing the boxed USGS neatline frame with an open sea graticule and soft margin ticks restore the "island in an open sea" read while keeping the 18x18 founding grid legible?
- **Working-tree changes** —
  - `experiments/reboot-01/render.js` `buildCartoFrame()`: removed the drop-shadow ring, paper apron ring, alternating black/ivory neatline bar, corner blocks, and ink rules. Added a 256 m sea graticule over `[-4000, WORLD + 4000]` (`#7d94a4`, opacity `0.18`, below the water surface) and transparent margin strips with A–R / 01–18 labels, per-cell ticks, and degree ticks every 3 cells in `rgba(34, 37, 43, 0.42)`.
  - `MAT.terrain`: grid-line opacity `0.58` -> `0.24`; unsurveyed vellum (`SLATE`) blends 45% toward the sea tint within 512 m of the sheet edge. `SLATE` export (minimap) unchanged. `WORLD = 4608`, `GRID_N = 18` unchanged.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, `node scripts/verify-reboot-01-m1.mjs` passed 8/8. Headless Edge on temporary Vite port `4493` (closed after capture), seed `6202`, `1440x900`: `0` console/page errors, WebGL `getError() = 0`.
- **Screenshots** — REBOOT-01-ROUND34, seed 6202, no City DNA founded, default parameters.
  - ![Open sea-chart frame with faint graticule and soft 18x18 grid](../assets/screenshots/procedural-mini-world/reboot-01-soft-island-grid-after.png)
- **Review status** — Pending review.

### REBOOT-01-ROUND35 — 3D island rising from the sea, island-completion choice, and the Archipelago sea chart

- **Date, stage, and question** — 2026-11-30, Round 35. Can the unbuilt world read as a natural 3D island emerging from the sea, and can the archive turn each island into a visible part of one archipelago?
- **Working-tree changes** —
  - `experiments/reboot-01/render.js` `MAT.terrain`: opt-in island mode (`uIsland = 1` in `Scene3D` only; the card chunk preview keeps the old path). `uIslandRise` eases `0 -> 1` over 1.8 s after each `setTerrain(T, seed)` (`1` under `prefers-reduced-motion`), and vertices rise via `mix(-24.0, y, easeRise)` with a submerged sea tint. An organic coastline (rounded square edge distance plus seeded polar harmonics and along-coast ripples, 30..250 m in from the edge) sinks the outer ring into sea with shore foam. A 40 m guard keeps the interior `[256, WORLD - 256]` always land. The unbuilt island is muted coastal sand and meadow with 9x normal-only hillshade (heights span -3..12.5 m), 4 m contours, and a `0.24` 256 m survey grid. Surveyed ground (`aReveal`) sharpens into the full biome. New `buildSeaRing()` draws open sea outside the sheet. Initial World View is `-62 deg` at `6600 m`.
  - `main.js`, `index.html`, `style.css`, `islandArchive.js`: `#fillIslandBtn` reads `Convert All to City (DNA)` and `#archiveBtn` reads `Archive Island & Next`. `#atlasBtn` is an archipelago counter (`Archipelago · N isl · D/12 DNA`). `renderAtlasGrid` adds a summary header (islands, DNAs out of 12, total score, blocks and trees), a 12-city DNA badge strip, per-card contribution (`+pts · +new DNA`), and an SVG sea chart with dashed voyage routes between islands and trade routes between islands that share a DNA. The `#stage.emerging` CSS fade was removed.
  - New `scripts/capture-reboot-01-island-worldview.mjs`. `core/terrain.js` and `core/world.js` are unchanged.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, `node scripts/verify-reboot-01-m1.mjs` passed 8/8. Headless Edge on temporary Vite port `4511` (closed after capture), `1440x900`: `uIslandRise` 0.25 at load -> 1 after 2.2 s, pitch -62 deg. Three islands were archived with the real button and a fourth is current: 4 islands, 9/12 DNAs, 11,556 pts, 349 blocks and 4,535 trees, 3 voyage routes. `0` console/page errors, WebGL `getError() = 0`.
- **Screenshots** — REBOOT-01-ROUND35, default parameters (Balanced, density 1.0x).
  - Seed 6202, no City DNA founded, island emerged:
    ![3D island emerged from the sea with coastline, contours and survey grid](../assets/screenshots/procedural-mini-world/reboot-01-island-emerge-after.png)
  - Seeds 6202 (Manhattan, Venice), 6203 (Paris, Kyoto), 6204 (Tokyo, Amsterdam, Lisbon) archived, current 6205 (Barcelona, Singapore), 3 Grow Waves each:
    ![Archipelago World Atlas with summary metrics, DNA badges and connected island cards](../assets/screenshots/procedural-mini-world/reboot-01-archipelago-worldview-after.png)
- **Review status** — Pending review. The coastline can only vary inside the 256 m edge ring, so the island stays square-ish. The shoreline is shader-only, so `groundAt` and the minimap do not include it.
- **Next single task** — Human review of the island worldview read.

### REBOOT-01-ROUND36 — Straight top-down World View & irregular raised-plateau island

- **Date, stage, and question** — 2026-11-30, Round 36 (Track AJ). Can restoring the flat top-down World View (`pitch: -89.5°`) and shaping the unbuilt island as a genuinely irregular natural coastline with a simple raised plateau (+4.5 m, zero pre-baked hills/rivers) match the player's mental model before development begins?
- **Reused code** — `experiments/reboot-01/render.js`, `main.js`; `core/terrain.js` & `core/world.js` untouched.
- **Working-tree changes** —
  - `experiments/reboot-01/render.js` & `main.js`: restored `yaw: 0`, `pitch: -89.5 * DEG`, `dist: 7000` in `Scene3D`, `newWorld`, and `setView('world')`.
  - `experiments/reboot-01/render.js`: replaced the square-based island outline with a 6-harmonic seeded polar coastline SDF (`mean R = 2020 m`, `±460 m` bays/coves/headlands, clamped 90 m inside map bounds); unbuilt land is flattened to a simple `+4.5 m` raised plateau (`#e4dfd1`, `#d5ceb9` coastal rim, `0.22` faint 256 m survey grid, rising from `-18 m` via `uIslandRise`), transitioning smoothly to real `terrain.js` height & biomes once discovered.
- **Entry points and verification** — `node scripts/verify-reboot-01.mjs` passed 27/27, `node scripts/verify-reboot-01-g2.mjs` passed 8/8, and `node scripts/verify-reboot-01-m1.mjs` passed 8/8. Headless Edge (`scripts/capture-reboot-01-irregular-island.mjs`, temporary port 4517, closed afterwards, seed `6202`, `1440×900`) verified `pitch === -89.5 * DEG`, `yaw === 0`, `dist === 7000`, and `0` console/page/WebGL errors.
- **Screenshots** — REBOOT-01-ROUND36, seed 6202, initial World View.
  - ![Straight top-down World View with irregular natural coastline and raised plateau island](../assets/screenshots/procedural-mini-world/reboot-01-irregular-island-flat-after.png)
- **Review status** — Pending review.
- **Next single task** — Human review of Round 36.

### REBOOT-01-ROUND37 — One island coastline for rendering, founding, and growth

- **Date, stage, and question** — 2026-11-30, Round 37. Can one seeded island coastline drive both the drawn shore and the gameplay limits (founding >= 2 cells inland, growth stops at the shore) with no JS/GLSL drift?
- **Reused code** — `experiments/reboot-01/` (`core/terrain.js`, `core/world.js`, `render.js`, `main.js`); capture flow from `scripts/capture-reboot-01-irregular-island.mjs`.
- **Working-tree changes** —
  - `core/terrain.js`: new `islandSignedDist(seed, x, z)` (metres, + inside, 0 on shore, - sea). Polar coastline around the sheet centre, mean R 2140 m, six seeded harmonics (+/-360 m), smooth-min with the sheet edge minus 90 m. `buildTerrain` already stored `seed` on `T`.
  - `render.js`: the GLSL `islandCoast()` is removed; `setTerrain` uploads `islandSignedDist` per vertex as `aCoast`. Surveyed ground also uses the coast (`wK = min(wet, coast)`, height eases to water beyond it), so revealed land never reappears in the sea.
  - `core/world.js`: `placementCheck` rejects `coast < 0` ("Outside the island (open sea)") and `coast < 512 m` ("Too close to coast"). The frontier and the founding core only include blocks whose centre is >= 24 m inside the coast (`COAST`, `insideIsland`). The shared plan is unchanged.
  - `main.js`: `S.T` carries `seed`; while a card or preview is dragged, the `validZone` overlay shows every cell that passes `placementCheck` (cleared on pointerup); planned street lines and rural scatter are hidden beyond the coast.
  - `scripts/verify-reboot-01.mjs`: the centroid-overlap metric now skips a part whose vertex-average centroid lies in its own court hole (false positive on seed 6202 block 6044 after the founding pair moved: the other part fills that court and touches only at one corner).
  - `experiments/reboot-01/evidence/browser-world-6202.json`, `-6203.json`: re-recorded in Edge, since the old recordings founded cities in what is now sea.
- **Entry points and verification** — `verify-reboot-01.mjs` 27/27, `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8 (12 cities per seed still fit). `scripts/capture-reboot-01-coast-bounds.mjs` (headless Edge, temporary port 4523, closed afterwards, 1440x900): 0 console/page/WebGL errors; 113 valid Manhattan cells on seed 6202; zone cleared on pointerup; island world: 260 blocks committed, frontier exhausted, nearest block centre 26 m from the coast, 74 planned offshore blocks withheld; both fixtures replay to the browser hash.
- **Screenshots** — seed 6202, City DNA Manhattan, default macro controls (Balanced, density 1.0).
  - ![Rejected Manhattan preview at chart cell E04 with the valid founding zone](../assets/screenshots/procedural-mini-world/reboot-01-coast-reject-after.png) — cell E04 (gx 4, gy 3), 444 m inland: "Too close to coast"; green cells = valid founding zone.
  - ![Manhattan grown by Convert All to City and bounded by the island coast](../assets/screenshots/procedural-mini-world/reboot-01-island-bounded-city-after.png) — Manhattan founded at K15 (gx 10, gy 14), then Convert All to City (DNA) until the frontier was exhausted. The river bounds it to the north and the coast to the south.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 37.

### REBOOT-01-ROUND38 — Unclamped island past the sheet edge and a full-viewport lat/lon graticule

- **Date, stage, and question** — 2026-11-30, Round 38. Can the island coastline cross the `[0, 4608]` sheet with no square edge and more founding room, while the world raster (`WORLD = 4608`, `GRID_N = 18`, `RASTER = 6`, 769 x 769) stays unchanged?
- **Reused code** — `experiments/reboot-01/` (`core/terrain.js`, `render.js`); capture recipe from `scripts/capture-reboot-01-coast-bounds.mjs`.
- **Working-tree changes** —
  - `core/terrain.js`: `islandSignedDist` drops the 90 m sheet-edge smooth-min (`edgeMarginM` removed) and returns `R - r`. `ISLAND.meanR` goes from 2140 to 2660 m, and the six harmonics are scaled from +/-360 to +/-460 m. Mean R 2620 m gave 205-211 eligible cells, so 2660 m was used to reach the requested range. Result: 211-216 of the 16 x 16 inner cells keep >= 512 m of coast (10 seeds sampled; was ~115), and headlands reach ~2.9-3.0 km from the centre.
  - `render.js`: added a 12 m coastal skirt mesh over `[-1404, 6012]`, which skips the core quads. It shares `MAT.terrain` and `aCoast`, is never surveyed, and has no river. The sea ring now starts outside the skirt to avoid depth fighting, and its depth gradient is radial. In island mode, the sheet-edge deep-sea forcing is removed. A per-pixel `GRATICULE` is drawn in both the terrain and sea shaders: minor 256 m lines at 0.16 over sea and 0.22 over the island, major 768 m lines at 0.30, ink `rgb(34, 37, 43)`. `buildCartoFrame` was removed (LineSegments graticule, A-R / 01-18 labels, degree ticks).
  - `experiments/reboot-01/evidence/browser-world-6202.json`: re-recorded in Edge, because the larger coast changes which blocks a develop step commits. The old recording diverged ("replay diverged at develop"). It used the same recipe: Manhattan at K15, then Convert All to City. `-6203.json` still replays and is unchanged.
  - New `scripts/capture-reboot-01-full-grid.mjs` (screenshot, island metrics, 6202 fixture re-record).
- **Entry points and verification** — `verify-reboot-01.mjs` 27/27, `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8. Capture (headless Edge, temporary port 4527, closed afterwards, 1440x900): 0 console/page/WebGL errors. Seed 6202 has 212 eligible cells; 66 % of the shore rays end outside the sheet, up to 556 m beyond it. The skirt is present and the `cartoFrame` is gone. Fixture: 39 events, 314 blocks committed, nearest block centre 35 m from the coast, replay hash matches.
- **Known limits** — The skirt is never surveyed, so a reveal that reaches the sheet edge would show true terrain on the core next to the flat plateau on the skirt. Founding stays limited to grid cells 1..16. Skirt vertices (12 m) meet core vertices (6 m) with T-junctions; no crack is visible at the World View zoom, but close Explore views are **Pending verification**.
- **Screenshots** — seed 6202, no city founded, World View top-down at 9800 m.
  - ![Irregular island crossing the sheet edge under a full-viewport lat/lon graticule](../assets/screenshots/procedural-mini-world/reboot-01-full-grid-island-after.png) — seed 6202, no City DNA, island meanR 2660 m, +/-460 m harmonics, task REBOOT-01-ROUND38.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 38.

### REBOOT-01-ROUND39 — Coastal transition belt, skyline rhythm, and procedural harbors

- **Date, stage, and question** — 2026-11-30, Round 39. Can Convert All to City (DNA) stop at a green coastal belt with no block or street past the shore, taper building height outward from each origin with open park rings, and show deterministic harbors around the island?
- **Reused code** — `experiments/reboot-01/` (`core/terrain.js`, `core/plan.js`, `core/world.js`, `core/zoning.js`, `core/blockGeometry.js`, `render.js`, `main.js`); capture recipe from `scripts/capture-reboot-01-coast-bounds.mjs`.
- **Working-tree changes** —
  - `core/world.js`: `COAST.blockInlandM` goes from 24 to 48 m. A new `blockInsideIsland` requires every lattice corner of a block, and therefore every street it builds, to be >= 48 m inside the shore and inside `[48, WORLD - 48]`. The frontier and the founding core use it, and the result is cached per plan.
  - `core/zoning.js` + `core/plan.js`: new `RHYTHM` constants. In `rhythmBlockType`, a block with any corner < 140 m from the shore becomes open waterfront (`park`, or `campo` for small Venice-weighted blocks). Beyond 750 m from the nearest origin, a deterministic share of blocks (28 % rising to 36 % at 1100 m) becomes `park`. The rule runs after the existing DNA block typing.
  - `core/blockGeometry.js`: `rhythmHeight` per lot. Within 450 m of an origin, heights are uncapped. From 450 to 1100 m, the cap goes from 70 to 40 m and towers are allowed only on commercial lots up to 700 m. Beyond 1100 m, the cap is 15 m. Every cap has a +/-20 % per-lot hash variation.
  - `core/terrain.js`: `islandHarbors(seed)` returns 4 shoreline points (coast = 0) inside `[256, WORLD - 256]`. It picks the deepest coves (polar radius below its neighbours) at least 1100 m apart and gives each an outward sea normal. It is render-only and never feeds a World hash.
  - `render.js`: `Scene3D.harbors`, rebuilt in `setTerrain`. Each harbor has a stone quay, a 120 m timber pier and a 70 m finger pier on piles, a curved rubble breakwater, a red / white beacon, a warehouse and a shed (< 45 m inland, so inside the no-build margin), and 2 moored boats. Every piece casts shadows.
  - `main.js` + `style.css`: clickable `Harbor #1..4` labels (a click flies the camera to the harbor) and `· 4 harbors` in the world label. Rural scatter is hidden within 80 m of a harbor.
  - `experiments/reboot-01/evidence/browser-world-6202.json`: re-recorded in Edge with the same recipe (Manhattan at K15, Convert All), because the old recording diverged at a develop step. `-6203.json` still replays and is unchanged.
  - New `scripts/capture-reboot-01-harbors-rhythm.mjs` (fixture re-record, screenshot, and Node replay metrics in `evidence/harbors-rhythm-capture.json`).
- **Entry points and verification** — `verify-reboot-01.mjs` 27/27, `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8. Capture: headless Edge, temporary port 4527 (closed afterwards), 1440x900, 0 console/page/WebGL errors, WebGL context not lost, 4 harbor groups and 4 visible labels.
- **Result (seed 6202, Manhattan at K15, 298 blocks, frontier exhausted)** — No block corner, road node, or building vertex lies outside the island or the 48 m margin. The closest block corner is 70.6 m from the shore, and the closest building vertex is 183.9 m. All 6 blocks that touch the 140 m belt are open, so 0 urban blocks remain there. No building vertex lies within 90 m of a harbor. Building height p50 / p95 by ring:
  - < 450 m: 46.8 / 216 m
  - 450-1100 m: 28.8 / 46.8 m
  - > 1100 m: 15.0 / 17.7 m, maximum 18 m
- **Known limits** — The open share beyond 750 m measured 0.43, above the 0.28-0.36 rule. This seed has sampling variance (86 of 205 blocks rolled under the rule), and Manhattan's own 5 % base parks are counted too. One 180 m mid-ring building has its footprint centre at 450 m, but its lot centroid is just inside the uncapped core. With one origin, the plan does not reach the shore on every side, so the belt is mostly unbuilt meadow. Harbors ignore the river / edge-sea `wet` field, and close Explore views of harbors are **Pending verification**.
- **Screenshots** — seed 6202, City DNA Manhattan at K15, Convert All to City (DNA), oblique camera from the sea (yaw -40 deg, pitch -40 deg, 2800 m).
  - ![Manhattan skyline tapering to low-rise, park rings, green coastal belt, and Harbor 1](../assets/screenshots/procedural-mini-world/reboot-01-harbors-rhythm-after.png) — seed 6202, Manhattan, RHYTHM defaults, task REBOOT-01-ROUND39.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 39.

### REBOOT-01-ROUND40 — Island fix: no straight-edge sea, no sheet-edge clipping, no permanent reveal rings

- **Date, stage, and question** — 2026-11-30, Round 40. Can the island render and grow as one natural landscape, with no straight cut at x / z = 0 or WORLD, no fake straight ocean inside the island, no permanent dark ring around founded cities, and harbors on the real shoreline?
- **Reused code** — `experiments/reboot-01/` (`core/terrain.js`, `core/world.js`, `render.js`, `main.js`); fixture recipes from `scripts/capture-reboot-01-full-grid.mjs` and `-coast-bounds.mjs`.
- **Working-tree changes** —
  - `core/terrain.js`: removed the legacy straight-edge sea (`hasSea` / `side`), so `wet` is the river only and `river.hasSea` is always `false`. Land relief now eases to a low coastal plain over the last 420 m inland (`COAST_PLAIN_M`), so there are no shore cliffs. New `terrainSample(seed, x, z)` returns the exact wet and height anywhere (identical to the raster at grid points). `islandHarbors` drops the `[margin, WORLD - margin]` clamp and picks the 4 deepest coves around the whole shoreline, >= 1.2 rad and >= 1100 m apart (relaxed only if a seed has too few coves).
  - `core/world.js`: `insideIsland` replaces the straight `[48, WORLD - 48]` sheet limit with a noise-feathered margin (48 + 0..220 m, `COAST.sheetFeatherM`), so growth near the sheet edge ends on an organic line.
  - `render.js`: in island mode the whole island (core sheet AND coastal skirt) is drawn as one landscape from the start: biome meadow tint, relief, river, and coast. The flat vellum "bare" plateau and the green reveal discs are gone. The skirt samples `terrainSample` (height, wet, `biomeTint`, normals), so there is no seam at x / z = 0 or WORLD (max height difference 0.0001 m). `reveal()` writes both meshes (`revealGrid`). The survey front and fresh contours draw only inside fully revealed triangles (`vRev`), so the `aReveal = 1e7` disc edge leaves no permanent ring. `groundAt` uses `terrainSample` outside the sheet (harbors, camera).
  - `main.js`: rural scatter thins out along a noisy tree line near the sheet edge; survey discs get a ragged rim (radius x 0.8..1.1); the planned-street preview uses `insideIsland`, so it never stops on the straight sheet line.
  - `evidence/browser-world-6202.json` and `-6203.json`: re-recorded in Edge with the original recipes, because removing the sea changed seeds 6202 and 6203 (both had `hasSea: true`), and the old fixtures no longer replayed.
  - New `scripts/capture-reboot-01-island-fix.mjs` (fixture re-record, five-city capture; `SKIP_FIXTURES=1` skips the re-record).
- **Entry points and verification** — `verify-reboot-01.mjs` 27/27 (including both browser replays), `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8, `verify-reboot-01-h2.mjs` exit 0, `verify-markdown-links.mjs` clean. Capture: headless Edge, temporary port 4531 (closed afterwards), 1440x900, 0 console/page/WebGL errors.
- **Result (seed 6202)** — Manhattan (8, 2), Chicago (12, 3), Lisbon (16, 6), Singapore (15, 11), and Venice (8, 8) founded, then 10 waves. Skirt vertices revealed: 73,387, so reveal now reaches past the sheet. Harbors: (3808, 4065), (566, 4303), (200, 964), and (4621, 712); the last is outside the sheet, with finite ground there. Fixture 6202: 35 events; fixture 6203: 8 events; both replay to the same hash.
- **Known limits** — The plan, tree scatter, and city growth still exist only on the `[0, WORLD]^2` sheet; past it, the island is meadow only. The feathered margin hides this but does not extend the plan. Visual review of the screenshots is by eye only.
- **Screenshots** — seed 6202, the five cities above, defaults.
  - ![Five cities on one natural island, no straight clipping or rings](../assets/screenshots/procedural-mini-world/reboot-01-island-fix-after.png) — seed 6202, Manhattan + Chicago + Lisbon + Singapore + Venice, 10 waves, top-down, task REBOOT-01-ROUND40.
  - ![Oblique view across the x = WORLD sheet edge between Lisbon and Singapore](../assets/screenshots/procedural-mini-world/reboot-01-island-fix-debug.png) — same world, yaw 90 deg, pitch -38 deg, 2600 m.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 40.

### REBOOT-01-ROUND41 — Compass fix, alpine massifs with slope rules, and a custom City DNA API

- **Date, stage, and question** — 2026-11-30, Round 41. (1) Does the compass dial turn about its own centre in every browser? (2) Can the island carry real mountains (about 55-105 m, faces steeper than 28 deg) that cities must respect, without losing the 12-city founding or the verified growth? (3) Can any custom city be added through one fixed, documented pipeline from code or the UI?
- **Reused code** — `experiments/reboot-01/` (`core/terrain.js`, `core/world.js`, `core/cityRegistry.js`, `core/zoning.js`, `core/blockGeometry.js`, `core/plan.js`, `render.js`, `worker.js`, `main.js`, `chunkPreview.js`, `debugOverlay.js`, `index.html`, `style.css`); the fixture recipes and Edge flow of `scripts/capture-reboot-01-island-fix.mjs`.
- **Working-tree changes** —
  - Compass: `#compassSvg` now uses `viewBox="0 0 64 64"` with an outer `translate(32 32)` group. `#compassDial` is rotated through its SVG `transform` attribute (`main.js` `cartoHud`), not through CSS `transform-origin`, so the rotation centre no longer depends on the browser. The idle coordinate text (`index.html` and `CARTO_IDLE`) reads `Island Archipelago · 18×18`.
  - `core/terrain.js`: `MOUNTAIN`, `mountainModel(seed)`, `mountainHeight`, `slopeDegAt(T, x, z)`, and `T.mountain` stats. Each seed gets 2-3 massifs. A massif is a bowed crest 750-1600 m long with one alpine pass (a saddle about 35 % lower), a steep flank profile, ridged-noise facets, and a foothill apron. Massifs are placed only where the footprint clears the river (150 m) and the coast (560 m), and the height tapers to zero toward both. River valleys and the coastal plain therefore keep their previous ground.
  - `core/world.js`: `blockSlope` classifies blocks as valley (< 12 deg), terrace (12-28 deg), or cliff (> 28 deg). Cliff blocks are never offered or committed, so they stay as mountain reserves. `placementCheck` refuses cells steeper than the DNA's `maxSlopeDeg`. On terrace blocks only, frontier ranking trades up to 90 m by the dominant DNA's `slopeAffinity`, so valley ranking is unchanged. `counts().mountain` reports the mountain telemetry. `export()` now carries the custom City DNA specs the world uses, and `World.replay` registers them first.
  - `core/cityRegistry.js`: `TERRAIN_RULES` per family: grid 14 deg / -1, canal 12 deg / -0.6, radial and polycentric 18 deg / -0.3, organic 22 deg / +0.4, hillside 28 deg / +1. Also adds `addCityToRegistry`, `onCityRegistered`, `customCities`, and `templateOf`.
  - New `core/citySchema.js`: `CITY_DNA_SCHEMA`, which documents the fixed pipeline (1 placement, 2 network, 3 zoning, 4 morphology, 5 flora & narrative), the field ranges with their spatial meaning, the enums, and an example. Also `normalizeCitySpec` (JSON or object; clamps values, fills gaps from a category template DNA, and generates a deterministic colour and an SVG card) and `registerCityDNA`, which is idempotent for an identical spec and refuses built-in ids and conflicting specs.
  - Per-city tables (storeys, districts, floor rows, chunk-preview framing) fall back to the custom city's template; floor ranges scale by `massing.heightScale`.
  - `main.js`, `worker.js`, `index.html`, `style.css`: `window.__reboot.registerCity(spec)`, `listCities()`, `citySchema()`; a `+ Custom City` dialog (simple fields or JSON); custom cards that work like built-ins (drag, double-click, 2D plan, 3D chunk); worker sync (FIFO, before any later found); and `localStorage` persistence for Resume.
  - `render.js`: alpine biome in the terrain shader: granite rock `#8e897f` above ~21-29 deg, tundra / scree above ~52 m, and a snow dusting above ~78 m. The 4 m / 20 m contours are firmer on the massifs. The fixed GLSL `//` comment no longer swallows code.
  - Telemetry: a mountain line in World Telemetry, a Mountains row in the trace Code tab, terraced counts per growth event, and the pipeline stages renamed to the schema.
  - `evidence/browser-world-6202.json` and `-6203.json`: re-recorded in Edge, because the terrain heights changed.
  - New `scripts/capture-reboot-01-mountains-api.mjs`.
- **Entry points and verification** — `verify-reboot-01.mjs` 27/27 (including both browser replays), `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8 (all 12 DNAs still found on 6202 / 6203 / 6204 at 768 m spacing), `verify-markdown-links.mjs` clean. Capture: headless Edge, temporary port 4533 (closed afterwards), 0 console / page / WebGL errors. Compass check at yaw 0 / 0.7 / 2.2 / -1.3: ring, hub and SVG box centres coincide (offset 0 px), N stays 24.5 px from the centre, and all letters stay inside the box. A separate Edge check of the custom card's 2D plan and 3D chunk preview also had 0 errors.
- **Result** — Terrain (Node, crest heights / summits): 6202 has 2 massifs, summit 86 m, cliff 4.8 ha, terrace 42.7 ha; 6203 has 3 massifs, 80 m, 7.3 ha; 6204 has 2 massifs, 91 m, 3.0 ha; the steepest raster slopes are 37-47 deg. Capture, seed 6202: `Zermatt (Alpine)` was registered through `__reboot.registerCity` (hillside, template Lisbon) and `Zurich` through the dialog (grid). Zermatt was founded at (8, 5), 645 m from the summit, with Lisbon (12, 7), Manhattan (8, 9), and Venice (5, 9) also founded, followed by 9 waves. Telemetry: 2 massifs, peak 86 m, cliff reserve 4.8 ha / 4 blocks protected, 16 terraced blocks built of 100 planned. World hash `9c80892f`. Fixtures: 6202 has 35 events and 284 blocks; 6203 has 8 events; both replay to the same hash.
- **Known limits** — The heights follow the requested 55-105 m on a 4.6 km island, so the massifs read as steep hills rather than Alps from far away, and the snow cap is small on 6202. Buildings on terraces sit at the lowest corner of their footprint and are not stepped. Grid DNAs can still fill terraces once nothing flatter is left on the frontier, because affinity is a preference, not a ban. The right map HUD is cut off at 1440 px wide (already the case in Round 40), so this capture uses 1920 x 1080. Visual review is by eye only.
- **Screenshots** —
  - ![Massif with contours and rock band, Zermatt (custom API city) on its flank, centred compass](../assets/screenshots/procedural-mini-world/reboot-01-mountains-api-after.png) — seed 6202, City DNA Zermatt (Alpine) + Lisbon + Manhattan + Venice, default macro (Balanced, 1.0x), 9 waves, camera yaw 2.33 rad / pitch -30 deg / 1250 m on the summit, 1920 x 1080, task REBOOT-01-ROUND41.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 41.

### REBOOT-01-ROUND42 — PWB lab: shader viz modes, performance HUD, wind particles, agent vision, and time control

- **Date, stage, and question** — 2026-12-01, Round 42 (three upgrades chosen with the user after the 11-class PWB curriculum audit). Can the playable world expose its spatial rules and agent behaviour as switchable render-only instruments (Class 02 / 03 / 05 / 06 / 08 / 11) without changing the default look, the World, its hashes, or replay?
- **Reused code** — `experiments/reboot-01/` (`render.js` `MAT` shaders, `shadowReceiver`, `Scene3D`; `agents.js` `AGENTS`, `STATE`; `core/plan.js` `INFLUENCE` kernel; `core/terrain.js` `shoreY`, `islandSignedDist`; `main.js` `g2Frame`, `setAuto`); the Edge capture flow of `scripts/capture-reboot-01-full-grid.mjs`. `core/` and `agents.js` are unchanged.
- **Working-tree changes** —
  - `render.js`: a shared `VIZ` GLSL chunk (`uVizMode`, and the DNA field `uDnaN` / `uDnaP[12]` / `uDnaC[12]`, which mirrors `influenceAt`: `1 - smoothstep(240, 1750, d)` per origin, shares normalised). It is added to the terrain + coastal skirt, building, and plate shaders behind `if (uVizMode > 0.5)`, so Painterly runs the previous code path. Modes: 0 Painterly; 1 Slope & Cliffs (slope from the heightfield normal: < 12 deg green, 12-28 deg amber, > 28 deg crimson, > 33 deg hatched); 2 Hypsometric (sea, 0-8 / 8-20 / 20-44 / 44-74 m bands, snow, crisp 4 m / 20 m contours); 3 Normals; 4 DNA Blend. Wireframe is the material `wireframe` flag on terrain, skirt, plates, and buildings. `setVizMode` and `setDnaField` write uniforms only.
  - `render.js`: `perf` copies `renderer.info.render` after each frame; the water uses `simClock` when set; `setAgentVision` draws, from one pre-allocated `LineSegments` buffer plus one translucent fan `Mesh`, a perception wedge per nearby agent (radius = `AGENTS.lookahead` of its mode, half-angle 35 / 22 / 26 deg, coloured by yield cause: clear / follow / junction / bridge), a velocity arrow (1.2 s of travel), and a state stem in the FSM colour (COMMUTE, PLAZA_GATHER, WANDER, CANAL_CRUISE), at the agent marker scale.
  - New `wind.js` (`WIND`, 8 parameters, each with a spatial meaning): 1,600 `THREE.Points` sprites (736 sea mist within 180 m of the coast, 352 alpine wisps over ground above 45 m, 512 breeze motes). They are advected on a coarse 58 m field (height, coast distance, gradient) by a prevailing breeze that turns along the contour on steep ground, rises with terrain-following lift, and carries a divergence-free curl eddy. Soft round sprite from `gl_PointCoord`; buffers are allocated in `setTerrain`, and `step()` only writes into typed arrays.
  - `main.js`: a simulation clock. `simDt` returns 0 while paused, one 1/60 s frame per Step, otherwise wall dt x scale (0.25 / 1 / 4). It drives the agents (in <= 0.1 s substeps), the water shimmer, the wind, and Auto-Grow, which now paces one wave per 0.35 sim-seconds instead of a 350 ms `setInterval`. `labTick` keeps the DNA field in sync with the origins and updates the Performance HUD 4x per second. API: `__reboot.setVizMode / vizMode / setAtmosphere / wind / setAgentVision / agentVision / setTimeScale / stepSim / timeControl / perf`. URL options: `?viz=`, `?atmo=0`, `?vision=1`.
  - `index.html`, `style.css`: Lab bar at the top centre of the map (Shader select, Atmosphere, Agent Vision, Pause / Step / 0.25x / 1x / 4x, and an `FPS · Calls · Tris · Agents · Particles` readout); viz legend and Agent Vision legend in the map legend box.
  - New `scripts/capture-reboot-01-pwb.mjs`; evidence `experiments/reboot-01/evidence/browser-pwb-lab.json`.
- **Entry points and verification** — `verify-reboot-01.mjs` 27/27 (including both browser replays), `verify-reboot-01-g2.mjs` 8/8, `verify-reboot-01-m1.mjs` 8/8, `verify-markdown-links.mjs` clean. `capture-reboot-01-pwb.mjs`: 12/12 checks, headless Edge, temporary port 4541 (closed afterwards), 1680 x 1000, 0 console / page / WebGL errors.
- **Result** — Seed 6202, Venice founded by card drag + 5 waves (102 blocks, World hash `e430f347`). Pause keeps the sim clock and agent positions fixed over 600 ms; Step adds 0.0167 s; measured clock rates are 0.25 / 1.00 / 4.00 x; Auto-Grow adds no block while paused. Every viz mode compiles and repaints the frame (86 % of pixels for Slope, Hypsometric, Normals, and DNA Blend; 44 % for Wireframe). Painterly after a full mode cycle differs from the first Painterly frame by 19 px at 1/255, which is inside the plain re-render noise floor (19-54 px at 1/255 with no mode change). The World hash is unchanged by every lab control and equals the Node replay of the exported events. Against an untouched copy of the pre-round code (temporary, removed afterwards), with reduced motion and `?atmo=0`, the Painterly frames are pixel-identical at two cameras on a fresh island. Capture HUD: about 140 FPS, 178 draw calls / 2.29 M triangles (island view), 164 agents, 1,600 particles; 115-164 agents inside the vision radius.
- **Known limits** — Atmosphere is on by default, so the default frame now carries the mist and breeze sprites (requested); with it off, Painterly matches the old build. At city scale only a few breeze motes are in view; mist concentrates on the coast and wisps on the massifs. The perception wedge visualises the lane look-ahead distance that `agents.js` uses; the wedge angle is a display choice, because the agents perceive along their lane, not in a cone. WebGL lines are 1 px, so the arrows are thin at City scale. Founded-city frames are not bit-stable from one render to the next on this GPU (up to 3/255 on < 70 px across probe runs); the cause is not isolated (**Pending verification**), and Painterly is unchanged in the code path. The header overflows the viewport by 27 px at 1680 px after founding (the `Export` button, unchanged header layout).
- **Screenshots** —
  - ![Island in Slope & Cliffs mode: crimson hatched cliff reserves, amber terraced foothills, green valleys, Lab bar, performance HUD and coastal mist](../assets/screenshots/procedural-mini-world/reboot-01-pwb-viz-slope-after.png) — seed 6202, City DNA Venice, 5 waves, viz `slope`, time 1x, Atmosphere on, camera yaw 0 / pitch -46 deg / 4300 m toward the highest massif, 1680 x 1000, task REBOOT-01-ROUND42.
  - ![Venice close-up with Agent Vision: perception wedges by yield cause, velocity arrows and FSM legend, time 0.25x](../assets/screenshots/procedural-mini-world/reboot-01-pwb-agents-vision-after.png) — seed 6202, City DNA Venice, viz `painterly`, Agent Vision on, time 0.25x, Atmosphere on, City View on the busiest agent cluster, yaw 0.35 rad / pitch -52 deg / 270 m, 1680 x 1000, task REBOOT-01-ROUND42.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 42.

### REBOOT-01-ROUND43 — Alpine relief and render-only weather

- **Date, stage, and question** — 2026-12-01, REBOOT-01 visual review. Can the island read as alpine from World View while keeping the three-seed founding and scatter checks green, with weather that advances on the Lab clock?
- **Reused files and functions** — The seeded massif spines, 6 m terrain raster, slope and placement gates, terrain and building shaders, wind field, Lab clock, and temporary Vite and Edge capture flow.
- **Working-tree changes** — `core/terrain.js` blends the spine through its bends and sculpts it with ridged FBM, glacial saddles, and foothill spurs. Mountain relief reaches zero at 150 m from the river and 560 m inland of the coast. `render.js` adds slope-dependent granite, scree from 75 to 125 m, snow from 125 to 155 m, and concave crevice shading. Hypsometric covers 0 to 240 m. `wind.js` adds 24 seeded soft multi-puff cloud clusters at 430 to 570 m in Breeze, a shared sun-projected shadow map for terrain and urban surfaces, lowland mist, and GPU-animated wind-slanted rain. The Lab selector offers Clear, Breeze, Coastal Fog, and Rain Squall. Weather updates reuse their buffers and uniforms.
- **Verification and results** — Summit heights on 6202 / 6203 / 6204 were 223.2 / 227.4 / 219.0 m. Maximum raster slopes above 25 m were 58.6 / 61.2 / 60.2 degrees. `verify-reboot-01.mjs` passed 27/27. `verify-reboot-01-g2.mjs` passed 8/8, with visible scatter at or below 33 degrees. `verify-reboot-01-m1.mjs` passed 8/8, with 12 DNAs, a minimum origin separation of 810 m, and zero clipping on each seed. The Edge recordings for 6202 (35 events, hash `cee6b342`) and 6203 (8 events, hash `b81eb3e7`) replay to matching Node hashes.
- **Browser evidence** — Headless Edge on temporary port 4596, closed after capture, recorded zero console, page or WebGL errors. The Weather control remained keyboard-focusable and clickable at 390, 768, 1024 and 1440 px. All four states, the Atmosphere toggle, Pause, a 1/60 s Step, and the 0.25x / 1x / 4x rates were checked. Weather changes and motion left the entire export identical (hash `a82bb4ca`). A same-camera Breeze comparison with the weather projection disabled confirmed visible darkening on the valley floor and Manhattan buildings.
- **Screenshots** — Both were inspected at 1920 × 1080. Seed 6202. Manhattan (13, 8), Venice (8, 7), and Lisbon (13, 11). Balanced macro, 1.0x skyline density, 10 waves, Painterly, paused at weather time 13.40 s. Task REBOOT-01-ROUND43.
  - ![Breeze over snow-capped ridges, Venice, the river and Manhattan](../assets/screenshots/procedural-mini-world/reboot-01-weather-mountains-after.png) — Breeze, yaw 0.36 rad, pitch -16 degrees, camera distance 2000 m.
  - ![Rain Squall with slanted rain, low coastal mist and three founded cities behind Harbor 1](../assets/screenshots/procedural-mini-world/reboot-01-weather-rain-after.png) — Rain Squall at Harbor 1, yaw -0.515 rad, pitch -13 degrees, camera distance 1100 m.
- **Limits** — Compatibility with other saves made before the terrain change is **Pending verification**. The older 6202 browser recipe produced 284 committed blocks. Re-recording it against the new terrain produced 273.
- **Review status** — Pending review.
- **Next single task** — Human review of Round 43.

### REBOOT-01-SLOPE-GATE — Cliff reserve and capstone documentation

- **Date / Stage / Single question** — 2026-12-01. REBOOT-01 capstone review. Can the island exclude urban cliff cuts while preserving founding capacity, hillside growth and reproducible evidence for the final submission?
- **Reused files or functions** — The existing 6 m terrain raster, shared lattice coordinate mapping, block and founding slope sampling, plan eligibility cache, Edge capture workflow, and REBOOT-01 verifiers.
- **Changed files + working-tree state** — Corrected the warped-cell corner order by reusing the plan's bilinear interpolation. Added peak and coverage rules to placement and dominant-DNA thresholds to growth. Updated the slope legend, City DNA schema description and Growth Trace. Constrained the app grid and allowed header controls and performance text to wrap. Documented the [capstone](../../README.md), [technical architecture](./REBOOT-01-TECHNICAL-ARCHITECTURE.md) and [asset attributions](../../ATTRIBUTIONS.md). No commit or deployment.
- **Seed / City DNA / key parameters** — Seeds 6202, 6203 and 6204. All 12 built-in DNAs at 768 m minimum nominal spacing in M1. Founding uses a 9 × 9 patch with peak ≤33° and at most 15% of samples above 28°, plus the DNA mean cap. Blocks use 5 × 5 samples per cell with mean ≤28° and peak ≤33°. Grid and canal dominance also requires mean ≤18° and peak ≤26°.
- **Entry point + verification method** — Open `/experiments/reboot-01/?seed=6202` in Vite. Ran Node verification (27/27), G2 (8/8), M1 (8/8), and Markdown link verification. Headless Edge used temporary port 4559, closed after capture, and reported zero console, page or WebGL errors.
- **Result + checked data** — A synthetic local cliff with 18° mean and 60° peak classified as cliff reserve. Ten Chicago founding candidates on seed 6202 with mean ≤14° and peak >33° were refused. Four separate seed 6202 runs with seven eight-block growth requests within 850 m committed 14 terrace blocks for Lisbon at (1, 10), 13 for Santorini at (4, 8), 17 for Fez at (6, 15), and 9 for custom Zermatt at (6, 15). M1 founded all 12 cities on each seed. The two Edge exports replayed in Node with matching hashes, `10ed11e7` on 6202 (Manhattan and Chicago) and `8a669cd9` on 6203 (Manhattan and Venice). [6202 export](../../experiments/reboot-01/evidence/browser-world-6202.json) · [6203 export](../../experiments/reboot-01/evidence/browser-world-6203.json)
- **Screenshot** — REBOOT-01-SLOPE-GATE. Seed 6202, Manhattan (10, 3), Chicago (12, 6), Balanced, 1.0× density, six growth waves, Painterly, Clear weather and paused. Edge at 1920 × 1080. Orbit target (2,920, 1,280) m, yaw 1.2 rad, pitch −0.56 rad, distance 1,780 m. All 73 committed blocks pass the grid thresholds on the frozen lattice, with highest measured mean 5.7° and peak 22.9°. Visual inspection found no tilted or cliff-cutting urban slabs in the capture.

  ![Manhattan and Chicago growing next to the protected massif with the full Lab bar visible](../assets/screenshots/procedural-mini-world/reboot-01-slope-gate-fix-after.png)

- **Confirmed** — Edge checked Lab controls and viewport bounds at 680, 768, 801, 900, 1024, 1280, 1440 and 1680 px wide, including 1280 × 680. Weather and Agent Vision responded to keyboard input. Step and the live performance readout remained available.
- **Open issues** — Earlier exported actions can select a different frontier under the new eligibility rules. Compatibility with other pre-fix saves is **Pending verification**. The slope test is sampled, and the capture checks visual quality in the recorded scene.
- **Review status** — Pending review.
- **Next single task** — Human review of the capstone evidence and documentation.

### REBOOT-01-VIDEO — Live-motion final review video (2026-12-01)

- **Task** — By user instruction, replace the rejected static-image slideshow with a 3:30 final review video recorded live on localhost.
- **Change** — Added `scripts/record-reboot-01-final-review.mjs` and `scripts/assemble-reboot-01-final-review.mjs`. The recorder runs Vite on temporary port 4521 (never 4480) and drives headless Edge with real clicks, card drags, key presses and camera motion. REBOOT-01 is captured with a CDP screencast at 1920 × 1080. The early experiments are captured with a screenshot loop at a 1440 × 810 viewport and 4/3 scale. The assembler retimes each of the 13 clips to an exact frame count, adds HTML-rendered lower-thirds and concatenates the clips. No app code changed.
- **Segments** — `flavor-clash-prototype` (15 s), `road-mesh` / `world-grid` / `city-of-cities` (15 s), island rise and Shader Lab (25 s), Manhattan Nolli plan, 3D chunk and AI Search for Dubrovnik with the local demo provider (30 s), parks and slope gate (25 s), agents, vision, time control and weather (40 s), founding four cities and Convert All (25 s), Explore walk (23 s), Archive and Atlas plus summary card (12 s). Seed 6202. Clip playback speed ranges from 0.71× to 1.37× of live time; frozen regeneration stalls on `world-grid` and `city-of-cities` are shortened to at most 0.3 s per frame.
- **Result + checked data** — The output has duration 00:03:30.00, 6,300 frames, 1920 × 1080, 30 fps, H.264 High, yuv420p (TV range) and 56 MB. Measured peak 222.9 m. Convert All grew 537 blocks in 4.4 s. Re-ran `verify-reboot-01.mjs` 27/27, `verify-reboot-01-g2.mjs` 8/8 and `verify-reboot-01-m1.mjs` 8/8, then restored the evidence JSON files. Spot frames at 0:08, 0:22, 0:45, 1:10, 2:05, 3:05 and 3:29.5 were inspected. [Video](../assets/videos/reboot-01-final-review-test.mp4)
- **Open issues** — Seed 6202 produced no BRIDGE road lines in either the built-island or Convert All runs, so the Explore segment walks a street corridor and does not cross a bridge. The bridge crossing is **Pending verification**. Recording frames are kept outside the repository in `C:/rv/`.
- **Review status** — Pending review.

### REBOOT-01-VIDEO-FIXES — Park clearance, painted covers for custom cities, expanded detours segment (2026-12-01)

- **Task** — By user instruction after reviewing `reboot-01-final-review-test.mp4`, fix three issues. Park surfaces clipped roads and water. AI / custom cities had no painted card cover. The detours segment was missing growing-world, city-of-cities road-first growth with its encounter fixture, and procedural-film.
- **Change: parks** — `core/blockGeometry.js` `buildParkDesign` now receives the block's street / canal segments (`out.streets`). `fits(u, v)` samples a 5 × 5 grid. Every sample needs plate clearance ≥ 2.0 m, `wetAt` ≥ 1.5 and road distance ≥ half width + 1.4 m (`PARK_CLEAR`, `parkPointOk`). Every vertex and edge midpoint of every park feature is validated, and a failing feature is dropped. Layer offsets are remapped into 0.19–0.22 m. `core/mesh.js` also clamps `yOff` to that range.
- **Change: covers** — `cardArt.js` adds `generateCityCover(city)`, a deterministic 320 × 200 gouache-style painting per category, tinted by `cardColor`, returned as a JPEG data URI. Categories: hillside terraces with an alpine ridge, canal houses with an arched bridge, a grid skyline with an avenue, a radial boulevard with a dome, a walled medina with palms, and polycentric green towers on a bay. `core/citySchema.js` keeps a valid `coverUrl` (base64 PNG / JPEG / WebP, < 600 KB). `core/cityAiSearch.js` adds a "Paint library card cover" step. With an OpenAI key it tries DALL-E 3 and falls back to the procedural painting on any error. `main.js` paints a cover for every new custom spec and renders `coverUrl` on `.card-front`. Older stored specs get a cover on demand.
- **Change: video** — `scripts/record-reboot-01-final-review.mjs` adds `detours` (growing-world growth, city-of-cities `?world=growing` road-first growth), `encounter` (`?fixture=compatible` with encounter zones, candidate connections, interfaces and road connectivity) and `film` (procedural-film seeks to roads, parcels and buildings). It also adds park close-ups and a pause on the Dubrovnik cover. The assembler plan was rebalanced to 210 s.
- **Seed / City DNA / key parameters** — Seeds 6202, 6203 and 6204 with all 12 DNAs (Node). Video: seed 6202 with Manhattan, Paris and Venice for parks, and Dubrovnik via the local demo provider (hillside, `#5b6f8a`).
- **Result + checked data** — New `scripts/verify-reboot-01-parks.mjs` covers 12-city worlds with six growth rounds. Before the fix, park points sat on carriageways in 26 / 11 / 2 cases on seeds 6202 / 6203 / 6204, with 29 / 6 / 2 off-plate and 61 out-of-range layers. After the fix all three counts are 0 on each seed; minimum road gaps are 2.15 / 1.69 / 3.26 m. Park blocks with designs dropped from 9 / 8 / 6 to 7 / 5 / 5, because some blocks have no clear ground. Re-ran `verify-reboot-01.mjs` 27/27, `-g2` 8/8 and `-m1` 8/8; their evidence JSON now holds these runs. In Edge, six categories registered, each with a JPEG cover of 22–28 KB. The video is 00:03:30.00 with 6,300 frames at 1920 × 1080, 30 fps, H.264 High, yuv420p and 50.7 MB.
- **Screenshot** — Paris park close-up from the live recording (seed 6202, built island, City view, Painterly):

  ![Paris park surfaces inside the curbs, clear of streets and canal](../assets/screenshots/procedural-mini-world/reboot-01-review-fixes-parks-after.png)

  Dubrovnik registered through AI Search (local demo provider) with its painted cover in the Library, video 1:30:

  ![Dubrovnik painted card cover in the Library](../assets/screenshots/procedural-mini-world/reboot-01-review-fixes-cover-after.png)

- **Open issues** — DALL-E cover generation was not run (no API key): **Pending verification**. The detour clips use the screenshot recorder, so growing-world (52 frames) and city-of-cities (88 frames) play at a low frame rate. Some park designs are partial because invalid features are dropped, not reshaped.
- **Review status** — Pending review.

### SEG01-GENESIS — Final Review film, segment 01 (2026-12-01)

- **Date / Stage / Single question** — 2026-12-01 / presentation (Final Review film) / Can a 30.0 s, bar-locked opening segment be produced from live REBOOT-01 captures without modifying `experiments/`?
- **Reused files or functions** — Recorder and retiming approach from `scripts/record-reboot-01-final-review.mjs` and `scripts/assemble-reboot-01-final-review.mjs`. The REBOOT-01 `window.__reboot` debug API (`validCells`, `wave`, `S.macro.anchor`, `view.setOrbit`, `worldToScreen`).
- **Changed files + commit or working-tree state** — New, uncommitted: `scripts/video/seg01/` (timeline.json, capture, overlay, audio synth, VO, assemble, verify, [README](../../scripts/video/seg01/README.md), audio stems) and `docs/assets/videos/seg01-genesis-preview.mp4`. No file under `experiments/` changed.
- **Seed / City DNA / key parameters** — Seed 6202. Manhattan founded at cell (5, 8) = (1408, 2176) m. Venice founded at cell (12, 9) = (3200, 2432) m, 1810 m apart. 4 waves each, then 8 alternating wave pairs with anchors stepping toward the midpoint. Final state: 256 blocks (Manhattan 67, Venice 189).
- **Entry point + verification method** — `node scripts/video/seg01/verify.mjs` (ffmpeg stream parse, full decode frame count, EBU R128).
- **Result + checked data** — 30.000 s, 900 decoded frames, 1920 × 1080, 30 fps, H.264 + AAC 48 kHz stereo, −15.2 LUFS integrated, true peak −1.7 dBFS. VO onsets measured within 5 ms of the timeline. SFX onsets fall on the 0.5 / 4 / 8 / 14 / 26 s downbeats. All 7 checks PASS.
- **Screenshots** — Frame at 24.5 s: multi-origin growth with the `[CONCEPTUAL DIAGRAM]` vectors (seed 6202, Manhattan + Venice, task SEG01-GENESIS):

  ![SEG01 multi-origin growth with schematic vectors](../assets/screenshots/procedural-mini-world/seg01-genesis-meet-after.png)

- **Confirmed** — The live shots come from the running 4480 dev server. Schematic graphics carry the `[CONCEPTUAL DIAGRAM]` label. Music, SFX and VO are separate editable stems.
- **Open issues** — The Venice card modal fails in REBOOT-01 (`planCartography.js` `venice()` calls `k.waterStroke`, which is missing from the plan kit). Bar 8 therefore uses a live World View founding shot instead of the Venice 2D plan / 3D chunk. The cloud deck was hidden at capture time for legibility. The audio mix was checked numerically only; a listening review is **Pending verification**.
- **Review status** — Pending review.
- **Next single task** — Human review of the segment (picture and listening pass).

### SEG01-GENESIS-R2 — Segment 01 revision after review (2026-12-01)

- **Date / Stage / Single question** — 2026-12-01 / presentation (Final Review film) / Can SEG01 be re-cut at 132 BPM without the synthetic VO, with a five-DNA montage, a full-island fill and an archipelago horizon ending, in exactly 30.0 s?
- **Reused files or functions** — The SEG01 pipeline (`scripts/video/seg01/`): recorder, retiming, overlay renderer, the SFX synths and the verify script. The REBOOT-01 city cards, the **Convert All to City (DNA)** button, and `window.__reboot` (`validCells`, `wave`, `view.setOrbit`, `worldToScreen`).
- **Changed files + commit or working-tree state** — Uncommitted. `experiments/reboot-01/planCartography.js` line 198: `k.waterStroke(0)` → `k.waterStroke?.(0)`, the one-line Venice card fix. In `scripts/video/seg01/`: timeline.json, capture-live.mjs, overlay.html, render-overlay.mjs, synth-audio.mjs, assemble.mjs, verify.mjs and the [README](../../scripts/video/seg01/README.md) changed. `vo.ps1` and the VO stems were removed. `docs/assets/videos/seg01-genesis-preview.mp4` was regenerated.
- **Seed / City DNA / key parameters** — Seed 6202, 132 BPM, 66 beats, 11 beat-aligned cuts. The five origins are Manhattan (5, 8), Venice (12, 9), Kyoto (10, 1), Paris (7, 16) and Santorini (16, 6). The island fill took 7 button presses until the frontier emptied: 2575 blocks (Manhattan 275, Venice 1020, Kyoto 237, Paris 175, Santorini 868). Horizon camera: pitch −7.5°, distance 7600 m, target 3600 m past the island centre.
- **Entry point + verification method** — `node scripts/video/seg01/verify.mjs` (ffmpeg stream parse, full decode frame count, EBU R128, beat-grid, shot tiling and no-VO checks).
- **Result + checked data** — 30.000 s, 900 decoded frames, 1920 × 1080, 30 fps, H.264 + AAC 48 kHz stereo, −13.2 LUFS integrated, true peak −1.7 dBFS. All 10 checks PASS. The Venice, Kyoto, Paris and Santorini card modals all opened with no page errors.
- **Screenshots** — Frame at 29.2 s: title over the full five-DNA island and the composited archipelago horizon (seed 6202, task SEG01-GENESIS-R2):

  ![SEG01 title over the archipelago horizon](../assets/screenshots/procedural-mini-world/seg01-genesis-horizon-after.png)

- **Confirmed** — All picture except the genesis diagram, the overlays and the distant islands is a live capture. The distant islands are a schematic composite placed on the detected live sea horizon and labelled `[CONCEPTUAL HORIZON]`.
- **Open issues** — The distant islands are not real archived islands. The audio was checked numerically only; a listening review is **Pending verification**.
- **Review status** — Pending review.
- **Next single task** — Human review of the revised segment (picture and listening pass).

### SEG01-GENESIS-R3 — Organic coastal growth edge and a God's-eye archipelago ending (2026-12-01)

- **Date / Stage / Single question** — 2026-12-01 / presentation (Final Review film) + REBOOT-01 growth limit / Can the outer urban edge follow the curved ring road instead of a rigid box, and can SEG01 end on a top-down archipelago of real islands plus a pure black-and-white title card?
- **Reused files or functions** — `blockInsideIsland`, `insideIsland` and `valueNoise` in `experiments/reboot-01/core/world.js`; `islandSignedDist` from `core/terrain.js`; the SEG01 pipeline; the fixture recipe of `scripts/capture-reboot-01-mountains-api.mjs` (section 1 only).
- **Changed files + commit or working-tree state** — Uncommitted. `core/world.js`: `blockInsideIsland` keeps every lattice corner >= `COAST.cornerInlandM` (150 m, outside the 145 m ring road) and checks the block centroid against `edgeBaseM + edgeFeatherM * valueNoise(seed + 3137, cx / 320, cz / 320)` = 160 + 55 * noise. An explicit `m` still gives the old uniform test. `experiments/reboot-01/evidence/browser-world-6202.json` and `-6203.json` were re-recorded in Edge with the existing recipe, because the 6202 fixture no longer replayed under the new edge. In `scripts/video/seg01/`: new `capture-islands.mjs`; capture-live.mjs, overlay.html, render-overlay.mjs, timeline.json, verify.mjs (comment) and the README changed. Soundtrack and SFX stems were not touched. The mp4 was regenerated.
- **Seed / City DNA / key parameters** — Main island seed 6202, five origins as in R2. The fill produced 2579 blocks (Manhattan 275, Venice 1020, Kyoto 239, Paris 175, Santorini 870). Archipelago islands: Grid (Chicago + Manhattan, seed 6203), Canal (Amsterdam + Venice, seed 6209), Courtyard (Fez, seed 6205), Hillside terrace (Lisbon + Santorini, seed 6206) and Radial (Paris, seed 6217). Top-down camera: pitch -89.5°, distance 9500 m. Composite zoom: 5.6 to 14.5 m/px.
- **Entry point + verification method** — `node scripts/verify-reboot-01-parks.mjs`, `verify-reboot-01.mjs`, `verify-reboot-01-g2.mjs`, `verify-reboot-01-m1.mjs`, and `node scripts/video/seg01/verify.mjs`.
- **Result + checked data** — Parks: PASS on all seeds. Reboot-01: 27/27 after the fixture re-record. Before the re-record, `browser-6202-replay` failed with "replay diverged at develop". G2: 8/8. M1: 8/8. SEG01: 30.000 s, 900 frames, 1920 × 1080, 30 fps, H.264 + AAC, -13.2 LUFS, true peak -1.7 dBFS. All 10 checks PASS, and `C:/rv/seg01/verify/sheet.jpg` was refreshed.
- **Screenshots** — Frame at 26.6 s: the fully opened God's-eye archipelago (seed 6202 main island plus seeds 6203/6209/6205/6206/6217, task SEG01-GENESIS-R3):

  ![SEG01 God's-eye archipelago](../assets/screenshots/procedural-mini-world/seg01-genesis-archipelago-after.png)

- **Confirmed** — Every island is a real REBOOT-01 top-down render. Clouds and the UI were hidden at display level only. The islands are separate seeds, so their arrangement on the ocean grid is a composite, labelled `[CONCEPTUAL ARCHIPELAGO]`. The title card is #0a0b0c / #ffffff only.
- **Open issues** — The organic edge was checked through the verify suites and the top-down render only; no dedicated edge-shape metric exists. **Pending verification**: a picture and listening review.
- **Review status** — Pending review.
- **Next single task** — Human review of the revised segment.

### SEG02 — Evolution Through Experimentation

- **Date / Stage / Single question** — 2026-12-01 / Final Review film / Can the eight research stages be presented in an exactly 120.000-second segment with evidence and English narration?
- **Reused files or functions** — SEG01's FFmpeg and WAV helpers, Terrain Seam and WEB-01 browser debug APIs, REBOOT-01 capture routines, and 39 historical stills.
- **Changed files + commit or working-tree state** — Working-tree delivery. Added narration rendering, assembly, verification, [credits](../../scripts/video/seg02/CREDITS.md), stems, and the [PART 02 master](../assets/videos/PART_02_EVOLUTION_THROUGH_EXPERIMENTATION.mp4). Adjusted two title cards to fit the frame.
- **Seed / City DNA / key parameters** — Venice coastal seed 1101 for the terrain-first sequence. Manhattan and Venice on 6202 for the shared plan, with Manhattan seed variants on 6202, 6203 and 6204. The edit uses 132 BPM and 33 shots in eight chapters.
- **Entry point + verification method** — Run the SEG02 evidence check, live capture, overlay render, audio and narration synths, assembly, and `node scripts/video/seg02/verify.mjs`. The verifier reads the MP4 timebase, checks every decoded frame timestamp, measures the encoded AAC audio with EBU R128, and exports `C:/rv/seg02/verify/sheet.jpg`.
- **Result + checked data** — 57 sourced claims and 39 stills passed. Live capture returned Venice network signature B725A28B and a final REBOOT-01 world of 248 blocks with hash b1049e22. All 18 master checks passed, including exact 120.000 s track lengths, 3,600 frames at 30 fps, 1920 × 1080 H.264, 48 kHz stereo AAC, narration in all eight chapters, −16.0 LUFS integrated and −2.9 dBTP. The 33-shot contact sheet was reviewed visually.
- **Screenshots** — Decoded frame at 119.200 s from the closing REBOOT-01 orbit, SEG02, seed 6202, Manhattan at (1408, 2176) m and Venice at (3200, 2432) m.

  ![SEG02 closing frame showing a shared world with Manhattan and Venice](../assets/screenshots/procedural-mini-world/seg02-revised-framework-after.png)

- **Confirmed** — A uniform alpha pixel format prevents the compositor resets that dropped seven frames in the first encode. The final render retains both repaired titles and all eight chapter intervals.
- **Open issues** — **Pending verification** for author and license details of ten legacy Terrain Seam models. Tiny Tokyo has a separate verified embedded credit.
- **Review status** — Pending review.
- **Next single task** — Review PART 02 in the full Final Review film.

### SEG03 — A World in Motion and the Final Review master

- **Date / Stage / Single question** — 2026-12-01 / Final Review film / Can the live prototype demonstrate founding, staged generation, shared growth and street-level exploration in a 60-second closing segment?
- **Reused files or functions** — SEG01 FFmpeg and WAV helpers, SEG02's 132 BPM score and Microsoft Zira Desktop narration treatment, and REBOOT-01's browser controls, world worker and construction shaders.
- **Changed files + commit or working-tree state** — Working-tree delivery. Added [Part 03 production scripts, timeline, credits and stems](../../scripts/video/seg03/CREDITS.md), [the 60-second Part 03](../assets/videos/PART_03_A_WORLD_IN_MOTION.mp4), [its live mix](../assets/videos/PART_03_LIVE_PRESENTATION.mp4), [the 210-second master](../assets/videos/A_CITY_OF_CITIES_FINAL_REVIEW.mp4) and [its live mix](../assets/videos/A_CITY_OF_CITIES_FINAL_REVIEW_LIVE.mp4).
- **Seed / City DNA / key parameters** — Seed 6202. Manhattan cell (10, 8), Venice cell (6, 10), 15 guided waves, clear weather and 1.7 m Explore eye height. The first drag visits an open-water cell and triggers placement feedback before founding.
- **Entry point + verification method** — Run `node scripts/video/seg03/capture.mjs --preflight` against the current browser build and `node scripts/video/seg03/verify.mjs` against the exports. The verifier reads exact MP4 track clocks, checks decoded frame timing, measures AAC loudness and tests for black intervals. It writes both contact sheets.
- **Result + checked data** — The live worker produced 67 built mixed-DNA blocks with each origin's share above 25%. The block closest to the centre of the encounter has 51.58% Manhattan share, 48.42% Venice share and 31 buildings. The camera and DNA Blend display changes retained world hash `33c5ab52`. Both Part 03 cuts measured exactly 60.000 s and 1,800 frames. Both masters measured exactly 210.000 s and 6,300 frames. All four measured −16.0 LUFS with no black intervals of 0.100 s or longer. H.264 payloads match within each pair.
- **Screenshots** — SEG03 final statement at 58.200 s, seed 6202, Manhattan and Venice after 15 waves in clear weather.

  ![SEG03 closing title over the live Manhattan and Venice encounter](../assets/screenshots/procedural-mini-world/seg03-final-statement-after.png)

- **Confirmed** — The edit uses the actual founding and growth geometry. Genesis retimes the prototype's existing reveal and construction shaders. The two 210-second cuts retain the source Part 02 narration, and the live cut changes the mix from 02:30.
- **Open issues** — Human screening of the films remains pending.
- **Review status** — Pending review.
- **Next single task** — Screen the two complete masters.

### REBOOT-01-FINAL-ASSEMBLY — A City of Cities masters

- **Date / Stage / Single question** — 2026-12-01 / Final Review film / Can the three preserved segments play as one continuous 210-second documentary in narrated and presentation versions?
- **Reused files or functions** — The SEG01, SEG02 and SEG03 pictures and eight PCM stems, the original evidence inventory, and the existing FFmpeg and WAV helpers.
- **Changed files + commit or working-tree state** — Working-tree delivery. Added [assembly](../../scripts/video/final/assemble.mjs), [verification](../../scripts/video/final/verify.mjs) and the [companion report](../../scripts/video/final/COMPANION_REPORT.md). Exported [Final Review](../assets/videos/A_CITY_OF_CITIES_FINAL_REVIEW.mp4) and [Live Presentation](../assets/videos/A_CITY_OF_CITIES_LIVE_PRESENTATION.mp4). Archived the prior review master by SHA-256 in the final work directory.
- **Seed / City DNA / key parameters** — 132 BPM. Three chapter ranges at 0–30, 30–150 and 150–210 s. Research dip starts at 114 s, the pickup builds from 122 s, and the live framework arrives at 130 s. End-card credits start at 205.200 s. The closing image uses seed 6202 with Manhattan at (10, 8) and Venice at (6, 10).
- **Entry point + verification method** — `node scripts/video/final/assemble.mjs` and `node scripts/video/final/verify.mjs`. Verification reads integer MP4 clocks, hashes H.264 packet payloads, decodes and scans the picture, measures AAC loudness, and checks decoded audio against the two VO stems. Timestamped contact sheets are in `C:/rv/final/`.
- **Result + checked data** — Both movies and both sets of tracks present 210.000 s. The picture is identical H.264 at 1920 × 1080, 30 fps and 6,300 frames. Audio is stereo AAC LC at 48 kHz. Zero black runs reach 0.100 s. Final Review measures −15.94 LUFS / −1.71 dBTP with both narration stems present. Live Presentation measures −16.01 LUFS / −2.59 dBTP with zero narration. Its loudest three-second window ends at 201.600 s (−11.8 LUFS). The evidence audit matches 57 claims to source text and 39 stills to their archived hashes.
- **Screenshots** — REBOOT-01-FINAL-ASSEMBLY at 207.000 s. Seed 6202, Manhattan and Venice after 15 growth waves, clear weather.

  ![Final end card with the title, author and companion-report credit](../assets/screenshots/procedural-mini-world/reboot-01-final-assembly-end-card-after.png)

- **Confirmed** — The master preserves three narrative chapters. Both music joins carry the score across the picture transitions, and the second mix has no prerecorded narration across the full film.
- **Open issues** — **Pending verification** of historic Terrain Seam model authorship and licences recorded as unresolved in the companion. Full-length human screening remains pending.
- **Review status** — Pending review.
- **Next single task** — Screen the published final masters.

### REBOOT-01-ARCHIVE — Final review documentation and public entry points

- **Date / Stage / Single question** — 2026-12-16 / REBOOT-01 final submission / Can a reviewer reach the film, playable world, research evidence and disclosures from the public submission?
- **Reused files or functions** — Final Review Film Companion, REBOOT-01 technical architecture, archived experiment reports and runtime captures, the site’s Files & Notes reader, and the Firebase Hosting workflow.
- **Changed files + commit or working-tree state** — Added the [submission links](../../SUBMISSION_LINKS.md), [learning journey](./LEARNING-JOURNEY.md) and [debug layers guide](./DEBUG-LAYERS.md). Updated both README tables of contents, the midterm access note, [attributions](../../ATTRIBUTIONS.md), and the Film, Play, Research and Archive routes.
- **Seed / City DNA / key parameters** — The Research feature shows the REBOOT-01 shared-plan comparison on seed 6202 with Manhattan and Venice and a 40 m lattice. The guides record each historical experiment’s own parameters.
- **Entry point + verification method** — Open the [site](https://gameeeee-zc626.web.app) and [repository](https://github.com/Peterrr294/Peter_Chen_Gamingggg). Run `node scripts/verify-markdown-links.mjs` and `npm run build`. Use the browser to exercise the review routes and their document targets.
- **Result + checked data** — The Markdown checker scanned 261 files and found zero broken local targets. The Vite production build succeeded. Edge verified the review links, keyboard focus and layout at 1440, 1024, 768 and 390 px. The browser loaded all five linked documents, played the 210 s film at the final chapter, and loaded the REBOOT-01 canvas. The Research route features the capstone and retains the earlier research entries in the archive.
- **Screenshots** — REBOOT-01-ARCHIVE at 1440 × 900. The Research page uses the SEG02 capture from seed 6202 with Manhattan and Venice on the shared plan.

  ![Research page with the final review reading order and the REBOOT-01 shared-plan comparison](../assets/screenshots/procedural-mini-world/reboot-01-archive-research-after.png)

- **Confirmed** — The final review documents connect design decisions to recorded experiments, working source and named assets.
- **Open issues** — Historical model authorship and licences marked unresolved in the attribution register remain **Pending verification**.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### WEB-02 — Game-first landing page and three-tab navigation

- **Date / Stage / Single question** — 2026-12-16 / REBOOT-01 final submission / Does the first page explain the final game and lead a visitor into playing it, with no more than three navigation tabs?
- **Reused files or functions** — `site.js` router and sections table, `web-pages.js` (`finalReviewLinks`, `showFilm`, archive cards), `web.css` visual system, existing REBOOT-01 runtime captures.
- **Changed files + commit or working-tree state** — `index.html` (nav reduced to Play / Film / Archive; separate Archive link removed), `site.js` (new `#home` landing; old procedural film moved to `#tour`; `#home?stage=…` and `#home?city=…` redirect to `#tour`; tab highlight by `nav`), `web-pages.js` (`showHome`, consolidated `showArchive` with an "Earlier course experiments" section), `web.css`. Committed on `experiment/procedural-growing-world`.
- **Seed / City DNA / key parameters** — Hero capture: seed 6202 with all twelve DNAs founded. No generator changed.
- **Entry point + verification method** — <https://gameeeee-zc626.web.app>. `npm run build`, `node scripts/verify-markdown-links.mjs`, and a headless Edge check against `vite preview` at 1440 and 390 px.
- **Result + checked data** — Build succeeded; 261 Markdown files, zero broken targets. Edge 40/40: 3 nav links; `#home` introduces REBOOT-01 with a three-step guide; Start Playing opens `#play` and renders the REBOOT-01 canvas; `#film`, `#archive` and nine legacy routes resolve with the correct active tab; zero horizontal overflow; zero console or page errors.
- **Screenshots** — WEB-02 at 1440 × 900, seed 6202, twelve DNAs.

  ![Landing page with the game introduction, Start Playing button and three-step guide](../assets/screenshots/procedural-mini-world/web-02-landing-home-after.png)

- **Confirmed** — The landing page leads with the final game; earlier experiments stay reachable from Archive.
- **Open issues** — None found in the checks above.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### WEB-03 — Linear-style redesign, universal Back and reading-first documents (2026-12-16)

- **Question** — Can a visitor understand the site in 3 seconds, read the Learning Journey comfortably, and leave any sub-page with one Back button?
- **Changes** — `index.html` loads only `web.css` (a new self-contained light system: `#FAFAFA` canvas, white sheets, 8 % hairlines, system sans, 220 ms fade-and-rise view transition, reduced-motion support). `site.css` and `typography.css` are unchanged because about 20 archived experiment pages still use them. `site.js`: a `← Back` page bar on every route except `#home` (`history.back()` when an in-site entry exists, otherwise `#home` for Play/Film/Archive and `#archive` for everything else); note-to-note links and the file picker become hash navigations so Back works between documents; the file picker, Source view and download fold into "All project files". `web-pages.js`: landing reduced to title, one sentence, one `Play` button, two quiet links and one capture; Archive is a five-document list with all earlier work in one closed fold (including Submission Links); Film keeps the video and chapter chips. `markdown-viewer.js`: image-only paragraphs become captioned figures; Mermaid uses a high-contrast light theme. New `scripts/verify-web-03.mjs`.
- **Seed / City DNA / key parameters** — Hero capture: seed 6202, all twelve DNAs. No generator changed.
- **Entry point + verification method** — `npm run build`, `node scripts/verify-markdown-links.mjs`, `node scripts/verify-web-03.mjs http://localhost:4173 --capture` (headless Edge, `vite preview`, 1440 × 900 and 390 × 844).
- **Result + checked data** — Build succeeded; 261 Markdown files, zero broken targets. Edge 38/38: 3 nav tabs and one primary CTA above the fold; Play renders the REBOOT-01 canvas and Back returns to `#home`; Film is 210 s and the 0:30 chip seeks to 30 s; Archive shows 5 documents with the fold closed; Learning Journey renders on a 740 px white sheet at 17 px / 1.75 (16 px on mobile), Mermaid SVG present, 3 of 3 images loaded with captions, no horizontal overflow; note → note → Back → Back returns to Learning Journey then `#archive`; a directly opened document falls back to `#archive`; Submission Links opens from the fold; the Google sign-in button becomes ready on `#miniWorld`; zero main-site console errors. Sign-in itself (popup) was not exercised: **Pending verification** with a real account.
- **Screenshots** — 1440 × 900, seed 6202.

  ![Redesigned landing page with title, one sentence, Play button and REBOOT-01 capture](../assets/screenshots/procedural-mini-world/web-03-linear-redesign-after.png)

  ![Learning Journey on a centred white reading sheet with Back and a Mermaid diagram](../assets/screenshots/procedural-mini-world/web-03-learning-journey-after.png)

- **Confirmed** — Every sub-page has Back; documents are readable at desktop and phone widths.
- **Open issues** — `scripts/verify-procedural-film.mjs` home-navigation checks still expect the pre-WEB-02 four-tab header and the old Files background colour; they were already stale before this task.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### WEB-04 — Sticky Back bar and step-by-step screenshots in the core docs (2026-12-16)

- **Question** — Does Back stay reachable while a reader scrolls a long document, and do the core docs show the real captures behind each step?
- **Changes** — `web.css`: `.page-bar` is `position: sticky` at `top: var(--header)` (56 px) under the already sticky header, with a frosted `blur(12px)` background; `html` gets a matching `scroll-padding-top`. No ancestor sets `overflow` on document pages. `REBOOT-01-TECHNICAL-ARCHITECTURE.md`: 15 existing captures embedded across terrain, placement, network, zoning/slope, morphology, flora, agents, weather and variants; the Mermaid diagram is now one vertical spine with short labels. `LEARNING-JOURNEY.md`: 3 → 8 captures (05.1 chain, WORLD-04 terrain seam, 07.1 Invasion and Fusion, GROWTH-01C seam stall, REBOOT-01-M1 12-city world). `DEBUG-LAYERS.md`: 2 → 8 inline captures (Slope & Cliffs, DNA share trace, Weather Debug, Zones, Agents and Debug Flow, Agent Vision, Growth Trace). `scripts/verify-web-03.mjs`: sticky check after an 800 px scroll and an image-load check for the three docs.
- **Seed / City DNA / key parameters** — All embedded captures are existing files; seeds and DNAs are recorded in each caption. After capture: seed 6202 doc page, 1440 × 900, scrolled 1,600 px. No generator changed.
- **Entry point + verification method** — `node scripts/verify-markdown-links.mjs`, `npm run build`, `node scripts/verify-web-03.mjs` (headless Edge, `vite preview`, 1440 × 900 and 390 × 844).
- **Result + checked data** — Links: 261 files, zero broken targets. Build succeeded. Edge 46/46: after `scrollTo(0, 800)` the header top is 0 and the Back bar top is 56 px at both widths, with Back on top of the hit test; architecture 15/15, Learning Journey 8/8 and Debug Layers 8/8 images load. Architecture Mermaid labels render at an effective 15 px (previously the wide left-to-right chart scaled down).
- **Screenshots** — ![REBOOT-01 Technical Architecture scrolled 1,600 px with the header and Back bar pinned at the top](../assets/screenshots/procedural-mini-world/web-04-sticky-back-after.png)
- **Confirmed** — Back stays pinned on long documents; every embedded image is a real capture from the archive.
- **Open issues** — No DNA Blend shader capture exists; Debug Layers uses the Manhattan–Venice share trace instead and says so. **Pending verification:** a dedicated DNA Blend capture.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### WEB-05 — Living hero loop, clearer theme and landing motion (2026-12-17)

- **Question** — Can the landing page say what the project is in 3 seconds and show it alive, instead of a flat capture with app sidebars?
- **Changes** — New `scripts/video/hero/build-hero-loop.mjs` cuts `docs/assets/videos/hero-loop.mp4` from the existing pure-3D REBOOT-01 film frames (seg03 `world`, seg01 `opening`, `island`, `man-grow`, seg03 `city-manhattan`, `city-venice`): finished multi-city island → clouds over the empty island → cities fill it → Manhattan rises → skyline sweep → Venice canals, 0.5 s crossfades, and the head of the first shot re-appended so the last frame flows into the first. Poster `web-05-hero-poster.jpg` is the loop's first frame. No UI or text overlay is added; only the app's in-world city labels remain. `web-pages.js`: eyebrow "A procedural urban world", title, theme line "Twelve urban identities grow, collide, and blend on one shared island.", five city pills + "+7 more", `Play →`, and the hero `<video autoplay loop muted playsinline>` with poster; a pointer-tilt helper (fine-pointer desktops only) writes `--rx/--ry/--mx/--my` once per animation frame. `web.css`: staggered entrance (eyebrow → title → theme → pills → Play → links → hero frame), 3D tilt with a soft-light radial sheen, an 8 s breathing three-colour glow behind the frame, pill lift, a Play sheen sweep and arrow nudge, underline grow on quiet links. Under `prefers-reduced-motion: reduce` the video does not autoplay (poster stays), the tilt is not attached and all animations are off. `site.js` passes no image map to `showHome`. `scripts/verify-web-03.mjs`: hero video, HTTP, tilt and reduced-motion checks; captures `web-05-hero-motion-after.png`.
- **Seed / City DNA / key parameters** — Source frames: seed 6202 (Manhattan, Venice, Kyoto, Paris, Santorini founded; twelve DNAs available). Video: 1600 × 900, 30 fps, H.264 High, yuv420p (TV range), CRF 24, max 4 Mbit/s, GOP 2 s, silent, `+faststart`; 11.20 s, 5.75 MB (5,750,657 B). Tilt: ±3° X, ±4° Y. No generator changed.
- **Entry point + verification method** — `node scripts/video/hero/build-hero-loop.mjs` (frames from `C:/rv`, outside the repository; override with `HERO_SRC`), `node scripts/verify-markdown-links.mjs`, `npm run build`, `node scripts/verify-web-03.mjs http://localhost:4173 --capture` (headless Edge, `vite preview`, 1440 × 900, 390 × 844, plus a reduced-motion context).
- **Result + checked data** — Loop seam checked by comparing the last and first decoded frames (same view). Edge 54/54: at both widths the hero `<video>` is muted, looped, inline, without controls, with poster, and reaches `readyState` 4 (11.20 s, 1600 × 900); HEAD on the hashed `hero-loop-*.mp4` returns 200 `video/mp4` 5,750,657 B and media requests return 206/200; hovering at 1440 px adds `is-tilting` with `--ry` 2.40°; with reduced motion the video is paused on the poster, no tilt, no glow or entrance animation; all WEB-03/04 checks (Play, Film, Archive, Back, sticky bar, doc images, sign-in button, zero console errors) still pass.
- **Screenshots** — 1440 × 900, seed 6202, after entrance animations settle.

  ![Landing page with the theme line, city pills, Play button and the living hero loop](../assets/screenshots/procedural-mini-world/web-05-hero-motion-after.png)

- **Confirmed** — The cover is a moving 3D world with no app UI; the theme is stated in one line above the fold.
- **Open issues** — Autoplay on iOS Low Power Mode may stay on the poster (browser policy): **Pending verification** on a real device.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### ZFIGHT-01 — Clipping and depth-fighting flicker in REBOOT-01, settled and during growth (2026-12-17)

- **Question** — Why do surfaces clip and flicker in REBOOT-01 (World, City, Explore and the construction animation), and can every cause be removed without changing the World?
- **Root causes found** —
  1. **Depth precision:** fixed camera `near = 1 m`, `far = 40 km`. At World altitude (7 km) one depth step was about 3 m; at City range about 0.13 m, so the 1–20 cm ground layers fought.
  2. **Block plates cut by terrain:** plates were a few flat triangles between polygon corners at `heightAt + 0.18 m`. The drawn terrain (6 m triangles of `shoreY`) rose through them on convex ground: 6.5% of the plate surface on seed 6202, up to 0.9 m.
  3. **Road ribbons cut by terrain:** one flat quad per edge. Terrain came through on 0.05% of road surface (seed 6202, up to 0.61 m) and 0.74% (seed 6203, up to 1.66 m).
  4. **World LOD:** the 18 m World terrain index rose above the 6 m surface that roads and plates rest on (plates 0.3–0.9% of their surface, up to 0.89 m).
  5. **Growth animation:** the building shader mapped every vertex above `aY0 + 0.35` to exactly that plane at `k = 0`. For 0.3 s and more, every roof, parapet, cornice and rooftop piece of a new building lay on one plane and z-fought. Wall bottoms also floated 0.17 m above the plate once built.
  6. **Park layers:** drawn 5 mm apart (0.19–0.22 m), which is below one depth step.
  7. **Cornice bands on party walls:** the 0.38 m cornice top strip was coplanar with an equal-height neighbour's roof.
  8. **Shadow shimmer:** the shadow frustum followed the camera target continuously, so shadow edges were re-sampled at sub-texel offsets while panning.
  9. **Rise clipping:** when a world loads, the terrain rises from −18 m through already-committed roads, plates and buildings.
  10. **Overlay holes:** frontier, zone and hover quads were draped only at their corners, so terrain bumps cut holes in them.
- **Changes (render-only; no World signature input touched)** —
  - New `experiments/reboot-01/core/surface.js`: `renderedY` gives the exact drawn terrain triangle height. `clipToRaster` / `drapeTriangle` clip a ground triangle against the raster's x, z and anti-diagonal lines, so each piece lies inside one terrain triangle and is lifted from `max(heightAt, renderedY)`.
  - `core/mesh.js`: plates and park layers are draped. Park layers are drawn 2 cm apart (0.21–0.33 m) while keeping their generator `yOff`. Parcel lines, coping, tree pits, benches and civic bases use the same ground. Band edges along an equal or taller neighbour are skipped.
  - `render.js`:
    - The camera `near` plane follows the camera's height above ground (3%, 0.5–250 m).
    - The shadow frustum snaps to whole light-space texels.
    - Growth shader: `p.y = aY0 + min(h, 0.4) + max(h − 0.4, 0) · (0.05 + 0.95k)`. Faces never collapse onto one plane, and the settled geometry is exact.
    - `carveRoadBed` lowers the three nodes of every drawn terrain triangle that overlaps a road triangle in plan to 0.1 m under it. The overlap uses a 2D separating-axis test. `clearWorld` restores the original heights.
    - `lodSink` gives each World-LOD vertex a sink, so the 18 m mesh stays at or below the 6 m surface. Both meshes split cells on the same anti-diagonal.
    - Committed geometry and scatter stay hidden until the island has risen.
    - Overlay quads are draped and use a polygon offset.
    - Four unguarded `toNonIndexed()` calls (the boat hull in `render.js`, the icosahedron in `wind.js`) raised console warnings; they are now guarded.
  - New `scripts/capture-reboot-01-zfight.mjs`.
- **Seed / City DNA / key parameters** — Seed 6202 (Node probe also 6203). Browser: Venice and Paris founded, 4 waves, then 1 wave frozen mid-growth. World hash `efd1454b` (124 blocks), identical before and after.
- **Entry point + verification method** — `node scripts/verify-reboot-01.mjs`, `-parks`, `-g2`, `-h2`, `-m1`. `node scripts/capture-reboot-01-zfight.mjs after|before`: headless Edge, Vite, flicker metric. The renderer clock is frozen, the frame is re-rendered with the camera nudged 1–4 mm along its view axis, and pixels changing by more than 40/255 are counted. The before run uses the same script on the previous code. A temporary Node probe (removed) sampled every horizontal plate and road triangle against the drawn terrain.
- **Result + checked data** —
  - Node: 27/27 (`verify-reboot-01`), parks 3/3, g2 8/8, m1 8/8, h2 passes (0 carriageway penetrations, 0 clipped windows). All replay and hash checks are unchanged.
  - Terrain within 5 cm of or above a surface (seeds 6202 / 6203), after the fix: plates 0 of 1.50 M / 1.55 M samples; roads 0 of 178 k / 176 k samples (6 m and 18 m meshes).
  - Edge 5/5, 0 page, console or WebGL errors. Flicker pixels, worst of 4 nudges at 1600 × 720:

    | View | Before | After |
    | --- | --- | --- |
    | World 7 km | 1244 | 37 |
    | World oblique | 40 | 0 |
    | City Venice | 77 | 9 |
    | City Paris | 87 | 34 |
    | Explore | 15 | 12 |
    | Mid-growth | 61 | 25 |

  - The remaining ≤ 37 px are antialiased silhouette edges.
  - Camera `near`: World 210 m, City 7–17 m, Explore 0.5 m.
  - In the frozen growth frame, 81% of the wave's building vertices are between `k = 0` and `1`, and 3.4% of pixels differ from the same view fully built.
  - Plate triangle count grows about 42 × (seed 6202: 3,568 → 150,721).
  - `npm run build` passes.
- **Screenshots** — City view, seed 6202, Venice and Paris, Painterly:

  ![REBOOT-01 Paris and Venice in City view after the depth and clipping fixes](../assets/screenshots/procedural-mini-world/reboot-01-zfight-fix-after.png)

  Frozen mid-growth frame, same world, camera 420 m at −32°, clock = median building birth of the wave + 0.6 s:

  ![REBOOT-01 mid-growth frame with buildings rising cleanly through the plates](../assets/screenshots/procedural-mini-world/reboot-01-growth-anim-clean.png)

- **Confirmed** — Ground layers no longer interpenetrate the drawn terrain in City or World LOD. Growth frames never collapse faces onto one plane. World, City, Explore and growth flicker are reduced to the antialiasing noise floor. The World is unchanged.
- **Open issues** — Harbour and island-infrastructure pieces on the 12 m coastal skirt were not probed numerically (visual check only). Road carving lowers terrain nodes up to one cell beside a narrow road on cross-slopes, which reads as a small cut bank. The flicker metric measures depth fighting under camera motion, not human perception: **Pending verification** by a reviewer on a real GPU and display.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### WEB-06 — Immersive landing cover, SVG brand mark and a hero loop from the fixed renderer (2026-12-17)

- **Question** — Can the cover feel immersive (the living world first, everything else behind the tabs), with a quiet header and a designed mark instead of plain corner text, and a hero video recorded from the ZFIGHT-fixed REBOOT-01 (`7e953d7`)?
- **Changes** — New `scripts/video/hero/capture-hero.mjs`: starts its own Vite server on 4485 (stopped in `finally`), records seed 6202 in cinema mode (Painterly + Atmosphere, every DOM layer hidden, 1600 × 900): `opening` (empty island under clouds), `man-grow` (Manhattan founded, three waves), `island` (Venice, Kyoto, Paris, Santorini founded, Convert All to City (DNA) to 2,494 blocks), `world` (finished island sweep), `city-manhattan`, `city-venice`; then runs the ZFIGHT-01 frozen-clock flicker probe at the hero poses (`--probe-only` also writes diff masks). `build-hero-loop.mjs` now cuts from these frames. `index.html`: `.brand` is a 24 × 24 SVG emblem (island outline, one city grid, one canal crossing it, one founding origin) with `aria-label="A City of Cities"`; a light tracked wordmark shows on inner desktop pages only. `web-pages.js`: `#home` is a full-bleed cover (video `object-fit: cover` behind a `rgba(11, 15, 20, .35)` → `.72` scrim), centred title, theme line, `Play →`, `Watch the 3:30 film · Docs`, a small capture caption; eyebrow, city pills and the framed tilt card are removed; a slow pointer drift of the backdrop (fine pointers only) replaces the tilt. `web.css`: on `#home` the header is fixed, transparent, borderless, no blur, nav and mark in white 0.68–0.72 brightening on hover; inner pages keep the light surface, frosted sticky header and sticky `← Back` bar. `verify-web-03.mjs`: cover, header, brand, drift and inner-page checks.
- **Seed / City DNA / key parameters** — Seed 6202; Manhattan, Venice, Kyoto, Paris, Santorini (blocks 340 / 696 / 285 / 108 / 1,065). Video: 1600 × 900, 30 fps, H.264 High, CRF 24, max 4 Mbit/s, silent, `+faststart`; 9.73 s, 5.10 MB (5,096,426 B). Poster `web-05-hero-poster.jpg` (first loop frame, 245 kB). No generator or renderer changed.
- **Entry point + verification method** — `node scripts/video/hero/capture-hero.mjs`, `node scripts/video/hero/build-hero-loop.mjs`, `node scripts/verify-markdown-links.mjs`, `npm run build`, `node scripts/verify-web-03.mjs http://localhost:4173 --capture` (headless Edge, `vite preview`, 1440 × 900, 390 × 844, reduced motion).
- **Result + checked data** — Capture: 0 page errors. Links: 261 files, 0 broken. Build: 0 errors. Edge 65/65: at both widths the cover is full-bleed (page 0 px from the top, video covers the viewport), scrim 0.35 → 0.72, header fixed / transparent / 0 px border / no blur / nav `rgba(255,255,255,0.68)`, brand is the 24 px SVG with no corner text and brightens to white on hover, the hero video reaches `readyState` 4 and HEAD returns 200 `video/mp4` 5,096,426 B; inner pages are light (`rgb(250,250,250)`) with the sticky frosted header and Back bar; reduced motion keeps the poster; zero console errors. Contact sheet and loop seam checked visually (same view at the wrap).
- **Flicker probe (hero poses, camera nudged 1–4 mm, clock frozen; re-render baseline 0 px)** — Venice 520 m: 15 px worst (0.001%). World 6,300 m: 822 px (0.057%). Manhattan 640 m: 1,045 px (0.073%). Diff masks show two residual depth-fighting sources the ZFIGHT-01 poses (Venice / Paris) did not cover: (1) the Manhattan park cross paths are pushed at `yOff 0.22`, the same layer as the meadow under them (`core/blockGeometry.js` park design), so they are coplanar; (2) roof-level detail in the Kyoto / Santorini districts at World distance, where the depth step is about 1.8 cm.
- **Screenshots** — 1440 × 900, seed 6202, after the entrance settles.

  ![Immersive landing cover: full-bleed hero loop, quiet header with the SVG mark, centred title and Play](../assets/screenshots/procedural-mini-world/web-06-immersive-hero-after.png)

- **Confirmed** — The cover is immersive and the header is quiet; the mark replaces the corner text; the hero loop comes from the fixed renderer with no app UI.
- **Open issues** — The two residual depth-fighting sources above are still in the renderer and therefore faintly in the Manhattan shots of the loop: **Pending verification** of a render-only fix (separate park cross paths from the meadow layer; roof detail precision at World distance). Autoplay under iOS Low Power Mode: **Pending verification** on a real device.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### WEB-07 — True 4K hero loop with cinematic shots, and the two residual depth-fighting sources fixed (2026-12-17)

- **Question** — Can the landing background be crisp 4K (3840 × 2160) with more dynamic shots, after removing the two residual depth-fighting sources WEB-06 left open?
- **Root causes found** —
  1. **Manhattan park cross paths:** pushed at `yOff 0.22`, the same park layer as the meadow, so both were drawn at the same lift and were coplanar.
  2. **"Roof detail" at World range (Kyoto / Santorini):** a pool-toggle probe showed that hiding the plate pool cut the World-range flicker from 21 to 2 px (Kyoto) and from 139 to 2 px (Santorini). The cause was the plate material's `polygonOffsetFactor: -1`. At World range one pixel covers about 5 m of ground, so the slope term pulled plates metres toward the camera and tied them with low building-pool detail (wall bases, tree pits, planters). Kyoto eaved soffits also met their roof facets exactly at the eave line (a minor share).
- **Changes (render-only; no World signature input touched)** —
  - `core/blockGeometry.js`: grid-parks cross paths `0.22 → 0.23` (one park layer above the meadow); the pond rim and grove bed move `0.23 → 0.24`, so only the path-coloured plaza shares the path layer.
  - `core/mesh.js`: eaved soffits hang `EAVE_DROP = 0.22 m` below the eave line, and a tile-coloured fascia closes the drop.
  - `render.js`: plate material polygon offset `factor -1 / units -1` → `factor 0 / units -2`.
  - `scripts/video/hero/capture-hero.mjs` (rewritten): a native 3840 × 2160 viewport (renderer pixel ratio 1, canvas verified 3840 × 2160). An init script puts `performance.now` and `requestAnimationFrame` on a controllable clock. Setup runs on the real clock. Each recorded frame then advances the page clock by exactly 1/30 s, runs one app frame (agents, clouds, water, growth shader) and reads the canvas (JPEG 0.95). The result has no dropped frames and no real-time speed-up.
    - Founding pins are hidden while recording.
    - Shots: `world` (five-city island orbit under the drifting cloud deck, 108 frames), `grow` (Manhattan, four waves landing mid-shot, clock × 1.35, 96 frames), `manhattan` (low flyover through the tower core, pitch −11° → −15°, 90 frames), `venice` (low glide over canals and bridges with boats, 90 frames).
  - `build-hero-loop.mjs`: 3840 × 2160, all clips at speed 1, CRF 20 with a 36 Mbit/s cap (`-maxrate 36M -bufsize 72M`), `-level 5.1`, 4K poster at `-q:v 2`.
  - `scripts/verify-web-03.mjs`: new check that the video is 3840 × 2160.
- **Seed / City DNA / key parameters** — Seed 6202. Manhattan, Venice, Kyoto, Paris and Santorini (blocks 328 / 696 / 285 / 108 / 1,065; 2,482 in total). Painterly + Atmosphere + Agents, `weather=clear`.
  - Video: 3840 × 2160, 30 fps, H.264 High, 10.80 s, 34.6 Mbit/s, 46.78 MB (46,781,824 B), silent, `+faststart`.
  - CRF 20 alone gave 72.9 MB (54 Mbit/s), above the 60 MB limit, so the cap was added.
  - Poster `web-05-hero-poster.jpg`: 3840 × 2160, 2.02 MB.
- **Entry point + verification method** —
  - `node scripts/verify-reboot-01.mjs`, `-parks`, `-g2`, `-m1`.
  - The WEB-06 flicker probe at the same three hero poses, 1600 × 900 (frozen clock, camera nudged 1–4 mm, pixels changing > 40/255).
  - `node scripts/video/hero/capture-hero.mjs`, then `build-hero-loop.mjs`.
  - `node scripts/verify-markdown-links.mjs`, `npm run build`, `node scripts/verify-web-03.mjs http://localhost:4173` (`vite preview`).
- **Result + checked data** —
  - Node: 27/27, parks 3/3 (every `yOff` still in 0.19..0.22), g2 8/8, m1 8/8. Replay hashes are unchanged.
  - Flicker, worst of 4 nudges at 1600 × 900, same poses as WEB-06:

    | Pose | WEB-06 | After paths + soffit | After plate offset |
    | --- | --- | --- | --- |
    | World 6,300 m | 822 | 794 | 75 |
    | Manhattan 640 m | 1,045 | 322 | 275 |
    | Venice 520 m | 15 | 14 | 12 |

  - The Manhattan mask no longer shows the park paths. The remaining dots are scattered far-field detail 1.5–3 km from the camera.
  - 4K capture: 0 page errors. Flicker at the new end poses, 3840 × 2160: world 728 px (0.009%), Manhattan flyover 3,229 px (0.039%), Venice 108 px (0.001%).
  - Links: 261 files, 0 broken. Build: 0 errors.
  - Edge 67/67: the video plays at 3840 × 2160 (`readyState` 4, 10.80 s), HEAD 200 `video/mp4` 46,781,824 B, zero console errors at 1440 px and 390 px.
  - Seam checked visually: the last frame returns to the opening island view.
- **Screenshots** — Poster, the first loop frame (3840 × 2160, seed 6202, five cities, Painterly + Atmosphere):

  ![4K hero poster: the five-city island under drifting clouds](../assets/screenshots/procedural-mini-world/web-05-hero-poster.jpg)

- **Confirmed** — The hero loop is true 4K at 30 fps with smooth motion. Both residual depth-fighting sources from WEB-06 are removed, and the World pose flicker is down by 91%.
- **Open issues** — The 46.8 MB file is about 9 × the WEB-06 loop, so first play on slow mobile links waits longer behind the poster; a lighter mobile source is **Pending verification**. The far-field flicker at the low Manhattan pose is at the depth-precision limit, not a coplanar pair. Perceived quality on a real 4K display: **Pending verification**.
- **Review status** — Pending review.
- **Next single task** — Instructor review of the public final submission.

### PLAN-01 — Readable figure-ground 2D Plans for all 12 City DNA cards (2026-12-17)

- **Question** — The 2D Plan behind each city card was too crude (Santorini showed a random white polygon in the caldera). Can every card show a readable plan that is recognisable as its city?
- **Changes** —
  - `experiments/reboot-01/planCartography.js` was rewritten. The renderer is still `drawCityPlan(cv, city)` (`main.js` is its only caller); `chunkPreview.js` is unchanged.
  - A shared cartographic kit draws on a 256-unit logical frame with north up. It provides:
    - figure-ground masses with a fixed south-east cast shadow, and Nolli-style carved streets;
    - waterlined coasts, and rivers drawn as cased centre-lines so forks join cleanly;
    - parks with tree canopies, tree-lined boulevards and rail symbols;
    - contour, hachure and bathymetry lines, and halo labels.
  - A common frame adds a double neatline, a north arrow, a scale bar (each plan has its own metres-per-frame) and a cartouche with the city name and its morphology.
  - Each of the 12 cities has its own plan:
    - Manhattan: 29°-rotated Commissioners' Grid, Broadway diagonal with bowtie squares, Central Park, Greenwich Village, Hudson and East rivers, midtown towers.
    - Chicago: Y-shaped river fork with bascule bridges, Loop blocks with alleys and the elevated Loop, Grant and Millennium Parks, Lake Shore Drive, Navy Pier, Willis Tower.
    - Barcelona: chamfered Eixample blocks with inner courtyards, the Diagonal, Gran Via, Glòries, Sagrada Família, Ciutat Vella, La Rambla, Barceloneta.
    - Paris: étoiles at Étoile, Nation, Italie and République, the grands boulevards, the Seine with Île de la Cité and Île Saint-Louis, perimeter blocks with light courts, Tuileries, Champ de Mars and Eiffel Tower, Luxembourg.
    - Venice: fish-shaped island, reverse-S Canal Grande with the Rialto and Accademia bridges, a rii mesh, calli, campi, Piazza San Marco and the Basilica, Giudecca, Arsenale, railway causeway.
    - Amsterdam: four canal rings, narrow canal houses back to back around garden strips, radial streets and bridges, Amstel, IJ and Centraal Station, Dam, Vondelpark.
    - Santorini: concentric caldera with a depth gradient and soundings, banded volcanic cliff, whitewashed clusters on the rim and in cave houses, nine blue domes, the Karavolades zig-zag steps, old port, cable car, vineyards. There is no polygon in the water.
    - Lisbon: Baixa grid, Praça do Comércio, Rossio, Alfama mesh under the Castelo with contours, Bairro Alto grid, Avenida da Liberdade, Tram 28, the Tagus.
    - Kyoto: Heian-kyō grid of machiya blocks (narrow plots, moss-garden cores), Kamo-gawa with the Takano confluence, Gosho, Nijō-jō moats, Hongan-ji, Gion, Higashiyama.
    - Tokyo: fine-grain patchwork fabric, Yamanote loop with stations, Imperial Palace moat, radial arterials, Meiji Jingu, pocket shrines with torii, Sumida-gawa, Tokyo Bay.
    - Fez: walled medina with bastions and Bab Boujloud, souk spines, branching dead-end derbs, riad courts, Al-Qarawiyyin, Chouara tannery vats, Oued Fes.
    - Singapore: Marina Bay, CBD podium-tower clusters, Marina Bay Sands, Gardens by the Bay, Singapore River, Fort Canning, Padang, tree-lined avenues, park connectors, two MRT-linked town centres.
  - `main.js`: the plan canvas is now 1024 px (was 512), and the footer text changes to "Figure-ground plan · procedural, no map tiles".
  - New script `scripts/capture-reboot-01-2d-plans.mjs`, which reuses the Playwright + Vite pattern on port 4547.
- **Seed / City DNA / key parameters** — Seed 6202 (app). The plans use their own per-city RNG, seeded from the city id. All 12 built-in DNAs. Custom cities fall back to their template's plan. There are no external images; all plans are drawn by code.
- **Entry point + verification method** — `node scripts/capture-reboot-01-2d-plans.mjs` (headless Edge). It opens REBOOT-01, single-clicks each of the 12 cards, waits for the 2D Plan modal, reads the canvas the modal drew and composes a 4 × 3 contact sheet. Also `node scripts/verify-reboot-01.mjs`, `npm run build` and `node scripts/verify-markdown-links.mjs`.
- **Result + checked data** — The modal opened for all 12 cards, each with a 1024 px canvas. 0 console or page errors. verify-reboot-01: 27/27. Build: 0 errors. Each plan draws in about 5–55 ms.
- **Screenshots** — Contact sheet, seed 6202, all 12 City DNAs, PLAN-01:

  ![The 12 City DNA 2D Plans as opened from the card modal](../assets/screenshots/procedural-mini-world/reboot-01-2d-plans-12cities.png)

- **Confirmed** — All 12 plans render in the real modal and show each city's identifying morphology.
- **Open issues** — The plans abstract real morphology at a schematic scale and are not surveyed maps. Whether each city is recognisable is a visual judgement for the reviewer: **Pending verification** by the user.
- **Review status** — Pending review.
- **Next single task** — User review of the 12 plans.

### PLAN-02 — Strict Nolli figure-ground redesign of the 12 City DNA 2D Plans (2026-12-17)

- **Question** — User feedback on PLAN-01: the plans still read like "a tangle of spaghetti". Can a strict architectural figure-ground (Nolli) representation make each city's structure legible at a glance?
- **Changes** —
  - `experiments/reboot-01/planCartography.js` was rewritten again; the interface `drawCityPlan(cv, city)` and its only caller `main.js` are unchanged.
  - Strict palette: ground / public void `#F6F4EE`, built mass `#18191C`, water `#C8D6E2` with one slate edge line, parks `#E3EBE0`; Santorini bathymetry `#9EB5CA` to `#B9CAD8` and cobalt `#2563EB` dome accents only.
  - Removed: cast shadows, block outlines, window dots, tree canopies, waterlining, hachures, curved jittered lanes, vignette and most labels.
  - New kit: `rgrid` (rotated block grids with optional chamfer and inset courts), `fabric` (solid mass carved by a straight, lightly jittered street lattice with optional perimeter courts), `inset` (convex polygon inset for courts), and quay-void rivers so water always meets ground, never a cut block.
  - Per city: Manhattan rotated avenue grid, Central Park void and Broadway cut (now drawn at 1.5x); Chicago Loop grid with alleys, Y-shaped river, Grant Park and lakefront; Barcelona chamfered octagon blocks with courts, Diagonal, Gran Via, Ciutat Vella and La Rambla (north arrow rotated 45 degrees because the plan is grid-up); Paris perimeter blocks with courts, four star squares, grands boulevards, Seine and the two islands; Venice dense mass, Canal Grande, rii, campi and Piazza San Marco; Amsterdam horseshoe canal rings with canal-house strips around garden bands, radial streets and the Amstel; Santorini stepped bathymetry, terraced cliff, rim rows cut by stair lanes, blue domes; Lisbon Baixa grid with courts, Praca do Comercio void, Alfama mesh, Castelo; Kyoto machiya blocks with inner courts, Kamo-gawa confluence, Gosho and Nijo-jo; Tokyo fine grain organised by the palace moat, radial and ring arterials and the Yamanote corridor; Fez walled medina with branching derbs, riad courts and Al-Qarawiyyin; Singapore CBD podium blocks, Marina Bay, Marina Bay Sands, Gardens by the Bay and green corridors.
  - Labels: at most 3 per plan; frame reduced to one thin neatline, a simple north arrow, scale bar and cartouche.
- **Seed / City DNA / key parameters** — Seed 6202 (app). Per-city RNG seeded from the city id. All 12 built-in DNAs. Manhattan span corrected to 4000 m for the 1.5x drawing.
- **Entry point + verification method** — `node scripts/capture-reboot-01-2d-plans.mjs` (modal mode, headless Edge), `node scripts/verify-reboot-01.mjs`, `npm run build`, `node scripts/verify-markdown-links.mjs`.
- **Result + checked data** — The modal opened for all 12 cards (1024 px canvas each); 0 console or page errors. verify-reboot-01: 27/27. Build succeeded. Each plan draws in about 2–45 ms.
- **Screenshots** — Contact sheet, seed 6202, all 12 City DNAs, PLAN-02 (same stable filename as PLAN-01, now overwritten; the PLAN-01 version is in Git history at `cf98cdd`):

  ![The 12 City DNA 2D Plans as strict figure-ground, opened from the card modal](../assets/screenshots/procedural-mini-world/reboot-01-2d-plans-12cities.png)

- **Confirmed** — All 12 plans render in the real modal in the strict figure-ground palette with no shadows, outlines or scattered speckles.
- **Open issues** — The plans are schematic abstractions, not surveyed maps. Fez riad courts and Kyoto lot notches are still small marks at contact-sheet scale. Legibility is a visual judgement: **Pending verification** by the user.
- **Review status** — Pending review.
- **Next single task** — User review of the 12 PLAN-02 plans.

### PLAN-03 — Standalone architectural plan style comparison

- **Date / Stage / Single question** — 2026-12-17. REBOOT-01 review. How do four drawing styles communicate the same three city morphologies?
- **Reused files or functions** — Reused the Playwright Canvas capture pattern from `scripts/capture-reboot-01-2d-plans.mjs` and the city structure cues from `experiments/reboot-01/planCartography.js`.
- **Changed files + working-tree state** — Added `scripts/preview-plan-styles.mjs`, the evidence image, and this record. No experiment source edited or commit created.
- **Seed / City DNA / key parameters** — Fixed schematic geometry and coordinate-based variation, with no user seed. Santorini, Venice, and Manhattan. Four style rows at 800 × 800 px per cell.
- **Entry point + verification method** — Ran `node --check scripts/preview-plan-styles.mjs` and `node scripts/preview-plan-styles.mjs`. Inspected the rendered comparison sheet and compared SHA-256 hashes across two runs.
- **Result + checked data** — Headless Edge rendered all 12 cells into a 2544 × 3749 px PNG at `C:\rv\plan-styles-compare.png`. The matching runs took 335 and 409 ms to draw before PNG encoding.
- **Screenshots** — PLAN-03, fixed geometry, Santorini / Venice / Manhattan, 800 px cells.

  ![Four architectural plan styles compared across Santorini, Venice, and Manhattan](../assets/screenshots/procedural-mini-world/plan-03-style-comparison-after.png)

- **Confirmed** — The four rows show fine drafting linework, engraved figure-ground, directional relief, and selective structural diagrams using the same underlying layout per city.
- **Open issues** — City plans are schematic, and the preferred visual style is pending user review.
- **Review status** — Pending review.
- **Next single task** — Review the four plan styles.

### PLAN-04 — Colourful shaded relief architectural plans (Option C) for all 12 City DNAs (2026-12-17)

- **Question** — The user chose Option C (Shaded Relief Architectural Plan) from PLAN-03. Can all 12 card plans adopt it with city-specific roof palettes and keep their structure legible?
- **Reused files or functions** — PLAN-02 geometry in `experiments/reboot-01/planCartography.js` (every city layout, `rgrid`, `fabric`, `rivers`, frame). The palette and 45-degree shadow come from Option C in `scripts/preview-plan-styles.mjs`. Capture with `scripts/capture-reboot-01-2d-plans.mjs`.
- **Changes** —
  - `planCartography.js`: roofs now paint on two offscreen layers (low, tall). Every street, square, court, water body or park erases them, so each block casts its own shadow. The layers are composited last with a soft south-east (45-degree) shadow `rgba(30, 34, 38, 0.16-0.22)`; tall layers cast longer shadows. Labels and overlay lines are drawn after the composite.
  - Shared palette: ground `#EFECE6`, water `#C6D6E2`, parks `#DCE5D5`. Per-city `STYLE` table sets roof palettes, park green, courtyard colour and shadow lengths: Manhattan glass grey, Chicago steel blue and stone (Loop as tall layer), Barcelona terracotta with green courts, Paris zinc slate and cream, Venice terracotta with a pale San Marco and three bridges, Amsterdam brick and slate, Santorini white roofs on four cliff terrace bands with a three-step Aegean depth and cobalt domes, Lisbon terracotta Alfama and cream Baixa, Kyoto charcoal roofs around moss courts, Tokyo silver and slate with an emerald palace garden, Fez mottled ochre with tiled riad courts and green-roofed Al-Qarawiyyin, Singapore green corridors and a glass-cyan CBD and Marina Bay Sands.
  - `main.js`: modal footer now reads "Shaded relief plan".
  - At most 3 labels per plan (unchanged). `drawCityPlan(cv, city)` interface unchanged.
- **Seed / City DNA / key parameters** — Seed 6202 (app). Per-city RNG seeded from the city id. All 12 built-in DNAs. 1024 px canvas.
- **Entry point + verification method** — `node scripts/capture-reboot-01-2d-plans.mjs` (modal mode, headless Edge), `node scripts/verify-reboot-01.mjs`, `npm run build`, `node scripts/verify-markdown-links.mjs`.
- **Result + checked data** — The modal opened for all 12 cards; 0 console or page errors. verify-reboot-01: 27/27. Build succeeded. Each plan draws in about 6–80 ms (direct mode).
- **Screenshots** — Contact sheet, seed 6202, all 12 City DNAs, PLAN-04 (same stable filename, overwritten; PLAN-02 version is in Git history at `f0aa956`):

  ![The 12 City DNA 2D Plans as colourful shaded relief plans, opened from the card modal](../assets/screenshots/procedural-mini-world/reboot-01-2d-plans-12cities.png)

- **Confirmed** — All 12 plans render in the real modal with per-block 45-degree shadows and each city's roof palette.
- **Open issues** — Plans remain schematic abstractions. Whether the colour choices read well is a visual judgement: **Pending verification** by the user. `scripts/preview-plan-styles.mjs` is kept as the PLAN-03 style reference.
- **Review status** — Pending review.
- **Next single task** — User review of the 12 PLAN-04 plans.

### DOC-FINAL — Precedents and methodology documentation for the final rubric (2026-12-18)

- **Question** — The instructor rubric rated Use of Precedents, Transformation of Precedents, Documentation, Methodology and Visual Communication as Fair. Can one page, built only from recorded evidence, show how precedents were critiqued and transformed and how failures drove each architectural pivot?
- **Reused files or functions** — Existing screenshots from 06.3a-R, 06.2, 07.1, GROWTH-01C, CITY-03C, FUSION-01 and REBOOT-01-SLOPE-GATE. Facts from this log, [REBOOT-01-TECHNICAL-ARCHITECTURE.md](./REBOOT-01-TECHNICAL-ARCHITECTURE.md), [ATTRIBUTIONS.md](../../ATTRIBUTIONS.md) and `INFLUENCE` in `experiments/reboot-01/core/plan.js`. Capture and check through `scripts/verify-web-03.mjs`.
- **Changes** —
  - New [PRECEDENTS-AND-METHODOLOGY.md](./PRECEDENTS-AND-METHODOLOGY.md). Part 1 covers five precedents (Nolli, the 1811 Manhattan grid and Cerdà's Eixample, SimCity and Cities: Skylines, Townscaper, Microscope and Alex McDowell), each with what it encodes, a critique, its REBOOT-01 transformation and where to check it. Part 2 has a Mermaid method loop (hypothesis → build → Node = browser verifier → diagnosis → pivot), a six-row failure → diagnosis → pivot table, and six before/after or single evidence images.
  - [LEARNING-JOURNEY.md](./LEARNING-JOURNEY.md): a four-row Failure → pivot summary table below the opening diagram.
  - The new page is second in the reading lists of `README.md`, [docs README](./README.md) and `SUBMISSION_LINKS.md`, and first in the site's `#archive` list (`REVIEW_DOCS` in `web-pages.js`, now six documents).
  - `scripts/verify-web-03.mjs`: archive expects six documents with Precedents first. It opens the page from `#archive` and checks the Mermaid SVG, every image's `naturalWidth`, the sticky Back bar after a 1,600 px scroll and Back → `#archive`. The page joins the screenshot-load loop.
- **Seed / City DNA / key parameters** — None new (text and site-navigation task). The images carry their recorded seeds: 6201 (06.2, 06.3a-R, 07.1) and 6202 (GROWTH-01C, CITY-03C, FUSION-01, REBOOT-01).
- **Entry point + verification method** — `node scripts/verify-markdown-links.mjs`, `npm run build`, `vite preview` on port 4173, then `node scripts/verify-web-03.mjs http://localhost:4173 --capture` at 1440 px and 390 px.
- **Result + checked data** — Links: 262 Markdown files, no broken targets. Build succeeded (existing chunk-size warning only). WEB-03: 77/77 checks pass, including 12/12 Precedents images loaded, Mermaid rendered, sticky Back and 0 site console errors at both widths. The first capture showed nested bold and italic printed as literal asterisks in the site viewer. The precedent names were reformatted and re-verified.
- **Screenshots** — DOC-FINAL, 1440 × 900, `#files?file=./docs/procedural-mini-world/PRECEDENTS-AND-METHODOLOGY.md`, opened from `#archive`.

  ![Precedents and Methodology page open in the site's document viewer with the precedent table](../assets/screenshots/procedural-mini-world/doc-final-precedents-after.png)

- **Confirmed** — Every precedent transformation cites a recorded rule or result: slope gates 18° / 26° / 28° / 33°, influence `smoothstep(240 m, 1750 m, d)`, FUSION-01 hash `3dc20350`, and 07.1a with 0 unexplained changes.
- **Open issues** — The Townscaper reference was not previously listed in ATTRIBUTIONS. The 12 plan cards are schematic, not exports of the live world, and the page says so. Whether the page closes the rubric gaps is the instructor's judgement: **Pending verification**.
- **Review status** — Pending review.
- **Next single task** — Instructor or user review of PRECEDENTS-AND-METHODOLOGY.md.
