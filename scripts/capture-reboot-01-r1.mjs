// Round 17 whole-block geometry and Chrome evidence. Run from the repository root.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { buildChunk, STAGES } from '../experiments/reboot-01/chunkPreview.js';
import { generateBlock } from '../experiments/reboot-01/core/blockGeometry.js';
import { listCities } from '../experiments/reboot-01/core/cityRegistry.js';
import { BUILDING_STRIDE, blockMesh, roadMesh } from '../experiments/reboot-01/core/mesh.js';
import { C, L, cellEdges, cellNodes, cid, edgeCells, edgeNodes, nodeSpokes } from '../experiments/reboot-01/core/plan.js';
import { World } from '../experiments/reboot-01/core/world.js';

const seed = 6202;
const cities = listCities();
const gridCities = new Set(['manhattan', 'chicago', 'barcelona', 'kyoto', 'tokyo', 'singapore']);
const covered = ({ minX, minZ, maxX, maxZ }, x, z) =>
  x >= minX - 0.001 && x <= maxX + 0.001 && z >= minZ - 0.001 && z <= maxZ + 0.001;
const geomBounds = (bounds, vertices, stride, label) => {
  for (let i = 0; i < vertices.length; i += stride) {
    assert.ok(covered(bounds, vertices[i], vertices[i + 2]), label);
  }
};
function sameMesh(actual, expected, stride, birth) {
  assert.equal(actual.length, expected.length);
  for (let i = 0; i < actual.length; i++) {
    if (i % stride !== birth && actual[i] !== expected[i]) assert.equal(actual[i], expected[i], `vertex attribute ${i}`);
  }
}

function connected(chunk) {
  const { plan: { F, blocks }, committed, roadRecords } = chunk;
  const keys = new Set(committed.map(b => b.key));
  const edgesByNode = new Map(), blocksByNode = new Map();
  for (const r of roadRecords.filter(r => r.k === C.BRIDGE)) {
    for (const [n, other] of [[r.a, r.b], [r.b, r.a]]) {
      if (!edgesByNode.has(n)) edgesByNode.set(n, []);
      edgesByNode.get(n).push(other);
    }
  }
  const nodesByBlock = new Map();
  for (const { key } of committed) {
    const nodes = new Set(blocks.get(key).cells.flatMap(c => cellNodes(F, c)));
    nodesByBlock.set(key, nodes);
    for (const n of nodes) {
      if (!blocksByNode.has(n)) blocksByNode.set(n, []);
      blocksByNode.get(n).push(key);
    }
  }
  const reached = new Set([committed[0].key]), bridgeNodes = new Set();
  for (const key of reached) {
    for (const c of blocks.get(key).cells) for (const e of cellEdges(F, c)) {
      for (const adjacent of edgeCells(F, e)) {
        const neighbor = chunk.plan.cellBlock[adjacent];
        if (keys.has(neighbor)) reached.add(neighbor);
      }
    }
    for (const n of nodesByBlock.get(key)) if (edgesByNode.has(n)) bridgeNodes.add(n);
    for (const n of bridgeNodes) {
      for (const next of edgesByNode.get(n)) bridgeNodes.add(next);
      for (const next of blocksByNode.get(n) ?? []) reached.add(next);
    }
  }
  return reached.size === committed.length;
}

