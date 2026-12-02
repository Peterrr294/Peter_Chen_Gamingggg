# GROWTH-01C Verification

- **Date:** 2026-11-18.
- **Result: 18 / 18 pass** (`scripts/verify-growth-01c.mjs`, third run; the earlier runs are in section 4).
- **Outputs (isolated, new names):**
  - `experiments/directional-growth/evidence/growth-01c-*.json`;
  - ten `growth-01c-*.png` screenshots.
  - No HYBRID, LAB, FINAL or earlier GROWTH evidence was rewritten.

**Order:**

```
node scripts/measure-growth-01c.mjs growth-01c-measure-before g01b legacy
node scripts/measure-growth-01c.mjs growth-01c-measure-after g01b g01c
node scripts/growth-01b-compat.mjs growth-01c-compat-after
npm run build
node --max-old-space-size=8192 scripts/verify-growth-01c.mjs
```

**Worlds:**
- **Seed 6202** (Manhattan origin `c_-4_0`): east + south + north, and diagonal.
- **Seed 1009** (origin `c_0_-1`) and **seed 4242** (origin `c_-5_2`): east, south and diagonal.
- **Venice DNA:** HYBRID study cell (irregular canal fabric).

**Tolerances (from the generator's own precision):**
- port positions are stored at 0.1 m;
- the block field is 1 m with 0.3 m simplification;
- the region-edge test is 2 m (the block generator's own boundary tolerance);
- headings are compared over the first ≥ 8 m of each edge.

## 1. Checks

| # | Required test | Result |
| --- | --- | --- |
| 1 | Cross-region road centreline positions | PASS (C1). 142 paired ports on 20 distinct edges, all 0.0 m apart (≤ 0.1 m). |
| 2 | Street-axis continuity for intended continuations | PASS (C2). Heading change 0.0° on every pair. Of 29 unpaired ends, 6 are terrain within 16 m of the seam and 23 are terrain before the next road; 0 missing continuations. |
| 3 | Correct intersection topology | PASS (C3). No road crossing without a shared node in any region. Every link road (03.2 and G01B, the intentionally non-straight continuations) ends on a road node or junction. |
| 4 | Shared or inherited grid phase | PASS (C4). Axis difference 0.00°, world phase difference 0.00 m (both families) on every edge. |
| 5 | Road corridor and block boundary | PASS (C5). No block vertex inside a corridor. Block edges on the corridor edge: median ≤ 0.27 m. |
| 6 | Parcel frontage and road alignment | PASS (C6). Frontage axis = road axis (p90 0°) at seams and interiors. |
| 7 | Valid corner and waterfront parcels, region-edge strips | PASS (C7, C7b). See below. |
| 8 | No building outside its buildable area | PASS (C8). In every region (G01C): no footprint outside its lot or below the generator shoreline. |
| 9 | No unintended overlap | PASS (C9). No two building footprints overlap in any region. |
| 10 | GROWTH-01B connections preserved | PASS (C10). The same regions grow; every network signature equals G01B alone. |
| 11 | Water and slope constraints | PASS (C11). Networks and blocks identical to G01B in every region. |
| 12 | Unaffected-region stability | PASS (C12). The origin is identical under every policy; committed regions keep every signature after later events. |
| 13 | Deterministic replay and undo | PASS (C13). Replay [east, north] = live `34b559c6`; undo gives `53a1fe4b` exactly; re-applying is identical. |
| 14 | Legacy opt-in compatibility | PASS (C14). The default-policy battery (G01 worlds for seeds 6202 and 1009, the HYBRID study network, the five GROWTH-01 drags) is identical to the baseline recorded before GROWTH-01B. |
| 15 | Production build | PASS (C15). The built page uses G01B + G01C and reaches the dev page signatures. |
| — | Page = Node | PASS (B1). `?geometry=legacy` gives `a080c15b` (= Node G01B); the default page gives `c004efb3` (= Node G01B + G01C). |
| — | No page errors | PASS (B2). |

**Test 7 details:**
- **C7, grown regions of all three seeds:** region-edge lots under 16 m deep fall from 328 distinct lots (347 counting `c_-3_0` in both seed-6202 runs) to 1 (the remaining one has less than 2 m of outline on the boundary). The strips stay reserve with the reason recorded, and deeper boundary lots are flagged provisional. Origin regions are unchanged.
- **C7b, Venice study cell:** no lot meets the strip rule, so all 869 lots are identical to legacy (17 flagged provisional). This means no false positive on an irregular canal fabric.

## 2. Performance

- **Event time.** East + north, G01B 18.3 s vs G01B + G01C 17.5 s (ratio 0.96; run-to-run noise ±1 s).
- **Cost of the rule.** It adds one outline scan per lot in clipped blocks only.

## 3. Visual Acceptance

All pairs use identical cameras. See [GROWTH-01C-GEOMETRY-ALIGNMENT.md](./GROWTH-01C-GEOMETRY-ALIGNMENT.md), section 6, for views A–E.

**Note on view C** (frontier of `c_-3_0`): five lots at its top left stay on the strip. They are 16.0–16.9 m deep, at or above the 16 m threshold, so the rule keeps them and flags them `regionEdgeRearM` 13.8 m (provisional). This is the documented threshold behaviour, not a miss.

## 4. Failures on Record

1. **Run 1: Node segmentation fault** after C12. Too many full growth sessions were held in one process. Finished sessions are now released before the replay and undo sessions, and the run uses `--max-old-space-size=8192`.
2. **Run 2: 18 / 18, but captures mid-animation.** The captures were taken while the page's 1.5 s "region arrived" tint was still on `c_-2_0`, which looked like a colour seam. Each capture now waits 1.7 s.
3. **Report figures corrected.** The first draft said 15 seams and 7 / 22 termination classes. The exact counts from the measurement file are 22 seam measurements on 20 distinct edges, and 6 / 23. The C1 label was corrected and the verifier run again (run 3: 18 / 18).

## 5. Not Covered

- Venice or mixed-DNA growth regions inside a growing world: no tested seed resolved a non-Manhattan Local DNA near its origin. The Venice check uses the HYBRID study cell.
- Long growth sequences, and seams between two regions both grown under G01C at a shared strip. Both sides would keep reserve; this is untested beyond the frontier and parent-seam cases.
- Visual review by people.
