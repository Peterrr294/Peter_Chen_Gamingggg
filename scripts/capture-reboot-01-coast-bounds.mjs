// REBOOT-01 island coast bounds: headless Edge on a temporary Vite port (seed 6202, 1440 x 900).
// 1. drag the Manhattan card over chart cell (E, 04) (gx 4, gy 3): red preview + coast reason, valid founding zone highlighted
// 2. found Manhattan at (K, 15) inside the zone (near its edge, so the plan reaches the shore), Convert All to City (DNA) until the frontier is exhausted: growth stops at the shore
// Also re-records the browser replay fixtures (evidence/browser-world-6202.json, -6203.json) through the same UI.
// Usage: node scripts/capture-reboot-01-coast-bounds.mjs [port=4523]   (never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { islandSignedDist, GRID } from '../experiments/reboot-01/core/terrain.js';

const port = Number(process.argv[2] ?? 4523); assert.notEqual(port, 4480);
const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; const out = {}; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(180000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg); const wait = ms => page.waitForTimeout(ms);
  const idle = () => page.waitForFunction(() => __reboot.idle());
  const openSeed = async seed => {
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`);
    await E(() => localStorage.clear()); await page.reload();
    await page.waitForFunction(s => __reboot?.S?.ready && __reboot.S.seed === s, seed); await wait(2400);
  };
  const cellPx = (gx, gy) => E(([x, z]) => __reboot.worldToScreen(x, z), [(gx + 0.5) * GRID, (gy + 0.5) * GRID]);
  const card = dna => page.locator('.card-front', { hasText: new RegExp(dna, 'i') }).first();
  // drag a city card onto a cell; `hold` keeps the button down (the founding zone is only shown while dragging)
  const dragCard = async (dna, gx, gy, hold = false) => {
    const c = card(dna); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox(); const t = await cellPx(gx, gy);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 12 }); await wait(150);
    if (!hold) { await page.mouse.up(); await wait(150); } return t;
  };
  const foundAt = async (dna, gx, gy) => { const t = await dragCard(dna, gx, gy); await page.mouse.dblclick(t.x, t.y); await page.waitForFunction(d => __reboot.S.origins.some(o => o.dna === d), dna); await idle(); };
  const nearest = (cells, x, z) => cells.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

  // ---------- 1. rejected preview at (E, 04) with the valid founding zone ----------
  await openSeed(6202);
  await dragCard('manhattan', 4, 3, true);
  const drag = await E(() => ({ ghost: __reboot.S.ghosts.get('manhattan'), zone: __reboot.S.validZone, overlay: !!__reboot.view.overlay.getObjectByName('validZone'), tip: document.getElementById('ghostTip').textContent }));
  assert.equal(drag.ghost.ok, false); assert.match(drag.tip, /Outside the island|Too close to coast/); assert.ok(drag.overlay && drag.zone.cells > 0);
  await page.screenshot({ path: `${SHOTS}/reboot-01-coast-reject-after.png` });
  await page.mouse.up(); await wait(200);
  const cleared = await E(() => !__reboot.view.overlay.getObjectByName('validZone')); assert.ok(cleared);
  out.reject = { seed: 6202, dna: 'manhattan', cell: 'E04 (gx 4, gy 3)', coastM: Math.round(islandSignedDist(6202, 4.5 * GRID, 3.5 * GRID)), tip: drag.tip, validZoneCells: drag.zone.cells, zoneClearedOnPointerUp: cleared };

  // ---------- 2. Manhattan founded inside the zone, island converted to city ----------
  const valid = await E(() => __reboot.validCells('manhattan')); const m = valid.find(c => c.gx === 10 && c.gy === 14); assert.ok(m, '(K, 15) must be a valid Manhattan cell'); // near the zone edge, so the plan reaches the shore
  await foundAt('manhattan', m.gx, m.gy);
  for (let i = 0; i < 8; i++) { if (!(await E(() => __reboot.S.frontier.length))) break; await page.click('#fillIslandBtn'); await page.waitForFunction(() => /Island converted/.test(document.getElementById('status')?.textContent ?? '') || !__reboot.S.frontier.length); await idle(); }
  await E(() => __reboot.view.setOrbit({ target: { x: 2560, z: 3000 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 4600 }, 0)); await wait(4000);
  await page.screenshot({ path: `${SHOTS}/reboot-01-island-bounded-city-after.png` });
  const ex = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6202.json`, JSON.stringify(ex.data));
  const w = World.replay(ex.data); let minCoast = Infinity, offshore = 0; for (const b of w.committed.values()) minCoast = Math.min(minCoast, islandSignedDist(w.seed, b.cx, b.cz)); for (const b of w.plan.blocks.values()) if (!w.committed.has(b.key) && islandSignedDist(w.seed, b.cx, b.cz) < 24) offshore++;
  out.bounded = { seed: 6202, dna: 'manhattan', cell: [m.gx, m.gy], events: ex.data.events.length, committed: w.committed.size, frontierLeft: w.frontier.size, minBlockCoastM: Math.round(minCoast), plannedOffshoreWithheld: offshore, replayHash: w.stateHash() === ex.data.hash };
  assert.ok(minCoast >= 24 && out.bounded.replayHash);

  // ---------- fixture: seed 6203, Manhattan + Venice and a few waves ----------
  await openSeed(6203);
  const m3 = nearest(await E(() => __reboot.validCells('manhattan')), 2304, 2304); await foundAt('manhattan', m3.gx, m3.gy);
  const v3 = nearest(await E(() => __reboot.validCells('venice')), (m3.gx + 0.5) * GRID, (m3.gy + 0.5) * GRID); await foundAt('venice', v3.gx, v3.gy);
  for (let i = 0; i < 6; i++) { await page.click('#wave'); await wait(300); await idle(); }
  const ex3 = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6203.json`, JSON.stringify(ex3.data));
  out.fixture6203 = { manhattan: [m3.gx, m3.gy], venice: [v3.gx, v3.gy], events: ex3.data.events.length, replayHash: World.replay(ex3.data).stateHash() === ex3.data.hash };

  out.errors = errors; assert.equal(errors.length, 0, errors.join('\n'));
  console.log(JSON.stringify(out, null, 1));
} finally { await browser?.close(); await server.close(); }
