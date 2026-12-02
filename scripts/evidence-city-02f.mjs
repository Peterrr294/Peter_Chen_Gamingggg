// CITY-02F Node evidence: atomic founding (rollback after a failure inside the founding), one founding per event, the
// read-only 3D export (no state change, deterministic packets), replay and undo, and regression of earlier worlds.
// Run with the bundled Node:  .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02f.mjs
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { FoundingWorld } from '../experiments/city-02f/FoundingWorld.js';
import { StudioWorld } from '../experiments/city-02e/StudioWorld.js';
import { GenesisOriginWorld } from '../experiments/city-02d/GenesisOriginWorld.js';
import { OriginWorld } from '../experiments/city-02c/OriginWorld.js';
import { GridWorld } from '../experiments/city-02b/GridWorld.js';
import { GenesisWorld } from '../experiments/city-02a/GenesisWorld.js';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';

const out = { task: 'CITY-02F founding world (Node evidence)', node: process.version, checks: [], rollback: {}, packets: {}, performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t); const M = 'manhattanGrid', V = 'veniceWaterNetwork';

const W = new FoundingWorld({ worldSeed: 6202 });
W.apply({ kind: 'plant', dna: M, gx: -5, gy: 2 }); W.apply({ kind: 'plant', dna: V, gx: 0, gy: -1 });
let t = performance.now(); const f1 = W.apply({ kind: 'found', originId: 'origin-1' }); out.performance.foundManhattanMs = ms(t);
// ---------- rollback after a failure inside the founding ----------
{
  const before = { hash: W.stateHash(), history: W.history.length, chunks: W.world.chunks.size, cities: [...W.world.cities.keys()], terrain: W.env.key, events: W.terrainEvents.length };
  const armed = W.armFoundingFault(); const r = W.apply({ kind: 'found', originId: 'origin-2' }); const fail = W.foundingFailures.at(-1);
  const after = { hash: W.stateHash(), history: W.history.length, chunks: W.world.chunks.size, cities: [...W.world.cities.keys()], terrain: W.env.key, events: W.terrainEvents.length };
  const plantedAfterFailure = W.origins.find(o => o.id === 'origin-2')?.founded === false; // read before the retry founds it
  t = performance.now(); const retry = W.apply({ kind: 'found', originId: 'origin-2' }); out.performance.foundVeniceMs = ms(t);
  const ctl = new FoundingWorld({ worldSeed: 6202 }); for (const a of [{ kind: 'plant', dna: M, gx: -5, gy: 2 }, { kind: 'plant', dna: V, gx: 0, gy: -1 }, { kind: 'found', originId: 'origin-1' }, { kind: 'found', originId: 'origin-2' }]) ctl.apply(a);
  out.rollback = { armed, reason: r.reason, before, after, residueBeforeRestore: fail?.residueBeforeRestore, restored: fail?.restored, originStillPlanted: plantedAfterFailure, retry: { accepted: retry.accepted, hash: retry.stateHash }, control: ctl.stateHash() };
  check('founding-rollback', 'a failure inside the founding after the core chunk was generated is refused and leaves hash, history, chunks, cities, terrain and terrain events unchanged (the inherited rollback alone left residue, which the session snapshot removes); the origin stays planted', !r.accepted && /injected founding fault/.test(r.reason) && JSON.stringify(before) === JSON.stringify(after) && fail?.residueBeforeRestore === true && fail?.restored === true && out.rollback.originStillPlanted, out.rollback);
  check('founding-retry', 'confirming again founds the city once, with exactly the hash of a world that never failed', retry.accepted && retry.stateHash === out.rollback.control && W.history.filter(h => h.kind === 'found').length === 2, out.rollback);
}
// ---------- one founding per event ----------
{ const again = W.apply({ kind: 'found', originId: 'origin-2' }); const n = W.history.filter(h => h.kind === 'found' && h.originId === 'origin-2').length;
  check('single-founding', 'a repeated founding of an established origin is refused and creates no event (one double-click = one founding)', !again.accepted && n === 1, { reason: again.reason, n }); }
