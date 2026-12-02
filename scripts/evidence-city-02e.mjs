// CITY-02E Node evidence: validation contracts, authoritative preview = founding, atomic recovery after a generator
// exception (fault injection on the real growth path), encounter states, capacity, seeds 6202 and 1009, regression.
// Run with the bundled Node:  .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02e.mjs
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { StudioWorld, STUDY_WORLD, CAPACITY } from '../experiments/city-02e/StudioWorld.js';
import { previewFoundation } from '../experiments/city-02e/preview.js';
import { GenesisOriginWorld } from '../experiments/city-02d/GenesisOriginWorld.js';
import { OriginWorld } from '../experiments/city-02c/OriginWorld.js';
import { GridWorld } from '../experiments/city-02b/GridWorld.js';
import { GenesisWorld } from '../experiments/city-02a/GenesisWorld.js';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';

const out = { task: 'CITY-02E studio world (Node evidence)', node: process.version, studyWorld: STUDY_WORLD, capacity: CAPACITY, checks: [], contracts: {}, preview: [], recovery: {}, encounter: [], seeds: {}, performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t);
const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const cheb = (a, b) => Math.max(Math.abs(a.gx - b.gx), Math.abs(a.gy - b.gy));

// A world with an injectable generator fault. The injector sits INSIDE the studio diagnostic hook, so an injected
// exception travels the real path: studio hook -> RoadGrowthFrontAdapter.attempt() -> PlaySession snapshot restore.
class FaultWorld extends StudioWorld {
  hookDiagnostics() {
    const m = this.session?.growth.ex.growth.adapter?.morph;
    if (m && !m.__fault) { const o = m.buildFront.bind(m); const self = this; m.buildFront = (...a) => { self.buildCalls = (self.buildCalls ?? 0) + 1; if (self.armFault) { self.armFault = false; throw new RangeError('Invalid array length'); } return o(...a); }; m.__fault = true; }
    super.hookDiagnostics();
  }
}

// ---------- 1. preview = founding (seed 6202 and 1009, empty and non-empty terrain history) ----------
for (const seed of [6202, 1009]) {
  const w = new StudioWorld({ worldSeed: seed }); w.apply({ kind: 'plant', dna: M, gx: -5, gy: 2 }); w.apply({ kind: 'plant', dna: V, gx: 0, gy: -1 });
  for (const o of [...w.origins]) {
    const ctx = { worldSeed: seed, events: w.terrainEvents, committed: w.committedCells(), origin: o.id, dna: o.dna, gx: o.cell.gx, gy: o.cell.gy };
    let t = performance.now(); const p = previewFoundation(ctx); const previewMs = ms(t);
    const h = w.stateHash(); t = performance.now(); const f = w.apply({ kind: 'found', originId: o.id }); const foundMs = ms(t);
    out.preview.push({ seed, origin: o.id, dna: o.dna, chunk: o.cell, previewOk: p.ok, founded: f.accepted, previewMs, foundMs, priorTerrainEvents: ctx.events.length, same: JSON.stringify(p.signatures) === JSON.stringify(f.record?.signatures), previewDidNotMutate: h === f.event?.parentHash, counts: p.counts, signatures: p.signatures });
  }
  out.seeds[seed] = { hash: w.stateHash(), origins: w.origins.map(o => [o.id, o.dna, o.cell.gx, o.cell.gy, o.founded]) };
}
check('preview-equals-founding', 'the authoritative ghost preview equals the real founding on all six geometry signatures (terrain, network, blocks, parcels, buildings, hybrid) for both DNAs on seeds 6202 and 1009, including a preview computed after another terrain event, and computing it never changes the world', out.preview.length === 4 && out.preview.every(p => p.previewOk && p.founded && p.same && p.previewDidNotMutate) && out.preview.some(p => p.priorTerrainEvents > 0), out.preview.map(p => [p.seed, p.origin, p.same, p.previewDidNotMutate, p.previewMs, p.foundMs]));

