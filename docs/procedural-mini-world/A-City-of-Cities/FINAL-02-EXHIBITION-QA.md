# FINAL-02 Exhibition QA (Production)

- **Date:** 2026-11-16.
- **Question:** does the exhibition and sandbox work as one production website, served by Firebase Hosting rules from the production build, without performance regressions or research inaccuracies?
- **Verdict:** PASS (6 of 6 production checks). Not deployed; deployment is described in [FINAL-02-PREVIEW-DEPLOYMENT-PLAN.md](./FINAL-02-PREVIEW-DEPLOYMENT-PLAN.md) and needs explicit approval.
- **How it was tested:** `npm run build`, then `firebase serve --only hosting` (Firebase CLI 15.31.0, local only, the real `firebase.json`, project `gameeeee-zc626`; nothing is published) and `scripts/verify-final-02.mjs` (Playwright, Chrome, clean browser context per check, software WebGL).
- **Evidence:** `experiments/hybrid-dual-mobility/evidence/final-02.json`.

## 1. Pass / Fail

| Check | What it proves | Result |
| --- | --- | --- |
| D1 Hosting | routes, rewrite and MIME types under the real Firebase Hosting rules | PASS |
| J1 Journey 1920 × 1080 | exhibition → research → sandbox → open F → 2D / 3D → Scenario Comparison → back to exhibition, with real clicks | PASS |
| J2 Layout 1440 × 900 | deep link `#compare`, no horizontal overflow; Presentation deep link; background warm-up keeps the UI responsive | PASS |
| R1 Refresh | `?load=final` reloads to the same F (buildings signature `7B211C07` twice) | PASS |
| P2 Performance | clean-session numbers (section 4) inside the stated budgets | PASS |
| I1 Integrity | F matches its export; research statements and limits shown; protected files unchanged; no browser error | PASS |

## 2. Tested Routes (Firebase Hosting local server)

| Route | Result |
| --- | --- |
| `/` and `/index.html` | 200, landing page |
| `/exhibition/index.html` and `/exhibition/` | 200, exhibition |
| `/exhibition` (no slash) | 301 → `/exhibition/` |
| `/exhibition/index.html#compare` | opens at the comparison chapter (fixed in FINAL-02, see section 6) |
| `/experiments/hybrid-dual-mobility/index.html` | 200, sandbox |
| `…/index.html?from=exhibition&load=final` | 200; regenerates F identical to its export, also after reload |
| `…/index.html?from=exhibition&present=1` | 200; Presentation Mode starts |
| unknown path | 200, landing page (rewrite `** → /index.html`) |

MIME types: JS modules and both Workers `application/javascript`; scenario file `application/json`; GLB `model/gltf-binary`; PNG `image/png`; CSS `text/css`. The local server sends no `Cache-Control` header (section 5 of the deployment plan).

## 3. Screenshots (production build via Firebase Hosting local server, seed 6202)

- A, exhibition opening view, 1920 × 1080: ![A](../../assets/screenshots/procedural-mini-world/final-02-a-exhibition-landing-after.png)
- B, research overview, three levels and the 83-building analysis (B-C vs B-A / B-B): ![B](../../assets/screenshots/procedural-mini-world/final-02-b-research-overview-after.png)
- C, interactive sandbox with F opened from the exhibition: ![C](../../assets/screenshots/procedural-mini-world/final-02-c-interactive-sandbox-after.png)
- D, 3D massing of F (1,207 buildings): ![D](../../assets/screenshots/procedural-mini-world/final-02-d-3d-massing-after.png)
- E, Scenario Comparison, F vs the procedural city (bridge C2 added): ![E](../../assets/screenshots/procedural-mini-world/final-02-e-scenario-comparison-after.png)
- F, final outcome in 3D comparison: ![F](../../assets/screenshots/procedural-mini-world/final-02-f-final-outcome-3d-compare.png)

## 4. Performance (clean session, production build)

| Measure | Value | Note |
| --- | --- | --- |
| Exhibition DOMContentLoaded / load | 42 ms / 94 ms | JS about 10 kB; no long task |
| Exhibition PNG requests before scrolling | 2 | figures load lazily |
| GLB requests from exhibition or sandbox | 0 | legacy models never loaded on these routes |
| Open F (`?load=final`) | 8.9 s | full generation of the exported scenario |
| 3D init / switch to 3D | 27 ms / 154 ms | 1,207 buildings; 23.5 fps in software WebGL |
| Presentation startup | 12.4 s | five story stages |
| Background comparison warm-up | 20 pairs in 5.6 s | worker; long tasks during it 61 and 95 ms |
| Stage switch during warm-up / next frame | 19.7 ms / 0.8 ms | UI stays responsive |
| First comparison after warm-up | 8.5–10.4 ms | FINAL-01 fix holds |
| Heap | 15 MB (sandbox), 43 MB (Presentation) | |
| Longest sandbox main-thread task | 612 ms | handling of the generation result |

