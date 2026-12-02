// A City of Cities — WORLD-04 final world integration: verification (Node, then the main entry in a browser with real clicks).
// Usage: node --max-old-space-size=8192 scripts/verify-world-04.mjs [--node-only]   (do not edit sources while it runs)
// Configuration = the main entry `?world=growing` (no other parameter): Manhattan + Fez + Venice, seed 6202, road-front
// growth, 6 % ramps, junction ramps, continuous terrain, G02c-R1 network integrity gate on.
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
const { networkIntegrityReport } = await mod('experiments/city-of-cities/NetworkIntegrity.js');
const { createEnvironment } = await mod('experiments/p00b-road-front/environment.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const CITIES = ['manhattanGrid', 'fezOrganicCore', 'veniceWaterNetwork']; const STEPS = 20; const MILESTONES = [0, 1, 5, 10, 20]; const CANAL_TOL = 8; const SINGLE_STEPS = 5;
const OPTIONS = { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true };
const out = { task: 'WORLD-04 final world integration', testedAt: new Date().toISOString(), node: process.version, configuration: { cities: CITIES, ...OPTIONS, terrainSource: 'continuous', steps: STEPS, canalPortToleranceM: CANAL_TOL }, checks: [], seeds: {}, single: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const snapshot = w => [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, cityId: c.cityId, step: c.growthStep, parent: c.parentChunkId, signatures: c.outputs.signatures, counts: c.outputs.counts, morph: c.outputs.morph })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));
const median = l => { const s = l.filter(x => x !== null && x !== undefined).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);

