// A City of Cities — HYBRID-05 Scenario Comparison Lab: verification.
// Node: three complete cities from the same environment (A: K1 without an additional crossing, B: K1 + P1, C: K1 + P2),
// final metrics, the actual land route O → D on the generated RoadGraph (cross-checked with an independent graph),
// unreachable cases, geometry differences (stable ids + coverage), scenario snapshots and deterministic regeneration.
// Browser: capture A / B / C with the real UI, compare (same camera), switch, restore, verify, export → load → Apply,
// edit modes and Apply / Undo / Reset afterwards, timings, screenshots.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-05.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-05.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-05.1'); // HYBRID-05.1: protected set re-recorded (unchanged since HYBRID-05)
const out = { task: 'HYBRID-05 Scenario Comparison Lab', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, contextFor, insert, studyWindow, BASELINE, STUDY } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const { applyBridgeEdits, builderFrom } = await mod('experiments/hybrid-dual-mobility/bridgeEdits.js');
const { canalCenterline, normalizeCanal } = await mod('experiments/hybrid-dual-mobility/canalField.js');
const { proposeCrossings, landGraph } = await mod('experiments/hybrid-dual-mobility/codesign.js');
const { ROUTE_PRESETS } = await mod('experiments/hybrid-dual-mobility/routePlanner.js');
const S = await mod('experiments/hybrid-dual-mobility/scenario.js');
const win = studyWindow();
const K = normalizeCanal({ points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] });
const C1EDIT = { C1: { anchor: { x: 1950, z: 925 } } };

// ---------- Node: proposals (existing solver, worker path), then three complete cities ----------
const net = (cnl, edits) => { const r = generateHybrid({ ...BASELINE, canal: cnl, bridgeEdits: edits, stage: 'pre' }); const c = contextFor(STUDY, cnl); const f = c.terrain.fields; const g = f.grid; const b = builderFrom(r.preEdits, g); const env = { phi: c.exact.phi, router: c.router, fields: f, weights: ROUTE_PRESETS.grid, window: { minX: g.originX - g.size / 2, maxX: g.originX + g.size / 2, minZ: g.originZ - g.size / 2, maxZ: g.originZ + g.size / 2 }, insert }; applyBridgeEdits(b, edits, r.venice, env, { invalid: [], junctions: 0 }); return { b, env, venice: r.venice, c }; };
const after = net(K, C1EDIT); const pr = proposeCrossings({ builder: after.b, env: after.env, centre: canalCenterline(K), venice: after.venice, win });
const P1 = pr.candidates.find(c => c.id === 'P1'); const P2 = pr.candidates.find(c => c.id === 'P2');
const phi = after.c.exact.phi;
const gen = c2 => { const t = Date.now(); const r = generateHybrid({ ...BASELINE, canal: K, bridgeEdits: { ...C1EDIT, ...(c2 ? { C2: { anchor: c2.anchor, target: 'K1' } } : {}) } }); r.exactConflicts = S.exactConflicts(r.render, phi); r.genMs = Date.now() - t; return r; };
const N = { A: gen(null), B: gen(P1), C: gen(P2) };
const routes = Object.fromEntries(Object.entries(N).map(([k, r]) => [k, S.landRoute(r.render)]));
const metrics = Object.fromEntries(Object.entries(N).map(([k, r]) => [k, S.finalMetrics(r, win, routes[k])]));
out.inputs = { worldSeed: STUDY.worldSeed, cell: STUDY.cell, generatorVersion: N.A.input.version, controlPoints: BASELINE.controlPoints, preset: BASELINE.preset, canal: K, unrelatedEdits: C1EDIT, P1: { anchor: P1.anchor, deck: P1.deck }, P2: { anchor: P2.anchor, deck: P2.deck }, access: S.SCENARIO_RULES.access };
out.node = Object.fromEntries(Object.keys(N).map(k => [k, { valid: N[k].valid, signatures: N[k].signatures, geometryHash: S.geometryHash(N[k].render), generationMs: N[k].genMs, metrics: metrics[k], route: (({ points, ...r }) => r)(routes[k]) }]));
const sameEnv = ['A', 'B', 'C'].every(k => J(N[k].input.controlPoints) === J(N.A.input.controlPoints) && N[k].input.preset === N.A.input.preset && J(N[k].input.canal) === J(K) && J(N[k].input.bridgeEdits.C1) === J(C1EDIT.C1) && N[k].input.version === N.A.input.version && N[k].input.worldSeed === N.A.input.worldSeed);
check('N1 · A, B and C are complete valid cities from the same environment, main road, canal K1 and unrelated bridge edit C1; they differ only in the co-design crossing (none / P1 / P2); no water conflict (authoritative field)', N.A.valid && N.B.valid && N.C.valid && sameEnv && !N.A.input.bridgeEdits.C2 && J(N.B.input.bridgeEdits.C2.anchor) === J(P1.anchor) && J(N.C.input.bridgeEdits.C2.anchor) === J(P2.anchor) && ['A', 'B', 'C'].every(k => N[k].exactConflicts.roadSamplesInWater === 0 && N[k].exactConflicts.buildingsInWater === 0 && N[k].validity.geometry.roadCanalCrossings === 0) && new Set(['A', 'B', 'C'].map(k => N[k].signatures.buildings)).size === 3, `P1 anchor ${J(P1.anchor)}, P2 anchor ${J(P2.anchor)}; generation ${N.A.genMs} / ${N.B.genMs} / ${N.C.genMs} ms`);

