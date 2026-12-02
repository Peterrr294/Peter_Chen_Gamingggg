# PLAY-01E — Spatial Verification and Handoff

Status: both stop conditions met within the tested scope; pending human review. Not committed, pushed, merged or deployed. The protected exhibition was not touched.

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/play-01e/index.html>. If needed, start the server with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4470 --strictPort`.

To reproduce the transition:

1. Click unexplored space east of the Manhattan grid, near E -3,072 / N 250; this surveys `c_-3_0`.
2. Press near the new region's southern edge and drag south.

The status line reports the negotiation ("155 kept, 0 yielded, 26 adopted, 16 new junctions, 96 block lanes").

Other views:

- **Debug:** `?debug=dna` (influence and provenance) and `?debug=cells` (cell boundaries).
- **A/B/C geometry:** `/experiments/play-01e/compare.html`.

Use the bundled Node for the scripts:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-play-01e.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01e-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01e-production.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01b.mjs
node scripts/verify-markdown-links.mjs
```

## Results

- **Node evidence:** 15/15 ([raw](../../../experiments/play-01e/evidence/transition-evidence.json)).
- **Browser:** 17/17 ([raw](../../../experiments/play-01e/evidence/browser-verification.json)).
- **Production:** 5/5 ([raw](../../../experiments/play-01e/evidence/production-verification.json)).
- **PLAY-01B regression:** 28/28 (280 protected sources byte-identical).
- **Build:** passes, with the existing chunk-size warnings.

### C1. Cartographic acceptance

| Check | Result |
|---|---|
| Fully rectangular loaded terrain | 2,178 / 2,178 samples inside the 2 loaded cells are drawn without veil; 0 outside drawn as terrain. |
| Only the outer coverage edge outlined | Every outline segment separates loaded from unloaded space. |
| No border on internal cell edges | Pixels along the shared edge z = 512 are terrain or fabric, never background or outline. |
| Coordinates | The cursor at world (-3456.4, 789.2) reads `E -3,456 m · N -789 m`. |
| Compass | Northing increases screen-up and Easting screen-right; the camera has no rotation. |
| Scale bar | Bar length equals metres × scale and stays within 80–200 px at five zoom levels (0.08–8 px/m). |
| Graticule independent of cells | 0 of 444 lines coincide with a cell boundary. |
| Map overlays add no stalls | Hover draw p95 1.8 ms (PLAY-01D 0.8 ms); no long tasks while hovering. |
| Real growth on the map | Survey plus pull, recorded ([recording](../../assets/screenshots/procedural-mini-world/play-01e-growth-recording.html)). |

![Map after real growth](../../assets/screenshots/procedural-mini-world/play-01e-growth-after.png)

![Construction playback on the map](../../assets/screenshots/procedural-mini-world/play-01e-growth-construction.png)

### C2. Morphological acceptance (identical terrain `c_-3_1`, identical scale)

| | A · pure Manhattan | B · pure Venice | C · negotiated transition |
|---|---|---|---|
| Edges / street km / canals | 155 / 18.1 / 0 | 57 / 5.71 / 1 | 515 / 28.1 / 1 |
| Blocks (median) | 85 (11,467 m²) | 30 (260 m²) | 200 (3,786 m²) |
| Parcels (median) | 1,742 (420 m²) | 724 (149 m²) | 3,481 (143 m²) |
| Buildings / median height / coverage | 1,609 / 39.6 m / 0.733 | 614 / 9.9 m / 0.511 | 2,980 / 13.3 m / 0.600 |

![A/B/C at identical scale, no DNA colours](../../assets/screenshots/procedural-mini-world/play-01e-compare-pure-hybrid.png)

![Transition, normal massing](../../assets/screenshots/procedural-mini-world/play-01e-transition-zoom.png)

![Debug: influence and rule provenance](../../assets/screenshots/procedural-mini-world/play-01e-debug-dna.png)

#### Transect (x from -3300 to -2840, windows 220 m deep; committed world A)

| z (m) | Venice w | Streets in window (kept / adopted / stitch / lane) | Street km/km² | Junctions /km² | Block p50 (m²) | Parcel p50 (m²) | Frontage p50 (m) | Coverage | Height p50 (m) | Frontage built |
|---|---|---|---|---|---|---|---|---|---|---|
| -350 | 0.13 | 12 / 0 / 0 / 0 | 16.6 | 39.5 | 12,220 | 371 | 13 | 0.72 | 32.1 | 0.94 |
| 0 | 0.28 | 17 / 0 / 0 / 0 | 24.1 | 59.3 | 12,220 | 318 | 13 | 0.66 | 28.2 | 0.86 |
| 300 | 0.47 | 18 / 0 / 0 / 4 | 17.8 | 98.8 | 5,948 | 239 | 12 | 0.65 | 20.9 | 0.85 |
| 560 | 0.64 | 27 / 0 / 0 / 6 | 25.9 | 138.3 | 5,948 | 205 | 11 | 0.69 | 17.1 | 0.93 |
| 760 | 0.82 | 34 / 10 / 2 / 7 | 32.1 | 237.2 | 5,947 | 162 | 10 | 0.61 | 13.5 | 0.86 |
| 960 | 0.86 | 44 / 21 / 4 / 12 | 40.5 | 365.6 | 3,785 | 132 | 9 | 0.60 | 13.3 | 0.85 |
| 1200 | 0.91 | 47 / 0 / 0 / 20 | 37.8 | 355.7 | 3,921 | 136 | 9 | 0.66 | 10.0 | 0.88 |

