// REBOOT-01-G2 Chrome showcase (GPU Chrome, dev server on a temporary port, default 4482): seed 6202, found Chicago +
// Venice + Santorini by dragging their cards and double-clicking the previews, grow with Grow Wave, then capture
//   1. reboot-01-g2-adaptive-windows-explore.png   Explore close-up of the G1 fitted facade grid (agents on)
//   2. reboot-01-g2-agents-and-debug-particles.png City View with agents moving and the Debug Particle Layer ON
// and write experiments/reboot-01/evidence/browser-g2.json (agent FSM counts, scatter / flow stats, console errors).
// Usage: node scripts/capture-reboot-01-g2.mjs [port=4482]
import { chromium } from 'playwright-core';
import { World } from '../experiments/reboot-01/core/world.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; mkdirSync(EV, { recursive: true });
const port = Number(process.argv[2] ?? 4482); const seed = 6202;
const out = { task: 'REBOOT-01-G2 browser showcase', testedAt: new Date().toISOString(), seed, port, steps: [], checks: [], captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text} ${JSON.stringify(detail).slice(0, 500)}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error' || (e.type() === 'warning' && /shader|invalid_(operation|value|enum)|context lost/i.test(e.text()))) out.errors.push(e.text()); });
try {
const E = (f, a) => p.evaluate(f, a); const wait = ms => p.waitForTimeout(ms);
const idle = () => p.waitForFunction(() => __reboot.idle(), null, { timeout: 60000 });
const shot = async (file, meta) => { await p.mouse.move(1435, 895); await wait(250); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, ...meta }); console.log('shot', file); };
const scr = (x, z) => E(([x, z]) => __reboot.worldToScreen(x, z), [x, z]);

