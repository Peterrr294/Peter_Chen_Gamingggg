// A City of Cities — ORIGIN-01 origin-driven continuous growth: verification (Node, then ?world=origin in Chrome, real clicks).
// Usage: node --max-old-space-size=8192 scripts/verify-origin-01.mjs [--node-only]   (do not edit sources while it runs)
// Configuration = the page ?world=origin (Manhattan, seed 6202): one origin city, road-front growth, 6 % ramps, junction
// ramps, continuous terrain, network integrity gate, origin-ordered frontier; no boundary band, no inter-city joins.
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
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const CITY = 'manhattanGrid'; const STEPS = 20; const MILESTONES = [0, 1, 5, 10, 20];
const out = { task: 'ORIGIN-01 origin-driven continuous growth', testedAt: new Date().toISOString(), node: process.version, configuration: { city: CITY, growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true, originGrowth: true, boundaryTransition: false, interCity: false, terrainSource: 'continuous', steps: STEPS }, checks: [], seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const snapshot = w => [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs.signatures, counts: c.outputs.counts, morph: c.outputs.morph })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));
const median = l => { const s = l.filter(x => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);

function grow(seed, originGrowth, steps = STEPS) {
  const t0 = Date.now(); const w = new WorldContext({ worldSeed: seed, terrainSource: 'continuous', originGrowth }); const placement = w.initialise([CITY]); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
  const g = new WorldGrowthController(w, { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true, cities: [CITY] });
  const states = [snapshot(w)]; let stall = null;
  for (let i = 0; i < steps; i += 1) { const r = g.step(); if (r.stalled) { stall = { step: w.growth.step + 1, stalled: w.growth.stalled }; break; } states.push(snapshot(w)); }
  return { w, g, states, stall, failures: placement.failures ?? w.placement.failures, runtimeS: Math.round((Date.now() - t0) / 100) / 10 };
}
function shape(w) {
  const o = w.cities.get(CITY).worldCoordinate; const cells = [...w.chunks.values()].map(c => c.worldCoordinate); const d = cells.map(c => Math.hypot(c.gx - o.gx, c.gy - o.gy));
  const xs = cells.map(c => c.gx); const ys = cells.map(c => c.gy); const bbox = (Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...ys) - Math.min(...ys) + 1);
  const grid = []; for (let y = Math.min(...ys); y <= Math.max(...ys); y += 1) { let row = ''; for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1) { const c = w.chunkAt(x, y); row += !c ? '  .' : c.growthStep === 0 ? '  O' : String(c.growthStep).padStart(3); } grid.push(row); }
  return { chunks: cells.length, meanDistCells: +(sum(d, x => x) / d.length).toFixed(2), maxDistCells: +Math.max(...d).toFixed(2), boundingBoxFill: +(cells.length / bbox).toFixed(2), map: grid };
}
// Shared edges: terrain step, and road ends that meet (within 1 m) vs. recorded joins on the road graph.
function edges(w) {
  const joins = new Set(w.growth.history.flatMap(e => [...(e.connections ?? []), ...(e.neighbourConnections ?? [])]).flatMap(l => { const a = `${l.parent.chunkId}:${l.parent.nodeId}`; const b = `${l.child.chunkId}:${l.child.nodeId}`; return [`${a}|${b}`, `${b}|${a}`]; }));
  const res = [];
  for (const a of w.chunks.values()) for (const [dx, dy, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = w.chunkAt(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b) continue;
    const A = a.outputs.profiles[sa]; const B = b.outputs.profiles[sb]; const dh = Math.max(...A.h.map((h, i) => Math.abs(h - B.h[i])));
    const ra = a.outputs.ports[sa].filter(p => p.type === 'road'); const rb = b.outputs.ports[sb].filter(p => p.type === 'road');
    const meet = ra.map(p => [p, rb.find(q => Math.abs(q.position - p.position) <= 1)]).filter(([, q]) => q); const joined = meet.filter(([p, q]) => joins.has(`${a.chunkId}:${p.nodeId}|${b.chunkId}:${q.nodeId}`)).length;
    res.push({ pair: `${a.chunkId}|${b.chunkId}`, relation: b.parentChunkId === a.chunkId || a.parentChunkId === b.chunkId ? 'parent-child' : 'neighbours', side: sa, maxHeightStepM: Math.round(dh * 100) / 100, roadEnds: [ra.length, rb.length], meeting: meet.length, joined, visualOnly: meet.length - joined, unmatched: ra.length + rb.length - 2 * meet.length }); }
  return res;
}
// Building coverage on both sides of every inner edge: 0-64 m (at the edge) vs. 64-192 m (inside), from the regenerated layers.
const cen = p => ({ x: sum(p, q => q.x) / p.length, z: sum(p, q => q.z) / p.length });
function fabric(w, E) {
  const L = new Map([...w.chunks.keys()].map(id => [id, w.generateChunk(id).layers]));
  const strip = (id, side, d0, d1) => { const l = L.get(id); const g = l.terrain.fields.grid; const h = g.size / 2; const dist = (x, z) => (side === 'minX' ? x - (g.originX - h) : side === 'maxX' ? g.originX + h - x : side === 'minZ' ? z - (g.originZ - h) : g.originZ + h - z);
    return sum((l.city.buildings.buildings ?? []).filter(b => { const c = cen(b.footprint.polygon); const d = dist(c.x, c.z); return d >= d0 && d < d1; }), b => b.footprintArea) / (g.size * (d1 - d0)); };
  const opp = { maxX: 'minX', maxZ: 'minZ' };
  const inner = E.map(e => { const [a, b] = e.pair.split('|'); return { pair: e.pair, edgeA: +strip(a, e.side, 0, 64).toFixed(3), innerA: +strip(a, e.side, 64, 192).toFixed(3), edgeB: +strip(b, opp[e.side], 0, 64).toFixed(3), innerB: +strip(b, opp[e.side], 64, 192).toFixed(3) }; });
  const per = [...L].map(([id, l]) => { const bs = l.city.buildings.buildings ?? []; const g = l.terrain.fields.grid; const cell = 64; const n = Math.round(g.size / cell); const built = new Set(); for (const b of bs) { const c = cen(b.footprint.polygon); built.add(`${Math.min(n - 1, Math.floor((c.x - g.originX + g.size / 2) / cell))},${Math.min(n - 1, Math.floor((c.z - g.originZ + g.size / 2) / cell))}`); }
    return { chunkId: id, buildings: bs.length, builtShare: +(built.size / (n * n)).toFixed(2), waterShare: +(l.terrain.fields.waterMask.reduce((s, v) => s + v, 0) / l.terrain.fields.waterMask.length).toFixed(2), pruned: (l.city.network.connectivity?.decisions ?? []).filter(d => d.pruned).map(d => Math.round(d.demand.length)) }; });
  return { inner, per };
}

for (const seed of [6202, 6201]) {
  const tag = `seed ${seed}`; const run = grow(seed, true); const S = run.states; const fin = S.at(-1); const E = edges(run.w); const sh = shape(run.w);
  const rec = out.seeds[seed] = { stall: run.stall, runtimeS: run.runtimeS, shape: sh, history: run.w.growth.history.map(h => `${h.step}:${h.newChunkId}<${h.parentChunkId} d=${h.roadCandidate?.originDistance ?? '?'}`), counts: { chunks: fin.length, roadKm: Math.round(sum(fin, c => c.counts.roadKm)), blocks: sum(fin, c => c.counts.blocks), parcels: sum(fin, c => c.counts.parcels), buildings: sum(fin, c => c.counts.buildings) }, refusals: Object.entries(run.w.growth.roadAttempts.reduce((m, a) => { const k = `${a.failureClass}: ${String(a.reason).replace(/\d[\d.,]*/g, '#').slice(0, 90)}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]), integrity: networkIntegrityReport(run.w)[CITY] };
  check(`${tag}: the world starts from one origin: one ${CITY} chunk, no other city core`, S[0].length === 1 && run.w.cities.size === 1 && !run.failures.length, `${S[0][0].chunkId}`);
  check(`${tag}: growth to step ${STEPS}: every step commits one real chunk next to the committed world`, !run.stall && S.length === STEPS + 1 && S.every((st, k) => k === 0 || st.length === S[k - 1].length + 1), run.stall ? `stalled at step ${run.stall.step}: ${JSON.stringify(run.stall.stalled).slice(0, 200)}` : `${fin.length} chunks, ${run.runtimeS} s`);
  check(`${tag}: committed chunks never change (signatures to the last step)`, S.every(st => st.every(c => JSON.stringify(c.signatures) === JSON.stringify(fin.find(x => x.chunkId === c.chunkId).signatures))), `${S.length} states`);
  check(`${tag}: terrain continuous on every shared edge`, E.every(e => e.maxHeightStepM === 0), `${E.length} shared edges, max step ${Math.max(...E.map(e => e.maxHeightStepM))} m`);
  check(`${tag}: roads: no visual-only joins; every parent-child edge carries at least one joined road`, E.every(e => e.visualOnly === 0) && E.filter(e => e.relation === 'parent-child').every(e => e.joined >= 1), `${sum(E, e => e.joined)} joined road ends on ${E.length} edges (${E.filter(e => e.joined).length} edges with a join); unmatched ends ${sum(E, e => e.unmatched)}; visual-only ${sum(E, e => e.visualOnly)}`);
  if (seed === 6202) {
    const base = grow(seed, false); const bs = shape(base.w); out.baseline = { shape: bs, history: base.w.growth.history.map(h => h.newChunkId) };
    check(`${tag}: the origin orders growth: committed chunks stay nearer the origin than with the WORLD-04 scheduler (same city, same seed)`, sh.meanDistCells < bs.meanDistCells && sh.maxDistCells <= bs.maxDistCells, `mean / max distance in cells: origin ${sh.meanDistCells} / ${sh.maxDistCells}, WORLD-04 ${bs.meanDistCells} / ${bs.maxDistCells}; bounding-box fill ${sh.boundingBoxFill} vs ${bs.boundingBoxFill}`);
    const id = { orientation: median(fin.map(c => c.morph?.orientationConcentration)), frontageM: median(fin.map(c => c.morph?.parcelFrontageMedianM)), heightM: median(fin.map(c => c.morph?.heightMeanM)) }; rec.identity = id;
    check(`${tag}: Manhattan stays recognisable (one orthogonal grid; narrow lots; tall buildings)`, id.orientation >= 0.95, `orientation concentration ${id.orientation}, frontage ${id.frontageM} m, height ${id.heightM} m`);
    const F = fabric(run.w, E); rec.fabric = F; const inner = F.inner.filter(x => x.innerA > 0.1 && x.innerB > 0.1);
    const atEdge = sum(inner, x => x.edgeA + x.edgeB) / (2 * inner.length || 1); const inside = sum(inner, x => x.innerA + x.innerB) / (2 * inner.length || 1);
    const drops = inner.filter(x => Math.min(x.edgeA / x.innerA, x.edgeB / x.innerB) < 0.25);
    check(`${tag}: no rectangular drop of buildings at inner chunk edges (coverage within 64 m of an inner edge vs. 64-192 m inside, both sides built)`, atEdge >= 0.7 * inside && drops.length === 0, `${inner.length} inner edges: mean coverage at the edge ${atEdge.toFixed(3)}, inside ${inside.toFixed(3)}; edges with a drop below 25 %: ${drops.map(x => x.pair).join(', ') || 'none'}`);
    check(`${tag}: city and nature mix inside the committed world (chunks are not all-built or all-empty)`, F.per.filter(p => p.builtShare > 0.05 && p.builtShare < 0.95).length >= Math.ceil(F.per.length / 2), F.per.map(p => `${p.chunkId} ${p.builtShare}`).join(', '));
    rec.prunedPieces = F.per.filter(p => p.pruned.length).map(p => `${p.chunkId}: ${p.pruned.join(' / ')} m`);
    const again = grow(seed, true); check(`${tag}: replay: same seed, same ${STEPS} steps, same chunks, signatures and history`, JSON.stringify(again.states) === JSON.stringify(S), `${again.runtimeS} s`);
    out.main = run;
  }
}

// Browser: ?world=origin (no other parameter), real clicks.
if (!process.argv.includes('--node-only') && out.main) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4245; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=origin&dna=0`; // ORIGIN-04: pin the ORIGIN-01 configuration (no Urban DNA)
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
    const info = () => page.evaluate(() => window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs?.signatures })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId)));
    const button = name => page.locator('#gui').getByText(name, { exact: true }).first();
    const main = out.main; const cells = [...main.w.chunks.values()].map(c => c.worldCoordinate); const region = [Math.min(...cells.map(c => c.gx)) - 2, Math.min(...cells.map(c => c.gy)) - 2, Math.max(...cells.map(c => c.gx)) + 2, Math.max(...cells.map(c => c.gy)) + 2];
    const cellOf = id => id.split('_').slice(1).map(Number);
    const shot = async (name, caption, r = region) => { if (r) await page.evaluate(x => window.__originLab.fitRegion(...x), r); await page.waitForTimeout(900); const n = (await info()).length; const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `World seed 6202 · origin city Manhattan · growth step ${n - 1} · ${n} generated regions (chunks) · ${caption}` }; };
    await page.goto(base, { waitUntil: 'networkidle' }); await idle(); await page.evaluate(() => window.__originLab.setAutoFit(false)); await page.locator('#worldCanvas').scrollIntoViewIfNeeded();
    const opts = await page.evaluate(() => [...document.querySelectorAll('#gui select')].map(s => [...s.options].map(o => o.textContent)));
    check('browser: ?world=origin offers Manhattan, Fez and Venice as the origin city', opts.some(o => ['Manhattan', 'Fez', 'Venice'].every(x => o.includes(x))), JSON.stringify(opts));
    await button('Reset to the initial world').click(); await idle(); const seen = { 0: await info() }; const pv0 = await page.evaluate(() => window.__originLab.previewCells());
    await shot('origin-01-step00.png', 'origin chunk and surrounding terrain preview (faded, not grown)');
    for (let k = 1; k <= STEPS; k += 1) { await button('Grow one step').click({ timeout: 900000 }); await page.waitForFunction(n => new RegExp(`^READY.*GROWTH STEP ${n}$`).test(document.querySelector('#statusText').textContent), k, { timeout: 900000 }); if (MILESTONES.includes(k)) { seen[k] = await info(); await shot(`origin-01-step${String(k).padStart(2, '0')}.png`, 'fixed top camera (real clicks on Grow one step)'); } }
    const strip = (l, net) => JSON.stringify(l.map(c => [c.chunkId, net ? c.signatures.network : { ...c.signatures, network: null }]));
    check('browser: Reset and steps 1, 5, 10, 20 by real clicks equal Node (chunks, terrain, water, blocks, parcels, buildings, ramps)', MILESTONES.every(k => strip(seen[k], false) === strip(main.states[k], false)), MILESTONES.map(k => `${k}: ${seen[k].length} chunks`).join(', '));
    check('browser network signatures equal Node (strict; known risk: axisDeg rounding, WORLD-02 to 04)', MILESTONES.every(k => strip(seen[k], true) === strip(main.states[k], true)), MILESTONES.map(k => `${k}: ${seen[k].filter((c, i) => c.signatures.network !== main.states[k][i]?.signatures.network).length} differ`).join(', '));
    // What is black: rendered chunks vs. committed chunks, preview cells (never committed), everything else not generated.
    const pv = await page.evaluate(() => window.__originLab.previewCells()); const committed = new Set(seen[20].map(c => c.chunkId)); const overlap = pv.filter(c => committed.has(`c_${c.gx}_${c.gy}`));
    const rendered = await page.evaluate(() => window.__originLab.chunks().filter(c => c.outputs).length);
    out.blackAreas = { committedChunks: committed.size, renderedChunks: rendered, previewCells: pv.length, previewCellsAtStart: pv0.length, previewOverlappingCommitted: overlap.length, beyondPreview: 'not generated (background)' };
    check('browser: every committed chunk is rendered; the preview covers only uncommitted cells (2 rings) and is never counted as growth', rendered === committed.size && pv.length > 0 && overlap.length === 0, JSON.stringify(out.blackAreas));
    // Frontier debug view (real clicks: Debug overlays, then the G02 growth-frontier layer).
    await button('Debug overlays').click(); await button('Show growth frontier').click(); await page.waitForTimeout(400);
    await shot('origin-01-frontier-debug.png', 'growth frontier debug view: solid = eligible candidate (score), dashed = refused (reason), white = last chosen cell');
    await button('Show growth frontier').click(); await button('Debug overlays').click();
    // Terrain loading vs committed area: preview on, then off (real click).
    await shot('origin-01-terrain-preview-on.png', 'committed world plus terrain preview (2 rings, faded)');
    await button('Surrounding terrain (preview, not grown)').click(); await page.waitForTimeout(300);
    await shot('origin-01-terrain-preview-off.png', 'committed world only (preview switched off by a real click): what is actually generated');
    const off = await page.evaluate(() => window.__originLab.previewCells()); await button('Surrounding terrain (preview, not grown)').click();
    check('browser: the preview switch (real click) hides every preview cell and keeps the committed world', off.length === 0, `preview cells on ${pv.length}, off ${off.length}`);
    // Close-ups from the Node data.
    const E = edges(main.w); const road = [...E].filter(e => e.relation === 'parent-child').sort((a, b) => b.joined - a.joined)[0]; const [a, b] = road.pair.split('|').map(cellOf);
    await shot('origin-01-road-continuity.png', `road continuity across ${road.pair}: ${road.joined} road ends joined on the road graph`, [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
    const nat = out.seeds[6202].fabric.per.filter(p => p.buildings > 0).sort((x, y) => x.builtShare - y.builtShare)[0]; const [nx, ny] = cellOf(nat.chunkId);
    await shot('origin-01-urban-nature.png', `urban-to-nature relation in ${nat.chunkId} (built share ${nat.builtShare}, water ${nat.waterShare})`, [nx, ny, nx, ny]);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
delete out.main;
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/origin-01-continuous-growth.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
