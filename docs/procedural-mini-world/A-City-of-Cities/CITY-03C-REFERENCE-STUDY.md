# CITY-03C Reference Study: Pocket City (Amsterdam)

Task CITY-03C, phase 0. The reference is a qualitative benchmark only. No style, asset, building, data or code was copied.

## Source

- **Pages read (2026-11-23):**
  - <https://april-zhu.com/pocketcity?city=amsterdam>
  - <https://april-zhu.com/about>
- **Maker:** April Zhu. The attribution rests on the site and its drawing credits; the Pocket City page itself does not name an author.
- **Not read:** the other city pages (Portofino, Kyoto), the shop pages and the downloadable skill archive.

## What the Page States

| Topic | Stated on the page | Not determinable from the text |
|---|---|---|
| Site | One 170 × 170 m square ("Reguliersgracht × Keizersgracht"), 20 m scale bar | — |
| Buildings | 98 models from BAG footprints with 3DBAG LoD2.2 roofs and walls; roof openings and courtyard boundaries preserved | Street-wall continuity, plot widths, heights |
| Water | Two canals, bridges, quays with navigable openings of 6.8 × 2.4 m | Quay and building setbacks |
| Other data | PDOK aerial image (roof colours), BGT base map, AHN 2 m terrain, municipal tree register (43 trees), an OpenStreetMap extract, Rijkswaterstaat waterway data | — |
| Views | Isometric, cinematic, bridge, quayside, bird's-eye and free views; "select a feature to fly closer" | Exact camera controls; rendering technology |
| Style | Illustrative: drawn textures and hand-drawn details (doorways, windows, people, weather) | — |
| Terms | The generator skill is "Free for non-commercial use"; data credits are © 3DBAG (CC BY 4.0) and © OpenStreetMap contributors (ODbL) | Licence of the viewer code and the images |

## What CITY-03C Takes from It

The reference shows what makes a 150–250 m urban window legible. It does **not** show how to generate one. Pocket City is measured data plus illustration; our world is generated from rules.

1. **Scale.** A pocket of about 170–250 m is the right analysis frame. CITY-03C windows are complete blocks whose centroids lie within 100–110 m of a centre.
2. **Morphology is in the footprints.** Continuous street walls, shared walls between narrow plots, courtyards and building-to-water edges carry the identity. CITY-03C therefore changes the building *organisation*, not the materials.
3. **Multi-scale reading.** An overview plus flying closer to features maps onto our existing World / City / Explore camera modes. No new view mode is needed.

## What CITY-03C Does Not Take

- No 3DBAG, BAG, aerial or OpenStreetMap data. Every footprint comes from our own blocks and parcels.
- No illustrated textures, colours, seasons, people or details. The 3D view stays a neutral greybox.
- No viewer code or skill archive. Their licence is not stated, and none was downloaded.
- No Amsterdam DNA. The task forbids new DNA types.

## Consequence for the Benchmark

Our Venice sample cannot look like the reference just by adding detail. Pocket City starts from about 98 measured buildings that fill their blocks. Our Venice region fills only 17 % of its block area with parcels ([benchmark](./CITY-03C-POCKET-BENCHMARK.md#why-venice-is-sparse)). The difference is in parcelization, not in rendering, and CITY-03C reports it as such.
