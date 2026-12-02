// REBOOT-01-H1 (Round 7): two-seed, eight-city Chrome showcase. Founds four DNAs per seed by card drag, grows Balanced waves,
// replays the export in Node, audits geometry / openings / furniture, checks DNA signatures, agents, and errors.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { C } from '../experiments/reboot-01/core/plan.js';
import { heightAt } from '../experiments/reboot-01/core/terrain.js';
import { auditWorld } from './verify-reboot-01-h2.mjs';

const port = Number(process.argv[2] ?? 4484);
const shots = 'docs/assets/screenshots/procedural-mini-world';
const WAVES = 16;
const runs = [
  { seed: 6203, file: 'reboot-01-h1-paris-barcelona-kyoto-amsterdam.png', cities: [['paris', 2, 2], ['amsterdam', 6, 2], ['kyoto', 6, 6], ['barcelona', 2, 6]] },
  { seed: 6204, file: 'reboot-01-h1-tokyo-singapore-fez-lisbon.png', cities: [['tokyo', 4, 4], ['singapore', 8, 4], ['lisbon', 8, 8], ['fez', 4, 8]] },
];
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = [];
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  for (const run of runs) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' && /webgl|shader|invalid_(operation|value|enum)|context lost/i.test(m.text())) errors.push(m.text()); });
    const evaluate = (fn, data) => page.evaluate(fn, data);
    const idle = () => page.waitForFunction(() => __reboot.idle());
    await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${run.seed}`);
    await page.waitForFunction(() => window.__reboot?.S?.ready);
    const placed = [];
    for (const [dna, gx, gy] of run.cities) {
      // Requested cell, else the nearest valid cell for that DNA.
      const cell = await evaluate(([id, x, y]) => __reboot.validCells(id).sort((a, b) => Math.hypot(a.gx - x, a.gy - y) - Math.hypot(b.gx - x, b.gy - y))[0], [dna, gx, gy]);
      assert.ok(cell, `Founding cell for ${dna}`);
      await evaluate(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell);
      const card = page.locator(`.card[data-dna="${dna}"]`);
      await card.scrollIntoViewIfNeeded();
      const b = await card.boundingBox();
      const target = await evaluate(c => __reboot.worldToScreen(c.x, c.z), cell);
      await page.mouse.move(b.x + b.width / 2, b.y + 60);
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 20 });
      await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna);
      await page.mouse.up();
      await page.mouse.dblclick(target.x, target.y);
      await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna);
      await idle();
      placed.push([dna, cell.gx, cell.gy]);
    }
    await page.locator('#directive').selectOption('balanced');
    for (let i = 0; i < WAVES; i++) { await page.locator('#wave').click(); await idle(); }

    const data = await evaluate(async () => (await __reboot.exportWorld()).data);
    const world = World.replay(data);
    assert.equal(world.stateHash(), data.hash);
    const blocks = [...world.committed.values()];
    const parts = blocks.flatMap(b => b.geo.parts);
    const audit = auditWorld(world); // asserts 0 carriageway penetrations, 0 clipped openings, 0 furniture violations
    const crossed = parts.filter(p => p.parentDnas && p.role !== 'crown');
    const sig = {
      crossoverParts: crossed.length,
      crossedGenotypes: crossed.filter(p => new Set([p.roofDna, p.facadeDna, p.floorDna]).size > 1).length,
      floorGeneFromMinority: crossed.filter(p => p.floorDna === p.parentDnas[1]).length,
      courtGeneLots: new Set(parts.filter(p => p.courtDna).map(p => p.lot)).size,
      pairs: [...new Set(crossed.map(p => p.parentDnas.slice().sort().join('/')))],
    };
    if (run.seed === 6203) {
      sig.parisMansard = parts.filter(p => p.roofType === 'mansard').length;
      sig.kyotoEaved = parts.filter(p => p.roofType === 'eaved').length;
      sig.barcelonaChamfered = blocks.filter(b => b.geo.chamfered).length;
      sig.canalEdges = [...world.builtEdges.values()].filter(e => e.k === C.CANAL).length;
      for (const k of ['parisMansard', 'kyotoEaved', 'barcelonaChamfered']) assert.ok(sig[k] > 0, k);
    } else {
      sig.towers = Object.fromEntries(['tokyo', 'singapore'].map(id => [id, parts.filter(p => p.role === 'tower' && (p.floorDna ?? p.dominantDna) === id).length]));
      sig.singaporeCorridorTrees = blocks.flatMap(b => b.geo.trees).filter(t => t.style === 'green-corridors' && t.pit).length;
      sig.fezRiads = parts.filter(p => (p.courtDna ?? p.dominantDna) === 'fez' && p.holes.length).length;
      const lisbon = world.origins.find(o => o.dna === 'lisbon');
      const hs = blocks.filter(b => Math.hypot(b.cx - lisbon.x, b.cz - lisbon.z) < 200).map(b => heightAt(world.T, b.cx, b.cz));
      sig.lisbonReliefM = +(Math.max(...hs) - Math.min(...hs)).toFixed(2);
      assert.ok(sig.towers.tokyo + sig.towers.singapore > 0 && sig.singaporeCorridorTrees > 0 && sig.fezRiads > 0 && sig.lisbonReliefM > 2, JSON.stringify(sig));
    }
    assert.ok(sig.crossedGenotypes > 0, 'Mixed-DNA genotype crossover');
    // live agents: let them run, then sample telemetry and per-DNA modes
    await evaluate(() => { __reboot.setView('city', true); });
    await page.waitForTimeout(6000);
    const agents = await evaluate(() => {
      const A = __reboot.agentSystem(), t = __reboot.agents(); const byDna = {};
      for (const a of A.agents) { const d = A.edges[a.e]?.dna ?? 'none'; const m = ['ped', 'veh', 'boat'][a.mode]; (byDna[d] ??= { ped: 0, veh: 0, boat: 0 })[m]++; }
      return { total: t.total, pedestrian: t.pedestrian, vehicle: t.vehicle, boat: t.boat, moving: t.moving, states: t.states, arrivals: t.arrivals, stepP95: t.stepMs.p95, byDna };
    });
    assert.ok(agents.total > 0 && agents.moving > 0, 'Active agents');
    if (run.seed === 6203) assert.ok(agents.byDna.amsterdam?.boat > 0, `Amsterdam canal boats ${JSON.stringify(agents.byDna)}`);

    const o = world.origins; const cx = o.reduce((s, q) => s + q.x, 0) / o.length, cz = o.reduce((s, q) => s + q.z, 0) / o.length;
    const span = Math.max(...o.map(q => Math.hypot(q.x - cx, q.z - cz)));
    const cam = { target: { x: Math.round(cx), z: Math.round(cz) }, yaw: 0.12, pitch: -0.98, dist: Math.round(1300 + 2.4 * span) };
    await evaluate(c => { __reboot.view.setOrbit(c); document.getElementById('stats').scrollIntoView({ block: 'end' }); }, cam);
    await page.mouse.move(1595, 995);
    await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/${run.file}` });
    const gl = await evaluate(() => { const v = __reboot.view, gl = v.renderer.getContext();
      return { renderer: v.rendererName(), error: gl.getError(), lost: gl.isContextLost(), failedPrograms: v.renderer.info.programs.filter(p => p.diagnostics?.runnable === false).length }; });
    assert.equal(gl.error, 0); assert.equal(gl.lost, false); assert.equal(gl.failedPrograms, 0);
    assert.deepEqual(errors, []);
    report.push({ seed: run.seed, placed, waves: WAVES, hash: data.hash, committed: blocks.length, audit, sig, agents, cam, gl, errors: errors.length });
    await page.close();
  }
  writeFileSync('experiments/reboot-01/evidence/browser-h1-showcase.json', JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
