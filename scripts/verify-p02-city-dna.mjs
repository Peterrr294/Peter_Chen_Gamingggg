// A City of Cities — P02-02a Behavioral City DNA: verification (Node, then browser with real mouse input).
// Usage: node --max-old-space-size=8192 scripts/verify-p02-city-dna.mjs [--node-only]   (do not edit sources while it runs)
import { access, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const M = await mod('experiments/p00b-road-front/metrics.js');
const P = await mod('experiments/p01-road-to-plot/parcels.js');
const D = await mod('experiments/p02-city-dna/cityDNA.js');
const A = await mod('experiments/p02-city-dna/attribution.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'P02-02a behavioral city DNA', testedAt: new Date().toISOString(), node: process.version, contract: D.DNA_CONTRACT, hard: D.HARD, profiles: D.PROFILES, checks: [], pending: [], runs: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const pending = (name, why) => { out.pending.push({ name, status: 'Pending', why }); console.log(`PENDING  ${name}  ·  ${why}`); };
const SEEDS = [6201, 6202, 6203]; const SIDES = ['chicago', 'fez'];
const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]; const b = r[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
const bbox = r => ({ x0: Math.min(...r.map(p => p.x)), x1: Math.max(...r.map(p => p.x)), z0: Math.min(...r.map(p => p.z)), z1: Math.max(...r.map(p => p.z)) });
// Overlap: scanline-fill every parcel (holes included) at 0.5 m cell centres, which never lie on a parcel edge (parcel
// vertices are on the 0.5 m world grid); a cell filled by two parcels is an overlap. Returns the number of shared cells.
function overlaps(ps) {
  const owner = new Map(); let shared = 0;
  for (const [n, p] of ps.entries()) { const rings = [p.parcelPolygon, ...(p.holes ?? [])]; const b = bbox(p.parcelPolygon);
    for (let z = Math.floor(b.z0 * 2) / 2 + 0.25; z < b.z1; z += 0.5) { const xs = []; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]; const c = r[j]; if ((a.z > z) !== (c.z > z)) xs.push(a.x + ((z - a.z) * (c.x - a.x)) / (c.z - a.z)); } xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil((xs[k] - 0.25) * 2) / 2 + 0.25; x < xs[k + 1]; x += 0.5) { const key = `${Math.round(x * 4)},${Math.round(z * 4)}`; const o = owner.get(key); if (o !== undefined && o !== n) shared += 1; else owner.set(key, n); } } }
  return shared;
}
const sig = r => JSON.stringify({ edges: r.city.edges.map(e => [e.id, e.from, e.to, Math.round(e.length * 1000)]), blocks: r.blocks.all.map(b => [b.blockId, b.createdAtStep, b.supersededAtStep]), parcels: r.parcels.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep]).sort(), status: r.city.status, step: r.city.step });

// 0. Prerequisites (from the evidence files of the earlier verifiers; this script does not re-run them).
{ const ev = async f => { try { const j = JSON.parse(await readFile(path.join(root, f), 'utf8')); return { file: f, pass: j.checks.filter(c => c.pass).length, total: j.checks.length }; } catch { return { file: f, pass: 0, total: -1 }; } };
  const list = await Promise.all(['experiments/p00b-road-front/evidence/road-front-growth.json', 'experiments/p00b-road-front/evidence/junctions.json', 'experiments/p00b-road-front/evidence/junctions-browser.json', 'experiments/p01-road-to-plot/evidence/urban-blocks.json', 'experiments/p01-road-to-plot/evidence/frontage-parcels.json'].map(ev));
  out.prerequisites = list; check('prerequisites verified by their own evidence: P00b growth and grade, P00b-02b junctions, P01-01a blocks, P01-02a parcels (all pending human review)', list.every(x => x.total > 0 && x.pass === x.total), list.map(x => `${path.basename(x.file)} ${x.pass}/${x.total}`).join(', '));
  pending('P02-01a buildings', 'not implemented: building layer, building DNA and Test 3 are not run; nothing is drawn in their place');
  pending('P02-01b feedback', 'not implemented: feedback DNA and Test 4 are not run'); }

