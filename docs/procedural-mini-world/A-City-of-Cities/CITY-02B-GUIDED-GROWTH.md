# CITY-02B — Guided Growth

Status: implemented and verified; pending human review. Related: [grid world](./CITY-02B-GRID-WORLD.md) · [seed spacing](./CITY-02B-SEED-SPACING.md) · [verification](./CITY-02B-VERIFICATION.md).

## Candidates come from the real frontier evaluator

For the selected city, `GridWorld.candidates(city)` runs the existing frontier evaluation (`ExplorationSession.options()`: road fronts from the city's own committed streets, terrain and DNA rules). It keeps at most four **eligible** regions, ranked by buildable share.

- **No candidate from emptiness:** a neighbouring cell is offered only if the evaluator found a road front into it.
- **Refused regions stay visible:** regions the rules refuse are listed with their reason; for example, for Venice, "water required, water share 0.014".

Labels come from measured values only:

| Label | Source |
|---|---|
| Road network can continue | The evaluator found an eligible road front |
| Available buildable terrain (NN %) | Terrain probe of the target cell |
| Limited by terrain (water NN %, mean slope N deg) | Probe water share ≥ 30 % or mean slope > 6° |
| Waterfront expansion | Venice, with buildable waterfront in the cell |
| Potential encounter direction (toward X) | The cell is nearer to another city's origin than its parent and that DNA's influence there is ≥ 0.05 |

No bridge action is offered, because no bridge-generation path is wired into this world.

**A preview is a promise of evaluation, not of success.** The growth validator (network integrity gate) still decides. A candidate it refuses is withdrawn for that exact world state and listed with the validator's reason. For example, on Seed 1009 at (0, 0): "The 13 street(s) that lead here belong to land your city cannot reach: water already separates them from your city."

Evaluations are cached per world state and city, at most 16 entries:

| Evaluation | Time |
|---|---|
| First evaluation (Node) | 1.3 s |
| Cached (Node) | 0.02 ms |
| Worker, after the scene has already probed the frontier | 0.3–1.9 ms |

## Minimal guidance UI

- **Chevrons:** small chevrons sit just outside the selected city's frontier edge, one per candidate, pointing outward.
- **Hover or focus:** shows a short card: "Grow east into (−1, 0) · click", then the labels. Hovering is presentation only: no worker request, draw p95 1.1 ms, frame p95 13.5 ms, no long tasks.
- **Selecting a city:** click its origin marker or its Select button.

![F · selected Manhattan with four candidates; hovering east](../../assets/screenshots/procedural-mini-world/city-02b-f-candidates-after.png)

## One growth path for every interaction

| Input | Effect |
|---|---|
| Click a chevron | `grow` event → the session's own pull growth (`apply({ interaction: 'pull', … })`) into that region → GROWTH-02A construction playback |
| Touch (click a lot) | One lot change, as before |
| Pull (hold and drag) | Continuous directional lot changes, as before. Verified: 24 commits in one drag. |
| Request for a non-candidate cell | Refused: "(−2, 3) is not an eligible growth candidate of Manhattan: nothing is generated." The world hash is unchanged. |

- **Bounded requests:** there is one worker request at a time and actions are disabled while one runs. Candidate evaluation is part of the same request, so no queue can grow.
- **Committed geometry stays stable:** neighbours' signatures do not change.
- **Agency:** guided mode never advances a city by itself; every region is the player's choice.
- **Timing:** time from a candidate click to the committed region is 4.2 s (8.6 s including the construction playback).

![G · after choosing the east candidate: region (−1, 0) generated](../../assets/screenshots/procedural-mini-world/city-02b-g-growth-after.png)

![H · two independently established cities, no fusion (same camera as A)](../../assets/screenshots/procedural-mini-world/city-02b-h-two-cities-after.png)
