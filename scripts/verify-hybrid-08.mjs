// A City of Cities — HYBRID-08 Spatial Land Use: verification.
// Node: baseline compatibility, three scenarios on the SAME 16 K1 waterfront lots under the SAME density and DNA fields
// (A procedural, B Residential / Mixed Use, C Waterfront Commons), infrastructure and lots unchanged, validity, locality,
// rejected assignments, program vs DNA / density independence, reconciliation after a K1 crossing, determinism, snapshot,
// performance. Browser: click real lots, assign programs, preview, Apply, scenarios, Compare, Restore / Verify,
// Save / Load, density and DNA edits holding the programs, Undo / Reset, timings, same-camera screenshots.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-08.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const evidence = path.join(evDir, 'hybrid-08.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-08');
const out = { task: 'HYBRID-08 Spatial Land Use', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, contextFor, studyWindow, clearUrbanCache, BASELINE, STUDY } = G;
const U = await mod('experiments/hybrid-dual-mobility/landUse.js'); const N = await mod('experiments/hybrid-dual-mobility/dnaField.js'); const D = await mod('experiments/hybrid-dual-mobility/densityField.js');
const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const { draftKey } = await mod('experiments/hybrid-dual-mobility/editModel.js');

// ---------- Inputs ----------
const win = studyWindow();
const K = { points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] }; const C1 = { C1: { anchor: { x: 1950, z: 925 } } };
const DEN = [{ x: 1990, z: 1195, r: 110, s: 0.3 }]; const DNA = [{ x: 1990, z: 1195, r: 90, s: -0.5, t: 'b' }]; // identical in A, B and C
const base = { ...BASELINE, canal: K, bridgeEdits: C1, density: DEN, dna: DNA };
const phi = contextFor(STUDY, K).exact.phi;
const run = (landUse, opts = {}) => { const t = Date.now(); const r = generateHybrid({ ...base, landUse, ...opts }); r.exactConflicts = S.exactConflicts(r.render, phi); r.wallMs = Date.now() - t; return r; };
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)); return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
const dK = c => Math.min(...K.points.slice(1).map((b, i) => segD(c, K.points[i], b)));
// a point surely inside a lot (for clicking): the centroid if inside, else the inside lattice point nearest to it
const interior = poly => { const c = U.centroidOf(poly); if (U.inside(poly, c.x, c.z)) return c; let best = null; const xs = poly.map(p => p.x); const zs = poly.map(p => p.z); for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5) if (U.inside(poly, x, z)) { const d = Math.hypot(x - c.x, z - c.z); if (!best || d < best.d) best = { x, z, d }; } return { x: best.x, z: best.z }; };

// ---------- N1 compatibility ----------
const prev = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-regression-after-05-1.json'), 'utf8')).node.A.signatures;
const prev07 = JSON.parse(await readFile(path.join(evDir, 'hybrid-07.json'), 'utf8'));
clearUrbanCache(); const P0 = generateHybrid({ ...BASELINE, canal: K, bridgeEdits: C1 }); const P07 = generateHybrid({ ...BASELINE, canal: K, bridgeEdits: C1, density: prev07.inputs.density, dna: prev07.inputs.dna.C });
const A = run(null); const Aempty = run([]);
check('N1 · no land use = the earlier cities exactly: HYBRID-05.1 scenario A and HYBRID-07 experiment C unchanged; an empty override list is the same input; land use does not enter earlier draft keys', J(P0.signatures) === J(prev) && P07.signatures.buildings === prev07.checks.find(c => c.name.startsWith('N9')).detail.match(/"C":"(\w+)"/)[1] && J(Aempty.signatures) === J(A.signatures) && J(Aempty.input) === J(A.input) && draftKey(BASELINE.controlPoints, 'grid', C1, K, DEN, DNA, []) === draftKey(BASELINE.controlPoints, 'grid', C1, K, DEN, DNA), J({ P0: P0.signatures, A: A.signatures }));

