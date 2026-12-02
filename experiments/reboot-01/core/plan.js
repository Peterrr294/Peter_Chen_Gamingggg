// REBOOT-01 shared world plan. ONE spatial context for the whole 4608 m world: a single warped lattice (40 m) in a world
// frame fixed by the World Seed. Every street, canal and block of every city is a decision on this lattice, taken from the
// position's absolute DNA influences and relative composition, never from the city that asked for growth. Manhattan keeps
// its canonical avenue / street grid where its share is high; Venice-influenced rules add canals, calli, collectors and
// node deformation where its share is high; mixed areas take both rule sets on the SAME lattice, so the two street systems
// meet at real junctions instead of being interpolated. The 256 m interaction grid is not a boundary here.
// Committed cells freeze their nodes and edges, so a later re-plan (a new origin) never moves committed geometry.
import { hash01, hash32, stream, fbm, smoothstep } from './rng.js';
import { WORLD, ISLAND, wetAt, islandSignedDist } from './terrain.js';
import { rhythmBlockType } from './zoning.js';
import { getCityDNA, listCities } from './cityRegistry.js';

export const L = 40; export const SUB = 24; export const SUB_M = L / SUB;
export const INFLUENCE = Object.freeze({ r0: 240, r1: 1750, devMin: 0.08 });
export const C = Object.freeze({ NONE: 0, AVENUE: 1, STREET: 2, COLLECTOR: 3, CALLE: 4, CANAL: 5, EDGE: 6, BRIDGE: 7 });
export const CLASS_NAME = ['none', 'avenue', 'street', 'collector', 'calle', 'canal', 'edge', 'bridge'];
export const isRoad = c => c === 1 || c === 2 || c === 3 || c === 4 || c === 6 || c === 7;
// Spatial meaning of each class: carriageway width and the frontage setback (sidewalk / quay) in metres; collectors and
// canal quays take the local Manhattan share (a wider, paved collector where Manhattan rules dominate).
export function widthOf(c, sM = 0) { return [0, 22, 12, 6 + 4 * sM, 4, 9, 8, 7 + 15 * sM][c]; } // bridges: Manhattan-weighted road bridge .. Venice-weighted footbridge
export function walkOf(c, sM = 0) { return [0, 3.5, 2.5, 1 + 1.5 * sM, 0.6, 1.6 + 3 * sM, 1.5, 1 + 2.5 * sM][c]; } // canals: a walkable quay (fondamenta), wider where Manhattan rules weigh in
export const isLink = c => isRoad(c) || c === 5; // street or canal quay: both carry pedestrians

export const mod = (a, n) => ((a % n) + n) % n;
const referenceWarp = getCityDNA('venice').network.latticeWarp;
// registry order (built-ins first, then custom cities in registration order); read live so registered cities sort too
function cityOrder(a, b) { const ids = listCities().map(city => city.id); return ids.indexOf(a) - ids.indexOf(b); }

export function influenceAt(origins, x, z) {
  const shares = {};
  for (const o of origins) {
    if (!getCityDNA(o.dna)) continue;
    const absolute = 1 - smoothstep(INFLUENCE.r0, INFLUENCE.r1, Math.hypot(x - o.x, z - o.z));
    if (absolute > 0) shares[o.dna] = Math.max(shares[o.dna] ?? 0, absolute);
  }
  const aM = shares.manhattan ?? 0, aV = shares.venice ?? 0;
  const active = Object.keys(shares).sort(cityOrder);
  let A = 0, strongest = 0, dominantDna = null;
  for (const dna of active) {
    const absolute = shares[dna];
    A += absolute;
    if (absolute > strongest) {
      strongest = absolute;
      dominantDna = dna;
    }
  }
  for (const dna of active) shares[dna] = A > 1e-6 ? shares[dna] / A : 0;
  return { A, dominantDna, shares, aM, aV, sM: shares.manhattan ?? 0, sV: shares.venice ?? 0 };
}

