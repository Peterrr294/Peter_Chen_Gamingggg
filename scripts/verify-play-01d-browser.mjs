// PLAY-01D browser verification and evidence capture (dev server on 4470). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-play-01d-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { HybridSession } from '../experiments/play-01d/HybridSession.js';

const BASE = 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'PLAY-01D browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [], frontier: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1200)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const VIEW = { s: 0.3, ox: -5900, oz: -950 }; const ZOOM = { s: 0.85, ox: -3640, oz: 420 };
async function open(page, query, g) { const p = await context.newPage(); p.on('pageerror', e => out.errors.push(`${page}: ${e.message}`)); p.on('console', e => { if (e.type() === 'error') out.errors.push(`${page}: ${e.text()}`); }); await p.goto(`${BASE}/experiments/play-01${page}/index.html${query}`); await p.waitForFunction(g => window[g]?.state.ready && window[g].settled(), g, { timeout: 180000 }); return p; }
const setView = async (p, v, g) => { await p.evaluate(([v, g]) => { Object.assign(window[g].view, v); document.getElementById('map').dispatchEvent(new PointerEvent('pointerleave')); }, [v, g]); await p.mouse.move(2, 996); await p.waitForTimeout(180); };
const shot = async (p, file, meta) => { await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, ...meta }); };
const settled = (p, g = '__playD') => p.waitForFunction(g => window[g].settled(), g, { timeout: 180000 });
// Share of the visible-coverage edge that lies within 80 m of a computational cell perimeter (1 = edge is the cell outline).
const edgeShare = (p, g) => p.evaluate(g => { const m = window[g].scene.discovery; let edge = 0, onCell = 0; const per = (x, z) => Math.min(...m.regions.map(r => Math.min(Math.abs(x - r.x0), Math.abs(x - r.x0 - r.size), Math.abs(z - r.z0), Math.abs(z - r.z0 - r.size)))); for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) { const i = y * m.w + x; const a = m.alpha[i] < .5; if (a === (m.alpha[i + 1] < .5) && a === (m.alpha[i + m.w] < .5)) continue; edge++; if (per(m.x0 + (x + .5) * m.res, m.z0 + (y + .5) * m.res) < 80) onCell++; } return { edgePixels: edge, nearCellPerimeter: onCell, share: +(onCell / Math.max(1, edge)).toFixed(3) }; }, g);

