// A City of Cities — P01-01a Road-Derived Urban Blocks: verification (Node, then browser with real mouse input).
// Usage: node --max-old-space-size=8192 scripts/verify-p01-blocks.mjs [--node-only]   (do not edit sources while it runs)
import { access, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const U = await mod('experiments/p01-road-to-plot/urbanBlocks.js');
const { buildCases } = await mod('experiments/p01-road-to-plot/cases.js');
const { waterLoopFixture } = await mod('experiments/p01-road-to-plot/blockFixtures.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'P01-01a road-derived urban blocks', testedAt: new Date().toISOString(), node: process.version, rules: { roadWidthByOrderM: G.RULES.roadWidthByOrderM, validity: U.BLOCK_VALIDITY }, checks: [], seeds: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const SEEDS = [6201, 6202, 6203]; const BUDGET = 40;
const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; };
const summary = b => ({ blockId: b.blockId, buildableArea: b.buildableArea, facePolygonArea: b.facePolygonArea, holes: (b.holes ?? []).length, sourceRoadIds: b.sourceRoadIds, frontage: b.frontageEdges, waterBoundaryM: b.waterBoundaryM, sourceGrowthEvents: b.sourceGrowthEvents, createdAtStep: b.createdAtStep ?? null, supersededAtStep: b.supersededAtStep ?? null, validation: b.validation });

// 1. Road width on every road (both models).
{ let bad = 0; let n = 0; for (const s of SEEDS) for (const o of [{}, { junctions: true }]) { const c = G.simulate({ worldSeed: s }, BUDGET, o); for (const e of c.edges) { n += 1; if (e.width !== G.roadWidthOf(e.order)) bad += 1; } }
  check('road width is stored on every committed road (order 0: 12 m, order ≥ 1: 8 m; split halves inherit)', bad === 0, `${n} roads in 6 runs, ${bad} without the rule's width`); }
// 2. Real growth: blocks, validity, ledger.
for (const s of SEEDS) {
  const c = G.simulate({ worldSeed: s }, BUDGET, { junctions: true }); const d = U.deriveBlocks({ cityId: c.cityId, nodes: c.nodes, edges: c.edges }, c.env); const L = U.blockLedger(c);
  const valid = d.blocks.filter(b => b.validationStatus === 'valid');
  // Every superseded block is explained by a road of that step entering it.
  let unexplained = 0; for (const ev of L.events) for (const id of ev.superseded) { const old = L.all.find(b => b.blockId === id); const g = G.replayGraph(c, ev.step); const added = g.edges.filter(e => (ev.byEvent.edgeIds ?? []).includes(e.id) || e.id === ev.byEvent.split?.newEdgeId); const hits = added.some(e => e.points.some(p => inside(old.polygon, p.x, p.z) || old.polygon.some(q => Math.hypot(q.x - p.x, q.z - p.z) < e.width / 2 + 2))); if (!hits) unexplained += 1; }
  const again = U.blockLedger(G.simulate({ worldSeed: s }, BUDGET, { junctions: true }));
  out.seeds[s] = { graphCycles: d.graphCycles, planarFaces: d.planarFaces, blocks: d.blocks.map(summary), rejected: d.rejected, overlaps: d.overlaps, ledger: L.events.map(e => ({ step: e.step, created: e.created, superseded: e.superseded, by: e.byEvent })), storageCellsSpanned: valid.map(b => new Set(b.polygon.map(p => `${Math.round(p.x / 1024)},${Math.round(p.z / 1024)}`)).size) };
  check(`${s}: faces = cycle rank; every block passes all nine validity checks; no overlap`, d.planarFaces === d.graphCycles && valid.length === d.blocks.length && d.overlaps === 0, `${d.graphCycles} cycles = ${d.planarFaces} faces → ${valid.length} valid blocks (${valid.map(b => Math.round(b.buildableArea)).join(', ')} m²); refused regions: ${d.rejected.map(r => r.reason).join('; ') || 'none'}`);
  check(`${s}: frontage traces to real road ids; every block knows its source growth events`, valid.every(b => b.sourceRoadIds.every(id => c.edges[id]) && b.sourceGrowthEvents.length > 0), `${valid.reduce((n, b) => n + b.frontageEdges.length, 0)} frontage records`);
  check(`${s}: ledger follows the growth history (final ids = derived ids; every superseded block entered by a road of that step); deterministic ids`, JSON.stringify(L.blocks.map(b => b.blockId).sort()) === JSON.stringify(valid.map(b => b.blockId).sort()) && unexplained === 0 && JSON.stringify(again.all.map(b => [b.blockId, b.createdAtStep, b.supersededAtStep])) === JSON.stringify(L.all.map(b => [b.blockId, b.createdAtStep, b.supersededAtStep])), `events ${L.events.map(e => `${e.step}:+${e.created.length}/-${e.superseded.length}`).join(' ')}; ${L.all.length} blocks ever recorded, ${unexplained} unexplained supersessions`);
}
// 3. Fixtures (TEST ONLY): P01-00 cases with stored widths, water loop, chunk independence.
{ const cs = buildCases(); for (const g of Object.values(cs)) for (const e of g.edges) e.width ??= G.roadWidthOf(e.order);
  const dA = U.deriveBlocks(cs.A, cs.A.env); const dB = U.deriveBlocks(cs.B, cs.B.env); const dC = U.deriveBlocks(cs.C, cs.C.env);
  check('fixtures: real tree 0 blocks; square loop 1 valid block; irregular loop 1 valid irregular block', dA.blocks.length === 0 && dB.blocks.length === 1 && dB.blocks[0].validation.valid && dC.blocks.length === 1 && dC.blocks[0].validation.valid && dC.blocks[0].polygon.length > 4, `square ${dB.blocks[0].buildableArea} m²; irregular ${dC.blocks[0].buildableArea} m² (${dC.blocks[0].polygon.length} vertices)`);
  const S = 1024; const ox = Math.round(cs.B.nodes[0].x / S) * S + S / 2 - 80; const moved = { ...cs.B, nodes: cs.B.nodes.map(n => ({ ...n, x: n.x - cs.B.nodes[0].x + ox })) }; moved.edges = cs.B.edges.map(e => ({ ...e, points: [moved.nodes[e.from], moved.nodes[e.to]] }));
  const dm = U.deriveBlocks(moved, cs.B.env); const cells = b => new Set(b.polygon.map(p => `${Math.round(p.x / S)},${Math.round(p.z / S)}`)).size;
  check('chunk independence: the square loop across a 1024 m storage-cell edge gives one valid block of the same area', dm.blocks.length === 1 && dm.blocks[0].validation.valid && cells(dm.blocks[0]) >= 2 && Math.abs(dm.blocks[0].buildableArea - dB.blocks[0].buildableArea) / dB.blocks[0].buildableArea < 0.005, `spans ${cells(dm.blocks[0])} cells; ${dm.blocks[0].buildableArea} vs ${dB.blocks[0].buildableArea} m²`);
  const w = waterLoopFixture(); const dw = U.deriveBlocks(w, w.env); const bw = dw.blocks[0];
  out.waterFixture = { label: w.label, lake: w.lake, blocks: dw.blocks.map(summary), rejected: dw.rejected };
  check('water fixture: the lake is a hole of the block, water boundary not counted as frontage, no wet sample away from the shore, island without road refused', bw && bw.validation.valid && bw.holes.length >= 1 && bw.waterBoundaryM > 0 && bw.validation.wetSamples === 0 && bw.frontageEdges.every(fr => typeof fr.roadId === 'number') && dw.rejected.some(r => /no street frontage/.test(r.reason)), bw ? `${Math.round(bw.buildableArea)} m² net of ${bw.holes.length} hole(s); water boundary ${Math.round(bw.waterBoundaryM)} m; shoreline samples ${bw.validation.shorelineSamples} (≤ ${U.BLOCK_VALIDITY.shoreToleranceM} m from the traced shore); refused: ${dw.rejected.map(r => r.reason).join('; ')}` : 'no block'); }
// 4. 27-run matrix (junctions on).
{ const rows = []; for (const s of SEEDS) for (const P of [0.1, 0.5, 0.9]) for (const B of [0.1, 0.5, 0.9]) { const c = G.simulate({ worldSeed: s, directionalPersistence: P, branchingTendency: B }, BUDGET, { junctions: true }); const d = U.deriveBlocks({ cityId: c.cityId, nodes: c.nodes, edges: c.edges }, c.env); rows.push({ id: `${s}-P${P}-B${B}`, cycles: d.graphCycles, faces: d.planarFaces, blocks: d.blocks.length, valid: d.blocks.filter(b => b.validationStatus === 'valid').length, overlaps: d.overlaps, failed: d.blocks.filter(b => !b.validation.valid).map(b => Object.entries(b.validation.checks).filter(([, ok]) => !ok).map(([k]) => k)) }); }
  out.matrix = rows; const sum = k => rows.reduce((n, r) => n + r[k], 0);
  check('27-run matrix (junctions on): faces = cycle rank in every run; every block valid; no overlap', rows.every(r => r.faces === r.cycles && r.valid === r.blocks && !r.overlaps), `${sum('cycles')} cycles → ${sum('valid')} valid blocks of ${sum('blocks')}; runs with 0 blocks: ${rows.filter(r => !r.blocks).length}`); }

if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4236; const base = `http://${host}:${port}/experiments/p01-road-to-plot/blocks.html`;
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
    await page.goto(base, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p01b?.ready || window.__p01b?.error, null, { timeout: 300000 });
    const err = await page.evaluate(() => window.__p01b.error); if (err) throw new Error(err);
    const seeds = await page.evaluate(() => window.__p01b.seeds);
    check('Chrome derives the same final block ids as Node on all three seeds', SEEDS.every(s => JSON.stringify(seeds[`seed${s}`].final) === JSON.stringify(out.seeds[s].blocks.filter(b => b.validation.valid).map(b => b.blockId).sort())), SEEDS.map(s => `${s}: ${seeds[`seed${s}`].final.length}`).join(', '));
    const shot = async (name, sel, caption) => { await page.waitForTimeout(300); const sy = await page.evaluate(() => scrollY); const box = await page.locator(sel).boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: { ...box, y: box.y + sy } }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption }; };
    for (const s of SEEDS) await shot(`p01-01a-seed${s}-blocks.png`, `#panel-seed${s}`, `seed ${s}, P00b growth with junctions, 40 decisions; blocks coloured by the growth step that closed them (light = early, dark = late); roads at stored width`);
    await shot('p01-01a-water-fixture.png', '#panel-water-fixture', 'controlled geometry fixture: square road loop around a lake (seed 6202 terrain); the lake is a hole of the block');
    // Real slider click to step 20: shown blocks = ledger state at step 20.
    { const sl = await page.locator('#step').boundingBox(); await page.mouse.click(sl.x + (sl.width * 20) / 40, sl.y + sl.height / 2); await page.waitForTimeout(300); }
    const st = await page.evaluate(() => Number(document.querySelector('#step').value));
    const shown = await page.evaluate(() => window.__p01b.shown('seed6202'));
    const expect = out.seeds[6202]; const atStep = Object.values(out.seeds[6202].ledger).length >= 0 ? (() => { const L = U.blockLedger(G.simulate({ worldSeed: 6202 }, BUDGET, { junctions: true })); return L.all.filter(b => b.createdAtStep <= st && (b.supersededAtStep == null || b.supersededAtStep > st)).map(b => b.blockId).sort(); })() : [];
    check('real click on the step slider shows the ledger state of that step (seed 6202)', JSON.stringify(shown.sort()) === JSON.stringify(atStep), `step ${st}: ${shown.length} block(s) shown, ${atStep.length} in the ledger`);
    await shot('p01-01a-seed6202-timeline.png', '#panel-seed6202', `seed 6202 at growth step ${st} (slider): only the blocks closed by then`);
    { const sl = await page.locator('#step').boundingBox(); await page.mouse.click(sl.x + sl.width - 2, sl.y + sl.height / 2); await page.waitForTimeout(300); }
    const target = expect.blocks.filter(b => b.validation.valid).sort((a, b) => b.buildableArea - a.buildableArea)[0].blockId;
    const pt = await page.evaluate(([id, b]) => window.__p01b.centroidPx(id, b), ['seed6202', target]);
    await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(300);
    const picked = await page.evaluate(() => window.__p01b.picked);
    check('real click on a block opens its record (id, area, frontage with order and width, validity, creation step)', picked === target, await page.evaluate(() => window.__p01b.pickText.split('\n').slice(1, 3).join(' / ')));
    await shot('p01-01a-block-inspector.png', 'body', `seed 6202, final step: real click on block ${target}`);
    check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(path.join(root, 'experiments/p01-road-to-plot/evidence/urban-blocks.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
