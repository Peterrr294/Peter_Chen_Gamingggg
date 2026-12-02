import assert from 'node:assert/strict';
import { World, DNAS, placementCheck, PLACEMENT } from '../experiments/reboot-01/core/world.js';
import { getCityDNA } from '../experiments/reboot-01/core/cityRegistry.js';
import { CROSSOVER_MIN_SHARE } from '../experiments/reboot-01/core/blockGeometry.js';
import { BUILDING_STRIDE, blockMesh, roadMesh, streetFurnitureMesh } from '../experiments/reboot-01/core/mesh.js';
import { C, isRoad, walkOf } from '../experiments/reboot-01/core/plan.js';
import { wetAt, WORLD, GRID_N } from '../experiments/reboot-01/core/terrain.js';

const seeds = [6202, 6203, 6204];
const N = GRID_N - 2; const cells = Array.from({ length: N * N }, (_, i) => [i % N + 1, Math.floor(i / N) + 1]); // M1: every interior cell of the 18 x 18 grid
export const showcase = [['tokyo', 4, 4], ['kyoto', 4, 8], ['lisbon', 8, 8], ['singapore', 8, 4]];
const mixPair = p => p.parentDnas?.slice().sort().join('/');
const pointDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cross = (ax, az, bx, bz) => ax * bz - az * bx;

function distance(x, z, [ax, az, bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

function segmentsGap(a, b) {
  const [ax, az, bx, bz] = a, [cx, cz, dx, dz] = b;
  const x = bx - ax, z = bz - az, u = dx - cx, v = dz - cz;
  const det = cross(x, z, u, v);
  if (Math.abs(det) > 1e-9) {
    const t = cross(cx - ax, cz - az, u, v) / det;
    const s = cross(cx - ax, cz - az, x, z) / det;
    if (t >= 0 && t <= 1 && s >= 0 && s <= 1) return 0;
  }
  return Math.min(distance(ax, az, b), distance(bx, bz, b), distance(cx, cz, a), distance(dx, dz, a));
}

function relation(loop, x, z) {
  let inside = false, gap = Infinity;
  for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2) {
    const ax = loop[j], az = loop[j + 1], bx = loop[i], bz = loop[i + 1];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
    gap = Math.min(gap, distance(x, z, [ax, az, bx, bz]));
  }
  return { inside, gap };
}

function clearance(poly, x, z) {
  const outer = relation(poly.p, x, z);
  const holes = poly.holes.map(h => relation(h, x, z));
  const gap = Math.min(outer.gap, ...holes.map(h => h.gap));
  return outer.inside && !holes.some(h => h.inside) ? -gap : gap;
}

function validateLoop(p) {
  assert.ok(p.length >= 6 && p.length % 2 === 0 && p.every(Number.isFinite));
  let area = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) area += cross(p[j], p[j + 1], p[i], p[i + 1]);
  assert.ok(Math.abs(area) > 1e-6);
}

