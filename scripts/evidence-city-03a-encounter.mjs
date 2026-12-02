// CITY-03A Part B: encounter growth on the CITY-03A world (Seed 6202, Manhattan (-5, 2), Venice (-1, 0)) in three growth
// orders, with every event traced (growthTrace.js) and every refusal classified; refused candidates are tried again to
// show that a deterministic failure is not retried indefinitely and that other valid growth continues. Run:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03a-encounter.mjs [growsPerOrder]
import { writeFile, mkdir } from 'node:fs/promises';
import { CoGrowthWorld } from '../experiments/city-03a/CoGrowthWorld.js';

const N = Number(process.argv[2] ?? 10); const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const classOf = r => !r ? 'none' : r.accepted ? 'committed' : /uncaught|generator error|RangeError|TypeError/.test(r.reason ?? '') ? 'exception' : /network integrity|orphan|separates|not reachable/.test(r.reason ?? '') ? 'invalid topology (network validator)' : /not an eligible growth candidate/.test(r.reason ?? '') ? 'not a frontier candidate' : /terrain/.test(r.reason ?? '') ? 'terrain rule' : 'other refusal';
const out = { task: 'CITY-03A encounter growth (Node)', node: process.version, orders: {} };
const pick = { preferred: (w, city) => w.candidates(city).list.find(x => x.preferred),
  encounterFirst: (w, city) => [...w.candidates(city).list].sort((a, b) => { const o = c => Math.max(0, ...Object.entries(c.influence?.absolute ?? {}).filter(([d]) => d !== city).map(([, v]) => v)); return o(b) - o(a) || a.gx - b.gx || a.gy - b.gy; })[0] };
for (const [name, first, how] of [['alternate-manhattan-first', M, 'preferred'], ['alternate-venice-first', V, 'preferred'], ['encounter-first', M, 'encounterFirst']]) {
  const w = new CoGrowthWorld({ worldSeed: 6202 }); const ev = []; const t0 = performance.now();
  for (const a of [{ kind: 'plant', dna: M, gx: -5, gy: 2 }, { kind: 'plant', dna: V, gx: -1, gy: 0 }, { kind: 'found', originId: 'origin-1' }, { kind: 'found', originId: 'origin-2' }]) w.apply(a);
  const cities = first === M ? [M, V] : [V, M];
  for (let i = 0; i < N; i++) {
    const city = cities[i % 2]; const c = pick[how](w, city); if (!c) { ev.push({ i, city, outcome: 'no eligible candidate', blocked: w.candidates(city).rejected.map(x => [x.gx, x.gy, x.status]) }); continue; }
    const h0 = w.stateHash(); const t = performance.now(); let r; try { r = w.apply({ kind: 'grow', city, gx: c.gx, gy: c.gy }); } catch (e) { r = { accepted: false, reason: `uncaught: ${e.message}` }; }
    const tr = w.trace.events.at(-1); const rec = { i, city, chunk: [c.gx, c.gy], influence: c.influence?.absolute, outcome: classOf(r), reason: r.reason ?? null, ms: Math.round(performance.now() - t), unchanged: r.accepted ? null : w.stateHash() === h0, policy: tr?.policy ?? null, hybridRules: tr?.hybridRules ?? null, stages: tr?.stages.map(s => [s.stage.slice(0, 30), s.ms, s.ok]) };
    if (!r.accepted) { // try the same candidate again, then any other candidate of the same city
      const t2 = performance.now(); const again = w.apply({ kind: 'grow', city, gx: c.gx, gy: c.gy }); rec.retry = { outcome: classOf(again), reason: again.reason ?? null, ms: Math.round(performance.now() - t2), unchanged: w.stateHash() === h0 };
      const alt = w.candidates(city).list.find(x => x.gx !== c.gx || x.gy !== c.gy); if (alt) { const t3 = performance.now(); const ra = w.apply({ kind: 'grow', city, gx: alt.gx, gy: alt.gy }); rec.alternative = { chunk: [alt.gx, alt.gy], outcome: classOf(ra), reason: ra.reason ?? null, ms: Math.round(performance.now() - t3) }; }
    }
    ev.push(rec); console.log(name, i, city[0], JSON.stringify(rec.chunk), rec.outcome, rec.ms + 'ms', rec.policy?.kind ?? '', JSON.stringify(rec.hybridRules ?? {}).slice(0, 90), (rec.reason ?? '').slice(0, 100), rec.retry ? `retry:${rec.retry.outcome} ${rec.retry.ms}ms alt:${rec.alternative?.outcome}` : '');
  }
  const enc = w.encounterStatus()[0] ?? null;
  out.orders[name] = { events: ev, finalHash: w.stateHash(), history: w.history.length, cells: w.committedCells().map(c => [c.chunkId, c.cityId]), encounter: enc && { state: enc.state, flags: enc.flags, nearestRegionsM: enc.nearestRegionsM, negotiatedRegions: enc.negotiatedRegions }, totalMs: Math.round(performance.now() - t0), exceptions: ev.filter(e => e.outcome === 'exception').length, refusals: ev.filter(e => e.outcome !== 'committed' && e.outcome !== 'no eligible candidate').map(e => [e.city, e.chunk, e.outcome, e.reason]) };
  if (name === 'encounter-first') await writeFile('experiments/city-03a/evidence/encounter-history.json', JSON.stringify(w.export(), null, 2));
  console.log('==', name, JSON.stringify({ hash: out.orders[name].finalHash, encounter: out.orders[name].encounter?.state, exceptions: out.orders[name].exceptions, refusals: out.orders[name].refusals.length }));
}
await mkdir('experiments/city-03a/evidence', { recursive: true });
await writeFile('experiments/city-03a/evidence/encounter-evidence.json', JSON.stringify(out, null, 2));
