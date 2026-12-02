// REBOOT-01 MOUNTAIN-01 + CITY-API capture: headless Edge on a temporary Vite port (never 4480), 1440 x 900.
// 1. Re-records evidence/browser-world-6202.json and -6203.json (terrain.js now raises seeded alpine massifs, so the old
//    fixtures no longer replay) with the recipes of capture-reboot-01-island-fix.mjs, and replays both in Node.
// 2. Seed 6202: registers "Zermatt (Alpine)" through window.__reboot.registerCity(spec) and "Zurich" through the
//    + Custom City dialog (simple fields), founds Zermatt on the steepest valid flank near the highest massif plus Lisbon,
//    Manhattan and Venice by dragging their cards, grows waves, checks the compass dial stays centred at several yaws, and
//    captures one oblique After view (mountains, contours, rock / snow, cities, compass).
// Usage: node scripts/capture-reboot-01-mountains-api.mjs [port=4533]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { GRID } from '../experiments/reboot-01/core/terrain.js';

const port = Number(process.argv[2] ?? 4533); assert.notEqual(port, 4480);
const EV = 'experiments/reboot-01/evidence', SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; const out = {}; let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(240000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg); const wait = ms => page.waitForTimeout(ms);
  const idle = () => page.waitForFunction(() => __reboot.idle());
  const openSeed = async seed => {
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`);
    await E(() => localStorage.clear()); await page.reload();
    await page.waitForFunction(s => __reboot?.S?.ready && __reboot.S.seed === s, seed); await wait(2400);
  };
  const topDown = () => E(() => __reboot.view.setOrbit({ target: { x: 2304, z: 2304 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 9800 }, 0));
  const foundAt = async (dna, gx, gy) => {
    await E(([x, z]) => __reboot.view.setOrbit({ target: { x, z }, yaw: 0, pitch: -70 * Math.PI / 180, dist: 3200 }, 0), [(gx + 0.5) * GRID, (gy + 0.5) * GRID]); await wait(600);
    const ok = await E(([d, gx, gy]) => __reboot.validCells(d).some(c => c.gx === gx && c.gy === gy), [dna, gx, gy]); assert.ok(ok, `${dna} (${gx}, ${gy}) must be a valid cell`);
    const c = page.locator(`.card[data-dna="${dna}"] .card-front`).first(); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox();
    const t = await E(([x, z]) => __reboot.worldToScreen(x, z), [(gx + 0.5) * GRID, (gy + 0.5) * GRID]);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 12 }); await wait(150); await page.mouse.up(); await wait(150);
    await page.mouse.dblclick(t.x, t.y); await page.waitForFunction(d => __reboot.S.origins.some(o => o.dna === d), dna); await idle();
  };
  const nearest = (cells, x, z) => cells.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

  // ---------- 1. replay fixtures ----------
  if (!process.env.SKIP_FIXTURES) {
    await openSeed(6202); await topDown(); await wait(1500);
    const m2 = nearest(await E(() => __reboot.validCells('manhattan')), 10.5 * GRID, 14.5 * GRID); await foundAt('manhattan', m2.gx, m2.gy);
    for (let i = 0; i < 8; i++) { if (!(await E(() => __reboot.S.frontier.length))) break; await page.click('#fillIslandBtn'); await page.waitForFunction(() => /Island converted/.test(document.getElementById('status')?.textContent ?? '') || !__reboot.S.frontier.length); await idle(); }
    const ex = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6202.json`, JSON.stringify(ex.data));
    const w2 = World.replay(ex.data); out.fixture6202 = { manhattan: [m2.gx, m2.gy], events: ex.data.events.length, committed: w2.committed.size, terraced: w2.counts().mountain.terracedCommitted, replayHash: w2.stateHash() === ex.data.hash };
    assert.ok(out.fixture6202.replayHash, '6202 fixture must replay in Node');

    await openSeed(6203);
    const m3 = nearest(await E(() => __reboot.validCells('manhattan')), 2304, 2304); await foundAt('manhattan', m3.gx, m3.gy);
    const v3 = nearest(await E(() => __reboot.validCells('venice')), (m3.gx + 0.5) * GRID, (m3.gy + 0.5) * GRID); await foundAt('venice', v3.gx, v3.gy);
    for (let i = 0; i < 6; i++) { await page.click('#wave'); await wait(300); await idle(); }
    const ex3 = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6203.json`, JSON.stringify(ex3.data));
    out.fixture6203 = { manhattan: [m3.gx, m3.gy], venice: [v3.gx, v3.gy], events: ex3.data.events.length, replayHash: World.replay(ex3.data).stateHash() === ex3.data.hash };
    assert.ok(out.fixture6203.replayHash, '6203 fixture must replay in Node');
  }

  // ---------- 2. mountains + custom city API on seed 6202 ----------
  const SEED = 6202; await openSeed(SEED); await topDown(); await wait(1500);
  const api = await E(() => { const s = __reboot.citySchema(); const r = __reboot.registerCity(s.example); return { ok: r.ok, id: r.city?.id, warnings: r.warnings, stages: s.pipeline.map(p => p.name), list: __reboot.listCities().length, bad: __reboot.registerCity('{"category":"grid"}') }; });
  assert.ok(api.ok && api.id === 'zermatt-alpine' && api.list === 13 && !api.bad.ok, JSON.stringify(api));
  // the UI path: + Custom City -> simple fields -> Register & Add to Library
  await page.click('#customCityBtn'); await page.waitForSelector('#cityApiModal:not([hidden])');
  await page.fill('#cityApiForm input[name=name]', 'Zurich'); await page.selectOption('#cityApiForm select[name=category]', 'grid'); await page.fill('#cityApiForm input[name=descriptor]', 'Lakeside grid quarters below forested hills');
  await page.click('#cityApiForm .api-submit'); await page.waitForSelector('.card[data-dna="zurich"]'); await page.waitForSelector('#cityApiModal', { state: 'hidden' });
  out.api = { ...api, uiCard: await E(() => !!document.querySelector('.card[data-dna="zurich"] img')), library: await E(() => document.querySelectorAll('.card').length) };
  // Zermatt: the steepest valid flank cell (mean slope from the page's own terrain copy) within 1 km of the highest summit
  const mt = await E(() => __reboot.S.T.mountain); const [px, pz] = mt.peakAt;
  const zcells = await E(id => __reboot.validCells(id), api.id); assert.ok(zcells.length, 'Zermatt must have valid cells');
  const z = await E(([cells, px, pz]) => { const g = (x, z) => __reboot.groundAt(x, z); const sl = c => { let s = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const x = c.x + a * 40, zz = c.z + b * 40; s += Math.hypot(g(x + 6, zz) - g(x - 6, zz), g(x, zz + 6) - g(x, zz - 6)) / 12; } return s / 25; };
    const band = c => c.d >= 550 && c.d <= 1100; // on the flank, leaving the summit itself visible beside the town
    return cells.map(c => ({ ...c, d: Math.hypot(c.x - px, c.z - pz), s: sl(c) })).sort((a, b) => band(b) - band(a) || b.s - a.s)[0]; }, [zcells, px, pz]);
  await foundAt(api.id, z.gx, z.gy);
  const lis = nearest((await E(() => __reboot.validCells('lisbon'))).filter(c => Math.hypot(c.x - z.x, c.z - z.z) > 900 && Math.hypot(c.x - px, c.z - pz) > 700), px, pz); if (lis) await foundAt('lisbon', lis.gx, lis.gy);
  const man = nearest(await E(() => __reboot.validCells('manhattan')), 2304, 2304); await foundAt('manhattan', man.gx, man.gy);
  const ven = nearest(await E(() => __reboot.validCells('venice')), (man.gx + 0.5) * GRID, (man.gy + 0.5) * GRID); if (ven) await foundAt('venice', ven.gx, ven.gy);
  for (let i = 0; i < 9; i++) { await page.click('#wave'); await wait(300); await idle(); }
  const st = await E(() => ({ origins: __reboot.S.origins.map(o => [o.dna, o.gx, o.gy]), counts: __reboot.S.counts, stats: document.getElementById('stats').textContent, hash: __reboot.S.hash }));
  out.scene = { seed: SEED, zermatt: { gx: z.gx, gy: z.gy, meanSlopeDeg: +(Math.atan(z.s) * 180 / Math.PI).toFixed(1), fromPeakM: Math.round(z.d) }, origins: st.origins, mountain: st.counts.mountain, hash: st.hash, telemetry: /mountains: .*/.exec(st.stats)?.[0] };
  assert.ok(st.origins.some(o => o[0] === api.id), 'Zermatt must be founded'); assert.ok(/peak \d+ m/.test(st.stats), 'telemetry must show the mountain line');
  // compass: at several yaws the ring centre, the dial centre and the SVG box centre coincide, and N / E / S / W stay inside the box
  const compass = [];
  for (const yaw of [0, 0.7, 2.2, -1.3]) {
    await E(y => { const o = __reboot.view.orbit; __reboot.view.setOrbit({ target: o.target, yaw: y, pitch: o.pitch, dist: o.dist }, 0); }, yaw); await wait(250);
    compass.push(await E(() => { const svg = document.getElementById('compassSvg').getBoundingClientRect(); const ring = document.querySelector('#compassSvg .c-ring').getBoundingClientRect(); const hub = document.querySelector('#compassDial circle').getBoundingClientRect();
      const c = r => [r.left + r.width / 2, r.top + r.height / 2]; const [sx, sy] = c(svg), [rx, ry] = c(ring), [hx, hy] = c(hub);
      const texts = [...document.querySelectorAll('#compassDial text')].map(t => t.getBoundingClientRect()); const inside = texts.every(t => t.left >= svg.left - 0.5 && t.right <= svg.right + 0.5 && t.top >= svg.top - 0.5 && t.bottom <= svg.bottom + 0.5);
      const n = texts[0]; const nr = Math.hypot(n.left + n.width / 2 - rx, n.top + n.height / 2 - ry);
      return { transform: document.getElementById('compassDial').getAttribute('transform'), ringOff: +Math.hypot(rx - sx, ry - sy).toFixed(2), hubOff: +Math.hypot(hx - sx, hy - sy).toFixed(2), nRadiusPx: +nr.toFixed(1), lettersInside: inside }; }));
  }
  out.compass = compass; assert.ok(compass.every(c => c.ringOff < 0.6 && c.hubOff < 0.6 && c.lettersInside && Math.abs(c.nRadiusPx - compass[0].nRadiusPx) < 1.5), JSON.stringify(compass));
  // After view: oblique toward the highest massif with the founded cities in front
  // 1920 x 1080 so the right-hand map HUD (compass, scale, coordinates) is fully on screen
  await page.setViewportSize({ width: 1920, height: 1080 }); await wait(800);
  // camera behind Zermatt looking up the flank at the summit (yaw from the town toward the peak, plus an optional offset)
  const [dy, cp, cd, cb] = (process.env.CAM ?? '0.9,-30,1250,1.0').split(',').map(Number); const cy = Math.atan2(px - z.x, -(pz - z.z)) + dy;
  out.camera = { yaw: +cy.toFixed(3), yawOffset: dy, pitchDeg: cp, dist: cd, peakWeight: cb };
  await E(([px, pz, zx, zz, cy, cp, cd, cb]) => { __reboot.view.setOrbit({ target: { x: px * cb + zx * (1 - cb), z: pz * cb + zz * (1 - cb) }, yaw: cy, pitch: cp * Math.PI / 180, dist: cd }, 0); }, [px, pz, z.x, z.z, cy, cp, cd, cb]);
  await page.click('#debugLayer [data-tab=code]'); // the trace's Code tab lists the mountain telemetry
  await page.mouse.move(1915, 1075); await wait(4000);
  out.yaw = await E(() => +__reboot.view.orbit.yaw.toFixed(3)); out.coordIdle = await E(() => document.getElementById('coordOut').textContent);
  await page.screenshot({ path: `${SHOTS}/reboot-01-mountains-api-after.png` });

  out.errors = errors; assert.equal(errors.length, 0, errors.join('\n'));
  writeFileSync(`${EV}/capture-mountains-api.json`, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
} finally { await browser?.close(); await server.close(); }
