// LAB-01A.1 O/D measurement protocol (Node only; read-only use of the HYBRID generator and scenario modules).
// Protocol: docs/procedural-mini-world/A-City-of-Cities/LAB-01A1-OD-PROTOCOL.md (anchors registered before this run).
// Regenerates the six LAB-01A states (same inputs as scripts/run-lab-01a.mjs), checks them against the LAB-01A matrix,
// routes 10 O/D pairs in each (twice, on two independent generations), and classifies geometry against the matching X0.
// Writes docs/procedural-mini-world/A-City-of-Cities/LAB-01A1-OD-DATASET.json. Changes no other file.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const DOCS = path.join(root, 'docs/procedural-mini-world/A-City-of-Cities');
const OUT = path.join(DOCS, 'LAB-01A1-OD-DATASET.json');
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-02');
const J = x => JSON.stringify(x); const r1 = v => Math.round(v * 10) / 10; const r3 = v => Math.round(v * 1000) / 1000;
const hashFile = async f => createHash('sha256').update(await readFile(path.join(root, f))).digest('hex');

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, BASELINE, STUDY, contextFor, studyWindow } = G;
const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const U = await mod('experiments/hybrid-dual-mobility/landUse.js');
const win = studyWindow(); const VERSION = STUDY.version.split(' · ')[0];
const ev = async f => JSON.parse(await readFile(f, 'utf8'));
const e4 = await ev(path.join(evDir, 'hybrid-04.json')); const e7 = await ev(path.join(evDir, 'hybrid-07.json'));
const matrix = await ev(path.join(DOCS, 'LAB-01A-SCENARIO-MATRIX.json'));
const K1 = e7.inputs.canal; const P = id => e4.proposals.find(p => p.id === id);

// ---------- the six LAB-01A states (identical to run-lab-01a.mjs) ----------
const gen = i => { const r = generateHybrid({ controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: i.bridgeEdits ?? null, canal: i.canal ?? null, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, reuseUrban: false }); if (r.valid) r.exactConflicts = S.exactConflicts(r.render, contextFor(STUDY, r.input.canal).exact.phi); return r; };
const cen = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); };
const nearK1 = p => { const c = cen(p.polygon); return Math.min(...K1.points.slice(1).map((b, i) => segD(c, K1.points[i], b))) < 32 && c.x > 1915 && c.x < 1990; };
const DNA = e7.inputs.dna.C; const DENSITY = [{ x: 1990, z: 1195, r: 110, s: 0.3 }];
const C2 = id => ({ C2: { anchor: P(id).anchor, target: 'K1' } });
const pre = gen({ canal: K1, bridgeEdits: C2('P1'), dna: DNA, density: DENSITY });
const fl = pre.render.parcels.filter(nearK1); const north = fl.filter(p => cen(p.polygon).z < 1215); const south = fl.filter(p => cen(p.polygon).z >= 1215);
const LU_N = U.assignProgram([], north, 'W'); const LU_NS = U.assignProgram(LU_N, south, 'M');
const CROSSINGS = { X0: null, P1: C2('P1'), P2: C2('P2') }; const PROGRAMS = { S0: LU_N, S1: LU_NS };

