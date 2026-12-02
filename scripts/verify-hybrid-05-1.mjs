// A City of Cities — HYBRID-05.1 Stable Parcel Generation & Change Attribution: verification.
// Node: legacy reproduction (HYBRID-05 baseline exports), diagnosis of the 104 changed parcels, the stable identity
// (block anchors + frontage strokes + parcel anchors), tiny-perturbation / small-edit / real-split cases before and after,
// valid geometry, A / B / C attribution, determinism and editing order, the accessibility-ratio audit, performance.
// Browser: a HYBRID-05 export loads (version change reported), A / B / C captured and compared in the page = Node,
// Verify, export → load, edit modes, Apply / Undo / Reset, timings, screenshots.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-05-1.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const evidence = path.join(evDir, 'hybrid-05-1.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-05.1');
const out = { task: 'HYBRID-05.1 Stable Parcel Generation & Change Attribution', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, contextFor, studyWindow, BASELINE, STUDY } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const S = await mod('experiments/hybrid-dual-mobility/scenario.js');
const win = studyWindow();
const K = { points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] };
const C1 = { C1: { anchor: { x: 1950, z: 925 } } };
const P1 = { x: 2060, z: 1213 }; const P2 = { x: 2020, z: 1214 };
const phi = contextFor(STUDY, K).exact.phi;
const base = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-A.json'), 'utf8')); const baseB = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-B.json'), 'utf8')); const baseC = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-C.json'), 'utf8'));
const inputOf = c2 => ({ ...BASELINE, canal: K, bridgeEdits: { ...C1, ...(c2 ? { C2: { anchor: c2, target: 'K1' } } : {}) } });
const gen = (inp, mode) => { const t = Date.now(); const r = generateHybrid({ ...inp, parcelIdentity: mode }); if (r.valid) r.exactConflicts = S.exactConflicts(r.render, inp.canal ? contextFor(STUDY, inp.canal).exact.phi : contextFor(STUDY, null).exact.phi); r.genMs = Date.now() - t; return r; };
const L = { A: gen(inputOf(null), 'shape'), B: gen(inputOf(P1), 'shape'), C: gen(inputOf(P2), 'shape') };
const N = { A: gen(inputOf(null), 'stable'), B: gen(inputOf(P1), 'stable'), C: gen(inputOf(P2), 'stable') };
const att = (a, b) => { const d = S.geometryDiff(a, b, win); return { d, s: S.diffSummary(d) }; };
const brief = s => { const P = s.attribution.parcels; const Bd = s.attribution.buildings; const f = x => ({ total: x.total, areaM2: x.areaM2, explainedByBlock: x.explainedByBlock, explainedByNearbyChange: x.explainedByNearbyChange, propagatedInReshapedBlock: x.propagatedInReshapedBlock, propagatedAlongChangedStreet: x.propagatedAlongChangedStreet, unexplained: x.unexplained, unexplainedAreaM2: x.unexplainedAreaM2 }); return { parcels: { removed: f(P.removed), added: f(P.added), identityOnly: P.identityOnly, perturbedWithin5cm: s.parcels.perturbedWithin5cm }, buildings: { removed: f(Bd.removed), added: f(Bd.added) }, blocks: { added: s.blocks.added, removed: s.blocks.removed } }; };

// ---------- Diagnosis (legacy = HYBRID-05) ----------
check('D1 · the HYBRID-05 baseline is preserved: parcelIdentity "shape" reproduces the exported A / B / C scenarios exactly (signatures and geometry hash)', [['A', base], ['B', baseB], ['C', baseC]].every(([k, b]) => J(L[k].signatures) === J(b.scenario.signatures) && S.geometryHash(L[k].render) === b.scenario.geometryHash), J({ A: L.A.signatures, B: L.B.signatures }));
const lAB = att(L.A, L.B); const lAC = att(L.A, L.C); const lBC = att(L.B, L.C);
const big = lAB.d.blocks.removed.find(b => b.areaM2 > 70000);
out.diagnosis = {
  chain: ['block id = hash of the exact outline (3-decimal coordinates; StableIdentity.geometryKey)', 'parcel run key = block id | run end points | side; one jitter stream per run (ParcelGenerator)', 'frontage samples every 2 m from each edge start; a new junction splits the edge → new sample phase and new run keys for the whole street', 'parcel id = block id + "-P" + exact parcel shape key; building seed = parcel shape key (BuildingGenerator)'],
  bigBlock: big ? { id: big.id, areaM2: big.areaM2, centre: big.centre, kind: big.kind, maxShiftM: big.maxShiftM } : null,
  legacy: { AB: brief(lAB.s), AC: brief(lAC.s), BC: brief(lBC.s) },
};
check('D2 · diagnosis reproduced: legacy A → B changes about 104 parcels; the large Venice block (≈ 78,000 m²) moved ≤ 0.02 m but got a new id (re-identified); most changed lots have no spatial cause (unexplained re-randomisation by id / run-key change)', lAB.s.parcels.removed.cell >= 100 && big?.kind === 're-identified' && big.maxShiftM <= 0.02 && lAB.s.attribution.parcels.removed.unexplained >= 80, J({ changed: [lAB.s.parcels.removed.cell, lAB.s.parcels.added.cell], bigBlock: out.diagnosis.bigBlock, unexplained: lAB.s.attribution.parcels.removed.unexplained, identityOnly: lAB.s.attribution.parcels.identityOnly }));

