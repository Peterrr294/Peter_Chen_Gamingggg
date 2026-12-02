# TWIN-02 Terrain Look and Vegetation

- **Task:** TWIN-02, 2026-11-10. Branch `experiment/procedural-growing-world`.
- **Status:** Implemented. Node 4 of 4, browser 5 of 5. The browser-only rerun reused configuration-matched Node evidence. **Pending human review.** Not committed.
- **Open it:** `http://127.0.0.1:4300/experiments/city-of-cities/index.html?world=twin` (dev server as in [TWIN-01](./TWIN-01-MANHATTAN-FEZ-SHOWCASE.md)).
  - Before / after on the same snapshot: add `&look=classes&vegetation=0` for the TWIN-01 rendering.
  - Switch: "Vegetation" in the Growing world panel.
- **Verify:** `node --max-old-space-size=8192 scripts/verify-twin-02.mjs`. Evidence: `experiments/city-of-cities/evidence/twin-02-terrain-vegetation.json`.

**Scene:**
- The TWIN-01 showcase, seed 6202, stage "after contact" (step 34, 36 regions).
- Two fixed cameras:
  - overview of both cities;
  - close-up of Fez `c_-2_0`, the slope and river bend at the meeting edge with Manhattan.

## 1. What Was Hard to Read (before)

- **Slopes:** the terrain used analysis colours (flat green = buildable, brown = steep, pink = the old transition band). Relief and aspect did not read.
- **River banks:** they had the same flat green as any other land.
- **City / nature interface:** a pink strip on every chunk edge drew the chunk grid, not the landscape.

## 2. Changes (render only)

| File | Change |
|---|---|
| `experiments/city-of-cities/TerrainLook.js` | **New.** Landscape colours from the chunk's own fields |
| `experiments/city-of-cities/Vegetation.js` | **New.** Deterministic vegetation rule plus an instanced view |
| `experiments/city-of-cities/main.js` | `?world=twin` only: apply the colours and vegetation per rendered chunk; release them with the chunk; "Vegetation" switch; `&look=classes` / `&vegetation=0`; read-only `vegetationStats()` and `renderMs()` lab hooks |
| `scripts/verify-twin-02.mjs` | **New.** Verifier |

Elevation, water, roads, blocks, parcels and buildings are unchanged; the signature check proves it. Other entries (`?world=origin`, `?world=growing`) are unchanged.

**Landscape colours** (`LOOK`):
- absolute height bands from lowland green to upland olive (−10 to 140 m);
- slopes toward rock from 12 to 32 degrees, bare ground above 35 degrees;
- wet green within 40 m of water;
- a soft hillshade from the terrain normal;
- no transition-band tint.

Every term uses world data, so colours continue across chunks: mean edge difference 0.0005 per channel.

**Vegetation** (`VEGETATION_RULES`):
- Positions come from a world-aligned 12 m lattice, jittered by a hash of the world seed and the lattice cell. A chunk owns the points inside its square.

| Class | Where | Probability per point |
|---|---|---|
| Riparian broadleaf | within 45 m of water | 0.6 at the water, falling to 0.3 |
| Woodland conifers | slopes of 5 to 22 degrees | 0.28 |
| City-edge shrubs (open land) | within 140 m of parcels | 0.12 |
| Meadow trees | other open land | 0.03 |
| Bare ground | slopes above 30 degrees | none |

- **Never on:** water, a road corridor (half width + 2 m), a building footprint or a parcel.
- **Rendering:** 4 InstancedMeshes per chunk, at most 2,600 trees per chunk (never reached: 0 capped). They are built with the chunk and removed with it.

## 3. Results

| Check | Observed result |
| --- | --- |
| Original geometry | All 36 regions reproduce the saved terrain, water, road, block, parcel, building and ramp signatures in Node. Browser comparison excludes the known network axisDeg rounding difference. |
| Vegetation | 21144 instances, deterministic placement, zero tested water/road/building overlaps. Browser instance counts match Node. |
| Cross-edge checks | River-bank and woodland samples exist on both sides of the tested edges. Mean loaded-terrain color difference 0.0005, maximum 0.0885. |
| Browser load | Before 97.8 s, after 98.8 s. The final reload took 98 s. |
| Vegetation build | 665 ms in the browser. |
| Synchronous render sample | Before 2.62 ms, vegetation on 1.26 ms, off 1.27 ms per renderer call. These short samples vary and do not measure complete application frame rate. |
| Restored Grow | READY · 2 CITIES · 37 CHUNKS · GROWTH STEP 35; 4570 ms, including 3468 ms geometry generation and 697 ms analysis refresh. |
| Reload | Same instance count, vegetation position hash and compared geometry. |
| Browser errors | None in the final run. |

Continuation initially failed because the loader left territory analysis absent for a two-city snapshot. Creating an empty analysis then exposed its step-0 history. The repair reuses TerritoryModel.build to replay the saved events before refresh. History counts at steps 22, 27 and 34 passed, followed by a successful browser step 35. The verifier now recognizes ERROR when waiting for Grow and supports --browser-only.

## 4. Screenshots (same snapshot, same cameras)

| Before, overview | After, overview |
| --- | --- |
| ![Original terrain colors](../../assets/screenshots/procedural-mini-world/twin-02-overview-before.png) | ![Landscape and vegetation](../../assets/screenshots/procedural-mini-world/twin-02-overview-after.png) |

![River banks and slope vegetation at the meeting edge](../../assets/screenshots/procedural-mini-world/twin-02-closeup-after.png)

All images use the saved seed-6202 showcase, Manhattan and Fez, step 34. The before/after overview cameras match. The close-up frames Fez region c_-2_0.

## 5. Open Issues

- **Manhattan city edge:** the parcels fill Manhattan chunks almost completely, so "city-edge open land" mainly appears in Fez and at river banks. Few trees stand inside Manhattan.
- **Vegetation scope:** only in `?world=twin`. The terrain preview around the world has no vegetation.
- **Edge colours:** the hillshade and slope are one-sided at chunk edges (maximum colour difference 0.089).
- **Loading time:** dominated by chunk regeneration (TWIN-01, section 6); vegetation adds about 1.5 s for 36 chunks.

- **Preview boundary:** the surrounding preview retains a different palette and has no vegetation. The overview still shows a rectangular contrast around loaded regions.
