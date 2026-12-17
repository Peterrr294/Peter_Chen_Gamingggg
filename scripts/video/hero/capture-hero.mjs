// WEB-06: fresh pure-3D frames for the landing hero loop, recorded from the fixed REBOOT-01 (commit 7e953d7: camera near
// plane follows height, surfaces clipped to terrain, growth keeps 5% height). Seed 6202, Painterly + Atmosphere, cinema
// mode (display-only CSS: the WebGL stage fills the 1600 x 900 viewport, every DOM layer is hidden). World data untouched.
// Starts its own Vite server on 4485 and stops it in `finally`. After the shots, the ZFIGHT-01 frozen-clock flicker probe
// is run at the hero camera poses (camera nudged 1..4 mm along its axis; pixels changing > 40/255 = depth fighting).
// Usage: node scripts/video/hero/capture-hero.mjs        Output: <WORK>/frames/<shot>/*.jpg, <WORK>/capture.json
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { ROOT, log, sleep } from '../seg01/lib.mjs';

export const WORK = (process.env.HERO_SRC || 'C:/rv/hero').replace(/\\/g, '/');
const PORT = 4485, SEED = 6202, W = 1600, H = 900, DEG = Math.PI / 180, C = 2304;
const URL = `http://127.0.0.1:${PORT}/experiments/reboot-01/index.html?seed=${SEED}&weather=clear`;
const OUT = path.join(WORK, 'frames');
const report = { task: 'WEB-06', url: URL, seed: SEED, viewport: [W, H], capturedAt: new Date().toISOString(), shots: {}, flicker: {} };
const errors = [];
// --probe-only: run the same session without recording, then write flicker masks (<WORK>/probe-*.png) for diagnosis
const probeOnly = process.argv.includes('--probe-only');

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', () => {}); server.stderr.on('data', d => log('vite', String(d).trim()));
let browser;
try {
  for (let i = 0; ; i++) { // wait for the server
    try { if ((await fetch(URL)).ok) break; } catch {}
    if (i > 120) throw new Error('vite did not start on ' + PORT); await sleep(500);
  }
  fs.mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  page.on('pageerror', e => { errors.push(e.message); log('pageerror', e.message); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  let rec = null;
  cdp.on('Page.screencastFrame', f => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    if (!rec) return; const t = f.metadata.timestamp;
    if (rec.frames.length && t - rec.frames.at(-1).t < 1 / 32) return;
    const file = `${String(rec.frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(rec.dir, file), Buffer.from(f.data, 'base64')); rec.frames.push({ file, t });
  });
  async function shot(name, action) {
    if (probeOnly) { await action(); return; }
    const dir = path.join(OUT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    rec = { dir, frames: [] }; const t0 = Date.now();
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
    const extra = await action(); await sleep(100);
    const r = rec; rec = null; await cdp.send('Page.stopScreencast');
    const span = r.frames.length > 1 ? r.frames.at(-1).t - r.frames[0].t : 0;
    fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(r.frames));
    report.shots[name] = { frames: r.frames.length, spanS: +span.toFixed(2), fps: +(r.frames.length / Math.max(span, 1e-3)).toFixed(1), wallMs: Date.now() - t0, ...(extra ?? {}) };
    log('shot', name, JSON.stringify(report.shots[name]));
  }
  const E = (fn, arg) => page.evaluate(fn, arg);
  const idle = () => page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 240000 });
  const closeTrace = () => E(() => { const d = document.getElementById('debugLayer'); if (d && !d.hidden) document.getElementById('debugClose')?.click(); });
  const setOrbit = o => E(o => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw, pitch: o.pitch, dist: o.dist }, 0), o);
  const glide = (o, ms, linear = false) => E(({ o, ms, linear }) => new Promise(res => {
    const v = window.__reboot.view, a = v.orbit, from = { x: a.target.x, z: a.target.z, yaw: a.yaw, pitch: a.pitch, dist: a.dist };
    const t0 = performance.now();
    const f = () => {
      const k = Math.min(1, (performance.now() - t0) / ms), e = linear ? k : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const L = key => from[key] + ((o[key] ?? from[key]) - from[key]) * e;
      v.setOrbit({ target: { x: L('x'), z: L('z') }, yaw: L('yaw'), pitch: L('pitch'), dist: L('dist') }, 0);
      if (k < 1) requestAnimationFrame(f); else res();
    };
    f();
  }), { o, ms, linear });
  const deck = on => E(on => { const w = window.__reboot.view.wind; if (w?.deck) w.deck.visible = on; }, on);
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
  await E(() => { window.__reboot.setVizMode('painterly'); const a = document.getElementById('atmoBtn'); if (a?.getAttribute('aria-pressed') !== 'true') a?.click(); });
  await sleep(1500);
  await E(() => {
    const st = document.createElement('style'); st.id = 'hero-cinema';
    st.textContent = 'body *{visibility:hidden!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;z-index:2147483000!important;visibility:visible!important} #stage canvas{visibility:visible!important}';
    document.head.appendChild(st); window.dispatchEvent(new Event('resize'));
  });
  await sleep(1200);
  report.look = await E(() => ({ viz: window.__reboot.vizMode(), atmosphere: document.getElementById('atmoBtn')?.getAttribute('aria-pressed') === 'true' }));

  // 1. The quiet island under the clouds: slow oblique descent over the empty world
  await E(() => window.__reboot.setView('city', true)); await sleep(900);
  await setOrbit({ x: C, z: C + 300, yaw: -52 * DEG, pitch: -43 * DEG, dist: 9400 }); await sleep(2500);
  await shot('opening', () => glide({ x: C, z: C, yaw: -14 * DEG, pitch: -60 * DEG, dist: 7900 }, 4400));

  // 2. Manhattan founded and growing (close-up below the 500 m cloud deck: the deck display layer is hidden for this shot)
  const M = await E(() => { const R = window.__reboot; let best = null; for (const c of R.validCells('manhattan')) { const s = (c.land ?? 0) * 200 - Math.hypot(c.x - 2304, c.z - 2304) * 0.4; if (!best || s > best.s) best = { ...c, s }; } return best; });
  await found('manhattan', M); report.origins = [{ dna: 'manhattan', gx: M.gx, gy: M.gy }];
  await deck(false); await setOrbit({ x: M.x, z: M.z, yaw: 20 * DEG, pitch: -50 * DEG, dist: 1150 }); await sleep(1500);
  await shot('man-grow', async () => {
    const cam = glide({ yaw: 34 * DEG, dist: 980 }, 5000, true);
    for (let i = 0; i < 3; i++) { await E(a => { window.__reboot.S.macro.anchor = a; }, { x: M.x, z: M.z }); await E(() => window.__reboot.wave()); await idle(); await closeTrace(); }
    await cam;
  });
  await deck(true);

  // 3. Four more cities, then Convert All to City (DNA) fills the island under a slow orbit
  for (const dna of ['venice', 'kyoto', 'paris', 'santorini']) { const c = await spreadCell(dna); if (!c) { log('no cell for', dna); continue; } await found(dna, c); report.origins.push({ dna, gx: c.gx, gy: c.gy }); }
  const islandCam = { x: C, z: C, yaw: -35 * DEG, pitch: -52 * DEG, dist: 7400 };
  await setOrbit(islandCam); await sleep(2000);
  await shot('island', async () => {
    const t0 = Date.now(); let last = -1, spinOn = true; const samples = [await counts()];
    const spin = (async () => { while (spinOn) { const k = Math.min(1, (Date.now() - t0) / 60000); await E(({ k, o }) => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw + k * 0.45, pitch: o.pitch, dist: o.dist - k * 500 }, 0), { k, o: islandCam }).catch(() => {}); await sleep(60); } })();
    while (Date.now() - t0 < 180000) {
      await E(() => document.getElementById('fillIslandBtn').click());
      await page.waitForFunction(() => /^Island converted/.test(document.getElementById('status')?.textContent ?? ''), null, { timeout: 200000 }).catch(() => {});
      await E(() => { document.getElementById('status').textContent = ''; }); await idle(); await closeTrace();
      const s = await counts(); samples.push(s); log('fill', JSON.stringify(s));
      if (!s.f || s.b === last) break; last = s.b;
    }
    await sleep(1500); spinOn = false; await spin;
    return { samples };
  });
  report.island = await E(() => { const S = window.__reboot.S, by = {}; for (const b of S.blocks) by[b.dna ?? '?'] = (by[b.dna ?? '?'] ?? 0) + 1; return { blocks: S.blocks.length, by }; });

  // 4. The finished multi-city island: a slow sweep (first shot of the loop and the poster)
  const worldCam = { x: C, z: C, yaw: 0.25, pitch: -48 * DEG, dist: 6900 };
  await setOrbit(worldCam); await sleep(2500);
  await shot('world', () => glide({ yaw: -0.2, pitch: -44 * DEG, dist: 6300 }, 9000, true));

  // 5. City View close-ups: the Manhattan skyline, then Venice canals
  const T = await E(() => {
    const { S } = window.__reboot; const of = d => S.blocks.filter(b => b.dna === d && b.stats?.buildings);
    const dense = (d, r) => of(d).map(b => ({ x: b.cx, z: b.cz, n: S.blocks.filter(q => q.dna === d && Math.hypot(q.cx - b.cx, q.cz - b.cz) < r).length })).sort((a, b) => b.n - a.n)[0];
    return { man: dense('manhattan', 300), ven: dense('venice', 240) };
  });
  report.cityTargets = T;
  await deck(false);
  await setOrbit({ x: T.man.x, z: T.man.z, yaw: 0.6, pitch: -22 * DEG, dist: 820 }); await sleep(2000);
  await shot('city-manhattan', () => glide({ yaw: 1.15, pitch: -31 * DEG, dist: 640 }, 5200));
  await setOrbit({ x: T.ven.x, z: T.ven.z, yaw: -0.9, pitch: -38 * DEG, dist: 720 }); await sleep(2000);
  await shot('city-venice', () => glide({ yaw: -0.35, pitch: -27 * DEG, dist: 520 }, 5200));
  await deck(true);

  // 6. Depth-fighting probe at the hero poses (end pose of each built shot), clock frozen
  const flicker = label => E(label => {
    const v = window.__reboot.view; const t = v.now(); v.now = () => t; v.frame(performance.now(), () => false);
    const gl = v.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(w * h * 4);
    const grab = () => { v.camera.updateMatrixWorld(); v.renderer.render(v.scene, v.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.slice(); };
    const base = grab(); const again = grab(); let still = 0; // baseline: the same frame rendered twice (time-varying noise)
    for (let i = 0; i < base.length; i += 4) if (Math.max(Math.abs(base[i] - again[i]), Math.abs(base[i + 1] - again[i + 1]), Math.abs(base[i + 2] - again[i + 2])) > 40) still++;
    const mask = new Uint8Array(w * h);
    const p0 = v.camera.position.clone(); const f = v.camera.getWorldDirection(p0.clone()); let worst = 0, sum = 0;
    for (let k = 1; k <= 4; k++) { v.camera.position.copy(p0).addScaledVector(f, k * 0.001); const B = grab(); let n = 0;
      for (let i = 0; i < base.length; i += 4) if (Math.max(Math.abs(base[i] - B[i]), Math.abs(base[i + 1] - B[i + 1]), Math.abs(base[i + 2] - B[i + 2])) > 40) { n++; mask[i >> 2] = 1; }
      sum += n; worst = Math.max(worst, n); }
    v.camera.position.copy(p0); v.camera.updateMatrixWorld(); delete v.now;
    let png = null;
    if (window.__heroMask) { // base frame (flipped from GL rows), flicker pixels painted magenta and dilated for visibility
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const img = x.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const s = ((h - 1 - y) * w + q) * 4, d = (y * w + q) * 4; img.data[d] = base[s] * .5; img.data[d + 1] = base[s + 1] * .5; img.data[d + 2] = base[s + 2] * .5; img.data[d + 3] = 255; }
      x.putImageData(img, 0, 0); x.fillStyle = '#ff00ff';
      for (let i = 0; i < mask.length; i++) if (mask[i]) x.fillRect(i % w - 2, h - 1 - Math.floor(i / w) - 2, 5, 5);
      png = c.toDataURL('image/png');
    }
    return { label, frame: [w, h], near: +v.camera.near.toFixed(3), stillPx: still, flickerPxMean: sum / 4, flickerPxWorst: worst, share: +(worst / (w * h)).toFixed(6), png };
  }, label);
  await E(on => { window.__heroMask = on; window.__reboot.setTimeScale(0); }, probeOnly);
  await setOrbit({ ...worldCam, yaw: -0.2, pitch: -44 * DEG, dist: 6300 }); await sleep(1500); report.flicker.world = await flicker('hero world 6300 m');
  await deck(false);
  await setOrbit({ x: T.man.x, z: T.man.z, yaw: 1.15, pitch: -31 * DEG, dist: 640 }); await sleep(1500); report.flicker.manhattan = await flicker('hero Manhattan 640 m');
  await setOrbit({ x: T.ven.x, z: T.ven.z, yaw: -0.35, pitch: -27 * DEG, dist: 520 }); await sleep(1500); report.flicker.venice = await flicker('hero Venice 520 m');
  await E(() => window.__reboot.setTimeScale(1));
  for (const [k, r] of Object.entries(report.flicker)) { if (r.png) fs.writeFileSync(path.join(WORK, `probe-${k}.png`), Buffer.from(r.png.split(',')[1], 'base64')); delete r.png; }
  report.pageErrors = errors;
  fs.writeFileSync(path.join(WORK, probeOnly ? 'probe.json' : 'capture.json'), JSON.stringify(report, null, 2));
  log('flicker', JSON.stringify(report.flicker)); log('errors', errors.length);
} finally {
  await browser?.close().catch(() => {});
  if (server.pid) { try { execSync(`taskkill /pid ${server.pid} /T /F`, { stdio: 'ignore' }); } catch { server.kill(); } }
  log('vite stopped');
}
