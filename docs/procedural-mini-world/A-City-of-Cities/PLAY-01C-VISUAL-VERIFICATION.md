# PLAY-01C — Visual Verification and Handoff

Status: implementation and bounded automated verification complete; pending human review. Not committed, pushed, merged or deployed. Related: [visual language](./PLAY-01C-VISUAL-LANGUAGE.md) · [frontier implementation](./PLAY-01C-FRONTIER-IMPLEMENTATION.md).

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/play-01c/index.html>. If the server is not running, start it with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4470 --strictPort`. Optional queries: `?seed=`, `?dna=`, `?fog=a` (internal alternative), `?debug=cells`, `?animate=0`. PLAY-01B stays at `/experiments/play-01b/index.html`, unchanged.

```text
node scripts/measure-play-01c-frontier.mjs
node scripts/verify-play-01c-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
node scripts/verify-play-01c-production.mjs
node scripts/verify-play-01b.mjs
node scripts/verify-markdown-links.mjs
```

The browser verifier must run before the production check, because it uses the frontier-outcome file. It uses the installed Chrome and `playwright-core`; nothing was installed.

## Rendering environment

All browser measurements were taken in headless Chrome with **hardware** GPU access: the WebGL renderer string is `ANGLE (NVIDIA GeForce RTX 4060 Laptop GPU, Direct3D11)`. The renderer is Canvas 2D. Whether Chrome accelerated the 2D canvas itself was not inspected (no `chrome://gpu` capture). These are single-machine, single-run observations, not device claims.

## Checks

Results: browser 26/26 ([raw output](../../../experiments/play-01c/evidence/browser-verification.json)), production 4/4 ([raw output](../../../experiments/play-01c/evidence/production-verification.json)), PLAY-01B Node regression 28/28 (re-run, includes its 280-file protected-source guard), frontier outcomes ([raw output](../../../experiments/play-01c/evidence/frontier-infill-outcomes.json)).

| # | Requirement | Result |
|---|---|---|
| 1 | Geometry hashes unchanged | Initial `b443edf9` and per-chunk signatures equal in PLAY-01B and PLAY-01C. After the same real survey: `45b6f659` in both, and again in a fresh PLAY-01C page. Fog A and B give the same hash. |
| 2 | Renderer does not affect RNG | No PLAY-01C module calls `Math.random`. Edge noise is an integer hash of world coordinates. The worker session code is unchanged, and the hashes in row 1 match. |
| 3 | Water and terrain classified correctly | 1,793 / 1,793 sampled water pixels are available data. 381 are veiled, all within the 42 m edge band; none are veiled deeper than the 156 m tint band. |
| 4 | Empty parcels are not unknown world | 161 / 161 vacant lots are available data. 153 are visible, and 8 are veiled at edge depths of 8 to 24 m (bound 42 m). |
| 5 | Cell boundaries hidden only in normal mode | Shared internal edge: alpha 0 in normal play. The pixel row is darker in `?debug=cells` only. |
| 6 | Previews are not committed geometry | Hover sends no message and changes no hash. Preview is an outline only. Outlined lot equals committed lot in 7 / 7 events. |
| 7 | Failed growth restores the correct visual state | Refusal on water: one label, cleared after 2.4 s, with world, mask and highlights unchanged. 2 refused lots left the tint with the world unchanged. |
| 8 | Undo and replay restore discovery visibility | Survey Undo: exact hash, two regions, sampled mask alpha identical to before. Replay/Skip: fog front replayed from stored data, final mask canvas restored exactly (0 differing pixels), no request. |
| 9 | Seed switches show no stale world | An interrupted 1009 → 6202 sequence discarded 1 stale preparation. The old world stayed drawn and navigable, with the status pill shown. The new mask regions equal the new world regions. |
| 10 | Continuous interaction does not reset the scene | A 6-commit held pull kept the same mask object; no region playback was triggered. |
| 11 | No significant extra main-thread stalls | See performance. No long tasks during hover, pull or the unrecorded survey; frame p95 is not worse than PLAY-01B in the aligned comparison. |
| 12 | Construction animations correct | All GROWTH-02A stages play for the presented region (D3, D4). Local footprint and extrusion playback is unchanged. Replay and Skip work. |
| 13 | Legacy experiments keep default behaviour | PLAY-01B Node 28/28; PLAY-01B source timestamps unchanged; no shared module edited. |
| 14 | Production build succeeds | `vite build` passes with the existing chunk-size warnings. Built page: initial hash, Touch, Undo and no errors (4/4). |

