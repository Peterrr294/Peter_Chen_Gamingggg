// HYBRID-10 Desktop 3D urban massing: an alternate VIEW of the same generated city (no generation, no editing).
//
// Geometry adapter (authoritative data → meshes; nothing is rebuilt or re-cut):
//   buildings     render.buildings: the generator's footprint polygon, extruded from its ground-floor level `base`
//                 (BuildingGenerator baseElevation = highest ground under the footprint) by its real `height`
//                 (floors × the DNA rule's floor height). The plinth below the base (ground under the footprint) is drawn
//                 down to the lowest terrain sample of the footprint so the mass meets the ground.
//   terrain       state.terrain.height (the cell's height field, same grid as the generator)
//   water         the SAME filled water polygons the 2D map draws (regions .water.polys: phi_total contours, canal included),
//                 at the river's waterSurface (median of the nearest wet cells) where a river cell is near. The designer canal K1 is NOT excavated in the
//                 authoritative terrain: its water is drawn at ground level (+0.05 m) and labelled as such.
//   roads         render.edges centrelines and widths, draped on the terrain (+0.25 m); road elevations are not modelled.
//   bridges       render.edges bridgeCandidate decks (2D position real); the deck height is NOT modelled: drawn as a straight
//                 line between the two landing ground heights + 1.5 m (inferred, labelled).
//   open space    render.openSpaces (HYBRID-08 Waterfront Commons polygons), +0.3 m.
// Coordinates: three.x = world x − ox, three.z = world z − oz (study-area centre as origin), three.y = elevation.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const MASSING_RULES = Object.freeze({ roadLift: 0.25, openLift: 0.3, canalLift: 0.05, bridgeDeckLift: 1.5, cacheSize: 6 });
const R = MASSING_RULES;
const signed = p => { let s = 0; for (let i = 0; i < p.length; i += 1) { const a = p[i]; const b = p[(i + 1) % p.length]; s += a.x * b.z - b.x * a.z; } return s / 2; };
const inPoly = (p, poly) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) if ((poly[i].z > p.z) !== (poly[j].z > p.z) && p.x < ((poly[j].x - poly[i].x) * (p.z - poly[i].z)) / (poly[j].z - poly[i].z) + poly[i].x) ins = !ins; return ins; };
export const polyKey = poly => poly.map(p => `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`).join('|');

// Bilinear sampler of a cell field (height or waterSurface) in world coordinates.
export function fieldSampler(terrain, array) {
  const g = terrain.grid; const n = g.columns; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2; const sp = g.spacing;
  return (x, z) => { const gx = Math.min(n - 1, Math.max(0, (x - x0) / sp)); const gz = Math.min(n - 1, Math.max(0, (z - z0) / sp)); const c0 = Math.min(n - 2, Math.floor(gx)); const r0 = Math.min(n - 2, Math.floor(gz)); const tx = gx - c0; const tz = gz - r0; const a = k => array[k]; const v00 = a(r0 * n + c0); const v01 = a(r0 * n + c0 + 1); const v10 = a((r0 + 1) * n + c0); const v11 = a((r0 + 1) * n + c0 + 1); return (v00 * (1 - tx) + v01 * tx) * (1 - tz) + (v10 * (1 - tx) + v11 * tx) * tz; };
}

