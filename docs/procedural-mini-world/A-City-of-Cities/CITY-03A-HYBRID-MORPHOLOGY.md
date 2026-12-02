# CITY-03A — Real Hybrid Morphology

Pending human review. Not committed, pushed, merged or deployed.

Related: [unique DNA origins](./CITY-03A-UNIQUE-DNA-ORIGINS.md) · [encounter stability](./CITY-03A-ENCOUNTER-STABILITY.md) · [DNA decay](./CITY-03A-DNA-DECAY.md) · [verification](./CITY-03A-VERIFICATION.md).

## Where continuity was lost (D1)

| Stage | Before CITY-03A | Finding |
| --- | --- | --- |
| Candidate selection | influence sampled at the chunk **centre**; one dominant DNA; chunks of the other DNA, or of none, refused | **The hard switch.** The growing city never entered the area where the other DNA dominates, so mixed regions were thin and the cities stopped near the midline. |
| Region policy | CITY-02D `policyFor`: 81 samples; a transition policy whenever both DNAs reach 0.05 somewhere in the region | continuous; not the cause |
| Network | PLAY-01E `negotiateNetwork` per street (keep, adopt, lane, stitch, junction), driven by `w(p)` | continuous per position; only reached when growth was allowed |
| Blocks, parcels, buildings | `hybridUrban` with per-position trait levels from the same `w(p)` | continuous; not a single preset |
| Base network | the growing city's base network inside each region | a region-level choice by growth history (which city grew it), kept by design |
| Seams | refused between different cities, different base DNA, or mixed Local DNA | explicit; see below |
| Policy snapshots | one snapshot per region, used by network, blocks, parcels, buildings and Touch/Pull | consistent |

