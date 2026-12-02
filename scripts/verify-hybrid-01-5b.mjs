// A City of Cities — HYBRID-01.5b Filled Region Boundary Refinement: verification.
// Node: the continuous water field, the filled regions and their consistency with the procedural constraints; measured
// boundary artifacts before (HYBRID-01.5 fill) and after. Browser: same-camera captures (?fill=cell = before) and the
// interactive functions. Usage: node --max-old-space-size=8192 scripts/verify-hybrid-01-5b.mjs
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-01-5b.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'HYBRID-01.5b Filled Region Boundary Refinement', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, studyContext, studyWindow, STUDY, BASELINE } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const { regionGeometry, waterContour, waterFieldOf } = await mod('experiments/hybrid-core/areaBoundary.js');
const { joinSegments, properCrossings, turnCount } = await mod('experiments/hybrid-core/continuousGeometry.js');
// HYBRID-CORE-01: the water field is environment.js waterField (no copy).
const createWaterField = seed => { const F = waterFieldOf(seed); return { phi: F.phi, core: (x, z) => ({ h: F.sample(x, z).elevation }), kind: (x, z) => F.sample(x, z).source }; };
const win = studyWindow(); const ctx = studyContext(); const f = ctx.terrain.fields; const g = f.grid; const n = g.columns; const gx0 = g.originX - g.size / 2; const gz0 = g.originZ - g.size / 2;
const W = createWaterField(STUDY.worldSeed);
const key = p => `${Math.round(p.x * 1000)}:${Math.round(p.z * 1000)}`;
const inWin = p => p.x >= win.minX && p.x <= win.maxX && p.z >= win.minZ && p.z <= win.maxZ;
const SIG_01_5 = { network: '65415AB7', blocks: '5DDA972C', parcels: '2818BD0D', buildings: '40B76969' }; // HYBRID-01.5 refined baseline (Node)

// 1. Field fidelity.
let maskMis = 0; let hMis = 0; const kinds = {};
for (let i = 0; i < n * n; i += 1) { const x = gx0 + (i % n) * g.spacing; const z = gz0 + Math.floor(i / n) * g.spacing; const wet = W.phi(x, z) < 0; if (wet !== (f.waterMask[i] === 1)) maskMis += 1; if (Math.abs(W.core(x, z).h - f.height[i]) > 1e-3) hMis += 1; if (wet) { const k = W.kind(x, z); kinds[k] = (kinds[k] ?? 0) + 1; } }
check('1 · the continuous water field reproduces the generator rule: same wet/dry class and the same height at every 4 m sample of the cell', maskMis === 0 && hMis === 0, `66049 samples; class mismatches ${maskMis}, height mismatches ${hMis}; water sources ${J(kinds)}`);

const R = regionGeometry(f, win, STUDY.worldSeed); out.regionsMs = R.ms;
// Inside-or-on test against the union of fill polygons (spatial index on bounding boxes).
const unionTest = polys => { const idx = new Map(); const C = 16; polys.forEach((p, i) => { const xs = p.map(q => q.x); const zs = p.map(q => q.z); for (let x = Math.floor(Math.min(...xs) / C); x <= Math.floor(Math.max(...xs) / C); x += 1) for (let z = Math.floor(Math.min(...zs) / C); z <= Math.floor(Math.max(...zs) / C); z += 1) { const k = `${x},${z}`; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(i); } });
  const onSeg = (p, a, b) => { const cr = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x); return Math.abs(cr) < 1e-6 && p.x >= Math.min(a.x, b.x) - 1e-6 && p.x <= Math.max(a.x, b.x) + 1e-6 && p.z >= Math.min(a.z, b.z) - 1e-6 && p.z <= Math.max(a.z, b.z) + 1e-6; };
  const inPoly = (p, poly) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) { if (onSeg(p, poly[j], poly[i])) return true; if ((poly[i].z > p.z) !== (poly[j].z > p.z) && p.x < ((poly[j].x - poly[i].x) * (p.z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) ins = !ins; } return ins; };
  return p => (idx.get(`${Math.floor(p.x / C)},${Math.floor(p.z / C)}`) ?? []).some(i => inPoly(p, polys[i])); };
