// REBOOT-01-H1 Chrome proof. Run from the repository root with node scripts/capture-reboot-01-h1.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { C, walkOf } from '../experiments/reboot-01/core/plan.js';
import { streetFurnitureMesh } from '../experiments/reboot-01/core/mesh.js';
import { wetAt } from '../experiments/reboot-01/core/terrain.js';
import { listCities } from '../experiments/reboot-01/core/cityRegistry.js';
import { ZONES, zoneProportions } from '../experiments/reboot-01/core/zoning.js';
import { AgentSystem, MODE } from '../experiments/reboot-01/agents.js';

const profiles = listCities().map(city => {
  const zones = ZONES.map(zone => zoneProportions(city.id, zone).join(','));
  assert.equal(new Set(zones).size, 4, city.id);
  return zones.join('|');
});
assert.equal(new Set(profiles).size, 12);

const shots = 'docs/assets/screenshots/procedural-mini-world';
const server = await createServer({ server: { host: '127.0.0.1', port: 4484, strictPort: true, open: false } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => {
    if (e.type() === 'error' || (e.type() === 'warning' && /webgl|shader|invalid_(operation|value|enum)|context lost/i.test(e.text()))) errors.push(e.text());
  });
  const E = (fn, data) => page.evaluate(fn, data);
  const idle = () => page.waitForFunction(() => __reboot.idle());
  const pressed = id => page.locator('#' + id).getAttribute('aria-pressed');
  async function open(seed) {
    await page.goto(`http://127.0.0.1:4484/experiments/reboot-01/index.html?seed=${seed}`);
    await page.waitForFunction(() => window.__reboot?.S?.ready);
    // Observe the actual frame loop, including edge-specific speeds and population weights.
    await E(async () => {
      const { AgentSystem, STATE } = await import(new URL('agents.js', location.href));
      const step = AgentSystem.prototype.step;
      const live = window.h1Traffic = { classes: {} };
      AgentSystem.prototype.step = function (dt) {
        const old = new Map(this.agents.map(a => [a.id, [a.v, a.state]]));
        const result = step.call(this, dt);
        const classes = {};
        for (const edge of this.edges) {
          const key = edge.dna + '/' + edge.k;
          const row = classes[key] ??= { edges: 0, moving: [0, 0, 0], agents: [0, 0, 0] };
          row.edges++;
          row.activity = edge.activity;
        }
        for (const a of this.agents) {
          const edge = this.edges[a.e], key = edge.dna + '/' + edge.k;
          const row = classes[key], past = live.classes[key];
          const before = old.get(a.id);
          row.agents[a.mode]++;
          row.moving[a.mode] += Number(a.v > 0.2);
          row.peak = Math.max(row.peak ?? 0, past?.peak ?? 0, a.v);
          if (before && before[1] !== STATE.GATHER && a.state !== STATE.GATHER && dt > 0) {
            const dv = a.v - before[0];
            const limit = (dv >= 0 ? [1.2, 3, 1] : [3, 7, 2.5])[a.mode] * Math.min(dt, 0.1);
            if (Math.abs(dv) > limit + 1e-6) live.speedViolations = (live.speedViolations ?? 0) + 1;
          }
        }
        live.classes = classes;
        live.maxAdded = Math.max(live.maxAdded ?? 0, this.nextId - (live.nextId ?? 0));
        live.nextId = this.nextId;
        return result;
      };
    });
  }
  async function found(dna, gx, gy) {
    const cell = await E(([d, x, y]) => __reboot.validCells(d).find(c => c.gx === x && c.gy === y), [dna, gx, gy]);
    assert.ok(cell, `Valid founding cell for ${dna}`);
    await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2600 }), cell);
    await page.locator(`.card[data-dna="${dna}"]`).scrollIntoViewIfNeeded();
    const card = await page.locator(`.card[data-dna="${dna}"]`).boundingBox();
    const target = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
    await page.mouse.move(card.x + card.width / 2, card.y + 60);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 24 });
    await page.waitForFunction(d => __reboot.S.ghosts.get(d)?.ok, dna);
    await page.mouse.up();
    await page.mouse.dblclick(target.x, target.y);
    await page.waitForFunction(d => __reboot.S.origins.some(o => o.dna === d), dna);
    await idle();
  }
  async function grow(waves) {
    for (let i = 0; i < waves; i++) {
      await E(i => {
        const { S } = __reboot;
        const o = S.origins[i % S.origins.length];
        S.macro.anchor = { x: o.x, z: o.z };
      }, i);
      await page.locator('#wave').click();
      await idle();
    }
  }
  async function verifyTraffic(classes, plazas) {
    await page.waitForFunction(({ classes, plazas }) => {
      const a = __reboot.agents();
      return __reboot.view.agentMesh?.visible && a.states.gather > 0 && plazas.every(k => a.gatherVisits[k] > 0)
        && classes.every(([key, mode]) => window.h1Traffic.classes[key]?.moving[mode] > 0);
    }, { classes, plazas });
    const live = await E(() => ({ stats: __reboot.agents(), ...window.h1Traffic }));
    assert.equal(live.speedViolations ?? 0, 0);
    assert.ok(live.maxAdded <= 6);
    const rows = Object.fromEntries(classes.map(([key]) => [key, live.classes[key]]));
    console.log('Live agents', JSON.stringify({ stats: live.stats, traffic: rows, maxAdded: live.maxAdded }));
  }
  async function verifyGL() {
    const gl = await E(() => {
      const v = __reboot.view, gl = v.renderer.getContext();
      return { renderer: v.rendererName(), error: gl.getError(), lost: gl.isContextLost(), failed: v.renderer.info.programs.filter(p => p.diagnostics?.runnable === false).length };
    });
    assert.equal(gl.error, 0);
    assert.equal(gl.lost, false);
    assert.equal(gl.failed, 0);
    assert.deepEqual(errors, []);
    console.log('Chrome WebGL', JSON.stringify(gl));
  }

  await open(6203);
  for (const [dna, gx, gy] of [['paris', 2, 2], ['amsterdam', 6, 2], ['tokyo', 6, 6], ['barcelona', 2, 6]]) await found(dna, gx, gy);
  await grow(16);
  const { data, hash } = await E(async () => ({ data: (await __reboot.exportWorld()).data, hash: __reboot.S.hash }));
  const replay = World.replay(data);
  assert.equal(replay.stateHash(), hash);
  console.log('Four-city replay', hash, replay.committed.size);
  const furniture = auditFurniture(replay);
  assert.equal(await E(() => __reboot.view.pools.furniture.vertices), furniture.vertices);
  console.log('Furniture clearance', JSON.stringify(furniture));

  await E(() => {
    __reboot.setView('city', true);
    __reboot.view.setOrbit({ target: { x: 1040, z: 1220 }, yaw: -0.14, pitch: -1.05, dist: 2550 });
  });
  await page.keyboard.press('z');
  assert.equal(await pressed('zones'), 'true');
  const legends = await page.locator('#zoneLegend i').allTextContents();
  assert.equal(legends.length, 4);
  assert.equal(await E(() => new Set(__reboot.S.frontier.map(b => b.zone)).size), 4);
  await page.keyboard.press('a');
  assert.equal(await pressed('agentsBtn'), 'false');
  assert.equal(await E(() => __reboot.view.agentMesh.visible), false);
  await page.keyboard.press('a');
  await page.keyboard.press('p');
  assert.equal(await pressed('flowBtn'), 'true');
  assert.ok(await E(() => __reboot.flow().particles > 500));
  await verifyTraffic([['amsterdam/5', MODE.BOAT], ['paris/1', MODE.VEH], ['tokyo/4', MODE.PED]], ['park', 'civic']);
  await page.keyboard.press('p');
  assert.equal(await E(() => __reboot.view.flow), null);
  await E(() => document.getElementById('stats').scrollIntoView({ block: 'end' }));
  await page.waitForFunction(() => __reboot.agents().states.gather > 0 && /gather [1-9]/.test(document.getElementById('stats').innerText));
  await page.mouse.move(1595, 995);
  await page.screenshot({ path: `${shots}/reboot-01-h1-paris-amsterdam-tokyo-zoning.png` });
  await page.keyboard.press('z');
  assert.equal(await pressed('zones'), 'false');
  await E(() => __reboot.view.orbit.target.set(1828, 0, 480));
  await page.keyboard.press('3');
  await idle();
  const explore = await E(() => {
    const v = __reboot.view;
    Object.assign(v.pose, { x: 1649.7, z: 581.5, yaw: -0.30, pitch: 0.10 });
    v.pose.y = Math.max(0, v.groundAt(v.pose.x, v.pose.z)) + 1.7;
    v.applyPose();
    const g = v.pools.building.obj.geometry;
    const w = g.attributes.aWall;
    let walls = 0;
    for (let i = 0; i < g.drawRange.count; i += 3) if (w.getY(i) > 1.2 && w.getZ(i) > 4) walls++;
    return { mode: v.mode, pose: { ...v.pose }, walls };
  });
  assert.equal(explore.mode, 'explore');
  assert.ok(explore.walls > 100);
  console.log('Explore', JSON.stringify(explore));
  await page.screenshot({ path: `${shots}/reboot-01-h1-explore-lamps-clean.png` });
  await verifyGL();

  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('#flowBtn').click();
    assert.equal(await pressed('flowBtn'), 'true');
    assert.ok(await E(() => __reboot.view.canvas.clientWidth === innerWidth && document.documentElement.scrollWidth === innerWidth));
    await page.locator('#flowBtn').click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(6202);
  await found('chicago', 1, 1);
  await found('venice', 2, 5);
  await grow(12);
  await verifyTraffic([['chicago/1', MODE.VEH], ['venice/5', MODE.BOAT]], ['campo']);
  await verifyGL();
  // Tokyo's live lattice built calli, so exercise its street policy on a small connected fixture as well.
  const tokyo = new AgentSystem(replay.T, 6203);
  tokyo.addRoads([[300, 300, 340, 300, C.STREET, 12, 0, 'tokyo'], [340, 300, 380, 300, C.CALLE, 4, 0, 'tokyo']]);
  for (let i = 0; i < 900; i++) tokyo.step(1 / 60);
  assert.ok(tokyo.agents.some(a => a.mode === MODE.PED && a.v > 0.2));
  assert.ok(tokyo.edges[0].activity[MODE.PED][0] > tokyo.edges[1].activity[MODE.PED][0]);
  assert.ok(tokyo.edges[0].activity[MODE.PED][1] > tokyo.edges[1].activity[MODE.PED][1]);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}

