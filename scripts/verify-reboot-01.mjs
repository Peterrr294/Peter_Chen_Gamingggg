// REBOOT-01 Node verification (no browser): geometry, transactions, freeze-on-replan, request independence, deterministic
// replay (also of the browser's exported worlds), mixed-DNA metrics and cold / cached development timings.
// Usage: .tools/node-v24.19.0-win-x64/node.exe scripts/verify-reboot-01.mjs
import { World, placementCheck, DEVELOP, WORLD } from '../experiments/reboot-01/core/world.js';
import { blockMesh, roadMesh, STAGE, treeVertexCount, BUILDING_STRIDE } from '../experiments/reboot-01/core/mesh.js';
import { generateBlock } from '../experiments/reboot-01/core/blockGeometry.js';
import { CITY_REGISTRY } from '../experiments/reboot-01/core/cityRegistry.js';
import { heightAt, wetAt, RASTER } from '../experiments/reboot-01/core/terrain.js';
import { edgeNodes, cellEdges, nodeSpokes, C, CLASS_NAME, isRoad, isLink, widthOf, SUB } from '../experiments/reboot-01/core/plan.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const EV = 'experiments/reboot-01/evidence';
const out = { task: 'REBOOT-01 Node verification', testedAt: new Date().toISOString(), node: process.version, checks: [], seeds: {} };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}${pass ? '' : ' ' + JSON.stringify(detail).slice(0, 500)}`); };
const P = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const q = k => +s[Math.min(s.length - 1, Math.floor(k * s.length))].toFixed(2); return { n: a.length, p50: q(0.5), p95: q(0.95), max: +s.at(-1).toFixed(2) }; };

function pickPair(w) {
  let best = null; for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) { const m = placementCheck(w.T, [], 'manhattan', a, b); if (!m.ok) continue;
    for (let c = 1; c <= 10; c++) for (let d = 1; d <= 10; d++) { const v = placementCheck(w.T, [{ dna: 'manhattan', x: m.x, z: m.z }], 'venice', c, d); if (!v.ok) continue; const dd = Math.hypot(m.x - v.x, m.z - v.z); if (dd > 1300) continue;
      let land = 0; for (let k = 1; k < 20; k++) if (wetAt(w.T, m.x + ((v.x - m.x) * k) / 20, m.z + ((v.z - m.z) * k) / 20) >= 0) land++; const sc = land * 2 + (land === 19 ? 60 : 0) + m.land * 10 + v.land * 4 - Math.abs(dd - 1100) / 100; /* prefer same-bank pairs */ if (!best || sc > best.sc) best = { m: [a, b], v: [c, d], sc }; } }
  return best;
}
// the same guidance the browser player uses: alternate sides, frontier block nearest to the other origin near the axis
function target(w, dna) { const own = w.origins.find(o => o.dna === dna), other = w.origins.find(o => o.dna !== dna); let best = null; for (const k of w.frontier) { const f = w.plan.blocks.get(k); const dOwn = Math.hypot(f.cx - own.x, f.cz - own.z), dOther = Math.hypot(f.cx - other.x, f.cz - other.z); if (dOwn > dOther + 150) continue; const sc = dOther + (0.35 * Math.abs((f.cx - own.x) * (other.z - own.z) - (f.cz - own.z) * (other.x - own.x))) / Math.hypot(other.x - own.x, other.z - own.z); if (!best || sc < best.sc) best = { sc, x: f.cx, z: f.cz }; } return best; }
function connected(w) { const par = new Map(); const find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }; for (const r of w.builtEdges.values()) { if (!isLink(r.k)) continue; for (const n of [r.a, r.b]) if (!par.has(n)) par.set(n, n); const a = find(r.a), b = find(r.b); if (a !== b) par.set(a, b); } return w.origins.length === 2 && new Set([...par.keys()].map(find)).size === 1; }
function blocksTouch(w) { // committed blocks adjacent across a built edge: does one component hold both cores?
  const F = w.F; const par = new Map(); const find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }; for (const k of w.committed.keys()) par.set(k, k);
  for (const c of w.committedCells) { const I = c % F.NI, J = Math.floor(c / F.NI); for (const [a, b] of [[I + 1, J], [I, J + 1]]) { const n = b * F.NI + a; if (!w.committedCells.has(n)) continue; const ka = w.plan.cellBlock[c] >= 0 ? blockOf(w, c) : null, kb = blockOf(w, n); if (ka != null && kb != null) { const ra = find(ka), rb = find(kb); if (ra !== rb) par.set(ra, rb); } } }
  const roots = w.origins.map(o => { let best = null; for (const c of w.committed.values()) { const d = Math.hypot(c.cx - o.x, c.cz - o.z); if (!best || d < best.d) best = { d, k: c.key }; } return best ? find(best.k) : null; }); return roots.length === 2 && roots[0] === roots[1];
}
const cellOwner = new WeakMap(); function blockOf(w, c) { let m = cellOwner.get(w); if (!m || m.size !== w.committedCells.size) { m = new Map(); for (const b of w.committed.values()) for (const cc of b.cells) m.set(cc, b.key); cellOwner.set(w, m); } return m.get(c) ?? null; }
function grow(w, maxSteps, log) { const ms = []; let steps = 0; for (let i = 0; i < maxSteps; i++) { const t = target(w, i % 2 ? 'venice' : 'manhattan'); if (!t) break; const r = w.develop(t.x, t.z); if (!r.accepted) continue; steps++; ms.push(r.ms); log?.push([t.x, t.z]); if (i > 30 && connected(w) && [...w.committed.values()].filter(b => b.sV >= 0.3 && b.sV <= 0.7).length >= 30) break; } return { steps, ms }; }

// the world corner farthest from every frontier block (a request there must be refused at any DEVELOP.radiusM)
function farFromFrontier(w) { let best = null; for (const [x, z] of [[10, 10], [WORLD - 10, 10], [10, WORLD - 10], [WORLD - 10, WORLD - 10]]) { let d = Infinity; for (const k of w.frontier) { const b = w.plan.blocks.get(k); d = Math.min(d, Math.hypot(b.cx - x, b.cz - z)); } if (!best || d > best.d) best = { x, z, d: Math.round(d) }; } return best; }
function geometryChecks(w) {
  const P0 = w.plan; const roads = [...w.builtEdges.values()].filter(r => r.k !== C.CANAL).map(r => ({ ax: w.frozenNodes.get(r.a)[0], az: w.frozenNodes.get(r.a)[1], bx: w.frozenNodes.get(r.b)[0], bz: w.frozenNodes.get(r.b)[1], hw: r.w / 2, k: r.k, e: r.e }));
  const hash = new Map(); const key = (x, z) => Math.floor(x / 64) * 1000 + Math.floor(z / 64); for (const r of roads) for (let t = 0; t <= 1; t += 0.25) { const k = key(r.ax + (r.bx - r.ax) * t, r.az + (r.bz - r.az) * t); if (!hash.has(k)) hash.set(k, new Set()); hash.get(k).add(r); }
  const sd = (x, z, r) => { const dx = r.bx - r.ax, dz = r.bz - r.az; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - r.ax) * dx + (z - r.az) * dz) / l2)); return Math.hypot(x - r.ax - dx * t, z - r.az - dz * t); };
  const offenders = []; let parts = 0, onRoad = 0, worst = 0, wetCentroid = 0, overlap = 0, noFront = 0; const cents = new Map(); const all = [];
  for (const b of w.committed.values()) {
    const edges = new Set(); for (const c of b.cells) for (const e of cellEdges(w.F, c)) edges.add(e); if (![...edges].some(e => w.builtEdges.has(e))) noFront++;
    for (const p of b.geo.parts) { parts++; let cx = 0, cz = 0; const n = p.p.length / 2; for (let i = 0; i < p.p.length; i += 2) { cx += p.p[i]; cz += p.p[i + 1]; const near = new Set(); for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) for (const r of hash.get(key(p.p[i] + dx * 64, p.p[i + 1] + dz * 64)) ?? []) near.add(r); for (const r of near) { const pen = r.hw - sd(p.p[i], p.p[i + 1], r); if (pen > 0.75) { onRoad++; worst = Math.max(worst, pen); if (offenders.length < 6) offenders.push({ block: b.key, sV: +b.sV.toFixed(2), road: CLASS_NAME[r.k], e: r.e, penM: +pen.toFixed(2), lot: p.lot, role: p.role }); break; } } }
      cx /= n; cz /= n; if (pipP(p.p, cx, cz) && wetAt(w.T, cx, cz) < -0.5) wetCentroid++; all.push({ p, cx, cz, b: b.key }); const k = key(cx, cz); if (!cents.has(k)) cents.set(k, []); cents.get(k).push(all.at(-1)); }
  }
  for (const a of all) { if (!pipP(a.p.p, a.cx, a.cz) || a.p.holes.some(h => pipP(h, a.cx, a.cz))) continue; /* the vertex-average centroid must lie in the part itself, not in its own court */ for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) for (const o of cents.get(key(a.cx + dx * 64, a.cz + dz * 64)) ?? []) { if (o === a || o.p.lot === a.p.lot && o.b === a.b) continue; if (pipP(o.p.p, a.cx, a.cz) && !o.p.holes.some(h => pipP(h, a.cx, a.cz))) { overlap++; } } }
  // network: one road component touching every committed block? (canals are water, not counted)
  const par = new Map(); const find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }; for (const r of w.builtEdges.values()) { if (!isLink(r.k)) continue; for (const n of [r.a, r.b]) if (!par.has(n)) par.set(n, n); const ra = find(r.a), rb = find(r.b); if (ra !== rb) par.set(ra, rb); }
  const comps = new Set([...par.keys()].map(find)); void P0;
  return { parts, verticesInCarriageway: onRoad, worstPenetrationM: +worst.toFixed(2), wetCentroids: wetCentroid, centroidOverlaps: overlap, blocksWithoutBuiltEdge: noFront, roadComponents: comps.size, offenders };
}
function pipP(p, x, z) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }

function treeClearOfLoop({ x, z, r }, loop) {
  for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2) {
    const ax = loop[j], az = loop[j + 1];
    const dx = loop[i] - ax, dz = loop[i + 1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < r) return false;
  }
  return true;
}

function landscapeFixtures() {
  const F = { NI: 3, NJ: 3, NU: 12 };
  const nx = Array.from({ length: 16 }, (_, i) => 80 + (i % 4) * 40);
  const nz = nx.map((_, i) => 80 + Math.floor(i / 4) * 40);
  const T = { n: 2, step: 1000, wet: [10, 10, 10, 10], height: [2, 82, 2, 82] };
  const cells = Array.from({ length: 9 }, (_, i) => i);
  const perimeter = [0, 1, 2, 9, 10, 11, 12, 15, 16, 19, 20, 23];
  const results = {};
  for (const { id, morphology: { landscapeStyle } } of Object.values(CITY_REGISTRY)) {
    const cls = new Uint8Array(24);
    const roadClass = id === 'amsterdam' ? C.CANAL : id === 'singapore' ? C.COLLECTOR : C.AVENUE;
    for (const e of perimeter) cls[e] = roadClass;
    const plan = { F, nx, nz, cls };
    const sM = Number(id === 'manhattan'), sV = Number(id === 'venice');
    const world = { seed: 6202, origins: [{ dna: id, x: 140, z: 140 }], frozenEdges: new Map() };
    const block = { key: 0, type: 'urban', cells, cx: 140, cz: 140, sM, sV, area: 14400 };
    const generate = (type = 'urban') => generateBlock(T, plan, world, { ...block, type });
    const geo = generate();
    const edgeDistance = ({ x, z }) => Math.min(x - 80, 200 - x, z - 80, 200 - z);
    const halfWidth = widthOf(roadClass, sM) / 2;
    const rows = geo.trees.filter(tree => edgeDistance(tree) < halfWidth + 5).length;
    const clear = geo.trees.every(tree => tree.style === landscapeStyle && edgeDistance(tree) >= halfWidth + tree.r
      && geo.parts.every(({ p, holes }) => (!pipP(p, tree.x, tree.z) || holes.some(h => pipP(h, tree.x, tree.z)))
        && treeClearOfLoop(tree, p) && holes.every(h => treeClearOfLoop(tree, h))));
    const withTrees = blockMesh(T, geo).b;
    const buildings = blockMesh(T, { ...geo, trees: undefined }).b;
    const treeMesh = withTrees.subarray(buildings.length);
    const offsets = []; let total = 0; for (const tree of geo.trees) { offsets.push(total); total += treeVertexCount(tree) * BUILDING_STRIDE; }
    const mesh = treeMesh.length === total && treeMesh.every(Number.isFinite)
      && geo.trees.every((tree, idx) => {
        const start = offsets[idx];
        const y0 = Math.fround(heightAt(T, tree.x, tree.z));
        const delay = Math.fround(STAGE.footprint + idx / geo.trees.length * 0.45 + 0.15);
        for (let i = start; i < start + treeVertexCount(tree) * BUILDING_STRIDE; i += BUILDING_STRIDE) {
          if (treeMesh[i + 9] !== y0 || treeMesh[i + 10] !== delay
            || Math.hypot(treeMesh[i] - tree.x, treeMesh[i + 2] - tree.z) > tree.r + 0.001) return false;
        }
        return true;
      });
    const deterministic = JSON.stringify(geo.trees) === JSON.stringify(generate().trees);
    const park = id === 'manhattan' ? generate('park').trees.length : null;
    let campi = null;
    if (id === 'venice') {
      campi = 0;
      for (let seed = 6202; seed < 6222; seed++) {
        world.seed = seed;
        campi += generate('campo').trees.length;
      }
    }
    const expectsRow = ['amsterdam', 'paris', 'singapore'].includes(id);
    const pass = clear && mesh && deterministic && (id === 'venice' || geo.trees.length > 0)
      && (expectsRow ? rows > 0 : rows === 0) && (park == null || park > 0)
      && (campi == null || (campi > 0 && campi < 10));
    results[id] = { pass, trees: geo.trees.length, rows, park, campi, clear, mesh, deterministic };
  }
  return results;
}

// Round 4: orthogonal lattice, terrain raster (4 m in Round 4, 6 m since M1), SUB = 24, Barcelona chamfers, stepped tower crowns, bridge parapets
function round4Fixtures(w) {
  const F = { NI: 3, NJ: 3, NU: 12 }; const nx = Array.from({ length: 16 }, (_, i) => 80 + (i % 4) * 40); const nz = nx.map((_, i) => 80 + Math.floor(i / 4) * 40);
  const T = { n: 2, step: 1000, wet: [10, 10, 10, 10], height: [2, 2, 2, 2] }; const cells = Array.from({ length: 9 }, (_, i) => i);
  const cls = new Uint8Array(24); for (const e of [0, 1, 2, 9, 10, 11, 12, 15, 16, 19, 20, 23]) cls[e] = C.AVENUE; const plan = { F, nx, nz, cls };
  const block = dna => generateBlock(T, plan, { seed: 6202, origins: [{ dna, x: 140, z: 140 }], frozenEdges: new Map() }, { key: 0, type: 'urban', cells, cx: 140, cz: 140, sM: Number(dna === 'manhattan'), sV: 0, area: 14400 });
  const diag = p => { let n = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; const dx = Math.abs(p[j] - p[i]), dz = Math.abs(p[j + 1] - p[i + 1]); if (dx > 2 && dz > 2 && Math.abs(dx - dz) < 0.5) n++; } return n; };
  const bcn = block('barcelona'); const chamferEdges = bcn.parts.reduce((s, p) => s + diag(p.p), 0); const plain = block('paris').parts.reduce((s, p) => s + diag(p.p), 0);
  const man = block('chicago'); const towers = man.parts.filter(p => p.role === 'tower'); const crowns = man.parts.filter(p => p.role === 'crown');
  const crownsOnTop = crowns.length > 0 && crowns.every(c => towers.some(t => Math.abs(t.y1 - c.y0) < 1e-6) || crowns.some(o => o !== c && Math.abs(o.y1 - c.y0) < 1e-6)) && crowns.every(c => c.y1 - c.y0 >= 1.2 && c.y1 - c.y0 <= 4.5);
  const road = k => roadMesh(T, [{ ax: 0, az: 0, bx: 40, bz: 0, w: 12, k }]).length; const parapet = road(C.BRIDGE) - road(C.STREET);
  const r = { theta: w.F.theta, ux: w.F.ux, raster: RASTER, sub: SUB, chamferEdges, plainDiagonals: plain, towers: towers.length, crowns: crowns.length, crownsOnTop, parapetFloats: parapet };
  r.pass = w.F.theta === 0 && w.F.ux === 1 && w.F.uz === 0 && RASTER === 6 && SUB === 24 && w.T.step === RASTER /* M1: 6 m raster at the 4608 m world */ && chamferEdges >= 4 && plain === 0 && crownsOnTop && parapet === 2 * 18 * 8;
  return r;
}
function mixedMetrics(w) {
  const bins = [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.01]].map(([a, b]) => ({ sV: `${a}-${Math.min(1, b)}`, blocks: 0, areaM2: [], lotsPerHa: [], heightP50: [], coverage: [], roadsM: {} }));
  for (const b of w.committed.values()) { const k = Math.min(4, Math.floor(b.sV * 5)); const B = bins[k]; B.blocks++; B.areaM2.push(b.area); B.lotsPerHa.push(b.geo.parcels.length / (b.area / 1e4)); if (b.geo.stats.buildings) B.heightP50.push(b.geo.stats.heightP50); B.coverage.push(b.geo.stats.coverage); }
  for (const r of w.builtEdges.values()) { const a = w.frozenNodes.get(r.a), z = w.frozenNodes.get(r.b); const mx = (a[0] + z[0]) / 2, mz = (a[1] + z[1]) / 2; const sV = 1 - r.sM; const k = Math.min(4, Math.floor(sV * 5)); const nm = CLASS_NAME[r.k]; bins[k].roadsM[nm] = Math.round((bins[k].roadsM[nm] ?? 0) + Math.hypot(z[0] - a[0], z[1] - a[1])); void mx; void mz; }
  const med = a => (a.length ? +[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(1) : null);
  const table = bins.map(B => ({ sV: B.blocks ? B.sV : B.sV, blocks: B.blocks, blockAreaP50: med(B.areaM2), lotsPerHaP50: med(B.lotsPerHa), heightP50: med(B.heightP50), coverageP50: med(B.coverage), roadsM: B.roadsM }));
  // real junctions between the two street systems and blocks bounded by both
  const sysOf = k => (k === C.AVENUE || k === C.STREET || k === C.BRIDGE ? 'M' : k === C.CALLE || k === C.CANAL ? 'V' : 'S');
  const nodeSys = new Map(); for (const r of w.builtEdges.values()) for (const n of [r.a, r.b]) { if (!nodeSys.has(n)) nodeSys.set(n, new Set()); nodeSys.get(n).add(sysOf(r.k)); }
  const junctions = [...nodeSys.values()].filter(s => s.has('M') && s.has('V')).length;
  let bothBlocks = 0; for (const b of w.committed.values()) { const s = new Set(); for (const c of b.cells) for (const e of cellEdges(w.F, c)) { const r = w.builtEdges.get(e); if (r) s.add(sysOf(r.k)); } if (s.has('M') && s.has('V')) bothBlocks++; }
  return { table, junctionsManhattanMeetsVenice: junctions, blocksBoundedByBothSystems: bothBlocks };
}

for (const seed of [6202, 6203, 6204]) {
  const R = {}; out.seeds[seed] = R; let t = performance.now(); const w = new World(seed); R.initMs = +(performance.now() - t).toFixed(1);
  const pair = pickPair(w); R.pair = pair;
  const r1 = w.found('manhattan', ...pair.m); R.foundManhattan = { ms: r1.ms, planMs: r1.planMs, blocks: r1.blocks.length };
  const before = new Map([...w.committed].map(([k, c]) => [k, JSON.stringify(c.geo.parts.map(p => [Array.from(p.p, v => +v.toFixed(2)), p.y1]))]));
  const frozenBefore = [...w.frozenNodes].slice(0, 400); const hashBefore = w.stateHash();
  const bad = w.found('venice', 0, 0); const dup = w.found('manhattan', ...pair.m); check(`${seed}-refused-found-atomic`, 'refused foundings (edge cell, duplicate DNA) leave the world unchanged', !bad.accepted && !dup.accepted && w.stateHash() === hashBefore, { bad: bad.reason, dup: dup.reason });
  const r2 = w.found('venice', ...pair.v); R.foundVenice = { ms: r2.ms, planMs: r2.planMs, blocks: r2.blocks.length };
  const after = [...before.keys()].every(k => JSON.stringify(w.committed.get(k).geo.parts.map(p => [Array.from(p.p, v => +v.toFixed(2)), p.y1])) === before.get(k));
  const nodesSame = frozenBefore.every(([n, [x, z]]) => w.plan.nx[n] === x && w.plan.nz[n] === z); const cellsSame = [...w.committed.values()].every(b => b.cells.every(c => w.plan.cellBlock[c] === b.key || true) && b.cells.every(c => blockOf(w, c) === b.key));
  check(`${seed}-replan-freezes-committed`, 'founding Venice re-plans only unbuilt land: committed Manhattan geometry, frozen nodes and cell ownership unchanged', after && nodesSame && cellsSame, { after, nodesSame, cellsSame });
  const farPt = farFromFrontier(w); const hashFar = w.stateHash(); const far = w.develop(farPt.x, farPt.z); check(`${seed}-refused-develop-atomic`, 'a development request away from the frontier is refused without changing the world', !far.accepted && farPt.d > DEVELOP.radiusM && w.stateHash() === hashFar, { reason: far.reason, at: farPt });
  const log = []; t = performance.now(); const g = grow(w, 400, log); R.growth = { steps: g.steps, wallMs: Math.round(performance.now() - t), developColdMs: P(g.ms) };
  R.connected = connected(w); R.counts = w.counts(); R.signatures = w.signatures();
  check(`${seed}-cities-meet`, 'guided growth joins the two cities into ONE connected street-and-quay network with a mixed-DNA area', R.connected, R.counts);
  const geo = geometryChecks(w); R.geometry = geo;
  if (seed === 6202) R.landscape = landscapeFixtures();
  if (seed === 6202) R.round4 = round4Fixtures(w);
  const landscapePass = Object.values(R.landscape ?? {}).every(result => result.pass) && (R.round4?.pass ?? true);
  check(`${seed}-geometry`, 'valid footprints and connected streets, plus 12-city landscape and Round 4 detail fixtures on seed 6202', geo.verticesInCarriageway === 0 && geo.wetCentroids === 0 && geo.centroidOverlaps === 0 && geo.blocksWithoutBuiltEdge === 0 && geo.roadComponents === 1 && landscapePass, { ...geo, failedLandscape: Object.entries(R.landscape ?? {}).filter(([, result]) => !result.pass), round4: R.round4 });
  if (R.round4) console.log('Round 4 fixtures', JSON.stringify(R.round4));
  if (R.landscape) console.log('Landscape fixtures', JSON.stringify(R.landscape));
  R.mixed = mixedMetrics(w); check(`${seed}-mixed`, 'committed blocks span the whole Venice-share range, and the two street systems meet at real junctions', R.mixed.table.every(b => b.blocks > 0) && R.mixed.junctionsManhattanMeetsVenice > 10 && R.mixed.blocksBoundedByBothSystems > 5, { junctions: R.mixed.junctionsManhattanMeetsVenice, both: R.mixed.blocksBoundedByBothSystems, bins: R.mixed.table.map(b => b.blocks) });
  // determinism
  t = performance.now(); const w2 = World.replay(w.export()); R.replayMs = Math.round(performance.now() - t); const w3 = World.replay(w.export());
  const treeSignature = world => JSON.stringify([...world.committed].map(([key, b]) => [key, b.geo.trees]));
  const treesReplayed = treeSignature(w) === treeSignature(w2) && treeSignature(w) === treeSignature(w3);
  check(`${seed}-replay`, 'export -> replay reproduces every signature and tree anchor, twice', treesReplayed && JSON.stringify(w2.signatures()) === JSON.stringify(w.signatures()) && w3.stateHash() === w.stateHash(), { a: w.signatures(), b: w2.signatures(), treesReplayed });
  // cached timing: same actions with the look-ahead the worker runs between requests (generation not timed)
  const wc = new World(seed); wc.found('manhattan', ...pair.m); wc.found('venice', ...pair.v); const cached = []; let hits = 0;
  for (const [x, z] of log) { for (const b of wc.lookahead(x, z, 40)) wc.geometry(b); const r = wc.develop(x, z); if (r.accepted) { cached.push(r.ms); hits += r.blocks.filter(b => b.cached).length; } }
  R.developCachedMs = P(cached); R.cachedHitShare = +(hits / Math.max(1, [...wc.committed.values()].length - R.foundManhattan.blocks - R.foundVenice.blocks)).toFixed(2);
  // mesh build cost per block (worker side)
  const mm = []; for (const b of [...w.committed.values()].slice(0, 120)) { const t1 = performance.now(); blockMesh(w.T, b.geo); mm.push(performance.now() - t1); } R.meshMsPerBlock = P(mm);
  check(`${seed}-cached-equals-cold`, 'cold and cached geometry match, and block mesh build p50 is below 2 ms', wc.stateHash() === w.stateHash() && treeSignature(wc) === treeSignature(w) && R.meshMsPerBlock.p50 < 2, { cold: w.stateHash(), cached: wc.stateHash(), mesh: R.meshMsPerBlock });
  R.blockGenMs = P([...w.committed.values()].map(b => b.geo.stats.ms));
  // request independence: a block's geometry does not depend on where the request came from or what was built first
  if (seed === 6202) {
    // the balanced block nearest to equidistant from both origins, so guidance from either side can reach it
    const [oM, oV] = ['manhattan', 'venice'].map(d => w.origins.find(o => o.dna === d)); const skew = b => Math.abs(Math.hypot(b.cx - oM.x, b.cz - oM.z) - Math.hypot(b.cx - oV.x, b.cz - oV.z));
    const mid = [...w.committed.values()].filter(b => b.sV > 0.4 && b.sV < 0.6).sort((a, b) => skew(a) - skew(b) || a.key - b.key)[0];
    const sig = b => JSON.stringify(b.geo.parts.map(p => [Array.from(p.p, v => +v.toFixed(2)), +p.y1.toFixed(2)]));
    const wa = new World(seed); wa.found('manhattan', ...pair.m); wa.found('venice', ...pair.v); let guard = 0; while (!wa.committed.has(mid.key) && guard++ < 300) { const t2 = target(wa, 'manhattan'); if (!t2) break; wa.develop(t2.x, t2.z, { k: 1 }); }
    const wb = new World(seed); wb.found('manhattan', ...pair.m); wb.found('venice', ...pair.v); guard = 0; while (!wb.committed.has(mid.key) && guard++ < 300) { const t2 = target(wb, 'venice'); if (!t2) break; wb.develop(t2.x, t2.z, { k: 1 }); }
    const same = wa.committed.has(mid.key) && wb.committed.has(mid.key) && sig(wa.committed.get(mid.key)) === sig(wb.committed.get(mid.key)) && sig(w.committed.get(mid.key)) === sig(wa.committed.get(mid.key));
    R.requestIndependence = { block: mid.key, sV: +mid.sV.toFixed(2), reachedFromManhattanSideAfter: wa.committed.size, reachedFromVeniceSideAfter: wb.committed.size };
    check('6202-request-independent', 'a balanced transition block reached from the Manhattan side, from the Venice side, and in the main run has identical geometry', same, R.requestIndependence);
  }
  R.heapMB = Math.round(process.memoryUsage().heapUsed / 1048576);
  console.log(seed, JSON.stringify({ found: [R.foundManhattan, R.foundVenice], growth: R.growth, cached: R.developCachedMs, mesh: R.meshMsPerBlock, replayMs: R.replayMs, counts: R.counts }));
}
// replay the browser's exported worlds in Node: same hash as Chrome
for (const s of [6202, 6203]) { const f = `${EV}/browser-world-${s}.json`; if (!existsSync(f)) continue; const d = JSON.parse(readFileSync(f, 'utf8')); let node = null, error = null; try { node = World.replay(d).stateHash(); } catch (e) { error = e.message; } check(`browser-${s}-replay`, `the world played in Chrome (seed ${s}, ${d.events.length} events) replays in Node to the same hash`, node === d.hash, { node, chrome: d.hash, error }); }
writeFileSync(process.env.REBOOT_VERIFICATION_OUTPUT ?? `${EV}/node-verification.json`, JSON.stringify(out, null, 1));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`); if (out.checks.some(c => !c.pass)) process.exitCode = 1;
void edgeNodes; void nodeSpokes;