await p.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await p.waitForFunction(() => window.__reboot?.S?.ready, null, { timeout: 60000 }); await wait(500);
// pick a valid cell per city: ~700 m from the cities already founded, most land (same rule as scripts/verify-reboot-01-g2.mjs)
const pick = dna => E(d => { const S = __reboot.S; let best = null; for (const c of __reboot.validCells(d)) { const dd = S.origins.length ? Math.min(...S.origins.map(o => Math.hypot(o.x - c.x, o.z - c.z))) : 0; const sc = -Math.abs(dd - 700) + c.land * 50; if (!best || sc > best.sc) best = { ...c, sc }; } return best; }, dna);
for (const dna of ['chicago', 'venice', 'santorini']) {
  const cell = await pick(dna); if (!cell) { out.steps.push({ dna, error: 'no valid cell' }); continue; }
  await E(c => __reboot.view.setOrbit({ target: { x: c.x, z: c.z }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2600 }, 0), cell); await wait(200);
  await p.locator(`.card[data-dna="${dna}"]`).scrollIntoViewIfNeeded(); const card = await p.locator(`.card[data-dna="${dna}"]`).boundingBox(); const a = { x: card.x + card.width / 2, y: card.y + 60 }; const b = await scr(cell.x, cell.z);
  await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let k = 1; k <= 24; k++) { await p.mouse.move(a.x + ((b.x - a.x) * k) / 24, a.y + ((b.y - a.y) * k) / 24); await wait(16); } await wait(150); await p.mouse.up(); await wait(200);
  const gh = await E(d => { const g = __reboot.S.ghosts.get(d); return g ? { gx: g.gx, gy: g.gy, ok: g.ok, reason: g.reason } : null; }, dna); out.steps.push({ ghost: gh });
  const n = await E(() => __reboot.S.origins.length); await p.mouse.dblclick(b.x, b.y); await p.waitForFunction(k => __reboot.S.origins.length > k, n, { timeout: 30000 }); await idle();
  out.steps.push({ found: dna, gx: cell.gx, gy: cell.gy });
}
const founded = await E(() => __reboot.S.origins.map(o => o.dna)); check('g2-browser-three-cities', 'Chicago, Venice and Santorini founded on seed 6202 through card drag + double-click', ['chicago', 'venice', 'santorini'].every(d => founded.includes(d)), founded);
// growth: Grow Wave button, anchored at each city in turn (the anchor is the page's last-focus field)
for (let i = 0; i < 9; i++) { await E(k => { const S = __reboot.S; const o = S.origins[k % S.origins.length]; S.macro.anchor = { x: o.x, z: o.z }; }, i); await p.click('#wave'); await wait(120); await idle(); }
await wait(2500); // streets finish drawing; agents enter them
const counts = await E(() => ({ blocks: __reboot.S.blocks.length, hash: __reboot.S.hash, scatter: __reboot.scatter() })); out.steps.push({ grown: counts });
const exported = await E(async () => (await __reboot.exportWorld()).data);
const replayHash = World.replay(exported).stateHash();
check('g2-browser-replay', 'Chrome export reproduces the same hash in Node', replayHash === counts.hash, { replayHash, browserHash: counts.hash });
const pressed = id => p.locator(`#${id}`).getAttribute('aria-pressed');
await p.keyboard.press('z');
const zone = await E(() => ({ legend: [...document.querySelectorAll('#zoneLegend i')].map(e => e.textContent), shown: !document.getElementById('zoneLegend').hidden, frontier: __reboot.S.frontier.map(f => ({ zone: f.zone, fit: f.fit })) }));
const zonesOn = await pressed('zones');
await p.keyboard.press('z');
const validFitness = zone.frontier.every(f => zone.legend.length === 4 && ['commercial', 'mixed', 'residential', 'civic'].includes(f.zone) && ['balanced', 'core', 'corridor', 'green'].every(k => Number.isInteger(f.fit?.[k]) && f.fit[k] >= 0 && f.fit[k] <= 100));
check('g1-browser-zoning-fitness', 'Z shows four zone labels and each frontier block has four bounded directive scores', zonesOn === 'true' && await pressed('zones') === 'false' && zone.shown && zone.frontier.length > 0 && validFitness, { legend: zone.legend, frontier: zone.frontier.length, example: zone.frontier[0] });
await p.keyboard.press('a');
const agentsOff = await E(() => !__reboot.view.agentMesh.visible);
const offCount = await pressed('agentsBtn');
await p.keyboard.press('a');
await p.waitForFunction(() => __reboot.view.agentMesh.visible && __reboot.view.agentMesh.count > 0);
check('g2-browser-agents-toggle', 'A hides and restores the instanced agents in World or City view', offCount === 'false' && agentsOff && await pressed('agentsBtn') === 'true');

