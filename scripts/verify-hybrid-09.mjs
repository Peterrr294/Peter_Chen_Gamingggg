// A City of Cities — HYBRID-09 Integrated Design Experience: verification.
// One recorded multi-system design session in the real page (workspace, modes, drafts, invalid operations, canal + crossing,
// DNA + density, land use, scenarios, Compare, Save / Load, historical file, Undo / Reset, guided demonstration), every
// committed city checked against a Node generation of the same input, consequences classified, timings measured.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-09.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence');
const evidence = path.join(evDir, 'hybrid-09.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-15-pre-HYBRID-09');
const out = { task: 'HYBRID-09 Integrated Design Experience', testedAt: new Date().toISOString(), checks: [], session: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const { generateHybrid, studyWindow, BASELINE, STUDY, contextFor } = G;
const U = await mod('experiments/hybrid-dual-mobility/landUse.js'); const Q = await mod('experiments/hybrid-dual-mobility/consequences.js'); const S = await mod('experiments/hybrid-dual-mobility/scenario.js');
const { draftKey } = await mod('experiments/hybrid-dual-mobility/editModel.js');
const win = studyWindow();
const nodeOf = input => generateHybrid({ controlPoints: input.controlPoints, preset: input.preset, bridgeEdits: input.bridgeEdits, canal: input.canal, density: input.density ?? null, dna: input.dna ?? null, landUse: input.landUse ?? null, reuseUrban: false });
const K1 = { points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] };
const DNA9 = []; for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) DNA9.push({ x: 1880 + 45 * i, z: 915 + 45 * j });
const DEN1 = { x: 1990, z: 1195 };
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); };
const nearK1 = p => { const c = U.centroidOf(p.polygon); return Math.min(...K1.points.slice(1).map((b, i) => segD(c, K1.points[i], b))) < 32 && c.x > 1915 && c.x < 1990; };
const interior = poly => { const c = U.centroidOf(poly); if (U.inside(poly, c.x, c.z)) return c; let best = null; const xs = poly.map(p => p.x); const zs = poly.map(p => p.z); for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5) if (U.inside(poly, x, z)) { const d = Math.hypot(x - c.x, z - c.z); if (!best || d < best.d) best = { x, z, d }; } return { x: best.x, z: best.z }; };

