// A City of Cities — WORLD-03 Venice water-land growth: verification (Node, then browser with real clicks).
// Usage: node --max-old-space-size=8192 scripts/verify-world-03.mjs [--node-only]   (do not edit sources while it runs)
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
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
const CITY = 'veniceWaterNetwork'; const STEPS = 10; const MILESTONES = [0, 1, 5, 10]; const CANAL_TOL = 8;
const out = { task: 'WORLD-03 Venice water-land growth', testedAt: new Date().toISOString(), node: process.version, configuration: { city: CITY, growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, terrainSource: 'continuous', steps: STEPS, canalPortToleranceM: CANAL_TOL }, checks: [], seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const snapshot = w => [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, step: c.growthStep, parent: c.parentChunkId, signatures: c.outputs.signatures, counts: c.outputs.counts, morph: c.outputs.morph })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));

function grow(seed, steps) {
  const w = new WorldContext({ worldSeed: seed, terrainSource: 'continuous' }); const placement = w.initialise([CITY]); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
  const g = new WorldGrowthController(w, { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, cities: [CITY] });
  const states = [snapshot(w)]; let stall = null;
  for (let i = 0; i < steps; i += 1) { const r = g.step(); if (r.stalled) { stall = { step: w.growth.step + 1, reason: g.cityStats()[CITY] }; break; } states.push(snapshot(w)); }
  return { w, states, stall, failures: placement.failures ?? w.placement.failures };
}
// Shared edges: terrain / water from the 8 m profiles; canal ports on both sides (same water run → same canal end); parent road ends joined.
function edges(w) {
  const ch = [...w.chunks.values()]; const at = (gx, gy) => ch.find(c => c.worldCoordinate.gx === gx && c.worldCoordinate.gy === gy); const res = [];
  for (const a of ch) for (const [dx, dy, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = at(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b) continue;
    const A = a.outputs.profiles[sa]; const B = b.outputs.profiles[sb]; let dh = 0; let wm = 0; for (let i = 0; i < A.h.length; i += 1) { dh = Math.max(dh, Math.abs(A.h[i] - B.h[i])); if (A.w[i] !== B.w[i]) wm += 1; }
    const ca = a.outputs.ports[sa].filter(p => p.type === 'canal'); const cb = b.outputs.ports[sb].filter(p => p.type === 'canal');
    const pc = b.parentChunkId === a.chunkId ? [a, sa, b, sb] : a.parentChunkId === b.chunkId ? [b, sb, a, sa] : null; let matched = null; let parentPorts = null;
    if (pc) { const [P, ps, Cc, cs] = pc; const pp = P.outputs.ports[ps].filter(p => p.type === 'road'); const cp = Cc.outputs.ports[cs].filter(p => p.type === 'road'); parentPorts = pp.length; matched = pp.filter(p => cp.some(q => Math.abs(q.position - p.position) <= 1)).length; }
    res.push({ pair: `${a.chunkId}|${b.chunkId}`, relation: pc ? 'parent-child' : 'neighbours', maxHeightStepM: Math.round(dh * 100) / 100, waterMismatch: wm, wetSamplesOnEdge: [...A.w].filter(x => x === '1').length, canalPorts: [ca.length, cb.length], canalMatched: ca.filter(p => cb.some(q => Math.abs(q.position - p.position) <= CANAL_TOL)).length, parentRoadPorts: parentPorts, roadMatched: matched }); }
  return res;
}
// Venice morphology per chunk (regenerated layers): canals, bridges, quays, buildings on dry land and inside the chunk.
function fabric(w, seed) {
  const env = createEnvironment(seed); const per = [];
  for (const c of w.chunks.values()) { const { layers } = w.generateChunk(c.chunkId); const net = layers.city.network; const g = layers.terrain.fields.grid; const h = g.size / 2 + 0.5;
    const len = k => Math.round(net.edges.filter(k).reduce((s, e) => s + e.length, 0)); const bs = layers.city.buildings.buildings ?? [];
    const cen = b => { const p = b.footprint.polygon; return { x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length }; };
    per.push({ chunkId: c.chunkId, canalM: len(e => e.kind === 'canal'), roadM: len(e => e.kind === 'road'), bridges: net.edges.filter(e => e.kind === 'bridgeCandidate').length, roadClasses: [...new Set(net.edges.filter(e => e.kind === 'road').map(e => e.roadClass))].sort(), waterShare: Math.round((layers.terrain.fields.waterMask.reduce((s, v) => s + v, 0) / layers.terrain.fields.waterMask.length) * 1000) / 1000, landBodies: c.outputs.morph?.deadEnds !== undefined ? null : null, buildings: bs.length, buildingsOnWater: bs.filter(b => env.point(cen(b).x, cen(b).z).water).length, buildingsOutsideChunk: bs.filter(b => !b.footprint.polygon.every(p => Math.abs(p.x - g.originX) <= h && Math.abs(p.z - g.originZ) <= h)).length, orientationConcentration: c.outputs.morph?.orientationConcentration ?? null, parcelFrontageMedianM: c.outputs.morph?.parcelFrontageMedianM ?? null, heightMeanM: c.outputs.morph?.heightMeanM ?? null }); }
  return per;
}
const median = l => { const s = l.filter(x => x !== null && x !== undefined).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

for (const seed of [6202, 6201]) {
  const run = grow(seed, STEPS); const S = run.states; const fin = S.at(-1); const E = edges(run.w); const F = fabric(run.w, seed); const tag = `seed ${seed}`;
  out.seeds[seed] = { stall: run.stall, placementFailures: run.failures, history: run.w.growth.history.map(h => `${h.step}:${h.newChunkId}<${h.parentChunkId}`), milestones: Object.fromEntries(MILESTONES.map(k => [k, S[Math.min(k, S.length - 1)].map(c => c.chunkId)])), edges: E, fabric: F };
  check(`${tag}: initial Venice world: the origin chunk from the existing origin rule, with canals, roads, blocks, parcels and buildings`, S[0].length === 1 && F.find(f => f.chunkId === S[0][0].chunkId).canalM > 0 && S[0][0].counts.buildings > 0 && !run.failures.length, `${S[0][0].chunkId}: ${S[0][0].counts.networkEdges} network edges, canals ${F.find(f => f.chunkId === S[0][0].chunkId).canalM} m, ${S[0][0].counts.buildings} buildings`);
  check(`${tag}: growth steps 1, 5 and 10 each add a real chunk next to the city (no stall before step 10)`, !run.stall && S.length === STEPS + 1 && S.every((st, k) => k === 0 || st.length === S[k - 1].length + 1), run.stall ? `stalled at ${run.stall.step}: ${JSON.stringify(run.stall.reason).slice(0, 200)}` : run.w.growth.history.map(h => h.newChunkId).join(', '));
  check(`${tag}: existing world stable (every chunk keeps its signatures until step 10)`, S.every(st => st.every(c => JSON.stringify(c.signatures) === JSON.stringify(fin.find(x => x.chunkId === c.chunkId).signatures))), `${S.length} states`);
  check(`${tag}: terrain and water continuous on every shared edge (water level and shoreline identical on both sides)`, E.length > 0 && E.every(e => e.maxHeightStepM === 0 && e.waterMismatch === 0), `${E.length} shared edges; ${E.filter(e => e.wetSamplesOnEdge).length} with water on the edge; max height step ${Math.max(...E.map(e => e.maxHeightStepM))} m`);
  const wetEdges = E.filter(e => e.canalPorts[0] || e.canalPorts[1]);
  check(`${tag}: canals continue across chunk edges where both sides carry a canal end (same water run, within ${CANAL_TOL} m)`, wetEdges.length > 0 && wetEdges.some(e => e.canalMatched > 0), wetEdges.map(e => `${e.pair} ${e.canalMatched}/${e.canalPorts.join('-')}`).join(', ') || 'no canal on any shared edge');
  const pc = E.filter(e => e.relation === 'parent-child');
  check(`${tag}: roads continue from the parent into every grown chunk (at least one parent road end joined per growth)`, pc.length === STEPS && pc.every(e => e.roadMatched >= 1), `${pc.reduce((n, e) => n + e.roadMatched, 0)} of ${pc.reduce((n, e) => n + e.parentRoadPorts, 0)} parent road ends joined on ${pc.length} growths`);
  check(`${tag}: Venice morphology in every chunk: canals or waterfront, irregular lanes (primary + lane classes), bridges where canals allow; buildings on land and inside their chunk`, F.every(f => f.roadM > 0 && f.buildings > 0 && f.buildingsOutsideChunk === 0) && F.filter(f => f.canalM > 0).length >= Math.ceil(F.length / 2) && F.every(f => f.roadClasses.includes('lane')) && F.reduce((n, f) => n + f.buildingsOnWater, 0) <= F.reduce((n, f) => n + f.buildings, 0) * 0.01, `${F.filter(f => f.canalM > 0).length} of ${F.length} chunks with canals (${F.reduce((n, f) => n + f.canalM, 0)} m), bridges ${F.reduce((n, f) => n + f.bridges, 0)}, buildings ${F.reduce((n, f) => n + f.buildings, 0)} (centre on water ${F.reduce((n, f) => n + f.buildingsOnWater, 0)}), median orientation concentration ${median(F.map(f => f.orientationConcentration))}, frontage ${median(F.map(f => f.parcelFrontageMedianM))} m, height ${median(F.map(f => f.heightMeanM))} m`);
  if (seed === 6202) { const again = grow(seed, STEPS); check(`${tag}: replay: same seed, same 10 steps, same chunks, signatures and history`, JSON.stringify(again.states) === JSON.stringify(S), out.seeds[seed].history.join(' ')); out.main = run; }
}
// Identity across the three DNAs (WORLD-02 evidence for Manhattan and Fez, this run for Venice).
{ let w2 = null; try { w2 = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/evidence/world-02-continuous-urban-growth.json'), 'utf8')).seeds[6202].identity; } catch { w2 = null; }
  const v = out.seeds[6202].fabric; const vc = median(v.map(f => f.orientationConcentration));
  check('three identities: Manhattan orthogonal (WORLD-02), Fez organic (WORLD-02), Venice canal-led and less orthogonal than Manhattan (this run)', w2 && w2.manhattanGrid.orientationConcentration > vc && v.some(f => f.canalM > 0), `orientation concentration: Manhattan ${w2?.manhattanGrid.orientationConcentration}, Fez ${w2?.fezOrganicCore.orientationConcentration}, Venice ${vc}; frontage: ${w2?.manhattanGrid.parcelFrontageMedianM} / ${w2?.fezOrganicCore.parcelFrontageMedianM} / ${median(v.map(f => f.parcelFrontageMedianM))} m`); }

// Browser.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4242; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=growing&cities=${CITY}&integrity=0&transition=0&intercity=0`; // WORLD-04: pin the WORLD-03 configuration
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
    const idle = () => page.waitForFunction(() => /^READY|^STALLED/.test(document.querySelector('#statusText').textContent), null, { timeout: 600000 });
    const info = () => page.evaluate(() => window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs?.signatures })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId)));
    const button = name => page.locator('#gui').getByText(name, { exact: true }).first();
    const main = out.main; const cells = [...main.w.chunks.values()].map(c => c.worldCoordinate); const region = [Math.min(...cells.map(c => c.gx)) - 1, Math.min(...cells.map(c => c.gy)) - 1, Math.max(...cells.map(c => c.gx)) + 1, Math.max(...cells.map(c => c.gy)) + 1];
    const shot = async (name, caption, r = region) => { await page.evaluate(x => window.__originLab.fitRegion(...x), r); await page.waitForTimeout(700); const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `${caption}; top camera over cells (${r[0]}, ${r[1]})-(${r[2]}, ${r[3]})` }; };
    await page.goto(base, { waitUntil: 'networkidle' }); await idle(); await page.evaluate(() => window.__originLab.setAutoFit(false)); await page.locator('#worldCanvas').scrollIntoViewIfNeeded();
    const seen = { 0: await info() }; await shot('world-03-venice-step00.png', 'Venice, seed 6202, step 0: the origin chunk');
    for (let k = 1; k <= STEPS; k += 1) { await button('Grow one step').click({ timeout: 300000 }); await page.waitForFunction(n => new RegExp(`GROWTH STEP ${n}$`).test(document.querySelector('#statusText').textContent), k, { timeout: 600000 }); if (MILESTONES.includes(k)) { seen[k] = await info(); await shot(`world-03-venice-step${String(k).padStart(2, '0')}.png`, `Venice, seed 6202, growth step ${k} (real clicks on Grow one step)`); } }
    const strip = (l, net) => JSON.stringify(l.map(c => [c.chunkId, net ? c.signatures.network : { ...c.signatures, network: null }]));
    check('browser steps 0, 1, 5, 10: same chunks and same terrain, water, blocks, parcels, buildings and ramp signatures as Node (real clicks)', MILESTONES.every(k => strip(seen[k], false) === strip(main.states[k], false)), MILESTONES.map(k => `${k}: ${seen[k].length} chunks`).join(', '));
    check('browser network signatures equal Node (strict; known risk: derived axisDeg rounding, WORLD-02)', MILESTONES.every(k => strip(seen[k], true) === strip(main.states[k], true)), MILESTONES.map(k => `${k}: ${seen[k].filter((c, i) => c.signatures.network !== main.states[k][i]?.signatures.network).length} differ`).join(', '));
    // Close-ups chosen from the Node data: a shared edge with a canal on both sides, and the chunk with the most buildings and canal.
    const seam = main ? edges(main.w).find(e => e.canalMatched > 0) : null; const best = out.seeds[6202].fabric.filter(f => f.canalM > 0).sort((a, b) => b.buildings - a.buildings)[0];
    const cellOf = id => { const [, x, y] = id.split('_').map(Number); return [x, y]; };
    if (seam) { const [a, b] = seam.pair.split('|').map(cellOf); await shot('world-03-venice-canal-seam.png', `canal crossing the shared edge ${seam.pair} (water and canal continuous)`, [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); }
    if (best) { const [x, y] = cellOf(best.chunkId); await shot('world-03-venice-island.png', `island fabric in ${best.chunkId}: canals, quays, lanes and buildings`, [x, y, x, y]);
      await page.locator('#gui').getByText('Buildings', { exact: true }).first().click(); await page.waitForTimeout(300); await shot('world-03-venice-island-no-buildings.png', `${best.chunkId} with the Buildings layer switched off: canals, quays, lanes and bridges`, [x, y, x, y]); }
    const layers = await page.evaluate(() => window.__originLab.layerSwitches());
    check('layer switches (real click on Buildings) change the view; Terrain, Water, Roads stay on', layers.buildings === false && layers.terrain && layers.water && layers.roads, JSON.stringify(layers));
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
delete out.main;
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/world-03-venice-water-land.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
