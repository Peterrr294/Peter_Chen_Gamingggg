// CITY-02E world (pure; Node + worker). Extends the CITY-02D GenesisOriginWorld (unchanged) with:
//   - a versioned finite study world (16 x 16 growth chunks = 16.384 km square); unloaded chunks stay unknown;
//   - explicit validation contracts (PLACE_ORIGIN, MOVE_UNFOUNDED_ORIGIN, FOUND_ORIGIN, GROW_CITY, ENCOUNTER);
//   - encounter states that never equate proximity with fusion;
//   - generator diagnostics: the full exception (stack, chunk, stage, world hash, policy snapshot) of any failed growth is
//     kept for developers; it is not part of the world state and a failed event never changes the committed world.
import { GenesisOriginWorld } from '../city-02d/GenesisOriginWorld.js';
import { SUPPORTED_DNA } from '../city-02b/GridWorld.js';
import { RULES } from '../city-02c/placementRules.js';
import { fnv } from '../directional-growth/growthIntent.js';

export const STUDY_WORLD = Object.freeze({ version: 'CITY-02E/study-world/v1', gx0: -10, gx1: 5, gy0: -8, gy1: 7, chunkM: 1024 }); // 16 x 16 chunks
export const CAPACITY = Object.freeze({ maxOrigins: RULES.maxOrigins, supportedDNA: Object.keys(SUPPORTED_DNA).length, designCapacityOrigins: 8, designCapacityNote: 'eight origins is a design investigation only; at most one founded city per DNA is supported' });
export const ENCOUNTER_STATES = Object.freeze(['APART', 'APPROACHING', 'ADJACENT', 'NETWORK_CONNECTED', 'MORPHOLOGICALLY_NEGOTIATED', 'FUSED']);
const STAGES = [['terrain', /TerrainGenerator|terrainOf|terrain\.js/], ['network', /NetworkGenerator|NetworkGraph|TunnelPlanner|negotiateNetwork/], ['blocks', /BlockGenerator|BlockRefinement/], ['parcels', /ParcelGenerator/], ['buildings', /BuildingGenerator/], ['vertical', /RoadRampPlanner/], ['hybrid', /HybridDNA|InfluenceSession/], ['growth', /MorphologicalGrowth|RoadGrowthFrontAdapter/]];
// stage = the topmost stack frame that belongs to a known pipeline module (not any frame anywhere in the stack)
const stageOf = stack => { for (const line of String(stack ?? '').split(/\r?\n/).slice(1)) for (const [k, re] of STAGES) if (re.test(line)) return k; return 'unknown'; };
export const GENERATOR_RETRY_LIMIT = 2; // attempts of one chunk per territory before a generator exception withdraws it

