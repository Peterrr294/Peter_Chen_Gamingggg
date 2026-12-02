# EXP-01 Urban Seed Playground

- **Date:** 2026-11-12.
- **Status:** Implemented and verified: `scripts/verify-exp-01.mjs` 16 of 16. Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/urban-seed-playground/evidence/exp-01-playground.json`.
- **Question:** can a designer move a city origin on a fixed terrain and make the real generated urban morphology change?
- **Answer:** yes. Dragging moves the origin, and Apply regenerates roads, blocks, parcels and buildings with the existing generators. The result changes with the local terrain, is reproducible, and is not a rigid move.

## 1. Run

- Start: `npm run dev` (or `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4300`).
- Open http://127.0.0.1:4300/experiments/urban-seed-playground/index.html (port 5173 with plain `npm run dev`).
- Steps:
  1. Choose a City DNA.
  2. Drag the black origin marker, or click anywhere in the 512 m window.
  3. Watch the suitability ring and the panel.
  4. Press **Apply**.
  5. Use **Save as A**, **Save as B**, then the **Current / A / B / A + B** views and the comparison table. **Reset** returns to the start.

## 2. What Is Generated and How the Origin Enters

- **Study area:** world seed 6202, one fixed 1,024 m cell (0, 0) of the continuous terrain. Its central **512 × 512 m window** is the study area: the origin stays inside it and every metric is measured inside it. The generators keep their 1,024 m interface, so no terrain or generator rewrite was needed.
- **Terrain:** generated once, never changed by the origin.
- **Chain, reused unchanged:** `terrainOf` (growing world) → `matchCity` (DNA forced) → `generateNetwork` → `generateBlocks` → `generateParcels` → `generateBuildings`.
- **The origin enters through existing optional inputs. There is no new generator code.**

| City DNA | Input that changes with the origin |
| --- | --- |
| Fez (organic, default) | `growth.entryPorts` + `startAtEntry`: the network starts at the origin and links the terrain's gates and centres from there |
| Manhattan (grid) | `growth.grid`: the lattice anchor; every avenue and street passes through the origin, at the generator's own axis for this cell |
| both | `generateBuildings({ centre })`: the city's height centre is the origin |

- **The scenario record** saves the world seed, cell, DNA, origin, effective parameters (grid anchor or entry start, building centre), urban seed, a generator version string, metrics and signatures.

## 3. Interaction and Performance

**Dragging is preview only.**
- The suitability ring (radius 160 m) is coloured by the score, and the panel shows buildable share, mean land slope against the DNA's road limit (Fez 20°, Manhattan 10°) and water share.
- For Manhattan a faint preview of the lattice through the new origin is drawn.
- The previously applied city stays visible with an "applied" marker. Nothing is regenerated while dragging.

**Apply** runs the generators in a module worker (`studyWorker.js`, TWIN-03 pattern).
- Only the newest request is kept while one runs, and stale results are discarded.

| Measure (browser, this device, dev server) | Value |
| --- | --- |
| Drag frame (suitability + redraw) | mean 1.2 ms, max 3 ms over 24 frames |
| Apply, click to result, Fez | 1.53 s (generators 1.50 s) |
| Apply, Manhattan | 2.9 s |
| First result after opening (worker start, terrain, first generation, dev-server module loading) | 15.7 s |

## 4. Generated Geometry Comparison (origin moved by +150, −110 m)

| | Fez A (window centre) | Fez B (moved) | Manhattan A | Manhattan B |
| --- | --- | --- | --- | --- |
| Suitability at the origin | 0.40 (68 % buildable, 7.5°, 6 % water) | 0.80 (100 % buildable, 3.9°, no water) | 0.16 | 0.61 |
| Road length in the window | 2.10 km | 2.08 km | 3.25 km | 3.58 km |
| Parcels | 304 | 282 | 355 | 349 |
| Buildings | 239 | 234 | 332 | 324 |
| Mean building height | 7.0 m | 6.6 m | 83.4 m | 77.5 m |
| **B roads lying on A's roads moved by the same offset** | — | **3 %** | — | **74 %** |

- **Fez:** a new network grows from the new origin; 3 % overlap means it is not a moved copy.
- **Manhattan:** an anchored grid is periodic, so most of B lies on A moved by the offset. The other 26 % is where water and slope cut the shifted lines differently, and the height centre moves with the origin.
- **Terrain response:** the window's buildable land is 210,333 m² (80 %) in every case, because the terrain is fixed.

## 5. Verification (`scripts/verify-exp-01.mjs`, 16 of 16)

**Node:**
- The same inputs give the same signatures and road geometry (both DNAs).
- A moved origin changes the geometry, and not as a rigid move: 3 % / 74 % match.
- Suitability follows the real fields.

**Browser** (real mouse on the real page):
- The page opens and the first city is generated in the worker.
- A drag changes the coordinates continuously.
- Suitability updates during the drag without regeneration.
- Apply regenerates (new signatures and metrics).
- The page equals Node for the same inputs: blocks, parcels and buildings signatures and all metrics. The network signature is excluded (known `axisDeg` rounding between Node and the browser, as in TWIN-01 to TWIN-07).
- A / B uses the two real results.
- With two quick Applies, the newest wins (1 discarded).
- Reset reproduces the initial city exactly.
- Manhattan matches Node.
- Drag frames stay below 50 ms, and there are no browser errors.

**Existing project:**
- The only shared change is one Vite entry in `vite.config.js`. No file of the twin world, film or generators changed.
- `npm run build` includes the page, its worker and its CSS.

## 6. Screenshots (seed 6202, cell (0, 0))

| | |
| --- | --- |
| Before: Fez, origin at the window centre | ![Before](../../assets/screenshots/procedural-mini-world/exp-01-playground-before.png) |
| Preview: origin dragged, not applied | ![Preview](../../assets/screenshots/procedural-mini-world/exp-01-playground-preview.png) |
| After Apply | ![After](../../assets/screenshots/procedural-mini-world/exp-01-playground-after.png) |
| A (orange) + B (blue) | ![A and B](../../assets/screenshots/procedural-mini-world/exp-01-playground-ab.png) |
| Manhattan, grid anchored at the origin | ![Manhattan](../../assets/screenshots/procedural-mini-world/exp-01-playground-manhattan.png) |

## 7. Files

| File | Role |
| --- | --- |
| `experiments/urban-seed-playground/index.html`, `playground.css`, `playground.js` (new) | page, top-down canvas view, interaction, A / B |
| `experiments/urban-seed-playground/studyGenerator.js` (new) | adapter: fixed cell, origin to the existing generator inputs, metrics, scenario record |
| `experiments/urban-seed-playground/studyWorker.js` (new) | generation worker |
| `experiments/urban-seed-playground/suitability.js`, `compare.js` (new) | suitability at a point; translation match of two results |
| `vite.config.js` | one entry (`urbanSeedPlayground`) |
| `scripts/verify-exp-01.mjs` (new) | verification |

## 8. Limitations

- **One city instance only;** the study cell is fixed.
- **Manhattan's response is mostly a shifted lattice** (74 % of B's roads are A moved). Its terrain response is where lines are cut and where the height centre lies. Fez responds much more.
- **The organic origin uses a gate on the minX side;** the original proxy gate on that side is replaced.
- **The generators still work on the whole 1,024 m cell** (shown faded outside the window), so Apply costs a full cell (1.5–2.9 s).
- **The first opening is slow in development** (15.7 s, including module loading by the dev server). The production build was not timed.
- **The browser network signature differs from Node** (known rounding); the geometry and other signatures match.
