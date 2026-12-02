// A City of Cities — HYBRID-04 Water–Road Co-Design: verification.
// Node: canal diagnosis on the real draft network, crossing proposals (legal, real nodes, distinct, none invented),
// selection = Apply, outcome comparison A / B / C (full generation), designer bridges never overwritten, bound-crossing
// rejection, determinism. Browser: canal edit → propose → select on the map → Apply → alternative → keep without crossing,
// stale proposals, Undo / Reset, timings, screenshots. Usage: node --max-old-space-size=8192 scripts/verify-hybrid-04.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-04.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-04');
const out = { task: 'HYBRID-04 Water–Road Co-Design', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, contextFor, insert, studyWindow, BASELINE, STUDY } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const { applyBridgeEdits, builderFrom } = await mod('experiments/hybrid-dual-mobility/bridgeEdits.js');
const { canalCenterline, canalPhi, normalizeCanal } = await mod('experiments/hybrid-dual-mobility/canalField.js');
const { diagnoseCanal, proposeCrossings, landGraph } = await mod('experiments/hybrid-dual-mobility/codesign.js');
const { ROUTE_PRESETS } = await mod('experiments/hybrid-dual-mobility/routePlanner.js');
const CG = await mod('experiments/hybrid-core/continuousGeometry.js');
const win = studyWindow();
const K = normalizeCanal({ points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] });
const C1EDIT = { C1: { anchor: { x: 1950, z: 925 } } };
const sum = o => Object.values(o ?? {}).reduce((s, v) => s + v, 0);

