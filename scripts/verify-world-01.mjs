// A City of Cities — WORLD-01 growing world recovery: verification (Node, then browser with real clicks).
// Usage: node --max-old-space-size=8192 scripts/verify-world-01.mjs [--node-only]   (do not edit sources while it runs)
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
const { createEnvironment } = await mod('experiments/p00b-road-front/environment.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'WORLD-01 growing world recovery', testedAt: new Date().toISOString(), node: process.version, configuration: { city: 'chicagoGrid', growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, terrainSource: 'continuous' }, checks: [], seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const CITY = 'chicagoGrid';

function grow(seed, steps) {
  const w = new WorldContext({ worldSeed: seed, terrainSource: 'continuous' }); w.initialise([CITY]); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
  const g = new WorldGrowthController(w, { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, cities: [CITY] });
  const states = [snapshot(w)]; let stall = null;
  for (let i = 0; i < steps; i += 1) { const r = g.step(); if (r.stalled) { stall = { step: w.growth.step + 1, reason: w.growth.stalled ?? r.reason ?? 'stalled' }; break; } states.push(snapshot(w)); }
  return { w, states, stall };
}
const snapshot = w => [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, step: c.growthStep, parent: c.parentChunkId, signatures: c.outputs.signatures, counts: c.outputs.counts })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));
// Shared edges: height and water from the recorded 8 m edge profiles; road ports of the parent side matched within 1 m.
function edges(w) {
  const ch = [...w.chunks.values()]; const at = (gx, gy) => ch.find(c => c.worldCoordinate.gx === gx && c.worldCoordinate.gy === gy); const res = [];
  for (const a of ch) for (const [dx, dy, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = at(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b) continue;
    const A = a.outputs.profiles[sa]; const B = b.outputs.profiles[sb]; let dh = 0; let wm = 0; for (let i = 0; i < A.h.length; i += 1) { dh = Math.max(dh, Math.abs(A.h[i] - B.h[i])); if (A.w[i] !== B.w[i]) wm += 1; }
    const pa = a.outputs.ports[sa].filter(p => p.type !== 'canal'); const pb = b.outputs.ports[sb].filter(p => p.type !== 'canal'); const [parent, child] = b.parentChunkId === a.chunkId ? [pa, pb] : a.parentChunkId === b.chunkId ? [pb, pa] : [pa, pb];
    res.push({ pair: `${a.chunkId}|${b.chunkId}`, maxHeightStepM: Math.round(dh * 100) / 100, waterMismatch: wm, parentPorts: parent.length, childPorts: child.length, matched: parent.filter(p => child.some(q => Math.abs(q.position - p.position) <= 1)).length }); }
  return res;
}
// Road grade of the legacy roads on the continuous ground (same rule as R00): 10 m runs, bridges excluded.
function grades(w, seed) {
  const env = createEnvironment(seed); let len = 0; let steep = 0; let max = 0;
  for (const c of w.chunks.values()) { const { layers } = w.generateChunk(c.chunkId); for (const e of layers.city.network.edges) { if (e.kind !== 'road') continue; for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const L = Math.hypot(b.x - a.x, b.z - a.z); for (let d = 0; d + 10 <= L; d += 2) { const p = { x: a.x + ((b.x - a.x) * d) / L, z: a.z + ((b.z - a.z) * d) / L }; const q = { x: a.x + ((b.x - a.x) * (d + 10)) / L, z: a.z + ((b.z - a.z) * (d + 10)) / L }; const g = Math.abs(env.elevation(q.x, q.z) - env.elevation(p.x, p.z)) / 10; max = Math.max(max, g); if (g > 0.08) steep += 2; len += 2; } } } }
  return { maxGroundGrade: Math.round(max * 1000) / 1000, shareAbove8pct: Math.round((steep / Math.max(len, 1)) * 1000) / 1000 };
}

