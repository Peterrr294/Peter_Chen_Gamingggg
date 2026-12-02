// CITY-02A Ocean Seed Germination world (pure; Node + worker).
//
// One World Seed, an initially oceanic terrain, and an ordered event history:
//   plant   a DNA origin seed at a world-space point on the ocean (placement validation only; nothing generated)
//   emerge  a Terrain Genesis event (genesis.js) that creates land; bounded, validated against committed cells, reversible
//   found   the seed's city is generated on that land by the existing pipeline (terrain -> network -> blocks -> parcels -> buildings)
//   expand  an outward emergence event beyond a city's committed regions, then one region growth through the session's own
//           apply() (the same growth event a player's pull makes)
// Every terrain read of every generator runs inside withContinuousTerrain(genesis environment) — the only shared change.
// Undo and replay re-execute the history prefix (exact by construction; measured).
import { withContinuousTerrain } from '../growing-world/WorldGrowthController.js';
import { HybridSession } from '../play-01e/HybridSession.js';
import { ExplorableWorld } from '../explorable-world/ExplorableWorld.js';
import { withGridPolicy } from '../seed-terrain/NetworkGenerator.js';
import { dnaField } from '../play-01b/dnaField.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { PLACEMENT } from '../city-of-cities/originConfig.js';
import { genesisEnvironment, emergenceEvent, affectedCells, landShare, reachOf, GENESIS, GENESIS_VERSION } from './genesis.js';

export const WORLD_VERSION = 'CITY-02A/ocean-world/v1';
export const CELL_M = 1024; export const TILE_M = 256;
export const SUPPORTED_DNA = Object.freeze({ manhattanGrid: 'Manhattan', veniceWaterNetwork: 'Venice' });
const PROTOTYPE = { manhattanGrid: 'manhattan', veniceWaterNetwork: 'venice' };
export const OCEAN = Object.freeze({ minSeparationCells: 4, maxSeeds: 4, targetSeeds: 3, foundingLandShare: 0.25, extent: { gx0: -6, gx1: 6, gy0: -6, gy1: 6 } });
const cellOf = p => ({ gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) });
const ms = t => Math.round(performance.now() - t);

class CitySession extends HybridSession {} // PLAY-01E session; only its first origin is placed by the scoped initialise below
function placedFirst(origin) {
  const proto = ExplorableWorld.prototype; const own = Object.getOwnPropertyDescriptor(proto, 'initialise');
  proto.initialise = function (cityIds) {
    if (cityIds.length !== 1 || cityIds[0] !== origin.dna) throw new Error('CITY-02A placement mismatch.');
    this.clear(); const c = cellOf(origin); this.placement = { policy: 'CITY-02A planted seed', placed: [{ cityId: origin.dna, ...c }], failures: [] };
    this.registerOrigin({ cityId: origin.dna, gx: c.gx, gy: c.gy, reason: { policy: 'CITY-02A planted seed', seedId: origin.id, point: { x: origin.x, z: origin.z } } }); return this.placement;
  };
  return () => { if (own) Object.defineProperty(proto, 'initialise', own); else delete proto.initialise; };
}

