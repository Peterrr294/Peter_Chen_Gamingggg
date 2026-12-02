// A City of Cities — FINAL-02 Production QA & Preview Readiness.
// Serves the PRODUCTION build (dist/) with the Firebase Hosting local server (`firebase serve --only hosting`, the real
// firebase.json routing; nothing is published) and checks: routes, nested / bare / unknown paths, MIME types and cache headers,
// the complete visitor journey with real clicks at 1920×1080 and 1440×900, deep links and refreshes, clean-session performance
// (incl. the 20-pair comparison warm-up), research integrity, protected files. Screenshots A–F.
// Usage: npm run build && node --max-old-space-size=8192 scripts/verify-final-02.mjs
import { access, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence'); const evidence = path.join(evDir, 'final-02.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-02');
const out = { task: 'FINAL-02 Production QA & Preview Readiness', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const H12 = JSON.parse(await readFile(path.join(evDir, 'hybrid-12.json'), 'utf8')); const FX = JSON.parse(await readFile(path.join(evDir, 'hybrid-12/final-design.json'), 'utf8'));
const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const fNode = G.generateHybrid({ controlPoints: FX.controlPoints, preset: FX.preset, bridgeEdits: FX.bridgeEdits, canal: FX.canal, density: FX.density, dna: FX.dna, landUse: FX.landUse, reuseUrban: false });

// ---------- Firebase Hosting local server over dist/ ----------
const PORT = 5055; const BASE = `http://127.0.0.1:${PORT}`;
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
// Reuse a running `firebase serve --only hosting --port 5055` (started separately, recommended on Windows); otherwise start one.
let fb = null; let fbLog = '';
if (!(await ready(`${BASE}/exhibition/index.html`))) { fb = spawn('firebase serve --only hosting --port 5055 --host 127.0.0.1 --project gameeeee-zc626', { cwd: root, shell: true, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); fb.stdout.on('data', d => { fbLog += d; }); fb.stderr.on('data', d => { fbLog += d; }); }
out.firebaseServer = fb ? 'started by the verifier' : 'external firebase serve (already running)';
let browser; const errors = []; out.screenshots = {}; out.performance = {};
try {
  for (let i = 0; i < 120 && !(await ready(`${BASE}/exhibition/index.html`)); i += 1) await new Promise(r => setTimeout(r, 500));
  // ---- routes, MIME, cache
  const assets = await readdir(path.join(root, 'dist/assets')); const pick = re => assets.find(f => re.test(f));
  const probes = { landing: '/index.html', exhibition: '/exhibition/index.html', exhibitionBare: '/exhibition/', exhibitionNoSlash: '/exhibition', sandbox: '/experiments/hybrid-dual-mobility/index.html', sandboxDeep: '/experiments/hybrid-dual-mobility/index.html?from=exhibition&load=final', unknown: '/no-such-page/at-all', moduleJs: `/assets/${pick(/^exhibition-.*\.js$/)}`, generationWorker: `/assets/${pick(/^hybridWorker-.*\.js$/)}`, consequencesWorker: `/assets/${pick(/^consequencesWorker-.*\.js$/)}`, scenarioJson: `/assets/${pick(/^final-design-.*\.json$/)}`, glb: `/assets/${pick(/\.glb$/)}`, png: `/assets/${pick(/^hybrid-12-final-design-3d-after-.*\.png$/)}`, css: `/assets/${pick(/^exhibition-.*\.css$/)}` };
  const http = {}; for (const [k, p] of Object.entries(probes)) { try { const r = await fetch(`${BASE}${p}`, { redirect: 'manual' }); const body = r.status === 200 && /html/.test(r.headers.get('content-type') ?? '') ? await r.text() : ''; http[k] = { path: p, status: r.status, type: r.headers.get('content-type'), cache: r.headers.get('cache-control'), location: r.headers.get('location'), title: (body.match(/<title>([^<]*)/) ?? [])[1] ?? null }; } catch (e) { http[k] = { path: p, error: e.message }; } }
  out.http = http;
  const ok = k => http[k]?.status === 200; const typeOf = k => http[k]?.type ?? '';
  check('D1 · Firebase Hosting (local `firebase serve` of dist/ with the real firebase.json): landing, exhibition, sandbox and the sandbox deep link return 200 with the right page; the bare /exhibition/ resolves to the exhibition; an unknown path falls back to the landing page (rewrite); JS modules and both Workers are served as JavaScript, the scenario file as JSON, GLB / PNG / CSS with their types', ['landing', 'exhibition', 'sandbox', 'sandboxDeep', 'unknown', 'moduleJs', 'generationWorker', 'consequencesWorker', 'scenarioJson', 'glb', 'png', 'css'].every(ok) && /Exhibition/.test(http.exhibition.title) && /Exhibition/.test(http.exhibitionBare.title ?? '') && /A City of Cities/.test(http.unknown.title ?? '') && ['moduleJs', 'generationWorker', 'consequencesWorker'].every(k => /javascript/.test(typeOf(k))) && /json/.test(typeOf('scenarioJson')) && /gltf|octet/.test(typeOf('glb')) && /png/.test(typeOf('png')) && /css/.test(typeOf('css')), J(Object.fromEntries(Object.entries(http).map(([k, v]) => [k, `${v.status} ${v.type ?? ''}${v.location ? ` → ${v.location}` : ''}${v.title ? ` "${v.title}"` : ''}`]))));
  // ---- browser
  const { chromium } = await import('playwright-core');
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const clean = async vp => { const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 }); const p = await ctx.newPage(); p.on('pageerror', x => errors.push(x.message)); p.on('console', x => { if (x.type() === 'error') errors.push(x.text()); }); await p.addInitScript(() => { window.__long = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push({ t: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch {} }); return p; };
  const shot = async (p, name, caption) => { const f = path.join(shots, name); await p.screenshot({ path: f }); out.screenshots[name] = { path: path.relative(root, f).split(path.sep).join('/'), caption: `FINAL-02 · production build via Firebase Hosting local server · ${caption}` }; };
  // ===== journey at 1920 × 1080 (clean session, real clicks)
  const p = await clean({ width: 1920, height: 1080 });
  await p.goto(`${BASE}/exhibition/index.html`); await p.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 }); await p.waitForTimeout(800);
  const exLoad = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; const res = performance.getEntriesByType('resource'); return { domContentLoadedMs: Math.round(n.domContentLoadedEventEnd), loadMs: Math.round(n.loadEventEnd), js: res.filter(r => /\.js$/.test(r.name)).map(r => ({ f: r.name.split('/').pop(), kb: Math.round((r.encodedBodySize || r.transferSize) / 1024), ms: Math.round(r.duration) })), pngBeforeScroll: res.filter(r => /\.png$/.test(r.name)).length, glb: res.filter(r => /\.glb$/.test(r.name)).length, long: window.__long.slice(), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; });
  await shot(p, 'final-02-a-exhibition-landing-after.png', 'A · exhibition opening view at 1920 × 1080 (seed 6202, scenario O in 3D)');
  // read the research
  const content = await p.evaluate(() => ({ numbers: window.__exhibition.numbers, limits: [...document.querySelectorAll('#limits li')].map(l => l.textContent), p1p2: document.querySelector('#exp-final .reading')?.textContent ?? '', notTypology: /not show:.*new urban typology/s.test(document.querySelector('#explore').textContent), levels: [...document.querySelectorAll('.findings .level')].map(l => l.textContent) }));
  await p.evaluate(() => window.scrollTo(0, document.querySelector('#explore .findings').getBoundingClientRect().top + scrollY - 70)); await p.waitForTimeout(700);
  await shot(p, 'final-02-b-research-overview-after.png', 'B · research overview: three levels of evidence and the 83-building analysis (scenario B-C vs B-A / B-B, evidence hybrid-12.json)');
  const lazy = await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /\.png$/.test(r.name)).length);
  out.performance.exhibition = { ...exLoad, pngAfterScrollToResearch: lazy };
  // enter the sandbox via "Open the final design F" (the exhibition's own link)
  const tF = Date.now(); await Promise.all([p.waitForURL(/hybrid-dual-mobility/), p.click('a.cta.ghost[href*="load=final"]')]);
  await p.waitForFunction(() => window.__hybrid?.urlIntent?.status === 'applied' && window.__hybrid.ready && (window.__hybrid.applied?.input?.landUse ?? []).length > 0, null, { timeout: 300000, polling: 100 }); const openFMs = Date.now() - tF;
  await p.waitForFunction(() => !window.__hybrid.conseqPending && window.__hybrid.conseq, null, { timeout: 60000, polling: 100 });
  const sF = await p.evaluate(() => ({ sig: window.__hybrid.applied.signatures, conseq: window.__hybrid.conseq.totals, chips: window.__hybrid.workspace.chips, applies: window.__hybrid.timing.applies.length, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }));
  await shot(p, 'final-02-c-interactive-sandbox-after.png', 'C · interactive sandbox opened from the exhibition with "Open the final design F": scenario F regenerated from its export; state chips and measured consequences');
  const t3 = Date.now(); await p.click('#view3d'); await p.waitForFunction(() => window.__hybrid.view3d?.records, null, { timeout: 30000 }); const v3 = await p.evaluate(() => { const v = window.__hybrid.view3d; return { b: v.records.buildings.length, initMs: v.initMs, prepMs: v.prepMs, switchMs: v.switchMs }; }); const sw3 = Date.now() - t3;
  await p.evaluate(() => window.__hybrid.lookAt3d(2010, 1080, { zoom: 1.25, azDeg: 330, elevDeg: 50 })); await p.waitForTimeout(300);
  await shot(p, 'final-02-d-3d-massing-after.png', 'D · 3D massing of scenario F (real footprints, heights and ground levels; decks and K1 bed inferred, labelled)');
  const fps = await p.evaluate(() => window.__hybrid.fps3d(1500)); await p.click('#view2d'); await p.waitForTimeout(200);
  // scenario comparison: save F, Undo to the procedural city, save, Compare F against it
  // opening the exported file registers it as scenario F (HYBRID-05 scenario import), so Save is already 'Saved as F'
  const importedF = await p.evaluate(() => ({ n: window.__hybrid.scenarios.length, ids: window.__hybrid.scenarios.map(x => x.id), saveLabel: document.getElementById('scSave').textContent, saveDisabled: document.getElementById('scSave').disabled }));
  await p.click('#undo'); await p.waitForTimeout(400); await p.click('#scSave'); await p.waitForFunction(n => window.__hybrid.scenarios.length === n + 1, importedF.n, { timeout: 30000 });
  const refId = await p.evaluate(() => window.__hybrid.scenarios.find(x => x.id !== 'F').id);
  await p.click('#modeCompare'); await p.evaluate(r => { window.__hybrid.showScenario('F'); window.__hybrid.setReference(r); }, refId); await p.waitForTimeout(500);
  const cmp = await p.evaluate(() => ({ summary: window.__hybrid.compare.summary, sw: window.__hybrid.switchTiming, scen: window.__hybrid.scenarios.map(s => ({ id: s.id, sig: s.signatures.buildings, route: s.route.networkM })) }));
  await shot(p, 'final-02-e-scenario-comparison-after.png', 'E · scenario comparison in the sandbox: F (imported from its export as scenario F) against the procedural city (saved after Undo), same camera; green new, red removed, amber new height');
  await p.click('#view3d'); await p.waitForTimeout(400); await p.evaluate(() => window.__hybrid.lookAt3d(2010, 1080, { zoom: 1.25, azDeg: 330, elevDeg: 50 })); await p.waitForTimeout(300);
  await shot(p, 'final-02-f-final-outcome-3d-compare.png', 'F · final integrated research outcome: F against the procedural city in 3D Compare, identical camera');
  await p.click('#view2d');
  const sandboxLong = await p.evaluate(() => window.__long.slice());
  // return to the exhibition
  await Promise.all([p.waitForURL(/exhibition\/index\.html/), p.click('#toExhibition')]); await p.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 });
  out.journey1920 = { importedF, openFMs, sF, v3, switchTo3dMs: sw3, fps, compare: { bridges: cmp.summary.bridges, buildings: cmp.summary.buildings, scenarios: cmp.scen }, returned: true };
  const pw = H12.experiments.dna.patchworkTest; const stack = [pw.buildingsOfC.sameAsBoth + pw.buildingsOfC.sameAsManhattanOnly + pw.buildingsOfC.sameAsVeniceOnly, pw.newBuildingsByRule.blended, pw.newBuildingsByRule.pure];
  check('J1 · visitor journey at 1920 × 1080 (real clicks, clean session): exhibition → research (83-building analysis 32 / 25 / 26 = evidence) → "Open the final design F" regenerates F exactly as exported → 2D / 3D (1,207 buildings in 3D) → F is already listed as scenario F (imported from its export) → Undo → Save the procedural city → Compare F against the procedural city (bridge C2 added) → "Exhibition" link back', J(content.numbers.stack) === J(stack) && J(stack) === J([32, 25, 26]) && J(sF.sig) === J(FX.scenario.signatures) && J(sF.sig) === J(fNode.signatures) && sF.conseq.unexpected === 0 && v3.b === fNode.render.buildings.length && cmp.summary.bridges.added.includes('C2') && cmp.scen.length === 2 && importedF.ids.includes('F'), J(out.journey1920));
  await p.close();
  // ===== 1440 × 900: exhibition layout, sandbox layout, Presentation deep link (warm-up responsiveness)
  const q = await clean({ width: 1440, height: 900 });
  await q.goto(`${BASE}/exhibition/index.html#compare`); await q.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 }); await q.waitForTimeout(600);
  const ex1440 = await q.evaluate(() => ({ overflowX: document.documentElement.scrollWidth > innerWidth, navFits: document.querySelector('.top nav').getBoundingClientRect().right <= innerWidth, atCompare: Math.abs(document.querySelector('#compare').getBoundingClientRect().top) < 200 }));
  const tP = Date.now(); await q.goto(`${BASE}/experiments/hybrid-dual-mobility/index.html?from=exhibition&present=1`); await q.waitForFunction(() => window.__hybrid?.pres?.active && window.__hybrid.pres.stages.length === 5 && !window.__hybrid.pres.building, null, { timeout: 300000, polling: 200 }); const presStartMs = Date.now() - tP;
  // responsiveness DURING the background warm-up: a stage switch and a camera preset while pairs are still being computed
  const during = await q.evaluate(async () => { const w0 = { ...window.__hybrid.pres.warm }; const t0 = performance.now(); window.__hybrid.showStage(1); const a = performance.now() - t0; const t1 = performance.now(); window.__hybrid.applyPreset('k1'); const b = performance.now() - t1; const t2 = performance.now(); await new Promise(r => requestAnimationFrame(() => r())); const frame = performance.now() - t2; return { warmAtStart: w0, stageSwitchMs: +a.toFixed(1), presetMs: +b.toFixed(1), nextFrameMs: +frame.toFixed(1) }; });
  await q.waitForFunction(() => { const w = window.__hybrid.pres.warm; return w && w.done === w.asked; }, null, { timeout: 300000, polling: 200 });
  const warm = await q.evaluate(() => ({ warm: window.__hybrid.pres.warm, long: window.__long.slice(), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }));
  const firstCmp = []; for (const [k, r] of [[4, 'S4'], [4, 'S1'], [3, 'S2']]) firstCmp.push(+(await q.evaluate(([kk, rr]) => { const t = performance.now(); window.__hybrid.showStage(kk, { ref: rr }); return performance.now() - t; }, [k, r])).toFixed(1));
  const lay = await q.evaluate(() => { const c = document.getElementById('map').getBoundingClientRect(); return { mapInView: c.bottom <= innerHeight + 1 && c.right <= innerWidth, overflowX: document.documentElement.scrollWidth > innerWidth }; });
  await q.close();
  const warmLong = warm.long.filter(l => l.ms >= 50);
  out.performance.presentation1440 = { startupMs: presStartMs, during, warm: warm.warm, longTasksMs: warmLong.map(l => l.ms), heapMB: warm.heapMB, firstComparisonMs: firstCmp };
  check('J2 · 1440 × 900: exhibition deep link #compare lands on the comparison chapter without horizontal overflow and the navigation fits; Presentation deep link starts, the 20-pair background warm-up keeps the UI responsive (stage switch and camera preset during the warm-up < 100 ms, next frame < 100 ms), the first comparison after it is < 100 ms; the sandbox map is fully in view', !ex1440.overflowX && ex1440.navFits && ex1440.atCompare && warm.warm.done === 20 && during.stageSwitchMs < 100 && during.presetMs < 100 && during.nextFrameMs < 100 && Math.max(...firstCmp) < 100 && lay.mapInView && !lay.overflowX, J({ ex1440, ...out.performance.presentation1440, lay }));
  // ===== direct URL refresh: the deep links regenerate the same city after a reload
  const r = await clean({ width: 1920, height: 1080 }); await r.goto(`${BASE}/experiments/hybrid-dual-mobility/index.html?from=exhibition&load=final`); await r.waitForFunction(() => window.__hybrid?.urlIntent?.status === 'applied' && (window.__hybrid.applied?.input?.landUse ?? []).length > 0, null, { timeout: 300000, polling: 100 }); const s1 = await r.evaluate(() => window.__hybrid.applied.signatures);
  await r.reload(); await r.waitForFunction(() => window.__hybrid?.urlIntent?.status === 'applied' && (window.__hybrid.applied?.input?.landUse ?? []).length > 0, null, { timeout: 300000, polling: 100 }); const s2 = await r.evaluate(() => window.__hybrid.applied.signatures);
  await r.goto(`${BASE}/exhibition/index.html`); await r.reload(); await r.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 }); const exAgain = await r.evaluate(() => window.__exhibition.numbers); await r.close();
  check('R1 · direct URLs and refresh: the sandbox deep link ?load=final regenerates F identically after a reload (both = export); the exhibition reloads with the same evidence numbers', J(s1) === J(s2) && J(s1) === J(FX.scenario.signatures) && J(exAgain) === J(content.numbers), J({ s1: s1.buildings, s2: s2.buildings }));
  // ===== performance budget of the exhibition and the sandbox
  const exLong = out.performance.exhibition.long.filter(l => l.ms >= 50);
  out.performance.sandboxLongTasksMs = sandboxLong.filter(l => l.ms >= 50).map(l => l.ms);
  check('P2 · clean-session performance (production): exhibition ready ≤ 3 s, no GLB requested, figures below the fold load lazily (fewer PNG requests before scrolling than figures on the page), no exhibition long task ≥ 200 ms; opening F ≤ 10 s; 3D init ≤ 1 s; the longest main-thread task in the sandbox journey reported', out.performance.exhibition.loadMs <= 3000 && out.performance.exhibition.glb === 0 && out.performance.exhibition.pngBeforeScroll < 6 && !exLong.some(l => l.ms >= 200) && openFMs <= 10000 && v3.initMs <= 1000, J({ exhibition: { dcl: out.performance.exhibition.domContentLoadedMs, load: out.performance.exhibition.loadMs, pngBeforeScroll: out.performance.exhibition.pngBeforeScroll, pngAfterResearch: lazy, glb: out.performance.exhibition.glb, js: out.performance.exhibition.js, longTasks: exLong.map(l => l.ms), heapMB: out.performance.exhibition.heapMB }, openFMs, threeD: v3, sandboxLongestMs: Math.max(0, ...out.performance.sandboxLongTasksMs), sandboxHeapMB: sF.heapMB }));
  // ===== research integrity
  const rec = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean); const changed = []; for (const { hash, file } of rec) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
  const ng = rec.find(x => /seed-terrain\/NetworkGraph\.js$/.test(x.file));
  check('I1 · research integrity: F = its export = Node (1,207 buildings); the exhibition shows the three levels, the "not a new typology" statement, the corrected P1 / P2 reasoning (LAB-01A.1: correction stated, "Who is the bridge for?", withdrawn claim absent) and all nine limitations (incl. the seven HYBRID-12 limits); the network-signature algorithm (NetworkGraph.js) and the other protected files are unchanged; no browser error on any route', J(fNode.signatures) === J(FX.scenario.signatures) && fNode.render.buildings.length === 1207 && content.levels.length === 3 && content.notTypology && /F keeps P1/.test(content.p1p2) && /corrected after a controlled experiment/.test(content.p1p2) && /Who is the bridge for?/.test(content.p1p2) && !/landing cuts the programmed south quay/.test(content.p1p2) && content.limits.length === 9 && ['One principal site', 'parcel and building rules', 'not themselves hybridized', 'geometric potential', 'two disconnected', 'not a pedestrian accessibility simulation', 'prototype assumptions'].every(s => content.limits.some(l => l.includes(s))) && ng && changed.length === 0 && !errors.length, J({ protected: rec.length, networkGraph: Boolean(ng), changed, limits: content.limits.length, errors: errors.slice(0, 3) }));
} finally { await browser?.close(); if (fb) { try { spawn(`taskkill /pid ${fb.pid} /T /F`, { shell: true, stdio: 'ignore' }); } catch {} } }
out.firebaseServeLog = fbLog.split('\n').filter(Boolean).slice(0, 12);
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
