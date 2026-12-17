// REBOOT-01 block morphology. One development unit = one planned block. Everything is computed on a 1.67 m sub-grid (SUB = 24) in
// lattice space (the block is an exact polyomino there) and mapped to the world through the same continuous bilinear warp
// as the streets, so footprints follow the deformed streets exactly. Local, bounded work: ~1 ms per block.
// Shared rule set, DNA-weighted per position (never a preset per block):
//   frontage lots   - every lot belongs to the street, canal or water edge nearest to it; lot width from the local DNA mix
//   corners         - a square corner lot where two streets meet on a convex block corner
//   ring + yards    - buildings occupy a frontage ring of DNA-dependent depth; the rest of each lot is its rear yard /
//                     corte, so perimeter blocks get real courtyards
//   waterfront      - Venice-weighted lots rise straight from the water; Manhattan-weighted lots keep a quay promenade
//   height          - Manhattan: floors grow toward its core and on avenues / corners (podium + tower in the core);
//                     Venice: 3-5 floors, +1 on water and corners; mixed positions blend the two geometrically
import { hash01, smoothstep, clamp } from './rng.js';
import { wetAt, heightAt } from './terrain.js';
import { getCityDNA, templateOf } from './cityRegistry.js';
import { blockZone, fitness, lotZone, usesCityZoning, rhythmHeight, zoneProportions, FACADE_ZONE, ZONES } from './zoning.js';
import { SUB, SUB_M, C, widthOf, walkOf, cellEdges, cellNodes, nodeSpokes, edgeNodes, bilin, influenceAt, isRoad, nid } from './plan.js';

// Sub-cell counts are kept in metres: minLotCells = the 75 m2 minimum built lot (12 cells at the old 2.5 m sub-grid).
const M2 = SUB_M * SUB_M; const cellsFor = m2 => Math.round(m2 / M2); const subFor = m => Math.round(m / SUB_M);
export const MORPH = Object.freeze({ depthM: 21, depthCoreM: 30, depthV: 12.5, frontM: 9.5, frontCoreM: 24, frontV: 8, minLotCells: cellsFor(75) });
const SMALL_FLOOR_PLATE = { santorini: cellsFor(33), kyoto: cellsFor(48), tokyo: cellsFor(48) };
// Barcelona Eixample chamfer: the 45 degree cut leg (m) along each building line at a convex street corner.
export const CHAMFER_M = 11;
// Class 10 crossover: a lot inherits discrete genes from its two strongest DNAs once the second reaches this share.
export const CROSSOVER_MIN_SHARE = 0.15;
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; const l2 = dx * dx + dz * dz || 1; const t = clamp(((x - ax) * dx + (z - az) * dz) / l2); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

export function fineToWorld(plan, gx, gy) {
  const F = plan.F; const I = clamp(Math.floor(gx / SUB), 0, F.NI - 1), J = clamp(Math.floor(gy / SUB), 0, F.NJ - 1);
  const q = [nid(F, I, J), nid(F, I + 1, J), nid(F, I, J + 1), nid(F, I + 1, J + 1)]; return bilin(plan.nx, plan.nz, q, gx / SUB - I, gy / SUB - J);
}
// edge width / walk use the influence at the edge midpoint (or the value frozen when the edge was built)
export function edgeProfile(plan, world, e) {
  const fr = world.frozenEdges.get(e); const k = fr ? fr[0] : plan.cls[e]; let sM = fr ? fr[1] : null;
  if (sM == null) { const [a, b] = edgeNodes(plan.F, e); sM = influenceAt(world.origins, (plan.nx[a] + plan.nx[b]) / 2, (plan.nz[a] + plan.nz[b]) / 2).sM; }
  return { k, sM, w: widthOf(k, sM), walk: walkOf(k, sM) };
}

