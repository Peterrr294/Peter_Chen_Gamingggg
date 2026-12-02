// GROWTH-01B origin-region baseline audit (read-only; the origin region is never regenerated).
// Classifies the road components of the origin region c_-4_0 with the G01B land-traversal classifier, then every parcel by
// the components its frontage roads belong to. Repeated after growth (root reach can arrive through new regions).
// Writes experiments/directional-growth/evidence/growth-01b-origin-baseline.json.
import { writeFileSync } from 'node:fs';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { cityRoot, chunkComponents, analyseChunkTraversal } from '../experiments/city-of-cities/NetworkIntegrity.js';

const ORIGIN = 'c_-4_0';
function audit(s, label) {
  const w = s.world; const chunk = w.chunks.get(ORIGIN); const L = s.layers.get(ORIGIN);
  const network = L.city.network; const fields = (L.worldTerrain ?? L.terrain).fields; const { reach } = cityRoot(w, chunk.cityId);
  const layersOf = id => { const l = s.layers.get(id); return l ? { fields: (l.worldTerrain ?? l.terrain).fields, network: l.city.network } : null; };
  const comps = analyseChunkTraversal(w, chunk, network, fields, reach, layersOf);
  const raw = chunkComponents(ORIGIN, chunk.outputs.roadGraph); const compOfNode = new Map(); raw.forEach(c => c.nodes.forEach(n => compOfNode.set(n, c.componentId)));
  const classOf = new Map(comps.map(c => [c.componentId, c.class])); const edgeById = new Map(network.edges.map(e => [e.id, e]));
  const edgeClass = id => { const e = edgeById.get(id); return e ? classOf.get(compOfNode.get(e.from)) : 'unknown'; };
  const parcels = L.city.parcels.parcels; const built = new Set(s.buildingsOf(ORIGIN).buildings.map(b => b.parcelId));
  const rows = { rootAccess: 0, rootViaSecondaryFrontage: 0, orphanOnly: 0, geographicOnly: 0, unresolvedOnly: 0, other: 0 }; const pieces = {};
  for (const p of parcels) {
    const classes = [...new Set((p.frontages ?? []).map(f => edgeClass(f.edgeId)))];
    const primary = edgeClass(p.frontageRoadId);
    let k;
    if (classes.includes('rootConnected')) k = primary === 'rootConnected' ? 'rootAccess' : 'rootViaSecondaryFrontage';
    else if (classes.length && classes.every(c => c === 'orphan')) k = 'orphanOnly';
    else if (classes.length && classes.every(c => c === 'geographicWater' || c === 'geographicSlope')) k = 'geographicOnly';
    else if (classes.includes('unresolved')) k = 'unresolvedOnly';
    else k = 'other';
    rows[k] += 1;
    if (k !== 'rootAccess') { const c = compOfNode.get(edgeById.get(p.frontageRoadId)?.from); pieces[c] ??= { parcels: 0, built: 0, kinds: {} }; pieces[c].parcels += 1; pieces[c].built += built.has(p.id) ? 1 : 0; pieces[c].kinds[k] = (pieces[c].kinds[k] ?? 0) + 1; }
  }
  return { label, regions: [...w.chunks.keys()].sort(), components: comps.map(c => ({ componentId: c.componentId, class: c.class, lengthM: c.lengthM, reason: c.reason, evidence: c.evidence ?? null })), parcels: { total: parcels.length, ...rows }, offRootPieces: pieces };
}
const out = { task: 'GROWTH-01B origin baseline', worldSeed: 6202, origin: ORIGIN, states: [] };
const s = new GrowthSession({ networkPolicy: 'g01b' }); out.states.push(audit(s, 'initial'));
for (const [name, to] of [['east', { x: -2048, z: 0 }], ['north', { x: -4096, z: -2048 }], ['south', { x: -4096, z: 2048 }]]) { s.apply({ from: { x: -4096, z: 0 }, to }); out.states.push(audit(s, `after ${name} (g01b)`)); }
for (const st of out.states) console.log(st.label, JSON.stringify(st.parcels), JSON.stringify(st.components.filter(c => c.class !== 'rootConnected').map(c => [c.componentId, c.class, c.lengthM])));
console.log(JSON.stringify(out.states[0].offRootPieces));
writeFileSync('experiments/directional-growth/evidence/growth-01b-origin-baseline.json', JSON.stringify(out, null, 1));
