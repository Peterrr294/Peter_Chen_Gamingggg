// A City of Cities — P00b-02b browser evidence (real mouse input; real growth events, no fixtures).
// Usage: node scripts/verify-p00b-junctions-browser.mjs   (do not edit source files while it runs)
import { access, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const G = await import(pathToFileURL(path.join(root, 'experiments/p00b-road-front/roadGrowth.js')));
const I = await import(pathToFileURL(path.join(root, 'experiments/p00b-road-front/intersections.js')));
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const host = '127.0.0.1'; const port = 4235; const base = `http://${host}:${port}/experiments/p00b-road-front/`;
const exists = async f => { try { await access(f); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const out = { task: 'P00b-02b browser evidence', testedAt: new Date().toISOString(), checks: [], screenshots: {}, captions: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const SEEDS = [6201, 6202, 6203]; const BUDGET = 40;
const runs = Object.fromEntries(SEEDS.map(s => [s, { before: G.simulate({ worldSeed: s }, BUDGET), after: G.simulate({ worldSeed: s }, BUDGET, { junctions: true }) }]));
const ev6202 = runs[6202].after.history.find(e => e.split); const before6202 = runs[6202].before.history.find(e => e.step === ev6202.step);
const crossCand = before6202.candidates.find(c => c.reason?.startsWith('crossing'));
const xEvent = runs[6201].after.history.find(e => e.split && e.candidates.find(c => c.candidateId === e.selected).kind === 'junctionX');
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser;
try {
  for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
  const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
  const lab = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (name, caption, sel = 'main') => { await page.waitForTimeout(500); await page.evaluate(() => scrollTo(0, 0)); const box = await page.locator(sel).boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = path.relative(root, f).replaceAll('\\', '/'); out.captions[name] = caption; console.log(`shot ${name}`); };
  const open = async q => { await page.goto(`${base}?${q}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p00b?.ready || window.__p00b?.error, null, { timeout: 120000 }); const err = await lab(() => window.__p00b.error); if (err) throw new Error(err); };
  const clickAt = async p => { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400); /* let the camera settle after focus, so the projected point is where the click lands */ const s = await lab(q => window.__p00b.project(q), p); const c = await page.locator('#canvas').boundingBox(); await page.mouse.click(c.x + s.x, c.y + s.y); await page.waitForTimeout(250); return lab(() => window.__p00b.picked()); };
  const mid = c => ({ x: (c.proposedPolyline[0].x + c.proposedPolyline[1].x) / 2, z: (c.proposedPolyline[0].z + c.proposedPolyline[1].z) / 2 });
  // Chrome reproduces Node, both modes; default viewer unchanged (6 phases).
  for (const s of SEEDS) {
    await open(`seed=${s}&steps=${BUDGET}`); const b = await lab(() => ({ sig: window.__p00b.signatures(), phases: document.querySelectorAll('#phases button').length }));
    await open(`seed=${s}&steps=${BUDGET}&junctions=1`); const a = await lab(() => ({ sig: window.__p00b.signatures(), phases: document.querySelectorAll('#phases button').length }));
    check(`${s}: Chrome = Node (crossing refused and junction mode); default viewer keeps 6 phases, junction mode 8`, JSON.stringify(b.sig) === JSON.stringify(G.signatures(runs[s].before)) && JSON.stringify(a.sig) === JSON.stringify(G.signatures(runs[s].after)) && b.phases === 6 && a.phases === 8, `before ${b.sig.history} · after ${a.sig.history}`);
  }
  const J = ev6202.split ? runs[6202].after.nodes[ev6202.split.junctionNodeId] : null; const cam = { x: J.x, z: J.z, d: 650 };
  // 1. Before: crossing refused (same seed, same step, same camera).
  await open(`seed=6202&steps=${BUDGET}&step=${ev6202.step}&phase=3`); await lab(f => window.__p00b.focus(f.x, f.z, f.d), cam);
  const along = (c, t) => ({ x: c.proposedPolyline[0].x + (c.proposedPolyline[1].x - c.proposedPolyline[0].x) * t, z: c.proposedPolyline[0].z + (c.proposedPolyline[1].z - c.proposedPolyline[0].z) * t });
  const pb = await clickAt(along(crossCand, 0.85)); const tb = await lab(() => window.__p00b.pickText()); // beyond the crossed road: only this candidate is there
  check('before: real click on the candidate refused for crossing', pb === crossCand.candidateId && /crossing/.test(tb), tb.split('\n').at(-1));
  await shot('p00b-02b-1-before-crossing-rejected.png', `seed 6202, step ${ev6202.step}, crossing refused (P00b-02a model); real click on ${crossCand.candidateId}: ${crossCand.reason}`);
  // Junction mode: the eight states of the same event, same camera.
  await open(`seed=6202&steps=${BUDGET}&junctions=1&step=${ev6202.step}&phase=1`); await lab(f => window.__p00b.focus(f.x, f.z, f.d), cam);
  const names = ['existing-network', 'growth-front', 'candidate-intersection', 'junction-feasibility', 'edge-split', 'new-road-commit', 'cycle-analysis', 'updated-fronts'];
  for (let p = 1; p <= 8; p += 1) {
    await page.locator(`#phases button[data-phase="${p}"]`).click();
    if (p === 4) { await page.locator('#cands tbody tr').first().click(); const pk = await lab(() => window.__p00b.picked()); check('junction feasibility: real click on the selected T candidate (table row: T and X share their first piece on the map) shows its record', pk === ev6202.selected, await lab(() => window.__p00b.pickText().split('\n').slice(0, 2).join(' / '))); }
    await shot(`p00b-02b-event-${p}-${names[p - 1]}.png`, `seed 6202, city p00b-city-1, step ${ev6202.step}, state ${p} of 8 (${names[p - 1]}); T junction on road e${ev6202.split.edgeId} at node ${ev6202.split.junctionNodeId}; same camera`);
  }
  const ui7 = await (async () => { await page.locator('#phases button[data-phase="7"]').click(); return lab(() => window.__p00b.ui()); })();
  check('cycle analysis: the commit closed a real cycle through the junction (ids from the graph)', ui7.cycle && ui7.cycle.nodes.includes(ev6202.split.junctionNodeId), ui7.cycle ? `nodes ${ui7.cycle.nodes.join('-')}; edges ${ui7.cycle.edges.map(e => `e${e}`).join(' ')}` : 'none');
  out.realLoop6202 = ui7.cycle;
  // Cross junction (real, seed 6201) in the topology view.
  if (xEvent) { const XJ = runs[6201].after.nodes[xEvent.split.junctionNodeId]; await open(`seed=6201&steps=${BUDGET}&junctions=1&step=${xEvent.step}&phase=6&view=topology`); await lab(f => window.__p00b.focus(f.x, f.z, f.d), { x: XJ.x, z: XJ.z, d: 650 }); await shot('p00b-02b-2-cross-junction-real.png', `seed 6201, step ${xEvent.step}, state 6 (commit), network topology view: X junction at node ${xEvent.split.junctionNodeId} (degree 4; black = junction, magenta = dead end)`); }
  // Pathfinding (real graph, 6202 final step).
  await open(`seed=6202&steps=${BUDGET}&junctions=1&step=${runs[6202].after.step}&phase=8&view=network`);
  const far = I.pathTo(I.shortestPaths(runs[6202].after, runs[6202].after.rootNodeId), ev6202.split.junctionNodeId);
  const pathP = await lab(t => window.__p00b.showPath(t), ev6202.split.junctionNodeId);
  check('pathfinding in the page (Dijkstra on the shown graph) equals Node', JSON.stringify(pathP?.edges) === JSON.stringify(far.edges), `root ${runs[6202].after.rootNodeId} → junction ${ev6202.split.junctionNodeId}: edges ${pathP?.edges.map(e => `e${e}`).join(' ')}, ${pathP?.lengthM} m`);
  out.pathfinding = pathP; await shot('p00b-02b-6-pathfinding.png', `seed 6202, final step, network view: shortest road path from the root (node ${runs[6202].after.rootNodeId}) to junction node ${ev6202.split.junctionNodeId} (gold), from the page's Dijkstra`, '#view');
  // Three seeds, before and after, same frame size.
  const size = Math.max(...SEEDS.flatMap(s => ['before', 'after'].map(k => { const n = runs[s][k].nodes; return Math.max(Math.max(...n.map(p => p.x)) - Math.min(...n.map(p => p.x)), Math.max(...n.map(p => p.z)) - Math.min(...n.map(p => p.z))); }))) + 500;
  for (const s of SEEDS) for (const [k, q] of [['before', ''], ['after', '&junctions=1']]) {
    const n = runs[s][k].nodes; const f = { cx: (Math.min(...n.map(p => p.x)) + Math.max(...n.map(p => p.x))) / 2, cz: (Math.min(...n.map(p => p.z)) + Math.max(...n.map(p => p.z))) / 2, size };
    await open(`seed=${s}&steps=${BUDGET}${q}&step=${runs[s][k].step}&view=cycles`); await lab(fr => window.__p00b.topView(fr), f);
    await shot(`p00b-02b-seed${s}-${k}.png`, `seed ${s}, ${k === 'before' ? 'crossing refused (P00b-02a)' : 'junctions built (P00b-02b)'}, ${BUDGET} decisions; cycle highlight view: every bounded face of the graph in gold; ${Math.round(size)} m frame`, '#view');
  }
  out.errors = errors; check('no browser errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await browser?.close(); server.kill(); }
await writeFile(path.join(root, 'experiments/p00b-road-front/evidence/junctions-browser.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} browser checks pass.`);
