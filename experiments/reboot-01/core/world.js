// REBOOT-01 authoritative world. State = World Seed + founded origins + committed blocks (with the nodes and edges they
// froze) + the event list. Player actions never recompute the world: founding re-plans only the UNBUILT part of the shared
// plan (committed nodes / edges are frozen inputs), and a development action commits a few planned blocks whose geometry is
// cached or generated locally. Nothing here depends on which city "asked": a request is a position.
import { Hasher, valueNoise } from './rng.js';
import { buildTerrain, wetAt, heightAt, islandSignedDist, slopeDegAt, MOUNTAIN, WORLD, GRID, GRID_N } from './terrain.js';
import { makeFrame, computePlan, cellNodes, cellEdges, nodeSpokes, edgeNodes, edgeCells, bridgeCrossing, cid, isRoad, isLink, C, INFLUENCE, influenceAt, bilin } from './plan.js';
import { generateBlock, edgeProfile, applyDensity } from './blockGeometry.js';
import { CITY_REGISTRY, getCityDNA, terrainRules, customCities } from './cityRegistry.js';
import { registerCityDNA } from './citySchema.js';
import { usesCityZoning } from './zoning.js';

export const LEGACY_WORLD_VERSION = 'REBOOT-01/world/v1';
export const WORLD_VERSION = 'REBOOT-01/world/v2';
export const DNAS = Object.freeze(Object.keys(CITY_REGISTRY));
export const PLACEMENT = Object.freeze({ minSpacingM: 768, coreRadiusM: 280, veniceWaterM: 340, manhattanLand: 0.8, veniceLand: 0.3 });
export const DEVELOP = Object.freeze({ k: 5, radiusM: 240 });
// Island coastline limits (islandSignedDist, metres inland): an origin needs >= 2 founding cells of land toward the sea,
// and growth only commits blocks whose EVERY lattice corner (so every street it builds) is at least `blockInlandM` inside
// the shore. The plan / terrain raster ends at the [0, WORLD]^2 sheet while the island runs on past it, so growth also keeps
// an organic (noise-feathered, sheetFeatherM deep) margin from the sheet edge instead of stopping on a straight x / z line.
export const COAST = Object.freeze({ foundInlandM: 2 * GRID, blockInlandM: 165, cornerInlandM: 150, edgeBaseM: 160, edgeFeatherM: 55, sheetFeatherM: 220 });
const sheetMargin = (seed, x, z, m) => m + COAST.sheetFeatherM * valueNoise(seed + 7919, x / 380, z / 380);
export const insideIsland = (T, x, z, m = COAST.blockInlandM) => islandSignedDist(T.seed, x, z) >= m;
// Default check: every lattice corner stays >= cornerInlandM inland (never crossing the ~145 m coastal ring road), and the
// block centroid must clear a noise-feathered margin (edgeBaseM + edgeFeatherM * noise) so the outer urban edge follows the
// curved ring road organically instead of stopping on a rigid rectangular line. An explicit `m` keeps the old uniform test.
const edgeMargin = (seed, x, z) => COAST.edgeBaseM + COAST.edgeFeatherM * valueNoise(seed + 3137, x / 320, z / 320);
export function blockInsideIsland(T, plan, block, m) {
  const corner = m ?? COAST.cornerInlandM;
  if (!insideIsland(T, block.cx, block.cz, m ?? edgeMargin(T.seed, block.cx, block.cz))) return false;
  for (const c of block.cells) for (const n of cellNodes(plan.F, c)) if (!insideIsland(T, plan.nx[n], plan.nz[n], corner)) return false;
  return true;
}
// A directive ranks frontier blocks and weights roof inheritance in mixed lots. Density scales committed building heights.
export const DIRECTIVES = Object.freeze(['balanced', 'core', 'corridor', 'green']);
export const DENSITY = Object.freeze({ min: 0.6, max: 1.6, step: 0.1 });
export const normDensity = d => { const v = Number(d ?? 1); if (!Number.isFinite(v)) return 1; return Math.round(Math.min(DENSITY.max, Math.max(DENSITY.min, v)) * 10) / 10; };
const BIAS_M = 0.35 * 200; // the largest distance (m) a directive may trade against the request point
// MOUNTAIN-01 slope rules. Mean and peak slope use 5 x 5 samples per 40 m cell.
// Cliff reserve starts above 28 degrees mean or 33 degrees peak. A buildable terrace (12-28 degrees mean) is terraced
// hillside, 'valley' below. On terrace blocks the frontier ranking trades up to TERRAIN_M metres by the dominant DNA's
// slopeAffinity (hillside DNAs seek them, flat-grid DNAs avoid them); valley blocks are ranked exactly as before.
export const SLOPE = Object.freeze({
  cliffDeg: 24, maxDeg: 30, terraceDeg: MOUNTAIN.terraceDeg,
  flatMeanDeg: 18, flatMaxDeg: 26, maxElevM: 112, TERRAIN_M: 90,
});
export function blockSlope(T, plan, block) {
  const F = plan.F; let sum = 0, n = 0, max = 0, maxH = -Infinity;
  for (const c of block.cells) {
    const corners = cellNodes(F, c);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) {
      const [x, z] = bilin(plan.nx, plan.nz, corners, (a + 0.5) / 5, (b + 0.5) / 5);
      const d = slopeDegAt(T, x, z);
      const h = heightAt(T, x, z);
      sum += d; n++; if (d > max) max = d; if (h > maxH) maxH = h;
    }
  }
  const mean = n ? sum / n : 0;
  const cliff = mean > SLOPE.cliffDeg || max > SLOPE.maxDeg || maxH > SLOPE.maxElevM;
  return { mean, max, maxH, cls: cliff ? 'cliff' : mean >= SLOPE.terraceDeg ? 'terrace' : 'valley' };
}
// Ground slope of the 224 m founding patch (9 x 9 samples, 28 m apart).
function foundingSlope(T, x, z) {
  let sum = 0, max = 0, steep = 0;
  for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
    const d = slopeDegAt(T, x + a * 28, z + b * 28);
    sum += d; max = Math.max(max, d); if (d > SLOPE.cliffDeg) steep++;
  }
  return { mean: sum / 81, max, steepShare: steep / 81 };
}
export function cellSlope(T, x, z) { return foundingSlope(T, x, z).mean; }
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);

