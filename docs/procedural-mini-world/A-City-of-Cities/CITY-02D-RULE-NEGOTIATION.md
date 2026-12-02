# CITY-02D — Rule Negotiation

Status: **D2 passes for the transition region**, with one documented residual at the chunk edge where the growing city changes (see the end of this report). Pending human review. Related: [DNA influence field](./CITY-02D-DNA-INFLUENCE-FIELD.md) · [morphology comparison](./CITY-02D-MORPHOLOGY-COMPARISON.md) · [verification](./CITY-02D-VERIFICATION.md).

## One shared architecture

`experiments/city-02d/InfluenceSession.js` is a scripted copy of the PLAY-01E `HybridSession`; play-01e is not edited. Only three things differ:

- the field construction (the absolute influence model);
- the mixed-region trigger;
- the single-DNA adapter.

All geometry still comes from the shared generators, called exactly as in PLAY-01E:
- `negotiateNetwork`: the growing city's network plus the other DNA's network generated on the same terrain, combined by explicit per-edge operations;
- `hybridUrban`: blocks, parcels and buildings through the shared generators, with per-position rules;
- the G02c-02 vertical alignment;
- the G01B integrity gate.

There is no separate hybrid generator, and no city mesh is pasted in.

## C2. Numeric blending (where geometrically meaningful)

Parcel depth and frontage, coverage, height and floors come from `effectiveTraits` (the existing urban-DNA blend) at 16 levels of w per parcel or building position. Lane spacing runs from 100 m to 40 m with w. All outputs pass the existing building and parcel validation.

**Region c_-4_-1** (Manhattan base, Venice influence at most 0.16) keeps every street. Its blended rules still change the fabric, compared with pure Manhattan on the same chunk:

| | Pure Manhattan | Two-origin |
|---|---|---|
| Parcels | 1,953 | 1,723 |
| Buildings | 1,945 | 1,592 |
| Median height | 61.2 m | 36.0 m |
| Coverage | 0.773 | 0.729 |

**Region c_-4_-3** (Venice base) also differs from pure Venice: 892 against 1,030 parcels, and 746 against 854 buildings.

## C3. Topological negotiation (explicit legal operations, recorded)

| Operation | c_-4_-2 (Manhattan base, w from about 0.15 to about 0.85) |
|---|---|
| Keep base street (canonical grid unchanged; no rotation) | 168 |
| Adopt Venice street (only near real water, `wet ≥ 0.5`) | 32 |
| Adopt canal | 1 |
| Refuse inland Venice street | 13 |
| New junction at a legal angle | 18 |
| Stitch connector (dry, short) | 16; 5 refused (wet or crossing) |
| Venice lane subdividing a grid block (w ≥ 0.35) | 29; 4 refused (grade or water); 8 blocks too short |
| Refuse shallow crossing | 1 |

- **Never violated:** no vertex interpolation, no rotation of Manhattan primary streets, no road through water (the water and slope validators are never overridden).
- **Validity:** the region has 0 unresolved crossings, every building is valid, every parcel fronts a street, and it passed the integrity gate inside its growth step.

## C4. Verified hybrid blocks

81 blocks in `c_-4_-2` are bounded by kept Manhattan grid streets **and** Venice-adopted streets, lanes or stitches. Examples:

| Block | Centre (E / N) | Bounded by | Manhattan I / Venice I / w | Area | Parcels (median) | Buildings (median height) |
|---|---|---|---|---|---|---|
| `B0gue2hh0p0tkog` | −3,796 / 2,045 | kept, adopted, stitch | 0.486 / 0.482 / 0.831 | 5,287 m² | 33 (109 m²) | 28 (16.8 m) |
| `B10awavi0zpa69n` | −3,739 / 1,883 | kept, adopted, stitch | 0.596 / 0.360 / 0.377 | 12,173 m² | 34 (278 m²) | 29 (24.4 m) |
| `B0zg5tjp0vs71as` | −3,880 / 2,214 | kept, adopted, stitch | 0.372 / 0.611 / 0.836 | 9,964 m² | 35 (177 m²) | 32 (13.4 m) |

The same block form changes its grain with the measured influence: lots of 278 m² and 24 m buildings at Venice I 0.36, against 109–177 m² and 13–17 m at Venice I 0.48–0.61.

## C5. History preserved

- **Existing geometry:** committed roads, terrain, parcels and buildings never change because a DNA source appears. Founding Venice beside committed Manhattan chunks left their terrain and geometry signatures unchanged.
- **New growth:** it inherits the committed context: the parent's grid phase, its ports and its terrain.
- **No re-negotiation:** there is no implicit re-negotiation of old regions.

## Residual: the chunk edge where the base city changes

`c_-4_-2` is grown by Manhattan and `c_-4_-3` by Venice. Measured across their shared edge (N 2,560, 110 m windows):

| N (m) | Region | Street orientation | Median lot | Median frontage | Median height | Lots in window |
|---|---|---|---|---|---|---|
| 2,240 | c_-4_-2 | 0.775 | 198 m² | 10 m | 17.0 m | 228 |
| 2,400 | c_-4_-2 | 0.744 | 167 m² | 10 m | 13.5 m | 196 |
| 2,500 | c_-4_-2 | 0.755 | 153 m² | 10 m | 13.4 m | 246 |
| 2,620 | c_-4_-3 | 0.630 | 171 m² | 9 m | 13.3 m | 41 |
| 2,720 | c_-4_-3 | 0.515 | 152 m² | 8 m | 9.9 m | 61 |
| 2,880 | c_-4_-3 | 0.304 | 136 m² | 8 m | 9.9 m | 134 |

- **Continuous:** grain is continuous across the edge (lot size, frontage, height).
- **Gradual:** street orientation declines gradually (0.76 → 0.30 over about 600 m).
- **Remaining switch:** street *density* drops at the edge. The Venice-base chunk adopts no grid streets: Manhattan's influence there is at most 0.16, below PLAY-01E's adoption threshold. The Manhattan-base chunk keeps every grid street up to its edge (PLAY-01E rule `keepAllBase`).

Removing this residual needs shared-interface changes, which were **not** made because they cannot be isolated inside play-01e's frozen rules:

1. **Negotiation rules as a parameter.** `negotiateNetwork({ …, rules })` would accept a `RULES` override, a versioned per-world policy, so that a grid base may yield secondary streets where the absolute secondary influence exceeds about 0.8. A canal-city base could also adopt grid streets by absolute, not relative, influence.
2. **A mixed-DNA seam rule** in `directional-growth/seamHealing.js`: `reproduces()` accepts a seam whose two regions were generated under the same recorded influence policy, so blocks cut by the edge can be rebuilt from both regions.

Both are additive, opt-in and versionable, like the CITY-02A/02B hooks.
