// PART 03 live capture: records REBOOT-01 on the already running dev server (http://127.0.0.1:4480) with a CDP
// screencast. One continuous session on seed 6202, then three more seeded islands for the archipelago.
// The app is driven through its own UI (World Seed form, City Cards drag / snap / double-click, Auto-Grow, Zones,
// Debug Flow, Convert All to City (DNA), Archive Island & Next, Archipelago atlas) and the window.__reboot debug API
// (camera, view mode, shader mode). Display-only CSS makes the stage full screen for cinematic shots.
// Usage: node scripts/video/seg03/capture.mjs [--probe]
//   --probe  sparse frames (about one per second) into <WORK>/probe/ for framing review; writes preflight.json
//   default  full screencast into <WORK>/frames/<shot>/ (index.json per shot) and <WORK>/capture.json
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { TL, WORK, log, sleep } from './lib.mjs';

const BASE = 'http://127.0.0.1:4480/experiments/reboot-01/index.html';
const SEED = 6202;
const probe = process.argv.includes('--probe');
const out = path.join(WORK, probe ? 'probe' : 'frames');
const proofFile = path.join(WORK, 'preflight.json');
if (!probe) assert.ok(fs.existsSync(proofFile), 'Run --probe before capture');
fs.mkdirSync(out, { recursive: true });
const DEG = Math.PI / 180;
// Other islands of the archipelago: each a new World Seed with its own DNA mix (seeds known to found from SEG01).
const ISLANDS = [
  { id: 'isl-grid', seed: 6203, dnas: ['chicago', 'manhattan', 'barcelona'], label: 'Grid' },
  { id: 'isl-canal', seed: 6209, dnas: ['amsterdam', 'venice', 'kyoto'], label: 'Canal' },
  { id: 'isl-hill', seed: 6206, dnas: ['lisbon', 'santorini', 'fez'], label: 'Hillside' },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const errors = [], report = { url: `${BASE}?seed=${SEED}&weather=clear`, seed: SEED, capturedAt: new Date().toISOString(), shots: {} };
page.on('pageerror', error => { errors.push(error.message); log('pageerror', error.message); });
let recording = null;
cdp.on('Page.screencastFrame', event => {
  cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {});
  if (!recording) return;
  const t = event.metadata.timestamp;
  if (recording.frames.length && t - recording.frames.at(-1).t < (probe ? 0.9 : 0.022)) return;
  const file = `${String(recording.frames.length).padStart(5, '0')}.jpg`;
  fs.writeFileSync(path.join(recording.dir, file), Buffer.from(event.data, 'base64'));
  recording.frames.push({ file, t });
});

// ---------- app helpers ----------
const R = fn => page.evaluate(fn);
const idle = (ms = 180000) => page.waitForFunction(() => window.__reboot.idle(), null, { timeout: ms });
const counts = () => R(() => ({ blocks: window.__reboot.S.blocks.length, frontier: window.__reboot.S.frontier.length }));
const viewMode = mode => page.evaluate(mode => window.__reboot.setView(mode), mode);
const orbit = (o, ms = 0) => page.evaluate(({ o, ms }) => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw, pitch: o.pitch * Math.PI / 180, dist: o.dist }, ms), { o, ms });
// smooth camera move driven in the page (keeps running while the worker computes); resolves when done
const glide = (to, ms, linear = false) => page.evaluate(({ to, ms, linear }) => new Promise(res => {
  const v = window.__reboot.view, a = v.orbit, from = { x: a.target.x, z: a.target.z, yaw: a.yaw, pitch: a.pitch, dist: a.dist };
  const goal = { x: to.x ?? from.x, z: to.z ?? from.z, yaw: to.yaw ?? from.yaw, pitch: to.pitch != null ? to.pitch * Math.PI / 180 : from.pitch, dist: to.dist ?? from.dist };
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms), e = linear ? k : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const L = key => from[key] + (goal[key] - from[key]) * e;
    v.setOrbit({ target: { x: L('x'), z: L('z') }, yaw: L('yaw'), pitch: L('pitch'), dist: L('dist') }, 0);
    if (k < 1) requestAnimationFrame(step); else res();
  };
  step();
}), { to, ms, linear });
const clickId = id => page.evaluate(id => document.getElementById(id).click(), id);
const pressed = id => page.evaluate(id => document.getElementById(id)?.getAttribute('aria-pressed') === 'true', id);
async function toggle(id, on) { if ((await pressed(id)) !== on) await clickId(id); }
const closeTrace = () => R(() => { const d = document.getElementById('debugLayer'); if (d && !d.hidden) document.getElementById('debugClose')?.click(); });
const full = on => page.evaluate(on => { document.body.classList.toggle('review-film', on); window.dispatchEvent(new Event('resize')); }, on);
const clean = on => page.evaluate(on => document.body.classList.toggle('review-clean', on), on);
const at = ({ x, z }) => page.evaluate(({ x, z }) => window.__reboot.worldToScreen(x, z), { x, z });
const move = ({ x, y }, steps = 1) => page.mouse.move(x, y, { steps });

