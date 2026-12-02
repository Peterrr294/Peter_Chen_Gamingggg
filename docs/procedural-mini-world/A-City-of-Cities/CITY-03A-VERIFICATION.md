# CITY-03A — Verification

Pending human review. Not committed, pushed, merged or deployed.

Related: [unique DNA origins](./CITY-03A-UNIQUE-DNA-ORIGINS.md) · [encounter stability](./CITY-03A-ENCOUNTER-STABILITY.md) · [DNA decay](./CITY-03A-DNA-DECAY.md) · [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md).

## Gates

| Gate | Result |
| --- | --- |
| **A. Unique origins** | **Pass.** One origin per DNA in every new world, enforced by placement, relocation, founding, replay and branching. Used cards are disabled from the world's DNA slots. Founded cities stay growable. Legacy duplicate worlds reproduce their recorded hashes and convert only through an explicit branch. |
| **B. Stable growth** | **Pass for the reported failures.** Confirmed causes: the CITY-02C chunk-centre DNA refusal (including "inside undefined influence") blocked the encounter area, and a refused chunk was suggested and regenerated again (8.9 s each time). Both are fixed in the CITY-03A world. No generator exception occurred in 50+ traced events; every refusal leaves the world unchanged and growth continues. The CITY-02E "Invalid array length" root cause remains **pending verification** (not reproduced). |
| **C. Genuine DNA fusion** | **Pass.** 298 verified hybrid blocks in three negotiated regions, bounded by kept Manhattan streets and Venice-adopted streets or lanes. Parcels and buildings are generated with the blended weight at each position; 0 invalid buildings, 0 crossings and no duplicate ownership. On identical terrain, parcel grain, height and street organisation sit between pure Manhattan and pure Venice. |

**Limitation:** seams inside negotiated areas stay refused (unsupported mixed topology), and the required interface is documented. All three gates are evaluated; CITY-03A is complete apart from that documented seam limitation and the carried-over CITY-02E root cause.

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/city-03a/index.html> (`?debug=dna`, or History and debug, "DNA diagnostics", for the developer layer).

Reference session:
1. Drag Manhattan onto chunk (-5, 2) and Venice onto (-1, 0), then double-click each ghost.
2. In Grow mode, grow Manhattan east: (-4, 2), (-4, 1), then (-3, 1) and (-2, 1).

Use the bundled Node:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/reproduce-city-03a.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03a-encounter.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03a-hybrid.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03a.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03a-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03a-production.mjs
```

## Results

| Suite | Result |
| --- | --- |
| Phase 0 reproduction (legacy world, unchanged CITY-02F code) | 18 events reproduced; 12 growth events, 0 exceptions; blocked frontier recorded |
| Encounter growth, three orders (`evidence-city-03a-encounter.mjs`) | 0 exceptions; refusals 2 / 1 / 1 (before the fix 3 / 2 / 1); repeated preferred refusals 2 -> 0 |
| Decay and hybrid morphology (`evidence-city-03a-hybrid.mjs`) | 4/4 |
| Main Node evidence (`evidence-city-03a.mjs`) | 13/13 |
| Browser (`verify-city-03a-browser.mjs`, Chrome on the GPU) | 10/10 |
| Production (`verify-city-03a-production.mjs`, built page) | 4/4 |
| PLAY-01B guard | 27/28: the only failure is byte identity of the two CITY-02A/02B opt-in hooks (unchanged since CITY-02D); CITY-03A edits no shared module |

## Required regression list

| # | Requirement | Evidence | Result |
| --- | --- | --- | --- |
| 1 | One origin per DNA in new worlds | Node `unique-placement`, `slots-from-registry` | pass |
| 2 | Disabled cards create no duplicate | browser `card-used`, `card-blocked`; production `built-unique` | pass |
| 3 | Undoing an unfounded placement restores the card | browser `undo-restores-card`; Node `undo-restores-slot` | pass |
| 4 | Founded cities remain growable | Node `founded-growable`; browser `transition-growth`, `failure-then-growth` | pass |
| 5 | Legacy duplicate worlds reproducible | Node `legacy-reproducible`, `legacy-branch` | pass (`393d723a`) |
| 6 | Encounter failures diagnosed | Phase 0 trace; encounter evidence; Node `encounter-transaction` (stage and stack) | pass |
| 7 | Failed events roll back atomically | Node `encounter-transaction`; browser `failure-then-growth` | pass |
| 8 | No permanent block after a failed candidate | Node `no-repeated-failure` | pass |
| 9 | Continuous decay in world space | hybrid `decay-continuous` | pass |
| 10 | No DNA switch at chunk boundaries | `decay-continuous` (< 1e-4 across edges); chunk-centre refusal removed | pass |
| 11 | Geometry responds to local mixed policy | hybrid `geometry-responds`, `hybrid-block` | pass |
| 12 | Manhattan primary grid canonical | hybrid `manhattan-canonical` | pass |
| 13 | Terrain and network constraints valid | 0 invalid buildings, 0 crossings, 0 parcels without frontage; validators unchanged | pass |
| 14 | Mixed-DNA seams safe and explicit | Node `seam-classes` (10 unsupported mixed, 4 urban boundaries, 1 healed) | pass; completion pending the interface |
| 15 | Undo and replay deterministic | Node `replay-deterministic`; browser `replay`; production `built-replay` | pass |
| 16 | Camera and minimap unchanged | browser `camera-unchanged` | pass |
| 17 | Seed switching responsive | browser `seed-switch` (296 ms to an empty world) | pass |
| 18 | Protected experiments unchanged | Node `regression`; PLAY-01B guard | pass |
| 19 | Production build | Vite build; production 4/4 | pass |

## Deterministic hashes

| World | Hash |
| --- | --- |
| Legacy reproduction (CITY-02F policy, 3 origins) | `393d723a`; explicit CITY-03A branch `52541ef4` |
| Encounter orders (Manhattan-first / Venice-first / encounter-first) | `283aca9d` / `cfbea8e2` / `1c2a5240` |
| Comparison worlds A (pure Manhattan) / B (pure Venice) / C (co-growth) | `b51058ff` / `4bf7b8ad` / `e3633574` |
| Regression | PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4`, CITY-02C `ebeab1d2`, CITY-02D `2978ecb4`, CITY-02E `be02a65e`, CITY-02F `30c3567f` |

