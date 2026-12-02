# CITY-02C — Chunk Grid and Grid-Based Placement Exclusion

Status: implemented and verified; pending human review. Related: [origin editing](./CITY-02C-ORIGIN-EDITING.md) · [growth priority](./CITY-02C-GROWTH-PRIORITY.md) · [interaction verification](./CITY-02C-INTERACTION-VERIFICATION.md).

Preview: <http://127.0.0.1:4470/experiments/city-02c/index.html> (`?debug=cells` labels chunk indices; `?debug=growth` draws the ranking target line).

## Phase 0: what the grid actually is

| Unit | In the implementation |
|---|---|
| World Cell / Growth Chunk | The same thing: `CHUNK_SIZE = CHUNK.size = 1,024 m` (`city-of-cities/originConfig.js`). Every growth event generates exactly one such chunk (`addGrowthChunk`), and every region, seam and frontier is indexed by it. |
| Index conversion | `WorldContext.worldToCell(x, z) = { gx: Math.round(x / 1024), gy: Math.round(z / 1024) }`. Chunk (gx, gy) covers x ∈ [gx·1024 − 512, gx·1024 + 512) and the same for z. A boundary point belongs to the east/south chunk. |
| Axes | x = east, z = south (N = −z); the camera never rotates |
| 256 m tiles | CITY-02A Growth Tiles were derived display only; there is no 256 m authoritative unit |
| CITY-02B map grid | A metric graticule (for example 500 m) deliberately offset from the cells. It was decorative, not the placement grid, and is replaced in CITY-02C. |

**Baselines:** PLAY-01E `aa1a5d19`, CITY-01 `6b657cc9`, CITY-02A `d584373f`, CITY-02B `5cba09d4`. All are reproduced after CITY-02C.

**Uncommitted changes:** unrelated edits in `seed-terrain/*` and the CITY-02A/02B work were preserved. CITY-02C edits no shared file.

## A1–A2. One authoritative placement grid; snapped origins

`experiments/city-02c/placementRules.js` is imported by both the page and the worker:

- `CELL_M = 1024`;
- `cellOf(p) = { gx: Math.round(p.x / 1024), gy: Math.round(p.z / 1024) }`, identical to `WorldContext.worldToCell` on 2,020 test points, including exact boundary points;
- `anchorOf(gx, gy) = (gx·1024, gy·1024)`, the chunk centre.

| Component | Behaviour |
|---|---|
| Map | Draws chunk boundaries at (k + 0.5)·1,024 m. When zoomed out, every 2nd, 4th, … boundary is drawn, still exactly on boundaries. Labels give the boundary Easting/Northing (E −2,560, −1,536, …). There is no second grid. |
| Origin record | Stored as the chunk `{ gx, gy }` plus anchor `x = gx·1024, z = gy·1024`. The world configuration, the preview marker, the registered core chunk (`c_gx_gy`) and the DNA-field source use that same anchor. |
| Clicks | Snap: a click at (−1,748, 200) plants in chunk (−2, 0) at (−2,048, 0); a click at (2,722, 1,324) plants in (3, 1) at (3,072, 1,024). |

![A · the placement grid is the growth-chunk grid](../../assets/screenshots/procedural-mini-world/city-02c-a-chunk-grid.png)

## A3/C1. Grid-aligned territory and exclusion

No circles are drawn in normal play:

- origins, exclusion, candidates and territory are whole chunk cells;
- roads, shorelines, blocks and buildings keep their own geometry inside generated chunks.

**Final placement policy** (`CITY-02C/chunk-placement/v1`). A chunk is forbidden for a new or moved origin of DNA *d* if, for any other origin *o*:

1. **5 × 5 exclusion:** Chebyshev distance ≤ 2 chunks.
2. **Kept CITY-02B spacing:** Euclidean anchor distance < 4,096 m when *o* has a different DNA, or < 3,072 m when it has the same DNA.

Because anchors are chunk centres, rule 2 means dx² + dz² < 16 (different DNA) or < 9 (same DNA):

| Pair | Forbidden chunks around one origin | Shape |
|---|---|---|
| Same DNA | 25 | exactly the 5 × 5 square; the 3,072 m rule adds nothing |
| Different DNA | 45 | the 5 × 5 square plus 20 cells (offsets (±3, 0…±2) and (0…±2, ±3)); 7 × 7 minus its corners |

Kilometre-scale separation is unchanged, because the growth chunk equals the World Cell.

**Other rules** (terrain, checked in the worker):
- the anchor is not in water;
- the chunk is at least 25 % buildable;
- at least 2 of 4 neighbouring chunks are at least 10 % buildable;
- Venice needs waterfront;
- the chunk is inside the extent;
- at most 4 origins.

**Diagonal and edge cases** (Node):

| Offset | Same DNA | Different DNA |
|---|---|---|
| (2, 2) | forbidden | forbidden ("Inside the 5 x 5 exclusion … (+2, +2 cells)") |
| (3, 0) | allowed | forbidden |
| (3, 2) | allowed | forbidden (3,692 m) |
| (3, 3) | allowed | allowed (4,344 m) |
| (4, 0) | allowed | allowed |

At a boundary, x = 2.5·1,024 belongs to chunk 3, and 0.001 m less belongs to chunk 2.

**One function:** `forbiddenCells()` is built by calling `spacingCheck()`, the function the commit uses, cell by cell. Node found 0 disagreements on 2 × 625 cells; the browser found 0 on its window.

## C3. Placement feedback

- **Forbidden chunks:** chunks forbidden by spacing are tinted, darker for the 5 × 5 squares and lighter for the extra different-DNA cells. Existing origins' chunks are outlined.
- **Hovered chunk:** highlighted together with its own prospective 5 × 5 footprint (dashed). It turns green only after the worker has validated its terrain; it is red with the reason when refused, and neutral while checking.
- **Never falsely eligible:** a chunk is never shown as eligible before the full validator has passed it, so the terrain stays unknown until then.
- **Refusals:** a refused click highlights the chunk and lists the reasons under it and in the panel.

![D · two overlapping 5 × 5 zones and the extra different-DNA cells](../../assets/screenshots/procedural-mini-world/city-02c-d-exclusion-5x5.png)

![E · rejected placement at chunk (−1, −1)](../../assets/screenshots/procedural-mini-world/city-02c-e-rejected-placement.png)
