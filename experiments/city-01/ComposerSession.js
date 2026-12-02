// CITY-01 session: player-placed Urban DNA origins on ONE shared terrain world, grown by the existing pipeline.
//
// Built on the PLAY-01E HybridSession (negotiation-v2) without editing it or any shared module:
//   - the first origin replaces the automatic seed-based placement for this construction only (scoped, synchronous);
//   - the second origin is registered and generated exactly as PLAY-01B registers its discovered city;
//   - the DNA field uses the player's exact world-space origin points and per-origin influence radii;
//   - G03c-02 inter-city interfaces and TWIN-07 grid gates are switched on for this instance's controller only.
// Automatic growth is a deterministic scheduler that emits ordinary 'pull' events (the same rules as manual growth), so the
// existing replay reproduces a whole world from configuration + events.
import { HybridSession } from '../play-01e/HybridSession.js';
import { HYBRID_VERSION } from '../play-01e/HybridDNA.js';
import { ExplorableWorld } from '../explorable-world/ExplorableWorld.js';
import { withGridPolicy } from '../seed-terrain/NetworkGenerator.js';
import { dnaField } from '../play-01b/dnaField.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { composeConfig, validatePlacement, PROTOTYPE, SUPPORTED_DNA, COMPOSER, CELL_M, distance } from './composerConfig.js';
import { encounterState, levelOf } from './encounters.js';

const cellOf = p => ({ gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) });
const centreOf = c => ({ x: c.gx * CELL_M, z: c.gy * CELL_M });
const LEVEL_RANK = ['apart', 'influence overlap', 'adjacent territory', 'adjacent urban blocks', 'potential road connection', 'terrain-separated', 'verified road connection'];

// Scoped replacement of the automatic origin search for one synchronous construction (restored in finally).
function placeFirst(origin) {
  const proto = ExplorableWorld.prototype; const own = Object.getOwnPropertyDescriptor(proto, 'initialise');
  proto.initialise = function (cityIds) {
    if (cityIds.length !== 1 || cityIds[0] !== origin.dna) throw new Error('CITY-01 placement mismatch.');
    this.clear(); const c = cellOf(origin);
    this.placement = { policy: 'CITY-01 player placement', placed: [{ cityId: origin.dna, gx: c.gx, gy: c.gy }], failures: [] };
    this.registerOrigin({ cityId: origin.dna, gx: c.gx, gy: c.gy, reason: { policy: 'CITY-01 player placement', originId: origin.id, point: { x: origin.x, z: origin.z } } });
    return this.placement;
  };
  return () => { if (own) Object.defineProperty(proto, 'initialise', own); else delete proto.initialise; };
}

