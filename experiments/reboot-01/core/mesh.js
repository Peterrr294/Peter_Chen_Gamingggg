// REBOOT-01 render buffers built off the main thread from committed footprints and roof metadata.
// Every vertex carries a relative delay (s) so the page can play the construction stages of one development action:
// roads extend -> block plate -> parcel lines -> footprints -> extrusion. The page adds the action's start time.
import { ShapeUtils, Vector2 } from 'three';
import { heightAt, wetAt, WATER_Y, shoreY } from './terrain.js';
import { groundY, drapeTriangle } from './surface.js';
import { C, walkOf, edgeCells, nodeSpokes } from './plan.js';
import { getCityDNA, CITY_REGISTRY } from './cityRegistry.js';
import { clamp, lerp, hash01, valueNoise, fbm, smoothstep } from './rng.js';

export const STAGE = Object.freeze({ road: 0, plate: 0.35, parcel: 0.55, footprint: 0.75, extrudeMs: 0.9 });
const ROAD_RGB = { 1: [0.42, 0.43, 0.45], 2: [0.48, 0.49, 0.51], 3: [0.53, 0.54, 0.55], 4: [0.73, 0.70, 0.64], 5: [0.53, 0.68, 0.77], 6: [0.55, 0.56, 0.57], 7: [0.50, 0.44, 0.37] };
const PLATE_RGB = { urban: [0.925, 0.906, 0.862], campo: [0.89, 0.85, 0.77], park: [0.74, 0.80, 0.64] };
const PARAPET = [0.58, 0.55, 0.50], COPING = [0.80, 0.78, 0.73];
const ROAD_LIFT = { 1: 0.32, 2: 0.3, 3: 0.28, 4: 0.26, 5: 0.12, 6: 0.27, 7: 0.34 };
export const BRIDGE_APRON_M = 2;
// Façade and roof material colors in the shader's RGB space.
const PALETTE = {
  'masonry-podium': [[0.75, 0.78, 0.81], [0.67, 0.70, 0.73]],
  'brick-and-stone': [[0.72, 0.58, 0.49], [0.55, 0.54, 0.52]],
  'plaster-and-stone': [[0.88, 0.75, 0.62], [0.65, 0.37, 0.27]],
  'brick-canal-houses': [[0.65, 0.47, 0.39], [0.39, 0.34, 0.36]],
  'limestone-balconies': [[0.87, 0.82, 0.71], [0.45, 0.49, 0.55]],
  'balconied-masonry': [[0.83, 0.69, 0.58], [0.63, 0.49, 0.41]],
  'glazed-tile-and-plaster': [[0.76, 0.79, 0.76], [0.69, 0.42, 0.29]],
  'whitewashed-masonry': [[0.91, 0.89, 0.83], [0.75, 0.72, 0.64]],
  'compact-mixed-use': [[0.74, 0.73, 0.67], [0.55, 0.59, 0.58]],
  'timber-lattice': [[0.61, 0.49, 0.38], [0.31, 0.33, 0.36]],
  'rendered-masonry': [[0.84, 0.71, 0.53], [0.72, 0.59, 0.42]],
  'shaded-concrete': [[0.75, 0.77, 0.70], [0.58, 0.62, 0.56]],
};
const VENICE = PALETTE['plaster-and-stone'];
// Per-city material sets for the other ten DNAs: wall and roof variants picked per building by a stable footprint hash,
// plus an optional accent roof (rate, rgb) and a tall-building material (steel / glass) above a height threshold (m).
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const CITY_MATERIALS = {
  chicago: { walls: ['#9a5a43', '#a8664c', '#c9bfa8', '#b9ab90', '#8c4f3d'], roofs: ['#5c5a57', '#6a6763'], tall: [42, hex('#7f8c99'), hex('#4c5560')] },
  tokyo: { walls: ['#d9d8d2', '#bfc1bf', '#e6e2d8', '#9ea3a6', '#c8c0b0'], roofs: ['#5a5f63', '#6d7175'], tall: [30, hex('#a9b4bd'), hex('#596168')] },
  singapore: { walls: ['#e6e8e2', '#dcdfd8', '#f0efe8', '#cfd6d1'], roofs: ['#2f8f4e', '#3a9a58', '#2a7f47'], tall: [40, hex('#d4dde0'), hex('#2f8f4e')] },
  paris: { walls: ['#e3d6bc', '#dacba9', '#e8dcc3'], roofs: ['#5f6b78', '#56616d'] },
  barcelona: { walls: ['#c8774e', '#d9a066', '#cf8a5c', '#e0b27a', '#b9694a'], roofs: ['#a4513a', '#b55e40'] },
  kyoto: { walls: ['#4a3426', '#5a3e2b', '#3f2d22', '#6b4a33'], roofs: ['#33383e', '#3a3f45', '#2c3136'] },
  santorini: { walls: ['#f4f6f8', '#eef1f3', '#f8f8f5'], roofs: ['#f1f3f5', '#e9ecee'], accent: [0.2, hex('#2d6ea3')] },
  fez: { walls: ['#c9955a', '#d4a66c', '#b8834d', '#ddb680', '#c28a52'], roofs: ['#b98d5c', '#a97d4f'] },
  amsterdam: { walls: ['#7a3b2e', '#8c4a36', '#5e3329', '#9a5b42', '#3f3a3a'], roofs: ['#2f2c2e', '#3b3536'] },
  lisbon: { walls: ['#f0d58c', '#e9b6a8', '#b9d3e0', '#f2efe6', '#e7c07a'], roofs: ['#b5573a', '#c2643f'] },
};
for (const m of Object.values(CITY_MATERIALS)) { m.walls = m.walls.map(hex); m.roofs = m.roofs.map(hex); }
function cityColors(part, materials) {
  const p = part.p; const roll = hash01(Math.round(p[0] * 10), Math.round(p[1] * 10), 97); const roll2 = hash01(Math.round(p[0] * 10), Math.round(p[1] * 10), 98);
  const h = part.h ?? part.y1 - part.y0; let wall = materials.walls[Math.floor(roll * materials.walls.length)];
  let roof = materials.roofs[Math.floor(roll2 * materials.roofs.length)];
  if (materials.accent && roll2 < materials.accent[0]) roof = materials.accent[1];
  if (materials.tall && h > materials.tall[0]) { wall = materials.tall[1]; roof = materials.tall[2]; }
  // keep the Venice share visible in transitions
  const venice = clamp(part.sV ?? 0);
  const mix = (c, v) => c.map((x, i) => lerp(x, v[i], venice));
  return [mix(wall, VENICE[0]), mix(roof, VENICE[1])];
}
function buildingColors(part) {
  if (part.parentDnas) {
    const inherited = id => {
      const materials = CITY_MATERIALS[id];
      return materials ? cityColors({ ...part, sV: 0 }, materials) : PALETTE[getCityDNA(id).morphology.facadeStyle];
    };
    return [inherited(part.facadeDna)[0], inherited(part.roofDna)[1]];
  }
  const materials = CITY_MATERIALS[part.dominantDna];
  if (materials) return cityColors(part, materials);
  const dna = PALETTE[getCityDNA(part.dominantDna)?.morphology.facadeStyle] ?? PALETTE['masonry-podium'];
  const style = PALETTE[part.facadeStyle] ?? dna;
  const venice = clamp(part.sV ?? 0);
  // On the Venice side of the transition, keep the non-Venice share visible too.
  const other = part.dominantDna === 'venice' ? PALETTE['masonry-podium'] : dna;
  const styleWeight = style === dna ? 0 : 0.35;
  const heightTone = 1 - 0.34 * clamp(((part.h ?? part.y1 - part.y0) - 14) / 96);
  const blend = i => {
    const a = other[i], b = VENICE[i], c = style[i];
    return [
      lerp(lerp(a[0], b[0], venice), c[0], styleWeight) * heightTone,
      lerp(lerp(a[1], b[1], venice), c[1], styleWeight) * heightTone,
      lerp(lerp(a[2], b[2], venice), c[2], styleWeight) * heightTone,
    ];
  };
  return [blend(0), blend(1)];
}
// Facade rhythm code per style, read by the building shader: 1 glazed mullion grid (tall / modern), 2 punched windows
// with a warm cornice and string courses (European masonry), 3 narrow tall canal-house windows, 4 timber posts and rails
// over plaster, 5 sparse small openings in whitewash or render. Tall parts read as mullion grids except timber.
const RHYTHM = {
  'masonry-podium': 1, 'compact-mixed-use': 1, 'shaded-concrete': 1, 'brick-and-stone': 2, 'limestone-balconies': 2, 'balconied-masonry': 2,
  'brick-canal-houses': 3, 'plaster-and-stone': 3, 'timber-lattice': 4, 'whitewashed-masonry': 5, 'glazed-tile-and-plaster': 5, 'rendered-masonry': 5,
};
function facadeRhythm(part) {
  if (part.role === 'crown') return 0; // plain mechanical penthouse cladding
  const style = part.facadeStyle ?? getCityDNA(part.dominantDna)?.morphology.facadeStyle;
  const code = RHYTHM[style] ?? 0;
  if (part.parentDnas) return code;
  return code !== 4 && (part.h ?? part.y1 - part.y0) > 36 ? 1 : code;
}
function toPoints(loop) {
  const points = [];
  for (let i = 0; i < loop.length; i += 2) points.push(new Vector2(loop[i], loop[i + 1]));
  return points;
}
const triangulate = (outer, holes) => { const c = toPoints(outer), hs = holes.map(toPoints); const tris = ShapeUtils.triangulateShape(c, hs); return { pts: c.concat(...hs), tris }; };
class Buf { constructor(stride) { this.a = []; this.stride = stride; } push(...v) { for (const x of v) this.a.push(x); } out() { return new Float32Array(this.a); } }

// Building vertex layout: [x, y, z, nx, ny, nz, r, g, b, y0, delay, uWall, wallLen, wallH]. The last three are wall-local
// facade coordinates (G1): u along this wall segment from its first corner, the segment length and the part's wall height.
// They are 0 on every non-wall vertex (roofs, bands, trees, civic pieces), which keeps the shader's world-space fallback.
export const BUILDING_STRIDE = 14;
class BuildingBuffer {
  constructor(parts, trees) {
    this.data = new Float32Array(BUILDING_STRIDE * (48 * parts + 300 * trees));
    this.length = 0;
  }
  push(x, y, z, nx, ny, nz, rgb, base, delay, u = 0, len = 0, wh = 0) {
    let a = this.data;
    const i = this.length;
    if (i === a.length) {
      this.data = new Float32Array(Math.max(BUILDING_STRIDE, a.length * 2));
      this.data.set(a);
      a = this.data;
    }
    a[i] = x;
    a[i + 1] = y;
    a[i + 2] = z;
    a[i + 3] = nx;
    a[i + 4] = ny;
    a[i + 5] = nz;
    a[i + 6] = rgb[0];
    a[i + 7] = rgb[1];
    a[i + 8] = rgb[2];
    a[i + 9] = this.growthBase ?? base;
    a[i + 10] = delay;
    a[i + 11] = u;
    a[i + 12] = len;
    a[i + 13] = wh;
    this.length += BUILDING_STRIDE;
  }
  out() {
    return this.length === this.data.length ? this.data : this.data.slice(0, this.length);
  }
}

// Foliage RGB, height of the lower crown point, and height of its widest ring.
const TREE_CROWNS = {
  'grid-parks': [[0.30, 0.51, 0.23], 0.25, 0.65],
  riverwalks: [[0.39, 0.54, 0.28], 0.28, 0.62],
  'quays-and-campi': [[0.44, 0.52, 0.26], 0.30, 0.64],
  'tree-lined-quays': [[0.36, 0.56, 0.24], 0.32, 0.65],
  'boulevard-trees': [[0.40, 0.59, 0.25], 0.34, 0.64],
  'planted-block-courts': [[0.19, 0.55, 0.31], 0.22, 0.62],
  'terraced-squares': [[0.49, 0.55, 0.26], 0.27, 0.66],
  'stone-terraces': [[0.32, 0.44, 0.22], 0.15, 0.38],
  'pocket-parks': [[0.29, 0.57, 0.32], 0.27, 0.63],
  'courtyard-gardens': [[0.43, 0.62, 0.29], 0.24, 0.58],
  'enclosed-courts': [[0.49, 0.52, 0.25], 0.30, 0.60],
  'green-corridors': [[0.13, 0.53, 0.32], 0.20, 0.57],
};
const MAPLE_CROWN = [[0.66, 0.37, 0.21], 0.35, 0.71];
// ---------- M1: one botanical silhouette per landscape style ----------
// Every vertex of a tree stays inside its canopy radius r around (x, z): the planter already keeps that disc clear of
// footprints, plates and carriageways, so a species changes the shape but never the clearance. Species by DNA:
//   oak       faceted rounded crown                         Manhattan, Chicago, Tokyo (grid-parks, riverwalks, pocket-parks)
//   plane     clipped ellipsoid crown, always in a pit      Paris, Barcelona (boulevard-trees, planted-block-courts)
//   cypress   narrow dark twisted flame spire               Lisbon, Venice campi (terraced-squares, quays-and-campi)
//   palm      segmented leaning trunk, star of 7 fronds     Santorini, Fez (stone-terraces, enclosed-courts)
//   willow    dome over two drooping jagged skirts          Amsterdam (tree-lined-quays)
//   umbrella  flat-topped spreading rain-tree on boughs     Singapore (green-corridors)
//   bamboo / pine / maple  Kyoto (courtyard-gardens): a 5-cane bamboo clump, or a 3-tier cloud-pruned pine / autumn maple
export const SPECIES_OF_STYLE = Object.freeze({
  'grid-parks': 'oak', riverwalks: 'oak', 'pocket-parks': 'oak', 'boulevard-trees': 'plane', 'planted-block-courts': 'plane',
  'terraced-squares': 'cypress', 'quays-and-campi': 'cypress', 'stone-terraces': 'palm', 'enclosed-courts': 'palm',
  'tree-lined-quays': 'willow', 'green-corridors': 'umbrella', 'courtyard-gardens': 'kyoto',
});
export function treeSpecies(tree) {
  const s = SPECIES_OF_STYLE[tree.style] ?? 'oak'; if (s !== 'kyoto') return s;
  const k = Math.floor(tree.x * 13 + tree.z * 17) & 3; return k === 0 ? 'maple' : k === 1 ? 'pine' : 'bamboo';
}
const SPECIES_RGB = { cypress: [0.20, 0.31, 0.17], palm: [0.38, 0.55, 0.22], willow: [0.55, 0.66, 0.31], umbrella: [0.09, 0.47, 0.27], bamboo: [0.44, 0.63, 0.27], pine: [0.22, 0.42, 0.24] };
const PALM_BARK = [0.55, 0.45, 0.32], BAMBOO_CANE = [0.56, 0.62, 0.30];
const PIT = [0.62, 0.60, 0.56]; const PIT_Y = 0.22;
const BARK = [0.38, 0.29, 0.20];
// crown lathe profiles: [sides, [[height fraction, radius fraction], ...]]; a 0 radius closes the surface with a fan
const LATHE = {
  oak: [7, [[0.3, 0], [0.37, 0.62], [0.5, 0.95], [0.65, 1], [0.81, 0.84], [0.93, 0.5], [1, 0]]],
  plane: [8, [[0.46, 0], [0.49, 0.8], [0.6, 1], [0.74, 1], [0.86, 0.86], [0.95, 0.52], [0.98, 0]]],
  cypress: [6, [[0.05, 0], [0.13, 0.34], [0.34, 0.42], [0.6, 0.36], [0.86, 0.18], [1.2, 0]]],
  willow: [8, [[0.44, 0], [0.52, 0.7], [0.7, 0.86], [0.88, 0.66], [1, 0]]],
  umbrella: [9, [[0.55, 0], [0.59, 0.62], [0.66, 0.96], [0.73, 1], [0.78, 0.8], [0.8, 0]]],
};
const TRUNK_TOP = { oak: 0.42, plane: 0.52, cypress: 0.12, willow: 0.48, umbrella: 0.5, pine: 0.4, maple: 0.46 };
const TIERS = [[0.3, 0.36, 0.48, 0.95], [0.5, 0.56, 0.7, 0.74], [0.7, 0.76, 0.96, 0.48]]; // cloud-pruned pine: [bottom, ring, top, radius]
const MAPLE_TIERS = [[0.36, 0.5, 0.62, 1], [0.6, 0.8, 1, 0.62]]; // Japanese maple: a wide low cloud under a smaller rounded cap
const TREE_RING_N = 6;
// O1 urban dressings (colour only varies by city / position, so treeVertexCount stays a function of species + pit)
const SAKURA = [[0.93, 0.73, 0.78], [0.97, 0.85, 0.88]], MOMIJI = [[0.70, 0.19, 0.14], [0.86, 0.53, 0.19]]; // Kyoto maple: sakura or crimson-amber tiers
const PIT_STONE = [0.71, 0.69, 0.64], PIT_IRON = [0.17, 0.18, 0.19]; // formal square pit: stone frame, cast-iron grille and tree guard
const PLANTER = { 'enclosed-courts': [[0.71, 0.39, 0.25], [0.80, 0.50, 0.34]], 'stone-terraces': [[0.94, 0.94, 0.91], [0.18, 0.43, 0.64]] }; // Fez terracotta, Santorini whitewash + blue rim
const SOIL = [0.35, 0.27, 0.20], MULCH = [0.33, 0.25, 0.18], BED_KERB = [0.70, 0.69, 0.65];
const FLOWERS = [[0.80, 0.22, 0.50], [0.93, 0.47, 0.18], [0.95, 0.80, 0.27]]; // Singapore bed: bougainvillea, ixora, allamanda

