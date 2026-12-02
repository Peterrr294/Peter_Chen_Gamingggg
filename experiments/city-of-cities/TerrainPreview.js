// A City of Cities — ORIGIN-01 surrounding terrain preview (render only; never part of the World State).
//
// The committed world is the set of generated chunks. Around it, the same continuous world terrain function
// (p00b-road-front/environment.js, the one every committed chunk samples) is drawn for the cells within RINGS cells of
// the committed world, so the view does not end in black right angles. It is not growth:
//   - natural terrain only (land / steep / water colours): no road, parcel or building, no chunk record, no signature;
//   - muted, and faded out (vertex alpha) with distance from the committed world, so it reads as "not grown yet" and has no
//     visible outer edge (a colour fade toward the background stays visible under the scene lights);
//   - rebuilt from the committed cells after every step; a cell that becomes committed drops its preview mesh.
import * as THREE from 'three';
import { createEnvironment } from '../p00b-road-front/environment.js';

const RINGS = 2; // preview depth in cells around the committed world
const SEGMENTS = 64; // 16 m vertex spacing (committed chunks use 4 m)
const LAND = new THREE.Color('#63b477'); const STEEP = new THREE.Color('#8d775d'); const WATER = new THREE.Color('#2c7fa8'); const MUTE = new THREE.Color('#7d8a84');

export class TerrainPreview {
  constructor(scene, chunkSize, background = 0x081014) {
    this.root = new THREE.Group(); this.root.name = 'ORIGIN-01 terrain preview (not committed)'; scene.add(this.root);
    this.size = chunkSize; this.bg = new THREE.Color(background); this.meshes = new Map(); this.env = null; this.seed = null;
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, metalness: 0 });
  }
  clear() { for (const m of this.meshes.values()) { m.geometry.dispose(); m.removeFromParent(); } this.meshes.clear(); }
  // committed: [{ gx, gy }] of generated chunks. Returns the previewed cells.
  update(worldSeed, committed, visible = true) {
    this.root.visible = visible;
    if (this.seed !== worldSeed) { this.clear(); this.env = createEnvironment(worldSeed); this.seed = worldSeed; }
    const key = (x, y) => `${x},${y}`; const own = new Set(committed.map(c => key(c.gx, c.gy)));
    const want = new Map();
    for (const c of committed) for (let dy = -RINGS; dy <= RINGS; dy += 1) for (let dx = -RINGS; dx <= RINGS; dx += 1) { const k = key(c.gx + dx, c.gy + dy); if (!own.has(k)) want.set(k, { gx: c.gx + dx, gy: c.gy + dy }); }
    for (const [k, m] of this.meshes) if (!want.has(k)) { m.geometry.dispose(); m.removeFromParent(); this.meshes.delete(k); }
    for (const [k, cell] of want) if (!this.meshes.has(k)) this.meshes.set(k, this.build(cell));
    // Fade by distance to the nearest committed chunk square (0 at a shared edge, 1 at RINGS cells).
    const h = this.size / 2; const fade = (x, z) => { let d = Infinity; for (const c of committed) { const dx = Math.max(0, Math.abs(x - c.gx * this.size) - h); const dz = Math.max(0, Math.abs(z - c.gy * this.size) - h); d = Math.min(d, Math.hypot(dx, dz)); } return Math.min(1, d / (RINGS * this.size)); };
    for (const m of this.meshes.values()) {
      const pos = m.geometry.attributes.position; const col = m.geometry.attributes.color;
      for (let i = 0; i < pos.count; i += 1) { const f = fade(pos.getX(i) + m.position.x, pos.getZ(i) + m.position.z); col.setW(i, 0.85 * (1 - f) ** 1.5); }
      col.needsUpdate = true;
    }
    return [...want.values()];
  }
  build({ gx, gy }) {
    const geo = new THREE.PlaneGeometry(this.size, this.size, SEGMENTS, SEGMENTS); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position; const base = new Float32Array(pos.count * 3); const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const s = this.env.sample(gx * this.size + pos.getX(i), gy * this.size + pos.getZ(i));
      pos.setY(i, s.water ? s.elevation + 1 : s.elevation);
      c.copy(s.water ? WATER : s.slopeDeg > 15 ? STEEP : LAND).lerp(MUTE, 0.35); base.set([c.r, c.g, c.b], i * 3);
    }
    const rgba = new Float32Array(pos.count * 4); for (let i = 0; i < pos.count; i += 1) rgba.set([base[i * 3], base[i * 3 + 1], base[i * 3 + 2], 1], i * 4);
    geo.setAttribute('color', new THREE.BufferAttribute(rgba, 4)); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.material); mesh.position.set(gx * this.size, 0, gy * this.size); mesh.userData = { base, preview: true, gx, gy };
    this.root.add(mesh); return mesh;
  }
}
