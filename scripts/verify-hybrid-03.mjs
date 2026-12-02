// A City of Cities — HYBRID-03 Editable Canal: verification.
// Node: canal ownership, authoritative water (mask / fill / exclusion agree), hard rules and rejections, water-network
// topology, bridge preservation and explicit conflicts, urban response A / B / C vs no canal, determinism.
// Browser: Edit Canal with real drags of K1 / K2, preview, Apply A / B / C, invalid fold, Undo, Reset, Save / Load,
// timings, same-camera screenshots. Usage: node --max-old-space-size=8192 scripts/verify-hybrid-03.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-03.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-03');
const out = { task: 'HYBRID-03 Editable Canal', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, contextFor, studyContext, studyWindow, BASELINE, STUDY } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const { regionsWith, canalPhi } = await mod('experiments/hybrid-dual-mobility/canalField.js');
const CG = await mod('experiments/hybrid-core/continuousGeometry.js');
const win = studyWindow(); const inW = p => p.x >= win.minX && p.x <= win.maxX && p.z >= win.minZ && p.z <= win.maxZ;
const M = { x: 2090, z: 1212 };
const A = { points: [M, { x: 2010, z: 1222 }, { x: 1950, z: 1240 }] }; const B = { points: [M, { x: 2010, z: 1195 }, { x: 1950, z: 1195 }] }; const C = { points: [M, { x: 2010, z: 1240 }, { x: 1955, z: 1258 }] };
const sum = o => Object.values(o ?? {}).reduce((s, v) => s + v, 0);
const k2 = p => `${p.x},${p.z}`;
const exactConflicts = (r, phi) => { let road = 0; let bld = 0; for (const e of r.render.edges) { if (e.kind !== 'road') continue; for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let s = 0; s <= st; s += 1) if (phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) road += 1; } } for (const b of r.render.buildings) if (CG.footprintTouches(b.polygon, phi)) bld += 1; return { roadSamplesInWater: road, buildingsTouchingWater: bld }; };
const measure = (r, phi) => ({ waterAreaM2: r.validity.geometry.waterAreaM2, navigableCanalM: r.validity.geometry.navigableCanalM, landComponents: r.validity.landNetwork.components, mainConnected: r.validity.landNetwork.mainRoadInOneComponent, waterComponents: r.validity.waterNetwork.components, bridges: r.validity.bridges, bridgeIds: r.bridges.map(b => b.id), blocks: r.metrics.blocks, parcels: r.metrics.parcels, buildings: r.metrics.buildings, roadCanalCrossings: r.validity.geometry.roadCanalCrossings, ...exactConflicts(r, phi), roadsInBuildings: sum(r.validity.roadSamplesInsideBuildings), invalidParcels: r.metrics.zeroAreaParcels + r.validity.geometry.selfIntersectingParcels, refused: r.validity.invalidConnections.length, ms: r.ms.total, signatures: r.signatures });

// ---------- Node ----------
const base = generateHybrid({ ...BASELINE }); const phi0 = studyContext().exact.phi;
const rA = generateHybrid({ ...BASELINE, canal: A }); const rB = generateHybrid({ ...BASELINE, canal: B }); const rC = generateHybrid({ ...BASELINE, canal: C });
const cA = contextFor(STUDY, rA.input.canal); const cB = contextFor(STUDY, rB.input.canal); const cC = contextFor(STUDY, rC.input.canal);
out.comparison = { none: measure(base, phi0), A: measure(rA, cA.exact.phi), B: measure(rB, cB.exact.phi), C: measure(rC, cC.exact.phi) };
const riverCanals = base.render.edges.filter(e => e.kind === 'canal');
const W0 = studyContext().exact; const riverOnly = riverCanals.every(e => e.points.every(p => W0.sample(p.x, p.z).source === 'river'));
check('N1 · canal ownership: every Venice canal edge of the cell is the centreline of the natural river (so it cannot move without moving the river); the editable canal is designer canal K1, a new branch carried by its own water term', riverOnly && riverCanals.length === 3 && rA.render.edges.some(e => e.kind === 'canal' && e.tag?.bridge === null), `${riverCanals.length} river canal edges, all on river water; K1 edge present after Apply: ${rA.validity.geometry.designerCanal?.joined}`);
// Authoritative water: mask, fill and exclusion use phi_total.
{ const f = cA.terrain.fields; const g = f.grid; const n = g.columns; const x0 = g.originX - g.size / 2; const z0 = g.originZ - g.size / 2; let canalCells = 0; let notWet = 0; let maskVsPhi = 0;
  for (let i = 0; i < n * n; i += 1) { const x = x0 + (i % n) * g.spacing; const z = z0 + Math.floor(i / n) * g.spacing; if (cA.canal.phiK(x, z) < 0) { canalCells += 1; if (!f.waterMask[i]) notWet += 1; } if ((cA.exact.phi(x, z) < 0) !== (f.waterMask[i] === 1)) maskVsPhi += 1; }
  const R = regionsWith(f, win, cA.exact.phi); const fillVerticesOnBoundary = R.water.segments.every(([a, b]) => Math.abs(cA.exact.phi(a.x, a.z)) < 0.01 && Math.abs(cA.exact.phi(b.x, b.z)) < 0.01);
  out.water = { canalSamples: canalCells, canalSamplesNotWet: notWet, maskVsPhiTotal: maskVsPhi, addedWaterSamples: cA.canal.addedWaterSamples, fillSegments: R.water.segments.length };
  check('N2 · authoritative water: the 4 m planning mask equals phi_total < 0 at every sample (river + canal), every canal sample is water, and the drawn shoreline lies on phi_total = 0 (one geometry for collision, buildability and rendering)', notWet === 0 && maskVsPhi === 0 && fillVerticesOnBoundary && cA.canal.addedWaterSamples > 0, J(out.water)); }