// ---------- 3D export is read-only and deterministic ----------
{
  const h0 = W.stateHash(); t = performance.now(); const a = W.city3d(); out.performance.city3dMs = ms(t); const b = W.city3d(); const h1 = W.stateHash();
  const R = FoundingWorld.replay(W.export()); const c = R.city3d();
  const keys = p => p.chunks.map(x => [x.id, x.key, x.buildings.length, x.roads.length]);
  out.packets = { chunks: keys(a), bytes: a.chunks.reduce((s, x) => s + x.height.byteLength + x.water.byteLength + x.roads.reduce((q, r) => q + r.p.byteLength, 0) + x.buildings.reduce((q, y) => q + y.p.byteLength + y.holes.reduce((u, h) => u + h.byteLength, 0), 0), 0), signatures: a.chunks.map(x => [x.id, x.signatures]) };
  check('city3d-read-only', 'exporting 3D geometry never changes the World State (hash before = after, the packet reports unchanged) and is deterministic: two exports and an export of the replayed world carry identical chunk keys', a.unchanged && b.unchanged && h0 === h1 && JSON.stringify(keys(a)) === JSON.stringify(keys(b)) && JSON.stringify(keys(a)) === JSON.stringify(keys(c)), { h0, h1, a: keys(a), c: keys(c) });
  const ch = a.chunks.find(x => x.id === 'c_-5_2'); const g = W.session.growth; const auth = g.renderOf('c_-5_2').buildings;
  check('city3d-authoritative', 'the exported buildings are the committed buildings (same count, footprints, heights and elevations) and the terrain grid samples the committed terrain', ch.buildings.length === auth.length && ch.buildings.every((x, i) => x.h === auth[i].height && x.base === auth[i].baseElevation && x.p.length === auth[i].footprint.polygon.length * 2) && ch.grid.n === 129, { exported: ch.buildings.length, committed: auth.length });
}
// ---------- replay and undo ----------
const saved = W.export(); out.history = saved; t = performance.now(); const R = FoundingWorld.replay(saved); out.performance.replayMs = ms(t);
check('replay', 'plants, a failed founding (not recorded) and two foundings replay to the identical hash and terrain', R.stateHash() === saved.resultHash && R.env.key === W.env.key, { hash: saved.resultHash, events: saved.history.map(h => h.kind) });
t = performance.now(); const U = W.undo(); out.performance.undoMs = ms(t);
check('undo', 'Undo removes the last founding exactly (previous hash) and its origin is planted again', U.world.stateHash() === saved.history.at(-2).resultHash && U.world.origins.find(o => o.id === 'origin-2')?.founded === false);
// ---------- regression ----------
const r = async (f, Cls) => Cls.replay(JSON.parse(await readFile(f, 'utf8'))).stateHash();
out.regression = { playE: new HybridSession({ worldSeed: 6202, originDNA: M }).initialHash, city01: await r('experiments/city-01/evidence/world-a-history.json', ComposerSession), city02a: await r('experiments/city-02a/evidence/world-history.json', GenesisWorld), city02b: await r('experiments/city-02b/evidence/world-history.json', GridWorld), city02c: await r('experiments/city-02c/evidence/world-history.json', OriginWorld), city02d: await r('experiments/city-02d/evidence/world-history.json', GenesisOriginWorld), city02e: await r('experiments/city-02e/evidence/world-history.json', StudioWorld) };
check('regression', 'earlier worlds are unchanged: PLAY-01E aa1a5d19, CITY-01 6b657cc9, CITY-02A d584373f, CITY-02B 5cba09d4, CITY-02C ebeab1d2, CITY-02D 2978ecb4, CITY-02E be02a65e', out.regression.playE === 'aa1a5d19' && out.regression.city01 === '6b657cc9' && out.regression.city02a === 'd584373f' && out.regression.city02b === '5cba09d4' && out.regression.city02c === 'ebeab1d2' && out.regression.city02d === '2978ecb4' && out.regression.city02e === 'be02a65e', out.regression);
out.finalHash = saved.resultHash; out.performance.heapMB = Math.round(process.memoryUsage().heapUsed / 1048576);
await mkdir('experiments/city-02f/evidence', { recursive: true });
await writeFile('experiments/city-02f/evidence/founding-evidence.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-02f/evidence/world-history.json', JSON.stringify(saved, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify({ perf: out.performance, final: out.finalHash, packets: out.packets.chunks, bytes: out.packets.bytes }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
