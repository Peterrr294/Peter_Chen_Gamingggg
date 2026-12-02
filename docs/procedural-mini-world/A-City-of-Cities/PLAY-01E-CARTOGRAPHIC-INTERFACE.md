# PLAY-01E — Cartographic World Interface

Status: implemented and verified in a local browser; pending human review. Related: [DNA negotiation](./PLAY-01E-DNA-NEGOTIATION.md) · [spatial verification](./PLAY-01E-SPATIAL-VERIFICATION.md).

The user's latest screenshot was not available in the coding environment. The comparable reproducible case is Seed 6202 (Manhattan origin, discovered Venice) at a fixed camera, so no pixel comparison with that screenshot is claimed.

## What was removed

PLAY-01D derived visibility from distances to streets, buildings and surveys, with world-anchored noise, a 0–150 m inset and a contour line. The result was the cutout land silhouettes against flat slate. In PLAY-01E normal play:

- no discovery mask, feathering, alpha clipping or inset;
- every loaded (committed) region shows its complete authoritative terrain and water raster, rectangular to its edges;
- outside loaded coverage, the plain page background is shown (cool neutral `rgb(208,212,216)`);
- a thin, low-contrast line marks only the *outer* edge of loaded coverage. Shared internal cell edges are never drawn, and terrain continues across them.

Coastlines are the terrain's own water raster and do not depend on cell edges. Nothing is generated or filled for presentation.

`experiments/play-01e/discovery.js` keeps the previous interface (`availableAt`, `presentationAt`, reveal hooks) so hover, frontier and disposal code is unchanged. The reveal hooks are no-ops; the GROWTH-02A stages present each new region.

## Visual language

| Element | Treatment |
|---|---|
| Terrain | existing warm-neutral raster with hillshade |
| Water | existing subdued blue raster and canal edges |
| Buildings | PLAY-01C muted blue-grey, darker with height |
| Beyond loaded coverage | cool neutral background, thin outer outline |
| Graticule | 1 px lines at 12 % opacity, labelled in metres |
| Growth feedback | PLAY-01C warm accents only: frontier lots, 120 m reach, dashed next lot, fading commit fill, failure mark |

No halo, bloom, blur or particle effect is used.

## Navigation

| Item | Definition |
|---|---|
| Coordinates | Projected world grid in metres: Easting E = world x, Northing N = -world z (screen up is north). The generated world has no geographic reference, so no latitude or longitude is shown. |
| Compass | Top right; N, E, S, W. The camera never rotates, so north is always screen-up and the rose is static. |
| Scale bar | Length chosen from 5 m … 20 km so it spans 80–200 px; bar length = metres × current scale. |
| Cursor readout | `E -3,456 m · N -789 m`, drawn in the canvas (no DOM update per pointer move). |
| Identity | Seed and Origin DNA under the readout and in the header. |
| Graticule | Lines at multiples of a metric step (≥ 110 px apart). The step is never 1,024 m, so lines do not trace cells: 0 of 444 lines within ±8 km coincide with a cell boundary at four zoom levels. |
| Debug | `?debug=cells` shows technical cell and frontier boundaries; `?debug=dna` shows influence and provenance. |

Growth is not snapped to the graticule. Frontier highlights remain the solver's real candidate lots.

![Before: PLAY-01D cutout coverage](../../assets/screenshots/procedural-mini-world/play-01e-map-before.png)

![After: rectangular coverage with graticule, compass, scale bar](../../assets/screenshots/procedural-mini-world/play-01e-map-after.png)

![Navigation with cursor coordinates](../../assets/screenshots/procedural-mini-world/play-01e-map-navigation.png)

![Debug only: technical cell boundaries](../../assets/screenshots/procedural-mini-world/play-01e-debug-cells.png)

## Measured cost (headless Chrome, hardware GPU)

| | PLAY-01D | PLAY-01E |
|---|---|---|
| Hover pointer-to-feedback p95 | 0.2 ms | 0.1 ms |
| Hover frame interval p95 | 14.1 ms | 13.9 ms |
| Draw time p95 | 0.8 ms | 1.8 ms (graticule, labels and panel) |
| Mask build per new scene | 32–44 ms | none: outline list only, no raster (not separately timed) |
| Long tasks during hover | 0 | 0 |
