// REBOOT-01 full-viewport graticule + unclamped island: headless Edge on a temporary Vite port (seed 6202, 1440 x 900).
// 1. After screenshot: the irregular island breaks past the [0, 4608]^2 sheet onto the coastal skirt under one lat / lon chart.
// 2. Re-records evidence/browser-world-6202.json (the island coast changed) with the coast-bounds recipe: Manhattan at (K, 15),
//    Convert All to City until the frontier is exhausted. Usage: node scripts/capture-reboot-01-full-grid.mjs [port=4527]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { islandSignedDist, GRID, WORLD } from '../experiments/reboot-01/core/terrain.js';

const port = Number(process.argv[2] ?? 4527); assert.notEqual(port, 4480);
const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; const SEED = 6202;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; const out = {}; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(180000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${SEED}`);
  await E(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(s => __reboot?.S?.ready && __reboot.S.seed === s, SEED); await wait(2400);

  // island geometry (Node, same function the shaders and placement use)
  let eligible = 0; for (let gy = 1; gy <= 16; gy++) for (let gx = 1; gx <= 16; gx++) if (islandSignedDist(SEED, (gx + 0.5) * GRID, (gy + 0.5) * GRID) >= 2 * GRID) eligible++;
  let maxOut = 0, outside = 0; const A = 720;
  for (let a = 0; a < A; a++) { const t = (a / A) * 2 * Math.PI; let r = 0; while (islandSignedDist(SEED, WORLD / 2 + r * Math.cos(t), WORLD / 2 + r * Math.sin(t)) > 0) r += 4;
    const x = WORLD / 2 + r * Math.cos(t), z = WORLD / 2 + r * Math.sin(t); maxOut = Math.max(maxOut, -Math.min(x, z, WORLD - x, WORLD - z)); if (x < 0 || z < 0 || x > WORLD || z > WORLD) outside++; }
  const scene = await E(() => ({ skirt: !!__reboot.view.scene.getObjectByName('coastSkirt'), carto: !!__reboot.view.scene.getObjectByName('cartoFrame'), sea: !!__reboot.view.scene.getObjectByName('seaRing') }));
  out.island = { seed: SEED, eligibleCells: eligible, shoreRaysOutsideSheetPct: Math.round((100 * outside) / A), maxShoreBeyondSheetM: Math.round(maxOut), ...scene };
  assert.ok(eligible >= 200 && outside > 0 && scene.skirt && !scene.carto);

  await E(() => __reboot.view.setOrbit({ target: { x: 2304, z: 2304 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 9800 }, 0)); await wait(3000);
  await page.screenshot({ path: `${SHOTS}/reboot-01-full-grid-island-after.png` });

  // fixture re-record (same recipe as capture-reboot-01-coast-bounds.mjs step 2)
  const valid = await E(() => __reboot.validCells('manhattan')); const m = valid.find(c => c.gx === 10 && c.gy === 14); assert.ok(m, '(K, 15) must be a valid Manhattan cell');
  const card = page.locator('.card-front', { hasText: /manhattan/i }).first(); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox();
  const t = await E(([x, z]) => __reboot.worldToScreen(x, z), [(m.gx + 0.5) * GRID, (m.gy + 0.5) * GRID]);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 12 }); await wait(150); await page.mouse.up(); await wait(150);
  await page.mouse.dblclick(t.x, t.y); await page.waitForFunction(() => __reboot.S.origins.some(o => o.dna === 'manhattan')); await page.waitForFunction(() => __reboot.idle());
  for (let i = 0; i < 8; i++) { if (!(await E(() => __reboot.S.frontier.length))) break; await page.click('#fillIslandBtn'); await page.waitForFunction(() => /Island converted/.test(document.getElementById('status')?.textContent ?? '') || !__reboot.S.frontier.length); await page.waitForFunction(() => __reboot.idle()); }
  const ex = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6202.json`, JSON.stringify(ex.data));
  const w = World.replay(ex.data); let minCoast = Infinity; for (const k of w.committed.values()) minCoast = Math.min(minCoast, islandSignedDist(w.seed, k.cx, k.cz));
  out.fixture6202 = { events: ex.data.events.length, committed: w.committed.size, minBlockCoastM: Math.round(minCoast), replayHash: w.stateHash() === ex.data.hash };
  assert.ok(minCoast >= 24 && out.fixture6202.replayHash);

  out.errors = errors; assert.equal(errors.length, 0, errors.join('\n'));
  console.log(JSON.stringify(out, null, 1));
} finally { await browser?.close(); await server.close(); }
