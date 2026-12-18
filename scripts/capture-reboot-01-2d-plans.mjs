// PLAN-01 browser evidence (headless Edge). Run from the repository root:
//   node scripts/capture-reboot-01-2d-plans.mjs [mode=modal|direct] [port=4547]
// modal (default): opens REBOOT-01, single-clicks each of the 12 City DNA cards, waits for the 2D Plan modal,
//   reads the plan canvas the modal actually drew, and composes a 4 x 3 contact sheet. 0 page / console errors required.
// direct: imports planCartography.js and draws the 12 plans without the app (fast iteration preview, written to a temp file).
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const mode = process.argv[2] ?? 'modal'; const port = Number(process.argv[3] ?? 4547); assert.notEqual(port, 4480);
const IDS = ['manhattan', 'chicago', 'barcelona', 'paris', 'venice', 'amsterdam', 'santorini', 'lisbon', 'kyoto', 'tokyo', 'fez', 'singapore'];
const OUT = mode === 'modal' ? 'docs/assets/screenshots/procedural-mini-world/reboot-01-2d-plans-12cities.png' : process.env.PLAN_PREVIEW ?? 'plan-preview.png';
const SEED = 6202;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false }, logLevel: 'error' });
const errors = []; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } }); page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const plans = [];
  if (mode === 'direct') {
    await page.goto(`http://127.0.0.1:${port}/`);
    const urls = await page.evaluate(async ids => {
      const { drawCityPlan } = await import('/experiments/reboot-01/planCartography.js');
      const { getCityDNA } = await import('/experiments/reboot-01/core/cityRegistry.js');
      return ids.map(id => { const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const t = performance.now(); drawCityPlan(cv, getCityDNA(id)); return { id, ms: performance.now() - t, url: cv.toDataURL('image/png') }; });
    }, IDS);
    plans.push(...urls);
  } else {
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${SEED}`);
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.waitForFunction(s => window.__reboot?.S?.ready && window.__reboot.S.seed === s, SEED); await page.waitForTimeout(1500);
    for (const id of IDS) {
      const card = page.locator(`.card[data-dna="${id}"] .card-front`);
      await card.scrollIntoViewIfNeeded(); await card.click();
      await page.waitForSelector('#cardModal:not([hidden]) #modalVisual canvas.plan-canvas');
      const got = await page.evaluate(() => { const cv = document.querySelector('#modalVisual canvas.plan-canvas'); return { title: document.getElementById('modalTitle').textContent, w: cv.width, url: cv.toDataURL('image/png') }; });
      assert.equal(got.w, 1024, `${id} plan canvas is 1024 px`);
      plans.push({ id, title: got.title, url: got.url });
      console.log(`PASS ${id} modal opened (${got.title}, ${got.w} px)`);
      await page.click('#modalClose'); await page.waitForSelector('#cardModal', { state: 'hidden' });
    }
  }
  // Compose the 4 x 3 contact sheet in the page (tile 720 px, caption strip).
  const sheet = await page.evaluate(async list => {
    const T = 720, G = 24, H = 40, cv = document.createElement('canvas');
    cv.width = 4 * T + 5 * G; cv.height = 3 * (T + H) + 4 * G;
    const g = cv.getContext('2d'); g.fillStyle = '#e9e5da'; g.fillRect(0, 0, cv.width, cv.height);
    for (const [i, p] of list.entries()) {
      const img = new Image(); img.src = p.url; await img.decode();
      const x = G + (i % 4) * (T + G), y = G + Math.floor(i / 4) * (T + H + G);
      g.fillStyle = '#2c3036'; g.font = "700 22px 'Helvetica Neue', Arial, sans-serif"; g.textBaseline = 'middle';
      g.fillText(`${String(i + 1).padStart(2, '0')}  ${(p.title ?? p.id).toUpperCase()}`, x + 4, y + H / 2);
      g.shadowColor = 'rgba(0,0,0,0.18)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
      g.drawImage(img, x, y + H, T, T); g.shadowColor = 'transparent';
    }
    return cv.toDataURL('image/png');
  }, plans);
  writeFileSync(OUT, Buffer.from(sheet.split(',')[1], 'base64'));
  if (mode === 'direct') console.log(plans.map(p => `${p.id} ${p.ms.toFixed(0)}ms`).join(' | '));
  console.log(`${errors.length ? 'FAIL' : 'PASS'} console/page errors: ${errors.length}${errors.length ? ' ' + JSON.stringify(errors.slice(0, 5)) : ''}`);
  console.log(`wrote ${OUT}`);
  if (errors.length) process.exitCode = 1;
} finally {
  await browser?.close(); await server.close();
}