The rule changes are gradual and start inside `c_-3_0` (z = 300), not at the cell edge (z = 512):

- lanes per window: 0 → 4 → 6 → 7 → 12 → 20;
- junction density: about 9×;
- median block: from 12,220 to about 3,800 m²;
- lots: from 371 to about 135 m²;
- median height: from 32 to 10 m.

The grid stays continuous throughout. Waterfront Venice streets appear only where the river is (z 760–960). Street orientation stays orthogonal (concentration 1.0, 0.90 and 0.65 where waterfront streets curve).

#### Verified hybrid block

There are 176 of 200 blocks in `c_-3_1` bounded by kept Manhattan streets together with Venice lanes or adopted Venice streets. Example: block `B04mqzwz05hp6le` (centre E -2,859 / N -858; w 0.93; 9,262 m²; 42 parcels, median 148 m²; 39 buildings). It passes every condition for a hybrid that cannot be explained by either preset:

- **Network:** 0 unresolved crossings in the region; every parcel has frontage; all 2,980 buildings pass containment, shoreline, self-intersection and height validation, one per parcel.
- **Connectivity:** the region passed the real G01B integrity gate inside the growth step.
- **Neither preset:** the result matches neither A (11,467 m² blocks, 420 m² lots, 40 m towers) nor B (no grid).

### C3. Technical regression

| Check | Result |
|---|---|
| No terrain change for visual effect | Coverage is presentation only; terrain and water rasters are unchanged. |
| Stable IDs, ownership, determinism | A fresh session reproduces `fc2ad39d` → `051b3c81`; growing `c_-3_1` leaves `c_-3_0` signatures unchanged. |
| Undo / replay | Node history replays (24.9 s). Browser history (hash `373164d5`) replays exactly in Node. Browser Undo restores the post-survey world, then the initial world. |
| Growth animation | GROWTH-02A playback on the negotiated region; Replay/Skip change nothing and send no request. |
| No stale Seed data | An interrupted 1009 → 6202 switch discards the stale world; label and coverage match the new world. |
| Legacy behaviour | PLAY-01B 28/28. Seeds 6202 and 1009 without a transition give geometry identical to PLAY-01B. PLAY-01C and PLAY-01D are unchanged. |
| Production build | Passes; built page initialises, Touches, Undoes and runs a transition survey (5/5). |

## Performance (headless Chrome, hardware GPU RTX 4060 via ANGLE D3D11; Node 24.19; single runs)

| Measure | Value |
|---|---|
| Hover pointer-to-feedback / frame interval | p95 0.1 ms / p95 13.9 ms |
| Time to first real commit (survey `c_-3_0`) | 9.4 s (worker generation and negotiation) |
| Transition survey `c_-3_1` request to commit | 8.8 s browser. In Node, 8.5 s, of which 4.4 s is negotiation: secondary network, interim blocks, lanes, urban regeneration. |
| Local commits during the pull | 11–16 ms |
| Growth frames | p50 7.0, p95 8.3, max 222 ms |
| Long tasks during growth | **one, 120 ms:** first presentation frame of the denser region (2,980 buildings) |
| JS heap after the run | 29.6 MB (coarse `performance.memory`) |

## Hashes and histories

| World | Hashes |
|---|---|
| A (Manhattan-side) | `fc2ad39d`, `051b3c81` |
| B (Venice-side) | `1b0ec592`, `2125ffee` |
| Browser | `373164d5` |

Histories: [browser](../../../experiments/play-01e/evidence/browser-history.json) · [Node A](../../../experiments/play-01e/evidence/h1-history.json).

## Exact modified files

- **New, `experiments/play-01e/`:**
  - `discovery.js` (rectangular coverage), `HybridDNA.js` (negotiation-v2), `main.js` (map layer), `worker.js`, `palette.js`, `index.html`;
  - copies from PLAY-01D: `HybridSession.js`, `frontier.js`, `renderer.js`, `graphics.js`, `play.css`, `compare.html`, `compare.js`;
  - `evidence/` (6 JSON files and 2 run logs).
- **New scripts:** `scripts/evidence-play-01e.mjs`, `scripts/verify-play-01e-browser.mjs`, `scripts/verify-play-01e-production.mjs`.
- **New captures:** `docs/assets/screenshots/procedural-mini-world/play-01e-*.png` (9) and `play-01e-growth-recording.html`.
- **New docs:** the three PLAY-01E reports.
- **Changed:**
  - `vite.config.js`: one input line, `cartographicWorld`;
  - `FINAL-EXPERIMENT-LOG.md`: §1, §5 and §7;
  - `NEXT_SESSION.md`: top update.

No dependency was installed; `dist/` was regenerated.

## Remaining limitations

- **Unhealed seams with the Venice core.** Mixed-DNA seam healing is still refused by the shared reproduction gate, so the straight cell seam between the transition region and the Venice core remains.
- **One encounter.** Verified on one encounter only (Seed 6202, grown from Manhattan). Venice-side growth yields a valid but weakly negotiated region.
- **Orthogonal lanes.** Lanes keep the grid's orthogonality, and the strongest-Venice fabric is grid-based fine grain, not organic Venice.
- **Sparse Venice endpoint.** It remains a generator limitation on dry terrain.
- **One stall.** A single 120 ms task when the denser transition region is first presented.
- **Pending verification:** physical devices, whole-browser memory, long sessions and human acceptance.