// D2 Skyline Density: a pure, deterministic height scaling of committed geometry, y1 = base + (y1 - base) * density, with
// base = the part's own y0 (lot ground). density 1 returns the geometry itself, so default worlds keep every hash.
export function generateBlock(T, plan, world, block, density = 1, directive = 'balanced') { const geo = generateBlockBase(T, plan, world, block, directive); return density === 1 ? geo : applyDensity(geo, density, world.legacyGrowth); }
export function applyDensity(geo, density, legacyGrowth = false) {
  if (density === 1) return geo; const s = v => v * density;
  const crownTops = new Map();
  const parts = geo.parts.map(p => {
    const meta = p.h == null ? {} : { h: s(p.h) };
    if (p.role !== 'crown') return { ...p, ...meta, y1: p.y0 + s(p.y1 - p.y0) };
    // Each successive crown sits on the previous cap and keeps its mechanical storey height.
    const lowerCap = legacyGrowth ? undefined : crownTops.get(`${p.lot}:${p.y0}`);
    const y0 = lowerCap ?? p.ground + s(p.y0 - p.ground);
    const y1 = y0 + (p.y1 - p.y0);
    crownTops.set(`${p.lot}:${p.y1}`, y1);
    return { ...p, ...meta, y0, y1 };
  });
  return { ...geo, parts, density, stats: { ...geo.stats, heightP50: +(geo.stats.heightP50 * density).toFixed(1), heightMax: +(geo.stats.heightMax * density).toFixed(1) } };
}
function generateBlockBase(T, plan, world, block, directive) {
  const t0 = performance.now(); const F = plan.F; const { nx, nz } = plan; const NI = F.NI; const seed = world.seed;
  let I0 = 1e9, I1 = -1, J0 = 1e9, J1 = -1; for (const c of block.cells) { const I = c % NI, J = Math.floor(c / NI); I0 = Math.min(I0, I); I1 = Math.max(I1, I); J0 = Math.min(J0, J); J1 = Math.max(J1, J); }
  const W = (I1 - I0 + 1) * SUB + 2, H = (J1 - J0 + 1) * SUB + 2; const N = W * H; // 1-cell padding
  const mask = new Uint8Array(N); const near = new Int32Array(N).fill(-1); // mask: 0 out, 1 buildable, 2 water, 3 carriageway, 4 quay, 5 sidewalk
  const prof = new Map(); const P = e => { let p = prof.get(e); if (!p) prof.set(e, (p = edgeProfile(plan, world, e))); return p; };
  const manh = world.origins.find(o => o.dna === 'manhattan');
  // street margins as axis-aligned bands in lattice space (metres converted with the cell's own spans), so frontages and
  // plate edges stay straight and parallel to the warped streets instead of stair-stepping on the sub-grid
  for (const c of block.cells) {
    const I = c % NI, J = Math.floor(c / NI); const q = cellNodes(F, c); const es = new Set(cellEdges(F, c)); for (const n of q) for (const [e] of nodeSpokes(F, n)) es.add(e);
    // metres per sub-cell ACROSS each edge family = perpendicular cell height (area / mean edge length), so sheared cells
    // never let a frontage reach into the carriageway; a 0.3 m safety pad absorbs the bilinear curvature
    const len = (a, b) => Math.hypot(nx[b] - nx[a], nz[b] - nz[a]); const area = Math.abs((nx[q[1]] - nx[q[2]]) * (nz[q[3]] - nz[q[0]]) - (nx[q[3]] - nx[q[0]]) * (nz[q[1]] - nz[q[2]])) / 2;
    // conservative on warped cells: the smallest perpendicular distance from either edge line to the opposite corners
    const pd = (a, b, p) => { const dx = nx[b] - nx[a], dz = nz[b] - nz[a]; return Math.abs((nx[p] - nx[a]) * dz - (nz[p] - nz[a]) * dx) / (Math.hypot(dx, dz) || 1); };
    const spanV = Math.min(pd(q[0], q[1], q[2]), pd(q[0], q[1], q[3]), pd(q[2], q[3], q[0]), pd(q[2], q[3], q[1])) / SUB, spanU = Math.min(pd(q[0], q[2], q[1]), pd(q[0], q[2], q[3]), pd(q[1], q[3], q[0]), pd(q[1], q[3], q[2])) / SUB; void area;
    const bands = []; for (const e of es) { const p = P(e); if (!p.k) continue; const hw = p.w / 2, m = hw + p.walk + 0.9; const canal = p.k === C.CANAL;
      if (e < F.NU) { const ie = e % NI, je = Math.floor(e / NI); bands.push([ie * SUB - hw / spanU, (ie + 1) * SUB + hw / spanU, je * SUB, 1, m / spanV, hw / spanV, e, canal]); }
      else { const k = e - F.NU; const ie = k % (NI + 1), je = Math.floor(k / (NI + 1)); bands.push([je * SUB - hw / spanV, (je + 1) * SUB + hw / spanV, ie * SUB, 0, m / spanU, hw / spanU, e, canal]); } }
    const ox = (I - I0) * SUB + 1, oy = (J - J0) * SUB + 1;
    for (let fy = 0; fy < SUB; fy++) for (let fx = 0; fx < SUB; fx++) {
      const i = (oy + fy) * W + ox + fx; const gx = I * SUB + fx + 0.5, gy = J * SUB + fy + 0.5;
      let best = 1e9, be = -1, carriage = false;
      for (const b of bands) { const along = b[3] ? gx : gy, across = Math.abs((b[3] ? gy : gx) - b[2]); if (along < b[0] - 0.5 || along > b[1] + 0.5 || across >= b[4] + 0.5) continue; /* the whole sub-cell, not its centre, must clear the band */ const d = across - b[4]; if (d < best) { best = d; be = b[6]; carriage = across < b[5]; /* canal: water inside hw, quay outside */ } }
      if (be >= 0) { mask[i] = carriage ? 3 : 5; near[i] = be; continue; }
      const [x, z] = bilin(nx, nz, q, (fx + 0.5) / SUB, (fy + 0.5) / SUB); if (wetAt(T, x, z) < 0) { mask[i] = 2; near[i] = -2; } else mask[i] = 1;
    }
  }
  // quay promenade: Manhattan-weighted waterfronts keep a setback; Venice-weighted lots rise from the water
  const { dominantDna: blockDna, shares: blockShares } = influenceAt(world.origins, block.cx, block.cz);
  const blockCity = getCityDNA(blockDna);
  const blockLandscape = blockCity?.morphology.landscapeStyle;
  const hasOthers = usesCityZoning(world.origins);
  const canCross = hasOthers && world.origins.length > 1;
  const directiveBias = canCross && directive !== 'balanced' ? world.directiveBias?.(directive)(block) : null;
  const minLotCells = (hasOthers && SMALL_FLOOR_PLATE[blockDna]) || MORPH.minLotCells;
  const riadRate = riadRateOf(hasOthers ? blockDna : null);
  // Courtyard gene: in a mixed block each lot inherits the court rule of one parent DNA (share-weighted hash).
  const blockPair = canCross ? crossParents(blockShares) : null;
  const plantedShore = blockLandscape === 'tree-lined-quays' || blockLandscape === 'riverwalks';
  const quay = Math.max(plantedShore ? 2 : 0, Math.round((1.2 + 7 * block.sM) / SUB_M)); let ring = []; for (let i = 0; i < N; i++) if (mask[i] === 2) ring.push(i);
  for (let s = 0; s < quay && ring.length; s++) { const next = []; for (const i of ring) for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < N && mask[j] === 1) { mask[j] = 4; near[j] = -2; next.push(j); } ring = next; }
  // Barcelona Eixample: convex street corners lose a 45 degree triangle of buildable sub-cells (a + b < chamferSpan, measured
  // from the building lines), which becomes corner sidewalk, so four chamfered blocks frame an octagonal intersection
  const chamfer = hasOthers && block.type === 'urban' && (blockDna === 'barcelona' || (blockShares.barcelona ?? 0) >= 0.45);
  if (chamfer) chamferCorners(plan, block, mask, near, W, P, I0, J0);
  const out = { key: block.key, type: block.type, sM: block.sM, sV: block.sV, parts: [], parcels: [], plates: [], trees: [], stats: null, ...(chamfer ? { chamfered: true } : {}), zone: blockZone(plan, world.origins, block, seed) };
  out.plates = groupLoops(trace(i => mask[i] === 1 || mask[i] === 4 || mask[i] === 5, W, H).map(l => ({ m: mapLoop(plan, l, I0, J0), hole: l.area > 0, l })));
  const worldPoint = (x, y) => fineToWorld(plan, x - 0.5 + I0 * SUB, y - 0.5 + J0 * SUB);
  const planting = landscapePlanter(T, plan, world, out, prof);
  if (block.type !== 'urban') {
    if (block.type === 'campo') planting(block.cx, block.cz, 'campo');
    else buildParkDesign(blockLandscape, blockDna, T, world, block, out, planting, out.streets);
    out.stats = stats(out, 0, block, performance.now() - t0);
    return out;
  }
  // distance to nearest non-buildable sub-cell, with its label (two-pass chamfer)
  const dist = new Float32Array(N), lab = new Int32Array(N);
  for (let i = 0; i < N; i++) { if (mask[i] === 1) { dist[i] = 1e9; lab[i] = -1; } else { dist[i] = 0; lab[i] = i; } }
  const relax = (i, j, w) => { if (j < 0 || j >= N || lab[j] < 0) return; const d = dist[j] + w; if (d < dist[i]) { dist[i] = d; lab[i] = lab[j]; } };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (mask[i] !== 1) continue; relax(i, i - 1, 1); relax(i, i - W, 1); relax(i, i - W - 1, 1.414); relax(i, i - W + 1, 1.414); }
  for (let y = H - 2; y >= 1; y--) for (let x = W - 2; x >= 1; x--) { const i = y * W + x; if (mask[i] !== 1) continue; relax(i, i + 1, 1); relax(i, i + W, 1); relax(i, i + W + 1, 1.414); relax(i, i + W - 1, 1.414); }
  // per-position DNA mix (block-level for lot geometry; building-level for heights)
  const dM = manh ? Math.hypot(block.cx - manh.x, block.cz - manh.z) : 1e9; const core = 1 - smoothstep(150, 1000, dM);
  const otherShare = hasOthers ? Math.max(0, 1 - block.sM - block.sV) : 0;
  const depthMan = MORPH.depthM + (MORPH.depthCoreM - MORPH.depthM) * core;
  // with other cities present, lot depth (arithmetic) and frontage (geometric) blend every DNA's registry values by the
  // block-centre shares; Manhattan keeps its core-dependent depth / frontage, Venice its MORPH values
  const blockMix = hasOthers ? lotMix(blockShares, core, out.zone) : null;
  const depthRatios = blockMix ? Object.fromEntries(ZONES.map(zone => [zone,
    Object.entries(blockShares).reduce((sum, [id, share]) => sum + share * zoneProportions(id, zone)[2], 0) || 1,
  ])) : {};
  const depth = blockMix ? blockMix.depth / SUB_M : (block.sM * depthMan + block.sV * MORPH.depthV + otherShare * MORPH.depthM) / SUB_M;
  const lotW = (fM, fV, sM) => blockMix ? blockMix.front : Math.exp(sM * Math.log(fM) + (1 - sM) * Math.log(fV));
  // corner lots: convex block corners where two street / canal edges meet
  const cornerOf = new Int32Array(N).fill(-1); const corners = new Map();
  for (const c of block.cells) {
    const I = c % NI, J = Math.floor(c / NI); const [eb, et, el, er] = cellEdges(F, c); const q = cellNodes(F, c); const ox = (I - I0) * SUB + 1, oy = (J - J0) * SUB + 1;
    for (const [n, ex, ey, sx, sy] of [[q[0], el, eb, 1, 1], [q[1], er, eb, -1, 1], [q[2], el, et, 1, -1], [q[3], er, et, -1, -1]]) {
      const px = P(ex), py = P(ey); if (!isFront(px.k) || !isFront(py.k)) continue;
      const span = Math.round(depth * 1.05 * (blockMix ? zoneProportions(blockDna, out.zone)[2] : 1)); const mx = Math.round((px.w / 2 + px.walk) / SUB_M) + span, my = Math.round((py.w / 2 + py.walk) / SUB_M) + span;
      if (mx > 2 * SUB || my > 2 * SUB) continue; corners.set(n, { ex, ey });
      const cx0 = sx > 0 ? ox : ox + SUB - 1, cy0 = sy > 0 ? oy : oy + SUB - 1; // the sub-cell touching the corner node
      for (let a = 0; a < mx; a++) for (let b = 0; b < my; b++) { const lx = cx0 + sx * a, ly = cy0 + sy * b; if (lx < 1 || ly < 1 || lx >= W - 1 || ly >= H - 1) continue; const i = ly * W + lx; if (mask[i] === 1 && cornerOf[i] < 0) cornerOf[i] = n; }
    }
  }
  // lot keys: corner > edge segment (breakpoints along the edge) > water frontage > back land
  const breaks = new Map(); const segOf = (e, t, sM) => {
    let b = breaks.get(e); if (!b) { const p = P(e); const f = lotW(MORPH.frontM + (MORPH.frontCoreM - MORPH.frontM) * core, MORPH.frontV, sM) * (p.k === C.CANAL ? 1.35 : 1); const n = Math.max(1, Math.round(40 / f)); const w = []; let s = 0; for (let k = 0; k < n; k++) { const v = 0.7 + 0.6 * hash01(seed, e, k, 3); w.push(v); s += v; } let acc = 0; b = w.map(v => (acc += v / s)); breaks.set(e, b); }
    let k = 0; while (k < b.length - 1 && t > b[k]) k++; return k;
  };
  const key = new Array(N); const front = new Map();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; if (mask[i] !== 1) continue; let k;
    if (cornerOf[i] >= 0) { k = 'c' + cornerOf[i]; front.set(k, { kind: 'corner', e: corners.get(cornerOf[i]).ex }); }
    else {
      const l = lab[i]; const lm = mask[l];
      if (lm === 3 || lm === 5) { const e = near[l]; const gx = (l % W) - 1 + I0 * SUB, gy = Math.floor(l / W) - 1 + J0 * SUB; const along = e < F.NU ? (gx - (e % NI) * SUB) / SUB : (gy - Math.floor((e - F.NU) / (NI + 1)) * SUB) / SUB; k = 'e' + e + ':' + segOf(e, clamp(along), block.sM); if (!front.has(k)) front.set(k, { kind: P(e).k === C.CANAL ? 'canal' : 'street', e }); }
      else if (lm === 2 || lm === 4) { const lx = l % W, ly = Math.floor(l / W); const alongY = Math.abs(lx - x) >= Math.abs(ly - y); const f = Math.round(lotW(MORPH.frontM, MORPH.frontV * 1.35, block.sM) / SUB_M); const g = alongY ? ly + J0 * SUB : lx + I0 * SUB; k = 'w' + (alongY ? 'y' : 'x') + Math.floor(lx / SUB) + '_' + Math.floor(ly / SUB) + ':' + Math.floor(g / f); if (!front.has(k)) front.set(k, { kind: 'water' }); }
      else { k = 'x' + Math.floor(x / SUB) + ':' + Math.floor(y / SUB); if (!front.has(k)) front.set(k, { kind: 'back' }); }
    }
    key[i] = k;
  }
  const regions = new Map(); for (let i = 0; i < N; i++) { const k = key[i]; if (k === undefined) continue; let r = regions.get(k); if (!r) regions.set(k, (r = [])); r.push(i); }
  const yards = [];
  let lotIndex = 0; const keys = [...regions.keys()].sort();
  for (const k of keys) {
    const cells = regions.get(k); const fr = front.get(k); const inLot = new Uint8Array(N); let bx0 = W, by0 = H, bx1 = 0, by1 = 0; for (const i of cells) { inLot[i] = 1; const x = i % W, y = (i - x) / W; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    const bb = [bx0, by0, bx1 + 1, by1 + 1];
    out.parcels.push(...trace(i => inLot[i] === 1, W, H, bb, chamfer).filter(l => l.area < 0).map(l => mapLoop(plan, l, I0, J0)));
    if (fr.kind === 'back') { yards.push(cells); continue; }
    const fk = fr.e != null ? P(fr.e).k : -1;
    const zone = world.prototypeLotZone?.(block, out.zone) ?? lotZone(out.zone, fr.kind, fk, hasOthers ? blockDna ?? 'manhattan' : null);
    const lim = depth * (depthRatios[zone] ?? 1) * (fr.kind === 'corner' ? 1.05 : 1);
    const bmask = new Uint8Array(N); let n = 0, sx = 0, sy = 0; for (const i of cells) if (dist[i] <= lim + 0.5) { bmask[i] = 1; n++; sx += i % W; sy += Math.floor(i / W); }
    const courtDna = blockPair ? (hash01(seed, block.key, lotIndex, 73) < blockPair[1] / (blockPair[1] + blockPair[3]) ? blockPair[0] : blockPair[2]) : null;
    const lotRiad = courtDna ? riadRateOf(courtDna) : riadRate;
    if (lotRiad > 0 && (zone === 'residential' || zone === 'civic') && hash01(seed, block.key, lotIndex, 6) < lotRiad) {
      const court = inLot.slice();
      if (carveCourt(court, inLot, W, H)) {
        bmask.set(court); n = 0; sx = 0; sy = 0;
        for (const i of cells) if (bmask[i]) { n++; sx += i % W; sy += Math.floor(i / W); }
      }
    }
    if (n < minLotCells) { yards.push(cells); continue; }
    const [wx, wz] = fineToWorld(plan, sx / n - 1 + I0 * SUB, sy / n - 1 + J0 * SUB); const inf = influenceAt(world.origins, wx, wz); const h1 = hash01(seed, block.key, lotIndex, 1), h2 = hash01(seed, block.key, lotIndex, 2); lotIndex++;
    const area = n * SUB_M * SUB_M; const onAvenue = fk === C.AVENUE || fk === C.BRIDGE; const onWater = fr.kind === 'water' || fr.kind === 'canal';
    const dMb = manh ? Math.hypot(wx - manh.x, wz - manh.z) : 1e9; const cb = 1 - smoothstep(150, 1000, dMb);
    // Manhattan: a mid-rise street wall that rises toward the core; towers only on avenue / corner lots near the core
    const h3 = hash01(seed, block.key, lotIndex - 1, 4); const tall = cb > 0.35 && (onAvenue || fr.kind === 'corner') && area > 320 && h3 < 0.2 + 0.45 * cb;
    let floorsM = tall ? Math.round(18 + cb * (18 + 30 * h2) * clamp(area / 520, 0.6, 1.3)) : Math.round(5 + 2 * h1 + cb * (3 + 9 * h2) + (onAvenue ? 2 : 0) + (fr.kind === 'corner' ? 1 : 0));
    const HM = floorsM * 3.6; const floorsV = 3 + Math.floor(h1 * 2.6) + (onWater ? 1 : 0) + (fr.kind === 'corner' ? 1 : 0); const HV = floorsV * 3.3 + 1.2;
    const other = hasOthers ? Math.max(0, 1 - inf.sM - inf.sV) : 0;
    let Hh = Math.exp((inf.sM + other) * Math.log(HM) + inf.sV * Math.log(HV));
    const loops = trace(i => bmask[i] === 1, W, H, bb, chamfer); const outer = loops.filter(l => l.area < 0); if (!outer.length) { yards.push(cells); continue; }
    yards.push(cells.filter(i => !bmask[i]));
    let base = 1e9; const mapped = loops.map(l => { const m = mapLoop(plan, l, I0, J0); for (let q = 0; q < m.length; q += 2) base = Math.min(base, heightAt(T, m[q], m[q + 1])); return { m, hole: l.area > 0, l }; });
    const { dominantDna } = inf;
    const morphology = getCityDNA(dominantDna)?.morphology;
    base -= 0.3;
    const meta = {
      h: Hh, sM: inf.sM, sV: inf.sV, front: fr.kind, area: Math.round(area), lot: k,
      dominantDna, roofType: morphology?.roofType ?? null, facadeStyle: morphology?.facadeStyle ?? null, zone,
      zoneCode: hasOthers ? (zone === 'mixed' && (dominantDna === 'paris' || dominantDna === 'barcelona') ? FACADE_ZONE.commercial : FACADE_ZONE[zone]) : 0,
    };
    if (canCross) Object.assign(meta, crossover(world, inf.shares, wx, wz, zone, directive, directiveBias, block.key, lotIndex - 1));
    if (courtDna) meta.courtDna = courtDna;
    let tower = tall && inf.sM > 0.7 && area > 380;
    let podium = tower ? Math.min(Hh * 0.45, 22) : Hh; let towerErode = subFor(7.5);
    const terraceFoot = hasOthers && dominantDna === 'singapore' && zone === 'residential' && area >= 220
      ? erode(bmask, W, H, subFor(3)) : null;
    const terrace = terraceFoot?.reduce((sum, value) => sum + value, 0) >= cellsFor(100);
    if (hasOthers) {
      // Floor gene: a crossed lot takes one parent's storey count and tower rule instead of a blended height.
      const massInf = meta.floorDna ? { shares: { [meta.floorDna]: 1 }, dominantDna: meta.floorDna } : inf;
      const mass = dnaMassing(world, massInf, wx, wz, { h1, h2, h3, area, onAvenue, onWater, corner: fr.kind === 'corner', HM, HV, tall, zone });
      Hh = mass.h; tower = mass.tower; podium = tower ? mass.podium : Hh; towerErode = mass.erode; meta.h = Hh;
      if (terrace) {
        tower = true;
        podium = Hh - STOREY.singapore[0];
      }
    }
    // skyline rhythm (core/zoning.js RHYTHM): towers stay in the cores and commercial hubs, heights taper outward
    let dO = Infinity; for (const o of world.origins) dO = Math.min(dO, Math.hypot(o.x - wx, o.z - wz));
    const rh = rhythmHeight(dO, zone, hash01(seed, block.key, lotIndex - 1, 62));
    if (Hh > rh.cap || (tower && !rh.tower)) {
      if (!rh.tower && !terrace) tower = false;
      Hh = Math.min(Hh, rh.cap); podium = terrace && tower ? Hh - STOREY.singapore[0] : tower ? Math.min(podium, Hh * 0.6) : Hh; meta.h = Hh;
    }
    for (const g of groupLoops(mapped)) out.parts.push({ ...g, y0: base, y1: base + podium, ...meta, role: tower ? 'podium' : 'building' });
    if (tower) { const er = terrace ? terraceFoot : erode(bmask, W, H, towerErode); let tn = 0; for (let i = 0; i < N; i++) tn += er[i]; if (tn >= cellsFor(hasOthers ? 100 : 187.5)) { const tl = trace(i => er[i] === 1, W, H, bb).map(l => ({ m: mapLoop(plan, l, I0, J0), hole: l.area > 0, l })); for (const g of groupLoops(tl)) out.parts.push({ ...g, y0: base, y1: base + Hh, ...meta, role: 'tower' });
      if (terrace) continue; // The inset top storey leaves a green roof terrace on the podium.
      // stepped crown: a 2.5 m setback cap of +2.5..4.5 m (mechanical penthouse), and a second, smaller step on big shafts
      let cm = er, top = base + Hh; const h4 = hash01(seed, block.key, lotIndex - 1, 5);
      for (const [inset, rise, minM2] of [[2.5, 2.5 + 2 * h4, 60], [2.5, 1.2 + 0.8 * h4, 140]]) {
        cm = erode(cm, W, H, subFor(inset)); let cn = 0; for (let i = 0; i < N; i++) cn += cm[i]; if (cn < cellsFor(minM2)) break; const cur = cm;
        const cl = trace(i => cur[i] === 1, W, H, bb).map(l => ({ m: mapLoop(plan, l, I0, J0), hole: l.area > 0, l }));
        for (const g of groupLoops(cl)) out.parts.push({ ...g, y0: top, y1: top + rise, ground: base, ...meta, roofType: 'flat', role: 'crown' }); top += rise;
      } } else out.parts[out.parts.length - 1].y1 = base + Hh; }
  }
  // One candidate per yard, at the yard's most open free cell (farthest from the yard edge, ties nearest the centroid), so
  // the finer sub-grid's narrow yard fragments do not push the crown into a wall.
  for (const cells of yards) {
    if (cells.length < cellsFor(25)) continue;
    let sx = 0, sy = 0;
    for (const i of cells) { sx += i % W; sy += Math.floor(i / W); }
    const cx = sx / cells.length, cy = sy / cells.length;
    const depthIn = new Map(cells.map(i => [i, -1])); let wave = cells.filter(i => [i - 1, i + 1, i - W, i + W].some(j => !depthIn.has(j)));
    for (let d = 0; wave.length; d++) { const next = []; for (const i of wave) { if (depthIn.get(i) >= 0) continue; depthIn.set(i, d); for (const j of [i - 1, i + 1, i - W, i + W]) if (depthIn.get(j) === -1) next.push(j); } wave = next; }
    let best = Infinity, open = -1, center = -1;
    for (const i of cells) {
      const d = (i % W - cx) ** 2 + (Math.floor(i / W) - cy) ** 2; const o = depthIn.get(i);
      if (o > open || (o === open && d < best)) { best = d; open = o; center = i; }
    }
    const [x, z] = worldPoint(center % W, Math.floor(center / W));
    planting(x, z, 'yard') || planting(x, z, 'yard', true);
    // Terrace planting follows the local contour through the yard.
    if (blockLandscape === 'terraced-squares' || blockLandscape === 'stone-terraces') {
      const dx = heightAt(T, x + 2, z) - heightAt(T, x - 2, z);
      const dz = heightAt(T, x, z + 2) - heightAt(T, x, z - 2);
      const slope = Math.hypot(dx, dz);
      if (slope > 0.05) for (const s of [-1, 1]) planting(x - s * dz * 4.5 / slope, z + s * dx * 4.5 / slope, 'terrace');
    }
  }
  const streetPlanting = world.origins.some(({ dna }) => {
    const style = getCityDNA(dna)?.morphology.landscapeStyle;
    return style === 'tree-lined-quays' || style === 'boulevard-trees' || style === 'green-corridors';
  });
  for (const c of streetPlanting ? block.cells : []) {
    const [bottom, top, left, right] = cellEdges(F, c);
    for (const [e, side] of [[bottom, 1], [top, -1], [left, -1], [right, 1]]) {
      const { k, w, walk } = P(e);
      if (k !== C.CANAL && k !== C.AVENUE && k !== C.STREET && k !== C.COLLECTOR) continue;
      const [a, b] = edgeNodes(F, e);
      const dx = nx[b] - nx[a], dz = nz[b] - nz[a], len = Math.hypot(dx, dz);
      const setback = walk * 0.7 + (k === C.CANAL ? 0.6 : 0.2);
      for (const t of [0.35, 0.65]) {
        // The warped sidewalk may be narrower than its nominal width. Try a
        // smaller crown at the curb or a little farther into the setback.
        for (const shift of [0, 0.2, 0.35, -0.25]) {
          const offset = side * (w / 2 + setback + shift);
          if (planting(nx[a] + dx * t - dz * offset / len, nz[a] + dz * t + dx * offset / len, k, shift !== 0)) break;
        }
      }
    }
  }
  // Natural shoreline promenades also support quay rows where the network has no canal.
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (mask[y * W + x] === 4) planting(...worldPoint(x, y), 'shore');
  }
  out.stats = stats(out, lotIndex, block, performance.now() - t0); return out;
}

