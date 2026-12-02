# DIRECTION-00 Reassessment of A City of Cities

- **Date:** 2026-11-16.
- **Type:** design and feasibility audit. No code, generator, experiment or route changed. FINAL-02 and publication work are paused.
- **Sources read:** experiment log entries WORLD-01 to WORLD-04b, ORIGIN-01 to ORIGIN-04, TWIN-02 to TWIN-07, HYBRID-01 to HYBRID-12, FINAL-01 and FINAL-02; code in `experiments/city-of-cities/` (origin world viewer), `experiments/growing-world/`, `experiments/hybrid-dual-mobility/`, `experiments/hybrid-core/`.
- **Recommendation:** Approach B. Use the origin-driven growing world as the spine. Bring in one validated HYBRID control as an intervention on the **next region before it is committed**.

## 1. Diagnosis: Why It Feels Like an Editor, Not a World

The HYBRID line answered a design-studio question: "what happens to this district if I change its infrastructure?" Every part of the experience follows from that framing.

| Property of a world to explore | HYBRID today |
| --- | --- |
| Space continues beyond what you see | One fixed 512 m window (seed 6202, cell (2, 1)). The edge is a hard boundary; nothing exists beyond it. |
| Something is unknown until you go there | Nothing is hidden. The whole city is generated and visible at once. |
| Time passes; the city keeps growing | No time. An edit regenerates the same window (Apply 2–3 s; opening F 8.9 s) and then the city is static again. |
| Your actions have consequences later | Consequences are shown immediately as a diff (direct / secondary / unexpected), then the loop ends. |
| Movement through space | Orthographic plan and massing views with camera presets. No sense of travelling outward. |
| Choice of where to go next | None. The only choices are design parameters inside the window. |

The core loop is **edit → Apply → compare scenarios**. That is the loop of an analysis tool. The exhibition (FINAL-01) wraps it as a research report, which strengthens the "editor" reading.

The origin world (ORIGIN-01 to TWIN-07) has the missing ingredients: growth from an origin, continuous terrain and water, and regions that appear over time. It also has three problems:

- The scheduler, not the visitor, picks where the city grows.
- Each growth step runs synchronously on the main thread (about 4.4 s median, ORIGIN-04), so the page freezes while it grows.
- The showcase world takes about 98 s to load (TWIN-02).

The visitor watches growth but does not take part in it.

## 2. What Can Support a World That Grows From an Origin

| System | Where | Status | Use in an explorable world |
| --- | --- | --- | --- |
| Continuous terrain and water | `growing-world/` `cellOf`, `terrainOf`; `p00b-road-front/environment.js` `waterField` | Verified (06.3a-R2, WORLD-03, HYBRID-CORE-01) | Ready. Terrain and water are world-scale fields, so any region is continuous with its neighbours. HYBRID already reads the same fields. |
| Origin growth controller | `city-of-cities/WorldGrowthController.js` (`step()`, frontier, road-front candidates, Plan → Generate → Validate → Commit) | Verified up to 28–40 steps on seed 6202 | The spine. Already one region per step, with replay and save / load. |
| Road continuity across regions | road fronts (G02c), grade-aware ramps, integrity gate, `gridGates` and `frontierPorts` (TWIN-07), boundary transition band (WORLD-04b) | Verified with recorded stalls (6201; TWIN-06 step 29 before TWIN-07) | Ready for a short run; stalls must be shown to the visitor, not hidden. |
| Local Urban DNA per region | `city-of-cities/urbanDNA.js` (inherit / adapt / mutate) | Verified (ORIGIN-02 to 04) | Gives continued growth an identity that drifts. |
| Encounter and conflict detection | `UrbanEncounter.js`, `EmergentEncounter.js`, candidate rejection reasons | Verified; encounters are rare in natural runs (G03c-01) | A source of "spatial conflict" events. |
| Staged reveal | ORIGIN-04 (terrain → roads → blocks → parcels → buildings) | Verified | Turns a growth step into a moment of discovery. |
| Chunk workers | `city-of-cities/chunkWorker.js` | Used only for showcase loading | Starting point for generating off the main thread (Pending verification for the growth step). |
| HYBRID controls | canal stroke K1, crossing anchor, DNA brush, land-use program, density (`hybrid-dual-mobility/`) | Verified inside the 512 m window | Validated design actions; need a new place to act on (see section 3). |
| HYBRID consequence classifier and 3D massing | `consequences.js`, `massing3d.js` | Verified | Reusable to explain what an intervention changed. |

