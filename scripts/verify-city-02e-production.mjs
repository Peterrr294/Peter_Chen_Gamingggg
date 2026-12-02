// CITY-02E production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02e-production.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { StudioWorld } from '../experiments/city-02e/StudioWorld.js';
const out = { task: 'CITY-02E production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const settled = () => page.waitForFunction(() => __city02e.settled(), null, { timeout: 300000 }); let saved = null;
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-02e/index.html'); await page.waitForFunction(() => window.__city02e?.composer.info && __city02e.studio.cards.length === 2, null, { timeout: 60000 });
  check('built-cards', 'the built page loads the DNA card registry (2 cards with real-geometry thumbnails) and the minimap', (await page.locator('.city-card canvas').count()) === 2 && /16 × 16 chunks/.test(await page.locator('#miniStats').textContent()));
  await page.evaluate(() => __city02e.plantAt('manhattanGrid', -5, 2)); await settled();
  await page.evaluate(() => __city02e.requestPreview('veniceWaterNetwork', 0, -1)); await page.waitForFunction(() => __city02e.ghostFor('veniceWaterNetwork', 0, -1).kind === 'verified', null, { timeout: 120000 });
  check('built-preview-worker', 'the preview worker is bundled and returns an authoritative ghost', true);
  await page.evaluate(() => __city02e.plantAt('veniceWaterNetwork', 0, -1)); await settled();
  for (const id of ['origin-1', 'origin-2']) { await page.evaluate(id => __city02e.act({ kind: 'found', originId: id }, 'found'), id); await settled(); }
  await page.evaluate(() => __city02e.select('manhattanGrid')); await settled();
  const p = await page.evaluate(() => __city02e.candidateList().find(c => c.preferred)); await page.evaluate(c => __city02e.chooseCandidate(c), p); await settled();
  saved = await page.evaluate(() => __city02e.exportWorld());
  check('built-world', 'the built page plants, founds both cities and grows the preferred chunk', saved.history.map(h => h.kind).join() === 'plant,plant,found,found,grow', saved.history.map(h => h.kind));
  check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
await browser.close();
if (saved) check('built-replay', 'the built page history replays exactly in Node', StudioWorld.replay(saved).stateHash() === saved.resultHash, saved.resultHash);
await writeFile('experiments/city-02e/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
