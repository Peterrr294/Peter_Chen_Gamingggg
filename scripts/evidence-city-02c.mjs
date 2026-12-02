// CITY-02C Node evidence: chunk grid = engine grid, snapped origins, moves, branch, exclusion vs validator, candidate cells,
// convergent ranking with four origins, encounter without fusion, determinism, undo, regression.
// Run with the bundled Node:  .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02c.mjs
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { OriginWorld } from '../experiments/city-02c/OriginWorld.js';
import { CELL_M, cellOf, anchorOf, spacingCheck, forbiddenCells, RULES } from '../experiments/city-02c/placementRules.js';
import { CHUNK_SIZE } from '../experiments/city-of-cities/originConfig.js';
import { WorldContext } from '../experiments/city-of-cities/WorldContext.js';
import { GridWorld } from '../experiments/city-02b/GridWorld.js';
import { GenesisWorld } from '../experiments/city-02a/GenesisWorld.js';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';

const out = { task: 'CITY-02C grid-locked origins and convergent growth (Node evidence)', node: process.version, checks: [], scenario: [], performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t); const mem = () => Math.round(process.memoryUsage().heapUsed / 1048576);

// ---------- A. the placement grid is the engine's growth-chunk grid ----------
const wc = new WorldContext({ worldSeed: 6202 }); const pts = [];
for (let i = 0; i < 2000; i++) { const x = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 9000, z = (Math.sin(i * 78.233) * 12345.678 % 1) * 9000; pts.push({ x, z }); }
for (const k of [-3, -1, 0, 1, 2]) for (const e of [-512, 512, -511.999, 511.999]) pts.push({ x: k * 1024 + e, z: k * 1024 - e });
const mismatch = pts.filter(p => { const a = cellOf(p), b = wc.worldToCell(p.x, p.z); return a.gx !== b.gx || a.gy !== b.gy; });
check('grid-equals-chunks', `the placement grid equals the authoritative growth-chunk grid: cell size ${CELL_M} m = CHUNK_SIZE ${CHUNK_SIZE} m, the same index conversion as WorldContext.worldToCell on ${pts.length} points incl. cell boundaries`, CELL_M === CHUNK_SIZE && wc.chunkSize === CELL_M && mismatch.length === 0, { mismatch: mismatch.slice(0, 5) });

