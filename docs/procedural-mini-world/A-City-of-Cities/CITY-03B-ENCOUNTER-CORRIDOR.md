# CITY-03B — Encounter Corridor Planning

Pending human review. Not committed, pushed, merged or deployed.

Related: [root cause](./CITY-03B-FRONTIER-ROOT-CAUSE.md) · [terrain growth repair](./CITY-03B-TERRAIN-GROWTH-REPAIR.md) · [verification](./CITY-03B-VERIFICATION.md).

## Planner

`FrontierWorld.corridor(city)`, version `CITY-03B/encounter-corridor/v1`: a bounded deterministic Dijkstra search over chunks, from the growing city's territory to any chunk adjacent to the other city's territory.

- **Window:** the bounding box of both cities plus 2 chunks, clipped to the study world; at most 1,024 expanded nodes; ties broken by chunk coordinates.
- **Costs (entering a chunk):**
  - URBAN_GROWTH_ELIGIBLE frontier chunk: 1;
  - terrain-committed chunk: 1.5;
  - TERRAIN_GENESIS_ELIGIBLE frontier chunk: 2;
  - unknown chunk: 3;
  - previously refused chunk: +6;
  - BLOCKED_WITH_REASON chunks and the other city's chunks: impassable.
- **Unknown is uniform:** unknown chunks beyond the frontier all cost the same. The planner never reads latent terrain beyond what the frontier already shows, so the future map is not exposed. Unknown territory is potentially generatable, not impassable.
- **Re-evaluated** after every committed event (it is part of the candidate evaluation, keyed by the World State hash).
- **Result:** the route (chunks with their states), its cost, the first step, whether that step is a detour (it does not reduce the distance to the other city), and the counts per state. Statuses: `route`, `already adjacent` or `no corridor inside the planning window`.
- **No promises:** the planner neither builds roads nor promises an encounter or a fusion. Every step is still a real growth event with the real validators.

## Single source of the preferred chunk and its label

`candidates(city)` ranks:
1. the first step of the corridor;
2. chunks that were not refused before;
3. URBAN_GROWTH_ELIGIBLE before terrain-committed before TERRAIN_GENESIS_ELIGIBLE;
4. buildable share;
5. coordinates.

The preferred chunk's label is produced from the **same** corridor result (`preferredLabel`) and drawn as is by the page:

| Case | Label |
| --- | --- |
| a route exists | "preferred → origin-2 · corridor of 3 chunk(s)" (with "detour: no shorter growable step" when the first step does not reduce the distance) |
| the territories already touch | "preferred · cities already adjacent (no encounter target)" |
| no route | "preferred · no corridor inside the planning window" |

Before the repair, the CITY-02C label was computed separately from the target ("preferred → origin-1" even when the ranking had fallen back to the most buildable chunk). Node `ranking-label` and browser `ranking-label` check that the preferred chunk is the first corridor step and that its label is the planner's.

## A development path toward the other city

From the founded world (Seed 6202; Manhattan (-5, 2), Venice (-1, 0)), each event grows the preferred chunk (`evidence-city-03b.mjs`, path "both"):

| Event | City | Chunk | Corridor before the event | Free chunks between territories | Time | World hash |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | Manhattan | (-4, 2) | 5 chunks: (-4, 2) eligible, then 4 unknown | 3 → 2 | 9.5 s | `49f7d653` |
| 6 | Venice | (-1, 1) | 4 chunks | 2 → 2 | 3.3 s | `403e1611` |
| 7 | Manhattan | (-3, 2) | 3 chunks | 2 → 1 | 8.8 s | `96ff5128` |
| 8 | Venice | (-2, 1) | 2 chunks | 1 → 0 (adjacent) | 4.4 s | `2dd7136a` |
| 9 | Manhattan | (-2, 2) | 1 chunk | 0 | 9.2 s | `1c501c23` |

Later in the same path, Manhattan (-1, 2) is refused by the network validator ("no parent road joined a child road"). That refusal is recorded; the chunk becomes BLOCKED_WITH_REASON for unchanged neighbours, and growth continues elsewhere.

The Venice-led path (only Venice grows) closes the gap from 3 to 0 in four events ((-1, 1), (-2, 1), (-3, 1), (-4, 1)); its final hash is `6a1dcb34`.

Both paths replay exactly (Node `undo-replay`). Every region of both worlds is valid: 0 invalid buildings, 0 crossings, 0 parcels without frontage, and no duplicate building owners among 13,212 and 7,540 buildings.

## DNA influence along the corridor

Every candidate and every genesis event carries the absolute and relative influence of both origins at its chunk (CITY-03A field: 1 - smoothstep(1,024 m, 4,096 m)). Committed regions keep the CITY-03A policy snapshot (`growthContext.hybrid` where both DNAs reach 0.05).

Making the cities adjacent is not DNA fusion. The negotiated regions and their limits are those of [CITY-03A](./CITY-03A-HYBRID-MORPHOLOGY.md).
