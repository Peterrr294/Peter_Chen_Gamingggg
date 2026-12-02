# GROWTH-02A Verification

- **Date:** 2026-11-18.
- **Result: 18 / 18 pass** (`scripts/verify-growth-02a.mjs`, final run).
- **Outputs (isolated, new names):**
  - `experiments/directional-growth/evidence/growth-02a-*.json`;
  - twelve `growth-02a-*.png` screenshots.
  - No earlier evidence was rewritten.

**Order:**

```
node --max-old-space-size=8192 --expose-gc scripts/measure-growth-02a-roads.mjs
node scripts/growth-01b-compat.mjs growth-02a-compat-after
npm run build
node --max-old-space-size=8192 --expose-gc scripts/verify-growth-02a.mjs
```

## 1. Acceptance Tests

| # | Test | Result |
| --- | --- | --- |
| 1 | Manhattan grid alignment measured and classified | PASS (C1). Seeds 6202 / 1009 / 4242 / 777, both policies: every grid segment on its family (max 0.000°). Only adaptive connectors deviate. The 6202 axis (88.8°) comes from the terrain water-direction rule. |
| 2 | Unintended misalignments corrected | PASS (C2). None found in the generator. The policy G02A snaps the weak 1.2° axis: streets meet the region frame at 0° (was 1.2°); wedge edge lots 61 → 21; no kink. |
| 3 | Water and terrain constraints respected | PASS (C3). Seed 777's 19.2° shoreline axis is kept. Seeds 1009, 4242 and 777 are byte-identical under G02A. Truncations remain truncations. The Venice reference network is unchanged. |
| 4 | Cross-region ports and connectivity | PASS (C4). Paired ports ≤ 0.1 m and 0.0°; shared grid phase; every grown region passes the G01B gate. |
| 5 | Blocks and parcels valid | PASS (C5). No block vertex inside a corridor; lot axis = road axis; every seam passes the GROWTH-01D checks. |
| 6 | G01E seam healing deterministic | PASS (C6). Replay gives the same hash (`43385d8b`) and seam signatures. |
| 7 | Final animated world = final instant world | PASS (C7). The settled screenshots with the sequence on and off are identical (pixel hash `aee6326259514ab0` both). |
| 8 | Animation does not change hashes or RNG | PASS (C8). Page hash with the sequence on = off = Node (`43385d8b`). |
| 9 | Stage geometry = generated artifacts | PASS (C9). Every layer is drawn from the committed region payload, whose roads, blocks, parcels and buildings equal Node in count and signature. |
| 10 | No fictional land use | PASS (C10). No land-use stage; no program field in the payload. |
| 11 | Failed generation leaves no geometry | PASS (C11). The refused west drag commits nothing, starts no sequence, and leaves the hash unchanged. |
| 12 | Undo restores the exact prior world | PASS (C12). East, then undo, gives the initial hash; the grown regions are gone. |
| 13 | Replay does not regenerate | PASS (C13). Replay plays the recorded regions with no message to the worker. |
| 14 | Camera responsive | PASS (C14). A right-drag pans the map while regions are being constructed; 0 long JS tasks while the worker generates. |
| 15 | Animation overhead measured separately | PASS (C15). See section 2. |
| 16 | Legacy scenes keep their default behaviour | PASS (C16). The default-policy battery is identical to the pre-GROWTH-01B baseline. |
| 17 | Production build | PASS (C17). The built page uses G02A with the sequence and reaches the Node hash. |
| — | No page errors | PASS (B1). |

## 2. Performance (Clean Runs, Seed 6202 East)

Four page runs, alternating modes, no polling, headless Chrome with software rendering:

| Measure | Sequence on (2 runs) | Sequence off (2 runs) |
| --- | --- | --- |
| Worker time (mean) | 11.06 s | 10.42 s |
| Release → first committed region | 3.32 s | 3.18–3.38 s |
| Release → settled world (mean) | 11.33 s | 10.63 s |
| Sequence still playing after settlement | 3.4–3.6 s (Skip ends it) | — |
| Main thread: p95 / max frame gap | 4 ms / 67–79 ms | 4 ms / 58–71 ms |
| Long JS tasks while generating | 0 | 0 |
| Per-frame draw time (sequence) | ≤ 10.1 ms | — |
| Layer waits | 0 ms (regions); 96–138 ms (seams) | — |

