// A City of Cities — ORIGIN-04 performance pass: generation time and the staged Grow playback.
// Usage: node --max-old-space-size=8192 scripts/verify-origin-04-perf.mjs [--node-only]   (do not edit sources while it runs)
// World = ?world=origin&worldSeed=6202: Manhattan origin, collection Manhattan + Fez (ORIGIN-04 configuration).
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
const { TerritoryModel } = await mod('experiments/city-of-cities/TerritoryModel.js');
const { revealOrder } = await mod('experiments/city-of-cities/GrowthReplay.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SEED = 6202; const STEPS = 5;
const out = { task: 'ORIGIN-04 performance pass', testedAt: new Date().toISOString(), node: process.version, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const median = l => { const s = [...l].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const sig = w => [...w.chunks.values()].map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs.signatures, dna: c.outputs.localDNA ? { d: c.outputs.localDNA.dominantPrototype, w: c.outputs.localDNA.weights, o: c.outputs.localDNA.outcome } : null })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));

// ---------- Node: same results as before the parcel optimisation; timing per part ----------
const before = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/evidence/origin-04-perf-baseline-6202.json'), 'utf8'));
const tInit = performance.now(); const w = new WorldContext({ worldSeed: SEED, terrainSource: 'continuous', originGrowth: true, urbanDNA: ['fez', 'manhattan'] }); w.initialise(['manhattanGrid']); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
const initMs = Math.round(performance.now() - tInit);
const g = new WorldGrowthController(w, { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true, cities: ['manhattanGrid'] });
const territory = new TerritoryModel(w); territory.refresh?.(g); const initial = sig(w); const steps = []; let firstLayers = null; let firstChunk = null;
for (let i = 1; i <= STEPS; i += 1) {
  const t0 = performance.now(); const r = g.step(); const t1 = performance.now(); if (r.stalled) { out.stall = { step: i, reason: w.growth.stalled.reason }; break; }
  const t2 = performance.now(); territory.applyEvent(r.event); territory.refresh(g); const refreshMs = Math.round(performance.now() - t2);
  if (i === 1) { firstLayers = r.layers; firstChunk = r.chunk; }
  steps.push({ step: i, chunkId: r.chunk.chunkId, stepMs: Math.round(t1 - t0), evaluateMs: r.event.ms.evaluate, generateMs: r.event.ms.generate, refreshMs, urbanMs: r.chunk.outputs.ms.urban, terrainMs: r.chunk.outputs.ms.terrain });
}
const after = { initial, final: sig(w), history: w.growth.history.map(h => h.newChunkId), attempts: w.growth.roadAttempts.length };
out.node = { initMs, steps, medians: { stepMs: median(steps.map(s => s.stepMs)), evaluateMs: median(steps.map(s => s.evaluateMs)), generateMs: median(steps.map(s => s.generateMs)), refreshMs: median(steps.map(s => s.refreshMs)), stepPlusRefreshMs: median(steps.map(s => s.stepMs + s.refreshMs)), urbanMs: median(steps.map(s => s.urbanMs)) }, before: { initMs: before.initMs, stepMs: median(before.steps.map(s => s.stepMs)), stepPlusRefreshMs: median(before.steps.map(s => s.stepMs + s.refreshMs)), sum: before.steps.reduce((t, s) => t + s.stepMs, 0) } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
check(`same world as before the parcel optimisation (seed ${SEED}, initial region + ${STEPS} steps): growth order, Local DNA, failed attempts, terrain / road / block / parcel / building / ramp signatures`, eq(after.initial, before.initial) && eq(after.final, before.final) && eq(after.history, before.history) && after.attempts === before.attempts, `history ${after.history.join(' ')}; failed attempts ${after.attempts} (before ${before.attempts})`);
check('timing recorded per part (Node): candidate evaluation, region generation, region refresh (territory), step total', steps.length === STEPS, `medians: step ${out.node.medians.stepMs} ms (before ${out.node.before.stepMs}), +refresh ${out.node.medians.stepPlusRefreshMs} ms (before ${out.node.before.stepPlusRefreshMs}), generate ${out.node.medians.generateMs}, of which urban layer ${out.node.medians.urbanMs}, evaluate ${out.node.medians.evaluateMs}, refresh ${out.node.medians.refreshMs}; initial region ${initMs} ms (before ${before.initMs})`);
// Building playback order: nearest to the parent road entries first (render order only).
{ const anchors = (firstChunk.generationParameters.growthContext?.entryPorts ?? []).map(e => e.point); const order = revealOrder(firstLayers.city.buildings.buildings, anchors);
  const d = b => { const p = b.footprint.polygon; const c = { x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length }; return Math.min(...anchors.map(a => Math.hypot(a.x - c.x, a.z - c.z))); };
  const k = Math.max(1, Math.floor(order.length / 5)); const head = order.slice(0, k).reduce((s, b) => s + d(b), 0) / k; const tail = order.slice(-k).reduce((s, b) => s + d(b), 0) / k;
  check('building playback starts at the parent road entries (first fifth nearer than the last fifth; same buildings, order only)', anchors.length > 0 && head < tail && order.length === firstLayers.city.buildings.buildings.length, `${firstChunk.chunkId}: ${anchors.length} entries, ${order.length} buildings, mean distance first fifth ${head.toFixed(0)} m, last fifth ${tail.toFixed(0)} m`); }

// ---------- Browser: real clicks ----------
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4247; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=origin&worldSeed=${SEED}`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const errors = [];
    const open = async (url) => { const page = await (await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 })).newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForFunction(() => /^READY|^STALLED/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 }); await page.evaluate(() => window.__originLab.setAutoFit(false)); await page.locator('#worldCanvas').scrollIntoViewIfNeeded(); return page; };
    const idle = p => p.waitForFunction(() => /^READY|^STALLED/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 });
    const button = (p, name) => p.locator('#gui').getByText(name, { exact: true }).first();
    const cellOf = id => id.split('_').slice(1).map(Number);
    const [cx, cy] = cellOf(steps[0].chunkId); const [px, py] = cellOf(w.growth.history[0].parentChunkId); const region = [Math.min(cx, px), Math.min(cy, py), Math.max(cx, px), Math.max(cy, py)];
    // Trace: every status text change with the reveal state of the new region and its parent (page-side observer).
    const trace = p => p.evaluate(([child, parent]) => { window.__trace = []; const el = document.querySelector('#statusText'); const rec = () => { const s = window.__originLab.revealState(); window.__trace.push({ t: performance.now(), text: el.textContent, child: s[child] ?? null, parent: s[parent] ?? null }); }; window.__obs?.disconnect(); window.__obs = new MutationObserver(rec); window.__obs.observe(el, { childList: true, characterData: true, subtree: true }); }, [steps[0].chunkId, w.growth.history[0].parentChunkId]);
    const shot = async (p, name, caption) => { const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };

    // A. One Grow with the five stages (playback slowed x6 for capture only: &stageScale=6), fixed camera on parent + new region.
    const page = await open(`${base}&stageScale=6`);
    await button(page, 'Reset to the initial world').click(); await idle(page); await page.evaluate(r => window.__originLab.fitRegion(...r), region); await page.waitForTimeout(600); await trace(page);
    await button(page, 'Grow one step').click();
    await page.waitForFunction(() => /ROAD EXTENSION/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 }); await page.waitForTimeout(250);
    await shot(page, 'origin-04-perf-stage-roads.png', `Seed ${SEED}, Manhattan origin, collection Manhattan + Fez, growth step 1 (${steps[0].chunkId} from ${w.growth.history[0].parentChunkId}), ROAD EXTENSION stage: new roads on the new terrain, no new buildings yet; parent city fully visible (real click, playback x6)`);
    await page.waitForFunction(() => /BUILDINGS/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 }); await page.waitForTimeout(1100);
    await shot(page, 'origin-04-perf-stage-buildings.png', `Same step, BUILDINGS stage part-way: buildings appear in batches from the parent road entries`);
    await page.waitForFunction(() => /^READY.*GROWTH STEP 1$/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 });
    const t = await page.evaluate(() => window.__trace);
    const labels = []; for (const e of t) { const m = e.text.match(/GROWTH STEP 1 · (.+)$/); if (m && labels.at(-1) !== m[1]) labels.push(m[1]); }
    const during = t.filter(e => / · /.test(e.text) && e.child);
    const parentAlways = during.every(e => e.parent && e.parent.buildings && e.parent.roads && e.parent.stage === null);
    const roadStage = during.find(e => /ROAD EXTENSION/.test(e.text)); const terrainStage = during.find(e => /TERRAIN/.test(e.text));
    const end = t.at(-1);
    out.trace = { labels, terrain: terrainStage?.child, roads: roadStage?.child, end: end?.child };
    check('A. one real Grow shows the new region in five stages: terrain & water -> roads -> blocks -> parcels -> buildings; the parent city stays visible during playback', labels.join(' > ') === 'TERRAIN & WATER > ROAD EXTENSION > BLOCKS > PARCELS > BUILDINGS' && terrainStage && !terrainStage.child.roads && !terrainStage.child.buildings && roadStage && roadStage.child.roads && !roadStage.child.buildings && parentAlways && end.child.stage === null && end.child.buildings && end.child.drawn === end.child.total, `${labels.join(' > ')}; terrain stage roads ${terrainStage?.child.roads}, buildings ${terrainStage?.child.buildings}; road stage buildings ${roadStage?.child.buildings}; parent visible throughout ${parentAlways}; end ${end?.child.drawn} of ${end?.child.total} building vertices drawn`);
    const timing = await page.evaluate(() => window.__originLab.growthTiming().at(-1)); out.browserTimingStep1 = timing;
    await page.close();

    // B. Normal speed: continuous Grow, Pause during a batch, animation switch off, Reset.
    const p2 = await open(base);
    await button(p2, 'Reset to the initial world').click(); await idle(p2);
    await button(p2, 'Auto grow (up to 30 steps)').click();
    await p2.waitForFunction(() => /GROWTH STEP 2 · BUILDINGS/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 });
    await p2.evaluate(n => document.querySelector('#gui').addEventListener('click', () => { window.__pauseAt = window.__originLab.chunks().length - n; }, { capture: true, once: true }), 1);
    await button(p2, 'Pause (after the current step)').click(); await idle(p2);
    const pausedAt = await p2.evaluate(() => window.__originLab.chunks().length - 1); const clickAt = await p2.evaluate(() => window.__pauseAt);
    const rsP = await p2.evaluate(() => window.__originLab.revealState());
    check('B. continuous Grow, then Pause during a building batch: growth stops after the current step and every region is fully shown (no half-revealed region left)', pausedAt <= clickAt + 1 && Object.values(rsP).every(s => s.stage === null && s.buildings && (s.drawn === s.total || s.drawn === Infinity)), `pause click after step ${clickAt}; stopped at step ${pausedAt}`);
    const timings = await p2.evaluate(() => window.__originLab.growthTiming()); out.browserTiming = timings;
    await button(p2, 'Animate growth stages').click(); await p2.waitForTimeout(200); await p2.evaluate(() => { window.__trace = []; const el = document.querySelector('#statusText'); window.__obs?.disconnect(); window.__obs = new MutationObserver(() => window.__trace.push(el.textContent)); window.__obs.observe(el, { childList: true, characterData: true, subtree: true }); });
    const nBefore = await p2.evaluate(() => window.__originLab.chunks().length);
    await button(p2, 'Grow one step').click(); await p2.waitForFunction(n => window.__originLab.chunks().length === n + 1 && /^READY/.test(document.querySelector('#statusText').textContent), nBefore, { timeout: 900000 });
    const offTrace = await p2.evaluate(() => window.__trace); const newest = await p2.evaluate(() => { const c = window.__originLab.chunks().sort((a, b) => b.growthStep - a.growthStep)[0]; return { id: c.chunkId, s: window.__originLab.revealState()[c.chunkId] }; });
    check('B. Animate growth stages switched off (real click): no stage playback; the new region is fully shown as soon as it is generated', !offTrace.some(x => / · (TERRAIN|ROAD|BLOCKS|PARCELS|BUILDINGS)/.test(x)) && newest.s.stage === null && newest.s.buildings, `${newest.id}: stage ${newest.s.stage}, buildings visible ${newest.s.buildings}; status texts ${offTrace.length}`);
    out.browserTimingNoAnimation = await p2.evaluate(() => window.__originLab.growthTiming().at(-1));
    const sigs = await p2.evaluate(() => window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, step: c.growthStep, signatures: c.outputs.signatures })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId)));
    const node = after.final.slice(0, sigs.length); const strip = l => JSON.stringify(l.map(c => [c.chunkId, { ...c.signatures, network: null }]));
    check('B. the browser regions (with and without animation) equal Node (terrain, blocks, parcels, buildings, ramps; network signature: known axisDeg rounding)', sigs.length <= after.final.length && strip(sigs) === strip(node), `${sigs.length} regions compared`);
    await button(p2, 'Reset to the initial world').click(); await idle(p2);
    const nReset = await p2.evaluate(() => window.__originLab.chunks().length);
    check('B. Reset returns to the origin region', nReset === 1, `${nReset} region(s)`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
    await p2.close();
  } finally { await browser?.close(); server.kill(); }
}
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/origin-04-perf.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
