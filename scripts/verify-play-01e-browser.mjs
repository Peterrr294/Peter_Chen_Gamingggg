// PLAY-01E browser verification and captures (dev server on 4470). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01e-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { HybridSession } from '../experiments/play-01e/HybridSession.js';

const BASE = 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'PLAY-01E browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [], map: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1200)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const VIEW = { s: 0.3, ox: -5900, oz: -950 }; const ZOOM = { s: 0.85, ox: -3640, oz: 420 };
async function open(page, query, g) { const p = await context.newPage(); p.on('pageerror', e => out.errors.push(`${page}: ${e.message}`)); p.on('console', e => { if (e.type() === 'error') out.errors.push(`${page}: ${e.text()}`); }); await p.goto(`${BASE}/experiments/play-01${page}/index.html${query}`); await p.waitForFunction(g => window[g]?.state.ready && window[g].settled(), g, { timeout: 180000 }); return p; }
const setView = async (p, v, g) => { await p.evaluate(([v, g]) => { Object.assign(window[g].view, v); document.getElementById('map').dispatchEvent(new PointerEvent('pointerleave')); }, [v, g]); await p.mouse.move(2, 996); await p.waitForTimeout(180); };
const shot = async (p, file, meta) => { await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, ...meta }); };
const settled = (p, g = '__playE') => p.waitForFunction(g => window[g].settled(), g, { timeout: 180000 });
const hover = async (p, g) => { const q = await p.evaluate(g => window[g].toScreen({ x: -4000, z: 100 }), g); await p.evaluate(g => { const m = window[g].metrics; m.feedbackMs.length = 0; m.hoverFrameMs.length = 0; m.drawMs.length = 0; m.longTasks.length = 0; }, g); for (let i = 0; i < 80; i++) { await p.mouse.move(q.x - 200 + i * 5, q.y + 40 * Math.sin(i / 8)); await p.waitForTimeout(8); } return p.evaluate(g => ({ f: window[g].metrics.feedbackMs.slice(-80), h: window[g].metrics.hoverFrameMs.slice(-80), d: window[g].metrics.drawMs.slice(-80), lt: window[g].metrics.longTasks.length }), g); };