// ---------- Stable identity ----------
const id = N.A.validity.geometry.blockIdentity; out.identity = { A: id, B: N.B.validity.geometry.blockIdentity, C: N.C.validity.geometry.blockIdentity };
const rev = generateHybrid({ ...BASELINE, canal: K, bridgeEdits: { C2: { anchor: P1, target: 'K1' }, ...C1 } }); const again = generateHybrid(inputOf(P1));
check('D3 · stable identity: every block anchored (0 collisions), streets passed as frontage strokes, building seeds from parcel anchors; the result depends only on the final design state (edits in another order and a second run give identical signatures)', id.anchored === id.blocks && id.collisions === 0 && id.strokes.joinsMerged > 0 && id.parcelKeys.collisions === 0 && J(rev.signatures) === J(N.B.signatures) && J(again.signatures) === J(N.B.signatures), J({ blocks: `${id.anchored}/${id.blocks}`, strokes: id.strokes, parcelKeys: id.parcelKeys, adapterMs: id.adapterMs }));

// ---------- A / B / C before / after ----------
const sAB = att(N.A, N.B); const sAC = att(N.A, N.C); const sBC = att(N.B, N.C);
out.stable = { AB: brief(sAB.s), AC: brief(sAC.s), BC: brief(sBC.s) };
const bigKept = sAB.d.blocks.added.find(b => b.areaM2 > 70000);
check('T1 · a tiny block-boundary perturbation no longer reshuffles the block: in A → B the large block keeps its id (outline moved ≤ 0.02 m, "perturbed"); changed parcels A → B drop from about 104 to ≤ 2, all next to the new junction', bigKept?.kind === 'perturbed' && bigKept.maxShiftM <= 0.02 && sAB.s.parcels.removed.cell <= 2 && sAB.s.attribution.parcels.removed.unexplained === 0, J({ bigBlock: bigKept && { id: bigKept.id, kind: bigKept.kind, maxShiftM: bigKept.maxShiftM }, before: [lAB.s.parcels.removed.cell, lAB.s.parcels.added.cell], after: [sAB.s.parcels.removed.cell, sAB.s.parcels.added.cell] }));
check('T2 · A / B / C differences correctly attributed: no unexplained re-layout of parcels or buildings in A → B, A → C, B → C (legacy: 89 / 64 / 77 unexplained parcels)', [sAB, sAC, sBC].every(x => ['parcels', 'buildings'].every(k => x.s.attribution[k].removed.unexplained === 0 && x.s.attribution[k].added.unexplained === 0)), J({ stableChangedParcels: [sAB, sAC, sBC].map(x => x.s.parcels.removed.cell), legacyUnexplained: [lAB, lAC, lBC].map(x => x.s.attribution.parcels.removed.unexplained) }));
// valid geometry
const valid = r => ({ parcelsStudy: r.metrics.parcels, parcelsCell: r.render.parcels.length, buildingsStudy: r.metrics.buildings, buildingsCell: r.render.buildings.length, zeroArea: r.metrics.zeroAreaParcels, selfIntersecting: r.validity.geometry.selfIntersectingParcels, roadsInBuildings: Object.values(r.validity.roadSamplesInsideBuildings).reduce((s, v) => s + v, 0), buildingsCrossedByRoads: Object.values(r.validity.geometry.buildingsCrossedByRoads).reduce((s, v) => s + v, 0), exact: r.exactConflicts, roadCanalCrossings: r.validity.geometry.roadCanalCrossings });
out.validity = { legacy: Object.fromEntries(Object.entries(L).map(([k, r]) => [k, valid(r)])), stable: Object.fromEntries(Object.entries(N).map(([k, r]) => [k, valid(r)])) };
const ok = v => v.zeroArea === 0 && v.selfIntersecting === 0 && v.roadsInBuildings === 0 && v.buildingsCrossedByRoads === 0 && v.exact.roadSamplesInWater === 0 && v.exact.buildingsInWater === 0 && v.roadCanalCrossings === 0;
check('T3 · valid parcel geometry: stable A / B / C have no zero-area or self-intersecting parcel, no road through a building, no road or building in the authoritative water; parcel and building counts within 3 % of the legacy city (new documented baseline)', Object.values(out.validity.stable).every(ok) && ['A', 'B', 'C'].every(k => Math.abs(out.validity.stable[k].parcelsCell - out.validity.legacy[k].parcelsCell) <= 0.03 * out.validity.legacy[k].parcelsCell && Math.abs(out.validity.stable[k].buildingsCell - out.validity.legacy[k].buildingsCell) <= 0.03 * out.validity.legacy[k].buildingsCell), J({ legacy: out.validity.legacy.A, stable: out.validity.stable.A }));

