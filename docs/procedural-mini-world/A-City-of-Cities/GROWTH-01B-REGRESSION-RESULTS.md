# GROWTH-01B Regression Results

- **Date:** 2026-11-18.
- **World:** seed 6202, Manhattan origin `c_-4_0`.
- **Repair note:** [GROWTH-01B-NETWORK-REPAIR.md](./GROWTH-01B-NETWORK-REPAIR.md).
- **Result: 18 / 18 pass** (`scripts/verify-growth-01b.mjs`, second run). The validator-only stage also passes 7 / 7.
- **Outputs (isolated, new names only):**
  - `experiments/directional-growth/evidence/growth-01b-*.json`;
  - five `growth-01b-*.png` screenshots.
  - No HYBRID, LAB, FINAL, GROWTH-01 or GROWTH-01A evidence was rewritten.
  - No legacy QA tool was run.

**Order:**

```
node scripts/growth-01b-compat.mjs growth-01b-compat-before   # once, before the shared changes
node scripts/growth-01b-compat.mjs growth-01b-compat-after
node scripts/test-growth-01b-validator.mjs
node scripts/audit-growth-01b-origin.mjs
npm run build
node scripts/verify-growth-01b.mjs
```

## 1. Required Tests

| # | Test | Result |
| --- | --- | --- |
| 1 | East `c_-2_0` disconnected components | PASS (T1). Legacy: 5 components, 3 orphans (489 / 188 / 164 m), refused. G01B: 2 components (root 14,445 m, water 758 m); the three pieces are linked by 263.2 / 126.8 / 22.0 m roads, none pruned; accepted with geographic isolation. |
| 2 | North `c_-4_-2` geographic isolation | PASS (T2). Legacy orphan → G01B `geographicWater` by traversal into `c_-4_-1`; piece kept (no link across water); region accepted. |
| 3 | Valid root-connected networks | PASS (T3). Every region accepted under G01B has a root component and only root or geographic pieces. Validator stage V1: every legacy-accepted candidate stays accepted. |
| 4 | Invalid orphan networks | PASS (T4). With the legacy generator, the G01B validator still refuses `c_-2_0` (3 orphans). Without neighbour terrain a piece is `unresolved` and refused. |
| 5 | Threshold boundaries 150 / 200 m (synthetic flat terrain) | PASS (T5). 149 m: pruned (both). 150 and 199 m: kept unlinked under 03.2, linked under G01B. 200 and 201 m linked under G01B; 03.2 prunes 201 m (link rejected for touching its own end node, cause C4). |
| 6 | Valid water-aware rerouting | PASS (T6). A piece behind a pond is linked under G01B by a land road around it (no vertex on water, within 400 m); 03.2 keeps it separate. |
| 7 | Water barrier with no alternative | PASS (T7). Synthetic full-width river: piece kept separate under both policies. Real: `c_-2_0` 758 m and `c_-4_-2` 3,692 m, no grade-limited land route, kept and not pruned. |
| 8 | Cross-cell port consistency | PASS (T8). Every region grown under G01B: terrain and water continuous on each new shared edge, all joins at 0 m offset. Roads paired: `c_-3_0` 12/13, `c_-2_0` 13/13, `c_-4_-1` 4/4, `c_-4_-2` 5/5, `c_-4_1` 3/3, `c_-4_2` 6/6, `c_-3_1` 5/5 and 11/13 (same as GROWTH-01). |
| 9 | Parcel access classification | PASS (T9). Origin: 1,379 root access, 41 truly orphaned, 25 isolated land, 0 misclassified; after north the 25 gain real root access through `c_-4_-1` ([origin baseline](./GROWTH-01B-ORIGIN-BASELINE.md)). |
| 10 | Unaffected-region stability | PASS (T10). The origin is identical to legacy; `c_-3_0` is identical to legacy; regions committed before an event keep every signature. |
| 11 | Deterministic regeneration and replay | PASS (T11). Fresh east `a080c15b` twice; replay [east, north] `30afeb9e` twice. |
| 12 | Undo | PASS (T12). East, then undo, gives `53a1fe4b` (exact snapshot); re-applying gives `a080c15b`. |
| 13 | Bounded routing performance | PASS (T13, T13a). Caps: search cost 12,000, link ≤ 400 m, 2 passes, ≤ 6 connectors per region. Total event time G01B / legacy = 1.004. Synthetic planning 389 ms. Cycle rank unchanged (no loops). |
| 14 | Backward-compatible legacy behaviour | PASS (T14). The default-policy battery is identical before and after the shared changes: G01 multi-origin worlds (seeds 6202, 1009; every core chunk, six DNAs), the HYBRID study network, and the five GROWTH-01 drags (hashes, attempts, integrity report). |
| 15 | Production build | PASS (T15). `npm run build` passes; the built page uses G01B and gives the dev page's signatures. |
| — | Page = Node | PASS (B1). Legacy and G01B page hashes equal Node (east `e6d2869a` / `a080c15b`, north `e322b7ee`); every region equal in all signatures. |
| — | No page errors | PASS (B2). |

