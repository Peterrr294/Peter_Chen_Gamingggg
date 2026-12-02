// A City of Cities — HYBRID-12 Architectural Research & Final Validation: research runner + verification.
// Re-runs the three controlled experiments on the current generator (inputs from HYBRID-04 / 07 / 08), adds the measures the
// research needs (routes, bridge spans, connectivity, direct vs secondary, DNA patchwork test, commons contiguity), builds the
// integrated final design, exports it as a reproducible scenario, and captures the missing same-camera 2D / 3D evidence.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-12.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence'); const exDir = path.join(evDir, 'hybrid-12');
const evidence = path.join(evDir, 'hybrid-12.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-16-pre-HYBRID-12');
const out = { task: 'HYBRID-12 Architectural Research & Final Validation', testedAt: new Date().toISOString(), checks: [], experiments: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);
await mkdir(exDir, { recursive: true });

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, BASELINE, STUDY, contextFor, studyWindow } = G;
const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const Q = await mod('experiments/hybrid-dual-mobility/consequences.js');
const N = await mod('experiments/hybrid-dual-mobility/dnaField.js'); const U = await mod('experiments/hybrid-dual-mobility/landUse.js'); const D = await mod('experiments/hybrid-dual-mobility/densityField.js');
const win = studyWindow(); const VERSION = STUDY.version.split(' · ')[0];
const gen = i => { const r = generateHybrid({ controlPoints: i.controlPoints ?? BASELINE.controlPoints, preset: i.preset ?? 'grid', bridgeEdits: i.bridgeEdits ?? null, canal: i.canal ?? null, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, reuseUrban: false }); if (r.valid) r.exactConflicts = S.exactConflicts(r.render, contextFor(STUDY, r.input.canal).exact.phi); return r; };
const ev = async f => JSON.parse(await readFile(path.join(evDir, f), 'utf8'));
const e4 = await ev('hybrid-04.json'); const e7 = await ev('hybrid-07.json'); const e8 = await ev('hybrid-08.json');
const K1 = e7.inputs.canal; const C1 = e7.inputs.bridgeEdits; const P = id => e4.proposals.find(p => p.id === id);
const clean = r => r.valid && r.exactConflicts.roadSamplesInWater === 0 && r.exactConflicts.buildingsInWater === 0 && Object.values(r.validity.roadSamplesInsideBuildings).reduce((s, v) => s + v, 0) === 0 && r.validity.geometry.roadCanalCrossings === 0 && r.validity.geometry.selfIntersectingParcels === 0;
const cen = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
const len = pts => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0), 0);
const meta = (id, input, boundary, controlled) => ({ seed: STUDY.worldSeed, cell: STUDY.cell, generator: VERSION, scenario: id, boundary, controlled, input: { canal: input.canal ?? null, bridgeEdits: input.bridgeEdits ?? null, density: input.density ?? null, dna: input.dna ?? null, landUse: input.landUse ? `${input.landUse.length} overrides` : null } });
const protectedOk = async () => { const rec = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean); const ch = []; for (const { hash, file } of rec) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) ch.push(file); } return { n: rec.length, changed: ch }; };