// Builds the mesh group of one generated city. Returns { group, records, stats } (records: what each mesh represents).
export function buildCityMeshes(result, terrain, regions, { origin, colorMode = 'zone', dnaWeightOf = null, reference = null } = {}) {
  const t0 = performance.now(); const ox = origin.x; const oz = origin.z; const H = fieldSampler(terrain, terrain.height);
  // river water level: waterSurface exists only on wet cells (1 m above the bed); nearest wet cell within 2 cells
  const WSnear = (() => { const ws = terrain.waterSurface; if (!ws) return () => NaN; const g = terrain.grid; const n = g.columns; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2; return (x, z) => { const c = Math.round((x - x0) / g.spacing); const r = Math.round((z - z0) / g.spacing); for (let d = 0; d <= 2; d += 1) for (let i = -d; i <= d; i += 1) for (let j = -d; j <= d; j += 1) { const cc = c + i; const rr = r + j; if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue; const v = ws[rr * n + cc]; if (Number.isFinite(v)) return v; } return NaN; }; })();
  const group = new THREE.Group(); const records = { buildings: [], roads: 0, bridges: [], water: { polygons: 0, areaM2: 0, triangles: 0, notExcavatedVertices: 0 }, open: 0, removedGhosts: 0 };
  const R3 = result.render;
  // ---- buildings (one merged BufferGeometry with vertex colours) ----
  const pos = []; const col = []; const line = [];
  const refKeys = reference ? new Set(reference.render.buildings.map(b => polyKey(b.polygon))) : null;
  const refHeight = reference ? new Map(reference.render.buildings.map(b => [polyKey(b.polygon), b.height])) : null;
  const colorOf = b => {
    if (refKeys) { const k = polyKey(b.polygon); if (!refKeys.has(k)) return [0.18, 0.62, 0.33]; if (Math.abs(refHeight.get(k) - b.height) > 0.01) return [0.88, 0.6, 0.12]; return [0.74, 0.74, 0.72]; }
    const t = Math.min(1, b.height / 90);
    if (colorMode === 'landuse') return b.program === 'M' ? [0.56, 0.27, 0.68] : b.program === 'R' ? [0.84, 0.63, 0.2] : [0.72, 0.71, 0.68];
    if (colorMode === 'dna' && dnaWeightOf) { const w = dnaWeightOf(b); return [0.88 + (0.18 - 0.88) * w, 0.52 + (0.37 - 0.52) * w, 0.11 + (0.75 - 0.11) * w]; }
    if (colorMode === 'height') return [0.95 - 0.6 * t, 0.93 - 0.55 * t, 0.88 - 0.35 * t];
    return b.zone === 'manhattan' ? [0.62 - 0.3 * t, 0.66 - 0.3 * t, 0.74 - 0.25 * t] : [0.83 - 0.15 * t, 0.68 - 0.15 * t, 0.55 - 0.12 * t];
  };
  const pushTri = (a, b, c, rgb) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i += 1) col.push(rgb[0], rgb[1], rgb[2]); };
  for (const b of R3.buildings) {
    let ring = b.polygon.map(p => ({ x: p.x, z: p.z })); if (signed(ring) < 0) ring = ring.slice().reverse();
    const base = b.base ?? Math.max(...ring.map(p => H(p.x, p.z))); const top = base + b.height; const low = Math.min(base, ...ring.map(p => H(p.x, p.z)));
    const rgb = colorOf(b); const shade = k => rgb.map(c => c * k);
    const tris = THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(p.x - ox, p.z - oz)), []);
    for (const [i, j, k] of tris) pushTri([ring[i].x - ox, top, ring[i].z - oz], [ring[k].x - ox, top, ring[k].z - oz], [ring[j].x - ox, top, ring[j].z - oz], rgb);
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i]; const c = ring[(i + 1) % ring.length]; const nx = c.z - a.z; const nz = -(c.x - a.x); const L = Math.hypot(nx, nz) || 1; const lit = 0.72 + 0.22 * ((nx / L) * 0.5 + (nz / L) * 0.85);
      const s = shade(lit); const A0 = [a.x - ox, low, a.z - oz]; const A1 = [a.x - ox, top, a.z - oz]; const C0 = [c.x - ox, low, c.z - oz]; const C1 = [c.x - ox, top, c.z - oz];
      pushTri(A0, C0, C1, s); pushTri(A0, C1, A1, s); line.push(a.x - ox, top, a.z - oz, c.x - ox, top, c.z - oz);
    }
    records.buildings.push({ parcelId: b.parcelId, base: +base.toFixed(2), top: +top.toFixed(2), height: b.height, vertices: ring.length, key: polyKey(b.polygon) });
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bg.computeVertexNormals();
  const bm = new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ vertexColors: true })); bm.name = 'buildings'; group.add(bm);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)); const lm = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x24252a, transparent: true, opacity: 0.35 })); lm.name = 'roofEdges'; group.add(lm);
  // removed buildings (compare against a reference): translucent red ghosts
  if (reference) { const cur = new Set(R3.buildings.map(b => polyKey(b.polygon))); const gp = []; for (const b of reference.render.buildings) { if (cur.has(polyKey(b.polygon))) continue; let ring = b.polygon; if (signed(ring) < 0) ring = ring.slice().reverse(); const base = b.base ?? H(ring[0].x, ring[0].z); const top = base + b.height; for (let i = 0; i < ring.length; i += 1) { const a = ring[i]; const c = ring[(i + 1) % ring.length]; gp.push(a.x - ox, base, a.z - oz, c.x - ox, base, c.z - oz, c.x - ox, top, c.z - oz, a.x - ox, base, a.z - oz, c.x - ox, top, c.z - oz, a.x - ox, top, a.z - oz); } records.removedGhosts += 1; } if (gp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xd0312d, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })); m.name = 'removedGhosts'; group.add(m); } }
  // ---- water: the 2D fill polygons, outer rings with their holes ----
  const W = regions?.water?.polys ?? [];
  const rings = W.filter(p => p.length >= 3).map(p => ({ p, a: signed(p) }));
  const big = Math.sign(rings.reduce((s, r) => (Math.abs(r.a) > Math.abs(s) ? r.a : s), 0)) || 1; // orientation of outer rings = that of the largest ring
  const outers = rings.filter(r => Math.sign(r.a) === big); const holes = rings.filter(r => Math.sign(r.a) !== big);
  const wp = []; const wc = [];
  for (const o of outers) {
    const hs = holes.filter(h => inPoly(h.p[0], o.p)).map(h => h.p);
    const v = [o.p, ...hs].map(ring => ring.map(q => new THREE.Vector2(q.x - ox, q.z - oz)));
    const flat = [o.p, ...hs].flat(); const tris = THREE.ShapeUtils.triangulateShape(v[0], v.slice(1));
    // one flat level per water polygon: the median river surface of its vertices' nearest wet cells; a polygon without any
    // river cell is designer-canal water on unexcavated terrain → drawn at ground level (+canalLift) and counted
    const lv = flat.map(q => WSnear(q.x, q.z)).filter(Number.isFinite).sort((a, b) => a - b); const level = lv.length ? lv[lv.length >> 1] : null;
    // per vertex: river level where a river cell is near; otherwise designer-canal water on unexcavated ground (counted)
    let dry = 0; const ys = flat.map(q => { if (level !== null && Number.isFinite(WSnear(q.x, q.z))) return level; dry += 1; return H(q.x, q.z) + R.canalLift; });
    if (dry) { records.water.notExcavatedVertices += dry; records.water.notExcavatedPolygons = (records.water.notExcavatedPolygons ?? 0) + 1; }
    for (const [i, j, k] of tris) { for (const n of [i, k, j]) { wp.push(flat[n].x - ox, ys[n], flat[n].z - oz); wc.push(0.55, 0.71, 0.8); } }
    for (const [i, j, k] of tris) records.water.triAreaM2 = (records.water.triAreaM2 ?? 0) + Math.abs((flat[j].x - flat[i].x) * (flat[k].z - flat[i].z) - (flat[k].x - flat[i].x) * (flat[j].z - flat[i].z)) / 2;
    records.water.polygons += 1; records.water.areaM2 += Math.abs(o.a) - hs.reduce((s, h) => s + Math.abs(signed(h)), 0); records.water.triangles += tris.length;
  }
  if (wp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); m.name = 'water'; group.add(m); }
  records.water.areaM2 = Math.round(records.water.areaM2); records.water.triAreaM2 = Math.round(records.water.triAreaM2 ?? 0);
  // ---- roads and bridges: ribbons from the real centrelines and widths ----
  const rp = []; const rc = []; const ROADC = { main: [0.12, 0.12, 0.14], grid: [0.3, 0.4, 0.55], venice: [0.6, 0.47, 0.3], crossing: [0.48, 0.31, 0.63] };
  const ribbon = (pts, w, yOf, rgb) => { for (let i = 1; i < pts.length; i += 1) { const a = pts[i - 1]; const b = pts[i]; const dx = b.x - a.x; const dz = b.z - a.z; const L = Math.hypot(dx, dz); if (L < 1e-6) continue; const nx = (-dz / L) * w / 2; const nz = (dx / L) * w / 2; const ya = yOf(a, i - 1); const yb = yOf(b, i); const A = [a.x + nx - ox, ya, a.z + nz - oz]; const B = [a.x - nx - ox, ya, a.z - nz - oz]; const C = [b.x - nx - ox, yb, b.z - nz - oz]; const D = [b.x + nx - ox, yb, b.z + nz - oz]; rp.push(...A, ...B, ...C, ...A, ...C, ...D); for (let k = 0; k < 6; k += 1) rc.push(...rgb); } };
  for (const e of R3.edges) {
    if (e.kind === 'canal') continue;
    if (e.kind === 'bridgeCandidate') {
      const a = e.points[0]; const b = e.points.at(-1); const ya = H(a.x, a.z) + R.bridgeDeckLift; const yb = H(b.x, b.z) + R.bridgeDeckLift; const tot = e.points.reduce((s, p, i) => (i ? s + Math.hypot(p.x - e.points[i - 1].x, p.z - e.points[i - 1].z) : 0), 0) || 1; let acc = 0; const ys = e.points.map((p, i) => { if (i) acc += Math.hypot(p.x - e.points[i - 1].x, p.z - e.points[i - 1].z); return ya + (yb - ya) * (acc / tot); });
      ribbon(e.points, Math.max(4, e.width ?? 6), (p, i) => ys[i], [0.88, 0.52, 0.11]); records.bridges.push({ from: a, to: b, deckY: [+ya.toFixed(2), +yb.toFixed(2)], inferred: true });
    } else { ribbon(e.points, e.width ?? 6, p => H(p.x, p.z) + R.roadLift, ROADC[e.origin] ?? ROADC.venice); records.roads += 1; }
  }
  if (rp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); m.name = 'roads'; group.add(m); }
  // ---- open space (Waterfront Commons) ----
  const op = [];
  for (const o of R3.openSpaces ?? []) { let ring = o.polygon; if (signed(ring) < 0) ring = ring.slice().reverse(); const tris = THREE.ShapeUtils.triangulateShape(ring.map(q => new THREE.Vector2(q.x - ox, q.z - oz)), []); for (const [i, j, k] of tris) for (const n of [i, k, j]) op.push(ring[n].x - ox, H(ring[n].x, ring[n].z) + R.openLift, ring[n].z - oz); records.open += 1; }
  if (op.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(op, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x2e9e5b, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); m.name = 'openSpace'; group.add(m); }
  return { group, records, stats: { buildings: R3.buildings.length, buildingTriangles: pos.length / 9, roads: records.roads, bridges: records.bridges.length, water: records.water, open: records.open, ms: Math.round(performance.now() - t0) } };
}

