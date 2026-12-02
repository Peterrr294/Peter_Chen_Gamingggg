# CITY-02D — Origin-First Terrain

Status: **D1 passes.** Pending human review. Related: [DNA influence field](./CITY-02D-DNA-INFLUENCE-FIELD.md) · [rule negotiation](./CITY-02D-RULE-NEGOTIATION.md) · [morphology comparison](./CITY-02D-MORPHOLOGY-COMPARISON.md) · [verification](./CITY-02D-VERIFICATION.md).

Preview: <http://127.0.0.1:4470/experiments/city-02d/index.html>.

## Phase 0: why origins were rejected

| Question | Finding (CITY-02C) |
|---|---|
| Why an origin was rejected for terrain | `OriginWorld.validateCell` probed the latent cell. It refused when the anchor was in water, the chunk was under 25 % buildable, fewer than 2 neighbours were buildable, or Venice had no waterfront. |
| Where terrain came from | The World Seed's continuous terrain function (`p00b-road-front/environment.js`), sampled by `terrainOf` on each chunk's 4 m grid when the chunk is generated. No city ever influenced it. |
| Where the DNA field was sampled | At the chunk centre for single-DNA regions (`localDNA` weights in the PLAY-01B adapter). Per edge midpoint, parcel and building only inside PLAY-01E transition regions. |
| Where one DNA replaced several | The growing city's whole chunk took its DNA. Cells where the other DNA dominated were refused ("cross-DNA … not integrated"). Negotiation was off in CITY-02B/02C. |
| Why mixed areas switched hard | The field was a normalised Gaussian (CITY-02C), so the mix jumped from about 0 to about 1 within a narrow band. With negotiation off, each chunk was entirely one DNA. |
| Baselines | PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4`, CITY-02C `ebeab1d2`. All are reproduced unchanged. |

## A1. Placement without terrain

`GenesisOriginWorld.validateCell` (`experiments/city-02d/GenesisOriginWorld.js`) checks only:
- the world-grid bounds;
- the origin limit;
- spacing (the CITY-02C rules: 5 × 5 exclusion and 4,096 m / 3,072 m);
- whether the chunk already holds committed geometry.

It never reads latent terrain; it reports `terrainChecked: false`. The page previews with the same function, now a 3–6 ms worker round trip.

Exact grid snapping, the 5 × 5 visualisation and moving unfounded origins are kept from CITY-02C.

| Test (Seed 6202) | Latent condition | Planted |
|---|---|---|
| Low land, chunk (0, 1) | anchor 4.8 m, 0 % water, 2.8° | yes, both DNAs |
| Deep water, chunk (−8, −4) | 68 % water, anchor in the lake at −7.8 m | yes, both DNAs |
| Steep, chunk (−1, −1) | mean slope 12.6°, anchor inside a mountain river at 75.8 m | yes, both DNAs |
| Spacing (0, −2) from Manhattan | — | refused: "Inside the 5 x 5 exclusion of origin-1" |
| Spacing (0, −3) | — | refused: "3,072 m … 4,096 m required for a different DNA" |
| Venice at (−4, −4) | latent anchor in water | valid, after a move from (−2, −4) |

## A2. Terrain states

| State | Meaning here |
|---|---|
| UNGENERATED | No committed chunk. Only latent terrain, possibly already conditioned by an uncommitted event footprint. It is never an obstacle and never drawn. |
| GENERATED | A committed chunk, with provenance `latent` or `genesis:<event id>` (see `terrainState()`) |
| MODIFIED | A committed chunk changed by a later terrain event. Never produced: every event is forbidden to change committed terrain (see A4). Explicit regeneration is not implemented. |

The map stays the CITY-02C grid world: rectangular generated chunks and an unknown background, with no island silhouettes and no preview.

## A3. City-conditioned terrain (`experiments/city-02d/terrain.js`, `CITY-02D/origin-terrain/v1`)

Founding commits a terrain event **before** the city's network is generated. The same function serves both DNAs:

- **Inputs:** the World Seed, the origin chunk, the DNA, the chunks committed at that moment, the event ordinal and the policy version. Each event has a stable id.
- **Mask:**
  - 1 over the origin chunk and 100 m beyond it, falling smoothly to 0 at 480 m beyond it;
  - square and grid-aligned, never a disc;
  - multiplied by a taper that is exactly 0 inside every chunk committed before the event, reaching 1 at 160 m from it.
- **Elevation:** `lerp(latent, max(P, P + 0.3·(latent − P)), m)`, where P is the latent elevation at the anchor (at least 1.5 m). Low land is raised to the plateau, and high land keeps its altitude but is flattened by 70 %.
- **Water:**
  - `latent phi + dryM·m < 0` (phi < 0 ⇔ water, the latent water field);
  - `dryM` is computed per event: the smallest lift (≥ 3–4 m) that leaves the DNA's land target and the anchor dry (Manhattan 80 %, Venice 70 %);
  - the deepest water stays water.
- **Venice adds canals:** a deterministic pattern keyed by the World Seed and chunk. Its width is chosen per event so that canals cover 14 % of the core. Every Venice core therefore gets a water organisation; this is never a solid fill.
- **Validation after the event:**
  - the anchor is dry;
  - the chunk is at least 25 % buildable;
  - Venice has usable waterfront.

  Otherwise the event is rolled back with the reason, for example "Terrain genesis could not create valid urban land: …". Then the existing pipeline generates the city: G02A/canonical grid, roads, blocks, parcels, buildings and GROWTH-02B morphology.

| Case | DNA | Land, latent → generated | Water after | Slope, latent → after | dryM | Result |
|---|---|---|---|---|---|---|
| Low | Manhattan | 100 % → 100 % | 0 % | 2.8° → 0.7° | 4 | 148 streets, 1,815 buildings |
| Low | Venice | 100 % → 86 % | 12.4 % (6 canals) | 2.8° → 0.7° | 3 | 90 streets, 704 buildings |
| Deep water | Manhattan | 31 % → 84 % | 15.9 % (lake kept) | 2.9° → 0.3° | 8.04 | 149 streets, 1,467 buildings |
| Deep water | Venice | 31 % → 71 % | 28.9 % (11 canals) | 2.9° → 0.3° | 8.04 | 110 streets, 832 buildings |
| Steep | Manhattan | 94 % → 99 % | 1.2 % | 12.6° → 3.3° | 26.95 (anchor in a river) | 194 streets, 1,618 buildings |
| Steep | Venice | 94 % → 85 % | 14.5 % (13 canals) | 12.6° → 3.3° | 26.95 | 137 streets, 819 buildings |

All six cities have 0 unresolved crossings, every building is valid (containment, shoreline, self-intersection, height), and every parcel fronts a street.

![Venice founded where the latent anchor was water](../../assets/screenshots/procedural-mini-world/city-02d-venice-genesis-after.png)

![Manhattan founded: flattened core, canonical grid](../../assets/screenshots/procedural-mini-world/city-02d-manhattan-genesis-after.png)

![Placement on a latent water anchor previews as valid](../../assets/screenshots/procedural-mini-world/city-02d-placement-latent-water.png)

## A4. Continuity and protection

- **Exact edges:** shared-edge samples between generated chunks are identical on all six tested edges (height difference 0, no water mismatch). Terrain is one continuous function of the World Seed and the event list.
- **No artificial steps:** the steepest 4 m gradient around Venice's footprint is 0.787 after genesis, against 0.801 for the latent terrain.
- **Committed terrain is a hard constraint:**
  - Directly: an event whose footprint contains a committed chunk changed 0 of that chunk's 16,641 samples (8 m), while it changed 4,096 samples of its own origin chunk.
  - In play: founding Venice beside four committed Manhattan chunks left every committed terrain sample and every geometry signature unchanged.
- **Overlaps:** overlapping events in uncommitted space combine deterministically, in event order.

## A5. Event integrity

The terrain event is part of the `found` history event: id, ordinal, DNA, chunk, `dryM`, canal width, and the committed chunks at that moment. It is atomic: on any failure the terrain returns to its previous state.

- **Replay:** reproduces terrain and world exactly.
- **Undo:** undoing a founding removes its terrain event; the terrain key returns to the previous value.

No animation stands in for the change. The generated chunk appears through the existing GROWTH-02A construction playback of the committed geometry.
