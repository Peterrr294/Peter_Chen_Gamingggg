# GROWTH-02B Verification

- **Date:** 2026-11-18. Human review: pending.
- **Scope:** completion of the existing G02B implementation, without rewriting completed growth, seam, rendering or shared-generator features.
- **Result:** **21 / 21 checks passed** (V1–V20 and B1). Production build passed; existing bundle-size warnings remain. Geometry and automated browser verification are complete; human review is pending.
- **Results:** [machine-readable checks, screenshots and browser timings](../../../experiments/directional-growth/evidence/growth-02b-verification.json), [four-seed geometry measurements](../../../experiments/directional-growth/evidence/growth-02b-morphology.json), [exported case geometry](../../../experiments/directional-growth/evidence/growth-02b-case-geometry.json).
- **Related:** [grammar](./GROWTH-02B-MORPHOLOGY-GRAMMAR.md), [spatial evidence](./GROWTH-02B-SPATIAL-EVIDENCE.md), [future DNA assessment](./GROWTH-03-DNA-COMPATIBILITY-NOTES.md).

## 1. Reproduction

Run from the repository root, using the existing Node, Vite, Playwright Core and installed Chrome. No dependencies were installed.

```powershell
node --max-old-space-size=8192 --expose-gc scripts/measure-growth-02b.mjs
node scripts/growth-01b-compat.mjs growth-02b-compat-after
node --max-old-space-size=8192 scripts/export-growth-02b-cases.mjs
node scripts/measure-growth-02b-cold.mjs
npm.cmd run build
node --max-old-space-size=8192 --expose-gc scripts/verify-growth-02b.mjs
node scripts/verify-markdown-links.mjs
```

`npm.cmd` avoids the host PowerShell restriction on `npm.ps1`. The verifier starts private dev/preview servers on ports 4430/4431 and launches headless Chrome at 1600 × 1000. It also records read-only layout observations at widths 1440, 1024, 820, 768, 390 and 320.

## 2. Checks

| IDs | Evidence checked |
| --- | --- |
| V1 | Region network/parcel/committed-building signatures and seam signatures match G02A on seeds 6202, 1009, 4242 and 777 |
| V2 | Median street-wall frontage coverage ≥0.95, above the base rule; non-corner cornices within one floor per run |
| V3 | All 317 retained perimeter blocks contain a qualifying real unbuilt void, clear width ≥14 m, 0.5 m raster and stated 5 m opening tolerance |
| V4–V5 | Footprints inside owned parcels; no measured self-intersection or wet footprint vertex; water edges exclude perimeter |
| V6–V7 | Distinct footprint/coverage/courtyard/cornice outcomes; context-driven selection consistent across region and seam owners |
| V8–V10 | Seam geometry checks on visible owner buildings; supported ordinary-region morphology reproduction or explicit refusal; no duplicate ownership |
| V11–V12 | Density composes with morphology where supported; undo/replay reproduce exact world hashes and owner building signatures |
| V13 | G02A reference hash remains `43385d8b`; protected shared modules match the recorded SHA-256 baseline |
| V14–V15 | Real footprint/extrusion stages captured; animation on/off has identical geometry hashes and settled image pixels |
| V16–V17 | Clean browser responsiveness and computation measurements; production page matches Node |
| V18 | Legacy default-policy battery matches the pre-GROWTH-01B baseline |
| V19–V20 | Eleven invalid realised courtyard candidates explicitly select street-wall fallback; controlled corners use real primary/secondary fronts and exceed neighbouring cornices |
| B1 | No browser page/console errors |

The controlled east world has hash **`460bc90f`**. The longer seed-6202 east/south/north sequence ends at **`5fdb37cb`**. Other measured G02B east hashes: seed 1009 **`c78b23f2`**, seed 4242 **`d57b37a2`**, seed 777 **`da179271`**.

## 3. Measured Computation

**Fresh-process cold computation:** [recorded results](../../../experiments/directional-growth/evidence/growth-02b-cold.json), one separate Node process per policy, seed 6202 east. G02A initialization **4,472 ms**, event **14,049 ms**, total **18,522 ms**. G02B initialization **6,691 ms**, event **21,788 ms**, total **28,480 ms**. G02B adds **2,219 ms** at initialization and **7,739 ms** for the east event. Process/session/seam caches are not shared; OS file caches are not flushed. This is one sample per policy, not a statistical benchmark. Both hashes match their verified reference worlds.

These are one-process Node measurements, alternating G02A then G02B per seed; they are not statistical performance claims. Initialization is a new session, though module and OS caches can be warm. Event measurements include the complete growth computation. G01E retains its bounded seam caches; these are not fresh-process cold-cache benchmarks.

