# CITY-02C — Interaction Verification, Performance and Handoff

Status: all six stop conditions met within the tested scope; pending human review. Not committed, pushed, merged or deployed. Fusion was not started. Related: [chunk grid](./CITY-02C-CHUNK-GRID.md) · [origin editing](./CITY-02C-ORIGIN-EDITING.md) · [growth priority](./CITY-02C-GROWTH-PRIORITY.md).

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/city-02c/index.html>.

Use the bundled Node:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02c.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02c-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02c-production.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01b.mjs
```

## Results

| Suite | Result |
|---|---|
| Node evidence | 17/17 ([raw](../../../experiments/city-02c/evidence/origin-evidence.json)) |
| Browser (real pointer, drag, Esc, clicks) | 19/19 ([raw](../../../experiments/city-02c/evidence/browser-verification.json)) |
| Production build | 4/4: the built page plants, moves, founds and grows the preferred chunk; its history replays in Node ([raw](../../../experiments/city-02c/evidence/production-verification.json)) |
| PLAY-01B regression | 27/28: only its byte-identity guard, flagging the two opt-in hooks from CITY-02A/02B. CITY-02C changes no shared file. |

## Required tests (Part G)

| # | Test | Evidence |
|---|---|---|
| 1 | Map grid = growth-chunk grid | `CELL_M` = `CHUNK_SIZE` = 1,024 m; same index conversion on 2,020 points; the map draws boundaries at (k + 0.5)·1,024 |
| 2 | Snap to the chunk anchor | Off-centre clicks plant at (−2,048, 0) and (3,072, 1,024); cores are generated in `c_-2_0` and `c_2_0` |
| 3 | Repeated moves | Node: four moves of one origin; browser: a drag (3, 1) → (2, 0) |
| 4 | Cancel restores | Esc during a drag: no event, origin unchanged |
| 5 | Invalid moves never mutate | Drop on (0, 0) refused; hash unchanged |
| 6 | Stable identity | Id `origin-2` and its DNA kept through every move |
| 7 | No silent translation | Moving a founded origin is refused; pressing a founded marker never drags; Branch plan instead |
| 8 | 5 × 5 visual = validator | 0 disagreements (Node 2 × 625 cells; browser window) |
| 9 | Extra spacing shown | Different-DNA ring of 20 cells per origin, tinted lighter; 15 distinct cells in the two-origin browser case |
| 10 | Diagonal, edge and corner cases | (2, 2), (3, 0), (3, 2), (3, 3), (4, 0) and exact boundary points (see [chunk grid](./CITY-02C-CHUNK-GRID.md)) |
| 11 | Candidates on the same grid | Integer chunk cells adjacent to the city |
| 12 | No reveal | No region exists for any candidate chunk; candidate data holds no geometry |
| 13 | Preference toward an unencountered city | Manhattan → origin-2, Venice → origin-1; after meeting, Manhattan → origin-3 |
| 14 | Alternatives stay available | 3–4 candidates, all clickable |
| 15 | No bypass of constraints | A non-candidate chunk is refused; a validator-refused chunk is withdrawn; chunks inside the other DNA's influence are blocked |
| 16 | More than two origins | Four origins (two founded, two planted): identical targets and ranking after replay |
| 17 | No false fusion | Encounter recorded with "fusion: not attempted", `verifiedRoad: false`, no hybrid region |
| 18 | Undo and replay | Node replay of 16 events exact; undo and undo-of-move exact; browser history replays exactly in Node |
| 19 | Construction animation | New chunks present through GROWTH-02A playback after their commit (browser `settled()` before each next action) |
| 20 | Protected experiments | PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4` reproduce |
| 21 | Production build | Passes |

## Screenshots (Seed 6202; one camera: scale 0.1 px/m, view origin E −6,500 / N 4,700)

