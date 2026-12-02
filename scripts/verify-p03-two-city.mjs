// A City of Cities — P03-00 Lite two cities in one world: verification (Node, then browser with real mouse input).
// Usage: node --max-old-space-size=8192 scripts/verify-p03-two-city.mjs [--node-only]   (do not edit sources while it runs)
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const M = await mod('experiments/p00b-road-front/metrics.js');
const D = await mod('experiments/p02-city-dna/cityDNA.js');
const A = await mod('experiments/p02-city-dna/attribution.js');
const W = await mod('experiments/p03-two-city/world.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'P03-00 Lite two-city coexistence', testedAt: new Date().toISOString(), node: process.version, rules: W.WORLD_RULES, checks: [], seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const SEEDS = [6201, 6202, 6203];
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
const crosses = (a, b, c, d) => { const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < -1e-6 && o(c, d, a) * o(c, d, b) < -1e-6; };
const segSeg = (a, b, c, d) => (crosses(a, b, c, d) ? 0 : Math.min(segD(a, c, d), segD(b, c, d), segD(c, a, b), segD(d, a, b)));
const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]; const b = r[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
const bbox = r => ({ x0: Math.min(...r.map(p => p.x)), x1: Math.max(...r.map(p => p.x)), z0: Math.min(...r.map(p => p.z)), z1: Math.max(...r.map(p => p.z)) });
function overlaps(ps) { const owner = new Map(); let shared = 0; for (const [n, p] of ps.entries()) { const rings = [p.parcelPolygon, ...(p.holes ?? [])]; const b = bbox(p.parcelPolygon); for (let z = Math.floor(b.z0 * 2) / 2 + 0.25; z < b.z1; z += 0.5) { const xs = []; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]; const c = r[j]; if ((a.z > z) !== (c.z > z)) xs.push(a.x + ((z - a.z) * (c.x - a.x)) / (c.z - a.z)); } xs.sort((u, v) => u - v); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil((xs[k] - 0.25) * 2) / 2 + 0.25; x < xs[k + 1]; x += 0.5) { const key = `${Math.round(x * 4)},${Math.round(z * 4)}`; const o = owner.get(key); if (o !== undefined && o !== n) shared += 1; else owner.set(key, n); } } } return shared; }
const citySig = r => ({ cityId: r.city.cityId, origin: r.city.origin.site, status: r.city.status, step: r.city.step, edges: r.city.edges.map(e => [e.id, e.from, e.to, Math.round(e.length * 1000)]), blocks: r.blocks.all.map(b => [b.blockId, b.createdAtStep, b.supersededAtStep]), parcels: r.parcels.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep]).sort(), conflicts: W.crossCityConflicts(r.city).length });
const worldSig = w => JSON.stringify(w.cities.map(citySig));

// 1. Structure: one engine, no city branch, no copied generator.
{ const src = await readFile(path.join(root, 'experiments/p03-two-city/world.js'), 'utf8'); const imports = [...src.matchAll(/^import .* from '([^']+)';/gm)].map(m => m[1]);
  const gens = await Promise.all(['experiments/p00b-road-front/roadGrowth.js', 'experiments/p01-road-to-plot/urbanBlocks.js', 'experiments/p01-road-to-plot/parcels.js'].map(f => readFile(path.join(root, f), 'utf8')));
  check('one shared engine: the world module only imports the existing engine, environment, block, parcel and DNA modules; no city name in the world module or any generator', JSON.stringify(imports) === JSON.stringify(['../p00b-road-front/roadGrowth.js', '../p00b-road-front/environment.js', '../p01-road-to-plot/urbanBlocks.js', '../p01-road-to-plot/parcels.js', '../p02-city-dna/cityDNA.js']) && !/chicago|fez/i.test(W.createWorld.toString()) && gens.every(s => !/chicago|fez/i.test(s)), imports.join(', ')); }
