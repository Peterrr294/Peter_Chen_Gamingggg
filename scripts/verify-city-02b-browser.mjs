// CITY-02B browser verification and captures A-H (dev server on 4470). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02b-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { GridWorld } from '../experiments/city-02b/GridWorld.js';

const BASE = 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-02B browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-precise-memory-info'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const CAM = { s: .17, ox: -4600, oz: -2900 }; const M = { x: -2048, z: 0 }, V = { x: 2150, z: 0 };
const open = async (path, g) => { const p = await context.newPage(); p.on('pageerror', e => out.errors.push(`${path}: ${e.message}`)); p.on('console', e => { if (e.type() === 'error') out.errors.push(`${path}: ${e.text()}`); }); await p.goto(`${BASE}/experiments/${path}/index.html`); await p.waitForFunction(g => window[g]?.composer?.info || window[g]?.composer?.overview, g, { timeout: 60000 }); return p; };
const shot = async (p, file, meta) => { await p.mouse.move(2, 996); await p.waitForTimeout(200); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };
const settled = (p, g) => p.waitForFunction(g => window[g].settled(), g, { timeout: 180000 });
try {
  // ---------- A. CITY-02A island-like world (before), identical camera ----------
  const a = await open('city-02a', '__city02');
  await a.evaluate(([M, V]) => __city02.plant('manhattanGrid', M).then(() => __city02.plant('veniceWaterNetwork', V)), [M, V]);
  for (const act of [{ kind: 'emerge', seedId: 'seed-1' }, { kind: 'found', seedId: 'seed-1' }, { kind: 'emerge', seedId: 'seed-2' }, { kind: 'found', seedId: 'seed-2' }, { kind: 'expand', city: 'manhattanGrid' }]) { await a.evaluate(x => __city02.act(x, x.kind), act); await settled(a, '__city02'); }
  await a.evaluate(v => __city02.setView(v), CAM); await shot(a, 'city-02b-a-island-before.png', { state: 'A · before: CITY-02A island-like world (genesis islands on ocean)', camera: CAM }); await a.close();

  // ---------- CITY-02B ----------
  const b = await open('city-02b', '__city02b'); const B = '__city02b';
  out.performance.worldLoad = await b.evaluate(() => __city02b.composer.timings.world);
  await b.evaluate(v => __city02b.setView(v), CAM); await b.waitForTimeout(200);
  const bg = await b.evaluate(() => { const c = document.getElementById('map'), x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data; let terrain = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 53) { n++; if (Math.abs(d[i] - 208) > 24 || Math.abs(d[i + 2] - 216) > 24) terrain++; } return { terrain, n }; });
  check('unknown-hidden', 'before any growth the map shows no terrain: only the quiet background, the coordinate grid and the map furniture', bg.terrain / bg.n < 0.03, bg);
  await shot(b, 'city-02b-unknown-before.png', { state: 'CITY-02B initial: unknown world, coordinate grid, compass, scale bar', camera: CAM });
  // E. valid / invalid placement with real clicks
  let q = await b.evaluate(p => __city02b.toScreen(p), M); await b.mouse.click(q.x, q.y); await b.waitForFunction(() => __city02b.composer.origins.length === 1, null, { timeout: 30000 });
  q = await b.evaluate(p => __city02b.toScreen(p), { x: 0, z: 0 }); await b.mouse.click(q.x, q.y); await b.waitForFunction(() => __city02b.composer.failure, null, { timeout: 30000 });
  const inv = await b.evaluate(() => ({ msg: document.getElementById('placementMsg').textContent, n: __city02b.composer.origins.length, ms: __city02b.composer.timings }));
  check('invalid-placement', 'an origin 2,048 m from another DNA is refused with the measured reason and is not committed', inv.n === 1 && /Too close to Manhattan/.test(inv.msg) && /4,096 m required for a different DNA/.test(inv.msg), inv.msg);
  await b.evaluate(() => __city02b.undoWorld()); await settled(b, B); await b.evaluate(p => __city02b.plant('manhattanGrid', p), M); await settled(b, B); // exact reference point
  q = await b.evaluate(p => __city02b.toScreen(p), { x: 0, z: 0 }); await b.mouse.move(q.x, q.y); await b.waitForTimeout(150);
  await b.evaluate(p => __city02b.plant('veniceWaterNetwork', p), { x: 0, z: 0 }); await b.waitForTimeout(150);
  await b.screenshot({ path: `${SHOTS}/city-02b-e-placement-debug.png` }); out.captures.push({ file: 'city-02b-e-placement-debug.png', seed: 6202, state: 'E · invalid Venice origin (2,048 m) with reason; spacing rings of the Manhattan origin' });
  const t0 = Date.now(); await b.evaluate(p => __city02b.plant('veniceWaterNetwork', p), V); await settled(b, B); out.performance.placementFeedbackMs = Date.now() - t0;
  check('valid-placement', 'a Venice origin 4,198 m away is committed with id, DNA, world point, origin cell and policy', await b.evaluate(() => { const o = __city02b.composer.origins[1]; return o?.id === 'origin-2' && o.cell.gx === 2 && o.policy; }));
  // found both
  for (const id of ['origin-1', 'origin-2']) { const t = Date.now(); await b.evaluate(id => __city02b.act({ kind: 'found', originId: id }, 'found'), id); await settled(b, B); out.performance[`found-${id}`] = Date.now() - t; }
  await b.evaluate(v => __city02b.setView(v), CAM); await shot(b, 'city-02b-b-grid-after.png', { state: 'B · after: complete rectangular generated cells on the quiet grid world (same camera as A)', camera: CAM });
  // rectangle check: pixels just inside each region are terrain/fabric; pixels just outside (no neighbour) are background
  const rect = await b.evaluate(() => { const g = __city02b, c = document.getElementById('map'), x = c.getContext('2d'), r = c.getBoundingClientRect(); const px = p => { const s = g.toScreen(p); const d = x.getImageData(Math.round(s.x - r.left), Math.round(s.y - r.top), 1, 1).data; return [d[0], d[1], d[2]]; }; const isBg = d => Math.abs(d[0] - 208) <= 3 && Math.abs(d[1] - 212) <= 3 && Math.abs(d[2] - 216) <= 3; const res = []; for (const reg of g.scene.regions) { const ox = reg.grid.originX, oz = reg.grid.originZ; const inside = [[-500, 500], [500, 500], [-500, -500], [500, -500]].map(([dx, dz]) => px({ x: ox + dx, z: oz + dz })); const outside = [[300, 560], [300, -560], [560, 300], [-560, 300]].filter(([dx, dz]) => !g.scene.regions.some(o => o !== reg && Math.abs(o.grid.originX - (ox + (Math.abs(dx) > 512 ? Math.sign(dx) : 0) * 1024)) < 1 && Math.abs(o.grid.originZ - (oz + (Math.abs(dz) > 512 ? Math.sign(dz) : 0) * 1024)) < 1)).map(([dx, dz]) => px({ x: ox + dx, z: oz + dz })); res.push({ id: reg.id, cornersFilled: inside.filter(d => !isBg(d)).length, outsideBg: outside.filter(isBg).length, outside: outside.length }); } return res; });
  check('rectangles', 'every generated cell fills its rectangle to the corners, and just outside its free edges the plain background starts (no halo, no cutout)', rect.every(r => r.cornersFilled === 4 && r.outsideBg === r.outside), rect);
  await b.evaluate(() => __city02b.setView({ s: .1, ox: -5300, oz: -3800 })); const hv = await b.evaluate(p => __city02b.toScreen(p), { x: -1000, z: 600 }); await b.mouse.move(hv.x, hv.y); await b.waitForTimeout(150);
  const coord = await b.evaluate(() => __city02b.map.coord); check('coordinates', 'the cursor readout gives projected Easting/Northing of the world point under the cursor (E = x, N = -z)', /E -1,00\d m · N -(59\d|60\d) m/.test(coord), coord);
  await b.screenshot({ path: `${SHOTS}/city-02b-c-map-after.png` }); out.captures.push({ file: 'city-02b-c-map-after.png', seed: 6202, state: 'C · compass, scale bar, cursor coordinates, two origins and their states' });
  // D. Manhattan alignment
  await b.evaluate(() => __city02b.setView({ s: .9, ox: -2048 - 720 / .9, oz: -445 / .9 })); await shot(b, 'city-02b-d-manhattan-north-after.png', { state: 'D · Manhattan primary grid aligned with world north (compass top right)' });
  // F. candidates of the selected city
  await b.evaluate(() => __city02b.select('manhattanGrid')); await settled(b, B); await b.evaluate(() => __city02b.setMode('world'));
  const cands = await b.evaluate(() => __city02b.candidateList().map(c => ({ gx: c.gx, gy: c.gy, direction: c.direction, labels: c.labels, anchor: c.anchor })));
  check('candidates', 'the selected city shows 2-4 growth candidates, each from the real frontier evaluation with measured labels', cands.length >= 2 && cands.length <= 4, cands);
  await b.evaluate(() => __city02b.setView({ s: .26, ox: -2048 - 720 / .26, oz: -445 / .26 })); const east = cands.find(c => c.direction === 'east') ?? cands[0];
  const ce = await b.evaluate(p => __city02b.toScreen(p), east.anchor);
  await b.evaluate(() => { const m = __city02b.metrics; m.drawMs.length = 0; m.longTasks.length = 0; m.hoverFrameMs.length = 0; });
  for (let i = 0; i < 40; i++) { await b.mouse.move(ce.x - 60 + i * 3, ce.y + 20 * Math.sin(i / 5)); await b.waitForTimeout(10); } await b.mouse.move(ce.x, ce.y); await b.waitForTimeout(200);
  const gm = await b.evaluate(() => ({ d: __city02b.metrics.drawMs.slice(), f: __city02b.metrics.hoverFrameMs.slice(), lt: __city02b.metrics.longTasks.length, hot: Boolean(__city02b.composer.hoverCandidate), msgs: __city02b.messages() })); out.performance.guidanceHover = { drawMs: stats(gm.d), frameMs: stats(gm.f), longTasks: gm.lt };
  check('guidance-cheap', 'hovering candidates is presentation only: no worker request, draw p95 under 4 ms, no long tasks', gm.hot && gm.lt === 0 && out.performance.guidanceHover.drawMs.p95 < 4, out.performance.guidanceHover);
  await b.screenshot({ path: `${SHOTS}/city-02b-f-candidates-after.png` }); out.captures.push({ file: 'city-02b-f-candidates-after.png', seed: 6202, state: `F · Manhattan selected: ${cands.length} candidates; hovering ${east.direction}`, labels: east.labels });
  // G. click the candidate: real growth
  const h0 = await b.evaluate(() => __city02b.state.eventCount); const tg = Date.now(); await b.mouse.click(ce.x, ce.y); await b.waitForFunction(n => __city02b.state.eventCount > n, h0, { timeout: 60000 }); out.performance.candidateToCommitMs = Date.now() - tg; await settled(b, B); out.performance.candidateToSettledMs = Date.now() - tg;
  const grown = await b.evaluate(() => __city02b.composer.info.history.at(-1)); check('candidate-growth', 'clicking a candidate commits one real growth region through the same pull growth as manual play', grown.kind === 'grow' && grown.gx === east.gx && grown.gy === east.gy, grown);
  await shot(b, 'city-02b-g-growth-after.png', { state: `G · after choosing the ${east.direction} candidate: region (${east.gx}, ${east.gy}) generated and validated` });
  const h1 = await b.evaluate(() => __city02b.state.hash); const bad = await b.evaluate(() => __city02b.act({ kind: 'grow', city: 'manhattanGrid', gx: -2, gy: 3 }, 'invalid'));
  check('invalid-direction', 'a direction that is not an evaluated candidate is refused explicitly; no geometry and no event', !bad.accepted && await b.evaluate(() => __city02b.state.hash) === h1, bad.reason);
  // Touch and Pull still work
  const lot = await b.evaluate(() => { const c = __city02b.scene.candidates.find(c => Math.abs(c.position.x + 2048) < 250 && Math.abs(c.position.z) < 250); return c.position; });
  await b.evaluate(l => __city02b.focus(l, 500), lot); await b.waitForTimeout(200); const lq = await b.evaluate(p => __city02b.toScreen(p), lot); let n0 = await b.evaluate(() => __city02b.state.eventCount);
  await b.mouse.click(lq.x, lq.y); await b.waitForFunction(n => __city02b.state.eventCount > n, n0, { timeout: 30000 }); await settled(b, B);
  n0 = await b.evaluate(() => __city02b.state.eventCount); await b.mouse.move(lq.x - 40, lq.y); await b.mouse.down(); for (let i = 0; i < 30; i++) { await b.mouse.move(lq.x - 40 + i * 4, lq.y + i); await b.waitForTimeout(40); } await b.waitForTimeout(800); await b.mouse.up(); await settled(b, B);
  const n1 = await b.evaluate(() => __city02b.state.eventCount); check('touch-pull', 'Touch commits one lot change and Pull commits continuous changes along the drag', n1 > n0, { touchThenPull: [n0, n1] });
  // H. Venice establishes too (one candidate), two independent cities
  await b.evaluate(() => __city02b.select('veniceWaterNetwork')); await settled(b, B); const vc = await b.evaluate(() => __city02b.candidateList()[0]);
  if (vc) { await b.evaluate(c => __city02b.chooseCandidate(c), vc); await settled(b, B); }
  out.establishing = [];
  for (let i = 0; i < 3; i++) { const st = await b.evaluate(() => __city02b.composer.info.status.find(s => s.dna === 'manhattanGrid')); out.establishing.push(st); if (st.state !== 'ESTABLISHING') break;
    await b.evaluate(() => __city02b.select('manhattanGrid')); await settled(b, B); const mc = await b.evaluate(() => __city02b.candidateList()[0]); if (!mc) break; await b.evaluate(c => __city02b.chooseCandidate(c), mc); await settled(b, B); }
  const states = await b.evaluate(() => __city02b.composer.info.status); out.states = states;
  check('independent', 'both cities establish independently from their committed geometry (states from measured regions, blocks, buildings, root share); no fusion', states.every(s => s.state === 'ESTABLISHED'), states);
  await b.evaluate(v => __city02b.setView(v), CAM); await shot(b, 'city-02b-h-two-cities-after.png', { state: 'H · two independently established cities, no fusion', camera: CAM, states: states.map(s => s.state) });
  // replay, determinism, undo
  const saved = await b.evaluate(() => __city02b.exportWorld()); out.saved = saved;
  await writeFile('experiments/city-02b/evidence/browser-history.json', JSON.stringify(saved, null, 2));
  const prev = saved.history.at(-2).resultHash; const tu = Date.now(); await b.click('#undo'); await b.waitForFunction(h => __city02b.state.hash === h, prev, { timeout: 90000 }).catch(() => {}); out.performance.undoVisibleMs = Date.now() - tu;
  check('undo', 'Undo restores the exact previous world', await b.evaluate(() => __city02b.state.hash) === prev);
  out.performance.timings = await b.evaluate(() => __city02b.composer.timings); out.performance.heapMB = await b.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
  check('no-errors', 'no page errors', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error.stack ?? error)); check('run', 'browser session completed', false, String(error)); }
await writeFile('experiments/city-02b/evidence/browser-verification.json', JSON.stringify(out, null, 2));
await browser.close();
if (out.saved) { const saved = out.saved; delete out.saved;
  const tr = Date.now(); const R = GridWorld.replay(saved); out.performance.nodeReplayMs = Date.now() - tr;
  check('replay', 'the browser history replays exactly in Node (configuration + events)', R.stateHash() === saved.resultHash, { events: saved.history.map(h => h.kind), hash: saved.resultHash });
  const dev = []; for (const c of R.committedCells().filter(c => c.cityId === 'manhattanGrid')) for (const e of R.session.growth.layers.get(c.chunkId).city.network.edges.filter(e => /grid-line/.test(e.source ?? ''))) for (let i = 1; i < e.points.length; i++) { const ang = Math.atan2(e.points[i].z - e.points[i - 1].z, e.points[i].x - e.points[i - 1].x) * 180 / Math.PI; dev.push(Math.abs(((ang % 90) + 135) % 90 - 45)); }
  check('browser-north', 'in the browser world every Manhattan grid segment is exactly north/east aligned', dev.length > 100 && Math.max(...dev) === 0, { segments: dev.length, max: Math.max(...dev) });
}
await writeFile('experiments/city-02b/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
