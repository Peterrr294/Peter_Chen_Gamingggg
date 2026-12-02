// CITY-02C Grid-Locked Origins & Convergent Growth (pure; Node + worker). Extends the CITY-02B GridWorld (unchanged):
//   - origins are chunk cells: { gx, gy } with the anchor at the cell centre (gx*1024, gy*1024); no free coordinates;
//   - planted (unfounded) origins can be moved (a recorded 'move' event); founded origins cannot be translated;
//   - spacing uses placementRules.js — the same function the page uses for its forbidden-cell preview;
//   - growth candidates are ranked toward the nearest unencountered origin, after real eligibility.
import { GridWorld, SUPPORTED_DNA, RULES as GRID_RULES } from '../city-02b/GridWorld.js';
import { CANONICAL_GRID_C02B } from '../seed-terrain/NetworkGenerator.js';
import { PLACEMENT } from '../city-of-cities/originConfig.js';
import { encounterState } from '../city-01/encounters.js';
import { environmentOf } from '../city-01/composerConfig.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { CELL_M, RULES, PLACEMENT_VERSION, anchorOf, spacingCheck } from './placementRules.js';

export const WORLD_VERSION = 'CITY-02C/origin-world/v1';
export const RANKING_VERSION = 'CITY-02C/convergent-ranking/v1';
const SIDE = { '1,0': 'east', '-1,0': 'west', '0,1': 'south', '0,-1': 'north' };
const ms = t => Math.round(performance.now() - t);
const label = o => `${o.id} (${SUPPORTED_DNA[o.dna]})`;

