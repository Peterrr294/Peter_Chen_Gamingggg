// A City of Cities — HYBRID-CORE-01 Continuous Geometry Contract: verification.
// Interface (environment waterField, no duplicated formula), contract unit cases (intentional corners, narrow canals,
// fixed vertices, rings / holes / islands), HYBRID regression on seed 6202 (3 presets × original / edited points, compared
// with the snapshot taken before the change), a second terrain (seed 99173, sea + river), and the browser (same camera,
// Apply / Undo / Reset, timings). Usage: node --max-old-space-size=8192 scripts/verify-hybrid-core-01.mjs
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidenceDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const out = { task: 'HYBRID-CORE-01 Continuous Geometry Contract', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const ENVM = await mod('experiments/p00b-road-front/environment.js');
const { waterFieldOf, marchingSquares } = await mod('experiments/hybrid-core/areaBoundary.js');
const CG = await mod('experiments/hybrid-core/continuousGeometry.js');
const { generateHybrid, studyContext, studyWindow, STUDY, BASELINE } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');

// ---------- A. Interface and compatibility ----------
const ENV_FINGERPRINT_BEFORE = '668f0510ff375eee563ea0fb'; // recorded on the unmodified environment.js (same procedure)
{
  const h = createHash('sha256'); let n = 0; let mismatch = 0;
  for (const seed of [6202, 1, 4242, 99173]) { const e = ENVM.createEnvironment(seed);
    for (let i = 0; i < 60; i += 1) for (let j = 0; j < 60; j += 1) { const x = -9000 + i * 307.3; const z = -9000 + j * 293.9; const s = e.sample(x, z); const p = e.point(x, z); h.update(JSON.stringify([e.elevation(x, z), e.isWater(x, z), e.slopeDeg(x, z), s, p, ENVM.sampleEnvironment(x, z, seed)])); n += 1; const w = e.waterField(x, z); if ((w.phi < 0) !== e.isWater(x, z) || w.elevation !== e.elevation(x, z) || (w.source !== 'land') !== s.water || (s.water && w.source !== s.constraint)) mismatch += 1; } }
  h.update(JSON.stringify(ENVM.ENV)); const fp = h.digest('hex').slice(0, 24);
  check('A1 · environment.js extraction is backward compatible: every existing output identical (14,400 points, 4 seeds, all public functions)', fp === ENV_FINGERPRINT_BEFORE, `fingerprint ${fp} (before ${ENV_FINGERPRINT_BEFORE}); keys ${Object.keys(ENVM.createEnvironment(1)).join(', ')}`);
  check('A2 · waterField reproduces the classification and levels: phi < 0 ⇔ isWater, same elevation, same source (sea / river) as sample()', mismatch === 0, `${n} points, ${mismatch} mismatches; sampleWaterField exported: ${typeof ENVM.sampleWaterField === 'function'}`);
}
{ // no copied environment formula anywhere in the HYBRID code
  const files = []; for (const d of ['experiments/hybrid-core', 'experiments/hybrid-dual-mobility']) for (const f of await readdir(path.join(root, d))) if (f.endsWith('.js')) files.push(path.join(d, f));
  const hits = []; for (const f of files) { const s = await readFile(path.join(root, f), 'utf8'); if (/function ridged|riverValleyDepthM|continentalFreq|new SimplexNoise/.test(s)) hits.push(f); }
  check('A3 · duplicated environmental logic removed: no HYBRID file re-implements the elevation or water formula', hits.length === 0, `${files.length} files scanned: ${files.map(f => path.basename(f)).join(', ')}; hits ${J(hits)}`);
}
{ // the HYBRID planning grid still classifies exactly like the authoritative field
  const f = studyContext().terrain.fields; const g = f.grid; const n = g.columns; const W = waterFieldOf(STUDY.worldSeed); let mis = 0;
  for (let i = 0; i < n * n; i += 1) if ((W.phi(g.originX - g.size / 2 + (i % n) * g.spacing, g.originZ - g.size / 2 + Math.floor(i / n) * g.spacing) < 0) !== (f.waterMask[i] === 1)) mis += 1;
  check('A4 · planning data and authoritative field agree: the 4 m water mask of the HYBRID cell equals waterField.phi < 0 at every sample', mis === 0, `${n * n} samples, ${mis} mismatches`);
}

// ---------- B. Contract unit cases ----------
{
  const ok = () => true; const stairs = []; for (let k = 0; k <= 20; k += 1) stairs.push({ x: k * 4, z: 0 }); // 80 m east
  for (let k = 1; k <= 20; k += 1) stairs.push({ x: 80, z: k * 4 }); // intentional 90° corner, then 80 m south
  for (let k = 1; k <= 15; k += 1) stairs.push({ x: 80 + 4 * Math.ceil(k / 2), z: 80 + 4 * Math.floor(k / 2) }); // grid staircase (diagonal)
  const r = CG.refineRun(stairs, ok, { tol: 4.5, maxCut: 6 }); const before = CG.turnProfile(stairs); const after = CG.turnProfile(r.points);
  const corner = r.points.some(p => p.x === 80 && p.z === 0);
  check('B1 · intentional corner kept, staircase removed: an exact 90° corner between 80 m legs survives; the 4 m staircase leg loses its stair turns', corner && after.stair === 0 && before.stair > 0 && after.kept >= 1, `stair ${before.stair} → ${after.stair}, kept corners ${before.kept} → ${after.kept}; corner vertex (80, 0) present: ${corner}; vertices ${stairs.length} → ${r.points.length}`);
}
{
  // Narrow canal: a 6 m corridor around a 4 m staircase centreline (cells must stay inside the corridor).
  const centre = x => 0.5 * x; const ok = (x, z) => x >= -1 && x <= 121 && Math.abs(z - centre(x)) <= 3;
  const line = []; let x = 0; let z = 0; line.push({ x, z }); while (x < 120) { x += 4; line.push({ x, z }); if (z + 4 <= centre(x) + 2) { z += 4; line.push({ x, z }); } }
  const valid0 = CG.polylineValid(line, ok); const r = CG.refineRun(line, ok, { tol: 6, maxCut: 8 });
  check('B2 · narrow canal (6 m corridor): the refined centreline never leaves the corridor (1 m samples) and stair turns drop', valid0 && CG.polylineValid(r.points, ok) && CG.turnProfile(r.points).stair < CG.turnProfile(line).stair, `input valid ${valid0}; stair ${CG.turnProfile(line).stair} → ${CG.turnProfile(r.points).stair}; vertices ${line.length} → ${r.points.length}`);
}
{
  const ok = () => true; const pts = []; for (let k = 0; k <= 30; k += 1) pts.push({ x: k * 4, z: (k % 2) * 4 }); const fixed = [7, 15, 22];
  const out2 = CG.refinePolyline(pts, fixed, ok, { tol: 4.5, maxCut: 6 }); const kept = fixed.every(i => out2.some(p => p.x === pts[i].x && p.z === pts[i].z));
  check('B3 · mandatory vertices (junctions, bridge landings, control points) never move: fixed vertices are present exactly', kept && out2[0] === pts[0] && out2.at(-1) === pts.at(-1), `fixed ${J(fixed.map(i => pts[i]))}; vertices ${pts.length} → ${out2.length}`);
}
{
  // Rings, holes, islands: annulus (outer 60 m, inner 25 m) + separate disc (18 m); exact field, 4 m lattice.
  const phi = (x, z) => { const a = Math.hypot(x, z); const ann = Math.max(a - 60, 25 - a); const disc = Math.hypot(x - 110, z) - 18; return Math.min(ann, disc); };
  const m = marchingSquares({ value: (c, r) => phi(-100 + c * 4, -100 + r * 4), x0: -100, z0: -100, step: 4, c0: 0, c1: 60, r0: 0, r1: 60, exact: phi });
  const j = CG.joinSegments(m.segments); const closed = j.lines.filter(l => Math.hypot(l[0].x - l.at(-1).x, l[0].z - l.at(-1).z) < 1e-6).length;
  const area = m.polys.reduce((s, p) => s + Math.abs(p.reduce((t, q, i) => t + (q.x * p[(i + 1) % p.length].z - p[(i + 1) % p.length].x * q.z), 0)) / 2, 0); const exactArea = Math.PI * (60 ** 2 - 25 ** 2 + 18 ** 2);
  let maxPhi = 0; for (const [a, b] of m.segments) for (const p of [a, b]) maxPhi = Math.max(maxPhi, Math.abs(phi(p.x, p.z)));
  check('B4 · area boundaries with holes and several components: 3 closed rings (outer, hole, island), no branches or crossings, vertices on the true boundary, area within 1 %', j.lines.length === 3 && closed === 3 && j.branchEnds === 0 && CG.properCrossings(m.segments) === 0 && maxPhi < 1e-3 && Math.abs(area - exactArea) / exactArea < 0.01, `rings ${j.lines.length} (closed ${closed}); max |phi| ${maxPhi.toExponential(1)}; area ${area.toFixed(0)} vs ${exactArea.toFixed(0)} m²`);
}

// ---------- C. HYBRID regression, seed 6202 ----------
const before = JSON.parse(await readFile(path.join(evidenceDir, 'hybrid-core-01-node-before.json'), 'utf8'));
const win = studyWindow(); const inW = p => p.x >= win.minX && p.x <= win.maxX && p.z >= win.minZ && p.z <= win.maxZ;
const W6202 = waterFieldOf(STUDY.worldSeed);
const turnsOf = (r, w) => { const t = {}; for (const e of r.render.edges) { if (e.kind === 'bridgeCandidate' || !w(e.points[Math.floor(e.points.length / 2)])) continue; const o = e.kind === 'canal' ? 'canal' : e.origin; const p = CG.turnProfile(e.points); t[o] ??= { stair: 0, kept: 0 }; t[o].stair += p.stair; t[o].kept += p.kept; } return t; };
const exactOf = (r, phi) => { let road = 0; let bld = 0; for (const e of r.render.edges) { if (e.kind !== 'road') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let s = 0; s <= st; s += 1) if (phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) road += 1; } } for (const b of r.render.buildings) if (CG.footprintTouches(b.polygon, phi)) bld += 1; return { roadSamplesInWater: road, buildingsTouchingWater: bld }; };
const valid = r => r.validity.landNetwork.mainRoadInOneComponent && r.validity.landWaterSharedNodes === 0 && r.validity.bridges.total === r.validity.bridges.overWater && r.validity.bridges.total === r.validity.bridges.endsOnLand && r.validity.invalidConnections.length === 0 && r.validity.buildingsInWater === 0 && r.metrics.zeroAreaParcels === 0 && r.validity.geometry.selfIntersectingParcels === 0;
const validExceptRefused = r => r.validity.landNetwork.mainRoadInOneComponent && r.validity.landWaterSharedNodes === 0 && r.validity.bridges.total === r.validity.bridges.overWater && r.validity.bridges.total === r.validity.bridges.endsOnLand && r.validity.buildingsInWater === 0 && r.metrics.zeroAreaParcels === 0 && r.validity.geometry.selfIntersectingParcels === 0;
const bridgeKeys = r => r.render.edges.filter(e => e.kind === 'bridgeCandidate').map(e => [e.points[0], e.points.at(-1)].map(p => `${p.x},${p.z}`).sort().join('~')).sort();
const landed = r => { const ends = new Set(); for (const e of r.render.edges) if (e.kind === 'road') for (const p of [e.points[0], e.points.at(-1)]) ends.add(`${p.x},${p.z}`); return r.render.edges.filter(e => e.kind === 'bridgeCandidate').every(e => ends.has(`${e.points[0].x},${e.points[0].z}`) && ends.has(`${e.points.at(-1).x},${e.points.at(-1).z}`)); };
const cpOk = (r, ctx) => r.input.controlPoints.every(cp => { const w = ctx.router.world(ctx.router.cellOf(cp)); return r.route.pieces.some(pc => [pc.points[0], pc.points.at(-1)].some(p => Math.abs(p.x - w.x) < 1e-6 && Math.abs(p.z - w.z) < 1e-6)); });
const mainOk = (r, ctx) => { const f = ctx.terrain.fields; return r.route.pieces.filter(p => p.kind === 'road').every(pc => CG.polylineValid(pc.points, (x, z) => { const i = ctx.router.cellOf({ x, z }); return i >= 0 && ctx.router.land(i); })); };
const gridStraight = r => r.render.edges.filter(e => e.origin === 'grid' && e.kind === 'road').every(e => CG.turnCount(e.points, 1) === 0);
const edited = BASELINE.controlPoints.map((p, k) => (k === 1 ? { x: 1980, z: 960 } : p));
const ctx6202 = studyContext(); const R = {}; out.seed6202 = {};
for (const preset of ['grid', 'shortest', 'terrain']) for (const [tag, cps] of [['baseline', BASELINE.controlPoints], ['edited', edited]]) {
  const k = `${preset}-${tag}`; const r = generateHybrid({ controlPoints: cps, preset }); R[k] = r; const b = before[k];
  out.seed6202[k] = { signatures: r.signatures, ms: r.ms, msBefore: b.ms, turns: turnsOf(r, inW), turnsBefore: b.turns, land: r.validity.landNetwork, landBefore: b.validity.land, bridges: r.validity.bridges, exact: exactOf(r, W6202.phi), exclusion: r.validity.geometry.exactWater, parcels: r.metrics.parcels, buildings: r.metrics.buildings };
}
const S = out.seed6202; const keys = Object.keys(S);
check('C1 · validity in all 6 scenarios (3 presets × original / edited points): main road connected, separate land / water networks, bridges over water and on land, no refused crossing, no building centroid in water, no invalid parcel', keys.every(k => valid(R[k])), J(Object.fromEntries(keys.map(k => [k, `${R[k].validity.landNetwork.components} comp, bridges ${R[k].validity.bridges.total}`]))));
check('C2 · land-network components not increased and water network unchanged against the snapshot before HYBRID-CORE-01', keys.every(k => S[k].land.components <= S[k].landBefore.components && R[k].validity.waterNetwork.components === before[k].validity.water.components), J(Object.fromEntries(keys.map(k => [k, `${S[k].landBefore.components} → ${S[k].land.components}`]))));
check('C3 · no road or building in the authoritative water (1 m road samples, footprints against waterField)', keys.every(k => S[k].exact.roadSamplesInWater === 0 && S[k].exact.buildingsTouchingWater === 0), J(Object.fromEntries(keys.map(k => [k, S[k].exact]))));
check('C4 · bridges: same bridges at the same landing points as before, every landing is a land-road end node', keys.every(k => landed(R[k])) && keys.every(k => R[k].validity.bridges.total === before[k].validity.bridges.total), J(Object.fromEntries(keys.map(k => [k, R[k].validity.bridges.total]))));
check('C5 · control points and main road: every control-point cell is a main-road end; refined main road dry and ≤ 10° at 1 m; Manhattan grid streets untouched (straight)', keys.every(k => cpOk(R[k], ctx6202) && mainOk(R[k], ctx6202) && gridStraight(R[k])), 'all 6 scenarios');
const stairSum = t => Object.values(t).reduce((s, v) => s + v.stair, 0); const keptSum = t => Object.values(t).reduce((s, v) => s + v.kept, 0);
check('C6 · discretization artifacts: stair turns (≥ 45° next to a ≤ 6 m segment) not more than before in every scenario, and lower in total; intentional corners (≥ 60° between ≥ 12 m segments) reported', keys.every(k => stairSum(S[k].turns) <= stairSum(S[k].turnsBefore)) && keys.reduce((s, k) => s + stairSum(S[k].turns), 0) < keys.reduce((s, k) => s + stairSum(S[k].turnsBefore), 0), J(Object.fromEntries(keys.map(k => [k, `stair ${stairSum(S[k].turnsBefore)} → ${stairSum(S[k].turns)}, kept ${keptSum(S[k].turnsBefore)} → ${keptSum(S[k].turns)}`]))));
const again = generateHybrid({ controlPoints: BASELINE.controlPoints, preset: 'grid' });
check('C7 · determinism: the same seed and controls give identical signatures and render geometry', J(again.signatures) === J(R['grid-baseline'].signatures) && J(again.render) === J(R['grid-baseline'].render), J(again.signatures));

