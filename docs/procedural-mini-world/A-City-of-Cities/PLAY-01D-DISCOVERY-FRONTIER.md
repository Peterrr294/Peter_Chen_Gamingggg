# PLAY-01D — Organic Discovery Frontier

Status: implemented and verified in a local browser; pending human review. Related: [DNA transition](./PLAY-01D-DNA-TRANSITION.md) · [spatial evidence](./PLAY-01D-SPATIAL-EVIDENCE.md) · [verification](./PLAY-01D-VERIFICATION.md).

The user's screenshot was not available in the coding environment. The reproduction uses Seed 6202 (Manhattan origin, discovered Venice) at a fixed camera, so no pixel-exact comparison with that screenshot is claimed.

## Diagnosis (PLAY-01C)

1. **Why the edge was rectangular and blurred.** The PLAY-01C mask was a signed distance field to the *union of committed region squares*. Fog alpha came from distance to that square outline, softened by a 44 m feather and up to 36 m of noise. Every visible edge therefore ran parallel to a 1,024 m cell edge.
2. **Did the renderer use the cell extent directly?** Yes. `DiscoveryMask` rasterised each region square as "known". Nothing about streets, buildings or surveys influenced visibility. Measured: 100 % of the PLAY-01C visible-edge pixels lie within 80 m of a cell perimeter.

## New model (`experiments/play-01d/discovery.js`)

Three concepts are kept apart:

| Concept | Source | Shown |
|---|---|---|
| Computational cell / data availability | committed region squares | debug only (`?debug=cells`) |
| Discovery (what the city *knows*) | distance to committed streets and canals (150 m), buildings (110 m), city sources and survey points (340 m); world-anchored edge noise (±35 m); an irregular inset of 0–150 m where data meets unexplored space | normal play: slate outside, terrain inside, 12 m ramp and a thin contour |
| Legal urban frontier | vacant, legally accessed lots next to built fabric (PLAY-01C `frontier.js`, worker candidate index) | faint warm lots; never derived from the mask |

Rules that keep it honest:

- Nothing outside computed data is ever shown: 0 visible pixels outside data.
- Computed data beyond the reach stays veiled. Hovering it says "Not yet known · grow streets or buildings nearby".
- Natural terrain that is known (within reach, no building) is drawn with its terrain and water materials, distinct from slate.
- A committed local building extends knowledge around itself by stamping only its neighbourhood (2–6 ms), with no full rebuild.
- A region survey still plays the advancing front, now from the previously *known* area (one chamfer pass) rather than from the previous squares.

## Measured result (Seed 6202 initial world, same camera)

| | PLAY-01C | PLAY-01D |
|---|---|---|
| Visible-edge pixels within 80 m of a cell perimeter | 100 % (1,517 / 1,517) | 46.9 % (1,062 / 2,262) |
| Seed 1009 | not measured | 53.4 % |
| Computed data visible | not measured (only the edge feather veiled data) | 75.5 %; 24.5 % computed but not yet known |
| Mask build (main-thread work) | 25–28 ms, one task | 32–44 ms, split over frames; no long task ≥ 50 ms |

![Before: PLAY-01C](../../assets/screenshots/procedural-mini-world/play-01d-frontier-before.png)

![After: PLAY-01D](../../assets/screenshots/procedural-mini-world/play-01d-frontier-after.png)

## Visual sequence

Each state follows real data:

- **Unknown:** slate.
- **Revealed terrain:** known natural terrain within the reach of streets, buildings and surveys.
- **Growing:** survey glow while the worker computes, then the advancing front and the GROWTH-02A stages on the committed region. Local commits keep the PLAY-01C warm highlight, which fades after 0.9 s.
- **Established:** blue-grey buildings.

There are no halos, bloom or screen-wide blur. Cell grids appear only in `?debug=cells`.

## Limitations

- **The edge veils real data.** Where dense fabric fills a region to its border, the irregular edge hides up to 150 m of computed city facing unexplored space. This is a presentation choice, and `?debug=cells` exposes it.
- **Data is still region-sized.** Surveys still generate whole 1,024 m regions. The irregular edge only hides that; it does not remove it.
- **The mask is coarse.** At 4 m resolution the contour is visibly stepped at high zoom.
- **Hidden pockets cannot be clicked open.** Computed terrain far from any street stays hidden until growth comes near it. There is no separate "look" action, so that nothing outside the world state changes what is shown.