function addTree(B, T, tree, delay) {
  const { x, z, r, h, style } = tree; const sp = treeSpecies(tree);
  const y0 = groundY(T, x, z); // ZFIGHT-01: the drawn ground, so the pit never sinks under the draped plate
  const [styleRgb] = sp === 'maple' ? MAPLE_CROWN : TREE_CROWNS[style] ?? TREE_CROWNS['grid-parks'];
  const foliage = SPECIES_RGB[sp] ?? styleRgb; const shaded = foliage.map(c => c * 0.8);
  // normals point away from `ref` (outward for solids, upward for blades); the material is double sided
  const triangle = (a, b, c, rgb, ref) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const mx = (a[0] + b[0] + c[0]) / 3 - ref[0], my = (a[1] + b[1] + c[1]) / 3 - ref[1], mz = (a[2] + b[2] + c[2]) / 3 - ref[2];
    const s = nx * mx + ny * my + nz * mz < 0 ? -1 / len : 1 / len;
    for (const p of [a, b, c]) B.push(p[0], p[1], p[2], nx * s, ny * s, nz * s, rgb, y0, delay);
  };
  const ring = (cx, cz, radius, y, n, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius]; });
  // surface of revolution through [y, radius] rings (absolute metres); facet rotates every other ring by half a step
  const lathe = (cx, cz, n, prof, lit, dark, facet = true, twist = 0) => {
    const rings = prof.map(([y, rad], k) => (rad > 0 ? ring(cx, cz, rad, y, n, (facet && k & 1 ? Math.PI / n : 0) + twist * k) : [[cx, y, cz]]));
    for (let k = 0; k + 1 < rings.length; k++) {
      const A = rings[k], Q = rings[k + 1]; const ref = [cx, (prof[k][0] + prof[k + 1][0]) / 2, cz]; const rgb = 2 * k + 2 < rings.length ? dark : lit;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n;
        if (A.length === 1) triangle(A[0], Q[j], Q[i], rgb, ref);
        else if (Q.length === 1) triangle(A[i], A[j], Q[0], rgb, ref);
        else { triangle(A[i], A[j], Q[j], rgb, ref); triangle(A[i], Q[j], Q[i], rgb, ref); } }
    }
  };
  const trunk = (top, r0 = 0.13, r1 = 0.085) => lathe(x, z, 6, [[y0, r * r0], [y0 + h * top, r * r1]], BARK, BARK, false);
  const crown = key => { const [n, prof] = LATHE[key]; lathe(x, z, n, prof.map(([f, k]) => [y0 + h * f, r * k]), foliage, shaded, true, key === 'cypress' ? 0.35 : 0); };
  const rot = ((Math.floor(x * 7.31 + z * 3.17) % 360) + 360) % 360 * Math.PI / 180; // per-tree yaw (position only)
  // Low-poly multi-lobe foliage cluster (staying strictly inside tree.r around (x, z))
  const lobe = (dx, cy, dz, rx, ry, rz, sides, litRgb, darkRgb, twist = 0) => {
    const cx = x + dx, cz = z + dz;
    lathe(cx, cz, sides, [
      [cy - ry, 0],
      [cy - ry * 0.42, rx * 0.88],
      [cy + ry * 0.18, rx],
      [cy + ry * 0.68, rx * 0.66],
      [cy + ry, 0],
    ], litRgb, darkRgb, true, twist);
    void rz;
  };
  const branch = (yBase, len, lean, az, r0, r1) => {
    const bx = x + Math.cos(az) * Math.sin(lean) * len, bz = z + Math.sin(az) * Math.sin(lean) * len;
    const by = yBase + Math.cos(lean) * len;
    const A = ring(x, z, r0, yBase, 5, az), Q = ring(bx, bz, r1, by, 5, az);
    const ref = [(x + bx) / 2, (yBase + by) / 2, (z + bz) / 2];
    for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; triangle(A[i], A[j], Q[j], BARK, ref); triangle(A[i], Q[j], Q[i], BARK, ref); }
  };
  const hi = foliage.map(c => Math.min(1, c * 1.13));
  // flat annulus (upward normals) and vertical band (outward normals) on n-gons rotated by `ro`
  const disc = (n, ro, y, rIn, rOut, rgb) => { const A = ring(x, z, rIn, y, n, ro), Q = ring(x, z, rOut, y, n, ro); const ref = [x, y - 1, z];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; triangle(Q[i], A[i], A[j], rgb, ref); triangle(Q[i], A[j], Q[j], rgb, ref); } };
  const band = (n, ro, rad, ya, yb, rgb) => { const A = ring(x, z, rad, ya, n, ro), Q = ring(x, z, rad, yb, n, ro); const ref = [x, (ya + yb) / 2, z];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; triangle(A[i], A[j], Q[j], rgb, ref); triangle(A[i], Q[j], Q[i], rgb, ref); } };
  switch (sp) {
    case 'oak': { // Low-poly multi-lobe oak with forked limbs (Images 1 & 3)
      trunk(0.42, 0.14, 0.09);
      branch(y0 + h * 0.34, h * 0.24, 0.58, rot, r * 0.08, r * 0.05);
      branch(y0 + h * 0.32, h * 0.22, 0.55, rot + 2.5, r * 0.075, r * 0.045);
      lobe(0, y0 + h * 0.64, 0, r * 0.68, h * 0.32, r * 0.68, 6, foliage, shaded, rot);
      lobe(Math.cos(rot) * r * 0.34, y0 + h * 0.56, Math.sin(rot) * r * 0.34, r * 0.52, h * 0.24, r * 0.52, 6, hi, foliage, rot + 0.5);
      lobe(Math.cos(rot + 2.5) * r * 0.32, y0 + h * 0.60, Math.sin(rot + 2.5) * r * 0.32, r * 0.48, h * 0.22, r * 0.48, 6, shaded, shaded, rot + 1.1);
      lobe(-Math.cos(rot) * r * 0.16, y0 + h * 0.80, -Math.sin(rot) * r * 0.16, r * 0.44, h * 0.20, r * 0.44, 6, hi, foliage, rot);
      break;
    }
    case 'plane': { // Sculpted low-poly boulevard tree with layered crown blocks (Images 1 & 2)
      trunk(0.50, 0.13, 0.085);
      lobe(0, y0 + h * 0.70, 0, r * 0.78, h * 0.26, r * 0.78, 7, foliage, shaded, rot);
      lobe(Math.cos(rot) * r * 0.22, y0 + h * 0.74, Math.sin(rot) * r * 0.22, r * 0.66, h * 0.22, r * 0.66, 6, hi, foliage, rot + 0.4);
      lobe(-Math.cos(rot) * r * 0.20, y0 + h * 0.66, -Math.sin(rot) * r * 0.20, r * 0.60, h * 0.20, r * 0.60, 6, foliage, shaded, rot + 0.9);
      break;
    }
    case 'willow': trunk(TRUNK_TOP.willow); crown('willow'); break;
    case 'umbrella': { // Flat-topped spreading rain-tree pads (Image 2 bottom-left)
      trunk(0.50, 0.14, 0.09);
      lobe(0, y0 + h * 0.68, 0, r * 0.84, h * 0.12, r * 0.84, 7, foliage, shaded, rot);
      lobe(Math.cos(rot) * r * 0.30, y0 + h * 0.63, Math.sin(rot) * r * 0.30, r * 0.56, h * 0.10, r * 0.56, 6, hi, foliage, rot + 0.6);
      lobe(Math.cos(rot + 2.2) * r * 0.28, y0 + h * 0.65, Math.sin(rot + 2.2) * r * 0.28, r * 0.52, h * 0.10, r * 0.52, 6, foliage, shaded, rot + 1.2);
      break;
    }
    case 'cypress': trunk(TRUNK_TOP.cypress, 0.07, 0.05); crown('cypress'); break;
    case 'pine': { // Crisp 4-tier faceted low-poly pine (Images 3 & 4)
      trunk(0.36, 0.12, 0.075);
      const pTiers = [[0.24, 0.30, 0.48, 0.96], [0.42, 0.48, 0.66, 0.78], [0.58, 0.64, 0.82, 0.58], [0.74, 0.80, 1.0, 0.36]];
      pTiers.forEach(([lo, mid, pTop, k], t) => {
        const lit = foliage.map(c => Math.min(1, c * (0.88 + 0.07 * t)));
        lathe(x, z, 7, [[y0 + h * lo, 0], [y0 + h * mid, r * k], [y0 + h * pTop, 0]], lit, lit.map(c => c * 0.76), true, rot + t * 0.35);
      });
      break;
    }
    case 'maple': { // Multi-lobe Kyoto sakura / autumn momiji (Image 2 blossom trees)
      trunk(0.44, 0.12, 0.08);
      const maple = (Math.floor(x * 5.3 + z * 2.9) & 1) ? SAKURA : MOMIJI;
      lobe(0, y0 + h * 0.56, 0, r * 0.72, h * 0.22, r * 0.72, 6, maple[0], maple[0].map(c => c * 0.82), rot);
      lobe(Math.cos(rot) * r * 0.26, y0 + h * 0.74, Math.sin(rot) * r * 0.26, r * 0.56, h * 0.22, r * 0.56, 6, maple[1], maple[0], rot + 0.5);
      lobe(-Math.cos(rot) * r * 0.22, y0 + h * 0.66, -Math.sin(rot) * r * 0.22, r * 0.46, h * 0.18, r * 0.46, 6, maple[1], maple[1].map(c => c * 0.84), rot + 1.0);
      break;
    }
    case 'palm': { // three tapering trunk segments along a gentle lean, a dark crown knob, seven arched fronds
      const lean = 0.22 * r, lx = Math.cos(rot) * lean, lz = Math.sin(rot) * lean, top = 0.88;
      const at = f => [x + lx * f * f, z + lz * f * f];
      for (let s = 0; s < 3; s++) { const f0 = s / 3, f1 = (s + 1) / 3; const [ax, az] = at(f0), [bx, bz] = at(f1);
        const A = ring(ax, az, r * (0.085 - 0.012 * s), y0 + h * top * f0, 5), Q = ring(bx, bz, r * (0.06 - 0.008 * s), y0 + h * top * f1, 5);
        const ref = [(ax + bx) / 2, y0 + h * top * (f0 + f1) / 2, (az + bz) / 2];
        for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; triangle(A[i], A[j], Q[j], PALM_BARK, ref); triangle(A[i], Q[j], Q[i], PALM_BARK, ref); } }
      const [cx, cz] = at(1); const cy = y0 + h * top; lathe(cx, cz, 5, [[cy - 0.04 * h, 0], [cy, r * 0.11], [cy + 0.06 * h, 0]], shaded, shaded, false);
      const R = Math.max(0.2, r - lean - 0.05); const N = 7; // frond reach: the tip stays inside r despite the lean
      for (let k = 0; k < N; k++) { const a = rot + (k / N) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx; const w = 0.17 * R;
        const B0 = [cx, cy + 0.02 * h, cz], M = [cx + dx * R * 0.5, cy + 0.09 * h, cz + dz * R * 0.5], Tp = [cx + dx * R, cy - 0.2 * h, cz + dz * R];
        const Ml = [M[0] + px * w, M[1] - 0.04 * h, M[2] + pz * w], Mr = [M[0] - px * w, M[1] - 0.04 * h, M[2] - pz * w]; const below = [M[0], M[1] - 5, M[2]];
        triangle(B0, Ml, M, foliage, below); triangle(B0, M, Mr, shaded, below); triangle(Ml, Tp, M, foliage, below); triangle(M, Tp, Mr, shaded, below); }
      break; }
    case 'bamboo': // five slender canes of different heights, each with a leaf tuft, all inside 0.8 r
      for (let k = 0; k < 5; k++) { const a = rot + k * 2.4, d = r * (0.12 + 0.07 * k), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d; const top = y0 + h * (0.78 + 0.08 * ((k * 3) % 5));
        lathe(cx, cz, 3, [[y0, Math.max(0.04, r * 0.04)], [top, Math.max(0.03, r * 0.03)]], BAMBOO_CANE, BAMBOO_CANE, false);
        lathe(cx, cz, 4, [[top - 0.28 * h, 0], [top - 0.1 * h, r * 0.27], [top + 0.06 * h, 0]], foliage, shaded, false); }
      break;
  }
  if (sp === 'willow') { // two drooping skirts with jagged hems (open bands; the double-sided material lights both faces)
    for (const [yt, rt, rb, hb] of [[0.8, 0.84, 0.98, 0.2], [0.66, 0.6, 0.72, 0.3], [0.9, 0.5, 0.62, 0.42]]) { const n = 10; const ref = [x, y0 + h * 0.5, z];
      const top = ring(x, z, r * rt, y0 + h * yt, n), bot = ring(x, z, r * rb, 0, n, Math.PI / n).map((p, i) => [p[0], y0 + h * (hb + (i & 1 ? 0.12 : 0)), p[2]]);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; triangle(top[i], top[j], bot[i], foliage, ref); triangle(top[j], bot[j], bot[i], shaded, ref); } }
    for (let k = 0; k < 14; k++) { // O1 drooping tips: 14 pendant strands hanging past the outer hem, of three lengths
      const a = rot + (k + 0.5) * Math.PI / 7, ca = Math.cos(a), sa = Math.sin(a), w = r * 0.05, yt = y0 + h * 0.4, yb = y0 + h * (0.05 + 0.05 * (k % 3));
      const p0 = [x + ca * r * 0.9 - sa * w, yt, z + sa * r * 0.9 + ca * w], p1 = [x + ca * r * 0.9 + sa * w, yt, z + sa * r * 0.9 - ca * w], tip = [x + ca * r * 0.96, yb, z + sa * r * 0.96];
      triangle(p0, p1, tip, k & 1 ? shaded : foliage, [x, yt, z]); }
  }
  if (sp === 'umbrella') { // three boughs from the trunk top out to the canopy underside
    for (let k = 0; k < 3; k++) { const a = rot + k * 2.09, q = a + Math.PI / 2; const p = [x + Math.cos(a) * r * 0.45, y0 + h * 0.6, z + Math.sin(a) * r * 0.45];
      const b0 = [x + Math.cos(q) * r * 0.06, y0 + h * 0.46, z + Math.sin(q) * r * 0.06], b1 = [x - Math.cos(q) * r * 0.06, y0 + h * 0.46, z - Math.sin(q) * r * 0.06];
      triangle(b0, p, b1, BARK, [x, y0 + h * 0.4, z]); triangle(b1, p, b0, BARK, [x, y0 + h * 0.7, z]); }
  }
  if (sp === 'umbrella') { // O1 Singapore: a kerbed mulch bed of flowering shrub mounds under the rain-tree
    band(12, 0, r * 0.86, y0 - 0.05, y0 + 0.14, BED_KERB); disc(12, 0, y0 + 0.08, r * 0.14, r * 0.86, MULCH);
    for (let k = 0; k < 7; k++) { const a = rot + k * Math.PI * 2 / 7, cx = x + Math.cos(a) * r * 0.58, cz = z + Math.sin(a) * r * 0.58;
      lathe(cx, cz, 5, [[y0 + 0.06, 0], [y0 + 0.34, r * 0.16], [y0 + 0.66, 0]], FLOWERS[k % 3], [0.16, 0.42, 0.22], false); }
  }
  if (sp === 'palm') { // O1 Fez / Santorini: a round raised planter, terracotta (Fez) or whitewash with a blue rim (Santorini)
    const [wall, rim] = PLANTER[style] ?? PLANTER['enclosed-courts']; const R = Math.min(r * 0.62, 1.3), n = 12;
    band(n, 0, R, y0 - 0.05, y0 + 0.55, wall); disc(n, 0, y0 + 0.55, R * 0.84, R, rim); band(n, 0, R * 0.84, y0 + 0.42, y0 + 0.55, wall.map(c => c * 0.8)); disc(n, 0, y0 + 0.42, r * 0.11, R * 0.84, SOIL);
  }
  if (sp === 'plane') { // O1 Paris / Barcelona: square stone-framed pit with a cast-iron grille and an iron tree guard
    const rp = Math.min(r * 0.9, 1.2), q = Math.PI / 4, top = y0 + PIT_Y + 0.04, grille = y0 + PIT_Y - 0.03;
    band(4, q, rp, y0 - 0.05, top, PIT_STONE.map(c => c * 0.8)); disc(4, q, top, rp * 0.74, rp, PIT_STONE); band(4, q, rp * 0.74, grille, top, PIT_STONE.map(c => c * 0.7));
    disc(8, 0, grille, r * 0.2, rp * 0.7, PIT_IRON); band(6, 0, r * 0.24, y0 + PIT_Y, y0 + 1.2, PIT_IRON); band(6, 0, r * 0.25, y0 + 1.1, y0 + 1.2, PIT_IRON);
  } else if (tree.pit && sp !== 'palm' && sp !== 'umbrella') { // stone tree pit (the planter / bed replaces it for palms and rain-trees)
    const n = TREE_RING_N, rp = Math.min(r * 0.9, 1.1); const inner = ring(x, z, r * 0.2, y0 + PIT_Y, n), outer = ring(x, z, rp, y0 + PIT_Y, n), kerb = ring(x, z, rp, y0 - 0.05, n);
    const kerbRgb = PIT.map(c => c * 0.8);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n;
      triangle(outer[i], inner[i], inner[j], PIT, [x, y0 - 1, z]); triangle(outer[i], inner[j], outer[j], PIT, [x, y0 - 1, z]);
      triangle(kerb[i], outer[i], outer[j], kerbRgb, [x, y0, z]); triangle(kerb[i], outer[j], kerb[j], kerbRgb, [x, y0, z]); }
  }
}
// vertices per tree: depends only on the species and the pit, so each kind is counted once with a counting buffer
const COUNT_T = { n: 2, step: 1e6, wet: [10, 10, 10, 10], height: [0, 0, 0, 0] }; const TREE_VERTS = new Map();
export const treeVertexCount = tree => {
  const sp = treeSpecies(tree), pit = tree.pit || sp === 'plane' ? 1 : 0; const key = sp + pit; let n = TREE_VERTS.get(key);
  if (n == null) { const counter = { n: 0, push() { this.n++; } }; addTree(counter, COUNT_T, { x: tree.x, z: tree.z, r: 2, h: 8, style: tree.style, pit }, 0); n = counter.n; TREE_VERTS.set(key, n); }
  return n;
};