// 1. Seed 6202: states A (initial), B (step 1), C (step 5); stability of earlier chunks; seams; road continuity.
const main = grow(6202, 5);
{ const S = main.states; const A = S[0]; const B = S[1]; const C = S.at(-1);
  out.seeds[6202] = { stall: main.stall, states: { A: A.map(c => c.chunkId), B: B.map(c => c.chunkId), C: C.map(c => c.chunkId) }, counts: C.map(c => ({ chunkId: c.chunkId, step: c.step, parent: c.parent, ...c.counts })), edges: edges(main.w), grade: grades(main.w, 6202) };
  check('State A, initial world: one 1024 m chunk (the city origin) with terrain, roads, blocks, parcels and buildings', A.length === 1 && A[0].counts.networkEdges > 0 && A[0].counts.buildings > 0, `${A[0].chunkId}: ${A[0].counts.networkEdges} roads, ${A[0].counts.blocks} blocks, ${A[0].counts.parcels} parcels, ${A[0].counts.buildings} buildings`);
  check('State B, growth step 1: one new chunk next to the existing one, with its own roads and buildings', B.length === 2 && B[1].parent === A[0].chunkId && B[1].counts.buildings > 0, `${B[1].chunkId} (parent ${B[1].parent}): ${B[1].counts.networkEdges} roads, ${B[1].counts.buildings} buildings`);
  check('State C, growth step 5: six connected chunks (no stall)', !main.stall && C.length === 6 && C.every(c => c.step === 0 || C.some(p => p.chunkId === c.parent)), C.map(c => `${c.chunkId}${c.parent ? `<${c.parent}` : ''}`).join(', '));
  check('earlier chunks never change while the world grows (signatures of every chunk identical from the step it was added to step 5)', S.every((st, k) => st.every(c => JSON.stringify(c.signatures) === JSON.stringify(C.find(x => x.chunkId === c.chunkId).signatures))) && S.every((st, k) => k === 0 || st.length === S[k - 1].length + 1), `${S.length} states compared`);
  const E = out.seeds[6202].edges;
  check('terrain and water are continuous across every shared chunk edge (one continuous terrain function; 8 m edge profiles)', E.length > 0 && E.every(e => e.maxHeightStepM === 0 && e.waterMismatch === 0), `${E.length} shared edges, max height step ${Math.max(...E.map(e => e.maxHeightStepM))} m, water mismatches ${E.reduce((n, e) => n + e.waterMismatch, 0)}`);
  check('road continuity: road ends of the parent side continue into the new chunk (G02c road fronts)', E.reduce((n, e) => n + e.matched, 0) / E.reduce((n, e) => n + e.parentPorts, 0) >= 0.8, E.map(e => `${e.pair} ${e.matched}/${e.parentPorts}`).join(', ')); }
// 2. Reset and replay (State D): same seed, same world.
{ const again = grow(6202, 5); check('State D, reset and replay: the same seed grows the same chunks with the same signatures and history', JSON.stringify(again.states) === JSON.stringify(main.states) && JSON.stringify(again.w.growth.history.map(h => [h.step, h.newChunkId, h.parentChunkId])) === JSON.stringify(main.w.growth.history.map(h => [h.step, h.newChunkId, h.parentChunkId])), main.w.growth.history.map(h => `${h.step}:${h.newChunkId}`).join(' ')); }
// 3. Another seed (minimal regression).
{ const r = grow(6201, 5); const E = edges(r.w); out.seeds[6201] = { stall: r.stall, chunks: r.states.at(-1).map(c => ({ chunkId: c.chunkId, ...c.counts })), edges: E };
  check('seed 6201: grows 5 steps (or records the real stall); no seam; earlier chunks stable', (r.stall || r.states.length === 6) && E.every(e => e.maxHeightStepM === 0 && e.waterMismatch === 0) && r.states.every(st => st.every(c => JSON.stringify(c.signatures) === JSON.stringify(r.states.at(-1).find(x => x.chunkId === c.chunkId).signatures))), r.stall ? `stalled at step ${r.stall.step}: ${JSON.stringify(r.stall.reason)}` : `${r.states.at(-1).length} chunks; ${E.length} shared edges; ports ${E.reduce((n, e) => n + e.matched, 0)}/${E.reduce((n, e) => n + e.parentPorts, 0)}`); }
