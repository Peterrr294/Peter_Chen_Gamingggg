# REBOOT-01 Attributions

[REBOOT-01](./experiments/reboot-01/) is the capstone for Cornell DESIGN 6197/4197, **Procedural World Building**, Fall 2026, taught by Jose Sanchez. This page records the submission's dependencies, external assets and course references. [Cornell class roster](https://classes.cornell.edu/browse/roster/FA26/class/DESIGN/6197)

## Open-source software

| Software | Licence | Role in REBOOT-01 |
| --- | --- | --- |
| Three.js | [MIT](https://github.com/mrdoob/three.js/blob/r180/LICENSE) | Renders procedural meshes, instances, particles and GLSL shaders in WebGL. |
| Vite | [MIT](https://github.com/vitejs/vite/blob/v7.3.6/LICENSE) | Serves and bundles the application and its module worker. |
| Playwright (`playwright-core`) | [Apache-2.0](https://github.com/microsoft/playwright/blob/main/LICENSE) | Drives the installed browser for verification and evidence capture. |
| Node.js | [MIT, with separate notices for bundled components](https://github.com/nodejs/node/blob/main/LICENSE) | Runs the verifier scripts and Vite. |

The repository's Vite configuration also uses `@vitejs/plugin-react` (MIT). Other direct dependencies declared for the wider repository include `@react-three/drei`, `@react-three/fiber`, `lil-gui`, `poisson-disk-sampling`, `react`, `react-dom` and `wavefunctioncollapse` (MIT), and `firebase` (Apache-2.0). The package manifest and lockfile list these and all transitive packages. Verification uses Microsoft Edge as an external browser. [Package manifest](./package.json) · [Lockfile](./package-lock.json)

## External, non-procedural assets

The 12 PNGs in [`experiments/reboot-01/assets/cards/`](./experiments/reboot-01/assets/cards/) are AI-generated static library covers. The files are `amsterdam.png`, `barcelona.png`, `chicago.png`, `fez.png`, `kyoto.png`, `lisbon.png`, `manhattan.png`, `paris.png`, `santorini.png`, `singapore.png`, `tokyo.png` and `venice.png`. They appear only as illustrations on the built-in City DNA cards and are disclosed as non-procedural external assets. The project does not claim them as procedural output. Their pixels do not drive 3D geometry, terrain, placement, generation, or simulation. The available project records do not identify the cover-generation model, prompts, or source sessions.

`+ Custom City` and the registration API generate procedural SVG covers from the city ID, name, category and colour by default. The optional JSON `image` field accepts caller-supplied artwork. Such artwork is an external UI asset and should be credited by the person who supplies it. Archipelago thumbnails are runtime captures of the generated minimap.

The library also includes authored city descriptions and fixed landmark recipes for its 3D study previews. Those landmark accents use local code that assembles geometric primitives. Their role is illustrative. The 2D Plan in each card modal is a schematic figure-ground diagram drawn entirely by local canvas code in [`planCartography.js`](./experiments/reboot-01/planCartography.js). It uses no map tiles or external images. It abstracts each real city's street pattern, water and landmarks for recognition only and does not feed the generator. The capstone's procedural outputs are the terrain, network, parcels, buildings, flora and simulation produced by the runtime rules. [Preview source](./experiments/reboot-01/chunkPreview.js)

The following external references, downloaded assets, AI cover illustrations and film production materials are disclosed as supporting material (not graded) outside the graded procedural world output.

### Terrain Seam models

| File | Credit and licence | Use |
| --- | --- | --- |
| `tiny_tokyo.glb` | *Tiny Tokyo*, Maria Jeffina (roboschka), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Original Sketchfab model](https://sketchfab.com/3d-models/tiny-tokyo-3901104dc8104a348fd2625b58dd7d50) | Placed and uniformly scaled in the historical Japan zone. Appears in Part 02 of the film. |
| `04.glb`, `05.glb`, `06.glb`, `07.glb`, `08.glb`, `09.glb`, `10.glb`, `11.glb` | Authorship and licence unresolved. | Japan zone building assets in the historical Terrain Seam experiment. |
| `v_01.glb`, `v_02.glb` | Authorship and licence unresolved. | Venice zone models in the historical Terrain Seam experiment. |
| `venice_building.glb` | Authorship and licence unresolved. | Listed in the original lab inventory. Use in the final film is unverified. |

The unresolved entries carry no asserted reuse permission. [Terrain Seam placement and inventory](./docs/projects/flavor-clash/terrain-seam-building-scatter.md) · [Historical release asset register](./docs/procedural-mini-world/06-release/release-and-resources.md)

### Final Review film and audio stems

| Segment | Picture and presentation | Audio |
| --- | --- | --- |
| [SEG01 · Genesis](./scripts/video/seg01/README.md) | Live REBOOT-01 capture and authored titles. | Project-synthesized music and effects, including pad, sub, pulse, pluck, kick and percussion stems. No narration. [Synthesis source](./scripts/video/seg01/synth-audio.mjs) |
| [SEG02 · Evolution Through Experimentation](./scripts/video/seg02/CREDITS.md) | Historical captures, annotated diagrams, Terrain Seam assets and live comparisons. | A project-synthesized **132 BPM D-minor** score and effects. Microsoft Zira Desktop supplies the English narration via Windows SAPI. [Music and effects](./scripts/video/seg02/synth-audio.mjs) · [Narration](./scripts/video/seg02/synth-vo.mjs) |
| [SEG03 · A World in Motion](./scripts/video/seg03/CREDITS.md) | Live REBOOT-01 capture, time-compressed growth passages and authored overlays. | Music rearranges SEG02’s PCM score, effects use seeded synthesis, and English narration uses Microsoft Zira Desktop. [Stem assembly](./scripts/video/seg03/audio.mjs) |

The music and effects are procedural audio made for presentation. The Microsoft Zira voice is external synthesized narration. The final assembly combines the preserved music, SFX and narration stems. [Film companion and assembly notes](./docs/procedural-mini-world/FINAL-REVIEW-COMPANION.md)

### NYC spatial references

These references inform the Manhattan spatial study and its rule hypotheses. The study records pending measurements separately from verified source characteristics. REBOOT-01 builds its island and geometry from the seed and City DNA rules.

- **NYC Open Data Street Centerline** supplies street network and direction reference fields. [Dataset](https://data.cityofnewyork.us/City-Government/Centerline/3mf9-qshr)
- **NYC Department of City Planning PLUTO and MapPLUTO** supply tax-lot attributes and Digital Tax Map geometry references for area, frontage and building intensity. [PLUTO 25v4 README](https://s-media.nyc.gov/agencies/dcp/assets/files/pdf/data-tools/bytes/pluto_readme.pdf) · [Data dictionary](https://s-media.nyc.gov/agencies/dcp/assets/files/pdf/data-tools/bytes/pluto_datadictionary.pdf)
- **NYC Open Data Building Footprints** supplies footprint, ground elevation and roof height reference fields. [Dataset](https://data.cityofnewyork.us/City-Government/BUILDING/5zhs-2jue/about_data)
- **NYC Coastal Zone Map, NYC Map Tiles and USGS 3DEP** provide waterfront, base mapping and elevation context. The Manhattan study also references the historical 1811 Commissioners’ Plan. [Full source register](./docs/procedural-mini-world/research/manhattan-spatial-study.md#4-source-register)

## AI assistance

- **Coding, documentation and review.** AI coding assistants (Antigravity, Claude Code and Codex) helped write and refactor code, draft and edit documentation, and run verification scripts under the author's direction. The [AI project feedback](./docs/procedural-mini-world/PROJECT-FEEDBACK.md) is an AI-written review, not a teacher's or the author's assessment. The author directed the work, reviewed the changes and records review decisions in the [experiment log](./docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md).
- **Card covers.** The 12 static covers in [`experiments/reboot-01/assets/cards/`](./experiments/reboot-01/assets/cards/) are AI-generated images (not graded), as disclosed above.
- **Distinction from procedural output.** No AI model runs inside REBOOT-01. Terrain, water, networks, parcels, buildings, flora and simulation are produced at runtime by deterministic, seeded procedural algorithms in the project's source code. AI assistance affected how that code and its documentation were written, not the runtime generation itself.

## Course and design influences

- **Jose Sanchez and Cornell DESIGN 6197/4197, Procedural World Building, Fall 2026.** Course methods inform terrain constraints, world rules, scatter, agent behaviour and City DNA inheritance. The slope limit follows the Class 06 brief.
- **SimCity** and **Cities: Skylines** inform the interaction design for zoning and macro-level growth controls.
- **Microscope RPG** by Ben Robbins informs building a world through successive interventions and recording its history.
- **Alex McDowell's world-building practice** informs the use of spatial rules and relationships as a basis for world narratives.

These references are conceptual influences. The [technical architecture](./docs/procedural-mini-world/REBOOT-01-TECHNICAL-ARCHITECTURE.md) identifies the implementation for each layer.
