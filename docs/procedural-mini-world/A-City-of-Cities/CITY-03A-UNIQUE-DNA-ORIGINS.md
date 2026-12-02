# CITY-03A — Unique DNA Origins

Pending human review. Not committed, pushed, merged or deployed.

Related: [encounter stability](./CITY-03A-ENCOUNTER-STABILITY.md) · [DNA decay](./CITY-03A-DNA-DECAY.md) · [hybrid morphology](./CITY-03A-HYBRID-MORPHOLOGY.md) · [verification](./CITY-03A-VERIFICATION.md).

## Rule

**One Urban DNA type may be used at most once in each CITY-03A world** (`ORIGIN_POLICY`, version `CITY-03A/unique-dna/v1`).

- **Per world:** the limit applies to one world, not to an account or to separate branches.
- **No fixed count:** the number of origins is the size of the DNA registry (`SUPPORTED_DNA` in the CITY-02B grid world), never a hard-coded number. Today that is 2 slots (Manhattan, Venice); a new supported DNA adds a slot automatically.
- **Recorded in the configuration:** the policy is part of the world configuration (`config.originPolicy`, `config.capacity.maxOrigins`) and therefore of the configuration id.

## Invariants (all enforced in `CoGrowthWorld`, `experiments/city-03a/CoGrowthWorld.js`)

| Path | Enforcement | Evidence |
| --- | --- | --- |
| Placement (plant) | `validateCell` refuses a DNA that already has an origin: "Venice is already used in this world by origin-2 (one origin per DNA)". The event is not recorded; the hash is unchanged. | Node `unique-placement` |
| Relocation (move) | the same rule, excluding the moving origin itself, so an existing origin can still be moved | Node `unique-placement` |
| Confirmation (found) | founding a second city of one DNA is refused (inherited) | CITY-02F |
| World configuration | capacity and slots derive from the registry; the page mirror of the registry is checked against it | Node `slots-from-registry` |
| Replay | replay re-applies every event through the same validation; a history with a duplicate plant fails at that event ("Replay mismatch") | Node `unique-replay-branch` |
| Branching | `branch()` re-plants through `apply` and throws if any plant is refused | Node `unique-replay-branch` |
| Import or reload | `openWorld(saved)` dispatches by the recorded version (below) | Node `legacy-reproducible` |

A duplicate-origin event always fails atomically. Nothing replaces an existing origin.

## City cards

The card state is **derived from the world's DNA slots** (`capacity.slots`, sent by the worker with every World State update). The page keeps no separate "used" flag.

- **Used card:**
  - the thumbnail is desaturated and the card is greyed;
  - a "Placed" (or "Placed · founded") tag is shown and the metadata line names the origin;
  - the card is marked `aria-disabled`;
  - dragging it does nothing except explain why: "Venice is already placed in this world (origin-1): one origin per DNA. Select its origin on the map to move it, or grow the city."
- **Selection:** if the selected DNA becomes used, the next free DNA is selected.
- **Existing cities are unaffected:** origin markers, ghost editing (moving an unfounded origin), double-click founding and every Grow interaction (candidates, Touch, Pull) work as before.
- **Undo restores availability:** undoing an unfounded placement, or starting a new world, frees the slot, and the card becomes available again (browser `undo-restores-card`; Node `undo-restores-slot`).

![Used cards](../../assets/screenshots/procedural-mini-world/city-03a-a-cards-used-after.png)

## Legacy worlds

| Case | Behaviour |
| --- | --- |
| Opening a saved CITY-02D, 02E or 02F world | `openWorld()` replays it with its recorded class and policy. Hashes are unchanged and duplicate origins are kept as recorded. |
| A new action on such a world | new duplicate-origin plants are refused under CITY-03A ("CITY-03A refuses new duplicate origins"); every other action follows the recorded policy |
| Converting it | only through an explicit new branch: `branchFromLegacy(saved)` |

How `branchFromLegacy` works:
- It keeps one origin per DNA: the founded one, otherwise the first planted.
- It re-applies the history of the kept origins and lists everything it skipped.
- The legacy file and its hash are not modified.

The user's world, reproduced as Phase 0 (Seed 6202; Manhattan (-5, 2), Venice (-1, 0), a second Venice (0, -3); 18 events):

| | Result |
| --- | --- |
| Legacy replay | recorded hash `393d723a` reproduced exactly (95 s) |
| Duplicates found | origin-3 (Venice, event 3) |
| New duplicate under CITY-03A | refused |
| Explicit branch | new hash `52541ef4`; dropped origin-3; skipped event 3 (duplicate plant) and growth events 12 and 16, whose chunks are no longer frontier candidates under the CITY-03A growth policy |
| Legacy hash after branching | still `393d723a` |

The third Venice city is never silently deleted, and no historical hash changes.
