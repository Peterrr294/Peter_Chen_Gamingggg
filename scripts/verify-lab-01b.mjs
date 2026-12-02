// LAB-01B verification: Which trips does the bridge serve? (experiments/urban-futures-lab/)
// Node data checks + real browser checks on the dev server and on the production build (vite preview of dist/).
// Writes ONLY experiments/urban-futures-lab/evidence/lab-01b-verification.json and new lab-01b-*.png screenshots.
// Run `npm run build` first (V12 checks the built page).
import { readFile, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)).href);
const LABDIR = path.join(root, 'experiments/urban-futures-lab');
const OUT = path.join(LABDIR, 'evidence/lab-01b-verification.json');
const SHOTS = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-02');
const J = x => JSON.stringify(x); const r1 = v => Math.round(v * 10) / 10;
const out = { task: 'LAB-01B verification', testedAt: new Date().toISOString(), checks: [], performance: {}, exploration: [], screenshots: {} };
const check = (id, name, pass, detail = '') => { out.checks.push({ id, name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id} · ${name}${detail ? `  ·  ${String(detail).slice(0, 240)}` : ''}`); };
const readJ = async f => JSON.parse(await readFile(f, 'utf8'));
const sha = async f => createHash('sha256').update(await readFile(f)).digest('hex');
const exists = async p => { try { await access(p); return true; } catch { return false; } };

const DOCS = path.join(root, 'docs/procedural-mini-world/A-City-of-Cities');
const DS = await readJ(path.join(DOCS, 'LAB-01A1-OD-DATASET.json')); const MX = await readJ(path.join(DOCS, 'LAB-01A-SCENARIO-MATRIX.json'));
const LAB = await readJ(path.join(LABDIR, 'data/lab.json'));
const S = await mod('experiments/hybrid-dual-mobility/scenario.js');
const IDS = ['X0-S0', 'X0-S1', 'P1-S0', 'P1-S1', 'P2-S0', 'P2-S1'];
const NORTH = ['N-W', 'N-C', 'N-E']; const SOUTH = ['S-W', 'S-C', 'S-E'];
// registered convention (LAB-01A1-OD-PROTOCOL §4), recomputed independently of the page
const expectCat = p => { if (!p.usesC2.P1 && !p.usesC2.P2) return 'unused'; const a = p.networkM.P1; const b = p.networkM.P2; const d = Math.abs(a - b); return d >= 10 && d >= 0.1 * Math.min(a, b) ? (a < b ? 'p1' : 'p2') : 'same'; };

// ================= V1 · data provenance (Node) =================
{
  const scen = {}; for (const id of IDS) { const s = await readJ(path.join(LABDIR, `data/scenario-${id}.json`)); scen[id] = S.geometryHash(s.render) === MX.runs[id].geometryHash && J(s.signatures) === J(MX.runs[id].signatures); }
  const srcOk = LAB.sources.matrix.sha256 === await sha(path.join(DOCS, 'LAB-01A-SCENARIO-MATRIX.json')) && LAB.sources.dataset.sha256 === await sha(path.join(DOCS, 'LAB-01A1-OD-DATASET.json'));
  const same = J(LAB.routes) === J(DS.routes) && J(LAB.pairs) === J(DS.pairs) && Object.keys(DS.anchors).every(k => LAB.anchors[k].x === DS.anchors[k].x && LAB.anchors[k].z === DS.anchors[k].z && J(LAB.anchors[k].perScenario) === J(DS.anchors[k].perScenario));
  const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js'); const CF = await mod('experiments/hybrid-dual-mobility/canalField.js');
  const c = G.contextFor(G.STUDY, LAB.canal); const W = await readJ(path.join(LABDIR, 'data/water.json'));
  const waterSame = J(CF.regionsWith(c.terrain.fields, G.studyWindow(), c.exact.phi).water) === J(W.water);
  check('V1', 'data provenance: the six exported cities have the LAB-01A geometry hashes and signatures; routes, pairs and anchors equal the LAB-01A.1 dataset; source files unchanged since export; water = HYBRID worker regions (regionsWith on phi_total)', Object.values(scen).every(Boolean) && srcOk && same && waterSame, J({ scen, srcOk, same, waterSame }));
}

// ================= V7 (data part) · matrix convention =================
const nine = DS.pairs.filter(p => !p.historical);
const catMap = { 'P1 shorter': 'p1', 'P2 shorter': 'p2', 'no meaningful difference': 'same' };
const convOk = nine.every(p => { const e = expectCat(p); return e === 'unused' ? p.convention === 'no meaningful difference' : catMap[p.convention] === e; });

// ================= browser =================
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href);
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const DEV = 4310; const PROD = 4311; const PAGE = '/experiments/urban-futures-lab/index.html';
const distOk = await exists(path.join(root, 'dist/experiments/urban-futures-lab/index.html'));
const dev = start([], DEV); const prod = distOk ? start(['preview'], PROD) : null;
let browser; const errors = [];
try {
  for (let i = 0; i < 120 && !((await ready(`http://127.0.0.1:${DEV}${PAGE}`)) && (!prod || (await ready(`http://127.0.0.1:${PROD}${PAGE}`)))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const open = async (port, vp = { width: 1920, height: 1080 }) => {
    const p = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 1 })).newPage();
    p.on('pageerror', x => errors.push(`${port}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${port}: ${x.text()}`); });
    const t0 = Date.now(); await p.goto(`http://127.0.0.1:${port}${PAGE}`); await p.waitForFunction(() => window.__lab?.ready, null, { timeout: 60000 }); const readyMs = Date.now() - t0;
    await p.waitForFunction(() => window.__lab.prefetched, null, { timeout: 60000 }); return { p, readyMs, prefetchMs: Date.now() - t0 };
  };
  const clickPair = async (p, id) => { if (id === 'H') await p.click('#histBtn'); else { const [n, s] = id.split('>'); await p.click(`#northBtns button[data-k="${n}"]`); await p.click(`#southBtns button[data-k="${s}"]`); } };
  const setState = async (p, id, crossing, program) => { await clickPair(p, id); await p.click(`#crossBtns button[data-k="${crossing}"]`); await p.click(`#progBtns button[data-k="${program}"]`); await p.waitForFunction(([c, g]) => window.__lab.state.crossing === c && window.__lab.state.program === g && window.__lab.lastCheck.route, [crossing, program]); };
  const readState = p => p.evaluate(() => {
    const t = {}; document.querySelectorAll('#trip tr[data-k]').forEach(tr => { t[tr.dataset.k] = Object.fromEntries([...tr.querySelectorAll('td[data-f]')].map(td => [td.dataset.f, td.textContent])); });
    return { table: t, o: document.querySelector('#trip [data-f="o"]')?.textContent, d: document.querySelector('#trip [data-f="d"]')?.textContent, title: document.querySelector('#tripTitle').textContent, reading: document.querySelector('#trip [data-f="reading"]')?.textContent, drawn: window.__lab.drawn.routes, anchors: window.__lab.drawn.anchors, check: window.__lab.lastCheck, state: { ...window.__lab.state, viewed: undefined, pairsViewed: undefined } };
  });
  const f1 = v => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // ---------- dev: all 60 states ----------
  const { p, readyMs, prefetchMs } = await open(DEV); out.performance.dev = { readyMs, prefetchMs };
  const bad = []; let n = 0; const selMs = [];
  for (const pr of DS.pairs) for (const crossing of ['X0', 'P1', 'P2']) for (const program of ['S0', 'S1']) {
    const t0 = Date.now(); await setState(p, pr.id, crossing, program); selMs.push(Date.now() - t0); const st = await readState(p); n += 1; const sid = `${crossing}-${program}`;
    for (const k of ['X0', 'P1', 'P2']) { const rec = DS.routes[`${k}-${program}`][pr.id]; const row = st.table[k];
      if (row.net !== f1(rec.networkM)) bad.push(`${pr.id} ${sid} ${k} net ${row.net} != ${rec.networkM}`);
      if (k !== 'X0' && row.c2 !== (rec.bridgesUsed.includes('C2') ? 'yes' : 'no')) bad.push(`${pr.id} ${sid} ${k} c2`);
      if (row.conn !== (rec.reachable ? 'connected' : 'no route')) bad.push(`${pr.id} ${sid} ${k} conn`);
      if (k !== 'X0') { const eff = r1(rec.networkM - DS.routes[`X0-${program}`][pr.id].networkM); if (row.eff !== `${eff > 0 ? '+' : ''}${f1(eff)}`) bad.push(`${pr.id} ${sid} ${k} eff ${row.eff} != ${eff}`); }
      if (st.drawn[k] && J(st.drawn[k].points) !== J(rec.points)) bad.push(`${pr.id} ${sid} ${k} drawn polyline`); }
    if (!st.drawn[crossing]?.selected) bad.push(`${pr.id} ${sid} selected route not drawn`);
    if (!st.check.route.ok || !st.check.hash.ok) bad.push(`${pr.id} ${sid} in-page landRoute / hash`);
    const oA = DS.anchors[pr.origin]; const dA = DS.anchors[pr.destination]; const so = oA.perScenario[sid]; const sd = dA.perScenario[sid];
    if (!st.o.includes(`(${oA.x}, ${oA.z})`) || !st.o.includes(`(${so.point.x}, ${so.point.z})`) || !st.o.includes(`access ${f1(so.offsetM)} m`)) bad.push(`${pr.id} ${sid} origin text`);
    if (!st.d.includes(`(${dA.x}, ${dA.z})`) || !st.d.includes(`(${sd.point.x}, ${sd.point.z})`) || !st.d.includes(`access ${f1(sd.offsetM)} m`)) bad.push(`${pr.id} ${sid} destination text`);
    if (J(st.anchors[pr.origin]?.snapped) !== J(so.point) || J(st.anchors[pr.destination]?.snapped) !== J(sd.point)) bad.push(`${pr.id} ${sid} drawn snap`);
  }
  check('V2', 'displayed numbers = recorded data: 10 pairs × 3 crossings × 2 programs = 60 states set by real clicks; every network distance, change against no crossing, C2 use and connectivity in the table equals the LAB-01A.1 dataset', bad.filter(b => !/polyline|landRoute|text|snap/.test(b)).length === 0 && n === 60, J({ states: n, mismatches: bad.slice(0, 6) }));
  check('V3', 'every drawn route polyline equals the recorded path geometry, and the selected route recomputed in the browser with HYBRID landRoute on the loaded city equals the recorded route (60 / 60)', !bad.some(b => /polyline|landRoute|not drawn/.test(b)), J(bad.filter(b => /polyline|landRoute|not drawn/.test(b)).slice(0, 4)));
  check('V4', 'O/D coordinates and snapping: fixed coordinates, snapped road points and access offsets shown and drawn equal the dataset in every state; snapped points identical in all six cities (8 / 8 anchors)', !bad.some(b => /text|snap/.test(b)) && Object.values(DS.anchors).every(a => new Set(Object.values(a.perScenario).map(J)).size === 1), J(bad.filter(b => /text|snap/.test(b)).slice(0, 4)));
  out.performance.selectionMs = { median: selMs.sort((a, b) => a - b)[Math.floor(selMs.length / 2)], max: Math.max(...selMs), note: 'three real clicks per state (pair, crossing, program), wall clock incl. Playwright' };

  // ---------- V5 nine combinations via the matrix + V6 historical separate ----------
  const cells = await p.evaluate(() => [...document.querySelectorAll('#matrix button')].map(b => ({ pair: b.dataset.pair, cat: b.dataset.cat, diff: Number(b.dataset.diff), text: b.textContent })));
  const clicked = []; for (const c of cells) { await p.click(`#matrix button[data-pair="${c.pair}"]`); await p.waitForFunction(id => window.__lab.lastCheck.route?.pair === id, c.pair); const s = await p.evaluate(() => ({ n: window.__lab.state.north, s: window.__lab.state.south, h: window.__lab.state.historical, pressed: document.querySelector('#matrix button[aria-pressed="true"]')?.dataset.pair })); clicked.push(s.n && s.s && `${s.n}>${s.s}` === c.pair && !s.h && s.pressed === c.pair); }
  const nineIds = NORTH.flatMap(a => SOUTH.map(b => `${a}>${b}`));
  check('V5', 'all nine formal north-to-south combinations are in the matrix exactly once and each cell click selects its pair and updates the map', cells.length === 9 && J(cells.map(c => c.pair).sort()) === J(nineIds.sort()) && clicked.every(Boolean), J({ cells: cells.length, clicked: clicked.filter(Boolean).length }));
  await p.click('#histBtn'); await p.waitForFunction(() => window.__lab.lastCheck.route?.pair === 'H');
  const hs = await p.evaluate(() => ({ title: document.querySelector('#tripTitle').textContent, pressedMatrix: document.querySelectorAll('#matrix button[aria-pressed="true"]').length, pressedBank: document.querySelectorAll('#northBtns button[aria-pressed="true"], #southBtns button[aria-pressed="true"]').length, hist: document.querySelector('#histBtn').getAttribute('aria-pressed') }));
  check('V6', 'the historical O/D pair is separate: not a matrix cell, selected only by its own button (or its map points), titled as "not one of the nine", no bank or matrix selection while shown', !cells.some(c => c.pair === 'H') && /not one of the nine/.test(hs.title) && hs.pressedMatrix === 0 && hs.pressedBank === 0 && hs.hist === 'true', J(hs));

  // ---------- V7 no regeneration ----------
  const res = await p.evaluate(() => performance.getEntriesByType('resource').map(e => e.name));
  const forbidden = res.filter(u => /hybridGenerator|hybridWorker|seed-terrain|NetworkGenerator|ParcelGenerator|BuildingGenerator|growing-world|consequencesWorker/.test(u));
  const hybridLoaded = res.filter(u => /hybrid-dual-mobility/.test(u)).map(u => u.split('/').pop().split('?')[0]);
  const switchMs = []; for (const k of ['P1', 'P2', 'X0', 'P2', 'P1', 'X0']) { const t = await p.evaluate(async c => { const t0 = performance.now(); await window.__lab.select({ crossing: c }); return performance.now() - t0; }, k); switchMs.push(Math.round(t * 10) / 10); }
  out.performance.crossingSwitchMs = switchMs; out.performance.drawMs = await p.evaluate(() => window.__lab.timing.draw.slice(-20)); out.performance.scenarioLoadMs = await p.evaluate(() => window.__lab.timing.load);
  check('V7', 'crossing selection does not regenerate the city: no generator, worker or seed-terrain module is requested (only HYBRID scenario.js, for checks); switching reads recorded cities (≤ 50 ms each after prefetch)', forbidden.length === 0 && hybridLoaded.every(f => f === 'scenario.js') && Math.max(...switchMs) <= 50, J({ forbidden, hybridLoaded: [...new Set(hybridLoaded)], switchMs }));

  // ---------- V8 matrix signs and thresholds ----------
  const mOk = cells.map(c => { const pr = DS.pairs.find(x => x.id === c.pair); return c.diff === r1(pr.networkM.P1 - pr.networkM.P2) && c.cat === expectCat(pr); });
  check('V8', 'difference matrix: value = P1 − P2 network metres (sign checked), category by the registered tolerance (≥ 10 m and ≥ 10 % of the shorter route) recomputed independently, "neither added crossing used" exactly where both routes avoid C2; the dataset convention agrees', mOk.every(Boolean) && convOk, J(cells.map(c => `${c.pair}:${c.cat}:${c.diff}`)));

  // ---------- V9 geometry against the correct baseline ----------
  const gBad = [];
  for (const program of ['S0', 'S1']) for (const crossing of ['P1', 'P2']) {
    await setState(p, 'N-C>S-C', crossing, program); const g = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#geom [data-f]')].map(e => [e.dataset.f, e.textContent])));
    const rec = DS.geometry[`${crossing}vsX0-${program}`]; const ex = LAB.changes[`${crossing}vsX0-${program}`];
    if (!g.lots.startsWith(`${rec.lots.meaningfulCount}:`)) gBad.push(`${crossing}-${program} lots ${g.lots}`);
    if (!(rec.buildings.meaningfulCount ? g.blds.startsWith(`${rec.buildings.meaningfulCount} `) : g.blds === 'none')) gBad.push(`${crossing}-${program} buildings ${g.blds}`);
    if (!g.prog.startsWith(`${rec.programLotOverlapM2} m²`) || rec.programLotOverlapM2 !== 0) gBad.push(`${crossing}-${program} program`);
    if (ex.baseline !== `X0-${program}`) gBad.push(`${crossing}-${program} baseline ${ex.baseline}`);
    // the exported before / after polygons really are in the X0 and crossing cities of the same program
    const sx = await readJ(path.join(LABDIR, `data/scenario-X0-${program}.json`)); const sc = await readJ(path.join(LABDIR, `data/scenario-${crossing}-${program}.json`));
    for (const m of ex.lots.meaningful) if (!sx.render.parcels.some(q => J(q.polygon) === J(m.before)) || !sc.render.parcels.some(q => J(q.polygon) === J(m.after))) gBad.push(`${crossing}-${program} lot polygon provenance`);
    for (const m of ex.buildings.meaningful) if (!sx.render.buildings.some(q => J(q.polygon) === J(m.before)) || !sc.render.buildings.some(q => J(q.polygon) === J(m.after))) gBad.push(`${crossing}-${program} building polygon provenance`);
  }
  const keysOk = Object.keys(LAB.changes).every(k => /vsX0-S[01]$/.test(k));
  const p1 = DS.geometry['P1vsX0-S1']; const p2 = DS.geometry['P2vsX0-S1'];
  check('V9', 'geometric change is measured against the matching no-crossing city (same program), never P1 against P2; shown values = dataset: P1 1 lot (non-programmed) + 2 buildings, P2 0 / 0; programmed land affected 0 m²; exported polygons exist in the X0 and crossing cities', gBad.length === 0 && keysOk && p1.lots.meaningfulCount === 1 && p1.buildings.meaningfulCount === 2 && p2.lots.meaningfulCount === 0 && p2.buildings.meaningfulCount === 0, J({ gBad, keysOk }));

  // ---------- V10 rendering = HYBRID world coordinates ----------
  await setState(p, 'N-E>S-E', 'P1', 'S1'); await p.evaluate(() => window.__lab.fit());
  const geo = await p.evaluate(() => {
    // each drawn route (selected and the two comparison routes) against the land edges of ITS OWN recorded city
    const L = window.__lab; const segsOf = id => L.city(id).render.edges.filter(e => e.kind === 'road' || e.kind === 'bridgeCandidate').flatMap(e => e.points.slice(1).map((b, i) => [e.points[i], b]));
    const dist = (q, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / L2)) : 0; return Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z); };
    let worst = 0; let n = 0; for (const [k, r] of Object.entries(L.drawn.routes)) { const segs = segsOf(`${k}-${L.state.program}`); for (const q of r.points) { n += 1; worst = Math.max(worst, Math.min(...segs.map(([a, b]) => dist(q, a, b)))); } }
    let rt = 0; for (const k of Object.keys(L.LAB.anchors)) { const a = L.LAB.anchors[k]; const w = L.toWorld(L.toScreen(a)); rt = Math.max(rt, Math.hypot(w.x - a.x, w.z - a.z)); }
    const cv = document.getElementById('map'); const c = cv.getContext('2d'); const px = q => { const s = L.toScreen(q); return [...c.getImageData(Math.round(s.x * L.view.dpr), Math.round(s.y * L.view.dpr), 1, 1).data]; };
    const deck = L.drawn.c2.deck; const mid = { x: (deck.a.x + deck.b.x) / 2, z: (deck.a.z + deck.b.z) / 2 };
    return { routeVertices: n, worstOffNetworkM: worst, roundTripM: rt, anchorPixel: px(L.LAB.anchors['N-E']), deckPixel: px(mid), hash: L.lastCheck.hash };
  });
  const dark = c => c[0] < 60 && c[1] < 60 && c[2] < 70; const p1col = c => c[0] > 160 && c[1] < 110 && c[2] < 70; // --ink, --p1 #c4501a
  check('V10', 'read-only rendering uses HYBRID world coordinates: every drawn route vertex lies on a road or bridge edge of the loaded generated city (≤ 0.05 m); screen ↔ world round trip exact; the selected anchor and the P1 deck are drawn at their world positions (pixel colour); loaded geometry hash = LAB-01A', geo.worstOffNetworkM <= 0.05 && geo.roundTripM < 1e-6 && dark(geo.anchorPixel) && (p1col(geo.deckPixel) || dark(geo.deckPixel)) && geo.hash.ok, J(geo));

  // ---------- phase 9 exploration with screenshots ----------
  const shot = async (pg, name, caption) => { await pg.screenshot({ path: path.join(SHOTS, name) }); out.screenshots[name] = { path: `docs/assets/screenshots/procedural-mini-world/${name}`, caption }; };
  const explore = async (id, crossing, name, why) => { await setState(p, id, crossing, 'S1'); await p.evaluate(() => window.__lab.fit()); const st = await readState(p); out.exploration.push({ step: why, pair: id, crossing, reading: st.reading, routes: Object.fromEntries(['X0', 'P1', 'P2'].map(k => [k, st.table[k].net])) }); await shot(p, name, `LAB-01B · seed 6202 · ${id} · ${crossing} · south bank Mixed Use (as F) · ${why}`); };
  const ex1 = nine.find(x => expectCat(x) === 'p1').id; const ex2 = nine.find(x => expectCat(x) === 'p2' && x.id === 'N-C>S-C')?.id ?? nine.find(x => expectCat(x) === 'p2').id; const ex3 = nine.find(x => expectCat(x) === 'unused').id;
  await explore(ex1, 'P1', 'lab-01b-p1-shorter-after.png', '1 · a trip where P1 is shorter');
  await explore(ex2, 'P2', 'lab-01b-p2-shorter-after.png', '2 · change destinations: a trip where P2 is shorter');
  await explore(ex3, 'P2', 'lab-01b-neither-used-after.png', '3 · a trip where neither added crossing is used');
  await setState(p, ex2, 'P1', 'S1'); await p.evaluate(() => { const L = window.__lab; L.view.s = 9; const c = { x: 2046, z: 1232 }; L.view.ox = c.x - L.view.w / 2 / L.view.s; L.view.oz = c.z - L.view.h / 2 / L.view.s; L.select({}); });
  await shot(p, 'lab-01b-p1-geometry-debug.png', 'LAB-01B · seed 6202 · P1 against no crossing (S1): the one re-cut lot and two shifted buildings (magenta dashed = before, solid = after), outside the programmed lots');
  const ex3Reading = out.exploration[2].reading; const p3 = DS.pairs.find(x => x.id === ex3);
  check('V11', 'exploration: a P1-shorter trip, a P2-shorter trip and a trip with neither added crossing used are reachable; the reading for the last one states that neither crossing is on the shortest route and that all three distances are equal', out.exploration.length === 3 && /Neither added crossing is on the shortest route/.test(ex3Reading) && ex3Reading.includes(`${f1(p3.networkM.X0)} m`), J(out.exploration.map(e => `${e.pair}/${e.crossing}`)));

  // ---------- V12 layouts ----------
  const layout = async vp => { const { p: q } = await open(DEV, vp); await setState(q, 'N-C>S-C', 'P2', 'S1'); const L = await q.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); const m = r('map'); const nm = r('notMeasured'); return { overflowX: document.documentElement.scrollWidth > window.innerWidth, mapW: m.width / window.innerWidth, mapH: m.height / window.innerHeight, notMeasuredVisible: nm.top >= 0 && nm.bottom <= window.innerHeight, matrixVisible: r('matrix').bottom <= window.innerHeight }; }); if (vp.width === 1440) await shot(q, 'lab-01b-1440-after.png', 'LAB-01B · seed 6202 · N-C>S-C · P2 · 1440 × 900 layout'); await q.context().close(); return L; };
  const l1 = await layout({ width: 1920, height: 1080 }); const l2 = await layout({ width: 1440, height: 900 });
  const lOk = L => !L.overflowX && L.mapW >= 0.4 && L.mapH >= 0.8 && L.notMeasuredVisible && L.matrixVisible;
  check('V12', 'desktop layouts 1920 × 1080 and 1440 × 900: no horizontal overflow, the map is the main element (≥ 40 % of the width, ≥ 80 % of the height), the matrix and the "Not measured" list are visible without scrolling', lOk(l1) && lOk(l2), J({ l1920: l1, l1440: l2 }));

  // ---------- V13 production build ----------
  if (prod) { const { p: q, readyMs: rm } = await open(PROD); out.performance.prod = { readyMs: rm }; const pb = []; for (const id of ['N-E>S-E', 'N-C>S-C', 'N-W>S-W', 'H']) for (const c of ['X0', 'P1', 'P2']) { await setState(q, id, c, 'S1'); const st = await readState(q); if (st.table[c].net !== f1(DS.routes[`${c}-S1`][id].networkM) || !st.check.route.ok || !st.check.hash.ok || J(st.drawn[c].points) !== J(DS.routes[`${c}-S1`][id].points)) pb.push(`${id} ${c}`); }
    check('V13', 'production build (vite preview of dist/): the page loads, and 12 states show the recorded numbers and routes with the in-page hash and landRoute checks passing', pb.length === 0, J({ readyMs: rm, mismatches: pb })); }
  else check('V13', 'production build present (run npm run build first)', false, 'dist/experiments/urban-futures-lab/index.html missing');
  check('V14', 'no browser errors on any page', errors.length === 0, J(errors.slice(0, 5)));
} finally { if (browser) await browser.close(); dev.kill(); if (prod) prod.kill(); }

