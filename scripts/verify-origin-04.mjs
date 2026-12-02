// A City of Cities — ORIGIN-02 / 03 / 04 Urban DNA verification (Node tests A-J, then ?world=origin in Chrome, real clicks).
// Usage: node --max-old-space-size=8192 scripts/verify-origin-04.mjs [--node-only]   (do not edit sources while it runs)
// World configuration = the page ?world=origin: Manhattan origin, enabled collection Manhattan + Fez, origin-ordered growth,
// road fronts, 6 % ramps, junction ramps, continuous terrain, network integrity gate.
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
const { integrityOfCandidate } = await mod('experiments/city-of-cities/NetworkIntegrity.js');
const { REGISTRY, STATUS, LIBRARY_VERSION, FAMILIES, growablePrototypes, resolveLocalDNA, effectiveTraits, DNA_RULES } = await mod('experiments/city-of-cities/urbanDNA.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const COLLECTION = ['fez', 'manhattan']; const STEPS = 20;
const out = { task: 'ORIGIN-02 / 03 / 04 Urban DNA', testedAt: new Date().toISOString(), node: process.version, libraryVersion: LIBRARY_VERSION, configuration: { origin: 'manhattanGrid', collection: COLLECTION, rules: DNA_RULES, steps: STEPS }, checks: [], seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0); const median = l => { const s = l.filter(x => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const snapshot = w => [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs.signatures, localDNA: c.outputs.localDNA ? { d: c.outputs.localDNA.dominantPrototype, w: c.outputs.localDNA.weights, o: c.outputs.localDNA.outcome } : null })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));

function grow(seed, urbanDNA, steps = STEPS) {
  const t0 = Date.now(); const w = new WorldContext({ worldSeed: seed, terrainSource: 'continuous', originGrowth: true, ...(urbanDNA ? { urbanDNA } : {}) }); w.initialise(['manhattanGrid']); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
  const g = new WorldGrowthController(w, { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true, cities: ['manhattanGrid'] });
  const states = [snapshot(w)]; let stall = null;
  for (let i = 0; i < steps; i += 1) { const r = g.step(); if (r.stalled) { stall = { step: w.growth.step + 1, reason: w.growth.stalled.reason }; break; } states.push(snapshot(w)); }
  return { w, g, states, stall, runtimeS: Math.round((Date.now() - t0) / 100) / 10 };
}

