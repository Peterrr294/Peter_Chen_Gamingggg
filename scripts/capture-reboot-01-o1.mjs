// REBOOT-01-O1: intersection-only avenue crosswalks, lush wilderness and multi-species trees, Chrome proof.
//   seed 6202: Manhattan, then Kyoto, founded through the real UI (drag card + double-click) on valid cells near the map
//   centre. Both discovery reveals uncover the surrounding wild forest.
// Screenshots: (1) City View over a Manhattan avenue at the forest edge, (2) low City View from a wild forest edge
// looking into Kyoto's ornamental courtyard trees.
// Usage: node scripts/capture-reboot-01-o1.mjs [port=4492]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const port = Number(process.argv[2] ?? 4492); assert.notEqual(port, 4480);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; const seed = 6202;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-O1 intersection-only crosswalks + lush wilderness + multi-species trees', testedAt: new Date().toISOString(), port, seed, cities: [], shots: [] };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(180000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
  report.scatterInit = await E(() => __reboot.scatter());
  // near: a point to stay close to, or { forest: true } to pick the valid cell >= 1400 m from every founded city with the
  // most wild tree sites (all sites, revealed or not) 200-600 m from its centre
  const found = async (dna, near) => {
    const cell = await E(([d, p]) => { const R = __reboot, s = R.scatterVisible().sites; let best = null;
      for (const c of R.validCells(d)) { if (c.gx < 2 || c.gy < 2 || c.gx > 15 || c.gy > 15) continue; let sc;
        if (p.forest) { if (R.S.origins.some(o => Math.hypot(o.x - c.x, o.z - c.z) < 1400)) continue; sc = 0;
          for (let b = 0; b < s.length; b += 10) { const k = s[b + 3]; if (k !== 3 && k < 5 || k > 7) continue; const dd = Math.hypot(s[b] - c.x, s[b + 2] - c.z); if (dd > 200 && dd < 600) sc++; } }
        else sc = c.land * 40 - Math.hypot(c.x - p.x, c.z - p.z) / 20;
        if (!best || sc > best.sc) best = { ...c, sc }; } return best; }, [dna, near]);
    assert.ok(cell, `a valid ${dna} cell`);
    const before = await E(() => __reboot.S.blocks.length);
    await E(() => __reboot.setView('world', true)); await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await wait(150);
    const card = page.locator(`.card[data-dna="${dna}"]`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
    await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
    await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
    await page.waitForFunction(([id, n]) => __reboot.S.origins.some(o => o.dna === id) && __reboot.S.blocks.length > n, [dna, before]); await idle();
    await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed); await wait(1200);
    report.cities.push({ dna, gx: cell.gx, gy: cell.gy, x: cell.x, z: cell.z, score: cell.sc, blocks: (await E(() => __reboot.S.blocks.length)) - before }); return cell;
  };
  const man = await found('manhattan', { x: 2304, z: 2304 });
  const kyo = await found('kyoto', { forest: true }); // >= 1400 m from Manhattan, so its influence does not blend Kyoto into towers
  report.scatterVisible = await E(() => __reboot.scatter());
  const yawTo = (dx, dz) => +Math.atan2(dx, -dz).toFixed(3);
  await E(() => { __reboot.view.markers.visible = false; __reboot.view.overlay.visible = false; });
  // 1) Manhattan avenue window: the avenue line (class 1, dominant DNA manhattan) whose midpoint has the most visible wild
  //    trees 40-160 m away, i.e. an avenue running along the forest edge; the frame looks along the avenue
  const av = await E(() => { const R = __reboot, { sites, idx } = R.scatterVisible(); const trees = idx.filter(i => [3, 5, 6, 7].includes(sites[i * 10 + 3])).map(i => [sites[i * 10], sites[i * 10 + 2]]);
    let best = null; for (const l of R.S.roadLines) { if (l[4] !== 1 || l[7] !== 'manhattan') continue; const x = (l[0] + l[2]) / 2, z = (l[1] + l[3]) / 2; let n = 0, fx = 0, fz = 0;
      for (const [tx, tz] of trees) { const d = Math.hypot(tx - x, tz - z); if (d > 30 && d < 120) { n++; fx += tx; fz += tz; } }
      if (!best || n > best.n) best = { x, z, n, dir: [l[2] - l[0], l[3] - l[1]], forest: n ? [fx / n, fz / n] : [x, z] }; }
    return best; });
  assert.ok(av && av.n > 20, 'a Manhattan avenue beside the forest'); report.avenue = av;
  await E(() => __reboot.setView('city', true)); await wait(300);
  const ax = av.forest[0] - av.x, az = av.forest[1] - av.z, al = Math.hypot(ax, az) || 1; // shift the target a little toward the forest
  const cam1 = { target: { x: av.x + ax / al * 35, z: av.z + az / al * 35 }, yaw: yawTo(av.dir[0], av.dir[1]) + 0.35, pitch: -0.85, dist: 210 };
  await E(c => __reboot.view.setOrbit(c, 0), cam1); await wait(2500);
  await page.screenshot({ path: `${shots}/reboot-01-o1-real-crosswalks-manhattan.png` }); report.shots.push({ file: 'reboot-01-o1-real-crosswalks-manhattan.png', view: 'city', cam: cam1 });
  // 2) Kyoto fringe: for each Kyoto block (nearest origin Kyoto, <= 300 m from it) take the outward direction u from the
  //    Kyoto origin and count the visible wild trees 40-170 m beyond the block inside a +-40 deg sector around u (>= 3
  //    species). The camera stands in that forest and looks back along -u, low, across the forest edge into the courtyards.
  const kf = await E(k => { const R = __reboot, { sites, idx } = R.scatterVisible(); const trees = idx.filter(i => [3, 5, 6, 7].includes(sites[i * 10 + 3])).map(i => [sites[i * 10], sites[i * 10 + 2], sites[i * 10 + 3]]);
    const near = (x, z) => R.S.origins.reduce((a, o) => (Math.hypot(o.x - x, o.z - z) < Math.hypot(a.x - x, a.z - z) ? o : a));
    let best = null; for (const b of R.S.blocks) { const d0 = Math.hypot(b.cx - k.x, b.cz - k.z); if (d0 > 300 || d0 < 60 || near(b.cx, b.cz).dna !== 'kyoto') continue; const u = [(b.cx - k.x) / d0, (b.cz - k.z) / d0];
      const sp = new Set(); let n = 0;
      for (const [tx, tz, kind] of trees) { const dx = tx - b.cx, dz = tz - b.cz, d = Math.hypot(dx, dz); if (d < 40 || d > 170 || (dx * u[0] + dz * u[1]) / d < Math.cos(0.7)) continue; n++; sp.add(kind); }
      const sc = n * sp.size; if (sp.size >= 3 && (!best || sc > best.sc)) best = { sc, x: b.cx, z: b.cz, n, species: [...sp], u }; }
    return best; }, kyo);
  assert.ok(kf, 'a Kyoto block at the forest edge'); report.kyotoFringe = kf;
  const cam2 = { target: { x: kf.x + kf.u[0] * 30, z: kf.z + kf.u[1] * 30 }, yaw: yawTo(-kf.u[0], -kf.u[1]), pitch: -0.4, dist: 120 };
  await E(c => __reboot.view.setOrbit(c, 0), cam2); await wait(2500);
  await page.screenshot({ path: `${shots}/reboot-01-o1-lush-wilderness-and-trees.png` }); report.shots.push({ file: 'reboot-01-o1-lush-wilderness-and-trees.png', view: 'city', cam: cam2 });
  report.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { error: gl.getError(), lost: gl.isContextLost() }; });
  report.fps = await E(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); }; requestAnimationFrame(f); }));
  report.errors = errors; writeFileSync(`${EV}/browser-o1-showcase.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
  assert.deepEqual(errors, []); assert.equal(report.gl.error, 0);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