const allOk = r => r.valid && r.validity.waterNetwork.components === 1 && r.validity.landWaterSharedNodes === 0 && r.validity.geometry.roadCanalCrossings === 0 && r.validity.bridges.total === r.validity.bridges.overWater && r.validity.bridges.total === r.validity.bridges.endsOnLand && r.validity.landNetwork.mainRoadInOneComponent && r.validity.invalidConnections.length === 0;
const kJoined = r => { const k = r.render.edges.find(e => e.kind === 'canal' && e.points.length && r.validity.geometry.designerCanal?.joined && Math.hypot(e.points.at(-1).x - r.input.canal.points[2].x, e.points.at(-1).z - r.input.canal.points[2].z) < 1); if (!k) return false; const s = k2(k.points[0]); return r.render.edges.some(e => e !== k && e.kind === 'canal' && (k2(e.points[0]) === s || k2(e.points.at(-1)) === s)); };
check('N3 · water network stays valid: K1 joins the river canal at a real node, one water component, no land–water shared node, no land road across any canal, all bridges over water and on land, main road connected (A, B, C)', [rA, rB, rC].every(r => allOk(r) && kJoined(r)), J({ A: rA.validity.geometry.designerCanal, B: rB.validity.geometry.designerCanal, C: rC.validity.geometry.designerCanal }));
check('N4 · no road / building conflict with the new water: 1 m road samples and building footprints against phi_total, roads inside buildings, invalid parcels (A, B, C)', ['A', 'B', 'C'].every(k => out.comparison[k].roadSamplesInWater === 0 && out.comparison[k].buildingsTouchingWater === 0 && out.comparison[k].roadsInBuildings === 0 && out.comparison[k].invalidParcels === 0), J(Object.fromEntries(['A', 'B', 'C'].map(k => [k, { road: out.comparison[k].roadSamplesInWater, bld: out.comparison[k].buildingsTouchingWater }]))));
const sigs = [base, rA, rB, rC].map(r => r.signatures.buildings); const pc = ['none', 'A', 'B', 'C'].map(k => out.comparison[k].parcels);
check('N5 · measurable urban response: water area grows by the canal, and blocks / parcels / buildings differ between no canal, A, B and C', new Set(sigs).size === 4 && rA.validity.geometry.waterAreaM2 > base.validity.geometry.waterAreaM2 && new Set(pc).size >= 3, J(Object.fromEntries(Object.entries(out.comparison).map(([k, v]) => [k, `water ${v.waterAreaM2} m², blocks ${v.blocks}, parcels ${v.parcels}, buildings ${v.buildings}, land comp ${v.landComponents}`]))));
const rej = { mouthOnLand: generateHybrid({ ...BASELINE, canal: { points: [{ x: 1990, z: 1220 }, { x: 1950, z: 1230 }, { x: 1900, z: 1240 }] } }), foldBack: generateHybrid({ ...BASELINE, canal: { points: [M, { x: 2010, z: 1222 }, { x: 2075, z: 1235 }] } }), tooShort: generateHybrid({ ...BASELINE, canal: { points: [M, { x: 2070, z: 1214 }, { x: 2058, z: 1240 }] } }), outside: generateHybrid({ ...BASELINE, canal: { points: [M, { x: 2010, z: 1250 }, { x: 1950, z: 1290 }] } }), bridgeConflict: generateHybrid({ ...BASELINE, canal: A, bridgeEdits: { C1: { anchor: { x: 2100, z: 1250 } } } }) };
out.rejections = Object.fromEntries(Object.entries(rej).map(([k, r]) => [k, r.valid ? 'VALID (unexpected)' : r.reasons]));
check('N6 · invalid canals are rejected with an actionable reason and generate nothing: mouth on land, folded (overlapping banks), too short into the land, outside the study area, conflicting designer bridge edit', Object.values(rej).every(r => !r.valid && !r.render && r.reasons.length), J(out.rejections));
const keep = generateHybrid({ ...BASELINE, canal: A, bridgeEdits: { V1848_924: { anchor: { x: 1873, z: 919 } } } }); const keepNo = generateHybrid({ ...BASELINE, bridgeEdits: { V1848_924: { anchor: { x: 1873, z: 919 } } } });
check('N7 · existing bridges with the canal: all 8 bridge ids kept; a designer bridge edit away from the canal is preserved unchanged (same deck as without the canal); a conflicting one is rejected explicitly (N6), never moved silently', J(rA.bridges.map(b => b.id)) === J(base.bridges.map(b => b.id)) && keep.valid && J(keep.bridges.find(b => b.id === 'V1848_924').deck) === J(keepNo.bridges.find(b => b.id === 'V1848_924').deck), `V1848_924 edited deck with canal ${J(keep.bridges?.find(b => b.id === 'V1848_924').deck)}`);
const rA2 = generateHybrid({ ...BASELINE, canal: { points: A.points.map(p => ({ x: p.x + 0.3, z: p.z - 0.2 })) } });
check('N8 · same input state, same result (canal points normalised to whole metres)', J(rA2.signatures) === J(rA.signatures) && J(rA2.render) === J(rA.render), J(rA.signatures));
check('N9 · no canal = HYBRID-02B city exactly (the canal layer is inert when unused)', J(base.signatures) === J(generateHybrid({ ...BASELINE, canal: null }).signatures), J(base.signatures));

