// A City of Cities — P01-02a Frontage-Based Parcel Generation: verification (Node, then browser with real mouse input).
// Usage: node --max-old-space-size=8192 scripts/verify-p01-parcels.mjs [--node-only]   (do not edit sources while it runs)
import { access, readFile, writeFile } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const U = await mod('experiments/p01-road-to-plot/urbanBlocks.js');
const P = await mod('experiments/p01-road-to-plot/parcels.js');
const F = await mod('experiments/p01-road-to-plot/parcelFixtures.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'P01-02a frontage-based parcel generation', testedAt: new Date().toISOString(), node: process.version, params: P.PARCEL_PARAMS, rules: P.PARCEL_RULES, checks: [], fixtures: {}, seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const SEEDS = [6201, 6202, 6203]; const BUDGET = 40;
const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
const segNear = (x, z, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)); return Math.hypot(x - a.x - t * dx, z - a.z - t * dz); };
const ringDist = (p, ring) => Math.min(...ring.map((a, i) => segNear(p.x, p.z, a, ring[(i + 1) % ring.length])));
const bbox = r => ({ x0: Math.min(...r.map(p => p.x)), x1: Math.max(...r.map(p => p.x)), z0: Math.min(...r.map(p => p.z)), z1: Math.max(...r.map(p => p.z)) });
// Overlap between parcel polygons: sample the 0.5 m cell centres (never on a parcel edge) inside both bounding boxes.
function overlaps(parcels) {
  let n = 0; const bb = parcels.map(p => bbox(p.parcelPolygon));
  for (let a = 0; a < parcels.length; a += 1) for (let b = a + 1; b < parcels.length; b += 1) {
    const A = bb[a]; const B = bb[b]; const x0 = Math.max(A.x0, B.x0); const x1 = Math.min(A.x1, B.x1); const z0 = Math.max(A.z0, B.z0); const z1 = Math.min(A.z1, B.z1); if (x0 >= x1 || z0 >= z1) continue;
    let hit = false; for (let x = Math.floor(x0 * 2) / 2 + 0.25; x < x1 && !hit; x += 0.5) for (let z = Math.floor(z0 * 2) / 2 + 0.25; z < z1 && !hit; z += 0.5) if (inside(parcels[a].parcelPolygon, x, z) && inside(parcels[b].parcelPolygon, x, z) && !parcels[a].holes.some(h => inside(h, x, z)) && !parcels[b].holes.some(h => inside(h, x, z))) hit = true;
    if (hit) n += 1;
  }
  return n;
}
const allValidChecks = r => r.validParcels.every(p => Object.values(p.validation.checks).every(Boolean));
const withinBlock = (r, block) => r.validParcels.every(p => p.parcelPolygon.every(q => (inside(block.polygon, q.x, q.z) && !(block.holes ?? []).some(h => inside(h, q.x, q.z))) || ringDist(q, block.polygon) <= 0.75 || (block.holes ?? []).some(h => ringDist(q, h) <= 0.75)));
const pieceKeysUnique = r => { const keys = r.validParcels.flatMap(p => p.frontagePieces.map(f => JSON.stringify(f.points))); return new Set(keys).size === keys.length; };
const sig = r => JSON.stringify(r.validParcels.map(p => [p.stableParcelId, p.parcelArea, p.parcelPolygon.length, p.primaryFrontage.roadId]));
const brief = r => ({ blockId: r.blockId, blockArea: r.totalBlockArea, rasterBlockArea: r.rasterBlockArea, streets: r.streets.map(s => ({ roadIds: s.roadIds, lengthM: s.lengthM, kind: s.kind })), candidates: r.validationSummary.candidates, valid: r.validParcels.length, rejected: r.rejectedCandidates.map(x => x.rejectionReason), corner: r.validationSummary.cornerParcels, parcelArea: r.totalParcelArea, unallocated: r.unallocatedArea, unallocatedAreas: r.unallocatedAreas.map(u => ({ area: u.area, boundaryType: u.boundaryType, reasons: u.reasons })), excluded: r.excludedArea, frontageCoverage: r.frontageCoverage, summary: r.validationSummary });