function riadRateOf(id) {
  const city = id ? getCityDNA(id) : null;
  return city?.category === 'organic' && city.morphology.courtProb >= 0.85 ? city.morphology.courtProb : 0;
}
// The two strongest DNAs [a, shareA, b, shareB] when both qualify as parents, else null. Manhattan/Venice pairs never cross.
function crossParents(shares) {
  const [a, b] = Object.entries(shares).sort((a, b) => b[1] - a[1]);
  if (!b || b[1] < CROSSOVER_MIN_SHARE || !usesCityZoning([{ dna: a[0] }, { dna: b[0] }])) return null;
  return [a[0], a[1], b[0], b[1]];
}
function crossover(world, shares, x, z, zone, directive, bias, blockKey, lotIndex) {
  const pair = crossParents(shares);
  if (!pair) return;
  const [parentA, shareA, parentB, shareB] = pair;
  const ma = getCityDNA(parentA).morphology, mb = getCityDNA(parentB).morphology;
  // Pitched roofs fit quiet residential streets and civic fabric. Flat roofs favor commercial and mixed-use lots.
  // Keep both roof genes eligible even when the current directive strongly favors one use.
  function roofWeight(id, style, share) {
    const pitched = style.roofType !== 'flat';
    const preferred = pitched ? 'residential' : 'commercial';
    const compatible = pitched ? zone === 'residential' || zone === 'civic' : zone === 'commercial' || zone === 'mixed';
    const origin = world.origins.find(o => o.dna === id);
    const score = fitness(preferred, directive, bias, Math.hypot(x - origin.x, z - origin.z));
    return share * (1 + 0.65 * Number(compatible) + score / 100);
  }
  const wa = roofWeight(parentA, ma, shareA), wb = roofWeight(parentB, mb, shareB);
  const roofA = hash01(world.seed, blockKey, lotIndex, 71) < wa / (wa + wb);
  const facadeA = hash01(world.seed, blockKey, lotIndex, 72) < shareA / (shareA + shareB);
  // Floor target: tower DNAs fit commercial lots, low-rise DNAs fit residential and civic lots. Independent of the directive,
  // so directive look-ahead never changes a committed volume.
  const floorWeight = (id, share) => share * (1 + 0.6 * Number(TOWER[id] ? zone === 'commercial' : zone === 'residential' || zone === 'civic'));
  const fa = floorWeight(parentA, shareA), fb = floorWeight(parentB, shareB);
  const floorA = hash01(world.seed, blockKey, lotIndex, 74) < fa / (fa + fb);
  return {
    parentDnas: [parentA, parentB], parentShares: [shareA, shareB],
    roofDna: roofA ? parentA : parentB, roofType: (roofA ? ma : mb).roofType,
    facadeDna: facadeA ? parentA : parentB, facadeStyle: (facadeA ? ma : mb).facadeStyle,
    floorDna: floorA ? parentA : parentB,
  };
}