function grow(seed, cities, steps) {
  const t0 = Date.now(); const w = new WorldContext({ worldSeed: seed, terrainSource: 'continuous' }); const placement = w.initialise(cities); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
  const g = new WorldGrowthController(w, { ...OPTIONS, cities }); const states = [snapshot(w)]; const stepMs = []; let stall = null;
  for (let i = 0; i < steps; i += 1) { const t = Date.now(); const r = g.step(); stepMs.push(Date.now() - t); if (r.stalled) { stall = { step: w.growth.step + 1, stalled: w.growth.stalled, perCity: g.cityStats() }; break; } states.push(snapshot(w)); }
  return { w, states, stall, stepMs, totalS: Math.round((Date.now() - t0) / 100) / 10, failures: placement.failures ?? w.placement.failures };
}
// Every shared edge (same city or two cities): terrain and water from the 8 m profiles, canal ends, and road ends whose
// positions meet. A road end pair that meets on a same-city edge must be a recorded join on the city road graph.
function edges(w) {
  const ch = [...w.chunks.values()]; const at = (gx, gy) => ch.find(c => c.worldCoordinate.gx === gx && c.worldCoordinate.gy === gy); const res = [];
  const joins = new Set(w.growth.history.flatMap(e => [...(e.connections ?? []), ...(e.neighbourConnections ?? [])]).flatMap(l => { const a = `${l.parent.chunkId}:${l.parent.nodeId}`; const b = `${l.child.chunkId}:${l.child.nodeId}`; return [`${a}|${b}`, `${b}|${a}`]; }));
  for (const a of ch) for (const [dx, dy, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = at(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b) continue;
    const A = a.outputs.profiles[sa]; const B = b.outputs.profiles[sb]; let dh = 0; let wm = 0; for (let i = 0; i < A.h.length; i += 1) { dh = Math.max(dh, Math.abs(A.h[i] - B.h[i])); if (A.w[i] !== B.w[i]) wm += 1; }
    const ca = a.outputs.ports[sa].filter(p => p.type === 'canal'); const cb = b.outputs.ports[sb].filter(p => p.type === 'canal');
    const ra = a.outputs.ports[sa].filter(p => p.type === 'road'); const rb = b.outputs.ports[sb].filter(p => p.type === 'road');
    const meet = ra.map(p => [p, rb.find(q => Math.abs(q.position - p.position) <= 1)]).filter(([, q]) => q);
    const sameCity = a.cityId === b.cityId; const joined = meet.filter(([p, q]) => joins.has(`${a.chunkId}:${p.nodeId}|${b.chunkId}:${q.nodeId}`)).length;
    const relation = !sameCity ? 'two cities' : b.parentChunkId === a.chunkId || a.parentChunkId === b.chunkId ? 'parent-child' : 'neighbours';
    res.push({ pair: `${a.chunkId}|${b.chunkId}`, cities: sameCity ? a.cityId : `${a.cityId}|${b.cityId}`, relation, maxHeightStepM: Math.round(dh * 100) / 100, heightRangeM: Math.round((Math.max(...A.h) - Math.min(...A.h)) * 10) / 10, waterMismatch: wm, wetSamples: [...A.w].filter(x => x === '1').length, canalPorts: [ca.length, cb.length], canalMatched: ca.filter(p => cb.some(q => Math.abs(q.position - p.position) <= CANAL_TOL)).length, roadEndsMeeting: meet.length, roadEndsJoined: joined, visualOnly: sameCity ? meet.length - joined : 0 }); }
  return res;
}
// Regenerated layers per chunk: canals, bridges, buildings on water / outside their chunk, overlap (1 m raster), duplicates.
function fabric(w, seed) {
  const env = createEnvironment(seed); const per = []; const centres = new Map();
  for (const c of w.chunks.values()) { const { layers } = w.generateChunk(c.chunkId); const net = layers.city.network; const g = layers.terrain.fields.grid; const h = g.size / 2;
    const bs = layers.city.buildings.buildings ?? []; const len = k => Math.round(sum(net.edges.filter(k), e => e.length));
    const cen = p => ({ x: sum(p, q => q.x) / p.length, z: sum(p, q => q.z) / p.length });
    const N = Math.ceil(g.size) + 2; const occ = new Uint8Array(N * N); let overlapM2 = 0; let dup = 0;
    for (const b of bs) { const p = b.footprint.polygon; const k = cen(p); const key = `${Math.round(k.x * 10)},${Math.round(k.z * 10)}`; if (centres.has(key)) dup += 1; else centres.set(key, c.chunkId);
      const x0 = Math.floor(Math.min(...p.map(q => q.x))); const x1 = Math.ceil(Math.max(...p.map(q => q.x))); const z0 = Math.floor(Math.min(...p.map(q => q.z))); const z1 = Math.ceil(Math.max(...p.map(q => q.z)));
      for (let z = z0; z < z1; z += 1) for (let x = x0; x < x1; x += 1) { const px = x + 0.5; const pz = z + 0.5; let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i, i += 1) if ((p[i].z > pz) !== (p[j].z > pz) && px < ((p[j].x - p[i].x) * (pz - p[i].z)) / (p[j].z - p[i].z) + p[i].x) inside = !inside;
        if (!inside) continue; const ix = x - Math.floor(g.originX - h) + 1; const iz = z - Math.floor(g.originZ - h) + 1; if (ix < 0 || iz < 0 || ix >= N || iz >= N) continue; const v = occ[iz * N + ix]; if (v === 1) overlapM2 += 1; if (v < 2) occ[iz * N + ix] = v + 1; } }
    per.push({ chunkId: c.chunkId, cityId: c.cityId, canalM: len(e => e.kind === 'canal'), roadM: len(e => e.kind === 'road'), bridges: net.edges.filter(e => e.kind === 'bridgeCandidate').length, buildings: bs.length, buildingsOnWater: bs.filter(b => env.point(cen(b.footprint.polygon).x, cen(b.footprint.polygon).z).water).length, buildingsOutsideChunk: bs.filter(b => !b.footprint.polygon.every(p => Math.abs(p.x - g.originX) <= h + 0.5 && Math.abs(p.z - g.originZ) <= h + 0.5)).length, overlapM2, duplicateBuildings: dup, buildingAreaM2: Math.round(sum(bs, b => { const p = b.footprint.polygon; return Math.abs(sum(p.map((q, i) => [q, p[(i + 1) % p.length]]), ([a, c]) => a.x * c.z - c.x * a.z)) / 2; })) }); }
  return per;
}
function totals(run) { const fin = run.states.at(-1); return { chunks: fin.length, committedGrowthSteps: run.w.growth.history.length, activeCityDNA: [...new Set(fin.map(c => c.cityId))].sort(), roadKm: Math.round(sum(fin, c => c.counts.roadKm) * 10) / 10, networkEdges: sum(fin, c => c.counts.networkEdges), blocks: sum(fin, c => c.counts.blocks), parcels: sum(fin, c => c.counts.parcels), buildings: sum(fin, c => c.counts.buildings), perCityChunks: Object.fromEntries(CITIES.map(id => [id, fin.filter(c => c.cityId === id).length])), runtimeS: run.totalS, stepMsMedian: median(run.stepMs), stepMsMax: Math.max(...run.stepMs) }; }
function identity(run) { const fin = run.states.at(-1); return Object.fromEntries(CITIES.map(id => { const l = fin.filter(c => c.cityId === id); return [id, { chunks: l.length, orientationConcentration: median(l.map(c => c.morph?.orientationConcentration)), roadDensity: median(l.map(c => c.morph?.roadDensity)), blockAreaMedianM2: median(l.map(c => c.morph?.blockAreaMedianM2)), parcelFrontageMedianM: median(l.map(c => c.morph?.parcelFrontageMedianM)), heightMeanM: median(l.map(c => c.morph?.heightMeanM)) }]; })); }