// 0. Hard gate (P01-01a) and isolation.
{ let blocks = 0; let valid = 0; for (const s of SEEDS) { const c = G.simulate({ worldSeed: s }, BUDGET, { junctions: true }); const d = U.deriveBlocks({ cityId: c.cityId, nodes: c.nodes, edges: c.edges }, c.env); blocks += d.blocks.length; valid += d.blocks.filter(b => b.validation.valid && b.frontageEdges.every(f => c.edges[f.roadId])).length; }
  check('gate: P01-01a blocks exist on the three seeds, all valid, frontage on real road ids', blocks > 0 && valid === blocks, `${valid} of ${blocks} blocks`); }
{ const src = await readFile(path.join(root, 'experiments/p01-road-to-plot/parcels.js'), 'utf8'); const imports = [...src.matchAll(/^import .* from '([^']+)';/gm)].map(m => m[1]);
  let legacyClean = true; try { legacyClean = execFileSync('git', ['diff', '--name-only', '--', 'experiments/seed-terrain', 'experiments/city-of-cities'], { cwd: root, encoding: 'utf8' }).trim() === ''; } catch { legacyClean = false; }
  check('no legacy parcel layout: the generator imports only geometry helpers (fnv, ringArea, ringsIntersect); legacy code unchanged', JSON.stringify(imports) === JSON.stringify(['../p00b-road-front/roadGrowth.js', '../seed-terrain/BlockGenerator.js']) && !/generateParcels\s*\(\s*blocksResult|PARCEL_RULES\.byDNA|chunk/i.test(src.replace(/\/\/.*$/gm, '')) && legacyClean, `imports ${imports.join(', ')}; legacy diff ${legacyClean ? 'empty' : 'NOT empty'}`); }
{ let threw = 0; for (const bad of [{ preferredFrontageM: 2 }, { preferredDepthM: 90 }, { irregularity: 0.9 }, { minParcelAreaM2: 5 }]) { try { P.generateParcels({ blockId: 'x', cityId: 'x', polygon: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }], boundary: [], sourceRoadIds: [], frontageEdges: [], buildableArea: 1 }, { edges: [] }, { point: () => ({ water: false }) }, bad); } catch { threw += 1; } }
  check('the four public parameters are bounded (values outside their declared range are refused)', threw === 4, `${Object.keys(P.PARCEL_PARAMS).join(', ')}`); }

