// CITY-03A Phase 0: reproduce the user's legacy world on the UNCHANGED CITY-02F world (FoundingWorld) and trace every
// growth event. Seed 6202; Manhattan (-5, 2); Venice (-1, 0); a second Venice (0, -3) (allowed by the legacy policy).
// Growth alternates between the two founded cities toward their encounter, using the preferred candidate, and records
// how every frontier chunk near the encounter is classified. Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/reproduce-city-03a.mjs [steps]
import { writeFile, mkdir } from 'node:fs/promises';
import { FoundingWorld } from '../experiments/city-02f/FoundingWorld.js';
import { GrowthTrace } from '../experiments/city-03a/growthTrace.js';

const STEPS = Number(process.argv[2] ?? 12); const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const out = { task: 'CITY-03A Phase 0 reproduction (legacy CITY-02F world)', node: process.version, events: [], candidates: [], summary: {} };
const w = new FoundingWorld({ worldSeed: 6202 }); const trace = new GrowthTrace(w);
const apply = a => { trace.install(); trace.begin(a); const t = performance.now(); let r; try { r = w.apply(a); } catch (e) { r = { accepted: false, reason: `uncaught: ${e.message}`, exception: e.stack }; } const ms = Math.round(performance.now() - t); const rec = trace.end(r); out.events.push({ n: out.events.length + 1, action: a, accepted: r.accepted, reason: r.reason ?? null, ms, hash: w.stateHash(), trace: rec }); console.log(out.events.length, a.kind, a.city ?? a.dna ?? a.originId, a.gx ?? '', a.gy ?? '', r.accepted, ms + 'ms', (r.reason ?? '').slice(0, 110)); return r; };
for (const a of [{ kind: 'plant', dna: M, gx: -5, gy: 2 }, { kind: 'plant', dna: V, gx: -1, gy: 0 }, { kind: 'plant', dna: V, gx: 0, gy: -3 }, { kind: 'found', originId: 'origin-1' }, { kind: 'found', originId: 'origin-2' }, { kind: 'found', originId: 'origin-3' }]) apply(a);
const classify = city => { const c = w.candidates(city); return { city, eligible: c.list.map(x => [x.gx, x.gy, x.preferred ? 'preferred' : '']), blocked: c.rejected.map(x => [x.gx, x.gy, x.status, (x.reason ?? '').slice(0, 120)]) }; };
for (let i = 0; i < STEPS; i++) {
  const city = i % 2 ? V : M; const cl = classify(city); out.candidates.push({ step: i, ...cl });
  const p = w.candidates(city).list.find(x => x.preferred); if (!p) { console.log(i, city, 'no eligible candidate', JSON.stringify(cl.blocked.slice(0, 6))); continue; }
  apply({ kind: 'grow', city, gx: p.gx, gy: p.gy });
}
out.final = { hash: w.stateHash(), cells: w.committedCells().map(c => [c.chunkId, c.cityId]), encounters: w.encounterStatus(), candidates: [classify(M), classify(V)] };
const grows = out.events.filter(e => e.action.kind === 'grow');
out.summary = { grows: grows.length, accepted: grows.filter(e => e.accepted).length, refused: grows.filter(e => !e.accepted).map(e => [e.action.city, e.action.gx, e.action.gy, e.reason]), slowest: grows.map(e => [e.action.city, e.action.gx, e.action.gy, e.ms]).sort((a, b) => b[3] - a[3]).slice(0, 5), blockedOtherDNA: out.final.candidates.map(c => [c.city, c.blocked.filter(b => b[2] === 'other-dna').length, c.blocked.filter(b => b[2] === 'refused').length, c.eligible.length]) };
await mkdir('experiments/city-03a/evidence', { recursive: true });
await writeFile('experiments/city-03a/evidence/phase0-reproduction.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-03a/evidence/phase0-history.json', JSON.stringify(w.export(), null, 2));
console.log(JSON.stringify(out.summary)); console.log(JSON.stringify(out.final.candidates)); console.log(JSON.stringify(out.final.encounters.map(e => [e.state, e.nearestRegionsM])));
