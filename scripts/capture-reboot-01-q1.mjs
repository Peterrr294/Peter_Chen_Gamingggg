// Run from the repository root. A temporary, strict-port Vite server is closed after the capture.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { STAGES } from '../experiments/reboot-01/chunkPreview.js';

const port = Number(process.argv[2] ?? 4494);
assert.notEqual(port, 4480);
const seed = 6202;
const screenshots = 'docs/assets/screenshots/procedural-mini-world';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser;
const errors = [];

function monitor(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || (message.type() === 'warning' && /webgl|three\./i.test(message.text()))) {
      errors.push(message.text());
    }
  });
}

async function verifyGrowth(page, dna, action) {
  await page.evaluate(() => {
    window.q1Stages = [];
    const record = () => {
      const stage = document.querySelector('.card.flipped .chunk-stage')?.dataset.stage;
      if (stage && stage !== window.q1Stages.at(-1)) window.q1Stages.push(stage);
    };
    window.q1Observer = new MutationObserver(record);
    window.q1Observer.observe(document.querySelector('#cards'), {
      subtree: true, attributes: true, attributeFilter: ['data-stage'], childList: true,
    });
  });
  await action();
  await page.waitForFunction(id => window.__reboot.preview().dna === id && window.__reboot.preview().complete, dna);
  const stages = await page.evaluate(() => {
    window.q1Observer.disconnect();
    return window.q1Stages;
  });
  if (stages[0] === 'Complete') stages.shift(); // A re-mounted canvas can report the previous card before replay.
  assert.deepEqual(stages, STAGES);
  const state = await page.evaluate(() => window.__reboot.preview());
  assert.deepEqual(state.gl, { error: 0, lost: false });
  assert.equal(state.stats.sizeM, 280);
  assert.equal(await page.locator('canvas.chunk-canvas').count(), 1);
  assert.equal(await page.locator('.card-back [data-preset], .card-back .terrain-pills').count(), 0);
  assert.deepEqual(await page.locator('.card-back button').allTextContents(), ['×', 'Replay']);
  const raster = await page.locator('.chunk-canvas').evaluate(c => [c.clientHeight, c.height, c.clientWidth, c.width]);
  assert.equal(raster[0], 260);
  assert.equal(raster[1], 520);
  assert.equal(raster[3], raster[2] * 2);
  return state.stats;
}

try {
  await server.listen();
  browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(20000);
  monitor(page);
  const url = `http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`;
  await page.goto(url);
  await page.waitForFunction(() => window.__reboot?.S?.ready);
  const artwork = await page.locator('.card-front canvas').evaluateAll(canvases => canvases.map(c => [c.width, c.height, c.toDataURL()]));
  assert.equal(artwork.length, 12);
  assert.equal(new Set(artwork.map(([, , data]) => data)).size, 12);
  assert.ok(artwork.every(([w, h]) => w === 256 && h === 256));
  for (const dna of ['venice', 'manhattan']) {
    const front = page.locator(`.card[data-dna="${dna}"] .card-front`);
    const stats = await verifyGrowth(page, dna, () => front.dblclick());
    assert.ok(stats.parts > 100);
    assert.ok(stats.edgeCuts.every((n, side) => n > 0 || stats.waterEdges[side]),
      'Every edge cuts through committed streets or plates, or is entirely open water');
    if (dna === 'venice') assert.ok(stats.roads.canal > 0 && stats.roads.bridge > 0 && stats.civic.includes('campanile'));
    else assert.ok(stats.roads.avenue > 0 && stats.types.includes('park'));
    const mode = dna === 'venice' ? 2 : 1;
    await page.waitForFunction(index => window.__reboot.preview().agents[index] > 0, mode);
    await page.locator('.card.flipped').evaluate(element => {
      const shelf = element.closest('#cards');
      shelf.scrollTop += element.getBoundingClientRect().top - shelf.getBoundingClientRect().top - 3;
    });
    const card = await page.locator('.card.flipped').boundingBox();
    const shelf = await page.locator('#cards').boundingBox();
    const y = Math.max(shelf.y, card.y - 3);
    await page.screenshot({
      path: `${screenshots}/reboot-01-q1-${dna}-full-chunk.png`,
      clip: { x: shelf.x, y, width: shelf.width, height: Math.min(shelf.y + shelf.height, card.y + card.height + 140) - y },
    });
    console.log(JSON.stringify({ dna, stats, agents: await page.evaluate(() => window.__reboot.preview().agents) }));
    if (dna === 'venice') await verifyGrowth(page, dna, () => page.locator('.card-back .replay').click());
    await page.locator('.card-back .flip-back').click();
    await assert.doesNotReject(() => front.evaluate(el => { if (document.activeElement !== el) throw new Error('Card focus not restored'); }));
  }
  assert.deepEqual(await page.evaluate(() => {
    const gl = window.__reboot.view.renderer.getContext();
    return { error: gl.getError(), lost: gl.isContextLost() };
  }), { error: 0, lost: false });
  await page.close();

  const compact = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  monitor(compact);
  await compact.goto(url);
  await compact.waitForFunction(() => window.__reboot?.S?.ready);
  await compact.locator('.card[data-dna="venice"] .card-front').press('Enter');
  await compact.waitForFunction(() => window.__reboot.preview().complete);
  assert.equal(await compact.locator('.chunk-canvas').evaluate(c => c.clientHeight), 260);
  assert.equal(await compact.locator('.card-back').evaluate(c => c.scrollWidth <= c.clientWidth), true);
  assert.deepEqual(await compact.evaluate(() => window.__reboot.preview().gl), { error: 0, lost: false });
  await compact.setViewportSize({ width: 1024, height: 768 });
  const ids = await compact.locator('.card').evaluateAll(cards => cards.map(card => card.dataset.dna));
  for (const id of ids) {
    await compact.evaluate(dna => window.__reboot.flipCard(dna), id);
    await compact.waitForFunction(dna => window.__reboot.preview().dna === dna && window.__reboot.preview().complete, id);
    const state = await compact.evaluate(() => window.__reboot.preview());
    assert.ok(state.stats.parts > 0 && state.stats.edgeCuts.every((n, side) => n > 0 || state.stats.waterEdges[side]), id);
    assert.deepEqual(state.gl, { error: 0, lost: false }, id);
  }
  assert.deepEqual(errors, []);
  console.log('Chrome seed 6202: 12 distinct 256x256 prints and 12 edge-to-edge chunks, 0 terrain buttons, 5 growth stages and replay, active traffic, keyboard flip, 0 console/page/WebGL errors.');
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