// ---------- Selection and scenarios ----------
const SEL = A.render.parcels.filter(p => { const c = U.centroidOf(p.polygon); return dK(c) < 32 && c.x > 1915 && c.x < 1990; });
const north = SEL.filter(p => U.centroidOf(p.polygon).z < 1215); const south = SEL.filter(p => U.centroidOf(p.polygon).z >= 1215); const ids = SEL.map(p => p.id);
const LB = U.assignProgram(U.assignProgram([], north, 'M'), south, 'R'); const LC = U.assignProgram([], SEL, 'W');
const B = run(LB); const C = run(LC);
clearUrbanCache(); const Bfull = run(LB); clearUrbanCache(); const Cfull = run(LC); run(null);
out.inputs = { worldSeed: STUDY.worldSeed, canal: K, bridgeEdits: C1, density: DEN, dna: DNA, selection: ids, north: north.map(p => p.id), south: south.map(p => p.id), landUse: { B: LB, C: LC }, rules: U.LAND_USE_RULES };
const same = (x, y) => x.signatures.network === y.signatures.network && x.signatures.blocks === y.signatures.blocks && x.signatures.parcels === y.signatures.parcels && J(x.bridges.map(b => [b.id, b.deck])) === J(y.bridges.map(b => [b.id, b.deck])) && J(x.render.edges) === J(y.render.edges) && x.validity.geometry.waterAreaM2 === y.validity.geometry.waterAreaM2;
const clean = r => r.valid && r.exactConflicts.roadSamplesInWater === 0 && r.exactConflicts.buildingsInWater === 0 && Object.values(r.validity.roadSamplesInsideBuildings).reduce((s, v) => s + v, 0) === 0 && r.validity.geometry.roadCanalCrossings === 0 && r.validity.geometry.selfIntersectingParcels === 0 && r.metrics.zeroAreaParcels === 0;
check('N2 · roads, canals, water, bridges, blocks AND lots identical to A in B and C (programs act on buildings only); every city valid (no building in water or on a road, no invalid lot); open spaces are the selected lots themselves', same(A, B) && same(A, C) && [A, B, C].every(clean) && C.render.openSpaces.length === ids.length && C.render.openSpaces.every(o => J(o.polygon) === J(C.render.parcels.find(p => p.id === o.parcelId).polygon)), J({ buildings: [A, B, C].map(r => r.signatures.buildings), parcels: [A, B, C].map(r => r.signatures.parcels) }));
const M = (r, l = ids) => U.landUseMetrics(r.render, l);
const built = (r, l) => r.render.buildings.filter(b => l.some(p => p.id === b.parcelId));
const fpOn = (r, lot) => r.render.buildings.find(b => b.parcelId === lot.id)?.area ?? 0;
const densityTarget = SEL.map(p => { const c = U.centroidOf(p.polygon); return D.densityAt(D.normalizeDensity(DEN), c.x, c.z); });
out.experiments = {
  A: { metrics: M(A), north: M(A, north.map(p => p.id)), south: M(A, south.map(p => p.id)), ms: A.ms },
  B: { metrics: M(B), north: M(B, north.map(p => p.id)), south: M(B, south.map(p => p.id)), report: B.validity.geometry.landUse, ms: B.ms, fullWallMs: Bfull.wallMs, mixed: B.render.buildings.filter(b => b.program === 'M').map(b => ({ lot: b.parcelId, activeFrontageM: b.activeFrontageM, lotFrontageM: b.lotFrontageM, share: b.activeFrontage })) },
  C: { metrics: M(C), report: C.validity.geometry.landUse, ms: C.ms, fullWallMs: Cfull.wallMs, openSpaces: C.render.openSpaces.map(o => ({ lot: o.parcelId, areaM2: o.areaM2, waterEdgeM: o.waterEdgeM, connected: o.access.connected, via: o.access.viaRoadClass })), densityTarget: { min: Math.min(...densityTarget), max: Math.max(...densityTarget) } },
};
const e = out.experiments;
check('N3 · B Residential (south bank): every lot whose footprint is feasible is built (no random vacancy): more built lots than A, and every lot built in A keeps its building with the same footprint', e.B.south.builtLots > e.A.south.builtLots && built(A, south).every(b => B.render.buildings.some(x => x.parcelId === b.parcelId && x.area === b.area)), J({ A: e.A.south, B: e.B.south }));
check('N4 · B Mixed Use (north bank): every lot built, footprints at least as wide as in A (side setback 0.15 m instead of 0.4 m), and each building has a measured active frontage on its land-road frontage line; all applied (no conflict)', e.B.north.builtLots === north.length && built(A, north).every(b => fpOn(B, { id: b.parcelId }) >= b.area) && e.B.mixed.length === north.length && e.B.mixed.every(m => m.activeFrontageM > 0) && e.B.report.conflicts.length === 0, J({ A: e.A.north, B: e.B.north, mixed: e.B.mixed }));
check('N5 · C Waterfront Commons: no building on the 16 lots, 16 open spaces = the lots (area = lot area), all with a water edge and connected to the main land network; realised FAR 0 although the density target there is > 0 (reported, not hidden)', e.C.metrics.buildings === 0 && e.C.metrics.commons.spaces === ids.length && e.C.metrics.commons.areaM2 === e.C.metrics.lotAreaM2 && e.C.openSpaces.every(o => o.waterEdgeM > 0 && o.connected) && e.C.metrics.far === 0 && e.C.densityTarget.min > 0, J({ C: e.C.metrics, densityTarget: e.C.densityTarget }));
// locality
const bk = b => b.polygon.map(p => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`).join('|');
const changes = (a, b) => { const ka = new Map(a.render.buildings.map(x => [bk(x), x])); const kb = new Map(b.render.buildings.map(x => [bk(x), x])); const sel = new Set(ids); const ch = [...a.render.buildings.filter(x => !kb.has(bk(x)) || Math.abs(kb.get(bk(x)).height - x.height) > 0.01), ...b.render.buildings.filter(x => !ka.has(bk(x)))]; return { changed: ch.length, outside: ch.filter(x => !sel.has(x.parcelId)).length, lotIdsSame: J(a.render.parcels.map(p => p.id)) === J(b.render.parcels.map(p => p.id)) }; };
e.B.changes = changes(A, B); e.C.changes = changes(A, C);
check('N6 · locality and identity: B and C change buildings only on the selected lots (0 changes, incl. heights, anywhere else in the cell); every lot keeps its id', e.B.changes.outside === 0 && e.C.changes.outside === 0 && e.B.changes.changed > 0 && e.C.changes.changed > 0 && e.B.changes.lotIdsSame && e.C.changes.lotIdsSame, J({ B: e.B.changes, C: e.C.changes }));
// rejected assignments
const inland = A.render.parcels.find(p => { const c = U.centroidOf(p.polygon); return Math.hypot(c.x - 2000, c.z - 1000) < 15; });
const R1 = run(U.assignProgram(LC, [inland], 'W'));
out.rejected = R1.validity.geometry.landUse;
check('N7 · an invalid assignment is rejected and reported, never faked: Waterfront Commons on an inland lot → conflict "not a waterfront lot", the lot keeps its building; the 16 valid commons still apply', R1.validity.geometry.landUse.conflicts.length === 1 && /not a waterfront lot/.test(R1.validity.geometry.landUse.conflicts[0].reason) && R1.render.buildings.some(b => b.parcelId === inland.id) === A.render.buildings.some(b => b.parcelId === inland.id) && R1.validity.geometry.landUse.applied === ids.length, J(out.rejected.conflicts));
// independence: density / DNA inputs unchanged by programs; same program under another DNA
const B2 = generateHybrid({ ...base, dna: [{ ...DNA[0], s: 0.8 }], landUse: LB }); const storey = r => { const l = r.render.buildings.filter(b => ids.includes(b.parcelId) && b.floors); return +(l.reduce((s, b) => s + b.height / b.floors, 0) / l.length).toFixed(3); };
out.independence = { densitySame: J(B.input.density) === J(A.input.density) && J(C.input.density) === J(A.input.density), dnaSame: J(B.input.dna) === J(A.input.dna) && J(C.input.dna) === J(A.input.dna), programsUnderManhattanDna: B2.validity.geometry.landUse.programs, storeyB: storey(B), storeyB2: storey(B2), activeFrontageB2: U.landUseMetrics(B2.render, north.map(p => p.id)).mixedUse };
check('N8 · Program, density and DNA stay independent controls: B and C carry the exact density and DNA inputs of A; the same programs under another DNA field (toward Manhattan) apply to the same lots (8 M + 8 R) but the morphology follows the DNA (storey height changes)', out.independence.densitySame && out.independence.dnaSame && J(B2.validity.geometry.landUse.programs) === J(B.validity.geometry.landUse.programs) && out.independence.storeyB2 > out.independence.storeyB, J(out.independence));
// reconciliation after a K1 crossing (HYBRID-04 C2 bound to K1, scenario B of HYBRID-05)
const sB5 = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-B.json'), 'utf8'));
const X = generateHybrid({ ...base, bridgeEdits: sB5.bridgeEdits, landUse: LC }); X.exactConflicts = S.exactConflicts(X.render, phi);
const fake = [{ id: `${ids[0].split('-')[0]}-Pmissing`, p: 'W', ax: 2000, az: 1000, a: 120 }, { id: `${ids[0].split('-')[0]}-Pmissing2`, p: 'W', ...(c => ({ ax: c.x, az: c.z }))(U.centroidOf(SEL[0].polygon)), a: 5 }];
const rec = U.reconcile(U.normalizeLandUse(fake), A.render.parcels);
out.reconcile = { afterC2: X.validity.geometry.landUse, fake: rec.report, xValid: X.valid && X.exactConflicts.buildingsInWater === 0 };
check('N9 · reconciliation: after a K1 crossing (C2) re-cuts the south-bank lots, 8 overrides match by id and 8 move to the re-cut lot that contains their anchor in the same block (lineage), 0 conflicts; an override whose anchor is in another block, or whose lot was re-cut beyond 2× area, is a reported conflict and is not applied', out.reconcile.afterC2.byId + out.reconcile.afterC2.byAnchor.length === ids.length && out.reconcile.afterC2.byAnchor.length > 0 && out.reconcile.afterC2.conflicts.length === 0 && out.reconcile.xValid && rec.report.conflicts.length === 2 && rec.active.size === 0, J({ afterC2: { byId: out.reconcile.afterC2.byId, byAnchor: out.reconcile.afterC2.byAnchor.length, conflicts: out.reconcile.afterC2.conflicts }, fake: rec.report.conflicts.map(c => c.reason) }));
// determinism
const shuffled = run([...LB].reverse()); const again = run(LC);
check('N10 · deterministic: overrides in another order, a repeated Apply and the reused path vs a full generation give identical signatures and render geometry', J(shuffled.signatures) === J(B.signatures) && J(again.render) === J(C.render) && J(Bfull.render) === J(B.render) && J(Cfull.render) === J(C.render), J({ B: B.signatures.buildings, C: C.signatures.buildings }));
const snap = S.scenarioSnapshot({ experiment: 'HYBRID-05', controlPoints: C.input.controlPoints, preset: C.input.preset, bridgeEdits: C.input.bridgeEdits, canal: C.input.canal, density: D.normalizeDensity(C.input.density), dna: N.normalizeDna(C.input.dna), landUse: U.normalizeLandUse(C.input.landUse) }, C, { id: 'C', label: 'C', route: S.landRoute(C.render), win });
const regen = generateHybrid({ controlPoints: snap.controlPoints, preset: snap.preset, bridgeEdits: snap.bridgeEdits, canal: snap.canal, density: snap.density, dna: snap.dna, landUse: snap.landUse, reuseUrban: false });
const old = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-B.json'), 'utf8'));
check('N11 · scenario snapshot carries the effective program overrides (Save State `landUse` and the effective input); a from-scratch regeneration is identical; HYBRID-05 scenario files without land use keep their key', J(snap.landUse) === J(LC) && J(snap.scenario.effectiveInput.landUse) === J(LC) && J(regen.signatures) === J(C.signatures) && S.geometryHash(regen.render) === snap.scenario.geometryHash && draftKey(old.controlPoints, old.preset, old.bridgeEdits, old.canal, null, null, old.landUse ?? null) === draftKey(old.controlPoints, old.preset, old.bridgeEdits, old.canal), J({ overrides: snap.landUse.length }));
out.performance = { fullMs: [Bfull.wallMs, Cfull.wallMs], landUseApplyMs: [B.ms.total, C.ms.total], lotsReused: [B.ms.lotsReused, C.ms.lotsReused] };
check('N12 · Apply duration: a land-use Apply reuses blocks AND lots (programs act on buildings only), well under half a full generation', B.ms.lotsReused && C.ms.lotsReused && Math.max(B.ms.total, C.ms.total) < 0.5 * Math.min(Bfull.wallMs, Cfull.wallMs), J(out.performance));
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const mm = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return mm && { hash: mm[1], file: mm[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · shared generators, rule files, Twin World, film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-08)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4275; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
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
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, landUse: window.__hybrid.landUse, dna: window.__hybrid.dna, density: window.__hybrid.density, scenarios: window.__hybrid.scenarios, compare: window.__hybrid.compare, timing: window.__hybrid.timing, applyEnabled: window.__hybrid.applyEnabled, busy: window.__hybrid.busy, mode: window.__hybrid.mode }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty; }, null, { timeout: 120000, polling: 25 });
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 120000, polling: 25 }); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); return Date.now() - t; };
  // same camera close-up of the K1 lots (world box 1890–2010 × 1160–1270) plus the full study frame
  const clip = async () => { const a = await scr({ x: 1890, z: 1160 }); const b = await scr({ x: 2010, z: 1270 }); return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y }; };
  const shot = async (name, caption, opts = {}) => { const p = path.join(shots, name); if (opts.el) await page.locator(opts.el).screenshot({ path: p }); else await page.screenshot({ path: p, ...(opts.clip ? { clip: await clip() } : {}) }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-08, world seed 6202, cell (2, 1), canal K1, C1 at (1950, 925), density (1990, 1195) r 110 m +0.3 and DNA (1990, 1195) r 90 m −0.5 buildings-only in every scenario; ${caption}` }; };
  const save = async n => { await page.click('#scSave'); await page.waitForFunction(k => window.__hybrid.scenarios.length === k, n, { timeout: 30000 }); };
  const pick = async lots => { for (const l of lots) { const q = await scr(interior(l.polygon)); await page.mouse.click(q.x, q.y); await page.waitForTimeout(30); } };
  await page.evaluate(s => window.__hybrid.loadState(s), { controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: C1, canal: K, density: DEN, dna: DNA }); await settled(); await applyNow();
  const sA = await hy(); await save(1);
  check('B1 · page A = Node A (density + DNA, no land use), saved as scenario A', J(sA.applied.signatures) === J(A.signatures), J(sA.applied.signatures));
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-08-a-procedural-after.png', 'A · procedural program, close-up of the K1 lots (same camera in every image)', { clip: true });
  // B: click the north lots → Mixed Use; the south lots → Residential
  await page.click('#modeLand'); await page.waitForTimeout(150); const sig0 = (await hy()).applied.signatures;
  await pick(north); const s1 = await hy(); await page.click('#luM'); await page.click('#luDeselect'); await pick(south); await page.click('#luR'); await page.waitForTimeout(100); const sP = await hy();
  await shot('hybrid-08-selection-debug.png', 'Edit Land Use · draft: north-bank lots Mixed Use (purple), south-bank lots selected (teal) and Residential (amber); nothing generated yet', { clip: true });
  check('B2 · clicking real lots selects them (click toggles; ids = Node lots); assigning programs stores parcel-id overrides with lineage anchors; preview only: nothing generated, worker idle', J([...s1.landUse.selected].sort()) === J(north.map(p => p.id).sort()) && J(sP.landUse.draft.map(o => [o.id, o.p])) === J(LB.map(o => [o.id, o.p])) && !sP.busy && J(sP.applied.signatures) === J(sig0) && sP.applyEnabled, J({ selected: s1.landUse.selected.length, draft: sP.landUse.draft.length, pickMs: sP.landUse.pickMs.slice(0, 3) }));
  const applyB = await applyNow(); const sB = await hy(); await save(2);
  check('B3 · Apply regenerates through the worker (blocks + lots reused) = Node B; density, DNA, roads and lots unchanged', J(sB.applied.signatures) === J(B.signatures) && sB.applied.ms.lotsReused === true && J(sB.applied.input.density) === J(A.input.density) && J(sB.applied.input.dna) === J(A.input.dna), `Apply ${applyB} ms (worker ${sB.applied.ms.total} ms)`);
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-08-b-residential-mixed-after.png', 'B · north bank Mixed Use (purple = active frontage street edge), south bank Residential', { clip: true });
  // C: select all 16 → Waterfront Commons; Restore Procedural on two and reassign
  await page.click('#modeLand'); await page.waitForTimeout(150); await page.click('#luDeselect'); await pick(SEL); await page.click('#luW');
  await page.click('#luDeselect'); await pick(SEL.slice(0, 2)); await page.click('#luRestore'); const sR = await hy(); await page.click('#luW'); await page.click('#luDeselect');
  const applyC = await applyNow(); const sC = await hy(); await save(3);
  check('B4 · Restore Procedural removes the overrides of the selected lots from the draft; Waterfront Commons on the 16 lots → Apply = Node C', sR.landUse.draft.length === ids.length - 2 && sR.landUse.draft.every(o => o.p === 'W') && J(sC.applied.signatures) === J(C.signatures), `Apply ${applyC} ms`);
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-08-c-commons-after.png', 'C · Waterfront Commons: the 16 lots unbuilt, open-space geometry (green), all connected to the land network', { clip: true });
  // density and DNA edits hold the programs
  await page.click('#modeDensity'); await page.waitForTimeout(100); await page.click('#dUp'); const q0 = await scr({ x: 2100, z: 1000 }); await page.mouse.click(q0.x, q0.y); await page.click('#modeDna'); await page.waitForTimeout(100); await page.click('#gMan'); await page.mouse.click(q0.x, q0.y); const sH = await hy();
  const applyH = await applyNow(); const sH2 = await hy();
  check('B5 · density and DNA edits do not touch the programs: after painting both, the land-use draft is C\'s; after Apply the overrides are still C\'s and all 16 commons remain', J(sH.landUse.draft) === J(LC) && J(sH2.applied.input.landUse) === J(LC) && sH2.landUse.report.programs.W === ids.length, `Apply ${applyH} ms`);
  await page.click('#undo'); await page.waitForTimeout(300); const sU = await hy();
  // Compare
  await page.click('#scCompare'); await page.waitForTimeout(150);
  const cmp = async (a, b) => { await page.evaluate(([x, y]) => { window.__hybrid.showScenario(x); window.__hybrid.setReference(y); }, [a, b]); await page.waitForTimeout(200); return (await hy()).compare.summary; };
  const cBA = await cmp('B', 'A'); await shot('hybrid-08-b-vs-a-compare.png', 'Compare · B against A (green new / red removed / amber new height): changes only on the selected lots; no road, bridge or water difference', { clip: true });
  const cCA = await cmp('C', 'A'); await shot('hybrid-08-c-vs-a-compare.png', 'Compare · C against A: buildings removed only on the 16 commons lots', { clip: true });
  await shot('hybrid-08-metrics-debug.png', 'Scenario table: A / B / C incl. land-use overrides and open commons', { el: '#scMetrics' });
  const noNet = s => s.roadM.added.cell === 0 && s.roadM.removed.cell === 0 && !s.bridges.added.length && !s.bridges.removed.length && !s.bridges.moved.length && s.canalM.added === 0;
  const nb = (a, b) => { const ka = new Set(a.render.buildings.map(bk)); return b.render.buildings.filter(x => !ka.has(bk(x))).length; };
  check('B6 · Compare: B and C against A show building changes only (no road, bridge, canal or lot difference); counts = Node', [cBA, cCA].every(noNet) && cBA.buildings.added.cell === nb(A, B) && cCA.buildings.removed.cell === nb(C, A) && cCA.buildings.added.cell === 0, J({ BA: cBA.buildings, CA: cCA.buildings }));
  // Restore / Verify / Save → Load
  await page.evaluate(() => window.__hybrid.restoreScenario('B')); await page.waitForTimeout(300); const sRB = await hy();
  await page.evaluate(() => window.__hybrid.verifyScenario('C')); await page.waitForFunction(() => { const s = window.__hybrid.scenarios.find(x => x.id === 'C'); return s.verified && !s.verified.pending; }, null, { timeout: 120000, polling: 50 }); const vC = (await hy()).scenarios.find(x => x.id === 'C').verified;
  await page.evaluate(() => window.__hybrid.restoreScenario('C')); await page.waitForTimeout(300); const saved = await page.evaluate(() => window.__hybrid.savedState());
  const p2 = await (await browser.newContext(ctxOpts)).newPage(); p2.on('pageerror', x => errors.push(x.message)); await p2.goto(url); await p2.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  await p2.evaluate(s => window.__hybrid.loadState(s), saved); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight, null, { timeout: 120000, polling: 25 }); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const l2 = await p2.evaluate(() => ({ sig: window.__hybrid.applied.signatures, landUse: window.__hybrid.landUse.applied })); await p2.close();
  check('B7 · Restore B (programs restored in the draft, nothing to Apply); Verify regenerates C from scratch identically; Save state carries `landUse` and Load state + Apply reproduces C in a new page', J(sRB.applied.signatures) === J(B.signatures) && J(sRB.landUse.draft) === J(LB) && !sRB.applyEnabled && vC.same && J(saved.landUse) === J(LC) && J(l2.sig) === J(C.signatures), J({ verify: vC.same, saved: saved.landUse?.length, load: l2.sig.buildings }));
  // Undo / Reset and the other modes
  await page.click('#modeEdit'); await page.waitForTimeout(150); const pts = sRB.applied.input.controlPoints; const a1 = await scr(pts[1]); const b1 = await scr({ x: pts[1].x + 14, z: pts[1].z - 10 });
  await page.mouse.move(a1.x, a1.y); await page.mouse.down(); for (let i = 1; i <= 8; i += 1) { await page.mouse.move(a1.x + ((b1.x - a1.x) * i) / 8, a1.y + ((b1.y - a1.y) * i) / 8); await page.waitForTimeout(16); } await page.mouse.up(); await settled(); const pv = await page.evaluate(() => window.__hybrid.preview);
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal && !(window.__hybrid.applied.input.landUse ?? []).length, null, { timeout: 300000, polling: 50 }); const sRe = await hy();
  check('B8 · Undo returns to C after the density / DNA edit; Edit Roads still previews; Reset clears programs, DNA, density, canal and edits', J(sU.applied.signatures) === J(C.signatures) && pv.valid && sRe.landUse.draft.length === 0 && sRe.dna.draft.length === 0 && sRe.density.draft.length === 0 && !sRe.applied.input.canal, '');
  const t = sRe.timing; out.browser = { applyB, applyC, applyDensityDnaHoldingPrograms: applyH, applies: t.applies.map(x => x.ms), maxDragFrameMs: t.maxDragFrameMs, pickMs: { max: Math.max(...sRe.landUse.pickMs), n: sRe.landUse.pickMs.length } };
  check('B9 · performance: land-use Apply ≤ 1.5 s in the page; picking a lot ≤ 10 ms; drag frames ≤ 50 ms; no browser errors', applyB <= 1500 && applyC <= 1500 && Math.max(...sRe.landUse.pickMs) <= 10 && (t.maxDragFrameMs ?? 0) < 50 && !errors.length, J({ ...out.browser, errors: errors.slice(0, 2) }));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
