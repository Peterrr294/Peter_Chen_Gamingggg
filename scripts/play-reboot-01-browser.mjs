// REBOOT-01 browser playthrough with real pointer input (GPU Chrome, dev server on 4470):
// unknown world -> drag Manhattan card -> double-click preview -> drag Venice card -> double-click -> click / hold-and-move
// on the frontier until the two fabrics meet -> World / City / pocket / Explore views -> new World Seed -> repeat.
// Writes screenshots, experiments/reboot-01/evidence/browser-playthrough.json and an MJPEG .avi recording (no ffmpeg needed).
// Usage: node scripts/play-reboot-01-browser.mjs [seedA=6202] [seedB=6203]
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';
const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence'; mkdirSync(EV, { recursive: true });
const seedA = Number(process.argv[2] ?? 6202), seedB = Number(process.argv[3] ?? 6203);
const out = { task: 'REBOOT-01 browser playthrough', testedAt: new Date().toISOString(), seeds: [seedA, seedB], steps: [], checks: [], captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}${pass ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`); };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-precise-memory-info'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
// ---- recording: CDP screencast frames -> MJPEG AVI ----
const frames = []; const cdp = await ctx.newCDPSession(p);
cdp.on('Page.screencastFrame', async f => { frames.push({ t: f.metadata.timestamp, jpg: Buffer.from(f.data, 'base64') }); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch { /* closing */ } });
const E = (f, a) => p.evaluate(f, a); const wait = ms => p.waitForTimeout(ms);
const idle = () => p.waitForFunction(() => __reboot.idle(), null, { timeout: 60000 });
const shot = async (file, meta) => { await p.mouse.move(1435, 895); await wait(250); await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, ...meta }); };
const step = (name, data = {}) => { out.steps.push({ name, t: Date.now(), ...data }); console.log('-', name, JSON.stringify(data).slice(0, 200)); };
const scr = (x, z) => E(([x, z]) => __reboot.worldToScreen(x, z), [x, z]);
async function dragCard(dna, x, z) {
  const card = await p.locator(`.card[data-dna="${dna}"]`).boundingBox(); const a = { x: card.x + card.width / 2, y: card.y + 60 }; const b = await scr(x, z);
  await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let k = 1; k <= 24; k++) { await p.mouse.move(a.x + ((b.x - a.x) * k) / 24, a.y + ((b.y - a.y) * k) / 24); await wait(16); } await wait(150);
  const ghost = await E(d => { const g = __reboot.S.ghosts.get(d); return g ? { gx: g.gx, gy: g.gy, ok: g.ok, reason: g.reason } : null; }, dna); await p.mouse.up(); return { ghost, at: b };
}
async function foundAt(dna, cell, label) {
  const t0 = Date.now(); const { ghost, at } = await dragCard(dna, cell.x, cell.z); await wait(300);
  if (label) await shot(label, { seed: await E(() => __reboot.S.seed), state: `${dna} preview (translucent) before double-click`, cell });
  const before = await E(() => __reboot.S.origins.length); await p.mouse.dblclick(at.x, at.y);
  await p.waitForFunction(n => __reboot.S.origins.length > n, before, { timeout: 30000 }); await idle(); const res = await E(() => ({ perf: __reboot.S.perf.actions.at(-1), cards: [...document.querySelectorAll('.card')].map(c => ({ dna: c.dataset.dna, disabled: c.disabled })) }));
  step(`found ${dna}`, { cell: [cell.gx, cell.gy], ghost, ms: Date.now() - t0, perf: res.perf }); return res;
}
async function pickPair() {
  return E(() => { const M = __reboot.validCells('manhattan'); const S = __reboot.S; let best = null;
    for (const m of M) { S.origins.push({ dna: 'manhattan', x: m.x, z: m.z }); const V = __reboot.validCells('venice'); S.origins.pop();
      for (const v of V) { const d = Math.hypot(m.x - v.x, m.z - v.z); if (d > 1300) continue; let land = 0; for (let k = 1; k < 20; k++) { const x = m.x + ((v.x - m.x) * k) / 20, z = m.z + ((v.z - m.z) * k) / 20; if (__reboot.groundAt(x, z) > 0) land++; } const sc = land * 2 + (land === 19 ? 60 : 0) + m.land * 10 + v.land * 4 - Math.abs(d - 1100) / 100; if (!best || sc > best.sc) best = { m, v, sc, d, land }; } }
    return best; });
}
async function frontierTarget(fromDna) {
  return E(dna => { const S = __reboot.S; const own = S.origins.find(o => o.dna === dna), other = S.origins.find(o => o.dna !== dna); let best = null;
    for (const f of S.frontier) { const dOwn = Math.hypot(f.cx - own.x, f.cz - own.z), dOther = Math.hypot(f.cx - other.x, f.cz - other.z); if (dOwn > dOther + 150) continue; const sc = dOther + 0.35 * Math.abs((f.cx - own.x) * (other.z - own.z) - (f.cz - own.z) * (other.x - own.x)) / Math.hypot(other.x - own.x, other.z - own.z); if (!best || sc < best.sc) best = { sc, x: f.cx, z: f.cz, sV: f.sV, cached: f.cached }; }
    return best; }, fromDna);
}
async function frameBoth(dist = 2300) { await E(d => { const S = __reboot.S; const [a, b] = S.origins; __reboot.view.setOrbit({ target: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: d }, 600); }, dist); await wait(750); }
async function growToMeet(maxClicks) {
  let clicks = 0; let mixed = 0;
  for (let i = 0; i < maxClicks; i++) {
    const t = await frontierTarget(i % 2 ? 'venice' : 'manhattan'); if (!t) break; const s = await scr(t.x, t.z); await p.mouse.move(s.x, s.y); await wait(40); await p.mouse.down(); await wait(60); await p.mouse.up(); await idle(); clicks++;
    mixed = await E(() => __reboot.S.blocks.filter(b => b.sV >= 0.3 && b.sV <= 0.7).length); if (mixed >= 26 && i > 20) break;
  }
  return { clicks, mixed };
}
async function holdAndMove(fromDna, steps = 40) {
  const t = await frontierTarget(fromDna); const other = await E(d => __reboot.S.origins.find(o => o.dna !== d), fromDna); const a = await scr(t.x, t.z); const b = await scr(t.x + (other.x - t.x) * 0.6, t.z + (other.z - t.z) * 0.6);
  const n0 = await E(() => __reboot.S.blocks.length); await p.mouse.move(a.x, a.y); await p.mouse.down();
  for (let k = 1; k <= steps; k++) { await p.mouse.move(a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps); await wait(90); }
  await wait(400); await p.mouse.up(); await idle(); const n1 = await E(() => __reboot.S.blocks.length); return { blocksAdded: n1 - n0 };
}
async function playSeed(seed, tag, record = true) {
  if (seed !== (await E(() => __reboot.S.seed))) { await p.fill('#seed', String(seed)); const t = Date.now(); await p.click('#seedForm button[type="submit"]'); await p.waitForFunction(s => __reboot.S.ready && __reboot.S.seed === s, seed, { timeout: 60000 }); step('new world seed', { seed, ms: Date.now() - t }); }
  const unknown = await E(() => ({ blocks: __reboot.S.blocks.length, origins: __reboot.S.origins.length, discovered: __reboot.S.disc.a.reduce((s, v) => s + v, 0) }));
  if (record) await shot(`reboot-01-${tag}-unknown-before.png`, { seed, state: 'unknown world: slate ground, 12 x 12 interaction grid, no geometry', unknown });
  const pair = await pickPair(); step('placement pair', { seed, m: [pair.m.gx, pair.m.gy], v: [pair.v.gx, pair.v.gy], d: Math.round(pair.d) });
  const fm = await foundAt('manhattan', pair.m, record ? `reboot-01-${tag}-preview-debug.png` : null); await wait(1800);
  const fv = await foundAt('venice', pair.v, null); await wait(1800);
  check(`${tag}-cards-disabled`, 'both used DNA cards are disabled after founding', fv.cards.every(c => c.disabled), fv.cards);
  await frameBoth(); const g = await growToMeet(70); step('click growth', { seed, ...g });
  const hm = await holdAndMove('manhattan'); step('hold and move', { seed, ...hm }); const hv = await holdAndMove('venice'); step('hold and move (venice side)', { seed, ...hv });
  const g2 = await growToMeet(30); step('click growth 2', { seed, ...g2 }); await wait(2500);
  return { pair, unknown, hm, hv };
}
try {
  await p.goto('http://127.0.0.1:4470/experiments/reboot-01/index.html'); await p.waitForFunction(() => window.__reboot?.S.ready, null, { timeout: 60000 });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 50, maxWidth: 960, maxHeight: 600, everyNthFrame: 1 });
  const A = await playSeed(seedA, `s${seedA}`);
  const sum = await E(() => ({ n: __reboot.S.blocks.length, mixed: __reboot.S.blocks.filter(b => b.sV >= 0.3 && b.sV <= 0.7).length, hash: __reboot.S.hash, counts: __reboot.S.counts }));
  check('mixed-neighbourhood', 'the two cities developed into a committed mixed-DNA area (blocks with Venice share 0.3-0.7)', sum.mixed >= 10, sum);
  check('hold-and-move', 'holding and moving on the frontier commits blocks toward the pointer', A.hm.blocksAdded > 0 && A.hv.blocksAdded > 0, { hm: A.hm, hv: A.hv });
  // views over the same committed geometry
  await frameBoth(2300); await shot('reboot-01-world-after.png', { seed: seedA, view: 'World View', state: 'Manhattan and Venice grown toward each other on one shared plan', summary: sum });
  const mid = await E(() => { const b = __reboot.S.blocks.filter(b => b.sV >= 0.4 && b.sV <= 0.6); const m = b[Math.floor(b.length / 2)] ?? __reboot.S.blocks[0]; return { x: m.cx, z: m.cz, sV: m.sV }; });
  await p.keyboard.press('2'); await wait(1300); await E(m => __reboot.view.setOrbit({ target: { x: m.x, z: m.z }, yaw: -0.55, pitch: -0.62, dist: 1250 }, 700), mid); await wait(1000);
  const hBefore = await E(() => __reboot.S.hash); await shot('reboot-01-city-after.png', { seed: seedA, view: 'City View (oblique)', target: mid });
  await E(m => __reboot.view.setOrbit({ target: { x: m.x, z: m.z }, yaw: 0.9, pitch: -0.5, dist: 330 }, 900), mid); await wait(1200); await shot('reboot-01-pocket-after.png', { seed: seedA, view: 'City View, pocket scale (330 m)', target: mid });
  await E(m => __reboot.view.setOrbit({ target: { x: m.x, z: m.z }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 720 }, 700), mid); await wait(1000); await shot('reboot-01-mixed-debug.png', { seed: seedA, view: 'World View, transition area top-down (720 m)', target: mid });
  await p.keyboard.press('2'); await wait(1200); await E(m => __reboot.view.setOrbit({ target: { x: m.x, z: m.z }, yaw: 0.9, pitch: -0.5, dist: 330 }, 10), mid); await wait(300);
  await p.keyboard.press('3'); await wait(1700); const p0 = await E(() => ({ ...__reboot.view.pose })); await p.keyboard.down('KeyW'); await wait(1500); await p.keyboard.up('KeyW'); await wait(400); const p1 = await E(() => ({ ...__reboot.view.pose })); step('explore walk', { walkedM: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) });
  const ex = await E(() => ({ pose: __reboot.view.pose, mode: __reboot.view.mode })); await shot('reboot-01-explore-after.png', { seed: seedA, view: 'Explore View (street level, eye 1.7 m)', pose: ex.pose });
  await p.keyboard.press('Escape'); await wait(1200); await p.keyboard.press('1'); await wait(1200);
  const hAfter = await E(() => __reboot.S.hash); check('views-no-regeneration', 'World, City, pocket and Explore views did not change or regenerate committed geometry (hash unchanged)', hBefore === hAfter, { hBefore, hAfter });
  const exportA = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-${seedA}.json`, JSON.stringify(exportA.data)); out.seedA = { hash: exportA.data.hash, signatures: exportA.signatures, counts: exportA.counts, look: exportA.look };
  const perfA = await E(() => ({ actions: __reboot.S.perf.actions, feedback: __reboot.S.perf.feedback, frames: __reboot.view.frames.map(f => +f[0].toFixed(2)), memory: performance.memory ? { usedMB: Math.round(performance.memory.usedJSHeapSize / 1048576) } : null, vertices: __reboot.view.vertices() }));
  out.perfA = perfA;
  // a new World Seed, same loop
  const B = await playSeed(seedB, `s${seedB}`, false); await frameBoth(2300); await shot(`reboot-01-seed-${seedB}-world-after.png`, { seed: seedB, view: 'World View', state: 'second World Seed after the same core loop' });
  const sumB = await E(() => ({ n: __reboot.S.blocks.length, mixed: __reboot.S.blocks.filter(b => b.sV >= 0.3 && b.sV <= 0.7).length, hash: __reboot.S.hash }));
  check('seed-repeat', 'a new World Seed starts unknown and the core loop (place, found, grow, meet) works again', B.unknown.blocks === 0 && B.unknown.discovered === 0 && sumB.mixed >= 6, { unknown: B.unknown, sumB });
  const exportB = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-${seedB}.json`, JSON.stringify(exportB.data)); out.seedB = { hash: exportB.data.hash, counts: exportB.counts, look: exportB.look };
  out.perfB = await E(() => ({ actions: __reboot.S.perf.actions, feedback: __reboot.S.perf.feedback, seedSwitch: __reboot.S.perf.seedSwitch }));
  out.renderer = await E(() => __reboot.view.rendererName());
  // cold session: same page with the look-ahead disabled (?lookahead=0), so every development generates its blocks on request
  await p.goto(`http://127.0.0.1:4470/experiments/reboot-01/index.html?lookahead=0&seed=${seedA}`); await p.waitForFunction(() => window.__reboot?.S.ready, null, { timeout: 60000 });
  const pc = await pickPair(); await foundAt('manhattan', pc.m, null); await wait(1500); await foundAt('venice', pc.v, null); await wait(1500); await frameBoth(); const gc = await growToMeet(24); step('cold session growth', gc);
  out.perfCold = await E(() => ({ actions: __reboot.S.perf.actions, feedback: __reboot.S.perf.feedback }));
  const q = (a, k) => { const s2 = [...a].sort((x, y) => x - y); return s2.length ? s2[Math.min(s2.length - 1, Math.floor(k * s2.length))] : null; };
  const dev = [...out.perfA.actions, ...out.perfB.actions].filter(x => x.kind !== 'found'); const cachedRtt = dev.filter(x => !x.cold).map(x => x.rttMs); const coldRtt = out.perfCold.actions.filter(x => x.kind !== 'found' && x.cold).map(x => x.rttMs);
  const fb = [...out.perfA.feedback, ...out.perfB.feedback, ...out.perfCold.feedback]; const fr = out.perfA.frames.slice(200);
  out.summary = { cachedRtt: { n: cachedRtt.length, p50: q(cachedRtt, 0.5), p95: q(cachedRtt, 0.95), max: q(cachedRtt, 1) }, coldRtt: { n: coldRtt.length, p50: q(coldRtt, 0.5), p95: q(coldRtt, 0.95), max: q(coldRtt, 1) }, feedback: { n: fb.length, p50: q(fb, 0.5), p95: q(fb, 0.95), max: q(fb, 1) }, frameMs: { n: fr.length, p50: q(fr, 0.5), p95: q(fr, 0.95), p99: q(fr, 0.99) }, lookahead: { maxQueue: out.seedA.look.maxQueue, generated: out.seedA.look.lookGenerated, ms: Math.round(out.seedA.look.lookMs) } };
  check('perf-feedback', 'pointer feedback p95 < 100 ms', out.summary.feedback.p95 < 100, out.summary.feedback);
  check('perf-cached', 'cached local development (request -> committed result on the page) p95 < 500 ms', cachedRtt.length > 10 && out.summary.cachedRtt.p95 < 500, out.summary.cachedRtt);
  check('perf-cold', 'uncached local development p95 < 1000 ms (look-ahead disabled)', coldRtt.length > 10 && out.summary.coldRtt.p95 < 1000, out.summary.coldRtt);
  check('perf-frames', 'frame interval p95 < 20 ms while the look-ahead worker runs', out.summary.frameMs.p95 < 20, out.summary.frameMs);
  check('bounded-queue', 'the look-ahead queue never exceeds its bound (40 blocks)', out.summary.lookahead.maxQueue <= 40, out.summary.lookahead);
} catch (e) { out.errors.push(`script: ${e.stack}`); console.log(e); }
try { await cdp.send('Page.stopScreencast'); } catch { /* ignore */ }
check('no-errors', 'no page errors', out.errors.length === 0, out.errors);
await browser.close();
// ---- write the recording (constant 12 fps, frames repeated to keep real timing) ----
if (frames.length > 2) { const fps = 8; const t0 = frames[0].t, t1 = frames.at(-1).t; const seq = []; let k = 0; for (let t = t0; t <= t1; t += 1 / fps) { while (k + 1 < frames.length && frames[k + 1].t <= t) k++; seq.push(frames[k].jpg); } writeFileSync(`${EV}/reboot-01-playthrough.avi`, mjpegAvi(seq, fps, 960, 600)); out.recording = { file: `${EV}/reboot-01-playthrough.avi`, seconds: +(t1 - t0).toFixed(1), frames: seq.length, fps, sourceFrames: frames.length }; }
writeFileSync(`${EV}/browser-playthrough.json`, JSON.stringify(out, null, 1));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); if (out.checks.some(c => !c.pass)) process.exitCode = 1;

