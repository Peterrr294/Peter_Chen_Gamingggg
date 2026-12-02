import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        scene: 'scene.html',
        firstGame: 'legacy-game.html',
        portfolio: 'archive/portfolio/index.html',
        cellularNoise: 'experiments/cellular-noise/index.html',
        voxelTerrain: 'experiments/voxel-terrain/index.html',
        shaderBasics: 'experiments/shader-basics/index.html',
        pcgTerrain: 'experiments/pcg-terrain/index.html',
        flavorClashPrototype: 'experiments/flavor-clash-prototype/index.html',
        icelandRegion: 'experiments/iceland-region/index.html',
        roadProjection: 'experiments/road-projection/index.html',
        roadMesh: 'experiments/road-mesh/index.html',
        terrainSeam: 'experiments/terrain-seam/index.html',
        manhattanTerrainGreybox: 'experiments/manhattan-terrain-greybox/index.html',
        seedTerrain: 'experiments/seed-terrain/index.html',
        worldGrid: 'experiments/world-grid/index.html',
        growingWorld: 'experiments/growing-world/index.html',
        cityOfCities: 'experiments/city-of-cities/index.html',
        proceduralFilm: 'experiments/procedural-film/index.html',
        urbanSeedPlayground: 'experiments/urban-seed-playground/index.html', // EXP-01
        hybridDualMobility: 'experiments/hybrid-dual-mobility/index.html', // HYBRID-01
        exhibition: 'exhibition/index.html', // FINAL-01
        urbanFuturesLab: 'experiments/urban-futures-lab/index.html', // LAB-01B (research prototype; not linked from the exhibition)
        directionalGrowth: 'experiments/directional-growth/index.html', // GROWTH-01 (prototype; not linked from the exhibition)
        continuousGrowth: 'experiments/play-01a/index.html', // PLAY-01A (opt-in browser prototype)
        responsiveGrowth: 'experiments/play-01b/index.html', // PLAY-01B (isolated responsive discovery slice)
        growthFrontier: 'experiments/play-01c/index.html', // PLAY-01C (presentation-only discovery and frontier layer)
        dnaTransition: 'experiments/play-01d/index.html', // PLAY-01D (feature-derived discovery, continuous DNA transition)
        cartographicWorld: 'experiments/play-01e/index.html', // PLAY-01E (cartographic interface, negotiation-v2)
        worldComposer: 'experiments/city-01/index.html', // CITY-01 (multi-origin world composer)
        oceanSeeds: 'experiments/city-02a/index.html', // CITY-02A (ocean seed germination)
        gridSeeds: 'experiments/city-02b/index.html', // CITY-02B (orthogonal seed world, guided growth)
        gridOrigins: 'experiments/city-02c/index.html', // CITY-02C (grid-locked origins, convergent growth)
        originGenesis: 'experiments/city-02d/index.html', // CITY-02D (origin-first terrain, continuous DNA influence)
        worldStudio: 'experiments/city-02e/index.html', // CITY-02E (city cards, ghost placement, minimap)
        worldExplorer: 'experiments/city-02f/index.html', // CITY-02F (double-click founding, World / City / Explore views)
        coGrowth: 'experiments/city-03a/index.html', // CITY-03A (unique DNA origins, co-growth, DNA diagnostics)
        frontier: 'experiments/city-03b/index.html', // CITY-03B (frontier states, growth-time terrain genesis, encounter corridor)
        pocket: 'experiments/city-03c/index.html', // CITY-03C (pocket-scale morphology grammar)
        fusion: 'experiments/fusion-01/index.html', // FUSION-01 (initiator-independent spatial DNA fusion)
        reboot: 'experiments/reboot-01/index.html', // REBOOT-01 (playable prototype)
      },
    },
  },
});
