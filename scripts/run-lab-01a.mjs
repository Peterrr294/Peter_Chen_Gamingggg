// LAB-01A Controlled Urban Trade-off Experiment (Node only, read-only use of the HYBRID generator).
// 3 x 2 matrix: crossing C2 {none, P1, P2} x south-bank program {procedural, Mixed Use as in F}.
// Shared context = the HYBRID-12 final design F without its C2 and without its south-bank program:
// seed 6202, cell (2, 1), K1, mixed DNA (HYBRID-07 C), density +0.3 at (1990, 1195) r 110 m, no C1,
// north-bank 8 K1 lots Waterfront Commons (F's override list), fixed O / D.
// Writes docs/procedural-mini-world/A-City-of-Cities/LAB-01A-SCENARIO-MATRIX.json. Changes no other file.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const OUT = path.join(root, 'docs/procedural-mini-world/A-City-of-Cities/LAB-01A-SCENARIO-MATRIX.json');
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-02');
const J = x => JSON.stringify(x);
const now = () => performance.now();

const hashFile = async f => createHash('sha256').update(await readFile(path.join(root, f))).digest('hex');
const protectedList = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => l.match(/^([0-9a-f]{64}) [ *]?(.+)$/)).filter(Boolean).map(m => ({ hash: m[1], file: m[2].trim() }));
const hybridFiles = ['blockIdentity.js', 'bridgeEdits.js', 'canalField.js', 'canalGeometry.js', 'codesign.js', 'consequences.js', 'consequencesWorker.js', 'crossingSolver.js', 'densityField.js', 'dnaField.js', 'editModel.js', 'hybrid.js', 'hybridGenerator.js', 'hybridWorker.js', 'landUse.js', 'massing3d.js', 'routePlanner.js', 'scenario.js', 'index.html', 'hybrid.css'].map(f => `experiments/hybrid-dual-mobility/${f}`);
const hashesBefore = Object.fromEntries(await Promise.all(hybridFiles.map(async f => [f, await hashFile(f)])));

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, BASELINE, STUDY, contextFor, studyWindow } = G;
const S = await mod('experiments/hybrid-dual-mobility/scenario.js'); const Q = await mod('experiments/hybrid-dual-mobility/consequences.js');
const U = await mod('experiments/hybrid-dual-mobility/landUse.js');
const win = studyWindow(); const VERSION = STUDY.version.split(' · ')[0];
const ev = async f => JSON.parse(await readFile(path.join(evDir, f), 'utf8'));
const e4 = await ev('hybrid-04.json'); const e7 = await ev('hybrid-07.json'); const h12 = await ev('hybrid-12.json');
const fDesign = await ev('hybrid-12/final-design.json'); const fP1P2 = await ev('hybrid-12/final-p1-vs-p2.json');
const K1 = e7.inputs.canal; const P = id => e4.proposals.find(p => p.id === id);

// identical to verify-hybrid-12.mjs (gen, clean, F program selection)
const gen = i => { const r = generateHybrid({ controlPoints: BASELINE.controlPoints, preset: 'grid', bridgeEdits: i.bridgeEdits ?? null, canal: i.canal ?? null, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, reuseUrban: false }); if (r.valid) r.exactConflicts = S.exactConflicts(r.render, contextFor(STUDY, r.input.canal).exact.phi); return r; };
const integrity = r => ({ valid: r.valid, exactRoadSamplesInWater: r.exactConflicts?.roadSamplesInWater ?? null, exactBuildingsInWater: r.exactConflicts?.buildingsInWater ?? null, roadSamplesInsideBuildings: Object.values(r.validity?.roadSamplesInsideBuildings ?? {}).reduce((s, v) => s + v, 0), roadCanalCrossings: r.validity?.geometry?.roadCanalCrossings ?? null, selfIntersectingParcels: r.validity?.geometry?.selfIntersectingParcels ?? null });
const clean = r => { const i = integrity(r); return i.valid && i.exactRoadSamplesInWater === 0 && i.exactBuildingsInWater === 0 && i.roadSamplesInsideBuildings === 0 && i.roadCanalCrossings === 0 && i.selfIntersectingParcels === 0; };
const cen = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); };
const nearK1 = p => { const c = cen(p.polygon); return Math.min(...K1.points.slice(1).map((b, i) => segD(c, K1.points[i], b))) < 32 && c.x > 1915 && c.x < 1990; };