function verifyGrid(chunk, city) {
  const { plan, perimeter, roadRecords, committed, stats } = chunk;
  const { F } = plan, { left, top, cols, rows } = stats.lattice;
  const { primarySpan, secondarySpan } = city.network;
  assert.equal(cols % primarySpan, 0);
  assert.equal(rows % secondarySpan, 0);
  assert.ok(left % primarySpan === 0 && top % secondarySpan === 0);
  assert.equal(stats.widthM, cols * L);
  assert.equal(stats.depthM, rows * L);
  assert.equal(perimeter.size, 2 * (cols + rows));
  const roads = new Set(roadRecords.map(r => r.e));
  const cells = new Set();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    cells.add(cid(F, left - F.imin + i, top - F.jmin + j));
  }
  const allowedEdges = new Set([...cells].flatMap(c => cellEdges(F, c)).filter(e => plan.cls[e]));
  assert.deepEqual(roads, allowedEdges, city.id);
  for (const e of perimeter) {
    assert.ok(roads.has(e) && plan.cls[e] !== C.BRIDGE, city.id);
    const [a, b] = edgeNodes(F, e);
    const { minX, minZ, maxX, maxZ } = stats.bounds;
    assert.ok([minX, maxX].some(x => plan.nx[a] === x && plan.nx[b] === x) ||
      [minZ, maxZ].some(z => plan.nz[a] === z && plan.nz[b] === z), city.id);
  }
  const expected = new Set([...cells].map(c => plan.cellBlock[c]).filter(k => k >= 0));
  assert.deepEqual(new Set(committed.map(b => b.key)), expected);
  for (const k of expected) assert.ok(plan.blocks.get(k).cells.every(c => cells.has(c)), city.id);
}

function verifyNode() {
  for (const testSeed of [6201, seed, 6203, 6204]) for (const city of cities) {
    const expected = [];
    const original = World.prototype.commitBlock;
    World.prototype.commitBlock = function (block, out) {
      expected.push(generateBlock(this.T, this.plan, this, block));
      return original.call(this, block, out);
    };
    let chunk;
    try { chunk = buildChunk(city.id, testSeed); } finally { World.prototype.commitBlock = original; }
    const { stats, blocks, bounds, committed, roadRecords, plan } = chunk;
    const label = `${city.id}/${testSeed}`;
    assert.ok(stats.parts > 0 && stats.blocks > 0, label);
    assert.equal(blocks.length, expected.length);
    assert.equal(stats.parts, expected.reduce((sum, geo) => sum + geo.parts.length, 0));
    for (const [index, geo] of expected.entries()) {
      const b = blocks[index], ref = blockMesh(chunk.T, geo);
      assert.deepEqual(committed[index].geo.parts, geo.parts, label);
      assert.deepEqual(committed[index].geo.plates, geo.plates, label);
      assert.deepEqual(b.foot, ref.foot, label);
      for (const [key, stride, birth] of [['b', BUILDING_STRIDE, 10], ['plate', 7, 6], ['lines', 4, 3]]) {
        sameMesh(b[key], ref[key], stride, birth);
        geomBounds(bounds, b[key], stride, label);
      }
    }
    if (gridCities.has(city.id)) verifyGrid(chunk, city);
    else {
      assert.ok(connected(chunk), label);
      geomBounds(bounds, chunk.roads, 8, label);
      geomBounds(bounds, chunk.furniture, 8, label);
      const bridgeEdges = new Set(roadRecords.filter(r => r.k === C.BRIDGE).map(r => r.e));
      for (const e of bridgeEdges) for (const n of edgeNodes(plan.F, e)) {
        for (const [next] of nodeSpokes(plan.F, n)) {
          if (plan.cls[next] === C.BRIDGE && (next < plan.F.NU) === (e < plan.F.NU)) assert.ok(bridgeEdges.has(next), label);
        }
      }
    }
    geomBounds(bounds, roadMesh(chunk.T, roadRecords.filter(r => r.k === C.BRIDGE)), 8, label);
    if (testSeed === seed) console.log(label, JSON.stringify({
      lattice: stats.lattice, slabM: [stats.widthM, stats.depthM], blocks: stats.blocks, parts: stats.parts,
      types: stats.types, roads: stats.roads, civic: stats.civic, buildMs: stats.ms,
    }));
  }
  console.log('Node: 48/48 city/seed combinations, 0 sliced building parts, block plates or bridges.');
}

verifyNode();
if (process.argv.includes('--node-only')) process.exit(0);

