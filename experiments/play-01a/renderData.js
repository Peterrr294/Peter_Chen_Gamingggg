import { sample, shore } from './geometry.js';
import { fnv } from '../directional-growth/growthIntent.js';

const terrainCache = new WeakMap();
export const flat = points => Float32Array.from(points.flatMap(p => [p.x, p.z]));
export const building = b => ({ id: b.parcelId, p: flat(b.footprint.polygon), holes: b.footprint.holes.map(flat), h: b.height });
function terrain(f, shown) {
  if (terrainCache.has(f)) return terrainCache.get(f);
  const n = Math.round(f.grid.size / 2); const image = new Uint8ClampedArray(n * n * 4); const h = f.grid.size / 2;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const x = f.grid.originX - h + c * 2 + 1; const z = f.grid.originZ - h + r * 2 + 1;
    const at = (dx, dz) => sample(shown, shown.height, x + dx, z + dz);
    const shade = Math.max(-0.15, Math.min(0.15, -(at(1, 0) - at(-1, 0) + at(0, 1) - at(0, -1)) / 24));
    const colour = shore(f, { x, z }) < 0 ? [159, 195, 214] : [233, 228, 216].map(v => Math.round(v * (1 + shade)));
    image.set([...colour, 255], (r * n + c) * 4);
  }
  const result = { image, n }; terrainCache.set(f, result); return result;
}
export function sceneOf(s) {
  const g = s.growth; const buildings = new Map();
  const regions = [...g.layers].map(([id, l]) => {
    const f = (l.worldTerrain ?? l.terrain).fields; const raster = terrain(f, l.terrain.fields);
    const visible = g.renderOf(id); for (const b of visible.buildings) buildings.set(b.parcelId, building(b));
    return { id, groundSignature: `${l.city.network.signature}:${fnv(visible.parcels.map(p => p.id).join('|'))}`, grid: { ...f.grid }, ...raster,
      roads: l.city.network.edges.map(e => ({ p: flat(e.points), k: e.kind, c: e.roadClass, w: e.width })),
      blocks: l.city.blocks.blocks.map(b => flat(b.polygon)), parcels: visible.parcels.map(p => flat(p.polygon)) };
  });
  const candidates = s.index().map(r => ({ id: r.parcel.id, position: r.position, p: flat(r.parcel.polygon), maxFloors: r.maxFloors, floors: s.current.get(r.parcel.id)?.floorsEstimate ?? 0 }));
  const origin = g.world.cities.get(g.origin);
  return { regions, buildings: [...buildings.values()], candidates, origin: origin.worldPosition, frontier: g.ex.options() };
}
