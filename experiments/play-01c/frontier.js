// PLAY-01C urban growth frontier and influence preview. Read-only views over the worker's candidate list.
//
// - Urban frontier: vacant, legally accessed, buildable lots (the worker's own candidate index, floors = 0) whose box
//   lies within ADJACENT_M of a committed building box. It is where built fabric can actually extend next.
// - Influence preview: the same filter and score as PlaySession.select() for a pull (radius 120 m, forward >= -12 m,
//   score = distance - 0.55 * forward), so the outlined "next" lot is the solver's choice, not a decoration.
import { inside } from '../play-01a/geometry.js';

export const RADIUS_M = 120; export const ADJACENT_M = 30; const BIN = 64;
const key = (x, z) => `${x}:${z}`;
const near = (a, b, m) => a[0] - m <= b[2] && a[2] + m >= b[0] && a[1] - m <= b[3] && a[3] + m >= b[1];

export class UrbanFrontier {
  constructor(scene) {
    this.scene = scene; this.bins = new Map();
    for (const c of scene.candidates) for (let x = Math.floor(c.box[0] / BIN); x <= Math.floor(c.box[2] / BIN); x++) for (let z = Math.floor(c.box[1] / BIN); z <= Math.floor(c.box[3] / BIN); z++) {
      const k = key(x, z); if (!this.bins.has(k)) this.bins.set(k, []); this.bins.get(k).push(c);
    }
    this.refresh();
  }
  // Recomputed after every committed change (a few hundred vacant lots; well under 1 ms).
  refresh() {
    const t = performance.now(); const s = this.scene; this.lots = [];
    for (const c of s.candidates) {
      if (c.floors !== 0) continue; let adjacent = false;
      for (let x = Math.floor((c.box[0] - ADJACENT_M) / 64); x <= Math.floor((c.box[2] + ADJACENT_M) / 64) && !adjacent; x++)
        for (let z = Math.floor((c.box[1] - ADJACENT_M) / 64); z <= Math.floor((c.box[3] + ADJACENT_M) / 64) && !adjacent; z++)
          for (const id of s.bins.get(key(x, z)) ?? []) { const b = s.buildings.get(id); if (b && id !== c.id && near(c.box, footBox(b), ADJACENT_M)) { adjacent = true; break; } }
      if (adjacent) this.lots.push(c);
    }
    this.vacant = s.candidates.filter(c => c.floors === 0).length; this.refreshMs = performance.now() - t;
  }
  nearby(p, r) {
    const out = new Set();
    for (let x = Math.floor((p.x - r) / BIN); x <= Math.floor((p.x + r) / BIN); x++) for (let z = Math.floor((p.z - r) / BIN); z <= Math.floor((p.z + r) / BIN); z++) for (const c of this.bins.get(key(x, z)) ?? []) out.add(c);
    return out;
  }
  // Touch target: the eligible lot containing the point (PlaySession.select, interaction 'touch').
  touchTarget(p) {
    for (const c of this.nearby(p, 1)) if (c.floors < c.maxFloors && p.x >= c.box[0] && p.z >= c.box[1] && p.x <= c.box[2] && p.z <= c.box[3] && inside(c.ring, p)) return c;
    return null;
  }
  // Pull preview: eligible rows inside the real solver radius, in score order. `used` = lots already committed by
  // this gesture (the solver excludes them too). Direction is normalised exactly as the session does.
  influence(p, d = { x: 0, z: 0 }, used = new Set()) {
    const length = Math.hypot(d.x, d.z); const dir = length > 0 ? { x: Math.round(d.x / length * 1e6) / 1e6, z: Math.round(d.z / length * 1e6) / 1e6 } : { x: 0, z: 0 };
    const pos = { x: Math.round(p.x * 1000) / 1000, z: Math.round(p.z * 1000) / 1000 }; const rows = [];
    for (const c of this.nearby(pos, RADIUS_M)) {
      if (used.has(c.id) || c.floors >= c.maxFloors) continue;
      const dx = c.position.x - pos.x; const dz = c.position.z - pos.z; const distance = Math.hypot(dx, dz); const forward = dx * dir.x + dz * dir.z;
      if (distance <= RADIUS_M && (!length || forward >= -12)) rows.push({ c, distance, score: distance - (length ? forward * 0.55 : 0) });
    }
    rows.sort((a, b) => a.score - b.score || a.c.id.localeCompare(b.c.id));
    return { rows, target: rows[0]?.c ?? null, dir };
  }
}
// Footprint box without the oblique roof allowance used by the renderer's damage boxes.
function footBox(b) {
  if (b.foot) return b.foot; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); }
  return (b.foot = [x0, z0, x1, z1]);
}