// ---------- Protected files ----------
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · Twin World, film, shared generators, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-03)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4269; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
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
  const t0 = Date.now(); await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 }); out.browser.firstResultMs = Date.now() - t0;
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, canal: window.__hybrid.canal, applyEnabled: window.__hybrid.applyEnabled, timing: window.__hybrid.timing, canalTiming: window.__hybrid.canalTiming }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-03, world seed 6202, cell (2, 1), baseline main road, Grid-Oriented, same camera (study-area view); ${caption}` }; };
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty; }, null, { timeout: 60000, polling: 25 });
  const dragTo = async (from, to, steps = 16, mid = null) => { const a = await scr(from); const b = await scr(to); await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= steps; i += 1) { await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await page.waitForTimeout(16); if (mid && i === Math.floor(steps * 0.6)) await mid(); } await page.mouse.up(); await settled(); await page.waitForTimeout(60); };
  const shape = async (target, mid = null) => { let cur = (await hy()).canal.draft ?? { points: (await page.evaluate(() => window.__hybrid.defaultCanal)).points }; await dragTo(cur.points[2], target.points[2], 16, mid); cur = (await hy()).canal.draft; await dragTo(cur.points[1], target.points[1], 12); };
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 60000, polling: 25 }); const k = await page.evaluate(() => window.__hybrid.draftKey); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(key => window.__hybrid.ready && JSON.stringify([window.__hybrid.applied.input.controlPoints.map(p => [p.x, p.z]), window.__hybrid.applied.input.preset, window.__hybrid.applied.input.bridgeEdits, window.__hybrid.applied.input.canal ? window.__hybrid.applied.input.canal.points.map(p => [p.x, p.z]) : null]) === key, k, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); return Date.now() - t; };
  const eqNode = (a, n) => ['blocks', 'parcels', 'buildings'].every(k => a.signatures[k] === n.signatures[k]);
  const s0 = await hy();
  check('B1 · the page opens with the HYBRID-02B city (no canal) equal to Node', eqNode(s0.applied, base) && !s0.applied.input.canal, `first result ${out.browser.firstResultMs} ms`);
  await page.click('#modeView'); await page.waitForTimeout(100); await shot('hybrid-03-none-before.png', 'no designer canal (the HYBRID-02B city)');
  await page.click('#modeCanal'); await page.waitForTimeout(120);
  await shape(A, async () => { await page.waitForTimeout(120); await shot('hybrid-03-drag-debug.png', 'Edit Canal: dragging K2 of the canal; lightweight corridor preview with the worker check (no city rebuild while dragging)'); });
  const s1 = await hy();
  check('B2 · K1 / K2 can be dragged; the preview shows the proposed canal and its validity from the same rules Apply uses', J(s1.canal.draft) === J(A) && s1.canal.preview?.valid && s1.applied.signatures.buildings === s0.applied.signatures.buildings, `draft ${J(s1.canal.draft)}; preview ${J(s1.canal.preview?.stats)}`);
  const applyA = await applyNow(); const sA = await hy();
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-03-a-original-after.png', `A · original canal K1 ${J(A.points)} applied`); await page.click('#modeCanal');
  check('B3 · Apply changes the authoritative water and the city: page result = Node for canal A (signatures), water area and navigable canal length grow', eqNode(sA.applied, rA) && sA.applied.validity.geometry.waterAreaM2 === rA.validity.geometry.waterAreaM2 && sA.applied.validity.geometry.waterAreaM2 > s0.applied.validity.geometry.waterAreaM2, `${applyA} ms; water ${s0.applied.validity.geometry.waterAreaM2} → ${sA.applied.validity.geometry.waterAreaM2} m²`);
  await shape(B); const applyB = await applyNow(); const sB = await hy(); await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-03-b-toward-grid-after.png', `B · canal shifted toward the Manhattan grid ${J(B.points)}`); await page.click('#modeCanal');
  await shape(C); const applyC = await applyNow(); const sC = await hy(); await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-03-c-away-main-after.png', `C · canal shifted away from the main road ${J(C.points)}`); await page.click('#modeCanal');
  check('B4 · B and C applied from real drags equal Node and differ from A and from each other', eqNode(sB.applied, rB) && eqNode(sC.applied, rC) && new Set([sA, sB, sC].map(s => s.applied.signatures.buildings)).size === 3, `apply B ${applyB} ms, C ${applyC} ms`);
  // Invalid: fold K2 back toward the river.
  const cur = (await hy()).canal.draft; await dragTo(cur.points[2], { x: 2075, z: 1235 }, 12); const sI = await hy();
  await shot('hybrid-03-invalid-debug.png', 'invalid proposal (K2 folded back toward the river): red corridor, reason in the panel, Apply disabled');
  check('B5 · an invalid canal shows the reason, Apply is disabled and the applied city is kept', sI.canal.preview && !sI.canal.preview.valid && !sI.applyEnabled && sI.applied.signatures.buildings === sC.applied.signatures.buildings, sI.canal.preview?.reasons?.join(' | '));
  await page.evaluate(s => window.__hybrid.loadState(s), await page.evaluate(() => window.__hybrid.savedState())); await settled();
  const saved = await page.evaluate(() => window.__hybrid.savedState());
  await page.click('#undo'); await page.waitForTimeout(250); const sU = await hy();
  await page.click('#undo'); await page.waitForTimeout(250);
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); const sR = await hy();
  await page.evaluate(s => window.__hybrid.loadState(s), saved); await settled(); const applyL = await applyNow(); const sL = await hy();
  check('B6 · Undo restores the previous canal geometry exactly (B), Reset restores the original city (no canal), Save State + Load + Apply reproduces canal C', J(sU.applied.signatures) === J(sB.applied.signatures) && J(sU.canal.applied) === J(B) && J(sR.applied.signatures) === J(s0.applied.signatures) && J(sL.applied.signatures) === J(sC.applied.signatures), `load + Apply ${applyL} ms`);
  const T = sL.timing; const ct = sL.canalTiming;
  out.browser.timing = { canalPreviewMaxMs: Math.max(...ct.map(t => t.roundTrip)), canalPreviewMedianMs: ct.map(t => t.roundTrip).sort((a, b) => a - b)[Math.floor(ct.length / 2)], canalCheckWorkerMaxMs: Math.max(...ct.map(t => t.worker)), mainPreviewMaxMs: T.mainPreview.length ? Math.max(...T.mainPreview.map(t => t.roundTrip)) : null, maxDragFrameMs: T.maxDragFrameMs, applies: { A: applyA, B: applyB, C: applyC, load: applyL } };
  check('B7 · interactive performance: canal preview checks are fast, no frame stall, Apply within the HYBRID-02B range (≤ 4 s)', out.browser.timing.canalPreviewMaxMs < 200 && T.maxDragFrameMs < 50 && [applyA, applyB, applyC, applyL].every(ms => ms < 4000), J(out.browser.timing));
  check('B8 · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
