# PLAY-01A Playability Tests and Performance

- **Date:** 2026-11-19. Automated prototype verification; human playability review pending.
- **Working local URL:** <http://127.0.0.1:4450/experiments/play-01a/index.html>.
- **Related:** [architecture](./PLAY-01A-INTERACTION-ARCHITECTURE.md), [World Seed and DNA](./PLAY-01A-WORLD-SEED-AND-DNA.md).
- **Evidence:** [Node checks](../../../experiments/play-01a/evidence/node-verification.json), [browser checks](../../../experiments/play-01a/evidence/browser-verification.json), [fresh-process performance](../../../experiments/play-01a/evidence/performance.json), [real browser event history](../../../experiments/play-01a/evidence/browser-hold-history.json), [exact browser-history replay](../../../experiments/play-01a/evidence/browser-replay.json), [pre-edit source/status baseline](../../../experiments/play-01a/evidence/baseline.json).

## 1. Reproduction Commands

From the repository root, using installed Node, Chrome and Playwright Core:

```powershell
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4450 --strictPort
```

Keep that server running. In another terminal:

```powershell
node --max-old-space-size=8192 --expose-gc scripts/verify-play-01a.mjs
node scripts/measure-play-01a.mjs
node node_modules/vite/bin/vite.js build
node scripts/verify-play-01a-browser.mjs
node scripts/replay-play-01a-browser.mjs
node scripts/verify-markdown-links.mjs
```

The browser verifier uses the dev server on 4450 and temporarily starts its own production preview on 4451. It captures real pointer gestures, screenshots and metrics. The process has no dependency installation, commits or deployment step. Build warnings about existing large bundles remain visible.

## 2. Automated Coverage

**Node: 37 / 37 passed. Browser: 25 / 25 passed.** Real browser history also replayed exactly in Node. Production build passed. Human review remains pending.

| Requirement | Evidence |
| --- | --- |
| Seed normalization; independent DNA; unsupported input rejection | N1–N2; B1, B13–B15, B21 |
| Same config/history recreates identical worlds; distinct seeds remain reproducible | Four seed/DNA Node matrices and exact replay; real browser history also replays in Node |
| Branch creation, preservation, return and bounded capacity | N3; B14–B17. Three worlds retained; fourth refused explicitly |
| Touch: one real, validated local event; invalid location rejected | Four Node matrices; B2–B3. A click on an actual road is rejected |
| Pull: distinct commits under one pointer hold, visible first commit before release, direction reversal | Four Node matrices; B4–B6. Real committed positions, directions, hashes and timing are recorded |
| Backpressure and rapid movement | N9–N10 stress 500 intention updates; B6 records one in-flight and one pending request |
| Extended hold | B10a commits 24 distinct parcels, reports the limit, then undoes the entire hold |
| Release during computation | B11 releases during an actual multi-second frontier transaction, not an artificially delayed worker task; exactly one running transaction finishes |
| Undo during and after growth | Four Node matrices; B8, B10, B11a. Entire gesture/reveal state restored exactly |
| Ordinary growth regions and seams | N5–N6 reproduce each owner chain and commit real building-only changes, with no origin-only/seam-only substitution |
| Ownership and spatial scope | Stable peers retain object identity; N13 checks unique parcel/building IDs after seam completion; root frontage, terrain, containment and shoreline checks remain active |
| World reveal, not terrain transformation | N4, N7–N8; B11–B11a. Existing terrain-array hash is unchanged; incompatible seam history is refused |
| Animation equality; Skip/Replay; reduced motion | B7, B9, B20. Playback sends no generation request; animation-off reaches the same geometry hash |
| Camera and growth gesture separation | B12: right-drag and wheel do not change state |
| Protected experiments and policies | N11 preserves historical G02B east hash `460bc90f`; N12 compares 270 pre-existing source hashes, allowing only four documented integration files |
| Responsive layout and accessibility checks | B18–B20: six viewport widths, 44 px controls, settings contained at 320 px, live reduced-motion handling |
| Production build and browser errors | B22–B23: built prototype initializes/commits successfully; no page/console errors |

The Node suite covers **6202 and 1009 × Manhattan and Venice**. It checks exact replay and gesture undo for every combination, not just screenshots. The raw baseline retains pre-existing uncommitted work; its hashes were recorded before implementation.

Repository check: branch `experiment/procedural-growing-world`, HEAD `2f5a7c7`. No branch switch or commit was performed. The full pre-edit working-tree status is retained in `baseline.json` rather than pasted into the research log.

