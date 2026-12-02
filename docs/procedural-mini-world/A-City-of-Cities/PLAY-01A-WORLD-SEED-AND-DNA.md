# PLAY-01A World Seed and Origin DNA

- **Date:** 2026-11-19.
- **Code:** [worldConfig.js](../../../experiments/play-01a/worldConfig.js), [Worlds.js](../../../experiments/play-01a/Worlds.js).
- **Related:** [interaction architecture](./PLAY-01A-INTERACTION-ARCHITECTURE.md), [verification](./PLAY-01A-PLAYABILITY-TESTS.md).

## 1. One Immutable World Configuration

`WorldConfig` contains the normalized integer World Seed, explicit origin engine DNA, automatic seed-based origin-selection policy, generation-policy versions, deterministic recipe ID (`configId`) and unique session-world identity (`instanceId`). It is frozen, including its policy object.

The seed uses the project's actual `originConfig.normaliseParams` convention: round and clamp finite numeric input to **1–99,999**. Empty/non-numeric input is rejected rather than silently replaced by another seed. The HTML setup requires a number in the supported range. Reroll chooses a new **draft** integer using browser crypto; that explicit seed is recorded before any generator runs. Generation itself uses the existing derived seed hierarchy and stable spatial identities.

Origin DNA is independent of Seed. A configuration identifies **which existing generator** to use and lets the existing origin-placement v2 screen find its site. Actual resolved origin position is world state, derived reproducibly from seed plus DNA. No label is displayed before the selected generator has successfully produced its origin, and no failed selection falls back to Manhattan.

## 2. Supported Origin Choices

| Seed | Requested / actual origin DNA | Initial PLAY geometry hash |
| --- | --- | --- |
| 6202 | Manhattan / `manhattanGrid` | `3af591d0` |
| 1009 | Manhattan / `manhattanGrid` | `f4650290` |
| 6202 | Venice / `veniceWaterNetwork` | `884d82a0` |
| 1009 | Venice / `veniceWaterNetwork` | `3aeb63f4` |

Both DNA choices are generated through the existing terrain/network/parcel/building pipeline and tested for actual local operations. Venice has real canal edges and low-rise DNA rules, not Manhattan geometry with a changed label or colour. G02B has no dedicated Venice morphology policy; its existing base DNA buildings remain authoritative.

The four other city engines in the research repository are **not exposed by PLAY-01A**. Their availability elsewhere is not treated as evidence that this interaction/origin path is supported. Passing an unlisted DNA to `worldConfig` raises an error. This is an interface scope limit, not a claim that those generators do not exist.

Initial PLAY hashes include the configuration recipe and owner geometry. They differ from the historical GROWTH-only hashes. A different `instanceId` does not change geometry for the same recipe; it distinguishes independent event histories. Exact event replay retains the recorded instance ID as well as the recipe.

## 3. Draft Setup and New Worlds

Open **World settings** for Seed, Reroll, Origin DNA and **Create separate world**. The header shows the active Seed, DNA and session-world number. Editing or rerolling the draft does not mutate the active world. The action initializes a different immutable instance; a failed configuration leaves the earlier world intact.

The selector **Return to a session world** restores that instance's geometry, event history and gesture undo stack. Recreating the same recipe still gets a separate session instance; supplying an earlier instance ID cannot overwrite it.

Storage is bounded to **three in-memory world instances**. Creating a fourth is explicitly refused. No branch is automatically evicted, and no history is silently discarded to free a slot. Each instance has a 64-gesture limit; holds have a 24-commit limit.

**Export world histories** downloads the configurations and accepted events of all retained worlds. The recorded format is accepted by `PlaySession.replay` in the verification tooling. A UI history-import workflow and persistent browser/database storage are not implemented. Reloading or closing the page ends the in-memory session, as stated in the panel; export first if its histories are needed.

## 4. Reproduce a World

Default local prototype:

<http://127.0.0.1:4450/experiments/play-01a/index.html>

Alternate initial configuration:

- <http://127.0.0.1:4450/experiments/play-01a/index.html?seed=1009>
- <http://127.0.0.1:4450/experiments/play-01a/index.html?seed=6202&dna=veniceWaterNetwork>
- <http://127.0.0.1:4450/experiments/play-01a/index.html?seed=1009&dna=veniceWaterNetwork&animate=0>

`animate=0` changes presentation only. It is not an input to WorldConfig or generation RNG. The existing large-scale experiment remains at `/experiments/directional-growth/index.html`; it has its own independent session.

For complete history reproduction, use the exported configuration and events rather than only a URL. The browser acceptance run records a real held gesture in [browser-hold-history.json](../../../experiments/play-01a/evidence/browser-hold-history.json); [browser-replay.json](../../../experiments/play-01a/evidence/browser-replay.json) records its exact Node replay comparison.