function mjpegAvi(jpgs, fps, w, h) { // minimal RIFF AVI 1.0 with one MJPG video stream and an idx1 index
  const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; }; const u16 = v => { const b = Buffer.alloc(2); b.writeUInt16LE(v); return b; }; const s = t => Buffer.from(t, 'ascii');
  const chunk = (id, data) => Buffer.concat([s(id), u32(data.length), data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]); const list = (type, ...parts) => { const d = Buffer.concat([s(type), ...parts]); return Buffer.concat([s('LIST'), u32(d.length), d]); };
  const max = Math.max(...jpgs.map(j => j.length)); const us = Math.round(1e6 / fps);
  const avih = chunk('avih', Buffer.concat([u32(us), u32(max * fps), u32(0), u32(0x10), u32(jpgs.length), u32(0), u32(1), u32(max), u32(w), u32(h), u32(0), u32(0), u32(0), u32(0)]));
  const strh = chunk('strh', Buffer.concat([s('vids'), s('MJPG'), u32(0), u16(0), u16(0), u32(0), u32(1), u32(fps), u32(0), u32(jpgs.length), u32(max), u32(0xffffffff), u32(0), u16(0), u16(0), u16(w), u16(h)]));
  const strf = chunk('strf', Buffer.concat([u32(40), u32(w), u32(h), u16(1), u16(24), s('MJPG'), u32(w * h * 3), u32(0), u32(0), u32(0), u32(0)]));
  const hdrl = list('hdrl', avih, list('strl', strh, strf)); const parts = []; const idx = []; let off = 4;
  for (const j of jpgs) { const c = chunk('00dc', j); idx.push(Buffer.concat([s('00dc'), u32(0x10), u32(off), u32(j.length)])); parts.push(c); off += c.length; }
  const movi = list('movi', ...parts); const body = Buffer.concat([s('AVI '), hdrl, movi, chunk('idx1', Buffer.concat(idx))]); return Buffer.concat([s('RIFF'), u32(body.length), body]);
}