// Routes: reliability, same access, reachability, independent cross-check, polyline on real edges.
const rel = Object.values(routes).every(r => r.graph.reliable);
const acc = [S.sameAccess(routes.A, routes.B), S.sameAccess(routes.A, routes.C)];
check('N2 · RoadGraph supports reliable routing (every land edge carries generator node ids; edge ends sharing a node coincide) and the same physical access places are compared (same fixed O / D, identical snapped road points)', rel && acc.every(a => a.same), `${J(routes.A.graph)}; O snapped ${J(routes.A.snapped.origin)}, D snapped ${J(routes.A.snapped.destination)}`);
// independent check: coordinate-keyed graph (HYBRID-04 landGraph, its own Dijkstra) from the snapped edge ends
const indep = k => { const r = N[k].render; const G = S.roadGraph(r); const so = S.snapAccess(G, S.SCENARIO_RULES.access[0]); const sd = S.snapAccess(G, S.SCENARIO_RULES.access[1]); const g = landGraph(r.render ? r.render.edges : r.edges, win); const key = p => `${Math.round(p.x * 100)}:${Math.round(p.z * 100)}`; const eo = G.edges[so.edge]; const ed = G.edges[sd.edge]; let best = so.edge === sd.edge ? Math.abs(so.alongM - sd.alongM) : Infinity; for (const [a, da] of [[eo.points[0], so.alongM], [eo.points.at(-1), so.edgeLengthM - so.alongM]]) for (const [b, db] of [[ed.points[0], sd.alongM], [ed.points.at(-1), sd.edgeLengthM - sd.alongM]]) best = Math.min(best, da + g.dist(key(a), key(b)) + db); return Math.round(best * 10) / 10; };
const onEdges = k => { const r = N[k].render; const land = r.edges.filter(e => e.kind === 'road' || e.kind === 'bridgeCandidate'); return routes[k].points.every(p => land.some(e => e.points.some((q, i) => { if (!i) return false; const a = e.points[i - 1]; const dx = q.x - a.x; const dz = q.z - a.z; const L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0; return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < 0.05; }))); };
out.routeCheck = Object.fromEntries(['A', 'B', 'C'].map(k => [k, { networkM: routes[k].networkM, independentM: indep(k), polylineM: routes[k].polylineM, onEdges: onEdges(k), bridgesUsed: routes[k].bridgesUsed }]));
check('N3 · the shortest land route is computed on the actual RoadGraph: equal to an independent coordinate-graph Dijkstra (±0.2 m), the drawn polyline has the same length and lies on generated land edges; bridges and approach roads are included (B, C use C2; A uses no crossing over K1)', ['A', 'B', 'C'].every(k => { const c = out.routeCheck[k]; return routes[k].reachable && Math.abs(c.networkM - c.independentM) <= 0.2 && Math.abs(c.polylineM - c.networkM) <= 0.2 && c.onEdges; }) && !routes.A.bridgesUsed.includes('C2') && routes.B.bridgesUsed.includes('C2') && routes.C.bridgesUsed.includes('C2'), J(out.routeCheck));
// unreachable cases are explicit
const comp2 = N.A.render.edges.find(e => e.kind === 'road' && e.component !== N.A.render.mainComponent); const mid = comp2 ? comp2.points[Math.floor(comp2.points.length / 2)] : null;
const uFar = S.landRoute(N.A.render, [S.SCENARIO_RULES.access[0], { id: 'D', x: 1800, z: 1050 }]); const uComp = mid ? S.landRoute(N.A.render, [S.SCENARIO_RULES.access[0], { id: 'D', x: mid.x, z: mid.z }]) : null;
out.unreachable = { far: { reachable: uFar.reachable, reason: uFar.reason }, otherComponent: uComp ? { at: mid, reachable: uComp.reachable, reason: uComp.reason } : null };
check('N4 · unreachable locations are reported explicitly (an access place far from every land road; a place on another land component), never as a distance', !uFar.reachable && /away/.test(uFar.reason) && (!uComp || (!uComp.reachable && /different land components/.test(uComp.reason))), J(out.unreachable));

