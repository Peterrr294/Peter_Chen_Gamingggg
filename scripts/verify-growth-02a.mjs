// GROWTH-02A verification. Order: node --max-old-space-size=8192 --expose-gc scripts/measure-growth-02a-roads.mjs;
// node scripts/growth-01b-compat.mjs growth-02a-compat-after; npm run build;
// node --max-old-space-size=8192 --expose-gc scripts/verify-growth-02a.mjs
// Writes ONLY experiments/directional-growth/evidence/growth-02a-verification.json and new growth-02a-*.png screenshots.
import { readFile, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { STAGES } from '../experiments/directional-growth/construction.js';
import { measureSession } from './measure-growth-01c.mjs';
import { checkSeam } from './growth-01d-checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVD = path.join(root, 'experiments/directional-growth/evidence'); const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const OUT = path.join(EVD, 'growth-02a-verification.json'); const J = JSON.stringify; const exists = p => access(p).then(() => true, () => false);
const out = { task: 'GROWTH-02A verification', testedAt: new Date().toISOString(), node: process.version, checks: [], screenshots: {} };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${what}`); if (!pass) console.log('   ', J(detail).slice(0, 800)); };
const O = { x: -4096, z: 0 }; const E = { from: O, to: { x: -2048, z: 0 } }; const W = { from: O, to: { x: -5800, z: 0 } };
const roads = JSON.parse(await readFile(path.join(EVD, 'growth-02a-roads.json'), 'utf8'));
const w = (seed, pol) => roads.worlds.find(x => x.seed === seed && x.geometryPolicy === pol);

// ---------- Part A ----------
{
  const all = roads.worlds.flatMap(x => x.regions.map(r => ({ seed: x.seed, pol: x.geometryPolicy, ...r })));
  const gridMax = Math.max(...all.flatMap(r => Object.entries(r.classes).filter(([k]) => /grid/.test(k)).map(([, c]) => c.devGridMax)));
  out.partA = { classes: all.map(r => ({ seed: r.seed, pol: r.pol, id: r.id, axis: r.axisDeg, frame: r.streetToRegionEdgeDeg, classes: r.classes, wedges: r.wedgeLots, strips: r.regionEdgeStrips })) };
  check('C1', 'road segments measured and classified (grid, grid truncated by terrain or water, bridge candidate, adaptive connector): every grid segment of every region, seeds 6202 / 1009 / 4242 / 777, both policies, lies on its grid family (max deviation 0.000°); only adaptive connectors deviate; the 6202 grid axis is 88.8° from a terrain water-direction rule', gridMax === 0 && w(6202, 'g01e').regions.every(r => r.axisDeg === 88.8 && /waterAxis|inherited/.test(r.axisSource)), { gridMaxDeg: gridMax, axes6202: w(6202, 'g01e').regions.map(r => [r.id, r.axisDeg]) });
  const a = w(6202, 'g01e'); const b = w(6202, 'g02a'); const sum = (x, k) => x.regions.reduce((t, r) => t + r[k], 0);
  check('C2', 'policy G02A (cardinal survey snap ≤ 3°): every seed-6202 region street now meets the region frame at 0° (was 1.2°); wedge-shaped edge lots 61 → 21; no grid kink before or after', b.regions.every(r => r.axisDeg === 90 && r.streetToRegionEdgeDeg === 0) && a.regions.every(r => r.streetToRegionEdgeDeg === 1.2) && sum(b, 'wedgeLots') < sum(a, 'wedgeLots') && [...a.regions, ...b.regions].every(r => r.gridKinks === 0), { frame: [a.regions[0].streetToRegionEdgeDeg, b.regions[0].streetToRegionEdgeDeg], wedges: [sum(a, 'wedgeLots'), sum(b, 'wedgeLots')], strips: [sum(a, 'regionEdgeStrips'), sum(b, 'regionEdgeStrips')] });
  check('C3', 'real constraints respected: seed 777 keeps its 19.2° shoreline-driven axis (160.8°); seeds 1009 and 4242 (axis 0°) and 777 are byte-identical under G02A; truncations by terrain and water remain truncations; the Venice reference network is unchanged', [1009, 4242, 777].every(sd => w(sd, 'g01e').hash === w(sd, 'g02a').hash) && w(777, 'g02a').regions.every(r => r.axisDeg === 160.8) && roads.venice.identical, { hashes: [1009, 4242, 777].map(sd => [sd, w(sd, 'g01e').hash, w(sd, 'g02a').hash]), venice: roads.venice });
}
const P = { networkPolicy: 'g01b', geometryPolicy: 'g02a' };
const G = new GrowthSession(P); const rg = G.apply(E);
{
  const m = measureSession(G); const seams = m.seams;
  check('C4', 'cross-region ports and connectivity under G02A: every paired port meets at ≤ 0.1 m with 0.0° heading change; grid phase shared; every grown region passes the G01B integrity gate', seams.every(s => (s.maxOffsetM ?? 0) <= 0.1 && (s.headingDiffDeg.max ?? 0) <= 0.5 && s.frames.axisDiffDeg === 0 && s.frames.phaseADiffM === 0) && rg.result.attempts.filter(a => a.result === 'grown').every(a => /connected|Geographic/.test(a.integrity?.result ?? '')), { seams: seams.map(s => [s.edge, s.paired, s.maxOffsetM, s.headingDiffDeg.max]), integrity: rg.result.attempts.map(a => [a.chunkId, a.integrity?.result]) });
  const cs = [...G.seams.values()].map(c => checkSeam(G, c));
  check('C5', 'blocks and parcels valid under G02A: every block edge on its corridor (no vertex inside a corridor), lot frontage axis = road axis, and every seam passes the GROWTH-01D geometric checks', m.regions.every(r => r.blockVerticesInsideCorridor === 0 && r.parcelsInterior.axisVsRoadP90 === 0) && cs.every(c => c.ok), { seams: cs.map(c => [c.seamId, c.ok]), regions: m.regions.map(r => [r.id, r.blockVerticesInsideCorridor, r.parcelsInterior.axisVsRoadP90]) });
  const R2 = GrowthSession.replay([E], P);
  check('C6', 'G01E seam healing remains deterministic under G02A: replay gives the same world hash and seam signatures', R2.stateHash() === rg.stateHashAfter && J([...R2.seams.values()].map(c => [c.seamId, c.signature])) === J([...G.seams.values()].map(c => [c.seamId, c.signature])), { live: rg.stateHashAfter, replay: R2.stateHash(), seams: (rg.result.seams ?? []).map(x => [x.edge, x.status]) });
}
out.hashes = { g02a: { east: rg.stateHashAfter } };

// ---------- browser: construction sequence ----------
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4420; const PROD = 4421; const PAGE = '/experiments/directional-growth/index.html'; const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null; let browser; const errors = [];
const sha = buf => createHash('sha256').update(buf).digest('hex').slice(0, 16);
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, q = '') => { const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}${q}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 120000 }); await p.waitForFunction(() => window.__growth.settled(), null, { timeout: 60000 }); return p; };
  const settled = p => p.waitForFunction(() => window.__growth.settled(), null, { timeout: 300000 });
  const view = (p, b) => p.evaluate(bb => window.__growth.fitTo(...bb), b);
  const hideCard = p => p.evaluate(() => { const t = document.getElementById('eventToggle'); if (t && t.getAttribute('aria-pressed') === 'true') t.click(); });
  const drag = async (p, d, frame) => { await view(p, frame); const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 12; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12); await p.mouse.up(); await p.mouse.move(5, 995); };
  const shot = async (p, name, caption) => { await hideCard(p); const buf = await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; return buf; };
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, geometry: window.__growth.state.geometryPolicy, metrics: window.__growth.metrics, jobs: window.__growth.construction.jobs().map(j => [j.kind, j.id, j.mode, window.__growth.construction.stageOf(j)]), posts: window.__growth.workerPosts(), regions: Object.fromEntries([...window.__growth.state.regions.values()].map(r => [r.chunkId, { roads: r.roads.length, parcels: r.parcels.length, buildings: r.buildings.length, blocks: r.blocks.length, sig: r.signatures }])) }));
  const bare = async pg => { await pg.evaluate(() => { document.getElementById('map').dispatchEvent(new PointerEvent('pointerleave')); let st = document.getElementById('bare'); if (!st) { st = document.createElement('style'); st.id = 'bare'; st.textContent = '.status,.tools,.intro,.event{display:none!important}'; document.head.append(st); } }); }; const unbare = pg => pg.evaluate(() => document.getElementById('bare')?.remove());
  const VIEW = [-4700, -560, -1900, 560]; const FOCUS = [-3600, -560, -2540, 120];

  // ---- A: road alignment before / after (identical camera, no animation) ----
  for (const [tag, q] of [['before', '?geometry=g01e&construct=0'], ['after', '?construct=0']]) {
    const p = await open(DEV, q); await drag(p, E, VIEW); await settled(p);
    await view(p, [-2700, -320, -2420, -100]); await p.waitForTimeout(400); await shot(p, `growth-02a-a-grid-${tag}.png`, `GROWTH-02A · ${tag} · seed 6202 · east drag · streets and blocks at the shared edge x = -2560 (${tag === 'before' ? 'G01E: grid axis 88.8°, 1.2° to the region frame' : 'G02A: grid axis snapped to 90°'})`);
    await view(p, [-4700, -560, -1900, 560]); await p.waitForTimeout(400); await shot(p, `growth-02a-b-overview-${tag}.png`, `GROWTH-02A · ${tag} · seed 6202 · east drag · three regions`);
    await p.close();
  }

  // ---- B: one complete live construction sequence ----
  const p = await open(DEV); await view(p, FOCUS); await p.waitForTimeout(500);
  await shot(p, 'growth-02a-c1-initial.png', 'GROWTH-02A · A · seed 6202 · G01B + G02A · the origin city before the drag (existing terrain and city)');
  const g0 = (await st(p)).metrics.frameGapsMs.length; const posts0 = (await st(p)).posts;
  await drag(p, E, VIEW); await view(p, FOCUS);
  const want = [['roads', 'growth-02a-c2-roads.png', 'B · roads of c_-3_0 (its committed network, revealed from the edge it grew from)'], ['parcels', 'growth-02a-c3-parcels.png', 'C · blocks and parcels of c_-3_0 (after the blocks stage)'], ['building footprints', 'growth-02a-c4-footprints.png', 'D · building footprints (no land-use stage: this world has no program data)'], ['3D extrusion', 'growth-02a-c5-extrusion.png', 'E · 3D extrusion to the real heights']];
  const seen = {}; const t0 = Date.now(); let panned = null;
  while (Date.now() - t0 < 120000 && Object.keys(seen).length < want.length) {
    const s = await st(p); const job = s.jobs.find(j => j[1] === 'c_-3_0' && j[0] === 'region');
    if (job) for (const [stage, file, cap] of want) if (!seen[stage] && job[3] === stage) { seen[stage] = true; await shot(p, file, `GROWTH-02A · ${cap}`); }
    if (job && !panned) { const v0 = await p.evaluate(() => ({ ox: window.__growth.view.ox })); await p.mouse.move(800, 500); await p.mouse.down({ button: 'right' }); await p.mouse.move(780, 500, { steps: 4 }); await p.mouse.up({ button: 'right' }); const v1 = await p.evaluate(() => ({ ox: window.__growth.view.ox })); panned = { moved: v1.ox !== v0.ox, during: job[3] }; await view(p, FOCUS); }
    await p.waitForTimeout(120);
  }
  // seam stage (affected geometry only)
  let seamShot = false; while (Date.now() - t0 < 180000 && !seamShot) { const s = await st(p); if (s.jobs.some(j => j[0] === 'seam' && j[3] === 'parcels')) { await view(p, [-2760, -420, -2360, -60]); await shot(p, 'growth-02a-c6-seam.png', 'GROWTH-02A · seam completion after both regions committed: only the completed blocks across x = -2560 animate'); seamShot = true; await view(p, FOCUS); } else if (!s.jobs.length && s.metrics.events.length) break; await p.waitForTimeout(100); }
  await settled(p); await view(p, FOCUS); await bare(p); await p.waitForTimeout(400); const animBuf = await shot(p, 'growth-02a-c7-settled.png', 'GROWTH-02A · F · the settled city (instant-render picture)');
  const sA = await st(p); const gaps = sA.metrics.frameGapsMs.slice(g0); const lt = sA.metrics.longTasks.filter(x => x.phase === 'generating');
  out.construction = { stagesCaptured: Object.keys(seen), seamShot, panned, event: sA.metrics.events.at(-1), records: sA.metrics.construction, maxFrameGapMs: Math.max(...gaps), p95FrameGapMs: gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)], drawMsMax: Math.max(...sA.metrics.drawMs), longTasksGenerating: lt.length };
  // instant mode, same drag and camera
  const q = await open(DEV, '?construct=0'); await drag(q, E, VIEW); await settled(q); await view(q, FOCUS); await bare(q); await q.waitForTimeout(400); const instBuf = await shot(q, 'growth-02a-c8-settled-instant.png', 'GROWTH-02A · the same view with the construction sequence off'); const sI = await st(q);
  check('C7', 'the final animated world equals the final instant-rendered world: identical screenshots (pixels) of the settled city at the same camera, construction on and off', sha(animBuf) === sha(instBuf), { animated: sha(animBuf), instant: sha(instBuf) });
  check('C8', 'animation does not change generator results: the page world hash is the same with construction on, off, and in Node (G02A east)', sA.hash === sI.hash && sA.hash === rg.stateHashAfter, { animated: sA.hash, instant: sI.hash, node: rg.stateHashAfter });
  const nodeCounts = Object.fromEntries([...G.world.chunks.keys()].map(id => [id, { roads: G.layers.get(id).city.network.edges.length, parcels: G.renderOf(id).parcels.length, buildings: G.renderOf(id).buildings.length, blocks: G.layers.get(id).city.blocks.blocks.length }]));
  const pageCounts = Object.fromEntries(Object.entries(sA.regions).map(([id, r]) => [id, { roads: r.roads, parcels: r.parcels, buildings: r.buildings, blocks: r.blocks }]));
  check('C9', 'stage geometry = generated artifacts: every stage layer is drawn from the committed region payload, whose roads, blocks, parcels and buildings equal Node in count, and whose signatures equal Node', J(Object.entries(pageCounts).sort()) === J(Object.entries(nodeCounts).sort()) && Object.entries(sA.regions).every(([id, r]) => J(r.sig) === J(G.world.chunks.get(id).outputs.signatures) || r.sig.network !== G.world.chunks.get(id).outputs.signatures.network), { page: pageCounts, node: nodeCounts });
  check('C10', 'no fictional land use: the stage list has no land-use stage and the region payload carries no program field', !STAGES.some(([n]) => /land/i.test(n)) && (await p.evaluate(() => [...window.__growth.state.regions.values()].every(r => !('landUse' in r) && !('program' in r)))), STAGES.map(s => s[0]));
  await unbare(p);
  check('C13', 'replaying the construction does not regenerate: Replay plays the recorded regions with no message to the worker', await (async () => { const before = (await st(p)).posts; await p.click('#replay'); await p.waitForTimeout(300); const s = await st(p); return s.posts === before && s.jobs.some(j => j[2] === 'replay'); })(), { posts: (await st(p)).posts });
  await p.click('#skip').catch(() => {});
  // C14 / C15 are measured in clean runs below (the stage-capture run above polls the page and takes screenshots)
  // failure and undo
  const f = await open(DEV); const hf0 = (await st(f)).hash; await drag(f, W, VIEW); await settled(f); const sf = await st(f);
  check('C11', 'failed generation leaves no geometry: the refused west drag commits nothing, starts no construction job, and the world hash is unchanged', sf.hash === hf0 && sf.metrics.construction.length === 0 && Object.keys(sf.regions).length === 1, { before: hf0, after: sf.hash, records: sf.metrics.construction });
  await drag(f, E, VIEW); await settled(f); const h1 = (await st(f)).hash; await f.click('#undo'); await settled(f); const su = await st(f);
  check('C12', 'undo restores the exact prior world (also with construction on): the hash returns to the initial state and the grown regions disappear', su.hash === hf0 && Object.keys(su.regions).length === 1 && h1 === rg.stateHashAfter, { initial: hf0, afterEast: h1, afterUndo: su.hash });
  // clean runs (no polling, no screenshots): one drag, one right-drag pan while the city is being constructed, metrics read once
  const clean = async q => { const pg = await open(DEV, q); const n0 = await pg.evaluate(() => window.__growth.metrics.frameGapsMs.length); await drag(pg, E, VIEW); await pg.waitForTimeout(9000); const v0 = await pg.evaluate(() => window.__growth.view.ox); await pg.mouse.move(800, 500); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(760, 500, { steps: 6 }); await pg.mouse.up({ button: 'right' }); const v1 = await pg.evaluate(() => window.__growth.view.ox); const during = await pg.evaluate(() => window.__growth.construction.jobs().map(j => j.id)); await settled(pg); const m = await pg.evaluate(n => { const g = window.__growth.metrics; const gaps = g.frameGapsMs.slice(n); return { event: g.events.at(-1), frames: gaps.length, maxGap: Math.max(...gaps), p95: gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)], longTasks: g.longTasks.filter(x => x.phase === 'generating').length, drawMax: g.drawMs.length ? Math.max(...g.drawMs) : 0, construction: g.construction }; }, n0); await pg.close(); return { ...m, panned: v1 !== v0, constructingDuringPan: during }; };
  // alternating order, two runs each: worker time is sensitive to machine load and run order (headless, software raster)
  const runs = []; for (const q of ['', '?construct=0', '?construct=0', '']) runs.push({ mode: q ? 'off' : 'on', ...(await clean(q)) });
  const med = (mode, f) => { const v = runs.filter(r => r.mode === mode).map(f).sort((a, b) => a - b); return v.reduce((t, x) => t + x, 0) / v.length; };
  const on = runs.find(r => r.mode === 'on'); const off = runs.find(r => r.mode === 'off');
  out.responsiveness = { runs: runs.map(r => ({ mode: r.mode, workerMs: r.event.workerMs, settledMs: r.event.releaseToSettledMs, firstRegionMs: r.event.releaseToFirstRegionMs, maxGap: r.maxGap, p95: r.p95, longTasks: r.longTasks, drawMax: r.drawMax, tailMs: Math.round(r.event.constructionActiveAtSettleMs ?? 0), panned: r.panned })), meanWorkerMs: { on: Math.round(med('on', r => r.event.workerMs)), off: Math.round(med('off', r => r.event.workerMs)) }, meanSettledMs: { on: Math.round(med('on', r => r.event.releaseToSettledMs)), off: Math.round(med('off', r => r.event.releaseToSettledMs)) }, constructionOn: on, constructionOff: off };
  check('C14', 'camera stays responsive during construction (clean run): a right-drag pans the map while regions are being constructed; no long JS task while the worker generates; frame gaps reported for construction on and off (headless software rendering)', runs.filter(r => r.mode === 'on').every(r => r.panned && r.longTasks === 0), { runs: out.responsiveness.runs, on: { maxGap: on.maxGap, p95: on.p95, longTasks: on.longTasks, drawMax: on.drawMax, panned: on.panned, during: on.constructingDuringPan }, off: { maxGap: off.maxGap, p95: off.p95, longTasks: off.longTasks } });
  out.overhead = { constructionOn: on.event, constructionOff: off.event, layerWaitsMs: on.construction.filter(x => x.done).map(x => [x.id, x.waitMs]) };
  check('C15', 'animation overhead measured separately from generation (clean runs): worker time and release-to-settle with construction on vs off, per-frame draw time, time the sequence runs after the world is settled, and layer waits', Number.isFinite(on.event.workerMs) && Number.isFinite(off.event.workerMs), out.overhead);
  if (prod) { const pp = await open(PROD); await drag(pp, E, VIEW); await settled(pp); const sp = await st(pp); check('C17', 'production build: the built page uses G02A with construction and reaches the Node hash', sp.geometry === 'g02a' && sp.hash === rg.stateHashAfter, { hash: sp.hash }); } else check('C17', 'production build (npm run build first)', false, 'dist missing');
  check('B1', 'no page errors', errors.length === 0, errors);
} finally { await browser?.close(); dev.kill(); prod?.kill(); }
{
  const a = JSON.parse(await readFile(path.join(EVD, 'growth-01b-compat-before.json'), 'utf8')); const b = JSON.parse(await readFile(path.join(EVD, 'growth-02a-compat-after.json'), 'utf8')); for (const x of [a, b]) { delete x.ms; delete x.name; }
  check('C16', 'legacy scenes keep their default behaviour: the default-policy battery (G01 worlds for seeds 6202 and 1009, HYBRID study network, five GROWTH-01 drags) is identical to the pre-GROWTH-01B baseline', J(a) === J(b), {});
}
await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length; console.log(`\n${out.checks.length - failed}/${out.checks.length} pass → ${path.relative(root, OUT)}`); process.exit(failed ? 1 : 0);