// 1. Controlled geometry fixtures (TEST ONLY).
const fx = F.parcelFixtures(); const run = (k, params = {}) => { const g = fx[k].graph; const b = U.deriveBlocks(g, g.env).blocks.find(x => x.validationStatus === 'valid'); return { g, b, r: P.generateParcels(b, g, g.env, params, { worldSeed: 6202 }) }; };
const R = {}; for (const k of ['A', 'B1', 'B2', 'B3', 'E1', 'E2', 'F', 'G']) { R[k] = run(k); out.fixtures[k] = { title: fx[k].title, source: 'controlled geometry fixture', ...brief(R[k].r) }; }
{ const { r, b } = R.A; const again = run('A').r;
  check('A rectangle: valid street-fronting parcels, no overlap, area partition exact, raster within 1 % of the block, deterministic', r.validParcels.length > 0 && allValidChecks(r) && overlaps(r.validParcels) === 0 && r.validationSummary.areaPartitionM2 === 0 && r.validationSummary.rasterVsBlockRelative <= 0.01 && sig(r) === sig(again) && withinBlock(r, b), `${r.validParcels.length} parcels, ${r.totalParcelArea} m² parcels + ${r.unallocatedArea} m² unallocated = ${r.rasterBlockArea} m² raster (block ${r.totalBlockArea} m²)`); }
{ const res = ['B1', 'B2', 'B3'].map(k => R[k]); const nonRect = res.reduce((n, { r }) => n + r.validParcels.filter(p => p.parcelPolygon.length !== 4 || p.parcelPolygon.some((q, i) => { const o = p.parcelPolygon[(i + 1) % p.parcelPolygon.length]; return Math.abs(q.x - o.x) > 1e-9 && Math.abs(q.z - o.z) > 1e-9; })).length, 0);
  check('B irregular / trapezoid / concave: block boundary kept (parcels inside the block), non-rectangular parcels, no overlap, every parcel passes its checks', res.every(({ r, b }) => r.validParcels.length > 0 && allValidChecks(r) && overlaps(r.validParcels) === 0 && withinBlock(r, b) && r.validationSummary.areaPartitionM2 === 0), `${res.map(({ r }, i) => `${['irregular', 'trapezoid', 'concave'][i]} ${r.validParcels.length}`).join(', ')}; ${nonRect} non-rectangular parcels`); }
{ const cs = ['A', 'B2', 'B3'].map(k => R[k].r); const corners = cs.flatMap(r => r.validParcels.filter(p => p.corner));
  const ok = corners.every(p => p.frontages.length >= 2 && p.primaryFrontage.lengthM === Math.max(...p.frontages.map(f => f.lengthM))) && cs.every(pieceKeysUnique) && corners.length >= 4 && sig(run('B2').r) === sig(R.B2.r);
  check('C corner frontage: corner lots carry two street frontages with a stable primary (longest), each frontage piece belongs to exactly one parcel', ok, `${corners.length} corner parcels in rectangle, trapezoid and concave; e.g. ${corners[0].frontages.map(f => `e${f.roadId} ${f.lengthM} m`).join(' + ')} (primary e${corners[0].primaryFrontage.roadId})`); }
{ const isl = F.noFrontageBlock(fx.F.graph); const r = P.generateParcels(isl, fx.F.graph, fx.F.graph.env, {}, { worldSeed: 6202 }); out.fixtures.D = { title: 'no street frontage: the island inside the lake of test F (refused by the block stage)', source: 'controlled geometry fixture', ...brief(r) };
  check('D no street frontage: 0 valid parcels, all land unallocated with the reason, no road invented', r.validParcels.length === 0 && r.streets.length === 0 && Math.abs(r.unallocatedArea - r.rasterBlockArea) < 1e-6 && r.unallocatedAreas.every(u => u.reasons.every(x => /no street frontage/.test(x.reason))), `island ${Math.round(isl.area)} m²: ${r.unallocatedArea} m² unallocated, boundary ${[...new Set(r.unallocatedAreas.flatMap(u => u.boundaryType))].join(', ')}`); }
{ const a = R.E1.r; const w = R.E2.r;
  check('E narrow block and wedge: invalid candidates refused with reasons, residual land recorded, no strip parcel kept', a.validParcels.length === 0 && a.rejectedCandidates.length > 0 && Math.abs(a.unallocatedArea - a.rasterBlockArea) < 1e-6 && w.rejectedCandidates.length > 0 && w.unallocatedArea > 0 && allValidChecks(w) && w.validParcels.every(p => p.parcelArea / p.estimatedDepth >= P.PARCEL_RULES.minMeanWidthM), `narrow: ${a.rejectedCandidates.length} refused (${[...new Set(a.rejectedCandidates.map(x => Object.entries(x.validation.checks).filter(([, ok]) => !ok).map(([k]) => k).join('+')))].join(', ')}), ${a.unallocatedArea} m² residual; wedge: ${w.validParcels.length} valid, ${w.rejectedCandidates.length} refused, ${w.unallocatedArea} m² residual`); }
{ const { r, g } = R.F;
  check('F water: no parcel enters water, water never used as frontage, the lake stays a hole', r.validParcels.length > 0 && r.validParcels.every(p => p.validation.wetSamples === 0 && p.frontages.every(f => g.edges.some(e => e.id === f.roadId))) && r.excludedArea > 0 && r.boundary.some(s => s.kind === 'environmental') && r.unallocatedAreas.some(u => u.boundaryType.includes('environmental')), `${r.validParcels.length} parcels, wet samples 0, shoreline samples ${r.validParcels.reduce((n, p) => n + p.validation.shorelineSamples, 0)}; lake ${Math.round(r.excludedArea)} m² excluded; ${Math.round(r.unallocatedArea)} m² unallocated along the shore`); }
{ const { r, g, b } = R.G; const line = g.cellEdgeX; const span = r.validParcels.filter(p => { const q = bbox(p.parcelPolygon); return q.x0 < line && q.x1 > line; });
  // Pure translation: the same block, roads and environment shifted by Δx across a cell edge (irregularity 0, so the cut jitter, which is keyed by position, cannot differ).
  const A = R.A; const L = Math.ceil(bbox(A.b.polygon).x0 / 1024) * 1024 + 1024; const dx = L - 70 - bbox(A.b.polygon).x0; const sh = p => ({ ...p, x: p.x + dx });
  const tb = { ...A.b, polygon: A.b.polygon.map(sh), boundary: A.b.boundary.map(sh), holes: (A.b.holes ?? []).map(h => h.map(sh)), holeBoundaries: (A.b.holeBoundaries ?? []).map(h => h.map(sh)) };
  const tg = { ...A.g, nodes: A.g.nodes.map(sh), edges: A.g.edges.map(e => ({ ...e, points: e.points.map(sh) })) }; const te = { point: (x, z) => A.g.env.point(x - dx, z), slopeDeg: (x, z) => A.g.env.slopeDeg(x - dx, z) };
  const r0 = P.generateParcels(A.b, A.g, A.g.env, { irregularity: 0 }, { worldSeed: 6202 }); const r1 = P.generateParcels(tb, tg, te, { irregularity: 0 }, { worldSeed: 6202 });
  const shape = (r, off) => r.validParcels.map(p => JSON.stringify(p.parcelPolygon.map(q => [Math.round((q.x - off) * 1000), Math.round(q.z * 1000)]))).sort();
  const same = JSON.stringify(shape(r0, 0)) === JSON.stringify(shape(r1, dx)); const across = r1.validParcels.filter(p => { const q = bbox(p.parcelPolygon); return q.x0 < L && q.x1 > L; }).length;
  check('G cross-chunk: a block across a 1024 m cell edge keeps whole parcels across the edge; the same block translated across an edge gives identical parcels; ids stable on re-run', span.length > 0 && sig(r) === sig(run('G').r) && same && across > 0 && withinBlock(r, b), `real loop across x = ${line}: ${span.length} parcel(s) span the edge; translation by ${dx} m across x = ${L}: ${r1.validParcels.length} parcels identical to the original (${across} span the edge)`); }

