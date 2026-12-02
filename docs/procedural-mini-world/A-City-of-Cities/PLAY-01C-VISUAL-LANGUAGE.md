# PLAY-01C — Visual Language: Discovery, Frontier and Growth

Status: implemented and verified in a local browser (26/26 browser checks, 4/4 production checks); pending human review. Companion reports: [frontier implementation](./PLAY-01C-FRONTIER-IMPLEMENTATION.md) · [visual verification](./PLAY-01C-VISUAL-VERIFICATION.md).

## Problem

In PLAY-01B the unrevealed world was a flat `#e6e1d5` fill. Land was drawn as `rgb(233,228,216)`, low buildings as `rgb(226,221,212)`. Unknown space, natural terrain and low urban fabric were the same colour within a few units, so growth read as rectangles of fabric pasted onto a blank sheet.

## Four world states

| State | Meaning (authoritative source) | Presentation |
|---|---|---|
| **Unexplored** | No committed region covers the point. No terrain, water or network exists there. | Cool slate `rgb(118,128,140)`, opaque. |
| **Revealed terrain** | Inside a committed region: terrain, water, roads and parcels are computed. Includes vacant parcels, reserves, slopes and water. | Unchanged PLAY-01A terrain raster: warm neutral earth with hillshade; water `rgb(159,195,214)`. |
| **Growing** | A request is in flight or a committed event is being presented. | Restrained warm accents on the affected place only (see below). |
| **Established** | Committed, validated buildings. | Muted blue-grey, darker with height: `rgb(204,210,218)` at 0 m to `rgb(112,122,140)` at 100 m or more. |

The state is never inferred from colour or emptiness. Vacant parcels and water are revealed terrain because a committed region contains them. Uncommitted buildings are never drawn as established geometry.

## Discovery treatment: two alternatives, one chosen

Both alternatives were built and captured from the same world (Seed 6202) and camera. The selection is an undocumented query (`?fog=a`); there is no theme control in the interface.

| | A · soft atmospheric fog | B · cartographic shadow (selected) |
|---|---|---|
| Unexplored colour | `rgb(168,176,184)` | `rgb(118,128,140)` |
| Edge feather inside data | 150 m | 44 m |
| Edge irregularity (noise) | up to 70 m | up to 36 m |
| Inner shadow | none | 16 % over 70 m |
| Data fully hidden near the edge | up to about 70 m | up to about 36 m (measured bound 42 m at 4 m resolution) |

**Why B:** A needs about 220 m of erosion to look soft. On Seed 6202 that hides the western waterfront and the canal mouth, both real computed data. B keeps the soft, non-rectangular edge but hides far less, and its darker slate separates unknown from known at a glance without dominating the city. The thin inner shadow reads like the hachured edge of a survey map.

![A · soft atmospheric fog (not selected)](../../assets/screenshots/procedural-mini-world/play-01c-fog-a-compare.png)

![B · cartographic shadow (selected)](../../assets/screenshots/procedural-mini-world/play-01c-b-after.png)

## Growth marks

Warm hues are reserved for growth. Each mark has one meaning, and none uses neon, glow outlines, particles or screen effects.

| Mark | Meaning | Source |
|---|---|---|
| Faint tan lots, thin warm edge | **Urban growth frontier:** vacant, legally accessed, buildable lots within 30 m of a committed building. | The worker's candidate index. A lot is removed after the worker refuses it for a lot-specific reason. |
| Dashed warm circle, 120 m | Reach of a pull at the cursor. | `PlaySession.select` radius. |
| Warm wash on lots inside the circle (fading with distance) | Lots the solver may choose. | Same filter as the solver: below height limit, forward offset of at least -12 m when moving. |
| Solid warm outline | The lot a click would act on (Touch). | Same point-in-lot test as the solver. |
| Dashed warm outline | Provisional: the lot the solver will try next (pull), or the lot being computed. Never filled like a building. | Same score as the solver. In 7/7 recorded commits the outlined lot was the committed lot. |
| Warm fill fading over 0.9 s | Just committed. Removed automatically; the building then reads as established. | The accepted result. |
| Soft light glow in the fog, slow pulse | A survey (region reveal) is being computed. Fog is not lifted until the region is committed. | In-flight request. |
| Advancing fog front | A committed region is being presented: the fog recedes from the known side over 1.6 s while terrain, water and roads draw. | The committed region, plus the mask from before the commit. |
| Small red cross and short label, 2.4 s | Refused growth; the world did not change. | The worker's refusal reason, first clause. |

## What is never shown

- No terrain, water, road, lot or building outside committed regions. Fog is opaque there, and the reveal front only reveals data that was already committed.
- No building before its validated commit. Prediction is an outline only.
- No land-use colouring: the world has no program data.
- No technical cell boundaries in normal play. `?debug=cells` shows data boundaries (solid), frontier cells (dashed) and fog at 55 % opacity, which exposes the presentation band over computed data.

![Debug view: data boundaries, frontier cells and the presentation band](../../assets/screenshots/procedural-mini-world/play-01c-debug-cells.png)
