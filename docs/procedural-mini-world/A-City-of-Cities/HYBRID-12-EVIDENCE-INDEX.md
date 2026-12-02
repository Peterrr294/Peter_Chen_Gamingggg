# HYBRID-12 Evidence Index

Every item below exists in the repository and was produced by the application or the generator. Nothing is a reference image or a mock-up.

**Common parameters:**
- seed 6202, cell (2, 1);
- generator "HYBRID-01.5 v1" with HYBRID-05.1 parcel identity;
- desktop 1500 × 960 screenshots (2× pixel ratio) unless stated.

**Where each figure's parameters are recorded:**
- HYBRID-12 figures: the screenshot captions and the per-experiment `meta` blocks (seed, scenario, boundary, controlled variables, inputs) in `experiments/hybrid-dual-mobility/evidence/hybrid-12.json`;
- earlier figures: their own task's evidence JSON and report.

## Data and Scenario Exports

| Item | Path |
| --- | --- |
| HYBRID-12 results (all three experiments, final design, integrity, browser evidence) | [hybrid-12.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-12.json) |
| Final design F, scenario file (Save State format + scenario block) | [final-design.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-12/final-design.json) |
| Procedural baseline O, scenario file | [baseline.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-12/baseline.json) |
| Network-signature diagnosis (browser vs Node) | [network-signature-diagnosis.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-12/network-signature-diagnosis.json) |
| HYBRID-03 preview performance, three isolated runs before and after the fix | [hybrid-03-isolated-repeats.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-12/hybrid-03-isolated-repeats.json) |
| HYBRID-05 historical scenario files (A / B / C) | [hybrid-05-baseline/](../../../experiments/hybrid-dual-mobility/evidence/hybrid-05-baseline/) |
| Earlier experiment data reused as inputs | [hybrid-04.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-04.json) · [hybrid-07.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-07.json) · [hybrid-08.json](../../../experiments/hybrid-dual-mobility/evidence/hybrid-08.json) |
| Scripts | `scripts/verify-hybrid-12.mjs` (research runner) · `scripts/diagnose-network-signature.mjs` (read-only diagnosis) |

## 1. Procedural Generation Framework

| Figure | File | Scenario · boundary · controlled |
| --- | --- | --- |
| Procedural baseline, 2D plan | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-final-baseline-2d-after.png) | O · 512 m study area · no design input |
| Procedural baseline, 3D massing | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-final-baseline-3d-after.png) | O · camera of the final design · colour = Manhattan / Venice zone |
| The same city, whole cell, 3D | ![](../../assets/screenshots/procedural-mini-world/hybrid-10-b-original-3d-massing-after.png) | HYBRID-10 B · 1024 m cell |

## 2. User Intervention and Control Logic

| Figure | File | Scenario · boundary · controlled |
| --- | --- | --- |
| Workspace: grouped modes, state chips, map badge | ![](../../assets/screenshots/procedural-mini-world/hybrid-09-a-initial-workspace-after.png) | HYBRID-09 A |
| Invalid draft rejected (point in water) | ![](../../assets/screenshots/procedural-mini-world/hybrid-09-b-road-bridge-editing-debug.png) | HYBRID-09 B |
| DNA + density draft before Apply | ![](../../assets/screenshots/procedural-mini-world/hybrid-09-d-density-dna-debug.png) | HYBRID-09 D |
| Land-use draft before Apply | ![](../../assets/screenshots/procedural-mini-world/hybrid-09-e-land-use-debug.png) | HYBRID-09 E |

## 3. Infrastructure Comparison (Experiment A)

| Figure | File | Scenario · boundary · controlled |
| --- | --- | --- |
| C2 at P1 against no extra crossing (route O → D shown for both) | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-infra-p1-vs-none-compare.png) | A-B vs A-A · study area; fixed O / D · only C2 varies |
| C2 at P2 against no extra crossing | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-infra-p2-vs-none-compare.png) | A-C vs A-A · same camera |
| Crossing proposals over K1 (P1 … P4) | ![](../../assets/screenshots/procedural-mini-world/hybrid-04-proposals-debug.png) | HYBRID-04 |

## 4. DNA Morphology Comparison (Experiment B)

| Figure | File | Scenario · boundary · controlled |
| --- | --- | --- |
| Manhattan-dominant, 3D | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-dna-a-3d-compare.png) | B-A · identical camera for A / B / C, centred on (1925, 960); it shows the central part of the nine-disc region · colour = DNA weight |
| Venice-dominant, 3D | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-dna-b-3d-compare.png) | B-B · same |
| Mixed, 3D (blue / orange / grey-purple = Manhattan / Venice / blended rules) | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-dna-c-3d-compare.png) | B-C · same |
| 2D plans of the same experiment (A / B / C) | ![](../../assets/screenshots/procedural-mini-world/hybrid-07-a-manhattan-after.png) ![](../../assets/screenshots/procedural-mini-world/hybrid-07-b-venice-after.png) ![](../../assets/screenshots/procedural-mini-world/hybrid-07-c-mixed-after.png) | HYBRID-07 (same inputs; same 2D camera) |
| Compare C against the baseline (2D) | ![](../../assets/screenshots/procedural-mini-world/hybrid-07-c-vs-d-compare.png) | HYBRID-07 |

## 5. Program and Waterfront Comparison (Experiment C)

| Figure | File | Scenario · boundary · controlled |
| --- | --- | --- |
| Procedural program, K1 close-up | ![](../../assets/screenshots/procedural-mini-world/hybrid-08-a-procedural-after.png) | HYBRID-08 A · same camera for A / B / C |
| Residential / Mixed Use (purple = geometric active frontage) | ![](../../assets/screenshots/procedural-mini-world/hybrid-08-b-residential-mixed-after.png) | HYBRID-08 B |
| Waterfront Commons (green open space) | ![](../../assets/screenshots/procedural-mini-world/hybrid-08-c-commons-after.png) | HYBRID-08 C |
| Commons against developed waterfront, 3D Compare | ![](../../assets/screenshots/procedural-mini-world/hybrid-10-f-commons-vs-developed-after.png) | HYBRID-10 F |

## 6. Final Integrated Urban Design (scenario F)

| Figure | File | Scenario · boundary · controlled |
| --- | --- | --- |
| Final design, 2D plan | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-final-design-2d-after.png) | F · study area · all six dimensions set |
| Final design, 3D, identical camera to the baseline | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-final-design-3d-after.png) | F |
| F against O, 3D Compare | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-final-vs-baseline-3d-compare.png) | F vs O · identical camera |
| F against O, 2D Compare with the land routes | ![](../../assets/screenshots/procedural-mini-world/hybrid-12-final-vs-baseline-2d-compare.png) | F vs O |
| Presentation narrative and export sheet | ![](../../assets/screenshots/procedural-mini-world/hybrid-11-g-final-comparison-export.png) | HYBRID-11 G (stage E vs A) |
