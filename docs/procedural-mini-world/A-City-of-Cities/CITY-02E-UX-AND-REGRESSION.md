# CITY-02E — World Composer UX, Encounter States and Regression

Pending human review. Not committed, pushed, merged or deployed.

Related: [crash repair](./CITY-02E-ENCOUNTER-CRASH-REPAIR.md) · [card library](./CITY-02E-CITY-CARD-LIBRARY.md) · [ghost placement](./CITY-02E-GHOST-PLACEMENT.md) · [world navigator](./CITY-02E-WORLD-NAVIGATOR.md).

## Gates

| Gate | Result |
| --- | --- |
| A. Encounter crash | **Partial.** Atomic recovery, bounded retry and full diagnostics are verified (Node and browser). The reported "Invalid array length" was **not reproduced**, and its root cause is **pending verification**. |
| B. City card library | **Pass.** Data-driven registry, real-geometry thumbnails, drag-to-place, click alternative, Escape cancel. |
| C. Ghost placement | **Pass.** Approximate then authoritative ghost; the authoritative ghost equals the founding (six signatures); debounce, latest-wins, bounded cache; invalid placements tinted with a reason; relocation. |
| D. Minimap | **Pass.** 16 x 16-chunk study world, generated/unknown chunks, origins, candidates, viewport, click-to-pan, capacity readouts; the compass no longer overlaps. |

**Overall CITY-02E is not claimed complete:** Gate A's generator defect is still open.

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/city-02e/index.html> (`?seed=1009` for another world).

Reference session (the reported crash world):
1. Drag the Manhattan card onto chunk (-5, 2) and the Venice card onto chunk (0, -1).
2. Found both cities (City origins).
3. In Grow mode, click candidate chunks.

Use the bundled Node:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/build-city-02e-dna-examples.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02e.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02e-encounter.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02e-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02e-production.mjs
```

## Interface (section E)

- **Sidebar hierarchy:**
  1. World Seed;
  2. Plant / Grow;
  3. City library;
  4. City origins (Found city, Select);
  5. World overview and Branch plan;
  6. History and debug (collapsed).
- **Plant / Grow separation:** Plant mode only plants and moves origins. Grow mode never plants: a click on an empty chunk in Grow mode changes nothing (browser check).
- **Camera:** flies to a new origin and to a founded city; World overview fits the study world.
- **Messages:** the status bar shows a concise outcome:
  - "Growth failed. Existing world preserved. (Details in Debug.)";
  - "Connection unavailable in this direction. Existing world preserved.";
  - "City cannot be placed: reason".
- **History and debug:** a compact summary of the last failure (exception, stage, front, world hash, retry state), then the full record, then the event log.
- **Fixes made in this task:**
  - the seed field was invisible: the PLAY-01A stylesheet (imported through PLAY-01E) positions every `<form>` as a header dropdown, so the seed form floated out of the sidebar. CITY-02E restores it to normal flow in `studio.css`. The CITY-02B to 02D pages share this pre-existing issue and were not changed;
  - an Escape-cancelled card drag left its pointer listeners attached; every exit path now detaches them.

## Encounter states (section F)

`StudioWorld.encounterStatus()` reports independent flags per pair of founded cities. The state is the highest condition met:

| State | Condition (all from the committed world) |
| --- | --- |
| APART | none of the below |
| APPROACHING | nearest committed regions of the two cities within 2,048 m |
| ADJACENT | the territories touch (CITY-02C encounter levels) |
| NETWORK_CONNECTED | a verified road join between the two networks |
| MORPHOLOGICALLY_NEGOTIATED | adjacent, and at least one region adopted the other DNA's streets, lanes or canals |
| FUSED | never reported: it requires a verified join, negotiation on both sides and a mixed-DNA seam rule, which does not exist (CITY-02D residual) |

Evidence:
- **Crash world** (Manhattan (-5, 2), Venice (0, -1)), 13 convergent grows: APART -> APPROACHING (nearest regions 1,448 m). Contact is not reached, because the CITY-02C rule stops each city at the other DNA's influence. No generator exception occurred.
- **CITY-02D reference world** (Manhattan (-4, 0), Venice (-4, -4)) replayed into a StudioWorld:
  - the state goes APART -> APPROACHING -> MORPHOLOGICALLY_NEGOTIATED (region `c_-4_-2`);
  - flags: adjacent and negotiated, network not connected, fused false;
  - ADJACENT and negotiation became true in the same growth event, so ADJACENT was never the reported state. The flags are the authoritative record; the state name is a ranking, not a strict ladder.
  - Evidence: `experiments/city-02e/evidence/encounter-evidence.json`.

## Verification

| Suite | Result |
| --- | --- |
| Node `scripts/evidence-city-02e.mjs` | 12/12 |
| Node `scripts/evidence-city-02e-encounter.mjs` | 3/3 |
| Browser `scripts/verify-city-02e-browser.mjs` (Chrome, dev server) | 19/19 |
| Production `scripts/verify-city-02e-production.mjs` (built page) | 5/5 |
| PLAY-01B guard `scripts/verify-play-01b.mjs` | 27/28: the only failure is byte identity of the two CITY-02A/02B opt-in hooks (unchanged since CITY-02D); CITY-02E edits no shared module |

Node checks:
- preview equals founding (seeds 6202 and 1009, both DNAs, including after another terrain event);
- PLACE_ORIGIN / MOVE_UNFOUNDED_ORIGIN / FOUND_ORIGIN contracts and 4-origin capacity;
- capacity readouts;
- growth inside a city's own placement exclusion;
- atomic recovery, retry after failure, bounded retry;
- encounter states (no FUSED);
- seed 1009 world;
- replay and undo;
- regression hashes: PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4`, CITY-02C `ebeab1d2`, CITY-02D `2978ecb4`.

