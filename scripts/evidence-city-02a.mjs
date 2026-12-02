// CITY-02A Node evidence: ocean world, seed placement, Terrain Genesis (bounded, validated, reversible, deterministic),
// terrain-to-building sequence, second city, expansion, Growth Tiles, undo/replay, regression of the shared hook.
// Run with the bundled Node:  .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02a.mjs
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { GenesisWorld, OCEAN } from '../experiments/city-02a/GenesisWorld.js';
import { genesisEnvironment, emergenceEvent, affectedCells, reachOf, landShare } from '../experiments/city-02a/genesis.js';
import { terrainOf, withContinuousTerrain } from '../experiments/growing-world/WorldGrowthController.js';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';
import { findCrossings } from '../experiments/seed-terrain/NetworkGenerator.js';
import { validateBuilding } from '../experiments/play-01a/geometry.js';

const out = { task: 'CITY-02A ocean seed germination (Node evidence)', node: process.version, checks: [], terrain: {}, sequence: [], performance: {}, regression: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const ms = t => Math.round(performance.now() - t); const mem = () => Math.round(process.memoryUsage().heapUsed / 1048576);
const SEED = 6202; const M = { dna: 'manhattanGrid', x: -2048, z: 0 }; const V = { dna: 'veniceWaterNetwork', x: 2150, z: 0 };
const sig = (w, gx, gy) => w.run(() => { const t = terrainOf((w.world ?? w.probeWorld).cell(gx, gy), SEED); return { height: t.fields.stats.heightSignature, water: t.fields.stats.waterSignature }; });

// ---------- 1. the initial world is ocean ----------
const W = new GenesisWorld({ worldSeed: SEED }); const e0 = W.env; let water = 0, n = 0;
for (let z = -6656; z < 6656; z += 64) for (let x = -6656; x < 6656; x += 64) { n++; if (e0.point(x, z).water) water++; }
out.terrain.initial = { samples: n, water, key: e0.key, cellSignature: sig(W, -2, 0) };
check('ocean', 'the initial world is calm ocean: every sample of the 13.3 km study extent is water; no land exists before an emergence event', water === n, out.terrain.initial);

// ---------- 2. placement on the ocean ----------
const steps = []; const A = (w, action) => { const t = performance.now(); const r = w.apply(action); steps.push({ kind: action.kind, accepted: r.accepted, reason: r.reason ?? null, hash: r.stateHash, ms: ms(t) }); return r; };
const p1 = A(W, { kind: 'plant', ...M });
const bad = { near: W.validateSeed({ dna: V.dna, x: 0, z: 0 }), sameDNA: W.validateSeed({ dna: M.dna, x: 4000, z: 4000 }), unsupported: W.validateSeed({ dna: 'chicagoGrid', x: 2600, z: 3000 }), outside: W.validateSeed({ dna: V.dna, x: 6500, z: 0 }), diagonal: W.validateSeed({ dna: V.dna, x: -2048 + 2700, z: 2700 }) };
const p2 = A(W, { kind: 'plant', ...V });
out.placement = Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, v.reasons]));
check('placement', 'seeds are planted on the ocean; too-close (2,048 m), diagonal too-close (3,818 m), duplicate DNA, unavailable DNA and out-of-extent seeds are refused with reasons', p1.accepted && p2.accepted && Object.values(bad).every(v => !v.ok && v.reasons.length) && /3,818 m/.test(bad.diagonal.reasons.join(' ')) && /not an available/.test(bad.unsupported.reasons.join(' ')), out.placement);

