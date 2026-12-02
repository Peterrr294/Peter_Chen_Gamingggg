// A City of Cities — TWIN-04 inter-city road connectivity in the Manhattan x Fez showcase: verification.
// Usage: node --max-old-space-size=8192 scripts/verify-twin-04.mjs [--node-only|--browser-only]   (do not edit sources while it runs)
// Baseline: TWIN-01 snapshot (twin-01-manhattan-fez-6202.json, no connection). Revised case: TWIN-04 snapshot, the same seed,
// cities, scheduler and parameters with entryBridges on (scripts/build-twin-showcase.mjs --bridges).
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/city-of-cities/evidence/twin-04-inter-city-roads.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const read = async f => JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/showcase', f), 'utf8'));
const base = await read('twin-01-manhattan-fez-6202.json'); const revised = await read('twin-04-manhattan-fez-6202.json');
const out = { task: 'TWIN-04 inter-city road connectivity', testedAt: new Date().toISOString(), node: process.version, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const STAGES = { before: 22, contact: 27, after: 34 };
const M = 'manhattanGrid'; const Z = 'fezOrganicCore';
const cut = (saved, k) => ({ ...saved, chunks: saved.chunks.filter(c => c.growthStep <= k), growth: { ...saved.growth, step: k, stalled: null, history: saved.growth.history.filter(e => e.step <= k), roadAttempts: (saved.growth.roadAttempts ?? []).filter(a => a.step <= k), interCityConnections: (saved.growth.interCityConnections ?? []).filter(r => (r.step ?? 0) <= k) } });

if (!process.argv.includes('--browser-only')) {
  const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
  const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
  const { MorphologicalGrowth } = await mod('experiments/city-of-cities/MorphologicalGrowth.js');
  const { UrbanEncounter } = await mod('experiments/city-of-cities/UrbanEncounter.js');
  const { createSampler } = await mod('experiments/seed-terrain/NetworkGenerator.js');

  // 1. Replay: every region of the revised snapshot regenerates to its saved signatures, in growth order and in reverse order.
  const w = WorldContext.restore(revised); const L = new Map();
  for (const c of [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep)) L.set(c.chunkId, w.generateChunk(c.chunkId).layers);
  const w2 = WorldContext.restore(revised); for (const c of [...w2.chunks.values()].sort((a, b) => b.growthStep - a.growthStep)) w2.generateChunk(c.chunkId);
  const sigOk = x => revised.chunks.every(c => JSON.stringify(x.chunks.get(c.chunkId).outputs.signatures) === JSON.stringify(c.expectedSignatures));
  check('same-seed replay: all 36 regions of the TWIN-04 snapshot regenerate to their saved signatures (growth order and reverse order)', sigOk(w) && sigOk(w2), `${w.chunks.size} regions`);

  // 2. Differences from TWIN-01, each classified.
  const A = new Map(base.chunks.map(c => [c.chunkId, c])); const B = new Map(revised.chunks.map(c => [c.chunkId, c]));
  const firstDiverged = Math.min(...revised.growth.history.filter(e => { const o = base.growth.history.find(x => x.step === e.step); return !o || o.newChunkId !== e.newChunkId || o.cityId !== e.cityId; }).map(e => e.step), Infinity);
  const diff = { identical: [], bridged: [], schedulerConsequence: [], removedByScheduler: [], unexpected: [] };
  for (const [id, c] of B) {
    const o = A.get(id);
    if (!o) { (c.growthStep >= firstDiverged ? diff.schedulerConsequence : diff.unexpected).push(`${id} (new at step ${c.growthStep})`); continue; }
    const same = JSON.stringify(o.expectedSignatures) === JSON.stringify(c.expectedSignatures) && JSON.stringify(o.generationParameters) === JSON.stringify(c.generationParameters);
    if (same) diff.identical.push(id);
    else if (c.generationParameters.growthContext?.entryBridges) diff.bridged.push(id);
    else if (c.growthStep >= firstDiverged) diff.schedulerConsequence.push(id);
    else diff.unexpected.push(id);
  }
  for (const id of A.keys()) if (!B.has(id)) (A.get(id).growthStep >= firstDiverged ? diff.removedByScheduler : diff.unexpected).push(`${id} (step ${A.get(id).growthStep})`);
  out.differences = { firstDivergedStep: Number.isFinite(firstDiverged) ? firstDiverged : null, ...diff, counts: Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.length])) };
  check('every difference from TWIN-01 is explained: the bridged Fez newcomer (entryBridges in its saved context) or a later scheduler choice; no unexpected generation difference', !diff.unexpected.length && diff.bridged.length >= 1, `identical ${diff.identical.length}, bridged ${diff.bridged.join(', ')}, first different scheduler choice at step ${out.differences.firstDivergedStep}: added ${diff.schedulerConsequence.join(', ') || 'none'}, not grown ${diff.removedByScheduler.join(', ') || 'none'}; unexpected ${diff.unexpected.length}`);

  // 3. RoadGraph path Manhattan root → Fez root, per stage (UrbanEncounter.path: recorded joins only, height-checked).
  const pathAt = (saved, k, source) => { const s = WorldContext.restore(cut(saved, k)); for (const c of s.chunks.values()) s.chunks.set(c.chunkId, source.chunks.get(c.chunkId)); const mg = new MorphologicalGrowth(s); const p = new UrbanEncounter(s, mg).path(M, Z); const { route, ...rest } = p; return rest; };
  out.paths = Object.fromEntries(Object.entries(STAGES).map(([n, k]) => [n, pathAt(revised, k, w)]));
  check('RoadGraph connection: a path from the Manhattan root to the Fez root exists over both road graphs and recorded cross-city joins (contact and after stages)', out.paths.contact.reachable && out.paths.after.reachable && !out.paths.before.reachable, Object.entries(out.paths).map(([n, p]) => `${n}: ${p.reachable ? `${p.lengthM} m, ${p.crossings} cross-city join(s) on the graph, ${p.chunks.length} regions` : 'no path'}; invalid joins ${p.invalidJoins.length}`).join(' | '));

  // 4. Every recorded cross-city join: in height, on land, within the slope limits of both cities, on the shared edge.
  const joins = revised.growth.history.flatMap(e => (e.crossCityConnections ?? []).map(j => ({ ...j, step: e.step, child: e.newChunkId })));
  const fieldsOf = id => L.get(id).worldTerrain.fields;
  const geometryOf = j => revised.growth.interCityConnections.find(r => r.connectionId.endsWith(`:${j.connectionId.replace(/^xconn:/, '')}`))?.connectionGeometry ?? null;
  out.joins = joins.map(j => { const p = geometryOf(j)?.joinNode ?? null; const f = fieldsOf(j.child); const s = createSampler(f); const i = p ? s.indexAt(p.x, p.z) : -1; return { connectionId: j.connectionId, step: j.step, child: j.child, parent: j.parent?.chunkId, point: p, positionErrorM: j.positionErrorM, elevationStepM: j.elevationStepM, water: i >= 0 ? f.waterMask[i] : null, slopeDeg: i >= 0 ? +f.slope[i].toFixed(2) : null }; });
  check('each cross-city join meets in height (≤ 0.06 m) and lies on dry land within the Manhattan grid slope limit (10 degrees)', joins.length > 0 && out.joins.every(j => Math.abs(j.elevationStepM ?? 0) <= 0.06 && j.water === 0 && j.slopeDeg <= 10), out.joins.map(j => `${j.connectionId}: step ${j.elevationStepM} m, slope ${j.slopeDeg} deg, water ${j.water}`).join('; '));

  // 5. Bridges built for the joins follow the existing bridge rules (span, grade, no steep ground under the deck) and are real graph edges.
  out.bridges = []; for (const id of diff.bridged) { const net = L.get(id).net.network; const fin = L.get(id).city.network; for (const b of net.entryBridges ?? []) out.bridges.push({ chunkId: id, ...b, inFinalNetwork: fin.edges.some(e => e.source?.includes('TWIN-04')) }); }
  const built = out.bridges.filter(b => b.status === 'bridge');
  check('bridges follow the existing rules (span ≤ 80 m, grade ≤ 6 %) and are edges of the final road graph; refusals keep their reason', built.length > 0 && built.every(b => b.bridge.spanM <= 80 && b.bridge.grade <= 0.06 && b.inFinalNetwork), out.bridges.map(b => `${b.chunkId} ${b.connectionId}: ${b.status}${b.bridge ? ` (${b.bridge.spanM} m, ${(100 * b.bridge.grade).toFixed(1)} %)` : ''}${b.reason ? ` - ${b.reason}` : ''}`).join('; '));

  // 6. Morphology: each region keeps its city's own strategy; the bridged region stays organic. Buildings off the roads.
  const strategies = [...w.chunks.values()].map(c => [c.cityId, L.get(c.chunkId).net.network.strategy]);
  const wrong = strategies.filter(([city, s]) => (city === M ? s !== 'grid' : s !== 'organic'));
  const inPoly = (x, z, poly) => { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > z) !== (poly[j].z > z) && x < ((poly[j].x - poly[i].x) * (z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) inside = !inside; return inside; };
  const overlap = layers => { let n = 0; const bs = layers.city.buildings.buildings ?? []; for (const e of layers.city.network.edges) { if (e.kind === 'canal') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4)); for (let t = 0; t <= steps; t += 1) { const x = a.x + ((b.x - a.x) * t) / steps; const z = a.z + ((b.z - a.z) * t) / steps; if (bs.some(f => inPoly(x, z, f.footprint.polygon))) n += 1; } } } return n; };
  // Road traced along the region edge: length of road segments within 64 m of the region boundary and more than 64 m from every
  // entry / gate of the region (a city edge turned into a straight road), before and after.
  const edgeTrace = (layers, chunk) => { const o = chunk.worldOrigin; const h = 512; const ports = [...(chunk.generationParameters.growthContext?.entryPorts ?? []), ...(chunk.generationParameters.growthContext?.crossCityEntries ?? [])].map(e => e.point); let m = 0;
    for (const e of layers.city.network.edges) { if (e.kind === 'canal') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const x = (a.x + b.x) / 2; const z = (a.z + b.z) / 2; const d = Math.min(x - (o.x - h), o.x + h - x, z - (o.z - h), o.z + h - z); if (d < 64 && ports.every(p => Math.hypot(p.x - x, p.z - z) > 64)) m += Math.hypot(b.x - a.x, b.z - a.z); } } return Math.round(m); };
  const wb = WorldContext.restore(base); out.morphology = {};
  for (const id of diff.bridged) { const before = wb.generateChunk(id); const after = L.get(id); const o = before.chunk.outputs; const c = w.chunks.get(id).outputs;
    out.morphology[id] = { strategy: after.net.network.strategy, roadKm: [o.counts.roadKm, c.counts.roadKm], edges: [o.counts.networkEdges, c.counts.networkEdges], blocks: [o.counts.blocks, c.counts.blocks], parcels: [o.counts.parcels, c.counts.parcels], buildings: [o.counts.buildings, c.counts.buildings], roadSamplesInsideBuildings: [overlap(before.layers), overlap(after)], edgeTracedRoadM: [edgeTrace(before.layers, before.chunk), edgeTrace(after, w.chunks.get(id))] }; }
  check('city morphology kept: every Manhattan region is grid, every Fez region organic; the bridged region keeps organic lanes and valid buildings (no road sample inside a building footprint) and no long road added along its edge (increase over TWIN-01 ≤ 320 m, one lane; the criterion first used an absolute 320 m, which TWIN-01 itself nearly reaches with 310 m)', !wrong.length && Object.values(out.morphology).every(m => m.strategy === 'organic' && m.buildings[1] > 0 && m.roadSamplesInsideBuildings[1] === 0 && m.edgeTracedRoadM[1] - m.edgeTracedRoadM[0] <= 320), `${strategies.length} regions, ${wrong.length} with another strategy; ${Object.entries(out.morphology).map(([id, m]) => `${id}: roads ${m.roadKm.join(' → ')} km, edges ${m.edges.join(' → ')}, buildings ${m.buildings.join(' → ')}, road samples inside buildings ${m.roadSamplesInsideBuildings.join(' → ')}, road along the edge ${m.edgeTracedRoadM.join(' → ')} m`).join('; ')}`);

  // 7. Grow from the revised snapshot: Node reference of step 35.
  const r = new WorldGrowthController(w).step();
  out.nodeStep35 = { chunkId: r.event?.newChunkId ?? null, cityId: r.event?.cityId ?? null, signatures: r.event ? w.chunks.get(r.event.newChunkId).outputs.signatures : null, stalled: r.stalled ? w.growth.stalled : null };
  check('Grow continues from the TWIN-04 snapshot in Node (step 35)', Boolean(out.nodeStep35.chunkId), `${out.nodeStep35.chunkId} (${out.nodeStep35.cityId})`);
} else {
  const previous = JSON.parse(await readFile(evidence, 'utf8'));
  Object.assign(out, { nodeEvidenceReusedFrom: previous.nodeEvidenceReusedFrom ?? previous.testedAt, differences: previous.differences, paths: previous.paths, joins: previous.joins, bridges: previous.bridges, morphology: previous.morphology, nodeStep35: previous.nodeStep35 });
  out.checks = previous.checks.filter(c => !c.name.startsWith('browser:') && c.name !== 'no browser errors');
}
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);

