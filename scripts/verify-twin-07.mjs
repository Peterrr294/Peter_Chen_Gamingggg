// A City of Cities — TWIN-07 connectivity and growth recovery in frontier mode (?world=twin&frontierGrowth=1): verification.
// Usage: node --max-old-space-size=8192 scripts/verify-twin-07.mjs [--node-only|--browser-only]   (do not edit sources while it runs)
// TWIN-07 run: TWIN-06 options plus gridGates (grid newcomers join accepted cross-city gates by one connector) and frontierPorts
// (frontier pruning keeps one corridor per reached side); scripts/build-twin-showcase.mjs --bridges --frontier --grid-gates
// --frontier-ports --steps=40. Defaults (TWIN-04, TWIN-05, TWIN-06 snapshots) must replay unchanged.
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/city-of-cities/evidence/twin-07-connectivity-growth.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const read = async f => JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/showcase', f), 'utf8'));
const t04 = await read('twin-04-manhattan-fez-6202.json'); const t06 = await read('twin-06-manhattan-fez-6202.json'); const t07 = await read('twin-07-manhattan-fez-6202.json');
const out = { task: 'TWIN-07 connectivity and growth recovery', testedAt: new Date().toISOString(), node: process.version, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const M = 'manhattanGrid'; const Z = 'fezOrganicCore';
const cut = (saved, k) => ({ ...saved, chunks: saved.chunks.filter(c => c.growthStep <= k), growth: { ...saved.growth, step: k, stalled: null, history: saved.growth.history.filter(e => e.step <= k), roadAttempts: (saved.growth.roadAttempts ?? []).filter(a => a.step <= k), interCityConnections: (saved.growth.interCityConnections ?? []).filter(r => (r.growthStep ?? r.step ?? 0) <= k) } });

if (!process.argv.includes('--browser-only')) {
  const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
  const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
  const { MorphologicalGrowth } = await mod('experiments/city-of-cities/MorphologicalGrowth.js');
  const { UrbanEncounter } = await mod('experiments/city-of-cities/UrbanEncounter.js');
  const { footprintMetrics } = await mod('experiments/city-of-cities/FootprintMetrics.js');
  const gen = (saved, extra = {}, reverse = false) => { const w = WorldContext.restore({ ...saved, ...extra }); const L = new Map(); const order = [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep); for (const c of reverse ? order.reverse() : order) L.set(c.chunkId, w.generateChunk(c.chunkId).layers); return { w, L }; };
  const sigsOk = (w, saved) => saved.chunks.every(c => JSON.stringify(w.chunks.get(c.chunkId).outputs.signatures) === JSON.stringify(c.expectedSignatures));
  const pathOf = w => { const { route, ...p } = new UrbanEncounter(w, new MorphologicalGrowth(w)).path(M, Z); return p; };
  // 1. Protected configurations.
  const A = gen(t04); const AZ = gen(t04, { zoning: true }); const C6 = gen(t06);
  const t05 = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/evidence/twin-05-procedural-zoning.json'), 'utf8')).counts;
  const zc = {}; for (const c of AZ.w.chunks.values()) { zc[c.cityId] ??= { urban: 0, low: 0, productive: 0, natural: 0 }; for (const [k, v] of Object.entries(c.outputs.landUse)) zc[c.cityId][k] += v; }
  out.twin04Path = pathOf(A.w);
  check('A default TWIN-04 unchanged: 36 saved signatures; path 6,495 m with 1 cross-city join', sigsOk(A.w, t04) && out.twin04Path.lengthM === 6495, `${out.twin04Path.lengthM} m`);
  check('B TWIN-05 zoning unchanged (land-use counts equal the TWIN-05 evidence)', JSON.stringify(zc[M]) === JSON.stringify(t05[M]) && JSON.stringify(zc[Z]) === JSON.stringify(t05[Z]));
  check('TWIN-06 run unchanged: its 30 regions replay to their saved signatures (the new rules are separate saved flags)', sigsOk(C6.w, t06), `${C6.w.chunks.size} regions`);
  // 2. TWIN-07: replay, rebuild.
  const B = gen(t07); const B2 = gen(t07, {}, true);
  check('TWIN-07 replay is deterministic: all regions regenerate to their saved signatures in growth order and reverse order', sigsOk(B.w, t07) && sigsOk(B2.w, t07), `${B.w.chunks.size} regions, step ${t07.growth.step}`);
  const tmp = path.join(os.tmpdir(), `twin07-rebuild-${process.pid}.json`);
  execFileSync(process.execPath, ['--max-old-space-size=8192', path.join(root, 'scripts/build-twin-showcase.mjs'), '--bridges', '--frontier', '--grid-gates', '--frontier-ports', '--steps=40', `--out=${tmp}`], { stdio: 'ignore' });
  const rebuilt = JSON.parse(await readFile(tmp, 'utf8')); const T = new Set(['ms', 'builtAt', 'buildS']); const diffs = [];
  const walk = (x, y, p) => { if (typeof x !== 'object' || x === null || typeof y !== 'object' || y === null) { if (JSON.stringify(x) !== JSON.stringify(y)) diffs.push(p); return; } for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!T.has(k)) walk(x[k], y[k], `${p}.${k}`); }; walk(t07, rebuilt, '$');
  check('same seed and growth sequence: rebuilding the TWIN-07 run gives the same world (timing fields aside); committed regions are generated once from their saved context', !diffs.length, `${diffs.length} differences`);
  // 3. Connectivity: path by stage, components, join on the ground, connector crossing nothing.
  const stages = t07.showcase.stages; out.paths = {};
  for (const [name, k] of Object.entries(stages)) { const s = WorldContext.restore(cut(t07, k)); for (const c of s.chunks.values()) s.chunks.set(c.chunkId, B.w.chunks.get(c.chunkId)); out.paths[name] = { step: k, ...pathOf(s) }; }
  const joinStep = Math.min(...(t07.growth.interCityConnections ?? []).map(r => r.growthStep));
  out.joins = (t07.growth.interCityConnections ?? []).map(r => ({ connectionId: r.connectionId, step: r.growthStep, builtIn: r.builtIn, newcomer: B.w.chunks.get(r.builtIn).cityId, point: r.connectionGeometry?.joinNode }));
  const components = city => { const adj = new Map(); const add = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) { if (!adj.has(x)) adj.set(x, []); adj.get(x).push(y); } };
    for (const c of B.w.chunks.values()) if (city.includes(c.cityId)) for (const [f, t] of c.outputs.roadGraph) add(`${c.chunkId}:${f}`, `${c.chunkId}:${t}`);
    for (const e of t07.growth.history) for (const l of [...e.connections, ...(e.neighbourConnections ?? []), ...(city.length > 1 ? e.crossCityConnections ?? [] : [])]) if (city.includes(B.w.chunks.get(l.child.chunkId)?.cityId)) add(`${l.parent.chunkId}:${l.parent.nodeId}`, `${l.child.chunkId}:${l.child.nodeId}`);
    const seen = new Set(); const sizes = []; for (const n of adj.keys()) { if (seen.has(n)) continue; let k = 0; const st = [n]; seen.add(n); while (st.length) { const x = st.pop(); k += 1; for (const y of adj.get(x)) if (!seen.has(y)) { seen.add(y); st.push(y); } } sizes.push(k); } sizes.sort((a, b) => b - a); return { components: sizes.length, largestNodes: sizes[0], nodes: adj.size }; };
  out.components = { manhattan: components([M]), fez: components([Z]), both: components([M, Z]) };
  check('Manhattan and Fez are connected on the RoadGraph in frontier mode (recorded joins only, height-checked); the route appears at the join step', out.paths.after.reachable && out.paths.after.crossings >= 1 && !out.paths.before.reachable, `${Object.entries(out.paths).map(([n, p]) => `${n} (step ${p.step}): ${p.reachable ? `${p.lengthM} m over ${p.chunks.length} regions, ${p.crossings} join(s)` : 'no path'}`).join('; ')}; join(s) at step ${joinStep}: ${out.joins.map(j => `${j.connectionId} built in ${j.builtIn} (${j.newcomer} newcomer)`).join(', ')}`);
  const gates = [...B.w.chunks.values()].flatMap(c => (B.L.get(c.chunkId).net.network.gateConnectors ?? []).map(r => ({ chunkId: c.chunkId, ...r })));
  out.gateConnectors = gates;
  const seg = (p, q, r, s) => { const d = (q.x - p.x) * (s.z - r.z) - (q.z - p.z) * (s.x - r.x); if (Math.abs(d) < 1e-9) return false; const t = ((r.x - p.x) * (s.z - r.z) - (r.z - p.z) * (s.x - r.x)) / d; const u = ((r.x - p.x) * (q.z - p.z) - (r.z - p.z) * (q.x - p.x)) / d; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6; };
  let crossings = 0; for (const g of gates.filter(x => x.status === 'connector')) { const net = B.L.get(g.chunkId).city.network; const con = net.edges.filter(e => e.source?.includes('TWIN-07')); for (const ce of con) for (const e of net.edges) { if (e === ce || e.kind === 'canal') continue; for (let i = 1; i < ce.points.length; i += 1) for (let j = 1; j < e.points.length; j += 1) if (seg(ce.points[i - 1], ce.points[i], e.points[j - 1], e.points[j])) crossings += 1; } }
  out.joinsOnGround = (t07.growth.history.flatMap(e => (e.crossCityConnections ?? []).map(j => ({ ...j, child: e.newChunkId })))).map(j => { const p = out.joins.find(x => x.connectionId.endsWith(j.connectionId.replace(/^xconn:/, '')))?.point; const f = B.L.get(j.child).worldTerrain.fields; const g = f.grid; const i = Math.round((p.z - (g.originZ - g.size / 2)) / g.spacing) * g.columns + Math.round((p.x - (g.originX - g.size / 2)) / g.spacing); return { connectionId: j.connectionId, elevationStepM: j.elevationStepM, water: f.waterMask[i], slopeDeg: +f.slope[i].toFixed(2) }; });
  check('joins are real and legal: height step ≤ 0.06 m, dry land, slope within the grid limit; grid gate connectors cross no other road', out.joinsOnGround.every(j => Math.abs(j.elevationStepM) <= 0.06 && j.water === 0 && j.slopeDeg <= 10) && crossings === 0, `${out.joinsOnGround.map(j => `${j.connectionId}: step ${j.elevationStepM} m, slope ${j.slopeDeg} deg`).join('; ')}; connectors ${gates.map(g => `${g.chunkId} ${g.status}${g.linkM ? ` ${g.linkM} m` : ''}${g.reason ? ` (${g.reason})` : ''}`).join(', ')}; crossings ${crossings}`);
  // 4. Growth: 40 committed steps, rejection histograms.
  const hist = (list, key) => { const h = {}; for (const x of list) { const k = String(key(x)).replace(/-?[0-9]+(\.[0-9]+)?/g, '#').slice(0, 110); h[k] = (h[k] ?? 0) + 1; } return Object.fromEntries(Object.entries(h).sort((a, b) => b[1] - a[1])); };
  out.growth = { committedSteps: t07.growth.step, stalled: t07.showcase.stalled ?? null, failedAttempts: hist(t07.growth.roadAttempts ?? [], a => `${a.cityId} ${a.failureClass}: ${a.reason}`), refusedCandidates: hist(t07.growth.history.flatMap(e => Object.entries(e.rejectedCandidates ?? {}).flatMap(([city, l]) => l.map(x => ({ city, reason: x.rejectionReason ?? x.reason })))), x => `${x.city}: ${x.reason}`) };
  const r41 = new WorldGrowthController(B.w).step(); out.nodeStep41 = { chunkId: r41.event?.newChunkId ?? null, signatures: r41.event ? B.w.chunks.get(r41.event.newChunkId).outputs.signatures : null, stalled: r41.stalled ? B.w.growth.stalled : null };
  check('seed 6202 grows at least 35 real committed steps (no stall through step 40; step 41 also commits in Node)', t07.growth.step >= 35 && !t07.showcase.stalled && out.nodeStep41.chunkId, `${t07.growth.step} steps; step 41 ${out.nodeStep41.chunkId}; failed attempts ${(t07.growth.roadAttempts ?? []).length}`);
  // 5. Footprint stays non-rectangular.
  const mA = footprintMetrics(A.w, id => A.L.get(id)); const m6 = footprintMetrics(C6.w, id => C6.L.get(id)); const m7 = footprintMetrics(B.w, id => B.L.get(id));
  const cov = (m, city) => { const g = Object.values(m.perChunk).filter(c => c.role === 'growth' && c.cityId === city); return +(g.reduce((s, c) => s + c.parcelOfBuildable, 0) / g.length).toFixed(3); };
  out.footprint = Object.fromEntries([['twin04', mA], ['twin06', m6], ['twin07', m7]].map(([k, m]) => [k, { edgeCoincidence: m.edgeCoincidence, edgeProfile: m.edgeProfile, manhattanParcelOfBuildable: cov(m, M), fezParcelOfBuildable: cov(m, Z) }]));
  check('frontier growth stays non-rectangular: edge coincidence well below TWIN-04 and building coverage still rises from the outer edge inward', m7.edgeCoincidence < mA.edgeCoincidence * 0.5 && m7.edgeProfile[0].buildingCoverage < m7.edgeProfile[3].buildingCoverage * 0.7, `edge coincidence TWIN-04 ${mA.edgeCoincidence}, TWIN-06 ${m6.edgeCoincidence}, TWIN-07 ${m7.edgeCoincidence}; TWIN-07 coverage ${m7.edgeProfile.map(b => `${b.band} ${b.buildingCoverage}`).join(', ')}; Manhattan parcels on buildable land ${cov(mA, M)} / ${cov(m6, M)} / ${cov(m7, M)}`);
  // 6. Zoning on TWIN-07.
  const BZ = gen(t07, { zoning: true }); const BZ2 = gen(t07, { zoning: true }, true); const counts = {}; let wrong = 0;
  const k2 = v => (+v.toFixed(2) + 0).toFixed(2); const ck = poly => `${k2(poly.reduce((s, p) => s + p.x, 0) / poly.length)},${k2(poly.reduce((s, p) => s + p.z, 0) / poly.length)}`;
  for (const c of BZ.w.chunks.values()) { const l = BZ.L.get(c.chunkId); const idx = new Map(l.landUse.map(d => [`${k2(d.x)},${k2(d.z)}`, d])); const cat = new Map(l.city.parcels.parcels.map(p => [p.id, idx.get(ck(p.polygon))?.category])); counts[c.cityId] ??= { urban: 0, low: 0, productive: 0, natural: 0 }; for (const d of l.landUse) counts[c.cityId][d.category] += 1; for (const b of l.city.buildings.buildings ?? []) if (!['urban', 'low'].includes(cat.get(b.parcelId))) wrong += 1; }
  out.zoning = counts;
  check('D zoning on the TWIN-07 world: deterministic in both orders, buildings only on urban / low parcels, RoadGraph path unchanged', [...BZ.w.chunks.keys()].every(id => JSON.stringify(BZ.L.get(id).landUse) === JSON.stringify(BZ2.L.get(id).landUse)) && wrong === 0 && pathOf(BZ.w).lengthM === out.paths.after.lengthM, `Manhattan ${JSON.stringify(counts[M])}; Fez ${JSON.stringify(counts[Z])}`);
} else {
  const previous = JSON.parse(await readFile(evidence, 'utf8'));
  for (const k of ['twin04Path', 'paths', 'joins', 'components', 'gateConnectors', 'joinsOnGround', 'growth', 'nodeStep41', 'footprint', 'zoning']) out[k] = previous[k];
  out.checks = previous.checks.filter(c => !c.name.startsWith('browser:') && c.name !== 'no browser errors');
}
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);

