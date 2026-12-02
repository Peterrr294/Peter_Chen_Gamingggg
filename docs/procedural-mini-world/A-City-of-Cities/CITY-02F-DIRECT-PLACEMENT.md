# CITY-02F — Direct City Placement (One-Step Confirmation)

Pending human review. Not committed, pushed, merged or deployed.

Related: [camera modes](./CITY-02F-CAMERA-MODES.md) · [interaction verification](./CITY-02F-INTERACTION-VERIFICATION.md).

## The interaction

1. Drag a city card (Manhattan or Venice) onto the World View map.
2. The translucent ghost snaps to the 1,024 m growth-chunk grid. It is approximate at once and "verified" once the worker preview of the real founding arrives (CITY-02E).
3. Release the card. The origin is planted, and its ghost **stays on the map and stays editable**: drag anywhere inside its chunk to move it.
4. **Double-click the ghost.** The founding starts immediately; there is no Found or Generate button.
5. The founding runs in the world worker: terrain event, then roads, blocks, parcels and buildings.
6. The committed region plays the existing construction stages in World View. At the 3D-extrusion stage the camera moves to City View, where the buildings rise in 3D.

Recording of one drag-to-double-click founding: [city-02f-double-click-founding.webm](../../assets/screenshots/procedural-mini-world/city-02f-double-click-founding.webm).
- 20.7 s, 1,779 frames, 5.0 MB.
- Recorded with the DevTools screencast and encoded to WebM by the browser's own MediaRecorder at the original frame timing; no ffmpeg was installed.

| Ghost placed | Founding in progress |
| --- | --- |
| ![A ghost placed](../../assets/screenshots/procedural-mini-world/city-02f-a-ghost-placed-after.png) | ![B generating](../../assets/screenshots/procedural-mini-world/city-02f-b-generating-after.png) |

## Founding states

Each origin carries one explicit state (`__city02f.phases`, transition log `phaseLog`):

| State | Meaning | Shown as |
| --- | --- | --- |
| DRAGGING | the card is in hand (no origin exists yet) | card ghost following the pointer |
| PREVIEWING | planted, unfounded, editable | persistent ghost, "double-click to found · drag to move" |
| CONFIRMING | the double-click was accepted once | animated outline, "confirmed · waiting for the world" |
| GENERATING | the founding event runs in the world worker | animated outline, "founding · terrain event and city generation…" |
| ESTABLISHED | committed | the city; construction stages, then City View |

- **Cancellation:** Escape or a drop outside the map ends a card drag without an origin.
- **Failed founding:** the origin returns from GENERATING to PREVIEWING with the reason.
- **Undo of a founding:** the origin returns from ESTABLISHED to PREVIEWING.

## Rules that keep one double-click = one founding

- **Ownership of the ghost chunk:** while an origin is unfounded, its whole chunk belongs to the ghost. A press there starts a ghost move (nothing happens if the pointer does not move). It never grows a candidate, never starts Touch or Pull, and never plants a second origin. In Grow mode, a press on a candidate chunk would otherwise grow it immediately.
- **The ghost must pre-exist the gesture:** a double-click confirms only when both of its presses landed on that ghost. A double-click on empty ground in Plant mode may plant on its first click (the click alternative to dragging a card) but never founds the origin it has just created. The first browser run found this hole: it planted and founded in one double-click.
- **Duplicates ignored:** a double-click during CONFIRMING or GENERATING is counted and ignored (`duplicateConfirmations`).
- **No zoom:** double-click has no camera meaning in any view; the 3D view swallows it.
- **No other trigger:** the World View has no double-click zoom; a double-click on an empty chunk in Grow mode changes nothing.
- **Pending preview:** if the authoritative preview is still pending, the double-click is accepted once and the founding continues asynchronously; an action already in flight (for example the move) finishes first, and no second confirmation is asked.
- **Refused preview:** if the cached preview says the founding would be refused, the double-click does not start a founding and the reason is shown.
- **Camera during drags:** the camera never moves during a card drag or a ghost move (mode keys are refused, and no automatic City View starts).

## Reuse of the cached preview

The verified ghost is the authoritative founding preview for exactly the current context (World Seed, committed terrain events, committed chunks, DNA, chunk; see CITY-02E). On confirmation it is used as the immediate feedback.

**The founding itself is still computed by the world worker; the preview geometry is not inserted into the World State.** Inserting it would need a transfer of full generator layers between workers and a session API to adopt them, which is outside this milestone.

After the founding, the page compares the committed signatures with the ghost's. They were identical for every founding in the browser run (`previewMatches: true`), so what the user confirmed is what was built.

## Rollback after a failed founding

**Finding:**
- A founding that fails after its core chunk was generated is refused ("City generation failed on the new terrain"), but the inherited CITY-02D rollback restores only the terrain.
- The generated chunk, its city registration and its layers stay in the session, so the world hash changes although no event was recorded.
- This was found with a fault injected after core-chunk generation (`residueBeforeRestore: true`).

**Fix (CITY-02F only):**
- `FoundingWorld.found()` takes the growth-session snapshot before the founding and restores it on any refusal, together with the terrain environment and the candidate caches.
- Node: hash, history, chunk count, cities, terrain key and terrain events are identical before and after the failure; the origin stays planted; a second confirmation founds it with exactly the hash of a world that never failed.
- Browser: same result, the ghost returns to PREVIEWING, and the next double-click founds Venice once.

![F rollback](../../assets/screenshots/procedural-mini-world/city-02f-f-rollback-debug.png)

The fault hook (`armFoundingFault`, worker request `injectFoundFault`) is labelled, off unless armed, and only applies to a founding that already has a session (a second founding).

## Undo and replay

Events are unchanged (plant, move, found), so undo and replay are exact:
- Undo of the Venice founding returns the previous hash and the ghost to PREVIEWING.
- The exported browser history replays in Node to the identical hash (`30c3567f`).

## Timing (browser, Chrome on the GPU)

| Measure | Manhattan | Venice (second founding) |
| --- | --- | --- |
| Double-click to visible acknowledgement (first frame in CONFIRMING) | 4 ms | 7 ms |
| Double-click to committed result | 9.9 s | 6.0 s |
| Of which world-worker computation | 9.8 s | 5.9 s |
| Double-click to first genuine construction frame | 9.9 s | 6.0 s |

The construction stages after that frame (4.4 s in World View, then a 1.8 s 3D reveal) are animation of committed geometry, not generator computation. In Node, the same foundings take 6.3 s and 2.8 s.