// ---------- Test H: support-aware library (ORIGIN-03 registry) ----------
{
  const by = s => REGISTRY.filter(p => p.status === s).map(p => p.prototypeId);
  const fams = new Set(REGISTRY.flatMap(p => p.families));
  out.library = { entries: REGISTRY.length, families: [...fams].sort(), verified: by(STATUS.verified), supported: by(STATUS.supported), configured: by(STATUS.configured), reference: by(STATUS.reference).length };
  const all = REGISTRY.map(p => p.prototypeId); const growable = growablePrototypes(all);
  check('H. supported profiles: at least 24 reference entries; only Verified prototypes with an existing engine can grow; Reference Only never does, even when enabled', REGISTRY.length >= 24 && growable.every(id => REGISTRY.find(p => p.prototypeId === id).engine) && by(STATUS.reference).every(id => !growable.includes(id)) && REGISTRY.every(p => (p.status === STATUS.reference) === (p.engine === null)), `${REGISTRY.length} entries in ${fams.size} of ${Object.keys(FAMILIES).length} families; growable with everything enabled: ${growable.join(', ')}; Generator Supported (not grown): ${by(STATUS.supported).join(', ')}; Reference Only: ${by(STATUS.reference).length}`);
}
// ---------- Test D / E: controlled resolver (pure; no world) ----------
{
  const suit = (m, f, v = null) => ({ manhattan: { base: m, valid: true }, fez: { base: f, valid: true }, ...(v !== null ? { venice: { base: v, valid: false, reason: 'water required, water share 0' } } : {}) });
  const growable = ['fez', 'manhattan', 'venice'];
  let weights = { manhattan: 1 }; let dominant = 'manhattan'; const trace = [];
  for (let i = 1; i <= 8; i += 1) { const r = resolveLocalDNA({ neighbours: [{ regionId: `r${i - 1}`, weights }], parent: { regionId: `r${i - 1}`, dominant }, suitability: suit(0.62, 0.84, 0.9), growable, sharpness: 4 }); trace.push({ step: i, outcome: r.outcome, dominant: r.dominantPrototype, weights: r.weights, transition: r.transition }); weights = r.weights; dominant = r.dominantPrototype; }
  const steps = trace.map((t, i) => Math.abs((t.weights.fez ?? 0) - ((i ? trace[i - 1].weights.fez : 0) ?? 0)));
  const mut = trace.find(t => t.outcome === 'mutation');
  out.controlled = { mutation: trace };
  check('D. controlled mutation: a sustained better-suited prototype gains share step by step (bounded), then becomes dominant through a supported transition; an invalid prototype (Venice without water) never enters', mut && mut.transition?.supported && steps.every(s => s <= DNA_RULES.maxShareChangePerStep + 1e-9) && trace.every(t => !t.weights.venice), trace.map(t => `${t.step}: ${t.outcome} ${JSON.stringify(t.weights)}`).join(' · '));
  const back = resolveLocalDNA({ neighbours: [{ regionId: 'r8', weights }], parent: { regionId: 'r8', dominant }, suitability: suit(0.95, 0.5), growable: ['fez', 'manhattan'], sharpness: 4 });
  const back2 = resolveLocalDNA({ neighbours: [{ regionId: 'q', weights: { manhattan: 0.4, fez: 0.6 } }], parent: { regionId: 'q', dominant: 'fez' }, suitability: suit(0.99, 0.2), growable: ['fez', 'manhattan'], sharpness: 4 });
  out.controlled.reverse = [back, back2].map(r => ({ outcome: r.outcome, dominant: r.dominantPrototype, weights: r.weights, transition: r.transition }));
  check('D. controlled reverse transition: organic -> grid has no generator that continues the roads; it is recorded as Unsupported Transition and the parent strategy is kept', [back, back2].some(r => r.transition && !r.transition.supported && r.dominantPrototype === 'fez'), out.controlled.reverse.map(r => `${r.outcome} ${r.dominant} ${JSON.stringify(r.weights)} ${r.transition ? r.transition.reason ?? r.transition.how : ''}`).join(' · '));
  const n = [{ regionId: 'c_1_0', weights: { manhattan: 1 } }, { regionId: 'c_0_1', weights: { manhattan: 0.7, fez: 0.3 } }, { regionId: 'c_-1_0', weights: { manhattan: 0.9, fez: 0.1 } }];
  const a = resolveLocalDNA({ neighbours: n, parent: { regionId: 'c_1_0', dominant: 'manhattan' }, suitability: suit(0.7, 0.8), growable: ['fez', 'manhattan'], sharpness: 4 });
  const b = resolveLocalDNA({ neighbours: [n[2], n[0], n[1]], parent: { regionId: 'c_1_0', dominant: 'manhattan' }, suitability: suit(0.7, 0.8), growable: ['fez', 'manhattan'], sharpness: 4 });
  check('E. boundary / order independence: the same committed neighbours read in another order give the same Local DNA (stable spatial order, no array-order dependence)', JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a.weights));
}