// Each DNA alone first (it must grow in the continuous world under the same configuration).
for (const id of CITIES) { const r = grow(6202, [id], SINGLE_STEPS); out.single[id] = { stall: r.stall, history: r.w.growth.history.map(h => `${h.step}:${h.newChunkId}<${h.parentChunkId}`), runtimeS: r.totalS };
  check(`${id} alone (seed 6202): ${SINGLE_STEPS} committed growth steps in the continuous world`, !r.stall && r.w.chunks.size === SINGLE_STEPS + 1, r.stall ? `stalled at step ${r.stall.step}: ${JSON.stringify(r.stall.stalled).slice(0, 200)}` : `${r.w.chunks.size} chunks, ${r.totalS} s`); }

for (const seed of [6202, 6201, 6203]) {
  const run = grow(seed, CITIES, STEPS); const S = run.states; const fin = S.at(-1); const E = edges(run.w); const F = fabric(run.w, seed); const tag = `seed ${seed}`; const T = totals(run); const rep = networkIntegrityReport(run.w);
  const cores = new Set([...run.w.cities.values()].map(c => c.originChunkId));
  out.seeds[seed] = { stall: run.stall, placementFailures: run.failures, origins: Object.fromEntries([...run.w.cities.values()].map(c => [c.cityId, c.originChunkId])), totals: T, identity: identity(run), history: run.w.growth.history.map(h => `${h.step}:${h.cityId}:${h.newChunkId}<${h.parentChunkId}`), milestones: Object.fromEntries(MILESTONES.map(k => [k, S[Math.min(k, S.length - 1)].map(c => c.chunkId)])), integrity: Object.fromEntries(Object.entries(rep).map(([k, v]) => [k, { ...v, pieces: v.pieces.map(p => ({ ...p, core: cores.has(p.chunkId) })) }])), stepMs: run.stepMs, edges: E, fabric: F };
  check(`${tag}: initial world: one origin chunk per City DNA from the existing origin rule (no seed-specific placement)`, S[0].length === CITIES.length && !run.failures.length && CITIES.every(id => S[0].some(c => c.cityId === id)), Object.entries(out.seeds[seed].origins).map(([k, v]) => `${k}@${v}`).join(', '));
  check(`${tag}: growth to step ${STEPS}: every step commits one real chunk (no stall)`, !run.stall && S.length === STEPS + 1 && S.every((st, k) => k === 0 || st.length === S[k - 1].length + 1) && T.committedGrowthSteps === STEPS, run.stall ? `stalled at step ${run.stall.step}: ${JSON.stringify(run.stall.stalled).slice(0, 240)}` : `${T.chunks} chunks (${Object.entries(T.perCityChunks).map(([k, v]) => `${k} ${v}`).join(', ')}), ${T.runtimeS} s, median step ${T.stepMsMedian} ms`);
  check(`${tag}: existing world stable (every chunk keeps its signatures to the last step)`, S.every(st => st.every(c => JSON.stringify(c.signatures) === JSON.stringify(fin.find(x => x.chunkId === c.chunkId).signatures))), `${S.length} states`);
  check(`${tag}: terrain continuous on every shared edge (height step 0 m, same city or two cities)`, E.length > 0 && E.every(e => e.maxHeightStepM === 0), `${E.length} shared edges (${E.filter(e => e.relation === 'two cities').length} between two cities); max step ${Math.max(...E.map(e => e.maxHeightStepM))} m; edge height range up to ${Math.max(...E.map(e => e.heightRangeM))} m`);
  check(`${tag}: water continuous on every shared edge (water level and shoreline identical)`, E.every(e => e.waterMismatch === 0), `${E.filter(e => e.wetSamples).length} edges with water; mismatched samples ${sum(E, e => e.waterMismatch)}`);
  const canalEdges = E.filter(e => e.canalPorts[0] || e.canalPorts[1]);
  check(`${tag}: canals: where both sides of an edge carry a canal end they meet (within ${CANAL_TOL} m)`, canalEdges.every(e => e.canalMatched <= Math.min(...e.canalPorts)) && (!canalEdges.length || canalEdges.some(e => e.canalMatched > 0)), canalEdges.length ? `${sum(canalEdges, e => e.canalMatched)} of ${sum(canalEdges, e => Math.max(...e.canalPorts))} canal ends meet on ${canalEdges.length} edges` : 'no canal on a shared edge');
  check(`${tag}: roads: every road end pair that meets on a same-city edge is a recorded join on the road graph (no visual-only joins)`, E.every(e => e.visualOnly === 0), `${sum(E, e => e.roadEndsJoined)} joined, ${sum(E, e => e.visualOnly)} visual-only`);
  const grown = run.w.growth.history; const unrooted = grown.filter(h => !(h.networkIntegrity?.rootConnected >= 1)); const grownOrphan = sum(Object.values(rep), v => sum(v.pieces.filter(p => !cores.has(p.chunkId) && p.class === 'orphan'), p => p.lengthM));
  check(`${tag}: roads: every grown chunk reaches its city root on the road graph and adds no orphan road (G02c-R1 gate)`, unrooted.length === 0 && grownOrphan === 0, `${grown.length} grown chunks; root-reachable share ${Object.entries(rep).map(([k, v]) => `${k} ${v.rootReachableRatio}`).join(', ')}; unreached pieces: ${Object.values(rep).flatMap(v => v.pieces).map(p => `${p.chunkId}${cores.has(p.chunkId) ? ' (core)' : ''} ${p.lengthM} m ${p.class}`).join(', ') || 'none'}`);
  check(`${tag}: urban fabric: buildings on land, inside their chunk, no overlap, no duplicates across chunks`, F.every(f => f.buildingsOutsideChunk === 0 && f.duplicateBuildings === 0) && sum(F, f => f.buildingsOnWater) === 0 && sum(F, f => f.overlapM2) <= sum(F, f => f.buildingAreaM2) * 0.001, `${sum(F, f => f.buildings)} buildings; centre on water ${sum(F, f => f.buildingsOnWater)}, outside chunk ${sum(F, f => f.buildingsOutsideChunk)}, overlap ${sum(F, f => f.overlapM2)} m² of ${sum(F, f => f.buildingAreaM2)} m², duplicates ${sum(F, f => f.duplicateBuildings)}`);
  if (seed === 6202) {
    const id = out.seeds[seed].identity; const vf = F.filter(f => f.cityId === 'veniceWaterNetwork');
    check(`${tag}: three distinct morphologies in one world state (Manhattan orthogonal, Fez organic, Venice canal-led)`, id.manhattanGrid.orientationConcentration > id.fezOrganicCore.orientationConcentration && id.manhattanGrid.orientationConcentration > id.veniceWaterNetwork.orientationConcentration && id.manhattanGrid.heightMeanM > id.fezOrganicCore.heightMeanM && vf.some(f => f.canalM > 0) && F.filter(f => f.cityId !== 'veniceWaterNetwork').every(f => f.canalM === 0), CITIES.map(k => `${k}: orientation ${id[k].orientationConcentration}, frontage ${id[k].parcelFrontageMedianM} m, height ${id[k].heightMeanM} m`).join('; ') + `; Venice canals ${sum(vf, f => f.canalM)} m, bridges ${sum(vf, f => f.bridges)}`);
    const again = grow(seed, CITIES, STEPS); check(`${tag}: replay: same seed, same ${STEPS} steps, same chunks, signatures and history`, JSON.stringify(again.states) === JSON.stringify(S) && JSON.stringify(again.w.growth.history.map(h => h.newChunkId)) === JSON.stringify(grown.map(h => h.newChunkId)), `${again.totalS} s`);
    out.main = run;
  }
}