// Canopy radius, full height, and the fraction of suitable yards to plant.
export const PLANTING = {
  'grid-parks': [2.8, 8, 0.48],
  riverwalks: [2.4, 7, 0.52],
  'quays-and-campi': [1.7, 5, 0.26],
  'tree-lined-quays': [2.1, 8, 0.58],
  'boulevard-trees': [2.5, 9, 0.58],
  'planted-block-courts': [2.7, 8, 0.82],
  'terraced-squares': [1.7, 6, 0.80],
  'stone-terraces': [1.25, 5.5, 0.72],
  'pocket-parks': [1.8, 6, 0.78],
  'courtyard-gardens': [1.55, 5.5, 0.78],
  'enclosed-courts': [1.6, 6, 0.64],
  'green-corridors': [2.6, 9, 0.86],
};

function landscapePlanter(T, plan, world, geo, profiles) {
  const roads = [];
  for (const [e, { k, w }] of profiles) {
    if (!k) continue;
    const [a, b] = edgeNodes(plan.F, e);
    roads.push([plan.nx[a], plan.nz[a], plan.nx[b], plan.nz[b], Math.max(1.2, w / 2)]);
  }
  geo.streets = roads; // M1: the block's own street / canal centre lines + half widths, read by render-only clearance tests (civic pieces)
  return (x, z, site, narrow = false) => {
    const { dominantDna } = influenceAt(world.origins, x, z);
    const style = getCityDNA(dominantDna)?.morphology.landscapeStyle;
    if (!PLANTING[style]) return;
    const [radius, height, yardRate] = PLANTING[style];
    const roll = hash01(world.seed, geo.key, Math.round(x * 10), Math.round(z * 10), 23);
    if (!canPlant(style, site, roll, yardRate)) return;
    const frontage = typeof site === 'number';
    const limit = site === C.CANAL ? 0.9 : site === C.COLLECTOR ? 0.85 : 1.8;
    const r = Math.min(frontage ? limit * (narrow ? 0.8 : 1) : radius * (narrow ? 0.65 : 1), radius * (0.8 + roll * 0.32)); // narrow: a smaller crown for a tight curb or yard
    const clearance = r + 0.15;
    // street trees stand on the sidewalk: the plate edge there is the sub-cell curb, so only the trunk (0.3 m) must clear it;
    // the canopy-to-carriageway clearance is the road test below
    if (wetAt(T, x, z) < 0 || !geo.plates.some(plate => insideWithClearance(plate, x, z, frontage ? 0.3 : clearance))) return;
    if (roads.some(([ax, az, bx, bz, hw]) => segDist(x, z, ax, az, bx, bz) < hw + clearance)) return;
    if (geo.parts.some(({ p, holes }) => (pip(p, x, z) && !holes.some(h => pip(h, x, z)))
      || loopWithin(p, x, z, clearance) || holes.some(h => loopWithin(h, x, z, clearance)))) return;
    if (geo.trees.some(tree => Math.hypot(x - tree.x, z - tree.z) < Math.max(site === 'shore' ? 8 : 4, tree.r + clearance))) return;
    const h = height * (0.85 + roll * 0.3) * (frontage ? Math.min(1, 0.65 + r / radius * 0.35) : 1);
    geo.trees.push(frontage || site === 'shore' ? { x, z, r, h, style, pit: 1 } : { x, z, r, h, style }); // pit: stone collar on avenue / quay trees
    return true;
  };
}

