# PLAY-01B — Continuous Interaction

Local Touch/Pull uses the existing PLAY-01A transaction solver. A click changes one legally accessed parcel; a hold submits successive independent changes through the same path. A provisional 120 m influence cursor gives immediate spatial feedback. It does not count as committed growth.

## Input and construction

Hold activation is 120 ms or 6 px movement; the incremental scheduling interval is 90 ms, compared with 220 ms in PLAY-01A. The queue retains one executing transaction and one replaceable pending intention. New pointer positions and directions replace pending work. Releasing clears unstarted work. Existing limits of 24 commits per gesture and 64 gestures per world remain.

Each accepted change records its real parcel owner, building geometry, input direction, event ID and state hash. The next legal target is selected around the latest world-space pointer. Reversing direction affects subsequent committed targets before release. Gesture Undo restores the exact pre-gesture state. Replay and Skip operate on recorded artifacts without sending a generation request.

Small building changes reuse GROWTH-02A footprint and extrusion stages, scaled to approximately 30 ms and 243 ms. New regions retain the real 4.4-second staged terrain/network/parcel/building presentation. A local change does not replay the whole city. Another valid interaction can proceed while construction plays. Animation on/off yields identical committed geometry (`bd1af7ab` in the independent real-click comparison).

## Real browser cases

Cases A and B use discovery disabled to isolate the same single-city sequence; C uses the default two-source 6202 world.

| Metric | A: 6202 Manhattan | B: 1009 Manhattan | C: Manhattan + Venice |
|---|---:|---:|---:|
| Input-handler feedback median / max | 0.1 / 111.1 ms | 0.1 / 59.9 ms | 0.1 / 3.5 ms |
| Local worker transaction range | 4.6–10.8 ms | 4.6–9.8 ms | 2.8–8.1 ms |
| Request to actual commit range | 5.1–54.3 ms | 4.9–60.1 ms | 3.0–8.6 ms |
| Commit receipt to first visible change | 0.9–56.2 ms | 1.2–5.7 ms | 3.4–5.9 ms |
| Successive held-commit intervals | 96.7–99.2 ms | 97.7–99.9 ms | 96.7–102.4 ms |

The feedback measurement times handler work; it is not hardware input-to-photon latency. Initial clicks have real outliers, retained above. Request-to-commit excludes the intentional hold activation delay. First actual visible growth also includes the independently recorded presentation delay. These are observations from one run, not percentile guarantees.

The real C hold commits across `c_-4_0` and `c_-4_1` in one pointer-down sequence. The preceding Venice Touch belongs to `c_-4_1`; neither action is a manually placed overlay. The queue's maximum executing and pending counts are both one. Undo restores both owners exactly.

Evidence: [browser checks and timings](../../../experiments/play-01b/evidence/browser-verification.json), [actual exported history](../../../experiments/play-01b/evidence/browser-history.json), [independent exact replay](../../../experiments/play-01b/evidence/browser-replay.json).

[Open the actual continuous-growth recording](../../assets/screenshots/procedural-mini-world/play-01b-continuous-growth.html). It contains 17 actual CDP screencast JPEG frames with their recorded timestamps, playback, pause and scrubbing. It records more than one committed change during one hold. It is a browser-frame recording, not an MP4 or a reconstruction. A separate browser check verifies decoding and timed playback.

![Real held gesture spanning the two owners](../../assets/screenshots/procedural-mini-world/play-01b-pull-held-after.png)

Task PLAY-01B, Seed 6202, Manhattan and Venice, PLAY-01B/v1, G01B + G02B, 120 m influence, 90 ms scheduling; captured while the pointer remains held.

## Technical cell boundaries: partial

Default frontier grid lines are hidden; `?debug=cells` restores diagnostics. More importantly, the local solver indexes legally accessed parcels from both city roots, and the recorded hold actually crosses their technical owner boundary. Pointer targeting is not snapped to a cell and does not require another release.

However, terrain storage and newly revealed generation still use 1024 m cells. Organic terrain-front generation and complete removal of cell-driven reveal are **not passed**. The exact constraint is the existing `WorldContext` region generation and seam transaction ownership; changing that safely requires a separate architecture task. Hiding the grid is not evidence that this constraint disappeared. Inter-city network joins are also explicitly refused where incompatible.
