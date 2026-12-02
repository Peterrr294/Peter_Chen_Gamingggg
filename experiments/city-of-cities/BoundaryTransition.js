// A City of Cities — WORLD-04b Boundary Transition (pure data; growing world only, opt-in).
//
// A new chunk next to an already committed neighbour does not end its edge independently. Inside a band along each such
// shared edge it reads the neighbour's edge conditions (road density, building coverage, height) and blends its own
// fabric toward them. Only the new chunk changes; committed chunks never change, and nothing outside the band changes.
//   Weight      a(d) = edgeBlend * (1 - smoothstep(d / bandWidth)), d = distance to the shared edge (identity kept: < 1).
//   Openness    O(d) = a(d) * (1 - neighbour / own) where the own band is denser: the share of fabric that opens up.
//   Fingers     one coherent noise field in world coordinates (wavelength fingerWavelength) decides WHERE it opens, so
//               open land comes as fingers and patches, never as a uniform strip or an empty rectangle.
//   Roads       (dense side) band road segments are removed where the fingers open, only if the graph stays connected
//               (pendant tails and loop sides, never a bridge); others are downgraded one class; entry ports are kept.
//   Buildings   removed where the fingers open (their parcels stay as open land); heights blend toward the neighbour's
//               edge height (lower on the dense side, slightly higher on the sparse side: urban penetration).
// Cross-city road joins are not made here: the existing G03c-02 inter-city planner does that.
import { checksum } from '../cellular-noise/noise.js';

export const TRANSITION_RULES = Object.freeze({
  bandWidthM: 192, // depth of the band inside the new chunk, from a shared edge with a committed neighbour
  edgeBlend: 0.6, // share of the neighbour's condition right at the edge (1 would be a full merge; WORLD-04b tuned from 0.75)
  fingerWavelengthM: 160, // size of the natural / urban fingers that cross the band
  minContrast: 0.15, // a side whose own / neighbour density ratio is within this share is not a transition side
});

const SIDES = { minX: [-1, 0], maxX: [1, 0], minZ: [0, -1], maxZ: [0, 1] };
const smooth = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const hash = (a, b, s) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
// Value noise in world metres, continuous across chunks.
export function fingerNoise(x, z, seed, wavelength = TRANSITION_RULES.fingerWavelengthM) {
  const u = x / wavelength; const v = z / wavelength; const i = Math.floor(u); const j = Math.floor(v); const fu = smooth(u - i); const fv = smooth(v - j);
  const a = hash(i, j, seed); const b = hash(i + 1, j, seed); const c = hash(i, j + 1, seed); const d = hash(i + 1, j + 1, seed);
  return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
}
const distTo = (side, grid, x, z) => { const h = grid.size / 2; return side === 'minX' ? x - (grid.originX - h) : side === 'maxX' ? grid.originX + h - x : side === 'minZ' ? z - (grid.originZ - h) : grid.originZ + h - z; };
const centroid = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, z: p.reduce((s, q) => s + q.z, 0) / p.length });
// One value per element: mostly the shared finger field, partly its own hash (so a finger edge is not a straight line).
const score = (x, z, seed) => 0.7 * fingerNoise(x, z, seed) + 0.3 * hash(Math.round(x * 4), Math.round(z * 4), seed ^ 0x5bd1);

// Edge conditions of a generated chunk, per side, inside the band (stored with the chunk outputs; not in signatures).
export function edgeConditions(city, grid, W = TRANSITION_RULES.bandWidthM) {
  const out = {}; const bandKm2 = (grid.size * W) / 1e6;
  for (const side of Object.keys(SIDES)) {
    let road = 0; for (const e of city.network.edges) if (e.kind !== 'canal') for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; if (distTo(side, grid, (a.x + b.x) / 2, (a.z + b.z) / 2) < W) road += Math.hypot(b.x - a.x, b.z - a.z); }
    let area = 0; let hA = 0; for (const b of city.buildings.buildings ?? []) { const c = centroid(b.footprint.polygon); if (distTo(side, grid, c.x, c.z) < W) { area += b.footprintArea; hA += b.footprintArea * b.height; } }
    out[side] = { roadKmPerKm2: +(road / 1000 / bandKm2).toFixed(2), coverage: +(area / (bandKm2 * 1e6)).toFixed(4), heightMeanM: area ? +(hA / area).toFixed(1) : 0 };
  }
  return out;
}

