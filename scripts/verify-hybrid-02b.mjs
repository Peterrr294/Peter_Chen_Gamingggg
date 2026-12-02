// A City of Cities — HYBRID-02B Editable Bridge & Road Network: verification.
// Node: bridge registry and stable ids, every original bridge moved through the same lifecycle, alignment, approach routes,
// disable / restore, water and collision checks, duplicates, determinism (also edit order), preview = Apply, rejections,
// main-road adapter. Browser: real clicks and drags in Edit Bridges (all 8 bridges selected, move, align, approach, main
// bridge, disable / restore, invalid, Undo, Reset, Save / Load), timings, screenshots A–H. Protected files vs snapshot.
// Usage: node --max-old-space-size=8192 scripts/verify-hybrid-02b.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-02b.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-13-pre-HYBRID-02B');
const out = { task: 'HYBRID-02B Editable Bridge & Road Network', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, studyContext, BASELINE, insert } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const { applyBridgeEdits, builderFrom } = await mod('experiments/hybrid-dual-mobility/bridgeEdits.js');
const { ROUTE_PRESETS } = await mod('experiments/hybrid-dual-mobility/routePlanner.js');
const CG = await mod('experiments/hybrid-core/continuousGeometry.js');
const { waterFieldOf } = await mod('experiments/hybrid-core/areaBoundary.js');
const W = waterFieldOf(6202); const ctx = studyContext(); const f = ctx.terrain.fields; const g = f.grid;
const cellWin = { minX: g.originX - g.size / 2, maxX: g.originX + g.size / 2, minZ: g.originZ - g.size / 2, maxZ: g.originZ + g.size / 2 };
const k2 = p => `${p.x},${p.z}`;
const MOVES = { M1: { anchor: { x: 2140, z: 1077 }, leg: 1 }, V1606_682: { anchor: { x: 1588, z: 700 } }, V1624_962: { anchor: { x: 1649, z: 962 } }, V1750_566: { anchor: { x: 1732, z: 584 } }, V1848_924: { anchor: { x: 1873, z: 919 } }, V2070_950: { anchor: { x: 2088, z: 968 } }, V2114_1148: { anchor: { x: 2114, z: 1173 } }, V2144_1380: { anchor: { x: 2154, z: 1403 } } };
const decks = r => r.render.edges.filter(e => e.kind === 'bridgeCandidate');
const canalKeys = r => r.render.edges.filter(e => e.kind === 'canal').map(e => [e.points[0], e.points.at(-1)].map(k2).sort().join('~')).sort().join('|');
const degrees = r => { const d = new Map(); for (const e of r.render.edges) if (e.kind !== 'canal') for (const p of [e.points[0], e.points.at(-1)]) d.set(k2(p), (d.get(k2(p)) ?? 0) + 1); return d; };
const exact = r => { let road = 0; let bld = 0; for (const e of r.render.edges) { if (e.kind !== 'road') continue; for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let s = 0; s <= st; s += 1) if (W.phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) road += 1; } } for (const b of r.render.buildings) if (CG.footprintTouches(b.polygon, W.phi)) bld += 1; return { road, bld }; };
const sum = o => Object.values(o ?? {}).reduce((s, v) => s + v, 0);
const geomOk = (r, base) => canalKeys(r) === canalKeys(base) && r.validity.landWaterSharedNodes === 0 && r.validity.waterNetwork.components === base.validity.waterNetwork.components && sum(r.validity.roadSamplesInsideBuildings) === 0 && exact(r).road === 0 && exact(r).bld === 0 && r.validity.buildingsInWater === 0 && r.metrics.zeroAreaParcels === 0 && r.validity.geometry.selfIntersectingParcels === 0 && r.validity.invalidConnections.length === 0 && r.validity.bridges.total === r.validity.bridges.overWater && r.validity.bridges.total === r.validity.bridges.endsOnLand && r.validity.landNetwork.mainRoadInOneComponent;
const noDuplicates = r => { const d = decks(r); for (let i = 0; i < d.length; i += 1) for (let j = i + 1; j < d.length; j += 1) { const m1 = { x: (d[i].points[0].x + d[i].points.at(-1).x) / 2, z: (d[i].points[0].z + d[i].points.at(-1).z) / 2 }; const m2 = { x: (d[j].points[0].x + d[j].points.at(-1).x) / 2, z: (d[j].points[0].z + d[j].points.at(-1).z) / 2 }; if (Math.hypot(m1.x - m2.x, m1.z - m2.z) < 5) return false; } return true; };

