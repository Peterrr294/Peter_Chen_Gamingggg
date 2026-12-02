// GROWTH-01 verification: directional urban growth (experiments/directional-growth/).
// Node checks on GrowthSession (the same module the page's worker runs), then real-mouse browser checks on the dev server
// and on the production build (vite preview of dist/). Run `npm run build` first.
// Writes ONLY experiments/directional-growth/evidence/growth-01-verification.json and new growth-01-*.png screenshots.
import { readFile, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(root, 'experiments/directional-growth');
const OUT = path.join(DIR, 'evidence/growth-01-verification.json');
const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const J = x => JSON.stringify(x);
const stable = x => JSON.stringify(x, (k, v) => (['ms', 'evaluateMs'].includes(k) ? undefined : v));
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const sha = async f => createHash('sha256').update(await readFile(f)).digest('hex');
const out = { task: 'GROWTH-01 verification', testedAt: new Date().toISOString(), node: process.version, drags: {}, checks: [], timing: {}, screenshots: {} };
const check = (id, name, pass, detail = '') => { out.checks.push({ id, name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id} · ${name}${detail ? `  ·  ${String(detail).slice(0, 260)}` : ''}`); };

const { GrowthSession } = await import(pathToFileURL(path.join(DIR, 'GrowthSession.js')).href);
const { GROWTH_POLICY: P } = await import(pathToFileURL(path.join(DIR, 'growthIntent.js')).href);
// Deterministic test drags (world metres; seed 6202, origin region c_-4_0 centred at (-4096, 0))
const D = {
  east: { from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } }, // toward a plain region, then an orphan-refused one
  south: { from: { x: -4096, z: 0 }, to: { x: -4096, z: 2048 } }, // another direction from the same state
  west: { from: { x: -4096, z: 0 }, to: { x: -5800, z: 0 } }, // toward the river (water barrier)
  diagonal: { from: { x: -4096, z: 0 }, to: { x: -2650, z: 1450 } }, // between two valid regions: branching
  intensify: { from: { x: -4250, z: -150 }, to: { x: -3950, z: -150 } }, // inside the origin region: building-only regeneration
};
out.drags = D; out.policy = P;
const sigs = s => Object.fromEntries([...s.world.chunks.values()].map(c => [c.chunkId, c.outputs.signatures]));
const t = async f => { const t0 = Date.now(); const r = await f(); return [r, Date.now() - t0]; };

// ================= Node =================
const [A, initMs] = await t(() => new GrowthSession()); const H0 = A.stateHash(); out.timing.initMs = initMs;
const [rDiagA] = await t(() => A.apply(D.diagonal));
const B = new GrowthSession(); const rDiagB = B.apply(D.diagonal);
check('V1', 'same seed + same world state + same drag = identical event record (rounds, ranks, attempts, signatures) and identical world state hash', stable(rDiagA) === stable(rDiagB) && A.stateHash() === B.stateHash() && J(sigs(A)) === J(sigs(B)), J({ hash: [A.stateHash(), B.stateHash()], grown: rDiagA.result.grown, seed: rDiagA.event.seed }));

const E = new GrowthSession(); const before = sigs(E); const rEast = E.apply(D.east);
const S = new GrowthSession(); const rSouth = S.apply(D.south);
const firstGrown = r => r.result.attempts.find(a => a.result === 'grown')?.chunkId ?? null;
check('V2', 'different directions from the same state select different valid candidates (east and south)', Boolean(firstGrown(rEast) && firstGrown(rSouth) && firstGrown(rEast) !== firstGrown(rSouth) && rEast.stateHashBefore === rSouth.stateHashBefore && rEast.stateHashBefore === H0), J({ east: rEast.result.attempts.map(a => `${a.gx},${a.gy}:${a.result}`), south: rSouth.result.attempts.map(a => `${a.gx},${a.gy}:${a.result}`), from: rEast.stateHashBefore }));

const W = new GrowthSession(); const wBefore = W.stateHash(); const rWest = W.apply(D.west);
const wRef = rWest.result.attempts.filter(a => a.result === 'refused');
check('V3', 'an invalid candidate (water barrier west of the origin) is attempted through the existing rules, refused with the recorded reason, never committed; the world is unchanged and nothing enters the undo stack', wRef.length >= 1 && rWest.result.grown.length === 0 && W.stateHash() === wBefore && !rWest.changed && W.undoStack.length === 0 && wRef.every(a => a.obstacle?.text), J(wRef.map(a => ({ at: `${a.gx},${a.gy}`, influence: a.influence, kind: a.obstacle.kind, text: a.obstacle.text }))));

const grownAll = [rDiagA, rEast, rSouth].flatMap(r => r.result.attempts.filter(a => a.result === 'grown'));
check('V4', 'every committed region is geometrically valid under the existing rules: network integrity gate "connected" (all its roads reach the city root), generated outputs present, roads and buildings counted', grownAll.length > 0 && grownAll.every(a => a.integrity?.result === 'connected' && a.counts.roadKm > 0 && a.counts.buildings > 0), J(grownAll.map(a => `${a.chunkId}:${a.integrity?.result}:${a.counts.roadKm}km:${a.counts.buildings}b`)));

const seams = grownAll.flatMap(a => a.seams.map(s => ({ region: a.chunkId, parent: a.parentChunkId, ...s })));
const parentSeams = grownAll.map(a => a.seams.find(s => s.with === a.parentChunkId));
check('V5', 'cross-cell continuity on every new boundary: terrain continuous, water continuous, roads paired with the parent region (existing seam records)', seams.length >= grownAll.length && seams.every(s => s.geometry === 'continuous' && s.hydrology === 'continuous') && parentSeams.every(s => s && s.roads.paired >= 1), J(seams.map(s => `${s.region}|${s.with}: ${s.geometry}/${s.hydrology}, roads ${s.roads.paired}/${s.roads.here}`)));

const evs = [rDiagA, rEast, rSouth, rWest];
const stopOk = evs.every(r => /^(maximum \d+ regions per event reached|maximum \d+ attempts per event reached|world region limit|no valid candidate inside the influence field|no frontier candidate inside the influence field|influence decayed)/.test(r.result.stop) && r.result.grown.length <= P.maxRegions && r.result.attempts.length <= P.maxAttempts && r.result.rounds.every((x, i, a) => !i || x.energy <= a[i - 1].energy));
check('V6', 'propagation stops under a documented termination rule, within the bounds (≤ 3 regions, ≤ 6 attempts), with non-increasing energy', stopOk, J(evs.map(r => `${r.event.id}/${r.kind}: ${r.result.grown.length} grown, ${r.result.attempts.length} attempts, E ${r.result.finalEnergy}: ${r.result.stop}`)));

const diagBranch = rDiagA.result.rounds[0].branch; const eastBranch = rEast.result.rounds.map(r => r.branch).filter(Boolean);
check('V7', 'branching only where the geometry offers two valid continuations: the diagonal drag branches (rank ratio ≥ 0.6, angle ≥ 25°, both regions generated); straight drags with a single valid continuation do not', diagBranch.taken && diagBranch.ratio >= P.branchRatio && diagBranch.angleDeg >= P.branchAngleDeg && rDiagA.result.branched && eastBranch.every(b => !b.taken) && rSouth.result.rounds.every(r => !r.branch?.taken), J({ diagonal: diagBranch, east: eastBranch.map(b => b.reason), south: rSouth.result.rounds.map(r => r.branch?.reason ?? null) }));

const I = new GrowthSession(); I.apply(D.east); const preI = sigs(I); const preCore = I.buildingsOf('c_-4_0'); const preEastBuildings = I.buildingsOf('c_-3_0').signature;
const [rInt, intMs] = await t(() => I.apply(D.intensify)); out.timing.intensifyMs = intMs;
const reg = rInt.result.regions.find(x => x.chunkId === 'c_-4_0'); const unsupported = rInt.result.regions.filter(x => x.status === 'not supported');
const ch = reg ? reg.changes : null; const nChanged = ch ? ch.changed.n + ch.added.n + ch.removed.n : 0;
check('V8', 'building-only regeneration in the origin region: base building call reproduced exactly first; roads and parcels signatures unchanged and the same parcel geometry reused; buildings changed only where the field reaches (all changes inside the field)', reg?.status === 'regenerated' && I.supportOf('c_-4_0').ok && J(sigs(I)) === J(preI) && reg.kept.parcelsSignature === preI['c_-4_0'].parcels && reg.kept.roadsSignature === preI['c_-4_0'].network && nChanged > 0 && ch.changed.inField === ch.changed.n && ch.added.inField === ch.added.n && ch.removed.inField === ch.removed.n, J({ support: I.supportOf('c_-4_0'), changes: ch, floors: reg?.floors, buildingsSignature: reg?.buildingsSignature, unsupported: unsupported.map(u => `${u.chunkId}: ${u.reason}`) }));

const afterEast = sigs(E); const kept = Object.keys(before).every(id => J(before[id]) === J(afterEast[id]));
check('V9', 'unaffected world geometry unchanged: after growth every earlier region keeps all its signatures; after intensify every other region keeps its buildings', kept && I.buildingsOf('c_-3_0').signature === preEastBuildings && preCore.signature === reg.buildingsSignature.before, J({ regionsBefore: Object.keys(before), regionsAfter: Object.keys(afterEast), eastBuildings: preEastBuildings }));

// undo: state hash, fresh replay, and re-application after undo
const U = new GrowthSession(); const u0 = U.stateHash(); const r1 = U.apply(D.east); const h1 = U.stateHash(); const r2 = U.apply(D.intensify); const h2 = U.stateHash();
const [und2, undoIntMs] = await t(() => U.undo()); const afterU2 = U.stateHash();
const [und1, undoGrowMs] = await t(() => U.undo()); const afterU1 = U.stateHash();
const again = U.apply(D.east); const replay = GrowthSession.replay([D.east]);
out.timing.undoIntensifyMs = undoIntMs; out.timing.undoGrowMs = undoGrowMs;
check('V10', 'undo restores the previous world exactly: intensify undo → state after the growth event; growth undo → initial state (region removed); re-applying the same drag after undo and a fresh replay give the identical result', afterU2 === h1 && afterU1 === u0 && und1.removed.includes('c_-3_0') && und2.reverted.includes('c_-4_0') && stable(again.result) === stable(r1.result) && U.stateHash() === h1 && replay.stateHash() === h1, J({ initial: u0, afterEast: h1, afterIntensify: h2, undo2: afterU2, undo1: afterU1, removed: und1.removed, reverted: und2.reverted, reapplied: U.stateHash(), replay: replay.stateHash() }));
out.timing.events = Object.fromEntries([['diagonal', rDiagA], ['east', rEast], ['south', rSouth], ['west', rWest], ['intensify', rInt]].map(([k, r]) => [k, { totalMs: r.ms, attempts: r.kind === 'grow' ? r.result.attempts.map(a => ({ at: `${a.gx},${a.gy}`, result: a.result, ms: a.ms })) : r.result.regions.map(g => ({ chunkId: g.chunkId, status: g.status, ms: g.ms ?? null })), evaluateMs: r.kind === 'grow' ? r.result.rounds.map(x => x.evaluateMs) : null }]));
out.events = { diagonal: rDiagA, east: rEast, south: rSouth, west: rWest, intensify: { ...rInt, result: { regions: rInt.result.regions.map(g => ({ ...g, changedGeometry: g.changedGeometry ? `${g.changedGeometry.length} polygons` : undefined })) } } };
const nodeHash = { diagonal: A.stateHash(), east: h1 };

// ================= browser =================
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4350; const PROD = 4351; const PAGE = '/experiments/directional-growth/index.html';
const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null;
let browser; const errors = [];
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, vp = { width: 1600, height: 1000 }) => { const p = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 120000 }); return p; };
  const idle = p => p.waitForFunction(() => window.__growth.idle(), null, { timeout: 240000 });
  const drag = async (p, d, steps = 12) => { const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= steps; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await p.mouse.up(); };
  const shot = async (p, name, caption) => { await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; };
  const view = (p, minX, minZ, maxX, maxZ) => p.evaluate(b => window.__growth.fitTo(...b), [minX, minZ, maxX, maxZ]);
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, regions: [...window.__growth.state.regions.keys()].sort(), last: window.__growth.state.last ? { id: window.__growth.state.last.event.id, kind: window.__growth.state.last.kind, grown: window.__growth.state.last.result.grown ?? null, stop: window.__growth.state.last.result.stop ?? null } : null, metrics: window.__growth.metrics }));

  const p = await open(DEV); const s0 = await st(p); out.timing.pageReadyMs = s0.metrics.readyMs;
  await view(p, -5700, -1300, -1500, 1600); await shot(p, 'growth-01-a-east-before.png', 'GROWTH-01 · seed 6202 · the origin region c_-4_0 before any drag; dashed squares = frontier regions (red dashed = blocked by the existing rules)');
  await drag(p, D.east); await idle(p); const sA = await st(p);
  await shot(p, 'growth-01-a-east-after.png', `GROWTH-01 · seed 6202 · drag (-4096, 0) → (-2048, 0): the city grows east into c_-3_0; the next region east is refused by the network integrity rule (red ×) · event ${sA.last?.id}`);
  await drag(p, D.west); await idle(p); const sB = await st(p);
  await shot(p, 'growth-01-b-west-constraint-after.png', 'GROWTH-01 · seed 6202 · drag (-4096, 0) → (-5800, 0): the region west is refused (water barrier: every entering road meets the river); nothing changes');
  await p.click('#undo'); await idle(p); const sE = await st(p);
  await shot(p, 'growth-01-e-undo-after.png', 'GROWTH-01 · seed 6202 · after Undo: c_-3_0 removed, world state hash equal to the initial state');
  // C · diagonal with a right-drag pan during generation (responsiveness)
  const gaps0 = (await st(p)).metrics.frameGapsMs.length;
  await drag(p, D.diagonal); await p.waitForTimeout(1500);
  const v0 = await p.evaluate(() => ({ ox: window.__growth.view.ox, oz: window.__growth.view.oz, phase: window.__growth.state.phase }));
  await p.mouse.move(800, 500); await p.mouse.down({ button: 'right' }); await p.mouse.move(700, 450, { steps: 8 }); await p.mouse.up({ button: 'right' });
  const v1 = await p.evaluate(() => ({ ox: window.__growth.view.ox, oz: window.__growth.view.oz, phase: window.__growth.state.phase }));
  await idle(p); const sC = await st(p); await view(p, -5000, -900, -2300, 2000);
  await p.evaluate(() => { if (document.getElementById('eventToggle').getAttribute('aria-pressed') !== 'true') document.getElementById('eventToggle').click(); });
  await shot(p, 'growth-01-c-branch-after.png', 'GROWTH-01 · seed 6202 · diagonal drag (-4096, 0) → (-2650, 1450): two valid continuations → branch (c_-4_1 and c_-3_0), then c_-3_1; stopped at 3 regions');
  const gaps = sC.metrics.frameGapsMs.slice(gaps0); const lt = sC.metrics.longTasks.filter(x => x.phase === 'generating');
  check('V11', 'interaction stays responsive during generation (worker): the map pans by right-drag while a region is generating; main-thread frame gaps during generation ≤ 100 ms and no long task ≥ 50 ms', v0.phase === 'generating' && v1.phase === 'generating' && (v1.ox !== v0.ox || v1.oz !== v0.oz) && gaps.length > 0 && Math.max(...gaps) <= 100 && lt.length === 0, J({ panDuringGeneration: [v0, v1], frames: gaps.length, maxFrameGapMs: Math.max(...gaps), p95: gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)], longTasks: lt }));
  out.timing.page = { events: sC.metrics.events, previewMsMax: Math.max(...sC.metrics.previewMs), previewMsMedian: sC.metrics.previewMs.slice().sort((a, b) => a - b)[Math.floor(sC.metrics.previewMs.length / 2)] };
  // page = Node. Known engine difference (as HYBRID-11/12): an edge's informational axisDeg can differ in the last digits
  // between Node's and Chrome's V8 (atan2), which changes the NETWORK signature only. So: every other signature must be
  // equal, and where the network signature differs the road geometry the page received must equal Node's point by point.
  const pageRegions = await p.evaluate(() => Object.fromEntries([...window.__growth.state.regions.values()].map(r => [r.chunkId, { sig: r.signatures, roads: r.roads.map(e => Array.from(e.p)) }])));
  const f32 = pts => Array.from(new Float32Array(pts.flatMap(q => [q.x, q.z])));
  const regionCmp = [...A.world.chunks.values()].map(c => { const pg = pageRegions[c.chunkId]; const ns = c.outputs.signatures; const other = Object.keys(ns).filter(k => k !== 'network').every(k => J(ns[k]) === J(pg?.sig[k])); const netSame = ns.network === pg?.sig.network; const roadsSame = J(A.layers.get(c.chunkId).city.network.edges.map(e => f32(e.points))) === J(pg?.roads); return { chunkId: c.chunkId, otherSignaturesEqual: other, networkSignatureEqual: netSame, roadGeometryEqual: roadsSame }; });
  check('V11b', 'page = Node: identical world state for east and after undo; after the diagonal drag every region equals Node in height, water, blocks, parcels and buildings signatures and in road geometry (point by point); a network-signature-only difference is reported (engine atan2, as HYBRID-11/12)', sA.hash === nodeHash.east && sE.hash === H0 && sB.last?.grown?.length === 0 && regionCmp.length === sC.regions.length && regionCmp.every(r => r.otherSignaturesEqual && r.roadGeometryEqual), J({ page: { east: sA.hash, undo: sE.hash, diagonal: sC.hash }, node: { ...nodeHash, initial: H0 }, regions: regionCmp }));
  // D · intensify (zoomed into the origin region)
  await view(p, -4500, -420, -3700, 120); await shot(p, 'growth-01-d-intensify-before.png', 'GROWTH-01 · seed 6202 · origin region c_-4_0 before the intensify drag (zoomed)');
  await drag(p, D.intensify); await idle(p); const sD = await st(p);
  await shot(p, 'growth-01-d-intensify-after.png', 'GROWTH-01 · seed 6202 · drag inside the city (-4250, -150) → (-3950, -150): buildings regenerated under the HYBRID-06 density rule (magenta outlines); roads and parcels unchanged; buildings outside the field unchanged');
  // V13 production build
  if (prod) { const q = await open(PROD); await drag(q, D.east); await idle(q); const sP = await st(q); check('V13', 'production build (vite preview of dist/): the page loads, a drag grows the city, and the world state equals Node', sP.hash === nodeHash.east && sP.regions.includes('c_-3_0'), J({ hash: sP.hash, regions: sP.regions, readyMs: sP.metrics.readyMs, event: sP.metrics.events })); }
  else check('V13', 'production build present', false, 'dist/experiments/directional-growth/index.html missing; run npm run build');
  check('V14', 'no browser errors', errors.length === 0, J(errors.slice(0, 5)));
  out.page = { sA, sB: { last: sB.last, hash: sB.hash }, sE: { hash: sE.hash, regions: sE.regions }, sC: { hash: sC.hash, regions: sC.regions, last: sC.last }, sD: { last: sD.last } };
} finally { if (browser) await browser.close(); dev.kill(); if (prod) prod.kill(); }

// ================= protected files =================
{
  const base = JSON.parse(await readFile(path.join(DIR, 'evidence/growth-01-protected-baseline.json'), 'utf8')); const changed = [];
  for (const [f, h] of Object.entries(base.files)) { const cur = (await exists(path.join(root, f))) ? await sha(path.join(root, f)) : 'missing'; if (cur !== h) changed.push(f); }
  const vite = (await readFile(path.join(root, 'vite.config.js'), 'utf8')).includes("directionalGrowth: 'experiments/directional-growth/index.html'");
  check('V12', 'protected experiments and shared generators unchanged (HYBRID, LAB, exhibition, city-of-cities, explorable-world, seed-terrain, growing-world, world-grid, p00b, film): only the expected build input in vite.config.js differs', changed.filter(f => f !== 'vite.config.js').length === 0 && vite, J({ files: Object.keys(base.files).length, changed }));
}
await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length;
console.log(`\nGROWTH-01: ${out.checks.length - failed} of ${out.checks.length} passed · ${path.relative(root, OUT)}`);
process.exitCode = failed ? 1 : 0;
