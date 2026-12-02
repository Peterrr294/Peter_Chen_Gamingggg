// CITY-02F City and Explore views (render only). A Three.js layer over the World View map that draws the AUTHORITATIVE
// committed geometry exported by the world worker (FoundingWorld.city3d): the chunk terrain grid and water surface, the
// road network with its real elevations and widths, and every building footprint extruded between its bottom elevation and
// its roof (the existing seed-terrain BuildingView, one merged mesh per chunk, never one mesh per building).
// The view never changes the World State and consumes no generator RNG: camera poses, tweens and Explore movement are
// pure presentation. Chunk meshes are built at most a few per frame (time-sliced) and bounded to the chunks near the focus.
import * as THREE from 'three';
import { BuildingView } from '../seed-terrain/BuildingView.js';

const DEG = Math.PI / 180; const TAU = Math.PI * 2;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const EXPLORE = Object.freeze({ eyeM: 1.7, walkMS: 6, runMS: 18, accelPerS: 10, radiusM: 0.6, lookRadPerPx: 0.0035, pitchMin: -75 * DEG, pitchMax: 55 * DEG });
export const ORBIT = Object.freeze({ pitchMin: -89 * DEG, pitchMax: -12 * DEG, distMin: 60, distMax: 12000, rotRadPerPx: 0.005 });
const ROAD_COLOUR = { primary: '#5d6166', secondary: '#72767b', lane: '#8b8f94', bridge: '#6f5e4a', local: '#82868b' };
export const forwardOf = (yaw, pitch) => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
export function webglAvailable() { try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }

function sample(d, arr, x, z) {
  const g = d.grid; const fx = clamp((x - (g.originX - g.size / 2)) / g.spacing, 0, g.n - 1); const fz = clamp((z - (g.originZ - g.size / 2)) / g.spacing, 0, g.n - 1);
  const i = Math.min(g.n - 2, Math.floor(fx)), j = Math.min(g.n - 2, Math.floor(fz)); const u = fx - i, v = fz - j; const at = (a, b) => arr[b * g.n + a];
  const q = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]; if (q.some(Number.isNaN)) { const k = q.find(x => !Number.isNaN(x)); return k ?? NaN; }
  return (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[2] * (1 - u) + q[3] * u) * v;
}
function inside(p, x, z) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }

