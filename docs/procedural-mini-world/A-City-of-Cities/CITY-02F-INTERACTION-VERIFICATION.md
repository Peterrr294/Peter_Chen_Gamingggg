# CITY-02F — Interaction Verification

Status:
- **Part A (one-step confirmation):** implemented and verified.
- **Part B (three camera modes):** World, City and a genuine 3D Explore View are implemented and verified on the GPU.
- **Parts C–F:** transitions, input separation and the measurements are verified.

Pending human review. Not committed, pushed, merged or deployed.

Related: [direct placement](./CITY-02F-DIRECT-PLACEMENT.md) · [camera modes](./CITY-02F-CAMERA-MODES.md).

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/city-02f/index.html>.

Reference session:
1. Drag the Manhattan card onto chunk (-5, 2).
2. Double-click its ghost.
3. Watch the construction stages and the automatic City View.
4. Press 3 for Explore View (W A S D, drag to look, Esc back).
5. Press 1 for World View.

Use the bundled Node:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02f.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02f-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02f-production.mjs
```

The browser scripts ask Chrome for the GPU (ANGLE / Direct3D 11) and record the renderer used: NVIDIA GeForce RTX 4060 Laptop GPU.

## Results

| Suite | Result |
| --- | --- |
| Node `evidence-city-02f.mjs` | 8/8 |
| Browser `verify-city-02f-browser.mjs` | 18/18 |
| Production `verify-city-02f-production.mjs` (built page) | 5/5 |
| PLAY-01B guard `verify-play-01b.mjs` | 27/28: the only failure is byte identity of the two CITY-02A/02B opt-in hooks (unchanged since CITY-02D); CITY-02F edits no shared module |

## Required demonstrations

| # | Requirement | Evidence (check id) | Result |
| --- | --- | --- | --- |
| 1 | City-card drag and ghost placement | `card-drag-ghost`, `ghost-editable`; capture A | the ghost stays after release (verified) and moves with two move events |
| 2 | Valid double-click confirmation | `founding-states` | DRAGGING -> PREVIEWING -> CONFIRMING -> GENERATING -> ESTABLISHED; the committed signatures equal the verified ghost |
| 3 | No extra generation button | `no-found-button` | no Found or Generate button; the origin list shows the state |
| 4 | Exactly one founding event per double-click | `one-founding-per-dblclick`, `drag-and-dblclick-guards`, Node `single-founding` | 1 found event; a second double-click while generating ignored; a double-click on empty ground never founds |
| 5 | Rollback after a failed founding | Node `founding-rollback`, `founding-retry`; browser `founding-rollback`, `founding-after-rollback`; capture F | hash and history unchanged; the CITY-02D residue (chunk, city, layers) is now removed |
| 6 | Undo and replay | Node `replay`, `undo`; browser `undo-replay` | exact; browser history replays in Node to `30c3567f` |
| 7 | World View navigation | `world-view` | focus kept within 1 m on return; wheel, pan and minimap send no world action |
| 8 | Oblique City View | `city-view`, `city-view-default`; capture D | orbit and zoom; automatic after founding |
| 9 | Actual 3D Explore View | `explore-view`; capture E | eye 1.7 m; at most 6 / 18 m/s; collision stops walking into buildings (0 samples inside a footprint) |
| 10 | Smooth camera transitions | `smooth-transitions`, `transition-interrupt` | all frames p95 under 25 ms; interruptible |
| 11 | Minimap and compass synchronisation | `city-view` | the footprint contains the orbit target; compass = minus heading; minimap key tracks the camera |
| 12 | No accidental growth during navigation | `no-accidental-growth`, `drag-and-dblclick-guards` | only plant, move and found were sent |
| 13 | No geometry or World State hash change from camera switching | `camera-invariance` | two full mode cycles: identical hash, chunk keys and signatures, no action |
| 14 | No protected experiment regressions | Node `regression`; PLAY-01B guard | all hashes unchanged (below) |
| 15 | Successful production build | Vite build; production 5/5 | built page founds, renders WebGL and replays |

## Deterministic hashes

| Item | Hash |
| --- | --- |
| Manhattan founded (browser) | world `877c4180`; camera cycles keep `877c4180` |
| Manhattan + Venice founded (browser, Node evidence, built-page replay) | world `30c3567f` |
| Chunk geometry key `c_-5_2` (3D export; equal in Node and Chrome) | `f04b5361` |
| Chunk geometry key `c_0_-1` (Node) | `777636d9` |
| `c_-5_2` signatures | height `A60A444D`, water `B6CBA1B5`, network `2A5BAF92`, blocks `5EA1781F`, parcels `67BBB779`, buildings `0E007C35` |
| Regression | PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4`, CITY-02C `ebeab1d2`, CITY-02D `2978ecb4`, CITY-02E `be02a65e` |

## Performance summary