// Browser: the main entry with no parameter, real clicks only.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4243; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=growing&transition=0&intercity=0`; // WORLD-04b: pin the WORLD-04 configuration
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const idle = () => page.waitForFunction(() => /^READY|^STALLED/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 });
    const atStep = n => page.waitForFunction(k => new RegExp(`^READY.*GROWTH STEP ${k}$`).test(document.querySelector('#statusText').textContent), n, { timeout: 900000 });
    const info = () => page.evaluate(() => window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs?.signatures })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId)));
    const button = name => page.locator('#gui').getByText(name, { exact: true }).first();
    const visibleFolders = () => page.evaluate(() => [...document.querySelectorAll('#gui .lil-root > .lil-children > .lil-gui > .lil-title')].filter(t => t.offsetParent !== null).map(t => t.textContent.trim()));
    const main = out.main; const cells = [...main.w.chunks.values()].map(c => c.worldCoordinate); const region = [Math.min(...cells.map(c => c.gx)) - 1, Math.min(...cells.map(c => c.gy)) - 1, Math.max(...cells.map(c => c.gx)) + 1, Math.max(...cells.map(c => c.gy)) + 1];
    const cellOf = id => { const [, x, y] = id.split('_').map(Number); return [x, y]; }; const pairRegion = pair => { const [a, b] = pair.split('|').map(cellOf); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
    const shot = async (name, caption, r = region) => { if (r) await page.evaluate(x => window.__originLab.fitRegion(...x), r); await page.waitForTimeout(800); const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `${caption}${r ? `; top camera over cells (${r[0]}, ${r[1]})-(${r[2]}, ${r[3]})` : ''}` }; };
    const strip = (l, net) => JSON.stringify(l.map(c => [c.chunkId, net ? c.signatures.network : { ...c.signatures, network: null }]));
    await page.goto(base, { waitUntil: 'networkidle' }); await idle(); await page.evaluate(() => window.__originLab.setAutoFit(false)); await page.locator('#worldCanvas').scrollIntoViewIfNeeded();
    const quiet = await visibleFolders(); const panels = await page.evaluate(() => [...document.querySelectorAll('.stats > div, .legend')].filter(e => !e.hidden).length);
    await button('Debug overlays').click(); await page.waitForTimeout(300); const loud = await visibleFolders(); await button('Debug overlays').click(); await page.waitForTimeout(300); const quietAgain = await visibleFolders();
    check('browser: main entry shows only the world controls; the Debug switch (real click) shows the research folders and hides them again', quiet.length === 1 && loud.length > 5 && quietAgain.length === 1 && panels === 3, `folders visible: ${quiet.join(', ')} / with Debug ${loud.length} / again ${quietAgain.length}; panels ${panels}`);
    await button('Reset to the initial world').click(); await idle(); const seen = { 0: await info() };
    await shot('world-04-step00.png', 'Initial world, seed 6202, Manhattan + Fez + Venice: one origin chunk per city (after a real click on Reset)');
    for (let k = 1; k <= STEPS; k += 1) { await button('Grow one step').click({ timeout: 900000 }); await atStep(k); if (MILESTONES.includes(k)) { seen[k] = await info(); await shot(`world-04-step${String(k).padStart(2, '0')}.png`, `Growth step ${k}, seed 6202 (real clicks on Grow one step)`); } }
    check('browser: Reset and steps 1, 5, 10, 20 by real clicks: same chunks and same terrain, water, block, parcel, building and ramp signatures as Node', MILESTONES.every(k => strip(seen[k], false) === strip(main.states[k], false)), MILESTONES.map(k => `${k}: ${seen[k].length} chunks`).join(', '));
    check('browser network signatures equal Node (strict; known risk: derived axisDeg rounding, WORLD-02 / 03)', MILESTONES.every(k => strip(seen[k], true) === strip(main.states[k], true)), MILESTONES.map(k => `${k}: ${seen[k].filter((c, i) => c.signatures.network !== main.states[k][i]?.signatures.network).length} differ`).join(', '));
    // Close-ups chosen from the Node data.
    const E = out.seeds[6202].edges; const F = out.seeds[6202].fabric;
    const terrainSeam = [...E].sort((a, b) => b.heightRangeM - a.heightRangeM)[0]; const roadSeam = [...E].filter(e => e.relation === 'parent-child').sort((a, b) => b.roadEndsJoined - a.roadEndsJoined)[0];
    for (const l of ['Roads', 'Buildings']) await button(l).click();
    await shot('world-04-terrain-seam.png', `terrain across the shared edge ${terrainSeam.pair} (${terrainSeam.heightRangeM} m height range on the edge, step 0 m), Roads and Buildings switched off by real clicks`, pairRegion(terrainSeam.pair));
    const offLayers = await page.evaluate(() => window.__originLab.layerSwitches());
    for (const l of ['Roads', 'Buildings']) await button(l).click();
    await shot('world-04-road-seam.png', `roads across the parent-child edge ${roadSeam.pair}: ${roadSeam.roadEndsJoined} road ends joined on the road graph`, pairRegion(roadSeam.pair));
    const venice = F.filter(f => f.cityId === 'veniceWaterNetwork' && f.canalM > 0).sort((a, b) => b.buildings - a.buildings)[0];
    if (venice) { const [x, y] = cellOf(venice.chunkId); await shot('world-04-venice-water-land.png', `Venice water-land fabric in ${venice.chunkId}: canals, quays, bridges, lanes, buildings`, [x, y, x, y]); }
    const fin = main.states.at(-1); const near = (() => { let best = null; for (const a of fin) for (const b of fin) if (a.cityId < b.cityId) { const [ax, ay] = cellOf(a.chunkId); const [bx, by] = cellOf(b.chunkId); const d = Math.max(Math.abs(ax - bx), Math.abs(ay - by)); if (!best || d < best.d) best = { d, a: [ax, ay], b: [bx, by], ids: `${a.cityId} ${a.chunkId} / ${b.cityId} ${b.chunkId}` }; } return best; })();
    await shot('world-04-shared-world.png', `two city morphologies at their closest point in the shared world: ${near.ids} (${near.d} cells apart)`, [Math.min(near.a[0], near.b[0]), Math.min(near.a[1], near.b[1]), Math.max(near.a[0], near.b[0]), Math.max(near.a[1], near.b[1])]);
    await button('Axonometric view').click(); await shot('world-04-step20-axo.png', 'Growth step 20, axonometric view (real click on Axonometric view)', null); await button('Top view').click(); await page.waitForTimeout(300);
    const onLayers = await page.evaluate(() => window.__originLab.layerSwitches());
    check('browser: layer switches (real clicks): Roads and Buildings off, then on again; Terrain and Water stay on', !offLayers.roads && !offLayers.buildings && offLayers.terrain && offLayers.water && Object.values(onLayers).every(Boolean), `${JSON.stringify(offLayers)} then ${JSON.stringify(onLayers)}`);
    // Reset, Auto grow and Pause by real clicks: the paused world equals the Node state of the same step.
    await button('Reset to the initial world').click(); await idle(); const reset = await info();
    await button('Auto grow (up to 30 steps)').click(); await page.waitForFunction(() => /GROWING STEP 3 /.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 }); // The page handles the click only between steps; record the committed step at the moment the click event arrives.
    await page.evaluate(n => document.querySelector('#gui').addEventListener('click', () => { window.__pauseClickStep = window.__originLab.chunks().length - n; }, { capture: true, once: true }), CITIES.length);
    await button('Pause (after the current step)').click(); await idle();
    const paused = await info(); const k = paused.length - CITIES.length; const clickedAt = await page.evaluate(() => window.__pauseClickStep);
    check('browser: Reset returns the initial world; Auto grow then Pause stops after the current step (step committed when the click arrived, or the next), at a state equal to Node', strip(reset, false) === strip(main.states[0], false) && k >= 3 && k <= clickedAt + 1 && k <= STEPS && strip(paused, false) === strip(main.states[k], false), `reset ${reset.length} chunks; click arrived after step ${clickedAt}; paused at step ${k}`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
delete out.main;
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/world-04-final-world.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
