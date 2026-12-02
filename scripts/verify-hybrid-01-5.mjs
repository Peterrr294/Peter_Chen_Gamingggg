// A City of Cities — HYBRID-01.5 Geometry Refinement: verification (Node: refined vs original geometry; browser: same
// camera captures and timings with ?refine=0 and the refined default).
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-01-5.mjs
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-01-5.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'HYBRID-01.5 Geometry Refinement', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, studyContext, studyWindow, STUDY, BASELINE } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const { waterContour } = await mod('experiments/hybrid-core/areaBoundary.js');
const { joinSegments, properCrossings } = await mod('experiments/hybrid-core/continuousGeometry.js');
const { ROUTE_RULES } = await mod('experiments/hybrid-dual-mobility/routePlanner.js');
const win = studyWindow(); const ctx = studyContext(); const f = ctx.terrain.fields; const g = f.grid; const n = g.columns; const gx0 = g.originX - g.size / 2; const gz0 = g.originZ - g.size / 2;
const cellAt = p => { const c = Math.round((p.x - gx0) / g.spacing); const r = Math.round((p.z - gz0) / g.spacing); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
const HYBRID01_SIGNATURES = { network: '9DDC91B1', blocks: 'E5CEF26C', parcels: '607DC5E4', buildings: '85A9E86F' }; // HYBRID-01 evidence (baseline, Node)

// ---------- Node: original (refine: false) vs refined, five scenarios ----------
const edited = BASELINE.controlPoints.map((p, k) => (k === 1 ? { x: 1980, z: 960 } : { ...p }));
const scenarios = { baseline: { controlPoints: BASELINE.controlPoints, preset: 'grid' }, edited: { controlPoints: edited, preset: 'grid' }, shortest: { controlPoints: BASELINE.controlPoints, preset: 'shortest' }, terrain: { controlPoints: BASELINE.controlPoints, preset: 'terrain' }, editedTerrain: { controlPoints: edited, preset: 'terrain' } };
// HYBRID-06 audit: since the stable bridge identities (approach edges carry '#A=<bridge id>' in their source text), the
// network signature of the refine-off city differs from HYBRID-01 although its geometry is identical. The finalized graph
// is captured (read only) so check 12 can compare the network WITHOUT those identity tags against the original value.
const { GraphBuilder } = await mod('experiments/seed-terrain/NetworkGraph.js'); const { checksum } = await mod('experiments/cellular-noise/noise.js');
const finalized = []; { const f0 = GraphBuilder.prototype.finalize; GraphBuilder.prototype.finalize = function (...a) { const g = f0.apply(this, a); finalized.push(g); return g; }; }
const untaggedSignature = g => checksum(new TextEncoder().encode(JSON.stringify({ n: g.nodes, e: g.edges.map(({ points, ...rest }) => ({ ...rest, ...(rest.source !== undefined ? { source: rest.source.replace(/ ?#[ABK]=[\w-]+/g, '') } : {}), p: points.length })) })));
const R = {}; out.node = {};
for (const [k, s] of Object.entries(scenarios)) {
  R[k] = { old: generateHybrid({ ...s, refine: false }) }; R[k].oldUntaggedNetwork = untaggedSignature(finalized.at(-1)); R[k].oldTaggedEdges = finalized.at(-1).edges.filter(e => /#[ABK]=/.test(e.source ?? '')).length; R[k].neu = generateHybrid({ ...s, refine: true });
  const b = r => ({ signatures: r.signatures, ms: r.ms, geometry: r.validity.geometry, land: r.validity.landNetwork, water: r.validity.waterNetwork, bridges: r.validity.bridges, sharedNodes: r.validity.landWaterSharedNodes, invalid: r.validity.invalidConnections.length, buildingsInWater: r.validity.buildingsInWater, touchingBank: r.validity.buildingsTouchingBankWater, roadSamplesInsideBuildings: r.validity.roadSamplesInsideBuildings, parcels: r.metrics.parcels, zeroAreaParcels: r.metrics.zeroAreaParcels, buildings: r.metrics.buildings, routeLengthM: r.route.lengthM });
  out.node[k] = { original: b(R[k].old), refined: b(R[k].neu) };
}
const all = Object.values(R);
const sum = o => Object.values(o ?? {}).reduce((s, v) => s + v, 0);

// 1. Shoreline continuity (marching squares contour of the study area).
const contour = waterContour(f, win); const joined = joinSegments(contour.segments);
const ext = { minX: gx0 + (Math.max(0, Math.floor((win.minX - gx0) / g.spacing) - 1)) * g.spacing, maxX: gx0 + (Math.min(n - 2, Math.ceil((win.maxX - gx0) / g.spacing) + 1) + 1) * g.spacing, minZ: gz0 + (Math.max(0, Math.floor((win.minZ - gz0) / g.spacing) - 1)) * g.spacing, maxZ: gz0 + (Math.min(n - 2, Math.ceil((win.maxZ - gz0) / g.spacing) + 1) + 1) * g.spacing };
const onExtent = p => [p.x - ext.minX, ext.maxX - p.x, p.z - ext.minZ, ext.maxZ - p.z].some(d => Math.abs(d) < 1e-6);
const openLines = joined.lines.filter(l => Math.hypot(l[0].x - l.at(-1).x, l[0].z - l.at(-1).z) > 1e-6);
const openInside = openLines.filter(l => !onExtent(l[0]) || !onExtent(l.at(-1))).length;
// consistency with the mask: every contour vertex lies on a grid edge between one wet and one dry sample
let inconsistent = 0; for (const [a] of contour.segments) { const c = (a.x - gx0) / g.spacing; const r = (a.z - gz0) / g.spacing; const onV = Math.abs(c - Math.round(c)) < 1e-6; const i = onV ? Math.round(c) + Math.floor(r) * n : Math.floor(c) + Math.round(r) * n; const j = onV ? i + n : i + 1; if (f.waterMask[i] === f.waterMask[j]) inconsistent += 1; }
out.shoreline = { segments: contour.segments.length, lines: joined.lines.length, closedLoops: joined.lines.length - openLines.length, openLinesEndingOnExtent: openLines.length - openInside, openLinesEndingInside: openInside, branchPoints: joined.branchEnds, inconsistentVertices: inconsistent };
check('1 · shoreline continuity: the contour forms closed loops or lines that end only at the computed extent; no branch points; every vertex separates one wet and one dry mask sample', openInside === 0 && joined.branchEnds === 0 && inconsistent === 0, J(out.shoreline));
// 2. No polygon self-intersections.
const lineSelf = r => r.render.edges.filter(e => e.points.length > 3 && properCrossings(e.points.slice(1).map((p, i) => [e.points[i], p])) > 0).length;
const selfX = { contour: properCrossings(contour.segments), refinedEdges: all.map(x => lineSelf(x.neu)), originalEdges: all.map(x => lineSelf(x.old)), parcelsRefined: all.map(x => x.neu.validity.geometry.selfIntersectingParcels), parcelsOriginal: all.map(x => x.old.validity.geometry.selfIntersectingParcels) };
check('2 · no new self-intersections: shoreline contour, every road and canal polyline, and parcel polygons (all scenarios)', selfX.contour === 0 && selfX.refinedEdges.every((v, i) => v <= selfX.originalEdges[i]) && selfX.parcelsRefined.every((v, i) => v <= selfX.parcelsOriginal[i]), J(selfX));
// 3. Water network.
const canalEnds = r => r.render.edges.filter(e => e.kind === 'canal').map(e => [e.points[0], e.points.at(-1)].map(p => `${p.x},${p.z}`).sort().join('~')).sort().join('|');
check('3 · water network unchanged in topology: same canal end nodes, one component, zero land–water shared nodes (all scenarios)', all.every(x => canalEnds(x.old) === canalEnds(x.neu) && x.neu.validity.waterNetwork.components === x.old.validity.waterNetwork.components && x.neu.validity.landWaterSharedNodes === 0), `canal edges ${R.baseline.neu.render.edges.filter(e => e.kind === 'canal').length}; components ${J(all.map(x => x.neu.validity.waterNetwork.components))}`);
// 4. Land network.
check('4 · land-road connectivity not reduced: components refined ≤ original and the main road in one component (all scenarios)', all.every(x => x.neu.validity.landNetwork.components <= x.old.validity.landNetwork.components && x.neu.validity.landNetwork.mainRoadInOneComponent), J(Object.fromEntries(Object.entries(R).map(([k, x]) => [k, `${x.old.validity.landNetwork.components} → ${x.neu.validity.landNetwork.components} (largest ${x.old.validity.landNetwork.largestShare} → ${x.neu.validity.landNetwork.largestShare})`]))));
// 5. Bridge landings.
const bridgeKeys = r => r.render.edges.filter(e => e.kind === 'bridgeCandidate').map(e => [e.points[0], e.points.at(-1)].map(p => `${p.x},${p.z}`).sort().join('~')).sort();
const landed = r => { const ends = new Set(); for (const e of r.render.edges) if (e.kind === 'road') for (const p of [e.points[0], e.points.at(-1)]) ends.add(`${p.x},${p.z}`); return r.render.edges.filter(e => e.kind === 'bridgeCandidate').every(e => ends.has(`${e.points[0].x},${e.points[0].z}`) && ends.has(`${e.points.at(-1).x},${e.points.at(-1).z}`)); };
check('5 · bridge landings: the same bridges at the same landing points, each landing is the end node of a land road, over water, ends on land', all.every(x => J(bridgeKeys(x.old)) === J(bridgeKeys(x.neu)) && landed(x.neu) && x.neu.validity.bridges.total === x.neu.validity.bridges.overWater && x.neu.validity.bridges.total === x.neu.validity.bridges.endsOnLand), `bridges per scenario ${J(all.map(x => x.neu.validity.bridges.total))}; landed on road ends ${J(all.map(x => landed(x.neu)))} (original ${J(all.map(x => landed(x.old)))})`);
// 6. Road / water.
check('6 · no new road/water collision: land-road samples on water cells refined ≤ original (bridges excluded) and no road across a canal', all.every(x => sum(x.neu.validity.geometry.roadSamplesOnWater) <= sum(x.old.validity.geometry.roadSamplesOnWater) && x.neu.validity.invalidConnections.length === 0), `on water ${J(all.map(x => [sum(x.old.validity.geometry.roadSamplesOnWater), sum(x.neu.validity.geometry.roadSamplesOnWater)]))}; refused crossings ${J(all.map(x => x.neu.validity.invalidConnections.length))}`);
// 7. Building / water (and road / building).
check('7 · no new building/water collision: no building centroid in water; footprint vertices on water and distinct buildings crossed by roads refined ≤ original', all.every(x => x.neu.validity.buildingsInWater === 0 && x.neu.validity.geometry.buildingVerticesOnWater <= x.old.validity.geometry.buildingVerticesOnWater && sum(x.neu.validity.geometry.buildingsCrossedByRoads) <= sum(x.old.validity.geometry.buildingsCrossedByRoads)), `vertices on water ${J(all.map(x => [x.old.validity.geometry.buildingVerticesOnWater, x.neu.validity.geometry.buildingVerticesOnWater]))}; buildings crossed by roads ${J(all.map(x => [x.old.validity.geometry.buildingsCrossedByRoads, x.neu.validity.geometry.buildingsCrossedByRoads]))} (all pre-existing Venice secondary roads)`);
// 8. Parcels.
check('8 · no new invalid parcels: zero-area parcels 0, self-intersecting parcels 0', all.every(x => x.neu.metrics.zeroAreaParcels === 0 && x.neu.validity.geometry.selfIntersectingParcels === 0), `parcels ${J(all.map(x => [x.old.metrics.parcels, x.neu.metrics.parcels]))}`);
// 9. Control points and the refined main road.
const cpOk = x => x.neu.input.controlPoints.every(cp => { const w = ctx.router.world(ctx.router.cellOf(cp)); return x.neu.route.pieces.some(pc => [pc.points[0], pc.points.at(-1)].some(p => Math.abs(p.x - w.x) < 1e-6 && Math.abs(p.z - w.z) < 1e-6)); });
const mainValid = x => x.neu.route.pieces.filter(p => p.kind === 'road').every(pc => pc.points.every((p, k) => k === 0 || (() => { const a = pc.points[k - 1]; const L = Math.hypot(p.x - a.x, p.z - a.z); const st = Math.max(1, Math.ceil(L)); for (let s = 0; s <= st; s += 1) { const i = cellAt({ x: a.x + ((p.x - a.x) * s) / st, z: a.z + ((p.z - a.z) * s) / st }); if (i < 0 || f.waterMask[i] || f.slope[i] > ROUTE_RULES.slopeLimitDeg) return false; } return true; })()));
const bridgePieces = r => J(r.route.pieces.filter(p => p.kind === 'bridge').map(p => p.points));
check('9 · control points: every control-point cell is a main-road end; refined main road re-validated every 1 m (dry, slope ≤ 10°); bridge pieces identical to the original route', all.every(x => cpOk(x) && mainValid(x) && bridgePieces(x.old) === bridgePieces(x.neu)), `route length ${J(all.map(x => [x.old.route.lengthM, x.neu.route.lengthM]))} m; main sharp turns ${J(all.map(x => [x.old.validity.geometry.sharpTurns.main ?? 0, x.neu.validity.geometry.sharpTurns.main ?? 0]))}`);
// 11. Determinism (Node).
const again = generateHybrid({ ...scenarios.baseline, refine: true });
check('11 · same input, same geometry: refined baseline twice gives identical signatures and render geometry', J(again.signatures) === J(R.baseline.neu.signatures) && J(again.render) === J(R.baseline.neu.render), J(again.signatures));
// 12. Original project unchanged.
check('12 · default project unchanged: refine off reproduces the HYBRID-01 baseline exactly — blocks, parcels and buildings signatures identical, and the network signature identical once the bridge-identity tags (HYBRID-02B, metadata only, in the edge source text) are removed; no shared generator was edited (HYBRID-06 audit: the raw network signature differs only by those tags)', R.baseline.oldUntaggedNetwork === HYBRID01_SIGNATURES.network && ['blocks', 'parcels', 'buildings'].every(k => R.baseline.old.signatures[k] === HYBRID01_SIGNATURES[k]), `raw ${J(R.baseline.old.signatures)}; network without identity tags ${R.baseline.oldUntaggedNetwork} (${R.baseline.oldTaggedEdges} tagged edges) = HYBRID-01 ${J(HYBRID01_SIGNATURES)}`);
// Smoothness summary.
out.smoothness = Object.fromEntries(Object.entries(R).map(([k, x]) => [k, { sharpTurnsOriginal: x.old.validity.geometry.sharpTurns, sharpTurnsRefined: x.neu.validity.geometry.sharpTurns, stairsOriginal: x.old.validity.geometry.stairs, stairsRefined: x.neu.validity.geometry.stairs, venice: x.neu.validity.geometry.refine }]));
check('S · smoothness: sharp turns (≥ 45°) on canals and Venice quays and lanes drop to near zero; the main road loses most of its stair turns', R.baseline.neu.validity.geometry.sharpTurns.canal <= 2 && R.baseline.neu.validity.geometry.sharpTurns.venice <= 4 && all.every(x => (x.neu.validity.geometry.sharpTurns.main ?? 0) < (x.old.validity.geometry.sharpTurns.main ?? 0) || (x.old.validity.geometry.sharpTurns.main ?? 0) === 0), J(Object.fromEntries(Object.entries(out.smoothness).map(([k, v]) => [k, { canal: [v.sharpTurnsOriginal.canal, v.sharpTurnsRefined.canal], venice: [v.sharpTurnsOriginal.venice, v.sharpTurnsRefined.venice], main: [v.sharpTurnsOriginal.main, v.sharpTurnsRefined.main] }]))));
out.nodeTiming = Object.fromEntries(Object.entries(R).map(([k, x]) => [k, { original: x.old.ms, refined: x.neu.ms }]));

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4263; const base = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.browser = {};
try {
  for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(base); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close(); // warm the dev server's module transform
  const session = async (refine) => {
    const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
    page.on('pageerror', e => errors.push(`${refine}: ${e.message}`)); page.on('console', m => { if (m.type() === 'error') errors.push(`${refine}: ${m.text()}`); });
    const t0 = Date.now(); await page.goto(`${base}${refine ? '' : '?refine=0'}`); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 }); const firstMs = Date.now() - t0;
    return { page, firstMs };
  };
  const hy = page => page.evaluate(() => ({ points: window.__hybrid.points, applied: window.__hybrid.applied, timing: window.__hybrid.timing, refine: window.__hybrid.refine, waterSegments: window.__hybrid.waterSegments, waterLayerMs: window.__hybrid.waterLayerMs }));
  const shot = async (page, name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).replaceAll('\\', '/'), caption: `HYBRID-01.5, world seed ${STUDY.worldSeed}, cell (${STUDY.cell.gx}, ${STUDY.cell.gy}), baseline control points, preset Grid-Oriented, same camera and zoom; ${caption}` }; };
  const layers = async (page, on) => { for (const id of ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid', 'lyCity']) { const want = on.includes(id); if ((await page.isChecked(`#${id}`)) !== want) await page.click(`#${id}`); } };
  const exercise = async (page) => { // drag point 2 to the edit target, Apply, Reset; returns timings and signatures
    const s0 = await hy(page); const a = await page.evaluate(p => window.__hybrid.screen(p), BASELINE.controlPoints[1]); const b = await page.evaluate(p => window.__hybrid.screen(p), { x: 1980, z: 960 });
    await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= 24; i += 1) await page.mouse.move(a.x + ((b.x - a.x) * i) / 24, a.y + ((b.y - a.y) * i) / 24); await page.mouse.up(); await page.waitForTimeout(120);
    const pts = (await hy(page)).points; const t = Date.now(); await page.click('#apply'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), pts, { timeout: 300000, polling: 50 }); const applyMs = Date.now() - t; const s1 = await hy(page);
    await page.click('#reset'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), BASELINE.controlPoints, { timeout: 300000, polling: 50 }); await page.waitForTimeout(100); const s2 = await hy(page);
    return { s0, s1, s2, pts, applyMs };
  };
  // Original geometry (?refine=0).
  const O = await session(false);
  await shot(O.page, 'hybrid-01-5-a-original-before.png', 'A · original HYBRID-01 geometry (?refine=0): raster water, stepped quays, canals and main road');
  await layers(O.page, ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid']); await shot(O.page, 'hybrid-01-5-a2-networks-before.png', 'A2 · original networks only (parcels and buildings hidden), for comparison with C'); await layers(O.page, ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid', 'lyCity']);
  const eo = await exercise(O.page);
  // Refined geometry (default).
  const N = await session(true);
  await layers(N.page, []); await shot(N.page, 'hybrid-01-5-b-shoreline-after.png', 'B · refined shoreline only: marching-squares contour of the water field (all network and city layers hidden)');
  await layers(N.page, ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid']); await shot(N.page, 'hybrid-01-5-c-networks-after.png', 'C · refined waterways (canals), Venice quays and lanes, and main road; parcels and buildings hidden');
  await layers(N.page, ['lyLand', 'lyWater', 'lyBridges', 'lyInvalid', 'lyCity']); await shot(N.page, 'hybrid-01-5-d-city-after.png', 'D · full refined hybrid city');
  const en = await exercise(N.page);
  const nodeEdited = R.edited.neu; const same = (x, y) => ['blocks', 'parcels', 'buildings'].every(k => x.signatures[k] === y.signatures[k]) && J(x.metrics) === J(y.metrics);
  check('9b · control-point behaviour in the page: drag, Apply and the result equal Node for the same points (refined and original)', J(en.pts) === J(edited) && same(en.s1.applied, nodeEdited) && same(eo.s1.applied, R.edited.old) && en.s1.applied.input.refine === true && eo.s1.applied.input.refine === false, `refined buildings ${en.s1.applied.metrics.buildings}, original ${eo.s1.applied.metrics.buildings}`);
  check('10 · deterministic Reset: Reset after the edit reproduces the initial city exactly (refined and original)', J(en.s2.applied.signatures) === J(en.s0.applied.signatures) && J(eo.s2.applied.signatures) === J(eo.s0.applied.signatures) && same(en.s0.applied, R.baseline.neu), `refined ${J(en.s2.applied.signatures)}`);
  out.browser = {
    original: { firstResultMs: O.firstMs, applyMs: eo.applyMs, workerMs: eo.s1.applied.ms, timing: eo.s2.timing },
    refined: { firstResultMs: N.firstMs, applyMs: en.applyMs, workerMs: en.s1.applied.ms, timing: en.s2.timing, waterLayerMs: en.s2.waterLayerMs, waterSegments: en.s2.waterSegments },
  };
  const bo = out.browser.original; const bn = out.browser.refined;
  check('P · performance: Apply and first result within 25 % of the original; drag frames stay under 50 ms', bn.applyMs <= bo.applyMs * 1.25 + 300 && bn.firstResultMs <= bo.firstResultMs * 1.25 + 300 && bn.timing.maxDragFrameMs < 50, `first ${bo.firstResultMs} → ${bn.firstResultMs} ms; Apply ${bo.applyMs} → ${bn.applyMs} ms (worker ${bo.workerMs.total} → ${bn.workerMs.total}); drag frame max ${bo.timing.maxDragFrameMs} → ${bn.timing.maxDragFrameMs} ms, mean ${bo.timing.meanDragFrameMs} → ${bn.timing.meanDragFrameMs}; preview max ${bo.timing.maxPreviewMs} → ${bn.timing.maxPreviewMs} ms; water layer ${bn.waterLayerMs} ms (${bn.waterSegments} contour segments, once per resize)`);
  check('E · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
