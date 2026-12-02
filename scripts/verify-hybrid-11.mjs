// A City of Cities — HYBRID-11 Interactive Design Showcase: verification.
// Node: the five story stages are reproduced from their inputs (signatures, geometry hash, final metrics, route).
// Browser (software WebGL): Presentation Mode over the real generated stages, replay, camera presets, synchronized 2D | 3D
// views, comparison (direct vs secondary), export of the committed views, editor state preserved, timings.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-11.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const evidence = path.join(evDir, 'hybrid-11.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-11');
const out = { task: 'HYBRID-11 Interactive Design Showcase', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, BASELINE, studyWindow } = G;
const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const U = await mod('experiments/hybrid-dual-mobility/landUse.js');
const win = studyWindow();
const nodeOf = i => { const r = generateHybrid({ controlPoints: i.controlPoints, preset: i.preset, bridgeEdits: i.bridgeEdits ?? null, canal: i.canal ?? null, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, reuseUrban: false }); if (r.valid) r.exactConflicts = S.exactConflicts(r.render, G.contextFor(G.STUDY, r.input.canal).exact.phi); return r; }; // as the worker attaches it
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const mm = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return mm && { hash: mm[1], file: mm[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · shared generators, rule files, Twin World, Procedural Film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-11)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4281; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.performance = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2, acceptDownloads: true }); const page = await ctx.newPage();
  page.on('pageerror', x => errors.push(x.message)); page.on('console', x => { if (x.type() === 'error') errors.push(x.text()); });
  await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  await page.evaluate(() => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push({ start: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ type: 'longtask' }); });
  const P = () => page.evaluate(() => window.__hybrid.pres);
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-11, world seed 6202, cell (2, 1), Presentation Mode, desktop 1500 × 960; ${caption}` }; };
  // ---- editor state before presenting: an unapplied DNA draft in DNA mode
  const applied0 = await page.evaluate(() => window.__hybrid.applied.signatures);
  await page.click('#modeDna'); await page.click('#gMan'); { const q = await page.evaluate(() => window.__hybrid.screen({ x: 1925, z: 960 })); await page.mouse.click(q.x, q.y); }
  const ed0 = await page.evaluate(() => ({ key: window.__hybrid.draftKey, mode: window.__hybrid.mode, view: window.__hybrid.view3d.view, scenarios: window.__hybrid.scenarios.length, state: window.__hybrid.workspace.state.kind }));
  // ---- enter Presentation Mode (stages generated through the worker's normal generator)
  const tE = Date.now(); await page.click('#presOpen'); await page.waitForFunction(() => window.__hybrid.pres.stages.length === 5 && !window.__hybrid.pres.building && window.__hybrid.pres.timing.stageMs.length > 0, null, { timeout: 300000, polling: 100 }); out.performance.firstStartupMs = Date.now() - tE;
  const p0 = await P();
  // Node reproduction of every stage
  const repro = []; for (const s of p0.stages) { const n = nodeOf(s.input); const fm = S.finalMetrics(n, win, S.landRoute(n.render)); const { network: nn, ...nr } = n.signatures; const { network: sn, ...sr } = s.signatures; repro.push({ id: s.id, sig: J(n.signatures) === J(s.signatures), sigNoNetwork: J(nr) === J(sr), network: [sn, nn], hash: S.geometryHash(n.render) === s.geometryHash, metrics: J({ ...fm, route: fm.route?.networkM }) === J({ ...s.metrics, route: s.metrics.route?.networkM }), route: n.valid && S.landRoute(n.render).networkM === s.route.networkM }); }
  out.stages = p0.stages.map(s => ({ id: s.id, label: s.label, signatures: s.signatures, geometryHash: s.geometryHash, routeM: s.route.networkM, buildingsStudy: s.metrics.buildings.study, water: s.metrics.waterAreaM2.study, bridges: s.metrics.bridges.cell, landUse: (s.input.landUse ?? []).length, dna: (s.input.dna ?? []).length, canal: Boolean(s.input.canal) }));
  check('N1 · every narrative stage is a reproducible generated city: regenerated from its saved inputs in Node it gives the same signatures, geometry hash, final metrics and O → D route (S1 original, S2 + K1, S3 + C2, S4 + DNA / density, S5 + 16 Waterfront Commons). Known, pre-existing exception (recorded in the HYBRID-01.5 evidence since HYBRID-05.1, checks 10 / 11): for the plain baseline only, the NETWORK signature differs between the browser worker (48E935B5) and Node (83597867) while blocks, lots, buildings, geometry hash and metrics are identical', repro.length === 5 && repro.every(r => (r.sig || (r.id === 'S1' && r.sigNoNetwork && r.network[0] === '48E935B5' && r.network[1] === '83597867')) && r.hash && r.metrics && r.route) && out.stages[4].landUse === 16 && out.stages[1].canal && !out.stages[0].canal, J(repro));
  check('B1 · Presentation Mode: large visualization, the editor panel hidden, the presentation panel shown with the stage, its intention, intervention, measured consequence and metrics; the city shown is the committed stage S1 (generated city, no overlay)', p0.active && p0.panelVisible && p0.editorHidden && p0.stageId === 'S1' && /generated city/.test(p0.state) && !p0.ref, J({ startupMs: out.performance.firstStartupMs, buildMs: p0.timing.buildMs, state: p0.state }));
  await page.click('#presV3d'); await page.waitForTimeout(300); await page.evaluate(() => window.__hybrid.applyPreset('overview')); await page.waitForTimeout(200);
  await shot('hybrid-11-a-presentation-overview-after.png', 'A · Presentation overview: stage A (procedural city) in 3D Massing, preset "Full hybrid city", narrative panel with measured metrics');
  await page.click('#presV2d'); await page.waitForTimeout(200); await shot('hybrid-11-b-original-city-after.png', 'B · stage A, the original procedural hybrid city, 2D Plan');
  // ---- replay S1 → S5, then back; every stage = Node
  const replay = []; for (let k = 1; k < 5; k += 1) { const t = Date.now(); await page.click('#presNext'); await page.waitForTimeout(120); const p = await P(); const cmp = await page.evaluate(() => window.__hybrid.compare); replay.push({ stage: p.stageId, shown: cmp.shown, ms: Date.now() - t, sig: p.stages[k].signatures.buildings }); if (k === 2) { await page.click('#presVsplit'); await page.waitForTimeout(300); await page.evaluate(() => window.__hybrid.applyPreset('k1')); await page.waitForTimeout(200); await shot('hybrid-11-c-canal-crossing-after.png', 'C · stage C: K1 canal + designer-selected crossing C2, 2D Plan | 3D Massing side by side, preset "K1 canal + crossing"'); } if (k === 3) { await page.evaluate(() => window.__hybrid.applyPreset('venice')); await page.waitForTimeout(200); await shot('hybrid-11-d-dna-density-after.png', 'D · stage D: Manhattan-DNA strokes north-west of the river + denser K1 edge, 2D | 3D, preset "Venice waterfront" (the DNA area at the district edge)'); } if (k === 4) { await page.evaluate(() => window.__hybrid.applyPreset('commons')); await page.waitForTimeout(200); await shot('hybrid-11-e-waterfront-commons-after.png', 'E · stage E: Waterfront Commons on the 16 K1 lots (green open space), 2D | 3D, preset "Waterfront Commons"'); } }
  await page.click('#presPrev'); await page.click('#presPrev'); await page.waitForTimeout(150); const back = await P(); const backCmp = await page.evaluate(() => window.__hybrid.compare);
  check('B2 · scenario replay: Next / Previous step through S1 → S5 and back, each step shows exactly that stage\'s committed city (Compare shows the stage scenario; no regeneration, no interpolation)', replay.map(r => r.stage).join() === 'S2,S3,S4,S5' && replay.every(r => r.shown === r.stage) && back.stageId === 'S3' && backCmp.shown === 'S3' && back.timing.buildMs.length === 5, J({ replay, back: back.stageId }));
  // ---- camera presets and synchronized 2D | 3D world coordinates
  const cams = {}; for (const c of ['overview', 'manhattan', 'venice', 'k1', 'commons', 'massing']) { await page.evaluate(n => window.__hybrid.applyPreset(n), c); await page.waitForTimeout(60); cams[c] = await page.evaluate(() => ({ cam: window.__hybrid.cameraState3d(), frame: window.__hybrid.compare.frame })); }
  await page.evaluate(() => window.__hybrid.showStage(4)); await page.evaluate(() => window.__hybrid.applyPreset('k1')); await page.waitForTimeout(100); const k1Again = await page.evaluate(() => window.__hybrid.cameraState3d());
  const centre = await page.evaluate(() => window.__hybrid.project3d(1985, 1218));
  const view2d = await page.evaluate(() => ({ a: window.__hybrid.compare.view, s: window.__hybrid.screen({ x: 1985, z: 1218 }) })); await page.evaluate(() => window.__hybrid.showStage(1)); await page.waitForTimeout(100); const view2dB = await page.evaluate(() => ({ a: window.__hybrid.compare.view, s: window.__hybrid.screen({ x: 1985, z: 1218 }) }));
  check('B3 · camera presets: six presets (full city, Manhattan grid, Venice waterfront, K1 + crossing, Waterfront Commons, massing comparison) give distinct views; the same preset gives the identical camera on another stage; its world target projects to the centre of the 3D view; the 2D plan keeps the same world-to-screen mapping across stages', new Set(Object.values(cams).map(c => J(c.cam))).size === 6 && J(k1Again) === J(cams.k1.cam) && Math.abs(centre.ndcX) < 0.01 && Math.abs(centre.ndcY) < 0.01 && J(view2d) === J(view2dB) && cams.overview.frame === 'cell' && cams.k1.frame === 'study', J({ centre, frames: Object.fromEntries(Object.entries(cams).map(([k, v]) => [k, v.frame])) }));
  // ---- synchronized comparison: S5 against S4 (commons vs developed), and S5 against S1
  await page.evaluate(() => window.__hybrid.showStage(4)); await page.selectOption('#presCompare', 'S4'); await page.waitForTimeout(300); await page.evaluate(() => window.__hybrid.applyPreset('commons')); await page.waitForTimeout(200);
  const c54 = await P(); const sum54 = (await page.evaluate(() => window.__hybrid.compare)).summary; const q54 = await page.evaluate(() => window.__hybrid.presConseq('S4', 'S5'));
  await shot('hybrid-11-f-synchronized-2d-3d-compare.png', 'F · synchronized comparison, stage E against D: 2D Plan (difference overlay) and 3D Massing (green new, red ghosts removed) with identical world coordinates; the panel separates direct and same-block secondary changes');
  const n4 = nodeOf(c54.stages[3].input); const n5 = nodeOf(c54.stages[4].input); const bk = b => b.polygon.map(p => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`).join('|'); const k5 = new Set(n5.render.buildings.map(bk)); const removed = n4.render.buildings.filter(b => !k5.has(bk(b))).length;
  check('B4 · comparison uses final generated cities: S5 against S4 removes exactly the buildings Node finds (commons lots), all direct, 0 secondary, 0 unexpected; the panel names the overlay and the claims it does not make (frontage ≠ commerce, adjacency ≠ access)', sum54.buildings.removed.cell === removed && q54.totals.direct > 0 && q54.totals.secondary === 0 && q54.totals.unexpected === 0 && /comparison overlay/.test(c54.compareNote) && /not commercial activity/.test(c54.compareNote) && /not proof of pedestrian access/.test(c54.compareNote) && c54.ref === 'S4', J({ removed: [sum54.buildings.removed.cell, removed], totals: q54.totals }));
  await page.selectOption('#presCompare', 'S1'); await page.waitForTimeout(300); await page.evaluate(() => window.__hybrid.applyPreset('massing')); await page.click('#presV3d'); await page.waitForTimeout(250);
  const q51 = await page.evaluate(() => window.__hybrid.presConseq('S1', 'S5'));
  // ---- export of the committed comparison (G)
  const tX = Date.now(); const [dl1] = await Promise.all([page.waitForEvent('download'), page.click('#presExport')]); const exportMs = Date.now() - tX; const exp = await page.evaluate(() => { const e = window.__hybrid.exportPresentation(); return { meta: e.meta, url: e.url }; });
  const png = Buffer.from(exp.url.split(',')[1], 'base64'); const gPath = path.join(shots, 'hybrid-11-g-final-comparison-export.png'); await writeFile(gPath, png); out.screenshots['hybrid-11-g-final-comparison-export.png'] = { path: path.relative(root, gPath).split(path.sep).join('/'), caption: 'G · Export view (1920 × 1080): stage E against A in 3D Massing, preset "Massing comparison", with the scenario identity (seed, generator version, signatures, geometry hash) and the key final metrics' };
  const w = png.readUInt32BE(16); const h = png.readUInt32BE(20);
  check('B5 · export: one click saves a 1920 × 1080 PNG of the actual rendered view plus its metrics JSON; the sheet names stage, comparison, seed, generator version, buildings signature and geometry hash of the committed S5 city (= Node), and its final metrics', w === 1920 && h === 1080 && /\.png$/.test(dl1.suggestedFilename()) && exp.meta.stage === 'S5' && exp.meta.reference === 'S1' && J(exp.meta.signatures) === J(n5.signatures) && exp.meta.geometryHash === S.geometryHash(n5.render) && /comparison overlay/.test(exp.meta.lines[0]) && /seed 6202/.test(exp.meta.lines[1]), J({ size: [w, h], file: dl1.suggestedFilename(), lines: exp.meta.lines.map(l => l.slice(0, 90)), exportMs, q51: q51.totals }));
  // ---- back to the editor: nothing lost; the editor still works; re-entering reuses the stages
  const longPres = await page.evaluate(() => window.__long.slice());
  await page.click('#presExit'); await page.waitForTimeout(300);
  const ed1 = await page.evaluate(() => ({ key: window.__hybrid.draftKey, mode: window.__hybrid.mode, view: window.__hybrid.view3d.view, scenarios: window.__hybrid.scenarios.length, state: window.__hybrid.workspace.state.kind, applied: window.__hybrid.applied.signatures, panel: !document.getElementById('presPanel').hidden, editor: getComputedStyle(document.querySelector('.panel > header')).display !== 'none' }));
  const tA = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const applyMs = Date.now() - tA; const ed2 = await page.evaluate(() => ({ dna: (window.__hybrid.applied.input.dna ?? []).length, mode: window.__hybrid.mode }));
  for (const b of ['modeEdit', 'modeBridges', 'modeCanal', 'modeDensity', 'modeLand', 'modeView']) await page.click(`#${b}`);
  const tR = Date.now(); await page.click('#presOpen'); await page.waitForTimeout(400); const re = await P(); const reMs = Date.now() - tR; await page.click('#presExit'); await page.waitForTimeout(200);
  check('B6 · free design preserved: Back to the design editor restores the editor panel, the DNA mode, the 2D view and the unapplied DNA draft (same draft key), the applied city and the user\'s scenarios untouched; Apply then commits that draft; every editing mode opens; re-entering Presentation reuses the generated stages (no rebuild)', ed1.key === ed0.key && ed1.mode === 'dna' && ed1.view === ed0.view && ed1.scenarios === ed0.scenarios && ed1.state === 'draft' && J(ed1.applied) === J(applied0) && !ed1.panel && ed1.editor && ed2.dna === 1 && re.timing.buildMs.length === 5 && re.active, J({ before: ed0, after: { key: ed1.key === ed0.key, mode: ed1.mode, view: ed1.view, state: ed1.state }, applyMs, reEnterMs: reMs }));
  // ---- performance
  const fin = await P(); const v3 = await page.evaluate(() => window.__hybrid.view3d);
  out.performance = { ...out.performance, stageBuildMs: fin.timing.buildMs, reEnterMs: reMs, stageSwitchMs: fin.timing.stageMs, cameraMs: fin.timing.cameraMs, exportMs: fin.timing.exportMs, switch2d3dMs: v3.switchMs, prep3dMs: v3.prepMs, meshCache: v3.stats.cached, gpu: v3.stats.memory, longTasksInPresentation: longPres };
  check('B7 · performance: first startup generates the five stages once (≤ 15 s, progress shown) and re-entering takes < 1 s; stage switches and camera presets < 100 ms; the first view of a new comparison pair ≤ 1.5 s (HYBRID-05 difference + consequences + 3D comparison meshes, cached afterwards); 2D / 3D switch ≤ 1 s; export ≤ 2 s; 3D mesh cache bounded (≤ 6 cities); no browser errors', out.performance.firstStartupMs <= 15000 && reMs < 1000 && Math.max(...fin.timing.stageMs) < 100 && Math.max(0, ...fin.timing.compareFirstMs) <= 1500 && Math.max(...fin.timing.cameraMs) < 100 && Math.max(...v3.switchMs) <= 1000 && Math.max(...fin.timing.exportMs) <= 2000 && v3.stats.cached <= 6 && !errors.length, J({ startup: out.performance.firstStartupMs, build: fin.timing.buildMs, reEnter: reMs, stage: { max: Math.max(...fin.timing.stageMs) }, compareFirst: fin.timing.compareFirstMs, camera: { max: Math.max(...fin.timing.cameraMs) }, export: fin.timing.exportMs, switch: { max: Math.max(...v3.switchMs) }, cache: v3.stats.cached, longTasks: longPres.length, longest: Math.max(0, ...longPres.map(t => t.ms)), errors: errors.slice(0, 3) }));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