const DNA = e7.inputs.dna.C; const DENSITY = [{ x: 1990, z: 1195, r: 110, s: 0.3 }];
const C2 = id => ({ C2: { anchor: P(id).anchor, target: 'K1' } });
// Program selection exactly as F: lots of the P1 city (no program), north z < 1215 -> W, south -> M
const pre = gen({ canal: K1, bridgeEdits: C2('P1'), dna: DNA, density: DENSITY });
const fl = pre.render.parcels.filter(nearK1); const north = fl.filter(p => cen(p.polygon).z < 1215); const south = fl.filter(p => cen(p.polygon).z >= 1215);
const LU_N = U.assignProgram([], north, 'W'); const LU_NS = U.assignProgram(LU_N, south, 'M');
const sameAsF = J(U.normalizeLandUse(fDesign.landUse ?? fDesign.input?.landUse ?? fDesign.scenario?.input?.landUse ?? [])) === J(LU_NS);

const CROSSINGS = { X0: { label: 'no additional crossing', bridgeEdits: null }, P1: { label: 'C2 at P1 anchor (2060, 1213)', bridgeEdits: C2('P1') }, P2: { label: 'C2 at P2 anchor (2020, 1214)', bridgeEdits: C2('P2') } };
const PROGRAMS = { S0: { label: 'south bank procedural (north bank Waterfront Commons)', landUse: LU_N }, S1: { label: 'south bank Mixed Use as in F (north bank Waterfront Commons)', landUse: LU_NS } };

// ---------- raster overlap of reference lot polygons (0.25 m samples) ----------
const STEP = 0.25; const CELL_A = STEP * STEP;
const samplesOf = poly => { const xs = poly.map(p => p.x); const zs = poly.map(p => p.z); const out = []; for (let x = Math.min(...xs) + STEP / 2; x < Math.max(...xs); x += STEP) for (let z = Math.min(...zs) + STEP / 2; z < Math.max(...zs); z += STEP) if (U.inside(poly, x, z)) out.push({ x, z }); return out; };
const near5 = (p, q) => p.length === q.length && p.every(a => q.some(b => Math.hypot(a.x - b.x, a.z - b.z) <= 0.05));
const REF = { north: north.map(p => ({ id: p.id, polygon: p.polygon, samples: samplesOf(p.polygon) })), south: south.map(p => ({ id: p.id, polygon: p.polygon, samples: samplesOf(p.polygon) })) };
function quay(r, side) {
  const lots = r.render.parcels; const res = { referenceLots: REF[side].length, referenceAreaM2: 0, lotsUnchanged: 0, areaM2: { unchangedLot: 0, recutLot: 0, notInAnyLot: 0 }, recutAreaByProgramM2: { procedural: 0, M: 0, W: 0, R: 0 }, unchangedAreaByProgramM2: { procedural: 0, M: 0, W: 0, R: 0 }, changedReferenceLots: [] };
  for (const ref of REF[side]) {
    const same = lots.find(l => near5(l.polygon, ref.polygon)); if (same) res.lotsUnchanged += 1; else res.changedReferenceLots.push(ref.id);
    const cand = lots.filter(l => { const xs = l.polygon.map(p => p.x); const zs = l.polygon.map(p => p.z); const rx = ref.polygon.map(p => p.x); const rz = ref.polygon.map(p => p.z); return Math.max(...xs) >= Math.min(...rx) && Math.min(...xs) <= Math.max(...rx) && Math.max(...zs) >= Math.min(...rz) && Math.min(...zs) <= Math.max(...rz); });
    for (const s of ref.samples) { res.referenceAreaM2 += CELL_A; const l = cand.find(c => U.inside(c.polygon, s.x, s.z)); const prog = l?.program ?? 'procedural'; if (!l) res.areaM2.notInAnyLot += CELL_A; else if (same && l === same) { res.areaM2.unchangedLot += CELL_A; res.unchangedAreaByProgramM2[prog] += CELL_A; } else { res.areaM2.recutLot += CELL_A; res.recutAreaByProgramM2[prog] += CELL_A; } }
  }
  const rnd = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
  return { ...res, referenceAreaM2: Math.round(res.referenceAreaM2), areaM2: rnd(res.areaM2), recutAreaByProgramM2: rnd(res.recutAreaByProgramM2), unchangedAreaByProgramM2: rnd(res.unchangedAreaByProgramM2) };
}
// shortest distance from a deck end to the boundary of any reference lot of one bank (m, 0.1 m)
const landingDist = (ends, refs) => { let best = Infinity; for (const e of ends) for (const ref of refs) for (let i = 0; i < ref.polygon.length; i += 1) best = Math.min(best, segD(e, ref.polygon[i], ref.polygon[(i + 1) % ref.polygon.length])); return Math.round(best * 10) / 10; };
const programOf = r => { const lots = r.render.parcels.filter(p => p.program); const by = { M: [], W: [], R: [] }; for (const l of lots) by[l.program].push(l.id); return Object.fromEntries(Object.entries(by).map(([k, ids]) => [k, { lots: ids.length, metrics: ids.length ? U.landUseMetrics(r.render, ids) : null }])); };

