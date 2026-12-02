// CITY-01 browser verification: a complete player session in real Chrome (dev server on 4470), captures, timings,
// browser-to-Node replay. Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-01-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
import { ComposerSession } from '../experiments/city-01/ComposerSession.js';

const BASE = 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-01 browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [], session: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const M = { x: -4056, z: 30 }, V = { x: -4100, z: -4150 };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-precise-memory-info'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const open = async query => { const p = await context.newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); }); await p.goto(`${BASE}/experiments/city-01/index.html${query}`); await p.waitForFunction(() => window.__city01?.composer.overview, null, { timeout: 60000 }); return p; };
const shot = async (p, file, meta) => { await p.mouse.move(2, 996); await p.waitForTimeout(150); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };
const at = (p, w) => p.evaluate(w => __city01.toScreen(w), w);
const step = text => { out.session.push({ t: new Date().toISOString(), text }); console.log('  ·', text); };
const settledWorld = p => p.waitForFunction(() => __city01.composer.result && __city01.settled(), null, { timeout: 400000 });
const logOf = p => p.evaluate(() => __city01.composer.log.map(l => ({ kind: l.kind, text: l.text })));

try {
  // ---------- 1. open the terrain map ----------
  const page = await open(''); step('1 open the shared terrain map');
  const ov = await page.evaluate(() => ({ t: __city01.composer.timings.overview, extent: __city01.composer.overview.extent, w: __city01.composer.overview.width }));
  out.performance.overview = ov; check('map', 'the shared terrain map of the study extent opens from the worker (no city yet)', ov.w > 600 && ov.t.requestToMapMs < 3000, ov);
  await shot(page, 'city-01-setup-before.png', { state: 'setup: shared terrain, no origin placed', origins: [] });
  // hover preview cost on the setup map
  await page.evaluate(() => { __city01.metrics.drawMs.length = 0; __city01.metrics.longTasks.length = 0; });
  const c0 = await at(page, { x: -4000, z: -1000 }); for (let i = 0; i < 80; i++) { await page.mouse.move(c0.x - 200 + i * 5, c0.y + 30 * Math.sin(i / 7)); await page.waitForTimeout(8); }
  const hv = await page.evaluate(() => ({ d: __city01.metrics.drawMs.slice(-80), lt: __city01.metrics.longTasks.length })); out.performance.setupHover = { drawMs: stats(hv.d), longTasks: hv.lt };
  check('preview-cost', 'origin preview while hovering stays cheap (draw p95 under 8 ms, no long tasks)', out.performance.setupHover.drawMs.p95 < 8 && hv.lt === 0, out.performance.setupHover);
  // ---------- 2. place Manhattan with a real click ----------
  let q = await at(page, M); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city01.composer.origins.length === 1, null, { timeout: 20000 }); step('2 place Manhattan (click)');
  // ---------- 3. invalid nearby Venice ----------
  const chosen = await page.evaluate(() => __city01.composer.dna);
  q = await at(page, { x: -4096, z: -2048 }); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city01.composer.failure, null, { timeout: 20000 });
  const invalid = await page.evaluate(() => ({ msg: document.getElementById('placementMsg').textContent, origins: __city01.composer.origins.length }));
  check('invalid-reason', 'an invalid nearby Venice placement is refused with a readable reason and nothing is placed', chosen === 'veniceWaterNetwork' && invalid.origins === 1 && /Too close to Manhattan/.test(invalid.msg) && /4,096 m required/.test(invalid.msg), invalid);
  await page.evaluate(() => __city01.setView({ s: .095, ox: -9200, oz: -6100 })); await shot(page, 'city-01-invalid-placement-debug.png', { state: 'setup: invalid Venice 2,078 m from Manhattan, reason shown', origins: [{ dna: 'manhattanGrid', ...M }] }); await page.evaluate(() => __city01.fitExtent());
  step('3 invalid nearby Venice refused: ' + invalid.msg);
  // ---------- 4. valid Venice (click), move by drag, then the exact reference point ----------
  q = await at(page, { x: -4100, z: -4300 }); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city01.composer.origins.length === 2, null, { timeout: 20000 });
  const vq = await at(page, await page.evaluate(() => __city01.composer.origins[1])); await page.mouse.move(vq.x, vq.y); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(vq.x + i * 3, vq.y); await page.mouse.up();
  await page.waitForFunction(() => !__city01.composer.drag && document.getElementById('status').textContent.includes('placed'), null, { timeout: 20000 });
  const moved = await page.evaluate(() => __city01.composer.origins[1]);
  check('move', 'dragging a placed origin moves it and re-validates the new position in the worker', moved.x > -4100 + 10, { x: moved.x, z: moved.z });
  await page.evaluate(([V]) => __city01.place('veniceWaterNetwork', V), [V]); // exact reference point (same as the Node evidence)
  await page.evaluate(() => __city01.removeOrigin('veniceWaterNetwork')); const removed = await page.evaluate(() => __city01.composer.origins.length);
  await page.evaluate(([V]) => __city01.place('veniceWaterNetwork', V), [V]);
  const placed = await page.evaluate(() => ({ origins: __city01.composer.origins.map(o => ({ dna: o.dna, x: o.x, z: o.z, ok: o.validation.ok })), generate: !document.getElementById('generate').disabled, validations: __city01.composer.timings.validations }));
  out.performance.validationMs = stats(placed.validations);
  check('place-remove', 'remove and re-place work; with two valid origins Generate World is enabled', removed === 1 && placed.origins.length === 2 && placed.origins.every(o => o.ok) && placed.generate, placed);
  step('4 Venice placed at a valid distance (4,180 m)');
  await shot(page, 'city-01-setup-after.png', { state: 'setup: two valid origins with separation and influence rings', origins: placed.origins });
  // ---------- 5-8. generate and watch (with camera navigation during growth) ----------
  await page.evaluate(() => { const m = __city01.metrics; m.frameMs.length = 0; m.longTasks.length = 0; m.drawMs.length = 0; });
  const t0 = Date.now(); await page.click('#generate'); step('5 Generate World');
  await page.waitForFunction(() => __city01.state.ready && __city01.scene?.regions.length === 2, null, { timeout: 60000 });
  out.performance.firstVisibleMs = Date.now() - t0; await page.waitForTimeout(4600);
  await page.evaluate(() => __city01.setView({ s: .17, ox: -6900, oz: -4950 })); await shot(page, 'city-01-growth-founded-after.png', { state: 'both founding regions generated (Manhattan grid, Venice waterfront)', step: 0 });
  step('6 both cities founded'); const nav = [];
  await page.waitForFunction(() => __city01.composer.log.filter(l => l.kind === 'establish').length === 2 && !__city01.regionJobs.size, null, { timeout: 120000 });
  // navigate the camera while the worker generates the next region
  const pz = await at(page, { x: -4000, z: -2000 }); const tn = Date.now();
  for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, i < 10 ? -60 : 60); await page.waitForTimeout(16); } await page.mouse.move(pz.x, pz.y); await page.mouse.down({ button: 'right' }); for (let i = 0; i < 20; i++) await page.mouse.move(pz.x + i * 6, pz.y + i * 3); await page.mouse.up({ button: 'right' }); nav.push(Date.now() - tn);
  await page.evaluate(() => __city01.setView({ s: .17, ox: -6900, oz: -4950 })); await shot(page, 'city-01-growth-establish-after.png', { state: 'after independent establishment (one uncontested region each)', step: 2 });
  step('7 establishment complete; approaching');
  await settledWorld(page); out.performance.generateToSettledMs = Date.now() - t0; step('8 encounter reached and world settled');
  const W = await page.evaluate(() => ({ log: __city01.composer.log, result: __city01.composer.result, hash: __city01.state.hash, timings: __city01.composer.timings, frames: __city01.metrics.frameMs.slice(), longTasks: __city01.metrics.longTasks.map(l => l.ms), inFlightMax: __city01.metrics.autoInFlightMax, autoRequests: __city01.metrics.autoRequests, memory: performance.memory?.usedJSHeapSize, encounters: __city01.scene.composer.encounters, owners: __city01.scene.composer.owners }));
  out.world = { log: W.log, result: W.result, hash: W.hash, encounters: W.encounters, owners: W.owners };
  out.performance.growth = { frameMs: stats(W.frames), longTasks: stats(W.longTasks), longTaskCount: W.longTasks.length, steps: W.timings.steps, compose: W.timings.compose, settledMs: W.timings.settledMs, cameraNavigationMs: nav, heapMB: W.memory ? +(W.memory / 1048576).toFixed(1) : null };
  check('growth-sequence', 'the player watches founding, two establishment steps, approach steps and an encounter, in that order', W.log[0].kind === 'origin' && W.log.findIndex(l => l.kind === 'approach') > W.log.findLastIndex(l => l.kind === 'establish') && W.log.some(l => l.kind === 'encounter'), W.log.map(l => l.kind));
  check('real-encounter', 'the encounter is a verified road connection (recorded cross-city joins and a core-to-core path)', W.result.encounters[0].level === 'verified road connection' && W.encounters[0].joins.length > 0 && W.encounters[0].path.length >= 3, W.encounters);
  check('bounded-queue', 'automatic growth keeps exactly one worker request in flight (no queue builds up)', W.inFlightMax === 1 && W.autoRequests === W.timings.steps.length, { inFlightMax: W.inFlightMax, requests: W.autoRequests, steps: W.timings.steps.length });
  check('responsive', 'the camera stays responsive while regions generate (frame interval p95 under 50 ms; generation never on the main thread)', out.performance.growth.frameMs.p95 < 50, out.performance.growth);
  await page.evaluate(() => __city01.setView({ s: .17, ox: -6900, oz: -4950 })); await shot(page, 'city-01-world-after.png', { state: 'final combined world after the encounter', hash: W.hash });
  await page.evaluate(() => __city01.setView({ s: .62, ox: -4900, oz: -3020 })); await shot(page, 'city-01-encounter-zoom-after.png', { state: 'meeting region c_-4_-2 and the recorded cross-city road joins', hash: W.hash });
  // ---------- 9-10. inspect, export and reproduce ----------
  const exported = await page.evaluate(() => __city01.exportWorlds()); const saved = exported.worlds.find(w => w.resultHash === W.hash);
  const t1 = Date.now(); const R = ComposerSession.replay(saved); out.performance.nodeReplayMs = Date.now() - t1;
  const node = JSON.parse(await readFile('experiments/city-01/evidence/composer-evidence.json', 'utf8')).worlds['A-manhattan-first'];
  check('reproduce', 'the browser world replays in Node from its recorded configuration and events, and equals the Node world A built from the same configuration', R.stateHash() === W.hash && W.hash === node.finalHash, { browser: W.hash, replay: R.stateHash(), node: node.finalHash });
  await writeFile('experiments/city-01/evidence/browser-history.json', JSON.stringify(saved, null, 2)); step('10 reproduced from configuration and events');
  const beforeEncounter = saved.events.at(-2).resultHash; await page.click('#undo'); await page.waitForFunction(h => __city01.state.hash === h, beforeEncounter, { timeout: 60000 }).catch(() => {});
  check('undo', 'Undo removes the encounter step and restores the exact pre-encounter world', await page.evaluate(() => __city01.state.hash) === beforeEncounter, { beforeEncounter });
  // edit origins: a separate version; the first is preserved
  await page.click('#editOrigins'); await page.evaluate(() => __city01.removeOrigin('veniceWaterNetwork'));
  await page.evaluate(() => __city01.place('veniceWaterNetwork', { x: -7043, z: -3072 })); const v2ok = await page.evaluate(() => __city01.composer.origins.length === 2);
  if (v2ok) { await page.evaluate(() => { void __city01.generateWorld(); }); await settledWorld(page); }
  const versions = await page.evaluate(() => __city01.exportWorlds().then(r => r.worlds.map(w => ({ origins: w.composer.origins, events: w.events.length, hash: w.resultHash }))));
  const v2 = await page.evaluate(() => ({ result: __city01.composer.result, log: __city01.composer.log.map(l => l.text) }));
  out.version2 = { versions, result: v2.result, log: v2.log };
  check('versions', 'changing an origin after a committed world creates a separate version; the first version stays stored with its history', v2ok && versions.length === 2 && versions[0].hash === beforeEncounter && versions[1].origins[1].x === -7043, versions);
  await page.evaluate(() => __city01.setView({ s: .14, ox: -9300, oz: -4700 })); await shot(page, 'city-01-version2-diagonal-after.png', { state: 'version 2: Venice moved to a diagonal position (3 x 3 cells)', result: v2.result?.reason });
  await page.close();

  // ---------- player influence during growth + debug provenance (second page) ----------
  const d = await open('?debug=dna'); await d.evaluate(([M, V]) => __city01.place('manhattanGrid', M).then(() => __city01.place('veniceWaterNetwork', V)), [M, V]);
  await d.evaluate(() => { void __city01.generateWorld(); });
  await d.waitForFunction(() => __city01.composer.log.filter(l => l.kind === 'establish').length >= 1, null, { timeout: 120000 }); await d.click('#pause');
  await d.waitForFunction(() => __city01.composer.paused && __city01.composer.idle && !__city01.regionJobs.size && !__city01.state.busy, null, { timeout: 120000 });
  const lot = await d.evaluate(() => { const c = __city01.scene.candidates.find(c => Math.abs(c.position.x + 4056) < 400 && Math.abs(c.position.z) < 400); return c && { x: c.position.x, z: c.position.z }; });
  await d.evaluate(l => __city01.focus(l, 500), lot); await d.waitForTimeout(200); const lq = await at(d, lot); const before = await d.evaluate(() => __city01.state.eventCount); await d.mouse.click(lq.x, lq.y); await d.waitForFunction(n => __city01.state.eventCount > n, before, { timeout: 30000 });
  await d.click('#pause'); await settledWorld(d);
  const exportedD = await d.evaluate(() => __city01.exportWorlds()); const sd = exportedD.worlds[0]; const RD = ComposerSession.replay(sd);
  check('player-influence', 'a player Touch during a pause is recorded with the automatic events; the world still settles and replays exactly', sd.events.some(e => e.interaction === 'touch') && RD.stateHash() === sd.resultHash, { events: sd.events.map(e => [e.interaction, e.target.kind ?? 'lot']), hash: sd.resultHash });
  await d.evaluate(() => __city01.setView({ s: .62, ox: -4900, oz: -3020 })); await shot(d, 'city-01-encounter-debug.png', { state: '?debug=dna: negotiated influence and rule provenance in the meeting region', hash: sd.resultHash });
  await d.close();
  // ---------- comparison page ----------
  const cmp = await context.newPage(); await cmp.goto(`${BASE}/experiments/city-01/compare.html`); await cmp.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 30000 });
  await cmp.setViewportSize({ width: 1440, height: 900 }); await cmp.screenshot({ path: `${SHOTS}/city-01-compare-abcd-compare.png`, fullPage: true }); out.captures.push({ file: 'city-01-compare-abcd-compare.png', seed: 6202, state: 'A pure Manhattan, B pure Venice, C before encounter, D after encounter; identical window and scale; no DNA colours' }); await cmp.close();
  check('no-errors', 'no page errors during the session', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error.stack ?? error)); check('run', 'browser session completed', false, String(error)); }
await writeFile('experiments/city-01/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); await browser.close();
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
