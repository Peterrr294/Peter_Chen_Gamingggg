// CITY-02D browser verification and captures (dev server on 4470). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02d-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { GenesisOriginWorld } from '../experiments/city-02d/GenesisOriginWorld.js';
import { createEnvironment } from '../experiments/p00b-road-front/environment.js';

const BASE = 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-02D browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [], coordinates: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-precise-memory-info'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const latent = createEnvironment(6202); const CAM = { s: .13, ox: -7400, oz: -5000 };
async function open(query = '') { const p = await ctx.newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); }); await p.goto(`${BASE}/experiments/city-02d/index.html${query}`); await p.waitForFunction(() => window.__city02c?.composer.info, null, { timeout: 60000 }); return p; }
const G = p => ({ scr: w => p.evaluate(w => __city02c.toScreen(w), w), settled: () => p.waitForFunction(() => __city02c.settled(), null, { timeout: 240000 }), view: v => p.evaluate(v => __city02c.setView(v), v), origins: () => p.evaluate(() => __city02c.composer.origins.map(o => ({ id: o.id, dna: o.dna, cell: o.cell, founded: o.founded }))) });
const shot = async (p, file, meta, park = true) => { if (park) { await p.mouse.move(2, 996); await p.waitForTimeout(200); } await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };
async function growPreferred(p, g, city) { await p.evaluate(c => __city02c.select(c), city); await g.settled(); const c = await p.evaluate(() => __city02c.candidateList().find(x => x.preferred)); if (!c) return null; const q = await g.scr({ x: c.gx * 1024, z: c.gy * 1024 }); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => __city02c.composer.info.history.at(-1).kind === 'grow' || __city02c.state.busy === false, null, { timeout: 120000 }); await g.settled(); return c; }
try {
  const p = await open(); const g = G(p); await g.view(CAM);
  // placement independent of latent terrain
  let q = await g.scr({ x: -4096, z: 0 }); let t = Date.now(); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => __city02c.composer.origins.length === 1, null, { timeout: 30000 }); out.performance.plantMs = Date.now() - t; await g.settled();
  q = await g.scr({ x: -4096, z: -2048 }); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => __city02c.composer.failure, null, { timeout: 30000 });
  const bad = await p.evaluate(() => __city02c.composer.failure.reasons); check('spacing-refused', 'a Venice origin inside Manhattan\'s 5 x 5 exclusion is refused with the grid reason', /5 x 5 exclusion/.test(bad.join(' ')), bad);
  q = await g.scr({ x: -2048, z: -4096 }); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => __city02c.composer.origins.length === 2, null, { timeout: 30000 }); await g.settled();
  const from = await g.scr({ x: -2048, z: -4096 }), to = await g.scr({ x: -4096, z: -4096 }); await p.mouse.move(from.x, from.y); await p.mouse.down(); for (let i = 1; i <= 16; i++) await p.mouse.move(from.x + (to.x - from.x) * i / 16, from.y + (to.y - from.y) * i / 16); await p.waitForTimeout(500);
  const anchorLatentWater = latent.point(-4096, -4096).water; const pv = await p.evaluate(() => { const k = [...__city02c.composer.validity.entries()].find(([k]) => k.includes('|-4,-4|origin-2')); return k ? k[1] : null; });
  check('latent-water-valid', 'the destination chunk (-4, -4), whose latent anchor is water, previews as valid: no terrain reason exists in placement', anchorLatentWater && pv?.ok === true, { anchorLatentWater, preview: pv });
  await shot(p, 'city-02d-placement-latent-water.png', { state: 'moving the Venice origin to chunk (-4, -4): latent anchor is water, placement valid (terrain not shown, not checked)' }, false);
  await p.mouse.up(); await p.waitForFunction(() => __city02c.composer.origins[1].cell.gx === -4, null, { timeout: 30000 }); await g.settled();
  check('moved', 'the unfounded Venice origin moved to (-4, -4) with the same id', (await g.origins())[1].id === 'origin-2');
  await shot(p, 'city-02d-origins-planted.png', { state: 'two planted origins on the unknown grid world' });
  // founding: terrain event, then the city
  for (const id of ['origin-1', 'origin-2']) { t = Date.now(); const r = await p.evaluate(id => __city02c.act({ kind: 'found', originId: id }, 'found'), id); await g.settled(); out.performance[`found-${id}`] = Date.now() - t; out.coordinates[id] = r?.event?.detail && { chunk: r.event.detail.chunkId, latent: r.event.detail.latent, generated: r.event.detail.generated, dryM: r.event.detail.terrainEvent.dryM, canalWidth: r.event.detail.terrainEvent.canalWidth, streets: r.event.detail.streets, canals: r.event.detail.canals, buildings: r.event.detail.buildings }; }
  const ven = out.coordinates['origin-2'];
  check('genesis', 'founding Venice on latent water commits a terrain event that makes its anchor dry land with canals and waterfront, then a city', ven && ven.latent.anchorWater && ven.generated.land > 0.6 && ven.canals > 0 && ven.buildings > 100, ven);
  await g.view({ s: .5, ox: -4096 - 720 / .5, oz: -4096 - 445 / .5 }); await shot(p, 'city-02d-venice-genesis-after.png', { state: 'Venice founded on a chunk whose latent anchor was water: generated terrain (land and canals), streets, parcels, buildings', record: ven });
  await g.view({ s: .5, ox: -4096 - 720 / .5, oz: -445 / .5 }); await shot(p, 'city-02d-manhattan-genesis-after.png', { state: 'Manhattan founded: generated terrain (flattened core), canonical grid', record: out.coordinates['origin-1'] });
  // growth toward each other by clicking the preferred candidate chunks
  await p.evaluate(() => __city02c.setMode('world')); await g.view(CAM); out.growth = [];
  await p.evaluate(() => { __city02c.metrics.frameMs.length = 0; __city02c.metrics.longTasks.length = 0; });
  for (const city of ['manhattanGrid', 'veniceWaterNetwork', 'manhattanGrid', 'veniceWaterNetwork']) { const t1 = Date.now(); const c = await growPreferred(p, g, city); const last = await p.evaluate(() => __city02c.composer.info.history.at(-1)); out.growth.push({ city, chunk: c && [c.gx, c.gy], committed: last.kind === 'grow' && c && last.gx === c.gx && last.gy === c.gy, ms: Date.now() - t1 }); }
  const hy = await p.evaluate(() => __city02c.composer.info.hybridRegions); out.hybridRegions = hy;
  const fr = await p.evaluate(() => ({ f: __city02c.metrics.frameMs.slice(), lt: __city02c.metrics.longTasks.map(l => l.ms) })); out.performance.growth = { frameMs: stats(fr.f), longTasks: fr.lt };
  check('hybrid-growth', 'growing toward each other produces negotiated regions where Venice streets or lanes enter the Manhattan grid (real topology, not colour)', hy.some(h => (h.rules['adopt-street'] ?? 0) + (h.rules['lane-subdivision'] ?? 0) > 0), hy);
  await g.view(CAM); await shot(p, 'city-02d-two-cities-after.png', { state: 'both cities after growing toward each other (no DNA colours)', growth: out.growth });
  // five analytical views along x = -4,096 at the same scale
  for (const [file, z, label] of [['city-02d-view-1-manhattan-core.png', 0, 'Manhattan core'], ['city-02d-view-2-manhattan-transition.png', -1150, 'Manhattan-dominant transition'], ['city-02d-view-3-mixed.png', -2048, 'mixed encounter region'], ['city-02d-view-4-venice-transition.png', -2950, 'Venice-dominant transition'], ['city-02d-view-5-venice-core.png', -4096, 'Venice core']]) { await g.view({ s: 1.2, ox: -4096 - 720 / 1.2, oz: z - 445 / 1.2 }); await shot(p, file, { state: `analytical view: ${label} (E -4,096 / N ${-z}, 1.2 px/m)` }); }
  // replay and undo
  const saved = await p.evaluate(() => __city02c.exportWorld()); out.saved = saved;
  const prev = saved.history.at(-2).resultHash; t = Date.now(); await p.click('#undo'); await p.waitForFunction(h => __city02c.state.hash === h, prev, { timeout: 120000 }).catch(() => {}); out.performance.undoMs = Date.now() - t;
  check('undo', 'Undo restores the exact previous world', await p.evaluate(() => __city02c.state.hash) === prev);
  out.performance.validationMs = stats(await p.evaluate(() => __city02c.composer.timings.validations)); out.performance.heapMB = await p.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
  await p.close();
  // debug-only influence view
  const d = await open('?debug=dna'); const gd = G(d); await d.evaluate(() => __city02c.plantAt('manhattanGrid', -4, 0)); await gd.settled(); await d.evaluate(() => __city02c.plantAt('veniceWaterNetwork', -4, -4)); await gd.settled();
  for (const id of ['origin-1', 'origin-2']) { await d.evaluate(id => __city02c.act({ kind: 'found', originId: id }, 'found'), id); await gd.settled(); }
  await gd.view(CAM); await shot(d, 'city-02d-influence-debug.png', { state: '?debug=dna: absolute Manhattan (blue) and Venice (green) influence, 1 - smoothstep(1,024 m, 3,072 m); not shown in normal play' }); await d.close();
  check('no-errors', 'no page errors', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error.stack ?? error)); check('run', 'browser session completed', false, String(error)); }
await browser.close();
if (out.saved) { const saved = out.saved; delete out.saved; const t = Date.now(); const R = GenesisOriginWorld.replay(saved); out.performance.nodeReplayMs = Date.now() - t;
  check('replay', 'the browser history (plants, move, terrain-genesis founds, grows) replays exactly in Node', R.stateHash() === saved.resultHash, { events: saved.history.map(h => h.kind), hash: saved.resultHash });
  await writeFile('experiments/city-02d/evidence/browser-history.json', JSON.stringify(saved, null, 2)); }
await writeFile('experiments/city-02d/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
