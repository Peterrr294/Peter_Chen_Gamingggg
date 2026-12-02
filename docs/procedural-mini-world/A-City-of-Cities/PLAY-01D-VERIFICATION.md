# PLAY-01D — Verification and Handoff

Status: frontier repair and one Manhattan-to-Venice transition implemented and verified within the tested scope; pending human review. Not committed, pushed, merged or deployed. The protected exhibition was not touched.

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/play-01d/index.html>. If needed, start the server with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4470 --strictPort`.

To reproduce the encounter:

1. Click unexplored space east of Manhattan, near (-3072, -250); this surveys `c_-3_0`.
2. Press near the southern edge of the new region and drag south into the unexplored space.

The pull from Manhattan territory surveys `c_-3_1` as a transition region, and the status line reports the negotiation.

Queries:

| Query | Effect |
|---|---|
| `?debug=dna` | influence field and rule provenance |
| `?debug=cells` | data and cell boundaries |
| `?transition=0` | PLAY-01B per-cell behaviour |
| `?seed=` | choose the world seed |

The A/B/C comparison page is at `/experiments/play-01d/compare.html`. It is an evidence page, not part of the build.

Use the bundled Node: system Node 24.20 hit a V8 JIT crash ("unsupported node type: Plug") on this workload.

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-play-01d.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01d-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01d-production.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01b.mjs
node scripts/verify-markdown-links.mjs
```

## Results

- **Node evidence:** 15/15 ([raw](../../../experiments/play-01d/evidence/transition-evidence.json)).
- **Browser:** 15/15 ([raw](../../../experiments/play-01d/evidence/browser-verification.json)).
- **Production:** 5/5 ([raw](../../../experiments/play-01d/evidence/production-verification.json)).
- **PLAY-01B regression:** 28/28 (includes its 280-file protected-source guard).
- **Build:** passes, with the existing chunk-size warnings.

| # | Requirement | Result |
|---|---|---|
| 1 | No rectangular fog artifact | Visible-edge pixels within 80 m of a cell perimeter: 100 % (PLAY-01C) → 46.9 % (Seed 6202), 53.4 % (Seed 1009). The edge follows streets, buildings and surveys. |
| 2 | Known natural terrain distinct from unexplored | Known terrain keeps its terrain and water raster; more than 20 sampled visible points have no building within 60 m. |
| 3 | Display respects world visibility | 0 visible pixels outside computed data; 24.5 % of computed data is reported as computed-but-not-known. |
| 4 | Growth frontier is not the cell boundary | The legal frontier comes from the worker's candidate lots (PLAY-01C); visibility from features. |
| 5 | DNA sampled independently of cell indices | World-space `w(x, z)` per edge, parcel and building; largest jump across z = 512 is 0.0013. |
| 6 | Geometry responds to transitional DNA | Transect and A/B/C ([evidence](./PLAY-01D-SPATIAL-EVIDENCE.md)); 15 transitional blocks. |
| 7 | Road connectivity and terrain | The real growth integrity gate accepted the region; 0 unresolved street crossings; stitches only dry and non-crossing; adopted streets without access are dropped. |
| 8 | Valid blocks, parcels, buildings | 1,183 / 1,183 buildings pass containment, shoreline, self-intersection and height checks; one building per parcel; every parcel has frontage. |
| 9 | No silent mixed-DNA seam failures | Morphology refuses (does not overwrite) the transition region. Seams are not healed; the browser reports the refusal reason. |
| 10 | Deterministic events and World State | A fresh session gives identical hashes (`bafc9037`, `67754737`). The growth order (H1 vs H2) changes the result, as intended. |
| 11 | Undo and replay | Node Undo is exact. The exported Node history replays (23.2 s). The real browser history (survey, pull lots, transition survey; hash `dad2dc05`) replays exactly in Node. Browser Undo restores the post-north world and its discovery, then the initial world. |
| 12 | Seed switching | An interrupted 1009 → 6202 switch discards the stale world; the camera stays navigable; the mask matches the new world. |
| 13 | No additional significant stalls | No long task ≥ 50 ms during survey and transition growth; mask work is split across frames. |
| 14 | Legacy unchanged | PLAY-01B regression 28/28. Seeds 6202 and 1009 give identical initial geometry and an identical local Touch through `HybridSession` and `DiscoverySession`. PLAY-01C files are untouched. |
| 15 | Construction animation synchronised | GROWTH-02A stages play on the negotiated region (capture at the parcel stage); Replay/Skip change nothing and send no request. |
| 16 | Production build | Passes; built page initialises, Touches, Undoes and runs a transition survey (5/5). |