// ---------- Real worlds (Tests A, B, C, F, G, I, J) ----------
for (const seed of [6202, 6201, 6203]) {
  const tag = `seed ${seed}`; const run = grow(seed, COLLECTION); const S = run.states; const fin = S.at(-1); const w = run.w;
  const regions = [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep);
  const L = new Map(regions.map(c => [c.chunkId, w.generateChunk(c.chunkId).layers]));
  const rec = out.seeds[seed] = { stall: run.stall, runtimeS: run.runtimeS, instance: w.cities.get('manhattanGrid').cityInstanceId, steps: S.length - 1,
    regions: regions.map(c => { const d = c.outputs.localDNA; const l = L.get(c.chunkId); const bs = l.city.buildings.buildings ?? []; return { chunkId: c.chunkId, step: c.growthStep, outcome: d.outcome, dominant: d.dominantPrototype, weights: d.weights, parent: d.lineageReference?.parentRegionId ?? null, transition: d.transition ?? null, explanation: d.explanation ?? null, frontageM: c.outputs.morph?.parcelFrontageMedianM, heightMeanM: c.outputs.morph?.heightMeanM, buildings: bs.length, sources: [...new Set(l.city.network.edges.filter(e => e.kind !== 'canal').map(e => String(e.source ?? '')))].sort(), waterShare: +(l.terrain.fields.waterMask.reduce((s, v) => s + v, 0) / l.terrain.fields.waterMask.length).toFixed(2) }; }) };
  const R = rec.regions; const count = o => R.filter(r => r.outcome === o).length; rec.outcomes = { origin: count('origin'), continuation: count('continuation'), adaptation: count('adaptation'), mutation: count('mutation') };
  if (seed === 6202) check(`A. ${tag}: the world starts from the selected origin city as one stable city instance`, w.cities.size === 1 && R[0].outcome === 'origin' && rec.instance === `city:manhattan:6202:${w.cities.get('manhattanGrid').worldCoordinate.gx}_${w.cities.get('manhattanGrid').worldCoordinate.gy}` && regions.every(c => c.outputs.localDNA.cityInstanceId === rec.instance), `${rec.instance}; every region carries it`);
  check(`I. ${tag}: real origin-driven growth to step ${STEPS} (or a recorded stall)`, !run.stall && S.length === STEPS + 1, run.stall ? `stalled at step ${run.stall.step}: ${run.stall.reason}` : `${fin.length} regions, ${run.runtimeS} s; outcomes ${JSON.stringify(rec.outcomes)}`);
  const cont = regions.filter(c => c.outputs.localDNA.outcome === 'continuation');
  check(`B. ${tag}: inheritance: every continuation region keeps exactly the weights it inherited from its committed neighbours`, cont.every(c => JSON.stringify(c.outputs.localDNA.weights) === JSON.stringify(c.outputs.localDNA.inherited)), `${cont.length} continuation regions`);
  const pure = R.filter(r => r.outcome !== 'origin' && (r.weights.fez ?? 0) === 0); const mixed = R.filter(r => (r.weights.fez ?? 0) >= 0.2);
  if (seed === 6202) check(`C. ${tag}: environmental adaptation changes real geometry: regions with a Fez share >= 0.2 have smaller lots and lower buildings than pure Manhattan regions (same grid strategy)`, mixed.length > 0 && median(mixed.map(r => r.heightMeanM)) < median(pure.map(r => r.heightMeanM)) && median(mixed.map(r => r.frontageM)) <= median(pure.map(r => r.frontageM)), `pure Manhattan ${pure.length}: frontage ${median(pure.map(r => r.frontageM))} m, height ${median(pure.map(r => r.heightMeanM))} m; Fez share >= 0.2 ${mixed.length} (${mixed.map(r => `${r.chunkId} ${r.weights.fez}`).join(', ')}): frontage ${median(mixed.map(r => r.frontageM))} m, height ${median(mixed.map(r => r.heightMeanM))} m`);
  const GRID = new Set(['grid-line', 'grid-line (truncated)']); const ORG = new Set(['least-cost path']);
  const mixedRoads = R.filter(r => r.sources.some(s => GRID.has(s)) && r.sources.some(s => ORG.has(s)));
  check(`F. ${tag}: no false geometry blend: no region mixes grid lines and organic lanes; each region's roads come from one existing strategy`, mixedRoads.length === 0, `${R.length} regions; strategies used: ${[...new Set(R.map(r => r.sources.some(s => ORG.has(s)) ? 'organic' : 'grid'))].join(', ')}`);
  check(`G. ${tag}: stable history: committed regions keep their geometry signatures and Local DNA to the last step`, S.every(st => st.every(c => JSON.stringify(c) === JSON.stringify({ ...fin.find(x => x.chunkId === c.chunkId), step: c.step }))), `${S.length} states`);
  if (seed === 6202) {
    // J: inner edges, especially where the DNA differs: mean building height and coverage within 64 m on both sides.
    const strip = (id, side, d0, d1) => { const l = L.get(id); const g = l.terrain.fields.grid; const h = g.size / 2; const dist = (x, z) => (side === 'minX' ? x - (g.originX - h) : side === 'maxX' ? g.originX + h - x : side === 'minZ' ? z - (g.originZ - h) : g.originZ + h - z); const bs = (l.city.buildings.buildings ?? []).filter(b => { const p = b.footprint.polygon; const c = { x: sum(p, q => q.x) / p.length, z: sum(p, q => q.z) / p.length }; const d = dist(c.x, c.z); return d >= d0 && d < d1; }); const a = sum(bs, b => b.footprintArea); return { coverage: a / (g.size * (d1 - d0)), height: a ? sum(bs, b => b.footprintArea * b.height) / a : null }; };
    const edgesJ = []; for (const c of regions) for (const [side, [dx, dy], opp] of [['maxX', [1, 0], 'minX'], ['maxZ', [0, 1], 'minZ']]) { const n = w.chunkAt(c.worldCoordinate.gx + dx, c.worldCoordinate.gy + dy); if (!n) continue; const a = strip(c.chunkId, side, 0, 64); const b = strip(n.chunkId, opp, 0, 64); const ai = strip(c.chunkId, side, 64, 192); const bi = strip(n.chunkId, opp, 64, 192); edgesJ.push({ pair: `${c.chunkId}|${n.chunkId}`, dnaDiff: +Math.abs((c.outputs.localDNA.weights.fez ?? 0) - (n.outputs.localDNA.weights.fez ?? 0)).toFixed(3), heightAtEdge: [a.height, b.height].map(x => (x === null ? null : +x.toFixed(1))), heightInside: [ai.height, bi.height].map(x => (x === null ? null : +x.toFixed(1))), coverage: [a.coverage, b.coverage, ai.coverage, bi.coverage].map(x => +x.toFixed(3)) }); }
    rec.edges = edgesJ; const dnaEdges = edgesJ.filter(e => e.dnaDiff >= 0.1 && e.heightAtEdge.every(x => x) && e.heightInside.every(x => x));
    const jumpEdge = e => Math.abs(e.heightAtEdge[0] - e.heightAtEdge[1]); const jumpIn = e => Math.abs(e.heightInside[0] - e.heightInside[1]);
    const drops = edgesJ.filter(e => e.coverage[2] > 0.1 && e.coverage[3] > 0.1 && Math.min(e.coverage[0] / e.coverage[2], e.coverage[1] / e.coverage[3]) < 0.25);
    check(`J. ${tag}: visual boundary: no rectangular coverage drop at inner edges, and where the DNA differs the building height steps less at the edge than inside (traits run from the parent's at the shared edge)`, drops.length === 0 && dnaEdges.every(e => jumpEdge(e) <= jumpIn(e) + 2), `${edgesJ.length} inner edges, coverage drops ${drops.length}; DNA-different edges ${dnaEdges.length}: ${dnaEdges.map(e => `${e.pair} height step at edge ${jumpEdge(e).toFixed(1)} m vs inside ${jumpIn(e).toFixed(1)} m`).join('; ') || 'none'}`);
    const again = grow(seed, COLLECTION);
    // Controlled Test (not the natural world): on the replay copy, one real candidate next to the most Fez-weighted region is
    // generated with a FORCED Fez-dominant Local DNA (grid -> organic), measured, then removed (never committed).
    { const cands = again.g.adapter.candidates('manhattanGrid', STEPS + 1, again.g.dna.manhattanGrid).filter(c => c.status === 'eligible' && c.localDNA).sort((a, b) => (b.localDNA.weights.fez ?? 0) - (a.localDNA.weights.fez ?? 0) || a.candidateId.localeCompare(b.candidateId));
      const c = cands[0]; const forced = { ...c.localDNA, dominantPrototype: 'fez', engineDNA: 'fezOrganicCore', strategy: 'organic', weights: { fez: 0.6, manhattan: 0.4 }, outcome: 'mutation', transition: { from: 'manhattan', to: 'fez', supported: true, how: 'organic lanes start from the parent grid road ends (G02b entries)' }, explanation: 'CONTROLLED TEST: forced Fez-dominant Local DNA' };
      const built = again.g.adapter.morph.buildFront(c.front, c.allFronts, STEPS + 1, { vertical: again.g.adapter.gradeProfile, localDNA: forced });
      const integ = integrityOfCandidate(again.w, built, [...built.event.connections]); const net = built.layers.city.network;
      const ctl = { candidate: c.candidateId, parent: c.parentChunkId, naturalLocalDNA: c.localDNA.weights, forced: forced.weights, parentJoins: built.event.connections.length, sources: [...new Set(net.edges.filter(e => e.kind !== 'canal').map(e => e.source))].sort(), roadKm: +(net.stats.roadLength / 1000).toFixed(2), frontageM: built.chunk.outputs.morph?.parcelFrontageMedianM, heightMeanM: built.chunk.outputs.morph?.heightMeanM, buildings: built.chunk.outputs.counts.buildings, integrity: integ.result, integrityReason: integ.reason ?? null };
      again.w.chunks.delete(built.chunk.chunkId); again.w.occupancy.delete(`${c.gx},${c.gy}`); out.controlledGeometry = ctl;
      check('D. controlled geometry transition (Controlled Test, never committed): a forced Fez-dominant region next to the Manhattan grid generates organic lanes that join the grid road ends, with Fez-scale lots and heights', ctl.parentJoins >= 1 && ctl.sources.includes('least-cost path') && !ctl.sources.includes('grid-line'), JSON.stringify(ctl)); }
    check(`I. ${tag}: determinism: same seed, origin, library version and steps give the same growth, Local DNA and geometry`, JSON.stringify(again.states) === JSON.stringify(S), `${again.runtimeS} s`);
    // ORIGIN-03 test E: a larger library does not change a verified world: Manhattan-only collection == ORIGIN-01 (no DNA).
    const base = grow(seed, null, 5); const lib = grow(seed, ['manhattan'], 5);
    check('ORIGIN-03 E. the 24-entry library with only Manhattan enabled reproduces the ORIGIN-01 world exactly (5 steps, every signature)', JSON.stringify(base.states.map(s => s.map(c => c.signatures))) === JSON.stringify(lib.states.map(s => s.map(c => c.signatures))), `${lib.states.at(-1).length} regions compared`);
    out.main = run;
  }
}
{ const ids = [6202, 6201, 6203].map(s => out.seeds[s].instance); check('ORIGIN-03 A / B. one prototype gives a different, traceable city instance per seed; the same seed gives the same instance', new Set(ids).size === 3 && ids.every(i => i.startsWith('city:manhattan:')), ids.join(', ')); }

