# PLAY-01B — Verification and Handoff

Status: implementation and bounded automated verification complete; **milestone acceptance is partial**, pending human review. Cross-city network integration and fully organic terrain-front reveal are not passed.

## Preview and reproduction

Open <http://127.0.0.1:4460/experiments/play-01b/index.html>. Start the existing stack with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4460 --strictPort` if needed. The default Seed is 6202 with Manhattan and Venice sources. Discover Venice changes the camera; World settings changes the immutable recipe. `?discovery=0` controls single-city comparisons; `?debug=cells` shows technical frontiers.

Run from the repository root, with the development server running:

```text
node --max-old-space-size=8192 scripts/verify-play-01b.mjs
node scripts/verify-play-01b-browser.mjs
node scripts/replay-play-01b-browser.mjs
node scripts/verify-play-01b-finish.mjs
node scripts/measure-play-01b-switch.mjs before
node scripts/measure-play-01b-switch.mjs after
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4461 --strictPort
node scripts/verify-play-01b-production.mjs
node scripts/verify-markdown-links.mjs
```

Performance runs should be separate from other expensive tests. The verifier uses the existing installed Chrome and `playwright-core`; no dependency was installed.

## Checked results

| Check | Result | Evidence |
|---|---|---|
| Node geometry, two Seeds, sources, owner reproduction, Undo/replay, access, containment, same-terrain counterfactual | 28/28 passed | [Node output](../../../experiments/play-01b/evidence/node-verification.json) |
| Actual browser A/B/C Touch, held Pull, reversal, owner crossing, bounded queue, stale initialization, pan during switch, disposal, configuration, responsive controls, reduced motion, no errors | 22/22 passed | [Browser output](../../../experiments/play-01b/evidence/browser-verification.json) |
| Replay actual browser's four committed events in Node | Exact `5502e479` | [Replay output](../../../experiments/play-01b/evidence/browser-replay.json) |
| Recording decodes/plays, identical-camera baseline capture, animation on/off geometry, no errors | 4/4 passed | [Finish output](../../../experiments/play-01b/evidence/finish-verification.json) |
| Vite production build | Passed; existing >500 kB chunk warnings remain | Built with existing dependencies |
| Built worker/two-city initialization, actual Touch, exact Undo, no runtime errors | 4/4 passed | [Production output](../../../experiments/play-01b/evidence/production-verification.json) |
| Protected pre-task source files | 280/280 byte-identical; old PLAY-01A initial hash `3af591d0` unchanged | Baseline and Node source guards |
| Documentation links | 194 Markdown files checked; no broken local links or images | Repository Markdown link verifier |

The production default world's initial hash is `b443edf9`. Controlled single-city initial hashes are `0e2d87c2` (6202) and `1b3879da` (1009). Hashes belong to distinct configurations; discovery-disabled and default two-source worlds should not share a hash.

## Portable authoritative network identity

Node and Chrome returned byte-identical node coordinates, complete edge point lists, connectivity and other network geometry. Two derived `axisDeg` values differed by about 5.68 × 10⁻¹⁴ degrees because native trigonometric implementations differ. That changed the legacy graph summary although no road moved.

The new experiment scopes its network identity to all nodes and complete edges, excluding only derivable `axisDeg`, `length` and `straightness`. It does not round any coordinate, ignore topology, alter native graphs or change legacy signatures. Other terrain, parcel, building, morphology and override signatures remain part of state identity. `networkIdentity: nodes-edges-points/v1` is included in immutable configuration. The native graph pair is saved in the [multi-DNA report](./PLAY-01B-MULTI-DNA-VERTICAL-SLICE.md), and exact replay of the actual browser history independently confirms portability.

## Acceptance against the request

| Requirement | Outcome | Practical limit |
|---|---|---|
| Navigable switching and stale-result protection | Demonstrated in browser | Baseline severe stalls not reproduced; physical device verification pending |
| Several genuine events during one hold | Passed | Existing per-gesture/history caps remain |
| Direction changes guide subsequent commits | Passed on A/B/C | Only legal accessed candidates can commit |
| Two actual urban organizations in one continuous world | Passed as a two-root vertical slice | Initial cores are existing prototypes; not a fully blended graph |
| Valid ownership, terrain, parcels, buildings, hashes, Undo and replay | Passed within tested scope | Footprint validity uses existing sampled containment/water checks, not an exhaustive continuous proof |
| Safe inter-city road fusion | **Not passed / not integrated** | Incompatible root graph and seam reproduction contracts cause explicit refusal |
| Interaction crosses technical cells | Passed for existing parcels | Organic non-cell terrain generation is **not passed**; reveal still uses 1024 m regions |
| Protected legacy behavior | Byte guards and old A hash passed | No claim of re-running every historical visual scenario |

## Exact task file scope

Added prototype source: `experiments/play-01b/DiscoverySession.js`, `dnaField.js`, `networkIdentity.js`, `graphics.js`, `renderer.js`, `worker.js`, `main.js`, `index.html`, `play.css`.

Added scripts: `scripts/verify-play-01b.mjs`, `verify-play-01b-browser.mjs`, `measure-play-01b-switch.mjs`, `replay-play-01b-browser.mjs`, `verify-play-01b-finish.mjs`, `verify-play-01b-production.mjs`.

Modified existing integration: only `vite.config.js` adds the isolated `responsiveGrowth` page input. No existing experiment or exhibition JavaScript, CSS or HTML was edited by PLAY-01B. The working tree was already dirty; [baseline.json](../../../experiments/play-01b/evidence/baseline.json) preserves its pre-task status and source hashes. Branch `experiment/procedural-growing-world`, HEAD `2f5a7c7` were retained; no switch, commit, push, merge or deployment occurred.

Added reports: this document, [performance](./PLAY-01B-PERFORMANCE.md), [continuous interaction](./PLAY-01B-CONTINUOUS-INTERACTION.md), [multi-DNA vertical slice](./PLAY-01B-MULTI-DNA-VERTICAL-SLICE.md). Updated the active compass and appended one experiment-log entry, plus `NEXT_SESSION.md` and the documentation `README.md`.

Added runtime artifacts: `play-01b-switch-before.png`, `play-01b-discovery-after.png`, `play-01b-pull-held-after.png` and `play-01b-continuous-growth.html` under `docs/assets/screenshots/procedural-mini-world/`. Raw evidence under `experiments/play-01b/evidence/`: `baseline.json`, `switch-before.json`, `switch-after.json`, `node-verification.json`, `browser-verification.json`, `browser-history.json`, `browser-replay.json`, `network-node-native.json`, `network-browser-native.json`, `finish-verification.json`, `production-verification.json`.

## Remaining verification

Responsive project-specific checks passed at 1440, 1024, 768, 390 and 320 px with no horizontal overflow and main controls at least 44 px high. Reduced motion settles presentation without changing state. Runtime screenshots were visually inspected. The inherited general Taste gate previously returned `GATE: ERROR` while attempting to walk this application; it was not rerun, following the skill's ERROR instruction. Generic Taste certification is **Pending verification**, distinct from these successful project-specific browser checks.

Whole-browser/worker memory, physical mobile input, ordinary-laptop switching, long-session stability, human learnability and final architectural acceptance are **Pending verification**. Cached worlds are session-memory only; export exists, persistent storage and UI import do not. Cold initialization and new-region generation still take seconds. Human review of this bounded slice is the next single task; no downstream milestone was started.
