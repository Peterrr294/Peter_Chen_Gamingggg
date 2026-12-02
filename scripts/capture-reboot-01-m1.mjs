// REBOOT-01-M1: re-records the Chrome worlds at the 4608 m scale and captures the M1 evidence.
//   seed 6202: all 12 DNA cards dragged + double-click founded through the real UI on one map, then 2 Grow Waves (+8);
//   seed 6203: the I1 Manhattan + Venice pair flow (14 alternating frontier clicks, 6 Grow Waves).
// Each export is replayed in Node (same hash) and written to experiments/reboot-01/evidence/browser-world-<seed>.json.
// Screenshots (seed 6202): the 12-city World View, and two City View flora close-ups.
// Usage: node scripts/capture-reboot-01-m1.mjs [port=4487]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';

const port = Number(process.argv[2] ?? 4487); assert.notEqual(port, 4480);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence';
const ORDER = ['venice', 'santorini', 'amsterdam', 'lisbon', 'manhattan', 'chicago', 'paris', 'barcelona', 'tokyo', 'kyoto', 'fez', 'singapore'];
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-M1 Chrome re-record and showcase', testedAt: new Date().toISOString(), port, runs: [] };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  for (const seed of [6202, 6203]) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(120000);
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
    const run = { seed, loadMs: Date.now() - t0, shots: [] };
    run.perf = await E(() => ({ init: __reboot.S.perf?.init ?? null, camera: { x: Math.round(__reboot.view.orbit.target.x), z: Math.round(__reboot.view.orbit.target.z), dist: __reboot.view.orbit.dist } }));
    const found = async (dna, cell) => {
      await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await wait(100);
      const card = page.locator(`.card[data-dna="${dna}"]`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
      await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
      await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
      await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna); await idle();
    };
    if (seed === 6202) {
      // the Node verifier's rule (scripts/verify-reboot-01-m1.mjs): water-bound DNAs first, nearest other origin closest to 800 m
      run.cities = [];
      for (const dna of ORDER) {
        const cell = await E(dna => { const S = __reboot.S; let best = null; for (const c of __reboot.validCells(dna)) { if (c.gx < 1 || c.gy < 1 || c.gx > 16 || c.gy > 16) continue;
          const d = S.origins.length ? Math.min(...S.origins.map(o => Math.hypot(o.x - c.x, o.z - c.z))) : 0; const sc = -Math.abs(d - 800) + c.land * 40; if (!best || sc > best.sc) best = { ...c, sc }; } return best; }, dna);
        assert.ok(cell, `a valid cell for ${dna}`); await found(dna, cell); run.cities.push({ dna, gx: cell.gx, gy: cell.gy });
      }
      for (let i = 0; i < 2; i++) { await page.locator('#wave').click(); await idle(); }
    } else {
      const pair = await E(() => { const M = __reboot.validCells('manhattan'); const S = __reboot.S; let best = null;
        for (const m of M) { S.origins.push({ dna: 'manhattan', x: m.x, z: m.z }); const V = __reboot.validCells('venice'); S.origins.pop();
          for (const v of V) { const d = Math.hypot(m.x - v.x, m.z - v.z); if (d > 1300) continue; let land = 0; for (let k = 1; k < 20; k++) if (__reboot.groundAt(m.x + ((v.x - m.x) * k) / 20, m.z + ((v.z - m.z) * k) / 20) > 0) land++;
            const sc = land * 2 + (land === 19 ? 60 : 0) + m.land * 10 + v.land * 4 - Math.abs(d - 1100) / 100; if (!best || sc > best.sc) best = { m, v, sc }; } }
        return best; });
      for (const [dna, cell] of [['manhattan', pair.m], ['venice', pair.v]]) await found(dna, cell);
      run.pair = { m: [pair.m.gx, pair.m.gy], v: [pair.v.gx, pair.v.gy] };
      const [a, b] = await E(() => __reboot.S.origins.map(o => ({ x: o.x, z: o.z })));
      await E(([a, b]) => __reboot.view.setOrbit({ target: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2600 }), [a, b]); await wait(200);
      for (let i = 0; i < 14; i++) {
        const t = await E(dna => { const S = __reboot.S; const own = S.origins.find(o => o.dna === dna), other = S.origins.find(o => o.dna !== dna); let best = null;
          for (const f of S.frontier) { const dOwn = Math.hypot(f.cx - own.x, f.cz - own.z), dOther = Math.hypot(f.cx - other.x, f.cz - other.z); if (dOwn > dOther + 150) continue; const sc = dOther + 0.35 * Math.abs((f.cx - own.x) * (other.z - own.z) - (f.cz - own.z) * (other.x - own.x)) / Math.hypot(other.x - own.x, other.z - own.z); if (!best || sc < best.sc) best = { x: f.cx, z: f.cz, sc }; }
          return best; }, i % 2 ? 'venice' : 'manhattan');
        if (!t) break; const s = await E(([x, z]) => __reboot.worldToScreen(x, z), [t.x, t.z]); if (s.x < 330 || s.x > 1590 || s.y < 10 || s.y > 990) continue; await page.mouse.click(s.x, s.y); await idle();
      }
      for (let i = 0; i < 6; i++) { await page.locator('#wave').click(); await idle(); }
    }
    const exp = await E(async () => (await __reboot.exportWorld()).data);
    const node = World.replay(exp).stateHash(); assert.equal(node, exp.hash, `seed ${seed}: Node replay hash`);
    writeFileSync(`${EV}/browser-world-${seed}.json`, JSON.stringify(exp));
    Object.assign(run, { events: exp.events.length, hash: exp.hash, nodeReplayHash: node, origins: await E(() => __reboot.S.origins.length), committed: await E(() => __reboot.S.blocks.length) });
    if (seed === 6202) {
      await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed); await wait(2500);
      run.scatter = await E(() => __reboot.scatter());
      // 1) the whole 4608 m world with all 12 cities, World View default framing
      await E(() => { __reboot.setView('world', true); __reboot.view.setOrbit({ target: { x: 2304, z: 2304 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 6400 }); }); await wait(1800);
      await page.screenshot({ path: `${shots}/reboot-01-m1-12-city-world-after.png` }); run.shots.push({ file: 'reboot-01-m1-12-city-world-after.png', cam: 'world centre (2304, 2304), dist 6400, top-down' });
      // 2, 3) City View flora close-ups: in the Node replay of this exact world, the 30 m window holding the most trees of the
      // city's own landscape style within 500 m of its origin; origin pins hidden so only committed geometry is in frame
      const W = World.replay(exp); const { CITY_REGISTRY } = await import('../experiments/reboot-01/core/cityRegistry.js');
      const flora = async (dna, file) => { const o = W.origins.find(q => q.dna === dna); const style = CITY_REGISTRY[dna].morphology.landscapeStyle;
        const ts = [...W.committed.values()].flatMap(b => b.geo.trees).filter(t => t.style === style && Math.hypot(t.x - o.x, t.z - o.z) < 500);
        let best = null; for (const t of ts) { const n = ts.filter(u => Math.hypot(u.x - t.x, u.z - t.z) < 30); if (!best || n.length > best.n.length) best = { t, n }; }
        assert.ok(best, `trees for ${dna}`); const cx = best.n.reduce((s, u) => s + u.x, 0) / best.n.length, cz = best.n.reduce((s, u) => s + u.z, 0) / best.n.length;
        const cam = { target: { x: +cx.toFixed(1), z: +cz.toFixed(1) }, yaw: -0.6, pitch: -0.62, dist: 62 };
        await E(c => { __reboot.setView('city', true); __reboot.view.markers.visible = false; __reboot.view.setOrbit(c); }, cam); await wait(1800); await page.screenshot({ path: `${shots}/${file}` });
        run.shots.push({ file, dna, style, treesInWindow: best.n.length, cam }); };
      await flora('fez', 'reboot-01-m1-flora-fez-palms-after.png');
      await flora('amsterdam', 'reboot-01-m1-flora-amsterdam-willows-after.png');
      run.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { renderer: __reboot.view.rendererName(), error: gl.getError(), lost: gl.isContextLost() }; });
    }
    run.errors = errors; assert.deepEqual(errors, []); report.runs.push(run); await page.close();
  }
  writeFileSync(`${EV}/browser-m1-showcase.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