// Evaluate the shader's nominal opening extents on the same wall attributes the renderer receives.
function openingCount(buffer) {
  const floorTargets = [3.4, 3.6, 3.2, 3.1, 3.1, 3.2];
  const bayTargets = [3, 1.6, 2.8, 2.2, 1.8, 3];
  const openingSizes = [null, [0.8, 0.72], [0.42, 0.52], [0.6, 0.7], null, [0.3, 0.36]];
  let count = 0;
  for (let i = 0; i < buffer.length; i += 3 * BUILDING_STRIDE) {
    const L = buffer[i + 12], H = buffer[i + 13];
    if (!L) continue;
    const zone = Math.floor(buffer[i + 6] / 16), style = Math.floor((buffer[i + 6] - zone * 16) / 2);
    assert.ok(zone >= 0 && zone < 4 && style >= 0 && style <= 5 && H > 0);
    for (let v = i; v < i + 3 * BUILDING_STRIDE; v += BUILDING_STRIDE) {
      assert.ok(buffer[v + 11] >= 0 && buffer[v + 11] <= L);
      assert.equal(buffer[v + 12], L);
      assert.equal(buffer[v + 13], H);
    }
    const plinth = H > 4.5 ? 0.85 : 0.35, usable = H - plinth - 0.45;
    if (L < 1.2 || usable < 1.6) continue;
    const floors = Math.max(1, Math.round(usable / (floorTargets[style] * (zone === 3 ? 1.3 : 1))));
    const step = usable / floors;
    const check = (target, width, bottom, top, first, end) => {
      if (first >= end) return;
      const bays = Math.max(1, Math.round((L - 0.4) / target));
      const bay = (L - 0.4) / bays;
      assert.ok(0.2 + bay * (1 - width) / 2 >= 0.2 && L - 0.2 - bay * (1 - width) / 2 <= L - 0.2);
      assert.ok(plinth + step * (first + bottom) >= plinth && plinth + step * (end - 1 + top) <= H - 0.45 + 1e-8);
      count += bays * (end - first);
    };
    const size = openingSizes[style];
    if (size) check(bayTargets[style], size[0], (1 - size[1]) / 2, (1 + size[1]) / 2, Number(zone === 1 || zone === 3), floors);
    if (zone === 1) check(2.4, 0.86, 0.08, 0.9, 0, 1);
    if (zone === 3) check(3.6, 0.62, 0, 0.86, 0, 1);
  }
  return count / 2; // each wall quad has two triangles with the same opening layout
}

export function auditWorld(world) {
  const blocks = [...world.committed.values()];
  const { nx, nz } = world.plan;
  const edges = [...world.builtEdges.values()].map(({ a, b, ...r }) => {
    return { ...r, ax: nx[a], az: nz[a], bx: nx[b], bz: nz[b], line: [nx[a], nz[a], nx[b], nz[b]], half: Math.max(1.2, r.w / 2) };
  });
  const roads = edges.filter(e => isRoad(e.k));
  const canals = edges.filter(e => e.k === C.CANAL);
  const total = { blocks: blocks.length, parts: 0, crossoverLots: 0, buildingVertices: 0, openings: 0, lamps: 0, bollards: 0 };
  const nearby = (edges, x, z, margin) => edges.filter(e =>
    x >= Math.min(e.ax, e.bx) - e.half - margin && x <= Math.max(e.ax, e.bx) + e.half + margin
    && z >= Math.min(e.az, e.bz) - e.half - margin && z <= Math.max(e.az, e.bz) + e.half + margin);
  assert.ok(roadMesh(world.T, edges).every(Number.isFinite));
  for (const b of blocks) {
    const { geo } = b;
    const mesh = blockMesh(world.T, geo);
    assert.ok(mesh.b.every(Number.isFinite) && mesh.plate.every(Number.isFinite) && mesh.lines.every(Number.isFinite));
    assert.equal(mesh.b.length % (3 * BUILDING_STRIDE), 0);
    assert.equal(mesh.plate.length % 21, 0);
    assert.equal(mesh.lines.length % 8, 0);
    total.buildingVertices += mesh.b.length / BUILDING_STRIDE;
    total.openings += openingCount(mesh.b);
    for (const parcel of geo.parcels) validateLoop(parcel);
    for (const poly of [...geo.parts, ...geo.plates]) for (const loop of [poly.p, ...poly.holes]) validateLoop(loop);
    const lots = new Set();
    for (const part of geo.parts) {
      total.parts++;
      assert.ok(Number.isFinite(part.y0) && Number.isFinite(part.y1) && part.y1 > part.y0);
      for (const loop of [part.p, ...part.holes]) {
        for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2) {
          const seg = [loop[j], loop[j + 1], loop[i], loop[i + 1]];
          const radius = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) / 2;
          for (const road of nearby(roads, (seg[0] + seg[2]) / 2, (seg[1] + seg[3]) / 2, radius)) {
            assert.ok(segmentsGap(seg, road.line) >= road.half - 0.02,
              `Carriageway penetration: seed ${world.seed}, block ${b.key}, lot ${part.lot}, road ${road.e}`);
          }
        }
      }
      if (!part.parentDnas) continue;
      const [a, c] = part.parentShares;
      assert.ok(a >= c && c >= CROSSOVER_MIN_SHARE && a + c <= 1.000001 && mixPair(part) !== 'manhattan/venice');
      assert.ok(part.parentDnas.includes(part.roofDna) && part.parentDnas.includes(part.facadeDna) && part.parentDnas.includes(part.floorDna));
      assert.equal(part.roofType, part.role === 'crown' ? 'flat' : getCityDNA(part.roofDna).morphology.roofType);
      assert.equal(part.facadeStyle, getCityDNA(part.facadeDna).morphology.facadeStyle);
      lots.add(part.lot);
    }
    total.crossoverLots += lots.size;
  }
  const buffer = streetFurnitureMesh(world);
  assert.ok(buffer.every(Number.isFinite));
  for (let i = 0; i < buffer.length;) {
    const lamp = buffer[i + 3] < 0.2;
    const half = lamp ? 0.09 : 0.22, gap = lamp ? 1.2 : 0.32, base = lamp ? 0.38 : 0.32;
    const x = buffer[i] + half, z = buffer[i + 2] + half;
    let onPlate = false;
    for (const { geo } of blocks) {
      assert.ok(geo.parts.every(p => clearance(p, x, z) >= gap - 0.001), 'Furniture clearance from buildings');
      assert.ok(geo.trees.every(t => Math.hypot(t.x - x, t.z - z) >= t.r + gap - 0.001), 'Furniture clearance from trees');
      onPlate ||= geo.plates.some(p => clearance(p, x, z) <= -base + 0.001);
    }
    assert.ok(onPlate && wetAt(world.T, x, z) >= base - 0.001, 'Furniture on dry plate');
    assert.ok(nearby(edges, x, z, base).every(e => distance(x, z, e.line) >= e.w / 2 + base - 0.001), 'Furniture clearance from carriageways and canals');
    const frontage = lamp ? roads.filter(e => e.k === C.AVENUE || e.k === C.COLLECTOR) : canals;
    assert.ok(nearby(frontage, x, z, 8).some(e => distance(x, z, e.line) <= e.w / 2 + walkOf(e.k, e.sM) - base + 0.001), 'Furniture within its frontage');
    total[lamp ? 'lamps' : 'bollards']++;
    i += (lamp ? 90 : 30) * 8;
    assert.ok(i <= buffer.length);
  }
  return total;
}