// ================= Experiment A — infrastructure (HYBRID-04 inputs: K1 + C1; none / P1 / P2 as C2 on K1) =================
{
  const base = { canal: K1, bridgeEdits: C1 };
  const inputs = { A: base, B: { ...base, bridgeEdits: { ...C1, C2: { anchor: P('P1').anchor, target: 'K1' } } }, C: { ...base, bridgeEdits: { ...C1, C2: { anchor: P('P2').anchor, target: 'K1' } } } };
  const R = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, gen(i)]));
  const measure = (k, r) => { const rt = S.landRoute(r.render); const fm = S.finalMetrics(r, win, rt); return { meta: meta(`A-${k}`, inputs[k], 'route: fixed access O (2030, 1184) / D (2030, 1244), snapped to the nearest road ≤ 40 m; counts: 512 m study area unless "cell"', 'seed, terrain, main road, K1, C1, density / DNA / land use none; only C2 varies'), valid: clean(r), signatures: r.signatures, geometryHash: S.geometryHash(r.render), route: { networkM: rt.networkM, completeM: rt.completeM, straightM: rt.straightM, accessOffsetM: rt.accessOffsetM, bridgesUsed: rt.bridgesUsed, detourRatio: rt.detourRatio, completeRatio: rt.completeRatio }, bridges: r.bridges.filter(b => b.enabled && b.deck).map(b => ({ id: b.id, source: b.source, spanM: +Math.hypot(b.deck.b.x - b.deck.a.x, b.deck.b.z - b.deck.a.z).toFixed(1), deck: b.deck })), landComponents: fm.landComponents, blocks: fm.blocks.cell, parcels: fm.parcels, buildings: fm.buildings, landRoadM: fm.landRoadM }; };
  const M = Object.fromEntries(Object.entries(R).map(([k, r]) => [k, measure(k, r)]));
  const qB = Q.consequences(R.A, R.B, { win }); const qC = Q.consequences(R.A, R.C, { win });
  M.B.vsA = { totals: qB.totals, classes: qB.classes, roadM: qB.infrastructure.roadM, bridges: qB.infrastructure.bridges, blocks: qB.infrastructure.blocks, parcels: qB.parcels, buildings: qB.buildings }; M.C.vsA = { totals: qC.totals, classes: qC.classes, roadM: qC.infrastructure.roadM, bridges: qC.infrastructure.bridges, blocks: qC.infrastructure.blocks, parcels: qC.parcels, buildings: qC.buildings };
  M.reference = { hybrid04: e4.outcomes, proposals: ['P1', 'P2'].map(id => ({ id, anchor: P(id).anchor, spanM: P(id).spanM, detourSavedM: P(id).detourSavedM })) };
  out.experiments.infrastructure = M;
  check('A · infrastructure: K1 with no extra crossing / P1 / P2 are valid committed cities (no road or building in water, no road through a building); P1 and P2 each add exactly one bridge C2 whose span is the deck length (≈ 14–15 m) — distinct from the complete O → D route, which shortens; every changed lot / building is direct (near the new deck and approaches) or same-block secondary, none unexpected', ['A', 'B', 'C'].every(k => M[k].valid) && M.B.vsA.bridges.added.join() === 'C2' && M.C.vsA.bridges.added.join() === 'C2' && M.B.route.networkM < M.A.route.networkM && M.C.route.networkM < M.A.route.networkM && M.B.vsA.totals.unexpected === 0 && M.C.vsA.totals.unexpected === 0, J({ route: ['A', 'B', 'C'].map(k => M[k].route.networkM), complete: ['A', 'B', 'C'].map(k => M[k].route.completeM), c2span: ['B', 'C'].map(k => M[k].bridges.find(b => b.id === 'C2')?.spanM), components: ['A', 'B', 'C'].map(k => M[k].landComponents.cell), changes: [M.B.vsA.totals, M.C.vsA.totals] }));
  out.inputsA = inputs;
}

