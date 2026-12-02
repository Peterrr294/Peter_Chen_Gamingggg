// PLAY-01C production check against the built site. Serve dist first:
//   node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4471 --strictPort
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const out = { testedAt: new Date().toISOString(), errors: [], checks: [] };
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
  await p.goto('http://127.0.0.1:4471/experiments/play-01c/index.html'); await p.waitForFunction(() => window.__playC?.state.ready && __playC.settled(), null, { timeout: 180000 });
  const initial = await p.evaluate(() => ({ hash: __playC.state.hash, regions: __playC.scene.regions.length, maskRegions: __playC.scene.discovery.regions.length, fog: __playC.fog.id, frontierLots: __playC.scene.frontierView.lots.length }));
  out.checks.push({ name: 'built worker, two-city world and discovery mask initialize (default fog B)', pass: initial.hash === 'b443edf9' && initial.regions === 2 && initial.maskRegions === 2 && initial.fog === 'b', detail: initial });
  const q = await p.evaluate(() => { const g = __playC, c = g.scene.candidates.find(c => c.floors > 0 && c.floors < c.maxFloors && g.scene.discovery.presentationAt(c.position.x, c.position.z) === 0 && g.scene.frontierView.touchTarget(c.position)?.id === c.id); g.focus(c.position, 500); return g.toScreen(c.position); });
  await p.waitForTimeout(100); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => __playC.state.eventCount === 1 && __playC.settled());
  out.checks.push({ name: 'production Touch commits actual geometry; prediction equals committed lot', pass: await p.evaluate(h => __playC.state.hash !== h && __playC.metrics.predictions.every(x => x.predicted === x.actual), initial.hash) });
  await p.click('#undo'); await p.waitForFunction(() => __playC.settled());
  out.checks.push({ name: 'production Undo restores exact state', pass: await p.evaluate(h => __playC.state.hash === h, initial.hash) });
  out.checks.push({ name: 'no production runtime errors', pass: out.errors.length === 0, detail: out.errors });
} finally { await browser.close(); }
await writeFile('experiments/play-01c/evidence/production-verification.json', JSON.stringify(out, null, 2)); console.log(JSON.stringify(out.checks.map(c => [c.name, c.pass]))); if (out.checks.some(c => !c.pass)) process.exitCode = 1;
