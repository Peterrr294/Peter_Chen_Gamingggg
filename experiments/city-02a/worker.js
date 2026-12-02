// CITY-02A worker: terrain genesis, city generation and growth run here, one request at a time (never on the main thread).
import { GenesisWorld, OCEAN, CELL_M } from './GenesisWorld.js';
import { sceneOf, building } from '../play-01a/renderData.js';
import { graphics, transfers } from '../play-01e/graphics.js';

let world = null; let lastKey = null; let lastScene = null;
self.postMessage({ progress: true, booted: true });
const state = () => ({ config: { ...world.config, worldSeed: world.config.worldSeed, instanceId: world.config.configId }, hash: world.stateHash(), eventCount: world.history.length, canUndo: world.history.length > 0, transitionLog: world.session?.transitionLog.slice(-4) ?? [] });
const info = () => ({ seeds: world.seeds, history: world.history.map(({ detail, ...e }) => ({ ...e, summary: summary({ ...e, detail }) })), tiles: world.tiles(), emergence: world.emergence, cities: world.committedCells(), timings: world.timings.slice(-12) });
function summary(e) { const d = e.detail; if (!d) return ''; if (e.kind === 'plant') return `${d.seed.dna} seed at E ${Math.round(d.seed.x)} · N ${Math.round(-d.seed.z)}`; if (e.kind === 'emerge') return `${d.landKm2} km² of new land; ${d.committedChecked.length} committed cell(s) checked unchanged`; if (e.kind === 'found') return `${d.chunkId}: ${d.streets} streets, ${d.blocks} blocks, ${d.parcels} parcels, ${d.buildings} buildings`; if (e.kind === 'expand') return `${d.emergence.landKm2} km² of frontier land, then region ${d.growth.chunkId}`; if (e.kind === 'play') return `${e.intent.interaction} · ${d.target.kind === 'region' ? `region ${d.target.chunkId}` : 'one lot'}`; return ''; }
// Shared ocean map: the genesis terrain function sampled every 16 m over the study extent (same function the generators read).
function overview() {
  const t0 = performance.now(); const e = world.config.extent; const x0 = (e.gx0 - .5) * CELL_M, x1 = (e.gx1 + .5) * CELL_M, z0 = (e.gy0 - .5) * CELL_M, z1 = (e.gy1 + .5) * CELL_M; const step = 16;
  const W = Math.round((x1 - x0) / step), H = Math.round((z1 - z0) / step); const env = world.env; const h = new Float32Array((W + 2) * (H + 2));
  for (let r = 0; r < H + 2; r++) for (let c = 0; c < W + 2; c++) h[r * (W + 2) + c] = env.elevation(x0 + (c - .5) * step, z0 + (r - .5) * step);
  const img = new Uint8ClampedArray(W * H * 4);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = (r + 1) * (W + 2) + c + 1; const v = h[i];
    if (v < 0) { const d = Math.min(1, -v / 8); img.set([Math.round(176 - 30 * d), Math.round(204 - 22 * d), Math.round(220 - 12 * d), 255], (r * W + c) * 4); continue; }
    const shade = Math.max(-.15, Math.min(.15, -(h[i + 1] - h[i - 1] + h[i + W + 2] - h[i - W - 2]) / (24 * step / 2)));
    img.set([...[233, 228, 216].map(x => Math.round(x * (1 + shade))), 255], (r * W + c) * 4);
  }
  const cv = new OffscreenCanvas(W, H); cv.getContext('2d').putImageData(new ImageData(img, W, H), 0, 0);
  return { extent: { x0, x1, z0, z1 }, stepM: step, width: W, height: H, key: env.key, ms: performance.now() - t0, bitmap: cv.transferToImageBitmap() };
}
function pack() {
  const s = world.session; if (!s) return null;
  return world.run(() => {
    const scene = sceneOf(s); scene.sources = s.field.sources; scene.integration = s.integrationInfo(); scene.transition = []; scene.surveys = [];
    const owners = new Map(s.index().map(c => [c.parcel.id, c.owner])); for (const c of scene.candidates) c.owner = owners.get(c.id);
    scene.frontier = []; const g = s.growth; const origin = g.ex.originDNA; const cities = g.ex.growth.cities;
    try { for (const city of g.world.cities.keys()) { g.ex.originDNA = city; g.ex.growth.cities = [city]; scene.frontier.push(...g.ex.options()); } } finally { g.ex.originDNA = origin; g.ex.growth.cities = cities; }
    const t = performance.now(); scene.bitmapBytes = graphics(scene); scene.graphicsMs = performance.now() - t; return scene;
  });
}
self.onmessage = ({ data }) => {
  const start = performance.now(); let result = null; let scene = null; let ov = null; const extra = [];
  try {
    const before = world?.stateHash();
    if (data.type === 'init') { world = new GenesisWorld({ worldSeed: data.worldSeed, minSeparationCells: data.minSeparationCells ?? OCEAN.minSeparationCells }); lastKey = null; lastScene = null; result = { config: world.config, ocean: OCEAN }; }
    else if (data.type === 'validate') result = world.validateSeed(data);
    else if (data.type === 'act') result = world.apply(data.action);
    else if (data.type === 'apply') { const intent = { ...data.intent }; delete intent.parentHash; const r = world.apply({ kind: 'play', intent }); result = r.accepted ? { ...r.play, stateHash: r.stateHash } : { accepted: false, reason: r.reason, stateHash: r.stateHash }; if (r.accepted && r.play.event.target.kind !== 'region') { result.render = { before: r.play.before ? building(r.play.before) : null, after: building(r.play.after) }; lastScene = world.stateHash(); } }
    else if (data.type === 'undo') { const u = world.undo(); if (u) { world = u.world; result = { undone: true, ms: u.ms }; } else result = null; }
    else if (data.type === 'export') result = world.export();
    else throw new Error('Unknown CITY-02A request.');
    if (world.env.key !== lastKey) { ov = overview(); extra.push(ov.bitmap); lastKey = world.env.key; }
    const changed = world.stateHash() !== before || data.type === 'init' || data.type === 'undo';
    if (world.session && changed && lastScene !== world.stateHash()) { scene = pack(); lastScene = world.stateHash(); }
    self.postMessage({ requestId: data.requestId, ok: true, result: data.type === 'export' ? result : strip(result), overview: ov, scene, state: state(), info: info(), workerMs: performance.now() - start }, [...extra, ...(scene ? transfers(scene) : [])]);
  } catch (error) { self.postMessage({ requestId: data.requestId, ok: false, error: error.message }); }
};
const strip = r => { if (!r || typeof r !== 'object') return r; const { play, ...rest } = r; void play; return rest; };
