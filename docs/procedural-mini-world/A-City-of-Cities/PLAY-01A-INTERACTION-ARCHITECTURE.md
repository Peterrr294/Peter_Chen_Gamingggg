# PLAY-01A Continuous Growth Interaction Architecture

- **Date:** 2026-11-19. Implementation milestone; human review pending.
- **Prototype:** <http://127.0.0.1:4450/experiments/play-01a/index.html>.
- **Start:** `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4450 --strictPort`.
- **Related:** [world configuration](./PLAY-01A-WORLD-SEED-AND-DNA.md), [tests and measurements](./PLAY-01A-PLAYABILITY-TESTS.md).

## 1. Smallest Safe Operation

Touch and Pull call the **same `PlaySession.apply` solver**. Inside revealed terrain it regenerates exactly one authoritative parcel:

1. Fill a genuinely unbuilt, legally accessed parcel by setting occupancy to one, if the existing generator can produce valid geometry there.
2. Otherwise, regenerate an existing building with **one additional floor**, up to its DNA's existing height limit: 32 floors for Manhattan, 6 for Venice.

The building generator performs real footprint and terrain computation for every request. A stored building must first reproduce exactly through its original rule/terrain/seed chain. The height operation must retain its footprint. A fill operation also checks overlap against committed peers. Other buildings retain their object identities. Nothing already committed is hidden and later presented as newly generated geometry.

This slice primarily demonstrates **local vertical growth**. It does not claim that each click constructs a new street, block or building on previously empty land. If a valid vacancy is unavailable, increasing an existing building's mass is the supported local operation, as labelled in the interface and event record.

## 2. Authoritative Context and Compatibility

`PlaySession` wraps the existing `GrowthSession` using G01B network integrity and G02B geometry/morphology. It retains the G01E region/seam ownership model, G01C parcels and the G02A construction vocabulary. Roads, block boundaries and parcel boundaries are read-only during local building growth.

**Eligibility:**

- An actual buildable parcel must exist. G01C temporary reserves are not synthetic lots.
- A real road frontage must reach the city's network root, tested against `NetworkIntegrity.cityRoot` and the committed road edge's endpoints. Canal frontage alone is not legal street access.
- The parcel must be below its DNA height cap and not already changed in the current hold.
- Touch requires the point inside that parcel. Pull considers candidates within 120 m of the current intention, excluding points more than 12 m behind its direction. Candidates rank by distance minus 0.55 times forward distance, with stable parcel-ID ties.
- Actual generated footprints are checked for self-intersection, containment, shoreline crossing and terrain plinth. Edges are sampled every 0.5 m and interiors on a 1 m lattice. The generator's existing terrain checks remain active. This is sampled validation, not an exact proof over every point of every polygon.

**Ordinary regions:** `WorldContext.buildingRulesV1` exposes the existing Local DNA building rule as a narrowly scoped read-only resolver. It delegates to the same private `traitField` used by `growthUrban`, which depends on `effectiveTraits` and the existing DNA/parcel/building policy tables. No trait interpolation formula, RNG stream or generator rule was copied. The resolver is additive; existing generation calls still follow their original code path.

**Seams:** the existing `seamBuildingContext` additionally returns its stitched terrain fields for local validation. Generation still uses its original window, older-region seed, height centre and ramp-vacate chain. One owner contributes each visible parcel/building. A height change does not create an additional owner or competing copy.

**History conflicts:** local changes use owner overrides. Existing seam healing therefore explicitly refuses to discard a modified owner. The implementation does not merge incompatible density/morphology histories or replace them silently.

## 3. Input and Scheduler

- **Click:** release before 220 ms and below a 6 px movement threshold requests one Touch operation.
- **Hold or move:** 220 ms held, or at least 6 px moved while pressed, begins Pull. The same solver requests independent commits while the pointer remains pressed.
- **Latest direction:** every pointer move updates world position and directional influence. The path is not interpreted as a road centreline.
- **Backpressure:** one worker transaction runs at a time; at most one pending intention exists. New moves replace that pending intention. A successful hold schedules its next request after 220 ms.
- **Release/cancel/blur/Escape:** drop unstarted intentions. The active atomic transaction finishes; committed geometry remains. An explicit Undo waits for it, then restores the gesture snapshot.
- **Limits:** at most 24 commits per gesture and 64 undoable gestures per session world. Limits reject further requests explicitly. They do not evict history.
- **Camera:** right/middle drag or Space + drag pans; wheel zooms. The existing directional experiment uses an oblique 2D canvas projection, not an orbit camera. That interaction model is retained. Camera gestures do not request growth.

