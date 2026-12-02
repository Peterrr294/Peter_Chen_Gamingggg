// A City of Cities — EXPLORE-01 Node feasibility gate (before any browser work).
// Usage: node --max-old-space-size=8192 scripts/verify-explore-01-gate.mjs   (do not edit sources while it runs)
// Demonstrates on seed 6202 (Manhattan origin, Manhattan + Venice collection, the ORIGIN-04 growth options):
//   G1 directions reveal different conditions   G2 a player-selected region grows deterministically (overriding the scheduler)
//   G3 a chosen crossing changes valid road connectivity (and invalid crossings are refused by the existing bridge rules)
//   G4 two later regions grow from the bridged land without invalid seams   G5 seed + decision history reproduce the world
//   G6 the prototype's composed chain equals WorldContext.generateChunk without a bridge   G7 timing   G8 protected files unchanged
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { ExplorationSession } = await mod('experiments/explorable-world/ExplorationSession.js');
const { cityRoot } = await mod('experiments/city-of-cities/NetworkIntegrity.js');
const out = { task: 'EXPLORE-01 Node feasibility gate', testedAt: new Date().toISOString(), node: process.version, checks: [], timings: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
const O = 'c_-4_0'; const M = 'manhattanGrid';
const BRIDGE_A = { x: -5088, z: 960 }; const BRIDGE_B = { x: -5120, z: 1100 }; // two anchors on the river that splits region (-5, 1)
const WIDE = { x: -4740, z: -20 }; // the river west of the origin, where it is widest
const sigs = s => Object.fromEntries([...s.world.chunks.values()].map(c => [c.chunkId, c.outputs.signatures]));
const strip = x => JSON.parse(JSON.stringify(x, (k, v) => (k === 'ms' || k === 'builtAt' ? undefined : v)));
const timed = (label, r) => { out.timings.push({ label, ms: r.ms, grown: r.grown }); return r; };
const integrity = r => r.event?.networkIntegrity ?? null;

// G1 + G2: what each direction from the origin holds; the player's pick grows where the scheduler would not.
{
  const s = new ExplorationSession();
  const opts = s.options(); out.originOptions = opts;
  const results = {};
  for (const o of opts) { const t = new ExplorationSession(); const r = timed(`origin → ${o.direction}`, t.grow(o)); results[o.direction] = r.grown ? { grown: true, chunkId: r.event.newChunkId, roadKm: r.chunk.outputs.counts.roadKm, buildings: r.chunk.outputs.counts.buildings, dna: r.chunk.outputs.localDNA?.weights } : { grown: false, obstacle: r.obstacle.kind, text: r.obstacle.text }; }
  out.directions = results;
  const distinct = new Set(opts.map(o => JSON.stringify(o.seen))).size; // landform, water share, mean / steepest slope, distance to water
  check('G1 directions from the origin reveal different conditions from the continuous world data (what is seen from the edge differs per direction; at least one direction is blocked by water while others grow)', distinct === opts.length && Object.values(results).some(r => !r.grown && r.obstacle === 'water barrier') && Object.values(results).some(r => r.grown), Object.fromEntries(Object.entries(results).map(([d, r]) => [d, r.grown ? `grows ${r.roadKm} km roads` : r.obstacle])));
  const sched = new ExplorationSession(); const auto = sched.growth.step(); const schedulerCell = auto.event.newChunkId;
  const a = new ExplorationSession().grow({ gx: -3, gy: 0, parentChunkId: O }); const b = new ExplorationSession().grow({ gx: -3, gy: 0, parentChunkId: O });
  check('G2 a player-selected neighbouring region grows deterministically: east (-3, 0) at step 1 (the scheduler would grow ' + schedulerCell + '), twice with identical signatures', a.grown && b.grown && schedulerCell !== 'c_-3_0' && JSON.stringify(a.chunk.outputs.signatures) === JSON.stringify(b.chunk.outputs.signatures), { scheduler: schedulerCell, player: a.event?.newChunkId, buildings: a.chunk?.outputs.signatures.buildings });
}

// The reference journey: south, then west into the land split by a river, with and without the player's bridge.
const journey = bridge => { const s = new ExplorationSession(); const steps = [];
  steps.push(timed('south (-4, 1)', s.grow({ gx: -4, gy: 1, parentChunkId: O })));
  steps.push(timed(`west (-5, 1)${bridge ? ' + bridge' : ''}`, s.grow({ gx: -5, gy: 1, parentChunkId: 'c_-4_1', ...(bridge ? { bridge } : {}) })));
  steps.push(timed('west (-6, 1)', s.grow({ gx: -6, gy: 1, parentChunkId: 'c_-5_1' })));
  return { s, steps }; };
const withA = journey(BRIDGE_A); const without = journey(null);
// G3: the crossing changes connectivity; the rules refuse an invalid crossing; another anchor gives another valid network.
{
  const iA = integrity(withA.steps[1]); const i0 = integrity(without.steps[1]); const bA = withA.steps[1].bridge;
  out.bridgeA = bA; out.integrity = { withBridge: iA && { result: iA.result, rootReachableLengthM: iA.rootReachableLengthM, geographicLengthM: iA.geographicLengthM }, withoutBridge: i0 && { result: i0.result, rootReachableLengthM: i0.rootReachableLengthM, geographicLengthM: i0.geographicLengthM } };
  check('G3a without a bridge region (-5, 1) is accepted with 9.8 km of streets cut off by the river (geographic isolation); with the bridge at the player\'s anchor those streets reach the city root',
    i0?.result === 'acceptedWithGeographicIsolation' && i0.geographicLengthM > 9000 && iA && iA.geographicLengthM === 0 && iA.rootReachableLengthM > i0.rootReachableLengthM + 9000, out.integrity);
  check('G3b the bridge obeys the generator\'s bridge rules: one water crossing, span ≤ 80 m (grid limit), grade ≤ 6 %, deck within 12 m of the anchor, joined to the street network on both banks',
    bA?.status === 'built' && bA.bridge.spanM <= 80 && bA.bridge.grade <= 0.06 && bA.bridge.anchorOffsetM <= 12 && bA.runs.filter(r => r.water).length === 1, bA && { span: bA.bridge.spanM, grade: bA.bridge.grade, offset: bA.bridge.anchorOffsetM, joined: bA.joinedPieceM });
  const wide = new ExplorationSession(); const before = JSON.stringify(sigs(wide)); const rw = timed('west (-5, 0) + bridge on the wide river', wide.grow({ gx: -5, gy: 0, parentChunkId: O, bridge: WIDE }));
  const land = new ExplorationSession(); land.grow({ gx: -4, gy: 1, parentChunkId: O }); const rl = land.grow({ gx: -5, gy: 1, parentChunkId: 'c_-4_1', bridge: { x: -5400, z: 700 } });
  out.refused = { wide: rw.bridge, land: rl.bridge };
  check('G3c invalid crossings are refused with their reason and change nothing: the wide river west of the origin (span over 80 m) and an anchor on dry land',
    !rw.grown && rw.obstacle.kind === 'bridge refused' && /at most 80 m/.test(rw.bridge.reason) && JSON.stringify(sigs(wide)) === before && rl.bridge?.status === 'refused', { wide: rw.bridge?.reason, land: rl.bridge?.reason });
  const withB = new ExplorationSession(); withB.grow({ gx: -4, gy: 1, parentChunkId: O }); const rB = timed('west (-5, 1) + bridge B', withB.grow({ gx: -5, gy: 1, parentChunkId: 'c_-4_1', bridge: BRIDGE_B }));
  out.bridgeB = rB.bridge;
  check('G3d the anchor matters: a second valid anchor builds another bridge and another network (different network and building signatures), also root-connected',
    rB.grown && rB.bridge?.status === 'built' && rB.chunk.outputs.signatures.network !== withA.steps[1].chunk.outputs.signatures.network && integrity(rB)?.geographicLengthM === 0, { A: withA.steps[1].chunk.outputs.signatures.network, B: rB.chunk?.outputs.signatures.network, spanB: rB.bridge?.bridge?.spanM });
}
// G4: two later regions inherit the bridged land; seams valid; without the bridge the same growth fails.
{
  const s = withA.s; const r3 = withA.steps[2];
  // Every option that grows from the bridged land (c_-5_1 or its descendants) is tried; a blocked one changes nothing.
  const lineage = new Set(['c_-5_1', ...(r3.grown ? [r3.event.newChunkId] : [])]); const tries = []; let r4 = null;
  for (const o of s.options().filter(x => lineage.has(x.parentChunkId) && x.status === 'eligible' && !(x.gx === -6 && x.gy === 1))) {
    const r = timed(`${o.direction} (${o.gx}, ${o.gy}) from ${o.parentChunkId}`, s.grow(o)); tries.push({ cell: [o.gx, o.gy], from: o.parentChunkId, grown: r.grown, why: r.grown ? null : r.obstacle.reason });
    if (r.grown) { r4 = r; break; }
  }
  out.continuationTries = tries;
  const later = [r3, r4].filter(Boolean);
  const reach = cityRoot(s.world, M).reach;
  const reached = later.filter(r => r.grown).map(r => r.event.newChunkId).filter(id => [...reach].some(k => k.startsWith(`${id}:`)));
  const seams = later.filter(r => r.grown).flatMap(r => r.event.conflicts.map(c => ({ region: r.event.newChunkId, with: c.with, geometry: c.geometry, hydrology: c.hydrology, roads: c.roads })));
  out.continued = { regions: later.map(r => r.grown ? r.event.newChunkId : r.obstacle.kind), seams };
  const parentSeams = seams.filter(x => (x.region === 'c_-6_1' && x.with === 'c_-5_1') || (x.region === r4?.event?.newChunkId && x.with === 'c_-6_1'));
  check('G4a two later regions grow from the bridged land, both reached from the city root',
    later.length === 2 && later.every(r => r.grown) && reached.length === 2, out.continued.regions);
  check('G4b no invalid seam on their shared edges: terrain continuous (no cliff), water continuous, roads paired with their parent',
    seams.length > 0 && seams.every(x => x.geometry !== 'cliff' && x.hydrology === 'continuous') && parentSeams.length === 2 && parentSeams.every(x => x.roads.paired >= 1), seams.map(x => `${x.region}|${x.with}: ${x.geometry}, water ${x.hydrology}, roads ${x.roads.paired} paired / ${x.roads.unpaired} unpaired`));
  const f = without.steps[2];
  check('G4c the decision matters later: without the bridge, the same west step (-6, 1) fails because its streets are cut off behind the river', !f.grown && f.obstacle.kind === 'cut off behind', f.obstacle?.text);
}
// G5: seed + decision history → the same world (failed attempts included).
{
  const s = withA.s; s.grow({ gx: -5, gy: 0, parentChunkId: O, bridge: WIDE }); // a refused decision is part of the history too
  const decisions = JSON.parse(JSON.stringify(s.decisions));
  const t0 = Date.now(); const rep = ExplorationSession.replay(decisions); const ms = Date.now() - t0;
  const same = JSON.stringify(sigs(rep)) === JSON.stringify(sigs(s)) && JSON.stringify(strip(rep.world.growth.history)) === JSON.stringify(strip(s.world.growth.history)) && JSON.stringify(rep.decisions.map(d => d.result)) === JSON.stringify(s.decisions.map(d => d.result)) && JSON.stringify(strip(rep.world.growth.roadAttempts)) === JSON.stringify(strip(s.world.growth.roadAttempts));
  out.decisions = decisions;
  check('G5 seed 6202 + the decision history (JSON) rebuild the same world: every region signature, the growth history, the failed attempts and each decision\'s result', same, { decisions: decisions.length, regions: rep.world.chunks.size, replayS: +(ms / 1000).toFixed(1) });
}
// G6: the prototype's own copy of the chain (used for bridge regions) equals WorldContext.generateChunk.
{
  const a = new ExplorationSession(); const b = new ExplorationSession(); b.world.composeAll = true;
  const plan = [{ gx: -4, gy: 1, parentChunkId: O }, { gx: -3, gy: 0, parentChunkId: O }, { gx: -5, gy: 1, parentChunkId: 'c_-4_1' }];
  for (const p of plan) { a.grow(p); b.grow(p); }
  const out1 = [...a.world.chunks.values()].map(c => strip(c.outputs)); const out2 = [...b.world.chunks.values()].map(c => strip(c.outputs));
  check('G6 with no bridge, the prototype\'s composed chain gives outputs identical to WorldContext.generateChunk (3 growth regions, all outputs except timings)', JSON.stringify(out1) === JSON.stringify(out2), `${out1.length} regions`);
}
// G7: timing per decision (Node, single thread; evaluate + generate + commit).
{
  const ms = out.timings.filter(t => t.grown).map(t => t.ms).sort((x, y) => x - y);
  out.timing = { medianMs: ms[Math.floor(ms.length / 2)], maxMs: ms.at(-1), refusedMaxMs: Math.max(...out.timings.filter(t => !t.grown).map(t => t.ms)) };
  check('G7 timing recorded: a grown region takes a median of ≤ 6 s in Node (the browser runs it in a worker)', out.timing.medianMs <= 6000, out.timing);
}
// G8: protected and existing source files unchanged (sha256 against the snapshot taken before EXPLORE-01).
{
  const list = (await readFile(path.join(root, '../_local-snapshots/Gameeeeeeee-2026-11-16-pre-EXPLORE-01/source-hashes.txt'), 'utf8')).trim().split('\n').map(l => l.trim().split(/\s+\*?/));
  const changed = []; for (const [h, f] of list) { const now = createHash('sha256').update(await readFile(path.join(root, f.replace(/^\*/, '')))).digest('hex'); if (now !== h) changed.push(f); }
  check('G8 every existing source file is unchanged (sha256 vs the pre-EXPLORE-01 snapshot: experiments, exhibition, src, scripts, entry pages, Vite and Firebase config)', !changed.length, `${list.length} files, changed: ${changed.length ? changed.join(', ') : 'none'}`);
}
const pass = out.checks.filter(c => c.pass).length; console.log(`${pass} of ${out.checks.length} checks pass.`);
await mkdir(path.join(root, 'experiments/explorable-world/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/explorable-world/evidence/explore-01-gate.json'), JSON.stringify(out, null, 1));