// 2. Real growth: parcels along the block ledger.
const real = {};
for (const s of SEEDS) {
  const c = G.simulate({ worldSeed: s }, BUDGET, { junctions: true }); const L = U.blockLedger(c); const PL = P.parcelLedger(c, L, G.replayGraph); real[s] = { c, L, PL };
  const results = [...PL.results.values()]; const committed = PL.parcels.filter(p => p.status === 'committed'); const conflicts = PL.parcels.filter(p => p.status === 'conflict');
  const finalValid = L.blocks.length; const subdivided = results.length; const cand = results.reduce((n, r) => n + r.validationSummary.candidates, 0); const rej = results.reduce((n, r) => n + r.rejectedCandidates.length, 0);
  const roadFrontage = results.reduce((n, r) => n + r.streets.reduce((m, x) => m + x.lengthM, 0), 0); const usedFrontage = results.reduce((n, r) => n + r.validParcels.reduce((m, p) => m + p.frontageLength, 0), 0);
  const invalidGeom = PL.parcels.filter(p => !p.validation.checks.simplePolygon).length; const ov = overlaps(PL.parcels);
  const reach = new Set(); { const adj = new Map(); for (const e of c.edges) for (const [u, v] of [[e.from, e.to], [e.to, e.from]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push([v, e.id]); } const seen = new Set([c.rootNodeId]); const st = [c.rootNodeId]; while (st.length) { const u = st.pop(); for (const [v, id] of adj.get(u) ?? []) { reach.add(id); if (!seen.has(v)) { seen.add(v); st.push(v); } } } }
  const again = P.parcelLedger(G.simulate({ worldSeed: s }, BUDGET, { junctions: true }), L, G.replayGraph);
  const stepsOk = PL.parcels.every(p => p.createdAtStep === L.all.find(b => b.blockId === p.parentBlockId)?.createdAtStep);
  const conflictsOk = conflicts.every(p => p.conflict?.byRoadIds?.length && L.all.some(b => b.supersededAtStep === p.conflict.step && (b.blockId === p.parentBlockId || p.parcelPolygon.filter(q => inside(b.polygon, q.x, q.z)).length > p.parcelPolygon.length / 2))); // the road of that step superseded the block the parcel lies in
  const missed = PL.parcels.filter(p => p.status === 'committed').filter(p => c.edges.some(e => e.step > p.createdAtStep && p.parcelPolygon.some(q => segNear(q.x, q.z, c.nodes[e.from], c.nodes[e.to]) < e.width / 2 - 0.75))).length; // independent check: no committed parcel lies under a later road band
  out.seeds[s] = { validBlocksFinal: finalValid, blocksEverRecorded: L.all.length, subdividedBlocks: subdivided, notResubdivided: PL.blocked, candidates: cand, validParcels: PL.parcels.length, committed: committed.length, conflicts: conflicts.map(p => ({ id: p.stableParcelId, ...p.conflict })), rejected: rej, frontageCoverage: Math.round((usedFrontage / roadFrontage) * 1000) / 1000, parcelArea: Math.round(results.reduce((n, r) => n + r.totalParcelArea, 0)), unallocatedArea: Math.round(results.reduce((n, r) => n + r.unallocatedArea, 0)), invalidGeometry: invalidGeom, overlaps: ov, events: PL.events, blocks: results.map(r => ({ ...brief(r), createdAtStep: r.step })) };
  check(`${s}: parcels on every subdivided real block; every committed parcel passes its six checks; no overlap; root-reachable access roads`, subdivided > 0 && PL.parcels.every(p => Object.values(p.validation.checks).every(Boolean)) && ov === 0 && PL.parcels.every(p => p.frontages.every(f => reach.has(f.roadId))) && results.every(r => r.validationSummary.areaPartitionM2 === 0), `${subdivided} of ${L.all.length} blocks subdivided → ${cand} candidates, ${PL.parcels.length} valid (${rej} refused); ${Math.round(results.reduce((n, r) => n + r.totalParcelArea, 0))} m² parcels, ${Math.round(results.reduce((n, r) => n + r.unallocatedArea, 0))} m² unallocated; frontage coverage ${out.seeds[s].frontageCoverage}`);
  check(`${s}: growth history: parcels created at the step of their block; supersessions never delete parcels (crossed ones marked "Urban Fabric Conflict / Requires Redevelopment"); deterministic ids`, stepsOk && conflictsOk && missed === 0 && JSON.stringify(again.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep])) === JSON.stringify(PL.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep])), `events ${PL.events.map(e => `${e.step}:+${e.created}${e.conflicts.length ? `/conflict ${e.conflicts.length}` : ''}`).join(' ')}; ${PL.blocked.length} child block(s) not re-subdivided; committed parcels under a later road band: ${missed}`);
}

