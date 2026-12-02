# CITY-02B — Verification, Performance and Handoff

Status: all four stop conditions met within the tested scope; pending human review. Not committed, pushed, merged or deployed. City fusion was not started. Related: [grid world](./CITY-02B-GRID-WORLD.md) · [Manhattan orientation](./CITY-02B-MANHATTAN-ORIENTATION.md) · [seed spacing](./CITY-02B-SEED-SPACING.md) · [guided growth](./CITY-02B-GUIDED-GROWTH.md).

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/city-02b/index.html>.

Reference session:
1. Plant Manhattan at E −2,048 / N 0.
2. Plant Venice at E 2,150 / N 0.
3. Found both cities.
4. Select Manhattan, then click a chevron.

Use the bundled Node:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02b.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02b-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02b-production.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01b.mjs
```

## Results

| Suite | Result |
|---|---|
| Node evidence | 14/14 ([raw](../../../experiments/city-02b/evidence/grid-evidence.json)) |
| Browser | 15/15 ([raw](../../../experiments/city-02b/evidence/browser-verification.json)) |
| Production build | 3/3 ([raw](../../../experiments/city-02b/evidence/production-verification.json)); the build passes |
| PLAY-01B regression | 27/28: only its byte-identity guard fails, listing the two opt-in shared hooks (`NetworkGenerator.js`, `WorldGrowthController.js`). All PLAY-01A/B hashes and checks pass. |

## Acceptance tests (Part G)

| # | Test | Evidence |
|---|---|---|
| 1 | Loaded cells are complete rectangles | Browser `rectangles`: all corners filled; background starts exactly outside every free edge |
| 2 | No island clipping | No mask or cutout; the CITY-02A genesis terrain is not used (captures A vs B) |
| 3 | Unknown regions hide terrain | Browser `unknown-hidden`: under 3 % of pixels differ from the background before growth; no preview is computed |
| 4 | Grid and compass match world axes | Camera without rotation; cursor `E -1,000 m · N -600 m` at (−1,000, 600) |
| 5 | Canonical Manhattan primary roads | 0° deviation on all 1,344 grid edges of three seeds and on 444 segments in the browser world |
| 6 | Adaptive deviations remain possible | By construction (only the axis is fixed). No Manhattan connector arose in the tested sites: **Pending verification** |
| 7 | Venice keeps its DNA | Signatures identical with and without the policy |
| 8 | Different-DNA spacing | 2,078 m and 3,960 m (diagonal) refused; 4,180 m valid |
| 9 | Same-DNA spacing | 2,600 m refused by the 3,072 m rule; 3,300 m satisfies it but is refused because of the engine limit (stated) |
| 10 | Truthful placement feedback | Reasons for spacing, water point, buildable land, room to grow, waterfront and unavailable DNA |
| 11 | Two origins establish independently | Both ESTABLISHED from measured geometry; no joins, no negotiated region |
| 12 | Opportunities from spatial constraints | Candidates are exactly the evaluator's eligible regions, with measured labels |
| 13 | Selection triggers authoritative growth | A chevron click commits region (−1, 0) through the session's pull growth |
| 14 | Invalid directions create nothing | A non-candidate request is refused, hash unchanged; a validator-refused candidate is withdrawn |
| 15 | Drag and touch still work | Touch +1 lot; one Pull drag +24 commits |
| 16 | Deterministic replay | The Node world replays to `5cba09d4`; the browser world (32 events) replays in Node to `87021741` |
| 17 | Exact undo | Node and browser undo restore the previous hash |
| 18 | Synchronised construction animation | New regions present through GROWTH-02A playback after their commit; the browser waits for `settled()` before the next action |
| 19 | Legacy scenes unchanged | PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9` and CITY-02A `d584373f` replay exactly; PLAY-01A old-hash check passes |
| 20 | Production build | Passes; the built page reaches the Node hash |

## Visual evidence (Seed 6202)

