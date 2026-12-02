// PART 02 live capture from the already running dev server (http://127.0.0.1:4480). Read only: pages are driven through
// their own debug APIs (window.__terrainSeamLab, window.__film, window.__reboot) and UI; display-only CSS hides page chrome.
// Usage: node scripts/video/seg02/capture-live.mjs [seam-lab] [film] [layers] [reboot] [variants]   (default: all)
// Output: <WORK>/frames/<clip>/*.jpg + index.json, <WORK>/stills/*.png, <WORK>/capture-meta.json (merged per run)
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { TIMELINE as TL, WORK, log, sleep } from './lib.mjs';
import { cleanStage } from '../seg01/capture-islands.mjs';

const BASE = 'http://127.0.0.1:4480';
const OUT = path.join(WORK, 'frames'), STILLS = path.join(WORK, 'stills');
const DEG = Math.PI / 180, FPS = TL.fps;
const only = new Set(process.argv.slice(2)); const want = c => !only.size || only.has(c);
const metaFile = path.join(WORK, 'capture-meta.json');
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
const saveMeta = () => fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(STILLS, { recursive: true });
const shotFrames = id => { const s = TL.shots.find(x => x.id === id); return Math.round((s.start + s.dur) * FPS) - Math.round(s.start * FPS); };

// CDP screencast recorder (same approach as SEG01 capture-live.mjs)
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
    this.frames = []; this.on = true; this.t0 = Date.now();
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    log(`rec ${name} start`);
  }
  async stop(extra = {}) {
    await sleep(120); this.on = false; await this.cdp.send('Page.stopScreencast');
    fs.writeFileSync(path.join(this.dir, 'index.json'), JSON.stringify({ name: this.name, wallMs: Date.now() - this.t0, ...extra, frames: this.frames }));
    log(`rec ${this.name} stop: ${this.frames.length} frames`);
  }
}
// display only: the one WebGL canvas fills the viewport, every other element is hidden
async function fullCanvas(page, selector) {
  await page.evaluate(sel => {
    const c = document.querySelector(sel); c.setAttribute('data-seg02', 'stage');
    const st = document.createElement('style'); st.id = 'seg02-clean';
    st.textContent = 'body *{visibility:hidden!important} canvas[data-seg02=stage]{visibility:visible!important;position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;max-width:none!important;max-height:none!important}';
    document.head.appendChild(st); window.dispatchEvent(new Event('resize'));
  }, selector);
  await sleep(500);
}

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const newPage = async () => {
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
  page.errors = []; page.on('pageerror', e => { page.errors.push(e.message); log('pageerror', e.message); }); return page;
};

// ---------- 1. Terrain Seam lab (Venice + Japan / Tokyo modules), slow live orbit ----------
if (want('seam-lab')) {
  const page = await newPage(), rec = new Recorder(page); await rec.init();
  await page.goto(`${BASE}/experiments/terrain-seam/index.html`);
  await page.waitForFunction(() => window.__terrainSeamLab?.ready, null, { timeout: 90000 });
  await page.waitForFunction(() => /\d/.test(document.getElementById('japanGlbMeshes')?.textContent ?? ''), null, { timeout: 90000 }).catch(() => {});
  await sleep(2500);
  const readout = await page.evaluate(() => {
    const L = window.__terrainSeamLab, v = id => document.getElementById(id)?.textContent?.trim();
    return { snapshot: L.snapshot(), heightError: v('heightError'), comparedVertices: v('sampleCount'), sharedBoundary: v('sharedBoundary'), leftBuildings: v('leftBuildings'), rightBuildings: v('rightBuildings'), japanGlbMeshes: v('japanGlbMeshes'), camera: L.camera.position.toArray(), target: L.controls.target.toArray() };
  });
  await fullCanvas(page, '#seamCanvas');
  // orbit about the controls target: start low and wide, swing ~38 deg and dolly in toward the seam
  const sph = await page.evaluate(() => { const L = window.__terrainSeamLab, d = L.camera.position.clone().sub(L.controls.target); return { r: d.length(), th: Math.atan2(d.x, d.z), ph: Math.acos(d.y / d.length()) }; });
  const orbit = k => page.evaluate(({ k, s }) => {
    const L = window.__terrainSeamLab, T = L.controls.target, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const r = s.r * (0.6 - 0.17 * e), th = s.th - 0.35 + 0.66 * e, ph = Math.max(0.5, s.ph - 0.12 + 0.05 * e);
    L.camera.position.set(T.x + r * Math.sin(ph) * Math.sin(th), T.y + r * Math.cos(ph), T.z + r * Math.sin(ph) * Math.cos(th)); L.camera.lookAt(T); L.controls.update();
  }, { k, s: sph });
  await orbit(0); await sleep(600);
  await rec.start('seam-lab'); const t0 = Date.now(), ms = 7200;
  while (Date.now() - t0 < ms) { await orbit((Date.now() - t0) / ms); await sleep(16); }
  await orbit(1); await rec.stop({ readout });
  meta.seamLab = { url: page.url(), ...readout, pageErrors: page.errors }; saveMeta(); log('seam-lab', JSON.stringify(readout));
  await page.context().close();
}