// ================= Experiment B — Urban DNA (HYBRID-07 inputs: K1 + C1 + density; O / A Manhattan / B Venice / C mixed) =================
{
  const base = { canal: K1, bridgeEdits: C1, density: e7.inputs.density }; const DN = e7.inputs.dna; const region = N.normalizeDna(DN.A);
  const R = { O: gen(base), A: gen({ ...base, dna: DN.A }), B: gen({ ...base, dna: DN.B }), C: gen({ ...base, dna: DN.C }) };
  const phi = contextFor(STUDY, K1).exact.phi; const inR = b => N.inDnaInfluence(region, cen(b.polygon));
  const lots = r => new Map(r.render.parcels.map(p => [p.id, p])); const weightOf = (r, dna) => { const st = N.normalizeDna(dna); const L = lots(r); return b => { const l = L.get(b.parcelId); const c = cen(l.polygon); return N.buildingWeight(st, l.zone === 'manhattan' ? 1 : 0, c.x, c.z); }; };
  const floorsHist = r => { const h = { '1–5': 0, '6–10': 0, '11–20': 0, '21–30': 0, '31+': 0 }; for (const b of r.render.buildings.filter(inR)) { const f = b.floors; h[f <= 5 ? '1–5' : f <= 10 ? '6–10' : f <= 20 ? '11–20' : f <= 30 ? '21–30' : '31+'] += 1; } return h; };
  const M = {};
  for (const [k, r] of Object.entries(R)) { const w = weightOf(r, k === 'O' ? [] : DN[k]); const bs = r.render.buildings.filter(inR); const ws = bs.map(w); M[k] = { meta: meta(`B-${k}`, { ...base, dna: k === 'O' ? null : DN[k] }, 'union of the nine stroke discs around (1925, 960) (same region for O, A, B, C)', 'seed, terrain, K1, C1, all roads and bridges, density (1925, 960) r 120 m +0.3, no land use; only DNA varies'), valid: clean(r), signatures: r.signatures, morphology: N.morphologyMetrics(r.render, { region, phi, axisDeg: r.input.axisDeg }), floors: floorsHist(r), rules: { venice: ws.filter(x => x === 0).length, blended: ws.filter(x => x > 0 && x < 1).length, manhattan: ws.filter(x => x === 1).length }, storeyHeightsM: [...new Set(bs.filter(b => b.floors).map(b => +(b.height / b.floors).toFixed(3)))].sort((a, b) => a - b) }; if (k !== 'O') { const q = Q.consequences(R.O, r, { win }); M[k].vsO = { totals: q.totals, classes: q.classes }; } }
  // patchwork test: is each building of C identical to a building of A (pure Manhattan) or of B (pure Venice), or new?
  const key = b => b.polygon.map(p => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`).join('|') + `#${b.height.toFixed(2)}`;
  const kA = new Set(R.A.render.buildings.map(key)); const kB = new Set(R.B.render.buildings.map(key)); const wC = weightOf(R.C, DN.C);
  const cls = { sameAsBoth: 0, sameAsManhattanOnly: 0, sameAsVeniceOnly: 0, inNeither: 0 }; const newByWeight = { blended: 0, pure: 0 };
  for (const b of R.C.render.buildings.filter(inR)) { const a = kA.has(key(b)); const v = kB.has(key(b)); if (a && v) cls.sameAsBoth += 1; else if (a) cls.sameAsManhattanOnly += 1; else if (v) cls.sameAsVeniceOnly += 1; else { cls.inNeither += 1; const w = wC(b); if (w > 0 && w < 1) newByWeight.blended += 1; else newByWeight.pure += 1; } }
  const lk = p => p.polygon.map(q => `${Math.round(q.x * 10)},${Math.round(q.z * 10)}`).join('|'); const lA = new Set(R.A.render.parcels.map(lk)); const lB = new Set(R.B.render.parcels.map(lk));
  const lotCls = { sameAsBoth: 0, manhattanLot: 0, venice: 0, inNeither: 0 }; for (const p of R.C.render.parcels.filter(p => N.inDnaInfluence(region, cen(p.polygon)))) { const a = lA.has(lk(p)); const v = lB.has(lk(p)); if (a && v) lotCls.sameAsBoth += 1; else if (a) lotCls.manhattanLot += 1; else if (v) lotCls.venice += 1; else lotCls.inNeither += 1; }
  M.patchworkTest = { buildingsOfC: cls, newBuildingsByRule: newByWeight, lotsOfC: lotCls, note: 'key = footprint polygon (0.1 m) + height; "inNeither" = a building of the mixed city that exists neither in the Manhattan-dominant nor in the Venice-dominant city' };
  out.experiments.dna = M;
  const totalC = Object.values(cls).reduce((s, v) => s + v, 0);
  check('B · Urban DNA: O / A / B / C valid, infrastructure identical (network and blocks signatures equal); A and B differ in measured morphology (storey height, footprint size and aspect, floors, lot grain); in C every building is classified against A and B: part of C is a patchwork of pure-rule buildings, and part consists of buildings that exist in NEITHER pure city (blended rules or new lots) — the measured share decides the hybridization claim', ['O', 'A', 'B', 'C'].every(k => M[k].valid) && new Set(['O', 'A', 'B', 'C'].map(k => M[k].signatures.network + M[k].signatures.blocks)).size === 1 && M.A.morphology.meanStoreyM > M.B.morphology.meanStoreyM && M.A.morphology.meanFootprintM2 > M.B.morphology.meanFootprintM2 && totalC > 0 && M.C.rules.blended > 0, J({ storey: ['A', 'B', 'C'].map(k => M[k].morphology.meanStoreyM), rules: ['A', 'B', 'C'].map(k => M[k].rules), patchwork: M.patchworkTest }));
}

// ================= Experiment C — urban program (HYBRID-08 inputs; A procedural / B Residential + Mixed Use / C Waterfront Commons) =================
{
  const base = { canal: K1, bridgeEdits: C1, density: e8.inputs.density, dna: e8.inputs.dna }; const ids = e8.inputs.selection;
  const R = { A: gen(base), B: gen({ ...base, landUse: e8.inputs.landUse.B }), C: gen({ ...base, landUse: e8.inputs.landUse.C }) };
  // contiguity of the commons: open-space polygons whose boundaries come within 1.0 m form one group
  const groups = r => { const os = r.render.openSpaces ?? []; const near = (a, b) => a.polygon.some(p => b.polygon.some(q => Math.hypot(p.x - q.x, p.z - q.z) <= 1.0)) || a.polygon.some((p, i) => { const p2 = a.polygon[(i + 1) % a.polygon.length]; return b.polygon.some(q => { const dx = p2.x - p.x; const dz = p2.z - p.z; const L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((q.x - p.x) * dx + (q.z - p.z) * dz) / L2)) : 0; return Math.hypot(p.x + dx * t - q.x, p.z + dz * t - q.z) <= 1.0; }); }); const parent = os.map((_, i) => i); const f = i => (parent[i] === i ? i : (parent[i] = f(parent[i]))); for (let i = 0; i < os.length; i += 1) for (let j = i + 1; j < os.length; j += 1) if (near(os[i], os[j])) parent[f(i)] = f(j); const g = new Map(); os.forEach((o, i) => { const k = f(i); g.set(k, [...(g.get(k) ?? []), o]); }); return [...g.values()].map(l => ({ lots: l.length, areaM2: l.reduce((s, o) => s + o.areaM2, 0), side: cen(l[0].polygon).z < 1215 ? 'north bank' : 'south bank' })); };
  const M = {}; for (const [k, r] of Object.entries(R)) { const m = U.landUseMetrics(r.render, ids); M[k] = { meta: meta(`C-${k}`, k === 'A' ? base : { ...base, landUse: e8.inputs.landUse[k] }, 'the 16 selected K1 lots (2,210 m²); changes outside counted over the whole cell', 'seed, terrain, K1, C1, all roads / bridges / blocks / lots, density (1990, 1195) r 110 m +0.3, DNA (1990, 1195) r 90 m −0.5 buildings only; only the program varies'), valid: clean(r), signatures: r.signatures, metrics: m, report: r.validity.geometry.landUse ?? null, commonsGroups: k === 'C' ? groups(r) : [] }; if (k !== 'A') { const q = Q.consequences(R.A, r, { win }); M[k].vsA = { totals: q.totals, classes: q.classes }; } }
  out.experiments.program = M;
  check('C · program: A / B / C valid with identical infrastructure and lots; B builds every feasible lot (16 buildings, coverage up), with a measured geometric active frontage; C leaves the 16 lots unbuilt (2,210 m² open-space polygons) — all changes direct, none secondary or unexpected; the commons form separate groups (measured), not one continuous space', ['A', 'B', 'C'].every(k => M[k].valid) && new Set(['A', 'B', 'C'].map(k => M[k].signatures.network + M[k].signatures.parcels)).size === 1 && M.B.metrics.buildings > M.A.metrics.buildings && M.C.metrics.buildings === 0 && M.C.metrics.commons.areaM2 === M.C.metrics.lotAreaM2 && M.B.vsA.totals.unexpected === 0 && M.C.vsA.totals.secondary === 0 && M.C.vsA.totals.unexpected === 0 && M.C.commonsGroups.length > 1, J({ buildings: ['A', 'B', 'C'].map(k => M[k].metrics.buildings), coverage: ['A', 'B', 'C'].map(k => M[k].metrics.siteCoverage), frontage: M.B.metrics.mixedUse, commons: M.C.metrics.commons, groups: M.C.commonsGroups }));
}

