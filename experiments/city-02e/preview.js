// CITY-02E authoritative founding preview (pure; preview worker + Node). It mirrors GenesisOriginWorld.found() step by
// step — the same terrain event (ordinal, committed chunks, dry lift, canals), the same terrain validation, the same core
// chunk generation (ExplorableWorld configured like the session's world, G02A + canonical grid, continuous-terrain scope)
// — in a scratch world that is discarded. It never touches World State and consumes no world RNG (every generator call is
// keyed by World Seed and chunk identity). The result's signatures equal the committed chunk's outputs.signatures when the
// dependency context (World Seed, terrain events, committed chunks, DNA, chunk) is unchanged.
import { ExplorableWorld } from '../explorable-world/ExplorableWorld.js';
import { withGridPolicy, withCanonicalGrid, CANONICAL_GRID_C02B } from '../seed-terrain/NetworkGenerator.js';
import { withContinuousTerrain } from '../growing-world/WorldGrowthController.js';
import { PLACEMENT } from '../city-of-cities/originConfig.js';
import { RULES as GRID_RULES } from '../city-02b/GridWorld.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { originTerrain, terrainEvent, dryLiftFor } from '../city-02d/terrain.js';

export const PREVIEW_VERSION = 'CITY-02E/authoritative-preview/v1';
const r1 = v => Math.round(v * 10) / 10;
export const contextKey = ({ worldSeed, events, committed, dna, gx, gy }) => fnv(JSON.stringify({ v: PREVIEW_VERSION, worldSeed, events: events.map(e => e.id), committed: committed.map(c => [c.gx, c.gy]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), dna, gx, gy }));

// Simplified, transferable geometry relative to the chunk centre (roads, water samples, building footprints + heights).
export function simplify(layers, gx, gy, { maxBuildings = 2500 } = {}) {
  const ox = gx * 1024, oz = gy * 1024; const N = layers.city.network; const f = (layers.worldTerrain ?? layers.terrain).fields;
  const roads = N.edges.map(e => ({ k: e.kind, c: e.roadClass, w: e.width, p: e.points.flatMap(p => [r1(p.x - ox), r1(p.z - oz)]) }));
  const blds = (layers.city.buildings?.buildings ?? []).slice(0, maxBuildings).map(b => ({ p: b.footprint.polygon.flatMap(p => [r1(p.x - ox), r1(p.z - oz)]), h: r1(b.height) }));
  const n = 32; const water = []; const g = f.grid; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = Math.min(g.columns - 1, Math.round((i + .5) / n * g.segments)); const r = Math.min(g.columns - 1, Math.round((j + .5) / n * g.segments)); water.push(Number.isFinite(f.waterSurface[r * g.columns + c]) ? 1 : 0); }
  return { roads, buildings: blds, water: { n, cells: water } };
}

export function previewFoundation({ worldSeed, events, committed, origin, dna, gx, gy }) {
  const t0 = performance.now(); const key = contextKey({ worldSeed, events, committed, dna, gx, gy });
  const latent = originTerrain(worldSeed, []).latent;
  const e = terrainEvent(worldSeed, events.length + 1, { originId: origin, dna, gx, gy, committed, dryM: dryLiftFor(latent, dna, gx, gy) });
  const env = originTerrain(worldSeed, [...events, e]);
  const world = new ExplorableWorld({ worldSeed, terrainSource: 'continuous', originGrowth: true, urbanDNA: ['manhattan', 'venice'] });
  const run = fn => withContinuousTerrain(env, () => withCanonicalGrid(CANONICAL_GRID_C02B, fn));
  const p = run(() => world.probe(gx, gy)); const reasons = [];
  if (env.point(gx * 1024, gy * 1024).water) reasons.push('the origin anchor is still water after terrain genesis');
  if (p.buildableFraction < GRID_RULES.foundingBuildableShare) reasons.push(`only ${Math.round(p.buildableFraction * 100)} % buildable after terrain genesis`);
  if (dna === 'veniceWaterNetwork' && (p.waterFraction < PLACEMENT.waterRequiredMin || p.waterfrontBuildable < PLACEMENT.waterfrontMin)) reasons.push('no usable waterfront after terrain genesis');
  if (reasons.length) return { version: PREVIEW_VERSION, key, ok: false, reasons, ms: Math.round(performance.now() - t0) };
  const generated = run(() => { world.registerOrigin({ cityId: dna, gx, gy, reason: { policy: PREVIEW_VERSION } }); return withGridPolicy('G02A', () => world.generateChunk(world.cities.get(dna).originChunkId)); });
  const geometry = simplify(generated.layers, gx, gy);
  return { version: PREVIEW_VERSION, key, ok: true, reasons: [], terrainEvent: { dryM: e.dryM, canalWidth: e.canalWidth }, signatures: generated.chunk.outputs.signatures,
    counts: { streets: generated.layers.city.network.edges.filter(x => x.kind !== 'canal').length, canals: generated.layers.city.network.edges.filter(x => x.kind === 'canal').length, blocks: generated.layers.city.blocks.blocks.length, buildings: generated.layers.city.buildings.buildings.length }, geometry, ms: Math.round(performance.now() - t0) };
}
