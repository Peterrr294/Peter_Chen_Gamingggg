# CITY-02D — Morphology Comparison

Status: measured on committed geometry; pending human review. Related: [rule negotiation](./CITY-02D-RULE-NEGOTIATION.md) · [verification](./CITY-02D-VERIFICATION.md).

**Fixed setting:**
- World Seed 6202, identical origin positions: Manhattan at chunk (−4, 0), Venice at chunk (−4, −4), anchors at chunk centres;
- 1,024 m chunks along x = −4,096;
- every world built through the same events (Node evidence).

**The three worlds:**
- **A · pure Manhattan:** only Manhattan founded; it grows (−4, −1) and (−4, −2). Growing (−4, −3) is not a candidate.
- **B · pure Venice:** only Venice founded; it grows (−4, −3) and (−4, −2).
- **C · two origins:** both founded first. Manhattan grows (−4, −1), Venice (−4, −3), then Manhattan (−4, −2).

## Same chunk, three developments: c_-4_-2 (the midpoint)

| | A · pure Manhattan | B · pure Venice | C · two origins |
|---|---|---|---|
| Streets / km / canals | 168 / 17.3 / 0 | 65 / 6.5 / 1 | 353 / 22.3 / 1 |
| Street provenance | 168 grid | 65 Venice | 247 kept grid, 61 adopted Venice, 16 stitches, 29 lanes |
| Orientation concentration | 0.998 | 0.282 | 0.877 |
| Junctions / dead ends | 68 / 55 | 31 / 21 | 167 / 50 |
| Blocks (median) | 82 (12,197 m²) | 33 (164 m²) | 131 (5,950 m²) |
| Parcels (median, frontage) | 1,820 (413 m², 14 m) | 919 (149 m², 8 m) | 2,259 (211 m², 11 m) |
| Buildings (median height, coverage) | 1,816 (36.0 m, 0.774) | 766 (9.9 m, 0.524) | 1,993 (20.6 m, 0.657) |

C is neither preset:
- the grid continues with its canonical north–south and east–west streets;
- Venice streets enter only along real water, and lanes cut grid blocks;
- the block size is about half of A's, the lots are between A and B, and the heights are between A and B.

## The neighbouring chunks

| Chunk | A | B | C |
|---|---|---|---|
| c_-4_-1 | 146 streets; 1,953 parcels; height 61.2 m; coverage 0.773 | — | 146 streets (same network); 1,723 parcels; height 36.0 m; coverage 0.729 (Venice I up to 0.16 changes the rules, not the topology) |
| c_-4_-3 | — | 96 streets, 7 canals; 1,030 parcels; 854 buildings | 96 streets, 7 canals; 892 parcels; 746 buildings (Manhattan I up to 0.16) |

## Five analytical windows (500 × 300 m along x = −4,096, world C)

| View | N (m) | Manhattan I / Venice I | Street km/km² · orientation | Provenance | Junctions /km² | Block p50 | Lot p50 | Height p50 | Coverage |
|---|---|---|---|---|---|---|---|---|---|
| Manhattan core | 0 | 1.00 / 0 | 19.7 · 1.000 | 19 grid | 40 | 12,197 m² | 413 m² | 97.2 m | 0.81 |
| Manhattan-dominant transition | 1,150 | 0.99 / 0.01 | 19.7 · 1.000 | 19 grid | 40 | 12,197 m² | 404 m² | 36.0 m | 0.77 |
| Mixed encounter | 2,048 | 0.50 / 0.50 | 32.9 · 0.824 | 43 grid, 12 Venice, 6 lanes | 180 | 5,950 m² | 211 m² | 20.7 m | 0.65 |
| Venice-dominant transition | 2,950 | 0.01 / 0.99 | 14.1 · 0.553 | 27 Venice | 87 | 163 m² | 138 m² | 9.9 m | 0.57 |
| Venice core | 4,096 | 0 / 1.00 | 4.6 · 0.908 | 4 Venice | 7 | 5,884 m² | 143 m² | 13.2 m | 0.51 |

These are analytical sample locations, not generation bands. Influence changes continuously between them.

**What changes:**
- Lot size and building height fall steadily from the Manhattan core toward Venice.
- Street density and junction density peak in the mixed window, where both DNAs' streets coexist.
- Orientation falls from 1.0 (grid) to about 0.3–0.6 (organic).

**Two caveats:**
- The Venice core window is sparse: few streets, and one large leftover block.
- Where the base city changes, street density drops at the chunk edge (see the [rule negotiation residual](./CITY-02D-RULE-NEGOTIATION.md#residual-the-chunk-edge-where-the-base-city-changes)).

| | |
|---|---|
| ![Manhattan core](../../assets/screenshots/procedural-mini-world/city-02d-view-1-manhattan-core.png) | ![Manhattan-dominant transition](../../assets/screenshots/procedural-mini-world/city-02d-view-2-manhattan-transition.png) |
| ![Mixed encounter region](../../assets/screenshots/procedural-mini-world/city-02d-view-3-mixed.png) | ![Venice-dominant transition](../../assets/screenshots/procedural-mini-world/city-02d-view-4-venice-transition.png) |
| ![Venice core](../../assets/screenshots/procedural-mini-world/city-02d-view-5-venice-core.png) | ![Both cities after growing toward each other](../../assets/screenshots/procedural-mini-world/city-02d-two-cities-after.png) |

All views are from the browser world (same origins, the same three growth chunks), at 1.2 px/m at E −4,096, without DNA colours.
