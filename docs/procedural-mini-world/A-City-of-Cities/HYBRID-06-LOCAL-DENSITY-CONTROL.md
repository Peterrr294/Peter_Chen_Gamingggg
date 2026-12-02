# HYBRID-06 Local Density Control

- **Date:** 2026-11-15.
- **Status:** Implemented and verified:
  - `scripts/verify-hybrid-06.mjs`: 19 of 19;
  - regressions on the final code: HYBRID-01 16/16, 01.5 16/16, 01.5b 12/12, CORE-01 20/20, 02 22/22, 02B 23/23, 03 18/18, 04 17/17, 05 18/18, 05.1 20/20 (evidence `hybrid-<task>-regression-after-06.json`);
  - `npm run build` passes.

  Pending review.
- **Git:** not committed. Not deployed.
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/hybrid-06.json`.
- **Snapshot:** `../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-06/`. The 95 protected files are unchanged (P1); the building, parcel, block and network generators are not modified.
- **Principle:** the designer controls local development intensity; the City DNA rule (Manhattan or Venice) controls how it is built.

## 0. Historical Regression Audit (HYBRID-01.5 check 12)

**Verdict:** an **outdated expected signature after a legitimate metadata-only change**. It is not a geometry change and not a functional regression.

| Evidence | Result |
| --- | --- |
| All 167 non-signature, non-timing refine-off fields of `verify-hybrid-01-5`, five scenarios, after CORE-01 vs after HYBRID-05.1 (lengths, components, bridges, shared nodes, buildings in water, parcel / building counts) | identical |
| Refine-off blocks / parcels / buildings signatures | identical to HYBRID-01: E5CEF26C / 607DC5E4 / 85A9E86F |
| Refine-off network signature, source snapshots (scratch copies, correct archives) | pre-HYBRID-02: 9DDC91B1 · pre-HYBRID-02B: 9DDC91B1 · pre-HYBRID-03: **57509F68** |
| What the network signature hashes (`NetworkGraph.finalize`) | nodes plus every edge field except points, **including the `source` text** |
| HYBRID-02B change | stable bridge identities as `#B=<id>` / `#A=<id>` tags in the edge `source` (21 approach edges in the refine-off city) |
| Current network with those tags removed | **9DDC91B1**, the recorded HYBRID-01 value, exactly |

- **What was done:** check 12 keeps the original expected value 9DDC91B1. It now compares the network signature **without the identity tags**, still requires blocks, parcels and buildings to match exactly, and prints the raw signature in its detail. The original HYBRID-01.5 evidence is preserved; the audited run is saved as `evidence/hybrid-01-5-regression-after-06-audit.json`.
- **Correction:** the HYBRID-05.1 report first stated that the pre-HYBRID-02 snapshot already gave 57509F68. That was wrong: the bisect used the wrong archive name, so it ran current files. The 05.1 report, NEXT_SESSION and the log are corrected.

## 1. Density Architecture

**What the existing generators really expose:** each step has a per-location hook from 07.1 City Influence, and both are already used by other consumers:

| Generator | Hook | Parameter | Spatial meaning |
| --- | --- | --- | --- |
| BuildingGenerator | `ruleAt(x, z)` at the parcel centroid | `occupancy` | `random < occupancy` decides whether a lot is built (building count) |
| | | `maxDepth` | footprint depth from the street (coverage, where lots are deep enough) |
| | | `floors [min, max]` | floor count from the centre / road / area mix (height, floor area) |
| ParcelGenerator | `targetAt(x, z)` at a frontage run's midpoint | `targetFrontage` | lot width along the street (lot count and size) |

**Density field (`densityField.js`, pure):**

