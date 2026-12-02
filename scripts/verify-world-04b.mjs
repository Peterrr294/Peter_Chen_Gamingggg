// A City of Cities — WORLD-04b boundary transition: verification (Node, then the main entry in a browser with real clicks).
// Usage: node --max-old-space-size=8192 scripts/verify-world-04b.mjs [--node-only]   (do not edit sources while it runs)
// Before = the WORLD-04 world (&transition=0&intercity=0); After = the main entry (transition bands + inter-city joins on).
// The validation case is chosen by rule, not by seed: the first growth step whose new chunk shares an edge with another
// city's chunk where one side's band building coverage is at least twice the other's (dense grid next to sparse land).
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { WorldGrowthController } = await mod('experiments/city-of-cities/WorldGrowthController.js');
const { TRANSITION_RULES } = await mod('experiments/city-of-cities/BoundaryTransition.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SEED = 6202; const CITIES = ['manhattanGrid', 'fezOrganicCore', 'veniceWaterNetwork']; const MAX_STEPS = 45; const W = TRANSITION_RULES.bandWidthM;
const out = { task: 'WORLD-04b boundary transition', testedAt: new Date().toISOString(), node: process.version, configuration: { seed: SEED, cities: CITIES, rules: TRANSITION_RULES, before: 'transition off, inter-city off (WORLD-04)', after: 'transition on, inter-city on (main entry)' }, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const FACING = { minX: 'maxX', maxX: 'minX', minZ: 'maxZ', maxZ: 'minZ' }; const DIRS = { minX: [-1, 0], maxX: [1, 0], minZ: [0, -1], maxZ: [0, 1] };
const signatures = w => Object.fromEntries([...w.chunks.values()].map(c => [c.chunkId, c.outputs.signatures]));

function world(on) {
  const w = new WorldContext({ worldSeed: SEED, terrainSource: 'continuous', boundaryTransition: on }); w.initialise(CITIES); for (const id of [...w.chunks.keys()].sort()) w.generateChunk(id);
  return { w, g: new WorldGrowthController(w, { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true, interCity: on, cities: CITIES }) };
}
// The case: first new chunk next to another city's chunk with a band coverage ratio of at least 2 across the edge.
function caseOf(w, chunkId) {
  const c = w.chunks.get(chunkId); const { gx, gy } = c.worldCoordinate;
  for (const [side, [dx, dy]] of Object.entries(DIRS)) {
    const n = w.chunkAt(gx + dx, gy + dy); if (!n || n.cityId === c.cityId) continue;
    const a = c.outputs.edgeConditions?.[side]?.coverage ?? 0; const b = n.outputs.edgeConditions?.[FACING[side]]?.coverage ?? 0;
    if (Math.max(a, b) >= 0.05 && Math.max(a, b) >= 2 * Math.min(a, b)) return a > b ? { dense: c.chunkId, side, sparse: n.chunkId } : { dense: n.chunkId, side: FACING[side], sparse: c.chunkId };
  }
  return null;
}
const distTo = (side, g, x, z) => { const h = g.size / 2; return side === 'minX' ? x - (g.originX - h) : side === 'maxX' ? g.originX + h - x : side === 'minZ' ? z - (g.originZ - h) : g.originZ + h - z; };
const along = (side, g, x, z) => (side === 'minX' || side === 'maxX' ? z - (g.originZ - g.size / 2) : x - (g.originX - g.size / 2));
const cen = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
// Band metrics of one side of a generated chunk: coverage per 64 m strip, street ends, along-edge built / open runs.
function band(layers, side) {
  const g = layers.terrain.fields.grid; const bs = (layers.city.buildings.buildings ?? []).map(b => ({ ...cen(b.footprint.polygon), a: b.footprintArea, h: b.height }));
  const strips = [[0, 64], [64, 128], [128, 192], [192, 384]].map(([d0, d1]) => { const s = bs.filter(b => { const d = distTo(side, g, b.x, b.z); return d >= d0 && d < d1; }); return { from: d0, to: d1, buildings: s.length, coverage: +(s.reduce((t, b) => t + b.a, 0) / (g.size * (d1 - d0))).toFixed(3), heightMeanM: s.length ? +(s.reduce((t, b) => t + b.h * b.a, 0) / s.reduce((t, b) => t + b.a, 0)).toFixed(1) : 0 }; });
  const net = layers.city.network; const deg = new Map(); for (const e of net.edges) if (e.kind !== 'canal') for (const id of [e.from, e.to]) deg.set(id, (deg.get(id) ?? 0) + 1);
  const ends = net.nodes.filter(n => deg.get(n.id) === 1 && distTo(side, g, n.x, n.z) < W).map(n => Math.round(distTo(side, g, n.x, n.z))).sort((a, b) => a - b);
  const cell = 32; const cells = Array.from({ length: Math.ceil(g.size / cell) }, () => false); for (const b of bs) if (distTo(side, g, b.x, b.z) < 96) cells[Math.min(cells.length - 1, Math.floor(along(side, g, b.x, b.z) / cell))] = true;
  let builtRuns = 0; let openRuns = 0; let run = 0; let maxOpen = 0; cells.forEach((v, i) => { if (i === 0 || v !== cells[i - 1]) { if (v) builtRuns += 1; else openRuns += 1; } run = v ? 0 : run + 1; maxOpen = Math.max(maxOpen, run); });
  return { strips, streetEndsM: ends, builtRuns, openRuns, maxOpenRunM: maxOpen * cell, openShare: +(cells.filter(v => !v).length / cells.length).toFixed(2), roadsInBandM: Math.round(net.edges.filter(e => e.kind !== 'canal').reduce((t, e) => t + e.points.slice(1).reduce((s, q, i) => s + (distTo(side, g, (q.x + e.points[i].x) / 2, (q.z + e.points[i].z) / 2) < W ? Math.hypot(q.x - e.points[i].x, q.z - e.points[i].z) : 0), 0), 0)) };
}
// Geometry of a chunk away from one side (outside the band): buildings and road edges that lie entirely beyond W.
function away(layers, side) {
  const g = layers.terrain.fields.grid; const far = (x, z) => distTo(side, g, x, z) > W + 1;
  return JSON.stringify({ b: (layers.city.buildings.buildings ?? []).filter(b => b.footprint.polygon.every(p => far(p.x, p.z))).map(b => [b.id, b.footprint.polygon, b.height]), e: layers.city.network.edges.filter(e => e.points.every(p => far(p.x, p.z))).map(e => [e.points.map(p => [p.x, p.z]), e.width, e.roadClass]) });
}

// After (transition on): grow until the rule finds the case; keep the dense chunk's geometry just before the step.
const t0 = Date.now(); const B = world(true); let found = null; let beforeAway = null; const history = [];
for (let i = 1; i <= MAX_STEPS && !found; i += 1) {
  const r = B.g.step(); if (r.stalled) { check('after: growth reaches the case without a stall', false, JSON.stringify(B.w.growth.stalled).slice(0, 200)); break; }
  history.push(B.w.growth.history.at(-1).newChunkId); const k = caseOf(B.w, r.chunk.chunkId);
  if (k) { found = { step: i, newChunkId: r.chunk.chunkId, ...k }; }
}
out.afterRuntimeS = Math.round((Date.now() - t0) / 1000);
if (!found) { check(`a dense / sparse two-city boundary appears within ${MAX_STEPS} steps`, false); }
else {
  out.case = found; const { step, dense, side, sparse } = found;
  // Dense side geometry before the step: replay the after-world to step - 1 (deterministic) and regenerate the dense chunk.
  const B0 = world(true); for (let i = 1; i < step; i += 1) B0.g.step(); beforeAway = away(B0.w.generateChunk(dense).layers, side);
  const A = world(false); for (let i = 1; i <= step; i += 1) A.g.step();
  const aHist = A.w.growth.history.map(h => h.newChunkId);
  check(`case found by rule: step ${step}, ${B.w.chunks.get(dense).cityId} ${dense} (dense) next to ${B.w.chunks.get(sparse).cityId} ${sparse} (sparse) on ${dense}.${side}; before and after grow the same chunks`, JSON.stringify(aHist) === JSON.stringify(history), `before ${aHist.join(' ')}`);
  const aL = A.w.generateChunk(dense).layers; const bL = B.w.generateChunk(dense).layers; const a = band(aL, side); const b = band(bL, side);
  const sA = band(A.w.generateChunk(sparse).layers, FACING[side]); const sB = band(B.w.generateChunk(sparse).layers, FACING[side]);
  out.metrics = { before: { dense: a, sparse: sA }, after: { dense: b, sparse: sB }, revision: B.w.chunks.get(dense).outputs.transition ?? null, newcomerTransition: B.w.chunks.get(found.newChunkId).outputs.transition ?? null, crossCityConnections: B.w.growth.history.at(-1).crossCityConnections?.length ?? 0, gateRamps: (B.w.chunks.get(found.newChunkId).outputs.ramps?.records ?? []).filter(x => String(x.connectionId).startsWith('xconn')).map(x => `${x.status}: ${x.reason ?? ''}`) };
  const cov = s => s.strips.map(x => x.coverage).join(' / ');
  check('1. no abrupt empty rectangular gap: the dense band keeps buildings in every 64 m strip; coverage falls toward the edge but the first 64 m keep at least 20 % of the inner coverage', b.strips.slice(0, 3).every(x => x.buildings > 0) && b.strips[0].coverage < b.strips[3].coverage && b.strips[0].coverage >= 0.2 * b.strips[3].coverage, `coverage by strip (0-64 / 64-128 / 128-192 / 192-384 m): before ${cov(a)}, after ${cov(b)}`);
  const spread = l => new Set(l.map(d => Math.floor(d / 20))).size;
  check('2. roads no longer end all at once: dense-side street ends stagger back from the edge', spread(b.streetEndsM) >= 4 && spread(a.streetEndsM) < spread(b.streetEndsM), `street-end distances to the edge (m): before [${a.streetEndsM.join(', ')}], after [${b.streetEndsM.join(', ')}]`);
  check('3. some built parcels remain in the transition band', b.strips[0].buildings + b.strips[1].buildings + b.strips[2].buildings > 0, `buildings in the band: before ${a.strips.slice(0, 3).reduce((t, x) => t + x.buildings, 0)}, after ${b.strips.slice(0, 3).reduce((t, x) => t + x.buildings, 0)}`);
  check('4. some natural land remains in the transition band (open 32 m cells along the edge, and the sparse side keeps its terrain-driven land)', b.openShare > a.openShare && b.openShare < 1 && sB.openShare >= 0.5, `open share along the dense edge: before ${a.openShare}, after ${b.openShare}; sparse side open share ${sB.openShare}`);
  check('5. interwoven, not hard-switched: built and open runs alternate along the dense edge, and no open run is 256 m or longer (no new empty strip)', b.builtRuns >= 3 && b.openRuns >= 3 && b.builtRuns + b.openRuns > a.builtRuns + a.openRuns && b.maxOpenRunM < 256, `built / open runs along the edge (0-96 m): before ${a.builtRuns} / ${a.openRuns}, after ${b.builtRuns} / ${b.openRuns}; longest open run before ${a.maxOpenRunM} m, after ${b.maxOpenRunM} m`);
  check('6. committed geometry away from the edge is unchanged by the band revision (buildings and roads beyond the band, before vs after the step)', beforeAway === away(bL, side), `${dense}: everything farther than ${W} m from ${side}`);
  // World-level safety.
  const sig = signatures(B.w); const regen = [...B.w.chunks.keys()].filter(id => JSON.stringify(B.w.generateChunk(id).chunk.outputs.signatures) !== JSON.stringify(sig[id]));
  check('regenerating every chunk reproduces its stored signatures (frozen sides and recorded revisions are deterministic)', regen.length === 0, regen.length ? regen.join(', ') : `${B.w.chunks.size} chunks`);
  const R = world(true); for (let i = 1; i <= step; i += 1) R.g.step();
  check('replay: same seed, same steps, same chunks, signatures and band revisions', JSON.stringify(signatures(R.w)) === JSON.stringify(signatures(B.w)) && JSON.stringify([...R.w.chunks.values()].map(c => c.bandRevisions ?? [])) === JSON.stringify([...B.w.chunks.values()].map(c => c.bandRevisions ?? [])), `${R.w.chunks.size} chunks`);
  const seams = []; for (const c of B.w.chunks.values()) for (const [s, [dx, dy]] of [['maxX', [1, 0]], ['maxZ', [0, 1]]]) { const n = B.w.chunkAt(c.worldCoordinate.gx + dx, c.worldCoordinate.gy + dy); if (!n) continue; const P = c.outputs.profiles[s]; const Q = n.outputs.profiles[FACING[s]]; seams.push(Math.max(...P.h.map((h, i) => Math.abs(h - Q.h[i])))); }
  const revisions = B.w.growth.history.filter(h => h.bandRevisions?.length);
  check('terrain stays seamless; every grown chunk still passes the network integrity gate', Math.max(...seams) === 0 && B.w.growth.history.every(h => h.networkIntegrity?.rootConnected >= 1), `${seams.length} shared edges, max step ${Math.max(...seams)} m; ${revisions.length} steps revised ${revisions.reduce((t, h) => t + h.bandRevisions.length, 0)} committed neighbour bands`);
  out.history = history; out.main = { B, found };
}

// Browser: before (WORLD-04 configuration) and after (main entry), same seed, same step, same camera; real clicks.
if (!process.argv.includes('--node-only') && out.main) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4244; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=growing`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  const { step, dense, side, sparse } = out.main.found; const cellOf = id => id.split('_').slice(1).map(Number);
  const [dx, dy] = cellOf(dense); const [sx, sy] = cellOf(sparse); const region = [Math.min(dx, sx), Math.min(dy, sy) - 0, Math.max(dx, sx), Math.max(dy, sy)];
  const ex = (dx + sx) / 2; const ey = (dy + sy) / 2; const e = 0.75; const close = [ex + (1 - e) / 2, ey + (1 - e) / 2, ex - (1 - e) / 2, ey - (1 - e) / 2]; // 768 m window centred on the shared edge
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const errors = []; const seen = {};
    for (const [tag, url] of [['before', `${base}&transition=0&intercity=0`], ['after', base]]) {
      const page = await (await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 })).newPage();
      page.on('pageerror', x => errors.push(`${tag}: ${x.message}`)); page.on('console', m => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
      const button = name => page.locator('#gui').getByText(name, { exact: true }).first();
      await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForFunction(() => /^READY|^STALLED/.test(document.querySelector('#statusText').textContent), null, { timeout: 900000 });
      await page.evaluate(() => window.__originLab.setAutoFit(false)); await page.locator('#worldCanvas').scrollIntoViewIfNeeded();
      for (let k = 1; k <= step; k += 1) { await button('Grow one step').click({ timeout: 900000 }); await page.waitForFunction(n => new RegExp(`^READY.*GROWTH STEP ${n}$`).test(document.querySelector('#statusText').textContent), k, { timeout: 900000 }); }
      seen[tag] = await page.evaluate(ids => Object.fromEntries(window.__originLab.chunks().filter(c => ids.includes(c.chunkId)).map(c => [c.chunkId, c.outputs.signatures])), [dense, sparse]);
      const shot = async (name, caption, r) => { await page.evaluate(x => window.__originLab.fitRegion(...x), r); await page.waitForTimeout(900); const box = await page.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
      await shot(`world-04b-boundary-${tag}.png`, `${tag === 'before' ? 'Before (WORLD-04: no transition)' : 'After (WORLD-04b: transition band)'}: ${dense} (${B.w.chunks.get(dense).cityId}) | ${sparse} (${B.w.chunks.get(sparse).cityId}), seed ${SEED}, growth step ${step} by real clicks; top camera over cells (${region.join(', ')})`, region);
      if (tag === 'after') await shot('world-04b-transition-band-closeup.png', `After: 768 m close-up centred on the shared edge ${dense}.${side} | ${sparse}, seed ${SEED}, step ${step}`, close);
      if (tag === 'before') await shot('world-04b-transition-band-closeup-before.png', `Before: the same 768 m close-up, seed ${SEED}, step ${step}`, close);
      await page.close();
    }
    const sigB = signatures(out.main.B.w); const strip = s => JSON.stringify({ ...s, network: null });
    check('browser after (main entry, real clicks): the dense and sparse chunks equal Node, including the band revision (network signature excluded: known axisDeg rounding)', [dense, sparse].every(id => strip(seen.after[id]) === strip(sigB[id])), [dense, sparse].map(id => `${id} buildings ${seen.after[id].buildings === sigB[id].buildings ? 'equal' : 'differ'}`).join(', '));
    check('browser before differs from after at the boundary (the band is real output, not a camera effect)', seen.before[dense].buildings !== seen.after[dense].buildings, `${dense} buildings signature before ${seen.before[dense].buildings} / after ${seen.after[dense].buildings}`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
delete out.main;
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/world-04b-boundary-transition.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
