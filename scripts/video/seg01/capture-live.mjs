// SEG01 live capture: records REBOOT-01 on the already running dev server (http://127.0.0.1:4480) with a CDP screencast.
// Drives the app through its UI (city cards, Convert All to City (DNA)) and the window.__reboot debug API.
// Usage: node scripts/video/seg01/capture-live.mjs [clip ...]   (default: all clips, one continuous session)
// Output: <WORK>/frames/<clip>/*.jpg + index.json, <WORK>/capture-meta.json
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { TIMELINE, WORK, log, sleep } from './lib.mjs';
import { TOPDOWN, cleanStage, stageShot, islandCutout } from './capture-islands.mjs';

const URL = `${TIMELINE.source.url}?seed=${TIMELINE.source.seed}`;
const OUT = path.join(WORK, 'frames');
const DEG = Math.PI / 180;
const only = new Set(process.argv.slice(2));
const want = c => !only.size || only.has(c);

class Recorder {
  constructor(page) { this.page = page; this.on = false; }
  async init() {
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', f => {
      this.cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      if (!this.on) return;
      const t = f.metadata.timestamp;
      if (this.frames.length && t - this.frames.at(-1).t < 1 / 32) return;
      const file = `${String(this.frames.length).padStart(5, '0')}.jpg`;
      fs.writeFileSync(path.join(this.dir, file), Buffer.from(f.data, 'base64'));
      this.frames.push({ file, t });
    });
  }
  async start(name) {
    this.name = name; this.dir = path.join(OUT, name); fs.rmSync(this.dir, { recursive: true, force: true }); fs.mkdirSync(this.dir, { recursive: true });
    this.frames = []; this.on = true; this.t0 = Date.now(); this.marks = {};
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    log(`rec ${name} start`);
  }
  mark(k) { this.marks[k] = Date.now() / 1000; }
  async stop(extra = {}) {
    await sleep(120); this.on = false; await this.cdp.send('Page.stopScreencast');
    fs.writeFileSync(path.join(this.dir, 'index.json'), JSON.stringify({ name: this.name, wallMs: Date.now() - this.t0, marks: this.marks, ...extra, frames: this.frames }));
    const span = this.frames.length > 1 ? this.frames.at(-1).t - this.frames[0].t : 0;
    log(`rec ${this.name} stop: ${this.frames.length} frames over ${span.toFixed(1)} s`);
  }
}

// ---------- app helpers (UI + window.__reboot only) ----------
const idle = page => page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 120000 });
const closeTrace = page => page.evaluate(() => { const d = document.getElementById('debugLayer'); if (d && !d.hidden) document.getElementById('debugClose')?.click(); });
const clickView = (page, mode) => page.locator(`#views button[data-view="${mode}"]`).click();
async function orbitTo(page, o, ms) {
  await page.evaluate(({ o, ms }) => new Promise(res => {
    const v = window.__reboot.view, a = v.orbit, from = { x: a.target.x, z: a.target.z, yaw: a.yaw, pitch: a.pitch, dist: a.dist };
    let dy = (o.yaw ?? from.yaw) - from.yaw; if (o.shortYaw !== false) { while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; }
    const t0 = performance.now();
    const f = () => {
      const k = Math.min(1, (performance.now() - t0) / ms), e = o.linear ? k : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const L = (p, q) => p + ((q ?? p) - p) * e;
      v.setOrbit({ target: { x: L(from.x, o.x), z: L(from.z, o.z) }, yaw: from.yaw + dy * e, pitch: L(from.pitch, o.pitch), dist: L(from.dist, o.dist) }, 0);
      if (k < 1) requestAnimationFrame(f); else res();
    };
    f();
  }), { o, ms });
}
// Cinema mode (display only): the WebGL stage fills the 1920 x 1080 viewport and every DOM layer except the canvas is
// hidden, so world shots read full-frame with Painterly + Atmosphere exactly as the app renders them. World state is untouched.
async function cinema(page, on) {
  await page.evaluate(on => {
    let st = document.getElementById('seg01-cinema');
    if (!on) { st?.remove(); return; }
    if (!st) { st = document.createElement('style'); st.id = 'seg01-cinema'; document.head.appendChild(st); }
    st.textContent = 'body *{visibility:hidden!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;z-index:2147483000!important;visibility:visible!important} #stage canvas{visibility:visible!important}';
  }, on);
  await sleep(700);
}
const setOrbit = (page, o) => page.evaluate(o => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw, pitch: o.pitch, dist: o.dist }, 0), o);