const EPS = 1e-7;
const valueAt = (plane, p) => plane[0] * p.x + plane[1] * p.y + plane[2];
const between = (a, b, t) => new Vector2(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

// Clip a convex polygon to the side of a roof crease where the plane is nonnegative.
function clipFace(points, plane) {
  let inside = 0;
  for (const p of points) if (valueAt(plane, p) >= -EPS) inside++;
  if (inside === points.length) return points;
  const clipped = [];
  if (inside === 0) return clipped;
  let a = points.at(-1), da = valueAt(plane, a);
  for (const b of points) {
    const db = valueAt(plane, b);
    if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) clipped.push(between(a, b, da / (da - db)));
    if (db >= -EPS) clipped.push(b);
    a = b;
    da = db;
  }
  return clipped;
}

// Offset adjacent edge lines by the same distance, keeping the original corners' joins.
const EAVE_DROP = 0.22; // m: eaved soffit below the roof's eave line (WEB-07)
function eaveOutline(points, overhang) {
  const winding = ShapeUtils.isClockWise(points) ? 1 : -1;
  const normals = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x, dz = b.y - a.y;
    const scale = winding / (Math.hypot(dx, dz) || 1);
    return [-dz * scale, dx * scale];
  });
  return points.map((p, i) => {
    const [ax, az] = normals[(i + points.length - 1) % points.length];
    const [bx, bz] = normals[i];
    const scale = overhang / Math.max(0.5, 1 + ax * bx + az * bz);
    return new Vector2(p.x + (ax + bx) * scale, p.y + (az + bz) * scale);
  });
}

function roofFacets(outline, type, color) {
  // Align the ridge with the longest footprint edge so it follows the warped street grid.
  let ux = 1, uz = 0, longest = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const dx = b.x - a.x, dz = b.y - a.y, length = dx * dx + dz * dz;
    if (length > longest) { longest = length; ux = dx; uz = dz; }
  }
  const length = Math.sqrt(longest) || 1;
  ux /= length;
  uz /= length;
  const vx = -uz, vz = ux;
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const p of outline) {
    const u = ux * p.x + uz * p.y, v = vx * p.x + vz * p.y;
    uMin = Math.min(uMin, u); uMax = Math.max(uMax, u);
    vMin = Math.min(vMin, v); vMax = Math.max(vMax, v);
  }
  const width = vMax - vMin;
  if (width < EPS || uMax - uMin < EPS) return [];

  if (type === 'mansard') {
    const height = 2.2;
    const inset = Math.min(2.2, 0.24 * Math.min(width, uMax - uMin));
    const breakInset = inset * 0.56;
    const lower = 1.75 / breakInset;
    const upper = (height - 1.75) / (inset - breakInset);
    const sides = [[ux, uz, -uMin], [-ux, -uz, uMax], [vx, vz, -vMin], [-vx, -vz, vMax]];
    const facets = [];
    sides.forEach(([x, z, k], i) => {
      // Each side owns the area nearest its eave, split into steep and shallow bands.
      const hips = sides.filter((_, j) => i !== j).map(([a, b, c]) => [a - x, b - z, c - k]);
      facets.push({
        plane: [x * lower, z * lower, k * lower],
        cuts: [...hips, [-x, -z, breakInset - k]], color,
      }, {
        plane: [x * upper, z * upper, height + (k - inset) * upper],
        cuts: [...hips, [x, z, k - breakInset], [-x, -z, inset - k]], color,
      });
    });
    facets.push({
      plane: [0, 0, height],
      cuts: sides.map(([x, z, k]) => [x, z, k - inset]),
      color: color.map(c => Math.min(1, c * 1.13)),
    });
    return facets;
  }

  const middle = (vMin + vMax) / 2;
  const profile = type === 'eaved'
    ? [[vMin, 0], [vMin + 0.18 * width, 0.32], [middle - 0.018 * width, 2.35],
       [middle, 2.48], [middle + 0.018 * width, 2.35], [vMax - 0.18 * width, 0.32], [vMax, 0]]
    : [[vMin, 0], [middle, 2 + clamp((width - 6) / 10)], [vMax, 0]];
  return profile.slice(1).map(([end, to], i) => {
    const [start, from] = profile[i];
    const slope = (to - from) / (end - start);
    const cuts = [];
    if (i > 0) cuts.push([vx, vz, -start]);
    if (i < profile.length - 2) cuts.push([-vx, -vz, end]);
    return {
      plane: [vx * slope, vz * slope, from - start * slope], cuts,
      color: type === 'eaved' && (i === 2 || i === 3) ? color.map(c => c * 0.72) : color,
    };
  });
}

function addMansardQuad(B, outline, clockwise, color, y0, y1, delay) {
  // Scale toward the center so all four sides follow the original facades on a warped lot.
  const center = new Vector2();
  for (const p of outline) center.addScaledVector(p, 0.25);
  let wallDistance = Infinity;
  for (let i = 0; i < 4; i++) {
    const a = outline[i], b = outline[(i + 1) % 4];
    wallDistance = Math.min(wallDistance, Math.abs(turn(a, b, center)) / a.distanceTo(b));
  }
  if (wallDistance < EPS || !Number.isFinite(wallDistance)) return false;
  const setback = Math.min(0.48, 2.2 / wallDistance);
  const shoulder = outline.map(p => between(p, center, setback * 0.56));
  const deck = outline.map(p => between(p, center, setback));
  const band = (outer, inner, from, to) => {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = outer[i], b = outer[j], c = inner[i];
      const dx = b.x - a.x, dz = b.y - a.y, rise = to - from;
      const sign = clockwise ? 1 : -1;
      const nx = -dz * rise * sign, ny = Math.abs(turn(a, b, c)), nz = dx * rise * sign;
      const length = Math.hypot(nx, ny, nz);
      const vertex = (p, y) => B.push(p.x, y, p.y, nx / length, ny / length, nz / length, color, y0, delay);
      if (clockwise) {
        vertex(a, from); vertex(b, from); vertex(c, to);
        vertex(b, from); vertex(inner[j], to); vertex(c, to);
      } else {
        vertex(a, from); vertex(c, to); vertex(b, from);
        vertex(b, from); vertex(c, to); vertex(inner[j], to);
      }
    }
  };
  band(outline, shoulder, y1, y1 + 1.75);
  band(shoulder, deck, y1 + 1.75, y1 + 2.2);
  const deckColor = color.map(c => Math.min(1, c * 1.13));
  const top = p => B.push(p.x, y1 + 2.2, p.y, 0, 1, 0, deckColor, y0, delay);
  for (const i of clockwise ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) top(deck[i]);
  return true;
}

