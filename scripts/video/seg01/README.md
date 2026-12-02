# SEG01 — GENESIS (A City of Cities, Final Review)

A 30.0 s segment at 1920 × 1080, 30 fps, H.264 + AAC, cut at 132 BPM: 0.4545 s per beat, 1.818 s per bar, 66 beats in total. Every cut falls on a beat. Shot frame boundaries are the beat times rounded to the 30 fps grid, so the shots tile exactly 900 frames.

- Output: [seg01-genesis-preview.mp4](../../../docs/assets/videos/seg01-genesis-preview.mp4)
- Editable timeline: [timeline.json](timeline.json). It holds the shots (beat index + seconds), DNA chip text, SFX events and mix levels.
- There is no narration. The synthetic voiceover was removed after review. The soundtrack is music plus the custom SFX, with the music bed 9 dB lower than the first cut (`mix.musicDb` -14) so it reads as a quiet underscore.
- Every shot is REBOOT-01 itself: live captures, real top-down island renders and the black-and-white title card. The earlier dark coordinate/WFC opening is gone.

The live shots are recorded from the running dev server at `http://127.0.0.1:4480/experiments/reboot-01/index.html?seed=6202`. The capture drives the app through its UI (city cards and **Convert All to City (DNA)**) and the `window.__reboot` debug API. The only experiment edit is the one-line Venice card fix in `experiments/reboot-01/planCartography.js` (`k.waterStroke?.(0)`).

## Pipeline

| Step | Command | Output |
| --- | --- | --- |
| 1. Live capture (needs the 4480 dev server) | `node scripts/video/seg01/capture-live.mjs [clip ...]` | `<WORK>/frames/<clip>/`, `<WORK>/capture-meta.json` |
| 1b. Archipelago stills (needs the 4480 dev server) | `node scripts/video/seg01/capture-islands.mjs [id ...]` | `<WORK>/islands/<id>.png`, `<WORK>/islands/islands.json` |
| 2. Overlay (gallery-glass captions, City DNA card, origin legend, archipelago arrangement, title) | `node scripts/video/seg01/render-overlay.mjs` | `<WORK>/overlay/%05d.png` (900 transparent frames) |
| 3. Music + SFX | `node scripts/video/seg01/synth-audio.mjs` | `stems/music.wav`, `stems/music-{pad,sub,pulse,pluck,kick,perc}.wav`, `stems/sfx.wav` |
| 4. Assemble | `node scripts/video/seg01/assemble.mjs` | `stems/mix.wav`, final mp4 |
| 5. Verify | `node scripts/video/seg01/verify.mjs` | PASS/FAIL table, `<WORK>/verify/sheet.jpg` (4 × 3 contact sheet) |

`<WORK>` defaults to `C:/rv/seg01`, outside the repository. Override it with `SEG01_WORK`. ffmpeg is resolved in this order: `$FFMPEG`, `ffmpeg-static`, `ffmpeg` on PATH, then the imageio build recorded in `C:/rv/ff.txt`. Browser automation uses `playwright-core` with the installed Microsoft Edge (`channel: 'msedge'`).

## Shots

| Time | Beats | Shot | Source |
| --- | --- | --- | --- |
| 00:00.0–00:03.6 | 0–8 | The quiet unknown world: fresh seed-6202 island, oblique descent toward the grid | Live: cinema mode, Painterly + Atmosphere |
| 00:03.6–00:07.3 | 8–16 | Unknown island, 18 × 18 world grid | Live: World View, seed 6202 |
| 00:07.3–00:08.2 | 16–18 | Manhattan card, 2D plan → 3D chunk | Live + DNA chip 01/05 |
| 00:08.2–00:09.1 | 18–20 | Manhattan founded, growth waves | Live (City View) |
| 00:09.1–00:10.5 | 20–23 | Venice card (fixed), plan → canal chunk | Live + DNA chip 02/05 |
| 00:10.5–00:11.8 | 23–26 | Kyoto card: machiya grid, courtyard gardens | Live + DNA chip 03/05 |
| 00:11.8–00:13.2 | 26–29 | Paris card: boulevards and courts | Live + DNA chip 04/05 |
| 00:13.2–00:14.5 | 29–32 | Santorini card: cliff terraces | Live + DNA chip 05/05 |
| 00:14.5–00:21.8 | 32–48 | Five origins, then Convert All to City (DNA) fills the 4608 m island | Live (City View, cinema mode, slow orbit, Atmosphere on) + origin legend and block counter |
| 00:21.8–00:27.3 | 48–60 | God's-eye top-down zoom out over the ocean grid: six islands, each with a different city style | Six real top-down renders, arranged on the ocean grid (caption states the arrangement) |
| 00:27.3–00:30.0 | 60–66 | "A CITY OF CITIES" pure black-and-white title card (`#0a0b0c` / `#ffffff`) with the deep sub-impact | Generated |

## Music

The music is 132 BPM in D minor, with one chord every two bars. Its layers:

- Four-on-the-floor kick with heavy downbeats from beat 8 (the grid reveal).
- A warm detuned-saw pulse on eighths, ducked by the kick's sidechain. Its low-pass filter opens through the island fill.
- Off-beat sub bass, hats (sixteenths through the island fill) and claps on beats 2 and 4.
- A pluck sparkle and a pad.

From beat 48 the archipelago section breaks down to downbeat kicks only. Beats 56–60 build into the title impact on beat 60. The custom SFX are reused from the first cut, now on the 132 BPM grid: soft ticks over the opening descent, the grid ping, one rising DNA chime per city cut, whooshes into the island and archipelago sections, two risers and the title sub-impact.

## Capture-time notes

- **Painterly + Atmosphere:** both stay at the app defaults (Painterly shader, Atmosphere on) for every live shot. Only the Manhattan growth close-up, whose camera sits below the 500 m cloud deck, hides the deck display layer for that clip; cloud shadows and mist stay on. City and world data are not touched.
- **Cinema mode:** for the opening, the Manhattan growth and the island fill, the `#stage` element is stretched to the full 1920 × 1080 viewport and every DOM layer except the WebGL canvas is hidden by an injected stylesheet (display only). The grid and city-card shots keep the app interface.
- **Founding sites:** Manhattan and Venice use the 1.4–2.2 km pair search. Kyoto, Paris and Santorini each take the valid cell farthest from every existing origin.
- **Retiming:** live clips are uniformly retimed to their beat lengths. Card shots run about 3.8–5.6× faster, and the island fill runs about 11× faster.
- **Archipelago composite:** every island is a real top-down render (camera pitch -89.5°, distance 9500 m) with clouds and all UI hidden at display level only. The main island is seed 6202 with its five DNAs, captured at the end of `capture-live.mjs`. `capture-islands.mjs` grows five more islands, one style each: Grid (Chicago + Manhattan, seed 6203), Canal (Amsterdam + Venice, seed 6209), Courtyard (Fez, seed 6205), Hillside terrace (Lisbon + Santorini, seed 6206) and Radial (Paris, seed 6217). Each island is cut out along its real coastline (`islandSignedDist`, 70 m seaward) and placed on a drawn 256 m ocean grid at the `archipelago.at` positions in `timeline.json`. The islands are separate worlds; their arrangement is conceptual.
