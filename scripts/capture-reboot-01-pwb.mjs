// REBOOT-01-PWB: Shader & Visual Debug Lab + Performance HUD, vector-field wind particles, Agent Vision and time control.
// Headless Edge on a temporary Vite port (never 4480), seed 6202, 1680 x 1000. Checks:
//   defaults (Painterly, 1x, Atmosphere on with 1200-1800 sprites, Agent Vision off); Venice founded by card drag and grown;
//   Pause freezes the sim clock and agents, Step adds exactly one 1/60 s frame, 0.25x / 4x scale the clock;
//   every viz mode compiles and repaints the frame; Painterly after a full mode cycle stays within the Painterly re-render noise floor;
//   World hash unchanged by every lab control and equal to a Node replay of the exported events; 0 page / console / WebGL errors.
// Screenshots: reboot-01-pwb-viz-slope-after.png (island, Slope & Cliffs) and reboot-01-pwb-agents-vision-after.png (Venice, Agent Vision, 0.25x).
// Usage: node scripts/capture-reboot-01-pwb.mjs [port=4541]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';

const port = Number(process.argv[2] ?? 4541); assert.notEqual(port, 4480);
const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; const SEED = 6202; const DEG = Math.PI / 180;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; const out = { task: 'REBOOT-01-PWB lab', testedAt: new Date().toISOString(), port, seed: SEED, checks: [] }; let browser;
const check = (id, pass, detail = null) => { out.checks.push({ id, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id}${detail != null ? ' ' + JSON.stringify(detail).slice(0, 300) : ''}`); };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } }); page.setDefaultTimeout(180000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${SEED}`);
  await E(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(s => __reboot?.S?.ready && __reboot.S.seed === s, SEED); await wait(2600);

  // 1. defaults
  const d0 = await E(() => ({ viz: __reboot.vizMode(), tc: __reboot.timeControl(), wind: __reboot.wind(), vision: __reboot.agentVision(), select: document.getElementById('vizMode').value }));
  check('defaults', d0.viz === 'painterly' && d0.select === 'painterly' && !d0.tc.paused && d0.tc.scale === 1 && d0.wind.on && d0.wind.particles >= 1200 && d0.wind.particles <= 1800 && !d0.vision.on, { viz: d0.viz, tc: d0.tc, particles: d0.wind.particles, kinds: d0.wind.kinds });

  // 2. found Venice by dragging its card, then grow five waves
  const cell = await E(() => { let best = null; for (const c of __reboot.validCells('venice')) { const sc = c.land * 40 - Math.hypot(c.x - 2304, c.z - 2304) / 20; if (!best || sc > best.sc) best = { ...c, sc }; } return best; });
  assert.ok(cell, 'a valid Venice cell exists');
  await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }, 0), cell); await wait(200);
  const card = page.locator('.card[data-dna="venice"] .card-front'); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
  await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 16 });
  await page.waitForFunction(() => __reboot.S.ghosts.get('venice')?.ok); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
  await page.waitForFunction(() => __reboot.S.origins.some(o => o.dna === 'venice') && __reboot.S.blocks.length > 0); await page.waitForFunction(() => __reboot.idle());
  for (let i = 0; i < 5; i++) { await E(() => __reboot.wave()); await page.waitForFunction(() => __reboot.idle()); }
  await page.waitForFunction(() => (__reboot.agents()?.total ?? 0) >= 40, null, { timeout: 60000 });
  const hash0 = await E(() => __reboot.S.hash); out.world = await E(() => ({ origins: __reboot.S.origins.map(o => o.dna), blocks: __reboot.S.blocks.length, hash: __reboot.S.hash }));

  // 3. time control
  const agentSnap = () => E(() => __reboot.agentSystem().agents.slice(0, 12).map(a => [a.id, +a.x.toFixed(4), +a.z.toFixed(4)]));
  await E(() => __reboot.setTimeScale(0)); await wait(120); const p0 = await E(() => __reboot.timeControl().simTime); const a0 = await agentSnap(); await wait(600);
  const p1 = await E(() => __reboot.timeControl().simTime); const a1 = await agentSnap();
  check('pause freezes sim clock and agents', p0 === p1 && JSON.stringify(a0) === JSON.stringify(a1), { p0, p1 });
  await E(() => __reboot.stepSim(1)); await wait(200); const p2 = await E(() => __reboot.timeControl()); const a2 = await agentSnap();
  check('step advances exactly one 1/60 s frame', p2.paused && Math.abs(p2.simTime - p1 - 1 / 60) < 1e-3 && JSON.stringify(a2) !== JSON.stringify(a1), { before: p1, after: p2.simTime });
  const rate = async s => { await E(v => __reboot.setTimeScale(v), s); await wait(150); const w0 = Date.now(), s0 = await E(() => __reboot.timeControl().simTime); await wait(1500); const s1 = await E(() => __reboot.timeControl().simTime); return +((s1 - s0) / ((Date.now() - w0) / 1000)).toFixed(3); };
  const r025 = await rate(0.25), r1 = await rate(1), r4 = await rate(4);
  check('time scale 0.25x / 1x / 4x', r025 > 0.15 && r025 < 0.33 && r1 > 0.7 && r1 < 1.1 && r4 > 2.4 && r4 < 4.4, { r025, r1, r4 });
  const auto = await E(async () => { __reboot.setTimeScale(0); __reboot.setAuto(true); const n0 = __reboot.S.blocks.length; await new Promise(r => setTimeout(r, 1200)); const n1 = __reboot.S.blocks.length; __reboot.setAuto(false); __reboot.setTimeScale(1); return { n0, n1 }; });
  check('Auto-Grow waits while paused', auto.n0 === auto.n1, auto);
  await page.waitForFunction(() => __reboot.idle());

  // 4. viz modes, checked inside ONE synchronous evaluate (paused sim, renderer clock frozen for the call; no animation
  // frame, timer or worker message in between). Plain Painterly -> Painterly re-renders of the founded city are not
  // bit-stable on this GPU (<= 3/255 on a few dozen pixels, with the viz uniforms untouched), so "lossless" is measured
  // against that noise floor: after the full mode cycle Painterly must differ from the first Painterly frame by no more than
  // 3/255 on < 200 px (< 0.02 % of the frame), while every analytic mode must repaint a large share of the frame.
  await E(() => __reboot.view.setOrbit({ target: { x: 2304, z: 2304 }, yaw: 0.4, pitch: -50 * Math.PI / 180, dist: 5200 }, 0)); await E(() => __reboot.setTimeScale(0)); await page.mouse.move(5, 5); await wait(600);
  const cyc = await E(() => { const v = __reboot.view; const t = v.now(); v.now = () => t; v.frame(performance.now(), () => false);
    const gl = v.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; const px = new Uint8Array(w * h * 4);
    const grab = () => { v.renderer.render(v.scene, v.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.slice(); };
    const diff = (A, B) => { let n = 0, maxd = 0; for (let i = 0; i < A.length; i += 4) { const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])); if (d) { n++; if (d > maxd) maxd = d; } } return { px: n, maxDelta: maxd, share: +(n / (w * h)).toFixed(6) }; };
    __reboot.setVizMode('painterly'); const base = grab(); const noise = [1, 2, 3].map(() => diff(base, grab())); const out = { frame: [w, h], noise, modes: {} };
    for (const m of ['slope', 'hypsometric', 'normals', 'wireframe', 'dna', 'painterly']) { __reboot.setVizMode(m); const F = grab(); out.modes[m] = { ...diff(base, F), uViz: v.mats.terrain.uniforms.uVizMode.value, wire: v.mats.terrain.wireframe && v.mats.building.wireframe, dnaN: v.mats.terrain.uniforms.uDnaN.value, legend: !document.getElementById('vizLegend').hidden, gl: gl.getError() }; }
    delete v.now; return out; });
  const modes = cyc.modes; out.vizCycle = cyc;
  check('Painterly re-render noise floor (no mode change)', cyc.noise.every(d => d.maxDelta <= 3 && d.px < 200), cyc.noise);
  check('every analytic viz mode repaints the frame; no GL error', ['slope', 'hypsometric', 'normals', 'dna'].every(m => modes[m].share > 0.3) && modes.wireframe.share > 0.02 && Object.values(modes).every(m => m.gl === 0), Object.fromEntries(Object.entries(modes).map(([k, m]) => [k, m.share])));
  check('Painterly after a full mode cycle is within the re-render noise floor', modes.painterly.maxDelta <= 3 && modes.painterly.px < 200, modes.painterly);
  check('wireframe flag only in Wireframe; DNA field uploaded', modes.wireframe.wire && !modes.slope.wire && !modes.painterly.wire && modes.dna.dnaN === 1, { dnaN: modes.dna.dnaN });
  await E(() => { __reboot.setAgentVision(true); __reboot.setAtmosphere(false); __reboot.setAtmosphere(true); __reboot.setTimeScale(4); __reboot.setTimeScale(1); });
  const ex = await E(() => __reboot.exportWorld()); const w = World.replay(ex.data); const hash1 = await E(() => __reboot.S.hash);
  check('World hash unchanged by every lab control and equal to Node replay', hash0 === hash1 && ex.data.hash === hash0 && w.stateHash() === hash0, { hash0, hash1, exported: ex.data.hash });
  await E(() => __reboot.setAgentVision(false));

  // 5. Screenshot 1: island, Slope & Cliffs, 1x, Atmosphere on
  const peak = await E(() => { const T = __reboot.S.T; let k = 0; for (let i = 1; i < T.height.length; i++) if (T.height[i] > T.height[k]) k = i; return { x: (k % T.n) * T.step, z: Math.floor(k / T.n) * T.step, h: T.height[k] }; });
  const tgt = { x: 2304 + (peak.x - 2304) * 0.45, z: 2304 + (peak.z - 2304) * 0.45 + 500 };
  await E(([o, p]) => { __reboot.setVizMode('slope'); __reboot.setTimeScale(1); __reboot.view.setOrbit({ target: o, yaw: 0, pitch: -46 * Math.PI / 180, dist: 4300 }, 0); }, [tgt]); await wait(2500);
  const s1 = { file: 'reboot-01-pwb-viz-slope-after.png', viz: 'slope', camera: { target: tgt, yaw: 0, pitchDeg: -46, dist: 4300 }, peak, perf: await E(() => __reboot.perf()), wind: await E(() => __reboot.wind()) };
  await page.screenshot({ path: `${SHOTS}/${s1.file}` }); out.shots = [s1];

  // 6. Screenshot 2: Venice close-up, Painterly, Agent Vision on, 0.25x, Atmosphere on
  const ven = await E(() => { const o = __reboot.S.origins.find(c => c.dna === 'venice'); const A = __reboot.agentSystem().agents; let best = null;
    for (const a of A) { let n = 0; for (const b of A) if (Math.hypot(a.x - b.x, a.z - b.z) < 120) n++; if (!best || n > best.n) best = { x: a.x, z: a.z, n }; } return { origin: { x: o.x, z: o.z }, busiest: best }; });
  await E(c => { __reboot.setVizMode('painterly'); __reboot.setView('city', true); __reboot.setAgentVision(true); __reboot.setTimeScale(0.25); __reboot.view.setOrbit({ target: c, yaw: 0.35, pitch: -52 * Math.PI / 180, dist: 270 }, 0); }, ven.busiest);
  await page.waitForFunction(() => __reboot.agentVision().drawn >= 15, null, { timeout: 30000 }); await wait(2000);
  const s2 = { file: 'reboot-01-pwb-agents-vision-after.png', viz: 'painterly', dna: 'venice', timeScale: 0.25, camera: { target: ven.busiest, yaw: 0.35, pitchDeg: -52, dist: 270 }, vision: await E(() => __reboot.agentVision()), agents: await E(() => { const s = __reboot.agents(); return { total: s.total, states: s.states, yieldingNow: s.yieldingNow }; }), perf: await E(() => __reboot.perf()) };
  await page.screenshot({ path: `${SHOTS}/${s2.file}` }); out.shots.push(s2);
  check('agent vision draws perception helpers', s2.vision.on && s2.vision.drawn >= 15, s2.vision);

  out.layout = await E(() => ({ scrollW: document.documentElement.scrollWidth, innerW: innerWidth, overflowing: [...document.querySelectorAll("header *, #labBar")].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map(e => (e.id || e.className || e.tagName) + ":" + Math.round(e.getBoundingClientRect().right)), labBar: (r => [Math.round(r.left), Math.round(r.right)])(document.getElementById("labBar").getBoundingClientRect()) }));
  out.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { error: gl.getError(), lost: gl.isContextLost(), renderer: __reboot.view.rendererName() }; });
  out.errors = errors; check('0 page / console / WebGL errors', errors.length === 0 && out.gl.error === 0 && !out.gl.lost, errors.slice(0, 5));
  writeFileSync(`${EV}/browser-pwb-lab.json`, JSON.stringify(out, null, 1));
  const failed = out.checks.filter(c => !c.pass); console.log(`${out.checks.length - failed.length}/${out.checks.length} checks passed`); assert.equal(failed.length, 0);
} finally { await browser?.close(); await server.close(); }
