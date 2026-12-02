// A City of Cities — HYBRID-06 Local Density Control: verification.
// Phase 0 audit (HYBRID-01.5 check 12), then Node: A (procedural), B (denser near the Manhattan grid), C (sparser along the
// K1 waterfront) — roads / water / bridges unchanged, real building changes inside the brush, changes outside measured,
// monotonic occupancy, DNA ranges kept, determinism (order, repeat, reuse = full), snapshot regeneration, compatibility.
// Browser: paint with the real brush (no generation while painting), Apply, scenarios, compare, restore / verify,
// Save / Load state, Undo / Reset, edit modes, timings, screenshots.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-06.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const evidence = path.join(evDir, 'hybrid-06.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-06');
const out = { task: 'HYBRID-06 Local Density Control', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

// ---------- Phase 0: HYBRID-01.5 check 12 audit (read only) ----------
const { GraphBuilder } = await mod('experiments/seed-terrain/NetworkGraph.js'); const { checksum } = await mod('experiments/cellular-noise/noise.js');
const finalized = []; { const f0 = GraphBuilder.prototype.finalize; GraphBuilder.prototype.finalize = function (...a) { const g = f0.apply(this, a); finalized.push(g); return g; }; }
const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, contextFor, studyWindow, clearUrbanCache, BASELINE, STUDY } = G;
const D = await mod('experiments/hybrid-dual-mobility/densityField.js'); const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const { draftKey } = await mod('experiments/hybrid-dual-mobility/editModel.js');
const sigOf = (g, strip) => checksum(new TextEncoder().encode(JSON.stringify({ n: g.nodes, e: g.edges.map(({ points, ...rest }) => ({ ...rest, ...(strip && rest.source !== undefined ? { source: rest.source.replace(/ ?#[ABK]=[\w-]+/g, '') } : {}), p: points.length })) })));
const old = generateHybrid({ ...BASELINE, refine: false }); const gOld = finalized.at(-1);
out.audit = { recordedHybrid01: '9DDC91B1', raw: old.signatures.network, withoutIdentityTags: sigOf(gOld, true), taggedEdges: gOld.edges.filter(e => /#[ABK]=/.test(e.source ?? '')).length, blocksPartsBuildings: [old.signatures.blocks, old.signatures.parcels, old.signatures.buildings], snapshots: { 'pre-HYBRID-02': '9DDC91B1', 'pre-HYBRID-02B': '9DDC91B1', 'pre-HYBRID-03': '57509F68' }, verdict: 'outdated expected signature after a legitimate metadata-only change (HYBRID-02B bridge-identity tags in edge source text); geometry identical; not a functional regression' };
check('P0 · HYBRID-01.5 check 12 audit: the refine-off network signature changed only by the HYBRID-02B bridge-identity tags — removing them reproduces the recorded HYBRID-01 signature 9DDC91B1 exactly; blocks / parcels / buildings identical (E5CEF26C / 607DC5E4 / 85A9E86F)', out.audit.withoutIdentityTags === '9DDC91B1' && J(out.audit.blocksPartsBuildings) === J(['E5CEF26C', '607DC5E4', '85A9E86F']), J({ raw: out.audit.raw, withoutTags: out.audit.withoutIdentityTags, taggedEdges: out.audit.taggedEdges }));

// ---------- Experiments ----------
const win = studyWindow();
const K = { points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] }; const C1 = { C1: { anchor: { x: 1950, z: 925 } } };
const base = { ...BASELINE, canal: K, bridgeEdits: C1 };
const STROKES = { B: [{ x: 2012, z: 1068, r: 60, s: 0.8 }], C: [{ x: 1935, z: 1218, r: 55, s: -0.8 }, { x: 2035, z: 1214, r: 55, s: -0.8 }] };
const phi = contextFor(STUDY, K).exact.phi;
const run = (density, opts = {}) => { const t = Date.now(); const r = generateHybrid({ ...base, density, ...opts }); r.exactConflicts = S.exactConflicts(r.render, phi); r.wallMs = Date.now() - t; return r; };
clearUrbanCache(); const A = run(null); const B = run(STROKES.B); const C = run(STROKES.C);
clearUrbanCache(); const Bfull = run(STROKES.B); clearUrbanCache(); const Cfull = run(STROKES.C);
out.inputs = { worldSeed: STUDY.worldSeed, canal: K, bridgeEdits: C1, strokes: STROKES, rules: D.DENSITY_RULES };
const prev = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-regression-after-05-1.json'), 'utf8')).node.A.signatures;
check('N1 · no density = the HYBRID-05.1 city exactly (signatures of scenario A unchanged; an empty stroke list is the same input); density does not enter earlier draft keys', J(A.signatures) === J(prev) && J(run([]).signatures) === J(prev) && draftKey(base.controlPoints, 'grid', C1, K, []) === draftKey(base.controlPoints, 'grid', C1, K) && draftKey(base.controlPoints, 'grid', C1, K, STROKES.B) !== draftKey(base.controlPoints, 'grid', C1, K), J(A.signatures));
const same = (x, y) => x.signatures.network === y.signatures.network && x.signatures.blocks === y.signatures.blocks && J(x.bridges.map(b => [b.id, b.deck])) === J(y.bridges.map(b => [b.id, b.deck])) && x.validity.geometry.waterAreaM2 === y.validity.geometry.waterAreaM2 && x.validity.geometry.navigableCanalM === y.validity.geometry.navigableCanalM;
const clean = r => r.valid && r.exactConflicts.roadSamplesInWater === 0 && r.exactConflicts.buildingsInWater === 0 && Object.values(r.validity.roadSamplesInsideBuildings).reduce((s, v) => s + v, 0) === 0 && r.validity.geometry.roadCanalCrossings === 0 && r.validity.geometry.selfIntersectingParcels === 0 && r.metrics.zeroAreaParcels === 0;
check('N2 · roads, canals, water and bridges are never modified (network and block signatures, bridge decks, water area and canal length identical to A); B and C are valid: no building in water, no road through a building, no invalid lot', same(A, B) && same(A, C) && [A, B, C].every(clean), J({ network: [A, B, C].map(r => r.signatures.network), buildings: [A, B, C].map(r => r.signatures.buildings) }));
// metrics inside the brush (same region for A and the experiment)
const reg = k => D.normalizeDensity(STROKES[k]); const M = (r, k) => D.densityMetrics(r.render, reg(k));
const cen = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
const bkey = b => b.polygon.map(p => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`).join('|'); const pkey = p => p.polygon.map(q => `${Math.round(q.x * 10)},${Math.round(q.z * 10)}`).join('|');
const changes = (a, b, k) => { const ka = new Map(a.render.buildings.map(x => [bkey(x), x])); const kb = new Map(b.render.buildings.map(x => [bkey(x), x])); const hb = new Map(b.render.buildings.map(x => [bkey(x), x.floors])); const removed = [...ka.values()].filter(x => !kb.has(bkey(x))); const added = [...kb.values()].filter(x => !ka.has(bkey(x))); const heightOnly = [...ka.values()].filter(x => kb.has(bkey(x)) && hb.get(bkey(x)) !== x.floors); const out1 = list => list.filter(x => !D.inInfluence(reg(k), cen(x.polygon))); const edge = x => { const c = cen(x.polygon); return Math.round(Math.min(...reg(k).map(s => Math.hypot(c.x - s.x, c.z - s.z) - s.r))); }; const lotsA = new Set(a.render.parcels.map(pkey)); const lotsB = new Set(b.render.parcels.map(pkey)); return { removed: removed.length, added: added.length, heightOnly: heightOnly.length, outside: { removed: out1(removed).length, added: out1(added).length, heightOnly: out1(heightOnly).length, maxBeyondEdgeM: Math.max(0, ...[...out1(removed), ...out1(added), ...out1(heightOnly)].map(edge)) }, lots: { removed: a.render.parcels.filter(p => !lotsB.has(pkey(p))).length, added: b.render.parcels.filter(p => !lotsA.has(pkey(p))).length } }; };
out.experiments = { A: { metricsB: M(A, 'B'), metricsC: M(A, 'C'), cell: D.densityMetrics(A.render), ms: A.ms }, B: { metrics: M(B, 'B'), cell: D.densityMetrics(B.render), changes: changes(A, B, 'B'), ms: B.ms, wallMs: B.wallMs, fullWallMs: Bfull.wallMs }, C: { metrics: M(C, 'C'), cell: D.densityMetrics(C.render), changes: changes(A, C, 'C'), ms: C.ms, wallMs: C.wallMs, fullWallMs: Cfull.wallMs } };
const eB = out.experiments.B; const eC = out.experiments.C; const aB = out.experiments.A.metricsB; const aC = out.experiments.A.metricsC;
check('N3 · B (denser near the Manhattan grid) changes real buildings inside the brush: more floor area (FAR) and taller buildings, never fewer buildings or less coverage; no change outside the brush', eB.metrics.far > aB.far && eB.metrics.meanFloors > aB.meanFloors && eB.metrics.buildings >= aB.buildings && eB.metrics.siteCoverage >= aB.siteCoverage && eB.changes.removed + eB.changes.added + eB.changes.heightOnly > 0 && eB.changes.outside.removed + eB.changes.outside.added + eB.changes.outside.heightOnly === 0, J({ A: aB, B: eB.metrics, changes: eB.changes }));
check('N4 · C (sparser along the K1 waterfront) removes and enlarges buildings inside the brush (fewer buildings, wider lots, lower coverage and FAR, larger mean footprint); the few changes outside the brush lie on frontage runs crossing its edge (within 40 m of it) and are reported', eC.metrics.buildings < aC.buildings && eC.metrics.parcels < aC.parcels && eC.metrics.siteCoverage < aC.siteCoverage && eC.metrics.far < aC.far && eC.metrics.meanFootprintM2 > aC.meanFootprintM2 && eC.changes.outside.maxBeyondEdgeM <= 40, J({ A: aC, C: eC.metrics, changes: eC.changes }));
// monotonic occupancy on lots that did not change
const lotSet = r => new Map(r.render.parcels.map(p => [pkey(p), p.id])); const builtLots = r => new Set(r.render.buildings.map(b => b.parcelId));
const mono = (a, b) => { const la = lotSet(a); const lb = lotSet(b); const ba = builtLots(a); const bb = builtLots(b); let lost = 0; let gained = 0; for (const [k, ida] of la) { if (!lb.has(k)) continue; const idb = lb.get(k); if (ba.has(ida) && !bb.has(idb)) lost += 1; if (!ba.has(ida) && bb.has(idb)) gained += 1; } return { lost, gained }; };
out.monotonic = { B: mono(A, B), C: mono(A, C) };
check('N5 · occupancy is monotonic per lot (each lot keeps its own stable random draw): on unchanged lots, "denser" only adds buildings and "sparser" only removes them', out.monotonic.B.lost === 0 && out.monotonic.C.gained === 0, J(out.monotonic));
// DNA expression kept
const zoneStats = r => Object.fromEntries(['manhattan', 'venice'].map(z => { const l = r.render.buildings.filter(b => b.zone === z); return [z, { n: l.length, maxFloors: Math.max(...l.map(b => b.floors)), meanFloors: +(l.reduce((s, b) => s + b.floors, 0) / l.length).toFixed(1) }]; }));
out.dna = { A: zoneStats(A), B: zoneStats(B), C: zoneStats(C) };
check('N6 · Manhattan and Venice expression stays recognisable: no building above 48 floors (Manhattan max 32 × 1.5); the Venice-zone mean height stays within 10 % of A; Manhattan stays more than twice as tall on average as Venice in every scenario (zone = building centroid; lots on the district edge carry the Manhattan rule even in A, hence Venice-zone maxima of 20 floors in A)', Object.values(out.dna).every(z => z.manhattan.maxFloors <= 48 && z.venice.maxFloors <= 48 && z.manhattan.meanFloors > 2 * z.venice.meanFloors) && ['B', 'C'].every(k => Math.abs(out.dna[k].venice.meanFloors - out.dna.A.venice.meanFloors) <= 0.1 * out.dna.A.venice.meanFloors), J(out.dna));
// determinism
const shuffled = run([...STROKES.C].reverse()); const again = run(STROKES.C);
check('N7 · deterministic: strokes in another order, a repeated Apply, and the reused-blocks path vs a full generation all give identical signatures and render geometry', J(shuffled.signatures) === J(C.signatures) && J(again.render) === J(C.render) && J(Bfull.render) === J(B.render) && J(Cfull.render) === J(C.render) && J(Bfull.signatures) === J(B.signatures), J({ B: B.signatures.buildings, C: C.signatures.buildings }));
const snap = S.scenarioSnapshot({ experiment: 'HYBRID-05', controlPoints: B.input.controlPoints, preset: B.input.preset, bridgeEdits: B.input.bridgeEdits, canal: B.input.canal, density: D.normalizeDensity(B.input.density) }, B, { id: 'B', label: 'B', route: S.landRoute(B.render), win });
const regen = generateHybrid({ controlPoints: snap.controlPoints, preset: snap.preset, bridgeEdits: snap.bridgeEdits, canal: snap.canal, density: snap.density, reuseUrban: false });
check('N8 · scenario snapshot carries the density strokes (Save State field `density` and the effective input); regenerating it from scratch gives the same city', J(snap.density) === J(D.normalizeDensity(STROKES.B)) && J(snap.scenario.effectiveInput.density) === J(D.normalizeDensity(STROKES.B)) && J(regen.signatures) === J(B.signatures) && S.geometryHash(regen.render) === snap.scenario.geometryHash, J(snap.density));
out.performance = { fullMs: A.ms.total, densityApplyReusedMs: [B.ms.total, C.ms.total], densityApplyFullMs: [Bfull.wallMs, Cfull.wallMs] };
check('N9 · Apply duration: a density-only Apply reuses the cached blocks and regenerates lots + buildings (well under a full generation)', B.ms.reusedUrban && C.ms.reusedUrban && B.ms.total < 0.8 * Bfull.wallMs && C.ms.total < 0.8 * Cfull.wallMs, J(out.performance));

// Protected files.
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · shared generators (building, parcel, block, network), Twin World, film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-06)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4273; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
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
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, density: window.__hybrid.density, scenarios: window.__hybrid.scenarios, compare: window.__hybrid.compare, timing: window.__hybrid.timing, applyEnabled: window.__hybrid.applyEnabled, busy: window.__hybrid.busy, status: window.__hybrid.status, mode: window.__hybrid.mode }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const setRange = (sel, v) => page.evaluate(([q, x]) => { const el = document.querySelector(q); el.value = String(x); el.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty; }, null, { timeout: 120000, polling: 25 });
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 120000, polling: 25 }); const k = await page.evaluate(() => window.__hybrid.draftKey); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); return Date.now() - t; };
  const shot = async (name, caption, el = null) => { const p = path.join(shots, name); if (el) await page.locator(el).screenshot({ path: p }); else await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-06, world seed 6202, cell (2, 1), canal K1 ${J(K.points)}, C1 at (1950, 925); ${caption}` }; };
  // base design A (K1 + C1)
  await page.evaluate(s => window.__hybrid.loadState(s), { controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: C1, canal: K }); await settled(); await applyNow();
  const sA = await hy(); await page.click('#scSave'); await page.waitForFunction(() => window.__hybrid.scenarios.length === 1, null, { timeout: 30000 });
  check('B1 · page A = Node A (procedural density baseline), saved as scenario A', J(sA.applied.signatures) === J(A.signatures), J(sA.applied.signatures));
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-06-a-procedural-after.png', 'A · procedural density (no density strokes), View mode');
  // B: paint with the real brush (radius 60 m, strength 0.8, Increase), one click at (2012, 1068)
  await page.click('#modeDensity'); await page.waitForTimeout(150); await page.click('#dUp');
  await setRange('#dRadius', 60); await setRange('#dStrength', 0.8); await page.waitForTimeout(50);
  const sigBefore = (await hy()).applied.signatures; const c = await scr({ x: 2012, z: 1068 }); await page.mouse.click(c.x, c.y); await page.waitForTimeout(250); const sP = await hy();
  await shot('hybrid-06-b-brush-debug.png', 'Edit Density · Increase brush (r 60 m, strength 0.8) painted near the Manhattan grid: draft preview (green lots), nothing generated yet');
  check('B2 · painting stores a world-space stroke and shows a lightweight preview (lots under the field) without generating anything (applied city unchanged, worker idle)', J(sP.density.draft) === J(D.normalizeDensity(STROKES.B)) && sP.density.preview.lots > 0 && !sP.busy && J(sP.applied.signatures) === J(sigBefore) && sP.applyEnabled, J({ draft: sP.density.draft, preview: sP.density.preview, paintMs: sP.density.paintMs }));
  const applyB = await applyNow(); const sB = await hy();
  check('B3 · Apply regenerates through the worker (blocks reused, lots + buildings regenerated) = Node B; roads / water / bridges unchanged', J(sB.applied.signatures) === J(B.signatures) && sB.applied.ms.reusedUrban === true && sB.applied.signatures.network === A.signatures.network, `Apply ${applyB} ms (worker ${sB.applied.ms.total} ms)`);
  await page.click('#scSave'); await page.waitForFunction(() => window.__hybrid.scenarios.length === 2, null, { timeout: 30000 });
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-06-b-denser-after.png', 'B · denser near the Manhattan grid (stroke (2012, 1068), r 60 m, +0.8), View mode, same camera as A');
  // C: Reset to Procedural on B's stroke, then two Decrease clicks along K1
  await page.click('#modeDensity'); await page.waitForTimeout(150); await page.click('#dReset'); await page.mouse.click(c.x, c.y); await page.waitForTimeout(150); const sR0 = await hy();
  await page.click('#dDown'); await setRange('#dRadius', 55); await page.waitForTimeout(50);
  for (const s of STROKES.C) { const q = await scr(s); await page.mouse.click(q.x, q.y); await page.waitForTimeout(120); }
  const applyC = await applyNow(); const sC = await hy();
  check('B4 · Reset to Procedural removes the stroke under the brush; Decrease strokes along K1 → Apply = Node C', sR0.density.draft.length === 0 && J(sC.applied.signatures) === J(C.signatures), `Apply ${applyC} ms; draft ${J(sC.density.applied)}`);
  await page.click('#scSave'); await page.waitForFunction(() => window.__hybrid.scenarios.length === 3, null, { timeout: 30000 });
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-06-c-sparser-after.png', 'C · sparser along the K1 waterfront (two strokes r 55 m, −0.8), View mode, same camera as A');
  // Compare
  await page.click('#scCompare'); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__hybrid.showScenario('B'); window.__hybrid.setReference('A'); }); await page.waitForTimeout(200); const cBA = (await hy()).compare.summary;
  await shot('hybrid-06-b-vs-a-compare.png', 'Compare · B against A: changed buildings only inside the brush (green new / red removed); no road, bridge or water difference');
  await page.evaluate(() => { window.__hybrid.showScenario('C'); window.__hybrid.setReference('A'); }); await page.waitForTimeout(200); const cCA = (await hy()).compare.summary;
  await shot('hybrid-06-c-vs-a-compare.png', 'Compare · C against A: fewer, larger buildings along the K1 waterfront');
  await shot('hybrid-06-metrics-debug.png', 'Scenario table: A / B / C final metrics incl. density strokes, footprint and floor area', '#scMetrics');
  const noNet = s => s.roadM.added.cell === 0 && s.roadM.removed.cell === 0 && !s.bridges.added.length && !s.bridges.removed.length && !s.bridges.moved.length && s.canalM.added === 0;
  check('B5 · Compare: B and C against A show the real building changes (new / removed footprints and, for B, buildings with a new height only, drawn amber) but no road, bridge or canal difference; the page summary = Node', noNet(cBA) && noNet(cCA) && cBA.buildings.heightChanged.cell === eB.changes.heightOnly && cBA.buildings.added.cell === eB.changes.added && (cCA.buildings.added.cell + cCA.buildings.removed.cell) > 0, J({ BA: cBA.buildings, CA: cCA.buildings }));
  // Restore / Verify / Save state → Load
  await page.evaluate(() => window.__hybrid.restoreScenario('B')); await page.waitForTimeout(300); const sRB = await hy();
  await page.evaluate(() => window.__hybrid.verifyScenario('C')); await page.waitForFunction(() => { const s = window.__hybrid.scenarios.find(x => x.id === 'C'); return s.verified && !s.verified.pending; }, null, { timeout: 120000, polling: 50 }); const vC = (await hy()).scenarios.find(x => x.id === 'C').verified;
  const saved = await page.evaluate(() => window.__hybrid.savedState());
  const p2 = await (await browser.newContext(ctxOpts)).newPage(); p2.on('pageerror', e => errors.push(e.message)); await p2.goto(url); await p2.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  await p2.evaluate(s => window.__hybrid.loadState(s), saved); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight, null, { timeout: 120000, polling: 25 }); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const l2 = await p2.evaluate(() => ({ sig: window.__hybrid.applied.signatures, density: window.__hybrid.density.applied })); await p2.close();
  check('B6 · Restore B (density restored in the draft, nothing to Apply); Verify regenerates C from scratch identically; Save state carries `density` and Load state + Apply reproduces B in a new page', J(sRB.applied.signatures) === J(B.signatures) && J(sRB.density.draft) === J(D.normalizeDensity(STROKES.B)) && !sRB.applyEnabled && vC.same && J(saved.density) === J(D.normalizeDensity(STROKES.B)) && J(l2.sig) === J(B.signatures), J({ verify: vC.same, saved: saved.density, load: l2.sig.buildings }));
  // Undo / Reset and the other edit modes
  await page.click('#undo'); await page.waitForTimeout(300); const sU = await hy();
  await page.click('#modeEdit'); await page.waitForTimeout(150); const pts = sU.applied.input.controlPoints; const a1 = await scr(pts[1]); const b1 = await scr({ x: pts[1].x + 14, z: pts[1].z - 10 });
  await page.mouse.move(a1.x, a1.y); await page.mouse.down(); for (let i = 1; i <= 8; i += 1) { await page.mouse.move(a1.x + ((b1.x - a1.x) * i) / 8, a1.y + ((b1.y - a1.y) * i) / 8); await page.waitForTimeout(16); } await page.mouse.up(); await settled(); const pv = await page.evaluate(() => window.__hybrid.preview);
  await page.click('#modeCanal'); await page.waitForTimeout(150); const canalOk = (await page.evaluate(() => window.__hybrid.canal)).applied !== null;
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal && !(window.__hybrid.applied.input.density ?? []).length, null, { timeout: 300000, polling: 50 }); const sRe = await hy();
  check('B7 · Undo returns to the previous applied city (C); Edit Roads still previews; Edit Canal still has K1; Reset clears density, canal and edits', J(sU.applied.signatures) === J(C.signatures) && pv.valid && canalOk && sRe.density.draft.length === 0 && !sRe.applied.input.canal, '');
  const t = sRe.timing; out.browser = { applyB, applyC, applies: t.applies.map(x => x.ms), maxDragFrameMs: t.maxDragFrameMs, paintMs: sRe.density.paintMs };
  check('B8 · performance: density Apply ≤ 2.5 s in the page; painting ≤ 5 ms per stroke; drag frames ≤ 50 ms; no browser errors', applyB <= 2500 && applyC <= 2500 && Math.max(...sRe.density.paintMs) <= 5 && (t.maxDragFrameMs ?? 0) < 50 && !errors.length, J({ ...out.browser, errors: errors.slice(0, 2) }));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
