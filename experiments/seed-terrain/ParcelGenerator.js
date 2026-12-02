import { checksum } from '../cellular-noise/noise.js';
import { SeededRandom } from '../flavor-clash-prototype/world/SeededRandom.js';
import { BLOCK_RULES } from './blockRules.js';
import { PARCEL_RULES } from './parcelRules.js';
import { WATER, contours, dedupeRing, label, ringArea, ringsIntersect, simplifyRing } from './BlockGenerator.js';
import { transitionArea } from './BlockRefinement.js';
import { assignStableIds, canonicalShape, pointKey } from './StableIdentity.js';

// 04.2 road-oriented parcel subdivision (pure data). Reads the block result (incl. its
// hidden 1 m fields), the NetworkGraph, and cityMatch; never changes them.
//
// Parcel { id, blockId, polygon, holes, area, frontageRoadId, frontages[{edgeId, roadClass, length}],
//          frontageType (road | corner), frontageLength, canalFrontage, orientation{inwardDeg, frontageAxisDeg},
//          depth, terrainStats, buildableStatus, transitionRatio, mayBeAdjusted, roadNodes, buildingInputs }

const polylineLength = points => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.z - points[i].z), 0);
const round = ring => ring.map(p => ({ x: Number(p.x.toFixed(3)), z: Number(p.z.toFixed(3)) }));

// Part of a polyline between arc lengths d0 and d1.
function slice(points, d0, d1) {
  const out = [];
  let travelled = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]; const b = points[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const at = d => ({ x: a.x + (b.x - a.x) * (d - travelled) / (length || 1), z: a.z + (b.z - a.z) * (d - travelled) / (length || 1) });
    if (travelled + length >= d0 && travelled <= d1) {
      if (!out.length) out.push(at(Math.max(d0, travelled)));
      if (travelled + length <= d1) out.push(b);
      else { out.push(at(d1)); break; }
    }
    travelled += length;
  }
  return out;
}

// GROWTH-01C: versioned geometry policy (opt-in, scoped to one synchronous call; the 04.2 path is the default).
// Policy 'G01C' — region-edge strips: a region is generated alone, so a block that the region boundary clips ends at the
// boundary, not at a road, a terrain edge or a lot line. A lot whose outline runs along that boundary and whose depth
// the boundary cuts below edgeStripMinDepthRatio × the DNA lot depth is a strip produced by the computation cell, not by
// the city: it is not subdivided (its land stays reserve, the reason is recorded in residuals). Deeper lots that end
// on the boundary are kept and flagged (regionEdgeRearM) as provisional for later morphology work.
export const PARCEL_G01C = Object.freeze({ edgeStripMinDepthRatio: 0.5, edgeToleranceM: 2, minEdgeRunM: 2 });
let activeGeometryPolicy = null;
export function withGeometryPolicy(policy, fn) { const before = activeGeometryPolicy; activeGeometryPolicy = policy; try { return fn(); } finally { activeGeometryPolicy = before; } }
export const geometryPolicy = () => activeGeometryPolicy;
// Length of a ring's outline lying on the region boundary (both ends of a segment within tol of the same boundary line).
function regionEdgeRun(ring, grid, tol) {
  const h = grid.size / 2; const lines = [['x', grid.originX - h], ['x', grid.originX + h], ['z', grid.originZ - h], ['z', grid.originZ + h]];
  let run = 0;
  for (let i = 0; i < ring.length; i += 1) { const a = ring[i]; const b = ring[(i + 1) % ring.length]; if (lines.some(([k, v]) => Math.abs(a[k] - v) <= tol && Math.abs(b[k] - v) <= tol)) run += Math.hypot(b.x - a.x, b.z - a.z); }
  return run;
}

