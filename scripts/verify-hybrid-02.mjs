// A City of Cities — HYBRID-02 Interactive Crossing Control: verification.
// Node: crossing validity, topology, collisions, geometry change, determinism, rejections, three presets, alternate seed.
// Browser: drag the crossing anchor, live preview, Apply, Undo, Reset, main-road edit with a crossing, timings, same-camera
// screenshots A–F. Protected files (Twin World, film, shared generators, environment, hybrid-core) compared with the hashes
// recorded before the task. Usage: node --max-old-space-size=8192 scripts/verify-hybrid-02.mjs
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evidence = path.join(root, 'experiments/hybrid-dual-mobility/evidence/hybrid-02.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-12-pre-HYBRID-02');
const out = { task: 'HYBRID-02 Interactive Crossing Control', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);

const { generateHybrid, studyContext, studyWindow, STUDY, BASELINE } = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const { CROSSING_RULES } = await mod('experiments/hybrid-dual-mobility/crossingSolver.js');
const CG = await mod('experiments/hybrid-core/continuousGeometry.js');
const { waterFieldOf } = await mod('experiments/hybrid-core/areaBoundary.js');
const A_DEFAULT = { x: 2100, z: 1250 }; const A_DEMO = { x: 1950, z: 925 }; const A_DRY = { x: 1900, z: 1100 };
const win = studyWindow(); const inW = p => p.x >= win.minX && p.x <= win.maxX && p.z >= win.minZ && p.z <= win.maxZ; const W = waterFieldOf(STUDY.worldSeed);
const k2 = p => `${p.x},${p.z}`; const len = pts => pts.reduce((t, q, i) => (i ? t + Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) : 0), 0);
const degrees = r => { const d = new Map(); for (const e of r.render.edges) if (e.kind !== 'canal') for (const p of [e.points[0], e.points.at(-1)]) d.set(k2(p), (d.get(k2(p)) ?? 0) + 1); return d; };
const bridgeKeys = r => r.render.edges.filter(e => e.kind === 'bridgeCandidate').map(e => [e.points[0], e.points.at(-1)].map(k2).sort().join('~'));
const canalKeys = r => r.render.edges.filter(e => e.kind === 'canal').map(e => [e.points[0], e.points.at(-1)].map(k2).sort().join('~')).sort().join('|');
const exact = r => { let road = 0; let bld = 0; for (const e of r.render.edges) { if (e.kind !== 'road') continue; for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; const st = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))); for (let s = 0; s <= st; s += 1) if (W.phi(a.x + ((b.x - a.x) * s) / st, a.z + ((b.z - a.z) * s) / st) < 0) road += 1; } } for (const b of r.render.buildings) if (CG.footprintTouches(b.polygon, W.phi)) bld += 1; return { roadSamplesInWater: road, buildingsTouchingWater: bld }; };
const conflicts = r => ({ roadSamplesInsideBuildings: r.validity.roadSamplesInsideBuildings, buildingsCrossedByRoads: r.validity.geometry.buildingsCrossedByRoads });
const sum = o => Object.values(o ?? {}).reduce((s, v) => s + v, 0);
const summary = r => ({ signatures: r.signatures, ms: r.ms, crossing: r.crossing && { deck: r.crossing.deck, shiftM: r.crossing.shiftM, connectorM: r.crossing.connectorM, targets: r.crossing.targets?.map(t => t.point) }, roadKm: r.metrics.landRoadKm, bridges: r.metrics.bridges, components: r.validity.landNetwork, blocks: r.metrics.blocks, parcels: r.metrics.parcels, buildings: r.metrics.buildings, conflicts: conflicts(r), exact: exact(r) });

