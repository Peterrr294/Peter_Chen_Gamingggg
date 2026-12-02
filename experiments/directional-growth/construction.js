// A City of Cities — GROWTH-02A construction sequence (page only; never talks to the worker, never changes the world).
//
// Every frame is drawn from the artifacts the worker sent for a COMMITTED region or seam: terrain raster, road
// polylines, block polygons, parcel polygons, building footprints and heights. Nothing is proxy geometry. A region is
// generated in one synchronous generator call, so its stages arrive together when it is committed; the sequence below
// is a playback of those recorded stages, started live as each region commits (while the worker computes the next one).
// Land use is not a stage: this world has no authoritative program data.
//
// Building volumes use an oblique projection: a footprint is drawn at its real height h as a roof shifted up by
// h · OBLIQUE on screen, with walls between footprint and roof. The settled map uses the same function at full height,
// so the end of the sequence is the instant-render picture.
export const OBLIQUE = 0.4; // screen units of roof offset per metre of height (per unit of view scale)
export const PAD_M = 56; // m above a region that roofs may reach (tallest Manhattan building ≈ 115 m × 0.4 + margin)
export const STAGES = Object.freeze([
  ['terrain and water', 0, 350], ['roads', 350, 1600], ['blocks', 1600, 2100], ['parcels', 2100, 3000], ['building footprints', 3000, 3500], ['3D extrusion', 3500, 4400],
]);
export const SEAM_STAGES = Object.freeze([['replaced fragments', 0, 600], ['completed block', 600, 1000], ['parcels', 1000, 1800], ['building footprints', 1800, 2300], ['3D extrusion', 2300, 3200]]);
const REGION_MS = STAGES.at(-1)[2]; const SEAM_MS = SEAM_STAGES.at(-1)[2];
// the pre-rendered layer each region stage composes (the page draws them progressively when the region commits)
export const STAGE_LAYER = Object.freeze([[350, 1600, 'roads'], [1600, 2100, 'blocks'], [2100, 3000, 'parcels'], [3000, 3500, 'foot'], [3500, 3800, 'h33'], [3800, 4100, 'h66'], [4100, 4400, 'final']]);
export const LAYERS = Object.freeze(['roads', 'blocks', 'parcels', 'foot', 'ground', 'h33', 'h66', 'final']);
const clamp01 = v => Math.max(0, Math.min(1, v));
const ease = t => 1 - (1 - t) ** 3;

// ---------- shared drawing ----------
const path = (c, a, P2, close = true) => { c.beginPath(); for (let i = 0; i < a.length; i += 2) { const [x, y] = P2(a[i], a[i + 1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); } if (close) c.closePath(); };
// restrained palette: light warm roofs for low buildings, cooler and darker with height; walls are the roof tone shaded
export const buildingTone = h => { const t = Math.min(1, h / 100); return [Math.round(226 - 96 * t), Math.round(221 - 90 * t), Math.round(212 - 74 * t)]; };
// GROWTH-02B ?debug=morphology: roof and wall tint by the morphology rule (b.m); off by default, so the normal picture is unchanged.
let morphTint = false; export const setMorphologyTint = on => { morphTint = Boolean(on); };
const TINT = { 1: [196, 120, 92], 2: [150, 70, 60], 3: [96, 150, 170], 4: [50, 100, 140] };
const toneOf = b => (morphTint ? TINT[b.m] ?? [200, 200, 200] : buildingTone(b.h));
// One building: walls (each footprint edge to its roof edge, shaded by facing), then the roof. hm = height drawn (m).
export function drawBuilding(c, b, P2, scale, hm) {
  const a = b.p; const n = a.length / 2; const dy = -hm * OBLIQUE * scale; const [r, g, bl] = toneOf(b);
  if (hm > 0.2) for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n; const [x1, y1] = P2(a[2 * i], a[2 * i + 1]); const [x2, y2] = P2(a[2 * j], a[2 * j + 1]);
    const nx = (a[2 * j + 1] - a[2 * i + 1]); const shade = 0.8 + 0.08 * Math.sign(nx) * Math.min(1, Math.abs(nx) / 4);
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x2, y2 + dy); c.lineTo(x1, y1 + dy); c.closePath();
    c.fillStyle = `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(bl * shade)})`; c.fill();
  }
  c.beginPath(); for (let i = 0; i < n; i += 1) { const [x, y] = P2(a[2 * i], a[2 * i + 1]); if (i) c.lineTo(x, y + dy); else c.moveTo(x, y + dy); } c.closePath();
  c.fillStyle = `rgb(${r},${g},${bl})`; c.fill();
  if (scale >= 0.6) { c.strokeStyle = 'rgba(60,62,68,.35)'; c.lineWidth = Math.min(1, 0.5 * scale); c.stroke(); }
}
// Painter order: buildings further south (larger z) are drawn later, so their walls cover the roofs behind them.
export const southOrder = list => list.map((b, i) => { let z = -Infinity; for (let k = 1; k < b.p.length; k += 2) z = Math.max(z, b.p[k]); return [z, i]; }).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[1]);
export function drawRoads(c, roads, P2, scale, upto = roads.length) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (let i = 0; i < upto; i += 1) { const e = roads[i]; if (e.k !== 'canal') continue; c.strokeStyle = 'rgb(120,170,196)'; c.lineWidth = Math.max(1, e.w * scale * 0.8); path(c, e.p, P2, false); c.stroke(); }
  for (let i = 0; i < upto; i += 1) { const e = roads[i]; if (e.k === 'canal') continue; c.strokeStyle = '#b9b2a4'; c.lineWidth = Math.max(1.2, e.w * scale) + 1.2; path(c, e.p, P2, false); c.stroke(); }
  for (let i = 0; i < upto; i += 1) { const e = roads[i]; if (e.k === 'canal') continue; c.strokeStyle = '#fbfaf6'; c.lineWidth = Math.max(0.8, e.w * scale); path(c, e.p, P2, false); c.stroke(); }
}

