// CITY-01 production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-01-production.mjs
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
const out = { task: 'CITY-01 production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-01/index.html'); await page.waitForFunction(() => window.__city01?.composer.overview, null, { timeout: 60000 });
  check('built-map', 'the built page opens the shared terrain map from its worker', await page.evaluate(() => __city01.composer.overview.width > 600));
  const bad = await page.evaluate(() => __city01.place('manhattanGrid', { x: -4056, z: 30 }).then(() => __city01.place('veniceWaterNetwork', { x: -4096, z: -2048 })));
  check('built-validation', 'the built page refuses a too-close placement with a reason', !bad.ok && /Too close/.test(bad.reasons[0]), bad.reasons);
  await page.evaluate(() => __city01.place('veniceWaterNetwork', { x: -4100, z: -4150 }));
  const t0 = Date.now(); await page.evaluate(() => { void __city01.generateWorld(); }); await page.waitForFunction(() => __city01.composer.result && __city01.settled(), null, { timeout: 400000 });
  const r = await page.evaluate(() => ({ hash: __city01.state.hash, result: __city01.composer.result }));
  const node = JSON.parse(await readFile('experiments/city-01/evidence/composer-evidence.json', 'utf8')).worlds['A-manhattan-first'].finalHash;
  check('built-world', 'the built page grows both cities to a verified encounter and reaches the same final hash as Node', r.result.encounters[0].level === 'verified road connection' && r.hash === node, { ...r, node, ms: Date.now() - t0 });
  check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
await writeFile('experiments/city-01/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); await browser.close();
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