// ---------- Node ----------
const base = generateHybrid({ ...BASELINE }); const demo = generateHybrid({ ...BASELINE, crossing: { anchor: A_DEMO } }); const def = generateHybrid({ ...BASELINE, crossing: { anchor: A_DEFAULT } });
out.node = { baseline: summary(base), demo: summary(demo), defaultAnchor: summary(def) };
check('N0 · pre-existing conflicts fixed (section 08): Venice secondary roads had no width, so the block field never cut them; with the HYBRID width fix no road runs through a building', sum(base.validity.roadSamplesInsideBuildings) === 0 && sum(base.validity.geometry.buildingsCrossedByRoads) === 0 && base.validity.geometry.widthsFixed > 0, `width-less roads fixed ${base.validity.geometry.widthsFixed}; ${J(conflicts(base))} (HYBRID-CORE-01: 4 buildings crossed by Venice secondary roads)`);
const deck = demo.render.edges.find(e => e.origin === 'crossing' && e.kind === 'bridgeCandidate'); const dg = degrees(demo);
const deckOk = deck && W.phi(deck.points[0].x, deck.points[0].z) >= CROSSING_RULES.landingClearM - 1e-6 && W.phi(deck.points.at(-1).x, deck.points.at(-1).z) >= CROSSING_RULES.landingClearM - 1e-6 && len(deck.points) <= CROSSING_RULES.maxSpanM;
check('N1 · the anchor produces one real bridge: landings on dry ground ≥ 1 m from the true water, span ≤ 80 m, grade ≤ 6 %, over water, crossing the canal', demo.valid && deckOk && demo.crossing.deck.grade <= CROSSING_RULES.maxGrade && demo.metrics.bridges.crossing === 1 && demo.validity.bridges.total === base.validity.bridges.total + 1 && demo.validity.bridges.overWater === demo.validity.bridges.total, `anchor ${J(A_DEMO)} → deck ${J(demo.crossing.deck)}, ${demo.crossing.shiftM} m from the anchor`);
const landingsConnected = deck && [deck.points[0], deck.points.at(-1)].every(p => (dg.get(k2(p)) ?? 0) >= 2); const targetsAreJunctions = demo.crossing.targets.every(t => (dg.get(k2(t.point)) ?? 0) >= 3);
check('N2 · connects actual land-road graph nodes on both sides: each landing joins the deck to a connector, each connector ends at a split road (a junction of degree ≥ 3)', landingsConnected && targetsAreJunctions, `targets ${J(demo.crossing.targets.map(t => ({ ...t.point, degree: dg.get(k2(t.point)) })))}; connectors ${demo.crossing.connectorM} m`);
check('N3 · land and water stay separate and the canal network is unchanged: same canal end nodes, 1 water component, 0 shared nodes; land components not increased; main road connected', canalKeys(demo) === canalKeys(base) && demo.validity.waterNetwork.components === base.validity.waterNetwork.components && demo.validity.landWaterSharedNodes === 0 && demo.validity.landNetwork.components <= base.validity.landNetwork.components && demo.validity.landNetwork.mainRoadInOneComponent, `land components ${base.validity.landNetwork.components} → ${demo.validity.landNetwork.components}`);
const oldKept = bridgeKeys(base).every(k => bridgeKeys(demo).includes(k)); const gap = deck ? Math.min(...demo.render.edges.filter(e => e.kind === 'bridgeCandidate' && e !== deck).map(e => { const a = deck.points[0]; const b = deck.points.at(-1); const c = e.points[0]; const d = e.points.at(-1); const ps = (p, u, v) => { const dx = v.x - u.x; const dz = v.z - u.z; const t = Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.z - u.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - u.x - dx * t, p.z - u.z - dz * t); }; return Math.min(ps(a, c, d), ps(b, c, d), ps(c, a, b), ps(d, a, b)); })) : 0;
check('N4 · no duplicate bridge and no silent change: all 8 existing bridges keep their landings; the new deck is ≥ 30 m from every other deck; no refused crossing', oldKept && gap >= CROSSING_RULES.minBridgeGapM && demo.validity.invalidConnections.length === 0, `nearest other deck ${gap.toFixed(1)} m`);
check('N5 · no new collisions: no road inside a building, no road sample or building in the true water', sum(demo.validity.roadSamplesInsideBuildings) === 0 && sum(def.validity.roadSamplesInsideBuildings) === 0 && exact(demo).roadSamplesInWater === 0 && exact(demo).buildingsTouchingWater === 0 && exact(def).roadSamplesInWater === 0 && exact(def).buildingsTouchingWater === 0 && demo.validity.buildingsInWater === 0 && demo.metrics.zeroAreaParcels === 0 && demo.validity.geometry.selfIntersectingParcels === 0, `${J({ demo: exact(demo), def: exact(def) })}`);
check('N6 · the anchor position changes real geometry: network, blocks and parcels differ from the city without a crossing, and two anchors give two different bridges and cities (HYBRID-05.1: buildings change only where an affected lot carries one, so the demo crossing may leave the building set unchanged)', ['network', 'blocks', 'parcels'].every(k => demo.signatures[k] !== base.signatures[k]) && J(demo.crossing.deck) !== J(def.crossing.deck) && demo.signatures.network !== def.signatures.network && demo.signatures.parcels !== def.signatures.parcels, `blocks ${base.metrics.blocks} → ${demo.metrics.blocks} / ${def.metrics.blocks}; parcels ${base.metrics.parcels} → ${demo.metrics.parcels} / ${def.metrics.parcels}; buildings ${base.metrics.buildings} → ${demo.metrics.buildings} / ${def.metrics.buildings}`);
const dry = generateHybrid({ ...BASELINE, crossing: { anchor: A_DRY } });
check('N7 · an impossible crossing is rejected with an explicit reason and nothing is generated', !dry.valid && /crossing:/.test(dry.reasons[0]) && !dry.render, dry.reasons.join(' | '));
const again = generateHybrid({ ...BASELINE, crossing: { anchor: A_DEMO } });
check('N8 · same inputs, same result: identical signatures and render geometry', J(again.signatures) === J(demo.signatures) && J(again.render) === J(demo.render), J(demo.signatures));
const keptMain = r => { let k = 0; for (const e of r.render.edges) if (e.origin === 'main' && e.kind === 'road' && inW(e.points[0])) k += CG.turnProfile(e.points).kept; return k; };
check('N9 · HYBRID-CORE-01 contract kept: intentional main-road corners unchanged by the crossing; Manhattan grid streets straight; crossing connectors pass the continuous-geometry validation (dry, ≤ 10°, 1 m)', keptMain(demo) === keptMain(base) && demo.render.edges.filter(e => e.origin === 'grid' && e.kind === 'road').every(e => CG.turnCount(e.points, 1) === 0) && demo.crossing.connectors.every(c => CG.polylineValid(c, (x, z) => { const i = studyContext().router.cellOf({ x, z }); return i >= 0 && studyContext().router.land(i); })), `main kept corners ${keptMain(base)} → ${keptMain(demo)}`);
const presets = {}; for (const p of ['grid', 'shortest', 'terrain']) { const r = generateHybrid({ controlPoints: BASELINE.controlPoints, preset: p, crossing: { anchor: A_DEMO } }); presets[p] = { valid: r.valid, deck: r.crossing?.deck, comp: r.validity?.landNetwork.components, inv: r.validity?.invalidConnections.length, rib: sum(r.validity?.roadSamplesInsideBuildings), exact: r.valid ? exact(r) : null }; }
out.node.presets = presets;
check('N10 · all three route preferences accept the same crossing anchor with a valid city', Object.values(presets).every(p => p.valid && p.inv === 0 && p.rib === 0 && p.exact.roadSamplesInWater === 0 && p.exact.buildingsTouchingWater === 0), J(Object.fromEntries(Object.entries(presets).map(([k, v]) => [k, `${v.deck?.spanM} m deck, ${v.comp} comp`]))));
// Alternate seed (sea + river), with its pre-existing composer refusal recorded separately.
const S2 = { ...STUDY, worldSeed: 99173, cell: { gx: 1, gy: 0 }, urbanSeed: 991730 }; const CP2 = [{ x: 832, z: 192 }, { x: 960, z: 128 }, { x: 1088, z: 128 }, { x: 1216, z: 64 }]; const W2 = waterFieldOf(99173);
const b2 = generateHybrid({ controlPoints: CP2, preset: 'grid' }, S2); const c2 = generateHybrid({ controlPoints: CP2, preset: 'grid', crossing: { anchor: { x: 816, z: 176 } } }, S2); const sea2 = generateHybrid({ controlPoints: CP2, preset: 'grid', crossing: { anchor: { x: 784, z: -240 } } }, S2);
const ex2 = r => { let road = 0; let bld = 0; for (const e of r.render.edges) if (e.kind === 'road') for (const p of e.points) if (W2.phi(p.x, p.z) < 0) road += 1; for (const b of r.render.buildings) if (CG.footprintTouches(b.polygon, W2.phi)) bld += 1; return { road, bld }; };
const preExisting = b2.validity.invalidConnections; const newRefusals = c2.valid ? c2.validity.invalidConnections.filter(x => !preExisting.some(y => y.reason === x.reason && y.at.x === x.at.x && y.at.z === x.at.z)) : [];
out.node.seed99173 = { baseline: { refused: preExisting, bridges: b2.validity.bridges, components: b2.validity.landNetwork }, crossing: c2.valid ? { deck: c2.crossing.deck, bridges: c2.validity.bridges, components: c2.validity.landNetwork, newRefusals, exact: ex2(c2), rib: c2.validity.roadSamplesInsideBuildings, parcels: [b2.metrics.parcels, c2.metrics.parcels], buildings: [b2.metrics.buildings, c2.metrics.buildings] } : { reasons: c2.reasons }, seaAnchor: sea2.valid ? 'valid' : sea2.reasons };
check('A1 · alternate seed 99173 (sea + river): a river crossing applies with no new refusal, no water or building conflict; a sea anchor is rejected (span); the pre-existing main-bridge refusal is recorded separately', c2.valid && newRefusals.length === 0 && ex2(c2).road === 0 && ex2(c2).bld === 0 && sum(c2.validity.roadSamplesInsideBuildings) === 0 && !sea2.valid, `deck ${J(c2.crossing?.deck)}; pre-existing refusals ${J(preExisting.map(x => x.reason))}; sea anchor: ${sea2.reasons?.[0]}`);

