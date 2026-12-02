// A City of Cities — TWIN-03 observation-first loading of the Manhattan x Fez showcase: verification.
// Usage: node --max-old-space-size=8192 scripts/verify-twin-03.mjs [--browser-only]   (do not edit sources while it runs)
// Same saved world as TWIN-01 / TWIN-02 (seed 6202, stage after = step 34, 36 regions). Before = &loader=serial (TWIN-01 load).
// Node: reference signature of growth step 35 (all 36 regions generated, one controller step). Browser: both loaders on the
// same device and snapshot, camera operated while the progressive loader runs, Grow to step 35, two screenshots.
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/city-of-cities/evidence/twin-03-observation-first-loading.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const saved = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/showcase/twin-01-manhattan-fez-6202.json'), 'utf8'));
const out = { task: 'TWIN-03 observation-first loading', testedAt: new Date().toISOString(), node: process.version, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };

// ---------- Node reference: step 35 ----------
if (!process.argv.includes('--browser-only')) {
  const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
  const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
  const w = WorldContext.restore(saved); const t = performance.now();
  for (const c of [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep)) w.generateChunk(c.chunkId);
  const r = new WorldGrowthController(w).step();
  out.nodeStep35 = { chunkId: r.event?.newChunkId ?? null, signatures: r.event ? w.chunks.get(r.event.newChunkId).outputs.signatures : null, ms: Math.round(performance.now() - t) };
  console.log(`Node reference step 35: ${out.nodeStep35.chunkId} (${out.nodeStep35.ms} ms)`);
} else {
  out.nodeStep35 = JSON.parse(await readFile(evidence, 'utf8')).nodeStep35;
}

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4251; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin&stage=after&showcase=twin-01`; // TWIN-04: the TWIN-01 snapshot (no longer the default)
const exists = async f => { try { await access(f); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; out.screenshots = {}; const errors = [];
const caption = c => `Seed 6202, Manhattan x Fez showcase, after contact (step 34), 36 regions, default progressive loader; ${c}`;
try {
  for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const open = async url => { const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 }); const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); const t = Date.now(); await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__originLab?.twinLoad?.().loading, null, { timeout: 120000 }); return { page, context, t }; };
  const done = p => p.waitForFunction(() => { const s = window.__originLab.twinLoad(); return (!s.loading && s.timing?.readyMs != null) || /ERROR/.test(document.querySelector('#statusText').textContent); }, null, { timeout: 1800000, polling: 500 });
  const load = p => p.evaluate(() => window.__originLab.twinLoad());
  const button = (p, n) => p.locator('#gui').getByText(n, { exact: true }).first();
  const shot = async (p, name, text) => { const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: caption(text) }; };
  const sigs = p => p.evaluate(() => window.__originLab.chunks().map(c => [c.chunkId, c.outputs?.signatures]).sort((a, b) => a[0].localeCompare(b[0])));
  const strip = l => JSON.stringify(l.map(([id, s]) => [id, { ...s, network: null }])); // known axisDeg rounding (TWIN-01, TWIN-02)
  const nodeSigs = saved.chunks.map(c => [c.chunkId, c.expectedSignatures]).sort((a, b) => a[0].localeCompare(b[0]));
  const summary = s => ({ firstRegionMs: s.timing.firstRenderMs, observationMs: s.timing.observeMs, allRegionsMs: s.timing.totalMs, worldReadyMs: s.timing.readyMs, previewMs: s.timing.previewMs, workers: s.timing.workers ?? null, warmMs: s.timing.warmMs ?? null, finishMs: s.timing.finishMs ?? null, frames: s.timing.frames, heapMB: s.timing.memoryMB });

  // Before: TWIN-01 serial load (main thread), same snapshot.
  const A = await open(`${base}&loader=serial`); await done(A.page);
  const sA = await load(A.page); out.serial = { ...summary(sA), pageS: Math.round((Date.now() - A.t) / 100) / 10 };
  const sigA = await sigs(A.page); const vegA = await A.page.evaluate(() => window.__originLab.vegetationStats()); const mmA = await A.page.evaluate(() => window.__originLab.mismatches());
  await A.context.close();
  console.log('serial', JSON.stringify(out.serial));

  // After: progressive load. Screenshot at the moment the observation area is complete, then operate the camera while it loads.
  const B = await open(base);
  const lockedEarly = (await load(B.page)).growLocked;
  await B.page.waitForFunction(() => window.__originLab.twinLoad().timing?.observeMs != null, null, { timeout: 1800000, polling: 100 });
  const atObserve = await load(B.page);
  await shot(B.page, 'twin-03-observe-early-after.png', `observation area complete at ${atObserve.timing.observeMs} ms, ${atObserve.regions} of 36 regions drawn, the rest still loading (status line)`);
  const cam0 = atObserve.camera; const box = await B.page.locator('#worldCanvas').boundingBox(); const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
  const latency = []; const probe = async () => { const t = Date.now(); await B.page.evaluate(() => 1); latency.push(Date.now() - t); };
  const tDrag = Date.now();
  await B.page.mouse.move(cx, cy); await B.page.mouse.down({ button: 'left' });
  for (let i = 1; i <= 12; i += 1) { await B.page.mouse.move(cx + i * 18, cy + i * 6); await probe(); }
  await B.page.mouse.up({ button: 'left' });
  for (let i = 0; i < 4; i += 1) { await B.page.mouse.wheel(0, -240); await probe(); await B.page.waitForTimeout(120); }
  const dragMs = Date.now() - tDrag;
  for (let i = 0; i < 10; i += 1) { await B.page.waitForTimeout(300); await probe(); }
  const afterUser = await load(B.page);
  const stillLoading = afterUser.loading; const cam1 = afterUser.camera;
  await done(B.page);
  const sB = await load(B.page); out.progressive = { ...summary(sB), pageS: Math.round((Date.now() - B.t) / 100) / 10 };
  console.log('progressive', JSON.stringify(out.progressive));
  out.interaction = { regionsWhenStarted: atObserve.regions, regionsWhenDone: afterUser.regions, stillLoading, dragAndZoomMs: dragMs, evaluateLatencyMs: { max: Math.max(...latency), median: latency.sort((a, b) => a - b)[Math.floor(latency.length / 2)] }, cameraAtObservation: cam0, cameraAfterUser: cam1, cameraAtReady: sB.camera, growLockedEarly: lockedEarly, growLockedAtReady: sB.growLocked };
  const sigB = await sigs(B.page); const vegB = await B.page.evaluate(() => window.__originLab.vegetationStats()); const mmB = await B.page.evaluate(() => window.__originLab.mismatches());
  const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.5);
  check('observation area visible clearly earlier than the serial load (same device, same snapshot)', out.progressive.observationMs < out.serial.observationMs / 2, `progressive ${out.progressive.observationMs} ms vs serial ${out.serial.observationMs} ms; first region ${out.progressive.firstRegionMs} vs ${out.serial.firstRegionMs} ms`);
  check('full world ready time reported for both loaders', out.progressive.worldReadyMs > 0 && out.serial.worldReadyMs > 0, `progressive ${out.progressive.worldReadyMs} ms (${out.progressive.workers} workers; regions ${out.progressive.allRegionsMs} ms, frontier warm-up ${out.progressive.warmMs} ms, connections + territory ${out.progressive.finishMs} ms) vs serial ${out.serial.worldReadyMs} ms`);
  const fields = m => [...new Set(m.flatMap(x => Object.keys({ ...x.expected, ...x.now }).filter(k => x.expected?.[k] !== x.now?.[k])))].sort();
  out.loadMismatches = { serial: { regions: mmA.map(x => x.chunkId).sort(), fields: fields(mmA) }, progressive: { regions: mmB.map(x => x.chunkId).sort(), fields: fields(mmB) } };
  const onlyNetwork = m => fields(m).every(k => k === 'network');
  check('all 36 region signatures equal the saved showcase in both loaders (network signature excluded: known axisDeg rounding); load mismatches only in network and the same regions in both loaders', sigB.length === 36 && strip(sigB) === strip(nodeSigs) && strip(sigA) === strip(nodeSigs) && onlyNetwork(mmA) && onlyNetwork(mmB) && JSON.stringify(out.loadMismatches.serial.regions) === JSON.stringify(out.loadMismatches.progressive.regions) && JSON.stringify(sigA) === JSON.stringify(sigB), `${sigB.length} regions; serial and progressive identical including network: ${JSON.stringify(sigA) === JSON.stringify(sigB)}; load mismatches ${mmA.length} / ${mmB.length}, fields ${JSON.stringify(fields(mmA))} / ${JSON.stringify(fields(mmB))}`);
  check('vegetation identical in both loaders (instance count and position hash)', vegA.instances === vegB.instances && vegA.hash === vegB.hash && vegB.chunks === 36, `${vegB.instances} instances, hash ${vegB.hash} / ${vegA.hash}`);
  check('camera operated while the rest loads: drag and zoom change the view while loading continues', stillLoading && !same(cam0.position, cam1.position), `regions ${atObserve.regions} → ${afterUser.regions} of 36 during the interaction; camera ${JSON.stringify(cam0.position)} → ${JSON.stringify(cam1.position)}`);
  check('the loader keeps the camera the user set', same(cam1.position, sB.camera.position) && same(afterUser.camera.target, sB.camera.target), `at ready ${JSON.stringify(sB.camera.position)}`);
  check('no stall of seconds while loading (longest frame gap and page response under 1 s)', sB.timing.frames.maxGapMs < 1000 && out.interaction.evaluateLatencyMs.max < 1000, `progressive: longest frame gap ${sB.timing.frames.maxGapMs} ms, ${sB.timing.frames.longFrames} frames over 200 ms, page response max ${out.interaction.evaluateLatencyMs.max} ms; serial: longest frame gap ${out.serial.frames.maxGapMs} ms`);
  check('Grow disabled until the world is ready, enabled after', lockedEarly.length >= 2 && lockedEarly.every(Boolean) && sB.growLocked.every(x => !x), `early ${JSON.stringify(lockedEarly)}, at ready ${JSON.stringify(sB.growLocked)}`);
  // Full world screenshot (overview), then one Grow.
  await button(B.page, 'Overview (both cities)').click(); await B.page.waitForTimeout(1500);
  await shot(B.page, 'twin-03-world-loaded-after.png', `full world ready at ${out.progressive.worldReadyMs} ms, overview camera`);
  await button(B.page, 'Grow one step').click();
  await B.page.waitForFunction(() => /^READY.*GROWTH STEP 35$|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 });
  out.grow = await B.page.evaluate(() => ({ status: document.querySelector('#statusText').textContent, timing: window.__originLab.growthTiming().at(-1) ?? null, chunk: window.__originLab.chunks().find(c => c.growthStep === 35) ?? null }));
  const g = out.grow.chunk; out.grow.chunk = g ? { chunkId: g.chunkId, signatures: g.outputs.signatures } : null;
  check('Grow after the progressive load reaches step 35 with the Node reference region (network excluded: known axisDeg rounding)', /GROWTH STEP 35/.test(out.grow.status) && g?.chunkId === out.nodeStep35.chunkId && JSON.stringify({ ...g.outputs.signatures, network: null }) === JSON.stringify({ ...out.nodeStep35.signatures, network: null }), `${out.grow.status}; ${g?.chunkId} vs Node ${out.nodeStep35.chunkId}; ${JSON.stringify(out.grow.timing)}`);
  await B.context.close();
  check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