export function generateParcels(blocksResult, fields, graph, cityMatch, config, options = {}) {
  const rules = PARCEL_RULES;
  const dna = cityMatch.selectedDNA.id;
  const target = rules.byDNA[dna];
  // 07.1 City Influence (optional): local target per world position in a fusion zone; without it every run and lot
  // uses the DNA target (unchanged 04.2 path). maxDepthBound = the largest maxDepth targetAt can return.
  const targetAt = options.targetAt ?? (() => target);
  const runTarget = run => { const p = run.points[Math.floor(run.points.length / 2)]; return targetAt(p.x, p.z); };
  // 07.1a spatial identity (optional): runs in a canonical order (parent block + run end points + side, not graph
  // edge order), one jitter stream per run keyed by worldSeed + that identity, parcel ids from canonical geometry.
  const identity = options.identity ?? null;
  const runKey = run => `${blocks[run.blockIndex].id}|${pointKey(run.points[0])}|${pointKey(run.points.at(-1))}|${run.side}`;
  const { field, labels, blockOfComponent, bfield } = blocksResult._internal;
  const { m, n, h, x0, z0 } = field;
  const random = new SeededRandom(config.seed, 'parcels', dna);
  const blocks = blocksResult.blocks;
  const blockAt = k => { const component = labels[k]; return component && blockOfComponent.has(component) ? blockOfComponent.get(component) : -1; };
  const sampleIndex = (x, z) => {
    const j = Math.round((x - x0) / h); const i = Math.round((z - z0) / h);
    return i < 0 || j < 0 || i >= n || j >= n ? -1 : (i + 1) * m + (j + 1);
  };

  // 1. Frontage runs: walk each surface road edge; on each side probe just inside the road edge.
  const runs = [];
  for (const edge of graph.edges) {
    if (!rules.frontageKinds.includes(edge.kind)) continue;
    const hw = edge.width / 2;
    const samples = [];
    let travelled = 0; let next = 0;
    for (let i = 1; i < edge.points.length; i += 1) {
      const a = edge.points[i - 1]; const b = edge.points[i];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (!length) continue;
      const tx = (b.x - a.x) / length; const tz = (b.z - a.z) / length;
      for (; next <= travelled + length; next += rules.sampleStep) {
        const d = next - travelled;
        samples.push({ x: a.x + tx * d, z: a.z + tz * d, tx, tz });
      }
      travelled += length;
    }
    for (const side of [1, -1]) {
      let current = null;
      const close = () => { if (current && current.points.length >= 2) runs.push(current); current = null; };
      for (const s of samples) {
        const nx = -s.tz * side; const nz = s.tx * side;
        const probe = sampleIndex(s.x + nx * (hw + rules.probeDepth), s.z + nz * (hw + rules.probeDepth));
        const block = probe >= 0 ? blockAt(probe) : -1;
        const point = { x: s.x + nx * hw, z: s.z + nz * hw };
        if (block >= 0 && current && current.blockIndex === block) { current.points.push(point); current.nx += nx; current.nz += nz; continue; }
        close();
        if (block >= 0) current = { blockIndex: block, edgeId: edge.id, roadClass: edge.roadClass, roadNodes: [edge.from, edge.to], side, points: [point], nx, nz };
      }
      close();
    }
  }
  // GROWTH-01E (opt-in, identity mode only): options.onlyBlockIds subdivides only the named blocks. Lots never cross a
  // block (runs, corner joins and lot fields are 'same block only') and, with spatial identity, runs are ordered by their
  // own stable keys, so the lots of a named block are those of the full run. Default (no option): unchanged 04.2 path.
  const onlyBlocks = options.onlyBlockIds && options.identity ? new Set(options.onlyBlockIds) : null;
  if (options.onlyBlockIds && !options.identity) throw new Error('onlyBlockIds requires options.identity (spatial run order)');
  const usableRuns = runs.map(run => ({ ...run, length: polylineLength(run.points) })).filter(run => run.length >= runTarget(run).minFrontage && (!onlyBlocks || onlyBlocks.has(blocks[run.blockIndex].id)));
  // Sample loops of steps 4, 5 and 7 cover the named blocks' extent only (+2 samples); every sample outside it belongs to
  // another block, and no lot of a named block reaches it. Without onlyBlockIds: the whole field (unchanged).
  let iLo = 0; let iHi = n - 1; let jLo = 0; let jHi = n - 1;
  if (onlyBlocks) {
    const named = blocks.filter(b => onlyBlocks.has(b.id)); const pts = named.flatMap(b => b.polygon);
    if (pts.length) { jLo = Math.max(0, Math.floor((Math.min(...pts.map(p => p.x)) - x0) / h) - 2); jHi = Math.min(n - 1, Math.ceil((Math.max(...pts.map(p => p.x)) - x0) / h) + 2); iLo = Math.max(0, Math.floor((Math.min(...pts.map(p => p.z)) - z0) / h) - 2); iHi = Math.min(n - 1, Math.ceil((Math.max(...pts.map(p => p.z)) - z0) / h) + 2); }
    else { iLo = 0; iHi = -1; }
  }
  if (identity) {
    usableRuns.forEach(run => { run.key = runKey(run); });
    usableRuns.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }

  // 2. Pieces along each run at the DNA target frontage; remainders below minFrontage are merged.
  const pieces = [];
  for (const run of usableRuns) {
    const cuts = [0];
    let position = 0;
    const t = runTarget(run);
    const runRandom = identity ? new SeededRandom(identity.worldSeed, 'parcel-run', dna, run.key) : random;
    if (!t.jitter) {
      const count = Math.max(1, Math.round(run.length / t.targetFrontage));
      for (let k = 1; k < count; k += 1) cuts.push(run.length * k / count);
    } else {
      for (;;) {
        const width = t.targetFrontage * (1 + t.jitter * (2 * runRandom.next() - 1));
        if (run.length - (position + width) < t.minFrontage) break;
        position += width;
        cuts.push(position);
      }
    }
    cuts.push(run.length);
    for (let k = 1; k < cuts.length; k += 1) {
      const points = slice(run.points, cuts[k - 1], cuts[k]);
      if (points.length < 2) continue;
      const norm = Math.hypot(run.nx, run.nz) || 1;
      pieces.push({ run, blockIndex: run.blockIndex, edgeId: run.edgeId, roadClass: run.roadClass, points, length: cuts[k] - cuts[k - 1], first: k === 1, last: k === cuts.length - 1, normal: { x: run.nx / norm, z: run.nz / norm } });
    }
  }

  // 3. Corner lots: end pieces of two different roads meeting in the same block.
  const parent = pieces.map((_, i) => i);
  const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const groupSize = pieces.map(() => 1);
  const ends = pieces.map((piece, index) => ({ piece, index })).filter(item => item.piece.first || item.piece.last);
  for (let a = 0; a < ends.length; a += 1) for (let b = a + 1; b < ends.length; b += 1) {
    const p = ends[a].piece; const q = ends[b].piece;
    if (p.blockIndex !== q.blockIndex || p.edgeId === q.edgeId) continue;
    const pEnd = [p.first ? p.points[0] : null, p.last ? p.points.at(-1) : null].filter(Boolean);
    const qEnd = [q.first ? q.points[0] : null, q.last ? q.points.at(-1) : null].filter(Boolean);
    const close = pEnd.some(u => qEnd.some(v => Math.hypot(u.x - v.x, u.z - v.z) <= rules.cornerJoin));
    const ra = find(ends[a].index); const rb = find(ends[b].index);
    if (close && ra !== rb && groupSize[ra] + groupSize[rb] <= 3) { parent[rb] = ra; groupSize[ra] += groupSize[rb]; }
  }
  const lotOfPiece = pieces.map((_, i) => find(i));
  const lots = new Map();
  pieces.forEach((piece, i) => {
    const root = lotOfPiece[i];
    if (!lots.has(root)) lots.set(root, { index: lots.size, blockIndex: piece.blockIndex, pieces: [] });
    lots.get(root).pieces.push(piece);
  });
  const lotList = [...lots.values()];
  lotList.forEach(lot => {
    lot.segments = lot.pieces.flatMap(piece => piece.points.slice(1).map((b, i) => {
      const a = piece.points[i];
      const dx = b.x - a.x; const dz = b.z - a.z;
      return { a, b, dx, dz, lengthSquared: dx * dx + dz * dz || 1e-12 };
    }));
    lot.target = runTarget(lot.pieces[0].run);
  });
  const lotNearest = (lot, x, z) => {
    let d = Infinity; let px = x; let pz = z;
    for (const { a, dx, dz, lengthSquared } of lot.segments) {
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSquared));
      const nearX = a.x + dx * t; const nearZ = a.z + dz * t;
      const deltaX = x - nearX; const deltaZ = z - nearZ;
      if (Math.abs(deltaX) >= d || Math.abs(deltaZ) >= d) continue;
      const distance = Math.hypot(deltaX, deltaZ);
      if (distance < d) { d = distance; px = nearX; pz = nearZ; }
    }
    return { lot, d, px, pz };
  };

  // 4. Nearest / second-nearest lot per buildable sample (same block only; bucketed).
  const bucketSize = 16;
  const buckets = new Map();
  const reach = Math.max(target.maxDepth, options.maxDepthBound ?? 0) + 2;
  lotList.forEach(lot => lot.segments.forEach(({ a, b }) => {
    for (let gx = Math.floor((Math.min(a.x, b.x) - reach) / bucketSize); gx <= Math.floor((Math.max(a.x, b.x) + reach) / bucketSize); gx += 1) {
      for (let gz = Math.floor((Math.min(a.z, b.z) - reach) / bucketSize); gz <= Math.floor((Math.max(a.z, b.z) + reach) / bucketSize); gz += 1) {
        const key = gx * 100003 + gz;
        if (!buckets.has(key)) buckets.set(key, new Map());
        const byBlock = buckets.get(key);
        if (!byBlock.has(lot.blockIndex)) byBlock.set(lot.blockIndex, new Set());
        byBlock.get(lot.blockIndex).add(lot);
      }
    }
  }));
  // Cell value of lot P at (x, z): first-order distance to the boundary of P's nearest-frontage cell,
  //   min over other lots X of (dX − dP) / |eP − eX|  (e = unit vector from each lot's nearest point),
  // capped by the depth limit. The pairwise term is antisymmetric, so neighbours share one boundary.
  const cap = BLOCK_RULES.fieldCap * 10;
  const lotsNear = (x, z, block) => {
    const set = buckets.get(Math.floor(x / bucketSize) * 100003 + Math.floor(z / bucketSize))?.get(block);
    if (!set) return [];
    const list = [];
    for (const lot of set) list.push(lotNearest(lot, x, z));
    return list;
  };
  const cellValue = (list, P, x, z) => {
    const own = list.find(item => item.lot === P);
    if (!own) return -cap;
    const ex = own.d > 1e-9 ? (x - own.px) / own.d : 0; const ez = own.d > 1e-9 ? (z - own.pz) / own.d : 0;
    let value = Math.min(cap, P.target.maxDepth - own.d);
    for (const other of list) {
      if (other.lot === P) continue;
      const ox = other.d > 1e-9 ? (x - other.px) / other.d : 0; const oz = other.d > 1e-9 ? (z - other.pz) / other.d : 0;
      const gradient = Math.max(1e-3, Math.hypot(ex - ox, ez - oz));
      value = Math.min(value, (other.d - own.d) / gradient);
    }
    return value;
  };
  const p1 = new Int32Array(m * m).fill(-1);
  const d1 = new Float32Array(m * m).fill(Infinity);
  const v1 = new Float32Array(m * m).fill(-Infinity);
  const n1x = new Float32Array(m * m); const n1z = new Float32Array(m * m); // nearest point on the nearest lot
  for (let i = iLo; i <= iHi; i += 1) for (let j = jLo; j <= jHi; j += 1) {
    const k = (i + 1) * m + (j + 1);
    if (bfield.value[k] <= 0) continue;
    const block = blockAt(k);
    if (block < 0) continue;
    const x = x0 + j * h; const z = z0 + i * h;
    const list = lotsNear(x, z, block);
    if (!list.length) continue;
    const nearest = list.reduce((best, item) => (item.d < best.d ? item : best));
    p1[k] = nearest.lot.index;
    d1[k] = nearest.d;
    n1x[k] = nearest.px; n1z[k] = nearest.pz;
    v1[k] = cellValue(list, nearest.lot, x, z);
  }

  // 5. Membership (positive parcel field) and per-lot sample statistics.
  const inset = rules.inset;
  const member = new Int32Array(m * m).fill(-1);
  const slopeAt = bilinear(fields, fields.slope);
  const heightAt = bilinear(fields, fields.height);
  const stats = lotList.map(() => ({ area: 0, minI: Infinity, maxI: -1, minJ: Infinity, maxJ: -1, slope: 0, maxSlope: 0, hMin: Infinity, hMax: -Infinity, depth: 0, minFrontDistance: Infinity, canalSamples: 0 }));
  const sampleArea = (i, j) => (i === 0 || i === n - 1 ? 0.5 : 1) * (j === 0 || j === n - 1 ? 0.5 : 1) * h * h;
  let buildableArea = 0;
  for (let i = iLo; i <= iHi; i += 1) for (let j = jLo; j <= jHi; j += 1) {
    const k = (i + 1) * m + (j + 1);
    if (bfield.value[k] <= 0 || blockAt(k) < 0) continue;
    buildableArea += sampleArea(i, j);
    const lot = p1[k];
    if (lot < 0) continue;
    const value = Math.min(bfield.value[k], v1[k]) - inset;
    if (value <= 0) continue;
    member[k] = lot;
    const s = stats[lot];
    const x = x0 + j * h; const z = z0 + i * h;
    s.area += sampleArea(i, j);
    s.minI = Math.min(s.minI, i); s.maxI = Math.max(s.maxI, i); s.minJ = Math.min(s.minJ, j); s.maxJ = Math.max(s.maxJ, j);
    const slope = slopeAt(x, z); const height = heightAt(x, z);
    s.slope += slope * sampleArea(i, j); s.maxSlope = Math.max(s.maxSlope, slope);
    s.hMin = Math.min(s.hMin, height); s.hMax = Math.max(s.hMax, height);
    s.depth = Math.max(s.depth, d1[k]); s.minFrontDistance = Math.min(s.minFrontDistance, d1[k]);
    // Water within canalProbe metres (water is a facing, not access).
    const r = Math.round(rules.canalProbe / h);
    outer: for (let di = -r; di <= r; di += 1) for (let dj = -r; dj <= r; dj += 1) {
      const q = k + di * m + dj;
      if (field.value[q] <= 0 && field.source[q] === WATER) { s.canalSamples += 1; break outer; }
    }
  }

  // 6. Polygons per lot from a local field (bisector-exact shared lines, inset 0.25 m).
  const parcels = [];
  const residuals = [];
  const lotParcel = new Int32Array(lotList.length).fill(-1);
  const grid = fields.grid;
  const chunkMin = { x: x0, z: z0 }; const chunkMax = { x: x0 + (n - 1) * h, z: z0 + (n - 1) * h };
  for (const lot of lotList) {
    const s = stats[lot.index];
    const block = blocks[lot.blockIndex];
    const reject = reason => residuals.push({ blockId: block.id, lot: lot.index, area: s.area, reason });
    if (!s.area) { reject('no buildable land within lot depth'); continue; }
    const pad = 2;
    const i0 = s.minI - pad; const j0 = s.minJ - pad;
    const size = Math.max(s.maxI - s.minI, s.maxJ - s.minJ) + 2 * pad + 1;
    const sm = size + 2;
    const value = new Float32Array(sm * sm).fill(-1);
    for (let a = 0; a < size; a += 1) for (let b = 0; b < size; b += 1) {
      const i = i0 + a; const j = j0 + b;
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const k = (i + 1) * m + (j + 1);
      if (blockAt(k) !== lot.blockIndex) continue;
      const x = x0 + j * h; const z = z0 + i * h;
      // Samples owned by another lot only need the term against that (nearest) lot: on any grid edge
      // between a P-sample and a Q-sample, Q is the nearest lot at the Q end, so the shared line is unchanged.
      let cell = -cap;
      if (p1[k] === lot.index) cell = v1[k];
      else if (p1[k] >= 0) {
        const own = lotNearest(lot, x, z);
        const ex = own.d > 1e-9 ? (x - own.px) / own.d : 0; const ez = own.d > 1e-9 ? (z - own.pz) / own.d : 0;
        const ox = d1[k] > 1e-9 ? (x - n1x[k]) / d1[k] : 0; const oz = d1[k] > 1e-9 ? (z - n1z[k]) / d1[k] : 0;
        cell = Math.min(lot.target.maxDepth - own.d, (d1[k] - own.d) / Math.max(1e-3, Math.hypot(ex - ox, ez - oz)));
      }
      value[(a + 1) * sm + (b + 1)] = Math.min(bfield.value[k], cell) - inset;
    }
    const sub = { value, m: sm, n: size, h, x0: x0 + j0 * h, z0: z0 + i0 * h };
    const { labels: subLabels } = label(sub);
    const { rings } = contours(sub);
    const byPart = new Map();
    for (const ring of rings) {
      const part = subLabels[ring.ref];
      const points = ring.ids.map(id => clampPoint(edgePointLocal(sub, id), chunkMin, chunkMax));
      if (!byPart.has(part)) byPart.set(part, []);
      byPart.get(part).push({ points, area: ringArea(points) });
    }
    const parts = [...byPart].map(([partLabel, partRings]) => {
      partRings.sort((p, q) => Math.abs(q.area) - Math.abs(p.area));
      const sign = Math.sign(partRings[0].area);
      let outer = dedupeRing(sign > 0 ? partRings[0].points : [...partRings[0].points].reverse());
      if (ringArea(outer) < 0) outer.reverse();
      let holes = partRings.slice(1).filter(ring => Math.sign(ring.area) === -sign).map(ring => dedupeRing(sign > 0 ? [...ring.points].reverse() : ring.points)).filter(ring => ring.length >= 3).map(ring => (ringArea(ring) < 0 ? ring : [...ring].reverse()));
      const simplified = [simplifyRing(outer, rules.simplifyTolerance), ...holes.map(ring => simplifyRing(ring, rules.simplifyTolerance))];
      if (simplified.every(ring => ring.length >= 3) && !ringsIntersect(simplified)) [outer, ...holes] = simplified;
      return { label: partLabel, outer, holes, area: ringArea(outer) - holes.reduce((sum, ring) => sum + Math.abs(ringArea(ring)), 0) };
    }).filter(part => part.outer.length >= 3).sort((p, q) => q.area - p.area);
    if (!parts.length) { reject('degenerate polygon'); continue; }
    const [main, ...rest] = parts;
    rest.forEach(part => residuals.push({ blockId: block.id, lot: lot.index, area: part.area, reason: 'disconnected part of a lot (separated by unbuildable land)' }));
    if (main.area < lot.target.minArea) { reject(`area ${main.area.toFixed(0)} m² < ${lot.target.minArea} m²`); continue; }
    if (ringsIntersect([main.outer, ...main.holes])) { reject('invalid polygon'); continue; }
    // Topological frontage: walk each piece in 1 m steps and probe inward (up to edge margin + inset + 1.5 m)
    // for samples of the kept polygon part (sub-field label). Only measured contact counts as frontage.
    const tolerance = BLOCK_RULES.buildable.edgeMargin + inset + 1.5;
    for (const piece of lot.pieces) {
      piece.contact = 0;
      for (let i = 1; i < piece.points.length; i += 1) {
        const a = piece.points[i - 1]; const b = piece.points[i];
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        for (let d = 0.5; d < length; d += 1) {
          const px = a.x + (b.x - a.x) * d / length; const pz = a.z + (b.z - a.z) * d / length;
          let touches = false;
          for (let depth = 0.5; depth <= tolerance + 1e-9 && !touches; depth += 0.5) {
            const k = sampleIndex(px + piece.normal.x * depth, pz + piece.normal.z * depth);
            if (k < 0) continue;
            const gi = Math.floor(k / m) - 1 - i0; const gj = (k % m) - 1 - j0;
            if (gi >= 0 && gj >= 0 && gi < size && gj < size && subLabels[(gi + 1) * sm + (gj + 1)] === main.label) touches = true;
          }
          if (touches) piece.contact += 1;
        }
      }
    }
    const frontageLength = lot.pieces.reduce((sum, piece) => sum + piece.contact, 0);
    if (!frontageLength) { reject(`buildable land starts ${s.minFrontDistance.toFixed(1)} m behind the road edge (no real frontage)`); continue; }
    if (frontageLength < lot.target.minFrontage) { reject(`frontage contact ${frontageLength.toFixed(1)} m < ${lot.target.minFrontage} m`); continue; }

    const edgeRun = activeGeometryPolicy === 'G01C' && block.clippedByBoundary ? regionEdgeRun(main.outer, grid, PARCEL_G01C.edgeToleranceM) : 0;
    if (edgeRun >= PARCEL_G01C.minEdgeRunM && s.depth < PARCEL_G01C.edgeStripMinDepthRatio * lot.target.maxDepth) { reject(`region-edge strip (G01C): depth ${s.depth.toFixed(1)} m is cut by the region boundary (${edgeRun.toFixed(0)} m of outline on it), below ${(PARCEL_G01C.edgeStripMinDepthRatio * lot.target.maxDepth).toFixed(1)} m; land kept as reserve`); continue; }

    const frontages = new Map();
    lot.pieces.filter(piece => piece.contact >= 1).forEach(piece => frontages.set(piece.edgeId, { edgeId: piece.edgeId, roadClass: piece.roadClass, length: (frontages.get(piece.edgeId)?.length ?? 0) + piece.contact, roadNodes: piece.run.roadNodes }));
    const frontageList = [...frontages.values()].sort((p, q) => q.length - p.length || p.edgeId - q.edgeId);
    const primary = lot.pieces.reduce((best, piece) => (piece.contact > best.contact ? piece : best), lot.pieces[0]);
    const axis = primary.points.at(-1);
    const transition = transitionArea(main.outer, main.holes, main.area, grid, config.transitionWidth);
    lotParcel[lot.index] = parcels.length;
    parcels.push({
      id: `${block.id}-P${parcels.filter(parcel => parcel.blockId === block.id).length}`,
      blockId: block.id,
      polygon: round(main.outer),
      holes: main.holes.map(round),
      area: main.area,
      frontageRoadId: frontageList[0].edgeId,
      frontages: frontageList,
      frontageType: frontageList.length > 1 ? 'corner' : 'road',
      frontageLength,
      canalFrontage: s.canalSamples * h * h / (2 * rules.canalProbe), // ≈ length of the parcel strip within canalProbe of water
      orientation: {
        inwardDeg: ((Math.atan2(primary.normal.z, primary.normal.x) * 180 / Math.PI) + 360) % 360,
        frontageAxisDeg: ((Math.atan2(axis.z - primary.points[0].z, axis.x - primary.points[0].x) * 180 / Math.PI) % 180 + 180) % 180,
      },
      depth: s.depth,
      terrainStats: { meanSlope: s.slope / s.area, maxSlope: s.maxSlope, minHeight: s.hMin, maxHeight: s.hMax, sampleArea: s.area },
      buildableStatus: 'buildable', // parcels lie inside buildablePolygons by construction
      transitionRatio: main.area > 0 ? transition / main.area : 0,
      mayBeAdjusted: transition > 0, // inside the transition band: may change when neighbour chunks are joined
      clippedBlock: block.clippedByBoundary,
      roadNodes: frontageList[0].roadNodes,
      frontageLines: lot.pieces.filter(piece => piece.contact >= 1).map(piece => round(piece.points)),
      buildingInputs: { ...rules.building },
      ...(edgeRun >= PARCEL_G01C.minEdgeRunM ? { regionEdgeRearM: Math.round(edgeRun * 10) / 10 } : {}), // G01C only: provisional lot ending on the region boundary
    });
  }

  const idCollisions = identity ? assignStableIds(parcels, parcel => canonicalShape(parcel.polygon, parcel.holes), parcel => `${parcel.blockId}-P`) : null;

  // 7. Reserve: buildable land in blocks that no valid parcel covers.
  const reserveByBlock = new Map();
  const terrainParcelIndex = new Int32Array(fields.grid.columns * fields.grid.columns).fill(-1);
  for (let i = iLo; i <= iHi; i += 1) for (let j = jLo; j <= jHi; j += 1) {
    const k = (i + 1) * m + (j + 1);
    if (bfield.value[k] <= 0 || blockAt(k) < 0) continue;
    const parcel = member[k] >= 0 ? lotParcel[member[k]] : -1;
    if (parcel < 0) reserveByBlock.set(blockAt(k), (reserveByBlock.get(blockAt(k)) ?? 0) + sampleArea(i, j));
  }
  const step = Math.round(fields.grid.spacing / h);
  for (let r = 0; r <= fields.grid.segments; r += 1) for (let c = 0; c <= fields.grid.segments; c += 1) {
    const k = (r * step + 1) * m + (c * step + 1);
    if (bfield.value[k] <= 0 || blockAt(k) < 0) continue;
    const parcel = member[k] >= 0 ? lotParcel[member[k]] : -1;
    terrainParcelIndex[r * fields.grid.columns + c] = parcel >= 0 ? parcel : -5;
  }
  const blocksWithoutFrontage = blocks.filter((block, index) => block.buildableArea > 0 && !usableRuns.some(run => run.blockIndex === index)).map(block => block.id);
  const parcelArea = parcels.reduce((sum, parcel) => sum + parcel.area, 0);
  const result = {
    version: '04.2',
    source: { dna, strategy: graph.strategy, seed: config.seed, landform: config.landform, blocksSignature: blocksResult.signature },
    units: { length: 'm', area: 'm²', angle: 'deg from +x toward +z' },
    rules: { ...rules, target },
    ...(identity ? { identity: { scheme: 'spatial', worldSeed: identity.worldSeed, idCollisions } } : {}),
    parcels,
    residuals,
    reserve: [...reserveByBlock].sort((a, b) => a[0] - b[0]).map(([index, area]) => ({ blockId: blocks[index].id, area, reason: blocksWithoutFrontage.includes(blocks[index].id) ? 'no road frontage (water or chunk edge only)' : 'beyond lot depth / unresolved lots' })),
    terrainParcelIndex,
    stats: {
      parcels: parcels.length,
      corner: parcels.filter(parcel => parcel.frontageType === 'corner').length,
      withCanalFrontage: parcels.filter(parcel => parcel.canalFrontage > 1).length,
      frontageRuns: usableRuns.length,
      lots: lotList.length,
      unresolvedLots: residuals.filter(item => item.lot !== undefined && !item.reason.startsWith('disconnected')).length,
      validFrontageRate: parcels.length ? parcels.filter(parcel => parcel.frontageLength >= target.minFrontage).length / parcels.length : 0,
      meanFrontage: parcels.length ? parcels.reduce((sum, parcel) => sum + parcel.frontageLength, 0) / parcels.length : 0,
      meanArea: parcels.length ? parcelArea / parcels.length : 0,
      meanDepth: parcels.length ? parcels.reduce((sum, parcel) => sum + parcel.depth, 0) / parcels.length : 0,
      buildableArea,
      parcelArea,
      utilisation: buildableArea ? parcelArea / buildableArea : 0,
      reserveArea: [...reserveByBlock.values()].reduce((sum, area) => sum + area, 0),
      blocksWithoutFrontage,
      inTransition: parcels.filter(parcel => parcel.mayBeAdjusted).length,
    },
  };
  result.signature = checksum(new TextEncoder().encode(JSON.stringify(parcels.map(parcel => [parcel.id, parcel.polygon, parcel.frontageRoadId]))));
  return result;
}

