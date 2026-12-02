// CITY-03A browser verification and captures (dev server on 4470; GPU through ANGLE). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03a-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile, mkdir } from 'node:fs/promises';
import { CoGrowthWorld } from '../experiments/city-03a/CoGrowthWorld.js';

const BASE = process.env.CITY03A_BASE ?? 'http://127.0.0.1:4470'; const PAGE = `${BASE}/experiments/city-03a/index.html`; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-03A browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(1) : null }; };
const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-precise-memory-info'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
async function open(query = '') { const p = await ctx.newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); }); const t = Date.now(); for (let i = 0; i < 30; i++) { try { await p.goto(PAGE + query); break; } catch { await p.waitForTimeout(1000); } } await p.waitForFunction(() => window.__city03a?.composer.info && __city03a.studio.cards.length === 2, null, { timeout: 90000 }); return { p, readyMs: Date.now() - t }; }
const H = p => ({
  E: (f, a) => p.evaluate(f, a), scr: w => p.evaluate(w => __city03a.toScreen(w), w),
  settled: () => p.waitForFunction(() => __city03a.settled() && !__city03a.view3d?.tween && !__city03a.studio.fly, null, { timeout: 300000 }),
  info: () => p.evaluate(() => ({ hash: __city03a.composer.info.hash, history: __city03a.composer.info.history.map(h => h.kind), origins: __city03a.composer.origins.map(o => [o.id, o.dna, o.founded]), status: document.getElementById('status').textContent, cards: [...document.querySelectorAll('.city-card')].map(el => ({ dna: el.dataset.dna, used: el.classList.contains('used'), disabled: el.getAttribute('aria-disabled'), tag: el.querySelector('.used-tag:not([hidden])')?.textContent ?? null, grey: getComputedStyle(el.querySelector('canvas')).filter })) })),
  async dragCard(dna, gx, gy) { const card = await p.locator(`.city-card[data-dna="${dna}"]`).boundingBox(); const to = await this.scr({ x: gx * 1024 + 150, z: gy * 1024 - 150 }); await p.mouse.move(card.x + 40, card.y + 40); await p.mouse.down(); for (let i = 1; i <= 16; i++) await p.mouse.move(card.x + 40 + (to.x - card.x - 40) * i / 16, card.y + 40 + (to.y - card.y - 40) * i / 16); await p.mouse.up(); },
  async grow(city, gx, gy) { return p.evaluate(([c, x, y]) => __city03a.act({ kind: 'grow', city: c, gx: x, gy: y }, 'grow').then(r => ({ accepted: r?.accepted, reason: r?.reason ?? null })), [city, gx, gy]); },
});
const shot = async (p, file, meta) => { await p.mouse.move(700, 996); await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };

