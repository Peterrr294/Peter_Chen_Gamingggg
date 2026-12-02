# GROWTH-01 Verification

- **Date:** 2026-11-17.
- **Suite:** `scripts/verify-growth-01.mjs`.
  - Node checks drive `GrowthSession`, the module the page's worker runs.
  - Browser checks use real mouse input in Chrome, on the dev server and on the production build.
- **Result:** **15 of 15 pass** on the final run (third run; the earlier runs are in section 4).
- **Output, isolated:**
  - `experiments/directional-growth/evidence/growth-01-verification.json`;
  - eight `growth-01-*.png` screenshots (new names).
  - No HYBRID, FINAL or LAB evidence is written.
- **Order:** `npm run build`, then `node scripts/verify-growth-01.mjs` (about 10 minutes: it generates about 25 real regions).

## 1. Checks

| # | Requirement | Result |
| --- | --- | --- |
| V1 | Same seed + state + drag = identical result | PASS. The diagonal drag in two fresh sessions gives identical records (rounds, ranks, attempts, signatures) and state hash `280531d6`; event seed `ae66388a`. |
| V2 | Different directions select different candidates | PASS. From the same state `53a1fe4b`: east → `c_-3_0` grown, `(-2,0)` refused; south → `c_-4_1`, `c_-4_2` grown. |
| V3 | Invalid terrain / water candidate handled | PASS. West `(-5,0)` (I = 1) is attempted through the existing rules and refused: "Water cuts this land off from your city: 3 of 3 entering road(s) meet water 8 m inside (narrowest 60 m)". The world is unchanged and nothing is stacked for undo. |
| V4 | Growth geometrically valid | PASS. All 6 committed regions pass the network integrity gate ("connected"): 16.9–18.2 km of roads and 1,528–1,656 buildings each. |
| V5 | Cross-cell continuity | PASS. Every new shared edge (7) has continuous terrain and water and roads paired with the parent: `c_-4_1`/`c_-4_0` 3/3, `c_-3_0`/`c_-4_0` 12/13, `c_-3_1`/`c_-3_0` 5/5, `c_-3_1`/`c_-4_1` 11/13, `c_-4_2`/`c_-4_1` 6/6. |
| V6 | Documented termination | PASS. Diagonal: 3 regions (maximum). East: no valid candidate after the refusal. South: no candidate inside the field. West: no valid candidate. Energy is non-increasing, and the bounds hold. |
| V7 | Branching only when supported | PASS. The diagonal branches in round 1 (rank ratio 0.91, angle 90°; both regions generated). East and south: "only one valid continuation" in every round. |
| V8 | Building-only regeneration keeps roads and parcels | PASS. Origin region: the base call reproduces `D47D3180` first. Network `85967557` and parcels `19719F21` are unchanged (same parcel object). 316 changed, 4 added and 2 removed buildings, **all inside the field**; 1,000 unchanged; floors 23,171 → 23,824; buildings `D47D3180` → `13417C45`. The growth region `c_-3_0` reached by the field is reported "not supported" (blocker). |
| V9 | Unaffected geometry unchanged | PASS. After growth, the earlier region keeps all signatures. After intensify, `c_-3_0` keeps its buildings (`2096D37F`). |
| V10 | Undo restores the previous state | PASS.<br>- Intensify undo gives `e6d2869a` (the state after east); growth undo gives `53a1fe4b` (initial), with `c_-3_0` removed.<br>- Re-applying east after undo gives the identical result, and a fresh replay gives `e6d2869a`.<br>- Undo takes ≤ 1 ms. |
| V11 | Responsive during generation | PASS. A right-drag pans the map while a region is generating. Frame gaps over 1,485 frames: max 14 ms, p95 7 ms; no long task. |
| V11b | Page = Node | PASS.<br>- East and undo hashes are identical.<br>- After the diagonal drag, all 4 regions equal Node in height, water, blocks, parcels and buildings signatures and in road geometry (point by point).<br>- **Known difference:** `c_-4_1`'s network signature differs (Node `A394194B`, Chrome `3B76D1DC`) because one edge's informational `axisDeg` is `178.79999999999984` in Node and `178.7999999999999` in Chrome. Geometry and nodes are identical. This is the same V8 `atan2` class as HYBRID-11/12, so the page's state hash differs (`9aeb6fa9` vs `280531d6`). |
| V12 | Protected experiments unchanged | PASS. 360 hashed files (HYBRID, hybrid-core, LAB, exhibition, city-of-cities, explorable-world, seed-terrain, growing-world, world-grid, p00b, film, cellular-noise) are unchanged; only the expected build input in `vite.config.js` differs. |
| V13 | Production build | PASS. `vite preview` of `dist/`: the east drag grows `c_-3_0`, and the world hash `e6d2869a` equals Node. `npm run build` passes. |
| V14 | No browser errors | PASS. |

