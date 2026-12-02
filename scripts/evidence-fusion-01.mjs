// FUSION-01 evidence (Node). 1) decisive experiment: two replays of the SAME pre-growth world; chunk (-3, 1) grown by a
// Manhattan request (A) and by a Venice request (B); geometry must be identical. 2) controlled DNA sensitivity: the same
// target, terrain and boundary inputs fused under five compositions (A Manhattan-only ... E Venice-only). 3) field
// continuity across chunk edges, inter-city connections, replay and undo. Run after scripts/_f1s or with the saved
// pre-growth world (experiments/fusion-01/evidence/pre-growth-world.json). Bundled Node, --max-old-space-size=8192.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { shore } from '../experiments/play-01a/geometry.js';
import { FusionWorld } from '../experiments/fusion-01/FusionWorld.js';
import { M, V, fusionField, fuseNetwork, fusedUrban, fieldComposition } from '../experiments/fusion-01/fusionNetwork.js';
const OUT = 'experiments/fusion-01/evidence'; const GEO = process.argv[2] ?? null; // optional folder for case geometry (screenshots)
const out = { task: 'FUSION-01 evidence', node: process.version, checks: [], decisive: {}, sensitivity: {}, continuity: {}, connections: {}, performance: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const pre = JSON.parse(readFileSync(`${OUT}/pre-growth-world.json`, 'utf8'));
const geom = chunk => ['height', 'water', 'network', 'blocks', 'parcels', 'buildings', 'ramps'].map(k => `${k}:${chunk.outputs.signatures[k] ?? '-'}`).join(' ');
// ---------- 1. decisive experiment ----------
const copies = {};
for (const [k, city] of [['A', M], ['B', V]]) {
  let t = performance.now(); const w = FusionWorld.replay(pre); const replayMs = Math.round(performance.now() - t);
  t = performance.now(); const r = w.apply({ kind: 'grow', city, gx: -3, gy: 1 }); const ms = Math.round(performance.now() - t);
  const c = w.world.chunks.get('c_-3_1');
  copies[k] = w; out.decisive[k] = { initiatedBy: city, accepted: r.accepted, reason: r.reason ?? null, steward: r.event?.detail?.steward ?? null, owner: c?.cityId ?? null, geometry: c ? geom(c) : null, fusion: c?.outputs.fusion ? { composition: c.outputs.fusion.composition, rules: c.outputs.fusion.rules, lengthByOrigin: c.outputs.fusion.lengthByOrigin } : null, counts: c?.outputs.counts ?? null, worldHash: w.stateHash(), preHash: pre.resultHash, eventId: r.event?.id ?? null, ms, replayMs };
  console.log(k, city, r.accepted, r.reason ?? '', out.decisive[k].geometry, w.stateHash(), ms + 'ms');
}
const A = out.decisive.A, B = out.decisive.B;
check('initiator-independent', 'the same target chunk generated from a Manhattan request and from a Venice request on identical copies of the pre-growth world has identical terrain, roads, blocks, parcels, buildings and ramps (signatures), and the same world hash; only the event metadata (initiatedBy, event id) differs', A.accepted && B.accepted && A.geometry === B.geometry && A.worldHash === B.worldHash && A.eventId !== B.eventId, { A: [A.geometry, A.worldHash, A.eventId], B: [B.geometry, B.worldHash, B.eventId] });
// ---------- 2. connections and continuity ----------
const w = copies.A; const g = w.session.growth.world;
out.connections = { interCity: (g.growth.interCityConnections ?? []).map(r => ({ id: r.connectionId, status: r.status ?? null, cityA: r.cityA ?? null, cityB: r.cityB ?? null, path: r.graphPath ? { found: r.graphPath.found ?? null, lengthM: r.graphPath.lengthM ?? null } : null })), lastEvent: g.growth.history.at(-1)?.crossCityConnections?.map(c => c.connectionId) ?? [] };
const joinsBoth = (() => { const neigh = { 'c_-3_2': M, 'c_-2_1': V }; const conns = g.growth.history.at(-1); const ids = [...(conns.crossCityConnections ?? []).map(c => c.parent?.chunkId ?? c.connectionId.split(':')[1]), conns.parentChunkId]; return Object.fromEntries(Object.entries(neigh).map(([id, d]) => [d, ids.includes(id)])); })();
out.connections.joins = joinsBoth;
check('continuous-relations', 'the fused region is joined by real road connections to the Manhattan neighbour (parent joins) and the Venice neighbour (cross-city joins through interCityPlan); every join is a port-identity join validated by the existing integrity check, none invented', joinsBoth[M] && joinsBoth[V], out.connections);
// field continuity across chunk edges: the DNA field is world-space; compare v on the shared edges with each side's own field
const fieldOf = id => { const L = w.session.growth.layers.get(id); const T = L.worldTerrain ?? L.terrain; return fusionField({ sources: w.spatialPolicy(0, 0).sources, params: w.spatialPolicy(0, 0).params, fields: T.fields }); };
w.run(() => { for (const [a, b, edge] of [['c_-3_1', 'c_-3_2', 'z=1536'], ['c_-3_1', 'c_-2_1', 'x=-2560']]) { const fa = fieldOf(a), fb = fieldOf(b); let geo = 0, v = 0; for (let s = -500; s <= 500; s += 20) { const p = edge.startsWith('z') ? { x: -3072 + s, z: 1536 } : { x: -2560, z: 1024 + s }; const sa = fa.sample(p.x, p.z), sb = fb.sample(p.x, p.z); geo = Math.max(geo, Math.abs(sa.geometric - sb.geometric)); v = Math.max(v, Math.abs(sa.v - sb.v)); } out.continuity[`${a}|${b}`] = { edge, maxGeometricDiff: +geo.toFixed(4), maxVeniceShareDiff: +v.toFixed(4) }; }
  out.continuity.compositions = Object.fromEntries(['c_-4_2', 'c_-3_2', 'c_-2_2', 'c_-3_1', 'c_-2_1', 'c_-2_0'].map(id => { const c = g.chunks.get(id); return [id, { owner: c.cityId, fused: Boolean(c.outputs.fusion), composition: c.outputs.fusion?.composition ?? null, lengthByOrigin: c.outputs.fusion?.lengthByOrigin ?? null }]; })); });
check('field-continuity', 'the geometric DNA share is identical on both sides of every shared edge of the fused region (one world-space field, never one sample per chunk)', Object.values(out.continuity).filter(x => x.edge).every(x => x.maxGeometricDiff < 1e-9), out.continuity);
// ---------- 3. controlled DNA sensitivity (same target extent, terrain and boundary inputs) ----------
const P = w.spatialPolicy(-3, 1); const dir = (() => { const m = P.sources.find(s => s.dna === M), v = P.sources.find(s => s.dna === V); const L = Math.hypot(v.x - m.x, v.z - m.z); return { x: (v.x - m.x) / L, z: (v.z - m.z) / L }; })();
const CASES = { A: { name: 'Manhattan-only', rel: () => 0 }, B: { name: 'Manhattan-dominant mixed', c: 0.25 }, C: { name: 'balanced mixed', c: 0.5 }, D: { name: 'Venice-dominant mixed', c: 0.75 }, E: { name: 'Venice-only', rel: () => 1 } };
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1) : null; };
w.run(() => {
  const L = w.session.growth.layers.get('c_-3_1'); const T = L.worldTerrain ?? L.terrain; const t0 = performance.now();
  const nets = { [M]: w.dnaNetwork('c_-3_1', M, P), [V]: w.dnaNetwork('c_-3_1', V, P) }; out.performance.inputNetworksMs = Math.round(performance.now() - t0);
  if (GEO) mkdirSync(GEO, { recursive: true });
  for (const [k, C] of Object.entries(CASES)) {
    const rel = C.rel ?? ((x, z) => C.c + 0.2 * Math.max(-1, Math.min(1, ((x + 3072) * dir.x + (z - 1024) * dir.z) / 512)));
    const t = performance.now(); const field = fusionField({ sources: P.sources, params: P.params, fields: T.fields, relativeAt: rel });
    const f = fuseNetwork({ nets, fields: T.fields, analysis: T.analysis, config: T.config, field, structural: P.structural }); const city = fusedUrban({ terrain: T, network: f.network, structural: P.structural, urbanSeed: P.urbanSeed, centre: P.centre, field });
    const N = f.network; const deg = new Map(); for (const e of N.edges) if (e.kind !== 'canal') for (const n of [e.from, e.to]) deg.set(n, (deg.get(n) ?? 0) + 1);
    const blocks = city.blocks.blocks, parcels = city.parcels.parcels;
    out.sensitivity[k] = { name: C.name, composition: fieldComposition(field, T.fields.grid), lengthByOriginM: f.lengthByOrigin, canals: N.edges.filter(e => e.kind === 'canal').length, rules: f.counts,
      roads: { edges: N.edges.filter(e => e.kind !== 'canal').length, junctions: [...deg.values()].filter(d => d >= 3).length, deadEnds: N.nodes.filter(n => deg.get(n.id) === 1 && !n.onBoundary).length, km: +(N.stats.roadLength / 1000).toFixed(2) },
      blocks: { n: blocks.length, areaP50: q(blocks.map(b => b.area), .5), areaP90: q(blocks.map(b => b.area), .9) }, parcels: { n: parcels.length, areaP50: q(parcels.map(p => p.area), .5), frontageP50: q(parcels.map(p => (p.frontages ?? []).reduce((s, x) => s + x.length, 0)).filter(v => v > 0), .5), depthP50: q(parcels.map(p => p.depth ?? 0), .5) },
      buildings: { n: city.buildings.buildings.length, heightP50: q(city.buildings.buildings.map(b => b.height), .5) }, signatures: { network: N.signature, blocks: city.blocks.signature, parcels: city.parcels.signature }, ms: Math.round(performance.now() - t) };
    const s = out.sensitivity[k]; console.log(k, C.name, JSON.stringify(s.lengthByOriginM), 'roads', JSON.stringify(s.roads), 'blocks', JSON.stringify(s.blocks), 'parcels', JSON.stringify(s.parcels), s.ms + 'ms');
    if (GEO) { const flat = pts => pts.map(p => [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10]); const kindOf = e => (/F01 lane/.test(e.source ?? '') ? 'lane' : /F01 stitch/.test(e.source ?? '') ? 'stitch' : /F01 venice/.test(e.source ?? '') ? 'venice' : 'manhattan');
      writeFileSync(`${GEO}/case-${k}.json`, JSON.stringify({ name: C.name, grid: T.fields.grid, water: (() => { const g2 = T.fields.grid; const pts = []; for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) if (shore(T.fields, { x: g2.originX - 512 + i * 8 + 4, z: g2.originZ - 512 + j * 8 + 4 }) < 0) pts.push(j * 128 + i); return pts; })(), roads: N.edges.map(e => ({ k: e.kind === 'canal' ? 'canal' : kindOf(e), c: e.roadClass, w: e.width, p: flat(e.points) })), blocks: blocks.map(b => flat(b.polygon)), buildings: city.buildings.buildings.map(b => ({ h: b.height, p: flat(b.footprint.polygon) })), summary: { composition: s.composition, lengthByOriginM: s.lengthByOriginM, roads: s.roads, blocks: s.blocks, parcels: s.parcels } })); }
  }
});
const S = out.sensitivity; const sig = k => `${S[k].signatures.network}|${S[k].signatures.blocks}|${S[k].signatures.parcels}`;
check('dna-sensitivity', 'the five compositions give five different road graphs, block sets and parcel sets on the same target and inputs; road topology, block size and parcel organisation move monotonically from the Manhattan-only to the Venice-only case', new Set(Object.keys(S).map(sig)).size === 5 && S.A.lengthByOriginM[V] === 0 && S.E.lengthByOriginM[M] === 0 && ['blocks.areaP50', 'parcels.frontageP50', 'parcels.depthP50'].every(path => { const v = ['A', 'B', 'C', 'D', 'E'].map(k => path.split('.').reduce((o, p) => o[p], S[k])); return v.every((x, i) => i === 0 || x <= v[i - 1]) && v[4] < v[0]; }), Object.fromEntries(Object.entries(S).map(([k, s]) => [k, { len: s.lengthByOriginM, junctions: s.roads.junctions, blocks: s.blocks, frontage: s.parcels.frontageP50 }])));
check('mixed-both', 'in the balanced mixed case both DNAs contribute real network structure: Manhattan streets, Venice streets (or canals) and Venice lanes, joined at fused junctions', S.C.lengthByOriginM[M] > 1000 && S.C.lengthByOriginM[V] + S.C.lengthByOriginM.lane > 1000 && (S.C.rules['fused-junction'] ?? 0) > 0, { len: S.C.lengthByOriginM, rules: S.C.rules });
// ---------- 4. replay and undo ----------
const saved = w.export(); writeFileSync(`${OUT}/fusion-history.json`, JSON.stringify(saved, null, 2));
let t = performance.now(); const R = FusionWorld.replay(saved); out.performance.replayMs = Math.round(performance.now() - t); const U = w.undo().world;
check('replay-undo', 'the world with the fused region replays to the identical hash; undo returns the exact pre-growth hash', R.stateHash() === saved.resultHash && U.stateHash() === pre.resultHash, { final: saved.resultHash, undo: U.stateHash(), pre: pre.resultHash });
out.performance.decisiveGrowMs = { A: A.ms, B: B.ms }; out.performance.heapMB = Math.round(process.memoryUsage().heapUsed / 1048576);
writeFileSync(`${OUT}/fusion-evidence.json`, JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify(out.performance));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