// ================= V15 · protected files =================
{
  const base = await readJ(path.join(LABDIR, 'evidence/lab-01b-protected-baseline.json')); const changed = [];
  for (const [f, h] of Object.entries(base.files)) { const cur = await exists(path.join(root, f)) ? await sha(path.join(root, f)) : 'missing'; if (cur !== h) changed.push(f); }
  const prot = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => l.match(/^([0-9a-f]{64}) [ *]?(.+)$/)).filter(Boolean); const pc = [];
  for (const [, h, f] of prot) if (await sha(path.join(root, f.trim())) !== h) pc.push(f);
  const vite = (await readFile(path.join(root, 'vite.config.js'), 'utf8')).includes("urbanFuturesLab: 'experiments/urban-futures-lab/index.html'");
  check('V15', 'no protected file or generator modified: 95 protected files (snapshot) and all HYBRID, hybrid-core, exhibition and LAB-01A / A.1 data files equal their pre-LAB-01B hashes; the only expected change is one build input in vite.config.js', pc.length === 0 && changed.filter(f => f !== 'vite.config.js').length === 0 && vite, J({ protected: prot.length, protectedChanged: pc, baseline: Object.keys(base.files).length, changed }));
}
await writeFile(OUT, `${JSON.stringify(out, null, 2)}\n`);
const failed = out.checks.filter(c => !c.pass).length;
console.log(`\nLAB-01B: ${out.checks.length - failed} of ${out.checks.length} passed · ${path.relative(root, OUT)}`);
process.exitCode = failed ? 1 : 0;
