// A City of Cities — P01-00 verification cases. Each case says where its roads come from:
//   'real P00b growth output'        a network grown by experiments/p00b-road-front (no edit)
//   'controlled geometry fixture'    hand-placed TEST roads on the real terrain of seed 6202 (never a growth result)
import { simulate } from '../p00b-road-front/roadGrowth.js';

const graphOf = (city, label) => ({ cityId: city.cityId, label, source: 'real P00b growth output', params: city.params, rootNodeId: city.rootNodeId, nodes: city.nodes.map(n => ({ id: n.id, x: n.x, z: n.z, y: n.y })), edges: city.edges.map(e => ({ id: e.id, from: e.from, to: e.to, order: e.order, step: e.step, points: e.points })), env: city.env });

// Controlled fixture: nodes relative to (ox, oz); straight roads; heights from the terrain.
function fixture(env, id, label, ox, oz, nodes, edges) {
  const n = nodes.map(([x, z], i) => ({ id: i, x: ox + x, z: oz + z, y: env.elevation(ox + x, oz + z) }));
  return { cityId: `fixture-${id}`, label, source: 'controlled geometry fixture', rootNodeId: 0, nodes: n, edges: edges.map(([from, to, order = 0], i) => ({ id: i, from, to, order, step: null, points: [n[from], n[to]] })), env };
}

export function buildCases() {
  const tree = simulate({ worldSeed: 6202, directionalPersistence: 0.9, branchingTendency: 0.1 }, 40);
  const loops = simulate({ worldSeed: 6201, directionalPersistence: 0.5, branchingTendency: 0.9 }, 40);
  const env = tree.env; const o = tree.origin.site; // level origin of seed 6202
  return {
    A: graphOf(tree, 'Case A: tree network (seed 6202, P 0.9, B 0.1, 40 decisions)'),
    B: fixture(env, 'square-loop', 'Case B: closed road loop with real junctions (160 m square; corner 1 is a degree-3 junction)', o.x - 600, o.z - 80,
      [[0, 0], [160, 0], [160, 160], [0, 160], [300, -20]], [[0, 1], [1, 2, 1], [2, 3], [3, 0, 1], [1, 4]]),
    C: fixture(env, 'irregular-loop', 'Case C: irregular loop (six roads of unequal length and angle) with one dead-end road inside', o.x + 260, o.z + 120,
      [[0, 0], [140, -30], [250, 40], [230, 190], [90, 230], [-30, 120], [120, 60]], [[0, 1], [1, 2, 1], [2, 3], [3, 4, 1], [4, 5], [5, 0, 1], [3, 6, 1]]),
    D: graphOf(loops, 'Real loops: seed 6201, P 0.5, B 0.9, 40 decisions (cycle rank 13)'),
  };
}
