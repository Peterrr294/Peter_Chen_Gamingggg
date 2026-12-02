# CITY-03C Multi-Scale Exploration

Task CITY-03C, phase 4. Page: `experiments/city-03c/index.html` (the CITY-03B page with one added control group).

## Representation Hierarchy

| Scale | Camera (existing) | What is drawn | Source |
|---|---|---|---|
| WORLD (km) | World View, zoomed out | chunks, origins, frontier, terrain, streets, block and building fills | worker scene |
| CITY (1–3 km) | City View orbit | 3D greybox of up to 25 chunks around the focus; up to 9 are built immediately, the rest time-sliced | `city3d` packet |
| POCKET (150–250 m) | World View zoomed to the window, or City View orbit at 500–650 m | the same authoritative footprints; after a pocket event, the grammar footprints, the rule overlay and the window circle | worker scene + `pocketParts` |
| HUMAN (eye 1.7 m) | Explore View on the nearest street | the same 3D buildings at street level | `city3d` packet |

There are no new view-mode buttons. POCKET is a framing of the existing World and City cameras, and HUMAN is the existing Explore View. Every scale draws the same committed buildings. No scale adds geometry that the World State does not hold, and street-level detail is not faked.

## Controls Added (History and Debug Only)

- **Regenerate pocket here.** Commits one `{ kind: 'pocket', x, z, r: 110 }` event at the camera centre: the map centre in World View, the orbit target in City / Explore View. It goes through the normal action path, so it appears in History and can be undone, replayed and exported.
- **Morphology rule overlay (developer).** Off by default, or on with `?debug=pocket`. Colours grammar footprints by role and draws the pocket windows. Display only.
- **Last pocket readout.** Window, time, and per region: blocks, buildings before → after, and rule counts.

## Bounded Detail

- The grammar runs only on complete blocks within at most 150 m of a centre, never on the whole world. The windows here hold 1–4 blocks and 55–152 parcels.
- The 3D view loads at most 25 chunks around the focus, as before. CITY-03C adds no per-chunk detail level.
- The 2D scene now keeps one footprint per building (the earlier scene kept one per parcel, which would hide a grammar corner part). In the final world that is 325 grammar parts.

## Measured (GPU Chrome, 1440 × 1000)

| Measure | Value |
|---|---|
| Pocket event, request to visible | 921–1,031 ms (worker 442–480 ms, grammar 7–34 ms) |
| World → City switch | prepare 417 ms, first frame 438 ms, transition 1.4 s |
| City → Explore | 1.3 s transition |
| City View frame time while orbiting the pocket | P50 7.0 ms, P95 7.3 ms (A2 and B) |
| JS heap after the run | 121 MB |
| World State hash during all camera moves | unchanged; no action recorded |

Most of the request time is the existing scene repack and 2D graphics in the worker, not the grammar.