function addRoof(B, part, wall, color, delay) {
  const { p, holes, y0, y1, roofType } = part;
  const flat = roofType !== 'gabled' && roofType !== 'mansard' && roofType !== 'eaved';
  if (flat) {
    const { pts, tris } = triangulate(p, holes);
    for (const tri of tris) for (const k of tri) {
      const v = pts[k];
      B.push(v.x, y1, v.y, 0, 1, 0, color, y0, delay);
    }
    return;
  }

  const points = toPoints(p);
  const courts = holes.map(toPoints);
  const isEaved = roofType === 'eaved';
  const outline = isEaved ? eaveOutline(points, 0.7) : points;
  const clockwise = ShapeUtils.isClockWise(outline);
  const convex = outline.every((v, i) =>
    turn(v, outline[(i + 1) % outline.length], outline[(i + 2) % outline.length]) * (clockwise ? -1 : 1) >= -EPS);
  if (roofType === 'mansard' && convex && outline.length === 4 && !courts.length
    && addMansardQuad(B, outline, clockwise, color, y0, y1, delay)) return;
  const facets = roofFacets(outline, roofType, color);
  let faces = [outline];
  if (!convex || holes.length) {
    const triangles = ShapeUtils.triangulateShape(outline, courts);
    const vertices = outline.concat(...courts);
    faces = triangles.map(tri => tri.map(k => vertices[k]));
  }
  for (const { plane, cuts, color: material } of facets) {
    const [dx, dz] = plane;
    const l = Math.sqrt(1 + dx * dx + dz * dz);
    const vertex = p => B.push(p.x, y1 + valueAt(plane, p), p.y, -dx / l, 1 / l, -dz / l, material, y0, delay);
    for (const face of faces) {
      let clipped = face;
      for (const cut of cuts) {
        clipped = clipFace(clipped, cut);
        if (clipped.length < 3) break;
      }
      for (let i = 1; i < clipped.length - 1; i++) {
        const a = clipped[0], b = clipped[i], c = clipped[i + 1];
        const cross = turn(a, b, c);
        if (Math.abs(cross) <= EPS) continue;
        vertex(a); vertex(cross < 0 ? b : c); vertex(cross < 0 ? c : b);
      }
    }
  }

  // Close gable ends and irregular perimeter edges at each crease. Overhanging
  // roofs instead land on a soffit at wall height, with a tile-colored fascia.
  const loops = [outline, ...courts];
  for (const loop of loops) for (let i = 0; i < loop.length; i++) {
    const j = (i + 1) % loop.length;
    const a = loop[i], b = loop[j];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (a.y - b.y) / l, nz = (b.x - a.x) / l;
    const outerEave = isEaved && loop === outline;
    const rim = (p, y) => B.push(p.x, y, p.y, nx, 0, nz, outerEave ? color : wall, y0, delay);
    for (const { plane, cuts } of facets) {
      let lo = 0, hi = 1;
      for (const cut of cuts) {
        const da = valueAt(cut, a), db = valueAt(cut, b);
        if (da < -EPS && db < -EPS) { hi = -1; break; }
        // Where a crease coincides with the boundary, only the interior facet owns it.
        if (Math.abs(da) <= EPS && Math.abs(db) <= EPS && cut[0] * nx + cut[1] * nz > EPS) { hi = -1; break; }
        if (da < -EPS) lo = Math.max(lo, da / (da - db));
        if (db < -EPS) hi = Math.min(hi, da / (da - db));
      }
      if (hi - lo <= EPS) continue;
      const from = lo === 0 ? a : between(a, b, lo);
      const to = hi === 1 ? b : between(a, b, hi);
      const hA = valueAt(plane, from), hB = valueAt(plane, to);
      if (hB > EPS) { rim(from, y1); rim(to, y1); rim(to, y1 + hB); }
      if (hA > EPS) { rim(from, y1); rim(to, y1 + hB); rim(from, y1 + hA); }
    }
    if (outerEave) {
      // WEB-07: the soffit hangs EAVE_DROP below the facets' eave line (it met them at y1 and depth-fought at World range);
      // a tile-coloured fascia board closes the drop along the eave edge.
      const ys = y1 - EAVE_DROP;
      const soffit = p => B.push(p.x, ys, p.y, 0, -1, 0, color, y0, delay);
      soffit(a); soffit(points[i]); soffit(points[j]);
      soffit(a); soffit(points[j]); soffit(b);
      rim(a, ys); rim(b, ys); rim(b, y1); rim(a, ys); rim(b, y1); rim(a, y1);
    }
  }
}

// L1 (display-only) rooftop details: on ~35% of flat roofs more than 18 m above the street in tower cities (roof and facade DNA both), one water tower (timber tank on steel legs
// under a conical cap) or one mechanical penthouse, placed at the first candidate point whose clear circle fits inside the
// roof outline and its courts. Parts capped by a setback crown are skipped. Deterministic from the roof centroid.
export const ROOFTOP = Object.freeze({ dna: new Set(['manhattan', 'chicago', 'tokyo', 'singapore']), minWallM: 18, share: 0.35, marginM: 0.8 });
const TANK = { wood: hex('#7b5b41'), hoop: hex('#3e3a36'), cap: hex('#4a4744'), leg: hex('#3b3d40') };
const TANK_SHARE = { manhattan: 0.7, chicago: 0.55, tokyo: 0.15, singapore: 0.1 };
function rooftopSpot(part, need) {
  const p = part.p, n = p.length / 2; let cx = 0, cz = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; } cx /= n; cz /= n;
  const fits = (x, z) => within(part, x, z) && !nearBoundary(part, x, z, need);
  if (fits(cx, cz)) return [cx, cz];
  for (const t of [0.3, 0.55]) for (let i = 0; i < p.length; i += 2) { const x = lerp(cx, p[i], t), z = lerp(cz, p[i + 1], t); if (fits(x, z)) return [x, z]; }
  return null;
}
export const rooftopTally = { eligible: 0, tank: 0, penthouse: 0 }; // running diagnostics for probes (not hashed, not transferred)
function addRooftop(B, part, rgb, roof, capped, delay) {
  const dna = part.roofDna ?? part.dominantDna;
  if (capped || part.roofType !== 'flat' || !ROOFTOP.dna.has(dna) || !ROOFTOP.dna.has(part.facadeDna ?? dna) || part.y1 - (part.ground ?? part.y0) <= ROOFTOP.minWallM) return null; // height above street, so setback crowns qualify
  rooftopTally.eligible++;
  const p = part.p; const h = hash01(Math.round(p[0] * 8), Math.round(p[1] * 8), Math.round(part.y1 * 8), 71);
  if (h >= ROOFTOP.share) return null;
  const tank = hash01(Math.round(p[0] * 8), Math.round(p[1] * 8), 72) < (TANK_SHARE[dna] ?? 0.3);
  const y = part.y1, base = part.y0, m = ROOFTOP.marginM;
  if (tank) {
    const r = 1.35 + 0.5 * hash01(Math.round(p[0] * 8), 73), at = rooftopSpot(part, r * 1.12 + m); if (!at) return null; const [x, z] = at;
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(B, x + dx * r * 0.62, z + dz * r * 0.62, 0.09, y, y + 2.5, TANK.leg, base, delay);
    frustum(B, x, z, 10, r * 1.08, r * 1.08, y + 2.5, y + 2.7, TANK.leg, base, delay); // platform
    frustum(B, x, z, 10, r, r, y + 2.7, y + 5.9, TANK.wood, base, delay, false);
    frustum(B, x, z, 10, r * 1.02, r * 1.02, y + 3.7, y + 3.8, TANK.hoop, base, delay, false);
    frustum(B, x, z, 10, r * 1.02, r * 1.02, y + 4.9, y + 5.0, TANK.hoop, base, delay, false);
    frustum(B, x, z, 10, r * 1.12, 0, y + 5.9, y + 7.1, TANK.cap, base, delay);
    return 'tank';
  }
  let best = 0, rot = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; const L = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]); if (L > best) { best = L; rot = Math.atan2(p[j + 1] - p[i + 1], p[j] - p[i]); } }
  const half = 2.2 + 1.4 * hash01(Math.round(p[1] * 8), 74), at = rooftopSpot(part, half * Math.SQRT2 + m); if (!at) return null; const [x, z] = at;
  const wall = rgb.map(c => c * 0.86), lid = roof.map(c => c * 0.9), R = half * Math.SQRT2, q = rot + Math.PI / 4;
  frustum(B, x, z, 4, R, R, y, y + 3.4, wall, base, delay, true, q); // machine room
  frustum(B, x, z, 4, R * 1.06, R * 1.06, y + 3.4, y + 3.6, lid, base, delay, true, q); // coping slab
  frustum(B, x + Math.cos(rot) * half * 0.45, z + Math.sin(rot) * half * 0.45, 4, R * 0.32, R * 0.32, y + 3.6, y + 4.6, lid, base, delay, true, q); // vent stack
  return 'penthouse';
}
// European perimeter blocks: a stone plinth ledge at the ground floor and a projecting cornice at the roof edge (offset
// bands around the footprint and its courtyards). Towers, crowns and overhanging eaved roofs get none.
const BANDED = new Set(['paris', 'barcelona', 'chicago', 'amsterdam']);
const CORNICE = { out: 0.38, drop: 0.6 }, PLINTH = { out: 0.22, rise: 0.95 };
// ZFIGHT-01: a band edge whose outer strip lies inside a neighbouring part that reaches the band top (party wall at an
// equal or taller neighbour) is skipped: its top strip was coplanar with the neighbour's roof and flickered.
function addBands(B, part, wall, delay, others = []) {
  if (!BANDED.has(part.facadeDna ?? part.dominantDna) || part.role === 'tower' || part.role === 'crown' || part.roofType === 'eaved') return;
  const { y0, y1 } = part; if (y1 - y0 < 4) return;
  const stone = wall.map(c => Math.min(1, c * 1.12 + 0.05)), base = wall.map(c => c * 0.7);
  for (const [loop, sign] of [[part.p, 1], ...part.holes.map(h => [h, -1])]) {
    const pts = toPoints(loop); if (pts.length < 3) continue;
    const band = (out, lo, hi, rgb, cap) => {
      const o = eaveOutline(pts, sign * out);
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length; const a = o[i], b = o[j], ia = pts[i], ib = pts[j];
        const px = (a.x + b.x) / 2 * 0.5 + (ia.x + ib.x) / 2 * 0.5, pz = (a.y + b.y) / 2 * 0.5 + (ia.y + ib.y) / 2 * 0.5;
        if (others.some(q => q !== part && q.y0 <= hi && q.y1 >= hi - 0.01 && inLoop(q.p, px, pz) && !q.holes.some(h => inLoop(h, px, pz)))) continue;
        // the band faces away from the building: from the facade edge toward its offset edge
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; let nx = -(b.y - a.y) / l, nz = (b.x - a.x) / l;
        if (nx * (a.x + b.x - ia.x - ib.x) + nz * (a.y + b.y - ia.y - ib.y) < 0) { nx = -nx; nz = -nz; }
        const v = (p, y, ny = 0, mx = nx, mz = nz) => B.push(p.x, y, p.y, mx, ny, mz, rgb, y0, delay);
        v(a, lo); v(b, lo); v(b, hi); v(a, lo); v(b, hi); v(a, hi); // the material is double-sided
        v(ia, hi, 1, 0, 0); v(a, hi, 1, 0, 0); v(b, hi, 1, 0, 0); v(ia, hi, 1, 0, 0); v(b, hi, 1, 0, 0); v(ib, hi, 1, 0, 0);
        if (cap) { v(ia, lo, -1, 0, 0); v(b, lo, -1, 0, 0); v(a, lo, -1, 0, 0); v(ia, lo, -1, 0, 0); v(ib, lo, -1, 0, 0); v(b, lo, -1, 0, 0); }
      }
    };
    band(PLINTH.out, y0, y0 + PLINTH.rise, base, false);
    band(CORNICE.out, y1 - CORNICE.drop, y1, stone, true);
  }
}

// ---------- Round 5: civic focal pieces (render-only; committed geometry and World signatures are untouched) ----------
// One small per-city landmark on campo / park plates and on the open yard of a share of core blocks in courtyard cities.
// The site is the most open sample point of the plate that lies outside every building footprint (or inside a courtyard),
// so a piece never overlaps a building or leaves its plate. Piece type and size depend only on parts and plates; trees
// only pick among equally valid sites, so the vertex count is the same with or without trees (the verifier slices trees).
const STYLE_CITY = Object.fromEntries(Object.entries(CITY_REGISTRY).map(([id, c]) => [c.morphology.landscapeStyle, id]));
const CIVIC = { // [piece, needed clear radius (m)]
  venice: ['campanile', 3.6], lisbon: ['campanile', 3.6], santorini: ['dome', 3.4], paris: ['obelisk', 3.8], barcelona: ['fountain', 3.8],
  kyoto: ['pavilion', 3.6], singapore: ['canopy', 4.6], tokyo: ['canopy', 4.6], fez: ['riadFountain', 2.8],
  manhattan: ['fountain', 3.8], chicago: ['canopy', 4.6], amsterdam: ['pavilion', 3.6],
};
const YARD_CIVIC = { santorini: 'dome', paris: 'fountain', kyoto: 'lantern', fez: 'riadFountain', venice: 'wellhead' }; // core-block yards
const YARD_NEED = { dome: 3.4, fountain: 3.8, lantern: 1.6, riadFountain: 2.8, wellhead: 1.6 };
// M1: true footprint radius of each piece at scale 1 (widest corner of its widest box / ring), used for zero-clipping fits
export const CIVIC_R = Object.freeze({ campanile: 3.4, dome: 3.7, obelisk: 3.4, fountain: 3.4, pavilion: 5.0, lantern: 1.1, canopy: 6.1, riadFountain: 2.4, wellhead: 0.95 });
export const civicRadius = site => (site ? CIVIC_R[site.kind] * site.s : 0);
const YARD_RATE = { dome: 0.18 }; // share of eligible core blocks that get a yard piece (default 0.4)
const CIV_BELFRY = hex('#e4dccb');
const CIV = { stone: hex('#cfc6b4'), darkStone: hex('#9d968a'), brick: hex('#a65d45'), belfry: CIV_BELFRY, spire: hex('#6f7f74'), white: hex('#f4f5f2'),
  aegean: hex('#2d6ea3'), water: hex('#5f8fa6'), wood: hex('#4a3426'), slate: hex('#3a3f45'), green: hex('#3f8f4f'), green2: hex('#2f7a45'),
  steel: hex('#d7dbdc'), zellige: hex('#2f7d6d'), lamp: hex('#f1dc9b') };