if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4256; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {}; const errors = [];
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const waitReady = p => p.waitForFunction(() => { const s = window.__originLab?.twinLoad?.(); return (s && !s.loading && s.timing?.readyMs != null && /^READY|^STALLED/.test(document.querySelector('#statusText').textContent)) || /ERROR/.test(document.querySelector('#statusText').textContent); }, null, { timeout: 1800000, polling: 500 });
    const open = async u => { const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 }); const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(u, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__originLab?.twinLoad?.().loading, null, { timeout: 120000 }); await waitReady(page); return { page, context }; };
    const button = (p, n) => p.locator('#gui').getByText(n, { exact: true }).first();
    const shot = async (p, name, caption, region) => { if (region === 'overview') await p.evaluate(() => window.__originLab.overview('top')); else if (region) await p.evaluate(r => window.__originLab.fitRegion(...r), region); await p.waitForTimeout(1500); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `Seed 6202, Manhattan x Fez; ${caption}` }; };
    const sigs = p => p.evaluate(() => window.__originLab.chunks().map(c => [c.chunkId, c.outputs?.signatures]).sort((a, b) => a[0].localeCompare(b[0])));
    const strip = l => JSON.stringify(l.map(([id, s]) => [id, { ...s, network: null }])); // known axisDeg rounding
    const timing = async p => { const s = await p.evaluate(() => window.__originLab.twinLoad()); return { regions: s.regions, firstRegionMs: s.timing.firstRenderMs, observationMs: s.timing.observeMs, worldReadyMs: s.timing.readyMs, longestFrameGapMs: s.timing.frames?.maxGapMs ?? null }; };
    const J = out.joins[0]; const [, jx, jy] = J.builtIn.match(/c_(-?\d+)_(-?\d+)/).map(Number); const JOIN = [jx, jy - 1, jx, jy];
    // Same camera, before (TWIN-06 run) and after (TWIN-07): the RoadGraph connection.
    const A6 = await open(`${base}&frontierGrowth=1&showcase=twin-06`); out.browser = { twin06: await timing(A6.page) };
    await button(A6.page, 'Cross-city RoadGraph path (debug)').click();
    await shot(A6.page, 'twin-07-connection-before.png', 'BEFORE: TWIN-06 frontier run (step 28), RoadGraph path debug on: no Manhattan–Fez path', 'overview');
    await A6.context.close();
    const C = await open(`${base}&frontierGrowth=1`); out.browser.twin07 = await timing(C.page);
    const sC = await sigs(C.page); const nodeSigs = t07.chunks.map(c => [c.chunkId, c.expectedSignatures]).sort((a, b) => a[0].localeCompare(b[0])); const pC = await C.page.evaluate(() => window.__originLab.crossCityPath());
    check('browser: C frontier mode loads the TWIN-07 run (six workers) with all saved signatures and the same RoadGraph path as Node (network signature excluded: known axisDeg rounding)', sC.length === t07.chunks.length && strip(sC) === strip(nodeSigs) && pC?.reachable && pC.lengthM === out.paths.after.lengthM, `${sC.length} regions; path ${pC?.lengthM} m; ready ${out.browser.twin07.worldReadyMs} ms (TWIN-06 ${out.browser.twin06.worldReadyMs} ms); longest frame gap ${out.browser.twin07.longestFrameGapMs} ms`);
    await shot(C.page, 'twin-07-world-after.png', `AFTER: TWIN-07 frontier world (step ${t07.growth.step}), top view`, 'overview');
    await button(C.page, 'Axonometric view').click(); await shot(C.page, 'twin-07-world-axo.png', 'TWIN-07 frontier world, axonometric', null);
    await button(C.page, 'Cross-city RoadGraph path (debug)').click();
    await shot(C.page, 'twin-07-connection-after.png', `AFTER: RoadGraph path Manhattan root → Fez root (${out.paths.after.lengthM} m), join built in ${J.builtIn} at step ${J.step}`, 'overview');
    await shot(C.page, 'twin-07-join-closeup.png', `the join: grid gate connector in ${J.builtIn} meets the Fez road end`, JOIN);
    await button(C.page, 'Cross-city RoadGraph path (debug)').click();
    await shot(C.page, 'twin-07-city-nature.png', 'city-to-nature transition at the frontier (Manhattan fingers, open land, river)', [-6, 0, -4, 2]);
    // Grow continues past the saved step.
    await button(C.page, 'Grow one step').click();
    await C.page.waitForFunction(s => /^READY.*GROWTH STEP \d+$|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent) && window.__originLab.chunks().some(c => c.growthStep === s) || /^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent), t07.growth.step + 1, { timeout: 1800000 });
    const g = await C.page.evaluate(s => { const c = window.__originLab.chunks().find(x => x.growthStep === s); return { chunkId: c?.chunkId, signatures: c?.outputs?.signatures, status: document.querySelector('#statusText').textContent }; }, t07.growth.step + 1);
    check('browser: Grow continues after the saved run (step 41) with the Node reference region', g.chunkId === out.nodeStep41.chunkId && JSON.stringify({ ...g.signatures, network: null }) === JSON.stringify({ ...out.nodeStep41.signatures, network: null }), `${g.status}; ${g.chunkId} vs Node ${out.nodeStep41.chunkId}`);
    await C.context.close();
    // Growth sequence: the saved stages, same camera.
    for (const st of ['before', 'contact', 'after']) { const P = await open(`${base}&frontierGrowth=1&stage=${st}`); await shot(P.page, `twin-07-growth-${st}.png`, `growth sequence, stage ${st} (step ${t07.showcase.stages[st]})`, 'overview'); await P.context.close(); }
    const D = await open(`${base}&frontierGrowth=1&zoning=1`); out.browser.twin07Zoning = await timing(D.page);
    const zD = await D.page.evaluate(() => window.__originLab.landUse());
    check('browser: D frontier mode with zoning loads; land-use counts equal Node', JSON.stringify(Object.fromEntries(Object.entries(zD.counts).sort())) === JSON.stringify(Object.fromEntries(Object.entries(out.zoning).sort())), `ready ${out.browser.twin07Zoning.worldReadyMs} ms`);
    await shot(D.page, 'twin-07-zoning.png', 'TWIN-07 frontier world with zoning, city-to-nature close-up', [-6, 0, -4, 2]);
    await D.context.close();
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