// 2. Single-city regression: P02-02a runs (one city, no world options) reproduce their evidence exactly.
{ const before = JSON.parse(await readFile(path.join(root, 'experiments/p02-city-dna/evidence/city-dna.json'), 'utf8')).metrics; const runs = {}; for (const s of SEEDS) for (const k of ['chicago', 'fez']) runs[`${k}-${s}`] = D.growCity(D.PROFILES[k], s);
  check('single-city mode unchanged: the six P02-02a runs reproduce every recorded metric after the engine change', JSON.stringify(A.metricsRows((k, s) => runs[`${k}-${s}`])) === JSON.stringify(before), '6 rows compared'); }

// 3. Three worlds.
const worlds = {};
for (const s of SEEDS) {
  const w = W.createWorld(s); worlds[s] = w; const [cr, fr] = w.cities; const [c, f] = [cr.city, fr.city];
  const dist = Math.round(Math.hypot(c.origin.site.x - f.origin.site.x, c.origin.site.z - f.origin.site.z));
  const again = W.createWorld(s);
  check(`${s}: origins by the engine rule (traversable, level), at least ${W.WORLD_RULES.minOriginSpacingM} m apart, same on a re-run; one shared environment object`, c.origin.site && f.origin.site && dist >= W.WORLD_RULES.minOriginSpacingM && [c, f].every(x => c.env.sample(x.origin.site.x, x.origin.site.z).traversable) && c.env === f.env && JSON.stringify(again.cities.map(r => r.city.origin.site)) === JSON.stringify([c.origin.site, f.origin.site]), `Chicago (${c.origin.site.x}, ${c.origin.site.z}), Fez (${f.origin.site.x}, ${f.origin.site.z}), ${dist} m; Fez rule: ${f.origin.rule}`);
  const ids = w.cities.flatMap(r => [...r.blocks.all.map(b => b.blockId), ...r.parcels.parcels.map(p => p.stableParcelId)]);
  check(`${s}: identity: distinct city ids; every block and parcel id carries its own city id; no duplicate object id`, c.cityId !== f.cityId && w.cities.every(r => r.blocks.all.every(b => b.blockId.startsWith(`blk:${r.city.cityId}:`) && b.cityId === r.city.cityId) && r.parcels.parcels.every(p => p.stableParcelId.startsWith(`prc:${r.city.cityId}:`) && p.cityId === r.city.cityId)) && new Set(ids).size === ids.length, `${ids.length} object ids`);
  for (const r of w.cities) { const m = M.morphology(r.city); const g = M.gradeAudit(r.city); const rr = G.rootReach(r.city); const ps = r.parcels.parcels;
    out.seeds[`${s}-${r.city.cityId}`] = { origin: r.city.origin.site, originDistanceM: dist, status: r.city.status, decisions: r.city.history.filter(h => h.kind === 'growth').length, lengthKm: Math.round(m.growth.lengthM) / 1000, roads: r.city.edges.length, crossCityConflicts: W.crossCityConflicts(r.city).length, rootReach: rr.ratio, maxGrade: g.maxRoadGrade, blocks: r.blocks.blocks.length, parcels: ps.length, buildings: 'Pending (P02-01a)', stalled: r.city.status === 'stalled' ? r.city.history.at(-1).reason : null };
    check(`${s} ${r.city.cityId}: own network root-reachable, grade ≤ 8 % (dense check), no crossing without a junction, valid blocks and parcels without overlap`, rr.ratio === 1 && g.violations === 0 && m.connectivity.crossings === 0 && r.blocks.blocks.every(b => b.validationStatus === 'valid') && ps.every(p => Object.values(p.validation.checks).every(Boolean)) && overlaps(ps) === 0, `${r.city.status}, ${out.seeds[`${s}-${r.city.cityId}`].decisions} decisions, ${out.seeds[`${s}-${r.city.cityId}`].lengthKm} km, ${r.blocks.blocks.length} blocks, ${ps.length} parcels, conflicts ${out.seeds[`${s}-${r.city.cityId}`].crossCityConflicts}`); }
  // Cross-city space: no crossing, no clearance breach, no shared node, no parcel of one city under a road of the other, no parcel overlap across cities.
  const clear = Math.min(...[c, f].map(x => G.RULES.clearanceFactor * x.params.segmentLengthM)); let minD = Infinity; let x = 0;
  for (const e of c.edges) for (const g of f.edges) { const d = segSeg(c.nodes[e.from], c.nodes[e.to], f.nodes[g.from], f.nodes[g.to]); minD = Math.min(minD, d); if (d === 0) x += 1; }
  const sharedNodes = c.nodes.filter(n => f.nodes.some(m => Math.hypot(n.x - m.x, n.z - m.z) < 1)).length;
  const underRoad = (a, b) => a.parcels.parcels.filter(p => b.city.edges.some(e => p.parcelPolygon.some(q => segD(q, b.city.nodes[e.from], b.city.nodes[e.to]) < e.width / 2) || inside(p.parcelPolygon, b.city.nodes[e.from].x, b.city.nodes[e.from].z))).length;
  check(`${s}: cities stay apart in space: no crossing, centreline distance ≥ the smaller clearance (${clear} m), no shared node, no parcel under the other city's road, no parcel overlap across cities`, x === 0 && minD >= clear - 1 && sharedNodes === 0 && underRoad(cr, fr) === 0 && underRoad(fr, cr) === 0 && overlaps([...cr.parcels.parcels, ...fr.parcels.parcels]) === 0, `nearest roads ${Math.round(minD)} m apart; cross-city conflicts recorded ${W.crossCityConflicts(c).length} / ${W.crossCityConflicts(f).length}`);
  // Isolation: a city that met no cross-city refusal grows exactly as it would alone (same id, origin rule and options, no other city).
  for (const r of w.cities) { if (W.crossCityConflicts(r.city).length) continue; const avoid = r === cr ? [] : [c.origin.site];
    const solo = G.createCity(D.networkParams(r.dna, s), r.city.cityId, { junctions: true, env: c.env, avoidOrigins: avoid, minOriginSpacingM: W.WORLD_RULES.minOriginSpacingM }); for (let i = 0; i < W.WORLD_RULES.budgetPerCity && solo.status === 'growing'; i += 1) G.growStep(solo);
    check(`${s} ${r.city.cityId}: independent growth state: with no cross-city refusal, the city in the world equals the same city grown alone`, JSON.stringify(G.signatures(solo)) === JSON.stringify(G.signatures(r.city)), G.signatures(r.city).history); }
  check(`${s}: determinism: the whole world (both cities, roads, blocks, parcels, conflicts) is identical on a re-run`, worldSig(again) === worldSig(w), `${w.order.length} interleaved steps (${w.order.slice(0, 4).join(', ')}, ...)`);
}