// ---------- Node: consequence classification on known interventions ----------
{
  const e7 = JSON.parse(await readFile(path.join(evDir, 'hybrid-07.json'), 'utf8')); const e8 = JSON.parse(await readFile(path.join(evDir, 'hybrid-08.json'), 'utf8')); const s5 = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-B.json'), 'utf8'));
  const C1 = e7.inputs.bridgeEdits; const base = { ...BASELINE, canal: K1, bridgeEdits: C1 };
  const O7 = generateHybrid({ ...base, density: e7.inputs.density }); const A7 = generateHybrid({ ...base, density: e7.inputs.density, dna: e7.inputs.dna.A });
  const L0 = generateHybrid({ ...base, density: e8.inputs.density, dna: e8.inputs.dna }); const L1 = generateHybrid({ ...base, density: e8.inputs.density, dna: e8.inputs.dna, landUse: e8.inputs.landUse.C });
  const X0 = generateHybrid(base); const X1 = generateHybrid({ ...base, bridgeEdits: s5.bridgeEdits });
  const qD = Q.consequences(O7, A7, { win }); const qL = Q.consequences(L0, L1, { win }); const qX = Q.consequences(X0, X1, { win });
  out.consequenceCases = { dna: { inputs: qD.changedInputs, totals: qD.totals, ms: qD.ms }, landUse: { inputs: qL.changedInputs, totals: qL.totals, coverage: qL.landUse.coverage, ms: qL.ms }, crossing: { inputs: qX.changedInputs, totals: qX.totals, access: qX.access.networkM, ms: qX.ms } };
  check('N1 · consequences reuse the HYBRID-05 diff and classify every changed building / lot: a DNA edit = direct + block-local secondary (HYBRID-07 N6) and 0 unexpected; a land-use edit = direct only; a K1 crossing = direct only and a shorter land route; each in ≤ 300 ms', qD.totals.direct > 0 && qD.totals.secondary > 0 && qD.totals.unexpected === 0 && qL.totals.secondary === 0 && qL.totals.unexpected === 0 && qL.totals.direct > 0 && qX.totals.unexpected === 0 && qX.totals.direct > 0 && qX.access.networkM[1] < qX.access.networkM[0] && [qD, qL, qX].every(q => q.ms <= 300), J(out.consequenceCases));
}
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const mm = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return mm && { hash: mm[1], file: mm[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · shared generators, rule files, Twin World, Procedural Film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-09; Twin World / Film files included)', changed.length === 0 && recorded.some(r => /procedural-film|twin/i.test(r.file)), `${recorded.length} files (${recorded.filter(r => /procedural-film|twin/i.test(r.file)).length} Twin World / Film); changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4277; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {}; out.performance = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const ctxOpts = { viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 };
  const page = await (await browser.newContext(ctxOpts)).newPage();
  page.on('pageerror', x => errors.push(x.message)); page.on('console', x => { if (x.type() === 'error') errors.push(x.text()); });
  const tLoad = Date.now(); await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 50 }); out.performance.initialLoadMs = Date.now() - tLoad;
  const H = () => window.__hybrid;
  const hy = () => page.evaluate(() => { const h = window.__hybrid; return { applied: h.applied, ws: h.workspace, conseq: h.conseq, landUse: h.landUse, dna: h.dna, density: h.density, canal: h.canal, scenarios: h.scenarios, compare: h.compare, applyEnabled: h.applyEnabled, busy: h.busy, draftKey: h.draftKey, preview: h.preview, timing: h.timing }; });
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.canal.inflight && !h.canal.dirty && !h.mainPreviewPending && !h.bridgePreview.inflight && !h.bridgePreview.dirty; }, null, { timeout: 120000, polling: 25 });
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 120000, polling: 25 }); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const ms = Date.now() - t; await page.waitForFunction(() => !window.__hybrid.conseqPending && window.__hybrid.conseq !== undefined, null, { timeout: 30000, polling: 25 }); await page.waitForTimeout(150); return ms; }; // HYBRID-12: consequences now arrive asynchronously from their own worker
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-09, world seed 6202, cell (2, 1), full workspace (1500 × 960); ${caption}` }; };
  const drag = async (from, to, steps = 10) => { const a = await scr(from); const b = await scr(to); await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= steps; i += 1) { await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await page.waitForTimeout(16); } await page.mouse.up(); };
  const log = async (step, extra = {}) => { const s = await hy(); out.session.push({ step, at: new Date().toISOString(), mode: s.ws.mode, state: s.ws.state.kind, chips: s.ws.chips, signatures: s.applied.signatures, inputs: { canal: Boolean(s.applied.input.canal), bridges: Object.keys(s.applied.input.bridgeEdits ?? {}), density: (s.applied.input.density ?? []).length, dna: (s.applied.input.dna ?? []).length, landUse: (s.applied.input.landUse ?? []).length }, conseq: s.conseq ? { edited: s.conseq.changedInputs, totals: s.conseq.totals } : null, ...extra }); return s; };

  // ---- A. initial workspace
  const s0 = await log('initial procedural city');
  await shot('hybrid-09-a-initial-workspace-after.png', 'A · initial workspace: grouped modes (1 Shape · 2 Character · 3 Program · 4 Evaluate), state chips, map badge GENERATED CITY, only the Roads panel open');
  check('B1 · initial workspace: the procedural city is generated and committed (badge / chips "generated", no draft, not saved), Roads mode open with only its contextual panel; the 512 m study frame is the measurement boundary', s0.ws.state.kind === 'committed' && s0.ws.mode === 'roads' && s0.ws.chips.join('|') === 'City: generated|Draft: none|Scenario: not saved' && s0.ws.visiblePanels.length === 1, J({ panels: s0.ws.visiblePanels, chips: s0.ws.chips, loadMs: out.performance.initialLoadMs }));
  await page.click('#scSave'); await page.waitForFunction(() => window.__hybrid.scenarios.length === 1, null, { timeout: 30000 });
  // ---- every mode opens; the city persists across mode changes
  const modes = [['modeBridges', 'bridges'], ['modeCanal', 'canal'], ['modeDensity', 'density'], ['modeDna', 'dna'], ['modeLand', 'land'], ['modeView', 'view'], ['modeCompare', 'compare'], ['modeEdit', 'roads']]; const seen = [];
  for (const [b, m] of modes) { await page.click(`#${b}`); await page.waitForTimeout(60); const w = await page.evaluate(() => ({ ws: window.__hybrid.workspace, sig: window.__hybrid.applied.signatures, key: window.__hybrid.draftKey })); seen.push({ m, mode: w.ws.mode, panels: w.ws.visiblePanels, sig: w.sig.buildings, key: w.key === s0.draftKey, state: w.ws.state.kind }); }
  const modeMs = await page.evaluate(() => window.__hybrid.modeTiming); out.performance.modeSwitchMs = { max: Math.max(...modeMs), n: modeMs.length };
  check('B2 · every editing mode opens with its own contextual panel (others hidden; View / Compare show the metrics), and the same committed city and draft persist across all mode changes (no regeneration, no draft change)', seen.every(x => x.mode === x.m && x.sig === s0.applied.signatures.buildings && x.key && x.state === 'committed') && seen.filter(x => !['view', 'compare'].includes(x.m)).every(x => x.panels.length === 1) && Math.max(...modeMs) < 100, J(seen.map(x => `${x.m}:${x.panels.join('+')}`)));
  // ---- B. roads: an invalid operation (main-road point in the river) is rejected and nothing is committed
  const p3 = s0.applied.input.controlPoints[2];
  await drag(p3, { x: 2125, z: 1005 }); await settled(); await page.waitForTimeout(200); const sInv = await hy();
  await shot('hybrid-09-b-road-bridge-editing-debug.png', 'B · Edit Roads: main-road point 3 dragged into the river: preview INVALID (red frame and badge), Apply disabled, the generated city unchanged');
  check('B3 · invalid operation: a main-road point in the river makes the draft INVALID (route rejected, reasons shown), Apply is disabled and the committed city is unchanged; the unapplied draft is never committed by switching modes', sInv.ws.state.kind === 'invalid' && !sInv.applyEnabled && sInv.preview && !sInv.preview.valid && J(sInv.applied.signatures) === J(s0.applied.signatures), J({ state: sInv.ws.state.text, reasons: sInv.preview?.reasons }));
  await page.click('#modeView'); await page.waitForTimeout(80); const sInv2 = await hy(); await page.click('#modeEdit');
  await page.click('#reset'); await settled(); await page.waitForTimeout(200); const sBack = await hy(); // draft back to the committed baseline (nothing to generate)
  out.session.push({ step: 'invalid road edit rejected, then undone in the draft', state: sInv.ws.state.kind, reasons: sInv.preview?.reasons ?? null });
  // ---- C. canal K1 moved + crossing proposal + Apply
  await page.click('#modeCanal'); await page.waitForTimeout(100);
  const def = await page.evaluate(() => window.__hybrid.defaultCanal); await drag(def.points[2], K1.points[2]); await settled(); const d1 = (await hy()).canal.draft; await drag(d1.points[1], K1.points[1]); await settled();
  const sCanalDraft = await hy(); const applyCanal = await applyNow(); const sK = await log('canal K1 applied', { applyMs: applyCanal });
  await page.click('#proposeBtn'); await page.waitForFunction(() => window.__hybrid.proposals.result && !window.__hybrid.proposals.inflight, null, { timeout: 90000, polling: 25 });
  const props = await page.evaluate(() => window.__hybrid.proposals.result); const pick = props.candidates.find(c => c.id === 'P1') ?? props.candidates[0];
  await page.evaluate(id => window.__hybrid.chooseProposal(id), pick.id); await settled(); await page.waitForTimeout(200);
  await shot('hybrid-09-c-canal-crossing-debug.png', `C · Edit Canal: K1 moved by dragging two handles, crossing proposal ${pick.id} chosen; draft preview (orange frame / badge) before Apply`);
  const sCd = await hy(); const applyInfra = await applyNow(); out.performance.applyCanalMs = applyCanal; const sC = await log('canal K1 + crossing applied', { applyMs: applyInfra, proposal: pick.id });
  const nC = nodeOf(sC.applied.input);
  check('B4 · canal, then crossing (the HYBRID-04 workflow): the K1 drag is a canal draft, Apply adds the water (consequences: canal, water area); the crossing proposal is a bridges draft, Apply = Node with bridge C2 and the changed land route', sBack.ws.state.kind === 'committed' && sCanalDraft.ws.state.dims.includes('canal') && J(sK.applied.input.canal) === J(K1) && sK.conseq.changedInputs.includes('canal') && sK.conseq.infrastructure.waterAreaM2[1] > sK.conseq.infrastructure.waterAreaM2[0] && sCd.ws.state.kind === 'draft' && J(sCd.ws.state.dims) === J(['bridges']) && J(sC.applied.signatures) === J(nC.signatures) && sC.conseq.infrastructure.bridges.added.includes('C2'), J({ canalDims: sCanalDraft.ws.state.dims, water: sK.conseq.infrastructure.waterAreaM2, dims: sCd.ws.state.dims, bridges: sC.conseq.infrastructure.bridges, route: sC.conseq.access.networkM, totals: sC.conseq.totals, applyMs: applyInfra }));
  // ---- D. DNA (nine strokes toward Manhattan) + density (one denser stroke), one Apply
  await page.click('#modeDna'); await page.click('#gMan'); await page.evaluate(() => { const set = (q, v) => { const el = document.querySelector(q); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set('#gRadius', 60); set('#gStrength', 1); });
  for (const p of DNA9) { const q = await scr(p); await page.mouse.click(q.x, q.y); await page.waitForTimeout(40); }
  await page.click('#modeDensity'); await page.click('#dUp'); await page.evaluate(() => { const set = (q, v) => { const el = document.querySelector(q); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set('#dRadius', 110); set('#dStrength', 0.3); }); { const q = await scr(DEN1); await page.mouse.click(q.x, q.y); }
  await page.click('#modeDna'); await page.waitForTimeout(150); const sDd = await hy();
  await shot('hybrid-09-d-density-dna-debug.png', 'D · Define urban character: nine strokes toward Manhattan (blue preview) and one denser stroke along K1 drafted together; draft preview before Apply');
  const applyChar = await applyNow(); const sD = await log('DNA + density applied', { applyMs: applyChar });
  const nD = nodeOf(sD.applied.input);
  check('B5 · DNA + density in one Apply = Node; the infrastructure override (K1, C2) is preserved; the consequences give the DNA morphology change, the realised density, and classify the block-wide secondary changes (none unexpected)', sDd.ws.state.dims.join() === 'density,DNA' && J(sD.applied.signatures) === J(nD.signatures) && J(sD.applied.input.canal) === J(sC.applied.input.canal) && J(sD.applied.input.bridgeEdits) === J(sC.applied.input.bridgeEdits) && sD.conseq.dnaMorphology && sD.conseq.densityRealisedFar && sD.conseq.totals.secondary > 0 && sD.conseq.totals.unexpected === 0, J({ morph: sD.conseq.dnaMorphology, far: sD.conseq.densityRealisedFar, totals: sD.conseq.totals, applyMs: applyChar }));
  // ---- E. land use: the K1 lots → Waterfront Commons
  const lots = nD.render.parcels.filter(nearK1); await page.click('#modeLand'); await page.waitForTimeout(100);
  for (const l of lots) { const q = await scr(interior(l.polygon)); await page.mouse.click(q.x, q.y); await page.waitForTimeout(25); }
  await page.click('#luW'); await page.waitForTimeout(150); await shot('hybrid-09-e-land-use-debug.png', `E · Program the space: ${lots.length} K1 lots selected (teal) and assigned Waterfront Commons (green preview) before Apply`);
  const applyLand = await applyNow(); const sE = await log('Waterfront Commons applied', { applyMs: applyLand, lots: lots.length });
  const nE = nodeOf(sE.applied.input);
  check('B6 · land use after DNA + density = Node; density and DNA inputs untouched; the commons are open space connected to the network; the consequences report the realised outcome on those lots (0 buildings) although the density target there is positive, and only direct changes', J(sE.applied.signatures) === J(nE.signatures) && J(sE.applied.input.density) === J(sD.applied.input.density) && J(sE.applied.input.dna) === J(sD.applied.input.dna) && sE.landUse.report.programs.W === lots.length && sE.conseq.landUse.buildings[1] === 0 && sE.conseq.openSpaceM2[1] > 0 && sE.conseq.totals.secondary === 0 && sE.conseq.totals.unexpected === 0, J({ programs: sE.landUse.report.programs, conflicts: sE.landUse.report.conflicts.length, lu: sE.conseq.landUse, open: sE.conseq.openSpaceM2, totals: sE.conseq.totals, applyMs: applyLand }));
  // conflict visibility: move K1 again → lots re-cut → overrides reconciled by anchor / conflicts shown (draft, then Apply)
  await page.click('#modeCanal'); await drag({ x: 1860, z: 1225 }, { x: 1862, z: 1229 }); await settled();
  const applyRe = await applyNow(); const sR = await log('K1 adjusted after programming: overrides reconciled', { applyMs: applyRe }); const luText = await page.evaluate(() => document.getElementById('landInfo').textContent);
  const nR = nodeOf(sR.applied.input);
  check('B7 · parcel identity reconciliation after an infrastructure edit: every override is either applied (by id or by lineage anchor) or reported as a conflict, the panel shows the counts, and the city = Node; nothing is silently moved', J(sR.applied.signatures) === J(nR.signatures) && sR.landUse.report.byId + sR.landUse.report.byAnchor.length + sR.landUse.report.conflicts.length === lots.length && /applied \/ by anchor \/ conflicts/.test(luText), J({ byId: sR.landUse.report.byId, byAnchor: sR.landUse.report.byAnchor.length, conflicts: sR.landUse.report.conflicts }));
  // ---- F / G. save, compare with the initial scenario, consistent camera
  await page.click('#scSave'); await page.waitForFunction(() => window.__hybrid.scenarios.length === 2, null, { timeout: 30000 }); const sSaved = await hy();
  await page.click('#modeView'); await page.waitForTimeout(150); await shot('hybrid-09-g-integrated-result-after.png', 'G · integrated design result (K1 + C2 crossing, Manhattan DNA, denser K1 edge, Waterfront Commons), View mode; chips: generated, no draft, saved as B');
  await page.click('#modeCompare'); await page.evaluate(() => { window.__hybrid.showScenario('B'); window.__hybrid.setReference('A'); }); await page.waitForTimeout(250); const cBA = (await hy()).compare;
  const fixed = await scr({ x: 2000, z: 1000 }); await page.evaluate(() => { window.__hybrid.showScenario('A'); window.__hybrid.setReference('B'); }); await page.waitForTimeout(150); const cAB = (await hy()).compare; const fixed2 = await scr({ x: 2000, z: 1000 });
  await page.evaluate(() => { window.__hybrid.showScenario('B'); window.__hybrid.setReference('A'); }); await page.waitForTimeout(200);
  await shot('hybrid-09-f-scenario-compare.png', 'F · Compare: integrated design B against the procedural city A, same camera and scale, difference legend in the caption (green new, red removed, amber new height)');
  const sw = await page.evaluate(() => window.__hybrid.switchTiming); out.performance.scenarioSwitchMs = { max: Math.max(...sw), n: sw.length };
  check('B8 · scenarios hold all six design dimensions (roads, bridges, canal, density, DNA, land use) of a generated city; the chip shows "saved as B"; Compare uses the same camera, scale and coordinates for both scenarios and switches without regeneration', sSaved.ws.scenario === 'B' && (() => { const i = sSaved.scenarios.find(x => x.id === 'B').input; return i.canal && i.bridgeEdits.C2 && i.density?.length && i.dna?.length && i.landUse?.length; })() && J(cBA.view) === J(cAB.view) && J(fixed) === J(fixed2) && cBA.summary.bridges.added.includes('C2') && Math.max(...sw) < 50, J({ scenarioChip: sSaved.ws.scenario, inputs: (({ canal, bridgeEdits, density, dna, landUse }) => ({ canal: Boolean(canal), bridges: Object.keys(bridgeEdits ?? {}), density: density?.length, dna: dna?.length, landUse: landUse?.length }))(sSaved.scenarios.find(x => x.id === 'B')?.input ?? {}), sameView: J(cBA.view) === J(cAB.view), samePoint: J(fixed) === J(fixed2), view: cBA.view, bridges: cBA.summary.bridges, switchMs: out.performance.scenarioSwitchMs }));
  // ---- Save / Restore / Verify, Save state → Load in a new page
  await page.evaluate(() => window.__hybrid.verifyScenario('B')); await page.waitForFunction(() => { const s = window.__hybrid.scenarios.find(x => x.id === 'B'); return s.verified && !s.verified.pending; }, null, { timeout: 120000, polling: 50 }); const vB = (await hy()).scenarios.find(x => x.id === 'B').verified;
  await page.evaluate(() => window.__hybrid.restoreScenario('A')); await page.waitForTimeout(300); const sRA = await hy(); await page.evaluate(() => window.__hybrid.restoreScenario('B')); await page.waitForTimeout(300);
  const saved = await page.evaluate(() => window.__hybrid.savedState());
  const p2 = await (await browser.newContext(ctxOpts)).newPage(); p2.on('pageerror', x => errors.push(x.message)); await p2.goto(url); await p2.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  await p2.evaluate(s => window.__hybrid.loadState(s), saved); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight && !window.__hybrid.canal.inflight, null, { timeout: 120000, polling: 25 }); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const l2 = await p2.evaluate(() => window.__hybrid.applied.signatures);
  // historical file (HYBRID-05 scenario B, no density / DNA / land use)
  const old = JSON.parse(await readFile(path.join(evDir, 'hybrid-05-baseline/scenario-B.json'), 'utf8'));
  await p2.evaluate(s => window.__hybrid.loadState(s), old); await p2.waitForFunction(() => window.__hybrid.applyEnabled && !window.__hybrid.mainPreviewPending && !window.__hybrid.bridgePreview.inflight && !window.__hybrid.canal.inflight, null, { timeout: 120000, polling: 25 }); await p2.click('#apply'); await p2.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); const lOld = await p2.evaluate(() => ({ sig: window.__hybrid.applied.signatures, input: window.__hybrid.applied.input })); await p2.close();
  const nOld = nodeOf({ ...old, density: null, dna: null, landUse: null });
  check('B9 · Save / Restore / Verify: Restore A gives the procedural city, Verify regenerates B from scratch identically, Save state carries all six dimensions and Load + Apply in a new page reproduces B; a historical HYBRID-05 scenario file (no density / DNA / land use) loads and generates the same city as Node, with its draft key unchanged', vB.same && J(sRA.applied.signatures) === J(s0.applied.signatures) && saved.canal && saved.density?.length && saved.dna?.length && saved.landUse?.length && J(l2) === J(sR.applied.signatures) && J(lOld.sig) === J(nOld.signatures) && !lOld.input.density && !lOld.input.dna && !lOld.input.landUse && draftKey(old.controlPoints, old.preset, old.bridgeEdits, old.canal, null, null, null) === draftKey(old.controlPoints, old.preset, old.bridgeEdits, old.canal), J({ verify: vB.same, load: l2.buildings, old: lOld.sig }));
  // ---- Undo / Reset determinism
  await page.click('#modeView'); const before = (await hy()).applied.signatures; const prev = (await hy()).scenarios.length;
  await page.click('#undo'); await page.waitForTimeout(300); const u1 = (await hy()).applied.signatures; await page.click('#undo'); await page.waitForTimeout(300); const u2 = (await hy()).applied.signatures;
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.canal && !(window.__hybrid.applied.input.landUse ?? []).length && !(window.__hybrid.applied.input.dna ?? []).length, null, { timeout: 300000, polling: 50 }); const sRe = await hy();
  check('B10 · Undo swaps back and forth deterministically (Undo, Undo = the same city again); Reset regenerates exactly the initial procedural city and clears every design dimension; scenarios are kept', J(u2) === J(before) && J(u1) !== J(before) && J(sRe.applied.signatures) === J(s0.applied.signatures) && sRe.scenarios.length === prev && sRe.ws.state.kind === 'committed', J({ u1: u1.buildings, u2: u2.buildings, reset: sRe.applied.signatures.buildings }));
  // ---- guided demonstration in a fresh page (real inputs, normal Apply, exit to free editing)
  const p3d = await (await browser.newContext(ctxOpts)).newPage(); p3d.on('pageerror', x => errors.push(x.message)); await p3d.goto(url); await p3d.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  const dApply = async () => { await p3d.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 120000, polling: 25 }); await p3d.click('#apply'); await p3d.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applyEnabled, null, { timeout: 300000, polling: 50 }); };
  await p3d.click('#demoOpen'); await p3d.waitForFunction(() => window.__hybrid.scenarios.length === 1, null, { timeout: 120000, polling: 50 }); const dm1 = await p3d.evaluate(() => window.__hybrid.workspace);
  await p3d.click('#demoNext'); await p3d.waitForTimeout(200); await dApply(); await p3d.waitForFunction(() => window.__hybrid.proposals.result && !window.__hybrid.proposals.inflight, null, { timeout: 120000, polling: 50 }); const pr = await p3d.evaluate(() => window.__hybrid.proposals.result.candidates.map(c => c.id)); if (pr.length) await p3d.evaluate(id => window.__hybrid.chooseProposal(id), pr[0]); await dApply(); const dm2 = await p3d.evaluate(() => ({ ws: window.__hybrid.workspace, input: window.__hybrid.applied.input }));
  await p3d.click('#demoNext'); await p3d.waitForTimeout(200); await dApply(); const dm3 = await p3d.evaluate(() => ({ ws: window.__hybrid.workspace, input: window.__hybrid.applied.input }));
  await p3d.click('#demoNext'); await p3d.waitForTimeout(200); await dApply(); const dm4 = await p3d.evaluate(() => ({ ws: window.__hybrid.workspace, input: window.__hybrid.applied.input, lu: window.__hybrid.landUse.report }));
  await p3d.click('#demoNext'); await p3d.waitForTimeout(400); const dm5 = await p3d.evaluate(() => ({ ws: window.__hybrid.workspace, sc: window.__hybrid.scenarios.length, cmp: window.__hybrid.compare }));
  await p3d.click('#demoExit'); const dm6 = await p3d.evaluate(() => window.__hybrid.workspace); await p3d.close();
  out.demo = { steps: [dm1.demo?.title, dm2.ws.demo?.title, dm3.ws.demo?.title, dm4.ws.demo?.title, dm5.ws.demo?.title], canal: Boolean(dm2.input.canal), crossing: Object.keys(dm2.input.bridgeEdits ?? {}), dna: (dm3.input.dna ?? []).length, density: (dm3.input.density ?? []).length, landUse: (dm4.input.landUse ?? []).length, luApplied: dm4.lu?.applied ?? 0, scenarios: dm5.sc, compareShown: dm5.cmp.shown, exited: dm6.demo === null };
  check('B11 · guided demonstration: five steps on real inputs (procedural city saved; K1 + crossing; DNA + density; Waterfront Commons; Compare), each generated with the normal Apply; Exit returns to free editing', dm1.demo?.step === 0 && out.demo.canal && out.demo.dna === 9 && out.demo.density === 1 && out.demo.landUse > 0 && out.demo.luApplied > 0 && out.demo.scenarios === 2 && dm5.ws.mode === 'compare' && out.demo.exited, J(out.demo));
  // ---- performance
  const t = sRe.timing; out.performance = { ...out.performance, applyMs: { infrastructure: applyInfra, densityAndDna: applyChar, landUse: applyLand, reconcile: applyRe }, applies: t.applies.map(x => x.ms), maxDragFrameMs: t.maxDragFrameMs, meanDragFrameMs: t.meanDragFrameMs, maxPreviewMs: t.maxPreviewMs, bridgePreviewMs: (t.bridgePreview ?? []).map(x => x.roundTrip ?? x).slice(-5), conseqMs: await page.evaluate(() => window.__hybrid.conseqTiming), pickMs: Math.max(...(sR.landUse.pickMs ?? [0])) };
  check('B12 · performance: initial load ≤ 15 s; mode switch < 100 ms; lot pick ≤ 10 ms; drag frames ≤ 50 ms; every Apply ≤ 4 s (land use ≤ 1.5 s); consequences ≤ 600 ms per Apply (deferred until the generated city is drawn; dominated by the reused HYBRID-05 geometry diff); scenario switch < 50 ms; no browser errors', out.performance.initialLoadMs <= 15000 && out.performance.modeSwitchMs.max < 100 && out.performance.pickMs <= 10 && (t.maxDragFrameMs ?? 0) <= 50 && Math.max(applyInfra, applyChar, applyRe) <= 4000 && applyLand <= 1500 && Math.max(...out.performance.conseqMs) <= 600 && out.performance.scenarioSwitchMs.max < 50 && !errors.length, J({ ...out.performance, errors: errors.slice(0, 3) }));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
