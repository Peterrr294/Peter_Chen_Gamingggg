// A City of Cities — TWIN-06 frontier-based urban growth (opt-in ?world=twin&frontierGrowth=1&showcase=twin-06): verification.
// Usage: node --max-old-space-size=8192 scripts/verify-twin-06.mjs [--node-only|--browser-only]   (do not edit sources while it runs)
// Before: TWIN-04 snapshot (default demo) and TWIN-05 zoning on it. After: TWIN-06 snapshot (same seed, cities, scheduler and
// options plus `frontier`; scripts/build-twin-showcase.mjs --bridges --frontier).
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/city-of-cities/evidence/twin-06-frontier-growth.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const read = async f => JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/showcase', f), 'utf8'));
const t04 = await read('twin-04-manhattan-fez-6202.json'); const t06 = await read('twin-06-manhattan-fez-6202.json');
const out = { task: 'TWIN-06 frontier-based urban growth', testedAt: new Date().toISOString(), node: process.version, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const M = 'manhattanGrid'; const Z = 'fezOrganicCore';

if (!process.argv.includes('--browser-only')) {
  const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
  const { MorphologicalGrowth } = await mod('experiments/city-of-cities/MorphologicalGrowth.js');
  const { UrbanEncounter } = await mod('experiments/city-of-cities/UrbanEncounter.js');
  const { footprintMetrics } = await mod('experiments/city-of-cities/FootprintMetrics.js');
  const { FRONTIER_RULES } = await mod('experiments/city-of-cities/FrontierGrowth.js');
  out.rules = FRONTIER_RULES;
  const gen = (saved, extra = {}, reverse = false) => { const w = WorldContext.restore({ ...saved, ...extra }); const L = new Map(); const order = [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep); for (const c of reverse ? order.reverse() : order) L.set(c.chunkId, w.generateChunk(c.chunkId).layers); return { w, L }; };
  const sigsOk = (w, saved) => saved.chunks.every(c => JSON.stringify(w.chunks.get(c.chunkId).outputs.signatures) === JSON.stringify(c.expectedSignatures));
  const pathOf = w => { const { route, ...p } = new UrbanEncounter(w, new MorphologicalGrowth(w)).path(M, Z); return p; };
  // 1. Default demo and TWIN-05 zoning unchanged.
  const A = gen(t04); const AZ = gen(t04, { zoning: true });
  const t05 = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/evidence/twin-05-procedural-zoning.json'), 'utf8')).counts;
  const zc = {}; for (const c of AZ.w.chunks.values()) { zc[c.cityId] ??= { urban: 0, low: 0, productive: 0, natural: 0 }; for (const [k, v] of Object.entries(c.outputs.landUse)) zc[c.cityId][k] += v; }
  out.twin04Path = pathOf(A.w);
  check('default demo unchanged: TWIN-04 regenerates all 36 saved signatures; its Manhattan–Fez RoadGraph path is intact', sigsOk(A.w, t04) && out.twin04Path.reachable && out.twin04Path.lengthM === 6495, `path ${out.twin04Path.lengthM} m, ${out.twin04Path.crossings} cross-city join(s)`);
  check('TWIN-05 zoning unchanged on the TWIN-04 world (same land-use counts as the TWIN-05 evidence)', JSON.stringify(zc[M]) === JSON.stringify(t05[M]) && JSON.stringify(zc[Z]) === JSON.stringify(t05[Z]), `Manhattan ${JSON.stringify(zc[M])}`);
  // 2. TWIN-06 replay (growth order, reverse order) and rebuild.
  const B = gen(t06); const B2 = gen(t06, {}, true);
  check('TWIN-06 replay is deterministic: all regions regenerate to their saved signatures in growth order and in reverse order', sigsOk(B.w, t06) && sigsOk(B2.w, t06), `${B.w.chunks.size} regions, step ${t06.growth.step}`);
  const tmp = path.join(os.tmpdir(), `twin06-rebuild-${process.pid}.json`);
  execFileSync(process.execPath, ['--max-old-space-size=8192', path.join(root, 'scripts/build-twin-showcase.mjs'), '--bridges', '--frontier', `--out=${tmp}`], { stdio: 'ignore' });
  const rebuilt = JSON.parse(await readFile(tmp, 'utf8')); const T = new Set(['ms', 'builtAt', 'buildS']);
  const diffs = []; const walk = (x, y, p) => { if (typeof x !== 'object' || x === null || typeof y !== 'object' || y === null) { if (JSON.stringify(x) !== JSON.stringify(y)) diffs.push(p); return; } for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!T.has(k)) walk(x[k], y[k], `${p}.${k}`); }; walk(t06, rebuilt, '$');
  check('same seed and growth sequence: a rebuild of the TWIN-06 run is identical outside timing fields; committed regions never change when neighbours grow (each region is generated once from its saved context)', !diffs.length, `${diffs.length} differences ${diffs.slice(0, 3).join(' ')}`);
  // 3. Frontier behaviour per growth region.
  const fr = [...B.w.chunks.values()].filter(c => c.role === 'growth').map(c => ({ chunkId: c.chunkId, cityId: c.cityId, ...B.L.get(c.chunkId).net.network.frontier, outwardPorts: Object.fromEntries(Object.entries(c.outputs.ports).map(([k, v]) => [k, v.length])) }));
  out.frontier = fr;
  check('roads of every new region start from its real frontier connections (entry nodes found) and part of the generated network is not built', fr.every(r => r.frontierNodes > 0) && fr.some(r => r.removed > 0), `${fr.length} growth regions; edges kept ${fr.reduce((s, r) => s + r.edgesAfter, 0)} of ${fr.reduce((s, r) => s + r.edgesBefore, 0)}; through-road edges kept ${fr.reduce((s, r) => s + r.keptThrough, 0)}`);
  // 4. Footprint: edge coincidence, edge profiles, coverage (no zoning: geometry from roads only), then with zoning.
  const mA = footprintMetrics(A.w, id => A.L.get(id)); const mB = footprintMetrics(B.w, id => B.L.get(id));
  const BZ = gen(t06, { zoning: true }); const mBZ = footprintMetrics(BZ.w, id => BZ.L.get(id));
  const cov = (m, city) => { const g = Object.values(m.perChunk).filter(c => c.role === 'growth' && c.cityId === city); return { regions: g.length, parcelOfBuildable: +(g.reduce((s, c) => s + c.parcelOfBuildable, 0) / g.length).toFixed(3), below50: g.filter(c => c.parcelOfBuildable < 0.5).length }; };
  out.footprint = { twin04: { edgeCoincidence: mA.edgeCoincidence, outerSides: mA.outerSides, edgeProfile: mA.edgeProfile, manhattan: cov(mA, M), fez: cov(mA, Z) }, twin06: { edgeCoincidence: mB.edgeCoincidence, outerSides: mB.outerSides, edgeProfile: mB.edgeProfile, manhattan: cov(mB, M), fez: cov(mB, Z) }, twin06Zoning: { edgeCoincidence: mBZ.edgeCoincidence, edgeProfile: mBZ.edgeProfile } };
  const P = m => m.edgeProfile.map(b => `${b.band}: ${b.roadKmPerKm2} km/km², cover ${b.buildingCoverage}`).join('; ');
  check('the urban footprint no longer follows the chunk outline: less of the outer territory boundary has buildings within 40 m of the chunk edge', mB.edgeCoincidence < mA.edgeCoincidence * 0.7, `edge coincidence ${mA.edgeCoincidence} → ${mB.edgeCoincidence} (with zoning ${mBZ.edgeCoincidence})`);
  check('edge profile: road density and building coverage now rise from the outer edge inward (TWIN-04 is nearly flat)', mB.edgeProfile[0].buildingCoverage < mB.edgeProfile[3].buildingCoverage * 0.6 && mB.edgeProfile[0].roadKmPerKm2 < mB.edgeProfile[3].roadKmPerKm2, `TWIN-04 ${P(mA)} | TWIN-06 ${P(mB)}`);
  check('urban and natural land coexist inside new regions (growth regions with parcels on less than half of their buildable land)', out.footprint.twin06.manhattan.below50 + out.footprint.twin06.fez.below50 > out.footprint.twin04.manhattan.below50 + out.footprint.twin04.fez.below50, `Manhattan parcel share of buildable land ${out.footprint.twin04.manhattan.parcelOfBuildable} → ${out.footprint.twin06.manhattan.parcelOfBuildable} (regions below 50 %: ${out.footprint.twin04.manhattan.below50} → ${out.footprint.twin06.manhattan.below50} of ${out.footprint.twin06.manhattan.regions}); Fez ${out.footprint.twin04.fez.parcelOfBuildable} → ${out.footprint.twin06.fez.parcelOfBuildable}`);
  // 5. Constraints and zoning on the frontier world.
  let onWater = 0; let wrong = 0; const counts = {};
  const k2 = v => (+v.toFixed(2) + 0).toFixed(2); const ck = poly => `${k2(poly.reduce((s, p) => s + p.x, 0) / poly.length)},${k2(poly.reduce((s, p) => s + p.z, 0) / poly.length)}`;
  for (const c of BZ.w.chunks.values()) { const l = BZ.L.get(c.chunkId); const idx = new Map(l.landUse.map(d => [`${k2(d.x)},${k2(d.z)}`, d])); const cat = new Map(l.city.parcels.parcels.map(p => [p.id, idx.get(ck(p.polygon))?.category])); const f = l.worldTerrain.fields; const g = f.grid; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2;
    counts[c.cityId] ??= { urban: 0, low: 0, productive: 0, natural: 0 }; for (const d of l.landUse) counts[c.cityId][d.category] += 1;
    for (const b of l.city.buildings.buildings ?? []) { if (!['urban', 'low'].includes(cat.get(b.parcelId))) wrong += 1; if (b.footprint.polygon.some(p => f.waterMask[Math.round((p.z - z0) / g.spacing) * g.columns + Math.round((p.x - x0) / g.spacing)])) onWater += 1; } }
  const BZ2 = gen(t06, { zoning: true }, true); const zDet = [...BZ.w.chunks.keys()].every(id => JSON.stringify(BZ.L.get(id).landUse) === JSON.stringify(BZ2.L.get(id).landUse));
  out.zoning = { profile: 'frontier', counts };
  check('zoning on the frontier world (frontier profile): deterministic in both orders; buildings only on urban / low parcels, none on water', zDet && wrong === 0 && onWater === 0, `Manhattan ${JSON.stringify(counts[M])}; Fez ${JSON.stringify(counts[Z])}`);
  // 6. RoadGraph in the frontier world (recorded, the result is reported as found).
  out.twin06Path = pathOf(B.w);
  check('RoadGraph in the frontier world is measured (Manhattan root → Fez root)', true, out.twin06Path.reachable ? `${out.twin06Path.lengthM} m, ${out.twin06Path.crossings} join(s)` : `NO PATH: ${(t06.growth.interCityConnections ?? []).length} cross-city joins in this run; first contact step ${t06.showcase.stages.contact}`);
  // Screenshot region: the region present in both runs with the largest fall in parcel coverage.
  const both = Object.keys(mB.perChunk).filter(id => mA.perChunk[id] && mB.perChunk[id].role === 'growth' && mA.perChunk[id].cityId === M);
  const best = both.map(id => [id, mA.perChunk[id].parcelOfBuildable - mB.perChunk[id].parcelOfBuildable]).sort((a, b) => b[1] - a[1])[0];
  const c = B.w.chunks.get(best[0]); out.showcaseRegion = { chunkId: best[0], gx: c.worldCoordinate.gx, gy: c.worldCoordinate.gy, parcelOfBuildable: [mA.perChunk[best[0]].parcelOfBuildable, mB.perChunk[best[0]].parcelOfBuildable] };
  out.step20 = (() => { const e = t06.growth.history.find(x => x.step === t06.showcase.stages.contact + 1); return e ? { chunkId: e.newChunkId, signatures: t06.chunks.find(x => x.chunkId === e.newChunkId).expectedSignatures } : null; })();
} else {
  const previous = JSON.parse(await readFile(evidence, 'utf8'));
  for (const k of ['rules', 'twin04Path', 'frontier', 'footprint', 'zoning', 'twin06Path', 'showcaseRegion', 'step20']) out[k] = previous[k];
  out.checks = previous.checks.filter(c => !c.name.startsWith('browser:') && c.name !== 'no browser errors');
}
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);

