import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const origin = 'http://127.0.0.1:4450'; const pagePath = '/experiments/play-01a/index.html';
const output = { task: 'PLAY-01A real browser verification', testedAt: new Date().toISOString(), checks: [], screenshots: [], errors: [] };
const check = (id, text, pass, detail = null) => { output.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass) console.log(JSON.stringify(detail)); };
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const open = async (query = '', base = origin) => {
  const p = await context.newPage(); p.on('pageerror', e => output.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') output.errors.push(e.text()); });
  await p.goto(base + pagePath + query); await p.waitForFunction(() => window.__play?.state.ready && !window.__play.state.busy, null, { timeout: 120000 }); return p;
};
const settled = p => p.waitForFunction(() => window.__play.settled(), null, { timeout: 120000 });
const hash = p => p.evaluate(() => window.__play.state.hash);
const events = p => p.evaluate(() => window.__play.state.eventCount);
const choose = async p => p.evaluate(() => {
  const g = window.__play; const o = g.scene.origin;
  const c = g.scene.candidates.filter(c => c.floors > 0 && c.floors < c.maxFloors).sort((a, b) => Math.hypot(a.position.x - o.x, a.position.z - o.z) - Math.hypot(b.position.x - o.x, b.position.z - o.z))[0];
  g.focus(c.position, 430); return { id: c.id, position: c.position };
});
const screen = (p, position) => p.evaluate(q => window.__play.toScreen(q), position);
const touch = async (p, target) => { const n = await events(p); const q = await screen(p, target.position); await p.mouse.click(q.x, q.y); await p.waitForFunction(before => window.__play.state.eventCount > before, n, { timeout: 10000 }); await settled(p); };
const shot = async (p, name) => { await p.screenshot({ path: `docs/assets/screenshots/procedural-mini-world/${name}` }); output.screenshots.push(name); };
let preview;
try {
  const p = await open(); const initial = await hash(p); const target = await choose(p); const firstWorld = await p.evaluate(() => window.__play.state.config.instanceId);
  check('B1', 'default world is explicit Seed 6202 and actual Manhattan DNA', await p.evaluate(() => window.__play.state.config.worldSeed === 6202 && window.__play.state.config.originDNA === 'manhattanGrid'));
  await touch(p, target); const touchHash = await hash(p);
  check('B2', 'a real click commits exactly one validated local event', await events(p) === 1 && touchHash !== initial, await p.evaluate(() => window.__play.metrics.commits[0]));
  await shot(p, 'play-01a-touch-after.png');
  const invalid = await p.evaluate(position => {
    const g = window.__play;
    for (const r of g.scene.regions) for (const e of r.roads) for (let i = 0; i < e.p.length; i += 2) {
      const q = { x: e.p[i], z: e.p[i + 1] }; if (Math.hypot(q.x - position.x, q.z - position.z) < 120) return g.toScreen(q);
    }
  }, target.position);
  const rejectedBefore = await p.evaluate(() => window.__play.metrics.rejected.length);
  await p.mouse.click(invalid.x, invalid.y); await p.waitForFunction(n => window.__play.metrics.rejected.length > n, rejectedBefore);
  check('B3', 'a click on an actual road is visibly refused without changing the world', await hash(p) === touchHash);

  const q = await screen(p, target.position); const count = await events(p);
  await p.mouse.move(q.x, q.y); await p.mouse.down();
  await p.waitForFunction(n => window.__play.metrics.commits.length >= n + 2 && window.__play.metrics.commits.at(-1).firstVisibleAt, count, { timeout: 15000 });
  const firstHeld = await p.evaluate(() => ({ held: window.__play.held, commits: window.__play.metrics.commits.slice(-2) }));
  await p.mouse.move(q.x + 75, q.y + 20, { steps: 6 });
  await p.waitForFunction(() => window.__play.metrics.commits.at(-1).direction.x > .2, null, { timeout: 12000 });
  await p.mouse.move(q.x - 75, q.y + 15, { steps: 8 });
  await p.waitForFunction(() => window.__play.metrics.commits.at(-1).direction.x < -.2, null, { timeout: 12000 });
  await shot(p, 'play-01a-pull-held-after.png');
  const held = await p.evaluate(n => ({ held: window.__play.held, entries: window.__play.metrics.commits.slice(n), queue: window.__play.scheduler.metrics }), count);
  await p.mouse.up(); await settled(p);
  const holdHash = await hash(p); const holdHistory = await p.evaluate(() => window.__play.exportWorlds());
  await writeFile('experiments/play-01a/evidence/browser-hold-history.json', JSON.stringify(holdHistory, null, 2));
  check('B4', 'one continuous real pointer hold yields distinct independent commits and visible first feedback before release', firstHeld.held && held.held && held.entries.length >= 2 && new Set(held.entries.map(e => e.target.parcelId)).size === held.entries.length && held.entries.every(e => e.heldAtCommit), held);
  check('B5', 'direction reversal affects subsequently committed unstarted work', held.entries.some(e => e.direction.x > .2) && held.entries.some(e => e.direction.x < -.2));
  check('B6', 'rapid movement remains bounded to one executing and one latest pending operation', held.queue.maxInFlight === 1 && held.queue.maxPending === 1 && held.queue.superseded > 0, held.queue);
  const posts = await p.evaluate(() => window.__play.messages()); await p.click('#replay'); await p.click('#skip'); await settled(p);
  check('B7', 'Skip/Replay reuse actual local artifacts without worker requests or state mutation', await hash(p) === holdHash && await p.evaluate(() => window.__play.messages()) === posts);
  await p.click('#undo'); await settled(p);
  check('B8', 'Undo restores the entire multi-commit gesture exactly', await hash(p) === touchHash && await events(p) === 1);
  await p.click('#undo'); await settled(p); await p.click('#animation'); await touch(p, target);
  check('B9', 'animation enabled/disabled produces identical authoritative geometry', await hash(p) === touchHash);

  const beforeUndoHold = await hash(p); const n = await events(p); const again = await screen(p, target.position);
  await p.mouse.move(again.x, again.y); await p.mouse.down(); await p.waitForFunction(count => window.__play.state.eventCount > count, n);
  await p.keyboard.press('Control+z'); await settled(p); await p.mouse.up();
  check('B10', 'Undo during a held gesture cancels pending intentions, waits for the active transaction, then restores exact prior state', await hash(p) === beforeUndoHold && await p.evaluate(() => window.__play.scheduler.idle));
  const extendedBefore = await hash(p); const extendedCount = await events(p);
  const extendedTarget = await choose(p); const longPoint = await screen(p, extendedTarget.position);
  await p.mouse.move(longPoint.x, longPoint.y); await p.mouse.down();
  await p.waitForFunction(() => window.__play.metrics.rejected.at(-1)?.reason.includes('24-commit'), null, { timeout: 20000 });
  const extended = await p.evaluate(n => ({ held: window.__play.held, commits: window.__play.state.eventCount - n, queued: !!window.__play.scheduler.pending }), extendedCount);
  await p.mouse.up(); await settled(p); await p.click('#undo'); await settled(p);
  check('B10a', 'an extended real hold commits 24 independent parcels, then stops explicitly and remains undoable as one gesture', extended.held && extended.commits === 24 && !extended.queued && await hash(p) === extendedBefore, extended);
  // Use a real slow region-reveal transaction to guarantee release occurs during computation, without artificial delay.
  const beforeReveal = await hash(p);
  const reveal = await p.evaluate(() => { const g = window.__play; const c = g.scene.frontier.find(c => c.status === 'eligible' && c.gx === Math.round(g.scene.origin.x / 1024) + 1 && c.gy === Math.round(g.scene.origin.z / 1024)); const position = { x: c.gx * 1024, z: c.gy * 1024 }; g.focus(position, 2000); return g.toScreen(position); });
  await p.mouse.move(reveal.x, reveal.y); await p.mouse.down(); await p.mouse.move(reveal.x + 8, reveal.y, { steps: 1 });
  await p.waitForFunction(() => window.__play.scheduler.running);
  const inFlightAtRelease = await p.evaluate(() => window.__play.scheduler.running); const committedAtRelease = await events(p);
  await p.mouse.up(); await settled(p); await p.waitForTimeout(350);
  check('B11', 'release during real frontier computation permits only the running atomic commit and drops pending work', inFlightAtRelease && await events(p) === committedAtRelease + 1 && await p.evaluate(() => window.__play.scheduler.idle), { inFlightAtRelease, committedAtRelease, final: await events(p) });
  await p.click('#undo'); await settled(p);
  check('B11a', 'undo after real world reveal restores the original local city exactly', await hash(p) === beforeReveal);
  const panHash = await hash(p); const countBeforePan = await events(p);
  await p.mouse.move(700, 500); await p.mouse.down({ button: 'right' }); await p.mouse.move(740, 540, { steps: 5 }); await p.mouse.up({ button: 'right' }); await p.mouse.wheel(0, 60);
  check('B12', 'camera pan and zoom are separate gestures and do not trigger growth', await hash(p) === panHash && await events(p) === countBeforePan);

  const savedFirstHash = await hash(p); const savedFirstEvents = await events(p);
  await p.click('#settings summary'); await p.fill('#seed', '1009');
  const draftHash = await hash(p); await p.click('#reroll');
  check('B13', 'editing and rerolling draft Seed never mutate the active World State', draftHash === savedFirstHash && await hash(p) === savedFirstHash);
  await p.fill('#seed', '1009'); await p.selectOption('#dna', 'manhattanGrid'); await p.click('#create');
  await p.waitForFunction(() => window.__play.state.config.worldSeed === 1009 && !window.__play.state.busy, null, { timeout: 120000 });
  const secondHash = await hash(p);
  check('B14', 'a Seed change creates a separate reproducible world and keeps the previous instance', secondHash !== initial && await p.evaluate(() => window.__play.state.worlds.length === 2));
  await p.click('#settings summary'); await p.fill('#seed', '6202'); await p.selectOption('#dna', 'veniceWaterNetwork'); await p.click('#create');
  await p.waitForFunction(() => window.__play.state.config.originDNA === 'veniceWaterNetwork' && !window.__play.state.busy, null, { timeout: 120000 });
  const veniceWorld = await p.evaluate(() => window.__play.state.config.instanceId);
  check('B15', 'Origin DNA is independent of Seed: Seed 6202 Venice creates actual canal geometry, without Manhattan fallback', await p.evaluate(() => window.__play.state.config.worldSeed === 6202 && window.__play.scene.regions.some(r => r.roads.some(e => e.k === 'canal'))));
  await p.click('#settings summary'); await p.selectOption('#worlds', firstWorld); await p.waitForFunction(id => window.__play.state.config.instanceId === id && !window.__play.state.busy, firstWorld);
  check('B16', 'returning to the earlier world preserves exact committed geometry and history', await hash(p) === savedFirstHash && await events(p) === savedFirstEvents);
  await p.fill('#seed', '55'); await p.click('#create'); await p.waitForFunction(() => document.getElementById('status').textContent.includes('Three session worlds'));
  check('B17', 'a fourth world is explicitly refused without discarding any existing branch', await hash(p) === savedFirstHash && await p.evaluate(() => window.__play.state.worlds.length === 3));
  await p.selectOption('#worlds', veniceWorld); await p.waitForFunction(id => window.__play.state.config.instanceId === id && !window.__play.state.busy, veniceWorld);
  await p.fill('#seed', '6202'); await p.selectOption('#dna', 'veniceWaterNetwork'); await shot(p, 'play-01a-world-settings-after.png');
  await p.click('#settings summary');

  output.layout = [];
  for (const width of [1440, 1024, 820, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 900 }); await p.waitForTimeout(80);
    output.layout.push(await p.evaluate(() => ({ width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth, canvasHeight: document.querySelector('canvas').getBoundingClientRect().height, controls: [...document.querySelectorAll('header button:not([hidden]), summary')].filter(b => b.getBoundingClientRect().width).map(b => { const r = b.getBoundingClientRect(); return { text: b.textContent, x: r.x, right: r.right, height: r.height }; }) })));
  }
  check('B18', 'responsive canvas and main controls remain within viewport at six widths, with ≥44 px targets', output.layout.every(l => !l.overflow && l.canvasHeight > 250 && l.controls.every(b => b.x >= 0 && b.right <= l.width && b.height >= 44)), output.layout);
  await p.click('#settings summary');
  const panel = await p.locator('#worldForm').boundingBox(); check('B19', 'World settings stays inside the 320 px viewport', panel.x >= 0 && panel.x + panel.width <= 320, panel);
  await p.click('#settings summary');
  if (await p.getAttribute('#animation', 'aria-pressed') === 'false') await p.click('#animation');
  const reduceHash = await hash(p); await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.waitForFunction(() => document.getElementById('animation').getAttribute('aria-pressed') === 'false', null, { timeout: 5000 });
  check('B20', 'reduced-motion preference disables construction animation without changing World State', await p.getAttribute('#animation', 'aria-pressed') === 'false' && await hash(p) === reduceHash);
  await p.setViewportSize({ width: 1440, height: 1000 });
  const other = await open('?seed=1009&dna=veniceWaterNetwork&animate=0'); const otherTarget = await choose(other); await touch(other, otherTarget);
  check('B21', 'Seed 1009 Venice is also genuinely supported in the browser', await other.evaluate(() => window.__play.state.config.worldSeed === 1009 && window.__play.state.config.originDNA === 'veniceWaterNetwork' && window.__play.state.eventCount === 1));
  await other.close();
  output.metrics = await p.evaluate(() => ({ ...window.__play.metrics, scheduler: window.__play.scheduler.metrics }));
  preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4451', '--strictPort'], { windowsHide: true, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:4451' + pagePath)).ok) break; } catch { /* server starting */ } await new Promise(r => setTimeout(r, 100)); }
  const prod = await open('?animate=0', 'http://127.0.0.1:4451'); const prodInitial = await hash(prod); const prodTarget = await choose(prod); await touch(prod, prodTarget);
  check('B22', 'built production prototype initializes and commits valid geometry with the same initial config hash', prodInitial === initial && await events(prod) === 1);
  await prod.close(); check('B23', 'no browser page or console errors', !output.errors.length, output.errors);
} catch (error) { check('HARNESS', error.message, false, error.stack); }
finally { await browser.close(); preview?.kill(); }
await writeFile('experiments/play-01a/evidence/browser-verification.json', JSON.stringify(output, null, 2));
console.log(`${output.checks.filter(c => c.pass).length}/${output.checks.length} browser checks passed`);
process.exit(output.checks.every(c => c.pass) ? 0 : 1);
