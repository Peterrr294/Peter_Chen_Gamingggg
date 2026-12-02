# CITY-03B — Verification

Pending human review. Not committed, pushed, merged or deployed.

Related: [root cause](./CITY-03B-FRONTIER-ROOT-CAUSE.md) · [terrain growth repair](./CITY-03B-TERRAIN-GROWTH-REPAIR.md) · [encounter corridor](./CITY-03B-ENCOUNTER-CORRIDOR.md).

## Stop condition

| Condition | Result |
| --- | --- |
| Confirmed root cause | Pre-generation terrain rules applied to latent terrain without any genesis; the four-candidate cap hiding eligible frontier chunks; a preferred label computed apart from the ranking. Genuine network refusals are distinguished from these and kept. ([root cause](./CITY-03B-FRONTIER-ROOT-CAUSE.md)) |
| Validated correction | Complete frontier with explicit states; growth-time terrain genesis with atomic urban growth or an explicit terrain-only commit; corridor-ranked candidates with one label source |
| A reproducible multi-event path toward the other city | Path "both": free gap 3 → 0 in four events. Venice-led path: 3 → 0 in four events. No hard geometric constraint bypassed. |

DNA fusion is **not** claimed by this repair.

## Preview and reproduction

Open <http://127.0.0.1:4470/experiments/city-03b/index.html>.

Reference session:
1. Plant Manhattan (-5, 2) and Venice (-1, 0) and double-click both ghosts.
2. In Grow mode, select Venice: the frontier shows "terrain genesis first" on (-3, 0) and (-1, -1).
3. Click (-3, 0).

Use the bundled Node:

```text
.tools/node-v24.19.0-win-x64/node.exe scripts/reproduce-city-03b.mjs 03a
.tools/node-v24.19.0-win-x64/node.exe --max-old-space-size=8192 scripts/reproduce-city-03b.mjs 03b
.tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03b.mjs
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03b-browser.mjs
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
.tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03b-production.mjs
```

The bundled Node crashed once (segmentation fault) during the replay-heavy 03B audit; the rerun with `--max-old-space-size=8192` completed. The cause of the crash was not investigated.

## Results

| Suite | Result |
| --- | --- |
| Frontier audit, same nine events, before and after (`reproduce-city-03b.mjs`) | before: 2 chunks refused before generation without genesis, 1 eligible chunk hidden; after: both terrain-blocked chunks genesis-eligible, the hidden chunk listed and grown, the genuine network refusals unchanged |
| Bounded genesis search (10 chunks, two worlds) | 8 genesis + urban regions, 2 terrain-only commits |
| Node evidence (`evidence-city-03b.mjs`) | 11/11 |
| Browser (`verify-city-03b-browser.mjs`, Chrome on the GPU) | 5/5 |
| Production (`verify-city-03b-production.mjs`, built page) | 4/4 |
| PLAY-01B guard | 27/28: the only failure is byte identity of the two CITY-02A/02B opt-in hooks (unchanged since CITY-02D); CITY-03B edits no shared module |

## Acceptance tests

| Test | Evidence | Result |
| --- | --- | --- |
| A previously rejected adjacent unknown chunk enters real terrain generation | audit (-3, 0), (-1, -1); Node `genesis-path`; browser `genesis-click` | pass |
| A valid new terrain chunk commits without pre-existing urban roads | Node `terrain-only` (Venice (-5, 0)); browser and audit (-3, 0) | pass |
| Urban growth follows when legal network geometry exists | genesis search: 8 genesis + urban regions; Node `genesis-path` ((-1, -1), 3.6 s, valid) | pass |
| Truly blocked conditions stay blocked with precise reasons | Node `blocked-precise` (occupied, remote, validator refusals); terrain-only chunks answer with their urban reason, never the generic "No validated frontier here" | pass |
| A series of legal events advances toward the other city | Node `advance-toward-encounter` | pass |
| Candidate ranking and labels agree | Node and browser `ranking-label` | pass |
| No unbounded retry loops | Node `no-retry-loop` (withdrawn; 0 ms on repeat); genesis refusals remembered per terrain state | pass |
| No invalid roads, parcels or buildings | Node `validity` (0 invalid, 0 crossings, 0 without frontage, 0 duplicate owners) | pass |
| No corruption after rejected events | Node `refusals-atomic` | pass |
| Exact undo and deterministic replay | Node `undo-replay`; browser `replay` (Chrome history replays in Node); production `built-replay` | pass |
| CITY-03A origin uniqueness preserved | Node `unique-preserved` | pass |
| Legacy world behaviour preserved | Node `legacy-preserved` (CITY-03A `1c2a5240`, CITY-02F `30c3567f`) | pass |
| Production build | Vite build; production 4/4 | pass |

