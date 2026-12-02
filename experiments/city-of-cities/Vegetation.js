// A City of Cities — TWIN-02 vegetation cover (render only; never part of the World State or any signature).
//
// Positions come from the world seed and world coordinates only: a world-aligned lattice (spacingM), jittered by a hash of
// (seed, lattice cell). A chunk owns the lattice points inside [min, max) of its square, so the cover continues across
// chunk edges and a reloaded chunk gets the same trees. Inputs are the chunk's own data: height, slope, water, roads
// (centrelines + width), building footprints and parcels (urban land).
//   riparian   within riparianM of water: dense broadleaf
//   woodland   slopes woodlandDeg[0]..[1]: sparse conifers
//   edge       open land within edgeM of parcels: low shrubs (city edge, open)
//   meadow     other open land: scattered single trees
//   bare       slopes above bareDeg: nothing
// Trees never stand on water, on a road corridor, in a building footprint or on a parcel.
import * as THREE from 'three';
import { waterDistance } from './TerrainLook.js';

export const VEGETATION_RULES = Object.freeze({ spacingM: 12, riparianM: 45, riparian: 0.6, woodlandDeg: [5, 22], woodland: 0.28, edgeM: 140, edge: 0.12, meadow: 0.03, bareDeg: 30, roadClearM: 2, maxPerChunk: 2600 });
const hash = (a, b, s) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

// Cells (field grid) covered by roads (with clearance), buildings and parcels.
function occupancy(fields, city, rules) {
  const { columns, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2; const n = fields.height.length;
  const road = new Uint8Array(n); const built = new Uint8Array(n); const urban = new Uint8Array(n);
  const cell = (x, z) => { const c = Math.round((x - x0) / spacing); const r = Math.round((z - z0) / spacing); return c < 0 || r < 0 || c >= columns || r >= columns ? -1 : r * columns + c; };
  for (const e of city.network.edges) { if (e.kind === 'canal') continue; const rad = (e.width ?? 6) / 2 + rules.roadClearM; const rc = Math.ceil(rad / spacing);
    for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / spacing));
      for (let s = 0; s <= steps; s += 1) { const x = a.x + (b.x - a.x) * s / steps; const z = a.z + (b.z - a.z) * s / steps; for (let dr = -rc; dr <= rc; dr += 1) for (let dc = -rc; dc <= rc; dc += 1) { if (Math.hypot(dr, dc) * spacing > rad + spacing / 2) continue; const i = cell(x + dc * spacing, z + dr * spacing); if (i >= 0) road[i] = 1; } } } }
  const fill = (poly, arr, pad = 0) => { const xs = poly.map(p => p.x); const zs = poly.map(p => p.z); for (let z = Math.min(...zs) - pad; z <= Math.max(...zs) + pad; z += spacing) for (let x = Math.min(...xs) - pad; x <= Math.max(...xs) + pad; x += spacing) { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > z) !== (poly[j].z > z) && x < ((poly[j].x - poly[i].x) * (z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) inside = true !== inside; if (inside || pad) { const i = cell(x, z); if (i >= 0 && (inside || pad)) arr[i] = 1; } } };
  for (const p of city.parcels?.parcels ?? []) if (p.polygon?.length) fill(p.polygon, urban);
  for (const b of city.buildings?.buildings ?? []) fill(b.footprint.polygon, built, spacing);
  return { road, built, urban };
}
function urbanDistance(fields, urban, capM) {
  const { columns, spacing } = fields.grid; const n = urban.length; const cap = Math.ceil(capM / spacing); const d = new Int16Array(n).fill(cap + 1); const q = new Int32Array(n); let h = 0; let t = 0;
  for (let i = 0; i < n; i += 1) if (urban[i]) { d[i] = 0; q[t++] = i; }
  while (h < t) { const i = q[h++]; if (d[i] >= cap) continue; const r = Math.floor(i / columns); const c = i % columns; for (const j of [c > 0 ? i - 1 : -1, c < columns - 1 ? i + 1 : -1, r > 0 ? i - columns : -1, r < columns - 1 ? i + columns : -1]) if (j >= 0 && d[j] > d[i] + 1) { d[j] = d[i] + 1; q[t++] = j; } }
  return i => d[i] * spacing;
}

