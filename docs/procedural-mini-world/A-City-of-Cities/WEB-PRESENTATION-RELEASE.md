# WEB-PRESENTATION Release — A City of Cities Classroom Showcase

- **Date:** 2026-11-11.
- **Status:** Firebase Hosting **preview channel** deployed and verified on the hosted URL: 17 of 17 checks (`scripts/verify-web-presentation.mjs`).
- **Production:** live Hosting was not changed (last live release 2026-11-01).
- **Git:** not committed, pushed or merged.

## 1. URLs

| | URL |
| --- | --- |
| **Public presentation** | https://gameeeee-zc626--pwb-presentation-20261111-55rowtv7.web.app/experiments/procedural-film/index.html?presentation=1 |
| Site home (has a "Presentation" link) | https://gameeeee-zc626--pwb-presentation-20261111-55rowtv7.web.app/ |
| Interactive film (normal mode) | https://gameeeee-zc626--pwb-presentation-20261111-55rowtv7.web.app/experiments/procedural-film/index.html |
| **Stable Twin World** | https://gameeeee-zc626--pwb-presentation-20261111-55rowtv7.web.app/experiments/city-of-cities/index.html?world=twin |
| Zoning experiment | …/experiments/city-of-cities/index.html?world=twin&zoning=1 |
| Frontier growth experiment | …/experiments/city-of-cities/index.html?world=twin&frontierGrowth=1 |
| Combined experiment | …/experiments/city-of-cities/index.html?world=twin&frontierGrowth=1&zoning=1 |
| Local production preview | `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4300`, then http://127.0.0.1:4300/experiments/procedural-film/index.html?presentation=1 |

- **Channel:** `pwb-presentation-20261111`, project `gameeeee-zc626`.
- **Expiry:** 2026-11-18 10:40:56.
- **Access:** no sign-in needed.

## 2. What Was Built

- **Placement:** presentation mode inside the existing Interactive Procedural Film (`?presentation=1`; `&chapter=1..4` deep-links a chapter). It reuses the film's scene, worker generation, timeline, speed control, Explore view and Algorithm Inspector. Its technical chrome is hidden, not removed.
- **On screen:** the title and a short introduction, four chapters, Play/Pause, Speed, Explore 3D World (or Open Live World), Inspect Algorithm and Fullscreen.
- **Keys:** Space plays or pauses; ← / → move between slides and chapters; 1–4 jump to a chapter; F toggles fullscreen.

| Chapter | Content | Source |
| --- | --- | --- |
| 01 From Terrain to City | Live generation of one 1,024 m region, terrain → roads → blocks → parcels → buildings | the film's own worker generation (Manhattan rules); it stops at the finished city, so the film's archival Part II (seed 6201, six cities) is not shown |
| 02 Urban Identities | Live generation with Fez rules, plus a real capture of the Manhattan–Fez meeting edge; text uses dimensions measured in SCALE-01 | film generation; `twin-04-presentation-morphology-contrast.png` |
| 03 A Connected World | 6 real captures of the stable world: two cities, the RoadGraph route 6,495 m, the join, growth step 34 → 35 | TWIN-04 runtime screenshots, seed 6202 |
| 04 Emerging Landscape (labelled experimental) | 8 real captures: before/after zoning, land-use map with legend, rectangular vs frontier footprint, the 14,547 m route in frontier mode, city-to-nature, street view | TWIN-05, TWIN-06/07 and SCALE-01 runtime screenshots |

- **Only transitions are animated:** a crossfade and a slow 4 % zoom. No procedural frames were fabricated. Every slide caption states what it shows.
- **Chapter 04 text:** frontier mode is called experimental. The cities connect only late (one join at step 38) and on seed 6202 only.

## 3. Files Changed

