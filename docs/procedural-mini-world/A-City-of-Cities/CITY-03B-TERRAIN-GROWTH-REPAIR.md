# CITY-03B — Terrain and Urban Growth Repair

Pending human review. Not committed, pushed, merged or deployed.

Related: [root cause](./CITY-03B-FRONTIER-ROOT-CAUSE.md) · [encounter corridor](./CITY-03B-ENCOUNTER-CORRIDOR.md) · [verification](./CITY-03B-VERIFICATION.md).

## Eligibility states

`FrontierWorld` (`experiments/city-03b/FrontierWorld.js`, extending the CITY-03A world) gives every free 4-neighbour chunk of a city exactly one state:

| State | Meaning | Source |
| --- | --- | --- |
| UNKNOWN | not adjacent to the city: not a frontier chunk (no remote growth) | world |
| TERRAIN_GENESIS_ELIGIBLE | adjacent, inside the study world, and refused before generation only because of its latent terrain or a missing road entry over it | world |
| TERRAIN_GENERATING | transient: the worker is running the genesis event for this chunk | page (status and the pending chunk) |
| TERRAIN_COMMITTED | its terrain was committed by an earlier terrain-only event; urban growth is attempted on that terrain | world |
| URBAN_GROWTH_ELIGIBLE | adjacent and accepted by the unchanged pre-generation evaluation on its current terrain | world |
| URBANIZING | transient: the worker is generating and validating the city region | page |
| URBANIZED | a committed city chunk | world |
| BLOCKED_WITH_REASON | occupied by another city, outside the study world, withdrawn after repeated refusals, or genesis already refused on unchanged terrain; always with its reason | world |

The **complete frontier** is listed (`candidates().frontier` and `list`). The CITY-02C cap of four eligible chunks no longer hides valid chunks: Manhattan (-5, 1) is listed and grows (9.1 s).

## Growth with terrain genesis

For a chunk in TERRAIN_GENESIS_ELIGIBLE, `grow` runs one atomic sequence:

1. **Bounds and adjacency:** the chunk must be on the city's frontier.
2. **DNA influence:** the absolute and relative influence of both origins at the chunk is sampled and recorded with the event.
3. **Genesis:** the approved CITY-02D origin-first terrain event (`terrainEvent`: square mask, 70 % flatten, adaptive dry lift, Venice canals, 160 m taper around committed chunks) is built for the growing city's DNA at this chunk (policy `CITY-03B/growth-genesis/v1`).
4. **Continuity:** every committed chunk near the event footprint must keep its terrain signature. City chunks and terrain-only chunks are both protected; otherwise the genesis is refused and nothing changes.
5. **Usable land:** at least 25 % buildable after genesis; otherwise refused and remembered for that terrain state (no retry loop).
6. **Urban growth:** the unchanged evaluation and the real generators and validators run on the new terrain (network, blocks, parcels, buildings, network integrity, seams). For a mixed region, the CITY-03A per-position negotiation applies.
7. **Commit:**
   - if urban growth is legal, terrain and city region commit together as one event;
   - if the terrain is valid but no legal road network exists yet, the terrain commits alone (TERRAIN_COMMITTED), with the genesis event, its DNA provenance and the urban refusal recorded;
   - if genesis itself is invalid, the World State is unchanged.

Nothing is relaxed:
- road connectivity is never invented;
- the network, block, parcel and building validators are unchanged;
- a chunk that is not adjacent is never grown;
- chunks that already passed the latent-terrain evaluation grow exactly as before, without genesis.

Events stay plain `grow` actions; the genesis decision is deterministic from the world state, so undo and replay are exact. Terrain-only chunks change the state hash and are protected from later genesis and founding events.

## Results

Same nine-event world as the [root cause](./CITY-03B-FRONTIER-ROOT-CAUSE.md#reproduction) (`frontier-audit-03b.json`):

| Chunk | Before (CITY-03A) | After (CITY-03B) |
| --- | --- | --- |
| Venice (-3, 0) | rejected before generation: water required (0.8 %); generation never attempted | TERRAIN_GENESIS_ELIGIBLE → genesis (dry lift 3 m, canals) → the real network validator refuses the streets ("water already separates them from your city in c_-2_0") → **terrain committed alone** (4.9 s, hash `e49ec5f4`, identical in Node and Chrome). In the Venice-led development world the same chunk becomes a full genesis + urban region (5.7-7.5 s). |
| Venice (-1, -1) | rejected before generation: slope barrier 12.18 deg | TERRAIN_GENESIS_ELIGIBLE → genesis → urban region committed (4.1-4.9 s) |
| Manhattan (-5, 1) | eligible but hidden by the four-candidate cap | URBAN_GROWTH_ELIGIBLE, listed, committed (9.1 s) |
| Manhattan (-1, 2) | refused after generation: no parent road | still refused after generation (genuine) |
| Venice (-3, 1) | refused after generation: water separates | still refused after generation (genuine) |
| Venice frontier | 4 listed, 2 blocked | 6 listed (2 genesis-first), 1 blocked (occupied by Manhattan) |

Bounded genesis search (`genesis-search.json`): 10 genesis-eligible chunks of two development worlds, each attempted on its own replay.

| Outcome | Chunks | Before genesis | After genesis (water / buildable / slope) |
| --- | --- | --- | --- |
| terrain genesis + urban region | (-1, -1) twice | slope barrier 12.18 deg | 20 % / 70 % / 4.8 deg |
| terrain genesis + urban region | (-3, 0) twice, (0, 1) | water required 0.8-0.9 % | 11-13 % / 87-88 % / 0.9-1.1 deg |
| terrain genesis + urban region | (-4, 2), (-3, 2), (-1, 2) | 02.6 DNA conflict: no water | 11-13 % / 85-88 % / 1.1-2.1 deg |
| **terrain only** | (-5, 0), (-2, 2) | terrain type mountain incompatible | 14-15 % / 85-86 % / 1.3-1.9 deg; urban still refused: "terrain type mountain incompatible" |

**Terrain-only chunks:**
- The landform class of these chunks stays "mountain" after genesis (the classifier reads regional relief that one event does not change), so Venice urban growth stays refused there.
- The terrain commits with its provenance; the next attempt is urban growth on the committed terrain, with no second genesis (Node `terrain-only`).

All genesis and terrain-only events record:
- the event id and ordinal;
- the DNA, dry lift and canal width;
- the absolute and relative influence of both origins.

Example: Venice (-3, 0), Manhattan 0.34 and Venice 0.74.

## Limits

- **Genesis follows the growing city's DNA:**
  - Venice genesis beside the Manhattan core ((-4, 2): Manhattan 1.00, Venice 0.05) adds canals there;
  - the influence is recorded and the urban layer is negotiated per position, but the terrain event itself is not influence-blended.
- **Heavy reshaping:** genesis reuses the founding event, so it reshapes terrain strongly (70 % flatten; dry lift up to 31 m where the latent water field is deep). A gentler growth-specific event would need an approved policy.
- **Landform class:** the classifier ignores genesis, which keeps some chunks terrain-only.
- **No DNA fusion claimed:** this repair makes growth toward an encounter possible; it does not complete DNA fusion.
