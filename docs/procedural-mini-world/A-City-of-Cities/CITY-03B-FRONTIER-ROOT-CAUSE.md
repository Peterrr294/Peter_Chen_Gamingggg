# CITY-03B — Frontier Root Cause

Pending human review. Not committed, pushed, merged or deployed.

Related: [terrain growth repair](./CITY-03B-TERRAIN-GROWTH-REPAIR.md) · [encounter corridor](./CITY-03B-ENCOUNTER-CORRIDOR.md) · [verification](./CITY-03B-VERIFICATION.md).

## What the reported messages are

| Message | Source | Meaning |
| --- | --- | --- |
| "Unexplored · not reachable yet. Survey from the edge of revealed terrain." | PLAY-01 hover hint (World View, Grow mode) | the pointer is over a chunk that is not a growth candidate |
| "No validated frontier here" | `PlaySession.reveal` | a press landed on a chunk that the session does not list as an eligible frontier chunk |
| "Venice: 3 candidate chunk(s), 5 blocked" | the candidate summary under the origin list | eligible chunks shown, and frontier chunks refused |

None of these messages comes from a generator. They are produced by the frontier eligibility step, which runs **before** any terrain or city generation.

## Reproduction

`scripts/reproduce-city-03b.mjs`; evidence `experiments/city-03b/evidence/frontier-audit-03a.json` (before) and `frontier-audit-03b.json` (after).

The world:
- Seed 6202; Manhattan (-5, 2) and Venice (-1, 0), both founded;
- five growth events alternating by the preferred chunk: Manhattan (-4, 2), Venice (-2, 0), Manhattan (-3, 2), Venice (-2, 1), Manhattan (-2, 2);
- nine events, hash `7594c65a` (CITY-03A world).

The exact event list of the screenshot is not available, so this is the deterministic reconstruction; its Venice frontier has 4 listed and 2 blocked chunks, not 3 and 5. The same mechanisms were found in every world examined (CITY-03A Phase 0 and three growth orders).

Every chunk inside the bounding box of the two territories that is not committed (CITY-03A, before the repair):

| Chunk | Touches | Latent terrain (water / buildable / slope) | Manhattan | Venice | Generation attempted | Decided |
| --- | --- | --- | --- | --- | --- | --- |
| (-5, 0) | none | 19 % / 63 % / 6.6 deg, mountain | not a frontier chunk | not a frontier chunk | no | correct: not adjacent |
| (-4, 0) | none | 2 % / 87 % / 5.3 deg | not a frontier chunk | not a frontier chunk | no | correct: not adjacent |
| (-3, 0) | Venice | 0.8 % / 99 % / 3.2 deg | not adjacent | **rejected: "terrain: water required, water share 0.008"** | **no** | before generation, from the latent-terrain probe |
| (-5, 1) | Manhattan (13 road ports facing) | 5 % / 93 % / 3.6 deg | **eligible but not listed**; a grow request answers "not an eligible growth candidate" | not adjacent | no | before generation: the candidate list keeps only the four best eligible chunks |
| (-4, 1) | Manhattan (13 ports) | 3 % / 96 % / 3.3 deg | eligible; grows (6.7 s) | not adjacent | yes | — |
| (-3, 1) | both | 3 % / 97 % / 2.6 deg | eligible; grows (6.9 s) | eligible (preferred); **refused after generation**: "The 3 street(s) that lead here belong to land your city cannot reach: water already separates them from your city in c_-2_1" (4.3 s) | yes | after generation (network validator, genuine) |
| (-1, 1) | Venice (9 ports) | 6 % / 94 % / 2.5 deg | not adjacent | eligible; grows (3.0 s) | yes | — |
| (-1, 2) | Manhattan (5 ports) | 0 % / 100 % / 3.2 deg | eligible (preferred); **refused after generation**: "No street of the new land joins your city: no parent road joined a child road" (7.3 s) | not adjacent | yes | after generation (network validator, genuine) |

Outside that box, Venice's frontier chunk (-1, -1) was also refused before generation: "terrain: slope barrier: mean land slope 12.18 deg > 12 deg".

## Root causes

1. **Pre-generation terrain rules on latent terrain (incorrect eligibility rule):**
   - `evaluateCandidate` rejects a frontier chunk from a probe of the latent continuous terrain: Venice "water required" and "slope barrier", plus buildable-share, landform and score rules for every DNA.
   - These run before any genesis is attempted, although the world's design (CITY-02D) lets cities create their land through versioned terrain events.
   - So a dry chunk beside Venice could never become Venice land, and generation was never attempted.
2. **The four-candidate cap (incorrect eligibility rule):**
   - The CITY-02C candidate ranking keeps only the four best eligible chunks (`maxCandidates: 4`).
   - The growth request checks against that truncated list, so an eligible frontier chunk ranked fifth or later can neither be seen nor grown. Manhattan's (-5, 1), with 13 facing road ports, is an example.
3. **Ranking and label disagree:**
   - Once the territories touch, the CITY-02C encounter target becomes `null`; the "preferred" chunk is then simply the most buildable one.
   - The map label is computed separately from the target (`preferred → <target>` or "buildable land").
   - In worlds where every chunk that makes progress is blocked, the ranking falls back to the most buildable chunk, which can lie away from the other city, while the label still names the other origin.
4. **Genuine constraints (correct behaviour):**
   - Manhattan (-1, 2): no parent road joins.
   - Venice (-3, 1): water separates the streets from the city.
   - These are refused by the real network validators **after** generation, and the world stays unchanged.
   - (-4, 0) and (-5, 0) are not adjacent to either city; growing there would be remote growth.

"Unreachable" is therefore never a single reason. Each blocked chunk above has its specific rule, and the repair keeps the genuine ones.