## Performance

| Measure | Result |
| --- | --- |
| Growth event, Manhattan (single DNA / negotiated) | 8.0-12.0 s Node; 9.2 s browser for the negotiated chunk (-3, 1) |
| Growth event, Venice | 2.1-6.6 s Node |
| Breakdown (Manhattan) | blocks, parcels and buildings 3.8-4.5 s; base plus hybrid negotiation about 4.7 s + 4.75 s; morphology up to 4.7 s; seams up to 1.3 s |
| DNA sampling | 0.75-0.83 µs per sample; `policyFor` (81 samples) under 1 ms |
| Failed candidate | validator refusal 3-9 s (generation before validation); a repeated click of a withdrawn chunk 3-5 ms |
| Ten growth events per order | 78-101 s (Node) |
| Replay / undo | 14-event co-growth world 35 s; legacy 18-event world 95 s |
| Browser frames (session) | p50 7.0 ms, p95 13.9 ms, max 125 ms |
| Memory | JS heap about 92-102 MB in the browser session; Node 92-109 MB |
| Seed switch | 277-296 ms to an empty world |

## Captures

Seed 6202, Manhattan (-5, 2), Venice (-1, 0), default parameters.

| | Capture |
| --- | --- |
| A used cards | ![A](../../assets/screenshots/procedural-mini-world/city-03a-a-cards-used-after.png) |
| B DNA diagnostics (developer) | ![B](../../assets/screenshots/procedural-mini-world/city-03a-b-dna-diagnostics-debug.png) |
| C transition, World View | ![C](../../assets/screenshots/procedural-mini-world/city-03a-c-transition-world-view-after.png) |
| D transition, City View | ![D](../../assets/screenshots/procedural-mini-world/city-03a-d-transition-city-view-after.png) |
| E comparison A / B / C | see [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md#hybrid-blocks-d6) |

## Exact modified files

New (untracked):
- `experiments/city-03a/`:
  - `CoGrowthWorld.js`, `growthTrace.js`, `policy03a.js`;
  - `main.js`, `worker.js`, `index.html`, `studio.css` (generated from CITY-02F plus the CITY-03A layer);
  - `evidence/` (11 JSON files).
- `scripts/`:
  - `reproduce-city-03a.mjs`;
  - `evidence-city-03a.mjs`, `evidence-city-03a-encounter.mjs`, `evidence-city-03a-hybrid.mjs`;
  - `verify-city-03a-browser.mjs`, `verify-city-03a-production.mjs`.
- `docs/assets/screenshots/procedural-mini-world/`: seven `city-03a-*.png`.
- `docs/procedural-mini-world/A-City-of-Cities/`: five `CITY-03A-*.md`.

Modified:
- `vite.config.js`: one input, `coGrowth`;
- `docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md` (sections 1, 5, 7);
- `docs/procedural-mini-world/NEXT_SESSION.md`.

Not modified:
- shared generators and the urban DNA fusion algorithm (PLAY-01E `negotiateNetwork` / `hybridUrban`, CITY-02D `InfluenceSession`);
- protected experiments, earlier milestone pages and the exhibition.

No new DNA type, no WFC, no UI redesign.

## Remaining architectural limitations

- **Seam completion in negotiated areas:** needs `planSeam` to accept the region policy snapshots and the hybrid generator chain ([interface](./CITY-03A-HYBRID-MORPHOLOGY.md#seam-behaviour)).
- **Growth latency:** a negotiated chunk generates its pure base before the negotiation, because the base signatures are part of the hybrid output.
- **Venice terrain rules:** Venice cannot develop dry land or steep slopes, so encounters are mostly reached from the Manhattan side.
- **Encounter states:** NETWORK_CONNECTED and FUSED were not observed; FUSED stays unreported by design.
- **Carried over:** the CITY-02E "Invalid array length" root cause (pending verification), runtime-specific geometry signatures (CITY-02E), slow undo and replay.
