// REBOOT-01-M2: 3D agent models (cars, pedestrians, canal boats) and the 12-city simultaneous Chrome proof.
//   seed 6202: all 12 DNA cards dragged + double-click founded through the real UI on the 4608 m map, then 2 Grow Waves (+8).
// Screenshots: (1) the 12-city World View; (2) a low City View close-up holding >= 1 car, pedestrian and canal boat plus
// the trees of the nearest city's own landscape species. Agent clipping is audited in Node against the replayed footprints.
// Usage: node scripts/capture-reboot-01-m2.mjs [port=4490]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { CITY_REGISTRY } from '../experiments/reboot-01/core/cityRegistry.js';
import { treeSpecies } from '../experiments/reboot-01/core/mesh.js';

const port = Number(process.argv[2] ?? 4490); assert.notEqual(port, 4480);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; const seed = 6202;
const ORDER = ['venice', 'santorini', 'amsterdam', 'lisbon', 'manhattan', 'chicago', 'paris', 'barcelona', 'tokyo', 'kyoto', 'fez', 'singapore'];
// half extents (m) of each 3D agent model in render.js, by mode: [half width, half length]
const HALF = [[0.22, 0.13], [0.85, 1.9], [0.9, 2.7]];
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const loopDist = (p, x, z) => { let m = Infinity; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) m = Math.min(m, segDist(x, z, p[j], p[j + 1], p[i], p[i + 1])); return m; };
const discHitsPart = (x, z, r, q) => (pip(q.p, x, z) && !q.holes.some(h => pip(h, x, z))) || loopDist(q.p, x, z) < r || q.holes.some(h => loopDist(h, x, z) < r);