const FACING = { minX: 'maxX', maxX: 'minX', minZ: 'maxZ', maxZ: 'minZ' };
const sideOf = n => ({ side: null, neighbourChunkId: n.chunkId, neighbourCityId: n.cityId });
// Frozen when the chunk is first generated: committed neighbours generated before it (growth step order), with the
// conditions and road-end positions (world coordinate along the edge) of their edge facing it.
export function frozenSides(world, chunk) {
  const { gx, gy } = chunk.worldCoordinate; const sides = [];
  for (const [side, [dx, dy]] of Object.entries(SIDES)) {
    const n = world.chunkAt(gx + dx, gy + dy);
    if (!n?.outputs?.edgeConditions || !((n.growthStep ?? 0) < (chunk.growthStep ?? 0))) continue;
    sides.push({ ...sideOf(n), side, neighbour: n.outputs.edgeConditions[FACING[side]], neighbourPorts: n.outputs.ports[FACING[side]].filter(p => p.type === 'road').map(p => +p.position.toFixed(1)) });
  }
  return sides;
}
// Sides of the chunk: its frozen sides plus band revisions recorded later (a newcomer next to it, see reviseNeighbours).
export function transitionContext(world, chunk, frozen) {
  const sides = [...frozen, ...(chunk.bandRevisions ?? []).map(r => ({ ...r, revision: true }))];
  return sides.length ? { seed: (world.worldSeed * 7919) | 0, sides } : null;
}
// After a commit: every committed neighbour whose band facing the newcomer is denser (roads or buildings) records one
// band revision, read from the newcomer's facing edge. The neighbour is then regenerated by the caller.
export function reviseNeighbours(world, newcomer, rules = TRANSITION_RULES) {
  const out = []; const { gx, gy } = newcomer.worldCoordinate;
  for (const [side, [dx, dy]] of Object.entries(SIDES)) {
    const n = world.chunkAt(gx + dx, gy + dy); const nSide = FACING[side];
    if (!n?.outputs?.edgeConditions || n.chunkId === newcomer.chunkId || (n.bandRevisions ?? []).some(r => r.neighbourChunkId === newcomer.chunkId)) continue;
    const mine = n.outputs.edgeConditions[nSide]; const theirs = newcomer.outputs.edgeConditions[side];
    const denser = (a, b) => a > 0 && 1 - b / a >= rules.minContrast;
    if (!denser(mine.roadKmPerKm2, theirs.roadKmPerKm2) && !denser(mine.coverage, theirs.coverage)) continue;
    out.push({ chunkId: n.chunkId, revision: { ...sideOf(newcomer), side: nSide, step: newcomer.growthStep, neighbour: theirs, neighbourPorts: newcomer.outputs.ports[side].filter(p => p.type === 'road').map(p => +p.position.toFixed(1)) } });
  }
  return out;
}

// Roads, on the GraphBuilder before finalize (NetworkGenerator calls options.growth.transition(builder)).
// protect: [{x, z}] entry points (parent joins) whose nodes are kept.
export function transitionRoads(builder, ctx, protect = [], rules = TRANSITION_RULES) {
  const grid = builder.grid; const W = rules.bandWidthM; const log = [];
  const near = n => protect.some(p => Math.hypot(p.x - n.x, p.z - n.z) < 2);
  const along = (side, n) => (side === 'minX' || side === 'maxX' ? n.z : n.x);
  // A road end that meets a road end of the neighbour (within 1 m) is a continuing street: never changed.
  const meets = n => ctx.sides.some(s => builder.boundarySide(n.x, n.z) === s.side && (s.neighbourPorts ?? []).some(p => Math.abs(p - along(s.side, n)) <= 1));
  const kept = new Set([...builder.nodes.values()].filter(n => near(n) || meets(n)).map(n => n.id));
  const transitionSides = new Set(ctx.sides.map(s => s.side));
  const roadEdges = () => [...builder.edges.values()].filter(e => e.kind !== 'canal');
  const mid = e => e.points[Math.floor(e.points.length / 2)];
  const connected = (a, b) => { const seen = new Set([a]); const stack = [a]; while (stack.length) { const n = stack.pop(); if (n === b) return true; for (const id of builder.nodes.get(n)?.edges ?? []) { const e = builder.edges.get(id); if (!e || e.kind === 'canal') continue; const m = e.from === n ? e.to : e.from; if (!seen.has(m)) { seen.add(m); stack.push(m); } } } return false; };
  for (const s of ctx.sides) {
    const own = (() => { let len = 0; for (const e of roadEdges()) { const p = mid(e); if (distTo(s.side, grid, p.x, p.z) < W) len += e.points.reduce((t, q, i) => i ? t + Math.hypot(q.x - e.points[i - 1].x, q.z - e.points[i - 1].z) : 0, 0); } return len / 1000 / ((grid.size * W) / 1e6); })();
    const ratio = own > 0 ? Math.min(1, s.neighbour.roadKmPerKm2 / own) : 1;
    const record = { side: s.side, neighbourChunkId: s.neighbourChunkId, ...(s.revision ? { revision: true } : {}), ownRoadKmPerKm2: +own.toFixed(2), neighbourRoadKmPerKm2: s.neighbour.roadKmPerKm2, shortened: 0, kept: 0, removed: 0, downgraded: 0, endsM: [] };
    log.push(record);
    if (1 - ratio < rules.minContrast) continue;
    // Natural termination: an unjoined street end on this edge is cut back by a length from the finger field (0 to the
    // band width, never past its first node), so the ends stagger instead of stopping on one line. Ids stay the same.
    const O0 = rules.edgeBlend * (1 - ratio);
    for (const n of [...builder.nodes.values()].filter(n => builder.boundarySide(n.x, n.z) === s.side && n.edges.size === 1 && !kept.has(n.id))) {
      const e = builder.edges.get([...n.edges][0]); if (e.kind === 'canal') continue;
      const pts = e.from === n.id ? e.points : [...e.points].reverse(); const total = pts.reduce((t, q, i) => (i ? t + Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) : 0), 0);
      const L = Math.min(total - 8, W * O0 * score(n.x, n.z, ctx.seed ^ 0x2c1b) ** 1.5); // mostly short cuts, a few deep ones
      if (!(L >= 4)) { record.kept += 1; record.endsM.push(0); continue; }
      let acc = 0; let k = 1; while (k < pts.length && acc + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z) < L) { acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); k += 1; }
      const a = pts[k - 1]; const b = pts[k]; const t = (L - acc) / Math.hypot(b.x - a.x, b.z - a.z); const cut = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      const rest = [cut, ...pts.slice(k)]; e.points = e.from === n.id ? rest : rest.reverse(); n.x = cut.x; n.z = cut.z;
      record.shortened += 1; record.endsM.push(Math.round(L));
    }
    const band = roadEdges().map(e => ({ e, p: mid(e) })).map(o => ({ ...o, d: distTo(s.side, grid, o.p.x, o.p.z) })).filter(o => o.d < W).sort((a, b) => a.d - b.d || a.e.id.localeCompare(b.e.id));
    for (const { e, p, d } of band) {
      if (!builder.edges.has(e.id) || kept.has(e.from) || kept.has(e.to)) continue;
      // An edge that ends on another side (not a transition side) keeps that side's road end for later growth.
      const otherSide = [e.from, e.to].map(id => builder.nodes.get(id)).some(n => { const b = builder.boundarySide(n.x, n.z); return b && !transitionSides.has(b); });
      if (otherSide) continue;
      const O = rules.edgeBlend * (1 - smooth(d / W)) * (1 - ratio); const v = score(p.x, p.z, ctx.seed);
      if (!s.revision && v > 1 - O) { // a revision of a committed chunk never removes a road (its graph ids must stay)
        builder.removeEdge(e.id);
        if (connected(e.from, e.to) || !builder.nodes.get(e.from)?.edges.size || !builder.nodes.get(e.to)?.edges.size) { record.removed += 1; continue; }
        builder.edges.set(e.id, e); builder.nodes.get(e.from).edges.add(e.id); builder.nodes.get(e.to).edges.add(e.id); // a bridge: keep it
      }
      if (v > 1 - Math.min(1, 1.6 * O) && e.width) { e.width = Math.max(4, Math.round(e.width * 0.6)); e.transition = 'downgraded'; record.downgraded += 1; }
    }
  }
  for (const [id, node] of builder.nodes) if (!node.edges.size) builder.nodes.delete(id);
  return log;
}

