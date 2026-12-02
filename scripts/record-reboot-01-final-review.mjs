// REBOOT-01 final review video: live localhost recording (CDP screencast) of every segment.
// Usage: node scripts/record-reboot-01-final-review.mjs [group ...]   groups: old detours film encounter reboot built found summary captions
// Frames go to C:/rv/frames/<segment>/ with a timestamp index; scripts/assemble-reboot-01-final-review.mjs builds the mp4.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const port = 4521; // temporary; never 4480
if (port === 4480) throw new Error('port 4480 is reserved');
const OUT = 'C:/rv/frames';
const BASE = `http://127.0.0.1:${port}/experiments`;
const groups = process.argv.slice(2).length ? process.argv.slice(2) : ['old', 'detours', 'reboot', 'built', 'found', 'summary', 'captions'];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Recorder {
  constructor(page, shots = false) { this.page = page; this.on = false; this.shots = shots; } // shots: page.screenshot loop (device pixels)
  async init() {
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', f => {
      this.cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      if (!this.on) return;
      const t = f.metadata.timestamp;
      if (this.frames.length && t - this.frames.at(-1).t < 1 / 32) return; // keep <= ~32 fps
      const file = `${String(this.frames.length).padStart(5, '0')}.jpg`;
      fs.writeFileSync(path.join(this.dir, file), Buffer.from(f.data, 'base64'));
      this.frames.push({ file, t });
    });
  }
  async start(name) {
    this.name = name; this.dir = path.join(OUT, name); fs.rmSync(this.dir, { recursive: true, force: true }); fs.mkdirSync(this.dir, { recursive: true });
    this.frames = []; this.on = true; this.t0 = Date.now();
    if (this.shots) {
      this.loop = (async () => {
        while (this.on) {
          const buf = await this.page.screenshot({ type: 'jpeg', quality: 90 }).catch(() => null); const t = Date.now() / 1000;
          if (!buf || !this.on) continue; const file = `${String(this.frames.length).padStart(5, '0')}.jpg`;
          fs.writeFileSync(path.join(this.dir, file), buf); this.frames.push({ file, t });
        }
      })();
      log(`rec ${name} start (screenshots)`); return;
    }
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    log(`rec ${name} start`);
  }
  async stop() {
    this.on = false; if (this.shots) await this.loop; else await this.cdp.send('Page.stopScreencast');
    fs.writeFileSync(path.join(this.dir, 'index.json'), JSON.stringify({ name: this.name, wallMs: Date.now() - this.t0, frames: this.frames }));
    const span = this.frames.length > 1 ? this.frames.at(-1).t - this.frames[0].t : 0;
    log(`rec ${this.name} stop: ${this.frames.length} frames over ${span.toFixed(1)} s`);
  }
}

// ---------- generic helpers ----------
async function glide(page, from, to, steps = 40, delay = 16, button = 'left') {
  await page.mouse.move(from.x, from.y); await page.mouse.down({ button });
  for (let i = 1; i <= steps; i++) { const k = i / steps; await page.mouse.move(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k); await sleep(delay); }
  await page.mouse.up({ button });
}
async function guiCheck(page, label, on = true) {
  const c = page.locator('.lil-controller', { hasText: label }).first().locator('input[type=checkbox]');
  if ((await c.isChecked()) !== on) await c.click();
}
async function guiSelect(page, label, option) {
  await page.locator('.lil-controller', { hasText: label }).first().locator('select').selectOption({ label: option });
}
async function guiButton(page, label) { await page.locator('.lil-controller.lil-function button', { hasText: label }).first().click(); }
async function frameCanvas(page, sel, offset = 44) { // scroll so the 3D viewport header sits at the top of the screen
  await page.evaluate(({ s, offset }) => { const r = document.querySelector(s).getBoundingClientRect(); window.scrollTo(0, Math.max(0, r.top + scrollY - offset)); }, { s: sel, offset });
  await sleep(500);
  return page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: Math.min(r.height, innerHeight - r.top) }; }, sel);
}

