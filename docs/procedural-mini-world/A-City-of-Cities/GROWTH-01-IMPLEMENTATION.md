# GROWTH-01 Directional Urban Growth: Implementation

- **Date:** 2026-11-17.
- **Type:** first playable prototype. The player gives a direction; the existing city generator produces the form.
- **Local URL:** `npm run dev` → `http://localhost:5173/experiments/directional-growth/index.html` (Vite's default port; check the terminal), or `npm run build && npm run preview` → `http://localhost:4173/experiments/directional-growth/index.html`.
- **Verification:** [GROWTH-01-VERIFICATION.md](./GROWTH-01-VERIFICATION.md). **Next steps:** [GROWTH-01-NEXT-STEPS.md](./GROWTH-01-NEXT-STEPS.md).
- **Not committed, not deployed, not linked from the exhibition.** Git baseline recorded before any change: HEAD `2f5a7c7` on `experiment/procedural-growing-world`, 535 pre-existing entries in `git status` (kept untouched).

## 1. Phase 0: What Was Reused

| Need | Existing module (unchanged) | Why this one |
| --- | --- | --- |
| Growing world, regions, seams | `explorable-world/ExplorationSession.js` + `ExplorableWorld.js` (EXPLORE-01) on `city-of-cities/WorldContext.js` and `WorldGrowthController.js` | Already turns a player's choice into the controller's planned event, so the real frontier rules, generators, network integrity gate and seam records run; seed + decisions replay exactly (EXPLORE-01 G5) |
| Candidates and their context | `WorldGrowthController.evaluate` | Frontier candidates with status / rejection reason (hard constraints), and the existing Growth DNA score (terrain suitability, accessibility, DNA fit), plus parent ports toward the cell |
| Urban chain per region | `seed-terrain` generators via `WorldContext.generateChunk` | Terrain → network → blocks → parcels → buildings; Local DNA (ORIGIN-04) |
| Validity and continuity | Network integrity gate (G02c-R1) and `conflictsOf` seam records | "connected" result per region; per shared edge: terrain, water, roads paired |
| Building-only regeneration | `seed-terrain/BuildingGenerator.generateBuildings` (`ruleAt` hook) + `hybrid-dual-mobility/densityField.modulateRule` (HYBRID-06) | Regenerates buildings on the existing parcels; the density rule is the validated HYBRID-06 modulation |
| Worker pattern | EXPLORE-01 `exploreWorker.js` (pattern only) | Whole session in a worker; page draws plain data |

Not reused: the Three.js world viewer (`city-of-cities/main.js`, 930 lines) and the unverified EXPLORE-01 page. A 2D plan view gives exact world coordinates for the drag and was simpler to verify. **No generator rule was copied or written.**

## 2. What Was Built

New folder `experiments/directional-growth/`:

| File | Role |
| --- | --- |
| `growthIntent.js` | Pure intention layer: growth event, influence field, ranking, branching, decay and termination constants (`GROWTH_POLICY`) |
| `GrowthSession.js` | Wraps `ExplorationSession`: propagation loop (grow), building-only regeneration (intensify), snapshot undo, replay |
| `growthWorker.js` | Runs the session off the main thread; sends terrain rasters, roads, parcels and buildings per region as they settle |
| `index.html`, `growth.css`, `main.js` | 2D plan view: Hover → Drag → Release → Generate → Settle; intention preview; event card; Undo |
| `evidence/` | Protected-file baseline and the verification output |

Also new: `scripts/verify-growth-01.mjs`. Changed outside the folder: one build input in `vite.config.js`.

## 3. The Growth Event (Phase 2)

One drag gives one event: id, start (rounded to 1 m), unit direction (angle quantised to 0.5°), reach (= drag length, clamped to 256–3,072 m, quantised to 8 m), width, tail, a fixed strength of 1.0, the world state hash, the policy version `GROWTH-01/v1`, and a seed = FNV hash of all of these. The same drag on the same world always gives the same event.

**Kind, from where the drag lies (no mode switch):**

- **grow:** start or end outside the developed regions;
- **intensify:** start and end both inside developed regions.

**Influence field.** This is a preference, not a force. For a point p, with `along = (p − s)·d` and `lateral = |(p − s) × d|`:

```
I(p) = S · exp(−(lateral / W)²) · decay(along)
decay = 1 for along ≤ reach;  exp(−(along − reach) / T) beyond;  0 for along < −T
W = clamp(0.375 · reach, 80, 768) m        T = clamp(0.5 · reach, 64, 512) m
```

With W at its maximum, a region diagonally ahead receives I ≈ 0.41 and a region straight to the side ≈ 0.17.

**Hard constraints are kept apart from preferences.**

- A candidate must be `eligible` under the existing frontier rules, and must not have been refused earlier in this event.
- At generation, the existing chain must accept it (network integrity, ramps, seams). A refused generation is recorded and never committed, however high its rank.

**Preferences (rank):** `rank = E · I(centre) · (0.5 + 0.5 · score)`. Here `score` is the existing Growth DNA candidate score, which carries terrain, water distance, accessibility, existing ports and DNA fit; E is the event's remaining energy.

## 4. Propagation, Branching, Decay (Phase 3)

| Element | Rule (constant) |
| --- | --- |
| Candidate generation | The existing frontier evaluation of the city, recomputed every round (after each commit) |
| Considered | I(region centre) ≥ 0.25 |
| Ranking and tie-break | Rank ↓, then influence ↓, then `gx,gy` ascending (no randomness) |
| Branch eligibility | Second valid candidate with rank ≥ 0.6 × best **and** direction from the drag start ≥ 25° from the best; both generated in the same round. Never forced: with one valid continuation there is no branch. |
| Decay | E ← 0.7 · E after every round that commits at least one region |
| Termination | 3 regions committed; 6 attempts; best rank < 0.2; no candidate inside the field; no valid candidate inside the field (all blocked or refused); world limit of 15 regions (EXPLORE-01) |
| Bounded work | ≤ 3 regions and ≤ 6 generation attempts per event (≈ 3–5 s each) |

## 5. Building-Only Regeneration (Phase 5)

- **Where:** the origin region only. Its building call `generateBuildings(parcels, fields, cityMatch, config, { identity })` can be reproduced exactly from the stored layers. Before any regeneration, the call is repeated unchanged and must give the stored building signature.
- **Rule:**
  - each parcel centroid gets a density level `0.6 · I`, accumulated over intensify events, clamped to 1 and quantised to 0.05;
  - `ruleAt` returns the HYBRID-06 `modulateRule(dnaRule, level)`, which returns the DNA rule itself at level 0.
- **Kept:** the same parcel and network objects are passed, so roads, blocks and parcels cannot change. The record lists every changed, added or removed footprint and whether it lies inside the field.
- **Blocker:**
  - Growth regions build their rule from the Local DNA trait field (`traitField` inside `WorldContext.js`, not exported).
  - Regenerating them would need a copy of that rule. They are therefore reported as "not supported" and never regenerated by a substitute.

## 6. Interaction (Phase 6)

- **Hover:** the region under the cursor is outlined.
- **Drag** (left button): an arrow and the influence band are shown, and frontier regions are tinted by the influence they would receive, with "candidate", "blocked" or "outside". The label says "intention preview, not generated".
- **Release:** the worker evaluates and generates. The cell being generated has a moving dashed outline, and each region appears as soon as it settles.
- **Settle:** the status line and the event card give:
  - the regions grown, with roads, buildings, seam pairing and integrity;
  - refusals, with the existing rule's reason;
  - branch decisions, the stop reason, the energy, the state hashes and the timing.

  Refused cells get a red ×. After an intensify, regenerated footprints are outlined in magenta.
- **Undo:** the button or Ctrl+Z restores the exact state before the last event. An event that changed nothing is reported but not stacked.
- **Camera:** right-drag (or Space + drag) pans and the wheel zooms, including while a region is generating.

**Test drags (seed 6202; origin region `c_-4_0` centred at (-4096, 0)):**

| Name | From → to (world m) | Purpose |
| --- | --- | --- |
| east | (-4096, 0) → (-2048, 0) | preferred direction; second region refused by the integrity rule |
| south | (-4096, 0) → (-4096, 2048) | another direction from the same state |
| west | (-4096, 0) → (-5800, 0) | water barrier |
| diagonal | (-4096, 0) → (-2650, 1450) | branching |
| intensify | (-4250, -150) → (-3950, -150) | building-only regeneration in the origin region |

Results, timings and screenshots: [GROWTH-01-VERIFICATION.md](./GROWTH-01-VERIFICATION.md).