async function shot(name, action) {
  log('shot', name);
  const dir = path.join(out, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  recording = { dir, frames: [] };
  const t0 = Date.now();
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const extra = await action();
  await sleep(90);
  const capture = recording;
  recording = null;
  await cdp.send('Page.stopScreencast');
  assert.ok(capture.frames.length >= (probe ? 2 : 18), `Too few live frames for ${name}`);
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(capture.frames));
  report.shots[name] = { frames: capture.frames.length, wallMs: Date.now() - t0, ...(extra ?? {}) };
  log(name, capture.frames.length, 'frames', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
async function openWorld(seed, weather = 'clear') {
  const response = await page.goto(`${BASE}?seed=${seed}&weather=${weather}`);
  assert.equal(response.status(), 200);
  await page.waitForFunction(s => window.__reboot?.S?.ready && window.__reboot.S.seed === s, seed, { timeout: 90000 });
  await R(() => {
    document.getElementById('guideClose')?.click();
    const sound = document.getElementById('soundBtn');
    if (sound.getAttribute('aria-pressed') === 'true') sound.click();
    document.getElementById('debugClose')?.click();
  });
}
// one City Card gesture: press on the card, carry the ghost over the visited cells (each must report the expected
// validity), release; then the real double-click on the placed ghost founds the city
async function drag(dna, visits) {
  const card = page.locator(`.card[data-dna="${dna}"] .card-front`);
  await card.scrollIntoViewIfNeeded();
  const b = await card.boundingBox();
  assert.ok(b, `Missing ${dna} card`);
  await move({ x: b.x + b.width * 0.4, y: b.y + b.height * 0.5 }, 6);
  await page.mouse.down();
  for (const { cell, valid, hold, steps = 14 } of visits) {
    const screen = await at(cell);
    assert.ok(screen.visible, `${dna} cell off screen`);
    await move(screen, steps);
    await page.waitForFunction(({ dna, cell, valid }) => {
      const g = window.__reboot.S.drag?.ghost;
      return g?.dna === dna && g.gx === cell.gx && g.gy === cell.gy && g.ok === valid;
    }, { dna, cell, valid }, { timeout: 5000 });
    await sleep(hold);
  }
  await page.mouse.up();
}
async function found(dna, cell) {
  const point = await at(cell);
  await page.mouse.dblclick(point.x, point.y, { delay: 55 });
  await page.waitForFunction(dna => window.__reboot.S.origins.some(o => o.dna === dna), dna, { timeout: 90000 });
  assert.equal(await page.locator(`.card.used[data-dna="${dna}"]`).count(), 1);
}
// founding without the card gesture (off camera, other islands): the same ghost + Enter path the app offers
async function quickFound(dna, c) {
  const n0 = await R(() => window.__reboot.S.origins.length);
  await page.evaluate(({ dna, c }) => { window.__reboot.S.ghosts.set(dna, { dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z, ok: true }); document.activeElement?.blur?.(); }, { dna, c });
  await page.keyboard.press('Enter');
  const ok = await page.waitForFunction(n => window.__reboot.S.origins.length > n, n0, { timeout: 30000 }).then(() => true, () => false);
  await page.evaluate(d => window.__reboot.S.ghosts.delete(d), dna);
  if (ok) await idle();
  return ok;
}
// valid cell for a DNA farthest from all existing origins (spreads the five cities over the island)
const spreadCell = dna => page.evaluate(dna => {
  const R = window.__reboot, O = R.S.origins; let best = null;
  for (const c of R.validCells(dna)) {
    const d = O.length ? Math.min(...O.map(o => Math.hypot(o.x - c.x, o.z - c.z))) : -Math.hypot(c.x - 2304, c.z - 2304);
    const score = d + (c.land ?? 0) * 150;
    if (!best || score > best.score) best = { ...c, score };
  }
  return best;
}, dna);
async function convertAll(limitMs = 240000) {
  const t0 = Date.now(); let last = -1;
  while (Date.now() - t0 < limitMs) {
    await clickId('fillIslandBtn');
    await page.waitForFunction(() => /^Island converted/.test(document.getElementById('status')?.textContent ?? ''), null, { timeout: limitMs }).catch(() => {});
    await R(() => { document.getElementById('status').textContent = ''; });
    await idle(); await closeTrace();
    const s = await counts();
    if (!s.frontier || s.blocks === last) break;
    last = s.blocks;
  }
  return counts();
}

try {
  await openWorld(SEED);
  await page.addStyleTag({ content: `
    #reviewCursor{position:fixed;top:0;left:0;z-index:400;pointer-events:none;width:16px;height:16px;
      border:2px solid #f6f4ee;border-radius:50%;box-shadow:0 0 0 2px #1a1d1f;transform:translate(-40px,-40px)}
    #reviewCursor.pressed{background:#41583c}
    body.review-film #app{position:static!important}
    body.review-film #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:200!important}
    body.review-film #reviewCursor{visibility:hidden}
    body.review-film #stage .hlabel, body.review-film #stage .harbor-label{display:none!important}
    body.review-film .map-hud{z-index:260!important;pointer-events:none!important}
    body.review-film .map-hud > :not(.map-legends){visibility:hidden!important}
    body.review-film .map-legends{position:fixed!important;top:26px!important;right:30px!important;left:auto!important;bottom:auto!important;transform:scale(1.35)!important;transform-origin:top right!important}
    body.review-clean #stage .olabel{display:none!important}
  ` });
  await R(() => {
    const cursor = document.createElement('div');
    cursor.id = 'reviewCursor';
    document.body.append(cursor);
    addEventListener('pointermove', e => { cursor.style.transform = `translate(${e.clientX - 8}px,${e.clientY - 8}px)`; });
    addEventListener('pointerdown', () => cursor.classList.add('pressed'));
    addEventListener('pointerup', () => cursor.classList.remove('pressed'));
    // shader clock used by the construction shaders; the genesis shot slows it so each stage reads on screen
    const view = window.__reboot.view;
    window.reviewClock = { value: view.now(), wall: performance.now(), rate: 1 };
    view.now = () => { const c = window.reviewClock; return c.value + (performance.now() - c.wall) * c.rate / 1000; };
  });
  const clock = (rate, age = null) => page.evaluate(({ rate, age }) => {
    const c = window.reviewClock, value = age === null ? window.__reboot.view.now() : c.found + age;
    Object.assign(c, { value, wall: performance.now(), rate });
  }, { rate, age });

  // Manhattan: valid cell nearest the island centre plus the nearest visibly invalid cell (for the refused snap)
  await orbit({ x: 2304, z: 2304, yaw: 0, pitch: -89, dist: 7650 });
  await sleep(1400);
  const choose = await R(async () => {
    const { placementCheck } = await import('/experiments/reboot-01/core/world.js');
    const { GRID, GRID_N } = await import('/experiments/reboot-01/core/terrain.js');
    const Rb = window.__reboot, { S } = Rb;
    const m = Rb.validCells('manhattan').sort((a, b) => Math.hypot(a.x - 2304 + 500, a.z - 2304) - Math.hypot(b.x - 2304 + 500, b.z - 2304))[0];
    const invalid = [];
    for (let gy = 0; gy < GRID_N; gy++) for (let gx = 0; gx < GRID_N; gx++) {
      const p = { gx, gy, x: (gx + 0.5) * GRID, z: (gy + 0.5) * GRID };
      const r = placementCheck(S.T, [], 'manhattan', gx, gy);
      if (!r.ok && Rb.worldToScreen(p.x, p.z).visible) invalid.push({ ...p, reason: r.reason });
    }
    invalid.sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z));
    return { m, invalid: invalid[0], blocks: S.blocks.length };
  });
  assert.equal(choose.blocks, 0);
  assert.ok(choose.m && choose.invalid?.reason);
  const M = choose.m;
  report.manhattan = choose;

  // §1 Compose the World: World Seed field, Manhattan card drag with a refused cell, snap, double-click found
  await shot('compose', async () => {
    const seed = await page.locator('#seed').boundingBox();
    await move({ x: 980, y: 600 });
    await sleep(350);
    await move({ x: seed.x + seed.width * 0.6, y: seed.y + seed.height * 0.5 }, 18);
    await sleep(900);
    await drag('manhattan', [{ cell: M, valid: true, hold: 520 }, { cell: choose.invalid, valid: false, hold: 620 }, { cell: M, valid: true, hold: 420 }]);
    await sleep(280);
    await clock(0);
    await found('manhattan', M);
    await R(() => { window.reviewClock.found = window.__reboot.view.now(); });
    await closeTrace();
    await sleep(450);
  });
  await idle();

  // §2 Urban Genesis: construction shaders replayed at a readable rate (terrain -> roads -> blocks/parcels -> extrusion)
  await full(true); await clean(true);
  await R(() => { const l = window.__reboot.view.overlay.getObjectByName('frontier'); if (l) l.visible = false; window.__reboot.view.gridOn = false; });
  await orbit({ x: M.x, z: M.z, yaw: -0.35, pitch: -80, dist: 1040 });
  await sleep(350);
  report.genesis = await R(() => { const { S, view } = window.__reboot; return { blocks: S.blocks.length, roads: S.roadLines.length, footprintBins: S.foot.size, pools: view.vertices() }; });
  assert.ok(report.genesis.roads && report.genesis.footprintBins);
  await shot('genesis', async () => {
    await clock(0.31, 0.02); await sleep(1900);
    await clock(0.25, 0.75); await sleep(1100);
    await clock(0.12, 1.30); await sleep(1000);
    await clock(0.10, 1.57); await sleep(1200);
    await clock(0.55, 1.78);
    await orbit({ x: M.x, z: M.z, yaw: 0.12, pitch: -40, dist: 860 }, 3000);
    await sleep(3200);
    await clock(1, 4);
  });
  await R(() => { const l = window.__reboot.view.overlay.getObjectByName('frontier'); if (l) l.visible = true; window.__reboot.view.gridOn = true; });
  await full(false); await clean(false);

  // §3 Five DNAs: Venice, Kyoto, Paris and Santorini dragged in and double-click founded on the world map
  await viewMode('world');
  await orbit({ x: 2304, z: 2304, yaw: 0, pitch: -89, dist: 7650 });
  await sleep(900);
  const founded = [{ dna: 'manhattan', gx: M.gx, gy: M.gy, x: M.x, z: M.z }];
  await shot('found', async () => {
    for (const dna of ['venice', 'kyoto', 'paris', 'santorini']) {
      const c = await spreadCell(dna);
      assert.ok(c, `No valid cell for ${dna}`);
      await drag(dna, [{ cell: c, valid: true, hold: 160, steps: 10 }]);
      await sleep(120);
      await found(dna, c);
      await closeTrace();
      founded.push({ dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z });
    }
    await idle(); await closeTrace();
    // settle on the five founded cities (the terrain pass after the last founding redraws for a moment)
    await glide({ dist: 7300 }, 1300);
    await sleep(700);
  });
  report.origins = founded;
  log('origins', JSON.stringify(founded.map(o => [o.dna, o.gx, o.gy])));

  // full-screen cinematic look: Painterly shader, Atmosphere on (clouds, cloud shadows, mist), agents on
  await page.evaluate(() => { window.__reboot.setVizMode('painterly'); });
  await toggle('atmoBtn', true); await toggle('agentsBtn', true);
  await viewMode('city');
  await full(true);
  const islandCam = { x: 2304, z: 2304, yaw: -35 * DEG, pitch: -50, dist: 7000 };
  await orbit(islandCam);
  await sleep(1500);
  // Auto-Grow: a wave every 0.35 sim-seconds, all five cities spread at once
  await shot('grow', async () => {
    const t0 = Date.now(), samples = [await counts()];
    const cam = glide({ yaw: islandCam.yaw + 0.42, dist: 4700, pitch: -44 }, 34000, true);
    await toggle('auto', true);
    while (Date.now() - t0 < 34000) {
      await sleep(1000); await closeTrace();
      const s = await counts(); samples.push(s);
      if (s.blocks > 1500 || !s.frontier) break;
    }
    await toggle('auto', false);
    await cam; await idle();
    samples.push(await counts());
    return { samples };
  });
  await closeTrace();

  // §4 Reading the Fields: Zones (frontier tinted by zone), DNA Blend (influence field), Debug Flow (slope, gradient, pull)
  // Zones tint frontier blocks only, and Debug Flow draws 2-7 px points (2600 / camera distance): frame them close.
  const fieldTargets = await R(() => {
    const { S } = window.__reboot, F = S.frontier;
    const dense = F.map(f => ({ x: f.cx, z: f.cz, n: F.filter(g => Math.hypot(g.cx - f.cx, g.cz - f.cz) < 700).length })).sort((a, b) => b.n - a.n)[0];
    const steep = F.filter(f => S.origins.some(o => Math.hypot(o.x - f.cx, o.z - f.cz) < 1200)).map(f => ({ x: f.cx, z: f.cz, slope: f.slopeDeg ?? 0 }))
      .sort((a, b) => b.slope - a.slope)[0];
    return { dense, steep, frontier: F.length };
  });
  assert.ok(fieldTargets.dense && fieldTargets.steep, 'No frontier left to show Zones / Debug Flow');
  report.fieldTargets = fieldTargets;
  const fieldCam = { x: 2304, z: 2304, yaw: islandCam.yaw + 0.42, pitch: -58, dist: 5200 };
  const Z = fieldTargets.dense;
  await orbit({ x: Z.x, z: Z.z, yaw: fieldCam.yaw - 0.1, pitch: -56, dist: 2300 });
  await shot('zones', async () => {
    await toggle('zones', true);
    const cam = glide({ yaw: fieldCam.yaw + 0.08, dist: 1750, pitch: -50 }, 5600, true);
    for (let i = 0; i < 3; i++) { await page.evaluate(a => { window.__reboot.S.macro.anchor = a; }, { x: Z.x, z: Z.z }); await clickId('wave'); await idle(); await closeTrace(); }
    await cam;
    await toggle('zones', false);
  });
  await orbit({ ...fieldCam, dist: 4600 });
  await shot('blend', async () => {
    await page.evaluate(() => window.__reboot.setVizMode('dna'));
    assert.equal(await R(() => window.__reboot.vizMode()), 'dna');
    await glide({ yaw: fieldCam.yaw + 0.24, dist: 4000, pitch: -62 }, 4200, true);
    await page.evaluate(() => window.__reboot.setVizMode('painterly'));
  });
  const FL = fieldTargets.steep;
  await orbit({ x: FL.x, z: FL.z, yaw: fieldCam.yaw + 0.3, pitch: -50, dist: 720 });
  await shot('flow', async () => {
    await toggle('flowBtn', true);
    await sleep(400);
    await glide({ yaw: fieldCam.yaw + 0.62, dist: 470, pitch: -44 }, 5400, true);
    report.flow = await R(() => window.__reboot.flow());
    await toggle('flowBtn', false);
  });

  // §5 Explore Across Scales. World: Convert All to City (DNA) completes the island under the clouds
  await viewMode('world');
  await orbit({ x: 2304, z: 2304, yaw: 0.2, pitch: -72, dist: 7600 });
  await sleep(800);
  await shot('world', async () => {
    const cam = glide({ yaw: -0.18, pitch: -64, dist: 6600 }, 30000, true);
    const done = await convertAll(200000);
    await cam; await sleep(400);
    return { done };
  });
  report.island = await R(() => { const S = window.__reboot.S, by = {}; for (const b of S.blocks) by[b.dna ?? '?'] = (by[b.dna ?? '?'] ?? 0) + 1; return { blocks: S.blocks.length, by, trees: S.urbanTrees.length, hash: S.hash }; });
  log('island', JSON.stringify(report.island));

  // City: a Venice canal waterfront, then the Manhattan skyline beside a park
  const targets = await R(() => {
    const Rb = window.__reboot, { S } = Rb, sim = Rb.agentSystem();
    const city = (dna, filter) => S.blocks.filter(b => b.dna === dna && b.stats?.buildings && filter(b));
    const boats = sim?.agents.filter(a => a.mode === 2) ?? [];
    const near = (b, list, r) => list.filter(a => Math.hypot(a.x - b.cx, a.z - b.cz) < r).length;
    const ven = city('venice', () => true).map(b => ({ x: b.cx, z: b.cz, score: near(b, boats, 260) * 3 + near(b, S.blocks.filter(q => q.dna === 'venice'), 220) * 0.2 }))
      .sort((a, b) => b.score - a.score)[0];
    const man = city('manhattan', () => true).map(b => ({ x: b.cx, z: b.cz, h: b.stats.maxH ?? b.stats.height ?? 0,
      score: S.blocks.filter(q => q.dna === 'manhattan' && Math.hypot(q.cx - b.cx, q.cz - b.cz) < 260).length + (S.blocks.some(q => q.type === 'park' && Math.hypot(q.cx - b.cx, q.cz - b.cz) < 240) ? 8 : 0) }))
      .sort((a, b) => b.score - a.score)[0];
    return { ven, man, boats: boats.length, agents: Rb.agents() };
  });
  assert.ok(targets.ven && targets.man, 'Missing Venice or Manhattan fabric for City View');
  report.cityTargets = targets;
  log('city targets', JSON.stringify(targets));
  await viewMode('city');
  await orbit({ x: targets.ven.x, z: targets.ven.z, yaw: -0.9, pitch: -38, dist: 720 });
  await sleep(1600);
  await shot('city-venice', async () => { await glide({ yaw: -0.35, pitch: -27, dist: 520 }, 5200); });
  await orbit({ x: targets.man.x, z: targets.man.z, yaw: 0.6, pitch: -22, dist: 820 });
  await sleep(1600);
  await shot('city-manhattan', async () => { await glide({ yaw: 1.15, pitch: -31, dist: 640 }, 5200); });

  // Explore: eye height on built streets with pedestrians and traffic, then a canal bank with boats
  await clean(true);
  await viewMode('explore');
  await idle();
  const ground = (p, yaw, lift = 1.7) => page.evaluate(({ x, z, yaw, lift }) => {
    const Rb = window.__reboot;
    Rb.view.transition({ x, z, yaw, pitch: -1.5 * Math.PI / 180, y: Rb.walkSurfaceAt(x, z) + lift }, 1, 'film eye height');
  }, { ...p, yaw, lift });
  const pickTraffic = () => page.waitForFunction(() => {
    const Rb = window.__reboot, sim = Rb.agentSystem();
    const cars = sim.agents.filter(a => a.mode === 1 && a.v > 1.8), people = sim.agents.filter(a => a.mode === 0);
    const options = cars.flatMap(car => {
      const edge = sim.edges[car.e];
      if (![1, 2, 3].includes(edge.k) || edge.len - car.s < 19) return [];
      const [dx, dz] = car.dir === 0 ? [edge.tx, edge.tz] : [-edge.tx, -edge.tz];
      const start = sim.nodes[car.dir === 0 ? edge.a : edge.b], d = car.s + 17;
      const x = start.x + dx * d - dz * edge.w * 0.2, z = start.z + dz * d + dx * edge.w * 0.2;
      const seen = people.filter(p => { const f = -(p.x - x) * dx - (p.z - z) * dz; return f > 5 && f < 70 && Math.abs((p.x - x) * dz - (p.z - z) * dx) < f * 0.7; }).length;
      const urban = Rb.S.blocks.filter(b => b.stats?.buildings > 0 && Math.hypot(b.cx - x, b.cz - z) < 70).length;
      return [{ x, z, yaw: Math.atan2(-dx, dz), people: seen, urban, dna: Rb.S.blocks.find(b => Math.hypot(b.cx - x, b.cz - z) < 70)?.dna }];
    }).filter(p => p.urban >= 3 && p.people > 0 && Rb.groundAt(p.x, p.z) >= 0);
    return options.sort((a, b) => (b.people * 3 + b.urban) - (a.people * 3 + a.urban))[0] ?? null;
  }, null, { timeout: 15000 }).then(h => h.jsonValue());
  const pickBoat = () => page.waitForFunction(() => {
    const Rb = window.__reboot, sim = Rb.agentSystem();
    const boats = sim.agents.filter(a => a.mode === 2 && a.v > 0.8);
    const options = boats.flatMap(boat => {
      const edge = sim.edges[boat.e];
      if (edge.len - boat.s < 40) return [];
      const [dx, dz] = boat.dir === 0 ? [edge.tx, edge.tz] : [-edge.tx, -edge.tz];
      const start = sim.nodes[boat.dir === 0 ? edge.a : edge.b], d = boat.s + 26;
      // on the channel centreline ahead of the boat (a water-level camera), looking back at it along the canal
      const x = start.x + dx * d, z = start.z + dz * d;
      const others = boats.filter(b => Math.hypot(b.x - x, b.z - z) < 120).length;
      const urban = Rb.S.blocks.filter(b => b.stats?.buildings > 0 && Math.hypot(b.cx - x, b.cz - z) < 90).length;
      return [{ x, z, yaw: Math.atan2(-dx, dz), boats: others, urban, straight: edge.len }];
    }).filter(p => p.urban >= 3);
    return options.sort((a, b) => (b.boats * 4 + b.urban + Math.min(b.straight, 120) * 0.05) - (a.boats * 4 + a.urban + Math.min(a.straight, 120) * 0.05))[0] ?? null;
  }, null, { timeout: 15000 }).then(h => h.jsonValue(), () => null);
  const street = await pickTraffic();
  report.explore = { street, agents: await R(() => window.__reboot.agents()) };
  await ground(street, street.yaw); await idle();
  await shot('explore', async () => {
    await sleep(2400);
    const boat = await pickBoat();
    report.explore.boat = boat;
    if (boat) { await ground(boat, boat.yaw, 3.2); await idle(); await sleep(2400); }
    const street2 = await pickTraffic();
    report.explore.street2 = street2;
    await ground(street2, street2.yaw); await idle();
    await sleep(2200);
  });
  assert.equal(await R(() => window.__reboot.view.mode), 'explore');

  // §7 final statement on this island (captured before it is archived): a grand sweep in City View
  await clean(false);
  await viewMode('city');
  await orbit({ x: 2304, z: 2304, yaw: 0.9, pitch: -30, dist: 5400 });
  await sleep(1800);
  await shot('final', async () => { await glide({ yaw: 1.32, pitch: -36, dist: 4700 }, 7000, true); });
  report.cameraOnlyHash = await R(() => window.__reboot.S.hash);
  assert.equal(report.cameraOnlyHash, report.island.hash, 'Camera moves changed the world');

  // §6 Archipelago: archive this island, then three more World Seeds, each grown from its own DNA mix
  await full(false);
  await clickId('archiveBtn');
  await page.waitForFunction(s => window.__reboot.S.ready && window.__reboot.S.seed !== s && /Archived Island/.test(document.getElementById('status')?.textContent ?? ''), SEED, { timeout: 90000 });
  report.islands = [];
  for (const isl of ISLANDS) {
    await full(false);
    await page.locator('#seed').fill(String(isl.seed));
    await page.locator('#seed').press('Enter');
    await page.waitForFunction(s => window.__reboot.S.ready && window.__reboot.S.seed === s && window.__reboot.idle(), isl.seed, { timeout: 90000 });
    await closeTrace();
    const placed = [];
    for (const dna of isl.dnas) { const c = await spreadCell(dna); if (c && await quickFound(dna, c)) placed.push(dna); await closeTrace(); }
    assert.ok(placed.length >= 2, `${isl.id}: only ${placed.join(',')} founded`);
    const done = await convertAll(200000);
    const census = await R(() => { const S = window.__reboot.S, by = {}; for (const b of S.blocks) by[b.dna ?? '?'] = (by[b.dna ?? '?'] ?? 0) + 1; return { blocks: S.blocks.length, by, hash: S.hash }; });
    await viewMode('city'); await toggle('atmoBtn', true); await full(true); await clean(false);
    const yaw = [0.5, -0.7, 2.2][report.islands.length];
    await orbit({ x: 2304, z: 2304, yaw, pitch: -44, dist: 6400 });
    await sleep(2200);
    await shot(isl.id, async () => { await glide({ yaw: yaw + 0.3, pitch: -40, dist: 5600 }, 4600, true); });
    report.islands.push({ ...isl, founded: placed, done, census });
    log(isl.id, JSON.stringify(census));
    await full(false);
    await clickId('archiveBtn');
    await page.waitForFunction(s => window.__reboot.S.ready && window.__reboot.S.seed !== s && /Archived Island/.test(document.getElementById('status')?.textContent ?? ''), isl.seed, { timeout: 90000 });
  }
  // the app's Archipelago World Atlas: every charted island and its city DNAs
  await sleep(800);
  await shot('atlas', async () => {
    const btn = await page.locator('#atlasBtn').boundingBox();
    await move({ x: btn.x + btn.width / 2, y: btn.y + btn.height / 2 }, 12);
    await sleep(300);
    await page.mouse.click(btn.x + btn.width / 2, btn.y + btn.height / 2);
    await page.waitForSelector('#atlasModal:not([hidden])');
    await sleep(900);
    const grid = await page.locator('#atlasGrid').boundingBox();
    await move({ x: grid.x + grid.width * 0.3, y: grid.y + grid.height * 0.45 }, 20);
    await sleep(900);
    await move({ x: grid.x + grid.width * 0.72, y: grid.y + grid.height * 0.5 }, 24);
    await sleep(1100);
    return { atlas: await R(() => document.getElementById('atlasBtn').textContent.trim()) };
  });
  report.atlas = report.shots.atlas.atlas;
  report.pageErrors = errors;
  assert.deepEqual(errors, []);
  const missing = TL.shots.filter(s => !report.shots[s.id]).map(s => s.id);
  assert.deepEqual(missing, [], `Timeline shots without a capture: ${missing.join(', ')}`);
  fs.writeFileSync(probe ? proofFile : path.join(WORK, 'capture.json'), JSON.stringify(report, null, 2));
  log(probe ? 'Probe PASS' : 'Capture PASS');
} finally {
  await browser.close();
}
