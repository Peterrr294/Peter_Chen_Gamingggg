// SEG01 archipelago stills: one real top-down REBOOT-01 render per island, each island grown from a single city DNA.
// Drives the running dev server (http://127.0.0.1:4480) through window.__reboot and the Convert All to City (DNA) button.
// Display-only edits at capture time: Atmosphere off, cloud deck hidden, every DOM element except the 3D canvas hidden.
// Usage: node scripts/video/seg01/capture-islands.mjs [id ...]   Output: <WORK>/islands/<id>.png + islands.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { TIMELINE, WORK, log, sleep } from './lib.mjs';

// style -> DNA and the seeds tried in order (the first seed with a valid founding cell wins)
export const ISLANDS = [
// `also`: DNAs tried in order for a second origin on the far side of the island (same style, so growth covers both banks)
  { id: 'grid', dna: 'chicago', also: ['manhattan'], label: 'Grid', seeds: [6203, 6211] },
  { id: 'canal', dna: 'amsterdam', also: ['venice'], label: 'Canal', seeds: [6209, 6204, 6212, 6213, 6214] },
  { id: 'courtyard', dna: 'fez', also: [], label: 'Courtyard', seeds: [6205, 6215] },
  { id: 'hillside', dna: 'lisbon', also: ['santorini'], label: 'Hillside terrace', seeds: [6206, 6216] },
  { id: 'radial', dna: 'paris', also: [], label: 'Radial', seeds: [6217, 6207] },
];
export const TOPDOWN = { x: 2304, z: 2304, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 9500 };
const OUT = path.join(WORK, 'islands');
const only = new Set(process.argv.slice(2));
const base = TIMELINE.source.url;

