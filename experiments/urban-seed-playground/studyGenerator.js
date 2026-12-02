// EXP-01 Urban Seed Playground — study generator (pure data: runs in Node and in the playground's worker).
//
// One fixed world cell of the continuous terrain (world seed 6202) is generated with the existing chain:
//   terrain (growing-world terrainOf, continuous world function) → CityMatcher (DNA forced) → NetworkGenerator →
//   BlockGenerator → ParcelGenerator → BuildingGenerator.
// The city origin enters the real generators through their existing optional growth inputs:
//   grid (Manhattan)    growth.grid: the lattice anchor (G02b). Every avenue and street is re-phased to pass through the
//                       origin; axis = the generator's own axis for this cell. Terrain truncates the shifted lines differently.
//   organic (Fez)       growth.entryPorts + startAtEntry (WORLD-02): the network starts at the origin and links from there.
//   both                buildings: options.centre = origin (the city's height centre).
// The generators keep their 1,024 m interface; the study area is the 512 m window in the middle of the cell, where the
// origin may be placed and where every metric is measured. Nothing is translated or faked: each Apply regenerates.
import { cellOf } from '../growing-world/growthConfig.js';
import { terrainOf } from '../growing-world/WorldGrowthController.js';
import { matchCity } from '../seed-terrain/CityMatcher.js';
import { generateNetwork } from '../seed-terrain/NetworkGenerator.js';
import { generateBlocks } from '../seed-terrain/BlockGenerator.js';
import { generateParcels } from '../seed-terrain/ParcelGenerator.js';
import { generateBuildings } from '../seed-terrain/BuildingGenerator.js';
import { DNA_STRATEGY } from '../seed-terrain/networkStrategies.js';
import { suitabilityAt } from './suitability.js';

export const STUDY = Object.freeze({
  worldSeed: 6202, cell: { gx: 0, gy: 0 }, windowM: 512, urbanSeed: 620200,
  dnas: { manhattanGrid: 'Manhattan (grid)', fezOrganicCore: 'Fez (organic)' },
  version: 'EXP-01 v1 · terrainOf continuous · NetworkGenerator 03.3 (growth grid anchor / entry start) · Blocks 04.1b · Parcels 04.2 · Buildings 05.1 (centre)',
});
const now = () => (globalThis.performance ?? Date).now();
let terrain = null; const axisCache = new Map();

export function studyTerrain(study = STUDY) {
  if (!terrain) { const cell = cellOf(study.worldSeed, study.cell.gx, study.cell.gy); terrain = { cell, ...terrainOf(cell, study.worldSeed) }; }
  return terrain;
}
export function studyWindow(study = STUDY) { const g = studyTerrain(study).fields.grid; const h = study.windowM / 2; return { minX: g.originX - h, maxX: g.originX + h, minZ: g.originZ - h, maxZ: g.originZ + h, centre: { x: g.originX, z: g.originZ } }; }
export const clampToWindow = (p, study = STUDY) => { const w = studyWindow(study); return { x: Math.round(Math.min(w.maxX, Math.max(w.minX, p.x))), z: Math.round(Math.min(w.maxZ, Math.max(w.minZ, p.z))) }; };

// The grid's own axis for this cell (what the generator chooses without an anchor), kept fixed so only the origin moves.
function naturalAxis(t, dna) {
  if (!axisCache.has(dna)) { const cm = matchCity(t.analysis, { override: dna }); const net = generateNetwork(t.fields, t.analysis, cm, t.config, { loops: true }); axisCache.set(dna, net.grid?.axisDeg ?? net.orientation?.axisDeg ?? 0); }
  return axisCache.get(dna);
}

