// REBOOT-01-P1: flippable city cards with a live 3D prototype chunk, Chrome proof.
//   seed 6202: double-click Venice -> River chunk grows (screenshot), Flat, Hill, Replay; double-click Kyoto -> Hill chunk
//   (screenshot); orbit drag on the chunk; drag Manhattan onto the map and found it; single click on its founded card flies
//   the camera without flipping. One shared WebGL canvas throughout; 0 page / console / WebGL errors required.
// Usage: node scripts/capture-reboot-01-p1.mjs [port=4493]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const port = Number(process.argv[2] ?? 4493); assert.notEqual(port, 4480);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; const seed = 6202;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-P1 flippable city cards + live 3D prototype chunk', testedAt: new Date().toISOString(), port, seed, chunks: [], shots: [] };
const flippedNow = () => [...document.querySelectorAll('.card.flipped')].map(c => c.dataset.dna);
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|THREE\./i.test(m.text()))) errors.push(`${m.type()}: ${m.text()}`); });
  const E = (fn, a) => page.evaluate(fn, a); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
  const grow = async (dna, preset) => { // wait for the full stage sequence of one chunk and record the stage order seen
    const t0 = Date.now(); const seen = [];
    for (;;) {
      const s = await E(() => __reboot.preview());
      if (s.dna === dna && s.preset === preset) { if (seen.at(-1) !== s.stage) seen.push(s.stage);
        if (s.complete) { const r = { dna, preset, ms: Date.now() - t0, stages: seen, label: await page.locator('.card.flipped .chunk-stage').textContent(), gl: s.gl, stats: s.stats }; report.chunks.push(r); return r; } }
      if (Date.now() - t0 > 20000) throw new Error(`chunk ${dna}/${preset} did not complete`); await wait(50);
    }
  };
  const clipCard = async () => { const b = await page.locator('.card.flipped').boundingBox(); const p = await page.locator('#panel').boundingBox(); const y = Math.max(p.y, b.y - 40); return { x: p.x, y, width: p.width, height: Math.min(b.height + 80, 1000 - y) }; };
  // 1. Venice: double-click flips; the default terrain is River
  await page.locator('.card[data-dna="venice"] .card-front').dblclick();
  assert.equal(await page.locator('.card.flipped').count(), 1); const v1 = await grow('venice', 'river');
  assert.deepEqual(v1.stages, ['Terrain', 'Network', 'Parcels', 'Buildings & Flora', 'Complete']); assert.ok(v1.stats.roads.canal > 0 && v1.stats.roads.bridge > 0, 'Venice river chunk has canals and bridges');
  const cv = await page.locator('.chunk-canvas').boundingBox(); const cx = cv.x + cv.width / 2, cy = cv.y + cv.height / 2;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 40, cy + 8, { steps: 6 }); await page.mouse.up();
  report.orbit = await E(() => __reboot.preview().camera); assert.notEqual(report.orbit.yaw, -0.6, 'drag orbits the chunk'); assert.equal(await E(() => __reboot.S.ghosts.size), 0, 'orbit drag did not start a card drag');
  await page.mouse.dblclick(cx, cy); assert.deepEqual(await E(flippedNow), ['venice'], 'double-click on the chunk does not flip back');
  await wait(300); const sh1 = 'reboot-01-p1-card-flip-prototype-river.png'; await page.screenshot({ path: `${shots}/${sh1}`, clip: await clipCard() }); report.shots.push({ file: sh1, dna: 'venice', preset: 'river', camera: report.orbit });
  // 2. Flat, Hill, Replay
  for (const p of ['flat', 'hill']) { await page.locator(`.card.flipped [data-preset="${p}"]`).click(); await grow('venice', p); }
  await page.locator('.card.flipped .replay').click(); report.replay = (await grow('venice', 'hill')).stages;
  // 3. Kyoto: flipping it unflips Venice; the one shared canvas moves; Hill terrain
  const ky = page.locator('.card[data-dna="kyoto"] .card-front'); await ky.scrollIntoViewIfNeeded(); await ky.dblclick(); await wait(700); // the card scrolls fully into view after its flip
  await page.locator('.card.flipped [data-preset="hill"]').click(); const k1 = await grow('kyoto', 'hill');
  report.flippedAfterKyoto = await E(flippedNow); report.chunkCanvases = await E(() => document.querySelectorAll('canvas.chunk-canvas').length);
  assert.deepEqual(report.flippedAfterKyoto, ['kyoto']); assert.equal(report.chunkCanvases, 1); assert.ok(k1.stats.maxBase - k1.stats.minBase > 10, 'Kyoto buildings step up the hill');
  report.layout = await E(() => { const r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }; const h = document.getElementById('cards'); return { cards: r(h), scrollTop: h.scrollTop, scrollH: h.scrollHeight, clientH: h.clientHeight, card: r(document.querySelector('.card.flipped')), panel: r(document.getElementById('panel')) }; });
  await wait(300); const sh2 = 'reboot-01-p1-card-flip-prototype-hill.png'; await page.screenshot({ path: `${shots}/${sh2}`, clip: await clipCard() }); report.shots.push({ file: sh2, dna: 'kyoto', preset: 'hill', camera: await E(() => __reboot.preview().camera) });
  // 4. drag another card (Manhattan) onto the map and found it, with Kyoto still flipped
  const cell = await E(() => { const R = __reboot; let best = null; for (const c of R.validCells('manhattan')) { const sc = c.land * 40 - Math.hypot(c.x - 2304, c.z - 2304) / 20; if (!best || sc > best.sc) best = { ...c, sc }; } return best; });
  await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }, 0), cell); await wait(150);
  const card = page.locator('.card[data-dna="manhattan"] .card-front'); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
  await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
  await page.waitForFunction(() => __reboot.S.ghosts.get('manhattan')?.ok); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
  await page.waitForFunction(() => __reboot.S.origins.some(o => o.dna === 'manhattan') && __reboot.S.blocks.length > 0); await page.waitForFunction(() => __reboot.idle());
  report.founded = await E(f => ({ origins: __reboot.S.origins.map(o => o.dna), blocks: __reboot.S.blocks.length, flipped: [...document.querySelectorAll('.card.flipped')].map(c => c.dataset.dna), preview: __reboot.preview().stage }));
  assert.deepEqual(report.founded.flipped, ['kyoto'], 'founding keeps the flipped card');
  // 5. single click on the founded Manhattan card flies the camera and does not flip it
  await page.locator('.card[data-dna="manhattan"] .card-front').click(); await wait(1300);
  report.fly = await E(() => ({ mode: __reboot.view.mode, target: [Math.round(__reboot.view.orbit.target.x), Math.round(__reboot.view.orbit.target.z)], flipped: [...document.querySelectorAll('.card.flipped')].map(c => c.dataset.dna) }));
  assert.equal(report.fly.mode, 'city'); assert.deepEqual(report.fly.flipped, ['kyoto']);
  // 6. Flip Back
  await page.locator('.card.flipped .flip-back').click(); report.afterFlipBack = await E(() => ({ flipped: document.querySelectorAll('.card.flipped').length, mounted: __reboot.preview().mounted }));
  report.mainGl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { error: gl.getError(), lost: gl.isContextLost() }; });
  report.errors = errors; writeFileSync(`${EV}/browser-p1-showcase.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
  assert.deepEqual(errors, []); assert.equal(report.mainGl.error, 0); for (const c of report.chunks) assert.equal(c.gl.error, 0);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