const water = R.water; const steep = R.steep;
// 2. Fill contains exactly the wet samples: 4 m samples that are polygon corners vs wet samples inside the lattice extent.
const inWater = unionTest(water.polys);
let wetIn = 0; let wetMissing = 0; let dryIncluded = 0; const lat = { minX: win.minX - 32, maxX: win.maxX + 32, minZ: win.minZ - 32, maxZ: win.maxZ + 32 };
for (let i = 0; i < n * n; i += 1) { const p = { x: gx0 + (i % n) * g.spacing, z: gz0 + Math.floor(i / n) * g.spacing }; if (p.x < lat.minX + 4 || p.x > lat.maxX - 4 || p.z < lat.minZ + 4 || p.z > lat.maxZ - 4) continue; const c = inWater(p); if (f.waterMask[i]) { wetIn += 1; if (!c) wetMissing += 1; } else if (c) dryIncluded += 1; }
check('2 · filled water matches the water constraint: every wet 4 m sample is inside or on the filled polygons, no dry sample is (point-in-polygon on the union)', wetMissing === 0 && dryIncluded === 0, `wet samples ${wetIn}; missing ${wetMissing}; dry included ${dryIncluded}`);
// 3. Crossings lie on the true boundary.
let maxPhi = 0; let crossings = 0; for (const [a, b] of water.segments) for (const p of [a, b]) { crossings += 1; maxPhi = Math.max(maxPhi, Math.abs(W.phi(p.x, p.z))); }
check('3 · every water boundary vertex lies on the continuous boundary (bisection on the field)', maxPhi < 0.01, `${crossings} vertex uses; max |phi| ${maxPhi.toExponential(2)} m-equivalent (bisection interval ${(R.waterStep / 2 ** 18).toExponential(1)} m)`);
// 4. Shoreline stroke = fill polygon edges.
const edgeSet = new Set(); for (const p of water.polys) p.forEach((q, i) => { const r = p[(i + 1) % p.length]; edgeSet.add(`${key(q)}|${key(r)}`); edgeSet.add(`${key(r)}|${key(q)}`); });
const strokeOff = water.segments.filter(([a, b]) => !edgeSet.has(`${key(a)}|${key(b)}`)).length;
check('4 · shoreline stroke aligns with the filled polygons: every boundary segment is an edge of a fill polygon', strokeOff === 0, `${water.segments.length} boundary segments, ${strokeOff} not on a fill edge`);
// 5. Topology: continuity, no self-intersection, same pieces as the mask contour.
const extOn = (p, step) => [p.x - (gx0 + Math.max(0, Math.floor((lat.minX - gx0) / step)) * step), p.z - (gz0 + Math.max(0, Math.floor((lat.minZ - gz0) / step)) * step)].some(d => Math.abs(d) < 1e-6) || [(gx0 + Math.ceil((lat.maxX - gx0) / step) * step) - p.x, (gz0 + Math.ceil((lat.maxZ - gz0) / step) * step) - p.z].some(d => Math.abs(d) < 1e-6);
const topo = (segs, step) => { const j = joinSegments(segs); const open = j.lines.filter(l => key(l[0]) !== key(l.at(-1))); return { lines: j.lines.length, closed: j.lines.length - open.length, openEndingInside: open.filter(l => !extOn(l[0], step) || !extOn(l.at(-1), step)).length, branchPoints: j.branchEnds, selfCrossings: properCrossings(segs), joined: j }; };
const before = waterContour(f, win); const tNew = topo(water.segments, R.waterStep); const tOld = topo(before.segments, g.spacing);
check('5 · water boundary topology: continuous lines (ending only at the computed extent) or closed rings, no branch, no self-crossing, same number of pieces as before', tNew.openEndingInside === 0 && tNew.branchPoints === 0 && tNew.selfCrossings === 0 && tNew.lines === tOld.lines && tNew.closed === tOld.closed, `after ${J({ lines: tNew.lines, closed: tNew.closed, branch: tNew.branchPoints, crossings: tNew.selfCrossings })}; before (HYBRID-01.5) ${J({ lines: tOld.lines, closed: tOld.closed })}`);
// 6. Steep regions: consistent with the slope samples, valid topology.
const inSteep = unionTest(steep.polys); let sMis = 0; let steepSamples = 0;
for (let i = 0; i < n * n; i += 1) { const p = { x: gx0 + (i % n) * g.spacing, z: gz0 + Math.floor(i / n) * g.spacing }; if (p.x < lat.minX + 4 || p.x > lat.maxX - 4 || p.z < lat.minZ + 4 || p.z > lat.maxZ - 4) continue; const s = f.slope[i] > R.steepDeg; if (s) steepSamples += 1; if (s !== inSteep(p)) sMis += 1; }
const tSteep = topo(steep.segments, g.spacing);
check('6 · steep-ground patches (slope > 10°, the main-road limit) match the slope samples and have valid boundaries', sMis === 0 && tSteep.branchPoints === 0 && tSteep.selfCrossings === 0 && tSteep.openEndingInside === 0, `steep samples ${steepSamples}, mismatches ${sMis}; ${tSteep.lines} boundary pieces (${tSteep.closed} closed rings)`);

