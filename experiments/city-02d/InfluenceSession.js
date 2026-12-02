// CITY-02D session: a copy of the PLAY-01E HybridSession (play-01e is not edited) in which the DNA field is the CITY-02D
// continuous influence model (absolute distance-decaying strength per origin). Only the field construction, the mixed-
// region trigger and the single-DNA adapter differ; topology negotiation, parcels and buildings are the PLAY-01E shared
// generator calls (negotiateNetwork, hybridUrban) unchanged.
import { DiscoverySession } from '../play-01b/DiscoverySession.js';
import { PlaySession } from '../play-01a/PlaySession.js';
import { WorldContext } from '../city-of-cities/WorldContext.js';
import { generateBuildings } from '../seed-terrain/BuildingGenerator.js';
import { createSampler } from '../seed-terrain/NetworkGenerator.js';
import { planVertical, rampImpact, rampSignature, vacateBuildings } from '../city-of-cities/RoadRampPlanner.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { HYBRID_VERSION, RULES, negotiateNetwork, hybridUrban, composition, traitLevels } from '../play-01e/HybridDNA.js';
import { shore } from '../play-01a/geometry.js';
import { influenceAt, INFLUENCE, INFLUENCE_VERSION, PROTOTYPE } from './influence.js';
export const SESSION_VERSION = `${HYBRID_VERSION} + ${INFLUENCE_VERSION}`;
const MIX_ABSOLUTE = 0.05; // a region is negotiated when BOTH DNAs reach this absolute strength somewhere inside it
const WATERY = 'veniceWaterNetwork';
const clamp01 = v => Math.max(0, Math.min(1, v));
// Same chamfer water distance as PLAY-01E (module-private there), on the region's authoritative terrain.
function waterDistance(fields) {
  const g = fields.grid; const res = 8; const n = Math.round(g.size / res); const d = new Float32Array(n * n); const INF = 1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = g.originX - g.size / 2 + (i + .5) * res; const z = g.originZ - g.size / 2 + (j + .5) * res; d[j * n + i] = shore(fields, { x, z }) < 0 ? 0 : INF; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i) d[k] = Math.min(d[k], d[k - 1] + res); if (j) d[k] = Math.min(d[k], d[k - n] + res); }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; if (i < n - 1) d[k] = Math.min(d[k], d[k + 1] + res); if (j < n - 1) d[k] = Math.min(d[k], d[k + n] + res); }
  return (x, z) => { const i = Math.max(0, Math.min(n - 1, Math.floor((x - (g.originX - g.size / 2)) / res))); const j = Math.max(0, Math.min(n - 1, Math.floor((z - (g.originZ - g.size / 2)) / res))); return d[j * n + i]; };
}
// The field the PLAY-01E negotiation reads: w(p) = secondary share of the two absolute influences at p, shifted by real
// water context (as PLAY-01E) and growth history. Sampled per street midpoint, junction, block, parcel and building.
export function influenceTransition({ policy, fields }) {
  const { primary, secondary, parentSide, sources } = policy; const water = waterDistance(fields); const g = fields.grid; const h = g.size / 2;
  const parentDist = (x, z) => parentSide === 'minX' ? x - (g.originX - h) : parentSide === 'maxX' ? g.originX + h - x : parentSide === 'minZ' ? z - (g.originZ - h) : parentSide === 'maxZ' ? g.originZ + h - z : Infinity;
  const sample = (x, z) => {
    const r = influenceAt(sources, x, z, policy.params ?? INFLUENCE); const ip = r.absolute[primary] ?? 0, is = r.absolute[secondary] ?? 0; const rel = ip + is > 0 ? is / (ip + is) : 0;
    const wet = 1 - clamp01(water(x, z) / RULES.waterReachM); const terrain = (secondary === WATERY ? 1 : -1) * RULES.waterLogit * wet;
    const w = rel <= 1e-6 ? 0 : rel >= 1 - 1e-6 ? 1 : 1 / (1 + Math.exp(-(Math.log(rel / (1 - rel)) + terrain)));
    return { w, geometric: rel, wet, history: RULES.historyBias * clamp01(1 - parentDist(x, z) / RULES.historyM), primaryInfluence: ip, secondaryInfluence: is, strength: ip + is };
  };
  return { version: SESSION_VERSION, primary, secondary, parentSide, sample, w: (x, z) => sample(x, z).w };
}

