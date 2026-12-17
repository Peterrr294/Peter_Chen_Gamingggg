// WEB-07: crisp 3840 x 2160 frames for the landing hero loop, recorded from REBOOT-01 (seed 6202, Painterly + Atmosphere +
// Agents, cinema mode: the WebGL stage fills the viewport, every DOM layer is hidden; display-only, World data untouched).
// Frames are not screencast in real time: an init script puts performance.now and requestAnimationFrame on a controllable
// clock. Setup (founding, waves, Convert All) runs on the real clock; each recorded frame then advances the page clock by
// exactly 1/30 s (x GROW_RATE in the growth shot), runs one app frame (agents, clouds, water, growth shader, render) and
// reads the 4K canvas in the same task. Shots (in loop order):
//   world      the finished five-city island (Santorini, Manhattan, Venice, Kyoto, Paris) under drifting clouds, orbiting
//   grow       Manhattan rising: four waves founded mid-shot, buildings extrude while the camera circles
//   manhattan  low-angle flyover across the densest Manhattan towers and parks (cars, trees)
//   venice     low-angle glide over the Venice canals and bridges (boats moving)
// Afterwards the ZFIGHT-01 frozen-clock flicker probe runs at the end pose of each shot (camera nudged 1..4 mm).
// Usage: node scripts/video/hero/capture-hero.mjs [--probe-only]   Output: <WORK>/frames/<shot>/%05d.jpg, <WORK>/capture.json
// Env: HERO_SRC (work dir, default C:/rv/hero), HERO_W / HERO_H (viewport, default 3840 x 2160).
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { ROOT, log, sleep } from '../seg01/lib.mjs';

export const WORK = (process.env.HERO_SRC || 'C:/rv/hero').replace(/\\/g, '/');
const W = +(process.env.HERO_W || 3840), H = +(process.env.HERO_H || 2160);
const PORT = 4485, SEED = 6202, FPS = 30, DEG = Math.PI / 180, C = 2304, GROW_RATE = 1.35, JPEG_Q = 0.95;
const URL = `http://127.0.0.1:${PORT}/experiments/reboot-01/index.html?seed=${SEED}&weather=clear`;
const OUT = path.join(WORK, 'frames');
const report = { task: 'WEB-07', url: URL, seed: SEED, viewport: [W, H], fps: FPS, capturedAt: new Date().toISOString(), shots: {}, flicker: {} };
const errors = [];
const probeOnly = process.argv.includes('--probe-only');

