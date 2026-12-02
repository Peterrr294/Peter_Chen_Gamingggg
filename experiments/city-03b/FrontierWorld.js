// CITY-03B world (pure; Node + worker). Extends the CITY-03A CoGrowthWorld (unchanged) with:
//   1. explicit frontier eligibility states, separating terrain from urban eligibility:
//        UNKNOWN, TERRAIN_GENESIS_ELIGIBLE, TERRAIN_GENERATING*, TERRAIN_COMMITTED, URBAN_GROWTH_ELIGIBLE, URBANIZING*,
//        URBANIZED, BLOCKED_WITH_REASON   (* transient, shown by the page while the worker computes);
//   2. the complete frontier: every free 4-neighbour chunk of a city is listed with its state (the CITY-02C list kept only
//      the four best eligible chunks, so valid frontier chunks could not be grown at all);
//   3. growth-time terrain genesis: a frontier chunk refused BEFORE generation because of the latent terrain (DNA terrain
//      rules, or no usable road entry over that terrain) gets the approved CITY-02D origin-first terrain event for the
//      growing city's DNA; the real validators then run on the new terrain. If urban growth follows legally, terrain and
//      city commit together; if the terrain is valid but no legal road network exists yet, the terrain commits alone
//      (TERRAIN_COMMITTED, explicit provenance); if genesis cannot produce valid terrain, nothing changes;
//   4. a bounded deterministic encounter-corridor planner that ranks the frontier and is the single source of the
//      preferred chunk and its label (no hidden terrain is read: unknown chunks have one uniform cost).
import { CoGrowthWorld } from '../city-03a/CoGrowthWorld.js';
import { STUDY_WORLD } from '../city-02e/StudioWorld.js';
import { originTerrain, terrainEvent, dryLiftFor, footprint } from '../city-02d/terrain.js';
import { SUPPORTED_DNA } from '../city-02b/GridWorld.js';
import { fnv } from '../directional-growth/growthIntent.js';

export const FRONTIER_VERSION = 'CITY-03B/frontier-world/v1';
export const STATES = Object.freeze(['UNKNOWN', 'TERRAIN_GENESIS_ELIGIBLE', 'TERRAIN_GENERATING', 'TERRAIN_COMMITTED', 'URBAN_GROWTH_ELIGIBLE', 'URBANIZING', 'URBANIZED', 'BLOCKED_WITH_REASON']);
export const CORRIDOR = Object.freeze({ version: 'CITY-03B/encounter-corridor/v1', marginChunks: 2, maxNodes: 1024, cost: Object.freeze({ urban: 1, terrainCommitted: 1.5, genesis: 2, unknown: 3, refusedBefore: 6 }) });
export const GENESIS_POLICY = Object.freeze({ version: 'CITY-03B/growth-genesis/v1', event: 'CITY-02D origin-first terrain event (square mask, flatten, adaptive dry lift, Venice canals, taper around committed chunks)', dna: 'the growing city (growth provenance)', when: 'a frontier chunk refused before generation by its latent terrain' });
const NAME = d => SUPPORTED_DNA[d] ?? d;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const inWorld = (gx, gy) => gx >= STUDY_WORLD.gx0 && gx <= STUDY_WORLD.gx1 && gy >= STUDY_WORLD.gy0 && gy <= STUDY_WORLD.gy1;
const terrainRule = r => /^terrain: /.test(r ?? '');
const hardRule = r => /occupied by|not implemented|outside/.test(r ?? '');

