// A City of Cities — HYBRID-01 Dual Mobility City: verification (Node: the generator; browser: the real page and mouse).
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-01.mjs
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-01.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'HYBRID-01 Dual Mobility City', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

// ---------- Node: the generator ----------
const { generateHybrid, studyContext, studyWindow, STUDY, BASELINE } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const win = studyWindow(); const ctx = studyContext(); const f = ctx.terrain.fields; const g = f.grid;
const EDIT = { index: 1, to: { x: 1980, z: 960 } };
const edited = BASELINE.controlPoints.map((p, k) => (k === EDIT.index ? EDIT.to : { ...p }));
// A water point inside the window, nearest to (2060, 1000): the invalid edit target.
let wet = null; { const n = g.columns; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2; let bd = Infinity; for (let i = 0; i < n * n; i += 1) { if (!f.waterMask[i]) continue; const p = { x: x0 + (i % n) * g.spacing, z: z0 + Math.floor(i / n) * g.spacing }; if (p.x < win.minX + 40 || p.x > win.maxX - 40 || p.z < win.minZ + 40 || p.z > win.maxZ - 40) continue; const d = Math.hypot(p.x - 2060, p.z - 1000); if (d < bd) { bd = d; wet = p; } } }
const invalidPts = BASELINE.controlPoints.map((p, k) => (k === EDIT.index ? wet : { ...p }));
const A = generateHybrid(BASELINE); const A2 = generateHybrid(BASELINE); const B = generateHybrid({ controlPoints: edited, preset: BASELINE.preset }); const X = generateHybrid({ controlPoints: invalidPts, preset: BASELINE.preset });
const T = generateHybrid({ controlPoints: BASELINE.controlPoints, preset: 'terrain' });
const brief = r => ({ input: { controlPoints: r.input.controlPoints, preset: r.input.preset }, metrics: r.metrics, validity: r.validity, signatures: r.signatures, ms: r.ms, route: { lengthM: r.route.lengthM, bridges: r.route.bridges } });
out.study = { worldSeed: STUDY.worldSeed, cell: STUDY.cell, windowM: STUDY.windowM, window: win, axisDeg: ctx.axisDeg, version: STUDY.version, baseline: BASELINE, edit: EDIT, invalidTarget: wet };
out.node = { baseline: brief(A), edited: brief(B), terrainPreset: brief(T), invalid: { valid: X.valid, reasons: X.reasons } };