// Differences
const dAA = S.geometryDiff(N.A, N.A, win); const dAB = S.geometryDiff(N.A, N.B, win); const dAC = S.geometryDiff(N.A, N.C, win); const dBC = S.geometryDiff(N.B, N.C, win);
out.diffs = { AA: S.diffSummary(dAA), AB: S.diffSummary(dAB), AC: S.diffSummary(dAC), BC: S.diffSummary(dBC), ms: { AB: dAB.ms, AC: dAC.ms, BC: dBC.ms } };
const deckOf = r => r.bridges.find(b => b.id === 'C2').deck; const nearDeck = (pts, deck, m) => pts.every(p => Math.min(Math.hypot(p.x - deck.a.x, p.z - deck.a.z), Math.hypot(p.x - deck.b.x, p.z - deck.b.z)) <= m);
const localAdds = (d, r) => d.road.added.pieces.every(p => nearDeck(p.points, deckOf(r), 30)) && d.bridge.added.pieces.every(p => nearDeck(p.points, deckOf(r), 20));
check('N5 · difference highlights are real changes: identical cities give an empty diff; A → B / A → C add exactly bridge C2 (stable id) and its approach roads next to the deck, remove no road; B → C reports C2 moved; parcels / buildings compared by geometry, not array index', dAA.identical && !dAA.blocks.added.length && J(out.diffs.AB.bridges.added) === J(['C2']) && J(out.diffs.AC.bridges.added) === J(['C2']) && dAB.road.removed.cellM === 0 && dAC.road.removed.cellM === 0 && localAdds(dAB, N.B) && localAdds(dAC, N.C) && out.diffs.BC.bridges.moved.some(m => m.id === 'C2') && !dAB.identical, J({ AB: { bridges: out.diffs.AB.bridges, roadM: out.diffs.AB.roadM, bridgeDeckM: out.diffs.AB.bridgeDeckM }, BC: out.diffs.BC.bridges }));
check('N6 · (updated by HYBRID-05.1) changed parcels / buildings are attributed: with the stable parcel identity no change between A, B and C is an unexplained re-layout (every changed lot is in a new or split block, near changed geometry, or along a changed street / reshaped block); legacy behaviour is diagnosed in verify-hybrid-05-1', ['AB', 'AC', 'BC'].every(k => { const a = out.diffs[k].attribution; return a.parcels.removed.unexplained === 0 && a.parcels.added.unexplained === 0 && a.buildings.removed.unexplained === 0 && a.buildings.added.unexplained === 0; }), J(Object.fromEntries(['AB', 'AC', 'BC'].map(k => [k, { parcels: [out.diffs[k].parcels.removed.cell, out.diffs[k].parcels.added.cell], unexplained: out.diffs[k].attribution.parcels.removed.unexplained, identityOnly: out.diffs[k].attribution.parcels.identityOnly }]))));

