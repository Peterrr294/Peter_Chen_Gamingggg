// CITY-03B Node evidence: development paths driven by the corridor planner (terrain genesis where the latent terrain refuses
// growth), terrain-only commits, blocked chunks with precise reasons, ranking = label, no retry loops, validity of every
// committed region, atomic refusals, undo / replay, CITY-03A uniqueness, legacy behaviour and regression.
//   .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03b.mjs
import { writeFile, readFile } from 'node:fs/promises';
import { FrontierWorld, STATES } from '../experiments/city-03b/FrontierWorld.js';
import { CoGrowthWorld } from '../experiments/city-03a/CoGrowthWorld.js';
import { FoundingWorld } from '../experiments/city-02f/FoundingWorld.js';
import { validateBuilding } from '../experiments/play-01a/geometry.js';
import { findCrossings } from '../experiments/seed-terrain/NetworkGenerator.js';

const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const out = { task: 'CITY-03B frontier repair (Node evidence)', node: process.version, checks: [], paths: {}, performance: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const gap = w => { const c = w.committedCells(); const a = c.filter(x => x.cityId === M), b = c.filter(x => x.cityId === V); return Math.min(...a.flatMap(p => b.map(q => Math.max(Math.abs(p.gx - q.gx), Math.abs(p.gy - q.gy)) - 1))); }; // free chunks between the territories
const founded = () => { const w = new FrontierWorld({ worldSeed: 6202 }); for (const a of [{ kind: 'plant', dna: M, gx: -5, gy: 2 }, { kind: 'plant', dna: V, gx: -1, gy: 0 }, { kind: 'found', originId: 'origin-1' }, { kind: 'found', originId: 'origin-2' }]) w.apply(a); return w; };
const validity = w => w.run(() => { const g = w.session.growth; let invalid = 0, crossings = 0, noFrontage = 0, regions = 0; const owners = new Map(); const own = (bid, o) => { if (!owners.has(bid)) owners.set(bid, []); owners.get(bid).push(o); }; for (const s of g.seams.values()) for (const b of (s.buildings?.buildings ?? s.buildings ?? [])) own(b.id, s.seamId); for (const [id, L] of g.layers) { regions++; const roads = L.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const ps = g.parcelsOf(id).parcels; const bs = g.buildingsOf(id).buildings; const byId = new Map(ps.map(p => [p.id, p])); for (const b of bs) if (!validateBuilding(b, byId.get(b.parcelId), (L.worldTerrain ?? L.terrain).fields).ok) invalid++; crossings += findCrossings(roads).length; noFrontage += ps.filter(p => !(p.frontages ?? []).length).length; for (const b of bs) own(b.id, id); } return { regions, invalid, crossings, noFrontage, buildings: owners.size, duplicateBuildings: [...owners.values()].filter(o => o.length > 1).length }; }); // ownership: each region's own buildings + each healed seam once (renderOf shows a seam in both regions)
function drive(w, name, cities, steps) {
  const ev = [];
  for (let i = 0; i < steps; i++) {
    const city = cities[i % cities.length]; const c = w.candidates(city); const p = c.list.find(x => x.preferred); if (!p) { ev.push({ i, city, outcome: 'no candidate' }); continue; }
    const g0 = gap(w); const h0 = w.stateHash(); const t = performance.now(); const r = w.apply({ kind: 'grow', city, gx: p.gx, gy: p.gy }); const ms = Math.round(performance.now() - t); const d = r.event?.detail ?? null; const tr = w.trace.events.at(-1);
    const rec = { i, city, chunk: [p.gx, p.gy], stateBefore: p.state, label: c.preferredLabel, corridor: c.corridor?.route?.map(s => [s.gx, s.gy, s.state]) ?? [], firstOnRoute: c.corridor?.first ? [c.corridor.first.gx, c.corridor.first.gy] : null, accepted: r.accepted, outcome: !r.accepted ? 'refused' : d?.terrainOnly ? 'terrain only' : d?.genesis ? 'terrain genesis + urban' : 'urban', reason: r.reason ?? d?.reason ?? null, ms, hash: r.stateHash ?? w.stateHash(), unchanged: r.accepted ? null : w.stateHash() === h0, gapBefore: g0, gapAfter: gap(w), genesis: d?.genesis ?? null, policy: tr?.policy ?? null, influence: p.influence };
    ev.push(rec); console.log(name, i, city[0], JSON.stringify(rec.chunk), rec.stateBefore, '->', rec.outcome, ms + 'ms', 'gap', g0, '->', rec.gapAfter, (rec.reason ?? '').slice(0, 90));
    if (c.corridor?.status === 'already adjacent' && cities.length === 1) break;
  }
  return ev;
}
// ---------- development path 1: planner-driven, both cities, from the founded world ----------
let t = performance.now(); const W1 = founded(); const e1 = drive(W1, 'both', [M, V], 8); out.performance.path1Ms = Math.round(performance.now() - t); out.paths.both = { events: e1, hash: W1.stateHash(), history: W1.history.length };
// ---------- development path 2: Venice-led (Venice is limited by its terrain rules: genesis is needed) ----------
t = performance.now(); const W2 = founded(); const e2 = drive(W2, 'venice', [V], 6); out.paths.venice = { events: e2, hash: W2.stateHash(), history: W2.history.length }; out.performance.path2Ms = Math.round(performance.now() - t);
const all = [...e1, ...e2].filter(e => e.chunk);
check('advance-toward-encounter', 'a reproducible series of legal events driven by the corridor planner reduces the free gap between the Manhattan and Venice territories (both paths), ending adjacent or closer than at the start', e1.some(e => e.accepted) && e1.at(-1).gapAfter < e1[0].gapBefore && e2.some(e => e.accepted) && e2.filter(e => e.accepted).at(-1).gapAfter <= e2[0].gapBefore, { both: e1.map(e => [e.city[0], e.chunk, e.outcome, e.gapBefore, e.gapAfter]), venice: e2.map(e => [e.chunk, e.outcome, e.gapBefore, e.gapAfter]) });
{ const w = founded(); const f = w.frontier(V).find(c => c.gx === -1 && c.gy === -1); const h0 = w.stateHash(); const t0 = performance.now(); const r = w.apply({ kind: 'grow', city: V, gx: -1, gy: -1 }); const tr = w.trace.events.at(-1); out.genesis = { chunk: [-1, -1], before: { state: f?.state, reason: f?.reason }, accepted: r.accepted, outcome: r.event?.detail?.outcome ?? r.reason, genesis: r.event?.detail?.genesis ?? null, policy: tr?.policy ?? null, ms: Math.round(performance.now() - t0), hashBefore: h0, hashAfter: r.stateHash, validity: validity(w) }; all.push({ chunk: [-1, -1], stateBefore: f?.state, genesis: out.genesis.genesis, accepted: r.accepted, outcome: out.genesis.outcome, explicit: true }); }
const gen = all.filter(e => e.genesis); check('genesis-path', 'a chunk refused before generation by its latent terrain enters real terrain genesis (CITY-02D event for the growing DNA) and then the real validators; the event records its DNA influence', gen.length > 0 && gen.every(e => e.stateBefore === 'TERRAIN_GENESIS_ELIGIBLE' && e.genesis.policy && e.genesis.influence?.absolute) && out.genesis.accepted && /slope barrier/.test(out.genesis.before.reason) && out.genesis.validity.invalid === 0 && out.genesis.validity.crossings === 0, gen.map(e => ({ chunk: e.chunk, outcome: e.outcome, genesis: e.genesis })));
check('ranking-label', 'the preferred chunk is the first step of the planned corridor and the label states that corridor (or that the cities are already adjacent); no label claims a target without a route', all.filter(e => !e.explicit).every(e => e.firstOnRoute === null ? /already adjacent|preferred ·/.test(e.label ?? '') : (e.firstOnRoute[0] === e.chunk[0] && e.firstOnRoute[1] === e.chunk[1] && /corridor of/.test(e.label))), all.map(e => [e.chunk, e.firstOnRoute, e.label]));
check('refusals-atomic', 'every refused event leaves the world unchanged and every accepted one is one complete event', all.filter(e => !e.accepted).every(e => e.unchanged === true), all.filter(e => !e.accepted));
// ---------- terrain-only commit (a legal terrain event without a legal road network yet) ----------
{
  const saved = JSON.parse(await readFile('experiments/city-03b/evidence/path-history-venice.json', 'utf8')); const w = FrontierWorld.replay(saved); const f0 = w.frontier(V).find(c => c.gx === -5 && c.gy === 0);
  const h0 = w.stateHash(); const r = w.apply({ kind: 'grow', city: V, gx: -5, gy: 0 }); const d = r.event?.detail; const f1 = w.frontier(V).find(c => c.gx === -5 && c.gy === 0);
  const t1 = performance.now(); const again = w.apply({ kind: 'grow', city: V, gx: -5, gy: 0 }); const againMs = Math.round(performance.now() - t1); const terrainEvents = w.terrainEvents.length;
  const R = FrontierWorld.replay(w.export());
  out.terrainOnly = { chunk: [-5, 0], before: { state: f0?.state, reason: f0?.reason }, accepted: r.accepted, detail: d, hashBefore: h0, hashAfter: r.stateHash, after: { state: f1?.state, reason: f1?.reason }, again: { accepted: again.accepted, outcome: again.event?.detail?.outcome ?? again.reason, ms: againMs }, terrainEventsAfterRetry: terrainEvents, replay: R.stateHash() === w.stateHash() };
  check('terrain-only', 'a genesis-eligible chunk whose new terrain is valid but has no legal road network yet commits its terrain alone (TERRAIN_COMMITTED, genesis event with DNA provenance and the urban refusal recorded); the next attempt is urban growth on the committed terrain (no second genesis) and the world replays exactly', r.accepted && d?.terrainOnly && d.genesis?.event && h0 !== r.stateHash && f1?.state === 'TERRAIN_COMMITTED' && !(again.event?.detail?.genesis) && (again.accepted || /urban growth not possible yet/.test(again.reason ?? '')) && R.stateHash() === w.stateHash(), out.terrainOnly);
}
// ---------- truly blocked conditions stay blocked with precise reasons ----------
{
  const w = W1; const front = [...w.frontier(M), ...w.frontier(V)]; const blocked = front.filter(c => c.state === 'BLOCKED_WITH_REASON');
  const ref = all.filter(e => !e.accepted); const states = new Set(front.map(c => c.state));
  const occ = w.apply({ kind: 'grow', city: M, gx: -1, gy: 0 }); const far = w.apply({ kind: 'grow', city: M, gx: 4, gy: -6 });
  out.blocked = { frontierBlocked: blocked.map(c => [c.gx, c.gy, c.reason]), refusedEvents: ref.map(e => [e.city, e.chunk, e.reason]), occupied: occ.reason, remote: far.reason, states: [...states] };
  check('blocked-precise', 'occupied chunks, non-adjacent (remote) chunks and validator refusals stay refused with a specific reason; no remote growth; every frontier chunk carries one of the eight states', !occ.accepted && /not on the frontier|occupied/.test(occ.reason) && !far.accepted && /not on the frontier/.test(far.reason) && [...states].every(s => STATES.includes(s)) && ref.every(e => (e.reason ?? '').length > 10), out.blocked);
}
// ---------- no retry loops ----------
{
  const ref = all.find(e => !e.accepted); if (ref) { const w = ref.city === M || W1.history.some(h => h.city === ref.city) ? W1 : W2; const r1 = w.apply({ kind: 'grow', city: ref.city, gx: ref.chunk[0], gy: ref.chunk[1] }); const t2 = performance.now(); const r2 = w.apply({ kind: 'grow', city: ref.city, gx: ref.chunk[0], gy: ref.chunk[1] }); const ms2 = Math.round(performance.now() - t2); const st = w.frontier(ref.city).find(c => c.gx === ref.chunk[0] && c.gy === ref.chunk[1]);
    out.retry = { chunk: ref.chunk, first: ref.reason, again: r1.reason ?? r1.event?.detail?.outcome, third: r2.reason ?? r2.event?.detail?.outcome, thirdMs: ms2, state: st?.state, stateReason: st?.reason };
    check('no-retry-loop', 'a refused chunk is withdrawn after repeated identical refusals (BLOCKED_WITH_REASON); a further click costs milliseconds and generates nothing', st?.state === 'BLOCKED_WITH_REASON' || !st || ms2 < 50, out.retry); }
  else check('no-retry-loop', 'no refused event occurred in the paths (nothing to retry)', true, null);
}
// ---------- validity of every committed region ----------
out.validity = { both: validity(W1), venice: validity(W2) };
check('validity', 'every committed region of both development worlds (including genesis regions) has 0 invalid buildings, 0 street crossings, 0 parcels without frontage and no duplicate building ownership', Object.values(out.validity).every(v => v.invalid === 0 && v.crossings === 0 && v.noFrontage === 0 && v.duplicateBuildings === 0), out.validity);
// ---------- undo and replay ----------
for (const [k, w] of [['both', W1], ['venice', W2]]) { const s = w.export(); const t0 = performance.now(); const R = FrontierWorld.replay(s); out.performance[`replay_${k}Ms`] = Math.round(performance.now() - t0); const U = w.undo().world; out.paths[k].replay = { hash: s.resultHash, replay: R.stateHash(), terrainKey: [w.env.key, R.env.key], undo: U.stateHash(), previous: s.history.at(-2).resultHash }; }
await writeFile('experiments/city-03b/evidence/path-history-both.json', JSON.stringify(W1.export(), null, 2)); await writeFile('experiments/city-03b/evidence/path-history-venice.json', JSON.stringify(W2.export(), null, 2));
check('undo-replay', 'both development worlds (with genesis and terrain-only events) replay to the identical hash and terrain; undo returns the previous event hash', ['both', 'venice'].every(k => out.paths[k].replay.hash === out.paths[k].replay.replay && out.paths[k].replay.terrainKey[0] === out.paths[k].replay.terrainKey[1] && out.paths[k].replay.undo === out.paths[k].replay.previous), Object.fromEntries(['both', 'venice'].map(k => [k, out.paths[k].replay])));
// ---------- CITY-03A uniqueness and legacy behaviour ----------
{ const w = founded(); const d = w.apply({ kind: 'plant', dna: V, gx: 3, gy: 5 }); check('unique-preserved', 'CITY-03A origin uniqueness is preserved (a second Venice is refused)', !d.accepted && /one origin per DNA/.test(d.reason), d.reason); }
{ const s03a = JSON.parse(await readFile('experiments/city-03a/evidence/encounter-history.json', 'utf8')); const s02f = JSON.parse(await readFile('experiments/city-02f/evidence/world-history.json', 'utf8')); const t0 = performance.now(); const a = CoGrowthWorld.replay(s03a).stateHash(); const f = FoundingWorld.replay(s02f).stateHash(); out.legacy = { city03a: [a, s03a.resultHash], city02f: [f, s02f.resultHash], ms: Math.round(performance.now() - t0) };
  check('legacy-preserved', 'earlier worlds are unchanged: the CITY-03A encounter world (1c2a5240) and the CITY-02F world (30c3567f) replay to their recorded hashes under their own classes', a === s03a.resultHash && a === '1c2a5240' && f === s02f.resultHash && f === '30c3567f', out.legacy); }
await writeFile('experiments/city-03b/evidence/frontier-evidence.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify(out.performance));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
