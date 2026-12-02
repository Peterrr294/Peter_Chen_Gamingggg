# LAB-01A.1 O/D Measurement Protocol

- **Date:** 2026-11-16.
- **Research question:** *Who is the bridge for? How does the location of origin and destination affect the accessibility consequences of different bridge placements?*
- **Status of this page:** sections 1–5 were **registered before any route of this protocol was computed**. Results are in section 6 and in the dataset [LAB-01A1-OD-DATASET.json](./LAB-01A1-OD-DATASET.json). The runner is `scripts/run-lab-01a1-od.mjs`.
- **Prior knowledge, disclosed:** the LAB-01A supplementary check had already routed five mirrored pairs (x = 1950, 1990, 2030, 2070, 2110). The anchor rule below does not use those results or the P1 / P2 anchors.

## 1. Anchor Selection Rule (registered)

1. **Corridor:** the K1 designer canal centreline, mouth (2090, 1212) → (1990, 1215) → (1860, 1225), arc length 230.43 m.
2. **Longitudinal positions:** the centres of the three equal thirds of K1 by arc length (1/6, 1/2, 5/6). Each anchor stands for one third of the corridor: East (mouth), Centre, West (inland end).
3. **Bank offset:** 30 m north (−z) and 30 m south (+z) of the centreline point, in fixed world coordinates. This is the offset of the historical O / D (2030, 1184) / (2030, 1244) around K1.
4. **No adjustment:** anchors are never moved toward a road, a bridge or a better result. An anchor that does not snap is reported as invalid for that scenario.

| Anchor | Third | Arc position | Centreline point | World coordinates |
| --- | --- | --- | --- | --- |
| N-E | East (mouth) | 38.4 m | (2051.6, 1213.2) | (2051.6, 1183.2) |
| N-C | Centre | 115.2 m | (1974.9, 1216.2) | (1974.9, 1186.2) |
| N-W | West (inland) | 192.0 m | (1898.3, 1222.1) | (1898.3, 1192.1) |
| S-E | East (mouth) | 38.4 m | (2051.6, 1213.2) | (2051.6, 1243.2) |
| S-C | Centre | 115.2 m | (1974.9, 1216.2) | (1974.9, 1246.2) |
| S-W | West (inland) | 192.0 m | (1898.3, 1222.1) | (1898.3, 1252.1) |
| H-O / H-D | historical pair (kept as the 10th comparison) | — | — | (2030, 1184) / (2030, 1244) |

## 2. Pairs

The 9 north-to-south combinations (N-E, N-C, N-W) × (S-E, S-C, S-W), plus the historical pair H. That gives 10 pairs × 6 scenarios = 60 routes.

## 3. Route Measurement (registered)

- **Algorithm:** `landRoute` of `experiments/hybrid-dual-mobility/scenario.js`, the route measure validated in HYBRID-05 to HYBRID-12, unchanged.
  - It snaps each anchor to the nearest point of a land road (≤ 40 m, `SCENARIO_RULES.snapMaxM`).
  - It then finds the Dijkstra shortest path on the generated RoadGraph, bridges included.
- **Recorded per route:**
  - world coordinates, snapped road points and snap offsets;
  - reachability, with the reason when not reachable;
  - network distance (snap → snap) and door-to-door distance (+ both snap offsets);
  - the path polyline and the bridges used;
  - scenario and seed.
- **Validity:** an anchor farther than 40 m from every land road is **invalid** (flagged, not moved). A pair whose snapped points lie on different land components is **unreachable**.
- **Snap stability:** for each anchor, the snapped point must be the same within 1 m in all six scenarios. If it moves, the pair is flagged "access changed by the crossing", because the comparison then measures a different street.
- **Program invariance:** for each crossing, every route must have the same network distance under S0 and S1. Any difference is a failure to investigate.

## 4. Comparison Conventions (registered)

These are reporting conventions, not value judgements.

- **Effect of a crossing:** its network distance minus the X0 network distance of the same pair (negative = shorter).
- **P1 versus P2 on a pair:** a difference counts as an **advantage** only when |d(P1) − d(P2)| ≥ 10 m **and** ≥ 10 % of the shorter route. Otherwise it is reported as **no meaningful difference**.
- **No ranking:** no score, sum, mean advantage or overall preferred bridge is computed.

## 5. Geometric Change Tolerances (registered)

Each crossing city is compared with the **matching no-bridge city** (X0 with the same program), never with the other crossing. This avoids compounded perturbations.

| Class | Lots | Buildings |
| --- | --- | --- |
| Identical | Polygon matched within 0.05 m (the `geometryDiff` rule) | Same |
| Negligible shift | Same vertex count, largest vertex shift 0.05–0.25 m, area change < 1 m² | Same footprint vertex count, shift ≤ 0.25 m, height change ≤ 0.1 m |
| Meaningful change | Largest vertex shift > 0.25 m, or a vertex-count change, or an area change ≥ 1 m², or no counterpart (added / removed) | Shift > 0.25 m, or height change > 0.1 m, or added / removed |

