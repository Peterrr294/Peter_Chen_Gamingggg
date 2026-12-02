// The shared card renderer commits whole blocks in a separately planned prototype city.
import * as THREE from 'three';
import { MAT, aimSun, createSun, enableSunShadows, markCanalBanks, shadowMesh } from './render.js';
import { World } from './core/world.js';
import { C, CLASS_NAME, L, baseOf, bridgeCrossing, cellEdges, cellNodes, cid, edgeCells, edgeNodes, makeFrame, nodeSpokes, toLattice } from './core/plan.js';
import { edgeProfile } from './core/blockGeometry.js';
import { getCityDNA, templateOf } from './core/cityRegistry.js';
import { WORLD, GRID, RASTER, WATER_Y, heightAt, wetAt, shoreY } from './core/terrain.js';
import { BUILDING_STRIDE, blockMesh, civicSite, roadMesh, streetFurnitureMesh } from './core/mesh.js';
import { valueNoise } from './core/rng.js';
import { AgentSystem, MODE } from './agents.js';

const CHUNK = Object.freeze({ gx: 9, gy: 9 });
const CX = (CHUNK.gx + 0.5) * GRID, CZ = (CHUNK.gy + 0.5) * GRID;
const TERRAIN_RADIUS = 440, BASE_Y = -14, CLUSTER_SIZE = 12, CLUSTER_MARGIN = 8, CLUSTER_SPAN = 400;
const GRID_CITIES = new Set(['manhattan', 'chicago', 'barcelona', 'kyoto', 'tokyo', 'singapore']);
const CANONICAL = {
  venice: { tag: 'Lagoon, calli & gabled waterfront', campo: [35, -28], yaw: -0.22 },
  amsterdam: { tag: 'Canal ring, narrow gables & willows', campo: [0, 0], yaw: -0.3 },
  santorini: { tag: 'Caldera terraces, white cubes & blue domes', park: [25, -10], yaw: -0.25 },
  lisbon: { tag: 'Terraced slopes, clay tiles & cypresses', yaw: -0.32 },
  manhattan: { tag: 'Avenues, water towers & pocket park', park: [-56, -48], yaw: -0.32 },
  chicago: { tag: 'Loop towers, brick podiums & riverwalk', park: [0, 0], yaw: -0.38 },
  paris: { tag: 'Plane-lined boulevard, mansards & civic square', park: [-15, -40], yaw: -0.35 },
  barcelona: { tag: 'Chamfered blocks, garden courts & fountain', park: [-36, -40], yaw: -0.37 },
  kyoto: { tag: 'Machiya lanes, courtyard gardens & pavilion', park: [25, -40], yaw: -0.32 },
  tokyo: { tag: 'Station core, micro-lots & pocket park', park: [-57, -49], yaw: -0.32 },
  fez: { tag: 'Ochre medina, enclosed riads & palms', campo: [0, 0], yaw: -0.3 },
  singapore: { tag: 'Sky gardens, rain trees & green corridors', park: [-39, -42], yaw: -0.32 },
};
// custom (API) cities borrow their template DNA's preview framing and keep their own descriptor as the tag
const canon = id => CANONICAL[id] ?? { ...(CANONICAL[templateOf(id)] ?? CANONICAL.manhattan), tag: getCityDNA(id)?.descriptor ?? 'Custom City DNA' };
const isGridCity = id => GRID_CITIES.has(id) || (!CANONICAL[id] && getCityDNA(id)?.category === 'grid');
export const dnaTag = id => canon(id).tag;
// shader-time timeline (s); played at SPEED so the whole sequence takes ~2.8 s of real time
const TL = Object.freeze({ network: 0.6, blocks: 1.0, parcels: 1.35, buildings: 1.75, end: 3.9 }); const SPEED = TL.end / 2.8;
export const STAGES = Object.freeze(['Terrain', 'Network', 'Parcels', 'Buildings & Flora', 'Complete']);
const stageAt = t => (t < TL.network ? 0 : t < TL.parcels ? 1 : t < TL.buildings ? 2 : t < TL.end ? 3 : 4);

// Sample the city's signature landscape on the same 6 m terrain raster as the world.
function canonicalTerrain(dna, seed) {
  const n = WORLD / RASTER + 1; const wet = new Float32Array(n * n).fill(900), height = new Float32Array(n * n).fill(1.2);
  const i0 = Math.floor((CX - TERRAIN_RADIUS) / RASTER), i1 = Math.ceil((CX + TERRAIN_RADIUS) / RASTER);
  for (let j = i0; j <= i1; j++) for (let i = i0; i <= i1; i++) {
    const x = i * RASTER - CX, z = j * RASTER - CZ, k = j * n + i; const bump = 0.5 * (valueNoise(seed + 5, x / 90, z / 90) - 0.5);
    let w = 900, h = 1.2;
    switch (dna) {
      case 'venice': {
        const curve = x / 115 + 0.6;
        const canal = Math.abs(z - 18 - 42 * Math.sin(curve)) / Math.hypot(1, 42 / 115 * Math.cos(curve)) - 22;
        const lagoon = x + 119 + 12 * Math.cos(z / 56);
        w = Math.min(canal, lagoon);
        break;
      }
      case 'amsterdam':
        w = Math.abs(Math.hypot(x + 22, z + 208) - 179) - 15;
        break;
      case 'chicago':
        w = Math.abs(z + 101 - 19 * Math.sin(x / 93)) - 20;
        break;
      case 'santorini':
        w = z + 73 - 28 * Math.cos((x + 28) / 85);
        h = 1.6 + 32 * THREE.MathUtils.smoothstep(w, 0, 32) + 12 * THREE.MathUtils.smoothstep(w, 36, 180);
        break;
      case 'lisbon': {
        const t = z - 28 * Math.sin(x / 105) + 155;
        const step = t / 29;
        h += 4.5 * (Math.floor(step) + THREE.MathUtils.smoothstep(step % 1, 0.66, 1));
        break;
      }
    }
    wet[k] = w;
    height[k] = w < 0 ? -0.6 + 0.03 * Math.max(w, -80) : Math.max(0.9, h + bump);
  }
  return { seed, n, step: RASTER, wet, height };
}

// The isolated display world receives an origin directly so placement stays independent of the page world.
function patchWorld(seed, T, dna) {
  const w = Object.create(World.prototype);
  Object.assign(w, { seed, T, F: makeFrame(seed), origins: [{ dna, gx: CHUNK.gx, gy: CHUNK.gy, x: CX, z: CZ, order: 0 }], phase: { i: 0, j: 0 }, frozenNodes: new Map(), frozenEdges: new Map(),
    committed: new Map(), committedCells: new Set(), builtEdges: new Map(), events: [], commitSeq: 0, cache: new Map(), planVersion: 0,
    stats: { generated: 0, cacheHits: 0, genMs: 0, planMs: [] }, frontier: new Set(), adjacent: new Set() });
  // The showcase samples Fez's residential medina and puts Singapore's station towers alongside sky-garden housing.
  if (dna === 'fez') w.prototypeLotZone = () => 'residential';
  if (dna === 'singapore') w.prototypeLotZone = b => b.cx < CX ? 'residential' : 'commercial';
  // The grid cards use the existing straight lattice, including DNAs with small world-plan warps.
  if (isGridCity(dna) && getCityDNA(dna).network.latticeWarp) {
    const columns = w.F.NI + 1;
    for (let n = 0; n < w.F.NN; n++) {
      const point = baseOf(w.F, n % columns + w.F.imin, Math.floor(n / columns) + w.F.jmin);
      w.frozenNodes.set(n, point);
    }
  }
  w.replan(); return w;
}
const distance = (x, z) => Math.hypot(x - CX, z - CZ);
const inside = ({ minX, minZ, maxX, maxZ }, x, z, inset = 0) =>
  x >= minX + inset && x <= maxX - inset && z >= minZ + inset && z <= maxZ - inset;
const blockEdges = (F, block) => new Set(block.cells.flatMap(c => cellEdges(F, c)));

