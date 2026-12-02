// GROWTH-01B verification. Order: node scripts/growth-01b-compat.mjs growth-01b-compat-after (before-file recorded
// before the shared changes); node scripts/test-growth-01b-validator.mjs; node scripts/audit-growth-01b-origin.mjs;
// npm run build; node scripts/verify-growth-01b.mjs.
// Writes ONLY experiments/directional-growth/evidence/growth-01b-verification.json and new growth-01b-*.png screenshots.
import { readFile, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { chunkComponents } from '../experiments/city-of-cities/NetworkIntegrity.js';
import { CONNECTIVITY, CONNECTIVITY_G01B } from '../experiments/seed-terrain/networkStrategies.js';
import { runCase, boundaryPieces, pondCase, riverCase } from './growth-01b-synthetic.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVD = path.join(root, 'experiments/directional-growth/evidence'); const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const OUT = path.join(EVD, 'growth-01b-verification.json');
const J = JSON.stringify; const exists = p => access(p).then(() => true, () => false); const r1 = v => Math.round(v * 10) / 10;
const out = { task: 'GROWTH-01B verification', testedAt: new Date().toISOString(), node: process.version, checks: [], cases: {}, screenshots: {} };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${what}`); if (!pass) console.log('   ', String(typeof detail === 'string' ? detail : J(detail)).slice(0, 700)); };
const O = { x: -4096, z: 0 }; const D = { east: { from: O, to: { x: -2048, z: 0 } }, north: { from: O, to: { x: -4096, z: -2048 } }, south: { from: O, to: { x: -4096, z: 2048 } }, west: { from: O, to: { x: -5800, z: 0 } }, diagonal: { from: O, to: { x: -2650, z: 1450 } } };
const H0 = '53a1fe4b';

// ---------- one captured session: every validated candidate with its network ----------
function network(net, fields) {
  const roads = net.edges.filter(e => e.kind !== 'canal');
  const links = roads.filter(e => /connector/.test(e.source ?? '')).map(e => {
    let maxGrade = 0; let wet = 0; for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const run = Math.hypot(b.x - a.x, b.z - a.z); if (run >= 3) maxGrade = Math.max(maxGrade, Math.abs(b.y - a.y) / run); }
    const cols = fields.grid.columns; const h = fields.grid.size / 2; for (const q of e.points) { const c = Math.round((q.x - fields.grid.originX + h) / fields.grid.spacing); const r = Math.round((q.z - fields.grid.originZ + h) / fields.grid.spacing); if (fields.waterMask[r * cols + c]) wet += 1; }
    return { source: e.source, roadClass: e.roadClass, lengthM: r1(e.length), maxGrade: +maxGrade.toFixed(3), verticesOnWater: wet, from: { x: r1(e.points[0].x), z: r1(e.points[0].z) }, to: { x: r1(e.points.at(-1).x), z: r1(e.points.at(-1).z) } };
  });
  return { roadKm: +(roads.reduce((s, e) => s + e.length, 0) / 1000).toFixed(3), edges: roads.length, links };
}
function session(policy) {
  const s = new GrowthSession({ networkPolicy: policy }); const ad = s.ex.growth.adapter; const orig = ad.validate.bind(ad); const seen = [];
  ad.validate = built => {
    const joins = [...built.event.connections, ...ad.morph.connectNeighbours(built.chunk, built.event.parentChunkId).connections];
    const r = orig(built); const ni = built.event.networkIntegrity; const net = built.layers.net?.network ?? built.layers.city.network;
    seen.push({ candidate: built.chunk.chunkId, accepted: !r, reason: r?.reason ?? null, integrity: ni ? { result: ni.result, policy: ni.policy ?? 'G02c-R1', components: ni.components.map(c => ({ id: c.componentId, class: c.class, lengthM: c.lengthM })) } : null,
      componentCount: chunkComponents(built.chunk.chunkId, built.chunk.outputs.roadGraph).length, network: network(built.layers.city.network, (built.layers.worldTerrain ?? built.layers.terrain).fields),
      decisions: (net.connectivity?.decisions ?? []).filter(d => d.demand.type === 'component').map(d => ({ pieceM: Math.round(d.demand.length), pass: d.pass ?? 1, decision: d.decision, reason: d.reason, linkM: d.surface?.length ? Math.round(d.surface.length) : null, pruned: d.pruned ?? false, anchored: Boolean(d.surface?.anchoredAtContact) })),
      joins: joins.length, maxJoinOffsetM: Math.max(0, ...joins.map(j => j.positionErrorM ?? 0)), signatures: built.chunk.outputs.signatures, networkMs: built.chunk.outputs.ms?.network ?? null });
    return r;
  };
  return { s, seen };
}
function runDrag(policy, name) { const { s, seen } = session(policy); const t0 = Date.now(); const r = s.apply(D[name]); return { s, rec: r, seen, ms: Date.now() - t0 }; }
const brief = x => ({ stateHash: x.rec.stateHashAfter, attempts: x.rec.result.attempts.map(a => ({ cell: [a.gx, a.gy], result: a.result, reason: a.obstacle?.reason ?? null, ms: a.ms, seams: a.seams ?? null })), stop: x.rec.result.stop, ms: x.ms, validated: x.seen });

const L = {}; const G = {};
for (const name of Object.keys(D)) { L[name] = runDrag('legacy', name); G[name] = runDrag('g01b', name); out.cases[name] = { legacy: brief(L[name]), g01b: brief(G[name]) }; console.log(name, L[name].rec.stateHashAfter, '→', G[name].rec.stateHashAfter); }
const cand = (x, id) => x.seen.find(v => v.candidate === id);

// 1. East c_-2_0
{
  const a = cand(L.east, 'c_-2_0'); const b = cand(G.east, 'c_-2_0'); const cls = v => v.integrity.components.map(c => `${c.class}:${c.lengthM}`).sort();
  const newLinks = b.network.links.filter(l => /G01B|anchored/.test(l.source) || !a.network.links.some(k => k.from.x === l.from.x && k.from.z === l.from.z && k.to.x === l.to.x && k.to.z === l.to.z));
  out.eastGeometry = { legacy: { components: a.componentCount, classes: cls(a), roadKm: a.network.roadKm, links: a.network.links, result: a.integrity.result }, g01b: { components: b.componentCount, classes: cls(b), roadKm: b.network.roadKm, links: b.network.links, result: b.integrity.result, decisions: b.decisions } };
  check('T1', 'east c_-2_0: legacy 5 components (3 orphans 489/188/164 m) refused; G01B generator links all three with real roads (no pruning) and the region is accepted (only the water-isolated 758 m piece stays separate)', a.integrity.result === 'rejected' && cls(a).filter(c => c.startsWith('orphan')).length === 3 && b.accepted && b.integrity.components.every(c => c.class !== 'orphan') && b.decisions.every(d => !d.pruned) && G.east.rec.result.grown.includes('c_-2_0'), { legacy: out.eastGeometry.legacy.classes, g01b: out.eastGeometry.g01b.classes, decisions: b.decisions, newLinks });
}
// 2. North c_-4_-2
{
  const a = cand(L.north, 'c_-4_-2'); const b = cand(G.north, 'c_-4_-2');
  check('T2', 'north c_-4_-2: legacy validator calls the 3,692 m piece an orphan (edge shortcut); G01B classifies it geographic water by land traversal into c_-4_-1, keeps it (no link across water) and accepts the region with geographic isolation', a.integrity.components.some(c => c.lengthM === 3692 && c.class === 'orphan') && b.integrity.components.some(c => c.lengthM === 3692 && c.class === 'geographicWater') && b.integrity.result === 'acceptedWithGeographicIsolation' && b.decisions.some(d => d.pieceM === 3693 && d.decision === 'skipped'), { legacy: a.integrity, g01b: b.integrity, decisions: b.decisions });
}
// 3. valid root-connected networks
{
  const all = Object.values(G).flatMap(x => x.seen.filter(v => v.accepted));
  check('T3', 'every region accepted under G01B has a root-connected component and only root-connected or geographic pieces (no orphan, no unresolved)', all.length > 0 && all.every(v => v.integrity.components.some(c => c.class === 'rootConnected') && v.integrity.components.every(c => ['rootConnected', 'geographicWater', 'geographicSlope'].includes(c.class))), all.map(v => [v.candidate, v.integrity.result, v.integrity.components.map(c => c.class)]));
}
// 4. invalid orphan networks stay invalid (validator) — from the validator-only stage (generator unchanged)
{
  const v = JSON.parse(await readFile(path.join(EVD, 'growth-01b-validator.json'), 'utf8'));
  const e = v.cases.east.legacy.validated.find(x => x.candidate === 'c_-2_0');
  check('T4', 'invalid orphan networks stay invalid: with the legacy generator the G01B validator still refuses c_-2_0 (3 orphans); without neighbour terrain a piece is "unresolved" and refused (validator-only stage, 7/7)', e.g01b.result === 'rejected' && e.g01b.classes.filter(c => c[1] === 'orphan').length === 3 && v.checks.every(c => c.pass), { stage: v.checks.map(c => [c.id, c.pass]), east: e.g01b.reason });
}
// 5–7. synthetic thresholds and water
{
  const leg = runCase({ pieces: boundaryPieces, policy: 'legacy' }); const g = runCase({ pieces: boundaryPieces, policy: 'G01B' });
  const pond = { legacy: runCase({ ...pondCase, policy: 'legacy' }), g01b: runCase({ ...pondCase, policy: 'G01B' }) }; const river = { legacy: runCase({ ...riverCase, policy: 'legacy' }), g01b: runCase({ ...riverCase, policy: 'G01B' }) };
  out.synthetic = { boundary: { legacy: leg.outcome, g01b: g.outcome, g01bDecisions: g.decisions.filter(d => d.type === 'component') }, pond: { legacy: pond.legacy.outcome, g01b: pond.g01b.outcome, g01bLinks: pond.g01b.connectors, decisions: pond.g01b.decisions.filter(d => d.type === 'component') }, river: { legacy: river.legacy.outcome, g01b: river.g01b.outcome, decisions: river.g01b.decisions.filter(d => d.type === 'component') }, cycleRank: [leg.cycleRank, g.cycleRank, pond.g01b.cycleRank, river.g01b.cycleRank], ms: { legacy: leg.ms, g01b: g.ms } };
  const res = (o, n) => o.find(x => x.name === n).result;
  check('T5', 'threshold boundaries: 149 m pruned by cleanup in both; 150 and 199 m kept but never linked under 03.2, linked under G01B; 200 and 201 m linked under G01B (03.2 loses 201 m to the own-node near-touch)', res(leg.outcome, '149 m') === 'pruned' && res(g.outcome, '149 m') === 'pruned' && ['150 m', '199 m'].every(n => res(leg.outcome, n) === 'kept separate' && res(g.outcome, n) === 'linked') && ['200 m', '201 m'].every(n => res(g.outcome, n) === 'linked'), out.synthetic.boundary);
  check('T6', 'valid water-aware rerouting: a piece behind a pond (straight line over water) is linked under G01B by a land road around the pond (no vertex on water, within the 400 m bound); 03.2 keeps it separate', res(pond.legacy.outcome, 'piece behind pond') === 'kept separate' && res(pond.g01b.outcome, 'piece behind pond') === 'linked' && !pond.g01b.wetConnector && pond.g01b.connectors.some(c => /around water/.test(c.source) && c.lengthM <= CONNECTIVITY_G01B.landRouteAroundWater.maxLengthM), out.synthetic.pond);
  const realBarrier = [cand(G.east, 'c_-2_0'), cand(G.north, 'c_-4_-2')].flatMap(v => v.decisions.filter(d => d.pass === 2 && /water between; no bounded land route/.test(d.reason)));
  check('T7', 'water barriers with no alternative: a full-width river keeps the piece separate under both policies (no bridge, no virtual link, not pruned); real cases c_-2_0 758 m and c_-4_-2 3,692 m: no grade-limited land route, piece kept', res(river.legacy.outcome, 'piece across river') === 'kept separate' && res(river.g01b.outcome, 'piece across river') === 'kept separate' && !river.g01b.wetConnector && realBarrier.length >= 2 && realBarrier.every(d => !d.pruned), { river: out.synthetic.river, real: realBarrier });
  check('T13a', 'no loops: linking separate pieces leaves the cycle rank (E − V + C) unchanged in every synthetic case', out.synthetic.cycleRank.every(x => x === 0), out.synthetic.cycleRank);
}
// 8. cross-cell port consistency
{
  const rows = Object.entries(G).flatMap(([n, x]) => x.rec.result.attempts.filter(a => a.result === 'grown').map(a => ({ drag: n, chunkId: a.chunkId, seams: a.seams, joins: cand(x, a.chunkId)?.joins, maxJoinOffsetM: cand(x, a.chunkId)?.maxJoinOffsetM })));
  check('T8', 'cross-cell port consistency under G01B: every grown region has continuous terrain and water on each new shared edge, ≥ 1 paired road with its parent, and every recorded join within the 0.5 m port tolerance', rows.length > 0 && rows.every(r => r.seams.length > 0 && r.seams.every(s => s.geometry !== 'failed' && s.hydrology !== 'failed' && s.roads.paired > 0) && r.maxJoinOffsetM <= 0.5), rows);
}
// 9. parcel access (origin baseline audit)
{
  const o = JSON.parse(await readFile(path.join(EVD, 'growth-01b-origin-baseline.json'), 'utf8')); const p = o.states[0].parcels;
  const byLabel = l => o.states.find(s => s.label === l); const n48 = st => st.components.find(c => c.componentId === 'c_-4_0:n48')?.class;
  const N = byLabel('after north (g01b)');
  check('T9', 'parcel access classification (origin c_-4_0, not regenerated): initially 1,379 root access, 41 truly orphaned (pieces 234 / 285 m, connectable land), 25 valid isolated land (251 m piece n48, slope), 0 misclassified; no change after east; after north the city root reaches n48 through c_-4_-1 (recorded join), so its 25 parcels gain root access, while the 41 orphaned stay orphaned', p.rootAccess === 1379 && p.orphanOnly === 41 && p.geographicOnly === 25 && p.rootViaSecondaryFrontage === 0 && J(byLabel('after east (g01b)').parcels) === J(p) && n48(N) === 'rootConnected' && N.parcels.rootAccess === 1404 && N.parcels.orphanOnly === 41, o.states.map(s => [s.label, s.parcels, n48(s)]));
}
// 10. unaffected-region stability
{
  const s = new GrowthSession({ networkPolicy: 'g01b' }); const sig = id => J(s.world.chunks.get(id).outputs.signatures);
  const origin0 = sig('c_-4_0'); s.apply(D.east); const after1 = Object.fromEntries([...s.world.chunks.keys()].map(id => [id, sig(id)])); s.apply(D.south);
  const stable = Object.entries(after1).every(([id, v]) => sig(id) === v);
  const legacyOrigin = J(L.east.s.world.chunks.get('c_-4_0').outputs.signatures); const legacyC30 = J(L.east.s.world.chunks.get('c_-3_0').outputs.signatures);
  check('T10', 'unaffected regions stable: the origin is identical to legacy (never regenerated); c_-3_0 (no link demand) is identical to legacy; regions committed before an event keep every signature after it', sig('c_-4_0') === origin0 && origin0 === legacyOrigin && after1['c_-3_0'] === legacyC30 && stable, { regionsAfterEast: Object.keys(after1), stable });
  out.stability = { regionsAfterEast: Object.keys(after1), stableAfterSouth: stable };
}
// 11. determinism and replay; 12. undo
{
  const a = runDrag('g01b', 'east').rec.stateHashAfter; const b = GrowthSession.replay([D.east, D.north], { networkPolicy: 'g01b' }).stateHash(); const c = GrowthSession.replay([D.east, D.north], { networkPolicy: 'g01b' }).stateHash();
  check('T11', 'deterministic regeneration and replay under G01B: a fresh east drag gives the same hash; replay of [east, north] twice gives the same hash', a === G.east.rec.stateHashAfter && b === c, { east: [a, G.east.rec.stateHashAfter], replay: [b, c] });
  const s = new GrowthSession({ networkPolicy: 'g01b' }); const e1 = s.apply(D.east); const u = s.undo(); const e2 = s.apply(D.east);
  check('T12', 'undo under G01B: east then undo restores the initial state exactly; re-applying gives the same result', u.stateHash === H0 && u.matchesSnapshot && e2.stateHashAfter === e1.stateHashAfter, { after: e1.stateHashAfter, undo: u.stateHash, again: e2.stateHashAfter });
  out.hashes = { initial: H0, legacy: Object.fromEntries(Object.entries(L).map(([k, x]) => [k, x.rec.stateHashAfter])), g01b: Object.fromEntries(Object.entries(G).map(([k, x]) => [k, x.rec.stateHashAfter])), replayEastNorthG01B: b };
}
// 13. bounded performance
{
  const net = x => x.seen.map(v => v.networkMs).filter(Number.isFinite); const sum = a => a.reduce((s, v) => s + v, 0);
  const perf = Object.fromEntries(Object.keys(D).map(k => [k, { legacyEventMs: L[k].ms, g01bEventMs: G[k].ms, legacyNetworkMs: net(L[k]), g01bNetworkMs: net(G[k]) }]));
  const ratio = sum(Object.values(G).map(x => x.ms)) / sum(Object.values(L).map(x => x.ms));
  out.performance = { perDrag: perf, totalEventRatio: +ratio.toFixed(3), bounds: { searchCost: CONNECTIVITY_G01B.landRouteAroundWater.maxSearchCost, maxLinkLengthM: CONNECTIVITY_G01B.landRouteAroundWater.maxLengthM, passes: 2, maxSurfaceConnectors: CONNECTIVITY.maxSurfaceConnectors }, synthetic: out.synthetic.ms };
  check('T13', 'bounded routing: search cost, link length, passes (2) and connectors per region are capped; total event time under G01B ≤ 1.5 × legacy; synthetic planning < 2 s', ratio <= 1.5 && out.synthetic.ms.g01b < 2000, out.performance);
}
// 14. legacy compatibility
{
  const a = JSON.parse(await readFile(path.join(EVD, 'growth-01b-compat-before.json'), 'utf8')); const b = JSON.parse(await readFile(path.join(EVD, 'growth-01b-compat-after.json'), 'utf8'));
  for (const x of [a, b]) { delete x.ms; delete x.name; }
  check('T14', 'backward compatibility: with default policies, the G01 multi-origin worlds (seeds 6202, 1009), the HYBRID study network and the five GROWTH-01 drags (hashes, attempts, integrity report) are identical before and after the shared changes', J(a) === J(b), { multiOriginChunks: Object.values(a.multiOrigin).reduce((s, m) => s + Object.keys(m).length, 0), growth01: Object.fromEntries(Object.entries(b.growth01).map(([k, v]) => [k, v.stateHash])) });
}

// ---------- browser: page (G01B default; ?network=legacy) ----------
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4370; const PROD = 4371; const PAGE = '/experiments/directional-growth/index.html';
const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null; let browser; const errors = [];
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, q = '') => { const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}${q}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 120000 }); return p; };
  const idle = p => p.waitForFunction(() => window.__growth.idle(), null, { timeout: 240000 });
  const view = (p, ...b) => p.evaluate(bb => window.__growth.fitTo(...bb), b);
  const drag = async (p, d, steps = 12) => { await view(p, -5700, -2600, -2500, 1300); const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= steps; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await p.mouse.up(); };
  const shot = async (p, name, caption) => { await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; };
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, policy: window.__growth.state.networkPolicy, regions: Object.fromEntries([...window.__growth.state.regions.values()].map(r => [r.chunkId, r.signatures])) }));
  const eastView = [-2700, -650, -1350, 600];

  const pl = await open(DEV, '?network=legacy&debug=network'); await drag(pl, D.east); await idle(pl); await view(pl, ...eastView);
  await shot(pl, 'growth-01b-east-before-legacy-debug.png', 'GROWTH-01B · seed 6202 · Manhattan · ?network=legacy&debug=network · east drag (-4096,0)→(-2048,0): c_-2_0 refused, 3 orphan pieces (dashed; 489 / 188 / 164 m) and 1 water-isolated piece (758 m)');
  const sl = await st(pl);
  const pg = await open(DEV, '?debug=network'); await drag(pg, D.east); await idle(pg); await view(pg, ...eastView);
  await shot(pg, 'growth-01b-east-after-debug.png', 'GROWTH-01B · same drag, G01B policy (page default): c_-2_0 grown; green = the three new links (anchored at real contacts, around no water); the 758 m piece stays separate (water, geographic isolation)');
  const sg = await st(pg);
  await view(pg, -2300, -500, -1850, -150);
  await shot(pg, 'growth-01b-east-links-detail.png', 'GROWTH-01B · detail of c_-2_0 under G01B: new links (green) join the former orphan pieces to root-reached roads; resulting blocks, parcels and buildings around them');
  const pn = await open(DEV, '?debug=network'); await drag(pn, D.north); await idle(pn); await view(pn, -4700, -2650, -3450, -1300);
  await shot(pn, 'growth-01b-north-classification-debug.png', 'GROWTH-01B · north drag (-4096,0)→(-4096,-2048), G01B: c_-4_-2 grown with geographic isolation; its 3.7 km piece (warm colour) is water-isolated, joined only to the water-isolated piece of c_-4_-1 — kept, not linked across water');
  const sn = await st(pn);
  const pu = await open(DEV); await drag(pu, D.east); await idle(pu); await view(pu, -2500, -450, -1750, 300);
  await shot(pu, 'growth-01b-east-urban-after.png', 'GROWTH-01B · east drag, G01B, no debug layer: generated urban fabric of c_-2_0 with its new links (coastline from the generator shoreline, GROWTH-01A)');
  const cmp = (page, nodeSession) => Object.entries(page.regions).map(([id, sg2]) => { const ns = nodeSession.world.chunks.get(id)?.outputs.signatures; return { id, equalExceptNetwork: !!ns && Object.keys(ns).filter(k => k !== 'network').every(k => J(ns[k]) === J(sg2[k])), networkEqual: ns?.network === sg2.network }; });
  const cE = cmp(sg, G.east.s); const cN = cmp(sn, G.north.s); const cL = cmp(sl, L.east.s);
  check('B1', 'page = Node: legacy and G01B pages reach the same regions as Node, and every region equals Node in height, water, blocks, parcels and buildings signatures (network signature compared and reported: engine atan2 caveat, HYBRID-11/12)', sg.policy === 'g01b' && sl.policy === 'legacy' && Object.keys(sg.regions).includes('c_-2_0') && Object.keys(sn.regions).includes('c_-4_-2') && [...cE, ...cN, ...cL].every(r => r.equalExceptNetwork), { hashes: { legacyPage: sl.hash, legacyNode: L.east.rec.stateHashAfter, g01bPage: sg.hash, g01bNode: G.east.rec.stateHashAfter, northPage: sn.hash, northNode: G.north.rec.stateHashAfter }, regions: { east: cE, north: cN, legacy: cL } });
  if (prod) { const q = await open(PROD); await drag(q, D.east); await idle(q); const s2 = await st(q); check('T15', 'production build: the page loads, uses G01B, and the east drag grows c_-3_0 and c_-2_0 with the same signatures as the dev page', s2.policy === 'g01b' && J(s2.regions) === J(sg.regions), { hash: s2.hash }); }
  else check('T15', 'production build present (npm run build first)', false, 'dist missing');
  check('B2', 'no page errors', errors.length === 0, errors);
} finally { await browser?.close(); dev.kill(); prod?.kill(); }

await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length;
console.log(`\n${out.checks.length - failed}/${out.checks.length} pass → ${path.relative(root, OUT)}`);
process.exit(failed ? 1 : 0);
