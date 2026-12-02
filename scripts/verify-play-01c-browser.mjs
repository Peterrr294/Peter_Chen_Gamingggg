// PLAY-01C browser verification and evidence capture. Requires the dev server:
//   node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4470 --strictPort
// Writes experiments/play-01c/evidence/browser-verification.json and screenshots under
// docs/assets/screenshots/procedural-mini-world/play-01c-*.png plus one recording HTML.
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';

const BASE = process.env.PLAY01C_BASE ?? 'http://127.0.0.1:4470';
const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'PLAY-01C growth frontier and discovery visualization', testedAt: new Date().toISOString(), base: BASE, renderer: null, checks: [], hashes: {}, performance: {}, captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const G = { b: '__playB', c: '__playC' };
async function open(page, query) {
  const p = await context.newPage(); const g = G[page];
  p.on('pageerror', e => out.errors.push(`${page}: ${e.message}`)); p.on('console', e => { if (e.type() === 'error') out.errors.push(`${page}: ${e.text()}`); });
  await p.goto(`${BASE}/experiments/play-01${page}/index.html${query}`);
  await p.waitForFunction(g => window[g]?.state.ready && window[g].settled(), g, { timeout: 180000 }); return p;
}
const settled = (p, g = '__playC') => p.waitForFunction(g => window[g].settled(), g, { timeout: 180000 });
const hash = (p, g = '__playC') => p.evaluate(g => window[g].state.hash, g);
const screen = (p, q, g = '__playC') => p.evaluate(([q, g]) => window[g].toScreen(q), [q, g]);
const VIEW = { s: 0.38273195876288657, ox: -5860.712121212121, oz: -765 }; // PLAY-01B default fit for seed 6202 at 1440 × 1000
// pointerleave on the canvas is handled by both pages: hover cleared, frame marked dirty (no pointer feedback drawn).
const idle = async p => { await p.mouse.move(2, 996); await p.evaluate(() => document.getElementById('map').dispatchEvent(new PointerEvent('pointerleave'))); await p.waitForTimeout(150); };
async function setView(p, v, g = '__playC') { await p.evaluate(([v, g]) => { Object.assign(window[g].view, v); }, [v, g]); await idle(p); }
async function shot(p, name, meta) { const path = `${SHOTS}/${name}`; await p.screenshot({ path }); out.captures.push({ file: name, ...meta }); }
const geometry = (p, g) => p.evaluate(g => JSON.stringify(window[g].scene.geometrySignatures), g);

