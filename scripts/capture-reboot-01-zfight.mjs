// ZFIGHT-01 browser evidence (headless Edge). Run from the repository root:
//   node scripts/capture-reboot-01-zfight.mjs [tag=after] [port=4543]
// Founds Venice and Paris on seed 6202 (canals, quays, plates, parks, banded street walls), grows waves, then measures depth
// fighting in World, City, Explore and a frozen mid-growth frame. Flicker metric: with the renderer clock frozen, the frame is
// re-rendered with the camera nudged 1..4 mm along its view axis. Real surfaces move far below one pixel, so a pixel that
// changes by > 40/255 is a depth-fighting pixel (two surfaces trading the depth test). Writes evidence/browser-zfight-<tag>.json;
// the "after" run also saves the two screenshots. 0 page / console / WebGL errors required.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const tag = process.argv[2] ?? 'after'; const port = Number(process.argv[3] ?? 4543); assert.notEqual(port, 4480);
const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; const SEED = 6202;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; const out = { task: 'ZFIGHT-01', tag, testedAt: new Date().toISOString(), seed: SEED, checks: [], flicker: {} }; let browser;
const check = (id, pass, detail = null) => { out.checks.push({ id, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id}${detail != null ? ' ' + JSON.stringify(detail).slice(0, 300) : ''}`); };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } }); page.setDefaultTimeout(180000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${SEED}`);
  await E(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(s => __reboot?.S?.ready && __reboot.S.seed === s, SEED); await wait(2600);

  const found = async (dna, nearX, nearZ) => {
    const cell = await E(([d, x, z]) => { let best = null; for (const c of __reboot.validCells(d)) { const sc = c.land * 40 - Math.hypot(c.x - x, c.z - z) / 20; if (!best || sc > best.sc) best = { ...c, sc }; } return best; }, [dna, nearX, nearZ]);
    assert.ok(cell, `a valid ${dna} cell exists`);
    await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }, 0), cell); await wait(200);
    const card = page.locator(`.card[data-dna="${dna}"] .card-front`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
    await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 16 });
    await page.waitForFunction(d => __reboot.S.ghosts.get(d)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
    await page.waitForFunction(d => __reboot.S.origins.some(o => o.dna === d), dna); await page.waitForFunction(() => __reboot.idle());
    return cell;
  };
  const ven = await found('venice', 2304, 2304); const par = await found('paris', ven.x + 1100, ven.z);
  for (let i = 0; i < 4; i++) { await E(() => __reboot.wave()); await page.waitForFunction(() => __reboot.idle()); }
  out.world = await E(() => ({ origins: __reboot.S.origins.map(o => o.dna), blocks: __reboot.S.blocks.length, hash: __reboot.S.hash }));

  // frozen-clock flicker probe; freezeAt: absolute renderer time (null = now)
  const flicker = (label, freezeAt = null) => E(([label, freezeAt]) => {
    const v = __reboot.view; const t = freezeAt ?? v.now(); v.now = () => t; v.frame(performance.now(), () => false);
    const gl = v.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(w * h * 4);
    const grab = () => { v.camera.updateMatrixWorld(); v.renderer.render(v.scene, v.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.slice(); };
    const base = grab(); const p0 = v.camera.position.clone(); const f = v.camera.getWorldDirection(p0.clone()); let worst = 0, sum = 0;
    for (let k = 1; k <= 4; k++) { v.camera.position.copy(p0).addScaledVector(f, k * 0.001); const B = grab(); let n = 0;
      for (let i = 0; i < base.length; i += 4) if (Math.max(Math.abs(base[i] - B[i]), Math.abs(base[i + 1] - B[i + 1]), Math.abs(base[i + 2] - B[i + 2])) > 40) n++;
      sum += n; worst = Math.max(worst, n); }
    v.camera.position.copy(p0); v.camera.updateMatrixWorld(); delete v.now;
    return { label, frame: [w, h], near: +v.camera.near.toFixed(3), far: v.camera.far, camY: +p0.y.toFixed(1), flickerPxMean: sum / 4, flickerPxWorst: worst, share: +(worst / (w * h)).toFixed(6), gl: gl.getError() };
  }, [label, freezeAt]);

  await E(() => __reboot.setTimeScale(0)); await page.mouse.move(5, 5);
  const mid = { x: (ven.x + par.x) / 2, z: (ven.z + par.z) / 2 };
  // World
  await E(c => { __reboot.setView('world', true); __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 7000 }, 0); }, mid); await wait(1500);
  out.flicker.world = await flicker('world 7000 m');
  await E(c => __reboot.view.setOrbit({ target: c, yaw: 0.5, pitch: -35 * Math.PI / 180, dist: 3800 }, 0), mid); await wait(800);
  out.flicker.worldOblique = await flicker('world oblique 3800 m');
  // City
  await E(c => { __reboot.setView('city', true); __reboot.view.setOrbit({ target: c, yaw: 0.6, pitch: -38 * Math.PI / 180, dist: 900 }, 0); }, ven); await wait(1500);
  out.flicker.cityVenice = await flicker('city Venice 900 m');
  await E(c => __reboot.view.setOrbit({ target: c, yaw: -0.4, pitch: -30 * Math.PI / 180, dist: 700 }, 0), par); await wait(1200);
  out.flicker.cityParis = await flicker('city Paris 700 m');
  if (tag === 'after') { const f = `${SHOTS}/reboot-01-zfight-fix-after.png`; await page.screenshot({ path: f }); out.shots = [{ file: 'reboot-01-zfight-fix-after.png', view: 'city', dna: 'paris', camera: { target: par, yawRad: -0.4, pitchDeg: -30, dist: 700 } }]; }
  // Explore
  await E(() => __reboot.setView('explore', true)); await wait(1800);
  out.flicker.explore = await flicker('explore street');
  await E(() => __reboot.setView('city', true)); await wait(600);

  // mid-growth: grow one more wave, frame its newest blocks, freeze the clock at the median birth of the wave's building
  // vertices + 0.6 s, so a large share of the new buildings is caught between the footprint (k = 0) and full height (k = 1)
  await E(() => __reboot.setTimeScale(1)); const n0 = await E(() => __reboot.S.blocks.length); const v0 = await E(() => __reboot.view.pools.building.n);
  await E(() => __reboot.wave()); await page.waitForFunction(() => __reboot.idle());
  const grow = await E(([n0, v0]) => { const B = __reboot.S.blocks.slice(n0); const near = b => B.filter(o => Math.hypot(o.cx - b.cx, o.cz - b.cz) < 260).length; const best = B.reduce((m, b) => (near(b) > near(m) ? b : m)); // the densest cluster of new blocks
    const c = { x: best.cx, z: best.cz };
    const P = __reboot.view.pools.building; const a = P.obj.geometry.getAttribute('aBirth').array; const births = Array.from(a.subarray(v0, P.n)).sort((x, y) => x - y);
    const T = births[Math.floor(births.length / 2)] + 0.6; let mid = 0; for (const b of births) { const k = Math.min(1, Math.max(0, (T - b - 0.3) / 0.9)); if (k > 0 && k < 1) mid++; }
    return { added: B.length, c, vertices: births.length, birthRange: [births[0], births.at(-1)], frozenAt: T, midRiseVertexShare: +(mid / births.length).toFixed(3) }; }, [n0, v0]);
  await E(g => { __reboot.setTimeScale(0); __reboot.view.setOrbit({ target: g.c, yaw: 0.3, pitch: -32 * Math.PI / 180, dist: 420 }, 0); }, grow);
  const T = grow.frozenAt; out.growth = grow; check('the frozen growth frame really is mid-construction (>= 25% of the wave\'s building vertices between k = 0 and 1)', grow.midRiseVertexShare >= 0.25, grow);
  out.flicker.growth = await flicker('mid-growth (frozen)', T);
  out.growth.vsSettled = await E(T => { const v = __reboot.view; const gl = v.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const grab = t => { v.now = () => t; v.frame(performance.now(), () => false); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const A = grab(T), B = grab(T + 3); delete v.now; let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 24) n++; return +(n / (w * h)).toFixed(4); }, T);
  check('the frozen frame differs visibly from the same view fully built (> 1.5% of pixels)', out.growth.vsSettled > 0.015, out.growth.vsSettled);
  if (tag === 'after') { await E(T => { __reboot.view.now = () => T; }, T); await wait(700); await page.screenshot({ path: `${SHOTS}/reboot-01-growth-anim-clean.png` }); await E(() => { delete __reboot.view.now; });
    out.shots.push({ file: 'reboot-01-growth-anim-clean.png', view: 'city', frozenAt: T, midRiseVertexShare: grow.midRiseVertexShare, camera: { target: grow.c, yawRad: 0.3, pitchDeg: -32, dist: 420 } }); }

  for (const [k, f] of Object.entries(out.flicker)) console.log(k.padEnd(13), JSON.stringify(f));
  if (tag === 'after') {
    const nears = out.flicker; check('near plane follows camera height (World >= 100 m, City > 5 m, Explore <= 1 m)', nears.world.near >= 100 && nears.cityVenice.near > 5 && nears.explore.near <= 1, Object.fromEntries(Object.entries(nears).map(([k, f]) => [k, f.near])));
    check('flicker pixels < 0.05% of the frame in every view and mid-growth', Object.values(out.flicker).every(f => f.share < 0.0005), Object.fromEntries(Object.entries(out.flicker).map(([k, f]) => [k, f.flickerPxWorst])));
  }
  out.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { error: gl.getError(), lost: gl.isContextLost(), renderer: __reboot.view.rendererName() }; });
  out.errors = errors; check('0 page / console / WebGL errors', errors.length === 0 && out.gl.error === 0 && !out.gl.lost, errors.slice(0, 5));
  writeFileSync(`${EV}/browser-zfight-${tag}.json`, JSON.stringify(out, null, 1));
  const failed = out.checks.filter(c => !c.pass); console.log(`${out.checks.length - failed.length}/${out.checks.length} checks passed`); assert.equal(failed.length, 0);
} finally { await browser?.close(); await server.close(); }
