# CITY-02D — Continuous DNA Influence Field

Status: implemented and verified; pending human review. Related: [origin-first terrain](./CITY-02D-ORIGIN-FIRST-TERRAIN.md) · [rule negotiation](./CITY-02D-RULE-NEGOTIATION.md) · [verification](./CITY-02D-VERIFICATION.md).

## Model (`experiments/city-02d/influence.js`, `CITY-02D/dna-influence/v1`)

Each founded origin provides:
- a stable id;
- a DNA policy id;
- world coordinates (its chunk-centre anchor);
- core and outer distances.

| Quantity | Definition |
|---|---|
| Absolute influence | `I_o(p) = 1 − smoothstep(coreM, outerM, \|p − origin\|)`, with coreM = 1,024 m (1 chunk) and outerM = 3,072 m (3 chunks) — versioned parameters |
| Strength | Sum of the absolute influences at p (origins of one DNA add up) |
| Relative composition | `I / strength`, only where strength ≥ 0.05; otherwise `null` |
| Dominant DNA | The DNA with the largest absolute influence, or `null` where nothing is significant |

The field is queryable at any world point and has nothing to do with chunk boundaries. Absolute strength and composition are stored separately: a 50/50 mix far from every city does not exist (`relative: null`), whereas the strong encounter midpoint is 0.50/0.50 at strength 0.99.

**At the minimum spacing** (4,096 m between anchors), each city's influence reaches the other half: there is a meaningful overlap zone 2 chunks wide.

## Measurements (Seed 6202; Manhattan anchor (−4,096, 0), Venice anchor (−4,096, −4,096); x = −3,896)

| N (m) | Manhattan I | Venice I | Strength | Venice share |
|---|---|---|---|---|
| 0 | 1.000 | 0 | 1.000 | 0 |
| 511.99 / 512.01 (chunk edge) | 1.000 / 1.000 | 0 / 0 | 1.000 | 0 / 0 |
| 1,024 | 0.9997 | 0 | 0.9997 | 0 |
| 1,535.99 / 1,536.01 (chunk edge) | 0.8366 / 0.8366 | 0.152 / 0.152 | 0.9886 | 0.1537 / 0.1538 |
| 2,048 | 0.4929 | 0.4929 | 0.9857 | 0.500 |
| 2,559.99 / 2,560.01 (chunk edge) | 0.152 / 0.152 | 0.8366 / 0.8366 | 0.9886 | 0.8462 / 0.8463 |
| 3,072 | 0 | 0.9997 | 0.9997 | 1 |
| 4,096 | 0 | 1.000 | 1.000 | 1 |

The largest jump across a chunk boundary over 0.02 m is below 1e-4. Far from both cities, at (8,000, 8,000), the strength is 0 and the composition `null`. One sample costs 0.73 µs.

## Where the generators read it

1. **Mixed-region trigger:** both DNAs reach absolute strength 0.05 somewhere in the chunk (9 × 9 samples). It replaces PLAY-01E's normalised 0.2 threshold.
2. **Negotiation field** (`influenceTransition` in `experiments/city-02d/InfluenceSession.js`): w(p) is the secondary DNA's share of the two absolute influences at p, shifted by real water context and by growth history near the parent edge (both as in PLAY-01E).

   It is sampled per base street midpoint, per secondary street midpoint, at every junction and stitch, per block (lane spacing) and per parcel or building position (traits in 16 levels).

   **Verified:** across 248 street, junction and stitch records in `c_-4_-2`, the stored w equals an independent recomputation within 0.0005 (the stored values are rounded). The geometric share equals the influence composition exactly (difference 0). Lane records (29) store their block-centre w, which ranges from 0.48 to 0.90.

3. **Single-DNA chunks** (the other DNA below 0.05 everywhere) get explicit weights `{ own: 1 }`. The previous refusal ("cross-DNA … not integrated") is replaced by a recorded `CITY-02D single-DNA region` outcome.
4. **Growth candidates** keep the CITY-02C rule: a city grows into chunks where its own DNA has the larger absolute influence at the chunk centre. Mixed chunks on either side are negotiated.

![Debug only: absolute Manhattan (blue) and Venice (green) influence](../../assets/screenshots/procedural-mini-world/city-02d-influence-debug.png)

Normal play shows no gradient colouring; the overlay appears only with `?debug=dna`.