// ---------- registered anchors (protocol section 1) ----------
const ANCHORS = {
  'N-E': { x: 2051.6, z: 1183.2, bank: 'north', third: 'east (mouth)' }, 'N-C': { x: 1974.9, z: 1186.2, bank: 'north', third: 'centre' }, 'N-W': { x: 1898.3, z: 1192.1, bank: 'north', third: 'west (inland)' },
  'S-E': { x: 2051.6, z: 1243.2, bank: 'south', third: 'east (mouth)' }, 'S-C': { x: 1974.9, z: 1246.2, bank: 'south', third: 'centre' }, 'S-W': { x: 1898.3, z: 1252.1, bank: 'south', third: 'west (inland)' },
  'H-O': { x: 2030, z: 1184, bank: 'north', third: 'historical' }, 'H-D': { x: 2030, z: 1244, bank: 'south', third: 'historical' },
};
const PAIRS = []; for (const n of ['N-E', 'N-C', 'N-W']) for (const s of ['S-E', 'S-C', 'S-W']) PAIRS.push({ id: `${n}>${s}`, o: n, d: s }); PAIRS.push({ id: 'H', o: 'H-O', d: 'H-D', historical: true });
const access = p => [{ id: 'O', label: p.o, x: ANCHORS[p.o].x, z: ANCHORS[p.o].z }, { id: 'D', label: p.d, x: ANCHORS[p.d].x, z: ANCHORS[p.d].z }];
const routeRecord = rt => rt.reachable
  ? { reachable: true, networkM: rt.networkM, completeM: rt.completeM, snapped: rt.snapped, accessOffsetM: rt.accessOffsetM, bridgesUsed: rt.bridgesUsed, bridgeDeckM: rt.bridgeDeckM, polylineM: rt.polylineM, points: rt.points }
  : { reachable: false, reason: rt.reason, snapped: rt.snapped };

// ---------- geometry classification against the matching X0 (protocol section 5) ----------
const TOL = { identicalM: 0.05, negligibleM: 0.25, areaM2: 1, heightM: 0.1, counterpartM: 2 };
const vShift = (p, q) => Math.max(...p.map(a => Math.min(...q.map(b => Math.hypot(a.x - b.x, a.z - b.z)))), ...q.map(a => Math.min(...p.map(b => Math.hypot(a.x - b.x, a.z - b.z)))));
function classify(refItems, curItems, kind) {
  const grid = new Map(); const key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  const cur = curItems.map((it, i) => ({ it, i, c: cen(it.polygon) })); for (const c of cur) { const k = key(c.c.x, c.c.z); grid.set(k, [...(grid.get(k) ?? []), c]); }
  const used = new Set(); const out = { identical: 0, idOnly: 0, negligible: 0, meaningful: [], removed: [], added: [] };
  for (const ref of refItems) {
    const rc = cen(ref.polygon); const gx = Math.floor(rc.x / 4); const gz = Math.floor(rc.z / 4); let best = null;
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) for (const c of grid.get(`${gx + dx},${gz + dz}`) ?? []) { if (used.has(c.i)) continue; const d = Math.hypot(c.c.x - rc.x, c.c.z - rc.z); if (d <= TOL.counterpartM && (!best || d < best.d)) best = { ...c, d }; }
    if (!best) { out.removed.push({ centroid: { x: r1(rc.x), z: r1(rc.z) }, areaM2: Math.round(U.ringArea(ref.polygon)) }); continue; }
    used.add(best.i); const q = best.it.polygon; const same = q.length === ref.polygon.length; const sh = same ? vShift(ref.polygon, q) : null; const dA = U.ringArea(q) - U.ringArea(ref.polygon); const dH = kind === 'building' ? Math.abs((best.it.height ?? 0) - (ref.height ?? 0)) : 0;
    if (same && sh <= TOL.identicalM && dH <= TOL.heightM) { out.identical += 1; if (kind === 'lot' && best.it.id !== ref.id) out.idOnly += 1; continue; }
    if (same && sh <= TOL.negligibleM && Math.abs(dA) < TOL.areaM2 && dH <= TOL.heightM) { out.negligible += 1; continue; }
    out.meaningful.push({ centroid: { x: r1(rc.x), z: r1(rc.z) }, areaM2: Math.round(U.ringArea(ref.polygon)), maxVertexShiftM: sh === null ? null : r3(sh), vertexCount: [ref.polygon.length, q.length], areaChangeM2: +dA.toFixed(2), ...(kind === 'building' ? { heightM: [ref.height, best.it.height] } : {}) });
  }
  for (const c of cur) if (!used.has(c.i)) out.added.push({ centroid: { x: r1(c.c.x), z: r1(c.c.z) }, areaM2: Math.round(U.ringArea(c.it.polygon)) });
  return { ...out, meaningfulCount: out.meaningful.length + out.removed.length + out.added.length };
}
const refLots = [...north, ...south].map(p => ({ id: p.id, polygon: p.polygon }));
const STEP = 0.25; const overlapProgramM2 = polys => { let a = 0; for (const ref of refLots) { const xs = ref.polygon.map(p => p.x); const zs = ref.polygon.map(p => p.z); for (let x = Math.min(...xs) + STEP / 2; x < Math.max(...xs); x += STEP) for (let z = Math.min(...zs) + STEP / 2; z < Math.max(...zs); z += STEP) if (U.inside(ref.polygon, x, z) && polys.some(pl => U.inside(pl, x, z))) a += STEP * STEP; } return Math.round(a); };

