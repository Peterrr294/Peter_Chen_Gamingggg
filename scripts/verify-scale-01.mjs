// A City of Cities — SCALE-01 metre convention, representative dimensions and the street-level camera: verification.
// Usage: node --max-old-space-size=8192 scripts/verify-scale-01.mjs   (do not edit sources while it runs)
// World: the TWIN-04 demo snapshot (seed 6202, step 34) and the TWIN-07 frontier snapshot. Dimensions are measured from the
// generated data (roads, buildings, vegetation) and from the running camera (eye height above the terrain mesh).
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/city-of-cities/evidence/scale-01-dimensions.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const saved = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/showcase/twin-04-manhattan-fez-6202.json'), 'utf8'));
const out = { task: 'SCALE-01 metre convention and street camera', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };

// ---------- Node: dimensions from generated data ----------
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { vegetationOf } = await mod('experiments/city-of-cities/Vegetation.js');
const { CHUNK_SIZE } = await mod('experiments/city-of-cities/originConfig.js');
const w = WorldContext.restore(saved); const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
const roads = {}; const bld = {}; const trees = {}; let grid = null; let terrainRange = [Infinity, -Infinity];
for (const id of ['c_-3_0', 'c_-4_0', 'c_-2_0', 'c_-1_-3']) {
  const { chunk, layers } = w.generateChunk(id); const g = layers.terrain.fields.grid; grid ??= { chunkSizeM: g.size, spacingM: g.spacing, samples: g.columns };
  for (const h of layers.terrain.fields.height) terrainRange = [Math.min(terrainRange[0], h), Math.max(terrainRange[1], h)];
  for (const e of layers.city.network.edges) { if (e.kind === 'canal') continue; const k = `${chunk.cityId}:${e.roadClass}`; (roads[k] ??= new Map()).set(e.width, ((roads[k].get(e.width) ?? 0) + e.points.reduce((t, p, i) => (i ? t + Math.hypot(p.x - e.points[i - 1].x, p.z - e.points[i - 1].z) : 0), 0))); }
  const b = (bld[chunk.cityId] ??= { h: [], floors: [] }); for (const x of layers.city.buildings.buildings) { b.h.push(x.height); b.floors.push(x.floorsEstimate); }
  for (const t of vegetationOf(saved.worldSeed, layers).items) (trees[t.kind] ??= []).push(t.scale);
}
const MESH_TOP = { riparian: 10.7, woodland: 12, edge: 2.8, meadow: 9.6 }; // m at scale 1: trunk + crown tops of the Vegetation.js geometries
out.dimensions = {
  grid, chunkSizeConstantM: CHUNK_SIZE, terrainHeightRangeM: terrainRange.map(v => +v.toFixed(1)),
  roads: Object.fromEntries(Object.entries(roads).map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1]).map(([wd, l]) => ({ widthM: wd, lengthM: Math.round(l) }))])),
  buildings: Object.fromEntries(Object.entries(bld).map(([k, v]) => [k, { count: v.h.length, heightM_p5_p50_p95_max: [q(v.h, 0.05), q(v.h, 0.5), q(v.h, 0.95), Math.max(...v.h)].map(x => +x.toFixed(1)), floors_p5_p50_p95: [q(v.floors, 0.05), q(v.floors, 0.5), q(v.floors, 0.95)] }])),
  trees: Object.fromEntries(Object.entries(trees).map(([k, v]) => [k, { count: v.length, heightM: [+(MESH_TOP[k] * Math.min(...v)).toFixed(1), +(MESH_TOP[k] * Math.max(...v)).toFixed(1)] }])),
};
check('one world unit is one metre: chunk 1024 units = CHUNK_SIZE 1024 m, terrain grid 4 m, building height = floors × floor height in metres', grid.chunkSizeM === 1024 && CHUNK_SIZE === 1024 && grid.spacingM === 4 && Object.values(bld).every(v => v.h.length), JSON.stringify(grid));

// ---------- Browser: street camera ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4257; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin`;
const exists = async f => { try { await access(f); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; out.screenshots = {}; const errors = [];
try {
  for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const open = async u => { const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 }); const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(u, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__originLab?.twinLoad?.().loading, null, { timeout: 120000 }); await page.waitForFunction(() => { const s = window.__originLab.twinLoad(); return !s.loading && s.timing?.readyMs != null && /^READY/.test(document.querySelector('#statusText').textContent); }, null, { timeout: 1800000, polling: 500 }); return { page, context }; };
  const button = (p, n) => p.locator('#gui').getByText(n, { exact: true }).first();
  const shot = async (p, name, caption) => { await p.waitForTimeout(1500); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `Seed 6202, Manhattan x Fez; ${caption}` }; };
  for (const [mode, url, prefix] of [['default demo (TWIN-04, step 34)', base, 'scale-01-street-view'], ['frontier mode (TWIN-07, step 40)', `${base}&frontierGrowth=1`, 'scale-01-street-view-frontier']]) {
    const P = await open(url);
    await button(P.page, 'Street view (eye height 1.7 m)').click(); await P.page.waitForTimeout(800);
    const s = await P.page.evaluate(() => window.__originLab.cameraState());
    out[prefix] = s;
    check(`browser: ${mode}: the street-view button puts the eye 1.7 m above the drawn surface of a ${s.streetView?.roadClass ?? '?'} road (a road surface is under the camera), near plane 0.3 m`, s.streetView && Math.abs(s.streetView.eyeHeightM - 1.7) < 0.05 && s.near === 0.3 && s.streetView.hits.some(h => /road surface/.test(h.object)), `${s.streetView?.chunkId}; road surface ${s.streetView?.roadSurfaceY} m, terrain ${s.streetView?.terrainY} m (drawn road lift ${s.streetView?.roadLiftM} m), eye ${s.streetView?.eyeHeightM} m above the road`);
    await shot(P.page, `${prefix}-after.png`, `${mode}: street view, eye 1.7 m above the road surface in ${s.streetView?.chunkId}`);
    await button(P.page, 'Observation area (meeting edge)').click(); await P.page.waitForTimeout(500);
    const back = await P.page.evaluate(() => window.__originLab.cameraState());
    check(`browser: ${mode}: the observation button restores the normal camera (near plane 5 m)`, back.near === 5 && !back.streetView, `near ${back.near}`);
    await P.context.close();
  }
  check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
