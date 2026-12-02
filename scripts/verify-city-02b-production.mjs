// CITY-02B production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02b-production.mjs
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
const out = { task: 'CITY-02B production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const settled = () => page.waitForFunction(() => __city02b.settled(), null, { timeout: 180000 });
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-02b/index.html'); await page.waitForFunction(() => window.__city02b?.composer.info, null, { timeout: 60000 });
  await page.evaluate(() => __city02b.plant('manhattanGrid', { x: -4056, z: 30 })); await settled();
  const bad = await page.evaluate(() => __city02b.plant('veniceWaterNetwork', { x: -4096, z: -2048 }));
  check('built-placement', 'the built page refuses a too-close origin with its reason', !bad.ok && /4,096 m required/.test(bad.reasons[0]), bad.reasons);
  await page.evaluate(() => __city02b.plant('veniceWaterNetwork', { x: -4100, z: -4150 })); await settled();
  for (const id of ['origin-1', 'origin-2']) { await page.evaluate(id => __city02b.act({ kind: 'found', originId: id }, 'found'), id); await settled(); }
  await page.evaluate(() => __city02b.select('manhattanGrid')); await settled();
  const c = await page.evaluate(() => __city02b.candidateList().find(c => c.gx === -3 && c.gy === 0)); await page.evaluate(c => __city02b.chooseCandidate(c), c); await settled();
  const hash = await page.evaluate(() => __city02b.state.hash); const node = JSON.parse(await readFile('experiments/city-02b/evidence/grid-evidence.json', 'utf8')).states.find(s => s.after === 'Manhattan grows east (candidate)').hash;
  check('built-world', 'the built page founds both cities, grows the east candidate and reaches the Node hash of the same events', hash === node, { hash, node });
  check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
await writeFile('experiments/city-02b/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); await browser.close();
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