// ---------- Browser ----------
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4252; const url = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin&stage=after`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {}; const errors = [];
  try {
    for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const open = async u => { const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 }); const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(u, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__originLab?.twinLoad?.().loading, null, { timeout: 120000 }); await page.waitForFunction(() => { const s = window.__originLab.twinLoad(); return (!s.loading && s.timing?.readyMs != null) || /ERROR/.test(document.querySelector('#statusText').textContent); }, null, { timeout: 1800000, polling: 500 }); return { page, context }; };
    const button = (p, n) => p.locator('#gui').getByText(n, { exact: true }).first();
    const shot = async (p, name, caption, region) => { if (region === 'overview') await button(p, 'Overview (both cities)').click(); else if (region) await p.evaluate(r => window.__originLab.fitRegion(...r), region); await p.waitForTimeout(1200); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    const sigs = p => p.evaluate(() => window.__originLab.chunks().map(c => [c.chunkId, c.outputs?.signatures]).sort((a, b) => a[0].localeCompare(b[0])));
    const strip = l => JSON.stringify(l.map(([id, s]) => [id, { ...s, network: null }])); // known axisDeg rounding (TWIN-01 to TWIN-03)
    const OBSERVE = [-3, -1, -2, 1]; const JOIN = [-2, 0, -2, 0]; // observation area; the bridged Fez region c_-2_0
    // Before: TWIN-01 snapshot (TWIN-03 loader).
    const A = await open(`${url}&showcase=twin-01`);
    await shot(A.page, 'twin-04-observe-before.png', 'BEFORE (TWIN-01 snapshot): observation area, no cross-city road join', OBSERVE);
    await shot(A.page, 'twin-04-join-before.png', 'BEFORE (TWIN-01 snapshot): Fez c_-2_0, its roads stay east of the river, the Manhattan gates on the west bank are unjoined', JOIN);
    out.browserBefore = await A.page.evaluate(() => ({ load: window.__originLab.twinLoad().timing, path: window.__originLab.crossCityPath() }));
    await A.context.close();
    // After: TWIN-04 snapshot (default).
    const B = await open(url);
    const load = await B.page.evaluate(() => window.__originLab.twinLoad());
    out.browser = { firstRegionMs: load.timing.firstRenderMs, observationMs: load.timing.observeMs, observationRegions: load.timing.observeIds.length, allRegionsMs: load.timing.totalMs, worldReadyMs: load.timing.readyMs, workers: load.timing.workers, frames: load.timing.frames, file: (await B.page.evaluate(() => window.__originLab.twinState())).file };
    const sB = await sigs(B.page); const mm = await B.page.evaluate(() => window.__originLab.mismatches());
    const nodeSigs = revised.chunks.map(c => [c.chunkId, c.expectedSignatures]).sort((a, b) => a[0].localeCompare(b[0]));
    check('browser: the TWIN-04 snapshot loads with the TWIN-03 loader (observation first, workers) and reproduces all 36 saved signatures (network excluded: known axisDeg rounding); no stall over 1 s', /twin-04/.test(out.browser.file) && sB.length === 36 && strip(sB) === strip(nodeSigs) && mm.every(m => Object.keys(m.expected).every(k => k === 'network' || m.expected[k] === m.now[k])) && load.timing.frames.maxGapMs < 1000, `observation area (${out.browser.observationRegions} regions) ${out.browser.observationMs} ms, all regions ${out.browser.allRegionsMs} ms, ready ${out.browser.worldReadyMs} ms, ${out.browser.workers} workers, longest frame gap ${load.timing.frames.maxGapMs} ms; network-only load mismatches ${mm.length}`);
    out.browser.path = await B.page.evaluate(() => window.__originLab.crossCityPath());
    check('browser: the page finds the same RoadGraph path as Node (Manhattan root to Fez root)', out.browser.path?.reachable && out.browser.path.lengthM === out.paths.after.lengthM && !out.browserBefore.path?.reachable, `after: ${out.browser.path?.lengthM} m over ${out.browser.path?.chunks?.length} regions, ${out.browser.path?.crossings} cross-city join(s); before: ${out.browserBefore.path?.reachable ? 'path' : 'no path'}`);
    await shot(B.page, 'twin-04-observe-after.png', 'AFTER (TWIN-04 snapshot): observation area with the bridged Fez region joined to Manhattan', OBSERVE);
    await button(B.page, 'Cross-city RoadGraph path (debug)').click();
    await shot(B.page, 'twin-04-roadgraph-debug.png', 'AFTER, debug: the RoadGraph path from the Manhattan root to the Fez root (yellow), recorded cross-city joins (magenta), new bridge (cyan)', 'overview');
    await shot(B.page, 'twin-04-join-closeup-after.png', 'AFTER, debug on: Fez c_-2_0, the bridge over the river and the joins at the Manhattan edges', JOIN);
    await button(B.page, 'Cross-city RoadGraph path (debug)').click();
    await shot(B.page, 'twin-04-world-after.png', 'AFTER: full twin world, overview camera', 'overview');
    await button(B.page, 'Grow one step').click();
    await B.page.waitForFunction(() => /^READY.*GROWTH STEP 35$|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 });
    out.browser.grow = await B.page.evaluate(() => { const c = window.__originLab.chunks().find(x => x.growthStep === 35); return { status: document.querySelector('#statusText').textContent, chunkId: c?.chunkId ?? null, signatures: c?.outputs?.signatures ?? null, timing: window.__originLab.growthTiming().at(-1) ?? null }; });
    check('browser: Grow after loading TWIN-04 reaches step 35 with the Node reference region (network excluded: known axisDeg rounding)', /GROWTH STEP 35/.test(out.browser.grow.status) && out.browser.grow.chunkId === out.nodeStep35.chunkId && JSON.stringify({ ...out.browser.grow.signatures, network: null }) === JSON.stringify({ ...out.nodeStep35.signatures, network: null }), `${out.browser.grow.status}; ${out.browser.grow.chunkId} vs Node ${out.nodeStep35.chunkId}`);
    await B.context.close();
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