// ---------- run ----------
const protectedList = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => l.match(/^([0-9a-f]{64}) [ *]?(.+)$/)).filter(Boolean).map(m => ({ hash: m[1], file: m[2].trim() }));
const cities = {}; const states = {}; const routes = {}; const reproduced = {};
for (const [xk, be] of Object.entries(CROSSINGS)) for (const [sk, lu] of Object.entries(PROGRAMS)) {
  const id = `${xk}-${sk}`; const input = { canal: K1, bridgeEdits: be, dna: DNA, density: DENSITY, landUse: lu };
  const r = gen(input); const r2 = gen(input); cities[id] = r;
  const gh = S.geometryHash(r.render);
  states[id] = { geometryHash: gh, signatures: r.signatures, matchesLab01A: gh === matrix.runs[id].geometryHash && J(r.signatures) === J(matrix.runs[id].signatures), regeneratedSame: S.geometryHash(r2.render) === gh && J(r2.signatures) === J(r.signatures) };
  routes[id] = {}; let same = true;
  for (const p of PAIRS) { const a = S.landRoute(r.render, access(p)); const b = S.landRoute(r2.render, access(p)); routes[id][p.id] = routeRecord(a); if (J(routeRecord(a)) !== J(routeRecord(b))) same = false; }
  reproduced[id] = same;
  console.log(`${id}  matches LAB-01A ${states[id].matchesLab01A}  routes reproduced ${same}`);
}

