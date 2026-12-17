# Debug Layers

[Open REBOOT-01](https://gameeeee-zc626.web.app/#play) and found a city before inspecting committed development. Use the Lab controls for shader modes, Agents, Agent Vision and Weather Debug. **Pause** and **Step** advance agents and weather one frame at a time (1/60 s per step). Camera and display settings preserve the generated world hash. Auto-Grow, when enabled, can issue Develop events through the simulation clock. [Technical architecture](./REBOOT-01-TECHNICAL-ARCHITECTURE.md)

## REBOOT-01 shader views

| View | What to inspect | Values and interpretation |
| --- | --- | --- |
| **Painterly** | The default composite of terrain, water, buildings and atmosphere. Use it to read the resulting landscape before switching to a diagnostic. | Materials use slope, elevation, seeded noise, wetness and weather lighting. The terrain raster samples every **6 m**. |
| **Slope & Cliffs** | Terrain-normal slope in degrees. Green marks valleys, amber marks terrace slopes, red marks steep ground and hatching marks the steepest areas. | Bands change at **12°, 28° and 33°**. The planning rules use separate block mean and peak checks at **28° and 33°**, tightened to **18° and 26°** for grid- and canal-dominant blocks. Rural scatter uses a **33°** maximum. |
| **Hypsometric** | Elevation bands and contours reveal valley floors, ridges and slope changes. | Land colours ramp through **0, 20, 75, 125, 180 and 240 m**. Minor contours repeat every **4 m** and index contours every **20 m**. |
| **Normals** | Mesh orientation by colour. Abrupt changes help locate flipped faces and discontinuities. | RGB encodes normalized XYZ remapped from **[−1, 1]** to **[0, 1]**. +X is east, +Y up and +Z south. |
| **Wireframe** | Triangle and mesh structure across the terrain, skirt, block plates and buildings. | Applies the wireframe material flag over the Painterly colours. Check subdivision against the terrain raster and block masks. |
| **DNA Blend** | Origin-colour mixing across terrain, plates and building masses. Check where the field crosses an interaction-cell line. | Uses the **240–1,750 m** smoothstep influence kernel with up to **12** origin colours. Hue shows relative composition and tint strength reflects total influence. The planner separately uses **0.08** as its development influence minimum. |

[Shader implementations](../../experiments/reboot-01/render.js) · [Shared spatial plan](../../experiments/reboot-01/core/plan.js)

![REBOOT-01 Slope and Cliffs view showing green valleys, amber terraces and hatched steep ground](../assets/screenshots/procedural-mini-world/reboot-01-pwb-viz-slope-after.png)

*Slope & Cliffs. Bands change at 12, 28 and 33 degrees.*

![Manhattan and Venice sharing one lattice, with the Venice share of each commit listed in the trace](../assets/screenshots/procedural-mini-world/reboot-01-mixed-debug.png)

*Seed 6202. No DNA Blend shader capture exists yet. This view reads the same local Venice share as text, from 0.00 to 1.00.*

## REBOOT-01 simulation overlays and traces

| Layer | What to inspect | Values and interpretation |
| --- | --- | --- |
| **Zones** | Compare commercial cores and arterials, mixed collector frontages, residential interiors and civic/green waterfronts. | Baseline parameters are **260 m** core, **700 m** arterial catchment, **30%** civic waterfront share and **50%** collector-edge share for mixed blocks. Built-in DNAs supply their own values. A Manhattan–Venice-only world displays zones while retaining its original geometry path. |
| **Debug Flow** (`P`) | Three particle fields show downhill direction, increasing local DNA share and the pull toward candidate frontier blocks. | Samples revealed terrain every **20 m**, shows slopes above **2°**, highlights slopes above **33°** and estimates DNA-share gradients with **±8 m** offsets. Candidate fitness varies with the active directive and controls particle count. |
| **Agents / Agent Vision** | Agents show pedestrians, vehicles and boats using mode-filtered routes. Vision draws look-ahead wedges, velocity and state colours. Yield colours distinguish following, junction and narrow-bridge conflicts. | Pedestrian, vehicle and boat ranges are **4, 16 and 14 m**. Their following gaps are **1.1, 6.5 and 8 m**. Agents use four states (Commute, Plaza Gather, Wander and Canal Cruise) and can yield for up to **2.5 s**. Vehicle streets must be at least **6 m** wide. |
| **Weather Debug** | Clear shows wind and solar incidence, Breeze shows deflection and cloud deck, Coastal Fog shows coast and valley fog, and Rain Squall shows storm flow, shadow and precipitation cones. | The nominal breeze is **6.5 m/s**. The Breeze deck is **500 m** and the fog inversion cap is **260 m**. Terrain gradients redirect uphill flow, while wind heading, speed and the selected preset drive the visible fields. |
| **Growth & Research Trace** (`G`) | Growth shows the five-stage call chain and recent Found, Grow and Wave records. Hover a frontier block to read fitness and DNA share. Code shows timings and counts, and Research connects the rules to course exercises. | Retains **14** recent entries, showing zone, directive, DNA mix, geometry parts and cold/cached timing. Placement lists **768 m** minimum origin spacing and a **33°** peak cap. The research tab records the **0.15** crossover threshold separately from the **0.08** development minimum. |

[Zoning rules](../../experiments/reboot-01/core/zoning.js) · [Flow, clock and controls](../../experiments/reboot-01/main.js) · [Agent simulation](../../experiments/reboot-01/agents.js) · [Wind and weather](../../experiments/reboot-01/wind.js) · [Trace overlay](../../experiments/reboot-01/debugOverlay.js)

![Weather Debug in Rain Squall, with the legend and storm vectors visible](../assets/screenshots/procedural-mini-world/reboot-01-weather-debug-rain-after.png)

*Weather Debug. Rain Squall preset with storm flow, shadow and precipitation cones.*

![Zones overlay with commercial, mixed, residential and civic/green blocks around the Chicago core](../assets/screenshots/procedural-mini-world/reboot-01-g1-zones-overlay-debug.png)

*Zones. Seed 6202, Chicago, Venice and Santorini, Balanced at 1.0x.*

![Venice City View with agents, live telemetry and Debug Flow particles](../assets/screenshots/procedural-mini-world/reboot-01-g2-agents-and-debug-particles.png)

*Agents and Debug Flow. Seed 6202, Chicago, Venice and Santorini, orbit 520 m, pitch -54.4 degrees.*

![Agent Vision close-up with perception wedges coloured by yield cause, velocity arrows and the state legend](../assets/screenshots/procedural-mini-world/reboot-01-pwb-agents-vision-after.png)

*Agent Vision. Seed 6202, Venice, time 0.25x, 270 m from the busiest agent cluster.*

![Growth and Research Trace overlay showing the five-stage pipeline and the live commit trace](../assets/screenshots/procedural-mini-world/reboot-01-debug-layer-after.png)

*Growth Trace. The overlay retains the 14 most recent entries.*

## Earlier diagnostic systems

- **World Grid Seam (06.2–06.3c).** The overlay draws shared edges and correction bands and reports edge height, water and road-port status. Seed **6201** used a **128 m** band. The first harmoniser tried a slope-matched join, fell back to a height-only join when the slope exceeded **35°** and the raw slope by more than **2°**, and reported unresolved edges when that also failed. **4 of 12** edges reached zero height step. Later seam classifications tracked smooth joins, valid escarpments, candidates and failures across geometry, landform, hydrology and transport. [World Grid and Seam report](./03-generative-system/world-grid-and-seam.md) · [Classified seam capture](../assets/screenshots/procedural-mini-world/06-3c-seam-classes-overall.png)
- **CITY-03A DNA diagnostics.** Open History and debug → DNA diagnostics, or use `?debug=dna`. It exposes absolute strength per origin, normalized composition, provenance, encounter state and connection flags. Strength decays from **1,024 to 4,096 m**. Below total strength **0.05**, the diagnostic has no relative composition to report. The Manhattan–Venice midpoint on seed **6202** reads **0.631 per origin** and a **50/50** relative mix. [Decay and diagnostics report](./A-City-of-Cities/CITY-03A-DNA-DECAY.md)
- **CITY-03B frontier diagnostics.** Frontier states distinguish ready candidates, hard barriers and candidates that require terrain genesis. The original four-candidate display cap hid eligible cells. In the documented Venice-led replay, the free gap to Manhattan fell from **three chunks to zero in four events**. [Frontier root-cause report](./A-City-of-Cities/CITY-03B-FRONTIER-ROOT-CAUSE.md) · [Replay verification](./A-City-of-Cities/CITY-03B-VERIFICATION.md) · [Frontier capture](../assets/screenshots/procedural-mini-world/city-03b-a-frontier-states-after.png)
- **CITY-03C morphology diagnostics.** Rule overlays trace street-wall cores, perimeter courts and Venetian waterfront rows against their street frontage and parcels. The benchmark counts facing walls within **1.2 m** across parcels as attached. The transition pocket samples Venice shares from **0.47 to 0.76**. [Benchmark](./A-City-of-Cities/CITY-03C-POCKET-BENCHMARK.md) · [Court rules capture](../assets/screenshots/procedural-mini-world/city-03c-a2-court-rules-debug.png)

![CITY-03A developer DNA diagnostics for the Manhattan–Venice transition on seed 6202](../assets/screenshots/procedural-mini-world/city-03a-b-dna-diagnostics-debug.png)
