// CITY-03A Parts C-D: DNA decay samples, and pure Manhattan (A) / pure Venice (B) / co-growth (C) geometry on the SAME
// chunks and World Seed along the transect from the Manhattan core (-5, 2) to the Venice core (-1, 0); hybrid blocks with
// provenance and validity. Normal geometry only (no DNA colouring). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-03a-hybrid.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { CoGrowthWorld, INFLUENCE_03A } from '../experiments/city-03a/CoGrowthWorld.js';
import { influenceAt } from '../experiments/city-02d/influence.js';
import { validateBuilding } from '../experiments/play-01a/geometry.js';
import { findCrossings } from '../experiments/seed-terrain/NetworkGenerator.js';

const M = 'manhattanGrid', V = 'veniceWaterNetwork'; const MO = { x: -5120, z: 2048 }, VO = { x: -1024, z: 0 };
const out = { task: 'CITY-03A DNA decay and hybrid morphology (Node)', node: process.version, influence: INFLUENCE_03A, decay: [], worlds: {}, transect: [], hybridBlocks: {}, checks: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
const tagOf = e => /01D adopt/.test(e.source ?? '') ? 'adopted' : /01E lane/.test(e.source ?? '') ? 'lane' : /01D stitch/.test(e.source ?? '') ? 'stitch' : 'kept';
const near = (pts, p) => { let d = Infinity; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const dx = b.x - a.x, dz = b.z - a.z; const l = dx * dx + dz * dz || 1; const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)); d = Math.min(d, Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u)); } return d; };
const sources = [{ id: 'origin-1', dna: M, ...MO }, { id: 'origin-2', dna: V, ...VO }];

// ---------- C1-C3: decay samples along the transect and across chunk edges ----------
for (let k = 0; k <= 12; k++) { const t = k / 12; const x = MO.x + (VO.x - MO.x) * t, z = MO.z + (VO.z - MO.z) * t; const r = influenceAt(sources, x, z, INFLUENCE_03A); const m = influenceAt([sources[0]], x, z, INFLUENCE_03A).strength, v = influenceAt([sources[1]], x, z, INFLUENCE_03A).strength; out.decay.push({ t: +t.toFixed(3), x: Math.round(x), z: Math.round(z), chunk: [Math.round(x / 1024), Math.round(z / 1024)], manhattan: +m.toFixed(4), venice: +v.toFixed(4), strength: r.strength, relativeVenice: r.relative ? +(r.relative[V] ?? 0).toFixed(4) : null }); }
const jumps = []; for (const x of [-4608, -3584, -2560, -1536]) { const a = influenceAt(sources, x - 0.01, 1024, INFLUENCE_03A), b = influenceAt(sources, x + 0.01, 1024, INFLUENCE_03A); jumps.push(Math.abs((a.absolute[V] ?? 0) - (b.absolute[V] ?? 0)) + Math.abs((a.absolute[M] ?? 0) - (b.absolute[M] ?? 0))); }
const far = influenceAt(sources, 9000, -9000, INFLUENCE_03A);
check('decay-continuous', 'influence decays continuously in world space (1 - smoothstep 1,024-4,096 m): both DNAs overlap between the cores at the current 4.6 km spacing, no jump across chunk edges (< 1e-4 over 0.02 m), and far from both origins no influence is reported (no artificial 50/50)', out.decay.some(d => d.manhattan > 0.3 && d.venice > 0.3) && Math.max(...jumps) < 1e-4 && !far.significant && far.relative === null && out.decay.every((d, i) => i === 0 || d.manhattan <= out.decay[i - 1].manhattan + 1e-9), { decay: out.decay, jumps, far });

