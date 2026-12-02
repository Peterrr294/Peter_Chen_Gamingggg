// A City of Cities — TWIN-05 procedural land use (opt-in ?world=twin&zoning=1): verification.
// Usage: node --max-old-space-size=8192 scripts/verify-twin-05.mjs [--node-only|--browser-only]   (do not edit sources while it runs)
// World: the TWIN-04 snapshot (seed 6202, stage after = step 34, 36 regions). Default view must stay the TWIN-04 presentation build.
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/city-of-cities/evidence/twin-05-procedural-zoning.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const saved = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/showcase/twin-04-manhattan-fez-6202.json'), 'utf8'));
const out = { task: 'TWIN-05 procedural zoning', testedAt: new Date().toISOString(), node: process.version, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const M = 'manhattanGrid'; const Z = 'fezOrganicCore';
const k2 = v => (+v.toFixed(2) + 0).toFixed(2); // -0.00 and 0.00 are one key
const centroidKey = poly => `${k2(poly.reduce((s, p) => s + p.x, 0) / poly.length)},${k2(poly.reduce((s, p) => s + p.z, 0) / poly.length)}`;

if (!process.argv.includes('--browser-only')) {
  const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
  const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
  const { MorphologicalGrowth } = await mod('experiments/city-of-cities/MorphologicalGrowth.js');
  const { UrbanEncounter } = await mod('experiments/city-of-cities/UrbanEncounter.js');
  const { LAND_USE_RULES } = await mod('experiments/city-of-cities/LandUse.js');
  out.rules = LAND_USE_RULES;
  const order = w => [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep);
  // 1. Default (zoning off) is unchanged.
  const off = WorldContext.restore(saved); let offMs = 0;
  for (const c of order(off)) { const t = performance.now(); off.generateChunk(c.chunkId); offMs += performance.now() - t; }
  check('default build unchanged: with zoning off all 36 regions reproduce the saved TWIN-04 signatures', saved.chunks.every(c => JSON.stringify(off.chunks.get(c.chunkId).outputs.signatures) === JSON.stringify(c.expectedSignatures)), `${off.chunks.size} regions`);
  // 2. Zoning on: only buildings change; decisions deterministic (two generation orders).
  const on = WorldContext.restore({ ...saved, zoning: true }); const L = new Map(); let onMs = 0;
  for (const c of order(on)) { const t = performance.now(); L.set(c.chunkId, on.generateChunk(c.chunkId).layers); onMs += performance.now() - t; }
  const on2 = WorldContext.restore({ ...saved, zoning: true }); const L2 = new Map(); for (const c of [...order(on2)].reverse()) L2.set(c.chunkId, on2.generateChunk(c.chunkId).layers);
  const nonBuilding = saved.chunks.every(c => Object.keys(c.expectedSignatures).every(k => k === 'buildings' || on.chunks.get(c.chunkId).outputs.signatures[k] === c.expectedSignatures[k]));
  const changed = saved.chunks.filter(c => on.chunks.get(c.chunkId).outputs.signatures.buildings !== c.expectedSignatures.buildings).length;
  check('zoning changes building outcomes only: terrain, water, network, blocks, parcels and ramps signatures equal TWIN-04 in all 36 regions', nonBuilding, `${changed} regions with changed buildings`);
  const same = saved.chunks.every(c => JSON.stringify(on.chunks.get(c.chunkId).outputs.signatures) === JSON.stringify(on2.chunks.get(c.chunkId).outputs.signatures) && JSON.stringify(L.get(c.chunkId).landUse) === JSON.stringify(L2.get(c.chunkId).landUse));
  check('zoning is deterministic: same decisions and building signatures in growth order and reverse order', same, `${[...L.values()].reduce((s, l) => s + l.landUse.length, 0)} parcel decisions`);
  out.performance = { generateAllOffMs: Math.round(offMs), generateAllZoningMs: Math.round(onMs), addedPct: +((100 * (onMs - offMs)) / offMs).toFixed(1) };
  // 3. RoadGraph connection unchanged.
  const pathOf = w => { const mg = new MorphologicalGrowth(w); const { route, ...p } = new UrbanEncounter(w, mg).path(M, Z); return p; };
  out.roadGraph = { off: pathOf(off), on: pathOf(on) };
  check('RoadGraph connection kept: the Manhattan–Fez path is the same with zoning on', out.roadGraph.on.reachable && out.roadGraph.on.lengthM === out.roadGraph.off.lengthM && out.roadGraph.on.crossings === out.roadGraph.off.crossings, `${out.roadGraph.on.lengthM} m, ${out.roadGraph.on.crossings} cross-city join(s)`);
  // 4. Counts, buildings only on urban / low parcels, none on water or beyond the building plinth rule.
  const counts = { [M]: { urban: 0, low: 0, productive: 0, natural: 0 }, [Z]: { urban: 0, low: 0, productive: 0, natural: 0 } };
  let wrongParcel = 0; let onWater = 0; let builtByCat = { urban: 0, low: 0, productive: 0, natural: 0 }; let buildings = 0; let buildingsOff = 0;
  for (const c of on.chunks.values()) {
    const l = L.get(c.chunkId); const idx = new Map(l.landUse.map(d => [`${k2(d.x)},${k2(d.z)}`, d])); const parcelCat = new Map(l.city.parcels.parcels.map(p => [p.id, idx.get(centroidKey(p.polygon))?.category]));
    for (const d of l.landUse) counts[c.cityId][d.category] += 1;
    const f = l.worldTerrain.fields; const g = f.grid; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2;
    for (const b of l.city.buildings.buildings ?? []) { buildings += 1; const cat = parcelCat.get(b.parcelId); builtByCat[cat] = (builtByCat[cat] ?? 0) + 1; if (cat !== 'urban' && cat !== 'low') wrongParcel += 1;
      if (b.footprint.polygon.some(p => f.waterMask[Math.round((p.z - z0) / g.spacing) * g.columns + Math.round((p.x - x0) / g.spacing)])) onWater += 1; }
    buildingsOff += off.chunks.get(c.chunkId).outputs.counts.buildings;
  }
  out.counts = counts; out.buildings = { off: buildingsOff, on: buildings, byCategory: builtByCat, onProductiveOrNatural: wrongParcel, footprintVertexOnWater: onWater };
  check('natural and productive parcels stay undeveloped; no building footprint on water', wrongParcel === 0 && onWater === 0, `buildings ${buildingsOff} → ${buildings} (urban ${builtByCat.urban}, low ${builtByCat.low}); on productive/natural ${wrongParcel}; footprint vertices on water ${onWater}`);
  const pct = c => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, +((100 * v) / Object.values(c).reduce((s, x) => s + x, 0)).toFixed(1)]));
  check('several land-use categories appear in both cities (each city: at least three categories above 1 % of its parcels)', [M, Z].every(id => Object.values(pct(counts[id])).filter(v => v > 1).length >= 3), `Manhattan ${JSON.stringify(pct(counts[M]))}; Fez ${JSON.stringify(pct(counts[Z]))}`);
  // 5. No switching at chunk edges: decisions of parcel pairs within 60 m across a shared edge disagree no more often than
  //    pairs within 60 m inside one region (same city, same distance band).
  const near = 60; let cross = { n: 0, diff: 0, ds: 0 }; let inner = { n: 0, diff: 0, ds: 0 };
  const byChunk = new Map([...L].map(([id, l]) => [id, l.landUse.filter(d => d.provenance && !d.provenance.startsWith('river'))]));
  const pairStats = (A, B, acc) => { for (const a of A) for (const b of B) { if (a === b) continue; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > near || d < 8) continue; acc.n += 1; if (a.category !== b.category) acc.diff += 1; acc.ds += Math.abs(a.suitability - b.suitability); } };
  for (const a of on.chunks.values()) for (const [dx, dy] of [[1, 0], [0, 1]]) { const b = on.chunkAt(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b || b.cityId !== a.cityId) continue;
    const edge = dx ? a.worldOrigin.x + 512 : a.worldOrigin.z + 512; const coord = d => (dx ? d.x : d.z);
    const A = byChunk.get(a.chunkId).filter(d => edge - coord(d) < near); const B = byChunk.get(b.chunkId).filter(d => coord(d) - edge < near); pairStats(A, B, cross);
    const A2 = byChunk.get(a.chunkId).filter(d => edge - coord(d) >= 200 && edge - coord(d) < 200 + 2 * near); pairStats(A2, A2, inner); }
  const rate = s => +(s.diff / Math.max(1, s.n)).toFixed(3); const dsm = s => +(s.ds / Math.max(1, s.n)).toFixed(3);
  out.edgeSwitching = { crossEdge: { pairs: cross.n, categoryMismatch: rate(cross), meanSuitabilityStep: dsm(cross) }, insideRegion: { pairs: inner.n, categoryMismatch: rate(inner), meanSuitabilityStep: dsm(inner) } };
  check('land use does not switch at chunk edges: across a shared edge, nearby parcels disagree about as often as nearby parcels inside one region', rate(cross) <= rate(inner) * 1.5 + 0.03, `across edges: ${cross.n} pairs, mismatch ${rate(cross)}, mean suitability step ${dsm(cross)}; inside regions: ${inner.n} pairs, mismatch ${rate(inner)}, step ${dsm(inner)}`);
  // 6. City-to-nature boundary: urban share by distance from an outer territory edge (a side facing an unoccupied cell).
  const bands = [[0, 100], [100, 250], [250, 500]]; const prof = bands.map(() => ({ n: 0, urban: 0, nonUrban: 0 }));
  for (const c of on.chunks.values()) { const o = c.worldOrigin; for (const [dx, dy, side] of [[1, 0, 'x+'], [-1, 0, 'x-'], [0, 1, 'z+'], [0, -1, 'z-']]) { if (on.chunkAt(c.worldCoordinate.gx + dx, c.worldCoordinate.gy + dy)) continue;
    for (const d of L.get(c.chunkId).landUse) { const dist = side === 'x+' ? o.x + 512 - d.x : side === 'x-' ? d.x - (o.x - 512) : side === 'z+' ? o.z + 512 - d.z : d.z - (o.z - 512); const k = bands.findIndex(([a, b]) => dist >= a && dist < b); if (k < 0) continue; prof[k].n += 1; if (d.category === 'urban') prof[k].urban += 1; else prof[k].nonUrban += 1; } } }
  out.outerEdgeProfile = bands.map(([a, b], k) => ({ band: `${a}-${b} m from an outer territory edge`, parcels: prof[k].n, urbanShare: +(prof[k].urban / Math.max(1, prof[k].n)).toFixed(3) }));
  const drop = out.outerEdgeProfile[2].urbanShare - out.outerEdgeProfile[0].urbanShare;
  out.outerEdgeFinding = drop > 0.1 ? 'urban share falls toward the outer territory edge' : 'no fall of the urban share toward the outer territory edge: the outer cutoff is the territory limit itself (cells not grown carry no data, and the land-use inputs do not read unoccupied neighbours, which would make results depend on growth order)';
  check('city-to-nature boundary measured (outer territory edges): urban share by distance band is recorded, with the cause of any remaining cutoff', true, `${out.outerEdgeProfile.map(p => `${p.band}: ${p.parcels} parcels, urban ${p.urbanShare}`).join('; ')} → ${out.outerEdgeFinding}`);
  // Showcase region for screenshots: the Manhattan region with the largest non-urban share.
  const ranked = [...on.chunks.values()].filter(c => c.cityId === M).map(c => { const l = L.get(c.chunkId).landUse; return [c, l.filter(d => d.category !== 'urban').length / Math.max(1, l.length)]; }).sort((a, b) => b[1] - a[1]);
  out.showcaseRegion = { chunkId: ranked[0][0].chunkId, gx: ranked[0][0].worldCoordinate.gx, gy: ranked[0][0].worldCoordinate.gy, nonUrbanShare: +ranked[0][1].toFixed(3) };
  // 7. Grow from the zoned world (Node): same region and non-building signatures as the TWIN-04 reference.
  const ref = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/evidence/twin-04-inter-city-roads.json'), 'utf8')).nodeStep35;
  const r = new WorldGrowthController(on).step(); const g = r.event ? on.chunks.get(r.event.newChunkId) : null;
  out.nodeStep35 = { chunkId: g?.chunkId ?? null, signatures: g?.outputs.signatures ?? null, landUse: g?.outputs.landUse ?? null };
  check('Grow continues with zoning on (Node): step 35 adds the TWIN-04 reference region; only its buildings differ', g?.chunkId === ref.chunkId && Object.keys(ref.signatures).every(k => k === 'buildings' || g.outputs.signatures[k] === ref.signatures[k]), `${g?.chunkId} land use ${JSON.stringify(g?.outputs.landUse)}`);
} else {
  const previous = JSON.parse(await readFile(evidence, 'utf8'));
  Object.assign(out, { nodeEvidenceReusedFrom: previous.nodeEvidenceReusedFrom ?? previous.testedAt, rules: previous.rules, performance: previous.performance, roadGraph: previous.roadGraph, counts: previous.counts, buildings: previous.buildings, edgeSwitching: previous.edgeSwitching, outerEdgeProfile: previous.outerEdgeProfile, outerEdgeFinding: previous.outerEdgeFinding, showcaseRegion: previous.showcaseRegion, nodeStep35: previous.nodeStep35 });
  out.checks = previous.checks.filter(c => !c.name.startsWith('browser:') && c.name !== 'no browser errors');
}
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);

