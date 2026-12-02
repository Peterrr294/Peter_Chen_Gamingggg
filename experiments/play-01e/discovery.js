// PLAY-01E coverage: complete rectangular terrain for every loaded (committed) region; nothing clipped, feathered or
// masked. Outside loaded coverage the page background shows. Same interface as the PLAY-01C/01D masks so the page keeps
// its hover, reveal and disposal code; the reveal methods are no-ops (the GROWTH-02A stages present a new region).
let serial = 0;
export class DiscoveryMask {
  constructor(scene, fog) {
    const t0 = performance.now(); this.id = ++serial; this.fog = fog;
    this.regions = scene.regions.map(r => ({ id: r.id, x0: r.grid.originX - r.grid.size / 2, z0: r.grid.originZ - r.grid.size / 2, size: r.grid.size, gx: Math.round(r.grid.originX / r.grid.size), gy: Math.round(r.grid.originZ / r.grid.size) }));
    const occupied = new Set(this.regions.map(r => `${r.gx}:${r.gy}`));
    // outer edges of loaded coverage only (an internal shared edge is never drawn)
    this.outline = [];
    for (const r of this.regions) for (const [dx, dz, a, b] of [[0, -1, [0, 0], [1, 0]], [1, 0, [1, 0], [1, 1]], [0, 1, [0, 1], [1, 1]], [-1, 0, [0, 0], [0, 1]]])
      if (!occupied.has(`${r.gx + dx}:${r.gy + dz}`)) this.outline.push([r.x0 + a[0] * r.size, r.z0 + a[1] * r.size, r.x0 + b[0] * r.size, r.z0 + b[1] * r.size]);
    this.buildMs = performance.now() - t0; this.elapsedMs = this.buildMs;
  }
  static async create(scene, fog) { return new DiscoveryMask(scene, fog); }
  availableAt(x, z) { return this.regions.some(r => x >= r.x0 && x < r.x0 + r.size && z >= r.z0 && z < r.z0 + r.size); }
  presentationAt(x, z) { return this.availableAt(x, z) ? 0 : 1; }
  addBuilding() { return 0; }
  revealJob() { return null; }
  stepReveal() { return false; }
  restore() {}
  // Thin, low-contrast outline of the loaded world against ungenerated space.
  draw(c, view) {
    c.save(); c.strokeStyle = 'rgba(70,78,88,.55)'; c.lineWidth = 1; c.beginPath();
    for (const [x0, z0, x1, z1] of this.outline) { c.moveTo((x0 - view.ox) * view.s, (z0 - view.oz) * view.s); c.lineTo((x1 - view.ox) * view.s, (z1 - view.oz) * view.s); }
    c.stroke(); c.restore();
  }
  get bytes() { return this.outline.length * 32; }
  dispose() { this.regions = []; this.outline = []; }
}