// Page clock: real time (with offset) until freeze(); then time and rAF callbacks advance only through step(ms).
const CLOCK = () => {
  const realNow = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window);
  const K = window.__heroClock = { manual: false, t: 0, off: 0, queue: [] };
  performance.now = () => (K.manual ? K.t : realNow() + K.off);
  window.requestAnimationFrame = cb => { if (K.manual) { K.queue.push(cb); return 1; } return realRaf(() => { if (K.manual) K.queue.push(cb); else cb(realNow() + K.off); }); };
  K.freeze = () => { K.t = realNow() + K.off; K.manual = true; };
  K.step = ms => { K.t += ms; const q = K.queue; K.queue = []; for (const cb of q) cb(K.t); };
  K.thaw = () => { K.off = K.t - realNow(); K.manual = false; const q = K.queue; K.queue = []; for (const cb of q) realRaf(() => cb(realNow() + K.off)); };
};

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', () => {}); server.stderr.on('data', d => log('vite', String(d).trim()));
let browser;
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(URL)).ok) break; } catch {}
    if (i > 120) throw new Error('vite did not start on ' + PORT); await sleep(500);
  }
  fs.mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript(CLOCK);
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  page.on('pageerror', e => { errors.push(e.message); log('pageerror', e.message); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg);
  const idle = () => page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 240000 });
  const closeTrace = () => E(() => { const d = document.getElementById('debugLayer'); if (d && !d.hidden) document.getElementById('debugClose')?.click(); });
  const deck = on => E(on => { const w = window.__reboot.view.wind; if (w?.deck) w.deck.visible = on; }, on);
  const pose = o => E(o => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw, pitch: o.pitch, dist: o.dist }, 0), o);
  const freeze = async () => { await E(() => window.__heroClock.freeze()); await sleep(120); await E(() => window.__heroClock.step(0)); };
  const thaw = () => E(() => window.__heroClock.thaw());
  // one recorded frame: advance the clock, run the app frame (render included), read the canvas before it is presented
  const grab = ms => E(({ ms, q }) => { window.__heroClock.step(ms); return window.__reboot.view.canvas.toDataURL('image/jpeg', q).split(',')[1]; }, { ms, q: JPEG_Q });
  const ease = k => k * k * (3 - 2 * k); // smoothstep: shots start and end slow, so crossfades meet calm motion
  const mix = (a, b, k) => { const o = {}; for (const key of Object.keys(a)) o[key] = a[key] + (b[key] - a[key]) * k; return o; };
  // record n frames while the camera moves from pose a to pose b; onFrame(i) may trigger world events (clock frozen)
  async function shot(name, n, a, b, { rate = 1, curve = ease, onFrame } = {}) {
    const dir = path.join(OUT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    await E(() => { const v = window.__reboot.view; v.markers.visible = false; v.ghost.visible = false; }); // founding pins are UI, not world
    await pose(a); await freeze(); await E(() => window.__heroClock.step(0)); const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      if (onFrame) await onFrame(i);
      await pose(mix(a, b, curve(i / (n - 1))));
      const data = await grab(1000 / FPS * rate);
      if (!probeOnly) fs.writeFileSync(path.join(dir, `${String(i).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
    }
    await thaw();
    report.shots[name] = { frames: n, seconds: +(n / FPS).toFixed(2), clockRate: rate, from: a, to: b, wallS: +((Date.now() - t0) / 1000).toFixed(1) };
    log('shot', name, JSON.stringify(report.shots[name]));
  }
  async function found(dna, c) {
    await E(({ dna, c }) => { window.__reboot.S.ghosts.set(dna, { dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z, ok: true }); document.activeElement?.blur?.(); }, { dna, c });
    await page.keyboard.press('Enter');
    await page.waitForFunction(dna => window.__reboot.S.origins.some(o => o.dna === dna), dna, { timeout: 90000 });
    await idle(); await closeTrace();
  }
  const spreadCell = dna => E(dna => {
    const R = window.__reboot, O = R.S.origins; let best = null;
    for (const c of R.validCells(dna)) { const d = Math.min(...O.map(o => Math.hypot(o.x - c.x, o.z - c.z))); const s = d + (c.land ?? 0) * 150; if (!best || s > best.s) best = { ...c, s }; }
    return best;
  }, dna);
  const counts = () => E(() => ({ b: window.__reboot.S.blocks.length, f: window.__reboot.S.frontier.length }));

  await page.goto(URL);
  await page.waitForFunction(s => window.__reboot?.S?.ready && window.__reboot.S.seed === s, SEED, { timeout: 120000 });
  await E(() => { document.getElementById('guideClose')?.click(); const s = document.getElementById('soundBtn'); if (s?.getAttribute('aria-pressed') === 'true') s.click(); });
  await E(() => {
    window.__reboot.setVizMode('painterly');
    const a = document.getElementById('atmoBtn'); if (a?.getAttribute('aria-pressed') !== 'true') a?.click();
    const g = document.getElementById('agentsBtn'); if (g?.getAttribute('aria-pressed') !== 'true') g?.click();
  });
  await sleep(1500);
  await E(() => {
    const st = document.createElement('style'); st.id = 'hero-cinema';
    st.textContent = 'body *{visibility:hidden!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;z-index:2147483000!important;visibility:visible!important} #stage canvas{visibility:visible!important}';
    document.head.appendChild(st); window.dispatchEvent(new Event('resize'));
  });
  await sleep(1500);
  report.look = await E(() => ({ viz: window.__reboot.vizMode(), atmosphere: document.getElementById('atmoBtn')?.getAttribute('aria-pressed') === 'true',
    agents: document.getElementById('agentsBtn')?.getAttribute('aria-pressed') === 'true', canvas: [window.__reboot.view.canvas.width, window.__reboot.view.canvas.height] }));
  log('look', JSON.stringify(report.look));
  await E(() => window.__reboot.setView('city', true)); await sleep(900);

  // Manhattan founded with two waves on the real clock, then four more waves land during the recorded growth shot
  const M = await E(() => { const R = window.__reboot; let best = null; for (const c of R.validCells('manhattan')) { const s = (c.land ?? 0) * 200 - Math.hypot(c.x - 2304, c.z - 2304) * 0.4; if (!best || s > best.s) best = { ...c, s }; } return best; });
  await found('manhattan', M); report.origins = [{ dna: 'manhattan', gx: M.gx, gy: M.gy }];
  for (let i = 0; i < 2; i++) { await E(a => { window.__reboot.S.macro.anchor = a; }, { x: M.x, z: M.z }); await E(() => window.__reboot.wave()); await idle(); await closeTrace(); }
  await deck(false);
  const growWave = async i => {
    if (i % 22 !== 0 || i > 70) return;
    await E(a => { window.__reboot.S.macro.anchor = a; }, { x: M.x, z: M.z });
    await E(() => { window.__reboot.wave(); }); // the worker answers on the real clock; the page clock stays frozen meanwhile
    await page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 240000, polling: 50 });
    await E(() => { const d = document.getElementById('debugLayer'); if (d && !d.hidden) document.getElementById('debugClose')?.click(); });
  };
  await shot('grow', 96, { x: M.x, z: M.z, yaw: 18 * DEG, pitch: -36 * DEG, dist: 1120 }, { x: M.x, z: M.z, yaw: 52 * DEG, pitch: -27 * DEG, dist: 860 }, { rate: GROW_RATE, curve: k => k, onFrame: growWave });
  report.grow = await counts();
  await deck(true);

  // Four more cities, then Convert All to City (DNA) fills the island (not recorded)
  for (const dna of ['venice', 'kyoto', 'paris', 'santorini']) { const c = await spreadCell(dna); if (!c) { log('no cell for', dna); continue; } await found(dna, c); report.origins.push({ dna, gx: c.gx, gy: c.gy }); }
  { const t0 = Date.now(); let last = -1;
    while (Date.now() - t0 < 240000) {
      await E(() => document.getElementById('fillIslandBtn').click());
      await page.waitForFunction(() => /^Island converted/.test(document.getElementById('status')?.textContent ?? ''), null, { timeout: 200000 }).catch(() => {});
      await E(() => { document.getElementById('status').textContent = ''; }); await idle(); await closeTrace();
      const s = await counts(); log('fill', JSON.stringify(s)); if (!s.f || s.b === last) break; last = s.b;
    } }
  report.island = await E(() => { const S = window.__reboot.S, by = {}; for (const b of S.blocks) by[b.dna ?? '?'] = (by[b.dna ?? '?'] ?? 0) + 1; return { blocks: S.blocks.length, by }; });
  log('island', JSON.stringify(report.island));
  await sleep(4000); // let every block finish its growth animation before the finished-island orbit

  // The finished island: an orbit around the built-up centroid under the drifting cloud deck (loop start and poster)
  const mid = await E(() => { const B = window.__reboot.S.blocks; let x = 0, z = 0; for (const b of B) { x += b.cx; z += b.cz; } return { x: x / B.length, z: z / B.length }; });
  report.islandCentre = mid;
  await shot('world', 108, { x: mid.x, z: mid.z, yaw: 0.42, pitch: -40 * DEG, dist: 5900 }, { x: mid.x, z: mid.z, yaw: -0.06, pitch: -35 * DEG, dist: 5200 });

  // City close-ups below the cloud deck: densest Manhattan towers, densest Venice canal fabric
  const T = await E(() => {
    const { S } = window.__reboot; const of = d => S.blocks.filter(b => b.dna === d && b.stats?.buildings);
    const dense = (d, r) => of(d).map(b => ({ x: b.cx, z: b.cz, n: S.blocks.filter(q => q.dna === d && Math.hypot(q.cx - b.cx, q.cz - b.cz) < r).length })).sort((a, b) => b.n - a.n)[0];
    return { man: dense('manhattan', 300), ven: dense('venice', 240) };
  });
  report.cityTargets = { ...T, manCore: { x: M.x, z: M.z } };
  await deck(false);
  // flyover: the orbit target travels 240 m along the view's right vector while the camera lifts slightly and turns
  const slide = (p, yaw, d) => ({ x: p.x + Math.sin(yaw) * d, z: p.z - Math.cos(yaw) * d });
  // Manhattan: low across the tower core around the founding origin, so the towers stand against the sky
  const mA = slide(M, 0.35, -140), mB = slide(M, 0.35, 140);
  await shot('manhattan', 90, { ...mA, yaw: 0.35, pitch: -11 * DEG, dist: 720 }, { ...mB, yaw: 0.7, pitch: -15 * DEG, dist: 600 });
  const vA = slide(T.ven, -0.85, -80), vB = slide(T.ven, -0.85, 80);
  await shot('venice', 90, { ...vA, yaw: -0.85, pitch: -30 * DEG, dist: 300 }, { ...vB, yaw: -0.55, pitch: -34 * DEG, dist: 245 });
  await deck(true);

  // Depth-fighting probe at the end pose of each shot, clock frozen
  const flicker = label => E(label => {
    const v = window.__reboot.view; const t = v.now(); v.now = () => t; v.frame(performance.now(), () => false);
    const gl = v.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(w * h * 4);
    const grabPx = () => { v.camera.updateMatrixWorld(); v.renderer.render(v.scene, v.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.slice(); };
    const base = grabPx(); const again = grabPx(); let still = 0;
    for (let i = 0; i < base.length; i += 4) if (Math.max(Math.abs(base[i] - again[i]), Math.abs(base[i + 1] - again[i + 1]), Math.abs(base[i + 2] - again[i + 2])) > 40) still++;
    const p0 = v.camera.position.clone(); const f = v.camera.getWorldDirection(p0.clone()); let worst = 0, sum = 0;
    for (let k = 1; k <= 4; k++) { v.camera.position.copy(p0).addScaledVector(f, k * 0.001); const B = grabPx(); let n = 0;
      for (let i = 0; i < base.length; i += 4) if (Math.max(Math.abs(base[i] - B[i]), Math.abs(base[i + 1] - B[i + 1]), Math.abs(base[i + 2] - B[i + 2])) > 40) n++;
      sum += n; worst = Math.max(worst, n); }
    v.camera.position.copy(p0); v.camera.updateMatrixWorld(); delete v.now;
    return { label, frame: [w, h], near: +v.camera.near.toFixed(3), stillPx: still, flickerPxMean: sum / 4, flickerPxWorst: worst, share: +(worst / (w * h)).toFixed(6) };
  }, label);
  await E(() => window.__reboot.setTimeScale(0));
  const probe = async (key, o, label, deckOn) => { await deck(deckOn); await pose(o); await sleep(1200); report.flicker[key] = await flicker(label); };
  await probe('world', report.shots.world.to, 'hero world', true);
  await probe('manhattan', report.shots.manhattan.to, 'hero Manhattan flyover', false);
  await probe('venice', report.shots.venice.to, 'hero Venice glide', false);
  await E(() => window.__reboot.setTimeScale(1)); await deck(true);
  report.pageErrors = errors;
  fs.writeFileSync(path.join(WORK, probeOnly ? 'probe.json' : 'capture.json'), JSON.stringify(report, null, 2));
  log('flicker', JSON.stringify(report.flicker)); log('errors', errors.length);
} finally {
  await browser?.close().catch(() => {});
  if (server.pid) { try { execSync(`taskkill /pid ${server.pid} /T /F`, { stdio: 'ignore' }); } catch { server.kill(); } }
  log('vite stopped');
}