// ---------- A / B / C on the same chunks ----------
const PATH_M = [[-4, 2], [-4, 1], [-3, 1], [-2, 1], [-2, 0]]; const PATH_V = [[-2, 0], [-2, 1], [-3, 1], [-4, 1], [-4, 2]];
function build(kind) {
  const w = new CoGrowthWorld({ worldSeed: 6202 }); const res = [];
  if (kind !== 'B') { w.apply({ kind: 'plant', dna: M, gx: -5, gy: 2 }); }
  if (kind !== 'A') { w.apply({ kind: 'plant', dna: V, gx: -1, gy: 0 }); }
  for (const o of [...w.origins]) w.apply({ kind: 'found', originId: o.id });
  const plan = kind === 'A' ? PATH_M.map(c => [M, ...c]) : kind === 'B' ? PATH_V.map(c => [V, ...c]) : [[M, -4, 2], [V, -2, 0], [M, -4, 1], [M, -3, 1], [M, -2, 1], [V, -2, 1]];
  for (const [city, gx, gy] of plan) { if (w.world.chunkAt(gx, gy)) { res.push([city, gx, gy, 'occupied']); continue; } const t = performance.now(); const r = w.apply({ kind: 'grow', city, gx, gy }); res.push([city, gx, gy, r.accepted ? 'committed' : r.reason, Math.round(performance.now() - t)]); console.log(kind, city[0], gx, gy, r.accepted, Math.round(performance.now() - t) + 'ms', (r.reason ?? '').slice(0, 100)); }
  return { w, res };
}
const W = {}; for (const k of ['C', 'A', 'B']) { W[k] = build(k); out.worlds[k] = { growth: W[k].res, hash: W[k].w.stateHash(), cells: W[k].w.committedCells().map(c => [c.chunkId, c.cityId]) }; }
// geometry of every committed region of one world
function geometry(w) {
  const g = w.session.growth; const all = { e: [], b: [], p: [], u: [], regions: new Map() };
  w.run(() => { for (const [id, L] of g.layers) { const ch = w.world.chunks.get(id); all.regions.set(id, { cityId: ch.cityId, hybrid: ch.outputs.hybrid ?? null }); for (const e of L.city.network.edges) all.e.push({ ...e, region: id }); for (const bl of L.city.blocks.blocks) all.b.push({ ...bl, region: id }); const r = g.renderOf(id); for (const p of r.parcels) all.p.push({ ...p, region: id }); for (const x of r.buildings) all.u.push({ ...x, region: id }); } });
  return all;
}
const G = { A: geometry(W.A.w), B: geometry(W.B.w), C: geometry(W.C.w) };
// seven transect windows (300 x 300 m) at t = 0, 1/6, ..., 1
for (let k = 0; k <= 6; k++) {
  const t = k / 6; const p = { x: MO.x + (VO.x - MO.x) * t, z: MO.z + (VO.z - MO.z) * t }; const Wn = { x0: p.x - 150, x1: p.x + 150, z0: p.z - 150, z1: p.z + 150 }; const inW = v => v.x >= Wn.x0 && v.x <= Wn.x1 && v.z >= Wn.z0 && v.z <= Wn.z1; const km2 = 0.09;
  const r = influenceAt(sources, p.x, p.z, INFLUENCE_03A); const row = { t: +t.toFixed(3), point: { x: Math.round(p.x), z: Math.round(p.z) }, chunk: `c_${Math.round(p.x / 1024)}_${Math.round(p.z / 1024)}`, influence: { manhattan: +(influenceAt([sources[0]], p.x, p.z, INFLUENCE_03A).strength).toFixed(3), venice: +(influenceAt([sources[1]], p.x, p.z, INFLUENCE_03A).strength).toFixed(3), relativeVenice: r.relative ? +(r.relative[V] ?? 0).toFixed(3) : null } };
  for (const k2 of ['A', 'B', 'C']) {
    const a = G[k2]; const es = a.e.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel' && e.points.some(inW)); if (!es.length && !a.p.some(x => inW(cen(x.polygon)))) { row[k2] = null; continue; }
    let sx = 0, sz = 0, tot = 0; for (const e of es) { const an = e.axisDeg * Math.PI / 180 * 4; sx += Math.cos(an) * e.length; sz += Math.sin(an) * e.length; tot += e.length; }
    const tags = {}; for (const e of es) tags[tagOf(e)] = (tags[tagOf(e)] ?? 0) + 1; const bl = a.b.filter(x => inW(cen(x.polygon))); const pa = a.p.filter(x => inW(cen(x.polygon))); const bu = a.u.filter(x => inW(cen(x.footprint.polygon)));
    const fr = pa.map(x => (x.frontages ?? []).reduce((s, f) => s + f.length, 0)).filter(v => v > 0); const pArea = pa.reduce((s, x) => s + (x.area ?? 0), 0); const fArea = bu.reduce((s, x) => s + (x.footprintArea ?? 0), 0);
    const regions = [...new Set([...es.map(e => e.region), ...pa.map(x => x.region)])].sort();
    row[k2] = { regions: regions.map(id => `${id}:${a.regions.get(id).cityId === M ? 'M' : 'V'}${a.regions.get(id).hybrid ? '+hybrid' : ''}`), roads: { edges: es.length, kmPerKm2: +(tot / 1000 / km2).toFixed(1), orientation: tot ? +(Math.hypot(sx, sz) / tot).toFixed(3) : null, axisDeg: tot ? +(((Math.atan2(sz, sx) * 180 / Math.PI / 4) % 90 + 90) % 90).toFixed(1) : null, provenance: tags }, blocks: { n: bl.length, areaP50: q(bl.map(x => x.area), .5) }, parcels: { n: pa.length, areaP50: q(pa.map(x => x.area), .5), frontageP50: q(fr, .5) }, buildings: { n: bu.length, coverage: pArea ? +(fArea / pArea).toFixed(3) : null, heightP50: q(bu.map(x => x.height), .5) } };
  }
  out.transect.push(row); console.log('transect', k, row.chunk, JSON.stringify(row.influence), ['A', 'B', 'C'].map(k2 => row[k2] ? `${k2}: ${row[k2].regions.join('/')} roads ${row[k2].roads.edges} o=${row[k2].roads.orientation} prov=${JSON.stringify(row[k2].roads.provenance)} parcel ${row[k2].parcels.areaP50} cov ${row[k2].buildings.coverage} h ${row[k2].buildings.heightP50}` : `${k2}: -`).join(' | '));
}
// ---------- D6: hybrid blocks with provenance and validity (world C) ----------
const wc = W.C.w; const gC = wc.session.growth; const hybrids = [...wc.world.chunks.values()].filter(c => c.outputs?.hybrid);
for (const ch of hybrids) {
  const id = ch.chunkId; const res = wc.run(() => {
    const L = gC.layers.get(id); const roads = L.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel'); const ps = gC.parcelsOf(id).parcels; const bs = gC.buildingsOf(id).buildings; const H = wc.session.hybrids.get(id);
    const byId = new Map(ps.map(p => [p.id, p])); let invalid = 0; for (const b of bs) if (!validateBuilding(b, byId.get(b.parcelId), (L.worldTerrain ?? L.terrain).fields).ok) invalid++;
    const blocks = []; for (const bl of L.city.blocks.blocks) { const tags = new Set(); for (const v of bl.polygon) for (const e of roads) if (near(e.points, v) < e.width / 2 + 6) tags.add(tagOf(e)); if (!(tags.has('kept') && (tags.has('adopted') || tags.has('lane')))) continue; const c = cen(bl.polygon); const pp = ps.filter(p => p.blockId === bl.id); const bb = bs.filter(x => pp.some(p => p.id === x.parcelId)); const s = H.field.sample(c.x, c.z); blocks.push({ id: bl.id, centre: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) }, boundedBy: [...tags].sort(), area: Math.round(bl.area), influence: { primary: +s.primaryInfluence.toFixed(3), secondary: +s.secondaryInfluence.toFixed(3), w: +s.w.toFixed(3) }, parcels: pp.length, parcelP50: q(pp.map(p => p.area), .5), buildings: bb.length, heightP50: q(bb.map(x => x.height), .5) }); }
    return { grownBy: ch.cityId, primary: ch.outputs.hybrid.primary, secondary: ch.outputs.hybrid.secondary, rules: ch.outputs.hybrid.rules, validity: { streets: roads.length, buildings: bs.length, invalidBuildings: invalid, crossings: findCrossings(roads).length, parcelsWithoutFrontage: ps.filter(p => !(p.frontages ?? []).length).length }, hybridBlocks: blocks.length, examples: blocks.filter(b => b.parcels > 0 && b.buildings > 0).sort((a, b) => b.influence.secondary - a.influence.secondary).slice(0, 4) };
  });
  out.hybridBlocks[id] = res; console.log('hybrid', id, res.grownBy[0], JSON.stringify(res.rules), 'blocks', res.hybridBlocks, JSON.stringify(res.validity));
}
const ids = gC.world ? null : null; void ids;
const allB = wc.run(() => [...gC.layers.keys()].flatMap(id => gC.renderOf(id).buildings.map(b => b.id))); const dupB = allB.length - new Set(allB).size;
const best = Object.entries(out.hybridBlocks).flatMap(([id, h]) => h.examples.map(e => ({ region: id, ...e, validity: h.validity, rules: h.rules })));
check('hybrid-block', 'at least one block in a co-growth region is bounded by kept streets of the growing DNA AND streets adopted or subdivided under the other DNA, holds parcels and buildings generated with the blended weight at its position, in a region with 0 invalid buildings, 0 crossings and no duplicate building ownership', best.some(b => b.parcels > 0 && b.buildings > 0 && b.influence.w > 0.05 && b.validity.invalidBuildings === 0 && b.validity.crossings === 0) && dupB === 0, { examples: best.slice(0, 4), duplicateBuildingIds: dupB });
// Manhattan primary grid stays canonical where Manhattan dominates
const mCore = G.C.e.filter(e => e.region === 'c_-5_2' && e.roadClass === 'primary' && e.kind !== 'canal'); const off = mCore.filter(e => Math.min(e.axisDeg % 90, 90 - (e.axisDeg % 90)) > 0.5);
check('manhattan-canonical', 'Manhattan primary streets keep the canonical north-aligned grid in its core (axis 0 or 90 deg within 0.5 deg); kept base streets are never rotated by the negotiation', mCore.length > 0 && off.length === 0, { primaries: mCore.length, off: off.map(e => e.axisDeg) });
// geometry responds to the local mixed policy: the C region differs from A on the same chunk and terrain
const sameTerrain = ['c_-3_1', 'c_-2_1', 'c_-4_1'].map(id => { const [gx, gy] = id.slice(2).split('_').map(Number); return { id, A: W.A.w.world.chunkAt(gx, gy) ? W.A.w.cellSignature(gx, gy) : null, C: W.C.w.world.chunkAt(gx, gy) ? W.C.w.cellSignature(gx, gy) : null }; });
const identical = new Set(sameTerrain.filter(s => s.A && s.A === s.C).map(s => s.id)); const diff = out.transect.filter(r => identical.has(r.chunk) && r.A && r.C && r.C.regions.some(x => x.includes('hybrid')) && (JSON.stringify(r.A.roads.provenance) !== JSON.stringify(r.C.roads.provenance) || r.A.parcels.areaP50 !== r.C.parcels.areaP50));
check('geometry-responds', 'on chunks whose committed terrain is identical in A and C (signatures equal), the co-growth geometry differs from pure Manhattan in road provenance and parcel grain; chunks whose terrain differs (inside the Venice founding taper) are reported, not compared', diff.length >= 2, { sameTerrain, comparedWindows: diff.map(r => [r.t, r.chunk]), terrainDiffers: sameTerrain.filter(s => s.A && s.C && s.A !== s.C).map(s => s.id) });
await mkdir('experiments/city-03a/evidence', { recursive: true });
await writeFile('experiments/city-03a/evidence/hybrid-evidence.json', JSON.stringify(out, null, 2));
await writeFile('experiments/city-03a/evidence/hybrid-history.json', JSON.stringify(W.C.w.export(), null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify({ hashes: Object.fromEntries(Object.entries(out.worlds).map(([k, v]) => [k, v.hash])) }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