async function openReboot(page) {
  await page.goto(URL);
  await page.waitForFunction(() => window.__reboot?.S?.ready, null, { timeout: 90000 });
  await page.evaluate(() => { document.getElementById('guideClose')?.click(); const s = document.getElementById('soundBtn'); if (s?.getAttribute('aria-pressed') === 'true') s.click(); });
  await sleep(1200);
}
// Two founding cells on opposite sides of the island, ~1.5-2.2 km apart, so their growth fronts can meet inside one shot.
async function chooseCells(page) {
  return page.evaluate(() => {
    const R = window.__reboot, C = 4608 / 2;
    const man = R.validCells('manhattan'), ven = R.validCells('venice');
    let best = null;
    for (const v of ven) for (const m of man) {
      const d = Math.hypot(v.x - m.x, v.z - m.z); if (d < 1400 || d > 2300) continue;
      const mid = { x: (v.x + m.x) / 2, z: (v.z + m.z) / 2 };
      const score = -Math.abs(d - 1750) - Math.hypot(mid.x - C, mid.z - C) * 0.6 + (m.land ?? 0) * 200;
      if (!best || score > best.score) best = { score, d, man: m, ven: v };
    }
    return best;
  });
}
async function found(page, dna, c) {
  await page.evaluate(({ dna, c }) => { window.__reboot.S.ghosts.set(dna, { dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z, ok: true }); document.activeElement?.blur?.(); }, { dna, c });
  await page.keyboard.press('Enter');
  await page.waitForFunction(dna => window.__reboot.S.origins.some(o => o.dna === dna), dna, { timeout: 60000 });
}
async function wave(page, anchor) {
  if (anchor) await page.evaluate(a => { window.__reboot.S.macro.anchor = a; }, anchor);
  await page.evaluate(() => window.__reboot.wave()); await idle(page);
}
async function cardPlanToChunk(page, rec, dna, clip, { planMs = 900, dragSteps = 30, tailMs = 300 } = {}) {
  const card = page.locator(`.card[data-dna="${dna}"] .card-front`);
  await card.scrollIntoViewIfNeeded(); await sleep(300);
  await rec.start(clip);
  await card.click(); await page.waitForSelector('#cardModal:not([hidden])', { timeout: 15000 }); await sleep(planMs);
  rec.mark('toChunk');
  await page.locator('#modalToChunk').click();
  await page.waitForFunction(d => window.__reboot.preview().dna === d && window.__reboot.preview().complete, dna, { timeout: 60000 });
  rec.mark('complete');
  const cb = await page.locator('#cardModal canvas').first().boundingBox();
  if (cb) { // short live orbit drag across the finished chunk
    const from = { x: cb.x + cb.width * 0.5, y: cb.y + cb.height * 0.5 };
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    for (let i = 1; i <= dragSteps; i++) { await page.mouse.move(from.x + cb.width * 0.22 * i / dragSteps, from.y - cb.height * 0.03 * i / dragSteps); await sleep(22); }
    await page.mouse.up();
  }
  await sleep(tailMs);
  await rec.stop();
  await page.locator('#modalClose').click(); await sleep(500);
}
// extra founding site for a DNA: the valid cell farthest from every existing origin (spreads cities over the island)
async function spreadCell(page, dna) {
  return page.evaluate(dna => {
    const R = window.__reboot, O = R.S.origins; let best = null;
    for (const c of R.validCells(dna)) { const d = Math.min(...O.map(o => Math.hypot(o.x - c.x, o.z - c.z))); const s = d + (c.land ?? 0) * 150; if (!best || s > best.s) best = { ...c, s }; }
    return best;
  }, dna);
}

