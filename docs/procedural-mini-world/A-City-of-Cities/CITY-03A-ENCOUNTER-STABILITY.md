# CITY-03A — Encounter Generation Stability

Pending human review. Not committed, pushed, merged or deployed.

Related: [unique DNA origins](./CITY-03A-UNIQUE-DNA-ORIGINS.md) · [DNA decay](./CITY-03A-DNA-DECAY.md) · [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md) · [verification](./CITY-03A-VERIFICATION.md).

## Instrumentation

`experiments/city-03a/growthTrace.js` traces every world event of a `CoGrowthWorld`. It wraps instance methods of the world's own session, so no shared module is edited.

- **Stages:**
  - candidate selection, DNA influence sampling (`policyFor`), growth context;
  - chunk generation (terrain, network, blocks, parcels, buildings, with WorldContext's own per-layer timings);
  - hybrid negotiation, growth-front build, network connectivity validation, morphology refinement;
  - seam reconciliation, with every seam outcome and its class;
  - the transaction result (committed, or refused with the world unchanged).
- **Per event:** event index, action and chunk, founded origin ids, the DNA policy snapshot of the generated chunk (hybrid primary and secondary, influence, parameters; or single DNA), timings, and the exception with its stack.
- **Kept:** the last 60 events, outside the World State. Nothing is logged to the console; the page shows the last three events in History and debug.

## Reproduction and cause

**Phase 0** reproduces the user's legacy world on the unchanged CITY-02F world: Seed 6202; Manhattan (-5, 2), Venice (-1, 0) and (0, -3); 12 growth steps toward the encounter (`scripts/reproduce-city-03a.mjs`).

| Observation | Measurement |
| --- | --- |
| Exceptions | **none** in 12 growth events (all committed) |
| Growth latency | Manhattan 8.0-10.0 s per event, Venice 2.1-4.2 s (Node; longer in the browser) |
| Where the time goes (Manhattan) | blocks, parcels and buildings about 3.8-4.5 s; morphology refinement up to 4.7 s; seam healing up to 1.3 s; a Manhattan chunk in the transition is generated twice (pure base 4.7 s, then the hybrid negotiation 4.75 s) |
| Blocked frontier after 12 steps | Manhattan: 3 chunks "other-dna"; Venice: 1 "other-dna" plus terrain-rule rejections |
| Blocking reasons | (-3, 0) and (-2, 2) "inside Venice influence: cross-DNA growth is not integrated (no fusion in CITY-02C)"; (-4, -1) and (-3, -2) "inside **undefined** influence" |

**Growth order and repeated attempts:** three orders on the new two-origin CITY-03A world (`scripts/evidence-city-03a-encounter.mjs`; ten growth events each, every refusal retried, then an alternative tried).

| Run | Exceptions | Refusals |
| --- | --- | --- |
| Before the fix | 0 | 3 / 2 / 1 |
| After the fix | 0 | 2 / 1 / 1 |

### Confirmed causes (not exceptions)

1. **Frontier blocking at the encounter (a defect):**
   - The CITY-02C candidate rule samples the influence field at the chunk **centre** and refuses any chunk whose dominant DNA is not the growing city's.
   - Where no DNA is significant the dominant DNA is `null`, so `null !== city` also refuses empty ground between the cities ("inside undefined influence").
   - Both cities therefore stop near the midline, and the encounter area cannot be grown. This is a deterministic classification, not a generator failure.
2. **A failing chunk suggested again and again (a defect):**
   - Manhattan's preferred chunk (-1, 2) is refused by the network validator after 8.8-8.9 s of generation: "No street of the new land joins your city: no parent road joined a child road (0 usable entries unmatched)".
   - The CITY-02C refusal memory is keyed to the city's territory. After any other growth it forgets the refusal, and the ranking (progress toward the other origin) prefers (-1, 2) again.
   - Before the fix this happened in two of the three orders: the same 9-second failure, twice.
3. **Long computations (not failures):** 8-10 s per Manhattan growth event; reported as latency, not as a generator exception.
4. **Valid refusals:** classified, unchanged world:
   - "water already separates them from your city" (network validator);
   - Venice terrain rules: water required, slope above 12 deg.

The CITY-02E "Invalid array length" exception did not occur in any of the 50+ traced growth events of CITY-03A. Its root cause is still pending verification; the trace now records its stage and stack if it recurs.

## Fixes (smallest safe corrections, CITY-03A world only)

1. **Co-growth candidates:**
   - The chunk-centre DNA refusal is removed for CITY-03A worlds.
   - Every frontier chunk of the growing city is evaluated by the same validators (network continuity, terrain, integrity).
   - Where both DNAs are present, the existing per-position negotiation generates it (see [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md)).
   - Candidates now carry their absolute influence and a "Transition: Venice 0.63 beside Manhattan 0.26: negotiated per position" label.
2. **Refusal memory for suggestions:**
   - A chunk the growth validator refused is never the preferred suggestion while another eligible chunk exists; it stays clickable, labelled with its refusal.
   - After two refusals with an unchanged neighbourhood (the same committed neighbouring chunks) it is withdrawn, with the reason, until a neighbouring chunk is committed.
   - This orders suggestions only; events and hashes are unaffected.
   - Repeated preferred refusals: **2 before, 0 after**.

Nothing was relaxed:
- no validator is skipped and no road is removed or invented;
- no pure-DNA fallback replaces a failed mixed generation;
- no committed building is touched;
- a refused encounter is never presented as fusion (FUSED is still never reported).

## Transactions

Every growth event either commits one complete valid change or leaves the World State unchanged:
- **Session snapshot restore:** inherited from PLAY-01A and verified in CITY-02E and CITY-02F.
- **Atomic founding:** from CITY-02F.
- **Fault on a transition chunk** (Node `encounter-transaction`): a labelled test fault inside the Manhattan growth of chunk (-3, 1), with Manhattan 0.63 and Venice 0.63:
  - is traced to the stage "growth-front build" with the RangeError and its stack;
  - leaves hash, history and chunk count unchanged;
  - keeps other candidates available;
  - the same chunk then grows as a negotiated region (8.7 s).
- **Browser** `failure-then-growth`: the status reads "Growth failed. Existing world preserved." and another growth then commits.
- **Retries:** none are automatic. A generator exception allows one manual retry (CITY-02E), and validator refusals are withdrawn as above.

## Remaining limits

- **Latency:** Manhattan growth takes 8-10 s per event in Node. The transition path generates the pure base before the hybrid negotiation; removing that duplicate work would change the shared `WorldContext` / `InfluenceSession` interface (the base signatures are part of the hybrid output) and is not done here.
- **Venice terrain rules:** Venice still cannot expand onto dry land or steep slopes. That is a DNA rule, so encounters are mostly reached by Manhattan growing into the transition.
- **Seams in negotiated regions:** these remain refused (see [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md#seam-behaviour)).
