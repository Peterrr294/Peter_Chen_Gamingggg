// HYBRID-09 Design consequences of one committed intervention (pure; page + Node verifier).
//
// Reuses the HYBRID-05 geometry diff (scenario.js geometryDiff / diffSummary) and the existing metric utilities
// (densityField densityMetrics, dnaField morphologyMetrics, landUse landUseMetrics, scenario landRoute). Nothing is simulated.
//
// Every changed building / lot (added, removed, new height) is classified by what the code can establish, nothing more:
//   A direct      it lies where the designer changed an input: inside a changed density or DNA stroke disc, on a lot whose
//                 program changed, or within attributionM (40 m) of changed road / bridge / canal geometry or a changed block
//                 outline (the HYBRID-05.1 spatial-cause radius)
//   B secondary   not direct, but in a block that also holds a direct change (block-local rules of the shared generators:
//                 one parcel depth field per block, building height scaled by the block's largest lot; HYBRID-07 N6)
//   C unexpected  neither: reported for investigation, never hidden
// The classification is spatial co-location, not proven causation.
import { geometryDiff, diffSummary, landRoute, SCENARIO_RULES } from './scenario.js';
import { densityMetrics, normalizeDensity } from './densityField.js';
import { morphologyMetrics, normalizeDna } from './dnaField.js';
import { landUseMetrics, normalizeLandUse } from './landUse.js';

const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
const inPoly = (p, poly) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > p.z) !== (poly[j].z > p.z) && p.x < ((poly[j].x - poly[i].x) * (p.z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) ins = !ins; return ins; };
const J = x => JSON.stringify(x);
const strokeDiff = (a, b) => { const ka = new Set(a.map(J)); const kb = new Set(b.map(J)); return [...a.filter(s => !kb.has(J(s))), ...b.filter(s => !ka.has(J(s)))]; };
const routes = new WeakMap(); const routeOf = render => { if (!routes.has(render)) routes.set(render, landRoute(render)); return routes.get(render); }; // once per generated city
const inDiscs = (discs, p) => discs.some(s => Math.hypot(p.x - s.x, p.z - s.z) < s.r);

// What the designer changed between two applied inputs (by design dimension).
export function inputChanges(a, b) {
  const pick = i => ({ roads: [i.controlPoints, i.preset, i.bridgeEdits?.M1 ?? null], bridges: Object.fromEntries(Object.entries(i.bridgeEdits ?? {}).filter(([k]) => k !== 'M1')), canal: i.canal ?? null, density: normalizeDensity(i.density ?? []), dna: normalizeDna(i.dna ?? []), landUse: normalizeLandUse(i.landUse ?? []) });
  const pa = pick(a); const pb = pick(b);
  return Object.fromEntries(Object.keys(pa).map(k => [k, J(pa[k]) !== J(pb[k])]));
}

