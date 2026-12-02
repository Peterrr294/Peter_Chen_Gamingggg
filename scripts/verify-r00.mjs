// A City of Cities — R00 original growth recovery audit: verification (Node, then browser with real mouse input).
// Usage: node --max-old-space-size=8192 scripts/verify-r00.mjs [--node-only]   (do not edit sources while it runs)
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const D = await mod('experiments/p02-city-dna/cityDNA.js');
const A = await mod('experiments/p02-city-dna/attribution.js');
const C = await mod('experiments/r00-recovery/compare.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'R00 original growth recovery audit', testedAt: new Date().toISOString(), node: process.version, checks: [], comparison: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const SEEDS = [6201, 6202, 6203];
const strip = R => R.cases.map(k => ({ city: k.city, centre: k.centre, legacy: k.legacy, pseries: k.pseries }));

// 1. Legacy untouched; the adapter only replaces the surface arrays; P-Series unchanged.
{ let clean = false; try { clean = execFileSync('git', ['diff', '--name-only', '--', 'experiments/seed-terrain', 'experiments/world-grid', 'experiments/city-of-cities', 'experiments/growing-world'], { cwd: root, encoding: 'utf8' }).trim() === ''; } catch { clean = false; }
  const src = await readFile(path.join(root, 'experiments/r00-recovery/legacyOnEnv.js'), 'utf8'); const imports = [...src.matchAll(/^import .* from '([^']+)';/gm)].map(m => m[1]);
  check('legacy generators unchanged (seed-terrain, world-grid, city-of-cities, growing-world); the R00 adapter calls the legacy chain as written and only supplies height and water from the continuous environment', clean && JSON.stringify(imports) === JSON.stringify(['../p00b-road-front/environment.js', '../world-grid/WorldGrid.js', '../seed-terrain/config.js']), `git diff ${clean ? 'empty' : 'NOT empty'}; adapter imports ${imports.join(', ')}`); }
{ const before = JSON.parse(await readFile(path.join(root, 'experiments/p02-city-dna/evidence/city-dna.json'), 'utf8')).metrics; const runs = {}; for (const s of SEEDS) for (const k of ['chicago', 'fez']) runs[`${k}-${s}`] = D.growCity(D.PROFILES[k], s);
  check('P-Series growth unchanged in this round (the six P02-02a runs reproduce every recorded metric)', JSON.stringify(A.metricsRows((k, s) => runs[`${k}-${s}`])) === JSON.stringify(before), '6 rows compared'); }
// 2. Same-terrain comparison, three seeds (diagnostic; values recorded, deterministic).
for (const s of SEEDS) { const R = C.runComparison(s); const again = C.runComparison(s); out.comparison[s] = strip(R);
  check(`${s}: legacy and P-Series compared on the same terrain and window (Chicago, Fez at the P-Series origin; Venice at the nearest 15-50 % water window); deterministic`, JSON.stringify(strip(R)) === JSON.stringify(strip(again)) && R.cases.every(k => k.legacy), R.cases.map(k => `${k.city}: legacy ${k.legacy.roadKm} km, orthogonal ${k.legacy.orthogonal}, above 8 % ${Math.round(k.legacy.shareAbove8pct * 1000) / 10} %, components ${k.legacy.components} | P ${k.pseries ? `${k.pseries.roadKm} km, orthogonal ${k.pseries.orthogonal}, above 8 % 0` : 'none'}`).join(' · ')); }

// 3. Browser: comparison page (Chrome = Node) and terrain on demand in the P00b viewer.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4239; const base = `http://${host}:${port}/experiments/`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(`${base}r00-recovery/index.html`)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1.5 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const save = async (name, caption, clip = null) => { await page.waitForTimeout(300); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: !clip, ...(clip ? { clip } : {}) }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    await page.goto(`${base}r00-recovery/index.html?seed=6202`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__r00?.ready || window.__r00?.error, null, { timeout: 300000 });
    for (const s of SEEDS) { await page.selectOption('#seed', String(s)); await page.waitForFunction(ss => window.__r00.data?.worldSeed === ss, s, { timeout: 300000 }); const d = await page.evaluate(() => window.__r00.data.cases.map(k => ({ city: k.city, centre: k.centre, legacy: k.legacy, pseries: k.pseries })));
      check(`${s}: Chrome computes the same comparison as Node (real seed selection)`, JSON.stringify(d) === JSON.stringify(out.comparison[s]), `${d.length} cases`); await save(`r00-compare-seed${s}.png`, `seed ${s}: legacy strategy (left) and P-Series growth (right) on the same terrain and 1024 m window; red = road grade above 8 %`); }
    // P00b viewer: terrain built on demand.
    await page.goto(`${base}p00b-road-front/index.html?seed=6202&steps=30&step=0`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p00b?.ready || window.__p00b?.error, null, { timeout: 300000 }); await page.waitForTimeout(400);
    const t0 = await page.evaluate(() => window.__p00b.terrainTiles); await save('r00-terrain-on-demand-step0.png', 'P00b viewer, seed 6202, step 0: terrain tiles only around the origin (3 x 3 storage cells); the camera keeps the run frame', { x: 0, y: 0, width: 1100, height: 740 });
    { const sl = await page.locator('input[type=range]').first().boundingBox(); await page.mouse.click(sl.x + sl.width - 2, sl.y + sl.height / 2); await page.waitForTimeout(600); }
    const t1 = await page.evaluate(() => window.__p00b.terrainTiles); const seam = await page.evaluate(() => window.__p00b.tileSeam()); const st = await page.evaluate(() => document.body.innerText.match(/step (\d+) of 30/)?.[1]);
    await save('r00-terrain-on-demand-step30.png', `P00b viewer, seed 6202, step ${st} (real slider click): tiles added only where roads and candidates reached`, { x: 0, y: 0, width: 1100, height: 740 });
    check('P00b viewer: terrain is built on demand (step 0 only around the origin; tiles added when the replay reaches new cells); adjacent tiles are continuous', t0.shown === 9 && t0.built === 9 && Number(st) === 30 && t1.built > t0.built && seam.sharedEdges > 0 && seam.maxHeightStepM === 0, `step 0: ${t0.built} tiles; step ${st}: ${t1.built} built, ${t1.shown} shown; ${seam.sharedEdges} shared edges, max height step ${seam.maxHeightStepM} m`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await mkdir(path.join(root, 'experiments/r00-recovery/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/r00-recovery/evidence/r00-audit.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
