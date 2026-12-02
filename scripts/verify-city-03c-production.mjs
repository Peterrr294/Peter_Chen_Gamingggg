// CITY-03C production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03c-production.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { PocketWorld } from '../experiments/city-03c/PocketWorld.js';
const out = { task: 'CITY-03C production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => page.evaluate(f, a); const settled = () => page.waitForFunction(() => __city03c.settled() && !__city03c.view3d?.tween && !__city03c.pocket.anim, null, { timeout: 300000 }); let saved = null;
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-03c/index.html'); await page.waitForFunction(() => window.__city03c?.composer.info && __city03c.studio.cards.length === 2, null, { timeout: 60000 });
  await E(() => __city03c.plantAt('manhattanGrid', -5, 2)); await settled(); await E(() => __city03c.plantAt('veniceWaterNetwork', -1, 0)); await settled();
  for (const id of ['origin-1', 'origin-2']) { await E(id => __city03c.confirmOrigin(id), id); await page.waitForFunction(id => __city03c.phases.get(id) === 'ESTABLISHED', id, { timeout: 300000 }); await settled(); if (await E(() => __city03c.views.mode !== 'world')) { await E(() => __city03c.setViewMode('world')); await settled(); } }
  check('built-control', 'the built page has the pocket control and the rule overlay toggle inside History and debug (no new view-mode buttons)', await E(() => Boolean(document.querySelector('details #pocketHere') && document.querySelector('details #pocketDebug')) && document.querySelectorAll('[data-view]').length === 3));
  await E(() => __city03c.focus({ x: -5120, z: 2048 }, 460)); const r = await E(() => __city03c.pocketHere(100).then(r => ({ accepted: r?.accepted, reason: r?.reason ?? null, rules: r?.record?.regions.map(g => g.rules) }))); await settled();
  check('built-pocket', 'the built worker commits a pocket event at the Manhattan core (street wall + corner rules)', r.accepted && JSON.stringify(r.rules).includes('streetWall'), r);
  saved = await E(() => __city03c.exportWorld());
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
await browser.close();
if (saved) check('built-replay', 'the built page history replays exactly in Node', PocketWorld.replay(saved).stateHash() === saved.resultHash, saved.resultHash);
await writeFile('experiments/city-03c/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
