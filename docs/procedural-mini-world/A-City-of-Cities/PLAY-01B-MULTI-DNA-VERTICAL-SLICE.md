# PLAY-01B — Multi-DNA Vertical Slice

The default world contains actual Manhattan and Venice outputs in one `WorldContext`, with one terrain coordinate system, one camera, one interaction solver and one event history. Venice has actual canal/street edges, waterfront parcels and lower, narrower buildings. It is not a recolored Manhattan graph. Cross-city road connection remains **NOT INTEGRATED**, visibly stated in the prototype.

## World-space influence and recipe

Sources have deterministic Seed-derived positions, deliberately offset from 1024 m cell centres. Each has a 650 m radial influence radius. Smooth Gaussian weights are normalized in world coordinates; the dominant source selects an existing network strategy, and numerical Local DNA traits feed future growth. Graph topology is never numerically interpolated.

| Seed | Manhattan source (x, z), metres | Venice source (x, z), metres | Core owners |
|---|---|---|---|
| 6202 | (-4011, -165) | (-3948, 963) | `c_-4_0`, `c_-4_1` |
| 1009 | (119, -1181) | (-951, -1141) | `c_0_-1`, `c_-1_-1` |

The second nucleus uses deterministic bounded terrain probing near the first root, with minimum buildability and Venice water/waterfront conditions. It reuses `registerOrigin`, `generateChunk`, G02A network policy and the normal seam healer. It appears when the initial world is ready; dozens of expansion gestures are unnecessary. Discover Venice moves the camera to this actual source. Origin DNA remains independent of Seed and can be reversed through World settings.

Immutable configuration includes source coordinates, policies, algorithm version, network identity version and instance identity. The two initial nuclei use existing prototype cores; smooth source weights do not retroactively replace committed core graphs. Subsequent generation samples the field. An incompatible change of network engine across a parent boundary is refused rather than forging a mixed graph.

## Authoritative geometry

All numbers below come from generator artifacts, not screenshots or colors. Block medians include all generated block candidates; some are not developable parcels.

| Seed / DNA | Road edges / canal edges | Junctions | Block candidates | Parcels | Median parcel area | Median depth | Buildings / median floors |
|---|---:|---:|---:|---:|---:|---:|---:|
| 6202 Manhattan | 135 / 0 | 53 | 55 | 1463 | 406.11 m² | 31.33 m | 1343 / 16 |
| 6202 Venice | 58 / 3 | 29 | 31 | 730 | 148.59 m² | 19.00 m | 602 / 3 |
| 1009 Manhattan | 150 / 0 | 63 | 83 | 1755 | 420.04 m² | 31.27 m | 1619 / 16 |
| 1009 Venice | 85 / 1 | 42 | 35 | 874 | 148.42 m² | 19.00 m | 730 / 3 |

A controlled counterfactual generates both DNA policies on the **same** 6202 Venice terrain owner. Height signature is `0E853714` and water signature `9E83711C` for both. Manhattan produces 154 road edges, no canals, 62 junctions and 1727 parcels; Venice produces 58 road edges, 3 canals, 29 junctions and 730 parcels. Median parcel area is 413.85 versus 148.59 m², median depth 31.67 versus 19 m, median building footprint 312.34 versus 93.96 m², and median floors 16 versus 3. These differences survive identical terrain and water, demonstrating actual DNA-dependent organization.

Raw [geometry measurements and counterfactual](../../../experiments/play-01b/evidence/node-verification.json) and full native road graphs [Node](../../../experiments/play-01b/evidence/network-node-native.json) / [Chrome](../../../experiments/play-01b/evidence/network-browser-native.json) are retained.

## Same-scale runtime comparison

Both views use 1440 × 1000, camera centre (-4096, 512), span 2400 m. The before route is unchanged PLAY-01A with one generated core; the surrounding empty area is unrevealed data, not evidence of changed terrain. The after view contains both cores at one scale; no per-city scale adjustment or color substitution is used.

![Before: one Manhattan core](../../assets/screenshots/procedural-mini-world/play-01b-switch-before.png)

![After: Manhattan grid and Venice canal/street organization](../../assets/screenshots/procedural-mini-world/play-01b-discovery-after.png)

Task PLAY-01B, Seed 6202; after uses the two source coordinates above, G01B + G02B, PLAY-01B/v1. The dense upper grid and lower river-following narrow parcels are actual committed geometry.

## Integrity and explicit limits

Each core's parcels retain access to its own real root graph. Local changes reproduce the correct owner chain before mutation. Footprint sampling, unique ownership, terrain/water signatures, exact Undo and replay are verified. Across incompatible city roots the normal seam transaction refuses unsafe fusion. Its refusal remains visible in status and is recorded; local interaction across owners does not imply a connected inter-city road network.

Two distinguishable organizations are demonstrated. Seam-free graph blending, complete cross-city connectivity, parcel-by-parcel replacement of committed core DNA and a fully organic terrain front are **not passed**. No third DNA, WFC, manual road editor, new simulation or environmental transformation was added.
