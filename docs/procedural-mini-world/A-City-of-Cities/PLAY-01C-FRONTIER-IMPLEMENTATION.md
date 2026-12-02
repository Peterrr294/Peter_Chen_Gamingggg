# PLAY-01C — Frontier and Discovery Implementation

Status: implemented as an isolated presentation slice over PLAY-01B; pending human review. Visual rules: [visual language](./PLAY-01C-VISUAL-LANGUAGE.md). Evidence: [visual verification](./PLAY-01C-VISUAL-VERIFICATION.md).

## Boundary of the change

PLAY-01C changes how the world is drawn, not what the world is.

- The worker uses the unchanged PLAY-01B `DiscoverySession`, PLAY-01A transactions and PLAY-01A scene export. `experiments/play-01c/worker.js` differs from `play-01b/worker.js` only in module paths.
- The only difference inside the worker is the building tone baked into the pre-rendered bitmaps (`palette.js`). Footprints, heights, projection and layer layout are identical.
- Every request is a PLAY-01B request (`prepare`, `activate`, `discard`, `apply`, `undo`, `export`, `inspect`). No new message, cache or generator call exists.
- Measured: identical initial hash (`b443edf9`), identical per-chunk geometry signatures, and identical hash after the same real survey (`45b6f659`) in PLAY-01B and PLAY-01C.

## Separation of data and presentation

| Concern | Authoritative (worker) | Presentation (page) |
|---|---|---|
| Where data exists | Committed region list | `DiscoveryMask.availableAt(x, z)`: exact square test, no feather |
| How visible it is | — | `presentationAt(x, z)`: fog alpha 0–1 from the signed distance field |
| What can grow | Candidate index (`PlaySession.index`) | `UrbanFrontier.lots`, `influence()`, `touchTarget()`: read-only views |
| What grew | Accepted event, state hash | Short-lived highlight; construction playback |

Presentation never writes to scene data. The only state it keeps is a per-scene set of lots the worker refused, which affects the frontier tint only.

## Discovery mask (`discovery.js`)

1. **Rasterise data.** Each committed 1,024 m square is filled into a world-space grid. Resolution is 4 m, or coarser so the longest side stays at most 2,048 px.
2. **Signed distance.** Two 3-4 chamfer passes give `inside`, the metres from a data pixel to the nearest non-data pixel, and `toData`, the metres from any pixel to the nearest data pixel.
3. **Organic edge.** World-anchored value noise (an integer hash of world coordinates at 190 m and 62 m wavelengths) shifts the edge inward only: `e = inside - noiseM * noise`. Fog alpha is `1 - smoothstep(0, featherM, e)`, plus the optional inner shadow. Outside data, alpha is always 1.
4. **Drawing.** One RGBA canvas, bilinear-scaled with the view. It is rebuilt only when the region set changes: a world opens, a region is committed, or Undo removes one. It is never rebuilt on pointer movement or on local commits.

Consequences:

- Uncomputed space is never shown, because the soft band lies inside data.
- Internal shared edges between committed regions produce no fog seam (measured alpha 0 on the shared edge).
- The organic edge has a cost: computed data within 36 m of the data boundary (measured bound 42 m) is fully veiled, and up to about 150 m is tinted. On Seed 6202, 8 of 161 vacant lots and 381 of 1,793 sampled water pixels are fully veiled. All of them remain available data and stay inside that band. `?debug=cells` exposes this band.

## Region reveal (survey)

- **While computing:** the PLAY-01B worker generates one 1,024 m region, taking 3.6 to 4.6 s in the final recorded runs. The page shows a pulsing glow at the request point. The fog is unchanged.
- **On commit:** the new mask is built (24 to 28 ms on the main thread). `revealJob()` stores, for the new region's block of mask pixels plus its feather band, the previous presentation alpha and the distance to previously revealed data. Over 1.6 s, which covers the real *terrain and water* and *roads* stages of the GROWTH-02A sequence, a front at distance `D(t)` interpolates each pixel from its old to its new alpha. Only that block is written (`putImageData`), costing p95 2.5 ms per frame.
- **Playback:** the GROWTH-02A stages (terrain, roads, blocks, parcels, footprints, extrusion; no land use) are drawn for the presented region only. Settled regions keep their bitmaps in south-to-north painter order. PLAY-01B redrew all buildings of all regions every frame during playback: 76.4 ms p50 per frame against 7.0 ms here.
- Frontier tints and the influence preview are withheld inside a presented region until its parcel stage completes (3.0 s).
- **Skip** restores the final mask block exactly. **Replay** reruns the fog front from the stored job; this is valid only while the same mask is active. Neither sends a request.
- **Undo** of a survey returns a new scene from the worker. The mask rebuilt from it equals the pre-survey mask (sampled alpha identical).

