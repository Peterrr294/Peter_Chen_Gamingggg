# GROWTH-02A Construction Sequence

- **Date:** 2026-11-18.
- **Question:** can one directional-growth event show how its city forms (terrain → roads → blocks → parcels → buildings), using only the real generated geometry, without changing the world or adding waiting time?
- **Companions:** [GROWTH-02A-ROAD-GEOMETRY.md](./GROWTH-02A-ROAD-GEOMETRY.md), [GROWTH-02A-VERIFICATION.md](./GROWTH-02A-VERIFICATION.md).
- **Preview:**
  - `http://localhost:4173/experiments/directional-growth/index.html` (after `npm run build`, then `npm run preview`);
  - `?construct=0` starts with the sequence off;
  - `?geometry=g01e` shows the pre-G02A grid.

## 1. Pipeline Audit (B1): What Exists, and When

| Stage | Authoritative source | When it is available to the page |
| --- | --- | --- |
| Terrain and water | Region terrain fields (shoreline raster from GROWTH-01A) | When the region is committed |
| Road network | Region network (G01B) | When the region is committed |
| Blocks | `layers.city.blocks` | When the region is committed |
| Parcels | `layers.city.parcels` (G01C) | When the region is committed |
| Land use / program | **None.** This world has no authoritative program data: `ExplorableWorld` refuses zoning, and HYBRID-08 land use is a separate experiment. | — (not shown) |
| Building footprints and heights | `layers.city.buildings` | When the region is committed |
| Seam healing changes | `GrowthSession.seams` (G01E) | After all regions of the event are committed |

**Why stages cannot stream inside a region.** `WorldContext.generateChunk` produces terrain, network, blocks, parcels and buildings in one synchronous call, and the candidate is then validated and committed. Streaming each stage as it is computed would need changes inside the shared generator chain; that was not done.

**What can be exposed without changing the world:**
1. **Each committed region**, as soon as the worker commits it. This is live: about every 3–6 s, while the worker computes the next region.
2. **Each completed seam**, after healing.

**Provisional geometry.** Candidates are shown only after they are committed, so a refused candidate never appears and nothing has to be removed.

## 2. The Sequence (B2, B3)

**Region stages.** Per committed region, about 4.4 s, drawn from that region's committed artifacts:

| Stage | Time | What is drawn (real geometry) |
| --- | --- | --- |
| Terrain and water | 0–0.35 s | The region's terrain and shoreline raster fades in |
| Roads | 0.35–1.6 s | The region's road network, revealed from the edge it grew from (from the centre for the origin) |
| Blocks | 1.6–2.1 s | The region's block polygons |
| Parcels | 2.1–3.0 s | The region's parcel outlines, in construction colour |
| Building footprints | 3.0–3.5 s | The real footprints, flat |
| 3D extrusion | 3.5–4.4 s | The same footprints at 1/3, 2/3 and finally their full generated heights |
| Settled | — | The region's normal rendering |

**Seam stages** (affected geometry only, about 3.2 s):
1. the replaced fragments shrink away;
2. the completed blocks (green) appear;
3. their parcels;
4. their footprints;
5. extrusion.

The rest of the city keeps its committed picture.

**Live versus replay:**
- **Live.** A region's sequence starts when the worker commits it. The caption reads "Committed after N s · region · stage"; the status line keeps reporting the worker's progress on the next region.
- **Replay** (button). It replays the last event's regions from their recorded artifacts; captions read "Replay of recorded artifacts". No message is sent to the worker (C13).
- **Seams during replay.** Seam blocks appear in their final state; the seam stages are live only.

**No artificial waiting.**
- The sequence never delays the world. Interaction becomes available again when the world is settled, at the same moment as without animation.
- The last region's sequence may still be playing for about 3 s after settlement, and **Skip** ends it at once.
- **Layer waits.** A stage whose pre-rendered layer is not ready yet holds its own clock. The wait is recorded: 0 ms for regions; a few hundred ms for seams.

**3D extrusion.**
- Buildings are drawn as volumes in an oblique projection: the roof is the footprint shifted up by height × 0.4 on screen, with shaded walls.
- This is the same function the settled map uses, so the end of the sequence equals the instant picture **pixel for pixel** (C7).
- It is not a perspective 3D view; the existing Three.js viewer was not used.

## 3. How It Is Built (Rendering Path)

- **Inputs.** Region messages carry the committed region's terrain raster, roads, blocks (polygons), parcels (with their block), building footprints and heights, and its generation time. A `seamBuild` message carries each completed seam's blocks, new parcels and buildings, and the replaced parcel ids.
- **Pre-rendered layers.** On commit, the page pre-renders the region's stage layers progressively, with a 6 ms budget per frame: roads, blocks, draft parcels, footprints, ground, buildings at 1/3 and 2/3 of their height, and the final cache. A frame then only composes a few bitmaps under a reveal mask.
- **Progressive caches.** Region caches are built the same way, so a large region never blocks the main thread; the previous picture stays until the new one is complete.
- **During a seam.** The affected regions show a temporary cache of their pre-seam state, without the fragments any seam of the event replaces. It is kept until the seam stages end.
- **Separation from the world.** The page never sends anything to the worker for the animation. Final geometry, ownership, ids, RNG order and hashes are therefore those of the instant path (C8).

## 4. Controls (B5)

Three small buttons next to Undo:
- **Construction:** sequence on / off;
- **Skip:** to the committed state;
- **Replay:** the last event, from recorded artifacts.

Directional drag stays the only world action, and the map can be panned and zoomed at any time, including while regions are being constructed (C14).

## 5. Visual Evidence

One real east drag on seed 6202 (G01B + G02A).

![A](../../assets/screenshots/procedural-mini-world/growth-02a-c1-initial.png)

*A · the origin city before the drag.*

![B](../../assets/screenshots/procedural-mini-world/growth-02a-c2-roads.png)

*B · roads of the newly committed region `c_-3_0`, revealed from the edge it grew from, while the worker already generates the next region.*

![C](../../assets/screenshots/procedural-mini-world/growth-02a-c3-parcels.png)

*C · blocks and parcels forming.*

![D](../../assets/screenshots/procedural-mini-world/growth-02a-c4-footprints.png)

*D · building footprints. There is no land-use stage: this world has no program data.*

![E](../../assets/screenshots/procedural-mini-world/growth-02a-c5-extrusion.png)

*E · 3D extrusion to the real heights.*

![Seam](../../assets/screenshots/procedural-mini-world/growth-02a-c6-seam.png)

*Seam completion: only the completed blocks across x = −2560 change.*

![F](../../assets/screenshots/procedural-mini-world/growth-02a-c7-settled.png)

*F · the settled city, identical in pixels to the instant render below.*

![F instant](../../assets/screenshots/procedural-mini-world/growth-02a-c8-settled-instant.png)

*The same view with the sequence off.*

## 6. Remaining Limits

- **Stages inside a region** are a playback of its committed artifacts: true streaming needs stage callbacks inside `WorldContext` (a shared-module change).
- **No land-use stage:** there is no authoritative program data.
- **Seam stages** are not part of Replay.
- **Extrusion is an oblique projection**, not the Three.js perspective viewer.
- **Headless rendering:** frame-gap peaks come from software rasterisation; the figures are in the verification note.