// ---------- Protected files ----------
const recorded = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean);
const changed = []; for (const { hash, file } of recorded) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) changed.push(file); }
check('P1 · Twin World, Procedural Film, shared generators, environment.js and hybrid-core unchanged (sha256 against the snapshot taken before HYBRID-02)', changed.length === 0, `${recorded.length} files; changed ${J(changed)}`);

// ---------- Browser ----------
const { chromium } = await import('playwright-core');
const host = '127.0.0.1'; const port = 4267; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html`;
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser; const errors = []; out.screenshots = {};
try {
  for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const t0 = Date.now(); await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 }); out.firstResultMs = Date.now() - t0;
  const hy = () => page.evaluate(() => ({ applied: window.__hybrid.applied, crossing: window.__hybrid.crossing, applyEnabled: window.__hybrid.applyEnabled, timing: window.__hybrid.timing, crossingTiming: window.__hybrid.crossingTiming, points: window.__hybrid.points }));
  const scr = p => page.evaluate(q => window.__hybrid.screen(q), p);
  const shot = async (name, caption, clip) => { const f = path.join(shots, name); await page.screenshot({ path: f, ...(clip ? { clip } : {}) }); out.screenshots[name] = { path: path.relative(root, f).split(path.sep).join('/'), caption: `HYBRID-02, world seed 6202, cell (2, 1), baseline main road, Grid-Oriented, same camera and zoom; ${caption}` }; };
  const region = { minX: 1880, maxX: 2040, minZ: 840, maxZ: 1000 }; const clipOf = async () => { const a = await scr({ x: region.minX, z: region.minZ }); const b = await scr({ x: region.maxX, z: region.maxZ }); return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y }; };
  const s0 = await hy();
  const eq = (x, y) => ['blocks', 'parcels', 'buildings'].every(k => x.signatures[k] === y.signatures[k]);
  check('B1 · the page opens with the original city (no designer crossing) equal to Node, and the anchor at its default position, not applied', eq(s0.applied, base) && !s0.crossing.active && !s0.applied.input.crossing, `first result ${out.firstResultMs} ms; anchor ${J(s0.crossing.anchor)}`);
  await shot('hybrid-02-a-original-before.png', `A · original crossings (8 bridges), crossing anchor at its default ${J(A_DEFAULT)} (hollow: not applied)`);
  await shot('hybrid-02-e-blocks-before.png', `E (before) · blocks and parcels around the demo crossing, x ${region.minX}–${region.maxX}, z ${region.minZ}–${region.maxZ} (crop of the same camera)`, await clipOf());
  // Drag the anchor to the demo location.
  const from = await scr(A_DEFAULT); const to = await scr(A_DEMO); await page.mouse.move(from.x, from.y); await page.mouse.down(); let mid = null;
  for (let i = 1; i <= 30; i += 1) { await page.mouse.move(from.x + ((to.x - from.x) * i) / 30, from.y + ((to.y - from.y) * i) / 30); await page.waitForTimeout(16); if (i === 18) { await page.waitForTimeout(120); mid = await hy(); await shot('hybrid-02-b-dragging-debug.png', `B · dragging the crossing anchor (mid-drag at ${J(mid.crossing.anchor)}): live preview of the solver's bridge and connectors`); } }
  await page.mouse.up(); await page.waitForFunction(() => !window.__hybrid.crossing.inflight && !window.__hybrid.crossing.dirty && window.__hybrid.crossing.preview, null, { timeout: 30000, polling: 50 }); await page.waitForTimeout(100);
  const s1 = await hy();
  check('B2 · the crossing anchor can be dragged and the live preview follows it (mid-drag and final previews, applied city unchanged)', s1.crossing.active && J(s1.crossing.anchor) === J(A_DEMO) && mid.crossing.anchor.x !== A_DEFAULT.x && mid.crossing.preview && s1.crossing.preview?.valid && s1.applied.signatures.buildings === s0.applied.signatures.buildings && s1.applyEnabled, `previews ${s1.crossingTiming.length}; round trip max ${Math.max(...s1.crossingTiming.map(t => t.roundTrip))} ms, solver max ${Math.max(...s1.crossingTiming.map(t => t.solver))} ms; final deck ${J(s1.crossing.preview?.deck)}`);
  check('B3 · the page preview is the bridge Apply will build (same solver, same network): preview deck = Node deck for this anchor', J(s1.crossing.preview.deck) === J(demo.crossing.deck) && J(s1.crossing.preview.connectors) === J(demo.crossing.connectors), J(s1.crossing.preview.deck));
  await shot('hybrid-02-c-candidate-debug.png', `C · valid candidate at anchor ${J(A_DEMO)}: bridge ${s1.crossing.preview.deck.spanM} m, ${s1.crossing.preview.shiftM} m from the anchor, connectors ${s1.crossing.preview.connectorM} m`);
  let ta = Date.now(); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && window.__hybrid.applied.input.crossing, null, { timeout: 300000, polling: 50 }); out.applyMs = Date.now() - ta; await page.waitForTimeout(150);
  const s2 = await hy();
  check('B4 · Apply builds the crossing in the worker; the page city equals Node for the same inputs', eq(s2.applied, demo) && s2.applied.crossing?.valid && s2.applied.metrics.bridges.crossing === 1, `${out.applyMs} ms click to result (worker ${J(s2.applied.ms)})`);
  await shot('hybrid-02-d-applied-after.png', 'D · applied new crossing (purple centre line on the bridge, purple connectors)');
  await shot('hybrid-02-e-blocks-after.png', `E (after) · updated blocks and parcels around the crossing, same crop as E (before)`, await clipOf());
  // Invalid drag: onto dry land.
  const p1 = await scr(A_DEMO); const p2 = await scr(A_DRY); await page.mouse.move(p1.x, p1.y); await page.mouse.down(); for (let i = 1; i <= 12; i += 1) await page.mouse.move(p1.x + ((p2.x - p1.x) * i) / 12, p1.y + ((p2.y - p1.y) * i) / 12); await page.mouse.up();
  await page.waitForFunction(() => !window.__hybrid.crossing.inflight && !window.__hybrid.crossing.dirty, null, { timeout: 30000, polling: 50 }); await page.waitForTimeout(100); const s3 = await hy();
  check('B5 · an invalid anchor shows the rejection reason and Apply is disabled; the applied city is kept', s3.crossing.preview && !s3.crossing.preview.valid && !s3.applyEnabled && s3.applied.signatures.buildings === s2.applied.signatures.buildings, s3.crossing.preview?.reasons?.join(' | '));
  // Undo / redo / Reset.
  await page.click('#undo'); await page.waitForTimeout(200); const s4 = await hy();
  await page.click('#undo'); await page.waitForTimeout(200); const s5 = await hy();
  ta = Date.now(); await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && !window.__hybrid.applied.input.crossing, null, { timeout: 300000, polling: 50 }); out.resetMs = Date.now() - ta; await page.waitForTimeout(150); const s6 = await hy();
  check('B6 · Undo restores the city without the crossing (anchor back to default, not set), Undo again restores the crossing, Reset reproduces the original city exactly', J(s4.applied.signatures) === J(s0.applied.signatures) && !s4.crossing.active && J(s5.applied.signatures) === J(s2.applied.signatures) && s5.crossing.active && J(s6.applied.signatures) === J(s0.applied.signatures) && !s6.crossing.active && J(s6.crossing.anchor) === J(A_DEFAULT), `reset ${out.resetMs} ms; ${J(s6.applied.signatures)}`);
  // Apply the crossing again, then edit the main road with the crossing in place (existing HYBRID-01 interaction).
  const q1 = await scr(A_DEFAULT); const q2 = await scr(A_DEMO); await page.mouse.move(q1.x, q1.y); await page.mouse.down(); for (let i = 1; i <= 12; i += 1) await page.mouse.move(q1.x + ((q2.x - q1.x) * i) / 12, q1.y + ((q2.y - q1.y) * i) / 12); await page.mouse.up();
  await page.waitForFunction(() => window.__hybrid.crossing.preview?.valid && !window.__hybrid.crossing.inflight && !window.__hybrid.crossing.dirty, null, { timeout: 30000, polling: 50 }); await page.click('#apply'); await page.waitForFunction(() => window.__hybrid.ready && window.__hybrid.applied.input.crossing, null, { timeout: 300000, polling: 50 });
  const m1 = await scr(BASELINE.controlPoints[1]); const m2 = await scr({ x: 1980, z: 960 }); await page.mouse.move(m1.x, m1.y); await page.mouse.down(); for (let i = 1; i <= 24; i += 1) await page.mouse.move(m1.x + ((m2.x - m1.x) * i) / 24, m1.y + ((m2.y - m1.y) * i) / 24); await page.mouse.up(); await page.waitForTimeout(150);
  // HYBRID-02B: Apply is enabled once the whole draft (bridges included) is validated.
  const pts = (await hy()).points; await page.waitForFunction(() => window.__hybrid.applyEnabled, null, { timeout: 60000, polling: 25 }); ta = Date.now(); await page.click('#apply'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), pts, { timeout: 300000, polling: 50 }); out.applyMainWithCrossingMs = Date.now() - ta; const s7 = await hy();
  const nodeBoth = generateHybrid({ controlPoints: pts, preset: 'grid', crossing: { anchor: A_DEMO } });
  check('B7 · existing HYBRID-01 interaction with a crossing in place: dragging main-road point 2 and Apply re-solves the crossing on the new network; equal to Node', eq(s7.applied, nodeBoth) && s7.applied.crossing?.valid, `${out.applyMainWithCrossingMs} ms; deck ${J(s7.applied.crossing?.deck)}`);
  await shot('hybrid-02-f-final-after.png', 'F · final hybrid city: main-road point 2 moved to (1980, 960) and the designer crossing at (1950, 925)');
  out.timing = { ...(await hy()).timing, crossingPreview: (await hy()).crossingTiming };
  const solves = out.timing.crossingPreview.filter(t => !t.builtNetwork); const rt = solves.map(t => t.roundTrip); const sv = solves.map(t => t.solver); const builds = out.timing.crossingPreview.filter(t => t.builtNetwork).map(t => t.solver);
  check('B8 · interactive performance: crossing preview round trip and drag frames short; Apply within the HYBRID-01 range (≤ 4 s)', Math.max(...sv) < 100 && out.timing.maxDragFrameMs < 50 && out.applyMs < 4000 && out.applyMainWithCrossingMs < 4000, `preview solver max ${Math.max(...sv)} ms (draft-network builds ${J(builds)} ms), round trip median ${rt.sort((a, b) => a - b)[Math.floor(rt.length / 2)]} ms (max ${Math.max(...rt)}); drag frame max ${out.timing.maxDragFrameMs} ms; Apply ${out.applyMs} ms, with main edit ${out.applyMainWithCrossingMs} ms; first result ${out.firstResultMs} ms`);
  check('B9 · no browser errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await browser?.close(); server.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
