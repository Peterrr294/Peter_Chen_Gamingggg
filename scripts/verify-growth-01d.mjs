// GROWTH-01D verification. Order: node --max-old-space-size=8192 scripts/evidence-growth-01d.mjs;
// node scripts/growth-01b-compat.mjs growth-01d-compat-after; npm run build; node --max-old-space-size=8192 scripts/verify-growth-01d.mjs.
// Writes ONLY experiments/directional-growth/evidence/growth-01d-verification.json and new growth-01d-*.png screenshots.
import { readFile, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { planSeam } from '../experiments/directional-growth/seamHealing.js';
import { checkSeam } from './growth-01d-checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVD = path.join(root, 'experiments/directional-growth/evidence'); const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const OUT = path.join(EVD, 'growth-01d-verification.json'); const J = JSON.stringify; const exists = p => access(p).then(() => true, () => false);
const out = { task: 'GROWTH-01D verification', testedAt: new Date().toISOString(), node: process.version, checks: [], screenshots: {} };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${what}`); if (!pass) console.log('   ', J(detail).slice(0, 700)); };
const O = { x: -4096, z: 0 }; const D = { east: { from: O, to: { x: -2048, z: 0 } }, south: { from: O, to: { x: -4096, z: 2048 } }, west: { from: O, to: { x: -5800, z: 0 } } };
const P = { networkPolicy: 'g01b', geometryPolicy: 'g01d' };
const ev = JSON.parse(await readFile(path.join(EVD, 'growth-01d-evidence.json'), 'utf8'));

// ---------- seed 6202 east: G01D against G01C ----------
const C = new GrowthSession({ ...P, geometryPolicy: 'g01c' }); const rc = C.apply(D.east);
const G = new GrowthSession(P); const t0 = Date.now(); const rg = G.apply(D.east); const gMs = Date.now() - t0;
const seamList = rg.result.seams; const healed = seamList.filter(x => x.status === 'healed'); const S = [...G.seams.values()];
out.east = { g01cHash: rc.stateHashAfter, g01dHash: rg.stateHashAfter, eventMs: { g01d: gMs, g01c: rc.ms }, seams: seamList.map(x => ({ edge: x.edge, status: x.status, ms: x.ms, metrics: x.metrics ? { ...x.metrics, blocks: x.metrics.blocks.map(b => [b.blockId, b.areaM2, b.fragmentAreaM2, b.areaDiffPct]) } : null, refused: (x.blocks ?? []).filter(b => b.status === 'refused'), boundaries: x.boundaries })) };
const s1 = healed.find(x => x.edge === 'c_-3_0|c_-2_0');
check('T1', 'identification: the shared edge c_-3_0 | c_-2_0 holds genuine cross-region blocks — each made of one fragment per region whose areas add up to the block rebuilt from both regions\' geometry (≤ 3 %, measured ≤ 0.25 %)', s1 && s1.metrics.blocks.length >= 1 && s1.metrics.blocks.every(b => Object.values(b.fragments).every(v => v.length >= 1) && b.areaDiffPct <= 3), s1?.metrics.blocks);
{
  const refused = seamList.flatMap(x => (x.blocks ?? []).filter(b => b.status === 'refused')); const bnd = seamList.flatMap(x => x.boundaries ?? []);
  const evRef = ev.worlds.flatMap(w => w.events.flatMap(e => e.seams.flatMap(x => [...x.refusedBlocks.map(b => b.reason), ...x.boundaries.map(b => b.reason)])));
  const reasons = [...new Set([...refused.map(b => b.reason), ...bnd.map(b => b.reason), ...evRef])];
  check('T2', 'invalid merging rejected: blocks that also reach another region edge (corner blocks) are refused; fragments whose window block stays on one side (road, water or unbuildable land on the edge) are kept as they are; the reasons are recorded', refused.length > 0 && refused.every(b => /corner block/.test(b.reason)) && bnd.length > 0, { refusedHere: refused.length, boundaryFragmentsHere: bnd.length, reasonsAllSeeds: reasons });
}
const checks = S.map(sm => checkSeam(G, sm)); out.seamChecks = checks;
check('T3', 'roads and waterways: no road centreline point lies inside a completed block; no new parcel on water; no new building below the shoreline', checks.every(c => !c.roadPointsInsideCompletedBlocks && !c.parcelsOnWater && !c.buildingsBelowShoreline), checks);
check('T4', 'valid parcel geometry: every new parcel lies inside its completed block, has a valid polygon (generator + validation) and none is invalid', checks.every(c => !c.parcelsOutsideApproved) && healed.every(x => x.metrics.invalidParcels === 0), checks);
check('T5', 'valid street frontage: every new parcel has a frontage line on a committed road of one of the two regions, and its frontage axis follows that road (≤ 1°)', checks.every(c => !c.parcelsWithoutFrontage && !c.frontageRefsMissing && c.frontageAxisVsRoadMaxDeg <= 1), checks.map(c => [c.seamId, c.parcelsWithoutFrontage, c.frontageRefsMissing, c.frontageAxisVsRoadMaxDeg]));
check('T6', 'no building overlap: new buildings overlap neither each other nor any kept building of the two regions', checks.every(c => c.buildingOverlaps === 0), checks.map(c => [c.seamId, c.buildingOverlaps]));
check('T7', 'no building on water or illegal ground: every new building inside its parcel and above the shoreline (plinth and slope are the building generator\'s own checks)', checks.every(c => !c.buildingsOutsideParcel && !c.buildingsBelowShoreline), checks);
{
  const ids = [...G.world.chunks.keys()].sort(); const net = ids.map(id => [id, G.world.chunks.get(id).outputs.signatures.network === C.world.chunks.get(id).outputs.signatures.network, J(G.layers.get(id).city.network.edges.map(e => e.points)) === J(C.layers.get(id).city.network.edges.map(e => e.points))]);
  check('T8', 'authoritative road centrelines unchanged: every region\'s network signature and every centreline point equal G01C', net.every(([, a, b]) => a && b), net);
  // T9 / T10: outside the completed blocks nothing changes, and unaffected objects keep their ids
  const rows = ids.map(id => {
    const removedP = G.removedBy(id, 'removedParcelIds'); const removedB = G.removedBy(id, 'removedBuildingIds');
    const cp = C.layers.get(id).city.parcels.parcels; const gp = G.parcelsOf(id).parcels; const cb = C.buildingsOf(id).buildings; const gb = G.buildingsOf(id).buildings;
    const keptP = cp.filter(p => !removedP.has(p.id)); const keptB = cb.filter(b => !removedB.has(b.id));
    return { id, removedParcels: removedP.size, removedBuildings: removedB.size, keptParcelsIdentical: J(keptP.map(p => [p.id, p.polygon])) === J(gp.map(p => [p.id, p.polygon])), keptBuildingsIdentical: J(keptB.map(b => [b.id, b.footprint.polygon, b.height])) === J(gb.map(b => [b.id, b.footprint.polygon, b.height])) };
  });
  check('T9', 'no change outside the approved area: new parcels and buildings lie inside the completed blocks; every removed object belongs to a replaced fragment; every other parcel and building of the region is identical (geometry and height)', checks.every(c => !c.parcelsOutsideApproved && !c.buildingsOutsideApproved && !c.removedOutsideFragments) && rows.every(r => r.keptParcelsIdentical && r.keptBuildingsIdentical), { rows, checks: checks.map(c => [c.seamId, c.parcelsOutsideApproved, c.buildingsOutsideApproved, c.removedOutsideFragments]) });
  const mapped = S.flatMap(sm => sm.mapping); const allRemoved = S.reduce((s, sm) => s + Object.values(sm.removedParcelIds).flat().length, 0);
  check('T10', 'stable identities: unaffected parcels and buildings keep their ids (T9); every replaced parcel has an explicit old → new mapping by geometry (region/parcel id → new ids), never by array order', rows.every(r => r.keptParcelsIdentical) && mapped.length === allRemoved && mapped.every(m => /^c_-?\d+_-?\d+\//.test(m.from) && Array.isArray(m.to)), { removed: allRemoved, mapped: mapped.length, sample: mapped.slice(0, 4) });
  out.regions = rows;
}
// T11 determinism, T12 undo and replay, T17 save and reload
{
  const G2 = new GrowthSession(P); const r2 = G2.apply(D.east);
  check('T11', 'deterministic seam completion: a second fresh session gives the same world hash and the same seam signatures', r2.stateHashAfter === rg.stateHashAfter && J([...G2.seams.values()].map(x => [x.seamId, x.signature])) === J(S.map(x => [x.seamId, x.signature])), { a: rg.stateHashAfter, b: r2.stateHashAfter, seams: S.map(x => [x.seamId, x.signature]) });
  const before = G2.stateHash(); const r3 = G2.apply(D.south); const mid = G2.stateHash(); const u = G2.undo(); const after = G2.stateHash();
  const u2 = G2.undo();
  check('T12', 'undo and replay: undoing a growth event restores the previous snapshot exactly, including the seam corrections made to neighbours (south then undo → east state; east undo → initial with no seam); replay gives the same hash', after === before && u.matchesSnapshot && u2.stateHash === '53a1fe4b' && G2.seams.size === 0 && GrowthSession.replay([D.east], P).stateHash() === rg.stateHashAfter, { east: before, afterSouth: mid, southSeams: (r3.result.seams ?? []).map(x => [x.edge, x.status]), undo: after, undoAll: u2.stateHash });
  const saved = J({ worldSeed: 6202, ...P, events: [D.east] }); const loaded = JSON.parse(saved); const R = GrowthSession.replay(loaded.events, { worldSeed: loaded.worldSeed, networkPolicy: loaded.networkPolicy, geometryPolicy: loaded.geometryPolicy });
  check('T17', 'save and reload: the session saved as seed + policies + events (JSON) and reloaded by replay gives the same world hash and seam signatures', R.stateHash() === rg.stateHashAfter && J([...R.seams.values()].map(x => [x.seamId, x.signature])) === J(S.map(x => [x.seamId, x.signature])), { saved: saved.length, hash: R.stateHash() });
}
// T13 transaction behaviour on failure
{
  const T = new GrowthSession({ ...P, geometryPolicy: 'g01c' }); T.apply(D.east); const h = T.stateHash(); const views = J(['c_-3_0', 'c_-2_0'].map(id => T.renderOf(id).parcels.length));
  const failed = T.healSeams(['c_-2_0', 'c_-3_0'], { onValidate: () => ['forced failure (test)'] }); const after = T.stateHash();
  const thrown = T.healSeams(['c_-2_0'], { onValidate: () => { throw new Error('forced exception (test)'); } });
  const viewsAfterFailures = J(['c_-3_0', 'c_-2_0'].map(id => T.renderOf(id).parcels.length)); const hashAfterFailures = T.stateHash(); // measured BEFORE the successful healing below
  const ok = T.healSeams(['c_-2_0', 'c_-3_0']);
  const c13 = { allFailedRefused: failed.every(x => x.status === 'refused'), allThrownRefused: thrown.every(x => x.status === 'refused'), hashUnchanged: after === h && hashAfterFailures === h, viewsUnchanged: viewsAfterFailures === views, healsLater: ok.some(x => x.status === 'healed'), sameAsG01D: T.stateHash() === rg.stateHashAfter };
  check('T13', 'transactional: a seam whose validation fails (or throws) is refused as a whole — no seam stored, world hash and region views unchanged; the same seams then heal normally to the G01D state', Object.values(c13).every(Boolean), { c13, failed: failed.map(x => [x.edge, x.status, x.reason]), thrown: thrown.map(x => [x.edge, x.reason]), healedLater: T.stateHash(), g01d: rg.stateHashAfter });
}
// T14 network integrity, T15 legacy G01C, T16 one region only
{
  const integ = rg.result.attempts.filter(a => a.result === 'grown').map(a => [a.chunkId, a.integrity?.result]); const integC = rc.result.attempts.filter(a => a.result === 'grown').map(a => [a.chunkId, a.integrity?.result]);
  check('T14', 'G01B network integrity: the same regions grow with the same integrity results as G01C (c_-3_0 connected, c_-2_0 accepted with geographic isolation)', J(integ) === J(integC), { g01d: integ, g01c: integC });
  const a = JSON.parse(await readFile(path.join(EVD, 'growth-01b-compat-before.json'), 'utf8')); const b = JSON.parse(await readFile(path.join(EVD, 'growth-01d-compat-after.json'), 'utf8')); for (const x of [a, b]) { delete x.ms; delete x.name; }
  check('T15', 'legacy behaviour when G01D is disabled: G01C gives its GROWTH-01C hash (east c004efb3) with no seam; the default-policy battery (G01 worlds, HYBRID study network, five GROWTH-01 drags) is identical to the pre-GROWTH-01B baseline', rc.stateHashAfter === 'c004efb3' && C.seams.size === 0 && J(a) === J(b), { g01c: rc.stateHashAfter });
  const one = new GrowthSession(P); const w = one.apply(D.west); const strips = (G.layers.get('c_-2_0').city.parcels.residuals ?? []).filter(r => /region-edge strip/.test(r.reason));
  const stripBlocksHealed = new Set(S.flatMap(sm => sm.metrics.blocks.flatMap(bk => bk.fragments['c_-2_0'] ?? []))); const frontierStrips = strips.filter(r => !stripBlocksHealed.has(r.blockId));
  check('T16', 'only one region: with no neighbour nothing is healed (initial and refused-west worlds have no seam); frontier strips of c_-2_0 toward empty cells stay reserve (G01C) after its seam with c_-3_0 healed', one.seams.size === 0 && !(w.result.seams ?? []).length && frontierStrips.length > 0, { seams: one.seams.size, frontierStripsKept: frontierStrips.length, stripsHealedAtSeam: strips.length - frontierStrips.length });
}
// Additional seeds (from the evidence run) and performance
{
  const worlds = ev.worlds.map(w => ({ seed: w.seed, drags: w.drags, hash: w.stateHash, healed: w.events.flatMap(e => e.seams).filter(x => x.status === 'healed').length, refused: w.events.flatMap(e => e.seams).filter(x => x.status !== 'healed').map(x => [x.edge, x.status, x.reason]), checksOk: w.checks.every(c => c.ok), dna: w.dna }));
  out.seeds = worlds;
  check('T11b', 'additional seeds 1009 and 4242 (and both seed-6202 runs): every committed seam passes all geometric checks (approved area, frontage, overlaps, shoreline, roads, fragments)', ev.worlds.every(w => w.checks.every(c => c.ok)) && ev.worlds.some(w => w.seed === 1009) && ev.worlds.some(w => w.seed === 4242), worlds);
  out.performance = { eastEventMs: { g01c: rc.ms, g01d: gMs }, seamMs: seamList.map(x => [x.edge, x.ms]) };
}

// ---------- browser ----------
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4390; const PROD = 4391; const PAGE = '/experiments/directional-growth/index.html'; const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null; let browser; const errors = [];
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, q = '') => { const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}${q}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 120000 }); return p; };
  const idle = p => p.waitForFunction(() => window.__growth.idle(), null, { timeout: 300000 });
  const view = (p, b) => p.evaluate(bb => window.__growth.fitTo(...bb), b);
  const drag = async (p, d) => { await view(p, [-5700, -2600, -2500, 1300]); const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 12; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12); await p.mouse.up(); };
  const shot = async (p, name, caption) => { await p.evaluate(() => { const t = document.getElementById('eventToggle'); if (t && t.getAttribute('aria-pressed') === 'true') t.click(); }); await p.waitForTimeout(1700); await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; };
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, geometry: window.__growth.state.geometryPolicy, regions: Object.fromEntries([...window.__growth.state.regions.values()].map(r => [r.chunkId, { n: r.parcels.length, b: r.buildings.length }])) }));
  const s1b = out.east.seams.find(x => x.edge === 'c_-3_0|c_-2_0'); const corner = out.east.seams.flatMap(x => x.refused).find(b => b.at);
  const V = { strip: [-2640, -150, -2480, -20], block: [-2700, -260, -2420, -10], align: [-2620, -140, -2500, -50], corner: corner ? [corner.at.x - 160, corner.at.z - 110, corner.at.x + 160, corner.at.z + 110] : [-2700, 380, -2420, 520], wide: [-3000, -450, -2150, 300] };
  const pages = {};
  for (const [tag, q] of [['before', '?geometry=g01c&debug=seams'], ['after', '?debug=seams']]) {
    const p = await open(DEV, q); await drag(p, D.east); await idle(p); pages[tag] = await st(p);
    await view(p, V.strip); await shot(p, `growth-01d-a-strip-${tag}.png`, `GROWTH-01D · ${tag} · seed 6202 · G01B · east drag · outline view at the shared edge c_-3_0 | c_-2_0 (x = -2560): ${tag === 'before' ? 'G01C reserve strip of c_-2_0 (no lots) beside the c_-3_0 fragment' : 'completed seam blocks (green): one block across the edge, subdivided once'}`);
    await view(p, V.block); await shot(p, `growth-01d-b-block-${tag}.png`, `GROWTH-01D · ${tag} · completed cross-region blocks with their parcels and buildings`);
    await view(p, V.corner); await shot(p, `growth-01d-d-boundary-${tag}.png`, `GROWTH-01D · ${tag} · a block that the rule must not stitch (corner block reaching another region edge, at ${corner ? `${corner.at.x}, ${corner.at.z}` : 'n/a'}): unchanged`);
  }
  {
    const p = await open(DEV); await drag(p, D.east); await idle(p); pages.plain = await st(p);
    await view(p, V.align); await shot(p, `growth-01d-c-frontage-after.png`, 'GROWTH-01D · after · no overlay: lots of a completed block front the street on both sides of the former edge; buildings follow the frontage');
    await view(p, V.wide); await shot(p, `growth-01d-e-undo-before.png`, 'GROWTH-01D · before undo · seams healed after the east drag');
    await p.click('#undo'); await p.waitForFunction(() => window.__growth.idle() && !window.__growth.state.regions.has('c_-3_0'), null, { timeout: 60000 }); pages.undone = await st(p);
    await view(p, V.wide); await shot(p, `growth-01d-e-undo-after.png`, 'GROWTH-01D · after undo · c_-3_0 and c_-2_0 removed and the seam correction of c_-4_0 reverted: world hash equals the initial state');
  }
  const nodeCounts = Object.fromEntries([...G.world.chunks.keys()].map(id => [id, { n: G.renderOf(id).parcels.length, b: G.renderOf(id).buildings.length }]));
  check('B1', 'page = Node: the G01D page reaches the Node world hash and every region shows the same parcels and buildings (own + seam objects); ?geometry=g01c reaches the G01C hash; after undo the page hash is the initial state', pages.after.hash === rg.stateHashAfter && pages.plain.hash === rg.stateHashAfter && J(Object.entries(pages.after.regions).sort()) === J(Object.entries(nodeCounts).sort()) && pages.before.hash === rc.stateHashAfter && pages.undone.hash === '53a1fe4b', { pages: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, v.hash])), node: { g01d: rg.stateHashAfter, g01c: rc.stateHashAfter }, regions: [pages.after.regions, nodeCounts] });
  if (prod) { const q = await open(PROD); await drag(q, D.east); await idle(q); const s2 = await st(q); check('T18', 'production build: the built page uses G01D and reaches the Node world hash', s2.geometry === 'g01d' && s2.hash === rg.stateHashAfter, { hash: s2.hash }); } else check('T18', 'production build (npm run build first)', false, 'dist missing');
  check('B2', 'no page errors', errors.length === 0, errors);
} finally { await browser?.close(); dev.kill(); prod?.kill(); }

await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length; console.log(`\n${out.checks.length - failed}/${out.checks.length} pass → ${path.relative(root, OUT)}`); process.exit(failed ? 1 : 0);
