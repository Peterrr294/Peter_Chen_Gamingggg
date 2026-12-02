// A City of Cities — EXP-01 Urban Seed Playground: verification (Node: the generator; browser: the real page and mouse).
// Usage: node --max-old-space-size=8192 scripts/verify-exp-01.mjs
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/urban-seed-playground/evidence/exp-01-playground.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'EXP-01 Urban Seed Playground', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };

// ---------- Node: the generator itself ----------
const { generateStudy, studyWindow, STUDY } = await mod('experiments/urban-seed-playground/studyGenerator.js');
const { translationMatch } = await mod('experiments/urban-seed-playground/compare.js');
const win = studyWindow(); const c = win.centre; const d = { x: 150, z: -110 };
out.study = { worldSeed: STUDY.worldSeed, cell: STUDY.cell, windowM: STUDY.windowM, window: win, version: STUDY.version };
out.node = {};
for (const dna of ['fezOrganicCore', 'manhattanGrid']) {
  const A = generateStudy({ dna, origin: c }); const A2 = generateStudy({ dna, origin: c }); const B = generateStudy({ dna, origin: { x: c.x + d.x, z: c.z + d.z } });
  out.node[dna] = { A: { origin: A.input.origin, metrics: A.metrics, signatures: A.signatures, ms: A.ms }, B: { origin: B.input.origin, metrics: B.metrics, signatures: B.signatures, ms: B.ms }, reproducible: JSON.stringify(A.signatures) === JSON.stringify(A2.signatures) && JSON.stringify(A.roads) === JSON.stringify(A2.roads), matchShifted: translationMatch(A, B, d, win), matchUnshifted: translationMatch(A, B, { x: 0, z: 0 }, win) };
  const r = out.node[dna];
  check(`${dna}: the same inputs reproduce the same output (signatures and road geometry)`, r.reproducible, JSON.stringify(A.signatures));
  check(`${dna}: moving the origin by (150, −110) m changes the real generated geometry, and not as a rigid move`, A.signatures.network !== B.signatures.network && r.matchShifted < 0.9, `B roads on A moved by the same offset: ${Math.round(r.matchShifted * 100)} %; on A unmoved: ${Math.round(r.matchUnshifted * 100)} %; roads ${A.metrics.roadKm} → ${B.metrics.roadKm} km, parcels ${A.metrics.parcels} → ${B.metrics.parcels}, buildings ${A.metrics.buildings} → ${B.metrics.buildings}, mean height ${A.metrics.meanHeightM} → ${B.metrics.meanHeightM} m`);
}
check('results respond to local terrain: suitability at the two origins differs and comes from the real fields', out.node.fezOrganicCore.A.metrics.suitability.score !== out.node.fezOrganicCore.B.metrics.suitability.score, `centre ${JSON.stringify(out.node.fezOrganicCore.A.metrics.suitability)}; moved ${JSON.stringify(out.node.fezOrganicCore.B.metrics.suitability)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4259; const url = `http://${host}:${port}/experiments/urban-seed-playground/index.html`;
const exists = async f => { try { await access(f); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const tOpen = Date.now(); await page.goto(url); await page.waitForFunction(() => window.__playground?.ready, null, { timeout: 300000, polling: 200 }); out.firstResultMs = Date.now() - tOpen;
  const pg = () => page.evaluate(() => ({ origin: window.__playground.origin, applied: window.__playground.applied, suit: window.__playground.suitability, timing: window.__playground.timing, match: window.__playground.match, stale: window.__playground.stale }));
  const shot = async (name, caption) => { const f = path.join(shots, name); await page.screenshot({ path: f }); out.screenshots[name] = { path: path.relative(root, f).replaceAll('\\', '/'), caption: `EXP-01, world seed 6202, cell (0, 0); ${caption}` }; };
  const s0 = await pg();
  check('the page opens and generates the initial city in the worker', s0.applied && s0.applied.input.dna === 'fezOrganicCore', `first result after ${out.firstResultMs} ms; origin ${JSON.stringify(s0.origin)}`);
  await shot('exp-01-playground-before.png', 'Fez rules, origin at the window centre (applied)');
  await page.click('#saveA');
  // Drag the marker with the mouse.
  const from = await page.evaluate(o => window.__playground.screen(o), s0.origin); const to = await page.evaluate(o => window.__playground.screen({ x: o.x + 150, z: o.z - 110 }), s0.origin);
  await page.mouse.move(from.x, from.y); await page.mouse.down(); const mids = [];
  for (let i = 1; i <= 24; i += 1) { await page.mouse.move(from.x + ((to.x - from.x) * i) / 24, from.y + ((to.y - from.y) * i) / 24); if (i === 12) mids.push(await pg()); }
  await page.mouse.up(); await page.waitForTimeout(150); const s1 = await pg();
  check('dragging the marker changes the origin coordinates', s1.origin.x !== s0.origin.x && s1.origin.z !== s0.origin.z && mids[0].origin.x !== s0.origin.x, `${JSON.stringify(s0.origin)} → mid-drag ${JSON.stringify(mids[0].origin)} → ${JSON.stringify(s1.origin)}`);
  check('suitability preview updates during the drag without regenerating (no new geometry until Apply)', s1.suit.score !== s0.suit.score && s1.applied.signatures.network === s0.applied.signatures.network, `score ${s0.suit.score} → ${mids[0].suit.score} → ${s1.suit.score}; drag frames ${s1.timing.dragFrames}, mean ${s1.timing.meanDragFrameMs} ms, max ${s1.timing.maxDragFrameMs} ms`);
  await shot('exp-01-playground-preview.png', 'origin dragged, preview before Apply (applied city still shown, suitability radius at the new origin)');
  const tApply = Date.now(); await page.click('#apply'); await page.waitForFunction(o => window.__playground.ready && window.__playground.applied.input.origin.x === o.x && window.__playground.applied.input.origin.z === o.z, s1.origin, { timeout: 300000, polling: 100 }); out.applyClickToResultMs = Date.now() - tApply;
  const s2 = await pg();
  check('Apply regenerates real geometry at the new origin (new signatures and metrics)', s2.applied.signatures.network !== s0.applied.signatures.network && s2.applied.signatures.buildings !== s0.applied.signatures.buildings, `${out.applyClickToResultMs} ms click to result (generators ${s2.applied.ms.total} ms); roads ${s0.applied.metrics.roadKm} → ${s2.applied.metrics.roadKm} km, parcels ${s0.applied.metrics.parcels} → ${s2.applied.metrics.parcels}, buildings ${s0.applied.metrics.buildings} → ${s2.applied.metrics.buildings}`);
  const same = (x, y) => ['blocks', 'parcels', 'buildings'].every(k => x.signatures[k] === y.signatures[k]) && JSON.stringify(x.metrics) === JSON.stringify(y.metrics); // network signature: known axisDeg rounding between Node and the browser (TWIN-01 to TWIN-07)
  check('the page result equals the Node generation for the same inputs (blocks, parcels, buildings signatures and all metrics; network signature excluded: known axisDeg rounding)', same(s2.applied, out.node.fezOrganicCore.B) && same(s0.applied, out.node.fezOrganicCore.A), `network signature browser ${s2.applied.signatures.network} / Node ${out.node.fezOrganicCore.B.signatures.network}`);
  await shot('exp-01-playground-after.png', 'after Apply: the city regenerated from the moved origin');
  await page.click('#saveB'); await page.click('.seg button[data-view="AB"]'); await page.waitForTimeout(300); const s3 = await pg();
  check('A / B comparison uses the two real results and is not a rigid move', s3.match && s3.match.shifted < 0.9, `B roads on A moved by B − A: ${Math.round(s3.match.shifted * 100)} %`);
  await shot('exp-01-playground-ab.png', 'A (orange) and B (blue) overlaid');
  await page.click('.seg button[data-view="current"]');
  // Stale requests: two quick Applies at different origins; only the newest is shown.
  const o1 = { x: s0.origin.x - 120, z: s0.origin.z + 90 }; const o2 = { x: s0.origin.x - 40, z: s0.origin.z + 160 };
  for (const o of [o1, o2]) { const p = await page.evaluate(q => window.__playground.screen(q), o); await page.mouse.click(p.x, p.y); await page.click('#apply'); }
  await page.waitForFunction(() => window.__playground.ready, null, { timeout: 300000, polling: 100 }); const s4 = await pg();
  check('quick successive Applies: the newest request wins, older ones are queued or discarded', s4.applied.input.origin.x === s4.origin.x && s4.applied.input.origin.z === s4.origin.z, `shown origin ${JSON.stringify(s4.applied.input.origin)}; discarded ${s4.stale}`);
  // Reset reproduces the initial city.
  await page.click('#reset'); await page.waitForFunction(o => window.__playground.ready && window.__playground.applied.input.origin.x === o.x, s0.origin, { timeout: 300000, polling: 100 }); const s5 = await pg();
  check('Reset returns the origin to the start and reproduces the initial city exactly', JSON.stringify(s5.applied.signatures) === JSON.stringify(s0.applied.signatures), JSON.stringify(s5.applied.signatures));
  // Manhattan.
  await page.selectOption('#dna', 'manhattanGrid'); await page.click('#apply'); await page.waitForFunction(() => window.__playground.ready && window.__playground.applied.input.dna === 'manhattanGrid', null, { timeout: 300000, polling: 100 }); const s6 = await pg();
  check('Manhattan rules regenerate from the same origin (grid anchored at the origin); equal to Node (network signature excluded: known axisDeg rounding)', same(s6.applied, out.node.manhattanGrid.A), `${s6.applied.metrics.roadKm} km roads, ${s6.applied.metrics.buildings} buildings, mean height ${s6.applied.metrics.meanHeightM} m; ${s6.timing.lastApplyMs} ms`);
  await shot('exp-01-playground-manhattan.png', 'Manhattan rules, grid anchored at the origin');
  out.timing = (await pg()).timing;
  check('no long main-thread stall: drag frames stay short (generation runs in the worker)', out.timing.maxDragFrameMs < 50, `mean ${out.timing.meanDragFrameMs} ms, max ${out.timing.maxDragFrameMs} ms over ${out.timing.dragFrames} frames`);
  check('no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
