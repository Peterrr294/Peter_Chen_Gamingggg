// CITY-02F browser verification, captures and the founding recording (dev server on 4470). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02f-browser.mjs
// Chrome is asked for the GPU through ANGLE; the renderer actually used is recorded with the results.
import { chromium } from 'playwright-core';
import { writeFile, mkdir } from 'node:fs/promises';
import { FoundingWorld } from '../experiments/city-02f/FoundingWorld.js';

const BASE = process.env.CITY02F_BASE ?? 'http://127.0.0.1:4470'; const PAGE = `${BASE}/experiments/city-02f/index.html`; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-02F browser verification', testedAt: new Date().toISOString(), checks: [], performance: {}, captures: [], errors: [], hashes: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(1) : null }; };
const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-precise-memory-info'] });
async function open(ctx) {
  const p = await ctx.newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
  for (let i = 0; i < 30; i++) { try { await p.goto(PAGE); break; } catch { await p.waitForTimeout(1000); } }
  await p.waitForFunction(() => window.__city02f?.composer.info && __city02f.studio.cards.length === 2, null, { timeout: 90000 }); return p;
}
const H = p => ({
  E: (f, a) => p.evaluate(f, a),
  scr: w => p.evaluate(w => __city02f.toScreen(w), w),
  settled: () => p.waitForFunction(() => __city02f.settled() && !__city02f.view3d?.tween && !__city02f.studio.fly, null, { timeout: 300000 }),
  info: () => p.evaluate(() => ({ hash: __city02f.composer.info.hash ?? __city02f.state.hash, history: __city02f.composer.info.history.map(h => h.kind), acts: __city02f.views.acts.map(a => a.kind), mode: __city02f.views.mode, status: document.getElementById('status').textContent, origins: __city02f.composer.origins.map(o => ({ id: o.id, dna: o.dna, cell: o.cell, founded: o.founded })) })),
  async dragCard(dna, gx, gy) { const card = await p.locator(`.city-card[data-dna="${dna}"]`).boundingBox(); const to = await this.scr({ x: gx * 1024 + 150, z: gy * 1024 - 150 }); await p.mouse.move(card.x + 40, card.y + 40); await p.mouse.down(); for (let i = 1; i <= 20; i++) await p.mouse.move(card.x + 40 + (to.x - card.x - 40) * i / 20, card.y + 40 + (to.y - card.y - 40) * i / 20); return to; },
  ghost: (dna, gx, gy) => p.evaluate(([d, x, y]) => __city02f.ghostFor(d, x, y, true).kind, [dna, gx, gy]),
  waitGhost: (dna, gx, gy) => p.waitForFunction(([d, x, y]) => __city02f.ghostFor(d, x, y, true).kind === 'verified', [dna, gx, gy], { timeout: 120000 }),
  waitMode: mode => p.waitForFunction(m => __city02f.views.mode === m && !__city02f.view3d?.tween && (m === 'world' ? !__city02f.view3d?.visible : __city02f.view3d?.visible), mode, { timeout: 300000 }),
});
const shot = async (p, file, meta) => { await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: 6202, ...meta }); };