// ---- 1. Explore close-up (G1 fitted windows) ----
const chicago = await E(() => __reboot.S.origins.find(o => o.dna === 'chicago'));
const venice = await E(() => __reboot.S.origins.find(o => o.dna === 'venice'));
await E(o => { __reboot.setView('city', true); __reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: -0.5, pitch: -0.6, dist: 500 }, 0); }, venice); await wait(400);
await p.keyboard.press('3'); await idle();
await p.mouse.move(720, 420);
await p.mouse.down(); await p.mouse.move(720, 385, { steps: 7 }); await p.mouse.up();
const facade = await E(() => {
  const { view } = __reboot;
  const { attributes: a, drawRange } = view.pools.building.obj.geometry;
  const out = { walls: 0, invalid: 0, openingGrids: 0, clips: 0 };
  const floorCounts = new Set(), bayCounts = new Set();
  for (let i = 0; i < drawRange.count; i += 3) {
    const length = a.aWall.getY(i), height = a.aWall.getZ(i);
    if (!length) continue;
    // Worker emits each full rectangular wall as two adjacent triangles.
    out.walls++;
    for (const j of [i, i + 1, i + 2, i + 3, i + 4, i + 5]) {
      const u = a.aWall.getX(j), y = a.position.getY(j) - a.aY0.getX(j);
      if (a.aWall.getY(j) !== length || a.aWall.getZ(j) !== height || (u !== 0 && u !== length) || Math.min(Math.abs(y), Math.abs(y - height)) > 1e-3 || Math.abs(a.normal.getY(j)) > 1e-3) out.invalid++;
    }
    i += 3;
    const plinth = height > 4.5 ? 0.85 : 0.35;
    const usable = height - plinth - 0.45;
    if (length < 1.2 || usable < 1.6) continue;
    const red = a.color.getX(i), zone = Math.floor(red / 16), code = Math.floor((red % 16) / 2);
    const floorTarget = [3.4, 3.6, 3.2, 3.1, 3.1, 3.2][code];
    const grids = [];
    // Use the widest opening per style, including the outside edge of a Venetian frame.
    if (code === 1) grids.push([1.6, 0.8, 0.86]);
    if (code === 2) grids.push([2.8, 0.42, 0.76]);
    if (code === 3) grids.push([2.2, 0.6, 0.85]);
    if (code === 5) grids.push([3, 0.3, 0.68]);
    if (zone === 1) grids.push([2.4, 0.86, 0.9, true]);
    if (zone === 3) grids.push([3.6, 0.62, 0.86, true]);
    for (const [targetBay, openingWidth, upperFraction, firstFloor] of grids) {
      const floors = Math.max(1, Math.round(usable / (floorTarget * (zone === 3 ? 1.3 : 1))));
      const bays = Math.max(1, Math.round((length - 0.4) / targetBay));
      const right = 0.2 + (bays - 0.5 + openingWidth / 2) * (length - 0.4) / bays;
      const top = plinth + ((firstFloor ? 0 : floors - 1) + upperFraction) * usable / floors;
      if (!(right < length - 0.2 && top < height - 0.45)) out.clips++;
      out.openingGrids++; floorCounts.add(floors); bayCounts.add(bays);
    }
  }
  return { ...out, floorCounts: floorCounts.size, bayCounts: bayCounts.size, mode: view.mode, pose: view.pose, eyeHeight: view.pose.y - Math.max(view.groundAt(view.pose.x, view.pose.z), 0) };
});
check('g1-browser-fitted-windows', 'rendered wall buffers fit multiple whole floor and bay counts with no opening extent crossing the eave or corner', facade.mode === 'explore' && Math.abs(facade.eyeHeight - 1.7) < 0.01 && facade.openingGrids > 0 && facade.invalid === 0 && facade.clips === 0 && facade.floorCounts > 1 && facade.bayCounts > 1, facade);
await shot('reboot-01-g2-adaptive-windows-explore.png', { seed, dna: 'chicago + venice + santorini', view: 'explore', subject: 'G1 fitted facade grid close-up (Venice), agents on, Debug Flow off' });