// ---------- Node: the worker path (draft networks with / without the canal + the same functions) ----------
const net = (cnl, edits) => { const r = generateHybrid({ ...BASELINE, canal: cnl, bridgeEdits: edits, stage: 'pre' }); const c = contextFor(STUDY, cnl); const f = c.terrain.fields; const g = f.grid; const b = builderFrom(r.preEdits, g); const env = { phi: c.exact.phi, router: c.router, fields: f, weights: ROUTE_PRESETS.grid, window: { minX: g.originX - g.size / 2, maxX: g.originX + g.size / 2, minZ: g.originZ - g.size / 2, maxZ: g.originZ + g.size / 2 }, insert }; applyBridgeEdits(b, edits, r.venice, env, { invalid: [], junctions: 0 }); return { b, env, venice: r.venice, c }; };
const tN = Date.now(); const after = net(K, C1EDIT); const before = net(null, C1EDIT); const centre = canalCenterline(K); const phiK = canalPhi(centre); out.nodeNetworksMs = Date.now() - tN;
const t1 = Date.now(); const dg = diagnoseCanal({ before: [...before.b.edges.values()], after: [...after.b.edges.values()], phiK, phi: after.c.exact.phi, edits: C1EDIT, win }); const t2 = Date.now();
const pr = proposeCrossings({ builder: after.b, env: after.env, centre, venice: after.venice, win }); const t3 = Date.now();
out.diagnosis = { ...dg, shoreEnds: dg.shoreEnds.length }; out.proposals = pr.candidates.map(({ connectors, ...c }) => c); out.proposalMs = { diagnosis: t2 - t1, proposals: t3 - t2 };
check('D1 · canal diagnosis on the real draft network and authoritative water: roads cut by the new water, dead ends at the new shore, components, reachable road length, bridges still valid, designer overrides', dg.roadsCutByWater.edges > 0 && dg.deadEndsAtNewShore >= 0 && dg.bridges.valid === dg.bridges.total && dg.overrides.some(o => o.id === 'C1' && !o.needsReconciliation), J(out.diagnosis));
const deg = new Map(); { const g = landGraph([...after.b.edges.values()], win); for (const [n, l] of g.nodes) deg.set(n, l.length); }
const legal = pr.candidates.every(c => { const P = after.c.exact.phi; const a = c.deck.a; const b = c.deck.b; const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; return P(a.x, a.z) >= 1 - 1e-6 && P(b.x, b.z) >= 1 - 1e-6 && P(m.x, m.z) < 0 && c.spanM <= 80 && c.targets.length === 2 && c.detourSavedM > 0; });
const apart = pr.candidates.every((c, i) => pr.candidates.every((d, j) => i === j || Math.hypot(c.centre.x - d.centre.x, c.centre.z - d.centre.z) >= 30));
check('D2 · proposals come only from the existing solver: at least 2 distinct legal crossings over K1 (landings ≥ 1 m from the true water, deck over water, span ≤ 80 m, two real road connections, detour shortened); nothing applied yet', pr.candidates.length >= 2 && legal && apart, J(pr.candidates.map(c => `${c.id} at ${c.alongM} m: span ${c.spanM} m, +${c.addedRoadM} m road, detour ${c.detourWithoutBridgeM} → ${c.spanM} m`)));
// Outcomes (full generation): A no crossing, B nearest the Manhattan grid, C alternative (largest detour saving among the rest).
const A = generateHybrid({ ...BASELINE, canal: K, bridgeEdits: C1EDIT });
const gridEdges = A.render.edges.filter(e => e.origin === 'grid' && e.kind === 'road');
const dGrid = c => Math.min(...gridEdges.flatMap(e => e.points.map(p => Math.hypot(p.x - c.centre.x, p.z - c.centre.z))));
const sorted = [...pr.candidates].sort((x, y) => dGrid(x) - dGrid(y)); const PB = sorted[0]; const PC = [...pr.candidates].filter(c => c !== PB).sort((x, y) => y.detourSavedM - x.detourSavedM)[0];
const runSel = p => generateHybrid({ ...BASELINE, canal: K, bridgeEdits: { ...C1EDIT, C2: { anchor: p.anchor, target: 'K1' } } });
const B = runSel(PB); const C = runSel(PC); const phi = after.c.exact.phi;
const exact = r => { let road = 0; let bld = 0; for (const e of r.render.edges) { if (e.kind !== 'road') continue; for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let s = 0; s <= st; s += 1) if (phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) road += 1; } } for (const b of r.render.buildings) if (CG.footprintTouches(b.polygon, phi)) bld += 1; return { road, bld }; };
const meas = (r, p) => { const g = landGraph(r.render.edges, win); const deck = r.render.edges.find(e => e.tag?.bridge === 'C2'); const k = q => `${Math.round(q.x * 100)}:${Math.round(q.z * 100)}`; return { proposal: p?.id ?? null, components: r.validity.landNetwork.components, reachableRoadM: g.reachableM, bridges: r.validity.bridges.total, blocks: r.metrics.blocks, parcels: r.metrics.parcels, buildings: r.metrics.buildings, roadCanalCrossings: r.validity.geometry.roadCanalCrossings, ...(() => { const x = exact(r); return { roadSamplesInWater: x.road, buildingsTouchingWater: x.bld }; })(), roadsInBuildings: sum(r.validity.roadSamplesInsideBuildings), refused: r.validity.invalidConnections.length, crossingDeck: deck ? { a: deck.points[0], b: deck.points.at(-1) } : null, detourAcrossM: deck ? Math.round(g.dist(k(deck.points[0]), k(deck.points.at(-1)), null)) : null, ms: r.ms.total, signature: r.signatures.buildings }; };
out.outcomes = { A: meas(A), B: meas(B, PB), C: meas(C, PC) };
check('D3 · selection = Apply: the applied crossing is exactly the proposed deck (B and C), joined to the road graph, the city valid', B.valid && C.valid && J(out.outcomes.B.crossingDeck) === J({ a: { x: PB.deck.a.x, z: PB.deck.a.z }, b: { x: PB.deck.b.x, z: PB.deck.b.z } }) && J(out.outcomes.C.crossingDeck) === J({ a: { x: PC.deck.a.x, z: PC.deck.a.z }, b: { x: PC.deck.b.x, z: PC.deck.b.z } }), `B = ${PB.id} (${Math.round(dGrid(PB))} m from the grid), C = ${PC.id} (detour −${PC.detourSavedM} m)`);
check('D4 · outcomes: different bridge locations give different valid cities; no road / building water conflict, no road in a building, no refused crossing, water network unchanged', ['A', 'B', 'C'].every(k => { const o = out.outcomes[k]; return o.roadCanalCrossings === 0 && o.roadSamplesInWater === 0 && o.buildingsTouchingWater === 0 && o.roadsInBuildings === 0 && o.refused === 0; }) && new Set(['A', 'B', 'C'].map(k => out.outcomes[k].signature)).size === 3 && [A, B, C].every(r => r.validity.waterNetwork.components === 1 && r.validity.landWaterSharedNodes === 0), J(Object.fromEntries(Object.entries(out.outcomes).map(([k, v]) => [k, `${v.bridges} bridges, comp ${v.components}, reach ${v.reachableRoadM} m, blocks ${v.blocks}, parcels ${v.parcels}, buildings ${v.buildings}`]))));
const c1A = A.bridges.find(b => b.id === 'C1'); const c1B = B.bridges.find(b => b.id === 'C1');
const removed = generateHybrid({ ...BASELINE, bridgeEdits: { ...C1EDIT, C2: { anchor: PB.anchor, target: 'K1' } } });
check('D5 · designer bridges are never overwritten: the selection uses the co-design slot C2 only (C1 unchanged); removing K1 while C2 is bound is rejected explicitly', J(c1A.deck) === J(c1B.deck) && !removed.valid && /bound to canal K1/.test(removed.reasons[0]), removed.reasons?.[0]);
const B2 = runSel(PB);
check('D6 · determinism: the same canal and selection give identical signatures and geometry', J(B2.signatures) === J(B.signatures) && J(B2.render) === J(B.render), J(B.signatures));