const BELFRY_OPEN = [CIV_BELFRY[0] + 2 * 5, CIV_BELFRY[1], CIV_BELFRY[2]]; // facade code 5 in the red channel: deep small openings (bell arches)
function tri(B, a, b, c, rgb, base, delay) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  for (const p of [a, b, c]) B.push(p[0], p[1], p[2], nx, ny, nz, rgb, base, delay);
}
// n-sided frustum from radius r0 at y0 to r1 at y1 (r1 = 0: a spire / cone), optional flat top; rot turns the polygon
function frustum(B, x, z, n, r0, r1, y0, y1, rgb, base, delay, top = true, rot = Math.PI / n) {
  const P = (r, y) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
  const lo = P(r0, y0), hi = P(r1, y1); const apex = [x, y1, z];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(B, lo[i], hi[j], lo[j], rgb, base, delay); if (r1 > 0) tri(B, lo[i], hi[i], hi[j], rgb, base, delay); }
  if (top && r1 > 0) for (let i = 0; i < n; i++) tri(B, apex, hi[(i + 1) % n], hi[i], rgb, base, delay);
  void apex;
}
const box = (B, x, z, half, y0, y1, rgb, base, delay) => frustum(B, x, z, 4, half * Math.SQRT2, half * Math.SQRT2, y0, y1, rgb, base, delay, true, Math.PI / 4);
function addCivicPiece(B, kind, x, z, s, base, delay) {
  const y = base + 0.18; const f = (n, r0, r1, a, b, rgb, top = true) => frustum(B, x, z, n, r0 * s, r1 * s, y + a * s, y + b * s, rgb, base, delay, top);
  const bx = (half, a, b, rgb, dx = 0, dz = 0) => box(B, x + dx * s, z + dz * s, half * s, y + a * s, y + b * s, rgb, base, delay);
  switch (kind) {
    case 'campanile': bx(2.4, 0, 0.8, CIV.darkStone); bx(1.9, 0.8, 19, CIV.brick); bx(2.1, 19, 19.5, CIV.belfry); bx(1.9, 19.5, 23, BELFRY_OPEN); bx(2.1, 23, 23.5, CIV.belfry); f(4, 2.2 * Math.SQRT2, 0, 23.5, 29, CIV.spire); break;
    case 'dome': bx(2.6, 0, 3.2, CIV.white); f(12, 2.0, 2.0, 3.2, 5.2, CIV.white); f(12, 2.15, 1.85, 5.2, 6.2, CIV.aegean, false); f(12, 1.85, 1.2, 6.2, 7.1, CIV.aegean, false); f(12, 1.2, 0, 7.1, 7.6, CIV.aegean); f(6, 0.12, 0.12, 7.6, 8.6, CIV.white); break;
    case 'obelisk': f(12, 3.4, 3.4, 0, 0.6, CIV.stone); f(12, 3.0, 3.0, 0.1, 0.48, CIV.water); bx(0.9, 0.6, 1.8, CIV.stone); f(4, 0.6 * Math.SQRT2, 0.22 * Math.SQRT2, 1.8, 9.5, CIV.stone, true); f(4, 0.22 * Math.SQRT2, 0, 9.5, 10.2, CIV.belfry); break;
    case 'fountain': f(12, 3.4, 3.4, 0, 0.6, CIV.stone); f(12, 3.0, 3.0, 0.1, 0.48, CIV.water); f(8, 0.45, 0.35, 0.6, 2.2, CIV.stone); f(10, 0.6, 1.6, 2.2, 2.6, CIV.stone); f(8, 0.25, 0.2, 2.6, 3.6, CIV.stone); f(8, 0.2, 0.7, 3.6, 3.85, CIV.stone); break;
    case 'pavilion': bx(2.8, 0, 0.45, CIV.darkStone); for (const [dx, dz] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]]) bx(0.16, 0.45, 2.9, CIV.wood, dx, dz); bx(1.3, 0.45, 2.4, CIV.wood);
      f(4, 3.5 * Math.SQRT2, 3.1 * Math.SQRT2, 2.9, 3.2, CIV.slate, false); f(4, 3.1 * Math.SQRT2, 0.5 * Math.SQRT2, 3.2, 4.8, CIV.slate); break;
    case 'lantern': f(6, 0.55, 0.55, 0, 0.3, CIV.darkStone); f(6, 0.2, 0.2, 0.3, 1.3, CIV.darkStone); bx(0.42, 1.3, 1.85, CIV.lamp); f(4, 0.75 * Math.SQRT2, 0, 1.85, 2.45, CIV.slate); break;
    case 'canopy': bx(3.2, 0, 0.7, CIV.green2); bx(2.1, 0.7, 1.5, CIV.green); for (const [dx, dz] of [[-3.6, -3.6], [3.6, -3.6], [3.6, 3.6], [-3.6, 3.6]]) bx(0.14, 0, 4.6, CIV.steel, dx, dz); bx(4.3, 4.6, 4.95, CIV.steel); bx(3.6, 4.95, 5.2, CIV.green); break;
    case 'riadFountain': f(8, 2.4, 2.4, 0, 0.55, CIV.zellige); f(8, 2.05, 2.05, 0.1, 0.45, CIV.water); f(8, 0.4, 0.3, 0.55, 1.4, CIV.zellige); f(8, 0.25, 0.85, 1.4, 1.6, CIV.belfry); break;
    case 'wellhead': f(8, 0.95, 0.95, 0, 0.3, CIV.darkStone); f(8, 0.8, 0.8, 0.3, 1.15, CIV.belfry); break;
  }
}
// point-in-loop (flat [x, z, ...]) and squared distance from a point to a loop's edges
function inLoop(l, x, z) { let c = false; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) { const zi = l[i + 1], zj = l[j + 1]; if ((zi > z) !== (zj > z) && x < (l[j] - l[i]) * (z - zi) / (zj - zi) + l[i]) c = !c; } return c; }
function loopDist2(l, x, z, cap) { let m = cap; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) { const ax = l[j], az = l[j + 1], dx = l[i] - ax, dz = l[i + 1] - az; const L = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t; const d = ex * ex + ez * ez; if (d < m) { m = d; if (m === 0) return 0; } } return m; }
const segDistM = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export function civicSite(geo) {
  const plate = geo.plates[0]; if (!plate) return null;
  const parts = geo.parts.filter(p => p.role !== 'crown');
  const owner = parts.find(p => p.dominantDna)?.dominantDna ?? STYLE_CITY[geo.trees?.[0]?.style] ?? (geo.type === 'campo' && geo.sV >= 0.5 ? 'venice' : null);
  let kind, need;
  if (geo.type === 'campo' || geo.type === 'park' || parts.some(p => p.zoneCode === 3)) { if (!CIVIC[owner]) return null; [kind, need] = CIVIC[owner]; }
  else { kind = YARD_CIVIC[owner]; if (!kind || hash01(geo.key, 5, 131) >= (YARD_RATE[kind] ?? 0.4)) return null; need = YARD_NEED[kind]; }
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const p = plate.p;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  const step = Math.max(2.5, Math.sqrt((x1 - x0) * (z1 - z0) / 180)); const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const boxes = parts.map(q => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < q.p.length; i += 2) { a = Math.min(a, q.p[i]); c = Math.max(c, q.p[i]); b = Math.min(b, q.p[i + 1]); d = Math.max(d, q.p[i + 1]); } return [a, b, c, d]; });
  const sites = []; const need2 = need * need;
  for (let z = z0 + step / 2; z < z1; z += step) for (let x = x0 + step / 2; x < x1; x += step) {
    if (!inLoop(p, x, z) || plate.holes.some(h => inLoop(h, x, z))) continue;
    let m = loopDist2(p, x, z, Infinity); for (const h of plate.holes) m = loopDist2(h, x, z, m); if (m < need2) continue;
    let ok = true;
    for (let k = 0; k < parts.length && ok; k++) { const q = parts[k], [a, b, c, d] = boxes[k];
      const bd = Math.max(a - x, x - c, 0) ** 2 + Math.max(b - z, z - d, 0) ** 2; if (bd >= m) continue;
      if (inLoop(q.p, x, z) && !q.holes.some(h => inLoop(h, x, z))) { ok = false; break; }
      m = loopDist2(q.p, x, z, m); for (const h of q.holes) m = loopDist2(h, x, z, m); if (m < need2) ok = false; }
    if (ok) sites.push([x, z, m]);
  }
  if (!sites.length) return null;
  // the most open site (ties: nearest the plate centre); among sites at least as open as the piece needs, keep clear of trees
  const score = ([x, z, m]) => Math.sqrt(m) - 0.02 * Math.hypot(x - cx, z - cz);
  // M1 zero clipping: the piece's true footprint disc (CIVIC_R * s) keeps 0.3 m from every footprint and plate edge and
  // 0.2 m from every tree canopy. Existence and site ranking use parts and plates only (the vertex count never depends on
  // trees); trees then pick the site with the most canopy room among those, and if no site clears a canopy the piece is
  // collapsed to scale 0 (same vertex count, nothing drawn) rather than drawn through foliage.
  const R = CIVIC_R[kind]; const streets = geo.streets ?? [];
  const room = ([x, z, m]) => { let g = Math.sqrt(m) - 0.3; for (const [ax, az, bx, bz, hw] of streets) g = Math.min(g, segDistM(x, z, ax, az, bx, bz) - hw - 0.3); return g; };
  const valid = sites.filter(t => room(t) >= 0.55 * R); if (!valid.length) return null;
  const trees = geo.trees ?? []; const canopy = ([x, z]) => { let g = 40; for (const t of trees) g = Math.min(g, Math.hypot(t.x - x, t.z - z) - t.r - 0.2); return g; };
  let pick = null, best = null;
  for (const t of valid) { const fit = Math.min(room(t), canopy(t), 1.25 * R); const k = [fit, score(t)]; if (!best || k[0] > best[0] || (k[0] === best[0] && k[1] > best[1])) { best = k; pick = t; } }
  const fit = best[0]; const s = fit >= 0.55 * R ? Math.min(1.25, fit / R) : 0;
  return { kind, x: pick[0], z: pick[1], s, owner };
}

