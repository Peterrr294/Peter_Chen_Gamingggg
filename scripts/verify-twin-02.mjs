// A City of Cities — TWIN-02 terrain look and vegetation in the Manhattan x Fez showcase: verification.
// Usage: node --max-old-space-size=8192 scripts/verify-twin-02.mjs [--node-only|--browser-only]   (do not edit sources while it runs)
// Same saved world as TWIN-01 (seed 6202, stage after = step 34). Before = &look=classes&vegetation=0 (TWIN-01 rendering).
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const THREE = await import('three');
const { WorldContext } = await mod('experiments/city-of-cities/WorldContext.js');
const { vegetationOf, VEGETATION_RULES } = await mod('experiments/city-of-cities/Vegetation.js');
const { applyLandscape, LOOK } = await mod('experiments/city-of-cities/TerrainLook.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const saved = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/showcase/twin-01-manhattan-fez-6202.json'), 'utf8'));
const out = { task: 'TWIN-02 terrain look and vegetation', testedAt: new Date().toISOString(), node: process.version, rules: { vegetation: VEGETATION_RULES, look: LOOK }, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const OBSERVE = [-3, -1, -2, 1]; const CLOSE = [-2, 0, -2, 0]; // close-up: Fez c_-2_0 (slope and river bend) at the meeting edge

let total;
// ---------- Node: every chunk of the showcase ----------
if (!process.argv.includes('--browser-only')) {
const w = WorldContext.restore(saved); const V = new Map(); const L = new Map();
const inPoly = (x, z, poly) => { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > z) !== (poly[j].z > z) && x < ((poly[j].x - poly[i].x) * (z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) inside = !inside; return inside; };
const segDist = (x, z, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l = dx * dx + dz * dz || 1e-9; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
let overlaps = { water: 0, road: 0, building: 0 }; let nondeterministic = 0; let vegMs = 0;
for (const c of [...w.chunks.values()].sort((a, b) => a.growthStep - b.growthStep)) {
  const { layers } = w.generateChunk(c.chunkId); L.set(c.chunkId, layers);
  const t = performance.now(); const v = vegetationOf(saved.worldSeed, layers); vegMs += performance.now() - t; V.set(c.chunkId, v);
  if (JSON.stringify(vegetationOf(saved.worldSeed, layers)) !== JSON.stringify(v)) nondeterministic += 1;
  const f = layers.terrain.fields; const g = f.grid; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2;
  for (const tr of v.items) { if (f.waterMask[Math.round((tr.z - z0) / g.spacing) * g.columns + Math.round((tr.x - x0) / g.spacing)]) overlaps.water += 1;
    if (layers.city.network.edges.some(e => e.kind !== 'canal' && e.points.some((p, k) => k > 0 && segDist(tr.x, tr.z, e.points[k - 1], p) < (e.width ?? 6) / 2))) overlaps.road += 1;
    if ((layers.city.buildings.buildings ?? []).some(b => inPoly(tr.x, tr.z, b.footprint.polygon))) overlaps.building += 1; }
}
const sigOk = saved.chunks.every(c => JSON.stringify(w.chunks.get(c.chunkId).outputs.signatures) === JSON.stringify(c.expectedSignatures));
total = [...V.values()].reduce((s, v) => s + v.items.length, 0); const byKind = {}; for (const v of V.values()) for (const [k, n] of Object.entries(v.counts)) byKind[k] = (byKind[k] ?? 0) + n;
out.vegetation = { instances: total, byKind, capped: [...V.values()].reduce((s, v) => s + v.capped, 0), buildMs: Math.round(vegMs), perChunk: Object.fromEntries([...V].map(([id, v]) => [id, v.items.length])) };
check('vegetation is render only: the terrain, water, road, block, parcel, building and ramp signatures of every chunk equal the saved showcase', sigOk, `${w.chunks.size} chunks`);
check('no tree on water, on a road (within half its width) or inside a building footprint; same positions on a second run', overlaps.water + overlaps.road + overlaps.building === 0 && nondeterministic === 0, `${total} instances (${Object.entries(byKind).map(([k, n]) => `${k} ${n}`).join(', ')}), capped ${out.vegetation.capped}; overlaps water ${overlaps.water}, road ${overlaps.road}, building ${overlaps.building}; built in ${out.vegetation.buildMs} ms`);
// Continuity across chunk edges: riparian trees on both sides of a shared edge where water crosses it; woodland on both sides of a sloping edge.
const near = (id, side, kind, d = 60) => { const g = L.get(id).terrain.fields.grid; const h = g.size / 2; const dist = t => (side === 'minX' ? t.x - (g.originX - h) : side === 'maxX' ? g.originX + h - t.x : side === 'minZ' ? t.z - (g.originZ - h) : g.originZ + h - t.z); return V.get(id).items.filter(t => t.kind === kind && dist(t) < d).length; };
const cont = { riparian: [], woodland: [] };
for (const a of w.chunks.values()) for (const [dx, dy, sa, sb] of [[1, 0, 'maxX', 'minX'], [0, 1, 'maxZ', 'minZ']]) { const b = w.chunkAt(a.worldCoordinate.gx + dx, a.worldCoordinate.gy + dy); if (!b) continue;
  const wet = [...a.outputs.profiles[sa].w].filter(x => x === '1').length;
  for (const kind of ['riparian', 'woodland']) { const na = near(a.chunkId, sa, kind); const nb = near(b.chunkId, sb, kind); if (na && nb && (kind === 'woodland' || wet)) cont[kind].push(`${a.chunkId}|${b.chunkId} ${na}/${nb}`); } }
out.continuity = cont;
check('a river bank and a slope continue across chunk edges (riparian trees on both sides of an edge crossed by water; woodland on both sides of a sloping edge)', cont.riparian.length > 0 && cont.woodland.length > 0, `riparian edges: ${cont.riparian.slice(0, 4).join(', ')}${cont.riparian.length > 4 ? ` (+${cont.riparian.length - 4})` : ''}; woodland edges: ${cont.woodland.slice(0, 4).join(', ')}${cont.woodland.length > 4 ? ` (+${cont.woodland.length - 4})` : ''}`);
// Terrain colours on shared edges: the same world point gets the same colour from both chunks (up to the one-sided slope / hillshade at the edge).
{ const colorsOf = id => { const f = L.get(id).terrain.fields; const g = new THREE.PlaneGeometry(1, 1, f.grid.segments, f.grid.segments); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); applyLandscape(g, f); return { c: g.attributes.color.array, f }; };
  let worst = 0; let mean = 0; let n = 0; const cache = new Map(); const get = id => { if (!cache.has(id)) cache.set(id, colorsOf(id)); return cache.get(id); };
  for (const a of w.chunks.values()) { const b = w.chunkAt(a.worldCoordinate.gx + 1, a.worldCoordinate.gy); if (!b) continue; const A = get(a.chunkId); const B = get(b.chunkId); const cols = A.f.grid.columns;
    for (let r = 0; r < cols; r += 1) { const ia = r * cols + (cols - 1); const ib = r * cols; const d = Math.max(...[0, 1, 2].map(k => Math.abs(A.c[ia * 3 + k] - B.c[ib * 3 + k]))); worst = Math.max(worst, d); mean += d; n += 1; } }
  out.edgeColour = { edges: n ? Math.round(n / 257) : 0, meanDiff: +(mean / (n || 1)).toFixed(4), maxDiff: +worst.toFixed(4) };
  check('landscape colours continue across chunk edges (same world point, colour from each side)', out.edgeColour.meanDiff < 0.02, `${out.edgeColour.edges} east-west edges, mean colour difference ${out.edgeColour.meanDiff}, max ${out.edgeColour.maxDiff} (0-1 per channel; the max comes from one-sided slope at the edge)`); }

} else {
  const previous = JSON.parse(await readFile(path.join(root, 'experiments/city-of-cities/evidence/twin-02-terrain-vegetation.json'), 'utf8'));
  if (JSON.stringify(previous.rules) !== JSON.stringify(out.rules) || Object.keys(previous.vegetation?.perChunk ?? {}).length !== saved.chunks.length) throw new Error('Saved Node evidence configuration differs. Run the full verifier.');
  out.nodeEvidenceReusedFrom = previous.nodeEvidenceReusedFrom ?? previous.testedAt;
  out.checks = previous.checks.filter(c => !c.name.startsWith('browser:') && c.name !== 'no browser errors');
  out.vegetation = previous.vegetation;
  out.continuity = previous.continuity;
  out.edgeColour = previous.edgeColour;
  total = out.vegetation.instances;
}
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/twin-02-terrain-vegetation.json'), `${JSON.stringify(out, null, 2)}\n`);

// ---------- Browser ----------
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4249; const base = `http://${host}:${port}/experiments/city-of-cities/index.html?world=twin&stage=after`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {}; const errors = [];
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const open = async url => { const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, deviceScaleFactor: 2 }); const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); const t = Date.now(); await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__originLab?.twinState?.() && /^READY|^STALLED|ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 }); await page.locator('#worldCanvas').scrollIntoViewIfNeeded(); return { page, context, loadS: Math.round((Date.now() - t) / 100) / 10 }; };
    const button = (p, n) => p.locator('#gui').getByText(n, { exact: true }).first();
    const frame = async (p, name, caption, region) => { if (region === 'overview') await button(p, 'Overview (both cities)').click(); else await p.evaluate(r => window.__originLab.fitRegion(...r), region); await p.waitForTimeout(1000); const box = await p.locator('#worldCanvas').boundingBox(); const f = path.join(shots, name); await p.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `Seed 6202, Manhattan x Fez showcase, after contact (step 34), 36 regions; ${caption}` }; };
    const sigs = p => p.evaluate(() => window.__originLab.chunks().map(c => [c.chunkId, c.outputs?.signatures]).sort((a, b) => a[0].localeCompare(b[0])));
    const strip = l => JSON.stringify(l.map(([id, s]) => [id, { ...s, network: null }]));
    const nodeSigs = saved.chunks.map(c => [c.chunkId, c.expectedSignatures]).sort((a, b) => a[0].localeCompare(b[0]));
    // Before (TWIN-01 rendering).
    const A = await open(`${base}&look=classes&vegetation=0`); out.browser = { beforeLoadS: A.loadS };
    for (const [n, c, r] of [['twin-02-overview-before.png', 'BEFORE: analysis colours, no vegetation', 'overview'], ['twin-02-observe-before.png', 'BEFORE: observation area', OBSERVE], ['twin-02-closeup-before.png', 'BEFORE: close-up of Fez c_-2_0 (slope and river bend at the meeting edge)', CLOSE]]) await frame(A.page, n, c, r);
    out.browser.renderMsBefore = await A.page.evaluate(() => window.__originLab.renderMs(30)); const sA = await sigs(A.page); await A.context.close();
    // After.
    const B = await open(base); out.browser.afterLoadS = B.loadS;
    for (const [n, c, r] of [['twin-02-overview-after.png', 'AFTER: landscape colours and vegetation', 'overview'], ['twin-02-observe-after.png', 'AFTER: observation area', OBSERVE], ['twin-02-closeup-after.png', 'AFTER: close-up of Fez c_-2_0: riparian trees on the river bend, woodland on the gentle slope, bare steep ground', CLOSE]]) await frame(B.page, n, c, r);
    const vs = await B.page.evaluate(() => window.__originLab.vegetationStats()); out.browser.vegetation = vs;
    out.browser.renderMsVegetationOn = await B.page.evaluate(() => window.__originLab.renderMs(30));
    await button(B.page, 'Vegetation').click(); await B.page.waitForTimeout(300); const vsOff = await B.page.evaluate(() => window.__originLab.vegetationStats());
    out.browser.renderMsVegetationOff = await B.page.evaluate(() => window.__originLab.renderMs(30));
    await frame(B.page, 'twin-02-closeup-vegetation-off.png', 'AFTER, Vegetation switched off by a real click (same camera as the close-up)', CLOSE);
    await button(B.page, 'Vegetation').click(); await B.page.waitForTimeout(300);
    const sB = await sigs(B.page);
    check('browser: the same snapshot and camera before and after; geometry signatures unchanged (render-only change; network signature: known axisDeg rounding)', strip(sA) === strip(nodeSigs) && strip(sB) === strip(nodeSigs), `${sB.length} regions; load before ${A.loadS} s, after ${B.loadS} s`);
    check('browser: vegetation instances match Node and the Vegetation switch (real click) hides them', vs.instances === total && vs.visible && !vsOff.visible, `${vs.instances} instances (${Object.entries(vs.byKind).map(([k, n]) => `${k} ${n}`).join(', ')}), built in ${vs.buildMs} ms; render ${out.browser.renderMsBefore} ms/frame before, ${out.browser.renderMsVegetationOn} ms with vegetation, ${out.browser.renderMsVegetationOff} ms with it off`);
    // One Grow in the showcase (vegetation and landscape colours of the new region included in its render time).
    await button(B.page, 'Grow one step').click(); await B.page.waitForFunction(() => /^READY.*GROWTH STEP 35$|^STALLED|^ERROR/.test(document.querySelector('#statusText').textContent), null, { timeout: 1800000 });
    out.browser.grow = await B.page.evaluate(() => ({ timing: window.__originLab.growthTiming().at(-1) ?? null, vegetation: window.__originLab.vegetationStats(), status: document.querySelector('#statusText').textContent }));
    check('browser: one Grow in the showcase still works with landscape colours and vegetation (timing recorded)', /GROWTH STEP 35/.test(out.browser.grow.status) && out.browser.grow.vegetation.chunks === 37, `${out.browser.grow.status}; ${JSON.stringify(out.browser.grow.timing)}`);
    await B.context.close();
    // Reload: same positions.
    const C = await open(base); const vs2 = await C.page.evaluate(() => window.__originLab.vegetationStats()); const sC = await sigs(C.page);
    check('browser: reloading the same snapshot gives the same vegetation (instance count and position hash) and the same geometry', vs2.instances === vs.instances && vs2.hash === vs.hash && strip(sC) === strip(sB), `hash ${vs.hash} / ${vs2.hash}; reload ${C.loadS} s`);
    await C.context.close();
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await mkdir(path.join(root, 'experiments/city-of-cities/evidence'), { recursive: true });
await writeFile(path.join(root, 'experiments/city-of-cities/evidence/twin-02-terrain-vegetation.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
