// REBOOT-01-N1: smooth SDF river / coast shorelines and refined natural vegetation, Chrome proof.
//   seed 6202: Venice founded through the real UI (drag card + double-click) on the water-bound cell nearest the river, so
//   the discovery reveal uncovers the surrounding river valley. A revealed riverbank window is then chosen by scoring the
//   visible rural scatter (reed beds, boulders, woodland trees) within 70 m of a shore point outside the urban mask.
// Screenshots: (1) City View over the curved bank; (2) low Explore view standing on the bank, looking across the water.
// Usage: node scripts/capture-reboot-01-n1.mjs [port=4491]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const port = Number(process.argv[2] ?? 4491); assert.notEqual(port, 4480);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; const seed = 6202; const dna = 'venice';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-N1 smooth SDF shorelines + natural vegetation', testedAt: new Date().toISOString(), port, seed, dna, shots: [] };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
  report.scatterInit = await E(() => __reboot.scatter());
  // valid Venice cell with the most water-adjacent land (c.land) near the world centre
  const cell = await E(d => { let best = null; for (const c of __reboot.validCells(d)) { if (c.gx < 2 || c.gy < 2 || c.gx > 15 || c.gy > 15) continue; const sc = c.land * 40 - Math.hypot(c.x - 2304, c.z - 2304) / 20; if (!best || sc > best.sc) best = { ...c, sc }; } return best; }, dna);
  assert.ok(cell, 'a valid Venice cell');
  await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await wait(100);
  const card = page.locator(`.card[data-dna="${dna}"]`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
  await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
  await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
  await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna); await idle();
  await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed); await wait(1500);
  report.city = { gx: cell.gx, gy: cell.gy, x: cell.x, z: cell.z };
  report.scatterVisible = await E(() => __reboot.scatter());
  // bank window: shore points (wet 6..14 m) among visible scatter; score = reeds + 2 rocks + 1.5 trees within 70 m, needs
  // all three kinds; direction to water = -grad(wet); curvature bonus from how much that direction turns over +-60 m
  const pick = await E(() => {
    const R = __reboot, T = R.S.T, { sites, idx } = R.scatterVisible(); const n = T.n, s = T.step;
    const wet = (x, z) => { const i = Math.max(0, Math.min(n - 1, Math.round(x / s))), j = Math.max(0, Math.min(n - 1, Math.round(z / s))); return T.wet[j * n + i]; };
    const grad = (x, z) => { const gx = wet(x + 6, z) - wet(x - 6, z), gz = wet(x, z + 6) - wet(x, z - 6); const l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
    const vis = idx.map(i => [sites[i * 10], sites[i * 10 + 2], sites[i * 10 + 3]]); const bins = new Map(); for (const v of vis) { const k = Math.floor(v[0] / 70) * 1000 + Math.floor(v[1] / 70); (bins.get(k) ?? bins.set(k, []).get(k)).push(v); }
    let best = null;
    for (const [x, z, kind] of vis) { if (kind !== 2) continue; const w = wet(x, z); if (w < 1.5 || w > 8) continue;
      const c = [0, 0, 0, 0]; const bi = Math.floor(x / 70), bj = Math.floor(z / 70);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const v of bins.get((bi + di) * 1000 + bj + dj) ?? []) if (Math.hypot(v[0] - x, v[1] - z) < 70) c[v[2]]++;
      if (!c[0] || !c[2] || c[3] < 4) continue; const g = grad(x, z); const ga = grad(x + g[1] * 60, z - g[0] * 60), gb = grad(x - g[1] * 60, z + g[0] * 60); const turn = 1 - (ga[0] * gb[0] + ga[1] * gb[1]);
      const sc = c[2] + 2 * c[0] + 1.5 * Math.min(c[3], 40) + c[1] * 0.3 + 60 * turn; if (!best || sc > best.sc) best = { sc: +sc.toFixed(1), x: +x.toFixed(1), z: +z.toFixed(1), wet: +w.toFixed(2), toWater: [-g[0], -g[1]], counts: { rocks: c[0], bushes: c[1], reeds: c[2], trees: c[3] }, turn: +turn.toFixed(3) }; }
    return best; });
  assert.ok(pick, 'a revealed bank window with reeds, rocks and trees'); report.window = pick;
  const yawTo = (dx, dz) => +Math.atan2(dx, -dz).toFixed(3); const yaw = yawTo(pick.toWater[0], pick.toWater[1]);
  // 1) City View: oblique over the bank, looking from the woods across the reeds to the water
  await E(() => __reboot.setView('city', true)); await wait(300);
  const cam = { target: { x: pick.x + pick.toWater[0] * 25, z: pick.z + pick.toWater[1] * 25 }, yaw, pitch: -0.6, dist: 190 };
  await E(c => { __reboot.view.markers.visible = false; __reboot.view.setOrbit(c, 0); }, cam); await wait(2000);
  await page.screenshot({ path: `${shots}/reboot-01-n1-smooth-river-and-woods.png` }); report.shots.push({ file: 'reboot-01-n1-smooth-river-and-woods.png', view: 'city', cam });
  // 2) Explore: eye 1.7 m above the bank, 20-40 m inland of the reed site, no scatter object within 9 m of the eye,
  //    looking across the water at an angle so the bank (reeds, boulders, groves) recedes along one side of the frame
  await E(() => __reboot.setView('explore', true)); await wait(1500);
  const eye = await E(p => { const { sites, idx } = __reboot.scatterVisible(); const near = (x, z) => idx.some(i => Math.hypot(sites[i * 10] - x, sites[i * 10 + 2] - z) < 9);
    for (const d of [24, 30, 36, 42, 20]) for (const l of [0, -12, 12, -24, 24]) { const x = p.x - p.w[0] * d + p.w[1] * l, z = p.z - p.w[1] * d - p.w[0] * l; if (!near(x, z) && __reboot.groundAt(x, z) > 0.3) return { x, z, d, l }; } return null; }, { x: pick.x, z: pick.z, w: pick.toWater });
  assert.ok(eye, 'a clear bank viewpoint'); const ey = await E(p => Math.max(__reboot.groundAt(p.x, p.z), 0) + 1.7, eye);
  // view direction: bisector of "to water" and "to the centroid of the trees 25-110 m from the eye" (bank + grove in frame)
  const tc = await E(p => { const { sites, idx } = __reboot.scatterVisible(); let x = 0, z = 0, n = 0; for (const i of idx) { if (sites[i * 10 + 3] !== 3) continue; const d = Math.hypot(sites[i * 10] - p.x, sites[i * 10 + 2] - p.z); if (d > 25 && d < 110) { x += sites[i * 10]; z += sites[i * 10 + 2]; n++; } } return n ? { x: x / n, z: z / n, n } : null; }, eye);
  let vx = pick.toWater[0], vz = pick.toWater[1]; if (tc) { const dx = tc.x - eye.x, dz = tc.z - eye.z, l = Math.hypot(dx, dz); vx += dx / l; vz += dz / l; } report.exploreTrees = tc;
  const pose = { x: +eye.x.toFixed(1), y: +ey.toFixed(2), z: +eye.z.toFixed(1), yaw: yawTo(vx, vz), pitch: -0.09 };
  await E(p => __reboot.view.transition(p, 1, 'n1 bank'), pose); await wait(2200);
  report.exploreMode = await E(() => __reboot.view.mode);
  await page.screenshot({ path: `${shots}/reboot-01-n1-natural-bank-explore.png` }); report.shots.push({ file: 'reboot-01-n1-natural-bank-explore.png', view: 'explore', pose });
  report.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { error: gl.getError(), lost: gl.isContextLost() }; });
  report.errors = errors; writeFileSync(`${EV}/browser-n1-showcase.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
  assert.deepEqual(errors, []); assert.equal(report.gl.error, 0);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
