// CITY-01 worker: every generator, validator and scheduler call runs here, never on the page's main thread.
// One request at a time per message; the page sends the next automatic step only after the previous one returned,
// so multi-origin growth cannot build an unbounded queue.
import { ComposerSession } from './ComposerSession.js';
import { validatePlacement, extentMetres, environmentOf, composeConfig } from './composerConfig.js';
import { levelOf } from './encounters.js';
import { ExplorableWorld } from '../explorable-world/ExplorableWorld.js';
import { sceneOf, building } from '../play-01a/renderData.js';
import { graphics, transfers } from '../play-01e/graphics.js';

const sessions = new Map(); let activeId = null; const probeWorlds = new Map(); const overviews = new Map();
self.postMessage({ progress: true, booted: true });
const probeWorld = seed => { if (!probeWorlds.has(seed)) probeWorlds.set(seed, new ExplorableWorld({ worldSeed: seed, terrainSource: 'continuous', originGrowth: true, urbanDNA: ['manhattan', 'venice'] })); return probeWorlds.get(seed); };
const state = s => ({ config: s.config, transitionLog: s.transitionLog.slice(-4), hash: s.stateHash(), eventCount: s.events.length, canUndo: !!s.undoStack.length });
const versions = () => [...sessions.values()].map(s => ({ instanceId: s.config.instanceId, configId: s.config.configId, origins: s.composer.origins, hash: s.stateHash(), events: s.events.length, active: s.config.instanceId === activeId }));
const tagOf = e => /01D adopt/.test(e.source ?? '') ? 'adopted' : /01E lane/.test(e.source ?? '') ? 'lane' : /01D stitch/.test(e.source ?? '') ? 'stitch' : 'kept';
function transitionOf(s) {
  const out = [];
  for (const [id, h] of s.hybrids) {
    const c = s.growth.world.chunks.get(id); if (!c?.generationParameters.growthContext?.hybrid || !s.growth.layers.has(id)) continue;
    const L = s.growth.layers.get(id); const G = (L.worldTerrain ?? L.terrain).fields.grid; const n = 32; const field = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) field[j * n + i] = h.field.w(G.originX - G.size / 2 + (i + .5) * G.size / n, G.originZ - G.size / 2 + (j + .5) * G.size / n);
    out.push({ id, primary: c.outputs.hybrid.primary, secondary: c.outputs.hybrid.secondary, parentSide: c.outputs.hybrid.parentSide, rules: c.outputs.hybrid.rules, grid: { x0: G.originX - G.size / 2, z0: G.originZ - G.size / 2, size: G.size, n }, field,
      records: h.records.filter(r => r.at).map(r => ({ rule: r.rule, x: +r.at.x.toFixed(1), z: +r.at.z.toFixed(1), w: r.w ?? null })),
      edges: L.city.network.edges.filter(e => e.kind !== 'canal').map(e => ({ t: tagOf(e), p: Float32Array.from(e.points.flatMap(p => [p.x, p.z])) })) });
  }
  return out;
}
function pack(s) {
  const scene = sceneOf(s); scene.sources = s.config.sources; scene.integration = s.integrationInfo(); scene.surveys = []; scene.transition = transitionOf(s); scene.transitionLog = s.transitionLog.slice(-8);
  const w = s.growth.world; const ports = w => (w ?? []).filter(p => p.type === 'road');
  scene.composer = { origins: s.composer.origins, establishment: s.establishment, placement: s.placement.map(p => ({ originId: p.originId, ok: p.ok, opportunity: p.opportunity, corridors: p.corridors.map(c => ({ to: c.to, distanceM: c.distanceM, blocked: c.blocked, text: c.text })) })), autoLog: s.autoLog, encounters: s.encounterLog.map(e => ({ id: e.id, level: e.level, region: e.region, grownBy: e.grownBy, pair: e.pair, eventIndex: e.eventIndex, joins: e.joins.map(j => { const ch = w.chunks.get(j.child.chunkId); const side = j.connectionId.split(':')[2]; const pos = Number(j.connectionId.split(':')[3]); const other = w.chunks.get(j.parent.chunkId); const h = other.worldOrigin; const half = 512; return { kind: j.kind, x: side.endsWith('X') ? h.x + (side === 'minX' ? -half : half) : pos, z: side.endsWith('Z') ? h.z + (side === 'minZ' ? -half : half) : pos, child: ch?.chunkId }; }), path: e.path.chunks })),
    owners: [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, cityId: c.cityId, role: c.role, gx: c.worldCoordinate.gx, gy: c.worldCoordinate.gy, hybrid: Boolean(c.outputs?.hybrid) })), ports: undefined };
  void ports;
  scene.geometrySignatures = { configId: s.config.configId, underlying: s.growth.stateHash(), chunks: [...w.chunks.values()].map(c => ({ id: c.chunkId, cityId: c.cityId, signatures: c.outputs.signatures })) };
  const owners = new Map(s.index().map(c => [c.parcel.id, c.owner])); for (const c of scene.candidates) c.owner = owners.get(c.id);
  scene.frontier = []; const g = s.growth; const origin = g.ex.originDNA; const cities = g.ex.growth.cities;
  try { for (const city of w.cities.keys()) { g.ex.originDNA = city; g.ex.growth.cities = [city]; scene.frontier.push(...g.ex.options()); } } finally { g.ex.originDNA = origin; g.ex.growth.cities = cities; }
  const t = performance.now(); scene.bitmapBytes = graphics(scene); scene.graphicsMs = performance.now() - t; return scene;
}
// Shared terrain map of the study extent, sampled from the same continuous terrain function every region uses (16 m).
function overview(seed) {
  if (overviews.has(seed)) return overviews.get(seed);
  const t0 = performance.now(); const e = extentMetres(); const step = 16; const W = Math.round((e.x1 - e.x0) / step); const H = Math.round((e.z1 - e.z0) / step);
  const env = environmentOf(seed); const hgt = new Float32Array((W + 2) * (H + 2)); const wet = new Uint8Array((W + 2) * (H + 2));
  for (let r = 0; r < H + 2; r++) for (let c = 0; c < W + 2; c++) { const p = env.point(e.x0 + (c - .5) * step, e.z0 + (r - .5) * step); hgt[r * (W + 2) + c] = p.elevation; wet[r * (W + 2) + c] = p.water ? 1 : 0; }
  const img = new Uint8ClampedArray(W * H * 4);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = (r + 1) * (W + 2) + c + 1; const shade = Math.max(-.15, Math.min(.15, -(hgt[i + 1] - hgt[i - 1] + hgt[i + W + 2] - hgt[i - W - 2]) / (24 * step / 2)));
    const col = wet[i] ? [159, 195, 214] : [233, 228, 216].map(v => Math.round(v * (1 + shade))); img.set([...col, 255], (r * W + c) * 4);
  }
  const canvas = new OffscreenCanvas(W, H); canvas.getContext('2d').putImageData(new ImageData(img, W, H), 0, 0);
  const result = { extent: e, stepM: step, width: W, height: H, ms: performance.now() - t0 }; overviews.set(seed, result);
  return { ...result, bitmap: canvas.transferToImageBitmap() };
}
self.onmessage = ({ data }) => {
  const start = performance.now(); let scene = null; let result = null; let current = sessions.get(activeId); const extra = [];
  try {
    if (data.type === 'setup') {
      const seed = composeConfig({ worldSeed: data.worldSeed, origins: [{ dna: 'manhattanGrid', x: 0, z: 0 }] }).worldSeed;
      overviews.delete(seed); const o = overview(seed); extra.push(o.bitmap); result = { ...o, seed };
    } else if (data.type === 'validate') {
      const seed = composeConfig({ worldSeed: data.worldSeed, origins: [{ dna: 'manhattanGrid', x: 0, z: 0 }] }).worldSeed;
      result = validatePlacement(probeWorld(seed), { worldSeed: seed, dna: data.dna, x: data.x, z: data.z, others: data.others ?? [] });
    } else if (data.type === 'compose') {
      if (sessions.size >= 3) { const oldest = [...sessions.keys()].find(id => id !== activeId); sessions.delete(oldest); }
      const s = new ComposerSession({ composer: data.composer }, phase => self.postMessage({ progress: true, phase }));
      sessions.set(s.config.instanceId, s); activeId = s.config.instanceId; current = s; scene = pack(s);
      result = { composed: true, instanceId: s.config.instanceId, initialHash: s.initialHash, establishment: s.establishment, initMs: s.initMs };
    } else if (data.type === 'activate') {
      if (!sessions.has(data.instanceId)) throw new Error('Unknown world version.'); activeId = data.instanceId; current = sessions.get(activeId); scene = pack(current); result = { activated: true };
    } else if (data.type === 'auto') {
      if (!current || data.instanceId !== activeId) throw new Error('Request belongs to a different world version.');
      const r = current.autoStep(); result = { done: r.done, partial: r.partial ?? false, reason: r.reason ?? null, step: r.step ?? null, accepted: r.result?.accepted ?? false, event: r.result?.event ?? null, timing: r.result?.timing ?? null, encounters: current.encounters().map(p => ({ pair: p.pair, level: levelOf(p.levels), levels: p.levels })) };
      if (r.result?.accepted) scene = pack(current);
    } else if (data.type === 'apply') {
      if (!current || data.instanceId !== activeId) throw new Error('Request belongs to a different world version.');
      result = current.apply(data.intent); if (result.accepted && result.event.target.kind === 'region') scene = pack(current);
      else if (result.accepted) result.render = { before: result.before ? building(result.before) : null, after: building(result.after) };
    } else if (data.type === 'undo') { result = current.undo(); scene = pack(current); }
    else if (data.type === 'export') result = { active: activeId, worlds: [...sessions.values()].map(s => s.export()) };
    else if (data.type === 'inspect') result = { encounters: current.encounters(), autoLog: current.autoLog, encounterLog: current.encounterLog, establishment: current.establishment, placement: current.placement };
    else throw new Error('Unknown CITY-01 request.');
    self.postMessage({ requestId: data.requestId, ok: true, result, scene, state: current ? state(current) : null, versions: versions(), workerMs: performance.now() - start }, [...extra, ...(scene ? transfers(scene) : [])]);
  } catch (error) { self.postMessage({ requestId: data.requestId, ok: false, error: error.message }); }
};