## Hashes

| World | Hash |
| --- | --- |
| Nine-event world, CITY-03A policy / CITY-03B policy (same events; the configuration records the frontier policy) | `7594c65a` / `bdfbc1f1` |
| After the genesis growth of Venice (-3, 0), terrain only (Node = Chrome) | `e49ec5f4` |
| Development path "both" / Venice-led path (final) | `d3dd9184` / `6a1dcb34` |
| Terrain-only commit of Venice (-5, 0) on the Venice-led world | `6a1dcb34` → `3d19ad71` |

## Performance

| Measure | Result |
| --- | --- |
| Frontier, corridor and candidate evaluation | part of the candidate call (cached per World State); the planner expands at most 1,024 chunks |
| Terrain genesis + urban region | 3.6-7.5 s (Node), 7.2-9.0 s (browser) |
| Terrain-only commit | 2.0-4.9 s (genesis, re-evaluation, refused urban attempt) |
| Repeat of a withdrawn or terrain-only refusal | 0 ms |
| Urban growth without genesis | Manhattan 6.9-9.5 s, Venice 2.6-5.8 s |
| Replay | 8- to 13-event development worlds 34-62 s |
| Browser JS heap | 187 MB after the nine-event world, a genesis growth and City View |

## Captures

Seed 6202, Manhattan (-5, 2), Venice (-1, 0), the nine-event world.

| | Capture |
| --- | --- |
| A frontier states (Venice) | ![A](../../assets/screenshots/procedural-mini-world/city-03b-a-frontier-states-after.png) |
| B genesis in progress | ![B](../../assets/screenshots/procedural-mini-world/city-03b-b-genesis-in-progress-after.png) |
| C terrain committed at (-3, 0) | ![C](../../assets/screenshots/procedural-mini-world/city-03b-c-genesis-result-after.png) |
| D City View | ![D](../../assets/screenshots/procedural-mini-world/city-03b-d-genesis-city-view-after.png) |

## Exact modified files

New (untracked):
- `experiments/city-03b/`:
  - `FrontierWorld.js`;
  - `main.js`, `worker.js`, `index.html`, `studio.css` (generated from CITY-03A plus the CITY-03B layer);
  - `evidence/` (12 JSON files).
- `scripts/`:
  - `reproduce-city-03b.mjs`, `evidence-city-03b.mjs`;
  - `verify-city-03b-browser.mjs`, `verify-city-03b-production.mjs`.
- `docs/assets/screenshots/procedural-mini-world/`: four `city-03b-*.png`.
- `docs/procedural-mini-world/A-City-of-Cities/`: four `CITY-03B-*.md`.

Modified:
- `vite.config.js`: one input, `frontier`;
- `docs/procedural-mini-world/FINAL-EXPERIMENT-LOG.md` (sections 1, 5, 7);
- `docs/procedural-mini-world/NEXT_SESSION.md`.

Not modified:
- shared generators, CITY-03A and earlier pages, protected experiments and the exhibition;
- the sidebar, minimap, city cards and camera modes (only the candidate overlay draws the new states).

## Remaining limitations

- **Genesis policy:**
  - genesis follows the growing city's DNA (not influence-blended) and reuses the founding event's strong reshaping;
  - the landform classifier ignores genesis, which keeps some chunks terrain-only.
- **2D display:** terrain-only chunks show their state but no terrain imagery in World View (the 2D map draws city regions only).
- **Different event list:** the user's exact screenshot world (Venice 3 candidates / 5 blocked) is not available; the reconstruction has 4 / 2 (before) and 6 / 1 (after).
- **Carried over:** seams in negotiated areas, growth latency, the CITY-02E root cause, runtime-specific signatures, slow undo and replay.
