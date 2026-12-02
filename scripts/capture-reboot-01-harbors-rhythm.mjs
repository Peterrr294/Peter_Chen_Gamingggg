// REBOOT-01 coastal transition, skyline rhythm and harbors: headless Edge on a temporary Vite port (seed 6202, 1440 x 900).
// Same UI flow as capture-reboot-01-coast-bounds.mjs: Manhattan at (K, 15) (near the founding-zone edge, so growth reaches
// the shore), Convert All to City (DNA) until the frontier is exhausted. Re-records evidence/browser-world-6202.json and
// takes one oblique shot from the sea -> docs/assets/screenshots/procedural-mini-world/reboot-01-harbors-rhythm-after.png
// The world is replayed in Node and measured: shore margin of every block corner / road node / building vertex,
// urban blocks in the 140 m coastal belt, height and tower counts per distance ring, park share, harbor clearance.
// Usage: node scripts/capture-reboot-01-harbors-rhythm.mjs [port=4527]   (never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World, COAST } from '../experiments/reboot-01/core/world.js';
import { islandSignedDist, islandHarbors, GRID, WORLD } from '../experiments/reboot-01/core/terrain.js';
import { cellNodes } from '../experiments/reboot-01/core/plan.js';
import { RHYTHM } from '../experiments/reboot-01/core/zoning.js';

const port = Number(process.argv[2] ?? 4527); assert.notEqual(port, 4480);
const SHOTS = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence';
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = []; const out = {}; let browser;

function measure(data) {
  const w = World.replay(data); const seed = w.seed; const m = COAST.blockInlandM;
  const inside = (x, z) => islandSignedDist(seed, x, z) >= m && x >= m && z >= m && x <= WORLD - m && z <= WORLD - m;
  let minNodeCoast = Infinity, outsideNodes = 0, outsideRoads = 0, outsideVerts = 0, minVertCoast = Infinity, coastalUrban = 0, harborHits = 0;
  const hs = islandHarbors(seed);
  for (const b of w.committed.values()) {
    let corner = Infinity; for (const c of b.cells) for (const n of cellNodes(w.F, c)) { const [x, z] = w.frozenNodes.get(n); corner = Math.min(corner, islandSignedDist(seed, x, z)); if (!inside(x, z)) outsideNodes++; }
    minNodeCoast = Math.min(minNodeCoast, corner); b.corner = corner; if (b.type === 'urban' && corner < RHYTHM.COASTAL_M) coastalUrban++;
    for (const p of b.geo.parts) for (let i = 0; i < p.p.length; i += 2) { const x = p.p[i], z = p.p[i + 1]; const c = islandSignedDist(seed, x, z); minVertCoast = Math.min(minVertCoast, c); if (!inside(x, z)) outsideVerts++; if (hs.some(h => Math.hypot(h.x - x, h.z - z) < 90)) harborHits++; }
  }
  for (const r of w.builtEdges.values()) for (const n of [r.a, r.b]) { const [x, z] = w.frozenNodes.get(n); if (!inside(x, z)) outsideRoads++; }
  const rings = [[0, RHYTHM.CORE_TALL_M], [RHYTHM.CORE_TALL_M, RHYTHM.MID_M], [RHYTHM.MID_M, 1e9]].map(([a, b]) => ({ ring: `${a}-${b === 1e9 ? 'inf' : b} m`, blocks: 0, parks: 0, parts: 0, towers: 0, heights: [] }));
  const ringOf = d => (d < RHYTHM.CORE_TALL_M ? 0 : d < RHYTHM.MID_M ? 1 : 2);
  let far = 0, farOpen = 0, belt = 0, beltOpen = 0; const dOrigin = (x, z) => Math.min(...w.origins.map(o => Math.hypot(o.x - x, o.z - z)));
  for (const b of w.committed.values()) {
    const d = dOrigin(b.cx, b.cz); const R = rings[ringOf(d)]; R.blocks++; if (b.type !== 'urban') R.parks++;
    if (b.corner < RHYTHM.COASTAL_M) { belt++; if (b.type !== 'urban') beltOpen++; } else if (d > RHYTHM.GREEN_FROM_M) { far++; if (b.type !== 'urban') farOpen++; }
    // buildings are binned by their own footprint centre (a large block can straddle a ring boundary)
    for (const p of b.geo.parts) { if (p.role === 'crown') continue; let cx = 0, cz = 0; const n = p.p.length / 2; for (let i = 0; i < p.p.length; i += 2) { cx += p.p[i]; cz += p.p[i + 1]; } const Q = rings[ringOf(dOrigin(cx / n, cz / n))]; Q.parts++; if (p.role === 'tower') Q.towers++; Q.heights.push(p.y1 - p.y0); }
  }
  const q = (a, k) => (a.length ? +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(k * a.length))].toFixed(1) : null);
  for (const R of rings) { R.heightP50 = q(R.heights, 0.5); R.heightP95 = q(R.heights, 0.95); R.heightMax = q(R.heights, 1); delete R.heights; }
  return { events: data.events.length, committed: w.committed.size, frontierLeft: w.frontier.size, replayHash: w.stateHash() === data.hash,
    minBlockNodeCoastM: +minNodeCoast.toFixed(1), minBuildingVertexCoastM: +minVertCoast.toFixed(1), outsideNodes, outsideRoadNodes: outsideRoads, outsideBuildingVertices: outsideVerts,
    urbanBlocksInCoastalBelt: coastalUrban, coastalBeltBlocks: belt, coastalBeltOpenBlocks: beltOpen, openShareBeyond750m: far ? +(farOpen / far).toFixed(2) : null, inlandBlocksBeyond750m: far, rings,
    harbors: hs.map(h => ({ id: h.id, x: Math.round(h.x), z: Math.round(h.z), nx: +h.nx.toFixed(2), nz: +h.nz.toFixed(2), coveM: h.cove })), buildingVerticesWithin90mOfHarbor: harborHits };
}