// ---------- 2. validation contracts and capacity (4 origins) ----------
{
  const w = new StudioWorld({ worldSeed: 6202 });
  const p1 = w.apply({ kind: 'plant', dna: M, gx: -5, gy: 2 });
  const tooClose = w.validate('PLACE_ORIGIN', { dna: V, gx: -4, gy: 1 }); const outside = w.validate('PLACE_ORIGIN', { dna: V, gx: STUDY_WORLD.gx1 + 1, gy: 0 });
  const p2 = w.apply({ kind: 'plant', dna: V, gx: 0, gy: -1 }); const p3 = w.apply({ kind: 'plant', dna: M, gx: -6, gy: -5 }); const p4 = w.apply({ kind: 'plant', dna: V, gx: 3, gy: 5 });
  const fifth = w.validate('PLACE_ORIGIN', { dna: M, gx: -9, gy: 6 }); const p5 = w.apply({ kind: 'plant', dna: M, gx: -9, gy: 6 });
  const moveOk = w.validate('MOVE_UNFOUNDED_ORIGIN', { originId: 'origin-4', gx: 4, gy: 5 }); const mv = w.apply({ kind: 'move', originId: 'origin-4', gx: 4, gy: 5 });
  const moveBad = w.validate('MOVE_UNFOUNDED_ORIGIN', { originId: 'origin-4', gx: 0, gy: 0 });
  w.apply({ kind: 'found', originId: 'origin-1' });
  const moveFounded = w.validate('MOVE_UNFOUNDED_ORIGIN', { originId: 'origin-1', gx: -6, gy: 2 });
  const secondM = w.validate('FOUND_ORIGIN', { originId: 'origin-3' }); const secondMApply = w.apply({ kind: 'found', originId: 'origin-3' });
  const foundV = w.validate('FOUND_ORIGIN', { originId: 'origin-2' });
  out.contracts.placement = { tooClose: tooClose.reasons, outside: outside.reasons, plants: [p1, p2, p3, p4].map(r => r.accepted), fifth: fifth.reasons, fifthApplied: p5.accepted, moveOk: moveOk.ok, moved: mv.accepted, moveBad: moveBad.reasons, moveFounded: moveFounded.reasons, secondM: secondM.reasons, secondMApplied: secondMApply.accepted, foundV: foundV.ok, capacity: w.capacity() };
  check('contracts-place-move-found', 'PLACE_ORIGIN refuses the 5 x 5 exclusion and cells outside the 16 x 16 study world; 4 origins are planted and the 5th refused; MOVE_UNFOUNDED_ORIGIN relocates an unfounded origin, refuses an invalid target and refuses a founded origin; FOUND_ORIGIN refuses a second city of the same DNA', !tooClose.ok && !outside.ok && [p1, p2, p3, p4].every(r => r.accepted) && !fifth.ok && !p5.accepted && moveOk.ok && mv.accepted && !moveBad.ok && !moveFounded.ok && !secondM.ok && !secondMApply.accepted && foundV.ok && w.capacity().origins === 4, out.contracts.placement);
  const cap = w.capacity();
  check('capacity', 'capacity readouts: 16 x 16 chunks (16.384 km), 4 origins maximum, 2 supported DNA types, 8 origins recorded as design capacity only', cap.world.chunksX === 16 && cap.world.chunksY === 16 && cap.total === 256 && cap.maxOrigins === 4 && cap.supportedDNA === 2 && cap.designCapacityOrigins === 8, cap);
}

