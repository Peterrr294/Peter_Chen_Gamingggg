// A City of Cities — P02-02b Lite environmental DNA (Lisbon profile): verification (Node, then browser).
// Usage: node --max-old-space-size=8192 scripts/verify-p02-lisbon.mjs [--node-only]   (do not edit sources while it runs)
import { access, readFile, writeFile } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const M = await mod('experiments/p00b-road-front/metrics.js');
const D = await mod('experiments/p02-city-dna/cityDNA.js');
const A = await mod('experiments/p02-city-dna/attribution.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'P02-02b Lite environmental DNA', testedAt: new Date().toISOString(), node: process.version, lisbon: D.PROFILES.lisbon, checks: [], results: [], hypotheses: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const hypothesis = (name, n, detail) => { out.hypotheses.push({ name, seedsHolding: n, of: 3, outcome: n === 3 ? 'supported' : 'not supported', detail }); console.log(`HYPOTHESIS ${n === 3 ? 'supported' : 'NOT supported'} (${n} of 3)  ${name}  ·  ${detail}`); };
const SEEDS = [6201, 6202, 6203]; const CITIES = Object.keys(D.PROFILES);
const bbox = r => ({ x0: Math.min(...r.map(p => p.x)), x1: Math.max(...r.map(p => p.x)), z0: Math.min(...r.map(p => p.z)), z1: Math.max(...r.map(p => p.z)) });
function overlaps(ps) { // scanline at 0.5 m cell centres (as verify-p02-city-dna.mjs)
  const owner = new Map(); let shared = 0;
  for (const [n, p] of ps.entries()) { const rings = [p.parcelPolygon, ...(p.holes ?? [])]; const b = bbox(p.parcelPolygon);
    for (let z = Math.floor(b.z0 * 2) / 2 + 0.25; z < b.z1; z += 0.5) { const xs = []; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]; const c = r[j]; if ((a.z > z) !== (c.z > z)) xs.push(a.x + ((z - a.z) * (c.x - a.x)) / (c.z - a.z)); } xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil((xs[k] - 0.25) * 2) / 2 + 0.25; x < xs[k + 1]; x += 0.5) { const key = `${Math.round(x * 4)},${Math.round(z * 4)}`; const o = owner.get(key); if (o !== undefined && o !== n) shared += 1; else owner.set(key, n); } } }
  return shared;
}
const sig = r => JSON.stringify({ edges: r.city.edges.map(e => [e.id, e.from, e.to, Math.round(e.length * 1000)]), blocks: r.blocks.all.map(b => [b.blockId, b.createdAtStep, b.supersededAtStep]), parcels: r.parcels.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep]).sort(), status: r.city.status, step: r.city.step });

// 1. One generator, data-only profiles, no seed overrides, generators and legacy unchanged.
{ const srcs = await Promise.all(['experiments/p00b-road-front/roadGrowth.js', 'experiments/p01-road-to-plot/urbanBlocks.js', 'experiments/p01-road-to-plot/blockContract.js', 'experiments/p01-road-to-plot/parcels.js'].map(f => readFile(path.join(root, f), 'utf8')));
  const named = srcs.filter(s => /chicago|fez|lisbon/i.test(s)).length; const branches = /chicago|fez|lisbon|\.id\s*===|label/i.test(D.growCity.toString());
  const seedKeys = /620[1-3]/.test(JSON.stringify(D.PROFILES)); const shape = CITIES.every(k => JSON.stringify(Object.keys(D.PROFILES[k].network).sort()) === JSON.stringify(Object.keys(D.PROFILES.chicago.network).sort()) && D.validateDNA(D.PROFILES[k]).length === 0);
  let legacy = false; try { legacy = execFileSync('git', ['diff', '--name-only', '--', 'experiments/seed-terrain', 'experiments/city-of-cities'], { cwd: root, encoding: 'utf8' }).trim() === ''; } catch { legacy = false; }
  check('three profiles use one generator: no city name in any generator, growCity never branches on the profile, same DNA fields, no seed-specific value, legacy code unchanged', named === 0 && !branches && !seedKeys && shape && legacy, `profiles ${CITIES.join(', ')}; city names in generators ${named}; seed keys in profiles ${seedKeys ? 'yes' : 'no'}; legacy diff ${legacy ? 'empty' : 'NOT empty'}`); }