// ---------- checks and analysis ----------
const anchorCheck = Object.fromEntries(Object.entries(ANCHORS).map(([k, a]) => {
  const per = Object.fromEntries(Object.keys(cities).map(id => { const pair = PAIRS.find(p => p.o === k || p.d === k); const rr = routes[id][pair.id]; const sn = pair.o === k ? rr.snapped.origin : rr.snapped.destination; return [id, sn ? { point: sn.point, offsetM: sn.offsetM, roadClass: sn.roadClass } : null]; }));
  const pts = Object.values(per).filter(Boolean).map(s => s.point); const spread = pts.length ? Math.max(...pts.map(p => Math.max(...pts.map(q => Math.hypot(p.x - q.x, p.z - q.z))))) : null;
  return [k, { ...a, valid: Object.values(per).every(Boolean), snapStable: spread !== null && spread <= 1, snapSpreadM: spread === null ? null : r1(spread), perScenario: per }];
}));
const programInvariant = Object.fromEntries(['X0', 'P1', 'P2'].map(xk => [xk, PAIRS.every(p => J(routes[`${xk}-S0`][p.id].networkM ?? null) === J(routes[`${xk}-S1`][p.id].networkM ?? null) && J(routes[`${xk}-S0`][p.id].points ?? null) === J(routes[`${xk}-S1`][p.id].points ?? null))]));
const advantage = (a, b) => { if (a == null || b == null) return 'not comparable'; const d = Math.abs(a - b); const lo = Math.min(a, b); return d >= 10 && d >= 0.1 * lo ? (a < b ? 'P1 shorter' : 'P2 shorter') : 'no meaningful difference'; };
const pairs = PAIRS.map(p => {
  const rX = routes['X0-S0'][p.id]; const rA = routes['P1-S0'][p.id]; const rB = routes['P2-S0'][p.id];
  const d = r => (r.reachable ? r.networkM : null);
  return { id: p.id, origin: p.o, destination: p.d, historical: Boolean(p.historical), straightM: r1(Math.hypot(ANCHORS[p.d].x - ANCHORS[p.o].x, ANCHORS[p.d].z - ANCHORS[p.o].z)),
    networkM: { X0: d(rX), P1: d(rA), P2: d(rB) }, effectVsX0M: { P1: d(rA) != null && d(rX) != null ? r1(d(rA) - d(rX)) : null, P2: d(rB) != null && d(rX) != null ? r1(d(rB) - d(rX)) : null },
    bridgesUsed: { X0: rX.bridgesUsed ?? null, P1: rA.bridgesUsed ?? null, P2: rB.bridgesUsed ?? null }, p1MinusP2M: d(rA) != null && d(rB) != null ? r1(d(rA) - d(rB)) : null, convention: advantage(d(rA), d(rB)),
    usesC2: { P1: (rA.bridgesUsed ?? []).includes('C2'), P2: (rB.bridgesUsed ?? []).includes('C2') }, sameUnderS1: PAIRS && J([d(rX), d(rA), d(rB)]) === J([d(routes['X0-S1'][p.id]), d(routes['P1-S1'][p.id]), d(routes['P2-S1'][p.id])]),
    accessStable: anchorCheck[p.o].snapStable && anchorCheck[p.d].snapStable };
});
const geometry = {}; for (const sk of ['S0', 'S1']) for (const xk of ['P1', 'P2']) {
  const ref = cities[`X0-${sk}`]; const cur = cities[`${xk}-${sk}`];
  const lots = classify(ref.render.parcels, cur.render.parcels, 'lot'); const blds = classify(ref.render.buildings, cur.render.buildings, 'building');
  const d = S.diffSummary(S.geometryDiff(ref, cur, win, S.SCENARIO_RULES, { attribution: false }));
  const lotPolys = [...lots.meaningful, ...lots.removed].length ? ref.render.parcels.filter(p => [...lots.meaningful, ...lots.removed].some(m => Math.hypot(cen(p.polygon).x - m.centroid.x, cen(p.polygon).z - m.centroid.z) < 0.06)).map(p => p.polygon) : [];
  geometry[`${xk}vsX0-${sk}`] = { reference: `X0-${sk}`, lots, buildings: blds, infrastructure: { bridges: d.bridges, roadM: d.roadM, bridgeDeckM: d.bridgeDeckM, blocks: d.blocks ? { added: d.blocks.added.cell, removed: d.blocks.removed.cell } : null }, programLotOverlapM2: overlapProgramM2(lotPolys) };
}
const geometrySameAcrossPrograms = Object.fromEntries(['P1', 'P2'].map(xk => { const strip = g => J({ l: g.lots.meaningful, r: g.lots.removed, a: g.lots.added, n: g.lots.negligible, b: g.buildings.meaningful }); return [xk, strip(geometry[`${xk}vsX0-S0`]) === strip(geometry[`${xk}vsX0-S1`])]; }));