## 2. Latency and Performance (final run)

| Measure | Value |
| --- | --- |
| Session start (origin region generated) | Node 5.2 s; page ready 4.5 s (dev), 4.1 s (production) |
| Frontier evaluation per round | 0.8–1.4 s |
| One region attempt (evaluate + generate, grown or refused) | 2.2–4.8 s |
| Event, east (1 grown, 1 refused) | 8.4 s Node; page: first region 3.4 s after release, settled 7.5 s |
| Event, diagonal (3 regions, branch) | 14.4 s Node; page: first region 3.0 s, settled 10.3 s |
| Event, west (refused) | 3.2 s Node; page 2.1 s |
| Intensify (origin region, building-only) | 2.1 s (generator 1.1 s) |
| Undo | ≤ 1 ms (snapshot restore) |
| Drag preview computation | median 0.1 ms, max 0.2 ms per pointer move |
| Main thread during generation | max frame gap 14 ms; no long task |

## 3. Visual Acceptance (real captures, seed 6202)

**A · Growth in the preferred direction.** Drag (-4096, 0) → (-2048, 0): `c_-3_0` grows east. The next region is refused by the network integrity rule (red ×).

![before](../../assets/screenshots/procedural-mini-world/growth-01-a-east-before.png)

![after](../../assets/screenshots/procedural-mini-world/growth-01-a-east-after.png)

**B · Spatial constraint.** Drag (-4096, 0) → (-5800, 0): the region west is refused as a water barrier, and nothing changes.

![west](../../assets/screenshots/procedural-mini-world/growth-01-b-west-constraint-after.png)

**C · Branching.** Diagonal drag (-4096, 0) → (-2650, 1450): two valid continuations give a branch (`c_-4_1`, `c_-3_0`), then `c_-3_1`. The event stops at 3 regions. The map was panned during generation.

![branch](../../assets/screenshots/procedural-mini-world/growth-01-c-branch-after.png)

**D · Local building regeneration.** Drag (-4250, -150) → (-3950, -150) inside the origin region. Regenerated footprints are outlined in magenta. Roads and parcels are unchanged, and so are the buildings outside the field.

![before](../../assets/screenshots/procedural-mini-world/growth-01-d-intensify-before.png)

![after](../../assets/screenshots/procedural-mini-world/growth-01-d-intensify-after.png)

**E · Undo.** After Undo, `c_-3_0` is removed and the world hash equals the initial state `53a1fe4b`.

![undo](../../assets/screenshots/procedural-mini-world/growth-01-e-undo-after.png)

## 4. Failures on Record

1. **Smoke test:** an intensify crash. The new event was registered before its own diff, so the level lookup failed. Fixed by moving the registration after the diff.
2. **Smoke test:** the influence width (max 512 m) gave a diagonal neighbour I = 0.135, below the 0.25 threshold, so diagonal drags could never branch. Width changed to `clamp(0.375 · reach, 80, 768)`.
3. **Smoke test:** a 300 m intensify drag reached about 1.2 km beyond its end (fixed 512 m tail). The tail now scales: `clamp(0.5 · reach, 64, 512)`.
4. **First browser run:** the progress message's inner `type` overwrote the outer one, so the page never showed the region being generated. Renamed to `kind`.
5. **First browser run:** the page accepted drags before the first frontier evaluation arrived, so there was no frontier tint in the preview. The page now becomes idle only after the frontier arrives.
6. **Verification run 1: 14 / 15.** V11b required identical state hashes and failed on the diagonal drag. Diagnosed in Chrome and Node: one edge's `axisDeg` differs in the last digits, with geometry identical. V11b now compares every non-network signature and the road geometry point by point, and reports the network difference.
7. **Run 2:** the refusal label read "refused: other" for the integrity rule. It now shows the rule name ("network integrity"). Run 3 is the final run reported above.

## 5. Not Shown by These Tests

- Whether players understand or enjoy the gesture (no user test yet).
- Growth beyond about 7 regions or across another seed.
- Any morphological variety (this part of seed 6202 is Manhattan DNA only).
- GPU frame rate on other machines.
