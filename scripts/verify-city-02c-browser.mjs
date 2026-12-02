// CITY-02C browser verification and captures A-I (dev server on 4470). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02c-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { OriginWorld } from '../experiments/city-02c/OriginWorld.js';

const BASE = 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const G = '__city02c';
const out = { task: 'CITY-02C browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [], coordinates: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-precise-memory-info'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', e => out.errors.push(e.message)); page.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const CAM = { s: .1, ox: -6500, oz: -4700 };
const scr = p => page.evaluate(p => __city02c.toScreen(p), p); const cam = () => page.evaluate(v => __city02c.setView(v), CAM);
const settled = () => page.waitForFunction(() => __city02c.settled(), null, { timeout: 180000 });
const shot = async (file, meta, park = true) => { if (park) { await page.mouse.move(2, 996); await page.waitForTimeout(150); } await page.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, camera: CAM, ...meta }); };
const origins = () => page.evaluate(() => __city02c.composer.origins.map(o => ({ id: o.id, dna: o.dna, cell: o.cell, x: o.x, z: o.z, founded: o.founded })));
try {
  await page.goto(`${BASE}/experiments/city-02c/index.html`); await page.waitForFunction(() => window.__city02c?.composer.info, null, { timeout: 60000 }); await cam();
  // A. the placement grid is the chunk grid
  const grid = await page.evaluate(() => ({ chunkM: __city02c.map.chunkM, step: __city02c.map.step }));
  let q = await scr({ x: -2048 + 300, z: 200 }); await page.mouse.move(q.x, q.y); await page.waitForTimeout(700);
  check('grid', 'the drawn map grid is the 1,024 m growth-chunk grid (boundaries at (k + 0.5) x 1,024 m)', grid.chunkM === 1024 && grid.step % 1024 === 0, grid);
  await shot('city-02c-a-chunk-grid.png', { state: 'A · placement grid = growth-chunk grid; hovered chunk (-2, 0) with its 5 x 5 footprint' }, false);
  // plant by real clicks off-centre: origins snap to chunk centres
  await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city02c.composer.origins.length === 1, null, { timeout: 30000 }); await settled();
  q = await scr({ x: 3072 - 350, z: 1024 + 300 }); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city02c.composer.origins.length === 2, null, { timeout: 30000 }); await settled();
  let os = await origins(); out.coordinates.planted = os;
  check('snap', 'off-centre clicks snap origins to their chunk centres: (-2, 0) -> (-2,048, 0) and (3, 1) -> (3,072, 1,024)', os[0].cell.gx === -2 && os[0].x === -2048 && os[0].z === 0 && os[1].cell.gx === 3 && os[1].cell.gy === 1 && os[1].x === 3072 && os[1].z === 1024, os);
  // B/C. select a seed for relocation and drag it to a snapped destination
  const from = await scr({ x: 3072, z: 1024 }); await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 4, from.y + 3); await page.waitForTimeout(300);
  check('drag-start', 'pressing a planted origin selects it for relocation', await page.evaluate(() => __city02c.composer.drag?.id === 'origin-2'));
  await shot('city-02c-b-relocate-select.png', { state: 'B · planted Venice origin selected for relocation' }, false);
  const to = await scr({ x: 2048, z: 0 }); await page.evaluate(() => { __city02c.composer.timings.dragFrames.length = 0; __city02c.metrics.frameMs.length = 0; __city02c.metrics.longTasks.length = 0; });
  for (let i = 1; i <= 24; i++) { await page.mouse.move(from.x + (to.x - from.x) * i / 24, from.y + (to.y - from.y) * i / 24); await page.waitForTimeout(16); } await page.waitForTimeout(800);
  const dragPerf = await page.evaluate(() => ({ draw: __city02c.composer.timings.dragFrames.slice(), frames: __city02c.metrics.frameMs.slice(), lt: __city02c.metrics.longTasks.length, valid: [...__city02c.composer.validity.entries()].filter(([k]) => k.includes('|2,0|origin-2')).map(([, v]) => v.ok), to: __city02c.composer.drag?.to }));
  out.performance.drag = { previewDrawMs: stats(dragPerf.draw), frameMs: stats(dragPerf.frames), longTasks: dragPerf.lt };
  check('snapped-preview', 'the destination preview snaps to chunk (2, 0) and is validated by the same rules as the commit', dragPerf.to?.gx === 2 && dragPerf.to?.gy === 0 && dragPerf.valid.includes(true), dragPerf);
  await shot('city-02c-c-snapped-destination.png', { state: 'C · snapped destination chunk (2, 0), valid, with its 5 x 5 footprint and the other origin\'s forbidden cells' }, false);
  await page.mouse.up(); await page.waitForFunction(() => __city02c.composer.origins[1].cell.gx === 2, null, { timeout: 30000 }); await settled();
  os = await origins(); check('move', 'releasing commits an atomic move: same id and DNA, new chunk (2, 0), anchor (2,048, 0)', os[1].id === 'origin-2' && os[1].dna === 'veniceWaterNetwork' && os[1].cell.gx === 2 && os[1].cell.gy === 0 && os[1].x === 2048, os[1]);
  // cancel with Escape
  const ev0 = await page.evaluate(() => __city02c.state.eventCount); const p0 = await scr({ x: 2048, z: 0 }), p1 = await scr({ x: 2048, z: 1024 });
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move(p1.x, p1.y, { steps: 6 }); await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(300);
  os = await origins(); check('cancel', 'Escape cancels a move: the origin stays in its chunk and no event is recorded', os[1].cell.gx === 2 && os[1].cell.gy === 0 && await page.evaluate(() => __city02c.state.eventCount) === ev0);
  // invalid drop: inside Manhattan's exclusion -> restored, config unchanged
  const h0 = await page.evaluate(() => __city02c.state.hash); const pb = await scr({ x: 0, z: 0 });
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move(pb.x, pb.y, { steps: 8 }); await page.waitForTimeout(500); await page.mouse.up(); await settled(); await page.waitForTimeout(300);
  os = await origins(); check('invalid-drop', 'dropping on a forbidden chunk is refused: origin restored, world configuration and hash unchanged', os[1].cell.gx === 2 && os[1].cell.gy === 0 && await page.evaluate(() => __city02c.state.hash) === h0, await page.evaluate(() => document.getElementById('placementMsg').textContent));
  // D. complete 5 x 5 forbidden zone (hover a candidate site for a new Manhattan origin)
  await page.evaluate(() => { for (const r of document.querySelectorAll('input[name=dna]')) if (r.value === 'manhattanGrid') { r.checked = true; r.dispatchEvent(new Event('change')); } });
  q = await scr({ x: -1024, z: -4096 }); await page.mouse.move(q.x, q.y); await page.waitForTimeout(900);
  const vis = await page.evaluate(() => { const f = __city02c.forbiddenCells(__city02c.composer.origins.map(o => ({ id: o.id, dna: o.dna, gx: o.cell.gx, gy: o.cell.gy })), 'manhattanGrid'); const cells = [...f.values()]; let mismatch = 0; for (let gx = -8; gx <= 8; gx++) for (let gy = -6; gy <= 6; gy++) { const v = __city02c.spacingCheck(__city02c.composer.origins.map(o => ({ id: o.id, dna: o.dna, gx: o.cell.gx, gy: o.cell.gy })), 'manhattanGrid', gx, gy); if (v.ok === f.has(`${gx},${gy}`)) mismatch++; } return { forbidden: cells.length, byRule: cells.reduce((m, c) => (m[c.rule] = (m[c.rule] ?? 0) + 1, m), {}), mismatch }; });
  check('exclusion-visual', 'the tinted forbidden chunks equal the validator\'s spacing verdicts (same function): two overlapping 5 x 5 squares (45 distinct cells) plus 15 extra different-DNA cells; 0 disagreements', vis.mismatch === 0 && vis.byRule['exclusion-5x5'] === 45 && vis.byRule['different-dna-spacing'] === 15, vis);
  await shot('city-02c-d-exclusion-5x5.png', { state: 'D · Manhattan to place: two 5 x 5 forbidden zones (dark) + 20 different-DNA cells (light); hovered (-1, -4) with its own 5 x 5 footprint' }, false);
  // E. rejected placement with highlighted cells
  q = await scr({ x: -1024, z: -1024 }); await page.mouse.click(q.x, q.y); await page.waitForFunction(() => __city02c.composer.failure, null, { timeout: 30000 });
  const rej = await page.evaluate(() => ({ failure: __city02c.composer.failure, n: __city02c.composer.origins.length }));
  check('rejected', 'a click inside an exclusion zone plants nothing and highlights the chunk with the reason', rej.n === 2 && /5 x 5 exclusion of origin-1/.test(rej.failure.reasons.join(' ')), rej);
  await shot('city-02c-e-rejected-placement.png', { state: 'E · rejected placement at chunk (-1, -1): inside origin-1\'s 5 x 5 exclusion' }, false);
  // two more planted origins (four in total), then found two cities
  await page.evaluate(() => __city02c.plantAt('manhattanGrid', -1, -4)); await settled(); await page.evaluate(() => __city02c.plantAt('veniceWaterNetwork', 3, 4)); await settled();
  for (const id of ['origin-1', 'origin-2']) { const t = Date.now(); await page.evaluate(id => __city02c.act({ kind: 'found', originId: id }, 'found'), id); await settled(); out.performance[`found-${id}`] = Date.now() - t; }
  const same = await page.evaluate(() => __city02c.act({ kind: 'found', originId: 'origin-3' }, 'found')); await settled();
  check('four-origins', 'four origins coexist; a second Manhattan city is refused explicitly and stays PLANTED; a founded origin cannot be dragged', !same.accepted && /keys a city by its DNA/.test(same.reason) && (await origins()).length === 4, same.reason);
  const mo = await scr({ x: -2048, z: 0 }); await page.mouse.move(mo.x, mo.y); await page.mouse.down(); await page.mouse.move(mo.x + 60, mo.y, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(400);
  check('founded-locked', 'pressing a founded origin never starts a move (no translation)', (await origins())[0].cell.gx === -2 && await page.evaluate(() => !__city02c.composer.drag));
  // F/G. translucent candidates and the preferred chunk
  await page.evaluate(() => __city02c.setMode('world')); await page.evaluate(() => __city02c.select('manhattanGrid')); await settled(); await cam();
  const cm = await page.evaluate(() => __city02c.candidateData()); out.coordinates.manhattanCandidates = cm.list.map(c => ({ gx: c.gx, gy: c.gy, progressM: c.progressM, preferred: c.preferred })); out.coordinates.manhattanTarget = cm.target;
  check('candidates', 'the selected city shows 3-4 translucent candidate chunks on the same grid; the preferred one makes progress toward the nearest unencountered origin', cm.list.length >= 3 && cm.list.every(c => Number.isInteger(c.gx)) && cm.list.find(c => c.preferred).progressM > 0, out.coordinates.manhattanCandidates);
  const noReveal = await page.evaluate(() => { const reg = new Set(__city02c.scene.regions.map(r => r.id)); return __city02c.candidateList().every(c => !reg.has(`c_${c.gx}_${c.gy}`)); });
  check('no-reveal', 'candidate previews never contain generated terrain or geometry (no region exists for any candidate chunk)', noReveal);
  await shot('city-02c-f-candidates.png', { state: 'F · Manhattan selected: translucent candidate chunks', candidates: out.coordinates.manhattanCandidates });
  const pc = cm.list.find(c => c.preferred); const pq = await scr({ x: pc.gx * 1024, z: pc.gy * 1024 }); await page.mouse.move(pq.x, pq.y); await page.waitForTimeout(300);
  await shot('city-02c-g-preferred-candidate.png', { state: `G · preferred chunk (${pc.gx}, ${pc.gy}) toward ${cm.target.id}`, why: pc.why }, false);
  const tg = Date.now(); await page.mouse.click(pq.x, pq.y); await page.waitForFunction(() => __city02c.composer.info.history.at(-1).kind === 'grow', null, { timeout: 60000 }); out.performance.candidateToCommitMs = Date.now() - tg; await settled(); out.performance.candidateToSettledMs = Date.now() - tg;
  const last = await page.evaluate(() => __city02c.composer.info.history.at(-1)); check('growth', 'clicking the preferred chunk commits real growth in exactly that chunk', last.gx === pc.gx && last.gy === pc.gy, last);
  await shot('city-02c-h-growth-after.png', { state: `H · after growth into chunk (${pc.gx}, ${pc.gy})` });
  // I. the other city and its own preference
  await page.evaluate(() => __city02c.select('veniceWaterNetwork')); await settled();
  const prefs = await page.evaluate(() => __city02c.composer.info.preferences); out.coordinates.preferences = prefs;
  check('preferences', 'each founded city has its own deterministic preferred chunk and target (Manhattan toward Venice, Venice toward Manhattan)', prefs.length === 2 && prefs.every(p => p.preferred && p.target) && prefs[0].preferred.gx !== prefs[1].preferred.gx, prefs);
  await shot('city-02c-i-two-preferences.png', { state: 'I · Venice selected: its own candidates and preference; Manhattan keeps its own', preferences: prefs });
  // replay, undo, branch
  const saved = await page.evaluate(() => __city02c.exportWorld()); out.saved = saved;
  const prev = saved.history.at(-2).resultHash; const tu = Date.now(); await page.click('#undo'); await page.waitForFunction(h => __city02c.state.hash === h, prev, { timeout: 90000 }).catch(() => {}); out.performance.undoVisibleMs = Date.now() - tu;
  check('undo', 'Undo restores the exact previous world', await page.evaluate(() => __city02c.state.hash) === prev);
  const pre = await origins(); await page.click('#branch'); await page.waitForFunction(() => __city02c.composer.origins.length === 4 && __city02c.composer.origins.every(o => !o.founded), null, { timeout: 90000 }); await settled();
  check('branch', 'Branch plan keeps the four origins in their chunks, all PLANTED and movable again', (await origins()).every((o, i) => o.id === pre[i].id && o.cell.gx === pre[i].cell.gx && o.cell.gy === pre[i].cell.gy && !o.founded) && pre.some(o => o.founded));
  out.performance.validationMs = stats(await page.evaluate(() => __city02c.composer.timings.validations)); out.performance.candidatesMs = stats(await page.evaluate(() => __city02c.composer.timings.candidates));
  out.performance.heapMB = await page.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
  check('no-errors', 'no page errors', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(String(error.stack ?? error)); check('run', 'browser session completed', false, String(error)); }
await browser.close();
if (out.saved) { const saved = out.saved; delete out.saved; const t = Date.now(); const R = OriginWorld.replay(saved); out.performance.nodeReplayMs = Date.now() - t;
  check('replay', 'the browser history (plants, moves, founds, grow) replays exactly in Node', R.stateHash() === saved.resultHash, { events: saved.history.map(h => h.kind), hash: saved.resultHash });
  await writeFile('experiments/city-02c/evidence/browser-history.json', JSON.stringify(saved, null, 2)); }
await writeFile('experiments/city-02c/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