// One real generation for (dna, origin). Returns plain data (render + metrics + identity).
export function generateStudy({ dna, origin }, study = STUDY) {
  const t0 = now(); const t = studyTerrain(study); const { fields, analysis, config } = t;
  const o = clampToWindow(origin, study); const strategy = DNA_STRATEGY[dna];
  const cityMatch = matchCity(analysis, { override: dna });
  const growth = strategy === 'grid'
    ? { grid: { axisDeg: naturalAxis(t, dna), phaseA: 0, phaseB: 0, originX: o.x, originZ: o.z, fromChunkId: 'origin' } }
    : { entryPorts: [{ connectionId: 'origin', point: o, type: 'road', side: 'minX' }], side: 'minX', startAtEntry: true };
  const t1 = now();
  const network = generateNetwork(fields, analysis, cityMatch, config, { loops: true, growth });
  const id = { identity: { worldSeed: study.urbanSeed } };
  const t2 = now();
  const blocks = generateBlocks(fields, analysis, network, cityMatch, config, id);
  const parcels = generateParcels(blocks, fields, network, cityMatch, config, id);
  const buildings = generateBuildings(parcels, fields, cityMatch, config, { ...id, centre: o });
  const t3 = now();
  const input = { worldSeed: study.worldSeed, cell: study.cell, dna, origin: o, parameters: strategy === 'grid' ? { gridAnchor: growth.grid } : { entryStart: o }, buildingCentre: o, urbanSeed: study.urbanSeed, version: study.version };
  return {
    input,
    roads: network.edges.filter(e => e.kind !== 'canal').map(e => ({ points: e.points.map(p => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })), roadClass: e.roadClass, width: e.width ?? 6, kind: e.kind })),
    parcels: parcels.parcels.map(p => ({ id: p.id, polygon: p.polygon.map(q => ({ x: +q.x.toFixed(2), z: +q.z.toFixed(2) })), area: p.area })),
    buildings: buildings.buildings.map(b => ({ parcelId: b.parcelId, polygon: b.footprint.polygon.map(q => ({ x: +q.x.toFixed(2), z: +q.z.toFixed(2) })), height: b.height, area: b.footprintArea })),
    metrics: metricsOf(network, parcels, buildings, fields, study, o),
    signatures: { network: network.signature, blocks: blocks.signature, parcels: parcels.signature, buildings: buildings.signature },
    ms: { setup: Math.round(t1 - t0), network: Math.round(t2 - t1), urban: Math.round(t3 - t2), total: Math.round(t3 - t0) },
  };
}

// Metrics inside the 512 m study window.
function metricsOf(network, parcels, buildings, fields, study, o) {
  const w = studyWindow(study); const inside = p => p.x >= w.minX && p.x <= w.maxX && p.z >= w.minZ && p.z <= w.maxZ;
  let roadM = 0; for (const e of network.edges) { if (e.kind === 'canal') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; if (inside({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })) roadM += Math.hypot(b.x - a.x, b.z - a.z); } }
  const cen = poly => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, z: poly.reduce((s, p) => s + p.z, 0) / poly.length });
  const ps = parcels.parcels.filter(p => inside(cen(p.polygon))); const bs = buildings.buildings.filter(b => inside(cen(b.footprint.polygon)));
  const { columns, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2; let buildable = 0; let cells = 0;
  for (let r = 0; r < columns; r += 1) for (let c = 0; c < columns; c += 1) if (inside({ x: x0 + c * spacing, z: z0 + r * spacing })) { cells += 1; buildable += fields.buildableMask[r * columns + c]; }
  const areaKm2 = (study.windowM / 1000) ** 2;
  return {
    roadKm: +(roadM / 1000).toFixed(2), roadDensityKmPerKm2: +((roadM / 1000) / areaKm2).toFixed(1), parcels: ps.length, buildings: bs.length,
    builtFootprintM2: Math.round(bs.reduce((s, b) => s + (b.footprintArea ?? 0), 0)), meanHeightM: bs.length ? +(bs.reduce((s, b) => s + b.height, 0) / bs.length).toFixed(1) : 0,
    buildableShare: +(buildable / Math.max(1, cells)).toFixed(3), buildableM2: Math.round((buildable / Math.max(1, cells)) * study.windowM ** 2),
    suitability: suitabilityAt(fields, o, network.params?.maxSlopeDeg ?? 10),
  };
}

export { SUITABILITY_RADIUS_M, suitabilityAt } from './suitability.js';