## Hashes and history

| World | Hashes |
|---|---|
| H1 (Node) | `bafc9037` after `c_-3_0`, `67754737` after `c_-3_1` |
| H2 (Node) | `31a7725c`, then `485c12cc` |
| Browser run | `dad2dc05` (includes two pull lot commits) |

Histories:

- [Node H1](../../../experiments/play-01d/evidence/h1-history.json)
- [Browser](../../../experiments/play-01d/evidence/browser-history.json)

Initial chunk geometry signatures equal PLAY-01B/01C. The configuration hash differs because the transition policy is part of the recipe.

## Performance

Measured in headless Chrome with hardware GPU access (RTX 4060 via ANGLE D3D11), and Node 24.19, single runs.

| Measure | Value |
|---|---|
| Pointer to feedback / hover frames | p95 0.1 ms / p95 13.9 ms |
| Time to first real commit (survey of `c_-3_0`) | 7.8 s (worker generation; unchanged path) |
| Transition survey of `c_-3_1` (request to commit) | 6.3 s browser; Node 7.0 s of which hybrid negotiation and urban regeneration took 2.8 s |
| Between commits during the pull | 19 ms local lot; 6.3 s to the survey |
| Growth-phase frames | p50 7.0, p95 7.8, max 167 ms (one frame, CDP recording attached); draw p95 1.9 ms |
| Mask build (main-thread work, split) | 32–44 ms per new scene; local building stamp 6 ms |
| JS heap after the run | 43.4 MB (`performance.memory`, coarse) |

## Exact modified files

- **New, `experiments/play-01d/`:**
  - session and generation: `HybridDNA.js`, `HybridSession.js`;
  - discovery and page: `discovery.js`, `main.js`, `worker.js`, `palette.js`, `index.html`;
  - copies from PLAY-01C: `frontier.js`, `renderer.js`, `graphics.js`, `play.css`;
  - evidence page: `compare.html`, `compare.js`;
  - `evidence/` (6 JSON files and 2 run logs).
- **New scripts:** `scripts/evidence-play-01d.mjs`, `scripts/verify-play-01d-browser.mjs`, `scripts/verify-play-01d-production.mjs`.
- **New captures:** `docs/assets/screenshots/procedural-mini-world/play-01d-*.png` (10) and `play-01d-growth-recording.html`.
- **New docs:** the four PLAY-01D reports.
- **Changed:**
  - `vite.config.js`: one input line, `dnaTransition`;
  - `FINAL-EXPERIMENT-LOG.md`: §1 status, §5 milestone line and a §7 entry;
  - `NEXT_SESSION.md`: top update.

No dependency was installed. `dist/` was regenerated by the build.

## Remaining blockers and unsupported cases

- **Mixed-DNA seam healing.** It remains refused: the seam healer's public-generator reproduction gate cannot reproduce negotiated regions. A shared change to the gate was not made, so the transition region and its neighbours meet at unhealed cell seams.
- **One verified encounter.** Seed 6202 `c_-3_1`, reached from Manhattan. Not verified on other seeds or DNA pairs. The watery cell `c_-5_0` is refused by the network validator before any transition.
- **Sparse Venice end.** The strongest-Venice end of the transect is sparse, as in the Venice core: the Venice network and parcel stage leave large unsubdivided blocks on dry terrain.
- **Discovery limits.** The edge veils up to 150 m of computed fabric facing unexplored space, and data is still 1,024 m regions.
- **Pending verification:** physical devices, whole-browser memory, long sessions, human legibility and spatial acceptance.