Browser checks:
- card library and layout;
- approximate then verified ghost during a drag;
- drag-plant at the exact chunk; Escape cancel;
- invalid ghost with the exclusion reason;
- stale-preview discard (a sweep over about 30 chunks sends at most 6 worker previews; cache bounded at 12);
- relocation;
- founded city equals its ghost (in Chrome);
- Plant/Grow separation; growth inside its own exclusion;
- failure preserves the world, then retry;
- minimap mapping and click-to-pan;
- encounter status;
- undo and Node replay of the browser history;
- seed lock and seed reset;
- responsiveness; no page errors.

Earlier runs of the browser suite failed on four test-side problems, all fixed:
- the camera framing after a drop (target chunk off-screen);
- the seed field being disabled while origins exist (intended);
- a comparison of Chrome ghosts with a Node replay (see [ghost placement](./CITY-02E-GHOST-PLACEMENT.md));
- an invisible seed form (fixed in the page).

## Performance

Chrome, 1440 x 1000; Node 24 for the evidence.
- **Approximate ghost:** p95 0.1 ms per draw.
- **Authoritative preview:** worker p50 2.5 s, p95 3.2 s (founding preview of a full core chunk).
- **Minimap redraw:** p95 0.1 ms.
- **Frames during the session:** p50 7.0 ms, p95 9.7 ms.
- **Founding (browser):** 13.0 s (Manhattan), 9.7 s (Venice).
- **Node preview:** 2.5-3.3 s; Node founding 2.4-7.3 s.
- **Undo and replay of the 17-event evidence world** (final hash `be02a65e`): 96 s and 107 s. Undo replays the history prefix, so it is slow; this was already an open issue in CITY-02D.

## Captures

Task CITY-02E, Seed 6202, Manhattan origin (-5, 2), Venice origin (0, -1), default parameters.

| | Capture |
| --- | --- |
| A | ![A card library](../../assets/screenshots/procedural-mini-world/city-02e-a-card-library-after.png) |
| B/C | ![B/C drag with approximate ghost](../../assets/screenshots/procedural-mini-world/city-02e-b-drag-approximate-after.png) |
| D | ![D verified ghost](../../assets/screenshots/procedural-mini-world/city-02e-d-ghost-verified-after.png) |
| E | ![E invalid placement](../../assets/screenshots/procedural-mini-world/city-02e-e-ghost-invalid-debug.png) |
| F | ![F founded city](../../assets/screenshots/procedural-mini-world/city-02e-f-founded-after.png) |
| G | ![G minimap](../../assets/screenshots/procedural-mini-world/city-02e-g-minimap-after.png) |
| H | ![H growth inside own exclusion](../../assets/screenshots/procedural-mini-world/city-02e-h-growth-after.png) |
| I | ![I failure and retry](../../assets/screenshots/procedural-mini-world/city-02e-i-retry-debug.png) |

B and C are one capture: the approximate ghost appears in the first frame of the drag.

## Exact modified files

New (all untracked):
- `experiments/city-02e/`:
  - `StudioWorld.js`, `preview.js`, `preview-worker.js`, `worker.js`, `main.js`, `index.html`, `studio.css`, `dna-examples.json`;
  - `evidence/` (6 JSON files).
- `scripts/`:
  - `build-city-02e-dna-examples.mjs`;
  - `evidence-city-02e.mjs`, `evidence-city-02e-encounter.mjs`;
  - `verify-city-02e-browser.mjs`, `verify-city-02e-production.mjs`.
- Eight PNG captures `docs/assets/screenshots/procedural-mini-world/city-02e-*.png`.
- Five reports `docs/procedural-mini-world/A-City-of-Cities/CITY-02E-*.md`.

Modified:
- `vite.config.js`: one input, `worldStudio`;
- `docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md` (sections 1, 5, 7);
- `docs/procedural-mini-world/NEXT_SESSION.md`.

No shared or protected module, no earlier experiment and no exhibition file was edited.

## Open issues

- **Gate A root cause:** the defect itself is still open. The next occurrence will carry its stack, stage and world hash.
- **Runtime-specific signatures:** geometry signatures differ between Node and Chrome for some networks (last-bit floating-point differences). The proposed fix is rounding in the shared `NetworkGraph` signature; it is not made here.
- **Encounters on the crash layout:** cities stop one chunk short of contact. NETWORK_CONNECTED and FUSED were not observed.
- **Performance:** undo and replay are slow; the authoritative preview takes about 3 s.
- **Limits:** one founded city per DNA; two DNAs.