export function consequences(prev, cur, { win, phi = null } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const changed = inputChanges(prev.input, cur.input);
  const d = geometryDiff(prev, cur, win, SCENARIO_RULES, { attribution: false }); const sum = diffSummary(d); // HYBRID-12: no HYBRID-05.1 attribution (classified below)
  const dDisc = strokeDiff(normalizeDensity(prev.input.density ?? []), normalizeDensity(cur.input.density ?? []));
  const gDisc = strokeDiff(normalizeDna(prev.input.dna ?? []), normalizeDna(cur.input.dna ?? []));
  const progOf = r => new Map(r.render.parcels.filter(p => p.program).map(p => [p.id, p.program]));
  const pa = progOf(prev); const pb = progOf(cur); const luLots = new Set([...pa.keys(), ...pb.keys()].filter(id => pa.get(id) !== pb.get(id)));
  const lotPolys = [...prev.render.parcels, ...cur.render.parcels].filter(p => luLots.has(p.id)).map(p => p.polygon);
  // changed infrastructure / block-outline geometry (as polylines), for the 40 m spatial-cause radius
  const G = [...['road', 'bridge', 'canal'].flatMap(k => [...d[k].added.pieces, ...d[k].removed.pieces].map(p => p.points)), ...(d.blocks ? [...d.blocks.added, ...d.blocks.removed].map(b => [...b.polygon, b.polygon[0]]) : [])];
  const R = SCENARIO_RULES.attributionM;
  // segments of G in a 40 m grid (each segment registered in every cell its R-expanded box touches)
  const cellM = 40; const grid = new Map(); const key = (i, j) => `${i},${j}`;
  for (const line of G) for (let i = 1; i < line.length; i += 1) { const a = line[i - 1]; const b = line[i]; for (let gx = Math.floor((Math.min(a.x, b.x) - R) / cellM); gx <= Math.floor((Math.max(a.x, b.x) + R) / cellM); gx += 1) for (let gz = Math.floor((Math.min(a.z, b.z) - R) / cellM); gz <= Math.floor((Math.max(a.z, b.z) + R) / cellM); gz += 1) { const k = key(gx, gz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a, b]); } }
  const nearG = p => (grid.get(key(Math.floor(p.x / cellM), Math.floor(p.z / cellM))) ?? []).some(([a, b]) => { const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0; return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) <= R; });
  const direct = poly => { const c = cen(poly); return inDiscs(dDisc, c) || inDiscs(gDisc, c) || lotPolys.some(l => inPoly(c, l)) || (G.length > 0 && nearG(c)); };
  const blocks = [...cur.render.blocks, ...prev.render.blocks]; const blockOf = poly => { const c = cen(poly); return blocks.find(b => inPoly(c, b.polygon))?.id ?? null; };
  const items = [...d.buildings.added.map(p => ({ poly: p, what: 'building added' })), ...d.buildings.removed.map(p => ({ poly: p, what: 'building removed' })), ...d.buildings.heightChanged.map(b => ({ poly: b.polygon, what: 'building height' })), ...d.parcels.added.map(p => ({ poly: p, what: 'lot added' })), ...d.parcels.removed.map(p => ({ poly: p, what: 'lot removed' }))];
  for (const it of items) { it.direct = direct(it.poly); it.block = blockOf(it.poly); }
  const directBlocks = new Set(items.filter(i => i.direct && i.block).map(i => i.block));
  for (const it of items) it.cls = it.direct ? 'direct' : it.block && directBlocks.has(it.block) ? 'secondary' : 'unexpected';
  const count = cls => Object.fromEntries(['building added', 'building removed', 'building height', 'lot added', 'lot removed'].map(w => [w, items.filter(i => i.cls === cls && i.what === w).length]));
  const classes = { direct: count('direct'), secondary: count('secondary'), unexpected: count('unexpected') };
  const total = o => Object.values(o).reduce((s, v) => s + v, 0);
  // metrics before / after (cell, plus the edited density / DNA areas)
  const dm = r => densityMetrics(r.render); const before = dm(prev); const after = dm(cur);
  const region = [...dDisc, ...gDisc];
  const realised = dDisc.length ? { before: densityMetrics(prev.render, dDisc).far, after: densityMetrics(cur.render, dDisc).far } : null;
  const morph = gDisc.length ? (() => { const a = morphologyMetrics(prev.render, { region: gDisc }); const b = morphologyMetrics(cur.render, { region: gDisc }); return { storeyM: [a.meanStoreyM, b.meanStoreyM], aspect: [a.aspect.median, b.aspect.median], meanFootprintM2: [a.meanFootprintM2, b.meanFootprintM2] }; })() : null;
  const open = r => (r.render.openSpaces ?? []).reduce((s, o) => s + o.areaM2, 0);
  const lu = luLots.size ? { lots: luLots.size, before: landUseMetrics(prev.render, [...luLots]), after: landUseMetrics(cur.render, [...luLots]) } : null;
  const ra = routeOf(prev.render); const rb = routeOf(cur.render);
  return {
    changedInputs: Object.keys(changed).filter(k => changed[k]),
    infrastructure: { roadM: sum.roadM, bridgeDeckM: sum.bridgeDeckM, bridges: sum.bridges, canalM: sum.canalM, waterAreaM2: [prev.validity.geometry.waterAreaM2, cur.validity.geometry.waterAreaM2], blocks: sum.blocks ? { added: sum.blocks.added.cell, removed: sum.blocks.removed.cell } : null },
    parcels: sum.parcels, buildings: { ...sum.buildings, heightChanged: d.buildings.heightChanged.length },
    coverage: { cell: [before.siteCoverage, after.siteCoverage], buildings: [before.buildings, after.buildings], floorAreaM2: [before.floorAreaM2, after.floorAreaM2] },
    densityRealisedFar: realised, dnaMorphology: morph, openSpaceM2: [open(prev), open(cur)], landUse: lu ? { lots: lu.lots, buildings: [lu.before.buildings, lu.after.buildings], coverage: [lu.before.siteCoverage, lu.after.siteCoverage] } : null,
    access: { reachable: [ra.reachable, rb.reachable], networkM: [ra.networkM ?? null, rb.networkM ?? null], bridgesUsed: [ra.bridgesUsed ?? [], rb.bridgesUsed ?? []] },
    classes, totals: { direct: total(classes.direct), secondary: total(classes.secondary), unexpected: total(classes.unexpected) },
    unexpected: items.filter(i => i.cls === 'unexpected').slice(0, 20).map(i => ({ what: i.what, at: (({ x, z }) => ({ x: Math.round(x), z: Math.round(z) }))(cen(i.poly)), block: i.block })),
    editedRegion: { densityStrokes: dDisc.length, dnaStrokes: gDisc.length, lots: luLots.size, infraPieces: G.length, discs: region },
    ms: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
  };
}
