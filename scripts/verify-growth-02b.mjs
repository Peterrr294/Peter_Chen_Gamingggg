// GROWTH-02B verification. Order: node --max-old-space-size=8192 --expose-gc scripts/measure-growth-02b.mjs;
// node scripts/growth-01b-compat.mjs growth-02b-compat-after; npm run build;
// node --max-old-space-size=8192 --expose-gc scripts/verify-growth-02b.mjs
// Writes ONLY experiments/directional-growth/evidence/growth-02b-verification.json and new growth-02b-*.png screenshots.
import { readFile, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { MORPHOLOGY_POLICY } from '../experiments/directional-growth/morphology.js';
import { checkSeam } from './growth-01d-checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVD = path.join(root, 'experiments/directional-growth/evidence'); const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const OUT = path.join(EVD, 'growth-02b-verification.json'); const J = JSON.stringify; const exists = p => access(p).then(() => true, () => false);
const out = { task: 'GROWTH-02B verification', testedAt: new Date().toISOString(), node: process.version, checks: [], screenshots: {} };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${what}`); if (!pass) console.log('   ', J(detail).slice(0, 900)); };
const O = { x: -4096, z: 0 }; const E = { from: O, to: { x: -2048, z: 0 } };
const M = JSON.parse(await readFile(path.join(EVD, 'growth-02b-morphology.json'), 'utf8'));
const P = MORPHOLOGY_POLICY.manhattanGrid; const sha256 = async f => createHash('sha256').update(await readFile(path.join(root, f))).digest('hex');

// ---------- Node: geometry, rules, ownership ----------
{
  const W = M.worlds; const manhattan = W.filter(w => w.owners.some(o => o.planned));
  check('V1', 'authoritative inputs only: under G02B every region network, parcel set and committed building set, and every seam, has the same signature as under G02A (roads, blocks and lots are never changed by morphology), seeds 6202 (east, south, north) / 1009 / 4242 / 777', W.every(w => w.unchangedOutsideScope.roadsParcelsBuildingsCommitted), W.map(w => [w.seed, w.unchangedOutsideScope.roadsParcelsBuildingsCommitted]));
  const walls = W.flatMap(w => w.blocks.filter(b => b.chosen === 'streetWall'));
  const runSpread = walls.flatMap(b => b.after.runs.filter(r => r.floorsMax !== null).map(r => r.floorsMax - r.floorsMin));
  check('V2', 'street walls are coherent: median frontage coverage of street-wall runs (share of the street front, 2.5 m inside the lot, covered by the run\'s buildings) is ≥ 0.95 and above the DNA base rule on the same lots; every run keeps its cornice within 1 floor (corners excluded)', median(walls.map(b => b.after.frontageCoverageMedian)) >= 0.95 && median(walls.map(b => b.after.frontageCoverageMedian)) > median(walls.map(b => b.before.frontageCoverageMedian)) && runSpread.every(d => d <= 1), { blocks: walls.length, frontageAfter: median(walls.map(b => b.after.frontageCoverageMedian)), frontageBefore: median(walls.map(b => b.before.frontageCoverageMedian)), runFloorSpreadMax: Math.max(...runSpread) });
  const courts = W.flatMap(w => w.blocks.filter(b => b.chosen === 'perimeter'));
  check('V3', `courtyards are real voids: every perimeter block has an enclosed unbuilt component (openings ≤ ${M.courtMeasure.openingM} m, 0.5 m raster) whose clear width is at least the ${P.minCourtWidthM} m minimum`, courts.length > 0 && courts.every(b => b.after.courtyard && b.after.courtyard.clearWidthM >= P.minCourtWidthM), { blocks: courts.length, without: courts.filter(b => !b.after.courtyard).map(b => [b.owner, b.blockId]), clearWidthMin: Math.min(...courts.map(b => b.after.courtyard?.clearWidthM ?? 0)), areaMedian: median(courts.map(b => b.after.courtyard?.areaM2)) });
  const val = W.flatMap(w => w.owners.map(o => ({ seed: w.seed, ...o })));
  check('V4', 'footprints inside their buildable lots: no footprint vertex outside its lot, no self-intersecting footprint, no building on a lot its owner does not hold; every vertex ≥ 0.05 m inside the lot boundary', val.every(o => o.validity.outsideParcel === 0 && o.validity.selfIntersect === 0 && o.validity.notInParcel === 0 && o.validity.minEdgeDistM >= 0.05), val.map(o => [o.seed, o.owner, o.validity]));
  const wet = W.flatMap(w => w.blocks.filter(b => b.context.waterEdgeM > 1));
  check('V5', 'waterfront restrictions respected: no footprint vertex on a water node, and no block with a water edge takes the perimeter rule (its ring cannot close along the water); waterfront adaptation (D) is not implemented', val.every(o => o.validity.waterVertices === 0) && wet.every(b => b.chosen !== 'perimeter'), { waterEdgeBlocks: wet.length, chosen: wet.reduce((a, b) => { a[b.chosen] = (a[b.chosen] ?? 0) + 1; return a; }, {}) });
  const g = manhattan.map(w => ({ seed: w.seed, p: w.byRule.perimeter.after, s: w.byRule.streetWall.after, n: [w.byRule.perimeter.blocks, w.byRule.streetWall.blocks] })).filter(x => x.n[0] && x.n[1]);
  check('V6', 'different eligible contexts give different spatial organisations (not only counts or colours): in every world with both rules, perimeter blocks have lower coverage, a wider courtyard, a lower cornice and a lower height-to-court-width ratio than street-wall blocks', g.length >= 2 && g.every(x => x.p.coverage < x.s.coverage && x.p.floorsMedian < x.s.floorsMedian && (x.s.courtClearWidthM === null || x.p.courtClearWidthM > x.s.courtClearWidthM) && (x.s.heightToWidth === null || x.p.heightToWidth < x.s.heightToWidth)), g);
  check('V7', 'no region-boundary discontinuity in rule selection: every perimeter-eligible block (regions and seams alike) takes the perimeter rule exactly when the city-centre intensity is below the threshold; the rule never depends on which region or seam owns the block', W.every(w => w.selectionConsistency.inconsistent.length === 0), W.map(w => [w.seed, w.selectionConsistency]));
  check('V10', 'no duplicate building ownership: every visible building\'s lot belongs to exactly one owner (region or seam)', W.every(w => w.duplicateLotOwnership === 0), W.map(w => [w.seed, w.duplicateLotOwnership]));
  const regs = W.flatMap(w => [...w.initialMorphology, ...w.events.g02b.flatMap(e => e.morphology)].map(m => ({ seed: w.seed, ...m })));
  check('V9', 'ordinary-region regeneration is supported where it can be proven: every owner either regenerated after its public building chain reproduced its committed buildings exactly, or reports why not (DNA without a morphology policy, mixed Local DNA, not reproduced)', regs.every(m => m.status === 'regenerated' || (m.status !== 'regenerated' && m.reason)), regs.map(m => [m.seed, m.owner, m.status, m.reason]));
  out.cases = M.cases; out.intensify = M.intensifyOnMorphology;
  check('V11', 'intensify composes with morphology and undo restores the exact world: an intensify drag in the origin regenerates on top of its morphology rules; undo returns to the prior hash', M.intensifyOnMorphology.undoRestores && M.intensifyOnMorphology.regenerated.every(r => /GROWTH-02B/.test(r.rule)), M.intensifyOnMorphology);
  const rejectedCourts = W.flatMap(w => w.blocks.filter(b => Array.isArray(b.eligibility.perimeter) && b.eligibility.perimeter.some(r => r.startsWith('realised footprints'))));
  check('V19', 'courtyard candidates with invalid realised enclosure explicitly fall back to street walls', rejectedCourts.length > 0 && rejectedCourts.every(b => b.chosen === 'streetWall'), rejectedCourts.map(b => [b.owner, b.blockId, b.chosen]));
  const corners = M.cases.corner.corners;
  check('V20', 'controlled corner case uses actual avenue/street fronts and rises above its measured neighbours', corners.length === 4 && corners.every(c => c.classes === 'primary+secondary' && c.neighbourFloorsAfter.length === 2 && c.floorsAfter > Math.max(...c.neighbourFloorsAfter)), corners);
}
// replay / seams / opt-in (fresh sessions)
let rg;
{
  const G = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy: 'g02b' }); const h0 = G.stateHash(); rg = G.apply(E);
  const R = GrowthSession.replay([E], { networkPolicy: 'g01b', geometryPolicy: 'g02b' });
  const u = G.undo(); const again = G.apply(E);
  check('V12', 'undo and replay reproduce exact geometry: replay of the east drag gives the same world hash and the same building signature for every owner; undo gives the initial hash; re-applying gives the same hash again', R.stateHash() === rg.stateHashAfter && u.stateHash === h0 && again.stateHashAfter === rg.stateHashAfter && J([...R.morph].map(([k, v]) => [k, v.buildings.signature])) === J([...G.morph].map(([k, v]) => [k, v.buildings.signature])), { live: rg.stateHashAfter, replay: R.stateHash(), undo: u.stateHash, initial: h0 });
  // G01D checks must compare the visible owner buildings, not the replaced committed massing against its own override.
  const cs = [...G.seams.values()].map(c => checkSeam(G, { ...c, buildings: G.seamBuildingsOf(c) }));
  check('V8', 'seam healing remains valid under G02B: every seam passes the GROWTH-01D geometric checks and its morphology was applied by the seam\'s own building chain', cs.every(c => c.ok) && (rg.result.seams ?? []).filter(s => s.status === 'healed').every(s => s.morphology?.status === 'regenerated'), { seams: cs, morphology: (rg.result.seams ?? []).map(s => [s.seamId, s.status, s.morphology?.status]) });
  const A = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy: 'g02a' }); const ra = A.apply(E);
  const shared = ['experiments/seed-terrain/BuildingGenerator.js', 'experiments/seed-terrain/buildingRules.js', 'experiments/seed-terrain/ParcelGenerator.js', 'experiments/seed-terrain/NetworkGenerator.js', 'experiments/city-of-cities/WorldContext.js', 'experiments/directional-growth/seamHealing.js'];
  const baseTxt = await readFile(path.join(EVD, 'growth-02b-baseline-hashes.txt'), 'utf8'); const baseOf = f => baseTxt.split('\n').find(l => l.endsWith(f))?.split(' ')[0] ?? null;
  const now = await Promise.all(shared.map(async f => [f, await sha256(f), baseOf(f)]));
  check('V13', 'new behaviour is opt-in: G02A still gives its GROWTH-02A hash (43385d8b) and the shared modules that GROWTH-02B reads (building generator and rules, parcel and network generators, WorldContext, seam healing) are byte-identical to the task baseline', ra.stateHashAfter === '43385d8b' && now.every(([, a, b]) => b === null || a === b), { g02a: ra.stateHashAfter, files: now.map(([f, a, b]) => [f, b === null ? 'no baseline' : a === b ? 'unchanged' : 'CHANGED']) });
  out.perf = { node: M.worlds.map(w => ({ seed: w.seed, initMs: w.initMs, events: w.events.g02a.map((e, i) => ({ drag: e.drag, g02a: e.ms, g02b: w.events.g02b[i].ms, morphology: w.events.g02b[i].morphology.map(m => [m.owner, m.gateMs, m.ms]) })) })) };
}

// ---------- browser ----------
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4430; const PROD = 4431; const PAGE = '/experiments/directional-growth/index.html'; const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null; let browser; const errors = [];
const sha = buf => createHash('sha256').update(buf).digest('hex').slice(0, 16);
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, q = '') => { const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}${q}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 180000 }); await p.waitForFunction(() => window.__growth.settled(), null, { timeout: 60000 }); return p; };
  const settled = p => p.waitForFunction(() => window.__growth.settled(), null, { timeout: 300000 });
  const view = (p, b) => p.evaluate(bb => window.__growth.fitTo(...bb), b);
  const hideCard = p => p.evaluate(() => { const t = document.getElementById('eventToggle'); if (t && t.getAttribute('aria-pressed') === 'true') t.click(); });
  const drag = async (p, d, frame) => { await view(p, frame); const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 12; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12); await p.mouse.up(); await p.mouse.move(5, 995); };
  const shot = async (p, name, caption) => { await hideCard(p); const buf = await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; return buf; };
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, geometry: window.__growth.state.geometryPolicy, metrics: window.__growth.metrics, jobs: window.__growth.construction.jobs().map(j => [j.kind, j.id, j.mode, window.__growth.construction.stageOf(j)]), posts: window.__growth.workerPosts() }));
  const bare = async pg => { await pg.evaluate(() => { document.getElementById('map').dispatchEvent(new PointerEvent('pointerleave')); let s = document.getElementById('bare'); if (!s) { s = document.createElement('style'); s.id = 'bare'; s.textContent = '.status,.tools,.intro,.event{display:none!important}'; document.head.append(s); } }); };
  const VIEW = [-4700, -560, -1900, 560];
  const box = (c, r) => [c.centroid.x - r, c.centroid.z - r * 0.62, c.centroid.x + r, c.centroid.z + r * 0.62];
  const C = M.cases; const AREA = [-3420, -520, -2620, -40]; // origin street walls | seam x = -3072 | c_-3_0 perimeter blocks

  // ---- before / after (G02A vs G02B), identical cameras, construction off ----
  for (const [tag, q] of [['before', '?geometry=g02a&construct=0'], ['after', '?construct=0']]) {
    const p = await open(DEV, q); await drag(p, E, VIEW); await settled(p); await bare(p);
    await view(p, AREA); await p.waitForTimeout(500); await shot(p, `growth-02b-a-area-${tag}.png`, `GROWTH-02B · ${tag} · seed 6202 · east drag · origin street walls (left), seam x = -3072, c_-3_0 (right) (${tag === 'before' ? 'G02A: DNA base rule on every lot' : 'G02B: contextual morphology'})`);
    await view(p, box(C.courtyard, 150)); await p.waitForTimeout(400); await shot(p, `growth-02b-b-courtyard-${tag}.png`, `GROWTH-02B · ${tag} · ${C.courtyard.owner} block ${C.courtyard.blockId}`);
    await view(p, box(C.streetWall, 150)); await p.waitForTimeout(400); await shot(p, `growth-02b-c-streetwall-${tag}.png`, `GROWTH-02B · ${tag} · ${C.streetWall.owner} block ${C.streetWall.blockId}`);
    if (tag === 'after') {
      await view(p, box(C.ineligible, 170)); await p.waitForTimeout(400); await shot(p, 'growth-02b-d-ineligible-after.png', `GROWTH-02B · after · ${C.ineligible.owner} block ${C.ineligible.blockId}: water edge, perimeter ineligible → street wall`);
      await view(p, box(C.seamCourtyard, 260)); await p.waitForTimeout(400); await shot(p, 'growth-02b-e-seam-after.png', `GROWTH-02B · after · ${C.seamCourtyard.owner} block ${C.seamCourtyard.blockId} beside ${C.seamTwinRegionBlock?.owner} block ${C.seamTwinRegionBlock?.blockId}`);
    }
    await p.close();
  }
  { const p = await open(DEV, '?construct=0&debug=morphology'); await drag(p, E, VIEW); await settled(p); await bare(p); await view(p, AREA); await p.waitForTimeout(500); await shot(p, 'growth-02b-f-rules-debug.png', 'GROWTH-02B · ?debug=morphology · roof tint by rule: street wall (terracotta), street-wall corner (dark red), perimeter (blue), perimeter corner (dark blue), DNA base (grey)'); await p.close(); }

  // ---- construction: footprints and extrusion of the c_-3_0 perimeter blocks ----
  const p = await open(DEV); await drag(p, E, VIEW); const FOCUS = box(C.courtyard, 330); await view(p, FOCUS);
  const seen = {}; const t0 = Date.now();
  while (Date.now() - t0 < 120000 && Object.keys(seen).length < 2) {
    const s = await st(p); const job = s.jobs.find(j => j[1] === 'c_-3_0' && j[0] === 'region');
    for (const [stage, file, cap] of [['building footprints', 'growth-02b-g-construct-footprints.png', 'footprint stage: perimeter rings and street-wall fronts on their lots before extrusion'], ['3D extrusion', 'growth-02b-h-construct-extrusion.png', 'extrusion stage: courtyard voids and corner accents rising to their generated heights']]) if (job && !seen[stage] && job[3] === stage) { seen[stage] = true; await shot(p, file, `GROWTH-02B · c_-3_0 · ${cap}`); }
    await p.waitForTimeout(100);
  }
  await settled(p); await p.click('#skip').catch(() => {}); await p.waitForTimeout(300); await view(p, FOCUS); await bare(p); await p.waitForTimeout(400); const animBuf = await shot(p, 'growth-02b-i-settled.png', 'GROWTH-02B · settled after the construction sequence'); const sA = await st(p);
  const q = await open(DEV, '?construct=0'); await drag(q, E, VIEW); await settled(q); await view(q, FOCUS); await bare(q); await q.waitForTimeout(400); const instBuf = await shot(q, 'growth-02b-j-settled-instant.png', 'GROWTH-02B · the same view, construction sequence off'); const sI = await st(q);
  check('V14', 'construction sequence reveals the generated morphology: the footprint and extrusion stages of c_-3_0 were captured from the page', Object.keys(seen).length === 2, Object.keys(seen));
  check('V15', 'animation on / off gives identical world state: page hash with the sequence on = off = Node (G02B east), and the settled pictures are pixel-identical', sA.hash === sI.hash && sA.hash === rg.stateHashAfter && sha(animBuf) === sha(instBuf), { animated: sA.hash, instant: sI.hash, node: rg.stateHashAfter, pixels: [sha(animBuf), sha(instBuf)] });
  // Read-only layout audit. Existing desktop UI limits are reported, not hidden by the geometry checks.
  await q.evaluate(() => document.getElementById('bare')?.remove());
  out.layout = [];
  for (const width of [1440, 1024, 820, 768, 390, 320]) {
    await q.setViewportSize({ width, height: 900 });
    out.layout.push(await q.evaluate(() => {
      const rect = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
      const intro = rect(document.querySelector('.intro')); const tools = rect(document.querySelector('.tools'));
      const buttons = [...document.querySelectorAll('.tools button')].filter(b => !b.hidden).map(b => ({ name: b.textContent, ...rect(b) }));
      return { width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth, introToolsOverlap: intro.x < tools.right && tools.x < intro.right && intro.y < tools.bottom && tools.y < intro.bottom, buttons };
    }));
  }
  await q.click('#anim');
  await q.emulateMedia({ reducedMotion: 'reduce' });
  out.reducedMotion = await q.evaluate(() => ({ requested: matchMedia('(prefers-reduced-motion: reduce)').matches, constructionEnabled: document.getElementById('anim').getAttribute('aria-pressed') === 'true', automaticPreferenceHandling: false }));
  await q.close(); await p.close();
  // clean runs, alternating policy (morphology overhead in the page)
  const clean = async qq => { const pg = await open(DEV, qq); const n0 = await pg.evaluate(() => window.__growth.metrics.frameGapsMs.length); await drag(pg, E, VIEW); await settled(pg); const m = await pg.evaluate(n => { const g = window.__growth.metrics; const gaps = g.frameGapsMs.slice(n); return { event: g.events.at(-1), maxGap: Math.max(...gaps), p95: gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)], longTasks: g.longTasks.filter(x => x.phase === 'generating').length }; }, n0); await pg.close(); return m; };
  const runs = []; for (const qq of ['', '?geometry=g02a', '?geometry=g02a', '']) runs.push({ policy: qq ? 'g02a' : 'g02b', ...(await clean(qq)) });
  const mean = (pol, f) => { const v = runs.filter(r => r.policy === pol).map(f); return Math.round(v.reduce((t, x) => t + x, 0) / v.length); };
  out.responsiveness = { runs: runs.map(r => ({ policy: r.policy, workerMs: r.event.workerMs, settledMs: r.event.releaseToSettledMs, firstRegionMs: r.event.releaseToFirstRegionMs, maxGap: r.maxGap, p95: r.p95, longTasks: r.longTasks })), meanWorkerMs: { g02b: mean('g02b', r => r.event.workerMs), g02a: mean('g02a', r => r.event.workerMs) }, meanSettledMs: { g02b: mean('g02b', r => r.event.releaseToSettledMs), g02a: mean('g02a', r => r.event.releaseToSettledMs) } };
  check('V16', 'browser stays responsive and the morphology overhead is measured: no long JS task on the main thread while the worker generates (G02B and G02A, clean runs); worker and release-to-settle times reported for both', runs.every(r => r.longTasks === 0), out.responsiveness);
  if (prod) { const pp = await open(PROD); await drag(pp, E, VIEW); await settled(pp); const sp = await st(pp); check('V17', 'production build: the built page uses G02B and reaches the Node hash', sp.geometry === 'g02b' && sp.hash === rg.stateHashAfter, { hash: sp.hash }); } else check('V17', 'production build (npm run build first)', false, 'dist missing');
  check('B1', 'no page errors', errors.length === 0, errors);
} finally { await browser?.close(); dev.kill(); prod?.kill(); }
{
  const a = JSON.parse(await readFile(path.join(EVD, 'growth-01b-compat-before.json'), 'utf8')); const b = JSON.parse(await readFile(path.join(EVD, 'growth-02b-compat-after.json'), 'utf8')); for (const x of [a, b]) { delete x.ms; delete x.name; }
  check('V18', 'legacy scenes keep their default behaviour: the default-policy battery (G01 worlds for seeds 6202 and 1009, HYBRID study network, five GROWTH-01 drags) is identical to the pre-GROWTH-01B baseline', J(a) === J(b), {});
}
await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length; console.log(`\n${out.checks.length - failed}/${out.checks.length} pass → ${path.relative(root, OUT)}`); process.exit(failed ? 1 : 0);
function median(a) { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; }
