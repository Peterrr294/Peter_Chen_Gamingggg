# GROWTH-01E Verification

- **Date:** 2026-11-18.
- **Result: 20 / 20 pass** (`scripts/verify-growth-01e.mjs`, final run).
- **Outputs (isolated, new names):**
  - `experiments/directional-growth/evidence/growth-01e-*.json`;
  - three `growth-01e-*.png` screenshots.
  - No earlier evidence was rewritten and no legacy QA tool was run.

**Order:**

```
node --max-old-space-size=8192 --expose-gc scripts/evidence-growth-01e.mjs
node scripts/growth-01b-compat.mjs growth-01e-compat-after
npm run build
node --max-old-space-size=8192 --expose-gc scripts/verify-growth-01e.mjs
```

## 1. Required Tests

| # | Test | Result |
| --- | --- | --- |
| 1 | G01B network behaviour | PASS (T1). Same regions and integrity results; every road network equals G01C. |
| 2 | G01C parcel reservation | PASS (T2). G01C still gives `c004efb3`; frontier strips of `c_-2_0` stay reserve under G01E (4). |
| 3 | G01D seam healing | PASS (T3). G01D still gives `69da108c`; G01E gives the same hash and seam signatures. |
| 4 | Cached versus uncached equivalence | PASS (T4, T4b). G01D, G01E cold and G01E warm are identical in all four worlds (hashes, seam signatures, seam outcomes). Restricted parcel runs equal full runs on the selected blocks (complete objects). G01E seams pass every GROWTH-01D geometric check. |
| 5 | Cold and warm performance | PASS (T5). G01E cold seam time is at most half of G01D in every world (ratios 4.7–11.4×); every warm seam is a cache hit. The seed 6202 east cold overhead is reported ([performance](./GROWTH-01E-PERFORMANCE.md): +3.4 s clean run). |
| 6 | Seam healing → building regeneration | PASS (T6). The seam block on `c_-3_0 \| c_-2_0` is regenerated after an exact level-0 reproduction: 102 changed + 1 added, all inside the field, 186 unchanged; provenance recorded. |
| 7 | Roads and parcels preserved during building-only regeneration | PASS (T7). Every road centreline and every region and seam lot (id and polygon) is identical. |
| 8 | Stable unaffected objects | PASS (T8). Every building outside the provenance list keeps id, footprint and height. Growth-region lots are reported "not supported", unchanged. |
| 9 | Atomic transaction failure | PASS (T9). A seam failing validation is refused with no change. An exception inside a building-only event, after the origin had already been regenerated in that event, restores the exact pre-event state (no override left, same hash, nothing stacked). |
| 10 | Undo and replay | PASS (T10). Growth, healing, regeneration, then undo gives the exact prior state (`69da108c`, every building). Replay gives `c1987415`. |
| 11 | Save and reload | PASS (T11). Seed + policies + events as JSON; reload by replay gives the same hash, seams and overrides. |
| 12 | Seeds 1009 and 4242 | PASS (T12). G01E = G01D cold and warm. |
| 13 | Mixed-DNA seams | PASS (T13). 4242 `c_-3_2 \| c_-3_3` (Manhattan 0.87 / Venice 0.13) is refused with the Local DNA reason. |
| 14 | Protected legacy behaviour | PASS (T14). The default-policy battery is identical to the pre-GROWTH-01B baseline. |
| 15 | Production build | PASS (T15). The built page uses G01E and reaches the Node hash. |
| — | Reverse order | PASS (T6b). Regenerating the origin, then growing east: the seam touching the origin is refused explicitly, the regeneration is preserved, and the other seam heals. |
| — | Region with seams + regeneration | PASS (T6c). The origin regenerates its visible lots (255 changed, 3 added, 2 removed, all inside the field). The field also reaches the seam block on `c_-4_0 \| c_-3_0` (69 changed, 1 added, inside the field). 0 replaced fragment buildings recreated, 0 footprints shown twice. |
| — | Responsiveness, page = Node | PASS (B1). Hashes `69da108c` and `c1987415` equal Node. Preview ≤ 0.3 ms; max frame gap 38 ms; 0 long tasks. First region, seam stage and settlement reported separately. |
| — | No page errors | PASS (B2). |