// Round 4: the lattice is orthogonal to the world axes (theta = 0), so grid DNAs (Manhattan, Chicago, Barcelona, Kyoto) run
// parallel to the 256 m interaction grid; organic DNAs still bend it through latticeWarp and their collector networks. The
// lattice half-extent R covers exactly the world square (no rotated overhang), centred on a 256 m grid line.
export function makeFrame(seed) {
  const theta = 0; const cx = WORLD / 2, cz = WORLD / 2;
  const ux = 1, uz = 0, vx = 0, vz = 1; const R = Math.ceil((ISLAND.meanR + 480) / L) + 2;
  const F = { seed, theta, cx, cz, ux, uz, vx, vz, imin: -R, jmin: -R, NI: 2 * R, NJ: 2 * R };
  F.NN = (F.NI + 1) * (F.NJ + 1); F.NU = F.NI * (F.NJ + 1); F.NV = (F.NI + 1) * F.NJ; F.E = F.NU + F.NV;
  return F;
}
export const baseOf = (F, i, j) => [F.cx + (i * F.ux + j * F.vx) * L, F.cz + (i * F.uz + j * F.vz) * L];
export const toLattice = (F, x, z) => [((x - F.cx) * F.ux + (z - F.cz) * F.uz) / L, ((x - F.cx) * F.vx + (z - F.cz) * F.vz) / L];
export const nid = (F, I, J) => J * (F.NI + 1) + I;
export const cid = (F, I, J) => J * F.NI + I;
export function edgeNodes(F, e) { if (e < F.NU) { const J = Math.floor(e / F.NI), I = e % F.NI; return [nid(F, I, J), nid(F, I + 1, J)]; } const k = e - F.NU; const J = Math.floor(k / (F.NI + 1)), I = k % (F.NI + 1); return [nid(F, I, J), nid(F, I, J + 1)]; }
export function edgeCells(F, e) {
  if (e < F.NU) { const J = Math.floor(e / F.NI), I = e % F.NI; return [J > 0 ? cid(F, I, J - 1) : -1, J < F.NJ ? cid(F, I, J) : -1]; }
  const k = e - F.NU; const J = Math.floor(k / (F.NI + 1)), I = k % (F.NI + 1); return [I > 0 ? cid(F, I - 1, J) : -1, I < F.NI ? cid(F, I, J) : -1];
}
export function cellEdges(F, c) { const I = c % F.NI, J = Math.floor(c / F.NI); return [J * F.NI + I, (J + 1) * F.NI + I, F.NU + J * (F.NI + 1) + I, F.NU + J * (F.NI + 1) + I + 1]; } // bottom, top, left, right
export function cellNodes(F, c) { const I = c % F.NI, J = Math.floor(c / F.NI); return [nid(F, I, J), nid(F, I + 1, J), nid(F, I, J + 1), nid(F, I + 1, J + 1)]; } // n00 n10 n01 n11
export function nodeSpokes(F, n) { // [edge, di, dj, otherNode]
  const I = n % (F.NI + 1), J = Math.floor(n / (F.NI + 1)); const out = [];
  if (I < F.NI && J <= F.NJ) out.push([J * F.NI + I, 1, 0, n + 1]);
  if (I > 0) out.push([J * F.NI + I - 1, -1, 0, n - 1]);
  if (J < F.NJ) out.push([F.NU + J * (F.NI + 1) + I, 0, 1, n + F.NI + 1]);
  if (J > 0) out.push([F.NU + (J - 1) * (F.NI + 1) + I, 0, -1, n - F.NI - 1]);
  return out;
}

// One crossing includes the entire straight bridge run and the road at each landing.
export function bridgeCrossing(F, cls, e) {
  const horizontal = e < F.NU;
  const bridges = [e], approaches = [];
  for (const start of edgeNodes(F, e)) {
    let node = start, previous = e;
    for (;;) {
      const next = nodeSpokes(F, node).find(([other]) => other !== previous && (other < F.NU) === horizontal);
      if (!next) return null;
      const [edge, , , end] = next;
      if (cls[edge] !== C.BRIDGE) {
        if (!isRoad(cls[edge])) return null;
        approaches.push(edge);
        break;
      }
      bridges.push(edge);
      previous = edge;
      node = end;
    }
  }
  return { bridges, approaches };
}

