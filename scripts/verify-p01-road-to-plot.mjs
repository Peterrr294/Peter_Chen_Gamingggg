// A City of Cities — P01-00 geometry verification of the proposed RoadGraph → Block contract (Node, then browser).
// Usage: node scripts/verify-p01-road-to-plot.mjs [--node-only]   (do not edit source files while it runs)
import { access, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { buildCases } = await mod('experiments/p01-road-to-plot/cases.js');
const { extractUrbanBlocks, planarFaces, BLOCK_CONTRACT } = await mod('experiments/p01-road-to-plot/blockContract.js');
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'P01-00 road-to-plot geometry verification', testedAt: new Date().toISOString(), contract: BLOCK_CONTRACT, checks: [], cases: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const summary = r => ({ cycleRank: r.integrity.cycleRank, planarFaces: r.planarFaces, crossings: r.integrity.crossings, danglingNodes: r.integrity.danglingNodes, blocks: r.blocks.map(b => ({ blockId: b.blockId, buildableArea: b.buildableArea, facePolygonArea: b.facePolygonArea, vertices: b.polygon.length, frontageEdges: b.frontageEdges, sourceGrowthEvents: b.sourceGrowthEvents, danglingRoadIdsInside: b.danglingRoadIdsInside, waterBoundaryM: b.waterBoundaryM })), rejected: r.rejected.map(x => ({ faceId: x.faceId ?? null, area: x.area ?? null, reason: x.reason })) });

const cases = buildCases(); const res = {};
for (const [k, g] of Object.entries(cases)) { res[k] = extractUrbanBlocks(g, g.env); out.cases[k] = { label: g.label, source: g.source, ...summary(res[k]) }; }
check('Case A (real P00b tree): 0 graph cycles, 0 bounded faces, 0 blocks', res.A.graphCycles === 0 && res.A.planarFaces === 0 && !res.A.blocks.length, `${res.A.integrity.edges} roads, ${res.A.integrity.danglingNodes} dead ends`);
const wB = BLOCK_CONTRACT.widthByOrder; const expectB = (160 - wB[1] / 2 - wB[1] / 2) * (160 - wB[0] / 2 - wB[0] / 2);
const bB = res.B.blocks[0];
check('Case B (fixture loop): 1 cycle, 1 bounded face, 1 enclosed block; area = face minus half road widths', res.B.graphCycles === 1 && res.B.planarFaces === 1 && res.B.blocks.length === 1 && Math.abs(bB.buildableArea - expectB) / expectB < 0.005, `face ${bB.facePolygonArea} m² → block ${bB.buildableArea} m² (analytic ${expectB} m²); ${bB.frontageEdges.length} frontage roads`);
check('outer (infinite) face is never a block', planarFaces(cases.B).outer >= 1 && res.B.blocks.every(b => b.faceId.startsWith('face:')), `${planarFaces(cases.B).outer} outer face(s) traced and excluded`);
const bC = res.C.blocks[0]; const right = bC ? bC.polygon.every((p, i) => { const a = bC.polygon[(i - 1 + bC.polygon.length) % bC.polygon.length]; const c = bC.polygon[(i + 1) % bC.polygon.length]; const d = ((a.x - p.x) * (c.x - p.x) + (a.z - p.z) * (c.z - p.z)) / (Math.hypot(a.x - p.x, a.z - p.z) * Math.hypot(c.x - p.x, c.z - p.z)); return Math.abs(d) < 0.05; }) : true;
check('Case C (fixture irregular loop): 1 block, irregular boundary kept (not forced orthogonal), frontage on every enclosing road and on the dead end', bC && !right && bC.frontageEdges.length === 7 && bC.danglingRoadIdsInside.includes(6), bC ? `${bC.polygon.length} vertices, ${bC.buildableArea} m² of ${bC.facePolygonArea} m²; frontage roads ${bC.frontageEdges.map(f => `${f.roadId}:${Math.round(f.lengthM)}m`).join(' ')}` : 'no block');
check('Real loops (seed 6201): bounded faces = cycle rank; every block enclosed by roads', res.D.planarFaces === res.D.graphCycles && res.D.blocks.length + res.D.rejected.length >= res.D.planarFaces, `${res.D.graphCycles} cycles, ${res.D.planarFaces} faces, ${res.D.blocks.length} blocks, ${res.D.rejected.length} rejected`);
// All 27 sweep runs: faces = cycle rank (crossing-free planar graphs, Euler).
const sweep = [];
for (const seed of [6201, 6202, 6203]) for (const P of [0.1, 0.5, 0.9]) for (const B of [0.1, 0.5, 0.9]) {
  const c = G.simulate({ worldSeed: seed, directionalPersistence: P, branchingTendency: B }, 40);
  const g = { cityId: c.cityId, nodes: c.nodes, edges: c.edges }; const r = extractUrbanBlocks(g, c.env);
  sweep.push({ id: `${seed}-P${P}-B${B}`, cycleRank: r.graphCycles, faces: r.planarFaces, blocks: r.blocks.length, rejected: r.rejected.map(x => x.reason), blockAreas: r.blocks.map(b => b.buildableArea) });
}
out.sweep = sweep;
const reasons = sweep.flatMap(s => s.rejected).reduce((o, k) => { const t = k.split(':')[0]; return { ...o, [t]: (o[t] ?? 0) + 1 }; }, {});
check('all 27 P00b-02a runs: bounded faces = cycle rank', sweep.every(s => s.faces === s.cycleRank), `faces ${sweep.reduce((n, s) => n + s.faces, 0)}, blocks ${sweep.reduce((n, s) => n + s.blocks, 0)}, rejected ${JSON.stringify(reasons)}; tree runs (rank 0) with 0 blocks: ${sweep.filter(s => s.cycleRank === 0 && s.blocks === 0).length} of ${sweep.filter(s => s.cycleRank === 0).length}`);
// Chunk independence: the same loop moved across a 1024 m storage-cell edge gives the same block.
const env = cases.B.env; const S = 1024; const ox = Math.round(cases.B.nodes[0].x / S) * S + S / 2 - 80; const oz = cases.B.nodes[0].z;
const moved = { ...cases.B, nodes: cases.B.nodes.map(n => ({ ...n, x: n.x - cases.B.nodes[0].x + ox, z: n.z - cases.B.nodes[0].z + oz })) };
moved.edges = cases.B.edges.map(e => ({ ...e, points: [moved.nodes[e.from], moved.nodes[e.to]] }));
const rm = extractUrbanBlocks(moved, env); const cellsOf = b => new Set(b.polygon.map(p => `${Math.round(p.x / S)},${Math.round(p.z / S)}`)).size;
check('chunk independence: the loop straddling a 1024 m storage-cell edge gives one block of the same area', rm.blocks.length === 1 && cellsOf(rm.blocks[0]) >= 2 && Math.abs(rm.blocks[0].buildableArea - bB.buildableArea) / bB.buildableArea < 0.005, `block spans ${cellsOf(rm.blocks[0])} storage cells; ${rm.blocks[0].buildableArea} m² vs ${bB.buildableArea} m²`);
// Grade-separated crossing: two roads cross in XY at different heights → no junction, no planar reading.
const gs = { cityId: 'fixture-grade-separated', nodes: [{ id: 0, x: 0, z: 0, y: 10 }, { id: 1, x: 200, z: 0, y: 10 }, { id: 2, x: 100, z: -100, y: 0 }, { id: 3, x: 100, z: 100, y: 0 }], edges: [{ id: 0, from: 0, to: 1 }, { id: 1, from: 2, to: 3 }] };
const rg = extractUrbanBlocks(gs, env);
check('XY crossing at a 10 m height difference is reported as grade-separated, never a junction; no block from it', rg.integrity.crossings[0]?.kind === 'gradeSeparated' && !rg.blocks.length, rg.rejected[0]?.reason);
check('deterministic (second run identical)', JSON.stringify(summary(extractUrbanBlocks(cases.D, cases.D.env))) === JSON.stringify(summary(res.D)), 'real loops case, all fields of the result');

if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4234; const base = `http://${host}:${port}/experiments/p01-road-to-plot/`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; out.screenshots = {};
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(base, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p01?.ready || window.__p01?.error, null, { timeout: 120000 });
    const pageCases = await page.evaluate(() => window.__p01.cases);
    check('browser page computes the same faces and blocks as Node', Object.keys(out.cases).every(k => pageCases[k].planarFaces === out.cases[k].planarFaces && JSON.stringify(pageCases[k].blockAreas) === JSON.stringify(out.cases[k].blocks.map(b => b.buildableArea))), Object.entries(pageCases).map(([k, v]) => `${k}: ${v.planarFaces} faces, ${v.blockAreas.length} blocks`).join('; '));
    for (const id of ['1-tree-no-block', '2-loop-graph-cycle', '3-loop-planar-face', '4-loop-buildable-block', '5-irregular-boundary', '6-width-frontage-overlay', '7-real-loops']) {
      const box = await page.locator(`#panel-${id}`).boundingBox(); const f = path.join(shots, `p01-00-${id}.png`);
      await page.evaluate(() => scrollTo(0, 0)); const sy = await page.evaluate(() => scrollY); await page.screenshot({ path: f, fullPage: true, clip: { ...box, y: box.y + sy } }); out.screenshots[id] = path.relative(root, f).replaceAll('\\', '/');
    }
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(path.join(root, 'experiments/p01-road-to-plot/evidence/road-to-plot-verification.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
