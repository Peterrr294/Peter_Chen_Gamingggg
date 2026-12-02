// REBOOT-01-I1 (Round 8): re-records the Chrome worlds for seeds 6202 / 6203 after the INFLUENCE / PLACEMENT / DEVELOP
// expansion (card drag + double-click founding, frontier clicks, Grow Wave +8), replays each export in Node, and captures
// two seed-6202 showcase screenshots (expanded world overview, low-angle environment detail with a ridge windmill).
// Usage: node scripts/capture-reboot-01-i1.mjs [port=4486]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { scatterSites, SCATTER_STRIDE } from '../experiments/reboot-01/core/mesh.js';
import { wetAt } from '../experiments/reboot-01/core/terrain.js';

const port = Number(process.argv[2] ?? 4486); assert.notEqual(port, 4480);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence';
const CLICKS = 14, WAVES = 6;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-I1 Chrome re-record and showcase', testedAt: new Date().toISOString(), port, runs: [] };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  for (const seed of [6202, 6203]) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(90000);
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
    // same pair rule as the Node verifier / playthrough: same-bank Manhattan + Venice about 1.1 km apart
    const pair = await E(() => { const M = __reboot.validCells('manhattan'); const S = __reboot.S; let best = null;
      for (const m of M) { S.origins.push({ dna: 'manhattan', x: m.x, z: m.z }); const V = __reboot.validCells('venice'); S.origins.pop();
        for (const v of V) { const d = Math.hypot(m.x - v.x, m.z - v.z); if (d > 1300) continue; let land = 0; for (let k = 1; k < 20; k++) if (__reboot.groundAt(m.x + ((v.x - m.x) * k) / 20, m.z + ((v.z - m.z) * k) / 20) > 0) land++;
          const sc = land * 2 + (land === 19 ? 60 : 0) + m.land * 10 + v.land * 4 - Math.abs(d - 1100) / 100; if (!best || sc > best.sc) best = { m, v, sc }; } }
      return best; });
    for (const [dna, cell] of [['manhattan', pair.m], ['venice', pair.v]]) {
      await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await wait(100);
      const b = await page.locator(`.card[data-dna="${dna}"]`).boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
      await page.mouse.move(b.x + b.width / 2, b.y + 60); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
      await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
      await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna); await idle();
    }
    const foundBlocks = await E(() => __reboot.S.blocks.length);
    // frontier clicks alternating sides (the player's guidance rule), then Grow Wave (+8)
    const [a, b] = await E(() => __reboot.S.origins.map(o => ({ x: o.x, z: o.z })));
    await E(([a, b]) => __reboot.view.setOrbit({ target: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2600 }), [a, b]); await wait(200);
    for (let i = 0; i < CLICKS; i++) {
      const t = await E(dna => { const S = __reboot.S; const own = S.origins.find(o => o.dna === dna), other = S.origins.find(o => o.dna !== dna); let best = null;
        for (const f of S.frontier) { const dOwn = Math.hypot(f.cx - own.x, f.cz - own.z), dOther = Math.hypot(f.cx - other.x, f.cz - other.z); if (dOwn > dOther + 150) continue; const sc = dOther + 0.35 * Math.abs((f.cx - own.x) * (other.z - own.z) - (f.cz - own.z) * (other.x - own.x)) / Math.hypot(other.x - own.x, other.z - own.z); if (!best || sc < best.sc) best = { sc, x: f.cx, z: f.cz }; }
        return best; }, i % 2 ? 'venice' : 'manhattan');
      if (!t) break; const s = await E(([x, z]) => __reboot.worldToScreen(x, z), [t.x, t.z]); await page.mouse.click(s.x, s.y); await idle();
    }
    const waveLabel = await page.locator('#wave').textContent();
    for (let i = 0; i < WAVES; i++) { await page.locator('#wave').click(); await idle(); }
    const exp = await E(async () => (await __reboot.exportWorld()).data);
    const node = World.replay(exp).stateHash(); assert.equal(node, exp.hash, `seed ${seed}: Node replay hash`);
    writeFileSync(`${EV}/browser-world-${seed}.json`, JSON.stringify(exp));
    const waveSizes = exp.events.filter(e => e.kind === 'develop' && e.k === 8).map(e => e.blocks.length);
    const run = { seed, pair: { m: [pair.m.gx, pair.m.gy], v: [pair.v.gx, pair.v.gy] }, foundBlocks, events: exp.events.length, waveLabel, waveSizes, hash: exp.hash, nodeReplayHash: node, committed: await E(() => __reboot.S.blocks.length), shots: [] };

    if (seed === 6202) {
      await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed); await wait(2500);
      run.scatter = await E(() => __reboot.scatter());
      // 1) expanded world overview: both territories, shorelines, groves, ridge windmills
      const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
      const cam1 = { target: { x: Math.round(cx), z: Math.round(cz) }, yaw: 0.35, pitch: -0.82, dist: 2300 };
      await E(c => { __reboot.setView('city', true); __reboot.view.setOrbit(c); }, cam1); await wait(1500);
      await page.screenshot({ path: `${shots}/reboot-01-i1-expanded-world.png` }); run.shots.push({ file: 'reboot-01-i1-expanded-world.png', cam: cam1 });
      // 2) low-angle environment detail: a revealed ridge windmill between the city edge and the water. The camera stands
      // on open land behind the windmill (no committed block within 150 m) and looks past it toward the edge and the bank.
      const T = new World(seed).T; const sites = scatterSites(T, seed).sites; const blocks = await E(() => __reboot.S.blocks.map(b => [b.cx, b.cz]));
      const waterDir = (x, z) => { for (let r = 20; r < 600; r += 20) for (let k = 0; k < 32; k++) { const q = (k / 32) * Math.PI * 2; if (wetAt(T, x + Math.cos(q) * r, z + Math.sin(q) * r) < 0) return { r, ux: Math.cos(q), uz: Math.sin(q) }; } return null; };
      let pick = null; for (let i = 0; i < sites.length; i += SCATTER_STRIDE) { if (sites[i + 3] !== 4) continue; const mx = sites[i], mz = sites[i + 2];
        let near = null; for (const [bx, bz] of blocks) { const d = Math.hypot(bx - mx, bz - mz); if (!near || d < near.d) near = { d, bx, bz }; }
        const revealed = await E(([x, z]) => { const S = __reboot.S; const m = 3072 / S.disc.n; return S.disc.a[Math.floor(z / m) * S.disc.n + Math.floor(x / m)] === 1; }, [mx, mz]);
        if (!revealed || !near || near.d < 100) continue; const wd = waterDir(mx, mz); const sc = near.d + (wd ? wd.r * 0.5 : 600);
        if (!pick || sc < pick.sc) pick = { mx, mz, near, wd, sc }; }
      assert.ok(pick, 'a revealed ridge windmill near the city');
      let fx = (pick.near.bx - pick.mx) / pick.near.d, fz = (pick.near.bz - pick.mz) / pick.near.d; if (pick.wd) { fx += pick.wd.ux * 0.8; fz += pick.wd.uz * 0.8; } const fl = Math.hypot(fx, fz); fx /= fl; fz /= fl;
      let cam2 = null; for (const dist of [300, 260, 220, 180]) { const t = { x: pick.mx + fx * 90, z: pick.mz + fz * 90 }; const pitch = -0.2; const cx = t.x - fx * dist * Math.cos(pitch), cz = t.z - fz * dist * Math.cos(pitch);
        if (blocks.every(([bx, bz]) => Math.hypot(bx - cx, bz - cz) > 150)) { cam2 = { target: { x: Math.round(t.x), z: Math.round(t.z) }, yaw: +Math.atan2(fx, -fz).toFixed(3), pitch, dist }; break; } }
      assert.ok(cam2, 'an open-land camera position behind the windmill');
      await E(c => __reboot.view.setOrbit(c), cam2); await wait(1500);
      await page.screenshot({ path: `${shots}/reboot-01-i1-environment-detail.png` }); run.shots.push({ file: 'reboot-01-i1-environment-detail.png', cam: cam2, windmill: [Math.round(pick.mx), Math.round(pick.mz)], nearestBlockM: Math.round(pick.near.d), waterM: pick.wd?.r ?? null });
      run.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { renderer: __reboot.view.rendererName(), error: gl.getError(), lost: gl.isContextLost() }; });
    }
    run.errors = errors; assert.deepEqual(errors, []); report.runs.push(run); await page.close();
  }
  writeFileSync(`${EV}/browser-i1-showcase.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