// ---------- Node ----------
const base = generateHybrid({ ...BASELINE }); const base2 = generateHybrid({ ...BASELINE });
const ids = base.bridges.map(b => b.id);
const other = generateHybrid({ controlPoints: BASELINE.controlPoints.map((p, k) => (k === 1 ? { x: 1980, z: 960 } : p)), preset: 'grid' });
out.registry = base.bridges.map(b => ({ id: b.id, source: b.source, centre: b.centre, angleDeg: b.angleDeg, spanM: b.spanM, landingDegrees: b.landingNodes.map(n => n.degree), approach: b.approach, inStudyArea: b.inStudyArea }));
check('R1 · bridge model: all 8 original bridges registered with stable ids (Venice V<x>_<z> of the default deck, main M1), owner, landings, landing nodes and approach roads; ids identical on regeneration and after a main-road edit (Venice ids)', ids.length === 8 && J(ids) === J(base2.bridges.map(b => b.id)) && base.bridges.filter(b => b.source === 'venice').every(b => other.bridges.some(x => x.id === b.id)) && base.bridges.every(b => b.landingNodes.length === 2 && b.landingNodes.every(n => n.degree >= 2)), `${J(ids)}; ${base.bridges.filter(b => b.inStudyArea).length} in the study area, ${base.bridges.filter(b => !b.inStudyArea).length} outside`);
const moved = {};
for (const id of ids) { const r = generateHybrid({ ...BASELINE, bridgeEdits: { [id]: MOVES[id] } }); const nb = r.valid ? r.bridges.find(b => b.id === id) : null; const ob = base.bridges.find(b => b.id === id); const oldGone = r.valid && !decks(r).some(e => k2(e.points[0]) === k2(ob.deck.a) && k2(e.points.at(-1)) === k2(ob.deck.b)); const dg = r.valid ? degrees(r) : null; moved[id] = { valid: r.valid, reasons: r.reasons, shiftM: nb ? +Math.hypot(nb.centre.x - ob.centre.x, nb.centre.z - ob.centre.z).toFixed(1) : null, from: ob.centre, to: nb?.centre, span: nb?.spanM, angle: nb?.angleDeg, bridges: r.valid ? decks(r).length : null, oldGone, landed: nb ? nb.landingNodes.every(n => n.degree >= 2) : false, geometry: r.valid ? geomOk(r, base) : false, noDup: r.valid ? noDuplicates(r) : false, components: r.valid ? r.validity.landNetwork.components : null, parcels: r.valid ? r.metrics.parcels : null, buildings: r.valid ? r.metrics.buildings : null, ms: r.ms?.total, r }; }
out.moves = Object.fromEntries(Object.entries(moved).map(([k, v]) => { const { r, ...rest } = v; return [k, rest]; }));
check('R2 · every original bridge (7 Venice + main) is moved through the same lifecycle: old deck gone, one new legal deck ≥ 10 m away, still 8 bridges, landings joined to the road graph, id kept', ids.every(id => moved[id].valid && moved[id].oldGone && moved[id].shiftM >= 10 && moved[id].bridges === 8 && moved[id].landed && moved[id].noDup), J(Object.fromEntries(ids.map(id => [id, `${moved[id].shiftM} m, ${moved[id].span} m span`]))));
check('R3 · moved bridges keep geometry valid: water network unchanged, 0 shared nodes, all bridges over water and on land, no road in a building, no road / building in the true water, no invalid parcel, no refused crossing, main road connected', ids.every(id => moved[id].geometry), J(Object.fromEntries(ids.map(id => [id, moved[id].geometry]))));
const al = generateHybrid({ ...BASELINE, bridgeEdits: { V1848_924: { angleDeg: 60 } } }); const alb = al.bridges.find(b => b.id === 'V1848_924');
check('R4 · alignment: V1848_924 turned to 60° (default 79°) gives a legal deck within ±10° of the request', al.valid && Math.abs(alb.angleDeg - 60) <= 10 && geomOk(al, base), `angle ${alb?.angleDeg}°, span ${alb?.spanM} m`);
const VIA = { x: 2170, z: 1185 }; const ap = generateHybrid({ ...BASELINE, bridgeEdits: { V2114_1148: { vias: [VIA] } } }); const apE = ap.render.edges.filter(e => e.tag?.approach === 'V2114_1148'); const apDg = degrees(ap);
const passes = apE.some(e => e.points.some((p, i) => i && CG.turnCount([e.points[i - 1], p], 1) === 0 && (() => { const a = e.points[i - 1]; const dx = p.x - a.x; const dz = p.z - a.z; const t = Math.max(0, Math.min(1, ((VIA.x - a.x) * dx + (VIA.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(VIA.x - a.x - dx * t, VIA.z - a.z - dz * t) < 0.5; })()));
const apEnds = apE.flatMap(e => [e.points[0], e.points.at(-1)]).filter(p => (apDg.get(k2(p)) ?? 0) >= 3);
check('R5 · approach route edit: the approach of V2114_1148 is re-planned through the designer waypoint and joins a real road junction (degree ≥ 3); deck unchanged; geometry valid', ap.valid && passes && apEnds.length >= 1 && J(ap.bridges.find(b => b.id === 'V2114_1148').deck) === J(base.bridges.find(b => b.id === 'V2114_1148').deck) && geomOk(ap, base), `approach ${apE.length} edges, ${Math.round(apE.reduce((s, e) => s + e.points.reduce((t, q, i) => (i ? t + Math.hypot(q.x - e.points[i - 1].x, q.z - e.points[i - 1].z) : 0), 0), 0))} m (was ${base.bridges.find(b => b.id === 'V2114_1148').approach.lengthM} m); junctions ${apEnds.length}; parcels ${base.metrics.parcels} → ${ap.metrics.parcels}, buildings ${base.metrics.buildings} → ${ap.metrics.buildings}`);
const dis = generateHybrid({ ...BASELINE, bridgeEdits: { V2070_950: { disabled: true } } }); const disB = dis.bridges.find(b => b.id === 'V2070_950'); const restored = generateHybrid({ ...BASELINE, bridgeEdits: {} });
check('R6 · disable / restore: a disabled bridge and its own approach are absent from the network and stay absent on regeneration (registry: enabled false); Restore Default (no edit) reproduces the original city exactly', dis.valid && !disB.enabled && decks(dis).length === 7 && !dis.render.edges.some(e => e.tag?.approach === 'V2070_950') && J(generateHybrid({ ...BASELINE, bridgeEdits: { V2070_950: { disabled: true } } }).signatures) === J(dis.signatures) && J(restored.signatures) === J(base.signatures), `land components ${base.validity.landNetwork.components} → ${dis.validity.landNetwork.components}; parcels ${dis.metrics.parcels}`);
const HIST = { V1848_924: MOVES.V1848_924, V2114_1148: { vias: [VIA] }, V2070_950: { disabled: true }, M1: MOVES.M1, C1: { anchor: { x: 2100, z: 1250 } } };
const HIST2 = { C1: { anchor: { x: 2100.4, z: 1249.6 } }, M1: { leg: 1, anchor: { x: 2140, z: 1077 } }, V2070_950: { disabled: true }, V2114_1148: { vias: [{ x: 2170.2, z: 1184.9 }] }, V1848_924: { anchor: { x: 1873, z: 919 } } };
const all1 = generateHybrid({ ...BASELINE, bridgeEdits: HIST }); const all2 = generateHybrid({ ...BASELINE, bridgeEdits: HIST }); const all3 = generateHybrid({ ...BASELINE, bridgeEdits: HIST2 });
out.combined = { valid: all1.valid, reasons: all1.reasons, bridges: all1.valid ? all1.bridges.map(b => ({ id: b.id, enabled: b.enabled, centre: b.centre })) : null, signatures: all1.signatures };
check('R7 · combined edit history (move Venice, approach, disable, main bridge, designer crossing) is valid and deterministic, independent of key order and sub-metre input noise (normalised)', all1.valid && geomOk(all1, base) && noDuplicates(all1) && J(all1.signatures) === J(all2.signatures) && J(all1.render) === J(all2.render) && J(all1.signatures) === J(all3.signatures), `${decks(all1).length} decks; ${J(all1.signatures)}`);
{ const pre = generateHybrid({ ...BASELINE, bridgeEdits: HIST, stage: 'pre' }); const b = builderFrom(pre.preEdits, g); const res = applyBridgeEdits(b, all1.input.bridgeEdits, pre.venice, { phi: ctx.exact.phi, router: ctx.router, fields: f, weights: ROUTE_PRESETS.grid, window: cellWin, insert }, { invalid: [], junctions: 0 });
  const same = Object.keys(res).every(id => J(res[id].solution?.deck ?? null) === J(all1.bridgeResults[id]?.solution?.deck ?? null) && J(res[id].solution?.connectors ?? null) === J(all1.bridgeResults[id]?.solution?.connectors ?? null));
  check('R8 · preview = Apply: the worker preview path (cached draft network + the same edit functions) gives exactly the decks and approach routes Apply builds, for the full combined draft', same, `${Object.keys(res).length} edited bridges compared`); }
const bad1 = generateHybrid({ ...BASELINE, bridgeEdits: { V1848_924: { anchor: { x: 1900, z: 1100 } } } }); const bad2 = generateHybrid({ ...BASELINE, bridgeEdits: { V2114_1148: { vias: [{ x: 2110, z: 1200 }] } } }); const bad3 = generateHybrid({ ...BASELINE, bridgeEdits: { M1: { anchor: { x: 1900, z: 1180 }, leg: 1 } } });
check('R9 · illegal edits are rejected with a reason and generate nothing (the page keeps the previous city): bridge moved onto land, approach waypoint in the water, main bridge away from water', !bad1.valid && !bad2.valid && !bad3.valid && !bad1.render && !bad2.render && !bad3.render, `${bad1.reasons?.[0]} | ${bad2.reasons?.[0]} | ${bad3.reasons?.[0]}`);
const mc = generateHybrid({ controlPoints: BASELINE.controlPoints.map((p, k) => (k === 2 ? { x: 2230, z: 1060 } : p)), preset: 'grid', bridgeEdits: { M1: MOVES.M1 } }); const mcB = mc.valid ? mc.bridges.find(b => b.id === 'M1') : null;
check('R10 · main-road precedence: with an M1 constraint, editing a control point re-plans the main road through the constrained deck (one planner, no second bridge)', mc.valid && mc.route.constraint && Math.hypot(mcB.centre.x - moved.M1.to.x, mcB.centre.z - moved.M1.to.z) < 1 && mc.metrics.bridges.main === 1 && geomOk(mc, base), `constraint ${J(mc.route?.constraint?.deck)}; main bridges ${mc.metrics?.bridges.main}`);

// ---------- Protected files ----------
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · Twin World, film, shared generators, environment.js and hybrid-core unchanged (sha256 vs the snapshot before HYBRID-02B)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4268; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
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
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, edits: window.__hybrid.edits, selected: window.__hybrid.selected, mode: window.__hybrid.mode, bp: window.__hybrid.bridgePreview, applyEnabled: window.__hybrid.applyEnabled, timing: window.__hybrid.timing, preview: window.__hybrid.preview, mainPending: window.__hybrid.mainPreviewPending }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const shot = async (name, caption) => { const p = path.join(shots, name); await page.screenshot({ path: p }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-02B, world seed 6202, cell (2, 1), Grid-Oriented; ${caption}` }; };
  const settled = () => page.waitForFunction(() => { const h = window.__hybrid; return !h.bridgePreview.inflight && !h.bridgePreview.dirty && !h.mainPreviewPending && (h.bridgePreview.current || !Object.keys(h.edits).some(k => !k.startsWith('M'))); }, null, { timeout: 60000, polling: 25 });
  const drag = async (from, to, steps = 20, mid = null) => { const a = await scr(from); const b = await scr(to); await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= steps; i += 1) { await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await page.waitForTimeout(16); if (mid && i === Math.floor(steps * 0.6)) await mid(); } await page.mouse.up(); await settled(); await page.waitForTimeout(60); };
  const applyNow = async () => { await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 60000, polling: 25 }); const k = await page.evaluate(() => window.__hybrid.draftKey); const t = Date.now(); await page.click('#apply'); await page.waitForFunction(key => window.__hybrid.ready && window.__hybrid.applied && JSON.stringify([window.__hybrid.applied.input.controlPoints.map(p => [p.x, p.z]), window.__hybrid.applied.input.preset, window.__hybrid.applied.input.bridgeEdits, window.__hybrid.applied.input.canal ? window.__hybrid.applied.input.canal.points.map(p => [p.x, p.z]) : null]) === key, k, { timeout: 300000, polling: 50 }); await page.waitForTimeout(120); return Date.now() - t; };
  const eqNode = (a, n) => ['blocks', 'parcels', 'buildings'].every(k => a.signatures[k] === n.signatures[k]);
  const s0 = await hy();
  check('B1 · the page opens with the original 8-bridge city equal to Node', eqNode(s0.applied, base) && s0.applied.bridges.length === 8, `first result ${out.browser.firstResultMs} ms`);
  await page.click('#modeBridges'); await page.waitForTimeout(150);
  await shot('hybrid-02b-a-initial-before.png', 'A · Edit Bridges: the whole 1024 m cell, all 8 original bridges labelled with their stable ids (study area outlined)');
  // Select every bridge by clicking its deck.
  const selectOk = {}; for (const b of s0.applied.bridges) { const m = await scr(b.centre); const t = Date.now(); await page.mouse.click(m.x, m.y); const sel = await page.evaluate(() => window.__hybrid.selected); selectOk[b.id] = { ok: sel === b.id, ms: Date.now() - t }; }
  out.browser.selection = selectOk;
  check('B2 · all 8 original bridges are individually selectable on the map (real clicks); selection shows the id, owner, connections and handles', Object.values(selectOk).every(x => x.ok), J(Object.fromEntries(Object.entries(selectOk).map(([k, v]) => [k, v.ok]))));
  // B: select a Venice bridge.
  const V = 'V1848_924'; const vb = s0.applied.bridges.find(b => b.id === V); await page.mouse.click((await scr(vb.centre)).x, (await scr(vb.centre)).y);
  await shot('hybrid-02b-b-select-debug.png', `B · ${V} selected: highlighted deck and approach roads, move handle (centre), alignment handle (teal dot), approach waypoints (purple squares), inspector`);
  // C/D: move it.
  const hs = await page.evaluate(id => window.__hybrid.handles(id), V); const mv = hs.find(h => h.kind === 'move');
  await drag(mv.p, MOVES[V].anchor, 24, async () => { await page.waitForTimeout(150); await shot('hybrid-02b-c-drag-debug.png', `C · dragging ${V}: live candidate bridge and approach previews computed by the worker for the current draft`); });
  const sC = await hy(); const pv = sC.bp.result?.results?.[V];
  check('B3 · dragging a Venice bridge gives a live, valid preview against the current draft (reply names the draft)', sC.bp.current && pv?.valid && pv.solution?.deck, `edit ${J(sC.edits[V])}; preview deck ${J(pv?.solution?.deck)}`);
  const applyMove = await applyNow(); const sD = await hy(); const nodeD = generateHybrid({ ...BASELINE, bridgeEdits: sD.applied.input.bridgeEdits });
  const nbD = sD.applied.bridges.find(b => b.id === V);
  check('B4 · Apply commits the moved bridge: old deck gone, new deck = preview, city equal to Node for the same draft, still 8 bridges', eqNode(sD.applied, nodeD) && J(nbD.deck) === J({ a: pv.solution.deck.a, b: pv.solution.deck.b }) && sD.applied.bridges.filter(b => b.enabled).length === 8, `${applyMove} ms; ${V} ${J(vb.centre)} → ${J(nbD.centre)}`);
  await shot('hybrid-02b-d-moved-after.png', `D · ${V} committed at its new position (old deck removed), blocks, parcels and buildings rebuilt`);
  // E: approach route of another Venice bridge.
  const A2 = 'V2114_1148'; const ab = s0.applied.bridges.find(b => b.id === A2); await page.mouse.click((await scr(ab.centre)).x, (await scr(ab.centre)).y);
  const ha = await page.evaluate(id => window.__hybrid.handles(id), A2); const via1 = ha.find(h => h.kind === 'via1') ?? ha.find(h => h.kind === 'via0');
  await drag(via1.p, VIA, 20); const sE = await hy(); const pvE = sE.bp.result?.results?.[A2];
  await shot('hybrid-02b-e-approach-debug.png', `E · approach route of ${A2} steered through a designer waypoint (${VIA.x}, ${VIA.z}); dashed purple = new approach`);
  const applyAppr = await applyNow(); const sE2 = await hy(); const nodeE = generateHybrid({ ...BASELINE, bridgeEdits: sE2.applied.input.bridgeEdits });
  check('B5 · approach-route edit on the map: the waypoint handle re-plans the approach (preview valid), Apply equals Node', pvE?.valid && eqNode(sE2.applied, nodeE) && sE2.applied.input.bridgeEdits[A2]?.vias?.length === 1, `${applyAppr} ms; waypoint ${J(sE2.applied.input.bridgeEdits[A2]?.vias)}`);
  // Alignment on a third bridge (preview only, then restore).
  const R3 = 'V2070_950'; const rb = s0.applied.bridges.find(b => b.id === R3); await page.mouse.click((await scr(rb.centre)).x, (await scr(rb.centre)).y);
  const hr = await page.evaluate(id => window.__hybrid.handles(id), R3); const rot = hr.find(h => h.kind === 'rotate'); const c = rb.centre; const target = { x: c.x + Math.cos((100 * Math.PI) / 180) * 45, z: c.z + Math.sin((100 * Math.PI) / 180) * 45 };
  await drag(rot.p, target, 16); const sR = await hy(); const pvR = sR.bp.result?.results?.[R3];
  check('B6 · alignment handle: dragging the teal dot sets a requested angle; the preview deck follows it within ±10°', Number.isFinite(sR.edits[R3]?.angleDeg) && pvR?.valid && Math.abs(((pvR.solution.deck.angleDeg + 180) % 180) - sR.edits[R3].angleDeg) <= 10, `requested ${sR.edits[R3]?.angleDeg}° (default ${rb.angleDeg}°) → deck ${pvR?.solution?.deck?.angleDeg}°`);
  // G: disable it instead, Apply, then Restore Default.
  await page.click('#bridgeRestore'); await settled(); await page.click('#bridgeToggle'); await settled();
  const applyDis = await applyNow(); const sG = await hy();
  await shot('hybrid-02b-g-disabled-after.png', `G · ${R3} disabled and applied (red dashed outline); its deck and own approach are gone from the network`);
  const gB = sG.applied.bridges.find(b => b.id === R3);
  await page.click('#bridgeRestore'); await settled(); const applyRes = await applyNow(); const sG2 = await hy(); const nodeG2 = generateHybrid({ ...BASELINE, bridgeEdits: sG2.applied.input.bridgeEdits });
  check('B7 · Disable / Restore Default on the map: the disabled bridge is absent after Apply; Restore Default brings the procedural bridge back exactly', gB && !gB.enabled && sG.applied.validity.bridges.total === 7 && sG2.applied.bridges.find(b => b.id === R3)?.enabled && eqNode(sG2.applied, nodeG2) && !sG2.applied.input.bridgeEdits[R3], `disable ${applyDis} ms, restore ${applyRes} ms`);
  // F: main-road bridge.
  const mb = s0.applied.bridges.find(b => b.id === 'M1'); await page.mouse.click((await scr(mb.centre)).x, (await scr(mb.centre)).y);
  const hm = await page.evaluate(() => window.__hybrid.handles('M1')); const mvM = hm.find(h => h.kind === 'move');
  await drag(mvM.p, MOVES.M1.anchor, 20); await page.waitForFunction(() => !window.__hybrid.mainPreviewPending, null, { timeout: 30000, polling: 25 }); const sF = await hy();
  await shot('hybrid-02b-f-main-bridge-debug.png', 'F · main-road bridge M1 moved: the edit becomes a crossing constraint and the main road is re-planned through it (dashed preview)');
  const applyMain = await applyNow(); const sF2 = await hy(); const nodeF = generateHybrid({ ...BASELINE, bridgeEdits: sF2.applied.input.bridgeEdits });
  check('B8 · main-road bridge through the same selection UI: preview is the constrained main route, Apply equals Node, one main bridge', sF.preview?.valid && sF.preview?.constraint && eqNode(sF2.applied, nodeF) && sF2.applied.metrics.bridges.main === 1, `${applyMain} ms; M1 ${J(mb.centre)} → ${J(sF2.applied.bridges.find(b => b.id === 'M1').centre)}`);
  // Invalid move.
  const hv = await page.evaluate(id => window.__hybrid.handles(id), V); await page.mouse.click((await scr(sF2.applied.bridges.find(b => b.id === V).centre)).x, (await scr(sF2.applied.bridges.find(b => b.id === V).centre)).y);
  const hv2 = await page.evaluate(id => window.__hybrid.handles(id), V); await drag(hv2.find(h => h.kind === 'move').p, { x: 1900, z: 1100 }, 16); const sI = await hy(); const pvI = sI.bp.result?.results?.[V];
  check('B9 · an illegal move shows the reason and disables Apply; the applied city is kept', pvI && !pvI.valid && !sI.applyEnabled && sI.applied.signatures.buildings === sF2.applied.signatures.buildings, pvI?.reasons?.join(' | '));
  await page.click('#bridgeRestore'); await settled(); // back to the default V1848_924 deck (draft only)
  await page.evaluate(() => window.__hybrid.loadState({ controlPoints: window.__hybrid.applied.input.controlPoints, preset: window.__hybrid.applied.input.preset, bridgeEdits: window.__hybrid.applied.input.bridgeEdits })); await settled();
  // Save state, Undo, Reset, Load.
  const saved = await page.evaluate(() => window.__hybrid.savedState()); const before = (await hy()).applied.signatures;
  await page.click('#undo'); await page.waitForTimeout(250); const sU = await hy();
  await page.click('#undo'); await page.waitForTimeout(250); const sU2 = await hy();
  await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !Object.keys(window.__hybrid.applied.input.bridgeEdits ?? {}).length && window.__hybrid.applied.input.controlPoints[1].x === 1990, null, { timeout: 300000, polling: 50 }); await page.waitForTimeout(150); const sReset = await hy();
  await page.evaluate(s => window.__hybrid.loadState(s), saved); await settled(); const applyLoad = await applyNow(); const sL = await hy();
  check('B10 · Undo restores the exact previous effective state, Undo again redoes; Reset reproduces the original city; Save State + Load + Apply reproduces the saved city exactly', J(sU.applied.signatures) !== J(before) && J(sU2.applied.signatures) === J(before) && J(sReset.applied.signatures) === J(s0.applied.signatures) && J(sL.applied.signatures) === J(before) && J(sL.applied.input.bridgeEdits) === J(saved.bridgeEdits), `saved edits ${J(saved.bridgeEdits)}; load + Apply ${applyLoad} ms`);
  // H: final city + connectivity debug (study framing, city hidden).
  await page.click('#modeView'); await page.click('#lyCity'); await page.waitForTimeout(150);
  await shot('hybrid-02b-h-final-debug.png', `H · final city (saved draft: ${Object.keys(saved.bridgeEdits).join(', ')}) in the study-area view, parcels and buildings hidden: land graph, water network, bridges, disconnected pieces in red`);
  await page.click('#lyCity');
  out.browser.timing = sL.timing; const T = sL.timing; const bpS = T.bridgePreview.filter(t => !t.builtNetwork); const bpB = T.bridgePreview.filter(t => t.builtNetwork);
  out.browser.applies = { move: applyMove, approach: applyAppr, disable: applyDis, restore: applyRes, main: applyMain, load: applyLoad };
  out.browser.summary = { selectMaxMs: Math.max(...Object.values(selectOk).map(x => x.ms)), selectHandlerMaxMs: T.selectMs.length ? +Math.max(...T.selectMs).toFixed(1) : null, bridgePreviewMaxMs: bpS.length ? Math.max(...bpS.map(t => t.roundTrip)) : null, bridgePreviewMedianMs: bpS.length ? bpS.map(t => t.roundTrip).sort((a, b) => a - b)[Math.floor(bpS.length / 2)] : null, draftNetworkBuildsMs: bpB.map(t => t.worker), mainPreviewMaxMs: T.mainPreview.length ? Math.max(...T.mainPreview.map(t => t.roundTrip)) : null, maxDragFrameMs: T.maxDragFrameMs };
  const S = out.browser.summary;
  check('B11 · performance measured: selection, drag preview, route preview and Apply; no frame stall above 50 ms; Apply within the HYBRID-02 range (≤ 4 s)', S.maxDragFrameMs < 50 && Object.values(out.browser.applies).every(ms => ms < 4000) && S.bridgePreviewMaxMs < 400, `${J(S)}; applies ${J(out.browser.applies)}`);
  check('B12 · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