// 7. Measured boundary artifacts (study window only).
const gradDist = p => { const e = 0.25; const v = W.phi(p.x, p.z); const gx = (W.phi(p.x + e, p.z) - W.phi(p.x - e, p.z)) / (2 * e); const gz = (W.phi(p.x, p.z + e) - W.phi(p.x, p.z - e)) / (2 * e); return Math.abs(v) / Math.max(1e-9, Math.hypot(gx, gz)); };
const measure = (lines, deviation) => {
  let length = 0; let axis = 0; let turns = 0; const devs = [];
  for (const l of lines) { const pts = l.filter(inWin); if (pts.length < 2) continue; turns += turnCount(pts, 45); for (let i = 1; i < pts.length; i += 1) { const a = pts[i - 1]; const b = pts[i]; const L = Math.hypot(b.x - a.x, b.z - a.z); length += L; const ang = (Math.abs(Math.atan2(b.z - a.z, b.x - a.x)) * 180) / Math.PI % 90; if (ang < 2 || ang > 88) axis += L; if (deviation) for (const t of [0.25, 0.5, 0.75]) devs.push(deviation({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })); } }
  devs.sort((x, y) => x - y);
  return { lengthM: Math.round(length), sharpTurnsPer100m: +((100 * turns) / Math.max(1, length)).toFixed(2), axisAlignedShare: +(axis / Math.max(1, length)).toFixed(3), ...(devs.length ? { meanDeviationM: +(devs.reduce((s, x) => s + x, 0) / devs.length).toFixed(2), p95DeviationM: +devs[Math.floor(devs.length * 0.95)].toFixed(2), maxDeviationM: +devs.at(-1).toFixed(2) } : {}) };
};
// Raster boundaries (what HYBRID-01 painted, and what HYBRID-01.5 still painted for steep ground): pixel edges between classes.
const rasterLines = cls => { const segs = []; const P = (c, r) => ({ x: gx0 + (c - 0.5) * g.spacing, z: gz0 + (r - 0.5) * g.spacing }); for (let r = 1; r < n - 1; r += 1) for (let c = 1; c < n - 1; c += 1) { const i = r * n + c; if (!cls(i)) continue; if (!cls(i - 1)) segs.push([P(c, r), P(c, r + 1)]); if (!cls(i + 1)) segs.push([P(c + 1, r), P(c + 1, r + 1)]); if (!cls(i - n)) segs.push([P(c, r), P(c + 1, r)]); if (!cls(i + n)) segs.push([P(c, r + 1), P(c + 1, r + 1)]); } return joinSegments(segs).lines; };
out.artifacts = {
  water: { raster_HYBRID01: measure(rasterLines(i => f.waterMask[i] === 1), gradDist), maskContour_HYBRID015: measure(tOld.joined.lines, gradDist), fieldContour_HYBRID015b: measure(tNew.joined.lines, gradDist) },
  steep: { raster_HYBRID015: measure(rasterLines(i => f.slope[i] > R.steepDeg)), slopeContour_HYBRID015b: measure(tSteep.joined.lines) },
};
const A = out.artifacts;
check('7 · measured artifacts drop: water boundary deviation from the true boundary and sharp turns, steep-patch sharp turns and axis-aligned stairs', A.water.fieldContour_HYBRID015b.maxDeviationM < 0.5 && A.water.fieldContour_HYBRID015b.meanDeviationM < A.water.maskContour_HYBRID015.meanDeviationM && A.water.fieldContour_HYBRID015b.sharpTurnsPer100m < A.water.maskContour_HYBRID015.sharpTurnsPer100m && A.steep.slopeContour_HYBRID015b.sharpTurnsPer100m < A.steep.raster_HYBRID015.sharpTurnsPer100m, J(A));