// ---------- 3. GROW_CITY is independent of placement exclusion; atomic recovery after a generator exception ----------
const W = new FaultWorld({ worldSeed: 6202 }); const steps = [];
const A = a => { const t = performance.now(); const r = W.apply(a); steps.push({ kind: a.kind, a, accepted: r.accepted, reason: r.reason ?? null, hash: r.stateHash, ms: ms(t) }); return r; };
A({ kind: 'plant', dna: M, gx: -5, gy: 2 }); A({ kind: 'plant', dna: V, gx: 0, gy: -1 }); A({ kind: 'found', originId: 'origin-1' }); A({ kind: 'found', originId: 'origin-2' });
{
  const vo = W.origins.find(o => o.dna === V).cell; const cand = W.candidates(V).list.find(c => cheb(c, vo) <= 2);
  const place = W.validate('PLACE_ORIGIN', { dna: M, gx: cand.gx, gy: cand.gy }); const grow = W.validate('GROW_CITY', { city: V, gx: cand.gx, gy: cand.gy });
  const r = A({ kind: 'grow', city: V, gx: cand.gx, gy: cand.gy });
  out.contracts.growVsPlacement = { cell: [cand.gx, cand.gy], chebyshevToVeniceOrigin: cheb(cand, vo), placement: place.reasons, growContract: { ok: grow.ok, placementExclusionApplied: grow.placementExclusionApplied }, grown: r.accepted, reason: r.reason ?? null };
  check('grow-ignores-exclusion', "a Venice frontier chunk inside Venice's own 5 x 5 placement exclusion is refused by PLACE_ORIGIN but accepted by GROW_CITY and really grows: the exclusion belongs to placement only", !place.ok && grow.ok && grow.placementExclusionApplied === false && r.accepted, out.contracts.growVsPlacement);
}
{
  const c = W.candidates(M).list.find(x => x.preferred) ?? W.candidates(M).list[0];
  const before = { hash: W.stateHash(), history: W.history.length, chunks: W.world.chunks.size, terrain: W.env.key };
  W.armFault = true; W.buildCalls = 0; const t = performance.now(); const f = W.apply({ kind: 'grow', city: M, gx: c.gx, gy: c.gy }); const failMs = ms(t); const callsDuringFailure = W.buildCalls;
  const afterFail = { hash: W.stateHash(), history: W.history.length, chunks: W.world.chunks.size, terrain: W.env.key };
  const diag = W.lastFailure?.diagnostic;
  const stillCandidate = W.candidates(M).list.some(x => x.gx === c.gx && x.gy === c.gy);
  // control: the same world without any failure grows the same chunk to the same hash (the failure left no residue)
  const ctl = StudioWorld.replay(W.export()); const rc = ctl.apply({ kind: 'grow', city: M, gx: c.gx, gy: c.gy });
  const retry = A({ kind: 'grow', city: M, gx: c.gx, gy: c.gy });
  out.recovery = { chunk: [c.gx, c.gy], before, afterFail, failMs, reason: f.reason, buildFrontCallsDuringFailedEvent: callsDuringFailure, lastFailure: { reason: W.lastFailure?.reason, unchanged: W.lastFailure?.unchanged, worldHash: W.lastFailure?.worldHash }, diagnostic: diag ? { message: diag.message, name: diag.name, stage: diag.stage, front: diag.front, target: diag.target, worldHash: diag.worldHash, events: diag.events, policy: diag.policy, stackTop: diag.stack.split('\n').slice(0, 3) } : null, stillCandidate, retry: { accepted: retry.accepted, hash: retry.stateHash }, control: { accepted: rc.accepted, hash: rc.stateHash } };
  check('atomic-recovery', 'a RangeError "Invalid array length" thrown inside buildFront during a real growth event is reported as a failure (not success), leaves hash, history, chunks and terrain unchanged, attempts the generator once (no automatic retry loop), and records the full exception (message, stack, front, target chunk, world hash, policies)', !f.accepted && /generator error: Invalid array length/.test(f.reason ?? '') && JSON.stringify(before) === JSON.stringify(afterFail) && W.lastFailure?.unchanged === true && callsDuringFailure === 1 && diag?.stack && diag.worldHash === before.hash, out.recovery);
  out.recovery.retryState = { attempts: W.lastFailure?.attempts, retryable: W.lastFailure?.retryable };
  check('retry-after-failure', 'after one generator exception the chunk is still a candidate (retryable, attempt 1 of 2); retrying it succeeds and yields exactly the hash of a control world that never failed', stillCandidate && retry.accepted && rc.accepted && retry.stateHash === rc.stateHash && out.recovery.retryState.retryable === true && out.recovery.retryState.attempts === 1, out.recovery);
  // bounded: a second exception on the same chunk (same territory) withdraws it, so it cannot be retried indefinitely
  const F = new FaultWorld({ worldSeed: 6202 }); for (const a of steps.slice(0, 4).map(s => s.a)) F.apply(a);
  const fc = F.candidates(M).list.find(x => x.gx === c.gx && x.gy === c.gy) ?? F.candidates(M).list[0];
  const tries = []; for (let i = 0; i < 2; i++) { F.armFault = true; const r = F.apply({ kind: 'grow', city: M, gx: fc.gx, gy: fc.gy }); tries.push({ accepted: r.accepted, attempts: F.lastFailure?.attempts, retryable: F.lastFailure?.retryable, stillCandidate: F.candidates(M).list.some(x => x.gx === fc.gx && x.gy === fc.gy) }); }
  const third = F.apply({ kind: 'grow', city: M, gx: fc.gx, gy: fc.gy });
  out.recovery.bounded = { chunk: [fc.gx, fc.gy], tries, third: third.reason };
  check('retry-bounded', 'a second generator exception on the same chunk withdraws it (2 attempts at most): the third click generates nothing', tries[0].stillCandidate && tries[1].retryable === false && !tries[1].stillCandidate && !third.accepted && /not an eligible growth candidate/.test(third.reason ?? ''), out.recovery.bounded);
}