| | Capture |
|---|---|
| A | [chunk-aligned placement grid](../../assets/screenshots/procedural-mini-world/city-02c-a-chunk-grid.png) |
| B | [seed selected for relocation](../../assets/screenshots/procedural-mini-world/city-02c-b-relocate-select.png) |
| C | [snapped destination preview](../../assets/screenshots/procedural-mini-world/city-02c-c-snapped-destination.png) |
| D | [5 × 5 forbidden zones](../../assets/screenshots/procedural-mini-world/city-02c-d-exclusion-5x5.png) |
| E | [rejected placement](../../assets/screenshots/procedural-mini-world/city-02c-e-rejected-placement.png) |
| F | [translucent candidate chunks](../../assets/screenshots/procedural-mini-world/city-02c-f-candidates.png) |
| G | [preferred candidate toward another city](../../assets/screenshots/procedural-mini-world/city-02c-g-preferred-candidate.png) |
| H | [accepted growth in the chosen chunk](../../assets/screenshots/procedural-mini-world/city-02c-h-growth-after.png) |
| I | [two cities, different preferences](../../assets/screenshots/procedural-mini-world/city-02c-i-two-preferences.png) |

## Hashes

| World | Hashes |
|---|---|
| Node scenario (16 events) | `32f0fd51`, `8c410c55`, `0cf8b3d1`, `4b404d18`, `8c410c55`, `4b404d18`, `493f35f7`, `b886faad`, `8a5aee39`, `a1d1f150`, `48c5ad12`, `aa6ba335`, `3542b363`, `da1a82b7`, `058a8fb4`, `ebeab1d2` ([history](../../../experiments/city-02c/evidence/world-history.json)) |
| Browser session | Replays exactly ([history](../../../experiments/city-02c/evidence/browser-history.json)) |

The repeated `8c410c55` and `4b404d18` are moves that return the origin to an earlier chunk: the world state is the same, so the hash is the same.

## Performance (headless Chrome with a hardware GPU; Node 24.19; single runs)

| Measure | Value |
|---|---|
| Drag preview draw (snap, forbidden cells, footprint) | p50 0.4 ms, p95 0.5 ms; no long tasks |
| Snap and spacing check | Client-side, inside that draw time |
| Terrain validity of a new chunk (worker) | p50 578 ms, p95 754 ms; cached per chunk and world state |
| Candidate preview | First evaluation 1.4 s (Node); cached 0.016 ms; worker request p50 0.5 ms |
| Selected candidate → growth commit | 4.3 s (8.8 s including construction playback) |
| Found Manhattan / Venice (browser) | 11.6 s / 7.2 s (Node 6.3 s / 1.9 s) |
| Undo / replay | Browser undo 13.5 s; Node replay of 16 events 26 s; of the browser history 17.8 s |
| Memory | Page JS heap 31.9 MB; Node heap 296 MB after all evidence worlds |

There is one worker request at a time, and actions are disabled while one runs. Hover validation requests for already-checked chunks are served from cache; the worker skips panel info for them.

## Exact modified files

- **New, `experiments/city-02c/`:**
  - `placementRules.js` (shared page/worker rules);
  - `OriginWorld.js` (extends the CITY-02B `GridWorld`);
  - `worker.js`, `main.js` (from the CITY-02B page), `index.html`, `grid.css`;
  - `evidence/`.
- **New scripts:** `scripts/evidence-city-02c.mjs`, `scripts/verify-city-02c-browser.mjs`, `scripts/verify-city-02c-production.mjs`.
- **New captures:** 9 files, `docs/assets/screenshots/procedural-mini-world/city-02c-*.png`.
- **New docs:** the four CITY-02C reports.
- **Changed:**
  - `vite.config.js`: one input, `gridOrigins`;
  - `FINAL-EXPERIMENT-LOG.md`, `NEXT_SESSION.md`;
  - `dist/`: regenerated.
- **No shared module changed.** CITY-02A, CITY-02B and earlier evidence are untouched.

## Remaining limitations

- **One city per DNA.** At most one founded city per DNA (the engine keys a city by its DNA id), and only Manhattan and Venice exist. A second same-DNA origin works as a planted origin and target only.
- **No growth into the other DNA's influence.** Cities cannot grow into chunks where the other DNA dominates, so territories meet only along the influence midline.
- **Encounters are recorded, not reconciled.** There is no verified road join in the tested case, and no fusion.
- **Corridor is a hint.** Its feasibility is a straight-line probe in debug data, not a route search.
- **Hidden terrain on first hover.** Terrain validity of a never-checked chunk takes about 0.6 s; until then the chunk is neutral.
- **Slow undo and replay.** They re-execute the history (13–26 s).
- **Shared hooks pending review.** The CITY-02A/02B hooks still await review (PLAY-01B guard).
- **Pending verification:** devices, long sessions and human acceptance.
