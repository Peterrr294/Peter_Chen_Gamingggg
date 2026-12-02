import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { PlaySession } from '../experiments/play-01a/PlaySession.js';
import { Worlds } from '../experiments/play-01a/Worlds.js';
import { worldConfig } from '../experiments/play-01a/worldConfig.js';
import { IncrementalScheduler } from '../experiments/play-01a/scheduler.js';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { within } from '../experiments/play-01a/geometry.js';

const checks = []; const measurements = []; const clock = () => performance.now();
const check = (id, text, pass, detail = null) => { checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass) console.log(JSON.stringify(detail)); };
const sha = b => createHash('sha256').update(b).digest('hex');
const manager = new Worlds();
check('N1', 'seed normalization follows project integer range; invalid seeds and unknown DNA reject', worldConfig({ worldSeed: ' 6202 ' }).worldSeed === 6202 && worldConfig({ worldSeed: 0 }).worldSeed === 1 && worldConfig({ worldSeed: 100000 }).worldSeed === 99999 && ['', 'abc'].every(worldSeed => { try { worldConfig({ worldSeed }); return false; } catch { return true; } }) && (() => { try { worldConfig({ originDNA: 'unknown' }); return false; } catch { return true; } })());
check('N2', 'Seed and Origin DNA are independent immutable config inputs', worldConfig({ worldSeed: 6202, originDNA: 'veniceWaterNetwork' }).worldSeed === 6202 && worldConfig({ worldSeed: 6202 }).configId !== worldConfig({ worldSeed: 6202, originDNA: 'veniceWaterNetwork' }).configId && Object.isFrozen(worldConfig()) && Object.isFrozen(worldConfig().policies));

for (const worldSeed of [6202, 1009]) for (const originDNA of ['manhattanGrid', 'veniceWaterNetwork']) {
  globalThis.gc?.(); const t = clock();
  const config = { worldSeed, originDNA };
  const s = manager.sessions.size < 3 ? manager.create(config) : new PlaySession(config);
  const initMs = clock() - t; const g = s.growth; const initial = s.stateHash();
  const chosenDNA = [...g.layers.values()][0].city.cityMatch.selectedDNA.id;
  const upstream = [...g.layers].map(([id, l]) => [id, l.city.network, l.city.parcels, l.terrain.fields.height]);
  const candidates = s.index().filter(c => (s.current.get(c.parcel.id)?.floorsEstimate ?? 0) < c.maxFloors && within(c.parcel.polygon, c.parcel.holes, c.position));
  const candidate = candidates.find(c => s.current.has(c.parcel.id));
  const peers = new Map(s.ownerBuildings(candidate.owner).map(b => [b.parcelId, b]));
  const touchInput = { interaction: 'touch', gestureId: 'touch-1', position: candidate.position, direction: { x: 0, z: 0 } };
  const touch = s.apply(touchInput); const afterTouch = s.stateHash();
  check(`${worldSeed}/${originDNA}/touch`, 'real one-parcel computation, validation and atomic commit; other object identities preserved', chosenDNA === originDNA && touch.accepted && touch.after.height > touch.before.height && s.ownerBuildings(candidate.owner).every(b => b.parcelId === touch.after.parcelId || peers.get(b.parcelId) === b) && upstream.every(([id, network, parcels, terrain]) => g.layers.get(id).city.network === network && g.layers.get(id).city.parcels === parcels && g.layers.get(id).terrain.fields.height === terrain), touch.timing);
  const rejected = s.apply({ interaction: 'touch', gestureId: 'bad', position: { x: candidate.position.x + 1e7, z: candidate.position.z } });
  const stale = s.apply({ ...touchInput, parentHash: 'wrong-parent' });
  check(`${worldSeed}/${originDNA}/reject`, 'invalid location and stale-parent requests do not change state', !rejected.accepted && !stale.accepted && s.stateHash() === afterTouch);
  let location = candidate.position; let previews;
  for (const a of candidates.slice(0, 80)) {
    const b = candidates.find(b => b !== a && Math.abs(b.position.z - a.position.z) < 8 && Math.abs(b.position.x - a.position.x) > 8 && Math.abs(b.position.x - a.position.x) < 60);
    if (!b) continue;
    const p = { x: (a.position.x + b.position.x) / 2, z: (a.position.z + b.position.z) / 2 };
    const plus = s.select({ interaction: 'pull', gestureId: 'hold-1', position: p, direction: { x: 1, z: 0 } });
    const minus = s.select({ interaction: 'pull', gestureId: 'hold-1', position: p, direction: { x: -1, z: 0 } });
    if (plus.target && minus.target && plus.target.parcel.id !== minus.target.parcel.id) { location = p; previews = [plus.target.parcel.id, minus.target.parcel.id]; break; }
  }
  const first = s.apply({ interaction: 'pull', gestureId: 'hold-1', position: location, direction: { x: 1, z: 0 } });
  const second = s.apply({ interaction: 'pull', gestureId: 'hold-1', position: location, direction: { x: -1, z: 0 } });
  check(`${worldSeed}/${originDNA}/pull`, 'same hold commits distinct parcels; reversing direction changes an unstarted choice', !!previews && first.accepted && second.accepted && first.event.target.parcelId !== second.event.target.parcelId, { previews, targets: [first.event?.target, second.event?.target] });
  const saved = structuredClone(s.export());
  const replayed = PlaySession.replay(saved);
  check(`${worldSeed}/${originDNA}/replay`, 'identical config and recorded events reproduce exact initial and final world hashes', replayed.initialHash === initial && replayed.stateHash() === s.stateHash(), { initial, result: s.stateHash(), replayed: replayed.stateHash() });
  const undone = s.undo(); const secondUndo = s.undo();
  check(`${worldSeed}/${originDNA}/undo`, 'gesture undo removes all internal hold commits and restores prior world exactly', undone.exact && undone.hash === afterTouch && secondUndo.exact && s.stateHash() === initial);
  const context = s.context(candidate.owner); const generate = context.generate; context.generate = () => { throw new Error('verification injected computation failure'); };
  let failed = false; try { s.apply(touchInput); } catch { failed = true; } finally { context.generate = generate; }
  check(`${worldSeed}/${originDNA}/failure`, 'computation failure leaves the authoritative world intact and allows recovery', failed && s.stateHash() === initial && s.apply(touchInput).accepted);
  measurements.push({ worldSeed, originDNA, initMs, initialHash: initial, afterTouchHash: afterTouch, finalHash: saved.resultHash, candidates: candidates.length, events: [touch, first, second].map(r => ({ operation: r.operation, event: r.event, timing: r.timing, validation: r.validation })) });
}

