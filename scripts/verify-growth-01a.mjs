// GROWTH-01A verification. Run order: node scripts/diagnose-growth-01a.mjs; node scripts/measure-growth-01a-geometry.mjs;
// npm run build; node scripts/verify-growth-01a.mjs.
// Writes ONLY experiments/directional-growth/evidence/growth-01a-verification.json and new growth-01a-*.png screenshots.
// It never runs verify-growth-01.mjs (that script rewrites the validated GROWTH-01 screenshots).
import { readFile, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVD = path.join(root, 'experiments/directional-growth/evidence');
const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const OUT = path.join(EVD, 'growth-01a-verification.json');
const J = JSON.stringify; const exists = p => access(p).then(() => true, () => false);
const sha = async f => createHash('sha256').update(await readFile(f)).digest('hex');
const out = { task: 'GROWTH-01A verification', testedAt: new Date().toISOString(), node: process.version, checks: [], screenshots: {} };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${what}`); if (!pass) console.log('   ', String(detail).slice(0, 600)); };
const D = { east: { from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } }, north: { from: { x: -4096, z: 0 }, to: { x: -4096, z: -2048 } }, south: { from: { x: -4096, z: 0 }, to: { x: -4096, z: 2048 } }, diagonal: { from: { x: -4096, z: 0 }, to: { x: -2650, z: 1450 } } };
const G01 = { initial: '53a1fe4b', east: 'e6d2869a', diagonal: '280531d6' }; // GROWTH-01 verified Node hashes

// ================= Node =================
const diag = JSON.parse(await readFile(path.join(EVD, 'growth-01a-diagnosis.json'), 'utf8'));
const geo = JSON.parse(await readFile(path.join(EVD, 'growth-01a-geometry.json'), 'utf8'));
const plain = new GrowthSession(); const h0 = plain.stateHash(); const rE = plain.apply(D.east);
const dbg = new GrowthSession({ debug: true }); const d0 = dbg.stateHash(); const dE = dbg.apply(D.east); const dU = dbg.undo();
check('A1', 'world unchanged by GROWTH-01A: initial and east hashes equal the GROWTH-01 values, with and without the debug capture; undo in debug mode restores the initial state', h0 === G01.initial && rE.stateHashAfter === G01.east && d0 === G01.initial && dE.stateHashAfter === G01.east && dU.stateHash === G01.initial && dU.matchesSnapshot, J({ plain: [h0, rE.stateHashAfter], debug: [d0, dE.stateHashAfter, dU.stateHash] }));
const diagRep = GrowthSession.replay([D.diagonal]);
check('A2', 'deterministic replay: the diagonal drag gives the GROWTH-01 state hash', diagRep.stateHash() === G01.diagonal, diagRep.stateHash());
const refused = dE.result.attempts.find(a => a.result === 'refused'); const pieces = refused?.debug?.pieces ?? [];
const orphan = pieces.filter(p => p.class === 'orphan');
check('A3', 'debug capture of the refused east candidate c_-2_0 equals the gate: 3 orphan pieces totalling 841 m (+ 1 geographic-water piece), each with drawable geometry', refused?.gx === -2 && orphan.length === 3 && orphan.reduce((s, p) => s + p.lengthM, 0) === 841 && pieces.every(p => p.lines.length > 0), J(pieces.map(p => [p.componentId, p.class, p.lengthM, p.lines.length])));
const fE = diag.failures.find(f => f.drag === 'east' && f.candidate === 'c_-2_0'); const fN = diag.failures.find(f => f.drag === 'north' && f.candidate === 'c_-4_-2');
check('A4', 'cross-region ports consistent in both refusals: every expected join to a same-city neighbour exists at 0 m offset (no tolerance or snapping fault)', fE.ports.joined === fE.ports.total && fN.ports.joined === fN.ports.total && [...fE.ports.list, ...fN.ports.list].every(p => p.nearestChildPortOffsetM === 0), J({ east: [fE.ports.total, fE.ports.joined], north: [fN.ports.total, fN.ports.joined] }));
const eO = fE.pieces.filter(p => p.class === 'orphan');
check('A5', 'east orphans are genuinely disconnected: no shared node with the root network, an independent passable-land search finds a path to root roads for each (generator gap, not validator error)', eO.length === 3 && eO.every(p => p.landPathToRoot.exists && p.edgeCheck === null), J(eO.map(p => [p.componentId, p.lengthM, p.landPathToRoot.lengthM, p.belowLinkThreshold])));
const nO = fN.pieces.find(p => p.class === 'orphan');
check('A6', 'north refusal is a misclassification: the piece has no passable path to a root road inside c_-4_-2, and its land across the shared edge reaches no root road in c_-4_-1 (the edge rule assumed it did)', nO && !nO.landPathToRoot.exists && nO.edgeCheck && nO.edgeCheck.reachesRootRoadInNeighbour === false, J(nO?.edgeCheck));
const regs = geo.regions;
check('A7', 'parcels have valid street access: every parcel has a frontage line on the road edge; frontage axis equals the road axis (p90 0°); in grown regions every frontage road reaches the city root', regs.every(r => r.access.noFrontageLine === 0 && r.access.frontageAxisVsRoadDeg.p90 === 0 && r.frontageLineToRoadEdgeM.max === 0) && regs.filter(r => r.chunkId !== 'c_-4_0').every(r => r.access.frontageOnlyOffRoot === 0), J(regs.map(r => [r.chunkId, r.access.noFrontageLine, r.access.frontageOnRootRoad, r.access.frontageOnlyOffRoot])));
check('A8', 'buildings inside permitted geometry: none outside its parcel, no overlaps, none below the generator shoreline; footprint axis follows frontage (median ≤ 0.2°)', regs.every(r => r.buildings.outsideParcel === 0 && r.overlaps === 0 && r.buildings.footprintVertexBelowShoreline_blockRule === 0 && r.buildings.axisVsFrontageDeg.p50 <= 0.2), J(regs.map(r => [r.chunkId, r.buildings.outsideParcel, r.overlaps, r.buildings.footprintVertexBelowShoreline_blockRule, r.buildings.footprintVertexOnWaterCell_nearest4m])));

// ================= protected files =================
{
  const base = JSON.parse(await readFile(path.join(EVD, 'growth-01-protected-baseline.json'), 'utf8')); const changed = [];
  for (const [f, h] of Object.entries(base.files)) { const cur = (await exists(path.join(root, f))) ? await sha(path.join(root, f)) : 'missing'; if (cur !== h) changed.push(f); }
  check('A9', 'protected experiments and shared generators unchanged (same 360-file baseline as GROWTH-01; only the GROWTH-01 build input in vite.config.js differs)', changed.filter(f => f !== 'vite.config.js').length === 0, J({ files: Object.keys(base.files).length, changed }));
}

// ================= browser =================
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4360; const PROD = 4361; const PAGE = '/experiments/directional-growth/index.html';
const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null;
let browser; const errors = [];
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, q = '') => { const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}${q}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 120000 }); return p; };
  const idle = p => p.waitForFunction(() => window.__growth.idle(), null, { timeout: 240000 });
  const drag = async (p, d, steps = 12) => { const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= steps; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await p.mouse.up(); };
  const shot = async (p, name, caption) => { await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; };
  const view = (p, ...b) => p.evaluate(bb => window.__growth.fitTo(...bb), b);
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, regions: [...window.__growth.state.regions.keys()].sort(), pieces: (window.__growth.state.last?.result?.attempts ?? []).flatMap(a => (a.debug?.pieces ?? []).map(x => [a.gx, a.gy, x.class, x.lengthM])) }));

  // Debug layer, east and north refusals
  const p = await open(DEV, '?debug=network');
  await drag(p, D.east); await idle(p); const sE = await st(p);
  await view(p, -2700, -700, -1450, 600);
  await shot(p, 'growth-01a-east-refusal-debug.png', 'GROWTH-01A · seed 6202 · ?debug=network · after the east drag (-4096,0)→(-2048,0): the refused candidate c_-2_0 drawn dashed (3 orphan pieces, 841 m; 1 geographic-water piece, 758 m); blue = roads that reach the city root');
  await p.click('#undo'); await idle(p);
  await view(p, -5700, -2600, -2500, 1300); // the drag start must be on screen again after the close-up
  await drag(p, D.north); await idle(p); const sN = await st(p);
  await view(p, -4700, -2650, -3450, -1350);
  await shot(p, 'growth-01a-north-refusal-debug.png', 'GROWTH-01A · seed 6202 · ?debug=network · after the north drag (-4096,0)→(-4096,-2048): c_-4_-1 grown, c_-4_-2 refused; its 3.7 km piece (dashed) is cut off by water, joined only to a piece of c_-4_-1 that is itself water-isolated');
  check('B1', 'debug layer in the page: components and refused pieces are drawn; the east and north refusals show the same pieces as Node; the world hash after east equals GROWTH-01', sE.hash === G01.east && J(sE.pieces.filter(x => x[2] === 'orphan').map(x => x[3]).sort()) === J(orphan.map(x => x.lengthM).sort()) && sN.pieces.some(x => x[0] === -4 && x[1] === -2 && x[2] === 'orphan' && x[3] === 3692) && (await p.evaluate(() => document.querySelector('canvas') !== null)), J({ east: sE, north: sN }));

  // Waterfront: same view, GROWTH-01 4 m water drawing versus the generator shoreline
  const wf = { x0: -4200, z0: 540, x1: -4000, z1: 700 }; // c_-4_1 shore at (-4130, 610): footprints that touch a 4 m water node (measured)
  const before = await open(DEV, '?water=nearest'); await drag(before, D.south); await idle(before); await view(before, wf.x0, wf.z0, wf.x1, wf.z1);
  await shot(before, 'growth-01a-waterfront-before.png', 'GROWTH-01A · seed 6202 · south drag · c_-4_1 shore, GROWTH-01 drawing: water painted from the 4 m nearest-node mask (shore up to one node off the line the blocks were cut against)');
  const after = await open(DEV); await drag(after, D.south); await idle(after); await view(after, wf.x0, wf.z0, wf.x1, wf.z1);
  await shot(after, 'growth-01a-waterfront-after.png', 'GROWTH-01A · seed 6202 · south drag · same view: water painted at 2 m from the generator shoreline (bilinear height − water surface < 0); no building lies below it');
  const sW = await st(after); const sWb = await st(before);
  check('B2', 'waterfront drawing fix changes only the picture: both pages reach the same world state after the south drag', sW.hash === sWb.hash && sW.regions.includes('c_-4_2'), J({ before: sWb.hash, after: sW.hash }));

  if (prod) { const q = await open(PROD); await drag(q, D.east); await idle(q); const sP = await st(q); check('B3', 'production build: the page loads, the east drag grows c_-3_0 and the world hash equals GROWTH-01 / Node', sP.hash === G01.east && sP.regions.includes('c_-3_0'), J(sP)); }
  else check('B3', 'production build present (run npm run build first)', false, 'dist missing');
  check('B4', 'no page errors', errors.length === 0, J(errors));
} finally { await browser?.close(); dev.kill(); prod?.kill(); }

await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length;
console.log(`\n${out.checks.length - failed}/${out.checks.length} pass → ${path.relative(root, OUT)}`);
process.exit(failed ? 1 : 0);