// 3. Parameter sensitivity: one real block (largest subdivided block of seed 6202), same geometry, width × depth.
const sens = (() => { const { c, PL } = real[6202]; const list = [...PL.results.values()]; const idx = list.map((r, i) => [r.totalBlockArea, i]).sort((a, b) => b[0] - a[0])[0][1]; const r0 = list[idx]; const block = real[6202].L.all.find(b => b.blockId === r0.blockId); const graph = { cityId: c.cityId, rootNodeId: c.rootNodeId, nodes: c.nodes, edges: G.replayGraph(c, r0.step).edges };
  const rows = []; for (const depth of [20, 30, 45]) for (const width of [10, 15, 25]) { const r = P.generateParcels(block, graph, c.env, { preferredFrontageM: width, preferredDepthM: depth }, { worldSeed: 6202 }); const areas = r.validParcels.map(p => p.parcelArea).sort((a, b) => a - b); rows.push({ width, depth, blockId: r.blockId, parcels: areas.length, meanArea: Math.round(areas.reduce((s, a) => s + a, 0) / (areas.length || 1)), medianArea: Math.round(areas[Math.floor(areas.length / 2)] ?? 0), p10: Math.round(areas[Math.floor(areas.length * 0.1)] ?? 0), p90: Math.round(areas[Math.floor(areas.length * 0.9)] ?? 0), meanFrontage: Math.round((r.validParcels.reduce((s, p) => s + p.frontageLength, 0) / (areas.length || 1)) * 10) / 10, unallocatedShare: Math.round((r.unallocatedArea / r.rasterBlockArea) * 1000) / 1000, invalidRate: Math.round((r.validationSummary.rejected / (r.validationSummary.candidates || 1)) * 1000) / 1000 }); }
  return { blockIndex: idx, blockId: r0.blockId, blockArea: r0.totalBlockArea, rows }; })();