// ---------- six runs (each generated twice) ----------
const runs = {}; const R = {};
for (const [xk, X] of Object.entries(CROSSINGS)) for (const [sk, Sp] of Object.entries(PROGRAMS)) {
  const id = `${xk}-${sk}`; const input = { canal: K1, bridgeEdits: X.bridgeEdits, dna: DNA, density: DENSITY, landUse: Sp.landUse };
  const t0 = now(); const r = gen(input); const t1 = now(); const r2 = gen(input); const t2 = now();
  const gh = S.geometryHash(r.render); const rt = S.landRoute(r.render); const fm = S.finalMetrics(r, win, rt);
  const c2 = r.bridges.find(b => b.id === 'C2' && b.enabled && b.deck);
  R[id] = r;
  runs[id] = {
    id, crossing: xk, crossingLabel: X.label, southProgram: sk, southProgramLabel: Sp.label,
    input: { seed: STUDY.worldSeed, urbanSeed: STUDY.urbanSeed, cell: STUDY.cell, generator: VERSION, controlPoints: BASELINE.controlPoints, preset: 'grid', canal: K1, bridgeEdits: X.bridgeEdits, dna: DNA, density: DENSITY, landUse: Sp.landUse },
    valid: clean(r), integrity: integrity(r),
    signatures: r.signatures, geometryHash: gh,
    reproduced: { signaturesEqual: J(r2.signatures) === J(r.signatures), geometryHashEqual: S.geometryHash(r2.render) === gh },
    timingMs: { first: Math.round(t1 - t0), second: Math.round(t2 - t1) },
    bridgeC2: c2 ? { source: c2.source, spanM: +Math.hypot(c2.deck.b.x - c2.deck.a.x, c2.deck.b.z - c2.deck.a.z).toFixed(1), deck: c2.deck } : null,
    bridgesCell: r.bridges.filter(b => b.enabled && b.deck).map(b => b.id),
    route: rt.reachable ? { networkM: rt.networkM, completeM: rt.completeM, straightM: rt.straightM, snappedStraightM: rt.snappedStraightM, accessOffsetM: rt.accessOffsetM, detourRatio: rt.detourRatio, bridgesUsed: rt.bridgesUsed } : { reachable: false, reason: rt.reason },
    metrics: { landComponents: fm.landComponents, blocks: fm.blocks, parcels: fm.parcels, buildings: fm.buildings, landRoadM: fm.landRoadM, waterAreaM2: fm.waterAreaM2, bridges: fm.bridges, conflicts: fm.conflicts },
    landUseReport: r.validity.geometry.landUse ?? null,
    program: programOf(r),
    quay: { north: quay(r, 'north'), south: quay(r, 'south') },
    referenceLotIdentity: Object.fromEntries(['north', 'south'].map(side => [side, REF[side].map(ref => { const l = r.render.parcels.find(q => near5(q.polygon, ref.polygon)); return { referenceId: ref.id, currentId: l?.id ?? null, sameId: l?.id === ref.id, blockId: l?.blockId ?? null }; })])),
    quayLotMetrics: Object.fromEntries(['north', 'south'].map(side => { const ids = REF[side].map(ref => r.render.parcels.find(q => near5(q.polygon, ref.polygon))?.id).filter(Boolean); const m = U.landUseMetrics(r.render, ids); return [side, { lots: m.lots, lotAreaM2: m.lotAreaM2, landAreaByProgramM2: m.landAreaByProgramM2, buildings: m.buildings, footprintM2: m.footprintM2, siteCoverage: m.siteCoverage, floorAreaM2: m.floorAreaM2, far: m.far, commons: m.commons, mixedUse: m.mixedUse }]; })),
    c2LandingToQuayM: c2 ? Object.fromEntries(['north', 'south'].map(side => [side, landingDist([c2.deck.a, c2.deck.b], REF[side])])) : null,
  };
  console.log(`${id}  valid ${runs[id].valid}  route ${runs[id].route.networkM}  sig ${J(r.signatures)}  ${runs[id].timingMs.first} ms`);
}

