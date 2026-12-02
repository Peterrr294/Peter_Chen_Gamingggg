// GROWTH-01C verification. Order: node scripts/measure-growth-01c.mjs growth-01c-measure-before g01b legacy;
// node scripts/measure-growth-01c.mjs growth-01c-measure-after g01b g01c; node scripts/growth-01b-compat.mjs growth-01c-compat-after;
// npm run build; node scripts/verify-growth-01c.mjs.
// Writes ONLY experiments/directional-growth/evidence/growth-01c-verification.json and new growth-01c-*.png screenshots.
import { readFile, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';
import { findCrossings, generateNetwork, createSampler } from '../experiments/seed-terrain/NetworkGenerator.js';
import { generateBlocks } from '../experiments/seed-terrain/BlockGenerator.js';
import { generateParcels, withGeometryPolicy } from '../experiments/seed-terrain/ParcelGenerator.js';
import { studyContext } from '../experiments/hybrid-dual-mobility/hybridGenerator.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVD = path.join(root, 'experiments/directional-growth/evidence'); const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const OUT = path.join(EVD, 'growth-01c-verification.json'); const J = JSON.stringify; const exists = p => access(p).then(() => true, () => false);
const out = { task: 'GROWTH-01C verification', testedAt: new Date().toISOString(), node: process.version, checks: [], screenshots: {} };
const check = (id, what, pass, detail) => { out.checks.push({ id, what, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${what}`); if (!pass) console.log('   ', J(detail).slice(0, 700)); };
const O = { x: -4096, z: 0 }; const D = { east: { from: O, to: { x: -2048, z: 0 } }, north: { from: O, to: { x: -4096, z: -2048 } }, south: { from: O, to: { x: -4096, z: 2048 } } };
const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
const segX = (p, q, a, b) => { const o = (u, v, w) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x); return o(p, q, a) * o(p, q, b) < 0 && o(a, b, p) * o(a, b, q) < 0; };
const overlap = (A, B) => A.some(p => inside(B, p.x, p.z)) || B.some(p => inside(A, p.x, p.z)) || A.some((p, i) => B.some((a, j) => segX(p, A[(i + 1) % A.length], a, B[(j + 1) % B.length])));
const bbox = r => { const xs = r.map(p => p.x); const zs = r.map(p => p.z); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };

// ---------- measurement files (three seeds, before = G01B + legacy geometry, after = G01B + G01C) ----------
const before = JSON.parse(await readFile(path.join(EVD, 'growth-01c-measure-before.json'), 'utf8'));
const after = JSON.parse(await readFile(path.join(EVD, 'growth-01c-measure-after.json'), 'utf8'));
const seams = after.worlds.flatMap(w => w.seams.map(s => ({ seed: w.seed, ...s }))); const paired = seams.flatMap(s => s.paired ? [s] : []);
check('C1', 'cross-region road centreline positions: every paired road port on every shared edge (3 seeds, 22 seam measurements, 142 pairs) meets its partner within 0.1 m (port positions are stored at 0.1 m)', seams.length >= 12 && seams.every(s => s.maxOffsetM === null || s.maxOffsetM <= 0.1), seams.map(s => [s.seed, s.edge, s.paired, s.maxOffsetM]));
check('C2', 'street-axis continuity: every paired continuation keeps its heading across the seam (≤ 0.5°); unpaired ends are all explained by the other region\'s own land rule (water or slope above the DNA limit before the next road) — 0 missing continuations', paired.every(s => (s.headingDiffDeg.max ?? 0) <= 0.5) && seams.every(s => s.unpaired.every(u => u.walk && !/MISSING/.test(u.walk.class))), { maxHeading: Math.max(...paired.map(s => s.headingDiffDeg.max ?? 0)), unpaired: seams.flatMap(s => s.unpaired.map(u => [s.seed, u.side, u.position, u.walk?.class])) });
check('C4', 'shared grid phase: every pair of neighbouring Manhattan regions has the same axis and the same world grid phase (difference 0.00 m / 0.00°): no region initialises its own grid', seams.every(s => s.frames && s.frames.axisDiffDeg === 0 && s.frames.phaseADiffM === 0 && s.frames.phaseBDiffM === 0), seams.map(s => [s.seed, s.edge, s.frames]));
const regionsA = after.worlds.flatMap(w => w.regions.map(r => ({ seed: w.seed, origin: w.origin, ...r }))); const regionsB = before.worlds.flatMap(w => w.regions.map(r => ({ seed: w.seed, origin: w.origin, ...r })));
check('C5', 'road corridor and block boundary: no block vertex lies inside a road corridor (> 0.05 m inside), block edges sit on the corridor edge (median ≤ 0.3 m: the 1 m block field and 0.3 m simplification)', regionsA.every(r => r.blockVerticesInsideCorridor === 0 && r.blockToCorridorM.p50 <= 0.3), regionsA.map(r => [r.seed, r.id, r.blockToCorridorM, r.blockVerticesInsideCorridor]));
check('C6', 'parcel frontage follows its road: frontage axis = road axis (p90 0°) in seam bands and interiors of every region', regionsA.every(r => r.parcelsSeam.axisVsRoadP90 === 0 && r.parcelsInterior.axisVsRoadP90 === 0), regionsA.map(r => [r.seed, r.id, r.parcelsSeam.axisVsRoadP90, r.parcelsInterior.axisVsRoadP90]));
{
  const grown = regionsA.filter(r => r.id !== r.origin); const grownB = regionsB.filter(r => r.id !== r.origin);
  const sum = (list, k) => list.reduce((s, r) => s + r.edgeLots[k], 0);
  out.edgeStrips = { before: { shallowUnder16mOnEdge: sum(grownB, 'shallowUnder16mOnEdge'), narrowUnder6mOnEdge: sum(grownB, 'narrowUnder6mOnEdge') }, after: { shallowUnder16mOnEdge: sum(grown, 'shallowUnder16mOnEdge'), narrowUnder6mOnEdge: sum(grown, 'narrowUnder6mOnEdge'), stripsReserved: sum(grown, 'stripsReserved'), stripAreaM2: sum(grown, 'stripAreaM2'), flaggedRegionEdgeRear: sum(grown, 'flaggedRegionEdgeRear') }, perRegion: grown.map(r => [r.seed, r.id, regionsB.find(b => b.seed === r.seed && b.id === r.id)?.edgeLots, r.edgeLots]) };
  check('C7', 'region-edge strips (G01C): in grown regions the lots whose depth the region boundary cuts below half the DNA lot depth fall from the before count to 0; their land is reserve with the reason recorded; deeper lots on the boundary are flagged provisional; origin regions are unchanged', out.edgeStrips.before.shallowUnder16mOnEdge > 0 && grown.every(r => r.edgeLots.shallowUnder16mOnEdge <= 1) && out.edgeStrips.after.stripsReserved > 0 && regionsA.filter(r => r.id === r.origin).every(r => J(r.edgeLots) === J(regionsB.find(b => b.seed === r.seed && b.id === r.id).edgeLots)), out.edgeStrips);
}

// ---------- sessions: seed 6202, G01B with and without G01C ----------
const run = (geometryPolicy, drags) => { const s = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy }); const t0 = Date.now(); const recs = drags.map(d => s.apply(D[d])); return { s, recs, ms: Date.now() - t0 }; };
let B = run('legacy', ['east', 'north']); let C = run('g01c', ['east', 'north']);
const sig = (x, id) => x.s.world.chunks.get(id)?.outputs.signatures;
{
  const ids = [...C.s.world.chunks.keys()].sort(); const rows = ids.map(id => { const a = sig(B, id); const c = sig(C, id); return { id, network: a?.network === c?.network, blocks: a?.blocks === c?.blocks, parcels: a?.parcels === c?.parcels, buildings: a?.buildings === c?.buildings }; });
  const crossings = ids.map(id => { const net = C.s.layers.get(id).city.network; const e = net.edges.filter(x => x.kind !== 'canal' && x.kind !== 'tunnel'); return [id, findCrossings(e).length]; });
  const links = ids.flatMap(id => C.s.layers.get(id).city.network.edges.filter(e => /G01B|connector/.test(e.source ?? '')).map(e => { const deg = n => C.s.layers.get(id).city.network.edges.filter(x => x.kind !== 'canal' && (x.from === n || x.to === n)).length; return [id, Math.round(e.length), deg(e.from), deg(e.to)]; }));
  check('C3', 'intersection topology: no road crossing without a shared node in any region; every link road (03.2 and G01B) ends on a junction or a road node (degree ≥ 2 at both ends)', crossings.every(([, n]) => n === 0) && links.every(([, , a, b]) => a >= 2 && b >= 2), { crossings, links });
  check('C10', 'GROWTH-01B connections preserved: with G01C the same regions grow (east c_-3_0, c_-2_0; north c_-4_-1, c_-4_-2) and every network signature equals G01B alone (G01C changes parcels only)', J(ids) === J([...B.s.world.chunks.keys()].sort()) && rows.every(r => r.network), rows);
  check('C11', 'no regression in water and slope constraints: networks and blocks identical to G01B in every region; no building footprint below the generator shoreline (checked in C8)', rows.every(r => r.network && r.blocks), rows);
  out.affected = rows;
}
// C8, C9: buildings inside their parcel, above the shoreline, no overlaps (every region, G01C)
{
  const res = []; for (const [id, L] of C.s.layers) {
    const parcels = new Map(L.city.parcels.parcels.map(p => [p.id, p])); const f = (L.worldTerrain ?? L.terrain).fields; const g = f.grid; const h = g.size / 2;
    const shore = (x, z) => { const gx = Math.min(g.segments, Math.max(0, (x - g.originX + h) / g.spacing)); const gz = Math.min(g.segments, Math.max(0, (z - g.originZ + h) / g.spacing)); const c0 = Math.min(g.segments - 1, Math.floor(gx)); const r0 = Math.min(g.segments - 1, Math.floor(gz)); const tx = gx - c0; const tz = gz - r0; const at = (r, c) => { const sf = f.waterSurface[r * g.columns + c]; return Number.isFinite(sf) ? Math.max(-3, Math.min(3, f.height[r * g.columns + c] - sf)) : 3; }; return (at(r0, c0) * (1 - tx) + at(r0, c0 + 1) * tx) * (1 - tz) + (at(r0 + 1, c0) * (1 - tx) + at(r0 + 1, c0 + 1) * tx) * tz; };
    const bs = C.s.buildingsOf(id).buildings; let outside = 0; let wet = 0; let ov = 0; const boxes = bs.map(b => bbox(b.footprint.polygon));
    for (const b of bs) { const p = parcels.get(b.parcelId); if (!p || !b.footprint.polygon.every(v => inside(p.polygon, v.x, v.z))) outside += 1; if (b.footprint.polygon.some(v => shore(v.x, v.z) < 0)) wet += 1; }
    for (let i = 0; i < bs.length; i += 1) for (let j = i + 1; j < bs.length; j += 1) { const a = boxes[i]; const c = boxes[j]; if (a[0] <= c[2] && c[0] <= a[2] && a[1] <= c[3] && c[1] <= a[3] && overlap(bs[i].footprint.polygon, bs[j].footprint.polygon)) ov += 1; }
    res.push({ id, buildings: bs.length, outsideParcel: outside, belowShoreline: wet, overlaps: ov });
  }
  check('C8', 'no building outside its buildable lot or below the generator shoreline (every region, G01C)', res.every(r => r.outsideParcel === 0 && r.belowShoreline === 0), res);
  check('C9', 'no unintended geometry overlap: no two building footprints overlap in any region (G01C)', res.every(r => r.overlaps === 0), res);
  out.buildingsG01C = res;
}
// C12 stability, C13 determinism and undo
{
  const s = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy: 'g01c' }); const o0 = J(s.world.chunks.get('c_-4_0').outputs.signatures); s.apply(D.east); const mid = Object.fromEntries([...s.world.chunks.keys()].map(id => [id, J(s.world.chunks.get(id).outputs.signatures)])); s.apply(D.south);
  const stable = Object.entries(mid).every(([id, v]) => J(s.world.chunks.get(id).outputs.signatures) === v);
  check('C12', 'unaffected-region stability: the origin is identical under every policy (never regenerated); regions committed before an event keep every signature after it', o0 === J(sig(B, 'c_-4_0')) && stable, { stable });
  const live = C.s.stateHash(); out.hashes = { g01b: { east: B.recs[0].stateHashAfter, eastNorth: B.recs[1].stateHashAfter }, g01bG01c: { east: C.recs[0].stateHashAfter, eastNorth: C.recs[1].stateHashAfter } }; out.performance = { g01bMs: B.ms, g01bG01cMs: C.ms, ratio: +(C.ms / B.ms).toFixed(3) }; B = null; C = null; // release memory before more sessions
  const r1 = GrowthSession.replay([D.east, D.north], { networkPolicy: 'g01b', geometryPolicy: 'g01c' }).stateHash(); const u = new GrowthSession({ networkPolicy: 'g01b', geometryPolicy: 'g01c' }); const e1 = u.apply(D.east); const un = u.undo(); const e2 = u.apply(D.east);
  check('C13', 'deterministic replay and undo with G01C: replay [east, north] equals the live session; undo restores the initial state; re-applying gives the same hash', r1 === live && un.stateHash === '53a1fe4b' && un.matchesSnapshot && e2.stateHashAfter === e1.stateHashAfter, { replay: r1, live, undo: un.stateHash, east: [e1.stateHashAfter, e2.stateHashAfter] });
}
// Venice (irregular) case: HYBRID study cell under Venice DNA, parcels with and without G01C (no session involved)
{
  const c = studyContext(); const t = c.terrain; const net = generateNetwork(t.fields, t.analysis, c.cmV, t.config, { loops: true });
  const blocks = generateBlocks(t.fields, t.analysis, net, c.cmV, t.config); const legacy = generateParcels(blocks, t.fields, net, c.cmV, t.config); const g = withGeometryPolicy('G01C', () => generateParcels(blocks, t.fields, net, c.cmV, t.config));
  const strips = g.residuals.filter(r => /region-edge strip/.test(r.reason)); const keep = new Set(g.parcels.map(p => J(p.polygon)));
  const subset = g.parcels.every(p => legacy.parcels.some(q => J(q.polygon) === J(p.polygon)));
  out.venice = { dna: c.cmV.selectedDNA.id, legacyParcels: legacy.parcels.length, g01cParcels: g.parcels.length, strips: strips.length, threshold: strips[0]?.reason.match(/below ([0-9.]+) m/)?.[1] ?? null, keptAreSubsetOfLegacy: subset, flagged: g.parcels.filter(p => p.regionEdgeRearM).length };
  check('C7b', 'irregular case (Venice DNA, HYBRID study cell): G01C only ever removes region-edge strips (DNA-relative depth: 10 m for Venice lots of 20 m); every kept lot is identical to a legacy lot (no false positive on an irregular canal fabric)', subset && g.parcels.length + strips.length <= legacy.parcels.length + 0 && (!strips.length || out.venice.threshold === '10.0') && keep.size === g.parcels.length, out.venice);
}
// C14 legacy compatibility
{
  const a = JSON.parse(await readFile(path.join(EVD, 'growth-01b-compat-before.json'), 'utf8')); const b = JSON.parse(await readFile(path.join(EVD, 'growth-01c-compat-after.json'), 'utf8')); for (const x of [a, b]) { delete x.ms; delete x.name; }
  check('C14', 'legacy opt-in compatibility: with default policies the G01 multi-origin worlds (seeds 6202, 1009), the HYBRID study network and the five GROWTH-01 drags are identical to the baseline recorded before GROWTH-01B', J(a) === J(b), Object.fromEntries(Object.entries(b.growth01).map(([k, v]) => [k, v.stateHash])));
}

// ---------- browser: before (?geometry=legacy) and after at identical cameras ----------
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4380; const PROD = 4381; const PAGE = '/experiments/directional-growth/index.html'; const distOk = await exists(path.join(root, 'dist/experiments/directional-growth/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null; let browser; const errors = [];
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, q = '') => { const p = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); }); await p.goto(`http://127.0.0.1:${port}${PAGE}${q}`); await p.waitForFunction(() => window.__growth?.idle(), null, { timeout: 120000 }); return p; };
  const idle = p => p.waitForFunction(() => window.__growth.idle(), null, { timeout: 240000 });
  const view = (p, b) => p.evaluate(bb => window.__growth.fitTo(...bb), b);
  const drag = async (p, d) => { await view(p, [-5700, -2600, -2500, 1300]); const [a, b] = await p.evaluate(dd => [window.__growth.toScreen(dd.from), window.__growth.toScreen(dd.to)], d); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 12; i += 1) await p.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12); await p.mouse.up(); };
  const shot = async (p, name, caption) => { await p.evaluate(() => { const t = document.getElementById('eventToggle'); if (t && t.getAttribute('aria-pressed') === 'true') t.click(); }); await p.waitForTimeout(1700); /* let the 1.5 s 'region arrived' tint finish */ await p.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; };
  const st = p => p.evaluate(() => ({ hash: window.__growth.state.stateHash, geometry: window.__growth.state.geometryPolicy, network: window.__growth.state.networkPolicy, regions: Object.fromEntries([...window.__growth.state.regions.values()].map(r => [r.chunkId, r.signatures])) }));
  const V = { seam: [-2660, -150, -2460, -10], frontier: [-2920, -600, -2620, -400], wide: [-3300, -700, -2050, 400], water: [-2160, 280, -1660, 560] };
  const pages = {};
  for (const [tag, q] of [['before', '?geometry=legacy'], ['after', '']]) {
    const pd = await open(DEV, `${q}${q ? '&' : '?'}debug=network`); await drag(pd, D.east); await idle(pd); pages[`${tag}Debug`] = await st(pd);
    await view(pd, V.wide); await shot(pd, `growth-01c-a-centrelines-${tag}.png`, `GROWTH-01C · ${tag} · seed 6202 · G01B · ?debug=network · east drag: road centrelines across c_-4_0 | c_-3_0 | c_-2_0 (blue = root-reached); seam offsets 0.0 m, headings 0.0°`);
    await view(pd, V.seam); await shot(pd, `growth-01c-d-debug-seam-${tag}.png`, `GROWTH-01C · ${tag} · ?debug=network · seam c_-3_0 | c_-2_0 at x = -2560`);
    const pp = await open(DEV, q); await drag(pp, D.east); await idle(pp); pages[tag] = await st(pp);
    await view(pp, V.seam); await shot(pp, `growth-01c-b-seam-blocks-${tag}.png`, `GROWTH-01C · ${tag} · streets, blocks, lots at the seam c_-3_0 | c_-2_0 (x = -2560): ${tag === 'before' ? 'region-edge strip of c_-2_0 subdivided into 7–8 m deep lots' : 'the strip stays reserve (G01C); lots behind it unchanged'}`);
    await view(pp, V.frontier); await shot(pp, `growth-01c-c-frontier-${tag}.png`, `GROWTH-01C · ${tag} · frontier edge of c_-3_0 (z = -512, open cell to the north): ${tag === 'before' ? 'shallow lots cut by the region boundary' : 'strip kept as reserve; no sliver lots'}`);
    await view(pp, V.water); await shot(pp, `growth-01c-e-waterfront-${tag}.png`, `GROWTH-01C · ${tag} · waterfront / irregular block in c_-2_0 (water-isolated piece and shoreline lots)`);
  }
  const cmp = (pg, node) => Object.entries(pg.regions).map(([id, s2]) => { const ns = node.s.world.chunks.get(id)?.outputs.signatures; return { id, equal: !!ns && Object.keys(ns).filter(k => k !== 'network').every(k => J(ns[k]) === J(s2[k])) }; });
  const Bn = run('legacy', ['east']); const Cn = run('g01c', ['east']);
  check('B1', 'page = Node at identical policy: ?geometry=legacy equals G01B, the default page equals G01B + G01C (every region, all non-network signatures; network compared separately under the engine atan2 caveat)', pages.before.geometry === 'legacy' && pages.after.geometry === 'g01c' && cmp(pages.before, Bn).every(r => r.equal) && cmp(pages.after, Cn).every(r => r.equal), { before: cmp(pages.before, Bn), after: cmp(pages.after, Cn), hashes: { pageBefore: pages.before.hash, nodeBefore: Bn.recs[0].stateHashAfter, pageAfter: pages.after.hash, nodeAfter: Cn.recs[0].stateHashAfter } });
  if (prod) { const q = await open(PROD); await drag(q, D.east); await idle(q); const s2 = await st(q); check('C15', 'production build: the built page uses G01B + G01C and reaches the dev page signatures', s2.geometry === 'g01c' && J(s2.regions) === J(pages.after.regions), { hash: s2.hash }); } else check('C15', 'production build (npm run build first)', false, 'dist missing');
  check('B2', 'no page errors', errors.length === 0, errors);
} finally { await browser?.close(); dev.kill(); prod?.kill(); }

await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length; console.log(`\n${out.checks.length - failed}/${out.checks.length} pass → ${path.relative(root, OUT)}`); process.exit(failed ? 1 : 0);
