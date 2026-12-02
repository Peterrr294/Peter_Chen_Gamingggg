// PLAY-01C discovery mask: a presentation layer derived from the authoritative region list. Never written back.
//
// Data availability = the union of committed region squares (each holds fully computed terrain, water, roads,
// parcels and buildings). The mask is a world-space signed distance field to that union, sampled every `res` m.
// Fog is opaque wherever no data exists; the soft transition lies only INSIDE computed data, so uncomputed space is
// never shown as land. The organic edge comes from a world-anchored integer hash (no random source, no generator RNG).

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function value(x, z, w) { // smooth value noise in [0,1], world metres, wavelength w
  const gx = Math.floor(x / w); const gz = Math.floor(z / w); const tx = x / w - gx; const tz = z / w - gz;
  const sx = tx * tx * (3 - 2 * tx); const sz = tz * tz * (3 - 2 * tz);
  const a = hash(gx, gz); const b = hash(gx + 1, gz); const c = hash(gx, gz + 1); const d = hash(gx + 1, gz + 1);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}
export const edgeNoise = (x, z) => 0.65 * value(x, z, 190) + 0.35 * value(x + 911, z - 373, 62);

// Two-pass 3-4 chamfer distance (metres) from every pixel to the nearest pixel whose `target` flag is set.
function chamfer(target, w, h, res) {
  const INF = 1e9; const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = target[i] ? 0 : INF;
  const A = 3; const B = 4;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let v = d[i]; if (!v) continue;
    if (x > 0) v = Math.min(v, d[i - 1] + A);
    if (y > 0) { v = Math.min(v, d[i - w] + A); if (x > 0) v = Math.min(v, d[i - w - 1] + B); if (x < w - 1) v = Math.min(v, d[i - w + 1] + B); }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let v = d[i]; if (!v) continue;
    if (x < w - 1) v = Math.min(v, d[i + 1] + A);
    if (y < h - 1) { v = Math.min(v, d[i + w] + A); if (x < w - 1) v = Math.min(v, d[i + w + 1] + B); if (x > 0) v = Math.min(v, d[i + w - 1] + B); }
    d[i] = v;
  }
  const k = res / A; for (let i = 0; i < d.length; i++) d[i] *= k; return d;
}

const MAX_PX = 2048; const MARGIN_M = 96;
let serial = 0;

