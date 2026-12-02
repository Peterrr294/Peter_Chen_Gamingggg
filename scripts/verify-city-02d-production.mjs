// CITY-02D production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02d-production.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { GenesisOriginWorld as OriginWorld } from '../experiments/city-02d/GenesisOriginWorld.js';
const out = { task: 'CITY-02D production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const settled = () => page.waitForFunction(() => __city02c.settled(), null, { timeout: 180000 }); let saved = null;
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-02d/index.html'); await page.waitForFunction(() => window.__city02c?.composer.info, null, { timeout: 60000 });
  await page.evaluate(() => __city02c.plantAt('manhattanGrid', -2, 0)); await settled();
  const bad = await page.evaluate(() => __city02c.plantAt('veniceWaterNetwork', 0, 1));
  check('built-exclusion', 'the built page refuses a chunk inside a 5 x 5 exclusion', !bad.ok && /5 x 5 exclusion/.test(bad.reasons[0]), bad.reasons);
  await page.evaluate(() => __city02c.plantAt('veniceWaterNetwork', 2, -4)); await settled(); await page.evaluate(() => __city02c.moveOrigin('origin-2', 2, 0)); await settled(); // (2,0): latent anchor in water in CITY-02C terms is irrelevant here
  for (const id of ['origin-1', 'origin-2']) { await page.evaluate(id => __city02c.act({ kind: 'found', originId: id }, 'found'), id); await settled(); }
  await page.evaluate(() => __city02c.select('manhattanGrid')); await settled();
  const p = await page.evaluate(() => __city02c.candidateList().find(c => c.preferred)); await page.evaluate(c => __city02c.chooseCandidate(c), p); await settled();
  saved = await page.evaluate(() => __city02c.exportWorld());
  check('built-world', 'the built page plants, moves, founds both cities through terrain events and grows the preferred chunk', saved.history.map(h => h.kind).join() === 'plant,plant,move,found,found,grow' && saved.terrainEvents.length === 2, saved.history.map(h => h.kind));
  check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
await browser.close();
if (saved) check('built-replay', 'the built page history replays exactly in Node', OriginWorld.replay(saved).stateHash() === saved.resultHash, saved.resultHash);
await writeFile('experiments/city-02d/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
