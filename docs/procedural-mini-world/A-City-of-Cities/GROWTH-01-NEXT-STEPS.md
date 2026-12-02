# GROWTH-01 Next Steps

- **Date:** 2026-11-17.
- **Basis:** [GROWTH-01-IMPLEMENTATION.md](./GROWTH-01-IMPLEMENTATION.md), [GROWTH-01-VERIFICATION.md](./GROWTH-01-VERIFICATION.md).
- **Status:** proposals only. GROWTH-02 is not started.

## 1. What the Prototype Shows

- **A drag works as an intention.** The same gesture can lead to:
  - one region, as the integrity rule stops the next (east);
  - nothing, at the water barrier (west);
  - two regions in a line (south);
  - a branch into two directions followed by a third region (diagonal).

  The generator decides the form; every outcome is reproducible and reversible.
- **The visible morphology does not vary yet.** Near the origin of seed 6202 every region is Manhattan DNA, as EXPLORE-01 also found, so every response is the same grid. The complexity shows in constraints, refusals, branching and seams, not yet in form.

## 2. Technical Blockers (Measured)

| Blocker | Effect in GROWTH-01 | Where it lives |
| --- | --- | --- |
| Region granularity (1,024 m) | One drag decides between 4 neighbour cells. Fine direction within a region has no effect on growth. | `WorldContext` / `CHUNK_SIZE` (frozen computation unit) |
| Generation cost: about 3–4.6 s per region, about 1 s per frontier evaluation | 7–14 s for a 1–3 region event. The page stays responsive (worker), but settling is not immediate. | Existing generators |
| Network integrity orphan rule | The second region east is refused (3 orphan pieces, 841 m), so continuing growth stops early | G02c-R1 gate (see EXPLORE-01 options A–D) |
| Local DNA rule not exported | Building-only regeneration is possible only in the origin region | `WorldContext.traitField` (private) |
| Engine float difference | Network signature differs between Chrome and Node on one edge's `axisDeg`, with identical geometry | V8 `Math.atan2` (as HYBRID-11/12) |

## 3. Recommended Order (Each a Separate, Reviewed Task)

1. **Human play-test (no code).** Ten minutes with the user and two first-time players.
   - Can they predict roughly where the city will grow?
   - Do refusals read as the city's rules or as bugs?
   - Is 7–14 s acceptable with progressive regions?
2. **Make morphology respond (smallest step).** Let the drag's Local DNA context matter: for example, start the world where Venice DNA is reachable, or let the event carry a DNA bias into `growthContext.localDNA` through the existing ORIGIN-04 mechanism. This needs an export or option in `WorldContext`, a change to a shared module that requires explicit approval.
3. **Decide the integrity-rule option** (EXPLORE-01 A–D). Without it, directional growth stops after one region in several directions.
4. **Sub-region growth (GROWTH-02 candidate).** Growth inside a region along road fronts, using the P00b road-front prototype, so that the drag direction acts at street scale, not only at 1,024 m. This is a larger architectural step and should start with a Node gate, as EXPLORE-01 did.
5. **Building regeneration in growth regions.** Export the trait-field rule from `WorldContext` (shared module, approval needed), then reuse the same `ruleAt` path, with the same reproduction-first check.

## 4. Not Recommended Now

- Raising `maxRegions` or the speed by skipping rules: it would hide the real cost and the real constraints.
- A parameter panel: the prototype's point is one gesture with a fixed, documented policy.
- Any "preview geometry" that looks generated: the preview must stay an intention.
