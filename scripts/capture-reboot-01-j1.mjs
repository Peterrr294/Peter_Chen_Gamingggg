// REBOOT-01-J1 (Round 9): expanded 3-city crossover world + bridge-walkable Explore proof in Chrome.
// Founds three DNAs by card drag + double-click, grows a few Grow Waves, then walks (W key) across a built bridge deck
// over water and records pose.y vs ground. Writes only experiments/reboot-01/evidence/browser-j1-showcase.json and two
// screenshots; it never rewrites browser-world-*.json (the replay hashes stay untouched).
// Usage: node scripts/capture-reboot-01-j1.mjs [port=4487] [seed=6202]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';

const port = Number(process.argv[2] ?? 4487); assert.notEqual(port, 4480); const seed = Number(process.argv[3] ?? 6202);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence';
// Bridges are rare by design (a <= 160 m water run on a major line between two land streets). A Node probe over seed 6202
// placements found Chicago (3,2) + Venice (3,6) + Kyoto (8,4) builds 3 river bridges after 6 waves; Paris + Barcelona +
// Amsterdam placements built none, so that combo is only the fallback (auto cells).
const COMBOS = [{ dnas: ['chicago', 'venice', 'kyoto'], cells: { 6202: [[3, 2], [3, 6], [8, 4]] } }, { dnas: ['paris', 'barcelona', 'amsterdam'] }]; const WAVES = 6;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-J1 bridge-walkable Explore + expanded 3-city showcase', testedAt: new Date().toISOString(), port, seed, attempts: [] };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  let done = false;
  for (const { dnas: combo, cells: fixed } of COMBOS) {
    if (done) break;
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(90000);
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
    const run = { combo, cells: [], errors };
    for (const [ci, dna] of combo.entries()) {
      // first city: most-land valid cell near the map centre; later cities: 1000..1500 m from every founded origin
      const want = fixed?.[seed]?.[ci] ?? null;
      const cell = await E(([dna, want]) => { const S = __reboot.S; const V = __reboot.validCells(dna); if (want) return V.find(c => c.gx === want[0] && c.gy === want[1]) ?? null; let best = null;
        for (const c of V) { const ds = S.origins.map(o => Math.hypot(o.x - c.x, o.z - c.z)); if (ds.some(d => d < 1000 || d > 1500)) continue;
          const sc = c.land * 10 - (S.origins.length ? 0 : Math.hypot(c.x - 1536, c.z - 1536) / 50); if (!best || sc > best.sc) best = { ...c, sc }; }
        return best; }, [dna, want]);
      if (!cell) { run.skipped = `no valid ${dna} cell`; break; }
      await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await wait(100);
      const card = page.locator(`.card[data-dna="${dna}"]`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
      await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
      await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
      await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna); await idle(); run.cells.push({ dna, gx: cell.gx, gy: cell.gy });
    }
    if (run.skipped) { report.attempts.push(run); await page.close(); continue; }
    for (let i = 0; i < WAVES; i++) { await page.locator('#wave').click(); await idle(); }
    await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed); await wait(2500);
    const exp = await E(async () => (await __reboot.exportWorld()).data); const node = World.replay(exp).stateHash(); assert.equal(node, exp.hash, 'Node replay hash');
    Object.assign(run, { events: exp.events.length, hash: exp.hash, nodeReplayHash: node, committed: await E(() => __reboot.S.blocks.length) });
    // a built bridge segment whose deck spans water (ground < 0 at its midpoint), reachable on the deck
    const br = await E(() => { const S = __reboot.S, g = __reboot.groundAt; let best = null;
      for (const l of S.bridges) { const L = Math.hypot(l[2] - l[0], l[3] - l[1]); const wet = Math.min(...[0.25, 0.5, 0.75].map(t => g(l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t))); if (wet >= 0 || L < 6) continue;
        const sc = -wet + L * 0.05; if (!best || sc > best.sc) best = { sc, l: l.slice(0, 6), L }; } return { n: S.bridges.length, best }; });
    run.bridges = br.n; if (!br.best) { run.skipped = 'no built bridge over water'; report.attempts.push(run); await page.close(); continue; }
    const origins = await E(() => __reboot.S.origins.map(o => ({ dna: o.dna, x: o.x, z: o.z })));
    // 1) expanded 3-city overview (City view, oblique, centred on the three origins)
    const cx = origins.reduce((s, o) => s + o.x, 0) / 3, cz = origins.reduce((s, o) => s + o.z, 0) / 3;
    const cam1 = { target: { x: Math.round(cx), z: Math.round(cz) }, yaw: 0.35, pitch: -0.9, dist: 3000 };
    await E(c => { __reboot.setView('city', true); __reboot.view.setOrbit(c); }, cam1); await wait(1500);
    await page.screenshot({ path: `${shots}/reboot-01-j1-expanded-3city-mix.png` }); run.shot1 = { file: 'reboot-01-j1-expanded-3city-mix.png', cam: cam1, origins };
    // 2) Explore: start 10 m before the bridge segment on its own line, face along it, hold W and sample the pose
    const [ax, az, bx, bz] = br.best.l; const ux = (bx - ax) / br.best.L, uz = (bz - az) / br.best.L; const yaw = Math.atan2(ux, -uz);
    await E(([x, z]) => __reboot.view.setOrbit({ target: { x, z }, yaw: 0, pitch: -0.6, dist: 200 }), [ax, az]); await wait(300);
    await E(() => __reboot.setView('explore', true)); await page.waitForFunction(() => __reboot.view.mode === 'explore' && __reboot.view.tween == null);
    const start = { x: ax - ux * 10, z: az - uz * 10 };
    await E(([s, yaw]) => { const v = __reboot.view; v.walk.vel[0] = v.walk.vel[1] = 0; v.pose = { ...v.pose, x: s.x, z: s.z, y: __reboot.walkSurfaceAt(s.x, s.z) + 1.7, yaw, pitch: 0.04 }; v.tween = null; v.applyPose(); }, [start, yaw]);
    await page.mouse.click(800, 500); await wait(200);
    const samples = []; await page.keyboard.down('KeyW');
    for (let i = 0; i < 40; i++) { await wait(80); const s = await E(() => { const p = __reboot.view.pose; return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(2), ground: +__reboot.groundAt(p.x, p.z).toFixed(2), onBridge: __reboot.onBridge(p.x, p.z) }; }); samples.push(s); if (Math.hypot(s.x - start.x, s.z - start.z) > br.best.L * 0.5 + 10 && s.ground < 0 && s.y > 4) break; }
    await page.keyboard.up('KeyW'); await wait(400);
    const overWater = samples.filter(s => s.ground < 0); const okWalk = overWater.length > 0 && overWater.every(s => s.onBridge) && overWater.some(s => s.y > 4.0);
    run.walk = { start, yaw: +yaw.toFixed(3), bridge: br.best.l.map(v => +v.toFixed(1)), samples: samples.length, overWater: overWater.length, maxYOverWater: Math.max(...overWater.map(s => s.y)), minYOverWater: Math.min(...overWater.map(s => s.y)), last: samples.at(-1), pass: okWalk };
    // look from the deck toward the waterfront: of 24 headings with water 20..120 m ahead, the one whose 30 deg cone holds the most committed blocks 40..450 m away
    const look = await E(() => { const p = __reboot.view.pose; const B = __reboot.S.blocks; let best = null;
      for (let k = 0; k < 24; k++) { const y = (k / 24) * Math.PI * 2; const fx = Math.sin(y), fz = -Math.cos(y); let n = 0;
        for (const b of B) { const dx = b.cx - p.x, dz = b.cz - p.z, d = Math.hypot(dx, dz); if (d < 40 || d > 450) continue; if ((dx * fx + dz * fz) / d > Math.cos(0.26)) n += 1 - d / 600; }
        let wet = 0; for (let r = 20; r <= 120; r += 10) if (__reboot.groundAt(p.x + fx * r, p.z + fz * r) < 0) wet++; n *= wet >= 4 ? 1 : 0.05; // keep water in the foreground: look along the bank
        if (!best || n > best.n) best = { y, n }; } return best; });
    await E(y => { const v = __reboot.view; v.pose = { ...v.pose, yaw: y, pitch: -0.1 }; v.applyPose(); }, look.y); await wait(1500); run.look = { yaw: +look.y.toFixed(3), score: +look.n.toFixed(2) };
    await page.screenshot({ path: `${shots}/reboot-01-j1-bridge-waterfront-explore.png` }); run.shot2 = { file: 'reboot-01-j1-bridge-waterfront-explore.png', pose: await E(() => { const p = __reboot.view.pose; return { x: +p.x.toFixed(1), y: +p.y.toFixed(2), z: +p.z.toFixed(1), yaw: +p.yaw.toFixed(3), pitch: p.pitch }; }) };
    run.scatter = await E(() => __reboot.scatter());
    run.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { renderer: __reboot.view.rendererName(), error: gl.getError(), lost: gl.isContextLost() }; });
    report.attempts.push(run); assert.deepEqual(errors, [], 'console / page errors'); assert.ok(okWalk, 'bridge walk: pose.y > 4 over water'); done = true; await page.close();
  }
  report.pass = done; writeFileSync(`${EV}/browser-j1-showcase.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, (k, v) => (k === 'samples' ? undefined : v), 1));
  assert.ok(done, 'no combo produced a walkable bridge over water');
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