// Snapshots: Save State format + scenario block; regenerating the effective input reproduces the same city.
const snap = k => S.scenarioSnapshot({ experiment: 'HYBRID-05', worldSeed: STUDY.worldSeed, controlPoints: N[k].input.controlPoints, preset: N[k].input.preset, bridgeEdits: N[k].input.bridgeEdits, canal: N[k].input.canal }, N[k], { id: k, label: k, route: routes[k], win });
const sB = snap('B'); const rB = generateHybrid({ controlPoints: sB.controlPoints, preset: sB.preset, bridgeEdits: sB.bridgeEdits, canal: sB.canal, refine: sB.scenario.effectiveInput.refine, exactWater: sB.scenario.effectiveInput.exactWater });
check('N7 · scenario snapshot = Save State fields (controlPoints, preset, bridgeEdits, canal) + scenario block (effective input, generator version, signatures, geometry hash, final metrics, route); regenerating it gives the same signatures and geometry hash', ['controlPoints', 'preset', 'bridgeEdits', 'canal'].every(f => f in sB) && sB.scenario.generatorVersion === N.B.input.version && J(rB.signatures) === J(sB.scenario.signatures) && S.geometryHash(rB.render) === sB.scenario.geometryHash, `hash ${sB.scenario.geometryHash}`);

