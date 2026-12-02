# CITY-02D — Verification, Performance and Handoff

Status:
- **D1 passes.**
- **D2 passes for the transition region.** Both DNA fields change real geometry, with no chunk-level rule switch inside the region and verified hybrid blocks.
- **One residual remains:** street density changes at the chunk edge where the growing city changes; it needs two shared-interface changes, proposed in the [rule negotiation report](./CITY-02D-RULE-NEGOTIATION.md#residual-the-chunk-edge-where-the-base-city-changes).
- **Overall CITY-02D is therefore not claimed complete.**

Pending human review. Not committed, pushed, merged or deployed.

Related: [origin-first terrain](./CITY-02D-ORIGIN-FIRST-TERRAIN.md) · [DNA influence field](./CITY-02D-DNA-INFLUENCE-FIELD.md) · [rule negotiation](./CITY-02D-RULE-NEGOTIATION.md) · [morphology comparison](./CITY-02D-MORPHOLOGY-COMPARISON.md).

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/city-02d/index.html> (`?debug=dna` shows the influence field).

Reference session:
1. Plant Manhattan in chunk (−4, 0).
2. Plant Venice in chunk (−4, −4); its latent anchor is water.
3. Found both cities.
4. In Grow mode, click the preferred chunks.

Use the bundled Node:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02d.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02d-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02d-production.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01b.mjs
```

## Results

| Suite | Result |
|---|---|
| Node evidence | 16/16 ([raw](../../../experiments/city-02d/evidence/genesis-dna-evidence.json), [seam windows](../../../experiments/city-02d/evidence/seam-windows.json)) |
| Browser (real clicks and drag) | 8/8 ([raw](../../../experiments/city-02d/evidence/browser-verification.json)) |
| Production build | 4/4: the built page founds both cities through terrain events and its history replays in Node ([raw](../../../experiments/city-02d/evidence/production-verification.json)) |
| PLAY-01B regression | 27/28: only the byte-identity guard on the two existing opt-in hooks (CITY-02A, CITY-02B). CITY-02D adds no shared change; it reuses the CITY-02A terrain hook. |
| Previous worlds | PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4` and CITY-02C `ebeab1d2` reproduce |

### Required validation

| Area | Check | Result |
|---|---|---|
| E1 | Origins on latent low land, deep water and steep terrain | Planted for both DNAs; never refused for terrain |
| E1 | Valid and invalid spacing, multiple origins, relocation before founding | 5 × 5 and 4,096 m refused; three origins planted; the Venice origin moved (−2, −4) → (−4, −4) |
| E2 | Valid initial land for all supported origins | 6 of 6 cities valid (land ≥ 71 %, anchor dry, 0 crossings, 0 invalid buildings) |
| E2 | Cross-chunk continuity, no steps, water boundaries | 6 edges identical; no water mismatch; steepest gradient 0.787 against 0.801 latent |
| E2 | Determinism, no change to committed terrain, undo and replay | Replay exact (terrain key equal); 0 of 16,641 committed samples changed; undo removes the event |
| E3 | Influence at positions across chunk boundaries; the generator reads it | Jump below 1e-4; records equal the recomputed field within 0.0005 |
| E3 | Pure Manhattan, pure Venice, two-origin | See the [morphology comparison](./CITY-02D-MORPHOLOGY-COMPARISON.md) |
| E4 | Five analytical views; a transitional geometry with material contributions from both DNAs | 81 hybrid blocks (grid streets plus Venice streets or lanes, blended lots and buildings) |

## Hashes

| World | Hashes |
|---|---|
| Node world C (8 events) | `51111b44`, `9a515052`, `7ce5105c`, `e8a05a79`, `fca6f3c2`, `664e284f`, `fcb3c18f`, `2978ecb4` ([history](../../../experiments/city-02d/evidence/world-history.json)) |
| Terrain events | Manhattan `366340cc`, Venice `8f70ecce` |
| Browser session | 8 events (plant, plant, move, found, found, three grows); replays exactly in Node. Its final hash `fcb3c18f` equals Node world C after the same three growths: the move leaves the same world state as planting there directly ([history](../../../experiments/city-02d/evidence/browser-history.json)). |

## Performance (headless Chrome with a hardware GPU; Node 24.19; single runs)

| Measure | Value |
|---|---|
| Origin placement | click to planted 17 ms; destination preview validation p50 3.3 ms (no terrain probes) |
| Initial terrain generation (event) | 172 ms (Node, including validation probes) |
| Founding (terrain + city) | Node 5.1 s (Manhattan), 2.4 s (Venice); browser 12.9 s / 8.8 s, including the scene and construction playback |
| Time to first committed urban growth | Node 8.8 s for the first grown chunk; browser 13.7 s from the click, including playback |
| DNA sampling | 0.73 µs per `influenceAt` |
| Hybrid network and urban regeneration (`c_-4_-2`) | 4.2 s (Node) |
| Seam reconciliation | Inside each growth step. Mixed-DNA seams are refused immediately by the shared gate, so no reconciliation time is spent on them (not separately timed). |
| Frame interval during growth | p50 7.0 ms, p95 13.8 ms; no long tasks |
| Memory | page JS heap 37.5 MB; Node heap 307 MB after all evidence worlds |
| Undo / replay | browser undo 24.7 s; Node replay of 8 events 36 s (exact re-execution) |

## Exact modified files

- **New, `experiments/city-02d/`:**
  - `terrain.js` (origin-first terrain events);
  - `influence.js` (continuous influence);
  - `InfluenceSession.js` (scripted copy of the PLAY-01E session with the influence field);
  - `GenesisOriginWorld.js` (extends the CITY-02C world);
  - `worker.js`, `main.js`, `index.html`, `grid.css`;
  - `evidence/`.
- **New scripts:** `scripts/evidence-city-02d.mjs`, `scripts/verify-city-02d-browser.mjs`, `scripts/verify-city-02d-production.mjs`.
- **New captures:** 11 files, `docs/assets/screenshots/procedural-mini-world/city-02d-*.png`.
- **New docs:** the five CITY-02D reports.
- **Changed:**
  - `vite.config.js`: one input, `originGenesis`;
  - `FINAL-EXPERIMENT-LOG.md`, `NEXT_SESSION.md`;
  - `dist/`: regenerated.
- **No shared module changed.**

## Remaining unsupported cases

- **Seam residual:** street density still switches at the chunk edge where the base city changes. It needs the two shared-interface changes proposed above (negotiation rules as a parameter; a mixed-DNA seam rule).
- **MODIFIED terrain never produced:** committed terrain is never changed, and an explicit regeneration event is not implemented.
- **Growth is still per 1,024 m chunk.** Influence is per position, but the base network is chosen per chunk (the growing city).
- **One founded city per DNA**, and only Manhattan and Venice.
- **Venice cores are sparse on some sites,** with few streets and large leftover blocks.
- **Slow undo and replay:** they re-execute the history (25–36 s).
- **Pending verification:** other seeds, devices, long sessions and human acceptance.
