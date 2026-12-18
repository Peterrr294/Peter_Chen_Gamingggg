# Learning Journey

*A City of Cities · Cornell Procedural World Building · Fall 2026*

I began by asking how a city could be expressed as a set of spatial rules. By the final review, the question had shifted to what happens when several sets of rules act on the same place. In REBOOT-01, a city begins at an origin, but its influence changes with distance. The streets, parcels and buildings that emerge between origins are the result of those local conditions and the sequence of development.

```mermaid
flowchart TD
    A["Terrain-first chunks: read the site before choosing DNA"] --> B["Terrain Seam and 3 × 3 World Grid: diagnose shared edges"]
    B --> C["Invasion and Fusion: test rule mixing at a boundary"]
    C --> D["Multi-origin growth: expose disconnected streets and clipped parcels"]
    D --> E["CITY-03 and FUSION-01: separate initiation from spatial rules"]
    E --> F["REBOOT-01: shared 40 m lattice and local block commits"]
    F --> G["Archipelago: archive and replay island histories"]
```

## Failure → pivot summary

| Failure (measured) | Diagnosis | Pivot |
| --- | --- | --- |
| Terrain Seam / World Grid: 12 / 12 edges stepped on seed 6201 (up to 296 m), and a 128 m blend band resolved only 4. | Separate chunks have no shared world terrain. A fixed 3 × 3 layout decides adjacency before the land does. | World-coordinated C¹ terrain (06.3a-R: steps 0, 7 / 12 resolved), then growth instead of preset slots. |
| City Invasion 07.1: 8.8% of buildings with zero influence still changed. | Index-based ids and shared random streams shift with any upstream change. | Spatial ids and local random streams (07.1a): 0 unexplained changes. |
| GROWTH-01C and CITY-03: aligned streets, but 328 seam lots only 7–8 m deep. Venice parcels covered 17% of block area. | Each chunk still owned its own clipping and parcelization. | Geometry policy for seam lots. Morphology moved toward a shared plan. |
| FUSION-01: Manhattan could grow into a mixed chunk that refused Venice. | Origin-owned generation: the initiator, not the place, chose the rules. | Initiator-independent growth (hash `3dc20350`), then REBOOT-01's single shared 40 m lattice. |

Precedents, the method loop and before/after evidence for each row: [Precedents & Methodology](./PRECEDENTS-AND-METHODOLOGY.md).

## Where I started · Terrain-first chunks

The first runnable chain began with a seeded height field. It measured coast, wetness, ridges and buildable ground, then selected a City DNA to generate streets or canals, blocks, frontage parcels and extruded buildings. I could change the seed to produce a different site, or change the DNA to test a different spatial response on that site. Terrain Seam, a parallel lab, made the joint between two meshes explicit. Its downloaded building models gave the terrain a recognizable scale during inspection. [Terrain experiments](./04-experiments/terrain-experiments.md) · [Single-chunk system](./03-generative-system/system-architecture.md) · [Terrain Seam lab](../projects/flavor-clash/terrain-seam-building-scatter.md) · [Asset disclosure](../../ATTRIBUTIONS.md)

![Three grey-box cities on seed 1101: a Manhattan grid on a plain, Fez streets on a coast and Venice canals in a river valley](../assets/screenshots/procedural-mini-world/05-1-buildings-overall.png)

*Terrain-first chain 05.1, seed 1101. The same pipeline runs terrain, network, parcels and buildings for each chunk.*

![Terrain seam between joined chunks, with rivers crossing the shared edges and blurred correction bands](../assets/screenshots/procedural-mini-world/world-04-terrain-seam.png)

*WORLD-04 terrain seam. The correction bands show where two height fields are blended at a shared edge.*

## What I learned · A shared edge can pass one test and fail another

The 3 × 3 World Grid put nine 1,024 m chunks alongside each other. Seed 6201 initially had steps at all twelve shared edges. A 128 m correction band brought four edges to zero height difference without altering the chunk cores. Later diagnostics tracked geometry, landform, hydrology and transport separately. A terrain seam could line up while roads still lacked a graph connection. City Invasion & Fusion then let one city influence one neighbour’s streets, parcels and buildings. The first version still changed 8.8% of the buildings where influence was zero. Spatial IDs and stable random streams made it possible to test whether areas outside the intervention stayed identical. [World Grid and Seam](./03-generative-system/world-grid-and-seam.md) · [City Influence 07.1 and 07.1a](./03-generative-system/city-influence.md)

![Nine World Grid chunks with their shared edges highlighted](../assets/screenshots/procedural-mini-world/06-2-world-grid-overall.png)

