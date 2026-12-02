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

The library also includes authored city descriptions and fixed landmark recipes for its 3D study previews. Those landmark accents use local code that assembles geometric primitives. Their role is illustrative. The capstone's procedural outputs are the terrain, network, parcels, buildings, flora and simulation produced by the runtime rules. [Preview source](./experiments/reboot-01/chunkPreview.js)

## Course and design influences

- **Jose Sanchez and Cornell DESIGN 6197/4197, Procedural World Building, Fall 2026.** Course methods inform terrain constraints, world rules, scatter, agent behaviour and City DNA inheritance. The slope limit follows the Class 06 brief.
- **SimCity** and **Cities: Skylines** inform the interaction design for zoning and macro-level growth controls.
- **Microscope RPG** by Ben Robbins informs building a world through successive interventions and recording its history.
- **Alex McDowell's world-building practice** informs the use of spatial rules and relationships as a basis for world narratives.

These references are conceptual influences. The [technical architecture](./docs/procedural-mini-world/REBOOT-01-TECHNICAL-ARCHITECTURE.md) identifies the implementation for each layer.