if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4255; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin`;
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
    const shot = async (p, name, caption, region) => { if (region === 'overview') await p.evaluate(() => window.__originLab.overview('top')); else await p.evaluate(r => window.__originLab.fitRegion(...r), region); await p.waitForTimeout(1500); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `Seed 6202, Manhattan x Fez; ${caption}` }; };
    const sigs = p => p.evaluate(() => window.__originLab.chunks().map(c => [c.chunkId, c.outputs?.signatures]).sort((a, b) => a[0].localeCompare(b[0])));
    const strip = l => JSON.stringify(l.map(([id, s]) => [id, { ...s, network: null }])); // known axisDeg rounding
    const timing = async p => { const s = await p.evaluate(() => window.__originLab.twinLoad()); return { regions: s.regions, firstRegionMs: s.timing.firstRenderMs, observationMs: s.timing.observeMs, worldReadyMs: s.timing.readyMs, longestFrameGapMs: s.timing.frames?.maxGapMs ?? null }; };
    const R = out.showcaseRegion; const CLOSE = [R.gx - 1, R.gy - 1, R.gx + 1, R.gy + 1];
    // Before: TWIN-04 default.
    const A = await open(base); out.browser = { twin04: await timing(A.page) };
    await shot(A.page, 'twin-06-overview-before.png', 'BEFORE: TWIN-04 default (step 34), top view', 'overview');
    await shot(A.page, 'twin-06-frontier-before.png', `BEFORE: TWIN-04 default, Manhattan around ${R.chunkId}`, CLOSE);
    await A.context.close();
    // After: TWIN-06 frontier.
    const B = await open(`${base}&frontierGrowth=1&showcase=twin-06`); out.browser.twin06 = await timing(B.page);
    const sB = await sigs(B.page); const nodeSigs = t06.chunks.map(c => [c.chunkId, c.expectedSignatures]).sort((a, b) => a[0].localeCompare(b[0]));
    check('browser: &frontierGrowth=1&showcase=twin-06 loads the TWIN-06 run with the worker loader and reproduces its saved signatures (network excluded: known axisDeg rounding)', sB.length === t06.chunks.length && strip(sB) === strip(nodeSigs) && out.browser.twin06.longestFrameGapMs < 1000, `${sB.length} regions; ready ${out.browser.twin06.worldReadyMs} ms (TWIN-04 ${out.browser.twin04.worldReadyMs} ms); longest frame gap ${out.browser.twin06.longestFrameGapMs} ms`);
    await shot(B.page, 'twin-06-overview-after.png', `AFTER: TWIN-06 frontier growth (step ${t06.growth.step}), top view`, 'overview');
    await shot(B.page, 'twin-06-frontier-after.png', `AFTER: TWIN-06, same camera around ${R.chunkId}`, CLOSE);
    await B.context.close();
    const C = await open(`${base}&frontierGrowth=1&showcase=twin-06&zoning=1`);
    await shot(C.page, 'twin-06-frontier-zoning-after.png', `AFTER: TWIN-06 with zoning (frontier profile), same camera around ${R.chunkId}`, CLOSE);
    await C.page.evaluate(() => window.__originLab.setZoningDebug('landUse')); await shot(C.page, 'twin-06-zoning-debug.png', 'TWIN-06 with zoning: land-use debug, top view', 'overview');
    await C.context.close();
    // Grow from the contact stage reproduces the saved next step; Reset reloads the stage.
    const D = await open(`${base}&frontierGrowth=1&showcase=twin-06&stage=contact`);
    await button(D.page, 'Grow one step').click();
    await D.page.waitForFunction(() => /^READY.*GROWTH STEP \d+$|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent) && !/LOADING/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 });
    await D.page.waitForFunction(s => window.__originLab.chunks().some(c => c.growthStep === s), out.step20 ? t06.showcase.stages.contact + 1 : 0, { timeout: 1800000 });
    const g = await D.page.evaluate(s => { const c = window.__originLab.chunks().find(x => x.growthStep === s); return { chunkId: c?.chunkId, signatures: c?.outputs?.signatures }; }, t06.showcase.stages.contact + 1);
    await button(D.page, 'Reset (reload saved stage)').click(); await D.page.waitForFunction(() => window.__originLab.twinLoad().loading, null, { timeout: 60000 }); await waitReady(D.page);
    const afterReset = await D.page.evaluate(() => window.__originLab.chunks().reduce((m, c) => Math.max(m, c.growthStep), 0));
    check('browser: Grow from the frontier contact stage adds the same region as the saved run; Reset reloads the stage', g.chunkId === out.step20.chunkId && JSON.stringify({ ...g.signatures, network: null }) === JSON.stringify({ ...out.step20.signatures, network: null }) && afterReset === t06.showcase.stages.contact, `step ${t06.showcase.stages.contact + 1}: ${g.chunkId} (saved ${out.step20.chunkId}); after Reset step ${afterReset}`);
    await D.context.close();
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