export class FrontierWorld extends CoGrowthWorld {
  constructor({ worldSeed = 6202 } = {}) {
    super({ worldSeed });
    const identity = { ...this.config, version: FRONTIER_VERSION, frontier: { states: STATES, genesis: GENESIS_POLICY, corridor: CORRIDOR } }; delete identity.configId;
    this.config = Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) }); this.terrainOnly = new Map(); this.genesisRefusals = new Map(); this.frontierCache = new Map();
  }
  // ---------- frontier states ----------
  options(city) { return this.run(() => { const g = this.session.growth; const keep = [g.ex.originDNA, g.ex.growth.cities]; try { g.ex.originDNA = city; g.ex.growth.cities = [city]; return g.ex.options(); } finally { [g.ex.originDNA, g.ex.growth.cities] = keep; } }); }
  frontier(city) {
    const key = `${this.stateHash()}|${city}`; if (this.frontierCache.has(key)) return this.frontierCache.get(key);
    if (!this.world?.cities.has(city)) return [];
    const base = super.candidates(city); const listed = new Map(base.list.map(c => [`${c.gx},${c.gy}`, c])); const withdrawn = new Map(base.rejected.filter(c => c.status === 'refused').map(c => [`${c.gx},${c.gy}`, c]));
    const mine = new Set(this.committedCells().filter(c => c.cityId === city).map(c => `${c.gx},${c.gy}`)); const occupied = new Map(this.committedCells().map(c => [`${c.gx},${c.gy}`, c.cityId]));
    const opts = new Map(this.options(city).map(o => [`${o.gx},${o.gy}`, o])); const out = [];
    for (const k of mine) { const [x, y] = k.split(',').map(Number); for (const [dx, dy] of SIDES) {
      const gx = x + dx, gy = y + dy, kk = `${gx},${gy}`; if (mine.has(kk) || out.some(c => c.gx === gx && c.gy === gy)) continue;
      const o = opts.get(kk); const parent = o?.parentChunkId ? this.world.chunks.get(o.parentChunkId)?.worldCoordinate : { gx: x, gy: y };
      const c = { gx, gy, parentChunkId: o?.parentChunkId ?? `c_${x}_${y}`, heading: { x: gx - parent.gx, z: gy - parent.gy }, terrain: this.terrainOnly.has(kk) ? 'committed (terrain only)' : 'latent', seen: o?.seen ?? null, rule: o?.reason ?? null };
      const influence = this.influence(gx * 1024, gy * 1024); c.influence = { absolute: influence.absolute, strength: influence.strength, relative: influence.relative };
      if (!inWorld(gx, gy)) Object.assign(c, { state: 'BLOCKED_WITH_REASON', reason: 'outside the study world' });
      else if (occupied.has(kk)) Object.assign(c, { state: 'BLOCKED_WITH_REASON', reason: `occupied by ${NAME(occupied.get(kk))}` });
      else if (withdrawn.has(kk)) Object.assign(c, { state: 'BLOCKED_WITH_REASON', reason: withdrawn.get(kk).reason });
      else if (o?.status === 'eligible') Object.assign(c, { state: this.terrainOnly.has(kk) ? 'TERRAIN_COMMITTED' : 'URBAN_GROWTH_ELIGIBLE', urban: 'eligible', ...(listed.get(kk) ?? {}), state: this.terrainOnly.has(kk) ? 'TERRAIN_COMMITTED' : 'URBAN_GROWTH_ELIGIBLE' });
      else if (this.terrainOnly.has(kk)) Object.assign(c, { state: 'TERRAIN_COMMITTED', urban: 'not yet', reason: `terrain committed; urban growth not possible yet: ${o?.reason ?? 'no road entry'}` });
      else if (this.genesisRefusals.has(`${city}|${kk}|${this.env.key}`)) Object.assign(c, { state: 'BLOCKED_WITH_REASON', reason: this.genesisRefusals.get(`${city}|${kk}|${this.env.key}`) });
      else if (!o || terrainRule(o.reason) || !hardRule(o.reason)) Object.assign(c, { state: 'TERRAIN_GENESIS_ELIGIBLE', reason: `before generation: ${o?.reason ?? 'no road front reaches it yet'}; ${NAME(city)} terrain genesis can create its land first` });
      else Object.assign(c, { state: 'BLOCKED_WITH_REASON', reason: o.reason });
      out.push(c);
    } }
    out.sort((a, b) => a.gy - b.gy || a.gx - b.gx); if (this.frontierCache.size > 16) this.frontierCache.clear(); this.frontierCache.set(key, out); return out;
  }
  // ---------- encounter corridor (bounded, deterministic; unknown chunks have a uniform cost: no hidden terrain is read) ----------
  corridor(city) {
    const cells = this.committedCells(); const mine = cells.filter(c => c.cityId === city); const others = cells.filter(c => c.cityId !== city);
    if (!mine.length || !others.length) return { version: CORRIDOR.version, status: 'no other city', route: [] };
    const own = new Set(mine.map(c => `${c.gx},${c.gy}`)); const foreign = new Set(others.map(c => `${c.gx},${c.gy}`));
    const goal = k => { const [x, y] = k.split(',').map(Number); return SIDES.some(([dx, dy]) => foreign.has(`${x + dx},${y + dy}`)); };
    if ([...own].some(goal)) return { version: CORRIDOR.version, status: 'already adjacent', route: [], target: others[0].cityId };
    const all = [...cells]; const x0 = Math.max(STUDY_WORLD.gx0, Math.min(...all.map(c => c.gx)) - CORRIDOR.marginChunks), x1 = Math.min(STUDY_WORLD.gx1, Math.max(...all.map(c => c.gx)) + CORRIDOR.marginChunks);
    const y0 = Math.max(STUDY_WORLD.gy0, Math.min(...all.map(c => c.gy)) - CORRIDOR.marginChunks), y1 = Math.min(STUDY_WORLD.gy1, Math.max(...all.map(c => c.gy)) + CORRIDOR.marginChunks);
    const front = new Map(this.frontier(city).map(c => [`${c.gx},${c.gy}`, c]));
    const costOf = k => { if (foreign.has(k)) return Infinity; const f = front.get(k); if (f) { if (f.state === 'BLOCKED_WITH_REASON') return Infinity; return (f.refusedBefore ? CORRIDOR.cost.refusedBefore : 0) + (f.state === 'URBAN_GROWTH_ELIGIBLE' ? CORRIDOR.cost.urban : f.state === 'TERRAIN_COMMITTED' ? CORRIDOR.cost.terrainCommitted : CORRIDOR.cost.genesis); } return this.terrainOnly.has(k) ? CORRIDOR.cost.terrainCommitted : CORRIDOR.cost.unknown; };
    const dist = new Map(); const prev = new Map(); const open = []; for (const k of own) { dist.set(k, 0); open.push([0, k]); } let expanded = 0; let reached = null;
    while (open.length && expanded < CORRIDOR.maxNodes) {
      open.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)); const [d, k] = open.shift(); if (d > (dist.get(k) ?? Infinity)) continue; expanded++;
      if (!own.has(k) && goal(k)) { reached = k; break; }
      const [x, y] = k.split(',').map(Number);
      for (const [dx, dy] of SIDES) { const n = `${x + dx},${y + dy}`; const [nx, ny] = [x + dx, y + dy]; if (nx < x0 || nx > x1 || ny < y0 || ny > y1 || own.has(n)) continue; const c = costOf(n); if (!Number.isFinite(c)) continue; const nd = d + c; if (nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); prev.set(n, k); open.push([nd, n]); } }
    }
    if (!reached) return { version: CORRIDOR.version, status: 'no corridor inside the planning window', expanded, route: [] };
    const route = []; for (let k = reached; k && !own.has(k); k = prev.get(k)) route.unshift(k);
    const steps = route.map(k => { const [gx, gy] = k.split(',').map(Number); const f = front.get(k); return { gx, gy, state: f ? f.state : this.terrainOnly.has(k) ? 'TERRAIN_COMMITTED' : 'UNKNOWN' }; });
    const near = (gx, gy) => Math.min(...others.map(o => Math.hypot(o.gx - gx, o.gy - gy)));
    const first = steps[0]; const parentNear = Math.min(...mine.map(m => near(m.gx, m.gy)));
    return { version: CORRIDOR.version, status: 'route', target: others[0].cityId, cost: +dist.get(reached).toFixed(2), expanded, route: steps, first, detour: near(first.gx, first.gy) >= parentNear, counts: Object.fromEntries(STATES.map(s => [s, steps.filter(x => x.state === s).length]).filter(([, n]) => n)) };
  }
  // ---------- candidates: complete frontier, ranked by the corridor (single source of the preferred chunk and its label) ----------
  candidates(city) {
    const base = super.candidates(city); if (!this.world?.cities.has(city)) return base;
    const front = this.frontier(city); const cor = this.corridor(city); const growable = front.filter(c => c.state === 'URBAN_GROWTH_ELIGIBLE' || c.state === 'TERRAIN_GENESIS_ELIGIBLE' || (c.state === 'TERRAIN_COMMITTED' && c.urban === 'eligible'));
    const onRoute = cor.first ? `${cor.first.gx},${cor.first.gy}` : null;
    const rank = c => [`${c.gx},${c.gy}` === onRoute ? 0 : 1, c.refusedBefore ? 1 : 0, c.state === 'URBAN_GROWTH_ELIGIBLE' ? 0 : c.state === 'TERRAIN_COMMITTED' ? 1 : 2, -(c.buildable ?? 0), c.gx, c.gy];
    const sorted = [...growable].sort((a, b) => { const A = rank(a), B = rank(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return A[i] - B[i]; return 0; });
    const target = cor.target ? this.origins.find(o => o.founded && o.dna === cor.target) : null;
    const labelOf = (c, i) => i === 0 ? (cor.status === 'route' && `${c.gx},${c.gy}` === onRoute ? `preferred → ${target?.id ?? NAME(cor.target)} · corridor of ${cor.route.length} chunk(s)${cor.detour ? ' · detour: no shorter growable step' : ''}` : cor.status === 'already adjacent' ? 'preferred · cities already adjacent (no encounter target)' : `preferred · ${cor.status}`) : null;
    const list = sorted.map((c, i) => ({ ...c, rank: i + 1, preferred: i === 0, preferredLabel: labelOf(c, i), labels: [...(c.labels ?? []).filter(l => !l.startsWith('Toward')), c.state === 'TERRAIN_GENESIS_ELIGIBLE' ? `Terrain genesis first (${NAME(city)}): ${c.rule ?? 'no road entry yet'}` : c.state === 'TERRAIN_COMMITTED' ? 'Terrain committed earlier; urban growth attempted on it' : null, `${c.gx},${c.gy}` === onRoute ? `On the encounter corridor (${cor.route.map(s => `(${s.gx}, ${s.gy}) ${s.state}`).join(' → ')})` : null].filter(Boolean),
      why: i === 0 ? (labelOf(c, i)) : `Rank ${i + 1}: ${c.state}` }));
    return { ...base, list, rejected: front.filter(c => c.state === 'BLOCKED_WITH_REASON' || (c.state === 'TERRAIN_COMMITTED' && c.urban !== 'eligible')).map(c => ({ ...c, status: 'rejected' })), frontier: front, corridor: cor, preferredLabel: list[0]?.preferredLabel ?? null, frontierVersion: FRONTIER_VERSION };
  }
  // ---------- growth with terrain genesis ----------
  genesisEvent(city, gx, gy) {
    const committed = [...this.committedCells().map(c => ({ gx: c.gx, gy: c.gy })), ...[...this.terrainOnly.keys()].map(k => { const [x, y] = k.split(',').map(Number); return { gx: x, gy: y }; })];
    return terrainEvent(this.config.worldSeed, this.terrainEvents.length + 1, { originId: `growth:${city}`, dna: city, gx, gy, committed, dryM: dryLiftFor(this.env.latent, city, gx, gy) });
  }
  protectedCells() { return [...this.committedCells().map(c => ({ gx: c.gx, gy: c.gy })), ...[...this.terrainOnly.keys()].map(k => { const [x, y] = k.split(',').map(Number); return { gx: x, gy: y }; })]; }
  grow(a) {
    const { city, gx, gy } = a; const k = `${gx},${gy}`; const f = this.frontier(city).find(c => c.gx === gx && c.gy === gy);
    if (!f) return { accepted: false, reason: `(${gx}, ${gy}) is not on the frontier of ${NAME(city)} (not adjacent to its territory): nothing is generated.` };
    if (f.state === 'BLOCKED_WITH_REASON') return { accepted: false, reason: `Blocked: ${f.reason}` };
    if (f.state === 'TERRAIN_COMMITTED' && f.urban !== 'eligible') return { accepted: false, reason: f.reason }; // precise reason; never the generic "no validated frontier"
    if (f.state !== 'TERRAIN_GENESIS_ELIGIBLE') { const r = super.grow(a); if (r.accepted && this.terrainOnly.has(k)) { this.terrainOnly.delete(k); r.record = { ...r.record, onCommittedTerrain: true }; } return r; }
    // TERRAIN_GENESIS_ELIGIBLE: create the chunk's land with the approved genesis event, validate, then urbanize if legal
    const t0 = performance.now(); const e = this.genesisEvent(city, gx, gy); const cells = footprint(e); const prot = this.protectedCells();
    const near = prot.filter(c => cells.some(q => Math.abs(q.gx - c.gx) <= 1 && Math.abs(q.gy - c.gy) <= 1)); const before = near.map(c => this.cellSignature(c.gx, c.gy));
    const env0 = this.env; this.env = originTerrain(this.config.worldSeed, [...this.terrainEvents, e]); this.invalidate(cells); this.frontierCache.clear();
    const restore = reason => { this.env = env0; this.invalidate(cells); this.frontierCache.clear(); this.genesisRefusals.set(`${city}|${k}|${env0.key}`, reason); return { accepted: false, reason }; };
    if (near.some((c, i) => this.cellSignature(c.gx, c.gy) !== before[i])) return restore('terrain genesis here would change committed terrain: refused');
    const p = this.probe(gx, gy); if (p.buildableFraction < 0.25) return restore(`terrain genesis cannot create usable land here (buildable ${Math.round(p.buildableFraction * 100)} % after genesis)`);
    const influence = this.influence(gx * 1024, gy * 1024); const genesis = { event: e.id, ordinal: e.ordinal, dna: city, dryM: e.dryM, canalWidth: e.canalWidth, policy: GENESIS_POLICY.version, influence: { absolute: influence.absolute, relative: influence.relative, strength: influence.strength }, terrainMs: Math.round(performance.now() - t0), after: { water: +p.waterFraction.toFixed(3), buildable: +p.buildableFraction.toFixed(3), meanSlopeDeg: +p.meanLandSlope.toFixed(2) } };
    this.terrainEvents.push(e); this.terrainOnly.set(k, { city, event: e.id }); this.frontierCache.clear(); this.candidateCache.clear();
    const o = this.options(city).find(x => x.gx === gx && x.gy === gy);
    if (o?.status === 'eligible') { const r = super.grow(a); if (r.accepted) { this.terrainOnly.delete(k); return { ...r, record: { ...r.record, genesis, outcome: 'terrain genesis + urban growth' } }; } genesis.urbanRefusal = r.reason; }
    else genesis.urbanRefusal = `before generation on the new terrain: ${o?.reason ?? 'no road front reaches it'}`;
    return { accepted: true, record: { city, chunkId: null, cell: { gx, gy }, terrainOnly: true, genesis, outcome: 'terrain committed; urban growth not possible yet', reason: genesis.urbanRefusal } };
  }
  // a founding never reshapes terrain committed by an earlier terrain-only event
  found(a) { const o = this.origins.find(x => x.id === a.originId); if (o && [...this.terrainOnly.keys()].some(k => { const [x, y] = k.split(',').map(Number); return Math.max(Math.abs(x - o.cell.gx), Math.abs(y - o.cell.gy)) <= 1; })) return { accepted: false, reason: 'A terrain-only chunk lies inside this founding\'s terrain footprint: founding would reshape committed terrain.' }; return super.found(a); }
  stateHash() { const h = super.stateHash(); return this.terrainOnly?.size ? fnv(`${h}|terrain-only:${[...this.terrainOnly.keys()].sort().join(';')}`) : h; }
  export() { return { ...super.export(), version: FRONTIER_VERSION }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new FrontierWorld({ worldSeed: saved.config.worldSeed }); if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs (not a CITY-03B world).');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = FrontierWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: Math.round(performance.now() - t0) }; }
  branch() { const plan = new FrontierWorld({ worldSeed: this.config.worldSeed }); for (const o of this.origins) { const r = plan.apply({ kind: 'plant', dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }); if (!r.accepted) throw new Error(`Branch refused: ${r.reason}`); } return plan; }
}