function bilinear(fields, array) {
  const { columns, segments, spacing, size, originX, originZ } = fields.grid;
  const x0 = originX - size / 2; const z0 = originZ - size / 2;
  return (x, z) => {
    const gx = Math.min(segments, Math.max(0, (x - x0) / spacing)); const gz = Math.min(segments, Math.max(0, (z - z0) / spacing));
    const c0 = Math.min(segments - 1, Math.floor(gx)); const r0 = Math.min(segments - 1, Math.floor(gz));
    const tx = gx - c0; const tz = gz - r0;
    const at = (r, c) => array[r * columns + c];
    return (at(r0, c0) * (1 - tx) + at(r0, c0 + 1) * tx) * (1 - tz) + (at(r0 + 1, c0) * (1 - tx) + at(r0 + 1, c0 + 1) * tx) * tz;
  };
}

// Crossing point on a local sub-field edge (same interpolation as the block contours, no clamp).
export function edgePointLocal(field, id) {
  const { value, m, h, x0, z0 } = field;
  const vertical = id >= m * m;
  const local = vertical ? id - m * m : id;
  const i = Math.floor(local / m); const j = local % m;
  const va = value[local]; const vb = value[vertical ? local + m : local + 1];
  const t = Math.min(1 - 1e-4, Math.max(1e-4, va / (va - vb)));
  const xa = x0 + (j - 1) * h; const za = z0 + (i - 1) * h;
  return vertical ? { x: xa, z: za + t * h } : { x: xa + t * h, z: za };
}

const clampPoint = (p, min, max) => ({ x: Math.min(max.x, Math.max(min.x, p.x)), z: Math.min(max.z, Math.max(min.z, p.z)) });