| | Capture |
|---|---|
| A | [CITY-02A island world, before](../../assets/screenshots/procedural-mini-world/city-02b-a-island-before.png) |
| B | [complete rectangular grid world, same camera](../../assets/screenshots/procedural-mini-world/city-02b-b-grid-after.png) |
| C | [compass, scale bar, coordinates, origins](../../assets/screenshots/procedural-mini-world/city-02b-c-map-after.png) |
| D | [Manhattan grid aligned with north](../../assets/screenshots/procedural-mini-world/city-02b-d-manhattan-north-after.png) |
| E | [valid and invalid placement](../../assets/screenshots/procedural-mini-world/city-02b-e-placement-debug.png) |
| F | [selected city with four candidates](../../assets/screenshots/procedural-mini-world/city-02b-f-candidates-after.png) |
| G | [growth from a chosen candidate](../../assets/screenshots/procedural-mini-world/city-02b-g-growth-after.png) |
| H | [two independently established cities](../../assets/screenshots/procedural-mini-world/city-02b-h-two-cities-after.png) |
| — | [initial unknown world](../../assets/screenshots/procedural-mini-world/city-02b-unknown-before.png) |

## World State hashes

| World | Hashes after each event |
|---|---|
| Node reference (Manhattan E −4,056 / N −30, Venice E −4,100 / N 4,150) | `972554f7`, `d064be67`, `45b2917b`, `dbedcd5a`, `c6c4ea2a`, `306de0d2`, `5b65e81f`, `5cba09d4` |
| Browser session (Manhattan E −2,048 / N 0, Venice E 2,150 / N 0; 32 events, including Touch and Pull) | final `87021741` ([history](../../../experiments/city-02b/evidence/browser-history.json)) |

## Performance (headless Chrome with a hardware GPU; Node 24.19; single runs)

| Measure | Value |
|---|---|
| Initial world load (empty grid world) | 0.13 s |
| Origin-placement feedback (worker validation and commit) | 0.54 s |
| Found Manhattan / Venice (browser, including the scene) | 10.8 s / 7.5 s (Node 5.5 s / 1.6 s) |
| Candidate computation | first 1.1 s (Node); cached 0.01 ms; in the worker 0.3–1.9 ms after the scene's frontier pass |
| Time to first accepted guided growth | 4.2 s after the click (8.6 s including construction playback) |
| Frame interval during guidance hover | p50 7.0 ms, p95 13.5 ms; draw p95 1.1 ms; no long tasks |
| Undo / replay | browser undo 17.6 s; Node replay of 8 events 23.7 s, of 32 events 24.1 s (exact re-execution) |
| Memory | page JS heap 51 MB; Node heap 343 MB after all evidence worlds |

Moving the pointer never regenerates a cell. Hover reads only cached candidate data.

## Exact modified files

- **New, `experiments/city-02b/`:** `GridWorld.js`, `worker.js`, `main.js` (from the CITY-02A page), `index.html`, `grid.css`, `evidence/`.
- **Changed (shared, opt-in):** `experiments/seed-terrain/NetworkGenerator.js` gains `withCanonicalGrid` and `CANONICAL_GRID_C02B`. This file already had unrelated uncommitted edits, which are preserved.
- **New scripts:** `scripts/evidence-city-02b.mjs`, `scripts/verify-city-02b-browser.mjs`, `scripts/verify-city-02b-production.mjs`.
- **New captures:** 9 files, `docs/assets/screenshots/procedural-mini-world/city-02b-*.png`.
- **New docs:** the five CITY-02B reports.
- **Changed:**
  - `vite.config.js`: one input, `gridSeeds`;
  - `FINAL-EXPERIMENT-LOG.md`, `NEXT_SESSION.md`;
  - `dist/`: regenerated.

Previous evidence was not overwritten.

## Known limitations

- **Review needed for two shared hooks.** The scoped terrain source (CITY-02A) and the canonical grid (CITY-02B) fail PLAY-01B's byte-identity guard, although behaviour without a scope is unchanged.
- **Same-DNA cities cannot be committed.** The engine keys a city by its DNA id, and only Manhattan and Venice are available.
- **Growth steps are still 1,024 m regions.** Candidates are regions, not finer tiles.
- **No adaptive Manhattan connector observed** in the tested sites (Pending verification).
- **Slow undo and replay.** They re-execute the history (about 18–24 s for a long session).
- **ENCOUNTER_ELIGIBLE and ADAPTATION were not reached.** In the tested sessions both cities stopped at APPROACHING_ENCOUNTER.
- **Pending verification:** devices, long sessions and human acceptance.
