# GROWTH-01D Regression

- **Date:** 2026-11-18.
- **Result: 21 / 21 pass** (`scripts/verify-growth-01d.mjs`, final run).
- **Outputs (isolated, new names):**
  - `experiments/directional-growth/evidence/growth-01d-*.json`;
  - eleven `growth-01d-*.png` screenshots.
  - No earlier evidence was rewritten and no legacy QA tool was run.

**Order:**

```
node --max-old-space-size=8192 scripts/evidence-growth-01d.mjs
node scripts/growth-01b-compat.mjs growth-01d-compat-after
npm run build
node --max-old-space-size=8192 scripts/verify-growth-01d.mjs
```

## 1. Required Tests

| # | Test | Result |
| --- | --- | --- |
| 1 | Identification of a cross-region block | PASS (T1). `c_-3_0 \| c_-2_0`: 12 blocks, each one fragment per region; fragment areas add up to the rebuilt block within 0.25 %. |
| 2 | Rejection of invalid merging | PASS (T2). Corner blocks refused. Fragments separated by a road, water or unbuildable land stay apart. Reasons are recorded for all seeds. |
| 3 | Roads and waterways | PASS (T3). No road centreline point inside a completed block; no new parcel on water; no new building below the shoreline. |
| 4 | Valid reconstructed parcels | PASS (T4). All inside their block; valid polygons; 0 invalid. |
| 5 | Valid street frontage | PASS (T5). Every new parcel fronts a committed road; its axis follows one of its frontage roads (≤ 1°). |
| 6 | No building overlap | PASS (T6). Neither among new buildings nor with kept ones. |
| 7 | No building on water or illegal terrain | PASS (T7). Inside its parcel and above the shoreline (plinth and slope by the building generator). |
| 8 | Road centrelines unchanged | PASS (T8). Every network signature and centreline point equals G01C. |
| 9 | No change outside the approved area | PASS (T9). New objects inside the completed blocks; removed objects only from replaced fragments; every other parcel and building identical in geometry and height. |
| 10 | Stable unaffected identities | PASS (T10). Unaffected ids unchanged; each of the replaced parcels has an explicit old → new mapping by geometry. |
| 11 | Deterministic seam completion | PASS (T11). Fresh sessions: same hash `69da108c` and the same seam signatures. |
| 12 | Undo and replay | PASS (T12). South, then undo, gives the east state; east, then undo, gives `53a1fe4b` with no seam left. Replay gives the same hash. |
| 13 | Transaction on failure | PASS (T13). A forced validation failure and a forced exception both refuse the whole seam: no seam stored, hash and region views unchanged. The same seams then heal to the G01D state `69da108c`. |
| 14 | G01B network integrity | PASS (T14). Same regions and integrity results as G01C. |
| 15 | Legacy G01C when G01D is off | PASS (T15). G01C east `c004efb3`, no seam. The default-policy battery is identical to the pre-GROWTH-01B baseline (G01 worlds for seeds 6202 and 1009, the HYBRID study network, the five GROWTH-01 drags). |
| 16 | Only one neighbouring region | PASS (T16). Initial and refused-west worlds have no seam. The `c_-2_0` frontier strips toward empty cells stay reserve (4), while the 23 on its seam with `c_-3_0` are healed. |
| 17 | Save and reload | PASS (T17). Seed + policies + events saved as JSON; reload by replay gives the same hash and seam signatures. |
| 18 | Production build | PASS (T18). The built page uses G01D and reaches the Node hash. |
| — | Additional seeds 1009 and 4242 | PASS (T11b). Every committed seam in all four worlds passes every geometric check. |
| — | Page = Node | PASS (B1). G01D page `69da108c` = Node; `?geometry=g01c` gives `c004efb3`; after undo the page shows `53a1fe4b`. Per-region parcel and building counts match Node. |
| — | No page errors | PASS (B2). |

## 2. Hashes (Seed 6202, East)

| Policy | Hash |
| --- | --- |
| G01B + legacy geometry | `a080c15b` |
| G01B + G01C | `c004efb3` |
| G01B + G01D | `69da108c` |
| Default (legacy) | `e6d2869a`, unchanged |

## 3. Performance

| | G01C | G01D |
| --- | --- | --- |
| East event (2 regions) | 11.1 s | 25.4 s |
| Seam `c_-3_0 \| c_-2_0` | — | 9.2 s |
| Seam `c_-4_0 \| c_-3_0` | — | 5.8 s |

**Where the time goes:**
- the reproduction gate (one full urban-chain run per region, cached per region state);
- one window run of blocks, parcels and buildings per seam.

Seams across the other seeds take 1.7–9.1 s. The page stays responsive (worker); regions appear first and are re-sent once healed.

**Not optimised in this task.** Possible later steps:
- record the reproduction result at generation time;
- limit the window to the blocks along the edge.

## 4. Failures on Record

1. **Interrupted session.** A previous session ended during the read-only prototype; the run was repeated.
2. **Frontage check too strict.** The first evidence run reported 90° frontage errors. The check compared a corner lot's axis with its longest frontage road. It now accepts either of the lot's frontage roads (a corner lot fronts two). No geometry changed.
3. **Run 1: 20 / 21.** T13 compared region views after the deliberate final healing. Its sub-conditions were itemised, and the views are now measured right after the forced failures.
4. **Run 2: 20 / 21,** same cause, now visible as `viewsUnchanged: false`. Fixed in the test order.
5. **Run 3:** 21 / 21.

## 5. Unverified or Not Covered

- **Healing a mixed Local DNA seam.** Verified only as a safe refusal: seed 4242 `c_-3_3` is Manhattan 0.87 / Venice 0.13.
- **A Venice-dominant growth region.** None occurred in the tested seeds.
- **Blocks spanning three or more regions.** Corner blocks are refused; seed 4242 keeps 18 origin strip lots this way.
- **Healing and intensify together.** Mutually excluded, not combined.
- **Visual review by people.**