function selectGrid(w, dna) {
  const { F, plan } = w;
  const { primarySpan: cols, secondarySpan } = getCityDNA(dna).network;
  const rows = secondarySpan * Math.round(6 / secondarySpan);
  const [i, j] = toLattice(F, CX, CZ);
  const startI = Math.round((i - cols / 2) / cols) * cols;
  const startJ = Math.round((j - rows / 2) / secondarySpan) * secondarySpan;
  const windows = [];
  for (let di = -1; di <= 1; di++) for (let dj = -3; dj <= 3; dj++) {
    const left = startI + di * cols, top = startJ + dj * secondarySpan;
    windows.push({ left, top, d: Math.hypot(left + cols / 2 - i, top + rows / 2 - j) });
  }
  windows.sort((a, b) => a.d - b.d);
  for (const { left, top } of windows) {
    const cells = new Set(), edges = new Set(), perimeter = new Set();
    for (let z = 0; z < rows; z++) for (let x = 0; x < cols; x++) {
      const c = cid(F, left - F.imin + x, top - F.jmin + z);
      cells.add(c);
      const [north, south, west, east] = cellEdges(F, c);
      for (const e of [north, south, west, east]) edges.add(e);
      if (x === 0) perimeter.add(west);
      if (x === cols - 1) perimeter.add(east);
      if (z === 0) perimeter.add(north);
      if (z === rows - 1) perimeter.add(south);
    }
    // A bridge needs both landings and its full width inside the slab.
    if ([...perimeter].some(e => !plan.cls[e] || plan.cls[e] === C.BRIDGE)) continue;
    const rim = new Set([...perimeter].flatMap(e => edgeNodes(F, e)));
    if ([...rim].some(n => nodeSpokes(F, n).some(([e]) => plan.cls[e] === C.BRIDGE))) continue;
    const keys = new Set([...cells].map(c => plan.cellBlock[c]).filter(k => k >= 0));
    const blocks = [...keys].map(k => plan.blocks.get(k)).filter(b => b.cells.every(c => cells.has(c)));
    const [minX, minZ] = baseOf(F, left, top);
    return { blocks, edges, bounds: { minX, minZ, maxX: minX + cols * L, maxZ: minZ + rows * L },
      lattice: { cols, rows, left, top }, perimeter };
  }
  throw new Error(`No road-bounded prototype lattice for ${dna}`);
}

// Bridge runs are straight sequences in lattice space. Associate both landings even when
// there are no developable cells in the channel between them.
function bridgeRuns(F, plan) {
  const byNode = new Map(), seen = new Set();
  for (let e = 0; e < F.E; e++) {
    if (plan.cls[e] !== C.BRIDGE || seen.has(e)) continue;
    const crossing = bridgeCrossing(F, plan.cls, e);
    if (!crossing) continue;
    const run = [...crossing.bridges, ...crossing.approaches];
    const nodes = new Set();
    for (const link of crossing.bridges) {
      seen.add(link);
      for (const n of edgeNodes(F, link)) nodes.add(n);
    }
    for (const n of nodes) {
      if (!byNode.has(n)) byNode.set(n, []);
      byNode.get(n).push(run);
    }
  }
  return byNode;
}

