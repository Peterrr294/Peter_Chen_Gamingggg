# CITY-02E — City Card Library

Pending human review. Not committed, pushed, merged or deployed.

Related: [crash repair](./CITY-02E-ENCOUNTER-CRASH-REPAIR.md) · [ghost placement](./CITY-02E-GHOST-PLACEMENT.md) · [world navigator](./CITY-02E-WORLD-NAVIGATOR.md) · [UX and regression](./CITY-02E-UX-AND-REGRESSION.md).

## What it is

The sidebar's "City library" replaces the radio buttons of CITY-02D. Each card is one supported Urban DNA. A card is a way to choose and place a DNA; it is not a city identity and not a promise of a layout.

| Card | Descriptor | Engine DNA | Status |
| --- | --- | --- | --- |
| Manhattan | Orthogonal Grid DNA | `manhattanGrid` | available |
| Venice | Canal & Fine-Grained Fabric DNA | `veniceWaterNetwork` | available |

## Data-driven registry

- **File:** `experiments/city-02e/dna-examples.json`, version `CITY-02E/dna-registry/v1`.
- **Fields per card:** `dna`, `name`, `descriptor`, `status`, `reference` (World Seed and chunk), and `example` (six geometry signatures, counts and simplified geometry).
- **Builder:** `scripts/build-city-02e-dna-examples.mjs`. It runs the authoritative founding preview (the same code path as a real founding) on an empty Seed 6202 world:
  - Manhattan at chunk (-4, 0): 144 streets, 1,703 buildings;
  - Venice at chunk (-4, -4): 81 streets, 16 canals, 765 buildings.
- **Adding a DNA:** add one registry entry and rerun the builder. The page renders whatever the registry contains; no card is hard-coded in the page.

## Thumbnails

Each thumbnail is drawn at 96 px from the card's real example geometry: water cells, street centrelines and building footprints shaded by height. It is not an icon or a hand-drawn picture. The browser check measures more than 20 distinct colours per thumbnail.

## Interaction

- **Drag to place:** press on a card, drag over the map, and release over a chunk. The card's DNA is planted at that chunk through the same `plant` action and validation as a click.
- **Click alternative:** click a card to select its DNA, then click a chunk (keyboard and touch friendly; pointer capture is used for the drag).
- **Cancel:** Escape, releasing over the sidebar or minimap, or releasing outside the map. Nothing is planted.
- **Mode:** pressing a card switches to Plant mode. Grow mode never plants.

## Limits

- Two DNAs only; at most one founded city per DNA (CITY-02C rule, unchanged).
- The example is a representative real founding at its reference chunk. The ghost placed elsewhere uses it only until the authoritative preview for that chunk arrives (see [ghost placement](./CITY-02E-GHOST-PLACEMENT.md)).