| Measure | Result |
| --- | --- |
| Camera-switch latency, World -> City | 128 ms first time (fetch + build), first 3D frame 162 ms; 0 ms cached, first frame 2-5 ms |
| Frames during transitions (p95) | 7.4-8.0 ms, except the first World -> City (28 ms, one 132 ms frame for the mesh upload) |
| Explore View | p50 7.0 ms per frame (about 143 fps), p95 7.3 ms |
| Double-click to acknowledgement | 3-7 ms (next frame) |
| Double-click to first genuine construction frame | 9.9 s (Manhattan), 6.0 s (Venice): the founding computation itself |
| Authoritative founding, worker time | 9.8 s / 5.9 s (Node 6.3 s / 2.8 s) |
| Memory | bounded window; at the end 1 chunk, 4 geometries, 121k vertices, JS heap 26 MB |

Animation durations (construction stages 4.4 s, 3D reveal 1.8 s, transitions 0.8-1.3 s) are presentation and are not counted as computation.

## Problems found and fixed during verification

- **Double-click founding hole:** a double-click on empty ground in Plant mode planted on its first click and then founded that new origin. Now a ghost must exist before the gesture.
- **Founding rollback residue (inherited from CITY-02D):** generated chunk, city and layers stayed after a failed founding; now restored from the session snapshot.
- **Missing road widths:** Venice edges without a width produced NaN road ribbons; the export now uses documented display widths.
- **Construction stages behind the 3D view:** these never finished while the 3D view covered the map; World View keeps drawing while stage jobs remain.
- **Action counter:** counted actions that `act()` rejected as busy; it now counts only sent actions.
- **Test-side problems:** camera framing, a check that read an object after the retry, and a cancelled card drag in the phase log were all corrected in the scripts.

## Recording and captures

- Recording: [city-02f-double-click-founding.webm](../../assets/screenshots/procedural-mini-world/city-02f-double-click-founding.webm) (Seed 6202, Manhattan, chunk (-5, 2)).
- Captures (Seed 6202, Manhattan (-5, 2), Venice (0, -1), default parameters):

| | Capture |
| --- | --- |
| A ghost placed | ![A](../../assets/screenshots/procedural-mini-world/city-02f-a-ghost-placed-after.png) |
| B founding in progress | ![B](../../assets/screenshots/procedural-mini-world/city-02f-b-generating-after.png) |
| C World View | ![C](../../assets/screenshots/procedural-mini-world/city-02f-c-world-view-after.png) |
| D City View | ![D](../../assets/screenshots/procedural-mini-world/city-02f-d-city-view-after.png) |
| E Explore View | ![E](../../assets/screenshots/procedural-mini-world/city-02f-e-explore-view-after.png) |
| F failed founding, world preserved | ![F](../../assets/screenshots/procedural-mini-world/city-02f-f-rollback-debug.png) |

## Exact modified files

New (untracked):
- `experiments/city-02f/`:
  - `FoundingWorld.js`, `view3d.js`, `main.js`, `worker.js`, `index.html`, `studio.css`;
  - `evidence/` (5 JSON files).
  - `main.js`, `worker.js`, `index.html` and `studio.css` are generated from the CITY-02E files plus the CITY-02F layer; CITY-02E is unchanged.
- `scripts/`: `evidence-city-02f.mjs`, `verify-city-02f-browser.mjs`, `verify-city-02f-production.mjs`.
- `docs/assets/screenshots/procedural-mini-world/`: six `city-02f-*.png` captures and `city-02f-double-click-founding.webm`.
- `docs/procedural-mini-world/A-City-of-Cities/`: `CITY-02F-DIRECT-PLACEMENT.md`, `CITY-02F-CAMERA-MODES.md`, `CITY-02F-INTERACTION-VERIFICATION.md`.

Modified:
- `vite.config.js`: one input, `worldExplorer`;
- `docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md` (sections 1, 5, 7);
- `docs/procedural-mini-world/NEXT_SESSION.md`.

Not modified: shared generators, protected experiments, earlier milestone pages, the exhibition, and the urban DNA fusion algorithm.

## Remaining limitations

- **Preview reuse:** the founding is recomputed in the world worker; the cached preview gives immediate feedback and is verified equal afterwards, but is not adopted into the World State.
- **Founding fault hook:** it covers a second founding (one with a session), not the first.
- **Founding duration:** a founding takes 6-10 s in the browser; the confirmation is acknowledged at once, but genuine construction feedback waits for the result.
- **3D limits:**
  - grey-box buildings;
  - 8 m terrain;
  - no distant level of detail;
  - a first-switch frame hitch;
  - no shadows (see [camera modes](./CITY-02F-CAMERA-MODES.md#limitations-and-the-smallest-renderer-upgrades)).
- **Carried over:** the CITY-02E Gate A crash (root cause pending verification), runtime-specific geometry signatures, one city per DNA, slow undo and replay.
