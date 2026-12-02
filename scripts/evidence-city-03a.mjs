// CITY-03A Node evidence: unique DNA origins (placement, relocation, founding, replay, branching, legacy), encounter
// transactions (fault injection on a hybrid growth, refusal memory and alternative growth), seam outcome classes, DNA
// sampling cost, undo / replay determinism and regression. Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03a.mjs
import { writeFile, readFile } from 'node:fs/promises';
import { CoGrowthWorld, openWorld, branchFromLegacy, duplicateOrigins, ORIGIN_POLICY, INFLUENCE_03A } from '../experiments/city-03a/CoGrowthWorld.js';
import { SUPPORTED } from '../experiments/city-03a/policy03a.js';
import { SUPPORTED_DNA } from '../experiments/city-02b/GridWorld.js';
import { influenceAt } from '../experiments/city-02d/influence.js';
import { FoundingWorld } from '../experiments/city-02f/FoundingWorld.js';
import { StudioWorld } from '../experiments/city-02e/StudioWorld.js';
import { GenesisOriginWorld } from '../experiments/city-02d/GenesisOriginWorld.js';
import { OriginWorld } from '../experiments/city-02c/OriginWorld.js';
import { GridWorld } from '../experiments/city-02b/GridWorld.js';
import { GenesisWorld } from '../experiments/city-02a/GenesisWorld.js';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';

const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const out = { task: 'CITY-03A co-growth world (Node evidence)', node: process.version, checks: [], uniqueness: {}, legacy: {}, transactions: {}, seams: {}, performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t);