export class DiscoveryMask {
  // regions: [{ id, grid: { originX, originZ, size } }] exactly as committed in the active world scene.
  constructor(regions, fog) {
    const t0 = performance.now();
    this.id = ++serial; this.fog = fog; this.regions = regions.map(r => ({ id: r.id, x0: r.grid.originX - r.grid.size / 2, z0: r.grid.originZ - r.grid.size / 2, size: r.grid.size }));
    const xs = this.regions.flatMap(r => [r.x0, r.x0 + r.size]); const zs = this.regions.flatMap(r => [r.z0, r.z0 + r.size]);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 2 * MARGIN_M;
    this.res = Math.max(4, Math.ceil(span / MAX_PX));
    this.x0 = Math.floor((Math.min(...xs) - MARGIN_M) / this.res) * this.res; this.z0 = Math.floor((Math.min(...zs) - MARGIN_M) / this.res) * this.res;
    this.w = Math.ceil((Math.max(...xs) + MARGIN_M - this.x0) / this.res); this.h = Math.ceil((Math.max(...zs) + MARGIN_M - this.z0) / this.res);
    const n = this.w * this.h; const data = new Uint8Array(n);
    for (const r of this.regions) { // rasterise each committed square directly (pixel centre inside the square)
      const x0 = Math.max(0, Math.ceil((r.x0 - this.x0) / this.res - .5)); const x1 = Math.min(this.w, Math.ceil((r.x0 + r.size - this.x0) / this.res - .5));
      const y0 = Math.max(0, Math.ceil((r.z0 - this.z0) / this.res - .5)); const y1 = Math.min(this.h, Math.ceil((r.z0 + r.size - this.z0) / this.res - .5));
      for (let y = y0; y < y1; y++) data.fill(1, y * this.w + x0, y * this.w + x1);
    }
    this.data = data;
    const outside = new Uint8Array(n); for (let i = 0; i < n; i++) outside[i] = 1 - data[i];
    this.inside = chamfer(outside, this.w, this.h, this.res); // m from a data pixel to the nearest pixel without data
    this.toData = chamfer(data, this.w, this.h, this.res); // m from any pixel to the nearest data pixel (0 inside)
    this.alpha = new Float32Array(n).fill(1); this.noise = new Float32Array(n);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x; if (!data[i]) continue; // noise and feather exist only where data exists
      this.noise[i] = edgeNoise(this.x0 + (x + .5) * this.res, this.z0 + (y + .5) * this.res); this.alpha[i] = this.fogAlpha(i);
    }
    this.canvas = new OffscreenCanvas(this.w, this.h); this.cx = this.canvas.getContext('2d');
    this.image = this.cx.createImageData(this.w, this.h); this.paint(0, 0, this.w, this.h);
    this.buildMs = performance.now() - t0;
  }
  // Authoritative availability test (data exists here). Independent of fog, feather and noise.
  availableAt(x, z) { return this.regions.some(r => x >= r.x0 && x < r.x0 + r.size && z >= r.z0 && z < r.z0 + r.size); }
  fogAlpha(i) {
    if (!this.data[i]) return 1;
    const f = this.fog; const e = this.inside[i] - f.noiseM * this.noise[i];
    let a = 1 - smooth(0, f.featherM, e);
    if (f.shadow) a = Math.max(a, f.shadow.alpha * (1 - smooth(f.featherM, f.featherM + f.shadow.widthM, e)));
    return a;
  }
  // Presentation alpha at a world point (1 = fully unexplored). Outside the mask extent there is no data.
  presentationAt(x, z) {
    const px = Math.floor((x - this.x0) / this.res); const py = Math.floor((z - this.z0) / this.res);
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return 1; return this.alpha[py * this.w + px];
  }
  // Metres from a data point to the nearest point without data (0 outside data). Used by verification and debug.
  insideAt(x, z) {
    const px = Math.floor((x - this.x0) / this.res); const py = Math.floor((z - this.z0) / this.res);
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return 0; return this.inside[py * this.w + px];
  }
  // Presentation band limits implied by the fog settings: fully hidden data never lies deeper than `hidden`,
  // and any veil (feather or shadow) never deeper than `veiled`.
  get band() { const f = this.fog; return { hidden: f.noiseM + this.res * 1.5, veiled: f.featherM + f.noiseM + (f.shadow?.widthM ?? 0) + this.res * 1.5 }; }
  paint(x0, y0, w, h) {
    const [r, g, b] = this.fog.rgb; const d = this.image.data;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = y * this.w + x; const o = i * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = Math.round(this.alpha[i] * 255); }
    this.cx.putImageData(this.image, 0, 0, x0, y0, w, h);
  }
  // Region reveal playback: the fog front advances from the previously revealed data into the newly committed
  // region. `previous` is the mask that was active before the commit (or null); nothing is generated here.
  revealJob(regionId, previous) {
    const r = this.regions.find(r => r.id === regionId); if (!r) return null;
    const pad = this.fog.featherM + this.fog.noiseM + this.res * 2;
    const x0 = Math.max(0, Math.floor((r.x0 - pad - this.x0) / this.res)); const y0 = Math.max(0, Math.floor((r.z0 - pad - this.z0) / this.res));
    const x1 = Math.min(this.w, Math.ceil((r.x0 + r.size + pad - this.x0) / this.res)); const y1 = Math.min(this.h, Math.ceil((r.z0 + r.size + pad - this.z0) / this.res));
    const w = x1 - x0; const h = y1 - y0; const before = new Float32Array(w * h); const front = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wx = this.x0 + (x0 + x + .5) * this.res; const wz = this.z0 + (y0 + y + .5) * this.res; const k = y * w + x;
      before[k] = previous ? previous.presentationAt(wx, wz) : 1;
      front[k] = previous ? previous.distanceToData(wx, wz) : Math.hypot(wx - (r.x0 + r.size / 2), wz - (r.z0 + r.size / 2));
    }
    let reach = 0; for (const v of front) reach = Math.max(reach, v);
    return { maskId: this.id, regionId, x0, y0, w, h, before, front, reach: reach + this.fog.featherM + this.fog.noiseM };
  }
  // Metres from (x, z) to the nearest data pixel; beyond the extent, the clamped edge distance is added.
  distanceToData(x, z) {
    const fx = (x - this.x0) / this.res; const fz = (z - this.z0) / this.res;
    const px = Math.max(0, Math.min(this.w - 1, Math.floor(fx))); const py = Math.max(0, Math.min(this.h - 1, Math.floor(fz)));
    const ox = Math.max(0, -fx, fx - this.w) * this.res; const oz = Math.max(0, -fz, fz - this.h) * this.res;
    return Math.hypot(ox, oz) + this.toData[py * this.w + px];
  }
  // progress 0..1 of the reveal; writes only the job's block. Returns false once settled (final mask restored).
  stepReveal(job, progress) {
    if (job.maskId !== this.id) return false;
    if (progress >= 1) { this.paint(job.x0, job.y0, job.w, job.h); return false; }
    const D = job.reach * progress; const band = Math.max(60, this.fog.featherM); const [r, g, b] = this.fog.rgb; const d = this.image.data;
    for (let y = 0; y < job.h; y++) for (let x = 0; x < job.w; x++) {
      const k = y * job.w + x; const i = (job.y0 + y) * this.w + job.x0 + x;
      const t = smooth(0, band, D - job.front[k] - this.fog.noiseM * this.noise[i]);
      const o = i * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = Math.round((job.before[k] + (this.alpha[i] - job.before[k]) * t) * 255);
    }
    this.cx.putImageData(this.image, 0, 0, job.x0, job.y0, job.w, job.h);
    return true;
  }
  restore(job) { if (job?.maskId === this.id) this.paint(job.x0, job.y0, job.w, job.h); }
  draw(c, view, opacity = 1) {
    const s = view.s; c.save(); c.imageSmoothingEnabled = true; c.globalAlpha = opacity;
    c.drawImage(this.canvas, (this.x0 - view.ox) * s, (this.z0 - view.oz) * s, this.w * this.res * s, this.h * this.res * s); c.restore();
  }
  get bytes() { return this.w * this.h * (4 * 2 + 4 * 4 + 1); }
  dispose() { this.canvas.width = 0; this.canvas.height = 0; this.alpha = this.inside = this.toData = this.noise = this.data = null; }
}