// Pure: the vegetation of one chunk. layers = { terrain: { fields }, city: { network, parcels, buildings } }.
export function vegetationOf(worldSeed, layers, rules = VEGETATION_RULES) {
  const { fields } = layers.terrain; const { columns, spacing, size, originX, originZ } = fields.grid; const x0 = originX - size / 2; const z0 = originZ - size / 2;
  const occ = occupancy(fields, layers.city, rules); const dw = waterDistance(fields, rules.riparianM); const du = urbanDistance(fields, occ.urban, rules.edgeM);
  const seed = (worldSeed * 2654435761) | 0; const S = rules.spacingM; const items = [];
  const at = (x, z) => { const fx = Math.min(columns - 1.001, Math.max(0, (x - x0) / spacing)); const fz = Math.min(columns - 1.001, Math.max(0, (z - z0) / spacing)); const c = Math.floor(fx); const r = Math.floor(fz); const tx = fx - c; const tz = fz - r; const g = (rr, cc) => fields.height[rr * columns + cc]; return { i: Math.round(fz) * columns + Math.round(fx), y: (g(r, c) * (1 - tx) + g(r, c + 1) * tx) * (1 - tz) + (g(r + 1, c) * (1 - tx) + g(r + 1, c + 1) * tx) * tz }; };
  for (let gz = Math.ceil(z0 / S); gz * S < z0 + size; gz += 1) for (let gx = Math.ceil(x0 / S); gx * S < x0 + size; gx += 1) {
    const x = gx * S + (hash(gx, gz, seed) - 0.5) * 0.8 * S; const z = gz * S + (hash(gz, gx, seed ^ 0x9e37) - 0.5) * 0.8 * S;
    if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
    const { i, y } = at(x, z); if (fields.waterMask[i] || occ.road[i] || occ.built[i] || occ.urban[i]) continue;
    const slope = fields.slope[i]; if (slope > rules.bareDeg) continue;
    const w = dw(i); const u = du(i);
    const kind = w < rules.riparianM ? 'riparian' : slope >= rules.woodlandDeg[0] && slope <= rules.woodlandDeg[1] ? 'woodland' : u <= rules.edgeM ? 'edge' : 'meadow';
    const p = kind === 'riparian' ? rules.riparian * (1 - 0.5 * w / rules.riparianM) : rules[kind];
    const roll = hash(gx * 7 + 3, gz * 13 + 5, seed ^ 0x51ed); if (roll >= p) continue;
    items.push({ x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), kind, scale: +(0.75 + 0.5 * hash(gz + 11, gx - 7, seed)).toFixed(3), rot: +(hash(gx - 3, gz + 9, seed) * Math.PI * 2).toFixed(3), key: roll });
  }
  // Budget: keep the lowest rolls (deterministic) when a chunk exceeds maxPerChunk.
  const kept = items.length > rules.maxPerChunk ? [...items].sort((a, b) => a.key - b.key).slice(0, rules.maxPerChunk) : items;
  const counts = {}; for (const t of kept) counts[t.kind] = (counts[t.kind] ?? 0) + 1;
  return { items: kept.map(({ key, ...t }) => t), counts, capped: items.length > rules.maxPerChunk ? items.length - rules.maxPerChunk : 0 };
}

// Instanced view: one InstancedMesh per kind per chunk.
const GEOMETRY = (() => {
  const merge = parts => { const g = new THREE.BufferGeometry(); const pos = []; const nor = []; const idx = []; let off = 0; for (const p of parts) { const q = p.index ? p.toNonIndexed() : p; q.computeVertexNormals(); pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i += 1) idx.push(off + i); off += q.attributes.position.count; } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; };
  const trunk = (h, r) => new THREE.CylinderGeometry(r * 0.7, r, h, 5).translate(0, h / 2, 0);
  return {
    riparian: merge([trunk(4, 0.35), new THREE.IcosahedronGeometry(4.2, 0).translate(0, 6.5, 0)]),
    woodland: merge([trunk(3, 0.3), new THREE.ConeGeometry(3, 9, 6).translate(0, 7.5, 0)]),
    edge: merge([new THREE.IcosahedronGeometry(1.6, 0).translate(0, 1.2, 0)]),
    meadow: merge([trunk(4, 0.35), new THREE.IcosahedronGeometry(3.6, 0).translate(0, 6, 0)]),
  };
})();
const MATERIAL = { riparian: '#3f7a46', woodland: '#2f5e3c', edge: '#7b9a52', meadow: '#4f8a4a' };
export class VegetationView {
  constructor(scene) { this.root = new THREE.Group(); this.root.name = 'TWIN-02 vegetation (render only)'; scene.add(this.root); this.byChunk = new Map(); this.materials = Object.fromEntries(Object.entries(MATERIAL).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0, flatShading: true })])); }
  add(chunkId, veg) {
    this.remove(chunkId); const group = new THREE.Group(); const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const up = new THREE.Vector3(0, 1, 0); const v = new THREE.Vector3(); const sc = new THREE.Vector3(); const tint = new THREE.Color();
    for (const kind of Object.keys(GEOMETRY)) { const list = veg.items.filter(t => t.kind === kind); if (!list.length) continue; const mesh = new THREE.InstancedMesh(GEOMETRY[kind], this.materials[kind], list.length);
      list.forEach((t, i) => { q.setFromAxisAngle(up, t.rot); v.set(t.x, t.y - 0.3, t.z); sc.setScalar(t.scale); m.compose(v, q, sc); mesh.setMatrixAt(i, m); tint.setScalar(0.85 + 0.3 * ((t.scale - 0.75) / 0.5)); mesh.setColorAt(i, tint); });
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.raycast = () => {}; group.add(mesh); }
    this.root.add(group); this.byChunk.set(chunkId, { group, veg });
  }
  remove(chunkId) { const e = this.byChunk.get(chunkId); if (!e) return; e.group.children.forEach(m => m.dispose?.()); e.group.removeFromParent(); this.byChunk.delete(chunkId); }
  clear() { for (const id of [...this.byChunk.keys()]) this.remove(id); }
  stats() { let n = 0; const byKind = {}; let h = 0; for (const [id, { veg }] of [...this.byChunk].sort(([a], [b]) => a.localeCompare(b))) for (const t of veg.items) { n += 1; byKind[t.kind] = (byKind[t.kind] ?? 0) + 1; h = (Math.imul(h, 31) + Math.round(t.x * 10) * 7 + Math.round(t.z * 10) * 13 + id.length) | 0; } return { instances: n, byKind, hash: h >>> 0, chunks: this.byChunk.size }; }
}