// ---------- 3. Terrain Genesis: one real, bounded, deterministic local land emergence ----------
const before = Object.fromEntries([[-3, 0], [-2, 0], [-1, 0], [-2, 2], [-4, 0], [0, 0]].map(([gx, gy]) => [`c_${gx}_${gy}`, { sig: sig(W, gx, gy), land: landShare(W.env, gx, gy) }]));
let t = performance.now(); const em = A(W, { kind: 'emerge', seedId: 'seed-1' }); out.performance.firstLandCommitMs = ms(t);
const ev = W.emergence[0]; const foot = affectedCells(ev); const footKeys = new Set(foot.map(c => `c_${c.gx}_${c.gy}`));
const after = Object.fromEntries(Object.keys(before).map(k => { const [gx, gy] = k.slice(2).split('_').map(Number); return [k, { sig: sig(W, gx, gy), land: landShare(W.env, gx, gy) }]; }));
out.terrain.emergence1 = { event: ev, reachM: reachOf(ev), footprint: foot, landKm2: em.event.detail.landKm2, cells: Object.fromEntries(Object.keys(before).map(k => [k, { inFootprint: footKeys.has(k), landBefore: +before[k].land.toFixed(3), landAfter: +after[k].land.toFixed(3), heightBefore: before[k].sig.height, heightAfter: after[k].sig.height }])) };
const changedIn = Object.keys(before).filter(k => footKeys.has(k)).every(k => before[k].sig.height !== after[k].sig.height && after[k].land > before[k].land);
const unchangedOut = Object.keys(before).filter(k => !footKeys.has(k)).every(k => before[k].sig.height === after[k].sig.height && before[k].sig.water === after[k].sig.water);
check('emergence-real', 'emergence changes the authoritative terrain the generators read (terrainOf height and water signatures of every footprint cell change; land appears), and nothing outside its bounded footprint changes', em.accepted && changedIn && unchangedOut && after['c_-2_0'].land >= OCEAN.foundingLandShare, out.terrain.emergence1);
const again = genesisEnvironment(SEED, [emergenceEvent(SEED, 1, { centre: { x: M.x, z: M.z }, seedId: 'seed-1', reason: 'germination of the Manhattan seed' })]);
check('emergence-deterministic', 'the same World Seed and event give the identical event id, terrain key and samples', again.key === W.env.key && again.elevation(-2100, 133) === W.env.elevation(-2100, 133), { key: W.env.key });
// bounded: mask is exactly zero beyond the reach
let leak = 0; for (let a = 0; a < 360; a += 3) { const x = M.x + Math.cos(a * Math.PI / 180) * (reachOf(ev) + 0.5), z = M.z + Math.sin(a * Math.PI / 180) * (reachOf(ev) + 0.5); if (W.env.maskAt(x, z) !== 0) leak++; }
check('emergence-bounded', `the event's influence is exactly zero beyond its reach (${Math.round(reachOf(ev))} m) on 120 probe directions`, leak === 0);

// ---------- 4. terrain-to-building sequence on the new land ----------
t = performance.now(); const f1 = A(W, { kind: 'found', seedId: 'seed-1' }); out.performance.foundManhattanMs = ms(t);
const val = (w, id) => w.run(() => { const g = w.session.growth; const L = g.layers.get(id); const roads = L.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const parcels = g.parcelsOf(id).parcels; const blds = g.buildingsOf(id).buildings; const byId = new Map(parcels.map(p => [p.id, p])); let invalid = 0; for (const b of blds) if (!validateBuilding(b, byId.get(b.parcelId), (L.worldTerrain ?? L.terrain).fields).ok) invalid++; const wetRoad = roads.filter(e => e.points.some(p => w.env.point(p.x, p.z).elevation < -1)).length; return { streets: roads.length, blocks: L.city.blocks.blocks.length, parcels: parcels.length, buildings: blds.length, invalid, crossings: findCrossings(roads).length, noFrontage: parcels.filter(p => !(p.frontages ?? []).length).length, roadPointsInDeepWater: wetRoad, chunkHeight: w.world.chunks.get(id).outputs.signatures.height }; });
out.sequence.push({ city: 'Manhattan', ...f1.event.detail, validity: val(W, 'c_-2_0') });
const vm = out.sequence[0].validity;
check('found-on-land', 'Manhattan is generated on the emerged land by the shared pipeline: roads, blocks, parcels and buildings; 0 crossings, every building valid (incl. shoreline), every parcel fronts a street; the region was generated from the emerged terrain', f1.accepted && vm.streets > 20 && vm.buildings > 100 && vm.invalid === 0 && vm.crossings === 0 && vm.noFrontage === 0 && vm.chunkHeight === after['c_-2_0'].sig.height, vm);
const f0 = (() => { const w = new GenesisWorld({ worldSeed: SEED }); w.apply({ kind: 'plant', ...M }); return w.apply({ kind: 'found', seedId: 'seed-1' }); })();
check('no-city-on-ocean', 'a city cannot be founded before its land has emerged', !f0.accepted, f0.reason);

// ---------- 5. second independent origin ----------
const coreSig = JSON.stringify(W.world.chunks.get('c_-2_0').outputs.signatures);
t = performance.now(); A(W, { kind: 'emerge', seedId: 'seed-2' }); const f2 = A(W, { kind: 'found', seedId: 'seed-2' }); out.performance.foundVeniceMs = ms(t);
out.sequence.push({ city: 'Venice', ...f2.event.detail, validity: val(W, 'c_2_0') });
check('second-city', 'a second, independent Venice origin germinates and is founded with its own DNA; the Manhattan region is unchanged', f2.accepted && W.world.cities.size === 2 && f2.event.detail.canals >= 0 && out.sequence[1].validity.invalid === 0 && JSON.stringify(W.world.chunks.get('c_-2_0').outputs.signatures) === coreSig, out.sequence[1]);

// ---------- 6. committed-cell protection ----------
const keyBefore = W.env.key; const intrude = W.addEmergence(emergenceEvent(SEED, 99, { centre: { x: -1200, z: 300 }, reason: 'test: overlaps a committed region' }));
check('protect-committed', 'an emergence event that would reach a committed region is refused, and the terrain stays exactly as it was', !intrude.accepted && W.env.key === keyBefore, intrude.reason);

