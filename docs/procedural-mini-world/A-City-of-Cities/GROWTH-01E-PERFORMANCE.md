# GROWTH-01E Seam Performance

- **Date:** 2026-11-18.
- **Question:** where does the GROWTH-01D seam overhead (25.4 s vs 11.1 s per east event) come from, and can it be reduced without weakening correctness?
- **Companions:** [GROWTH-01E-REGENERATION-COMPATIBILITY.md](./GROWTH-01E-REGENERATION-COMPATIBILITY.md), [GROWTH-01E-VERIFICATION.md](./GROWTH-01E-VERIFICATION.md).

## 1. Baseline

- **Git:** `git status` before the task in `experiments/directional-growth/evidence/growth-01e-git-status-baseline.txt` (601 entries, unrelated work kept).
- **Files:** experiment-file hashes in `growth-01e-files-before.txt`.
- **Hashes (seed 6202 east):**
  - G01C `c004efb3`;
  - G01D `69da108c`;
  - default `e6d2869a`.

## 2. Profile of the G01D Seam Path (Phase 1)

Stage timers (`profile` on every seam result). Seed 6202, G01B + G01D, east drag, cold, clean single-process run:

| Stage | Seam `c_-3_0 \| c_-2_0` | Seam `c_-4_0 \| c_-3_0` |
| --- | --- | --- |
| Region generation (`runGrow`; same as G01C) | 3.6 s + 3.2 s per region | — |
| Reproduction gate, blocks | 239 + 289 ms | 389 ms (c_-3_0 cached) |
| Reproduction gate, parcels | 2,069 + 1,935 ms | 1,980 ms |
| Reproduction gate, buildings + vacate | 1,560 + 1,101 ms | 1,182 ms |
| Window stitch | 11 ms | 8 ms |
| Window blocks | 282 ms | 277 ms |
| Window parcels | 2,135 ms | 2,324 ms |
| Window buildings (completed blocks) | 313 ms | 326 ms |
| Detection, validation | 20 ms | 15 ms |
| Mapping, commit | 187 ms | 183 ms |
| **Seam total** | **10.1 s** | **6.7 s** |

**Confirmed bottlenecks:**
1. **Gate extent.** The reproduction gate re-ran every region's whole urban chain (about 200 blocks) to prove what matters for about 20–25 fragment blocks: 66 % of the overhead.
2. **Window extent.** Window parcels subdivided every window block (about 150) when only the about 12 completed blocks are kept: 25 %.

A CPU profile placed the parcel cost in the lot distance field (`lotNearest` / `lotsNear`), which scales with the area of the blocks subdivided, not with a fixed setup.

**Duplicated computation.**
- The gate repeats what `WorldContext` generated moments earlier, but through the public chain. That repetition is the proof, so it cannot simply be skipped.
- Within one session the region gate was already cached; across sessions (replay, redo, a second run) nothing was reused.

## 3. Changes (Equivalence Kept)

| Change | Where | Why it is equivalent |
| --- | --- | --- |
| `onlyBlockIds` (opt-in, identity mode only) | `seed-terrain/ParcelGenerator.js` (shared; default path unchanged) | Lots never cross a block (runs, corner joins and the lot field are "same block only") and spatial identity orders runs by their own keys. The sample loops cover the named blocks' extent only, and samples outside it belong to other blocks. **Tested:** the restricted run equals the full run on the selected blocks as complete objects (3 regions, 27–44 blocks each; T4). |
| Gate on the replaced objects | `seamHealing.js` (`reproducesBlocks`) | The public chain is re-executed on exactly the fragment blocks the seam replaces (stored blocks → parcels → buildings → vacate) and compared as complete objects. A single-prototype Local DNA precondition keeps every mixed-DNA seam refused, as in G01D. |
| Window parcels for the completed blocks only | `seamHealing.js` (`mode: 'g01e'`) | Same `onlyBlockIds` equivalence |
| Bounded caches (`SEAM_CACHE`: 16 plans, 64 gate results, LRU, module level) | `seamHealing.js` | The key holds every input of the result: both regions' identity, all stored signatures, seeds, growth order, the geometry policy, the fragments other seams removed and building overrides. Values are never mutated. A hit returns the same object the computation produced. |

