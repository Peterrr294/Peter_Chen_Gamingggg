# CITY-03A — Authoritative DNA Decay

Pending human review. Not committed, pushed, merged or deployed.

Related: [unique DNA origins](./CITY-03A-UNIQUE-DNA-ORIGINS.md) · [encounter stability](./CITY-03A-ENCOUNTER-STABILITY.md) · [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md) · [verification](./CITY-03A-VERIFICATION.md).

## Field

Policy `INFLUENCE_03A`, version `CITY-03A/dna-influence/v1` (`experiments/city-03a/policy03a.js`), evaluated by the CITY-02D field implementation (`influence.js`, unchanged):

- **Per-origin strength:** `I_o(p) = 1 - smoothstep(1,024 m, 4,096 m, |p - o|)` for every founded origin. It is continuous in world space and never sampled per chunk.
- **Stored separately:**
  - absolute influence per DNA and per origin (`perOrigin`);
  - total strength (confidence = min(1, strength));
  - relative composition (only where strength reaches 0.05);
  - the dominant DNA;
  - origin provenance (id, DNA, position).
- **No significant influence:** strength below 0.05 is reported as such; it is never normalised into a 50/50 mix. The documented baseline there: the growing city keeps its own DNA (growth provenance); no other DNA is assumed. No arbitrary choice of Manhattan or Venice is made.
- **Calibration:** the core of 1,024 m is one chunk and the outer radius of 4,096 m is four chunks. CITY-02D used 3,072 m. These are starting parameters, recorded in the world configuration.
- **When it applies:** after every founding, the world replaces the session's field with this one. It applies to regions generated afterwards; committed geometry never changes (Node `committed-unchanged`: founding Venice beside a grown Manhattan leaves all three Manhattan chunks' signatures identical).

## Samples

Line from the Manhattan origin (-5,120, 2,048) to the Venice origin (-1,024, 0), a spacing of 4.6 km, about 4.5 chunks:

| t | chunk | Manhattan | Venice | Venice share |
| --- | --- | --- | --- | --- |
| 0 | (-5, 2) | 1.000 | 0.000 | 0.000 |
| 0.167 | (-4, 2) | 1.000 | 0.023 | 0.023 |
| 0.25 | (-4, 2) | 0.996 | 0.119 | 0.107 |
| 0.333 | (-4, 1) | 0.929 | 0.268 | 0.224 |
| 0.417 | (-3, 1) | 0.799 | 0.446 | 0.358 |
| 0.5 | (-3, 1) | 0.631 | 0.631 | 0.500 |
| 0.583 | (-3, 1) | 0.446 | 0.799 | 0.642 |
| 0.667 | (-2, 1) | 0.268 | 0.929 | 0.776 |
| 0.75 | (-2, 1) | 0.119 | 0.996 | 0.893 |
| 0.833 | (-2, 0) | 0.023 | 1.000 | 0.977 |
| 1 | (-1, 0) | 0.000 | 1.000 | 1.000 |

- **Real overlap:** at the current spacing both DNAs exceed 0.27 absolute across about 1.5 km, from chunk (-4, 1) to (-2, 1), and reach 0.63 each at the midpoint. The transition spans several generation units: three chunks, and many streets, blocks and parcels inside each.
- **No chunk boundary:** the value changes by less than 1e-4 across every chunk edge on the line (0.02 m apart).
- **Far away:** at (9,000, -9,000), far from both origins, no influence is reported (strength 0, relative null).
- **Cost:** 0.75 µs per sample (Node, 200,000 samples). The growth path samples 81 points per candidate region to decide whether a transition policy applies (CITY-02D `policyFor`), and the negotiation samples per street, block, parcel and building.

## How the field reaches the generators

Once a region contains both DNAs above 0.05, the policy snapshot stored in the chunk's growth context (primary = the growing city, secondary = the other DNA, parent side, sources, parameters, maximum influences) drives the per-position weight `w(p)`. This is the relative share of the two absolute influences at p, shifted by real water context and growth history (PLAY-01E rules). See [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md#shared-local-policy-snapshot).

![DNA diagnostics](../../assets/screenshots/procedural-mini-world/city-03a-b-dna-diagnostics-debug.png)

The capture shows the developer diagnostics layer (History and debug, "DNA diagnostics", or `?debug=dna`):
- absolute influence per origin and the relative composition, at each committed region and at the cursor;
- the city that grew each region and its negotiated rules;
- the encounter state and connection flags.

It is off by default and never changes the world.