function selectCluster(w, dna) {
  const { F, plan } = w;
  const bridges = new Map();
  const byNode = bridgeRuns(F, plan);
  // Cliff cities: keep every block corner on the rim plateau so nothing straddles the drop into the sea.
  const cliffCity = dna === 'santorini';
  const onRim = (n, min) => wetAt(w.T, plan.nx[n], plan.nz[n]) >= min;
  const near = [...plan.blocks.values()].filter(b => distance(b.cx, b.cz) < 275);
  const rim = cliffCity ? near.filter(b => b.cells.every(c => cellNodes(F, c).every(n => onRim(n, 28)))) : near;
  const blocks = rim.length ? rim : near;
  const neighbors = new Map(blocks.map(b => [b.key, new Set()]));
  const byBridge = new Map(), edgesByBlock = new Map(), boundsByBlock = new Map();
  for (const b of blocks) {
    const edges = blockEdges(F, b);
    edgesByBlock.set(b.key, edges);
    for (const e of edges) for (const c of edgeCells(F, e)) {
      const other = plan.cellBlock[c];
      if (other !== b.key && neighbors.has(other)) neighbors.get(b.key).add(other);
    }
    const nodes = new Set(b.cells.flatMap(c => cellNodes(F, c)));
    const runs = new Set([...nodes].flatMap(n => byNode.get(n) ?? []));
    bridges.set(b.key, runs);
    for (const run of runs) {
      if (!byBridge.has(run)) byBridge.set(run, []);
      byBridge.get(run).push(b.key);
      for (const e of run) for (const n of edgeNodes(F, e)) nodes.add(n);
    }
    const xs = [...nodes].map(n => plan.nx[n]), zs = [...nodes].map(n => plan.nz[n]);
    boundsByBlock.set(b.key, { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
  }
  for (const keys of byBridge.values()) for (const key of keys) for (const other of keys) {
    if (key !== other) neighbors.get(key).add(other);
  }

  const compactness = b => distance(b.cx, b.cz) + Math.sqrt(b.cells.length) * L / 2;
  const canalCity = getCityDNA(dna).category === 'canal';
  const ranked = blocks.sort((a, b) => compactness(a) - compactness(b) || a.key - b.key);
  const root = (canalCity && ranked.find(b => bridges.get(b.key).size)) || ranked[0];
  const selected = new Set([root.key]), frontier = new Set(neighbors.get(root.key));
  const selectedEdges = new Set();
  let envelope = boundsByBlock.get(root.key);
  let hasCanal = false;
  function include(key) {
    for (const e of edgesByBlock.get(key)) {
      if (cliffCity && !edgeNodes(F, e).every(n => onRim(n, 24))) continue;
      selectedEdges.add(e);
      if (plan.cls[e] === C.CANAL) hasCanal = true;
    }
    for (const run of bridges.get(key)) for (const e of run) if (!cliffCity || edgeNodes(F, e).every(n => onRim(n, 24))) selectedEdges.add(e);
  }
  include(root.key);
  const expansionScore = b => {
    const canal = canalCity && !hasCanal && [...edgesByBlock.get(b.key)].some(e => plan.cls[e] === C.CANAL);
    return compactness(b) - (canal ? 55 : 0);
  };
  while (frontier.size && selected.size < CLUSTER_SIZE) {
    const options = [...frontier].map(key => {
      const b = plan.blocks.get(key), bounds = boundsByBlock.get(key);
      const minX = Math.min(envelope.minX, bounds.minX), maxX = Math.max(envelope.maxX, bounds.maxX);
      const minZ = Math.min(envelope.minZ, bounds.minZ), maxZ = Math.max(envelope.maxZ, bounds.maxZ);
      return { key, minX, maxX, minZ, maxZ, score: expansionScore(b) };
    }).filter(b => b.maxX - b.minX <= CLUSTER_SPAN && b.maxZ - b.minZ <= CLUSTER_SPAN);
    if (!options.length) break;
    const next = options.sort((a, b) => a.score - b.score || a.key - b.key)[0];
    envelope = next;
    selected.add(next.key);
    frontier.delete(next.key);
    for (const other of neighbors.get(next.key)) if (!selected.has(other)) frontier.add(other);
    include(next.key);
  }
  return { blocks: [...selected].map(k => plan.blocks.get(k)), edges: selectedEdges };
}

function meshBounds(buffers, margin) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [buffer, stride] of buffers) for (let i = 0; i < buffer.length; i += stride) {
    const x = buffer[i], z = buffer[i + 2];
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  return { minX: Math.floor(minX - margin), minZ: Math.floor(minZ - margin),
    maxX: Math.ceil(maxX + margin), maxZ: Math.ceil(maxZ + margin) };
}

// ---------- one display-only landmark per card (never feeds the World, its plan or its hashes) ----------
// Each builder works in metres around its own footprint centre; R is the footprint disc radius at scale 1.
const LM_MATS = new Map();
const lmMat = hex => { let m = LM_MATS.get(hex); if (!m) LM_MATS.set(hex, (m = new THREE.MeshLambertMaterial({ color: hex, flatShading: true }))); return m; };
function lmPiece(g, geo, hex, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, lmMat(hex)); m.position.set(x, y, z); shadowMesh(m, false); m.castShadow = true; g.add(m); return m; }
const lmBox = (g, w, h, d, hex, x, y, z) => lmPiece(g, new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), hex, x, y, z);
const lmCyl = (g, rt, rb, h, hex, x, y, z, seg = 12) => lmPiece(g, new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0), hex, x, y, z);
const lmTaper = (g, wt, wb, h, hex, x, y, z) => lmPiece(g, new THREE.CylinderGeometry(wt * Math.SQRT1_2, wb * Math.SQRT1_2, h, 4).rotateY(Math.PI / 4).translate(0, h / 2, 0), hex, x, y, z); // square frustum (full widths)
const lmDome = (g, r, hex, x, y, z) => lmPiece(g, new THREE.SphereGeometry(r, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), hex, x, y, z);
const lmBall = (g, r, hex, x, y, z) => lmPiece(g, new THREE.SphereGeometry(r, 12, 8), hex, x, y, z);
const lmGable = (g, w, h, len, hex, x, y, z) => lmPiece(g, new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2), hex, x, y, z);
const lmArc = (g, r, tube, arc, rot, hex, x, y, z, ry = 0) => { const m = lmPiece(g, new THREE.TorusGeometry(r, tube, 6, 20, arc).rotateZ(rot), hex, x, y, z); m.rotation.y = ry; return m; };
const UP = new THREE.Vector3(0, 1, 0);
function lmStrut(g, a, b, t, hex) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
  const m = lmPiece(g, new THREE.BoxGeometry(t, len, t), hex); m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m;
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
export const LANDMARKS = {
  manhattan: { name: 'Art Deco setback tower', R: 12.8, build(g) { // Empire State: podium, shaft with piers, three setbacks, mast and needle
    lmBox(g, 18, 6, 18, '#c7bba2', 0, 0, 0); lmBox(g, 14, 50, 14, '#d9cfb8', 0, 6, 0);
    lmBox(g, 1.6, 50, 14.6, '#c2b59b', 0, 6, 0); lmBox(g, 14.6, 50, 1.6, '#c2b59b', 0, 6, 0);
    lmBox(g, 11, 10, 11, '#d2c6ad', 0, 56, 0); lmBox(g, 8.5, 9, 8.5, '#dcd2bb', 0, 66, 0); lmBox(g, 6, 7, 6, '#e6dcc5', 0, 75, 0);
    lmCyl(g, 2.2, 2.8, 8, '#e9e1cb', 0, 82, 0, 8); lmCyl(g, 1, 1.6, 7, '#c9c2b1', 0, 90, 0, 8); lmCyl(g, 0.12, 0.55, 15, '#a7abae', 0, 97, 0, 6);
  } },
  chicago: { name: 'Bundled-tube tower and mirrored bean', R: 15.2, build(g) { // Willis: 3x3 tubes stepping down, twin antennas; Cloud Gate beside it
    const hs = [[62, 90, 108], [78, 108, 90], [50, 62, 78]];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) lmBox(g, 5, hs[j][i], 5, (i + j) % 2 ? '#2e3237' : '#383d44', -8 + i * 5, 0, -5 + j * 5);
    lmCyl(g, 0.3, 0.55, 22, '#d9dcdf', 2, 108, -5, 6); lmCyl(g, 0.3, 0.55, 20, '#d9dcdf', -3, 108, 0, 6);
    lmBall(g, 1, '#d3d8dd', 9.5, 2.3, 6).scale.set(3.6, 2.2, 2.4);
  } },
  venice: { name: 'Brick campanile with green spire', R: 7.2, build(g) { // St Mark's: brick shaft with pilasters, open belfry, attic, verdigris pyramid, gilt angel
    lmBox(g, 10, 1.2, 10, '#d8cdbb', 0, 0, 0); lmBox(g, 8, 36, 8, '#a5533c', 0, 1.2, 0);
    lmBox(g, 8.4, 36, 1.2, '#954a36', 0, 1.2, 0); lmBox(g, 1.2, 36, 8.4, '#954a36', 0, 1.2, 0);
    lmBox(g, 8.8, 0.8, 8.8, '#e8e0d0', 0, 37.2, 0); lmBox(g, 5.4, 6, 5.4, '#3d3631', 0, 38, 0);
    for (const [a, b] of CORNERS) lmBox(g, 1.6, 6, 1.6, '#ece5d8', a * 3.4, 38, b * 3.4);
    lmBox(g, 8.8, 0.8, 8.8, '#e8e0d0', 0, 44, 0); lmBox(g, 7.6, 5, 7.6, '#e2d6c0', 0, 44.8, 0);
    lmTaper(g, 0.05, 7.4, 13, '#6f9d86', 0, 49.8, 0); lmCyl(g, 0.22, 0.22, 1.6, '#d8b24c', 0, 62.6, 0, 6); lmBall(g, 0.45, '#d8b24c', 0, 64.4, 0);
  } },
  amsterdam: { name: 'Dutch brick church tower with tiered crown', R: 10.8, build(g) { // Westerkerk: brick nave, brick + stone tower, octagonal tiers, gilt crown
    lmBox(g, 9, 9, 12, '#8f4634', 0, 0, 3); lmGable(g, 9.4, 6, 12.4, '#47535e', 0, 9, 3);
    lmBox(g, 7, 24, 7, '#94503b', 0, 0, -6.5); lmBox(g, 7.6, 0.8, 7.6, '#e3dacb', 0, 24, -6.5); lmBox(g, 6, 7, 6, '#ddd3c2', 0, 24.8, -6.5);
    lmCyl(g, 2.6, 2.9, 6, '#d6cdbd', 0, 31.8, -6.5, 8); lmCyl(g, 3, 3, 0.6, '#36495a', 0, 37.8, -6.5, 8); lmCyl(g, 1.8, 2.2, 5, '#3c5367', 0, 38.4, -6.5, 8);
    lmCyl(g, 2.1, 2.1, 0.5, '#c9a54b', 0, 43.4, -6.5, 8); lmCyl(g, 1.1, 1.5, 4, '#3c5367', 0, 43.9, -6.5, 8);
    lmBall(g, 1.3, '#d4ae4f', 0, 49, -6.5); lmCyl(g, 0.08, 0.35, 7, '#3c5367', 0, 50, -6.5, 6);
  } },
  paris: { name: 'Tapered iron lattice tower', R: 13.2, build(g) { // Eiffel: four legs with base arches, two decks, tapering shaft, spire
    const iron = '#6e685d', deck = '#5d584f';
    for (const [a, b] of CORNERS) { lmStrut(g, [a * 8, 0, b * 8], [a * 5, 14.5, b * 5], 2.6, iron); lmStrut(g, [a * 4.6, 15.4, b * 4.6], [a * 2.4, 34.5, b * 2.4], 1.8, iron); }
    for (const z of [-6.9, 6.9]) { lmArc(g, 6.9, 0.45, Math.PI, 0, iron, 0, 5, z); lmArc(g, 6.9, 0.45, Math.PI, 0, iron, z, 5, 0, Math.PI / 2); }
    lmBox(g, 13, 1.6, 13, deck, 0, 14, 0); lmBox(g, 7, 1.3, 7, deck, 0, 34, 0);
    lmTaper(g, 1.2, 4.4, 30, iron, 0, 35.3, 0); lmBox(g, 2, 2.2, 2, deck, 0, 65.3, 0); lmCyl(g, 0.12, 0.5, 11, '#8a857a', 0, 67.5, 0, 6);
  } },
  barcelona: { name: 'Four-spire sandstone basilica', R: 12.2, build(g) { // Sagrada Familia: nave block, four facade bell towers with coloured finials, central tower and cross
    lmBox(g, 18, 16, 12, '#d6b886', 0, 0, 2); lmGable(g, 18, 5, 12, '#c9a873', 0, 16, 2);
    [40, 46, 46, 40].forEach((h, i) => { const x = -6 + i * 4; lmCyl(g, 1, 1.9, h, '#d9bd8d', x, 0, -5, 8); lmCyl(g, 0.02, 1, 6, '#cdae7d', x, h, -5, 8); lmBall(g, 0.85, '#c8553d', x, h + 6.4, -5); });
    lmCyl(g, 1.6, 3.6, 56, '#dcc394', 0, 0, 3, 8); lmCyl(g, 0.02, 1.6, 8, '#d2b582', 0, 56, 3, 8);
    lmBox(g, 0.35, 3.2, 0.35, '#efebe3', 0, 64, 3); lmBox(g, 2, 0.35, 0.35, '#efebe3', 0, 65.8, 3);
  } },
  lisbon: { name: 'Triumphal arch and azulejo bell tower', R: 11.2, build(g) { // stone arch with bronze group; bell tower with tile band and terracotta cap
    const stone = '#e6dbc2'; for (const s of [-1, 1]) lmBox(g, 4, 13, 5, stone, s * 6, 0, 0);
    lmArc(g, 4, 0.55, Math.PI, 0, '#d8ccb0', 0, 9, 0); lmBox(g, 16, 6, 5, '#e3d7bd', 0, 13, 0); lmBox(g, 8, 4, 4, '#ddd0b3', 0, 19, 0); lmBox(g, 3, 3.2, 2, '#7f9688', 0, 23, 0);
    lmBox(g, 5.5, 22, 5.5, '#e9dfca', 0, 0, -8); lmBox(g, 5.8, 1.2, 5.8, '#4f7fae', 0, 15, -8); lmBox(g, 5.9, 0.6, 5.9, '#cdbb9a', 0, 22, -8);
    lmBox(g, 4.2, 4, 4.2, '#4a3b33', 0, 22.6, -8); for (const [a, b] of CORNERS) lmBox(g, 1.2, 4, 1.2, '#e9dfca', a * 2.2, 22.6, -8 + b * 2.2);
    lmTaper(g, 0.2, 6, 4.5, '#b9603f', 0, 26.6, -8); lmBall(g, 0.4, '#c9a54b', 0, 31.4, -8);
  } },
  santorini: { name: 'Twin blue-domed Cycladic church', R: 7.8, build(g) { // white cubes, drums, cobalt domes, bell tower
    const white = '#fbfaf7', blue = '#2d689c';
    lmBox(g, 8, 5.5, 8, white, -2.5, 0, 0); lmCyl(g, 2.6, 2.6, 1.4, white, -2.5, 5.5, 0, 16); lmDome(g, 2.8, blue, -2.5, 6.9, 0);
    lmBox(g, 0.25, 1.6, 0.25, '#eeece6', -2.5, 9.6, 0); lmBox(g, 1, 0.25, 0.25, '#eeece6', -2.5, 10.6, 0);
    lmBox(g, 5, 4, 5, '#f7f5f0', 4.5, 0, 0); lmCyl(g, 1.7, 1.7, 1, white, 4.5, 4, 0, 16); lmDome(g, 1.9, blue, 4.5, 5, 0);
    lmBox(g, 2.4, 8, 2.4, white, 3.2, 0, -4.2); lmBox(g, 2.5, 1.3, 1.1, '#3a4a5a', 3.2, 6, -4.2); lmDome(g, 1.2, blue, 3.2, 8, -4.2);
  } },
  tokyo: { name: 'Red-and-white lattice broadcast tower', R: 13.9, build(g) { // Tokyo Tower: four banded legs, ring braces, main and top decks, banded antenna
    const red = '#d15643', white = '#fbfaf7', leg = (a, b, t) => [a * (9 - 6.8 * t), 56 * t, b * (9 - 6.8 * t)];
    for (const [a, b] of CORNERS) for (let k = 0; k < 7; k++) lmStrut(g, leg(a, b, k / 7), leg(a, b, (k + 1) / 7), 1.5, k % 2 ? white : red);
    for (const t of [2 / 7, 4 / 7, 6 / 7]) for (let c = 0; c < 4; c++) { const [a, b] = CORNERS[c], [p, q] = CORNERS[(c + 1) % 4]; lmStrut(g, leg(a, b, t), leg(p, q, t), 0.8, red); }
    lmBox(g, 12.6, 4, 12.6, '#ece8df', 0, 24, 0); lmBox(g, 12.8, 0.8, 12.8, red, 0, 26.2, 0); lmBox(g, 7.2, 2.5, 7.2, '#ece8df', 0, 46, 0);
    lmCyl(g, 0.9, 1.5, 12, red, 0, 56, 0, 8); lmCyl(g, 0.6, 0.9, 10, white, 0, 68, 0, 8); lmCyl(g, 0.15, 0.6, 12, red, 0, 78, 0, 8);
  } },
  kyoto: { name: 'Five-tier wooden pagoda', R: 7.8, build(g) { // stone plinth, vermilion cores, dark eaves, bronze sorin spire with rings
    lmBox(g, 10.5, 1.2, 10.5, '#b9b2a4', 0, 0, 0); let y = 1.2;
    [4.4, 4, 3.8, 3.6, 3.4].forEach((h, i) => { const w = 7.6 - i * 0.9; lmBox(g, w, h, w, '#b8432f', 0, y, 0); lmBox(g, w * 0.5, h * 0.7, w + 0.1, '#e9e1d2', 0, y, 0); lmTaper(g, w * 0.78, w + 3.4, 1.1, '#3b3a3c', 0, y + h - 0.2, 0); y += h + 0.9; });
    lmCyl(g, 0.22, 0.32, 9, '#b9933f', 0, y, 0, 8); for (let k = 0; k < 5; k++) lmCyl(g, 0.7, 0.7, 0.22, '#b9933f', 0, y + 1.5 + k * 1.2, 0, 10);
  } },
  fez: { name: 'Square Moorish minaret and cobalt horseshoe gate', R: 10.2, build(g) { // minaret with tile band, merlons, lantern and green cupola; blue gate with horseshoe arch
    const ochre = '#dfb988', tile = '#4e7ea1', x = -3, z = -2.5;
    lmBox(g, 6.4, 30, 6.4, ochre, x, 0, z); lmBox(g, 6.6, 7, 6.6, '#d5aa76', x, 13, z); lmBox(g, 6.7, 2.2, 6.7, tile, x, 24.5, z); lmBox(g, 7, 1.2, 7, '#e7c697', x, 30, z);
    for (const [a, b] of [...CORNERS, [0, -1], [1, 0], [0, 1], [-1, 0]]) lmBox(g, 1, 1.2, 1, '#e7c697', x + a * 3, 31.2, z + b * 3);
    lmBox(g, 3, 4.6, 3, ochre, x, 31.2, z); lmBox(g, 3.2, 0.8, 3.2, tile, x, 34, z); lmDome(g, 1.7, '#6d9478', x, 35.8, z);
    lmCyl(g, 0.08, 0.08, 2.6, '#c9a54b', x, 37.4, z, 6); for (const [r, y] of [[0.38, 38.4], [0.3, 39.1], [0.22, 39.7]]) lmBall(g, r, '#c9a54b', x, y, z);
    const gx = 4, gz = 4, blue = '#3f6fa6';
    for (const s of [-1, 1]) lmBox(g, 2.2, 8, 2.4, blue, gx + s * 3.6, 0, gz);
    lmBox(g, 9.4, 2.6, 2.4, blue, gx, 8, gz); for (let k = -2; k <= 2; k++) lmBox(g, 0.8, 0.9, 2.4, blue, gx + k * 2.1, 10.6, gz);
    lmArc(g, 2.5, 0.45, 1.25 * Math.PI, -Math.PI / 8, '#e8c896', gx, 5.4, gz);
  } },
  singapore: { name: 'Three towers, curved sky park and supertrees', R: 16.6, build(g) { // Marina Bay Sands: three slabs, a curved SkyPark across them, two Supertrees
    for (const x of [-9, 0, 9]) { lmBox(g, 5, 46, 7, '#cfd8dc', x, 0, 0); lmBox(g, 5.2, 46, 0.6, '#6f8794', x, 0, 0); }
    lmBox(g, 26, 2.2, 7, '#e3e7e4', 0, 46, 0); for (const s of [-1, 1]) lmCyl(g, 3.5, 3.5, 2.2, '#e3e7e4', s * 13, 46, 0, 16);
    lmBox(g, 28, 0.6, 4.6, '#7aa66d', 0, 48.2, 0);
    for (const [x, z, h] of [[-5, 9.5, 16], [5, 10, 12]]) { lmCyl(g, 1.4, 0.7, h, '#6a5a78', x, 0, z, 10); lmCyl(g, 4.2, 1.8, 2.2, '#7d9e5c', x, h, z, 14); }
  } },
};
// rendered plaza height (the plate top sits 0.18 m above the terrain)
const groundAt = (T, x, z) => heightAt(T, x, z) + 0.18;
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const inLoop = (l, x, z) => { let c = false; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) { const zi = l[i + 1], zj = l[j + 1]; if ((zi > z) !== (zj > z) && x < (l[j] - l[i]) * (z - zi) / (zj - zi) + l[i]) c = !c; } return c; };
const loopDist = (l, x, z) => { let m = Infinity; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) m = Math.min(m, segDist(x, z, l[j], l[j + 1], l[i], l[i + 1])); return m; };
// Open room (m) at a point of a block: distance to plate edges, building footprints and the block's own carriageways.
function roomAt(geo, x, z) {
  const plate = geo.plates.find(p => inLoop(p.p, x, z) && !p.holes.some(h => inLoop(h, x, z))); if (!plate) return -1;
  let m = Math.min(loopDist(plate.p, x, z), ...plate.holes.map(h => loopDist(h, x, z)));
  for (const q of geo.parts) { if (inLoop(q.p, x, z) && !q.holes.some(h => inLoop(h, x, z))) return -1; m = Math.min(m, loopDist(q.p, x, z), ...q.holes.map(h => loopDist(h, x, z))); }
  for (const [ax, az, bx, bz, hw] of geo.streets ?? []) m = Math.min(m, segDist(x, z, ax, az, bx, bz) - hw);
  return m;
}
const URBAN_LANDMARKS = new Set(['manhattan', 'chicago', 'barcelona', 'tokyo', 'lisbon', 'singapore', 'amsterdam', 'santorini']);
// Urban landmarks replace a central/tall building inside an urban block so they rise out of the city fabric;
// civic/temple landmarks (venice, paris, kyoto, fez) stand on their campo / esplanade / garden square.
function planLandmark(dna, T, blocks) {
  const spec = LANDMARKS[dna]; if (!spec) return null;
  if (URBAN_LANDMARKS.has(dna)) {
    const urban = blocks.filter(b => b.type === 'urban' && b.geo.parts.length);
    const pool = urban.length ? urban : blocks;
    let best = null;
    for (const b of pool) for (const part of b.geo.parts) {
      const p = part.p; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, cx = 0, cz = 0;
      const m = p.length / 2;
      for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); cx += p[i] / m; cz += p[i + 1] / m; }
      const span = Math.min(x1 - x0, z1 - z0), h = (part.y1 ?? 0) - (part.y0 ?? 0);
      if (span < 6) continue;
      const sc = h * 1.4 + span * 1.5 - distance(cx, cz) * 0.12 + (part.role === 'tower' ? 30 : 0);
      if (!best || sc > best.sc) best = { sc, b, x: cx, z: cz, span };
    }
    if (best) {
      const s = Math.max(0.75, Math.min(1.05, (best.span * 0.95) / (spec.R * 1.35))), r = spec.R * s;
      const ys = [[0, 0], ...CORNERS.map(([a, c]) => [a * r * 0.6, c * r * 0.6])].map(([dx, dz]) => groundAt(T, best.x + dx, best.z + dz));
      return { dna, name: spec.name, block: best.b.key, urban: true, x: +best.x.toFixed(2), z: +best.z.toFixed(2), y: Math.max(...ys), yMin: Math.min(...ys), s: +s.toFixed(3), r: +r.toFixed(2) };
    }
  }
  const plazas = blocks.filter(b => b.type === 'park' || b.type === 'campo');
  const pool = plazas.length ? plazas : [...blocks].sort((a, b) => distance(a.cx, a.cz) - distance(b.cx, b.cz)).slice(0, 4);
  let best = null;
  for (const b of pool) for (const plate of b.geo.plates) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < plate.p.length; i += 2) { x0 = Math.min(x0, plate.p[i]); x1 = Math.max(x1, plate.p[i]); z0 = Math.min(z0, plate.p[i + 1]); z1 = Math.max(z1, plate.p[i + 1]); }
    for (let z = z0 + 0.75; z < z1; z += 1.5) for (let x = x0 + 0.75; x < x1; x += 1.5) {
      const room = roomAt(b.geo, x, z) - 1.2; if (room <= 0) continue; // 1.2 m keeps the footprint off the curb, lamps and bollards
      const key = [Math.min(room, spec.R), -Math.hypot(x - b.cx, z - b.cz)];
      if (!best || key[0] > best.key[0] + 1e-6 || (Math.abs(key[0] - best.key[0]) <= 1e-6 && key[1] > best.key[1])) best = { key, b, x, z, room };
    }
  }
  if (!best) return null;
  const s = Math.min(1, best.room / spec.R), r = spec.R * s;
  const ys = [[0, 0], ...CORNERS.map(([a, c]) => [a * r * 0.7, c * r * 0.7])].map(([dx, dz]) => groundAt(T, best.x + dx, best.z + dz));
  return { dna, name: spec.name, block: best.b.key, urban: false, x: +best.x.toFixed(2), z: +best.z.toFixed(2), y: Math.max(...ys), yMin: Math.min(...ys), s: +s.toFixed(3), r: +r.toFixed(2) };
}
// THREE group of the city's landmark at its planned site; scale.y is animated by ChunkPreview during Stage 3.
export function buildChunkLandmark(dna, out, T) {
  const g = new THREE.Group(); const spec = LANDMARKS[dna]; if (!spec || !out) return g;
  const structure = new THREE.Group();
  spec.build(structure);
  g.add(structure);
  const drop = (out.y - out.yMin) / out.s; if (drop > 0.2) lmCyl(g, spec.R, spec.R, drop + 0.4, '#c9bea8', 0, -drop - 0.4, 0, 16); // terrace plinth on stepped ground
  g.position.set(out.x, out.y ?? groundAt(T, out.x, out.z), out.z); g.scale.setScalar(out.s); g.userData = { s: out.s };
  return g;
}
// Fez: up to four connected calli touching the souk plaza become a 7.5 m collector, so cars share the central souk street.
function promoteSouk(F, plan, plaza, roads) {
  const nodes = new Set(plan.blocks.get(plaza.key).cells.flatMap(c => cellNodes(F, c)));
  const mid = r => Math.hypot((r.ax + r.bx) / 2 - plaza.cx, (r.az + r.bz) / 2 - plaza.cz);
  const open = roads.filter(r => r.k === C.CALLE && (nodes.has(r.a) || nodes.has(r.b))).sort((p, q) => mid(p) - mid(q) || p.e - q.e);
  if (!open.length) return [];
  const chain = [open.shift()], ends = new Set([chain[0].a, chain[0].b]);
  while (chain.length < 4) {
    const i = open.findIndex(r => ends.has(r.a) || ends.has(r.b)); if (i < 0) break;
    const [r] = open.splice(i, 1); chain.push(r); ends.add(r.a); ends.add(r.b);
  }
  for (const r of chain) Object.assign(r, { k: C.COLLECTOR, w: 7.5, sM: 0 });
  return chain.map(r => r.e);
}
const PLAZA_TREE = { fez: [2.1, 7], venice: [1.7, 5.5] }; // crown radius, height (m) of the extra plaza trees
// Display copy of the landmark block: trees under the footprint go, its small civic piece is replaced, and in Fez / Venice a
// thin canopy is topped up with plaza trees until the card shows at least 18.
function landmarkBlockGeo(dna, T, lm, geo, treeTotal) {
  const keep = geo.trees.filter(t => Math.hypot(t.x - lm.x, t.z - lm.z) >= lm.r + t.r + 0.4);
  const parts = lm.urban ? geo.parts.filter(part => {
    const p = part.p, m = p.length / 2; let cx = 0, cz = 0;
    for (let i = 0; i < p.length; i += 2) { cx += p[i] / m; cz += p[i + 1] / m; }
    return Math.hypot(cx - lm.x, cz - lm.z) > lm.r * 0.85;
  }) : geo.parts;
  const display = { ...geo, parts, civic: false, trees: keep };
  const tree = PLAZA_TREE[dna]; let need = tree ? Math.min(10, 18 - (treeTotal - geo.trees.length + keep.length)) : 0;
  const style = getCityDNA(dna).morphology.landscapeStyle, [r, h] = tree ?? [0, 0], added = [];
  for (let ring = 0; need > 0 && ring < 5; ring++) {
    const d = lm.r + r + 1.2 + ring * 3.2, n = Math.max(6, Math.floor(2 * Math.PI * d / 4.5));
    for (let k = 0; k < n && need > 0; k++) {
      const a = (k + ring * 0.5) / n * 2 * Math.PI, x = lm.x + Math.cos(a) * d, z = lm.z + Math.sin(a) * d;
      if (wetAt(T, x, z) < 0 || roomAt(geo, x, z) < r + 0.3) continue;
      if (display.trees.some(t => Math.hypot(t.x - x, t.z - z) < Math.max(4, t.r + r + 0.3))) continue;
      const t = { x: +x.toFixed(2), z: +z.toFixed(2), r, h: +(h * (0.9 + 0.2 * ((k * 7 + ring * 3) % 5) / 4)).toFixed(2), style };
      display.trees = [...display.trees, t]; added.push(t); need--;
    }
  }
  return { display, removed: geo.trees.length - keep.length, added: added.length };
}

