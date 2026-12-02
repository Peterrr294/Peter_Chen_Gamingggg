# PLAY-01B — Performance

Status: implemented in an isolated prototype; human and real-device review pending. Measurements are individual headless Chrome observations on this machine, not a general speed guarantee.

## Controlled baseline and result

Both routes ran at 1440 × 1000 with Manhattan, discovery disabled, animation disabled, and the actual settings sequence 6202 → 1009 → 6202. The test pans the committed world during initialization. The baseline uses the unchanged PLAY-01A source. World generation remains in the worker in both versions.

| Transition | Before usable / settled | After usable / settled | Before frame p95 / maximum | After frame p95 / maximum | Main long tasks before / after |
|---|---:|---:|---:|---:|---:|
| 6202 → 1009 | 6293 / 6299 ms | 6172 / 6176 ms | 7.5 / 55.6 ms | 7.2 / 27.8 ms | 0 / 0 |
| 1009 → 6202 | 5845 / 5851 ms | 109 / 111 ms | 7.4 / 55.7 ms | 10.4 / 10.4 ms | 0 / 0 |

The harness includes browser automation and polling. Application timings for the same after run were 6129.3 ms for the cold switch and 7.7 ms for the cached return. These are different timing boundaries, not contradictory results. No large main-thread long task was reproduced in the baseline; the reported severe user-visible stall therefore remains **Pending verification** on the user's device. The cold procedural generator still takes seconds.

Raw data: [before](../../../experiments/play-01b/evidence/switch-before.json), [after](../../../experiments/play-01b/evidence/switch-after.json). Reproduce with `node scripts/measure-play-01b-switch.mjs before` and `node scripts/measure-play-01b-switch.mjs after` while Vite runs on port 4460.

## Where time is spent

For the new 1009 world, the measured worker request took 6094.6 ms, including a separately measured 23.6 ms bitmap preparation phase. Main scene preparation took 21.3 ms over yielding batches; the maximum batch was 3.1 ms. The atomic application swap took 0.1 ms. Returning to retained 6202 took a 0.1 ms worker cache lookup, no scene preparation, and a 0.1 ms swap.

The expensive existing terrain → network → block → parcel → building pipeline is reused. This milestone changes how its results are prepared and retained:

- A persistent worker prepares terrain, ground and settled-building OffscreenCanvas layers, transferring ImageBitmaps and typed arrays.
- The main thread builds spatial lookup bins in approximately 3 ms batches with animation-frame yields. It does not synchronously rasterize thousands of buildings during a switch.
- Local commits update dirty spatial patches. Static city layers remain cached; animation redraws affected nearby buildings for occlusion.
- Up to three immutable recipes retain their actual world instances, geometry and histories. A return reuses the same instance rather than regenerating another world with the same Seed.
- Switching uses prepare, stage, activate and atomic swap. One initialization executes at a time, with one replaceable latest intention. Version guards discard obsolete results. The previous world remains visible and navigable; growth waits for the switch.

The default two-source world prepares two cores and can take roughly 8–10 seconds on this machine. The single-city table deliberately controls that additional work. This is not a claim that two-city cold generation is faster than the previous one-city world.

## Memory and disposal

Measured main JavaScript heap after the two switches was 17,127,234 and 17,424,549 bytes; before it was 17,806,977 and 16,595,265 bytes. These samples exclude worker and full browser/GPU memory. Garbage-collection timing was not controlled, so they do not establish reduced memory use or absence of leaks.

Estimated uncompressed bitmap pixels occupy 10,092,544 bytes per core, or 20,185,088 bytes for the default two-core scene. This is an allocation estimate, not measured GPU residency. Retaining three worlds trades memory for fast returns. Replaced or discarded scene bitmaps are explicitly closed; the browser verifier observes an obsolete bitmap's width become zero after Undo replacement. No Three.js mesh-disposal claim applies to this Canvas renderer.

## Interaction timings

See the [continuous interaction measurements](./PLAY-01B-CONTINUOUS-INTERACTION.md). Faster local presentation and cache returns improve responsiveness; they do not remove the full-region generator's seconds-long latency. Whole-browser memory, physical touch devices, sustained long-session load and ordinary-laptop performance remain **Pending verification**.