// J1 waterfront embankment (display only): a plate boundary edge whose ground dips below EMBANK_H m gets a stone
// retaining wall from the plate top down to WATER_Y - 0.5, with a pale 0.25 m coping, so quays sit in the water.
const EMBANK_H = 0.2, EMBANK_RGB = [0.56, 0.53, 0.48];
function addEmbankment(Pl, T, loop, d) {
  const n = loop.length / 2, y0 = WATER_Y - 0.5;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ax = loop[2 * i], az = loop[2 * i + 1], bx = loop[2 * j], bz = loop[2 * j + 1];
    if (Math.min(heightAt(T, ax, az), heightAt(T, bx, bz), heightAt(T, (ax + bx) / 2, (az + bz) / 2)) >= EMBANK_H) continue;
    const ya = groundY(T, ax, az) + 0.18, yb = groundY(T, bx, bz) + 0.18;
    const quad = (t0a, t0b, t1a, t1b, rgb) => { for (const [x, y, z] of [[ax, t0a, az], [bx, t0b, bz], [bx, t1b, bz], [ax, t0a, az], [bx, t1b, bz], [ax, t1a, az]]) Pl.push(x, y, z, ...rgb, d); };
    quad(y0, y0, ya - 0.25, yb - 0.25, EMBANK_RGB); quad(ya - 0.25, yb - 0.25, ya, yb, COPING); }
}
// ZFIGHT-01 ground layers above the drawn terrain (render-only): plate 0.18 m; park layers keep their generator order
// (yOff 0.19..0.22 in 0.005 m steps, verified by verify-reboot-01-parks) but are drawn 2 cm apart (0.21..0.33 m, 1 cm off the 0.22 / 0.26 m tree-pit faces), so two
// overlapping layers never fall inside one depth-buffer step at City / Explore distance.
const PLATE_LIFT = 0.18;
const parkLift = yOff => PLATE_LIFT + 0.03 + 0.02 * Math.round((Math.min(0.22, Math.max(0.19, yOff)) - 0.19) / 0.005);
// buildings: [x, y, z, nx, ny, nz, r (+ 2 * rhythm on walls), g, b, y0, delay, uWall, wallLen, wallH]   plates: [x, y, z, r, g, b, delay]   lines: [x, y, z, delay]
export function blockMesh(T, geo, t0 = 0) {
  const trees = geo.trees ?? [];
  const B = new BuildingBuffer(geo.parts.length, trees.length), Pl = new Buf(7), Ln = new Buf(4); const foot = [];
  for (const pl of geo.plates) { const rgb = PLATE_RGB[geo.type] ?? PLATE_RGB.urban; const { pts, tris } = triangulate(pl.p, pl.holes); for (const tr of tris) drapeTriangle(T, [pts[tr[0]].x, pts[tr[0]].y], [pts[tr[1]].x, pts[tr[1]].y], [pts[tr[2]].x, pts[tr[2]].y], PLATE_LIFT, (x, y, z) => Pl.push(x, y, z, ...rgb, t0 + STAGE.plate));
    if (geo.type !== 'park') for (const loop of [pl.p, ...(pl.holes ?? [])]) addEmbankment(Pl, T, loop, t0 + STAGE.plate); }
  if (geo.parkDesign?.length) for (const feat of geo.parkDesign) { const { pts, tris } = triangulate(feat.pts, []); const lift = parkLift(feat.yOff); for (const tr of tris) drapeTriangle(T, [pts[tr[0]].x, pts[tr[0]].y], [pts[tr[1]].x, pts[tr[1]].y], [pts[tr[2]].x, pts[tr[2]].y], lift, (x, y, z) => Pl.push(x, y, z, ...feat.rgb, t0 + STAGE.plate)); }
  for (const p of geo.parcels) { const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1]; Ln.push(ax, groundY(T, ax, az) + 0.32, az, t0 + STAGE.parcel, bx, groundY(T, bx, bz) + 0.32, bz, t0 + STAGE.parcel); } }
  const parts = geo.parts;
  const stackBirth = new Map();
  const crownBases = new Set(parts.filter(q => q.role === 'crown').map(q => `${q.lot}:${q.y0.toFixed(3)}`));
  parts.forEach((part, idx) => {
    let d = t0 + STAGE.footprint + (idx / parts.length) * 0.45;
    if (part.role === 'podium' || part.role === 'tower' || part.role === 'crown') {
      // A stack shares one vertical transform throughout growth, including its rooftop fixtures.
      if (!stackBirth.has(part.lot)) stackBirth.set(part.lot, d);
      d = stackBirth.get(part.lot);
    }
    B.growthBase = part.ground ?? part.y0;
    let [rgb, roof] = buildingColors(part);
    if (part.role === 'crown') { rgb = rgb.map(c => c * 0.78); roof = roof.map(c => c * 0.85); } // darker setback penthouse
    // the wall red channel carries the rhythm code as an integer offset (r + 2 * code); the shader strips it again
    // G1 zone (only set in multi-DNA worlds): residential walls warm up, civic walls lighten; the zone code rides in the red
    // channel above the rhythm (r + 2 * rhythm + 16 * zone) for the street-level storey (shopfront / arcade) in the shader
    const zc = part.role === 'tower' || part.role === 'crown' ? 0 : part.zoneCode ?? 0;
    if (zc === 2) rgb = [Math.min(1, rgb[0] * 1.04 + 0.03), Math.min(1, rgb[1] * 1.01 + 0.012), rgb[2] * 0.95];
    else if (zc === 3) rgb = rgb.map(c => Math.min(1, c * 1.05 + 0.02));
    const wallRgb = [rgb[0] + 2 * facadeRhythm(part) + 16 * zc, rgb[1], rgb[2]];
    for (const loop of [part.p, ...part.holes]) { const n = loop.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ax = loop[2 * i], az = loop[2 * i + 1], bx = loop[2 * j], bz = loop[2 * j + 1]; const dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz) || 1; const nx = -dz / l, nz = dx / l;
      const wh = part.y1 - part.y0; const v = (x, y, z, u) => B.push(x, y, z, nx, 0, nz, wallRgb, part.y0, d, u, l, wh); v(ax, part.y0, az, 0); v(bx, part.y0, bz, l); v(bx, part.y1, bz, l); v(ax, part.y0, az, 0); v(bx, part.y1, bz, l); v(ax, part.y1, az, 0); } }
    addRoof(B, part, rgb, roof, d);
    addBands(B, part, rgb, d, parts);
    const top = addRooftop(B, part, rgb, roof, crownBases.has(`${part.lot}:${part.y1.toFixed(3)}`), d); if (top) rooftopTally[top]++;
    if (part.role !== 'tower' && part.role !== 'crown') foot.push(part.p.slice()); /* a copy: the original is committed geometry and must never be transferred away */
  });
  B.growthBase = null;
  if (geo.parkProps?.length) {
    for (const pr of geo.parkProps) {
      if (pr.kind !== 'bench') continue;
      const y = groundY(T, pr.x, pr.z) + parkLift(0.19); // bench feet on the park base layer
      const ca = Math.cos(pr.rot), sa = Math.sin(pr.rot);
      const ax = pr.ux * ca + pr.vx * sa, az = pr.uz * ca + pr.vz * sa;
      const bx = -pr.ux * sa + pr.vx * ca, bz = -pr.uz * sa + pr.vz * ca;
      const orientBox = (du, dv, hw, hd, y0, y1, rgb) => {
        const cx = pr.x + ax * du + bx * dv, cz = pr.z + az * du + bz * dv;
        const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [cx + ax * u + bx * v, cz + az * u + bz * v]);
        for (let i = 0; i < 4; i++) {
          const [p0x, p0z] = pts[i], [p1x, p1z] = pts[(i + 1) % 4];
          const l = Math.hypot(p1x - p0x, p1z - p0z) || 1;
          const nx = -(p1z - p0z) / l, nz = (p1x - p0x) / l;
          for (const [vx0, vy0, vz0] of [[p0x, y0, p0z], [p1x, y0, p1z], [p1x, y1, p1z], [p0x, y0, p0z], [p1x, y1, p1z], [p0x, y1, p0z]]) B.push(vx0, vy0, vz0, nx, 0, nz, rgb, y, t0 + STAGE.footprint + 0.48);
        }
        tri(B, [pts[0][0], y1, pts[0][1]], [pts[1][0], y1, pts[1][1]], [pts[2][0], y1, pts[2][1]], rgb, y, t0 + STAGE.footprint + 0.48);
        tri(B, [pts[0][0], y1, pts[0][1]], [pts[2][0], y1, pts[2][1]], [pts[3][0], y1, pts[3][1]], rgb, y, t0 + STAGE.footprint + 0.48);
      };
      orientBox(-0.75, 0, 0.08, 0.25, y, y + 0.42, CIV.slate);
      orientBox(0.75, 0, 0.08, 0.25, y, y + 0.42, CIV.slate);
      orientBox(0, 0, 0.92, 0.26, y + 0.36, y + 0.46, CIV.wood);
      orientBox(0, -0.21, 0.92, 0.06, y + 0.46, y + 0.86, CIV.wood);
    }
  }
  const civic = geo.civic === false ? null : civicSite(geo); // before the trees, so the tree slice of the buffer stays last; civic: false = a display copy whose plaza piece is replaced (chunk landmark)
  if (civic) addCivicPiece(B, civic.kind, civic.x, civic.z, civic.s, groundY(T, civic.x, civic.z), t0 + STAGE.footprint + 0.5);
  trees.forEach((tree, idx) => {
    const d = t0 + STAGE.footprint + (idx / trees.length) * 0.45;
    addTree(B, T, tree, d + 0.15);
  });
  return { b: B.out(), plate: Pl.out(), lines: Ln.out(), foot };
}
// Street furniture follows committed sidewalks and quays. Recheck both banks and junctions after growth.
const IRON = [0.17, 0.18, 0.20], LANTERN = [0.95, 0.87, 0.62], BOLLARD = [0.27, 0.24, 0.21], BOLLARD_TOP = [0.42, 0.39, 0.35];
function prismR(R, x, z, hx, hz, y0, y1, side, top, al, d) { // axis-free box: 4 walls + cap
  const c = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => [x + a, z + b]);
  for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; for (const [px, py, pz] of [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y0, p[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]]) R.push(px, py, pz, ...side, al, d); }
  for (const k of [0, 1, 2, 0, 2, 3]) R.push(c[k][0], y1, c[k][1], ...top, al, d);
}
const within = ({ p, holes }, x, z) => inLoop(p, x, z) && !holes.some(h => inLoop(h, x, z));
const nearBoundary = ({ p, holes }, x, z, r) => [p, ...holes].some(loop => loopDist2(loop, x, z, r * r) < r * r);
// M1: a lamppost / bollard also keeps `clearance` from the footprint disc of the block's civic piece (memoised per geometry)
const CIVIC_MEMO = new WeakMap();
const civicOf = g => { if (!CIVIC_MEMO.has(g)) CIVIC_MEMO.set(g, civicSite(g)); return CIVIC_MEMO.get(g); };
const civicClash = (g, x, z, clearance) => { const c = civicOf(g); return !!c && c.s > 0 && Math.hypot(x - c.x, z - c.z) < civicRadius(c) + clearance; };
function addStreetFurniture(R, T, r, banks, nearby, junctions, sites = null) {
  const l = Math.hypot(r.bx - r.ax, r.bz - r.az);
  if (l < 1) return;
  const canal = r.k === C.CANAL; const spacing = canal ? 12 : 28; const n = Math.max(1, Math.round(l / spacing));
  const tx = (r.bx - r.ax) / l, tz = (r.bz - r.az) / l, nx = -tz, nz = tx;
  const hw = r.w / 2, walk = walkOf(r.k, r.sM);
  const radius = canal ? 0.32 : 0.38;
  // Using a circle around the square base keeps all corners on the plate and outside the channel.
  const offsets = [canal ? 0.55 : Math.min(0.7, walk * 0.35), walk * 0.6, walk - radius];
  const flip = hash01(Math.round(r.ax), Math.round(r.az), 41) < 0.5 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; const sides = canal || r.k === C.AVENUE ? [1, -1] : [(i & 1 ? 1 : -1) * flip];
    for (const s of sides) {
      const bank = banks[s > 0 ? 0 : 1];
      if (!bank) continue;
      for (const inset of offsets) {
        if (inset < radius || inset > walk - radius + 1e-6) continue;
        const off = (hw + inset) * s;
        const x = r.ax + (r.bx - r.ax) * t + nx * off, z = r.az + (r.bz - r.az) * t + nz * off;
        if (wetAt(T, x, z) < radius || !bank.plates.some(p => within(p, x, z) && !nearBoundary(p, x, z, radius))) continue;
        if (junctions.some(({ line, w }) => loopDist2(line, x, z, Infinity) < (w / 2 + radius) ** 2)) continue;
        const clearance = canal ? radius : 1.2;
        if (nearby.some(g => g.trees.some(q => Math.hypot(x - q.x, z - q.z) < q.r + clearance)
          || g.parts.some(p => within(p, x, z) || nearBoundary(p, x, z, clearance)) || civicClash(g, x, z, clearance))) continue;
        const y = heightAt(T, x, z) + 0.18; sites?.push({ x, z, r: canal ? 0.32 : 0.38, kind: canal ? 'bollard' : 'lamp', k: r.k });
        if (canal) prismR(R, x, z, 0.22, 0.22, y, y + 0.7, BOLLARD, BOLLARD_TOP, 0, 0);
        else {
          prismR(R, x, z, 0.09, 0.09, y, y + 5.4, IRON, IRON, 0, 0);
          prismR(R, x, z, 0.16, 0.16, y + 5.4, y + 5.55, IRON, IRON, 0, 0);
          prismR(R, x, z, 0.26, 0.26, y + 5.55, y + 6.0, LANTERN, IRON, 0, 0);
        }
        break;
      }
    }
  }
}