// Sidewalk-tree eligibility per landscape style (avenues are wider, so more styles line them).
export const AVENUE_TREES = new Set(['green-corridors', 'boulevard-trees', 'grid-parks', 'riverwalks', 'planted-block-courts', 'courtyard-gardens', 'pocket-parks']);
export const STREET_TREES = new Set(['green-corridors', 'boulevard-trees', 'planted-block-courts', 'courtyard-gardens', 'terraced-squares']);
function canPlant(style, site, roll, yardRate) {
  switch (site) {
    case 'yard': return roll < yardRate;
    case 'terrace': return (style === 'terraced-squares' || style === 'stone-terraces') && roll < yardRate;
    case 'campo': return style === 'quays-and-campi' && roll < 0.28;
    case 'park': return style !== 'quays-and-campi';
    case 'shore': return style === 'tree-lined-quays' || style === 'riverwalks';
    case C.CANAL: return style === 'tree-lined-quays';
    case C.COLLECTOR: return style === 'green-corridors' || style === 'boulevard-trees';
    case C.STREET: return roll < 0.72 && STREET_TREES.has(style);
    case C.AVENUE: return AVENUE_TREES.has(style);
    default: return false;
  }
}

function loopWithin(p, x, z, clearance) {
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (segDist(x, z, p[i], p[i + 1], p[j], p[j + 1]) < clearance) return true;
  }
  return false;
}

function insideWithClearance({ p, holes }, x, z, clearance) {
  return pip(p, x, z) && !loopWithin(p, x, z, clearance)
    && !holes.some(h => pip(h, x, z) || loopWithin(h, x, z, clearance));
}
const isFront = k => isRoad(k) || k === C.CANAL;
function stats(out, lots, block, ms) {
  const hs = out.parts.filter(p => p.role !== 'podium' && p.role !== 'crown').map(p => p.y1 - p.y0).sort((a, b) => a - b); const fp = out.parts.filter(p => p.role !== 'tower' && p.role !== 'crown').reduce((s, p) => s + p.area, 0);
  return { lots: out.parcels.length, buildings: hs.length, heightP50: hs.length ? +hs[hs.length >> 1].toFixed(1) : 0, heightMax: hs.length ? +hs[hs.length - 1].toFixed(1) : 0, footprintM2: fp, coverage: +(fp / Math.max(1, block.area)).toFixed(3), ms: +ms.toFixed(2) };
}
// group outer loops with the holes they contain
function groupLoops(mapped) {
  const outers = mapped.filter(m => !m.hole); const holes = mapped.filter(m => m.hole);
  return outers.map(o => ({ p: o.m, holes: holes.filter(h => pip(o.l.pts, h.l.pts[0] + 0.5, h.l.pts[1] + 0.5)).map(h => h.m) }));
}
function pip(p, x, y) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
function erode(m, W, H, k) { let a = m; for (let s = 0; s < k; s++) { const b = new Uint8Array(a.length); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; b[i] = a[i] && a[i - 1] && a[i + 1] && a[i - W] && a[i + W] ? 1 : 0; } a = b; } return a; }
// boundary loops of a sub-cell region (vertex coordinates on the padded local grid); area < 0 = outer loop
export function trace(inR, W, H, bb = [0, 0, W, H], diagonal = false) {
  const V = W + 1; const out = new Map(); const add = (ax, ay, bx, by) => { const k = ay * V + ax; let l = out.get(k); if (!l) out.set(k, (l = [])); l.push(by * V + bx); };
  for (let y = bb[1]; y < bb[3]; y++) for (let x = bb[0]; x < bb[2]; x++) {
    const i = y * W + x; if (!inR(i)) continue;
    if (y === 0 || !inR(i - W)) add(x + 1, y, x, y); if (y === H - 1 || !inR(i + W)) add(x, y + 1, x + 1, y + 1);
    if (x === 0 || !inR(i - 1)) add(x, y, x, y + 1); if (x === W - 1 || !inR(i + 1)) add(x + 1, y + 1, x + 1, y);
  }
  const loops = [];
  for (const [s0, list] of out) while (list.length) {
    const pts = []; let a = s0; let b = list.pop(); let guard = 0; pts.push(a % V, Math.floor(a / V));
    while (b !== s0 && guard++ < 1e6) { pts.push(b % V, Math.floor(b / V)); const l = out.get(b); if (!l || !l.length) break; a = b; b = l.pop(); }
    let s = simplify(pts); if (s.length >= 6) { let ar = 0; for (let i = 0; i < s.length; i += 2) { const j = (i + 2) % s.length; ar += s[i] * s[j + 1] - s[j] * s[i + 1]; } if (diagonal && ar < 0) s = cutStairs(s, ar); if (s.length >= 6) loops.push({ pts: s, area: ar / 2 }); }
  }
  return loops;
}
// 45 degree staircase runs of an OUTER loop become straight diagonals: a convex unit-step vertex between two concave ones is
// dropped, so the cut only removes half sub-cells (shrink-only: a footprint never grows into a street or sidewalk)
function cutStairs(p, area) {
  const n = p.length / 2; if (n < 6) return p; const sg = Math.sign(area); const cr = new Array(n); const unit = new Array(n);
  for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, c = (i + 1) % n; cr[i] = Math.sign((p[2 * i] - p[2 * a]) * (p[2 * c + 1] - p[2 * i + 1]) - (p[2 * i + 1] - p[2 * a + 1]) * (p[2 * c] - p[2 * i])); unit[i] = Math.abs(p[2 * c] - p[2 * i]) + Math.abs(p[2 * c + 1] - p[2 * i + 1]) === 1; }
  const o = []; for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, c = (i + 1) % n; if (unit[a] && unit[i] && cr[i] === sg && cr[a] === -sg && cr[c] === -sg) continue; o.push(p[2 * i], p[2 * i + 1]); }
  return o.length === p.length ? p : simplify(o);
}
function simplify(p) { const n = p.length / 2; const o = []; for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, c = (i + 1) % n; const ax = p[2 * a], ay = p[2 * a + 1], bx = p[2 * i], by = p[2 * i + 1], cx = p[2 * c], cy = p[2 * c + 1]; if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) !== 0) o.push(bx, by); } return o; }
// local padded vertex coords -> global fine coords -> world, inserting a vertex wherever an edge crosses a lattice line
function mapLoop(plan, loop, I0, J0) {
  const p = loop.pts; const n = p.length / 2; const o = [];
  for (let i = 0; i < n; i++) {
    const ax = p[2 * i] - 1 + I0 * SUB, ay = p[2 * i + 1] - 1 + J0 * SUB; const j = (i + 1) % n; const bx = p[2 * j] - 1 + I0 * SUB, by = p[2 * j + 1] - 1 + J0 * SUB;
    const [x, z] = fineToWorld(plan, ax, ay); o.push(x, z);
    if (ay === by) { const s = Math.sign(bx - ax); for (let g = (s > 0 ? Math.floor(ax / SUB) + 1 : Math.ceil(ax / SUB) - 1) * SUB; s > 0 ? g < bx : g > bx; g += s * SUB) { const [wx, wz] = fineToWorld(plan, g, ay); o.push(wx, wz); } }
    else { const s = Math.sign(by - ay); for (let g = (s > 0 ? Math.floor(ay / SUB) + 1 : Math.ceil(ay / SUB) - 1) * SUB; s > 0 ? g < by : g > by; g += s * SUB) { const [wx, wz] = fineToWorld(plan, ax, g); o.push(wx, wz); } }
  }
  return new Float32Array(o);
}