// Protected files.
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · Twin World, film, shared generators, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-05)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4271; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.browser = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const ctxOpts = { viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2, acceptDownloads: true };
  const page = await (await browser.newContext(ctxOpts)).newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, canal: window.__hybrid.canal, proposals: window.__hybrid.proposals, applyEnabled: window.__hybrid.applyEnabled, edits: window.__hybrid.edits, scenarios: window.__hybrid.scenarios, compare: window.__hybrid.compare, mode: window.__hybrid.mode, timing: window.__hybrid.timing, status: window.__hybrid.status, switchTiming: window.__hybrid.switchTiming }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const shot = async (name, caption, el = null) => { const p = path.join(shots, name); if (el) await page.locator(el).screenshot({ path: p }); else await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-05, world seed 6202, cell (2, 1), canal K1 ${J(K.points)}, C1 at (1950, 925), access O (2030, 1184) / D (2030, 1244); ${caption}` }; };
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty && !h.proposals.inflight; }, null, { timeout: 90000, polling: 25 });
  const dragTo = async (from, to, steps = 14) => { const a = await scr(from); const b = await scr(to); await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= steps; i += 1) { await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await page.waitForTimeout(16); } await page.mouse.up(); await settled(); await page.waitForTimeout(60); };
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 90000, polling: 25 }); const k = await page.evaluate(() => window.__hybrid.draftKey); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(key => window.__hybrid.ready && JSON.stringify([window.__hybrid.applied.input.controlPoints.map(p => [p.x, p.z]), window.__hybrid.applied.input.preset, window.__hybrid.applied.input.bridgeEdits, window.__hybrid.applied.input.canal ? window.__hybrid.applied.input.canal.points.map(p => [p.x, p.z]) : null]) === key, k, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); return Date.now() - t; };
  const save = async () => { const n = (await hy()).scenarios.length; const t = Date.now(); await page.click('#scSave'); await page.waitForFunction(m => window.__hybrid.scenarios.length > m, n, { timeout: 30000, polling: 20 }); return Date.now() - t; };
  // Scenario setup with the real UI: C1, canal K1 by dragging, propose, select on the map.
  await page.evaluate(() => window.__hybrid.loadState({ controlPoints: window.__hybrid.applied.input.controlPoints, preset: 'grid', bridgeEdits: { C1: { anchor: { x: 1950, z: 925 } } } })); await settled(); await applyNow();
  await page.click('#modeCanal'); await page.waitForTimeout(120);
  const def = await page.evaluate(() => window.__hybrid.defaultCanal); await dragTo(def.points[2], K.points[2]); const d1 = (await hy()).canal.draft; await dragTo(d1.points[1], K.points[1]);
  await applyNow(); const capA = await save();
  await page.click('#proposeBtn'); await page.waitForFunction(() => window.__hybrid.proposals.result && !window.__hybrid.proposals.inflight, null, { timeout: 90000, polling: 25 });
  const clickLabel = async c => { const m = await scr(c.centre); await page.mouse.click(m.x, m.y - 16); await settled(); };
  await clickLabel(P1); await applyNow(); const capB = await save();
  await clickLabel(P2); await applyNow(); const capC = await save();
  const s1 = await hy(); const sc = Object.fromEntries(s1.scenarios.map(x => [x.id, x]));
  out.browser.scenarios = s1.scenarios.map(x => ({ id: x.id, label: x.label, proposal: x.proposal, signatures: x.signatures, geometryHash: x.geometryHash, route: x.route, captureMs: x.captureMs }));
  const eq = k => J(sc[k].signatures) === J(N[k].signatures) && sc[k].geometryHash === out.node[k].geometryHash;
  check('B1 · A, B and C captured with the real UI (Save scenario after each Apply) as complete valid cities = Node (signatures and geometry hash); labels name the selected proposal; capturing did not change the applied city or the draft', ['A', 'B', 'C'].every(eq) && sc.B.proposal?.id === 'P1' && sc.C.proposal?.id === 'P2' && !sc.A.proposal && J(s1.applied.signatures) === J(N.C.signatures) && s1.edits.C2 && J(s1.edits.C2.anchor) === J(P2.anchor), `labels ${J(s1.scenarios.map(x => `${x.id}: ${x.label}`))}; capture ${capA} / ${capB} / ${capC} ms`);
  const pm = k => sc[k].metrics; const nm = k => metrics[k];
  check('B2 · final metrics in the page = Node for every scenario (same definitions and boundaries: water area, land-road length, components, bridges, blocks, parcels, buildings, route, conflicts)', ['A', 'B', 'C'].every(k => J(pm(k)) === J(nm(k))), J(Object.fromEntries(['A', 'B', 'C'].map(k => [k, { roads: pm(k).landRoadM, bridges: pm(k).bridges, blocks: pm(k).blocks, parcels: pm(k).parcels, buildings: pm(k).buildings, route: pm(k).route?.networkM }]))));
  // Compare mode: same camera, switching, differences.
  await page.click('#scCompare'); await page.waitForTimeout(150);
  const views = []; const shownSigs = [];
  for (const [shown, ref] of [['A', null], ['B', 'A'], ['C', 'A'], ['C', 'B']]) { await page.evaluate(([s, r]) => { window.__hybrid.showScenario(s); window.__hybrid.setReference(r); }, [shown, ref]); await page.waitForTimeout(120); const h = await hy(); views.push(h.compare.view); shownSigs.push(h.compare.shown); if (shown === 'A') await shot('hybrid-05-a-compare.png', 'Compare · scenario A (K1, no additional crossing) with its land route O → D (teal)'); if (shown === 'B') await shot('hybrid-05-b-vs-a-compare.png', 'Compare · B (P1) against A: green = only in B (bridge C2, approach roads, re-laid buildings), red = only in A; teal = route in B, grey dashed = route in A'); if (shown === 'C' && ref === 'A') await shot('hybrid-05-c-vs-a-compare.png', 'Compare · C (P2) against A, same camera'); }
  const sCmp = await hy();
  check('B3 · comparison views use identical coordinates and scale for every scenario (same camera); switching shows the requested scenario', views.every(v => J(v) === J(views[0])) && J(shownSigs) === J(['A', 'B', 'C', 'C']) && sCmp.mode === 'compare', J(views[0]));
  const cs = sCmp.compare.summary;
  check('B4 · page difference C → B = Node (bridges by stable id, added / removed road and deck length, changed blocks, parcels, buildings)', J(cs) === J(out.diffs.BC), J({ bridges: cs?.bridges, roadM: cs?.roadM }));
  // route comparison view (C against B), whole cell framing check, metrics panel
  await page.evaluate(() => { window.__hybrid.showScenario('C'); window.__hybrid.setReference('B'); }); await page.waitForTimeout(120);
  await shot('hybrid-05-routes-c-vs-b-compare.png', `Compare · same O / D: route in C (teal, ${routes.C.networkM} m) against route in B (grey dashed, ${routes.B.networkM} m); A: ${routes.A.networkM} m without a crossing over K1`);
  await shot('hybrid-05-metrics-debug.png', 'Scenario panel: final metrics of A / B / C (study = 512 m research area, cell = 1024 m generated cell) and the differences C against B', '#scMetrics');
  await page.click('#scFrameCell'); await page.waitForTimeout(200); const vCell = (await hy()).compare.view; await page.click('#scFrameStudy'); await page.waitForTimeout(200); const vStudy = (await hy()).compare.view;
  const frameOf = v => ({ minX: v.vx0, minZ: v.vz0, spanM: Math.round(v.size / v.scale) });
  check('B5 · the 512 m research area and the 1024 m cell stay distinct (frame toggle changes only the view: study frame 560 m around the 512 m area, cell frame 1048 m around the 1024 m cell; metric boundaries labelled in the table)', vCell.framing === 'cell' && vStudy.framing === 'study' && J(frameOf(vStudy)) === J(frameOf(views[0])) && frameOf(vCell).spanM === 1048 && frameOf(vStudy).spanM === 560, J({ study: frameOf(vStudy), cell: frameOf(vCell) }));
  // Switching performance (stored results, cached differences)
  for (let i = 0; i < 6; i += 1) await page.evaluate(id => window.__hybrid.showScenario(id), ['A', 'B', 'C'][i % 3]);
  const sw = (await hy()).switchTiming;
  // Restore B (stored result): applied = B, draft = B's input, Apply disabled; Undo returns to C; Verify regenerates A.
  await page.evaluate(() => window.__hybrid.restoreScenario('B')); await page.waitForTimeout(250); const sR = await hy();
  await shot('hybrid-05-restore-after.png', 'Scenario B restored as the applied city (stored, validated result) in View mode; Undo returns to C');
  await page.click('#undo'); await page.waitForTimeout(250); const sU = await hy();
  const tV = Date.now(); await page.evaluate(() => window.__hybrid.verifyScenario('A')); await page.waitForFunction(() => window.__hybrid.scenarios.find(s => s.id === 'A').verified && !window.__hybrid.scenarios.find(s => s.id === 'A').verified.pending, null, { timeout: 120000, polling: 50 }); const verifyMs = Date.now() - tV; const sV = (await hy()).scenarios.find(s => s.id === 'A');
  check('B6 · restoring a scenario reproduces the same city (B: applied signatures = B, draft = B\'s input, nothing to Apply); Undo returns to C; Verify regenerates A from its saved input: identical signatures and geometry hash', J(sR.applied.signatures) === J(N.B.signatures) && J(sR.edits) === J(N.B.input.bridgeEdits) && !sR.applyEnabled && sR.mode === 'view' && J(sU.applied.signatures) === J(N.C.signatures) && sV.verified.same, `verify ${verifyMs} ms`);
  // Export B → new page → Load state → Apply → reproduced exactly and kept as scenario
  const snapB = await page.evaluate(() => window.__hybrid.exportScenario('B'));
  const dl = page.waitForEvent('download'); await page.evaluate(() => document.querySelector('#scList .sc[data-id="B"] button[data-a="export"]').click()); const file = await dl; const fileJson = JSON.parse(await readFile(await file.path(), 'utf8'));
  const p2 = await (await browser.newContext(ctxOpts)).newPage(); p2.on('pageerror', e => errors.push(e.message)); p2.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p2.goto(url); await p2.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  await p2.evaluate(s => window.__hybrid.loadState(s), fileJson); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight && !window.__hybrid.bridgePreview.dirty, null, { timeout: 120000, polling: 25 });
  const tL = Date.now(); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.compare.lastLoad, null, { timeout: 300000, polling: 50 }); const loadMs = Date.now() - tL; const sL = await p2.evaluate(() => ({ lastLoad: window.__hybrid.compare.lastLoad, scenarios: window.__hybrid.scenarios, applied: window.__hybrid.applied }));
  await p2.close();
  check('B7 · saved states load again: the exported scenario file (Save State format) loads in a new page; Apply regenerates it and it matches the saved signatures and geometry hash exactly; it is kept as scenario B', J(fileJson) === J(snapB) && fileJson.experiment === 'HYBRID-05' && sL.lastLoad.same && sL.scenarios.length === 1 && sL.scenarios[0].id === 'B' && J(sL.applied.signatures) === J(N.B.signatures), `load + Apply ${loadMs} ms`);
  // Edit modes still work afterwards, then Apply / Undo / Reset.
  await page.click('#modeEdit'); await page.waitForTimeout(150); const pts = (await hy()).applied.input.controlPoints; await dragTo(pts[1], { x: pts[1].x + 16, z: pts[1].z - 12 }, 8); const sE = await page.evaluate(() => window.__hybrid.preview);
  await page.click('#modeBridges'); await page.waitForTimeout(200); const reg = (await hy()).applied.bridges.find(b => b.id.startsWith('V') && b.enabled); const m = await scr({ x: (reg.deck.a.x + reg.deck.b.x) / 2, z: (reg.deck.a.z + reg.deck.b.z) / 2 }); await page.mouse.click(m.x, m.y); await page.waitForTimeout(150); const selB = await page.evaluate(() => window.__hybrid.selected);
  await page.click('#modeCanal'); await page.waitForTimeout(150); const kc = (await hy()).canal.draft; await dragTo(kc.points[2], { x: kc.points[2].x + 10, z: kc.points[2].z + 4 }, 6); const sK = await hy();
  const applyEdit = await applyNow(); const sAE = await hy();
  await page.click('#undo'); await page.waitForTimeout(250); const sUE = await hy();
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal && !Object.keys(window.__hybrid.applied.input.bridgeEdits ?? {}).length, null, { timeout: 300000, polling: 50 }); const sRe = await hy();
  check('B8 · Edit Roads, Edit Bridges and Edit Canal still work after comparing (road point dragged → valid preview; a bridge selected; K2 dragged → valid canal preview); Apply / Undo / Reset stay valid; saved scenarios are kept', sE.valid && selB === reg.id && sK.canal.preview?.valid && J(sAE.applied.input.canal) === J(sK.canal.draft) && J(sUE.applied.signatures) === J(N.C.signatures) && !sRe.applied.input.canal && sRe.scenarios.length === 3, `apply ${applyEdit} ms`);
  const t = sRe.timing; out.browser = { ...out.browser, captureMs: { A: capA, B: capB, C: capC }, scenarioCaptureMs: s1.scenarios.map(x => x.captureMs), switchMs: sw, verifyMs, loadAndApplyMs: loadMs, applyAfterEditsMs: applyEdit, applies: t.applies.map(a => a.ms), maxDragFrameMs: t.maxDragFrameMs, diffMs: out.diffs.ms };
  check('B9 · performance: scenario switching uses stored results and cached differences (≤ 50 ms, no regeneration); capture ≤ 200 ms; Apply in the HYBRID-04 range (≤ 4 s); drag frames ≤ 50 ms (no route computation while dragging)', sw.length >= 6 && Math.max(...sw) <= 50 && s1.scenarios.every(x => x.captureMs <= 200) && t.applies.slice(1).every(a => a.ms < 4000) && t.maxDragFrameMs < 50, J({ switchMs: sw, capture: s1.scenarios.map(x => x.captureMs), maxDragFrameMs: t.maxDragFrameMs, applies: t.applies.map(a => a.ms) }));
  check('B10 · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
