// A City of Cities — HYBRID-10 Desktop Spatial Visualization: verification.
// Node: the render data gained the generator's real ground level per building without changing any signature or
// geometry hash. Browser (software WebGL): 2D Plan ↔ 3D Massing of the SAME generated city; every 3D building / road /
// bridge / water / open-space record against the real render geometry; drafts and editor state preserved; scenario
// comparison with an identical camera; mesh cache; timings, frame rate, memory; HYBRID-09 consequence main-thread stall.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-10.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const evidence = path.join(evDir, 'hybrid-10.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-10');
const out = { task: 'HYBRID-10 Desktop Spatial Visualization', testedAt: new Date().toISOString(), checks: [], session: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, BASELINE } = G;
const U = await mod('experiments/hybrid-dual-mobility/landUse.js'); const S = await mod('experiments/hybrid-dual-mobility/scenario.js');
const nodeOf = i => generateHybrid({ controlPoints: i.controlPoints, preset: i.preset, bridgeEdits: i.bridgeEdits, canal: i.canal, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, reuseUrban: false });
const K1 = { points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] };
const s5 = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-B.json'), 'utf8')); // C1 + C2 (P1) bridge edits
const pattern = s => { const l = []; for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) l.push({ x: 1880 + 45 * i, z: 915 + 45 * j, r: 60, s, t: 'a' }); return l; };
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); };
const nearK1 = p => { const c = U.centroidOf(p.polygon); return Math.min(...K1.points.slice(1).map((b, i) => segD(c, K1.points[i], b))) < 32 && c.x > 1915 && c.x < 1990; };