export class CityView3D {
  constructor(host, before = null) {
    this.canvas = document.createElement('canvas'); this.canvas.id = 'view3d'; this.canvas.tabIndex = 0; this.canvas.hidden = true;
    this.canvas.setAttribute('aria-label', '3D view of the committed city geometry'); host.insertBefore(this.canvas, before); // above the map, below the panels
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene(); const sky = new THREE.Color('#d3dadf'); this.scene.background = sky; this.scene.fog = new THREE.Fog(sky, 3000, 16000);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.3, 30000); this.camera.rotation.order = 'YXZ';
    this.scene.add(new THREE.HemisphereLight('#f5f2ea', '#8a8f7c', 1.7)); const sun = new THREE.DirectionalLight('#fffaf0', 1.9); sun.position.set(-0.45, 1, 0.35); this.scene.add(sun);
    this.materials = { terrain: new THREE.MeshLambertMaterial({ vertexColors: true }), water: new THREE.MeshLambertMaterial({ color: '#8db4cc' }), road: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
    this.chunks = new Map(); this.pending = []; this.mode = 'world'; this.pose = { x: 0, y: 2000, z: 0, yaw: 0, pitch: -90 * DEG }; this.orbit = null; this.tween = null;
    this.keys = new Set(); this.vel = { x: 0, z: 0 }; this.drag = null; this.dirty = true; this.anim = new Map(); this.last = performance.now(); this.version = 0;
    this.stats = { frameMs: [], exploreFrameMs: [], renderMs: [], transitions: [], interrupted: 0, builds: [], collisions: 0, maxSpeed: 0, rendered: 0 };
    this.bindInput(); this.applyPose();
  }
  get visible() { return !this.canvas.hidden; }
  show(v) { this.canvas.hidden = !v; this.dirty = true; }
  resize(w, h) { this.renderer.setSize(w, h, false); this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); this.dirty = true; }
  // ---------- poses ----------
  applyPose(p = this.pose) { this.camera.position.set(p.x, p.y, p.z); this.camera.rotation.set(p.pitch, -p.yaw, 0, 'YXZ'); this.camera.updateMatrixWorld(); this.dirty = true; this.version++; }
  orbitPose(o) { const f = forwardOf(o.yaw, o.pitch); return { x: o.target.x - f.x * o.dist, y: o.target.y - f.y * o.dist, z: o.target.z - f.z * o.dist, yaw: o.yaw, pitch: o.pitch }; }
  topDownPose(cx, cz, visibleHeightM) { const d = (visibleHeightM / 2) / Math.tan((this.camera.fov * DEG) / 2); return { x: cx, y: this.groundAt(cx, cz) + d, z: cz, yaw: 0, pitch: -90 * DEG }; }
  visibleHeightOf(pose) { return 2 * (pose.y - this.groundAt(pose.x, pose.z)) * Math.tan((this.camera.fov * DEG) / 2); }
  orbitFromPose(p) { const f = forwardOf(p.yaw, p.pitch); const gy = this.groundAt(p.x, p.z); const t = f.y < -0.05 ? (gy - p.y) / f.y : 800; return { target: { x: p.x + f.x * t, y: gy, z: p.z + f.z * t }, yaw: p.yaw, pitch: clamp(p.pitch, ORBIT.pitchMin, ORBIT.pitchMax), dist: clamp(t, ORBIT.distMin, ORBIT.distMax) }; }
  poseKey() { return `${this.mode}|${this.version}`; }
  // ---------- transitions (animated position, orientation and height; interruptible; geometry is never rebuilt) ----------
  transition(to, ms, label, { onDone = null, onInterrupt = null } = {}) { const now = performance.now(); this.tween = { from: { ...this.pose }, to, t0: now, ms, label, onDone, onInterrupt, frames: [], last: now }; this.dirty = true; }
  stepTween(now) {
    const tw = this.tween; if (!tw) return; const k = Math.min(1, (now - tw.t0) / tw.ms); const e = ease(k); const a = tw.from, b = tw.to;
    this.pose = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e, yaw: a.yaw + wrap(b.yaw - a.yaw) * e, pitch: a.pitch + (b.pitch - a.pitch) * e }; this.applyPose();
    tw.frames.push(now - tw.last); tw.last = now;
    if (k >= 1) { this.tween = null; this.stats.transitions.push({ label: tw.label, ms: Math.round(now - tw.t0), plannedMs: tw.ms, frames: tw.frames.slice(1) }); tw.onDone?.(); }
  }
  interrupt() { const tw = this.tween; if (!tw) return false; this.tween = null; this.stats.interrupted++; this.stats.transitions.push({ label: tw.label, interrupted: true, ms: Math.round(performance.now() - tw.t0), plannedMs: tw.ms, frames: tw.frames.slice(1) }); tw.onInterrupt?.(); return true; }
  // ---------- terrain queries ----------
  chunkAt(x, z) { return this.chunks.get(`c_${Math.round(x / 1024)}_${Math.round(z / 1024)}`) ?? null; }
  groundAt(x, z) { const c = this.chunkAt(x, z); if (c) return sample(c.data, c.data.height, x, z); return this.meanGround ?? 0; }
  surfaceAt(x, z) { const c = this.chunkAt(x, z); if (!c) return this.meanGround ?? 0; const g = sample(c.data, c.data.height, x, z); const w = sample(c.data, c.data.water, x, z); return Number.isNaN(w) ? g : Math.max(g, w); }
  insideBuilding(x, z) { const c = this.chunkAt(x, z); if (!c) return false; const list = c.index.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`); if (!list) return false; for (const k of list) { const b = c.data.buildings[k]; if (inside(b.p, x, z) && !b.holes.some(h => inside(h, x, z))) return true; } return false; }
  blocked(x, z) { if (!this.chunkAt(x, z)) return true; const r = EXPLORE.radiusM; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this.insideBuilding(x + dx, z + dz)) return true; return false; }
  streetPointNear(x, z) {
    let best = null; for (const c of this.chunks.values()) for (const r of c.data.roads) { const p = r.p; for (let i = 0; i + 5 < p.length; i += 3) { const d = Math.hypot(p[i] - x, p[i + 2] - z); if ((!best || d < best.d) && !this.blocked(p[i], p[i + 2])) best = { d, x: p[i], z: p[i + 2], dx: p[i + 3] - p[i], dz: p[i + 5] - p[i + 2] }; } }
    return best;
  }
  // ---------- chunk geometry (authoritative data; one merged mesh per layer per chunk) ----------
  load(packet) { let queued = 0; for (const c of packet.chunks) { if (this.chunks.get(c.id)?.key === c.key || this.pending.some(p => p.id === c.id && p.key === c.key)) continue; this.pending = this.pending.filter(p => p.id !== c.id); this.pending.push(c); queued++; } return queued; }
  buildPending(budgetMs = 14) { const t0 = performance.now(); let n = 0; while (this.pending.length && (n === 0 || performance.now() - t0 < budgetMs)) { this.buildChunk(this.pending.shift()); n++; } if (n) this.updateMeanGround(); return n; }
  updateMeanGround() { let s = 0, n = 0; for (const c of this.chunks.values()) { s += c.mean; n++; } this.meanGround = n ? s / n : 0; }
  buildChunk(d) {
    const t0 = performance.now(); const old = this.chunks.get(d.id); if (old) this.disposeChunk(old);
    const group = new THREE.Group(); group.name = d.id; const g = d.grid; const n = g.n; const x0 = g.originX - g.size / 2, z0 = g.originZ - g.size / 2;
    const pos = new Float32Array(n * n * 3), wpos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3); let mean = 0; const land = new THREE.Color('#e4ddcc'), high = new THREE.Color('#cfc6ad'), c = new THREE.Color();
    let hmin = Infinity, hmax = -Infinity; for (const h of d.height) { hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; const h = d.height[k]; const w = d.water[k]; mean += h; pos.set([x0 + i * g.spacing, h, z0 + j * g.spacing], k * 3); wpos.set([x0 + i * g.spacing, Number.isNaN(w) ? h - 3 : w, z0 + j * g.spacing], k * 3); c.copy(land).lerp(high, (h - hmin) / Math.max(1, hmax - hmin)); c.toArray(col, k * 3); }
    const idx = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, e = a + n, f = e + 1; idx.push(a, e, b, b, e, f); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.setIndex(idx); tg.computeVertexNormals();
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wpos, 3)); wg.setIndex(idx); wg.computeVertexNormals();
    group.add(new THREE.Mesh(tg, this.materials.terrain), new THREE.Mesh(wg, this.materials.water));
    // roads: ribbons along the authoritative centrelines, at their own elevations
    const rp = [], rc = []; const rcol = new THREE.Color();
    for (const r of d.roads) { const p = r.p; const m = p.length / 3; if (m < 2) continue; rcol.set(ROAD_COLOUR[r.c] ?? ROAD_COLOUR.local); const hw = Math.max(1.5, r.w / 2);
      const pt = i => { const x = p[i * 3], z = p[i * 3 + 2]; const y = Number.isNaN(p[i * 3 + 1]) ? sample(d, d.height, x, z) : p[i * 3 + 1]; return [x, y + 0.25, z]; };
      for (let i = 0; i < m - 1; i++) { const a = pt(i), b = pt(i + 1); const dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; const ox = (-dz / l) * hw, oz = (dx / l) * hw;
        const q = [[a[0] + ox, a[1], a[2] + oz], [a[0] - ox, a[1], a[2] - oz], [b[0] + ox, b[1], b[2] + oz], [b[0] - ox, b[1], b[2] - oz]];
        for (const v of [q[0], q[2], q[1], q[1], q[2], q[3]]) { rp.push(...v); rc.push(rcol.r, rcol.g, rcol.b); } } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.computeVertexNormals();
    const roads = new THREE.Mesh(rg, this.materials.road); group.add(roads);
    // buildings: the existing BuildingView (merged extrusions, progressive reveal for the construction stage)
    const bv = new BuildingView(group); const objs = d.buildings.map(b => ({ footprint: { polygon: Array.from({ length: b.p.length / 2 }, (_, i) => ({ x: b.p[i * 2], z: b.p[i * 2 + 1] })), holes: b.holes.map(h => Array.from({ length: h.length / 2 }, (_, i) => ({ x: h[i * 2], z: h[i * 2 + 1] }))) }, baseElevation: b.base, bottomElevation: b.bottom, height: b.h, validationFlags: { courtyard: b.court } }));
    bv.update({ buildings: objs }, { progressive: true }); bv.reveal(1);
    const index = new Map(); d.buildings.forEach((b, k) => { let a = Infinity, bb = -Infinity, cc = Infinity, dd = -Infinity; for (let i = 0; i < b.p.length; i += 2) { a = Math.min(a, b.p[i]); bb = Math.max(bb, b.p[i]); cc = Math.min(cc, b.p[i + 1]); dd = Math.max(dd, b.p[i + 1]); } for (let x = Math.floor(a / 32); x <= Math.floor(bb / 32); x++) for (let z = Math.floor(cc / 32); z <= Math.floor(dd / 32); z++) { const key = `${x},${z}`; if (!index.has(key)) index.set(key, []); index.get(key).push(k); } });
    this.scene.add(group); const entry = { id: d.id, key: d.key, data: d, group, roads, bv, index, mean: mean / (n * n), vertices: (tg.attributes.position.count * 2) + rg.attributes.position.count + (bv.mesh?.geometry.attributes.position.count ?? 0) };
    this.chunks.set(d.id, entry); this.stats.builds.push({ id: d.id, ms: +(performance.now() - t0).toFixed(1), buildings: d.buildings.length, vertices: entry.vertices }); this.dirty = true; return entry;
  }
  disposeChunk(c) { c.group.traverse(o => o.geometry?.dispose()); this.scene.remove(c.group); this.chunks.delete(c.id); this.anim.delete(c.id); }
  retain(ids) { for (const c of [...this.chunks.values()]) if (!ids.has(c.id)) this.disposeChunk(c); this.pending = this.pending.filter(p => ids.has(p.id)); this.updateMeanGround(); }
  // construction stage in 3D: roads extend, then the buildings rise (presentation of committed geometry only)
  reveal(id, ms = 1600) { this.anim.set(id, { t0: performance.now(), ms }); this.dirty = true; }
  stepReveal(now) { for (const [id, a] of this.anim) { const c = this.chunks.get(id); if (!c) { this.anim.delete(id); continue; } const k = Math.min(1, (now - a.t0) / a.ms); const roadsK = Math.min(1, k / 0.35); const bK = clamp((k - 0.25) / 0.75, 0, 1);
    c.roads.geometry.setDrawRange(0, Math.floor((c.roads.geometry.attributes.position.count * roadsK) / 3) * 3); c.bv.reveal(bK); if (k >= 1) { c.roads.geometry.setDrawRange(0, Infinity); c.bv.reveal(1); this.anim.delete(id); } this.dirty = true; } }
  // ---------- minimap support ----------
  footprint() {
    const cam = this.camera; const gy = this.orbit?.target.y ?? this.groundAt(this.pose.x, this.pose.z); const cap = this.mode === 'explore' ? 600 : 8000; const v = new THREE.Vector3(); const out = [];
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
      if (v.y < -0.02) { const t = Math.min((gy - cam.position.y) / v.y, cap); out.push({ x: cam.position.x + v.x * t, z: cam.position.z + v.z * t }); }
      else { const h = Math.hypot(v.x, v.z) || 1; out.push({ x: cam.position.x + (v.x / h) * cap, z: cam.position.z + (v.z / h) * cap }); } }
    return out;
  }
  // ---------- input (City: orbit / pan / zoom; Explore: look + keyboard) ----------
  bindInput() {
    const cv = this.canvas; cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('dblclick', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => { this.interrupt(); cv.focus({ preventScroll: true }); this.drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey || e.button === 1 }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { const d = this.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
      if (this.mode === 'city' && this.orbit) { const o = this.orbit; if (d.pan) { const s = o.dist * 0.0012; const rx = Math.cos(o.yaw), rz = Math.sin(o.yaw), fx = Math.sin(o.yaw), fz = -Math.cos(o.yaw); o.target.x += -rx * dx * s + fx * dy * s; o.target.z += -rz * dx * s + fz * dy * s; o.target.y = this.groundAt(o.target.x, o.target.z); }
        else { o.yaw = wrap(o.yaw + dx * ORBIT.rotRadPerPx); o.pitch = clamp(o.pitch - dy * ORBIT.rotRadPerPx, ORBIT.pitchMin, ORBIT.pitchMax); } this.pose = this.orbitPose(o); this.applyPose(); }
      else if (this.mode === 'explore') { this.pose.yaw = wrap(this.pose.yaw + dx * EXPLORE.lookRadPerPx); this.pose.pitch = clamp(this.pose.pitch - dy * EXPLORE.lookRadPerPx, EXPLORE.pitchMin, EXPLORE.pitchMax); this.applyPose(); } });
    const up = () => { this.drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); this.interrupt(); if (this.mode === 'city' && this.orbit) { this.orbit.dist = clamp(this.orbit.dist * Math.exp(e.deltaY * 0.0012), ORBIT.distMin, ORBIT.distMax); this.pose = this.orbitPose(this.orbit); this.applyPose(); } }, { passive: false });
    addEventListener('keydown', e => { if (this.mode !== 'explore' || this.canvas.hidden || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return; if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) { this.interrupt(); this.keys.add(e.code); e.preventDefault(); } });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  stepExplore(dt) {
    const k = this.keys; const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0); const s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const max = k.has('ShiftLeft') || k.has('ShiftRight') ? EXPLORE.runMS : EXPLORE.walkMS; const yaw = this.pose.yaw; let tx = Math.sin(yaw) * f + Math.cos(yaw) * s, tz = -Math.cos(yaw) * f + Math.sin(yaw) * s; const l = Math.hypot(tx, tz); if (l) { tx = (tx / l) * max; tz = (tz / l) * max; }
    const a = Math.min(1, EXPLORE.accelPerS * dt); this.vel.x += (tx - this.vel.x) * a; this.vel.z += (tz - this.vel.z) * a; const speed = Math.hypot(this.vel.x, this.vel.z);
    if (speed < 0.02 && !l) { this.vel.x = this.vel.z = 0; return false; }
    let nx = this.pose.x + this.vel.x * dt, nz = this.pose.z + this.vel.z * dt;
    if (this.blocked(nx, nz)) { this.stats.collisions++; if (!this.blocked(nx, this.pose.z)) nz = this.pose.z; else if (!this.blocked(this.pose.x, nz)) nx = this.pose.x; else { nx = this.pose.x; nz = this.pose.z; this.vel.x = this.vel.z = 0; } }
    const moved = Math.hypot(nx - this.pose.x, nz - this.pose.z) / Math.max(dt, 1e-3); this.stats.maxSpeed = Math.max(this.stats.maxSpeed, moved);
    this.pose.x = nx; this.pose.z = nz; const ty = this.surfaceAt(nx, nz) + EXPLORE.eyeM; this.pose.y += (ty - this.pose.y) * Math.min(1, 12 * dt); this.applyPose(); return true;
  }
  // ---------- per-frame update; renders only when something changed ----------
  tick(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000); const interval = now - this.last; this.last = now;
    this.buildPending(); this.stepTween(now); this.stepReveal(now); const moving = this.mode === 'explore' && !this.tween && this.stepExplore(dt);
    if (!this.visible || !this.dirty) return false; const t0 = performance.now(); this.renderer.render(this.scene, this.camera); this.dirty = false; this.stats.rendered++;
    this.stats.renderMs.push(performance.now() - t0); this.stats.frameMs.push(interval); if (moving) this.stats.exploreFrameMs.push(interval);
    for (const k of ['renderMs', 'frameMs', 'exploreFrameMs']) if (this.stats[k].length > 4000) this.stats[k].shift(); return true;
  }
  memory() { const m = this.renderer.info.memory; return { geometries: m.geometries, textures: m.textures, chunks: this.chunks.size, vertices: [...this.chunks.values()].reduce((s, c) => s + c.vertices, 0), triangles: this.renderer.info.render.triangles }; }
  rendererName() { const gl = this.renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }
}