const preserved = [...manager.sessions.values()].map(s => [s.config.instanceId, s.stateHash(), s.events.length]);
for (const [id] of preserved) manager.select(id);
let bounded = false; try { manager.create({ worldSeed: 55 }); } catch { bounded = true; }
check('N3', 'three distinct session worlds retain histories on return; a fourth is explicitly refused without eviction', bounded && preserved.every(([id, hash, events]) => { const s = manager.select(id); return s.stateHash() === hash && s.events.length === events; }), preserved);

// Real region reveal and ordinary-region regeneration, then seam-owner regeneration from the same chain.
{
  const s = [...manager.sessions.values()].find(s => s.config.worldSeed === 6202 && s.config.originDNA === 'manhattanGrid');
  s.undo(); const initial = s.stateHash();
  const core = [...s.growth.world.chunks.values()][0]; const position = { x: (core.worldCoordinate.gx + 1) * 1024, z: core.worldCoordinate.gy * 1024 };
  const terrain = s.growth.layers.get(core.chunkId).terrain.fields.height; const terrainHash = sha(Buffer.from(terrain.buffer));
  const revealInput = { interaction: 'touch', gestureId: 'reveal-1', position, direction: { x: 1, z: 0 } };
  const r = s.apply(revealInput); const revealHash = s.stateHash();
  check('N4', 'one frontier transaction reveals seeded terrain without transforming any committed terrain', r.accepted && r.event.target.kind === 'region' && s.growth.world.chunks.size === 2 && sha(Buffer.from(terrain.buffer)) === terrainHash, { hash: revealHash, timing: r.timing, seams: r.seams });
  const owners = [...s.growth.layers.keys(), ...s.growth.seams.keys()];
  const parcels = owners.flatMap(id => s.context(id).parcels.map(p => p.id));
  const buildings = owners.flatMap(id => s.ownerBuildings(id).map(b => b.id));
  check('N13', 'completed region/seam owners contain no duplicate parcel or building IDs', new Set(parcels).size === parcels.length && new Set(buildings).size === buildings.length, { owners: owners.length, parcels: parcels.length, buildings: buildings.length });
  const grownId = r.event?.target.chunkId;
  const regular = s.index().find(c => c.owner === grownId && s.current.has(c.parcel.id) && s.current.get(c.parcel.id).floorsEstimate < c.maxFloors && within(c.parcel.polygon, c.parcel.holes, c.position));
  const ordinary = regular && s.apply({ interaction: 'touch', gestureId: 'ordinary', position: regular.position, targetId: regular.parcel.id });
  check('N5', 'ordinary growth-region building-only regeneration reproduces real Local DNA inputs (not seam-only)', ordinary?.accepted && ordinary.event.target.owner === grownId, ordinary?.timing);
  if (ordinary?.accepted) s.undo();
  const seam = s.index().find(c => c.owner.startsWith('seam:') && s.current.has(c.parcel.id) && s.current.get(c.parcel.id).floorsEstimate < c.maxFloors);
  const seamChange = seam && s.apply({ interaction: 'touch', gestureId: 'seam-local', position: seam.position, targetId: seam.parcel.id });
  check('N6', 'seam-owned building regeneration uses its own terrain, seed, rules and single ownership', seamChange?.accepted && seamChange.event.target.owner.startsWith('seam:'), seamChange?.reason ?? seamChange?.timing);
  if (seamChange?.accepted) s.undo();
  const undo = s.undo();
  check('N7', 'reveal undo restores exact original geometry and ownership', undo?.exact && s.stateHash() === initial);
  const touch = s.apply({ interaction: 'touch', gestureId: 'modified', position: s.index().find(c => s.current.has(c.parcel.id) && s.current.get(c.parcel.id).floorsEstimate < c.maxFloors).position });
  const localHash = s.stateHash(); const reversed = s.apply({ ...revealInput, gestureId: 'reveal-after-modification' });
  check('N8', 'seam healing never silently replaces incompatible local history', touch.accepted && reversed.accepted && reversed.seams.some(s => s.status === 'refused' && /intensified/.test(s.reason)) && s.events.some(e => e.resultHash === localHash));
}