try {
  // ---------- 1. Before (PLAY-01B) at the reference camera ----------
  const b = await open('b', '?seed=6202');
  out.hashes.b_initial = await hash(b, '__playB'); const bGeometry = await geometry(b, '__playB');
  await setView(b, VIEW, '__playB'); await shot(b, 'play-01c-a-before.png', { state: 'A · PLAY-01B before', seed: 6202, dna: 'manhattanGrid + discovered veniceWaterNetwork', view: VIEW });

  // ---------- 2. After: identical world and camera ----------
  const c = await open('c', '?seed=6202');
  out.renderer = await c.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl'); const x = gl?.getExtension('WEBGL_debug_renderer_info'); return { webgl: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : null, headless: true, note: 'Canvas 2D on headless Chrome; WebGL renderer string identifies the GPU backend available to the page.' }; });
  out.hashes.c_initial = await hash(c);
  check('hash-initial', 'PLAY-01C initial world hash and per-chunk geometry signatures equal PLAY-01B', out.hashes.c_initial === out.hashes.b_initial && await geometry(c, '__playC') === bGeometry, { b: out.hashes.b_initial, c: out.hashes.c_initial });
  await setView(c, VIEW); await shot(c, 'play-01c-b-after.png', { state: 'B · unexplored treatment (fog B)', seed: 6202, fog: 'b', view: VIEW });
  const ca = await open('c', '?seed=6202&fog=a');
  check('hash-fog-variant', 'fog variant A and B produce the same world hash', await hash(ca) === out.hashes.c_initial);
  await setView(ca, VIEW); await shot(ca, 'play-01c-fog-a-compare.png', { state: 'internal alternative A · soft atmospheric fog', seed: 6202, fog: 'a', view: VIEW });
  await ca.close();

  // ---------- 3. Classification: data vs presentation, water, vacant lots, cell seams ----------
  const cls = await c.evaluate(async () => {
    const s = __playC.scene; const m = s.discovery; const band = m.band; const res = { band, water: 0, waterAvailable: 0, waterVisible: 0, waterHidden: 0, waterHiddenOutsideBand: 0, waterVeiledOutsideBand: 0 };
    for (const r of s.regions) {
      const cv = new OffscreenCanvas(r.n, r.n); const x = cv.getContext('2d'); x.drawImage(r.terrain, 0, 0); const d = x.getImageData(0, 0, r.n, r.n).data;
      for (let i = 0; i < r.n * r.n; i += 7) { if (d[i * 4] !== 159 || d[i * 4 + 1] !== 195 || d[i * 4 + 2] !== 214) continue;
        const wx = r.grid.originX - 512 + (i % r.n) * 2 + 1; const wz = r.grid.originZ - 512 + Math.floor(i / r.n) * 2 + 1; res.water++;
        if (m.availableAt(wx, wz)) res.waterAvailable++; const a = m.presentationAt(wx, wz); const depth = m.insideAt(wx, wz);
        if (a < 1) res.waterVisible++; else { res.waterHidden++; if (depth > band.hidden) res.waterHiddenOutsideBand++; }
        if (a > 0 && depth > band.veiled) res.waterVeiledOutsideBand++; }
    }
    const vac = s.candidates.filter(c => c.floors === 0);
    res.vacant = vac.length; res.vacantAvailable = vac.filter(c => m.availableAt(c.position.x, c.position.z)).length; res.vacantVisible = vac.filter(c => m.presentationAt(c.position.x, c.position.z) < 1).length;
    res.vacantFullyVisible = vac.filter(c => m.presentationAt(c.position.x, c.position.z) === 0).length;
    res.vacantHiddenOutsideBand = vac.filter(c => m.presentationAt(c.position.x, c.position.z) === 1 && m.insideAt(c.position.x, c.position.z) > band.hidden).length;
    res.vacantHiddenDepths = vac.filter(c => m.presentationAt(c.position.x, c.position.z) === 1).map(c => +m.insideAt(c.position.x, c.position.z).toFixed(1));
    // internal shared edge between the two regions (z = 512): no fog seam inside the data union
    res.seam = []; for (let x = -4400; x <= -3800; x += 50) res.seam.push(m.presentationAt(x, 512));
    res.outsideSamples = [[-5000, 0], [-3000, 0], [-4096, -900], [-4096, 2000]].map(([x, z]) => ({ x, z, available: m.availableAt(x, z), alpha: m.presentationAt(x, z) }));
    return res;
  });
  check('water-class', 'every sampled water pixel is available data (never unexplored); presentation hides water only inside the documented edge band', cls.water > 0 && cls.waterAvailable === cls.water && cls.waterHiddenOutsideBand === 0 && cls.waterVeiledOutsideBand === 0, cls);
  check('vacant-class', 'every vacant legal lot is available data (not unexplored); any lot hidden by presentation lies inside the documented edge band', cls.vacantAvailable === cls.vacant && cls.vacantHiddenOutsideBand === 0, { vacant: cls.vacant, visible: cls.vacantVisible, fullyVisible: cls.vacantFullyVisible, hiddenDepthsM: cls.vacantHiddenDepths, band: cls.band });
  check('no-seam', 'the internal computational boundary between committed regions has no presentation seam; outside data is opaque', cls.seam.every(a => a === 0) && cls.outsideSamples.every(o => !o.available && o.alpha === 1), { seam: cls.seam, outside: cls.outsideSamples });
  out.classification = cls;

  // cell boundaries: normal vs debug, sampled on the shared edge pixel row
  const edgePixels = async (p) => p.evaluate(() => { const g = __playC; const cv = document.getElementById('map'); const x = cv.getContext('2d'); const pts = []; for (let wx = -4450; wx <= -3750; wx += 25) { const q = g.toScreen({ x: wx, z: 512 }); const r = cv.getBoundingClientRect(); const d = x.getImageData(Math.round(q.x - r.left), Math.round(q.y - r.top) - 2, 1, 5).data; let min = 765; for (let k = 0; k < 5; k++) min = Math.min(min, d[k * 4] + d[k * 4 + 1] + d[k * 4 + 2]); pts.push(min); } return pts; });
  await setView(c, { s: 1.2, ox: -4100 - 720 / 1.2, oz: 512 - 445 / 1.2 });
  const normalEdge = await edgePixels(c);
  const cd = await open('c', '?seed=6202&debug=cells'); await setView(cd, { s: 1.2, ox: -4100 - 720 / 1.2, oz: 512 - 445 / 1.2 });
  const debugEdge = await edgePixels(cd);
  await setView(cd, VIEW); await shot(cd, 'play-01c-debug-cells.png', { state: 'debug · data boundaries (solid), frontier cells (dashed), fog at 55 %', seed: 6202, query: 'debug=cells', view: VIEW }); await cd.close();
  const darker = debugEdge.filter((v, i) => v < normalEdge[i] - 30).length;
  check('cells-hidden', 'technical cell boundaries are absent in normal play and drawn in debug mode', darker >= debugEdge.length * .5, { normalEdge, debugEdge, darker });

  // ---------- 4. Hover feedback (C) ----------
  const lot = await c.evaluate(() => { const s = __playC.scene; const fl = s.frontierView.lots; const m = s.discovery; return fl.filter(l => m.presentationAt(l.position.x, l.position.z) === 0 && s.frontierView.touchTarget(l.position)?.id === l.id).sort((a, b) => a.position.z - b.position.z)[0]; });
  await c.evaluate(p => __playC.focus(p, 520), lot.position);
  const msgs0 = await c.evaluate(() => __playC.messages()); const h0 = await hash(c);
  // hover sweep for latency and frame measurements
  await c.evaluate(() => { __playC.metrics.feedbackMs.length = 0; __playC.metrics.hoverFrameMs.length = 0; __playC.metrics.drawMs.length = 0; __playC.metrics.longTasks.length = 0; });
  const lq = await screen(c, lot.position);
  for (let i = 0; i < 90; i++) { await c.mouse.move(lq.x - 220 + i * 5, lq.y + 60 * Math.sin(i / 9)); await c.waitForTimeout(8); }
  const hoverPerf = await c.evaluate(() => ({ feedbackMs: __playC.metrics.feedbackMs.slice(), hoverFrameMs: __playC.metrics.hoverFrameMs.slice(), drawMs: __playC.metrics.drawMs.slice(), longTasks: __playC.metrics.longTasks.slice() }));
  out.performance.hover = { pointerToFeedbackMs: stats(hoverPerf.feedbackMs), frameIntervalMs: stats(hoverPerf.hoverFrameMs), drawMs: stats(hoverPerf.drawMs), longTasks: hoverPerf.longTasks };
  await c.mouse.move(lq.x, lq.y); await c.waitForTimeout(150);
  const hov = await c.evaluate(id => ({ state: __playC.hoverState, hint: document.getElementById('hint').textContent, built: __playC.scene.buildings.has(id) }), lot.id);
  check('hover-lot', 'hovering a vacant frontier lot shows a touch target and influence area without committing or messaging', hov.state === 'lot' && !hov.built && await hash(c) === h0 && await c.evaluate(() => __playC.messages()) === msgs0, hov);
  await shot(c, 'play-01c-c-hover-frontier.png', { state: 'C · hover at an eligible urban frontier lot (120 m solver radius)', seed: 6202, lot: lot.id });
  // hover over the unexplored edge at an eligible frontier cell (east of the origin)
  await setView(c, VIEW); const fogPoint = { x: -3420, z: -120 }; const fq = await screen(c, fogPoint); await c.mouse.move(fq.x, fq.y); await c.waitForTimeout(150);
  const fogHover = await c.evaluate(() => __playC.hoverState);
  check('hover-survey', 'hovering eligible unexplored space offers a survey, not a building', fogHover === 'fog-eligible', { fogHover });
  await shot(c, 'play-01c-c2-hover-survey.png', { state: 'C2 · hover over unexplored space beside revealed terrain (eligible cell -3,0)', seed: 6202, point: fogPoint, view: VIEW });

  // ---------- 5. Failure: water inside data, and unreachable fog ----------
  const water = await c.evaluate(() => { const s = __playC.scene; for (const r of s.regions) { const cv = new OffscreenCanvas(r.n, r.n); const x = cv.getContext('2d'); x.drawImage(r.terrain, 0, 0); const d = x.getImageData(0, 0, r.n, r.n).data; for (let i = 0; i < r.n * r.n; i += 3) if (d[i * 4] === 159 && d[i * 4 + 1] === 195) { const p = { x: r.grid.originX - 512 + (i % r.n) * 2 + 1, z: r.grid.originZ - 512 + Math.floor(i / r.n) * 2 + 1 }; if (s.discovery.presentationAt(p.x, p.z) === 0 && !s.frontierView.touchTarget(p)) return p; } } return null; });
  await c.evaluate(p => __playC.focus(p, 600), water); const wq = await screen(c, water); const hw = await hash(c); const maskId = await c.evaluate(() => __playC.scene.discovery.id);
  await c.mouse.click(wq.x, wq.y); await settled(c);
  const failShown = await c.evaluate(() => ({ failures: __playC.failures.map(f => f.text), inflight: __playC.inflight, recent: __playC.recent.size, rejected: __playC.metrics.rejected.at(-1)?.reason }));
  await shot(c, 'play-01c-failure-water.png', { state: 'failure · click on water with no eligible lot in reach', seed: 6202, point: water });
  await c.waitForTimeout(2600);
  const failGone = await c.evaluate(() => __playC.failures.length);
  check('failure', 'a refused growth shows a brief reason, then clears; world, mask and highlights are unchanged', failShown.failures.length === 1 && !failShown.inflight && failShown.recent === 0 && failGone === 0 && await hash(c) === hw && await c.evaluate(id => __playC.scene.discovery.id === id, maskId), { failShown, failGone });

  // ---------- 6. Local growth: touch, then a sustained pull (continuous, no scene reset) ----------
  // Touch frontier lots in order until the worker accepts one; refused lots must leave the frontier tint unchanged-world.
  const order = await c.evaluate(() => { const s = __playC.scene; return s.frontierView.lots.filter(l => s.discovery.presentationAt(l.position.x, l.position.z) === 0 && s.frontierView.touchTarget(l.position)?.id === l.id).sort((a, b) => a.position.z - b.position.z).map(l => ({ id: l.id, position: l.position })); });
  // Order from the Node evidence (scripts/measure-play-01c-frontier.mjs): two known refusals first, then accepted lots.
  const outcomes = JSON.parse(await readFile('experiments/play-01c/evidence/frontier-infill-outcomes.json', 'utf8')); const ok = new Set(outcomes.rows.filter(r => r.accepted).map(r => r.id));
  const tries = [...order.filter(l => !ok.has(l.id)).slice(0, 2), ...order.filter(l => ok.has(l.id))];
  const beforeTouch = await hash(c); let tgt = null; const refusedTried = [];
  for (const lot of tries.slice(0, 8)) {
    await c.evaluate(p => __playC.focus(p, 420), lot.position); await idle(c); const q = await screen(c, lot.position);
    const n = await c.evaluate(() => __playC.metrics.rejected.length);
    await c.mouse.click(q.x, q.y); await c.waitForFunction(n => __playC.state.eventCount === 1 || __playC.metrics.rejected.length > n, n); await settled(c);
    if (await c.evaluate(() => __playC.state.eventCount) === 1) { tgt = lot; break; }
    refusedTried.push({ id: lot.id, reason: await c.evaluate(() => __playC.metrics.rejected.at(-1).reason), excluded: await c.evaluate(id => __playC.scene.refused.has(id), lot.id), hashUnchanged: await hash(c) === beforeTouch });
  }
  check('refused-lot', 'a lot the worker refuses (lot-intrinsic reason) leaves the frontier tint; the world is unchanged', refusedTried.every(r => r.hashUnchanged && (r.excluded || !/^No valid generated/.test(r.reason))), refusedTried);
  const tq = await screen(c, tgt.position); await c.mouse.move(tq.x, tq.y); const afterTouch = await hash(c);
  await setView(c, await c.evaluate(() => ({ ...__playC.view })));
  const mask1 = await c.evaluate(() => ({ id: __playC.scene.discovery.id, lots: __playC.scene.frontierView.lots.length }));
  await c.evaluate(() => { __playC.metrics.frameMs.length = 0; __playC.metrics.longTasks.length = 0; __playC.metrics.drawMs.length = 0; });
  const frames = []; const cdp = await context.newCDPSession(c);
  cdp.on('Page.screencastFrame', e => { frames.push({ at: e.metadata.timestamp, data: e.data }); void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 62, maxWidth: 1440, maxHeight: 1000, everyNthFrame: 2 });
  await c.mouse.move(tq.x, tq.y); await c.mouse.down(); await c.waitForTimeout(160);
  for (let i = 1; i <= 30 && await c.evaluate(() => __playC.metrics.commits.length) < 3; i++) { await c.mouse.move(tq.x + i * 3, tq.y + (i % 2), { steps: 2 }); await c.waitForTimeout(110); }
  await c.waitForFunction(n => __playC.metrics.commits.length >= n + 2, 1);
  await shot(c, 'play-01c-d-growth-in-progress.png', { state: 'D · pull held: committed lots highlighted, next solver lot dashed (provisional)', seed: 6202 });
  for (let i = 1; i <= 40 && await c.evaluate(() => __playC.metrics.commits.length) < 6; i++) { await c.mouse.move(tq.x + 90 - i * 4, tq.y + i, { steps: 2 }); await c.waitForTimeout(110); }
  await c.waitForFunction(n => __playC.metrics.commits.length >= n + 5, 1);
  const pullState = await c.evaluate(() => ({ held: __playC.held, maskId: __playC.scene.discovery.id, regionJobs: __playC.regionJobs.size, commits: __playC.metrics.commits.filter(e => e.interaction === 'pull').length }));
  await c.mouse.up(); await settled(c);
  const pullPerf = await c.evaluate(() => ({ frameMs: __playC.metrics.frameMs.slice(), drawMs: __playC.metrics.drawMs.slice(), longTasks: __playC.metrics.longTasks.slice(), predictions: __playC.metrics.predictions.slice() }));
  out.performance.pull = { frameIntervalMs: stats(pullPerf.frameMs), drawMs: stats(pullPerf.drawMs), longTasks: pullPerf.longTasks };
  check('continuous', 'a sustained pull commits several real events without rebuilding the discovery mask or replaying region reveals', pullState.held && pullState.commits >= 4 && pullState.maskId === mask1.id && pullState.regionJobs === 0, pullState);
  const mismatched = pullPerf.predictions.filter(p => p.predicted !== p.actual);
  check('preview-faithful', 'every outlined next lot (touch and pull) equals the lot the worker actually committed', pullPerf.predictions.length >= 5 && mismatched.length === 0, { n: pullPerf.predictions.length, mismatched });
  const frontierAfter = await c.evaluate(() => __playC.scene.frontierView.lots.length);
  out.frontierLots = { before: mask1.lots, afterPull: frontierAfter };
  await shot(c, 'play-01c-e-local-settled.png', { state: 'E1 · local growth settled: highlights removed, frontier lots recomputed', seed: 6202, frontierLots: out.frontierLots });
  const posts = await c.evaluate(() => __playC.messages()); const finalLocal = await hash(c);
  await c.click('#replay'); await c.waitForTimeout(60); const replaying = await c.evaluate(() => __playC.jobs.size + __playC.recent.size); await c.click('#skip'); await settled(c);
  check('replay-local', 'Replay/Skip of local construction changes no geometry and sends no request', replaying > 0 && await hash(c) === finalLocal && await c.evaluate(() => __playC.messages()) === posts, { replaying });
  await c.click('#undo'); await settled(c);
  check('undo-local', 'gesture Undo restores the exact post-Touch world', await hash(c) === afterTouch);
  await c.click('#undo'); await settled(c); check('undo-touch', 'second Undo restores the initial world', await hash(c) === beforeTouch && beforeTouch === out.hashes.c_initial);
  await cdp.send('Page.stopScreencast');

  // ---------- 7. Region reveal (the discovery front) in PLAY-01C and the same event in PLAY-01B ----------
  await setView(c, VIEW); await c.evaluate(() => { __playC.metrics.frameMs.length = 0; __playC.metrics.longTasks.length = 0; __playC.metrics.drawMs.length = 0; __playC.metrics.revealStepMs.length = 0; });
  const revealFrames = []; const cdp2 = await context.newCDPSession(c);
  cdp2.on('Page.screencastFrame', e => { revealFrames.push({ at: e.metadata.timestamp, data: e.data }); void cdp2.send('Page.screencastFrameAck', { sessionId: e.sessionId }); });
  await cdp2.send('Page.startScreencast', { format: 'jpeg', quality: 62, maxWidth: 1440, maxHeight: 1000, everyNthFrame: 2 });
  const preReveal = await c.evaluate(() => ({ hash: __playC.state.hash, alpha: Array.from(__playC.scene.discovery.alpha.filter((_, i) => i % 97 === 0)) }));
  const rq = await screen(c, fogPoint); await c.mouse.move(rq.x, rq.y); await c.mouse.down(); await c.mouse.up();
  await c.waitForFunction(() => __playC.inflight?.kind === 'region'); await c.waitForTimeout(700);
  await shot(c, 'play-01c-d2-survey-calculating.png', { state: 'D2 · region survey being calculated (worker); fog unchanged, glow at request', seed: 6202, point: fogPoint, view: VIEW });
  await c.waitForFunction(() => __playC.regionJobs.size > 0, null, { timeout: 120000 }); await c.waitForFunction(() => [...__playC.regionJobs.values()].some(j => performance.now() - j.t0 > 420), null, { timeout: 10000, polling: 'raf' });
  const frontAt = await c.evaluate(() => Math.round(performance.now() - [...__playC.regionJobs.values()][0].t0));
  await shot(c, 'play-01c-d3-reveal-front.png', { state: 'D3 · committed region revealed by an advancing fog front (fog front spans 0–1600 ms)', seed: 6202, view: VIEW, elapsedMsAtCapture: frontAt });
  await c.waitForFunction(() => [...__playC.regionJobs.values()].some(j => performance.now() - j.t0 > 3900), null, { timeout: 10000 });
  await shot(c, 'play-01c-d4-construction-extrusion.png', { state: 'D4 · GROWTH-02A playback of the committed region: building extrusion stage (~3.9 s of 4.4 s)', seed: 6202, view: VIEW });
  await settled(c); await c.waitForTimeout(200);
  await cdp2.send('Page.stopScreencast');
  const reveal = await c.evaluate(() => ({ hash: __playC.state.hash, regions: __playC.scene.regions.map(r => r.id), maskRegions: __playC.scene.discovery.regions.map(r => r.id), commit: __playC.metrics.commits.at(-1), maskMs: __playC.metrics.maskBuildMs.at(-1), lots: __playC.scene.frontierView.lots.length, alphaFinal: Array.from(__playC.scene.discovery.alpha.filter((_, i) => i % 97 === 0)), frameMs: __playC.metrics.frameMs.slice(), drawMs: __playC.metrics.drawMs.slice(), stepMs: __playC.metrics.revealStepMs.slice(), longTasks: __playC.metrics.longTasks.slice() }));
  out.performance.regionReveal = { workerMs: reveal.commit.workerMs, requestToCommitMs: reveal.commit.requestToCommitMs, maskBuildMs: reveal.maskMs, fogFrontStepMs: stats(reveal.stepMs), frameIntervalMs: stats(reveal.frameMs), drawMs: stats(reveal.drawMs), longTasks: reveal.longTasks };
  check('reveal-commit', 'the survey commits one real region; the mask covers exactly the committed regions', reveal.regions.length === 3 && JSON.stringify(reveal.regions) === JSON.stringify(reveal.maskRegions), reveal.regions);
  await shot(c, 'play-01c-e-completed-reveal.png', { state: 'E · completed survey: new region established, frontier updated', seed: 6202, view: VIEW, region: reveal.regions.at(-1) });
  // same event in PLAY-01B
  await b.evaluate(() => { __playB.metrics.frameMs.length = 0; __playB.metrics.longTasks.length = 0; }); const bq = await screen(b, fogPoint, '__playB'); await b.mouse.click(bq.x, bq.y); await b.waitForFunction(() => __playB.state.eventCount === 1, null, { timeout: 120000 }); await settled(b, '__playB');
  out.hashes.b_afterReveal = await hash(b, '__playB'); out.hashes.c_afterReveal = reveal.hash; out.performance.regionReveal.playB_workerMs = await b.evaluate(() => __playB.metrics.commits.at(-1).workerMs);
  const bFrames = await b.evaluate(() => ({ frameMs: __playB.metrics.frameMs.slice(), longTasks: __playB.metrics.longTasks.slice() })); out.performance.regionReveal.playB_frameIntervalMs = stats(bFrames.frameMs); out.performance.regionReveal.playB_longTasks = bFrames.longTasks;
  check('hash-reveal', 'the same reveal gives the same world hash and geometry signatures in PLAY-01B and PLAY-01C', out.hashes.b_afterReveal === out.hashes.c_afterReveal && await geometry(b, '__playB') === await geometry(c, '__playC'), out.hashes);
  // replay and skip of the region reveal
  const postsR = await c.evaluate(() => __playC.messages());
  await c.click('#replay'); await c.waitForTimeout(400); const mid = await c.evaluate(() => ({ jobs: __playC.regionJobs.size, maskMatch: [...__playC.regionJobs.values()].every(j => j.reveal?.maskId === __playC.scene.discovery.id) }));
  await c.click('#skip'); await settled(c); await c.waitForTimeout(100);
  const afterSkip = await c.evaluate(() => Array.from(__playC.scene.discovery.alpha.filter((_, i) => i % 97 === 0)));
  const canvasFinal = async () => c.evaluate(() => { const m = __playC.scene.discovery; const d = m.cx.getImageData(0, 0, m.w, m.h).data; let diff = 0; for (let i = 0; i < m.w * m.h; i++) if (Math.abs(d[i * 4 + 3] - Math.round(m.alpha[i] * 255)) > 1) diff++; return diff; });
  check('replay-skip-reveal', 'Replay replays the fog front from stored data; Skip restores the final mask exactly; no request, no hash change', mid.jobs === 1 && mid.maskMatch && JSON.stringify(afterSkip) === JSON.stringify(reveal.alphaFinal) && await canvasFinal() === 0 && await hash(c) === reveal.hash && await c.evaluate(() => __playC.messages()) === postsR, mid);

  // ---------- 8. Natural landscape (F) and water + built + unexplored (G) ----------
  const natural = await c.evaluate(() => {
    const s = __playC.scene; const m = s.discovery; let best = null;
    for (const r of s.regions) for (let x = -400; x <= 400; x += 50) for (let z = -400; z <= 400; z += 50) {
      const p = { x: r.grid.originX + x, z: r.grid.originZ + z }; if (m.presentationAt(p.x, p.z) > 0) continue;
      let nearest = Infinity; for (const b of s.buildings.values()) nearest = Math.min(nearest, Math.hypot(b.p[0] - p.x, b.p[1] - p.z));
      let road = Infinity; for (const e of r.roads) for (let i = 0; i < e.p.length; i += 2) road = Math.min(road, Math.hypot(e.p[i] - p.x, e.p[i + 1] - p.z));
      const score = Math.min(nearest, road * 1.5); if (!best || score > best.score) best = { ...p, score, nearest, road, region: r.id };
    }
    return best;
  });
  await c.evaluate(p => __playC.focus(p, 640), natural); await idle(c);
  await shot(c, 'play-01c-f-natural-landscape.png', { state: 'F · revealed natural terrain with no urban development', seed: 6202, point: natural });
  const mixed = { x: -4540, z: 380 };
  await c.evaluate(p => __playC.focus(p, 900), mixed); await idle(c);
  await shot(c, 'play-01c-g-water-built-unexplored.png', { state: 'G · water, established fabric and unexplored space together', seed: 6202, point: mixed });
  out.natural = natural;

  // ---------- 9. Undo of the reveal restores discovery visibility ----------
  await c.click('#undo'); await settled(c);
  const undone = await c.evaluate(() => ({ hash: __playC.state.hash, regions: __playC.scene.discovery.regions.length, newAvailable: __playC.scene.discovery.availableAt(-3072, 0), alpha: Array.from(__playC.scene.discovery.alpha.filter((_, i) => i % 97 === 0)) }));
  check('undo-reveal', 'Undo of a survey restores the exact world and the previous discovery visibility', undone.hash === preReveal.hash && undone.regions === 2 && !undone.newAvailable && JSON.stringify(undone.alpha) === JSON.stringify(preReveal.alpha), { hash: undone.hash, regions: undone.regions });

  // Unrecorded repeat of the same survey for performance (the first run had a CDP screencast attached).
  await setView(c, VIEW); await c.evaluate(() => { const m = __playC.metrics; m.frameMs.length = 0; m.drawMs.length = 0; m.revealStepMs.length = 0; m.longTasks.length = 0; });
  const rq2 = await screen(c, fogPoint); await c.mouse.move(rq2.x, rq2.y); await c.mouse.down(); await c.mouse.up();
  await c.waitForFunction(() => __playC.regionJobs.size > 0, null, { timeout: 120000 }); await settled(c);
  const rep = await c.evaluate(() => ({ hash: __playC.state.hash, commit: __playC.metrics.commits.at(-1), maskMs: __playC.metrics.maskBuildMs.at(-1), frameMs: __playC.metrics.frameMs.slice(), drawMs: __playC.metrics.drawMs.slice(), stepMs: __playC.metrics.revealStepMs.slice(), longTasks: __playC.metrics.longTasks.slice() }));
  out.performance.regionRevealUnrecorded = { workerMs: rep.commit.workerMs, requestToCommitMs: rep.commit.requestToCommitMs, maskBuildMs: rep.maskMs, fogFrontStepMs: stats(rep.stepMs), frameIntervalMs: stats(rep.frameMs), drawMs: stats(rep.drawMs), longTasks: rep.longTasks };
  check('reveal-repeat', 'redoing the same survey after Undo reproduces the identical world hash', rep.hash === reveal.hash, { first: reveal.hash, repeat: rep.hash });
  // recording (pull + reveal)
  const all = [...frames, ...revealFrames];
  const recording = `<!doctype html><meta charset="utf-8"><title>PLAY-01C real growth recording</title><style>body{margin:16px;background:#222;color:white;font:14px system-ui}img{max-width:100%;display:block}input{width:75%}</style><h1>PLAY-01C · recorded browser frames (pull gesture, then one region survey)</h1><button id="play">Play / pause</button><input id="time" type="range" min="0" max="${all.length - 1}" value="0"><span id="stamp"></span><img id="frame"><script>const frames=${JSON.stringify(all)};let playing=false,index=0,start=0;function show(i){index=i;frame.src='data:image/jpeg;base64,'+frames[i].data;time.value=i;stamp.textContent=((frames[i].at-frames[0].at)*1000).toFixed(0)+' ms';}play.onclick=()=>{playing=!playing;start=performance.now()-(frames[index].at-frames[0].at)*1000;};time.oninput=()=>{playing=false;show(+time.value);};function tick(t){if(playing){const elapsed=(t-start)/1000;while(index+1<frames.length&&frames[index+1].at-frames[0].at<=elapsed)index++;show(index);if(index===frames.length-1)playing=false;}requestAnimationFrame(tick);}show(0);requestAnimationFrame(tick);</script>`;
  await writeFile(`${SHOTS}/play-01c-growth-recording.html`, recording);
  check('recording', 'a real screencast records a held pull and a region survey', frames.length > 4 && revealFrames.length > 10, { pullFrames: frames.length, revealFrames: revealFrames.length });

  // ---------- 10. Seed transitions: stale results, lightweight state, repeated switching ----------
  const oldHash = await hash(c); const oldMask = await c.evaluate(() => __playC.scene.discovery.id);
  await c.evaluate(() => { void __playC.requestWorld('create', { config: { worldSeed: 1009, originDNA: 'manhattanGrid', discovery: false } }); setTimeout(() => void __playC.requestWorld('create', { config: { worldSeed: 6202, originDNA: 'manhattanGrid', discovery: false } }), 30); });
  await c.waitForTimeout(200);
  const during = await c.evaluate(() => ({ pill: !document.getElementById('transition').hidden, text: document.getElementById('transition').textContent, hash: __playC.state.hash }));
  const ox = await c.evaluate(() => __playC.view.ox); await c.mouse.move(600, 500); await c.mouse.down({ button: 'right' }); await c.mouse.move(700, 540, { steps: 10 }); await c.mouse.up({ button: 'right' });
  const navigated = await c.evaluate(x => __playC.view.ox !== x, ox);
  await settled(c);
  const swapped = await c.evaluate(() => ({ seed: __playC.state.config.worldSeed, discovery: __playC.state.config.discovery, discarded: __playC.metrics.discarded, pill: !document.getElementById('transition').hidden, maskRegions: __playC.scene.discovery.regions.map(r => r.id), regions: __playC.scene.regions.map(r => r.id), transitions: __playC.metrics.transitions }));
  check('seed-transition', 'old world stays visible and navigable with a lightweight transition state; superseded preparation is discarded; the new mask matches the new world', during.pill && during.hash === oldHash && navigated && swapped.seed === 6202 && swapped.discovery === false && swapped.discarded >= 1 && !swapped.pill && JSON.stringify(swapped.maskRegions) === JSON.stringify(swapped.regions), { during, swapped: { ...swapped, transitions: undefined } });
  await setView(c, { s: .8, ox: -4096 - 720 / .8, oz: 0 - 445 / .8 }); await shot(c, 'play-01c-seed-switch-after.png', { state: 'after an interrupted seed switch (1009 superseded by 6202 single-DNA)', seed: 6202, discovery: false });
  // repeated switching between the cached worlds
  const heap0 = await c.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
  const worlds = await c.evaluate(() => __playC.state.worlds.map(w => w.config.instanceId));
  const t0 = await c.evaluate(() => __playC.metrics.transitions.length);
  for (let i = 0; i < 6; i++) { await c.evaluate(id => __playC.requestWorld('switch', { instanceId: id }), worlds[i % worlds.length]); await settled(c); }
  const sw = await c.evaluate(n => ({ transitions: __playC.metrics.transitions.slice(n), scenes: __playC.sceneCount(), disposedMasks: __playC.metrics.disposedMasks, disposedScenes: __playC.metrics.disposedScenes, heap: performance.memory?.usedJSHeapSize ?? null, longTasks: __playC.metrics.longTasks.filter(t => t.ms > 50).length }), t0);
  out.performance.switching = { worlds: worlds.length, heapBefore: heap0, heapAfter: sw.heap, scenesRetained: sw.scenes, disposedMasks: sw.disposedMasks, disposedScenes: sw.disposedScenes, usableMs: stats(sw.transitions.map(t => t.usableMs)), swapMs: stats(sw.transitions.map(t => t.swapMs)), maskBuildMs: stats(sw.transitions.map(t => t.maskBuildMs)), firstColdMaskMs: swapped.transitions.at(-1)?.maskBuildMs, cached: sw.transitions.map(t => t.cached) };
  check('switch-bounded', 'repeated switching between cached worlds keeps at most three scenes and builds no new mask', sw.scenes <= 3 && sw.transitions.every(t => t.cached && t.maskBuildMs === 0), out.performance.switching);
  const mem = await c.evaluate(() => ({ masks: [__playC.scene.discovery.bytes] }));
  out.performance.maskBytesActive = mem.masks[0];

  // ---------- 12. Aligned frame comparison: the same survey in fresh, single foreground pages ----------
  for (const [page, g] of [['b', '__playB'], ['c', '__playC']]) {
    const p = await open(page, '?seed=6202'); await setView(p, VIEW, g);
    await p.evaluate(g => { window.__ts = []; const loop = t => { window.__ts.push([t, window[g].regionJobs.size, window[g].state.busy ? 1 : 0]); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }, g);
    const q = await screen(p, fogPoint, g); await p.mouse.click(q.x, q.y);
    await p.waitForFunction(g => window[g].state.eventCount === 1 && window[g].settled(), g, { timeout: 120000 }); await p.waitForTimeout(300);
    const series = await p.evaluate(() => { const ts = window.__ts; const o = { workerBusy: [], construction: [] }; for (let i = 1; i < ts.length; i++) { const d = ts[i][0] - ts[i - 1][0]; if (ts[i][1]) o.construction.push(d); else if (ts[i][2]) o.workerBusy.push(d); } return o; });
    const lt = await p.evaluate(g => window[g].metrics.longTasks.filter(t => t.ms >= 50).map(t => +t.ms.toFixed(1)), g);
    (out.performance.alignedReveal ??= {})[page === 'b' ? 'playB' : 'playC'] = { workerBusyFrameMs: stats(series.workerBusy), constructionFrameMs: stats(series.construction), constructionFramesOver50ms: series.construction.filter(x => x > 50).length, longTasksOver50ms: lt, hash: await hash(p, g) };
    await p.close();
  }
  const ar = out.performance.alignedReveal;
  check('frames-not-worse', 'aligned survey: PLAY-01C construction and worker-busy frame p95 are not worse than PLAY-01B; same resulting hash', ar.playC.constructionFrameMs.p95 <= ar.playB.constructionFrameMs.p95 && ar.playC.workerBusyFrameMs.p95 <= ar.playB.workerBusyFrameMs.p95 + 1 && ar.playB.hash === ar.playC.hash, ar);
  // ---------- 11. static RNG check ----------
  const sources = await Promise.all(['main.js', 'discovery.js', 'frontier.js', 'palette.js', 'renderer.js', 'graphics.js', 'worker.js'].map(async f => [f, await readFile(`experiments/play-01c/${f}`, 'utf8')]));
  check('no-rng', 'no PLAY-01C presentation module calls Math.random (crypto is used only by the unchanged Reroll draft control)', sources.every(([, s]) => !s.includes('Math.random')), sources.map(([f, s]) => [f, (s.match(/Math\.random/g) ?? []).length]));
  check('no-errors', 'no page errors or console errors', out.errors.length === 0, out.errors);
} catch (error) { out.errors.push(`script: ${error.stack}`); console.error(error); }
finally { await browser.close(); }
await writeFile('experiments/play-01c/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); console.log(JSON.stringify(out.performance, null, 1).slice(0, 4000));
if (out.checks.some(c => !c.pass) || out.errors.length) process.exitCode = 1;
