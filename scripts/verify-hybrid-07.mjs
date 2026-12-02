// A City of Cities — HYBRID-07 Spatial Urban DNA Mixing: verification.
// Node: baseline compatibility, three DNA experiments in ONE area under ONE density field (A Manhattan-dominant, B
// Venice-dominant, C spatially mixed), infrastructure unchanged, validity, locality, trait separation (buildings-only /
// lots-only), DNA vs density independence (storey height), determinism, snapshot regeneration, performance.
// Browser: paint with the real Edit DNA brush (no generation while painting), Apply, scenarios, Compare, Restore / Verify,
// Save / Load state, density edit holding DNA, Undo / Reset, edit modes, timings, screenshots.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-07.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const evidence = path.join(evDir, 'hybrid-07.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-07');
const out = { task: 'HYBRID-07 Spatial Urban DNA Mixing', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, contextFor, studyWindow, clearUrbanCache, BASELINE, STUDY } = G;
const N = await mod('experiments/hybrid-dual-mobility/dnaField.js'); const D = await mod('experiments/hybrid-dual-mobility/densityField.js');
const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const { draftKey } = await mod('experiments/hybrid-dual-mobility/editModel.js');

// ---------- Inputs ----------
const win = studyWindow();
const K = { points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] }; const C1 = { C1: { anchor: { x: 1950, z: 925 } } };
const DEN = [{ x: 1925, z: 960, r: 120, s: 0.3 }]; // the SAME density field in every experiment
const base = { ...BASELINE, canal: K, bridgeEdits: C1, density: DEN };
// one area: a 3 × 3 brush pattern (45 m spacing, radius 60 m, full strength) over the Manhattan / Venice district edge
const PTS = []; for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) PTS.push({ x: 1880 + 45 * i, z: 915 + 45 * j, i, j });
const pattern = f => PTS.map(p => ({ x: p.x, z: p.z, r: 60, s: f(p.i, p.j), t: 'a' }));
const DNA = { A: pattern(() => 1), B: pattern(() => -1), C: pattern((i, j) => ((i + j) % 2 ? -1 : 1)) };
const region = N.normalizeDna(DNA.A); // the influence area (union of the nine discs) is the same for A, B and C
const phi = contextFor(STUDY, K).exact.phi;
const run = (dna, opts = {}) => { const t = Date.now(); const r = generateHybrid({ ...base, dna, ...opts }); r.exactConflicts = S.exactConflicts(r.render, phi); r.wallMs = Date.now() - t; return r; };
out.inputs = { worldSeed: STUDY.worldSeed, canal: K, bridgeEdits: C1, density: DEN, dna: DNA, rules: N.DNA_RULES };

// ---------- N1 compatibility ----------
const prev = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-regression-after-05-1.json'), 'utf8')).node.A.signatures;
const prev06 = JSON.parse(await readFile(path.join(evDir, 'hybrid-06.json'), 'utf8'));
clearUrbanCache(); const P0 = generateHybrid({ ...BASELINE, canal: K, bridgeEdits: C1 }); const P06 = generateHybrid({ ...BASELINE, canal: K, bridgeEdits: C1, density: prev06.inputs.strokes.B });
const O = run(null); const Oempty = run([]);
check('N1 · no DNA strokes = the earlier cities exactly: HYBRID-05.1 scenario A and HYBRID-06 experiment B signatures unchanged; an empty stroke list is the same input; DNA does not enter earlier draft keys and a DNA key never equals a density key', J(P0.signatures) === J(prev) && P06.signatures.buildings === prev06.checks.find(c => c.name.startsWith('N7')).detail.match(/"B":"(\w+)"/)[1] && J(Oempty.signatures) === J(O.signatures) && J(Oempty.input) === J(O.input) && draftKey(BASELINE.controlPoints, 'grid', C1, K, DEN, []) === draftKey(BASELINE.controlPoints, 'grid', C1, K, DEN) && draftKey(BASELINE.controlPoints, 'grid', C1, K, null, DEN) !== draftKey(BASELINE.controlPoints, 'grid', C1, K, DEN), J({ P0: P0.signatures, O: O.signatures }));