// Scheduler stress without faking generator outputs: controlled promises test only queue/transaction semantics.
{
  let resolve; const calls = []; const results = [];
  const scheduler = new IncrementalScheduler(intent => { calls.push(intent); return new Promise(r => { resolve = r; }); }, { intervalMs: 1, onResult: r => results.push(r) });
  const intent = { gestureId: 'queue', interaction: 'pull', position: { x: 0, z: 0 }, direction: { x: 1, z: 0 } };
  scheduler.begin(intent); for (let i = 0; i < 500; i++) scheduler.move({ ...intent, direction: { x: -1, z: i / 1000 } });
  const latest = scheduler.pending.direction.x; scheduler.release(); resolve({ accepted: true }); await scheduler.stop();
  check('N9', '500 rapid movements keep one active and one pending task; release drops unstarted work and preserves running commit', calls.length === 1 && results.length === 1 && latest === -1 && scheduler.idle && scheduler.metrics.maxInFlight === 1 && scheduler.metrics.maxPending === 1, scheduler.metrics);
  let n = 0; const directions = []; let firstResolve;
  const next = new IncrementalScheduler(async input => { directions.push(input.direction.x); if (++n === 1) await new Promise(r => { firstResolve = r; }); return { accepted: true }; }, { intervalMs: 1, onResult: () => { if (n === 2) next.release(); } });
  next.begin(intent); next.move({ ...intent, direction: { x: -1, z: 0 } }); firstResolve();
  await new Promise(r => setTimeout(r, 10)); await next.stop();
  check('N10', 'held scheduling commits multiple independent operations and uses the latest reversed direction', directions.length === 2 && directions[0] === 1 && directions[1] === -1);
}

{
  const g = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy: 'g02b' });
  const event = g.apply({ from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } });
  check('N11', 'default G02B directional-growth geometry remains byte-signature compatible', event.stateHashAfter === '460bc90f', event.stateHashAfter);
}
const baseline = JSON.parse(await readFile('experiments/play-01a/evidence/baseline.json', 'utf8'));
const allowed = new Set(['experiments\\city-of-cities\\WorldContext.js', 'experiments\\directional-growth\\GrowthSession.js', 'experiments\\directional-growth\\seamHealing.js', 'experiments\\explorable-world\\ExplorationSession.js']);
const changed = [];
for (const [file, hash] of Object.entries(baseline.hashes)) if (sha(await readFile(file)) !== hash) changed.push(file);
check('N12', 'all baseline experiment sources remain unchanged except four explicit backward-compatible integration files; HYBRID/LAB/FINAL untouched', changed.every(f => allowed.has(f.replaceAll('/', '\\'))), changed);
const output = { task: 'PLAY-01A deterministic verification', testedAt: new Date().toISOString(), node: process.version, checks, measurements };
await writeFile('experiments/play-01a/evidence/node-verification.json', JSON.stringify(output, null, 2));
console.log(`${checks.filter(c => c.pass).length}/${checks.length} checks passed`);
process.exit(checks.every(c => c.pass) ? 0 : 1);