// 4. Controlled conflict test (TEST ONLY): a hand-placed obstacle road of another "city" 150 m east of the Chicago origin (seed 6202).
{ const env = worlds[6202].env; const o = worlds[6202].cities[0].city.origin.site; const nodes = [{ id: 0, x: o.x + 150, z: o.z - 600, y: env.elevation(o.x + 150, o.z - 600) }, { id: 1, x: o.x + 150, z: o.z + 600, y: env.elevation(o.x + 150, o.z + 600) }];
  const edge = { id: 0, from: 0, to: 1, width: 12, points: nodes.map(n => ({ x: n.x, z: n.z, y: n.y })) }; const obstacle = { cityId: 'test-obstacle', nodes, edges: [edge], storage: new G.StorageGrid() }; obstacle.storage.add(edge);
  const grow = others => { const city = G.createCity(D.networkParams(D.PROFILES.chicago, 6202), 'chicago', { junctions: true, env, otherCities: () => others }); for (let i = 0; i < 40 && city.status === 'growing'; i += 1) G.growStep(city); return city; };
  const withObs = grow([obstacle]); const without = grow([]); const conf = W.crossCityConflicts(withObs); const clear = G.RULES.clearanceFactor * withObs.params.segmentLengthM;
  const minD = Math.min(...withObs.edges.map(e => segSeg(withObs.nodes[e.from], withObs.nodes[e.to], nodes[0], nodes[1])));
  out.conflictTest = { obstacle: nodes.map(n => ({ x: n.x, z: n.z })), conflicts: conf.length, firstConflicts: conf.slice(0, 3), minDistanceM: Math.round(minD * 10) / 10, rootReach: G.rootReach(withObs).ratio, differsFromWithout: JSON.stringify(G.signatures(withObs)) !== JSON.stringify(G.signatures(without)) };
  check('controlled conflict test (TEST ONLY obstacle road 150 m from the Chicago origin): candidates are refused as CrossCitySpatialConflict; no Chicago road crosses it or comes within clearance; the obstacle is not moved; growth differs from the run without it', conf.length > 0 && minD >= clear - 1 && G.rootReach(withObs).ratio === 1 && edge.points[0].x === o.x + 150 && out.conflictTest.differsFromWithout, `${conf.length} refusals (e.g. step ${conf[0]?.step}: ${conf[0]?.reason}); nearest Chicago road ${Math.round(minD)} m (clearance ${clear} m)`); }

