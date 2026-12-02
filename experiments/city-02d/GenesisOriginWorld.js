// CITY-02D world (pure; Node + worker). Extends the CITY-02C OriginWorld (chunk-snapped, movable origins, convergent
// candidates) with:
//   - placement that ignores latent terrain (bounds, occupancy, spacing and the origin limit only);
//   - origin-first terrain: founding commits a versioned terrain event (terrain.js) BEFORE the city's network is built,
//     validated afterwards, rolled back atomically with an explicit reason if the land cannot host the city;
//   - the continuous distance-decaying DNA influence (influence.js) read by every generation step through InfluenceSession.
import { OriginWorld, WORLD_VERSION as BASE_VERSION } from '../city-02c/OriginWorld.js';
import { SUPPORTED_DNA, RULES as GRID_RULES } from '../city-02b/GridWorld.js';
import { ExplorableWorld } from '../explorable-world/ExplorableWorld.js';
import { withGridPolicy } from '../seed-terrain/NetworkGenerator.js';
import { withContinuousTerrain } from '../growing-world/WorldGrowthController.js';
import { PLACEMENT } from '../city-of-cities/originConfig.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { RULES, spacingCheck, anchorOf } from '../city-02c/placementRules.js';
import { InfluenceSession } from './InfluenceSession.js';
import { influenceField, INFLUENCE, INFLUENCE_VERSION } from './influence.js';
import { originTerrain, terrainEvent, footprint, dryLiftFor, TERRAIN_VERSION, CELL_M } from './terrain.js';

export const WORLD_VERSION = 'CITY-02D/genesis-origin-world/v1';
const ms = t => Math.round(performance.now() - t);
function placedFirst(origin) { // scoped origin placement for the first city's session (same mechanism as CITY-01/02B)
  const proto = ExplorableWorld.prototype; const own = Object.getOwnPropertyDescriptor(proto, 'initialise');
  proto.initialise = function (cityIds) {
    if (cityIds.length !== 1 || cityIds[0] !== origin.dna) throw new Error('CITY-02D placement mismatch.');
    this.clear(); const c = origin.cell; this.placement = { policy: WORLD_VERSION, placed: [{ cityId: origin.dna, ...c }], failures: [] };
    this.registerOrigin({ cityId: origin.dna, gx: c.gx, gy: c.gy, reason: { policy: WORLD_VERSION, originId: origin.id, point: { x: origin.x, z: origin.z } } }); return this.placement;
  };
  return () => { if (own) Object.defineProperty(proto, 'initialise', own); else delete proto.initialise; };
}

