// A City of Cities — TWIN-04 presentation readiness: one stable demo configuration, checked in a real browser.
// Usage: node --max-old-space-size=8192 scripts/verify-twin-04-presentation.mjs   (do not edit sources while it runs)
// Demo: ?world=twin (TWIN-04 snapshot, seed 6202, stage after = step 34). Reuses the TWIN-02 / 03 / 04 Playwright and Vite flow.
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = path.join(root, 'experiments/city-of-cities/evidence/twin-04-presentation.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'TWIN-04 presentation readiness', testedAt: new Date().toISOString(), checks: [], screenshots: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const node04 = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/evidence/twin-04-inter-city-roads.json'), 'utf8'));

const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4253; const url = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin`;
const exists = async f => { try { await access(f); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = [];
const caption = c => `Seed 6202, Manhattan x Fez, TWIN-04 snapshot, ${c}`;
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const waitReady = p => p.waitForFunction(() => { const s = window.__originLab?.twinLoad?.(); return (s && !s.loading && s.timing?.readyMs != null && /^READY/.test(document.querySelector('#statusText').textContent)) || /ERROR/.test(document.querySelector('#statusText').textContent); }, null, { timeout: 1800000, polling: 500 });
  const open = async () => { const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 }); const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__originLab?.twinLoad?.().loading, null, { timeout: 120000 }); await waitReady(page); return { page, context }; };
  const button = (p, n) => p.locator('#gui').getByText(n, { exact: true }).first();
  const shot = async (p, name, text) => { await p.waitForTimeout(1500); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: caption(text) }; };
  const state = p => p.evaluate(() => { const l = window.__originLab; const chunks = l.chunks(); return { status: document.querySelector('#statusText').textContent, step: chunks.reduce((m, c) => Math.max(m, c.growthStep), 0), regions: chunks.length, byCity: chunks.reduce((m, c) => ({ ...m, [c.cityId]: (m[c.cityId] ?? 0) + 1 }), {}), origins: l.origins().map(o => ({ cityId: o.cityId, origin: o.originChunkId, morphology: o.morphologyDNA })), path: l.crossCityPath(), signatures: chunks.map(c => [c.chunkId, c.outputs?.signatures]).sort((a, b) => a[0].localeCompare(b[0])), vegetation: l.vegetationStats(), load: l.twinLoad() }; });

  // 1. Open the demo.
  const A = await open(); const s0 = await state(A.page);
  out.demo = { url: '/experiments/city-of-cities/index.html?world=twin', seed: 6202, stage: 'after contact', growthStep: s0.step, regions: s0.regions, regionsByCity: s0.byCity, activeDNA: s0.origins, roadGraph: s0.path, load: { firstRegionMs: s0.load.timing.firstRenderMs, observationMs: s0.load.timing.observeMs, observationRegions: s0.load.timing.observeIds.length, allRegionsMs: s0.load.timing.totalMs, worldReadyMs: s0.load.timing.readyMs, workers: s0.load.timing.workers, longestFrameGapMs: s0.load.timing.frames.maxGapMs, framesOver200Ms: s0.load.timing.frames.longFrames } };
  check('page loads the demo: 36 regions, step 34, two cities, RoadGraph connected', s0.regions === 36 && s0.step === 34 && Object.keys(s0.byCity).length === 2 && s0.path?.reachable, `${JSON.stringify(s0.byCity)}; path ${s0.path?.lengthM} m, ${s0.path?.crossings} cross-city join(s); ready ${s0.load.timing.readyMs} ms`);

  // 2. Camera controls after loading (drag = orbit, wheel = zoom).
  const cam0 = s0.load.camera; const box = await A.page.locator('#worldCanvas').boundingBox(); const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
  await A.page.mouse.move(cx, cy); await A.page.mouse.down(); for (let i = 1; i <= 10; i += 1) await A.page.mouse.move(cx + i * 20, cy + i * 8); await A.page.mouse.up();
  for (let i = 0; i < 3; i += 1) { await A.page.mouse.wheel(0, -240); await A.page.waitForTimeout(120); }
  await A.page.waitForTimeout(800); const cam1 = (await A.page.evaluate(() => window.__originLab.twinLoad())).camera;
  check('camera controls work after loading (drag and zoom move the camera)', JSON.stringify(cam0.position) !== JSON.stringify(cam1.position), `${JSON.stringify(cam0.position)} → ${JSON.stringify(cam1.position)}`);

  // 3. Screenshots (real runtime).
  await button(A.page, 'Axonometric view').click();
  await shot(A.page, 'twin-04-presentation-world-axo.png', 'full twin world, axonometric view (Manhattan grid south, Fez organic north, river between)');
  await button(A.page, 'Top view').click();
  for (const n of ['Buildings', 'Vegetation']) await button(A.page, n).click();
  await shot(A.page, 'twin-04-presentation-roads-top.png', 'road network, top view (buildings and vegetation switched off)');
  for (const n of ['Buildings', 'Vegetation']) await button(A.page, n).click();
  await A.page.evaluate(() => window.__originLab.fitRegion(-2, 0, -2, 1));
  await shot(A.page, 'twin-04-presentation-boundary-closeup.png', 'inter-city boundary close-up: Fez c_-2_0 (north) meets Manhattan c_-2_1 (south); the recorded join sits on this edge');
  await button(A.page, 'Cross-city RoadGraph path (debug)').click(); await button(A.page, 'Top view').click();
  await shot(A.page, 'twin-04-presentation-roadgraph-debug.png', 'RoadGraph debug: path Manhattan root → Fez root (yellow), recorded join (magenta), bridge (cyan)');
  await button(A.page, 'Cross-city RoadGraph path (debug)').click();
  await A.page.evaluate(() => window.__originLab.fitRegion(-3, -1, -2, 0));
  await shot(A.page, 'twin-04-presentation-morphology-contrast.png', 'morphology contrast at the meeting edge: Manhattan grid (west) and Fez organic lanes (east), same terrain function');
  // Growth before / after (same camera): the region the next step adds, from the Node reference.
  const [, gx, gy] = node04.nodeStep35.chunkId.match(/c_(-?\d+)_(-?\d+)/).map(Number);
  await A.page.evaluate(([x, y]) => window.__originLab.fitRegion(x - 1, y - 1, x + 1, y), [gx, gy]);
  await shot(A.page, 'twin-04-presentation-grow-before.png', `growth before: step 34, the cell of the next step (${node04.nodeStep35.chunkId}) still empty`);
  await button(A.page, 'Grow one step').click();
  await A.page.waitForFunction(() => /^READY.*GROWTH STEP 35$|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 });
  const s1 = await state(A.page); const grown = s1.signatures.find(([id]) => id === node04.nodeStep35.chunkId);
  await shot(A.page, 'twin-04-presentation-grow-after.png', `growth after: step 35 adds ${node04.nodeStep35.chunkId} (${node04.nodeStep35.cityId}), same camera`);
  check('Grow works after loading: step 35 adds the Node reference region (network excluded: known axisDeg rounding)', s1.step === 35 && s1.regions === 37 && grown && JSON.stringify({ ...grown[1], network: null }) === JSON.stringify({ ...node04.nodeStep35.signatures, network: null }), `${s1.status}`);

  // 4. Reset (reload saved stage) returns the demo to its saved state.
  await button(A.page, 'Reset (reload saved stage)').click();
  await A.page.waitForFunction(() => window.__originLab.twinLoad().loading, null, { timeout: 60000 }); await waitReady(A.page);
  const s2 = await state(A.page);
  check('Reset reloads the saved stage: step 34, 36 regions, same signatures, same vegetation, path intact; Grow enabled again', s2.step === 34 && s2.regions === 36 && JSON.stringify(s2.signatures) === JSON.stringify(s0.signatures) && s2.vegetation.hash === s0.vegetation.hash && s2.path?.lengthM === s0.path?.lengthM && s2.load.growLocked.every(x => !x), `${s2.status}; ready ${s2.load.timing.readyMs} ms`);
  await A.context.close();

  // 5. A fresh reload gives the same world.
  const B = await open(); const s3 = await state(B.page);
  check('reloading the page produces the same result (signatures, vegetation hash, RoadGraph path)', JSON.stringify(s3.signatures) === JSON.stringify(s0.signatures) && s3.vegetation.hash === s0.vegetation.hash && s3.path?.lengthM === s0.path?.lengthM, `vegetation hash ${s3.vegetation.hash}; path ${s3.path?.lengthM} m; ready ${s3.load.timing.readyMs} ms`);
  out.demo.reloadLoad = { observationMs: s3.load.timing.observeMs, worldReadyMs: s3.load.timing.readyMs, longestFrameGapMs: s3.load.timing.frames.maxGapMs };
  await B.context.close();
  check('no console or page errors during the whole demo sequence', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
