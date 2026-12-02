// CITY-02F production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02f-production.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { FoundingWorld } from '../experiments/city-02f/FoundingWorld.js';
const out = { task: 'CITY-02F production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => page.evaluate(f, a); let saved = null;
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-02f/index.html'); await page.waitForFunction(() => window.__city02f?.composer.info && __city02f.studio.cards.length === 2, null, { timeout: 60000 });
  check('built-page', 'the built page loads the card registry, the minimap and the camera-mode control (City and Explore disabled before any city exists)', (await page.locator('.city-card canvas').count()) === 2 && (await E(() => [...document.querySelectorAll('[data-view]')].map(b => b.disabled).join())) === 'false,true,true');
  await E(() => __city02f.plantAt('manhattanGrid', -5, 2)); await page.waitForFunction(() => __city02f.settled() && __city02f.ghostFor('manhattanGrid', -5, 2, true).kind === 'verified', null, { timeout: 120000 });
  await E(() => __city02f.confirmOrigin('origin-1', 'production check')); await page.waitForFunction(() => __city02f.views.mode === 'city' && !__city02f.view3d?.tween, null, { timeout: 180000 });
  const v = await E(() => ({ rendered: __city02f.view3d.stats.rendered, chunks: __city02f.view3d.chunks.size, renderer: __city02f.view3d.rendererName(), phase: __city02f.phases.get('origin-1') }));
  check('built-founding-city-view', 'confirming the ghost founds the city and opens City View with the committed chunk rendered in WebGL', v.phase === 'ESTABLISHED' && v.rendered > 0 && v.chunks === 1, v);
  await E(() => __city02f.setViewMode('explore')); await page.waitForFunction(() => __city02f.views.mode === 'explore' && !__city02f.view3d.tween, null, { timeout: 60000 });
  await E(() => __city02f.setViewMode('world')); await page.waitForFunction(() => __city02f.views.mode === 'world' && !__city02f.view3d.visible, null, { timeout: 60000 });
  saved = await E(() => __city02f.exportWorld());
  check('built-world', 'the built page recorded exactly plant + found, and camera modes added nothing', saved.history.map(h => h.kind).join() === 'plant,found', saved.history.map(h => h.kind));
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
await browser.close();
if (saved) check('built-replay', 'the built page history replays exactly in Node', FoundingWorld.replay(saved).stateHash() === saved.resultHash, saved.resultHash);
await writeFile('experiments/city-02f/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