// City-DNA-specific procedural park & green-space designs (paths, lawns, water basins, hedges, and clustered groves).
// Park clearance (m): every park surface stays this far inside the plate curb, this far beyond a street / canal half width,
// and on ground at least PARK_WET_MIN above the water line, so lawns, paths and basins never clip carriageways or water.
export const PARK_CLEAR = Object.freeze({ plateM: 2.0, roadM: 1.4, wetMin: 1.5, yMin: 0.19, yMax: 0.22 });
export function parkPointOk(T, plate, roads, x, z) {
  return insideWithClearance(plate, x, z, PARK_CLEAR.plateM) && wetAt(T, x, z) >= PARK_CLEAR.wetMin
    && !roads.some(([ax, az, bx, bz, hw]) => segDist(x, z, ax, az, bx, bz) < hw + PARK_CLEAR.roadM);
}
// Feature layer offsets 0.20..0.26 are remapped into 0.19..0.22 so every park layer stays under the street curbs.
const parkY = y => PARK_CLEAR.yMin + clamp((y - 0.20) / 0.06) * (PARK_CLEAR.yMax - PARK_CLEAR.yMin);
function buildParkDesign(style, dna, T, world, block, out, planting, roads = []) {
  const plate = out.plates[0]; if (!plate) return;
  const p = plate.p; if (p.length < 6) return;
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9, bestL = 0, ux = 1, uz = 0;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    bx0 = Math.min(bx0, p[i]); bx1 = Math.max(bx1, p[i]); bz0 = Math.min(bz0, p[i + 1]); bz1 = Math.max(bz1, p[i + 1]);
    const dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz);
    if (l > bestL) { bestL = l; ux = dx / l; uz = dz / l; }
  }
  const vx = -uz, vz = ux;
  const cx = insideWithClearance(plate, block.cx, block.cz, 2) ? block.cx : (bx0 + bx1) / 2;
  const cz = insideWithClearance(plate, block.cx, block.cz, 2) ? block.cz : (bz0 + bz1) / 2;
  const pt = (u, v) => [cx + ux * u + vx * v, cz + uz * u + vz * v];
  const rect = (u0, v0, u1, v1) => [...pt(u0, v0), ...pt(u1, v0), ...pt(u1, v1), ...pt(u0, v1)];
  const poly = (n, ru, rv, du = 0, dv = 0) => {
    const a = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; a.push(...pt(du + Math.cos(t) * ru, dv + Math.sin(t) * rv)); } return a;
  };
  const ok = (x, z) => parkPointOk(T, plate, roads, x, z);
  // 5 x 5 sample grid over the whole rectangle (corners, edges and interior), so L-shaped / waterfront plates are caught
  const fits = (u, v) => { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (!ok(...pt(-u + (u * i) / 2, -v + (v * j) / 2))) return false; return true; };
  let rx = 6, rz = 6;
  for (let r = 8; r <= 48; r += 2) { if (fits(r, rz)) rx = r; else break; }
  for (let r = 8; r <= 48; r += 2) { if (fits(rx, r)) rz = r; else break; }
  if (!fits(rx, rz)) { rx = 4; rz = 4; }
  if (!fits(rx, rz)) { rx = 2.5; rz = 2.5; }
  if (!fits(rx, rz)) return; // no clear ground: the plain plate stays, no park surfaces
  const feat = [];
  // a feature is kept only when every vertex and every edge midpoint passes the plate / road / water clearance
  const featOk = pts => { for (let i = 0; i < pts.length; i += 2) { const j = (i + 2) % pts.length;
    if (!ok(pts[i], pts[i + 1]) || !ok((pts[i] + pts[j]) / 2, (pts[i + 1] + pts[j + 1]) / 2)) return false; } return true; };
  const push = (pts, rgb, yOff = 0.21) => { if (pts.length >= 6 && featOk(pts)) feat.push({ pts, rgb, yOff: parkY(yOff) }); };
  const props = [];
  const addProp = (kind, u, v, rot = 0, w = 2.0, d = 0.65) => {
    const [x, z] = pt(u, v);
    if (ok(x, z)) props.push({ kind, x, z, ux, uz, vx, vz, rot, w, d });
  };
  const plantAt = (u, v, narrow = false) => planting(...pt(u, v), 'park', narrow);
  const grove = (cu, cv, rad, count, tag, narrowBias = 0.45) => {
    for (let i = 0; i < count; i++) {
      const h1 = hash01(world.seed, block.key, tag, i, 11), h2 = hash01(world.seed, block.key, tag, i, 29), h3 = hash01(world.seed, block.key, tag, i, 47);
      const a = h1 * Math.PI * 2, d = (0.18 + 0.82 * Math.sqrt(h2)) * rad;
      plantAt(cu + Math.cos(a) * d, cv + Math.sin(a) * d, h3 < narrowBias);
    }
  };
  // Dense jittered woodland/parkland planter: fills usable lawn & border zones with multi-scale canopy + understory trees
  const woodland = (u0, v0, u1, v1, step, tag, skip = null, narrowChance = 0.45) => {
    let idx = 0;
    for (let u = u0; u <= u1; u += step) {
      for (let v = v0; v <= v1; v += step) {
        idx++;
        const j1 = (hash01(world.seed, block.key, tag, idx, 13) - 0.5) * step * 0.72;
        const j2 = (hash01(world.seed, block.key, tag, idx, 31) - 0.5) * step * 0.72;
        const h3 = hash01(world.seed, block.key, tag, idx, 53);
        const pu = u + j1, pv = v + j2;
        if (skip && skip(pu, pv)) continue;
        plantAt(pu, pv, h3 < narrowChance);
      }
    }
  };
  const s = style || 'grid-parks';
  if (s === 'boulevard-trees' || s === 'planted-block-courts') {
    const walk = [0.85, 0.82, 0.74], lawn = [0.47, 0.64, 0.34], meadow = [0.54, 0.69, 0.38], hedge = [0.27, 0.42, 0.20], flower = [0.76, 0.46, 0.38], water = [0.34, 0.55, 0.63], rim = [0.80, 0.77, 0.70];
    push(rect(-rx, -rz, rx, rz), walk, 0.20);
    const pw = Math.min(2.8, rx * 0.14), qx0 = pw, qz0 = pw;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const u0 = su < 0 ? -rx + 2.0 : qx0, u1 = su < 0 ? -qx0 : rx - 2.0;
      const v0 = sv < 0 ? -rz + 2.0 : qz0, v1 = sv < 0 ? -qz0 : rz - 2.0;
      if (u1 - u0 > 3.5 && v1 - v0 > 3.5) {
        push(rect(u0, v0, u1, v1), hedge, 0.21);
        push(rect(u0 + 0.85, v0 + 0.85, u1 - 0.85, v1 - 0.85), lawn, 0.23);
        if (u1 - u0 > 7 && v1 - v0 > 7) {
          push(rect(u0 + 2.2, v0 + 2.2, u1 - 2.2, v1 - 2.2), meadow, 0.24);
          push(poly(8, Math.min(2.2, (u1 - u0) * 0.16), Math.min(2.2, (v1 - v0) * 0.16), (u0 + u1) / 2, (v0 + v1) / 2), flower, 0.25);
        }
        addProp('bench', (u0 + u1) / 2, sv < 0 ? v1 + 0.9 : v0 - 0.9, sv < 0 ? 0 : Math.PI);
      }
    }
    const fr = Math.min(5.2, rx * 0.26, rz * 0.26);
    if (fr >= 2.2) { push(poly(16, fr + 1.4, fr + 1.4), walk, 0.21); push(poly(16, fr, fr), rim, 0.23); push(poly(16, fr * 0.74, fr * 0.74), water, 0.26); }
    for (let u = -rx + 2.2; u <= rx - 2.2; u += 5.4) { plantAt(u, -rz + 1.4, true); plantAt(u, rz - 1.4, true); }
    for (let v = -rz + 5.4; v <= rz - 5.4; v += 5.4) { plantAt(-rx + 1.4, v, true); plantAt(rx - 1.4, v, true); }
    woodland(-rx + 4.5, -rz + 4.5, rx - 4.5, rz - 4.5, 6.2, 101, (u, v) => Math.hypot(u, v) < fr + 3.2 || Math.abs(u) < pw + 1.6 || Math.abs(v) < pw + 1.6, 0.4);
  } else if (s === 'grid-parks' || s === 'riverwalks') {
    const lawn = [0.49, 0.65, 0.35], meadow = [0.56, 0.71, 0.39], groveBed = [0.36, 0.52, 0.26], path = [0.84, 0.81, 0.73], water = [0.35, 0.55, 0.63], rim = [0.76, 0.73, 0.66], wood = [0.68, 0.52, 0.36];
    push(rect(-rx, -rz, rx, rz), lawn, 0.20);
    if (s === 'riverwalks') {
      const pr = Math.min(rx * 0.46, 13), pz = Math.min(rz * 0.26, 6);
      push(rect(-rx + 1.4, -rz + 1.4, rx - 1.4, -rz + 3.6), path, 0.21);
      push(rect(-rx + 1.4, rz - 3.6, rx - 1.4, rz - 1.4), path, 0.21);
      push(rect(-pr - 1.6, -pz - 1.6, pr + 1.6, pz + 1.6), rim, 0.22);
      push(rect(-pr, -pz, pr, pz), water, 0.25);
      push(rect(-1.8, -pz - 1.2, 1.8, pz + 1.2), wood, 0.26);
      addProp('bench', -pr * 0.5, -pz - 2.4, 0); addProp('bench', pr * 0.5, pz + 2.4, Math.PI);
      for (let u = -rx + 2.2; u <= rx - 2.2; u += 5.2) { plantAt(u, -rz + 1.5, true); plantAt(u, rz - 1.5, true); }
      woodland(-rx + 3.5, -rz + 4.5, rx - 3.5, rz - 4.5, 5.4, 102, (u, v) => Math.abs(u) < pr + 2.5 && Math.abs(v) < pz + 2.5, 0.42);
    } else {
      // Winding oval promenade + cross paths + central plaza + pond with planted island
      push(poly(20, rx * 0.88, rz * 0.84), path, 0.21);
      push(poly(20, rx * 0.74, rz * 0.70), meadow, 0.22);
      // WEB-07: cross paths sit one park layer above the meadow (they were coplanar with it at 0.22); the pond rim and
      // grove bed move up one layer so nothing else shares the path layer (the plaza is path-coloured and may).
      push(rect(-rx + 1.5, -1.35, rx - 1.5, 1.35), path, 0.23);
      push(rect(-1.35, -rz + 1.5, 1.35, rz - 1.5), path, 0.23);
      const plazaR = Math.min(4.6, rx * 0.22, rz * 0.22);
      if (plazaR >= 2.2) push(poly(14, plazaR, plazaR), path, 0.23);
      const pondU = rx * 0.34, pondV = -rz * 0.22, pondRu = Math.min(6.2, rx * 0.28), pondRv = Math.min(4.2, rz * 0.24);
      push(poly(14, pondRu + 1.0, pondRv + 1.0, pondU, pondV), rim, 0.24);
      push(poly(14, pondRu, pondRv, pondU, pondV), water, 0.25);
      if (pondRu > 3.5) push(poly(10, pondRu * 0.34, pondRv * 0.34, pondU - pondRu * 0.15, pondV), groveBed, 0.26);
      push(poly(10, rx * 0.26, rz * 0.22, -rx * 0.36, rz * 0.28), groveBed, 0.24);
      addProp('bench', -plazaR - 1.4, -2.2, Math.PI / 2); addProp('bench', plazaR + 1.4, 2.2, -Math.PI / 2);
      addProp('bench', pondU - pondRu - 1.5, pondV, Math.PI / 2);
      for (let u = -rx + 2.4; u <= rx - 2.4; u += 5.5) { plantAt(u, -rz + 1.5, true); plantAt(u, rz - 1.5, true); }
      for (let v = -rz + 5.5; v <= rz - 5.5; v += 5.5) { plantAt(-rx + 1.5, v, true); plantAt(rx - 1.5, v, true); }
      woodland(-rx + 3.8, -rz + 3.8, rx - 3.8, rz - 3.8, 5.2, 103, (u, v) =>
        Math.hypot(u, v) < plazaR + 2.2 || Math.hypot((u - pondU) / (pondRu + 2.0), (v - pondV) / (pondRv + 2.0)) < 1, 0.45);
    }
  } else if (s === 'courtyard-gardens' || s === 'pocket-parks') {
    const gravel = s === 'courtyard-gardens' ? [0.87, 0.84, 0.78] : [0.64, 0.66, 0.62];
    const moss = [0.36, 0.52, 0.26], mossHi = [0.46, 0.62, 0.32], water = [0.34, 0.52, 0.59], rim = [0.74, 0.71, 0.65], path = [0.81, 0.78, 0.72];
    push(rect(-rx, -rz, rx, rz), gravel, 0.20);
    push(rect(-rx + 1.2, -1.1, rx - 1.2, 1.1), path, 0.21);
    push(poly(12, rx * 0.42, rz * 0.36, -rx * 0.34, -rz * 0.24), moss, 0.22);
    push(poly(10, rx * 0.26, rz * 0.22, -rx * 0.36, -rz * 0.26), mossHi, 0.24);
    push(poly(12, rx * 0.38, rz * 0.34, rx * 0.34, rz * 0.26), moss, 0.22);
    push(poly(12, rx * 0.28, rz * 0.24, rx * 0.14, -rz * 0.26), rim, 0.23);
    push(poly(12, rx * 0.22, rz * 0.18, rx * 0.14, -rz * 0.26), water, 0.25);
    addProp('bench', -rx * 0.25, 1.8, 0); addProp('bench', rx * 0.28, -1.8, Math.PI);
    woodland(-rx + 2.6, -rz + 2.6, rx - 2.6, rz - 2.6, 4.6, 104, (u, v) =>
      Math.hypot((u - rx * 0.14) / (rx * 0.26 + 1.5), (v + rz * 0.26) / (rz * 0.22 + 1.5)) < 1 || Math.abs(v) < 1.6, 0.55);
  } else if (s === 'enclosed-courts') {
    const walk = [0.78, 0.61, 0.45], bed = [0.43, 0.60, 0.30], hedge = [0.26, 0.42, 0.20], flower = [0.78, 0.50, 0.34], water = [0.34, 0.56, 0.63];
    push(rect(-rx, -rz, rx, rz), walk, 0.20);
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const u0 = su < 0 ? -rx + 1.6 : 1.9, u1 = su < 0 ? -1.9 : rx - 1.6;
      const v0 = sv < 0 ? -rz + 1.6 : 1.9, v1 = sv < 0 ? -1.9 : rz - 1.6;
      if (u1 - u0 > 2.4 && v1 - v0 > 2.4) {
        push(rect(u0, v0, u1, v1), hedge, 0.21);
        push(rect(u0 + 0.6, v0 + 0.6, u1 - 0.6, v1 - 0.6), bed, 0.23);
        if (u1 - u0 > 5 && v1 - v0 > 5) push(poly(8, 1.4, 1.4, (u0 + u1) / 2, (v0 + v1) / 2), flower, 0.24);
      }
    }
    push(rect(-rx + 1, -0.7, rx - 1, 0.7), water, 0.24);
    push(rect(-0.7, -rz + 1, 0.7, rz - 1), water, 0.24);
    push(poly(8, 2.4, 2.4), water, 0.25);
    addProp('bench', -2.6, 2.6, 0); addProp('bench', 2.6, -2.6, Math.PI);
    woodland(-rx + 2.8, -rz + 2.8, rx - 2.8, rz - 2.8, 4.6, 105, (u, v) => Math.abs(u) < 2.2 || Math.abs(v) < 2.2, 0.6);
  } else if (s === 'green-corridors') {
    const lawn = [0.40, 0.61, 0.32], lush = [0.30, 0.50, 0.24], wood = [0.70, 0.55, 0.38], water = [0.34, 0.55, 0.61], rim = [0.72, 0.68, 0.58];
    push(rect(-rx, -rz, rx, rz), lawn, 0.20);
    push(poly(14, rx * 0.42, rz * 0.34, rx * 0.28, -rz * 0.22), lush, 0.22);
    push(poly(14, rx * 0.34, rz * 0.28, -rx * 0.24, rz * 0.28), rim, 0.22);
    push(poly(14, rx * 0.28, rz * 0.23, -rx * 0.24, rz * 0.28), water, 0.24);
    push(rect(-rx + 1, -1.6, rx - 1, 1.6), wood, 0.25);
    push(rect(-1.4, -rz + 1.5, 1.4, rz - 1.5), wood, 0.25);
    addProp('bench', -rx * 0.35, -2.2, 0); addProp('bench', rx * 0.35, 2.2, Math.PI);
    woodland(-rx + 3.0, -rz + 3.0, rx - 3.0, rz - 3.0, 5.0, 106, (u, v) =>
      Math.abs(v) < 2.2 || Math.hypot((u + rx * 0.24) / (rx * 0.3 + 1.5), (v - rz * 0.28) / (rz * 0.25 + 1.5)) < 1, 0.45);
  } else {
    const stone = s === 'stone-terraces' ? [0.92, 0.91, 0.87] : s === 'tree-lined-quays' ? [0.76, 0.60, 0.48] : [0.86, 0.83, 0.77];
    const bed = [0.47, 0.62, 0.34], flower = [0.75, 0.48, 0.38];
    push(rect(-rx, -rz, rx, rz), stone, 0.20);
    push(rect(-rx * 0.76, -rz * 0.72, rx * 0.76, rz * 0.72), bed, 0.22);
    push(poly(10, Math.min(3.0, rx * 0.22), Math.min(3.0, rz * 0.22), 0, 0), stone, 0.23);
    push(rect(-rx * 0.60, -rz * 0.14, -rx * 0.26, rz * 0.14), flower, 0.24);
    addProp('bench', -rx * 0.4, -rz * 0.78, 0); addProp('bench', rx * 0.4, rz * 0.78, Math.PI);
    woodland(-rx + 2.8, -rz + 2.8, rx - 2.8, rz - 2.8, 5.0, 107, (u, v) => Math.hypot(u, v) < 3.4, 0.5);
  }
  out.parkDesign = feat;
  out.parkProps = props;
}