**Startup cost of background comparison preparation:** none measured. The warm-up starts after the stages exist and runs in the consequences worker; the main thread keeps frames under 100 ms during it.

**Attribution of sandbox long tasks** (separate probe on the same build): 115 ms right after F is applied, 388 ms when saving a scenario. The first manual Scenario Comparison of a new pair took about 0.5 s; the reverse pair 17 ms. These come from the editor code unchanged since FINAL-01 (HYBRID-09 scenario flow) and are not regressions, so they were not changed ("only fix measured regressions"). Recorded as a known cost.

## 5. Research Consistency

- F opened from the exhibition equals its export and Node: network `35D48E1E`, blocks `E0B88C02`, parcels `9471CF14`, buildings `7B211C07`; consequences 3,143 direct / 2 secondary / 0 unexpected.
- The 83-building analysis is shown as 32 / 25 / 26, equal to `evidence/hybrid-12.json`, with the statement that the result is not a new typology.
- P1 / P2 reasoning is on the page: F keeps P1; P2 is 2.0 m shorter but re-cuts the programmed south quay. **CORRECTED by LAB-01A / LAB-01A.1:** P2 does not re-cut the south quay (identical lot polygons; the 8 lots only received new parcel ids). The page text was corrected on 2026-11-16; see [LAB-01A1-RESEARCH-CORRECTION.md](./LAB-01A1-RESEARCH-CORRECTION.md).
- All nine limitations are visible, including the seven HYBRID-12 limits.
- The network-signature algorithm (`NetworkGraph.js`) is unchanged; the browser / Node `atan2` difference stays documented. 95 protected files match the pre-FINAL-02 hashes.

## 6. Defects Found and Fixed

| Defect | Cause | Fix |
| --- | --- | --- |
| Deep link `/exhibition/index.html#compare` did not open at the chapter | content is rendered by JS after the browser tried to scroll to the hash | `exhibition/exhibition.js`: after rendering and on `load`, scroll the hash target into view instantly (in-page navigation keeps smooth scrolling) |

Not defects (adapted the test instead): opening F imports it as scenario F, so Save is correctly disabled ("Saved as F"); the journey undoes, saves the procedural city and compares F against it.

## 7. Asset Analysis (`dist/`, nothing changed)

| Type | Files | Size |
| --- | --- | --- |
| PNG | 578 | 341.9 MB |
| GLB | 11 | 123.4 MB |
| JSON | 10 | 15.3 MB |
| MP4 | 1 | 8.5 MB |
| JS | 472 | 8.4 MB |

Largest files: `tiny_tokyo` GLB 25.2 MB, `08.glb` 23.1 MB, `v_02` 18.0 MB. These belong to legacy pages; the exhibition and sandbox never request them (P2), and the landing page loads them lazily from the terrain-seam view only. The size affects the first upload, not visitors of the exhibition.

## 8. Regressions

Run sequentially after the final `npm run build` (build passes): final-01 8/8, HYBRID-12 6/6 (first run: Node exited with a segmentation fault after checks A and B passed; a rerun alone passed 6/6), HYBRID-11 9/9, HYBRID-10 10/10, HYBRID-09 14/14. Evidence and screenshots of older tasks were backed up before and restored after these runs.

## 9. Risks

| Risk | Severity | Note |
| --- | --- | --- |
| Deployment not approved | blocking by design | plan ready, not executed |
| Tested on a local Firebase server, not on Firebase's CDN | low | same `firebase.json` rules; a preview channel would confirm |
| No cache headers on hashed assets | low | proposal only, in the deployment plan |
| 3D measured with software WebGL | low | real GPUs expected faster |
| Sandbox long tasks 388–612 ms on generation / save; first manual comparison about 0.5 s | low | pre-existing, documented |
| Desktop only | known limit | no mobile layout |
| One Node segmentation fault in the HYBRID-12 verifier (test process, not the website) | low | not reproduced on rerun (6 of 6) |