## 3. Demonstrations from Actual Input

### Touch

Click one legally accessed parcel in the city. The result is a genuinely computed infill or one-floor regeneration; the prototype labels which operation occurred. Clicking a road, water, invalid lot or unsupported frontier reports why it cannot commit.

![PLAY-01A Touch to Grow](../../assets/screenshots/procedural-mini-world/play-01a-touch-after.png)

Task PLAY-01A; seed 6202; Manhattan; G01B + G02B; local interaction policy PLAY-01A/v1. The test focuses on a 430 m view around the nearest eligible central parcel. The screenshot follows one real Touch commit and settled construction.

### Continuous Pull

Hold on an eligible lot, keep the pointer pressed, move right, then reverse left. In the recorded acceptance hold, **four independent local commits** happened before release. Their resulting hashes were:

| Commit | Recorded direction x/z | Result hash |
| --- | --- | --- |
| 1 | 0 / 0 | `36d931e8` |
| 2 | 0 / 0 | `186fd6c0` |
| 3 | 0.966235 / 0.257661 | `e0d2a8d2` |
| 4 | -0.999445 / -0.033315 | `1982727e` |

The first commit was visibly drawn while the pointer remained held. Subsequent hold commits arrived about **229–244 ms apart** in this controlled case. An additional extended-hold test committed **24 distinct parcels** and then reached the explicit limit. Undo restored that entire hold in one action.

![PLAY-01A pointer still held after independent commits](../../assets/screenshots/procedural-mini-world/play-01a-pull-held-after.png)

Task PLAY-01A; seed 6202; Manhattan; same 430 m camera. The pointer is still down in this runtime capture. This is not a staged reveal of one giant precomputed event. The complete history contains the earlier Touch plus the four hold commits; Node replay reproduced final hash **`1982727e`** exactly.

### Seed and DNA

Open World settings. Editing or rerolling Seed changes only the draft. Create Seed 1009 + Manhattan, then Seed 6202 + Venice as separate worlds. Return to the earlier instance and its state/history remain exact. The fourth-world attempt is visibly refused without eviction.

![PLAY-01A Venice world and compact setup](../../assets/screenshots/procedural-mini-world/play-01a-world-settings-after.png)

Task PLAY-01A; seed 6202; actual `veniceWaterNetwork`; same policies, with the existing Venice base building rules. Canal geometry and origin placement come from that DNA's real generator. The header identifies the active world; the setup is a separate draft.

## 4. Actual Computation and Feedback

**Dedicated fresh Node process, seed 6202 Manhattan, one sample:**

- Full world initialization: **7,220.6 ms**. Building the authoritative candidate/access index: **4.14 ms**.
- Ten real local operations, including reproduction, generation, validation, snapshot and commit: **4.90–17.24 ms total per operation**.
- The existing GROWTH-02B fresh-process reference took **6,691 ms initialization + 21,788 ms for an east growth event**; its G02A reference event took 14,049 ms ([reference](./GROWTH-02B-VERIFICATION.md)). The operations are different sizes; this comparison is not an optimization claim about the old generator.

**Headless Chrome, 1440 × 1000, 31 real local commits plus one real region reveal:**

| Measurement | Observed |
| --- | --- |
| Latest sampled pointer event to next drawn preview | median 0.1 ms; p95 4.8 ms; maximum 98.3 ms |
| Local candidate selection | 0.1–1.0 ms |
| Local reproduction + procedural generation | 0.7–2.9 ms |
| Local footprint validation | 0–0.5 ms at browser timing resolution |
| Local worker transaction, including snapshot/hash/commit | 3.3–8.8 ms |
| Local request to first drawn committed geometry | 4.5–97.8 ms |
| Successive commits during the controlled hold | 229–244 ms; includes the scheduler's deliberate 220 ms interval |
| Main-thread frame intervals while input/work/animation is active | median 7.0 ms; p95 13.9 ms; maximum 118 ms |
| Observed main-thread long tasks | 0 in the recorded run |
| Procedural queue | at most 1 executing + 1 pending; 14 obsolete intentions superseded |

Preview latency is sampled from pointer handlers to the next actual draw; it is not device-to-photon latency. Frame intervals do not establish generation throughput. The floor/footprint computation measurements are separate from construction-animation duration, and raster/software-rendering conditions may differ from a real device.