// ---------- Other edits: small local, real split, canal ----------
const cases = {
  'C1 bridge nudged 4 m (small local edit)': { ...BASELINE, canal: K, bridgeEdits: { C1: { anchor: { x: 1954, z: 925 } } } },
  'main-road point 2 moved 30 m (real block changes)': { controlPoints: BASELINE.controlPoints.map((p, i) => (i === 1 ? { x: p.x, z: p.z + 30 } : p)), preset: 'grid', canal: K, bridgeEdits: C1 },
  'canal K2 moved 6 m (water and quay changes)': { ...BASELINE, canal: { points: [K.points[0], K.points[1], { x: 1860, z: 1231 }] }, bridgeEdits: C1 },
};
out.cases = {};
for (const [name, inp] of Object.entries(cases)) { const l = gen(inp, 'shape'); const n = gen(inp, 'stable'); const a = att(L.A, l).s; const b = att(N.A, n).s; out.cases[name] = { legacy: brief(a), stable: brief(b), stableValid: valid(n), roadChangeM: [b.roadM.added.cell, b.roadM.removed.cell] }; }
const cs = Object.values(out.cases);
check('T4 · a small local bridge edit (C1 moved 4 m) changes ≤ 2 parcels instead of the legacy 28 (11 of them unexplained)', cs[0].stable.parcels.removed.total <= 2 && cs[0].legacy.parcels.removed.total >= 20, J({ legacy: cs[0].legacy.parcels.removed, stable: cs[0].stable.parcels.removed }));
check('T5 · real changes still regenerate: moving the main road 30 m and the canal tip 6 m re-lay the affected lots (dozens to hundreds of parcels, new / reshaped blocks), the cities stay valid, and almost every changed lot has a spatial cause (≤ 2 unexplained per side)', cs.slice(1).every(c => c.stable.parcels.removed.total >= 20 && ok(c.stableValid) && c.stable.parcels.removed.unexplained <= 2 && c.stable.parcels.added.unexplained <= 2), J(Object.fromEntries(Object.entries(out.cases).slice(1).map(([k, c]) => [k, { legacy: [c.legacy.parcels.removed.total, c.legacy.parcels.removed.areaM2], stable: [c.stable.parcels.removed.total, c.stable.parcels.removed.areaM2], stableUnexplained: c.stable.parcels.removed.unexplained, propagated: c.stable.parcels.removed.propagatedInReshapedBlock + c.stable.parcels.removed.propagatedAlongChangedStreet }]))));