// ---------- B. snapped origins, moves, branch ----------
const W = new OriginWorld({ worldSeed: 6202 }); const H = []; const A = a => { const t = performance.now(); const r = W.apply(a); H.push({ kind: a.kind, a, accepted: r.accepted, reason: r.reason ?? null, hash: r.stateHash, ms: ms(t) }); return r; };
A({ kind: 'plant', dna: 'manhattanGrid', gx: -2, gy: 0 }); A({ kind: 'plant', dna: 'veniceWaterNetwork', gx: 3, gy: 1 });
const o2 = W.origins[1]; const id2 = o2.id;
const m1 = A({ kind: 'move', originId: id2, gx: 2, gy: 1 }); const m2 = A({ kind: 'move', originId: id2, gx: 2, gy: 0 }); const m3 = A({ kind: 'move', originId: id2, gx: 3, gy: 1 }); const m4 = A({ kind: 'move', originId: id2, gx: 2, gy: 0 });
const hBad = W.stateHash(); const bad = A({ kind: 'move', originId: id2, gx: 0, gy: 0 }); // inside Manhattan's exclusion
check('move-repeat', 'a planted origin moves repeatedly between valid chunks, keeping its id and DNA; each move is an atomic recorded event', m1.accepted && m2.accepted && m3.accepted && m4.accepted && W.origins[1].id === id2 && W.origins[1].dna === 'veniceWaterNetwork' && W.history.filter(h => h.kind === 'move').length === 4, W.history.filter(h => h.kind === 'move').map(h => h.detail));
check('invalid-move', 'an invalid move is refused and changes nothing (world hash and origin cell unchanged)', !bad.accepted && W.stateHash() === hBad && W.origins[1].cell.gx === 2 && W.origins[1].cell.gy === 0, bad.reason);
A({ kind: 'plant', dna: 'manhattanGrid', gx: -1, gy: -4 }); A({ kind: 'plant', dna: 'veniceWaterNetwork', gx: 3, gy: 4 });
let t = performance.now(); A({ kind: 'found', originId: 'origin-1' }); out.performance.foundManhattanMs = ms(t); t = performance.now(); A({ kind: 'found', originId: 'origin-2' }); out.performance.foundVeniceMs = ms(t);
const same = A({ kind: 'found', originId: 'origin-3' });
const g = W.world; const core = id => g.chunks.get(g.cities.get(id).originChunkId);
check('snapped', 'every origin anchor is its chunk centre; founded cores are generated in exactly that chunk; the DNA field uses the same anchor', W.origins.every(o => o.x === o.cell.gx * CELL_M && o.z === o.cell.gy * CELL_M) && core('manhattanGrid').chunkId === 'c_-2_0' && core('veniceWaterNetwork').chunkId === 'c_2_0' && W.session.field.sources.every(s => s.x % CELL_M === 0 && s.z % CELL_M === 0), W.origins.map(o => ({ id: o.id, cell: o.cell, anchor: [o.x, o.z], founded: o.founded })));
const hFounded = W.stateHash(); const mf = A({ kind: 'move', originId: 'origin-1', gx: -3, gy: 0 });
check('founded-locked', 'a founded city is never translated: the move is refused, nothing changes; a second same-DNA city stays PLANTED with the engine reason', !mf.accepted && /not translated/.test(mf.reason) && W.stateHash() === hFounded && !same.accepted && /keys a city by its DNA/.test(same.reason), { move: mf.reason, sameDNA: same.reason });
const B = W.branch();
check('branch', 'Branch plan creates a new plan with the same origins and cells, all PLANTED and movable; the founded world is untouched', B.origins.length === 4 && B.origins.every((o, i) => !o.founded && o.cell.gx === W.origins[i].cell.gx && o.cell.gy === W.origins[i].cell.gy) && B.apply({ kind: 'move', originId: 'origin-1', gx: -3, gy: 0 }).accepted && W.stateHash() === hFounded);

// ---------- C. exclusion visualisation == validator ----------
const cells = W.originCells(); const brute = { manhattanGrid: 0, veniceWaterNetwork: 0 }; let disagree = 0;
for (const dna of ['manhattanGrid', 'veniceWaterNetwork']) { const f = forbiddenCells(cells, dna); for (let gx = -12; gx <= 12; gx++) for (let gy = -12; gy <= 12; gy++) { const v = spacingCheck(cells, dna, gx, gy); if (!v.ok) brute[dna]++; if (v.ok === f.has(`${gx},${gy}`)) disagree++; } }
const one = [{ id: 'o', dna: 'manhattanGrid', gx: 0, gy: 0 }]; const fs = forbiddenCells(one, 'manhattanGrid'), fd = forbiddenCells(one, 'veniceWaterNetwork');
const has = (f, x, z) => f.has(`${x},${z}`);
const shape = { sameDNA: fs.size, differentDNA: fd.size, diag22: [has(fs, 2, 2), has(fd, 2, 2)], c30: [has(fs, 3, 0), has(fd, 3, 0)], c32: [has(fs, 3, 2), has(fd, 3, 2)], c33: [has(fs, 3, 3), has(fd, 3, 3)], c40: [has(fs, 4, 0), has(fd, 4, 0)], edgeSnap: [cellOf({ x: 2.5 * 1024, z: 0 }), cellOf({ x: 2.5 * 1024 - 0.001, z: 0 })] };
check('exclusion', 'the drawn forbidden cells are exactly the cells the commit rejects for spacing (0 disagreements on 2 x 625 cells); the 5 x 5 square is complete; the different-DNA 4,096 m rule adds 20 cells (45 in total), same-DNA adds none (25)', disagree === 0 && shape.sameDNA === 25 && shape.differentDNA === 45 && shape.diag22.every(Boolean) && shape.c30.join() === 'false,true' && shape.c32.join() === 'false,true' && shape.c33.join() === 'false,false' && shape.c40.join() === 'false,false', { disagree, brute, shape });
const dg = { diag22: spacingCheck(one, 'manhattanGrid', 2, 2).reasons, diag33diff: spacingCheck(one, 'veniceWaterNetwork', 3, 3), c32diff: spacingCheck(one, 'veniceWaterNetwork', 3, 2).reasons };
out.exclusion = { shape, cases: dg };