- **Strokes:** world-space design inputs `{ x, z, r, s }` (integer metres, signed strength in 0.05 steps, at most 40).
- **Field:** `d(x, z) = clamp(Σ s·(1 − (dist/r)²)², −1, 1)`, quantised to 0.05. A sum, so independent of painting order.
- **Modulation:** the DNA rule is modulated, never replaced:
  - occupancy: `o + (1 − o)·d` (d > 0) or `o·(1 + d)` (d < 0);
  - `maxDepth × (1 + 0.5 d)`;
  - max floors `× (1 + 0.5 d)` (the DNA's floor height kept);
  - sparser only: lot frontage `× (1 + 0.6 |d|)`.
- **No density:** with d = 0 the DNA rule object itself is used, so cities without density are bit-identical to HYBRID-05.1.
- **Why "denser" does not narrow lots:** tested, it backfired. On the shallow lots of this cell (about 8 m deep), narrower lots fall below the DNA minimum area (50 m²) and are rejected: 17 lots became 14. Lowering the DNA minimum would bend its validity rules, so it is not done.

**Stability:**

- each lot keeps its HYBRID-05.1 anchor random draw, so on unchanged lots raising density only adds buildings and lowering it only removes them (N5: lost 0 / gained 0);
- roads, canals, water and bridges are generated before density is read, so they cannot change (N2).

## 2. Edit Density (page)

- **Mode:** "Edit Density".
- **Brush:** Increase / Decrease / Reset to Procedural (erases the strokes under the brush); brush radius 20–160 m; strength 0.1–1. Click or drag (a stroke every half radius); Clear all density.
- **Lightweight preview:** the lots of the applied city under the draft field are tinted (green denser, red sparser), with stroke outlines and a count. **Nothing is generated while painting** (0–0.1 ms per stroke).
- **Apply:** the worker generates the city with the strokes. A density-only change reuses the cached blocks (and everything before them) and regenerates lots and buildings with the same functions. This path equals a full generation exactly (N7).
- **Undo, Reset, Save / Load State, scenarios:** density is part of the draft key (only when present, so earlier keys are unchanged), of Save State (`density`), of the scenario snapshot and its label ("density +1 / −2"), of Restore and of Verify (regeneration from scratch).
- **Compare:** shows new / removed buildings and, new in HYBRID-06, **buildings whose height changed** on the same footprint (amber). The metric table adds density strokes and cell footprint / floor area.

## 3. Experiments (seed 6202, cell (2, 1), K1, C1 at (1950, 925); measured inside the brush, same region for A)

- **A:** procedural density baseline.
- **B:** Increase, stroke (2012, 1068), r 60 m, +0.8: near the Manhattan grid and the main road; the area with the most vacant lots found by a scan.
- **C:** Decrease, strokes (1935, 1218) and (2035, 1214), r 55 m, −0.8: along the K1 waterfront.

| Inside the brush | A (B region) | **B** | A (C region) | **C** |
| --- | --- | --- | --- | --- |
| Lots | 34 | 34 | 38 | **30** (wider) |
| Buildings | 28 | **29** | 31 | **21** |
| Footprint area | 3,512 m² | 3,576 m² | 3,753 m² | **3,339 m²** |
| Site coverage (footprint ÷ lot area) | 0.704 | 0.716 | 0.710 | **0.634** |
| Floor area (footprint × floors) | 94,649 m² | **107,670 m²** | 88,738 m² | 73,725 m² |
| FAR (floor area ÷ lot area) | 18.96 | **21.57** | 16.78 | **14.00** |
| Mean floors | 26.5 | **30.0** | 23.6 | 22.1 |
| Mean footprint | 125 m² | 123 m² | 121 m² | **159 m²** |

| Geometric changes against A | B | C |
| --- | --- | --- |
| Buildings removed / added / new height only | 0 / 1 / 26 | 36 / 27 / 3 |
| Lots removed / added | 0 / 0 | 47 / 40 |
| **Changes outside the brush** | **0** | 8 removed / 9 added, at most **24 m** beyond the brush edge |
| Roads, bridges, canal, water | unchanged | unchanged |
| Whole cell: buildings / footprint / floor area | 1,213 → 1,214 / 128,367 → 128,430 m² / +13,021 m² | 1,213 → 1,204 / 128,367 → 128,124 m² / −11,116 m² |
| Apply (worker, blocks reused) / full generation | 1.55 s / 2.45 s | 1.47 s / 2.52 s |
| Apply in the page (click to city) | 1.94 s | 1.96 s |

**Reading the results:**

- **B:** the lots near the Manhattan grid were already almost fully built (coverage 0.70; only one more lot qualified). Denser development therefore shows mainly as **height**: 26 buildings taller, FAR +14 %. That is the Manhattan DNA's vertical expression.
- **C:** shows the horizontal response: fewer, wider lots and fewer, larger buildings (mean footprint +31 %), coverage −11 %, FAR −17 %.
- **Spill in C:** the parcel generator takes a frontage run's target at the run's midpoint, so a run crossing the brush edge is re-cut as a whole. That is the source of the 17 changes outside the brush, all within 24 m of its edge.
- **DNA kept** (N6):
  - no building above 48 floors (Manhattan 32 × 1.5); B's tallest is 41;
  - the Venice-zone mean height is unchanged (3.2 floors), and Manhattan stays more than twice as tall on average (21.3–21.6 floors);
  - both brushes lie within the Manhattan rule district (within 160 m of the main road), so the 729 Venice-zone buildings are unchanged in all three scenarios.

## 4. Tests (`scripts/verify-hybrid-06.mjs`, 19 of 19)

| # | Check |
| --- | --- |
| P0 | HYBRID-01.5 audit: tags removed → 9DDC91B1; blocks / parcels / buildings identical |
| N1 | No density = HYBRID-05.1 city exactly; earlier draft keys unchanged |
| N2 | Roads, canals, water, bridges unchanged; B and C valid (no building in water, no road in a building, no invalid lot) |
| N3 | B: more floor area and height inside the brush, never fewer buildings; 0 changes outside |
| N4 | C: fewer, larger buildings, lower coverage and FAR; outside changes within 40 m of the edge (measured 24 m) |
| N5 | Monotonic occupancy per unchanged lot |
| N6 | Manhattan / Venice expression recognisable |
| N7 | Deterministic: stroke order, repeated Apply, reused path = full generation |
| N8 | Snapshot carries density; regeneration from scratch identical |
| N9 | Density Apply reuses blocks, well under a full generation |
| P1 | Protected files unchanged |
| B1 | Page A = Node A |
| B2 | Painting stores a stroke and previews without generating |
| B3 | Apply = Node B (blocks reused) |
| B4 | Reset to Procedural erases; Decrease along K1 = Node C |
| B5 | Compare: building changes incl. height-only, no road / bridge / canal difference; page = Node |
| B6 | Restore B; Verify C from scratch; Save / Load State reproduces B in a new page |
| B7 | Undo, Edit Roads, Edit Canal, Reset |
| B8 | Performance (Apply ≤ 2.5 s, painting ≤ 5 ms, drag frames ≤ 50 ms); no browser errors |

**Bugs caught by the verifier during the task, all fixed:**

- Apply stayed disabled after painting: the bridge-preview readiness compared against the density-aware key; bridge previews now use a density-free key.
- A density scenario was treated as a duplicate of A: the scenario key lacked density.
- Verify regenerated without density.

## 5. Screenshots (same camera, 512 m study area)

| | |
| --- | --- |
| A · procedural | ![A](../../assets/screenshots/procedural-mini-world/hybrid-06-a-procedural-after.png) |
| Brush preview (Increase, r 60 m, 0.8): nothing generated yet | ![brush](../../assets/screenshots/procedural-mini-world/hybrid-06-b-brush-debug.png) |
| B · denser near the Manhattan grid | ![B](../../assets/screenshots/procedural-mini-world/hybrid-06-b-denser-after.png) |
| C · sparser along K1 | ![C](../../assets/screenshots/procedural-mini-world/hybrid-06-c-sparser-after.png) |
| Compare B against A (amber = new height) | ![B vs A](../../assets/screenshots/procedural-mini-world/hybrid-06-b-vs-a-compare.png) |
| Compare C against A | ![C vs A](../../assets/screenshots/procedural-mini-world/hybrid-06-c-vs-a-compare.png) |
| Scenario metrics | ![metrics](../../assets/screenshots/procedural-mini-world/hybrid-06-metrics-debug.png) |

## 6. Files

- **New:**
  - `experiments/hybrid-dual-mobility/densityField.js`: `DENSITY_RULES`, `normalizeDensity`, `densityAt`, `modulateRule`, `modulateTarget`, `densityMetrics`, `addStroke`, `eraseStrokes`;
  - `scripts/verify-hybrid-06.mjs`.
- **Changed (HYBRID only):**
  - `hybridGenerator.js`: `density` and `reuseUrban` inputs; the urban-stage cache (blocks); the lots + buildings stage with density through `targetAt` / `ruleAt`; render buildings carry floors, footprint area and parcel id.
  - `editModel.js`: density in the draft key only when present.
  - `hybridWorker.js`: density in generate and regenerate (from scratch).
  - `scenario.js`: height-only building changes.
  - `hybrid.js`, `index.html`, `hybrid.css`: Edit Density mode, brush, preview, Save / Load, scenarios, Compare.
  - `scripts/verify-hybrid-01-5.mjs`: check 12 audited (see section 0).

## 7. Limitations

- **Run-level spill:** sparser lot widening applies per frontage run (target at the run midpoint), so runs crossing the brush edge change up to 24 m outside it. Removing this needs a per-lot target in the shared parcel generator.
- **Headroom:** where lots are already fully built (most of this Manhattan zone), "denser" adds height and floor area rather than buildings. Narrower lots are not used because they fall below the DNA minimum area.
- **Experiments are in the Manhattan rule zone:** both brushes are within the main-road district, so the Venice response (occupancy 0.85, floors 2–6 → max 9, depth 14 m → up to 21 m) is implemented but not exercised by these experiments.
- **Scale:** FAR uses `floorsEstimate` from the building generator; heights are prototype DNA assumptions, not measured data (as in 05.1).
- **Not done:** no land use, no DNA mixing; HYBRID-07 is not started.