// ---------- 2. WEB-01 procedural film (Venice, coast, seed 1101): deterministic seek frames ----------
const FILM_URL = cam => `${BASE}/experiments/procedural-film/index.html?city=veniceWaterNetwork&view=explore&cam=${cam}`;
async function openFilm(cam) {
  const page = await newPage(); await page.goto(FILM_URL(cam));
  await page.waitForFunction(() => window.__film?.ready, null, { timeout: 120000 });
  await page.evaluate(() => { window.__film.seek(0); });
  await fullCanvas(page, 'canvas'); await sleep(800); return page;
}
const filmAt = async (page, t) => { await page.evaluate(t => { window.__film.seek(t); window.__film.render(); }, t); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); };
if (want('film')) {
  const page = await openFilm('film'), N = shotFrames('s2a-film'), dir = path.join(OUT, 'film'), END = 51.9;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const frames = [];
  for (let i = 0; i < N; i++) {
    const t = END * Math.min(1, i / (N - 8)); // last 8 frames hold the finished chunk
    await filmAt(page, t); const file = `${String(i).padStart(5, '0')}.jpg`;
    await page.screenshot({ path: path.join(dir, file), type: 'jpeg', quality: 92 });
    frames.push({ file, t: i / FPS, filmT: +t.toFixed(3), stage: await page.evaluate(() => window.__film.stage) });
    if (i % 60 === 0) log(`film ${i}/${N}`);
  }
  const sig = await page.evaluate(() => window.__film.signatures());
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ name: 'film', wallMs: N / FPS * 1000, deterministic: true, frames }));
  meta.film = { url: FILM_URL('film'), frames: N, filmSpan: [0, END], signatures: sig, pageErrors: page.errors }; saveMeta(); log('film', JSON.stringify(sig));
  await page.context().close();
}
// ---------- 3. film stage stills for the exploded layer diagram (fixed axonometric camera) ----------
if (want('layers')) {
  const page = await openFilm('axon'), out = {};
  for (const [id, t] of [['terrain', 6.95], ['analysis', 12.95], ['roads', 23.95], ['blocks', 30.95], ['parcels', 38.95], ['buildings', 51.95]]) {
    await filmAt(page, t); await sleep(250);
    await page.screenshot({ path: path.join(STILLS, `layer-${id}.png`) });
    out[id] = { t, stage: await page.evaluate(() => window.__film.stage) };
  }
  meta.layers = { url: FILM_URL('axon'), stills: out, signatures: await page.evaluate(() => window.__film.signatures()), pageErrors: page.errors }; saveMeta();
  log('layers', JSON.stringify(out)); await page.context().close();
}

