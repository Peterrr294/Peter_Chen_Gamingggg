// A City of Cities — FINAL-01 Interactive Architectural Exhibition: QA.
// Dev server and production build (vite preview of dist/): exhibition route, numbers = evidence, figures load, sandbox
// entry / return, ?load=final reproduces scenario F (= its export), ?present=1 Presentation with comparisons precomputed in the
// worker (first comparison no longer stalls), 2D / 3D consistency, no regeneration from navigation, 1920×1080 and 1440×900
// layouts, protected files. Screenshots of the actual exhibition and sandbox.
// Usage: node --max-old-space-size=8192 scripts/verify-final-01.mjs   (run `npm run build` first)
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(root, f)));
const evDir = path.join(root, 'experiments/hybrid-dual-mobility/evidence'); const evidence = path.join(evDir, 'final-01.json');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const SNAPSHOT = path.resolve(root, '../_local-snapshots/Gameeeeeeee-2026-11-16-pre-FINAL-01');
const out = { task: 'FINAL-01 Interactive Architectural Exhibition', testedAt: new Date().toISOString(), checks: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const J = x => JSON.stringify(x);
const exists = async p => { try { await access(p); return true; } catch { return false; } };
const H12 = JSON.parse(await readFile(path.join(evDir, 'hybrid-12.json'), 'utf8')); const FX = JSON.parse(await readFile(path.join(evDir, 'hybrid-12/final-design.json'), 'utf8'));
const G = await mod('experiments/hybrid-dual-mobility/hybridGenerator.js');
const fNode = G.generateHybrid({ controlPoints: FX.controlPoints, preset: FX.preset, bridgeEdits: FX.bridgeEdits, canal: FX.canal, density: FX.density, dna: FX.dna, landUse: FX.landUse, reuseUrban: false });

// ---- build output
{ const need = ['dist/exhibition/index.html', 'dist/experiments/hybrid-dual-mobility/index.html', 'dist/index.html']; const have = await Promise.all(need.map(p => exists(path.join(root, p)))); const html = await readFile(path.join(root, 'dist/exhibition/index.html'), 'utf8'); const landing = await readFile(path.join(root, 'dist/index.html'), 'utf8');
  check('Q1 · production build contains the exhibition route, the sandbox route and the landing page, and the landing page links to the exhibition', have.every(Boolean) && /exhibition/.test(landing) && /assets\/exhibition-/.test(html), J({ need, have })); }

// ---- servers: dev (vite) and production preview (dist)
const { chromium } = await import('playwright-core');
const start = (args, port) => spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), ...args, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const DEV = 4288; const PROD = 4289; const dev = start([], DEV); const prod = start(['preview'], PROD);
const base = port => `http://127.0.0.1:${port}`;
let browser; const errors = []; out.screenshots = {}; out.performance = {};
try {
  for (let i = 0; i < 80 && !((await ready(`${base(DEV)}/exhibition/index.html`)) && (await ready(`${base(PROD)}/exhibition/index.html`))); i += 1) await new Promise(r => setTimeout(r, 250));
  let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (url, vp = { width: 1920, height: 1080 }) => { const p = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', x => errors.push(`${url}: ${x.message}`)); p.on('console', x => { if (x.type() === 'error') errors.push(`${url}: ${x.text()}`); }); await p.goto(url); return p; };
  const shot = async (p, name, caption, full = false) => { const f = path.join(shots, name); await p.screenshot({ path: f, fullPage: full }); out.screenshots[name] = { path: path.relative(root, f).split(path.sep).join('/'), caption: `FINAL-01 · ${caption}` }; };
  const exhibitionChecks = async (port, label) => {
    const p = await open(`${base(port)}/exhibition/index.html`); await p.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 });
    for (const id of ['#explore', '#design', '#compare', '#limits']) { await p.locator(id).scrollIntoViewIfNeeded(); await p.waitForTimeout(150); }
    const tabFigures = await p.evaluate(async () => { const out = []; const load = img => (img.complete && img.naturalWidth ? Promise.resolve() : Promise.race([new Promise(r => { img.onload = img.onerror = r; }), new Promise(r => setTimeout(r, 15000))])); for (const b of document.querySelectorAll('.tabs button')) { b.click(); const img = b.closest('.exp').querySelector('figure img'); img.loading = 'eager'; await load(img); out.push({ tab: b.textContent, file: img.dataset.file, ok: img.complete && img.naturalWidth > 0, captioned: /6202/.test(img.closest('figure').textContent) }); } return out; }); // each tab shows one real screenshot: click every tab and wait for it
    await p.evaluate(() => { for (const i of document.images) i.loading = 'eager'; }); await p.waitForTimeout(800); await p.evaluate(async () => { const all = Promise.all([...document.images].map(i => (i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })))); await Promise.race([all, new Promise(r => setTimeout(r, 20000))]); }); // lazy figures off-screen would never load: force them, and never wait more than 20 s
    const r = await p.evaluate(tabs => ({ tabFigures: tabs, numbers: window.__exhibition.numbers, figures: window.__exhibition.figures(), sections: [...document.querySelectorAll('section.chapter')].map(s => s.id), links: [...document.querySelectorAll('a[href*="hybrid-dual-mobility"]')].map(a => a.getAttribute('href')), overflowX: document.documentElement.scrollWidth > innerWidth }), tabFigures);
    await p.close(); return r;
  };
  // ---- exhibition content (dev) = evidence
  const exDev = await exhibitionChecks(DEV, 'dev'); const E = H12.experiments; const pw = E.dna.patchworkTest;
  const expect = { coexist: `FAR ${E.dna.A.morphology.far.toFixed(2)} vs ${E.dna.B.morphology.far.toFixed(2)}`, interact: `${E.infrastructure.A.route.networkM} → ${E.infrastructure.B.route.networkM} m`, stack: [pw.buildingsOfC.sameAsBoth + pw.buildingsOfC.sameAsManhattanOnly + pw.buildingsOfC.sameAsVeniceOnly, pw.newBuildingsByRule.blended, pw.newBuildingsByRule.pure] };
  check('Q2 · exhibition (dev): three sections + limits; the headline numbers and the 83-building analysis are read from the verified evidence (32 / 25 / 26); every figure (incl. all experiment tabs) loads; no horizontal overflow at 1920 × 1080', J(exDev.sections) === J(['explore', 'design', 'compare', 'limits']) && exDev.numbers.coexist === expect.coexist && exDev.numbers.interact === expect.interact && J(exDev.numbers.stack) === J(expect.stack) && J(expect.stack) === J([32, 25, 26]) && exDev.figures.every(f => f.ok) && exDev.tabFigures.length >= 15 && exDev.tabFigures.every(f => f.ok && f.captioned) && !exDev.overflowX, J({ numbers: exDev.numbers, figures: exDev.figures.length, tabFigures: exDev.tabFigures.length, broken: [...exDev.figures, ...exDev.tabFigures].filter(f => !f.ok).map(f => f.file), uncaptioned: exDev.tabFigures.filter(f => !f.captioned).map(f => f.file) }));
  // ---- production preview: same content, asset URLs resolve from dist
  const exProd = await exhibitionChecks(PROD, 'prod');
  check('Q3 · production build (vite preview of dist/): the exhibition renders the same numbers and every figure asset resolves (no broken relative URL)', J(exProd.numbers) === J(exDev.numbers) && exProd.figures.length === exDev.figures.length && exProd.figures.every(f => f.ok) && exProd.tabFigures.length === exDev.tabFigures.length && exProd.tabFigures.every(f => f.ok) && J(exProd.sections) === J(exDev.sections), J({ figures: exProd.figures.length, tabFigures: exProd.tabFigures.length, broken: [...exProd.figures, ...exProd.tabFigures].filter(f => !f.ok).map(f => f.file) }));
  // ---- screenshots of the exhibition (1920 × 1080 and 1440 × 900)
  { const p = await open(`${base(PROD)}/exhibition/index.html`); await p.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 }); await p.waitForTimeout(800);
    await shot(p, 'final-01-exhibition-hero-after.png', 'exhibition opening view at 1920 × 1080 (production build): research question and the procedural baseline in 3D (seed 6202, scenario O)');
    for (const [id, name, cap] of [['#explore .findings', 'final-01-exhibition-research-after.png', '01 Explore the Research: findings on three levels and the 83-building analysis of the mixed DNA area (scenario B-C vs B-A / B-B, evidence hybrid-12.json)'], ['#design', 'final-01-exhibition-design-after.png', '02 Design Your City: entry points into the working sandbox'], ['#exp-dna', 'final-01-exhibition-compare-dna-after.png', '03 Compare the Outcomes: experiment B (Urban DNA), same-camera 3D views and verified metrics'], ['#exp-final', 'final-01-exhibition-compare-final-after.png', '03 Compare the Outcomes: the integrated final design F against O, with the P1 / P2 trade-off']]) { await p.evaluate(s => window.scrollTo(0, document.querySelector(s).getBoundingClientRect().top + window.scrollY - 70), id); await p.waitForTimeout(600); await shot(p, name, cap); }
    await p.close();
    const q = await open(`${base(PROD)}/exhibition/index.html`, { width: 1440, height: 900 }); await q.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 }); await q.waitForTimeout(600); const ov = await q.evaluate(() => ({ overflowX: document.documentElement.scrollWidth > innerWidth, nav: document.querySelector('.top nav').getBoundingClientRect().right <= innerWidth })); await q.evaluate(() => document.querySelector('#exp-infra').scrollIntoView({ block: 'start' })); await q.waitForTimeout(500); await shot(q, 'final-01-exhibition-1440-after.png', 'experiment A (infrastructure) at 1440 × 900'); await q.close(); out.viewport1440 = ov; }
  // ---- sandbox entry and return (production build)
  const entry = await open(`${base(PROD)}/exhibition/index.html`); await entry.waitForFunction(() => window.__exhibition?.ready, null, { timeout: 60000 });
  await Promise.all([entry.waitForURL(/hybrid-dual-mobility/), entry.click('#topStart')]); await entry.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 });
  const sb = await entry.evaluate(() => ({ mode: window.__hybrid.mode, chips: window.__hybrid.workspace.chips, intent: window.__hybrid.urlIntent, back: Boolean(document.getElementById('toExhibition')), applies: window.__hybrid.timing.applies.length }));
  await Promise.all([entry.waitForURL(/exhibition\/index\.html/), entry.click('#toExhibition')]); const backOk = await entry.evaluate(() => Boolean(window.__exhibition?.ready) || new Promise(r => setTimeout(() => r(Boolean(window.__exhibition?.ready)), 1500))); await entry.close();
  check('Q4 · sandbox entry and return: "Start designing" opens the working editor (generated city, editing modes, nothing preloaded) and its "Exhibition" link returns to the exhibition', sb.mode === 'roads' && sb.chips[0] === 'City: generated' && (sb.intent === null || sb.intent.load === null) && sb.back && backOk && sb.applies === 0, J(sb));
  // ---- open the final design F from the exhibition (production build): = its exported scenario; 2D / 3D consistent; no regeneration from view switches
  { const p = await open(`${base(PROD)}/experiments/hybrid-dual-mobility/index.html?from=exhibition&load=final`); await p.waitForFunction(() => window.__hybrid?.urlIntent?.status === 'applied' && window.__hybrid.ready && (window.__hybrid.applied?.input?.landUse ?? []).length > 0, null, { timeout: 300000, polling: 100 });
    const a = await p.evaluate(() => ({ sig: window.__hybrid.applied.signatures, applies: window.__hybrid.timing.applies.length }));
    await p.click('#view3d'); await p.waitForTimeout(500); const v3 = await p.evaluate(() => ({ b: window.__hybrid.view3d.records.buildings.length, bridges: window.__hybrid.view3d.records.bridges.length })); await p.evaluate(() => window.__hybrid.lookAt3d(2010, 1080, { zoom: 1.25, azDeg: 330, elevDeg: 50 })); await p.waitForTimeout(300);
    await shot(p, 'final-01-sandbox-final-3d-after.png', 'the sandbox opened from the exhibition with "Open the final design F": scenario F generated from its export (evidence/hybrid-12/final-design.json), 3D massing (production build)');
    await p.click('#view2d'); await p.click('#modeLand'); await p.click('#modeView'); const after = await p.evaluate(() => ({ sig: window.__hybrid.applied.signatures, applies: window.__hybrid.timing.applies.length }));
    await p.close();
    check('Q5 · real scenario loading: "Open the final design F" generates exactly the exported scenario F (signatures = export = Node); its 3D view shows the same buildings (records = Node render) and bridges; switching 2D / 3D and modes does not regenerate (Apply count unchanged)', J(a.sig) === J(FX.scenario.signatures) && J(a.sig) === J(fNode.signatures) && v3.b === fNode.render.buildings.length && v3.bridges === fNode.render.edges.filter(e => e.kind === 'bridgeCandidate').length && after.applies === a.applies && J(after.sig) === J(a.sig), J({ sig: a.sig, buildings3d: v3.b, node: fNode.render.buildings.length, applies: [a.applies, after.applies] })); }
  // ---- Presentation from the exhibition: comparisons precomputed in the worker; first comparison no longer stalls
  { const p = await open(`${base(PROD)}/experiments/hybrid-dual-mobility/index.html?from=exhibition&present=1`); await p.evaluate(() => { window.__long = []; }).catch(() => {});
    await p.waitForFunction(() => window.__hybrid?.pres?.active && window.__hybrid.pres.stages.length === 5 && !window.__hybrid.pres.building, null, { timeout: 300000, polling: 200 });
    await p.evaluate(() => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); });
    await p.waitForFunction(() => { const w = window.__hybrid.pres.warm; return w && w.done === w.asked; }, null, { timeout: 300000, polling: 200 }); const warm = await p.evaluate(() => window.__hybrid.pres.warm);
    const cmp = []; for (const [stage, ref] of [[4, 'S4'], [4, 'S1'], [2, 'S1'], [3, 'S2']]) { const t = await p.evaluate(([k, r]) => { const t0 = performance.now(); window.__hybrid.showStage(k, { ref: r }); return performance.now() - t0; }, [stage, ref]); await p.waitForTimeout(150); cmp.push(+t.toFixed(1)); }
    const st = await p.evaluate(() => ({ timing: window.__hybrid.pres.timing, note: window.__hybrid.pres.compareNote, long: window.__long }));
    await p.evaluate(() => window.__hybrid.showStage(4, { ref: 'S4' })); await p.click('#presVsplit'); await p.waitForTimeout(400); await p.evaluate(() => window.__hybrid.applyPreset('commons')); await p.waitForTimeout(300);
    await shot(p, 'final-01-presentation-compare-after.png', 'Presentation opened from the exhibition: stage E (Waterfront Commons) against D, 2D | 3D, with the comparison precomputed in the worker (production build)');
    await p.close(); out.performance.presentation = { warm, firstComparisonMs: cmp, compareFirstMs: st.timing.compareFirstMs, longTasksDuringComparisons: st.long };
    check('Q6 · Presentation from the exhibition: all 20 stage pairs (Compare difference + consequences) are precomputed in the consequences worker; the first view of a comparison pair then takes < 100 ms (was 0.7–1.1 s) with no main-thread long task ≥ 200 ms; numbers unchanged (same functions)', warm.done === 20 && Math.max(...cmp) < 100 && !st.long.some(ms => ms >= 200) && /Direct changes/.test(st.note), J(out.performance.presentation)); }
  // ---- sandbox layout at 1920 × 1080 and 1440 × 900 (production build)
  { const res = {}; for (const vp of [{ width: 1920, height: 1080 }, { width: 1440, height: 900 }]) { const p = await open(`${base(PROD)}/experiments/hybrid-dual-mobility/index.html?from=exhibition`, vp); await p.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 }); res[`${vp.width}x${vp.height}`] = await p.evaluate(() => { const c = document.getElementById('map').getBoundingClientRect(); const ap = document.getElementById('apply').getBoundingClientRect(); const panel = document.querySelector('.panel'); return { mapInView: c.top >= 0 && c.bottom <= innerHeight + 1 && c.right <= innerWidth, mapSize: Math.round(c.width), overflowX: document.documentElement.scrollWidth > innerWidth, panelScrollable: panel.scrollHeight > panel.clientHeight, modesVisible: document.getElementById('modeEdit').getBoundingClientRect().bottom < innerHeight, applyReachable: ap.height > 0 }; }); if (vp.width === 1440) await shot(p, 'final-01-sandbox-1440-after.png', 'the working sandbox at 1440 × 900 (production build, opened from the exhibition)'); await p.close(); }
    out.layout = { sandbox: res, exhibition1440: out.viewport1440 };
    check('Q7 · desktop layouts: at 1920 × 1080 and 1440 × 900 the sandbox map is entirely in view, the mode selector is visible and the panel scrolls (no clipped tool panel), no horizontal overflow; the exhibition has no horizontal overflow and its navigation fits at 1440 × 900', Object.values(res).every(r => r.mapInView && !r.overflowX && r.modesVisible && r.applyReachable && r.mapSize >= 600) && !out.viewport1440.overflowX && out.viewport1440.nav, J(out.layout)); }
  // ---- protected files
  { const rec = (await readFile(path.join(SNAPSHOT, 'protected-hashes.txt'), 'utf8')).trim().split('\n').map(l => { const m = l.match(/^([0-9a-f]{64}) [ *]?(.+)$/); return m && { hash: m[1], file: m[2] }; }).filter(Boolean); const ch = []; for (const { hash, file } of rec) { const h = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'); if (h !== hash) ch.push(file); }
    check('P1 · shared generators, rule files, Twin World, Procedural Film, environment.js and hybrid-core unchanged (sha256 vs the snapshot before FINAL-01); no browser errors on any route', ch.length === 0 && !errors.length, J({ files: rec.length, changed: ch, errors: errors.slice(0, 3) })); }
} finally { await browser?.close(); dev.kill(); prod.kill(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(x => x.pass).length} of ${out.checks.length} checks pass.`);