const protectedChanged = []; for (const { hash, file } of protectedList) { try { if (await hashFile(file) !== hash) protectedChanged.push(file); } catch { protectedChanged.push(`${file} (missing)`); } }
const out = {
  task: 'LAB-01A.1 O/D Measurement Protocol', testedAt: new Date().toISOString(), runner: 'scripts/run-lab-01a1-od.mjs', node: process.version,
  protocol: 'docs/procedural-mini-world/A-City-of-Cities/LAB-01A1-OD-PROTOCOL.md (sections 1-5 registered before this run)',
  question: 'Who is the bridge for? How does the location of origin and destination affect the accessibility consequences of different bridge placements?',
  shared: { seed: STUDY.worldSeed, urbanSeed: STUDY.urbanSeed, cell: STUDY.cell, generator: VERSION, scenarios: 'the six LAB-01A states (X0 / P1 / P2 x S0 / S1)', routeAlgorithm: 'scenario.js landRoute (snap <= 40 m, Dijkstra on the generated RoadGraph)', snapMaxM: S.SCENARIO_RULES.snapMaxM, geometryTolerances: TOL, advantageConvention: '|P1 - P2| >= 10 m and >= 10 % of the shorter route; otherwise no meaningful difference; no ranking' },
  anchors: anchorCheck, states, routesReproduced: reproduced, programInvariant, pairs, geometry, geometrySameAcrossPrograms, routes,
  notMeasured: ['walking time, comfort or pedestrian network (routes are on land roads)', 'who lives or works at the anchors (no population or use)', 'actual use of either bridge', 'effects of a bridge landing on the waterfront', 'boat clearance', 'cost', 'other anchor rules, seeds or cells'],
  protectedFiles: { snapshot: path.basename(SNAPSHOT), n: protectedList.length, changed: protectedChanged },
};
await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
// compact summary for the exhibition correction (no route geometry); every value copied from the dataset or the LAB-01A matrix
const count = c => pairs.filter(p => !p.historical && p.convention === c).length;
const summary = {
  source: { lab01a: 'docs/procedural-mini-world/A-City-of-Cities/LAB-01A-SCENARIO-MATRIX.json', lab01a1: 'docs/procedural-mini-world/A-City-of-Cities/LAB-01A1-OD-DATASET.json', testedAt: out.testedAt },
  waterfront: {
    southLotsGeometricallyUnchanged: Object.fromEntries(Object.entries(matrix.runs).map(([k, r]) => [k, `${r.quay.south.lotsUnchanged} of ${r.quay.south.referenceLots}`])),
    southLotsReidentifiedByAnchor: { 'X0-S1': matrix.runs['X0-S1'].landUseReport.byAnchor.length, 'P1-S1': matrix.runs['P1-S1'].landUseReport.byAnchor.length, 'P2-S1': matrix.runs['P2-S1'].landUseReport.byAnchor.length },
    programLotOverlapM2: Object.fromEntries(Object.entries(geometry).map(([k, g]) => [k, g.programLotOverlapM2])),
  },
  geometryVsX0: Object.fromEntries(Object.entries(geometry).filter(([k]) => k.endsWith('S1')).map(([k, g]) => [k.split('-')[0], { lotsMeaningful: g.lots.meaningfulCount, buildingsMeaningful: g.buildings.meaningfulCount, lot: g.lots.meaningful[0] ?? null, roadAddedM: g.infrastructure.roadM.added.cell, deckAddedM: g.infrastructure.bridgeDeckM.added.cell }])),
  od: { pairs: pairs.map(({ id, networkM, convention, usesC2, historical }) => ({ id, networkM, convention, usesC2, historical })), nine: { 'P1 shorter': count('P1 shorter'), 'P2 shorter': count('P2 shorter'), 'no meaningful difference': count('no meaningful difference') } },
};
const SUM = path.join(root, 'experiments/urban-futures-lab/evidence/lab-01a1-summary.json');
const { mkdir } = await import('node:fs/promises'); await mkdir(path.dirname(SUM), { recursive: true });
await writeFile(SUM, `${JSON.stringify(summary, null, 2)}\n`);
const ok = Object.values(states).every(s => s.matchesLab01A && s.regeneratedSame) && Object.values(reproduced).every(Boolean) && Object.values(programInvariant).every(Boolean) && protectedChanged.length === 0;
console.log(J({ anchors: Object.fromEntries(Object.entries(anchorCheck).map(([k, a]) => [k, { valid: a.valid, stable: a.snapStable, spread: a.snapSpreadM, offset: a.perScenario['X0-S0']?.offsetM }])), programInvariant, geometrySameAcrossPrograms }));
for (const p of pairs) console.log(p.id.padEnd(8), J(p.networkM), J(p.effectVsX0M), p.convention, J(p.usesC2), p.accessStable ? '' : 'ACCESS-UNSTABLE');
for (const [k, g] of Object.entries(geometry)) console.log(k, J({ lotsMeaningful: g.lots.meaningfulCount, lotsNegl: g.lots.negligible, idOnly: g.lots.idOnly, bMeaningful: g.buildings.meaningfulCount, bNegl: g.buildings.negligible, prog: g.programLotOverlapM2, road: g.infrastructure.roadM.added, deck: g.infrastructure.bridgeDeckM.added }));
console.log(ok ? 'LAB-01A.1: states = LAB-01A, routes reproducible, program invariance holds' : 'LAB-01A.1: CHECK FAILURES (see JSON)');