out.sensitivity = sens; const at = (w, d) => sens.rows.find(x => x.width === w && x.depth === d);
check('sensitivity (same real block, only width and depth change): narrower frontage → more parcels; deeper → less unallocated land; same block id in all 9 runs', at(10, 30).parcels > at(15, 30).parcels && at(15, 30).parcels > at(25, 30).parcels && at(15, 20).unallocatedShare >= at(15, 30).unallocatedShare && at(15, 30).unallocatedShare >= at(15, 45).unallocatedShare && new Set(sens.rows.map(x => x.blockId)).size === 1, `block ${sens.blockId} (${Math.round(sens.blockArea)} m²): parcels at depth 30 = ${[10, 15, 25].map(w => at(w, 30).parcels).join(' / ')} for width 10 / 15 / 25; unallocated at width 15 = ${[20, 30, 45].map(d => `${Math.round(at(15, d).unallocatedShare * 100)} %`).join(' / ')} for depth 20 / 30 / 45`);

// 4. Browser: Chrome = Node, real clicks, evidence screenshots.
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4233; const base = `http://${host}:${port}/experiments/p01-road-to-plot/parcels.html`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const open = async qs => { await page.goto(`${base}?${qs}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p01p?.ready || window.__p01p?.error, null, { timeout: 300000 }); const err = await page.evaluate(() => window.__p01p.error); if (err) throw new Error(err); };
    const shot = async (name, sel, caption) => { await page.waitForTimeout(300); await page.evaluate(() => scrollTo(0, 0)); const box = await page.locator(sel).boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    await open(`case=seed6202&block=${sens.blockIndex}&stage=1`);
    // Chrome = Node on the three seeds and the fixtures.
    const nodeIds = { ...Object.fromEntries(SEEDS.map(s => [`seed${s}`, real[s].PL.parcels.map(p => [p.stableParcelId, p.status, p.createdAtStep]).sort()])), ...Object.fromEntries(['A', 'B1', 'B2', 'B3', 'E1', 'E2', 'F', 'G'].map(k => [k, R[k].r.validParcels.map(p => [p.stableParcelId, 'committed', null]).sort()])) };
    const chrome = {}; for (const id of Object.keys(nodeIds)) chrome[id] = await page.evaluate(i => window.__p01p.summary(i).parcels, id);
    const diff = Object.keys(nodeIds).filter(id => JSON.stringify(chrome[id]) !== JSON.stringify(nodeIds[id]));
    check('Chrome generates the same parcels (ids, status, creation step) as Node on the three seeds and eight fixtures', !diff.length, diff.length ? `differs: ${diff.join(', ')}` : Object.keys(nodeIds).map(id => `${id} ${nodeIds[id].length}`).join(', '));
    // Six stages of one real block, real clicks on the stage buttons, same camera.
    const names = ['1-block', '2-frontage', '3-guides', '4-candidates', '5-validation', '6-parcels']; const seen = [];
    for (let k = 1; k <= 6; k += 1) { await page.locator(`#stages button[data-stage="${k}"]`).click(); await page.waitForTimeout(200); seen.push(await page.evaluate(() => window.__p01p.stage())); await shot(`p01-02a-stage${names[k - 1]}.png`, '#view', `real P00b growth output, seed 6202, block ${sens.blockId} (created at step ${[...real[6202].PL.results.values()][sens.blockIndex].step}), stage ${k}; parameters: width 15 m, depth 30 m, irregularity 0.2, minimum area 90 m²`); }
    check('real clicks on the six stage buttons show the six stages of the same real block', JSON.stringify(seen) === '[1,2,3,4,5,6]', seen.join(' → '));
    // Real click on a parcel opens its record.
    const target = [...real[6202].PL.results.values()][sens.blockIndex].validParcels.find(p => p.corner) ?? [...real[6202].PL.results.values()][sens.blockIndex].validParcels[0];
    const pt = await page.evaluate(id => window.__p01p.pointPx(id), target.stableParcelId); await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(300);
    const picked = await page.evaluate(() => window.__p01p.picked); const text = await page.evaluate(() => window.__p01p.pickText ?? '');
    check('real click on a parcel opens its record (id, parent block, road, area, frontage, depth, city, parameters, step, validation)', picked === target.stableParcelId && ['parcel id', 'parent block', 'related road', 'area', 'frontage', 'depth', 'city', 'subdivision parameters', 'generation step', 'validation'].every(k => text.includes(k)), text.split('\n').slice(1, 5).join(' / '));
    await shot('p01-02a-parcel-inspector.png', 'main', `seed 6202: real click on parcel ${target.stableParcelId}`);
    // City views of the three seeds and the fixtures, chosen with the real case selector.
    for (const s of SEEDS) { await page.selectOption('#case', `seed${s}`); await page.waitForFunction(() => window.__p01p.caseId().startsWith('seed')); await page.locator('#stages button[data-stage="6"]').click(); if ((await page.locator('#zoom').textContent()).includes('City')) await page.locator('#zoom').click(); await shot(`p01-02a-seed${s}-parcels.png`, '#view', `real P00b growth output, seed ${s}, 40 decisions, junctions on: committed parcels (pink: Urban Fabric Conflict / Requires Redevelopment)`); }
    await page.locator('#zoom').click();
    for (const [k, stage, name, cap] of [['B1', 6, 'irregular-fixture', 'controlled geometry fixture B: irregular loop with a dead-end road inside'], ['B3', 5, 'concave-fixture', 'controlled geometry fixture B: concave (L-shaped) block, validation stage'], ['E2', 5, 'wedge-fixture', 'controlled geometry fixture E: narrow wedge, refused candidates (red) and residual land (hatched)'], ['F', 5, 'water-fixture', 'controlled geometry fixture F: block around a lake; parcels stop at the road-fronting depth, the shore land stays unallocated'], ['G', 6, 'cross-chunk-fixture', 'controlled geometry fixture G: block across the 1024 m storage-cell edge (dashed); parcels are not cut by it']]) {
      await page.selectOption('#case', k); await page.waitForFunction(i => window.__p01p.caseId() === i, k); await page.locator(`#stages button[data-stage="${stage}"]`).click(); await shot(`p01-02a-${name}.png`, '#view', cap); }
    await open(`case=seed6202&block=${sens.blockIndex}&board=sensitivity`);
    const board = await page.evaluate(() => window.__p01p.board);
    check('parameter board in Chrome equals the Node sensitivity runs', JSON.stringify(board.runs.map(r => [r.width, r.depth, r.parcels, r.unallocatedShare])) === JSON.stringify(sens.rows.map(r => [r.width, r.depth, r.parcels, r.unallocatedShare])), board.runs.map(r => `${r.width}/${r.depth}: ${r.parcels}`).join(', '));
    await shot('p01-02a-parameter-comparison.png', '#board', `same real block (seed 6202, ${sens.blockId}), same frame, roads as at the step that created the block; columns: preferred frontage 10 / 15 / 25 m; rows: preferred depth 20 / 30 / 45 m`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(path.join(root, 'experiments/p01-road-to-plot/evidence/frontage-parcels.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
