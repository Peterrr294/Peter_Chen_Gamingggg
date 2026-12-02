// CITY-02A browser verification: a player session on the ocean map in real Chrome (dev server on 4470), captures,
// timings, browser-to-Node replay. Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02a-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
import { GenesisWorld } from '../experiments/city-02a/GenesisWorld.js';

const BASE = 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-02A browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-precise-memory-info'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const shot = async (file, meta) => { await page.mouse.move(2, 996); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };
const at = w => page.evaluate(w => __city02.toScreen(w), w);
const settled = () => page.waitForFunction(() => __city02.settled(), null, { timeout: 180000 });
const act = async a => { const r = await page.evaluate(a => __city02.act(a, a.kind), a); await settled(); return r; };
const ZOOM_M = { s: .42, ox: -2048 - 1440 / 2 / .42 + 160, oz: -1000 / 2 / .42 + 40 };
try {
  await page.goto(`${BASE}/experiments/city-02a/index.html`); await page.waitForFunction(() => window.__city02?.composer.overview, null, { timeout: 60000 });
  const ocean = await page.evaluate(() => ({ t: __city02.composer.timings.ocean, emergence: __city02.composer.info.emergence.length, seeds: __city02.composer.info.seeds.length }));
  out.performance.ocean = ocean.t;
  // the overview pixels are ocean colours only (land would be warm beige)
  const px = await page.evaluate(() => { const c = document.getElementById('map'), x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data; let warm = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] > 200 && d[i] > d[i + 2] + 8) warm++; return warm; });
  check('ocean-start', 'the world opens as calm ocean: no emergence event, no seed, no land-coloured pixel on the map', ocean.emergence === 0 && ocean.seeds === 0 && px === 0, { ...ocean, warmPixels: px });
  await shot('city-02a-ocean-before.png', { state: 'initial ocean: grid, compass, scale bar, coordinates; no terrain shown before planting' });
  // plant Manhattan with a real click
  let q = await at({ x: -2048, z: 0 }); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city02.composer.origins.length === 1, null, { timeout: 20000 });
  await page.evaluate(() => __city02.undoWorld()); await settled(); await page.evaluate(() => __city02.plant('manhattanGrid', { x: -2048, z: 0 })); await settled(); // exact reference point
  q = await at({ x: 0, z: 0 }); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city02.composer.failure, null, { timeout: 20000 });
  const rej = await page.evaluate(() => ({ msg: document.getElementById('placementMsg').textContent, n: __city02.composer.origins.length }));
  check('rejected', 'a Venice seed 2,048 m from Manhattan is rejected with its reason and nothing is planted', rej.n === 1 && /Too close to the Manhattan seed/.test(rej.msg), rej);
  await shot('city-02a-placement-debug.png', { state: 'rejected Venice seed (2,048 m) with reason; Manhattan seed with its 4,096 m separation ring' });
  await page.evaluate(() => __city02.plant('veniceWaterNetwork', { x: 2150, z: 0 })); await settled();
  check('placed', 'a valid Venice seed (4,198 m) is planted; both seeds sit on open ocean', await page.evaluate(() => __city02.composer.origins.length === 2 && __city02.composer.info.emergence.length === 0));
  await shot('city-02a-seeds-after.png', { state: 'two seeds planted on the ocean (no land yet)' });
  // real land emergence
  await page.evaluate(v => __city02.setView(v), ZOOM_M); await shot('city-02a-emergence-before.png', { state: 'Manhattan seed on open ocean, before its emergence event', view: ZOOM_M });
  const t0 = Date.now(); const em = await act({ kind: 'emerge', seedId: 'seed-1' }); out.performance.firstLandVisibleMs = Date.now() - t0;
  await page.evaluate(v => __city02.setView(v), ZOOM_M); await shot('city-02a-emergence-after.png', { state: 'after emergence event 1 (real terrain change, Terrain Genesis v1)', view: ZOOM_M, event: em.event.detail.event });
  check('emergence', 'the emergence event commits real land (worker terrain), visible on the map', em.accepted && em.event.detail.landKm2 > 1, em.event.detail.landShare);
  await page.evaluate(() => { const m = __city02.metrics; m.frameMs.length = 0; m.longTasks.length = 0; });
  const t1 = Date.now(); const f1 = await act({ kind: 'found', seedId: 'seed-1' }); out.performance.foundManhattanVisibleMs = Date.now() - t1;
  await page.evaluate(v => __city02.setView(v), ZOOM_M); await shot('city-02a-founding-after.png', { state: 'Manhattan founded on its emerged land: roads, blocks, parcels, buildings; 256 m Growth Tiles', view: ZOOM_M });
  const fr = await page.evaluate(() => ({ f: __city02.metrics.frameMs.slice(), lt: __city02.metrics.longTasks.map(l => l.ms) })); out.performance.founding = { frameMs: stats(fr.f), longTasks: fr.lt };
  check('found', 'Manhattan is founded on the land with the shared pipeline and presented with its construction sequence', f1.accepted && f1.event.detail.buildings > 100, f1.event.detail);
  await act({ kind: 'emerge', seedId: 'seed-2' }); await act({ kind: 'found', seedId: 'seed-2' }); const x1 = await act({ kind: 'expand', city: 'manhattanGrid' });
  const hash = await page.evaluate(() => __city02.state.hash); const node = JSON.parse(await readFile('experiments/city-02a/evidence/genesis-evidence.json', 'utf8')).history.resultHash;
  check('same-as-node', 'the browser world after the seven events equals the Node evidence world (identical hash)', x1.accepted && hash === node, { browser: hash, node });
  await page.evaluate(() => __city02.setView({ s: .2, ox: -3600, oz: -1900 })); await shot('city-02a-world-after.png', { state: 'two independent cities on emerged land; Manhattan expanded one region; Growth Tiles', hash });
  // player Touch in Grow mode
  await page.evaluate(() => __city02.setMode('world')); const lot = await page.evaluate(() => { const c = __city02.scene.candidates.find(c => Math.abs(c.position.x + 2048) < 300 && Math.abs(c.position.z) < 300); return c && c.position; });
  await page.evaluate(l => __city02.focus(l, 500), lot); await page.waitForTimeout(200); q = await at(lot); const n0 = await page.evaluate(() => __city02.state.eventCount); await page.mouse.click(q.x, q.y);
  await page.waitForFunction(n => __city02.state.eventCount > n, n0, { timeout: 30000 }); await settled();
  // export, replay, undo
  const saved = await page.evaluate(() => __city02.exportWorld()); const t2 = Date.now(); const R = GenesisWorld.replay(saved); out.performance.nodeReplayMs = Date.now() - t2;
  check('replay', 'the browser history (including the player Touch) replays exactly in Node', saved.history.at(-1).kind === 'play' && R.stateHash() === saved.resultHash, { events: saved.history.map(h => h.kind), hash: saved.resultHash });
  await writeFile('experiments/city-02a/evidence/browser-history.json', JSON.stringify(saved, null, 2));
  const t3 = Date.now(); await page.click('#undo'); await page.waitForFunction(h => __city02.state.hash === h, hash, { timeout: 60000 }).catch(() => {}); out.performance.undoVisibleMs = Date.now() - t3;
  check('undo', 'Undo removes the Touch and restores the exact previous world', await page.evaluate(() => __city02.state.hash) === hash);
  out.performance.timings = await page.evaluate(() => __city02.composer.timings); out.performance.heapMB = await page.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
  check('no-errors', 'no page errors', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error.stack ?? error)); check('run', 'browser session completed', false, String(error)); }
await writeFile('experiments/city-02a/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); await browser.close();
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
