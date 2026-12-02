// REBOOT-01-L1 (Round 11): illustrated avenue hierarchy (dashed centrelines + crosswalks), rooftop water towers /
// penthouses, canal boat wakes and avenue stop-line yielding, captured in Chrome on Chicago + Venice + Manhattan.
// All of it is display-only (core/mesh.js, render.js, agents.js); the exported world must still replay to its hash in Node.
// Writes only experiments/reboot-01/evidence/browser-l1-showcase.json and two screenshots; never rewrites browser-world-*.json.
// Usage: node scripts/capture-reboot-01-l1.mjs [port=4489] [seed=6202]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { blockMesh, rooftopTally } from '../experiments/reboot-01/core/mesh.js';

const port = Number(process.argv[2] ?? 4489); assert.notEqual(port, 4480); const seed = Number(process.argv[3] ?? 6202);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence';
const WORLD = { dnas: ['chicago', 'venice', 'manhattan'], cells: [[3, 2], [3, 6], [8, 4]], waves: 9 }; // Node probe: all three valid on 6202
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-L1 avenue markings + rooftop details + canal wakes + avenue stop-line yielding', testedAt: new Date().toISOString(), port, seed };

try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(90000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|shader|invalid_(operation|value|enum)|context lost/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle());
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
  for (const [ci, dna] of WORLD.dnas.entries()) { // card drag + double-click, as in the J1 / K1 flows
    const cell = await E(([dna, w]) => __reboot.validCells(dna).find(c => c.gx === w[0] && c.gy === w[1]) ?? null, [dna, WORLD.cells[ci]]); assert.ok(cell, `valid cell for ${dna}`);
    await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await page.waitForTimeout(100);
    const card = page.locator(`.card[data-dna="${dna}"]`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
    await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
    await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
    await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna); await idle();
  }
  for (let i = 0; i < WORLD.waves; i++) { await E(i => { const o = __reboot.S.origins[i % 3]; __reboot.S.macro.anchor = { x: o.x, z: o.z }; }, i); await page.locator('#wave').click(); await idle(); } // round-robin anchors
  await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed); await page.waitForTimeout(2500);
  const exp = await E(async () => (await __reboot.exportWorld()).data); const w = World.replay(exp); assert.equal(w.stateHash(), exp.hash, 'Node replay hash');
  for (const k of Object.keys(rooftopTally)) rooftopTally[k] = 0; for (const b of w.committed.values()) blockMesh(w.T, b.geo);
  report.world = { dnas: WORLD.dnas, cells: WORLD.cells, waves: WORLD.waves, directive: 'balanced', density: 1, events: exp.events.length, hash: exp.hash, committed: w.committed.size, rooftops: { ...rooftopTally } };
  await E(() => __reboot.setAgentsOn(true)); await page.waitForTimeout(9000); // let the population spawn and boats get under way

  // ---- shot 1: Explore at a raised eye on an avenue near a busy junction (most built avenue spokes + lamps around it)
  const pick = await E(() => { const S = __reboot.S; const av = S.roadLines.filter(r => r[4] === 1 && Math.hypot(r[2] - r[0], r[3] - r[1]) > 40); const key = (x, z) => `${Math.round(x)},${Math.round(z)}`; const deg = new Map();
    for (const r of S.roadLines) for (const [x, z] of [[r[0], r[1]], [r[2], r[3]]]) deg.set(key(x, z), (deg.get(key(x, z)) ?? 0) + 1);
    const near = (x, z) => S.blocks.filter(b => Math.hypot(b.cx - x, b.cz - z) < 160).length; let best = null;
    for (const r of av) { const L = Math.hypot(r[2] - r[0], r[3] - r[1]); const d = deg.get(key(r[2], r[3])) ?? 0; const sc = d * 4 + near(r[2], r[3]); if (d >= 3 && (!best || sc > best.sc)) best = { sc, r: r.slice(0, 6), L, deg: d }; }
    return best; });
  assert.ok(pick, 'no avenue junction');
  const [ax, az, bx, bz] = pick.r; const ux = (bx - ax) / pick.L, uz = (bz - az) / pick.L; const eye = [bx - ux * 46 + -uz * 2.5, bz - uz * 46 + ux * 2.5];
  await E(([x, z]) => __reboot.view.setOrbit({ target: { x, z }, yaw: 0, pitch: -0.6, dist: 200 }), eye); await page.waitForTimeout(300);
  await E(() => __reboot.setView('explore', true)); await page.waitForFunction(() => __reboot.view.mode === 'explore' && __reboot.view.tween == null);
  const yaw1 = Math.atan2(ux, -uz) - 0.12;
  await E(([e, yaw]) => { const v = __reboot.view; v.walk.vel[0] = v.walk.vel[1] = 0; v.pose = { ...v.pose, x: e[0], z: e[1], y: __reboot.walkSurfaceAt(e[0], e[1]) + 6.5, yaw, pitch: -0.2 }; v.tween = null; v.applyPose(); }, [eye, yaw1]);
  await page.waitForTimeout(2500);
  const onScreen = () => E(() => { const A = __reboot.agentSystem(); const by = [0, 0, 0]; let yielding = 0; const W = innerWidth, H = innerHeight; const cam = __reboot.view.camera;
    for (const a of A.agents) { const s = __reboot.worldToScreen(a.x, a.z); const v = { x: a.x - cam.position.x, z: a.z - cam.position.z }; const f = { x: Math.sin(__reboot.view.pose.yaw), z: -Math.cos(__reboot.view.pose.yaw) }; if (v.x * f.x + v.z * f.z <= 0) continue; if (s.x >= 0 && s.x <= W && s.y >= 0 && s.y <= H) { by[a.mode]++; if (a.yielding) yielding++; } }
    return { pedestrians: by[0], vehicles: by[1], boats: by[2], yielding, wakes: __reboot.view.wakeCount ?? 0 }; });
  await page.screenshot({ path: `${shots}/reboot-01-l1-road-hierarchy-explore.png` });
  const pose = () => E(() => { const p = __reboot.view.pose; return { x: +p.x.toFixed(1), y: +p.y.toFixed(2), z: +p.z.toFixed(1), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3) }; });
  report.roadShot = { file: 'reboot-01-l1-road-hierarchy-explore.png', avenue: pick.r.map(v => +v.toFixed(1)), avenueLenM: +pick.L.toFixed(1), junctionDegree: pick.deg, pose: await pose(), agentsOnScreen: await onScreen() };

  // ---- shot 2: oblique City view from the Venice side toward the nearest Chicago towers, boats with wakes in the foreground
  await E(() => __reboot.setView('city', true)); await page.waitForTimeout(300);
  const frame = await E(() => { const S = __reboot.S, A = __reboot.agentSystem(); const ven = S.origins.find(o => o.dna === 'venice'), chi = S.origins.find(o => o.dna === 'chicago');
    const tall = S.blocks.filter(b => (b.stats?.heightP50 ?? 0) > 20 && Math.hypot(b.cx - chi.x, b.cz - chi.z) < Math.hypot(b.cx - ven.x, b.cz - ven.z)).sort((p, q) => Math.hypot(p.cx - ven.x, p.cz - ven.z) - Math.hypot(q.cx - ven.x, q.cz - ven.z));
    const t = tall[0] ?? { cx: chi.x, cz: chi.z }; const toward = a => { const l = Math.hypot(t.cx - a.x, t.cz - a.z) || 1; return (Math.sin(a.yaw) * (t.cx - a.x) - Math.cos(a.yaw) * (t.cz - a.z)) / l; }; // heading . direction to the towers
    const boats = A.agents.filter(a => a.mode === 2 && a.v > 0.4).sort((p, q) => toward(q) - toward(p)); // sail toward the skyline so the wake trails toward the camera
    const b = boats[0] ?? A.agents.find(a => a.mode === 2); return { tower: [t.cx, t.cz], canal: [b.x, b.z], boatId: b.id, moving: boats.length, toward: +toward(b).toFixed(2) }; });
  const dx = frame.tower[0] - frame.canal[0], dz = frame.tower[1] - frame.canal[1], sep = Math.hypot(dx, dz);
  const cam = { target: { x: frame.canal[0] + dx * 0.3, z: frame.canal[1] + dz * 0.3 }, yaw: Math.atan2(dx, -dz), pitch: -0.36, dist: 460 };
  await E(c => __reboot.view.setOrbit(c), cam); await page.waitForTimeout(1200);
  await page.screenshot({ path: `${shots}/reboot-01-l1-skyline-rooftops-wakes.png` });
  report.skylineShot = { file: 'reboot-01-l1-skyline-rooftops-wakes.png', towerBlock: frame.tower.map(v => +v.toFixed(1)), boat: frame.canal.map(v => +v.toFixed(1)), boatId: frame.boatId, boatHeadingDotTowers: frame.toward, movingBoats: frame.moving, separationM: +sep.toFixed(0), cam: { ...cam, yaw: +cam.yaw.toFixed(3) }, agentsOnScreen: await onScreen() };

  // ---- debug close-up: the committed tower-city block with the most rooftop pieces (counted by re-meshing in Node)
  let top = null; for (const b of w.committed.values()) { const t0 = rooftopTally.tank + rooftopTally.penthouse; const k0 = rooftopTally.tank; blockMesh(w.T, b.geo); const n = rooftopTally.tank + rooftopTally.penthouse - t0;
    if (!top || n > top.n) top = { n, tanks: rooftopTally.tank - k0, cx: b.cx, cz: b.cz, key: b.key }; }
  const cam3 = { target: { x: top.cx, z: top.cz }, yaw: 0.65, pitch: -0.62, dist: 240 };
  await E(c => __reboot.view.setOrbit(c), cam3); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}/reboot-01-l1-rooftops-debug.png` });
  report.rooftopShot = { file: 'reboot-01-l1-rooftops-debug.png', block: top.key, centre: [+top.cx.toFixed(1), +top.cz.toFixed(1)], rooftopPieces: top.n, tanks: top.tanks, cam: cam3 };

  // ---- avenue stop-line yielding: stopped vehicles near busy avenue junctions (sampled for 6 s)
  const yieldSamples = []; for (let i = 0; i < 30; i++) { await page.waitForTimeout(200); yieldSamples.push(await E(() => { const A = __reboot.agentSystem(); let atLine = 0, waiting = 0; for (const a of A.agents) { if (a.mode !== 1 || a.yielding !== 'junction') continue; waiting++; const E2 = A.edges[a.e]; const H = A.nodes[a.dir === 0 ? E2.b : E2.a]; if (H.avW > 0 && H.e.length >= 3) { const rem = E2.len - a.s; const stop = E2.k === 1 ? E2.w / 2 + 4.8 : H.avW / 2 + 1.5; if (a.v < 0.3 && rem >= stop - 0.6) atLine++; } } return { waiting, atLine }; })); }
  const st = await E(() => __reboot.agents());
  report.agents = { total: st.total, by: { pedestrian: st.pedestrian, vehicle: st.vehicle, boat: st.boat }, yieldBy: st.yieldBy, avenueStops: st.avenueStops, forcedPass: st.forcedPass, stepMs: st.stepMs, maxStoppedAtAvenueLine: Math.max(...yieldSamples.map(s => s.atLine)), maxJunctionWaiting: Math.max(...yieldSamples.map(s => s.waiting)) };
  report.gl = await E(() => { const g = __reboot.view.renderer.getContext(); return { renderer: __reboot.view.rendererName(), error: g.getError(), lost: g.isContextLost() }; }); report.errors = errors;
  await page.close(); assert.deepEqual(errors, [], 'console / page errors');
  report.pass = true;
} finally {
  writeFileSync(`${EV}/browser-l1-showcase.json`, JSON.stringify(report, null, 1));
  try { await browser?.close(); } finally { await server.close(); }
}
console.log(JSON.stringify(report, null, 1));