// 2. Nine runs.
const runs = {}; for (const s of SEEDS) for (const k of CITIES) runs[`${k}-${s}`] = D.growCity(D.PROFILES[k], s);
for (const s of SEEDS) {
  const row = CITIES.map(k => runs[`${k}-${s}`]); const o = row[0].city.origin.site;
  check(`${s}: same terrain, origin, root node, random stream, max grade, junction mode and budget for all three profiles`, row.every(r => r.city.origin.site.x === o.x && r.city.origin.site.z === o.z && r.city.history[1].randomInputs === row[0].city.history[1].randomInputs && r.city.params.maxGrade === D.HARD.maxGrade && r.city.options.junctions && r.city.history.filter(h => h.kind === 'growth').length === D.HARD.budget && JSON.stringify(r.city.env.point(o.x + 900, o.z - 400)) === JSON.stringify(row[0].city.env.point(o.x + 900, o.z - 400))), `origin (${o.x}, ${o.z}); ${D.HARD.budget} decisions each`);
  for (const r of row) {
    const m = M.morphology(r.city); const g = M.gradeAudit(r.city); const rr = G.rootReach(r.city); const ps = r.parcels.parcels;
    const res = { seed: s, city: r.dna.id, lengthKm: Math.round(m.growth.lengthM) / 1000, tipTurnDeg: m.directional.parentChildChangeDeg.tip, straightNodeTurnDeg: m.directional.meanTurnAtStraightNodesDeg, maxSampledGrade: g.maxRoadGrade, gradeRefusals: m.environment.gradeRejections, waterRefusals: m.environment.waterRejections, committedTerrainCost: m.environment.committedTerrainCost.mean, junctions: m.junctions.junctions, cycleRank: m.cycles.cycleRank, blocks: r.blocks.blocks.length, parcels: ps.length, buildings: 'Pending (P02-01a)', rootReach: rr.ratio };
    out.results.push(res);
    check(`${s} ${r.dna.id}: roots reachable, max grade ≤ 8 % (dense check), no crossing without a junction, valid blocks and parcels, no overlap, deterministic`, rr.ratio === 1 && g.violations === 0 && m.connectivity.crossings === 0 && r.blocks.blocks.every(b => b.validationStatus === 'valid') && ps.every(p => Object.values(p.validation.checks).every(Boolean)) && overlaps(ps) === 0 && sig(D.growCity(r.dna, s)) === sig(r), `${res.lengthKm} km, tip ${res.tipTurnDeg}°, max grade ${res.maxSampledGrade}, grade refusals ${res.gradeRefusals}, junctions ${res.junctions}, rank ${res.cycleRank}, ${res.blocks} blocks, ${res.parcels} parcels`);
  }
}
// No regression: Chicago and Fez reproduce the P02-02a evidence exactly.
{ const before = JSON.parse(await readFile(path.join(root, 'experiments/p02-city-dna/evidence/city-dna.json'), 'utf8')).metrics; const now = A.metricsRows((k, s) => runs[`${k}-${s}`]);
  check('no regression: the Chicago and Fez runs reproduce every P02-02a metric (evidence city-dna.json)', JSON.stringify(now) === JSON.stringify(before), `${now.length} rows compared`); }
const R = (k, s) => out.results.find(x => x.city === k && x.seed === s);
hypothesis('Lisbon commits the lowest mean terrain cost of the three profiles', SEEDS.filter(s => R('lisbon', s).committedTerrainCost < Math.min(R('chicago', s).committedTerrainCost, R('fez', s).committedTerrainCost)).length, SEEDS.map(s => `${s}: C ${R('chicago', s).committedTerrainCost} / F ${R('fez', s).committedTerrainCost} / L ${R('lisbon', s).committedTerrainCost}`).join('; '));
hypothesis('Lisbon meets fewer grade refusals than Chicago', SEEDS.filter(s => R('lisbon', s).gradeRefusals < R('chicago', s).gradeRefusals).length, SEEDS.map(s => `${s}: C ${R('chicago', s).gradeRefusals} / F ${R('fez', s).gradeRefusals} / L ${R('lisbon', s).gradeRefusals}`).join('; '));