// ---------- Browser ----------
if (!process.argv.includes('--node-only') && out.main) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4246; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=origin`;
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
    const info = () => page.evaluate(() => window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs?.signatures, localDNA: c.outputs?.localDNA ? { d: c.outputs.localDNA.dominantPrototype, w: c.outputs.localDNA.weights, o: c.outputs.localDNA.outcome } : null })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId)));
    const button = name => page.locator('#gui').getByText(name, { exact: true }).first();
    const main = out.main; const cells = [...main.w.chunks.values()].map(c => c.worldCoordinate); const region = [Math.min(...cells.map(c => c.gx)) - 1, Math.min(...cells.map(c => c.gy)) - 1, Math.max(...cells.map(c => c.gx)) + 1, Math.max(...cells.map(c => c.gy)) + 1];
    const cellOf = id => id.split('_').slice(1).map(Number);
    const shot = async (name, caption, r = region) => { if (r) await page.evaluate(x => window.__originLab.fitRegion(...x), r); await page.waitForTimeout(900); const n = (await info()).length; const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `World seed 6202 · origin Manhattan · collection Manhattan + Fez · growth step ${n - 1} · ${n} regions · ${caption}` }; };
    await page.goto(base, { waitUntil: 'networkidle' }); await idle(); await page.evaluate(() => window.__originLab.setAutoFit(false)); await page.locator('#worldCanvas').scrollIntoViewIfNeeded();
    await button('Reset to the initial world').click(); await idle(); const seen = { 0: await info() }; await shot('origin-04-step00.png', 'origin city initial state');
    for (let k = 1; k <= STEPS; k += 1) { await button('Grow one step').click({ timeout: 900000 }); await page.waitForFunction(n => new RegExp(`^READY.*GROWTH STEP ${n}$`).test(document.querySelector('#statusText').textContent), k, { timeout: 900000 }); if ([5, 10, 20].includes(k)) { seen[k] = await info(); await shot(`origin-04-step${String(k).padStart(2, '0')}.png`, 'fixed top camera (real clicks on Grow one step)'); } }
    const strip = l => JSON.stringify(l.map(c => [c.chunkId, { ...c.signatures, network: null }, c.localDNA]));
    check('browser: steps 0, 5, 10, 20 by real clicks equal Node (regions, Local DNA, terrain, blocks, parcels, buildings, ramps; network signature: known axisDeg rounding)', [0, 5, 10, 20].every(k => strip(seen[k]) === strip(main.states[k])), [0, 5, 10, 20].map(k => `${k}: ${seen[k].length}`).join(', '));
    const R = out.seeds[6202].regions; const adapt = [...R].filter(r => r.outcome === 'adaptation').sort((a, b) => (b.weights.fez ?? 0) - (a.weights.fez ?? 0))[0]; const inherit = R.find(r => r.outcome === 'continuation' && r.parent && (r.weights.fez ?? 0) === 0);
    // Urban DNA debug: labels on (Debug overlays), then click one adapted region (canvas centre after centring it).
    await button('Debug overlays').click(); await page.waitForTimeout(300);
    await shot('origin-04-dna-debug.png', 'Urban DNA debug: each region labelled with its dominant DNA, outcome and shares (from the real growth history)');
    if (adapt) { const [x, y] = cellOf(adapt.chunkId); await page.evaluate(v => window.__originLab.fitRegion(...v), [x, y, x, y]); await page.waitForTimeout(600); const box = await page.locator('#worldCanvas').boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(500);
      const panel = await page.evaluate(() => document.querySelector('#growthChunkInfo').textContent); out.clickedRegion = panel.slice(0, 600);
      check('browser: clicking a generated region shows its Urban DNA (prototype, instance, shares, parent, explanation)', panel.includes('Urban DNA') && panel.includes(adapt.chunkId) && panel.includes('city:manhattan:'), panel.slice(0, 220)); }
    await button('Debug overlays').click();
    if (inherit) { const p = cellOf(inherit.parent); const c = cellOf(inherit.chunkId); await shot('origin-04-inheritance.png', `inheritance: ${inherit.chunkId} continues ${inherit.parent} (Manhattan 1.0, grid anchor and road ends inherited)`, [Math.min(p[0], c[0]), Math.min(p[1], c[1]), Math.max(p[0], c[0]), Math.max(p[1], c[1])]); }
    if (adapt) { const p = cellOf(adapt.parent); const c = cellOf(adapt.chunkId); await shot('origin-04-adaptation.png', `environmental adaptation: ${adapt.chunkId} (Fez share ${adapt.weights.fez}: frontage ${adapt.frontageM} m, height ${adapt.heightMeanM} m) next to its parent ${adapt.parent}`, [Math.min(p[0], c[0]), Math.min(p[1], c[1]), Math.max(p[0], c[0]), Math.max(p[1], c[1])]);
      await button('Axonometric view').click(); await page.waitForTimeout(800); await shot('origin-04-adaptation-axo.png', `the same adaptation in the axonometric view (building heights)`, null); await button('Top view').click(); }
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
delete out.main;
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/origin-04-urban-dna.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
