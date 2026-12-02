// A City of Cities — HYBRID-CORE-01 same-camera captures and timings of the HYBRID page (run once on the code before the
// change with --tag=before, and by scripts/verify-hybrid-core-01.mjs after it with --tag=after).
// Usage: node scripts/capture-hybrid-core-01.mjs --tag=before
import { access, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(root, 'docs/assets/screenshots/procedural-mini-world');
export const CROPS = {
  river: { label: 'north river edge and quay', minX: 1792, maxX: 1972, minZ: 880, maxZ: 1000 },
  bridge: { label: 'river bend, main-road bridge and its landings', minX: 1990, maxX: 2170, minZ: 940, maxZ: 1060 },
  corners: { label: 'organic main-road corners between points 1 and 2', minX: 1800, maxX: 2000, minZ: 1060, maxZ: 1200 },
  grid: { label: 'Manhattan grid and its intersections', minX: 2100, maxX: 2288, minZ: 768, maxZ: 920 },
};
export async function capture(tag, { port = 4265, query = '' } = {}) {
  const { chromium } = await import('playwright-core');
  const host = '127.0.0.1'; const url = `http://${host}:${port}/experiments/hybrid-dual-mobility/index.html${query}`;
  const exists = async p => { try { await access(p); return true; } catch { return false; } };
  const ready = async u => { try { return (await fetch(u, { signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', host, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const out = { tag, screenshots: {}, errors: [] }; let browser;
  try {
    for (let i = 0; i < 60 && !(await ready(url)); i += 1) await new Promise(r => setTimeout(r, 250));
    let exe = process.env.PLAYWRIGHT_CHROME_PATH; for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) if (!exe && await exists(p)) exe = p;
    browser = await chromium.launch({ executablePath: exe, headless: true });
    const warm = await (await browser.newContext()).newPage(); await warm.goto(url); await warm.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 200 }); await warm.close();
    const page = await (await browser.newContext({ viewport: { width: 1500, height: 960 }, deviceScaleFactor: 2 })).newPage();
    page.on('pageerror', e => out.errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') out.errors.push(m.text()); });
    const t0 = Date.now(); await page.goto(url); await page.waitForFunction(() => window.__hybrid?.ready, null, { timeout: 300000, polling: 100 }); out.firstResultMs = Date.now() - t0;
    const shot = async (name, caption, clip) => { const p = path.join(shots, name); await page.screenshot({ path: p, ...(clip ? { clip } : {}) }); out.screenshots[name] = { path: path.relative(root, p).split(path.sep).join('/'), caption: `HYBRID-CORE-01 ${tag}, world seed 6202, cell (2, 1), baseline control points, Grid-Oriented, same camera and zoom; ${caption}` }; };
    await shot(`hybrid-core-01-full-${tag}.png`, 'full 512 m city');
    for (const [k, c] of Object.entries(CROPS)) { const a = await page.evaluate(p => window.__hybrid.screen(p), { x: c.minX, z: c.minZ }); const b = await page.evaluate(p => window.__hybrid.screen(p), { x: c.maxX, z: c.maxZ }); await shot(`hybrid-core-01-${k}-${tag}.png`, `crop of the same camera: ${c.label}, x ${c.minX}–${c.maxX}, z ${c.minZ}–${c.maxZ}`, { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y }); }
    // Timings: drag point 2 to (1980, 960), Apply, Reset; then the three presets.
    const a = await page.evaluate(p => window.__hybrid.screen(p), { x: 1990, z: 1110 }); const b = await page.evaluate(p => window.__hybrid.screen(p), { x: 1980, z: 960 });
    await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= 24; i += 1) await page.mouse.move(a.x + ((b.x - a.x) * i) / 24, a.y + ((b.y - a.y) * i) / 24); await page.mouse.up(); await page.waitForTimeout(120);
    const pts = await page.evaluate(() => window.__hybrid.points); let t = Date.now(); await page.click('#apply'); await page.waitForFunction(p => window.__hybrid.ready && JSON.stringify(window.__hybrid.applied.input.controlPoints) === JSON.stringify(p), pts, { timeout: 300000, polling: 50 }); out.applyMs = Date.now() - t; out.edited = await page.evaluate(() => window.__hybrid.applied);
    await page.click('#undo'); await page.waitForTimeout(150); out.undo = await page.evaluate(() => window.__hybrid.applied.signatures);
    await page.click('#undo'); await page.waitForTimeout(150);
    t = Date.now(); await page.click('#reset'); await page.waitForFunction(() => window.__hybrid.ready && window.__hybrid.applied.input.controlPoints[1].x === 1990, null, { timeout: 300000, polling: 50 }); out.resetMs = Date.now() - t; out.reset = await page.evaluate(() => window.__hybrid.applied);
    out.presets = {};
    for (const preset of ['shortest', 'terrain', 'grid']) { await page.selectOption('#preset', preset); await page.waitForTimeout(80); const en = await page.evaluate(() => window.__hybrid.applyEnabled); if (!en) { out.presets[preset] = { applied: false }; continue; } t = Date.now(); await page.click('#apply'); await page.waitForFunction(p => window.__hybrid.ready && window.__hybrid.applied.input.preset === p, preset, { timeout: 300000, polling: 50 }); out.presets[preset] = { applyMs: Date.now() - t, signatures: await page.evaluate(() => window.__hybrid.applied.signatures), validity: await page.evaluate(() => window.__hybrid.applied.validity) }; }
    out.timing = await page.evaluate(() => window.__hybrid.timing);
  } finally { await browser?.close(); server.kill(); }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const tag = (process.argv.find(a => a.startsWith('--tag=')) ?? '--tag=before').slice(6);
  const out = await capture(tag);
  const f = path.join(root, `experiments/hybrid-dual-mobility/evidence/hybrid-core-01-capture-${tag}.json`); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify({ tag, first: out.firstResultMs, apply: out.applyMs, reset: out.resetMs, presets: Object.fromEntries(Object.entries(out.presets).map(([k, v]) => [k, v.applyMs])), timing: out.timing, errors: out.errors.length }));
}