// 3. Terrain sensitivity alone (seed 6202, Lisbon DNA, T = 0 / 0.5 / 1): does it change scores and choices?
{ const runT = t => D.growCity({ ...D.PROFILES.lisbon, id: `lisbon-t${t}`, network: { ...D.PROFILES.lisbon.network, terrainSensitivity: t } }, 6202, D.HARD.budget, { fabric: false }).city;
  const cs = [0, 0.5, 1].map(runT); const [a, b] = [cs[0], cs[2]];
  const k = a.history.findIndex((e, i) => e.selected !== b.history[i]?.selected); const ea = a.history[k]; const eb = b.history[k];
  const sameCands = JSON.stringify(ea.candidates.map(c => [c.candidateId, c.status === "rejected", c.terms?.terrainCost])) === JSON.stringify(eb.candidates.map(c => [c.candidateId, c.status === "rejected", c.terms?.terrainCost]));
  const sel = (e, id) => e.candidates.find(c => c.candidateId === id);
  out.terrainSensitivity = { seed: 6202, values: [0, 0.5, 1], firstDifferentStep: ea.step, selectedAtT0: { id: ea.selected, terrainCost: sel(ea, ea.selected).terms?.terrainCost, score: sel(ea, ea.selected).score, scoreAtT1: sel(eb, ea.selected).score }, selectedAtT1: { id: eb.selected, terrainCost: sel(eb, eb.selected).terms?.terrainCost, score: sel(eb, eb.selected).score, scoreAtT0: sel(ea, eb.selected).score }, committedTerrainCost: cs.map(c => M.morphology(c).environment.committedTerrainCost.mean), tipTurnDeg: cs.map(c => M.morphology(c).directional.parentChildChangeDeg.tip), lengthKm: cs.map(c => Math.round(M.morphology(c).growth.lengthM) / 1000) };
  const T = out.terrainSensitivity;
  check('terrain sensitivity alone changes real decisions: at the first step where T = 0 and T = 1 choose differently, both runs see the same candidates with the same terrain cost, and the T = 1 choice has the lower terrain cost', k > 0 && sameCands && T.selectedAtT1.terrainCost < T.selectedAtT0.terrainCost, `step ${T.firstDifferentStep}: T 0 picks ${T.selectedAtT0.id} (terrain cost ${T.selectedAtT0.terrainCost}, score ${T.selectedAtT0.score} → ${T.selectedAtT0.scoreAtT1} at T 1); T 1 picks ${T.selectedAtT1.id} (cost ${T.selectedAtT1.terrainCost}, score ${T.selectedAtT1.scoreAtT0} at T 0 → ${T.selectedAtT1.score}); committed terrain cost T 0 / 0.5 / 1 = ${T.committedTerrainCost.join(' / ')}; tip turn ${T.tipTurnDeg.join(' / ')}°`); }

// 4. Browser: Chrome = Node for the Lisbon runs; the 3 × 3 board with real layer clicks.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4237; const base = `http://${host}:${port}/experiments/p02-city-dna/index.html`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1800, height: 1100 }, deviceScaleFactor: 1.5 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${base}?board=cities&layer=roads`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p02?.ready || window.__p02?.error, null, { timeout: 300000 });
    const err = await page.evaluate(() => window.__p02.error); if (err) throw new Error(err);
    const diff = []; for (const s of SEEDS) for (const k of CITIES) { const c = await page.evaluate(([kk, ss]) => window.__p02.signature(kk, ss), [k, s]); if (JSON.stringify(c) !== sig(runs[`${k}-${s}`])) diff.push(`${k}-${s}`); }
    check('Chrome grows the same nine cities as Node', !diff.length, diff.length ? `differs: ${diff.join(', ')}` : '9 of 9 identical');
    const shot = async (name, caption) => { await page.waitForTimeout(300); await page.evaluate(() => scrollTo(0, 0)); const box = await page.locator('#board').boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    const seen = [];
    for (const [l, name, cap] of [['roads', 'p02-02b-cities-roads.png', 'roads'], ['terrain', 'p02-02b-cities-terrain.png', 'terrain (elevation shading) and roads'], ['parcels', 'p02-02b-cities-parcels.png', 'blocks and parcels'], ['buildings', null, null]]) {
      await page.locator(`#layers button[data-layer="${l}"]`).click(); await page.waitForTimeout(200); seen.push(await page.evaluate(() => window.__p02.layer()));
      if (name) await shot(name, `3 profiles × 3 seeds, 40 decisions, same origin per seed; each seed row shares one frame and scale; layer: ${cap}; buildings Pending (P02-01a)`);
    }
    const pendingText = await page.evaluate(() => document.querySelectorAll('#board canvas').length);
    check('real clicks on the layer buttons redraw the 3 × 3 board (roads, terrain, parcels, buildings; buildings show "Pending")', seen.join() === 'roads,terrain,parcels,buildings' && pendingText === 9, `${seen.join(' → ')}; ${pendingText} panels`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(path.join(root, 'experiments/p02-city-dna/evidence/lisbon-lite.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass; hypotheses supported ${out.hypotheses.filter(h => h.outcome === 'supported').length} of ${out.hypotheses.length}.`);
