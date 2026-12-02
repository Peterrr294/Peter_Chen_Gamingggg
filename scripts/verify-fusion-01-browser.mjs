// FUSION-01 captures (GPU Chrome). 1) the five controlled DNA compositions of chunk (-3, 1), drawn from the geometry the
// Node evidence exported (same target, terrain and boundary inputs; argv[2] = that folder). 2) the FUSION-01 page on the
// dev server (4470): the pre-growth world rebuilt by its own actions, then chunk (-3, 1) requested by VENICE (refused
// before FUSION-01), checked against the Node hash, and captured as the intermediate region and as the full transition.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
const GEO = process.argv[2]; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const ev = JSON.parse(readFileSync('experiments/fusion-01/evidence/fusion-evidence.json', 'utf8')); const pre = JSON.parse(readFileSync('experiments/fusion-01/evidence/pre-growth-world.json', 'utf8'));
const out = { task: 'FUSION-01 browser captures', testedAt: new Date().toISOString(), checks: [], captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1200)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-precise-memory-info'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
// ---------- 1. five controlled compositions ----------
const DRAW = `(d) => {
  const c = document.getElementById('c'); const g = c.getContext('2d'); const S = 940 / 1024; const ox = d.grid.originX - 512, oz = d.grid.originZ - 512; const P = (x, z) => [30 + (x - ox) * S, 30 + (z - oz) * S];
  g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, 1440, 1000); g.fillStyle = '#e9e6df'; g.fillRect(30, 30, 940, 940);
  g.fillStyle = '#a9c8da'; for (const k of d.water) { const i = k % 128, j = (k - i) / 128; g.fillRect(30 + i * 8 * S, 30 + j * 8 * S, 8 * S + .6, 8 * S + .6); }
  g.strokeStyle = 'rgba(80,80,80,.35)'; g.lineWidth = .6; for (const b of d.blocks) { g.beginPath(); b.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, ...P(p[0], p[1]))); g.closePath(); g.stroke(); }
  for (const b of d.buildings) { const t = Math.min(1, b.h / 90); g.fillStyle = 'rgb(' + Math.round(190 - 90 * t) + ',' + Math.round(190 - 90 * t) + ',' + Math.round(196 - 80 * t) + ')'; g.beginPath(); b.p.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, ...P(p[0], p[1]))); g.closePath(); g.fill(); }
  const col = { manhattan: '#2b2b2b', venice: '#1f6f8b', lane: '#d9822b', stitch: '#b03a8c', canal: '#4f9fd1' };
  for (const r of d.roads) { g.strokeStyle = col[r.k]; g.lineWidth = Math.max(1.4, (r.w ?? 6) * S * (r.k === 'canal' ? 1 : .55)); g.beginPath(); r.p.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, ...P(p[0], p[1]))); g.stroke(); }
  g.fillStyle = '#222'; g.font = '600 26px system-ui'; g.fillText(d.label, 1000, 70); g.font = '15px system-ui'; let y = 110;
  for (const line of d.lines) { g.fillText(line, 1000, y); y += 24; } y += 16;
  for (const [k, name] of [['manhattan', 'Manhattan street (kept by local share)'], ['venice', 'Venice street (kept by local share)'], ['lane', 'Venice lane subdividing a block'], ['stitch', 'stitch connector'], ['canal', 'canal']]) { g.strokeStyle = col[k]; g.lineWidth = 5; g.beginPath(); g.moveTo(1000, y - 5); g.lineTo(1036, y - 5); g.stroke(); g.fillStyle = '#222'; g.fillText(name, 1046, y); y += 24; }
  g.fillStyle = '#a9c8da'; g.fillRect(1000, y - 14, 36, 12); g.fillStyle = '#222'; g.fillText('water', 1046, y); y += 24; g.fillText('buildings: darker = taller', 1000, y); y += 24;
  g.fillText('Same chunk (-3, 1), terrain, boundary roads and seed in all five cases.', 1000, 960);
}`;
const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(e.message));
await page.setContent('<canvas id="c" width="1440" height="1000"></canvas><style>body{margin:0}</style>');
for (const k of ['A', 'B', 'C', 'D', 'E']) {
  const d = JSON.parse(readFileSync(`${GEO}/case-${k}.json`, 'utf8')); const s = ev.sensitivity[k]; const L = s.lengthByOriginM;
  d.label = `${k}. ${s.name}`; d.lines = [`Venice share in chunk: mean ${s.composition.veniceMean}, ${s.composition.veniceMin}-${s.composition.veniceMax}`, `streets: Manhattan ${(L.manhattanGrid / 1000).toFixed(1)} km, Venice ${(L.veniceWaterNetwork / 1000).toFixed(1)} km, lanes ${(L.lane / 1000).toFixed(1)} km`, `junctions ${s.roads.junctions}, dead ends ${s.roads.deadEnds}`, `blocks ${s.blocks.n}, block area P50 ${s.blocks.areaP50} m2`, `parcels ${s.parcels.n}, frontage P50 ${s.parcels.frontageP50} m, depth P50 ${s.parcels.depthP50} m`, `network ${s.signatures.network} · blocks ${s.signatures.blocks}`];
  await page.evaluate(new Function('return ' + DRAW)(), d); const file = `fusion-01-dna-${k.toLowerCase()}-compare.png`; await page.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, chunk: 'c_-3_1', case: s.name, composition: s.composition });
}
await page.close();
// ---------- 2. the live page ----------
const p = await ctx.newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => p.evaluate(f, a); const settled = () => p.waitForFunction(() => __fusion01.settled() && !__fusion01.view3d?.tween && !__fusion01.studio.fly && !__fusion01.pocket.anim, null, { timeout: 600000 });
const shot = async (file, meta) => { await p.mouse.move(1430, 990); await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };
try {
  await p.goto('http://127.0.0.1:4470/experiments/fusion-01/index.html'); await p.waitForFunction(() => window.__fusion01?.composer.info && __fusion01.studio.cards.length === 2, null, { timeout: 90000 });
  await E(() => __fusion01.plantAt('manhattanGrid', -5, 2)); await settled(); await E(() => __fusion01.plantAt('veniceWaterNetwork', -1, 0)); await settled();
  for (const id of ['origin-1', 'origin-2']) { await E(id => __fusion01.confirmOrigin(id), id); await p.waitForFunction(id => __fusion01.phases.get(id) === 'ESTABLISHED', id, { timeout: 300000 }); await settled(); if (await E(() => __fusion01.views.mode !== 'world')) { await E(() => __fusion01.setViewMode('world')); await settled(); } }
  for (const e of pre.history.filter(h => h.kind === 'grow')) { const ok = await E(([c, x, y]) => __fusion01.act({ kind: 'grow', city: c, gx: x, gy: y }, 'grow').then(r => r?.accepted), [e.city, e.gx, e.gy]); await settled(); if (!ok) out.errors.push(`grow refused ${e.gx},${e.gy}`); }
  const h0 = await E(() => __fusion01.state.hash); check('same-pre-world', 'the page rebuilds the pre-growth world to the Node hash', h0 === pre.resultHash, { page: h0, node: pre.resultHash });
  await E(() => __fusion01.focus({ x: -3072, z: 1024 }, 2200)); await settled(); await shot('fusion-01-intermediate-before.png', { state: 'pre-growth world; chunk (-3, 1) between Manhattan (-3, 2) and Venice (-2, 1) is empty', camera: 'top-down, centre (-3072, 1024), span 2200 m' });
  const t = Date.now(); const r = await E(() => __fusion01.act({ kind: 'grow', city: 'veniceWaterNetwork', gx: -3, gy: 1 }, 'Venice requests (-3, 1)').then(r => ({ accepted: r?.accepted, reason: r?.reason ?? null, steward: r?.event?.detail?.steward ?? null }))); await settled(); const ms = Date.now() - t;
  const h1 = await E(() => __fusion01.state.hash); const summary = await E(() => __fusion01.composer.info.history.at(-1)?.summary);
  check('venice-request', 'Venice requests the contested chunk (refused in CITY-03B / 03C worlds); the page commits it and reaches the same hash as the Node Manhattan-initiated and Venice-initiated runs', r.accepted && h1 === ev.decisive.B.worldHash && h1 === ev.decisive.A.worldHash, { r, h1, node: ev.decisive.B.worldHash, summary, ms });
  out.performance = { veniceRequestMs: ms };
  await shot('fusion-01-intermediate-after.png', { state: `chunk (-3, 1) requested by Venice, generated from the spatial DNA field: ${summary}`, camera: 'top-down, centre (-3072, 1024), span 2200 m (identical to before)' });
  await E(() => __fusion01.focus({ x: -3072, z: 1024 }, 5600)); await settled(); await shot('fusion-01-world-after.png', { state: 'full transition: Manhattan (-5, 2) to Venice (-1, 0), every grown chunk generated from the spatial DNA field', camera: 'top-down, centre (-3072, 1024), span 5600 m' });
  await E(() => __fusion01.setViewMode('city', { focus: { x: -3072, z: 1024 } })); await settled();
  await E(() => { const v = __fusion01.view3d; const o = { target: { x: -3000, y: v.groundAt(-3000, 1150), z: 1150 }, yaw: 35 * Math.PI / 180, pitch: -34 * Math.PI / 180, dist: 1500 }; v.orbit = o; v.pose = v.orbitPose(o); v.applyPose(); v.dirty = true; }); await p.waitForTimeout(1500);
  await shot('fusion-01-intermediate-oblique-after.png', { state: 'City View of the fused region and both neighbours', camera: 'orbit yaw 35, pitch -34, distance 1500 m' });
  const saved = await E(() => __fusion01.exportWorld()); writeFileSync('experiments/fusion-01/evidence/browser-history.json', JSON.stringify(saved, null, 2));
} catch (e) { out.errors.push(`script: ${e.stack}`); console.log(e); }
check('no-errors', 'no page errors', out.errors.length === 0, out.errors);
await browser.close(); writeFileSync('experiments/fusion-01/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`);
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
