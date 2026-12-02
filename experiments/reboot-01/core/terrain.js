// REBOOT-01 terrain: one continuous, city-neutral field for the whole 4608 m world (no chunks). A meandering river; the
// sea is the irregular island coastline (islandSignedDist) only. `wet` is a signed distance-like field in metres (negative = water); height
// rises gently away from the water. Rasterised once at 6 m (M1: 4608 m world, 769 x 769 samples; Round 4 used 4 m at 3072 m) and sampled bilinearly by every later stage.
import { hash32, stream, fbm, valueNoise, smoothstep, clamp } from './rng.js';

export const WORLD = 4608; export const GRID = 256; export const GRID_N = 18; export const RASTER = 6; export const RN = WORLD / RASTER + 1;
export const WATER_Y = -0.35;

function riverModel(seed) {
  const r = stream(hash32(seed, 101));
  const axis = r() < 0.5 ? 'x' : 'z'; const base = WORLD * (0.32 + 0.36 * r()); const amp = 170 + 130 * r(); const lambda = 1700 + 900 * r(); const phase = r() * Math.PI * 2;
  // The legacy straight-edge sea along one sheet side (hasSea / side) is gone: the irregular island coastline
  // (islandSignedDist) is the only sea. `wet` is the river alone; hasSea stays false in the metadata for compatibility.
  const centre = t => base + amp * Math.sin((t / lambda) * Math.PI * 2 + phase) + 140 * (fbm(seed + 3, t / 600, 0.5, 3) - 0.5) * 2;
  return { axis, base, amp, lambda, phase, hasSea: false, centre };
}
const riverHalfWidth = (seed, t) => 36 + 34 * valueNoise(seed + 9, t / 520, 0.3);
// Land height from the river distance w (m) and the island coast distance cs (m): relief eases down to a low coastal
// plain over the last COAST_PLAIN_M metres inland, so the island meets the sea without a cliff anywhere on its shore.
const COAST_PLAIN_M = 420;
function heightFrom(seed, w, x, z, cs, mts = null) {
  if (w < 0) return -0.6 + 0.03 * Math.max(w, -80);
  const rise = smoothstep(30, 520, w); const h = 1.1 + 0.004 * Math.min(w, 900) + (rise > 0 ? 17 * (fbm(seed + 55, x / 1150, z / 1150, 4) - 0.32) * rise : 0);
  const base = Math.max(0.9, 0.9 + (h - 0.9) * smoothstep(0, COAST_PLAIN_M, cs));
  return mts && mts.length ? base + mountainHeight(seed, mts, x, z, w, cs) : base;
}
// Two or three seeded massifs with bowed spines, glacial saddles, faceted upper faces and broad foothill aprons.
// The mountain contribution eases to zero at the river and coast setbacks, preserving the original lowland surface.
const FOOT = 1.9; // foothill apron reach, in multiples of the massif half-width R
const COAST_TAPER_M = 300;
export const MOUNTAIN = Object.freeze({ minMassifs: 2, maxMassifs: 3, minPeakM: 190, maxPeakM: 240, cliffDeg: 28, terraceDeg: 12, riverClearM: 150, coastClearM: 560, minGapM: 1150, taperWetM: Object.freeze([150, 265]) });
const mountainCache = new Map();
export function mountainModel(seed) {
  const key = Number(seed) || 0; const hit = mountainCache.get(key); if (hit) return hit;
  let m = modelCache.get(key); if (!m) { m = riverModel(key); modelCache.set(key, m); }
  const r = stream(hash32(key, 307)); const want = MOUNTAIN.minMassifs + Math.floor(r() * (MOUNTAIN.maxMassifs - MOUNTAIN.minMassifs + 1)); const out = [];
  for (let tries = 0; tries < 260 && out.length < want; tries++) {
    const a = r() * Math.PI * 2, rad = 300 + r() * 1700; const cx = WORLD / 2 + Math.cos(a) * rad, cz = WORLD / 2 + Math.sin(a) * rad;
    const th = r() * Math.PI, len = 750 + r() * 850, R = 220 + r() * 120, peak = MOUNTAIN.minPeakM + r() * (MOUNTAIN.maxPeakM - MOUNTAIN.minPeakM);
    const bend = (r() - 0.5) * 0.5 * len, pass = 0.33 + 0.34 * r(); // crest bow (m, sideways at mid-ridge) and the alpine pass position (0..1)
    const ux = Math.cos(th), uz = Math.sin(th);
    const ax = cx - ux * len / 2, az = cz - uz * len / 2, bx = cx + ux * len / 2, bz = cz + uz * len / 2, mx = cx - uz * bend, mz = cz + ux * bend;
    let ok = true;
    for (let k = 0; k <= 12 && ok; k++) { const t = k / 12, u = t * 2; const [px, pz] = u <= 1 ? [ax + (mx - ax) * u, az + (mz - az) * u] : [mx + (bx - mx) * (u - 1), mz + (bz - mz) * (u - 1)];
      for (let q = 0; q < 8 && ok; q++) { const qa = q * Math.PI / 4, sx = px + Math.cos(qa) * R * 1.1, sz = pz + Math.sin(qa) * R * 1.1;
        if (sx < 160 || sz < 160 || sx > WORLD - 160 || sz > WORLD - 160) ok = false;
        else if (islandSignedDist(key, sx, sz) < MOUNTAIN.coastClearM || wetAtExact(key, m, sx, sz) < MOUNTAIN.riverClearM) ok = false; } }
    if (!ok || out.some(o => Math.hypot(o.cx - cx, o.cz - cz) < MOUNTAIN.minGapM + (o.len + len) / 4)) continue;
    out.push(Object.freeze({ id: out.length + 1, cx: +cx.toFixed(1), cz: +cz.toFixed(1), ax, az, bx, bz, mx, mz, len: +len.toFixed(1), R: +R.toFixed(1), peak: +peak.toFixed(1), th: +th.toFixed(4), pass: +pass.toFixed(3), s: hash32(key, 311, out.length) % 65536 }));
  }
  const res = Object.freeze(out); mountainCache.set(key, res); return res;
}
// distance from (x, z) to segment (ax, az)-(bx, bz) and the segment parameter of the closest point
function segNear(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az; const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); return [Math.hypot(x - ax - dx * t, z - az - dz * t), t]; }
// Height (m) the massifs add at (x, z), given the river distance w and the coast distance cs at that point.
export function mountainHeight(seed, mts, x, z, w = 1e4, cs = 1e4) {
  const taper = smoothstep(MOUNTAIN.taperWetM[0], MOUNTAIN.taperWetM[1], w)
    * smoothstep(MOUNTAIN.coastClearM, MOUNTAIN.coastClearM + COAST_TAPER_M, cs);
  if (taper <= 0) return 0;
  let best = 0;
  for (const M of mts) {
    const reach = M.R * FOOT + M.len / 2 + Math.abs(M.mx - M.cx) + Math.abs(M.mz - M.cz); if (Math.abs(x - M.cx) > reach || Math.abs(z - M.cz) > reach) continue;
    // bowed crest: two segments A -> M -> B; t runs 0..1 along the whole crest
    const [d1, t1] = segNear(x, z, M.ax, M.az, M.mx, M.mz), [d2, t2] = segNear(x, z, M.mx, M.mz, M.bx, M.bz);
    const s = Math.min(d1, d2) / M.R;
    if (s >= FOOT) continue;
    // Blend along-spine coordinates at the bend to avoid a height discontinuity across its bisector.
    const bend = smoothstep(-0.24 * M.R, 0.24 * M.R, d1 - d2);
    const t = ((1 - bend) * t1 + bend * (1 + t2)) / 2;
    const crest = M.peak * (0.67 + 0.33 * Math.sin(Math.PI * t))
      * (0.91 + 0.09 * valueNoise(seed + M.s + 1, t * 5.4, 0.5));
    const pass = Math.exp(-(((t - M.pass) / (0.106 + 0.04 * s)) ** 2));
    const ridged = 1 - Math.abs(fbm(seed + M.s + 2, x / 155, z / 155, 3) * 2 - 1);
    const spurs = smoothstep(0, 0.5, s) * (1 - smoothstep(0.7, 1.35, s));
    const flank = 1 - smoothstep(0, 1, s / (1.26 + 0.10 * ridged));
    const foot = 0.11 * (1 - smoothstep(0, FOOT, s));
    const h = crest * (0.89 * flank + foot + 0.10 * spurs * ridged ** 3) * (1 - 0.49 * pass);
    if (h > best) best = h;
  }
  return best * taper;
}
// Ground slope in degrees from the rasterised height (central differences over +/- e metres).
export function slopeDegAt(T, x, z, e = RASTER) {
  const gx = (heightAt(T, x + e, z) - heightAt(T, x - e, z)) / (2 * e), gz = (heightAt(T, x, z + e) - heightAt(T, x, z - e)) / (2 * e);
  return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
}
function wetAtExact(seed, m, x, z) {
  const t = m.axis === 'x' ? x : z; const c = m.axis === 'x' ? z : x;
  const c0 = m.centre(t); const slope = (m.centre(t + 4) - m.centre(t - 4)) / 8;
  return Math.abs(c - c0) / Math.sqrt(1 + slope * slope) - riverHalfWidth(seed, t);
}
const modelCache = new Map();
// Exact (unrasterised) wet / height at any point, including the coastal skirt outside [0, WORLD]^2. At raster vertices it
// returns exactly the buildTerrain values, so render.js's skirt joins the core sheet without a seam.
export function terrainSample(seed, x, z) {
  let m = modelCache.get(seed); if (!m) { m = riverModel(seed); modelCache.set(seed, m); }
  const wet = wetAtExact(seed, m, x, z); return { wet, height: heightFrom(seed, wet, x, z, islandSignedDist(seed, x, z), mountainModel(seed)) };
}
export function buildTerrain(seed) {
  const m = riverModel(seed); const mts = mountainModel(seed); const n = RN; const wet = new Float32Array(n * n); const height = new Float32Array(n * n);
  // The river centre line and half width vary along ONE axis only, so they are evaluated once per raster row / column
  // with exactly the formulas of wetAtExact (identical values, ~4x faster).
  const c0 = new Float64Array(n), sl = new Float64Array(n), hw = new Float64Array(n);
  for (let i = 0; i < n; i++) { const t = i * RASTER; c0[i] = m.centre(t); sl[i] = (m.centre(t + 4) - m.centre(t - 4)) / 8; hw[i] = riverHalfWidth(seed, t); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * RASTER, z = j * RASTER; const ti = m.axis === 'x' ? i : j; const c = m.axis === 'x' ? z : x;
    const w = Math.abs(c - c0[ti]) / Math.sqrt(1 + sl[ti] * sl[ti]) - hw[ti];
    const k = j * n + i; wet[k] = w; height[k] = heightFrom(seed, w, x, z, islandSignedDist(seed, x, z), mts);
  }
  const T = { seed, n, step: RASTER, wet, height, river: { axis: m.axis, hasSea: false } }; T.mountain = mountainStats(T, mts); return T;
}
function bilinear(T, arr, x, z) {
  const fx = clamp(x / T.step, 0, T.n - 1.0001), fz = clamp(z / T.step, 0, T.n - 1.0001); const i = Math.floor(fx), j = Math.floor(fz); const u = fx - i, v = fz - j; const n = T.n; const k = j * n + i;
  return (arr[k] * (1 - u) + arr[k + 1] * u) * (1 - v) + (arr[k + n] * (1 - u) + arr[k + n + 1] * u) * v;
}
const inCore = (x, z) => x >= 0 && x <= WORLD && z >= 0 && z <= WORLD;
export const wetAt = (T, x, z) => (inCore(x, z) ? bilinear(T, T.wet, x, z) : terrainSample(T.seed, x, z).wet);
export const heightAt = (T, x, z) => (inCore(x, z) ? bilinear(T, T.height, x, z) : terrainSample(T.seed, x, z).height);
export const isWater = (T, x, z) => wetAt(T, x, z) < 0;
// Mountain summary for telemetry: massifs, the highest raster sample, and the land area (ha) of cliff (> cliffDeg) and
// terraced (terraceDeg..cliffDeg) ground inside the massif boxes, counted on a 12 m sub-grid of the raster.
function mountainStats(T, mts) {
  let peak = 0, pk = 0; for (let k = 0; k < T.height.length; k++) if (T.height[k] > peak) { peak = T.height[k]; pk = k; }
  let cliff = 0, terrace = 0; const st = 2 * T.step, cell = st * st / 1e4; const box = M => M.R * FOOT + M.len / 2 + Math.abs(M.mx - M.cx) + Math.abs(M.mz - M.cz);
  for (const M of mts) { const r = box(M);
    for (let z = Math.max(st, M.cz - r); z < Math.min(WORLD - st, M.cz + r); z += st) for (let x = Math.max(st, M.cx - r); x < Math.min(WORLD - st, M.cx + r); x += st) {
      if (mts.some(o => o.id < M.id && Math.abs(x - o.cx) <= box(o) && Math.abs(z - o.cz) <= box(o))) continue; // count each sample once
      if (bilinear(T, T.wet, x, z) < 0) continue; const d = slopeDegAt(T, x, z); if (d > MOUNTAIN.cliffDeg) cliff += cell; else if (d >= MOUNTAIN.terraceDeg) terrace += cell; } }
  return { massifs: mts.map(M => ({ id: M.id, x: M.cx, z: M.cz, peak: M.peak, len: M.len, R: M.R })), peakM: +peak.toFixed(1), peakAt: [(pk % T.n) * T.step, Math.floor(pk / T.n) * T.step], cliffHa: +cliff.toFixed(1), terraceHa: +terrace.toFixed(1) };
}
// N1 render-only shoreline: the drawn ground eases from the water plane (WATER_Y) to the land height across wet -4..4 m,
// so the 6 m raster never shows a one-cell vertical step along a curved bank. Sign is preserved (land >= 0.27 m, water
// <= -0.13 m), so every `ground >= 0` land test keeps its meaning. Does not feed any World signature.
export const shoreY = (w, h) => { if (w >= 4) return h > 0.08 ? h : 0.08; if (w <= -4) return WATER_Y; const t = clamp((w + 4) / 8, 0, 1); const k = t * t * (3 - 2 * t); return WATER_Y * (1 - k) + Math.max(0.08, h) * k; };
// Island coastline (single source of truth for gameplay AND rendering): signed metres inland of the shore (positive inside,
// 0 on the shoreline, negative in the sea). A polar radius around the sheet centre, mean ISLAND.meanR, modulated by six seeded
// cos / sin harmonics (k = 2, 3, 5, 7, 9, 13; total +/-460 m) gives bays, coves and peninsulas. There is no clamp to the
// [0, WORLD]^2 sheet: headlands run past the sheet edge (up to ~3000 m from the centre) onto render.js's coastal skirt, so
// the island never shows a square edge. ~210-216 of the 16 x 16 inner founding cells keep >= 512 m of coast (seeds 1..9999
// sampled). render.js uploads it per vertex (aCoast), so the drawn shore and the founding / growth limits in world.js agree.
export const ISLAND = Object.freeze({ meanR: 2660 });
const ISLAND_H = [[2, 115, 1.3, 0.4, 0], [3, 95, 2.1, 1.9, 1], [5, 86, 3.7, 2.6, 0], [7, 70, 0.9, 4.1, 1], [9, 55, 4.3, 0.8, 0], [13, 40, 2.7, 5.3, 1]]; // [k, amp m, seed mul, phase, sin?]
export const islandPhase = seed => ((Number(seed) || 0) * 0.618034) % (2 * Math.PI);
const islandRadius = (s, a) => { let R = ISLAND.meanR; for (const [k, amp, m, ph, sn] of ISLAND_H) { const t = k * a + m * s + ph; R += amp * (sn ? Math.sin(t) : Math.cos(t)); } return R; };
export function islandSignedDist(seed, x, z) {
  const s = islandPhase(seed); const dx = x - WORLD / 2, dz = z - WORLD / 2;
  return islandRadius(s, Math.atan2(dz, dx)) - Math.hypot(dx, dz);
}
// Harbors: HARBOR.count points on the real island shoreline (coast = 0), anywhere around it (headlands and coves may lie
// outside [0, WORLD]^2; render.js's coastal skirt draws that ground). Picked greedily by cove depth (the polar radius dips
// below its neighbours = a sheltered bay), at least minGapRad apart in bearing and minGapM apart in metres (both relaxed only
// if a seed has too few coves). (nx, nz) is the outward sea normal. Pure function of the seed; render-only, never hashed.
export const HARBOR = Object.freeze({ count: 4, minGapRad: 1.2, minGapM: 1100, coveSpanRad: 0.14 });
const harborCache = new Map();
const angGap = (a, b) => { const d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
export function islandHarbors(seed) {
  const key = Number(seed) || 0; const hit = harborCache.get(key); if (hit) return hit;
  const s = islandPhase(key), c = WORLD / 2, N = 720, d = HARBOR.coveSpanRad; const cand = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2; const R = islandRadius(s, a);
    cand.push({ x: c + Math.cos(a) * R, z: c + Math.sin(a) * R, a, cove: islandRadius(s, a - d) + islandRadius(s, a + d) - 2 * R });
  }
  cand.sort((p, q) => q.cove - p.cove || p.a - q.a);
  const out = [];
  for (let k = 1; out.length < HARBOR.count && k > 0.2; k *= 0.8)
    for (const p of cand) { if (out.length >= HARBOR.count) break; if (out.some(o => o === p || angGap(o.a, p.a) < HARBOR.minGapRad * k || Math.hypot(o.x - p.x, o.z - p.z) < HARBOR.minGapM * k)) continue; out.push(p); }
  const res = out.slice(0, HARBOR.count).sort((p, q) => p.a - q.a).map((p, i) => {
    const e = 2, gx = islandSignedDist(key, p.x + e, p.z) - islandSignedDist(key, p.x - e, p.z), gz = islandSignedDist(key, p.x, p.z + e) - islandSignedDist(key, p.x, p.z - e); const l = Math.hypot(gx, gz) || 1;
    return Object.freeze({ id: i + 1, x: +p.x.toFixed(2), z: +p.z.toFixed(2), nx: -gx / l, nz: -gz / l, cove: +p.cove.toFixed(1) });
  });
  harborCache.set(key, res); return res;
}
// Island-wide macro-infrastructure: a continuous coastal ring arterial (~145 m inland of the irregular shore) plus
// feeder roads linking each of the 4 harbors to the ring. Pure function of seed; render-only.
export function islandInfrastructure(seed) {
  const key = Number(seed) || 0, s = islandPhase(key), c = WORLD / 2, N = 144, inset = 145;
  const ring = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, R = islandRadius(s, a) - inset;
    ring.push([c + Math.cos(a) * R, c + Math.sin(a) * R]);
  }
  const harbors = islandHarbors(key);
  const feeders = harbors.map(h => {
    const start = [h.x - h.nx * 24, h.z - h.nz * 24];
    let best = ring[0], bd = Infinity;
    for (const p of ring) { const d = Math.hypot(p[0] - start[0], p[1] - start[1]); if (d < bd) { bd = d; best = p; } }
    return [start, best];
  });
  return { ring, feeders };
}