// world = { seed, origins: founded [{dna, x, z}], phase: {i, j} | null, frozenNodes: Map, frozenEdges: Map }
export function computePlan(T, F, world, version = 0) {
  const t0 = performance.now(); const { seed, origins, phase } = world; const fN = world.frozenNodes, fE = world.frozenEdges;
  const warpedCities = listCities().filter(city => city.network.latticeWarp > 0 && origins.some(o => o.dna === city.id));
  const { NI, NJ, NN, NU, E } = F; const nx = new Float64Array(NN), nz = new Float64Array(NN);
  for (let J = 0; J <= NJ; J++) for (let I = 0; I <= NI; I++) {
    const n = nid(F, I, J); const fr = fN.get(n); if (fr) { nx[n] = fr[0]; nz[n] = fr[1]; continue; }
    const [bx, bz] = baseOf(F, I + F.imin, J + F.jmin);
    if (!warpedCities.length) { nx[n] = bx; nz[n] = bz; continue; }
    const { shares } = influenceAt(origins, bx, bz);
    let warpedShare = 0, weightedWarp = 0, singleWarp = 0, contributors = 0;
    for (const { id, network: { latticeWarp } } of warpedCities) {
      const share = shares[id] ?? 0;
      if (share === 0) continue;
      warpedShare += share;
      weightedWarp += latticeWarp * share;
      singleWarp = latticeWarp;
      contributors++;
    }
    // Preserve the transition from the straight grid as the combined share of warped cities rises.
    const k = smoothstep(0.3, 0.82, warpedShare);
    if (k <= 0) { nx[n] = bx; nz[n] = bz; continue; }
    const meanWarp = contributors === 1 ? singleWarp : weightedWarp / warpedShare;
    const warp = meanWarp * k;
    const amp = 0.26 * L * (meanWarp / referenceWarp) * k;
    nx[n] = bx + warp * (fbm(seed + 71, bx / 640, bz / 640, 3) - 0.5) * 2 + (hash01(seed, I, J, 11) - 0.5) * 2 * amp;
    nz[n] = bz + warp * (fbm(seed + 72, bx / 640, bz / 640, 3) - 0.5) * 2 + (hash01(seed, I, J, 12) - 0.5) * 2 * amp;
  }
  const NC = NI * NJ; const valid = new Uint8Array(NC), land = new Float32Array(NC), dev = new Uint8Array(NC);
  const cSM = new Float32Array(NC), cSV = new Float32Array(NC), cA = new Float32Array(NC), cAM = new Float32Array(NC), cAV = new Float32Array(NC), ccx = new Float32Array(NC), ccz = new Float32Array(NC);
  const inside = (x, z) => x >= 4 && z >= 4 && x <= WORLD - 4 && z <= WORLD - 4;
  for (let c = 0; c < NC; c++) {
    const q = cellNodes(F, c); if (!q.every(n => inside(nx[n], nz[n]))) continue; valid[c] = 1;
    let wet = 0; for (const fy of [0.17, 0.5, 0.83]) for (const fx of [0.17, 0.5, 0.83]) { const [x, z] = bilin(nx, nz, q, fx, fy); if (wetAt(T, x, z) < 0) wet++; }
    land[c] = 1 - wet / 9; const [x, z] = bilin(nx, nz, q, 0.5, 0.5); ccx[c] = x; ccz[c] = z;
    const inf = influenceAt(origins, x, z); cSM[c] = inf.sM; cSV[c] = inf.sV; cA[c] = inf.A; cAM[c] = inf.aM; cAV[c] = inf.aV;
    dev[c] = phase && land[c] > 0.05 && inf.A >= INFLUENCE.devMin ? 1 : 0;
  }
  const cls = new Uint8Array(E); const cand = new Uint8Array(E); const BR = 8;
  // legacy = only Manhattan and / or Venice founded: the original two-city rule set runs unchanged (verified hashes)
  const legacy = !origins.some(o => o.dna !== 'manhattan' && o.dna !== 'venice');
  const wetEdge = (a, b) => {
    const ax = nx[a], az = nz[a], dx = nx[b] - ax, dz = nz[b] - az;
    if (world.legacyGrowth) return [0.1, 0.3, 0.5, 0.7, 0.9].some(t => wetAt(T, ax + dx * t, az + dz * t) < 0);
    const steps = Math.max(16, Math.ceil(Math.hypot(dx, dz) / (T.step / 2)));
    for (let i = 0; i <= steps; i++) if (wetAt(T, ax + dx * i / steps, az + dz * i / steps) < 0) return true;
    return false;
  };
  if (phase) for (let e = 0; e < E; e++) {
    const [c0, c1] = edgeCells(F, e); const d0 = c0 >= 0 && dev[c0], d1 = c1 >= 0 && dev[c1]; if (!d0 && !d1) continue;
    const [a, b] = edgeNodes(F, e); const mx = (nx[a] + nx[b]) / 2, mz = (nz[a] + nz[b]) / 2; const inf = influenceAt(origins, mx, mz); let r = 0; let calle = false;
    if (!legacy) {
      const dna = dnaEdgeClass(F, seed, phase, e, inf); r = dna.r;
      if (dna.calle) { cand[e] = 1; r = dna.roll < dna.pAlley ? C.CALLE : 0; }
    } else if (e < NU) {
      const J = Math.floor(e / NI), I = e % NI; const j = J + F.jmin, i = I + F.imin;
      if (mod(j - phase.j, 2) === 0) {
        const seg = Math.floor((i - phase.i) / 6); const [sx, sz] = baseOf(F, phase.i + 6 * seg + 3, j); const si = influenceAt(origins, sx, sz);
        const t = 0.5 + 0.16 * (hash01(seed, seg, j, 41) - 0.5) * 2;
        if (si.sM >= t) r = C.STREET; else if (mod(j - phase.j, 4) === 0) r = C.COLLECTOR; else calle = true;
      } else calle = true;
    } else {
      const k = e - NU; const I = k % (NI + 1); const i = I + F.imin;
      if (mod(i - phase.i, 6) === 0) r = inf.aM >= 0.18 && inf.sM >= 0.3 ? C.AVENUE : C.COLLECTOR; else calle = true; // the primary grid hands over to Venice collectors
    }
    if (legacy && calle) { cand[e] = 1; r = hash01(seed, e, 31) < 0.62 * smoothstep(0.32, 0.78, inf.sV) ? C.CALLE : 0; }
    if (wetEdge(a, b)) r = r === C.AVENUE || r === C.STREET || r === C.COLLECTOR ? BR : 0; // only major lines may bridge
    else if (d0 !== d1 && r === 0) { const o = d0 ? c1 : c0; if (o >= 0 && valid[o] && land[o] > 0.15) r = C.EDGE; }
    cls[e] = r;
  }
  // bridges: a short water run (<= 160 m) on a major line, between two land streets of that line
  const runs = (count, len, at) => { for (let l = 0; l < count; l++) { let s = 0; while (s < len) { if (cls[at(l, s)] !== BR) { s++; continue; } let t = s; while (t < len && cls[at(l, t)] === BR) t++;
    const before = s > 0 ? cls[at(l, s - 1)] : 0, after = t < len ? cls[at(l, t)] : 0; const ok = t - s <= 4 && isRoad(before) && isRoad(after) && before !== BR && after !== BR;
    for (let q = s; q < t; q++) cls[at(l, q)] = ok ? C.BRIDGE : 0; s = t; } } };
  runs(NI + 1, NJ, (I, J) => NU + J * (NI + 1) + I); runs(NJ + 1, NI, (J, I) => J * NI + I);
  for (const [e, c] of fE) cls[e] = c[0]; // frozen edges: [class, sM at build time]
  // canals: Venice-influenced water relationships, grown from existing water into Venice-dominant land along lattice edges
  let canalEdges = 0;
  const growCanals = (city, dna, prob) => {
    const nodeWet = n => wetAt(T, nx[n], nz[n]);
    const shareAt = (x, z) => influenceAt(origins, x, z).shares[dna] ?? 0;
    const ok = e => { if (!cand[e] || fE.has(e) || cls[e] === C.CANAL) return false; const [c0, c1] = edgeCells(F, e); if (c0 < 0 || c1 < 0 || !dev[c0] || !dev[c1] || land[c0] < 0.6 || land[c1] < 0.6) return false; const [a, b] = edgeNodes(F, e); return shareAt((nx[a] + nx[b]) / 2, (nz[a] + nz[b]) / 2) >= 0.58 && !wetEdge(a, b); };
    const pool = []; let total = 0; for (let e = 0; e < E; e++) if (ok(e)) { total++; const [a, b] = edgeNodes(F, e); const wa = nodeWet(a), wb = nodeWet(b); if ((wa < 14) !== (wb < 14)) pool.push([e, wa < 14 ? a : b, wa < 14 ? b : a]); }
    pool.sort((p, q) => hash01(seed, p[0], 5) - hash01(seed, q[0], 5)); let budget = Math.round(prob * total); const deg = new Uint8Array(NN); const rng = stream(hash32(seed, Math.round(city.x), Math.round(city.z), 77));
    for (const [e0, a0, b0] of pool) {
      if (budget <= 0) break; if (deg[a0] || deg[b0] || !ok(e0)) continue;
      cls[e0] = C.CANAL; deg[a0]++; deg[b0]++; budget--; canalEdges++; let cur = b0; let dir = nodeDir(F, a0, b0); const len = 4 + Math.floor(rng() * 10);
      for (let s = 0; s < len && budget > 0; s++) {
        const opts = nodeSpokes(F, cur).filter(([e, di, dj]) => ok(e) && !(di === -dir[0] && dj === -dir[1])); if (!opts.length) break;
        const w = opts.map(([, di, dj]) => (di === dir[0] && dj === dir[1] ? 3 : 1)); let r = rng() * w.reduce((x, y) => x + y, 0); let k = 0; while (r > w[k]) { r -= w[k]; k++; }
        const [e, di, dj, other] = opts[k]; const join = deg[other] > 0; cls[e] = C.CANAL; deg[cur]++; deg[other]++; budget--; canalEdges++; cur = other; dir = [di, dj]; if (join) break;
      }
    }
  };
  // Canal DNAs grow canals from existing water into land where their share is high; the budget is the DNA's canalProb of
  // the candidate lane edges. Legacy worlds keep the original Venice-only pass (0.16).
  if (legacy) { const venice = origins.find(o => o.dna === 'venice'); if (venice) growCanals(venice, 'venice', 0.16); }
  else for (const city of listCities()) { if (!(city.network.canalProb > 0)) continue; const o = origins.find(q => q.dna === city.id); if (o) growCanals(o, city.id, city.network.canalProb); }
  // network integrity: a street piece survives only if it links (through streets or canal quays) to a major line or to the
  // built network; isolated calli rings inside a block would be unreachable (frozen edges are never touched)
  const par = new Int32Array(NN).map((_, i) => i); const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let e = 0; e < E; e++) if (isLink(cls[e])) { const [a, b] = edgeNodes(F, e); const ra = find(a), rb = find(b); if (ra !== rb) par[ra] = rb; }
  const major = new Set(); for (let e = 0; e < E; e++) { const k = cls[e]; if (k === C.AVENUE || k === C.STREET || k === C.COLLECTOR || k === C.EDGE || k === C.BRIDGE || (fE.has(e) && isLink(k))) major.add(find(edgeNodes(F, e)[0])); }
  for (let e = 0; e < E; e++) if (isRoad(cls[e]) && !fE.has(e) && !major.has(find(edgeNodes(F, e)[0]))) cls[e] = 0;
  if (!world.legacyGrowth) {
    // The street plan may cross a water-centred cell. Only dry-centred cells form blocks.
    for (let c = 0; c < NC; c++) if (dev[c] && wetAt(T, ccx[c], ccz[c]) < 0) dev[c] = 0;
    const invalidBridges = [];
    for (let e = 0; e < E; e++) {
      if (cls[e] === C.BRIDGE && !fE.has(e) && !bridgeCrossing(F, cls, e)) invalidBridges.push(e);
    }
    for (const e of invalidBridges) cls[e] = 0;
  }
  // blocks: connected developable cells across edges that carry nothing
  const cp = new Int32Array(NC).map((_, i) => i); const cf = x => { while (cp[x] !== x) { cp[x] = cp[cp[x]]; x = cp[x]; } return x; };
  const done = world.committedCells ?? new Set(); // a committed block never absorbs new cells, whatever its frozen edges say
  for (let e = 0; e < E; e++) { if (cls[e]) continue; const [c0, c1] = edgeCells(F, e); if (c0 >= 0 && c1 >= 0 && dev[c0] && dev[c1] && done.has(c0) === done.has(c1)) { const a = cf(c0), b = cf(c1); if (a !== b) cp[Math.max(a, b)] = Math.min(a, b); } }
  const cellBlock = new Int32Array(NC).fill(-1); const blocks = new Map();
  for (let c = 0; c < NC; c++) { if (!dev[c]) continue; const k = cf(c); cellBlock[c] = k; let b = blocks.get(k); if (!b) blocks.set(k, (b = { key: k, cells: [] })); b.cells.push(c); }
  for (const b of blocks.values()) {
    let w = 0, x = 0, z = 0, sM = 0, sV = 0, A = 0, ar = 0; for (const c of b.cells) { const l = land[c]; w += l; x += ccx[c] * l; z += ccz[c] * l; sM += cSM[c] * l; sV += cSV[c] * l; A += cA[c] * l; ar += l * L * L; }
    Object.assign(b, { cx: x / w, cz: z / w, sM: sM / w, sV: sV / w, A: A / w, area: ar });
    const dom = legacy ? null : getCityDNA(influenceAt(origins, b.cx, b.cz).dominantDna);
    if (dom && dom.id !== 'manhattan' && dom.id !== 'venice') { const o = origins.find(q => q.dna === dom.id); b.type = Math.hypot(b.cx - o.x, b.cz - o.z) > 260 ? dnaBlockType(seed, b, dom) : 'urban'; }
    else b.type = b.sV >= 0.62 && b.cells.length <= 2 && hash01(seed, b.key, 9) < 0.09 ? 'campo' : b.sM >= 0.75 && b.cells.length >= 8 && hash01(seed, b.key, 10) < 0.05 ? 'park' : 'urban';
    // coastal belt and suburban green rhythm (core/zoning.js RHYTHM): open waterfront near the shore, open meadow share far out
    let dO = Infinity; for (const o of origins) dO = Math.min(dO, Math.hypot(o.x - b.cx, o.z - b.cz));
    let coastM = islandSignedDist(seed, b.cx, b.cz); for (const c of b.cells) for (const q of cellNodes(F, c)) coastM = Math.min(coastM, islandSignedDist(seed, nx[q], nz[q])); // nearest corner to the shore
    b.type = rhythmBlockType(seed, b, coastM, dO, b.type);
  }
  return { version, F, nx, nz, valid, land, dev, cSM, cSV, cA, cAM, cAV, ccx, ccz, cls, cellBlock, blocks, canalEdges, ms: performance.now() - t0 };
}
export function bilin(nx, nz, q, fx, fy) {
  const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
  return [nx[q[0]] * a + nx[q[1]] * b + nx[q[2]] * c + nx[q[3]] * d, nz[q[0]] * a + nz[q[1]] * b + nz[q[2]] * c + nz[q[3]] * d];
}
function nodeDir(F, a, b) { const d = b - a; if (d === 1) return [1, 0]; if (d === -1) return [-1, 0]; return d > 0 ? [0, 1] : [0, -1]; }

