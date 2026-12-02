# GROWTH-02A Manhattan Road Geometry

- **Date:** 2026-11-18.
- **Question:** why does the Manhattan street grid look skewed, and is it a generator defect?
- **Companions:** [GROWTH-02A-CONSTRUCTION-SEQUENCE.md](./GROWTH-02A-CONSTRUCTION-SEQUENCE.md), [GROWTH-02A-VERIFICATION.md](./GROWTH-02A-VERIFICATION.md).
- **Data:** `experiments/directional-growth/evidence/growth-02a-roads.json` (`node --max-old-space-size=8192 --expose-gc scripts/measure-growth-02a-roads.mjs`).

## 1. Baseline

- **Git:** `git status` in `experiments/directional-growth/evidence/growth-02a-git-status-baseline.txt` (609 entries; unrelated work kept). `NetworkGenerator.js` SHA-256 before: `e9d33c76…`; after: `b2f7cef9…`.
- **Hashes (G01B + G01E):**
  - seed 6202, east + south + north: `7d60df5b`;
  - seed 6202, east: `69da108c`;
  - seeds 1009 / 4242 / 777, east: `5b20b2ad` / `52c745f0` / `e5e4ddbe`.

## 2. What Was Measured (A1)

**Coverage:**
- every road segment of every committed region, measured against its region's grid axes and against the world frame (the region cells and the north-up view);
- worlds: seed 6202 (east, south, north; 7 regions), seeds 1009 and 4242 (east), seed 777 (east, a shoreline-rotated grid);
- both policies (G01E, G02A).

**Classes:**
- **grid:** primary and secondary grid lines;
- **grid truncated:** a grid line cut by water or by slope above the DNA limit;
- **bridge candidate:** a grid line over water;
- **adaptive connector:** a 03.2 / G01B link road;
- **unintended misalignment:** any grid segment off its family.

**Seed 6202 under G01E, all 7 regions:**

| Class | Edges | Length | Deviation from the grid family | Deviation from the world frame |
| --- | --- | --- | --- | --- |
| Grid | 829 | 99.6 km | **0.000° (max 0.000°)** | 1.200° |
| Grid truncated by terrain or water | 171 | 13.9 km | 0.000° | 1.200° |
| Grid bridge candidate | 3 | 80 m | 0.000° | 1.200° |
| Adaptive connector | 8 | 828 m | up to 43.8° (by design) | — |
| Unintended misalignment | **0** | — | — | — |

**Further findings:**
- **Kinks:** no grid edge has an intermediate vertex; spacing is exact (200 m / 80 m).
- **Intersections:** all grid junctions meet at exactly 90° (both families come from one axis).
- **Rendering:** the drawn roads, corridor edges and block edges coincide (GROWTH-01C: block edges on the corridor edge, lots on the road axis).
- **Cross-region continuity** is exact (GROWTH-01C).

## 3. Root Cause of the Visible Skew (Confirmed)

**Mechanism:**
- The origin's grid axis is **88.8°**, set by `terrainAnalysis.dominantDirection.waterAxis` (value 6.13 ≥ 4): the 03.1 grid strategy aligns a Manhattan grid with the dominant water direction.
- Every growth region inherits that axis exactly.

**Consequences:**
- every street runs 1.2° off the region cells and off the north-up view;
- it crosses region edges obliquely;
- the strips between a street and a region edge become wedges that taper over 1 km, and these show as tapered edge lots.

**This is not a defect.** It is the generator applying a real rule (align to water) to a weak signal (1.2°). No geometry bug was found and none is claimed.

## 4. Grid Fidelity Contract and Policy (A2, A3)

**Contract for the Manhattan primary grid:**
- one world-space axis and phase per city (inherited, unchanged);
- exact spacing, parallel families, 90° junctions;
- no jitter, no bends;
- exceptions only for:
  - truncation by water or slope above the DNA limit;
  - bridge candidates;
  - adaptive link roads (03.2 / G01B), which are measured and classified, never straightened.

**Policy G02A: cardinal survey snap** (`seed-terrain/NetworkGenerator.js`, opt-in, `withGridPolicy('G02A', fn)`):
- **Rule.** An axis derived from terrain direction evidence (not inherited, not DNA-fixed) that lies within **3°** of the world frame is snapped to it.
- **Why 3°.** A water-axis signal of a few degrees is weaker than the visual cost of streets crossing every region edge obliquely. A real rotation, such as seed 777's 19.2° shoreline, is far above it and is kept.
- **What stays unchanged:** spacing, phases and the RNG order.
- **Where it acts.** It is applied while the origin is generated; growth regions inherit the snapped axis.
- **Use.** `GrowthSession` selects it with `geometryPolicy: 'g02a'` (G01E + snap); the page uses it by default.
- **Untouched:** default behaviour and every other caller (T16, C16).

## 5. Before and After (A4)

| Measure (seed 6202, 7 regions) | G01E | G02A |
| --- | --- | --- |
| Grid axis / street angle to the region frame | 88.8° / 1.2° | **90° / 0°** |
| Grid segments off their family | 0 | 0 |
| Grid deviation from the world frame | 1.200° | **0.000°** |
| Wedge-shaped edge lots (rectangularity < 0.85) | 61 of 320 | **21 of 236** |
| Region-edge reserve strips (G01C), before healing | 97 | 219 |
| Region-edge reserve left after seam healing | 11,480 m² | 22,094 m² |
| Lots | 10,958 | 10,987 |
| Seams (east, south, north) | 6 healed | 5 healed, 1 "none": a street now runs on that edge (real boundary) |
| Dead ends (terrain and water truncations) | 152 | 164 |

**Other worlds:**
- **Seeds 1009 and 4242** (axis already 0°, "no direction evidence") and **seed 777** (axis 160.8°, a 19.2° shoreline rotation, a real constraint): byte-identical hashes under G02A.
- **Non-Manhattan reference** (Venice network, HYBRID study cell): identical.

**Trade-off, stated plainly.**
- **Improved:** the streets are parallel to the region frame and wedge lots fall by 66 %.
- **Cost:** more full-length strips along open frontiers stay reserve until a neighbour grows and seam healing completes them. Remaining reserve is 22,094 m² against 11,480 m², about 0.3 % of the 7-region area (7.34 km²).

**Images.** Seed 6202, Manhattan DNA, east drag (-4096, 0) → (-2048, 0); identical cameras; construction off.

![Grid before](../../assets/screenshots/procedural-mini-world/growth-02a-a-grid-before.png)

*Before (G01E). Streets at the shared edge x = −2560, 1.2° off the region frame.*

![Grid after](../../assets/screenshots/procedural-mini-world/growth-02a-a-grid-after.png)

*After (G02A). The same view, grid snapped to 90°.*

![Overview before](../../assets/screenshots/procedural-mini-world/growth-02a-b-overview-before.png)

*Before (G01E). The three regions.*

![Overview after](../../assets/screenshots/procedural-mini-world/growth-02a-b-overview-after.png)

*After (G02A). The three regions.*

## 6. Files

- **`experiments/seed-terrain/NetworkGenerator.js`** (shared, opt-in): `GRID_G02A`, `withGridPolicy`, the snap in `gridStrategy`, and recording `snappedFromDeg` in the network orientation.
- **`experiments/directional-growth/GrowthSession.js`:** the `g02a` policy.
- **`scripts/measure-growth-02a-roads.mjs`** (new).

## 7. Remaining and Recommended

- **Adaptive connectors** keep their natural angles (12–45°), as they should.
- **Recommended:** a GROWTH-02B option to treat a frontier strip as a "provisional edge yard" (open space, not reserve). This is a morphology decision.