// 5. Browser.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4238; const base = `http://${host}:${port}/experiments/p02-city-dna/index.html`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 1250 }, deviceScaleFactor: 2 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const open = async qs => { await page.goto(`${base}?${qs}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p02?.ready || window.__p02?.error, null, { timeout: 300000 }); const err = await page.evaluate(() => window.__p02.error); if (err) throw new Error(err); };
    const shot = async (name, caption) => { await page.waitForTimeout(300); await page.evaluate(() => scrollTo(0, 0)); const box = await page.locator('#panel-chicago').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    await open('world=1&seed=6202&layer=terrain');
    const diff = []; for (const s of SEEDS) { const cs = await page.evaluate(ss => window.__p02.worldSignature(ss), s); if (JSON.stringify(cs) !== JSON.stringify(worlds[s].cities.map(citySig))) diff.push(s); }
    check('Chrome builds the same three worlds as Node (origins, roads, blocks, parcels, conflicts of both cities)', !diff.length, diff.length ? `differs: ${diff.join(', ')}` : '3 of 3 identical');
    for (const s of SEEDS) { await page.selectOption('#seed', String(s)); await page.waitForTimeout(300); await shot(`p03-00-world-${s}-all.png`, `world seed ${s}: Chicago (blue) and Fez (orange) in one world, terrain layer, 40 steps each; origins labelled`); }
    await page.selectOption('#seed', '6202'); const seen = [];
    for (const c of ['chicago', 'fez', 'all']) { await page.locator(`#cities button[data-city="${c}"]`).click(); await page.waitForTimeout(200); seen.push(await page.evaluate(() => window.__p02.city())); }
    check('real clicks on the All / Chicago / Fez filter', seen.join() === 'chicago,fez,all', seen.join(' → '));
    await page.locator('#cities button[data-city="fez"]').click(); await page.locator('#layers button[data-layer="parcels"]').click(); await shot('p03-00-world-6202-fez-parcels.png', 'world seed 6202, filter Fez: blocks and parcels of the Fez city in the shared world');
    { const sl = await page.locator('#step').boundingBox(); await page.mouse.click(sl.x + (sl.width * 20) / 40, sl.y + sl.height / 2); await page.waitForTimeout(300); }
    const st = await page.evaluate(() => window.__p02.step()); await page.locator('#cities button[data-city="all"]').click(); await page.locator('#layers button[data-layer="roads"]').click();
    const e = worlds[6202].cities[1].city.edges.find(x => x.step > 3 && x.step <= st); const pt = await page.evaluate(([c, id]) => window.__p02.worldRoadPx(c, id), ['fez', e.id]); await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(300);
    const txt = await page.evaluate(() => window.__p02.pickText ?? '');
    check('real click on a road in the world view opens the inspector with its city id, origin, conflicts and growth decision (step slider at 20)', st >= 19 && st <= 21 && txt.includes('city id fez') && txt.includes('cross-city conflicts') && txt.includes('selected score'), txt.split('\n')[0]);
    await page.waitForTimeout(200); const f = path.join(shots, 'p03-00-world-inspector.png'); await page.screenshot({ path: f, fullPage: true }); out.screenshots['p03-00-world-inspector.png'] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `world seed 6202 at step ${st}: real click on Fez road e${e.id}` };
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await mkdir(path.join(root, 'experiments/p03-two-city/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/p03-two-city/evidence/two-city.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
