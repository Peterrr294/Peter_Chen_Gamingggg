# CITY-03C Verification

Task CITY-03C, phase 7. Seed 6202. Base world `9fcda722`; after four pocket events `ee7cfb71`. Bundled Node `v24.19.0`, Chrome with GPU (ANGLE / D3D11, RTX 4060).

## Results

| Suite | Script | Result |
|---|---|---|
| Node benchmark | `scripts/evidence-city-03c.mjs` | **8/8** |
| Browser (dev server 4470) | `scripts/verify-city-03c-browser.mjs` | **7/7** |
| Production (`vite build` + preview 4471) | `scripts/verify-city-03c-production.mjs` | **4/4** |
| PLAY-01B guard | `scripts/verify-play-01b.mjs` | 27/28; the same two pre-existing hook files as in CITY-02D to CITY-03B (`seed-terrain/NetworkGenerator.js`, `growing-world/WorldGrowthController.js`); CITY-03C edits no shared module |

## Integrity Checks

| Requirement | Evidence |
|---|---|
| Streets, blocks and parcels unchanged | region signatures for network, blocks and parcels are identical before and after every pocket |
| Buildings inside legal areas, not on water | all 325 grammar footprints pass the PLAY-01A validator (inside the parcel at 0.5 m samples, shoreline, plinth); failed parts fall back to the original building with a reason |
| No overlaps | 0 overlapping footprints between parcels in every window |
| Parcel frontage | each street-wall and court part starts on its parcel's frontage line; corner parts on the second line |
| Real courtyards | every block assigned the court rule encloses a GROWTH-02B courtyard (A2: 2 blocks, 6,085 m² each); blocks with an open parcel ring are refused the rule |
| Ownership outside the window | buildings outside the window's parcels keep id, height and polygon (1,666 / 1,700 / 603 / 2,205 buildings in A1 / A2 / B / C) |
| Determinism | the grammar run twice on the same inputs gives the same signature; Node and Chrome reach the same hash `ee7cfb71` |
| Undo / replay | Node replay of 13 events is exact; undo returns the parent hash; in the browser, Undo then the same pocket returns `ee7cfb71` |
| Camera | World / City / Explore switches and orbiting never change the hash or record an action |
| Legacy | the CITY-03B world `6a1dcb34` replays unchanged under its own class |
| Production | the built page has the controls in History and debug (still 3 view buttons), commits a pocket, has no errors, and its history replays in Node |

## Performance

| Measure | Value |
|---|---|
| Grammar per window (Node) | 5–24 ms; overlap check 0–1 ms; validation of the result 3–6 ms |
| Pocket event in Node (commit + hash) | 6–22 ms |
| Measurement per window | 18–33 ms; 2.0 s for window B (courtyard raster of one 0.24 km² block) |
| Browser, request to visible | 0.92–1.03 s |
| City View frames | P50 7.0 ms, P95 7.3 ms |
| Memory | Node heap 256 MB; browser heap 121 MB |
| World build / full replay (Node) | 53 s / 51 s, dominated by the existing growth generators |

## Stop-Condition Check

- **A real procedural neighbourhood that is spatially richer.**
  - Met for Manhattan: closed street walls; attached rows; corner accents; real perimeter courts 3× larger in A2.
  - Partly met for Venice: waterfront rows and attached frontage rows, but the empty block interior remains (parcel dependency).
- **The same engine produces at least two coherent, visibly different organisations.** Met: street-wall core, perimeter-court ring and Venice waterfront rows, all from one engine; plus a blended transition.
- **Architecture improved, not just rendering.** Met: footprints, heights and the court voids changed in the World State (new hash, exact replay). The renderer and materials did not change.

## Limitations

1. **Venice density needs parcels.** 83 % of Venice block area has no parcel; the grammar cannot and does not fill it. Next dependency: interior lanes and interior parcelization for `veniceWaterNetwork`.
2. **No literal party walls.** The parcel generator keeps about 1 m between parcels. Attachment is measured within that separation (1.2 m), as documented.
3. **Venice has no court blocks.** Its parcel rings are open (ring gaps of 196–409 m), so the court rule never qualifies, as designed.
4. **Court eligibility is rare in Manhattan.** Only blocks with closed parcel rings qualify (11 of 82 blocks in c_-4_2), because of corner remnants in the parcel generator.
5. **Validator fallbacks.** 11 Venice parcels kept their original building because the half-plane band left a non-convex parcel. A polygon intersection would fix this.
6. **Transition window C.** Only street-wall blocks qualified. The blended parameters change heights and depths, but not the rule mix.
7. **Presentation.**
   - The World View construction sequence is a highlight over final geometry.
   - The 3D court-ring tint comes from the existing courtyard flag.
   - No recording was made (optional; **pending**).
8. **Earlier limits carry over.** Genesis is not influence-blended, and DNA fusion is not claimed.

## Exact Modified Files

New:
- `experiments/city-03c/pocketGrammar.js`, `pocketMetrics.js`, `PocketWorld.js`, `main.js`, `worker.js`, `index.html`, `studio.css`
- `experiments/city-03c/evidence/benchmark-evidence.json`, `pocket-history.json`, `browser-verification.json`, `browser-history.json`, `production-verification.json`
- `scripts/evidence-city-03c.mjs`, `scripts/verify-city-03c-browser.mjs`, `scripts/verify-city-03c-production.mjs`
- 18 PNGs `docs/assets/screenshots/procedural-mini-world/city-03c-*.png`
- `docs/procedural-mini-world/A-City-of-Cities/CITY-03C-REFERENCE-STUDY.md`, `CITY-03C-POCKET-BENCHMARK.md`, `CITY-03C-MORPHOLOGY-GRAMMAR.md`, `CITY-03C-MULTISCALE-EXPLORATION.md`, `CITY-03C-VERIFICATION.md`

Modified:
- `vite.config.js` (one input, `pocket`)
- `docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md`
- `docs/procedural-mini-world/NEXT_SESSION.md`
- `experiments/play-01b/evidence/node-verification.json` (rewritten by the guard run)

The page files are generated from the CITY-03B page by a patch script with exact anchors. No CITY-03B, CITY-03A, CITY-02F, PLAY-01A or GROWTH-02B source changed. Nothing is committed, pushed or deployed.
