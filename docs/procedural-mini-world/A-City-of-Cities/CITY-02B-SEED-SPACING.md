# CITY-02B — Urban DNA Origins, Spacing and Development States

Status: implemented and verified; pending human review. Related: [grid world](./CITY-02B-GRID-WORLD.md) · [guided growth](./CITY-02B-GUIDED-GROWTH.md) · [verification](./CITY-02B-VERIFICATION.md).

## C1. City Origin record (`experiments/city-02b/GridWorld.js`, `CITY-02B/grid-world/v1`)

The World Seed belongs to the world configuration. Each City Origin is its own record:

| Field | Example |
|---|---|
| Unique origin id | `origin-1` |
| DNA type | `manhattanGrid` |
| World-space location | E −2,048 / N 0 m (exact, not snapped) |
| Origin grid position | cell (−2, 0), the 1,024 m computation unit that hosts its founding region |
| Generation policy version | `CITY-02B/canonical-grid/v1` (Manhattan) or the DNA default strategy (Venice) |
| Development history | ids of the events that founded or grew it |
| Current growth status | development state (C3), derived on every request |

Cities are generated region by region by the shared pipeline on one World Context. No city mesh is generated elsewhere and pasted in.

## C2. Minimum spacing (experimental, configurable)

| Pair | Minimum centre-to-centre distance |
|---|---|
| Different DNAs | 4 cell widths = 4,096 m |
| Same DNA | 3 cell widths = 3,072 m |

Distance is Euclidean between the origin points, so diagonals are measured truly. It is not a count of empty cells.

**Other placement rules:**
- dry origin point;
- founding cell at least 25 % buildable;
- at least 2 of 4 neighbouring cells with 10 % buildable land;
- Venice needs usable waterfront;
- inside the study extent.

Invalid origins are never committed. The reason is shown on the map and in the panel.

| Attempt (Seed 6202, Manhattan at E −4,056 / N −30) | Result |
|---|---|
| Venice 2,078 m north | Refused: "Too close to Manhattan (origin-1): 2,078 m, 4,096 m required for a different DNA." |
| Venice diagonal, 2,800 m × 2,800 m | Refused: 3,960 m (Euclidean) |
| Manhattan 2,600 m away | Refused: "2,600 m, 3,072 m required for the same DNA." |
| Manhattan 3,300 m away | Spacing satisfied, but refused truthfully: "a second Manhattan city cannot be committed: the engine keys a city by its DNA id." |
| Venice on a water point | Refused: "The origin point is in water." |
| Fez | Refused: not an available Urban DNA |
| Venice at E −4,100 / N 4,150 (4,180 m) | Valid |

The same-DNA rule is implemented and measured, but a second same-DNA *city* needs per-instance city ids in `WorldContext` (an interface change, not made here).

![E · invalid placement with its reason; spacing rings](../../assets/screenshots/procedural-mini-world/city-02b-e-placement-debug.png)

## C3. Development states (from committed geometry only)

| State | Rule |
|---|---|
| PLANTED | The origin is recorded; no region generated |
| ESTABLISHING | Founding region generated; criterion not yet met |
| ESTABLISHED | At least 2 committed regions, every region reached by the city's root road network, at least 40 blocks, at least 500 buildings, and at least 60 % of the city's street length connected to its root |
| APPROACHING_ENCOUNTER | Established, and its nearest region is within 2,048 m (one free cell) of another city's region |
| ENCOUNTER_ELIGIBLE | Both cities established and their territories share an edge (CITY-01 encounter levels) |

**Calibration note:** the first rule required 90 % of road nodes to be root-connected. That never holds for a core split by a river. At E −2,048 / N 0 the core has 6 road components, the root being 11.4 km. The rule was changed to street length (60 %) plus every region reached.

No state is set by a timer or an animation. Measured sequence (Node, Seed 6202):

| After | Manhattan | Venice |
|---|---|---|
| two plants | PLANTED | PLANTED |
| found Manhattan | ESTABLISHING (1 region, 58 blocks) | PLANTED |
| found Venice | ESTABLISHING | ESTABLISHING (1 region, 28 blocks) |
| Manhattan grows east | ESTABLISHED (2 regions, 136 blocks, root 97.5 %) | ESTABLISHING |
| Venice grows | ESTABLISHED | ESTABLISHED (2 regions, 46 blocks) |
| Manhattan north, Venice south | APPROACHING_ENCOUNTER (2,048 m) | APPROACHING_ENCOUNTER |

**In the browser (origins at E −2,048 and E 2,150):** after its first growth Manhattan stayed ESTABLISHING. Only 57.4 % of its street length was root-connected: the east region is mostly cut off by the river. It became ESTABLISHED after one more accepted region (73.8 %).

## E. Core / Adaptation / Encounter metadata

Each committed region gets a role, computed on request and never stored in geometry:

| Role | Rule |
|---|---|
| CORE | No other DNA reaches 0.2 influence anywhere in it (5 × 5 samples of the world-space field, radius 1,200 m) |
| ADAPTATION | Another DNA reaches 0.2 inside it |
| ENCOUNTER | It shares an edge with another city's region |

**What CITY-02B does not do:**
- **No cross-DNA negotiation:** it is switched off (`transition: off`).
- **No region type switch:** no region switches to another DNA, and a growth cell where the other DNA dominates is refused by the existing adapter.
- **No colour blending.**

The PLAY-01B per-position parcel and building numbers still follow the influence field inside each city's own regions; that is existing behaviour, not a new blend.

**Future data dependencies** for genuine negotiation:
- per-region roles plus the influence samples;
- both cities' road ends on shared edges (CITY-01 encounter levels);
- the negotiation-v2 rule records;
- per-instance city ids for same-DNA encounters;
- a mixed-DNA seam reproduction rule in `seamHealing.js`.