// ---------- Experiments ----------
const A = run(DNA.A); const B = run(DNA.B); const C = run(DNA.C);
clearUrbanCache(); const Afull = run(DNA.A); clearUrbanCache(); const Cfull = run(DNA.C); run(null);
const same = (x, y) => x.signatures.network === y.signatures.network && x.signatures.blocks === y.signatures.blocks && J(x.bridges.map(b => [b.id, b.deck])) === J(y.bridges.map(b => [b.id, b.deck])) && x.validity.geometry.waterAreaM2 === y.validity.geometry.waterAreaM2 && x.validity.geometry.navigableCanalM === y.validity.geometry.navigableCanalM && J(x.render.edges) === J(y.render.edges) && J(x.render.blocks) === J(y.render.blocks);
const clean = r => r.valid && r.exactConflicts.roadSamplesInWater === 0 && r.exactConflicts.buildingsInWater === 0 && Object.values(r.validity.roadSamplesInsideBuildings).reduce((s, v) => s + v, 0) === 0 && r.validity.geometry.roadCanalCrossings === 0 && r.validity.geometry.selfIntersectingParcels === 0 && r.metrics.zeroAreaParcels === 0;
check('N2 · infrastructure fixed: land roads (render edges), canals, water, bridges, bridge approaches and block boundaries identical to the baseline O in A, B and C; every city valid (no building in water or on a road, no invalid lot)', same(O, A) && same(O, B) && same(O, C) && [O, A, B, C].every(clean), J({ network: [O, A, B, C].map(r => r.signatures.network), buildings: [O, A, B, C].map(r => r.signatures.buildings) }));
const cen = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
const bkey = b => b.polygon.map(p => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`).join('|'); const pkey = p => p.polygon.map(q => `${Math.round(q.x * 10)},${Math.round(q.z * 10)}`).join('|');
const changes = (a, b) => {
  const ka = new Map(a.render.buildings.map(x => [bkey(x), x])); const kb = new Map(b.render.buildings.map(x => [bkey(x), x]));
  const removed = [...ka.values()].filter(x => !kb.has(bkey(x))); const added = [...kb.values()].filter(x => !ka.has(bkey(x))); const heightOnly = [...ka.values()].filter(x => kb.has(bkey(x)) && Math.abs(kb.get(bkey(x)).height - x.height) > 0.01);
  const out1 = list => list.filter(x => !N.inDnaInfluence(region, cen(x.polygon))); const edge = x => { const c = cen(x.polygon); return Math.round(Math.min(...region.map(s => Math.hypot(c.x - s.x, c.z - s.z) - s.r))); };
  const la = new Map(a.render.parcels.map(p => [pkey(p), p])); const lb = new Map(b.render.parcels.map(p => [pkey(p), p]));
  const lotsRemoved = a.render.parcels.filter(p => !lb.has(pkey(p))); const lotsAdded = b.render.parcels.filter(p => !la.has(pkey(p)));
  const idKept = [...la.entries()].filter(([k, p]) => lb.has(k) && !N.inDnaInfluence(region, cen(p.polygon))).every(([k, p]) => lb.get(k).id === p.id);
  const idChangedInside = [...la.entries()].filter(([k, p]) => lb.has(k) && lb.get(k).id !== p.id).length;
  const outsideAll = [...out1(removed), ...out1(added)];
  const blockOf = new Map([...a.render.parcels, ...b.render.parcels].map(p => [p.id, p.blockId])); const inside = p => N.inDnaInfluence(region, cen(p.polygon)); const changedBlocks = new Set([...lotsRemoved, ...lotsAdded].filter(inside).map(p => p.blockId));
  const lotsOutside = [...lotsRemoved, ...lotsAdded].filter(p => !inside(p));
  const hOut = out1(heightOnly);
  return { removed: removed.length, added: added.length, heightOnly: heightOnly.length, outside: { removed: out1(removed).length, added: out1(added).length, inChangedBlocks: outsideAll.filter(x => changedBlocks.has(blockOf.get(x.parcelId))).length, lotsInChangedBlocks: lotsOutside.filter(p => changedBlocks.has(p.blockId)).length, lots: lotsOutside.length, blocks: [...new Set([...outsideAll, ...hOut].map(x => blockOf.get(x.parcelId)))], heightOnly: hOut.length, heightOnlyInChangedBlocks: hOut.filter(x => changedBlocks.has(blockOf.get(x.parcelId))).length, maxBeyondEdgeM: Math.max(0, ...outsideAll.map(edge)), heightOnlyMaxBeyondEdgeM: Math.max(0, ...hOut.map(edge)) }, lots: { removed: lotsRemoved.length, added: lotsAdded.length, outside: lotsRemoved.filter(p => !N.inDnaInfluence(region, cen(p.polygon))).length + lotsAdded.filter(p => !N.inDnaInfluence(region, cen(p.polygon))).length }, unchangedLotIdsKept: idKept, sameShapeNewIdInside: idChangedInside };
};
const M = r => N.morphologyMetrics(r.render, { region, phi, axisDeg: O.input.axisDeg });
// DNA weight of every building in the area (the rule the building was generated with)
const lotOf = r => new Map(r.render.parcels.map(p => [p.id, p])); const ruleW = (st, lot) => { const c = cen(lot.polygon); return N.buildingWeight(st, lot.zone === 'manhattan' ? 1 : 0, c.x, c.z); };
const weights = (r, dna) => { const st = N.normalizeDna(dna); const L = lotOf(r); const l = r.render.buildings.filter(b => N.inDnaInfluence(region, cen(b.polygon))).map(b => ruleW(st, L.get(b.parcelId))); return { venice: l.filter(w => w === 0).length, mixed: l.filter(w => w > 0 && w < 1).length, manhattan: l.filter(w => w === 1).length, mean: +(l.reduce((s, w) => s + w, 0) / Math.max(1, l.length)).toFixed(3) }; };
out.experiments = { O: { metrics: M(O), weights: weights(O, []), ms: O.ms }, A: { metrics: M(A), weights: weights(A, DNA.A), changes: changes(O, A), ms: A.ms, fullWallMs: Afull.wallMs }, B: { metrics: M(B), weights: weights(B, DNA.B), changes: changes(O, B), ms: B.ms }, C: { metrics: M(C), weights: weights(C, DNA.C), changes: changes(O, C), ms: C.ms, fullWallMs: Cfull.wallMs } };
out.experiments.AvsB = changes(B, A);
const e = out.experiments; const m = k => e[k].metrics;
check('N3 · A (Manhattan-dominant) changes real geometry in the area: Manhattan lots (wider, fewer), fewer and larger buildings, taller (more floors and FAR) and taller storeys than O; the building rules are mostly Manhattan', m('A').parcels < m('O').parcels && m('A').meanFootprintM2 > m('O').meanFootprintM2 && m('A').meanFloors > m('O').meanFloors && m('A').far > m('O').far && m('A').meanStoreyM > m('O').meanStoreyM && e.A.weights.manhattan > e.A.weights.venice + e.A.weights.mixed && e.A.changes.added > 0, J({ O: m('O'), A: m('A'), weights: e.A.weights }));
check('N4 · B (Venice-dominant) in the same area: lower (floors, FAR), lower storeys, shallower footprints than O; Venice lots everywhere (the baseline lot grain), so the lots are unchanged; the building rules are mostly Venice', m('B').meanFloors < m('O').meanFloors && m('B').far < m('O').far && m('B').meanStoreyM < m('O').meanStoreyM && m('B').meanFootprintM2 <= m('O').meanFootprintM2 && e.B.changes.lots.removed === 0 && e.B.changes.lots.added === 0 && e.B.weights.venice + e.B.weights.mixed > e.B.weights.manhattan, J({ B: m('B'), weights: e.B.weights, changes: e.B.changes }));
check('N5 · C (spatially mixed, alternating toward Manhattan / Venice on a 45 m pattern) produces Venice, Manhattan AND intermediate (blended) rules inside the same area, and its metrics lie between A and B', e.C.weights.mixed > 0 && e.C.weights.venice > 0 && e.C.weights.manhattan > 0 && ['meanFloors', 'far', 'meanStoreyM'].every(k => m('C')[k] < m('A')[k] && m('C')[k] > m('B')[k]), J({ C: m('C'), weights: e.C.weights }));
check('N6 · locality and stable identity: B changes nothing outside the area; for A and C every change outside the area (new / removed footprint, changed lot, height-only change) lies in a block that also has changed lots INSIDE the area (block-local propagation of the shared generators: lots of one block share one depth field, and height is scaled by the largest lot of the block); no change in any other block; every unchanged lot outside the area keeps its parcel id', e.B.changes.outside.removed + e.B.changes.outside.added + e.B.changes.outside.heightOnly === 0 && ['A', 'C'].every(k => { const o = e[k].changes.outside; return o.inChangedBlocks === o.removed + o.added && o.heightOnlyInChangedBlocks === o.heightOnly && o.lotsInChangedBlocks === o.lots; }) && ['A', 'B', 'C'].every(k => e[k].changes.unchangedLotIdsKept), J({ A: e.A.changes, B: e.B.changes, C: e.C.changes }));
// trait separation
const Tb = run(DNA.A.map(s => ({ ...s, t: 'b' }))); const Tl = run(DNA.A.map(s => ({ ...s, t: 'l' })));
out.traits = { buildingsOnly: { metrics: M(Tb), ms: Tb.ms, parcelsSame: Tb.signatures.parcels === O.signatures.parcels }, lotsOnly: { metrics: M(Tl), ms: Tl.ms, parcelsSame: Tl.signatures.parcels === A.signatures.parcels } };
check('N7 · traits are separable: "buildings only" keeps the lots of O exactly (lots reused, buildings regenerated) but takes the Manhattan building rule (taller, taller storeys); "lots only" makes exactly the lots of A but keeps the baseline building rule (storey height of O on the same lots)', Tb.signatures.parcels === O.signatures.parcels && Tb.ms.lotsReused === true && Tb.signatures.buildings !== O.signatures.buildings && M(Tb).meanStoreyM > m('O').meanStoreyM && Tl.signatures.parcels === A.signatures.parcels && Tl.signatures.buildings !== A.signatures.buildings && M(Tl).meanStoreyM < m('A').meanStoreyM, J(out.traits));
// DNA vs density: storey height is a DNA trait the density field never touches
const storeys = r => r.render.buildings.filter(b => N.inDnaInfluence(region, cen(b.polygon)) && b.floors).map(b => +(b.height / b.floors).toFixed(4));
const exactStorey = (r, dna) => { const st = N.normalizeDna(dna); const L = lotOf(r); return r.render.buildings.filter(b => b.floors).every(b => Math.abs(b.height / b.floors - N.mixRule(ruleW(st, L.get(b.parcelId))).floorHeight) < 1e-6); };
const sameLotStorey = (r1, r2) => { const a = new Map(r1.render.buildings.filter(b => b.floors).map(b => [b.parcelId, b.height / b.floors])); let n = 0; let diff = 0; for (const b of r2.render.buildings) if (b.floors && a.has(b.parcelId)) { n += 1; if (Math.abs(a.get(b.parcelId) - b.height / b.floors) > 1e-6) diff += 1; } return { n, diff }; };
const DEN2 = [{ x: 1925, z: 960, r: 120, s: 0.9 }]; const A2 = generateHybrid({ ...base, density: DEN2, dna: DNA.A });
const storeyStats = l => ({ min: Math.min(...l), max: Math.max(...l), distinct: new Set(l).size });
out.dnaVsDensity = { storeyHeightM: { O: storeyStats(storeys(O)), A: storeyStats(storeys(A)), B: storeyStats(storeys(B)), C: storeyStats(storeys(C)), A_denser: storeyStats(storeys(A2)) }, densityA: J(A.input.density), densityA2: J(A2.input.density), dnaA2: J(A2.input.dna) === J(A.input.dna), floorsA: m('A').meanFloors, floorsA2: M(A2).meanFloors, sameLotStoreyAvsA2: sameLotStorey(A, A2), sameLotStoreyAvsB: sameLotStorey(A, B) };
check('N8 · DNA, not density: with the density field held constant, the storey height of each building is the floor height of its DNA rule (Venice 3.3 m … Manhattan 3.6 m, blended in C); changing only the density (0.3 → 0.9) changes the floors but no storey height and not the DNA input', J(A.input.density) === J(B.input.density) && J(B.input.density) === J(C.input.density) && [[O, []], [A, DNA.A], [B, DNA.B], [C, DNA.C], [A2, DNA.A]].every(([r, d]) => exactStorey(r, d)) && out.dnaVsDensity.storeyHeightM.B.min < out.dnaVsDensity.storeyHeightM.A.max && out.dnaVsDensity.storeyHeightM.C.distinct > 2 && J(A2.input.dna) === J(A.input.dna) && M(A2).meanFloors > m('A').meanFloors && out.dnaVsDensity.sameLotStoreyAvsA2.diff === 0 && out.dnaVsDensity.sameLotStoreyAvsA2.n > 1000 && out.dnaVsDensity.sameLotStoreyAvsB.diff > 0, J(out.dnaVsDensity));
// determinism
const shuffled = run([...DNA.C].reverse()); const again = run(DNA.C);
check('N9 · deterministic: strokes in another order, a repeated Apply and the reused-blocks path vs a full generation give identical signatures and render geometry', J(shuffled.signatures) === J(C.signatures) && J(again.render) === J(C.render) && J(Afull.render) === J(A.render) && J(Cfull.render) === J(C.render) && J(Afull.signatures) === J(A.signatures), J({ A: A.signatures.buildings, C: C.signatures.buildings }));
const snap = S.scenarioSnapshot({ experiment: 'HYBRID-05', controlPoints: C.input.controlPoints, preset: C.input.preset, bridgeEdits: C.input.bridgeEdits, canal: C.input.canal, density: D.normalizeDensity(C.input.density), dna: N.normalizeDna(C.input.dna) }, C, { id: 'C', label: 'C', route: S.landRoute(C.render), win });
const regen = generateHybrid({ controlPoints: snap.controlPoints, preset: snap.preset, bridgeEdits: snap.bridgeEdits, canal: snap.canal, density: snap.density, dna: snap.dna, reuseUrban: false });
const oldSnap = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-B.json'), 'utf8'));
check('N10 · scenario snapshot carries the DNA strokes (Save State field `dna` and the effective input); regenerating it from scratch gives the same city; a HYBRID-05 scenario file without DNA still has the same draft key', J(snap.dna) === J(N.normalizeDna(DNA.C)) && J(snap.scenario.effectiveInput.dna) === J(N.normalizeDna(DNA.C)) && J(regen.signatures) === J(C.signatures) && S.geometryHash(regen.render) === snap.scenario.geometryHash && draftKey(oldSnap.controlPoints, oldSnap.preset, oldSnap.bridgeEdits, oldSnap.canal, oldSnap.density ?? null, oldSnap.dna ?? null) === draftKey(oldSnap.controlPoints, oldSnap.preset, oldSnap.bridgeEdits, oldSnap.canal), J(snap.dna));
// performance
run(null); const t0 = Date.now(); const Tb2 = run(DNA.B.map(s => ({ ...s, t: 'b' }))); const tB2 = Date.now() - t0;
out.performance = { fullMs: [Afull.wallMs, Cfull.wallMs], dnaApplyReusedMs: [A.ms.total, B.ms.total, C.ms.total], buildingsOnlyMs: [Tb.ms.total, Tb2.ms.total], buildingsOnlyWallMs: tB2, lotsReused: [Tb.ms.lotsReused, Tb2.ms.lotsReused] };
check('N11 · Apply duration: a DNA Apply reuses the cached blocks (lots + buildings regenerated, ≤ a full generation); a buildings-only DNA Apply also reuses the lots (well under half a full generation)', A.ms.reusedUrban && B.ms.reusedUrban && C.ms.reusedUrban && Math.max(A.ms.total, B.ms.total, C.ms.total) <= Math.max(Afull.wallMs, Cfull.wallMs) && Tb2.ms.lotsReused && Tb2.ms.total < 0.5 * Math.min(Afull.wallMs, Cfull.wallMs), J(out.performance));

// Protected files.
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const mm = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return mm && { hash: mm[1], file: mm[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · shared generators (building, parcel, block, network, rules), Twin World, film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-07)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4274; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.browser = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const ctxOpts = { viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 };
  const page = await (await browser.newContext(ctxOpts)).newPage();
  page.on('pageerror', x => errors.push(x.message)); page.on('console', x => { if (x.type() === 'error') errors.push(x.text()); });
  await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, dna: window.__hybrid.dna, density: window.__hybrid.density, scenarios: window.__hybrid.scenarios, compare: window.__hybrid.compare, timing: window.__hybrid.timing, applyEnabled: window.__hybrid.applyEnabled, busy: window.__hybrid.busy, status: window.__hybrid.status, mode: window.__hybrid.mode }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const setRange = (sel, v) => page.evaluate(([q, x]) => { const el = document.querySelector(q); el.value = String(x); el.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty; }, null, { timeout: 120000, polling: 25 });
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 120000, polling: 25 }); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); return Date.now() - t; };
  const shot = async (name, caption, el = null) => { const p = path.join(shots, name); if (el) await page.locator(el).screenshot({ path: p }); else await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-07, world seed 6202, cell (2, 1), canal K1, C1 at (1950, 925), density stroke (1925, 960) r 120 m +0.3 in every scenario; ${caption}` }; };
  const save = async n => { await page.click('#scSave'); await page.waitForFunction(k => window.__hybrid.scenarios.length === k, n, { timeout: 30000 }); };
  const clickAll = async (list, mode) => { for (const s of list) { await page.click(mode(s)); const q = await scr(s); await page.mouse.click(q.x, q.y); await page.waitForTimeout(60); } };
  // base design O (K1 + C1 + the density field), no DNA
  await page.evaluate(s => window.__hybrid.loadState(s), { controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: C1, canal: K, density: DEN }); await settled(); await applyNow();
  const sO = await hy();
  check('B1 · page O = Node O (density field, no DNA)', J(sO.applied.signatures) === J(O.signatures), J(sO.applied.signatures));
  // A: Edit DNA, toward Manhattan, radius 60 m, strength 1, nine clicks
  await page.click('#modeDna'); await page.waitForTimeout(150); await page.click('#gMan'); await setRange('#gRadius', 60); await setRange('#gStrength', 1); await page.waitForTimeout(50);
  const sigBefore = (await hy()).applied.signatures; await clickAll(DNA.A, () => '#gMan'); await page.waitForTimeout(200); const sP = await hy();
  await shot('hybrid-07-brush-debug.png', 'Edit DNA · toward Manhattan (r 60 m, strength 1), nine clicks over the district edge: draft preview (lots coloured by their Manhattan weight), nothing generated yet');
  check('B2 · painting stores world-space DNA strokes and shows a lightweight preview (lots whose rule changes) without generating anything (applied city unchanged, worker idle, density draft unchanged)', J(sP.dna.draft) === J(N.normalizeDna(DNA.A)) && sP.dna.preview.lots > 0 && !sP.busy && J(sP.applied.signatures) === J(sigBefore) && sP.applyEnabled && J(sP.density.draft) === J(D.normalizeDensity(DEN)), J({ preview: sP.dna.preview, paintMs: sP.dna.paintMs.slice(0, 3) }));
  const applyA = await applyNow(); const sA = await hy(); await save(1);
  check('B3 · Apply regenerates through the worker (blocks reused) = Node A; roads / water / bridges and the density input unchanged', J(sA.applied.signatures) === J(A.signatures) && sA.applied.ms.reusedUrban === true && sA.applied.signatures.network === O.signatures.network && J(sA.applied.input.density) === J(O.input.density), `Apply ${applyA} ms (worker ${sA.applied.ms.total} ms)`);
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-07-a-manhattan-after.png', 'A · Manhattan-dominant DNA in the area (nine strokes toward Manhattan), View mode');
  // B: Reset to Baseline over the nine points, then toward Venice
  await page.click('#modeDna'); await page.waitForTimeout(150); await clickAll(DNA.A, () => '#gReset'); const sR0 = await hy();
  await clickAll(DNA.B, () => '#gVen'); const applyB = await applyNow(); const sB = await hy(); await save(2);
  check('B4 · Reset to Baseline removes the strokes under the brush (draft empty); toward Venice → Apply = Node B', sR0.dna.draft.length === 0 && J(sB.applied.signatures) === J(B.signatures), `Apply ${applyB} ms`);
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-07-b-venice-after.png', 'B · Venice-dominant DNA in the same area (nine strokes toward Venice), View mode, same camera');
  // C: alternating pattern
  await page.click('#modeDna'); await page.waitForTimeout(150); await page.click('#gClear'); await clickAll(DNA.C, s => (s.s > 0 ? '#gMan' : '#gVen')); const applyC = await applyNow(); const sC = await hy(); await save(3);
  check('B5 · Clear + alternating toward Manhattan / toward Venice clicks → Apply = Node C', J(sC.applied.signatures) === J(C.signatures), `Apply ${applyC} ms`);
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-07-c-mixed-after.png', 'C · spatially mixed DNA in the same area (alternating strokes on a 45 m pattern), View mode, same camera');
  // density edit while DNA is held: DNA draft must not change
  await page.click('#modeDensity'); await page.waitForTimeout(150); await page.click('#dUp'); await setRange('#dRadius', 60); await setRange('#dStrength', 0.6); const q0 = await scr({ x: 2100, z: 1000 }); await page.mouse.click(q0.x, q0.y); await page.waitForTimeout(150); const sDen = await hy();
  const applyDen = await applyNow(); const sDen2 = await hy();
  check('B6 · a density edit holds the DNA: painting density leaves the DNA draft as it is; after Apply the DNA input is still C\'s and only the density input changed', J(sDen.dna.draft) === J(N.normalizeDna(DNA.C)) && J(sDen2.applied.input.dna) === J(N.normalizeDna(DNA.C)) && J(sDen2.applied.input.density) !== J(sC.applied.input.density), `Apply ${applyDen} ms`);
  await page.click('#undo'); await page.waitForTimeout(300); const sU = await hy();
  // baseline O as scenario D (reference)
  await page.click('#modeDna'); await page.click('#gClear'); await applyNow(); await save(4); const sD = await hy();
  // Compare
  await page.click('#scCompare'); await page.waitForTimeout(150);
  const cmp = async (a, b) => { await page.evaluate(([x, y]) => { window.__hybrid.showScenario(x); window.__hybrid.setReference(y); }, [a, b]); await page.waitForTimeout(200); return (await hy()).compare.summary; };
  const cAD = await cmp('A', 'D'); await shot('hybrid-07-a-vs-d-compare.png', 'Compare · A (Manhattan-dominant) against the baseline D: new Manhattan lots and buildings only in the area (green new / red removed / amber new height); no road, bridge or water difference');
  const cBD = await cmp('B', 'D'); const cCD = await cmp('C', 'D'); await shot('hybrid-07-c-vs-d-compare.png', 'Compare · C (spatially mixed) against the baseline D');
  await shot('hybrid-07-metrics-debug.png', 'Scenario table: A / B / C / D final metrics incl. DNA strokes, storey height and footprint aspect', '#scMetrics');
  const noNet = s => s.roadM.added.cell === 0 && s.roadM.removed.cell === 0 && !s.bridges.added.length && !s.bridges.removed.length && !s.bridges.moved.length && s.canalM.added === 0;
  check('B7 · Compare: A, B and C against D show real building changes (and for A / C new lots) but no road, bridge or canal difference; D = Node O; the page counts = Node', J(sD.applied.signatures) === J(O.signatures) && [cAD, cBD, cCD].every(noNet) && cAD.buildings.added.cell === e.A.changes.added && cAD.buildings.removed.cell === e.A.changes.removed && cBD.buildings.heightChanged.cell === e.B.changes.heightOnly, J({ AD: cAD.buildings, BD: cBD.buildings, CD: cCD.buildings }));
  // Restore / Verify / Save state → Load
  await page.evaluate(() => window.__hybrid.restoreScenario('B')); await page.waitForTimeout(300); const sRB = await hy();
  await page.evaluate(() => window.__hybrid.verifyScenario('C')); await page.waitForFunction(() => { const s = window.__hybrid.scenarios.find(x => x.id === 'C'); return s.verified && !s.verified.pending; }, null, { timeout: 120000, polling: 50 }); const vC = (await hy()).scenarios.find(x => x.id === 'C').verified;
  const saved = await page.evaluate(() => window.__hybrid.savedState());
  const p2 = await (await browser.newContext(ctxOpts)).newPage(); p2.on('pageerror', x => errors.push(x.message)); await p2.goto(url); await p2.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  await p2.evaluate(s => window.__hybrid.loadState(s), saved); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight, null, { timeout: 120000, polling: 25 }); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const l2 = await p2.evaluate(() => ({ sig: window.__hybrid.applied.signatures, dna: window.__hybrid.dna.applied })); await p2.close();
  check('B8 · Restore B (DNA restored in the draft, nothing to Apply); Verify regenerates C from scratch identically; Save state carries `dna` and Load state + Apply reproduces B in a new page', J(sRB.applied.signatures) === J(B.signatures) && J(sRB.dna.draft) === J(N.normalizeDna(DNA.B)) && !sRB.applyEnabled && vC.same && J(saved.dna) === J(N.normalizeDna(DNA.B)) && J(l2.sig) === J(B.signatures), J({ verify: vC.same, saved: saved.dna?.length, load: l2.sig.buildings }));
  // Undo / Reset and the other edit modes
  await page.click('#modeEdit'); await page.waitForTimeout(150); const pts = sRB.applied.input.controlPoints; const a1 = await scr(pts[1]); const b1 = await scr({ x: pts[1].x + 14, z: pts[1].z - 10 });
  await page.mouse.move(a1.x, a1.y); await page.mouse.down(); for (let i = 1; i <= 8; i += 1) { await page.mouse.move(a1.x + ((b1.x - a1.x) * i) / 8, a1.y + ((b1.y - a1.y) * i) / 8); await page.waitForTimeout(16); } await page.mouse.up(); await settled(); const pv = await page.evaluate(() => window.__hybrid.preview);
  await page.click('#modeCanal'); await page.waitForTimeout(150); const canalOk = (await page.evaluate(() => window.__hybrid.canal)).applied !== null;
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal && !(window.__hybrid.applied.input.dna ?? []).length && !(window.__hybrid.applied.input.density ?? []).length, null, { timeout: 300000, polling: 50 }); const sRe = await hy();
  check('B9 · Undo returns to the previous applied city (C after the density edit); Edit Roads still previews; Edit Canal still has K1; Reset clears DNA, density, canal and edits', J(sU.applied.signatures) === J(C.signatures) && pv.valid && canalOk && sRe.dna.draft.length === 0 && sRe.density.draft.length === 0 && !sRe.applied.input.canal, '');
  const t = sRe.timing; out.browser = { applyA, applyB, applyC, applyDensityHoldingDna: applyDen, applies: t.applies.map(x => x.ms), maxDragFrameMs: t.maxDragFrameMs, paintMs: { max: Math.max(...sRe.dna.paintMs), n: sRe.dna.paintMs.length } };
  check('B10 · performance: DNA Apply ≤ 3 s in the page; painting ≤ 5 ms per stroke; drag frames ≤ 50 ms; no browser errors', applyA <= 3000 && applyB <= 3000 && applyC <= 3000 && Math.max(...sRe.dna.paintMs) <= 5 && (t.maxDragFrameMs ?? 0) < 50 && !errors.length, J({ ...out.browser, errors: errors.slice(0, 2) }));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