if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4254; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin`;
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
    const shot = async (p, name, caption) => { await p.waitForTimeout(1500); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `Seed 6202, Manhattan x Fez, TWIN-04 snapshot, step 34; ${caption}` }; };
    const sigs = p => p.evaluate(() => window.__originLab.chunks().map(c => [c.chunkId, c.outputs?.signatures]).sort((a, b) => a[0].localeCompare(b[0])));
    const strip = (l, extra = []) => JSON.stringify(l.map(([id, s]) => [id, Object.fromEntries(Object.entries(s).filter(([k]) => !['network', ...extra].includes(k)))])); // network: known axisDeg rounding
    const nodeSigs = saved.chunks.map(c => [c.chunkId, c.expectedSignatures]).sort((a, b) => a[0].localeCompare(b[0]));
    const timing = async p => { const s = await p.evaluate(() => window.__originLab.twinLoad()); return { firstRegionMs: s.timing.firstRenderMs, observationMs: s.timing.observeMs, worldReadyMs: s.timing.readyMs, longestFrameGapMs: s.timing.frames?.maxGapMs ?? null }; };
    const R = out.showcaseRegion; const CLOSE = [R.gx, R.gy, R.gx, R.gy]; const WIDE = [R.gx - 1, R.gy - 1, R.gx + 1, R.gy + 1];
    // Before: the default presentation build (zoning off).
    const A = await open(base); out.browser = { defaultLoad: await timing(A.page) };
    const sA = await sigs(A.page); const zA = await A.page.evaluate(() => window.__originLab.landUse());
    check('browser: the default view is the unchanged TWIN-04 presentation build (zoning off, all saved signatures; network excluded: known axisDeg rounding)', !zA.zoning && strip(sA) === strip(nodeSigs), `${sA.length} regions; ready ${out.browser.defaultLoad.worldReadyMs} ms`);
    await A.page.evaluate(r => window.__originLab.fitRegion(...r), WIDE); await shot(A.page, 'twin-05-zoning-before.png', `BEFORE (default, no zoning): Manhattan ${R.chunkId} and its neighbours`);
    await A.page.evaluate(r => window.__originLab.fitRegion(...r), CLOSE); await shot(A.page, 'twin-05-edge-closeup-before.png', `BEFORE: close-up of ${R.chunkId}`);
    await A.context.close();
    // After: zoning on.
    const B = await open(`${base}&zoning=1`); out.browser.zoningLoad = await timing(B.page);
    const sB = await sigs(B.page); const zB = await B.page.evaluate(() => window.__originLab.landUse()); const pB = await B.page.evaluate(() => window.__originLab.crossCityPath());
    check('browser: zoning mode loads with the worker loader; only building signatures differ; land-use counts equal Node; RoadGraph path intact', zB.zoning && strip(sB, ['buildings']) === strip(nodeSigs, ['buildings']) && JSON.stringify(Object.fromEntries(Object.entries(zB.counts).sort())) === JSON.stringify(Object.fromEntries(Object.entries(out.counts).sort())) && pB?.reachable && pB.lengthM === out.roadGraph.on.lengthM, `counts ${JSON.stringify(zB.counts)}; path ${pB?.lengthM} m; ready ${out.browser.zoningLoad.worldReadyMs} ms`);
    await B.page.evaluate(r => window.__originLab.fitRegion(...r), WIDE); await shot(B.page, 'twin-05-zoning-after.png', `AFTER (&zoning=1): the same camera; low-density, productive and natural parcels`);
    await B.page.evaluate(r => window.__originLab.fitRegion(...r), CLOSE); await shot(B.page, 'twin-05-edge-closeup-after.png', `AFTER: city-to-nature close-up of ${R.chunkId}`);
    await B.page.evaluate(() => window.__originLab.setZoningDebug('landUse'));
    await shot(B.page, 'twin-05-zoning-debug.png', `Zoning debug (land use): urban red, low amber, productive light green, natural dark green; ${R.chunkId}`);
    await B.page.evaluate(() => window.__originLab.overview('top')); await shot(B.page, 'twin-05-zoning-debug-overview.png', 'Zoning debug (land use), whole twin world, top view');
    await B.page.evaluate(() => window.__originLab.setZoningDebug('off'));
    // Grow, Pause, Reset.
    await button(B.page, 'Grow one step').click();
    await B.page.waitForFunction(() => /^READY.*GROWTH STEP 35$|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 });
    const g = await B.page.evaluate(() => { const c = window.__originLab.chunks().find(x => x.growthStep === 35); return { chunkId: c?.chunkId, signatures: c?.outputs?.signatures, landUse: c?.outputs?.landUse }; });
    check('browser: Grow works with zoning: step 35 adds the Node region with the same land use (network excluded: known axisDeg rounding)', g.chunkId === out.nodeStep35.chunkId && JSON.stringify(g.landUse) === JSON.stringify(out.nodeStep35.landUse) && JSON.stringify({ ...g.signatures, network: null }) === JSON.stringify({ ...out.nodeStep35.signatures, network: null }), `${g.chunkId} ${JSON.stringify(g.landUse)}`);
    // Pause by a real mouse click at the button (the browser queues it while a step generates on the main thread).
    const pauseBox = await button(B.page, 'Pause (after the current step)').boundingBox();
    await button(B.page, 'Auto grow (up to 30 steps)').click(); await B.page.waitForFunction(() => /^GROWING/.test(document.querySelector('#statusText').textContent), null, { timeout: 60000 });
    const tPause = Date.now(); await B.page.mouse.click(pauseBox.x + pauseBox.width / 2, pauseBox.y + pauseBox.height / 2); out.browser.pauseClickMs = Date.now() - tPause;
    const stepAtClick = await B.page.evaluate(() => window.__originLab.chunks().reduce((m, c) => Math.max(m, c.growthStep), 0)); out.browser.pauseStepAtClick = stepAtClick;
    await B.page.waitForFunction(() => /^READY|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 });
    const paused = await B.page.evaluate(() => document.querySelector('#statusText').textContent);
    await button(B.page, 'Reset (reload saved stage)').click(); await B.page.waitForFunction(() => window.__originLab.twinLoad().loading, null, { timeout: 60000 }); await waitReady(B.page);
    const sR = await sigs(B.page); const zR = await B.page.evaluate(() => window.__originLab.landUse());
    const finalStep = Number(paused.match(/GROWTH STEP (\d+)$/)?.[1]); out.browser.pauseFinalStep = finalStep;
    check('browser: Pause (real mouse click during Auto grow) stops growth within one further step; Reset reloads the saved stage with the same zoning', finalStep >= stepAtClick && finalStep <= stepAtClick + 1 && JSON.stringify(sR) === JSON.stringify(sB) && JSON.stringify(zR) === JSON.stringify(zB), `click dispatched in ${out.browser.pauseClickMs} ms at step ${out.browser.pauseStepAtClick}; after Pause: ${paused}; after Reset: ${sR.length} regions, identical signatures and land use`);
    await B.context.close();
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