// ---------- comparisons ----------
const polyKey = p => p.map(q => `${Math.round(q.x * 100)},${Math.round(q.z * 100)}`).join('|');
const lotKeys = r => r.render.parcels.map(p => polyKey(p.polygon)).sort();
const keySet = polys => polys.map(polyKey).sort();
const overlapSouth = polys => { let a = 0; for (const ref of REF.south) for (const s of ref.samples) if (polys.some(pl => U.inside(pl, s.x, s.z))) a += CELL_A; return Math.round(a); };
const overlapNorth = polys => { let a = 0; for (const ref of REF.north) for (const s of ref.samples) if (polys.some(pl => U.inside(pl, s.x, s.z))) a += CELL_A; return Math.round(a); };
// every changed lot: where it is, its nearest counterpart on the other side and the largest vertex shift between them,
// the distance of its centroid to the P1 and P2 decks, and whether it overlaps a reference K1 program lot
const DECKS = { P1: fP1P2.F_P1.c2, P2: fP1P2.F_P2.c2 };
const vShift = (p, q) => Math.max(...p.map(a => Math.min(...q.map(b => Math.hypot(a.x - b.x, a.z - b.z)))), ...q.map(a => Math.min(...p.map(b => Math.hypot(a.x - b.x, a.z - b.z)))));
function lotDetail(removed, added, ra, rb) {
  const one = (poly, other, side) => { const c = cen(poly); const m = other.map(o => ({ o, d: Math.hypot(cen(o).x - c.x, cen(o).z - c.z) })).sort((x, y) => x.d - y.d)[0]; const lot = (side === 'removed' ? ra : rb).render.parcels.find(p => polyKey(p.polygon) === polyKey(poly)); return { side, centroid: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) }, areaM2: Math.round(U.ringArea(poly)), vertices: poly.length, blockId: lot?.blockId ?? null, program: lot?.program ?? null, counterpart: m ? { centroidDistM: +m.d.toFixed(3), maxVertexShiftM: m.o.length === poly.length ? +vShift(poly, m.o).toFixed(3) : null, sameVertexCount: m.o.length === poly.length, areaDiffM2: +(U.ringArea(m.o) - U.ringArea(poly)).toFixed(2) } : null, distToDeckM: Object.fromEntries(Object.entries(DECKS).map(([k, dk]) => [k, Math.round(segD(c, dk.a, dk.b))])), overlapsReferenceK1Lot: [...REF.north, ...REF.south].some(r => r.samples.some(s => U.inside(poly, s.x, s.z))) }; };
  return [...removed.map(p => one(p, added, 'removed')), ...added.map(p => one(p, removed, 'added'))];
}
function compare(aId, bId) {
  const a = R[aId]; const b = R[bId]; const d = S.geometryDiff(a, b, win); const sm = S.diffSummary(d); const q = Q.consequences(a, b, { win });
  return {
    ref: aId, cur: bId, identical: d.identical,
    bridges: sm.bridges, roadM: sm.roadM, bridgeDeckM: sm.bridgeDeckM,
    blocks: sm.blocks ? { added: sm.blocks.added.cell, removed: sm.blocks.removed.cell } : null,
    parcels: { added: d.parcels.added.length, removed: d.parcels.removed.length, perturbedWithin5cm: d.parcels.perturbedWithin5cm },
    buildings: { added: d.buildings.added.length, removed: d.buildings.removed.length, heightChanged: d.buildings.heightChanged.length },
    attribution: d.attribution ? { identityOnly: d.attribution.parcels.identityOnly, parcelsRemoved: d.attribution.parcels.removed, parcelsAdded: d.attribution.parcels.added } : null,
    consequences: { totals: q.totals, classes: q.classes },
    changedLotKeys: { removed: keySet(d.parcels.removed), added: keySet(d.parcels.added) },
    changedLots: lotDetail(d.parcels.removed, d.parcels.added, a, b),
    changedBuildings: [...d.buildings.removed.map(p => ({ side: 'removed', p, r: a })), ...d.buildings.added.map(p => ({ side: 'added', p, r: b }))].map(({ side, p, r }) => { const c = cen(p); const bl = r.render.buildings.find(x => polyKey(x.polygon) === polyKey(p)); const lot = bl ? r.render.parcels.find(l => l.id === bl.parcelId) : null; return { side, centroid: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) }, footprintM2: Math.round(U.ringArea(p)), height: bl?.height ?? null, onLotCentroid: lot ? (({ x, z }) => ({ x: +x.toFixed(1), z: +z.toFixed(1) }))(cen(lot.polygon)) : null, program: bl?.program ?? null, distToDeckM: Object.fromEntries(Object.entries(DECKS).map(([k, dk]) => [k, Math.round(segD(c, dk.a, dk.b))])) }; }),
    quayOverlapM2: { southRemovedLots: overlapSouth(d.parcels.removed), southAddedLots: overlapSouth(d.parcels.added), northRemovedLots: overlapNorth(d.parcels.removed), northAddedLots: overlapNorth(d.parcels.added) },
    routeM: [runs[aId].route.networkM ?? null, runs[bId].route.networkM ?? null],
  };
}
const crossingEffects = {}; for (const sk of ['S0', 'S1']) for (const [a, b] of [['X0', 'P1'], ['X0', 'P2'], ['P1', 'P2']]) crossingEffects[`${b}vs${a}-${sk}`] = compare(`${a}-${sk}`, `${b}-${sk}`);
const programEffects = {}; for (const xk of ['X0', 'P1', 'P2']) {
  const c = compare(`${xk}-S0`, `${xk}-S1`); const a = R[`${xk}-S0`]; const b = R[`${xk}-S1`];
  programEffects[`${xk}`] = { ...c, invariant: { networkSigEqual: a.signatures.network === b.signatures.network, blocksSigEqual: a.signatures.blocks === b.signatures.blocks, parcelsSigEqual: a.signatures.parcels === b.signatures.parcels, lotPolygonsIdentical: J(lotKeys(a)) === J(lotKeys(b)), lotIdsIdentical: J(a.render.parcels.map(p => p.id).sort()) === J(b.render.parcels.map(p => p.id).sort()), noLotAddedOrRemoved: c.parcels.added === 0 && c.parcels.removed === 0 } };
}
// interaction: are the lots changed by a crossing the same geometry under both programs?
const interaction = {}; for (const k of ['P1vsX0', 'P2vsX0', 'P2vsP1']) { const a = crossingEffects[`${k}-S0`]; const b = crossingEffects[`${k}-S1`]; interaction[k] = { sameRemovedLots: J(a.changedLotKeys.removed) === J(b.changedLotKeys.removed), sameAddedLots: J(a.changedLotKeys.added) === J(b.changedLotKeys.added), lotsChanged: [a.parcels.added + a.parcels.removed, b.parcels.added + b.parcels.removed], buildingsChanged: [a.buildings.added + a.buildings.removed + a.buildings.heightChanged, b.buildings.added + b.buildings.removed + b.buildings.heightChanged], southQuayRemovedM2: [a.quayOverlapM2.southRemovedLots, b.quayOverlapM2.southRemovedLots] }; }

