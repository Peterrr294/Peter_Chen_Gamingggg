# REBOOT-01 — Vision

> A compact, responsive, spatially rich procedural multi-city world where distinct urban identities emerge, expand, fuse, and can be explored at every scale.

## Core Idea

The player starts with an unknown world — a continuous terrain with water and land. They place city DNA seeds (Manhattan, Venice) onto the terrain. Each city grows outward, one development unit at a time. Where two cities meet, their spatial identities genuinely fuse: Manhattan's grid intersects with Venice's organic water network, creating hybrid blocks with mixed-DNA street walls, courtyards, and waterfronts.

## What Makes REBOOT Different

1. **One continuous world** — no chunk boundaries, no seam harmonization, no tile joins. The 3072 m world is a single terrain field.
2. **Responsive growth** — each player action produces visible results within 500 ms (cached) or 1-2 seconds (uncached). No multi-second waits hidden behind animations.
3. **Genuine DNA fusion** — morphology is driven by position-based influence fields, not by which city initiated growth. Both DNA networks are generated on the same terrain and fused by local shares.
4. **Spatial richness** — a shared morphology grammar (street walls, perimeter courtyards, corner treatments, waterfront bands) produces recognizable urban fabric at every scale.
5. **Multi-scale exploration** — seamless World View (2D map), City View (oblique 3D orbit), and Explore View (street-level first-person) of the same generated geometry.

## Creative Direction (from the Creative Director)

Quality benchmark: Pocket City Amsterdam (april-zhu.com/pocketcity)
- Deep extraction of each city's spatial DNA (not just visual style)
- Fine-grained model detail (street walls, courtyards, waterfront edges)
- Fluid multi-perspective camera switching
- Interactive generation mode where the player participates in the building process

## Architecture

REBOOT-01 composes proven modules from the existing experiment lineage:
- `reboot-01/core/rng.js` + `terrain.js` — fresh continuous terrain foundation
- `fusion-01/fusionNetwork.js` — initiator-independent DNA network fusion
- `city-03c/pocketGrammar.js` — shared morphology grammar
- `city-02f/view3d.js` — Three.js multi-view camera system
- `seed-terrain/BuildingView.js` — merged building mesh extrusion

New in REBOOT:
- Smaller development units (parcels instead of 1024 m chunks)
- Pre-cached candidate evaluation
- Incremental 3D mesh updates (no full rebuild on each growth step)
