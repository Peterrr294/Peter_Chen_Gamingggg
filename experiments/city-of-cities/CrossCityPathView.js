import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

// TWIN-04 debug-only RoadGraph path view (render only, off by default). It draws, at a fixed screen width so it stays readable
// in an overview, what UrbanEncounter.path found on the real road graph: the route from the Manhattan root to the Fez root
// (every vertex is a real road centreline vertex of a route edge), the recorded cross-city joins, and the cross-city entry
// bridges. Nothing here is a road; it marks roads that exist.
//   yellow  route edges     magenta  recorded cross-city join     cyan  cross-city entry bridge (TWIN-04)
const COLOR = { route: 0xffd23f, join: 0xff3fd2, bridge: 0x3fe0ff };

export class CrossCityPathView {
  constructor(scene) { this.root = new THREE.Group(); this.root.name = 'TWIN-04 cross-city RoadGraph path'; this.root.visible = false; scene.add(this.root); this.materials = []; }

  // path: UrbanEncounter.path result (route = 'chunkId:nodeId'); edges: Map chunkId → [{ from, to, points, source }]; topOf(id) → overlay height;
  // joins: [{ x, z }] recorded cross-city join points.
  update(path, edges, topOf, joins, resolution) {
    this.root.traverse(o => o.geometry?.dispose()); this.materials.forEach(m => m.dispose()); this.root.clear(); this.materials = [];
    const material = (color, width) => { const m = new LineMaterial({ color, linewidth: width, depthTest: false, transparent: true, opacity: 0.95 }); m.resolution.copy(resolution); this.materials.push(m); return m; };
    const line = (points, y, color, width) => { if (points.length < 2) return; const g = new LineGeometry(); g.setPositions(points.flatMap(p => [p.x, y, p.z])); const l = new Line2(g, material(color, width)); l.computeLineDistances(); l.renderOrder = 30; this.root.add(l); };
    const route = path?.reachable ? path.route : [];
    for (let i = 1; i < route.length; i += 1) {
      const [ca, na] = route[i - 1].split(':'); const [cb, nb] = route[i].split(':');
      if (ca !== cb) continue; // a join between regions: marked below
      const e = (edges.get(ca) ?? []).find(x => (String(x.from) === na && String(x.to) === nb) || (String(x.from) === nb && String(x.to) === na));
      if (e) line(e.points, topOf(ca) + 40, COLOR.route, 5);
    }
    for (const [id, list] of edges) for (const e of list) if (e.source?.includes('TWIN-04')) line(e.points, topOf(id) + 50, COLOR.bridge, 9);
    if (joins.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(joins.flatMap(p => [p.x, (p.y ?? 0) + 60, p.z]), 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: COLOR.join, size: 18, sizeAttenuation: false, depthTest: false })); pts.renderOrder = 31; this.root.add(pts); this.materials.push(pts.material);
    }
  }

  setVisible(on) { this.root.visible = Boolean(on); }
}