*World Grid 06.2, seed 6201. The nine fixed slots made the shared edges easy to inspect.*

![City Invasion and Fusion 07.1: one source city invades a neighbouring chunk, with red boundary markers on the 3 by 3 grid](../assets/screenshots/procedural-mini-world/07-1-fusion-overall-after.png)

*City Invasion and Fusion 07.1. Terrain, water and the other chunks stay unchanged, but 8.8% of buildings at zero influence still changed.*

## What went wrong · Is growth the same as evolution?

Multi-origin growth let six cities produce a map through 30 reproducible steps. It exposed how much the chunk still decided. Some street segments looked aligned but had no traversable route to their origin. Roads and water at the edges could clip parcels or leave them with poor frontage. A corridor could bring two cities into adjacency and still leave each generating its own fabric. These failures made reachability, parcel frontage and hybrid geometry separate questions to test. [G02 growth](./A-City-of-Cities/G02-Procedural-Urban-Growth.md) · [Network integrity audit](./A-City-of-Cities/G02c-ROAD-GROWTH-MILESTONE-REVIEW.md) · [Boundary transition](./A-City-of-Cities/WORLD-04b-BOUNDARY-TRANSITION.md) · [CITY-03B corridor verification](./A-City-of-Cities/CITY-03B-VERIFICATION.md)

![Network debug view of a growth seam where streets meet at a chunk edge, with the status "no frontier candidate inside the influence field"](../assets/screenshots/procedural-mini-world/growth-01c-d-debug-seam-before.png)

*GROWTH-01C, `?debug=network`. Blue streets reach the city root. The seam lines up visually, but growth stops at it.*

The FUSION-01 report isolated another cause. In the recorded CITY-03B baseline, Manhattan could grow into the same mixed chunk that Venice was refused. The initiator supplied the base network, an urban seed and the access requirement, even where the two DNAs had equal mean absolute influence. FUSION-01 held the pre-growth world, terrain and boundary inputs fixed and changed only the requester. Both runs produced the same geometry and world hash, `3dc20350`. In a separate sweep, moving from Manhattan-only to Venice-only reduced median parcel frontage from 15 m to 8 m. Together these checks gave us a way to distinguish adding area from changing the form that local rules produce. [FUSION-01 report and comparisons](./A-City-of-Cities/FUSION-01-REPORT.md) · [Final Review Film Companion](./FINAL-REVIEW-COMPANION.md)

![Manhattan streets, Venetian canal-side streets and local lanes in the balanced FUSION-01 test](../assets/screenshots/procedural-mini-world/fusion-01-dna-c-compare.png)

*FUSION-01, seed 6202, chunk (−3, 1). Balanced Manhattan–Venice test with a local share gradient of ±0.2 around 0.5.*

## Where I ended up · One plan, many local outcomes

REBOOT-01 moved the street network onto one shared **40 m warped lattice**. The 256 m interaction grid is used for placement. Blocks develop locally on the underlying plan. At each position, a founded city’s absolute influence falls smoothly from full strength within 240 m to zero at 1,750 m. The relative shares guide streets, canals and local form, while terrain and water restrict where development is possible. The block generator turns this into frontage parcels, courts, building masses and flora. A new origin can replan unbuilt land while committed cells and their network stay fixed. [Shared plan source](../../experiments/reboot-01/core/plan.js) · [Technical architecture and parameters](./REBOOT-01-TECHNICAL-ARCHITECTURE.md)

The twelve built-in City DNAs let a reviewer compare distinctive rules on the same seed or move an origin and see a different overlap. Archipelago archives island seeds and their Found and Develop histories for replay. The term *evolution* in the film describes how new urban form responds to terrain, proximity and earlier development. The prototype implements local development and preserves the resulting history. [Play REBOOT-01](https://gameeeee-zc626.web.app/#play) · [Debug layers](./DEBUG-LAYERS.md) · [Experiment log](./FINAL-EXPERIMENT-LOG.md)

![Top-down World View of seed 6202 with all 12 built-in City DNAs founded on one island](../assets/screenshots/procedural-mini-world/reboot-01-m1-12-city-world-after.png)

*REBOOT-01-M1. Seed 6202, all 12 DNAs, two Grow Waves. Every city grows on the same shared lattice.*

![Archipelago World Atlas showing archived island cards and their City DNA badges](../assets/screenshots/procedural-mini-world/reboot-01-archipelago-worldview-after.png)

*REBOOT-01 Archipelago runtime capture. The atlas records each island’s seed, City DNAs and action history.*