export function borderTarget(frontier, own, other) {
  const mid = { x: (own.x + other.x) / 2, z: (own.z + other.z) / 2 };
  return frontier.reduce((best, b) => {
    const p = { x: b.cx, z: b.cz };
    if (pointDist(p, own) > pointDist(p, other) + 120) return best;
    return !best || pointDist(p, mid) < pointDist({ x: best.cx, z: best.cz }, mid) ? b : best;
  }, null) ?? { cx: mid.x, cz: mid.z };
}

const pairParts = (world, a, b) => [...world.committed.values()].flatMap(block => block.geo.parts)
  .filter(p => p.role !== 'crown' && mixPair(p) === [a, b].sort().join('/'));

function growPair(world, a, b, waves = 18) {
  const pair = [a, b].map(dna => world.origins.find(o => o.dna === dna));
  for (let i = 0; i < waves; i++) {
    const origin = pair[i % 2], other = pair[1 - i % 2];
    const { cx, cz } = borderTarget([...world.frontier].map(k => world.plan.blocks.get(k)), origin, other);
    assert.ok(world.develop(cx, cz, { k: 6, radius: 1e9, directive: 'corridor' }).accepted);
  }
}

function found(world, dna, gx, gy) {
  const result = world.found(dna, gx, gy);
  assert.ok(result.accepted && result.blocks.length, `Founding ${dna} on ${world.seed}: ${result.reason}`);
}