// ---------- D/E. candidate chunks and convergent ranking ----------
t = performance.now(); const cm = W.candidates('manhattanGrid'); out.performance.candidatesFirstMs = ms(t); t = performance.now(); W.candidates('manhattanGrid'); out.performance.candidatesCachedMs = +(performance.now() - t).toFixed(3);
const cv = W.candidates('veniceWaterNetwork'); const pm = cm.list.find(c => c.preferred), pv = cv.list.find(c => c.preferred);
const keys = new Set(cm.list.flatMap(c => Object.keys(c)));
check('candidates-cells', 'candidates are integer chunk cells adjacent to the city, 2-4 of them, carrying only evaluation data (no terrain samples, roads, parcels or buildings)', cm.list.length >= 2 && cm.list.length <= 4 && cm.list.every(c => Number.isInteger(c.gx) && Number.isInteger(c.gy)) && !['roads', 'parcels', 'buildings', 'terrain', 'height'].some(k => keys.has(k)), { keys: [...keys], list: cm.list.map(c => [c.gx, c.gy, c.progressM]) });
check('prefer-toward', 'each city prefers the eligible chunk with the largest progress toward its nearest unencountered origin; the other eligible chunks stay selectable', pm && pm.progressM > 0 && cm.target.id === 'origin-2' && pv && pv.progressM > 0 && cv.target.id === 'origin-1' && cm.list.length > 1, { manhattan: { target: cm.target, list: cm.list.map(c => [c.gx, c.gy, c.progressM, c.preferred]) }, venice: { target: cv.target, list: cv.list.map(c => [c.gx, c.gy, c.progressM, c.preferred]) } });
out.scenario.push({ step: 'after founding', hash: W.stateHash(), manhattan: { target: cm.target, preferred: pm }, venice: { target: cv.target, preferred: pv }, rejected: { manhattan: cm.rejected, venice: cv.rejected } });
const h0 = W.stateHash(); const nonCand = A({ kind: 'grow', city: 'manhattanGrid', gx: -2, gy: 3 });
check('blocked', 'a chunk that is not an evaluated candidate cannot be grown (no bypass of terrain or network rules)', !nonCand.accepted && W.stateHash() === h0, nonCand.reason);
// follow the preferred chunks until the two founded cities meet
const growPreferred = city => { const cs = W.candidates(city); const c = cs.list.find(x => x.preferred); if (!c) { out.scenario.push({ step: `${city}: no eligible chunk`, rejected: cs.rejected }); return null; } const tg = performance.now(); const r = A({ kind: 'grow', city, gx: c.gx, gy: c.gy }); out.scenario.push({ step: `${city} grows preferred (${c.gx}, ${c.gy})`, accepted: r.accepted, reason: r.reason ?? null, why: c.why, target: cs.target?.id ?? null, blocked: cs.rejected.map(x => [x.gx, x.gy, x.status]), hash: W.stateHash(), ms: ms(tg) }); return r; };
let met = null; for (let i = 0; i < 10 && !met; i++) { growPreferred(i % 2 ? 'veniceWaterNetwork' : 'manhattanGrid'); met = W.encounters().find(e => e.adjacent); }
const after = W.candidates('manhattanGrid'); out.scenario.push({ step: 'after encounter', encounters: W.encounters(), encounterLog: W.encounterLog, manhattanTarget: after.target, manhattanPreferred: after.list.find(c => c.preferred) });
check('encounter-no-fusion', 'when the territories touch, the encounter is recorded with its context and explicitly reports that mixed-DNA reconciliation is not attempted (no fusion, no hybrid region)', met && W.encounterLog.length > 0 && W.encounterLog.every(e => /not attempted/.test(e.fusion)) && [...W.world.chunks.values()].every(c => !c.outputs?.hybrid), { encounters: W.encounters(), log: W.encounterLog });
check('retarget', 'after meeting Venice, Manhattan no longer pursues it: its target becomes the nearest unencountered origin (a planted origin), deterministically', after.target && after.target.id !== 'origin-2' && after.targets.every(x => x.id !== 'origin-2'), { target: after.target, targets: after.targets });
const W2 = OriginWorld.replay(W.export()); const again = W2.candidates('manhattanGrid');
check('four-origins-deterministic', 'with four origins (two founded, two planted), targets, ranking and preferred chunks are identical in a replayed world', JSON.stringify(again.list) === JSON.stringify(after.list) && JSON.stringify(again.targets) === JSON.stringify(after.targets), { targets: after.targets.map(x => [x.id, x.distanceM]) });
// ---------- determinism, undo ----------
const saved = W.export(); out.history = saved; t = performance.now(); const R = OriginWorld.replay(saved); out.performance.replayMs = ms(t);
check('replay', 'the configuration and events (plants, moves, founds, grows) replay to the identical world', R.stateHash() === saved.resultHash, { events: saved.history.length, hash: saved.resultHash });
t = performance.now(); const U = W.undo(); out.performance.undoMs = ms(t);
check('undo', 'Undo restores the exact previous world', U.world.stateHash() === saved.history.at(-2).resultHash);
const Um = OriginWorld.replay(saved, { upTo: 6 }).undo().world; // undo the fourth move
check('undo-move', 'undoing a move returns the origin to its previous chunk exactly', Um.origins[1].cell.gx === 3 && Um.origins[1].cell.gy === 1 && Um.stateHash() === saved.history[4].resultHash);

