// WEB-PRESENTATION: checks the classroom site on a served production build (vite preview) or on a hosted URL.
// Usage: node scripts/verify-web-presentation.mjs <base-url> [--label=local|hosted]
// Example: node scripts/verify-web-presentation.mjs http://127.0.0.1:4300/ --label=local
import { access, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.argv[2] ?? '').replace(/\/?$/, '/'); if (!/^https?:/.test(base)) throw new Error('base URL required');
const label = process.argv.find(a => a.startsWith('--label='))?.slice(8) ?? 'run';
const evidence = path.join(root, `experiments/procedural-film/evidence/web-presentation-${label}.json`);
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
const out = { task: 'WEB-PRESENTATION', label, base, testedAt: new Date().toISOString(), checks: [], failedRequests: [], consoleErrors: [] };
const check = (name, pass, detail = '') => { out.checks.push({ name, pass: Boolean(pass), detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ·  ${detail}` : ''}`); };
const exists = async f => { try { await access(f); return true; } catch { return false; } };
const { chromium } = await import('playwright-core');
let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const c of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(c)) exe = c;
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const open = async (url, wait) => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } }); const page = await context.newPage();
  page.on('pageerror', e => out.consoleErrors.push(`${url}: ${e.message}`)); page.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(`${url}: ${m.text()}`); });
  page.on('response', r => { if (r.status() >= 400) out.failedRequests.push(`${r.status()} ${r.url()}`); });
  const t = Date.now(); await page.goto(url, { waitUntil: 'domcontentloaded' }); if (wait) await page.waitForFunction(wait, null, { timeout: 600000, polling: 250 });
  return { page, context, ms: Date.now() - t };
};
const shot = async (page, name) => { await mkdir(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name) }); return name; };
try {
  // 1. Root homepage.
  const H = await open(base, () => document.querySelector('.site-header nav'));
  const presLink = await H.page.evaluate(() => [...document.querySelectorAll('.site-header nav a')].find(a => /Presentation/.test(a.textContent))?.getAttribute('href'));
  check('root homepage loads and links to the presentation', presLink?.includes('presentation=1'), presLink);
  await H.context.close();
  // 2. Presentation (the film in classroom mode).
  const film = `${base}experiments/procedural-film/index.html`;
  const P = await open(`${film}?presentation=1`, () => window.__presentation && window.__film?.ready && window.__film.city === 'manhattanGrid');
  const firstView = await P.page.evaluate(() => ({ chapter: window.__presentation.chapter, webgl: window.__film.webgl, title: document.querySelector('.pres-head h1')?.textContent, card: document.querySelector('#presTitle')?.textContent }));
  check('presentation page loads with real live generation (chapter 01, WebGL, Manhattan region generated)', firstView.chapter === 1 && firstView.webgl && firstView.title === 'A City of Cities', `${JSON.stringify(firstView)}; ready in ${P.ms} ms`);
  await P.page.waitForTimeout(4000); out.screens = [await shot(P.page, `web-presentation-${label}-ch1.png`)];
  const playing0 = await P.page.evaluate(() => window.__film.playing); await P.page.click('#presPlay'); await P.page.waitForTimeout(400); const playing1 = await P.page.evaluate(() => window.__film.playing);
  await P.page.click('#presPlay'); await P.page.waitForTimeout(400); const playing2 = await P.page.evaluate(() => window.__film.playing);
  check('Play / Pause toggles the film timeline', playing0 !== playing1 && playing1 !== playing2, `${playing0} → ${playing1} → ${playing2}`);
  await P.page.selectOption('#rate', '2'); const rate = await P.page.evaluate(() => window.__film.rate); check('existing speed control works inside the presentation bar', rate === 2, `rate ${rate}`);
  await P.page.click('#presChapters li:nth-child(2) button'); await P.page.waitForFunction(() => window.__film.city === 'fezOrganicCore' && window.__film.ready, null, { timeout: 300000 });
  await P.page.waitForTimeout(3000); out.screens.push(await shot(P.page, `web-presentation-${label}-ch2.png`));
  const ch2 = await P.page.evaluate(() => ({ chapter: window.__presentation.chapter, inset: !document.querySelector('#presInset').hidden && document.querySelector('#presInset img').naturalWidth }));
  check('chapter 02 switches the live generation to Fez rules and shows the real meeting-edge capture', ch2.chapter === 2 && ch2.inset > 0, JSON.stringify(ch2));
  await P.page.click('#presChapters li:nth-child(3) button'); await P.page.waitForFunction(() => [...document.querySelectorAll('.pres-slide.on img')].some(i => i.complete && i.naturalWidth > 0), null, { timeout: 60000 });
  await P.page.waitForTimeout(1500); out.screens.push(await shot(P.page, `web-presentation-${label}-ch3.png`));
  const s0 = await P.page.evaluate(() => window.__presentation.slide); await P.page.keyboard.press('ArrowRight'); await P.page.waitForTimeout(300); const s1 = await P.page.evaluate(() => window.__presentation.slide);
  const live3 = await P.page.evaluate(() => [...document.querySelectorAll('#presLive a')].map(a => a.getAttribute('href')));
  check('chapter 03 shows the real TWIN-04 captures, advances on the keyboard and links the stable world', s1 === s0 + 1 && live3.some(h => h.endsWith('?world=twin')), `slide ${s0} → ${s1}; links ${live3.join(', ')}`);
  await P.page.click('#presChapters li:nth-child(4) button'); await P.page.waitForTimeout(800);
  const live4 = await P.page.evaluate(() => ({ links: [...document.querySelectorAll('#presLive a')].map(a => a.getAttribute('href')), label: document.querySelector('#presNum').textContent }));
  for (let i = 0; i < 2; i += 1) { await P.page.keyboard.press('ArrowRight'); await P.page.waitForTimeout(300); }
  await P.page.waitForTimeout(1500); out.screens.push(await shot(P.page, `web-presentation-${label}-ch4.png`));
  const legend = await P.page.evaluate(() => !document.querySelector('#presLegend').hidden);
  check('chapter 04 is labelled experimental, shows the land-use legend and links zoning, frontier and combined modes', /experimental/.test(live4.label) && legend && ['&zoning=1', '&frontierGrowth=1', '&frontierGrowth=1&zoning=1'].every(q => live4.links.some(h => h.endsWith(q))), `${live4.label}; ${live4.links.join(', ')}`);
  await P.page.click('#presInspect'); await P.page.waitForFunction(() => window.__film.mode === 'inspect' && !document.querySelector('#inspector').hidden, null, { timeout: 60000 });
  check('Inspect Algorithm opens the existing Algorithm Inspector (returns to the live chapter)', await P.page.evaluate(() => window.__presentation.chapter === 1));
  await P.page.click('#presInspect'); await P.page.waitForTimeout(300);
  await P.page.click('#presExplore'); await P.page.waitForTimeout(500);
  check('Explore 3D World switches the film to its free orbit view', await P.page.evaluate(() => window.__presentation.exploring && document.body.dataset.view === 'explore'));
  await P.page.click('#presExplore');
  await P.page.click('#presFull'); await P.page.waitForTimeout(500); const fs = await P.page.evaluate(() => Boolean(document.fullscreenElement)); if (fs) await P.page.click('#presFull');
  check('Fullscreen button enters fullscreen without an error', fs);
  await P.context.close();
  // 3. Live worlds.
  const city = `${base}experiments/city-of-cities/index.html`;
  const ready = () => { const s = window.__originLab?.twinLoad?.(); return s && !s.loading && s.timing?.readyMs != null && /^READY/.test(document.querySelector('#statusText').textContent); };
  const A = await open(`${city}?world=twin`, ready);
  const a = await A.page.evaluate(() => ({ regions: window.__originLab.chunks().length, path: window.__originLab.crossCityPath(), file: window.__originLab.twinState().file, cam: window.__originLab.twinLoad().camera.position }));
  const box = await A.page.locator('#worldCanvas').boundingBox(); await A.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await A.page.mouse.down(); for (let i = 1; i <= 8; i += 1) await A.page.mouse.move(box.x + box.width / 2 + i * 20, box.y + box.height / 2 + i * 8); await A.page.mouse.up(); await A.page.mouse.wheel(0, -300); await A.page.waitForTimeout(700);
  const cam2 = await A.page.evaluate(() => window.__originLab.twinLoad().camera.position);
  out.screens.push(await shot(A.page, `web-presentation-${label}-twin.png`));
  check('stable Twin World loads from the production build (TWIN-04 snapshot, 36 regions, RoadGraph path 6,495 m) and the camera orbits and zooms', a.regions === 36 && /twin-04/.test(a.file) && a.path?.lengthM === 6495 && JSON.stringify(a.cam) !== JSON.stringify(cam2), `ready in ${A.ms} ms; ${a.file}`);
  await A.context.close();
  const Z = await open(`${city}?world=twin&zoning=1`, ready); const z = await Z.page.evaluate(() => window.__originLab.landUse());
  check('zoning experiment loads (land use on)', z.zoning && z.counts.manhattanGrid?.natural > 0, `ready in ${Z.ms} ms`); await Z.context.close();
  const F = await open(`${city}?world=twin&frontierGrowth=1`, ready); const f = await F.page.evaluate(() => ({ state: window.__originLab.twinState(), regions: window.__originLab.chunks().length, query: location.search }));
  check('frontier growth experiment opens the TWIN-07 run with its query intact (not the old frontier overlay flag)', f.state.frontier && /twin-07/.test(f.state.file) && f.regions === 42 && f.query === '?world=twin&frontierGrowth=1', `ready in ${F.ms} ms; ${f.state.file}`); await F.context.close();
  const C = await open(`${city}?world=twin&frontierGrowth=1&zoning=1`, ready); const c = await C.page.evaluate(() => ({ state: window.__originLab.twinState(), z: window.__originLab.landUse() }));
  check('combined experiment loads (frontier growth and zoning)', c.state.frontier && c.z.zoning, `ready in ${C.ms} ms`); await C.context.close();
  // 4. Whole run.
  check('no failed requests (no missing static assets)', !out.failedRequests.length, out.failedRequests.slice(0, 3).join(' | '));
  check('no console or page errors', !out.consoleErrors.length, out.consoleErrors.slice(0, 3).join(' | '));
  // 5. Same build as the local dist.
  const html = await (await fetch(`${film}`)).text(); const local = await readFile(path.join(root, 'dist/experiments/procedural-film/index.html'), 'utf8');
  const asset = s => [...s.matchAll(/assets\/[\w.-]+\.(?:js|css)/g)].map(m => m[0]).sort().join(',');
  check('the served film page references the same hashed bundles as the local production build', asset(html) === asset(local), asset(html));
} finally { await browser.close(); }
await mkdir(path.dirname(evidence), { recursive: true });
await writeFile(evidence, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.checks.filter(c => c.pass).length} of ${out.checks.length} checks pass.`);