// ---------- REBOOT-01 helpers (window.__reboot only, same calls as SEG01) ----------
const idle = page => page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 120000 });
const closeTrace = page => page.evaluate(() => { const d = document.getElementById('debugLayer'); if (d && !d.hidden) document.getElementById('debugClose')?.click(); });
const clickView = (page, mode) => page.evaluate(m => document.querySelector(`#views button[data-view="${m}"]`).click(), mode);
const setOrbit = (page, o) => page.evaluate(o => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw, pitch: o.pitch, dist: o.dist }, 0), o);
async function orbitTo(page, o, ms) {
  await page.evaluate(({ o, ms }) => new Promise(res => {
    const v = window.__reboot.view, a = v.orbit, from = { x: a.target.x, z: a.target.z, yaw: a.yaw, pitch: a.pitch, dist: a.dist }, t0 = performance.now();
    const f = () => { const k = Math.min(1, (performance.now() - t0) / ms), e = o.linear ? k : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, L = (p, q) => p + ((q ?? p) - p) * e;
      v.setOrbit({ target: { x: L(from.x, o.x), z: L(from.z, o.z) }, yaw: L(from.yaw, o.yaw), pitch: L(from.pitch, o.pitch), dist: L(from.dist, o.dist) }, 0); if (k < 1) requestAnimationFrame(f); else res(); };
    f();
  }), { o, ms });
}
async function openReboot(page, seed) {
  await page.goto(`${BASE}/experiments/reboot-01/index.html?seed=${seed}`);
  await page.waitForFunction(() => window.__reboot?.S?.ready, null, { timeout: 90000 });
  await page.evaluate(() => { document.getElementById('guideClose')?.click(); const s = document.getElementById('soundBtn'); if (s?.getAttribute('aria-pressed') === 'true') s.click(); });
  await sleep(1200);
}
async function newWorld(page, seed) { await page.evaluate(s => window.__reboot.newWorld(s), seed); await page.waitForFunction(() => window.__reboot.S.ready, null, { timeout: 90000 }); await sleep(600); }
async function found(page, dna, c) {
  await page.evaluate(({ dna, c }) => { window.__reboot.S.ghosts.set(dna, { dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z, ok: true }); document.activeElement?.blur?.(); }, { dna, c });
  await page.keyboard.press('Enter');
  await page.waitForFunction(dna => window.__reboot.S.origins.some(o => o.dna === dna), dna, { timeout: 60000 }); await idle(page); await closeTrace(page);
}
async function wave(page, anchor) { await page.evaluate(a => { window.__reboot.S.macro.anchor = a; return window.__reboot.wave(); }, anchor ?? null); await idle(page); await closeTrace(page); }
const census = page => page.evaluate(() => { const S = window.__reboot.S, by = {}; for (const b of S.blocks) by[b.dna ?? '?'] = (by[b.dna ?? '?'] ?? 0) + 1; return { blocks: S.blocks.length, by, hash: S.hash, origins: S.origins.map(o => ({ dna: o.dna, x: Math.round(o.x), z: Math.round(o.z) })) }; });
// Manhattan / Venice cell pairs 1.4-2.3 km apart, ranked like SEG01 (centred, ~1.75 km); `skip` returns later-ranked, spatially distinct pairs
function pairs(page, n = 3) {
  return page.evaluate(n => {
    const R = window.__reboot, C = 2304, man = R.validCells('manhattan'), ven = R.validCells('venice'), all = [];
    for (const v of ven) for (const m of man) { const d = Math.hypot(v.x - m.x, v.z - m.z); if (d < 1400 || d > 2300) continue;
      const mid = { x: (v.x + m.x) / 2, z: (v.z + m.z) / 2 }; all.push({ score: -Math.abs(d - 1750) - Math.hypot(mid.x - C, mid.z - C) * 0.6 + (m.land ?? 0) * 200, d, man: m, ven: v, mid }); }
    all.sort((a, b) => b.score - a.score); const out = [];
    for (const p of all) { if (out.every(q => Math.hypot(q.mid.x - p.mid.x, q.mid.z - p.mid.z) > 900 && Math.hypot(q.man.x - p.man.x, q.man.z - p.man.z) > 600)) out.push(p); if (out.length >= n) break; }
    return out;
  }, n);
}
const nearestCentre = (page, dna) => page.evaluate(dna => { let best = null; for (const c of window.__reboot.validCells(dna)) { const d = Math.hypot(c.x - 2304, c.z - 2304) - (c.land ?? 0) * 100; if (!best || d < best.d) best = { ...c, d }; } return best; }, dna);
const canvasShot = async (page, file) => { const b = await page.evaluate(() => { const r = window.__reboot.view.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }); await page.screenshot({ path: file, clip: b }); };

