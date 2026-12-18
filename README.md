# Procedural Mini World — A City of Cities

## Table of Contents (Ordered by Final Review Priority)

1. **[Live Website](https://gameeeee-zc626.web.app)** · [Final Review Film (3:30)](https://gameeeee-zc626.web.app/#film) · [Interactive REBOOT-01](https://gameeeee-zc626.web.app/#play) · [Public GitHub repository](https://github.com/Peterrr294/Peter_Chen_Gamingggg) — Watch the final review, run the capstone, and browse its source and evidence.
2. **[Precedents & Methodology](./docs/procedural-mini-world/PRECEDENTS-AND-METHODOLOGY.md)** — See how Nolli, the Manhattan and Cerdà grids, city-builder games, Townscaper and Microscope were critiqued and transformed, and how each failure led to an architectural pivot.
3. **[Learning Journey](./docs/procedural-mini-world/LEARNING-JOURNEY.md)** — Follow the experiments, failures and design decisions that led from terrain chunks to a shared city plan.
4. **[Procedural Algorithms & Key Parameters](./docs/procedural-mini-world/REBOOT-01-TECHNICAL-ARCHITECTURE.md)** · [README summary](#algorithms-used) — Read the generator stages, spatial controls and reproducible output variants.
5. **[Debug Layers](./docs/procedural-mini-world/DEBUG-LAYERS.md)** — Read the shader, zoning, agent, weather, growth and historical diagnostic layers with runtime evidence.
6. **[Non-Procedural / AI / Downloaded Assets Disclosure](./ATTRIBUTIONS.md)** — Find the source, role and licence status of external work and presentation assets.
7. **[Final Review Film Companion](./docs/procedural-mini-world/FINAL-REVIEW-COMPANION.md)** — Match the film’s chapters and timecodes to captures, methods and evidence.
8. **[Full Experiment Index](./docs/procedural-mini-world/EXPERIMENT-INDEX.md)** · [Historical Log](./docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md) · [Midterm Review](./docs/procedural-mini-world/midterm-review/00-midterm-review.md) — Find the task and commit map, the full experiment record, and the October midterm baseline.

**REBOOT-01** is the active capstone for Cornell DESIGN 6197/4197, Procedural World Building. Found cities on a seeded island and grow them into a shared street and canal network. Local City DNA shapes the resulting neighbourhoods, from the first roads through to parcels, buildings and flora.

[Submission links](./SUBMISSION_LINKS.md) · [Capstone source](./experiments/reboot-01/) · [Run locally](#run-locally) · [Historical exercises](#exercises)

![Seed 6202 showing Manhattan and Chicago growing alongside the central mountain massif, with the Lab bar visible](./docs/assets/screenshots/procedural-mini-world/reboot-01-slope-gate-fix-after.png)

## Algorithms Used

- **Terrain and water.** A polar signed-distance-like field with six seeded harmonics shapes the island and sheltered harbours. Ridged FBM forms mountain spurs on bowed massifs, and a sine-plus-FBM river cuts across the island. A 6 m raster supplies height, river wetness and slope to the generators.
- **Network, parcels and buildings.** A shared 40 m seeded lattice warps by local DNA influence and classifies edges as roads, canals, alleys and crossings. Network edges enclose blocks. Lattice-aligned oriented bounds and a sub-grid support frontage-based parcel subdivision, with court and setback masks traced into extruded buildings.
- **Slope, flora and scatter.** Founding and development screen both average and peak slope. The Class 06 maximum is 33° and urban blocks enter the cliff reserve above 28° mean. Grid- and canal-dominant blocks use 26° peak and 18° mean limits. The flora generator builds nine botanical silhouettes. Rural scatter uses a separate ≤33° slope gate, water and noise fields, and urban clearances.
- **Agent behaviour.** Four FSM states govern commuting, plaza gathering, wandering and canal cruising. A mode-filtered network supplies routes, and look-ahead perception triggers yielding at leaders, junctions and narrow bridges.
- **Atmosphere and audio.** A 3D wind vector field drives mist and particles. Seeded cumulus clouds cast shader-projected shadows, and Rain Squall adds slanted rain and storm haze. Web Audio oscillators synthesize feedback for card, founding, development and inspection actions.

## What Drives the Simulation

The **World Seed** sets reproducible terrain and spatial noise. A five-stage City DNA pipeline runs **placement → network → zoning → morphology → flora and narrative**. The authoritative world saves an event log of **Found** and **Develop** actions. Replaying the same log with the same generator and DNA specs rebuilds the world. **Pause**, **Step** (1/60 s), **0.25×**, **1×** and **4×** control the simulation clock for agents, water, weather and the timing of Auto-Grow.

## Multiple Output Variants

- **12 built-in City DNAs** include Manhattan, Chicago, Venice, Amsterdam, Paris, Barcelona, Lisbon, Santorini, Tokyo, Kyoto, Fez and Singapore. Place two origins to see their rules blend where influence overlaps. **+ Custom City** accepts form fields and JSON, and the browser API registers custom DNA in the same pipeline.
- **World Seed** varies island coastline, mountains, river, harbours, network noise and scatter. Holding the seed fixed isolates the effect of changing origin positions, DNA, directives or Skyline Density.
- **Four weather modes** (Clear, Breeze, Coastal Fog, Rain Squall) and **six shader views** (Painterly, Slope & Cliffs, Hypsometric, Normals, Wireframe, DNA Blend) show alternative presentations of the generated world. **Archipelago** archives multiple island seeds and action histories for replay.

> **Research question:** How can distinct urban identities emerge, expand, and collectively form a world through procedural growth?
> *(Original question, 2026-10-17: how can city characteristics be encoded as controllable rules, and how is identity kept, weakened, or re-formed when rules change, mix, or are stitched together?)*

## Historical Research Checkpoint

| | |
| --- | --- |
| **Stage** | WEB-01 exhibition release and six-city chunk-growth research. The [compass §1 and §5](./docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md) records later milestones. |
| **Research question** | Can grown chunks continue their city's streets, and can cities meet through growth? |
| **Site** | <https://gameeeee-zc626.web.app> · WEB-01 checkpoint at `ad6acd6`, tag `release/city-of-cities-web-v1`. |
| **Code** | [experiments/city-of-cities/](./experiments/city-of-cities/) · historical verifiers in [scripts/](./scripts/). |

![Seed 6201 after 30 growth steps: six coloured city territories, 36 chunks, arrows showing which chunk each one grew from](./docs/assets/screenshots/procedural-mini-world/g02-growth-step30-after.png)

**What this shows:** six cities grown from their own cores for 30 steps (one chunk per step, 36 chunks); each territory stays connected and every arrow points from parent to child chunk.
**Conditions:** world seed 6201, default G02 parameters, real browser runtime, G02-V verification run (commit `91efb1e`, local).
**Why it matters:** the map size and city boundaries are outcomes of growth rules, not a preset 3 × 3 layout.
**Limit:** it does not show that the territories read as different cities; chunk counts per city are nearly the same on every seed (see [Project Feedback](./docs/procedural-mini-world/PROJECT-FEEDBACK.md)).

## Exercises

Main exercises in research order. The full list of ~40 recorded tasks is in the [Experiment Index](./docs/procedural-mini-world/EXPERIMENT-INDEX.md).

| Exercise | Research question / result | Open exercise | Study record | Commit |
| --- | --- | --- | --- | --- |
| Terrain-first single chunk (T1–T6) | Can a city-neutral terrain be read and given a fitting City DNA that drives roads → blocks → parcels → buildings? Full chain for 6 DNAs, verified. | [Live](https://gameeeee-zc626.web.app/experiments/seed-terrain/) | [System Architecture](./docs/procedural-mini-world/03-generative-system/system-architecture.md) | [`7b21c3e`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/7b21c3e) M01 release snapshot: Procedural Mini World midterm (Firebase Hosting gameeeee-zc626) |
| 3 × 3 World Grid and seams (06.2–06.3c) | Can nine chunks share one world and join at their edges? 4 / 12 edges joined at first; later every edge classified, unjoinable ones reported. | [Live](https://gameeeee-zc626.web.app/experiments/world-grid/) | [World Grid & Seam](./docs/procedural-mini-world/03-generative-system/world-grid-and-seam.md) | [`7b21c3e`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/7b21c3e) (06.2, 06.3a); [`1f63e6f`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/1f63e6f) M06 checkpoint: World Grid seams, terrain coordination, World State checkpoint |
| City Influence & Fusion (07.1, 07.1a) | Can one city's rules invade a neighbour and show a mixed boundary? Works for one source and one target; unaffected areas stay identical with spatial ids. | Local only: `npm run dev` → `/experiments/world-grid/` (City Influence folder) | [City Influence](./docs/procedural-mini-world/03-generative-system/city-influence.md) | [`79687a0`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/79687a0) G00 checkpoint: City Influence & Fusion (07.1, 07.1a) before Procedural Growth |
| Growth prototype (G01, 2026-10-27) | Can six cores grow a map chunk by chunk? Yes, 48 chunks; became the model for the new mainline. Superseded. | Local only: `/experiments/growing-world/` | [Procedural Growth](./docs/procedural-mini-world/03-generative-system/procedural-growth.md) | [`c3e2e5f`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/c3e2e5f) G01 growth prototype and G00-R A City of Cities research compass |
| G01 Multi-Origin Initialization | Can six independent city cores be placed reproducibly by terrain suitability? Yes on 3 seeds; placement v2 fixes seed 6202. | Local only: `/experiments/city-of-cities/` | [G01 note](./docs/procedural-mini-world/A-City-of-Cities/G01-Multi-Origin-Initialization.md) | [`69b3a1f`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/69b3a1f) G01 Multi-Origin Initialization: six city origins in one world frame |
| G02 Procedural Urban Growth | Can the six cities grow one chunk per step, explainably and reproducibly? Yes, 30 steps on 3 seeds, Node = browser. | Local only: `/experiments/city-of-cities/` | [G02 note](./docs/procedural-mini-world/A-City-of-Cities/G02-Procedural-Urban-Growth.md) | [`91efb1e`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/91efb1e) G02 Procedural Urban Growth and G01 placement v2 (checkpoint before presentation) |
| G02b Morphological Growth | Does a grown chunk continue its city? Road-first growth: Manhattan's grid continues through 3 chunks (17 roads joined at 0 m), Fez 2 joins, Chicago refused by terrain. | Local only: `/experiments/city-of-cities/` (Morphological growth folder) | [G02b note](./docs/procedural-mini-world/A-City-of-Cities/G02b-Morphological-Growth.md) | [`ea9905a`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/ea9905a) G02b, G03a, G03b: morphological growth, urban territory, urban encounter experiments |
| G03b Urban Encounter | When Chicago's grid and Fez's lanes meet (test fixture), what happens at the edge? Fez adapts and connects (2 joins, 2.3 km core-to-core route); Chicago's grid cannot adapt (plan pending); a river valley keeps them apart. | Local only: `/experiments/city-of-cities/?fixture=compatible` | [G03b note](./docs/procedural-mini-world/A-City-of-Cities/G03b-Urban-Encounter.md) | [`ea9905a`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/ea9905a) G02b, G03a, G03b: morphological growth, urban territory, urban encounter experiments |
| G03a Urban Territory | Can growth be read as territories, boundaries and city relationships? Analysis layer verified; cities touch rarely (0–4 shared edges). | Local only: `/experiments/city-of-cities/` (Territory folder) | [G03a note](./docs/procedural-mini-world/A-City-of-Cities/G03a-Urban-Territory.md) | [`ea9905a`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/ea9905a) G02b, G03a, G03b: morphological growth, urban territory, urban encounter experiments |
| Interactive Procedural Film (WEB-01) | Can a visitor watch one real city generate from terrain to buildings? Yes for six verified configurations, with a timeline that never alters the model. | [Live](https://gameeeee-zc626.web.app) | [Log entry WEB-01](./docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md) | [`84488ab`](https://github.com/Peterrr294/Peter_Chen_Gamingggg/commit/84488ab) WEB-01e: three viewing levels, recorded film, review of the Inspector, naming and light theme |

Local only = not deployed. Start with `npm install` then `npm run dev` and open `http://localhost:5173` plus the path. Earlier Game Lab studies (Starlight Run, Cellular Noise, Voxel Terrain, Shader Basics, Flavor Clash) are listed in the [documentation catalog](./docs/README.md).

## Research Notes Behind the Learning Journey

1. [Knowledge base home](./docs/procedural-mini-world/README.md): question, status words, and the research path diagrams that explain why each exercise led to the next.
2. [System Architecture](./docs/procedural-mini-world/03-generative-system/system-architecture.md): the single-chunk chain everything else reuses.
3. [World Grid & Seam](./docs/procedural-mini-world/03-generative-system/world-grid-and-seam.md): the static world and why its preset layout became a limit.
4. [A City of Cities — Research Compass](./docs/procedural-mini-world/A-City-of-Cities-Research-Compass.md): the research framing, hypotheses H1–H3, and the G00–G05 roadmap.
5. [G01](./docs/procedural-mini-world/A-City-of-Cities/G01-Multi-Origin-Initialization.md) → [G02](./docs/procedural-mini-world/A-City-of-Cities/G02-Procedural-Urban-Growth.md) → [G03a](./docs/procedural-mini-world/A-City-of-Cities/G03a-Urban-Territory.md): origins, growth, territory.
6. [Project Feedback](./docs/procedural-mini-world/PROJECT-FEEDBACK.md): AI review of every part, with the smallest next check for each.

## Knowledge Base and Records

| Entry | For |
| --- | --- |
| [Knowledge base home](./docs/procedural-mini-world/README.md) | Study areas, research path, review status |
| [Experiment Index](./docs/procedural-mini-world/EXPERIMENT-INDEX.md) | Every task with files, evidence, lifecycle, and the commit map |
| [Compass and experiment log](./docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md) | Stage status (§1, §5) and the full record of each task (§7) |
| [Project Feedback](./docs/procedural-mini-world/PROJECT-FEEDBACK.md) | AI feedback per research area (not a teacher's or formal review) |
| [Next session hand-off](./docs/procedural-mini-world/NEXT_SESSION.md) | Day hand-off: Git state, open problems, start commands |
| [Midterm Review](./docs/procedural-mini-world/midterm-review/00-midterm-review.md) | The 2026-10-19 midterm summary (historical) |
| [Documentation catalog](./docs/README.md) | Earlier Game Lab projects, learning notes, Firebase and website |
| [AGENTS.md](./AGENTS.md) | Rules for coding agents and evidence conventions |

The repository root is also an Obsidian vault (`.obsidian/`). All links are relative and work on GitHub, in Obsidian, and in VS Code. The site's Files & Notes page reads every `docs/**/*.md`.

## Run Locally

Use Node.js 20.19 or later in the 20.x series, or Node.js 22.12 or later. Start Vite and open the REBOOT-01 route below. Drag a city card onto the map, double-click its preview to found it, then select frontier blocks or **Grow Wave** to develop.

```powershell
npm install
npm run dev                              # http://localhost:5173/experiments/reboot-01/?seed=6202
node scripts/verify-reboot-01.mjs
node scripts/verify-reboot-01-g2.mjs
node scripts/verify-reboot-01-m1.mjs
node scripts/verify-markdown-links.mjs
```

REBOOT-01 uses JavaScript ES modules, Three.js 0.180 and Vite 7. The archived Terrain Seam page needs git-ignored local models. [Local model files](./docs/projects/flavor-clash/terrain-seam-building-scatter.md)
