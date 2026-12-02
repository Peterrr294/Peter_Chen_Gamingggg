// CITY-03C pocket-scale measurements (pure). One observation window = every COMPLETE block whose centroid lies within the
// window radius (the window is an analysis frame, never a geometry boundary), with its parcels, buildings and the streets
// that touch it. The same function measures the original generator output and the grammar output.
import { courtyardOf } from '../directional-growth/morphology.js';
import { shore } from '../play-01a/geometry.js';

const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a.x * b.z - b.x * a.z; } return Math.abs(s) / 2; };
const centroid = r => ({ x: r.reduce((s, p) => s + p.x, 0) / r.length, z: r.reduce((s, p) => s + p.z, 0) / r.length });
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
function inside(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; }
const segDist = (p, a, b) => { const dx = b.x - a.x, dz = b.z - a.z; const l = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };

const ATTACH_M = 1.2;
export function windowOf({ blocks, parcels, buildings, edges }, win) {
  const bl = blocks.filter(b => { const c = centroid(b.polygon); return Math.hypot(c.x - win.x, c.z - win.z) <= win.r; }); const ids = new Set(bl.map(b => b.id));
  const ps = parcels.filter(p => ids.has(p.blockId)); const pid = new Set(ps.map(p => p.id)); const bs = buildings.filter(b => pid.has(b.parcelId));
  const es = edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel' && e.points.some(p => Math.hypot(p.x - win.x, p.z - win.z) <= win.r + 60));
  return { blocks: bl, parcels: ps, buildings: bs, edges: es };
}
export function measure(W, fields) {
  const { blocks, parcels, buildings, edges } = W; const t0 = performance.now();
  // roads: connectivity, hierarchy, width, orientation
  const deg = new Map(); for (const e of edges) for (const n of [e.from, e.to]) deg.set(n, (deg.get(n) ?? 0) + 1);
  let sx = 0, sz = 0, tot = 0; const byClass = {}; for (const e of edges) { const a = (e.axisDeg ?? 0) * Math.PI / 180 * 4; sx += Math.cos(a) * e.length; sz += Math.sin(a) * e.length; tot += e.length; byClass[e.roadClass] = +((byClass[e.roadClass] ?? 0) + e.length / 1000).toFixed(3); }
  const widths = edges.map(e => e.width).filter(Number.isFinite);
  // blocks, parcels
  const parcelArea = parcels.reduce((s, p) => s + p.area, 0); const fp = buildings.reduce((s, b) => s + area(b.footprint.polygon), 0);
  const fronts = parcels.map(p => (p.frontages ?? []).reduce((s, f) => s + f.length, 0)).filter(v => v > 0);
  // street wall: samples 2.5 m inside every frontage line; hit when inside any building of that parcel
  const byParcel = new Map(); for (const b of buildings) { if (!byParcel.has(b.parcelId)) byParcel.set(b.parcelId, []); byParcel.get(b.parcelId).push(b); }
  let n = 0, hit = 0; for (const p of parcels) { const own = byParcel.get(p.id) ?? []; for (const line of p.frontageLines ?? []) for (let i = 0; i + 1 < line.length; i++) { const a = line[i], c = line[i + 1]; const len = Math.hypot(c.x - a.x, c.z - a.z); if (len < 1e-6) continue; const ux = (c.x - a.x) / len, uz = (c.z - a.z) / len;
    for (let t = 0.5; t < len; t += 1) { const x = a.x + ux * t, z = a.z + uz * t; let pt = null; for (const s of [1, -1]) { const px = x - uz * 2.5 * s, pz = z + ux * 2.5 * s; if (inside(p.polygon, px, pz)) { pt = [px, pz]; break; } } if (!pt) continue; n++; if (own.some(b => inside(b.footprint.polygon, pt[0], pt[1]))) hit++; } } }
  // attachment: buildings whose wall faces a building of another parcel across no more than the parcel separation. The
  // parcel generator keeps neighbouring parcels about 1 m apart (measured P50 0.97 m), so a literal shared wall is impossible
  // without changing parcels; ATTACH_M = 1 m separation + 0.2 m tolerance. The nearest-neighbour gap distribution is reported too.
  let attached = 0; const gaps = []; const boxes = buildings.map(b => { const xs = b.footprint.polygon.map(p => p.x), zs = b.footprint.polygon.map(p => p.z); return [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1]; });
  for (let i = 0; i < buildings.length; i++) { const A = buildings[i]; let best = Infinity; for (let j = 0; j < buildings.length; j++) { if (i === j || buildings[j].parcelId === A.parcelId) continue; const bx = boxes[i], by = boxes[j]; if (bx[2] + 2 < by[0] || by[2] + 2 < bx[0] || bx[3] + 2 < by[1] || by[3] + 2 < bx[1]) continue; const B = buildings[j].footprint.polygon; for (const p of A.footprint.polygon) for (let k = 0; k < B.length; k++) best = Math.min(best, segDist(p, B[k], B[(k + 1) % B.length])); } if (best <= ATTACH_M) attached++; if (Number.isFinite(best)) gaps.push(best); }
  // courtyards (GROWTH-02B measure: a real enclosed void of the block, at least 100 m2 with 5 m openings closed)
  const courts = []; for (const b of blocks) { const inB = buildings.filter(x => x.blockId === b.id); if (!inB.length) continue; const c = courtyardOf(b, inB); for (const k of c.courtyards) courts.push({ blockId: b.id, ...k }); }
  // waterfront: parcels with a shoreline edge, and how many of them hold a building within 4 m of the water
  let wParcels = 0, wBuilt = 0; if (fields) for (const p of parcels) { const r = p.polygon; let wet = false; for (let i = 0; i < r.length && !wet; i++) { const a = r[i], b = r[(i + 1) % r.length]; const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; const c = centroid(r); const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; let nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; if ((c.x - m.x) * nx + (c.z - m.z) * nz > 0) { nx = -nx; nz = -nz; } if (shore(fields, { x: m.x + nx * 2.5, z: m.z + nz * 2.5 }) < 0) wet = true; } if (!wet) continue; wParcels++; if ((byParcel.get(p.id) ?? []).some(b => b.footprint.polygon.some(v => { for (const dx of [-4, 0, 4]) for (const dz of [-4, 0, 4]) if (shore(fields, { x: v.x + dx, z: v.z + dz }) < 0) return true; return false; }))) wBuilt++; }
  const heights = buildings.map(b => b.height); const mean = heights.reduce((s, h) => s + h, 0) / (heights.length || 1);
  return {
    roads: { edges: edges.length, junctions: [...deg.values()].filter(d => d >= 3).length, deadEnds: [...deg.values()].filter(d => d === 1).length, kmByClass: byClass, widthP50: q(widths, .5), orientation: tot ? +(Math.hypot(sx, sz) / tot).toFixed(3) : null },
    blocks: { n: blocks.length, areaP50: q(blocks.map(b => b.area), .5), areaP90: q(blocks.map(b => b.area), .9) },
    parcels: { n: parcels.length, areaP50: q(parcels.map(p => p.area), .5), frontageP50: q(fronts, .5), depthP50: q(parcels.map(p => p.depth ?? 0), .5), withoutBuilding: parcels.filter(p => !byParcel.has(p.id)).length },
    buildings: { n: buildings.length, coverage: parcelArea ? +(fp / parcelArea).toFixed(3) : null, heightP10: q(heights, .1), heightP50: q(heights, .5), heightP90: q(heights, .9), heightStd: +Math.sqrt(heights.reduce((s, h) => s + (h - mean) ** 2, 0) / (heights.length || 1)).toFixed(1) },
    streetWall: { samples: n, continuity: n ? +(hit / n).toFixed(3) : null },
    sharedBoundaries: { attachM: ATTACH_M, attachedBuildings: attached, share: buildings.length ? +(attached / buildings.length).toFixed(3) : null, neighbourGapP50: q(gaps, .5) },
    courtyards: { n: courts.length, areaM2: Math.round(courts.reduce((s, c) => s + c.areaM2, 0)), largestM2: courts.length ? Math.max(...courts.map(c => c.areaM2)) : 0, examples: courts.slice(0, 3) },
    waterfront: { parcels: wParcels, withBuildingAtWater: wBuilt },
    ms: Math.round(performance.now() - t0),
  };
}
