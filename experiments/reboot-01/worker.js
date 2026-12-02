// REBOOT-01 world worker. Owns the authoritative World; the page only draws what this worker sends.
// Interaction loop: one request at a time (the page never queues more than one), answered from the geometry cache when the
// look-ahead already generated the blocks. Look-ahead: a BOUNDED queue (<= 40 blocks nearest to the player's focus) that is
// generated one block per macrotask, so a new request is never stuck behind background work for more than one block.
import { World, placementCheck, DEVELOP, DIRECTIVES, WORLD } from './core/world.js';
import { blockZone, fitness, nearestOriginM } from './core/zoning.js';
import { blockMesh, roadMesh, streetFurnitureMesh } from './core/mesh.js';
import { edgeNodes, nodeSpokes, influenceAt, isRoad, widthOf, C } from './core/plan.js';
import { registerCityDNA } from './core/citySchema.js';

const LOOK_MAX = 40, MESH_MAX = 160; let world = null; const meshes = new Map(); let queue = []; let focus = { x: WORLD / 2, z: WORLD / 2 }; let timer = null;
const stats = { lookGenerated: 0, lookMs: 0, maxQueue: 0, requests: [] };
const post = (m, transfer = []) => postMessage(m, transfer);
// O1 (display only): every built or frozen-planned road spoke at the nodes of this batch, so roadMesh paints an avenue
// crosswalk only where a real cross street meets the node, including streets built by an earlier or a later action.
function junctionLinks(roads) {
  const out = [], seen = new Set(), F = world.F, at = n => world.frozenNodes.get(n) ?? [world.plan.nx[n], world.plan.nz[n]];
  for (const r of roads) for (const n of [r.a, r.b]) for (const [e] of nodeSpokes(F, n)) {
    if (seen.has(e)) continue;
    seen.add(e);
    const built = world.builtEdges.get(e), frozen = world.frozenEdges.get(e);
    const k = built?.k ?? frozen?.[0]; if (!k) continue;
    const [a, b] = edgeNodes(F, e); const [ax, az] = at(a), [bx, bz] = at(b);
    out.push({ ax, az, bx, bz, k, w: built?.w ?? widthOf(k, frozen?.[1]) }); }
  return out;
}