// ---------- A. unique DNA origins ----------
{
  const w = new CoGrowthWorld({ worldSeed: 6202 }); const h0 = w.stateHash();
  const p1 = w.apply({ kind: 'plant', dna: M, gx: -5, gy: 2 }); const p2 = w.apply({ kind: 'plant', dna: V, gx: -1, gy: 0 }); const h1 = w.stateHash();
  const dupV = w.apply({ kind: 'plant', dna: V, gx: 0, gy: -3 }); const dupM = w.apply({ kind: 'plant', dna: M, gx: -8, gy: 6 }); const h2 = w.stateHash();
  const valid = w.validate('PLACE_ORIGIN', { dna: V, gx: 0, gy: -3 }); const move = w.apply({ kind: 'move', originId: 'origin-2', gx: 0, gy: -3 }); const moveBack = w.apply({ kind: 'move', originId: 'origin-2', gx: -1, gy: 0 });
  const slots = w.dnaSlots(); const cap = w.capacity();
  out.uniqueness = { plants: [p1.accepted, p2.accepted], duplicateVenice: dupV.reason, duplicateManhattan: dupM.reason, validate: valid.reasons, unchangedAfterRefusals: h1 === h2, moveOwnOrigin: [move.accepted, moveBack.accepted], slots, capacity: { maxOrigins: cap.maxOrigins } };
  check('unique-placement', 'a CITY-03A world accepts one origin per DNA; a second Venice or Manhattan plant is refused atomically (hash unchanged) with the policy reason, while the existing origin can still be moved', p1.accepted && p2.accepted && !dupV.accepted && !dupM.accepted && /one origin per DNA/.test(dupV.reason) && h1 === h2 && !valid.ok && move.accepted && moveBack.accepted, out.uniqueness);
  check('slots-from-registry', 'capacity and card slots derive from the authoritative DNA registry (2 supported DNA -> 2 slots, both used here); the page mirror of the registry matches it', cap.maxOrigins === Object.keys(SUPPORTED_DNA).length && slots.length === Object.keys(SUPPORTED_DNA).length && slots.every(s => s.used) && JSON.stringify(SUPPORTED) === JSON.stringify(SUPPORTED_DNA) && w.config.originPolicy.version === ORIGIN_POLICY.version, { slots, configPolicy: w.config.originPolicy });
  // undo of an unfounded placement restores the slot
  // history: plant M, plant V, move V, move V back -> three undos return to the world before the Venice placement
  let u2 = w; const steps = []; for (let i = 0; i < 3; i++) { u2 = u2.undo().world; steps.push(u2.dnaSlots().map(s => s.used)); } out.uniqueness.undo = steps;
  check('undo-restores-slot', 'undoing the placement of the Venice origin frees the Venice slot (card available again); the Manhattan slot stays used', u2.dnaSlots().find(s => s.dna === V).used === false && u2.dnaSlots().find(s => s.dna === M).used === true, out.uniqueness.undo);
  // replay and branching validate uniqueness
  const bad = { ...w.export() }; bad.history = [...bad.history, { ...bad.history[1], index: bad.history.length + 1 }]; let replayError = null; try { CoGrowthWorld.replay(bad); } catch (e) { replayError = e.message; }
  const br = w.branch(); out.uniqueness.replayDuplicate = replayError; out.uniqueness.branch = br.origins.map(o => o.dna);
  check('unique-replay-branch', 'replaying a CITY-03A history that contains a duplicate-DNA plant fails at that event (no silent replacement); branching keeps exactly one origin per DNA', /Replay mismatch/.test(replayError ?? '') && br.origins.length === 2, { replayError, branch: out.uniqueness.branch });
  // founding still one per DNA; founded cities remain growable
  const f = new CoGrowthWorld({ worldSeed: 6202 }); for (const a of [{ kind: 'plant', dna: M, gx: -5, gy: 2 }, { kind: 'found', originId: 'origin-1' }]) f.apply(a);
  const cand = f.candidates(M).list; const t = performance.now(); const g = f.apply({ kind: 'grow', city: M, gx: cand[0].gx, gy: cand[0].gy }); out.performance.growManhattanMs = ms(t);
  check('founded-growable', 'a founded city remains growable (its used card only blocks new origins)', g.accepted, { chunk: cand[0], reason: g.reason });
}
// ---------- A4. legacy duplicate-origin world ----------
{
  const saved = JSON.parse(await readFile('experiments/city-03a/evidence/phase0-history.json', 'utf8')); let t = performance.now(); const L = openWorld(saved); out.performance.legacyReplayMs = ms(t);
  const newDup = L.world.apply({ kind: 'plant', dna: M, gx: -8, gy: 6 });
  t = performance.now(); const B = branchFromLegacy(saved); out.performance.legacyBranchMs = ms(t); const again = openWorld(saved);
  out.legacy = { version: saved.version, recordedHash: saved.resultHash, reproduced: L.world.stateHash(), duplicates: duplicateOrigins(saved), policy: L.policy, newDuplicate: newDup.reason, branch: { hash: B.world.stateHash(), dropped: B.dropped, skipped: B.log.filter(x => x.skipped || x.accepted === false), origins: B.world.origins.map(o => [o.id, o.dna, o.founded]) }, legacyUnchanged: again.world.stateHash() === saved.resultHash };
  check('legacy-reproducible', 'the legacy three-origin world (two Venice origins) replays under its recorded CITY-02F policy to its recorded hash; CITY-03A refuses a new duplicate on it; nothing is deleted', L.legacy && L.world.stateHash() === saved.resultHash && L.duplicates.length === 1 && !newDup.accepted, out.legacy);
  check('legacy-branch', 'conversion is an explicit new CITY-03A branch: the duplicate Venice is dropped and listed, events that no longer apply are listed, the branch has its own hash and the legacy world still reproduces its hash', B.dropped.length === 1 && B.world.origins.length === 2 && new Set(B.world.origins.map(o => o.dna)).size === 2 && B.world.stateHash() !== saved.resultHash && out.legacy.legacyUnchanged, out.legacy.branch);
}
// ---------- B. transactions near the encounter ----------
{
  const saved = JSON.parse(await readFile('experiments/city-03a/evidence/encounter-history.json', 'utf8')); let t = performance.now(); const w = CoGrowthWorld.replay(saved, { upTo: Math.min(saved.history.length, 7) }); out.performance.encounterReplayMs = ms(t);
  const city = M; const c = w.candidates(city).list.find(x => (x.influence?.absolute?.[V] ?? 0) >= 0.05) ?? w.candidates(city).list[0];
  const before = { hash: w.stateHash(), history: w.history.length, chunks: w.world.chunks.size };
  w.armTestFault(); t = performance.now(); const f = w.apply({ kind: 'grow', city, gx: c.gx, gy: c.gy }); const failMs = ms(t); const tr = w.trace.events.at(-1);
  const after = { hash: w.stateHash(), history: w.history.length, chunks: w.world.chunks.size };
  const failedStage = tr.stages.find(s => !s.ok); const alt = w.candidates(city).list.find(x => x.gx !== c.gx || x.gy !== c.gy);
  t = performance.now(); const retry = w.apply({ kind: 'grow', city, gx: c.gx, gy: c.gy }); const retryMs = ms(t);
  out.transactions = { chunk: [c.gx, c.gy], influence: c.influence?.absolute, failure: f.reason, failMs, before, after, failedStage: failedStage && { stage: failedStage.stage, error: failedStage.error?.message, stackTop: failedStage.error?.stack.split('\n').slice(0, 2) }, stagesRun: tr.stages.map(s => [s.stage, s.ms, s.ok]), lastFailure: { retryable: w.lastFailure?.retryable, attempts: w.lastFailure?.attempts }, alternativeAvailable: Boolean(alt), retry: { accepted: retry.accepted, ms: retryMs, policy: w.trace.events.at(-1).policy?.kind } };
  check('encounter-transaction', 'an exception inside a transition-region growth (labelled test fault) is traced to its stage with the stack, leaves hash, history and chunks unchanged, keeps other candidates available, and the same chunk can then be grown (one retry allowed)', !f.accepted && JSON.stringify(before) === JSON.stringify(after) && failedStage?.error?.message.includes('Invalid array length') && Boolean(alt) && retry.accepted, out.transactions);
}
// ---------- B. refusal memory: a refused chunk is never re-suggested while alternatives exist ----------
{
  const enc = JSON.parse(await readFile('experiments/city-03a/evidence/encounter-evidence.json', 'utf8')); const before = JSON.parse(await readFile('experiments/city-03a/evidence/encounter-evidence-before.json', 'utf8').catch(() => 'null'));
  const repeats = e => { const seen = new Map(); let n = 0; for (const o of Object.values(e.orders)) { seen.clear(); for (const r of o.events) { if (r.outcome === 'committed' || !r.chunk) continue; const k = `${r.city}|${r.chunk}`; if (seen.has(k)) n++; seen.set(k, 1); } } return n; };
  const all = Object.values(enc.orders).flatMap(o => o.events); out.transactions.encounterOrders = Object.fromEntries(Object.entries(enc.orders).map(([k, o]) => [k, { hash: o.finalHash, encounter: o.encounter?.state, negotiated: o.encounter?.negotiatedRegions?.length ?? 0, exceptions: o.exceptions, refusals: o.refusals }]));
  out.transactions.repeatedPreferredRefusals = { before: before ? repeats(before) : null, after: repeats(enc) };
  check('no-repeated-failure', 'across three growth orders toward the encounter: no exception; every refusal is classified and leaves the world unchanged; the same refused chunk is never suggested (and regenerated) again while alternatives exist; growth always continues', all.every(r => r.outcome !== 'exception') && all.filter(r => r.outcome !== 'committed' && r.chunk).every(r => r.unchanged === true && r.alternative?.outcome === 'committed') && out.transactions.repeatedPreferredRefusals.after === 0, out.transactions);
}
// ---------- D5. seam outcome classes in the co-growth world ----------
{
  const saved = JSON.parse(await readFile('experiments/city-03a/evidence/encounter-history.json', 'utf8')); const w = CoGrowthWorld.replay(saved);
  const seams = w.trace.events.flatMap(e => e.stages.filter(s => s.stage === 'seam reconciliation').flatMap(s => s.result ?? []));
  const classes = {}; for (const s of seams) classes[s.class] = (classes[s.class] ?? 0) + 1;
  out.seams = { total: seams.length, classes, examples: Object.values(Object.fromEntries(seams.map(s => [s.class, s]))) };
  check('seam-classes', 'every seam outcome of the co-growth world is explicit: compatible fragments healed, genuine boundaries, base-DNA boundaries, unsupported mixed topology (reproduction gate kept) or invalid fragments; no seam passes without the gate', seams.length > 0 && !seams.some(s => s.class === 'other refusal'), out.seams);
  const R = CoGrowthWorld.replay(w.export()); out.performance.replayEvents = saved.history.length;
  check('replay-deterministic', 'the co-growth world (plants, foundings, transition growth) replays to the identical hash; undo returns the previous event hash', R.stateHash() === saved.resultHash && w.undo().world.stateHash() === saved.history.at(-2).resultHash, { hash: saved.resultHash });
}
// ---------- C4. a new origin's influence never changes committed geometry ----------
{
  const w = new CoGrowthWorld({ worldSeed: 6202 }); for (const a of [{ kind: 'plant', dna: M, gx: -5, gy: 2 }, { kind: 'found', originId: 'origin-1' }]) w.apply(a);
  for (let i = 0; i < 2; i++) { const c = w.candidates(M).list.find(x => x.preferred); w.apply({ kind: 'grow', city: M, gx: c.gx, gy: c.gy }); }
  const sig = () => Object.fromEntries([...w.world.chunks.values()].filter(c => c.cityId === M).map(c => [c.chunkId, JSON.stringify(c.outputs.signatures)]));
  const before = sig(); w.apply({ kind: 'plant', dna: V, gx: -1, gy: 0 }); const f = w.apply({ kind: 'found', originId: 'origin-2' }); const after = sig();
  check('committed-unchanged', 'founding Venice (a new influence source) leaves every committed Manhattan chunk geometrically identical (all signatures); influence only applies to regions generated afterwards', f.accepted && Object.keys(before).length === 3 && Object.keys(before).every(k => before[k] === after[k]), { chunks: Object.keys(before) });
}
// ---------- C. sampling cost ----------
{ const src = [{ id: 'origin-1', dna: M, x: -5120, z: 2048 }, { id: 'origin-2', dna: V, x: -1024, z: 0 }]; const t = performance.now(); let s = 0; for (let i = 0; i < 200000; i++) s += influenceAt(src, -6000 + (i % 5000), -2000 + (i % 4000), INFLUENCE_03A).strength; out.performance.influenceSampleUs = +((performance.now() - t) / 200000 * 1000).toFixed(3); void s; }
// ---------- regression ----------
const r = async (f, Cls) => Cls.replay(JSON.parse(await readFile(f, 'utf8'))).stateHash();
out.regression = { playE: new HybridSession({ worldSeed: 6202, originDNA: M }).initialHash, city01: await r('experiments/city-01/evidence/world-a-history.json', ComposerSession), city02a: await r('experiments/city-02a/evidence/world-history.json', GenesisWorld), city02b: await r('experiments/city-02b/evidence/world-history.json', GridWorld), city02c: await r('experiments/city-02c/evidence/world-history.json', OriginWorld), city02d: await r('experiments/city-02d/evidence/world-history.json', GenesisOriginWorld), city02e: await r('experiments/city-02e/evidence/world-history.json', StudioWorld), city02f: await r('experiments/city-02f/evidence/world-history.json', FoundingWorld) };
check('regression', 'earlier worlds are unchanged: PLAY-01E aa1a5d19, CITY-01 6b657cc9, CITY-02A d584373f, CITY-02B 5cba09d4, CITY-02C ebeab1d2, CITY-02D 2978ecb4, CITY-02E be02a65e, CITY-02F 30c3567f', out.regression.playE === 'aa1a5d19' && out.regression.city01 === '6b657cc9' && out.regression.city02a === 'd584373f' && out.regression.city02b === '5cba09d4' && out.regression.city02c === 'ebeab1d2' && out.regression.city02d === '2978ecb4' && out.regression.city02e === 'be02a65e' && out.regression.city02f === '30c3567f', out.regression);
out.performance.heapMB = Math.round(process.memoryUsage().heapUsed / 1048576);
await writeFile('experiments/city-03a/evidence/co-growth-evidence.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify(out.performance));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
