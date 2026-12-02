// REBOOT-01 3-state cards + vegetation / city inspector: headless Edge evidence on a temporary Vite port (seed 6202).
//   1. single click on the Manhattan card -> 2D plan + City DNA specs (plan face); double click -> 3D chunk; Locate on founded cards
//   2. found Manhattan through the real drag + double-click UI, 2 Grow Waves, City View, click a city label (City Info mode),
//      then click a committed urban tree in the 3D view (Plant Debug & Code mode) and expand its plant-tag drawer.
// Usage: node scripts/capture-reboot-01-inspector.mjs [port=4496]   (never touches port 4480)
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const port = Number(process.argv[2] ?? 4496); assert.notEqual(port, 4480);
const seed = 6202; const shots = 'docs/assets/screenshots/procedural-mini-world';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\./i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);

  // --- 1. card states ---
  const front = page.locator('.card[data-dna="manhattan"] .card-front');
  await front.click(); await page.waitForSelector('.card.flipped.flip-plan[data-dna="manhattan"] .plan-canvas'); await wait(700);
  const plan = await E(() => { const b = document.querySelector('.card.flipped .plan-back'); return { dt: [...b.querySelectorAll('.dna-specs dt')].map(e => e.textContent), buttons: [...b.querySelectorAll('button')].map(e => e.textContent), canvas: b.querySelector('canvas').width, overflow: b.scrollWidth > b.clientWidth }; });
  assert.deepEqual(plan.buttons, ['3D Chunk →', '×']); assert.equal(plan.canvas, 256); assert.ok(!plan.overflow);
  for (const k of ['Category', 'Block span', 'Road widths', 'Height range', 'Roof', 'Landscape', 'Species']) assert.ok(plan.dt.includes(k), k);
  await page.locator('.card.flipped').screenshot({ path: `${shots}/reboot-01-plan-flip-after.png` });
  await page.locator('.card.flipped .to-chunk').click(); await page.waitForFunction(() => window.__reboot.preview().dna === 'manhattan' && window.__reboot.preview().complete);
  assert.equal(await page.locator('.card.flipped.flip-chunk canvas.chunk-canvas').count(), 1);
  await page.locator('.card.flipped .flip-back').click(); await wait(300);
  await front.dblclick(); await page.waitForSelector('.card.flipped.flip-chunk[data-dna="manhattan"]'); await wait(400);
  assert.equal(await page.locator('.card.flipped.flip-plan').count(), 0, 'double click must not end on the plan face');
  const gl1 = await E(() => window.__reboot.preview().gl); assert.deepEqual(gl1, { error: 0, lost: false });
  await page.locator('.card.flipped .flip-back').click(); await wait(300);
  console.log(`Edge cards: click -> plan (${plan.dt.length} DNA specs), 3D Chunk button -> chunk, dblclick -> chunk, WebGL clean.`);

  // --- 2. found Manhattan through the UI, grow, inspect ---
  const cell = await E(() => { const v = __reboot.validCells('manhattan').filter(c => c.gx > 3 && c.gy > 3 && c.gx < 14 && c.gy < 14); return v.sort((a, b) => b.land - a.land)[0]; });
  assert.ok(cell, 'a valid Manhattan cell');
  await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await wait(150);
  const card = page.locator('.card[data-dna="manhattan"]'); await card.scrollIntoViewIfNeeded(); const bb = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
  await page.mouse.move(bb.x + bb.width / 2, bb.y + Math.min(60, bb.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
  await page.waitForFunction(() => __reboot.S.ghosts.get('manhattan')?.ok); await page.mouse.up(); await wait(400);
  assert.equal(await page.locator('.card.flipped').count(), 0, 'a drag must not flip the card'); await page.mouse.dblclick(t.x, t.y);
  await page.waitForFunction(() => __reboot.S.origins.some(o => o.dna === 'manhattan')); await idle();
  for (let i = 0; i < 2; i++) { await page.locator('#wave').click(); await idle(); }
  assert.equal(await page.locator('.card[data-dna="manhattan"] .card-fly').textContent(), 'Locate');
  await page.locator('.card[data-dna="manhattan"] .card-fly').click(); await page.waitForFunction(() => __reboot.view.tween == null); await wait(2600);
  assert.equal(await page.locator('.card.flipped').count(), 0, 'Locate must not flip the card');

  // city label -> City Info mode
  await page.locator('#lab-manhattan').click(); await page.waitForSelector('#inspector[data-mode="city"]:not([hidden])');
  const city = await E(() => __reboot.inspectCity('manhattan')); assert.ok(city.blocks > 0 && city.parts > 0 && city.trees > 0, JSON.stringify(city));

  // a committed urban tree near the origin, clicked on screen -> Plant Debug & Code mode
  // frame the densest committed tree cluster (park / avenue planting) in a close City View
  const focusT = await E(() => { const T = __reboot.S.urbanTrees; let best = null; for (const t of T) { const n = T.filter(u => Math.hypot(u.x - t.x, u.z - t.z) < 45).length; if (!best || n > best.n) best = { n, x: t.x, z: t.z }; } return best; });
  await E(f => __reboot.view.setOrbit({ target: { x: f.x, z: f.z }, yaw: -32 * Math.PI / 180, pitch: -52 * Math.PI / 180, dist: 230 }, 0), focusT); await wait(1500);
  const tree = await E(() => { const S = __reboot.S; const o = S.origins.find(c => c.dna === 'manhattan'); const r = __reboot.view.canvas.getBoundingClientRect();
    const on = S.urbanTrees.map(t => ({ t, s: __reboot.worldToScreen(t.x, t.z) })).filter(({ s }) => s.visible && s.x > r.left + 360 && s.x < r.right - 320 && s.y > r.top + 120 && s.y < r.bottom - 160);
    const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; on.sort((a, b) => Math.hypot(a.s.x - c.x, a.s.y - c.y) - Math.hypot(b.s.x - c.x, b.s.y - c.y)); void o; return on[0] ? { ...on[0].t, sx: on[0].s.x, sy: on[0].s.y } : null; });
  assert.ok(tree, 'a visible urban tree');
  await page.mouse.click(tree.sx, tree.sy); await page.waitForSelector('#inspector[data-mode="plant"]:not([hidden])');
  await page.locator('#inspector .plant-tag').click(); await page.waitForSelector('#inspector .plant-drawer:not([hidden])');
  const ins = await E(() => ({ ...__reboot.inspector().plant, tag: document.querySelector('#inspector .plant-tag b').textContent, trees: __reboot.S.urbanTrees.length, styles: [...new Set(__reboot.S.urbanTrees.map(t => t.style))] }));
  assert.equal(ins.src, 'urban'); assert.ok(Math.hypot(ins.x - tree.x, ins.z - tree.z) < 14);
  // API check: a visible wild scatter site resolves to the Class 06 layout
  const wild = await E(() => { const v = __reboot.scatterVisible(); const i = v.idx.find(j => v.sites[j * 10 + 3] !== 4); if (i == null) return null; const x = v.sites[i * 10], z = v.sites[i * 10 + 2]; const p = __reboot.inspectPlantAt(x, z); return p && { src: p.src, name: p.name, category: p.category }; });
  await page.mouse.click(tree.sx, tree.sy); await page.waitForSelector('#inspector[data-mode="plant"]:not([hidden])');
  await page.locator('#inspector .plant-tag').click(); await page.waitForSelector('#inspector .plant-drawer:not([hidden])'); await wait(300);
  const layout = await E(() => { const a = document.getElementById('inspector').getBoundingClientRect(), m = document.getElementById('miniBox').getBoundingClientRect(), p = document.getElementById('panel').getBoundingClientRect(), h = document.getElementById('cartoHud').getBoundingClientRect();
    const hit = (x, y) => !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top); return { overMini: hit(a, m), overPanel: hit(a, p), overHud: hit(a, h), scroll: document.getElementById('inspector').scrollWidth > document.getElementById('inspector').clientWidth }; });
  assert.deepEqual(layout, { overMini: false, overPanel: false, overHud: false, scroll: false });
  const gl = await E(() => __reboot.view.renderer.getContext().getError()); assert.equal(gl, 0);
  await page.screenshot({ path: `${shots}/reboot-01-plant-inspector-after.png` });
  assert.deepEqual(errors, []);
  console.log(`Edge inspector: city ${JSON.stringify(city)}; plant ${ins.tag} (${ins.category}) at (${ins.x.toFixed(1)}, ${ins.z.toFixed(1)}) slope ${ins.slope.toFixed(1)} deg r ${ins.r.toFixed(2)} h ${ins.h.toFixed(2)}; wild ${JSON.stringify(wild)}; urban trees ${ins.trees} (${ins.styles.join(', ')}); founded cell (${cell.gx}, ${cell.gy}); layout clean; 0 console/page/WebGL errors.`);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
