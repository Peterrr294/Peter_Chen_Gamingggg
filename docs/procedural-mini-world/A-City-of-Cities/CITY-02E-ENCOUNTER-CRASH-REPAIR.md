# CITY-02E — Encounter Crash Repair ("Invalid array length")

Pending human review. Not committed, pushed, merged or deployed.

Related: [card library](./CITY-02E-CITY-CARD-LIBRARY.md) · [ghost placement](./CITY-02E-GHOST-PLACEMENT.md) · [world navigator](./CITY-02E-WORLD-NAVIGATOR.md) · [UX and regression](./CITY-02E-UX-AND-REGRESSION.md).

## Status

| Part | Status |
| --- | --- |
| Reproduce the reported failure | **Not reproduced** (see search below) |
| Exact root cause | **Pending verification**: not identified; no fix is claimed |
| Atomic recovery after any generator exception | **Verified** (fault injection on the real growth path, Node and browser) |
| Retry without infinite retries | **Verified**: one generator attempt per click; the chunk stays retryable after one exception and is withdrawn after a second |
| Full diagnostics of the next real occurrence | **In place**: message, stack, stage, front, target chunk, world hash, event count, policies |
| Separate validation contracts | **Done**: PLACE_ORIGIN, MOVE_UNFOUNDED_ORIGIN, FOUND_ORIGIN, GROW_CITY, ENCOUNTER |

Gate A is therefore **partially met**: the world can no longer be damaged or stuck by this error, and the next occurrence will be fully recorded, but the generator defect itself remains open.

## The report

"generator error: Invalid array length" during growth beside an encounter.
- **World:** Seed 6202, Manhattan origin in chunk (-5, 2), Venice origin in chunk (0, -1), about 10 events.
- **Where it surfaced:** `RoadGrowthFrontAdapter.attempt()` (`experiments/city-of-cities/RoadGrowthFrontAdapter.js`) catches any exception of `MorphologicalGrowth.buildFront()` and reports it as `generator error: <message>`. The exception was therefore thrown inside the generation of one growth front (network, blocks, parcels, buildings, ramps or hybrid negotiation).
- **Missing information:** the original event list and stack were not kept, because CITY-02D stored only the message.

## Reproduction search (no failure found)

All runs use the CITY-02D world code unchanged (`GenesisOriginWorld`), Seed 6202, Manhattan (-5, 2) and Venice (0, -1), both founded.

| Search | Events | Result |
| --- | --- | --- |
| Preferred-candidate path, alternating cities | 16 | no exception |
| Pull probes at states 12 and 14 | 2 states | no exception |
| 8 random walks x 9 growth steps over all candidates of both cities | 72 grows | 0 exceptions (refusals by the integrity gate only) |
| CITY-02E evidence world: convergent preferred path | 15 grows | 0 generator exceptions other than the injected one; 2 network-integrity refusals |
| Seed 1009, same layout | 6 grows | 0 generator exceptions; 2 validator refusals |

## Static analysis (what can throw this exact message)

In V8, `RangeError: Invalid array length` is thrown by:
- `new Array(n)` or `Array.from({ length: n })` with `n` negative, fractional, Infinity or above 2^32 - 1;
- assigning such a value to `array.length`;
- growing a plain array beyond V8's maximum backing-store size, for example an unbounded `push` loop.

Typed arrays throw a different message ("Invalid typed array length"), so the many `Float32Array`/`Int32Array` allocations are excluded.

