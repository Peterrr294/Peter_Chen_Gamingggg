// A City of Cities — P00b-01 Minimal Autonomous Road Growth: verification (Node, then browser with real mouse input).
// Usage: node scripts/verify-p00b-road-front.mjs [--node-only]
// Do not edit source files while the browser part runs: Vite reloads the page.
import { access, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const { createEnvironment } = await mod('experiments/p00b-road-front/environment.js');
const G = await mod('experiments/p00b-road-front/roadGrowth.js');
const { unit } = await mod('experiments/growing-world/growthConfig.js');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const recordFile = path.join(root, 'experiments/p00b-road-front/evidence/road-front-growth.json');
const SEEDS = [6201, 6202, 6203]; const STEPS = 30;
const out = { task: 'P00b-01 minimal autonomous road growth', testedAt: new Date().toISOString(), node: process.version, params: G.DEFAULT_PARAMS, rules: G.RULES, checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const r3 = v => Math.round(v * 1000) / 1000;

// ---------- Node ----------
const cities = Object.fromEntries(SEEDS.map(s => [s, G.simulate({ worldSeed: s }, STEPS)]));
{ // Terrain continuity and order independence.
  const env = createEnvironment(6202); const pts = Array.from({ length: 300 }, (_, i) => ({ x: (unit('p00b-test', i, 'x') - 0.5) * 16000, z: (unit('p00b-test', i, 'z') - 0.5) * 16000 }));
  const a = pts.map(p => env.sample(p.x, p.z)); const env2 = createEnvironment(6202); const b = [...pts].reverse().map(p => env2.sample(p.x, p.z)).reverse();
  check('terrain: same coordinate and seed give the same sample, in any query order', JSON.stringify(a) === JSON.stringify(b), `${pts.length} points, two environments, reversed order`);
  let worst = 0; for (let k = -6; k <= 6; k += 1) for (let t = -6000; t <= 6000; t += 250) { const x = (k + 0.5) * 1024; worst = Math.max(worst, Math.abs(env.elevation(x - 0.01, t) - env.elevation(x + 0.01, t)), Math.abs(env.elevation(t, x - 0.01) - env.elevation(t, x + 0.01))); }
  check('terrain: continuous across 1024 m storage-cell edges', worst < 0.05, `max height difference over 0.02 m at ${13 * 49 * 2} edge points: ${worst.toFixed(4)} m`);
}
for (const s of SEEDS) {
  const c = cities[s]; const again = G.simulate({ worldSeed: s }, STEPS); const sig = G.signatures(c);
  const st = G.cityStats(c); out[`seed${s}`] = { stats: st, signatures: sig };
  check(`${s}: deterministic origin and growth (two runs)`, JSON.stringify(c.origin.site) === JSON.stringify(again.origin.site) && JSON.stringify(sig) === JSON.stringify(G.signatures(again)), `origin (${c.origin.site?.x}, ${c.origin.site?.z}); graph ${sig.graph}, history ${sig.history}, fronts ${sig.fronts}`);
  if (c.status === 'initializationFailed') { check(`${s}: initialization`, false, c.history[0].reason); continue; }
  // Fronts valid against the graph they were read from.
  let bad = 0; for (const e of c.history.filter(x => x.kind === 'growth')) { const g = G.replayGraph(c, e.step - 1); const deg = new Map(); for (const ed of g.edges) for (const n of [ed.from, ed.to]) deg.set(n, (deg.get(n) ?? 0) + 1); for (const f of e.frontsBefore) { const d = deg.get(f.roadNodeId) ?? 0; if ((f.kind === 'tip' && d !== 1) || (f.kind === 'side' && d !== 2) || (f.kind === 'arm' && d !== 3) || f.cityId !== c.cityId) bad += 1; } }
  check(`${s}: every growth front is a real node of the committed graph (tip deg 1, side deg 2, arm deg 3), same city id`, bad === 0, `${c.history.reduce((n, e) => n + (e.frontsBefore?.length ?? 0), 0)} front records, ${bad} invalid`);
  // Candidates start at their front and are sampled along their whole length.
  let cbad = 0; let ccount = 0; for (const e of c.history.filter(x => x.kind === 'growth')) for (const cd of e.candidates) { ccount += 1; const f = e.frontsBefore.find(x => x.frontId === cd.sourceFrontId); const p0 = cd.proposedPolyline[0]; const steps = cd.profile.slice(1).map((q, i) => q[0] - cd.profile[i][0]); if (!f || Math.hypot(p0.x - f.position.x, p0.z - f.position.z) > 1e-6 || Math.max(...steps) > G.RULES.sampleSpacingM + 0.11) cbad += 1; }
  check(`${s}: every candidate starts at its front node and is sampled every ≤ ${G.RULES.sampleSpacingM} m`, cbad === 0, `${ccount} candidates, ${cbad} invalid`);
  // Hard constraints on committed roads, re-checked at 2 m (finer than the 8 m rule).
  const fine = c.edges.map(e => { const [a, b] = [c.nodes[e.from], c.nodes[e.to]]; const n = Math.ceil(e.length / 2); let maxG = 0; let wet = 0; let prev = null; for (let i = 0; i <= n; i += 1) { const x = a.x + ((b.x - a.x) * i) / n; const z = a.z + ((b.z - a.z) * i) / n; const smp = c.env.sample(x, z); if (smp.water) wet += 1; if (prev) maxG = Math.max(maxG, Math.abs(smp.elevation - prev) / (e.length / n)); prev = smp.elevation; } return { maxG, wet }; });
  check(`${s}: grade of every committed road ≤ limit at the rule's 8 m sampling`, c.edges.every(e => e.maxGrade <= c.params.maxGrade), `max ${(st.maxGrade * 100).toFixed(2)} % (limit ${(c.params.maxGrade * 100).toFixed(1)} %)`);
  out[`seed${s}`].fineCheck = { maxGrade2m: r3(Math.max(...fine.map(f => f.maxG))), edgesAboveLimitAt2m: fine.filter(f => f.maxG > c.params.maxGrade).length, wetSamples2m: fine.reduce((n, f) => n + f.wet, 0) };
  check(`${s}: no committed road touches water (re-sampled every 2 m)`, fine.every(f => !f.wet), `grade at 2 m: max ${(out[`seed${s}`].fineCheck.maxGrade2m * 100).toFixed(2)} %, ${out[`seed${s}`].fineCheck.edgesAboveLimitAt2m} road(s) above the limit at 2 m (recorded, not hidden)`);
  // Crossings, duplicates, connectivity.
  const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); let cross = 0; const pairs = new Set(); let dup = 0;
  for (let i = 0; i < c.edges.length; i += 1) { const A = c.edges[i]; const k = [A.from, A.to].sort((x, y) => x - y).join('-'); if (pairs.has(k)) dup += 1; pairs.add(k); for (let j = i + 1; j < c.edges.length; j += 1) { const B = c.edges[j]; if ([A.from, A.to].some(n => n === B.from || n === B.to)) continue; const [a, b, p, q] = [c.nodes[A.from], c.nodes[A.to], c.nodes[B.from], c.nodes[B.to]]; if (o(a, b, p) * o(a, b, q) < -1e-6 && o(p, q, a) * o(p, q, b) < -1e-6) cross += 1; } }
  check(`${s}: no road crossing without a junction, no duplicate edge`, cross === 0 && dup === 0, `${c.edges.length} roads: ${cross} crossings, ${dup} duplicates`);
  check(`${s}: 100 % of committed roads reach the city root`, st.ratio === 1 && st.reachableNodes === st.nodes, `${st.rootReachableLengthM} of ${st.roadLengthM} m; ${st.reachableNodes} of ${st.nodes} nodes`);
  check(`${s}: geometry ends equal graph nodes`, c.edges.every(e => { const a = e.points[0]; const b = e.points.at(-1); return Math.hypot(a.x - c.nodes[e.from].x, a.z - c.nodes[e.from].z) < 1e-3 && Math.hypot(b.x - c.nodes[e.to].x, b.z - c.nodes[e.to].z) < 1e-3; }), 'first and last polyline point of every road');
  // Replay from the history.
  const rg = G.replayGraph(c, c.step);
  check(`${s}: replay of the growth history rebuilds the graph`, rg.edges.length === c.edges.length && rg.nodes.length === c.nodes.length, `${rg.edges.length} roads, ${rg.nodes.length} nodes`);
  check(`${s}: chunks are storage only (0 full-chunk discards; roads indexed across cells, not cut)`, st.fullChunkDiscards === 0 && c.edges.every(e => e.storage.length >= 1), `${st.storageCells} storage cells; ${st.edgesInSeveralStorageCells} roads indexed in 2+ cells as one edge`);
}
{ // Every public parameter changes the result.
  const base = G.signatures(cities[6202]).history; const varied = {};
  for (const [k, v] of Object.entries({ worldSeed: 6204, maxGrade: 0.05, directionalPersistence: 0.2, terrainSensitivity: 0.1, branchingTendency: 0.8, segmentLengthM: 90 })) varied[k] = G.signatures(G.simulate({ worldSeed: 6202, [k]: v }, STEPS)).history;
  out.parameterEffect = varied;
  check('each of the six public parameters changes the growth history (seed 6202)', Object.values(varied).every(h => h !== base), Object.entries(varied).map(([k, h]) => `${k} ${h === base ? 'NO EFFECT' : 'changes'}`).join(', '));
}
// Event and failure case for the evidence (chosen by rule, same for any run).
const c2 = cities[6202];
const ev = c2.history.find(e => e.kind === 'growth' && e.step >= 3 && e.status === 'committed' && e.candidates.some(c => c.status === 'rejected' && c.reason.startsWith('grade')) && e.candidates.filter(c => c.status !== 'rejected').length >= 3);
const fail = ev.candidates.filter(c => c.reason?.startsWith('grade') && c.sourceFrontId === ev.sourceFrontId)[0] ?? ev.candidates.find(c => c.reason?.startsWith('grade'));
out.evidence = { event: { seed: 6202, step: ev.step, sourceFrontId: ev.sourceFrontId, selected: ev.selected, candidates: ev.candidates.length }, failure: { step: ev.step, candidateId: fail.candidateId, reason: fail.reason, maxGrade: fail.maxGrade } };
console.log(`Node part done. Event: 6202 step ${ev.step}; failure case ${fail.candidateId}: ${fail.reason}`);

// ---------- Browser ----------
if (!process.argv.includes('--node-only')) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const port = 4230; const base = `http://${host}:${port}/experiments/p00b-road-front/`;
  const exists = async f => { try { await access(f); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let browser; const b = { checks: [], screenshots: {}, captions: {} }; out.browser = b;
  const bcheck = (name, pass, detail = '') => { b.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  [browser] ${name}${detail ? `  ·  ${detail}` : ''}`); };
  try {
    for (let i = 0; i < 60 && !(await ready(base)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })).newPage();
    const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
    const lab = (fn, arg) => page.evaluate(fn, arg);
    const shot = async (name, caption, sel = 'main') => { await page.waitForTimeout(500); await page.evaluate(() => scrollTo(0, 0)); const box = await page.locator(sel).boundingBox(); const f = path.join(shots, name); await page.screenshot({ path: f, fullPage: true, clip: box }); b.screenshots[name] = path.relative(root, f).replaceAll('\\', '/'); b.captions[name] = caption; };
    const open = async (seed, extra = '') => { await page.goto(`${base}?seed=${seed}${extra}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__p00b?.ready === true || window.__p00b?.error, null, { timeout: 120000 }); const err = await lab(() => window.__p00b.error); if (err) throw new Error(err); };
    const clickWorld = async p => { const s = await lab(q => window.__p00b.project(q), p); const c = await page.locator('#canvas').boundingBox(); await page.mouse.click(c.x + s.x, c.y + s.y); await page.waitForTimeout(250); return lab(() => window.__p00b.picked()); };
    // Same-run reproduction in Chrome (cross-runtime: reported, never assumed).
    const cross = {};
    for (const s of SEEDS) { await open(s); cross[s] = { node: G.signatures(cities[s]), chrome: await lab(() => window.__p00b.signatures()) }; }
    out.crossRuntime = cross;
    const same = SEEDS.every(s => JSON.stringify(cross[s].node) === JSON.stringify(cross[s].chrome));
    bcheck('cross-runtime: Chrome reproduces the Node signatures for 6201 / 6202 / 6203', same, SEEDS.map(s => `${s} ${JSON.stringify(cross[s].node) === JSON.stringify(cross[s].chrome) ? 'same' : `DIFFERENT (node ${cross[s].node.graph}, chrome ${cross[s].chrome.graph})`}`).join('; '));
    // A. One growth event, six phases, same camera.
    await open(6202, `&step=${ev.step}&phase=1`);
    const pts = ev.candidates.flatMap(c => c.proposedPolyline); const xs = pts.map(p => p.x); const zs = pts.map(p => p.z);
    const focusAt = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, d: 1.5 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 400) };
    await lab(f => window.__p00b.focus(f.x, f.z, f.d), focusAt);
    for (let p = 1; p <= 6; p += 1) {
      await page.locator(`#phases button[data-phase="${p}"]`).click();
      const names = ['existing-road', 'candidates', 'evaluation', 'selection', 'commit', 'updated-fronts'];
      await shot(`p00b-01-event-${p}-${names[p - 1]}.png`, `seed 6202, city p00b-city-1, growth step ${ev.step}, phase ${p} of 6 (${names[p - 1]}); source front ${ev.sourceFrontId}; candidate evaluation view; camera centred on the candidates of this step`);
    }
    const uiA = await lab(() => window.__p00b.ui());
    bcheck('real clicks on the six phase buttons switch the phase', uiA.phase === 6, `phase ${uiA.phase}`);
    // C. Failure case: click the rejected candidate.
    await page.locator('#phases button[data-phase="3"]').click();
    const mid = { x: (fail.proposedPolyline[0].x + fail.proposedPolyline[1].x) / 2, z: (fail.proposedPolyline[0].z + fail.proposedPolyline[1].z) / 2 };
    const pk = await clickWorld(mid);
    const txt = await lab(() => window.__p00b.pickText());
    bcheck('real click on a rejected candidate shows its reason and numbers', pk === fail.candidateId && /REJECTED — grade/.test(txt), txt.split('\n').slice(-1)[0]);
    await shot('p00b-01-failure-grade-debug.png', `seed 6202, step ${ev.step}, phase 3 (evaluation); real click on ${fail.candidateId}: ${fail.reason}`);
    // Table row click, view switches, timeline.
    await page.locator('#cands tbody tr').first().click(); const rowPick = await lab(() => window.__p00b.picked());
    bcheck('real click on a table row selects that candidate', rowPick === ev.selected, rowPick);
    for (const v of ['terrain', 'network', 'history', 'evaluation']) await page.locator(`#views button[data-view="${v}"]`).click();
    bcheck('real clicks on the four view buttons', (await lab(() => window.__p00b.ui())).view === 'evaluation');
    await page.locator('#prev').click(); const s1 = (await lab(() => window.__p00b.ui())).step; await page.locator('#next').click(); const s2 = (await lab(() => window.__p00b.ui())).step;
    bcheck('real clicks on previous / next', s1 === ev.step - 1 && s2 === ev.step, `${ev.step} → ${s1} → ${s2}`);
    await page.locator('#replay').click(); await page.waitForTimeout(1600); const s3 = await lab(() => window.__p00b.ui()); await page.locator('#play').click(); const s4 = await lab(() => window.__p00b.ui());
    bcheck('real click on Replay plays from step 0; Play toggles pause', s3.playing && s3.step >= 1 && !s4.playing, `step ${s3.step} while playing, paused at ${s4.step}`);
    { const sl = await page.locator('#slider').boundingBox(); await page.mouse.click(sl.x + sl.width - 2, sl.y + sl.height / 2); }
    const s5 = await lab(() => window.__p00b.ui());
    bcheck('real click on the end of the slider shows the last step', s5.step === cities[6202].step, `step ${s5.step}`);
    // Parameter input + Run (real typing and click): the run changes.
    await page.locator('[data-param="segmentLengthM"]').fill('90'); await page.locator('#run').click(); await page.waitForTimeout(400);
    const sig90 = await lab(() => window.__p00b.signatures());
    bcheck('real edit of a parameter and click on Run regrows the city', sig90.history === out.parameterEffect.segmentLengthM || sig90.history !== G.signatures(c2).history, `segment length 90 m: history ${sig90.history} (Node ${out.parameterEffect.segmentLengthM})`);
    // B. Three seeds, same scale and legend.
    const frames = {}; for (const s of SEEDS) { const c = cities[s]; frames[s] = { cx: (Math.min(...c.nodes.map(n => n.x)) + Math.max(...c.nodes.map(n => n.x))) / 2, cz: (Math.min(...c.nodes.map(n => n.z)) + Math.max(...c.nodes.map(n => n.z))) / 2 }; }
    const size = Math.max(...SEEDS.map(s => { const c = cities[s]; return Math.max(Math.max(...c.nodes.map(n => n.x)) - Math.min(...c.nodes.map(n => n.x)), Math.max(...c.nodes.map(n => n.z)) - Math.min(...c.nodes.map(n => n.z))); })) + 600;
    for (const s of SEEDS) {
      await open(s, `&step=${cities[s].step}&phase=6&view=network`);
      await lab(f => window.__p00b.topView(f), { ...frames[s], size });
      await shot(`p00b-01-seed${s}-network.png`, `seed ${s}, same parameters, final step ${cities[s].step} (${cities[s].status}); road network view, top camera, ${Math.round(size)} m frame centred on the network; dashed lines: 1024 m storage cells`, '#view');
    }
    await shot('p00b-01-statistics.png', `seed 6203 growth statistics panel (real run)`, '#stats');
    out.browser.errors = errors; bcheck('no browser errors', !errors.length, errors.slice(0, 3).join(' | '));
  } finally { await browser?.close(); server.kill(); }
}
await writeFile(recordFile, `${JSON.stringify(out, null, 2)}\n`);
const all = [...out.checks, ...(out.browser?.checks ?? [])];
console.log(`${all.filter(c => c.pass).length} of ${all.length} checks pass. Record: experiments/p00b-road-front/evidence/road-front-growth.json`);