export function streetFurnitureMesh(world, sites = null) { // sites: optional array collecting { x, z, r, kind } (verification)
  const R = new Buf(8), { F, plan } = world;
  const cells = new Map();
  for (const block of world.committed.values()) for (const c of block.cells) cells.set(c, block.geo);
  for (const r of world.builtEdges.values()) {
    if (r.k !== C.AVENUE && r.k !== C.COLLECTOR && r.k !== C.CANAL) continue;
    const { a, b } = r;
    const [ax, az, bx, bz] = [plan.nx[a], plan.nz[a], plan.nx[b], plan.nz[b]];
    const adjacent = edgeCells(F, r.e);
    // Look up actual sides so the bank mapping also works when construction reverses an edge.
    const centre = c => {
      if (c < 0) return 0;
      const n = c + Math.floor(c / F.NI), opposite = n + F.NI + 2;
      return (bx - ax) * ((plan.nz[n] + plan.nz[opposite]) / 2 - az)
        - (bz - az) * ((plan.nx[n] + plan.nx[opposite]) / 2 - ax);
    };
    const banks = adjacent.sort((c, d) => centre(d) - centre(c)).map(c => cells.get(c));
    if (!banks.some(Boolean)) continue;
    const near = new Set(banks.filter(Boolean)), junctions = [];
    const edges = new Set([...nodeSpokes(F, a), ...nodeSpokes(F, b)].map(([e]) => e));
    edges.delete(r.e);
    for (const e of edges) {
      for (const c of edgeCells(F, e)) if (cells.has(c)) near.add(cells.get(c));
      const other = world.builtEdges.get(e);
      if (other) junctions.push({ line: [plan.nx[other.a], plan.nz[other.a], plan.nx[other.b], plan.nz[other.b]], w: other.w });
    }
    addStreetFurniture(R, world.T, { ...r, ax, az, bx, bz }, banks, [...near], junctions, sites);
  }
  return R.out();
}
// L1 (display-only) Class 09 avenue markings: a dashed centreline and a zebra crosswalk just outside each junction pad,
// 0.015 m above the ribbon plane. Marking vertices carry along + 2 so the road shader can tell them apart (it subtracts
// the 2 for the growth reveal, biases their depth and drops them beyond city range); every other road class stays plain.
export const MARK = Object.freeze({ liftM: 0.015, rgb: hex('#e6e2d8'), dashM: 3, gapM: 4.5, lineW: 0.25, padM: 0.8, crossM: 3, stripeW: 0.5, stripeGap: 0.6, curbM: 0.6 });
// O1: a crosswalk is painted only at an end whose node has a real cross street (crossA / crossB, see roadMesh); a node that
// only continues the avenue straight on keeps the dashed centreline running up to the junction pad instead.
function addAvenueMarkings(R, r, hw, l, ya, yb, d, crossA = true, crossB = true) {
  const tx = (r.bx - r.ax) / l, tz = (r.bz - r.az) / l, nx = -tz, nz = tx;
  const quad = (s0, s1, c0, c1) => { const P = (s, c) => [r.ax + tx * s + nx * c, lerp(ya, yb, s / l) + MARK.liftM, r.az + tz * s + nz * c, s / l + 2];
    const q = [P(s0, c0), P(s1, c0), P(s1, c1), P(s0, c1)]; for (const k of [0, 2, 1, 0, 3, 2]) { const v = q[k]; R.push(v[0], v[1], v[2], ...MARK.rgb, v[3], d); } };
  const c0 = hw + MARK.padM, c1 = c0 + MARK.crossM; // crosswalk band, measured from the node along the avenue
  if (l < (crossA ? c1 + 1 : 0) + (crossB ? c1 + 1 : 0)) return;
  const span = hw - MARK.curbM, pitch = MARK.stripeW + MARK.stripeGap, n = Math.floor((2 * span + MARK.stripeGap) / pitch), off = -(n * pitch - MARK.stripeGap) / 2;
  for (const [s0, s1, on] of [[c0, c1, crossA], [l - c1, l - c0, crossB]]) if (on) for (let i = 0; i < n; i++) quad(s0, s1, off + i * pitch, off + i * pitch + MARK.stripeW);
  // a straight-through end stops half a gap before its node, so the train runs on across it with one regular gap; with one
  // crosswalk end the train is aligned to the straight end, with two (or none) it is centred
  const a = crossA ? c1 + 1.5 : MARK.gapM / 2, b = crossB ? l - c1 - 1.5 : l - MARK.gapM / 2, run = b - a, period = MARK.dashM + MARK.gapM; if (run < MARK.dashM) return;
  const k = Math.max(1, Math.floor((run + MARK.gapM) / period)), spare = run - (k * period - MARK.gapM);
  const lead = crossA === crossB ? spare / 2 : crossA ? spare : 0;
  for (let i = 0; i < k; i++) { const s = a + lead + i * period; quad(s, s + MARK.dashM, -MARK.lineW / 2, MARK.lineW / 2); }
}
// O1 junction test: node key from the endpoint rounded to 0.1 m; a node is a real intersection for an avenue when another
// non-canal road segment there runs roughly across it (|cos| < 0.65 between the unit directions, i.e. > ~49 deg apart).
const nodeKey = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
export const CROSS_DOT = 0.65;
// roads: [x, y, z, r, g, b, along, delay]; one ribbon per lattice edge plus a junction pad at each end. links: optional extra
// segments [{ ax, az, bx, bz, k }] that meet these roads (the worker passes the committed and frozen planned spokes at the
// batch's nodes), so a junction with a street built in another action still counts; they add no geometry.
export function roadMesh(T, roads, t0 = 0, links = null) {
  const R = new Buf(8);
  const adj = new Map();
  const addDir = (x, z, dx, dz, r) => {
    const key = nodeKey(x, z);
    if (!adj.has(key)) adj.set(key, []);
    adj.get(key).push({ dx, dz, r });
  };
  for (const r of links ? [...roads, ...links] : roads) { if (r.k === C.CANAL) continue; const dx = r.bx - r.ax, dz = r.bz - r.az, l = Math.hypot(dx, dz); if (l < 1e-6) continue; addDir(r.ax, r.az, dx / l, dz / l, r); addDir(r.bx, r.bz, -dx / l, -dz / l, r); }
  const crosses = (x, z, tx, tz) => adj.get(nodeKey(x, z))?.some(({ dx, dz }) => Math.abs(dx * tx + dz * tz) < CROSS_DOT) ?? false;
  roads.forEach(r => {
    const rgb = ROAD_RGB[r.k] ?? ROAD_RGB[6]; const hw = Math.max(1.2, r.w / 2); const dx = r.bx - r.ax, dz = r.bz - r.az; const l = Math.hypot(dx, dz) || 1; const ox = (-dz / l) * hw, oz = (dx / l) * hw;
    const ya = roadSurfaceY(T, r.ax, r.az, r.k), yb = roadSurfaceY(T, r.bx, r.bz, r.k); const d = t0 + (r.delay ?? 0);
    const q = [[r.ax + ox, ya, r.az + oz, 0], [r.ax - ox, ya, r.az - oz, 0], [r.bx + ox, yb, r.bz + oz, 1], [r.bx - ox, yb, r.bz - oz, 1]];
    for (const v of [q[0], q[2], q[1], q[1], q[2], q[3]]) R.push(v[0], v[1], v[2], ...rgb, v[3], d);
    if (r.k === C.BRIDGE && [[r.ax, r.az], [r.bx, r.bz]].some(([x, z]) => adj.get(nodeKey(x, z))?.length > 1)) {
      const quad = (a, b, c, e, color) => {
        for (const [x, y, z, along] of [a, b, c, a, c, e]) R.push(x, y, z, ...color, along, d);
      };
      const below = p => [p[0], p[1] - 0.55, p[2], p[3]];
      quad(q[2], q[0], below(q[0]), below(q[2]), PARAPET);
      quad(q[1], q[3], below(q[3]), below(q[1]), PARAPET);
      quad(below(q[0]), below(q[1]), below(q[3]), below(q[2]), PARAPET);
      for (const [cx, cz, dir, left, right] of [[r.ax, r.az, -1, q[1], q[0]], [r.bx, r.bz, 1, q[2], q[3]]]) {
        const landing = adj.get(nodeKey(cx, cz))?.find(({ dx: tx, dz: tz, r: link }) =>
          link.k !== C.BRIDGE && (tx * dx + tz * dz) * dir > 0.7 * l);
        if (!landing) continue;
        const { dx: tx, dz: tz, r: link } = landing;
        const x = cx + tx * BRIDGE_APRON_M, z = cz + tz * BRIDGE_APRON_M;
        const startAtA = nodeKey(cx, cz) === nodeKey(link.ax, link.az);
        const endX = startAtA ? link.bx : link.ax, endZ = startAtA ? link.bz : link.az;
        const roadY = roadSurfaceY(T, cx, cz, link.k);
        const y = lerp(roadY, roadSurfaceY(T, endX, endZ, link.k), BRIDGE_APRON_M / Math.hypot(endX - cx, endZ - cz)) + 0.02;
        const w = Math.min(hw, link.w / 2);
        const a = [x + dir * tz * w, y, z - dir * tx * w, left[3]];
        const b = [x - dir * tz * w, y, z + dir * tx * w, right[3]];
        quad(right, left, a, b, rgb);
        quad(a, left, below(left), below(a), PARAPET);
        quad(right, b, below(b), below(right), PARAPET);
        quad(b, a, below(a), below(b), PARAPET);
      }
    }
    if (r.k === C.BRIDGE) for (const s of [1, -1]) { // parapet railing on both bridge edges: a 1.1 m wall with a 0.3 m coping
      const k = s * (hw - 0.15) / hw, t = s * (hw - 0.45) / hw; const ax = r.ax + ox * k, az = r.az + oz * k, bx = r.bx + ox * k, bz = r.bz + oz * k;
      const P = [[ax, ya, az, 0], [bx, yb, bz, 1], [bx, yb + 1.1, bz, 1], [ax, ya + 1.1, az, 0]]; const Q = [[r.ax + ox * t, ya + 1.1, r.az + oz * t, 0], [r.bx + ox * t, yb + 1.1, r.bz + oz * t, 1]];
      for (const v of [P[0], P[1], P[2], P[0], P[2], P[3]]) R.push(v[0], v[1], v[2], ...PARAPET, v[3], d);
      for (const v of [P[3], P[2], Q[1], P[3], Q[1], Q[0]]) R.push(v[0], v[1], v[2], ...COPING, v[3], d);
      for (const v of [Q[0], Q[1], [Q[1][0], yb, Q[1][2], 1], Q[0], [Q[1][0], yb, Q[1][2], 1], [Q[0][0], ya, Q[0][2], 0]]) R.push(v[0], v[1], v[2], ...PARAPET, v[3], d);
    }
    if (r.k === C.AVENUE) addAvenueMarkings(R, r, hw, l, ya, yb, d, crosses(r.ax, r.az, dx / l, dz / l), crosses(r.bx, r.bz, dx / l, dz / l));
    if (r.k !== C.CANAL) for (const [cx, cz, cy, al] of [[r.ax, r.az, ya, 0], [r.bx, r.bz, yb, 1]]) for (let s = 0; s < 8; s++) { const a0 = (s / 8) * Math.PI * 2, a1 = ((s + 1) / 8) * Math.PI * 2; R.push(cx, cy - 0.01, cz, ...rgb, al, d, cx + Math.cos(a0) * hw, cy - 0.01, cz + Math.sin(a0) * hw, ...rgb, al, d, cx + Math.cos(a1) * hw, cy - 0.01, cz + Math.sin(a1) * hw, ...rgb, al, d); }
  });
  return R.out();
}