## Performance

| Measure | PLAY-01C | PLAY-01B baseline |
|---|---|---|
| Pointer to feedback (90 hover moves) | p95 0.1 ms, max 0.2 ms (event to draw) | — |
| Hover frame interval / draw time | p95 13.6 ms / p95 0.5 ms, no long tasks | — |
| Held pull frame interval / draw time | p95 7.1 ms, max 9.0 ms / p95 0.9 ms, no long tasks | — |
| Survey: worker generation | 3,615 ms (unrecorded run); 4,570 ms (recorded run) | 4,268 ms |
| Survey: main-thread mask rebuild | 24–28 ms (blocking, once per committed region) | — |
| Survey: fog-front step per frame | p95 2.1–2.5 ms, max 3.7 ms | — |
| Aligned survey, worker-busy frames | p95 7.1 ms, max 118.2 ms | p95 13.7 ms, max 16.2 ms |
| Aligned survey, construction frames | p50 7.0, p95 14.0, max 83.5 ms; 11 over 50 ms | p50 76.4, p95 159.7, max 180.7 ms; 51 over 50 ms |
| Cold world mask build | 13.9 ms | — |
| Cached world switch (6 ×) | usable p95 0.9 ms, swap p95 0.2 ms, mask build 0 ms | — |
| Retained resources | ≤ 3 scenes (PLAY-01B rule); about 2.3 MB per mask; obsolete masks disposed (5 in the run) | — |

The aligned comparison ran the same survey in fresh single foreground pages. The remaining PLAY-01C stalls (one frame of 118 ms and 11 construction frames over 50 ms) occur around receipt of the new region's scene. That work is scene preparation, mask build and the first stage frame. Measuring blocking work and presentation time separately: blocking per survey is about 25 ms of mask build plus the existing PLAY-01B scene preparation, and presentation is a fixed 1.6 s front within the existing 4.4 s sequence, which never blocks input. `performance.memory` reported the same heap before and after the switches; this headless API is coarse, so whole-browser memory remains **Pending verification**.

## Screenshots (Seed 6202, Manhattan origin with discovered Venice, 1440 × 1000)

Reference camera for A, B, C2, D2, D3, D4 and E: scale 0.3827 px/m, origin (-5860.7, -765) m.

A · before (PLAY-01B):
![A before](../../assets/screenshots/procedural-mini-world/play-01c-a-before.png)

B · unexplored treatment (fog B):
![B after](../../assets/screenshots/procedural-mini-world/play-01c-b-after.png)

C · hover on a vacant frontier lot (520 m span: touch target, 120 m solver circle, weighted lots):
![C hover frontier](../../assets/screenshots/procedural-mini-world/play-01c-c-hover-frontier.png)

C2 · hover on unexplored space beside revealed terrain (eligible cell -3, 0; point (-3420, -120)):
![C2 hover survey](../../assets/screenshots/procedural-mini-world/play-01c-c2-hover-survey.png)

D · local growth in progress: held pull, committed lots highlighted, next lot dashed:
![D growth in progress](../../assets/screenshots/procedural-mini-world/play-01c-d-growth-in-progress.png)

D2 · survey computing in the worker (fog unchanged):
![D2 survey computing](../../assets/screenshots/procedural-mini-world/play-01c-d2-survey-calculating.png)