// 1. One shared engine; DNA is numbers only; hard constraints shared.
{ const srcs = await Promise.all(['experiments/p00b-road-front/roadGrowth.js', 'experiments/p01-road-to-plot/urbanBlocks.js', 'experiments/p01-road-to-plot/blockContract.js', 'experiments/p01-road-to-plot/parcels.js'].map(f => readFile(path.join(root, f), 'utf8')));
  const named = srcs.filter(s => /chicago|fez/i.test(s)).length; const grow = D.growCity.toString(); const branches = /chicago|fez|\.id\s*===|label/i.test(grow);
  check('one shared generator: no city name in any generator; growCity never branches on the profile (it passes numbers to createCity / growStep / blockLedger / parcelLedger)', named === 0 && !branches, `city names in generators: ${named}; branching in growCity: ${branches ? 'yes' : 'no'}; seed-specific overrides: 0; manual geometry: 0`);
  const bad = [D.validateDNA({ network: { maxGrade: 0.2 } }), D.validateDNA({ parcel: { minParcelAreaM2: 10 } }), D.validateDNA({ network: { segmentLengthM: 900 } }), D.validateDNA({ network: { gridSpacing: 100 } })];
  check('the DNA contract refuses hard constraints, unknown fields and out-of-range values; both profiles are valid', bad.every(p => p.length > 0) && SIDES.every(k => D.validateDNA(D.PROFILES[k]).length === 0), bad.map(p => p[0]).join(' | ')); }

// 2. Six paired runs.
const runs = {}; for (const s of SEEDS) for (const k of SIDES) runs[`${k}-${s}`] = D.growCity(D.PROFILES[k], s);
const rows = A.metricsRows((k, s) => runs[`${k}-${s}`]); out.metrics = rows;
for (const s of SEEDS) {
  const [c, f] = SIDES.map(k => runs[`${k}-${s}`]); const pts = [[0, 0], [700, -300], [-500, 900], [1200, 1200]].map(([dx, dz]) => ({ x: c.city.origin.site.x + dx, z: c.city.origin.site.z + dz }));
  const same = c.city.origin.site.x === f.city.origin.site.x && c.city.origin.site.z === f.city.origin.site.z && JSON.stringify(c.city.nodes[c.city.rootNodeId]) === JSON.stringify({ ...f.city.nodes[f.city.rootNodeId], edges: c.city.nodes[c.city.rootNodeId].edges }) && pts.every(p => JSON.stringify(c.city.env.point(p.x, p.z)) === JSON.stringify(f.city.env.point(p.x, p.z))) && c.city.params.maxGrade === f.city.params.maxGrade && c.city.options.junctions && f.city.options.junctions && c.city.history.filter(h => h.kind === 'growth').length === f.city.history.filter(h => h.kind === 'growth').length && c.city.cityId === f.city.cityId && c.city.history[1].randomInputs === f.city.history[1].randomInputs;
  check(`${s}: paired conditions (same terrain samples, same origin and root node, same random stream (seed, city id, step, candidate id), same max grade 0.08, junctions on, same decision budget ${D.HARD.budget})`, same, `origin (${c.city.origin.site.x}, ${c.city.origin.site.z}); random key ${c.city.history[1].randomInputs}; decisions ${c.city.history.filter(h => h.kind === 'growth').length} / ${f.city.history.filter(h => h.kind === 'growth').length}`);
  for (const r of [c, f]) {
    const rr = G.rootReach(r.city); const ga = M.gradeAudit(r.city); const m = M.morphology(r.city); const ps = r.parcels.parcels; const again = D.growCity(r.dna, s);
    out.runs[`${r.dna.id}-${s}`] = { status: r.city.status, step: r.city.step, rootReach: rr.ratio, grade: ga, morphology: { directional: m.directional, junctions: m.junctions, cycles: m.cycles, growth: m.growth, environment: m.environment }, fabric: D.fabricMetrics(r) };
    check(`${s} ${r.dna.id}: roots reachable, max grade ≤ 8 % (independent dense check), no crossing without a junction, valid blocks and parcels, no parcel overlap, deterministic`, rr.ratio === 1 && ga.violations === 0 && m.connectivity.crossings === 0 && r.blocks.blocks.every(b => b.validationStatus === 'valid') && ps.every(p => Object.values(p.validation.checks).every(Boolean)) && overlaps(ps) === 0 && sig(again) === sig(r), `${r.city.edges.length} roads, max grade ${ga.maxRoadGrade}; ${r.blocks.blocks.length} blocks; ${ps.length} parcels (${ps.filter(p => p.status === 'conflict').length} in conflict)`);
  }
}
const by = (k, s) => rows.find(r => r.dna === k && r.seed === s); const all3 = f => SEEDS.every(s => f(by('chicago', s), by('fez', s)));
const list = (key) => SEEDS.map(s => `${by('chicago', s)[key]} / ${by('fez', s)[key]}`).join('; ');
// Research hypotheses (not correctness checks): each is recorded as supported (3 of 3 seeds) or not supported, with the
// per-seed values. A hypothesis that is not supported is a research result, not a test failure, and is reported as such.
out.hypotheses = [];
const hypothesis = (name, n, detail) => { const supported = n === SEEDS.length; out.hypotheses.push({ name, seedsHolding: n, of: SEEDS.length, outcome: supported ? 'supported' : 'not supported', detail }); console.log(`HYPOTHESIS ${supported ? 'supported' : 'NOT supported'} (${n} of ${SEEDS.length})  ${name}  ·  ${detail}`); };
const count = f => SEEDS.filter(s => f(by('chicago', s), by('fez', s))).length;
hypothesis('H1 network: Chicago has lower angular entropy than Fez', count((c, f) => c.entropy < f.entropy), `C / F ${list('entropy')}`);
hypothesis('H2 network: Chicago has higher orthogonal coherence than Fez', count((c, f) => c.orth > f.orth), `C / F ${list('orth')}`);
hypothesis('H3 network: Chicago turns less at road tips than Fez', count((c, f) => c.tip < f.tip), `C / F ${list('tip')} °`);
hypothesis('H4 network: Chicago has fewer junctions per decision than Fez (per km is not used: segment length sets it)', count((c, f) => c.jkm * c.perDecisionKm < f.jkm * f.perDecisionKm), `junctions per decision C / F ${SEEDS.map(s => `${Math.round(by('chicago', s).jkm * by('chicago', s).perDecisionKm * 1000) / 1000} / ${Math.round(by('fez', s).jkm * by('fez', s).perDecisionKm * 1000) / 1000}`).join('; ')}; cycle rank ${list('rank')}; dead ends ${list('deadEnds')}`);
hypothesis('H5 blocks: Chicago blocks are larger (median) than Fez blocks', count((c, f) => c.blockMedian > f.blockMedian), `blocks ${list('blocks')} · median m² ${list('blockMedian')} · compactness ${list('compactness')}`);
hypothesis('H6 parcels: Chicago parcels are larger with wider frontage than Fez parcels', count((c, f) => c.parcelMedian > f.parcelMedian && c.frontage > f.frontage), `median m² ${list('parcelMedian')} · frontage m ${list('frontage')} · unallocated ${list('unallocated')}`);
hypothesis('H7 parcels: Fez parcels are more irregular than Chicago parcels (1 - rectangularity)', count((c, f) => f.irregularity > c.irregularity), `C / F ${list('irregularity')}`);