try {
  // ---------- A. Discovery frontier: before (PLAY-01C) and after (PLAY-01D), same camera ----------
  const c = await open('c', '?seed=6202', '__playC'); await setView(c, VIEW, '__playC'); await shot(c, 'play-01d-frontier-before.png', { state: 'before · PLAY-01C blurred region squares', seed: 6202, view: VIEW });
  out.frontier.playC = await edgeShare(c, '__playC'); const cGeo = await c.evaluate(() => JSON.stringify(__playC.scene.geometrySignatures.chunks)); await c.close();
  const d = await open('d', '?seed=6202', '__playD'); await setView(d, VIEW, '__playD'); await shot(d, 'play-01d-frontier-after.png', { state: 'after · coverage derived from streets, buildings and survey points', seed: 6202, view: VIEW });
  out.frontier.playD = await edgeShare(d, '__playD');
  check('geometry-parity', 'PLAY-01D initial chunk geometry signatures equal PLAY-01C/01B', await d.evaluate(() => JSON.stringify(__playD.scene.geometrySignatures.chunks)) === cGeo);
  check('no-cell-rectangle', 'the visible discovery edge mostly no longer follows the computational cell perimeter (share near perimeter falls well below PLAY-01C)', out.frontier.playD.share < 0.6 && out.frontier.playD.share < out.frontier.playC.share - 0.3, out.frontier);
  const vis = await d.evaluate(() => { const m = __playD.scene.discovery; let outside = 0, visible = 0, hiddenData = 0, n = 0; for (let i = 0; i < m.alpha.length; i++) { if (m.alpha[i] < 1 && !m.data[i]) outside++; if (m.data[i]) { n++; if (m.alpha[i] < .5) visible++; else hiddenData++; } } return { visibleOutsideData: outside, dataPixels: n, visibleShare: +(visible / n).toFixed(3), hiddenComputedShare: +(hiddenData / n).toFixed(3), buildMs: +m.buildMs.toFixed(1) }; });
  out.frontier.visibility = vis;
  check('respects-data', 'nothing outside computed data is ever shown; hidden computed data is reported separately', vis.visibleOutsideData === 0, vis);
  const nat = await d.evaluate(() => { const s = __playD.scene, m = s.discovery; let n = 0; for (let x = -4550; x < -3650; x += 40) for (let z = 600; z < 1450; z += 40) { if (m.presentationAt(x, z) > 0) continue; let near = false; for (const b of s.buildings.values()) if (Math.hypot(b.p[0] - x, b.p[1] - z) < 60) { near = true; break; } if (!near) n++; } return n; });
  check('natural-terrain', 'known natural terrain (visible, no building within 60 m) exists and is distinct from unexplored slate', nat > 20, { samples: nat });
  await d.evaluate(() => { __playD.metrics.feedbackMs.length = 0; __playD.metrics.hoverFrameMs.length = 0; });
  // hover latency on the settled initial world
  const hq = await d.evaluate(() => __playD.toScreen({ x: -4000, z: 100 })); for (let i = 0; i < 80; i++) { await d.mouse.move(hq.x - 200 + i * 5, hq.y + 40 * Math.sin(i / 8)); await d.waitForTimeout(8); }
  const hp = await d.evaluate(() => ({ f: __playD.metrics.feedbackMs.slice(-80), h: __playD.metrics.hoverFrameMs.slice(-80) }));
  out.performance.hover = { pointerToFeedbackMs: stats(hp.f), frameIntervalMs: stats(hp.h) };
  // ---------- B. Real growth toward the other DNA: survey north, then pull south from Manhattan territory ----------
  await d.evaluate(() => { const m = __playD.metrics; m.frameMs.length = 0; m.longTasks.length = 0; m.drawMs.length = 0; m.feedbackMs.length = 0; m.hoverFrameMs.length = 0; });
  const frames = []; const cdp = await context.newCDPSession(d); cdp.on('Page.screencastFrame', e => { frames.push({ at: e.metadata.timestamp, data: e.data }); void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 1440, maxHeight: 1000, everyNthFrame: 3 });
  const h0 = await d.evaluate(() => __playD.state.hash); const t0 = Date.now();
  let q = await d.evaluate(() => __playD.toScreen({ x: -3072, z: -250 })); await d.mouse.click(q.x, q.y);
  await d.waitForFunction(() => __playD.state.eventCount === 1, null, { timeout: 120000 }); const firstCommitMs = Date.now() - t0; await settled(d);
  const hNorth = await d.evaluate(() => __playD.state.hash);
  const a = await d.evaluate(() => __playD.toScreen({ x: -3072, z: 380 })); const z = await d.evaluate(() => __playD.toScreen({ x: -3072, z: 760 }));
  await d.mouse.move(a.x, a.y); await d.mouse.down(); await d.waitForTimeout(200); await d.mouse.move(z.x, z.y, { steps: 14 });
  await d.waitForFunction(() => __playD.inflight?.kind === 'region', null, { timeout: 60000 }); await d.waitForTimeout(500);
  await shot(d, 'play-01d-transition-growing.png', { state: 'pull from Manhattan territory reaches unexplored c_-3_1: survey computing', seed: 6202, view: VIEW });
  await d.waitForFunction(() => __playD.metrics.commits.some(c => c.target.chunkId === 'c_-3_1'), null, { timeout: 120000 }); await d.mouse.up();
  await d.waitForFunction(() => [...__playD.regionJobs.values()].some(j => performance.now() - j.t0 > 2400), null, { timeout: 20000 }).catch(() => {});
  await shot(d, 'play-01d-transition-construction.png', { state: 'GROWTH-02A playback of the negotiated region (parcel stage)', seed: 6202, view: VIEW });
  await settled(d); await cdp.send('Page.stopScreencast');
  const run = await d.evaluate(() => ({ commits: __playD.metrics.commits.map(c => ({ interaction: c.interaction, target: c.target, ms: Math.round(c.requestToCommitMs), workerMs: Math.round(c.workerMs), at: c.at })), status: document.getElementById('status').textContent, hash: __playD.state.hash, log: __playD.state.transitionLog, frameMs: __playD.metrics.frameMs.slice(), drawMs: __playD.metrics.drawMs.slice(), longTasks: __playD.metrics.longTasks.slice(), mask: __playD.metrics.maskBuildMs.slice(), stamp: __playD.metrics.maskStampMs.slice(), heap: performance.memory?.usedJSHeapSize ?? null }));
  out.run = { ...run, frameMs: undefined, drawMs: undefined };
  const between = run.commits.slice(1).map((c, i) => c.at - run.commits[i].at);
  out.performance.growth = { timeToFirstRealCommitMs: firstCommitMs, commitRequestToCommitMs: run.commits.map(c => [c.interaction, c.target.kind ?? 'lot', c.ms]), betweenCommitsMs: between.map(Math.round), frameIntervalMs: stats(run.frameMs), drawMs: stats(run.drawMs), longTasksOver50: run.longTasks.filter(t => t.ms >= 50).map(t => Math.round(t.ms)), maskBuildMs: run.mask.map(x => +x.toFixed(1)), maskStampMs: stats(run.stamp), heapBytes: run.heap };
  const tl = run.log.find(x => x.chunkId === 'c_-3_1');
  out.regionSig = await d.evaluate(() => JSON.stringify(__playD.scene.geometrySignatures.chunks.find(c => c.id === 'c_-3_1')?.signatures ?? null));
  check('transition-commit', 'a real pull from Manhattan territory surveys c_-3_1 with a recorded negotiation (yield, adopt, junction rules)', tl?.status === 'transition' && tl.rules['adopt-street'] > 0 && tl.rules['negotiated-junction'] > 0 && tl.rules['yield-base'] > 0, tl);
  check('status-shows-rules', 'the status line reports the real negotiation, not a colour change', /kept.*yielded.*adopted.*junctions/.test(run.status), run.status);
  await setView(d, VIEW, '__playD'); await shot(d, 'play-01d-transition-after.png', { state: 'after: Manhattan grid continuing into Venice influence (normal rendering, no DNA colours)', seed: 6202, view: VIEW });
  await setView(d, ZOOM, '__playD'); await shot(d, 'play-01d-transition-zoom.png', { state: 'transition region c_-3_1, normal rendering', seed: 6202, view: ZOOM });
  // replay in Node from the browser's own history
  const history = await d.evaluate(() => __playD.exportWorlds()); const active = history.worlds.find(w => w.config.instanceId === history.active) ?? history.worlds[0];
  await writeFile('experiments/play-01d/evidence/browser-history.json', JSON.stringify(history, null, 2));
  let replayHash = null; try { replayHash = HybridSession.replay(active).stateHash(); } catch (e) { replayHash = `error: ${e.message}`; }
  check('browser-replay', 'the browser growth history (survey + pull lots + transition survey) replays exactly in Node', replayHash === run.hash, { browser: run.hash, node: replayHash });
  // Replay/Skip and Undo
  const posts = await d.evaluate(() => __playD.messages()); await d.click('#replay'); await d.waitForTimeout(300); await d.click('#skip'); await settled(d);
  check('replay-skip', 'construction Replay/Skip changes no geometry and sends no request', await d.evaluate(() => __playD.state.hash) === run.hash && await d.evaluate(() => __playD.messages()) === posts);
  await d.click('#undo'); await settled(d);
  check('undo', 'Undo of the pull gesture restores the exact post-north world and its discovery (transition region gone)', await d.evaluate(h => __playD.state.hash === h && !__playD.scene.discovery.availableAt(-3072, 900), hNorth));
  await d.click('#undo'); await settled(d); check('undo-all', 'second Undo restores the initial world', await d.evaluate(h => __playD.state.hash === h, h0));
  const recording = `<!doctype html><meta charset="utf-8"><title>PLAY-01D real growth recording</title><style>body{margin:16px;background:#222;color:white;font:14px system-ui}img{max-width:100%;display:block}input{width:75%}</style><h1>PLAY-01D · survey, then a pull from Manhattan territory into Venice influence</h1><button id="play">Play / pause</button><input id="time" type="range" min="0" max="${frames.length - 1}" value="0"><span id="stamp"></span><img id="frame"><script>const frames=${JSON.stringify(frames)};let playing=false,index=0,start=0;function show(i){index=i;frame.src='data:image/jpeg;base64,'+frames[i].data;time.value=i;stamp.textContent=((frames[i].at-frames[0].at)*1000).toFixed(0)+' ms';}play.onclick=()=>{playing=!playing;start=performance.now()-(frames[index].at-frames[0].at)*1000;};time.oninput=()=>{playing=false;show(+time.value);};function tick(t){if(playing){const elapsed=(t-start)/1000;while(index+1<frames.length&&frames[index+1].at-frames[0].at<=elapsed)index++;show(index);if(index===frames.length-1)playing=false;}requestAnimationFrame(tick);}show(0);requestAnimationFrame(tick);</script>`;
  await writeFile(`${SHOTS}/play-01d-growth-recording.html`, recording);
  check('recording', 'a real screencast covers the survey and the transition pull', frames.length > 10, { frames: frames.length });
  // seed switching (stale results must not win)
  const ox = await d.evaluate(() => __playD.view.ox);
  await d.evaluate(() => { void __playD.requestWorld('create', { config: { worldSeed: 1009, originDNA: 'manhattanGrid' } }); setTimeout(() => void __playD.requestWorld('create', { config: { worldSeed: 6202, originDNA: 'manhattanGrid', discovery: false } }), 30); });
  await d.mouse.move(600, 500); await d.mouse.down({ button: 'right' }); await d.mouse.move(700, 540, { steps: 8 }); await d.mouse.up({ button: 'right' });
  const nav = await d.evaluate(x => __playD.view.ox !== x, ox); await settled(d);
  const sw = await d.evaluate(() => ({ seed: __playD.state.config.worldSeed, discovery: __playD.state.config.discovery, discarded: __playD.metrics.discarded, mask: __playD.scene.discovery.regions.map(r => r.id), regions: __playD.scene.regions.map(r => r.id) }));
  check('seed-switch', 'interrupted seed switch: stale world discarded, camera stays navigable, mask matches the new world', nav && sw.seed === 6202 && sw.discovery === false && sw.discarded >= 1 && JSON.stringify(sw.mask) === JSON.stringify(sw.regions), sw);
  await d.close();
  // ---------- C. Debug view and seed 1009 ----------
  const dd = await open('d', '?seed=6202&debug=dna', '__playD');
  q = await dd.evaluate(() => __playD.toScreen({ x: -3072, z: -250 })); await dd.mouse.click(q.x, q.y); await dd.waitForFunction(() => __playD.state.eventCount === 1, null, { timeout: 120000 }); await settled(dd);
  const a2 = await dd.evaluate(() => __playD.toScreen({ x: -3072, z: 380 })); const z2 = await dd.evaluate(() => __playD.toScreen({ x: -3072, z: 760 }));
  await dd.mouse.move(a2.x, a2.y); await dd.mouse.down(); await dd.waitForTimeout(200); await dd.mouse.move(z2.x, z2.y, { steps: 14 });
  await dd.waitForFunction(() => __playD.metrics.commits.some(c => c.target.chunkId === 'c_-3_1'), null, { timeout: 120000 }); await dd.mouse.up(); await settled(dd);
  const sigOf = async p => p.evaluate(() => JSON.stringify(__playD.scene.geometrySignatures.chunks.find(c => c.id === 'c_-3_1')?.signatures ?? null));
  check('same-region-debug', 'with debug rendering the transition region c_-3_1 has identical geometry signatures to the normal run', await sigOf(dd) === out.regionSig && out.regionSig !== 'null', { normal: out.regionSig });
  await setView(dd, ZOOM, '__playD'); await shot(dd, 'play-01d-debug-dna.png', { state: 'debug: Venice influence (heat), kept (dark) / adopted (blue) / stitch (purple) streets, yields (red x), junctions (orange rings)', seed: 6202, view: ZOOM });
  await dd.close();
  const s1009 = await open('d', '?seed=1009', '__playD'); await setView(s1009, { s: 0.3, ox: -2400, oz: -1600 }, '__playD');
  const i1009 = await s1009.evaluate(() => ({ hash: __playD.state.hash, regions: __playD.scene.regions.length, share: null }));
  out.frontier.seed1009 = await edgeShare(s1009, '__playD'); await shot(s1009, 'play-01d-frontier-1009.png', { state: 'seed 1009 coverage', seed: 1009 });
  check('seed-1009', 'seed 1009 initializes with feature-derived coverage', i1009.regions >= 1 && out.frontier.seed1009.share < 0.7, { ...i1009, ...out.frontier.seed1009 });
  await s1009.close();
  // ---------- D. comparison page ----------
  const cp = await context.newPage(); await cp.setViewportSize({ width: 1500, height: 720 }); await cp.goto(`${BASE}/experiments/play-01d/compare.html`); await cp.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await cp.screenshot({ path: `${SHOTS}/play-01d-compare-pure-hybrid.png`, fullPage: true }); out.captures.push({ file: 'play-01d-compare-pure-hybrid.png', state: 'A pure Manhattan · B pure Venice · C transition, same terrain c_-3_1' }); await cp.close();
  check('no-errors', 'no page or console errors', out.errors.length === 0, out.errors);
} catch (e) { out.errors.push(`script: ${e.stack}`); console.error(e); }
finally { await browser.close(); }
await writeFile('experiments/play-01d/evidence/browser-verification.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); console.log(JSON.stringify({ frontier: out.frontier, perf: out.performance }).slice(0, 3000));
if (out.checks.some(c => !c.pass) || out.errors.length) process.exitCode = 1;
