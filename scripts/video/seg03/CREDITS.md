# Part 03 — A World in Motion

**Project and film credit** — Zhenhao Chen. The end card uses the supplied credit “Cornell AAP — Fall 2026.” The repository identifies the capstone as Cornell DESIGN 6197/4197, *Procedural World Building*, taught by Jose Sanchez in Fall 2026. [Project README](../../../README.md) · [Course and asset credits](../../../ATTRIBUTIONS.md)

**Picture** — Live Edge captures of REBOOT-01 from the running prototype. The main island is World Seed 6202 with five City DNAs founded through the city cards: Manhattan at interaction cell (7, 8), Venice (16, 6), Kyoto (12, 15), Paris (4, 16) and Santorini (1, 7). Manhattan is dragged across a refused cell, snapped and double-click founded; the other four are dragged in and double-click founded. The worker generates and commits the terrain, roads, blocks, parcels, massing and growth. Auto-Grow, Grow Wave and Convert All to City (DNA) are the app controls; Painterly, Atmosphere and Agents are on. Zones, DNA Blend and Debug Flow are the app's own display layers over the same world state, and the camera-only Explore and City shots end on the same world hash. The archipelago shows three further islands entered through the World Seed form (6203: Chicago, Manhattan, Barcelona; 6209: Amsterdam, Venice, Kyoto; 6206: Lisbon, Santorini, Fez), each archived with Archive Island & Next and shown in the app's Archipelago World Atlas. The genesis shot slows the construction shader clock so each stage reads. Long live captures (growth, island conversion) are uniformly time-compressed to their shot length. The city card illustrations are the project's existing artwork. Full-screen shots hide page chrome with display-only CSS. [Capture](capture.mjs) · [Timeline](timeline.json) · [Prototype](../../../experiments/reboot-01/index.html)

**Sound** — The 132 BPM D-minor score rearranges PCM phrases from [Part 02's music stem](../seg02/stems/music.wav). Part 03's effects use seeded oscillators and noise. English narration uses the Part 02 voice, Microsoft Zira Desktop, with its 75 Hz high-pass and cue peak adjustment. [Part 03 audio](audio.mjs) · [Part 02 credits](../seg02/CREDITS.md)

**Masters** — The 210 s previews built here use Part 01 and the narrated Part 02 in order; the narrated preview stays in `C:/rv/seg03/assemble/` because [the final assembly](../final/assemble.mjs) publishes the reviewed master. The live master uses the score-and-effects Part 03 track beginning at 02:30. Master assembly matches Part 01's level to the other parts, then measures the combined mix. Both mixes for each duration share the same picture encode.

## Reproduce

Run in the repository root with the current prototype serving at port 4480, the installed Edge browser, the Windows narration voice and the existing FFmpeg setup.

```powershell
node scripts/video/seg03/capture.mjs --preflight
node scripts/video/seg03/capture.mjs
node scripts/video/seg03/audio.mjs
node scripts/video/seg03/assemble.mjs
node scripts/video/seg03/verify.mjs
```

Raw and resampled frames, runtime evidence and intermediate mixes are under `C:/rv/seg03/`. Final contact sheets are at `C:/rv/seg03/verify/sheet.jpg` and `C:/rv/final/sheet.jpg`.
