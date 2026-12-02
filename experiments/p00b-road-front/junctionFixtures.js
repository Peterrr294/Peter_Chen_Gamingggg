// A City of Cities — P00b-02b CONTROLLED GEOMETRY FIXTURES (TEST ONLY; never a growth result).
// Small hand-placed road graphs on the real terrain of seed 6202, near its level origin, connected to a root node 0.
// Road profiles come from the same grade evaluator as growth; a fixture may lift one road (viaduct) to test grade
// separation. Every attempt then runs through the real code path (roadGrowth.attemptRoad).
import { DEFAULT_PARAMS, StorageGrid, chooseOrigin, roadWidthOf } from './roadGrowth.js';
import { createEnvironment } from './environment.js';
import { roadProfile, profileGrades } from './gradeEvaluator.js';

const env = createEnvironment(6202);
const O = chooseOrigin(env).site; // level origin of seed 6202

// nodes: [[x, z], …] relative to the origin; edges: [[from, to, liftM?], …].
export function fixtureCity(id, nodes, edges) {
  const params = { ...DEFAULT_PARAMS, worldSeed: 6202 };
  const city = { cityId: `fixture-${id}`, params, options: { junctions: true, junctionBonusShare: 1 }, env, nodes: [], edges: [], storage: new StorageGrid(), history: [], step: 0, status: 'growing', origin: { site: O }, rootNodeId: 0, fronts: [], fixture: true };
  const lift = new Map(); for (const [a, b, l] of edges) if (l) { lift.set(a, l); lift.set(b, l); }
  nodes.forEach(([x, z], i) => { const X = O.x + x; const Z = O.z + z; city.nodes.push({ id: i, x: X, z: Z, y: env.elevation(X, Z) + (lift.get(i) ?? 0), step: 0, edges: [] }); });
  edges.forEach(([a, b, l = 0], i) => {
    const A = city.nodes[a]; const B = city.nodes[b];
    const prof = roadProfile(env, A, B, params.maxGrade).map(q => ({ x: q.x, z: q.z, y: q.y + l, s: q.s }));
    const e = { id: i, from: a, to: b, length: Math.round(prof.at(-1).s * 10) / 10, order: 0, width: roadWidthOf(0), step: 0, kind: 'fixture', maxGrade: profileGrades(prof).maxGrade, points: prof.map(({ x, z, y }) => ({ x, z, y })) };
    city.edges.push(e); A.edges.push(i); B.edges.push(i); city.storage.add(e);
  });
  return city;
}

// Fixtures. Road 0 is always the east-west road (0,0) → (240,0) unless noted.
export const FIXTURES = {
  tJunction: () => ({ city: fixtureCity('t-junction', [[0, 0], [240, 0], [0, -150], [120, -60]], [[0, 1], [0, 2], [2, 3]]), from: 3, dir: 90, pick: 'junctionT', note: 'A: tip 60 m south of the road, heading north: stops on the road (T junction)' }),
  crossJunction: () => ({ city: fixtureCity('cross-junction', [[0, 0], [240, 0], [0, -150], [120, -70]], [[0, 1], [0, 2], [2, 3]]), from: 3, dir: 90, pick: 'junctionX', note: 'B: tip 70 m south of the road, heading north: goes through it (cross junction)' }),
  loopClosure: () => ({ city: fixtureCity('loop-closure', [[0, 0], [240, 0], [0, 150], [100, 150]], [[0, 1], [0, 2], [2, 3]]), from: 3, dir: 270, pick: 'junctionT', note: 'C: tree; tip heading south ends 30 m short of the road: the end joins the road interior (endpoint → interior), closing one cycle' }),
  differentElevation: () => ({ city: fixtureCity('grade-separated', [[0, 0], [240, 0], [0, -150], [120, -70]], [[0, 1, 10], [0, 2], [2, 3]]), from: 3, dir: 90, pick: null, note: 'D: the road is lifted 10 m (viaduct): an XY crossing at a different height' }),
  shortPiece: () => ({ city: fixtureCity('short-piece', [[0, 0], [240, 0], [0, -150], [120, -15]], [[0, 1], [0, 2], [2, 3]]), from: 3, dir: 90, pick: 'junctionT', note: 'E1: tip 15 m from the road: the new piece would be too short' }),
  duplicate: () => ({ city: fixtureCity('duplicate', [[0, 0], [240, 0], [0, -150], [-60, 0]], [[0, 1], [0, 2], [2, 3]]), from: 3, dir: 0, pick: null, note: 'E2: tip on the line of the road, heading along it: overlap / duplicate' }),
  nearTangent: () => ({ city: fixtureCity('near-tangent', [[0, 0], [240, 0], [0, -150], [60, -30]], [[0, 1], [0, 2], [2, 3]]), from: 3, dir: 20, pick: null, note: 'E3: crossing the road at 20°: near-tangent' }),
  nearJunction: () => ({ city: fixtureCity('near-junction', [[0, 0], [240, 0], [0, -150], [120, -70], [140, -15], [200, -15], [180, -60], [140, -110]], [[0, 1], [0, 2], [2, 3], [4, 5], [4, 6], [4, 7], [5, 1]]), from: 3, dir: 90, pick: null, note: 'E4: the crossing point lies 25 m from an existing junction (node 4, degree 3)' }),
  degenerateSplit: () => ({ city: fixtureCity('degenerate-split', [[0, 0], [240, 0], [0, -150], [10, -40]], [[0, 1], [0, 2], [2, 3]]), from: 3, dir: 90, pick: null, note: 'E5: the crossing point lies 10 m from the road node: split arm too short' }),
};