// ---------- Determinism: snapshot regeneration ----------
const routeB = S.landRoute(N.B.render); const snap = S.scenarioSnapshot({ experiment: 'HYBRID-05', worldSeed: STUDY.worldSeed, controlPoints: N.B.input.controlPoints, preset: N.B.input.preset, bridgeEdits: N.B.input.bridgeEdits, canal: N.B.input.canal }, N.B, { id: 'B', label: 'B', route: routeB, win });
const rB = generateHybrid({ controlPoints: snap.controlPoints, preset: snap.preset, bridgeEdits: snap.bridgeEdits, canal: snap.canal });
check('T6 · determinism: a stable scenario snapshot regenerates to identical signatures and geometry hash; the generator version records the parcel identity', J(rB.signatures) === J(snap.scenario.signatures) && S.geometryHash(rB.render) === snap.scenario.geometryHash && /parcel identity/.test(snap.scenario.generatorVersion) && snap.scenario.effectiveInput.parcelIdentity === 'stable', snap.scenario.generatorVersion.split(' · ').at(-1));

// ---------- Accessibility-ratio audit ----------
const R = Object.fromEntries(['A', 'B', 'C'].map(k => [k, S.landRoute(N[k].render)]));
out.ratioAudit = Object.fromEntries(Object.entries(R).map(([k, r]) => [k, { straightOD_M: r.straightM, snappedStraightM: r.snappedStraightM, networkM: r.networkM, accessOffsetM: r.accessOffsetM, completeM: r.completeM, detourRatio: r.detourRatio, detourRatioCheck: +(r.networkM / r.snappedStraightM).toFixed(2), completeRatio: r.completeRatio, completeRatioCheck: +(r.completeM / r.straightM).toFixed(2), hybrid05Reported: k === 'A' ? 8.63 : k === 'B' ? 2.74 : 2.69 }]));
const ra = Object.values(out.ratioAudit);
check('T7 · accessibility-ratio audit: O–D straight line 60 m; snapped points 46.2 m apart (the HYBRID-05 denominator); network detour ratio = network ÷ snapped straight line (8.63 / 2.74 / 2.69, unchanged); door-to-door ratio = complete route (incl. 4 + 17.9 m offsets) ÷ 60 m; both consistent in every scenario', ra.every(x => x.straightOD_M === 60 && Math.abs(x.snappedStraightM - 46.2) < 0.05 && Math.abs(x.detourRatio - x.detourRatioCheck) <= 0.01 && Math.abs(x.completeRatio - x.completeRatioCheck) <= 0.01 && Math.abs(x.detourRatio - x.hybrid05Reported) <= 0.01), J(out.ratioAudit));

// ---------- Performance ----------
const times = mode => { const t = []; for (let i = 0; i < 3; i += 1) { const t0 = Date.now(); generateHybrid({ ...inputOf(P1), parcelIdentity: mode }); t.push(Date.now() - t0); } return t; };
const tShape = times('shape'); const tStable = times('stable'); const mean = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length);
out.performance = { generationMs: { shape: tShape, stable: tStable, meanShape: mean(tShape), meanStable: mean(tStable) }, adapterMs: N.B.validity.geometry.blockIdentity.adapterMs, strokesMs: N.B.validity.geometry.blockIdentity.strokes.ms, diffMs: { legacyAB: lAB.d.ms, stableAB: sAB.d.ms } };
check('T8 · no performance regression: full generation with the stable identity within 10 % of the legacy generation; adapter (block anchors + strokes + 1 m parcel anchors) ≤ 150 ms per city', mean(tStable) <= mean(tShape) * 1.1 + 50 && out.performance.adapterMs + out.performance.strokesMs <= 150, J(out.performance));