const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-M2 3D agents + 12-city Chrome proof', testedAt: new Date().toISOString(), port, seed, shots: [] };
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle()); const wait = ms => page.waitForTimeout(ms);
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
  const found = async (dna, cell) => {
    await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await wait(100);
    const card = page.locator(`.card[data-dna="${dna}"]`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
    await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
    await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
    await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna); await idle();
  };
  // same founding rule as scripts/verify-reboot-01-m1.mjs: water-bound DNAs first, nearest other origin closest to 800 m
  report.cities = [];
  for (const dna of ORDER) {
    const cell = await E(dna => { const S = __reboot.S; let best = null; for (const c of __reboot.validCells(dna)) { if (c.gx < 1 || c.gy < 1 || c.gx > 16 || c.gy > 16) continue;
      const d = S.origins.length ? Math.min(...S.origins.map(o => Math.hypot(o.x - c.x, o.z - c.z))) : 0; const sc = -Math.abs(d - 800) + c.land * 40; if (!best || sc > best.sc) best = { ...c, sc }; } return best; }, dna);
    assert.ok(cell, `a valid cell for ${dna}`); await found(dna, cell); report.cities.push({ dna, gx: cell.gx, gy: cell.gy });
  }
  for (let i = 0; i < 2; i++) { await page.locator('#wave').click(); await idle(); }
  report.cards = await E(() => [...document.querySelectorAll('.card[data-dna]')].map(c => ({ dna: c.dataset.dna, founded: /Founded/.test(c.textContent) })));
  assert.equal(report.cards.filter(c => c.founded).length, 12, 'all 12 cards show Founded');
  const exp = await E(async () => (await __reboot.exportWorld()).data); const W = World.replay(exp); assert.equal(W.stateHash(), exp.hash, 'Node replay hash');
  Object.assign(report, { events: exp.events.length, hash: exp.hash, nodeReplayHash: W.stateHash(), origins: await E(() => __reboot.S.origins.length), committed: await E(() => __reboot.S.blocks.length) });
  await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed);
  await E(() => __reboot.setAgentsOn(true)); await wait(2500);
  // 1) the whole 4608 m world with all 12 cities, World View default framing (agents on, map-scale models)
  await E(() => { __reboot.setView('world', true); __reboot.view.setOrbit({ target: { x: 2304, z: 2304 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 6400 }); }); await wait(1800);
  await page.screenshot({ path: `${shots}/reboot-01-m2-12cities-simultaneous.png` }); report.shots.push({ file: 'reboot-01-m2-12cities-simultaneous.png', cam: 'world centre (2304, 2304), dist 6400, top-down' });
  // close-ups: let the population fill the 12 cities, then poll the live agents for a window that holds every required
  // subject. Centre candidates are the city trees (of `dna`'s landscape style); within R m the window must hold a car, a
  // pedestrian and (if `boat`) a moving canal boat. Frame centre = mean of the tree cluster, nearest car, pedestrian, boat.
  await E(() => __reboot.setView('city', true)); await wait(12000);
  const trees = [...W.committed.values()].flatMap(b => b.geo.trees); const parts = [...W.committed.values()].flatMap(b => b.geo.parts);
  const closeUp = async (file, dna, boat, R, maxTries = 40, soft = false) => {
    await E(() => { const s = __reboot.agentSystem(); if (s._step) s.step = s._step; }); await wait(1500);
    const style = CITY_REGISTRY[dna].morphology.landscapeStyle; const own = trees.filter(t => t.style === style);
    let pick = null, tries = 0;
    for (; tries < maxTries && !pick; tries++) {
      const list = await E(() => __reboot.agentSystem().agents.map(a => ({ mode: a.mode, x: a.x, z: a.z, v: a.v, yaw: a.yaw })));
      for (const c of boat ? list.filter(a => a.mode === 2 && a.v >= 0.4) : own) { const d = a => Math.hypot(a.x - c.x, a.z - c.z); const near = list.filter(a => d(a) < R).sort((p, q) => d(p) - d(q));
        const car = near.find(a => a.mode === 1), ped = near.find(a => a.mode === 0), bt = near.find(a => a.mode === 2 && a.v >= 0.4); if (!car || !ped || (boat && !bt)) continue;
        const t = own.filter(u => d(u) < (boat ? R : R * 0.7)); const sp = new Set(t.map(treeSpecies)).size;
        const pts = [[c.x, c.z], [car.x, car.z], [ped.x, ped.z], ...(bt ? [[bt.x, bt.z]] : [])]; const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cz = pts.reduce((s, q) => s + q[1], 0) / pts.length;
        const spread = Math.max(...pts.map(q => Math.hypot(q[0] - cx, q[1] - cz))); const by = [0, 1, 2].map(m => near.filter(a => a.mode === m).length);
        const sc = Math.min(t.length, 12) * 2 + sp * 6 + Math.min(by[0], 6) + Math.min(by[1], 3) * 2 + Math.min(by[2], 3) * 2 - spread / 3;
        if (!pick || sc > pick.sc) pick = { sc: +sc.toFixed(1), cx, cz, spread: +spread.toFixed(1), counts: by, trees: t.length, ...(boat ? { boat: { x: c.x, z: c.z, yaw: c.yaw } } : {}) }; }
      if (!pick) await wait(2000);
    }
    if (!pick && soft) return false;
    assert.ok(pick, `${dna}: a window with a tree cluster, a car, a pedestrian${boat ? ' and a moving boat' : ''}`);
    // freeze the simulation (capture aid only: step() becomes a no-op) so the chosen window stays in frame
    await E(() => { const s = __reboot.agentSystem(); s._step ??= s.step; s.step = () => {}; });
    const species = [...new Set(own.filter(u => Math.hypot(u.x - pick.cx, u.z - pick.cz) < R).map(treeSpecies))];
    // steep low City View (true-size agents: k = 1 below 240 m) so street-level subjects are not hidden behind eaves; the
    // target is then slid until the subjects' centroid sits under canvas pixel (958, 545), mid-way across the unpanelled view
    // boat windows look along the boat's heading (down its canal corridor, which no house occludes), aimed 8 m ahead of it, steep (-1.2 rad) so no eave hides the quays
    if (pick.boat) { pick.cx = pick.boat.x + Math.sin(pick.boat.yaw) * 8; pick.cz = pick.boat.z - Math.cos(pick.boat.yaw) * 8; }
    const cam = pick.boat ? { target: { x: pick.cx, z: pick.cz }, yaw: +pick.boat.yaw.toFixed(3), pitch: -1.2, dist: 62 } : { target: { x: pick.cx, z: pick.cz }, yaw: -0.6, pitch: -0.95, dist: Math.round(Math.max(42, pick.spread * 2.3)) };
    await E(c => { __reboot.view.markers.visible = false; __reboot.view.setOrbit(c, 0); }, cam); await wait(300);
    for (let i = 0; i < 3; i++) { // ground point under the pixel: unproject the ray and intersect y = 0
      const g = await E(({ px, py }) => { const v = __reboot.view, cv = v.renderer.domElement.getBoundingClientRect(); const p = v.camera.position.clone().set(((px - cv.left) / cv.width) * 2 - 1, -((py - cv.top) / cv.height) * 2 + 1, 0.5).unproject(v.camera).sub(v.camera.position).normalize();
        const t = (0 - v.camera.position.y) / p.y; return { x: v.camera.position.x + p.x * t, z: v.camera.position.z + p.z * t }; }, { px: 958, py: 545 });
      cam.target.x += pick.cx - g.x; cam.target.z += pick.cz - g.z; await E(c => __reboot.view.setOrbit(c, 0), cam); await wait(200); }
    cam.target = { x: +cam.target.x.toFixed(1), z: +cam.target.z.toFixed(1) }; await E(c => __reboot.view.setOrbit(c, 0), cam); await wait(1800);
    await page.screenshot({ path: `${shots}/${file}` });
    const frame = await E(() => { const v = __reboot.view; return { mode: v.mode, wakes: v.wakeCount, dist: +v.camera.position.distanceTo(v.orbit.target).toFixed(1) }; });
    report.shots.push({ file, dna, style, window: pick, species, frame, cam, searchTries: tries }); return true;
  };
  // 2) Venice (the only DNA with canal edges in this world): 3D boats, cars and pedestrians along a canal (campo cypresses scored)
  await closeUp('reboot-01-m2-3d-agents-and-flora.png', 'venice', true, 40);
  // 3) inland flora: 3D cars and pedestrians among Kyoto bamboo / pine / maple, else Singapore rain-trees, else Fez palms
  let inland = false; for (const [dna, n] of [['kyoto', 45], ['singapore', 15], ['fez', 15]]) if (!inland) inland = await closeUp('reboot-01-m2-3d-agents-inland-flora-after.png', dna, false, 50, n, true);
  assert.ok(inland, 'an inland agents + flora window');
  // render cost of the agent layer: setAgents() over the frozen 12-city population
  report.agentLayer = await E(() => { const v = __reboot.view, L = __reboot.agentSystem().agents; const t = performance.now(); for (let i = 0; i < 200; i++) v.setAgents(L, true); const ms = (performance.now() - t) / 200;
    const by = [0, 0, 0]; for (const a of L) by[a.mode]++; return { agents: L.length, pedestrians: by[0], vehicles: by[1], boats: by[2], setAgentsMs: +ms.toFixed(3), instancedMeshes: v.agentParts.length,
      verts: v.agentParts.map(M => M.geometry.getAttribute('position').count) }; });
  // clipping: every agent's true-size model (half width as a disc swept along its length) against the replayed footprints
  const all = await E(() => __reboot.agentSystem().agents.map(a => ({ mode: a.mode, x: a.x, z: a.z, yaw: a.yaw })));
  let hits = 0; const offenders = [];
  for (const a of all) { const [hw, hl] = HALF[a.mode]; const fx = Math.sin(a.yaw), fz = -Math.cos(a.yaw); let hit = false;
    for (let s = -1; s <= 1 && !hit; s += 0.5) { const x = a.x + fx * hl * s, z = a.z + fz * hl * s; for (const q of parts) if (Math.abs(q.p[0] - x) < 200 && Math.abs(q.p[1] - z) < 200 && discHitsPart(x, z, hw, q)) { hit = true; break; } }
    if (hit) { hits++; if (offenders.length < 10) offenders.push({ mode: a.mode, x: +a.x.toFixed(1), z: +a.z.toFixed(1) }); } }
  report.clipping = { agents: all.length, footprintHits: hits, offenders };
  report.gl = await E(() => { const gl = __reboot.view.renderer.getContext(); return { renderer: __reboot.view.rendererName(), error: gl.getError(), lost: gl.isContextLost() }; });
  report.errors = errors; writeFileSync(`${EV}/browser-m2-showcase.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
  assert.deepEqual(errors, []); assert.equal(report.gl.error, 0);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