**Overhead.**
- The sequence adds about 0.6 s (≈ 6 %) to worker time in this headless run, from CPU contention of software rasterisation.
- It adds no wait before the player can continue.

**Node reference** (no page): G02A east event cold about 14.7 s, warm about 11.1 s, as G01E ([GROWTH-01E-PERFORMANCE.md](./GROWTH-01E-PERFORMANCE.md)).

**One earlier run is discarded** as a measurement: it showed a 1,088 ms gap and an 18.8 s worker time with the sequence on, and the alternating repeat did not reproduce it (machine load). It is kept in section 4.

## 3. Hashes

| State (seed 6202) | Hash |
| --- | --- |
| G01E east | `69da108c` |
| G02A east (page = Node, sequence on and off) | `43385d8b` |
| G02A east + south + north | `ee1cde0f` |
| Seeds 1009 / 4242 / 777 east (G01E = G02A) | `5b20b2ad` / `52c745f0` / `e5e4ddbe` |
| Default policy east | `e6d2869a` (unchanged) |

## 4. Failures on Record

1. **Region cache rebuild blocked the main thread** (288 ms). Caches and stage layers are now drawn progressively (6 ms per frame), and canvases are allocated lazily.
2. **Per-frame vector drawing of every footprint during extrusion** gave 150–200 ms frames. Stages now compose pre-rendered layers.
3. **First palette** was too dark (heavy wall mass). It is now restrained: light roofs, shaded walls, 0.4 projection.
4. **C7 first run:** the pictures differed only by the hover outline under the parked cursor. Both comparison captures now clear the hover and hide UI chrome.
5. **C13 crash:** the hidden toolbar blocked the Replay click (test order).
6. **C14 first run:** the harness polled the page every 120 ms (40 long tasks). Responsiveness is now measured in clean runs.
7. **Seam ghosting:** inside completed blocks the replaced buildings showed through. There were two causes:
   - the pre-seam cache was dropped when the region was re-sent;
   - a region in two seams excluded only the last seam's fragments.

   Fixed by keying builds by region and target, and by accumulating exclusions per event.
8. **One timing outlier** (worker 18.8 s, 1,088 ms gap) did not reproduce in four alternating runs.

## 5. Modified Files

**Shared module:** `experiments/seed-terrain/NetworkGenerator.js`, the opt-in `GRID_G02A` / `withGridPolicy` (default path unchanged, C16).

**GROWTH experiment:**
- `experiments/directional-growth/`:
  - `GrowthSession.js`: the `g02a` policy;
  - `growthWorker.js`: blocks, parcel blocks, generation time and parent side in region messages, `seamBuild`, page default `g02a`;
  - `main.js`: extruded rendering, progressive caches and layers, the construction integration, three controls, metrics;
  - `index.html`: the three buttons;
  - `construction.js`: new.
- `scripts/measure-growth-02a-roads.mjs` and `scripts/verify-growth-02a.mjs`: new.

## 6. Remaining Limitations

- **Region stages are a playback** of committed artifacts, started live per region. Streaming inside the generator needs stage callbacks in `WorldContext`.
- **No land-use stage:** there is no program data in this world.
- **Seam stages** are live only, not in Replay.
- **G02A leaves more frontier strips** in reserve until neighbours grow (see the road note).
- **Measurements are headless**, with software rendering.
- **Not reviewed by people yet.**

## 7. Recommendations for GROWTH-02B

1. **Morphology grammar from the measured context.**
   - The street wall per block face, by road class and density (GROWTH-02 proposal A), now on exact cardinal faces.
   - Building-only regeneration of seam blocks (G01E) is the path to apply it.
2. **Frontier strips as provisional open space** (edge yards), not invisible reserve, so the frontier reads as a frontier.
3. **A land-use model** that produces authoritative program data per parcel. The construction sequence can then add its land-use stage without inventing categories.
4. **Optional:** stage callbacks in `WorldContext`, so roads can stream before buildings are computed. This needs approval for the shared module.
