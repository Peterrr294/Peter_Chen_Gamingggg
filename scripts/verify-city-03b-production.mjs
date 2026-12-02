// CITY-03B production check against `vite preview` on 4471 (run `vite build` first). Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03b-production.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { FrontierWorld } from '../experiments/city-03b/FrontierWorld.js';
const out = { task: 'CITY-03B production verification', testedAt: new Date().toISOString(), checks: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 800)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => page.evaluate(f, a); const settled = () => page.waitForFunction(() => __city03b.settled() && !__city03b.view3d?.tween, null, { timeout: 300000 }); let saved = null;
try {
  await page.goto('http://127.0.0.1:4471/experiments/city-03b/index.html'); await page.waitForFunction(() => window.__city03b?.composer.info && __city03b.studio.cards.length === 2, null, { timeout: 60000 });
  await E(() => __city03b.plantAt('manhattanGrid', -5, 2)); await settled(); await E(() => __city03b.plantAt('veniceWaterNetwork', -1, 0)); await settled();
  for (const id of ['origin-1', 'origin-2']) { await E(id => __city03b.confirmOrigin(id), id); await page.waitForFunction(id => __city03b.phases.get(id) === 'ESTABLISHED', id, { timeout: 300000 }); await settled(); if (await E(() => __city03b.views.mode !== 'world')) { await E(() => __city03b.setViewMode('world')); await settled(); } }
  await E(() => __city03b.select('veniceWaterNetwork')); await settled(); const d = await E(() => __city03b.candidateData().list.map(c => [c.gx, c.gy, c.state]));
  const g = d.find(c => c[2] === 'TERRAIN_GENESIS_ELIGIBLE');
  check('built-frontier', 'the built page lists the Venice frontier with world states, including a TERRAIN_GENESIS_ELIGIBLE chunk', Boolean(g), d);
  if (g) { const r = await E(c => __city03b.act({ kind: 'grow', city: 'veniceWaterNetwork', gx: c[0], gy: c[1] }, 'grow').then(r => ({ accepted: r?.accepted, outcome: r?.event?.detail?.outcome ?? r?.reason })), g); await settled(); check('built-genesis', 'the built worker grows the genesis-eligible chunk through terrain genesis (one event)', r.accepted && /terrain/.test(r.outcome), r); }
  saved = await E(() => __city03b.exportWorld());
} catch (error) { out.errors.push(String(error)); check('run', 'production session completed', false, String(error)); }
check('built-errors', 'no page errors in the built page', out.errors.length === 0, out.errors);
await browser.close();
if (saved) check('built-replay', 'the built page history replays exactly in Node', FrontierWorld.replay(saved).stateHash() === saved.resultHash, saved.resultHash);
await writeFile('experiments/city-03b/evidence/production-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
