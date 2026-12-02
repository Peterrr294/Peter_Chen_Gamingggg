# CITY-02E — Ghost Placement

Pending human review. Not committed, pushed, merged or deployed.

Related: [card library](./CITY-02E-CITY-CARD-LIBRARY.md) · [crash repair](./CITY-02E-ENCOUNTER-CRASH-REPAIR.md) · [world navigator](./CITY-02E-WORLD-NAVIGATOR.md) · [UX and regression](./CITY-02E-UX-AND-REGRESSION.md).

## Two-stage ghost

While a card (or an unfounded origin) is held over a chunk, a semi-transparent ghost (48 % opacity) shows the city that founding there would create.

| Stage | Source | Label on the map | Shown |
| --- | --- | --- | --- |
| Approximate | the card's real example geometry (registry) | "approximate preview (representative example)" | immediately, every frame |
| Authoritative | `previewFoundation()` in a dedicated preview worker | "verified preview · N streets · N buildings" | once the snapped chunk has been stable for 280 ms and the worker answered |
| Refused | the same preview, when the founding itself would refuse | "preview refused: reason" | red tint |

The approximate ghost is labelled as an example; it is never presented as the result. Only the verified ghost claims to be the founding.

## The authoritative preview is the founding

`experiments/city-02e/preview.js` repeats exactly what `GenesisOriginWorld.found()` does, on scratch objects, without touching the World State:

1. build the versioned terrain event for the origin (adaptive dry lift, Venice canals, taper around committed chunks);
2. compose it with the committed terrain events;
3. probe validation (anchor dry, at least 25 % buildable land, Venice waterfront);
4. generate the core chunk with the same policies and opt-in hooks (continuous terrain, canonical grid, G02A).

**Preview context** = World Seed + committed terrain event ids + committed chunks + DNA + chunk. Any change to any of them is a different key, so a stale ghost can never be shown for a changed world.

**Evidence (Node, `scripts/evidence-city-02e.mjs`):** on seeds 6202 and 1009, for both DNAs, the preview's six signatures (terrain, network, blocks, parcels, buildings, hybrid) are identical to the real founding, including Venice previewed after the Manhattan terrain event. Computing a preview never changes the world hash.

**Evidence (browser):** in Chrome, the founded Manhattan and Venice cities have exactly the signatures of the verified ghosts shown during the drag, and of the Venice ghost recomputed after Manhattan was founded (check `founded-matches-preview`).

**Finding: geometry signatures are runtime-specific.** The same Venice core has network signature `4D140553` in Node 24 and `49B54705` in Chrome:
- every count, road class, block, parcel and building signature is identical;
- the JSON hashed by `NetworkGraph` differs in one character: one edge's `axisDeg` is `47.48955292199915` in Node and `47.48955292199918` in Chrome (a last-bit difference of a transcendental math function between the two V8 builds);
- the world state hash does not include geometry signatures, so the browser history still replays in Node to the identical hash (check `undo-replay`).

Consequences:
- preview and founding must be compared within one runtime;
- a cross-runtime geometry comparison needs rounded values in the signature. That is a change to the shared `seed-terrain/NetworkGraph.js`, so it is proposed here, not made.

The first version of the browser check compared Chrome ghosts with a Node replay and failed for this reason; it was corrected to compare with the Chrome worker's own founding record.

## Scheduling, cancellation and memory

- **Debounce:** 280 ms on the snapped chunk; pointer motion inside a chunk sends nothing.
- **One job at a time:** at most one preview is in flight.
- **Latest wins:** while a job runs, only the newest request is kept as pending; older requests are dropped. A result whose key is no longer the latest is cached but never drawn.
- **Bounded cache:** at most 12 previews (oldest evicted).
- **Ghost bitmap:** rendered once per (kind, DNA, zoom, preview) into an offscreen canvas and reused every frame.
- **Seed change:** all keys contain the seed, so every old ghost becomes unreachable at once.

## Invalid placements

- Forbidden chunks (5 x 5 exclusion and the DNA spacing rings) are tinted from the same `forbiddenCells()` function the commit uses.
- An invalid target tints the ghost red and the map label reads "City cannot be placed here: reason".
- Releasing on an invalid chunk changes nothing.

## Relocating an unfounded origin

Dragging a planted, unfounded origin uses the same ghost (with the MOVE_UNFOUNDED_ORIGIN contract, which excludes the origin itself from the spacing rules). A founded origin never moves; Branch plan re-plans it.

## Measured

See [UX and regression](./CITY-02E-UX-AND-REGRESSION.md#performance) for the timings of the approximate ghost, the authoritative preview and the frame rate during a drag.