export class ComposerSession extends HybridSession {
  constructor(input = {}, stage = () => {}) {
    const composer = composeConfig(input.composer ?? input);
    const first = composer.origins[0];
    const restore = placeFirst(first);
    try { super({ worldSeed: composer.worldSeed, originDNA: first.dna, discovery: false, instanceId: input.instanceId }, stage); } finally { restore(); }
    const g = this.growth; const w = g.world; const t0 = performance.now();
    // Placement is re-validated here (not only in the page): an invalid composition generates no second city.
    this.placement = composer.origins.map((o, i) => ({ originId: o.id, ...validatePlacement(w, { worldSeed: composer.worldSeed, dna: o.dna, x: o.x, z: o.z, others: composer.origins.slice(0, i), minSeparationCells: composer.minSeparationM / CELL_M }) }));
    const bad = this.placement.find(p => !p.ok); if (bad) throw new Error(`${bad.originId} cannot be placed: ${bad.reasons.join(' ')}`);
    // G03c-02 + TWIN-07 on this instance only: a newcomer reads the other city's road ends on an edge it will share.
    w.growth.interCity = true; w.growth.interCityConnections ??= []; g.ex.growth.adapter.interCity = true; w.growth.gridGates = true;
    this.establishment = [this.describeOrigin(first)];
    for (const o of composer.origins.slice(1)) {
      stage(`Generating ${SUPPORTED_DNA[o.dna]} on its own terrain with the shared pipeline`);
      const c = cellOf(o);
      w.registerOrigin({ cityId: o.dna, gx: c.gx, gy: c.gy, reason: { policy: 'CITY-01 player placement', originId: o.id, point: { x: o.x, z: o.z } } });
      const id = w.cities.get(o.dna).originChunkId; const generated = withGridPolicy('G02A', () => w.generateChunk(id));
      g.layers.set(id, generated.layers); g.morphRegion(id); g.healSeams([id]);
      this.establishment.push(this.describeOrigin(o));
    }
    this.field = dnaField(Object.freeze(composer.origins.map(o => Object.freeze({ dna: o.dna, prototype: PROTOTYPE[o.dna], x: o.x, z: o.z, radiusM: o.influenceRadiusM }))));
    this.transition = composer.origins.length > 1;
    this.composer = composer; this.initMs = performance.now() - t0;
    const recipe = { ...composer, originDNA: first.dna, discovery: true, sources: this.field.sources, policies: Object.freeze({ ...composer.policies, play: this.config.policies.interaction, transition: this.transition ? HYBRID_VERSION : 'off' }) };
    delete recipe.configId;
    this.config = Object.freeze({ ...recipe, configId: fnv(JSON.stringify(recipe)), instanceId: input.instanceId ?? `composer-${fnv(JSON.stringify(recipe))}` });
    this.integration = { status: composer.origins.length > 1 ? 'two city roots; connection only through verified growth' : 'single origin', reasons: [] };
    this.autoLog = []; this.encounterLog = []; this.refusedAuto = new Map();
    this.refusals = new Map(); this.candidateIndex = null; this.contexts.clear(); this.initialHash = this.stateHash();
    this.lastLevels = Object.fromEntries(this.encounters().map(p => [p.pair.join('|'), levelOf(p.levels)]));
  }
  // Phase 3 evidence for one origin: its founding region and whether its DNA morphology is recognisable.
  describeOrigin(o) {
    const w = this.growth.world; const id = w.cities.get(o.dna).originChunkId; const L = this.growth.layers.get(id); const N = L.city.network;
    const roads = N.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const canals = N.edges.filter(e => e.kind === 'canal');
    const m = w.chunks.get(id).outputs.morph ?? {}; const parcels = L.city.parcels.parcels.length; const buildings = this.growth.buildingsOf(id).buildings.length;
    const viable = o.dna === 'manhattanGrid' ? roads.length >= 20 && (m.orientationConcentration ?? 0) >= 0.9 && buildings > 0 : roads.length >= 5 && buildings > 0 && (canals.length > 0 || w.probe(w.chunks.get(id).worldCoordinate.gx, w.chunks.get(id).worldCoordinate.gy).waterfrontBuildable > 0);
    return { originId: o.id, dna: o.dna, chunkId: id, cell: w.chunks.get(id).worldCoordinate, point: { x: o.x, z: o.z }, streets: roads.length, streetKm: +(roads.reduce((s, e) => s + e.length, 0) / 1000).toFixed(2), canals: canals.length, blocks: L.city.blocks.blocks.length, parcels, buildings, orientationConcentration: m.orientationConcentration ?? null, blockAreaMedianM2: m.blockAreaMedianM2 ?? null, heightMeanM: m.heightMeanM ?? null, viable, note: viable ? 'standalone fabric established' : 'standalone fabric is weak: reported before any hybrid evaluation' };
  }
  encounters() { return this.composer?.origins.length > 1 ? encounterState(this) : []; }
  regionsOf(city) { return [...this.growth.world.chunks.values()].filter(c => c.cityId === city); }
  optionsFor(city) {
    const g = this.growth; const keep = [g.ex.originDNA, g.ex.growth.cities];
    try { g.ex.originDNA = city; g.ex.growth.cities = [city]; return g.ex.options(); } finally { [g.ex.originDNA, g.ex.growth.cities] = keep; }
  }
  // Deterministic growth planner: a pure function of the committed world state (and refusals seen at this exact state).
  // establish: each city grows up to COMPOSER.establishRegions uncontested regions that do not approach the other origin.
  // approach:  the city with fewer regions (ties: placement order) grows the eligible frontier region nearest the other origin,
  //            only if it is strictly nearer than every region it already has; stops at the first adjacency (encounter).
  plan() {
    const origins = this.composer.origins; const refused = this.refusedAuto.get(this.stateHash()) ?? new Set();
    if (origins.length < 2) return { done: true, reason: 'single origin: nothing to approach' };
    const pairs = this.encounters(); const top = pairs[0];
    if (top.levels.verifiedConnection) return { done: true, reason: 'encounter reached: verified road connection' };
    if (top.levels.terrainSeparated) return { done: true, partial: true, reason: 'encounter reached: every shared edge is a water barrier, so the cities stay separated (no bridge or causeway is invented)' };
    if (this.events.length >= 64) return { done: true, partial: true, reason: 'history limit reached' };
    const other = o => origins.find(x => x !== o);
    const eligible = o => this.optionsFor(o.dna).filter(c => c.status === 'eligible' && !refused.has(`${o.dna}:${c.gx},${c.gy}`));
    for (const o of origins) {
      if (this.regionsOf(o.dna).length >= 1 + COMPOSER.establishRegions) continue;
      const rival = other(o); const home = distance(centreOf(cellOf(o)), rival);
      const list = eligible(o).filter(c => { const ws = this.field.at(c.gx * CELL_M, c.gy * CELL_M).weights; return ws[PROTOTYPE[rival.dna]] < 0.2 && distance(centreOf(c), rival) >= home; })
        .map(c => ({ c, buildable: this.growth.world.probe(c.gx, c.gy).buildableFraction })).sort((a, b) => b.buildable - a.buildable || a.c.gx - b.c.gx || a.c.gy - b.c.gy);
      if (list.length) return this.intent('establish', o, list[0].c, `establish ${SUPPORTED_DNA[o.dna]}: uncontested region with ${Math.round(list[0].buildable * 100)} % buildable land, not toward ${SUPPORTED_DNA[rival.dna]}`);
    }
    const approachSteps = this.autoLog.filter(a => a.phase === 'approach' || a.phase === 'meet').length;
    if (approachSteps >= COMPOSER.maxApproachSteps) return { done: true, partial: true, reason: top.levels.adjacentTerritory ? `territories touch (${levelOf(top.levels)}) but no verified road connection within the growth budget of ${COMPOSER.maxApproachSteps} steps` : `approach budget of ${COMPOSER.maxApproachSteps} steps used without an encounter` };
    const turn = [...origins].sort((a, b) => this.regionsOf(a.dna).length - this.regionsOf(b.dna).length || origins.indexOf(a) - origins.indexOf(b));
    // meet: the territories touch but no road joins them. A city may grow a free region that borders the other city's
    // territory; the newcomer then reads the other city's road ends on the shared edge (G03c-02 / TWIN-07). Never a forced join.
    if (top.levels.adjacentTerritory) {
      for (const o of turn) {
        const rival = other(o); const rivalCells = new Set(this.regionsOf(rival.dna).map(c => `${c.worldCoordinate.gx},${c.worldCoordinate.gy}`));
        const list = eligible(o).filter(c => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => rivalCells.has(`${c.gx + dx},${c.gy + dz}`))).map(c => ({ c, d: distance(centreOf(c), rival) })).sort((a, b) => a.d - b.d || a.c.gx - b.c.gx || a.c.gy - b.c.gy);
        if (list.length) return this.intent('meet', o, list[0].c, `meet: ${SUPPORTED_DNA[o.dna]} grows a free region beside ${SUPPORTED_DNA[rival.dna]} territory and reads its road ends`);
      }
      return { done: true, partial: true, reason: `territories touch (${levelOf(top.levels)}) but no verified road connection, and no free region borders both cities` };
    }
    const blocked = [];
    for (const o of turn) {
      const rival = other(o); const best = Math.min(...this.regionsOf(o.dna).map(c => distance(c.worldOrigin, rival)));
      const list = eligible(o).map(c => ({ c, d: distance(centreOf(c), rival) })).filter(x => x.d < best - 1).sort((a, b) => a.d - b.d || a.c.gx - b.c.gx || a.c.gy - b.c.gy);
      if (list.length) return this.intent('approach', o, list[0].c, `approach: ${SUPPORTED_DNA[o.dna]} grows toward ${SUPPORTED_DNA[rival.dna]} (${Math.round(list[0].d)} m from its origin)`);
      blocked.push(`${SUPPORTED_DNA[o.dna]}: no eligible frontier region nearer to ${SUPPORTED_DNA[rival.dna]}`);
    }
    return { done: true, partial: true, reason: `cities cannot approach further within safe terrain and growth limits (${blocked.join('; ')})` };
  }
  intent(phase, o, c, reason) {
    const parent = this.growth.world.chunks.get(c.parentChunkId); const p = centreOf(c); const dx = p.x - parent.worldOrigin.x, dz = p.z - parent.worldOrigin.z; const l = Math.hypot(dx, dz);
    return { done: false, phase, city: o.dna, cell: { gx: c.gx, gy: c.gy }, parentChunkId: c.parentChunkId, reason,
      intent: { interaction: 'pull', gestureId: `auto-${this.events.length + 1}`, position: p, direction: { x: dx / l, z: dz / l } } };
  }
  // One automatic growth step through the same apply() as a player's pull. Refusals are remembered for this exact state.
  autoStep() {
    const t0 = performance.now(); const p = this.plan();
    if (p.done) return { done: true, partial: Boolean(p.partial), reason: p.reason };
    const before = this.stateHash(); const r = this.apply({ ...p.intent, parentHash: before });
    const entry = { phase: p.phase, city: p.city, cell: p.cell, reason: p.reason, accepted: r.accepted, eventId: r.event?.id ?? null, refusal: r.accepted ? null : r.reason, grownBy: r.grownBy ?? null, ms: Math.round(performance.now() - t0) };
    if (!r.accepted) { if (!this.refusedAuto.has(before)) this.refusedAuto.set(before, new Set()); this.refusedAuto.get(before).add(`${p.city}:${p.cell.gx},${p.cell.gy}`); }
    this.autoLog.push(entry);
    return { done: false, step: entry, result: r };
  }
  apply(input) {
    const r = super.apply(input);
    if (r.accepted && r.event.target.kind === 'region') {
      const t = performance.now(); const pairs = this.encounters(); const ms = performance.now() - t;
      for (const p of pairs) {
        const k = p.pair.join('|'); const level = levelOf(p.levels); const prev = this.lastLevels[k] ?? 'apart';
        if (LEVEL_RANK.indexOf(level) > LEVEL_RANK.indexOf(prev)) {
          const hist = Object.fromEntries(p.pair.map(c => [c, { regions: this.regionsOf(c).length, grownRegions: this.growth.world.growth.history.filter(e => e.cityId === c).map(e => e.newChunkId) }]));
          this.encounterLog.push({ kind: 'encounter', id: fnv(`${r.event.id}:${k}:${level}`), afterEvent: r.event.id, eventIndex: r.event.index, region: r.event.target.chunkId, grownBy: this.growth.world.chunks.get(r.event.target.chunkId)?.cityId, pair: p.pair, from: prev, level, levels: p.levels, overlap: p.overlap, edges: p.edges, joins: p.joins, path: p.path, history: hist, detectMs: +ms.toFixed(1) });
        }
        this.lastLevels[k] = level;
      }
      r.encounters = pairs.map(p => ({ pair: p.pair, level: levelOf(p.levels) }));
    }
    return r;
  }
  undo() { const r = super.undo(); if (r) { const ids = new Set(this.events.map(e => e.id)); this.encounterLog = this.encounterLog.filter(e => ids.has(e.afterEvent)); this.autoLog = this.autoLog.filter(a => !a.eventId || ids.has(a.eventId)); this.lastLevels = Object.fromEntries(this.encounters().map(p => [p.pair.join('|'), levelOf(p.levels)])); } return r; }
  export() { return { ...super.export(), composer: this.composer, autoLog: this.autoLog, encounters: this.encounterLog, establishment: this.establishment }; }
  static replay(saved) {
    const s = new ComposerSession({ composer: saved.composer });
    if (s.initialHash !== saved.initialHash) throw new Error('Initial composed-world geometry differs.');
    for (const e of saved.events) { const r = s.apply({ ...e, targetId: e.target.parcelId }); if (!r.accepted || r.event.id !== e.id || r.stateHash !== e.resultHash) throw new Error(`Replay mismatch ${e.id}`); }
    if (s.stateHash() !== saved.resultHash) throw new Error('Composed-world replay final hash differs.'); return s;
  }
}