- A counterpart is the lot (or building) of the other city with the nearest centroid within 2 m.
- Parcel or block **ids are never used** as evidence of geometric change. Id-only changes are counted separately.
- Program-lot impact is measured by 0.25 m raster overlap with the 16 reference K1 program lots (as in LAB-01A).

## 6. Results (written after the run)

### 6.1 Validity checks

| Check | Result |
| --- | --- |
| The six states are the LAB-01A states | 6 of 6 geometry hashes and signatures equal to `LAB-01A-SCENARIO-MATRIX.json` |
| Reproducibility | 60 of 60 routes identical on a second, independent generation of each city |
| Anchors valid (snap ≤ 40 m) | 8 of 8 in all six scenarios; offsets 3.2–18.6 m |
| Snap stability across scenarios | 8 of 8, spread 0 m (no crossing moves any access point) |
| Program invariance (S0 = S1) | Network distance and route polyline identical for all 30 pairs × crossings |
| Geometry change identical under S0 and S1 | P1 yes, P2 yes |
| Protected files | 95 of 95 unchanged |

Snapped access points (identical in all scenarios):

| Anchor | Snapped point | Offset |
| --- | --- | --- |
| N-E | (2051.6, 1180.0) | 3.2 m |
| N-C | (1990.0, 1186.2) | 15.1 m |
| N-W | (1896.0, 1180.0) | 12.3 m |
| S-E | (2050.6, 1225.0) | 18.3 m |
| S-C | (1974.0, 1229.2) | 17.0 m |
| S-W | (1897.3, 1233.5) | 18.6 m |
| H-O / H-D | (2030.0, 1180.0) / (2029.0, 1226.2) | 4.0 / 17.9 m |

### 6.2 Network distance (m) per pair (identical under S0 and S1)

| Pair | Straight | X0 | P1 | P2 | P1 − P2 | Convention (section 4) | C2 used by P1 / P2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| N-E > S-E | 60.0 | 441.9 | **83.2** | 167.6 | −84.4 | P1 shorter | yes / yes |
| N-E > S-C | 99.3 | 365.1 | 159.9 | 154.6 | +5.3 | no meaningful difference | yes / yes |
| N-E > S-W | 168.1 | 288.3 | 236.7 | 231.4 | +5.3 | no meaningful difference | yes / yes |
| N-C > S-E | 95.6 | 374.1 | 121.8 | **99.8** | +22.0 | P2 shorter | yes / yes |
| N-C > S-C | 60.0 | 297.3 | 198.5 | **86.8** | +111.7 | P2 shorter | yes / yes |
| N-C > S-W | 101.0 | 220.5 | 220.5 | **163.6** | +56.9 | P2 shorter | no / yes |
| N-W > S-E | 161.6 | 293.6 | 293.6 | 279.7 | +13.9 | no meaningful difference (< 10 %) | no / yes |
| N-W > S-C | 93.8 | 216.8 | 216.8 | 216.8 | 0 | no meaningful difference | no / no |
| N-W > S-W | 60.0 | 140.0 | 140.0 | 140.0 | 0 | no meaningful difference | no / no |
| H (historical) | 60.0 | 398.7 | 126.4 | 124.4 | +2.0 | no meaningful difference | yes / yes |

Door-to-door distances (plus both snap offsets) are in the dataset (`routes.<scenario>.<pair>.completeM`), as are the path polylines.

### 6.3 Geometry against the matching no-bridge city (tolerances of section 5)

| | Lots meaningful | Lots negligible | Id-only lots | Buildings meaningful | Program-lot overlap | Road / deck added |
| --- | --- | --- | --- | --- | --- | --- |
| P1 vs X0 (S0 and S1 identical) | 1: lot at (2042.4, 1238.8), 119 m², 8 → 9 vertices, +0.75 m² | 0 | 18 | 2: towers at (2042, 1239) and (2049, 1237), height unchanged (97.2 / 93.6 m), footprints shifted ≤ 1 m | 0 m² | 8 m / 15 m |
| P2 vs X0 (S0 and S1 identical) | 0 | 0 | 17 | 0 | 0 m² | 9 m / 15 m |

### 6.4 Reading

- **Where P1 is shorter:** only for the trip between the two east (mouth) anchors (83.2 vs 167.6 m).
- **Where P2 is shorter:** for every trip from the centre of the north bank to the south bank (by 22.0, 111.7 and 56.9 m).
- **Where neither matters:** the west anchors lie near the inland end of K1, where land routes pass around the canal. Two trips there use no C2 at all. Mixed east / west trips differ by about 5 m.
- **Endpoint dependence:** yes, strongly. The historical pair at x = 2030 sits between both anchors and shows only 2.0 m.
- **Geometry:** each crossing adds about 15 m of deck and 8–9 m of road. P1 re-cuts one lot and shifts two buildings by up to 1 m; P2 changes nothing beyond its road and deck. Neither touches a programmed lot.
- **Within the model only:** these are road-network distances between fixed points on one site and seed. They are not walking times, they say nothing about who makes these trips, and they do not rank the bridges.