// Terrain mesh of the whole cell (built once).
export function buildTerrainMesh(terrain, origin) {
  const g = terrain.grid; const n = g.columns; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2; const sp = g.spacing;
  const geo = new THREE.BufferGeometry(); const p = new Float32Array(n * n * 3); const c = new Float32Array(n * n * 3); const idx = [];
  for (let r = 0; r < n; r += 1) for (let k = 0; k < n; k += 1) { const i = r * n + k; p[i * 3] = x0 + k * sp - origin.x; p[i * 3 + 1] = terrain.height[i]; p[i * 3 + 2] = z0 + r * sp - origin.z; const s = Math.min(1, (terrain.slope?.[i] ?? 0) / 25); c[i * 3] = 0.9 - 0.18 * s; c[i * 3 + 1] = 0.88 - 0.14 * s; c[i * 3 + 2] = 0.82 - 0.16 * s; }
  for (let r = 0; r < n - 1; r += 1) for (let k = 0; k < n - 1; k += 1) { const a = r * n + k; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); m.name = 'terrain'; return m;
}

// A frame (study area or cell) draped on the terrain.
function frameLine(win, terrain, origin, color) {
  const H = fieldSampler(terrain, terrain.height); const pts = []; const c = [[win.minX, win.minZ], [win.maxX, win.minZ], [win.maxX, win.maxZ], [win.minX, win.maxZ], [win.minX, win.minZ]];
  for (let i = 1; i < c.length; i += 1) { const [ax, az] = c[i - 1]; const [bx, bz] = c[i]; const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4); for (let k = 0; k < n; k += 1) { const x = ax + ((bx - ax) * k) / n; const z = az + ((bz - az) * k) / n; pts.push(new THREE.Vector3(x - origin.x, H(x, z) + 0.6, z - origin.z)); } }
  pts.push(pts[0].clone()); const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color })); return l;
}