const MIXED = 0.2; // a region is a transition region when each DNA reaches at least this geometric influence inside it
const sideToward = (parent, gx, gy) => parent.gx < gx ? 'minX' : parent.gx > gx ? 'maxX' : parent.gy < gy ? 'minZ' : 'maxZ';
const portsBySide = network => { const out = { minX: [], maxX: [], minZ: [], maxZ: [] }; for (const p of network.edgePorts) out[p.side].push({ position: Math.round(p.position * 10) / 10, type: p.type, roadClass: p.roadClass, nodeId: p.nodeId, edgeId: p.edgeId, elevation: Math.round(p.elevation * 100) / 100, directionDeg: Math.round((p.directionDeg ?? 0) * 10) / 10 }); return out; };
function boundaryBlocks(blocks, grid) {
  const { originX, originZ, size } = grid; const h = size / 2; const out = { minX: { count: 0, areaM2: 0 }, maxX: { count: 0, areaM2: 0 }, minZ: { count: 0, areaM2: 0 }, maxZ: { count: 0, areaM2: 0 } };
  for (const b of blocks.blocks ?? []) { const s = new Set(); for (const p of b.polygon) { if (Math.abs(p.x - (originX - h)) < 2) s.add('minX'); if (Math.abs(p.x - (originX + h)) < 2) s.add('maxX'); if (Math.abs(p.z - (originZ - h)) < 2) s.add('minZ'); if (Math.abs(p.z - (originZ + h)) < 2) s.add('maxZ'); } for (const k of s) { out[k].count++; out[k].areaM2 += Math.round(b.area ?? 0); } }
  return out;
}

