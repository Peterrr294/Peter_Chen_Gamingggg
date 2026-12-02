// A City of Cities — P01-02a CONTROLLED GEOMETRY FIXTURES (TEST ONLY; never a growth result).
// Hand-placed road loops on the real terrain of seed 6202 (graphFixture, P01-01a), turned into blocks by the real block
// stage (deriveBlocks), then subdivided by the real parcel generator. Positions are offsets from the seed 6202 origin.
import { createEnvironment } from '../p00b-road-front/environment.js';
import { chooseOrigin } from '../p00b-road-front/roadGrowth.js';
import { graphFixture, waterLoopFixture } from './blockFixtures.js';
import { buildCases } from './cases.js';
import { extractUrbanBlocks } from './blockContract.js';
import { roadWidthOf } from '../p00b-road-front/roadGrowth.js';

const O = chooseOrigin(createEnvironment(6202)).site;
const at = (dx, dz, pts) => pts.map(([x, z]) => [O.x + dx + x, O.z + dz + z]);

export function parcelFixtures() {
  const cs = buildCases(); for (const g of [cs.B, cs.C]) { g.edges.forEach(e => { e.width ??= roadWidthOf(e.order); }); }
  return {
    A: { test: 'A', title: 'Rectangular block', graph: graphFixture('rect', 'rectangular loop 220 × 140 m', at(-600, 200, [[0, 0], [220, 0], [220, 140], [0, 140]])) },
    B1: { test: 'B', title: 'Irregular block (P01-00 case C, with a dead-end road inside)', graph: { ...cs.C, rootNodeId: 0 } },
    B2: { test: 'B', title: 'Trapezoidal block', graph: graphFixture('trapezoid', 'trapezoid loop', at(-300, 380, [[0, 0], [240, 0], [190, 130], [40, 130]])) },
    B3: { test: 'B', title: 'Concave (L-shaped) block', graph: graphFixture('concave', 'L-shaped loop (concave corner)', at(-620, 420, [[0, 0], [200, 0], [200, 80], [90, 80], [90, 190], [0, 190]])) },
    E1: { test: 'E', title: 'Narrow block (roads 16 m apart)', graph: graphFixture('narrow', 'two parallel roads 16 m apart (centrelines)', at(-600, -260, [[0, 0], [200, 0], [200, 16], [0, 16]])) },
    E2: { test: 'E', title: 'Narrow wedge', graph: graphFixture('wedge', 'triangle with a 10° tip', at(-300, -300, [[0, 0], [230, 0], [230, 40.6]])) },
    F: { test: 'F', title: 'Water-constrained block', graph: waterLoopFixture() },
    G: { test: 'G', title: 'Cross-chunk block (rectangle A moved across a 1024 m storage-cell edge)', graph: acrossCellEdge(-600, 200, [[0, 0], [220, 0], [220, 140], [0, 140]]) },
  };
}

// The rectangle of test A, moved so a 1024 m storage-cell edge (x = k · 1024) runs through it 90 m from its west side.
function acrossCellEdge(dx, dz, pts) {
  const x0 = O.x + dx; const line = Math.ceil(x0 / 1024) * 1024; const shift = line - 90 - x0;
  const g = graphFixture('cross-cell', `rectangle 220 × 140 m across the storage-cell edge x = ${line} m`, at(dx + shift, dz, pts));
  return { ...g, cellEdgeX: line };
}

// Test D: a real block record without street frontage (the land island inside the lake of fixture F, refused by the
// block stage as "no street frontage"), given to the parcel generator directly.
export function noFrontageBlock(graphF) {
  const r = extractUrbanBlocks(graphF, graphF.env, { widthOf: e => e.width }).rejected.find(x => /no street frontage/.test(x.reason)); if (!r) return null;
  return { ...r, blockId: `blk:${graphF.cityId}:island`, buildableArea: r.area, note: 'refused by the block stage: no street frontage' };
}
