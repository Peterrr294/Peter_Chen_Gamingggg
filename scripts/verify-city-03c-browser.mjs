// CITY-03C browser verification and captures (dev server on 4470; GPU through ANGLE). Rebuilds the benchmark world in the
// page (the same nine actions as scripts/evidence-city-03c.mjs), captures every observation window before and after the
// `pocket` event with an identical top-down camera, the rule overlay, oblique City View and an Explore close-up, and checks
// the state hash against the Node benchmark. Run the Node benchmark first. Bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-03c-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
import { PocketWorld } from '../experiments/city-03c/PocketWorld.js';

const PAGE = `${process.env.CITY03C_BASE ?? 'http://127.0.0.1:4470'}/experiments/city-03c/index.html`; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const bench = JSON.parse(await readFile('experiments/city-03c/evidence/benchmark-evidence.json', 'utf8'));
const out = { task: 'CITY-03C browser verification', testedAt: new Date().toISOString(), checks: [], performance: { pockets: [], switches: [] }, captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-precise-memory-info'] });
const p = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => p.evaluate(f, a); const settled = () => p.waitForFunction(() => __city03c.settled() && !__city03c.view3d?.tween && !__city03c.studio.fly && !__city03c.pocket.anim, null, { timeout: 300000 });
const shot = async (file, meta) => { await p.mouse.move(1430, 990); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };
const WIN = Object.entries(bench.windows).map(([k, w]) => ({ k, ...w, span: k === 'B' ? 760 : 460 }));
const tag = { A1: 'a1-core', A2: 'a2-court', B: 'b-venice', C: 'c-transition' };
const topDown = async w => { await E(() => __city03c.views.mode !== 'world' && __city03c.setViewMode('world')); await settled(); await E(w => { const s = __city03c.studio; s.fly = null; __city03c.focus({ x: w.x, z: w.z }, w.span); }, w); await settled(); };
const oblique = async (w, dist) => { await topDown(w); await E(w => __city03c.setViewMode('city', { focus: { x: w.x, z: w.z } }), w); await settled();
  await E(([w, dist]) => { const v = __city03c.view3d; const o = { target: { x: w.x, y: v.groundAt(w.x, w.z), z: w.z }, yaw: 28 * Math.PI / 180, pitch: -36 * Math.PI / 180, dist }; v.orbit = o; v.pose = v.orbitPose(o); v.applyPose(); v.dirty = true; }, [w, dist]); await p.waitForTimeout(900); };
try {
  await p.goto(PAGE); await p.waitForFunction(() => window.__city03c?.composer.info && __city03c.studio.cards.length === 2, null, { timeout: 90000 });
  await E(() => __city03c.plantAt('manhattanGrid', -5, 2)); await settled(); await E(() => __city03c.plantAt('veniceWaterNetwork', -1, 0)); await settled();
  for (const id of ['origin-1', 'origin-2']) { await E(id => __city03c.confirmOrigin(id), id); await p.waitForFunction(id => __city03c.phases.get(id) === 'ESTABLISHED', id, { timeout: 300000 }); await settled(); if (await E(() => __city03c.views.mode !== 'world')) { await E(() => __city03c.setViewMode('world')); await settled(); } }
  for (const [c, gx, gy] of [['manhattanGrid', -4, 2], ['veniceWaterNetwork', -2, 0], ['manhattanGrid', -4, 1], ['manhattanGrid', -3, 1], ['manhattanGrid', -2, 1]]) { const r = await E(([c, x, y]) => __city03c.act({ kind: 'grow', city: c, gx: x, gy: y }, 'grow').then(r => r?.accepted), [c, gx, gy]); await settled(); if (!r) out.errors.push(`grow refused ${gx},${gy}`); }
  out.hashes = { world: await E(() => __city03c.state.hash), node: bench.baseHash };
  check('same-world', 'the page builds the benchmark world (same nine actions) to the Node benchmark hash', out.hashes.world === bench.baseHash, out.hashes);
  // ---------- before: identical top-down cameras, and two oblique views ----------
  for (const w of WIN) { await topDown(w); await shot(`city-03c-${tag[w.k]}-topdown-before.png`, { window: w.k, name: w.name, centre: [w.x, w.z], radiusM: w.r, camera: `top-down, span ${w.span} m`, state: 'original generator output' }); }
  for (const w of WIN.filter(x => x.k === 'A2' || x.k === 'B')) { await oblique(w, w.k === 'B' ? 620 : 520); await shot(`city-03c-${tag[w.k]}-oblique-before.png`, { window: w.k, camera: 'City View orbit, yaw 28, pitch -36', state: 'original generator output' }); }
  await topDown(WIN[0]);
  // ---------- the pocket events (same order and windows as the Node benchmark) ----------
  for (const w of WIN) {
    await topDown(w); const n0 = await E(() => __city03c.composer.info.history.length); const t = Date.now();
    const r = await E(w => __city03c.pocketHere(w.r, { x: w.x, z: w.z }).then(r => ({ accepted: r?.accepted, reason: r?.reason ?? null, record: r?.record ?? null })), w); const visibleMs = Date.now() - t; await settled();
    const n1 = await E(() => __city03c.composer.info.history.length); const ts = await E(() => __city03c.composer.timings.actions.at(-1));
    out.performance.pockets.push({ window: w.k, accepted: r.accepted, requestToVisibleMs: Math.round(ts.requestToVisibleMs), workerMs: Math.round(ts.workerMs), withSettleMs: visibleMs, grammarMs: r.record?.ms ?? null });
    if (!r.accepted || n1 !== n0 + 1) out.errors.push(`pocket ${w.k} not committed: ${r.reason}`);
    await shot(`city-03c-${tag[w.k]}-topdown-after.png`, { window: w.k, name: w.name, centre: [w.x, w.z], radiusM: w.r, camera: `top-down, span ${w.span} m (identical to before)`, state: 'after the pocket event', rules: r.record?.regions.map(g => [g.id, g.rules]) });
    await E(() => { __city03c.pocket.overlay = true; document.getElementById('pocketDebug').checked = true; __city03c.redraw(); }); await p.waitForTimeout(300);
    await shot(`city-03c-${tag[w.k]}-rules-debug.png`, { window: w.k, camera: `top-down, span ${w.span} m`, state: 'rule overlay: street wall / court ring / corner / waterfront; dashed circle = pocket window' });
    await E(() => { __city03c.pocket.overlay = false; document.getElementById('pocketDebug').checked = false; });
  }
  const pocketInfo = await E(() => document.getElementById('pocketInfo').textContent); const hist = await E(() => __city03c.composer.info.history.filter(h => h.kind === 'pocket').map(h => h.summary));
  check('pocket-events', 'four pocket events commit from the History and debug control, each one event with a summary, and the panel reports the last pocket (rules, before / after buildings)', hist.length === 4 && /Last pocket/.test(pocketInfo), { hist, pocketInfo });
  const ex = await E(() => __city03c.exportWorld()); out.history = ex;
  check('node-equal', 'after the four pocket events the browser world hash equals the Node benchmark final hash (same grammar, same inputs)', ex.resultHash === bench.finalHash, { browser: ex.resultHash, node: bench.finalHash });
  // ---------- after: oblique City View and Explore close-ups (camera only) ----------
  const h0 = await E(() => __city03c.state.hash); const a0 = await E(() => __city03c.views.acts.length);
  for (const w of WIN.filter(x => x.k === 'A2' || x.k === 'B')) {
    await oblique(w, w.k === 'B' ? 620 : 520); await shot(`city-03c-${tag[w.k]}-oblique-after.png`, { window: w.k, camera: 'City View orbit, yaw 28, pitch -36 (identical to before)', state: 'after the pocket event; neutral greybox material' });
    // frames while orbiting slowly (City View)
    const fr = await E(() => new Promise(res => { const v = __city03c.view3d; const o = v.orbit; const ts = []; const t0 = performance.now(); const step = t => { ts.push(t); o.yaw += 0.004; v.pose = v.orbitPose(o); v.applyPose(); v.dirty = true; if (t - t0 < 2000) requestAnimationFrame(step); else { const d = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b); res({ frames: ts.length, p50: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }); } }; requestAnimationFrame(step); }));
    out.performance[`cityViewFrames${w.k}`] = fr;
    const ok = await E(() => __city03c.setViewMode('explore')); await settled(); await p.waitForTimeout(700);
    if (ok) await shot(`city-03c-${tag[w.k]}-explore-after.png`, { window: w.k, camera: 'Explore View, eye 1.7 m on the nearest street to the window centre', state: 'after the pocket event' });
    else out.errors.push(`explore not available near ${w.k}`);
    await E(() => __city03c.setViewMode('world')); await settled();
  }
  out.performance.switches = await E(() => __city03c.views.timings.switches.slice(-8).map(s => ({ from: s.from, to: s.to, prepareMs: s.prepareMs ?? null, firstFrameMs: s.firstFrameMs ?? null, totalMs: s.totalMs ?? null, same: s.hashBefore === s.hashAfter })));
  const h1 = await E(() => __city03c.state.hash); const a1 = await E(() => __city03c.views.acts.length);
  check('camera-neutral', 'World / City / Explore switching and orbiting around the pockets never change the World State hash or record an action', h0 === h1 && a0 === a1 && out.performance.switches.every(s => s.same), { h0, h1, a0, a1 });
  // ---------- undo and redo of the last pocket ----------
  const before = ex.history.at(-2).resultHash; await E(() => __city03c.undoWorld()); await settled(); const hu = await E(() => __city03c.state.hash);
  const w = WIN.at(-1); await topDown(w); const rr = await E(w => __city03c.pocketHere(w.r, { x: w.x, z: w.z }).then(r => r?.accepted), w); await settled(); const hr = await E(() => __city03c.state.hash);
  check('undo-redo', 'Undo removes the last pocket event exactly (parent hash) and repeating the same pocket returns the identical hash', hu === before && rr && hr === ex.resultHash, { hu, before, hr, final: ex.resultHash });
  out.performance.heapMB = await E(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  out.performance.sceneBuildings = await E(() => __city03c.state.scene.buildings.length); out.performance.pocketParts = await E(() => __city03c.state.scene.pocketParts.length);
  check('replay', 'the exported browser world replays in Node to the identical hash', PocketWorld.replay(ex).stateHash() === ex.resultHash, ex.resultHash);
} catch (e) { out.errors.push(`script: ${e.stack}`); console.log(e); }
check('no-errors', 'no page errors during the run', out.errors.length === 0, out.errors);
await browser.close(); await writeFile('experiments/city-03c/evidence/browser-verification.json', JSON.stringify({ ...out, history: undefined }, null, 2)); if (out.history) await writeFile('experiments/city-03c/evidence/browser-history.json', JSON.stringify(out.history, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify(out.performance));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
