import * as THREE from 'three';

// TWIN-05 debug-only Zoning view (render only, off by default; ?world=twin&zoning=1). Each real parcel is drawn on the ground,
// coloured by one of its land-use decision values. Nothing here changes a parcel or a building.
//   landUse     urban (red) / low (amber) / productive (light green) / natural (dark green)
//   intensity   neighbouring development 0 → 1 (blue → yellow)
//   access      road access 0 → 1 (blue → yellow)
//   terrain     terrain suitability (slope) 0 → 1 (blue → yellow)
const CATEGORY = { urban: new THREE.Color('#d1495b'), low: new THREE.Color('#edae49'), productive: new THREE.Color('#b5d66a'), natural: new THREE.Color('#1f7a4d') };
const LOW = new THREE.Color('#2b4c9b'); const HIGH = new THREE.Color('#f6e05e');
export const ZONING_MODES = Object.freeze({ Off: 'off', 'Land use': 'landUse', 'Development intensity': 'intensity', 'Road access': 'access', 'Terrain suitability': 'terrain' });

// Parcel → its decision (the generator keys decisions by the parcel centroid, computed the same way).
const k2 = v => (+v.toFixed(2) + 0).toFixed(2); // two decimals; -0.00 and 0.00 are one key
export const centroidKey = polygon => `${k2(polygon.reduce((s, p) => s + p.x, 0) / polygon.length)},${k2(polygon.reduce((s, p) => s + p.z, 0) / polygon.length)}`;
export const decisionIndex = decisions => new Map((decisions ?? []).map(d => [`${k2(d.x)},${k2(d.z)}`, d]));

export class ZoningView {
  constructor(scene) { this.root = new THREE.Group(); this.root.name = 'TWIN-05 zoning debug'; this.root.visible = false; scene.add(this.root); this.data = new Map(); this.meshes = new Map(); this.mode = 'off'; }

  // One chunk: its parcels, the land-use decisions and a ground height function. Meshes are built only while a mode is on.
  add(chunkId, parcels, decisions, heightAt) { this.data.set(chunkId, { parcels, index: decisionIndex(decisions), heightAt }); if (this.mode !== 'off') this.build(chunkId); }
  remove(chunkId) { this.data.delete(chunkId); const m = this.meshes.get(chunkId); if (m) { m.geometry.dispose(); m.material.dispose(); m.removeFromParent(); this.meshes.delete(chunkId); } }
  clear() { for (const id of [...this.data.keys()]) this.remove(id); }

  build(chunkId) {
    const d = this.data.get(chunkId); if (!d || this.meshes.has(chunkId)) return;
    const pos = []; const values = { landUse: [], intensity: [], access: [], terrain: [] };
    for (const p of d.parcels) {
      const dec = d.index.get(centroidKey(p.polygon)); if (!dec || p.polygon.length < 3) continue;
      const tris = THREE.ShapeUtils.triangulateShape(p.polygon.map(q => new THREE.Vector2(q.x, q.z)), []);
      const cat = CATEGORY[dec.category]; const scalar = { intensity: dec.terms.intensity, access: dec.terms.access, terrain: dec.terms.terrain };
      for (const t of tris) for (const k of t) { const q = p.polygon[k]; pos.push(q.x, d.heightAt(q.x, q.z) + 1.2, q.z); values.landUse.push(cat.r, cat.g, cat.b); for (const m of ['intensity', 'access', 'terrain']) { const c = LOW.clone().lerp(HIGH, scalar[m]); values[m].push(c.r, c.g, c.b); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.userData.values = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, new Float32Array(v)]));
    g.setAttribute('color', new THREE.BufferAttribute(g.userData.values[this.mode === 'off' ? 'landUse' : this.mode].slice(), 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
    mesh.renderOrder = 12; this.root.add(mesh); this.meshes.set(chunkId, mesh);
  }

  setMode(mode) {
    this.mode = mode; this.root.visible = mode !== 'off'; if (mode === 'off') return;
    for (const id of this.data.keys()) this.build(id);
    for (const m of this.meshes.values()) { const a = m.geometry.getAttribute('color'); a.array.set(m.geometry.userData.values[mode]); a.needsUpdate = true; }
  }
}