// The view: renderer + orthographic axonometric camera + orbit controls + a small cache of city meshes.
export function createMassingView(container, { terrain, studyWin, cellWin }) {
  const origin = { x: (studyWin.minX + studyWin.maxX) / 2, z: (studyWin.minZ + studyWin.maxZ) / 2 };
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setClearColor(0xf1eee8);
  container.appendChild(renderer.domElement); renderer.domElement.className = 'massing';
  const scene = new THREE.Scene(); scene.add(new THREE.AmbientLight(0xffffff, 0.62)); const sun = new THREE.DirectionalLight(0xffffff, 0.95); sun.position.set(-300, 600, 400); scene.add(sun);
  const terrainMesh = buildTerrainMesh(terrain, origin); scene.add(terrainMesh);
  scene.add(frameLine(studyWin, terrain, origin, 0x1d1e22)); scene.add(frameLine(cellWin, terrain, origin, 0x9a958a));
  const camera = new THREE.OrthographicCamera(-300, 300, 300, -300, -5000, 5000); const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false; controls.screenSpacePanning = true; controls.maxPolarAngle = Math.PI * 0.47; controls.minZoom = 0.3; controls.maxZoom = 12;
  const groundY = (() => { const g = terrain.grid; let s = 0; for (const h of terrain.height) s += h; return s / terrain.height.length; })();
  const cache = new Map(); let current = null; let frames = 0; let raf = 0; let active = false; const st = { lastBuildMs: null, cacheHits: 0, builds: 0, disposed: 0 };
  const fit = (which = 'study', keepAngle = false) => {
    const w = which === 'cell' ? cellWin : studyWin; const span = Math.max(w.maxX - w.minX, w.maxZ - w.minZ) * 0.62; const rect = container.getBoundingClientRect(); const asp = rect.width / Math.max(1, rect.height);
    camera.left = -span * asp; camera.right = span * asp; camera.top = span; camera.bottom = -span; camera.zoom = 1;
    const target = new THREE.Vector3((w.minX + w.maxX) / 2 - origin.x, groundY, (w.minZ + w.maxZ) / 2 - origin.z);
    if (!keepAngle) camera.position.set(target.x - 700, target.y + 760, target.z + 700); else camera.position.copy(target).add(camera.position.clone().sub(controls.target));
    controls.target.copy(target); camera.updateProjectionMatrix(); controls.update(); render();
  };
  const render = () => { renderer.render(scene, camera); frames += 1; };
  const resize = () => { const r = container.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); renderer.domElement.style.width = `${r.width}px`; renderer.domElement.style.height = `${r.height}px`; const asp = r.width / Math.max(1, r.height); const h = camera.top; camera.left = -h * asp; camera.right = h * asp; camera.updateProjectionMatrix(); render(); };
  controls.addEventListener('change', render);
  const dispose = g => { g.traverse(o => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); st.disposed += 1; };
  // show one generated city (cached by key: signatures + colour mode + reference)
  const show = (result, regions, key, opts) => {
    let e = cache.get(key);
    if (!e) { const t = performance.now(); e = buildCityMeshes(result, terrain, regions, { origin, ...opts }); e.ms = Math.round(performance.now() - t); cache.set(key, e); st.builds += 1; st.lastBuildMs = e.ms; while (cache.size > R.cacheSize) { const [k, old] = cache.entries().next().value; if (old === current) break; cache.delete(k); dispose(old.group); } }
    else { st.cacheHits += 1; cache.delete(key); cache.set(key, e); }
    if (current && current !== e) scene.remove(current.group); scene.add(e.group); current = e; render(); return e;
  };
  return {
    show, fit, resize, render, controls, camera, renderer,
    setActive: on => { active = on; renderer.domElement.style.display = on ? 'block' : 'none'; if (on) { resize(); } },
    cameraState: () => ({ position: camera.position.toArray().map(v => +v.toFixed(3)), target: controls.target.toArray().map(v => +v.toFixed(3)), zoom: +camera.zoom.toFixed(4), frustum: [camera.left, camera.right, camera.top, camera.bottom].map(v => +v.toFixed(2)) }),
    setCameraState: s => { camera.position.fromArray(s.position); controls.target.fromArray(s.target); camera.zoom = s.zoom; camera.updateProjectionMatrix(); controls.update(); render(); },
    measureFps: (ms = 1500) => new Promise(res => { let n = 0; const t0 = performance.now(); const Y = new THREE.Vector3(0, 1, 0); const step = () => { const off = camera.position.clone().sub(controls.target).applyAxisAngle(Y, 0.01); camera.position.copy(controls.target).add(off); camera.lookAt(controls.target); render(); n += 1; if (performance.now() - t0 < ms) requestAnimationFrame(step); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); }; requestAnimationFrame(step); }),
    stats: () => ({ ...st, cached: cache.size, frames, memory: { ...renderer.info.memory }, triangles: renderer.info.render.triangles, current: current ? current.stats : null }),
    // camera preset: look at world (x, z) from azimuth azDeg (0 = from the south, 90 = from the east) and elevation elevDeg
    lookAt: (x, z, { zoom = 1, azDeg = 315, elevDeg = 45 } = {}) => { const t = new THREE.Vector3(x - origin.x, groundY, z - origin.z); const a = (azDeg * Math.PI) / 180; const e = (elevDeg * Math.PI) / 180; const d = 1000; camera.position.set(t.x + Math.sin(a) * Math.cos(e) * d, t.y + Math.sin(e) * d, t.z + Math.cos(a) * Math.cos(e) * d); controls.target.copy(t); camera.zoom = zoom; camera.updateProjectionMatrix(); controls.update(); render(); },
    current: () => current,
    origin,
  };
}
