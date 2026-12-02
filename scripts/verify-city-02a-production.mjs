// CITY-02A production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02a-production.mjs
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
const out = { task: 'CITY-02A production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-02a/index.html'); await page.waitForFunction(() => window.__city02?.composer.overview, null, { timeout: 60000 });
  const bad = await page.evaluate(() => __city02.plant('manhattanGrid', { x: -2048, z: 0 }).then(() => __city02.plant('veniceWaterNetwork', { x: 0, z: 0 })));
  check('built-placement', 'the built page plants on the ocean and rejects a too-close seed with a reason', !bad.ok && /Too close/.test(bad.reasons[0]), bad.reasons);
  await page.evaluate(() => __city02.plant('veniceWaterNetwork', { x: 2150, z: 0 }));
  for (const a of [{ kind: 'emerge', seedId: 'seed-1' }, { kind: 'found', seedId: 'seed-1' }, { kind: 'emerge', seedId: 'seed-2' }, { kind: 'found', seedId: 'seed-2' }, { kind: 'expand', city: 'manhattanGrid' }]) { await page.evaluate(a => __city02.act(a, a.kind), a); await page.waitForFunction(() => __city02.settled(), null, { timeout: 180000 }); }
  const hash = await page.evaluate(() => __city02.state.hash); const node = JSON.parse(await readFile('experiments/city-02a/evidence/genesis-evidence.json', 'utf8')).history.resultHash;
  check('built-world', 'the built page raises land, founds both cities, expands, and reaches the Node hash', hash === node, { hash, node });
  check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
await writeFile('experiments/city-02a/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); await browser.close();
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
