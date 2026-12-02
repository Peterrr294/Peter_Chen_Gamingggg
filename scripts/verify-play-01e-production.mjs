// PLAY-01E production check against the built site. Serve dist first:
//   node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const out = { testedAt: new Date().toISOString(), errors: [], checks: [] };
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
  await p.goto('http://127.0.0.1:4471/experiments/play-01e/index.html'); await p.waitForFunction(() => window.__playE?.state.ready && __playE.settled(), null, { timeout: 180000 });
  const initial = await p.evaluate(() => ({ hash: __playE.state.hash, regions: __playE.scene.regions.length, maskRegions: __playE.scene.discovery.regions.length, fog: __playE.fog.id, frontierLots: __playE.scene.frontierView.lots.length }));
  out.checks.push({ name: 'built negotiation-v2 worker, two-city world and rectangular coverage initialize', pass: initial.regions === 2 && initial.maskRegions === 2 && initial.fog === 'd', detail: initial });
  const q = await p.evaluate(() => { const g = __playE, c = g.scene.candidates.find(c => c.floors > 0 && c.floors < c.maxFloors && g.scene.discovery.presentationAt(c.position.x, c.position.z) === 0 && g.scene.frontierView.touchTarget(c.position)?.id === c.id); g.focus(c.position, 500); return g.toScreen(c.position); });
  await p.waitForTimeout(100); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => __playE.state.eventCount === 1 && __playE.settled());
  out.checks.push({ name: 'production Touch commits actual geometry; prediction equals committed lot', pass: await p.evaluate(h => __playE.state.hash !== h && __playE.metrics.predictions.every(x => x.predicted === x.actual), initial.hash) });
  await p.click('#undo'); await p.waitForFunction(() => __playE.settled());
  out.checks.push({ name: 'production Undo restores exact state', pass: await p.evaluate(h => __playE.state.hash === h, initial.hash) });
  await p.evaluate(() => { Object.assign(__playE.view, { s: .3, ox: -5900, oz: -950 }); document.getElementById('map').dispatchEvent(new PointerEvent('pointerleave')); }); await p.waitForTimeout(150);
  const r = await p.evaluate(() => __playE.toScreen({ x: -3072, z: -250 })); await p.mouse.click(r.x, r.y); await p.waitForFunction(() => __playE.state.eventCount === 1 && __playE.settled(), null, { timeout: 120000 });
  const log = await p.evaluate(() => __playE.state.transitionLog.at(-1));
  out.checks.push({ name: 'production survey of c_-3_0 runs the transition policy (recorded rules)', pass: log?.chunkId === 'c_-3_0' && log.status === 'transition', detail: log });
  out.checks.push({ name: 'no production runtime errors', pass: out.errors.length === 0, detail: out.errors });
} finally { await browser.close(); }
await writeFile('experiments/play-01e/evidence/production-verification.json', JSON.stringify(out, null, 2)); console.log(JSON.stringify(out.checks.map(c => [c.name, c.pass]))); if (out.checks.some(c => !c.pass)) process.exitCode = 1;
