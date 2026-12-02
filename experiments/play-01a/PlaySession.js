import { GrowthSession } from '../directional-growth/GrowthSession.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { regionInputs, seamBuildingContext } from '../directional-growth/seamHealing.js';
import { generateBuildings } from '../seed-terrain/BuildingGenerator.js';
import { BUILDING_RULES } from '../seed-terrain/buildingRules.js';
import { buildingRulesV1 } from '../city-of-cities/WorldContext.js';
import { cityRoot } from '../city-of-cities/NetworkIntegrity.js';
import { vacateBuildings } from '../city-of-cities/RoadRampPlanner.js';
import { worldConfig, VERSION } from './worldConfig.js';
import { centre, within, validateBuilding, footprintsOverlap } from './geometry.js';

const clock = () => performance.now();
const point = p => {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) throw new Error('A finite world-space position is required.');
  return { x: Math.round(p.x * 1000) / 1000, z: Math.round(p.z * 1000) / 1000 };
};
const signature = buildings => fnv(JSON.stringify(buildings.map(b => [b.id, b.footprint, b.height, b.baseElevation]).sort((a, b) => a[0].localeCompare(b[0]))));

export class PlaySession {
  constructor(config = {}) {
    this.config = worldConfig(config);
    this.growth = new GrowthSession({ worldSeed: this.config.worldSeed, originDNA: this.config.originDNA, networkPolicy: 'g01b', geometryPolicy: 'g02b' });
    if (!this.growth.world.chunks.size) throw new Error(`No legal ${this.config.originDNA} origin for seed ${this.config.worldSeed}.`);
    const c = [...this.growth.world.chunks.values()][0];
    if (this.growth.layers.get(c.chunkId).city.cityMatch.selectedDNA.id !== this.config.originDNA) throw new Error('Resolved origin DNA differs from requested DNA.');
    this.events = []; this.undoStack = []; this.rules = new Map(); this.candidateIndex = null; this.contexts = new Map();
    this.initialHash = this.stateHash();
  }
  stateHash() { return fnv(`${this.config.configId}:${this.growth.stateHash()}`); }
  ownerBuildings(id) { return id.startsWith('seam:') ? this.growth.seamBuildingsOf(this.growth.seams.get(id)) : this.growth.buildingsOf(id).buildings; }
  context(id) {
    if (this.contexts.has(id)) return this.contexts.get(id);
    const g = this.growth; let value;
    if (id.startsWith('seam:')) {
      const s = g.seams.get(id); const c = seamBuildingContext(g, s, g.geometryPolicy);
      value = { parcels: s.parcels, fields: c.fields, dna: c.dna, ruleAt: g.morph.get(id)?.plan.ruleAt ?? (() => BUILDING_RULES.byDNA[c.dna]), generate: ruleAt => c.generate(ruleAt), regions: s.regions };
      // The seam context owns its stitched terrain; use it for shoreline validation too.
      value.fields = c.fields ?? c.window?.fields;
    } else {
      const i = regionInputs(g, id, g.geometryPolicy);
      const policy = buildingRulesV1({ localDNA: i.ctx?.localDNA, side: i.ctx?.side, grid: i.T.fields.grid, dna: i.dna });
      value = { parcels: g.parcelsOf(id).parcels, fields: i.T.fields, dna: i.dna, regions: [id], ruleAt: g.morph.get(id)?.plan.ruleAt ?? policy.ruleAt,
        generate: (ruleAt, blockId) => {
          const parcels = { ...g.parcelsOf(id), parcels: g.parcelsOf(id).parcels.filter(p => p.blockId === blockId) };
          let b = generateBuildings(parcels, i.T.fields, i.cityMatch, i.T.config, { identity: { worldSeed: i.urbanSeed }, centre: i.centre, ruleAt });
          if (i.vertical) b = vacateBuildings(b, i.T.fields, i.shownHeight).buildings;
          return b;
        } };
    }
    this.contexts.set(id, value); return value;
  }
  index() {
    if (this.candidateIndex) return this.candidateIndex;
    const g = this.growth; const reach = cityRoot(g.world, g.origin).reach; const rows = []; this.current = new Map();
    const owners = [...g.layers.keys(), ...g.seams.keys()].sort();
    for (const owner of owners) {
      const ctx = this.context(owner);
      for (const b of this.ownerBuildings(owner)) this.current.set(b.parcelId, b);
      for (const p of ctx.parcels) {
        const refs = p.frontageRefs ?? p.frontages.map(f => ({ chunkId: owner, edgeId: f.edgeId }));
        const access = refs.some(r => {
          const e = g.layers.get(r.chunkId)?.city.network.edges.find(e => e.id === r.edgeId);
          return e && e.kind !== 'canal' && (reach.has(`${r.chunkId}:${e.from}`) || reach.has(`${r.chunkId}:${e.to}`));
        });
        if (!access || p.buildableStatus !== 'buildable' || !p.frontageLines.length) continue;
        rows.push({ owner, parcel: p, position: centre(p.polygon), maxFloors: BUILDING_RULES.byDNA[ctx.dna].floors[1] });
      }
    }
    this.candidateIndex = rows; return rows;
  }
  select(input) {
    const t = clock(); const position = point(input.position); const d = input.direction ?? { x: 0, z: 0 };
    if (!Number.isFinite(d.x) || !Number.isFinite(d.z)) throw new Error('A finite directional influence is required.');
    const length = Math.hypot(d.x, d.z);
    const direction = input.version === VERSION ? { x: d.x, z: d.z } : length > 0 ? { x: Math.round(d.x / length * 1e6) / 1e6, z: Math.round(d.z / length * 1e6) / 1e6 } : { x: 0, z: 0 };
    const used = new Set(this.events.filter(e => e.gestureId === input.gestureId).map(e => e.target.parcelId));
    const rows = this.index().filter(r => !used.has(r.parcel.id) && (this.current.get(r.parcel.id)?.floorsEstimate ?? 0) < r.maxFloors).map(r => {
      const dx = r.position.x - position.x; const dz = r.position.z - position.z;
      return { ...r, distance: Math.hypot(dx, dz), forward: dx * direction.x + dz * direction.z };
    });
    const target = rows.filter(r => input.targetId ? r.parcel.id === input.targetId : input.interaction === 'touch' ? within(r.parcel.polygon, r.parcel.holes, position) : r.distance <= 120 && (!length || r.forward >= -12)).sort((a, b) => {
      const score = r => r.distance - (length ? r.forward * 0.55 : 0);
      return score(a) - score(b) || a.parcel.id.localeCompare(b.parcel.id);
    })[0];
    return { target, position, direction, selectionMs: clock() - t };
  }
  apply(input) {
    const t = clock(); const beforeHash = this.stateHash();
    if (!['touch', 'pull'].includes(input.interaction) || typeof input.gestureId !== 'string') throw new Error('Invalid local interaction record.');
    if (input.parentHash && input.parentHash !== beforeHash) return { accepted: false, reason: 'Stale parent world state.', stateHash: beforeHash };
    const { target, position, direction, selectionMs } = this.select(input);
    if (!target && !this.growth.regionAt(position.x, position.z)) return this.reveal(input, position, direction, selectionMs);
    if (!target) return { accepted: false, reason: 'No eligible accessed parcel here: choose a lot below its DNA height limit. Water, roads and temporary reserves cannot be built.', stateHash: beforeHash, timing: { selectionMs } };
    if (this.events.filter(e => e.gestureId === input.gestureId).length >= 24) return { accepted: false, reason: 'Gesture reached its 24-commit limit. Release to start another gesture.', stateHash: beforeHash };
    const newGesture = this.undoStack.at(-1)?.gestureId !== input.gestureId;
    if (newGesture && this.undoStack.length >= 64) return { accepted: false, reason: 'Session reached its 64-gesture history limit. Undo or create another world.', stateHash: beforeHash };
    const { owner, parcel } = target; const ctx = this.context(owner); const old = this.current.get(parcel.id) ?? null;
    const baseRule = this.rules.get(parcel.id) ?? ctx.ruleAt(...Object.values(centre(parcel.polygon)));
    const empty = { ...baseRule, occupancy: 0 };
    const atTarget = rule => (x, z) => { const p = centre(parcel.polygon); return x === p.x && z === p.z ? rule : empty; };
    const tg = clock();
    const reproduced = ctx.generate(atTarget(baseRule), parcel.blockId).buildings.find(b => b.parcelId === parcel.id) ?? null;
    if (JSON.stringify(reproduced) !== JSON.stringify(old)) return { accepted: false, reason: 'Stored building cannot be reproduced by its authoritative Local DNA chain.', stateHash: beforeHash };
    const nextRule = Object.freeze({ ...baseRule, occupancy: 1, ...(old ? { floors: Object.freeze([old.floorsEstimate + 1, old.floorsEstimate + 1]) } : {}) });
    const after = ctx.generate(atTarget(nextRule), parcel.blockId).buildings.find(b => b.parcelId === parcel.id);
    const computationMs = clock() - tg; const tv = clock();
    const validation = ctx.fields ? validateBuilding(after, parcel, ctx.fields) : { ok: false, reason: 'Owner terrain is unavailable.' };
    if (!validation.ok) return { accepted: false, reason: validation.reason, stateHash: beforeHash, timing: { selectionMs, computationMs, validationMs: clock() - tv } };
    if (!old && [...this.current.values()].some(b => footprintsOverlap(after, b))) return { accepted: false, reason: 'Generated infill overlaps a committed building.', stateHash: beforeHash };
    // Increasing height retains a validated footprint. Fill events also undergo explicit peer-overlap validation.
    if (old && JSON.stringify(old.footprint) !== JSON.stringify(after.footprint)) return { accepted: false, reason: 'Height growth would change the existing footprint.', stateHash: beforeHash };
    const snap = { growth: this.growth.snapshot(), rules: new Map(this.rules), eventsLength: this.events.length, gestureId: input.gestureId, hash: beforeHash };
    const validationMs = clock() - tv;
    const event = { version: VERSION, worldInstanceId: this.config.instanceId, configId: this.config.configId, parentHash: beforeHash, gestureId: input.gestureId, interaction: input.interaction, position, direction, index: this.events.length + 1, policies: this.config.policies, target: { owner, parcelId: parcel.id, blockId: parcel.blockId }, variation: 'stable parcel RNG; add exactly one floor or enable occupancy' };
    event.id = fnv(JSON.stringify(event));
    try {
      const buildings = this.ownerBuildings(owner).filter(b => b.parcelId !== parcel.id).concat(after).sort((a, b) => a.id.localeCompare(b.id));
      this.growth.overrides.set(owner, { buildings: { version: VERSION, buildings, signature: signature(buildings) }, events: [] });
      this.rules.set(parcel.id, nextRule); this.current.set(parcel.id, after);
      event.resultHash = this.stateHash(); this.events.push(event);
      if (newGesture) this.undoStack.push(snap);
    } catch (error) { this.growth.restore(snap.growth); this.rules = snap.rules; this.events.length = snap.eventsLength; this.candidateIndex = null; throw error; }
    return { accepted: true, event, before: old, after, validation, timing: { selectionMs, computationMs, validationMs, totalMs: clock() - t }, stateHash: event.resultHash, operation: old ? 'one-floor regeneration' : 'vacant-parcel infill' };
  }
  undo() {
    const snap = this.undoStack.pop(); if (!snap) return null;
    this.growth.restore(snap.growth); this.rules = snap.rules; this.events.length = snap.eventsLength; this.candidateIndex = null; this.contexts.clear();
    return { gestureId: snap.gestureId, hash: this.stateHash(), exact: this.stateHash() === snap.hash };
  }
  reveal(input, position, direction, selectionMs) {
    const t = clock(); const g = this.growth; const parentHash = this.stateHash();
    const cell = g.world.worldToCell(position.x, position.z);
    const candidate = g.ex.options().find(c => c.gx === cell.gx && c.gy === cell.gy && c.status === 'eligible');
    if (!candidate) return { accepted: false, reason: 'No validated frontier here. Choose an eligible neighbour of revealed terrain.', stateHash: parentHash };
    const newGesture = this.undoStack.at(-1)?.gestureId !== input.gestureId;
    if ((newGesture && this.undoStack.length >= 64) || this.events.filter(e => e.gestureId === input.gestureId).length >= 24) return { accepted: false, reason: 'Session or gesture limit reached.', stateHash: parentHash };
    const snap = { growth: g.snapshot(), rules: new Map(this.rules), eventsLength: this.events.length, gestureId: input.gestureId, hash: parentHash };
    try {
      const result = g.withPolicy(() => g.ex.grow(candidate));
      if (!result.grown) { g.restore(snap.growth); return { accepted: false, reason: result.obstacle?.text ?? 'Frontier refused by the real network validator.', stateHash: parentHash }; }
      const id = result.chunk.chunkId; g.layers.set(id, result.layers); g.morphRegion(id);
      const seams = g.healSeams([id]);
      const event = { version: VERSION, worldInstanceId: this.config.instanceId, configId: this.config.configId, parentHash, gestureId: input.gestureId, interaction: input.interaction, position, direction, index: this.events.length + 1, policies: this.config.policies, target: { kind: 'region', chunkId: id, gx: candidate.gx, gy: candidate.gy, parentChunkId: candidate.parentChunkId }, variation: 'world-owned terrain and recorded region seeds' };
      event.id = fnv(JSON.stringify(event)); event.resultHash = this.stateHash(); this.events.push(event);
      if (newGesture) this.undoStack.push(snap);
      this.candidateIndex = null; this.contexts.clear();
      return { accepted: true, operation: 'world reveal (1024 m region)', event, seams: seams.map(s => ({ id: s.seamId, status: s.status, reason: s.reason })), stateHash: event.resultHash, timing: { selectionMs, computationMs: clock() - t, validationMs: result.event.networkIntegrity?.ms ?? null, totalMs: clock() - t } };
    } catch (error) { g.restore(snap.growth); this.rules = snap.rules; this.events.length = snap.eventsLength; this.candidateIndex = null; this.contexts.clear(); throw error; }
  }
  export() { return { version: VERSION, config: this.config, initialHash: this.initialHash, events: this.events, resultHash: this.stateHash() }; }
  static replay(saved) {
    const s = new PlaySession(saved.config);
    if (s.initialHash !== saved.initialHash) throw new Error('Replay initial hash differs.');
    for (const e of saved.events) {
      const r = s.apply({ ...e, parentHash: e.parentHash, targetId: e.target.parcelId });
      if (!r.accepted || r.event.id !== e.id || r.stateHash !== e.resultHash) throw new Error(`Replay mismatch at ${e.id}`);
    }
    if (s.stateHash() !== saved.resultHash) throw new Error('Replay final hash differs.');
    return s;
  }
}