try {
  // ---------- recording: one drag-to-double-click founding ----------
  // No ffmpeg (Playwright video) is installed: frames come from the DevTools screencast and are encoded to WebM by the
  // browser's own MediaRecorder, replayed at their original timestamps.
  { const rctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); const rp = await open(rctx); const h = H(rp);
    const cdp = await rctx.newCDPSession(rp); const frames = [];
    cdp.on('Page.screencastFrame', f => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 72, maxWidth: 1280, maxHeight: 890, everyNthFrame: 1 });
    await rp.waitForTimeout(600); const to = await h.dragCard(M, -5, 2); await rp.waitForTimeout(300); await rp.mouse.up(); await h.waitGhost(M, -5, 2); await rp.waitForTimeout(800);
    await rp.mouse.move(to.x, to.y); await rp.waitForTimeout(300); await rp.mouse.dblclick(to.x, to.y); await h.waitMode('city'); await rp.waitForTimeout(2500);
    await cdp.send('Page.stopScreencast'); await rctx.close();
    const ectx = await browser.newContext(); const ep = await ectx.newPage(); await ep.goto('about:blank');
    await ep.evaluate(() => { window.__frames = []; });
    for (let i = 0; i < frames.length; i += 40) await ep.evaluate(batch => { window.__frames.push(...batch); }, frames.slice(i, i + 40));
    const b64 = await ep.evaluate(async () => {
      const F = window.__frames; const first = new Image(); first.src = 'data:image/jpeg;base64,' + F[0].data; await first.decode();
      const cv = document.createElement('canvas'); cv.width = first.naturalWidth; cv.height = first.naturalHeight; document.body.append(cv); const c = cv.getContext('2d');
      const rec = new MediaRecorder(cv.captureStream(30), { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 1.5e6 }); const parts = []; rec.ondataavailable = e => parts.push(e.data); rec.start(250);
      for (let i = 0; i < F.length; i++) { const img = new Image(); img.src = 'data:image/jpeg;base64,' + F[i].data; await img.decode(); c.drawImage(img, 0, 0); const dt = i + 1 < F.length ? (F[i + 1].t - F[i].t) * 1000 : 500; await new Promise(r => setTimeout(r, Math.min(1500, Math.max(16, dt)))); }
      await new Promise(r => { rec.onstop = r; rec.stop(); }); const buf = new Uint8Array(await new Blob(parts, { type: 'video/webm' }).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s);
    });
    await ectx.close(); await writeFile(`${SHOTS}/city-02f-double-click-founding.webm`, Buffer.from(b64, 'base64'));
    out.recording = { frames: frames.length, seconds: +(frames.at(-1).t - frames[0].t).toFixed(1), bytes: Buffer.from(b64, 'base64').length, method: 'DevTools screencast (JPEG) -> MediaRecorder WebM (VP8), original frame timing, long idle gaps capped at 1.5 s' };
    out.captures.push({ file: 'city-02f-double-click-founding.webm', seed: 6202, state: 'recording: drag the Manhattan card to chunk (-5, 2), wait for the verified ghost, double-click it; founding, construction stages, automatic City View' }); }

  // ---------- main session ----------
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); const p = await open(ctx); const h = H(p); const E = h.E;
  out.renderer = await E(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); const x = gl?.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : null; });
  // F1 card drag and ghost placement; the ghost stays after release and remains editable
  let to = await h.dragCard(M, -5, 2); await p.mouse.up(); await p.waitForFunction(() => __city02f.composer.origins.length === 1, null, { timeout: 60000 }); await h.waitGhost(M, -5, 2); await h.settled();
  let I = await h.info(); const ph1 = await E(() => __city02f.phases.get('origin-1'));
  check('card-drag-ghost', 'dropping the Manhattan card plants origin-1 in chunk (-5, 2); its ghost stays on the map after release (verified preview) in state PREVIEWING', I.origins[0]?.cell.gx === -5 && I.origins[0].cell.gy === 2 && !I.origins[0].founded && ph1 === 'PREVIEWING' && (await h.ghost(M, -5, 2)) === 'verified', { I, ph1 });
  await p.mouse.move(700, 996); await shot(p, 'city-02f-a-ghost-placed-after.png', { state: 'A. Manhattan card dropped on chunk (-5, 2): persistent verified ghost, "double-click to found · drag to move"; no Found button' });
  const buttons = await E(() => [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /found|generate/i.test(t)));
  check('no-found-button', 'there is no Found or Generate button anywhere; the origin list shows the founding state instead', buttons.length === 0 && (await E(() => document.querySelectorAll('#originList .phase-tag').length)) === 1, buttons);
  // ghost editing: drag the ghost (anywhere in its chunk) to (-6, 2) and back
  for (const [a, b] of [[-5, -6], [-6, -5]]) { const s = await h.scr({ x: a * 1024 + 220, z: 2 * 1024 + 200 }), e = await h.scr({ x: b * 1024 + 220, z: 2 * 1024 + 200 }); await p.mouse.move(s.x, s.y); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(s.x + (e.x - s.x) * i / 12, s.y + (e.y - s.y) * i / 12); await p.waitForTimeout(350); await p.mouse.up(); await p.waitForFunction(gx => __city02f.composer.origins[0].cell.gx === gx, b, { timeout: 60000 }); await h.settled(); }
  I = await h.info(); check('ghost-editable', 'the planted, unfounded ghost is moved by dragging inside its chunk (two move events, same origin id)', I.history.join() === 'plant,move,move' && I.origins[0].cell.gx === -5, I.history);
  // camera does not move during a card drag; double-click on an empty chunk does nothing
  { const v0 = await E(() => ({ s: __city02f.view.s, ox: __city02f.view.ox })); await h.dragCard(V, 0, -1); await p.keyboard.press('Digit2'); const m = await E(() => [__city02f.views.mode, document.getElementById('status').textContent]); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(400);
    // Grow mode: a double-click on an empty chunk does nothing at all
    await E(() => __city02f.setMode('world')); const e = await h.scr({ x: 3 * 1024, z: 5 * 1024 }); const acts0 = (await h.info()).acts.length; const ig0 = await E(() => __city02f.views.ignoredDblclicks); await p.mouse.dblclick(e.x, e.y); await p.waitForTimeout(500); await h.settled(); const v1 = await E(() => ({ s: __city02f.view.s, ox: __city02f.view.ox })); const a1 = (await h.info()).acts;
    // Plant mode: the first click may plant (click alternative to dragging a card) but the gesture never founds the new origin
    await E(() => __city02f.setMode('setup')); await p.mouse.dblclick(e.x, e.y); await p.waitForTimeout(800); await h.settled(); const a2 = (await h.info()); const ig2 = await E(() => __city02f.views.ignoredDblclicks);
    check('drag-and-dblclick-guards', 'during a card drag the camera-mode key is refused (mode stays World); in Grow mode a double-click on an empty chunk does nothing (no event, no zoom); in Plant mode it may plant through the click alternative but never founds the origin it just placed', m[0] === 'world' && /Finish the drag/.test(m[1]) && a1.length === acts0 && v1.s === v0.s && a2.acts.slice(acts0).join() === 'plant' && !a2.history.includes('found') && ig2 >= ig0 + 2, { m, v0, v1, grow: a1.slice(acts0), plant: a2.acts.slice(acts0), history: a2.history });
    await p.locator('#undo').click(); await p.waitForFunction(n => __city02f.composer.info.history.length === n - 1, a2.history.length, { timeout: 120000 }); await h.settled(); } // remove that extra origin again
  // F2-F4 double-click confirmation: exactly one founding; a second double-click while generating is ignored
  { to = await h.scr({ x: -5 * 1024 + 150, z: 2 * 1024 - 150 }); const before = await h.info(); await p.mouse.dblclick(to.x, to.y); await p.waitForFunction(() => __city02f.phases.get('origin-1') === 'GENERATING', null, { timeout: 30000 });
    await p.waitForTimeout(150); await p.mouse.dblclick(to.x, to.y); await p.mouse.move(700, 996); await shot(p, 'city-02f-b-generating-after.png', { state: 'B. double-click accepted: the ghost shows "founding · terrain event and city generation…" while the world worker founds the city' });
    await h.waitMode('city'); await p.waitForTimeout(2200); await h.settled(); I = await h.info(); const log = await E(() => { const o = __city02f.phaseLog.filter(x => x.origin === 'origin-1'); return [o[0]?.from, ...o.map(x => x.to)]; }); /* origin-1 entered PREVIEWING from DRAGGING (its card drop) */ const rec = await E(() => __city02f.views.timings.founding.at(-1)); const dup = await E(() => __city02f.views.duplicateConfirmations);
    out.founding = rec; out.hashes.afterManhattan = I.hash;
    check('one-founding-per-dblclick', 'one double-click produced exactly one found event (no grow, no second found); a second double-click during generation was ignored', I.acts.filter(k => k === 'found').length === 1 && I.history.filter(k => k === 'found').length === 1 && !I.history.includes('grow') && dup >= 1 && I.history.length === before.history.length + 1, { history: I.history, acts: I.acts, dup });
    check('founding-states', 'states follow DRAGGING -> PREVIEWING -> CONFIRMING -> GENERATING -> ESTABLISHED; the founding used the verified ghost and the committed city equals it (six signatures, same runtime)', log.join() === 'DRAGGING,PREVIEWING,CONFIRMING,GENERATING,ESTABLISHED' && rec.preview === 'verified' && rec.previewMatches === true && rec.accepted, { log, rec });
    check('city-view-default', 'after the construction stages the view changes to City View on its own (automatic, never during a drag) and reveals the founded chunk in 3D', I.mode === 'city' && (await E(() => __city02f.views.timings.switches.some(s => s.reason === 'after founding'))), I.mode);
    await shot(p, 'city-02f-d-city-view-after.png', { state: 'D. City View: oblique 3D model of the founded Manhattan chunk (committed terrain, streets and 1,721 extruded buildings)', chunk: 'c_-5_2' }); }
  // F8 City View: orbit, zoom, minimap footprint and compass
  { const c0 = await E(() => ({ ...__city02f.view3d.orbit, target: { ...__city02f.view3d.orbit.target } })); await p.mouse.move(900, 500); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(900 + i * 12, 500 + i * 3); await p.mouse.up(); await p.mouse.wheel(0, -300); await p.waitForTimeout(400);
    const c1 = await E(() => { const v = __city02f.view3d; const fp = v.footprint(); const t = v.orbit.target; let ins = false; for (let i = 0, j = fp.length - 1; i < fp.length; j = i++) { if ((fp[i].z > t.z) !== (fp[j].z > t.z) && t.x < ((fp[j].x - fp[i].x) * (t.z - fp[i].z)) / (fp[j].z - fp[i].z) + fp[i].x) ins = !ins; } return { yaw: v.orbit.yaw, pitch: v.orbit.pitch, dist: v.orbit.dist, compass: __city02f.views.compassYaw, poseYaw: v.pose.yaw, footprintHasTarget: ins, miniKeyHasPose: __city02f.studio.miniKey.includes(v.poseKey()) }; });
    check('city-view', 'City View is an oblique 3D view (pitch between -80 and -20 deg) with orbit and zoom; the minimap draws the camera footprint containing the orbit target, and the compass follows the camera heading', c1.pitch < -20 * Math.PI / 180 && c1.pitch > -80 * Math.PI / 180 && Math.abs(c1.yaw - c0.yaw) > 0.1 && c1.dist < c0.dist && c1.footprintHasTarget && Math.abs(c1.compass + c1.poseYaw) < 1e-9 && c1.miniKeyHasPose, { c0, c1 }); }
  // F9 Explore View: eye level, keyboard movement with bounded speed, collision
  { await p.keyboard.press('Digit3'); await h.waitMode('explore'); const e0 = await E(() => { const v = __city02f.view3d; return { ...v.pose, eye: v.pose.y - v.surfaceAt(v.pose.x, v.pose.z) }; });
    await p.keyboard.down('KeyW'); await p.waitForTimeout(2000); await p.keyboard.up('KeyW'); await p.waitForTimeout(300); const e1 = await E(() => ({ ...__city02f.view3d.pose, max: __city02f.view3d.stats.maxSpeed }));
    await p.keyboard.down('Shift'); await p.keyboard.down('KeyW'); await p.waitForTimeout(1200); await p.keyboard.up('KeyW'); await p.keyboard.up('Shift'); await p.waitForTimeout(300); const e2 = await E(() => ({ max: __city02f.view3d.stats.maxSpeed }));
    await p.mouse.move(700, 996); await shot(p, 'city-02f-e-explore-view-after.png', { state: 'E. Explore View: eye level (1.7 m) on a Manhattan street between the extruded buildings; W A S D to walk, drag to look', pose: e1 });
    // collision: face the nearest building and keep walking
    await E(() => { const v = __city02f.view3d; let best = null; for (const b of v.chunkAt(v.pose.x, v.pose.z).data.buildings) { let x = 0, z = 0; const n = b.p.length / 2; for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; } x /= n; z /= n; const d = Math.hypot(x - v.pose.x, z - v.pose.z); if (!best || d < best.d) best = { d, x, z }; } v.pose.yaw = Math.atan2(best.x - v.pose.x, -(best.z - v.pose.z)); v.pose.pitch = 0; v.applyPose(); window.__inside = 0; window.__probe = setInterval(() => { if (v.insideBuilding(v.pose.x, v.pose.z)) window.__inside++; }, 50); });
    const col0 = await E(() => __city02f.view3d.stats.collisions); await p.keyboard.down('KeyW'); await p.waitForTimeout(4000); await p.keyboard.up('KeyW'); await p.waitForTimeout(200);
    const col = await E(() => { clearInterval(window.__probe); return { collisions: __city02f.view3d.stats.collisions, inside: window.__inside }; });
    const ef = await E(() => __city02f.view3d.stats.exploreFrameMs); out.performance.exploreFrames = stats(ef); out.performance.exploreFps = +(1000 / stats(ef).p50).toFixed(0);
    check('explore-view', 'Explore View is real 3D at eye level (1.7 m above the committed surface); W moves along the street at most 6 m/s (Shift at most 18 m/s); walking into a building is stopped by collision and the eye never enters a footprint', Math.abs(e0.eye - 1.7) < 0.3 && Math.hypot(e1.x - e0.x, e1.z - e0.z) > 5 && e1.max <= 6.05 && e2.max <= 18.1 && e2.max > 6.5 && col.collisions > col0 && col.inside === 0, { e0, e1: { x: e1.x, z: e1.z, max: e1.max }, e2, col });
    await p.keyboard.press('Escape'); await h.waitMode('city'); }
  // F7 World View navigation (2D) and continuity of the focus
  { const t0 = await E(() => ({ ...__city02f.view3d.orbit.target })); await p.keyboard.press('Digit1'); await h.waitMode('world'); const c = await E(() => { const v = __city02f.view; return { x: v.ox + v.w / v.s / 2, z: v.oz + v.h / v.s / 2 }; });
    const a0 = (await h.info()).acts.length; await p.mouse.move(900, 500); await p.mouse.wheel(0, 240); await p.mouse.down({ button: 'right' }); await p.mouse.move(820, 460, { steps: 6 }); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(300);
    const box = await p.locator('#minimap').boundingBox(); await p.mouse.click(box.x + 70, box.y + 120); await p.waitForTimeout(300); const after = await h.info();
    check('world-view', 'World View returns centred on the City View target (focus kept within 1 m); wheel zoom, right-drag pan and minimap clicks navigate without any world action', Math.hypot(c.x - t0.x, c.z - t0.z) < 1 && after.acts.length === a0 && after.mode === 'world', { t0, c, acts: [a0, after.acts.length] });
    await E(() => __city02f.focus({ x: -5 * 1024, z: 2 * 1024 }, 5200)); await p.waitForTimeout(500); await p.mouse.move(700, 996); await shot(p, 'city-02f-c-world-view-after.png', { state: 'C. World View: north-up cartographic map with the founded Manhattan city, growth candidates, minimap viewport and compass' }); }
  // F10 transitions are smooth and interruptible
  { const n0 = await E(() => __city02f.view3d.stats.interrupted); void E(() => __city02f.setViewMode('city')); await p.waitForFunction(() => __city02f.view3d?.tween, null, { timeout: 30000 }); await p.waitForTimeout(250); await p.mouse.move(1000, 520); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(400);
    const s = await E(() => ({ interrupted: __city02f.view3d.stats.interrupted, mode: __city02f.views.mode, tween: Boolean(__city02f.view3d.tween), orbit: Boolean(__city02f.view3d.orbit) }));
    check('transition-interrupt', 'a running World -> City transition is interrupted by a press on the 3D view: the camera stays where it is, in City View with a valid orbit', s.interrupted === n0 + 1 && s.mode === 'city' && !s.tween && s.orbit, s); }
  // F13 camera cycles change neither the World State nor the geometry
  { const k = async () => { const r = await E(() => __city02f.rpc('city3d', { chunkIds: null })); return { hash: r.state.hash, keys: r.result.chunks.map(c => [c.id, c.key, JSON.stringify(c.signatures)]) }; };
    const before = await k(); const a0 = (await h.info()).acts.length;
    for (let i = 0; i < 2; i++) { for (const m of ['explore', 'city', 'world', 'city']) { await E(m => __city02f.setViewMode(m), m); await h.waitMode(m); } }
    const after = await k(); const a1 = (await h.info()).acts.length;
    check('camera-invariance', 'two cycles City -> Explore -> City -> World -> City leave the World State hash and every chunk geometry key and signature unchanged, and send no world action', before.hash === after.hash && JSON.stringify(before.keys) === JSON.stringify(after.keys) && a0 === a1, { before, after, acts: [a0, a1] });
    out.hashes.cameraCycle = before.hash; out.hashes.chunks = before.keys; }
  // F5 rollback after a failed founding, then a successful confirmation
  { await p.keyboard.press('Digit1'); await h.waitMode('world'); await E(() => __city02f.focus({ x: -2560, z: 0 }, 9000)); await p.waitForTimeout(300); await h.dragCard(V, 0, -1); await p.mouse.up(); await p.waitForFunction(() => __city02f.composer.origins.length === 2, null, { timeout: 60000 }); await h.waitGhost(V, 0, -1); await h.settled();
    const before = await h.info(); const armed = await E(() => __city02f.rpc('injectFoundFault').then(r => r.result)); to = await h.scr({ x: 150, z: -1024 - 150 }); await p.mouse.dblclick(to.x, to.y);
    await p.waitForFunction(() => __city02f.phaseLog.some(x => x.origin === 'origin-2' && x.failed), null, { timeout: 300000 }); await h.settled(); const after = await h.info(); const failure = await E(() => __city02f.composer.info.foundingFailures.at(-1));
    await p.mouse.move(700, 996); await shot(p, 'city-02f-f-rollback-debug.png', { state: 'F. injected founding fault (labelled test hook) after core-chunk generation: founding refused, world unchanged, Venice ghost still editable', failure });
    check('founding-rollback', 'a founding that fails after the chunk was generated is refused: hash and history unchanged, the session snapshot removed the residue, and the Venice ghost returns to PREVIEWING', armed.armed && after.hash === before.hash && after.history.join() === before.history.join() && failure?.restored === true && (await E(() => __city02f.phases.get('origin-2'))) === 'PREVIEWING' && /Founding failed/.test(after.status), { armed, failure, status: after.status });
    await p.mouse.dblclick(to.x, to.y); await h.waitMode('city'); await h.settled(); const ok = await h.info();
    check('founding-after-rollback', 'double-clicking the ghost again founds Venice once', ok.history.filter(k => k === 'found').length === 2 && ok.origins[1].founded, ok.history); out.hashes.afterVenice = ok.hash; }
  // F6 undo and replay
  { await p.keyboard.press('Digit1'); await h.waitMode('world'); const ex = await E(() => __city02f.exportWorld()); await p.locator('#undo').click(); await p.waitForFunction(n => __city02f.composer.info.history.length === n - 1, ex.history.length, { timeout: 300000 }); await h.settled();
    const u = await h.info(); const ph = await E(() => __city02f.phases.get('origin-2')); const R = FoundingWorld.replay(ex);
    check('undo-replay', 'Undo removes the Venice founding exactly (previous hash) and its ghost is editable again (PREVIEWING); the exported browser history replays in Node to the identical hash', u.hash === ex.history.at(-2).resultHash && ph === 'PREVIEWING' && R.stateHash() === ex.resultHash, { undo: u.hash, expected: ex.history.at(-2).resultHash, ph, replay: R.stateHash(), exported: ex.resultHash });
    out.history = ex; out.hashes.exported = ex.resultHash; }
  // F12 no accidental growth during all navigation
  { const I2 = await h.info(); check('no-accidental-growth', 'across the whole session (drags, double-clicks, camera modes, minimap) the only world actions were plant, move and found (plus the requested undo): no grow or Touch/Pull event', I2.acts.every(k => ['plant', 'move', 'found'].includes(k)) && !I2.history.some(k => k === 'grow' || k === 'play'), I2.acts); }
  // performance
  const perf = await E(() => ({ switches: __city02f.views.timings.switches, transitions: __city02f.view3d.stats.transitions, builds: __city02f.view3d.stats.builds, renderMs: __city02f.view3d.stats.renderMs, mem: __city02f.view3d.memory(), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, founding: __city02f.views.timings.founding, packet: __city02f.views.lastPacket }));
  const byLabel = {}; for (const t of perf.transitions.filter(t => !t.interrupted)) (byLabel[t.label] ??= []).push(t);
  out.performance.transitions = Object.fromEntries(Object.entries(byLabel).map(([k, v]) => [k, { n: v.length, plannedMs: v[0].plannedMs, ms: stats(v.map(t => t.ms)), frames: stats(v.flatMap(t => t.frames)) }]));
  out.performance.switches = perf.switches.map(s => ({ from: s.from, to: s.to, reason: s.reason, prepareMs: s.prepareMs ?? null, firstFrameMs: s.firstFrameMs ?? null, totalMs: s.totalMs ?? null, fetched: s.fetched ?? null }));
  out.performance.chunkBuildMs = perf.builds; out.performance.renderMs = stats(perf.renderMs); out.performance.memory = { ...perf.mem, heapMB: perf.heapMB }; out.performance.founding = perf.founding; out.performance.packet = perf.packet;
  const allFrames = perf.transitions.filter(t => !t.interrupted).flatMap(t => t.frames);
  check('smooth-transitions', 'camera transitions are animated (planned 800-1300 ms) with frame intervals p95 under 25 ms', stats(allFrames).p95 < 25 && Object.keys(byLabel).length >= 4, out.performance.transitions);
} catch (e) { out.errors.push(`script: ${e.stack}`); console.log(e); }
check('no-errors', 'no page errors during the run', out.errors.length === 0, out.errors);
await browser.close();
await mkdir('experiments/city-02f/evidence', { recursive: true });
await writeFile('experiments/city-02f/evidence/browser-verification.json', JSON.stringify({ ...out, history: undefined }, null, 2));
if (out.history) await writeFile('experiments/city-02f/evidence/browser-history.json', JSON.stringify(out.history, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify({ renderer: out.renderer, explore: out.performance.exploreFrames, founding: out.founding && { ack: out.founding.ackFrameMs, result: out.founding.resultMs, worker: out.founding.workerMs, first: out.founding.firstConstructionFrameMs } }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