// ---------- REBOOT-01 helpers ----------
const R = 'window.__reboot';
async function openReboot(page, seed = 6202) {
  await page.goto(`${BASE}/reboot-01/index.html?seed=${seed}`);
  await page.waitForFunction(() => window.__reboot?.S?.ready, null, { timeout: 90000 });
  await page.evaluate(() => { document.getElementById('guideClose')?.click(); const s = document.getElementById('soundBtn'); if (s?.getAttribute('aria-pressed') === 'true') s.click(); });
  await sleep(800);
}
const closeTrace = page => page.evaluate(() => { if (!document.getElementById('debugLayer').hidden) document.getElementById('debugClose').click(); });
const idle = page => page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 120000 });
async function pickCell(page, dna) {
  return page.evaluate(dna => {
    const R = window.__reboot, S = R.S, cells = R.validCells(dna); if (!cells.length) return null;
    const W = 3072 / 2; let best = null;
    for (const c of cells) {
      const sep = S.origins.length ? Math.min(...S.origins.map(o => Math.hypot(o.x - c.x, o.z - c.z))) : 3000 - Math.hypot(c.x - W, c.z - W) * 2;
      const score = Math.min(sep, 1400) - Math.hypot(c.x - W, c.z - W) * 0.25;
      if (!best || score > best.score) best = { ...c, score };
    }
    return best;
  }, dna);
}
async function foundQuick(page, dna) {
  const c = await pickCell(page, dna); if (!c) throw new Error(`no valid cell for ${dna}`);
  await page.evaluate(({ dna, c }) => { window.__reboot.S.ghosts.set(dna, { dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z, ok: true }); document.activeElement?.blur?.(); }, { dna, c });
  await page.keyboard.press('Enter');
  await page.waitForFunction(dna => window.__reboot.S.origins.some(o => o.dna === dna), dna, { timeout: 60000 }); await idle(page);
}
async function foundByDrag(page, dna) { // real card drag onto the map, then double-click the preview
  const c = await pickCell(page, dna); if (!c) throw new Error(`no valid cell for ${dna}`);
  const card = page.locator(`.card[data-dna="${dna}"] .card-front`);
  await card.scrollIntoViewIfNeeded(); await sleep(250);
  const b = await card.boundingBox(); const to = await page.evaluate(({ x, z }) => window.__reboot.worldToScreen(x, z), c);
  await glide(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, to, 45, 18);
  await sleep(500);
  await page.mouse.dblclick(to.x, to.y);
  await page.waitForFunction(dna => window.__reboot.S.origins.some(o => o.dna === dna), dna, { timeout: 60000 });
  return c;
}
async function orbitTo(page, o, ms) { // smooth live camera move driven per animation frame
  await page.evaluate(({ o, ms }) => new Promise(res => {
    const v = window.__reboot.view, a = v.orbit, from = { x: a.target.x, z: a.target.z, yaw: a.yaw, pitch: a.pitch, dist: a.dist };
    let dy = (o.yaw ?? from.yaw) - from.yaw; if (o.shortYaw !== false) { while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; }
    const t0 = performance.now();
    const f = () => {
      const k = Math.min(1, (performance.now() - t0) / ms), e = o.linear ? k : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const L = (p, q) => p + ((q ?? p) - p) * e;
      v.setOrbit({ target: { x: L(from.x, o.x), z: L(from.z, o.z) }, yaw: from.yaw + dy * e, pitch: L(from.pitch, o.pitch), dist: L(from.dist, o.dist) }, 0);
      if (k < 1) requestAnimationFrame(f); else res();
    };
    f();
  }), { o, ms });
}
const DEG = Math.PI / 180;
async function clickView(page, mode) { await page.locator(`#views button[data-view="${mode}"]`).click(); }