// ---- 2. City View: agents moving + Debug Particle Layer ON ----
await E(([a, b]) => { __reboot.setView('city', true); __reboot.view.setOrbit({ target: { x: b.x + (a.x - b.x) * 0.12, z: b.z + (a.z - b.z) * 0.12 }, yaw: 0.35, pitch: -0.95, dist: 520 }, 0); }, [chicago, venice]); await wait(600);
const snap = () => E(() => __reboot.agents()); const s0 = await snap();
await p.keyboard.press('p'); await wait(1500);
const flowOn = await E(() => ({ pressed: document.getElementById('flowBtn').getAttribute('aria-pressed'), stats: __reboot.flow() }));
const t1 = await snap(); await wait(3000); const t2 = await snap();
await E(() => document.getElementById('stats').scrollIntoView({ block: 'end' }));
const hud = await E(() => {
  const stats = document.getElementById('stats'); const panel = document.getElementById('panel');
  const s = stats.getBoundingClientRect(), b = panel.getBoundingClientRect();
  return { visible: s.top >= b.top && s.bottom <= b.bottom, text: stats.innerText };
});
check('g2-browser-live-hud', 'live agent telemetry is visible in the scrolled city panel', hud.visible && /agents \d+ .*yields \d+.*step p95/s.test(hud.text), hud);
await shot('reboot-01-g2-agents-and-debug-particles.png', { seed, dna: 'chicago + venice + santorini', view: 'city', subject: 'agents on the built street / canal graph + Debug Particle Layer (P) ON', agents: t2, flow: flowOn.stats });
check('g2-browser-agents', 'agents move on the committed graph and telemetry changes between frames', t2 && t2.total > 50 && t2.moving > t2.total / 2 && t2.yields > s0.yields && t2.states.canal > 0, { s0, t1: t1 && { total: t1.total, states: t1.states }, t2 });
check('g2-browser-flow', 'Debug Flow toggles ON with P and draws slope, DNA-gradient and frontier-pull particles', flowOn.pressed === 'true' && flowOn.stats?.particles > 500 && flowOn.stats.dna > 0 && flowOn.stats.frontier > 0, flowOn);
check('g2-browser-scatter', 'scatter shows rocks / bushes on revealed non-urban land, none above 33 deg', counts.scatter?.visible > 0 && counts.scatter.visibleMaxSlopeDeg <= 33, counts.scatter);
out.frame = await E(() => { const f = __reboot.view.frames.slice(-300).map(x => x[0]).sort((a, b) => a - b); return { n: f.length, p50: f[Math.floor(f.length / 2)], p95: f[Math.floor(f.length * 0.95)] }; });
await p.locator('#directive').selectOption('green');
const green = await E(() => {
  const { S, flow } = __reboot;
  return { count: flow().frontier, expected: S.frontier.reduce((n, f) => n + 1 + Math.round(f.fit.green / 25), 0) };
});
check('g2-browser-flow-directive', 'the active particle layer uses the selected directive without another growth wave', green.count === green.expected && green.count !== flowOn.stats.frontier, green);
await p.locator('#directive').selectOption('balanced');
await p.keyboard.press('p'); await wait(300); const off = await E(() => ({ pressed: document.getElementById('flowBtn').getAttribute('aria-pressed'), flow: !!__reboot.view.flow }));
check('g2-browser-flow-off', 'P again turns the Debug Particle Layer off (default map stays pure)', off.pressed === 'false' && !off.flow, off);
const sizes = [];
for (const width of [1024, 768, 390]) {
  await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await p.locator('#flowBtn').click();
  sizes.push(await E(() => {
    const { width, height } = __reboot.view.canvas.getBoundingClientRect();
    return { viewport: innerWidth, width, height, documentWidth: document.documentElement.scrollWidth, flow: !!__reboot.view.flow };
  }));
  await p.locator('#flowBtn').click();
}
check('g2-browser-responsive', 'canvas and Debug Flow stay usable at narrower viewport widths', sizes.every(s => s.width === s.viewport && s.documentWidth === s.viewport && s.height > 0 && s.flow), sizes);
await p.locator('#flowBtn').click();
await p.getByRole('button', { name: 'New world' }).click();
await p.waitForFunction(() => __reboot.S.ready && __reboot.S.origins.length === 0 && __reboot.flow()?.particles === 0);
check('g2-browser-flow-reset', 'a new unknown world clears old particles and keeps the enabled toggle in sync', await pressed('flowBtn') === 'true' && await E(() => !__reboot.view.flow && __reboot.agents().total === 0));
out.webgl = await E(() => { const v = __reboot.view, gl = v.renderer.getContext(); return { renderer: v.rendererName(), error: gl.getError(), contextLost: gl.isContextLost(), programs: v.renderer.info.programs.length, failedPrograms: v.renderer.info.programs.filter(p => p.diagnostics?.runnable === false).length }; });
check('g2-browser-errors', '0 console, page or WebGL errors', out.errors.length === 0 && out.webgl.error === 0 && !out.webgl.contextLost && out.webgl.failedPrograms === 0, { errors: out.errors, ...out.webgl });
} finally {
  await browser.close();
}
const pass = out.checks.filter(c => c.pass).length; out.summary = `${pass}/${out.checks.length}`; console.log(out.summary, JSON.stringify(out.frame));
writeFileSync(`${EV}/browser-g2.json`, JSON.stringify(out, null, 1)); process.exit(pass === out.checks.length ? 0 : 1);
