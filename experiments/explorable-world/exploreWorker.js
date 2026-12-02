// A City of Cities — EXPLORE-01 worker: the whole exploration session (world, growth, generators) runs here, off the page's
// main thread. The page receives plain render data only. Messages in:
//   init   { worldSeed }                         origin region, then the frontier
//   grow   { gx, gy, parentChunkId, bridge? }     one player decision
//   replay { decisions }                         rebuild from seed + decisions (restart / reload)
// Messages out: status, region, blocked, frontier, error.
import { ExplorationSession, EXPLORE } from './ExplorationSession.js';
import { surveyRegion } from './frontierSurvey.js';
import { cityRoot } from '../city-of-cities/NetworkIntegrity.js';

let session = null;
const post = (msg, transfer = []) => self.postMessage(msg, transfer);

// Only what the views draw (terrain fields, network edges, buildings), so the page deserialises less.
function renderLayers(layers) {
  const { terrain, city } = layers; const f = terrain.fields;
  const fields = { grid: f.grid, height: f.height, slope: f.slope, waterMask: f.waterMask, buildableMask: f.buildableMask, transitionWeight: f.transitionWeight, waterSurface: f.waterSurface, stats: f.stats };
  return { terrain: { fields, config: terrain.config }, network: { nodes: city.network.nodes, edgePorts: city.network.edgePorts, edges: city.network.edges.map(e => ({ id: e.id, from: e.from, to: e.to, kind: e.kind, roadClass: e.roadClass, width: e.width, points: e.points, source: e.source ?? null, ramp: e.ramp ?? null, tunnel: e.tunnel ?? null })) },
    buildings: { buildings: city.buildings.buildings } };
}
function regionSummary(chunk, event = null, bridge = null) {
  const ni = event?.networkIntegrity ?? null; const reach = cityRoot(session.world, EXPLORE.origin).reach;
  return { chunkId: chunk.chunkId, gx: chunk.worldCoordinate.gx, gy: chunk.worldCoordinate.gy, role: chunk.role, step: chunk.growthStep ?? 0, parentChunkId: chunk.parentChunkId ?? null,
    counts: chunk.outputs.counts, dna: chunk.outputs.localDNA ? { dominant: chunk.outputs.localDNA.dominantPrototype, weights: chunk.outputs.localDNA.weights, outcome: chunk.outputs.localDNA.outcome } : null,
    signatures: chunk.outputs.signatures, integrity: ni ? { result: ni.result, rootReachableLengthM: ni.rootReachableLengthM, geographicLengthM: ni.geographicLengthM } : null,
    bridge: bridge?.status === 'built' ? bridge : null, connectedM: Math.round(chunk.outputs.roadGraph.filter(([a]) => reach.has(`${chunk.chunkId}:${a}`)).reduce((s, e) => s + e[2], 0)) };
}
function frontier() {
  const t0 = performance.now();
  const options = session.options();
  const tiles = options.map(o => { const s = surveyRegion(session, o); return { option: o, survey: s }; });
  const transfer = tiles.flatMap(t => [t.survey.elevation.buffer, t.survey.water.buffer, t.survey.reach.buffer]);
  post({ type: 'frontier', tiles, regionCount: session.regionCount, maxRegions: EXPLORE.maxRegions, decisions: session.decisions, ms: Math.round(performance.now() - t0) }, transfer);
}
function grow(d) {
  post({ type: 'status', text: 'growing', decision: d });
  const r = session.grow(d);
  if (!r.grown) { post({ type: 'blocked', decision: r.decision, obstacle: r.obstacle, bridge: r.bridge, ms: r.ms }); return; }
  post({ type: 'region', summary: regionSummary(r.chunk, r.event, r.bridge), layers: renderLayers(r.layers), ms: r.ms, decision: r.decision });
  for (const x of r.revised ?? []) post({ type: 'region', summary: regionSummary(x.chunk), layers: renderLayers(x.layers), revised: true });
}

self.onmessage = ({ data }) => {
  try {
    if (data.type === 'init' || data.type === 'replay') {
      const t0 = performance.now();
      post({ type: 'status', text: 'origin' });
      session = new ExplorationSession({ worldSeed: data.worldSeed ?? EXPLORE.worldSeed });
      for (const { chunk, layers } of session.initial) post({ type: 'region', summary: regionSummary(chunk), layers: renderLayers(layers), ms: Math.round(performance.now() - t0), origin: true });
      for (const d of data.decisions ?? []) grow({ gx: d.gx, gy: d.gy, parentChunkId: d.parentChunkId, bridge: d.bridge ?? null });
      frontier();
      return;
    }
    if (data.type === 'grow') { grow(data.decision); frontier(); return; }
  } catch (error) {
    post({ type: 'error', message: `${data.type}: ${error.message}`, stack: error.stack });
  }
};