## 2. Hashes (Seed 6202)

| State | Hash |
| --- | --- |
| Initial | `53a1fe4b` |
| East, G01C | `c004efb3` |
| East, G01D = G01E | `69da108c` |
| East + building-only drag (−2620, −80) → (−2500, −80), G01E | `c1987415` |
| Default policy, east | `e6d2869a` (unchanged) |

## 3. Visual Evidence

Seed 6202, Manhattan DNA, G01B + G01E, outline view (`?debug=seams`). The camera is identical in the two seam captures.

![Before regeneration](../../assets/screenshots/procedural-mini-world/growth-01e-a-seam-before-regeneration.png)

*After the east drag (-4096, 0) → (-2048, 0): completed seam blocks (green) across x = −2560, as committed.*

![After regeneration](../../assets/screenshots/procedural-mini-world/growth-01e-b-seam-after-regeneration.png)

*After the building-only drag (-2620, -80) → (-2500, -80): seam-owned buildings regenerated; road centrelines, block outlines and lots unchanged.*

![Context](../../assets/screenshots/procedural-mini-world/growth-01e-c-regeneration-context.png)

*Wider view: only the seam block's buildings inside the field changed.*

## 4. Failures on Record

1. **Equivalence check too strict.** The first evidence run marked seed 4242 as "statuses differ". The status was the same refusal; only the reason text differed ("parcels and buildings of …" vs "parcels of …"). Equivalence now compares edge and status, and records both reasons.
2. **Verifier run 1: 19 / 20.** T6c expected the seam block to stay untouched, but the origin drag's field tail genuinely reaches it, and both owners regenerating is the intended composition. T6c now checks the real criteria: no replaced fragment building recreated, no duplicate footprint, every change inside the field.
3. **Verifier run 2: Node segmentation fault** (too many full sessions held). The reference sessions are now released after use. Run 3: 20 / 20.

## 5. Modified Files

**Shared module:** `experiments/seed-terrain/ParcelGenerator.js`. Opt-in `onlyBlockIds` (identity mode only) and the bounded sample loops for it. The default path is unchanged (T14). SHA-256 values are in `growth-01e-shared-files-after.txt`; the G01B shared files are unchanged.

**GROWTH experiment:**
- `experiments/directional-growth/seamHealing.js`:
  - profile timers;
  - `g01e` mode and the fragment gate;
  - `SEAM_CACHE`;
  - `seamBuildingContext`.
- `experiments/directional-growth/GrowthSession.js`:
  - the `g01e` policy and the owner-based `runIntensify`;
  - the atomic `apply`;
  - seam overrides in the hash and render.
- `experiments/directional-growth/growthWorker.js`: re-sends regions of a regenerated seam; the page default is `g01e`.
- `experiments/directional-growth/main.js`: seam stage status and timings; page default `g01e`.

**New scripts:** `scripts/evidence-growth-01e.mjs`, `scripts/verify-growth-01e.mjs`.

**`BuildingGenerator`:** unchanged.

## 6. Remaining Limitations

- **Growth regions' own lots** are still not regenerable building-only (their Local DNA rule is private). Their seam blocks are.
- **Regeneration before healing** is refused, not merged (see the compatibility note).
- **Caches** are per process and worker; a page reload starts cold.
- **Not covered:** blocks spanning three or more regions, mixed-DNA healing, and visual review by people.

## 7. Can GROWTH-02A Begin?

**Yes, for same-DNA regions,** on G01B + G01E:
- seam blocks are complete blocks;
- they and the origin can be regenerated building-only, in any order after growth;
- every change is atomic, reversible and replayable.

**GROWTH-02A must:**
- treat a regenerated region as unable to heal new seams (explicit refusal);
- regenerate building-only only where its owner is supported.