D3 · committed region revealed by the advancing front (424 ms into the 1.6 s front):
![D3 reveal front](../../assets/screenshots/procedural-mini-world/play-01c-d3-reveal-front.png)

D4 · GROWTH-02A extrusion stage of the same region:
![D4 extrusion](../../assets/screenshots/procedural-mini-world/play-01c-d4-construction-extrusion.png)

E · completed survey with updated frontier (region `c_-3_0`, hash `45b6f659`):
![E completed survey](../../assets/screenshots/procedural-mini-world/play-01c-e-completed-reveal.png)

E1 · local growth settled, highlights removed:
![E1 local settled](../../assets/screenshots/procedural-mini-world/play-01c-e-local-settled.png)

F · natural terrain with no urban development (`c_-4_1`, centre (-4196, 1024), 278 m from the nearest building):
![F natural landscape](../../assets/screenshots/procedural-mini-world/play-01c-f-natural-landscape.png)

G · water, established fabric and unexplored space (centre (-4540, 380), 900 m span):
![G water built unexplored](../../assets/screenshots/procedural-mini-world/play-01c-g-water-built-unexplored.png)

Refused growth on water:
![Failure on water](../../assets/screenshots/procedural-mini-world/play-01c-failure-water.png)

After an interrupted seed switch (single-DNA 6202):
![Seed switch after](../../assets/screenshots/procedural-mini-world/play-01c-seed-switch-after.png)

The internal alternative (fog A) and the debug view are shown in the [visual language](./PLAY-01C-VISUAL-LANGUAGE.md). Recording of one held pull and one real survey (CDP screencast, timed player): [play-01c-growth-recording.html](../../assets/screenshots/procedural-mini-world/play-01c-growth-recording.html).

## Exact modified files

- **New:** `experiments/play-01c/index.html`, `play.css`, `main.js`, `discovery.js`, `frontier.js`, `palette.js`, `renderer.js`, `graphics.js`, `worker.js`
- **New evidence:** `experiments/play-01c/evidence/browser-verification.json`, `production-verification.json`, `frontier-infill-outcomes.json`
- **New scripts:** `scripts/verify-play-01c-browser.mjs`, `scripts/verify-play-01c-production.mjs`, `scripts/measure-play-01c-frontier.mjs`
- **New screenshots:** `docs/assets/screenshots/procedural-mini-world/play-01c-*.png` (16) and `play-01c-growth-recording.html`
- **New docs:** the three PLAY-01C reports
- **Changed:** `vite.config.js` (one input line, `growthFrontier`), `FINAL-EXPERIMENT-LOG.md` (§5 line, §7 entry), `NEXT_SESSION.md` (top update)

The `dist/` folder was regenerated by the build. No dependency was installed. No branch, commit, push, merge or deploy.

## Remaining limitations

- **Edge band hides real data.** The organic edge fully veils computed data within about 36–42 m of the data boundary and tints up to about 156 m. This is documented, bounded and visible in `?debug=cells`, but it is a presentation choice over real data.
- **The data boundary is still cell-shaped.** Surveys still generate whole 1,024 m regions, and the edge noise only softens the outline. A truly organic discovery front needs terrain generation below region size (open since PLAY-01B).
- **Frontier is optimistic until tried.** About a third of vacant legal lots (54 / 161 on Seed 6202) are refused by the generator. They are removed from the tint only after a refusal in the current scene. Removing them in advance would need a new worker precomputation, which was not added.
- **A held pull can stall on a refused lot.** If the solver's best lot is refused, a stationary hold waits for the next pointer move (existing PLAY-01A scheduler behaviour).
- **Seams in the terrain raster.** Adjacent regions' authoritative terrain and river outlines meet in a straight line at shared edges (visible in the failure capture). This is generated data and is not masked.
- **Survey receipt is not stall-free.** About 25 ms of mask build plus existing scene preparation; one frame of up to 118 ms was observed.
- **Pending verification:** physical devices, software-rendered browsers, whole-browser memory, long-session stability, reduced-motion visual review and human legibility acceptance.