export class GenesisWorld {
  constructor({ worldSeed = 6202, minSeparationCells = OCEAN.minSeparationCells } = {}) {
    const seed = Math.round(Number(worldSeed)); if (!(seed >= 1 && seed <= 99999)) throw new Error('World Seed must be between 1 and 99999.');
    const identity = { version: WORLD_VERSION, genesis: GENESIS_VERSION, worldSeed: seed, minSeparationM: minSeparationCells * CELL_M, extent: OCEAN.extent, tileM: TILE_M, policies: { network: 'g01b', geometry: 'g02b', transition: 'PLAY-01E/negotiation-v2', terrain: 'ocean + emergence events' } };
    this.config = Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) });
    this.seeds = []; this.emergence = []; this.history = []; this.session = null; this.timings = [];
    this.env = genesisEnvironment(seed, []);
    this.probeWorld = new ExplorableWorld({ worldSeed: seed, terrainSource: 'continuous', originGrowth: true, urbanDNA: ['manhattan', 'venice'] });
  }
  run(fn) { return withContinuousTerrain(this.env, fn); }
  get world() { return this.session?.growth.world ?? null; }
  committedCells() { return this.world ? [...this.world.chunks.values()].filter(c => c.outputs).map(c => ({ ...c.worldCoordinate, chunkId: c.chunkId, cityId: c.cityId })) : []; }
  probe(gx, gy) { return this.run(() => (this.world ?? this.probeWorld).probe(gx, gy)); }
  cellSignature(gx, gy) { return fnv(JSON.stringify(this.terrainSample(gx, gy))); }
  // Exact terrain samples of one cell on its own 4 m generator grid (the values terrainOf receives).
  terrainSample(gx, gy) { const out = []; for (let z = gy * CELL_M - CELL_M / 2; z <= gy * CELL_M + CELL_M / 2; z += 4) for (let x = gx * CELL_M - CELL_M / 2; x <= gx * CELL_M + CELL_M / 2; x += 4) { const p = this.env.point(x, z); out.push(Math.round(p.elevation * 1e4), p.water ? 1 : 0); } return out; }
  stateHash() { return fnv(JSON.stringify({ c: this.config.configId, seeds: this.seeds.map(s => [s.id, s.dna, s.x, s.z, s.status]), terrain: this.env.key, city: this.session ? this.session.stateHash() : null })); }

  // ---------- placement ----------
  validateSeed({ dna, x, z }) {
    const reasons = []; const e = this.config.extent;
    if (!Object.hasOwn(SUPPORTED_DNA, dna)) reasons.push(`${dna} is not an available Urban DNA (available: Manhattan, Venice).`);
    if (x < (e.gx0 + 0.5) * CELL_M || x > (e.gx1 - 0.5) * CELL_M || z < (e.gy0 + 0.5) * CELL_M || z > (e.gy1 - 0.5) * CELL_M) reasons.push('Outside the ocean study extent: a seed needs one cell of open ocean on every side.');
    if (this.seeds.length >= OCEAN.maxSeeds) reasons.push(`At most ${OCEAN.maxSeeds} seeds.`);
    if (this.seeds.some(s => s.dna === dna)) reasons.push(`${SUPPORTED_DNA[dna] ?? dna} is already planted: the engine keys a city by its DNA, so one seed per DNA.`);
    for (const s of this.seeds) { const d = Math.hypot(s.x - x, s.z - z); if (d < this.config.minSeparationM) reasons.push(`Too close to the ${SUPPORTED_DNA[s.dna]} seed: ${Math.round(d).toLocaleString('en-US')} m, ${this.config.minSeparationM.toLocaleString('en-US')} m required.`); }
    const land = this.env.point(x, z); if (!land.water) reasons.push('Land already exists here: seeds are planted on open ocean.');
    for (const c of this.committedCells()) if (Math.hypot(Math.max(Math.abs(x - c.gx * CELL_M) - CELL_M / 2, 0), Math.max(Math.abs(z - c.gy * CELL_M) - CELL_M / 2, 0)) < reachOf({ radiusM: GENESIS.radiusM }) + 1) reasons.push(`Its land would reach the committed city region ${c.chunkId}.`);
    return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
  }

  // ---------- events ----------
  apply(action) {
    const t0 = performance.now(); const before = this.stateHash(); let r;
    if (action.kind === 'plant') r = this.plant(action); else if (action.kind === 'emerge') r = this.emergeSeed(action); else if (action.kind === 'found') r = this.found(action); else if (action.kind === 'expand') r = this.expand(action); else if (action.kind === 'play') r = this.play(action);
    else throw new Error(`Unknown CITY-02A action ${action.kind}.`);
    if (!r.accepted) return { ...r, stateHash: before };
    const entry = { index: this.history.length + 1, ...action, parentHash: before, resultHash: this.stateHash(), detail: r.record ?? null };
    entry.id = fnv(JSON.stringify([entry.index, action, before, entry.resultHash])); this.history.push(entry); this.timings.push({ kind: action.kind, ms: ms(t0), ...(r.timing ?? {}) });
    return { ...r, event: entry, stateHash: entry.resultHash, ms: ms(t0) };
  }
  plant({ dna, x, z }) {
    const v = this.validateSeed({ dna, x, z }); if (!v.ok) return { accepted: false, reason: v.reasons.join(' '), reasons: v.reasons };
    const seed = { id: `seed-${this.seeds.length + 1}`, dna, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, status: 'planted' }; this.seeds.push(seed);
    return { accepted: true, record: { seed: { ...seed } } };
  }
  // A Terrain Genesis event: validated (bounded, no committed cell changed, real land created), then applied.
  addEmergence(event, { requireLandAt = null } = {}) {
    const committed = this.committedCells(); const cells = affectedCells(event); const touched = cells.filter(c => committed.some(k => k.gx === c.gx && k.gy === c.gy));
    if (touched.length) return { accepted: false, reason: `Emergence would change committed region(s) ${touched.map(c => `c_${c.gx}_${c.gy}`).join(', ')}.` };
    const near = committed.filter(c => cells.some(a => Math.abs(a.gx - c.gx) <= 1 && Math.abs(a.gy - c.gy) <= 1));
    const sigBefore = near.map(c => this.cellSignature(c.gx, c.gy)); const landBefore = cells.map(c => landShare(this.env, c.gx, c.gy));
    const prevEnv = this.env; this.env = genesisEnvironment(this.config.worldSeed, [...this.emergence, event]);
    const sigAfter = near.map(c => this.cellSignature(c.gx, c.gy)); const landAfter = cells.map(c => landShare(this.env, c.gx, c.gy));
    const unchanged = sigBefore.every((s, i) => s === sigAfter[i]); const created = landAfter.reduce((s, v, i) => s + Math.max(0, v - landBefore[i]), 0) * (CELL_M / 1000) ** 2;
    const target = requireLandAt ? landShare(this.env, requireLandAt.gx, requireLandAt.gy) : null;
    if (!unchanged || created < 0.05 || (requireLandAt && target < OCEAN.foundingLandShare)) { this.env = prevEnv; return { accepted: false, reason: !unchanged ? 'A committed cell would change: emergence refused.' : created < 0.05 ? 'The event would create almost no new land.' : `Only ${Math.round(target * 100)} % land in the founding cell.` }; }
    this.emergence.push(event); this.invalidate(cells);
    return { accepted: true, record: { event, footprint: cells, landKm2: +created.toFixed(3), landShare: Object.fromEntries(cells.map((c, i) => [`c_${c.gx}_${c.gy}`, [+landBefore[i].toFixed(3), +landAfter[i].toFixed(3)]])), committedChecked: near.map((c, i) => ({ chunkId: c.chunkId, before: sigBefore[i], after: sigAfter[i] })), terrainKey: this.env.key } };
  }
  invalidate(cells) {
    for (const w of [this.probeWorld, this.world].filter(Boolean)) for (const c of cells) w.probes.delete(`${c.gx},${c.gy}`);
    const morph = this.session?.growth.ex.growth.adapter?.morph; if (morph) { for (const c of cells) morph.terrainCache.delete(`${c.gx},${c.gy}`); morph.entryCache.clear(); }
    if (this.session) { this.session.candidateIndex = null; this.session.growth.ex.env = this.env; }
  }
  emergeSeed({ seedId }) {
    const s = this.seeds.find(x => x.id === seedId); if (!s || s.status !== 'planted') return { accepted: false, reason: 'Only a planted seed can germinate.' };
    const e = emergenceEvent(this.config.worldSeed, this.emergence.length + 1, { centre: s, seedId, reason: `germination of the ${SUPPORTED_DNA[s.dna]} seed` });
    const r = this.addEmergence(e, { requireLandAt: cellOf(s) }); if (r.accepted) s.status = 'land'; return r;
  }
  found({ seedId }) {
    const s = this.seeds.find(x => x.id === seedId); if (!s || s.status !== 'land') return { accepted: false, reason: 'A city is founded only on land that has emerged from its seed.' };
    const c = cellOf(s); const p = this.probe(c.gx, c.gy); const reasons = [];
    if (this.env.point(s.x, s.z).water) reasons.push('The seed point is still water.');
    if (p.buildableFraction < OCEAN.foundingLandShare) reasons.push(`Founding region only ${Math.round(p.buildableFraction * 100)} % buildable.`);
    if (s.dna === 'veniceWaterNetwork' && (p.waterFraction < PLACEMENT.waterRequiredMin || p.waterfrontBuildable < PLACEMENT.waterfrontMin)) reasons.push('Venice needs usable waterfront.');
    if (reasons.length) return { accepted: false, reason: reasons.join(' ') };
    const t0 = performance.now();
    if (!this.session) {
      const restore = placedFirst(s);
      try { this.session = this.run(() => new CitySession({ worldSeed: this.config.worldSeed, originDNA: s.dna, discovery: false })); } finally { restore(); }
      this.session.growth.ex.env = this.env;
    } else this.run(() => {
      const g = this.session.growth; const w = g.world; w.registerOrigin({ cityId: s.dna, gx: c.gx, gy: c.gy, reason: { policy: 'CITY-02A planted seed', seedId: s.id, point: { x: s.x, z: s.z } } });
      const id = w.cities.get(s.dna).originChunkId; const generated = withGridPolicy('G02A', () => w.generateChunk(id)); g.layers.set(id, generated.layers); g.morphRegion(id); g.healSeams([id]);
    });
    s.status = 'city';
    const founded = this.seeds.filter(x => x.status === 'city');
    this.session.field = dnaField(Object.freeze(founded.map(x => Object.freeze({ dna: x.dna, prototype: PROTOTYPE[x.dna], x: x.x, z: x.z, radiusM: 1200 }))));
    this.session.transition = founded.length > 1; this.session.candidateIndex = null; this.session.contexts.clear();
    const id = this.world.cities.get(s.dna).originChunkId; const L = this.session.growth.layers.get(id);
    return { accepted: true, timing: { generateMs: ms(t0) }, record: { city: s.dna, chunkId: id, streets: L.city.network.edges.filter(e => e.kind !== 'canal').length, canals: L.city.network.edges.filter(e => e.kind === 'canal').length, blocks: L.city.blocks.blocks.length, parcels: L.city.parcels.parcels.length, buildings: this.session.growth.buildingsOf(id).buildings.length, signatures: this.world.chunks.get(id).outputs.signatures } };
  }
  // Expansion: land emerges beyond the city's frontier (never under a committed region), then the city grows one region.
  expand({ city }) {
    if (!this.session || !this.world.cities.has(city)) return { accepted: false, reason: 'No founded city with this DNA.' };
    const mine = this.committedCells().filter(c => c.cityId === city); const occupied = new Set(this.committedCells().map(c => `${c.gx},${c.gy}`));
    const options = []; for (const c of mine) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = { gx: c.gx + dx, gy: c.gy + dz, parent: c, dx, dz }; if (!occupied.has(`${n.gx},${n.gy}`) && !options.some(o => o.gx === n.gx && o.gy === n.gy)) options.push(n); }
    const others = this.seeds.filter(s => s.dna !== city);
    const ranked = options.map(o => ({ ...o, land: landShare(this.env, o.gx, o.gy), away: Math.min(...others.map(s => Math.hypot(s.x - o.gx * CELL_M, s.z - o.gy * CELL_M)), 1e9) })).filter(o => o.land > 0.05).sort((a, b) => b.land - a.land || b.away - a.away || a.gx - b.gx || a.gy - b.gy);
    const t0 = performance.now(); const tried = [];
    for (const o of ranked) {
      const centre = { x: o.gx * CELL_M + o.dx * CELL_M / 2, z: o.gy * CELL_M + o.dz * CELL_M / 2 }; // far edge of the target cell
      const e = emergenceEvent(this.config.worldSeed, this.emergence.length + 1, { centre, reason: `${SUPPORTED_DNA[city]} frontier land beyond c_${o.parent.gx}_${o.parent.gy}` });
      const em = this.addEmergence(e); if (!em.accepted) { tried.push({ cell: `c_${o.gx}_${o.gy}`, reason: em.reason }); continue; }
      const tg = performance.now();
      const g = this.run(() => this.session.apply({ interaction: 'pull', gestureId: `expand-${this.history.length + 1}`, position: { x: o.gx * CELL_M, z: o.gy * CELL_M }, direction: { x: o.dx, z: o.dz } }));
      if (!g.accepted) { this.emergence.pop(); this.env = genesisEnvironment(this.config.worldSeed, this.emergence); this.invalidate(em.record.footprint); tried.push({ cell: `c_${o.gx}_${o.gy}`, reason: g.reason }); continue; }
      return { accepted: true, timing: { emergeMs: Math.round(tg - t0), growMs: ms(tg) }, record: { emergence: em.record, growth: { eventId: g.event.id, chunkId: g.event.target.chunkId, grownBy: g.grownBy ?? city, signatures: this.world.chunks.get(g.event.target.chunkId).outputs.signatures }, tried } };
    }
    return { accepted: false, reason: `No frontier region can receive land and a valid region: ${tried.map(t => `${t.cell}: ${t.reason}`).join('; ') || 'no neighbouring land'}` };
  }

  // A player's Touch or Pull on a founded city: the session's own apply() (lot growth or one region), recorded in this history.
  play({ intent }) {
    if (!this.session) return { accepted: false, reason: 'No city has been founded yet.' };
    const g = this.run(() => this.session.apply(intent)); if (!g.accepted) return { accepted: false, reason: g.reason };
    return { accepted: true, play: g, record: { eventId: g.event.id, target: g.event.target } };
  }
  // ---------- Growth Tiles (256 m): derived, readable territory; never clips geometry ----------
  tiles() {
    const out = new Map(); const key = (i, j) => `${i},${j}`; const w = this.world;
    if (w) for (const c of this.committedCells()) {
      const bs = this.session.growth.renderOf(c.chunkId).buildings;
      for (const b of bs) { const p = b.footprint.polygon[0]; const k = key(Math.floor(p.x / TILE_M), Math.floor(p.z / TILE_M)); const t = out.get(k) ?? { i: Math.floor(p.x / TILE_M), j: Math.floor(p.z / TILE_M), owners: {}, buildings: 0 }; t.owners[c.cityId] = (t.owners[c.cityId] ?? 0) + 1; t.buildings++; out.set(k, t); }
    }
    const urban = [...out.values()].map(t => ({ ...t, state: 'urban', city: Object.entries(t.owners).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0] }));
    const has = new Set(urban.map(t => key(t.i, t.j))); const frontier = new Map();
    for (const t of urban) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = t.i + di, j = t.j + dj; const k = key(i, j); if (has.has(k)) continue;
      const c = { x: (i + .5) * TILE_M, z: (j + .5) * TILE_M }; if (this.env.point(c.x, c.z).water) continue;
      const f = frontier.get(k) ?? { i, j, state: 'frontier', cities: new Set() }; f.cities.add(t.city); frontier.set(k, f);
    }
    const front = [...frontier.values()].map(f => ({ i: f.i, j: f.j, state: f.cities.size > 1 ? 'encounter' : 'frontier', cities: [...f.cities].sort() }));
    return { tileM: TILE_M, urban, frontier: front, counts: { urban: urban.length, frontier: front.filter(f => f.state === 'frontier').length, encounter: front.filter(f => f.state === 'encounter').length } };
  }
  export() { return { version: WORLD_VERSION, config: this.config, history: this.history.map(({ detail, ...e }) => e), resultHash: this.stateHash(), emergence: this.emergence }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new GenesisWorld({ worldSeed: saved.config.worldSeed, minSeparationCells: saved.config.minSeparationM / CELL_M });
    if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs.');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = GenesisWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: ms(t0) }; }
}