// ---------- 4. REBOOT-01 live clips (seed 6202, Manhattan + Venice) ----------
if (want('reboot')) {
  const page = await newPage(), rec = new Recorder(page); await rec.init();
  await openReboot(page, 6202);
  const [P] = await pairs(page, 1); if (!P) throw new Error('no Manhattan / Venice pair');
  const M = P.man, V = P.ven, mid = P.mid;
  await cleanStage(page); await sleep(300);
  await found(page, 'manhattan', M); for (let i = 0; i < 2; i++) await wave(page, { x: M.x, z: M.z });
  await found(page, 'venice', V); for (let i = 0; i < 2; i++) await wave(page, { x: V.x, z: V.z });
  // 8a: world view, DNA Blend field (render-only viz), slow push-in while one more wave per city lands
  await page.evaluate(() => window.__reboot.setVizMode('dna')); await clickView(page, 'world'); await sleep(900); await cleanStage(page);
  await setOrbit(page, { x: mid.x, z: mid.z, yaw: 0, pitch: -89.5 * DEG, dist: 6400 }); await sleep(1400);
  await rec.start('rb-plan');
  const camA = orbitTo(page, { x: mid.x, z: mid.z, dist: 4300, yaw: 6 * DEG, linear: true }, 5200);
  await sleep(700); await wave(page, { x: M.x, z: M.z }); await wave(page, { x: V.x, z: V.z });
  await camA; await rec.stop();
  // 8b: city view (painterly), oblique, growth waves stepping toward the midpoint from both cities
  await page.evaluate(() => window.__reboot.setVizMode('painterly')); await clickView(page, 'city'); await sleep(900); await cleanStage(page);
  await setOrbit(page, { x: mid.x, z: mid.z, yaw: -28 * DEG, pitch: -44 * DEG, dist: 2900 }); await sleep(1600);
  await rec.start('rb-grow');
  const camB = orbitTo(page, { yaw: -12 * DEG, dist: 2500, linear: true }, 6000);
  for (let i = 0; i < 4; i++) { const k = (i + 1) / 5; await wave(page, { x: M.x + (mid.x - M.x) * k, z: M.z + (mid.z - M.z) * k }); await wave(page, { x: V.x + (mid.x - V.x) * k, z: V.z + (mid.z - V.z) * k }); }
  await camB; await sleep(300); await rec.stop();
  for (let i = 0; i < 6; i++) await wave(page, i % 2 ? { x: V.x, z: V.z } : { x: M.x, z: M.z });
  for (let i = 0; i < 4; i++) await wave(page, { x: mid.x, z: mid.z });
  await sleep(1500);
  // 8d: layer stills at the clip's first camera, then the live painterly orbit (render-only viz modes; the World is unchanged)
  const camF = { x: mid.x, z: mid.z, yaw: 22 * DEG, pitch: -52 * DEG, dist: 3300 };
  const hashBefore = (await census(page)).hash, layers = {};
  for (const mode of ['wireframe', 'dna', 'hypsometric', 'painterly']) {
    await page.evaluate(m => window.__reboot.setVizMode(m), mode); await setOrbit(page, camF); await sleep(1300);
    await canvasShot(page, path.join(STILLS, `rb-layer-${mode}.png`)); layers[mode] = `rb-layer-${mode}.png`;
  }
  await rec.start('rb-final');
  await orbitTo(page, { x: mid.x, z: mid.z, yaw: 40 * DEG, pitch: -40 * DEG, dist: 2700, linear: true }, 6400);
  await rec.stop();
  const c = await census(page);
  meta.reboot = { url: page.url(), seed: 6202, pair: P, census: c, hashUnchangedByViz: hashBefore === c.hash, layers, camF, pageErrors: page.errors }; saveMeta();
  log('reboot', JSON.stringify(c)); await page.context().close();
}

// ---------- 5. variants: same DNA different seeds; same seed different origins (identical growth steps) ----------
if (want('variants')) {
  const page = await newPage(), panels = [], WAVES = 8;
  const cam = o => ({ x: o.x, z: o.z, yaw: 0, pitch: -62 * DEG, dist: 2400 });
  await openReboot(page, 6202); await page.evaluate(() => window.__reboot.setVizMode('painterly')); await clickView(page, 'city'); await sleep(800);
  for (const seed of [6202, 6203, 6204]) { // row A: Manhattan only, founded at the valid cell nearest the island centre
    await newWorld(page, seed); await clickView(page, 'city'); await sleep(600);
    const m = await nearestCentre(page, 'manhattan'); if (!m) { log(`seed ${seed}: no Manhattan cell`); continue; }
    await found(page, 'manhattan', m); for (let i = 0; i < WAVES; i++) await wave(page, { x: m.x, z: m.z });
    await cleanStage(page); await setOrbit(page, cam(m)); await sleep(1800);
    const file = `var-seed-${seed}.png`; await canvasShot(page, path.join(STILLS, file));
    panels.push({ row: 'A', file, seed, dna: ['manhattan'], cell: [m.gx, m.gy], waves: WAVES, ...(await census(page)) }); log('variant', file);
  }
  await newWorld(page, 6202); const P = await pairs(page, 3);
  for (const [i, p] of P.entries()) { // row B: seed 6202, Manhattan + Venice, three different origin pairs
    await newWorld(page, 6202); await clickView(page, 'city'); await sleep(600);
    await found(page, 'manhattan', p.man); for (let k = 0; k < WAVES / 2; k++) await wave(page, { x: p.man.x, z: p.man.z });
    await found(page, 'venice', p.ven); for (let k = 0; k < WAVES / 2; k++) await wave(page, { x: p.ven.x, z: p.ven.z });
    for (let k = 0; k < WAVES / 2; k++) await wave(page, { x: p.mid.x, z: p.mid.z });
    await cleanStage(page); await setOrbit(page, { x: p.mid.x, z: p.mid.z, yaw: 0, pitch: -62 * DEG, dist: Math.max(3200, p.d * 1.9) }); await sleep(1800);
    const file = `var-origins-${i + 1}.png`; await canvasShot(page, path.join(STILLS, file));
    panels.push({ row: 'B', file, seed: 6202, dna: ['manhattan', 'venice'], cells: [[p.man.gx, p.man.gy], [p.ven.gx, p.ven.gy]], distM: Math.round(p.d), waves: WAVES * 1.5, ...(await census(page)) }); log('variant', file);
  }
  meta.variants = { panels, pageErrors: page.errors }; saveMeta(); await page.context().close();
}
await browser.close();
log('capture-meta ->', metaFile);