// Copied verbatim from city-of-cities/WorldContext.js (module-private there): the same metrics on the hybrid geometry.
function morphologyMetrics(city, grid) {
  const km2 = (grid.size * grid.size) / 1e6;
  const roads = city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel');
  // Dominant orientation: length-weighted circular mean of 4θ (orthogonal families fold together), in [0°, 90°).
  let sx = 0; let sz = 0; let total = 0;
  for (const e of roads) { const a = (e.axisDeg * Math.PI) / 180 * 4; sx += Math.cos(a) * e.length; sz += Math.sin(a) * e.length; total += e.length; }
  const dominantDeg = total ? ((((Math.atan2(sz, sx) * 180) / Math.PI / 4) % 90) + 90) % 90 : null;
  const quantile = (list, q) => { if (!list.length) return null; const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  const theta = ((dominantDeg ?? 0) * Math.PI) / 180; const u = [Math.cos(theta), Math.sin(theta)]; const v = [-u[1], u[0]];
  const aspects = (city.blocks.blocks ?? []).map(b => {
    const a = b.polygon.map(p => p.x * u[0] + p.z * u[1]); const c = b.polygon.map(p => p.x * v[0] + p.z * v[1]);
    const w = Math.max(...a) - Math.min(...a); const h = Math.max(...c) - Math.min(...c);
    return Math.max(w, h) / Math.max(1e-6, Math.min(w, h));
  });
  const frontage = (city.parcels.parcels ?? []).map(p => (p.frontages ?? []).reduce((s, f) => s + f.length, 0)).filter(x => x > 0);
  const heights = (city.buildings.buildings ?? []).map(b => b.height);
  const footprint = (city.buildings.buildings ?? []).reduce((s, b) => s + (b.footprintArea ?? 0), 0);
  const parcelArea = (city.parcels.parcels ?? []).reduce((s, p) => s + (p.area ?? 0), 0);
  const r = (x, d = 2) => (x === null || x === undefined ? null : +Number(x).toFixed(d));
  return {
    dominantOrientationDeg: r(dominantDeg, 2), orientationConcentration: r(total ? Math.hypot(sx, sz) / total : null, 3),
    roadDensityKmPerKm2: r(total / 1000 / km2, 2), primaryKm: r(roads.filter(e => e.roadClass === 'primary').reduce((s, e) => s + e.length, 0) / 1000, 2),
    blockAreaMedianM2: r(quantile((city.blocks.blocks ?? []).map(b => b.area), 0.5), 0), blockAspectMedian: r(quantile(aspects, 0.5), 2),
    parcelFrontageMedianM: r(quantile(frontage, 0.5), 1), buildingCoverage: r(parcelArea ? footprint / parcelArea : null, 3),
    heightMeanM: r(heights.length ? heights.reduce((a, b) => a + b, 0) / heights.length : null, 1), heightP90M: r(quantile(heights, 0.9), 1), heightMaxM: r(heights.length ? Math.max(...heights) : null, 1),
    deadEnds: deadEnds(city.network, grid),
  };
}
function deadEnds(network, grid) {
  const deg = new Map();
  for (const e of network.edges) if (e.kind !== 'canal') { deg.set(e.from, (deg.get(e.from) ?? 0) + 1); deg.set(e.to, (deg.get(e.to) ?? 0) + 1); }
  return network.nodes.filter(n => deg.get(n.id) === 1 && !n.onBoundary).length;
}

export class InfluenceSession extends DiscoverySession {
  constructor(input = {}, stage = () => {}) {
    super(input, stage);
    const w = this.growth.world; this.transition = input.transition !== false && this.config.discovery; this.hybrids = new Map(); this.transitionLog = [];
    const prior = w.addGrowthChunk; // PLAY-01B adapter: refuses a cross-DNA region
    const raw = WorldContext.prototype.addGrowthChunk;
    w.addGrowthChunk = args => {
      const policy = this.transition && args.growthContext ? this.policyFor(args) : null;
      if (!policy) { // single-DNA region: explicit local weights from the influence model (no hidden chunk switch, no refusal)
        if (!args.growthContext) return prior(args);
        const r = this.field.influence(args.gx * 1024, args.gy * 1024); const weights = { [PROTOTYPE[args.cityId]]: 1 };
        return raw.call(w, { ...args, growthContext: { ...args.growthContext, localDNA: { weights, engineDNA: args.cityId, absolute: r.absolute, strength: r.strength, outcome: 'CITY-02D single-DNA region', explanation: 'No other DNA reaches the mixing strength anywhere in this region.' } } });
      }
      const local = this.field.at(args.gx * 1024, args.gy * 1024); const parent = w.chunks.get(args.parentChunkId);
      return raw.call(w, { ...args, growthContext: { ...args.growthContext, hybrid: policy, localDNA: { ...local, engineDNA: args.cityId, parentWeights: this.field.at(parent.worldOrigin.x, parent.worldOrigin.z).weights, outcome: 'PLAY-01D continuous transition', explanation: 'Topology negotiated per edge; numbers per position; see growthContext.hybrid.' } } });
    };
    const gen = w.generateChunk.bind(w);
    w.generateChunk = id => { const r = gen(id); const pol = r.chunk.generationParameters.growthContext?.hybrid; return pol ? this.hybridize(r, pol) : r; };
    const recipe = { ...this.config, policies: Object.freeze({ ...this.config.policies, transition: this.transition ? HYBRID_VERSION : 'off' }) }; delete recipe.configId; delete recipe.instanceId;
    this.config = Object.freeze({ ...recipe, configId: fnv(JSON.stringify(recipe)), instanceId: input.instanceId ?? `transition-${fnv(JSON.stringify(recipe))}` });
    this.initialHash = this.stateHash();
  }
  // Policy snapshot stored in the chunk's growthContext (reproducible, inspectable). Null when the region holds no transition.
  policyFor({ cityId, gx, gy, parentChunkId }) {
    const other = this.field.sources.find(s => s.dna !== cityId); if (!other) return null;
    let mine = 0, theirs = 0;
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const r = this.field.influence(gx * 1024 - 512 + (i + .5) * 1024 / 9, gy * 1024 - 512 + (j + .5) * 1024 / 9); mine = Math.max(mine, r.absolute[cityId] ?? 0); theirs = Math.max(theirs, r.absolute[other.dna] ?? 0); }
    if (mine < MIX_ABSOLUTE || theirs < MIX_ABSOLUTE) return null;
    const parent = this.growth.world.chunks.get(parentChunkId).worldCoordinate;
    return Object.freeze({ version: SESSION_VERSION, primary: cityId, secondary: other.dna, parentSide: sideToward(parent, gx, gy), sources: this.field.sources, params: this.field.params, influence: { primaryMax: +mine.toFixed(3), secondaryMax: +theirs.toFixed(3) } });
  }
  hybridize(r, pol) {
    const t0 = performance.now(); const w = this.growth.world; const chunk = r.chunk; const ctx = chunk.generationParameters.growthContext;
    if (w.boundaryTransition) { this.transitionLog.push({ chunkId: chunk.chunkId, status: 'unsupported', reason: 'WORLD-04b boundary bands are outside the PLAY-01D slice' }); return r; }
    const T = r.layers.worldTerrain ?? r.layers.terrain;
    const field = influenceTransition({ policy: pol, fields: T.fields });
    const neg = negotiateNetwork({ base: r.layers.net.network, fields: T.fields, analysis: T.analysis, config: T.config, field });
    const city = hybridUrban({ terrain: T, network: neg.network, cityMatch: r.layers.city.cityMatch, urbanSeed: chunk.generationParameters.urbanSeed, centre: ctx.centre, field });
    // G02c-02 vertical alignment exactly as WorldContext.generateChunk applies it, on the negotiated plan network.
    let vertical = null; let vacated = [];
    if (ctx.vertical) {
      vertical = planVertical(neg.network, T.fields, createSampler(T.fields), { ...ctx.vertical, chunkId: chunk.chunkId });
      city.network = vertical.network; const before = city.buildings;
      ({ buildings: city.buildings, vacated } = vacateBuildings(city.buildings, T.fields, vertical.height));
      vertical.impact = rampImpact(T.fields, vertical.height, city.blocks, city.parcels, before, vacated);
    }
    const N = city.network; const o = chunk.outputs;
    const outputs = { ...o,
      signatures: { ...o.signatures, network: N.signature, blocks: city.blocks.signature, parcels: city.parcels.signature, buildings: city.buildings.signature, ...(vertical ? { ramps: rampSignature(vertical.records, vacated) } : {}) },
      ...(vertical ? { ramps: { profile: ctx.vertical.profile, records: vertical.records, vacatedBuildings: vacated, impact: vertical.impact, corridorCells: vertical.corridorCells.size } } : {}),
      counts: { roadKm: +(N.stats.roadLength / 1000).toFixed(2), networkEdges: N.edges.length, blocks: city.blocks.stats.blocks, parcels: city.parcels.stats.parcels, buildings: city.buildings.stats.buildings },
      ports: portsBySide(N), boundaryBlocks: boundaryBlocks(city.blocks, T.fields.grid), grid: N.grid ?? o.grid,
      roadGraph: N.edges.filter(e => e.kind !== 'canal').map(e => [e.from, e.to, Math.round(e.length), e.roadClass]),
      areas: { builtFootprintM2: Math.round(city.buildings.buildings.reduce((s, x) => s + (x.footprintArea ?? 0), 0)), parcelM2: Math.round(city.parcels.parcels.reduce((s, x) => s + (x.area ?? 0), 0)) },
      morph: morphologyMetrics(city, T.fields.grid), morphBase: o.morph, hybrid: { version: SESSION_VERSION, primary: pol.primary, secondary: pol.secondary, parentSide: pol.parentSide, rules: neg.counts, composition: composition(field, T.fields.grid), baseSignatures: o.signatures, ms: Math.round(performance.now() - t0) } };
    w.chunks.set(chunk.chunkId, { ...chunk, outputs });
    const { buildings: _b, ...urban } = city; void _b;
    this.hybrids.set(chunk.chunkId, { field, records: neg.records, counts: neg.counts, traits: city.traits, other: neg.other, baseNetwork: r.layers.net.network, ms: performance.now() - t0, networkMs: neg.ms });
    this.transitionLog.push({ chunkId: chunk.chunkId, status: 'transition', primary: pol.primary, secondary: pol.secondary, parentSide: pol.parentSide, rules: neg.counts, ms: Math.round(performance.now() - t0) });
    void urban;
    const shown = vertical ? { ...T, fields: { ...T.fields, height: vertical.height } } : T;
    return { chunk: w.chunks.get(chunk.chunkId), layers: { ...r.layers, terrain: shown, worldTerrain: T, net: { ...r.layers.net, network: neg.network }, city } };
  }
  // Touch/Pull on a transition region: the same per-position rule that generated it, so stored buildings reproduce.
  context(id) {
    const chunk = this.growth.world.chunks.get(id); const pol = chunk?.generationParameters.growthContext?.hybrid;
    if (id.startsWith('seam:') || !pol) return super.context(id);
    if (this.contexts.has(id)) return this.contexts.get(id);
    const g = this.growth; const L = g.layers.get(id); const T = L.worldTerrain ?? L.terrain; const gp = chunk.generationParameters; const centre = gp.growthContext.centre;
    const traits = this.hybrids.get(id)?.traits ?? traitLevels(influenceTransition({ policy: pol, fields: T.fields }));
    const value = { parcels: g.parcelsOf(id).parcels, fields: T.fields, dna: L.city.cityMatch.selectedDNA.id, regions: [id], ruleAt: traits.buildingAt,
      generate: (ruleAt, blockId) => { let b = generateBuildings({ ...g.parcelsOf(id), parcels: g.parcelsOf(id).parcels.filter(p => p.blockId === blockId) }, T.fields, L.city.cityMatch, T.config, { identity: { worldSeed: gp.urbanSeed }, ...(centre ? { centre } : {}), ruleAt }); if (gp.growthContext.vertical) b = vacateBuildings(b, T.fields, L.terrain.fields.height).buildings; return b; } };
    this.contexts.set(id, value); return value;
  }
  // Growth history decides the base. A pull that arrives from a city's territory lets THAT city grow the cell (its
  // network becomes the base of the negotiation); a touch, or a pull without such a source, keeps the PLAY-01B choice
  // (the DNA dominant at the click). Any other adjacent city is tried last. Order: history, dominant, others.
  reveal(input, position, direction, selectionMs) {
    if (!this.transition) return super.reveal(input, position, direction, selectionMs);
    const g = this.growth; const w = g.world; const primary = g.ex.originDNA; const cities = g.ex.growth.cities;
    const order = []; const len = Math.hypot(direction?.x ?? 0, direction?.z ?? 0);
    if (input.interaction === 'pull' && len > 0) { const back = { x: position.x - direction.x / len * 600, z: position.z - direction.z / len * 600 }; const c = w.chunkAt(Math.round(back.x / 1024), Math.round(back.z / 1024)); if (c) order.push(c.cityId); }
    order.push(this.field.at(position.x, position.z).engineDNA); for (const c of [...w.cities.keys()].sort()) order.push(c);
    let first = null;
    for (const city of [...new Set(order)]) {
      try { g.ex.originDNA = city; g.ex.growth.cities = [city]; const r = PlaySession.prototype.reveal.call(this, input, position, direction, selectionMs); if (r.accepted) return { ...r, grownBy: city, historyOrder: [...new Set(order)] }; first ??= r; if (!/No validated frontier/.test(r.reason ?? '')) return r; }
      finally { g.ex.originDNA = primary; g.ex.growth.cities = cities; }
    }
    return first;
  }
  static replay(saved) {
    const s = new InfluenceSession(saved.config);
    if (s.initialHash !== saved.initialHash) throw new Error('Initial transition-world geometry differs.');
    for (const e of saved.events) { const r = s.apply({ ...e, targetId: e.target.parcelId }); if (!r.accepted || r.event.id !== e.id || r.stateHash !== e.resultHash) throw new Error(`Replay mismatch ${e.id}`); }
    if (s.stateHash() !== saved.resultHash) throw new Error('Transition replay final hash differs.'); return s;
  }
}