// ---------- groups ----------
async function groupOld(page, rec) {
  // 1a. Flavor Clash: four cultural regions on one shared map, WFC roads
  await page.goto(`${BASE}/flavor-clash-prototype/index.html`); await page.waitForFunction(() => /ready/i.test(document.querySelector('#generationStatus')?.textContent ?? ''), null, { timeout: 60000 });
  let box = await frameCanvas(page, '#worldCanvas'); await sleep(600);
  const cx = box.x + box.w * 0.45, cy = box.y + box.h * 0.5;
  await rec.start('s01-flavor');
  await glide(page, { x: cx, y: cy }, { x: cx - 320, y: cy - 30 }, 90, 20);
  await guiCheck(page, 'WFC Grid'); await sleep(700); await guiCheck(page, 'Road Connections'); await sleep(900);
  await glide(page, { x: cx, y: cy }, { x: cx + 260, y: cy + 40 }, 80, 20);
  const seed = page.locator('.lil-controller', { hasText: 'World Seed' }).first().locator('input');
  await seed.fill('FLAVOR-CLASH-07'); await seed.press('Enter'); await sleep(1600);
  await guiCheck(page, 'Region Bounds'); await sleep(600);
  await glide(page, { x: cx, y: cy }, { x: cx - 200, y: cy + 60 }, 70, 20);
  await sleep(800);
  await rec.stop();

  // 1b. road-mesh: one ribbon over projected samples
  await page.goto(`${BASE}/road-mesh/index.html`); await sleep(2500);
  box = await frameCanvas(page, 'canvas');
  let mx = box.x + box.w * 0.5, my = box.y + box.h * 0.55;
  await rec.start('s02-roadmesh');
  await glide(page, { x: mx, y: my }, { x: mx - 260, y: my - 20 }, 60, 18);
  await guiCheck(page, 'Show Wireframe'); await sleep(500);
  await glide(page, { x: mx, y: my }, { x: mx + 160, y: my + 10 }, 40, 18);
  await rec.stop();

  // 1c. world-grid: 3x3 chunk seams
  await page.goto(`${BASE}/world-grid/index.html`); await page.waitForFunction(() => /ready/i.test(document.body.innerText.slice(0, 400)), null, { timeout: 90000 }).catch(() => {}); await sleep(1500);
  box = await frameCanvas(page, 'canvas');
  mx = box.x + box.w * 0.5; my = box.y + box.h * 0.55;
  await rec.start('s03-worldgrid');
  await guiCheck(page, 'Seam debug'); await sleep(400);
  await guiSelect(page, 'Terrain', 'Raw chunks (06.2)'); await sleep(1200);
  await guiSelect(page, 'Roads', 'Independent (06.3a)'); await sleep(900);
  await guiButton(page, 'Oblique view'); await sleep(600);
  await glide(page, { x: mx, y: my }, { x: mx - 160, y: my }, 50, 20);
  await sleep(400);
  await rec.stop();

  // 1d. city-of-cities: six origins as isolated 1024 m chunks
  await page.goto(`${BASE}/city-of-cities/index.html`); await sleep(4000);
  box = await frameCanvas(page, 'canvas');
  mx = box.x + box.w * 0.5; my = box.y + box.h * 0.5;
  await rec.start('s04-cityofcities');
  await guiButton(page, 'Grow multiple steps'); await sleep(1200);
  await glide(page, { x: mx, y: my }, { x: mx - 220, y: my + 80 }, 70, 20);
  await page.mouse.move(mx, my); for (let i = 0; i < 7; i++) { await page.mouse.wheel(0, -120); await sleep(60); }
  await sleep(1200);
  await rec.stop();
}