export function placementCheck(T, others, dna, gx, gy) {
  const city = getCityDNA(dna);
  if (!city) return { ok: false, reason: 'Unknown DNA' };
  const { minSpacingM, minLandRatio, maxWaterDistanceM } = city.placement;
  if (!(gx >= 1 && gy >= 1 && gx <= GRID_N - 2 && gy <= GRID_N - 2)) return { ok: false, reason: 'Too close to the world edge' };
  const x = (gx + 0.5) * GRID, z = (gy + 0.5) * GRID;
  const coast = islandSignedDist(T.seed, x, z);
  if (coast < 0) return { ok: false, reason: 'Outside the island (open sea)', x, z, coast };
  if (coast < COAST.foundInlandM) return { ok: false, reason: `Too close to coast (need ≥ 2 cells inland; ${Math.max(0, Math.round(coast))} m here)`, x, z, coast };
  for (const o of others) {
    if (o.dna === dna) continue;
    const d = Math.hypot(o.x - x, o.z - z);
    if (d < minSpacingM - 1) return { ok: false, reason: `${Math.round(d)} m from ${label(o.dna)}; origins need about ${minSpacingM.toLocaleString('en-US')} m`, x, z };
  }
  let landN = 0; for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) if (wetAt(T, x + (a - 4) * 28, z + (b - 4) * 28) >= 0) landN++; const land = landN / 81;
  if (wetAt(T, x, z) < 0) return { ok: false, reason: 'The cell centre is open water', x, z, land };
  if (land < minLandRatio) return { ok: false, reason: `${city.name} needs at least ${Math.round(minLandRatio * 100)} % land (${Math.round(land * 100)} % here)`, x, z, land };
  const { mean: slope, max: maxSlope, steepShare } = foundingSlope(T, x, z);
  const { maxSlopeDeg } = terrainRules(city);
  const elev = heightAt(T, x, z);
  if (elev > SLOPE.maxElevM) {
    return { ok: false, reason: `Alpine reserve (${Math.round(elev)} m elevation; buildable up to ${SLOPE.maxElevM} m)`, x, z, land, slope, maxSlope };
  }
  if (maxSlope > SLOPE.maxDeg || steepShare > 0.15) {
    return { ok: false, reason: `Mountain cliff reserve (${maxSlope.toFixed(1)}° peak slope, ${(100 * steepShare).toFixed(1)}% above ${SLOPE.cliffDeg}°)`, x, z, land, slope, maxSlope };
  }
  if (slope > maxSlopeDeg) return { ok: false, reason: `${city.name} needs gentler ground (≤ ${Math.round(maxSlopeDeg)}°; ${Math.round(slope)}° here, about ${Math.round(heightAt(T, x, z))} m up)`, x, z, land, slope, maxSlope };
  if (maxWaterDistanceM != null) {
    const waterAtRadius = r => {
      for (let k = 0; k < 24; k++) {
        const angle = (k / 24) * Math.PI * 2;
        if (wetAt(T, x + Math.cos(angle) * r, z + Math.sin(angle) * r) < 0) return true;
      }
      return false;
    };
    let r = Math.min(60, maxWaterDistanceM);
    while (r < maxWaterDistanceM && !waterAtRadius(r)) r = Math.min(r + 40, maxWaterDistanceM);
    if (r === maxWaterDistanceM && !waterAtRadius(r)) return { ok: false, reason: `${city.name} needs open water within ${maxWaterDistanceM} m`, x, z, land };
  }
  return { ok: true, reason: null, x, z, land, coast, slope, maxSlope };
}
export const label = dna => getCityDNA(dna)?.name ?? dna;