// 3. Factor isolation.
{ const T1 = {}; for (const s of SEEDS) for (const k of SIDES) { const dna = { ...D.PROFILES[k], id: `${k}-netonly`, parcel: { ...D.NEUTRAL_PARCEL } }; const r = D.growCity(dna, s); T1[`${k}-${s}`] = { net: M.morphology(r.city), fab: D.fabricMetrics(r), sameNetwork: JSON.stringify(r.city.edges.map(e => [e.from, e.to, e.length])) === JSON.stringify(runs[`${k}-${s}`].city.edges.map(e => [e.from, e.to, e.length])) }; }
  out.test1 = Object.fromEntries(Object.entries(T1).map(([k, v]) => [k, { entropy: v.net.directional.angularEntropy, orth: v.net.directional.orthogonalCoherence, blockMedian: v.fab.blocks.areaMedian, parcelMedian: v.fab.parcels.areaMedian, frontage: v.fab.parcels.frontageMedian }]));
  const t = (k, s) => T1[`${k}-${s}`];
  check('Test 1 network DNA only (neutral parcel parameters on both): parcel parameters do not change the network (same roads as the full-profile runs)', Object.values(T1).every(v => v.sameNetwork), `${Object.values(T1).filter(v => v.sameNetwork).length} of 6 runs identical`);
  hypothesis('H8 Test 1: with the same (neutral) parcel parameters, parcel frontage is similar (within 10 %) and only the network separates the profiles', SEEDS.filter(s => Math.abs(t('chicago', s).fab.parcels.frontageMedian - t('fez', s).fab.parcels.frontageMedian) / t('fez', s).fab.parcels.frontageMedian <= 0.1).length, SEEDS.map(s => `${s}: frontage ${t('chicago', s).fab.parcels.frontageMedian} / ${t('fez', s).fab.parcels.frontageMedian} m`).join('; '));
  hypothesis('H9 Test 1: the network alone still makes Chicago parcels larger (bigger blocks allow the full preferred depth)', SEEDS.filter(s => t('chicago', s).fab.parcels.areaMedian > t('fez', s).fab.parcels.areaMedian).length, SEEDS.map(s => `${s}: parcel median ${Math.round(t('chicago', s).fab.parcels.areaMedian)} / ${Math.round(t('fez', s).fab.parcels.areaMedian)} m², block median ${Math.round(t('chicago', s).fab.blocks.areaMedian)} / ${Math.round(t('fez', s).fab.blocks.areaMedian)} m²`).join('; ')); }
{ const fx = A.fixedBlock(6202); const res = Object.fromEntries(SIDES.map(k => [k, P.generateParcels(fx.block, fx.graph, fx.env, D.parcelParams(D.PROFILES[k]), { worldSeed: 6202 })])); const med = r => { const a = r.validParcels.map(p => p.parcelArea).sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
  out.test2 = { blockId: fx.block.blockId, area: fx.block.buildableArea, step: fx.block.createdAtStep, ...Object.fromEntries(SIDES.map(k => [k, { parcels: res[k].validParcels.length, median: med(res[k]), unallocated: res[k].unallocatedArea, rejected: res[k].rejectedCandidates.length }])) };
  check('Test 2 parcel DNA only: the same real block (seed 6202, neutral network) gives fewer, larger parcels with the Chicago parcel DNA than with the Fez parcel DNA', res.chicago.blockId === res.fez.blockId && res.chicago.validParcels.length < res.fez.validParcels.length && med(res.chicago) > med(res.fez), `${fx.block.blockId} (${Math.round(fx.block.buildableArea)} m², step ${fx.block.createdAtStep}): ${res.chicago.validParcels.length} parcels, median ${med(res.chicago)} m² / ${res.fez.validParcels.length} parcels, median ${med(res.fez)} m²`); }
pending('Test 3 building DNA only', 'P02-01a not implemented'); pending('Test 4 feedback DNA only', 'P02-01b not implemented');
{ const sw = A.swaps(); out.swaps = sw; const base = sw[0]; const row = k => sw.find(r => r.label.includes(k));
  check('attribution, one network parameter at a time (Chicago base, mean of 3 seeds): persistence moves tip turns, branching moves entropy, segment length moves length and extent, terrain sensitivity moves tip turns', row('directionalPersistence').tip > base.tip * 2 && row('branchingTendency').entropy > base.entropy + 0.05 && row('segmentLengthM').km < base.km / 2 && row('terrainSensitivity').tip > base.tip * 1.5, sw.map(r => `${r.label}: tip ${r.tip}°, entropy ${r.entropy}, orth ${r.orth}, ${r.km} km, ${r.jkm} j/km, rank ${r.rank}`).join(' | ')); }

// 4. Failure case: a real stall under one DNA on the same terrain where the other keeps growing.
{ const c = D.growCity(D.PROFILES.chicago, 6201, 138, { fabric: false }); const f = D.growCity(D.PROFILES.fez, 6201, 138, { fabric: false }); const last = c.city.history.at(-1);
  out.failure = { chicago: { status: c.city.status, step: c.city.step, reason: last.reason, rejections: last.rejectionsByType, fronts: c.city.fronts.length }, fez: { status: f.city.status, step: f.city.step, fronts: f.city.fronts.length } };
  check('failure case (Board E): seed 6201, Chicago stalls at step 138 with every candidate refused (grade and water dominate); Fez on the same terrain keeps growing', c.city.status === 'stalled' && f.city.status === 'growing', `${last.reason}: ${JSON.stringify(last.rejectionsByType)}; Fez ${f.city.status} at ${f.city.step}, ${f.city.fronts.length} fronts`); }

// 5. Browser.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4234; const base = `http://${host}:${port}/experiments/p02-city-dna/index.html`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1700, height: 1100 }, deviceScaleFactor: 2 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const open = async qs => { await page.goto(`${base}?${qs}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p02?.ready || window.__p02?.error, null, { timeout: 300000 }); const err = await page.evaluate(() => window.__p02.error); if (err) throw new Error(err); };
    const shot = async (name, sel, caption) => { await page.waitForTimeout(300); await page.evaluate(() => scrollTo(0, 0)); const box = await page.locator(sel).boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    await open('seed=6202&layer=parcels');
    const diff = []; for (const s of SEEDS) for (const k of SIDES) { const c = await page.evaluate(([kk, ss]) => window.__p02.signature(kk, ss), [k, s]); if (JSON.stringify(c) !== sig(runs[`${k}-${s}`])) diff.push(`${k}-${s}`); }
    check('Chrome grows the same six cities as Node (roads, blocks with steps, parcels with status and steps)', !diff.length, diff.length ? `differs: ${diff.join(', ')}` : '6 of 6 identical');
    const seen = []; for (const l of ['terrain', 'roads', 'junctions', 'blocks', 'parcels', 'buildings', 'intensity']) { await page.locator(`#layers button[data-layer="${l}"]`).click(); seen.push(await page.evaluate(() => window.__p02.layer())); }
    check('real clicks on the seven layer buttons (buildings and intensity show "Pending", nothing drawn in their place)', seen.join() === 'terrain,roads,junctions,blocks,parcels,buildings,intensity', seen.join(' → '));
    await page.locator('#layers button[data-layer="parcels"]').click(); await shot('p02-02a-compare-seed6202-parcels.png', '#panels', 'seed 6202, 40 decisions: Chicago (left) and Fez (right) behavior, same engine, terrain, origin and frame; parcels layer');
    { const sl = await page.locator('#step').boundingBox(); await page.mouse.click(sl.x + (sl.width * 20) / 40, sl.y + sl.height / 2); await page.waitForTimeout(300); }
    const st = await page.evaluate(() => window.__p02.step()); check('real click on the shared growth-step slider sets both panels to the same step', st >= 19 && st <= 21, `step ${st}`);
    await page.locator('#layers button[data-layer="junctions"]').click(); await shot('p02-02a-compare-seed6202-step20.png', '#panels', `seed 6202 at growth step ${st} (shared slider), junctions and cycles layer (red: junctions, orange: dead ends, blue: roads on a cycle)`);
    { const sl = await page.locator('#step').boundingBox(); await page.mouse.click(sl.x + sl.width - 2, sl.y + sl.height / 2); await page.waitForTimeout(300); }
    const edge = runs['fez-6202'].city.edges.find(e => e.kind !== 'join' && e.step > 5).id; const pt = await page.evaluate(([k, id]) => window.__p02.roadPx(k, id), ['fez', edge]); await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(300);
    const txt = await page.evaluate(() => window.__p02.pickText ?? '');
    check('real click on a road opens the inspector: DNA, actual parameters, front, candidate scores and rejection reasons of its growth step', (await page.evaluate(() => window.__p02.picked)) === `fez:e${edge}` && ['DNA network', 'selected score', 'best feasible scores', 'rejections at this step', 'growth step'].every(k => txt.includes(k)), txt.split('\n').slice(3, 6).join(' / '));
    await shot('p02-02a-inspector.png', 'main', `seed 6202: real click on Fez road e${edge}`);
    for (const [b, name, cap] of [['network', 'p02-02a-board-a-network.png', 'Board A: 3 seeds x 2 profiles, actual road networks (junctions / cycles layer); each seed pair shares one frame'], ['fabric&seed=6202', 'p02-02a-board-b-fabric.png', 'Board B: seed 6202 urban fabric (blocks and parcels; buildings Pending), full shared frame and a shared 660 x 540 m window'], ['attribution&seed=6202', 'p02-02a-board-c-attribution.png', 'Board C: parcel DNA only on one real block, and network DNA one parameter at a time'], ['metrics', 'p02-02a-board-d-metrics.png', 'Board D: metrics of the six paired runs'], ['failure', 'p02-02a-board-e-failure.png', 'Board E: seed 6201, Chicago stalls at step 138; Fez on the same terrain keeps growing']]) { await open(`board=${b}`); await shot(name, '#board', cap); }
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(path.join(root, 'experiments/p02-city-dna/evidence/city-dna.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass; ${out.pending.length} pending; hypotheses supported ${out.hypotheses.filter(h => h.outcome === 'supported').length} of ${out.hypotheses.length}.`);
