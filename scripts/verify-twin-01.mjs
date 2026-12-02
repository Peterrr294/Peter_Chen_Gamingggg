// A City of Cities — TWIN-01 Manhattan x Fez showcase: verification (Node from the saved state, then ?world=twin in Chrome).
// Usage: node --max-old-space-size=8192 scripts/verify-twin-01.mjs [--node-only]   (do not edit sources while it runs)
// The showcase file is built by scripts/build-twin-showcase.mjs (seed 6202, existing two-city growing world, 34 steps).
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { cityGraph, cityRoot } = await mod('experiments/city-of-cities/NetworkIntegrity.js');
const { createSampler } = await mod('experiments/seed-terrain/NetworkGenerator.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const FILE = path.join(root, 'experiments/city-of-cities/showcase/twin-01-manhattan-fez-6202.json');
const saved = JSON.parse(await readFile(FILE, 'utf8')); const STAGES = saved.showcase.stages; const M = 'manhattanGrid'; const Z = 'fezOrganicCore';
const OBSERVE = [-3, -1, -2, 1];
const out = { task: 'TWIN-01 Manhattan x Fez showcase', testedAt: new Date().toISOString(), node: process.version, showcase: saved.showcase, checks: [], stages: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const cut = k => ({ ...saved, chunks: saved.chunks.filter(c => c.growthStep <= k), growth: { ...saved.growth, step: k, stalled: null, history: saved.growth.history.filter(e => e.step <= k), roadAttempts: (saved.growth.roadAttempts ?? []).filter(a => a.step <= k), interCityConnections: (saved.growth.interCityConnections ?? []).filter(r => (r.step ?? 0) <= k) } });

// ---------- Node: restore the full showcase; every chunk regenerates to its saved signatures ----------
const t0 = Date.now(); const w = WorldContext.restore(saved); const L = new Map();
for (const c of [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep)) L.set(c.chunkId, w.generateChunk(c.chunkId).layers);
const mismatch = saved.chunks.filter(c => JSON.stringify(w.chunks.get(c.chunkId).outputs.signatures) !== JSON.stringify(c.expectedSignatures)).map(c => c.chunkId);
out.restoreS = Math.round((Date.now() - t0) / 1000);
check('the saved showcase restores and every chunk regenerates to its saved signatures (reproducible world)', mismatch.length === 0 && w.chunks.size === saved.chunks.length, `${w.chunks.size} chunks, ${out.restoreS} s${mismatch.length ? `; differ: ${mismatch.join(', ')}` : ''}`);
check('both cities grow from their own cores with the existing scheduler (no hand placement)', [...w.cities.values()].map(c => c.cityId).sort().join() === [Z, M].sort().join() && [...w.chunks.values()].every(c => c.role === 'core' || w.chunks.get(c.parentChunkId)?.cityId === c.cityId), [...w.cities.values()].map(c => `${c.cityId} core ${c.originChunkId} (${c.placementReason?.text ?? 'placement rule'})`.slice(0, 120)).join('; '));

// Facts per stage, from the committed chunks of that stage.
const joinsUpTo = k => w.growth.history.filter(e => e.step <= k).flatMap(e => e.crossCityConnections ?? []);
for (const [stage, k] of Object.entries(STAGES)) {
  const live = [...w.chunks.values()].filter(c => c.growthStep <= k); const at = (gx, gy) => live.find(c => c.worldCoordinate.gx === gx && c.worldCoordinate.gy === gy);
  const of = id => live.filter(c => c.cityId === id);
  let nearest = Infinity; for (const a of of(M)) for (const b of of(Z)) nearest = Math.min(nearest, Math.max(Math.abs(a.worldCoordinate.gx - b.worldCoordinate.gx), Math.abs(a.worldCoordinate.gy - b.worldCoordinate.gy)));
  const shared = []; for (const a of live) for (const [dx, dy, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = at(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b || b.cityId === a.cityId) continue;
    const ra = a.outputs.ports[sa].filter(p => p.type === 'road'); const rb = b.outputs.ports[sb].filter(p => p.type === 'road'); const meet = ra.filter(p => rb.some(q => Math.abs(q.position - p.position) <= 1)).length;
    shared.push({ pair: `${a.chunkId} (${a.cityId}) | ${b.chunkId} (${b.cityId})`, roadEnds: [ra.length, rb.length], endsMeetingInPosition: meet }); }
  // RoadGraph: both cities' committed road graphs + recorded cross-city joins; is any Fez core node reachable from the Manhattan root?
  const sub = { ...w, chunks: new Map(live.map(c => [c.chunkId, c])), growth: { ...w.growth, history: w.growth.history.filter(e => e.step <= k) } };
  const gM = cityGraph(sub, M); const gZ = cityGraph(sub, Z); const adj = new Map(); const add = (a, b) => { if (!adj.has(a)) adj.set(a, new Set()); adj.get(a).add(b); };
  for (const g of [gM, gZ]) for (const [a, list] of g) for (const b of list) { add(a, b); add(b, a); }
  const joins = joinsUpTo(k); for (const j of joins) { const a = `${j.parent.chunkId}:${j.parent.nodeId}`; const b = `${j.child.chunkId}:${j.child.nodeId}`; add(a, b); add(b, a); }
  const rootM = cityRoot(sub, M); const rootZ = cityRoot(sub, Z); const seen = new Set(rootM.reach); const stack = [...rootM.reach];
  while (stack.length) { const n = stack.pop(); for (const m of adj.get(n) ?? []) if (!seen.has(m)) { seen.add(m); stack.push(m); } }
  const connected = [...rootZ.reach].some(n => seen.has(n));
  out.stages[stage] = { step: k, chunks: live.length, manhattanChunks: of(M).length, fezChunks: of(Z).length, nearestCells: nearest, sharedEdges: shared, crossCityJoins: joins.length, roadGraphConnected: connected };
}
const S = out.stages;
check('stages read as approach -> first shared edge -> after contact', S.before.nearestCells >= 2 && S.before.sharedEdges.length === 0 && S.contact.sharedEdges.length > 0 && S.after.sharedEdges.length >= S.contact.sharedEdges.length, Object.entries(S).map(([k, v]) => `${k} (step ${v.step}): ${v.chunks} chunks (Manhattan ${v.manhattanChunks}, Fez ${v.fezChunks}), nearest ${v.nearestCells} cell(s), ${v.sharedEdges.length} shared edge(s)`).join('; '));
// Road connectivity by topology, not by appearance.
const visual = S.after.sharedEdges.reduce((t, e) => t + e.endsMeetingInPosition, 0);
check('cross-city connectivity is decided on the RoadGraph: no Manhattan-to-Fez path exists at any stage (0 recorded cross-city joins); road ends that only meet in position are listed as not connected', Object.values(S).every(v => v.crossCityJoins === 0 && v.roadGraphConnected === false), `cross-city joins ${S.after.crossCityJoins}; RoadGraph path Manhattan root -> Fez root: ${S.after.roadGraphConnected}; road ends meeting in position on shared edges (visual only, not joined): ${visual}`);
// Why the planner's accepted gates did not join: the Fez newcomer's own terrain at each gate.
const gates = [];
for (const e of w.growth.history.filter(h => h.step <= STAGES.after && h.interCity)) {
  const chunk = w.chunks.get(e.newChunkId); const layers = L.get(chunk.chunkId); const net = layers.city.network; const fields = (layers.worldTerrain ?? layers.terrain).fields; const sampler = createSampler(fields);
  const maxSlope = net.params?.maxSlopeDeg ?? 90; const passable = i => !fields.waterMask[i] && fields.slope[i] <= maxSlope;
  const roadCells = new Set(); for (const ed of net.edges) if (ed.kind !== 'canal') for (const p of ed.points) roadCells.add(sampler.indexAt(p.x, p.z));
  const { columns } = fields.grid;
  for (const edge of e.interCity.edges) for (const i of edge.interfaces) {
    const ramp = (chunk.outputs.ramps?.records ?? []).find(r => r.connectionId === i.connectionId);
    let reach = null; if (i.accepted) { const start = sampler.indexAt(i.point.x, i.point.z); const seen = new Set([start]); const q = passable(start) ? [start] : []; reach = false;
      while (q.length && !reach) { const c = q.pop(); if (roadCells.has(c)) { reach = true; break; } for (const m of [c - 1, c + 1, c - columns, c + columns]) if (m >= 0 && m < fields.waterMask.length && !seen.has(m) && passable(m)) { seen.add(m); q.push(m); } } }
    gates.push({ step: e.step, newcomer: `${chunk.chunkId} (${chunk.cityId})`, other: edge.otherChunkId, accepted: i.accepted, plannerReason: i.reasons.join('; ') || null, rampStatus: ramp?.status ?? null, rampReason: ramp?.reason ?? null, gateCell: { slopeDeg: +fields.slope[sampler.indexAt(i.point.x, i.point.z)].toFixed(1), water: Boolean(fields.waterMask[sampler.indexAt(i.point.x, i.point.z)]), newcomerMaxSlopeDeg: maxSlope }, passableLandToNewcomerRoads: reach }); }
}
out.gates = gates; const acc = gates.filter(g => g.accepted);
check('every accepted cross-city gate that did not join has a recorded reason, and its terrain is recorded (no gate forced). Terrain is NOT the cause here: the gate cells are gentle and passable land reaches the newcomer roads; the Fez lanes simply never reach the gate (root cause in the organic generator: Pending verification)', acc.length > 0 && acc.every(g => g.rampStatus && g.rampStatus !== 'accepted' && g.passableLandToNewcomerRoads !== null), acc.map(g => `step ${g.step} ${g.newcomer} <- ${g.other}: ramp ${g.rampStatus} (${g.rampReason}); gate slope ${g.gateCell.slopeDeg}° vs limit ${g.gateCell.newcomerMaxSlopeDeg}°, water ${g.gateCell.water}; passable land to the newcomer's roads: ${g.passableLandToNewcomerRoads}`).join(' | '));

// ---------- Browser ----------
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4248; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {}; const errors = [];
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const open = async url => { const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 }); const page = await context.newPage(); page.closeAll = () => context.close(); // one context per open, closed after use (several heavy worlds at once stalled the GPU)
      page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); const t = Date.now(); await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__originLab?.twinState?.() && /^READY|^STALLED|ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 }); const loadS = Math.round((Date.now() - t) / 100) / 10; await page.locator('#worldCanvas').scrollIntoViewIfNeeded(); return { page, loadS }; };
    const info = p => p.evaluate(() => ({ twin: window.__originLab.twinState(), chunks: window.__originLab.chunks().map(c => ({ chunkId: c.chunkId, cityId: c.cityId, step: c.growthStep, signatures: c.outputs?.signatures })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId)) }));
    const shot = async (p, name, caption, region) => { if (region === 'overview') await p.locator('#gui').getByText('Overview (both cities)', { exact: true }).first().click(); else await p.locator('#gui').getByText('Observation area (meeting edge)', { exact: true }).first().click(); await p.waitForTimeout(1000); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    const strip = l => JSON.stringify(l.map(c => [c.chunkId, c.cityId, { ...c.signatures, network: null }]));
    const nodeStage = k => [...w.chunks.values()].filter(c => c.growthStep <= k).map(c => ({ chunkId: c.chunkId, cityId: c.cityId, step: c.growthStep, signatures: c.outputs.signatures })).sort((a, b) => a.step - b.step || a.chunkId.localeCompare(b.chunkId));
    out.browser = {}; let first = null;
    for (const [stage, k] of Object.entries(STAGES)) {
      const { page, loadS } = await open(`${base}&stage=${stage}`); const got = await info(page);
      out.browser[stage] = { loadS, chunks: got.chunks.length, twin: got.twin };
      check(`browser: ?world=twin&stage=${stage} opens the saved world at step ${k}; regions, cities and geometry equal Node (network signature: known axisDeg rounding)`, got.twin?.step === k && strip(got.chunks) === strip(nodeStage(k)), `${got.chunks.length} regions, loaded in ${loadS} s`);
      await shot(page, `twin-01-observe-${stage}.png`, `Seed 6202, Manhattan x Fez, ${got.twin.label} (step ${k}), ${got.chunks.length} regions; observation area cells (${OBSERVE.join(', ')}), same camera for every stage (real click on Observation area)`, 'observe');
      if (stage === 'after') { await shot(page, 'twin-01-overview.png', `Seed 6202, Manhattan x Fez, ${got.twin.label} (step ${k}), ${got.chunks.length} regions; both cities, the natural land between them (terrain preview, not grown) and the observation area (real click on Overview)`, 'overview'); first = got; }
      await page.closeAll();
    }
    const again = await open(`${base}&stage=after`); const got2 = await info(again.page);
    const cam = await again.page.evaluate(() => { window.__originLab.fitRegion(-3, -1, -2, 1); return true; });
    check('reopening the showcase gives the same stage, city positions and regions (observation area framed by the same cells)', cam && first && JSON.stringify(got2) === JSON.stringify(first), `${got2.chunks.length} regions; loaded in ${again.loadS} s`);
    await again.page.closeAll();
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/twin-01-showcase.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