// Protected files.
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · Twin World, film, shared generators, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-04)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4270; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.browser = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, canal: window.__hybrid.canal, proposals: window.__hybrid.proposals, applyEnabled: window.__hybrid.applyEnabled, edits: window.__hybrid.edits, bp: window.__hybrid.bridgePreview, ptiming: window.__hybrid.proposalTiming, timing: window.__hybrid.timing }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-04, world seed 6202, cell (2, 1), canal K1 ${J(K.points)}, designer crossing C1 at (1950, 925), same camera (study-area view); ${caption}` }; };
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty && !h.proposals.inflight; }, null, { timeout: 90000, polling: 25 });
  const dragTo = async (from, to, steps = 14) => { const a = await scr(from); const b = await scr(to); await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= steps; i += 1) { await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await page.waitForTimeout(16); } await page.mouse.up(); await settled(); await page.waitForTimeout(60); };
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 90000, polling: 25 }); const k = await page.evaluate(() => window.__hybrid.draftKey); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(key => window.__hybrid.ready && JSON.stringify([window.__hybrid.applied.input.controlPoints.map(p => [p.x, p.z]), window.__hybrid.applied.input.preset, window.__hybrid.applied.input.bridgeEdits, window.__hybrid.applied.input.canal ? window.__hybrid.applied.input.canal.points.map(p => [p.x, p.z]) : null]) === key, k, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); return Date.now() - t; };
  const eqNode = (a, n) => ['blocks', 'parcels', 'buildings'].every(k => a.signatures[k] === n.signatures[k]);
  // C1 exists in this scenario (a designer crossing that must survive).
  await page.evaluate(() => window.__hybrid.loadState({ controlPoints: window.__hybrid.applied.input.controlPoints, preset: 'grid', bridgeEdits: { C1: { anchor: { x: 1950, z: 925 } } } })); await settled(); await applyNow();
  // Canal edit with real drags.
  await page.click('#modeCanal'); await page.waitForTimeout(120);
  const def = await page.evaluate(() => window.__hybrid.defaultCanal); await dragTo(def.points[2], K.points[2]); const d1 = (await hy()).canal.draft; await dragTo(d1.points[1], K.points[1]);
  const applyCanal = await applyNow(); const sA = await hy();
  check('B1 · canal edit applied on the map (K1 dragged), city = Node A (no additional crossing)', J(sA.canal.applied) === J(K) && eqNode(sA.applied, A), `${applyCanal} ms`);
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-04-a-no-crossing-after.png', 'A · K1 applied, no additional crossing'); await page.click('#modeCanal');
  // Propose.
  const tP = Date.now(); await page.click('#proposeBtn'); await page.waitForFunction(() => window.__hybrid.proposals.result && !window.__hybrid.proposals.inflight, null, { timeout: 90000, polling: 25 }); const proposeMs = Date.now() - tP; const sP = await hy();
  await shot('hybrid-04-proposals-debug.png', `crossing proposals over K1 (P1–P${sP.proposals.result.candidates.length}) with diagnosis; nothing applied`);
  const pageCands = sP.proposals.result.candidates;
  check('B2 · Propose crossings returns the same legal proposals as Node for the current draft (reply tied to the draft), shown on the map; nothing applied', sP.proposals.current && J(pageCands.map(c => [c.id, c.deck])) === J(pr.candidates.map(c => [c.id, c.deck])) && sP.applied.signatures.buildings === sA.applied.signatures.buildings, `${proposeMs} ms; ${pageCands.length} proposals`);
  // Select B on the map (click its label), preview, Apply.
  const clickLabel = async c => { const m = await scr(c.centre); await page.mouse.click(m.x, m.y - 16); await settled(); };
  await clickLabel(PB); const sS = await hy();
  await shot('hybrid-04-selected-debug.png', `${PB.id} selected on the map (teal deck): draft preview of the crossing before Apply`);
  check('B3 · selecting a proposal on the map makes it the co-design crossing C2 of the draft, validated by the bridge preview; C1 untouched', sS.proposals.selected === PB.id && J(sS.edits.C2) === J({ anchor: PB.anchor, target: 'K1' }) && J(sS.edits.C1) === J(C1EDIT.C1) && sS.bp.current && sS.bp.result?.results?.C2?.valid, J(sS.edits.C2));
  const applyB = await applyNow(); const sB = await hy();
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-04-b-grid-crossing-after.png', `B · ${PB.id} applied (crossing nearest the Manhattan grid)`); await page.click('#modeCanal');
  await clickLabel(PC); const applyC = await applyNow(); const sC = await hy();
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-04-c-alternative-after.png', `C · ${PC.id} applied (alternative: largest detour saving)`); await page.click('#modeCanal');
  check('B4 · Apply regenerates the city for each selection (B, C = Node); a different bridge gives a different city', eqNode(sB.applied, B) && eqNode(sC.applied, C) && sB.applied.signatures.buildings !== sC.applied.signatures.buildings, `apply B ${applyB} ms, C ${applyC} ms`);
  await page.click('.prop[data-id="none"]'); await settled(); const applyNone = await applyNow(); const sN = await hy();
  check('B5 · "Keep K1 without a crossing" removes the co-design crossing and Apply returns exactly to A', !sN.edits.C2 && J(sN.applied.signatures) === J(sA.applied.signatures), `${applyNone} ms`);
  // Stale proposals after a canal change.
  const cur = (await hy()).canal.draft; await dragTo(cur.points[2], { x: 1875, z: 1232 }, 8); const sSt = await hy();
  check('B6 · proposals are tied to a draft version: after moving K2 they are marked stale and can no longer be selected', !sSt.proposals.current, `proposal key current: ${sSt.proposals.current}`);
  await page.evaluate(() => window.__hybrid.chooseProposal('P1')); const sSt2 = await hy();
  check('B7 · a stale proposal cannot be chosen (no edit added)', !sSt2.edits.C2, J(sSt2.edits));
  await page.click('#undo'); await page.waitForTimeout(250); const sU = await hy();
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal && !Object.keys(window.__hybrid.applied.input.bridgeEdits ?? {}).length, null, { timeout: 300000, polling: 50 }); const sR = await hy();
  check('B8 · Undo restores the previous applied state (C), Reset restores the original city', J(sU.applied.signatures) === J(sC.applied.signatures) && !sR.applied.input.canal, '');
  const pt = sR.ptiming; out.browser = { proposeMs, proposalsRoundTrip: pt.map(t => t.roundTrip), proposalsWorker: pt.map(t => t.worker), applies: { canal: applyCanal, B: applyB, C: applyC, none: applyNone }, maxDragFrameMs: sR.timing.maxDragFrameMs };
  check('B9 · performance: proposals (diagnosis + solver + graph metrics) and Apply measured; Apply within the HYBRID-03 range (≤ 4 s), no frame stall', [applyB, applyC, applyNone].every(ms => ms < 4000) && sR.timing.maxDragFrameMs < 50 && proposeMs < 5000, J(out.browser));
  check('B10 · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