export class GenesisOriginWorld extends OriginWorld {
  constructor({ worldSeed = 6202 } = {}) {
    super({ worldSeed });
    this.terrainEvents = []; this.env = originTerrain(this.config.worldSeed, []); this.foundingRecords = [];
    const identity = { ...this.config, configId: undefined, version: WORLD_VERSION, base: BASE_VERSION, terrain: TERRAIN_VERSION, influence: { version: INFLUENCE_VERSION, ...INFLUENCE }, placementTerrainRules: 'none (latent terrain never blocks an origin)' };
    delete identity.configId; this.config = Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) });
  }
  run(fn) { return withContinuousTerrain(this.env, () => super.run(fn)); }
  probe(gx, gy) { return this.run(() => super.probe(gx, gy)); }
  stateHash() { return fnv(`${super.stateHash()}|${this.env.key}`); }
  // A1: placement depends only on bounds, occupancy, spacing and the origin limit. Same function for preview and commit.
  validateCell({ dna, gx, gy, excludeId = null }) {
    if (!Object.hasOwn(SUPPORTED_DNA, dna)) return { ok: false, reasons: [`${dna} is not an available Urban DNA.`], cell: { gx, gy } };
    if (!Number.isInteger(gx) || !Number.isInteger(gy)) return { ok: false, reasons: ['An origin is a chunk cell: integer indices required.'], cell: { gx, gy } };
    const reasons = []; const e = this.config.extent;
    if (gx <= e.gx0 || gx >= e.gx1 || gy <= e.gy0 || gy >= e.gy1) reasons.push('Outside the world grid: an origin needs one chunk of margin.');
    if (this.origins.filter(o => o.id !== excludeId).length >= RULES.maxOrigins) reasons.push(`At most ${RULES.maxOrigins} origins.`);
    const sp = spacingCheck(this.originCells(), dna, gx, gy, excludeId); reasons.push(...sp.reasons);
    if (this.committedCells().some(k => k.gx === gx && k.gy === gy)) reasons.push('That chunk already holds committed city geometry (protected).');
    return { ok: reasons.length === 0, reasons, cell: { gx, gy }, anchor: anchorOf(gx, gy), spacing: sp, terrainChecked: false };
  }
  invalidate(cells) {
    for (const w of [this.probeWorld, this.world].filter(Boolean)) for (const c of cells) w.probes.delete(`${c.gx},${c.gy}`);
    const morph = this.session?.growth.ex.growth.adapter?.morph; if (morph) { for (const c of cells) morph.terrainCache.delete(`${c.gx},${c.gy}`); morph.entryCache.clear(); }
    if (this.session) { this.session.candidateIndex = null; this.session.growth.ex.env = this.env; } this.candidateCache.clear();
  }
  sampleCell(gx, gy, step = 32) { let land = 0, n = 0; for (let z = gy * CELL_M - 512 + step / 2; z < gy * CELL_M + 512; z += step) for (let x = gx * CELL_M - 512 + step / 2; x < gx * CELL_M + 512; x += step) { n++; if (!this.env.point(x, z).water) land++; } return +(land / n).toFixed(3); }
  // A3/A5 + D2: terrain event, validation, then the city's road network, blocks, parcels and buildings; atomic.
  found({ originId }) {
    const o = this.origins.find(x => x.id === originId); if (!o || o.founded) return { accepted: false, reason: 'Only a planted, unfounded origin can be founded.' };
    if (this.origins.some(x => x.founded && x.dna === o.dna)) return { accepted: false, reason: `A second ${SUPPORTED_DNA[o.dna]} city cannot be founded: the engine keys a city by its DNA id. ${o.id} stays PLANTED.` };
    const t0 = performance.now(); const c = o.cell; const latent = { land: this.sampleCell(c.gx, c.gy), anchorWater: this.env.point(o.x, o.z).water, probe: this.probe(c.gx, c.gy) };
    const e = terrainEvent(this.config.worldSeed, this.terrainEvents.length + 1, { originId: o.id, dna: o.dna, gx: c.gx, gy: c.gy, committed: this.committedCells(), dryM: dryLiftFor(this.env.latent, o.dna, c.gx, c.gy) });
    const cells = footprint(e); const near = this.committedCells().filter(k => cells.some(f => Math.abs(f.gx - k.gx) <= 1 && Math.abs(f.gy - k.gy) <= 1));
    const sigBefore = near.map(k => this.cellSignature(k.gx, k.gy)); const prevEnv = this.env;
    this.env = originTerrain(this.config.worldSeed, [...this.terrainEvents, e]); this.invalidate(cells); const tTerrain = ms(t0);
    const rollback = reason => { this.env = prevEnv; this.invalidate(cells); return { accepted: false, reason }; };
    const sigAfter = near.map(k => this.cellSignature(k.gx, k.gy)); if (sigBefore.some((s, i) => s !== sigAfter[i])) return rollback('Terrain event would change committed terrain: refused.');
    const p = this.probe(c.gx, c.gy); const anchorWater = this.env.point(o.x, o.z).water; const reasons = [];
    if (anchorWater) reasons.push('the origin anchor is still water after terrain genesis');
    if (p.buildableFraction < GRID_RULES.foundingBuildableShare) reasons.push(`only ${Math.round(p.buildableFraction * 100)} % buildable after terrain genesis`);
    if (o.dna === 'veniceWaterNetwork' && (p.waterFraction < PLACEMENT.waterRequiredMin || p.waterfrontBuildable < PLACEMENT.waterfrontMin)) reasons.push('no usable waterfront after terrain genesis');
    if (reasons.length) return rollback(`Terrain genesis could not create valid urban land: ${reasons.join('; ')}.`);
    const t1 = performance.now();
    try {
      if (!this.session) { const restore = placedFirst(o); try { this.session = this.run(() => new InfluenceSession({ worldSeed: this.config.worldSeed, originDNA: o.dna, discovery: false })); } finally { restore(); } this.session.growth.ex.env = this.env; }
      else this.run(() => { const g = this.session.growth; const w = g.world; w.registerOrigin({ cityId: o.dna, gx: c.gx, gy: c.gy, reason: { policy: WORLD_VERSION, originId: o.id, point: { x: o.x, z: o.z } } }); const id = w.cities.get(o.dna).originChunkId; const generated = withGridPolicy('G02A', () => w.generateChunk(id)); g.layers.set(id, generated.layers); g.morphRegion(id); g.healSeams([id]); });
    } catch (error) { return rollback(`City generation failed on the new terrain: ${error.message}`); }
    this.terrainEvents.push(e); o.founded = true; const founded = this.origins.filter(x => x.founded);
    this.session.field = influenceField(founded.map(x => ({ id: x.id, dna: x.dna, x: x.x, z: x.z })));
    this.session.transition = founded.length > 1; this.session.candidateIndex = null; this.session.contexts.clear(); this.candidateCache.clear();
    const id = this.world.cities.get(o.dna).originChunkId; const L = this.session.growth.layers.get(id);
    const record = { city: o.dna, chunkId: id, terrainEvent: e, latent: { land: latent.land, anchorWater: latent.anchorWater, buildable: latent.probe.buildableFraction, water: latent.probe.waterFraction, meanSlopeDeg: latent.probe.meanLandSlope }, generated: { land: this.sampleCell(c.gx, c.gy), buildable: p.buildableFraction, water: p.waterFraction, waterfront: p.waterfrontBuildable, meanSlopeDeg: p.meanLandSlope }, committedChecked: near.map((k, i) => ({ chunkId: k.chunkId, before: sigBefore[i], after: sigAfter[i] })), streets: L.city.network.edges.filter(x => x.kind !== 'canal').length, canals: L.city.network.edges.filter(x => x.kind === 'canal').length, blocks: L.city.blocks.blocks.length, parcels: L.city.parcels.parcels.length, buildings: this.session.growth.buildingsOf(id).buildings.length, signatures: this.world.chunks.get(id).outputs.signatures, terrainMs: tTerrain, cityMs: ms(t1) };
    this.foundingRecords.push(record); return { accepted: true, originId: o.id, timing: { terrainMs: tTerrain, cityMs: ms(t1) }, record };
  }
  cellSignature(gx, gy) { const out = []; for (let z = gy * CELL_M - 512; z <= gy * CELL_M + 512; z += 8) for (let x = gx * CELL_M - 512; x <= gx * CELL_M + 512; x += 8) { const p = this.env.point(x, z); out.push(Math.round(p.elevation * 1e4), p.water ? 1 : 0); } return fnv(JSON.stringify(out)); }
  // UNGENERATED / GENERATED / MODIFIED per chunk (MODIFIED: committed terrain changed by a later event; never produced here).
  terrainState(gx, gy) { const committed = this.committedCells().some(k => k.gx === gx && k.gy === gy); if (!committed) return { state: 'UNGENERATED' }; const events = this.terrainEvents.filter(e => Math.max(Math.abs(e.chunk.gx - gx), Math.abs(e.chunk.gy - gy)) <= 1 && !e.committed.some(([x, z]) => x === gx && z === gy)).map(e => e.id); return { state: 'GENERATED', provenance: events.length ? events.map(id => `genesis:${id}`) : ['latent'] }; }
  export() { return { ...super.export(), version: WORLD_VERSION, terrainEvents: this.terrainEvents }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new GenesisOriginWorld({ worldSeed: saved.config.worldSeed }); if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs.');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = GenesisOriginWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: ms(t0) }; }
  branch() { const plan = new GenesisOriginWorld({ worldSeed: this.config.worldSeed }); for (const o of this.origins) plan.apply({ kind: 'plant', dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }); return plan; }
}
