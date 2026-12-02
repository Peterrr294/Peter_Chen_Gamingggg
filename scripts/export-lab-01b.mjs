// LAB-01B read-only data export for the Urban Futures Lab page (Node only).
// - Regenerates the six LAB-01A states with their recorded inputs (no new rules) and REFUSES to export unless every
//   geometry hash and signature equals LAB-01A-SCENARIO-MATRIX.json.
// - Exports each state's full render (edges, blocks, parcels, buildings, open spaces) unchanged, so the page can
//   recompute scenario.js geometryHash and landRoute on exactly the data it draws.
// - Exports the applied water regions exactly as the HYBRID worker builds them (canalField.regionsWith on phi_total).
// - Copies anchors, pairs, routes (with path geometry) and the geometry classification from LAB-01A1-OD-DATASET.json;
//   locates the changed lot / building polygons from the recorded centroids (no re-classification) and adds the
//   road / deck pieces of scenario.js geometryDiff against the matching X0.
// Writes only experiments/urban-futures-lab/data/.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const OUT = path.join(root, 'experiments/urban-futures-lab/data');
const DOCS = path.join(root, 'docs/procedural-mini-world/A-City-of-Cities');
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const J = x => JSON.stringify(x);
const sha = async f => createHash('sha256').update(await readFile(f)).digest('hex');

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, BASELINE, STUDY, contextFor, studyWindow } = G;
const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const U = await mod('experiments/hybrid-dual-mobility/landUse.js');
const CF = await mod('experiments/hybrid-dual-mobility/canalField.js');
const ev = async f => JSON.parse(await readFile(f, 'utf8'));
const e4 = await ev(path.join(evDir, 'hybrid-04.json')); const e7 = await ev(path.join(evDir, 'hybrid-07.json'));
const MATRIX = path.join(DOCS, 'LAB-01A-SCENARIO-MATRIX.json'); const DATASET = path.join(DOCS, 'LAB-01A1-OD-DATASET.json');
const matrix = await ev(MATRIX); const ds = await ev(DATASET);
const K1 = e7.inputs.canal; const P = id => e4.proposals.find(p => p.id === id);
const win = studyWindow();

// ---- the six states: inputs exactly as run-lab-01a.mjs (program list re-derived the same way and checked against the matrix)
const gen = i => generateHybrid({ controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: i.bridgeEdits ?? null, canal: i.canal ?? null, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, reuseUrban: false });
const cen = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); };
const nearK1 = p => { const c = cen(p.polygon); return Math.min(...K1.points.slice(1).map((b, i) => segD(c, K1.points[i], b))) < 32 && c.x > 1915 && c.x < 1990; };
const DNA = e7.inputs.dna.C; const DENSITY = [{ x: 1990, z: 1195, r: 110, s: 0.3 }];
const C2 = id => ({ C2: { anchor: P(id).anchor, target: 'K1' } });
const pre = gen({ canal: K1, bridgeEdits: C2('P1'), dna: DNA, density: DENSITY });
const fl = pre.render.parcels.filter(nearK1); const north = fl.filter(p => cen(p.polygon).z < 1215); const south = fl.filter(p => cen(p.polygon).z >= 1215);
const LU_N = U.assignProgram([], north, 'W'); const LU_NS = U.assignProgram(LU_N, south, 'M');
const CROSSINGS = { X0: null, P1: C2('P1'), P2: C2('P2') }; const PROGRAMS = { S0: LU_N, S1: LU_NS };

await mkdir(OUT, { recursive: true });
const R = {}; const scenarios = {};
for (const [xk, be] of Object.entries(CROSSINGS)) for (const [sk, lu] of Object.entries(PROGRAMS)) {
  const id = `${xk}-${sk}`; const input = J(matrix.runs[id].input.landUse) === J(lu) && J(matrix.runs[id].input.bridgeEdits) === J(be);
  const r = gen({ canal: K1, bridgeEdits: be, dna: DNA, density: DENSITY, landUse: lu }); R[id] = r;
  const gh = S.geometryHash(r.render); const same = gh === matrix.runs[id].geometryHash && J(r.signatures) === J(matrix.runs[id].signatures);
  if (!input || !same) throw new Error(`${id}: inputs ${input} / geometry ${same} do not match LAB-01A; nothing exported`);
  const file = `scenario-${id}.json`;
  await writeFile(path.join(OUT, file), JSON.stringify({ id, crossing: xk, program: sk, geometryHash: gh, signatures: r.signatures, render: r.render }));
  const c2 = r.bridges.find(b => b.id === 'C2' && b.enabled && b.deck);
  scenarios[id] = { file, geometryHash: gh, signatures: r.signatures, c2: c2 ? { deck: c2.deck, spanM: +Math.hypot(c2.deck.b.x - c2.deck.a.x, c2.deck.b.z - c2.deck.a.z).toFixed(1) } : null };
  console.log(`${id}  = LAB-01A ${gh}`);
}