**World reveal is slower.** The actual release-during-computation test revealed `c_-3_0`: 5,287.4 ms for growth/morphology/seam computation and 6,092.9 ms for the full worker request including scene serialization; first committed geometry was drawn about 6,114.1 ms after request. The pointer had already been released; only the active transaction committed. The existing reveal path does not expose a separate internal validator timer, so that value is recorded as `null`, not invented. Undo then reproduced the exact prior city.

**Memory:** the dedicated Node process measured **273.5 MiB RSS / 87.6 MiB used JS heap** after initialization and ten commits. The browser run observed a maximum **21,945,881 bytes** in its sampled main-thread JS heap. Node RSS includes its runtime and generation data; browser main-thread heap excludes the worker and graphics allocations. Whole-browser/worker memory, persistent-storage capacity, real-phone and ordinary-laptop performance remain **Pending verification**. Three-world/15-region limits bound counts, not an asserted byte budget.

## 5. Corrections During Verification

1. Initial directional quantization around ±π produced different event IDs on replay. New inputs now record a normalized direction vector at fixed precision; replay preserves that vector exactly. The complete real browser hold, including non-axis-aligned reversal, reproduces `1982727e`.
2. The first reduced-motion browser assertion ran before Chrome delivered its media-change event, producing 22/23. Waiting for the actual disabled control state resolved the test race; the final expanded browser suite passes 25/25.
3. The release test was strengthened to use genuine frontier computation. Its evidence records `inFlightAtRelease: true`, one final commit, and exact reveal Undo. It does not infer in-flight behavior from an already completed millisecond-scale local operation.

## 6. Visual Gate and Known Limits

The project-specific real-browser checks passed, including widths **1440, 1024, 820, 768, 390 and 320**; no measured horizontal overflow; main controls ≥44 px; the setup panel stays inside 320 px. Live reduced-motion preference disables animation without changing state.

The Taste gate could not complete and was not rerun, as instructed by the skill:

```text
GATE: ERROR (the copy (the page showed no <main>, <section> or <h1> to lint); consistency.mjs could not walk 1440, 390; check.mjs could not run (exit 2: check: timed out))
```

Its copy, consistency and layout walk are therefore **Pending verification**; no Taste PASS is claimed. The real prototype does have a main canvas and heading, and the separate Playwright run captured the loaded application. No skill checker or kit file was altered to remove this error.

Other limits:

- Local growth is parcel infill/vertical regeneration, not arbitrary new block or road growth.
- Region reveal retains the existing 1,024 m unit and takes seconds; no upstream stage callback or terrain transformation was added.
- Three worlds are kept only in worker/session memory. Export exists; persistent storage and a UI import flow do not.
- Holds stop at 24 commits and histories at 64 gestures. A fourth branch is refused rather than silently replacing one.
- The original large-scale page is separate; it does not share this prototype's branch registry.
- Existing G02B court gaps and restrictions, including history-sensitive seam refusal, remain as documented.
- Human learnability, engagement and architectural acceptance are **Pending verification**. Automated input tests do not constitute a user study.

## 7. Files Changed

**New prototype source:**

- `experiments/play-01a/worldConfig.js`
- `experiments/play-01a/Worlds.js`
- `experiments/play-01a/PlaySession.js`
- `experiments/play-01a/geometry.js`
- `experiments/play-01a/scheduler.js`
- `experiments/play-01a/renderData.js`
- `experiments/play-01a/worker.js`
- `experiments/play-01a/main.js`
- `experiments/play-01a/index.html`
- `experiments/play-01a/play.css`

**Existing integration files:**

- `experiments/explorable-world/ExplorationSession.js`: optional origin DNA; original default retained.
- `experiments/directional-growth/GrowthSession.js`: forward optional origin selection; default unchanged.
- `experiments/city-of-cities/WorldContext.js`: additive `buildingRulesV1` resolver; original generation body unchanged.
- `experiments/directional-growth/seamHealing.js`: expose existing seam terrain fields for read-only validation.
- `vite.config.js`: one additional page entry.

**Verification and documentation:** `scripts/verify-play-01a.mjs`, `scripts/verify-play-01a-browser.mjs`, `scripts/replay-play-01a-browser.mjs`, `scripts/measure-play-01a.mjs`; six JSON evidence files in the new experiment; the three PLAY-01A reports, master log, hand-off and README index; three new runtime screenshots. `.taste-skill/` contains the attempted gate's own artifacts. `dist/` is regenerated build output.

No pre-existing uncommitted change was reverted. No dependency, WFC, new architectural grammar, terrain-edit system, commit, push, merge or deployment was introduced. Stop at review of this runnable interaction slice.
