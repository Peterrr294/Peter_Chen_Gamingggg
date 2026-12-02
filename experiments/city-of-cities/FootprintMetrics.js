// TWIN-06: measurements of the urban footprint (analysis only, Node and browser). Inputs are generated layers per chunk.
//   edgeCoincidence  share of the outer territory boundary (chunk sides that face an ungrown cell) along which buildings stand
//                    within edgeM of that side: 1 = the city ends exactly on the chunk outline everywhere
//   edgeProfile      road length (km / km²) and building coverage (footprint / land) by distance band from outer sides
//   coverage         per chunk: parcel area / buildable area, building footprint / land area
const BANDS = [[0, 64], [64, 160], [160, 320], [320, 512]];

export function footprintMetrics(world, layersOf, { edgeM = 40, stepM = 16 } = {}) {
  const S = world.chunkSize; const h = S / 2;
  const sides = []; // outer sides: { chunk, side }
  for (const c of world.chunks.values()) for (const [dx, dy, side] of [[1, 0, 'maxX'], [-1, 0, 'minX'], [0, 1, 'maxZ'], [0, -1, 'minZ']]) if (!world.chunkAt(c.worldCoordinate.gx + dx, c.worldCoordinate.gy + dy)) sides.push({ c, side });
  const inward = (side, o, x, z) => (side === 'maxX' ? o.x + h - x : side === 'minX' ? x - (o.x - h) : side === 'maxZ' ? o.z + h - z : z - (o.z - h));
  const along = (side, x, z) => (side === 'maxX' || side === 'minX' ? z : x);
  let samples = 0; let urbanSamples = 0;
  const prof = BANDS.map(() => ({ roadM: 0, footprintM2: 0, areaM2: 0 }));
  const perChunk = {};
  for (const c of world.chunks.values()) {
    const l = layersOf(c.chunkId); if (!l) continue; const o = c.worldOrigin; const f = l.worldTerrain?.fields ?? l.terrain.fields;
    const buildable = f.buildableMask.reduce((s, v) => s + v, 0) * f.grid.spacing ** 2;
    const parcelArea = (l.city.parcels?.parcels ?? []).reduce((s, p) => s + (p.area ?? 0), 0);
    const footprint = (l.city.buildings?.buildings ?? []).reduce((s, b) => s + (b.footprintArea ?? 0), 0);
    perChunk[c.chunkId] = { cityId: c.cityId, role: c.role, parcelOfBuildable: +(parcelArea / Math.max(1, buildable)).toFixed(3), footprintOfLand: +(footprint / (S * S)).toFixed(3) };
    const mine = sides.filter(s => s.c === c); if (!mine.length) continue;
    const cents = (l.city.buildings?.buildings ?? []).map(b => { const p = b.footprint.polygon; return { x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length, a: b.footprintArea ?? 0 }; });
    for (const { side } of mine) {
      for (let t = -h + stepM / 2; t < h; t += stepM) { samples += 1; const at = (side === 'maxX' || side === 'minX' ? o.z : o.x) + t; if (cents.some(b => inward(side, o, b.x, b.z) < edgeM && Math.abs(along(side, b.x, b.z) - at) < stepM / 2)) urbanSamples += 1; }
      for (const e of l.city.network.edges) { if (e.kind === 'canal') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const d = inward(side, o, (a.x + b.x) / 2, (a.z + b.z) / 2); const i = BANDS.findIndex(([lo, hi]) => d >= lo && d < hi); if (i >= 0) prof[i].roadM += Math.hypot(b.x - a.x, b.z - a.z); } }
      for (const b of cents) { const d = inward(side, o, b.x, b.z); const i = BANDS.findIndex(([lo, hi]) => d >= lo && d < hi); if (i >= 0) prof[i].footprintM2 += b.a; }
      BANDS.forEach(([lo, hi], i) => { prof[i].areaM2 += (hi - lo) * S; });
    }
  }
  return {
    outerSides: sides.length,
    edgeCoincidence: +(urbanSamples / Math.max(1, samples)).toFixed(3),
    edgeProfile: BANDS.map(([lo, hi], i) => ({ band: `${lo}-${hi} m`, roadKmPerKm2: +((prof[i].roadM / 1000) / (prof[i].areaM2 / 1e6)).toFixed(2), buildingCoverage: +(prof[i].footprintM2 / prof[i].areaM2).toFixed(3) })),
    perChunk,
  };
}