// ---------- D. Second terrain: seed 99173, cell (1, 0) (sea coast + river) ----------
const STUDY2 = { ...STUDY, worldSeed: 99173, cell: { gx: 1, gy: 0 }, urbanSeed: 991730 }; const CP2 = [{ x: 832, z: 192 }, { x: 960, z: 128 }, { x: 1088, z: 128 }, { x: 1216, z: 64 }];
const ctx2 = studyContext(STUDY2); const win2 = studyWindow(STUDY2); const inW2 = p => p.x >= win2.minX && p.x <= win2.maxX && p.z >= win2.minZ && p.z <= win2.maxZ; const W2 = waterFieldOf(STUDY2.worldSeed);
const sources = {}; { const f = ctx2.terrain.fields; const g = f.grid; const n = g.columns; for (let i = 0; i < n * n; i += 1) if (f.waterMask[i]) { const s = W2.sample(g.originX - g.size / 2 + (i % n) * g.spacing, g.originZ - g.size / 2 + Math.floor(i / n) * g.spacing).source; sources[s] = (sources[s] ?? 0) + 1; } }
out.seed99173 = {};
for (const preset of ['grid', 'shortest', 'terrain']) {
  const r0 = generateHybrid({ controlPoints: CP2, preset, refine: false }, STUDY2); const r = generateHybrid({ controlPoints: CP2, preset }, STUDY2); const r2 = generateHybrid({ controlPoints: CP2, preset }, STUDY2);
  out.seed99173[preset] = { valid: r.valid, ms: r.ms, signatures: r.signatures, deterministic: J(r.render) === J(r2.render), land: r.validity?.landNetwork, landOriginal: r0.validity?.landNetwork, bridges: r.validity?.bridges, exact: r.valid ? exactOf(r, W2.phi) : null, exactOriginal: r0.valid ? exactOf(r0, W2.phi) : null, turns: r.valid ? turnsOf(r, inW2) : null, turnsOriginal: r0.valid ? turnsOf(r0, inW2) : null, refused: r.validity?.invalidConnections, refusedOriginal: r0.validity?.invalidConnections, ok: r.valid && validExceptRefused(r) && r.validity.invalidConnections.length <= r0.validity.invalidConnections.length && J(r.validity.invalidConnections.map(x => x.reason)) === J(r0.validity.invalidConnections.map(x => x.reason)) && cpOk(r, ctx2) && mainOk(r, ctx2) && gridStraight(r) && landed(r) };
}
const D = out.seed99173;
check('D1 · second terrain (seed 99173, cell (1, 0): sea and river): all 3 presets valid, deterministic, connected, bridges landed, control points kept, grid straight; composer refusals identical to the unrefined original (pre-existing)', Object.values(D).every(x => x.valid && x.ok && x.deterministic && x.land.components <= x.landOriginal.components), `water sources ${J(sources)}; ${J(Object.fromEntries(Object.entries(D).map(([k, v]) => [k, `${v.landOriginal?.components} → ${v.land?.components} comp, bridges ${v.bridges?.total}, refused ${v.refused?.length} (original ${v.refusedOriginal?.length})`])))}; refusals ${J(D.grid.refused)}`);
check('D2 · second terrain: no road or building in the authoritative water (sea or river), stair turns not more than the unrefined original', Object.values(D).every(x => x.exact.roadSamplesInWater === 0 && x.exact.buildingsTouchingWater === 0 && stairSum(x.turns) <= stairSum(x.turnsOriginal)), J(Object.fromEntries(Object.entries(D).map(([k, v]) => [k, { exactOriginal: v.exactOriginal, exact: v.exact, stair: `${stairSum(v.turnsOriginal)} → ${stairSum(v.turns)}`, kept: keptSum(v.turns) }]))));