## 2. Deterministic Hashes (Node)

| Drag | Legacy | G01B | Changed because |
| --- | --- | --- | --- |
| initial | `53a1fe4b` | `53a1fe4b` | — |
| east | `e6d2869a` | `a080c15b` | `c_-2_0` now grows (3 links) |
| north | `71826a8f` | `e322b7ee` | `c_-4_-1` links its 228 m piece (legacy pruned it); `c_-4_-2` accepted (classification) |
| south | `75dcceaa` | `75dcceaa` | — |
| west | `53a1fe4b` | `53a1fe4b` | — (water barrier, refused before the gate) |
| diagonal | `280531d6` | `280531d6` | — |

**Historical hashes are not reinterpreted.** The GROWTH-01 hashes stay valid for `networkPolicy: 'legacy'` and `?network=legacy`.

## 3. Performance (Final Run, Node)

| Drag | Event, legacy | Event, G01B | Network generation per region, legacy → G01B (ms) |
| --- | --- | --- | --- |
| east | 10.1 s | 10.6 s | 7, 38 → 10, 113 |
| north | 9.6 s | 10.3 s | 318, 20 → 59, 72 |
| south | 11.4 s | 9.5 s | 9, 15 → 9, 8 |
| west | 3.6 s | 4.2 s | 11 → 159 |
| diagonal | 14.3 s | 14.6 s | 9, 11, 13 → 17, 14, 89 |

- **Network generation.** It is a small part of each region (terrain, blocks, parcels and buildings dominate). The second pass and the land search add up to about 150 ms per region.
- **Event totals.** They vary by ±1 s between runs. The total ratio is 1.004.

## 4. Failures on Record During This Task

1. **Water routing first.** The first G01B probe routed around water in pass 1. The new 271 m road took the corridor of a link that 03.2 builds (290 m piece, 95 m road), and that piece was pruned. Fix: water routing moved to a pass-2 fallback.
2. **Destructive retry.** A pass-2 retry pruned the 489 m piece (legacy keeps it). This weakened the result, because it turned a refusal into an acceptance by deleting road. Fix: a retry never removes a piece.
3. **Link rejected for touching its own roads** (cause C4). Found through the synthetic 201 m case and the recorded crossing owner of the east links. Fix: anchoring at true contacts, snapping to nodes within 0.75 m, and re-checking water, grade and crossings.
4. **Verification run 1: 17 / 18.** T9 expected the origin classes to be unchanged after growth. In fact the north growth gives the 251 m piece real root access (25 lots). The expectation was corrected to the measured, explained behaviour. Run 2: 18 / 18.

## 5. Not Covered

- Other seeds, other DNAs and long growth sequences under G01B.
- Visual review by people.
- The Chrome / Node `axisDeg` difference still exists as a class (HYBRID-11/12), though no page hash differed in this run.