export class StudioWorld extends GenesisOriginWorld {
  constructor({ worldSeed = 6202 } = {}) {
    super({ worldSeed });
    const e = { gx0: STUDY_WORLD.gx0 - 1, gx1: STUDY_WORLD.gx1 + 1, gy0: STUDY_WORLD.gy0 - 1, gy1: STUDY_WORLD.gy1 + 1 }; // validateCell keeps origins strictly inside
    const identity = { ...this.config, configId: undefined, version: 'CITY-02E/studio-world/v1', studyWorld: STUDY_WORLD, extent: e, capacity: CAPACITY }; delete identity.configId;
    this.config = Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) }); this.diagnostics = []; this.lastFailure = null; this.generatorFailures = new Map();
  }
  // ---------- diagnostics (instance-scoped; the shared adapter keeps only the message) ----------
  hookDiagnostics() {
    const m = this.session?.growth.ex.growth.adapter?.morph; if (!m || m.__studioHook) return;
    const orig = m.buildFront.bind(m); const self = this;
    m.buildFront = function (...a) { try { if (self.injectFault) { self.injectFault = false; throw new RangeError('Invalid array length (injected test fault)'); } return orig(...a); } catch (e) { self.recordDiagnostic({ kind: 'generator-exception', message: e.message, name: e.name, stack: e.stack, front: a[0]?.growthFrontId ?? null, target: a[0]?.targetCoordinate ?? null }); throw e; } };
    m.__studioHook = true;
  }
  recordDiagnostic(d) { const entry = { ...d, stage: stageOf(d.stack), worldHash: this.stateHash(), events: this.history.length, policy: { network: this.config.policies?.network, geometry: this.config.policies?.geometry, terrain: this.config.terrain, influence: this.config.influence?.version }, at: this.diagnostics.length + 1 }; this.diagnostics.push(entry); if (this.diagnostics.length > 20) this.diagnostics.shift(); return entry; }
  // Developer test hook: the next generator call throws once, on the real growth path (used to verify atomic recovery).
  armTestFault() { this.injectFault = true; return { armed: true }; }
  found(a) { const r = super.found(a); this.hookDiagnostics(); return r; }
  // A generator exception is not a validator verdict: the chunk stays a candidate for one manual retry; a second exception
  // on the same chunk and territory withdraws it (CITY-02C refusal memory), so nothing can be retried indefinitely.
  grow(a) {
    const before = this.stateHash(); const tkey = this.world ? this.territoryKey(a.city) : null; const nDiag = this.diagnostics.length; const r = super.grow(a);
    if (!r.accepted) {
      let attempts = null, retryable = false;
      if (/generator error/.test(r.reason ?? '') && tkey) {
        const cell = `${a.gx},${a.gy}`; const k = `${tkey}|${cell}`; attempts = (this.generatorFailures.get(k) ?? 0) + 1; this.generatorFailures.set(k, attempts); retryable = attempts < GENERATOR_RETRY_LIMIT;
        if (retryable) { this.refusedByTerritory.get(tkey)?.delete(cell); this.refusedGrow.get(before)?.delete(cell); this.candidateCache.clear(); }
      }
      this.lastFailure = { action: a, reason: r.reason, worldHash: before, unchanged: this.stateHash() === before, generatorException: attempts !== null, attempts, retryable, retryLimit: GENERATOR_RETRY_LIMIT, diagnostic: this.diagnostics.length > nDiag ? this.diagnostics.at(-1) : null };
    }
    return r;
  }
  // ---------- validation contracts (one per action; the 5 x 5 exclusion belongs to placement only) ----------
  validate(mode, args) {
    const o = args.originId ? this.origins.find(x => x.id === args.originId) : null;
    if (mode === 'PLACE_ORIGIN') return { mode, ...this.validateCell({ dna: args.dna, gx: args.gx, gy: args.gy }) };
    if (mode === 'MOVE_UNFOUNDED_ORIGIN') { if (!o) return { mode, ok: false, reasons: ['Unknown origin.'] }; if (o.founded) return { mode, ok: false, reasons: [`${o.id} is founded: use Branch plan to re-plan it.`] }; return { mode, ...this.validateCell({ dna: o.dna, gx: args.gx, gy: args.gy, excludeId: o.id }) }; }
    if (mode === 'FOUND_ORIGIN') { if (!o) return { mode, ok: false, reasons: ['Unknown origin.'] }; if (o.founded) return { mode, ok: false, reasons: ['Already founded.'] }; if (this.origins.some(x => x.founded && x.dna === o.dna)) return { mode, ok: false, reasons: [`A second ${SUPPORTED_DNA[o.dna]} city cannot be founded (one city per DNA).`] }; return { mode, ok: true, reasons: [], note: 'terrain is created and validated by the founding event itself' }; }
    if (mode === 'GROW_CITY') { if (!this.world?.cities.has(args.city)) return { mode, ok: false, reasons: ['No founded city with this DNA.'] }; const c = this.candidates(args.city); const hit = c.list.find(x => x.gx === args.gx && x.gy === args.gy); const blocked = c.rejected.find(x => x.gx === args.gx && x.gy === args.gy); return { mode, ok: Boolean(hit), reasons: hit ? [] : [blocked ? `Blocked: ${blocked.reason}` : 'Not a frontier chunk of this city.'], placementExclusionApplied: false }; }
    if (mode === 'ENCOUNTER') return { mode, ok: true, pairs: this.encounterStatus() };
    throw new Error(`Unknown validation mode ${mode}`);
  }
  // ---------- encounter states (proximity is never fusion) ----------
  encounterStatus() {
    const founded = this.origins.filter(o => o.founded); if (founded.length < 2) return [];
    const enc = this.encounters(); const cells = this.committedCells(); const out = [];
    for (let i = 0; i < founded.length; i++) for (let j = i + 1; j < founded.length; j++) {
      const A = founded[i].dna, B = founded[j].dna; const e = enc.find(x => x.pair.includes(A) && x.pair.includes(B));
      const a = cells.filter(c => c.cityId === A), b = cells.filter(c => c.cityId === B); const d = Math.min(...a.flatMap(p => b.map(q => Math.hypot(p.gx - q.gx, p.gy - q.gy) * 1024)));
      const negotiated = [...this.world.chunks.values()].filter(c => c.outputs?.hybrid && [A, B].includes(c.outputs.hybrid.primary) && [A, B].includes(c.outputs.hybrid.secondary) && ((c.outputs.hybrid.rules['adopt-street'] ?? 0) + (c.outputs.hybrid.rules['lane-subdivision'] ?? 0) + (c.outputs.hybrid.rules['adopt-canal'] ?? 0)) > 0).map(c => c.chunkId);
      const flags = { approaching: d <= 2048, adjacent: Boolean(e?.adjacent), networkConnected: Boolean(e?.verifiedRoad), morphologicallyNegotiated: negotiated.length > 0, fused: false };
      const state = flags.fused ? 'FUSED' : flags.morphologicallyNegotiated && flags.adjacent ? 'MORPHOLOGICALLY_NEGOTIATED' : flags.networkConnected ? 'NETWORK_CONNECTED' : flags.adjacent ? 'ADJACENT' : flags.approaching ? 'APPROACHING' : 'APART';
      out.push({ pair: [A, B], state, flags, nearestRegionsM: Math.round(d), negotiatedRegions: negotiated, fusedBlocker: 'FUSED requires a verified road join, negotiated morphology on both sides and a mixed-DNA seam rule; the seam rule is not implemented (see CITY-02D residual)' });
    }
    return out;
  }
  capacity() { const e = STUDY_WORLD; const total = (e.gx1 - e.gx0 + 1) * (e.gy1 - e.gy0 + 1); return { world: { chunksX: e.gx1 - e.gx0 + 1, chunksY: e.gy1 - e.gy0 + 1, km: +((e.gx1 - e.gx0 + 1) * 1.024).toFixed(3) }, generated: this.committedCells().length, total, origins: this.origins.length, maxOrigins: CAPACITY.maxOrigins, supportedDNA: CAPACITY.supportedDNA, designCapacityOrigins: CAPACITY.designCapacityOrigins }; }
  export() { return { ...super.export(), version: 'CITY-02E/studio-world/v1' }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new StudioWorld({ worldSeed: saved.config.worldSeed }); if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs.');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = StudioWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: Math.round(performance.now() - t0) }; }
  branch() { const plan = new StudioWorld({ worldSeed: this.config.worldSeed }); for (const o of this.origins) plan.apply({ kind: 'plant', dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }); return plan; }
}