function auditFurniture(world) {
  const buffer = streetFurnitureMesh(world);
  const blocks = [...world.committed.values()].map(b => b.geo);
  const trees = blocks.flatMap(b => b.trees);
  const parts = blocks.flatMap(b => b.parts);
  const plates = blocks.flatMap(b => b.plates);
  const canals = [...world.builtEdges.values()].filter(e => e.k === C.CANAL);
  const { nx, nz } = world.plan;
  const dist = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - t * dx, z - az - t * dz);
  };
  function relation(loop, x, z) {
    let inside = false, distance = Infinity;
    for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2) {
      const [ax, az, bx, bz] = [loop[i], loop[i + 1], loop[j], loop[j + 1]];
      if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
      distance = Math.min(distance, dist(x, z, ax, az, bx, bz));
    }
    return { inside, distance };
  }
  function clearance(poly, x, z) {
    const outer = relation(poly.p, x, z);
    const holes = poly.holes.map(h => relation(h, x, z));
    const distance = Math.min(outer.distance, ...holes.map(h => h.distance));
    return outer.inside && !holes.some(h => h.inside) ? -distance : distance;
  }
  let lamps = 0, bollards = 0, nearestLampTreeGap = Infinity;
  for (let i = 0; i < buffer.length;) {
    const lamp = buffer[i + 3] < 0.2;
    const half = lamp ? 0.09 : 0.22;
    const x = buffer[i] + half, z = buffer[i + 2] + half;
    const gap = lamp ? 1.2 : 0.32;
    assert.ok(parts.every(p => clearance(p, x, z) >= gap - 0.001));
    const treeGap = Math.min(...trees.map(t => Math.hypot(t.x - x, t.z - z) - t.r));
    assert.ok(treeGap >= gap - 0.001);
    if (lamp) {
      lamps++;
      nearestLampTreeGap = Math.min(nearestLampTreeGap, treeGap);
    } else {
      bollards++;
      assert.ok(wetAt(world.T, x, z) >= gap - 0.001);
      assert.ok(plates.some(p => clearance(p, x, z) <= -gap + 0.001));
      assert.ok(canals.some(r => {
        const d = dist(x, z, nx[r.a], nz[r.a], nx[r.b], nz[r.b]) - r.w / 2;
        return d >= gap - 0.001 && d <= walkOf(r.k, r.sM) - gap + 0.001;
      }));
    }
    i += (lamp ? 90 : 30) * 8;
  }
  assert.ok(lamps > 0 && bollards > 0);
  return { lamps, bollards, nearestLampTreeGap, vertices: buffer.length / 8 };
}