// Buildings, after the urban chain (parcels stay; a removed building leaves its parcel as open land).
export function transitionBuildings(city, grid, ctx, rules = TRANSITION_RULES) {
  const W = rules.bandWidthM; const own = edgeConditions(city, grid, W); const log = [];
  let list = city.buildings.buildings ?? [];
  for (const s of ctx.sides) {
    const o = own[s.side]; const n = s.neighbour; const ratio = o.coverage > 0 ? Math.min(1, n.coverage / o.coverage) : 1; const record = { side: s.side, neighbourChunkId: s.neighbourChunkId, ownCoverage: o.coverage, neighbourCoverage: n.coverage, ownHeightM: o.heightMeanM, neighbourHeightM: n.heightMeanM, removed: 0, reshaped: 0 };
    log.push(record);
    const coverageContrast = 1 - ratio; const heightContrast = o.heightMeanM && n.heightMeanM ? Math.abs(1 - n.heightMeanM / o.heightMeanM) : 0;
    if (coverageContrast < rules.minContrast && heightContrast < rules.minContrast) continue;
    list = list.flatMap(b => {
      const c = centroid(b.footprint.polygon); const d = distTo(s.side, grid, c.x, c.z); if (d >= W) return [b];
      const a = rules.edgeBlend * (1 - smooth(d / W)); const O = a * coverageContrast;
      if (coverageContrast >= rules.minContrast && score(c.x, c.z, ctx.seed) > 1 - O) { record.removed += 1; return []; }
      if (heightContrast < rules.minContrast || !n.heightMeanM) return [b];
      const height = Math.max(b.height > 4 ? 3 : b.height, +(b.height * (1 - a) + Math.min(n.heightMeanM, b.height * 3) * a).toFixed(1)); record.reshaped += 1;
      return [{ ...b, height, floorsEstimate: Math.max(1, Math.round((b.floorsEstimate * height) / b.height)), transition: { side: s.side, weight: +a.toFixed(2) } }];
    });
  }
  const footprintArea = list.reduce((t, b) => t + b.footprintArea, 0);
  city.buildings = { ...city.buildings, buildings: list, stats: { ...city.buildings.stats, buildings: list.length, footprintArea }, transition: log };
  city.buildings.signature = checksum(new TextEncoder().encode(JSON.stringify(list.map(b => [b.id, b.footprint.polygon, b.height, b.baseElevation]))));
  return log;
}