// ---- water: the HYBRID worker's applied regions (identical K1 in all six states)
const ctx = contextFor(STUDY, K1); const regions = CF.regionsWith(ctx.terrain.fields, win, ctx.exact.phi);
await writeFile(path.join(OUT, 'water.json'), JSON.stringify({ source: 'canalField.regionsWith(fields, studyWindow(), contextFor(STUDY, K1).exact.phi) = hybridWorker applied regions (study)', window: win, water: regions.water }));

// ---- changes against the matching X0, located from the recorded classification
const near = (list, c, tol) => list.map(o => ({ o, d: Math.hypot(cen(o.polygon).x - c.x, cen(o.polygon).z - c.z) })).filter(x => x.d <= tol).sort((a, b) => a.d - b.d)[0]?.o ?? null;
const changes = {};
for (const sk of ['S0', 'S1']) for (const xk of ['P1', 'P2']) {
  const key = `${xk}vsX0-${sk}`; const g = ds.geometry[key]; const ref = R[`X0-${sk}`]; const cur = R[`${xk}-${sk}`];
  const pairUp = (items, kind) => items.map(m => { const a = near(kind === 'lot' ? ref.render.parcels : ref.render.buildings, m.centroid, 0.08); const b = a ? near(kind === 'lot' ? cur.render.parcels : cur.render.buildings, cen(a.polygon), 2) : null; if (!a || !b) throw new Error(`${key}: recorded ${kind} at ${J(m.centroid)} not found`); return { ...m, before: a.polygon, after: b.polygon }; });
  const d = S.geometryDiff(ref, cur, win, S.SCENARIO_RULES, { attribution: false });
  changes[key] = {
    baseline: `X0-${sk}`, lots: { meaningful: pairUp(g.lots.meaningful, 'lot'), removed: g.lots.removed, added: g.lots.added, negligible: g.lots.negligible, identical: g.lots.identical, idOnly: g.lots.idOnly },
    buildings: { meaningful: pairUp(g.buildings.meaningful, 'building'), removed: g.buildings.removed, added: g.buildings.added, negligible: g.buildings.negligible },
    programLotOverlapM2: g.programLotOverlapM2, infrastructure: g.infrastructure,
    addedPieces: [...d.road.added.pieces.map(p => ({ kind: 'road', points: p.points, lengthM: p.lengthM })), ...d.bridge.added.pieces.map(p => ({ kind: 'deck', points: p.points, lengthM: p.lengthM }))],
  };
}
const programLots = R['X0-S1'].render.parcels.filter(p => p.program).map(p => ({ program: p.program, polygon: p.polygon, bank: cen(p.polygon).z < 1215 ? 'north' : 'south' }));

const lab = {
  task: 'LAB-01B data (read-only export)', exportedAt: new Date().toISOString(), runner: 'scripts/export-lab-01b.mjs',
  sources: { matrix: { file: 'docs/procedural-mini-world/A-City-of-Cities/LAB-01A-SCENARIO-MATRIX.json', sha256: await sha(MATRIX) }, dataset: { file: 'docs/procedural-mini-world/A-City-of-Cities/LAB-01A1-OD-DATASET.json', sha256: await sha(DATASET) } },
  shared: ds.shared, seed: STUDY.worldSeed, cell: STUDY.cell, window: win, canal: K1,
  crossingAnchors: { P1: P('P1').anchor, P2: P('P2').anchor },
  anchors: Object.fromEntries(Object.entries(ds.anchors).map(([k, a]) => [k, { x: a.x, z: a.z, bank: a.bank, third: a.third, perScenario: a.perScenario, snapStable: a.snapStable }])),
  pairs: ds.pairs, routes: ds.routes, programInvariant: ds.programInvariant, geometrySameAcrossPrograms: ds.geometrySameAcrossPrograms,
  scenarios, changes, programLots, notMeasured: ds.notMeasured,
};
await writeFile(path.join(OUT, 'lab.json'), JSON.stringify(lab));
console.log(`exported: 6 scenarios, water (${regions.water.polys.length} polygons), lab.json (${J(lab).length} chars)`);