function packet(res, req) {
  const t = performance.now(); const blocks = []; const transfer = []; let meshMs = 0, coldBlocks = 0;
  res.blocks.forEach((b, i) => {
    const tm = performance.now(); const k = `${world.planVersion}:${b.key}`;
    // Look-ahead meshes use Balanced at density 1.
    const variant = b.density !== 1 || (res.event.directive && b.geo.parts.some(p => p.parentDnas));
    const cachedMesh = meshes.get(k); meshes.delete(k);
    const meshCached = !variant && !!cachedMesh;
    const mesh = meshCached ? cachedMesh : blockMesh(world.T, b.geo);
    meshMs += performance.now() - tm; if (!b.cached) coldBlocks++;
    blocks.push({ key: b.key, cx: b.cx, cz: b.cz, sM: b.sM, sV: b.sV, type: b.type, slope: b.slope, zone: b.geo.zone, offset: i * 0.16, geoCached: b.cached, meshCached, stats: b.geo.stats, trees: b.geo.trees, b: mesh.b, plate: mesh.plate, lines: mesh.lines, foot: mesh.foot });
    transfer.push(mesh.b.buffer, mesh.plate.buffer, mesh.lines.buffer);
  });
  const order = new Map(res.blocks.map((b, i) => [b.key, i])); const roads = roadMesh(world.T, res.roads.map(r => ({ ...r, delay: (order.get(r.block) ?? 0) * 0.16 })), 0, junctionLinks(res.roads)); transfer.push(roads.buffer);
  const furniture = streetFurnitureMesh(world); transfer.push(furniture.buffer);
  const roadLines = res.roads.map(r => [r.ax, r.az, r.bx, r.bz, r.k, r.w, r.sM, influenceAt(world.origins, (r.ax + r.bx) / 2, (r.az + r.bz) / 2).dominantDna]);
  const out = { type: 'result', req, accepted: true, event: res.event, blocks, roads, furniture, roadLines, origins: world.origins, frontier: frontier(), planned: planned(), counts: world.counts(), hash: world.stateHash(),
    timing: { worldMs: res.ms, packMs: +(performance.now() - t).toFixed(2), meshMs: +meshMs.toFixed(2), coldBlocks, cachedBlocks: res.blocks.length - coldBlocks, planMs: res.planMs ?? null, queue: queue.length } };
  for (const b of blocks) transfer.push(...b.foot.map(f => f.buffer));
  return [out, transfer];
}
// G1: each frontier block carries its plan-only zone and its fitness (0-100) under every directive, for the probe and overlay
function zoneFit(b) { const zone = blockZone(world.plan, world.origins, b, world.seed); const d = nearestOriginM(world.origins, b.cx, b.cz); const fit = {}; for (const dir of DIRECTIVES) fit[dir] = fitness(zone, dir, dir === 'balanced' ? null : world.directiveBias(dir)(b), d); return { zone, fit }; }
function frontier() { const P = world.plan; const F = P.F; const out = []; for (const k of world.frontier) { const b = P.blocks.get(k); if (!b) continue; const q = []; for (const c of b.cells) { const I = c % F.NI, J = Math.floor(c / F.NI); const n00 = J * (F.NI + 1) + I; for (const n of [n00, n00 + 1, n00 + F.NI + 2, n00 + F.NI + 1]) q.push(P.nx[n], P.nz[n]); } const sl = world.slope(b); out.push({ key: k, cx: b.cx, cz: b.cz, sV: b.sV, type: b.type, ...zoneFit(b), slope: sl.cls, slopeDeg: +sl.mean.toFixed(1), terrainBias: +world.terrainBias(b).toFixed(1), cached: world.isCached(k) || meshes.has(`${world.planVersion}:${k}`), quads: q }); } return out; }
function planned() { const P = world.plan; const o = []; for (let e = 0; e < P.F.E; e++) { const k = P.cls[e]; if (!k || world.builtEdges.has(e)) continue; if (!isRoad(k) && k !== C.CANAL) continue; const [a, b] = edgeNodes(P.F, e); o.push(P.nx[a], P.nz[a], P.nx[b], P.nz[b], k); } return new Float32Array(o); }
let lookOn = true;
function schedule() { if (!lookOn) { queue = []; return; } queue = world ? world.lookahead(focus.x, focus.z, LOOK_MAX) : []; stats.maxQueue = Math.max(stats.maxQueue, queue.length); if (!timer && queue.length) timer = setTimeout(step, 0); }
function step() {
  timer = null; if (!world) return; const b = queue.shift(); if (!b) return post({ type: 'idle', counts: world.counts(), look: { ...stats, requests: undefined } });
  if (world.plan.blocks.get(b.key) === b && !world.committed.has(b.key)) { const t = performance.now(); const { geo, cached } = world.geometry(b); if (!cached) { const k = `${world.planVersion}:${b.key}`; meshes.set(k, blockMesh(world.T, geo)); if (meshes.size > MESH_MAX) meshes.delete(meshes.keys().next().value); stats.lookGenerated++; stats.lookMs += performance.now() - t; } }
  timer = setTimeout(step, 0);
}
onmessage = ({ data: m }) => {
  const recv = performance.now();
  try {
    if (m.type === 'registerCity') { const r = registerCityDNA(m.spec); return post({ type: 'registered', req: m.req, ok: r.ok, error: r.error ?? null, id: r.city?.id ?? null }); }
    if (m.type === 'init') {
      for (const c of m.cities ?? []) registerCityDNA(c); // custom (API) cities registered on the page before this world
      lookOn = m.lookahead !== false;
      clearTimeout(timer); timer = null; queue = []; meshes.clear(); const t = performance.now(); world = new World(m.seed, m.version); const T = world.T;
      post({ type: 'ready', req: m.req, seed: world.seed, n: T.n, step: T.step, height: T.height.slice(), wet: T.wet.slice(), river: T.river, mountain: T.mountain, ms: +(performance.now() - t).toFixed(1) });
      if (m.events?.length) { for (const e of m.events) { const r = e.kind === 'found' ? world.found(e.dna, e.gx, e.gy) : world.develop(e.x, e.z, { k: e.k, radius: e.radius, directive: e.directive, density: e.density }); if (!r.accepted) break; const [o, tr] = packet(r, m.req); o.replayed = true; post(o, tr); } }
      return;
    }
    if (!world) return;
    if (m.type === 'check') return post({ type: 'check', req: m.req, ...placementCheck(world.T, world.origins, m.dna, m.gx, m.gy) });
    if (m.type === 'focus') { focus = { x: m.x, z: m.z }; schedule(); return; }
    if (m.type === 'found' || m.type === 'develop') {
      clearTimeout(timer); timer = null; const r = m.type === 'found' ? world.found(m.dna, m.gx, m.gy) : world.develop(m.x, m.z, { k: m.k ?? DEVELOP.k, radius: m.radius ?? DEVELOP.radiusM, directive: m.directive ?? 'balanced', density: m.density ?? 1 });
      if (!r.accepted) { post({ type: 'result', req: m.req, accepted: false, reason: r.reason, timing: { worldMs: +(performance.now() - recv).toFixed(2) } }); schedule(); return; }
      if (m.type === 'develop') focus = { x: m.x, z: m.z }; else focus = { x: world.origins.at(-1).x, z: world.origins.at(-1).z };
      const [o, tr] = packet(r, m.req); o.timing.workerMs = +(performance.now() - recv).toFixed(2); stats.requests.push({ kind: m.type, ...o.timing }); post(o, tr); schedule(); return;
    }
    if (m.type === 'export') return post({ type: 'export', req: m.req, data: world.export(), signatures: world.signatures(), counts: world.counts(), look: { ...stats, requests: stats.requests.slice(-200) } });
  } catch (err) { post({ type: 'error', req: m.req, message: String(err?.stack ?? err) }); }
};