try {
  const { p, readyMs } = await open(); const h = H(p); const E = h.E; out.performance.firstReadyMs = readyMs;
  await E(() => __city03a.focus({ x: -3072, z: 1024 }, 9000)); await p.waitForTimeout(300);
  // Gate A: cards
  await h.dragCard(M, -5, 2); await p.waitForFunction(() => __city03a.composer.origins.length === 1, null, { timeout: 60000 }); await h.settled();
  let I = await h.info(); const cardM = I.cards.find(c => c.dna === M);
  check('card-used', 'after the Manhattan card is placed, its card is disabled (aria-disabled), desaturated and tagged "Placed"; Venice stays available', cardM.used && cardM.disabled === 'true' && /Placed/.test(cardM.tag) && /grayscale/.test(cardM.grey) && !I.cards.find(c => c.dna === V).used, I.cards);
  await h.dragCard(M, -8, 5); await p.waitForTimeout(800); I = await h.info();
  check('card-blocked', 'dragging the used Manhattan card again creates no origin and explains why (one origin per DNA)', I.origins.length === 1 && /already placed in this world/.test(I.status), { origins: I.origins, status: I.status });
  await h.dragCard(V, -1, 0); await p.waitForFunction(() => __city03a.composer.origins.length === 2, null, { timeout: 60000 }); await h.settled();
  I = await h.info(); const both = I.cards.every(c => c.used);
  await p.locator('#undo').click(); await p.waitForFunction(() => __city03a.composer.origins.length === 1, null, { timeout: 120000 }); await h.settled(); const afterUndo = await h.info();
  check('undo-restores-card', 'with both origins placed both cards are used; undoing the unfounded Venice placement makes the Venice card available again (state derived from the world)', both && !afterUndo.cards.find(c => c.dna === V).used && afterUndo.cards.find(c => c.dna === M).used, { both, afterUndo: afterUndo.cards });
  await h.dragCard(V, -1, 0); await p.waitForFunction(() => __city03a.composer.origins.length === 2, null, { timeout: 60000 }); await h.settled();
  await shot(p, 'city-03a-a-cards-used-after.png', { state: 'A. both DNA cards placed: used cards desaturated with "Placed" tag; ghosts of Manhattan (-5, 2) and Venice (-1, 0) on the map' });
  for (const id of ['origin-1', 'origin-2']) { await E(id => __city03a.confirmOrigin(id), id); await p.waitForFunction(id => __city03a.phases.get(id) === 'ESTABLISHED' || __city03a.phaseLog.some(x => x.origin === id && x.failed), id, { timeout: 300000 }); await h.settled(); if (await E(() => __city03a.views.mode !== 'world')) { await E(() => __city03a.setViewMode('world')); await h.settled(); } }
  I = await h.info(); out.hashes = { founded: I.hash };
  // Gate B/C: an existing city grows into the transition (normal growth interaction)
  await E(() => __city03a.select('manhattanGrid')); await h.settled(); for (const [gx, gy] of [[-4, 2], [-4, 1]]) { await h.grow(M, gx, gy); await h.settled(); } // approach the transition first
  await E(() => __city03a.select('manhattanGrid')); await h.settled(); const cands = await E(() => __city03a.candidateList().map(c => ({ gx: c.gx, gy: c.gy, v: c.influence?.absolute?.veniceWaterNetwork ?? 0, preferred: c.preferred })));
  const tc = [...cands].sort((a, b) => b.v - a.v)[0]; await E(() => __city03a.setMode('world')); await E(c => __city03a.focus({ x: c.gx * 1024, z: c.gy * 1024 }, 4200), tc); await p.waitForTimeout(300); const q = await h.scr({ x: tc.gx * 1024, z: tc.gy * 1024 }); const n0 = (await h.info()).history.length; let t = Date.now(); await p.mouse.click(q.x, q.y);
  await p.waitForFunction(n => __city03a.composer.info.history.length > n || /failed|refused|unavailable/i.test(document.getElementById('status').textContent), n0, { timeout: 300000 }); out.performance.transitionGrowMs = Date.now() - t; await h.settled(); I = await h.info();
  const pol = await E(c => __city03a.composer.info.chunkPolicies.find(x => x.gx === c.gx && x.gy === c.gy) ?? null, tc);
  check('transition-growth', 'clicking the Manhattan candidate with the strongest Venice influence grows it (the CITY-02C chunk-centre refusal is gone) and the committed region is negotiated with Venice', I.history.length === n0 + 1 && tc.v >= 0.3 && pol?.hybrid?.secondary === V, { candidate: tc, candidates: cands, status: I.status, policy: pol });
  // DNA diagnostics (developer layer)
  await p.locator('#composer details').evaluate(d => { d.open = true; }); await p.locator('#dnaDebug').check(); await E(() => __city03a.focus({ x: -3584, z: 1536 }, 4200)); await p.waitForTimeout(400); await p.mouse.move(900, 470); await p.waitForTimeout(250);
  const dbg = await E(() => ({ on: __city03a.dnaDebug.on, hover: __city03a.influenceText(-3072, 1024).lines })); await p.screenshot({ path: `${SHOTS}/city-03a-b-dna-diagnostics-debug.png` }); out.captures.push({ file: 'city-03a-b-dna-diagnostics-debug.png', seed: 6202, state: 'B. developer DNA diagnostics: absolute influence per origin, relative composition, grower and negotiated rules per region, encounter state' });
  await p.locator('#dnaDebug').uncheck(); await p.locator('#composer details').evaluate(d => { d.open = false; });
  check('dna-diagnostics', 'the optional diagnostics layer shows absolute influence per origin, relative composition and the encounter state; it is off by default and toggles without changing the world', dbg.on && /absolute: origin-1/.test(dbg.hover[0]) && /relative/.test(dbg.hover[1]) && (await E(() => __city03a.dnaDebug.on)) === false && (await h.info()).hash === I.hash, dbg);
  // failed growth feedback, then other growth continues
  await E(() => __city03a.select('manhattanGrid')); await h.settled(); const c2 = await E(() => __city03a.candidateList()); await E(() => __city03a.setMode('world')); await E(c => __city03a.focus({ x: c.gx * 1024, z: c.gy * 1024 }, 4200), c2[0]); await p.waitForTimeout(300); const before = await h.info(); await E(() => __city03a.rpc('injectFault'));
  const q2 = await h.scr({ x: c2[0].gx * 1024, z: c2[0].gy * 1024 }); await p.mouse.click(q2.x, q2.y); await p.waitForFunction(() => /Growth failed/.test(document.getElementById('status').textContent), null, { timeout: 300000 }); await h.settled(); const failed = await h.info();
  const alt = c2.find(c => c.gx !== c2[0].gx || c.gy !== c2[0].gy) ?? c2[0]; t = Date.now(); const ra = await h.grow(M, alt.gx, alt.gy); out.performance.alternativeGrowMs = Date.now() - t; await h.settled();
  check('failure-then-growth', 'an injected generator exception reports "Growth failed. Existing world preserved." with the world unchanged, and another growth then commits', failed.hash === before.hash && /Growth failed\. Existing world preserved/.test(failed.status) && ra.accepted, { status: failed.status, alt, ra });
  // camera and minimap unchanged in behaviour; hash unchanged by camera modes
  const hc = (await h.info()).hash; await E(() => __city03a.setViewMode('city', { focus: { x: -3072, z: 1024 } })); await h.settled(); await p.waitForTimeout(800);
  await shot(p, 'city-03a-d-transition-city-view-after.png', { state: 'D. City View (3D) of the Manhattan-Venice transition: committed negotiated regions, no DNA colouring' });
  const cam = await E(() => ({ mode: __city03a.views.mode, footprint: __city03a.view3d.footprint().length, compass: __city03a.views.compassYaw === -__city03a.view3d.pose.yaw })); await E(() => __city03a.setViewMode('world')); await h.settled();
  check('camera-unchanged', 'World / City views, minimap footprint and compass behave as in CITY-02F and do not change the world hash', cam.mode === 'city' && cam.footprint === 4 && cam.compass && (await h.info()).hash === hc, cam);
  await E(() => __city03a.focus({ x: -3328, z: 1280 }, 3600)); await p.waitForTimeout(500); await shot(p, 'city-03a-c-transition-world-view-after.png', { state: 'C. World View of the transition between Manhattan (-5, 2) and Venice (-1, 0): normal geometry, no DNA overlay' });
  // undo / replay
  const ex = await E(() => __city03a.exportWorld()); const R = CoGrowthWorld.replay(ex); out.history = ex;
  check('replay', 'the exported browser world (CITY-03A policy) replays in Node to the identical hash', R.stateHash() === ex.resultHash, { exported: ex.resultHash, replay: R.stateHash() });
  const frames = await E(() => __city03a.metrics.frameMs.slice(-2000)); out.performance.frames = stats(frames); out.performance.heapMB = await E(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  // seed switching stays responsive
  const s = await open('?seed=1009'); const cards1009 = await H(s.p).info(); out.performance.seedSwitchReadyMs = s.readyMs;
  check('seed-switch', 'a new World Seed opens an empty CITY-03A world quickly with both cards available', s.readyMs < 15000 && cards1009.cards.every(c => !c.used), { readyMs: s.readyMs, cards: cards1009.cards });
  await s.p.close();
  // E3 comparison captures: pure Manhattan, pure Venice and co-growth on the same chunks (normal geometry)
  for (const [k, plan] of [['A', [[M, -5, 2, 'p'], [M, -4, 2], [M, -4, 1], [M, -3, 1], [M, -2, 1]]], ['B', [[V, -1, 0, 'p'], [V, -2, 0], [V, -2, 1], [V, -3, 1], [V, -4, 1]]], ['C', [[M, -5, 2, 'p'], [V, -1, 0, 'p'], [M, -4, 2], [V, -2, 0], [M, -4, 1], [M, -3, 1], [M, -2, 1]]]]) {
    const o = await open(); const hh = H(o.p); const res = [];
    for (const [city, gx, gy, plant] of plan) { if (plant) { await hh.E(([d, x, y]) => __city03a.plantAt(d, x, y), [city, gx, gy]); await hh.settled(); continue; } if (!res.founded) { for (const og of await hh.E(() => __city03a.composer.origins.map(x => x.id))) { await hh.E(id => __city03a.confirmOrigin(id), og); await o.p.waitForFunction(id => __city03a.phases.get(id) === 'ESTABLISHED', og, { timeout: 300000 }); await hh.settled(); if (await hh.E(() => __city03a.views.mode !== 'world')) { await hh.E(() => __city03a.setViewMode('world')); await hh.settled(); } } res.founded = true; }
      const r = await hh.grow(city, gx, gy); await hh.settled(); res.push([city, gx, gy, r.accepted, r.reason]); }
    await hh.E(() => __city03a.focus({ x: -3328, z: 1280 }, 3600)); await o.p.waitForTimeout(500); await shot(o.p, `city-03a-e-compare-${k.toLowerCase()}-compare.png`, { state: `E${k}. ${k === 'A' ? 'pure Manhattan' : k === 'B' ? 'pure Venice' : 'co-growth Manhattan + Venice'} on the same chunks and seed, normal geometry`, growth: res });
    out[`compare${k}`] = res; console.log('compare', k, JSON.stringify(res)); await o.p.close();
  }
} catch (e) { out.errors.push(`script: ${e.stack}`); console.log(e); }
check('no-errors', 'no page errors during the run', out.errors.length === 0, out.errors);
await browser.close(); await mkdir('experiments/city-03a/evidence', { recursive: true });
await writeFile('experiments/city-03a/evidence/browser-verification.json', JSON.stringify({ ...out, history: undefined }, null, 2));
if (out.history) await writeFile('experiments/city-03a/evidence/browser-history.json', JSON.stringify(out.history, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify(out.performance));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
