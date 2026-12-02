// CITY-03A world (pure; Node + worker). Extends the CITY-02F FoundingWorld (unchanged) with:
//   A. unique DNA origins: one origin per supported Urban DNA in a CITY-03A world (capacity = size of the DNA registry, never
//      a fixed number), enforced by placement, relocation, founding, replay and branching (all through apply/validate);
//      legacy worlds keep their recorded policy (read-only reproduction) and convert only through an explicit branch;
//   B. a growth-pipeline trace per event (diagnostics, not World State);
//   C. the CITY-03A influence field: 1 - smoothstep(1,024 m, 4,096 m) per origin, absolute strength and relative
//      composition stored separately (CITY-02D field implementation, CITY-03A parameters);
//   D. co-growth: a frontier chunk is no longer refused because ANOTHER DNA dominates its centre (the CITY-02C chunk-centre
//      rule, which also refused chunks where no DNA is significant). Every eligible chunk of the growing city is evaluated
//      by the same validators; where both DNAs are present the existing per-position negotiation (PLAY-01E rules with the
//      CITY-02D policy snapshot) generates it. Nothing already committed is regenerated.
import { FoundingWorld } from '../city-02f/FoundingWorld.js';
import { StudioWorld } from '../city-02e/StudioWorld.js';
import { GenesisOriginWorld } from '../city-02d/GenesisOriginWorld.js';
import { influenceField, influenceAt, PROTOTYPE } from '../city-02d/influence.js';
import { SUPPORTED_DNA } from '../city-02b/GridWorld.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { GrowthTrace } from './growthTrace.js';

import { CO_GROWTH_VERSION, ORIGIN_POLICY, INFLUENCE_03A, GROWTH_POLICY } from './policy03a.js';
export { CO_GROWTH_VERSION, ORIGIN_POLICY, INFLUENCE_03A, GROWTH_POLICY };
const DNA_NAME = d => SUPPORTED_DNA[d] ?? d;
export const LEGACY_CLASSES = Object.freeze({ 'CITY-02F/founding-world/v1': FoundingWorld, 'CITY-02E/studio-world/v1': StudioWorld, 'CITY-02D/genesis-origin-world/v1': GenesisOriginWorld });