export function buildChunk(dna, seed) {
  const t0 = performance.now();
  const T = canonicalTerrain(dna, seed), w = patchWorld(seed, T, dna);
  const selection = isGridCity(dna) ? selectGrid(w, dna) : selectCluster(w, dna);
  const { blocks: candidates, edges, lattice = null, perimeter } = selection;
  const setting = canon(dna), openSpace = setting.park ?? setting.campo;
  if (openSpace) {
    const [x, z] = openSpace;
    const score = b => Math.hypot(b.cx - CX - x, b.cz - CZ - z) + Math.max(0, b.cells.length - 4) * 20;
    const site = [...candidates].sort((a, b) => score(a) - score(b) || a.key - b.key)[0];
    if (site) site.type = setting.park ? 'park' : 'campo';
  }
  candidates.sort((a, b) => distance(a.cx, a.cz) - distance(b.cx, b.cz) || a.key - b.key);
  const out = { blocks: [], roads: [], deferFrontier: true };
  for (const b of candidates) w.commitBlock(b, out);

  // Include roads in water cells, and complete any bridge runs reached by the cluster.
  const { F, plan } = w;
  for (const e of edges) {
    if (!plan.cls[e] || w.builtEdges.has(e)) continue;
    const { k, sM, w: width } = edgeProfile(plan, w, e);
    const [a, b] = edgeNodes(F, e);
    const road = { e, k, sM, w: width, a, b };
    w.builtEdges.set(e, road);
    out.roads.push({ ...road, ax: plan.nx[a], az: plan.nz[a], bx: plan.nx[b], bz: plan.nz[b] });
  }
  const plaza = out.blocks.find(b => b.type === 'campo' || b.type === 'park');
  const souk = dna === 'fez' && plaza ? promoteSouk(F, plan, plaza, out.roads) : [];

  const delay = (x, z) => Math.min(1, distance(x, z) / 200);
  const blocks = out.blocks.map(b => blockMesh(T, b.geo, TL.blocks + 0.35 * delay(b.cx, b.cz)));
  // Landmark: planned on committed geometry; its block is drawn from a display copy (blocks[] stays the committed mesh).
  const treeTotal = out.blocks.reduce((n, b) => n + (b.geo.trees ?? []).length, 0);
  const landmark = planLandmark(dna, T, out.blocks);
  let landmarkBlock = null;
  if (landmark) {
    const index = out.blocks.findIndex(b => b.key === landmark.block), b = out.blocks[index];
    const { display, removed, added } = landmarkBlockGeo(dna, T, landmark, b.geo, treeTotal);
    landmarkBlock = { index, mesh: blockMesh(T, display, TL.blocks + 0.35 * delay(b.cx, b.cz)), geo: display };
    Object.assign(landmark, { treesRemoved: removed, plazaTrees: added });
  }
  const kinds = {};
  for (const r of out.roads) {
    r.delay = TL.network + 0.4 * delay((r.ax + r.bx) / 2, (r.az + r.bz) / 2);
    const kind = CLASS_NAME[r.k];
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  }
  const byEdge = new Map(out.roads.map(r => [r.e, r]));
  const stagedBridges = new Set();
  for (const r of out.roads) {
    if (r.k !== C.BRIDGE || stagedBridges.has(r.e)) continue;
    const { bridges, approaches } = bridgeCrossing(F, plan.cls, r.e);
    const birth = Math.max(...[...bridges, ...approaches].map(e => byEdge.get(e).delay));
    for (const e of bridges) {
      byEdge.get(e).delay = birth;
      stagedBridges.add(e);
    }
  }
  const roads = roadMesh(T, out.roads);
  const furniture = streetFurnitureMesh(w);
  for (let i = 7; i < furniture.length; i += 8) furniture[i] = TL.buildings + 0.25;
  const bounds = selection.bounds ?? meshBounds([
    [roads, 8], [furniture, 8],
    ...blocks.flatMap(b => [[b.b, BUILDING_STRIDE], [b.plate, 7], [b.lines, 4]]),
  ], CLUSTER_MARGIN);
  const stats = { dna, seed, bounds, lattice, widthM: bounds.maxX - bounds.minX, depthM: bounds.maxZ - bounds.minZ,
    blocks: out.blocks.length, types: [...new Set(out.blocks.map(b => b.type))], parts: 0, lots: 0, trees: 0,
    roads: kinds, roofs: {}, civic: [], minBase: Infinity, maxBase: -Infinity, souk: souk.length,
    landmark: landmark && { name: landmark.name, s: landmark.s, r: landmark.r, block: landmark.block, treesRemoved: landmark.treesRemoved, plazaTrees: landmark.plazaTrees } };
  out.blocks.forEach((b, i) => {
    const geo = i === landmarkBlock?.index ? landmarkBlock.geo : b.geo; // displayed trees / civic pieces
    stats.parts += b.geo.parts.length; stats.lots += b.geo.parcels.length; stats.trees += (geo.trees ?? []).length;
    const site = geo.civic === false ? null : civicSite(geo); if (site?.s) stats.civic.push(site.kind);
    for (const p of b.geo.parts) { const rt = p.roofType ?? (p.role === "tower" || p.role === "crown" ? "flat" : "none"); stats.roofs[rt] = (stats.roofs[rt] ?? 0) + 1; stats.minBase = Math.min(stats.minBase, p.y0); stats.maxBase = Math.max(stats.maxBase, p.y0); }
  });
  stats.minBase = +stats.minBase.toFixed(2); stats.maxBase = +stats.maxBase.toFixed(2); stats.ms = +(performance.now() - t0).toFixed(1);
  const traffic = out.roads.map(r => [r.ax, r.az, r.bx, r.bz, r.k, r.w, r.sM, dna]);
  return { T, blocks, roads, furniture, traffic, bounds, stats, perimeter, landmark, landmarkBlock,
    committed: out.blocks, roadRecords: out.roads, plan: w.plan,
    sites: out.blocks.map(b => ({ cx: b.cx, cz: b.cz, type: b.type, zone: b.geo.zone })) };
}

