// CITY-02B worker: placement validation, generation, candidate evaluation and growth run here, one request at a time.
import { GridWorld, RULES, CELL_M } from './GridWorld.js';
import { sceneOf, building } from '../play-01a/renderData.js';
import { graphics, transfers } from '../play-01e/graphics.js';

let world = null; let lastScene = null;
self.postMessage({ progress: true, booted: true });
const state = () => ({ config: { ...world.config, instanceId: world.config.configId }, hash: world.stateHash(), eventCount: world.history.length, canUndo: world.history.length > 0, transitionLog: [] });
function summary(e) { const d = e.detail; if (!d) return ''; if (e.kind === 'plant') return `${d.origin.id} ${d.origin.dna === 'manhattanGrid' ? 'Manhattan' : 'Venice'} at E ${Math.round(d.origin.x)} · N ${Math.round(-d.origin.z)}`; if (e.kind === 'found') return `${d.chunkId}: ${d.streets} streets, ${d.blocks} blocks, ${d.buildings} buildings`; if (e.kind === 'grow') return `${d.chunkId} (${d.labels[0] ?? ''})`; if (e.kind === 'play') return `${e.intent.interaction} · ${d.target.kind === 'region' ? `region ${d.target.chunkId}` : 'one lot'}`; return ''; }
const info = selected => { const t = performance.now(); const cand = selected ? world.candidates(selected) : null; return { origins: world.origins.map(({ events, ...o }) => ({ ...o, events: events.length })), status: world.status(), roles: world.roles(), cells: world.committedCells(), candidates: cand, candidateMs: cand ? +(performance.now() - t).toFixed(1) : null, history: world.history.map(({ detail, ...e }) => ({ ...e, summary: summary({ ...e, detail }) })), extent: world.config.extent, rules: RULES }; };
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
  const start = performance.now(); let result = null; let scene = null;
  try {
    const before = world?.stateHash();
    if (data.type === 'init') { world = new GridWorld({ worldSeed: data.worldSeed }); lastScene = null; result = { config: world.config }; }
    else if (data.type === 'validate') result = world.validateOrigin(data);
    else if (data.type === 'act') result = world.apply(data.action);
    else if (data.type === 'info') result = { info: true };
    else if (data.type === 'apply') { const intent = { ...data.intent }; delete intent.parentHash; const r = world.apply({ kind: 'play', intent }); result = r.accepted ? { ...r.play, stateHash: r.stateHash } : { accepted: false, reason: r.reason, stateHash: r.stateHash }; if (r.accepted && r.play.event.target.kind !== 'region') { result.render = { before: r.play.before ? building(r.play.before) : null, after: building(r.play.after) }; lastScene = world.stateHash(); } }
    else if (data.type === 'undo') { const u = world.undo(); if (u) { world = u.world; result = { undone: true, ms: u.ms }; } }
    else if (data.type === 'export') result = world.export();
    else throw new Error('Unknown CITY-02B request.');
    const changed = world.stateHash() !== before || data.type === 'init' || data.type === 'undo';
    if (world.session && changed && lastScene !== world.stateHash()) { scene = pack(); lastScene = world.stateHash(); }
    if (result && typeof result === 'object' && 'play' in result) delete result.play;
    self.postMessage({ requestId: data.requestId, ok: true, result, scene, state: state(), info: info(data.selected ?? null), workerMs: performance.now() - start }, scene ? transfers(scene) : []);
  } catch (error) { self.postMessage({ requestId: data.requestId, ok: false, error: error.message }); }
};
void CELL_M;