// 8. City geometry vs the exact water: unchanged generator, no road or building in the continuous water.
const EDITED = BASELINE.controlPoints.map((p, k) => (k === 1 ? { x: 1980, z: 960 } : p));
const base = generateHybrid({ ...BASELINE }); const ed = generateHybrid({ controlPoints: EDITED, preset: 'grid' });
const base0 = generateHybrid({ ...BASELINE, exactWater: false }); const ed0 = generateHybrid({ controlPoints: EDITED, preset: 'grid', exactWater: false });
const exactCheck = r => { let roadWet = 0; let roadSamples = 0; let bWet = 0; let bridgeEndsWet = 0; let bridgeMidDry = 0;
  for (const e of r.render.edges) { if (e.kind === 'canal') continue; if (e.kind === 'bridgeCandidate') { for (const p of [e.points[0], e.points.at(-1)]) if (W.phi(p.x, p.z) < 0) bridgeEndsWet += 1; const m = { x: (e.points[0].x + e.points.at(-1).x) / 2, z: (e.points[0].z + e.points.at(-1).z) / 2 }; if (W.phi(m.x, m.z) >= 0) bridgeMidDry += 1; continue; } for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let s = 0; s <= st; s += 1) { roadSamples += 1; if (W.phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) roadWet += 1; } } }
  for (const b of r.render.buildings) { const pts = b.polygon; const c = pts.reduce((s, p) => ({ x: s.x + p.x / pts.length, z: s.z + p.z / pts.length }), { x: 0, z: 0 }); if ([...pts, c].some(p => W.phi(p.x, p.z) < 0)) bWet += 1; }
  return { roadSamples, roadSamplesInWater: roadWet, buildingsTouchingWater: bWet, bridgeEndsInWater: bridgeEndsWet, bridgeMidpointsOnLand: bridgeMidDry }; };
