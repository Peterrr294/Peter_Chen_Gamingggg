# CITY-02B — Grid World Presentation

Status: implemented and verified; pending human review. Related: [Manhattan orientation](./CITY-02B-MANHATTAN-ORIENTATION.md) · [seed spacing](./CITY-02B-SEED-SPACING.md) · [guided growth](./CITY-02B-GUIDED-GROWTH.md) · [verification](./CITY-02B-VERIFICATION.md).

Preview: <http://127.0.0.1:4470/experiments/city-02b/index.html> (`?debug=cells` shows technical cell outlines and frontier cells).

## Phase 0 findings

| Question | Finding |
|---|---|
| Why CITY-02A looked like islands | The Terrain Genesis terrain *was* literal islands: land only inside emergence discs on an ocean seabed. The 16 m overview map showed the whole extent, and loaded cells already rendered as full rectangles. |
| What already existed | PLAY-01E rectangular coverage (no masks), graticule, compass, scale bar and Easting/Northing readout; CITY-01/02A origin markers; GROWTH-02A construction playback; Touch / Pull; history-based undo and replay. |
| Baselines kept | PLAY-01E initial hash `aa1a5d19`; CITY-01 world A `6b657cc9`; CITY-02A world `d584373f`. All are reproduced unchanged (see [verification](./CITY-02B-VERIFICATION.md)). |

## A1. No island presentation

CITY-02B is a separate experiment (`experiments/city-02b/`); CITY-02A is unchanged.

- **Terrain:** CITY-02B uses the shared continuous terrain of the World Seed — the same function every growing-world experiment reads. Terrain Genesis is not used. No terrain was modified to remove the island look; the island terrain model is simply not this world's terrain.
- **Generated cells:** every generated cell draws its complete rectangular terrain, water and fabric (PLAY-01E renderer). There is no alpha cutout, halo or blurred edge, and undeveloped land and real rivers stay visible inside the cell.
- **Buildings:** they fill only their parcels.
- **Verified:** pixels 12 m inside every cell corner are terrain or fabric. Pixels just outside every free edge are exactly the background colour.

![A · before: CITY-02A island world (same camera)](../../assets/screenshots/procedural-mini-world/city-02b-a-island-before.png)

![B · after: complete rectangular cells on the grid world (same camera)](../../assets/screenshots/procedural-mini-world/city-02b-b-grid-after.png)

## A2. Unexplored space stays unknown

- **No preview:** no terrain is computed or drawn for ungenerated territory: no overview map and no future roads.
- **Unknown look:** the unknown world is the quiet cartographic background (`rgb(208,212,216)`) with the coordinate grid. Before any growth, under 3 % of sampled pixels differ from it (grid lines and labels).
- **Placement feedback** probes terrain in the worker and returns only a verdict and a reason (for example "too little buildable land", "in water"). It never returns a shape.
- **Reveal:** a cell appears only when it is generated. This is a reveal of authoritative terrain, not a terrain change, and it is described as such.

![Initial unknown world](../../assets/screenshots/procedural-mini-world/city-02b-unknown-before.png)

## A3. Cartographic interface

| Element | Behaviour |
|---|---|
| Orientation | The compass is fixed to world axes: the camera never rotates, north = −z, east = +x |
| Coordinates | Cursor readout in projected metres. Verified: the world point (−1,000, 600) reads `E -1,000 m · N -600 m` |
| Scale | Metric scale bar of 80–200 px at every zoom |
| Seed and origins | World Seed in the header and map label; origin labels show DNA and development state |
| Grid | A world-anchored graticule, stable under camera movement, at metric steps that are never 1,024 m, so it never traces cell seams |
| Debug | Cell outlines and frontier cells appear only with `?debug=cells` |

No new permanent panel was added: the existing compact side panel lists origins, candidates and the last events.

![C · compass, scale bar, coordinates and two origins](../../assets/screenshots/procedural-mini-world/city-02b-c-map-after.png)
