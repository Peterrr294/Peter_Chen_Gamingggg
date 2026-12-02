// PLAY-01D discovery coverage. Replaces the PLAY-01C "blurred union of region squares".
//
// Data availability  = committed region squares (authoritative; exact test; shown only in debug).
// Presentation reach = how far the world is KNOWN from what has actually been built or surveyed:
//                      committed streets/canals (reachM.network), committed buildings (reachM.building), city
//                      sources and survey points (reachM.survey). Distance field from those features, world-anchored
//                      edge noise, clipped inside data with a short irregular inset.
// Edge               = a short 12 m ramp plus a thin cartographic contour. No wide blur, never outside data.
// Updates            = full build when the region set changes; local commits stamp only their own neighbourhood.
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function value(x, z, w) { const gx = Math.floor(x / w), gz = Math.floor(z / w), tx = x / w - gx, tz = z / w - gz, sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz); const a = hash(gx, gz), b = hash(gx + 1, gz), c = hash(gx, gz + 1), d = hash(gx + 1, gz + 1); return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz; }
export const edgeNoise = (x, z) => 0.6 * value(x, z, 170) + 0.4 * value(x + 911, z - 373, 47) - 0.5; // [-0.5, 0.5]

export const COVERAGE = Object.freeze({ reachM: Object.freeze({ network: 150, building: 110, survey: 340 }), noiseM: 70, edgeM: 12, insetM: 150, res: 4 });
const MAX_PX = 2048;
let serial = 0;
function chamfer(seed, w, h, res) {
  const INF = 1e9; const d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = seed[i] ? 0 : INF;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) { v = Math.min(v, d[i - w] + 3); if (x > 0) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x < w - 1) v = Math.min(v, d[i + 1] + 3); if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); if (x > 0) v = Math.min(v, d[i + w - 1] + 4); } d[i] = v; }
  for (let i = 0; i < d.length; i++) d[i] *= res / 3; return d;
}