| File | Change |
| --- | --- |
| `experiments/procedural-film/presentation.js` (new) | presentation mode (chapters, controls, stills, live links) |
| `experiments/procedural-film/presentation.css` (new) | presentation styling (the film's palette and type) |
| `experiments/procedural-film/main.js` | 2 lines: in presentation mode start on Manhattan; load `presentation.js` only in that mode |
| `experiments/city-of-cities/main.js` | twin snapshots loaded with static `new URL(…, import.meta.url)` |
| `index.html` | "Presentation" link in the main navigation |
| `scripts/verify-web-presentation.mjs` (new) | local and hosted verification |

**The bug that had to be fixed:** the twin world loaded `./showcase/*.json` with a plain `fetch`. Vite does not bundle such files, and Firebase's catch-all rewrite would have answered with `index.html`. The snapshots are now emitted assets (`assets/twin-0{1,4,6,7}-manhattan-fez-6202-*.json`).

**Not changed:** generators, City DNA, TWIN-03 to TWIN-07 behaviour and flags, `firebase.json`, the Hosting root.

## 4. Build and Verification

- **Build:** `npm run build` succeeded (17 s). `dist` contains:
  - `index.html`, `experiments/procedural-film/index.html` and `experiments/city-of-cities/index.html`
  - the presentation chunk and CSS, both chunk-worker bundles, the four twin snapshots, the presentation screenshots, and the film's MP4 and world JSON
- **Build size:** 406 MB, almost all older archive 3D models (`.glb`, up to 26 MB each) already shipped by the root site.
- **Verification (`scripts/verify-web-presentation.mjs`):**

| Check | Local preview | Hosted |
| --- | --- | --- |
| Home page links the presentation | PASS | PASS |
| Presentation loads with live WebGL generation (chapter 01) | PASS (3.2 s) | PASS (4.2 s) |
| Play / Pause, Speed | PASS | PASS |
| Chapter navigation 02 / 03 / 04, keyboard, legend, live links | PASS | PASS |
| Inspect Algorithm (existing Inspector), Explore 3D World, Fullscreen | PASS | PASS |
| Stable Twin World: 36 regions, path 6,495 m, camera orbits and zooms | PASS | PASS |
| Zoning, frontier (TWIN-07 file, query intact), combined | PASS | PASS |
| No failed requests, no console errors | PASS | PASS |
| Served page uses the same hashed bundles as the local build | PASS | PASS |

**Hosted load timeline of the live worlds (one measurement):**

| World | First region | Meeting edge visible | All regions | World ready (Grow enabled) |
| --- | --- | --- | --- | --- |
| Stable `?world=twin` | 2.3 s | 6.2 s | 32.2 s | 43.8 s |
| Frontier `&frontierGrowth=1` | 1.4 s | 4.4 s | 29.4 s | 40.9 s |

Screenshots: `docs/assets/screenshots/procedural-mini-world/web-presentation-{local,hosted}-{ch1,ch2,ch3,ch4,twin}.png`.

## 5. Recommended Classroom Sequence (about 6 minutes)

1. **Before class:** open the presentation URL, plus the Stable Twin World in a second tab. Let the twin world finish loading (about 45 s) and press F (fullscreen) in the presentation tab.
2. **Chapter 01 (1:30):** the region generates live from terrain to buildings. Press Space to pause on any stage.
3. **Chapter 02 (1:00):** Fez rules on the same engine; compare with the Manhattan inset.
4. **Chapter 03 (1:30):** two cities on one terrain and the RoadGraph route. Then switch to the Twin World tab: drag to orbit, use "Street view (eye height 1.7 m)", and press Grow once (the page pauses about 5 s).
5. **Chapter 04 (1:30):** land use and the frontier footprint. Say "experimental" for the frontier mode.
6. **Questions:** "Inspect Algorithm" opens the real parameters and data of the generated region.

## 6. Known Limitations

- **Slow full world load:** a live twin world needs about 41–44 s to be fully ready on the hosted build (25 s measured in development; the cause of the difference is not yet known). The meeting edge appears after 4–6 s.
- **Chapters 03–04 are stills.** They are real captures of verified runs; the live worlds open from their links.
- **Archival Part II:** the film's Part II (seed 6201, six cities, Chicago × Fez case) still exists in the normal film mode. It is archival and not part of the presentation.
- **A Grow step blocks the page** for about 5 s.
- **Preview expiry:** the channel expires on 2026-11-18. Production Hosting still serves the 2026-11-01 site.