// ---------- GPU side ----------
function geometry(chunks, layout) { // de-interleave several Float32Array buffers sharing one vertex layout
  const stride = layout.reduce((s, [, n]) => s + n, 0); const m = chunks.reduce((s, c) => s + c.length / stride, 0); const g = new THREE.BufferGeometry(); let off = 0;
  for (const [name, size] of layout) { const a = new Float32Array(m * size); let v = 0; for (const c of chunks) for (let s = 0; s < c.length; s += stride, v++) for (let q = 0; q < size; q++) a[v * size + q] = c[s + off + q]; g.setAttribute(name, new THREE.BufferAttribute(a, size)); off += size; }
  return g;
}
function terrainGeometry(T, dna, { minX, minZ, maxX, maxZ }) {
  const width = maxX - minX, depth = maxZ - minZ;
  const cols = Math.ceil(width / T.step) + 1, rows = Math.ceil(depth / T.step) + 1;
  const sx = width / (cols - 1), sz = depth / (rows - 1);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, radius = Math.hypot(width, depth) / 2;
  const count = cols * rows;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), rev = new Float32Array(count), wet = new Float32Array(count), nor = new Float32Array(count * 3);
  const meadow = new THREE.Color('#c6d3a5'), land = new THREE.Color('#ced7ad'), high = new THREE.Color('#dad5bc'), c = new THREE.Color(); const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * cols + i; const x = minX + i * sx, z = minZ + j * sz; const wv = wetAt(T, x, z), h = heightAt(T, x, z);
    pos[k * 3] = x; pos[k * 3 + 1] = shoreY(wv, h); pos[k * 3 + 2] = z; wet[k] = wv; rev[k] = 0.45 * Math.hypot(x - cx, z - cz) / radius;
    if (dna === 'singapore') c.copy(meadow).lerp(land, 0.12);
    else c.copy(high).lerp(land, cl(Math.max(0, 10 - wv) / 18, 0, 1));
    c.toArray(col, k * 3); }
  const hy = k => pos[k * 3 + 1];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    const dx = (hy(i < cols - 1 ? k + 1 : k) - hy(i > 0 ? k - 1 : k)) / ((i > 0 && i < cols - 1 ? 2 : 1) * sx);
    const dz = (hy(j < rows - 1 ? k + cols : k) - hy(j > 0 ? k - cols : k)) / ((j > 0 && j < rows - 1 ? 2 : 1) * sz);
    const len = Math.hypot(dx, 1, dz);
    nor[k * 3] = -dx / len; nor[k * 3 + 1] = 1 / len; nor[k * 3 + 2] = -dz / len;
  }
  const idx = []; for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + 1, e = a + cols, f = e + 1; idx.push(a, e, b, b, e, f); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aReveal', new THREE.BufferAttribute(rev, 1)); g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  const sp = [], sc = [], sr = [], sw = [], sn = [];
  const rim = [];
  for (let i = 0; i < cols - 1; i++) rim.push([i, [0, 0, -1]]);
  for (let j = 0; j < rows - 1; j++) rim.push([j * cols + cols - 1, [1, 0, 0]]);
  for (let i = cols - 1; i > 0; i--) rim.push([(rows - 1) * cols + i, [0, 0, 1]]);
  for (let j = rows - 1; j > 0; j--) rim.push([j * cols, [-1, 0, 0]]);
  const section = new THREE.Color('#c3b59e'), plinth = new THREE.Color('#a19583');
  for (let r = 0; r < rim.length; r++) {
    const [a, normal] = rim[r], [b] = rim[(r + 1) % rim.length];
    for (const [k, top] of [[a, true], [b, true], [b, false], [a, true], [b, false], [a, false]]) {
      sp.push(pos[k * 3], top ? hy(k) : BASE_Y, pos[k * 3 + 2]);
      sc.push(...(top ? section : plinth).toArray()); sr.push(rev[k]); sw.push(900); sn.push(...normal);
    }
  }
  const sg = new THREE.BufferGeometry();
  for (const [name, values, size] of [['position', sp, 3], ['color', sc, 3], ['aReveal', sr, 1], ['aWet', sw, 1], ['normal', sn, 3]]) {
    sg.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  }
  return { g, sg };
}