`IncrementalScheduler` is shared by Touch and Pull. Its pending slot contains an intention rather than precomputed geometry. The parent state hash is attached only when that intention is actually dispatched, after the previous accepted result has updated the page. Obsolete unstarted intentions can therefore change direction without cancelling a running transaction.

World creation/switch/Undo controls stop scheduling and wait for the active transaction. A control guard prevents multiple concurrent world mutations. The worker checks world-instance identity before applying local requests.

## 4. Atomic Commit, Undo and Replay

Each accepted event records:

- PLAY-01A version, world-instance ID and immutable configuration ID;
- parent state hash and stable event ID;
- gesture ID, interaction type, rounded world position and recorded direction;
- selected owner, block and parcel, or selected frontier region and parent;
- generation/policy versions and deterministic variation policy;
- resulting state hash.

World configuration plus these events rebuilds the world. The existing generator uses stored urban seed and stable parcel identity. Direction is normalized for new input and retained exactly when replaying a recorded event, avoiding repeated floating-point normalization. No global random stream drives generation.

The first accepted event of a gesture captures the authoritative world's maps, owner overrides, Local DNA rule overrides and history length. Further accepted events in that hold share the snapshot. Undo restores the whole gesture while preserving internal records up to the prior history boundary. Invalid requests do not enter undo history or animate success.

## 5. World Reveal Is a Larger, Separate Transaction

Inside the city, the work unit is one parcel. A request inside an eligible **unrevealed frontier cell** instead invokes the existing G01B growth controller for **one complete 1,024 m region**. This is explicitly labelled **World reveal** and takes seconds, rather than being described as a small building operation.

The region's terrain comes from its world-owned seed, followed by the existing network, blocks, parcels and buildings. Seam completion uses the existing ownership and validation rules. The region and its seam changes become visible only after the transaction completes. This does not claim generator-stage streaming within a region or split one precomputed region into several independent commits.

Previously committed terrain is not transformed. No elevation-edit event, coastline-edit event or conversion of pre-existing water into land is implemented. Reveal Undo restores the earlier world exactly.

## 6. Presentation Is Read-Only

The prototype imports `drawBuilding`, `drawRoads`, `southOrder` and `STAGES` from GROWTH-02A construction code.

- Local growth shows the relevant footprint stage and extrusion from the previous height to the generated height. Terrain and roads are not replayed for a building-only change.
- A newly revealed region uses the real terrain/water, roads, blocks, parcels, footprints and extrusion stages. No fictional Land Use stage exists.
- Each local job animates independently. Later commits do not reset the world's existing jobs.
- **Skip** settles the current presentation. **Replay** draws recorded artifacts without sending a generation request or modifying state.
- Reduced-motion preference disables construction animation, including a live preference change. Turning animation off leaves the same authoritative state.
- Preview/press feedback is labelled as preview; rejection produces a reason and no successful extrusion.

The scene's terrain raster, streets, parcel outlines and volumes all come from committed geometry. Renderer caches are invalidated when seam-owned parcel membership changes. Presentation never consumes generation RNG.

## 7. Isolation

New code lives under [experiments/play-01a](../../../experiments/play-01a/). The original [directional-growth page](../../../experiments/directional-growth/index.html) remains a separate experiment, with its default seed and controls. The compact settings panel links to it; it does not silently transfer this prototype's session branches to that page.

Four existing integration files have additive/default-preserving changes: `ExplorationSession.js`, `GrowthSession.js`, `WorldContext.js`, and `seamHealing.js`. One Vite entry builds the new page. The baseline recorded 270 experiment/exhibition source hashes and the complete pre-existing working-tree status. The verifier checks all other baseline sources unchanged and the original G02B east hash `460bc90f` unchanged.

No HYBRID, LAB, FINAL or historical evidence was rewritten. No WFC, road editor, new morphology grammar, terrain transformation, dependency installation, commit, push, merge or deployment is part of PLAY-01A.