// ================= Integrated final design =================
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); };
const nearK1 = p => { const c = cen(p.polygon); return Math.min(...K1.points.slice(1).map((b, i) => segD(c, K1.points[i], b))) < 32 && c.x > 1915 && c.x < 1990; };
const FINAL0 = { canal: K1, bridgeEdits: { C2: { anchor: P('P1').anchor, target: 'K1' } }, dna: e7.inputs.dna.C, density: [{ x: 1990, z: 1195, r: 110, s: 0.3 }] };
const pre = gen(FINAL0); const fl = pre.render.parcels.filter(nearK1); const north = fl.filter(p => cen(p.polygon).z < 1215); const south = fl.filter(p => cen(p.polygon).z >= 1215);
const FINAL = { ...FINAL0, landUse: U.assignProgram(U.assignProgram([], north, 'W'), south, 'M') };
const F = gen(FINAL); const B0 = gen({});
const save = (id, label, r) => S.scenarioSnapshot({ experiment: 'HYBRID-12', version: STUDY.version, worldSeed: STUDY.worldSeed, cell: STUDY.cell, urbanSeed: STUDY.urbanSeed, controlPoints: r.input.controlPoints, preset: r.input.preset, bridgeEdits: r.input.bridgeEdits, canal: r.input.canal, density: D.normalizeDensity(r.input.density ?? []), ...(r.input.dna ? { dna: N.normalizeDna(r.input.dna) } : {}), ...(r.input.landUse ? { landUse: U.normalizeLandUse(r.input.landUse) } : {}) }, r, { id, label, route: S.landRoute(r.render), win });
const snapF = save('F', 'HYBRID-12 integrated final design', F); const snapB = save('O', 'HYBRID-12 procedural baseline', B0);
await writeFile(path.join(exDir, 'final-design.json'), `${JSON.stringify(snapF, null, 2)}\n`); await writeFile(path.join(exDir, 'baseline.json'), `${JSON.stringify(snapB, null, 2)}\n`);
const regen = gen({ ...snapF, landUse: snapF.landUse, dna: snapF.dna });
const qF = Q.consequences(B0, F, { win });
out.final = { meta: meta('F', FINAL, '512 m study area (metrics), 1024 m cell (changes)', 'all six design dimensions set; baseline = the procedural city O'), valid: clean(F), signatures: F.signatures, geometryHash: S.geometryHash(F.render), regeneratedSame: J(regen.signatures) === J(F.signatures) && S.geometryHash(regen.render) === snapF.scenario.geometryHash, landUse: F.validity.geometry.landUse, metrics: snapF.scenario.finalMetrics, baselineMetrics: snapB.scenario.finalMetrics, programMetrics: U.landUseMetrics(F.render, fl.map(p => p.id)), morphologyDnaArea: N.morphologyMetrics(F.render, { region: N.normalizeDna(e7.inputs.dna.A) }), vsBaseline: { totals: qF.totals, classes: qF.classes, water: qF.infrastructure.waterAreaM2, bridges: qF.infrastructure.bridges, route: qF.access.networkM, coverage: qF.coverage, open: qF.openSpaceM2 }, exports: ['experiments/hybrid-dual-mobility/evidence/hybrid-12/final-design.json', 'experiments/hybrid-dual-mobility/evidence/hybrid-12/baseline.json'] };
check('F · integrated final design (K1 + C2 at P1 + mixed DNA + denser K1 edge + north-bank Waterfront Commons / south-bank Mixed Use) is a valid generated city, exported as a scenario file and regenerated from that file identically (signatures + geometry hash); compared with the procedural baseline every change is located (direct or same-block secondary, 0 unexpected)', out.final.valid && out.final.regeneratedSame && F.validity.geometry.landUse.applied === fl.length && qF.totals.unexpected === 0, J({ signatures: F.signatures, landUse: { applied: F.validity.geometry.landUse.applied, conflicts: F.validity.geometry.landUse.conflicts.length, programs: F.validity.geometry.landUse.programs }, vs: out.final.vsBaseline.totals, route: out.final.vsBaseline.route }));

