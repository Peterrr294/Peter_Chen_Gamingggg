# CITY-02B — Manhattan Orientation: Explicit World-North Contract

Status: implemented and verified on three seeds; pending human review. Related: [grid world](./CITY-02B-GRID-WORLD.md) · [verification](./CITY-02B-VERIFICATION.md).

## B1. World axes

| Axis | Convention |
|---|---|
| World x | East (Easting E = x) |
| World z | South (Northing N = −z) |
| Camera | Translation and scale only; it never rotates, so screen-up is always north and the compass is static |
| Grid axis 0° | Grid strategy unit vectors `u = (1, 0)` (east–west streets) and `v = (0, 1)` (north–south streets) |

**Before CITY-02B,** a Manhattan origin took its axis from terrain direction evidence. The G02A policy snapped it to the world frame only when it fell within 3° of it. Measured at the same sites, the legacy dominant orientation is:

| Seed | Legacy dominant orientation |
|---|---|
| 6202 | 89.98° (0.02° off) |
| 1009 | 0° |
| 4242 | 69.89° (visibly rotated) |

In CITY-02A the island terrain rotated it by about 30°.

## The policy (`CITY-02B/canonical-grid/v1`)

There is one opt-in, additive change in the shared `experiments/seed-terrain/NetworkGenerator.js`:

- `withCanonicalGrid(policy, fn)` sets a scoped canonical-grid policy.
- `CANONICAL_GRID_C02B = { dna: 'manhattanGrid', axisDeg: 0 }`.
- Inside the scope, a network generated for the Manhattan DNA takes `fixedAxisDeg = 0` through the existing DNA-fixed-axis path (06.1). Terrain direction evidence and the G02A snap are bypassed, and the orientation source is recorded as the policy version.
- The scope survives nested `withGridPolicy('G02A')` calls, which `GrowthSession` makes internally.

**Without a scope, nothing changes.** The PLAY-01E, CITY-01 and CITY-02A worlds reproduce their recorded hashes.

**Inheritance:** descendant regions inherit the parent's axis and phase (the G02b grid continuation), so a city keeps one world-anchored phase. The phase is the city's own deterministic draw; it is not a global phase shared by different cities.

**Venice is untouched:** a Venice city under the policy is signature-identical to the legacy one.

Geometry is regenerated under the policy, never rotated or translated afterwards. Blocks, parcels and buildings follow from the new network.

## B4. Measurements (Node; founding region plus two candidate growth regions per seed)

| Seed | Site | Regions | Grid segments primary / secondary | Max deviation from N/E | Grid junctions (worst angle error) | Street spacing N–S / E–W | Continued ports on shared edges | Road samples in water (4 m raster) |
|---|---|---|---|---|---|---|---|---|
| 6202 | E −4,056 / N −30 | c_-4_0, c_-3_0, c_-3_1 | 205 (14.6 km) / 241 (36.4 km) | **0°** (all exact) | 184 (0°) | 80 m / 200 m | 18 of 18 | 0 of 892 |
| 1009 | E 37 / N 1,047 | c_0_-1, c_1_-1, c_2_-1 | 210 (15.1 km) / 240 (39.1 km) | **0°** | 190 (0°) | 80 m / 200 m | 10 of 10 | 0 of 900 |
| 4242 | E 37 / N 23 | c_0_0, c_1_0, c_1_1 | 205 (14.2 km) / 243 (35.7 km) | **0°** | 181 (0°) | 80 m / 200 m | 17 of 17 | 0 of 896 |

"Exact" means every polyline segment of every grid-line edge has an angular deviation below 1e-9° (computed 0). The browser world's 444 Manhattan grid segments are exact as well.

**Water samples:** against the continuous terrain function, 8–9 samples per seed fall in water. They are end nodes of grid lines truncated at a river, between the generator's 4 m samples, and up to about 3 m into the water. Against the authoritative 4 m raster that the generator and building validation use, there are none. Slope limits are enforced by the existing generator and the integrity gate.

**Block and parcel validity:**
- 0 unresolved crossings;
- every building passes containment, shoreline, self-intersection and height validation;
- every grown region passed the network integrity gate.

## B2. Adaptive geometry stays possible

The policy fixes only the Manhattan *primary grid axis*. Other edge types keep their own geometry:
- the generator's adaptive connectors, ramps (G02c-02) and bridges;
- Venice's organic, canal-following streets.

Roads are never straightened through water: grid lines are truncated at the shore exactly as before.

**Not yet observed:** in the three tested Manhattan cities every road edge was a grid line. No adaptive Manhattan connector appeared, so "valid adaptive deviations remain possible" holds by construction but has not been shown on a Manhattan site that needs one. **Pending verification.**

## B3. Compatibility

- The policy is opt-in and versioned (`CITY-02B/canonical-grid/v1`) and recorded in the world configuration.
- A `GridWorld({ canonical: false })` builds the legacy comparison.
- Historical experiments do not enter the scope, so their hashes are unchanged.
- **Guard:** PLAY-01B's byte-identity guard reports the two changed shared files (`NetworkGenerator.js` and, from CITY-02A, `WorldGrowthController.js`). This needs review approval; see [verification](./CITY-02B-VERIFICATION.md).

![D · Manhattan primary grid aligned with world north](../../assets/screenshots/procedural-mini-world/city-02b-d-manhattan-north-after.png)
