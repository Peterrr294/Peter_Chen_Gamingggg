// A City of Cities — P00b-02a browser evidence: the 27-run matrix page (Chrome) against the Node sweep record, the
// three boards and the metric charts, and one representative decision in the P00b viewer (real mouse input).
// Needs experiments/p00b-road-front/evidence/parameter-sweep.json (scripts/run-p00b-parameter-sweep.mjs).
// Usage: node scripts/verify-p00b-parameter-sweep-browser.mjs   (do not edit source files while it runs)
import { access, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const G = await import(pathToFileURL(path.join(root, 'experiments/p00b-road-front/roadGrowth.js')));
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const host = '127.0.0.1'; const port = 4232; const base = `http://${host}:${port}/experiments/p00b-road-front/`;
const exists = async f => { try { await access(f); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const out = { task: 'P00b-02a browser evidence', testedAt: new Date().toISOString(), checks: [], screenshots: {}, captions: {} };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
// Representative decision, chosen by rule: seed 6202, persistence high, branching medium; first committed tip decision
// whose straight continuation was rejected for grade.
const REP = { seed: 6202, persistence: 0.9, branching: 0.5, budget: 40 };
const rep = G.simulate({ worldSeed: REP.seed, directionalPersistence: REP.persistence, branchingTendency: REP.branching }, REP.budget);
const ev = rep.history.find(e => e.kind === 'growth' && e.status === 'committed' && e.sourceFrontId.endsWith(':tip') && e.candidates.find(c => c.candidateId === `cand:${e.step}:${e.sourceFrontId}:0`)?.reason?.startsWith('grade'));
const straight = ev.candidates.find(c => c.candidateId === `cand:${ev.step}:${ev.sourceFrontId}:0`);
out.representative = { ...REP, step: ev.step, sourceFrontId: ev.sourceFrontId, selected: ev.selected, straight: { candidateId: straight.candidateId, reason: straight.reason }, candidates: ev.candidates.length, nodeSignatures: G.signatures(rep) };
console.log(`representative: 6202 P0.9 B0.5 step ${ev.step}, ${ev.sourceFrontId}; straight ${straight.reason}`);

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser;
try {
  for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
  const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
  const lab = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (name, caption, sel) => { await page.waitForTimeout(400); await page.evaluate(() => scrollTo(0, 0)); const box = await page.locator(sel).boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); out.screenshots[name] = path.relative(root, f).replaceAll('\\', '/'); out.captions[name] = caption; console.log(`shot ${name}`); };
  // Matrix page.
  await page.goto(`${base}matrix.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__p00bm?.ready || window.__p00bm?.error, null, { timeout: 300000 });
  const err = await lab(() => window.__p00bm.error); if (err) throw new Error(err);
  const cmp = await lab(() => window.__p00bm.compare); const pr = await lab(() => window.__p00bm.runs);
  out.crossRuntime = cmp;
  check('cross-runtime: all 27 Chrome runs equal the Node sweep signatures', cmp && cmp.every(c => c.same), cmp ? `${cmp.filter(c => c.same).length} of 27 equal${cmp.some(c => !c.same) ? `; different: ${cmp.filter(c => !c.same).map(c => c.id).join(', ')}` : ''}` : 'Node record not loaded');
  check('matrix page: 0 grade violations in all 27 runs (page computation)', pr.every(r => r.gradeViolations === 0));
  for (const [i, seed] of [6201, 6202, 6203].entries()) await shot(`p00b-02a-board-${'abc'[i]}-seed${seed}.png`, `Board ${'ABC'[i]}: seed ${seed}; 3 × 3 runs (directional persistence rows, branching tendency columns), same frame in every cell; 40 growth decisions each`, `#board-${seed}`);
  await page.locator('#charts details summary').click();
  await shot('p00b-02a-metric-charts.png', 'Metric charts and table view of the 27 runs (real results)', '#charts');
  // Representative decision in the viewer.
  await page.goto(`${base}?seed=${REP.seed}&persistence=${REP.persistence}&branching=${REP.branching}&steps=${REP.budget}&step=${ev.step}&phase=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__p00b?.ready || window.__p00b?.error, null, { timeout: 120000 });
  const vs = await lab(() => window.__p00b.signatures());
  check('viewer reproduces the representative run (Chrome vs Node)', JSON.stringify(vs) === JSON.stringify(out.representative.nodeSignatures), `history ${vs.history}`);
  const pts = ev.candidates.flatMap(c => c.proposedPolyline); const xs = pts.map(p => p.x); const zs = pts.map(p => p.z);
  await lab(f => window.__p00b.focus(f.x, f.z, f.d), { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, d: 1.5 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 400) });
  const names = ['existing-road-and-fronts', 'candidates', 'terrain-evaluation', 'selection-and-scores', 'commit', 'updated-fronts'];
  for (let p = 1; p <= 6; p += 1) { await page.locator(`#phases button[data-phase="${p}"]`).click(); await shot(`p00b-02a-decision-${p}-${names[p - 1]}.png`, `seed ${REP.seed}, P ${REP.persistence}, B ${REP.branching} (Board B, row high, column medium), step ${ev.step}, phase ${p} (${names[p - 1]}); front ${ev.sourceFrontId}`, 'main'); }
  await page.locator('#phases button[data-phase="3"]').click();
  const mid = c => ({ x: (c.proposedPolyline[0].x + c.proposedPolyline[1].x) / 2, z: (c.proposedPolyline[0].z + c.proposedPolyline[1].z) / 2 });
  const click = async p => { const s = await lab(q => window.__p00b.project(q), p); const c = await page.locator('#canvas').boundingBox(); await page.mouse.click(c.x + s.x, c.y + s.y); await page.waitForTimeout(250); return lab(() => window.__p00b.picked()); };
  const ps = await click(mid(straight)); const tx = await lab(() => window.__p00b.pickText());
  check('real click on the rejected straight continuation shows the grade reason', ps === straight.candidateId && /REJECTED — grade/.test(tx), tx.split('\n').at(-1));
  await shot('p00b-02a-decision-straight-rejected.png', `seed ${REP.seed}, P ${REP.persistence}, B ${REP.branching}, step ${ev.step}: real click on the straight continuation ${straight.candidateId} — ${straight.reason}`, 'main');
  await page.locator('#phases button[data-phase="4"]').click(); await page.locator('#cands tbody tr').first().click();
  check('real click on the selected row shows its score terms', (await lab(() => window.__p00b.picked())) === ev.selected, await lab(() => window.__p00b.pickText().split('\n').at(-1)));
  out.errors = errors; check('no browser errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await browser?.close(); server.kill(); }
await writeFile(path.join(root, 'experiments/p00b-road-front/evidence/parameter-sweep-browser.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
