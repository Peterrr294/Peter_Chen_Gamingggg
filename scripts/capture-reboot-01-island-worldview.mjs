// REBOOT-01 island worldview: headless Edge evidence on a temporary Vite port (seed 6202, 1440 x 900).
//   1. a new world rises out of the sea (uIslandRise 0 -> 1 over 1.8 s) in the angled World View: organic coastline,
//      muted coastal meadow relief, 4 m contours and the faint 256 m survey grid on the unbuilt island
//   2. three islands founded (replayed found events) + grown, each charted with the real "Archive Island & Next" button,
//      a fourth current island, then the Archipelago World Atlas (summary, DNA diversity strip, sea routes)
// Usage: node scripts/capture-reboot-01-island-worldview.mjs [port=4511]   (never touches port 4480)
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const port = Number(process.argv[2] ?? 4511); assert.notEqual(port, 4480);
const seed = 6202; const shots = 'docs/assets/screenshots/procedural-mini-world';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`);
  await E(() => localStorage.removeItem('reboot-01-island-archive-v1'));
  await page.reload(); await page.waitForFunction(() => window.__reboot?.S?.ready);

  // --- 1. island rises from the sea ---
  const r0 = await E(() => __reboot.view.islandRise()); await wait(2200); const r1 = await E(() => __reboot.view.islandRise());
  const cam = await E(() => ({ pitchDeg: Math.round(__reboot.view.orbit.pitch * 180 / Math.PI), dist: Math.round(__reboot.view.orbit.dist), mode: __reboot.view.mode }));
  assert.ok(r0 < 1 && r1 === 1, `rise ${r0} -> ${r1}`); assert.equal(cam.pitchDeg, -62); assert.equal(cam.mode, 'world');
  await page.screenshot({ path: `${shots}/reboot-01-island-emerge-after.png` });
  console.log(`Island rise: uIslandRise ${r0.toFixed(2)} at load -> ${r1} after 2.2 s; World View pitch ${cam.pitchDeg} deg, dist ${cam.dist} m.`);

  // --- 2. archipelago: chart three islands with the real archive button, keep a fourth as the current island ---
  const plan = [[6202, ['manhattan', 'venice']], [6203, ['paris', 'kyoto']], [6204, ['tokyo', 'amsterdam', 'lisbon']], [6205, ['barcelona', 'singapore']]];
  for (const [k, [s, dnas]] of plan.entries()) {
    const events = [];
    for (const dna of dnas) {
      await E(([s2, ev]) => __reboot.newWorld(s2, ev.length ? ev : null), [s, events]); await page.waitForFunction(() => __reboot.S.ready); await idle();
      const cell = await E(d => { const v = __reboot.validCells(d).filter(c => c.gx > 2 && c.gy > 2 && c.gx < 15 && c.gy < 15); return v.sort((a, b) => b.land - a.land || a.gx - b.gx)[Math.floor(v.length / 3)] ?? null; }, dna);
      if (cell) events.push({ kind: 'found', dna, gx: cell.gx, gy: cell.gy });
    }
    assert.ok(events.length, `island ${s}: at least one valid founding`);
    await E(([s2, ev]) => __reboot.newWorld(s2, ev), [s, events]); await page.waitForFunction(n => __reboot.S.ready && __reboot.S.origins.length === n, events.length); await idle();
    for (let i = 0; i < 3; i++) { await E(() => __reboot.wave()); await idle(); }
    if (k < plan.length - 1) {
      await page.locator('#archiveBtn').click();
      await page.waitForFunction(n => JSON.parse(localStorage.getItem('reboot-01-island-archive-v1') || '[]').length === n && __reboot.S.ready, k + 1);
    }
    console.log(`Island seed ${s}: founded ${events.map(e => `${e.dna}@(${e.gx},${e.gy})`).join(', ')}${k < plan.length - 1 ? ' -> archived' : ' (current)'}`);
  }
  await wait(2200);
  await page.locator('#atlasBtn').click(); await page.waitForSelector('#atlasModal:not([hidden]) .atlas-routes path'); await wait(500);
  const atlas = await E(() => ({ pill: document.querySelector('#atlasBtn .tool-label').textContent, metrics: document.querySelector('.atlas-metrics').textContent.replace(/\s+/g, ' ').trim(),
    badgesOn: document.querySelectorAll('.dna-badge.on').length, badges: document.querySelectorAll('.dna-badge').length, cards: document.querySelectorAll('.atlas-island').length,
    voyage: document.querySelectorAll('.route.voyage').length, trade: document.querySelectorAll('.route.trade').length,
    labels: [document.querySelector('#fillIslandBtn').textContent, document.querySelector('#archiveBtn').textContent] }));
  assert.equal(atlas.cards, 4); assert.equal(atlas.voyage, 3); assert.equal(atlas.badges, 12);
  assert.deepEqual(atlas.labels, ['Convert All to City (DNA)', 'Archive Island & Next']);
  await page.screenshot({ path: `${shots}/reboot-01-archipelago-worldview-after.png` });
  console.log(`Atlas: ${atlas.metrics} | pill "${atlas.pill}" | ${atlas.badgesOn}/${atlas.badges} DNA badges on | ${atlas.cards} cards, ${atlas.voyage} voyage + ${atlas.trade} trade routes`);

  const gl = await E(() => { const g = __reboot.view.renderer.getContext(); return { error: g.getError(), lost: g.isContextLost() }; });
  assert.deepEqual(gl, { error: 0, lost: false });
  await E(() => localStorage.removeItem('reboot-01-island-archive-v1'));
  console.log(`WebGL: getError ${gl.error}, lost ${gl.lost}. Console/page errors: ${errors.length}`);
  if (errors.length) { console.log(errors.slice(0, 10).join('\n')); process.exitCode = 1; }
} finally {
  await browser?.close(); await server.close();
}