export class CoGrowthWorld extends FoundingWorld {
  constructor({ worldSeed = 6202 } = {}) {
    super({ worldSeed });
    const identity = { ...this.config, version: CO_GROWTH_VERSION, originPolicy: ORIGIN_POLICY, influence: INFLUENCE_03A, growthPolicy: GROWTH_POLICY, capacity: { ...this.config.capacity, maxOrigins: Object.keys(SUPPORTED_DNA).length } }; delete identity.configId;
    this.config = Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) }); this.trace = new GrowthTrace(this); this.refusals = new Map();
  }
  // ---------- A. unique DNA origins (one rule, used by placement, relocation, founding, replay and branching) ----------
  dnaSlots() { return Object.keys(SUPPORTED_DNA).map(dna => { const o = this.origins.find(x => x.dna === dna) ?? null; return { dna, name: DNA_NAME(dna), used: Boolean(o), originId: o?.id ?? null, founded: Boolean(o?.founded) }; }); }
  validateCell(args) {
    const r = super.validateCell(args); const dup = this.origins.find(o => o.dna === args.dna && o.id !== (args.excludeId ?? null));
    if (!dup) return r; return { ...r, ok: false, reasons: [`${DNA_NAME(args.dna)} is already used in this world by ${dup.id} (one origin per DNA, ${ORIGIN_POLICY.version}).`, ...r.reasons] };
  }
  plant(a) { const v = this.validateCell({ dna: a.dna, gx: a.gx, gy: a.gy }); if (!v.ok) return { accepted: false, reason: v.reasons[0], reasons: v.reasons }; return super.plant(a); }
  capacity() { return { ...super.capacity(), maxOrigins: Object.keys(SUPPORTED_DNA).length, slots: this.dnaSlots() }; }
  // ---------- C. the CITY-03A influence field replaces the CITY-02D one after every founding ----------
  field03a() { const sources = this.origins.filter(o => o.founded).map(o => ({ id: o.id, dna: o.dna, x: o.x, z: o.z })); return Object.freeze({ ...influenceField(sources, INFLUENCE_03A), version: INFLUENCE_03A.version }); }
  found(a) { const r = super.found(a); if (r.accepted && this.session) { this.session.field = this.field03a(); this.candidateCache.clear(); this.session.candidateIndex = null; this.session.contexts.clear(); } return r; }
  influence(x, z) { const sources = this.origins.filter(o => o.founded).map(o => ({ id: o.id, dna: o.dna, x: o.x, z: o.z })); const r = influenceAt(sources, x, z, INFLUENCE_03A); const perOrigin = sources.map(s => ({ id: s.id, dna: s.dna, absolute: +(1 - smooth(INFLUENCE_03A.coreM, INFLUENCE_03A.outerM, Math.hypot(x - s.x, z - s.z))).toFixed(4) })); return { ...r, perOrigin, confidence: +Math.min(1, r.strength).toFixed(4), version: INFLUENCE_03A.version }; }
  // ---------- D. co-growth candidates ----------
  candidates(city) {
    const s = this.session; if (!s?.field) return super.candidates(city);
    const field = s.field; s.field = Object.freeze({ ...field, at: (x, z) => ({ ...field.at(x, z), engineDNA: city }) }); // only the CITY-02C chunk-centre refusal reads engineDNA here
    let r; try { r = super.candidates(city); } finally { s.field = field; }
    const note = c => { const i = this.influence(c.gx * 1024, c.gy * 1024); const other = Object.entries(i.absolute).filter(([d, v]) => d !== city && v >= INFLUENCE_03A.minStrength); return { ...c, influence: { absolute: i.absolute, strength: i.strength, relative: i.relative }, ...(other.length ? { labels: [...c.labels, `Transition: ${other.map(([d, v]) => `${DNA_NAME(d)} ${v.toFixed(2)}`).join(', ')} beside ${DNA_NAME(city)} ${(i.absolute[city] ?? 0).toFixed(2)}: negotiated per position`] } : {}) }; };
    // B3. a chunk the growth validator refused is never the suggested (preferred) chunk while another eligible chunk exists,
    // and after two refusals with an unchanged neighbourhood it is withdrawn until a neighbouring chunk is committed. This
    // only orders suggestions; growth events and the World State are unaffected.
    const mem = c => this.refusals.get(`${city}|${c.gx},${c.gy}`) ?? null; const ns = c => this.neighbourKey(c.gx, c.gy);
    const listed = r.list.map(note).map(c => { const m = mem(c); return m ? { ...c, refusedBefore: { count: m.count, reason: m.reason }, labels: [...c.labels, `Refused ${m.count} time(s) by the growth validator: ${m.reason}`] } : c; });
    const withdrawn = listed.filter(c => c.refusedBefore && c.refusedBefore.count >= 2 && mem(c).neighbours === ns(c));
    const keep = listed.filter(c => !withdrawn.includes(c)); const fresh = keep.filter(c => !c.refusedBefore), tried = keep.filter(c => c.refusedBefore);
    const ordered = [...fresh, ...tried].map((c, i) => ({ ...c, rank: i + 1, preferred: i === 0, ...(i === 0 && c !== r.list.find(x => x.preferred) ? { why: c.refusedBefore ? 'Preferred: every other eligible chunk was refused before' : 'Preferred: the previously preferred chunk was refused by the growth validator; next-best eligible chunk' } : {}) }));
    return { ...r, list: ordered, rejected: [...r.rejected, ...withdrawn.map(c => ({ ...c, status: 'refused', preferred: false, reason: `refused twice by the growth validator (${c.refusedBefore.reason}); withdrawn until a neighbouring chunk is committed` }))], growthPolicy: GROWTH_POLICY.version };
  }
  neighbourKey(gx, gy) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => this.world?.chunkAt(gx + dx, gy + dz)?.chunkId ?? '-').join(','); }
  // ---------- B. traced transactions (and the refusal memory used for suggestions) ----------
  apply(action) {
    this.trace.install(); this.trace.begin(action); let r; try { r = super.apply(action); } finally { this.trace.end(r); this.trace.install(); }
    if (action.kind === 'grow' && r && !r.accepted && /growth validator/.test(r.reason ?? '')) { const k = `${action.city}|${action.gx},${action.gy}`; const m = this.refusals.get(k); this.refusals.set(k, { count: (m?.count ?? 0) + 1, reason: r.reason.replace('Candidate refused by the growth validator: ', '').slice(0, 160), neighbours: this.neighbourKey(action.gx, action.gy) }); }
    return r;
  }
  export() { return { ...super.export(), version: CO_GROWTH_VERSION }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new CoGrowthWorld({ worldSeed: saved.config.worldSeed }); if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs (not a CITY-03A world: open it with openWorld()).');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = CoGrowthWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: Math.round(performance.now() - t0) }; }
  branch() { const plan = new CoGrowthWorld({ worldSeed: this.config.worldSeed }); for (const o of this.origins) { const r = plan.apply({ kind: 'plant', dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }); if (!r.accepted) throw new Error(`Branch refused: ${r.reason}`); } return plan; }
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- A4. legacy worlds ----------
// Duplicate DNA origins in a saved world (by its recorded history).
export function duplicateOrigins(saved) { const seen = new Map(); const dup = []; for (const e of saved.history) if (e.kind === 'plant') { if (seen.has(e.dna)) dup.push({ index: e.index, dna: e.dna, gx: e.gx, gy: e.gy, firstIndex: seen.get(e.dna) }); else seen.set(e.dna, e.index); } return dup; }
// Open any saved world: a CITY-03A world replays under its policy; a legacy world replays under ITS recorded class and
// policy (hashes unchanged) and is returned guarded: new duplicate-origin actions are refused under CITY-03A.
export function openWorld(saved) {
  if (saved.version === CO_GROWTH_VERSION) return { policy: ORIGIN_POLICY.version, legacy: false, world: CoGrowthWorld.replay(saved), duplicates: [] };
  const Cls = LEGACY_CLASSES[saved.version]; if (!Cls) throw new Error(`Unknown world version ${saved.version}.`);
  const world = Cls.replay(saved); const raw = world.apply.bind(world);
  world.apply = a => (a.kind === 'plant' && world.origins.some(o => o.dna === a.dna) ? { accepted: false, reason: `${DNA_NAME(a.dna)} is already used in this legacy world: CITY-03A refuses new duplicate origins (${ORIGIN_POLICY.version}).`, stateHash: world.stateHash() } : raw(a));
  return { policy: `legacy (${saved.version}): duplicate origins kept as recorded; new duplicates refused`, legacy: true, world, duplicates: duplicateOrigins(saved) };
}
// Explicit conversion: a NEW CITY-03A branch that keeps one origin per DNA (the founded one, else the first planted) and
// re-applies the history of the kept origins and their cities. The legacy world and its hashes are untouched.
export function branchFromLegacy(saved) {
  const founded = new Set(saved.history.filter(e => e.kind === 'found').map(e => e.originId)); const ids = []; const byDNA = new Map();
  for (const e of saved.history) if (e.kind === 'plant') ids.push({ id: `origin-${ids.length + 1}`, dna: e.dna, index: e.index });
  for (const o of ids) { const k = byDNA.get(o.dna); if (!k || (!founded.has(k.id) && founded.has(o.id))) byDNA.set(o.dna, o); }
  const keep = new Set([...byDNA.values()].map(o => o.id)); const dropped = ids.filter(o => !keep.has(o.id));
  const w = new CoGrowthWorld({ worldSeed: saved.config.worldSeed }); const rename = new Map(); const log = [];
  for (const e of saved.history) {
    const { index, id, parentHash, resultHash, detail, ...a } = e; void id; void parentHash; void resultHash; void detail;
    if (a.kind === 'plant') { const o = ids.find(x => x.index === index); if (!keep.has(o.id)) { log.push({ index, skipped: `duplicate ${DNA_NAME(a.dna)} origin ${o.id}` }); continue; } }
    if ((a.kind === 'move' || a.kind === 'found') && !keep.has(a.originId)) { log.push({ index, skipped: `${a.kind} of dropped origin ${a.originId}` }); continue; }
    const act = a.originId ? { ...a, originId: rename.get(a.originId) ?? a.originId } : a;
    const r = w.apply(act); if (a.kind === 'plant' && r.accepted) rename.set(ids.find(x => x.index === index).id, r.originId);
    log.push({ index, kind: a.kind, accepted: r.accepted, reason: r.reason ?? null });
  }
  return { world: w, dropped, log };
}