const port = Number(process.argv[2] ?? 4495);
assert.notEqual(port, 4480);
const screenshots = 'docs/assets/screenshots/procedural-mini-world';
const url = `http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`;
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
const errors = [];
let browser;
function monitor(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || (message.type() === 'warning' && /webgl|three\./i.test(message.text()))) errors.push(message.text());
  });
}
async function grow(page, dna, action) {
  await page.evaluate(() => {
    const stages = [];
    const observer = new MutationObserver(() => {
      const stage = document.querySelector('.card.flipped .chunk-stage')?.dataset.stage;
      if (stage && stage !== stages.at(-1)) stages.push(stage);
    });
    observer.observe(document.querySelector('#cards'), {
      subtree: true, attributes: true, attributeFilter: ['data-stage'], childList: true,
    });
    window.round17Growth = { stages, observer };
  });
  const start = Date.now();
  await action();
  await page.waitForFunction(id => window.__reboot.preview().dna === id && window.__reboot.preview().complete, dna);
  const stages = await page.evaluate(() => {
    const { stages, observer } = window.round17Growth;
    observer.disconnect();
    return stages[0] === 'Complete' ? stages.slice(1) : stages;
  });
  assert.deepEqual(stages, STAGES);
  return Date.now() - start;
}

try {
  await server.listen();
  browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
  monitor(page);
  await page.goto(url);
  await page.waitForFunction(() => window.__reboot?.S?.ready);
  for (const [dna, suffix, mode] of [['manhattan', 'whole-grid', 1], ['venice', 'whole-blocks', 2]]) {
    const front = page.locator(`.card[data-dna="${dna}"] .card-front`);
    const ms = await grow(page, dna, () => front.dblclick());
    const back = page.locator('.card.flipped .card-back');
    const canvas = back.locator('.chunk-canvas');
    assert.deepEqual(await back.locator('button').allTextContents(), ['\u00d7', 'Replay']);
    assert.deepEqual(await canvas.evaluate(c => [c.width / c.clientWidth, c.height / c.clientHeight]), [2, 2]);
    assert.equal(await page.locator('canvas.chunk-canvas').count(), 1);
    await page.waitForFunction(i => window.__reboot.preview().agents[i] > 0, mode);
    const state = await page.evaluate(() => window.__reboot.preview());
    assert.deepEqual(state.gl, { error: 0, lost: false });
    if (dna === 'manhattan') {
      assert.equal(state.stats.lattice.cols, 6);
      assert.equal(state.stats.lattice.rows, 6);
      assert.ok(state.stats.types.includes('park'));
    } else {
      assert.equal(state.stats.blocks, 12);
      assert.ok(state.stats.roads.canal && state.stats.roads.bridge && state.stats.civic.includes('campanile'));
    }
    await back.screenshot({ path: `${screenshots}/reboot-01-r1-${dna}-${suffix}.png` });
    if (dna === 'venice') await grow(page, dna, () => back.getByRole('button', { name: 'Replay' }).click());
    await back.locator('.flip-back').click();
    assert.ok(await front.evaluate(el => document.activeElement === el));
    console.log(`Chrome ${dna}: five stages in ${ms} ms, WebGL clean, agents ${state.agents.join('/')}, build ${state.stats.ms} ms.`);
  }
  await page.close();

  const compact = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  monitor(compact);
  await compact.goto(url);
  await compact.waitForFunction(() => window.__reboot?.S?.ready);
  await compact.locator('.card[data-dna="venice"] .card-front').press('Enter');
  await compact.waitForFunction(() => window.__reboot.preview().complete);
  assert.ok(await compact.locator('.card.flipped .card-back').evaluate(c => c.scrollWidth <= c.clientWidth));
  for (const { id } of cities) {
    await compact.evaluate(dna => window.__reboot.flipCard(dna), id);
    await compact.waitForFunction(dna => window.__reboot.preview().dna === dna && window.__reboot.preview().complete, id);
    const state = await compact.evaluate(() => window.__reboot.preview());
    assert.deepEqual(state.gl, { error: 0, lost: false }, id);
  }
  assert.deepEqual(errors, []);
  console.log('Chrome: all 12 cards rendered, 2× raster, keyboard flip, reduced motion, Replay and close passed, 0 console/page/WebGL errors.');
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