try {
  await server.listen();
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(240000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|three\.|shader/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg); const wait = ms => page.waitForTimeout(ms);
  const idle = () => page.waitForFunction(() => __reboot.idle());
  const openSeed = async seed => {
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`);
    await E(() => localStorage.clear()); await page.reload();
    await page.waitForFunction(s => __reboot?.S?.ready && __reboot.S.seed === s, seed); await wait(2400);
  };
  const cellPx = (gx, gy) => E(([x, z]) => __reboot.worldToScreen(x, z), [(gx + 0.5) * GRID, (gy + 0.5) * GRID]);
  const card = dna => page.locator('.card-front', { hasText: new RegExp(dna, 'i') }).first();
  const foundAt = async (dna, gx, gy) => {
    const c = card(dna); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox(); const t = await cellPx(gx, gy);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 12 }); await wait(150); await page.mouse.up(); await wait(150);
    await page.mouse.dblclick(t.x, t.y); await page.waitForFunction(d => __reboot.S.origins.some(o => o.dna === d), dna); await idle();
  };
  const convertAll = async () => { for (let i = 0; i < 12; i++) { if (!(await E(() => __reboot.S.frontier.length))) break; await page.click('#fillIslandBtn'); await page.waitForFunction(() => /Island converted/.test(document.getElementById('status')?.textContent ?? '') || !__reboot.S.frontier.length); await idle(); } };

  await openSeed(6202);
  const valid = await E(() => __reboot.validCells('manhattan')); const m = valid.find(c => c.gx === 10 && c.gy === 14); assert.ok(m, '(K, 15) must be a valid Manhattan cell');
  await foundAt('manhattan', m.gx, m.gy); await convertAll();
  const cam = { target: { x: 3350, z: 3620 }, yawDeg: -40, pitchDeg: -40, dist: 2800 };
  await E(c => __reboot.view.setOrbit({ target: c.target, yaw: c.yawDeg * Math.PI / 180, pitch: c.pitchDeg * Math.PI / 180, dist: c.dist }, 0), cam); await wait(5000);
  const page3d = await E(() => ({ harborGroups: __reboot.view.harbors.children.length, harborsVisible: __reboot.view.harbors.visible, labels: [...document.querySelectorAll('.hlabel')].filter(e => !e.hidden).map(e => e.textContent), contextLost: __reboot.view.renderer.getContext().isContextLost(), status: document.getElementById('status').textContent, worldLabel: document.getElementById('worldLabel').textContent }));
  await page.mouse.move(1435, 895); await wait(300);
  await page.screenshot({ path: `${SHOTS}/reboot-01-harbors-rhythm-after.png` });
  const ex = await E(() => __reboot.exportWorld()); writeFileSync(`${EV}/browser-world-6202.json`, JSON.stringify(ex.data));
  out.world = { file: 'reboot-01-harbors-rhythm-after.png', seed: 6202, dna: 'manhattan', cell: [m.gx, m.gy], camera: cam, page: page3d, ...measure(ex.data) };

  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  writeFileSync(`${EV}/harbors-rhythm-capture.json`, JSON.stringify(out, null, 1));
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.ok(out.world.replayHash);
  for (const r of [out.world]) { assert.equal(r.outsideNodes + r.outsideRoadNodes + r.outsideBuildingVertices, 0); assert.equal(r.urbanBlocksInCoastalBelt, 0); assert.equal(r.buildingVerticesWithin90mOfHarbor, 0); }
  assert.equal(page3d.harborGroups, 4); assert.equal(page3d.contextLost, false);
} finally { await browser?.close(); await server.close(); }