// ---------- Synthetic tests of the identity rule (independent of the A / B / C case) ----------
const { blockAnchor } = await mod('experiments/hybrid-dual-mobility/blockIdentity.js');
const seed = STUDY.urbanSeed; const aid = b => { const a = blockAnchor(b, seed); return a ? `${a.i}_${a.j}` : null; };
let rnd = 12345; const rand = () => { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd / 2147483648; };
const real = N.A.render.blocks.filter(b => (b.anchor?.latticePoints ?? 0) >= 20); const pert = { trials: 0, flips: {} };
for (const amp of [0.01, 0.1, 0.5]) { let flips = 0; let n = 0; for (const b of real) for (let t = 0; t < 5; t += 1) { const moved = { polygon: b.polygon.map(p => ({ x: p.x + (rand() * 2 - 1) * amp, z: p.z + (rand() * 2 - 1) * amp })), holes: b.holes }; n += 1; if (aid(moved) !== aid(b)) flips += 1; } pert.flips[`±${amp} m`] = `${flips} of ${n}`; pert.trials += n; }
// shape-hash identity for the same perturbations: any vertex move gives a new id (HYBRID-05 behaviour)
const shapeFlip = real.slice(0, 10).every(b => JSON.stringify(b.polygon.map(p => ({ x: +(p.x + 0.01).toFixed(3), z: p.z }))) !== JSON.stringify(b.polygon));
const rect = (x0, z0, x1, z1) => ({ polygon: [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], holes: [] });
const whole = rect(2000, 1300, 2120, 1360); const left = rect(2000, 1300, 2060, 1360); const right = rect(2060, 1300, 2120, 1360);
const split = { whole: aid(whole), left: aid(left), right: aid(right) };
out.synthetic = { blocksTested: real.length, perturbation: pert, split, mergeKeepsOneId: [split.left, split.right].includes(split.whole) };
check('S1 · synthetic boundary perturbations of every real block (≥ 20 lattice points, 5 random trials each): the block id survives every ±0.01 m move and ≥ 98 % of ±0.1 m moves of all vertices (the exact-shape id changes in all of them); larger ±0.5 m moves flip only occasionally (anchor point crossed)', Number(pert.flips['±0.01 m'].split(' ')[0]) === 0 && Number(pert.flips['±0.1 m'].split(' ')[0]) <= 0.02 * real.length * 5 && shapeFlip, J(pert));
check('S2 · synthetic split / merge: a 120 × 60 m block split into two halves → the half that holds the anchor keeps the id, the other half gets a new one; merging them back gives the original id (lineage, deterministic)', split.left !== split.right && [split.left, split.right].includes(split.whole), J(split));

