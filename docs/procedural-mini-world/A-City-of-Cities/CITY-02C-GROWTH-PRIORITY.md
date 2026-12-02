# CITY-02C — Translucent Candidate Chunks and Convergent Growth

Status: implemented and verified; pending human review. Fusion is not claimed. Related: [chunk grid](./CITY-02C-CHUNK-GRID.md) · [interaction verification](./CITY-02C-INTERACTION-VERIFICATION.md).

## D. Candidate chunks

For the selected founded city (Grow mode), candidates are the eligible frontier chunks of the real evaluator (`ExplorationSession.options()`: road fronts, terrain and DNA rules). Up to four are drawn as whole chunk cells:

| State | Treatment |
|---|---|
| Eligible candidate | warm translucent fill (about 40 % opacity), thin outline |
| Preferred candidate | the same fill, stronger 3 px outline, label "preferred → origin-n" |
| Pending generation | warm dashed outline while the worker generates |
| Blocked | pale red dashed cell; the hover reason comes from the evaluator, the validator, or "inside X influence: cross-DNA growth is not integrated" |
| Committed | regular terrain and urban rendering |

**No reveal.** Candidate data holds no geometry: only the cell, labels, ranking and progress, all measured. No terrain, road or building of a candidate chunk exists or is drawn until the growth commits and the GROWTH-02A construction plays.

**Incremental refresh.** Candidates are cached per world state and city (up to 16 entries, 0.016 ms when cached). They are recomputed when the selected city changes, after every commit or refusal, and after another city grows; all of these change the world state. Pointer movement never recomputes.

**Remembered refusals.** A validator refusal is remembered for the city's current territory, so the chunk is not offered again until that city's own territory changes. In the Node scenario, Manhattan's (0, 0) was refused ("water already separates them from your city in c_-1_0") and re-evaluated after Manhattan grew elsewhere. It was then accepted.

![F · Manhattan's translucent candidate chunks](../../assets/screenshots/procedural-mini-world/city-02c-f-candidates.png)

## E. Convergent ranking (`CITY-02C/convergent-ranking/v1`)

For city C:

1. **Targets.** Every other origin, planted or founded, is a target, except C's own and any founded city that C has already met (territories sharing an edge). For a planted target the point is its chunk; for a founded one, its nearest committed chunk. Targets are sorted by the nearest distance between C's committed chunks and the target, then by id (deterministic). The first is the current target.
2. **Eligibility first.** Only chunks the real evaluator marks eligible, not refused for C's territory, and where C's DNA dominates the field can be candidates. The existing engine never lets a city grow where the other DNA dominates; that would be fusion.
3. **Progress:** `progressM = dist(parent chunk → target) − dist(candidate → target)`.
4. **Order:** progress (descending), then buildable share, then chunk index. The first is *preferred*.
5. **Fallback.** If no eligible chunk makes progress, the preferred chunk is explained as a fallback ("no eligible chunk makes progress toward origin-1; fallback to the most buildable valid chunk").
6. **Debug.** The explanation lists the target, the progress and the buildable share. `?debug=growth` draws the line to the target. The debug data also reports the straight corridor (chunks on the line that are mostly unbuildable), because proximity is not connectivity.

Nothing is hard-coded per DNA; targets work for any number of origins (4 tested).

**The player still chooses.** Every candidate stays clickable, and Touch and Pull are unchanged. Nothing grows automatically.

## Measured behaviour (Seed 6202)

Origins: Manhattan origin-1 (−2, 0) founded; Venice origin-2 (2, 0) founded; Manhattan origin-3 (−1, −4) planted; Venice origin-4 (3, 4) planted.

| Step | City | Target | Preferred chunk | Result |
|---|---|---|---|---|
| after founding | Manhattan | origin-2 (4,096 m) | (−1, 0), +1,024 m | accepted |
| after founding | Venice | origin-1 (4,096 m) | (1, 0), +1,024 m | accepted (its north chunk (2, −1) is blocked: "terrain type mountain incompatible") |
| 3 | Manhattan | origin-2 | (0, 0), +1,024 m | **refused by the validator** (water separates the streets) and withdrawn |
| 4 | Venice | origin-1 | (2, 1), fallback (no progress possible) | accepted |
| 5 | Manhattan | origin-2 | (−2, 1), fallback | accepted (territory changed) |
| 6 | Venice | origin-1 | (1, 1), +948 m | accepted |
| 7 | Manhattan | origin-2 | (0, 0), +1,024 m (re-evaluated) | accepted: the territories meet |
| after the encounter | Manhattan | **origin-3** (planted, 4,096 m) | (−2, −1), +984 m | it no longer pursues Venice |

**In the browser:** after both cities were founded, Manhattan preferred (0, 0) toward origin-2 and Venice preferred (1, 0) toward origin-1, each with its own target and direction.

![G · preferred chunk toward another city](../../assets/screenshots/procedural-mini-world/city-02c-g-preferred-candidate.png)

![H · growth committed in the chosen chunk](../../assets/screenshots/procedural-mini-world/city-02c-h-growth-after.png)

![I · Venice's own candidates and preference](../../assets/screenshots/procedural-mini-world/city-02c-i-two-preferences.png)

## E5. Encounter without fake fusion

When the territories touched (event 16), the encounter was recorded:

```text
pair: manhattanGrid / veniceWaterNetwork
adjacent: true
verifiedRoad: false
fusion: "not attempted: mixed-DNA reconciliation is unsupported in CITY-02C"
```

Both origins became ENCOUNTER_ELIGIBLE. There is no hybrid region and no claimed connection. Committed roads and buildings of both cities are unchanged.