// Detours / evolution: the growing-world map, the deployed city-of-cities road-first growth and its Chicago x Fez encounter
// fixture (connection links), and the WEB-01 procedural film. Same screenshot recorder and viewport as the 'old' group.
async function groupDetours(page, rec) {
  const ready = (key, ms = 180000) => page.waitForFunction(k => window[k]?.ready, key, { timeout: ms });
  // 1e. growing-world (G01): six cores, one 1024 m chunk per step
  await page.goto(`${BASE}/growing-world/index.html`); await ready('__growthLab');
  let box = await frameCanvas(page, 'canvas'); let mx = box.x + box.w * 0.5, my = box.y + box.h * 0.5;
  await guiCheck(page, 'Show growth frontier'); await sleep(400);
  await rec.start('s03b-growingworld');
  for (let i = 0; i < 3; i++) { await guiButton(page, 'Grow one step'); await sleep(250); await ready('__growthLab'); await sleep(350); }
  await guiButton(page, 'Grow multiple steps'); await sleep(250); await ready('__growthLab');
  await glide(page, { x: mx, y: my }, { x: mx - 240, y: my - 20 }, 60, 20);
  await sleep(600);
  await rec.stop();

  // 1f. city-of-cities growing world (deployed): road-first growth from real road fronts; earlier chunks never change
  await page.goto(`${BASE}/city-of-cities/index.html?world=growing`); await ready('__originLab');
  box = await frameCanvas(page, 'canvas'); mx = box.x + box.w * 0.5; my = box.y + box.h * 0.5;
  await guiButton(page, 'Axonometric view'); await sleep(900);
  await rec.start('s04-cityofcities');
  for (let i = 0; i < 4; i++) { await guiButton(page, 'Grow one step'); await sleep(250); await ready('__originLab'); await sleep(400); }
  await glide(page, { x: mx, y: my }, { x: mx + 220, y: my + 30 }, 60, 20);
  await page.mouse.move(mx, my); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -120); await sleep(70); }
  await sleep(900);
  await rec.stop();

  await groupEncounter(page, rec);
  await groupFilm(page, rec);
}
// 1g. city-of-cities ?fixture=compatible: Chicago x Fez urban encounter. The overlay toggles sit low in the GUI panel and
// scroll the page, so they are switched on first; the canvas is then re-framed and the clip records the live zoom / orbit.
async function groupEncounter(page, rec) {
  await page.goto(`${BASE}/city-of-cities/index.html?fixture=compatible`); await sleep(800);
  await page.waitForFunction(() => window.__originLab?.ready && window.__originLab.encounters?.().length, null, { timeout: 180000 });
  for (const t of ['Show encounter zones', 'Show candidate connections', 'Show accepted / rejected interfaces', 'Show road connectivity']) { await guiCheck(page, t); await sleep(200); }
  const box = await frameCanvas(page, 'canvas'); const mx = box.x + box.w * 0.5, my = box.y + box.h * 0.5;
  await rec.start('s04b-encounter');
  await sleep(1200);
  await page.mouse.move(mx, my); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -120); await sleep(120); }
  await sleep(800);
  await glide(page, { x: mx, y: my }, { x: mx - 200, y: my + 20 }, 60, 25);
  await sleep(1200);
  await rec.stop();
}
// 1h. procedural-film (WEB-01): one real chunk from terrain to buildings. Stage starts from stageManifest.js:
// roads 13 s, parcels 31 s, buildings 39 s; each jump seeks the real timeline and presses Play again.
async function groupFilm(page, rec) {
  await page.goto(`${BASE}/procedural-film/index.html?view=explore&autoplay=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__film?.ready, null, { timeout: 180000 }); await sleep(600);
  await rec.start('s04c-procfilm');
  await sleep(2200);
  for (const t of [13.5, 31, 40]) {
    await page.evaluate(t => window.__film.seek(t), t); await page.locator('#play').click().catch(e => log('film play', e.message));
    await sleep(t === 40 ? 4200 : 2600);
  }
  await rec.stop();
}

async function groupReboot(page, rec) {
  await openReboot(page);
  const peak = await page.evaluate(() => {
    const R = window.__reboot, T = R.S.T; let best = { h: -1e9, x: 0, z: 0 };
    for (let x = 0; x <= 3072; x += 16) for (let z = 0; z <= 3072; z += 16) { const h = R.groundAt(x, z); if (h > best.h) best = { h, x, z }; }
    return best;
  });
  log('peak', JSON.stringify(peak));
  fs.writeFileSync('C:/rv/peak.json', JSON.stringify(peak));
  // 2a. island rises from the sea; massifs; live shader switching
  await rec.start('s05-island-shader');
  await page.evaluate(() => window.__reboot.newWorld(6202)); await page.evaluate(() => document.getElementById('guideClose')?.click());
  await sleep(2600);
  await clickView(page, 'city'); await sleep(200);
  await orbitTo(page, { x: peak.x, z: peak.z, yaw: 35 * DEG, pitch: -30 * DEG, dist: 1500 }, 4200);
  const modes = ['slope', 'hypsometric', 'normals', 'wireframe', 'painterly'];
  const orbit = orbitTo(page, { yaw: 35 * DEG + 2.4, pitch: -24 * DEG, dist: 1150, shortYaw: false, linear: true }, 15500);
  for (const m of modes) { await sleep(2600); await page.locator('#vizMode').selectOption(m); }
  await orbit; await sleep(300);
  await rec.stop();

  // 2b. Manhattan Nolli 2D plan -> 3D chunk staged construction
  await clickView(page, 'world'); await sleep(1200);
  const card = page.locator('.card[data-dna="manhattan"] .card-front');
  await rec.start('s06-nolli-chunk');
  await card.click(); await page.waitForSelector('#cardModal:not([hidden])'); await sleep(5200);
  await page.locator('#modalToChunk').click();
  await page.waitForFunction(() => window.__reboot.preview().dna === 'manhattan' && window.__reboot.preview().complete, null, { timeout: 60000 });
  await sleep(800);
  const cb = await page.locator('#cardModal canvas').first().boundingBox();
  await glide(page, { x: cb.x + cb.width * 0.5, y: cb.y + cb.height * 0.5 }, { x: cb.x + cb.width * 0.85, y: cb.y + cb.height * 0.45 }, 80, 22);
  await page.locator('#cardModal').getByRole('button', { name: 'Replay' }).click();
  await page.waitForFunction(() => window.__reboot.preview().complete, null, { timeout: 60000 });
  await sleep(1800);
  await rec.stop();

  // 2c. + Custom City -> AI Search (local demo provider) -> Dubrovnik
  await rec.start('s07-ai-search');
  await page.locator('#modalClose').click(); await sleep(500);
  await page.locator('#customCityBtn').click(); await sleep(600);
  await page.locator('[data-api-tab="ai"]').click(); await sleep(400);
  await page.locator('#cityApiForm select[name="aiProvider"]').selectOption('offline'); await sleep(300);
  await page.locator('#cityApiForm input[name="aiQuery"]').pressSequentially('Dubrovnik', { delay: 110 }); await sleep(400);
  await page.locator('#aiRunBtn').click();
  await page.waitForSelector('#cityApiModal[hidden]', { state: 'attached', timeout: 30000 }); await sleep(600);
  const dub = page.locator('.card[data-dna*="dubrovnik"] .card-front').first();
  await dub.scrollIntoViewIfNeeded(); await sleep(300);
  const db = await dub.boundingBox(); await page.mouse.move(db.x + db.width / 2, db.y + db.height * 0.3); await sleep(2600); // the new painted cover in the Library
  log('dubrovnik cover', await page.evaluate(() => document.querySelector('.card[data-dna*="dubrovnik"] .card-front img')?.src.slice(0, 23)));
  await dub.dblclick();
  await page.waitForFunction(() => /dubrovnik/.test(window.__reboot.preview().dna ?? '') && window.__reboot.preview().complete, null, { timeout: 60000 }).catch(e => log('dubrovnik preview', e.message));
  await sleep(1500);
  await rec.stop();
  await page.locator('#modalClose').click().catch(() => {});
}

async function buildIsland(page) {
  for (const dna of ['manhattan', 'paris', 'venice']) await foundQuick(page, dna);
  for (const o of await page.evaluate(() => window.__reboot.S.origins.map(o => ({ x: o.x, z: o.z })))) {
    await page.evaluate(o => { window.__reboot.S.macro.anchor = o; }, o);
    for (let i = 0; i < 9; i++) { await page.evaluate(() => window.__reboot.wave()); await idle(page); }
  }
  await sleep(3000);
  const info = await page.evaluate(() => {
    const S = window.__reboot.S, types = {};
    for (const b of S.blocks) types[`${b.dna}:${b.type}`] = (types[`${b.dna}:${b.type}`] ?? 0) + 1;
    return { blocks: S.blocks.length, types, origins: S.origins.map(o => ({ dna: o.dna, x: o.x, z: o.z })), bridges: S.bridges.length };
  });
  log('built', JSON.stringify(info)); await closeTrace(page);
  return info;
}
const blockOf = (page, dna, rx) => page.evaluate(({ dna, rx }) => {
  const S = window.__reboot.S, o = S.origins.find(o => o.dna === dna); const re = new RegExp(rx);
  const c = S.blocks.filter(b => b.dna === dna && re.test(String(b.type))).sort((a, b) => Math.hypot(a.cx - o.x, a.cz - o.z) - Math.hypot(b.cx - o.x, b.cz - o.z));
  return c[0] ? { x: c[0].cx, z: c[0].cz, type: c[0].type } : { x: o.x, z: o.z, type: 'origin' };
}, { dna, rx });

async function groupBuilt(page, rec) {
  await openReboot(page);
  await buildIsland(page);
  const peak = JSON.parse(fs.readFileSync('C:/rv/peak.json', 'utf8'));
  const paris = await blockOf(page, 'paris', '^park$');
  const man = await blockOf(page, 'manhattan', '^park$');
  const ven = await page.evaluate(() => { const S = window.__reboot.S, o = S.origins.find(o => o.dna === 'venice'); const b = S.bridges.map(l => ({ x: (l[0] + l[2]) / 2, z: (l[1] + l[3]) / 2 })).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z)); return b[0] ?? { x: o.x, z: o.z }; });
  log('targets', JSON.stringify({ paris, man, ven }));
  await clickView(page, 'city'); await sleep(300);
  await page.evaluate(p => window.__reboot.view.setOrbit({ target: { x: p.x, z: p.z }, yaw: -0.5, pitch: -50 * Math.PI / 180, dist: 900 }, 0), paris); await sleep(1500);

  // 2d. DNA parks, tree species, slope gate
  await rec.start('s08-parks');
  await orbitTo(page, { x: paris.x, z: paris.z, yaw: 0.3, pitch: -48 * DEG, dist: 190 }, 2600); // close-up: park surfaces stay inside the curbs
  await orbitTo(page, { yaw: 1.3, dist: 150, shortYaw: false, linear: true }, 3800);
  await orbitTo(page, { x: man.x, z: man.z, yaw: 1.9, pitch: -58 * DEG, dist: 220 }, 2600);
  await orbitTo(page, { yaw: 2.8, dist: 180, shortYaw: false, linear: true }, 3600);
  await orbitTo(page, { x: ven.x, z: ven.z, yaw: 3.4, pitch: -34 * DEG, dist: 260 }, 2600);
  await orbitTo(page, { yaw: 4.2, shortYaw: false, linear: true }, 3000);
  await page.locator('#vizMode').selectOption('slope');
  await orbitTo(page, { x: peak.x, z: peak.z, yaw: 4.6, pitch: -32 * DEG, dist: 1300 }, 3000);
  await orbitTo(page, { yaw: 5.1, shortYaw: false, linear: true }, 2200);
  await rec.stop();
  await page.locator('#vizMode').selectOption('painterly');

  // 2e. agents, vision cones, time control, weather
  await page.evaluate(p => window.__reboot.view.setOrbit({ target: { x: p.x, z: p.z }, yaw: 0.4, pitch: -42 * Math.PI / 180, dist: 240 }, 0), ven); await sleep(1500);
  await rec.start('s09-agents-weather');
  await sleep(1200);
  await page.locator('#visionBtn').click();
  await orbitTo(page, { yaw: 1.2, dist: 190, shortYaw: false, linear: true }, 5200);
  await page.locator('#timeBar [data-ts="0.25"]').click();
  await orbitTo(page, { yaw: 1.6, shortYaw: false, linear: true }, 5000);
  await page.locator('#timeBar [data-ts="0"]').click(); await sleep(1400);
  for (let i = 0; i < 6; i++) { await page.locator('#stepBtn').click(); await sleep(380); }
  await page.locator('#timeBar [data-ts="1"]').click(); await sleep(600);
  await orbitTo(page, { x: man.x, z: man.z, yaw: 2.2, pitch: -64 * DEG, dist: 420 }, 2600);
  await sleep(1800);
  await page.locator('#visionBtn').click();
  await orbitTo(page, { yaw: 2.6, pitch: -30 * DEG, dist: 1500 }, 2600);
  await page.locator('#weatherMode').selectOption('breeze');
  await orbitTo(page, { yaw: 3.0, shortYaw: false, linear: true }, 3000);
  await page.locator('#weatherMode').selectOption('fog');
  await orbitTo(page, { yaw: 3.3, dist: 900, shortYaw: false, linear: true }, 4200);
  await page.locator('#weatherMode').selectOption('rain');
  await orbitTo(page, { yaw: 3.7, pitch: -26 * DEG, dist: 700, shortYaw: false }, 5200);
  await rec.stop();
  await page.locator('#weatherMode').selectOption('breeze');
}

async function groupFound(page, rec) {
  await openReboot(page);
  await sleep(1500);
  // 3a. found contrasting cities live, then Convert All to City (DNA)
  await rec.start('s10-found-convert');
  for (const dna of ['manhattan', 'venice', 'lisbon', 'tokyo']) {
    await foundByDrag(page, dna); await sleep(900);
    if (dna === 'manhattan') { await idle(page); await page.evaluate(() => window.__reboot.view.setOrbit({ target: { x: 1536, z: 1536 }, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 5200 }, 900)); await sleep(1000); }
  }
  await idle(page); await closeTrace(page); await sleep(400);
  const t0 = Date.now();
  await page.locator('#fillIslandBtn').click();
  await page.waitForFunction(() => /converted to city/i.test(document.getElementById('status').textContent), null, { timeout: 400000 });
  log(`convert all took ${Date.now() - t0} ms`);
  await orbitTo(page, { yaw: 0.5, pitch: -50 * DEG, dist: 4300 }, 2500);
  await rec.stop();
  const info = await page.evaluate(() => { const S = window.__reboot.S; let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9; for (const b of S.blocks) { minX = Math.min(minX, b.cx); maxX = Math.max(maxX, b.cx); minZ = Math.min(minZ, b.cz); maxZ = Math.max(maxZ, b.cz); } return { blocks: S.blocks.length, minX, minZ, maxX, maxZ }; });
  log('converted', JSON.stringify(info));
  fs.writeFileSync('C:/rv/convert.json', JSON.stringify({ ...info, convertMs: Date.now() - t0 }));

  // 3b. City view -> Explore: walk across a bridge and down a street
  const br = await page.evaluate(() => { const S = window.__reboot.S, o = S.origins.find(o => o.dna === 'venice'); const b = S.bridges.map(l => ({ x: (l[0] + l[2]) / 2, z: (l[1] + l[3]) / 2, len: Math.hypot(l[2] - l[0], l[3] - l[1]) })).filter(b => b.len > 20).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z)); return b[0] ?? { x: o.x, z: o.z }; });
  log('bridge', JSON.stringify(br)); await closeTrace(page);
  await clickView(page, 'city'); await sleep(1200);
  await page.evaluate(b => window.__reboot.view.setOrbit({ target: { x: b.x, z: b.z }, yaw: 0.6, pitch: -40 * Math.PI / 180, dist: 520 }, 0), br); await sleep(1500);
  await rec.start('s11-explore');
  await orbitTo(page, { x: br.x, z: br.z, yaw: 1.1, pitch: -34 * DEG, dist: 300 }, 2200);
  await clickView(page, 'explore'); await sleep(1600);
  await page.mouse.move(1100, 560);
  await page.keyboard.down('KeyW'); await sleep(4500);
  await glide(page, { x: 1100, y: 560 }, { x: 920, y: 560 }, 45, 30);   // look left
  await sleep(1200);
  await glide(page, { x: 920, y: 560 }, { x: 1280, y: 560 }, 70, 30);   // look right
  await sleep(1000);
  await glide(page, { x: 1280, y: 560 }, { x: 1100, y: 560 }, 40, 30);  // back to the street axis (net zero)
  await page.keyboard.down('ShiftLeft'); await sleep(4000); await page.keyboard.up('ShiftLeft');
  await sleep(3000);
  await page.keyboard.up('KeyW');
  await rec.stop();

  // 3c. Archive Island & Next -> new island rises -> Archipelago World Atlas
  await rec.start('s12-archive-atlas');
  await page.keyboard.press('Escape'); await sleep(500);
  await page.locator('#archiveBtn').click();
  await page.waitForFunction(() => /Archived Island/.test(document.getElementById('status').textContent), null, { timeout: 60000 }); await page.evaluate(() => document.getElementById('guideClose')?.click());
  await sleep(2300);
  await page.locator('#atlasBtn').click(); await sleep(3200);
  await rec.stop();
}

async function groupSummary(page, rec) {
  const conv = fs.existsSync('C:/rv/convert.json') ? JSON.parse(fs.readFileSync('C:/rv/convert.json', 'utf8')) : null;
  await page.setContent(`<!doctype html><html><head><style>
  body{margin:0;width:1920px;height:1080px;background:#f4efe4;font-family:'Segoe UI',sans-serif;color:#1d2a22;overflow:hidden;display:flex;align-items:center;justify-content:center}
  .card{text-align:center;opacity:0;animation:in 1s ease-out .2s forwards}
  h1{font-family:Georgia,serif;font-size:84px;margin:0 0 10px;letter-spacing:-1px}
  .sub{font-size:26px;color:#5b6a5f;margin-bottom:56px;letter-spacing:3px;text-transform:uppercase}
  .row{display:flex;gap:40px;justify-content:center}
  .tile{background:#fffaf0;border:1px solid #d8cdb8;border-radius:14px;padding:26px 40px;min-width:240px;opacity:0;transform:translateY(24px);animation:up .7s ease-out forwards}
  .tile b{display:block;font-size:64px;color:#1c6b3f;font-family:Georgia,serif}.tile span{font-size:21px;color:#5b6a5f}
  .tile:nth-child(1){animation-delay:.8s}.tile:nth-child(2){animation-delay:1.1s}.tile:nth-child(3){animation-delay:1.4s}.tile:nth-child(4){animation-delay:1.7s}
  .foot{margin-top:56px;font-size:22px;color:#5b6a5f;opacity:0;animation:in .8s ease-out 2.2s forwards}
  @keyframes in{to{opacity:1}}@keyframes up{to{opacity:1;transform:none}}
  </style></head><body><div class="card"><h1>A City of Cities &middot; REBOOT-01</h1><div class="sub">100% procedural world &middot; driven by City DNA</div>
  <div class="row"><div class="tile"><b>27/27</b><span>verify-reboot-01 · world checks</span></div><div class="tile"><b>8/8</b><span>verify-reboot-01-g2 · scatter &amp; slope</span></div><div class="tile"><b>8/8</b><span>verify-reboot-01-m1 · 12 City DNAs</span></div>${conv ? `<div class="tile"><b>${conv.blocks}</b><span>blocks grown live · seed 6202</span></div>` : ''}</div>
  <div class="foot">Checks re-run 2026-12-01 &middot; real localhost recording &middot; Three.js + Vite &middot; credits in ATTRIBUTIONS.md</div></div></body></html>`);
  await rec.start('s13-summary'); await sleep(5200); await rec.stop();
}

const CAPTIONS = [
  ['s01-flavor', '01 · ORIGIN', 'Flavor Clash prototype — WFC roads + four cultural regions', 'Live: orbit, WFC grid & road-connection debug, reseeded regeneration'],
  ['s02-roadmesh', '01 · EARLY DETOURS', 'Road Mesh lab — one ribbon on projected samples', 'Single road, invalid segments skipped; no network'],
  ['s03-worldgrid', '01 · EARLY DETOURS', 'World Grid — 3×3 chunks, raw seams', 'Independent chunk terrain + roads: seams conflict at every border'],
  ['s03b-growingworld', '01 · EARLY DETOURS', 'Growing World (G01) — six cores, one 1024 m chunk per step', 'Fair scheduler and growth frontier; seams measured, not hidden'],
  ['s04-cityofcities', '01 · EARLY DETOURS', 'City of Cities (deployed) — road-first growth', 'Each new chunk continues its parent roads from real road fronts; earlier chunks never change'],
  ['s04b-encounter', '01 · EARLY DETOURS', 'City of Cities — Chicago × Fez urban encounter (?fixture=compatible)', 'Encounter zone · candidate connections · accepted / rejected interfaces · road connectivity'],
  ['s04c-procfilm', '01 · EARLY DETOURS', 'Procedural Film (WEB-01) — one chunk, terrain → buildings', 'Isolated 1024 m chunks per city: the limit that motivated REBOOT-01'],
  ['s05-island-shader', '02 · TECHNICAL BREAKDOWN', 'REBOOT-01 — island emergence, massifs, Shader Lab', 'uIslandRise · Painterly → Slope & Cliffs → Hypsometric → Normals → Wireframe'],
  ['s06-nolli-chunk', '02 · CITY DNA PIPELINE', 'Manhattan — Nolli 2D Plan → 3D Chunk build', 'Terrain → Network → Parcels → Buildings & Flora (staged, live)'],
  ['s07-ai-search', '02 · CITY DNA PIPELINE', '+ Custom City → AI Search: "Dubrovnik"', 'Retrieve → Synthesize → Validate → Paint cover → Register: a painted card cover in the Library'],
  ['s08-parks', '02 · DNA LANDSCAPE', 'DNA-specific parks (clear of roads & water), tree species, slope gate', 'Paris & Manhattan park close-ups → Venice canals & bridges → Slope & Cliffs on the massif'],
  ['s09-agents-weather', '02 · SIMULATION', 'FSM agents, vision cones, time control, weather', 'Agent Vision · 0.25x · Pause / Step · Breeze → Coastal Fog → Rain Squall'],
  ['s10-found-convert', '03 · EXPERIENCE DEMO', 'Found Manhattan, Venice, Lisbon, Tokyo → Convert All', 'Live card drag & double-click found · whole island grown from the founded DNAs'],
  ['s11-explore', '03 · EXPERIENCE DEMO', 'Explore — first-person walk (W + mouse look)', 'Street corridor at 1.7 m eye height · W walk, Shift run, drag to look'],
  ['s12-archive-atlas', '03 · EXPERIENCE DEMO', 'Archive Island & Next → Archipelago World Atlas', 'The island is archived; a new seed rises from the sea'],
];
async function groupCaptions(page) {
  fs.mkdirSync('C:/rv/captions', { recursive: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const [id, tag, title, sub] of CAPTIONS) {
    const dark = /^s0[1-4]/.test(id);
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;background:transparent;width:1920px;height:1080px}
    .lt{position:absolute;left:${dark ? 40 : 352}px;bottom:${dark ? 40 : 104}px;max-width:1000px;background:rgba(18,24,20,.78);color:#fff;border-left:5px solid #e0a64b;border-radius:6px;padding:12px 22px 13px;font-family:'Segoe UI',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)}
    .tag{font-size:15px;letter-spacing:3px;color:#e9c27f;font-weight:600}.t{font-size:29px;font-weight:600;margin-top:2px}.s{font-size:18px;color:#d9ddd6;margin-top:3px}</style></head>
    <body><div class="lt"><div class="tag">${tag}</div><div class="t">${title}</div><div class="s">${sub}</div></div></body></html>`);
    await page.screenshot({ path: `C:/rv/captions/${id}.png`, omitBackground: true });
  }
  log('captions rendered');
}

// ---------- main ----------
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'] });
try {
  for (const g of groups) {
    const ctx = ['old', 'detours', 'film', 'encounter'].includes(g) ? await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3 })
      : await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); page.on('pageerror', e => log('pageerror', e.message));
    const rec = new Recorder(page, ['old', 'detours', 'film', 'encounter'].includes(g)); await rec.init();
    log(`group ${g}`);
    if (g === 'old') await groupOld(page, rec);
    if (g === 'detours') await groupDetours(page, rec);
    if (g === 'film') await groupFilm(page, rec);
    if (g === 'encounter') await groupEncounter(page, rec);
    if (g === 'reboot') await groupReboot(page, rec);
    if (g === 'built') await groupBuilt(page, rec);
    if (g === 'found') await groupFound(page, rec);
    if (g === 'summary') await groupSummary(page, rec);
    if (g === 'captions') await groupCaptions(page);
    await ctx.close();
  }
} finally { await browser.close(); await server.close(); }