// ---------- order of appearance (deterministic, from the region's own geometry) ----------
// Roads: primary first, then the rest by distance from the edge the region grew from (the origin: from its centre),
// links last. Blocks and their parcels in the same spatial order.
export function constructionOrder(r) {
  const half = r.grid.size / 2; const cx = r.grid.originX; const cz = r.grid.originZ;
  const parent = r.parentDir ?? null; // 'minX' | 'maxX' | 'minZ' | 'maxZ' | null
  const dist = (x, z) => (parent === 'minX' ? x - (cx - half) : parent === 'maxX' ? cx + half - x : parent === 'minZ' ? z - (cz - half) : parent === 'maxZ' ? cz + half - z : Math.hypot(x - cx, z - cz));
  const mid = a => { let x = 0; let z = 0; const n = a.length / 2; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; } return [x / n, z / n]; };
  const rank = e => (e.k === 'canal' ? 0 : e.c === 'primary' ? 1 : e.link ? 3 : 2);
  const roads = r.roads.map((e, i) => [rank(e), dist(...mid(e.p)), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(x => r.roads[x[2]]);
  const blocks = (r.blocks ?? []).map((b, i) => [dist(...mid(b.p)), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[1]);
  const blockRank = new Map(blocks.map((bi, k) => [bi, k]));
  const parcels = r.parcels.map((p, i) => [blockRank.get(r.parcelBlock?.[i]) ?? blocks.length, dist(...mid(p)), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(x => x[2]);
  const buildings = r.buildings.map((b, i) => [dist(...mid(b.p)), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[1]);
  return { roads, blocks, parcels, buildings };
}

// ---------- the sequencer ----------
export function createConstruction({ now = () => performance.now() } = {}) {
  const jobs = []; // { kind: 'region' | 'seam', id, t0, data, label }
  let enabled = true; let lastEvent = null; let recording = null;
  const api = {
    get enabled() { return enabled; }, set enabled(v) { enabled = v; if (!v) api.skip(); },
    get active() { return jobs.length > 0; },
    regionActive: id => jobs.some(j => j.kind === 'region' && j.id === id),
    seamRegions: () => new Set(jobs.filter(j => j.kind === 'seam').flatMap(j => j.data.regions)),
    beginEvent(mode) { recording = { regions: [], seams: [], mode }; },
    endEvent() { if (recording && (recording.regions.length || recording.seams.length)) lastEvent = recording; recording = null; },
    lastEvent: () => lastEvent,
    // a committed region (live: as the worker commits it; replay: from the recorded artifacts)
    addRegion(r, meta, mode = 'live', layers = null) {
      if (recording && mode === 'live') recording.regions.push({ id: r.chunkId, meta });
      if (!enabled) return;
      const start = Math.max(now(), ...jobs.filter(j => j.kind === 'seam' && j.data.regions.includes(r.chunkId)).map(j => j.t0 + SEAM_MS));
      jobs.push({ kind: 'region', id: r.chunkId, t0: start, meta, mode, layers, waitMs: 0, last: now() });
    },
    addSeam(data, mode = 'live') {
      if (recording && mode === 'live') recording.seams.push(data);
      if (!enabled) return;
      const after = Math.max(now(), ...jobs.filter(j => j.kind === 'region' && data.regions.includes(j.id)).map(j => j.t0 + REGION_MS));
      jobs.push({ kind: 'seam', id: data.id, t0: after, data, mode });
    },
    skip() { jobs.length = 0; },
    // Advance; returns ids of regions whose job just finished (so the caller can drop temporary caches).
    tick() {
      const t = now(); const done = [];
      for (let i = jobs.length - 1; i >= 0; i -= 1) {
        const j = jobs[i];
        if (j.kind === 'seam' && j.data.ready && !j.data.ready()) { const dt = t - (j.last ?? t); j.t0 += dt; j.waitMs = (j.waitMs ?? 0) + dt; } // its pre-seam caches are still being drawn
        if (j.kind === 'seam') j.last = t;
        if (j.kind === 'region' && j.layers) { // hold the clock while the layer the current stage needs is still being drawn
          const el = t - j.t0; const need = STAGE_LAYER.find(([a, b]) => el >= a && el < b)?.[2];
          if (need && !j.layers.ready(need)) { const dt = t - j.last; j.t0 += dt; j.waitMs += dt; }
          j.last = t;
        }
        if (t - j.t0 >= (j.kind === 'region' ? REGION_MS : SEAM_MS)) { done.push(j); jobs.splice(i, 1); }
      }
      return done;
    },
    jobs: () => jobs.slice(),
    stageOf(j) { const t = now() - j.t0; const S = j.kind === 'region' ? STAGES : SEAM_STAGES; if (t < 0) return 'waiting'; return (S.find(([, a, b]) => t >= a && t < b) ?? S.at(-1))[0]; },
    // draw one region job: rect = the region on screen [x, y, w] (headroom pad above), layers = its pre-rendered stages
    drawRegion(c, j, r, rect, pad) {
      const t = now() - j.t0; if (t < 0) return; const L = j.layers; const [x, y, w] = rect;
      const frac = (a, b) => clamp01((t - a) / (b - a)); const put = (name, alpha = 1) => { const cv = L.get(name); if (!cv) return; c.save(); c.globalAlpha = alpha; c.drawImage(cv, x, y - pad, w, w + pad); c.restore(); };
      const sweep = (f, fn) => { c.save(); const p = j.meta?.parentDir ?? null; c.beginPath(); if (p === 'minX') c.rect(x, y - pad, w * f, w + pad); else if (p === 'maxX') c.rect(x + w * (1 - f), y - pad, w * f, w + pad); else if (p === 'minZ') c.rect(x, y - pad, w, pad + w * f); else if (p === 'maxZ') c.rect(x, y + w * (1 - f) - pad, w, w * f + pad); else c.arc(x + w / 2, y + w / 2, Math.max(1, w * 0.75 * f), 0, 2 * Math.PI); c.clip(); fn(); c.restore(); };
      c.save(); c.globalAlpha = frac(0, 350); c.imageSmoothingEnabled = true; const half = r.grid.size / 2; c.drawImage(r.terrain, x, y, w, w); c.restore();
      if (t >= 3500) { put('ground'); put(t < 3800 ? 'h33' : t < 4100 ? 'h66' : 'final'); return; }
      if (t >= 350) sweep(t < 1600 ? ease(frac(350, 1550)) : 1, () => put('roads'));
      if (t >= 1600) sweep(t < 2100 ? ease(frac(1600, 2050)) : 1, () => put('blocks', 0.9));
      if (t >= 2100) sweep(t < 3000 ? ease(frac(2100, 2950)) : 1, () => put('parcels'));
      if (t >= 3000) sweep(ease(frac(3000, 3450)), () => put('foot'));
    },
    // draw one seam job: replaced fragments shrink away, then the completed block, its parcels, footprints, extrusion
    drawSeam(c, j, P2, scale) {
      const t = now() - j.t0; if (t < 0) return; const d = j.data; const frac = (a, b) => clamp01((t - a) / (b - a));
      if (t < 600) { const e = 1 - ease(frac(0, 600)); for (const b of d.removedOrder) drawBuilding(c, d.removed[b], P2, scale, d.removed[b].h * e); return; }
      c.save(); c.strokeStyle = '#1a9e5c'; c.lineWidth = Math.max(1, 1.6 * scale); c.fillStyle = 'rgba(222,214,196,.55)'; for (const b of d.blocks) { path(c, b, P2); c.fill(); if (t < 2300) c.stroke(); } c.restore();
      if (t >= 1000) { const k = Math.ceil(d.parcels.length * frac(1000, 1750)); c.save(); c.strokeStyle = t < 1800 ? 'rgba(140,110,60,.75)' : 'rgba(34,37,43,.16)'; c.lineWidth = Math.max(0.4, 0.6 * scale); for (let i = 0; i < k; i += 1) { path(c, d.parcels[i], P2); c.stroke(); } c.restore(); }
      if (t >= 1800) { const k = t < 2300 ? Math.ceil(d.buildings.length * frac(1800, 2250)) : d.buildings.length; const e = t < 2300 ? 0 : ease(frac(2300, 3150)); for (const i of d.buildingOrder) if (i < k) drawBuilding(c, d.buildings[i], P2, scale, d.buildings[i].h * e); }
    },
  };
  return api;
}
