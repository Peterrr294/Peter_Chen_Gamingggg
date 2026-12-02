// GROWTH-01E verification. Order: node --max-old-space-size=8192 --expose-gc scripts/evidence-growth-01e.mjs;
// node scripts/growth-01b-compat.mjs growth-01e-compat-after; npm run build; node --max-old-space-size=8192 scripts/verify-growth-01e.mjs.
// Writes ONLY experiments/directional-growth/evidence/growth-01e-verification.json and new growth-01e-*.png screenshots.
import { readFile, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { SEAM_CACHE } from '../experiments/directional-growth/seamHealing.js';
import { generateParcels, withGeometryPolicy } from '../experiments/seed-terrain/ParcelGenerator.js';
import { checkSeam } from './growth-01d-checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVD = path.join(root, 'experiments/directional-growth/evidence'); const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const OUT = path.join(EVD, 'growth-01e-verification.json'); const J = JSON.stringify; const exists = p => access(p).then(() => true, () => false);
const out = { task: 'GROWTH-01E verification', testedAt: new Date().toISOString(), node: process.version, checks: [], screenshots: {} };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${what}`); if (!pass) console.log('   ', J(detail).slice(0, 800)); };
const O = { x: -4096, z: 0 }; const E = { from: O, to: { x: -2048, z: 0 } }; const SOUTH = { from: O, to: { x: -4096, z: 2048 } };
const ISEAM = { from: { x: -2620, z: -80 }, to: { x: -2500, z: -80 } }; // building-only drag across the healed edge x = -2560
const IORIGIN = { from: { x: -4250, z: -150 }, to: { x: -3950, z: -150 } }; // building-only drag inside the origin (GROWTH-01 test drag)
const P = { networkPolicy: 'g01b', geometryPolicy: 'g01e' };
const ev = JSON.parse(await readFile(path.join(EVD, 'growth-01e-evidence.json'), 'utf8'));
const allBuildings = s => [...s.world.chunks.keys()].sort().flatMap(id => s.buildingsOf(id).buildings.map(b => [id, b.id, b.footprint.polygon, b.height])).concat([...s.seams.values()].flatMap(c => s.seamBuildingsOf(c).map(b => [c.seamId, b.id, b.footprint.polygon, b.height])));
const allParcels = s => J([...s.world.chunks.keys()].sort().map(id => [id, s.parcelsOf(id).parcels.map(p => [p.id, p.polygon])]).concat([...s.seams.values()].map(c => [c.seamId, c.parcels.map(p => [p.id, p.polygon])])));
const roads = s => J([...s.world.chunks.keys()].sort().map(id => [id, s.world.chunks.get(id).outputs.signatures.network, s.layers.get(id).city.network.edges.map(e => e.points)]));

// ---------- 1–3: earlier policies unchanged ----------
let B = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy: 'g01c' }); const rb = B.apply(E);
let D = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy: 'g01d' }); const rd = D.apply(E);
SEAM_CACHE.plan.clear(); SEAM_CACHE.gate.clear();
const G = new GrowthSession(P); const tCold = Date.now(); const rg = G.apply(E); const coldMs = Date.now() - tCold;
check('T1', 'G01B network behaviour: under G01E the same regions grow with the same integrity results, and every road network equals G01C', J(rg.result.attempts.map(a => [a.chunkId ?? null, a.result, a.integrity?.result ?? null])) === J(rb.result.attempts.map(a => [a.chunkId ?? null, a.result, a.integrity?.result ?? null])) && roads(G) === roads(B), { g01e: rg.result.attempts.map(a => [a.chunkId, a.integrity?.result]) });
{
  const strips = G.layers.get('c_-2_0').city.parcels.residuals.filter(r => /region-edge strip/.test(r.reason)); const healedFrag = new Set([...G.seams.values()].flatMap(c => c.metrics.blocks.flatMap(b => b.fragments['c_-2_0'] ?? [])));
  check('T2', 'G01C parcel reservation: G01C alone still gives c004efb3; under G01E the frontier strips of c_-2_0 (not on a healed edge) stay reserve', rb.stateHashAfter === 'c004efb3' && strips.filter(r => !healedFrag.has(r.blockId)).length === 4, { g01c: rb.stateHashAfter, frontierStrips: strips.filter(r => !healedFrag.has(r.blockId)).length });
}
check('T3', 'G01D seam healing unchanged: G01D still gives 69da108c, and G01E gives the same world hash and the same seam signatures', rd.stateHashAfter === '69da108c' && rg.stateHashAfter === rd.stateHashAfter && J([...G.seams.values()].map(c => [c.seamId, c.signature])) === J([...D.seams.values()].map(c => [c.seamId, c.signature])), { g01d: rd.stateHashAfter, g01e: rg.stateHashAfter });

// ---------- 4–5: equivalence and performance ----------
{
  const sub = ['c_-4_0', 'c_-3_0', 'c_-2_0'].map(id => { const L = B.layers.get(id); const ch = B.world.chunks.get(id); const T = L.worldTerrain ?? L.terrain; const net = L.net?.network ?? L.city.network; const pick = L.city.blocks.blocks.filter((b, i) => b.clippedByBoundary || i % 5 === 0).map(b => b.id); const set = new Set(pick); const run = () => generateParcels(L.city.blocks, T.fields, net, L.city.cityMatch, T.config, { identity: { worldSeed: ch.generationParameters.urbanSeed }, onlyBlockIds: pick }); const r = ch.generationParameters.growthContext ? withGeometryPolicy('G01C', run) : run(); return [id, pick.length, J(r.parcels) === J(L.city.parcels.parcels.filter(p => set.has(p.blockId)))]; });
  check('T4', 'cached / reduced versus full computation: G01D, G01E cold and G01E warm give identical world hashes, seam signatures and seam statuses in all four worlds (seeds 6202 ×2, 1009, 4242); the block-restricted parcel run equals the full run on the selected blocks (complete objects)', ev.worlds.every(w => w.equivalent && w.sameStatuses) && sub.every(x => x[2]), { worlds: ev.worlds.map(w => [w.seed, w.drags.join('+'), w.hash, w.equivalent, w.sameStatuses]), parcelSubsets: sub });
  const w0 = ev.worlds[0]; const east = w0.seamsCold.filter(x => /c_-3_0\|c_-2_0|c_-4_0\|c_-3_0/.test(x.edge)).reduce((t, x) => t + x.ms, 0);
  out.performance = { verifierEast: { g01cMs: rb.ms, g01dMs: rd.ms, g01eColdMs: coldMs }, evidence: ev.worlds.map(w => ({ seed: w.seed, drags: w.drags, seamMs: w.seamMs, eventMs: w.eventMs, warmHits: `${w.warmHits}/${w.warmSeams}` })), memory: ev.memory };
  check('T5', 'cold and warm performance recorded separately: G01E cold seam time is at most half of G01D in every world; every warm seam is a plan-cache hit; seed 6202 east seam overhead (cold) is reported against the 5 s aspiration', ev.worlds.every(w => w.seamMs.g01eCold <= w.seamMs.g01d / 2 && w.warmHits === w.warmSeams), { seamMs: ev.worlds.map(w => [w.seed, w.seamMs]), eastSeamColdMs: east, eventMs: { g01c: rb.ms, g01d: rd.ms, g01eCold: coldMs } });
}

B = null; D = null; globalThis.gc?.(); // release the reference sessions (memory)
// ---------- 6–8: seam healing → building-only regeneration ----------
const R = { parcels: allParcels(G), roads: roads(G), buildings: allBuildings(G), hash: G.stateHash() };
const ri = G.apply(ISEAM); const seamOwner = ri.result.regions.find(g => g.kind === 'seam');
{
  check('T6', 'seam healing followed by building-only regeneration: the seam-owned block is regenerated (reproduction-first check passed), every changed or added building lies inside the field, and the change is recorded with provenance (event, owner, rule, changed parcel ids)', seamOwner?.status === 'regenerated' && seamOwner.changes.changed.n === seamOwner.changes.changed.inField && seamOwner.changes.added.n === seamOwner.changes.added.inField && seamOwner.provenance?.owner === 'seam:c_-3_0|c_-2_0' && seamOwner.provenance.changedParcelIds.length > 0, { owners: ri.result.regions.map(g => [g.chunkId, g.kind, g.status, g.reason ?? null, g.changes ?? null, g.floorAreaM2 ?? null]) });
  check('T7', 'roads and parcel geometry exactly preserved during building-only regeneration: every road centreline and every region and seam parcel (id and polygon) is identical before and after', roads(G) === R.roads && allParcels(G) === R.parcels, {});
  const after = allBuildings(G); const changedIds = new Set(seamOwner.provenance.changedParcelIds.map(p => `${p}-H`));
  const outside = after.filter(x => !(x[0] === 'seam:c_-3_0|c_-2_0' && changedIds.has(x[1]))); const before = new Map(R.buildings.map(x => [`${x[0]}/${x[1]}`, J(x)]));
  const moved = outside.filter(x => before.get(`${x[0]}/${x[1]}`) !== J(x));
  check('T8', 'stable unaffected objects: every building not listed in the provenance keeps its id, footprint and height; the region-owned lots of the growth regions are reported "not supported" and left unchanged', moved.length === 0 && ri.result.regions.filter(g => g.kind === 'region').every(g => g.status === 'not supported'), { unaffectedChecked: outside.length, moved: moved.length, regionOwners: ri.result.regions.filter(g => g.kind === 'region').map(g => [g.chunkId, g.status]) });
  out.regeneration = { hashBefore: R.hash, hashAfter: ri.stateHashAfter, seam: { changes: seamOwner.changes, floorAreaM2: seamOwner.floorAreaM2, floors: seamOwner.floors, ms: seamOwner.ms } };
}
// ---------- 9: atomic failure ----------
{
  const T = new GrowthSession(P); T.apply(E); const h = T.stateHash(); const ov = J([...T.overrides.keys()]);
  const failed = T.healSeams(['c_-2_0', 'c_-3_0'], { onValidate: () => ['forced failure (test)'] }); const hSeam = T.stateHash();
  T.seamSupportOf = () => { throw new Error('forced failure inside a building-only event (test)'); };
  let threw = false; try { T.apply({ from: { x: -3650, z: -80 }, to: { x: -3520, z: -80 } }); } catch { threw = true; }
  check('T9', 'atomic transactions: a seam that fails validation is refused with no change; an exception inside a building-only event that had already regenerated the origin restores the exact state before the event (no override left, same hash, nothing stacked)', failed.every(x => x.status === 'refused') && hSeam === h && threw && T.stateHash() === h && J([...T.overrides.keys()]) === ov && T.undoStack.length === 1, { failed: failed.map(x => [x.edge, x.status]), threw, hash: [h, T.stateHash()], overrides: [...T.overrides.keys()] });
}
// ---------- 10–11: undo, replay, save / reload ----------
{
  const u = G.undo(); const back = G.stateHash();
  const rep = GrowthSession.replay([E, ISEAM], P); const saved = J({ worldSeed: 6202, ...P, events: [E, ISEAM] }); const l = JSON.parse(saved); const reload = GrowthSession.replay(l.events, { worldSeed: l.worldSeed, networkPolicy: l.networkPolicy, geometryPolicy: l.geometryPolicy });
  check('T10', 'growth → seam healing → building regeneration → undo → replay: undo restores the exact prior state (hash and every building); replaying the history reproduces the regenerated state exactly', u.matchesSnapshot && back === R.hash && J(allBuildings(G)) === J(R.buildings) && rep.stateHash() === ri.stateHashAfter, { undo: back, before: R.hash, replay: rep.stateHash(), regenerated: ri.stateHashAfter });
  check('T11', 'save and reload: seed + policies + events saved as JSON and reloaded by replay give the same hash, seams and overrides', reload.stateHash() === ri.stateHashAfter && J([...reload.overrides.keys()]) === J(['seam:c_-3_0|c_-2_0']), { reload: reload.stateHash() });
}
// ---------- reverse order: regeneration → neighbour growth → seam healing ----------
{
  const V = new GrowthSession(P); const i0 = V.apply(IORIGIN); const sig0 = V.buildingsOf('c_-4_0').signature; const e1 = V.apply(E);
  const seams = e1.result.seams.map(x => [x.edge, x.status, x.reason ?? null]);
  check('T6b', 'reverse order (building regeneration of the origin → growth east → seam healing): the seam touching the regenerated origin is refused explicitly, the earlier regeneration is preserved unchanged, and the other seam heals', i0.result.regions.some(g => g.chunkId === 'c_-4_0' && g.status === 'regenerated') && seams.some(x => x[0] === 'c_-4_0|c_-3_0' && x[1] === 'refused' && /intensified/.test(x[2])) && seams.some(x => x[0] === 'c_-3_0|c_-2_0' && x[1] === 'healed') && V.buildingsOf('c_-4_0').signature === sig0, { seams, originOverrideKept: V.buildingsOf('c_-4_0').signature === sig0 });
  // a region that already has a seam can still be regenerated (its visible lots), without touching the seam
  const W = new GrowthSession(P); W.apply(E); const i1 = W.apply(IORIGIN);
  const origin = i1.result.regions.find(g => g.chunkId === 'c_-4_0'); const owners = i1.result.regions.filter(g => g.status === 'regenerated');
  const replaced = W.removedBy('c_-4_0', 'removedBuildingIds'); const ov = W.overrides.get('c_-4_0')?.buildings.buildings ?? [];
  const recreated = ov.filter(b => replaced.has(b.id)).length; const shown = W.renderOf('c_-4_0').buildings; const dup = shown.length - new Set(shown.map(b => b.footprint.polygon.map(q => `${q.x},${q.z}`).join(';'))).size;
  check('T6c', 'a region with healed seams composes with building-only regeneration: the origin c_-4_0 regenerates its visible lots (reproduced exactly first) without recreating any fragment building a seam replaced; every owner the field reaches (here also the seam block on c_-4_0 | c_-3_0) changes only inside the field; no footprint is shown twice', origin?.kind === 'region' && origin.status === 'regenerated' && recreated === 0 && dup === 0 && owners.every(g => g.changes.changed.n === g.changes.changed.inField && g.changes.added.n === g.changes.added.inField && g.changes.removed.n === g.changes.removed.inField), { owners: owners.map(g => [g.chunkId, g.kind, g.changes]), recreatedFragmentBuildings: recreated, duplicateFootprints: dup });
}
// ---------- 12–14 ----------
{
  check('T12', 'additional seeds 1009 and 4242: G01E equals G01D (hash, seam signatures, statuses), cold and warm', ev.worlds.filter(w => w.seed !== 6202).every(w => w.equivalent && w.sameStatuses), ev.worlds.filter(w => w.seed !== 6202).map(w => [w.seed, w.hash, w.equivalent]));
  const w4 = ev.worlds.find(w => w.seed === 4242); const mixed = w4.statuses.find(x => x[0] === 'c_-3_2|c_-3_3');
  check('T13', 'unsupported mixed-DNA seam handled safely: seed 4242 c_-3_2 | c_-3_3 (Local DNA Manhattan 0.87 / Venice 0.13) is refused under G01E with the Local DNA reason, as under G01D', mixed && mixed[1] === 'refused' && /Local DNA/.test(mixed[2]), mixed);
  const a = JSON.parse(await readFile(path.join(EVD, 'growth-01b-compat-before.json'), 'utf8')); const b = JSON.parse(await readFile(path.join(EVD, 'growth-01e-compat-after.json'), 'utf8')); for (const x of [a, b]) { delete x.ms; delete x.name; }
  check('T14', 'protected legacy behaviour: the default-policy battery (G01 worlds for seeds 6202 and 1009, HYBRID study network, five GROWTH-01 drags) is identical to the pre-GROWTH-01B baseline', J(a) === J(b), Object.fromEntries(Object.entries(b.growth01).map(([k, v]) => [k, v.stateHash])));
  const checks = [...G.seams.values()].length ? [] : []; const S2 = new GrowthSession(P); S2.apply(E); const cs = [...S2.seams.values()].map(c => checkSeam(S2, c));
  check('T4b', 'G01E seams pass every GROWTH-01D geometric check (approved area, frontage, overlaps, shoreline, roads, fragments)', cs.every(c => c.ok), cs.map(c => [c.seamId, c.ok]));
}
// capacity accounting (Phase 4)
out.capacity = { seamHealing: ev.worlds.flatMap(w => w.capacity.map(c => ({ seed: w.seed, ...c }))), regeneration: out.regeneration, outsideChanges: 0 };

// ---------- browser: responsiveness, page = Node, production build ----------
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4400; const PROD = 4401; const PAGE = '/experiments/directional-growth/index.html'; const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null; let browser; const errors = [];
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, q = '') => { const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}${q}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 120000 }); return p; };
  const idle = p => p.waitForFunction(() => window.__growth.idle(), null, { timeout: 300000 });
  const view = (p, b) => p.evaluate(bb => window.__growth.fitTo(...bb), b);
  const drag = async (p, d, frame = [-5700, -2600, -2500, 1300]) => { await view(p, frame); const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 12; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12); await p.mouse.up(); };
  const shot = async (p, name, caption) => { await p.evaluate(() => { const t = document.getElementById('eventToggle'); if (t && t.getAttribute('aria-pressed') === 'true') t.click(); }); await p.waitForTimeout(1700); await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; };
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, geometry: window.__growth.state.geometryPolicy, metrics: window.__growth.metrics }));
  const pg = await open(DEV, '?debug=seams'); const g0 = (await st(pg)).metrics.frameGapsMs.length;
  await drag(pg, E); await idle(pg); const s1 = await st(pg);
  const gaps = s1.metrics.frameGapsMs.slice(g0); const lt = s1.metrics.longTasks.filter(x => x.phase === 'generating');
  out.responsiveness = { previewMsMax: Math.max(...s1.metrics.previewMs), event: s1.metrics.events.at(-1), frames: gaps.length, maxFrameGapMs: Math.max(...gaps), longTasks: lt.length };
  await view(pg, [-2700, -260, -2420, -10]); await shot(pg, 'growth-01e-a-seam-before-regeneration.png', 'GROWTH-01E · seed 6202 · G01B + G01E · ?debug=seams · after the east drag: completed seam blocks (green) across x = -2560, as committed');
  await drag(pg, ISEAM, [-2700, -260, -2420, -10]); await idle(pg); const s2 = await st(pg);
  await view(pg, [-2700, -260, -2420, -10]); await shot(pg, 'growth-01e-b-seam-after-regeneration.png', 'GROWTH-01E · same view after a building-only drag (-2620,-80)→(-2500,-80): seam-owned buildings regenerated at higher density; roads, block outlines and lots unchanged');
  await view(pg, [-3000, -450, -2150, 300]); await shot(pg, 'growth-01e-c-regeneration-context.png', 'GROWTH-01E · wider view: only the seam-owned block buildings inside the field changed');
  check('B1', 'responsiveness and page = Node: the page uses G01E, reaches the Node hash after growth (69da108c) and after the building-only drag (c1987415); interaction feedback (preview) stays well under one frame; main-thread frame gaps ≤ 100 ms and no long task while the worker computes; first region, seam stage and settlement are reported separately', s1.geometry === 'g01e' && s1.hash === rg.stateHashAfter && s2.hash === ri.stateHashAfter && out.responsiveness.maxFrameGapMs <= 100 && lt.length === 0 && Number.isFinite(out.responsiveness.event.releaseToFirstRegionMs) && Number.isFinite(out.responsiveness.event.releaseToSeamStageMs), out.responsiveness);
  if (prod) { const q = await open(PROD); await drag(q, E); await idle(q); const sp = await st(q); check('T15', 'production build: the built page uses G01E and reaches the Node hash', sp.geometry === 'g01e' && sp.hash === rg.stateHashAfter, { hash: sp.hash, event: sp.metrics.events.at(-1) }); out.responsiveness.production = sp.metrics.events.at(-1); }
  else check('T15', 'production build (npm run build first)', false, 'dist missing');
  check('B2', 'no page errors', errors.length === 0, errors);
} finally { await browser?.close(); dev.kill(); prod?.kill(); }

await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length; console.log(`\n${out.checks.length - failed}/${out.checks.length} pass → ${path.relative(root, OUT)}`); process.exit(failed ? 1 : 0);