// ---------- supplementary: O / D sensitivity (existing landRoute, other access pairs; NOT the matrix boundary) ----------
// pairs mirrored across K1 at the matrix z values (1184 north / 1244 south), x every 40 m along the quay
const sensitivity = { note: 'supplementary; the matrix uses only the fixed O (2030, 1184) / D (2030, 1244). Network S0 = S1 (identical signatures), so S0 cities are used.', pairs: [] };
for (const x of [1950, 1990, 2030, 2070, 2110]) {
  const access = [{ id: 'O', label: `north ${x}`, x, z: 1184 }, { id: 'D', label: `south ${x}`, x, z: 1244 }];
  const row = { x, routes: {} };
  for (const xk of ['X0', 'P1', 'P2']) { const rt = S.landRoute(R[`${xk}-S0`].render, access); row.routes[xk] = rt.reachable ? { networkM: rt.networkM, completeM: rt.completeM, bridgesUsed: rt.bridgesUsed, accessOffsetM: rt.accessOffsetM } : { reachable: false, reason: rt.reason }; }
  sensitivity.pairs.push(row);
}

// ---------- historical runs: do they qualify? ----------
const F = h12.final;
const historical = {
  'HYBRID-12 final F (evidence/hybrid-12.json final)': { conditionsMatch: 'yes: same canal, C2 at P1, DNA, density, landUse (F list), no C1, seed, generator', reproducedBy: 'P1-S1', signaturesEqual: J(F.signatures) === J(runs['P1-S1'].signatures), geometryHashEqual: F.geometryHash === runs['P1-S1'].geometryHash, routeEqual: F.metrics.route.networkM === runs['P1-S1'].route.networkM },
  'FINAL-01 F with P2 (evidence/hybrid-12/final-p1-vs-p2.json F_P2)': { conditionsMatch: 'yes: F inputs with C2 at P2', reproducedBy: 'P2-S1', routeEqual: fP1P2.F_P2.routeM === runs['P2-S1'].route.networkM, byAnchorEqual: fP1P2.F_P2.landUse.byAnchor === (runs['P2-S1'].landUseReport?.byAnchor?.length ?? null), mixedUseFrontageEqual: fP1P2.F_P2.program.mixedUse.activeFrontageM === runs['P2-S1'].program.M.metrics?.mixedUse.activeFrontageM, P2vsP1DirectEqual: fP1P2.P2vsP1.totals.direct === crossingEffects['P2vsP1-S1'].consequences.totals.direct },
  'HYBRID-12 experiment A (none / P1 / P2)': { conditionsMatch: 'no: C1 present, no DNA, no density, no land use', used: false },
  'HYBRID-12 experiment C (program A / B / C)': { conditionsMatch: 'no: C1 present, no C2, different DNA (one stroke, buildings only) and density', used: false },
  'HYBRID-12 baseline O': { conditionsMatch: 'no: no K1, no DNA, no density', used: false },
};