try {
  // ---------- 1. before (PLAY-01D) / after (PLAY-01E) map ----------
  const d = await open('d', '?seed=6202', '__playD'); await setView(d, VIEW, '__playD'); await shot(d, 'play-01e-map-before.png', { state: 'before · PLAY-01D organic cutout coverage', seed: 6202, view: VIEW });
  const dh = await hover(d, '__playD'); out.performance.hoverPlayD = { pointerToFeedbackMs: stats(dh.f), frameIntervalMs: stats(dh.h), drawMs: stats(dh.d) }; await d.close();
  const e = await open('e', '?seed=6202', '__playE'); await setView(e, VIEW, '__playE'); await shot(e, 'play-01e-map-after.png', { state: 'after · full rectangular loaded terrain, graticule, compass, scale bar', seed: 6202, view: VIEW });
  const eh = await hover(e, '__playE'); out.performance.hoverPlayE = { pointerToFeedbackMs: stats(eh.f), frameIntervalMs: stats(eh.h), drawMs: stats(eh.d), longTasks: eh.lt };
  check('overlay-cost', 'map overlays add no main-thread regression on hover (draw p95 within 1.5 ms of PLAY-01D, no long tasks)', out.performance.hoverPlayE.drawMs.p95 <= out.performance.hoverPlayD.drawMs.p95 + 1.5 && eh.lt === 0, out.performance);
  // rectangular coverage: every terrain sample inside loaded cells is drawn without veil; nothing outside
  const cov = await e.evaluate(() => { const g = __playE; const m = g.scene.discovery; let inside = 0, veiled = 0, outsideShown = 0; for (const r of g.scene.regions) for (let i = 0; i <= 32; i++) for (let j = 0; j <= 32; j++) { const x = r.grid.originX - 511.5 + i * 1023 / 32, z = r.grid.originZ - 511.5 + j * 1023 / 32; inside++; if (m.presentationAt(x, z) !== 0) veiled++; } for (const [x, z] of [[-5000, 0], [-3000, -900], [-2000, 2000]]) if (m.presentationAt(x, z) !== 1) outsideShown++; return { inside, veiled, outsideShown, outlineEdges: m.outline.length, regions: g.scene.regions.length }; });
  check('rectangular-coverage', 'every loaded cell is fully represented (no clipping or feathering); ungenerated space is not drawn as terrain', cov.veiled === 0 && cov.outsideShown === 0, cov);
  const outlineOuter = await e.evaluate(() => { const m = __playE.scene.discovery; return m.outline.every(([x0, z0, x1, z1]) => { const mx = (x0 + x1) / 2 + (x0 === x1 ? 1 : 0), mz = (z0 + z1) / 2 + (z0 === z1 ? 1 : 0), ox = (x0 + x1) / 2 - (x0 === x1 ? 1 : 0), oz = (z0 + z1) / 2 - (z0 === z1 ? 1 : 0); return m.availableAt(mx, mz) !== m.availableAt(ox, oz); }); });
  check('outline-outer-only', 'only the outer edge of loaded coverage is outlined; shared internal cell edges are not drawn in normal play', outlineOuter);
  // pixel continuity across the shared internal edge z = 512 (terrain both sides, no outline darkening)
  await setView(e, { s: 1.2, ox: -4100 - 720 / 1.2, oz: 512 - 445 / 1.2 }, '__playE');
  const seamPx = await e.evaluate(() => { const g = __playE, cv = document.getElementById('map'), x = cv.getContext('2d'), r = cv.getBoundingClientRect(); const row = z => { const out = []; for (let wx = -4500; wx <= -3700; wx += 40) { const q = g.toScreen({ x: wx, z }); const d = x.getImageData(Math.round(q.x - r.left), Math.round(q.y - r.top), 1, 1).data; out.push(d[0] + d[1] + d[2]); } return out; }; return { onEdge: row(512), north: row(500), south: row(524) }; });
  const bg = 208 + 212 + 216; check('no-internal-border', 'no background or border pixels appear along the shared internal cell edge', seamPx.onEdge.every(v => Math.abs(v - bg) > 6), seamPx);
  // map maths
  await setView(e, VIEW, '__playE');
  const maths = await e.evaluate(() => { const g = __playE; const res = []; for (const s of [0.08, 0.3, 0.85, 2.5, 8]) { const b = g.scaleBar(s); const step = g.graticuleStep(s); res.push({ s, barM: b.metres, barPx: +b.px.toFixed(1), barPxOk: b.px >= 80 && b.px <= 200, step, stepPx: +(step * s).toFixed(1) }); } return res; });
  check('scale-bar', 'scale bar length equals metres × view scale and stays within 80–200 px at five zoom levels', maths.every(m => m.barPxOk && Math.abs(m.barPx - m.barM * m.s) < .2), maths);
  const gratCell = await e.evaluate(() => { const g = __playE; let coincident = 0, lines = 0; for (const s of [0.08, 0.3, 0.85, 2.5]) { const step = g.graticuleStep(s); for (let x = -8000; x <= 8000; x += step) { lines++; if (Math.abs((((x - 512) % 1024) + 1024) % 1024) < 1) coincident++; } } return { lines, coincident }; });
  check('graticule-not-cells', 'graticule lines sit at multiples of a metric step that is never the 1,024 m cell size; at most 1 % of lines within ±8 km coincide with a cell boundary (1024 k + 512)', gratCell.coincident / gratCell.lines <= 0.01, gratCell);
  const q = await e.evaluate(() => __playE.toScreen({ x: -3456.4, z: 789.2 })); await e.mouse.move(q.x, q.y); await e.waitForTimeout(120);
  const readout = await e.evaluate(() => __playE.map.coord);
  check('coordinates', 'cursor readout shows projected Easting = x and Northing = -z of the point under the cursor', readout === 'E -3,456 m · N -789 m', { readout });
  const north = await e.evaluate(() => { const g = __playE; const a = g.toScreen({ x: 0, z: 0 }), b = g.toScreen({ x: 0, z: -100 }), c = g.toScreen({ x: 100, z: 0 }); return { northIsUp: b.y < a.y && b.x === a.x, eastIsRight: c.x > a.x && c.y === a.y }; });
  check('compass', 'compass orientation matches the camera: Northing increases screen-up, Easting screen-right (no camera rotation)', north.northIsUp && north.eastIsRight, north);
  await setView(e, VIEW, '__playE'); await e.mouse.move(700, 520); await e.waitForTimeout(150); await shot(e, 'play-01e-map-navigation.png', { state: 'map with graticule, compass, scale bar and cursor coordinates', seed: 6202, view: VIEW });
  // ---------- 2. real growth on the map: survey, then pull from Manhattan into Venice influence ----------
  const frames = []; const cdp = await context.newCDPSession(e); cdp.on('Page.screencastFrame', ev => { frames.push({ at: ev.metadata.timestamp, data: ev.data }); void cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }); });
  await e.evaluate(() => { const m = __playE.metrics; m.frameMs.length = 0; m.longTasks.length = 0; m.drawMs.length = 0; });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 1440, maxHeight: 1000, everyNthFrame: 3 });
  const h0 = await e.evaluate(() => __playE.state.hash); const t0 = Date.now();
  let p0 = await e.evaluate(() => __playE.toScreen({ x: -3072, z: -250 })); await e.mouse.click(p0.x, p0.y);
  await e.waitForFunction(() => __playE.state.eventCount === 1, null, { timeout: 120000 }); const firstCommitMs = Date.now() - t0; await settled(e); const hNorth = await e.evaluate(() => __playE.state.hash);
  const a = await e.evaluate(() => __playE.toScreen({ x: -3072, z: 380 })); const z = await e.evaluate(() => __playE.toScreen({ x: -3072, z: 760 }));
  await e.mouse.move(a.x, a.y); await e.mouse.down(); await e.waitForTimeout(200); await e.mouse.move(z.x, z.y, { steps: 14 });
  await e.waitForFunction(() => __playE.metrics.commits.some(c => c.target.chunkId === 'c_-3_1'), null, { timeout: 120000 }); await e.mouse.up();
  await e.waitForFunction(() => [...__playE.regionJobs.values()].some(j => performance.now() - j.t0 > 2400), null, { timeout: 20000 }).catch(() => {});
  await shot(e, 'play-01e-growth-construction.png', { state: 'GROWTH-02A playback of the negotiated region on the map', seed: 6202, view: VIEW });
  await settled(e); await cdp.send('Page.stopScreencast');
  const run = await e.evaluate(() => ({ commits: __playE.metrics.commits.map(c => ({ interaction: c.interaction, target: c.target, ms: Math.round(c.requestToCommitMs), at: c.at })), status: document.getElementById('status').textContent, hash: __playE.state.hash, log: __playE.state.transitionLog, frameMs: __playE.metrics.frameMs.slice(), drawMs: __playE.metrics.drawMs.slice(), longTasks: __playE.metrics.longTasks.slice(), heap: performance.memory?.usedJSHeapSize ?? null, sig: JSON.stringify(__playE.scene.geometrySignatures.chunks.find(c => c.id === 'c_-3_1')?.signatures ?? null) }));
  out.performance.growth = { timeToFirstRealCommitMs: firstCommitMs, commits: run.commits.map(c => [c.interaction, c.target.kind ?? 'lot', c.ms]), betweenCommitsMs: run.commits.slice(1).map((c, i) => Math.round(c.at - run.commits[i].at)), frameIntervalMs: stats(run.frameMs), drawMs: stats(run.drawMs), longTasksOver50: run.longTasks.filter(t => t.ms >= 50).map(t => Math.round(t.ms)), heapBytes: run.heap };
  out.run = { commits: run.commits, status: run.status, hash: run.hash, log: run.log };
  const tl = run.log.find(x => x.chunkId === 'c_-3_1');
  check('negotiation', 'a real pull surveys c_-3_1 with negotiation-v2: all base streets kept, block lanes added, waterfront streets adopted', tl?.status === 'transition' && !tl.rules['yield-base'] && tl.rules['lane-subdivision'] > 0 && tl.rules['adopt-street'] > 0, tl);
  await setView(e, VIEW, '__playE'); await shot(e, 'play-01e-growth-after.png', { state: 'after real growth: continuous grid subdivided by lanes toward Venice influence', seed: 6202, view: VIEW });
  await setView(e, ZOOM, '__playE'); await shot(e, 'play-01e-transition-zoom.png', { state: 'transition region c_-3_1, normal massing (no DNA colours)', seed: 6202, view: ZOOM });
  const history = await e.evaluate(() => __playE.exportWorlds()); const active = history.worlds.find(w => w.config.instanceId === history.active) ?? history.worlds[0];
  await writeFile('experiments/play-01e/evidence/browser-history.json', JSON.stringify(history, null, 2));
  let replayHash; try { replayHash = HybridSession.replay(active).stateHash(); } catch (err) { replayHash = `error: ${err.message}`; }
  check('browser-replay', 'the browser history replays exactly in Node', replayHash === run.hash, { browser: run.hash, node: replayHash });
  const posts = await e.evaluate(() => __playE.messages()); await e.click('#replay'); await e.waitForTimeout(300); await e.click('#skip'); await settled(e);
  check('replay-skip', 'construction Replay/Skip changes no geometry and sends no request', await e.evaluate(() => __playE.state.hash) === run.hash && await e.evaluate(() => __playE.messages()) === posts);
  await e.click('#undo'); await settled(e); check('undo', 'Undo of the pull restores the exact post-survey world (c_-3_1 no longer loaded)', await e.evaluate(h => __playE.state.hash === h && !__playE.scene.discovery.availableAt(-3072, 900), hNorth));
  await e.click('#undo'); await settled(e); check('undo-all', 'second Undo restores the initial world', await e.evaluate(h => __playE.state.hash === h, h0));
  const rec = `<!doctype html><meta charset="utf-8"><title>PLAY-01E real growth recording</title><style>body{margin:16px;background:#222;color:white;font:14px system-ui}img{max-width:100%;display:block}input{width:75%}</style><h1>PLAY-01E · survey, then a pull from Manhattan into Venice influence</h1><button id="play">Play / pause</button><input id="time" type="range" min="0" max="${frames.length - 1}" value="0"><span id="stamp"></span><img id="frame"><script>const frames=${JSON.stringify(frames)};let playing=false,index=0,start=0;function show(i){index=i;frame.src='data:image/jpeg;base64,'+frames[i].data;time.value=i;stamp.textContent=((frames[i].at-frames[0].at)*1000).toFixed(0)+' ms';}play.onclick=()=>{playing=!playing;start=performance.now()-(frames[index].at-frames[0].at)*1000;};time.oninput=()=>{playing=false;show(+time.value);};function tick(t){if(playing){const elapsed=(t-start)/1000;while(index+1<frames.length&&frames[index+1].at-frames[0].at<=elapsed)index++;show(index);if(index===frames.length-1)playing=false;}requestAnimationFrame(tick);}show(0);requestAnimationFrame(tick);</script>`;
  await writeFile(`${SHOTS}/play-01e-growth-recording.html`, rec); check('recording', 'real screencast of the survey and transition pull', frames.length > 10, { frames: frames.length });
  // stale seed results
  await e.evaluate(() => { void __playE.requestWorld('create', { config: { worldSeed: 1009, originDNA: 'manhattanGrid' } }); setTimeout(() => void __playE.requestWorld('create', { config: { worldSeed: 6202, originDNA: 'manhattanGrid', discovery: false } }), 30); });
  await settled(e); const sw = await e.evaluate(() => ({ seed: __playE.state.config.worldSeed, discarded: __playE.metrics.discarded, label: document.getElementById('worldLabel').textContent, maskRegions: __playE.scene.discovery.regions.map(r => r.id), regions: __playE.scene.regions.map(r => r.id) }));
  check('seed-switch', 'interrupted seed switch: stale world discarded; map identity and coverage match the new world', sw.seed === 6202 && sw.discarded >= 1 && JSON.stringify(sw.maskRegions) === JSON.stringify(sw.regions) && /Seed 6202/.test(sw.label), sw);
  await e.close();
  // ---------- 3. debug provenance view and cell debug ----------
  const dd = await open('e', '?seed=6202&debug=dna', '__playE');
  p0 = await dd.evaluate(() => __playE.toScreen({ x: -3072, z: -250 })); await dd.mouse.click(p0.x, p0.y); await dd.waitForFunction(() => __playE.state.eventCount === 1, null, { timeout: 120000 }); await settled(dd);
  const a2 = await dd.evaluate(() => __playE.toScreen({ x: -3072, z: 380 })), z2 = await dd.evaluate(() => __playE.toScreen({ x: -3072, z: 760 }));
  await dd.mouse.move(a2.x, a2.y); await dd.mouse.down(); await dd.waitForTimeout(200); await dd.mouse.move(z2.x, z2.y, { steps: 14 }); await dd.waitForFunction(() => __playE.metrics.commits.some(c => c.target.chunkId === 'c_-3_1'), null, { timeout: 120000 }); await dd.mouse.up(); await settled(dd);
  check('debug-same-region', 'debug rendering does not change the negotiated region (identical c_-3_1 signatures)', await dd.evaluate(() => JSON.stringify(__playE.scene.geometrySignatures.chunks.find(c => c.id === 'c_-3_1')?.signatures ?? null)) === run.sig);
  await setView(dd, ZOOM, '__playE'); await shot(dd, 'play-01e-debug-dna.png', { state: 'debug: influence heat; kept grid (dark), adopted waterfront (blue), lanes (teal), stitches (purple), junctions (orange)', seed: 6202, view: ZOOM }); await dd.close();
  const dc = await open('e', '?seed=6202&debug=cells', '__playE'); await setView(dc, VIEW, '__playE'); await shot(dc, 'play-01e-debug-cells.png', { state: 'debug only: technical cell boundaries', seed: 6202, view: VIEW }); await dc.close();
  const cp = await context.newPage(); await cp.setViewportSize({ width: 1500, height: 720 }); await cp.goto(`${BASE}/experiments/play-01e/compare.html`); await cp.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await cp.screenshot({ path: `${SHOTS}/play-01e-compare-pure-hybrid.png`, fullPage: true }); out.captures.push({ file: 'play-01e-compare-pure-hybrid.png' }); await cp.close();
  check('no-errors', 'no page or console errors', out.errors.length === 0, out.errors);
} catch (err) { out.errors.push(`script: ${err.stack}`); console.error(err); }
finally { await browser.close(); }
await writeFile('experiments/play-01e/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); console.log(JSON.stringify(out.performance).slice(0, 2500));
if (out.checks.some(c => !c.pass) || out.errors.length) process.exitCode = 1;