// ---------- 4. encounter states along convergent growth (no fake fusion) ----------
let afterContact = 0;
for (let i = 0; i < 18 && afterContact < 3; i++) { // grow toward each other until contact, then two more steps
  const city = i % 2 ? V : M; const c = W.candidates(city).list.find(x => x.preferred); if (!c) continue;
  const r = A({ kind: 'grow', city, gx: c.gx, gy: c.gy }); const s = W.encounterStatus()[0];
  out.encounter.push({ step: steps.length, city, chunk: [c.gx, c.gy], accepted: r.accepted, reason: r.reason ?? null, state: s?.state, flags: s?.flags, nearestRegionsM: s?.nearestRegionsM, negotiatedRegions: s?.negotiatedRegions?.length ?? 0 });
  if (s?.flags.adjacent) afterContact++;
}
out.encounterReached = [...new Set(out.encounter.map(e => e.state))];
const states = out.encounter.map(e => e.state);
check('encounter-states', 'encounter states advance from proximity toward contact as the two cities grow toward each other, FUSED is never reported (fusion is not implemented) and every state is derived from real flags (distance, territory adjacency, verified road, negotiated regions)', states.length >= 4 && new Set(states).size >= 2 && !states.includes('FUSED') && out.encounter.every(e => e.flags && e.flags.fused === false) && W.encounterStatus()[0].fusedBlocker.length > 0, out.encounter);
const failures = steps.filter(s => s.kind === 'grow' && !s.accepted);
out.stability = { growEvents: steps.filter(s => s.kind === 'grow').length, refused: failures.map(s => [s.a.city, s.a.gx, s.a.gy, s.reason]), generatorErrors: failures.filter(s => /generator error/.test(s.reason ?? '') && s.reason !== out.recovery.reason).length };