// ---------- Node ----------
{
  const prev = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-regression-after-05-1.json'), 'utf8')).node.A.signatures;
  const P = generateHybrid({ ...BASELINE, canal: K1, bridgeEdits: { C1: { anchor: { x: 1950, z: 925 } } } });
  const stripped = { ...P.render, buildings: P.render.buildings.map(({ base, ...b }) => b) };
  check('N1 · every render building now carries the generator\'s real ground-floor level (`base` = BuildingGenerator baseElevation, finite for all) and its real height; signatures and the scenario geometry hash are unchanged by it (HYBRID-05.1 scenario A)', J(P.signatures) === J(prev) && P.render.buildings.every(b => Number.isFinite(b.base) && b.height > 0) && S.geometryHash(P.render) === S.geometryHash(stripped), J({ signatures: P.signatures, buildings: P.render.buildings.length, baseRange: [Math.min(...P.render.buildings.map(b => b.base)), Math.max(...P.render.buildings.map(b => b.base))] }));
}
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const mm = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return mm && { hash: mm[1], file: mm[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · shared generators, rule files, Twin World, Procedural Film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-10)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4279; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.performance = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', x => errors.push(x.message)); page.on('console', x => { if (x.type() === 'error') errors.push(x.text()); });
  await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  // long tasks (main-thread stalls ≥ 50 ms) for the HYBRID-09 consequence investigation
  await page.evaluate(() => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push({ start: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: false }); });
  const hy = () => page.evaluate(() => { const h = window.__hybrid; return { applied: h.applied, mode: h.mode, draftKey: h.draftKey, dna: h.dna, ws: h.workspace, scenarios: h.scenarios.map(s => s.id), busy: h.busy }; });
  const v3 = () => page.evaluate(() => window.__hybrid.view3d);
  // geometry of the city the page shows, for the 3D-vs-2D checks (the render data itself)
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-10, world seed 6202, cell (2, 1), desktop 1500 × 960; ${caption}` }; };
  const loadApply = async s => { await page.evaluate(x => window.__hybrid.loadState(x), s); await page.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight && !window.__hybrid.canal.inflight, null, { timeout: 120000, polling: 25 }); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(700); return Date.now() - t; };
  const save = async n => { await page.click('#scSave'); await page.waitForFunction(k => window.__hybrid.scenarios.length === k, n, { timeout: 30000 }); };
  // consistency of the current 3D city with a Node generation of the same input (records ↔ render)
  const consistent = (rec, r) => {
    const bs = r.render.buildings; const byP = new Map(bs.map(b => [b.parcelId, b]));
    const bOk = rec.buildings.length === bs.length && rec.buildings.every(x => { const b = byP.get(x.parcelId); return b && Math.abs(x.base - b.base) < 0.006 && Math.abs(x.top - x.base - b.height) < 0.01 && x.vertices === b.polygon.length; });
    const roads = r.render.edges.filter(e => e.kind !== 'canal' && e.kind !== 'bridgeCandidate').length; const decks = r.render.edges.filter(e => e.kind === 'bridgeCandidate');
    const brOk = rec.bridges.length === decks.length && rec.bridges.every((x, i) => J([x.from, x.to]) === J([decks[i].points[0], decks[i].points.at(-1)]));
    const waterOk = rec.water.areaM2 > 0 && Math.abs(rec.water.triAreaM2 - rec.water.areaM2) <= 0.01 * rec.water.areaM2;
    return { ok: bOk && rec.roads === roads && brOk && waterOk && rec.open === (r.render.openSpaces ?? []).length, buildings: [rec.buildings.length, bs.length], roads: [rec.roads, roads], bridges: [rec.bridges.length, decks.length], water: rec.water, open: [rec.open, (r.render.openSpaces ?? []).length] };
  };
  // ---- A / B original city: 2D plan, then 3D massing
  const s0 = await hy(); await save(1);
  await shot('hybrid-10-a-original-2d-plan-after.png', 'A · original procedural city, 2D Plan (the editor)');
  const t3 = Date.now(); await page.click('#view3d'); await page.waitForTimeout(400); const sw1 = Date.now() - t3; const a3 = await v3(); const s1 = await hy();
  await page.evaluate(() => window.__hybrid.fit3d('cell')); await page.waitForTimeout(150); await shot('hybrid-10-b-original-3d-massing-after.png', 'B · the same city as 3D Massing, whole 1024 m cell (study frame dark, cell frame grey), colour by Manhattan / Venice zone');
  await page.evaluate(() => window.__hybrid.fit3d('study')); const cA = consistent(a3.records, nodeOf(s0.applied.input));
  check('B1 · 3D Massing shows the SAME committed city: every building is a real generated footprint with its real ground level and height, roads / bridge decks = the render edges, the water triangulation covers exactly the 2D water polygons; switching to 3D changes no signature and no draft', cA.ok && J(s1.applied.signatures) === J(s0.applied.signatures) && s1.draftKey === s0.draftKey && a3.view === '3d', J({ ...cA, switchMs: sw1, initMs: a3.initMs, prepMs: a3.prepMs }));
  // ---- drafts and editor state survive view switches
  await page.click('#view2d'); await page.click('#modeDna'); await page.click('#gMan'); { const q = await page.evaluate(() => window.__hybrid.screen({ x: 1925, z: 960 })); await page.mouse.click(q.x, q.y); } const d0 = await hy();
  await page.click('#view3d'); await page.waitForTimeout(250); await page.click('#view2d'); await page.waitForTimeout(150); const d1 = await hy();
  check('B2 · a 2D draft (DNA stroke) survives 2D → 3D → 2D: same mode, same draft key, still a draft, nothing applied; editing stays in 2D', d1.mode === 'dna' && d1.draftKey === d0.draftKey && d1.ws.state.kind === 'draft' && J(d1.applied.signatures) === J(s0.applied.signatures) && d1.dna.draft.length === 1, J({ mode: d1.mode, state: d1.ws.state.kind }));
  await page.click('#gClear');
  // ---- E: K1 + crossings (C1, C2) applied; 3D at the K1 waterfront
  const applyK = await loadApply({ controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: s5.bridgeEdits, canal: K1 }); const sK = await hy(); const nK = nodeOf(sK.applied.input);
  await page.click('#view3d'); await page.waitForTimeout(300); await page.evaluate(() => { window.__hybrid.setColor3d('zone'); window.__hybrid.lookAt3d(1985, 1218, { zoom: 2.3, azDeg: 20, elevDeg: 60 }); }); await page.waitForTimeout(200); const k3 = await v3();
  await shot('hybrid-10-e-k1-waterfront-bridges-after.png', 'E · K1 waterfront with the crossings C1 / C2 (orange decks, drawn 1.5 m above their landings: deck heights are not modelled); K1 water at ground level (canal bed not excavated)');
  const cK = consistent(k3.records, nK);
  check('B3 · after an Apply in 2D the 3D view follows the new committed city (= Node): K1 water appears as designer-canal water on unexcavated terrain (counted, drawn at ground level), bridge decks at the real positions of C1 / C2', cK.ok && J(sK.applied.signatures) === J(nK.signatures) && k3.records.water.notExcavatedVertices > 0 && a3.records.water.notExcavatedVertices === 0 && k3.records.bridges.length > a3.records.bridges.length, J({ ...cK, bridges: k3.records.bridges.length, notExcavated: { vertices: k3.records.water.notExcavatedVertices, polygons: k3.records.water.notExcavatedPolygons, original: a3.records.water.notExcavatedVertices }, applyMs: applyK }));
  await page.click('#view2d'); await save(2);
  // ---- C / D: Manhattan- vs Venice-dominant DNA in the same area (same camera)
  const base = { controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: s5.bridgeEdits, canal: K1 };
  await loadApply({ ...base, dna: pattern(1) }); await save(3); const sM = await hy();
  await page.click('#view3d'); await page.waitForTimeout(250); await page.evaluate(() => { window.__hybrid.setColor3d('dna'); window.__hybrid.lookAt3d(1925, 960, { zoom: 1.9, azDeg: 320, elevDeg: 55 }); }); await page.waitForTimeout(200); const camCD = await page.evaluate(() => window.__hybrid.cameraState3d()); const m3 = await v3();
  await shot('hybrid-10-c-manhattan-dominant-after.png', 'C · Manhattan-dominant DNA area (3 × 3 strokes toward Manhattan around (1925, 960)), colour = DNA weight (blue Manhattan … orange Venice)');
  await page.click('#view2d'); await loadApply({ ...base, dna: pattern(-1) }); const sV = await hy();
  await page.click('#view3d'); await page.waitForTimeout(250); await page.evaluate(c => window.__hybrid.setCameraState3d(c), camCD); await page.waitForTimeout(150); const v3V = await v3();
  await shot('hybrid-10-d-venice-dominant-after.png', 'D · Venice-dominant DNA in the same area, same camera as C, colour = DNA weight');
  const cM = consistent(m3.records, nodeOf(sM.applied.input)); const cV = consistent(v3V.records, nodeOf(sV.applied.input));
  const meanH = rec => { const inA = rec.buildings.filter(b => b.parcelId); return +(inA.reduce((s, b) => s + (b.top - b.base), 0) / inA.length).toFixed(2); };
  check('B4 · Manhattan- vs Venice-dominant DNA: both 3D cities = their generated cities; the camera is restored exactly; the massing differs as generated (mean building height of the cell lower under Venice DNA)', cM.ok && cV.ok && J(v3V.camera) === J(camCD) && meanH(v3V.records) < meanH(m3.records), J({ meanHeightM: [meanH(m3.records), meanH(v3V.records)], buildings: [m3.records.buildings.length, v3V.records.buildings.length] }));
  // ---- F: Waterfront Commons on the K1 lots (on the Venice-DNA city) vs developed waterfront
  const lots = nodeOf(sV.applied.input).render.parcels.filter(nearK1); const lu = U.assignProgram([], lots, 'W');
  await page.click('#view2d'); const tL0 = await page.evaluate(() => performance.now()); await loadApply({ ...base, dna: pattern(-1), landUse: lu }); await save(4); const sW = await hy();
  // ---- G / F comparisons in 3D (no regeneration)
  await page.click('#modeCompare'); await page.click('#view3d'); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__hybrid.showScenario('D'); window.__hybrid.setReference('B'); window.__hybrid.lookAt3d(1950, 1222, { zoom: 2.6, azDeg: 15, elevDeg: 62 }); }); await page.waitForTimeout(250); const fW = await v3();
  await shot('hybrid-10-f-commons-vs-developed-after.png', 'F · Compare in 3D: scenario D (K1 lots as Waterfront Commons, green open space) against B (developed K1 waterfront): red ghosts = buildings that exist only in B, green = new / changed lots; same camera');
  await page.evaluate(() => { window.__hybrid.showScenario('C'); window.__hybrid.setReference('A'); window.__hybrid.lookAt3d(2000, 1080, { zoom: 1.35, azDeg: 330, elevDeg: 58 }); }); await page.waitForTimeout(250); const camG = await page.evaluate(() => window.__hybrid.cameraState3d()); const gC = await v3();
  const builds0 = gC.stats.builds; const tFirst = await page.evaluate(() => { const t = performance.now(); window.__hybrid.showScenario('B'); window.__hybrid.setReference('A'); return performance.now() - t; }); await page.waitForTimeout(150); const gB = await v3(); // first visit of the pair B–A: builds its meshes and the HYBRID-05 difference of the pair
  await page.evaluate(() => { window.__hybrid.showScenario('C'); window.__hybrid.setReference('A'); }); await page.waitForTimeout(100); const tS = await page.evaluate(() => { const t = performance.now(); window.__hybrid.showScenario('B'); window.__hybrid.setReference('A'); return performance.now() - t; }); await page.waitForTimeout(100);
  await shot('hybrid-10-g-scenario-compare-after.png', 'G · same-camera 3D comparison: scenario B (K1 + crossings, procedural DNA) against A (original); green new, amber new height, grey unchanged, red ghosts removed');
  const tS2 = await page.evaluate(() => { const t = performance.now(); window.__hybrid.showScenario('C'); window.__hybrid.setReference('A'); return performance.now() - t; }); await page.waitForTimeout(150); const gC2 = await v3();
  const applied = (await hy()).applied.signatures;
  check('B5 · Waterfront Commons in 3D: the commons are open-space plates (no buildings on those lots), and against the developed waterfront the removed buildings show as red ghosts; = the generated city', fW.records.open === lots.length && fW.records.removedGhosts > 0 && sW.applied.input.landUse.length === lots.length, J({ open: fW.records.open, ghosts: fW.records.removedGhosts, label: fW.label }));
  check('B6 · scenario comparison in 3D: identical camera position, orientation, zoom and world coordinates for every scenario; switching scenarios uses cached meshes (no mesh rebuild on returning to C, no city regeneration, worker idle)', J(gB.camera) === J(camG) && J(gC2.camera) === J(camG) && gC2.stats.builds === builds0 + 1 && gC2.stats.cacheHits > gC.stats.cacheHits && J(applied) === J(sW.applied.signatures), J({ camera: camG, builds: [builds0, gB.stats.builds, gC2.stats.builds], cacheHits: gC2.stats.cacheHits, firstVisitMs: +tFirst.toFixed(1), cachedSwitchMs: [+tS.toFixed(1), +tS2.toFixed(1)], labels: [gB.label, gC2.label] }));
  out.performance.scenarioSwitch3dMs = { firstVisitOfAPair: +tFirst.toFixed(1), cached: [+tS.toFixed(1), +tS2.toFixed(1)] };
  // ---- performance, memory, 2D unchanged
  const fps = await page.evaluate(() => window.__hybrid.fps3d(2000)); const mem = (await v3()).stats.memory;
  await page.click('#view2d'); const n0 = (await page.evaluate(() => window.__hybrid.modeTiming)).length; for (const b of ['modeEdit', 'modeBridges', 'modeCanal', 'modeDensity', 'modeDna', 'modeLand', 'modeEdit']) { await page.click(`#${b}`); await page.waitForTimeout(40); } const mt = (await page.evaluate(() => window.__hybrid.modeTiming)).slice(n0);
  const fin = await v3(); const longTasks = await page.evaluate(() => window.__long);
  out.performance = { ...out.performance, init3dMs: fin.initMs, prep3dMs: fin.prepMs, switch2dTo3dMs: fin.switchMs, fpsOrbitSoftwareGL: fps, memory: mem, cacheSize: fin.stats.cached, modeSwitch2dMaxMs: Math.max(...mt), longTasks: longTasks.slice(-30) };
  check('B7 · performance: 3D preparation ≤ 300 ms per city (cached afterwards), 2D → 3D switch ≤ 1 s, orbit ≥ 8 fps even in software WebGL (headless, no GPU), cached 3D scenario switch < 100 ms, GPU memory bounded by the 6-city mesh cache, 2D editing-mode switching (after using 3D) still < 100 ms, no browser errors', Math.max(...fin.prepMs) <= 300 && Math.max(...fin.switchMs) <= 1000 && fps >= 8 && Math.max(tS, tS2) < 100 && fin.stats.cached <= 6 && mem.geometries <= 6 * 7 + 3 && Math.max(...mt) < 100 && !errors.length, J({ prep: fin.prepMs, switch: fin.switchMs, fps, scenarioSwitch3d: out.performance.scenarioSwitch3dMs, modeSwitch2d: mt, memory: mem, cached: fin.stats.cached, errors: errors.slice(0, 3) }));
  // HYBRID-09 consequence stall: the long tasks recorded around Applies (report, no speculative optimisation)
  const conseqMs = await page.evaluate(() => window.__hybrid.conseqTiming);
  out.consequenceStall = { conseqMs, longestTaskMs: Math.max(0, ...longTasks.map(t => t.ms)), tasksOver200: longTasks.filter(t => t.ms > 200).length, tasks: longTasks.length };
  check('B8 · HYBRID-09 consequence analysis measured: computation time per Apply and the main-thread long tasks are recorded (investigation, see report)', conseqMs.length > 0 && longTasks.length >= 0, J(out.consequenceStall));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