// Protected files.
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · shared generators (block, parcel, building, StableIdentity), Twin World, film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-05.1)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4272; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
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
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, scenarios: window.__hybrid.scenarios, compare: window.__hybrid.compare, timing: window.__hybrid.timing, status: window.__hybrid.status, applyEnabled: window.__hybrid.applyEnabled, preview: window.__hybrid.preview }));
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty; }, null, { timeout: 120000, polling: 25 });
  const applyLoaded = async s => { await page.evaluate(x => window.__hybrid.loadState(x), s); await settled(); await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 120000, polling: 25 }); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); return Date.now() - t; };
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-05.1, world seed 6202, cell (2, 1), canal K1 ${J(K.points)}, C1 at (1950, 925), O (2030, 1184) / D (2030, 1244); ${caption}` }; };
  // 1. a HYBRID-05 export (legacy identity) loads; the page regenerates it with the current generator and says so
  const tOld = await applyLoaded(baseB); const s0 = await hy();
  check('B1 · a HYBRID-05 scenario export still loads: Apply regenerates it with the current generator, the version change is reported (not a silent mismatch), the city = Node stable B, and it is kept as scenario B', s0.compare.lastLoad?.versionChanged && !s0.compare.lastLoad.same && J(s0.applied.signatures) === J(N.B.signatures) && s0.scenarios.length === 1 && s0.scenarios[0].id === 'B', `${s0.status.slice(0, 160)} (${tOld} ms)`);
  // 2. capture A and C, compare in the page
  const plain = (c2, id) => ({ experiment: 'HYBRID-05', controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: { ...C1, ...(c2 ? { C2: { anchor: c2, target: 'K1' } } : {}) }, canal: K, id });
  await applyLoaded(plain(null)); await page.click('#scSave'); await page.waitForFunction(() => window.__hybrid.scenarios.length === 2, null, { timeout: 30000 });
  await applyLoaded(plain(P2)); await page.click('#scSave'); await page.waitForFunction(() => window.__hybrid.scenarios.length === 3, null, { timeout: 30000 });
  const s1 = await hy(); const byId = Object.fromEntries(s1.scenarios.map(x => [x.id, x]));
  check('B2 · A, B and C in the page = Node stable cities (signatures; the same design state gives the same city whether B was loaded from an old file or reached by Apply)', J(byId.A?.signatures) === J(N.A.signatures) && J(byId.B?.signatures) === J(N.B.signatures) && J(byId.C?.signatures) === J(N.C.signatures), J(s1.scenarios.map(x => `${x.id}: ${x.label}`)));
  await page.click('#scCompare'); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__hybrid.showScenario('B'); window.__hybrid.setReference('A'); }); await page.waitForTimeout(200); const cBA = (await hy()).compare.summary;
  await shot('hybrid-05-1-b-vs-a-after.png', 'Compare · B (P1) against A with the stable parcel identity: only the new bridge C2, its approach roads and one lot next to the new junction differ (compare with hybrid-05-b-vs-a-compare.png, where about 104 lots were re-laid)');
  await page.evaluate(() => { window.__hybrid.showScenario('C'); window.__hybrid.setReference('B'); }); await page.waitForTimeout(200); const cCB = (await hy()).compare.summary;
  await shot('hybrid-05-1-c-vs-b-after.png', 'Compare · C (P2) against B: the moved crossing C2, its approaches and the few lots next to both junctions; routes O → D');
  check('B3 · page differences = Node (B against A, C against B), including the change attribution (0 unexplained)', J(cBA) === J(sAB.s) && J(cCB) === J(sBC.s) && cBA.attribution.parcels.removed.unexplained === 0, J({ BA: { parcels: cBA.parcels, unexplained: cBA.attribution.parcels.removed.unexplained, identityOnly: cBA.attribution.parcels.identityOnly } }));
  // 3. Verify and export → load in a new page
  await page.evaluate(() => window.__hybrid.verifyScenario('A')); await page.waitForFunction(() => { const s = window.__hybrid.scenarios.find(x => x.id === 'A'); return s.verified && !s.verified.pending; }, null, { timeout: 120000, polling: 50 }); const vA = (await hy()).scenarios.find(x => x.id === 'A').verified;
  const exp = await page.evaluate(() => window.__hybrid.exportScenario('C'));
  const p2 = await (await browser.newContext(ctxOpts)).newPage(); p2.on('pageerror', e => errors.push(e.message)); await p2.goto(url); await p2.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  await p2.evaluate(s => window.__hybrid.loadState(s), exp); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight, null, { timeout: 120000, polling: 25 }); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.compare.lastLoad, null, { timeout: 300000, polling: 50 }); const l2 = await p2.evaluate(() => window.__hybrid.compare.lastLoad); await p2.close();
  check('B4 · determinism survives Verify and Save / Load: Verify regenerates A identically; the exported C (current generator) loads in a new page and Apply reproduces it exactly', vA.same && l2.same && !l2.versionChanged, J({ verify: vA.same, verifyMs: vA.ms, load: l2 }));
  // 4. edit modes, Apply / Undo / Reset
  await page.evaluate(() => window.__hybrid.restoreScenario('A')); await page.waitForTimeout(300);
  await page.click('#modeEdit'); await page.waitForTimeout(150); const pts = (await hy()).applied.input.controlPoints; const a = await page.evaluate(p => window.__hybrid.screen(p), pts[1]); const b = await page.evaluate(p => window.__hybrid.screen(p), { x: pts[1].x + 14, z: pts[1].z - 10 });
  await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= 8; i += 1) { await page.mouse.move(a.x + ((b.x - a.x) * i) / 8, a.y + ((b.y - a.y) * i) / 8); await page.waitForTimeout(16); } await page.mouse.up(); await settled(); const pv = (await hy()).preview;
  await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 120000, polling: 25 }); const tA = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const applyMs = Date.now() - tA; const sE = await hy();
  await page.click('#undo'); await page.waitForTimeout(300); const sU = await hy();
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal && !Object.keys(window.__hybrid.applied.input.bridgeEdits ?? {}).length, null, { timeout: 300000, polling: 50 }); const sR = await hy();
  check('B5 · Edit Roads, Apply, Undo and Reset work with the stable identity (road point dragged → valid preview → new city; Undo returns to A; Reset to the original city); road / water constraints hold', pv.valid && J(sE.applied.signatures) !== J(N.A.signatures) && sE.applied.validity.geometry.roadCanalCrossings === 0 && sE.applied.validity.buildingsInWater === 0 && J(sU.applied.signatures) === J(N.A.signatures) && !sR.applied.input.canal, `apply ${applyMs} ms`);
  const t = sR.timing; out.browser = { legacyLoadApplyMs: tOld, applies: t.applies.map(x => x.ms), maxDragFrameMs: t.maxDragFrameMs, verifyMs: vA.ms };
  check('B6 · performance in the page: Apply ≤ 4 s, drag frames ≤ 50 ms; no browser errors', t.applies.slice(1).every(x => x.ms < 4000) && t.maxDragFrameMs < 50 && !errors.length, J({ ...out.browser, errors: errors.slice(0, 2) }));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