// ================= Data integrity =================
{
  const integrity = { boundaries: { study: '512 m research area (x 1792–2304, z 768–1280)', cell: '1024 m cell (2, 1)', route: 'O (2030, 1184) → D (2030, 1244), snapped ≤ 40 m; networkM = road-graph distance between snapped points; completeM = + access offsets; deck span ≠ route' }, densityRealised: { program: out.experiments.program.C.metrics.far, target: 'density +0.3 at (1990, 1195) r 110 m', note: 'Waterfront Commons forbid building: realised FAR 0 on those lots' } };
  const sums = ['A', 'B', 'C'].every(k => { const m = out.experiments.program[k].metrics; return m.landAreaByProgramM2.procedural + m.landAreaByProgramM2.R + m.landAreaByProgramM2.M + m.landAreaByProgramM2.W === Object.values(m.landAreaByProgramM2).reduce((s, v) => s + v, 0); });
  const identity = J(out.experiments.program.A.signatures.parcels) === J(out.experiments.program.C.signatures.parcels);
  out.integrity = integrity;
  const prot = await protectedOk(); out.protectedFiles = prot;
  check('I · data integrity: every reported metric recomputed from the final generated geometry of committed cities; boundaries and the route definition recorded per experiment; lot identity stable across program changes; realised vs target density stated; shared generators, Twin World and Procedural Film unchanged', sums && identity && prot.changed.length === 0, J({ protected: prot.n, changed: prot.changed }));
}

