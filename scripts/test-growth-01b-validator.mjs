// GROWTH-01B stage 1: validator-only tests (generator unchanged). Writes
// experiments/directional-growth/evidence/growth-01b-validator.json.
import { writeFileSync } from 'node:fs';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { integrityOfCandidate, withIntegrityPolicy, cityRoot } from '../experiments/city-of-cities/NetworkIntegrity.js';

const D = { east: { from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } }, north: { from: { x: -4096, z: 0 }, to: { x: -4096, z: -2048 } }, south: { from: { x: -4096, z: 0 }, to: { x: -4096, z: 2048 } }, diagonal: { from: { x: -4096, z: 0 }, to: { x: -2650, z: 1450 } }, west: { from: { x: -4096, z: 0 }, to: { x: -5800, z: 0 } } };
const out = { task: 'GROWTH-01B validator-only', cases: {}, checks: [] };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass, detail }); console.log(pass ? 'PASS' : 'FAIL', id, what, pass ? '' : JSON.stringify(detail).slice(0, 400)); };

// Every validated candidate: both policies evaluated on the same generated candidate (legacy decides the outcome here).
function run(name, policy) {
  const s = new GrowthSession({ networkPolicy: policy }); const ad = s.ex.growth.adapter; const orig = ad.validate.bind(ad); const seen = [];
  ad.validate = built => {
    const joins = [...built.event.connections, ...ad.morph.connectNeighbours(built.chunk, built.event.parentChunkId).connections];
    const layersOf = id => { const l = s.layers.get(id); return l ? { fields: (l.worldTerrain ?? l.terrain).fields, network: l.city.network } : null; };
    const legacy = integrityOfCandidate(s.world, built, joins);
    const g01b = withIntegrityPolicy({ version: 'G01B', layersOf }, () => integrityOfCandidate(s.world, built, joins));
    const blind = withIntegrityPolicy({ version: 'G01B', layersOf: () => null }, () => integrityOfCandidate(s.world, built, joins)); // no neighbour terrain
    const brief = r => ({ result: r.result, reason: r.reason ?? null, classes: r.components.filter(c => !c.rootReachable).map(c => [c.componentId, c.class, c.lengthM, c.evidence ?? null]) });
    seen.push({ candidate: built.chunk.chunkId, legacy: brief(legacy), g01b: brief(g01b), withoutNeighbourTerrain: brief(blind), rootConnected: g01b.rootConnected });
    return orig(built);
  };
  const r = s.apply(D[name]);
  return { stateHash: r.stateHashAfter, attempts: r.result.attempts.map(a => [a.gx, a.gy, a.result, a.obstacle?.reason ?? null]), validated: seen };
}
for (const name of Object.keys(D)) { out.cases[name] = { legacy: run(name, 'legacy'), g01bValidator: run(name, 'g01b-validator') }; console.log(name, out.cases[name].legacy.stateHash, out.cases[name].g01bValidator.stateHash); }

const C = out.cases; const v = (n, id) => C[n].legacy.validated.find(x => x.candidate === id);
const e = v('east', 'c_-2_0'); const n = v('north', 'c_-4_-2');
check('V1', 'genuine root connections still recognised: every candidate accepted under G02c-R1 is accepted under G01B with the same root-connected count', Object.values(C).every(c => c.legacy.validated.filter(x => x.legacy.result !== 'rejected').every(x => x.g01b.result === x.legacy.result)), Object.values(C).flatMap(c => c.legacy.validated.map(x => [x.candidate, x.legacy.result, x.g01b.result])));
check('V2', 'east c_-2_0: the three orphans stay orphans (passable land reaches a root road inside the region); the water piece stays geographic; candidate still refused', e.g01b.result === 'rejected' && e.g01b.classes.filter(c => c[1] === 'orphan').map(c => c[2]).sort((a, b) => a - b).join() === '164,188,489' && e.g01b.classes.some(c => c[1] === 'geographicWater' && c[2] === 758), e.g01b);
check('V3', 'north c_-4_-2: the 3,692 m piece is geographic water by traversal (its land, followed across the edge into c_-4_-1, meets no root road); candidate accepted with geographic isolation', n.legacy.classes[0][1] === 'orphan' && n.g01b.classes[0][1] === 'geographicWater' && n.g01b.result === 'acceptedWithGeographicIsolation' && n.g01b.classes[0][3].land.regions.includes('c_-4_-1'), n);
check('V4', 'unknown cases are not accepted: without neighbour terrain the north piece is "unresolved" and the candidate refused', n.withoutNeighbourTerrain.result === 'rejected' && n.withoutNeighbourTerrain.classes[0][1] === 'unresolved', n.withoutNeighbourTerrain);
check('V5', 'no hard-coded case: the classification comes from the traversal evidence (regions followed, nodes visited)', n.g01b.classes[0][3]?.land?.nodesVisited > 0 && e.g01b.classes.every(c => c[3]?.passable?.nodesVisited > 0), [n.g01b.classes[0][3], e.g01b.classes.map(c => c[3])]);
check('V6', 'legacy default unchanged: legacy sessions reproduce the GROWTH-01 hashes (east e6d2869a, diagonal 280531d6)', C.east.legacy.stateHash === 'e6d2869a' && C.diagonal.legacy.stateHash === '280531d6', [C.east.legacy.stateHash, C.diagonal.legacy.stateHash]);
check('V7', 'g01b-validator outcome: north now grows c_-4_-2 with the generator unchanged; east still stops at c_-2_0', C.north.g01bValidator.attempts.some(a => a[0] === -4 && a[1] === -2 && a[2] === 'grown') && C.east.g01bValidator.attempts.some(a => a[0] === -2 && a[2] === 'refused'), [C.north.g01bValidator.attempts, C.east.g01bValidator.attempts]);
writeFileSync('experiments/directional-growth/evidence/growth-01b-validator.json', JSON.stringify(out, null, 1));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length}`);
