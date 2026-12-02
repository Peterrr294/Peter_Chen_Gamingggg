# CITY-01 — World Composer: Configuration and Origin Placement

Status: implemented and verified in Node and a local browser; pending human review. Related: [multi-origin growth](./CITY-01-MULTI-ORIGIN-GROWTH.md) · [encounter rules](./CITY-01-ENCOUNTER-RULES.md) · [architectural verification](./CITY-01-ARCHITECTURAL-VERIFICATION.md) · [performance and regression](./CITY-01-PERFORMANCE-AND-REGRESSION.md).

CITY-01 replaces the single-origin expansion model as the primary multi-city experiment. The player places two Urban DNA origins on one shared terrain map, then generates one world in which both cities grow with the same pipeline and meet. Nothing is pre-generated as a city preset and joined afterwards.

## Phase 0 baseline (before CITY-01)

| Item | State found |
|---|---|
| DNA prototypes | Six City DNAs exist in the rule tables (`CITY_IDS`). Only Manhattan and Venice run the full growing-world chain (exploration session, growth controller, integrity gate). |
| Multi-DNA behaviour | PLAY-01B to PLAY-01E: one player-chosen origin; a second DNA was *discovered* automatically within two cells, so the two cities were 1–2 cells apart and never established independently. |
| Origin settings | Automatic seed-based placement (`placement/v2`); the player chose only the Seed and the origin DNA. |
| Mixed-DNA seams | Seam healing refuses mixed-DNA seams (shared reproduction gate); PLAY-01E kept a straight seam to the Venice core. |
| Inter-city roads | G03c-02 interfaces and TWIN-07 grid gates existed as opt-in options of the growth controller, unused in the PLAY pages. |
| Recorded hashes | PLAY-01E order A `fc2ad39d` → `051b3c81`; order B `1b0ec592` → `2125ffee`. |
| Performance | PLAY-01E: transition region 8.8 s in the browser; one 120 ms long task when a dense region is first presented. |

## World configuration (`experiments/city-01/composerConfig.js`)

`composeConfig()` returns a frozen, versioned record. Its hash is the world's `configId`.

| Field | Meaning |
|---|---|
| `version` | `CITY-01/world-config/v1` |
| `worldSeed` | One shared World Seed (1–99,999) for terrain, water and every region seed |
| `terrain` | The shared continuous terrain and water of that seed (the same function every region samples) |
| `origins[]` | `origin-1`, `origin-2` in placement order. Each has a `dna`, an exact world-space position `x, z` (metres) and `influenceRadiusM` |
| `minSeparationM` | 4,096 m (4 cell widths), an adjustable experimental default |
| `extent` | Study extent: cells −9…1 × −7…3 (11.3 km square) |
| `policies` | `composer`, `terrain`, `network g01b`, `geometry g02b`, `transition PLAY-01E/negotiation-v2`, `interCity G03c-02 + TWIN-07 grid gates`, `scheduler CITY-01/scheduler-v1`, `encounter CITY-01/encounter-v1` |

Growth history is the session's event list (exported with the configuration). Changing an origin after a world has been committed creates a separate version; the earlier version and its history stay stored in the session.

**Unsupported cases are refused, never substituted:**

- any DNA other than Manhattan or Venice;
- two origins of the same DNA (the engine keys a city by its DNA id);
- more than two origins.

Fez and other DNAs were not implemented, as instructed.

### Public composer parameters (6, each spatial)

| Parameter | Default | Spatial meaning |
|---|---|---|
| `minSeparationCells` | 4 | Origin-to-origin distance in cell widths (Euclidean, world space) |
| `influenceRadiusM` | 1,200 m | Radius of each origin's DNA influence field |
| `minBuildableShare` | 0.25 | Buildable share of the founding 1,024 m region (0.26 km²) |
| `minOpenNeighbours` | 2 | Neighbouring cells with at least 10 % buildable land (room to grow) |
| `establishRegions` | 1 | Uncontested regions each city grows before it approaches the other |
| `maxApproachSteps` | 8 | Approach budget before an honest partial stop |

All six are design hypotheses, not calibrated values.

## Placement rules (`validatePlacement`, run in the worker and again by the session)

A placement is valid only if every rule holds. Each failed rule produces one sentence the player can act on.

1. **Extent:** the origin lies inside the study extent with one region of margin.
2. **Dry land:** the origin point is not water. The composer never fills water.
3. **Separation:** the Euclidean distance to every other origin is at least 4,096 m. A diagonal placement is measured in world space, not by cell index. For example, cells 2 × 3 apart are 3,739 m apart and are refused, while 3 × 3 cells (4.3 km) are allowed.
4. **Minimum initial development opportunity:** the founding region (the cell containing the point) is at least 25 % buildable.
5. **Venice waterfront:** for Venice, the engine's own placement thresholds apply: water share at least 0.02 and buildable waterfront at least 0.005.
6. **Growth territory:** at least 2 of the 4 neighbouring cells are at least 10 % buildable.

The **corridor** is reported but does not invalidate a placement. These are the cells on the straight line between the origins. A water or unbuildable cell on that line is reported as a possible permanent separation. The text always says a meeting is "possible but not guaranteed": proximity never promises a road.

The origin point is exact world space; nothing is snapped. The founding *region* is the engine's 1,024 m computation unit that contains the point. The influence field uses the exact point.

## World Composer interface (`experiments/city-01/index.html`)

Setup is the first screen of the page, not a permanent gameplay tool.

| Control | Behaviour |
|---|---|
| Terrain map | The study extent sampled from the shared terrain function every 16 m in the worker (0.3 s), with hillshade and water. The PLAY-01E graticule, compass, scale bar and Easting/Northing readout work unchanged. |
| DNA choice | Manhattan / Venice radio buttons. After the first placement the other DNA is selected. |
| Preview | A ghost marker follows the cursor. It turns red with a one-line reason when it is too close to the other origin or outside the extent. |
| Place | Click: the worker validates; a valid origin is placed. An invalid click places nothing and shows every reason, on the map and in the panel. |
| Move | Drag a marker. On release the new position is validated; an invalid position reverts. |
| Remove | Per-origin button. |
| Separation radius | Dashed ring of 4,096 m around each origin; dotted ring of its influence radius. |
| Generate World | Enabled only with two valid origins. |
| Growth panel | Replaces the setup panel: phase, a log of founding, establishment, approach, encounter and settlement events, Pause/Resume, Edit origins. |

![Setup: shared terrain, nothing placed](../../assets/screenshots/procedural-mini-world/city-01-setup-before.png)

![Invalid placement: Venice 2,078 m from Manhattan, reason shown](../../assets/screenshots/procedural-mini-world/city-01-invalid-placement-debug.png)

![Two valid origins with separation and influence rings](../../assets/screenshots/procedural-mini-world/city-01-setup-after.png)

Seed 6202. Reference origins: Manhattan E −4,056 / N −30 (cell (−4, 0)); Venice E −4,100 / N 4,150 (cell (−4, −4)); separation 4,180 m.
