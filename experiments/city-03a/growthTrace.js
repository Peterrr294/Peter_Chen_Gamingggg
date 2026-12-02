// CITY-03A growth-pipeline tracer (diagnostics only; never part of the World State). It wraps INSTANCE methods of one
// world's session, so shared modules are not edited. Each world event gets one record with the stages it ran:
//   candidate selection -> DNA influence sampling -> growth context -> chunk generation (terrain / network / urban timings
//   reported by WorldContext) -> hybrid negotiation -> growth-front build -> network validation -> morphology ->
//   seam reconciliation -> transaction (commit or rollback).
// Records keep: event index, action, chunk, founded origin ids, the DNA policy snapshot of the generated chunk, timings,
// and the exception with its stack. Only the last 60 events are kept; nothing is logged to the console.
export const TRACE_VERSION = 'CITY-03A/growth-trace/v1';

export class GrowthTrace {
  constructor(world) { this.world = world; this.events = []; this.current = null; this.installed = new WeakSet(); }
  begin(action) { const w = this.world; this.current = { index: w.history.length + 1, action: { ...action }, origins: w.origins.filter(o => o.founded).map(o => o.id), worldHash: w.stateHash(), stages: [], t0: performance.now() }; return this.current; }
  end(result) {
    const e = this.current; if (!e) return null; this.current = null;
    e.ms = Math.round(performance.now() - e.t0); delete e.t0; e.accepted = Boolean(result?.accepted); e.reason = result?.reason ?? null; e.unchanged = !e.accepted ? this.world.stateHash() === e.worldHash : null;
    const chunk = e.action.kind === 'grow' ? this.world.world?.chunks.get(`c_${e.action.gx}_${e.action.gy}`) : null;
    if (chunk && e.accepted) { const gc = chunk.generationParameters?.growthContext ?? {}; e.policy = gc.hybrid ? { kind: 'hybrid', version: gc.hybrid.version, primary: gc.hybrid.primary, secondary: gc.hybrid.secondary, parentSide: gc.hybrid.parentSide, influence: gc.hybrid.influence, params: gc.hybrid.params } : { kind: 'single', engineDNA: gc.localDNA?.engineDNA ?? chunk.cityId, absolute: gc.localDNA?.absolute ?? null }; e.generationMs = chunk.outputs?.ms ?? null; e.hybridRules = chunk.outputs?.hybrid?.rules ?? null; }
    this.events.push(e); if (this.events.length > 60) this.events.shift(); return e;
  }
  stage(name, fn, detail = null, resultOf = null) {
    const rec = { stage: name, ms: 0, ok: true, ...(detail ? { detail } : {}) }; const t0 = performance.now();
    try { const v = fn(); if (resultOf) rec.result = resultOf(v); return v; } catch (error) { rec.ok = false; rec.error = { name: error.name, message: error.message, stack: String(error.stack ?? '').split('\n').slice(0, 8).join('\n') }; throw error; }
    finally { rec.ms = +(performance.now() - t0).toFixed(1); this.current?.stages.push(rec); }
  }
  wrap(obj, method, name, detailOf = null, resultOf = null) {
    if (!obj || typeof obj[method] !== 'function') return false; const key = `__trace_${method}`; if (obj[key]) return false;
    const orig = obj[method]; const self = this; Object.defineProperty(obj, key, { value: orig });
    obj[method] = function (...a) { if (!self.current) return orig.apply(this, a); return self.stage(name, () => orig.apply(this, a), detailOf ? detailOf(a) : null, resultOf); };
    return true;
  }
  // (re)install on the current session objects; idempotent
  install() {
    const W = this.world; const s = W.session; if (!s) return;
    const g = s.growth; const ad = g.ex.growth.adapter;
    this.wrap(s, 'policyFor', 'DNA influence sampling', a => ({ chunk: [a[0]?.gx, a[0]?.gy], city: a[0]?.cityId }));
    this.wrap(g.world, 'addGrowthChunk', 'growth context', a => ({ chunk: [a[0]?.gx, a[0]?.gy], city: a[0]?.cityId }));
    this.wrap(g.world, 'generateChunk', 'chunk generation (terrain, network, blocks, parcels, buildings)', a => ({ chunkId: a[0] }));
    this.wrap(s, 'hybridize', 'hybrid negotiation (network, blocks, parcels, buildings)');
    if (ad) { this.wrap(ad.morph, 'buildFront', 'growth-front build'); this.wrap(ad, 'validate', 'network connectivity validation'); }
    this.wrap(g, 'morphRegion', 'morphology refinement'); this.wrap(g, 'healSeams', 'seam reconciliation', null, r => (r ?? []).map(x => ({ edge: x.edge, status: x.status, class: seamClass(x), reason: x.reason ?? null })));
  }
}

// D5: every seam outcome is one of these explicit classes (never a silent bypass of the reproduction gate).
export function seamClass(x) {
  if (x.status === 'healed') return 'compatible fragments healed';
  if (x.status === 'none') return 'nothing to heal (no block crosses the edge)';
  const r = x.reason ?? '';
  if (/different cities/.test(r)) return 'genuine urban boundary (different cities)';
  if (/different DNA/.test(r)) return 'base-DNA boundary (blending not implemented)';
  if (/reproduction gate/.test(r)) return 'unsupported mixed topology (hybrid rule not reproducible by the public seam generators)';
  if (/validation/.test(r)) return 'invalid fragments (validation)';
  if (/intensified/.test(r)) return 'protected intensified buildings';
  if (/height centres/.test(r)) return 'different building height centres';
  return 'other refusal';
}