// ---- Per-city lot and massing profiles: used only when a city other than Manhattan / Venice is founded ----
// Lot depth blends arithmetically and frontage geometrically over the local DNA shares (registry depthM / frontM).
function lotMix(shares, core, zone) {
  let w = 0, depth = 0, logFront = 0;
  for (const [id, s] of Object.entries(shares)) {
    const city = getCityDNA(id); if (!city || s <= 0) continue;
    const d = id === 'manhattan' ? MORPH.depthM + (MORPH.depthCoreM - MORPH.depthM) * core : id === 'venice' ? MORPH.depthV : city.morphology.depthM * (BUILT_DEPTH[id] ?? 1);
    const f = id === 'manhattan' ? MORPH.frontM + (MORPH.frontCoreM - MORPH.frontM) * core : id === 'venice' ? MORPH.frontV : city.morphology.frontM;
    w += s; depth += s * d; logFront += s * Math.log(f * zoneProportions(id, zone)[3]);
  }
  return w > 0 ? { depth: depth / w, front: Math.exp(logFront / w) } : { depth: MORPH.depthM, front: MORPH.frontM };
}
// share of the lot depth that is built: Chicago lots keep a rear yard toward the service alley
const BUILT_DEPTH = { chicago: 0.7 };
// riad: the whole lot is built and an inner court is carved out of it (5 m ring, or 2.5 m on small lots; at least 25 m2)
function carveCourt(bmask, inLot, W, H) {
  for (const k of [subFor(5), subFor(2.5)]) {
    const er = erode(inLot, W, H, k); let n = 0; for (let i = 0; i < er.length; i++) n += er[i];
    if (n >= cellsFor(25)) { for (let i = 0; i < er.length; i++) if (er[i]) bmask[i] = 0; return n; }
  }
  return 0;
}
// Eixample chamfer on every convex corner of the block where two street / canal edges meet. The building lines are read from
// the mask itself (first buildable sub-cell 20 m into the block along each side), so the cut follows the real sidewalk widths.
function chamferCorners(plan, block, mask, near, W, P, I0, J0) {
  const F = plan.F; const NI = F.NI; const CH = subFor(CHAMFER_M); const far = subFor(20);
  for (const c of block.cells) {
    const I = c % NI, J = Math.floor(c / NI); const [eb, et, el, er] = cellEdges(F, c); const ox = (I - I0) * SUB + 1, oy = (J - J0) * SUB + 1;
    for (const [ex, ey, sx, sy] of [[el, eb, 1, 1], [er, eb, -1, 1], [el, et, 1, -1], [er, et, -1, -1]]) {
      if (!isFront(P(ex).k) || !isFront(P(ey).k)) continue;
      const cx0 = sx > 0 ? ox : ox + SUB - 1, cy0 = sy > 0 ? oy : oy + SUB - 1; const at = (a, b) => (cy0 + sy * b) * W + cx0 + sx * a;
      let a0 = -1, b0 = -1; for (let a = 0; a < SUB && a0 < 0; a++) if (mask[at(a, far)] === 1) a0 = a; for (let b = 0; b < SUB && b0 < 0; b++) if (mask[at(far, b)] === 1) b0 = b;
      if (a0 < 0 || b0 < 0 || a0 + CH >= SUB || b0 + CH >= SUB) continue;
      for (let a = 0; a < CH; a++) for (let b = 0; a + b < CH; b++) { const i = at(a0 + a, b0 + b); if (mask[i] !== 1) continue; mask[i] = 5; near[i] = a <= b ? ex : ey; }
    }
  }
}
// storey height (m) and extra ground-floor height per DNA
const STOREY = {
  manhattan: [3.6, 0], venice: [3.3, 1.2],
  chicago: [3.8, 0.8], tokyo: [3.4, 0.4], singapore: [3.5, 1], paris: [3.2, 1.2], barcelona: [3.3, 0.8], kyoto: [3, 0.3],
  santorini: [3, 0], fez: [3.1, 0.2], amsterdam: [3.2, 0.6], lisbon: [3.2, 0.5],
};
// towers: minimum lot area (m2), podium height from total height, erosion (sub-cells) of the tower shaft from the podium
const TOWER = {
  manhattan: [380, h => Math.min(h * 0.45, 22), subFor(7.5), 0.7], chicago: [340, h => Math.min(h * 0.4, 24), subFor(5), 0.6],
  tokyo: [240, h => Math.min(h * 0.35, 12), subFor(5), 0.6], singapore: [320, h => Math.min(h * 0.22, 12), subFor(7.5), 0.6],
};
// One DNA's height (m) for a lot; cb = closeness to that DNA's origin (1 at the core, 0 beyond 1 km).
function cityHeight(id, cb, c) {
  const { h1, h2, h3, area, onAvenue, onWater, corner, zone } = c;
  const front = onAvenue || corner;
  const [min, max] = zoneProportions(id, zone);
  let floors = min + Math.floor(h1 * (max - min + 1));
  if (id === 'amsterdam' && onWater) floors = Math.min(max, floors + 1);
  let tall = false;
  if (zone === 'commercial') {
    if (id === 'manhattan' && c.tall) return { h: c.HM, tall: true };
    if (id === 'chicago' && cb > 0.3 && front && area > 320 && h3 < 0.25 + 0.5 * cb) {
      tall = true; floors = 16 + Math.round(cb * (10 + 24 * h2));
    }
    if (id === 'tokyo') tall = floors >= 10 && cb > 0.4 && area > 240;
    if (id === 'singapore') tall = area > 320 && h3 < 0.45 + 0.35 * cb;
  }
  const [storey, ground] = STOREY[id] ?? STOREY[templateOf(id)] ?? STOREY.manhattan;
  return { h: floors * storey + ground, tall };
}
function dnaMassing(world, inf, x, z, c) {
  let w = 0, logH = 0, domTall = false;
  for (const [id, s] of Object.entries(inf.shares)) {
    if (s <= 0 || !getCityDNA(id)) continue; const o = world.origins.find(q => q.dna === id);
    const cb = o ? 1 - smoothstep(150, 1000, Math.hypot(x - o.x, z - o.z)) : 0; const r = cityHeight(id, cb, c);
    w += s; logH += s * Math.log(r.h); if (id === inf.dominantDna) domTall = r.tall;
  }
  const h = w > 0 ? Math.exp(logH / w) : c.HM; const t = TOWER[inf.dominantDna];
  const tower = !!t && domTall && (inf.shares[inf.dominantDna] ?? 0) > t[3] && c.area > t[0];
  return { h, tower, podium: tower ? t[1](h) : h, erode: t ? t[2] : subFor(7.5) };
}