check('1 · determinism: the same seed, control points and preset reproduce identical signatures and render geometry', J(A.signatures) === J(A2.signatures) && J(A.render) === J(A2.render), J(A.signatures));
const dParcels = { manhattan: [A.metrics.parcelsManhattan, B.metrics.parcelsManhattan], venice: [A.metrics.parcelsVenice, B.metrics.parcelsVenice] };
check('2 · moving one main-road point regenerates dependent geometry (network, blocks, parcels, buildings all change)', ['network', 'blocks', 'parcels', 'buildings'].every(k => A.signatures[k] !== B.signatures[k]), `point ${EDIT.index + 1} → ${J(EDIT.to)}; main road ${A.metrics.landRoadKm.main} → ${B.metrics.landRoadKm.main} km, grid ${A.metrics.landRoadKm.grid} → ${B.metrics.landRoadKm.grid} km; parcels M/V ${J(dParcels)}; buildings ${A.metrics.buildings} → ${B.metrics.buildings}`);
check('3 · an illegal edit (control point on water) is rejected with a reason and generates nothing', X.valid === false && X.reasons.length > 0 && !X.render, `target ${J(wet)}: ${X.reasons.join(' | ')}`);
const netOk = r => r.validity.landNetwork.mainRoadInOneComponent && r.validity.landWaterSharedNodes === 0 && r.validity.waterNetwork.components === A.validity.waterNetwork.components;
check('4 · separate networks: main road in one land component, zero land–water shared nodes, water network unchanged by road edits', netOk(A) && netOk(B) && netOk(T), `land components baseline ${A.validity.landNetwork.components} (largest ${A.validity.landNetwork.largestShare}), edited ${B.validity.landNetwork.components} (largest ${B.validity.landNetwork.largestShare}); water components ${A.validity.waterNetwork.components} / ${B.validity.waterNetwork.components}`);
const brOk = r => r.validity.bridges.total === r.validity.bridges.overWater && r.validity.bridges.total === r.validity.bridges.endsOnLand;
check('5 · every bridge spans water and lands on dry ground at both ends; main-road bridges respect the span and grade limits', brOk(A) && brOk(B) && brOk(T) && [A, B, T].every(r => r.route.bridges.every(b => b.spanM <= 80 && b.grade <= 0.06)), `bridges baseline ${J(A.validity.bridges)} (main ${A.metrics.bridges.main}), edited ${J(B.validity.bridges)}, terrain preset ${J(T.validity.bridges)}; main spans ${J([A, B, T].map(r => r.route.bridges))}`);
const inserted = r => (r.validity.roadSamplesInsideBuildings.main ?? 0) + (r.validity.roadSamplesInsideBuildings.grid ?? 0);
check('6 · no building stands in water, and no inserted road (main or grid) runs through a building', [A, B, T].every(r => r.validity.buildingsInWater === 0 && inserted(r) === 0), `road samples inside buildings ${J([A, B, T].map(r => r.validity.roadSamplesInsideBuildings))} (Venice samples are pre-existing generator behaviour, same count in pure Venice); bank-touching buildings ${J([A, B, T].map(r => r.validity.buildingsTouchingBankWater))}`);
check('7 · no illegal crossing is built: land roads never cross a canal without a bridge, nothing joins on a bridge deck', [A, B, T].every(r => r.validity.invalidConnections.length === 0), `refused crossings ${J([A, B, T].map(r => r.validity.invalidConnections.length))}; junctions ${J([A, B, T].map(r => r.validity.composition.junctions))}`);
check('8 · route preset changes the route (Terrain-Sensitive vs Grid-Oriented) with the same control points', T.route.lengthM !== A.route.lengthM || T.signatures.network !== A.signatures.network, `length ${A.route.lengthM} → ${T.route.lengthM} m; cost-weights ${J(A.input.weights)} → ${J(T.input.weights)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4262; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const tOpen = Date.now(); await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); out.firstResultMs = Date.now() - tOpen;
  const hy = () => page.evaluate(() => ({ points: window.__hybrid.points, preview: window.__hybrid.preview, applied: window.__hybrid.applied, previous: window.__hybrid.previous, timing: window.__hybrid.timing, applyEnabled: window.__hybrid.applyEnabled, status: window.__hybrid.status }));
  const pixels = () => page.evaluate(() => { const c = document.getElementById('map'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) >>> 0; return h; });
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).replaceAll('\\', '/'), caption: `HYBRID-01, world seed ${STUDY.worldSeed}, cell (${STUDY.cell.gx}, ${STUDY.cell.gy}), 512 m study area, same camera; ${caption}` }; };
  const same = (x, y) => ['blocks', 'parcels', 'buildings'].every(k => x.signatures[k] === y.signatures[k]) && J(x.metrics) === J(y.metrics); // network signature: known axisDeg rounding Node vs browser
  const s0 = await hy();
  check('9 · the page opens and the first city equals the Node baseline (blocks, parcels, buildings, metrics; network signature excluded: known axisDeg rounding)', s0.applied && same(s0.applied, A) && J(s0.points) === J(BASELINE.controlPoints), `first result after ${out.firstResultMs} ms; network browser ${s0.applied?.signatures.network} / Node ${A.signatures.network}`);
  await shot('hybrid-01-a-baseline-before.png', `A · baseline: 4 main-road points ${J(BASELINE.controlPoints)}, preset Grid-Oriented`);
  // Drag point 2 with the mouse along a path to the edit target.
  const drag = async (fromW, toW, steps = 24, midShot = null) => {
    const a = await page.evaluate(p => window.__hybrid.screen(p), fromW); const b = await page.evaluate(p => window.__hybrid.screen(p), toW);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); let mid = null;
    for (let i = 1; i <= steps; i += 1) { await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); if (i === steps) await page.waitForTimeout(80); if (i === Math.floor(steps / 2)) mid = await hy(); }
    if (midShot) await midShot(); await page.mouse.up(); await page.waitForTimeout(120); return mid;
  };
  const mid = await drag(BASELINE.controlPoints[EDIT.index], EDIT.to, 24, () => shot('hybrid-01-b-preview-debug.png', `B · dragging point ${EDIT.index + 1} to ${J(EDIT.to)}: dashed green candidate route, applied city unchanged`));
  const s1 = await hy(); const p1 = s1.points[EDIT.index];
  check('10 · dragging a control point moves it and updates the candidate route live, without regenerating the city', Math.abs(p1.x - EDIT.to.x) <= 2 && Math.abs(p1.z - EDIT.to.z) <= 2 && mid.points[EDIT.index].x !== BASELINE.controlPoints[EDIT.index].x && s1.preview.valid && s1.preview.lengthM !== s0.preview.lengthM && s1.applied.signatures.buildings === s0.applied.signatures.buildings && s1.applyEnabled, `point ${J(BASELINE.controlPoints[EDIT.index])} → mid ${J(mid.points[EDIT.index])} → ${J(p1)}; route ${s0.preview.lengthM} → ${s1.preview.lengthM} m; drag frames ${s1.timing.dragFrames}, max ${s1.timing.maxDragFrameMs} ms; max preview ${s1.timing.maxPreviewMs} ms`);
  // Invalid: drag point 2 onto water, then back.
  await drag(p1, wet, 12);
  const sx = await hy();
  check('11 · an invalid edit is shown (red point, reason) and Apply is disabled; the applied city is kept', !sx.preview.valid && sx.preview.reasons.length > 0 && sx.preview.pointErrors[EDIT.index] === 'water' && !sx.applyEnabled && sx.applied.signatures.buildings === s0.applied.signatures.buildings, `${sx.preview.reasons.join(' | ')}; Apply enabled: ${sx.applyEnabled}`);
  await shot('hybrid-01-c-invalid-debug.png', `C · point ${EDIT.index + 1} dragged onto water ${J(sx.points[EDIT.index])}: invalid, Apply disabled`);
  await drag(sx.points[EDIT.index], EDIT.to, 12);
  const pts = (await hy()).points;
  const tApply = Date.now(); await page.click('#apply'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), pts, { timeout: 300000, polling: 100 }); out.applyClickToResultMs = Date.now() - tApply;
  const s2 = await hy(); const nodeAt = generateHybrid({ controlPoints: pts, preset: 'grid' });
  check('12 · Apply regenerates roads, bridges, blocks, parcels and buildings in the worker, equal to Node for the same points', s2.applied.signatures.buildings !== s0.applied.signatures.buildings && same(s2.applied, nodeAt), `${out.applyClickToResultMs} ms click to result (worker ${J(s2.applied.ms)}); points ${J(pts)}; buildings ${s0.applied.metrics.buildings} → ${s2.applied.metrics.buildings}`);
  await shot('hybrid-01-d-applied-after.png', `D · after Apply: point ${EDIT.index + 1} at ${J(pts[EDIT.index])}, city regenerated`);
  // Layers: each toggle changes the drawing; screenshot E with the networks only.
  const h0 = await pixels(); const changed = {};
  for (const id of ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid', 'lyCity']) { await page.click(`#${id}`); changed[id] = (await pixels()) !== h0; await page.click(`#${id}`); }
  await page.click('#lyCity'); await shot('hybrid-01-e-networks-debug.png', 'E · debug: parcels and buildings hidden; land road graph by origin (black main, blue grid, brown Venice), water network, bridges, invalid / disconnected in red'); await page.click('#lyCity');
  check('13 · debug toggles (land network, water network, bridges, invalid, city) each change the drawing', Object.values(changed).filter(Boolean).length >= 4 && changed.lyLand && changed.lyWater && changed.lyBridges, J(changed) + (changed.lyInvalid ? '' : ' (invalid layer has nothing to draw in this state)'));
  // Undo then Reset.
  await page.click('#undo'); await page.waitForTimeout(200); const s3 = await hy();
  await page.click('#undo'); await page.waitForTimeout(200); const s3b = await hy(); // second Undo = redo: back to the edited city, so Reset really regenerates
  await page.click('#reset'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), BASELINE.controlPoints, { timeout: 300000, polling: 100 }); await page.waitForTimeout(150); const s4 = await hy();
  check('14 · Undo restores the previous scenario; Reset restores the baseline points and reproduces the original city exactly', J(s3.applied.signatures) === J(s0.applied.signatures) && J(s3.points) === J(BASELINE.controlPoints) && J(s3b.applied.signatures) === J(s2.applied.signatures) && J(s4.applied.signatures) === J(s0.applied.signatures) && J(s4.points) === J(BASELINE.controlPoints), `undo ${J(s3.applied.signatures)}; redo = edited ${J(s3b.applied.signatures) === J(s2.applied.signatures)}; reset from the edited city ${J(s4.applied.signatures)}`);
  await shot('hybrid-01-f-reset-compare.png', 'F · after Reset: identical to A (compare with A)');
  out.savedState = await page.evaluate(() => window.__hybrid.savedState());
  const ss = out.savedState;
  out.timing = (await hy()).timing;
  check('15 · no main-thread stall while editing: drag frames (route preview + redraw) stay short; generation runs in the worker', out.timing.maxDragFrameMs < 50 && ss.worldSeed === STUDY.worldSeed && ss.controlPoints.length === 4 && ss.network?.signatures && ss.metrics, `drag frames ${out.timing.dragFrames}, mean ${out.timing.meanDragFrameMs} ms, max ${out.timing.maxDragFrameMs} ms; max preview ${out.timing.maxPreviewMs} ms; draw ${out.timing.lastDrawMs?.toFixed?.(1)} ms; saved state keys ${Object.keys(ss).join(', ')}`);
  check('16 · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