## 3. Missing Capabilities

| Capability | Size | Why |
| --- | --- | --- |
| Visitor chooses where the city grows next | small | The scheduler already produces ranked candidates with reasons; the slice needs a "player pick" that overrides the automatic pick. |
| Undiscovered space (fog, previews of terrain at the frontier) | small | The terrain is known in advance; only the display is new. |
| Growth step without freezing the page | **medium, risky** | `step()` is synchronous and changes the world state in place. The chunk worker can rebuild a committed region, but generating a candidate in a worker and committing the result on the main thread is not built yet. Pending verification. |
| Intervention on the next region, before commit | medium | HYBRID controls work on HYBRID's own composer for one closed window. The growth controller uses `MorphologicalGrowth` per DNA. One control (for example a crossing or a DNA bias) must be expressed as an input to that region's generation. |
| Editing a region **after** it is committed, with the change carried into its neighbours | **major** | Committed regions are frozen and neighbours depend on their roads, ports and transition band. Re-opening one means invalidating and regenerating a chain of dependents. Avoid in the slice. |
| Large worlds: unloading and streaming of regions | **major** | The origin viewer keeps every region in memory and in the scene. Not needed for a 5-minute session (about 10–15 regions). |
| Robust persistence (beyond `localStorage`) | medium | Not needed for the slice; replay from seed and events already exists. |
| Moving through the world (follow the front, fly to a region) | small | Camera tweens on top of the existing OrbitControls. |
| HYBRID's Manhattan × Venice composition inside growth regions | **major** | The HYBRID composer is a closed-window generator with its own boundary fill. Making it a growth strategy duplicates the WORLD-03 Venice strategy. Not needed: use the existing Venice strategy. |

## 4. Approaches Compared

**A. Extend HYBRID into neighbouring regions.** `studyContext(study)` already accepts another cell, so a neighbouring window could be generated with the same continuous terrain.

**B. Use the growing world as the spine and bring in validated HYBRID controls.** The origin world grows. The visitor chooses a frontier, sees the conflict, intervenes in that region before it is committed, and watches growth continue from the result.

| Criterion | A. Extend HYBRID | B. Growing world + HYBRID controls |
| --- | --- | --- |
| Interactive experience (priority) | Still an editor with a bigger map. Neighbours are more windows to edit, not places reached by growth. Discovery and continued growth must be invented on top. | Discovery, choice of direction and continued growth already exist. The visitor's action becomes part of the growth process. |
| Continuity | Terrain continuous; roads, canals and lots stop at each window edge. HYBRID has no port or transition-band contract. All of that would be rebuilt. | Road ports, gates, grade-aware ramps, boundary band and integrity gate already verified across regions. |
| Technical reuse | High for edit tools, scenarios, consequences, 3D. Low for growth: ports, Local DNA and scheduling would be duplicated. | High for world, growth and continuity. Medium for HYBRID: one control and the consequence view are adapted, not the whole editor. |
| Implementation risk | High. Every edit regenerates a whole window (2–3 s). Editing one window would require regenerating its neighbours, which is the major problem in section 3, and it is hit immediately. | Medium. Main risks: the synchronous growth step (about 4.4 s) and one control adapted to `MorphologicalGrowth`. Interventions before commit avoid re-opening committed regions. |
| User experience risk | The visitor still meets a parameter panel first. | The visitor may wait for growth. This must be solved for the slice to work. |

**Decision basis:** A reuses more of the most recent code but keeps the editor experience and runs straight into the hardest technical problem. B matches the intended experience and lets the hardest problem be avoided by design: **intervene before commit, never after**.

## 5. Proposed 5-Minute Exploration Loop