export class OriginWorld extends GridWorld {
  constructor({ worldSeed = 6202 } = {}) {
    super({ worldSeed, differentDNASpacingCells: RULES.differentDNASpacingM / CELL_M, sameDNASpacingCells: RULES.sameDNASpacingM / CELL_M, canonical: true });
    const identity = { version: WORLD_VERSION, base: this.config.version, worldSeed: this.config.worldSeed, grid: CANONICAL_GRID_C02B, placement: { version: PLACEMENT_VERSION, chunkM: CELL_M, anchor: 'chunk centre', ...RULES }, extent: GRID_RULES.extent, ranking: RANKING_VERSION, policies: this.config.policies };
    this.config = Object.freeze({ ...identity, spacing: { differentDNAM: RULES.differentDNASpacingM, sameDNAM: RULES.sameDNASpacingM }, configId: fnv(JSON.stringify(identity)) });
    this.encounterLog = []; this.refusedByTerritory = new Map(); // city|its committed chunks -> Map(cell -> validator reason)
  }
  originCells() { return this.origins.map(o => ({ id: o.id, dna: o.dna, gx: o.cell.gx, gy: o.cell.gy })); }
  // One validity function for preview and commit: spacing (pure rules) + terrain (worker probes) + engine limits.
  validateCell({ dna, gx, gy, excludeId = null }) {
    if (!Object.hasOwn(SUPPORTED_DNA, dna)) return { ok: false, reasons: [`${dna} is not an available Urban DNA (available: ${Object.values(SUPPORTED_DNA).join(', ')}).`], cell: { gx, gy } };
    if (!Number.isInteger(gx) || !Number.isInteger(gy)) return { ok: false, reasons: ['An origin is a chunk cell: integer indices required.'], cell: { gx, gy } };
    const reasons = []; const e = this.config.extent; const a = anchorOf(gx, gy);
    if (gx <= e.gx0 || gx >= e.gx1 || gy <= e.gy0 || gy >= e.gy1) reasons.push('Outside the study extent: an origin needs one cell of margin.');
    if (this.origins.filter(o => o.id !== excludeId).length >= RULES.maxOrigins) reasons.push(`At most ${RULES.maxOrigins} origins.`);
    const sp = spacingCheck(this.originCells(), dna, gx, gy, excludeId); reasons.push(...sp.reasons);
    if (this.committedCells().some(k => k.gx === gx && k.gy === gy)) reasons.push('That cell already belongs to a city.');
    if (environmentOf(this.config.worldSeed).point(a.x, a.z).water) reasons.push('The cell centre (the origin anchor) is in water.');
    const p = this.probe(gx, gy);
    if (p.buildableFraction < GRID_RULES.foundingBuildableShare) reasons.push(`Too little buildable land in this chunk (${Math.round(p.buildableFraction * 100)} %, ${GRID_RULES.foundingBuildableShare * 100} % needed).`);
    if (dna === 'veniceWaterNetwork' && (p.waterFraction < PLACEMENT.waterRequiredMin || p.waterfrontBuildable < PLACEMENT.waterfrontMin)) reasons.push('Venice needs usable waterfront in this chunk.');
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => this.probe(gx + dx, gy + dz).buildableFraction >= 0.1).length;
    if (open < GRID_RULES.openNeighbours) reasons.push(`No room to grow: ${open} of 4 neighbouring chunks hold buildable land.`);
    return { ok: reasons.length === 0, reasons, cell: { gx, gy }, anchor: a, spacing: sp };
  }
  apply(action) {
    if (action.kind !== 'move') return super.apply(action);
    const t0 = performance.now(); const before = this.stateHash(); const r = this.move(action);
    if (!r.accepted) return { ...r, stateHash: before };
    const entry = { index: this.history.length + 1, ...action, parentHash: before, resultHash: this.stateHash(), detail: r.record };
    entry.id = fnv(JSON.stringify([entry.index, action, before, entry.resultHash])); this.history.push(entry); this.timings.push({ kind: 'move', ms: ms(t0) });
    this.origins.find(o => o.id === action.originId).events.push(entry.id); this.candidateCache.clear();
    return { ...r, event: entry, stateHash: entry.resultHash, ms: ms(t0) };
  }
  plant({ dna, gx, gy }) {
    const v = this.validateCell({ dna, gx, gy }); if (!v.ok) return { accepted: false, reason: v.reasons.join(' '), reasons: v.reasons };
    const a = v.anchor; const o = { id: `origin-${this.origins.length + 1}`, dna, x: a.x, z: a.z, cell: { gx, gy }, policy: dna === 'manhattanGrid' ? CANONICAL_GRID_C02B.version : 'DNA default strategy', founded: false, events: [] };
    this.origins.push(o); this.candidateCache.clear(); return { accepted: true, originId: o.id, record: { origin: { id: o.id, dna, cell: o.cell, anchor: a, policy: o.policy } } };
  }
  // Atomic move of a PLANTED origin (same id, same DNA). A founded origin is never translated.
  move({ originId, gx, gy }) {
    const o = this.origins.find(x => x.id === originId); if (!o) return { accepted: false, reason: 'Unknown origin.' };
    if (o.founded) return { accepted: false, reason: `${o.id} is founded: its committed roads, parcels and buildings are not translated. Branch to a new plan to move it.` };
    if (o.cell.gx === gx && o.cell.gy === gy) return { accepted: false, reason: 'The origin is already in that chunk.' };
    const v = this.validateCell({ dna: o.dna, gx, gy, excludeId: o.id }); if (!v.ok) return { accepted: false, reason: v.reasons.join(' '), reasons: v.reasons };
    const from = { ...o.cell }; o.cell = { gx, gy }; o.x = v.anchor.x; o.z = v.anchor.z; this.candidateCache.clear();
    return { accepted: true, originId: o.id, record: { origin: o.id, from, to: { gx, gy }, anchor: v.anchor } };
  }
  found({ originId }) {
    const o = this.origins.find(x => x.id === originId);
    if (o && this.origins.some(x => x.founded && x.dna === o.dna && x.id !== o.id)) return { accepted: false, reason: `A second ${SUPPORTED_DNA[o.dna]} city cannot be founded: the engine keys a city by its DNA id. ${o.id} stays PLANTED (still a placement and growth target).` };
    const r = super.found({ originId }); if (r.accepted) this.candidateCache.clear(); return r;
  }
  // ---------- encounter targets and convergent ranking ----------
  encounters() {
    const pairs = this.session && this.origins.filter(o => o.founded).length > 1 ? encounterState(this.session) : [];
    return pairs.map(p => ({ pair: p.pair, adjacent: p.levels.adjacentTerritory, verifiedRoad: p.levels.verifiedConnection, fusion: 'not attempted: mixed-DNA reconciliation is unsupported in CITY-02C' }));
  }
  targetsOf(city) {
    const mine = this.committedCells().filter(c => c.cityId === city); if (!mine.length) return [];
    const met = new Set(this.encounters().filter(e => e.adjacent && e.pair.includes(city)).flatMap(e => e.pair));
    const out = [];
    for (const o of this.origins) {
      if (o.dna === city && o.founded) continue; if (o.founded && met.has(o.dna)) continue;
      const cells = o.founded ? this.committedCells().filter(c => c.cityId === o.dna) : [{ gx: o.cell.gx, gy: o.cell.gy }];
      let best = null; for (const a of mine) for (const b of cells) { const d = Math.hypot(a.gx - b.gx, a.gy - b.gy) * CELL_M; if (!best || d < best.d || (d === best.d && (b.gx - best.b.gx || b.gy - best.b.gy) < 0)) best = { d, a, b }; }
      out.push({ id: o.id, dna: o.dna, state: o.founded ? 'founded' : 'planted', point: { gx: best.b.gx, gy: best.b.gy }, distanceM: Math.round(best.d) });
    }
    return out.sort((a, b) => a.distanceM - b.distanceM || a.id.localeCompare(b.id));
  }
  // Straight corridor from a candidate to its target: how many chunks on the line are mostly unbuildable (debug only;
  // proximity is not connectivity).
  corridor(from, to) { const n = Math.max(Math.abs(to.gx - from.gx), Math.abs(to.gy - from.gy)); let blocked = 0; const cells = []; for (let i = 1; i < n; i++) { const c = { gx: Math.round(from.gx + (to.gx - from.gx) * i / n), gy: Math.round(from.gy + (to.gy - from.gy) * i / n) }; const p = this.probe(c.gx, c.gy); if (p.buildableFraction < 0.1) blocked++; cells.push(c); } return { cells: cells.length, mostlyUnbuildable: blocked }; }
  candidates(city) {
    const key = `${this.stateHash()}|${city}|ranked`; if (this.candidateCache.has(key)) return { ...this.candidateCache.get(key), cached: true };
    const t0 = performance.now(); if (!this.world?.cities.has(city)) return { city, list: [], rejected: [], targets: [], ms: 0 };
    const opts = this.run(() => { const g = this.session.growth; const keep = [g.ex.originDNA, g.ex.growth.cities]; try { g.ex.originDNA = city; g.ex.growth.cities = [city]; return g.ex.options(); } finally { [g.ex.originDNA, g.ex.growth.cities] = keep; } });
    const refused = new Map([...(this.refusedGrow.get(this.stateHash()) ?? new Map()), ...(this.refusedByTerritory.get(this.territoryKey(city)) ?? new Map())]); const targets = this.targetsOf(city); const target = targets[0] ?? null;
    const all = opts.filter(c => this.world.chunks.has(c.parentChunkId)).map(c => {
      const parent = this.world.chunks.get(c.parentChunkId).worldCoordinate; const p = this.probe(c.gx, c.gy); const dx = c.gx - parent.gx, dz = c.gy - parent.gy; const k = `${c.gx},${c.gy}`;
      const dominant = this.session.field.at(c.gx * CELL_M, c.gy * CELL_M).engineDNA; const foreign = c.status === 'eligible' && dominant !== city; // the engine refuses cross-DNA growth (no fusion)
      const status = refused.has(k) ? 'refused' : foreign ? 'other-dna' : c.status; const reason = refused.get(k) ?? (foreign ? `inside ${SUPPORTED_DNA[dominant]} influence: cross-DNA growth is not integrated (no fusion in CITY-02C)` : c.reason ?? null);
      const progressM = target ? Math.round((Math.hypot(parent.gx - target.point.gx, parent.gy - target.point.gy) - Math.hypot(c.gx - target.point.gx, c.gy - target.point.gy)) * CELL_M) : 0;
      const labels = status === 'eligible' ? ['Road network can continue', `Available buildable terrain (${Math.round(p.buildableFraction * 100)} %)`] : [`Blocked: ${reason}`];
      if (status === 'eligible' && (p.waterFraction >= 0.3 || (c.seen?.meanSlopeDeg ?? 0) > 6)) labels.push(`Limited by terrain (water ${Math.round(p.waterFraction * 100)} %, mean slope ${(c.seen?.meanSlopeDeg ?? 0).toFixed(1)} deg)`);
      if (status === 'eligible' && target && progressM > 0) labels.push(`Toward ${label(this.origins.find(o => o.id === target.id))}: ${progressM} m closer`);
      return { gx: c.gx, gy: c.gy, parentChunkId: c.parentChunkId, direction: SIDE[`${dx},${dz}`], status, reason, buildable: +p.buildableFraction.toFixed(3), water: +p.waterFraction.toFixed(3), progressM, labels, heading: { x: dx, z: dz } };
    });
    // Ranking (deterministic, inspectable): eligibility first (network continuity, terrain, DNA rules — the real evaluator),
    // then progress toward the nearest unencountered origin, then buildable share, then cell index.
    const eligible = all.filter(c => c.status === 'eligible').sort((a, b) => b.progressM - a.progressM || b.buildable - a.buildable || a.gx - b.gx || a.gy - b.gy);
    const preferred = eligible[0] ?? null;
    const list = eligible.slice(0, GRID_RULES.maxCandidates).map((c, i) => ({ ...c, rank: i + 1, preferred: c === preferred,
      why: c === preferred ? (target && c.progressM > 0 ? `Preferred: largest progress toward ${target.id} (${c.progressM} m) among eligible chunks` : target ? `Preferred: no eligible chunk makes progress toward ${target.id}; fallback to the most buildable valid chunk` : 'Preferred: no other origin to approach; most buildable valid chunk') : `Rank ${i + 1}: ${c.progressM} m progress, ${Math.round(c.buildable * 100)} % buildable` }));
    const debug = preferred && target ? { target, corridor: this.corridor({ gx: preferred.gx, gy: preferred.gy }, target.point) } : null;
    const result = { city, list, rejected: all.filter(c => c.status !== 'eligible'), targets, target, debug, ranking: RANKING_VERSION, ms: ms(t0), stateHash: this.stateHash() };
    if (this.candidateCache.size > 16) this.candidateCache.clear(); this.candidateCache.set(key, result); return result;
  }
  // A validator refusal depends on the city's own committed network; it is remembered until that territory changes.
  territoryKey(city) { return `${city}|${this.committedCells().filter(c => c.cityId === city).map(c => c.chunkId).sort().join(',')}`; }
  grow(action) {
    const key = this.territoryKey(action.city); const r = super.grow(action);
    if (r.accepted) this.recordEncounters(); else if (/growth validator/.test(r.reason ?? '')) { if (!this.refusedByTerritory.has(key)) this.refusedByTerritory.set(key, new Map()); this.refusedByTerritory.get(key).set(`${action.gx},${action.gy}`, r.reason.replace('Candidate refused by the growth validator: ', '')); this.candidateCache.clear(); }
    return r;
  }
  recordEncounters() { for (const e of this.encounters()) if (e.adjacent && !this.encounterLog.some(x => x.pair.join() === e.pair.join())) this.encounterLog.push({ ...e, afterEvent: this.history.length + 1 }); }
  export() { return { ...super.export(), version: WORLD_VERSION }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new OriginWorld({ worldSeed: saved.config.worldSeed }); if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs.');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = OriginWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: ms(t0) }; }
  // Branch: a new plan with the same origins, all PLANTED again (founded geometry is not moved; the old world stays exported).
  branch() { const plan = new OriginWorld({ worldSeed: this.config.worldSeed }); for (const o of this.origins) plan.apply({ kind: 'plant', dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }); return plan; }
}