// ---------- 5. seed 1009: growth and encounter on a different world ----------
{
  const w = new StudioWorld({ worldSeed: 1009 }); w.apply({ kind: 'plant', dna: M, gx: -5, gy: 2 }); w.apply({ kind: 'plant', dna: V, gx: 0, gy: -1 }); w.apply({ kind: 'found', originId: 'origin-1' }); w.apply({ kind: 'found', originId: 'origin-2' });
  const res = []; for (let i = 0; i < 6; i++) { const city = i % 2 ? V : M; const c = w.candidates(city).list.find(x => x.preferred); if (!c) continue; const r = w.apply({ kind: 'grow', city, gx: c.gx, gy: c.gy }); res.push([city, c.gx, c.gy, r.accepted, r.reason ?? null]); }
  const R = StudioWorld.replay(w.export());
  out.seeds[1009] = { ...out.seeds[1009], grows: res, hash: w.stateHash(), encounter: w.encounterStatus().map(s => s.state), replayEqual: R.stateHash() === w.stateHash() };
  check('seed-1009', 'seed 1009: both cities founded and grown toward each other without a generator error; the world replays exactly', res.length >= 4 && res.some(r => r[3]) && !res.some(r => /generator error/.test(r[4] ?? '')) && out.seeds[1009].replayEqual, out.seeds[1009]);
}

// ---------- 6. replay / undo ----------
const saved = W.export(); out.history = saved;
let t = performance.now(); const R = StudioWorld.replay(saved); out.performance.replayMs = ms(t);
check('replay', 'the studio world (plants, foundings, growth, a failed event not recorded) replays to the identical hash and terrain; failed events never enter the history', R.stateHash() === saved.resultHash && R.env.key === W.env.key && saved.history.every(h => h.resultHash), { hash: saved.resultHash, events: saved.history.length });
t = performance.now(); const U = W.undo(); out.performance.undoMs = ms(t);
check('undo', 'Undo restores the exact previous world', U.world.stateHash() === saved.history.at(-2).resultHash);

// ---------- 7. regression ----------
const r = async (f, Cls) => Cls.replay(JSON.parse(await readFile(f, 'utf8'))).stateHash();
out.regression = { playE: new HybridSession({ worldSeed: 6202, originDNA: M }).initialHash, city01: await r('experiments/city-01/evidence/world-a-history.json', ComposerSession), city02a: await r('experiments/city-02a/evidence/world-history.json', GenesisWorld), city02b: await r('experiments/city-02b/evidence/world-history.json', GridWorld), city02c: await r('experiments/city-02c/evidence/world-history.json', OriginWorld), city02d: await r('experiments/city-02d/evidence/world-history.json', GenesisOriginWorld) };
check('regression', 'protected and previous worlds are unchanged: PLAY-01E aa1a5d19, CITY-01 6b657cc9, CITY-02A d584373f, CITY-02B 5cba09d4, CITY-02C ebeab1d2, CITY-02D 2978ecb4', out.regression.playE === 'aa1a5d19' && out.regression.city01 === '6b657cc9' && out.regression.city02a === 'd584373f' && out.regression.city02b === '5cba09d4' && out.regression.city02c === 'ebeab1d2' && out.regression.city02d === '2978ecb4', out.regression);
out.steps = steps.map(s => [s.kind, s.a.city ?? s.a.dna ?? s.a.originId, s.a.gx ?? '', s.a.gy ?? '', s.accepted, s.hash, s.ms, s.reason]);
out.performance.heapMB = Math.round(process.memoryUsage().heapUsed / 1048576);
await mkdir('experiments/city-02e/evidence', { recursive: true });
await writeFile('experiments/city-02e/evidence/studio-evidence.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-02e/evidence/world-history.json', JSON.stringify(saved, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
console.log(JSON.stringify({ perf: out.performance, recovery: { reason: out.recovery.reason, calls: out.recovery.buildFrontCallsDuringFailedEvent, stage: out.recovery.diagnostic?.stage }, encounter: out.encounter.map(e => [e.city[0], ...e.chunk, e.accepted, e.state]), stability: out.stability, final: saved.resultHash }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
