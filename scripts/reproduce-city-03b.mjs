// CITY-03B: reproduce the nine-event world (Seed 6202; Manhattan (-5, 2), Venice (-1, 0); both founded; five growth events
// alternating by preferred candidate) on the UNCHANGED CITY-03A world, and audit every uncommitted chunk between the two
// territories: adjacency, terrain state, facing road ports, the eligibility rule that rejects it, whether generation is
// attempted, and the outcome of a real attempt for frontier chunks (each on its own replay, so attempts do not interact).
//   .tools/node-v24.19.0-win-x64/node.exe scripts/reproduce-city-03b.mjs [world=03a|03b]
import { writeFile, mkdir } from 'node:fs/promises';
import { CoGrowthWorld } from '../experiments/city-03a/CoGrowthWorld.js';
const WHICH = process.argv[2] ?? '03a';
const Cls = WHICH === '03b' ? (await import('../experiments/city-03b/FrontierWorld.js')).FrontierWorld : CoGrowthWorld;
const M = 'manhattanGrid', V = 'veniceWaterNetwork'; const N = { manhattanGrid: 'M', veniceWaterNetwork: 'V' };
const out = { task: `CITY-03B frontier audit on the ${WHICH === '03b' ? 'CITY-03B (repaired)' : 'CITY-03A (unchanged)'} world`, events: [], chunks: [], candidates: {} };
const w = new Cls({ worldSeed: 6202 });
for (const a of [{ kind: 'plant', dna: M, gx: -5, gy: 2 }, { kind: 'plant', dna: V, gx: -1, gy: 0 }, { kind: 'found', originId: 'origin-1' }, { kind: 'found', originId: 'origin-2' }]) { const r = w.apply(a); out.events.push([a.kind, a.dna ?? a.originId, r.accepted, r.stateHash]); }
const SAME = WHICH === '03b' ? JSON.parse((await import('node:fs')).readFileSync('experiments/city-03b/evidence/nine-event-history-03a.json', 'utf8')).history.filter(h => h.kind === 'grow') : null; // the CITY-03B audit re-applies the SAME nine events
for (let i = 0; i < 5; i++) { const city = SAME ? SAME[i].city : i % 2 ? V : M; if (SAME) { const r = w.apply({ kind: 'grow', city, gx: SAME[i].gx, gy: SAME[i].gy }); out.events.push(['grow', city, SAME[i].gx, SAME[i].gy, r.accepted, r.stateHash, null, r.reason ?? null]); console.log('event', w.history.length, city[0], SAME[i].gx, SAME[i].gy, r.accepted); continue; } const c = w.candidates(city).list.find(x => x.preferred); if (!c) { out.events.push(['grow', city, 'no candidate']); continue; } const t = performance.now(); const r = w.apply({ kind: 'grow', city, gx: c.gx, gy: c.gy }); out.events.push(['grow', city, c.gx, c.gy, r.accepted, r.stateHash, Math.round(performance.now() - t), r.reason ?? null]); console.log('event', w.history.length, city[0], c.gx, c.gy, r.accepted, (r.reason ?? '').slice(0, 80)); }
const saved = w.export(); out.hash = saved.resultHash; out.history = saved.history.map(h => [h.index, h.kind, h.dna ?? h.city ?? h.originId, h.gx ?? '', h.gy ?? '', h.resultHash]);
const cells = w.committedCells(); const owner = new Map(cells.map(c => [`${c.gx},${c.gy}`, c.cityId]));
for (const city of [M, V]) { const c = w.candidates(city); out.candidates[city] = { frontier: c.frontier?.map(x => ({ gx: x.gx, gy: x.gy, state: x.state, reason: x.reason ?? null })), corridor: c.corridor ?? null, preferredLabel: c.preferredLabel ?? null, eligible: c.list.map(x => ({ gx: x.gx, gy: x.gy, state: x.state ?? 'eligible', preferred: x.preferred, progressM: x.progressM, why: x.why, target: c.target?.id ?? null })), blocked: c.rejected.map(x => ({ gx: x.gx, gy: x.gy, status: x.status, reason: x.reason })), target: c.target ? { id: c.target.id, point: c.target.point } : null }; }
// the region between the territories: bounding box of both cities, every uncommitted chunk
const xs = cells.map(c => c.gx), ys = cells.map(c => c.gy);
for (let gy = Math.min(...ys); gy <= Math.max(...ys); gy++) for (let gx = Math.min(...xs); gx <= Math.max(...xs); gx++) {
  if (owner.has(`${gx},${gy}`)) continue;
  const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => owner.get(`${gx + dx},${gy + dy}`)).filter(Boolean);
  const p = w.probe(gx, gy); const row = { chunk: [gx, gy], touches: [...new Set(touches)].map(d => N[d]), terrain: 'latent (continuous origin-first terrain, not committed)', probe: { water: +p.waterFraction.toFixed(3), buildable: +p.buildableFraction.toFixed(3), meanSlopeDeg: +p.meanLandSlope.toFixed(2), landform: p.landform }, perCity: {} };
  for (const city of [M, V]) {
    const e = out.candidates[city].eligible.find(x => x.gx === gx && x.gy === gy); const b = out.candidates[city].blocked.find(x => x.gx === gx && x.gy === gy);
    const ports = [[1, 0, 'minX', 'maxX'], [-1, 0, 'maxX', 'minX'], [0, 1, 'minZ', 'maxZ'], [0, -1, 'maxZ', 'minZ']].map(([dx, dy, , side]) => { const n = w.world.chunkAt(gx + dx, gy + dy); return n?.cityId === city ? (n.outputs.ports?.[side] ?? []).filter(q => q.type === 'road').length : 0; }).reduce((a, b2) => a + b2, 0);
    const fs03b = out.candidates[city].frontier?.find(x => x.gx === gx && x.gy === gy); row.perCity[N[city]] = fs03b ? { state: fs03b.state, reason: fs03b.reason ?? null, roadPortsFacing: ports, preferred: Boolean(e?.preferred) } : e ? { state: 'frontier candidate (eligible)', roadPortsFacing: ports, preferred: e.preferred } : b ? { state: b.status, rule: b.reason, roadPortsFacing: ports, generationAttempted: false, rejectedBefore: 'generation (latent-terrain probe)' } : { state: touches.includes(city) ? 'not listed' : 'not adjacent to this city (not a frontier chunk)', roadPortsFacing: ports };
  }
  out.chunks.push(row);
}
// real attempts for every eligible frontier chunk inside the region (each on its own replay)
const middle = new Set(out.chunks.map(r => r.chunk.join(',')));
for (const city of [M, V]) for (const e of out.candidates[city].eligible) {
  if (!middle.has(`${e.gx},${e.gy}`)) continue; const t0 = performance.now(); const f = Cls.replay(saved); const t = performance.now(); const r = f.apply({ kind: 'grow', city, gx: e.gx, gy: e.gy }); const tr = f.trace.events.at(-1);
  const row = out.chunks.find(x => x.chunk[0] === e.gx && x.chunk[1] === e.gy); row.perCity[N[city]].attempt = { accepted: r.accepted, outcome: !r.accepted ? 'refused' : r.event?.detail?.terrainOnly ? 'terrain only' : r.event?.detail?.genesis ? 'terrain genesis + urban' : 'urban', reason: r.reason ?? r.event?.detail?.reason ?? null, hash: r.stateHash, ms: Math.round(performance.now() - t), replayMs: Math.round(t - t0), stageFailed: tr?.stages.find(s => !s.ok)?.stage ?? null, generationRan: tr?.stages.some(s => s.stage.startsWith('chunk generation')) ?? false, policy: tr?.policy?.kind ?? null, rejectedAfterGeneration: !r.accepted && (tr?.stages.some(s => s.stage.startsWith('chunk generation')) ?? false) };
  console.log('attempt', city[0], e.gx, e.gy, r.accepted, r.event?.detail?.outcome ?? '', Math.round(performance.now() - t) + 'ms', (r.reason ?? '').slice(0, 100));
}
await mkdir('experiments/city-03b/evidence', { recursive: true });
await writeFile(`experiments/city-03b/evidence/frontier-audit-${WHICH}.json`, JSON.stringify(out, null, 2));
await writeFile(`experiments/city-03b/evidence/nine-event-history-${WHICH}.json`, JSON.stringify(saved, null, 2));
for (const r of out.chunks) console.log(JSON.stringify(r.chunk), 'touches', r.touches.join('') || '-', JSON.stringify(r.probe), 'M:', JSON.stringify(r.perCity.M).slice(0, 170), 'V:', JSON.stringify(r.perCity.V).slice(0, 170));
console.log('V candidates', out.candidates[V].eligible.length, 'blocked', out.candidates[V].blocked.length, JSON.stringify(out.candidates[V].eligible.map(e => [e.gx, e.gy, e.preferred, e.progressM, e.target])), 'hash', out.hash);
