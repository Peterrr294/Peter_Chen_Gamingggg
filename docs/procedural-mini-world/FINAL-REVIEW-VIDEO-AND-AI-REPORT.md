# Final Review Video Storyboard & AI Legibility Report (REBOOT-01)

- **Review Date:** Dec 2, 2026 (10am – 1pm)
- **Video Output:** [reboot-01-final-review-test.mp4](../assets/videos/reboot-01-final-review-test.mp4) (`1920×1080`, `3:30` / `210 s`, H.264 `.mp4`)

---

## 1. 3:30 (210 s) Video Storyboard

| Time | Segment | Focus & Visual Evidence |
| :--- | :--- | :--- |
| **0:00 – 0:04** | Title Card | *REBOOT-01: A City of Cities — From Flavor Clash to a Procedural Urban Archipelago* |
| **0:04 – 0:16** | **Origin: Flavor Clash (`2025.8–2025.9`)** | Fast 2 s cuts across the 6 Flavor Clash studio boards: WFC 2D road modules, 4 cultural kingdoms (Venice, Hawaii, Tokyo, Iceland), cultural diffusion & environmental hazards. |
| **0:16 – 0:30** | **Detours & Road Trials** | Honest progression through early dead-end/loop road fixes (`03-1`, `03-3`), 3×3 chunk seam conflicts (`06-1`, only 4/12 edges joined), and the `G02` static grid prototype that motivated one continuous world lattice. |
| **0:30 – 1:00** | **Layer 1 · Terrain, Massifs & Shader Lab** | 6-harmonic irregular island SDF, `223 m` ridged-noise alpine ridges, `Slope & Cliffs` shader (`<= 24°/30°/33°` cliff reserve), moving cumulus clouds & cloud shadows. |
| **1:00 – 1:45** | **Layer 2 · 5-Stage City DNA & AI Search** | Refined Nolli `2D Plan`, `3D Chunk` staged GPU growth (`Terrain -> Parcels -> Buildings`), and `AI Search (ChatGPT / Gemini)` 4-step pipeline registering custom playable cities. |
| **1:45 – 2:00** | **Layer 3 · DNA Parks & Scatter Gate** | DNA-specific green spaces (Paris axial parterre, Manhattan Great Lawn, Kyoto Karesansui, Fez Riad), 9 botanical species, and 80k+ rural scatter (`<= 33°` slope gate, zero clipping). |
| **2:00 – 2:30** | **Layer 4 · Agents, Debug Cones & Weather** | 300 FSM agents with `Agent Vision` cones + velocity vectors + `0.25x` slow-mo, 1,600 3D wind particles, `Rain Squall`, and 4 coastal harbors. |
| **2:30 – 3:18** | **Completed Experience Demo** | Full-island multi-city growth breaking out of the `[0, 4608]` square onto irregular peninsulas and linking into the Coastal Ring Road & 4 Harbor Feeders. |
| **3:18 – 3:30** | **Closing Summary** | `27/27` core + `8/8` agents/scatter + `8/8` 12-city zero-clipping, deterministic seed replay, and `ATTRIBUTIONS.md`. |

---

## 2. AI Legibility & Presentation Report (Course Prompt #5)

### What Makes the Procedural Nature Immediately Legible to External Guests
1. **Show the *Same* World Through Debug Lenses (`Shader Lab` + `Agent Vision`):**
   - Instead of talking abstractly about "slope rules" or "FSM agents", toggling `Slope & Cliffs` immediately shows red cliff reserves (`> 28°/33°`) vs. green valleys, and toggling `Agent Vision` draws live perception cones and yield vectors on the street network.
2. **Tell the *Honest Evolution Story* (`Flavor Clash` → `Seam Detours` → `REBOOT-01`):**
   - Opening with Flavor Clash's WFC tiles and showing the 3×3 seam failures (`4/12` edges) makes it crystal clear *why* REBOOT-01 uses a single continuous `40 m` lattice and `islandSignedDist` instead of isolated chunks.
3. **Separate Procedural Core vs. External UI Assets Clearly:**
   - Explicitly state during the presentation (and link [ATTRIBUTIONS.md](../../ATTRIBUTIONS.md)) that 100% of the 3D world (terrain, mountains, rivers, harbors, roads, buildings, 9 tree species, 80k+ scatter, 300 agents, clouds/weather, Web Audio) is procedural in code, while the 12 static card cover PNGs are disclaimed external UI thumbnails.

### Recommended Live Talking Points While the 3:30 Video Plays
- **At 0:16 (Detours):** *"We started with WFC tiles in Flavor Clash and 3×3 chunk grids, but seams broke between cities — so we rebuilt around one shared deterministic lattice."*
- **At 0:30 (Shader Lab):** *"Every pixel of terrain, slope, and cloud shadow is a pure function of the World Seed — switching to Slope & Cliffs shows the exact 33° course cliff gate."*
- **At 1:30 (AI Search):** *"Our 5-stage City DNA pipeline is open: even ChatGPT or Gemini can synthesize a validated City DNA JSON and drop it onto the island."*
- **At 2:00 (Agents & Time):** *"Slowing time to 0.25x with Agent Vision on reveals 300 FSM commuters yielding at junctions and bridges in < 0.05 ms per step."*
- **At 2:30 (Full Island):** *"Finally, cities break out of the square grid onto the irregular peninsulas and plug into the island-wide coastal ring and harbor network."*
