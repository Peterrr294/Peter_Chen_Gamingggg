import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { isRoad, C } from '../experiments/reboot-01/core/plan.js';
import { heightAt } from '../experiments/reboot-01/core/terrain.js';
import { auditWorld, borderTarget, showcase } from './verify-reboot-01-h2.mjs';

const shots = 'docs/assets/screenshots/procedural-mini-world';
const server = await createServer({ server: { host: '127.0.0.1', port: 4485, strictPort: true, open: false } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' || m.type() === 'warning' && /webgl|shader|invalid_(operation|value|enum)|context lost/i.test(m.text())) errors.push(m.text());
  });
  const evaluate = (fn, data) => page.evaluate(fn, data);
  const idle = () => page.waitForFunction(() => __reboot.idle());
  await page.goto('http://127.0.0.1:4485/experiments/reboot-01/index.html?seed=6204');
  await page.waitForFunction(() => window.__reboot?.S?.ready);

  for (const [dna, gx, gy] of showcase) {
    const cell = await evaluate(([id, x, y]) => __reboot.validCells(id).find(c => c.gx === x && c.gy === y), [dna, gx, gy]);
    assert.ok(cell, `Founding cell for ${dna}`);
    await evaluate(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell);
    const card = page.locator(`.card[data-dna="${dna}"]`);
    await card.scrollIntoViewIfNeeded();
    const b = await card.boundingBox();
    const target = await evaluate(c => __reboot.worldToScreen(c.x, c.z), cell);
    await page.mouse.move(b.x + b.width / 2, b.y + 60);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 20 });
    await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna);
    await page.mouse.up();
    await page.mouse.dblclick(target.x, target.y);
    await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna);
    await idle();
  }

  await page.locator('#directive').selectOption('corridor');
  for (let i = 0; i < 18; i++) {
    const { origins, frontier } = await evaluate(() => ({
      origins: __reboot.S.origins.slice(0, 2),
      frontier: __reboot.S.frontier.map(({ cx, cz }) => ({ cx, cz })),
    }));
    const { cx, cz } = borderTarget(frontier, origins[i % 2], origins[1 - i % 2]);
    await evaluate(({ x, z }) => { __reboot.S.macro.anchor = { x, z }; }, { x: cx, z: cz });
    await page.locator('#wave').click();
    await idle();
  }
  const data = await evaluate(async () => (await __reboot.exportWorld()).data);
  const world = World.replay(data);
  assert.equal(world.stateHash(), data.hash);
  assert.equal(data.events.filter(e => e.kind === 'develop' && e.directive === 'corridor').length, 18);
  const blocks = [...world.committed.values()];
  const mixed = blocks.flatMap(b => b.geo.parts.filter(p => p.role !== 'crown' && p.parentDnas?.includes('tokyo') && p.parentDnas.includes('kyoto')));
  assert.deepEqual([...new Set(mixed.map(p => p.roofType))].sort(), ['eaved', 'flat']);
  assert.deepEqual([...new Set(mixed.map(p => p.facadeDna))].sort(), ['kyoto', 'tokyo']);
  assert.ok(mixed.some(p => p.roofDna !== p.facadeDna));
  const singaporeTrees = blocks.flatMap(b => b.geo.trees).filter(t => t.style === 'green-corridors' && t.pit).length;
  const lisbon = world.origins.find(o => o.dna === 'lisbon');
  const heights = blocks.filter(b => Math.hypot(b.cx - lisbon.x, b.cz - lisbon.z) < 200).map(b => heightAt(world.T, b.cx, b.cz));
  const lisbonReliefM = Math.max(...heights) - Math.min(...heights);
  assert.ok(lisbonReliefM > 2 && singaporeTrees > 0, `Lisbon relief ${lisbonReliefM}, Singapore corridor trees ${singaporeTrees}`);
  const audit = auditWorld(world);

  await evaluate(() => {
    __reboot.setView('city', true);
    __reboot.view.setOrbit({ target: { x: 1500, z: 1665 }, yaw: 0.10, pitch: -0.96, dist: 2320 });
    document.getElementById('stats').scrollIntoView({ block: 'end' });
  });
  await page.mouse.move(1595, 995);
  await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed);
  assert.equal(await evaluate(() => __reboot.view.pools.building.vertices), audit.buildingVertices);
  await page.screenshot({ path: `${shots}/reboot-01-h2-crossover-tokyo-kyoto.png` });

  const parts = mixed.map(p => ({
    roof: p.roofType, facade: p.facadeDna,
    x: p.p.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) / (p.p.length / 2),
    z: p.p.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0) / (p.p.length / 2),
  }));
  const { nx, nz } = world.plan;
  const cameras = [];
  for (const r of world.builtEdges.values()) {
    if (!isRoad(r.k) || r.k === C.BRIDGE) continue;
    for (const dir of [1, -1]) {
      const a = dir > 0 ? r.a : r.b, b = dir > 0 ? r.b : r.a;
      const dx = nx[b] - nx[a], dz = nz[b] - nz[a], len = Math.hypot(dx, dz);
      for (const t of [0.1, 0.5]) {
        const x = nx[a] + dx * t, z = nz[a] + dz * t;
        const yaw = Math.atan2(dx, -dz);
        const visible = parts.map(p => {
          const u = p.x - x, v = p.z - z, depth = (u * dx + v * dz) / len, side = (u * -dz + v * dx) / len;
          return { ...p, depth, side };
        }).filter(p => p.depth > 6 && p.depth < 54 && Math.abs(p.side) < p.depth * 0.65);
        if (!visible.some(p => p.roof === 'eaved') || !visible.some(p => p.facade === 'tokyo')) continue;
        const score = visible.reduce((sum, p) => sum + (p.roof === 'eaved' || p.facade === 'tokyo' ? 28 : 12) / (p.depth + 10), 0);
        cameras.push({ x, z, yaw, pitch: 0.12, score, visible: visible.length });
      }
    }
  }
  const options = cameras.sort((a, b) => b.score - a.score).slice(0, 120);
  assert.ok(options.length, 'Mixed eaved and modern buildings within one street view');
  await evaluate(({ x, z }) => __reboot.view.orbit.target.set(x, 0, z), options[0]);
  await page.keyboard.press('3');
  await idle();
  const shot = await page.waitForFunction(options => {
    const v = __reboot.view, m = v.agentMesh;
    if (v.mode !== 'explore' || !m?.visible) return false;
    const camera = v.camera.clone();
    const p = camera.position.clone();
    for (const pose of options) {
      camera.position.set(pose.x, Math.max(0, v.groundAt(pose.x, pose.z)) + 1.7, pose.z);
      camera.rotation.set(pose.pitch, -pose.yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
      let visible = 0, near = 0;
      for (let i = 0; i < m.count; i++) {
        p.fromArray(m.instanceMatrix.array, i * 16 + 12);
        if (p.distanceTo(camera.position) > 55) continue;
        const dx = p.x - pose.x, dz = p.z - pose.z;
        const side = dx * Math.cos(pose.yaw) + dz * Math.sin(pose.yaw);
        if (Math.abs(side) > 4) continue;
        p.project(camera);
        if (Math.abs(p.x) < 0.65 && Math.abs(p.y) < 0.72 && p.z > 0 && p.z < 1) {
          visible++;
          if (Math.hypot(dx, dz) < 34) near++;
        }
      }
      if (visible < 2 || !near) continue;
      const y = Math.max(0, v.groundAt(pose.x, pose.z)) + 1.7;
      Object.assign(v.pose, { x: pose.x, z: pose.z, yaw: pose.yaw, pitch: pose.pitch, y });
      v.applyPose();
      return { pose: { ...v.pose }, visibleAgents: visible };
    }
    return false;
  }, options);
  const { pose, visibleAgents } = await shot.jsonValue();
  await page.screenshot({ path: `${shots}/reboot-01-h2-crossover-explore.png` });

  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction(() => __reboot.view.canvas.clientWidth === innerWidth && document.documentElement.scrollWidth === innerWidth);
    assert.equal(await page.locator('#agentsBtn').getAttribute('aria-pressed'), 'true');
  }
  const gl = await evaluate(() => {
    const v = __reboot.view, gl = v.renderer.getContext();
    return { renderer: v.rendererName(), error: gl.getError(), lost: gl.isContextLost(),
      failedPrograms: v.renderer.info.programs.filter(p => p.diagnostics?.runnable === false).length,
      agentCount: v.agentMesh.count };
  });
  assert.equal(gl.error, 0);
  assert.equal(gl.lost, false);
  assert.equal(gl.failedPrograms, 0);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ seed: 6204, hash: data.hash, mixedParts: mixed.length, singaporeTrees, lisbonReliefM, audit, pose, visibleAgents, gl }));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