export class DiscoveryMask {
  // scene: { regions, buildings (Map), sources, surveys } — all authoritative committed data from the worker.
  constructor(scene, fog, deferred = false) { this.scene = scene; this.fog = fog; if (!deferred) for (const _ of this.phases()) { /* synchronous build */ } }
  // Same build split at its heavy steps; the page awaits `pause` between them so no single task holds the main thread.
  static async create(scene, fog, pause) { const m = new DiscoveryMask(scene, fog, true); let busy = 0; for (const _ of m.phases()) { busy += 1; await pause(); } m.yields = busy; return m; }
  *phases() {
    const scene = this.scene; const t0 = performance.now(); let work = 0; const lap = () => { work += performance.now() - mark; }; let mark = t0;
    this.id = ++serial; const C = COVERAGE;
    this.regions = scene.regions.map(r => ({ id: r.id, x0: r.grid.originX - r.grid.size / 2, z0: r.grid.originZ - r.grid.size / 2, size: r.grid.size }));
    const xs = this.regions.flatMap(r => [r.x0, r.x0 + r.size]); const zs = this.regions.flatMap(r => [r.z0, r.z0 + r.size]);
    this.res = Math.max(C.res, Math.ceil((Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 64) / MAX_PX));
    this.x0 = Math.floor((Math.min(...xs) - 32) / this.res) * this.res; this.z0 = Math.floor((Math.min(...zs) - 32) / this.res) * this.res;
    this.w = Math.ceil((Math.max(...xs) + 32 - this.x0) / this.res); this.h = Math.ceil((Math.max(...zs) + 32 - this.z0) / this.res);
    const n = this.w * this.h; const data = new Uint8Array(n);
    for (const r of this.regions) { const x0 = Math.max(0, Math.ceil((r.x0 - this.x0) / this.res - .5)), x1 = Math.min(this.w, Math.ceil((r.x0 + r.size - this.x0) / this.res - .5)), y0 = Math.max(0, Math.ceil((r.z0 - this.z0) / this.res - .5)), y1 = Math.min(this.h, Math.ceil((r.z0 + r.size - this.z0) / this.res - .5)); for (let y = y0; y < y1; y++) data.fill(1, y * this.w + x0, y * this.w + x1); }
    this.data = data;
    const outside = new Uint8Array(n); for (let i = 0; i < n; i++) outside[i] = 1 - data[i];
    this.inside = chamfer(outside, this.w, this.h, this.res); lap(); yield; mark = performance.now();
    // feature seeds
    const net = new Uint8Array(n); const bld = new Uint8Array(n);
    const stamp = (arr, x, z) => { const px = Math.floor((x - this.x0) / this.res), py = Math.floor((z - this.z0) / this.res); if (px >= 0 && py >= 0 && px < this.w && py < this.h) arr[py * this.w + px] = 1; };
    for (const r of scene.regions) for (const e of r.roads) for (let i = 2; i < e.p.length; i += 2) { const ax = e.p[i - 2], az = e.p[i - 1], bx = e.p[i], bz = e.p[i + 1]; const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (this.res / 2))); for (let s = 0; s <= k; s++) stamp(net, ax + (bx - ax) * s / k, az + (bz - az) * s / k); }
    for (const b of scene.buildings.values()) for (let i = 0; i < b.p.length; i += 2) stamp(bld, b.p[i], b.p[i + 1]);
    this.dNet = chamfer(net, this.w, this.h, this.res); lap(); yield; mark = performance.now(); this.dBld = chamfer(bld, this.w, this.h, this.res); lap(); yield; mark = performance.now();
    this.points = [...(scene.sources ?? []).map(s => ({ x: s.x, z: s.z, kind: 'source' })), ...(scene.surveys ?? []).map(s => ({ x: s.x, z: s.z, kind: 'survey' }))];
    this.margin = new Float32Array(n); this.alpha = new Float32Array(n).fill(1); this.noise = new Float32Array(n);
    for (let y = 0; y < this.h; y++) { for (let x = 0; x < this.w; x++) { const i = y * this.w + x; if (!data[i]) continue; this.noise[i] = edgeNoise(this.x0 + (x + .5) * this.res, this.z0 + (y + .5) * this.res); this.update(i, x, y); } if (y % 128 === 127) { lap(); yield; mark = performance.now(); } }
    this.canvas = new OffscreenCanvas(this.w, this.h); this.cx = this.canvas.getContext('2d'); this.image = this.cx.createImageData(this.w, this.h); this.paint(0, 0, this.w, this.h); lap();
    this.buildMs = work; this.elapsedMs = performance.now() - t0; this.scene = null; // buildMs = main-thread work; elapsedMs includes yields
  }
  // margin > 0: known (visible). The data inset keeps the edge irregular where coverage reaches a region boundary.
  update(i, x, y) {
    const C = COVERAGE; const wx = this.x0 + (x + .5) * this.res, wz = this.z0 + (y + .5) * this.res;
    let m = Math.max(C.reachM.network - this.dNet[i], C.reachM.building - this.dBld[i]);
    for (const p of this.points) m = Math.max(m, C.reachM.survey - Math.hypot(wx - p.x, wz - p.z));
    m = m + C.noiseM * this.noise[i];
    m = Math.min(m, this.inside[i] - C.insetM * (this.noise[i] + .5));
    this.margin[i] = m; this.alpha[i] = this.data[i] ? 1 - smooth(-C.edgeM / 2, C.edgeM / 2, m) : 1;
  }
  availableAt(x, z) { return this.regions.some(r => x >= r.x0 && x < r.x0 + r.size && z >= r.z0 && z < r.z0 + r.size); }
  idx(x, z) { const px = Math.floor((x - this.x0) / this.res), py = Math.floor((z - this.z0) / this.res); return px < 0 || py < 0 || px >= this.w || py >= this.h ? -1 : py * this.w + px; }
  presentationAt(x, z) { const i = this.idx(x, z); return i < 0 ? 1 : this.alpha[i]; }
  marginAt(x, z) { const i = this.idx(x, z); return i < 0 ? -Infinity : this.margin[i]; }
  insideAt(x, z) { const i = this.idx(x, z); return i < 0 ? 0 : this.inside[i]; }
  // A committed local building extends what is known around it; only its neighbourhood is recomputed and repainted.
  addBuilding(b) {
    const t0 = performance.now(); const R = COVERAGE.reachM.building + COVERAGE.noiseM;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); }
    const px0 = Math.max(0, Math.floor((x0 - R - this.x0) / this.res)), px1 = Math.min(this.w - 1, Math.ceil((x1 + R - this.x0) / this.res)), py0 = Math.max(0, Math.floor((z0 - R - this.z0) / this.res)), py1 = Math.min(this.h - 1, Math.ceil((z1 + R - this.z0) / this.res));
    for (let y = py0; y <= py1; y++) for (let x = px0; x <= px1; x++) {
      const i = y * this.w + x; if (!this.data[i]) continue; const wx = this.x0 + (x + .5) * this.res, wz = this.z0 + (y + .5) * this.res; let d = Infinity;
      for (let k = 0; k < b.p.length; k += 2) d = Math.min(d, Math.hypot(wx - b.p[k], wz - b.p[k + 1]));
      if (d < this.dBld[i]) { this.dBld[i] = d; this.update(i, x, y); }
    }
    if (px1 >= px0 && py1 >= py0) this.paint(px0, py0, px1 - px0 + 1, py1 - py0 + 1);
    return performance.now() - t0;
  }
  paint(x0, y0, w, h, alpha = this.alpha) {
    const [r, g, b] = this.fog.rgb; const line = this.fog.line; const d = this.image.data; const lw = this.res * 0.8;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const i = y * this.w + x; const o = i * 4; const a = alpha[i];
      const contour = this.data[i] && a > 0.02 && a < 0.98 && Math.abs(this.margin[i]) < lw;
      if (contour) { d[o] = line[0]; d[o + 1] = line[1]; d[o + 2] = line[2]; d[o + 3] = Math.round(line[3] * 255); }
      else { d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = Math.round(a * 255); }
    }
    this.cx.putImageData(this.image, 0, 0, x0, y0, w, h);
  }
  // Region reveal playback: known area advances from the previously known area into the new region.
  revealJob(regionId, previous) {
    const r = this.regions.find(r => r.id === regionId); if (!r) return null;
    const x0 = Math.max(0, Math.floor((r.x0 - 64 - this.x0) / this.res)), y0 = Math.max(0, Math.floor((r.z0 - 64 - this.z0) / this.res)), x1 = Math.min(this.w, Math.ceil((r.x0 + r.size + 64 - this.x0) / this.res)), y1 = Math.min(this.h, Math.ceil((r.z0 + r.size + 64 - this.z0) / this.res));
    const w = x1 - x0, h = y1 - y0; const before = new Float32Array(w * h); const front = new Float32Array(w * h); let reach = 0;
    // metres from the previously known area: one chamfer pass seeded by the previous presentation
    const seed = new Uint8Array(this.w * this.h); let any = false;
    if (previous) for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (previous.presentationAt(this.x0 + (x + .5) * this.res, this.z0 + (y + .5) * this.res) < .5) { seed[y * this.w + x] = 1; any = true; }
    const dist = any ? chamfer(seed, this.w, this.h, this.res) : null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wx = this.x0 + (x0 + x + .5) * this.res, wz = this.z0 + (y0 + y + .5) * this.res; const k = y * w + x;
      before[k] = previous ? previous.presentationAt(wx, wz) : 1;
      front[k] = dist ? dist[(y0 + y) * this.w + x0 + x] : Math.hypot(wx - (r.x0 + r.size / 2), wz - (r.z0 + r.size / 2)); reach = Math.max(reach, front[k]);
    }
    return { maskId: this.id, regionId, x0, y0, w, h, before, front, reach: reach + 60, scratch: new Float32Array(this.alpha) };
  }
  stepReveal(job, progress) {
    if (job.maskId !== this.id) return false;
    if (progress >= 1) { this.paint(job.x0, job.y0, job.w, job.h); return false; }
    const D = job.reach * progress;
    for (let y = 0; y < job.h; y++) for (let x = 0; x < job.w; x++) { const k = y * job.w + x; const i = (job.y0 + y) * this.w + job.x0 + x; const t = smooth(0, 40, D - job.front[k] - 30 * this.noise[i]); job.scratch[i] = job.before[k] + (this.alpha[i] - job.before[k]) * t; }
    this.paint(job.x0, job.y0, job.w, job.h, job.scratch); return true;
  }
  restore(job) { if (job?.maskId === this.id) this.paint(job.x0, job.y0, job.w, job.h); }
  draw(c, view, opacity = 1) { const s = view.s; c.save(); c.imageSmoothingEnabled = true; c.globalAlpha = opacity; c.drawImage(this.canvas, (this.x0 - view.ox) * s, (this.z0 - view.oz) * s, this.w * this.res * s, this.h * this.res * s); c.restore(); }
  get bytes() { return this.w * this.h * (1 + 4 * 7 + 4); }
  dispose() { this.canvas.width = 0; this.canvas.height = 0; this.alpha = this.margin = this.inside = this.dNet = this.dBld = this.noise = this.data = null; }
}