out.exact = { withoutExclusion_HYBRID015: { baseline: exactCheck(base0), edited: exactCheck(ed0) }, withExclusion: { baseline: exactCheck(base), edited: exactCheck(ed) }, exclusionLog: { baseline: base.validity.geometry.exactWater, edited: ed.validity.geometry.exactWater } };
const X = out.exact.withExclusion;
check('8 · water exclusion uses the same boundary as the fill: with the exact-water exclusion no land road (1 m samples) and no building footprint touches the true water; bridges still end on land over water (the HYBRID-01.5 signature pin was removed in HYBRID-CORE-01, whose corner rules intentionally change the refined geometry)', [X.baseline, X.edited].every(x => x.roadSamplesInWater === 0 && x.buildingsTouchingWater === 0 && x.bridgeEndsInWater === 0 && x.bridgeMidpointsOnLand === 0), `without exclusion ${J(out.exact.withoutExclusion_HYBRID015)}; with ${J(X)}; ${J(out.exact.exclusionLog)}`);
const vOk = (r, r0) => r.validity.landNetwork.components <= r0.validity.landNetwork.components && r.validity.landNetwork.mainRoadInOneComponent && r.validity.waterNetwork.components === r0.validity.waterNetwork.components && r.validity.landWaterSharedNodes === 0 && J(r.validity.bridges) === J(r0.validity.bridges) && r.validity.invalidConnections.length === 0 && r.metrics.zeroAreaParcels === 0 && r.validity.geometry.selfIntersectingParcels === 0 && r.validity.buildingsInWater === 0;
const again = generateHybrid({ ...BASELINE });
check('12 · topology and validity with the exclusion: land components not increased, main road connected, water network, bridges and parcels valid; deterministic', vOk(base, base0) && vOk(ed, ed0) && J(again.signatures) === J(base.signatures) && J(again.render) === J(base.render), `land components ${base0.validity.landNetwork.components} → ${base.validity.landNetwork.components}, ${ed0.validity.landNetwork.components} → ${ed.validity.landNetwork.components}; bridges ${J(base.validity.bridges)}; buildings ${base0.metrics.buildings} → ${base.metrics.buildings}; parcels ${base0.metrics.parcels} → ${base.metrics.parcels}; signatures ${J(base.signatures)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4264; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.browser = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const close = { bank: { label: 'north riverbank', minX: 1792, maxX: 1972, minZ: 880, maxZ: 1000 }, bend: { label: 'river bend at the main-road bridge (the only junction-like place: the window holds one river, no branch)', minX: 1990, maxX: 2170, minZ: 940, maxZ: 1060 }, steep: { label: 'southeast steep-ground patches', minX: 2140, maxX: 2288, minZ: 1080, maxZ: 1264 } };
  const run = async (tag, query) => {
    const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
    page.on('pageerror', e => errors.push(`${tag}: ${e.message}`)); page.on('console', m => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
    const t0 = Date.now(); await page.goto(url + query); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 }); const firstMs = Date.now() - t0;
    const shot = async (name, caption, clip) => { const p = path.join(shots, name); await page.screenshot({ path: p, ...(clip ? { clip } : {}) }); out.screenshots[name] = { path: path.relative(root, p).replaceAll('\\', '/'), caption: `HYBRID-01.5b, world seed ${STUDY.worldSeed}, cell (${STUDY.cell.gx}, ${STUDY.cell.gy}), baseline points, Grid-Oriented, same camera and zoom; ${caption}` }; };
    await shot(`hybrid-01-5b-full-${tag}.png`, `full 512 m city, ${tag === 'before' ? 'HYBRID-01.5 fill (?fill=cell)' : 'continuous-field fill'}`);
    for (const [k, c] of Object.entries(close)) { const a = await page.evaluate(p => window.__hybrid.screen(p), { x: c.minX, z: c.minZ }); const b = await page.evaluate(p => window.__hybrid.screen(p), { x: c.maxX, z: c.maxZ }); await shot(`hybrid-01-5b-${k}-${tag}.png`, `close-up (crop of the same camera): ${c.label}, x ${c.minX}–${c.maxX}, z ${c.minZ}–${c.maxZ}`, { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y }); }
    return { page, firstMs };
  };
  const B = await run('before', '?fill=cell');
  out.browser.before = { firstResultMs: B.firstMs, fill: await B.page.evaluate(() => window.__hybrid.fill), waterLayerMs: await B.page.evaluate(() => window.__hybrid.waterLayerMs) };
  const N = await run('after', '');
  for (const id of ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid', 'lyCity']) await N.page.click(`#${id}`);
  await N.page.screenshot({ path: path.join(shots, 'hybrid-01-5b-fill-after.png') }); out.screenshots['hybrid-01-5b-fill-after.png'] = { path: 'docs/assets/screenshots/procedural-mini-world/hybrid-01-5b-fill-after.png', caption: 'HYBRID-01.5b, seed 6202, cell (2, 1), same camera; filled regions only (all network and city layers hidden): water and steep ground' };
  for (const id of ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid', 'lyCity']) await N.page.click(`#${id}`);
  // Interaction: drag point 2, Apply, Undo, Reset, Save state.
  const page = N.page; const s0 = await page.evaluate(() => window.__hybrid.applied);
  const a = await page.evaluate(p => window.__hybrid.screen(p), BASELINE.controlPoints[1]); const b = await page.evaluate(p => window.__hybrid.screen(p), { x: 1980, z: 960 });
  await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= 24; i += 1) await page.mouse.move(a.x + ((b.x - a.x) * i) / 24, a.y + ((b.y - a.y) * i) / 24); await page.mouse.up(); await page.waitForTimeout(120);
  const pts = await page.evaluate(() => window.__hybrid.points); const tA = Date.now(); await page.click('#apply'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), pts, { timeout: 300000, polling: 50 }); const applyMs = Date.now() - tA; const s1 = await page.evaluate(() => window.__hybrid.applied);
  await page.click('#undo'); await page.waitForTimeout(150); const s2 = await page.evaluate(() => window.__hybrid.applied);
  await page.click('#undo'); await page.waitForTimeout(150);
  await page.click('#reset'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), BASELINE.controlPoints, { timeout: 300000, polling: 50 }); await page.waitForTimeout(100); const s3 = await page.evaluate(() => window.__hybrid.applied);
  const saved = await page.evaluate(() => window.__hybrid.savedState()); const timing = await page.evaluate(() => window.__hybrid.timing);
  out.browser.after = { firstResultMs: N.firstMs, fill: await page.evaluate(() => window.__hybrid.fill), regionsMsInWorker: await page.evaluate(() => window.__hybrid.regionsMs), waterLayerMs: await page.evaluate(() => window.__hybrid.waterLayerMs), applyMs, timing };
  check('9 · interaction preserved: drag + Apply (equal to Node), Undo, Reset (exact), Save state; same seed and controls give the same output', J(s1.signatures.buildings) === J(ed.signatures.buildings) && J(s2.signatures) === J(s0.signatures) && J(s3.signatures) === J(s0.signatures) && s0.signatures.buildings === base.signatures.buildings && saved?.worldSeed === STUDY.worldSeed, `Apply ${applyMs} ms; reset ${J(s3.signatures)}`);
  const bb = out.browser.before; const aa = out.browser.after;
  check('10 · performance preserved: first result and drag frames as before; region geometry built once in the worker', aa.firstResultMs <= bb.firstResultMs * 1.25 + 400 && aa.timing.maxDragFrameMs < 50, `first ${bb.firstResultMs} → ${aa.firstResultMs} ms; regions ${aa.regionsMsInWorker} ms in the worker at init; water layer draw ${bb.waterLayerMs} → ${aa.waterLayerMs} ms (once per resize); Apply ${aa.applyMs} ms; drag frames max ${aa.timing.maxDragFrameMs} ms`);
  check('11 · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
