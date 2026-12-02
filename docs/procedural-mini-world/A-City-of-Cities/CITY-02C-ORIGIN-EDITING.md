# CITY-02C — Moving City Origins

Status: implemented and verified; pending human review. Related: [chunk grid](./CITY-02C-CHUNK-GRID.md) · [interaction verification](./CITY-02C-INTERACTION-VERIFICATION.md).

## Model (`experiments/city-02c/OriginWorld.js`, `CITY-02C/origin-world/v1`)

`OriginWorld` extends the CITY-02B `GridWorld`; CITY-02B itself is unchanged. City Origins are records:
- a stable id (`origin-n`);
- a DNA;
- a chunk `{ gx, gy }` and its anchor;
- a policy version;
- event ids;
- a state.

The history gains a `move` event:

| Event | Effect |
|---|---|
| `plant { dna, gx, gy }` | A new PLANTED origin in that chunk, if the chunk is valid |
| `move { originId, gx, gy }` | Atomic relocation of a PLANTED origin: same id and DNA, new chunk and anchor |
| `found { originId }` | Its founding region is generated; from now on it is never translated |
| `grow`, `play` | As in CITY-02B |

Undo re-executes the history without the last event, so undoing a move returns the origin to its previous chunk exactly. Replay reproduces every move.

## B1–B2. Dragging a planted origin

1. **Press** a planted marker: it is selected for relocation, and its original position stays drawn faintly.
2. **Drag:** the destination snaps to the chunk under the pointer. The page shows:
   - a translucent destination cell;
   - its 5 × 5 footprint;
   - the forbidden chunks of every *other* origin, excluding the one being moved.

   Validity comes from the same spacing function as the commit, plus a cached worker terrain check per chunk.
3. **Release on a valid chunk:** one `move` event. Release on the same chunk, or **Esc**, cancels with no event.
4. **Release on an invalid chunk:** the worker refuses. Nothing is mutated (the world hash is unchanged), the origin stays where it was, and the refused chunk is shown with its reason.

While dragging, nothing is generated: no scene rebuild, no RNG use. Preview draw is p50 0.4 ms, p95 0.5 ms; terrain validation of a new chunk takes p50 578 ms in the worker and is cached afterwards.

![B · planted Venice origin selected for relocation](../../assets/screenshots/procedural-mini-world/city-02c-b-relocate-select.png)

![C · snapped destination (2, 0)](../../assets/screenshots/procedural-mini-world/city-02c-c-snapped-destination.png)

Coordinates from the browser session:
1. Venice planted at chunk (3, 1), anchor (3,072, 1,024).
2. Dragged to (2, 0), anchor (2,048, 0).
3. A drag toward (2, 1) cancelled with Esc: no event.
4. A drop at (0, 0) refused: inside origin-1's 5 × 5 exclusion. The origin stayed at (2, 0) and the hash was unchanged.

The Node evidence also moves one origin (3, 1) → (2, 1) → (2, 0) → (3, 1) → (2, 0), keeping its id and DNA throughout.

## B3. Founded cities are protected

- **No move:** a `move` of a founded origin is refused: "…is founded: its committed roads, parcels and buildings are not translated. Branch to a new plan to move it." The world hash is unchanged.
- **No drag:** pressing a founded marker selects the city and never starts a drag.
- **Branch plan** (an explicit workflow): the current world is kept as a preserved version, included in Export. A new plan starts with the same origins in the same chunks, all PLANTED and movable. The founded world is never shifted or rewritten.
- **States in the UI:** PLANTED origins have dashed hollow markers labelled "planted · drag to move". Founded origins have filled markers labelled with their development state. The panel prints the state in capitals.

**Same DNA:** a second origin of the same DNA can be planted, moved and used as a growth target. Founding it is refused explicitly ("the engine keys a city by its DNA id"), and it stays PLANTED.
