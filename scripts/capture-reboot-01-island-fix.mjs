// REBOOT-01 island fix: headless Edge on a temporary Vite port (never 4480), 1440 x 900.
// 1. Re-records evidence/browser-world-6202.json and -6203.json (the legacy straight-edge sea was removed from terrain.js,
//    so the old fixtures no longer replay) with the recipes of capture-reboot-01-full-grid.mjs / -coast-bounds.mjs.
// 2. Seed 6202: founds Manhattan, Chicago (top edge), Lisbon, Singapore (right edge) and Venice, grows a few waves, and
//    captures the whole island (after) plus an oblique close-up of the x = WORLD sheet edge (debug).
// Usage: node scripts/capture-reboot-01-island-fix.mjs [port=4531]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { islandSignedDist, islandHarbors, GRID, WORLD } from '../experiments/reboot-01/core/terrain.js';

const port = Number(process.argv[2] ?? 4531); assert.notEqual(port, 4480);
const EV = 'experiments/reboot-01/evidence', SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; const out = {}; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(240000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg); const wait = ms => page.waitForTimeout(ms);
  const idle = () => page.waitForFunction(() => __reboot.idle());
  const openSeed = async seed => {
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`);
    await E(() => localStorage.clear()); await page.reload();
    await page.waitForFunction(s => __reboot?.S?.ready && __reboot.S.seed === s, seed); await wait(2400);
  };
  const topDown = () => E(() => __reboot.view.setOrbit({ target: { x: 2304, z: 2304 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 9800 }, 0));
  const foundAt = async (dna, gx, gy, focus = false) => {
    if (focus) { await E(([x, z]) => __reboot.view.setOrbit({ target: { x, z }, yaw: 0, pitch: -70 * Math.PI / 180, dist: 3200 }, 0), [(gx + 0.5) * GRID, (gy + 0.5) * GRID]); await wait(600); }
    const ok = await E(([d, gx, gy]) => __reboot.validCells(d).some(c => c.gx === gx && c.gy === gy), [dna, gx, gy]); assert.ok(ok, `${dna} (${gx}, ${gy}) must be a valid cell`);
    const c = page.locator('.card-front', { hasText: new RegExp(dna, 'i') }).first(); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox();
    const t = await E(([x, z]) => __reboot.worldToScreen(x, z), [(gx + 0.5) * GRID, (gy + 0.5) * GRID]);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 12 }); await wait(150); await page.mouse.up(); await wait(150);
    await page.mouse.dblclick(t.x, t.y); await page.waitForFunction(d => __reboot.S.origins.some(o => o.dna === d), dna); await idle();
  };
  const nearest = (cells, x, z) => cells.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

  // ---------- 1. fixtures ----------
  if (!process.env.SKIP_FIXTURES) {
  await openSeed(6202); await topDown(); await wait(1500);
  const valid = await E(() => __reboot.validCells('manhattan')); assert.ok(valid.find(c => c.gx === 10 && c.gy === 14), '(K, 15) must be a valid Manhattan cell');
  await foundAt('manhattan', 10, 14);
  for (let i = 0; i < 8; i++) { if (!(await E(() => __reboot.S.frontier.length))) break; await page.click('#fillIslandBtn'); await page.waitForFunction(() => /Island converted/.test(document.getElementById('status')?.textContent ?? '') || !__reboot.S.frontier.length); await idle(); }
  const ex = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6202.json`, JSON.stringify(ex.data));
  const w2 = World.replay(ex.data); let minCoast = Infinity; for (const k of w2.committed.values()) minCoast = Math.min(minCoast, islandSignedDist(w2.seed, k.cx, k.cz));
  out.fixture6202 = { events: ex.data.events.length, committed: w2.committed.size, minBlockCoastM: Math.round(minCoast), replayHash: w2.stateHash() === ex.data.hash };
  assert.ok(minCoast >= 24 && out.fixture6202.replayHash);

  await openSeed(6203);
  const m3 = nearest(await E(() => __reboot.validCells('manhattan')), 2304, 2304); await foundAt('manhattan', m3.gx, m3.gy);
  const v3 = nearest(await E(() => __reboot.validCells('venice')), (m3.gx + 0.5) * GRID, (m3.gy + 0.5) * GRID); await foundAt('venice', v3.gx, v3.gy);
  for (let i = 0; i < 6; i++) { await page.click('#wave'); await wait(300); await idle(); }
  const ex3 = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6203.json`, JSON.stringify(ex3.data));
  out.fixture6203 = { manhattan: [m3.gx, m3.gy], venice: [v3.gx, v3.gy], events: ex3.data.events.length, replayHash: World.replay(ex3.data).stateHash() === ex3.data.hash };
  assert.ok(out.fixture6203.replayHash);
  }

  // ---------- 2. five edge / coast cities on seed 6202 ----------
  const SEED = 6202, CITIES = [['manhattan', 8, 2], ['chicago', 12, 3], ['lisbon', 16, 6], ['singapore', 15, 11], ['venice', 8, 8]];
  await openSeed(SEED); await topDown(); await wait(1500);
  for (const [dna, gx, gy] of CITIES) await foundAt(dna, gx, gy, true);
  for (let i = 0; i < 10; i++) { await page.click('#wave'); await wait(300); await idle(); }
  await topDown(); await wait(4000); // every survey pulse has long finished
  const scene = await E(([W]) => {
    const v = __reboot.view; const sk = v.skirt.geometry.getAttribute('aReveal').array; const tr = v.terrain.geometry.getAttribute('aReveal').array;
    let skRev = 0; for (const a of sk) if (a < 1e6) skRev++; let trRev = 0; for (const a of tr) if (a < 1e6) trRev++;
    const hs = __reboot.harbors(); return { skirtRevealed: skRev, terrainRevealed: trRev, harborGround: hs.map(h => +v.groundAt(h.x, h.z).toFixed(2)), origins: __reboot.S.origins.map(o => [o.dna, o.gx, o.gy]), edgeGround: [v.groundAt(-30, 2304), v.groundAt(W + 30, 2304)].map(y => +y.toFixed(2)) };
  }, [WORLD]);
  const harbors = islandHarbors(SEED);
  out.cities = { seed: SEED, ...scene, harbors: harbors.map(h => [h.id, h.x, h.z]), harborsOutsideSheet: harbors.filter(h => h.x < 0 || h.z < 0 || h.x > WORLD || h.z > WORLD).length };
  assert.equal(scene.origins.length, CITIES.length); assert.ok(scene.skirtRevealed > 0, 'reveal() must reach the coastal skirt'); assert.ok(scene.harborGround.every(Number.isFinite));
  await page.screenshot({ path: `${SHOTS}/reboot-01-island-fix-after.png` });
  // oblique close-up across the x = WORLD sheet edge between Lisbon and Singapore
  await E(([W]) => __reboot.view.setOrbit({ target: { x: W - 120, z: 2300 }, yaw: Math.PI / 2, pitch: -38 * Math.PI / 180, dist: 2600 }, 0), [WORLD]); await wait(3000);
  await page.screenshot({ path: `${SHOTS}/reboot-01-island-fix-debug.png` });

  out.errors = errors; assert.equal(errors.length, 0, errors.join('\n'));
  console.log(JSON.stringify(out, null, 1));
} finally { await browser?.close(); await server.close(); }
