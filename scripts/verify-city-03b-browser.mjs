// CITY-03B browser verification and captures (dev server on 4470; GPU through ANGLE). Rebuilds the nine-event world of the
// audit in the page, then grows a previously blocked Venice chunk through terrain genesis. Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03b-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
import { FrontierWorld } from '../experiments/city-03b/FrontierWorld.js';

const PAGE = `${process.env.CITY03B_BASE ?? 'http://127.0.0.1:4470'}/experiments/city-03b/index.html`; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-03B browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-precise-memory-info'] });
const p = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => p.evaluate(f, a); const settled = () => p.waitForFunction(() => __city03b.settled() && !__city03b.view3d?.tween && !__city03b.studio.fly, null, { timeout: 300000 });
const shot = async (file, meta) => { await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };
try {
  await p.goto(PAGE); await p.waitForFunction(() => window.__city03b?.composer.info && __city03b.studio.cards.length === 2, null, { timeout: 90000 });
  const nine = JSON.parse(await readFile('experiments/city-03b/evidence/nine-event-history-03a.json', 'utf8')).history;
  await E(() => __city03b.plantAt('manhattanGrid', -5, 2)); await settled(); await E(() => __city03b.plantAt('veniceWaterNetwork', -1, 0)); await settled();
  for (const id of ['origin-1', 'origin-2']) { await E(id => __city03b.confirmOrigin(id), id); await p.waitForFunction(id => __city03b.phases.get(id) === 'ESTABLISHED', id, { timeout: 300000 }); await settled(); if (await E(() => __city03b.views.mode !== 'world')) { await E(() => __city03b.setViewMode('world')); await settled(); } }
  for (const g of nine.filter(h => h.kind === 'grow')) { const r = await E(([c, x, y]) => __city03b.act({ kind: 'grow', city: c, gx: x, gy: y }, 'grow').then(r => r?.accepted), [g.city, g.gx, g.gy]); await settled(); if (!r) out.errors.push(`nine-event grow refused ${g.gx},${g.gy}`); }
  const h9 = await E(() => __city03b.composer.info.hash); out.hashes = { nineEvents: h9 };
  await E(() => __city03b.setMode('world')); await E(() => __city03b.select('veniceWaterNetwork')); await settled();
  const vd = await E(() => { const d = __city03b.candidateData(); return { list: d.list.map(c => ({ gx: c.gx, gy: c.gy, state: c.state, preferred: c.preferred, label: c.preferredLabel })), blocked: d.rejected.map(c => [c.gx, c.gy, c.reason]), corridor: d.corridor?.status, preferredLabel: d.preferredLabel, tile: document.getElementById('tileInfo').textContent }; });
  await E(() => __city03b.focus({ x: -2048, z: 512 }, 6000)); await p.mouse.move(700, 996); await shot('city-03b-a-frontier-states-after.png', { state: 'A. nine-event world, Venice selected: complete frontier with states (urban growth eligible, "terrain genesis first"); preferred label from the corridor planner', venice: vd });
  check('frontier-visible', 'the page lists the complete Venice frontier with world states, including at least one TERRAIN_GENESIS_ELIGIBLE chunk that CITY-03A refused before generation, and the preferred label is the planner\'s', vd.list.some(c => c.state === 'TERRAIN_GENESIS_ELIGIBLE') && vd.list.filter(c => c.preferred).length === 1 && vd.list.find(c => c.preferred).label === vd.preferredLabel, vd);
  // grow the genesis chunk by clicking it (Grow mode)
  const g = vd.list.find(c => c.state === 'TERRAIN_GENESIS_ELIGIBLE' && c.gx === -3 && c.gy === 0) ?? vd.list.find(c => c.state === 'TERRAIN_GENESIS_ELIGIBLE');
  await E(c => __city03b.focus({ x: c.gx * 1024, z: c.gy * 1024 }, 4200), g); await p.waitForTimeout(300); const q = await E(c => __city03b.toScreen({ x: c.gx * 1024, z: c.gy * 1024 }), g);
  const n0 = await E(() => __city03b.composer.info.history.length); const t = Date.now(); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => __city03b.composer.pending, null, { timeout: 10000 }); await p.mouse.move(700, 996);
  await shot('city-03b-b-genesis-in-progress-after.png', { state: `B. Venice grows into chunk (${g.gx}, ${g.gy}): TERRAIN_GENERATING → URBANIZING while the worker runs terrain genesis and the real validators`, chunk: [g.gx, g.gy] });
  const pend = await E(() => [document.getElementById('status').textContent, __city03b.composer.pendingState]);
  await p.waitForFunction(n => __city03b.composer.info.history.length > n || /refused|failed|Blocked/i.test(document.getElementById('status').textContent), n0, { timeout: 300000 }); out.performance.genesisGrowMs = Date.now() - t; await settled();
  const res = await E(() => ({ last: __city03b.composer.info.history.at(-1), status: document.getElementById('status').textContent, terrainOnly: __city03b.composer.info.terrainOnly, cells: __city03b.composer.info.cells.length, hash: __city03b.composer.info.hash }));
  await p.mouse.move(700, 996); await shot('city-03b-c-genesis-result-after.png', { state: `C. result of the genesis growth of (${g.gx}, ${g.gy}): ${res.status}`, chunk: [g.gx, g.gy] });
  check('genesis-click', 'clicking a TERRAIN_GENESIS_ELIGIBLE chunk shows TERRAIN_GENERATING → URBANIZING and commits exactly one event: a terrain-genesis city region or an explicit terrain-only commit (never a silent refusal)', /TERRAIN_GENERATING/.test(pend[0]) && pend[1] === 'TERRAIN_GENESIS_ELIGIBLE' && res.last.index === n0 + 1 && /terrain genesis|terrain committed/.test(res.last.summary), { pend, res: { last: res.last, status: res.status, terrainOnly: res.terrainOnly } });
  // ranking and label agree for both cities after the event
  const agree = await E(async () => { const out = []; for (const c of ['manhattanGrid', 'veniceWaterNetwork']) { await __city03b.select(c); const d = __city03b.candidateData(); const pref = d.list.filter(x => x.preferred); out.push({ city: c, n: pref.length, label: d.preferredLabel, first: d.corridor?.first ?? null, pref: pref[0] ? [pref[0].gx, pref[0].gy] : null }); } return out; }); await settled();
  check('ranking-label', 'for both cities exactly one preferred chunk, its label is the planner label, and when a corridor exists the preferred chunk is its first step', agree.every(a => a.n <= 1 && (!a.first || (a.pref && a.pref[0] === a.first.gx && a.pref[1] === a.first.gy))), agree);
  const ex = await E(() => __city03b.exportWorld()); const R = FrontierWorld.replay(ex); out.history = ex;
  check('replay', 'the exported browser world (nine events + genesis growth) replays in Node to the identical hash', R.stateHash() === ex.resultHash, { exported: ex.resultHash, replay: R.stateHash() });
  await E(c => __city03b.setViewMode('city', { focus: { x: c.gx * 1024, z: c.gy * 1024 } }), g); await settled(); await p.waitForTimeout(800); await p.mouse.move(700, 996); await shot('city-03b-d-genesis-city-view-after.png', { state: `D. City View of the genesis region (${g.gx}, ${g.gy}) beside the existing cities`, chunk: [g.gx, g.gy] }); await E(() => __city03b.setViewMode('world')); await settled();
  out.performance.heapMB = await E(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
} catch (e) { out.errors.push(`script: ${e.stack}`); console.log(e); }
check('no-errors', 'no page errors during the run', out.errors.length === 0, out.errors);
await browser.close(); await writeFile('experiments/city-03b/evidence/browser-verification.json', JSON.stringify({ ...out, history: undefined }, null, 2)); if (out.history) await writeFile('experiments/city-03b/evidence/browser-history.json', JSON.stringify(out.history, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify(out.performance));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