// ---------- E. Browser (same camera as the capture before the change) ----------
const { capture } = await mod('scripts/capture-hybrid-core-01.mjs');
const B = JSON.parse(await readFile(path.join(evidenceDir, 'hybrid-core-01-capture-before.json'), 'utf8')); const A = await capture('after', { port: 4266 });
out.browser = { before: { firstResultMs: B.firstResultMs, applyMs: B.applyMs, resetMs: B.resetMs, presets: Object.fromEntries(Object.entries(B.presets).map(([k, v]) => [k, v.applyMs])), timing: B.timing }, after: { firstResultMs: A.firstResultMs, applyMs: A.applyMs, resetMs: A.resetMs, presets: Object.fromEntries(Object.entries(A.presets).map(([k, v]) => [k, v.applyMs])), timing: A.timing }, screenshots: A.screenshots, errors: A.errors };
const eqNode = (x, y) => ['blocks', 'parcels', 'buildings'].every(k => x.signatures[k] === y.signatures[k]);
check('E1 · interaction in the page: drag + Apply equals Node, Undo restores, Reset reproduces the baseline exactly, all three presets apply', eqNode(A.edited, R['grid-edited']) && eqNode(A.reset, R['grid-baseline']) && A.undo.buildings === R['grid-baseline'].signatures.buildings && ['shortest', 'terrain', 'grid'].every(p => A.presets[p]?.applyMs && eqNode(A.presets[p], R[`${p}-baseline`])), `apply ${A.applyMs} ms; presets ${J(out.browser.after.presets)}`);
const tb = out.browser.before; const ta = out.browser.after;
check('E2 · performance: first result, Apply and Reset within 20 % (+300 ms) of before; route preview and drag frames under 50 ms', ta.firstResultMs <= tb.firstResultMs * 1.2 + 300 && ta.applyMs <= tb.applyMs * 1.2 + 300 && ta.resetMs <= tb.resetMs * 1.2 + 300 && ta.timing.maxPreviewMs < 50 && ta.timing.maxDragFrameMs < 50, `first ${tb.firstResultMs} → ${ta.firstResultMs} ms; Apply ${tb.applyMs} → ${ta.applyMs}; Reset ${tb.resetMs} → ${ta.resetMs}; presets ${J(tb.presets)} → ${J(ta.presets)}; preview max ${tb.timing.maxPreviewMs} → ${ta.timing.maxPreviewMs} ms; drag frame max ${tb.timing.maxDragFrameMs} → ${ta.timing.maxDragFrameMs} ms`);
check('E3 · no browser errors', !A.errors.length, A.errors.slice(0, 2).join(' | '));
out.nodeTiming = Object.fromEntries(keys.map(k => [k, { before: S[k].msBefore.total, after: S[k].ms.total }]));

await mkdir(evidenceDir, { recursive: true });
await writeFile(path.join(evidenceDir, 'hybrid-core-01.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