// ---------- 7. expansion: frontier land, then one region through the session's own growth ----------
t = performance.now(); const x1 = A(W, { kind: 'expand', city: 'manhattanGrid' }); out.performance.expandMs = ms(t);
const xd = x1.event?.detail;
out.sequence.push({ city: 'Manhattan expansion', emergence: xd?.emergence, growth: xd?.growth, validity: xd ? val(W, xd.growth.chunkId) : null });
check('expand', 'expansion: new land emerges only outside committed regions (their terrain verified unchanged), then the city grows one region on it through the real growth validator', x1.accepted && xd.emergence.committedChecked.length > 0 && xd.emergence.committedChecked.every(c => c.before === c.after) && JSON.stringify(W.world.chunks.get('c_-2_0').outputs.signatures) === coreSig && out.sequence[2].validity.invalid === 0, { emergence: xd?.emergence?.committedChecked, growth: xd?.growth });

// ---------- 8. Growth Tiles ----------
const tiles = W.tiles(); out.tiles = tiles.counts;
const tileOk = tiles.urban.every(u => W.committedCells().some(c => Math.abs((u.i + .5) * 256 - c.gx * 1024) <= 640 && Math.abs((u.j + .5) * 256 - c.gy * 1024) <= 640)) && tiles.frontier.every(f => !W.env.point((f.i + .5) * 256, (f.j + .5) * 256).water);
check('growth-tiles', '256 m Growth Tiles are derived from committed buildings (urban) and adjacent land (frontier); they never alter geometry', tiles.counts.urban > 0 && tiles.counts.frontier > 0 && tileOk, tiles.counts);

// ---------- 9. determinism, replay, undo ----------
const saved = W.export(); out.history = saved;
t = performance.now(); const R = GenesisWorld.replay(saved); out.performance.replayMs = ms(t);
check('replay', 'the exported history (seed, origins, genesis events, city events) replays to the identical world, event by event', R.stateHash() === saved.resultHash, { result: saved.resultHash });
const W2 = new GenesisWorld({ worldSeed: SEED }); for (const s of saved.history) { const { index, id, parentHash, resultHash, detail, ...a } = s; void index; void id; void parentHash; void resultHash; void detail; W2.apply(a); }
check('deterministic', 'a fresh world given the same actions produces the same hash after every event', JSON.stringify(W2.history.map(h => h.resultHash)) === JSON.stringify(saved.history.map(h => h.resultHash)), saved.history.map(h => h.resultHash));
t = performance.now(); const u = W.undo(); out.performance.undoMs = ms(t);
check('undo', 'Undo of the expansion restores the exact previous world (hash), including the terrain without the frontier land', u.world.stateHash() === saved.history.at(-2).resultHash && u.world.env.key === genesisEnvironment(SEED, saved.emergence.slice(0, -1)).key, { now: u.world.stateHash(), expected: saved.history.at(-2).resultHash });
const U2 = GenesisWorld.replay(saved, { upTo: 2 }); const s0 = sig(U2, -2, 0); const U3 = GenesisWorld.replay(saved, { upTo: 3 }); const U3u = U3.undo().world;
check('emergence-reversible', 'undoing an emergence returns the footprint terrain to its exact previous signature', JSON.stringify(sig(U3u, -2, 0)) === JSON.stringify(s0) && JSON.stringify(s0) !== JSON.stringify(sig(U3, -2, 0)));

// ---------- 10. regression of the shared terrain hook ----------
check('hook-scoped', 'outside a Terrain Genesis scope terrainOf reads the original continuous terrain (the scope does not leak)', (() => { const t1 = terrainOf(W.probeWorld.cell(-4, 0), SEED).fields.stats.heightSignature; const t2 = withContinuousTerrain(W.env, () => terrainOf(W.probeWorld.cell(-4, 0), SEED)).fields.stats.heightSignature; return t1 !== t2 && terrainOf(W.probeWorld.cell(-4, 0), SEED).fields.stats.heightSignature === t1; })());
t = performance.now(); const e1 = new HybridSession({ worldSeed: 6202, originDNA: 'manhattanGrid' }); out.regression.playE = { initialHash: e1.initialHash, ms: ms(t) };
const cityA = JSON.parse(await readFile('experiments/city-01/evidence/world-a-history.json', 'utf8')); t = performance.now(); const C = ComposerSession.replay(cityA); out.regression.city01 = { resultHash: C.stateHash(), ms: ms(t) };
check('regression', 'existing worlds are unchanged: PLAY-01E initial hash aa1a5d19 and the CITY-01 world A history replays to 6b657cc9', e1.initialHash === 'aa1a5d19' && C.stateHash() === '6b657cc9', out.regression);
out.steps = steps; out.performance.heapMB = mem(); out.performance.timings = W.timings;
await mkdir('experiments/city-02a/evidence', { recursive: true });
await writeFile('experiments/city-02a/evidence/genesis-evidence.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-02a/evidence/world-history.json', JSON.stringify(saved, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); console.log(JSON.stringify({ steps, perf: { ...out.performance, timings: undefined }, tiles: out.tiles }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