## Urban frontier and influence (`frontier.js`)

- `lots`: candidates with `floors = 0` whose footprint box lies within `ADJACENT_M` (30 m) of a committed building's footprint box. Built from the worker's candidate list, it is recomputed after each local commit (0.5 to 1 ms).
- `influence(p, d, used)`: the pull filter and score copied from `PlaySession.select`. This includes the 120 m radius, a forward offset of at least -12 m when moving, the score `distance - 0.55 * forward`, the direction normalisation, millimetre position rounding, and exclusion of lots already used by the gesture. It uses a 64 m bin index, so hover cost is independent of world size.
- `touchTarget(p)`: the point-in-lot test used for Touch.

**Refusals.** The candidate index cannot know whether the generator will produce a valid building. `scripts/measure-play-01c-frontier.mjs` ran the real transaction on all 161 vacant lots of Seed 6202: 107 were accepted and 54 were refused ("No valid generated building for this parcel"), and Undo restored the world hash after each. That outcome depends only on the lot's own rule and block, so after the worker refuses a lot for such a reason the page removes it from the frontier tint for the life of that scene. The pull preview still follows the solver, which also does not know.

## Gestures

- **Touch to Grow:** a solid outline on the lot under the cursor, a dashed outline while computing, a warm fill fading after commit, or a failure mark.
- **Pull to Shape:** the 120 m circle, the solver-weighted wash, a direction tick and a dashed next lot that follows direction changes. Every accepted event adds its own highlight; nothing is reset between events. The mask object is unchanged across a 6-commit held pull.
- PLAY-01B already performs multiple actual local commits per held gesture, so no event is simulated. A held pull that reaches unexplored space triggers one real 1,024 m survey; terrain generation is not incremental below that size.
- Existing behaviour, unchanged: after a refused pull target, a stationary hold waits for the next pointer move before trying again.

## World Seed and Origin DNA transitions

The PLAY-01B latest-only preparation is unchanged. During it the old world stays drawn and navigable, and a one-line status pill names the world being prepared. A fresh scene gets its own mask before activation, and the mask, frontier and highlight state are swapped with the scene. Superseded preparations are discarded and their masks disposed. Cached worlds keep their masks, so switching between them builds none.

## Public presentation parameters (8)

| Parameter | Value | Spatial meaning |
|---|---|---|
| `featherM` | 44 m | Depth of the soft edge inside known data |
| `noiseM` | 36 m | Maximum inward irregularity of the discovery edge |
| `shadow.widthM` / `shadow.alpha` | 70 m / 0.16 | Inner shadow band behind the edge |
| mask resolution | 4 m (adaptive) | World size of one mask sample |
| `ADJACENT_M` | 30 m | Distance from built fabric within which a vacant lot counts as frontier |
| `REVEAL_MS` | 1,600 ms | Fog-front duration, equal to the end of the GROWTH-02A roads stage |
| highlight / failure | 900 / 2,400 ms | Lifetime of the commit and refusal marks |

`RADIUS_M` (120 m) mirrors the solver and is not a presentation parameter.

## Resource lifecycle

- Each prepared scene owns one mask: about 2.3 MB of typed arrays and canvas on the default world. It is released when the scene is replaced or a stale preparation is discarded.
- At most three worlds are retained (PLAY-01B rule). Six cached switches left two scenes and two masks, with five masks disposed during the run.
- Per frame: one mask `drawImage`, frontier lots within the view, and influence rows from bins. No per-frame building rebuild outside a presented region.

## Files

New: `experiments/play-01c/` (`index.html`, `play.css`, `main.js`, `discovery.js`, `frontier.js`, `palette.js`, `renderer.js`, `graphics.js`, `worker.js`, `evidence/`); `scripts/verify-play-01c-browser.mjs`, `scripts/verify-play-01c-production.mjs`, `scripts/measure-play-01c-frontier.mjs`. Changed: one input line in `vite.config.js`. `renderer.js` and `graphics.js` are copies of the PLAY-01B files with the building tone and an optional per-region drawing hook added. `main.js` keeps the PLAY-01B input, scheduler and world-switch logic.
