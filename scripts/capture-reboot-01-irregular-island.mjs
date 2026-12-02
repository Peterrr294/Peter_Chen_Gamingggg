// REBOOT-01 irregular island: headless Edge on a temporary Vite port (seed 6202, 1440 x 900). The unbuilt island is a flat
// raised plateau with an organic polar coastline, seen in the straight top-down World View (pitch -89.5 deg, dist 7000 m).
// Usage: node scripts/capture-reboot-01-irregular-island.mjs [port=4517]   (never touches port 4480)
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const port = Number(process.argv[2] ?? 4517); assert.notEqual(port, 4480);
const seed = 6202; const file = 'docs/assets/screenshots/procedural-mini-world/reboot-01-irregular-island-flat-after.png';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`);
  await page.evaluate(() => localStorage.removeItem('reboot-01-island-archive-v1'));
  await page.reload(); await page.waitForFunction(() => window.__reboot?.S?.ready); await page.waitForTimeout(2400);
  const cam = await page.evaluate(() => ({ pitch: __reboot.view.orbit.pitch, yaw: __reboot.view.orbit.yaw, dist: __reboot.view.orbit.dist, mode: __reboot.view.mode, rise: __reboot.view.islandRise(), origins: __reboot.S.origins.length }));
  assert.equal(cam.pitch, -89.5 * Math.PI / 180); assert.equal(cam.yaw, 0); assert.equal(cam.dist, 7000); assert.equal(cam.mode, 'world'); assert.equal(cam.rise, 1);
  await page.screenshot({ path: file });
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(JSON.stringify({ seed, file, camera: { pitchDeg: cam.pitch * 180 / Math.PI, yaw: cam.yaw, dist: cam.dist, mode: cam.mode }, rise: cam.rise, origins: cam.origins, errors: errors.length }));
} finally { await browser?.close(); await server.close(); }