| Time | Visitor | System (existing parts in brackets) |
| --- | --- | --- |
| 0:00–0:30 | Sees one origin city (Manhattan core, seed 6202) in an unknown landscape; the river and hills beyond are dimmed. | Origin region, terrain preview, fog outside the known area. |
| 0:30–1:30 | Picks one of 2–4 highlighted frontier directions; watches the region appear stage by stage. Repeats 2–3 times. | Ranked candidates [scheduler], player pick, staged reveal [ORIGIN-04]. |
| 1:30–2:30 | The front reaches the river, a steep slope or the Venice-type waterfront. A conflict is named in plain words: "No crossing: the road cannot reach the far bank", "Grid meets canal city". | Candidate rejection reasons, encounters [UrbanEncounter], Local DNA adaptation. |
| 2:30–3:30 | Intervenes on the blocked region before it grows: places one crossing, or biases the region's DNA towards one city. Sees a preview, then grows it. | One HYBRID control adapted as a growth input; Plan → Generate → Validate → Commit. |
| 3:30–4:30 | Growth continues from the intervention: new roads leave from the bridge, the new district inherits the chosen character. | Ports, Local DNA inheritance, boundary band. |
| 4:30–5:00 | Sees a short summary of what their choices produced: regions grown, the crossing used by N roads, the district identity. Can restart with the same seed. | Growth history, consequence summary [consequences.js adapted]. |

## 6. Minimal Vertical-Slice Scope

- New isolated folder `experiments/explorable-world/` with one page; existing pages and production routes untouched.
- World: seed 6202, Manhattan origin, collection Manhattan + Venice (existing Venice strategy), TWIN-07 options (frontier growth, grid gates, frontier ports).
- At most 15 regions per session.
- Visitor actions: **Grow here** (pick one of the offered frontier candidates) and **one intervention type** on the next region. The first candidate is a crossing anchor, because the river at cell (2, 1) gives a natural, legible conflict (whether visitor-chosen growth reaches it within 6 steps is Pending verification); DNA bias is the fallback if the crossing cannot be expressed in `MorphologicalGrowth` within the budget.
- Feedback: fog over unknown regions, staged reveal, plain-language conflict messages, a final summary.
- Generation off the main thread, or at minimum a responsive page with progress while a region generates.
- Save and restore through the existing replay (seed + events).

**First technical gate (before any UI work):** prove in Node that the visitor-picked candidate and one crossing input produce a valid committed region whose roads continue in the next step. If that fails, the slice is not feasible as specified, and the gate's result decides the next step.

## 7. Explicitly Excluded

- Editing regions after they are committed; undo across committed regions.
- Streaming, unloading or worlds larger than about 15 regions.
- The full HYBRID editor (scenario library, comparison mode, presentation mode, land-use programs, density brush) inside the world.
- The HYBRID Manhattan × Venice composer as a growth strategy.
- Multiple origins, new cities or new DNAs; mutation tuning.
- Scores, resources, win conditions or any other game economy.
- First-person walking, vehicles, birds and other TWIN course additions.
- New assets, visual polish, mobile layout.
- Publication or deployment; changes to FINAL-01 or FINAL-02 routes.

## 8. Acceptance Criteria (based on experience)

Measured with a real browser on the slice page; criteria marked "observed" need people, not scripts.

| # | Criterion | How it is checked |
| --- | --- | --- |
| E1 | The first real choice (where to grow) is offered within 30 s of opening the page. | timed browser run |
| E2 | While a region grows, the page stays responsive: no frame or input delay over 100 ms; a region appears within 6 s of the click. | browser long-task and frame measurement |
| E3 | At least one region shows land or water the visitor could not see before growing it. | screenshot before and after; fog state |
| E4 | On seed 6202, a named spatial conflict appears within the first 6 visitor-chosen steps, without a scripted trigger. | three runs with different choices |
| E5 | The intervention changes the next region visibly and measurably (for example: the river is crossed, the route to the far bank exists), compared with growing the same region without it. | paired runs, same seed and choices |
| E6 | At least two later regions grow **from** the intervention (their roads connect through it), with no visible seam and the integrity gate passing. | network integrity on the committed world |
| E7 | Reload reproduces the same world from the saved events. | signature comparison |
| E8 | Observed: 3 of 3 first-time users, without instructions, can say what they discovered, what blocked the city and what their intervention changed. | short think-aloud sessions, notes recorded |
| E9 | Existing experiments, the exhibition and the HYBRID sandbox still pass their verifiers; protected files unchanged. | existing verifiers, hash check |

## 9. Open Questions for Review

- Which intervention matters more for the research: the crossing (infrastructure) or the DNA bias (identity)? The slice should carry only one.
- Should the exhibition later point to the explorable world, or stay a separate research record?
- Is waiting a few seconds per region acceptable if the reveal is shown, or must growth feel instant? This decides whether moving the growth step into a worker is required or optional.