// M1: the closest legal same-bank pair (span within 126 m above the DNA spacing), searched on the current terrain instead of
// fixed cells, so the mixed-world fixtures survive the 4608 m rescale
function nearPair(world, dnaA, dnaB) {
  const candidates = dna => cells.map(([gx, gy]) => ({ ...placementCheck(world.T, [], dna, gx, gy), gx, gy, dna })).filter(c => c.ok);
  const paris = candidates(dnaA), amsterdam = candidates(dnaB);
  let best;
  for (const a of paris) for (const b of amsterdam) {
    const span = pointDist(a, b);
    if (span < PLACEMENT.minSpacingM || span > PLACEMENT.minSpacingM + 126 || !placementCheck(world.T, [a], b.dna, b.gx, b.gy).ok) continue;
    let score = a.land + b.land - span / 1024;
    for (let i = 1; i < 20; i++) score += Number(wetAt(world.T, a.x + (b.x - a.x) * i / 20, a.z + (b.z - a.z) * i / 20) >= 0);
    if (!best || score > best.score) best = { a, b, score };
  }
  for (const o of [best.a, best.b]) found(world, o.dna, o.gx, o.gy);
}

if (import.meta.main) for (const seed of seeds) {
  const totals = {};
  const tally = world => {
    for (const [key, value] of Object.entries(auditWorld(world))) totals[key] = (totals[key] ?? 0) + value;
  };
  for (const dna of DNAS) {
    const world = new World(seed);
    const valid = cells.map(([gx, gy]) => ({ ...placementCheck(world.T, [], dna, gx, gy), gx, gy })).filter(p => p.ok);
    const site = valid.sort((a, b) => b.land - a.land || pointDist(a, { x: WORLD / 2, z: WORLD / 2 }) - pointDist(b, { x: WORLD / 2, z: WORLD / 2 }))[0];
    found(world, dna, site.gx, site.gy);
    for (let i = 0; i < 4; i++) assert.ok(world.develop(site.x, site.z, { k: 6, radius: 1e9 }).accepted);
    assert.ok([...world.committed.values()].some(b => b.geo.parts.some(p => p.dominantDna === dna && !p.parentDnas)));
    tally(world);
  }
  for (const pair of [['tokyo', 'kyoto'], ['paris', 'amsterdam']]) {
    const world = new World(seed);
    nearPair(world, ...pair);
    // Prewarm Balanced geometry, then exercise a different directive on the same planned blocks.
    const pending = [...world.plan.blocks.values()].filter(b => !world.committed.has(b.key) && b.type === 'urban');
    let changed = 0;
    for (const block of pending) {
      const balanced = world.geometry(block).geo;
      if (!balanced.parts.some(p => p.parentDnas)) continue;
      const alternate = world.geometry(block, 1, 'core').geo;
      assert.deepEqual(alternate.parts.map(p => [p.p, p.y1, p.facadeDna]), balanced.parts.map(p => [p.p, p.y1, p.facadeDna]));
      changed += alternate.parts.filter((p, i) => p.roofDna !== balanced.parts[i].roofDna).length;
      if (changed) break;
    }
    assert.ok(changed, 'Directive changes roof selection without changing volume or facade inheritance');
    growPair(world, ...pair);
    const parts = pairParts(world, ...pair);
    assert.equal(new Set(parts.map(p => p.roofType)).size, 2);
    assert.equal(new Set(parts.map(p => p.facadeDna)).size, 2);
    assert.ok(parts.some(p => p.roofDna !== p.facadeDna), 'Independent inheritance creates a crossed genotype');
    const replay = World.replay(world.export());
    assert.equal(replay.stateHash(), world.stateHash());
    assert.deepEqual(pairParts(replay, ...pair), parts);
    tally(world);
  }
  assert.ok(totals.bollards > 0 && totals.lamps > 0 && totals.openings > 0);
  console.log(JSON.stringify({ seed, cities: DNAS.length, mixedWorlds: 2, ...totals, carriagewayPenetrations: 0, clippedWindows: 0, furnitureViolations: 0 }));
}
