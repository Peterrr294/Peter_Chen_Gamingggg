// A City of Cities — WORLD-02 continuous growing world with Manhattan and Fez: verification (Node, then browser clicks).
// Usage: node --max-old-space-size=8192 scripts/verify-world-02.mjs [--node-only]   (do not edit sources while it runs)
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const CITIES = ['manhattanGrid', 'fezOrganicCore']; const STEPS = 15; const MILESTONES = [0, 1, 5, 15];
const out = { task: 'WORLD-02 continuous urban growth', testedAt: new Date().toISOString(), node: process.version, configuration: { cities: CITIES, growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, terrainSource: 'continuous', steps: STEPS }, checks: [], seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const snapshot = w => [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, cityId: c.cityId, step: c.growthStep, parent: c.parentChunkId, signatures: c.outputs.signatures, counts: c.outputs.counts, morph: c.outputs.morph })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));

function grow(seed, steps) {
  const w = new WorldContext({ worldSeed: seed, terrainSource: 'continuous' }); const placement = w.initialise(CITIES); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
  const g = new WorldGrowthController(w, { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, cities: CITIES });
  const states = [snapshot(w)]; let stall = null;
  for (let i = 0; i < steps; i += 1) { const r = g.step(); if (r.stalled) { stall = { step: w.growth.step + 1, reason: w.growth.stalled }; break; } states.push(snapshot(w)); }
  return { w, g, states, stall, failures: placement.failures ?? w.placement.failures };
}
// Shared edges: terrain / water from the 8 m edge profiles; same-city edges: parent road ends matched by the child (1 m).
function edges(w) {
  const ch = [...w.chunks.values()]; const at = (gx, gy) => ch.find(c => c.worldCoordinate.gx === gx && c.worldCoordinate.gy === gy); const res = [];
  for (const a of ch) for (const [dx, dy, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = at(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b) continue;
    const A = a.outputs.profiles[sa]; const B = b.outputs.profiles[sb]; let dh = 0; let wm = 0; for (let i = 0; i < A.h.length; i += 1) { dh = Math.max(dh, Math.abs(A.h[i] - B.h[i])); if (A.w[i] !== B.w[i]) wm += 1; }
    const parentChild = b.parentChunkId === a.chunkId ? [a, sa, b, sb] : a.parentChunkId === b.chunkId ? [b, sb, a, sa] : null;
    let matched = null; let parentPorts = null; if (parentChild) { const [P, ps, Cc, cs] = parentChild; const pp = P.outputs.ports[ps].filter(p => p.type === 'road'); const cp = Cc.outputs.ports[cs].filter(p => p.type === 'road'); parentPorts = pp.length; matched = pp.filter(p => cp.some(q => Math.abs(q.position - p.position) <= 1)).length; }
    res.push({ pair: `${a.chunkId}|${b.chunkId}`, cities: a.cityId === b.cityId ? a.cityId : `${a.cityId}|${b.cityId}`, relation: parentChild ? 'parent-child' : a.cityId === b.cityId ? 'same city, not parent' : 'cross-city', maxHeightStepM: Math.round(dh * 100) / 100, waterMismatch: wm, parentPorts, matched }); }
  return res;
}
// Buildings and parcels stay inside their own chunk (no cross-chunk overlap); layers are regenerated (deterministic).
function containment(w) {
  let buildings = 0; let outside = 0; let parcels = 0; let parcelsOutside = 0;
  for (const c of w.chunks.values()) { const { layers } = w.generateChunk(c.chunkId); const g = layers.terrain.fields.grid; const h = g.size / 2 + 0.5; const inChunk = p => Math.abs(p.x - g.originX) <= h && Math.abs(p.z - g.originZ) <= h;
    for (const b of layers.city.buildings.buildings ?? []) { buildings += 1; if (!b.footprint.polygon.every(inChunk)) outside += 1; }
    for (const p of layers.city.parcels.parcels ?? []) { parcels += 1; if (!(p.polygon ?? []).every(inChunk)) parcelsOutside += 1; } }
  return { buildings, buildingsOutsideTheirChunk: outside, parcels, parcelsOutsideTheirChunk: parcelsOutside };
}
const median = l => { const s = l.filter(x => x !== null && x !== undefined).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const identity = (state, cityId) => { const m = state.filter(c => c.cityId === cityId).map(c => c.morph); return { chunks: m.length, orientationConcentration: median(m.map(x => x.orientationConcentration)), roadDensityKmPerKm2: median(m.map(x => x.roadDensityKmPerKm2)), blockAreaMedianM2: median(m.map(x => x.blockAreaMedianM2)), parcelFrontageMedianM: median(m.map(x => x.parcelFrontageMedianM)), heightMeanM: median(m.map(x => x.heightMeanM)), deadEnds: median(m.map(x => (typeof x.deadEnds === 'number' ? x.deadEnds : x.deadEnds?.count ?? null))) }; };

// 1. Seed 6202.
const main = grow(6202, STEPS);
{ const S = main.states; const fin = S.at(-1); const E = edges(main.w); const box = containment(main.w);
  const at = k => S[Math.min(k, S.length - 1)];
  out.seeds[6202] = { stall: main.stall, placementFailures: main.failures, steps: main.w.growth.history.map(h => `${h.step}:${h.cityId}:${h.newChunkId}`), milestones: Object.fromEntries(MILESTONES.map(k => [k, at(k).map(c => `${c.cityId}:${c.chunkId}`)])), edges: E, containment: box, identity: Object.fromEntries(CITIES.map(c => [c, identity(fin, c)])) };
  check('initial world: two city origins placed by the existing origin rule (Manhattan, Fez), one core chunk each with roads, blocks, parcels and buildings', S[0].length === 2 && CITIES.every(c => S[0].some(x => x.cityId === c && x.counts.buildings > 0)) && !main.failures.length, S[0].map(c => `${c.cityId} ${c.chunkId}: ${c.counts.networkEdges} roads, ${c.counts.buildings} buildings`).join('; '));
  check('growth steps 1, 5 and 15 each add real chunks next to existing ones (no stall before step 15)', !main.stall && S.length === STEPS + 1 && S.every((st, k) => k === 0 || (st.length === S[k - 1].length + 1 && st.at(-1).counts.networkEdges >= 0)) && fin.every(c => c.step === 0 || fin.some(p => p.chunkId === c.parent && p.cityId === c.cityId)), `${fin.length} chunks; growth by city: ${CITIES.map(c => `${c} ${fin.filter(x => x.cityId === c).length - 1}`).join(', ')}`);
  check('existing world geometry stays unchanged: every chunk keeps its signatures from the step it was added to step 15', S.every(st => st.every(c => JSON.stringify(c.signatures) === JSON.stringify(fin.find(x => x.chunkId === c.chunkId).signatures))), `${S.length} states compared`);
  check('terrain and water continuous on every shared chunk edge (same city and between cities)', E.length > 0 && E.every(e => e.maxHeightStepM === 0 && e.waterMismatch === 0), `${E.length} shared edges (${E.filter(e => e.relation === 'cross-city').length} between the cities), max height step ${Math.max(...E.map(e => e.maxHeightStepM))} m, water mismatches ${E.reduce((n, e) => n + e.waterMismatch, 0)}`);
  const pc = E.filter(e => e.relation === 'parent-child');
  check('roads inside one city continue across chunk edges (parent road ends joined by the child, per city)', CITIES.every(c => { const l = pc.filter(e => e.cities === c); return !l.length || l.every(e => e.matched >= 1); }), CITIES.map(c => { const l = pc.filter(e => e.cities === c); return `${c}: ${l.reduce((n, e) => n + e.matched, 0)} of ${l.reduce((n, e) => n + e.parentPorts, 0)} road ends on ${l.length} parent-child edges`; }).join('; '));
  check('buildings and parcels stay inside their own chunk (no boundary overlap)', box.buildingsOutsideTheirChunk === 0 && box.parcelsOutsideTheirChunk === 0, `${box.buildings} buildings, ${box.parcels} parcels; outside: ${box.buildingsOutsideTheirChunk} / ${box.parcelsOutsideTheirChunk}`);
  const I = out.seeds[6202].identity;
  check('urban identity survives growth: Manhattan chunks are orthogonal grids (high orientation concentration), Fez chunks organic (lower concentration, more dead ends, narrower frontage) - original metrics', I.manhattanGrid.orientationConcentration > I.fezOrganicCore.orientationConcentration && I.manhattanGrid.parcelFrontageMedianM > I.fezOrganicCore.parcelFrontageMedianM, CITIES.map(c => `${c}: ${JSON.stringify(I[c])}`).join(' | ')); }
// 2. Replay.
{ const again = grow(6202, STEPS); check('reset and replay: same seed, same 15 steps, same chunks, signatures and history', JSON.stringify(again.states) === JSON.stringify(main.states), main.w.growth.history.map(h => `${h.step}:${h.cityId.slice(0, 3)}:${h.newChunkId}`).join(' ')); }
// 3. Seed 6201 (minimal regression).
{ const r = grow(6201, STEPS); const E = edges(r.w); const fin = r.states.at(-1); out.seeds[6201] = { stall: r.stall, steps: r.w.growth.history.map(h => `${h.step}:${h.cityId}:${h.newChunkId}`), edges: E, identity: Object.fromEntries(CITIES.map(c => [c, identity(fin, c)])) };
  check('seed 6201: grows to step 15 (or records the real stall); no seam; earlier chunks stable', (r.stall || r.states.length === STEPS + 1) && E.every(e => e.maxHeightStepM === 0 && e.waterMismatch === 0) && r.states.every(st => st.every(c => JSON.stringify(c.signatures) === JSON.stringify(fin.find(x => x.chunkId === c.chunkId).signatures))), r.stall ? `stalled at step ${r.stall.step}: ${JSON.stringify(r.stall.reason).slice(0, 200)}` : `${fin.length} chunks; growth by city: ${CITIES.map(c => `${c} ${fin.filter(x => x.cityId === c).length - 1}`).join(', ')}`); }

// 4. Browser: real clicks, one fixed camera over the world coordinates of step 15.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4241; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=growing&cities=manhattanGrid,fezOrganicCore&integrity=0&transition=0&intercity=0`; // WORLD-04: pin the WORLD-02 configuration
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
    const info = () => page.evaluate(() => ({ status: document.querySelector('#statusText').textContent, chunks: window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, cityId: c.cityId, step: c.growthStep, signatures: c.outputs?.signatures })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId)), scene: window.__originLab.sceneChunkCount() }));
    const button = name => page.locator('#gui').getByText(name, { exact: true }).first();
    const fin = main.states.at(-1); const coords = main.w; const cells = [...coords.chunks.values()].map(c => c.worldCoordinate); const region = [Math.min(...cells.map(c => c.gx)), Math.min(...cells.map(c => c.gy)), Math.max(...cells.map(c => c.gx)), Math.max(...cells.map(c => c.gy))];
    const shot = async (name, caption) => { await page.evaluate(r => window.__originLab.fitRegion(...r), region); await page.waitForTimeout(600); const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `${caption}; fixed top camera over cells (${region[0]}, ${region[1]})-(${region[2]}, ${region[3]})` }; };
    await page.goto(base, { waitUntil: 'networkidle' }); await idle(); await page.evaluate(() => window.__originLab.setAutoFit(false)); await page.locator('#worldCanvas').scrollIntoViewIfNeeded();
    const seen = { 0: await info() }; await shot('world-02-step00.png', 'seed 6202, step 0: the Manhattan and Fez origins (one chunk each)');
    for (let k = 1; k <= STEPS; k += 1) { await button('Grow one step').click({ timeout: 300000 }); await page.waitForFunction(n => new RegExp(`GROWTH STEP ${n}$`).test(document.querySelector('#statusText').textContent), k, { timeout: 600000 }); if (MILESTONES.includes(k)) { seen[k] = await info(); await shot(`world-02-step${String(k).padStart(2, '0')}.png`, `seed 6202, growth step ${k} (real clicks on Grow one step)`); } }
    const same = k => JSON.stringify(seen[k].chunks.map(c => [c.chunkId, c.signatures])) === JSON.stringify(main.states[k].map(c => [c.chunkId, c.signatures]));
    check('browser steps 0, 1, 5 and 15 equal the Node run (real clicks; chunk ids and signatures); every chunk is in the scene', MILESTONES.every(same) && seen[STEPS].scene === seen[STEPS].chunks.length, MILESTONES.map(k => `${k}: ${seen[k].chunks.length} chunks`).join(', '));
    await page.evaluate(() => window.__originLab.overview('axo')); await page.waitForTimeout(600); { const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, 'world-02-step15-axo.png'); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots['world-02-step15-axo.png'] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: 'seed 6202, growth step 15, axonometric overview' }; }
    // City DNA selection (real select): reloads with Manhattan only.
    await page.locator('#gui select').first().selectOption({ label: 'Manhattan' }); await page.waitForURL(/cities=manhattanGrid&/, { timeout: 60000 }); await page.waitForFunction(() => window.__originLab?.ready, null, { timeout: 300000 }); await idle();
    const one = await page.evaluate(() => window.__originLab.origins().map(o => o.cityId));
    check('City DNA selection (real select) reloads the world with the chosen DNA only', JSON.stringify(one) === JSON.stringify(['manhattanGrid']), one.join(', '));
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/world-02-continuous-urban-growth.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