**Policy.** `geometryPolicy: 'g01e'` selects this path. `g01d` keeps the GROWTH-01D path unchanged, and the page uses `g01e`.

**Geometry validation is never skipped.** Every computed plan runs the full validation; a cache hit returns a plan that was validated when it was computed.

## 4. Results

### Reference case (seed 6202 east; clean single-process run)

| Policy | Event | Seam overhead | Hash |
| --- | --- | --- | --- |
| G01C (no healing) | 11.4 s | — | `c004efb3` |
| G01D | 27.5 s | 16.8 s | `69da108c` |
| **G01E cold** | **14.7 s** | **3.6 s** (1.9 + 1.7 s) | `69da108c` |
| **G01E warm** | **11.1 s** | **0 s** (2 / 2 plan-cache hits) | `69da108c` |

**Against the target:**
- **Cold:** the additional overhead over G01C is **+3.4 s**, inside the 5 s aspiration, with identical geometry.
- **Warm:** the overhead is gone.

**Remaining cold seam cost (per seam):**

| Item | Time |
| --- | --- |
| Fragment gate | 0.55–0.76 s |
| Window parcels | 0.37–0.48 s |
| Window blocks | 0.24–0.31 s |
| Window buildings | 0.24 s |
| Mapping | 0.15 s |

The dominant remaining cost is region generation itself (3–4 s per region), which this task does not change.

### All worlds (`growth-01e-evidence.json`)

This run was taken on a loaded machine, so absolute times are about 1.7× the clean run; the ratios are what to compare.

| World | Seam time G01D | Seam time G01E cold | Ratio | G01E warm | Hash identical (G01D = G01E cold = G01E warm) |
| --- | --- | --- | --- | --- | --- |
| 6202 east, south, north | 62.8 s | 10.9 s | 5.8× | 0 s (6 / 6 hits) | yes (`7d60df5b`) |
| 6202 diagonal | 38.3 s | 8.1 s | 4.7× | 0 s (4 / 4) | yes (`d0bbc2e6`) |
| 1009 east, south, diagonal | 74.1 s | 10.7 s | 6.9× | 0 s (8 / 8) | yes (`43c5a52b`) |
| 4242 east, south, diagonal | 28.2 s | 2.5 s | 11.4× | 0 s (4 / 4) | yes (`f89582b2`) |

**Memory** (heap after collection; `--expose-gc`):
- 10 MB at start;
- 16–20 MB after each world, including the session;
- caches hold at most 8 plans and 14 gate results in these runs (caps 16 and 64).

## 5. Responsiveness (Phase 5)

Measured in the page, seed 6202 east, G01E. The worker computes and the main thread only draws.

| Measure | Dev | Production build |
| --- | --- | --- |
| Interaction feedback (drag preview) | ≤ 0.3 ms per move | — |
| Release → first verified region on screen | 4.4 s | 4.9 s |
| Release → seam stage starts (status "Completing blocks across …") | 10.3 s | 11.6 s |
| Seam work (worker) | 4.4 s | 4.0 s |
| Release → committed world settled | 15.0 s | 15.9 s |
| Main thread: max frame gap / long tasks | 38 ms / 0 | — |

**Reading the numbers.** These are separate stages, not one figure:
- regions appear as soon as each is verified;
- the seam stage is announced as such;
- settlement is the end of the event;
- there is no animation standing in for computation.

## 6. Limits

- **The cache is per worker and process.** A page reload starts cold; a persistent (disk) cache was not added.
- **Cold cost is dominated by region generation** (unchanged).
- **Every new seam still pays the fragment gate once.** Recording a gate result at region generation time would need the private trait field.