So the loss of continuity was at candidate selection, not inside the generators. CITY-03A removes the chunk-centre refusal (see [encounter stability](./CITY-03A-ENCOUNTER-STABILITY.md#fixes-smallest-safe-corrections-city-03a-world-only)), and the existing per-position negotiation then reaches the whole transition.

## Shared local policy snapshot (D2)

Every negotiated region stores one deterministic snapshot in its growth context (`growthContext.hybrid`), with no new object type:
- **Versions:** `PLAY-01E/negotiation-v2 + CITY-02D/dna-influence/v1`.
- **Origins and parameters:** the sources (origin ids, DNA, positions) and the CITY-03A parameters.
- **Roles:** primary = the city that grew the region (growth provenance), secondary = the other DNA.
- **Growth history:** the parent side (the direction growth arrived from).
- **Influence:** the maximum absolute influences in the region.

Effective values are sampled from this snapshot per position, as `w(p)` with its geometric share, water term and history term. They feed:
- the network (keep, adopt, lane, stitch and junction rules);
- blocks (via the negotiated network);
- parcels and buildings (trait levels per position);
- Touch and Pull on the region (`InfluenceSession.context`).

The trace records the snapshot of every committed region. Terrain is not DNA-driven during growth: it comes from origin-first terrain events at founding (CITY-02D).

## Real network negotiation (D3)

Operations recorded per region in co-growth world C (Manhattan grew all three chunks below):

| Region | Influence at centre (M / V) | Kept Manhattan streets | Venice streets adopted | Canals adopted | Junctions | Stitches | Lanes | Refused |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| c_-4_1 | 0.93 / 0.27 | 158 | 29 | 1 | 13 | 13 | 1 | 1 shallow crossing, 3 stitches |
| c_-3_1 | 0.63 / 0.63 | 160 | 26 | 1 | 28 | 27 | 33 | 13 inland Venice streets, 1 duplicate, 4 lanes |
| c_-2_1 | 0.27 / 0.93 | 147 | 20 | 2 | 10 | 10 | 90 | 25 inland Venice streets, 2 no-access, 16 lanes |

- **Manhattan grid unchanged:** primary streets are kept, never rotated. The core's primaries stay exactly north-aligned (Node `manhattan-canonical`).
- **Venice streets need water:** a Venice street is adopted only where it meets valid junctions and water context, and inland Venice streets are refused.
- **Lanes subdivide blocks:** more lanes are added where the Venice share is higher.
- **No invalid geometry:** no water or slope violation and no street crossing (0 crossings in every region).

## Block and parcel organisation (D4)

Pure Manhattan (A), pure Venice (B) and co-growth (C) on the same chunks and World Seed. Each window is 300 x 300 m on the line between the cores.

| Window | Influence M / V | A: roads (orientation), parcel P50, coverage, height P50 | C: roads (provenance), parcel P50, coverage, height P50 | B |
| --- | --- | --- | --- | --- |
| t = 0.333, c_-4_1 | 0.93 / 0.27 | 22 (1.00), 391 m², 0.97, 39.6 m | 22 (22 kept), 333 m², 0.77, 31.7 m | Venice could not grow here |
| t = 0.5, c_-3_1 | 0.63 / 0.63 | 16 (1.00), 419 m², 0.76, 28.8 m | 41 (25 kept, 9 adopted, 4 lanes, 3 stitches; orientation 0.90), 223 m², 0.65, 20.7 m | refused (network) |
| t = 0.667, c_-2_1 | 0.27 / 0.93 | 12 (1.00), 424 m², 0.80, 32.4 m | 46 (24 kept, 13 adopted, 6 lanes, 3 stitches; orientation 0.66), 157 m², 0.61, 13.4 m | 12 (orientation 0.43), 150 m², 0.52, 6.6 m |

- **The geometry moves with the field:** across the transition, parcel size, height and coverage move from Manhattan's values toward Venice's, and street orientation concentration drops as Venice streets and lanes are added.
- **Same terrain where compared:** terrain signatures are identical in A and C for c_-4_1 and c_-3_1 (Node `geometry-responds`). For c_-2_1 the terrain differs, because Venice's founding terrain event reaches its corner, so that window is reported, not compared.
- **No noise added:** every difference comes from the negotiated network and the per-position traits.

## Hybrid blocks (D6)

A hybrid block is a block bounded both by kept streets of the growing DNA (Manhattan) and by streets adopted or subdivided under the other DNA's rules, whose parcels and buildings were generated with the blended weight at its position.

| Region | Hybrid blocks | Example block | Bounded by | Influence (M / V, w) | Parcels (P50) | Buildings (height P50) |
| --- | --- | --- | --- | --- | --- | --- |
| c_-4_1 | 27 | B0jp3l4w0o15r21, 1,665 m² | kept, adopted, stitch | 0.81 / 0.41, w 0.64 | 7 (183 m²) | 7 (24 m) |
| c_-3_1 | 107 | B0o2f2iq17f8f5b, 5,768 m² | kept, lane | 0.34 / 0.88, w 0.72 | 19 (205 m²) | 18 (16.9 m) |
| c_-2_1 | 164 | B03h9fyh1u442n8, 3,800 m² | kept, lane | 0.08 / 1.00, w 0.92 | 16 (147 m²) | 13 (10 m) |

Validity of these regions (Node `hybrid-block`):
- 0 invalid buildings (footprint inside its parcel, terrain and shoreline);
- 0 street crossings;
- 0 parcels without street frontage;
- 0 duplicate building ids across all regions and seams;
- provenance from both policies on every hybrid block.

| Pure Manhattan (A) | Pure Venice (B) | Co-growth (C) |
| --- | --- | --- |
| ![A](../../assets/screenshots/procedural-mini-world/city-03a-e-compare-a-compare.png) | ![B](../../assets/screenshots/procedural-mini-world/city-03a-e-compare-b-compare.png) | ![C](../../assets/screenshots/procedural-mini-world/city-03a-e-compare-c-compare.png) |

The comparison captures are normal geometry, without DNA colours, on the same view of the transition.

![Transition in City View](../../assets/screenshots/procedural-mini-world/city-03a-d-transition-city-view-after.png)

## Seam behaviour

Seam outcomes in the co-growth world (`encounter-first` order, 15 seams), each classified by the tracer:

| Class | Count | Meaning |
| --- | --- | --- |
| unsupported mixed topology | 10 | a region uses the hybrid rule, which the public seam generators cannot reproduce; the reproduction gate refuses the seam (G01E), and the gate is kept |
| genuine urban boundary | 4 | the regions belong to different cities |
| compatible fragments healed | 1 | single-DNA regions of one city |
| base-DNA boundary or invalid fragments | 0 | none in this run |

**Consequence:** blocks crossing a chunk edge inside a negotiated area are not completed. They end at the region edge, as in CITY-02D.

**Required interface (not built; it would rewrite the shared seam planner):**
1. `planSeam` must accept the stored region policy snapshot (`growthContext.hybrid`) of both regions.
2. It must regenerate the window network through `negotiateNetwork`, and the window's parcels and buildings through `hybridUrban`, with one window field sampled from the same sources.
3. The reproduction gate must compare against the hybrid generator chain rather than the public single-DNA chain.

Until then, the refusal is the correct behaviour.

## Gate C

At least one verified block group contains authoritative geometry materially shaped by both DNA policies: 298 hybrid blocks in three regions, valid, with provenance from both DNAs.

**Gate C passes.** The remaining limitation is the seam completion between negotiated regions.
