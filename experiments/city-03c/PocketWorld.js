// CITY-03C world (pure; Node + worker). Extends the CITY-03B FrontierWorld (unchanged) with one committed event:
//   { kind: 'pocket', x, z, r }  regenerates the buildings of every COMPLETE block whose centroid lies within r metres of
//   (x, z) with the shared CITY-03C morphology grammar (pocketGrammar.js). Streets, blocks and parcels are untouched; the
//   new building set of each affected region is stored through the existing building-override mechanism (the one PLAY
//   intensification uses), so ownership outside the window, the state hash, undo and replay stay exact. The event is
//   atomic: it commits only when every new footprint validates and no footprint overlaps another.
import { FrontierWorld } from '../city-03b/FrontierWorld.js';
import { runGrammar, paramsAt, GRAMMAR_VERSION, GRAMMAR_POLICY } from './pocketGrammar.js';
import { fnv } from '../directional-growth/growthIntent.js';

export const POCKET_VERSION = 'CITY-03C/pocket-world/v1';
export const POCKET = Object.freeze({ maxRadiusM: 150, defaultRadiusM: 110 });
const centroid = r => ({ x: r.reduce((s, p) => s + p.x, 0) / r.length, z: r.reduce((s, p) => s + p.z, 0) / r.length });

export class PocketWorld extends FrontierWorld {
  constructor({ worldSeed = 6202 } = {}) {
    super({ worldSeed });
    const identity = { ...this.config, version: POCKET_VERSION, grammar: { version: GRAMMAR_VERSION, policy: GRAMMAR_POLICY, pocket: POCKET } }; delete identity.configId;
    this.config = Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) }); this.pocketLog = [];
  }
  // the grammar inputs of every region whose blocks fall inside the window
  pocketInputs(x, z, r) {
    const g = this.session?.growth; if (!g) return [];
    return this.run(() => [...g.layers.keys()].sort().map(id => {
      const L = g.layers.get(id); const blocks = L.city.blocks.blocks.filter(b => { const c = centroid(b.polygon); return Math.hypot(c.x - x, c.z - z) <= r; }); if (!blocks.length) return null;
      const ids = new Set(blocks.map(b => b.id)); const parcels = g.parcelsOf(id).parcels.filter(p => ids.has(p.blockId)); const pid = new Set(parcels.map(p => p.id));
      const chunk = this.world.chunks.get(id); const pol = chunk.generationParameters?.growthContext?.hybrid ?? null; const H = pol ? this.session.hybrids.get(id) : null;
      const origin = this.origins.find(o => o.founded && o.dna === chunk.cityId); const centre = origin ? { x: origin.x, z: origin.z } : { x, z };
      const paramsOf = H ? (px, pz) => paramsAt(pol.primary, pol.secondary, H.field.sample(px, pz).w) : () => paramsAt(chunk.cityId);
      return { id, cityId: chunk.cityId, hybrid: Boolean(H), blocks, parcels, buildings: g.buildingsOf(id).buildings.filter(b => pid.has(b.parcelId)), all: g.buildingsOf(id).buildings, fields: (L.worldTerrain ?? L.terrain).fields, centre, paramsOf };
    }).filter(Boolean));
  }
  pocket({ x, z, r = POCKET.defaultRadiusM }) {
    if (!(Number.isFinite(x) && Number.isFinite(z) && r > 0 && r <= POCKET.maxRadiusM)) return { accepted: false, reason: `A pocket window needs a centre and a radius up to ${POCKET.maxRadiusM} m.` };
    const t0 = performance.now(); const inputs = this.pocketInputs(x, z, r); if (!inputs.length) return { accepted: false, reason: 'No committed block lies in this window.' };
    const results = inputs.map(inp => ({ inp, res: runGrammar({ worldSeed: this.config.worldSeed, blocks: inp.blocks, parcels: inp.parcels, buildings: inp.buildings, fields: inp.fields, centre: inp.centre, paramsOf: inp.paramsOf }) }));
    const bad = results.find(x2 => x2.res.overlaps > 0); if (bad) return { accepted: false, reason: `grammar footprints overlap in ${bad.inp.id}: nothing committed` };
    const changed = results.reduce((s, x2) => s + x2.res.provenance.filter(p => p.rule !== 'kept').length, 0); if (!changed) return { accepted: false, reason: 'The grammar changed no building in this window.' };
    const g = this.session.growth; const regions = [];
    for (const { inp, res } of results) { // commit: the region's building set with the window's parcels replaced
      const replaced = new Set(inp.parcels.map(p => p.id)); const buildings = [...inp.all.filter(b => !replaced.has(b.parcelId)), ...res.buildings].sort((a, b) => (a.id < b.id ? -1 : 1));
      const signature = fnv(JSON.stringify(buildings.map(b => [b.id, b.height, b.footprint.polygon.length, Math.round(b.footprintArea)])));
      g.overrides.set(inp.id, { buildings: { version: GRAMMAR_VERSION, buildings, signature }, events: [] });
      const rules = {}; for (const p of res.provenance) rules[p.rule] = (rules[p.rule] ?? 0) + 1;
      regions.push({ id: inp.id, cityId: inp.cityId, hybrid: inp.hybrid, blocks: inp.blocks.length, parcels: inp.parcels.length, before: inp.buildings.length, after: res.buildings.length, rules, blockRules: res.blockRules, signature, ms: res.ms });
    }
    this.session.contexts?.clear(); this.session.candidateIndex = null; this.candidateCache.clear(); this.frontierCache?.clear();
    const record = { window: { x: Math.round(x), z: Math.round(z), r }, grammar: GRAMMAR_VERSION, regions, ms: Math.round(performance.now() - t0) };
    this.pocketLog.push({ ...record, provenance: results.flatMap(x2 => x2.res.provenance) }); return { accepted: true, record };
  }
  apply(action) {
    if (action.kind !== 'pocket') return super.apply(action);
    const t0 = performance.now(); const before = this.stateHash(); const r = this.pocket(action); if (!r.accepted) return { ...r, stateHash: before };
    const entry = { index: this.history.length + 1, ...action, parentHash: before, resultHash: this.stateHash(), detail: r.record };
    entry.id = fnv(JSON.stringify([entry.index, action, before, entry.resultHash])); this.history.push(entry); this.timings.push({ kind: 'pocket', ms: Math.round(performance.now() - t0) });
    return { ...r, event: entry, stateHash: entry.resultHash, ms: Math.round(performance.now() - t0) };
  }
  export() { return { ...super.export(), version: POCKET_VERSION }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new PocketWorld({ worldSeed: saved.config.worldSeed }); if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs (not a CITY-03C world).');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = PocketWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: Math.round(performance.now() - t0) }; }
  branch() { const plan = new PocketWorld({ worldSeed: this.config.worldSeed }); for (const o of this.origins) { const r = plan.apply({ kind: 'plant', dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }); if (!r.accepted) throw new Error(`Branch refused: ${r.reason}`); } return plan; }
}