export class World {
  constructor(seed, version = WORLD_VERSION) {
    this.legacyGrowth = version === LEGACY_WORLD_VERSION;
    this.version = this.legacyGrowth ? LEGACY_WORLD_VERSION : WORLD_VERSION;
    this.seed = seed | 0; this.T = buildTerrain(this.seed); this.F = makeFrame(this.seed);
    this.origins = []; this.phase = null; this.frozenNodes = new Map(); this.frozenEdges = new Map();
    this.committed = new Map(); this.committedCells = new Set(); this.builtEdges = new Map(); this.events = []; this.commitSeq = 0;
    this.cache = new Map(); this.planVersion = 0; this.stats = { generated: 0, cacheHits: 0, genMs: 0, planMs: [] };
    this.plan = computePlan(this.T, this.F, this, 0); this.frontier = new Set(); this.adjacent = new Set();
  }
  replan() { const t = performance.now(); this.plan = computePlan(this.T, this.F, this, ++this.planVersion); this.cache.clear(); this.rebuildFrontier(); const ms = performance.now() - t; this.stats.planMs.push(+ms.toFixed(1)); return ms; }
  // Frontier blocks border committed land or a built crossing and reach the built network through their own frontage.
  rebuildFrontier() {
    this.adjacent = new Set();
    for (const c of this.committedCells) this.touch(c);
    if (!this.legacyGrowth) for (const r of this.builtEdges.values()) if (r.k === C.BRIDGE) this.touchCrossing(r.e);
    this.refreshFrontier();
  }
  offerCell(c) { const k = this.plan.cellBlock[c]; if (k >= 0 && !this.committed.has(k)) this.adjacent.add(k); }
  touch(c) { const F = this.F; const I = c % F.NI, J = Math.floor(c / F.NI); for (const [a, b] of [[I - 1, J], [I + 1, J], [I, J - 1], [I, J + 1]]) { if (a < 0 || b < 0 || a >= F.NI || b >= F.NJ) continue; this.offerCell(cid(F, a, b)); } }
  touchCrossing(e) {
    const crossing = bridgeCrossing(this.F, this.plan.cls, e);
    for (const approach of crossing?.approaches ?? []) {
      for (const n of edgeNodes(this.F, approach)) {
        for (const [spoke] of nodeSpokes(this.F, n)) for (const c of edgeCells(this.F, spoke)) this.offerCell(c);
      }
    }
  }
  refreshFrontier() { for (const k of this.adjacent) if (this.committed.has(k) || !this.plan.blocks.has(k)) this.adjacent.delete(k); this.frontier = new Set([...this.adjacent].filter(k => { const b = this.plan.blocks.get(k); return this.inside(b) && this.access(b); })); }
  // Founding and growth share the island, cliff reserve and dominant DNA slope limits.
  inside(b) {
    if (!this._inside || this._inside.plan !== this.plan) this._inside = { plan: this.plan, m: new Map() };
    if (!this._inside.m.has(b.key)) {
      const s = this.slope(b);
      let eligible = s.cls !== 'cliff' && blockInsideIsland(this.T, this.plan, b);
      if (eligible && (s.max > SLOPE.flatMaxDeg || s.mean > SLOPE.flatMeanDeg)) {
        const { dominantDna } = influenceAt(this.origins, b.cx, b.cz);
        const category = getCityDNA(dominantDna)?.category;
        eligible = category !== 'grid' && category !== 'canal';
      }
      this._inside.m.set(b.key, eligible);
    }
    return this._inside.m.get(b.key);
  }
  slope(b) { if (!this._slope || this._slope.plan !== this.plan) this._slope = { plan: this.plan, m: new Map() }; let v = this._slope.m.get(b.key); if (!v) this._slope.m.set(b.key, (v = blockSlope(this.T, this.plan, b))); return v; }
  // metres subtracted from a terrace block's rank distance: + for DNAs that seek slopes, - for DNAs that avoid them
  terrainBias(b) { const s = this.slope(b); if (s.cls !== 'terrace') return 0; const dna = influenceAt(this.origins, b.cx, b.cz).dominantDna; const city = dna && getCityDNA(dna); if (!city) return 0;
    return SLOPE.TERRAIN_M * terrainRules(city).slopeAffinity * Math.min(1, (s.mean - SLOPE.terraceDeg) / 8 + 0.25); }
  roadNode(n) { for (const [e] of nodeSpokes(this.F, n)) { const r = this.builtEdges.get(e); if (r && isLink(r.k)) return true; } return false; }
  access(block) { const F = this.F; const own = new Set(block.cells); for (const c of block.cells) for (const e of cellEdges(F, c)) { if (!isLink(this.plan.cls[e])) continue; const [c0, c1] = edgeCells(F, e); if (own.has(c0) && own.has(c1)) continue; const [a, b] = edgeNodes(F, e); if (this.roadNode(a) || this.roadNode(b)) return true; } return false; }
  geometry(block, density = 1, directive = 'balanced') {
    // Look-ahead caches Balanced geometry at density 1. Alternate roof selection must use the committed directive.
    if (directive !== 'balanced' && this.origins.length > 1 && usesCityZoning(this.origins)) {
      const geo = generateBlock(this.T, this.plan, this, block, density, directive);
      this.stats.generated++; this.stats.genMs += geo.stats.ms;
      return { geo, cached: false };
    }
    const k = block.key; const hit = this.cache.get(k); if (hit) { this.stats.cacheHits++; return { geo: density === 1 ? hit : applyDensity(hit, density, this.legacyGrowth), cached: true }; }
    const geo = generateBlock(this.T, this.plan, this, block); this.stats.generated++; this.stats.genMs += geo.stats.ms;
    this.cache.set(k, geo); if (this.cache.size > 700) this.cache.delete(this.cache.keys().next().value); return { geo: density === 1 ? geo : applyDensity(geo, density, this.legacyGrowth), cached: false };
  }
  isCached(key) { return this.cache.has(key); }
  freezeNode(n) { if (!this.frozenNodes.has(n)) this.frozenNodes.set(n, [this.plan.nx[n], this.plan.nz[n]]); }
  freezeEdge(e) { if (!this.frozenEdges.has(e)) { const p = edgeProfile(this.plan, this, e); this.frozenEdges.set(e, [p.k, p.sM]); } }
  buildEdge(e, block, out) {
    this.freezeEdge(e);
    const [k, sM] = this.frozenEdges.get(e);
    if (!k || this.builtEdges.has(e)) return;
    let [a, b] = edgeNodes(this.F, e);
    this.freezeNode(a); this.freezeNode(b);
    if (this.nodeBuilt(b) && !this.nodeBuilt(a)) [a, b] = [b, a];
    const { nx, nz } = this.plan;
    const r = { e, k, sM, w: edgeProfile(this.plan, this, e).w, a, b };
    this.builtEdges.set(e, r);
    out.roads.push({ ...r, ax: nx[a], az: nz[a], bx: nx[b], bz: nz[b], block });
  }
  commitBlock(block, out, density = 1, directive = 'balanced') {
    const t = performance.now(); const { geo, cached } = this.geometry(block, density, directive); const F = this.F; const P = this.plan;
    const rec = { key: block.key, cells: block.cells.slice(), cx: block.cx, cz: block.cz, sM: block.sM, sV: block.sV, A: block.A, area: block.area, type: block.type, geo, order: this.commitSeq++, planVersion: P.version, density, slope: this.slope(block).cls };
    this.committed.set(block.key, rec);
    const crossings = new Set();
    for (const c of block.cells) {
      this.committedCells.add(c);
      for (const n of cellNodes(F, c)) { this.freezeNode(n); for (const [e, , , o] of nodeSpokes(F, n)) { this.freezeEdge(e); this.freezeNode(o); } }
      for (const e of cellEdges(F, c)) {
        if (!this.legacyGrowth && P.cls[e] === C.BRIDGE && !this.builtEdges.has(e)) crossings.add(e);
        else this.buildEdge(e, block.key, out);
      }
    }
    for (const e of crossings) {
      if (this.builtEdges.has(e)) continue;
      const crossing = bridgeCrossing(F, P.cls, e);
      if (!crossing) continue;
      for (const edge of [...crossing.bridges, ...crossing.approaches]) this.buildEdge(edge, block.key, out);
      this.touchCrossing(e);
    }
    this.adjacent.delete(block.key); for (const c of block.cells) this.touch(c); if (!out.deferFrontier) this.refreshFrontier();
    out.blocks.push({ key: block.key, cx: block.cx, cz: block.cz, sM: block.sM, sV: block.sV, type: block.type, cells: block.cells.length, cached, density, slope: rec.slope, ms: +(performance.now() - t).toFixed(2), geo });
  }
  nodeBuilt(n) { for (const [e] of nodeSpokes(this.F, n)) if (this.builtEdges.has(e)) return true; return false; }
  found(dna, gx, gy) {
    const t = performance.now(); if (this.origins.some(o => o.dna === dna)) return { accepted: false, reason: `${label(dna)} is already founded` };
    const chk = placementCheck(this.T, this.origins, dna, gx, gy); if (!chk.ok) return { accepted: false, reason: chk.reason };
    if (!this.phase) this.phase = { i: 0, j: 0 }; // the lattice phase is a property of the world frame (World Seed), not of the first city
    this.origins.push({ dna, gx, gy, x: chk.x, z: chk.z, order: this.origins.length }); const planMs = this.replan();
    const core = [...this.plan.blocks.values()].filter(b => !this.committed.has(b.key) && b.type === 'urban' && this.inside(b) && Math.hypot(b.cx - chk.x, b.cz - chk.z) <= PLACEMENT.coreRadiusM).sort((a, b) => Math.hypot(a.cx - chk.x, a.cz - chk.z) - Math.hypot(b.cx - chk.x, b.cz - chk.z) || a.key - b.key);
    // city formation: the nearest core block starts the network; the rest of the core joins only where a street reaches it
    const out = { blocks: [], roads: [], deferFrontier: true }; let rest = core; if (rest.length) { this.commitBlock(rest[0], out); rest = rest.slice(1); }
    for (let more = true; more;) { more = false; for (const b of rest) if (!this.committed.has(b.key) && this.access(b)) { this.commitBlock(b, out); more = true; } } delete out.deferFrontier; this.refreshFrontier();
    const ev = { kind: 'found', dna, gx, gy, blocks: out.blocks.map(b => b.key) }; this.events.push(ev);
    return { accepted: true, event: ev, ...out, planMs: +planMs.toFixed(1), ms: +(performance.now() - t).toFixed(1) };
  }
  // ranked frontier blocks within `radius` of the request point as [score, block], lowest first. 'balanced' scores by distance
  // alone (the original rule); every other directive subtracts at most BIAS_M metres for its spatial preference.
  candidates(x, z, radius = DEVELOP.radiusM, directive = 'balanced') {
    const bias = directive === 'balanced' || !DIRECTIVES.includes(directive) ? null : this.directiveBias(directive);
    const out = []; for (const k of this.frontier) { const b = this.plan.blocks.get(k); if (!b) continue; const d = Math.hypot(b.cx - x, b.cz - z); if (d <= radius) out.push([(bias ? d - BIAS_M * bias(b) : d) - this.terrainBias(b), b]); }
    return out.sort((p, q) => p[0] - q[0] || p[1].key - q[1].key);
  }
  // per-block plan traits read by the directives (plan and terrain only, so Node, the worker and replay agree)
  traits(b) {
    if (!this._traits || this._traits.plan !== this.plan) this._traits = { plan: this.plan, m: new Map() }; let t = this._traits.m.get(b.key); if (t) return t;
    const F = this.F, P = this.plan; let arterial = false, water = false;
    for (const c of b.cells) for (const e of cellEdges(F, c)) { const k = P.cls[e]; if (k === C.AVENUE || k === C.BRIDGE) arterial = true; if (k === C.CANAL || k === C.EDGE) water = true; }
    if (!water) for (const c of b.cells) { const I = c % F.NI, J = Math.floor(c / F.NI); for (const [a, bb] of [[I - 1, J], [I + 1, J], [I, J - 1], [I, J + 1]]) { if (a < 0 || bb < 0 || a >= F.NI || bb >= F.NJ) continue; if (P.cellBlock[cid(F, a, bb)] < 0 && wetAt(this.T, b.cx + (a - I) * 40, b.cz + (bb - J) * 40) < 0) water = true; } }
    t = { arterial, water }; this._traits.m.set(b.key, t); return t;
  }
  nearestOrigin(x, z, skip = null) { let best = null; for (const o of this.origins) { if (o === skip) continue; const d = Math.hypot(o.x - x, o.z - z); if (!best || d < best.d) best = { o, d }; } return best; }
  directiveBias(directive) {
    if (directive === 'core') return b => { // Core Intensify: close to the nearest origin (within 900 m), plus avenue / bridge frontage
      const n = this.nearestOrigin(b.cx, b.cz); return clamp01(1 - (n ? n.d : 1e9) / 900) * 0.75 + (this.traits(b).arterial ? 0.25 : 0); };
    if (directive === 'corridor') return b => { // Corridor Expand: progress from the own origin toward the nearest OTHER origin (world centre if alone)
      const own = this.nearestOrigin(b.cx, b.cz); if (!own) return 0; const other = this.nearestOrigin(own.o.x, own.o.z, own.o); const tx = other ? other.o.x : WORLD / 2, tz = other ? other.o.z : WORLD / 2;
      const span = Math.hypot(tx - own.o.x, tz - own.o.z); return span < 1 ? 0 : clamp01((span - Math.hypot(tx - b.cx, tz - b.cz)) / span); };
    if (directive === 'green') return b => (b.type !== 'urban' ? 1 : this.traits(b).water ? 0.8 : 0); // Green & Open: parks / campi, then waterfront and canal blocks
    return () => 0;
  }
  develop(x, z, { k = DEVELOP.k, radius = DEVELOP.radiusM, directive = 'balanced', density = 1 } = {}) {
    directive = DIRECTIVES.includes(directive) ? directive : 'balanced'; density = normDensity(density);
    const t = performance.now(); const pick = this.candidates(x, z, radius, directive).slice(0, k).map(p => p[1]);
    if (!pick.length) return { accepted: false, reason: this.committed.size ? (radius > 1e5 ? 'The frontier is exhausted' : `No planned block on the frontier within ${Math.round(radius)} m`) : 'Found a city first' };
    const out = { blocks: [], roads: [] }; for (const b of pick) this.commitBlock(b, out, density, directive);
    const ev = { kind: 'develop', x, z, /* exact request point (JSON round-trips doubles), so replay sees the same distance ties */ k, radius, blocks: out.blocks.map(b => b.key) };
    if (directive !== 'balanced') ev.directive = directive; if (density !== 1) ev.density = density; // recorded only when non-default
    this.events.push(ev);
    return { accepted: true, event: ev, ...out, ms: +(performance.now() - t).toFixed(2) };
  }
  // bounded look-ahead: frontier blocks nearest to a focus point, uncached first
  lookahead(x, z, max = 40) { return this.candidates(x, z, 1e9).slice(0, max).map(p => p[1]).filter(b => !this.cache.has(b.key)); }
  signatures() {
    const net = new Hasher(), blk = new Hasher(), lots = new Hasher(), bld = new Hasher();
    for (const [e, r] of [...this.builtEdges].sort((a, b) => a[0] - b[0])) net.int(e).int(r.k).num(r.w).num(this.frozenNodes.get(r.a)[0]).num(this.frozenNodes.get(r.a)[1]);
    for (const k of [...this.committed.keys()].sort((a, b) => a - b)) {
      const c = this.committed.get(k); blk.int(k).int(c.cells.length); for (const cc of c.cells) blk.int(cc);
      for (const p of c.geo.parcels) { lots.int(p.length); for (let i = 0; i < p.length; i += 4) lots.num(p[i]); }
      for (const p of c.geo.parts) { bld.int(p.p.length).num(p.y0).num(p.y1); for (let i = 0; i < p.p.length; i++) bld.num(p.p[i]); }
    }
    const all = new Hasher().int(this.seed); for (const o of this.origins) all.str(o.dna).int(o.gx).int(o.gy); all.str(net.hex() + blk.hex() + lots.hex() + bld.hex());
    return { network: net.hex(), blocks: blk.hex(), parcels: lots.hex(), buildings: bld.hex(), world: all.hex() };
  }
  stateHash() { return this.signatures().world; }
  counts() {
    let parts = 0, lots = 0, terraced = 0; for (const c of this.committed.values()) { parts += c.geo.parts.length; lots += c.geo.parcels.length; if (c.slope === 'terrace') terraced++; }
    return { planned: this.plan.blocks.size, cached: this.cache.size, committed: this.committed.size, frontier: this.frontier.size, roads: this.builtEdges.size, parts, lots, canalsPlanned: this.plan.canalEdges, mountain: this.mountainCounts(terraced) };
  }
  // MOUNTAIN-01 telemetry: peak, cliff / terrace area, planned blocks protected as cliffs, committed terraced blocks
  mountainCounts(terraced) {
    const M = this.T.mountain ?? { massifs: [], peakM: 0, cliffHa: 0, terraceHa: 0 }; let cliffBlocks = 0, terraceBlocks = 0;
    for (const b of this.plan.blocks.values()) { if (!blockInsideIsland(this.T, this.plan, b)) continue; const c = this.slope(b).cls; if (c === 'cliff') cliffBlocks++; else if (c === 'terrace') terraceBlocks++; }
    return { massifs: M.massifs.length, peakM: M.peakM, cliffHa: M.cliffHa, terraceHa: M.terraceHa, cliffBlocks, terraceBlocksPlanned: terraceBlocks, terracedCommitted: terraced };
  }
  // custom (API) City DNAs used by this world travel with the export, so replay never depends on page state
  export() { const used = new Set(this.origins.map(o => o.dna)); const cities = customCities().filter(c => used.has(c.id)).map(c => ({ ...c }));
    return { version: this.version, seed: this.seed, ...(cities.length ? { cities } : {}), events: this.events.map(e => ({ ...e })), hash: this.stateHash() }; }
  static replay(data) {
    for (const c of data.cities ?? []) { const r = registerCityDNA(c); if (!r.ok) throw new Error(`replay cannot register city ${c.id}: ${r.error}`); }
    const w = new World(data.seed, data.version === LEGACY_WORLD_VERSION ? LEGACY_WORLD_VERSION : WORLD_VERSION);
    for (const e of data.events) { const r = e.kind === 'found' ? w.found(e.dna, e.gx, e.gy) : w.develop(e.x, e.z, { k: e.k, radius: e.radius, directive: e.directive, density: e.density }); if (!r.accepted) throw new Error(`replay refused ${e.kind}: ${r.reason}`); if (e.blocks && r.event.blocks.join() !== e.blocks.join()) throw new Error(`replay diverged at ${e.kind}`); }
    return w;
  }
}
export { WORLD, GRID, GRID_N, C, isRoad, INFLUENCE };