const SHADER_MAIN = /void main\(\)\s*\{/;

// World materials park unborn geometry below ground. A freestanding slab needs
// to hide those faces by birth time so they cannot appear underneath it.
function stagedMaterial(mat) {
  const age = 'varying float vChunkAge;\n';
  mat.vertexShader = age + mat.vertexShader.replace('gl_Position =', 'vChunkAge = uTime - aBirth; gl_Position =');
  mat.fragmentShader = age + mat.fragmentShader.replace(SHADER_MAIN, '$& if (vChunkAge < 0.0) discard;');
  return mat;
}

// Clip the outer pavement triangles at the slab walls. Interpolate the road
// attributes as well, including the canal coordinate assigned to the uncut ribbon.
function clipRoadGeometry(geo, { minX, minZ, maxX, maxZ }) {
  const attributes = Object.entries(geo.attributes);
  const planes = [[0, minX, 1], [0, maxX, -1], [2, minZ, 1], [2, maxZ, -1]];
  const vertices = [];
  for (let i = 0; i < geo.attributes.position.count; i += 3) {
    let face = [i, i + 1, i + 2].map(v => attributes.flatMap(([, a]) =>
      Array.from(a.array.subarray(v * a.itemSize, (v + 1) * a.itemSize))));
    for (const [axis, limit, sign] of planes) {
      const clipped = [];
      for (let j = 0; j < face.length; j++) {
        const a = face[j], b = face[(j + 1) % face.length];
        const da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign;
        if (da >= 0) clipped.push(a);
        if (da * db < 0) {
          const t = da / (da - db);
          const p = a.map((x, k) => x + (b[k] - x) * t);
          p[axis] = limit;
          clipped.push(p);
        }
      }
      face = clipped;
    }
    for (let j = 1; j + 1 < face.length; j++) vertices.push(...face[0], ...face[j], ...face[j + 1]);
  }
  const clipped = geometry([vertices], attributes.map(([name, a]) => [name, a.itemSize]));
  geo.dispose();
  return clipped;
}

export class ChunkPreview {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.className = 'chunk-canvas'; this.canvas.setAttribute('aria-label', 'Live 3D prototype chunk. Drag to orbit, wheel to zoom.');
    this.renderer = null; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#e7e5dd');
    this.camera = new THREE.OrthographicCamera(-160, 160, 160, -160, 2, 1800);
    this.mats = { building: stagedMaterial(MAT.building()), plate: stagedMaterial(MAT.plate()), road: stagedMaterial(MAT.road()),
      line: MAT.line(), terrain: MAT.terrain() };
    this.group = new THREE.Group(); this.scene.add(this.group); this.landmark = null;
    this.bottom = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#a19583' }));
    this.scene.add(this.bottom);
    this.orbit = { yaw: -0.32, pitch: -0.69, zoom: 1 }; this.target = new THREE.Vector3(CX, 8, CZ); this.t0 = 0; this.raf = 0; this.dirty = true; this.cur = null; this.stage = -1; this.onStage = null; this.cache = new Map(); this.frames = 0;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.sun = createSun(this.scene, 1024);
    this.reducedMotion.addEventListener('change', () => { this.dirty = true; });
    const agentMaterial = new THREE.MeshLambertMaterial();
    this.models = [
      new THREE.CapsuleGeometry(0.35, 0.95, 3, 6).translate(0, 0.85, 0),
      new THREE.BoxGeometry(1.65, 1.4, 3.9).translate(0, 0.7, 0),
      new THREE.CylinderGeometry(1, 0.7, 0.8, 6).scale(0.9, 1, 2.6).translate(0, 0.4, 0),
    ].map(g => {
      const mesh = new THREE.InstancedMesh(g, agentMaterial, 24);
      const vertices = g.attributes.position;
      let radius = 0;
      for (let i = 0; i < vertices.count; i++) radius = Math.max(radius, Math.hypot(vertices.getX(i), vertices.getZ(i)));
      mesh.userData.radius = radius;
      mesh.count = 0; mesh.frustumCulled = false; this.scene.add(mesh); return mesh;
    });
    this.agentTransform = new THREE.Object3D();
    this.agentColors = [0x405264, 0xad533f, 0x235d74].map(c => new THREE.Color(c));
    this.frameHalfH = 143; this.frameHalfW = 183;
    let drag = null; const c = this.canvas;
    c.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!drag) return; e.stopPropagation(); this.orbit.yaw += (e.clientX - drag.x) * 0.008; this.orbit.pitch = Math.max(-1.35, Math.min(-0.3, this.orbit.pitch - (e.clientY - drag.y) * 0.006)); drag = { x: e.clientX, y: e.clientY }; this.dirty = true; });
    const end = e => { if (!drag) return; e.stopPropagation(); drag = null; }; c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); this.orbit.zoom = THREE.MathUtils.clamp(this.orbit.zoom * Math.exp(-e.deltaY * 0.0012), 0.55, 2.5); this.dirty = true; }, { passive: false });
    c.addEventListener('dblclick', e => e.stopPropagation());
    this.ro = new ResizeObserver(() => this.resize());
  }
  ensureRenderer() { if (this.renderer) return; this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true }); enableSunShadows(this.renderer); this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.ro.observe(this.canvas); }
  resize() {
    if (!this.renderer) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h, halfH = Math.max(this.frameHalfH, this.frameHalfW / aspect);
    this.camera.left = -halfH * aspect; this.camera.right = halfH * aspect;
    this.camera.top = halfH; this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix(); this.dirty = true;
  }
  mount(host, onStage) { this.onStage = onStage; if (this.canvas.parentElement !== host) host.append(this.canvas); this.ensureRenderer(); this.resize(); this.loop(); if (this.cur) this.onStage?.(STAGES[Math.max(0, this.stage)], this.cur.stats); }
  unmount() { cancelAnimationFrame(this.raf); this.raf = 0; this.canvas.remove(); this.onStage = null; }
  show(dna, seed) {
    const key = `${dna}:${seed}`;
    this.orbit = { yaw: canon(dna).yaw, pitch: -0.77, zoom: 1 };
    if (this.cur?.key === key) return this.replay();
    let ch = this.cache.get(key);
    if (!ch) {
      const { T, blocks, roads, furniture, traffic, bounds, stats, sites, landmark, landmarkBlock } = buildChunk(dna, seed);
      ch = { key, T, blocks, roads, furniture, traffic, bounds, stats, sites, landmark, landmarkBlock };
      this.cache.set(key, ch);
      if (this.cache.size > 3) this.cache.delete(this.cache.keys().next().value);
    }
    for (const o of [...this.group.children]) { this.group.remove(o); o.geometry.dispose(); o.customDepthMaterial?.dispose(); }
    if (this.landmark) { this.scene.remove(this.landmark); this.landmark.traverse(o => o.geometry?.dispose()); }
    this.landmark = buildChunkLandmark(dna, ch.landmark, ch.T); this.landmark.visible = false; this.scene.add(this.landmark);
    const shown = ch.blocks.map((b, i) => (i === ch.landmarkBlock?.index ? ch.landmarkBlock.mesh : b)); // the landmark block's display copy
    const { minX, minZ, maxX, maxZ } = ch.bounds;
    this.bottom.scale.set(maxX - minX, 1, maxZ - minZ);
    this.bottom.position.set((minX + maxX) / 2, BASE_Y - 0.5, (minZ + maxZ) / 2);
    const { g, sg } = terrainGeometry(ch.T, dna, ch.bounds); const add = (geo, mat, line = false) => { const o = line ? new THREE.LineSegments(geo, mat) : new THREE.Mesh(geo, mat); o.frustumCulled = false; if (!line) shadowMesh(o, mat === this.mats.building); this.group.add(o); };
    add(g, this.mats.terrain); add(sg, this.mats.terrain);
    const roads = geometry([ch.roads, ch.furniture], [['position', 3], ['color', 3], ['aAlong', 1], ['aBirth', 1]]);
    markCanalBanks(roads);
    add(ch.stats.lattice ? clipRoadGeometry(roads, ch.bounds) : roads, this.mats.road);
    add(geometry(shown.map(b => b.plate), [['position', 3], ['color', 3], ['aBirth', 1]]), this.mats.plate);
    add(geometry(shown.map(b => b.lines), [['position', 3], ['aBirth', 1]]), this.mats.line, true);
    add(geometry(shown.map(b => b.b), [['position', 3], ['normal', 3], ['color', 3], ['aY0', 1], ['aBirth', 1], ['aWall', 3]]), this.mats.building);
    this.fit({ blocks: shown, bounds: ch.bounds }, g);
    this.resize();
    this.cur = ch; return this.replay();
  }
  ensure(dna, seed) { return this.cur?.key === `${dna}:${seed}` ? this.cur.stats : this.show(dna, seed); }
  fit({ blocks, bounds }, terrain) {
    const { yaw, pitch } = this.orbit, lift = -Math.sin(pitch), upY = Math.cos(pitch);
    const upX = Math.sin(yaw) * lift, upZ = Math.cos(yaw) * lift;
    const { minX, minZ, maxX, maxZ } = bounds;
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    let minY = Infinity, maxY = -Infinity, halfW = 0;
    const measure = (x, y, z) => {
      const v = (x - cx) * upX + y * upY + (z - cz) * upZ;
      minY = Math.min(minY, v); maxY = Math.max(maxY, v);
      halfW = Math.max(halfW, Math.abs((x - cx) * rightX + (z - cz) * rightZ));
    };
    const ground = terrain.attributes.position.array;
    for (let i = 0; i < ground.length; i += 3) measure(ground[i], ground[i + 1], ground[i + 2]);
    for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) measure(x, BASE_Y, z);
    for (const { b } of blocks) for (let i = 0; i < b.length; i += BUILDING_STRIDE) {
      measure(b[i], b[i + 1], b[i + 2]);
    }
    if (this.landmark?.children.length) { // the landmark's full-grown box, so its spire is never clipped at the top of the card
      this.landmark.visible = true; this.landmark.scale.setScalar(this.landmark.userData.s); this.landmark.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.landmark);
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) measure(x, y, z);
    }
    this.target.set(cx, (minY + maxY) / (2 * upY), cz);
    this.frameHalfH = (maxY - minY) / 2 + 18;
    this.frameHalfW = halfW + 14;
  }
  replay() {
    this.t0 = performance.now(); this.stage = -1; this.dirty = true;
    if (this.cur) {
      this.traffic = new AgentSystem(this.cur.T, this.cur.stats.seed);
      this.traffic.addRoads(this.cur.traffic); this.traffic.addBlocks(this.cur.sites);
      for (let i = 0; i < 40; i++) this.traffic.step(0.05); // 2 s warm-up: agents are spread over the chunk when Complete begins
      this.trafficAt = this.t0; for (const mesh of this.models) mesh.count = 0;
    }
    this.loop(); return this.cur?.stats;
  }
  time() { return ((performance.now() - this.t0) / 1000) * SPEED; }
  loop() { if (this.raf || !this.renderer) return; const tick = () => { this.raf = 0; if (!this.canvas.isConnected) return; this.frame(); this.raf = requestAnimationFrame(tick); }; this.raf = requestAnimationFrame(tick); }
  animateTraffic() {
    const now = performance.now(), dt = (now - this.trafficAt) / 1000;
    if (dt < 1 / 30) return false;
    this.trafficAt = now; this.traffic.step(dt);
    const counts = [0, 0, 0], limits = [16, 8, 4];
    const o = this.agentTransform;
    for (const a of this.traffic.agents) {
      const { mode } = a;
      const mesh = this.models[mode], scale = mode === MODE.PED ? 1.8 : 1.45; // legible at card size
      if (counts[mode] >= limits[mode] || !inside(this.cur.bounds, a.x, a.z, mesh.userData.radius * scale)) continue;
      if (mode !== MODE.BOAT && wetAt(this.cur.T, a.x, a.z) < 0 && a.y < 2.6) continue;
      const y = mode === MODE.BOAT ? Math.max(WATER_Y + 0.15, a.y) : a.y;
      o.position.set(a.x, y, a.z); o.rotation.y = -a.yaw; o.scale.setScalar(scale); o.updateMatrix();
      const i = counts[mode]++;
      mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, this.agentColors[mode]);
    }
    this.models.forEach((mesh, mode) => {
      mesh.count = counts[mode]; mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
    return true;
  }
  frame() {
    if (!this.cur) return;
    const t = this.reducedMotion.matches ? TL.end + 1 : this.time();
    const st = stageAt(t), animating = st < 4 || this.stage < 4;
    if (st !== this.stage) { this.stage = st; this.onStage?.(STAGES[st], this.cur.stats); }
    if (this.landmark?.children.length) {
      // Keep the terrace plinth planted while the landmark above it rises.
      const grow = THREE.MathUtils.smoothstep(t, TL.buildings, TL.buildings + 0.9);
      this.landmark.visible = st >= 3;
      this.landmark.children[0].scale.y = Math.max(0.001, grow);
    }
    const moving = st === 4 && !this.reducedMotion.matches && this.animateTraffic();
    if (!animating && !moving && !this.dirty) return; this.dirty = false;
    for (const m of Object.values(this.mats)) m.uniforms.uTime.value = Math.min(t, TL.end + 1);
    const waterTime = this.reducedMotion.matches ? 0 : t / SPEED;
    for (const key of ['terrain', 'road']) this.mats[key].uniforms.uWaterTime.value = waterTime;
    aimSun(this.sun, this.target, 220);
    if (animating) this.sun.shadow.needsUpdate = true;
    const o = this.orbit, cp = Math.cos(o.pitch), dist = 480;
    this.camera.position.set(this.target.x - Math.sin(o.yaw) * cp * dist, this.target.y - Math.sin(o.pitch) * dist, this.target.z - Math.cos(o.yaw) * cp * dist);
    this.camera.lookAt(this.target); this.camera.zoom = o.zoom; this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera); this.frames++;
  }
  state() { return { dna: this.cur?.stats.dna ?? null, stage: STAGES[Math.max(0, this.stage)], complete: this.stage === 4, frames: this.frames, agents: this.models.map(m => m.count), mounted: this.canvas.isConnected, contexts: this.renderer ? 1 : 0, gl: this.renderer ? { error: this.renderer.getContext().getError(), lost: this.renderer.getContext().isContextLost() } : null, camera: { ...this.orbit }, stats: this.cur?.stats ?? null }; }
}