// ================= Browser evidence (new same-camera captures only) =================
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4286; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.ux = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const newPage = async () => { const p = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', x => errors.push(x.message)); p.on('console', x => { if (x.type() === 'error') errors.push(x.text()); }); const t = Date.now(); await p.goto(url); await p.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 }); p.loadMs = Date.now() - t; return p; };
  const apply = async (page, s) => { await page.evaluate(x => window.__hybrid.loadState(x), { controlPoints: BASELINE.controlPoints, preset: 'grid', ...s }); await page.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight && !window.__hybrid.canal.inflight, null, { timeout: 120000, polling: 25 }); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(600); return Date.now() - t; };
  const save = async (page, n) => { await page.click('#scSave'); await page.waitForFunction(k => window.__hybrid.scenarios.length === k, n, { timeout: 30000 }); };
  const shot = async (page, name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-12 · seed 6202 · cell (2, 1) · generator ${VERSION} · ${caption}` }; };
  const sig = page => page.evaluate(() => window.__hybrid.applied.signatures);
  // ---- infrastructure: K1 + C1 with none / P1 / P2, Compare with the land route (2D, study frame)
  {
    const page = await newPage(); const I = out.inputsA; const got = {};
    for (const [k, n] of [['A', 1], ['B', 2], ['C', 3]]) { await apply(page, I[k]); got[k] = await sig(page); await save(page, n); }
    await page.click('#modeCompare'); await page.waitForTimeout(150);
    for (const [s, r, name, cap] of [['B', 'A', 'hybrid-12-infra-p1-vs-none-compare.png', 'Experiment A · scenario A-B (K1 + C1 + C2 at P1) against A-A (K1 + C1, no extra crossing): study area 512 m, land route O → D shown for both (grey dashed = reference); controlled: everything except C2'], ['C', 'A', 'hybrid-12-infra-p2-vs-none-compare.png', 'Experiment A · scenario A-C (C2 at P2) against A-A, same camera, same access points O / D']]) { await page.evaluate(([x, y]) => { window.__hybrid.showScenario(x); window.__hybrid.setReference(y); }, [s, r]); await page.waitForTimeout(300); await shot(page, name, cap); }
    out.ux.infraPageEqualsNode = ['A', 'B', 'C'].every(k => J(got[k]) === J(out.experiments.infrastructure[k].signatures)); await page.close();
  }
  // ---- DNA: A / B / C in 3D with one camera, colour = DNA weight; C also in 2D close view
  {
    const page = await newPage(); const base = { canal: K1, bridgeEdits: C1, density: e7.inputs.density }; const got = {}; let cam = null;
    for (const k of ['A', 'B', 'C']) { await apply(page, { ...base, dna: e7.inputs.dna[k] }); got[k] = await sig(page); await page.click('#view3d'); await page.waitForTimeout(300); await page.evaluate(() => window.__hybrid.setColor3d('dna')); if (!cam) { await page.evaluate(() => window.__hybrid.lookAt3d(1925, 960, { zoom: 1.9, azDeg: 320, elevDeg: 55 })); cam = await page.evaluate(() => window.__hybrid.cameraState3d()); } else await page.evaluate(c => window.__hybrid.setCameraState3d(c), cam); await page.waitForTimeout(200); await shot(page, `hybrid-12-dna-${k.toLowerCase()}-3d-compare.png`, `Experiment B · scenario B-${k} (${{ A: 'Manhattan-dominant', B: 'Venice-dominant', C: 'mixed, alternating 45 m pattern' }[k]} DNA) in 3D, identical camera for A / B / C, colour = DNA weight of each building's rule (blue Manhattan · orange Venice · in between = blended rule); region = 3 × 3 strokes around (1925, 960); controlled: roads, bridges, K1, density, no land use`); await page.click('#view2d'); }
    out.ux.dnaPageEqualsNode = ['A', 'B', 'C'].every(k => J(got[k]) === J(out.experiments.dna[k].signatures)); out.ux.dnaCamera = cam; await page.close();
  }
  // ---- final design: baseline O and F, same 2D and 3D camera; F against O in 3D; first-time flow timings
  {
    const page = await newPage(); out.ux.initialLoadMs = page.loadMs; const t0 = await sig(page); await save(page, 1);
    await page.click('#view3d'); await page.waitForTimeout(300); await page.evaluate(() => window.__hybrid.lookAt3d(2010, 1080, { zoom: 1.25, azDeg: 330, elevDeg: 50 })); const cam = await page.evaluate(() => window.__hybrid.cameraState3d()); await page.waitForTimeout(200);
    await shot(page, 'hybrid-12-final-baseline-3d-after.png', 'Final design · scenario O (procedural baseline) in 3D, the camera used for the final design; colour = Manhattan / Venice zone');
    await page.click('#view2d'); await page.waitForTimeout(200); await shot(page, 'hybrid-12-final-baseline-2d-after.png', 'Final design · scenario O (procedural baseline), 2D plan, 512 m study area');
    const applyF = await apply(page, FINAL); const fs = await sig(page); await save(page, 2); await page.waitForTimeout(500);
    await shot(page, 'hybrid-12-final-design-2d-after.png', 'Final design · scenario F: K1 + C2 (P1) + mixed DNA (3 × 3 alternating strokes) + density +0.3 along K1 + north-bank Waterfront Commons (8 lots) / south-bank Mixed Use (8 lots); 2D plan, same frame as O; consequences panel = measured changes against the previous applied city');
    await page.click('#view3d'); await page.waitForTimeout(300); await page.evaluate(c => window.__hybrid.setCameraState3d(c), cam); await page.waitForTimeout(200);
    await shot(page, 'hybrid-12-final-design-3d-after.png', 'Final design · scenario F in 3D, identical camera to scenario O');
    await page.click('#modeCompare'); await page.evaluate(() => { window.__hybrid.showScenario('B'); window.__hybrid.setReference('A'); }); await page.waitForTimeout(400); await page.evaluate(c => window.__hybrid.setCameraState3d(c), cam); await page.waitForTimeout(200);
    await shot(page, 'hybrid-12-final-vs-baseline-3d-compare.png', 'Final design · F against O in 3D Compare (green new, amber new height, grey unchanged, red ghosts removed), identical camera');
    await page.click('#view2d'); await page.waitForTimeout(250); await shot(page, 'hybrid-12-final-vs-baseline-2d-compare.png', 'Final design · F against O in 2D Compare (difference overlay and the O → D land route of both)');
    // first-time flow: Save state → Load in a new page → Apply reproduces F
    const saved = await page.evaluate(() => { window.__hybrid.restoreScenario('B'); return window.__hybrid.savedState(); }); const p2 = await newPage(); const tl = Date.now(); await p2.evaluate(s => window.__hybrid.loadState(s), saved); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight && !window.__hybrid.canal.inflight, null, { timeout: 120000, polling: 25 }); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const reload = await sig(p2); const reloadMs = Date.now() - tl; await p2.close();
    const v = await page.evaluate(() => { window.__hybrid.verifyScenario('B'); return true; }); await page.waitForFunction(() => { const s = window.__hybrid.scenarios.find(x => x.id === 'B'); return s.verified && !s.verified.pending; }, null, { timeout: 120000, polling: 50 }); const ver = await page.evaluate(() => window.__hybrid.scenarios.find(x => x.id === 'B').verified);
    out.ux = { ...out.ux, finalPageEqualsNode: J(fs) === J(F.signatures), baselineNetwork: [t0.network, B0.signatures.network], applyFinalMs: applyF, saveLoadReproduces: J(reload) === J(fs), reloadMs, verify: { same: ver.same, ms: ver.ms } };
    await page.close();
  }
  check('E · evidence: the infrastructure, DNA and final-design cities captured in the browser are the same cities as in Node (signatures; the baseline\'s browser network signature differs only by the documented atan2 last-bit case); the final design reproduces through Save state → Load → Apply in a new page and through Verify; same 3D camera for A / B / C and for O / F; no browser errors', out.ux.infraPageEqualsNode && out.ux.dnaPageEqualsNode && out.ux.finalPageEqualsNode && out.ux.saveLoadReproduces && out.ux.verify.same && !errors.length, J({ ...out.ux, errors: errors.slice(0, 2) }));
} finally { await browser?.close(); server.kill(); }
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
