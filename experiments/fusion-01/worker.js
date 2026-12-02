// FUSION-01 worker (FusionWorld: growth initiation picks the location; the spatial DNA field decides the geometry). Generated from the CITY-03C worker.
import { FusionWorld as OriginWorld } from './FusionWorld.js';
import { transfersOf } from '../city-02f/FoundingWorld.js';
import { STUDY_WORLD } from '../city-02e/StudioWorld.js';
import { RULES } from '../city-02c/placementRules.js';
const CELL_M = 1024;
import { sceneOf, building, flat } from '../play-01a/renderData.js';
import { graphics, transfers } from '../play-01e/graphics.js';

let world = null; let lastScene = null; const vcache = new Map(); const versions = [];
self.postMessage({ progress: true, booted: true });
const state = () => ({ config: { ...world.config, instanceId: world.config.configId }, hash: world.stateHash(), eventCount: world.history.length, canUndo: world.history.length > 0, transitionLog: [] });
function summary(e) { const d = e.detail; if (!d) return ''; if (e.kind === 'plant') return `${d.origin.id} ${d.origin.dna === 'manhattanGrid' ? 'Manhattan' : 'Venice'} in chunk (${d.origin.cell.gx}, ${d.origin.cell.gy})`; if (e.kind === 'move') return `${d.origin} moved (${d.from.gx}, ${d.from.gy}) to (${d.to.gx}, ${d.to.gy})`; if (e.kind === 'found') return `${d.chunkId}: terrain event (land ${Math.round(d.latent.land * 100)} % to ${Math.round(d.generated.land * 100)} %), ${d.streets} streets, ${d.blocks} blocks, ${d.buildings} buildings`; if (e.kind === 'grow') return d.terrainOnly ? `terrain committed in (${d.cell.gx}, ${d.cell.gy}) by ${d.city === 'manhattanGrid' ? 'Manhattan' : 'Venice'} terrain genesis; urban growth not possible yet: ${d.reason ?? ''}` : `${d.chunkId} requested by ${d.initiatedBy === 'manhattanGrid' ? 'Manhattan' : 'Venice'}; generated from the spatial DNA field (Venice share ${d.spatialPolicy?.relativeMean?.veniceWaterNetwork ?? '-'}), stored by ${d.steward === 'manhattanGrid' ? 'Manhattan' : 'Venice'}${d.genesis ? ' after terrain genesis' : ''}`; if (e.kind === 'pocket') return `pocket (${d.window.x}, ${d.window.z}) r ${d.window.r} m: ${d.regions.map(g => `${g.id} ${g.blocks} blocks, ${g.before} → ${g.after} buildings`).join('; ')}`; if (e.kind === 'play') return `${e.intent.interaction} · ${d.target.kind === 'region' ? `region ${d.target.chunkId}` : 'one lot'}`; return ''; }
const info = selected => { const t = performance.now(); const cand = selected ? world.candidates(selected) : null; return { origins: world.origins.map(({ events, ...o }) => ({ ...o, events: events.length })), status: world.status(), roles: world.roles(), cells: world.committedCells(), candidates: cand, candidateMs: cand ? +(performance.now() - t).toFixed(1) : null, preferences: world.origins.filter(o => o.founded).map(o => { const c = world.candidates(o.dna); const p = c.list.find(x => x.preferred); return { city: o.dna, origin: o.id, target: c.target, preferred: p ? { gx: p.gx, gy: p.gy, progressM: p.progressM, why: p.why } : null }; }), encounters: world.encounters(), encounterLog: world.encounterLog, encounterStatus: world.encounterStatus(), capacity: world.capacity(), studyWorld: STUDY_WORLD, diagnostics: world.diagnostics, lastFailure: world.lastFailure, foundingFailures: world.foundingFailures.slice(-5), terrainOnly: [...(world.terrainOnly?.entries() ?? [])].map(([k, v]) => { const [gx, gy] = k.split(',').map(Number); return { gx, gy, city: v.city, event: v.event }; }), pocketWindows: world.history.filter(e => e.kind === 'pocket').map(e => ({ x: e.x, z: e.z, r: e.r })), pocketLast: world.history.filter(e => e.kind === 'pocket').at(-1)?.detail ?? null, chunkPolicies: [...(world.world?.chunks.values() ?? [])].filter(c => c.outputs).map(c => { const [gx, gy] = c.chunkId.slice(2).split('_').map(Number); const h = c.outputs.hybrid; return { id: c.chunkId, gx, gy, cityId: c.cityId, hybrid: h ? { primary: h.primary, secondary: h.secondary, rules: h.rules } : null }; }), traceTail: world.trace.events.slice(-3).map(e => ({ index: e.index, action: e.action, accepted: e.accepted, reason: e.reason, ms: e.ms, policy: e.policy ?? null, stages: e.stages.map(s => [s.stage, s.ms, s.ok, s.error?.message ?? null]) })), terrainEventsFull: world.terrainEvents, terrainEvents: world.terrainEvents.map(e => ({ id: e.id, originId: e.originId, dna: e.dna, chunk: e.chunk, dryM: e.dryM })), founding: world.foundingRecords.map(r => ({ chunkId: r.chunkId, latent: r.latent, generated: r.generated, terrainMs: r.terrainMs, cityMs: r.cityMs })), hybridRegions: world.world ? [...world.world.chunks.values()].filter(c => c.outputs?.hybrid).map(c => ({ chunkId: c.chunkId, primary: c.outputs.hybrid.primary, secondary: c.outputs.hybrid.secondary, rules: c.outputs.hybrid.rules })) : [], history: world.history.map(({ detail, ...e }) => ({ ...e, summary: summary({ ...e, detail }) })), extent: world.config.extent, rules: RULES, versions: versions.length }; };
function pack() {
  const s = world.session; if (!s) return null;
  return world.run(() => {
    const scene = sceneOf(s); { const all = new Map(); scene.pocketParts = []; for (const id of s.growth.layers.keys()) for (const b of s.growth.renderOf(id).buildings) { if (all.has(b.id)) continue; all.set(b.id, building(b)); const k = /^grammar:(.+)$/.exec(b.buildingType ?? ''); if (k) scene.pocketParts.push({ p: flat(b.footprint.polygon), role: k[1] }); } scene.buildings = [...all.values()]; }
    scene.sources = s.field.sources; scene.integration = s.integrationInfo(); scene.transition = []; scene.surveys = [];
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
    if (data.type === 'init') { world = new OriginWorld({ worldSeed: data.worldSeed }); versions.length = 0; lastScene = null; result = { config: world.config }; }
    else if (data.type === 'validate') { const k = `${world.stateHash()}|${data.dna}|${data.gx},${data.gy}|${data.excludeId ?? ''}`; if (!vcache.has(k)) { if (vcache.size > 500) vcache.clear(); vcache.set(k, data.excludeId ? world.validate('MOVE_UNFOUNDED_ORIGIN', { originId: data.excludeId, gx: data.gx, gy: data.gy }) : world.validate('PLACE_ORIGIN', { dna: data.dna, gx: data.gx, gy: data.gy })); } result = vcache.get(k); }
    else if (data.type === 'branch') { versions.push(world.export()); world = world.branch(); lastScene = null; result = { branched: true, preserved: versions.length }; }
    else if (data.type === 'act') result = world.apply(data.action);
    else if (data.type === 'info') result = { info: true };
    else if (data.type === 'apply') { const intent = { ...data.intent }; delete intent.parentHash; const r = world.apply({ kind: 'play', intent }); result = r.accepted ? { ...r.play, stateHash: r.stateHash } : { accepted: false, reason: r.reason, stateHash: r.stateHash }; if (r.accepted && r.play.event.target.kind !== 'region') { result.render = { before: r.play.before ? building(r.play.before) : null, after: building(r.play.after) }; lastScene = world.stateHash(); } }
    else if (data.type === 'undo') { const u = world.undo(); if (u) { world = u.world; result = { undone: true, ms: u.ms }; } }
    else if (data.type === 'export') result = { ...world.export(), previousVersions: versions };
    else if (data.type === 'injectFault') result = world.armTestFault();
    else if (data.type === 'city3d') result = world.city3d(data.chunkIds ?? null);
    else if (data.type === 'injectFoundFault') result = world.armFoundingFault();
    else if (data.type === 'contract') result = world.validate(data.mode, data.args);
    else if (data.type === 'trace') result = world.trace.events;
    else throw new Error('Unknown FUSION-01 request.');
    const changed = world.stateHash() !== before || data.type === 'init' || data.type === 'undo' || data.type === 'branch';
    if (world.session && changed && lastScene !== world.stateHash()) { scene = pack(); lastScene = world.stateHash(); }
    if (result && typeof result === 'object' && 'play' in result) delete result.play;
    self.postMessage({ requestId: data.requestId, ok: true, result, scene, state: state(), info: data.type === 'validate' || data.type === 'city3d' ? null : info(data.selected ?? null), workerMs: performance.now() - start }, [...(scene ? transfers(scene) : []), ...(data.type === 'city3d' ? transfersOf(result) : [])]);
  } catch (error) { self.postMessage({ requestId: data.requestId, ok: false, error: error.message }); }
};
void CELL_M;