// ---------- regression ----------
const e1 = new HybridSession({ worldSeed: 6202, originDNA: 'manhattanGrid' });
const r1 = ComposerSession.replay(JSON.parse(await readFile('experiments/city-01/evidence/world-a-history.json', 'utf8'))).stateHash();
const r2 = GenesisWorld.replay(JSON.parse(await readFile('experiments/city-02a/evidence/world-history.json', 'utf8'))).stateHash();
const r3 = GridWorld.replay(JSON.parse(await readFile('experiments/city-02b/evidence/world-history.json', 'utf8'))).stateHash();
out.regression = { playE: e1.initialHash, city01: r1, city02a: r2, city02b: r3 };
check('regression', 'protected and previous worlds are unchanged: PLAY-01E aa1a5d19, CITY-01 6b657cc9, CITY-02A d584373f, CITY-02B 5cba09d4', e1.initialHash === 'aa1a5d19' && r1 === '6b657cc9' && r2 === 'd584373f' && r3 === '5cba09d4', out.regression);
out.steps = H; out.performance.heapMB = mem();
await mkdir('experiments/city-02c/evidence', { recursive: true });
await writeFile('experiments/city-02c/evidence/origin-evidence.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-02c/evidence/world-history.json', JSON.stringify(saved, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
console.log(JSON.stringify({ perf: out.performance, scenario: out.scenario.map(s => [s.step, s.accepted ?? '', s.why ?? '', s.hash ?? '']), hist: saved.history.map(h => [h.index, h.kind, h.resultHash]) }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
void anchorOf; void RULES;
