// CITY-03A production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03a-production.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { CoGrowthWorld } from '../experiments/city-03a/CoGrowthWorld.js';
const out = { task: 'CITY-03A production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => page.evaluate(f, a); const settled = () => page.waitForFunction(() => __city03a.settled() && !__city03a.view3d?.tween, null, { timeout: 300000 }); let saved = null;
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-03a/index.html'); await page.waitForFunction(() => window.__city03a?.composer.info && __city03a.studio.cards.length === 2, null, { timeout: 60000 });
  await E(() => __city03a.plantAt('manhattanGrid', -5, 2)); await settled(); const dup = await E(() => __city03a.plantAt('manhattanGrid', -8, 5)); await settled();
  const cards = await E(() => [...document.querySelectorAll('.city-card')].map(el => [el.dataset.dna, el.classList.contains('used')]));
  check('built-unique', 'the built page marks the placed DNA card used and refuses a second Manhattan origin', JSON.stringify(cards) === JSON.stringify([['manhattanGrid', true], ['veniceWaterNetwork', false]]) && dup.ok === false && (await E(() => __city03a.composer.origins.length)) === 1, { cards, dup: dup.reasons });
  await E(() => __city03a.confirmOrigin('origin-1')); await page.waitForFunction(() => __city03a.phases.get('origin-1') === 'ESTABLISHED', null, { timeout: 300000 }); await settled();
  await E(() => __city03a.setViewMode('world')); await settled(); saved = await E(() => __city03a.exportWorld());
  check('built-world', 'the built page founds the city by confirmation and records plant + found under the CITY-03A policy', saved.history.map(h => h.kind).join() === 'plant,found' && saved.version === 'CITY-03A/co-growth-world/v1', [saved.version, saved.history.map(h => h.kind)]);
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
await browser.close();
if (saved) check('built-replay', 'the built page history replays exactly in Node', CoGrowthWorld.replay(saved).stateHash() === saved.resultHash, saved.resultHash);
await writeFile('experiments/city-03a/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
