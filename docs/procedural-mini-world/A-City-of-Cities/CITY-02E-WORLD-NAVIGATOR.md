# CITY-02E — World Navigator (Minimap and Camera)

Pending human review. Not committed, pushed, merged or deployed.

Related: [card library](./CITY-02E-CITY-CARD-LIBRARY.md) · [ghost placement](./CITY-02E-GHOST-PLACEMENT.md) · [crash repair](./CITY-02E-ENCOUNTER-CRASH-REPAIR.md) · [UX and regression](./CITY-02E-UX-AND-REGRESSION.md).

## Finite study world

- **Definition:** `STUDY_WORLD` in `experiments/city-02e/StudioWorld.js`, version `CITY-02E/study-world/v1`.
- **Extent:** growth chunks gx -10 to 5 and gy -8 to 7: 16 x 16 chunks of 1,024 m = 16.384 km square. It includes the CITY-02D reference chunks and the reported crash world (Manhattan (-5, 2), Venice (0, -1)).
- **Rule:** origins must lie inside the study world (PLACE_ORIGIN refuses cells outside it). Chunks that have not been generated stay unknown: the minimap shows occupancy only, never latent terrain.

## Minimap (upper right)

- **Size:** 192 x 192 px (128 px under 760 px width), north-up, the same world coordinates as the map.
- **Content:**
  - the 16 x 16 chunk grid; unknown chunks plain;
  - generated chunks filled by DNA (Manhattan blue, Venice teal); negotiated (hybrid) regions outlined;
  - growth candidates as dashed squares (the preferred one stronger);
  - origins as dots (hollow when planted, filled when founded);
  - the camera viewport as a dark rectangle.
- **Click to pan:** a click (or touch) centres the main camera on that world point at the current zoom.
- **Redraw:** only when the view, the world hash, the selected city, origins or candidates change.
- **Readouts (below it):** "16 x 16 chunks · 16.384 km · generated N/256 · origins N/4 · 2 DNA types".
- **Capacity:**
  - 4 origins and 2 DNA types are the supported limits (one founded city per DNA);
  - 8 origins is recorded in `CAPACITY.designCapacityOrigins` as a design investigation only and is not offered in the UI.

## Compass

The CITY-02D compass was drawn in the upper-right corner. It now sits left of the minimap (`view.w - 252`); the browser check verifies there is no overlap.

## Camera focus

- **After a founding:** the camera flies (450 ms, ease-out) to the founded chunk.
- **After a card drop:** the camera flies to the new origin.
- **World overview button:** fits the whole study world.
- **Disabled during drags:** flights never start while a card or an origin is being dragged.

## Verification

Browser check `minimap`:
- world -> minimap -> world mapping error below 1 m;
- a click on an origin's dot centres the camera on it (within one chunk);
- the readouts report the generated chunks and "origins 2/4".

Check `layout` verifies the compass and minimap positions and the empty-world readouts. See [UX and regression](./CITY-02E-UX-AND-REGRESSION.md).