// ---------- REBOOT-01-G2 (render-only; nothing below feeds a World signature) ----------
// Road surface height of class k at (x, z): the same rule roadMesh uses for a ribbon end (bridges hold a 2.6 m deck).
export const roadSurfaceY = (T, x, z, k) => (k === C.BRIDGE ? Math.max(heightAt(T, x, z), 2.6) : Math.max(heightAt(T, x, z), WATER_Y + 0.4)) + (ROAD_LIFT[k] ?? 0.3);
// Height of the RENDERED terrain surface (render.js draws the N1 shoreY ramp), sampled at raster nodes.
function surfNode(T, i, j) { const n = T.n; i = i < 0 ? 0 : i >= n ? n - 1 : i; j = j < 0 ? 0 : j >= n ? n - 1 : j; const k = j * n + i; return shoreY(T.wet[k], T.height[k]); }
// Slope of the rendered surface at (x, z): central differences over one raster step. Returns [downhill x, downhill z, deg].
export function surfaceSlope(T, x, z) {
  const s = T.step; const i = Math.round(x / s), j = Math.round(z / s);
  const gx = (surfNode(T, i + 1, j) - surfNode(T, i - 1, j)) / (2 * s), gz = (surfNode(T, i, j + 1) - surfNode(T, i, j - 1)) / (2 * s);
  // the steepest of the four triangle edges around the node too, so a one-step shore drop is not averaged away
  const c = surfNode(T, i, j); const e = Math.max(Math.abs(surfNode(T, i + 1, j) - c), Math.abs(surfNode(T, i - 1, j) - c), Math.abs(surfNode(T, i, j + 1) - c), Math.abs(surfNode(T, i, j - 1) - c)) / s;
  return [-gx, -gz, Math.atan(Math.max(Math.hypot(gx, gz), e)) * 180 / Math.PI];
}
// Class 06 slope-constrained scattering. Spatial meaning of every parameter: one candidate per spacingM cell (jittered);
// nothing where the rendered ground is steeper than maxSlopeDeg; boulder clusters (each often paired with low shrubs)
// within coastM of water; reed beds on the shallow bank (wet 1.5..reedWetM m from the water line, low ground): reedP is the
// chance a bank candidate inside a reed-bed patch (60 m noise) carries an 8-14 blade bed, outside patches only sparse
// 1-3 tufts; woodland groves of 4-8 trees with varied canopy heights and an understory shrub ring, groveP per candidate
// scaled by a 240 m woodland noise and strongest in river valleys (wet 6..55 m) and on gentle hills (height > 4 m);
// hillside shrub clumps (bushP + bushHillP uphill) of 1-3 shrubs; windmillN ridge windmills on open high ground
// (height > 6 m, slope 1..28 deg, >= 420 m apart). Tint by elevation and wetness, warm olive / meadow greens with rare
// autumn accents. Deterministic in (seed, cell). Sites are ALL land candidates; the page decides visibility (revealed and
// clear of committed urban plates / roads by a per-kind clearance radius). N1: site y is the RENDERED ground (shoreY ramp).
export const SCATTER = Object.freeze({ spacingM: 12, maxSlopeDeg: 33, coastM: 36, rockP: 0.42, bushP: 0.07, bushHillP: 0.09, reedWetM: 8, reedP: 0.8, groveP: 0.035, windmillN: 5 });
// site record: [x, y, z, kind, scale, yaw, r, g, b, slopeDeg]; kinds 0 rock, 1 bush, 2 reed, 3 oak (broadleaf tree),
// 4 windmill, and since O1: 5 pine (conifer), 6 birch, 7 blossom tree, 8 grass tuft
export const SCATTER_STRIDE = 10;
export const SCATTER_KIND = Object.freeze({ ROCK: 0, BUSH: 1, REED: 2, TREE: 3, WINDMILL: 4, PINE: 5, BIRCH: 6, BLOSSOM: 7, GRASS: 8 });
export const SCATTER_TREE_KINDS = Object.freeze([3, 5, 6, 7]);
// O1 wild forest (render-only display constants, not public parameters): forest patches follow a 320 m fbm; inside a patch
// a 12 m candidate cell carries a tree with chance up to fillP, a 2nd / 3rd / 4th with chance pairP / 0.6 / 0.3 pairP times the patch strength; pines take over with height (ridges), birches favour
// wet valley floors, blossom trees are rare in the forest and more common as lone meadow trees; meadow cells get grass
// tufts. The forest noise is sampled on a 48 m lattice and interpolated, which keeps scatterSites inside its time budget.
export const WILD = Object.freeze({ noiseM: 320, latticeM: 48, edge0: 0.62, edge1: 0.7, fillP: 0.95, pairP: 0.95, grassP: 0.06, loneP: 0.03 });
// clearance (m) each kind keeps from committed urban plates / road ribbons, used by the urban mask test below. M1: widened
// from [0, 0, 0, 5, 14]; with the + 2 m per unit scale term every kind's whole mesh (rock 0.75, bush 0.95, reed 0.4, tree
// 2.3, windmill 5.6 m per unit scale) stays >= 3 m outside every committed plate, road / canal / bridge ribbon and verge.
// O1 kinds 5-8 (pine 1.6, birch 1.4, blossom 1.95, grass 0.45 m per unit scale) keep the same + 3 m margin rule.
export const SCATTER_CLEAR_M = Object.freeze([3, 3, 3, 8, 18, 6, 6, 8, 3]);
export const SCATTER_FOOT_M = Object.freeze([0.75, 0.95, 0.4, 2.3, 5.6, 1.6, 1.4, 1.95, 0.45]);
export const URBAN = Object.freeze({ cellM: 6, vergeM: 4 }); // mask cell size, verge added to each road / canal half width
// Urban mask (render-only): cells covered by committed plates (triangle bounding boxes) and built road / canal / bridge
// ribbons (half width + verge). A scatter site is hidden when any marked cell lies within its clearance radius.
export class UrbanMask {
  constructor(world, cell = URBAN.cellM) { this.cell = cell; this.n = Math.ceil(world / cell); this.a = new Uint8Array(this.n * this.n); }
  rect(x0, z0, x1, z1) { const c = this.cell, n = this.n; const i0 = Math.max(0, Math.floor(x0 / c)), i1 = Math.min(n - 1, Math.floor(x1 / c)), j0 = Math.max(0, Math.floor(z0 / c)), j1 = Math.min(n - 1, Math.floor(z1 / c)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.a[j * n + i] = 1; }
  plate(p) { for (let t = 0; t + 20 < p.length; t += 21) { const xs = [p[t], p[t + 7], p[t + 14]], zs = [p[t + 2], p[t + 9], p[t + 16]]; this.rect(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); } }
  road(ax, az, bx, bz, w = 8) { const hw = w / 2 + URBAN.vergeM; const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / this.cell)); for (let s = 0; s <= k; s++) { const x = ax + ((bx - ax) * s) / k, z = az + ((bz - az) * s) / k; this.rect(x - hw, z - hw, x + hw, z + hw); } }
  near(x, z, r) { const c = this.cell, n = this.n; const i0 = Math.max(0, Math.floor((x - r) / c)), i1 = Math.min(n - 1, Math.floor((x + r) / c)), j0 = Math.max(0, Math.floor((z - r) / c)), j1 = Math.min(n - 1, Math.floor((z + r) / c)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (this.a[j * n + i]) return true; return false; }
}
export const scatterClearM = (sites, b) => SCATTER_CLEAR_M[sites[b + 3]] + sites[b + 4] * 2;
export const scatterVisible = (sites, i, mask) => { const b = i * SCATTER_STRIDE; return !mask.near(sites[b], sites[b + 2], scatterClearM(sites, b)); };
// hash01(seed, i, j, salt) without the rest-parameter array (same value; the scatter loop calls it ~10^6 times)
const mixH = (h, v) => { h ^= v | 0; h = Math.imul(h, 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return h ^ (h >>> 12); };
const hash4 = (a, b, c, d) => { let h = mixH(mixH(mixH(mixH(0x811c9dc5, a), b), c), d); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function scatterSites(T, seed) {
  const S = SCATTER; const W = (T.n - 1) * T.step; const N = Math.floor(W / S.spacingM); let out = new Float32Array(SCATTER_STRIDE * 65536), on = 0;
  const st = { candidates: 0, land: 0, rejectedSlope: 0, maxSlopeDeg: 0, rocks: 0, bushes: 0, reeds: 0, trees: 0, windmills: 0, reedBeds: 0, groves: 0,
    forestCells: 0, oaks: 0, pines: 0, birches: 0, blossoms: 0, grass: 0 };
  const hash01 = hash4; // shadows the module import inside this function only
  // forest-patch noise on a coarse lattice, bilinear in between (WILD.latticeM << WILD.noiseM, so the patches stay smooth)
  // the N1 240 m woodland noise (meadow copses) rides on a second lattice the same way
  const LN = Math.ceil(W / WILD.latticeM) + 2, lat = new Float32Array(LN * LN), latW = new Float32Array(LN * LN);
  for (let j = 0; j < LN; j++) for (let i = 0; i < LN; i++) { const x = i * WILD.latticeM, z = j * WILD.latticeM; lat[j * LN + i] = fbm(seed + 91, x / WILD.noiseM, z / WILD.noiseM, 3); latW[j * LN + i] = fbm(seed + 81, x / 240, z / 240, 2); }
  const lerpLat = (L, x, z) => { const fx = x / WILD.latticeM, fz = z / WILD.latticeM, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * LN + i;
    return (L[k] * (1 - u) + L[k + 1] * u) * (1 - v) + (L[k + LN] * (1 - u) + L[k + LN + 1] * u) * v; };
  const forestN = (x, z) => lerpLat(lat, x, z);
  const nodeOf = (x, z) => Math.max(0, Math.min(T.n - 1, Math.round(z / T.step))) * T.n + Math.max(0, Math.min(T.n - 1, Math.round(x / T.step)));
  const wetN = (x, z) => T.wet[nodeOf(x, z)];
  // surfaceSlope depends only on the nearest raster node, so it is cached per node (cluster members share nodes)
  const slopeC = new Float32Array(T.n * T.n).fill(-1); const slopeN = (x, z) => { const k = nodeOf(x, z); let d = slopeC[k]; if (d < 0) d = slopeC[k] = surfaceSlope(T, x, z)[2]; return d; };
  // rendered ground height (bilinear over the shoreY nodes, exactly as view.groundAt)
  const groundY = (x, z) => { const n = T.n; const fx = clamp(x / T.step, 0, n - 1.001), fz = clamp(z / T.step, 0, n - 1.001); const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; const k = j * n + i; const hv = q => shoreY(T.wet[q], T.height[q]);
    return (hv(k) * (1 - u) + hv(k + 1) * u) * (1 - v) + (hv(k + n) * (1 - u) + hv(k + n + 1) * u) * v; };
  const inside = (x, z) => x > 1 && z > 1 && x < W - 1 && z < W - 1;
  // one gated site: land, inside, <= maxSlopeDeg (the Class 06 rule, applied to every emitted object including grove members)
  const emit = (x, z, kind, sc, yaw, col) => {
    if (!inside(x, z) || wetN(x, z) < 1.5) return false; const deg = slopeN(x, z);
    if (deg > S.maxSlopeDeg) { st.rejectedSlope++; return false; }
    if (on + SCATTER_STRIDE > out.length) { const g = new Float32Array(out.length * 2); g.set(out); out = g; }
    out[on] = x; out[on + 1] = groundY(x, z); out[on + 2] = z; out[on + 3] = kind; out[on + 4] = sc; out[on + 5] = yaw; out[on + 6] = col[0]; out[on + 7] = col[1]; out[on + 8] = col[2]; out[on + 9] = deg; on += SCATTER_STRIDE; return true;
  };
  const shrubCol = (lush, hill, t) => [lerp(0.55, 0.42, lush) + 0.06 * hill + 0.03 * t, lerp(0.60, 0.55, lush) + 0.02 * t, lerp(0.40, 0.35, lush) - 0.04 * hill];
  // understory: n low shrubs on a ring of radius r0..r1 around (x, z)
  const ring = (i, j, salt, x, z, n, r0, r1, lush, hill) => { for (let k = 0; k < n; k++) { const a = hash01(seed, i, j, salt + k) * Math.PI * 2, d = r0 + (r1 - r0) * hash01(seed, i, j, salt + 20 + k); const t = hash01(seed, i, j, salt + 40 + k);
    if (emit(x + Math.cos(a) * d, z + Math.sin(a) * d, 1, 0.5 + 0.6 * t, a * 2, shrubCol(lush, hill, t))) st.bushes++; } };
  // O1 wild trees: one species per site (kind 3 oak, 5 pine, 6 birch, 7 blossom), each with its own crown tint
  const SPECIES_COL = {
    3: (t, lush, hill, tone) => [lerp(0.38, 0.30, lush) + 0.08 * hill + 0.05 * t + 0.04 * tone, lerp(0.52, 0.50, lush) + 0.04 * t, lerp(0.32, 0.28, lush) - 0.03 * hill - 0.03 * tone],
    5: (t, lush, hill, tone) => [0.19 + 0.04 * t + 0.03 * tone, 0.34 + 0.05 * t + 0.03 * hill, 0.25 + 0.02 * t],
    6: t => [0.63 + 0.07 * t, 0.68 + 0.04 * t, 0.33 + 0.03 * t],
    7: t => (t < 0.55 ? [0.91, 0.77 - 0.04 * t, 0.78] : [0.93, 0.89, 0.78]),
  };
  const wildTree = (x, z, sp, sc, yaw, t, lush, hill, tone, autumn) => {
    const col = sp === 3 && autumn ? [lerp(0.78, 0.86, t), lerp(0.52, 0.64, t), 0.30] : SPECIES_COL[sp](t, lush, hill, tone);
    if (!emit(x, z, sp, sc, yaw, col)) return; st.trees++; if (sp === 3) st.oaks++; else if (sp === 5) st.pines++; else if (sp === 6) st.birches++; else st.blossoms++;
  };
  // pines take over with height (ridges), birches favour wet valley floors, blossom trees at rate blossomP, oaks elsewhere
  const pickSp = (u, hill, riparian, blossomP) => { const pine = 0.1 + 0.72 * hill, birch = (0.18 + 0.2 * riparian) * (1 - hill);
    return u < pine ? 5 : u < pine + birch ? 6 : u < pine + birch + blossomP ? 7 : 3; };
  const ridges = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    st.candidates++; const x = (i + 0.15 + 0.7 * hash01(seed, i, j, 601)) * S.spacingM, z = (j + 0.15 + 0.7 * hash01(seed, i, j, 602)) * S.spacingM;
    const w = wetN(x, z); if (w < 1.5) continue; st.land++;
    const deg = slopeN(x, z); if (deg > st.maxSlopeDeg) st.maxSlopeDeg = deg;
    const h = heightAt(T, x, z); const hill = clamp((h - 3) / 12, 0, 1); const roll = hash01(seed, i, j, 603);
    const r = hash01(seed, i, j, 604); const yaw = hash01(seed, i, j, 605) * Math.PI * 2;
    if (h > 6 && deg >= 1 && deg <= 28 && w > 60) ridges.push([hash01(seed, i, j, 611), x, z]);
    if (w < S.reedWetM && h < 3) { // shallow bank: reed beds in natural patches, sparse tufts between them
      const bed = valueNoise(seed + 77, x / 60, z / 60) > 0.5; if (roll >= (bed ? S.reedP : 0.22)) continue;
      const n = bed ? 8 + Math.floor(r * 7) : 1 + Math.floor(r * 3); const R = bed ? 3.6 : 1.4; if (bed) st.reedBeds++;
      for (let k = 0; k < n; k++) { const a = hash01(seed, i, j, 620 + k) * Math.PI * 2, d = R * Math.sqrt(hash01(seed, i, j, 640 + k)); const t = hash01(seed, i, j, 660 + k);
        if (emit(x + Math.cos(a) * d, z + Math.sin(a) * d, 2, 0.78 + 0.55 * t, a * 3, [lerp(0.44, 0.56, t), lerp(0.49, 0.55, t), lerp(0.29, 0.33, t)])) st.reeds++; } // 1.1-1.9 m muted marsh-olive blades
      continue;
    }
    if (w < S.coastM) { // shoreline: multi-faceted boulder clusters, darker and cooler where wetter, often paired with low shrubs
      if (roll >= S.rockP) continue; const wet = 1 - w / S.coastM; const n = 1 + Math.floor(r * r * 3);
      for (let k = 0; k < n; k++) { const a = hash01(seed, i, j, 650 + k) * Math.PI * 2, d = k ? 0.9 + 1.4 * hash01(seed, i, j, 660 + k) : 0; const t = hash01(seed, i, j, 670 + k);
        if (emit(x + Math.cos(a) * d, z + Math.sin(a) * d, 0, (k ? 0.45 : 0.7) + 1.1 * t, yaw + k * 1.7, [lerp(0.64, 0.48, wet) - 0.04 * t, lerp(0.61, 0.50, wet) - 0.03 * t, lerp(0.56, 0.50, wet)])) st.rocks++; }
      if (hash01(seed, i, j, 675) < 0.6) ring(i, j, 760, x, z, 1 + Math.floor(hash01(seed, i, j, 676) * 2), 2.2, 3.6, 0.8, 0);
      continue;
    }
    const lush = clamp(1 - (w - S.coastM) / 300, 0, 1);
    const riparian = smoothstep(4, 8, w) * (1 - smoothstep(45, 60, w)); const gentle = smoothstep(4, 7, h) * (1 - smoothstep(18, 28, deg));
    // O1 wild forest: sweeping patches from the forest noise, fuller in river valleys and on gentle hills, thinning on steep ground
    const forest = smoothstep(WILD.edge0, WILD.edge1, forestN(x, z)) * (0.8 + 0.3 * Math.max(riparian, gentle)) * (1 - smoothstep(24, 32, deg));
    if (roll < forest * WILD.fillP) {
      // 1-4 trees per cell (more in the patch core) and fuller crowns in the core, so a patch closes into one canopy
      st.forestCells++; const tone = hash01(seed, i, j, 715); const n = 1 + (r < WILD.pairP * forest ? 1 : 0) + (r < 0.6 * WILD.pairP * forest ? 1 : 0) + (r < 0.3 * WILD.pairP * forest ? 1 : 0);
      for (let k = 0; k < n; k++) { const a = yaw + k * 2.39996, d = k ? 3.2 * Math.sqrt(k) + 1.6 * hash01(seed, i, j, 690 + k) : 0; const t = hash01(seed, i, j, 700 + k);
        const sp = pickSp(hash01(seed, i, j, 705 + k), hill, riparian, 0.012); const autumn = hash01(seed, i, j, 710 + k) < 0.05 + 0.08 * hill;
        wildTree(x + Math.cos(a) * d, z + Math.sin(a) * d, sp, ((sp === 5 ? 1.0 : 0.9) + 0.6 * t) * (0.95 + 0.5 * forest), a, t, lush, hill, tone, autumn); }
      if (hash01(seed, i, j, 716) < 0.2) ring(i, j, 720, x, z, 1, 3.4, 5.4, lush, hill); // understory shrub
      continue;
    }
    // meadow: grass tufts in loose clumps, then copses, lone trees and shrub clumps
    if (hash01(seed, i, j, 609) < WILD.grassP * (0.6 + 0.6 * lush) * (1 - hill * 0.5)) { const g = 1 + Math.floor(hash01(seed, i, j, 610) * 3);
      for (let k = 0; k < g; k++) { const a = hash01(seed, i, j, 780 + k) * Math.PI * 2, d = k ? 1.2 + 2.6 * hash01(seed, i, j, 790 + k) : 0; const t = hash01(seed, i, j, 800 + k);
        if (emit(x + Math.cos(a) * d + 3, z + Math.sin(a) * d - 2, 8, 0.8 + 0.7 * t, a, [lerp(0.60, 0.50, lush) + 0.06 * t + 0.05 * hill, 0.65 + 0.04 * t, 0.36 + 0.02 * t])) st.grass++; } }
    if (roll >= Math.max(S.groveP * 2.65, S.bushP + S.bushHillP * hill + 0.06, WILD.loneP)) continue; // cheap early-out before the woodland noise
    const wood = smoothstep(0.42, 0.72, lerpLat(latW, x, z));
    if (roll < S.groveP * (0.25 + 2.4 * wood * Math.max(riparian, gentle, 0.3))) { // meadow copse: 4-8 trees, phyllotaxis spacing, understory ring
      const n = 4 + Math.floor(r * 5); st.groves++; const tone = hash01(seed, i, j, 715); let R = 0;
      for (let k = 0; k < n; k++) { const a = yaw + k * 2.39996, d = k ? 3.4 * Math.sqrt(k + 0.3) + 1.2 * hash01(seed, i, j, 690 + k) : 0; R = Math.max(R, d); const t = hash01(seed, i, j, 700 + k);
        const autumn = hash01(seed, i, j, 710 + k) < 0.08 + 0.1 * hill; const sp = pickSp(hash01(seed, i, j, 730 + k), hill * 0.6, riparian, 0.1);
        wildTree(x + Math.cos(a) * d, z + Math.sin(a) * d, sp, (k < 2 ? 1.05 : 0.7) + 0.65 * t, a, t, lush, hill, tone, autumn); }
      ring(i, j, 720, x, z, 2 + Math.floor(hash01(seed, i, j, 716) * 3), R + 3, R + 6, lush, hill);
      continue;
    }
    if (roll < WILD.loneP && hash01(seed, i, j, 612) < 0.6) { // lone meadow tree: often a blossom tree, otherwise a spreading oak
      const t = hash01(seed, i, j, 613); wildTree(x, z, t < 0.45 ? 7 : 3, 1.0 + 0.5 * t, yaw, t, lush, hill, 0.5, false); continue; }
    if (roll >= S.bushP + S.bushHillP * hill + 0.06 * wood) continue; // hillside shrub clumps: two scales, drier and yellower uphill
    const small = hash01(seed, i, j, 606) < 0.45; const sc = small ? 0.55 + 0.5 * r : 1.0 + 1.4 * r;
    if (emit(x, z, 1, sc, yaw, shrubCol(lush, hill, 0))) st.bushes++;
    if (hash01(seed, i, j, 607) < 0.55) ring(i, j, 740, x, z, 1 + Math.floor(hash01(seed, i, j, 608) * 2), 1.6 + sc, 3.2 + sc, lush, hill);
  }
  // ridge windmills: the highest-ranked open-ridge candidates, kept apart so each reads as a landmark
  ridges.sort((a, b) => a[0] - b[0]); const mills = [];
  for (const [rk, x, z] of ridges) { if (mills.length >= S.windmillN) break; if (mills.some(m => Math.hypot(m[0] - x, m[1] - z) < 420)) continue;
    if (emit(x, z, 4, 1, rk * Math.PI * 2, [0.93, 0.91, 0.86])) { mills.push([x, z]); st.windmills++; } }
  st.maxSlopeDeg = +st.maxSlopeDeg.toFixed(2); return { sites: out.slice(0, on), stats: st };
}