// 4. Default mode unchanged: a six-city world on landform terrain still initialises six cities; the continuous option is off by default.
{ const w = new WorldContext({ worldSeed: 6202 }); w.initialise(); check('default (six-city, landform terrain) world unchanged: six origins, landform terrain source', w.cities.size === 6 && w.terrainSource === 'landform', `${w.cities.size} cities, terrain ${w.terrainSource}`); }
console.log(`grade of the legacy roads on the continuous ground (reported, not fixed): ${JSON.stringify(out.seeds[6202].grade)}`);

// 5. Browser: real clicks on the growing-world controls.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4240; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=growing&cities=chicagoGrid&integrity=0&transition=0&intercity=0`; // WORLD-04: pin the WORLD-01 configuration
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const idle = () => page.waitForFunction(() => /^READY|^STALLED/.test(document.querySelector('#statusText').textContent), null, { timeout: 600000 });
    const info = () => page.evaluate(() => ({ status: document.querySelector('#statusText').textContent, chunks: window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs?.signatures })).sort((a, b) => a.step - b.step), scene: window.__originLab.sceneChunkCount() }));
    const button = name => page.locator('#gui').getByText(name, { exact: true }).first();
    const shot = async (name, caption) => { await page.waitForTimeout(500); const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    await page.goto(base, { waitUntil: 'networkidle' }); await idle(); await page.locator('#worldCanvas').scrollIntoViewIfNeeded();
    await button('Axonometric view').click(); const a = await info(); await shot('world-01-state-a-initial.png', 'State A, seed 6202: the initial world, one 1024 m chunk around the Chicago origin (axonometric view)');
    await button('Grow one step').click(); await page.waitForFunction(() => /GROWTH STEP 1$/.test(document.querySelector('#statusText').textContent), null, { timeout: 600000 }); const b = await info(); await shot('world-01-state-b-step1.png', 'State B, seed 6202: growth step 1 (real click on Grow one step), one new chunk');
    for (let k = 2; k <= 5; k += 1) { await button('Grow one step').click(); await page.waitForFunction(n => new RegExp(`GROWTH STEP ${n}$`).test(document.querySelector('#statusText').textContent), k, { timeout: 600000 }); }
    const c = await info(); await shot('world-01-state-c-step5.png', 'State C, seed 6202: growth step 5, six chunks on one continuous terrain (axonometric view)');
    await button('Top view').click(); await shot('world-01-state-c-step5-top.png', 'State C, seed 6202, top view');
    const node = main.states; const same = s => JSON.stringify(s.chunks.map(x => [x.chunkId, x.signatures])) === JSON.stringify(node[s.chunks.length - 1].map(x => [x.chunkId, x.signatures]));
    check('browser States A, B and C equal the Node run (real clicks on Grow one step; chunk ids and signatures)', a.chunks.length === 1 && b.chunks.length === 2 && c.chunks.length === 6 && same(a) && same(b) && same(c) && c.scene === 6, `${a.status} → ${b.status} → ${c.status}`);
    await button('Auto grow (up to 30 steps)').click(); await page.waitForFunction(() => /GROWING STEP 7/.test(document.querySelector('#statusText').textContent), null, { timeout: 600000 }); await button('Pause (after the current step)').click({ timeout: 300000 }); await idle();
    const p = await info(); check('Auto grow adds steps until Pause is clicked (real clicks)', p.chunks.length >= 7 && p.chunks.length < 36, `${p.status}`);
    await button('Reset to the initial world').click(); await idle(); const r0 = await info();
    for (let k = 1; k <= 5; k += 1) { await button('Grow one step').click(); await page.waitForFunction(n => new RegExp(`GROWTH STEP ${n}$`).test(document.querySelector('#statusText').textContent), k, { timeout: 600000 }); }
    const r5 = await info(); check('State D in the browser: Reset returns to the initial world; growing again gives the same chunks and signatures', r0.chunks.length === 1 && JSON.stringify(r5.chunks) === JSON.stringify(c.chunks), `${r0.status} → ${r5.status}`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/world-01-growing-world.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