// ---------- session ----------
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => { errors.push(e.message); log('pageerror', e.message); });
const rec = new Recorder(page); await rec.init();
const meta = { url: URL, seed: TIMELINE.source.seed, capturedAt: new Date().toISOString() };

await openReboot(page);
const cells = await chooseCells(page);
if (!cells) throw new Error('no Manhattan/Venice cell pair at 1.4-2.2 km');
meta.cells = cells; log('cells', JSON.stringify(cells));
const C = 2304, M = cells.man, V = cells.ven;

// 00.0-03.6: the quiet unknown world. Fresh seed-6202 island, nothing founded, Painterly + Atmosphere (clouds, shadows,
// mist) on, full-frame cinema mode; a slow oblique descent that lands near the top-down grid of the next shot.
if (want('opening')) {
  await cinema(page, true);
  await setOrbit(page, { x: C, z: C + 300, yaw: -52 * DEG, pitch: -43 * DEG, dist: 9400 }); await sleep(2500);
  await rec.start('opening');
  await orbitTo(page, { x: C, z: C, yaw: -14 * DEG, pitch: -66 * DEG, dist: 7900 }, 4400);
  await rec.stop();
  await cinema(page, false);
}
// 03.6-07.3: unknown world grid (fresh island, nothing founded, World View top-down)
if (want('grid')) {
  await page.evaluate(() => window.__reboot.view.setOrbit({ target: { x: 2304, z: 2304 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 7600 }, 0));
  await sleep(800);
  await rec.start('grid');
  await orbitTo(page, { dist: 6200, yaw: 5 * DEG, linear: true }, 4600);
  await rec.stop();
}
// DNA montage 1: Manhattan card (2D plan -> 3D chunk), then Manhattan founded + growth waves
if (want('man-card')) await cardPlanToChunk(page, rec, 'manhattan', 'man-card', { planMs: 700, dragSteps: 20, tailMs: 200 });
// Atmosphere stays on (the app default): clouds, cloud shadows and mist drift over the growth as the app renders them.
meta.atmosphere = await page.evaluate(() => document.getElementById('atmoBtn')?.getAttribute('aria-pressed') === 'true');
meta.vizMode = await page.evaluate(() => window.__reboot.view.viz?.mode ?? null);
await found(page, 'manhattan', M); await idle(page); await closeTrace(page);
if (want('man-grow')) {
  await clickView(page, 'city'); await sleep(900); await cinema(page, true);
  // close-up below the 500 m cloud deck: hide only the deck display layer so the growth stays readable (shadows, mist stay on)
  await page.evaluate(() => { const w = window.__reboot.view.wind; if (w?.deck) w.deck.visible = false; });
  await setOrbit(page, { x: M.x, z: M.z, yaw: 20 * DEG, pitch: -50 * DEG, dist: 1150 }); await sleep(1200);
  await rec.start('man-grow');
  const cam = orbitTo(page, { yaw: 34 * DEG, dist: 980, linear: true }, 5000);
  for (let i = 0; i < 3; i++) { await wave(page, { x: M.x, z: M.z }); await closeTrace(page); }
  await cam; await rec.stop(); await cinema(page, false);
  await page.evaluate(() => { const w = window.__reboot.view.wind; if (w?.deck) w.deck.visible = true; });
} else for (let i = 0; i < 3; i++) await wave(page, { x: M.x, z: M.z });
await clickView(page, 'world'); await sleep(900); await closeTrace(page);

// DNA montage 2: Venice (card fixed), Kyoto, Paris, Santorini cards
meta.cards = {};
for (const [dna, clip] of [['venice', 'ven-card'], ['kyoto', 'kyoto-card'], ['paris', 'paris-card'], ['santorini', 'santorini-card']]) {
  if (!want(clip)) continue;
  const n0 = errors.length;
  await cardPlanToChunk(page, rec, dna, clip, { planMs: 800, dragSteps: 24, tailMs: 250 });
  meta.cards[dna] = { ok: errors.length === n0, errors: errors.slice(n0) };
}

// 14.5-21.8: full island. Found Venice, Kyoto, Paris, Santorini beside Manhattan, then the app's Convert All to City (DNA)
await found(page, 'venice', V); await idle(page); await closeTrace(page);
meta.origins = [{ dna: 'manhattan', ...M }, { dna: 'venice', ...V }];
for (const dna of ['kyoto', 'paris', 'santorini']) {
  const c = await spreadCell(page, dna); if (!c) { log(`no valid cell for ${dna}`); continue; }
  await found(page, dna, c); await idle(page); await closeTrace(page); meta.origins.push({ dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z });
}
log('origins', JSON.stringify(meta.origins.map(o => [o.dna, o.gx, o.gy])));
await clickView(page, 'city'); await sleep(900); await cinema(page, true);
const islandCam = { x: C, z: C, yaw: -35 * DEG, pitch: -52 * DEG, dist: 7400 };
await setOrbit(page, islandCam); await sleep(1500);
const counts = () => page.evaluate(() => ({ b: window.__reboot.S.blocks.length, f: window.__reboot.S.frontier.length }));
if (want('island')) {
  await rec.start('island');
  const samples = [], t0 = Date.now(); let last = -1;
  samples.push({ ms: 0, ...(await counts()) });
  // slow live orbit while the island fills (driven from Node so it keeps going while waves compute)
  let spinOn = true; const spin = (async () => { while (spinOn) { const k = Math.min(1, (Date.now() - t0) / 60000); await page.evaluate(({ k, o }) => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw + k * 0.45, pitch: o.pitch, dist: o.dist - k * 500 }, 0), { k, o: islandCam }).catch(() => {}); await sleep(60); } })();
  while (Date.now() - t0 < 150000) { // press the button again until the frontier is exhausted or growth stalls
    await page.evaluate(() => document.getElementById('fillIslandBtn').click());
    await page.waitForFunction(() => /^Island converted/.test(document.getElementById('status')?.textContent ?? ''), null, { timeout: 160000 }).catch(() => {});
    await page.evaluate(() => { document.getElementById('status').textContent = ''; });
    await closeTrace(page);
    const s = await counts(); samples.push({ ms: Date.now() - t0, ...s }); log('fill', JSON.stringify(s));
    if (!s.f || s.b === last) break; last = s.b;
  }
  await sleep(1200); spinOn = false; await spin;
  samples.push({ ms: Date.now() - t0, ...(await counts()) });
  await rec.stop({ samples });
  meta.island = { samples, wallMs: Date.now() - t0 };
}
// 21.8-27.3: God's-eye archipelago. A clean top-down still of this five-DNA island (same camera and cut-out as the
// single-DNA islands of capture-islands.mjs); render-overlay composites it with them over the ocean grid.
await cinema(page, false);
if (want('main-topdown')) {
  await cleanStage(page);
  await setOrbit(page, TOPDOWN); await sleep(3500);
  fs.mkdirSync(path.join(WORK, 'islands'), { recursive: true });
  const box = await stageShot(page, path.join(WORK, 'islands', 'main.png'));
  meta.mainTopdown = { file: 'main.png', seed: TIMELINE.source.seed, box, ...(await islandCutout(page, TIMELINE.source.seed)) };
}
meta.blocks = await page.evaluate(() => { const S = window.__reboot.S; const by = {}; for (const b of S.blocks) by[b.dna ?? '?'] = (by[b.dna ?? '?'] ?? 0) + 1; return { total: S.blocks.length, by }; });
meta.pageErrors = errors;
fs.writeFileSync(path.join(WORK, 'capture-meta.json'), JSON.stringify(meta, null, 2));
log('meta', JSON.stringify(meta));
await browser.close();
