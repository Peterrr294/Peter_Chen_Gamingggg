// REBOOT-01-M1 Node verification (no browser): 4608 m world scale, all 12 city DNAs founded simultaneously on seeds
// 6202 / 6203 / 6204, distinct per-city 3D tree species, and zero clipping between trees, civic pieces, street furniture,
// building footprints, carriageways / canals / bridges and the rural scatter (exact geometry, not the render mask).
// Usage: .tools/node-v24.19.0-win-x64/node.exe scripts/verify-reboot-01-m1.mjs
import { World, placementCheck, DNAS, PLACEMENT } from '../experiments/reboot-01/core/world.js';
import { WORLD, GRID_N, RASTER, wetAt } from '../experiments/reboot-01/core/terrain.js';
import { CITY_REGISTRY } from '../experiments/reboot-01/core/cityRegistry.js';
import { blockMesh, streetFurnitureMesh, civicSite, civicRadius, treeSpecies, treeVertexCount, SPECIES_OF_STYLE, BUILDING_STRIDE,
  scatterSites, scatterVisible, UrbanMask, SCATTER_STRIDE, SCATTER_FOOT_M } from '../experiments/reboot-01/core/mesh.js';
import { writeFileSync } from 'node:fs';

const out = { task: 'REBOOT-01-M1 Node verification', testedAt: new Date().toISOString(), node: process.version, checks: [], seeds: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text} ${JSON.stringify(detail).slice(0, 600)}`); };
const P = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const q = k => +s[Math.min(s.length - 1, Math.floor(k * s.length))].toFixed(2); return { n: a.length, p50: q(0.5), p95: q(0.95), max: +s.at(-1).toFixed(2) }; };
// founding order: the water-bound DNAs first (tightest placement), then the rest; each takes the valid cell whose nearest
// other origin is closest to 800 m (a dense but legal 12-city map), with land share as the tie-breaker
const ORDER = ['venice', 'santorini', 'amsterdam', 'lisbon', 'manhattan', 'chicago', 'paris', 'barcelona', 'tokyo', 'kyoto', 'fez', 'singapore'];
function foundAll(w) {
  const res = [];
  for (const dna of ORDER) {
    let best = null;
    for (let gy = 1; gy < GRID_N - 1; gy++) for (let gx = 1; gx < GRID_N - 1; gx++) { const r = placementCheck(w.T, w.origins, dna, gx, gy); if (!r.ok) continue;
      const d = w.origins.length ? Math.min(...w.origins.map(o => Math.hypot(o.x - r.x, o.z - r.z))) : 0; const sc = -Math.abs(d - 800) + r.land * 40; if (!best || sc > best.sc) best = { gx, gy, sc }; }
    const f = best ? w.found(dna, best.gx, best.gy) : { accepted: false, reason: 'no valid cell' };
    res.push({ dna, cell: best ? [best.gx, best.gy] : null, accepted: f.accepted, blocks: f.blocks?.length ?? 0, ms: f.ms ?? null, reason: f.reason ?? null });
  }
  return res;
}
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const loopDist = (p, x, z) => { let m = Infinity; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) m = Math.min(m, segDist(x, z, p[j], p[j + 1], p[i], p[i + 1])); return m; };
// spatial hash of loops / segments (64 m buckets, each item registered in every bucket its bounding box touches)
class Hash { constructor() { this.m = new Map(); } add(x0, z0, x1, z1, item) { for (let i = Math.floor(x0 / 64); i <= Math.floor(x1 / 64); i++) for (let j = Math.floor(z0 / 64); j <= Math.floor(z1 / 64); j++) { const k = i * 4096 + j; if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(item); } }
  near(x, z, r) { const s = new Set(); for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) for (let j = Math.floor((z - r) / 64); j <= Math.floor((z + r) / 64); j++) for (const it of this.m.get(i * 4096 + j) ?? []) s.add(it); return s; } }
const bbox = p => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
// a disc (x, z, r) clips a footprint when its centre is inside the solid (outside courtyards) or it reaches a wall loop
const discHitsPart = (x, z, r, q) => (pip(q.p, x, z) && !q.holes.some(h => pip(h, x, z))) || loopDist(q.p, x, z) < r || q.holes.some(h => loopDist(h, x, z) < r);

// ---------- 1. world scale ----------
{
  const t = performance.now(); const w = new World(6202); const ms = performance.now() - t;
  check('m1-scale', 'world is 4608 m with an 18 x 18 founding grid, a 6 m terrain raster (769 x 769 samples) and 768 m DNA spacing',
    WORLD === 4608 && GRID_N === 18 && RASTER === 6 && w.T.n === 769 && PLACEMENT.minSpacingM === 768 && Object.values(CITY_REGISTRY).every(c => c.placement.minSpacingM === 768),
    { WORLD, GRID_N, RASTER, samples: `${w.T.n} x ${w.T.n}`, initMs: +ms.toFixed(1), planBlocks: w.plan.blocks.size });
}

// ---------- 2. tree species ----------
{
  const T = { n: 2, step: 1e6, wet: [10, 10, 10, 10], height: [0, 0, 0, 0] }; const sig = {}; let inside = true, counts = true;
  for (const style of Object.keys(SPECIES_OF_STYLE)) for (const x of [100, 100 + 1 / 13, 100 + 2 / 13, 100 + 3 / 13]) for (const pit of [0, 1]) {
    const tree = { x, z: 0, r: 2.4, h: 8, style, ...(pit ? { pit } : {}) }; const sp = treeSpecies(tree);
    const b = blockMesh(T, { parts: [], plates: [], parcels: [], trees: [tree], type: 'urban', key: 0 }).b; const n = b.length / BUILDING_STRIDE;
    if (n !== treeVertexCount(tree)) counts = false;
    // silhouette signature: max radius in 5 height bands (fraction of r) + top height (fraction of h)
    const bands = [0, 0, 0, 0, 0]; let top = 0;
    for (let i = 0; i < b.length; i += BUILDING_STRIDE) { const rr = Math.hypot(b[i] - x, b[i + 2]); if (rr > tree.r + 1e-3) inside = false; const f = b[i + 1] / tree.h; top = Math.max(top, f); const k = Math.max(0, Math.min(4, Math.floor(f * 5))); bands[k] = Math.max(bands[k], rr / tree.r); }
    if (!pit) sig[sp] = { bands: bands.map(v => +v.toFixed(2)), top: +top.toFixed(2), verts: n };
  }
  const species = Object.keys(sig); let minGap = Infinity, pair = null;
  for (let i = 0; i < species.length; i++) for (let j = i + 1; j < species.length; j++) { const a = sig[species[i]], b = sig[species[j]];
    const g = Math.max(...a.bands.map((v, k) => Math.abs(v - b.bands[k])), Math.abs(a.top - b.top)); if (g < minGap) { minGap = g; pair = [species[i], species[j]]; } }
  const byCity = Object.fromEntries(Object.values(CITY_REGISTRY).map(c => [c.id, SPECIES_OF_STYLE[c.morphology.landscapeStyle]]));
  const want = { fez: 'palm', santorini: 'palm', lisbon: 'cypress', venice: 'cypress', kyoto: 'kyoto', amsterdam: 'willow', singapore: 'umbrella', paris: 'plane', barcelona: 'plane', manhattan: 'oak', chicago: 'oak', tokyo: 'oak' };
  check('m1-flora-species', 'each city DNA maps to its botanical species; the 9 silhouettes differ by >= 0.1 r in some height band; every vertex stays inside the canopy radius; vertex counts match treeVertexCount',
    JSON.stringify(byCity) === JSON.stringify(Object.fromEntries(Object.keys(byCity).map(k => [k, want[k]]))) && species.length === 9 && minGap >= 0.1 && inside && counts,
    { species: sig, closestPair: pair, minGap: +minGap.toFixed(2), inside, counts });
}

// ---------- 3. 12 cities simultaneously + zero clipping ----------
for (const seed of (process.env.M1_SEEDS ?? "6202,6203,6204").split(",").map(Number)) {
  const R = {}; out.seeds[seed] = R; const w = new World(seed);
  const founded = foundAll(w); R.founded = founded;
  let minSep = Infinity; for (let i = 0; i < w.origins.length; i++) for (let j = i + 1; j < w.origins.length; j++) minSep = Math.min(minSep, Math.hypot(w.origins[i].x - w.origins[j].x, w.origins[i].z - w.origins[j].z));
  R.minOriginSeparationM = Math.round(minSep);
  check(`m1-${seed}-twelve-cities`, `seed ${seed}: all 12 DNAs are founded on the same 4608 m map, every pair of origins >= 768 m apart`,
    founded.every(f => f.accepted) && w.origins.length === 12 && new Set(w.origins.map(o => o.dna)).size === 12 && DNAS.length === 12 && minSep >= 767,
    { founded: founded.map(f => `${f.dna}@${f.cell}:${f.accepted ? f.blocks : f.reason}`), minSep: Math.round(minSep) });
  // grow every city a little so frontage rows, quays, bridges and mixed edges exist
  for (let round = 0; round < 3; round++) for (const o of w.origins) w.develop(o.x, o.z, { k: 6, radius: 1e9 });
  R.counts = w.counts();
  // geometry indexes
  const parts = new Hash(), roads = new Hash(), plates = new Hash(); const trees = []; const civics = [];
  for (const b of w.committed.values()) {
    for (const q of b.geo.parts) { const [a, c, d, e] = bbox(q.p); parts.add(a, c, d, e, q); }
    for (const pl of b.geo.plates) { const [a, c, d, e] = bbox(pl.p); plates.add(a, c, d, e, pl); }
    for (const t of b.geo.trees) trees.push(t);
    const cv = civicSite(b.geo); if (cv) civics.push({ ...cv, block: b.key, R: civicRadius(cv) });
  }
  for (const r of w.builtEdges.values()) { const [ax, az] = w.frozenNodes.get(r.a), [bx, bz] = w.frozenNodes.get(r.b); roads.add(Math.min(ax, bx) - 20, Math.min(az, bz) - 20, Math.max(ax, bx) + 20, Math.max(az, bz) + 20, { ax, az, bx, bz, hw: r.w / 2, k: r.k }); }
  const offenders = []; const bad = (kind, o) => { if (offenders.length < 12) offenders.push({ kind, ...o }); };
  let treeHits = 0, treeRoad = 0;
  for (const t of trees) {
    for (const q of parts.near(t.x, t.z, t.r + 1)) if (discHitsPart(t.x, t.z, t.r, q)) { treeHits++; bad('tree-building', { x: +t.x.toFixed(1), z: +t.z.toFixed(1), r: t.r, style: t.style }); break; }
    for (const r of roads.near(t.x, t.z, t.r + 20)) if (segDist(t.x, t.z, r.ax, r.az, r.bx, r.bz) < r.hw + t.r - 1e-6) { treeRoad++; bad('tree-carriageway', { x: +t.x.toFixed(1), z: +t.z.toFixed(1), r: t.r, k: r.k, d: +segDist(t.x, t.z, r.ax, r.az, r.bx, r.bz).toFixed(2), hw: r.hw }); break; }
  }
  let civicHits = 0, civicTree = 0, civicRoad = 0, civicHidden = 0;
  for (const c of civics) {
    if (c.s === 0) { civicHidden++; continue; }
    for (const q of parts.near(c.x, c.z, c.R + 1)) if (discHitsPart(c.x, c.z, c.R, q)) { civicHits++; bad('civic-building', { kind: c.kind, x: +c.x.toFixed(1), z: +c.z.toFixed(1), R: +c.R.toFixed(2) }); break; }
    for (const t of trees) if (Math.hypot(t.x - c.x, t.z - c.z) < t.r + c.R) { civicTree++; bad('civic-tree', { kind: c.kind, x: +c.x.toFixed(1), z: +c.z.toFixed(1) }); break; }
    for (const r of roads.near(c.x, c.z, c.R + 20)) if (segDist(c.x, c.z, r.ax, r.az, r.bx, r.bz) < r.hw + c.R) { civicRoad++; bad('civic-carriageway', { kind: c.kind, block: c.block, x: +c.x.toFixed(1), z: +c.z.toFixed(1), R: +c.R.toFixed(2), s: +c.s.toFixed(2), rk: r.k, d: +segDist(c.x, c.z, r.ax, r.az, r.bx, r.bz).toFixed(2), hw: r.hw }); break; }
  }
  const furn = []; streetFurnitureMesh(w, furn); let furnHits = 0, furnTree = 0, furnCivic = 0, furnRoad = 0;
  for (const f of furn) {
    for (const q of parts.near(f.x, f.z, f.r + 1)) if (discHitsPart(f.x, f.z, f.r, q)) { furnHits++; bad('furniture-building', f); break; }
    for (const t of trees) if (Math.hypot(t.x - f.x, t.z - f.z) < t.r + f.r) { furnTree++; bad('furniture-tree', f); break; }
    for (const c of civics) if (c.s > 0 && Math.hypot(c.x - f.x, c.z - f.z) < c.R + f.r) { furnCivic++; bad('furniture-civic', f); break; }
    for (const r of roads.near(f.x, f.z, f.r + 20)) if (segDist(f.x, f.z, r.ax, r.az, r.bx, r.bz) < r.hw + f.r - 1e-6) { furnRoad++; bad('furniture-carriageway', { ...f, rk: r.k }); break; }
  }
  // rural scatter: the same render mask the page builds (block plates + built ribbons), then an exact audit of what stays visible
  const mask = new UrbanMask(WORLD); const meshMs = [];
  for (const b of w.committed.values()) { const t0 = performance.now(); const m = blockMesh(w.T, b.geo); meshMs.push(performance.now() - t0); mask.plate(m.plate); }
  for (const r of w.builtEdges.values()) { const [ax, az] = w.frozenNodes.get(r.a), [bx, bz] = w.frozenNodes.get(r.b); mask.road(ax, az, bx, bz, r.w); }
  const sc = scatterSites(w.T, seed).sites; let visible = 0, hidden = 0, scatterHits = 0, closest = Infinity;
  for (let i = 0; i < sc.length / SCATTER_STRIDE; i++) {
    const b = i * SCATTER_STRIDE; const x = sc[b], z = sc[b + 2]; const foot = SCATTER_FOOT_M[sc[b + 3]] * sc[b + 4];
    if (!scatterVisible(sc, i, mask)) { hidden++; continue; } visible++;
    let gap = Infinity;
    for (const pl of plates.near(x, z, foot + 40)) { if (pip(pl.p, x, z) && !pl.holes.some(h => pip(h, x, z))) gap = -1; else gap = Math.min(gap, loopDist(pl.p, x, z) - foot); }
    for (const q of parts.near(x, z, foot + 40)) if (discHitsPart(x, z, foot, q)) gap = -1;
    for (const r of roads.near(x, z, foot + 40)) gap = Math.min(gap, segDist(x, z, r.ax, r.az, r.bx, r.bz) - r.hw - foot);
    closest = Math.min(closest, gap); if (gap < 1) { scatterHits++; bad('scatter-urban', { kind: sc[b + 3], x: +x.toFixed(1), z: +z.toFixed(1), gap: +gap.toFixed(2) }); }
  }
  R.clip = { trees: trees.length, treeHits, treeRoad, civics: civics.length, civicHidden, civicHits, civicTree, civicRoad, furniture: furn.length, furnHits, furnTree, furnCivic, furnRoad,
    scatter: { visible, hidden, hits: scatterHits, closestGapM: +closest.toFixed(2) }, offenders };
  R.meshMsPerBlock = P(meshMs);
  check(`m1-${seed}-zero-clipping`, `seed ${seed}, 12-city world: no tree canopy, civic piece or lamppost / bollard overlaps a footprint, carriageway or each other; every visible rural scatter mesh stays >= 1 m from plates, footprints and ribbons; block mesh p50 < 2 ms`,
    trees.length > 200 && furn.length > 50 && treeHits + treeRoad + civicHits + civicTree + civicRoad + furnHits + furnTree + furnCivic + furnRoad + scatterHits === 0 && visible > 1000 && R.meshMsPerBlock.p50 < 2,
    { ...R.clip, offenders: offenders.slice(0, 6), mesh: R.meshMsPerBlock, counts: R.counts });
  void wetAt;
}
const pass = out.checks.filter(c => c.pass).length; out.summary = `${pass}/${out.checks.length}`; console.log(`\n${out.summary} checks passed`);
writeFileSync('experiments/reboot-01/evidence/verify-reboot-01-m1.json', JSON.stringify(out, null, 1)); process.exit(pass === out.checks.length ? 0 : 1);