// ---- DNA-driven network: used only when a city other than Manhattan / Venice is founded ----
// Major line classes per DNA: [primary lines (lattice i every primarySpan), secondary lines (lattice j every secondarySpan)].
const MAJOR = {
  manhattan: [C.AVENUE, C.STREET], venice: [C.COLLECTOR, C.COLLECTOR],
  chicago: [C.AVENUE, C.STREET], barcelona: [C.AVENUE, C.STREET], kyoto: [C.STREET, C.STREET], paris: [C.AVENUE, C.STREET],
  tokyo: [C.AVENUE, C.COLLECTOR], singapore: [C.AVENUE, C.STREET], amsterdam: [C.STREET, C.COLLECTOR],
  lisbon: [C.STREET, C.COLLECTOR], santorini: [C.COLLECTOR, C.CALLE], fez: [C.COLLECTOR, C.CALLE],
};
// One lattice edge from the local DNA shares: each DNA votes for its own line class with its share. A line holds where its
// voters reach 0.45, weakens to a collector hand-over in contested zones (0.2-0.45), and otherwise the edge is a lane
// candidate at the share-weighted alleyProb. Grid DNAs put their lane on the mid-block line (service alley / roji),
// continuous along one block; the other DNAs scatter lanes per edge (medina, stepped lanes, side streets).
function dnaEdgeClass(F, seed, phase, e, inf) {
  const horizontal = e < F.NU; let i, j;
  if (horizontal) { j = Math.floor(e / F.NI) + F.jmin; i = (e % F.NI) + F.imin; }
  else { const k = e - F.NU; i = (k % (F.NI + 1)) + F.imin; j = Math.floor(k / (F.NI + 1)) + F.jmin; }
  const votes = new Map(); let lineShare = 0, pAlley = 0;
  for (const dna of Object.keys(inf.shares).sort(cityOrder)) {
    const share = inf.shares[dna]; const city = getCityDNA(dna); if (!city || share <= 0) continue;
    const { primarySpan: P, secondarySpan: S, alleyProb } = city.network; const major = MAJOR[dna] ?? [C.STREET, C.STREET];
    const on = horizontal ? mod(j - phase.j, S) === 0 : mod(i - phase.i, P) === 0;
    if (on) { const k = horizontal ? major[1] : major[0]; votes.set(k, (votes.get(k) ?? 0) + share); lineShare += share; continue; }
    if (city.category !== 'grid' || (horizontal && mod(j - phase.j, S) === Math.floor(S / 2))) pAlley += share * alleyProb;
  }
  let best = 0, r = 0; for (const [k, v] of votes) if (v > best || (v === best && k < r)) { best = v; r = k; }
  if (lineShare >= 0.45) return { r, calle: false };
  if (lineShare >= 0.2) return { r: r === C.CALLE ? C.CALLE : C.COLLECTOR, calle: false };
  const dom = getCityDNA(inf.dominantDna); const P = dom?.network.primarySpan ?? 6;
  const roll = dom?.category === 'grid' ? hash01(seed, j, Math.floor((i - phase.i) / P), horizontal ? 43 : 44) : hash01(seed, e, 31);
  return { r: 0, calle: true, roll, pAlley };
}
// open-space blocks of the other DNAs (never within 260 m of the origin, so the core is built): Singapore green corridors, Paris / Chicago squares, terraces and medina squares
function dnaBlockType(seed, b, city) {
  const roll = hash01(seed, b.key, 10); const n = b.cells.length; const style = city.morphology.landscapeStyle;
  if (style === 'green-corridors') return n >= 3 && roll < 0.16 ? 'park' : 'urban';
  if (style === 'boulevard-trees' || style === 'riverwalks' || style === 'planted-block-courts') return n >= 6 && roll < 0.07 ? 'park' : 'urban';
  if (style === 'stone-terraces' || style === 'enclosed-courts' || style === 'terraced-squares') return n <= 2 && roll < 0.06 ? 'campo' : 'urban';
  return n >= 4 && roll < 0.04 ? 'park' : 'urban';
}