| Seed / event | G02A ms | G02B ms | Additional ms |
| --- | --- | --- | --- |
| 6202 initialization | 4,440 | 7,100 | 2,660 |
| 6202 east | 13,338 | 21,770 | 8,432 |
| 6202 south | 9,868 | 19,139 | 9,271 |
| 6202 north | 9,792 | 16,315 | 6,523 |
| 1009 initialization | 4,876 | 8,252 | 3,376 |
| 1009 east | 11,436 | 19,601 | 8,165 |
| 4242 initialization | 5,099 | 7,364 | 2,265 |
| 4242 east | 9,686 | 15,071 | 5,385 |
| 777 initialization | 4,820 | 8,598 | 3,778 |
| 777 east | 7,350 | 9,677 | 2,327 |

The extra work includes reproduction, morphology massing, realised-courtyard validation and regeneration after a failed candidate. It is a measured cost, not an optimization. Owner-level `gateMs` and total `ms` are recorded in the measurement file. Browser timings and layout audit are recorded by the verifier; real-phone and ordinary-laptop measurements remain **Pending verification**.

**Headless browser, two clean runs per policy, alternating order:** average worker time **10,474 ms G02A → 16,137 ms G02B**, additional **5,663 ms**. Average release-to-settle time **10,709 → 16,365 ms**. G02B first-region arrival **5,974 / 5,983 ms**; p95 frame gaps **7 / 8 ms**, maximum gaps **49 / 69 ms**. All four runs have **0 generating-phase main-thread long tasks**. These are headless observations, not real-device benchmarks or improved engagement claims.

**Layout/motion audit:** widths 1440/1024/820/768 have no measured intro/toolbar overlap; 390/320 do overlap. No document-width overflow was measured. Toolbar buttons measure 30 px high at most widths, below the skill's 44 px target. With `prefers-reduced-motion: reduce`, the enabled construction control remains enabled; automatic preference handling is absent. Canvas growth still requires a pointer. These are existing UI limitations, retained and disclosed because this task completes morphology rather than redesigning the interface.

**Taste gate:** `GATE: OFF (no build active)`. The research-canvas experiment has no Taste build configuration. No branding or landing-page compliance pass is claimed; project-specific geometry, real-browser screenshots, responsiveness, layout and motion observations are recorded above.

## 4. Regeneration and Historical State

- **Morphology generation:** supported single-prototype ordinary regions and seams each reproduce their own committed public building chain before applying morphology. Mixed DNA, missing policy or failed reproduction leaves the owner unchanged with a reason.
- **Density regeneration after morphology:** the origin and supported seam owners compose HYBRID-06 density with G02B rules. In the controlled case, origin floor area changes **8,064,772 → 9,073,786 m²**; the touched seam changes **1,883,299 → 1,939,914 m²**. Undo restores the prior hash.
- **Ordinary growth-region intensify:** remains explicitly blocked by `WorldContext`'s private Local DNA building rule. This is separate from the supported morphology pass. No substitute DNA rule is silently applied.
- **Incompatible history:** `morphRegion`/`morphSeam` reject owners with density overrides. Existing seam healing rejects growth that would discard earlier intensification. No history merging was added.
- No shared `BuildingGenerator`, building rules, `WorldContext`, parcel/network generator or seam-healing implementation was changed during this completion task.

## 5. Failures Found and Corrected

1. **Invalid realised courtyard enclosure.** Initial dimension-based eligibility selected 328 perimeter blocks, 11 without a qualifying measured court. `realizeMorphology` now validates generated footprints, records hard ineligibility and regenerates a deterministic fallback. The final measurement retains 317 valid courts.
2. **Legacy seam-check ownership assumption.** G01D compared committed seam buildings with the visible morphology replacement, counting both versions as an overlap. G02B now passes the visible owner's building set into the same geometric checker. Geometric assertions are retained; the shared checker is unchanged.
3. **Host command handling.** `npm.ps1` is disabled. A redirected PowerShell build treated Vite's size warning as a native-command error despite successful bundling; the direct build output reports success. Existing large-bundle warnings are retained.

## 6. Limits and Review

- Fully sealed perimeter rings are not claimed: existing parcel gaps remain, with 5 m opening tolerance explicitly reported.
- Dedicated waterfront adaptation D and multi-city morphology policies are not implemented. [GROWTH-03 notes](./GROWTH-03-DNA-COMPATIBILITY-NOTES.md) are an assessment only.
- Geometry validation samples footprint vertices and raster court space; it is not a proof of every point of every polygon under all seeds.
- Four deterministic seeds and short growth sequences are covered. Long sequences, mixed-DNA regeneration and blocks spanning three regions remain outside this slice.
- The existing canvas interaction is desktop-oriented. Small-screen layout, keyboard access, reduced-motion handling and real-device accessibility must not be inferred from passing geometry tests; audit observations are recorded separately.
- No new main-screen controls, dependency installs, commits, pushes, merges or deployments. GROWTH-03 implementation was not started.
- Stop at human review of the two context-dependent organisations and their stated geometric limitations. No engagement or playability outcome was fabricated.