const protectedNow = []; for (const { hash, file } of protectedList) { try { if (await hashFile(file) !== hash) protectedNow.push(file); } catch { protectedNow.push(`${file} (missing)`); } }
const hybridChanged = []; for (const f of hybridFiles) if (await hashFile(f) !== hashesBefore[f]) hybridChanged.push(f);

const out = {
  task: 'LAB-01A Controlled Urban Trade-off Experiment', testedAt: new Date().toISOString(), runner: 'scripts/run-lab-01a.mjs', node: process.version,
  design: {
    variables: { A_crossing: Object.fromEntries(Object.entries(CROSSINGS).map(([k, v]) => [k, v.label])), B_southProgram: Object.fromEntries(Object.entries(PROGRAMS).map(([k, v]) => [k, v.label])) },
    shared: { seed: STUDY.worldSeed, urbanSeed: STUDY.urbanSeed, cell: STUDY.cell, generator: VERSION, mainRoad: 'BASELINE.controlPoints, preset grid', canalK1: K1, existingCrossings: 'C1 absent (as in F); M1 and Venice bridges are generated', dna: 'HYBRID-07 inputs.dna.C (3 x 3 alternating strokes at (1925, 960), r 60 m)', density: DENSITY, northBank: `${north.length} lots Waterfront Commons (F override list)`, access: S.SCENARIO_RULES.access, boundaries: { metrics: '512 m study area (x 1792-2304, z 768-1280)', changes: '1024 m cell (2, 1)', route: 'road-graph distance between O and D snapped <= 40 m; completeM adds access offsets', quay: 'raster 0.25 m over the reference K1 lot polygons (selected on the P1 city without program, as F)' } },
    programAssignment: { method: 'as verify-hybrid-12.mjs: lots of the P1 city with centroid < 32 m from K1 and 1915 < x < 1990; z < 1215 north -> W, else south -> M; overrides carry id + centroid anchor + area (lineage)', north: north.map(p => ({ id: p.id, areaM2: Math.round(U.ringArea(p.polygon)) })), south: south.map(p => ({ id: p.id, areaM2: Math.round(U.ringArea(p.polygon)) })), northAreaM2: Math.round(north.reduce((s, p) => s + U.ringArea(p.polygon), 0)), southAreaM2: Math.round(south.reduce((s, p) => s + U.ringArea(p.polygon), 0)), S1EqualsFOverrideList: sameAsF },
  },
  runs, crossingEffects, programEffects, interaction, odSensitivity: sensitivity, historical,
  notMeasured: ['pedestrian movement and walking time', 'more than one O / D pair', 'population, dwellings or jobs', 'use or footfall on the quay', 'bridge deck clearance and boat navigation under C2', 'bridge cost', 'other seeds, cells or program selections'],
  protectedFiles: { snapshot: path.basename(SNAPSHOT), n: protectedList.length, changed: protectedNow }, hybridSourceUnchangedDuringRun: hybridChanged.length === 0,
};
await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const ok = Object.values(runs).every(r => r.valid && r.reproduced.signaturesEqual && r.reproduced.geometryHashEqual) && Object.values(programEffects).every(p => Object.values(p.invariant).every(Boolean)) && protectedNow.length === 0;
console.log(J({ sameAsF, historical: Object.fromEntries(Object.entries(historical).map(([k, v]) => [k.slice(0, 30), v])), invariant: Object.fromEntries(Object.entries(programEffects).map(([k, v]) => [k, v.invariant])), interaction, protectedChanged: protectedNow }, null, 1));
console.log(ok ? 'LAB-01A: all runs valid, reproducible, invariant holds' : 'LAB-01A: CHECK FAILURES (see JSON)');