// hide clouds and every UI layer; keep only the WebGL canvas (display only, world state untouched)
export async function cleanStage(page) {
  await page.evaluate(() => { const b = document.getElementById('atmoBtn'); if (b?.getAttribute('aria-pressed') === 'true') b.click(); });
  await sleep(300);
  await page.evaluate(() => {
    const w = window.__reboot.view.wind; if (w?.deck) w.deck.visible = false; if (w?.fogBanks) w.fogBanks.visible = false;
    window.__reboot.view.canvas.setAttribute('data-seg01', 'stage');
    let st = document.getElementById('seg01-clean'); if (!st) { st = document.createElement('style'); st.id = 'seg01-clean'; document.head.appendChild(st); }
    st.textContent = 'body *{visibility:hidden!important} canvas[data-seg01=stage]{visibility:visible!important}';
  });
}
// Coast polygon (screen px inside the canvas) of the island shown at the current camera, from the app's own
// islandSignedDist (outermost point per ray at least `seaM` metres seaward of the shore), plus the world -> px mapping.
export async function islandCutout(page, seed, seaM = 70) {
  return page.evaluate(async ({ seed, seaM }) => {
    const { islandSignedDist } = await import('/experiments/reboot-01/core/terrain.js');
    const R = window.__reboot, r0 = R.view.canvas.getBoundingClientRect(), C = 2304, poly = [];
    const px = (x, z) => { const s = R.worldToScreen(x, z, 0); return [+(s.x - r0.left).toFixed(1), +(s.y - r0.top).toFixed(1)]; };
    for (let i = 0; i < 360; i++) {
      const a = i * Math.PI / 180, dx = Math.cos(a), dz = Math.sin(a); let last = 0;
      for (let r = 0; r <= 5200; r += 16) if (islandSignedDist(seed, C + dx * r, C + dz * r) >= -seaM) last = r;
      poly.push(px(C + dx * last, C + dz * last));
    }
    const o = px(0, 0), e = px(4608, 4608);
    return { poly, origin: o, pxPerM: [(e[0] - o[0]) / 4608, (e[1] - o[1]) / 4608], center: px(C, C) };
  }, { seed, seaM });
}
export const stageShot = async (page, file) => { const b = await page.evaluate(() => { const r = window.__reboot.view.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }); await page.screenshot({ path: file, clip: b }); return b; };

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const metaFile = path.join(WORK, 'islands', 'islands.json');
  const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
  for (const isl of ISLANDS) {
    if (only.size && !only.has(isl.id)) continue;
    let done = false;
    for (const seed of isl.seeds) {
      await page.goto(`${base}?seed=${seed}`);
      await page.evaluate(() => localStorage.clear()); await page.reload();
      await page.waitForFunction(s => window.__reboot?.S?.ready && window.__reboot.S.seed === s, seed, { timeout: 90000 });
      await page.evaluate(() => { document.getElementById('guideClose')?.click(); const s = document.getElementById('soundBtn'); if (s?.getAttribute('aria-pressed') === 'true') s.click(); });
      const c = await page.evaluate(dna => { const v = window.__reboot.validCells(dna); return v.sort((a, b) => Math.hypot(a.x - 2304, a.z - 2304) - Math.hypot(b.x - 2304, b.z - 2304))[0] ?? null; }, isl.dna);
      if (!c) { log(`${isl.id}: no valid ${isl.dna} cell on seed ${seed}`); continue; }
      await page.evaluate(({ dna, c }) => { window.__reboot.S.ghosts.set(dna, { dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z, ok: true }); document.activeElement?.blur?.(); }, { dna: isl.dna, c });
      await page.keyboard.press('Enter');
      await page.waitForFunction(d => window.__reboot.S.origins.some(o => o.dna === d), isl.dna, { timeout: 60000 });
      await page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 120000 });
      const origins = [isl.dna];
      for (const dna of isl.also) {
        const c2 = await page.evaluate(dna => { const R = window.__reboot, O = R.S.origins; let best = null; for (const c of R.validCells(dna)) { const d = Math.min(...O.map(o => Math.hypot(o.x - c.x, o.z - c.z))); if (!best || d > best.d) best = { ...c, d }; } return best; }, dna);
        if (!c2) continue;
        const n0 = await page.evaluate(() => window.__reboot.S.origins.length);
        await page.evaluate(({ dna, c }) => { window.__reboot.S.ghosts.set(dna, { dna, gx: c.gx, gy: c.gy, x: c.x, z: c.z, ok: true }); document.activeElement?.blur?.(); }, { dna, c: c2 });
        await page.keyboard.press('Enter');
        const ok = await page.waitForFunction(n => window.__reboot.S.origins.length > n, n0, { timeout: 15000 }).then(() => true, () => false);
        await page.evaluate(d => window.__reboot.S.ghosts.delete(d), dna); if (!ok) await page.keyboard.press('Escape');
        if (ok) { await page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 120000 }); origins.push(dna); break; }
      }
      let last = -1; const t0 = Date.now();
      while (Date.now() - t0 < 240000) {
        await page.evaluate(() => document.getElementById('fillIslandBtn').click());
        await page.waitForFunction(() => /^Island converted/.test(document.getElementById('status')?.textContent ?? ''), null, { timeout: 240000 }).catch(() => {});
        await page.evaluate(() => { document.getElementById('status').textContent = ''; });
        await page.waitForFunction(() => window.__reboot.idle(), null, { timeout: 120000 });
        const s = await page.evaluate(() => ({ b: window.__reboot.S.blocks.length, f: window.__reboot.S.frontier.length }));
        if (!s.f || s.b === last) break; last = s.b;
      }
      await cleanStage(page);
      await page.evaluate(o => window.__reboot.view.setOrbit({ target: { x: o.x, z: o.z }, yaw: o.yaw, pitch: o.pitch, dist: o.dist }, 0), TOPDOWN);
      await sleep(3500);
      const file = path.join(OUT, `${isl.id}.png`); const box = await stageShot(page, file); const cut = await islandCutout(page, seed);
      const blocks = await page.evaluate(() => window.__reboot.S.blocks.length);
      meta[isl.id] = { ...isl, seed, origins, cell: [c.gx, c.gy], blocks, box, file: `${isl.id}.png`, ...cut };
      log(`${isl.id}: ${origins.join('+')} seed ${seed} cell ${c.gx},${c.gy} blocks ${blocks}`);
      done = true; break;
    }
    if (!done) throw new Error(`no seed worked for ${isl.id}`);
  }
  meta.pageErrors = errors;
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
  await browser.close();
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
