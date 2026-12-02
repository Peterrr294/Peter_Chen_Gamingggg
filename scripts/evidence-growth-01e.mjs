// GROWTH-01E evidence: G01D vs G01E equivalence, cold / warm seam performance and capacity accounting over the four
// GROWTH-01D worlds. Writes experiments/directional-growth/evidence/growth-01e-evidence.json.
//   node --max-old-space-size=8192 --expose-gc scripts/evidence-growth-01e.mjs
import { writeFileSync } from 'node:fs';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { SEAM_CACHE } from '../experiments/directional-growth/seamHealing.js';

const D = { east: { x: 2048, z: 0 }, south: { x: 0, z: 2048 }, north: { x: 0, z: -2048 }, diagonal: { x: 1446, z: 1450 } };
const runs = [{ seed: 6202, drags: ['east', 'south', 'north'] }, { seed: 6202, drags: ['diagonal'] }, { seed: 1009, drags: ['east', 'south', 'diagonal'] }, { seed: 4242, drags: ['east', 'south', 'diagonal'] }];
const out = { task: 'GROWTH-01E evidence', worlds: [], memory: [] };
const mem = label => { globalThis.gc?.(); const m = process.memoryUsage(); out.memory.push({ label, heapMB: Math.round(m.heapUsed / 1e6), cache: { plans: SEAM_CACHE.plan.size, gates: SEAM_CACHE.gate.size } }); };
const play = (seed, drags, geometryPolicy) => {
  const s = new GrowthSession({ worldSeed: seed, networkPolicy: 'g01b', geometryPolicy }); const o = [...s.world.chunks.values()][0]; const c = { x: o.worldCoordinate.gx * 1024, z: o.worldCoordinate.gy * 1024 };
  const events = drags.map(n => { const t0 = Date.now(); const e = s.apply({ from: c, to: { x: c.x + D[n].x, z: c.z + D[n].z } }); return { drag: n, ms: Date.now() - t0, seams: (e.result.seams ?? []).map(x => ({ edge: x.edge, status: x.status, reason: x.reason ?? null, ms: x.ms, cached: x.cached ?? false, profile: x.profile ?? null, metrics: x.metrics ?? null })) }; });
  return { s, events, hash: s.stateHash(), seams: [...s.seams.values()].map(x => [x.seamId, x.signature]).sort() };
};
mem('start');
for (const r of runs) {
  SEAM_CACHE.plan.clear(); SEAM_CACHE.gate.clear();
  const d = play(r.seed, r.drags, 'g01d'); const dHash = d.hash; const dSeams = d.seams; const dEv = d.events; d.s = null;
  SEAM_CACHE.plan.clear(); SEAM_CACHE.gate.clear();
  const cold = play(r.seed, r.drags, 'g01e'); const cHash = cold.hash; const cSeams = cold.seams; const cEv = cold.events; cold.s = null;
  const warm = play(r.seed, r.drags, 'g01e'); const wHash = warm.hash; const wEv = warm.events; warm.s = null;
  const seamMs = evs => evs.flatMap(e => e.seams).reduce((t, x) => t + (x.ms ?? 0), 0);
  const statuses = evs => evs.flatMap(e => e.seams.map(x => [x.edge, x.status, x.reason])); const outcome = evs => evs.flatMap(e => e.seams.map(x => [x.edge, x.status]));
  const capacity = cEv.flatMap(e => e.seams.filter(x => x.metrics).map(x => ({ edge: x.edge, parcelAreaM2: [x.metrics.buildableAreaBeforeM2, x.metrics.buildableAreaAfterM2], parcels: [x.metrics.parcelsBefore, x.metrics.parcelsAfter], buildings: [x.metrics.buildingsBefore, x.metrics.buildingsAfter], floorAreaM2: [x.metrics.floorAreaBeforeM2, x.metrics.floorAreaAfterM2], reserveStripAreaBeforeM2: x.metrics.reserveAreaBeforeM2 })));
  const w = { seed: r.seed, drags: r.drags, hash: { g01d: dHash, g01eCold: cHash, g01eWarm: wHash }, equivalent: dHash === cHash && cHash === wHash && JSON.stringify(dSeams) === JSON.stringify(cSeams), sameStatuses: JSON.stringify(outcome(dEv)) === JSON.stringify(outcome(cEv)), reasonsG01D: statuses(dEv).filter(x => x[2]), seamMs: { g01d: seamMs(dEv), g01eCold: seamMs(cEv), g01eWarm: seamMs(wEv) }, eventMs: { g01d: dEv.map(e => e.ms), g01eCold: cEv.map(e => e.ms), g01eWarm: wEv.map(e => e.ms) }, seamsCold: cEv.flatMap(e => e.seams.map(x => ({ edge: x.edge, status: x.status, ms: x.ms, profile: x.profile }))), seamsG01D: dEv.flatMap(e => e.seams.map(x => ({ edge: x.edge, ms: x.ms }))), warmHits: wEv.flatMap(e => e.seams).filter(x => x.cached).length, warmSeams: wEv.flatMap(e => e.seams).length, statuses: statuses(cEv), capacity };
  out.worlds.push(w); mem(`after seed ${r.seed} ${r.drags}`);
  console.log(`seed ${r.seed} [${r.drags}] equivalent=${w.equivalent} statuses=${w.sameStatuses} seamMs d=${w.seamMs.g01d} eCold=${w.seamMs.g01eCold} eWarm=${w.seamMs.g01eWarm} warmHits ${w.warmHits}/${w.warmSeams} hash ${cHash}`);
}
console.log(JSON.stringify(out.memory));
writeFileSync('experiments/directional-growth/evidence/growth-01e-evidence.json', JSON.stringify(out, null, 1));