Checked on the growth path:
- **Prev-chain path reconstructions** (`searchPath` in `seed-terrain/NetworkGenerator.js`, `mountainSearch` and `approachOf` in `seed-terrain/TunnelPlanner.js`) loop until `prev = -1`. They can cycle only if a step cost is negative. All step costs are non-negative; NaN and Infinity costs never relax, so no cycle can form.
- **`Array.from({ length: steps + 1 })`** for tunnels (`TunnelPlanner.js`) uses `steps = max(1, ceil(planLength / 20))`; `planLength` is a finite distance.
- **Snapshot restore** (`events.length = snap.eventsLength`): `eventsLength` is always captured.
- **Stride loops and flood fills** (`closestDistance`, `courtyardOf`, `RoadRampPlanner.approachOf`) are bounded or guarded by visited sets.
- **Plausible but unconfirmed:** the reachability Dijkstra in `RoadGrowthFrontAdapter.js` pushes into `open` on every relaxation. A negative edge length in a chunk's `roadGraph` would make it grow without bound and throw exactly this message. No negative length was observed in any run.

The brief forbids guessing the root cause from the exception name, so nothing in the shared generators was changed.

## What changed (CITY-02E only, no shared module edited)

- **Diagnostics:**
  - `StudioWorld.hookDiagnostics()` wraps the instance's `buildFront` and records every exception;
  - each record holds the full stack, the derived stage (terrain, network, blocks, parcels, buildings, vertical, hybrid, growth), the front and target chunk, the world hash, the event count and the policies;
  - the last 20 records are kept, outside the World State;
  - `grow()` records `lastFailure` (action, reason, parent hash, "world unchanged" flag, diagnostic).
- **UI:**
  - the status bar shows only "Growth failed. Existing world preserved. (Details in Debug.)";
  - "History and debug" shows the full record.
  - Generic success is never reported for a failed event.
- **Recovery (verified, existing mechanism):**
  - the session restores its snapshot and the adapter removes the partly built chunk;
  - the failed event never enters the history, so replay and undo are unaffected.
- **Retries (bounded):**
  - nothing retries automatically;
  - **before:** the CITY-02C refusal memory treated a generator exception like a validator verdict ("Candidate refused by the growth validator: generator error: ...") and withdrew the chunk at once, so it could never be retried;
  - **after:** a generator exception keeps the chunk as a candidate for one manual retry (`lastFailure.retryable`, `attempts` 1 of `GENERATOR_RETRY_LIMIT` = 2); a second exception on the same chunk and territory withdraws it;
  - real validator refusals (for example network-integrity orphans) are withdrawn immediately, as before.
- **Test hook:** `StudioWorld.armTestFault()` (worker request `injectFault`) makes the next `buildFront` call throw `RangeError('Invalid array length (injected test fault)')` once. It is off unless explicitly armed and is labelled as injected wherever it appears.
- **Validation contracts:**
  - PLACE_ORIGIN and MOVE_UNFOUNDED_ORIGIN apply the 5 x 5 exclusion, spacing and study-world bounds;
  - FOUND_ORIGIN applies "one city per DNA" (terrain is validated by the founding itself);
  - GROW_CITY uses only the growth candidates and reports `placementExclusionApplied: false`;
  - ENCOUNTER returns the encounter states.
  - Growth into a chunk inside a city's own placement exclusion is accepted (Node and browser checks).

## Verification

- **Node `atomic-recovery`:** an injected `RangeError` inside `buildFront` during a real Manhattan growth event:
  - is reported as `generator error: Invalid array length`;
  - leaves hash, history, chunk count and terrain key unchanged;
  - calls the generator exactly once;
  - records the full exception with the pre-event world hash.
- **Node `retry-after-failure`:** the chunk remains a candidate; retrying succeeds with exactly the hash of a control world that never failed (no residue). The first run of this check failed because of the immediate withdrawal described above; it passes after the bounded-retry change.
- **Node `retry-bounded`:** a second exception on the same chunk withdraws it; a third click generates nothing.
- **Browser `failure-preserves-world` and `retry`:** the same in the page worker, with the concise message, the debug details and a successful second click.
- Capture: ![CITY-02E failure and retry](../../assets/screenshots/procedural-mini-world/city-02e-i-retry-debug.png)

## Next step for the open defect

When the error happens again in the studio page, open "History and debug" (or Export) and keep the diagnostic record: its stack names the exact function, and its world hash plus the exported history reproduce the state deterministically in Node.
